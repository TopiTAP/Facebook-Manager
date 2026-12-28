import { ipcMain, dialog, BrowserWindow, app, shell } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import { AppStore } from '../db/store'
import { PageApi } from '../services/page-api'
import { BinResolver } from '../services/bin-resolver'
import { localDate } from '../db/persistence'
import { QueueService } from '../services/queue-service'
import { CsvService, isValidSchedule } from '../services/csv-service'
import { BrowserFinder } from '../automation/browser-finder'
import { DataPathManager } from '../db/data-paths'
import { MediaIndex } from '../services/media-index'
import { MediaDoctorService } from '../services/media-doctor-service'
import { DiscordWebhookService } from '../services/discord-webhook-service'
import { TelegramNotificationService } from '../services/telegram-service'
import { DesktopNotificationService } from '../services/notification-service'
import { SpintaxService } from '../services/spintax-service'
import { VideoDownloaderService } from '../services/video-downloader-service'
import { FolderWatcherService } from '../services/folder-watcher-service'
import { ScheduleOptimizerService } from '../services/schedule-optimizer-service'
import { BackupService } from '../services/backup-service'
import { TikTokMonitorService } from '../services/tiktok-monitor-service'
import { CrashRecoveryService } from '../services/crash-recovery-service'
import {
  AppSettings,
  AutoBatchConfig,
  BulkCampaignRow,
  DownloadBatchRequest,
  FacebookProfile,
  MultiPageBatchRequest,
  PageAsset,
  ReelPost,
  TikTokChannelMonitor
} from '../../shared/types'

import {
  findTitlesForFolder,
  beautifyFileName,
  formatCaptionWithHashtags
} from '../services/auto-pilot-feeder'
import type { PageRegistration, PageSelection, PageSelectionAction } from '../../shared/types'

export function registerIpcHandlers(mainWindow: BrowserWindow): void {
  const store = AppStore.getInstance()
  function stopped(): void {
    if (QueueService.isBusy())
      throw new Error('Close the confirmation or stop the queue before changing this workspace.')
  }
  function canReplaceWorkspace(): void {
    stopped()
    if (VideoDownloaderService.isDownloading())
      throw new Error('Finish or cancel downloads before replacing this workspace.')
  }
  function confirmSchedule(before: ReelPost[], after: ReelPost[]): ReelPost[] {
    stopped()
    const changed = after.filter((item, i) => item.scheduledTime !== before[i]?.scheduledTime)
    if (!changed.length) throw new Error('No eligible schedule changes.')
    const detail = changed
      .slice(0, 12)
      .map((row) => row.targetPageName + ' · ' + new Date(row.scheduledTime!).toLocaleString())
      .join('\n')
    if (
      dialog.showMessageBoxSync(mainWindow, {
        message: 'Apply ' + changed.length + ' schedule changes in local time?',
        detail,
        buttons: ['Cancel', 'Apply'],
        cancelId: 0,
        defaultId: 0
      }) !== 1
    )
      throw new Error('Schedule unchanged.')
    store.replaceSchedule(after)
    return store.getQueue()
  }
  ipcMain.handle('pages:connect', async (_, id: string, value: string) => {
    stopped()
    if (!store.getProfiles().some((p) => p.pages.some((pg) => pg.pageId === id)))
      throw new Error('Select a registered Page.')
    return PageApi.connect(id, value)
  })
  ipcMain.handle('pages:connected', () => PageApi.connected())
  ipcMain.handle('pages:disconnect', (_, id: string) => {
    stopped()
    PageApi.clear(id)
  })

  // 1. Select Individual Video Files
  ipcMain.handle('dialog:select-videos', async () => {
    const settings = store.getSettings()
    const defaultPath =
      settings.lastVideoFolder && fs.existsSync(settings.lastVideoFolder)
        ? settings.lastVideoFolder
        : undefined

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Video Files for Reels',
      defaultPath,
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video Files', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm'] }]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return []
    }

    const active = store.getActiveAccount()
    const selectedPage =
      active?.availablePages?.find((p) => p.isSelected) || active?.availablePages?.[0]

    const videoItems: ReelPost[] = result.filePaths.map((filePath) => {
      if (!MediaDoctorService.validateMediaFile(filePath).isValid)
        throw new Error('Check video format: ' + path.basename(filePath))
      const stats = fs.statSync(filePath)
      const fileName = path.basename(filePath)
      return {
        id: `post_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        postType: 'reel',
        videoPath: filePath,
        fileName,
        fileSize: stats.size,
        caption: '',
        hashtags: [],
        tags: [],
        crossPostToInstagram: false,
        publishMode: 'draft',
        shareToStory: false,
        closedCaptions: true,
        targetPageId: selectedPage?.pageId || selectedPage?.id,
        targetPageName: selectedPage?.name || active?.fbPageName || 'Main Page',
        targetMetaUrl: selectedPage?.metaUrl,
        status: 'idle',
        progress: 0,
        statusMessage: 'Local draft',
        createdAt: new Date().toISOString()
      }
    })

    return videoItems
  })

  // 2. Select Image Files
  ipcMain.handle('dialog:select-images', async () => {
    const settings = store.getSettings()
    const defaultPath =
      settings.lastImageFolder && fs.existsSync(settings.lastImageFolder)
        ? settings.lastImageFolder
        : undefined

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Image / Photo Files for Posts',
      defaultPath,
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Image Files', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return []
    }

    const active = store.getActiveAccount()
    const selectedPage =
      active?.availablePages?.find((p) => p.isSelected) || active?.availablePages?.[0]

    const imageItems: ReelPost[] = result.filePaths.map((filePath) => {
      if (!MediaDoctorService.validateMediaFile(filePath).isValid)
        throw new Error('Check image format: ' + path.basename(filePath))
      const stats = fs.statSync(filePath)
      const fileName = path.basename(filePath)
      return {
        id: `post_img_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        postType: 'image',
        imagePaths: [filePath],
        fileName,
        fileSize: stats.size,
        caption: '',
        hashtags: [],
        tags: [],
        crossPostToInstagram: false,
        publishMode: 'draft',
        shareToStory: false,
        closedCaptions: false,
        targetPageId: selectedPage?.pageId || selectedPage?.id,
        targetPageName: selectedPage?.name || active?.fbPageName || 'Main Page',
        targetMetaUrl: selectedPage?.metaUrl,
        status: 'idle',
        progress: 0,
        statusMessage: 'Ready (Image Post)',
        createdAt: new Date().toISOString()
      }
    })

    return imageItems
  })

  // 3. Select Folder (Videos or Images)
  ipcMain.handle('dialog:select-folder', async (_, currentPath?: string) => {
    const settings = store.getSettings()
    const defaultPath = currentPath || settings.lastVideoFolder

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Folder Containing Media',
      defaultPath: defaultPath && fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ['openDirectory']
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    const selectedFolder = result.filePaths[0]
    store.saveSettings({ lastVideoFolder: selectedFolder })
    return selectedFolder
  })

  // 4. Select Titles Text File
  ipcMain.handle('dialog:select-titles-file', async (_, currentPath?: string) => {
    const settings = store.getSettings()
    const defaultPath = currentPath || settings.lastTitlesFile

    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Text File Containing Titles / Captions',
      defaultPath: defaultPath && fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ['openFile'],
      filters: [{ name: 'Text Files', extensions: ['txt'] }]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    const selectedFile = result.filePaths[0]
    store.saveSettings({ lastTitlesFile: selectedFile })
    return selectedFile
  })

  // 4b. Select Browser Executable (.exe)
  ipcMain.handle('dialog:select-executable', async (_, defaultPath?: string) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select a supported browser executable',
      defaultPath: defaultPath && fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ['openFile'],
      filters: [{ name: 'Executables', extensions: ['exe', 'app', 'bin', '*'] }]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  })

  // 5. Batch Generate from Folder & Titles File (Reels / Videos)
  ipcMain.handle('batch:generate-from-folder', async (_, config: AutoBatchConfig) => {
    const folder = config.videoFolder || ''
    const titlesPath = config.titlesFile || ''

    if (!fs.existsSync(folder)) {
      throw new Error(`Video folder does not exist: ${folder}`)
    }

    const allFiles = fs.readdirSync(folder)
    const validExtensions = ['.mp4', '.mov', '.mkv', '.avi', '.webm']
    const videoFiles = allFiles
      .filter(
        (file) =>
          validExtensions.includes(path.extname(file).toLowerCase()) &&
          MediaDoctorService.validateMediaFile(path.join(folder, file)).isValid
      )
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))

    if (videoFiles.length === 0) {
      throw new Error(`No video files found in: ${folder}`)
    }

    const { titles: titlesList, sourceFile } = findTitlesForFolder(folder, titlesPath)
    if (sourceFile) {
      console.log(`[Batch] Auto-detected titles from: ${sourceFile} (${titlesList.length} titles)`)
    }

    store.saveSettings({
      lastVideoFolder: folder,
      lastTitlesFile: titlesPath,
      defaultIntervalHours: config.intervalHours || 5
    })

    const active = store.getActiveAccount()
    const selectedPage = config.targetPageId
      ? store.getPageById(config.targetPageId)
      : active?.availablePages?.find((p) => p.isSelected) || active?.availablePages?.[0]

    const targetPageId = config.targetPageId || selectedPage?.pageId || selectedPage?.id
    const targetPageName =
      config.targetPageName || selectedPage?.name || active?.fbPageName || 'Main Page'
    const targetMetaUrl = config.targetMetaUrl || selectedPage?.metaUrl
    const settings = store.getSettings()

    const generatedPosts: ReelPost[] = videoFiles.map((fileName, index) => {
      const fullPath = path.join(folder, fileName)
      const stats = fs.statSync(fullPath)

      const rawTitle =
        titlesList.length > 0
          ? titlesList[index % titlesList.length]
          : beautifyFileName(fileName, settings.autoCapitalizeTitles ?? true)
      const finalCaption = formatCaptionWithHashtags(
        rawTitle,
        settings.defaultHashtags,
        settings.autoCapitalizeTitles
      )
      const hashMatches = finalCaption.match(/#[\w]+/g) || []
      const hashtags = Array.from(new Set(hashMatches.map((h) => h.replace('#', '').toLowerCase())))

      return {
        id: `post_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 5)}`,
        postType: 'reel',
        videoPath: fullPath,
        fileName,
        fileSize: stats.size,
        caption: finalCaption,
        hashtags,
        tags: [],
        crossPostToInstagram: config.crossPostToInstagram,
        publishMode: config.publishMode || 'draft',
        shareToStory: config.shareToStory,
        closedCaptions: config.closedCaptions,
        targetPageId,
        targetPageName,
        targetMetaUrl,
        status: 'idle',
        progress: 0,
        statusMessage: `Ready (Clip #${index + 1})`,
        createdAt: new Date().toISOString()
      }
    })

    return generatedPosts
  })

  // 6. Batch Generate Image Posts from Folder
  ipcMain.handle('batch:generate-images-from-folder', async (_, config: AutoBatchConfig) => {
    const folder = config.imageFolder || config.videoFolder || ''
    const titlesPath = config.titlesFile || ''

    if (!fs.existsSync(folder)) {
      throw new Error(`Images folder does not exist: ${folder}`)
    }

    const allFiles = fs.readdirSync(folder)
    const validExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif']
    const imageFiles = allFiles
      .filter(
        (file) =>
          validExtensions.includes(path.extname(file).toLowerCase()) &&
          MediaDoctorService.validateMediaFile(path.join(folder, file)).isValid
      )
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))

    if (imageFiles.length === 0) {
      throw new Error(`No image files found in: ${folder}`)
    }

    const { titles: titlesList, sourceFile } = findTitlesForFolder(folder, titlesPath)
    if (sourceFile) {
      console.log(
        `[Batch] Auto-detected image titles from: ${sourceFile} (${titlesList.length} titles)`
      )
    }

    const active = store.getActiveAccount()
    const selectedPage = config.targetPageId
      ? store.getPageById(config.targetPageId)
      : active?.availablePages?.find((p) => p.isSelected) || active?.availablePages?.[0]

    const targetPageId = config.targetPageId || selectedPage?.pageId || selectedPage?.id
    const targetPageName =
      config.targetPageName || selectedPage?.name || active?.fbPageName || 'Main Page'
    const targetMetaUrl = config.targetMetaUrl || selectedPage?.metaUrl
    const settings = store.getSettings()

    const generatedPosts: ReelPost[] = imageFiles.map((fileName, index) => {
      const fullPath = path.join(folder, fileName)
      const stats = fs.statSync(fullPath)

      const rawTitle =
        titlesList.length > 0
          ? titlesList[index % titlesList.length]
          : beautifyFileName(fileName, settings.autoCapitalizeTitles ?? true)
      const finalCaption = formatCaptionWithHashtags(
        rawTitle,
        settings.defaultHashtags,
        settings.autoCapitalizeTitles
      )
      const hashMatches = finalCaption.match(/#[\w]+/g) || []
      const hashtags = Array.from(new Set(hashMatches.map((h) => h.replace('#', '').toLowerCase())))

      return {
        id: `post_img_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 5)}`,
        postType: 'image',
        imagePaths: [fullPath],
        fileName,
        fileSize: stats.size,
        caption: finalCaption,
        hashtags,
        tags: [],
        crossPostToInstagram: config.crossPostToInstagram,
        publishMode: config.publishMode || 'draft',
        shareToStory: false,
        closedCaptions: false,
        targetPageId,
        targetPageName,
        targetMetaUrl,
        status: 'idle',
        progress: 0,
        statusMessage: `Ready (Photo #${index + 1})`,
        createdAt: new Date().toISOString()
      }
    })

    return generatedPosts
  })

  // 7. Batch Generate Text Posts from .txt file (1 line = 1 status post)
  ipcMain.handle('batch:generate-text-posts', async (_, config: AutoBatchConfig) => {
    const titlesPath = config.titlesFile || ''

    if (!titlesPath || !fs.existsSync(titlesPath)) {
      throw new Error(`Text file does not exist: ${titlesPath}`)
    }

    const stat = fs.lstatSync(titlesPath)
    if (
      !stat.isFile() ||
      path.extname(titlesPath).toLowerCase() !== '.txt' ||
      stat.size > 16 * 1024 * 1024
    )
      throw new Error('Select a local .txt file up to 16 MiB.')

    const fileContent = fs.readFileSync(titlesPath, 'utf8')
    const lines = fileContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)

    if (lines.length === 0) {
      throw new Error(`No text lines found in: ${titlesPath}`)
    }

    const active = store.getActiveAccount()
    const selectedPage = config.targetPageId
      ? store.getPageById(config.targetPageId)
      : active?.availablePages?.find((p) => p.isSelected) || active?.availablePages?.[0]

    const targetPageId = config.targetPageId || selectedPage?.pageId || selectedPage?.id
    const targetPageName =
      config.targetPageName || selectedPage?.name || active?.fbPageName || 'Main Page'
    const targetMetaUrl = config.targetMetaUrl || selectedPage?.metaUrl

    const generatedPosts: ReelPost[] = lines.map((textLine, index) => {
      const hashMatches = textLine.match(/#[\w]+/g) || []
      const hashtags = Array.from(new Set(hashMatches.map((h) => h.replace('#', '').toLowerCase())))

      return {
        id: `post_txt_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 5)}`,
        postType: 'text',
        fileName: `Status Post #${index + 1}`,
        fileSize: textLine.length,
        caption: textLine,
        hashtags,
        tags: [],
        crossPostToInstagram: false,
        publishMode: config.publishMode || 'draft',
        shareToStory: false,
        closedCaptions: false,
        targetPageId,
        targetPageName,
        targetMetaUrl,
        status: 'idle',
        progress: 0,
        statusMessage: `Ready (Text Post #${index + 1})`,
        createdAt: new Date().toISOString()
      }
    })

    return generatedPosts
  })

  // 8. Profile & Account Handlers
  ipcMain.handle('profile:get-all', () => {
    return store.getProfiles()
  })

  ipcMain.handle('profile:get-active', () => {
    return store.getActiveProfile()
  })

  ipcMain.handle('profile:create', async (_, name?: string, description?: string) => {
    const newProf = store.createProfile(name || 'New Facebook Account', description)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('account:updated', newProf)
    }
    return newProf
  })

  ipcMain.handle('profile:update', (_, profileId: string, updates: Partial<FacebookProfile>) => {
    const updated = store.updateProfile(profileId, {
      name: updates.name?.trim() || store.getProfile(profileId)?.name || 'Profile'
    })
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return updated
  })

  ipcMain.handle('profile:delete', async (_, profileId: string) => {
    stopped()
    const old = store.getProfile(profileId)
    const res = store.deleteProfile(profileId)
    if (res)
      old?.pages.forEach((p) => {
        if (p.pageId) PageApi.clear(p.pageId)
      })
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return res
  })

  ipcMain.handle('profile:set-active', async (_, profileId: string) => {
    const active = store.setActiveProfile(profileId)
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return active
  })

  ipcMain.handle('page:validate-url', (_, url: string) => {
    return AppStore.parseMetaUrl(url)
  })

  // Page Operations
  ipcMain.handle('page:add', (_, profileId: string, pageData: PageRegistration) => {
    const newPage = store.addPageToProfile(profileId, pageData)
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return newPage
  })

  ipcMain.handle(
    'page:update',
    (_, profileId: string, pageId: string, updates: Partial<PageAsset>) => {
      stopped()
      const updated = store.updatePage(profileId, pageId, updates)
      if (!updated) throw new Error('Page no longer exists.')
      mainWindow.webContents.send('queue:changed', store.getQueue())
      const active = store.getActiveProfile()
      if (mainWindow && !mainWindow.isDestroyed() && active) {
        mainWindow.webContents.send('account:updated', active)
      }
      return updated
    }
  )

  ipcMain.handle('page:delete', (_, profileIdOrPageId: string, maybePageId?: string) => {
    stopped()
    const removed = store.getPageById(maybePageId || profileIdOrPageId)
    let res = false
    if (maybePageId) {
      res = store.deletePage(profileIdOrPageId, maybePageId)
    } else {
      res = store.deletePage(store.getActiveProfile()?.id || '', profileIdOrPageId)
    }
    if (res && removed?.pageId) PageApi.clear(removed.pageId)
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return res
  })

  ipcMain.handle('page:set-selected', (_, profileId: string, pageIdentifier: string) => {
    const selected = store.setSelectedPage(profileId, pageIdentifier)
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return selected
  })

  // Phase 4: Bulk Page Actions & Follower Tracking
  ipcMain.handle(
    'page:apply-selection',
    (_, selection: PageSelection, action: PageSelectionAction) => {
      stopped()
      const ids = store.applyPageSelection(selection, action)
      if (action === 'delete') for (const id of ids) PageApi.clear(id)
      mainWindow.webContents.send('account:updated', store.getActiveProfile())
      return ids.length
    }
  )
  ipcMain.handle(
    'page:bulk-update',
    (_, profileId: string, pageIds: string[], updates: Partial<PageAsset>) => {
      stopped()
      const updated = store.bulkUpdatePages(profileId, pageIds, updates)
      const active = store.getActiveProfile()
      if (mainWindow && !mainWindow.isDestroyed() && active) {
        mainWindow.webContents.send('account:updated', active)
      }
      return updated
    }
  )

  ipcMain.handle('page:bulk-delete', (_, profileId: string, pageIds: string[]) => {
    stopped()
    const pages = pageIds.map((id) => store.getPageById(id))
    const res = store.bulkDeletePages(profileId, pageIds)
    if (res)
      pages.forEach((pg) => {
        if (pg?.pageId) PageApi.clear(pg.pageId)
      })
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return res
  })

  ipcMain.handle('page:update-followers', (_, profileId: string, pageId: string, count: number) => {
    const updated = store.updatePageFollowers(profileId, pageId, count)
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return updated
  })

  ipcMain.handle(
    'page:add-custom',
    (_, pageData: { name: string; metaUrl: string; igUsername?: string }) => {
      const newPage = store.addCustomPage(pageData)
      const active = store.getActiveAccount()
      if (mainWindow && !mainWindow.isDestroyed() && active) {
        mainWindow.webContents.send('account:updated', active)
      }
      return newPage
    }
  )

  ipcMain.handle('page:update-config', (_, pageId: string, updates: Partial<PageAsset>) => {
    stopped()
    const updated = store.updatePageConfig(pageId, updates)
    const active = store.getActiveAccount()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return updated
  })

  ipcMain.handle('auth:create-account', async (_, name?: string) => {
    const newAcc = store.createNewAccount(name || 'New Facebook ID')
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('account:updated', newAcc)
    }
    return newAcc
  })

  ipcMain.handle('auth:get-accounts', () => {
    return store.getAccounts()
  })

  ipcMain.handle('auth:get-active', () => {
    return store.getActiveAccount()
  })

  ipcMain.handle('auth:set-active-account', async (_, id: string) => {
    const acc = store.setActiveAccount(id)
    if (mainWindow && !mainWindow.isDestroyed() && acc) {
      mainWindow.webContents.send('account:updated', acc)
    }
    return acc
  })

  ipcMain.handle('auth:set-active-page', (_, pageName: string, igUsername?: string) => {
    store.setActivePage(pageName, igUsername)
    return store.getActiveAccount()
  })

  ipcMain.handle('auth:delete-account', async (_, id: string) => {
    stopped()
    const old = store.getProfile(id)
    store.deleteAccount(id)
    old?.pages.forEach((p) => {
      if (p.pageId) PageApi.clear(p.pageId)
    })
    return true
  })

  ipcMain.handle('batch:generate-multi-page', async (_, req: MultiPageBatchRequest) => {
    const allPosts: ReelPost[] = []
    const startTime = Date.now()
    const settings = store.getSettings()

    for (const pageId of req.pageIds) {
      const matches = store
        .getProfiles()
        .flatMap((profile) =>
          profile.pages
            .filter((pg) => pg.id === pageId || pg.pageId === pageId)
            .map((page) => ({ profile, page }))
        )
      if (matches.length !== 1 || matches[0].page.isEnabled === false)
        throw new Error('Select an enabled Page from a single profile.')
      const { profile, page: pageAsset } = matches[0]
      if (!pageAsset) continue

      const validExtensions =
        req.postType === 'image'
          ? ['.jpg', '.jpeg', '.png', '.webp', '.gif']
          : ['.mp4', '.mov', '.mkv', '.avi', '.webm']

      const titlesPath = pageAsset.titlesFile || ''

      const folder = req.postType === 'image' ? pageAsset.imageFolder : pageAsset.videoFolder
      if (!folder || !fs.existsSync(folder)) continue
      const { titles: titlesList } = findTitlesForFolder(folder, titlesPath)
      const mediaEntries = fs
        .readdirSync(folder)
        .filter((file) => validExtensions.includes(path.extname(file).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
        .map((fileName) => ({ fileName, fullPath: path.join(folder, fileName), titlesList }))
        .filter((entry) => MediaDoctorService.validateMediaFile(entry.fullPath).isValid)
      if (mediaEntries.length === 0) continue

      const postsForPage: ReelPost[] = mediaEntries.map((entry, index) => {
        let fileSize = 0
        try {
          fileSize = fs.statSync(entry.fullPath).size
        } catch {}

        const rawTitle =
          entry.titlesList.length > 0
            ? entry.titlesList[index % entry.titlesList.length]
            : beautifyFileName(entry.fileName, settings.autoCapitalizeTitles ?? true)
        const finalCaption = formatCaptionWithHashtags(
          rawTitle,
          settings.defaultHashtags,
          settings.autoCapitalizeTitles
        )
        const hashMatches = finalCaption.match(/#[\w]+/g) || []
        const hashtags = Array.from(
          new Set(hashMatches.map((h) => h.replace('#', '').toLowerCase()))
        )

        return {
          id: `post_${pageAsset.name.slice(0, 4)}_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 4)}`,
          postType: req.postType,
          videoPath:
            req.postType === 'reel' || req.postType === 'video' ? entry.fullPath : undefined,
          imagePaths: req.postType === 'image' ? [entry.fullPath] : undefined,
          fileName: entry.fileName,
          fileSize,
          caption: finalCaption,
          hashtags,
          tags: pageAsset.tags || [],
          crossPostToInstagram: req.crossPostToInstagram,
          publishMode: req.publishMode || 'draft',
          targetProfileId: profile.id,
          scheduledTime:
            req.publishMode === 'schedule'
              ? new Date(startTime + (index + 1) * (req.intervalHours || 5) * 3600000).toISOString()
              : undefined,
          shareToStory: false,
          closedCaptions: true,
          targetPageId: pageAsset.pageId || pageAsset.id,
          targetPageName: pageAsset.name,
          targetMetaUrl: pageAsset.metaUrl,
          status: 'idle',
          progress: 0,
          statusMessage: `Ready (${pageAsset.name} #${index + 1})`,
          createdAt: new Date().toISOString()
        }
      })

      allPosts.push(...postsForPage)
    }

    return req.interleavePages !== false ? AppStore.interleavePosts(allPosts) : allPosts
  })

  // 9. Queue Handlers
  ipcMain.handle('queue:get', () => {
    return store.getQueue()
  })

  ipcMain.handle('queue:get-status', () => {
    return QueueService.getStatus()
  })

  ipcMain.handle('queue:reset-circuit-breaker', () => {
    QueueService.resetCircuitBreaker()
    return QueueService.getCircuitBreakerStatus()
  })

  ipcMain.handle('queue:get-circuit-breaker-status', () => {
    return QueueService.getCircuitBreakerStatus()
  })

  ipcMain.handle('queue:auto-pilot-wake-now', () => {
    return QueueService.wakeUpNow(mainWindow)
  })

  ipcMain.handle('queue:auto-pilot-replenish-now', () => {
    return QueueService.replenishNow(mainWindow)
  })

  ipcMain.handle('queue:set-auto-pilot-enabled', (_, enabled: boolean) => {
    QueueService.setAutoPilotEnabled(enabled, mainWindow)
    return true
  })

  ipcMain.handle('queue:pause', () => {
    QueueService.pauseQueue(mainWindow)
    return QueueService.getStatus()
  })

  ipcMain.handle('queue:resume', () => {
    QueueService.resumeQueue(mainWindow)
    return QueueService.getStatus()
  })

  ipcMain.handle('queue:emergency-stop', () => {
    QueueService.emergencyStop(mainWindow)
    return QueueService.getStatus()
  })

  ipcMain.handle('queue:add', (_, items: ReelPost | ReelPost[]) => {
    store.addToQueue(items)
    QueueService.notifyStatusChanged()
    return store.getQueue()
  })

  ipcMain.handle('queue:update', (_, id: string, updates: Partial<ReelPost>) => {
    stopped()
    const row = store.getQueue().find((p) => p.id === id)
    if (!row || !['idle', 'failed'].includes(row.status))
      throw new Error('Only pending and failed rows can be edited.')
    const { caption, hashtags, publishMode, scheduledTime, crossPostToInstagram } = updates
    if (!publishMode || !['draft', 'now', 'schedule'].includes(publishMode))
      throw new Error('Select a publish mode.')
    if (publishMode === 'schedule' && !isValidSchedule(scheduledTime || ''))
      throw new Error('Choose a future date.')
    if (row.postType === 'text' && !(caption ?? row.caption).trim())
      throw new Error('Enter a caption.')
    const scheduled =
      publishMode === 'schedule' ? new Date(scheduledTime!).toISOString() : undefined
    const updated = store.updateQueueItem(id, {
      caption: caption ?? row.caption,
      hashtags: hashtags ?? row.hashtags,
      publishMode,
      crossPostToInstagram: crossPostToInstagram ?? row.crossPostToInstagram,
      scheduledTimeSlot: undefined,
      scheduledTime: scheduled,
      scheduledDate: publishMode === 'schedule' ? localDate(new Date(scheduledTime!)) : undefined,
      statusMessage:
        publishMode === 'draft'
          ? 'Local draft'
          : publishMode === 'schedule'
            ? 'Scheduled locally'
            : 'Ready'
    })
    QueueService.notifyStatusChanged()
    return updated
  })

  ipcMain.handle('queue:retry-item', (_, id: string) => {
    stopped()
    const res = store.retryQueueItem(id)
    QueueService.notifyStatusChanged()
    return res
  })

  ipcMain.handle('queue:retry-all-failed', () => {
    stopped()
    const updated = store.retryAllFailed()
    QueueService.notifyStatusChanged()
    return updated
  })

  ipcMain.handle('queue:remove', (_, id: string) => {
    stopped()
    store.deleteFromQueue(id)
    QueueService.notifyStatusChanged()
    return store.getQueue()
  })

  ipcMain.handle('queue:clear-completed', () => {
    stopped()
    store.clearCompleted()
    QueueService.notifyStatusChanged()
    return store.getQueue()
  })
  ipcMain.handle('queue:clear', () => {
    stopped()
    store.clearQueue()
    QueueService.notifyStatusChanged()
    return []
  })

  ipcMain.handle('queue:start', (_, ids?: string[]) => {
    return QueueService.startQueue(mainWindow, ids)
  })

  ipcMain.handle('queue:stop', () => {
    QueueService.stopQueue(mainWindow)
    return true
  })

  ipcMain.handle('queue:publish-now', async (_, post: ReelPost) => {
    return QueueService.startQueue(mainWindow, post.id)
  })

  // 10. History and Logs
  ipcMain.handle('history:get', () => {
    return store.getHistory()
  })

  ipcMain.handle('history:clear', () => {
    store.clearHistory()
    return []
  })

  ipcMain.handle('logs:get', () => {
    return store.getLogs()
  })

  ipcMain.handle('logs:clear', () => {
    store.clearLogs()
    return []
  })

  ipcMain.handle('settings:get', () => {
    return store.getSettings()
  })

  ipcMain.handle('settings:save', (_, settings: Partial<AppSettings>) => {
    if (settings.browserPath && !BrowserFinder.findBestBrowser(settings.browserPath))
      throw new Error('Choose a valid browser or Auto.')
    if (settings.watchedFolders) FolderWatcherService.validateSelection(settings.watchedFolders)
    const saved = store.saveSettings(settings)
    if ('watchedFolders' in settings || 'autoWatchFoldersEnabled' in settings)
      FolderWatcherService.initialize(mainWindow)
    if (settings.autoPilotEnabled === false) TikTokMonitorService.cancelPending()
    return saved
  })

  ipcMain.handle('app:reset-data', async () => {
    canReplaceWorkspace()
    BackupService.checkpoint()
    TikTokMonitorService.cancelPending()
    const res = store.resetAllData()
    PageApi.clear()
    FolderWatcherService.stopWatching()
    QueueService.resetCircuitBreaker()
    CrashRecoveryService.dismissReport()
    const active = store.getActiveProfile()
    if (mainWindow && !mainWindow.isDestroyed() && active) {
      mainWindow.webContents.send('account:updated', active)
    }
    return res
  })

  ipcMain.handle('csv:export-campaign', async (_, rows: BulkCampaignRow[]) => {
    const defaultName = `meta_bulk_campaign_${Date.now()}.csv`
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Bulk Campaign CSV',
      defaultPath: defaultName,
      filters: [{ name: 'CSV File', extensions: ['csv'] }]
    })

    if (result.canceled || !result.filePath) {
      return false
    }

    return CsvService.exportCampaignToCsv(rows, result.filePath)
  })

  ipcMain.handle('csv:import-campaign', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Bulk Campaign CSV',
      properties: ['openFile'],
      filters: [{ name: 'CSV File', extensions: ['csv'] }]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return []
    }

    return CsvService.importCampaignFromCsv(result.filePaths[0])
  })

  ipcMain.handle(
    'csv:save-and-queue',
    async (_, rows: BulkCampaignRow[], startImmediately = false) => {
      const queuePosts = CsvService.convertBulkRowsToQueueItems(rows)
      store.addToQueue(queuePosts)
      QueueService.notifyStatusChanged()
      if (startImmediately) {
        await QueueService.startQueue(
          mainWindow,
          queuePosts.map((p) => p.id)
        ).catch(() => false)
      }
      return store.getQueue()
    }
  )

  // 15. Queue Reordering & Fleet Interleaving
  ipcMain.handle('queue:reorder', (_, orderedIds: string[]) => {
    stopped()
    const res = store.reorderQueue(orderedIds)
    QueueService.notifyStatusChanged()
    return res
  })

  ipcMain.handle('queue:interleave', () => {
    stopped()
    const res = store.interleaveQueue()
    QueueService.notifyStatusChanged()
    return res
  })

  ipcMain.handle('queue:move-item', (_, id: string, direction: 'up' | 'down') => {
    stopped()
    const res = store.moveQueueItem(id, direction)
    QueueService.notifyStatusChanged()
    return res
  })

  // 16. Select Custom Thumbnail Image
  ipcMain.handle('dialog:select-thumbnail', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Custom Reel Thumbnail / Cover Image',
      properties: ['openFile'],
      filters: [{ name: 'Image Files', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  })

  // 17. Windows Auto-Launch setting
  ipcMain.handle('app:set-auto-launch', (_, enabled: boolean) => {
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath
      })
      store.saveSettings({ autoLaunchOnStartup: enabled })
      return true
    } catch (e) {
      console.error('Failed to set login item settings:', e)
      return false
    }
  })

  // 18. Browser Discovery & Legacy PC Diagnostics
  ipcMain.handle('system:get-installed-browsers', () => {
    return BrowserFinder.getAllInstalledBrowsers()
  })

  ipcMain.handle('system:get-best-browser', (_, customPath?: string) => {
    return BrowserFinder.findBestBrowser(customPath ?? store.getSettings().browserPath)
  })

  ipcMain.handle('system:get-diagnostics', () => {
    const tools = BinResolver.getBinaries()
    return {
      ...BrowserFinder.getSystemDiagnostics(),
      mediaTools: {
        ffmpeg: !!tools.ffmpegPath,
        ffprobe: !!tools.ffprobePath,
        ytDlp: !!tools.ytDlpPath
      }
    }
  })

  // 19. Local Data Storage & Explorer
  ipcMain.handle('system:get-data-path', () => {
    return DataPathManager.getDataRoot()
  })

  ipcMain.handle('system:open-data-folder', async () => {
    const dataDir = DataPathManager.getDataRoot()
    if (await shell.openPath(dataDir)) throw new Error('Could not open the data folder.')
    return true
  })

  // 20. Discord-Style Splash Transition
  ipcMain.handle('app:finish-splash', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setMinimumSize(1024, 700)
      mainWindow.setSize(1280, 840, true)
      mainWindow.setResizable(true)
      mainWindow.center()
      return true
    }
    return false
  })

  // 22. Discord Webhook Bot
  ipcMain.handle('tools:test-discord-webhook', async (_, webhookUrl: string) => {
    return await DiscordWebhookService.sendTestNotification(webhookUrl)
  })

  // 22b. Telegram Alert Bot
  ipcMain.handle(
    'tools:test-telegram',
    async (_, { botToken, chatId }: { botToken: string; chatId: string }) => {
      return await TelegramNotificationService.sendTestNotification(botToken, chatId)
    }
  )

  // 22c. Video Duplicate Repost Detector
  ipcMain.handle('tools:check-video-duplicate', async (_, filePath: string) => {
    try {
      if (!filePath || !fs.existsSync(filePath)) {
        return { isDuplicate: false }
      }
      const hash = await MediaIndex.getFileHash(filePath)
      if (!hash) return { isDuplicate: false }
      return store.isHashPosted(hash)
    } catch {
      return { isDuplicate: false }
    }
  })

  // 22d. Native Windows Desktop Notification Test
  ipcMain.handle('tools:test-desktop-notification', () => {
    DesktopNotificationService.showNotification(
      'Facebook Manager — System Alert',
      'Windows native desktop notifications are active and functioning perfectly!'
    )
    return true
  })

  // 23. Spintax Dynamic Caption Generator
  ipcMain.handle('tools:spin-text', (_, template: string) => {
    return SpintaxService.spin(template)
  })

  ipcMain.handle('tools:spin-batch', (_, template: string, count: number) => {
    return SpintaxService.generateBatch(template, count)
  })

  ipcMain.handle('tools:get-spintax-templates', () => {
    return SpintaxService.getDefaultTemplates()
  })

  // 24. 1-Click Video Downloader
  ipcMain.handle('tools:download-video', async (_, url: string, targetFolder?: string) => {
    return await VideoDownloaderService.downloadVideo(url, targetFolder)
  })

  ipcMain.handle('tools:download-batch', async (_, urls: string[], targetFolder?: string) => {
    return await VideoDownloaderService.downloadBatch(urls, targetFolder, mainWindow)
  })

  // 25. Auto-Watch Dropzone Folders
  ipcMain.handle('tools:start-folder-watcher', () => {
    FolderWatcherService.startWatching()
    return true
  })

  ipcMain.handle('tools:stop-folder-watcher', () => {
    FolderWatcherService.stopWatching()
    return true
  })

  // 27. Custom Titanium Window Controls
  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize()
    }
  })

  ipcMain.handle('window:maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize()
      } else {
        mainWindow.maximize()
      }
      return mainWindow.isMaximized()
    }
    return false
  })

  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close()
    }
  })

  ipcMain.handle('window:is-maximized', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      return mainWindow.isMaximized()
    }
    return false
  })

  // 28. Precision Folder Diagnostics (Live Media Counts & Missing Alert)
  ipcMain.handle('pages:get-folder-stats', (_, folders: string[]) => {
    const results: Record<string, { exists: boolean; videoCount: number; imageCount: number }> = {}
    const videoExts = new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm'])
    const imageExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

    for (const folder of folders) {
      if (!folder || typeof folder !== 'string') continue
      const cleanPath = path.normalize(folder.trim())
      if (!fs.existsSync(cleanPath)) {
        results[folder] = { exists: false, videoCount: 0, imageCount: 0 }
        continue
      }

      try {
        const stats = fs.statSync(cleanPath)
        if (!stats.isDirectory()) {
          results[folder] = { exists: false, videoCount: 0, imageCount: 0 }
          continue
        }

        const entries = fs.readdirSync(cleanPath)
        let vCount = 0
        let iCount = 0

        for (const entry of entries) {
          const ext = path.extname(entry).toLowerCase()
          if (
            !(videoExts.has(ext) || imageExts.has(ext)) ||
            !MediaDoctorService.validateMediaFile(path.join(cleanPath, entry)).isValid
          )
            continue
          if (videoExts.has(ext)) vCount++
          else if (imageExts.has(ext)) iCount++
        }

        results[folder] = { exists: true, videoCount: vCount, imageCount: iCount }
      } catch {
        results[folder] = { exists: false, videoCount: 0, imageCount: 0 }
      }
    }

    return results
  })

  // 29. 1-Click Open Downloaded Video in System Player
  ipcMain.handle('tools:open-download-folder', async (_, folder?: string) => {
    const selected = folder || path.join(DataPathManager.getDataRoot(), 'Downloads')
    if (!folder) fs.mkdirSync(selected, { recursive: true })
    if (
      !path.isAbsolute(selected) ||
      selected.startsWith('\\\\') ||
      !fs.lstatSync(selected).isDirectory()
    )
      throw new Error('Choose a local folder.')
    if (await shell.openPath(selected)) throw new Error('Unable to open download folder.')
  })
  ipcMain.handle('tools:open-video-file', async (_, filePath: string) => {
    if (!filePath || typeof filePath !== 'string') return false
    const clean = path.normalize(filePath.trim())
    if (
      /\.(mp4|mov|webm|mkv|avi|mp3|m4a|png|jpg|jpeg|webp)$/i.test(clean) &&
      fs.existsSync(clean) &&
      fs.statSync(clean).isFile()
    ) {
      return (await shell.openPath(clean)) === ''
    }
    return false
  })

  // Crash Recovery & Interrupted Sessions
  ipcMain.handle('crash:get-report', () => {
    return CrashRecoveryService.getLastReport()
  })

  ipcMain.handle('crash:resume-queue', () => {
    return CrashRecoveryService.resumeQueue(mainWindow)
  })

  ipcMain.handle('crash:dismiss', () => {
    return CrashRecoveryService.dismissReport()
  })

  ipcMain.handle('system:open-external-url', async (_, url: string) => {
    return BrowserFinder.open(url, store.getSettings().browserPath)
  })
  // 32. Media Duplication & Analysis Handlers
  ipcMain.handle('media:check-duplicates', async (_, filePaths: string[]) => {
    return await MediaIndex.checkBatchDuplicates(filePaths)
  })

  ipcMain.handle('media:detect-post-type', (_, filePath: string) => {
    return MediaIndex.detectPostType(filePath)
  })

  // 33. Phase 3: Queue & Schedule Intelligence Handlers
  ipcMain.handle('queue:align-peak-hours', (_, peakSlots?: string[]) => {
    const queue = store.getQueue()
    const slots = peakSlots || store.getSettings().peakHoursTimes
    const updated = ScheduleOptimizerService.alignToPeakHours(
      queue,
      slots,
      new Date(),
      store.getSettings().minPostGapHours
    )
    return confirmSchedule(queue, updated)
  })

  ipcMain.handle('queue:detect-conflicts', (_, minGapHours?: number) => {
    const queue = store.getQueue()
    const gap = minGapHours ?? store.getSettings().minPostGapHours ?? 2
    return ScheduleOptimizerService.detectScheduleConflicts(queue, gap)
  })

  ipcMain.handle('queue:resolve-conflicts', (_, minGapHours?: number) => {
    const queue = store.getQueue()
    const gap = minGapHours ?? store.getSettings().minPostGapHours ?? 2
    const updated = ScheduleOptimizerService.resolveConflictsWithSmartGaps(queue, gap)
    return confirmSchedule(queue, updated)
  })

  ipcMain.handle('queue:get-daily-stats', () => {
    return {
      dailyCounts: Object.fromEntries(
        Object.entries(store.getAllDailyPublishCounts()).filter(([, r]) => r.date === localDate())
      ),
      maxDaily: store.getSettings().maxPostsPerPagePerDay || 5,
      pageLimits: store.getAllPageDailyLimits(),
      profileDailyCounts: store.getAllDailyProfilePublishCounts()
    }
  })

  ipcMain.handle('pages:set-daily-limit', (_, profileId: string, pageId: string, limit: number) => {
    stopped()
    return store.setPageLimits([{ profileId, pageId, limit }])[0]
  })

  ipcMain.handle(
    'pages:bulk-set-daily-limit',
    (_, updates: { profileId: string; pageId: string; limit: number }[]) => {
      stopped()
      return store.setPageLimits(updates)
    }
  )

  ipcMain.handle('tools:send-weekly-discord-report', async (_, customUrl?: string) => {
    return await DiscordWebhookService.sendWeeklyReport(customUrl)
  })

  // 35. Phase 6: Downloaders & Backup/Sync Handlers
  ipcMain.handle('downloader:cancel', () => VideoDownloaderService.cancelBatch())
  ipcMain.handle('downloader:download-batch-advanced', async (_, req: DownloadBatchRequest) => {
    return await VideoDownloaderService.downloadBatchAdvanced(req, mainWindow)
  })

  ipcMain.handle(
    'downloader:scrape-youtube-shorts',
    async (_, channelUrlOrHandle: string, maxItems = 15) => {
      return await VideoDownloaderService.scrapeYouTubeShorts(channelUrlOrHandle, maxItems)
    }
  )

  ipcMain.handle('backup:export-full-zip', async () => {
    const defaultName = 'FacebookManager_Planning_' + Date.now() + '.zip'
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow!, {
      title: 'Export Planning Workspace Backup (ZIP)',
      defaultPath: path.join(app.getPath('downloads'), defaultName),
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    })
    if (canceled || !filePath) {
      return { success: false, error: 'User cancelled export' }
    }
    return await BackupService.exportFullWorkspaceZip(filePath)
  })

  ipcMain.handle('backup:restore-full-zip', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow!, {
      title: 'Select Planning Workspace Backup ZIP to Restore',
      properties: ['openFile'],
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    })
    if (canceled || filePaths.length === 0) {
      return { success: false, error: 'User cancelled restore' }
    }
    canReplaceWorkspace()
    if (
      dialog.showMessageBoxSync(mainWindow, {
        message: 'Replace local profiles, queue, history and preferences?',
        detail:
          'Use trusted workspace backups only. Logs, integrations and channel settings will be reset. A recovery ZIP is created first.',
        buttons: ['Cancel', 'Restore'],
        cancelId: 0,
        defaultId: 0
      }) !== 1
    )
      return { success: false, error: 'User cancelled restore' }
    const result = BackupService.restoreFullWorkspaceZip(filePaths[0])
    TikTokMonitorService.cancelPending()
    PageApi.clear()
    FolderWatcherService.stopWatching()
    QueueService.resetCircuitBreaker()
    CrashRecoveryService.dismissReport()
    return result
  })

  ipcMain.handle('backup:run-scheduled', async () => {
    return await BackupService.runScheduledBackupIfDue()
  })

  ipcMain.handle('tools:cleanup-storage', async (_, olderThanDays?: number) => {
    return await BackupService.cleanupStorage(olderThanDays ?? 7)
  })

  // 36. TikTok Auto-Pilot & Creator Channel Sync Handlers
  ipcMain.handle('autopilot:get-creators', () => {
    return store.getMonitoredCreators()
  })

  ipcMain.handle('autopilot:add-creator', (_, creator: TikTokChannelMonitor) => {
    const normalized = TikTokMonitorService.normalizeTikTokUrl(creator.url)
    if (!normalized.username || normalized.username !== creator.username)
      throw new Error('Verify the creator profile again.')
    creator.url = normalized.url
    return store.addMonitoredCreator(creator)
  })

  ipcMain.handle(
    'autopilot:update-creator',
    (_, id: string, updates: Partial<TikTokChannelMonitor>) => {
      return store.updateMonitoredCreator(id, updates)
    }
  )

  ipcMain.handle('autopilot:delete-creator', (_, id: string) => {
    return store.deleteMonitoredCreator(id)
  })

  ipcMain.handle('autopilot:preview-creator', async (_, urlOrUsername: string) => {
    return await TikTokMonitorService.fetchCreatorPreview(urlOrUsername)
  })

  ipcMain.handle('autopilot:sync-one', async (_, creatorId: string) => {
    return await TikTokMonitorService.syncCreator(creatorId, mainWindow)
  })

  ipcMain.handle('autopilot:sync-all', async () => {
    return await TikTokMonitorService.syncAllCreators(mainWindow!)
  })

  ipcMain.handle('autopilot:get-status', () => {
    return TikTokMonitorService.getStatus()
  })

  // Initialize Auto-Pilot background scheduler
  TikTokMonitorService.startScheduler(mainWindow)
}
