import * as fs from 'node:fs'
import * as path from 'node:path'
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate'
import { createHash, randomUUID } from 'node:crypto'
import { AppStore } from '../db/store'
import { DataPathManager } from '../db/data-paths'
import { localDate, validateDatabase } from '../db/persistence'
import type { AppSettings, StorageCleanupResult } from '../../shared/types'

type Snapshot = ReturnType<AppStore['exportDatabase']>
const limit = 32 * 1024 * 1024
const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
function portable(data: Snapshot): Snapshot {
  const settings: Partial<AppSettings> = {}
  for (const key of [
    'minimizeToTray',
    'defaultIntervalHours',
    'defaultHashtags',
    'peakHoursTimes',
    'minPostGapHours',
    'maxPostsPerPagePerDay',
    'enableAudioChimes',
    'audioChimeVolume',
    'backupRetentionDays',
    'autoDailyBackupEnabled'
  ] as const) {
    const v = data.settings[key]
    if (v !== undefined) Object.assign(settings, { [key]: v })
  }
  const profiles = data.profiles.map(({ id, name, description, pages }) => ({
    id,
    name,
    description,
    profileDir: '',
    isConnected: false,
    pages: pages.map(
      ({
        id,
        name,
        pageId,
        businessId,
        igUsername,
        category,
        tags,
        isSelected,
        dailyPostLimit,
        videoFolder,
        imageFolder,
        titlesFile,
        intervalHours,
        isEnabled
      }) => ({
        id,
        name,
        pageId,
        businessId,
        igUsername,
        category,
        tags,
        isSelected,
        dailyPostLimit,
        videoFolder,
        imageFolder,
        titlesFile,
        intervalHours,
        isEnabled
      })
    )
  }))
  return {
    profiles,
    activeProfileId: data.activeProfileId,
    queue: data.queue,
    history: data.history,
    logs: [],
    settings: settings as AppSettings,
    dailyPublishCounts: data.dailyPublishCounts,
    postedVideoHashes: data.postedVideoHashes
  }
}

export class BackupService {
  private static folder(): string {
    const folder = path.join(DataPathManager.getDataRoot(), 'Backups')
    fs.mkdirSync(folder, { recursive: true })
    return folder
  }
  static read(file: string): Snapshot {
    if (fs.statSync(file).size > limit) throw new Error('Archive is too large')
    let entries = 0
    const records = unzipSync(fs.readFileSync(file), {
      filter: (entry) => {
        if (
          ++entries > 2 ||
          !['workspace.json', 'sha256.txt'].includes(entry.name) ||
          entry.originalSize > limit
        )
          throw new Error('Unsupported backup format')
        return true
      }
    })
    const body = records['workspace.json']
    if (!body || !records['sha256.txt'] || digest(body) !== strFromU8(records['sha256.txt']))
      throw new Error('Incomplete backup')
    const parsed = JSON.parse(strFromU8(body))
    if (parsed.version !== 1) throw new Error('Incompatible backup version')
    validateDatabase(parsed.workspace)
    return portable(parsed.workspace)
  }
  static exportFullWorkspaceZip(file: string): {
    success: true
    zipPath: string
    sizeBytes: number
    fileCount: number
  } {
    if (path.extname(file).toLowerCase() !== '.zip') throw new Error('Choose a .zip destination')
    const body = strToU8(
      JSON.stringify({ version: 1, workspace: portable(AppStore.getInstance().exportDatabase()) })
    )
    if (body.length > limit) throw new Error('Workspace exceeds 32 MiB')
    const archive = zipSync({ 'workspace.json': body, 'sha256.txt': strToU8(digest(body)) })
    const tmp = file + '.' + randomUUID() + '.tmp'
    try {
      fs.writeFileSync(tmp, archive, { flag: 'wx', mode: 0o600, flush: true })
      this.read(tmp)
      fs.renameSync(tmp, file)
    } finally {
      fs.rmSync(tmp, { force: true })
    }
    return { success: true, zipPath: file, sizeBytes: archive.length, fileCount: 2 }
  }
  static checkpoint(): void {
    this.exportFullWorkspaceZip(path.join(this.folder(), 'before-change-' + Date.now() + '.zip'))
  }
  static restoreFullWorkspaceZip(file: string): { success: true; message: string } {
    const next = this.read(file)
    this.checkpoint()
    AppStore.getInstance().restoreDatabase(next)
    return {
      success: true,
      message: 'Workspace restored. Review paths and reconnect notifications.'
    }
  }
  static runScheduledBackupIfDue(): { performed: boolean; backupPath?: string } {
    const store = AppStore.getInstance(),
      s = store.getSettings(),
      today = localDate()
    if (s.autoDailyBackupEnabled === false || s.lastBackupDate === today)
      return { performed: false }
    const root = this.folder(),
      backupPath = path.join(root, `daily-${today}.zip`)
    this.exportFullWorkspaceZip(backupPath)
    store.saveSettings({ lastBackupDate: today })
    const keep = Math.max(1, Math.floor(s.backupRetentionDays || 5))
    for (const f of fs
      .readdirSync(root)
      .filter((n) => /^daily-\d{4}-\d{2}-\d{2}\.zip$/.test(n))
      .sort()
      .reverse()
      .slice(keep))
      fs.unlinkSync(path.join(root, f))
    return { performed: true, backupPath }
  }
  static cleanupStorage(days = 7): StorageCleanupResult {
    let reclaimedBytes = 0,
      cleanedMediaCount = 0
    for (const name of fs.readdirSync(this.folder())) {
      if (!/\.zip\.[a-f0-9-]{36}\.tmp$/.test(name)) continue
      const file = path.join(this.folder(), name),
        stat = fs.lstatSync(file)
      if (stat.isFile() && Date.now() - stat.mtimeMs > Math.max(1, days) * 86400000) {
        fs.unlinkSync(file)
        reclaimedBytes += stat.size
        cleanedMediaCount++
      }
    }
    return {
      cleanedMediaCount,
      downloadsCleanedCount: 0,
      reclaimedBytes,
      reclaimedMb: reclaimedBytes / 1048576
    }
  }
}
