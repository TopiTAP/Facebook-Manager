export type PageCategory =
  | 'Reels'
  | 'Videos'
  | 'Images'
  | 'Gaming'
  | 'Humor'
  | 'Tech'
  | 'Viral'
  | 'News'
  | 'Lifestyle'
  | 'Personal'

export interface FacebookPage {
  id: string
  name: string
  metaUrl?: string
  composerUrl?: string
  pageId?: string
  businessId?: string
  igUsername?: string
  portfolioName?: string
  avatar?: string
  category?: PageCategory
  tags?: string[]
  isEnabled?: boolean
  isUrlValid?: boolean
  videoFolder?: string
  imageFolder?: string
  titlesFile?: string
  intervalHours?: number
  isCustom?: boolean
  isSelected?: boolean
  postsPublished?: number
  lastPublishedAt?: string
  createdAt?: string
  multiFolders?: string[]
  followersCount?: number
  lastFollowersCheck?: string
  followerHistory?: { timestamp: string; count: number }[]
  followerGrowth?: number
  directUrl?: string
  dailyPostLimit?: number
  postsPublishedToday?: number
}

// Alias PageAsset to FacebookPage for backward compatibility
export type PageAsset = FacebookPage
export type PageRegistration = Partial<FacebookPage> & { name: string; metaUrl: string }
export type PageSelectionAction = 'delete' | 'enable' | 'disable' | { category: PageCategory }
export type PageSelection = { profileId: string; pageId: string }[]
export type ChannelProgress = {
  creatorId: string
  username: string
  status: string
  message: string
}

export interface FacebookProfile {
  id: string
  name: string
  description?: string
  avatar?: string
  fbPageName?: string
  fbPageId?: string
  metaUrl?: string
  igUsername?: string
  isConnected: boolean
  profileDir: string
  networkMode?: 'direct' | 'proxy' | 'dns'
  dnsServers?: string[]
  lastLoginAt?: string
  lastChecked?: string
  sessionHealth?: 'active' | 'expired' | 'untested' | 'expiring_soon'
  lastHealthCheck?: string
  sessionExpiryDate?: string
  sessionHoursRemaining?: number
  createdAt?: string
  lastActionAt?: string
  pages: FacebookPage[]
  defaultVideoFolder?: string
  defaultImageFolder?: string
  defaultTitlesFile?: string
  defaultIntervalHours?: number
  defaultCrossPostToInstagram?: boolean
  // Backward compatibility fields:
  availablePages?: FacebookPage[]
  // Phase 4: Groups & Organization
  group?: string
  notes?: string
  dailyPostLimit?: number
  postsPublishedToday?: number
  safetyScore?: number
}

export interface QueueStatusPayload {
  isRunning: boolean
  isPaused?: boolean
  isCircuitBroken?: boolean
  isResting?: boolean
  restingReason?: string
  nextWakeupTime?: string
  wakeUpSecondsRemaining?: number
  autoPilot247Active?: boolean
  autoReplenishedCount?: number
}

// Alias Account to FacebookProfile
export type Account = FacebookProfile

export type PublishMode = 'now' | 'schedule' | 'draft'

export type PostType = 'reel' | 'video' | 'image' | 'text'

export type PostStatus =
  'idle' | 'uploading' | 'editing' | 'sharing' | 'completed' | 'failed' | 'review'

export interface ReelPost {
  id: string
  postType: PostType
  videoPath?: string
  imagePaths?: string[]
  customThumbnailPath?: string
  fileName: string
  fileSize: number
  duration?: number
  thumbnail?: string
  caption: string
  hashtags: string[]
  tags: string[]
  crossPostToInstagram: boolean
  publishMode: PublishMode
  scheduledTime?: string
  scheduledDate?: string
  scheduledTimeSlot?: string
  shareToStory: boolean
  closedCaptions: boolean
  targetPageId?: string
  targetPageName?: string
  targetMetaUrl?: string
  targetProfileId?: string
  orderIndex?: number
  status: PostStatus
  progress: number
  statusMessage: string
  error?: string
  createdAt: string
  publishedAt?: string
  livePostUrl?: string
  outcome?: 'draft' | 'scheduled' | 'published' | 'submitted'
  videoHash?: string
  isDuplicate?: boolean
  duplicateWarning?: string
  retryCount?: number
  maxRetries?: number
  lastRetryAt?: string
}

export type LogLevel = 'info' | 'success' | 'warning' | 'error'

export type AutomationStep =
  | 'idle'
  | 'launching_browser'
  | 'navigating'
  | 'page_selection'
  | 'uploading_video'
  | 'uploading_image'
  | 'filling_details'
  | 'editing_step'
  | 'configuring_share'
  | 'scheduling_step'
  | 'sharing_completed'
  | 'error'

export interface AutomationLog {
  id: string
  timestamp: string
  level: LogLevel
  step: AutomationStep
  message: string
  postId?: string
}

export interface AutoBatchConfig {
  postType?: PostType
  videoFolder?: string
  imageFolder?: string
  titlesFile: string
  intervalHours: number
  startDateTime: string
  crossPostToInstagram: boolean
  shareToStory: boolean
  closedCaptions: boolean
  publishMode?: PublishMode
  targetPageId?: string
  targetPageName?: string
  targetMetaUrl?: string
}

export interface MultiPageBatchRequest {
  pageIds: string[]
  postType: PostType
  crossPostToInstagram: boolean
  publishMode?: PublishMode
  interleavePages?: boolean
  intervalHours?: number
}

export interface BulkCampaignRow {
  id: string
  filePath: string
  fileName: string
  fileSize: number
  caption: string
  hashtags: string[]
  tags: string[]
  targetPageId?: string
  targetPageName?: string
  targetProfileId?: string
  crossPostToInstagram: boolean
  publishMode: PublishMode
  scheduleDateTime: string
  postType: PostType
}

export interface WatchedFolderConfig {
  id: string
  folderPath: string
  targetPageId: string
  targetPageName: string
  postType: PostType
  intervalHours: number
  spintaxTemplate?: string
  crossPostToInstagram: boolean
  isEnabled: boolean
  lastScannedAt?: string
  totalImported?: number
}

export interface VideoDownloadItem {
  id: string
  url: string
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'retrying' | 'cancelled'
  progress: number
  title?: string
  savedPath?: string
  fileSize?: number
  speed?: string
  eta?: string
  error?: string
  targetPageId?: string
  targetPageName?: string
  resolution?: 'best' | '1080p' | '720p' | 'audio'
  retryCount?: number
  extractedCaption?: string
  extractedHashtags?: string[]
  author?: string
  platform?: 'youtube' | 'tiktok' | 'instagram' | 'other'
}

export interface DownloadBatchRequest {
  urls: string[]
  itemIds?: string[]
  targetPageId?: string
  targetPageName?: string
  targetFolder?: string
  autoQueue: boolean
  spintaxCaption?: string
  resolution?: 'best' | '1080p' | '720p' | 'audio'
  autoSendToStudio?: boolean
}

export interface AppSettings {
  browserPath?: string
  browserChannel: 'msedge' | 'chrome' | 'chromium'
  edgeExecutablePath?: string
  defaultCrossPost: boolean
  defaultShareToStory: boolean
  defaultClosedCaptions: boolean
  uploadDelaySeconds: number
  profileDir: string
  lastVideoFolder?: string
  lastImageFolder?: string
  lastTitlesFile?: string
  defaultIntervalHours: number
  defaultTargetPageId?: string
  autoArchivePublished?: boolean
  maxConcurrency?: number
  editorModeLocked?: boolean
  editorPinCode?: string
  timeJitterMinutes?: number
  activeHoursStart?: string
  activeHoursEnd?: string
  autoLaunchOnStartup?: boolean
  minimizeToTray?: boolean
  secureDnsEnabled?: boolean
  ecoRamSaverMode?: boolean
  lowResourceOptimization?: boolean
  // New Production Powerhouse Settings
  autoCleanVideoMetadata?: boolean
  discordWebhookUrl?: string
  discordNotifyOnSuccess?: boolean
  discordNotifyOnError?: boolean
  autoWatchFoldersEnabled?: boolean
  watchedFolders?: WatchedFolderConfig[]
  defaultSpintaxTemplate?: string
  // Precision Micro-Feature Settings
  defaultHashtags?: string
  autoCapitalizeTitles?: boolean
  autoClearTempVideoCache?: boolean
  // Media & Archive Settings
  usedMediaArchiveEnabled?: boolean
  duplicateVideoDetectionEnabled?: boolean
  postTypeAutoDetectEnabled?: boolean
  // Phase 3: Queue & Schedule Intelligence
  peakHoursSchedulerEnabled?: boolean
  peakHoursTimes?: string[]
  maxPostsPerPagePerDay?: number
  minPostGapHours?: number
  smartGapEnforced?: boolean
  queueConflictDetectorEnabled?: boolean
  discordWeeklyReportEnabled?: boolean
  discordWeeklyReportDay?: number
  lastWeeklyReportSent?: string
  enableAudioChimes?: boolean
  audioChimeVolume?: number
  // Phase 6: Downloaders & Backup/Sync
  defaultDownloadResolution?: 'best' | '1080p' | '720p' | 'audio'
  autoSendDownloadsToStudio?: boolean
  autoDailyBackupEnabled?: boolean
  backupRetentionDays?: number
  lastBackupDate?: string
  // Auto-Pilot: Creator Channel Monitor & Daily Sync Engine
  autoPilotEnabled?: boolean
  autoPilotIntervalHours?: number
  autoPilotLastRun?: string
  monitoredCreators?: TikTokChannelMonitor[]
  // Enterprise Safety, Notifications & Storage Engine
  maxConsecutiveFailures?: number
  desktopNotificationsEnabled?: boolean
  telegramBotToken?: string
  telegramChatId?: string
  telegramNotifyOnSuccess?: boolean
  telegramNotifyOnError?: boolean
  telegramNotifyOnBreaker?: boolean
  autoDeleteSourceAfterPublish?: boolean
  blockDuplicatePosts?: boolean
  // Phase 6: Smart Auto-Retry Engine Settings
  autoRetryEnabled?: boolean
  maxRetryAttempts?: number
  retryInitialDelaySeconds?: number
  retryBackoffMultiplier?: number
  retryWaitForInternet?: boolean
  // Extended Production Features
  cooldownRandomizerEnabled?: boolean
  cooldownRandomizerMinMinutes?: number
  cooldownRandomizerMaxMinutes?: number
  multiFolderRotationEnabled?: boolean
  multiFolderPaths?: string[]
  multiFolderCurrentIndex?: number
  sessionExpiryWarningThresholdHours?: number
  // Crash Recovery & Fleet Interleaving
  autoResumeOnCrash?: boolean
  roundRobinFleetDistribution?: boolean
  // 24/7 Autonomous Auto-Pilot Daemon Engine Settings
  autoPilot247Enabled?: boolean
  autoReplenishQueue?: boolean
  autoPilotRestUntilMidnight?: boolean
  autoPilotDailyQuotaPerFolder?: number
  autoPilotPreventSleep?: boolean
}

export interface StorageCleanupResult {
  cleanedMediaCount: number
  downloadsCleanedCount: number
  browserCacheFilesCleaned?: number
  crashDumpsCleaned?: number
  reclaimedBytes: number
  reclaimedMb: number
}

export interface DetectedBrowser {
  name: string
  executablePath: string
  channel?: 'msedge' | 'chrome' | 'chromium'
  type: 'edge' | 'chrome' | 'brave' | 'chromium' | 'opera' | 'vivaldi' | 'firefox' | 'custom'
  isDefaultAvailable: boolean
}

export interface SystemDiagnostics {
  osRelease: string
  isLegacyWindows: boolean
  freeMemMB: number
  installedBrowsers: string[]
  mediaTools: { ffmpeg: boolean; ffprobe: boolean; ytDlp: boolean }
}

export interface ScheduleConflict {
  postId: string
  collidingPostId: string
  pageName: string
  postTime: string
  collidingTime: string
  gapMinutes: number
}

export interface TikTokCreatorPreview {
  success: boolean
  url: string
  username: string
  nickname: string
  avatarUrl?: string
  totalVideos?: number
  latestVideo?: {
    id: string
    title: string
    url: string
    thumbnail?: string
    timestamp?: number
    duration?: number
  }
  error?: string
}

export interface TikTokChannelMonitor {
  id: string
  url: string
  username: string
  nickname?: string
  avatarUrl?: string
  isEnabled: boolean
  targetPageId: string
  targetPageName: string
  dailyLimit: number // e.g. 1 or 2 videos per day
  syncedTodayCount: number
  lastSyncDate?: string
  publishMode: 'queue' | 'schedule' | 'now'
  captionStyle: 'original_clean' | 'ai_enhance' | 'spintax'
  spintaxTemplate?: string
  customHashtags?: string[]
  downloadedVideoIds: string[]
  lastCheckedAt?: string
  lastSyncedVideoId?: string
  lastSyncedVideoTitle?: string
  totalVideosSynced: number
  createdAt: string
}

export interface AutoPilotSyncResult {
  creatorId: string
  creatorUsername: string
  success: boolean
  newVideosCount: number
  skippedCount: number
  syncedPosts?: ReelPost[]
  message: string
  error?: string
}

export interface AutoPilotStatus {
  enabled: boolean
  intervalHours: number
  lastRun?: string
  nextRun?: string
  creatorsCount: number
  activeCreatorsCount: number
  syncedTodayTotal: number
  isRunning: boolean
}

export interface CrashRecoveryReport {
  recoveredCount: number
  recoveredItemIds: string[]
  autoResumed: boolean
  recoveredAt: string
}

export type LockType = 'PAGE_CREATOR' | 'QUEUE_POSTING' | 'MANUAL_BROWSER' | 'HEALTH_CHECK'

export interface AccountLock {
  profileId: string
  profileName: string
  lockType: LockType
  startedAt: number
  description: string
}
