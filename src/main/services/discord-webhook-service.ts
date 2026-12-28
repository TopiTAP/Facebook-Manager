import { AppStore } from '../db/store'
import { ReelPost } from '../../shared/types'
import { historyPage, historyPageLabel, isPendingPost, publishedRows } from '../../shared/reports'

export class DiscordWebhookService {
  public static async sendWebhook(
    payload: Record<string, unknown>,
    customUrl?: string
  ): Promise<boolean> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()
    const webhookUrl = customUrl || settings.discordWebhookUrl

    if (
      !webhookUrl ||
      !/^https:\/\/discord(?:app)?\.com\/api\/webhooks\/\d+\/[a-zA-Z0-9._-]+$/.test(webhookUrl)
    ) {
      return false
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, allowed_mentions: { parse: [] } })
      })

      return response.ok
    } catch {
      console.warn('Could not deliver Discord alert.')
      return false
    }
  }

  public static async sendSimpleNotification(
    content: string,
    customUrl?: string
  ): Promise<boolean> {
    return this.sendWebhook(
      {
        username: 'Facebook Manager',
        content
      },
      customUrl
    )
  }

  public static async sendTestNotification(
    webhookUrl: string
  ): Promise<{ success: boolean; message: string }> {
    const payload = {
      username: 'Facebook Manager',
      embeds: [
        {
          title: '⚡ Discord Alert Bot Connected Successfully!',
          description: 'Facebook Manager test notification.',
          color: 0x10b981, // Emerald Green
          fields: [
            { name: 'Status', value: '🟢 Online & Ready', inline: true },
            { name: 'Timestamp', value: new Date().toLocaleTimeString(), inline: true }
          ],
          footer: { text: 'Facebook Manager' }
        }
      ]
    }

    const success = await this.sendWebhook(payload, webhookUrl)
    return {
      success,
      message: success
        ? 'Test alert sent successfully! Check your Discord channel.'
        : 'Failed to send alert. Check that the Webhook URL is valid.'
    }
  }

  public static async notifyPostPublished(post: ReelPost, remainingQueue: number): Promise<void> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.discordNotifyOnSuccess === false) return

    const isReel = post.postType === 'reel'
    const payload = {
      username: 'Facebook Manager',
      embeds: [
        {
          title: `🚀 Successfully Published ${isReel ? 'Reel' : 'Post'}!`,
          description: post.caption
            ? `**Caption:**\n${post.caption.slice(0, 300)}`
            : '*No caption provided*',
          color: 0x10b981, // Green
          fields: [
            { name: 'Target Page', value: post.targetPageName || 'Connected Page', inline: true },
            { name: 'Remaining in Queue', value: `${remainingQueue} posts`, inline: true },
            { name: 'File', value: `\`${post.fileName}\``, inline: true }
          ],
          footer: { text: 'Facebook Manager • Automation Engine' },
          timestamp: new Date().toISOString()
        }
      ]
    }

    await this.sendWebhook(payload)
  }

  public static async notifyPostFailed(post: ReelPost, error: string): Promise<void> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()

    if (settings.discordNotifyOnError === false) return

    const payload = {
      username: 'Facebook Manager',
      embeds: [
        {
          title: '⚠️ Publishing Failed / Error Alert',
          description: `Failed to publish post: **${post.fileName}**`,
          color: 0xef4444, // Red
          fields: [
            { name: 'Target Page', value: post.targetPageName || 'Connected Page', inline: true },
            { name: 'Error Details', value: `\`\`\`${error.slice(0, 350)}\`\`\``, inline: false }
          ],
          footer: { text: 'Facebook Manager • Alert System' },
          timestamp: new Date().toISOString()
        }
      ]
    }

    await this.sendWebhook(payload)
  }

  /**
   * Phase 3: Automated Weekly Performance & Operations Summary Report
   */
  public static async sendWeeklyReport(
    customUrl?: string
  ): Promise<{ success: boolean; message: string }> {
    const store = AppStore.getInstance()
    const settings = store.getSettings()
    const webhookUrl = customUrl || settings.discordWebhookUrl

    if (!webhookUrl || !webhookUrl.startsWith('http')) {
      return { success: false, message: 'No valid Discord Webhook URL configured in Settings.' }
    }

    try {
      const history = store.getHistory()
      const queue = store.getQueue()
      const profiles = store.getProfiles()

      const now = Date.now()
      const sevenDaysAgo = now - 7 * 24 * 3600 * 1000
      const weeklyPosts = publishedRows(history).filter(
        (p) =>
          p.publishedAt &&
          Date.parse(p.publishedAt) >= sevenDaysAgo &&
          Date.parse(p.publishedAt) <= now
      )
      const successCount = weeklyPosts.length
      const held = queue.filter((p) => p.status === 'failed' || p.status === 'review').length

      const totalPages = profiles.reduce((acc, p) => acc + (p.pages?.length || 0), 0)
      const pendingQueueCount = queue.filter(isPendingPost).length

      // Top published pages breakdown
      const pageCounts = new Map<string, { name: string; count: number }>()
      weeklyPosts.forEach((p) => {
        const key = historyPage(p)
        const row = pageCounts.get(key) ?? { name: historyPageLabel(p), count: 0 }
        row.count++
        pageCounts.set(key, row)
      })
      const topPagesSummary =
        Array.from(pageCounts.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 3)
          .map(({ name, count }) => `• **${name}**: ${count} posts`)
          .join('\n') || '• *No posts recorded this week*'

      const payload = {
        username: 'Facebook Manager Weekly Digest',
        embeds: [
          {
            title: 'Facebook Pages · Weekly report',
            description:
              'Confirmed publications in retained local history (up to 200 records) and current queue status.',
            color: 0x6366f1, // Indigo
            fields: [
              {
                name: '🚀 Published This Week',
                value: `**${successCount}** confirmed`,
                inline: true
              },
              {
                name: 'Needs attention',
                value: `**${held}** failed or awaiting review`,
                inline: true
              },
              {
                name: '⏳ Queue Backlog',
                value: `**${pendingQueueCount}** pending posts`,
                inline: true
              },
              {
                name: '👥 Managed Assets',
                value: `${profiles.length} Profiles • ${totalPages} Pages`,
                inline: true
              },
              {
                name: '📅 Daily Velocity',
                value: `~${(successCount / 7).toFixed(1)} posts/day`,
                inline: true
              },
              {
                name: '🗓️ Report Period',
                value: `Last 7 Days (Ending ${new Date().toLocaleDateString()})`,
                inline: true
              },
              {
                name: '🏆 Top Active Pages',
                value: topPagesSummary,
                inline: false
              }
            ],
            footer: { text: 'Facebook Manager • Weekly Intelligence' },
            timestamp: new Date().toISOString()
          }
        ]
      }

      const success = await this.sendWebhook(payload, webhookUrl)
      if (success && !customUrl && store.getSettings().discordWebhookUrl === webhookUrl) {
        store.saveSettings({ lastWeeklyReportSent: new Date().toISOString() })
      }

      return {
        success,
        message: success
          ? 'Weekly executive report dispatched successfully to Discord!'
          : 'Failed to send weekly report. Verify Webhook URL.'
      }
    } catch (err) {
      console.warn('[DiscordWebhookService] Weekly report error:', err)
      return {
        success: false,
        message: `Weekly report error: ${err instanceof Error ? err.message : String(err)}`
      }
    }
  }
}
