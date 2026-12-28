import { Notification, nativeImage } from 'electron'
import * as path from 'path'
import { AppStore } from '../db/store'
import { ReelPost } from '../../shared/types'

export class DesktopNotificationService {
  private static getAppIcon(): Electron.NativeImage | undefined {
    try {
      const iconPath = path.join(__dirname, '../../resources/icon.png')
      return nativeImage.createFromPath(iconPath)
    } catch {
      return undefined
    }
  }

  public static showNotification(title: string, body: string): void {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.desktopNotificationsEnabled === false) return
    if (!Notification.isSupported()) return

    try {
      const notif = new Notification({
        title,
        body,
        icon: this.getAppIcon()
      })
      notif.show()
    } catch (err) {
      console.warn('[DesktopNotificationService] Failed to display native toast:', err)
    }
  }

  public static notifyPublished(post: ReelPost): void {
    const isReel = post.postType === 'reel'
    this.showNotification(
      `Facebook Manager — ${isReel ? 'Reel' : 'Post'} Published!`,
      `Successfully published to ${post.targetPageName || 'Facebook Page'}: ${post.fileName}`
    )
  }

  public static notifyFailed(post: ReelPost, error: string): void {
    this.showNotification(
      `Facebook Manager — Publishing Error`,
      `Failed to publish ${post.fileName} to ${post.targetPageName || 'Page'}: ${error.slice(0, 100)}`
    )
  }

  public static notifyCircuitBreaker(consecutiveErrors: number): void {
    this.showNotification(
      `🚨 Safety Circuit Breaker Tripped!`,
      `${consecutiveErrors} consecutive post attempts failed. Queue execution automatically paused to protect accounts.`
    )
  }

  public static notifyCrashRecovered(recoveredCount: number, _autoResumed: boolean): void {
    this.showNotification(
      `Session Crash Recovery Active`,
      `Held ${recoveredCount} interrupted tasks for review. Check Meta before retrying.`
    )
  }
}
