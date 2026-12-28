import { BrowserWindow, dialog } from 'electron'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { AppStore } from '../db/store'
import { AutoPilotFeederService } from './auto-pilot-feeder'
import { DesktopNotificationService } from './notification-service'
import { DiscordWebhookService } from './discord-webhook-service'
import { TelegramNotificationService } from './telegram-service'
import { PageApi, RejectedRequest } from './page-api'
import { MediaIndex } from './media-index'
import type { QueueStatusPayload, ReelPost } from '../../shared/types'
import { isPendingPost } from '../../shared/reports'

type WindowRef = BrowserWindow | null | undefined
export function archivePublished(post: ReelPost, store: AppStore): void {
  if (post.outcome !== 'published' || !store.getSettings().usedMediaArchiveEnabled) return
  const files = (item: ReelPost): string[] =>
    item.postType === 'image' ? item.imagePaths || [] : item.videoPath ? [item.videoPath] : []
  for (const file of files(post)) {
    const normalize = (s: string): string =>
      process.platform === 'win32' ? path.resolve(s).toLowerCase() : path.resolve(s)
    if (store.getQueue().some((row) => files(row).some((p) => normalize(p) === normalize(file))))
      continue
    const dir = path.join(path.dirname(file), '_Used')
    fs.mkdirSync(dir, { recursive: true })
    if (fs.lstatSync(dir).isSymbolicLink()) throw new Error('Invalid archive folder')
    fs.copyFileSync(file, path.join(dir, path.basename(file)), fs.constants.COPYFILE_EXCL)
  }
}

export class QueueService {
  private static win: WindowRef
  private static hook?: () => void
  private static run?: AbortController
  private static paused = false
  private static asking = false
  private static cancelled = false
  private static failures = 0
  private static wake?: () => void
  private static next?: number
  static setOnStatusChangeHook(fn: () => void): void {
    this.hook = fn
  }
  static notifyStatusChanged(): void {
    this.hook?.()
    this.send('queue:status-changed', this.getStatus())
  }
  private static send(channel: string, value: unknown): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, value)
  }
  static isQueueRunning(): boolean {
    return !!this.run
  }
  static isBusy(): boolean {
    return !!this.run || this.asking
  }
  static isQueuePaused(): boolean {
    return this.paused
  }
  static getStatus(): QueueStatusPayload {
    return {
      isRunning: !!this.run,
      isPaused: this.paused,
      isCircuitBroken: this.getCircuitBreakerStatus().isTripped,
      isResting: !!this.next,
      wakeUpSecondsRemaining: this.next
        ? Math.max(0, Math.ceil((this.next - Date.now()) / 1000))
        : 0,
      nextWakeupTime: this.next ? new Date(this.next).toISOString() : undefined,
      autoPilot247Active: !!this.run && !!AppStore.getInstance().getSettings().autoPilot247Enabled
    }
  }
  static resetCircuitBreaker(): void {
    this.failures = 0
    this.notifyStatusChanged()
  }
  static getCircuitBreakerStatus(): {
    isTripped: boolean
    consecutiveFailures: number
    maxAllowed: number
  } {
    const maxAllowed = AppStore.getInstance().getSettings().maxConsecutiveFailures || 3
    return {
      isTripped: this.failures >= maxAllowed,
      consecutiveFailures: this.failures,
      maxAllowed
    }
  }
  static pauseQueue(win?: WindowRef): void {
    if (win) this.win = win
    if (this.run) this.paused = true
    this.next = undefined
    this.wake?.()
    this.notifyStatusChanged()
  }
  static resumeQueue(win?: WindowRef): void {
    if (win) this.win = win
    if (!this.getCircuitBreakerStatus().isTripped) this.paused = false
    this.wake?.()
    this.notifyStatusChanged()
  }
  static stopQueue(win?: WindowRef): void {
    if (win) this.win = win
    this.cancelled = true
    this.run?.abort()
    this.wake?.()
  }
  static emergencyStop(win?: WindowRef): void {
    this.stopQueue(win)
  }
  static wakeUpNow(win?: WindowRef): boolean {
    if (win) this.win = win
    this.wake?.()
    return !!this.run
  }
  static replenishNow(win?: WindowRef): ReturnType<typeof AutoPilotFeederService.replenishQueue> {
    if (win) this.win = win
    const store = AppStore.getInstance(),
      result = AutoPilotFeederService.replenishQueue(store)
    if (result.replenishedCount)
      this.log(
        `Folder scan added ${result.replenishedCount} drafts across ${result.pagesReplenished} Page(s).`,
        'success'
      )
    this.send('queue:changed', store.getQueue())
    this.notifyStatusChanged()
    return result
  }
  static setAutoPilotEnabled(value: boolean, win?: WindowRef): void {
    AppStore.getInstance().saveSettings({ autoPilot247Enabled: value })
    this.wakeUpNow(win)
  }

  static async startQueue(win?: WindowRef, onlyId?: string | string[]): Promise<boolean> {
    if (this.run || this.asking || !win || win.isDestroyed()) return false
    this.win = win
    const store = AppStore.getInstance()
    const selected =
      onlyId === undefined ? null : new Set(Array.isArray(onlyId) ? onlyId : [onlyId])
    const rows = store
      .getQueue()
      .filter((row) => isPendingPost(row) && (!selected || selected.has(row.id)))
    if (!rows.length || this.getCircuitBreakerStatus().isTripped) return false
    const jobs = new Map(rows.map((row) => [row.id, JSON.stringify(row)]))
    const labels = rows.map(
      (row) =>
        `${row.publishMode === 'schedule' ? new Date(row.scheduledTime || '').toLocaleString() : 'Now'} · ${row.targetPageName} (${row.targetPageId}) · ${row.videoPath || row.imagePaths?.[0] || row.caption.substring(0, 64)}`
    )
    this.asking = true
    this.cancelled = false
    try {
      const answer = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'Confirm Facebook publishing',
        message: `Authorize ${rows.length} Facebook Page post(s)?`,
        detail:
          labels.slice(0, 12).join('\n') +
          (labels.length > 12 ? '\nReview all remaining items in Automation Pipeline.' : '') +
          '\nDrafts stay local. Future posts require the app to stay open. New rows require a separate start.',
        buttons: ['Cancel', 'Authorize publishing'],
        defaultId: 0,
        cancelId: 0
      })
      if (this.cancelled || answer.response !== 1 || win.isDestroyed()) return false
      this.run = new AbortController()
      this.paused = false
      this.notifyStatusChanged()
      void this.process(jobs, this.run.signal)
        .catch(() => {
          dialog.showErrorBox(
            'Queue stopped',
            'Storage or processing failed. Check disk space, restart to recover interrupted rows, and verify the last Page result in Meta.'
          )
        })
        .finally(() => {
          this.run = undefined
          this.next = undefined
          this.paused = false
          this.notifyStatusChanged()
        })
      return true
    } finally {
      this.asking = false
    }
  }

  private static async wait(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(finish, Math.min(ms, 60000))
      this.wake = finish
      function finish(): void {
        clearTimeout(timer)
        resolve()
      }
    })
    this.wake = undefined
  }
  private static async process(jobs: Map<string, string>, signal: AbortSignal): Promise<void> {
    const store = AppStore.getInstance()
    while (!signal.aborted && jobs.size) {
      if (this.paused) {
        await this.wait(60000)
        continue
      }
      const rows = store.getQueue().filter((row) => jobs.get(row.id) === JSON.stringify(row))
      if (!rows.length) break
      const now = Date.now()
      const post = rows.find(
        (p) => p.publishMode !== 'schedule' || !(Date.parse(p.scheduledTime || '') > now)
      )
      if (!post) {
        this.next = Math.min(...rows.map((p) => Date.parse(p.scheduledTime!)))
        this.notifyStatusChanged()
        await this.wait(this.next - now)
        this.next = undefined
        continue
      }
      jobs.delete(post.id)
      let submitted = false,
        confirmed = false
      let livePostUrl: string | undefined
      const change = (patch: Partial<ReelPost>): void => {
        const row = store.updateQueueItem(post.id, patch)
        if (!row) throw new Error('Item removed')
        this.send('queue:item-updated', row)
      }
      try {
        const target = store.resolveTarget(post),
          id = target.page.pageId
        if (!id || !store.canPublishToday(id)) throw new Error('Check Page ID and daily limit.')
        if (
          post.publishMode !== 'now' &&
          !(
            post.publishMode === 'schedule' && Number.isFinite(Date.parse(post.scheduledTime || ''))
          )
        )
          throw new Error('Check schedule and mode.')
        PageApi.validate(post, id)
        const media = post.videoPath || post.imagePaths?.[0]
        const hash =
          media && store.getSettings().duplicateVideoDetectionEnabled
            ? await MediaIndex.getFileHash(media)
            : ''
        if (signal.aborted) break
        if (this.paused) {
          jobs.set(post.id, JSON.stringify(post))
          continue
        }
        change({ status: 'sharing', progress: 10, statusMessage: 'Submitting to Meta…' })
        this.notifyStatusChanged()
        submitted = true
        const reply = await PageApi.publish(post, id, signal)
        livePostUrl = 'https://www.facebook.com/' + reply.id
        if (!reply.confirmed) {
          change({
            status: 'review',
            outcome: 'submitted',
            livePostUrl,
            statusMessage: 'Meta received the file. Verify publication before retrying.'
          })
          break
        }
        const published: ReelPost = {
          ...post,
          livePostUrl,
          outcome: 'published',
          status: 'completed',
          progress: 100,
          statusMessage: 'Published',
          publishedAt: new Date().toISOString()
        }
        store.addToHistory(published, hash)
        confirmed = true
        this.failures = 0
        this.send('queue:item-completed', published)
        this.send('queue:daily-stats-updated', store.getAllDailyPublishCounts())
        try {
          archivePublished(published, store)
        } catch {
          this.log('Archive copy skipped. Check _Used and free space.', 'warning')
        }
        this.log('Facebook confirmed publication.', 'success')
        DesktopNotificationService.notifyPublished(published)
        void DiscordWebhookService.notifyPostPublished(published, store.getQueue().length)
        void TelegramNotificationService.notifyPostPublished(published, store.getQueue().length)
      } catch (error) {
        if (confirmed) throw error
        const review = submitted && !(error instanceof RejectedRequest)
        const message = review
          ? livePostUrl
            ? 'Meta returned a receipt but local saving failed. Check Meta before retrying.'
            : 'Outcome uncertain. Check Meta before retrying.'
          : error instanceof Error
            ? error.message
            : 'Could not publish'
        change({
          ...(livePostUrl ? { livePostUrl, outcome: 'submitted' as const } : {}),
          status: review ? 'review' : 'failed',
          progress: 0,
          error: message,
          statusMessage: message
        })
        this.log(message, 'error')
        if (review) break
        void DiscordWebhookService.notifyPostFailed(post, message)
        void TelegramNotificationService.notifyPostFailed(post, message)
        this.failures++
        DesktopNotificationService.notifyFailed(post, message)
        if (this.getCircuitBreakerStatus().isTripped) {
          this.paused = true
          this.send('queue:circuit-breaker-tripped', this.getCircuitBreakerStatus())
          DesktopNotificationService.notifyCircuitBreaker(this.failures)
          void TelegramNotificationService.notifyCircuitBreaker(this.failures)
        }
      }
      this.notifyStatusChanged()
      if (!signal.aborted && !this.paused && jobs.size)
        await this.wait((store.getSettings().uploadDelaySeconds || 5) * 1000)
    }
  }
  private static log(message: string, level: 'success' | 'warning' | 'error'): void {
    try {
      this.send('automation:log', AppStore.getInstance().addLog({ message, level, step: 'idle' }))
    } catch {
      console.warn('Activity log could not be saved. Check workspace storage.')
    }
  }
}
