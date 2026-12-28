import { BrowserWindow } from 'electron'
import { AppStore } from '../db/store'
import { QueueService } from './queue-service'
import { DesktopNotificationService } from './notification-service'
import { CrashRecoveryReport } from '../../shared/types'

export class CrashRecoveryService {
  private static lastReport: CrashRecoveryReport | null = null

  public static initialize(mainWindow?: BrowserWindow | null): CrashRecoveryReport | null {
    try {
      const store = AppStore.getInstance()
      const queue = store.getQueue()

      // Find any items that were left in active states during unexpected crash/close
      const stuckStatuses = ['uploading', 'editing', 'sharing']
      const stuckItems = queue.filter((item) => stuckStatuses.includes(item.status))

      if (stuckItems.length === 0) {
        return null
      }

      const stuckIds = stuckItems.map((item) => item.id)

      // Never automatically retry an interrupted request.
      for (const item of stuckItems) {
        store.updateQueueItem(item.id, {
          status: 'review',
          statusMessage: 'Interrupted. Verify with Meta before taking further action.'
        })
      }

      store.addLog({
        level: 'warning',
        step: 'idle',
        message: `[Crash Recovery] Detected ${stuckItems.length} interrupted task(s) from previous session. Held for review.`
      })

      const autoResume = false
      const report: CrashRecoveryReport = {
        recoveredCount: stuckItems.length,
        recoveredItemIds: stuckIds,
        autoResumed: autoResume,
        recoveredAt: new Date().toISOString()
      }

      this.lastReport = report

      DesktopNotificationService.notifyCrashRecovered(stuckItems.length, autoResume)

      // Broadcast to renderer
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('crash:recovery-detected', report)
      }

      return report
    } catch (err) {
      console.error('[CrashRecovery] Failed to initialize recovery check:', err)
      return null
    }
  }

  public static getLastReport(): CrashRecoveryReport | null {
    return this.lastReport
  }

  public static dismissReport(): boolean {
    this.lastReport = null
    return true
  }

  public static async resumeQueue(mainWindow?: BrowserWindow | null): Promise<boolean> {
    const started = await QueueService.startQueue(mainWindow)
    if (started) this.lastReport = null
    return started
  }
}
