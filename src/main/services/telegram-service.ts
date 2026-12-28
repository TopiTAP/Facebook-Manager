import { AppStore } from '../db/store'
import { ReelPost } from '../../shared/types'

const escapeHtml = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export class TelegramNotificationService {
  /**
   * Sends an HTML formatted message to Telegram Bot API
   */
  public static async sendMessage(
    htmlMessage: string,
    customConfig?: { botToken?: string; chatId?: string }
  ): Promise<boolean> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    const token = customConfig?.botToken || settings.telegramBotToken
    const chatId = customConfig?.chatId || settings.telegramChatId

    if (!token || !chatId || !/^\d+:[A-Za-z0-9_-]+$/.test(token.trim()) || !chatId.trim()) {
      return false
    }

    try {
      const endpoint = `https://api.telegram.org/bot${token.trim()}/sendMessage`
      const payload = {
        chat_id: chatId.trim(),
        text: htmlMessage,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        console.warn('Telegram alert rejected', response.status)
        return false
      }

      return true
    } catch {
      console.warn('Telegram alert failed')
      return false
    }
  }

  /**
   * Sends a test ping to verify token and chat ID
   */
  public static async sendTestNotification(
    botToken: string,
    chatId: string
  ): Promise<{ success: boolean; message: string }> {
    const text =
      `🚀 <b>Facebook Manager — Telegram Alert Connected!</b>\n\n` +
      `Your automated command center is now connected to this Telegram chat.\n` +
      `<b>Status:</b> 🟢 Online & Ready\n` +
      `<b>Time:</b> <code>${new Date().toLocaleTimeString()}</code>\n` +
      `<b>System:</b> Facebook Manager`

    const success = await this.sendMessage(text, { botToken, chatId })
    return {
      success,
      message: success
        ? 'Telegram test alert sent successfully! Check your Telegram app.'
        : 'Failed to send Telegram alert. Please check your Bot Token and Chat ID.'
    }
  }

  /**
   * Alert on successful post publication
   */
  public static async notifyPostPublished(post: ReelPost, remainingQueue: number): Promise<void> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.telegramNotifyOnSuccess === false) return

    const isReel = post.postType === 'reel'
    const text =
      `✅ <b>Successfully Published ${isReel ? 'Reel' : 'Post'}!</b>\n\n` +
      `📄 <b>Target Page:</b> <code>${escapeHtml(post.targetPageName || 'Facebook Page')}</code>\n` +
      `📁 <b>File:</b> <code>${escapeHtml(post.fileName || 'video.mp4')}</code>\n` +
      `⏳ <b>Remaining Queue:</b> <b>${remainingQueue}</b> items\n` +
      (post.caption
        ? `💬 <b>Caption:</b> ${escapeHtml(post.caption.slice(0, 200))}...\n\n`
        : '\n') +
      `<i>Facebook Manager</i>`

    await this.sendMessage(text)
  }

  /**
   * Alert on post failure
   */
  public static async notifyPostFailed(post: ReelPost, error: string): Promise<void> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.telegramNotifyOnError === false) return

    const text =
      `⚠️ <b>Publishing Failed / Error Alert</b>\n\n` +
      `📄 <b>Target Page:</b> <code>${escapeHtml(post.targetPageName || 'Facebook Page')}</code>\n` +
      `📁 <b>File:</b> <code>${escapeHtml(post.fileName || 'video.mp4')}</code>\n` +
      `❌ <b>Error:</b> <code>${escapeHtml(error.slice(0, 300))}</code>\n\n` +
      `<i>Facebook Manager</i>`

    await this.sendMessage(text)
  }

  /**
   * Urgent alert on safety circuit breaker tripped
   */
  public static async notifyCircuitBreaker(consecutiveErrors: number): Promise<void> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.telegramNotifyOnBreaker === false) return

    const text =
      `🚨 <b>SAFETY CIRCUIT BREAKER TRIPPED!</b>\n\n` +
      `<b>${consecutiveErrors} consecutive post attempts have failed!</b>\n` +
      'The queue has paused. ' +
      `Please open the Facebook Manager to review errors and resume when ready.`

    await this.sendMessage(text)
  }
}
