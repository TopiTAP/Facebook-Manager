import * as fs from 'fs'
import * as path from 'path'
import { BulkCampaignRow, ReelPost, PostType, PublishMode } from '../../shared/types'
import { parse } from 'csv-parse/sync'
import { randomUUID } from 'node:crypto'
import { localDate } from '../db/persistence'
import { MediaDoctorService } from './media-doctor-service'

export class CsvService {
  private static escapeCsvValue(val: unknown): string {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }

  public static exportCampaignToCsv(rows: BulkCampaignRow[], destFilePath: string): boolean {
    try {
      const headers = [
        'ID',
        'FilePath',
        'FileName',
        'PostType',
        'Caption',
        'Hashtags',
        'Tags',
        'TargetPageId',
        'TargetPageName',
        'TargetProfileId',
        'CrossPostInstagram',
        'PublishMode',
        'ScheduleDateTime'
      ]

      const csvLines: string[] = [headers.join(',')]

      rows.forEach((row) => {
        const line = [
          this.escapeCsvValue(row.id),
          this.escapeCsvValue(row.filePath),
          this.escapeCsvValue(row.fileName),
          this.escapeCsvValue(row.postType),
          this.escapeCsvValue(row.caption),
          this.escapeCsvValue((row.hashtags || []).join(' ')),
          this.escapeCsvValue((row.tags || []).join(',')),
          this.escapeCsvValue(row.targetPageId || ''),
          this.escapeCsvValue(row.targetPageName || ''),
          this.escapeCsvValue(row.targetProfileId || ''),
          this.escapeCsvValue(row.crossPostToInstagram ? 'true' : 'false'),
          this.escapeCsvValue(row.publishMode),
          this.escapeCsvValue(row.scheduleDateTime || '')
        ].join(',')

        csvLines.push(line)
      })

      const targetDir = path.dirname(destFilePath)
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true })
      }

      if (path.extname(destFilePath).toLowerCase() !== '.csv') return false
      const temp = destFilePath + '.' + randomUUID() + '.tmp'
      try {
        fs.writeFileSync(temp, csvLines.join('\r\n'), { flag: 'wx', mode: 0o600, flush: true })
        fs.renameSync(temp, destFilePath)
      } finally {
        fs.rmSync(temp, { force: true })
      }
      return true
    } catch (err) {
      console.error('Error exporting campaign CSV:', err)
      return false
    }
  }

  public static importCampaignFromCsv(sourceFilePath: string): BulkCampaignRow[] {
    if (fs.statSync(sourceFilePath).size > 16 * 1024 * 1024) throw new Error('CSV exceeds 16 MiB')
    const records: Record<string, string>[] = parse(fs.readFileSync(sourceFilePath), {
      bom: true,
      skip_empty_lines: true,
      columns: (names: string[]) => {
        const fields = names.map((n) => n.trim().toLowerCase())
        if (new Set(fields).size !== fields.length) throw new Error('Duplicate CSV columns')
        return fields
      }
    })
    if (!records.length) throw new Error('CSV contains no records')
    const rows: BulkCampaignRow[] = []
    const seen = new Set<string>()
    for (const [index, record] of records.entries()) {
      const i = index + 2
      const id = record.id?.trim() || randomUUID()
      if (seen.has(id)) throw new Error('Duplicate ID at row ' + i)
      seen.add(id)
      const publishMode = record.publishmode?.trim().toLowerCase() as PublishMode
      const postType = record.posttype?.trim().toLowerCase() as PostType
      if (
        !['draft', 'now', 'schedule'].includes(publishMode) ||
        !['reel', 'video', 'image', 'text'].includes(postType)
      )
        throw new Error('Check PublishMode and PostType at row ' + i)
      const cross = (record.crosspostinstagram ?? record.instagram ?? '').trim().toLowerCase()
      if (!['true', 'false', ''].includes(cross))
        throw new Error('Invalid CrossPostInstagram at row ' + i)
      const crossPost = cross === 'true'
      const filePath =
        record['filepath'] || record['path'] || record['video'] || record['file'] || ''
      if (postType === 'text' && filePath)
        throw new Error('Clear FilePath or choose a media PostType at row ' + i)
      if (filePath && (!path.isAbsolute(filePath) || /^[\\/]{2}/.test(filePath)))
        throw new Error('Use an absolute local file path at row ' + i)
      const scheduled = record['scheduledatetime'] || record['scheduledate'] || ''
      if (scheduled && publishMode === 'schedule' && !validTimestamp(scheduled))
        throw new Error('Invalid schedule at row ' + i)
      const fileName = record['filename'] || (filePath ? path.basename(filePath) : `Item #${i}`)
      const rawHashtags = record['hashtags'] || ''
      const hashtags = rawHashtags
        .split(/[\s,]+/)
        .map((h: string) => h.replace('#', '').trim())
        .filter(Boolean)

      const rawTags = record['tags'] || ''
      const tags = rawTags
        .split(/[,]+/)
        .map((t: string) => t.replace('#', '').trim())
        .filter(Boolean)

      let fileSize = 0
      if (filePath && fs.existsSync(filePath)) {
        try {
          fileSize = fs.statSync(filePath).size
        } catch {
          // ignore
        }
      }

      rows.push({
        id,
        filePath,
        fileName,
        fileSize,
        caption: record.caption ?? record.title ?? '',
        hashtags,
        tags,
        targetPageId: record['targetpageid'] || record['pageid'] || undefined,
        targetPageName: record['targetpagename'] || record['pagename'] || undefined,
        targetProfileId: record['targetprofileid'] || undefined,
        crossPostToInstagram: crossPost,
        publishMode,
        scheduleDateTime: record['scheduledatetime'] || record['scheduledate'] || '',
        postType
      })
    }
    return rows
  }

  public static convertBulkRowsToQueueItems(rows: BulkCampaignRow[]): ReelPost[] {
    const ids = new Set<string>()
    return rows.map((row, idx) => {
      if (!row.id || ids.has(row.id)) throw new Error('Duplicate or missing ID at row ' + (idx + 1))
      ids.add(row.id)
      if (
        !['reel', 'video', 'image', 'text'].includes(row.postType) ||
        !['now', 'schedule', 'draft'].includes(row.publishMode)
      )
        throw new Error('Check mode and type at row ' + (idx + 1))
      if (row.publishMode === 'schedule' && !isValidSchedule(row.scheduleDateTime))
        throw new Error('Choose a future schedule at row ' + (idx + 1))
      if (row.postType !== 'text') {
        if (!row.filePath || !path.isAbsolute(row.filePath) || /^[\\/]{2}/.test(row.filePath))
          throw new Error('Choose local media at row ' + (idx + 1))
        const info = MediaDoctorService.validateMediaFile(row.filePath)
        if (!info.isValid || info.mediaType !== (row.postType === 'image' ? 'image' : 'video'))
          throw new Error(
            'Check media at row ' + (idx + 1) + ': ' + (info.reason || 'type mismatch')
          )
      }
      if (row.postType === 'text' && row.filePath)
        throw new Error('Clear FilePath or choose a media PostType at row ' + (idx + 1))
      if (row.postType === 'text' && !row.caption.trim())
        throw new Error('Missing caption at row ' + (idx + 1))
      if (!row.targetPageId) throw new Error('Select a Page at row ' + (idx + 1))
      if (row.crossPostToInstagram) throw new Error('Clear CrossPostInstagram at row ' + (idx + 1))
      const isReel = row.postType === 'reel' || row.postType === 'video'
      const isImage = row.postType === 'image'

      return {
        id: randomUUID(),
        postType: row.postType,
        videoPath: isReel ? row.filePath : undefined,
        imagePaths: isImage ? [row.filePath] : undefined,
        fileName: row.fileName,
        fileSize: row.fileSize,
        caption: row.caption,
        hashtags: row.hashtags,
        tags: row.tags,
        crossPostToInstagram: row.crossPostToInstagram,
        publishMode: row.publishMode,
        scheduledTime:
          row.publishMode === 'schedule' ? new Date(row.scheduleDateTime).toISOString() : undefined,
        scheduledDate:
          row.publishMode === 'schedule' ? localDate(new Date(row.scheduleDateTime)) : undefined,
        shareToStory: false,
        closedCaptions: true,
        targetPageId: row.targetPageId,
        targetPageName: row.targetPageName,
        targetProfileId: row.targetProfileId,
        orderIndex: idx,
        status: 'idle',
        progress: 0,
        statusMessage:
          row.publishMode === 'draft'
            ? 'Draft'
            : row.publishMode === 'now'
              ? 'Ready (Share Now)'
              : 'Scheduled: ' + row.scheduleDateTime,
        createdAt: new Date().toISOString()
      }
    })
  }
}
export function isValidSchedule(value: string): boolean {
  return validTimestamp(value) && Date.parse(value) > Date.now()
}
function validTimestamp(value: string): boolean {
  if (
    !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)?$/.test(
      value
    )
  )
    return false
  const day = new Date(value.slice(0, 10) + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value.slice(0, 10))
    return false
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return false
  if (/(Z|[+-]\d\d:\d\d)$/.test(value)) return true
  return (
    localDate(date) === value.slice(0, 10) &&
    date.getHours() === Number(value.slice(11, 13)) &&
    date.getMinutes() === Number(value.slice(14, 16))
  )
}
