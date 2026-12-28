import * as fs from 'fs'
import * as path from 'path'
import { AppStore } from '../db/store'
import { ReelPost } from '../../shared/types'
import { MediaDoctorService } from './media-doctor-service'

export interface AutoPilotReplenishResult {
  replenishedCount: number
  pagesReplenished: number
  details: string[]
}

/**
 * Searches a folder for titles/captions from text files.
 * Checks explicit file first, then priority files like titles.txt, captions.txt, etc.
 */
export function findTitlesForFolder(
  folder?: string,
  explicitTitlesPath?: string
): { titles: string[]; sourceFile?: string } {
  const usable = (file: string): boolean => {
    if (
      !path.isAbsolute(file) ||
      /^[\\/]{2}/.test(file) ||
      path.extname(file).toLowerCase() !== '.txt'
    )
      return false
    try {
      const stat = fs.lstatSync(file)
      return stat.isFile() && stat.size <= 16 * 1024 * 1024
    } catch {
      return false
    }
  }
  // 1. Explicit file check
  if (explicitTitlesPath && usable(explicitTitlesPath)) {
    try {
      const content = fs.readFileSync(explicitTitlesPath, 'utf8')
      const lines = content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0)
      if (lines.length > 0) {
        return { titles: lines, sourceFile: explicitTitlesPath }
      }
    } catch (e) {
      console.warn(`[Titles] Failed reading explicit titles file: ${explicitTitlesPath}`, e)
    }
  }

  // 2. Search inside page folder
  if (folder && fs.existsSync(folder)) {
    try {
      const entries = fs.readdirSync(folder)
      const priorityNames = [
        'titles.txt',
        'captions.txt',
        'caption.txt',
        'title.txt',
        'reels.txt',
        'descriptions.txt',
        'description.txt',
        'post-captions.txt'
      ]

      for (const pName of priorityNames) {
        const found = entries.find((f) => f.toLowerCase() === pName)
        if (found) {
          const fullPath = path.join(folder, found)
          if (!usable(fullPath)) continue
          const content = fs.readFileSync(fullPath, 'utf8')
          const lines = content
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l.length > 0)
          if (lines.length > 0) {
            return { titles: lines, sourceFile: fullPath }
          }
        }
      }
    } catch (err) {
      console.warn(`[Titles] Error auto-searching txt in folder: ${folder}`, err)
    }
  }

  return { titles: [] }
}

/**
 * Cleans filenames like 'funny_reel_01.mp4' -> 'Funny Reel'
 */
export function beautifyFileName(rawName: string, autoCapitalize = true): string {
  let clean = path.parse(rawName).name
  clean = clean.replace(/[_\-.]+/g, ' ')
  clean = clean.replace(/\[.*?\]|\(.*?\)/g, ' ')
  clean = clean.replace(/^\s*\d+[\s._-]+/, ' ')
  clean = clean.replace(/[\s._-]+\d+\s*$/, ' ')
  clean = clean.replace(/\s+/g, ' ').trim()

  if (!clean) {
    clean = path.parse(rawName).name
  }

  if (autoCapitalize) {
    clean = clean.replace(/\b\w/g, (char) => char.toUpperCase())
  }

  return clean
}

/**
 * Formats caption with optional default hashtags
 */
export function formatCaptionWithHashtags(
  caption: string,
  defaultHashtags?: string,
  autoCapitalize = false
): string {
  let res = caption.trim()
  if (autoCapitalize) {
    res = res.replace(/\b\w/g, (char) => char.toUpperCase())
  }
  if (defaultHashtags && defaultHashtags.trim()) {
    const tags = defaultHashtags.trim()
    if (!res.includes(tags)) {
      res = `${res}\n\n${tags}`
    }
  }
  return res
}

export class AutoPilotFeederService {
  private static readonly VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.mkv', '.avi', '.webm'])
  private static readonly IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

  /**
   * Scans configured media folders for all active Facebook pages,
   * identifies unposted media, and populates the queue up to each page's daily quota.
   */
  public static replenishQueue(store: AppStore): AutoPilotReplenishResult {
    const settings = store.getSettings()
    const profiles = store.getProfiles()
    const queue = store.getQueue()
    const history = store.getHistory()
    const usedFilePaths = new Set<string>()
    const normalized = (file: string): string =>
      process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file)
    for (const item of [...queue, ...history]) {
      if (item.videoPath) usedFilePaths.add(normalized(item.videoPath))
      for (const file of item.imagePaths || []) usedFilePaths.add(normalized(file))
    }

    const newPosts: ReelPost[] = []
    const details: string[] = []
    let pagesReplenished = 0

    for (const profile of profiles) {
      if (!profile.pages || profile.pages.length === 0) continue

      for (const page of profile.pages) {
        if (page.isEnabled === false) continue

        // Daily Quota Calculation
        const rawLimit = store.getPageDailyLimit(page.id)
        const dailyLimit = rawLimit === 0 ? settings.autoPilotDailyQuotaPerFolder || 10 : rawLimit
        const publishedToday = store.getTodayPublishCount(page.id)
        const pendingForPage = queue.filter(
          (q) =>
            q.status === 'idle' &&
            (q.targetPageId === page.id || (page.pageId && q.targetPageId === page.pageId))
        ).length

        const needed = Math.max(0, dailyLimit - (publishedToday + pendingForPage))
        if (needed <= 0) {
          continue
        }

        // Identify Candidate Media Folders
        const candidateFolders: string[] = []
        if (page.multiFolders && Array.isArray(page.multiFolders)) {
          page.multiFolders.forEach((f) => {
            if (f && typeof f === 'string' && f.trim()) candidateFolders.push(f.trim())
          })
        }
        if (page.imageFolder && page.imageFolder.trim()) {
          candidateFolders.push(page.imageFolder.trim())
        }
        if (page.videoFolder && page.videoFolder.trim()) {
          candidateFolders.push(page.videoFolder.trim())
        }

        const validFolders = Array.from(new Set(candidateFolders)).filter((f) => fs.existsSync(f))
        if (validFolders.length === 0) {
          continue
        }

        // Gather all unused media files across valid folders
        interface MediaCandidate {
          filePath: string
          fileName: string
          fileSize: number
          isImage: boolean
          folder: string
          captionIndex: number
        }

        const candidates: MediaCandidate[] = []

        for (const fld of validFolders) {
          try {
            const files = fs
              .readdirSync(fld)
              .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
            let nextTitle = 0
            for (const file of files) {
              // Ignore hidden files and special quarantine/archive folders
              const lowerName = file.toLowerCase()
              const ignoredSubDirs = new Set([
                '_used',
                '_posted',
                '_corrupted',
                '.archive',
                '_archive',
                'recycle.bin'
              ])
              if (ignoredSubDirs.has(lowerName) || file.startsWith('.')) continue
              const fullPath = path.join(fld, file)

              let stat: fs.Stats
              try {
                stat = fs.lstatSync(fullPath)
                if (!stat.isFile()) continue
              } catch {
                continue
              }

              const ext = path.extname(file).toLowerCase()
              const isVideo = this.VIDEO_EXTENSIONS.has(ext)
              const isImage = this.IMAGE_EXTENSIONS.has(ext)
              if (!isVideo && !isImage) continue

              if (
                !page.multiFolders?.includes(fld) &&
                (isVideo ? fld !== page.videoFolder : fld !== page.imageFolder)
              )
                continue
              const resolved = normalized(fullPath)

              if (!MediaDoctorService.validateMediaFile(fullPath).isValid) continue
              // Reserve the line for every valid file, including previously selected ones.
              const captionIndex = nextTitle++

              // Check if already used or queued
              if (usedFilePaths.has(resolved)) {
                continue
              }

              // Check if moved to _Used or _posted
              const usedArchivePath = path.join(fld, '_Used', file)
              const postedArchivePath = path.join(fld, '_posted', file)
              if (fs.existsSync(usedArchivePath) || fs.existsSync(postedArchivePath)) {
                continue
              }

              candidates.push({
                captionIndex,
                filePath: fullPath,
                fileName: file,
                fileSize: stat.size,
                isImage,
                folder: fld
              })
            }
          } catch (err) {
            console.warn(`[AutoPilotFeeder] Error reading folder: ${fld}`, err)
          }
        }

        if (candidates.length === 0) {
          continue
        }

        // Natural numeric sort so 1.mp4, 2.mp4, ... are sequential
        candidates.sort((a, b) =>
          a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: 'base' })
        )

        // Pick up to needed items
        const selected = candidates.slice(0, needed)
        if (selected.length === 0) continue

        // Load Titles / Captions
        const captions = new Map<string, string[]>()
        selected.forEach((item, index) => {
          usedFilePaths.add(normalized(item.filePath))
          if (!captions.has(item.folder))
            captions.set(item.folder, findTitlesForFolder(item.folder, page.titlesFile).titles)
          const titlesList = captions.get(item.folder)!

          const rawTitle =
            titlesList.length > 0
              ? titlesList[item.captionIndex % titlesList.length]
              : beautifyFileName(item.fileName, settings.autoCapitalizeTitles ?? true)

          const finalCaption = formatCaptionWithHashtags(
            rawTitle,
            settings.defaultHashtags,
            settings.autoCapitalizeTitles ?? false
          )

          const hashMatches = finalCaption.match(/#[\w]+/g) || []
          const hashtags = Array.from(
            new Set(hashMatches.map((h) => h.replace('#', '').toLowerCase()))
          )

          const isPhoto = item.isImage

          const postItem: ReelPost = {
            id: `post_ap_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
            postType: isPhoto ? 'image' : page.category === 'Videos' ? 'video' : 'reel',
            videoPath: isPhoto ? undefined : item.filePath,
            imagePaths: isPhoto ? [item.filePath] : undefined,
            fileName: item.fileName,
            fileSize: item.fileSize,
            caption: finalCaption,
            hashtags,
            tags: [],
            crossPostToInstagram: false,
            publishMode: 'draft',
            shareToStory: false,
            closedCaptions: !isPhoto && Boolean(settings.defaultClosedCaptions ?? true),
            targetPageId: page.pageId || page.id,
            targetPageName: page.name,
            targetMetaUrl: page.metaUrl,
            targetProfileId: profile.id,
            status: 'idle',
            progress: 0,
            statusMessage: `Local draft (${page.name} #${publishedToday + pendingForPage + index + 1})`,
            createdAt: new Date().toISOString()
          }

          newPosts.push(postItem)
        })

        pagesReplenished++
        details.push(
          `• ${page.name}: Replenished ${selected.length} items (Today quota: ${publishedToday + pendingForPage + selected.length}/${dailyLimit})`
        )
      }
    }

    if (newPosts.length > 0) {
      store.addToQueue(newPosts)
    }

    return {
      replenishedCount: newPosts.length,
      pagesReplenished,
      details
    }
  }
}
