import { safeStorage } from 'electron'
import type { AppSettings } from '../../shared/types'

export function localDate(date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')
}

const privateFields = ['telegramBotToken', 'discordWebhookUrl', 'editorPinCode'] as const
export function persistSettings(settings: AppSettings): Partial<AppSettings> {
  const stored = { ...settings }
  for (const key of privateFields) {
    const value = settings[key]
    if (!value) continue
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
    )
      throw new Error('No secure OS key storage')
    stored[key] = 'sealed:' + safeStorage.encryptString(value).toString('base64')
  }
  return stored
}

export function loadSettings(settings: Partial<AppSettings>): Partial<AppSettings> {
  const output = { ...settings }
  for (const key of privateFields) {
    const value = settings[key]
    if (value?.startsWith('sealed:'))
      output[key] = safeStorage.decryptString(Buffer.from(value.slice(7), 'base64'))
  }
  return output
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function rows(value: unknown, unique = true): value is Record<string, unknown>[] {
  return (
    Array.isArray(value) &&
    value.every((r) => object(r) && typeof r.id === 'string' && r.id.trim()) &&
    (!unique || new Set(value.map((r) => r.id)).size === value.length)
  )
}
export function validateDatabase(data: unknown, legacy = false): void {
  if (!object(data)) throw new Error('Invalid workspace')
  const profiles = data.profiles ?? (legacy ? data.accounts : undefined)
  if (
    !rows(profiles) ||
    (!legacy && !profiles.length) ||
    profiles.some(
      (p) =>
        typeof p.name !== 'string' ||
        !rows(p.pages ?? p.availablePages ?? []) ||
        (p.pages as Record<string, unknown>[] | undefined)?.some(
          (page) => typeof page.name !== 'string'
        )
    )
  )
    throw new Error('Invalid profiles or Page IDs')
  if (!legacy && !profiles.some((p) => p.id === data.activeProfileId))
    throw new Error('Select an existing profile')
  if (!legacy) {
    const pageIds = new Set<string>()
    for (const profile of profiles) {
      if (!rows(profile.pages)) throw new Error('Missing Pages')
      for (const pg of profile.pages) {
        if (
          typeof pg.pageId !== 'string' ||
          !/^\d+$/.test(pg.pageId) ||
          pageIds.has(pg.pageId) ||
          pg.id !== 'page_' + pg.pageId
        )
          throw new Error('Missing or duplicate Page ID')
        if (
          pg.dailyPostLimit !== undefined &&
          (!Number.isSafeInteger(pg.dailyPostLimit) || Number(pg.dailyPostLimit) < 0)
        )
          throw new Error('Invalid Page limit')
        pageIds.add(pg.pageId)
      }
    }
    if (
      data.dailyPublishCounts !== undefined &&
      (!object(data.dailyPublishCounts) ||
        Object.values(data.dailyPublishCounts).some(
          (r) =>
            !object(r) ||
            typeof r.date !== 'string' ||
            !Number.isSafeInteger(r.count) ||
            Number(r.count) < 0
        ))
    )
      throw new Error('Invalid daily counts')
  }
  for (const key of ['queue', 'history', 'logs']) {
    const items = data[key]
    if (legacy && items === undefined) continue
    if (!rows(items, key !== 'logs')) throw new Error('Invalid or duplicate ' + key + ' records')
    if (
      key !== 'logs' &&
      items.some(
        (r) =>
          typeof r.fileName !== 'string' ||
          !Array.isArray(r.hashtags) ||
          r.hashtags.some((t) => typeof t !== 'string') ||
          !Array.isArray(r.tags) ||
          r.tags.some((t) => typeof t !== 'string') ||
          (r.imagePaths !== undefined &&
            (!Array.isArray(r.imagePaths) || r.imagePaths.some((p) => typeof p !== 'string'))) ||
          (r.videoPath !== undefined && typeof r.videoPath !== 'string') ||
          (r.publishMode === 'schedule' && !Number.isFinite(Date.parse(String(r.scheduledTime))))
      )
    )
      throw new Error('Invalid media, tags or schedule')
    if (
      key !== 'logs' &&
      items.some(
        (r) =>
          typeof r.caption !== 'string' ||
          !['draft', 'schedule', 'now'].includes(String(r.publishMode)) ||
          !['reel', 'text', 'video', 'image'].includes(String(r.postType)) ||
          !['idle', 'uploading', 'editing', 'sharing', 'review', 'completed', 'failed'].includes(
            String(r.status)
          ) ||
          !Array.isArray(r.hashtags) ||
          !Array.isArray(r.tags)
      )
    )
      throw new Error('Invalid post')
  }
  if (!(legacy && data.settings === undefined) && !object(data.settings))
    throw new Error('Invalid settings')
  if (!legacy && object(data.settings)) {
    for (const key of [
      'backupRetentionDays',
      'minPostGapHours',
      'maxPostsPerPagePerDay',
      'autoPilotIntervalHours'
    ]) {
      const value = data.settings[key]
      if (
        value !== undefined &&
        (!Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > 365)
      )
        throw new Error('Invalid ' + key)
    }
    if (
      data.settings.peakHoursTimes !== undefined &&
      (!Array.isArray(data.settings.peakHoursTimes) ||
        data.settings.peakHoursTimes.some(
          (item) => typeof item !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item)
        ))
    )
      throw new Error('Invalid peak hours')
  }
}
