import { contextBridge, ipcRenderer } from 'electron'
import {
  DetectedBrowser,
  SystemDiagnostics,
  CrashRecoveryReport,
  PageRegistration,
  PageSelection,
  PageSelectionAction,
  ChannelProgress,
  ScheduleConflict,
  AppSettings,
  AutoBatchConfig,
  AutomationLog,
  AutoPilotStatus,
  AutoPilotSyncResult,
  BulkCampaignRow,
  DownloadBatchRequest,
  FacebookPage,
  FacebookProfile,
  MultiPageBatchRequest,
  QueueStatusPayload,
  ReelPost,
  StorageCleanupResult,
  TikTokChannelMonitor,
  TikTokCreatorPreview,
  VideoDownloadItem
} from '../shared/types'

export const api = {
  onBackupCompleted: (callback: (date: string) => void) => {
    const handler = (_: Electron.IpcRendererEvent, date: string): void => callback(date)
    ipcRenderer.on('backup:completed', handler)
    return () => {
      ipcRenderer.removeListener('backup:completed', handler)
    }
  },
  connectPage: (id: string, token: string): Promise<string> =>
    ipcRenderer.invoke('pages:connect', id, token),
  connectedPages: (): Promise<string[]> => ipcRenderer.invoke('pages:connected'),
  disconnectPage: (id: string): Promise<void> => ipcRenderer.invoke('pages:disconnect', id),
  onQueueChanged: (callback: (rows: ReelPost[]) => void) => {
    const handle = (_: unknown, rows: ReelPost[]): void => callback(rows)
    ipcRenderer.on('queue:changed', handle)
    return () => void ipcRenderer.removeListener('queue:changed', handle)
  },
  onDailyStats: (callback: () => void) => {
    const handle = (): void => callback()
    ipcRenderer.on('queue:daily-stats-updated', handle)
    return () => void ipcRenderer.removeListener('queue:daily-stats-updated', handle)
  },
  // Profiles Management
  getProfiles: (): Promise<FacebookProfile[]> => ipcRenderer.invoke('profile:get-all'),
  getActiveProfile: (): Promise<FacebookProfile | undefined> =>
    ipcRenderer.invoke('profile:get-active'),
  createProfile: (name?: string, description?: string): Promise<FacebookProfile> =>
    ipcRenderer.invoke('profile:create', name, description),
  updateProfile: (
    profileId: string,
    updates: Partial<FacebookProfile>
  ): Promise<FacebookProfile | undefined> =>
    ipcRenderer.invoke('profile:update', profileId, updates),
  deleteProfile: (profileId: string): Promise<boolean> =>
    ipcRenderer.invoke('profile:delete', profileId),
  setActiveProfile: (profileId: string): Promise<FacebookProfile | undefined> =>
    ipcRenderer.invoke('profile:set-active', profileId),
  // Page URL Validation & Management
  validatePageUrl: (
    url: string
  ): Promise<{
    valid: boolean
    pageId?: string
    businessId?: string
    composerUrl?: string
    message: string
  }> => ipcRenderer.invoke('page:validate-url', url),
  addPage: (profileId: string, pageData: PageRegistration): Promise<FacebookPage> =>
    ipcRenderer.invoke('page:add', profileId, pageData),
  updatePage: (
    profileId: string,
    pageId: string,
    updates: Partial<FacebookPage>
  ): Promise<FacebookPage | undefined> =>
    ipcRenderer.invoke('page:update', profileId, pageId, updates),
  deletePage: (profileIdOrPageId: string, maybePageId?: string): Promise<boolean> =>
    ipcRenderer.invoke('page:delete', profileIdOrPageId, maybePageId),
  applyPageSelection: (selection: PageSelection, action: PageSelectionAction): Promise<number> =>
    ipcRenderer.invoke('page:apply-selection', selection, action),
  setSelectedPage: (profileId: string, pageId: string): Promise<FacebookPage | undefined> =>
    ipcRenderer.invoke('page:set-selected', profileId, pageId),
  bulkUpdatePages: (
    profileId: string,
    pageIds: string[],
    updates: Partial<FacebookPage>
  ): Promise<FacebookPage[]> => ipcRenderer.invoke('page:bulk-update', profileId, pageIds, updates),
  bulkDeletePages: (profileId: string, pageIds: string[]): Promise<boolean> =>
    ipcRenderer.invoke('page:bulk-delete', profileId, pageIds),
  updatePageFollowers: (
    profileId: string,
    pageId: string,
    count: number
  ): Promise<FacebookPage | undefined> =>
    ipcRenderer.invoke('page:update-followers', profileId, pageId, count),
  setPageDailyLimit: (
    profileId: string,
    pageId: string,
    limit: number
  ): Promise<FacebookPage | undefined> =>
    ipcRenderer.invoke('pages:set-daily-limit', profileId, pageId, limit),
  bulkSetPageDailyLimit: (
    updates: { profileId: string; pageId: string; limit: number }[]
  ): Promise<FacebookPage[]> => ipcRenderer.invoke('pages:bulk-set-daily-limit', updates),
  // Content Selection & Batch
  selectVideos: (): Promise<ReelPost[]> => ipcRenderer.invoke('dialog:select-videos'),
  selectImages: (): Promise<ReelPost[]> => ipcRenderer.invoke('dialog:select-images'),
  selectFolder: (currentPath?: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:select-folder', currentPath),
  selectTitlesFile: (currentPath?: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:select-titles-file', currentPath),
  generateBatchFromFolder: (config: AutoBatchConfig): Promise<ReelPost[]> =>
    ipcRenderer.invoke('batch:generate-from-folder', config),
  generateImagesFromFolder: (config: AutoBatchConfig): Promise<ReelPost[]> =>
    ipcRenderer.invoke('batch:generate-images-from-folder', config),
  generateTextPosts: (config: AutoBatchConfig): Promise<ReelPost[]> =>
    ipcRenderer.invoke('batch:generate-text-posts', config),
  generateMultiPageBatch: (req: MultiPageBatchRequest): Promise<ReelPost[]> =>
    ipcRenderer.invoke('batch:generate-multi-page', req),

  // Backward compatibility
  addCustomPage: (pageData: PageRegistration): Promise<FacebookPage> =>
    ipcRenderer.invoke('page:add-custom', pageData),
  updatePageConfig: (
    pageId: string,
    updates: Partial<FacebookPage>
  ): Promise<FacebookPage | undefined> => ipcRenderer.invoke('page:update-config', pageId, updates),
  getAccounts: (): Promise<FacebookProfile[]> => ipcRenderer.invoke('auth:get-accounts'),
  getActiveAccount: (): Promise<FacebookProfile | undefined> =>
    ipcRenderer.invoke('auth:get-active'),
  createAccount: (name?: string): Promise<FacebookProfile> =>
    ipcRenderer.invoke('auth:create-account', name),
  setActiveAccount: (id: string): Promise<FacebookProfile | undefined> =>
    ipcRenderer.invoke('auth:set-active-account', id),
  setActivePage: (pageName: string, igUsername?: string): Promise<FacebookProfile | undefined> =>
    ipcRenderer.invoke('auth:set-active-page', pageName, igUsername),
  deleteAccount: (id: string): Promise<boolean> => ipcRenderer.invoke('auth:delete-account', id),

  // Queue Operations
  getQueue: (): Promise<ReelPost[]> => ipcRenderer.invoke('queue:get'),
  addToQueue: (items: ReelPost | ReelPost[]): Promise<ReelPost[]> =>
    ipcRenderer.invoke('queue:add', items),
  updateQueueItem: (id: string, updates: Partial<ReelPost>): Promise<ReelPost | undefined> =>
    ipcRenderer.invoke('queue:update', id, updates),
  removeFromQueue: (id: string): Promise<ReelPost[]> => ipcRenderer.invoke('queue:remove', id),
  clearQueue: (): Promise<ReelPost[]> => ipcRenderer.invoke('queue:clear'),
  startQueue: (ids?: string[]): Promise<boolean> => ipcRenderer.invoke('queue:start', ids),
  pauseQueue: (): Promise<QueueStatusPayload> => ipcRenderer.invoke('queue:pause'),
  resumeQueue: (): Promise<QueueStatusPayload> => ipcRenderer.invoke('queue:resume'),
  emergencyStop: (): Promise<QueueStatusPayload> => ipcRenderer.invoke('queue:emergency-stop'),
  stopQueue: (): Promise<boolean> => ipcRenderer.invoke('queue:stop'),
  publishNow: (post: ReelPost): Promise<boolean> => ipcRenderer.invoke('queue:publish-now', post),
  getHistory: (): Promise<ReelPost[]> => ipcRenderer.invoke('history:get'),
  clearHistory: (): Promise<ReelPost[]> => ipcRenderer.invoke('history:clear'),
  getLogs: (): Promise<AutomationLog[]> => ipcRenderer.invoke('logs:get'),
  clearLogs: (): Promise<AutomationLog[]> => ipcRenderer.invoke('logs:clear'),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:save', settings),
  resetAllData: (): Promise<boolean> => ipcRenderer.invoke('app:reset-data'),

  // Bulk CSV Campaign Builder
  exportCampaignCsv: (rows: BulkCampaignRow[]): Promise<boolean> =>
    ipcRenderer.invoke('csv:export-campaign', rows),
  importCampaignCsv: (): Promise<BulkCampaignRow[]> => ipcRenderer.invoke('csv:import-campaign'),
  saveCampaignAndQueue: (
    rows: BulkCampaignRow[],
    startImmediately?: boolean
  ): Promise<ReelPost[]> => ipcRenderer.invoke('csv:save-and-queue', rows, startImmediately),

  // Queue Reordering & Fleet Interleaving
  reorderQueue: (orderedIds: string[]): Promise<ReelPost[]> =>
    ipcRenderer.invoke('queue:reorder', orderedIds),
  interleaveQueue: (): Promise<ReelPost[]> => ipcRenderer.invoke('queue:interleave'),
  moveQueueItem: (id: string, direction: 'up' | 'down'): Promise<ReelPost[]> =>
    ipcRenderer.invoke('queue:move-item', id, direction),
  retryQueueItem: (id: string): Promise<ReelPost | undefined> =>
    ipcRenderer.invoke('queue:retry-item', id),
  retryAllFailedQueueItems: (): Promise<ReelPost[]> => ipcRenderer.invoke('queue:retry-all-failed'),
  getQueueStatus: (): Promise<QueueStatusPayload> => ipcRenderer.invoke('queue:get-status'),
  selectThumbnail: (): Promise<string | null> => ipcRenderer.invoke('dialog:select-thumbnail'),
  selectExecutable: (defaultPath?: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:select-executable', defaultPath),
  setAutoLaunch: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('app:set-auto-launch', enabled),

  // Multi-Browser Auto-Discovery & PC Diagnostics
  getInstalledBrowsers: (): Promise<DetectedBrowser[]> =>
    ipcRenderer.invoke('system:get-installed-browsers'),
  getBestBrowser: (customPath?: string): Promise<DetectedBrowser | null> =>
    ipcRenderer.invoke('system:get-best-browser', customPath),
  getDiagnostics: (): Promise<SystemDiagnostics> => ipcRenderer.invoke('system:get-diagnostics'),

  // Self-Contained Local Data Storage & Explorer
  getDataPath: (): Promise<string> => ipcRenderer.invoke('system:get-data-path'),
  openDataFolder: (): Promise<boolean> => ipcRenderer.invoke('system:open-data-folder'),
  finishSplash: (): Promise<boolean> => ipcRenderer.invoke('app:finish-splash'),

  testDiscordWebhook: (webhookUrl: string): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('tools:test-discord-webhook', webhookUrl),
  spinText: (template: string): Promise<string> => ipcRenderer.invoke('tools:spin-text', template),
  spinBatch: (template: string, count: number): Promise<string[]> =>
    ipcRenderer.invoke('tools:spin-batch', template, count),
  getSpintaxTemplates: (): Promise<{ name: string; template: string }[]> =>
    ipcRenderer.invoke('tools:get-spintax-templates'),
  openDownloadFolder: (dir?: string): Promise<void> =>
    ipcRenderer.invoke('tools:open-download-folder', dir),
  downloadVideo: (
    url: string,
    targetFolder?: string
  ): Promise<{ success: boolean; savedPath?: string; error?: string }> =>
    ipcRenderer.invoke('tools:download-video', url, targetFolder),
  downloadBatch: (urls: string[], targetFolder?: string): Promise<VideoDownloadItem[]> =>
    ipcRenderer.invoke('tools:download-batch', urls, targetFolder),
  startFolderWatcher: (): Promise<boolean> => ipcRenderer.invoke('tools:start-folder-watcher'),
  stopFolderWatcher: (): Promise<boolean> => ipcRenderer.invoke('tools:stop-folder-watcher'),
  testTelegramBot: (
    botToken: string,
    chatId: string
  ): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('tools:test-telegram', { botToken, chatId }),
  testDesktopNotification: (): Promise<boolean> =>
    ipcRenderer.invoke('tools:test-desktop-notification'),
  checkVideoDuplicate: (
    filePath: string
  ): Promise<{ isDuplicate: boolean; fileName?: string; postedAt?: string; pageName?: string }> =>
    ipcRenderer.invoke('tools:check-video-duplicate', filePath),
  resetCircuitBreaker: (): Promise<{
    isTripped: boolean
    consecutiveFailures: number
    maxAllowed: number
  }> => ipcRenderer.invoke('queue:reset-circuit-breaker'),
  getCircuitBreakerStatus: (): Promise<{
    isTripped: boolean
    consecutiveFailures: number
    maxAllowed: number
  }> => ipcRenderer.invoke('queue:get-circuit-breaker-status'),
  wakeUpQueueNow: (): Promise<boolean> => ipcRenderer.invoke('queue:auto-pilot-wake-now'),
  replenishQueueNow: (): Promise<{
    replenishedCount: number
    pagesReplenished: number
    details: string[]
  }> => ipcRenderer.invoke('queue:auto-pilot-replenish-now'),
  setAutoPilotEnabled: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('queue:set-auto-pilot-enabled', enabled),
  onCircuitBreakerTripped: (callback: (payload: { consecutiveFailures: number }) => void) => {
    const handler = (_: unknown, payload: { consecutiveFailures: number }) => callback(payload)
    ipcRenderer.on('queue:circuit-breaker-tripped', handler)
    return () => void ipcRenderer.removeListener('queue:circuit-breaker-tripped', handler)
  },

  // Real-time Event Listeners
  onDownloaderProgress: (callback: (item: VideoDownloadItem) => void) => {
    const handler = (_: unknown, item: VideoDownloadItem) => callback(item)
    ipcRenderer.on('downloader:progress', handler)
    return () => void ipcRenderer.removeListener('downloader:progress', handler)
  },
  onDownloaderCompleted: (callback: (item: VideoDownloadItem) => void) => {
    const handler = (_: unknown, item: VideoDownloadItem) => callback(item)
    ipcRenderer.on('downloader:item-completed', handler)
    return () => void ipcRenderer.removeListener('downloader:item-completed', handler)
  },
  onAccountUpdated: (callback: (account: FacebookProfile) => void) => {
    const handler = (_: unknown, acc: FacebookProfile) => callback(acc)
    ipcRenderer.on('account:updated', handler)
    return () => void ipcRenderer.removeListener('account:updated', handler)
  },
  onQueueItemUpdated: (callback: (item: ReelPost) => void) => {
    const handler = (_: unknown, item: ReelPost) => callback(item)
    ipcRenderer.on('queue:item-updated', handler)
    return () => void ipcRenderer.removeListener('queue:item-updated', handler)
  },
  onQueueItemCompleted: (callback: (item: ReelPost) => void) => {
    const handler = (_: unknown, item: ReelPost) => callback(item)
    ipcRenderer.on('queue:item-completed', handler)
    return () => void ipcRenderer.removeListener('queue:item-completed', handler)
  },
  onQueueStatusChanged: (callback: (status: QueueStatusPayload) => void) => {
    const handler = (_: unknown, status: QueueStatusPayload) => callback(status)
    ipcRenderer.on('queue:status-changed', handler)
    return () => void ipcRenderer.removeListener('queue:status-changed', handler)
  },
  onAutomationLog: (callback: (log: AutomationLog) => void) => {
    const handler = (_: unknown, log: AutomationLog) => callback(log)
    ipcRenderer.on('automation:log', handler)
    return () => void ipcRenderer.removeListener('automation:log', handler)
  },

  // Window Controls
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: (): Promise<boolean> => ipcRenderer.invoke('window:maximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window:close'),
  isWindowMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),
  onWindowMaximizedChanged: (callback: (isMaximized: boolean) => void) => {
    const handler = (_: unknown, val: boolean) => callback(val)
    ipcRenderer.on('window:maximized-changed', handler)
    return () => void ipcRenderer.removeListener('window:maximized-changed', handler)
  },

  // Precision Micro-Feature Tools
  getPageFolderStats: (
    folders: string[]
  ): Promise<Record<string, { exists: boolean; videoCount: number; imageCount: number }>> =>
    ipcRenderer.invoke('pages:get-folder-stats', folders),
  openVideoFile: (filePath: string): Promise<boolean> =>
    ipcRenderer.invoke('tools:open-video-file', filePath),

  openExternalUrl: (url: string): Promise<boolean> =>
    ipcRenderer.invoke('system:open-external-url', url),
  // Media Analysis
  checkDuplicates: (
    filePaths: string[]
  ): Promise<
    Record<
      string,
      {
        isDuplicate: boolean
        hash: string
        previousFileName?: string
        postedAt?: string
        pageName?: string
      }
    >
  > => ipcRenderer.invoke('media:check-duplicates', filePaths),
  detectPostType: (
    filePath: string
  ): Promise<{ postType: 'reel' | 'video' | 'image'; reason: string }> =>
    ipcRenderer.invoke('media:detect-post-type', filePath),

  // Phase 3: Queue & Schedule Intelligence
  alignQueueToPeakHours: (peakSlots?: string[]): Promise<ReelPost[]> =>
    ipcRenderer.invoke('queue:align-peak-hours', peakSlots),
  detectQueueConflicts: (
    minGapHours?: number
  ): Promise<{
    conflicts: ScheduleConflict[]
    conflictMap: Record<string, string>
    hasConflicts: boolean
  }> => ipcRenderer.invoke('queue:detect-conflicts', minGapHours),
  resolveQueueConflicts: (minGapHours?: number): Promise<ReelPost[]> =>
    ipcRenderer.invoke('queue:resolve-conflicts', minGapHours),
  getQueueDailyStats: (): Promise<{
    dailyCounts: Record<string, { date: string; count: number }>
    maxDaily: number
    pageLimits?: Record<string, number>
    profileDailyCounts?: Record<string, { date: string; count: number }>
  }> => ipcRenderer.invoke('queue:get-daily-stats'),
  sendWeeklyDiscordReport: (customUrl?: string): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('tools:send-weekly-discord-report', customUrl),

  // Phase 6: Advanced Downloader & Backup/Sync
  cancelDownloads: (): Promise<boolean> => ipcRenderer.invoke('downloader:cancel'),
  clearCompleted: (): Promise<ReelPost[]> => ipcRenderer.invoke('queue:clear-completed'),
  downloadBatchAdvanced: (req: DownloadBatchRequest): Promise<VideoDownloadItem[]> =>
    ipcRenderer.invoke('downloader:download-batch-advanced', req),
  scrapeYouTubeShorts: (
    channelUrlOrHandle: string,
    maxItems?: number
  ): Promise<{
    success: boolean
    channelTitle?: string
    videos: { url: string; title: string; id: string }[]
    error?: string
  }> => ipcRenderer.invoke('downloader:scrape-youtube-shorts', channelUrlOrHandle, maxItems),
  exportFullWorkspaceZip: (): Promise<{
    success: boolean
    zipPath: string
    sizeBytes: number
    fileCount: number
    error?: string
  }> => ipcRenderer.invoke('backup:export-full-zip'),
  restoreFullWorkspaceZip: (): Promise<{ success: boolean; message: string; error?: string }> =>
    ipcRenderer.invoke('backup:restore-full-zip'),
  runScheduledBackup: (): Promise<{ performed: boolean; backupPath?: string }> =>
    ipcRenderer.invoke('backup:run-scheduled'),
  cleanupStorage: (olderThanDays?: number): Promise<StorageCleanupResult> =>
    ipcRenderer.invoke('tools:cleanup-storage', olderThanDays),

  // Auto-Pilot: Creator Channel Monitor & Daily Sync Engine
  getMonitoredCreators: (): Promise<TikTokChannelMonitor[]> =>
    ipcRenderer.invoke('autopilot:get-creators'),
  addMonitoredCreator: (creator: TikTokChannelMonitor): Promise<TikTokChannelMonitor> =>
    ipcRenderer.invoke('autopilot:add-creator', creator),
  updateMonitoredCreator: (
    id: string,
    updates: Partial<TikTokChannelMonitor>
  ): Promise<TikTokChannelMonitor | undefined> =>
    ipcRenderer.invoke('autopilot:update-creator', id, updates),
  deleteMonitoredCreator: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('autopilot:delete-creator', id),
  previewTikTokCreator: (urlOrUsername: string): Promise<TikTokCreatorPreview> =>
    ipcRenderer.invoke('autopilot:preview-creator', urlOrUsername),
  syncTikTokCreator: (creatorId: string): Promise<AutoPilotSyncResult> =>
    ipcRenderer.invoke('autopilot:sync-one', creatorId),
  syncAllTikTokCreators: (): Promise<AutoPilotSyncResult[]> =>
    ipcRenderer.invoke('autopilot:sync-all'),
  getAutoPilotStatus: (): Promise<AutoPilotStatus> => ipcRenderer.invoke('autopilot:get-status'),
  onAutoPilotProgress: (callback: (data: ChannelProgress) => void) => {
    const handler = (_: unknown, data: ChannelProgress) => callback(data)
    ipcRenderer.on('autopilot:sync-progress', handler)
    return () => void ipcRenderer.removeListener('autopilot:sync-progress', handler)
  },

  // Session Crash Recovery
  getCrashRecoveryReport: (): Promise<CrashRecoveryReport | null> =>
    ipcRenderer.invoke('crash:get-report'),
  resumeCrashedQueue: () => ipcRenderer.invoke('crash:resume-queue'),
  dismissCrashRecovery: () => ipcRenderer.invoke('crash:dismiss'),
  onCrashRecoveryDetected: (callback: (data: CrashRecoveryReport) => void) => {
    const handler = (_: unknown, data: CrashRecoveryReport) => callback(data)
    ipcRenderer.on('crash:recovery-detected', handler)
    return () => void ipcRenderer.removeListener('crash:recovery-detected', handler)
  }
}

contextBridge.exposeInMainWorld('api', api)
