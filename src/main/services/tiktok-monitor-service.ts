import * as fs from 'fs'
import * as path from 'path'
import { spawn } from 'child_process'
import { BrowserWindow } from 'electron'
import { AppStore } from '../db/store'
import { QueueService } from './queue-service'
import { DataPathManager } from '../db/data-paths'
import { VideoDownloaderService } from './video-downloader-service'
import { SpintaxService } from './spintax-service'
import {
  AutoPilotStatus,
  AutoPilotSyncResult,
  ReelPost,
  TikTokChannelMonitor,
  TikTokCreatorPreview
} from '../../shared/types'

export class TikTokMonitorService {
  private static schedulerTimer: NodeJS.Timeout | null = null
  private static isRunningSync = false
  private static readonly syncing = new Set<string>()
  private static generation = 0
  private static controller = new AbortController()
  public static cancelPending(): void {
    this.generation++
    this.controller.abort()
    this.controller = new AbortController()
  }
  private static mainWindow: BrowserWindow | null = null

  public static setMainWindow(win: BrowserWindow): void {
    this.mainWindow = win
  }

  /**
   * Normalizes any input (@handle, handle, or full URL) to a canonical TikTok user URL
   */
  public static normalizeTikTokUrl(input: string): { url: string; username: string } {
    let username = input.trim().replace(/^@/, '')
    if (username.includes('/')) {
      try {
        const u = new URL(input.trim())
        if (VideoDownloaderService.detectPlatform(u.href) !== 'tiktok') throw new Error()
        username = u.pathname.match(/^\/@([a-zA-Z0-9_.-]+)\/?$/)?.[1] || ''
      } catch {
        username = ''
      }
    }
    if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(username)) return { url: '', username: '' }
    username = username.toLowerCase()
    return { username, url: 'https://www.tiktok.com/@' + username }
  }

  /**
   * Resolves creator profile info and latest video preview via yt-dlp
   */
  public static async fetchCreatorPreview(
    urlOrUsername: string,
    signal?: AbortSignal
  ): Promise<TikTokCreatorPreview> {
    const { url, username } = this.normalizeTikTokUrl(urlOrUsername)
    if (!username) {
      return {
        success: false,
        url: '',
        username: '',
        nickname: '',
        error: 'Invalid TikTok username or profile URL provided.'
      }
    }

    return new Promise((resolve) => {
      const binPaths = VideoDownloaderService.getBinPaths()
      const args = [
        '--ignore-config',
        '--no-warnings',
        '--flat-playlist',
        '--playlist-end',
        '3',
        '-J',
        url
      ]

      if (binPaths.ffmpegDir) {
        args.push('--ffmpeg-location', binPaths.ffmpegDir)
      }

      const child = spawn(binPaths.ytDlpPath, args, { windowsHide: true, timeout: 90000, signal })
      let stdout = ''
      let stderr = ''

      child.stdout.on('data', (d) => {
        stdout += d.toString()
      })

      child.stderr.on('data', (d) => {
        stderr += d.toString()
      })

      child.on('close', (code) => {
        if (code !== 0 || !stdout.trim()) {
          console.warn('[TikTokMonitor] Preview extraction failed:', stderr.slice(0, 200))
          return resolve({
            success: false,
            url,
            username,
            nickname: username,
            error: `Could not load TikTok profile @${username}. Make sure the handle is public.`
          })
        }

        try {
          const data = JSON.parse(stdout)
          const nickname = data.title || data.uploader || username
          const entries = Array.isArray(data.entries) ? data.entries : []

          let latestVideo: TikTokCreatorPreview['latestVideo'] = undefined
          if (entries.length > 0 && entries[0]) {
            const e = entries[0]
            const thumb =
              e.thumbnails && e.thumbnails.length > 0
                ? e.thumbnails[e.thumbnails.length - 1]?.url || e.thumbnails[0]?.url
                : undefined

            latestVideo = {
              id: e.id,
              title: e.title || e.description || 'Latest Video',
              url: e.url || `https://www.tiktok.com/@${username}/video/${e.id}`,
              thumbnail: thumb,
              timestamp: e.timestamp,
              duration: e.duration
            }
          }

          // Pick avatar thumbnail from entries or fallback
          let avatarUrl = ''
          if (entries[0]?.thumbnails?.[0]?.url) {
            avatarUrl = entries[0].thumbnails[0].url
          }

          return resolve({
            success: true,
            url,
            username,
            nickname,
            avatarUrl,
            totalVideos: entries.length,
            latestVideo
          })
        } catch (err) {
          return resolve({
            success: false,
            url,
            username,
            nickname: username,
            error: `Failed to parse profile data: ${err instanceof Error ? err.message : String(err)}`
          })
        }
      })

      child.on('error', (err) => {
        return resolve({
          success: false,
          url,
          username,
          nickname: username,
          error: `Error running extractor: ${err.message}`
        })
      })
    })
  }

  /**
   * Formats viral caption and hashtags based on creator settings
   */
  public static async formatCaptionAndTags(
    creator: TikTokChannelMonitor,
    rawTitle: string,
    originalHashtags: string[] = []
  ): Promise<{ caption: string; hashtags: string[] }> {
    let clean = rawTitle.trim()

    // 2. Format caption based on selected style
    if (creator.captionStyle === 'spintax' && creator.spintaxTemplate) {
      try {
        const spun = SpintaxService.spin(creator.spintaxTemplate)
        clean = `${spun}\n\n${clean}`
      } catch {
        // Fallback
      }
    }

    // 3. Merge original hashtags with custom hashtags
    const cleanedOriginalTags = originalHashtags
      .map((t) => t.replace(/^#/, '').toLowerCase().trim())
      .filter((t) => t.length > 1 && !['fyp', 'foryou', 'foryoupage', 'tiktok'].includes(t))

    const customTags = (creator.customHashtags || []).map((t) =>
      t.replace(/^#/, '').toLowerCase().trim()
    )

    const mergedHashtags = Array.from(new Set([...customTags, ...cleanedOriginalTags]))

    return {
      caption: clean,
      hashtags: mergedHashtags
    }
  }

  /**
   * Prepare authorized media for the local queue.
   */
  public static async syncCreator(
    creatorId: string,
    win?: BrowserWindow
  ): Promise<AutoPilotSyncResult> {
    if (this.syncing.has(creatorId))
      return {
        creatorId,
        creatorUsername: '',
        success: false,
        newVideosCount: 0,
        skippedCount: 1,
        message: 'This channel is already syncing.'
      }
    this.syncing.add(creatorId)
    try {
      const result = await this.syncOne(creatorId, win, this.generation)
      const target = win || this.mainWindow
      if (target && !target.isDestroyed())
        target.webContents.send('autopilot:sync-progress', {
          creatorId,
          username: result.creatorUsername,
          status: !result.success ? 'failed' : result.newVideosCount ? 'completed' : 'skipped',
          message: result.message
        })
      return result
    } finally {
      this.syncing.delete(creatorId)
    }
  }

  private static async syncOne(
    creatorId: string,
    win: BrowserWindow | undefined,
    generation: number
  ): Promise<AutoPilotSyncResult> {
    const store = AppStore.getInstance()
    const creator = store.getMonitoredCreators().find((c) => c.id === creatorId)
    if (!creator) {
      return {
        creatorId,
        creatorUsername: 'unknown',
        success: false,
        newVideosCount: 0,
        skippedCount: 0,
        message: 'Creator not found in monitored list.'
      }
    }

    const page = store.getPageById(creator.targetPageId)
    if (!creator.isEnabled || !page || page.isEnabled === false)
      return {
        creatorId,
        creatorUsername: creator.username,
        success: false,
        newVideosCount: 0,
        skippedCount: 1,
        message: 'Enable this channel and its Page before syncing.'
      }
    const dailyLimit = creator.dailyLimit || 1
    if ((creator.syncedTodayCount || 0) >= dailyLimit) {
      return {
        creatorId: creator.id,
        creatorUsername: creator.username,
        success: true,
        newVideosCount: 0,
        skippedCount: 1,
        message: `Daily limit reached (${creator.syncedTodayCount}/${dailyLimit} today). Skipping until tomorrow.`
      }
    }

    const targetWin = win || this.mainWindow
    targetWin?.webContents.send('autopilot:sync-progress', {
      creatorId: creator.id,
      username: creator.username,
      status: 'checking_profile',
      message: `Checking @${creator.username} for new video uploads...`
    })

    try {
      // 1. Fetch latest entries from TikTok
      const preview = await this.fetchCreatorPreview(
        creator.url || creator.username,
        this.controller.signal
      )
      if (
        this.generation !== generation ||
        !store.getMonitoredCreators().some((c) => c.id === creator.id && c.isEnabled)
      )
        throw new Error('Channel sync cancelled.')
      if (!preview.success || !preview.latestVideo) {
        return {
          creatorId: creator.id,
          creatorUsername: creator.username,
          success: false,
          newVideosCount: 0,
          skippedCount: 0,
          message: preview.error || 'No videos found on creator profile.'
        }
      }

      // Update avatar/nickname if fresh
      if (preview.avatarUrl && !creator.avatarUrl) {
        store.updateMonitoredCreator(creator.id, {
          avatarUrl: preview.avatarUrl,
          nickname: preview.nickname
        })
      }

      const latestVideo = preview.latestVideo
      if (!latestVideo.id || VideoDownloaderService.detectPlatform(latestVideo.url) !== 'tiktok')
        throw new Error('Expected a TikTok video link.')
      const downloadedIds = creator.downloadedVideoIds || []

      // 2. Check if video already downloaded / posted
      if (downloadedIds.includes(latestVideo.id)) {
        return {
          creatorId: creator.id,
          creatorUsername: creator.username,
          success: true,
          newVideosCount: 0,
          skippedCount: 1,
          message: `Already up to date. Latest video [${latestVideo.id}] was previously synced.`
        }
      }

      targetWin?.webContents.send('autopilot:sync-progress', {
        creatorId: creator.id,
        username: creator.username,
        status: 'downloading',
        message: 'Downloading latest video…'
      })

      // Download through local yt-dlp.
      const downloadsDir = path.join(DataPathManager.getDataRoot(), 'Downloads', 'AutoPilot')
      if (!fs.existsSync(downloadsDir)) {
        fs.mkdirSync(downloadsDir, { recursive: true })
      }

      const dlRes = await VideoDownloaderService.downloadVideo(
        latestVideo.url,
        downloadsDir,
        'best',
        undefined,
        this.controller.signal
      )
      if (this.generation !== generation) throw new Error('Channel sync cancelled.')
      if (!dlRes.success || !dlRes.savedPath) {
        return {
          creatorId: creator.id,
          creatorUsername: creator.username,
          success: false,
          newVideosCount: 0,
          skippedCount: 0,
          message: `Download failed: ${dlRes.error || 'Stream unavailable'}`
        }
      }

      const finalVideoPath = dlRes.savedPath
      // 5. Synthesize clean viral caption & hashtags
      const { caption, hashtags } = await this.formatCaptionAndTags(
        creator,
        dlRes.caption || latestVideo.title,
        dlRes.hashtags || []
      )

      let fileSize = 0
      try {
        fileSize = fs.statSync(finalVideoPath).size
      } catch {
        fileSize = dlRes.fileSize || 0
      }

      // 6. Construct ReelPost and auto-queue to Target Facebook Page
      const targetPageName = creator.targetPageName || 'Primary Facebook Page'
      const newPost: ReelPost = {
        id: `post_ap_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        postType: 'reel',
        videoPath: finalVideoPath,
        fileName: path.basename(finalVideoPath),
        fileSize,
        caption,
        hashtags,
        tags: [],
        crossPostToInstagram: false,
        publishMode: creator.publishMode === 'queue' ? 'draft' : creator.publishMode,
        scheduledTime:
          creator.publishMode === 'schedule'
            ? new Date(Date.now() + 3600000).toISOString()
            : undefined,
        shareToStory: false,
        closedCaptions: true,
        targetPageId: creator.targetPageId,
        targetPageName,
        status: 'idle',
        progress: 0,
        statusMessage: `Auto-synced from @${creator.username} (TikTok Auto-Pilot)`,
        createdAt: new Date().toISOString()
      }

      if (this.generation !== generation) throw new Error('Channel sync cancelled.')
      store.queueCreatorSync(creator.id, latestVideo.id, newPost, latestVideo.title)
      QueueService.notifyStatusChanged()
      if (targetWin && !targetWin.isDestroyed())
        targetWin.webContents.send('queue:changed', store.getQueue())
      try {
        const log = store.addLog({
          level: 'success',
          step: 'idle',
          message: `Queued a clip from @${creator.username} for ${targetPageName}.`
        })
        if (targetWin && !targetWin.isDestroyed()) targetWin.webContents.send('automation:log', log)
      } catch {
        console.warn('Channel item saved, but the activity log could not be updated.')
      }

      return {
        creatorId: creator.id,
        creatorUsername: creator.username,
        success: true,
        newVideosCount: 1,
        skippedCount: 0,
        syncedPosts: [newPost],
        message: `Successfully fetched and queued latest reel for "${targetPageName}"!`
      }
    } catch (err) {
      return {
        creatorId: creator.id,
        creatorUsername: creator.username,
        success: false,
        newVideosCount: 0,
        skippedCount: 0,
        message: `Sync failed: ${err instanceof Error ? err.message : String(err)}`
      }
    }
  }

  /**
   * Syncs all enabled creators sequentially
   */
  public static async syncAllCreators(win?: BrowserWindow): Promise<AutoPilotSyncResult[]> {
    if (this.isRunningSync) {
      throw new Error('A channel check is already running.')
    }

    this.isRunningSync = true
    const generation = this.generation
    const store = AppStore.getInstance()
    const results: AutoPilotSyncResult[] = []

    try {
      const creators = store.getMonitoredCreators().filter((c) => c.isEnabled !== false)
      for (const creator of creators) {
        if (this.generation !== generation) break
        const res = await this.syncCreator(creator.id, win)
        results.push(res)
        // Gentle delay between creators to respect network etiquette
        if (creator !== creators.at(-1)) await new Promise((r) => setTimeout(r, 2000))
      }

      if (this.generation === generation)
        store.saveSettings({
          autoPilotLastRun: new Date().toISOString()
        })
    } finally {
      this.isRunningSync = false
    }

    return results
  }

  /**
   * Returns current Auto-Pilot operational status
   */
  public static getStatus(): AutoPilotStatus {
    const store = AppStore.getInstance()
    const settings = store.getSettings()
    const creators = store.getMonitoredCreators()

    const activeCreators = creators.filter((c) => c.isEnabled !== false)
    const syncedTodayTotal = creators.reduce((sum, c) => sum + (c.syncedTodayCount || 0), 0)

    let nextRun: string | undefined
    if (settings.autoPilotEnabled && settings.autoPilotLastRun && settings.autoPilotIntervalHours) {
      const last = new Date(settings.autoPilotLastRun).getTime()
      const next = last + settings.autoPilotIntervalHours * 3600 * 1000
      nextRun = new Date(next).toISOString()
    }

    return {
      enabled: !!settings.autoPilotEnabled,
      intervalHours: settings.autoPilotIntervalHours || 12,
      lastRun: settings.autoPilotLastRun,
      nextRun,
      creatorsCount: creators.length,
      activeCreatorsCount: activeCreators.length,
      syncedTodayTotal,
      isRunning: this.isRunningSync || this.syncing.size > 0
    }
  }

  /**
   * Starts background recurring schedule check
   */
  public static startScheduler(win?: BrowserWindow): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer)
    }

    if (win) {
      this.mainWindow = win
    }

    // Check once a minute whether the configured interval has elapsed.
    this.schedulerTimer = setInterval(async () => {
      try {
        const store = AppStore.getInstance()
        const settings = store.getSettings()
        if (!settings.autoPilotEnabled || this.isRunningSync || this.syncing.size > 0) return

        const intervalHours = settings.autoPilotIntervalHours || 12
        const lastRun = settings.autoPilotLastRun
          ? new Date(settings.autoPilotLastRun).getTime()
          : 0
        const now = Date.now()

        if (now - lastRun >= intervalHours * 3600 * 1000) {
          console.log('[TikTokMonitor] Running scheduled Auto-Pilot creator sync...')
          await this.syncAllCreators(this.mainWindow || undefined)
        }
      } catch (err) {
        console.error('[TikTokMonitor] Scheduler error:', err)
      }
    }, 60000)
  }

  public static stopScheduler(): void {
    this.cancelPending()
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer)
      this.schedulerTimer = null
    }
  }
}
