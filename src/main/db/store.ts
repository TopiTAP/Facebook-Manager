import * as fs from 'fs'
import {
  AppSettings,
  AutomationLog,
  FacebookPage,
  FacebookProfile,
  PageCategory,
  PageSelection,
  PageSelectionAction,
  ReelPost,
  TikTokChannelMonitor
} from '../../shared/types'
import { DataPathManager } from './data-paths'
import { loadSettings, persistSettings, validateDatabase, localDate } from './persistence'
import { randomUUID } from 'node:crypto'
import { MediaDoctorService } from '../services/media-doctor-service'
import { isValidSchedule } from '../services/csv-service'
import { isPendingPost } from '../../shared/reports'
import { isAbsolute } from 'node:path'

interface AppDatabase {
  profiles: FacebookProfile[]
  activeProfileId?: string
  queue: ReelPost[]
  history: ReelPost[]
  logs: AutomationLog[]
  settings: AppSettings
  postedVideoHashes?: Record<
    string,
    { fileName: string; hash: string; postedAt: string; pageName?: string }
  >
  dailyPublishCounts?: Record<string, { date: string; count: number }>
  lastActiveDate?: string
}

const DEFAULT_SETTINGS: AppSettings = {
  browserChannel: 'msedge',
  defaultCrossPost: false,
  defaultShareToStory: false,
  defaultClosedCaptions: true,
  uploadDelaySeconds: 5,
  profileDir: '',
  lastVideoFolder: '',
  lastImageFolder: '',
  lastTitlesFile: '',
  defaultIntervalHours: 5,
  // Media & Smart Content Engine
  usedMediaArchiveEnabled: false,
  duplicateVideoDetectionEnabled: true,
  postTypeAutoDetectEnabled: true,
  // Phase 3: Queue & Schedule Intelligence
  peakHoursSchedulerEnabled: true,
  peakHoursTimes: ['12:00', '18:00', '21:00'],
  maxPostsPerPagePerDay: 5,
  minPostGapHours: 2,
  smartGapEnforced: true,
  queueConflictDetectorEnabled: true,
  discordWeeklyReportEnabled: false,
  discordWeeklyReportDay: 1,
  enableAudioChimes: true,
  audioChimeVolume: 0.5,
  // Phase 6: Downloaders & Backup/Sync
  defaultDownloadResolution: 'best',
  autoSendDownloadsToStudio: false,
  autoDailyBackupEnabled: true,
  backupRetentionDays: 5,
  lastBackupDate: '',
  // Auto-Pilot: Creator Channel Monitor & Daily Sync Engine
  autoPilotEnabled: false,
  autoPilotIntervalHours: 12,
  autoPilotLastRun: '',
  monitoredCreators: [],
  // Enterprise Safety, Notifications & Storage Engine
  maxConsecutiveFailures: 3,
  desktopNotificationsEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',
  telegramNotifyOnSuccess: true,
  telegramNotifyOnError: true,
  telegramNotifyOnBreaker: true,
  autoDeleteSourceAfterPublish: false,
  blockDuplicatePosts: false,
  // Phase 6: Smart Auto-Retry Defaults
  autoRetryEnabled: false,
  maxRetryAttempts: 3,
  retryInitialDelaySeconds: 20,
  retryBackoffMultiplier: 2.0,
  retryWaitForInternet: true,
  cooldownRandomizerEnabled: false,
  cooldownRandomizerMinMinutes: 35,
  cooldownRandomizerMaxMinutes: 65,
  multiFolderRotationEnabled: false,
  multiFolderPaths: [],
  multiFolderCurrentIndex: 0,
  autoCleanVideoMetadata: false,
  sessionExpiryWarningThresholdHours: 24,
  autoResumeOnCrash: false,
  roundRobinFleetDistribution: true,
  // 24/7 Autonomous Auto-Pilot Defaults
  autoPilot247Enabled: false,
  autoReplenishQueue: true,
  autoPilotRestUntilMidnight: true,
  autoPilotDailyQuotaPerFolder: 10,
  autoPilotPreventSleep: false
}

export class AppStore {
  private static instance: AppStore
  private filePath: string
  private data!: AppDatabase
  private committed?: AppDatabase

  private constructor() {
    this.filePath = DataPathManager.getStoreFilePath()
    DEFAULT_SETTINGS.profileDir = DataPathManager.getProfileDir('profile_default')
    this.reloadFromDisk()
  }

  public static getInstance(): AppStore {
    if (!AppStore.instance) {
      AppStore.instance = new AppStore()
    }
    return AppStore.instance
  }

  public reloadFromDisk(): void {
    this.data = this.loadData()
    this.committed = structuredClone(this.data)
  }

  public static parseMetaUrl(rawUrl: string): {
    valid: boolean
    pageId?: string
    businessId?: string
    composerUrl?: string
    message: string
  } {
    const url = rawUrl.trim()
    if (!url) {
      return { valid: false, message: 'URL cannot be empty' }
    }

    let urlObj: URL
    try {
      urlObj = new URL(url)
    } catch {
      return { valid: false, message: 'Use a Meta Business Suite URL' }
    }
    if (
      urlObj.protocol !== 'https:' ||
      urlObj.hostname !== 'business.facebook.com' ||
      urlObj.username ||
      urlObj.password ||
      urlObj.port
    )
      return { valid: false, message: 'Use https://business.facebook.com/' }
    const assetMatch = urlObj.searchParams.get('asset_id')?.match(/^(\d+)$/)
    const pageIdMatch = urlObj.searchParams.get('page_id')?.match(/^(\d+)$/)
    const businessMatch = urlObj.searchParams.get('business_id')?.match(/^(\d+)$/)
    if (
      (urlObj.searchParams.has('asset_id') && !assetMatch) ||
      (urlObj.searchParams.has('page_id') && !pageIdMatch) ||
      (urlObj.searchParams.has('business_id') && !businessMatch) ||
      urlObj.searchParams.getAll('business_id').length > 1
    )
      return { valid: false, message: 'Check the Page and business IDs.' }

    if (
      urlObj.searchParams.getAll('asset_id').length > 1 ||
      urlObj.searchParams.getAll('page_id').length > 1 ||
      (assetMatch && pageIdMatch && assetMatch[1] !== pageIdMatch[1])
    )
      return { valid: false, message: 'Conflicting Page IDs' }
    const pageId = assetMatch?.[1] ?? pageIdMatch?.[1]
    const businessId = businessMatch ? businessMatch[1] : undefined

    if (!pageId) {
      return {
        valid: false,
        message: 'Could not find asset_id or page_id in URL. Please paste Meta Business Suite link.'
      }
    }

    let composerUrl = ''
    if (businessId) {
      composerUrl = `https://business.facebook.com/latest/reels_composer?business_id=${businessId}&asset_id=${pageId}`
    } else {
      composerUrl = `https://business.facebook.com/latest/reels_composer?asset_id=${pageId}`
    }

    return {
      valid: true,
      pageId,
      businessId,
      composerUrl,
      message: `Valid Meta Suite Link (Page ID: ${pageId})`
    }
  }

  private loadData(): AppDatabase {
    try {
      const storeFileToRead = this.filePath

      {
        const content = fs.readFileSync(storeFileToRead, 'utf8')
        const parsed = JSON.parse(content)
        validateDatabase(parsed, true)

        // Migrate accounts to profiles if needed
        let profiles: FacebookProfile[] = parsed.profiles || []
        if (profiles.length === 0 && parsed.accounts && parsed.accounts.length > 0) {
          profiles = parsed.accounts.map((acc: FacebookProfile) => ({
            id: acc.id,
            name: acc.name || 'Primary Account',
            profileDir: DataPathManager.getProfileDir(acc.id),
            isConnected: acc.isConnected || false,
            pages: acc.availablePages || [],
            availablePages: acc.availablePages || [],
            fbPageName: acc.fbPageName,
            fbPageId: acc.fbPageId,
            metaUrl: acc.metaUrl,
            igUsername: acc.igUsername,
            networkMode: 'direct'
          }))
        }

        // Normalize profileDir into Data/Profiles/
        profiles.forEach((p) => {
          p.profileDir = DataPathManager.getProfileDir(p.id)
          p.isConnected = false
          p.sessionHealth = 'untested'
          if (!p.pages) p.pages = p.availablePages || []
          p.pages.forEach((pg) => {
            if (!pg.category) {
              if (pg.tags && pg.tags.some((t) => t.toLowerCase().includes('video'))) {
                pg.category = 'Videos'
              } else if (
                pg.tags &&
                pg.tags.some(
                  (t) =>
                    t.toLowerCase().includes('image') ||
                    t.toLowerCase().includes('photo') ||
                    t.toLowerCase().includes('img')
                )
              ) {
                pg.category = 'Images'
              } else {
                pg.category = 'Reels'
              }
            }
            if (!pg.directUrl && (pg.pageId || pg.id)) {
              const rawId = (pg.pageId || pg.id).replace(/^page_/, '')
              if (rawId && /^\d+$/.test(rawId)) {
                pg.directUrl = `https://www.facebook.com/${rawId}`
              } else if (pg.metaUrl && pg.metaUrl.includes('asset_id=')) {
                const match = pg.metaUrl.match(/asset_id=(\d+)/i)
                if (match) pg.directUrl = `https://www.facebook.com/${match[1]}`
              }
            }
          })
          p.availablePages = p.pages
          const activePage = p.pages.find((pg) => pg.isSelected) || p.pages[0]
          if (activePage) {
            p.fbPageName = activePage.name
            p.fbPageId = activePage.pageId
            p.metaUrl = activePage.metaUrl
            p.igUsername = activePage.igUsername
          }
        })

        const loadedData: AppDatabase = {
          profiles,
          activeProfileId:
            profiles.find((p) => p.id === (parsed.activeProfileId || parsed.activeAccountId))?.id ||
            profiles[0]?.id,
          queue: parsed.queue || [],
          history: parsed.history || [],
          logs: parsed.logs || [],
          settings: {
            ...structuredClone(DEFAULT_SETTINGS),
            ...loadSettings(parsed.settings || {})
          },
          postedVideoHashes: parsed.postedVideoHashes || {},
          dailyPublishCounts: parsed.dailyPublishCounts || {},
          lastActiveDate: parsed.lastActiveDate || ''
        }

        validateDatabase(loadedData)
        return loadedData
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT' || fs.existsSync(this.filePath)) {
        throw new Error(
          'Unable to read the workspace. Original data preserved. Check permissions or restore a verified backup.',
          { cause: err }
        )
      }
    }

    const defaultProfileId = `profile_default_${Date.now()}`
    const initialProfile: FacebookProfile = {
      id: defaultProfileId,
      name: 'Main Facebook Account',
      description: 'Default Profile',
      profileDir: DataPathManager.getProfileDir(defaultProfileId),
      isConnected: false,
      networkMode: 'direct',
      pages: [],
      availablePages: []
    }

    const initialData: AppDatabase = {
      profiles: [initialProfile],
      activeProfileId: initialProfile.id,
      queue: [],
      history: [],
      logs: [],
      settings: structuredClone(DEFAULT_SETTINGS),
      postedVideoHashes: {},
      dailyPublishCounts: {},
      lastActiveDate: ''
    }
    this.saveData(initialData)
    return initialData
  }

  private saveData(data: AppDatabase = this.data): void {
    const tmp = this.filePath + '.' + randomUUID() + '.tmp'
    try {
      validateDatabase(data)
      const snapshot = structuredClone(data)
      const content = JSON.stringify({ ...data, settings: persistSettings(data.settings) }, null, 2)
      fs.writeFileSync(tmp, content, { encoding: 'utf8', flag: 'wx', mode: 0o600, flush: true })
      fs.renameSync(tmp, this.filePath)
      this.committed = snapshot
      this.data = data
    } catch (error) {
      if (this.committed) this.data = structuredClone(this.committed)
      try {
        fs.unlinkSync(tmp)
      } catch {
        /* temporary file may not exist */
      }
      throw new Error(
        'Could not save. Check free space, OS key storage and folder permissions. Previous data retained.',
        { cause: error }
      )
    }
  }

  public exportDatabase(): AppDatabase {
    return structuredClone(this.data)
  }

  public restoreDatabase(snapshot: AppDatabase): void {
    validateDatabase(snapshot)
    const data = structuredClone(snapshot)
    data.settings = {
      ...structuredClone(DEFAULT_SETTINGS),
      ...data.settings,
      autoPilotEnabled: false,
      autoPilot247Enabled: false,
      autoLaunchOnStartup: false,
      monitoredCreators: [],
      browserPath: undefined,
      usedMediaArchiveEnabled: false
    }
    for (const p of data.profiles) {
      p.profileDir = DataPathManager.getProfileDir(p.id)
      p.availablePages = p.pages
      p.isConnected = false
      p.sessionHealth = 'untested'
      for (const page of p.pages) {
        const query = new URLSearchParams({ asset_id: page.pageId! })
        if (page.businessId) query.set('business_id', page.businessId)
        page.metaUrl = page.composerUrl =
          'https://business.facebook.com/latest/reels_composer?' + query
        page.directUrl = 'https://www.facebook.com/' + page.pageId
        page.isUrlValid = true
      }
      const current = p.pages.find((pg) => pg.isSelected) || p.pages[0]
      p.fbPageName = current?.name
      p.fbPageId = current?.pageId
      p.metaUrl = current?.metaUrl
    }
    for (const row of data.queue)
      if (['sharing', 'uploading', 'editing'].includes(row.status)) {
        row.status = 'review'
        row.statusMessage = 'Restored: verify outcome before retrying'
      }
    this.saveData(data)
  }
  public resetAllData(): boolean {
    const defaultProfileId = `profile_${Date.now()}`
    const initialProfile: FacebookProfile = {
      id: defaultProfileId,
      name: 'Main Facebook Account',
      description: 'Default Profile',
      profileDir: DataPathManager.getProfileDir(defaultProfileId),
      isConnected: false,
      networkMode: 'direct',
      pages: [],
      availablePages: [],
      createdAt: new Date().toISOString()
    }

    this.data = {
      profiles: [initialProfile],
      activeProfileId: initialProfile.id,
      queue: [],
      history: [],
      logs: [],
      settings: structuredClone(DEFAULT_SETTINGS),
      postedVideoHashes: {},
      dailyPublishCounts: {},
      lastActiveDate: ''
    }
    this.saveData()
    return true
  }

  // --- Profile Operations ---
  public getProfiles(): FacebookProfile[] {
    return this.data.profiles
  }

  public getProfile(profileId: string): FacebookProfile | undefined {
    return this.data.profiles.find((p) => p.id === profileId)
  }

  public addProfile(profile: FacebookProfile): void {
    const existingIndex = this.data.profiles.findIndex((p) => p.id === profile.id)
    if (existingIndex >= 0) {
      this.data.profiles[existingIndex] = profile
    } else {
      this.data.profiles.push(profile)
    }
    this.saveData()
  }

  public getActiveProfile(): FacebookProfile | undefined {
    return (
      this.data.profiles.find((p) => p.id === this.data.activeProfileId) || this.data.profiles[0]
    )
  }

  public createProfile(name = 'New Facebook Account', description = ''): FacebookProfile {
    const profileId = `profile_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`
    const profileDir = DataPathManager.getProfileDir(profileId)

    const newProfile: FacebookProfile = {
      id: profileId,
      name,
      description,
      profileDir,
      isConnected: false,
      networkMode: 'direct',
      pages: [],
      availablePages: [],
      createdAt: new Date().toISOString()
    }

    this.data.profiles.push(newProfile)
    this.data.activeProfileId = newProfile.id
    this.saveData()
    return newProfile
  }

  public setActiveProfile(profileId: string): FacebookProfile | undefined {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (profile) {
      this.data.activeProfileId = profileId
      this.saveData()
    }
    return this.getActiveProfile()
  }

  public updateProfile(
    profileId: string,
    updates: Partial<FacebookProfile>
  ): FacebookProfile | undefined {
    const idx = this.data.profiles.findIndex((p) => p.id === profileId)
    if (idx >= 0) {
      this.data.profiles[idx] = { ...this.data.profiles[idx], ...updates }
      this.data.profiles[idx].availablePages = this.data.profiles[idx].pages
      this.saveData()
      return this.data.profiles[idx]
    }
    return undefined
  }

  public deleteProfile(profileId: string): boolean {
    const target = this.data.profiles.find((p) => p.id === profileId)
    if (!target) return false

    if (this.data.profiles.length === 1) throw new Error('Keep at least one local profile.')
    this.checkPageRemoval(
      target,
      target.pages.map((pg) => pg.id)
    )
    if (this.data.queue.some((row) => row.targetProfileId === profileId))
      throw new Error('Review queued items before removing this profile.')
    this.data.profiles = this.data.profiles.filter((p) => p.id !== profileId)
    if (this.data.activeProfileId === profileId) {
      this.data.activeProfileId = this.data.profiles[0]?.id || undefined
    }
    this.saveData()
    return true
  }

  public recordProfileActivity(profileId: string): void {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (profile) {
      profile.lastActionAt = new Date().toISOString()
      this.saveData()
    }
  }

  // --- Phase 2: Duplicate Video Hash Tracking ---
  public recordPostedVideoHash(hash: string, fileName: string, pageName?: string): void {
    this.rememberHash(hash, fileName, pageName)
    this.saveData()
  }

  private rememberHash(hash: string, fileName: string, pageName?: string): void {
    if (!hash) return
    if (!this.data.postedVideoHashes) {
      this.data.postedVideoHashes = {}
    }
    this.data.postedVideoHashes[hash.toLowerCase().trim()] = {
      fileName,
      hash: hash.toLowerCase().trim(),
      postedAt: new Date().toISOString(),
      pageName
    }
  }

  public isHashPosted(hash: string): {
    isDuplicate: boolean
    fileName?: string
    postedAt?: string
    pageName?: string
  } {
    if (!hash || !this.data.postedVideoHashes) {
      return { isDuplicate: false }
    }
    const record = this.data.postedVideoHashes[hash.toLowerCase().trim()]
    if (record) {
      return {
        isDuplicate: true,
        fileName: record.fileName,
        postedAt: record.postedAt,
        pageName: record.pageName
      }
    }
    return { isDuplicate: false }
  }

  public getAllPostedHashes(): Record<
    string,
    { fileName: string; hash: string; postedAt: string; pageName?: string }
  > {
    return this.data.postedVideoHashes || {}
  }

  // --- Phase 3: Daily Post Limit & Quota Tracking ---
  public findPageByIdentifier(
    pageIdentifier: string
  ): { page: FacebookPage; profile: FacebookProfile } | undefined {
    if (!pageIdentifier) return undefined
    const clean = pageIdentifier.trim().toLowerCase()
    for (const prof of this.data.profiles) {
      if (!prof.pages) continue
      const found = prof.pages.find(
        (pg) => pg.id?.toLowerCase() === clean || pg.pageId?.toLowerCase() === clean
      )
      if (found) return { page: found, profile: prof }
    }
    return undefined
  }

  public getPageDailyLimit(pageIdentifier: string): number {
    const match = this.findPageByIdentifier(pageIdentifier)
    if (match && typeof match.page.dailyPostLimit === 'number') {
      return match.page.dailyPostLimit // 0 = unlimited, >0 = custom limit (e.g. 15, 20)
    }
    return this.data.settings.maxPostsPerPagePerDay ?? 5
  }

  public getTodayPublishCount(pageIdentifier: string): number {
    if (!pageIdentifier || !this.data.dailyPublishCounts) return 0
    const today = localDate()
    const match = this.findPageByIdentifier(pageIdentifier)

    // Check both stored forms of the same Page ID.
    const keysToCheck: string[] = [pageIdentifier.trim().toLowerCase()]
    if (match) {
      if (match.page.id) keysToCheck.push(match.page.id.toLowerCase())
      if (match.page.pageId) keysToCheck.push(match.page.pageId.toLowerCase())
    }

    let maxCount = 0
    for (const k of keysToCheck) {
      const record = this.data.dailyPublishCounts[k]
      if (record && record.date === today && record.count > maxCount) {
        maxCount = record.count
      }
    }
    return maxCount
  }

  public recordDailyPublish(pageIdentifier: string, profileId?: string): void {
    if (!pageIdentifier) return
    const today = localDate()
    if (!this.data.dailyPublishCounts) {
      this.data.dailyPublishCounts = {}
    }

    const match = this.findPageByIdentifier(pageIdentifier)
    const canonicalKey = match?.page?.id
      ? match.page.id.toLowerCase()
      : pageIdentifier.trim().toLowerCase()

    const newCount = this.getTodayPublishCount(pageIdentifier) + 1

    // Update canonical key and aliases
    this.data.dailyPublishCounts[canonicalKey] = { date: today, count: newCount }
    if (match) {
      if (match.page.id)
        this.data.dailyPublishCounts[match.page.id.toLowerCase()] = { date: today, count: newCount }
      if (match.page.pageId)
        this.data.dailyPublishCounts[match.page.pageId.toLowerCase()] = {
          date: today,
          count: newCount
        }
    }

    // Also track profile-level daily publish
    const profId = profileId || match?.profile?.id
    if (profId) {
      const pKey = `prof_${profId.toLowerCase()}`
      const pCurrent = this.data.dailyPublishCounts[pKey]
      this.data.dailyPublishCounts[pKey] = {
        date: today,
        count: pCurrent && pCurrent.date === today ? pCurrent.count + 1 : 1
      }
    }

    this.saveData()
  }

  public canPublishToday(pageIdentifier: string): boolean {
    const limit = this.getPageDailyLimit(pageIdentifier)
    if (limit === 0) return true // 0 is explicitly Unlimited
    if (limit < 0) return false
    const count = this.getTodayPublishCount(pageIdentifier)
    return count < limit
  }

  public getAllDailyPublishCounts(): Record<string, { date: string; count: number }> {
    return this.data.dailyPublishCounts || {}
  }

  public getAllPageDailyLimits(): Record<string, number> {
    const limits: Record<string, number> = {}
    const globalLimit = this.data.settings.maxPostsPerPagePerDay ?? 5
    for (const prof of this.data.profiles) {
      if (!prof.pages) continue
      for (const pg of prof.pages) {
        const lim = typeof pg.dailyPostLimit === 'number' ? pg.dailyPostLimit : globalLimit
        limits[pg.id] = lim
        if (pg.pageId) limits[pg.pageId] = lim
      }
    }
    return limits
  }

  public getProfileTodayPublishCount(profileId: string): number {
    if (!profileId || !this.data.dailyPublishCounts) return 0
    const today = localDate()
    const pKey = `prof_${profileId.toLowerCase()}`
    const record = this.data.dailyPublishCounts[pKey]
    if (record && record.date === today) {
      return record.count
    }
    return 0
  }

  public getAllDailyProfilePublishCounts(): Record<string, { date: string; count: number }> {
    const result: Record<string, { date: string; count: number }> = {}
    const today = localDate()
    if (!this.data.dailyPublishCounts) return result
    for (const [k, v] of Object.entries(this.data.dailyPublishCounts)) {
      if (k.startsWith('prof_') && v.date === today) {
        result[k.replace('prof_', '')] = v
      }
    }
    return result
  }

  public getLastActiveDate(): string {
    return this.data.lastActiveDate || ''
  }

  public setLastActiveDate(dateStr: string): void {
    this.data.lastActiveDate = dateStr
    this.saveData()
  }

  public resetDailyQuotaExceededItems(): number {
    let count = 0
    this.data.queue.forEach((item) => {
      if (item.status === 'idle' && item.statusMessage?.includes('Daily limit reached')) {
        item.statusMessage = 'Ready'
        count++
      }
    })
    if (count > 0) {
      this.saveData()
    }
    return count
  }

  public getFleetTodayProgress(): {
    publishedToday: number
    totalDailyQuota: number
    percent: number
  } {
    let totalQuota = 0
    let publishedToday = 0
    const globalLimit = this.data.settings.maxPostsPerPagePerDay ?? 5

    for (const prof of this.data.profiles) {
      if (!prof.pages) continue
      for (const pg of prof.pages) {
        if (pg.isEnabled === false) continue
        const lim = typeof pg.dailyPostLimit === 'number' ? pg.dailyPostLimit : globalLimit
        totalQuota += lim
        publishedToday += this.getTodayPublishCount(pg.id)
      }
    }

    const percent =
      totalQuota > 0 ? Math.min(100, Math.round((publishedToday / totalQuota) * 100)) : 0
    return { publishedToday, totalDailyQuota: totalQuota, percent }
  }

  // --- Page Operations (Under Active/Specified Profile) ---
  public static interleavePosts(posts: ReelPost[]): ReelPost[] {
    if (posts.length <= 1) return posts

    // Group by Profile + Page key to round-robin across multiple Facebook accounts AND their pages
    const groups: Record<string, ReelPost[]> = {}
    const keysOrder: string[] = []

    for (const post of posts) {
      const profKey = post.targetProfileId || 'default_prof'
      const pageKey = post.targetPageId || post.targetPageName || 'default_page'
      const fullKey = `${profKey}:::${pageKey}`
      if (!groups[fullKey]) {
        groups[fullKey] = []
        keysOrder.push(fullKey)
      }
      groups[fullKey].push(post)
    }

    if (keysOrder.length <= 1) return posts

    const result: ReelPost[] = []
    let hasMore = true
    let round = 0

    while (hasMore) {
      hasMore = false
      for (const key of keysOrder) {
        if (round < groups[key].length) {
          result.push(groups[key][round])
          hasMore = true
        }
      }
      round++
    }

    return result
  }

  public addPageToProfile(
    profileId: string,
    pageData: {
      name: string
      metaUrl: string
      igUsername?: string
      category?: PageCategory
      tags?: string[]
      videoFolder?: string
      imageFolder?: string
      titlesFile?: string
      intervalHours?: number
    }
  ): FacebookPage {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (!profile) throw new Error('Profile not found')

    if (!profile.pages) profile.pages = []

    const parsed = AppStore.parseMetaUrl(pageData.metaUrl)
    if (!parsed.valid) throw new Error(parsed.message)
    const cleanName =
      pageData.name.trim() || (parsed.pageId ? `Page ${parsed.pageId}` : 'Custom Page')
    const cleanIg = pageData.igUsername ? pageData.igUsername.replace('@', '').trim() : undefined

    const determinedCategory: PageCategory =
      pageData.category ||
      (pageData.tags && pageData.tags.some((t) => t.toLowerCase().includes('video'))
        ? 'Videos'
        : pageData.tags &&
            pageData.tags.some(
              (t) =>
                t.toLowerCase().includes('image') ||
                t.toLowerCase().includes('photo') ||
                t.toLowerCase().includes('img')
            )
          ? 'Images'
          : 'Reels')

    const newPage: FacebookPage = {
      id: `page_${parsed.pageId || Date.now()}`,
      name: cleanName,
      pageId: parsed.pageId,
      businessId: parsed.businessId,
      metaUrl: parsed.composerUrl,
      composerUrl:
        parsed.composerUrl ||
        pageData.metaUrl.trim().replace('/latest/home', '/latest/reels_composer'),
      igUsername: cleanIg,
      category: determinedCategory,
      tags: [determinedCategory],
      videoFolder: pageData.videoFolder,
      imageFolder: pageData.imageFolder,
      titlesFile: pageData.titlesFile,
      intervalHours: pageData.intervalHours || this.data.settings.defaultIntervalHours || 5,
      isEnabled: true,
      isUrlValid: parsed.valid,
      isCustom: true,
      isSelected: true,
      postsPublished: 0,
      createdAt: new Date().toISOString(),
      directUrl: parsed.pageId ? `https://www.facebook.com/${parsed.pageId}` : undefined
    }

    if (
      this.data.profiles.some((p) =>
        p.pages.some((pg) => pg.pageId === newPage.pageId || pg.id === newPage.id)
      )
    )
      throw new Error('This Page is already registered. Edit its existing entry.')
    profile.pages.push(newPage)

    // Set as active selected page
    profile.pages.forEach((p) => {
      p.isSelected = p.id === newPage.id
    })

    profile.fbPageName = newPage.name
    profile.fbPageId = newPage.pageId
    profile.metaUrl = newPage.metaUrl
    profile.igUsername = newPage.igUsername
    profile.availablePages = profile.pages

    this.saveData()
    return newPage
  }

  public updatePage(
    profileId: string,
    pageId: string,
    updates: Partial<FacebookPage>
  ): FacebookPage | undefined {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (!profile || !profile.pages) return undefined

    const idx = profile.pages.findIndex((p) => p.id === pageId || p.pageId === pageId)
    if (idx >= 0) {
      const page = profile.pages[idx]
      if (
        'videoFolder' in updates &&
        page.videoFolder !== updates.videoFolder &&
        this.data.settings.watchedFolders?.some((c) => c.id === page.id)
      )
        throw new Error('Uncheck this folder in System Preferences before reassigning it.')
      if (
        (updates.id && updates.id !== page.id) ||
        (updates.pageId && updates.pageId !== page.pageId)
      )
        throw new Error('Register the new Page ID separately.')
      if (updates.name !== undefined && !updates.name.trim()) throw new Error('Enter a Page name')
      if (updates.metaUrl !== undefined) {
        const parsed = AppStore.parseMetaUrl(updates.metaUrl)
        if (!parsed.valid || parsed.pageId !== page.pageId)
          throw new Error('Enter a Business Suite link for the existing Page ID.')
        updates.metaUrl = parsed.composerUrl
        updates.isUrlValid = true
        if (parsed.pageId) updates.pageId = parsed.pageId
        if (parsed.businessId) updates.businessId = parsed.businessId
        if (parsed.composerUrl) updates.composerUrl = parsed.composerUrl
      }

      if (updates.name && updates.name !== page.name) {
        for (const row of this.data.queue)
          if (
            row.targetProfileId === profile.id &&
            [page.pageId, page.id].includes(row.targetPageId)
          )
            row.targetPageName = updates.name
        for (const channel of this.data.settings.monitoredCreators || [])
          if ([page.pageId, page.id].includes(channel.targetPageId))
            channel.targetPageName = updates.name
      }
      profile.pages[idx] = { ...page, ...updates }
      profile.availablePages = profile.pages

      if (profile.pages[idx].isSelected) {
        profile.fbPageName = profile.pages[idx].name
        profile.fbPageId = profile.pages[idx].pageId
        profile.metaUrl = profile.pages[idx].metaUrl
        profile.igUsername = profile.pages[idx].igUsername
      }

      this.saveData()
      return profile.pages[idx]
    }
    return undefined
  }

  public deletePage(profileId: string, pageId: string): boolean {
    return this.bulkDeletePages(profileId, [pageId])
  }

  public setPageLimits(
    updates: { profileId: string; pageId: string; limit: number }[]
  ): FacebookPage[] {
    const pages = updates.map(({ profileId, pageId, limit }) => {
      const page = this.getProfile(profileId)?.pages.find(
        (p) => p.id === pageId || p.pageId === pageId
      )
      if (!page || !Number.isSafeInteger(limit) || limit < 0)
        throw new Error('Check the Page and daily limit.')
      return page
    })
    if (new Set(pages).size !== pages.length) throw new Error('Duplicate Page in selection.')
    pages.forEach((page, i) => {
      page.dailyPostLimit = updates[i].limit
    })
    this.saveData()
    return pages
  }

  private checkPageRemoval(profile: FacebookProfile, ids: string[]): void {
    const affected = profile.pages.filter(
      (pg) => ids.includes(pg.id) || ids.includes(pg.pageId || '')
    )
    if (this.data.settings.watchedFolders?.some((c) => affected.some((pg) => pg.id === c.id)))
      throw new Error('Uncheck linked folders in System Preferences first.')
    if (
      this.data.settings.monitoredCreators?.some((c) =>
        affected.some((pg) => c.targetPageId === pg.pageId || c.targetPageId === pg.id)
      )
    )
      throw new Error('Remove linked creator channels first.')
    if (
      this.data.queue.some((post) =>
        affected.some((pg) => post.targetPageId === pg.pageId || post.targetPageId === pg.id)
      )
    )
      throw new Error('Review queued items for this Page before removing it.')
  }
  public bulkUpdatePages(
    profileId: string,
    pageIds: string[],
    updates: Partial<FacebookPage>
  ): FacebookPage[] {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (!profile || !profile.pages) return []

    if (['id', 'pageId', 'metaUrl', 'name', 'videoFolder'].some((field) => field in updates))
      throw new Error('Edit Page identity separately.')
    const idSet = new Set(pageIds)
    const updatedPages: FacebookPage[] = []

    profile.pages = profile.pages.map((page) => {
      if (idSet.has(page.id) || (page.pageId && idSet.has(page.pageId))) {
        const updated = { ...page, ...updates }
        updatedPages.push(updated)
        return updated
      }
      return page
    })

    profile.availablePages = profile.pages
    this.saveData()
    return updatedPages
  }

  public bulkDeletePages(profileId: string, pageIds: string[]): boolean {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (!profile || !profile.pages) return false

    if (
      !pageIds.length ||
      pageIds.some((id) => !profile.pages.some((pg) => pg.id === id || pg.pageId === id))
    )
      return false
    this.applyPageSelection(
      pageIds.map((pageId) => ({ profileId, pageId })),
      'delete'
    )
    return true
  }

  public applyPageSelection(selection: PageSelection, action: PageSelectionAction): string[] {
    const selected = selection.map(({ profileId, pageId }) => {
      const profile = this.getProfile(profileId)
      const page = profile?.pages.find((p) => p.id === pageId || p.pageId === pageId)
      if (!profile || !page?.pageId)
        throw new Error('Page selection changed. Select the Pages again.')
      if (action === 'delete') this.checkPageRemoval(profile, [page.id])
      return { profile, page, key: page.pageId }
    })
    const ids = new Set(selected.map((s) => s.key))
    if (!selected.length || ids.size !== selected.length) throw new Error('Choose distinct Pages.')
    if (action === 'delete') {
      for (const profile of new Set(selected.map((s) => s.profile))) {
        profile.pages = profile.pages.filter((p) => !ids.has(p.pageId!))
        profile.availablePages = profile.pages
        const current = profile.pages.find((pg) => pg.isSelected) || profile.pages[0]
        if (current) current.isSelected = true
        profile.fbPageName = current?.name
        profile.fbPageId = current?.pageId
        profile.metaUrl = current?.metaUrl
        profile.igUsername = current?.igUsername
      }
    } else if (action === 'enable' || action === 'disable') {
      for (const { page } of selected) page.isEnabled = action === 'enable'
    } else {
      if (
        ![
          'Reels',
          'Videos',
          'Images',
          'Gaming',
          'Humor',
          'Tech',
          'Viral',
          'News',
          'Lifestyle',
          'Personal'
        ].includes(action?.category)
      )
        throw new Error('Choose a Page category.')
      for (const { page } of selected) {
        page.category = action.category
        page.tags = [action.category]
      }
    }
    this.saveData()
    return Array.from(ids)
  }

  public updatePageFollowers(
    profileId: string,
    pageId: string,
    count: number
  ): FacebookPage | undefined {
    return this.updatePage(profileId, pageId, {
      followersCount: Math.max(0, count),
      lastFollowersCheck: new Date().toISOString()
    })
  }

  public getProfilesByGroup(groupName?: string): FacebookProfile[] {
    if (!groupName || groupName === 'ALL') return this.data.profiles
    return this.data.profiles.filter(
      (p) => (p.group || '').toLowerCase() === groupName.toLowerCase()
    )
  }

  public setSelectedPage(profileId: string, pageIdentifier: string): FacebookPage | undefined {
    const profile = this.data.profiles.find((p) => p.id === profileId)
    if (!profile || !profile.pages) return undefined

    if (!profile.pages.some((p) => p.id === pageIdentifier || p.pageId === pageIdentifier))
      return undefined
    let matched: FacebookPage | undefined
    profile.pages.forEach((p) => {
      const isMatch = p.id === pageIdentifier || p.pageId === pageIdentifier
      p.isSelected = isMatch
      if (isMatch) matched = p
    })

    if (matched) {
      profile.fbPageName = matched.name
      profile.fbPageId = matched.pageId
      profile.metaUrl = matched.metaUrl
      if (matched.igUsername) profile.igUsername = matched.igUsername
      profile.availablePages = profile.pages
      this.saveData()
    }
    return matched
  }

  public getPageById(pageIdentifier: string): FacebookPage | undefined {
    // 1. Search in active profile
    const active = this.getActiveProfile()
    if (active?.pages) {
      const found = active.pages.find((p) => p.id === pageIdentifier || p.pageId === pageIdentifier)
      if (found) return found
    }
    // 2. Search across all profiles for multi-page/multi-profile compatibility
    for (const prof of this.data.profiles) {
      if (prof.pages) {
        const found = prof.pages.find((p) => p.id === pageIdentifier || p.pageId === pageIdentifier)
        if (found) return found
      }
    }
    return undefined
  }

  // --- Backward Compatibility Aliases ---
  public getAccounts(): FacebookProfile[] {
    return this.getProfiles()
  }

  public getActiveAccount(): FacebookProfile | undefined {
    return this.getActiveProfile()
  }

  public createNewAccount(name = 'New Facebook Account'): FacebookProfile {
    return this.createProfile(name)
  }

  public setActiveAccount(id: string): FacebookProfile | undefined {
    return this.setActiveProfile(id)
  }

  public saveAccount(account: FacebookProfile): void {
    this.updateProfile(account.id, account)
  }

  public addCustomPage(pageData: Parameters<AppStore['addPageToProfile']>[1]): FacebookPage {
    const active = this.getActiveProfile()
    return this.addPageToProfile(active?.id || '', pageData)
  }

  public updatePageConfig(
    pageIdentifier: string,
    updates: Partial<FacebookPage>
  ): FacebookPage | undefined {
    const active = this.getActiveProfile()
    return this.updatePage(active?.id || '', pageIdentifier, updates)
  }

  public setActivePage(pageIdentifier: string, igUsername?: string): void {
    const active = this.getActiveProfile()
    if (active) {
      this.setSelectedPage(active.id, pageIdentifier)
      if (igUsername && active) {
        active.igUsername = igUsername
        this.saveData()
      }
    }
  }

  public deleteAccount(id: string): void {
    this.deleteProfile(id)
  }

  // --- Queue, History, Logs, Settings ---
  public getQueue(): ReelPost[] {
    return this.data.queue
  }

  public addToQueue(posts: ReelPost | ReelPost[]): void {
    this.appendRows(posts)
    this.saveData()
  }

  private appendRows(posts: ReelPost | ReelPost[]): void {
    const items = Array.isArray(posts) ? posts : [posts]
    const seen = new Set([...this.data.queue, ...this.data.history].map((p) => p.id))
    const verified = items.map((post, i) => {
      if (!post.id || seen.has(post.id))
        throw new Error('Duplicate or missing queue ID at row ' + (i + 1))
      seen.add(post.id)
      if (
        !['draft', 'schedule', 'now'].includes(post.publishMode) ||
        !['text', 'reel', 'video', 'image'].includes(post.postType) ||
        post.status !== 'idle' ||
        (post.publishMode === 'schedule' && !isValidSchedule(post.scheduledTime || ''))
      )
        throw new Error('Check mode, time and status at row ' + (i + 1))
      const target = this.resolveTarget(post, i + 1)
      if (post.postType === 'text') {
        if (!post.caption?.trim() || post.videoPath || post.imagePaths?.length)
          throw new Error('Check text and remove any media at row ' + (i + 1))
      } else {
        const image = post.postType === 'image'
        const file = image ? post.imagePaths?.[0] : post.videoPath
        if (
          !file ||
          !isAbsolute(file) ||
          /^[\\/]{2}/.test(file) ||
          (image ? post.imagePaths?.length !== 1 || !!post.videoPath : !!post.imagePaths?.length)
        )
          throw new Error('Choose one local file at row ' + (i + 1))
        const info = MediaDoctorService.validateMediaFile(file)
        if (!info.isValid || info.mediaType !== (image ? 'image' : 'video'))
          throw new Error('Check media at row ' + (i + 1) + ': ' + (info.reason || 'type mismatch'))
      }
      return {
        ...post,
        targetProfileId: target.profile.id,
        targetPageId: target.page.pageId || target.page.id,
        targetPageName: target.page.name
      }
    })
    this.data.queue.push(...verified)
  }

  public resolveTarget(
    post: ReelPost,
    row?: number
  ): { profile: FacebookProfile; page: FacebookPage } {
    const prefix = row === undefined ? '' : `Row ${row}: `
    const matches = this.data.profiles
      .filter((p) => !post.targetProfileId || p.id === post.targetProfileId)
      .flatMap((profile) =>
        profile.pages
          .filter(
            (page) =>
              post.targetPageId &&
              (page.id === post.targetPageId || page.pageId === post.targetPageId)
          )
          .map((page) => ({ profile, page }))
      )
    if (matches.length !== 1 || matches[0].page.isEnabled === false)
      throw new Error(prefix + 'Choose one enabled Page and its profile for ' + post.fileName)
    if (post.targetPageName && post.targetPageName !== matches[0].page.name)
      throw new Error(prefix + 'Page name or ID changed. Select the destination again.')
    return matches[0]
  }
  public replaceSchedule(rows: ReelPost[]): void {
    if (
      rows.length !== this.data.queue.length ||
      rows.some(
        (p, i) => p.id !== this.data.queue[i].id || p.publishMode !== this.data.queue[i].publishMode
      )
    )
      throw new Error('Queue changed. Refresh and try again.')
    this.data.queue = rows
    this.saveData()
  }
  public updateQueueItem(id: string, updates: Partial<ReelPost>): ReelPost | undefined {
    if (updates.id && updates.id !== id) throw new Error('Cannot change queue ID')
    const idx = this.data.queue.findIndex((p) => p.id === id)
    if (idx >= 0) {
      this.data.queue[idx] = { ...this.data.queue[idx], ...updates }
      this.saveData()
      return this.data.queue[idx]
    }
    return undefined
  }

  public retryQueueItem(id: string): ReelPost | undefined {
    if (this.data.queue.find((p) => p.id === id)?.status !== 'failed')
      throw new Error('Only failed work is eligible for retry')
    return this.updateQueueItem(id, {
      status: 'idle',
      progress: 0,
      statusMessage: 'Queued for retry',
      error: undefined,
      retryCount: 0
    })
  }

  public retryAllFailed(): ReelPost[] {
    this.data.queue = this.data.queue.map((p) => {
      if (p.status === 'failed') {
        return {
          ...p,
          status: 'idle',
          progress: 0,
          statusMessage: 'Queued for retry',
          error: undefined,
          retryCount: 0
        }
      }
      return p
    })
    this.saveData()
    return this.data.queue
  }

  public deleteFromQueue(id: string): void {
    if (
      this.data.queue.some(
        (r) => r.id === id && ['sharing', 'uploading', 'editing'].includes(r.status)
      )
    )
      throw new Error('Restart to recover interrupted work before removing this item.')
    this.data.queue = this.data.queue.filter((p) => p.id !== id)
    this.saveData()
  }

  public clearCompleted(): void {
    this.data.queue = this.data.queue.filter((row) => row.status !== 'completed')
    this.saveData()
  }
  public clearQueue(): void {
    if (
      this.data.queue.some((r) => ['review', 'sharing', 'uploading', 'editing'].includes(r.status))
    )
      throw new Error('Stop the queue and verify each interrupted or Review item first.')
    this.data.queue = []
    this.saveData()
  }

  public reorderQueue(orderedIds: string[]): ReelPost[] {
    const idMap = new Map(this.data.queue.map((item) => [item.id, item]))
    if (
      idMap.size !== this.data.queue.length ||
      orderedIds.length !== idMap.size ||
      new Set(orderedIds).size !== idMap.size ||
      orderedIds.some((id) => !idMap.has(id))
    )
      throw new Error('Invalid order. Refresh the queue.')
    const newQueue = orderedIds.map((id) => idMap.get(id)!)
    this.data.queue = newQueue
    this.saveData()
    return this.data.queue
  }

  public interleaveQueue(): ReelPost[] {
    const pending = this.data.queue.filter(isPendingPost)
    const ordered = AppStore.interleavePosts(pending)
    if (ordered.every((item, i) => item === pending[i])) return this.data.queue
    let index = 0
    this.data.queue = this.data.queue.map((item) => (isPendingPost(item) ? ordered[index++] : item))
    this.saveData()
    return this.data.queue
  }

  public moveQueueItem(id: string, direction: 'up' | 'down'): ReelPost[] {
    const idx = this.data.queue.findIndex((p) => p.id === id)
    if (idx < 0) return this.data.queue

    if (direction === 'up' && idx > 0) {
      const temp = this.data.queue[idx]
      this.data.queue[idx] = this.data.queue[idx - 1]
      this.data.queue[idx - 1] = temp
      this.saveData()
    } else if (direction === 'down' && idx < this.data.queue.length - 1) {
      const temp = this.data.queue[idx]
      this.data.queue[idx] = this.data.queue[idx + 1]
      this.data.queue[idx + 1] = temp
      this.saveData()
    }

    return this.data.queue
  }

  public getHistory(): ReelPost[] {
    return this.data.history
  }

  public addToHistory(post: ReelPost, hash?: string): void {
    if (this.data.history.some((p) => p.id === post.id))
      throw new Error('Duplicate publication record')
    this.data.queue = this.data.queue.filter((p) => p.id !== post.id)
    this.data.history.unshift(post)
    if (hash && post.outcome === 'published')
      this.rememberHash(hash, post.fileName, post.targetPageName)
    if (this.data.history.length > 200) {
      this.data.history = this.data.history.slice(0, 200)
    }
    if (post.outcome === 'published' && post.targetPageId)
      this.recordDailyPublish(post.targetPageId, post.targetProfileId)
    else this.saveData()
  }

  public clearHistory(): void {
    this.data.history = []
    this.saveData()
  }

  public getLogs(): AutomationLog[] {
    return this.data.logs
  }

  public addLog(log: Omit<AutomationLog, 'id' | 'timestamp'>): AutomationLog {
    const newLog: AutomationLog = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toLocaleTimeString(),
      ...log
    }
    this.data.logs.unshift(newLog)
    if (this.data.logs.length > 500) {
      this.data.logs = this.data.logs.slice(0, 500)
    }
    this.saveData()
    return newLog
  }

  public clearLogs(): void {
    this.data.logs = []
    this.saveData()
  }

  public getSettings(): AppSettings {
    return structuredClone(this.data.settings)
  }

  public saveSettings(settings: Partial<AppSettings>): AppSettings {
    this.data.settings = { ...this.data.settings, ...settings }
    this.saveData()
    return this.getSettings()
  }

  public getMonitoredCreators(): TikTokChannelMonitor[] {
    if (!this.data.settings.monitoredCreators) {
      this.data.settings.monitoredCreators = []
    }

    // Reset daily sync counts if new day
    const todayStr = localDate()
    let hasChanges = false
    this.data.settings.monitoredCreators.forEach((c) => {
      if (c.lastSyncDate !== todayStr) {
        c.syncedTodayCount = 0
        c.lastSyncDate = todayStr
        hasChanges = true
      }
    })

    if (hasChanges) {
      this.saveData()
    }

    return this.data.settings.monitoredCreators
  }

  public addMonitoredCreator(creator: TikTokChannelMonitor): TikTokChannelMonitor {
    const page = this.getPageById(creator.targetPageId)
    if (!page || page.isEnabled === false || page.name !== creator.targetPageName)
      throw new Error('Choose an enabled Page.')
    if (
      !Number.isSafeInteger(creator.dailyLimit) ||
      creator.dailyLimit < 1 ||
      creator.dailyLimit > 5
    )
      throw new Error('Choose a daily limit from 1 to 5.')
    const list = this.getMonitoredCreators()
    const existingIndex = list.findIndex(
      (c) => c.id === creator.id || c.username.toLowerCase() === creator.username.toLowerCase()
    )

    if (existingIndex >= 0)
      throw new Error(
        'Channel already registered. Remove the existing entry before adding it again.'
      )
    else {
      list.push(creator)
      this.saveData()
      return creator
    }
  }

  public updateMonitoredCreator(
    id: string,
    updates: Partial<TikTokChannelMonitor>
  ): TikTokChannelMonitor | undefined {
    const list = this.getMonitoredCreators()
    const idx = list.findIndex((c) => c.id === id)
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updates }
      this.saveData()
      return list[idx]
    }
    return undefined
  }

  public deleteMonitoredCreator(id: string): boolean {
    const list = this.getMonitoredCreators()
    const initialLen = list.length
    this.data.settings.monitoredCreators = list.filter((c) => c.id !== id)
    if (this.data.settings.monitoredCreators.length !== initialLen) {
      this.saveData()
      return true
    }
    return false
  }

  public queueCreatorSync(id: string, videoId: string, post: ReelPost, videoTitle?: string): void {
    const list = this.getMonitoredCreators()
    const creator = list.find((c) => c.id === id)
    if (
      !creator ||
      !creator.isEnabled ||
      creator.targetPageId !== post.targetPageId ||
      !videoId ||
      creator.downloadedVideoIds?.includes(videoId) ||
      creator.syncedTodayCount >= creator.dailyLimit
    )
      throw new Error('Check channel, daily limit and previous imports.')
    // Commit the new queue item and channel counters with one disk replacement.
    this.appendRows(post)
    const todayStr = localDate()
    if (creator.lastSyncDate !== todayStr) {
      creator.syncedTodayCount = 0
      creator.lastSyncDate = todayStr
    }
    creator.syncedTodayCount = (creator.syncedTodayCount || 0) + 1
    creator.totalVideosSynced = (creator.totalVideosSynced || 0) + 1
    creator.lastSyncedVideoId = videoId
    if (videoTitle) creator.lastSyncedVideoTitle = videoTitle
    creator.lastCheckedAt = new Date().toISOString()
    if (!creator.downloadedVideoIds) creator.downloadedVideoIds = []
    if (!creator.downloadedVideoIds.includes(videoId)) {
      creator.downloadedVideoIds.push(videoId)
    }
    this.saveData()
  }
}
