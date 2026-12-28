import * as fs from 'fs'
import * as path from 'path'
import { AppStore } from '../db/store'
import { WatchedFolderConfig, ReelPost } from '../../shared/types'
import { BrowserWindow } from 'electron'
import { SpintaxService } from './spintax-service'
import { MediaDoctorService } from './media-doctor-service'
import { beautifyFileName } from './auto-pilot-feeder'
import { QueueService } from './queue-service'

export class FolderWatcherService {
  private static generation = 0
  private static watchers: Map<string, fs.FSWatcher> = new Map()
  private static processedFiles: Set<string> = new Set()
  private static mainWindow: BrowserWindow | null = null
  private static pollTimer: NodeJS.Timeout | null = null

  public static validateSelection(configs: WatchedFolderConfig[]): void {
    const seen = new Set<string>()
    for (const config of configs) {
      const page = AppStore.getInstance().getPageById(config.targetPageId)
      if (
        !page ||
        page.videoFolder !== config.folderPath ||
        !path.isAbsolute(config.folderPath) ||
        /^[\\/]{2}/.test(config.folderPath) ||
        !fs.lstatSync(config.folderPath).isDirectory() ||
        config.id !== page.id ||
        !['reel', 'video'].includes(config.postType)
      )
        throw new Error('Select an existing local video folder for the Page in Command Studio.')
      const key = fs.realpathSync(config.folderPath)
      const canonical = process.platform === 'win32' ? key.toLowerCase() : key
      if (seen.has(canonical)) throw new Error('Watch each folder for only one Page.')
      seen.add(canonical)
    }
  }

  public static initialize(win?: BrowserWindow | null): void {
    this.mainWindow = win || null
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.autoWatchFoldersEnabled) {
      this.startWatching()
    } else this.stopWatching()
  }

  public static startWatching(): void {
    this.stopWatching()

    const store = AppStore.getInstance()
    const settings = store.getSettings()
    if (!settings.autoWatchFoldersEnabled) return
    const configs: WatchedFolderConfig[] = settings.watchedFolders || []
    if (!configs.length) return
    const generation = this.generation

    configs
      .filter((c) => c.isEnabled && fs.existsSync(c.folderPath))
      .forEach((cfg) => {
        try {
          this.validateSelection([cfg])
          // Initial scan of existing files to avoid re-queuing past files
          const existing = fs.readdirSync(cfg.folderPath)
          existing.forEach((file) => {
            this.processedFiles.add(path.join(cfg.folderPath, file))
          })

          const watcher = fs.watch(cfg.folderPath, { recursive: false }, (_event, filename) => {
            if (!filename || generation !== this.generation || path.basename(filename) !== filename)
              return
            const fullPath = path.join(cfg.folderPath, filename)
            this.handleNewFile(fullPath, cfg)
          })

          watcher.on('error', () => watcher.close())
          this.watchers.set(cfg.id, watcher)
        } catch (err) {
          console.warn(`[FolderWatcherService] Failed to watch ${cfg.folderPath}:`, err)
        }
      })

    // Catch dropped local file events after the initial directory scan.
    this.pollTimer = setInterval(() => {
      this.pollWatchedFolders()
    }, 30000)
  }

  public static stopWatching(): void {
    this.generation++
    this.processedFiles.clear()
    this.watchers.forEach((w) => {
      try {
        w.close()
      } catch {}
    })
    this.watchers.clear()

    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private static async pollWatchedFolders(): Promise<void> {
    const generation = this.generation
    const settings = AppStore.getInstance().getSettings()
    if (!settings.autoWatchFoldersEnabled) return
    const configs: WatchedFolderConfig[] = settings.watchedFolders || []

    for (const cfg of configs.filter((c) => c.isEnabled && fs.existsSync(c.folderPath))) {
      try {
        const files = fs.readdirSync(cfg.folderPath)
        for (const file of files) {
          if (generation !== this.generation) return
          const fullPath = path.join(cfg.folderPath, file)
          if (!this.processedFiles.has(fullPath)) {
            await this.handleNewFile(fullPath, cfg)
          }
        }
      } catch {}
    }
  }

  private static async handleNewFile(filePath: string, config: WatchedFolderConfig): Promise<void> {
    if (!this.watchers.has(config.id) || path.basename(filePath).startsWith('.')) return
    const ext = path.extname(filePath).toLowerCase()
    const validExts = ['.mp4', '.mov', '.mkv', '.avi', '.webm']

    if (!validExts.includes(ext) || this.processedFiles.has(filePath)) {
      return
    }

    // Mark as processed immediately to prevent duplicate triggers
    this.processedFiles.add(filePath)

    // Debounce wait for file copy completion (check size stability)
    const current = this.generation
    const stable = await this.waitForFileStable(filePath, current)
    if (current !== this.generation) return
    if (!stable || !MediaDoctorService.validateMediaFile(filePath).isValid) {
      this.processedFiles.delete(filePath)
      return
    }

    try {
      const store = AppStore.getInstance()
      const page = store.getPageById(config.targetPageId)
      if (!page || page.isEnabled === false || page.videoFolder !== config.folderPath) return
      const stats = fs.statSync(filePath)
      const fileName = path.basename(filePath)

      const canonical = (file: string): string =>
        process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file)
      if (
        [...store.getQueue(), ...store.getHistory()].some(
          (p) => p.videoPath && canonical(p.videoPath) === canonical(filePath)
        )
      )
        return

      // 2. Generate Spintax caption
      const template = config.spintaxTemplate || store.getSettings().defaultSpintaxTemplate
      const caption = template ? SpintaxService.spin(template) : beautifyFileName(fileName)

      // 3. Create Queue Item
      const newPost: ReelPost = {
        id: `auto_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        postType: page.category === 'Videos' ? 'video' : 'reel',
        videoPath: filePath,
        fileName,
        fileSize: stats.size,
        caption,
        hashtags: [],
        tags: [],
        crossPostToInstagram: false,
        publishMode: 'draft',
        shareToStory: false,
        closedCaptions: true,
        targetPageId: config.targetPageId,
        targetPageName: page.name,
        status: 'idle',
        progress: 0,
        statusMessage: 'Local draft from watched folder',
        createdAt: new Date().toISOString()
      }

      store.addToQueue([newPost])
      QueueService.notifyStatusChanged()
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send('queue:changed', store.getQueue())
      }
    } catch (err) {
      this.processedFiles.delete(filePath)
      console.error('[FolderWatcherService] Error processing dropped file:', err)
    }
  }

  private static async waitForFileStable(
    filePath: string,
    generation: number,
    maxAttempts = 15
  ): Promise<boolean> {
    let lastStamp = '',
      unchanged = 0
    for (let i = 0; i < maxAttempts; i++) {
      if (generation !== this.generation) return false
      try {
        const stat = fs.lstatSync(filePath)
        if (!stat.isFile()) return false
        const stamp = stat.size + ':' + stat.mtimeMs
        unchanged = stat.size > 0 && stamp === lastStamp ? unchanged + 1 : 0
        if (unchanged >= 2) return true
        lastStamp = stamp
      } catch {
        return false
      }
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
    return false
  }
}
