import * as fs from 'fs'
import * as path from 'path'
import { spawn } from 'child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { BrowserWindow } from 'electron'
import { DataPathManager } from '../db/data-paths'
import { AppStore } from '../db/store'
import { DownloadBatchRequest, ReelPost, VideoDownloadItem } from '../../shared/types'
import { BinResolver } from './bin-resolver'
import { MediaDoctorService } from './media-doctor-service'
import { detectPlatform } from '../../shared/download-platform'
export interface DownloadResult {
  success: boolean
  savedPath?: string
  fileName?: string
  title?: string
  author?: string
  caption?: string
  hashtags?: string[]
  fileSize?: number
  error?: string
}

export class VideoDownloaderService {
  private static batch?: AbortController

  static cancelBatch(): boolean {
    if (!this.batch) return false
    this.batch.abort()
    return true
  }

  static isDownloading(): boolean {
    return !!this.batch
  }

  private static get downloadsDir(): string {
    return path.join(DataPathManager.getDataRoot(), 'Downloads')
  }

  private static ensureDir(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true })
    }
  }

  /**
   * Resolve local project bin paths (yt-dlp, ffmpeg, ffprobe) using BinResolver
   */
  public static getBinPaths(): { ytDlpPath: string; ffmpegDir: string; ffmpegPath: string } {
    const bins = BinResolver.getBinaries()
    return {
      ytDlpPath: BinResolver.getYtDlpPath(),
      ffmpegDir: bins.binDir || '',
      ffmpegPath: bins.ffmpegPath || ''
    }
  }

  /**
   * Strict platform detection: TikTok, YouTube, and Instagram supported
   */
  static detectPlatform = detectPlatform

  /**
   * Phase 6: Download Video with Resolution & Metadata Extraction
   */
  public static async downloadVideo(
    url: string,
    targetFolder?: string,
    resolution: 'best' | '1080p' | '720p' | 'audio' = 'best',
    onProgress?: (progress: number, meta?: { speed?: string; eta?: string }) => void,
    signal?: AbortSignal
  ): Promise<DownloadResult> {
    try {
      if (
        targetFolder &&
        (!path.isAbsolute(targetFolder) ||
          /^[\\/]{2}/.test(targetFolder) ||
          !fs.existsSync(targetFolder) ||
          !fs.lstatSync(targetFolder).isDirectory())
      )
        throw new Error('Choose an existing download folder.')
      const destinationDir =
        targetFolder && fs.existsSync(targetFolder) ? targetFolder : this.downloadsDir
      this.ensureDir(destinationDir)

      const cleanUrl = url.trim()
      if (!cleanUrl) {
        return { success: false, error: 'Empty URL provided' }
      }

      const platform = this.detectPlatform(cleanUrl)
      if (platform === 'unsupported') {
        return {
          success: false,
          error: 'Use an HTTPS TikTok, Instagram or YouTube URL.'
        }
      }

      return await this.downloadViaYtDlp(
        cleanUrl,
        destinationDir,
        platform,
        resolution,
        onProgress,
        signal
      )
    } catch (err) {
      console.error('[VideoDownloaderService] Download error:', err)
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  /**
   * Phase 6: Auto-Retry Engine with Exponential Backoff
   * Retries up to maxRetries on transient network drops or timeouts
   */
  public static async downloadVideoWithRetry(
    url: string,
    targetFolder?: string,
    resolution: 'best' | '1080p' | '720p' | 'audio' = 'best',
    maxRetries = 3,
    onProgress?: (
      progress: number,
      meta?: { speed?: string; eta?: string; retryAttempt?: number }
    ) => void,
    signal?: AbortSignal
  ): Promise<DownloadResult> {
    let lastError = ''
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      if (attempt > 1) {
        const delayMs = 1500 * Math.pow(2, attempt - 2)
        onProgress?.(0, {
          speed: `Retrying (Attempt ${attempt}/${maxRetries})...`,
          eta: `${delayMs / 1000}s`,
          retryAttempt: attempt
        })
        await delay(delayMs, undefined, { signal }).catch(() => undefined)
      }
      if (signal?.aborted) return { success: false, error: 'Download cancelled.' }
      const res = await this.downloadVideo(url, targetFolder, resolution, onProgress, signal)
      if (signal?.aborted) return { success: false, error: 'Download cancelled.' }
      if (res.success) {
        return res
      }
      lastError = res.error || 'Download failed'
      if (/missing|unsupported|HTTPS|existing download folder/i.test(lastError)) return res
    }

    return {
      success: false,
      error: `Failed after ${maxRetries} attempts: ${lastError}`
    }
  }

  /**
   * Local yt-dlp & FFmpeg Downloader (Supports Resolution Picker & Metadata Parsing)
   */
  private static async downloadViaYtDlp(
    url: string,
    destDir: string,
    platform: 'tiktok' | 'youtube' | 'instagram',
    resolution: 'best' | '1080p' | '720p' | 'audio' = 'best',
    onProgress?: (progress: number, meta?: { speed?: string; eta?: string }) => void,
    signal?: AbortSignal
  ): Promise<DownloadResult> {
    return new Promise((resolve) => {
      const binPaths = this.getBinPaths()
      const args = [
        '--ignore-config',
        '--no-playlist',
        '--no-overwrites',
        '--no-simulate',
        '--progress',
        '--no-warnings',
        '--newline',
        '--no-mtime',
        '--js-runtimes',
        'node'
      ]

      if (binPaths.ffmpegDir) {
        args.push('--ffmpeg-location', binPaths.ffmpegDir)
      }

      const height =
        resolution === '720p' ? '[height<=720]' : resolution === '1080p' ? '[height<=1080]' : ''
      const combined = `b${height}[ext=mp4]/b${height}`
      if (resolution === 'audio') {
        if (!binPaths.ffmpegPath)
          return resolve({ success: false, error: 'FFmpeg missing. Install FFmpeg to export MP3.' })
        args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3')
      } else if (binPaths.ffmpegPath) {
        args.push(
          '-f',
          `bv*${height}[ext=mp4]+ba[ext=m4a]/b${height}[ext=mp4]/bv*${height}+ba/b${height}`,
          '--merge-output-format',
          'mp4'
        )
      } else args.push('-f', combined)
      const filename =
        platform === 'youtube' ? '%(title).80B [%(id)s].%(ext)s' : platform + '_%(id)s.%(ext)s'
      args.push('-P', destDir, '-o', filename)

      args.push('--print', 'after_move:%(.{filepath,title,uploader,description})j', '--', url)

      let lastPercent = 5
      let savedFilePath = ''
      let videoTitle = ''
      let videoAuthor = ''
      let videoCaption = ''
      let videoHashtags: string[] = []
      let errorMessage = ''

      onProgress?.(5)

      const proc = spawn(binPaths.ytDlpPath, args, {
        signal,
        windowsHide: true,
        timeout: 900000
      })
      let output = ''
      proc.stdout.setEncoding('utf8')
      proc.stdout.on('data', (text: string) => {
        output = (output + text).slice(-1048576)

        const match = text.match(/\[download\]\s+([0-9.]+)%/)
        if (match && match[1]) {
          const pct = Math.floor(parseFloat(match[1]))
          const speedMatch = text.match(/at\s+([0-9.]+(?:KiB|MiB|GiB|B)\/s)/i)
          const etaMatch = text.match(/ETA\s+([0-9:]+)/i)
          const speed = speedMatch ? speedMatch[1] : undefined
          const eta = etaMatch ? etaMatch[1] : undefined

          if (pct > lastPercent && pct <= 99) {
            lastPercent = pct
            onProgress?.(pct, { speed, eta })
          }
        }

        if (text.includes('[Merger]')) {
          onProgress?.(96, { speed: 'Merging...', eta: '00:01' })
        }
      })

      proc.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString()
        if (text.includes('ERROR:')) {
          errorMessage = (errorMessage + text).slice(-2000)
        }
      })

      proc.on('error', (err) => {
        resolve({
          success: false,
          error: `Failed to launch local yt-dlp engine: ${err.message}`
        })
      })

      proc.on('close', (code) => {
        if (code === 0) {
          for (const line of output.split(/\r?\n/)) {
            if (!line.startsWith('{')) continue
            try {
              const info = JSON.parse(line)
              if (
                typeof info.filepath !== 'string' ||
                path.dirname(path.resolve(info.filepath)) !== path.resolve(destDir)
              )
                continue
              savedFilePath = info.filepath
              videoTitle = String(info.title || '')
              videoAuthor = String(info.uploader || '')
              videoCaption = String(info.description || '').slice(0, 300)
              videoHashtags = videoCaption.match(/#[\p{L}\d_]+/gu) || []
            } catch {
              continue
            }
          }

          let fileSize = 0
          if (savedFilePath && fs.existsSync(savedFilePath)) {
            try {
              const stat = fs.lstatSync(savedFilePath)
              if (
                stat.isFile() &&
                (resolution === 'audio'
                  ? /\.mp3$/i.test(savedFilePath)
                  : /\.(mp4|webm|mov|mkv|avi)$/i.test(savedFilePath) &&
                    MediaDoctorService.validateMediaFile(savedFilePath).isValid)
              )
                fileSize = stat.size
            } catch {}
          }

          if (!fileSize) {
            resolve({
              success: false,
              error: 'No verified output file. Check yt-dlp and the destination folder.'
            })
            return
          }
          onProgress?.(100)
          resolve({
            success: true,
            savedPath: savedFilePath,
            fileName: path.basename(savedFilePath || ''),
            title: videoTitle || path.basename(savedFilePath || ''),
            author: videoAuthor,
            caption: videoCaption,
            hashtags: videoHashtags,
            fileSize
          })
        } else {
          resolve({
            success: false,
            error: errorMessage || `yt-dlp exited with error code ${code}`
          })
        }
      })
    })
  }

  /**
   * Phase 6: Advanced Batch Downloader with auto-queue and target page routing
   */
  public static async downloadBatchAdvanced(
    req: DownloadBatchRequest,
    mainWindow?: BrowserWindow | null
  ): Promise<VideoDownloadItem[]> {
    if (this.batch) throw new Error('A download batch is already running.')
    if (
      req.itemIds &&
      (req.itemIds.length !== req.urls.length ||
        new Set(req.itemIds).size !== req.itemIds.length ||
        req.itemIds.some((id) => !/^[-a-z0-9_]{1,80}$/i.test(id)))
    )
      throw new Error('Invalid download IDs.')
    const controller = new AbortController()
    this.batch = controller
    try {
      return await this.runBatch(req, controller.signal, mainWindow)
    } finally {
      this.batch = undefined
    }
  }

  private static async runBatch(
    req: DownloadBatchRequest,
    signal: AbortSignal,
    mainWindow?: BrowserWindow | null
  ): Promise<VideoDownloadItem[]> {
    const results: VideoDownloadItem[] = []
    const store = AppStore.getInstance()

    // Determine target folder & target page name
    let destFolder = req.targetFolder
    let targetPageName = req.targetPageName

    if (req.targetPageId) {
      const allPages = store.getProfiles().flatMap((p) => p.pages || [])
      const page = allPages.find((p) => p.id === req.targetPageId || p.pageId === req.targetPageId)
      if (page) {
        if (!destFolder && page.videoFolder && fs.existsSync(page.videoFolder)) {
          destFolder = page.videoFolder
        }
        if (!targetPageName) {
          targetPageName = page.name
        }
      }
    }

    for (let i = 0; i < req.urls.length; i++) {
      const u = req.urls[i].trim()
      if (!u) continue

      const item: VideoDownloadItem = {
        id: req.itemIds?.[i] ?? randomUUID(),
        url: u,
        status: 'downloading',
        progress: 5,
        targetPageId: req.targetPageId,
        targetPageName: targetPageName,
        resolution: req.resolution || 'best'
      }

      if (signal.aborted) {
        results.push({
          ...item,
          status: 'cancelled',
          progress: 0,
          error: 'Cancelled before download.'
        })
        continue
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('downloader:progress', item)
      }

      const res = await this.downloadVideoWithRetry(
        u,
        destFolder,
        req.resolution || 'best',
        3,
        (pct, meta) => {
          if (signal.aborted) return
          item.status = 'downloading'
          item.progress = pct
          item.speed = meta?.speed
          item.eta = meta?.eta
          if (meta?.retryAttempt && meta.retryAttempt > 1) {
            item.status = 'retrying'
            item.retryCount = meta.retryAttempt
          }
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('downloader:progress', item)
          }
        },
        signal
      )

      if (signal.aborted) {
        item.status = 'cancelled'
        item.progress = 0
        item.error = 'Download cancelled. Check the destination for partial files.'
      } else if (res.success) {
        item.status = 'completed'
        item.progress = 100
        item.savedPath = res.savedPath
        item.title = res.title || res.fileName
        item.author = res.author
        item.extractedCaption = res.caption
        item.extractedHashtags = res.hashtags
        item.fileSize = res.fileSize
        item.speed = undefined
        item.eta = undefined

        if (req.autoQueue && req.resolution !== 'audio' && res.savedPath && req.targetPageId) {
          try {
            const row: ReelPost = {
              id: 'queue_' + item.id,
              videoPath: res.savedPath,
              fileName: path.basename(res.savedPath),
              fileSize: res.fileSize || 0,
              caption: req.spintaxCaption || res.caption || res.title || '',
              hashtags: res.hashtags || [],
              tags: [],
              postType: 'reel',
              publishMode: 'draft',
              shareToStory: false,
              closedCaptions: false,
              status: 'idle',
              progress: 0,
              statusMessage: 'Local draft',
              createdAt: new Date().toISOString(),
              targetPageId: req.targetPageId,
              targetPageName,
              crossPostToInstagram: false
            }
            store.addToQueue(row)
            mainWindow?.webContents.send('queue:changed', store.getQueue())
          } catch {
            item.error = 'Saved to disk; queue failed. Check Page settings.'
          }
        }
      } else {
        item.status = 'failed'
        item.error = res.error
        item.speed = undefined
        item.eta = undefined
      }

      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('downloader:item-completed', item)
      }

      results.push(item)
    }

    return results
  }

  /**
   * Backward-compatible simple batch downloader
   */
  public static async downloadBatch(
    urls: string[],
    targetFolder?: string,
    mainWindow?: BrowserWindow | null
  ): Promise<VideoDownloadItem[]> {
    return this.downloadBatchAdvanced({ urls, targetFolder, autoQueue: false }, mainWindow)
  }

  /**
   * Scrapes the latest YouTube Shorts from a creator's channel or handle via yt-dlp
   */
  public static async scrapeYouTubeShorts(
    channelUrlOrHandle: string,
    maxItems: number = 15
  ): Promise<{
    success: boolean
    channelTitle?: string
    videos: { url: string; title: string; id: string }[]
    error?: string
  }> {
    const raw = channelUrlOrHandle.trim()
    if (!raw) {
      return { success: false, videos: [], error: 'Empty channel URL or handle provided.' }
    }

    let targetUrl = raw
    if (raw.startsWith('@')) {
      targetUrl = `https://www.youtube.com/${raw}/shorts`
    } else if (!raw.includes('youtube.com') && !raw.includes('youtu.be')) {
      targetUrl = `https://www.youtube.com/@${raw.replace(/^@/, '')}/shorts`
    } else if (
      !targetUrl.includes('/shorts') &&
      !targetUrl.includes('/playlist') &&
      !targetUrl.includes('watch?')
    ) {
      targetUrl = targetUrl.replace(/\/+$/, '') + '/shorts'
    }

    if (this.detectPlatform(targetUrl) !== 'youtube')
      return { success: false, videos: [], error: 'Use a YouTube URL or handle.' }
    return new Promise((resolve) => {
      const binPaths = this.getBinPaths()
      const args = [
        '--ignore-config',
        '--no-warnings',
        '--flat-playlist',
        '--playlist-end',
        String(Math.min(Math.max(maxItems, 1), 50)),
        '-J',
        targetUrl
      ]

      if (binPaths.ffmpegDir) {
        args.push('--ffmpeg-location', binPaths.ffmpegDir)
      }

      const child = spawn(binPaths.ytDlpPath, args, { windowsHide: true, timeout: 90000 })
      let stdout = ''
      let stderr = ''

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString()
      })

      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString()
      })

      child.on('close', (code) => {
        if (code !== 0 || !stdout.trim()) {
          console.warn('[VideoDownloaderService] YouTube scrape failed:', stderr.slice(0, 300))
          return resolve({
            success: false,
            videos: [],
            error: `Failed to fetch YouTube channel: ${stderr.slice(0, 150) || 'Could not access channel'}`
          })
        }

        try {
          const data = JSON.parse(stdout)
          const entries = Array.isArray(data.entries) ? data.entries : []
          const videos: { url: string; title: string; id: string }[] = []

          for (const entry of entries) {
            if (!entry) continue
            const id = entry.id
            if (!id) continue
            const videoUrl = `https://www.youtube.com/shorts/${id}`
            const title = entry.title || `Short ${id}`
            videos.push({ url: videoUrl, title, id })
          }

          resolve({
            success: true,
            channelTitle: data.channel || data.uploader || data.title,
            videos
          })
        } catch (parseErr) {
          resolve({
            success: false,
            videos: [],
            error: `Failed to parse YouTube playlist output: ${String(parseErr)}`
          })
        }
      })

      child.on('error', (err) => {
        resolve({
          success: false,
          videos: [],
          error: `Process error launching yt-dlp: ${err.message}`
        })
      })
    })
  }
}
