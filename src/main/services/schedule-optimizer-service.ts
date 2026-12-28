import { ReelPost, ScheduleConflict } from '../../shared/types'
import { localDate } from '../db/persistence'

export class ScheduleOptimizerService {
  public static readonly DEFAULT_PEAK_SLOTS = ['12:00', '18:00', '21:00']

  /**
   * Align pending schedules independently for each Page using local time slots.
   */
  public static alignToPeakHours(
    queue: ReelPost[],
    peakSlots: string[] = ScheduleOptimizerService.DEFAULT_PEAK_SLOTS,
    startDate: Date = new Date(),
    minGapHours = 2
  ): ReelPost[] {
    if (!queue || queue.length === 0) return []

    const validSlots = (
      peakSlots && peakSlots.length > 0 ? peakSlots : ScheduleOptimizerService.DEFAULT_PEAK_SLOTS
    )
      .map((s) => {
        const [h, m] = s.split(':').map(Number)
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new Error('Use HH:mm peak times')
        return { hours: h, minutes: m }
      })
      .sort((a, b) => a.hours * 60 + a.minutes - (b.hours * 60 + b.minutes))

    // Group pending posts by page to space each page's schedule independently
    const pageGroups: Record<string, ReelPost[]> = Object.create(null)
    for (const post of queue) {
      const key = post.targetPageId || post.targetPageName || 'general'
      if (!pageGroups[key]) pageGroups[key] = []
      pageGroups[key].push(post)
    }

    const updatedMap = new Map<string, ReelPost>()

    for (const pageKey of Object.keys(pageGroups)) {
      const posts = pageGroups[pageKey]
      let currentSlotDate = new Date(startDate.getTime() + 10 * 60 * 1000) // Buffer 10 mins from now

      for (const post of posts) {
        // Skip completed or currently uploading posts
        if (post.status !== 'idle' || post.publishMode !== 'schedule') {
          updatedMap.set(post.id, post)
          continue
        }

        // Find the next available peak slot strictly >= currentSlotDate
        const nextPeakDate = this.findNextPeakSlot(currentSlotDate, validSlots)

        const updatedPost: ReelPost = {
          ...post,
          publishMode: 'schedule',
          scheduledTime: nextPeakDate.toISOString(),
          scheduledDate: localDate(nextPeakDate),
          scheduledTimeSlot: nextPeakDate.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
          }),
          statusMessage: `Scheduled for Peak Hour (${nextPeakDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
        }

        updatedMap.set(post.id, updatedPost)

        // Advance baseline for next post by at least 1 slot (buffer 30 mins past slot)
        currentSlotDate = new Date(nextPeakDate.getTime() + Math.max(minGapHours, 0.5) * 3600000)
      }
    }

    // Preserve original queue ordering
    return queue.map((p) => updatedMap.get(p.id) || p)
  }

  /**
   * Finds next peak time slot >= fromDate
   */
  private static findNextPeakSlot(
    fromDate: Date,
    slots: { hours: number; minutes: number }[]
  ): Date {
    // Check up to 14 days ahead
    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      const checkDate = new Date(fromDate)
      checkDate.setDate(checkDate.getDate() + dayOffset)

      for (const slot of slots) {
        const slotTime = new Date(checkDate)
        slotTime.setHours(slot.hours, slot.minutes, 0, 0)

        if (
          slotTime.getHours() === slot.hours &&
          slotTime.getMinutes() === slot.minutes &&
          slotTime.getTime() >= fromDate.getTime()
        ) {
          return slotTime
        }
      }
    }

    // Fallback: 2 hours from fromDate
    return new Date(fromDate.getTime() + 2 * 3600 * 1000)
  }

  /**
   * Detects scheduling conflicts where 2 or more posts for the SAME page are scheduled
   * within less than minGapHours of each other.
   */
  public static detectScheduleConflicts(
    queue: ReelPost[],
    minGapHours: number = 2
  ): {
    conflicts: ScheduleConflict[]
    conflictMap: Record<string, string>
    hasConflicts: boolean
  } {
    const conflicts: ScheduleConflict[] = []
    const conflictMap: Record<string, string> = {}

    if (!queue || queue.length < 2) {
      return { conflicts, conflictMap, hasConflicts: false }
    }

    const minGapMs = Math.max(minGapHours, 0.5) * 3600 * 1000

    // Filter scheduled pending items
    const scheduledPosts = queue.filter(
      (p) =>
        p.status === 'idle' && p.publishMode === 'schedule' && (p.scheduledTime || p.scheduledDate)
    )

    // Group by page
    const pageGroups: Record<string, ReelPost[]> = Object.create(null)
    for (const post of scheduledPosts) {
      const key = post.targetPageId || post.targetPageName || 'general'
      if (!pageGroups[key]) pageGroups[key] = []
      pageGroups[key].push(post)
    }

    for (const pageKey of Object.keys(pageGroups)) {
      const posts = pageGroups[pageKey]
      if (posts.length < 2) continue

      // Sort chronological
      const sorted = [...posts].sort((a, b) => {
        const timeA = new Date(a.scheduledTime || a.scheduledDate || '').getTime()
        const timeB = new Date(b.scheduledTime || b.scheduledDate || '').getTime()
        return timeA - timeB
      })

      for (let i = 0; i < sorted.length - 1; i++) {
        const current = sorted[i]
        const next = sorted[i + 1]

        const timeCurrent = new Date(current.scheduledTime || current.scheduledDate || '').getTime()
        const timeNext = new Date(next.scheduledTime || next.scheduledDate || '').getTime()

        if (isNaN(timeCurrent) || isNaN(timeNext)) continue

        const gapMs = Math.abs(timeNext - timeCurrent)
        if (gapMs < minGapMs) {
          const gapMinutes = Math.round(gapMs / 60000)
          const conflictInfo: ScheduleConflict = {
            postId: next.id,
            collidingPostId: current.id,
            pageName: next.targetPageName || 'Target Page',
            postTime: new Date(next.scheduledTime || next.scheduledDate || '').toLocaleTimeString(
              [],
              { hour: '2-digit', minute: '2-digit' }
            ),
            collidingTime: new Date(
              current.scheduledTime || current.scheduledDate || ''
            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            gapMinutes
          }
          conflicts.push(conflictInfo)
          conflictMap[next.id] =
            `Conflict: Scheduled within ${gapMinutes}m of previous post on ${conflictInfo.pageName}`
          conflictMap[current.id] =
            `Conflict: Scheduled within ${gapMinutes}m of subsequent post on ${conflictInfo.pageName}`
        }
      }
    }

    return {
      conflicts,
      conflictMap,
      hasConflicts: conflicts.length > 0
    }
  }

  /**
   * Automatically resolves schedule conflicts by enforcing a clean minGapHours (default 2h)
   * between consecutive posts on the same Facebook page.
   */
  public static resolveConflictsWithSmartGaps(
    queue: ReelPost[],
    minGapHours: number = 2
  ): ReelPost[] {
    if (!queue || queue.length === 0) return []

    const minGapMs = Math.max(minGapHours, 0.5) * 3600 * 1000
    const updatedMap = new Map<string, ReelPost>()

    // Group scheduled pending items by page
    const pageGroups: Record<string, ReelPost[]> = Object.create(null)
    for (const post of queue) {
      const key = post.targetPageId || post.targetPageName || 'general'
      if (!pageGroups[key]) pageGroups[key] = []
      pageGroups[key].push(post)
    }

    for (const pageKey of Object.keys(pageGroups)) {
      const posts = pageGroups[pageKey]
      const scheduledPosts = posts.filter(
        (p) => p.status === 'idle' && p.publishMode === 'schedule' && Boolean(p.scheduledTime)
      )

      if (scheduledPosts.length === 0) continue

      // Sort chronological
      scheduledPosts.sort((a, b) => {
        const timeA = new Date(a.scheduledTime || a.scheduledDate || Date.now()).getTime()
        const timeB = new Date(b.scheduledTime || b.scheduledDate || Date.now()).getTime()
        return timeA - timeB
      })

      let lastScheduledTime = 0

      for (let i = 0; i < scheduledPosts.length; i++) {
        const post = scheduledPosts[i]
        let currentTargetTime = new Date(
          post.scheduledTime || post.scheduledDate || Date.now()
        ).getTime()

        // If invalid or in the past, anchor from now + 5 mins
        if (isNaN(currentTargetTime) || currentTargetTime < Date.now()) {
          currentTargetTime = Date.now() + 5 * 60 * 1000
        }

        if (i > 0 && currentTargetTime - lastScheduledTime < minGapMs) {
          currentTargetTime = lastScheduledTime + minGapMs
        }

        lastScheduledTime = currentTargetTime
        if (currentTargetTime === Date.parse(post.scheduledTime!)) continue
        const newDate = new Date(currentTargetTime)

        const updated: ReelPost = {
          ...post,
          publishMode: 'schedule',
          scheduledTime: newDate.toISOString(),
          scheduledDate: localDate(newDate),
          scheduledTimeSlot: newDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          statusMessage: `Smart Gap adjusted (${minGapHours}h interval)`
        }

        updatedMap.set(post.id, updated)
      }
    }

    return queue.map((p) => updatedMap.get(p.id) || p)
  }
}
