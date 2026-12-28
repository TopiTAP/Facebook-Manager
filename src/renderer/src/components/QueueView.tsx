import React, { useState, useEffect, useMemo } from 'react'
import {
  Play,
  Pause,
  Trash2,
  Send,
  AlertTriangle,
  CheckCircle2,
  FileVideo,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Calendar,
  Edit3,
  X,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Square,
  Image as ImageIcon,
  FileText,
  Clock,
  Sparkles,
  Shuffle,
  Layers,
  ChevronDown,
  ChevronUp,
  Eye,
  Moon,
  Sun,
  Zap,
  ShieldCheck
} from 'lucide-react'
import { InstagramIcon } from './InstagramIcon'
import { AppSettings, QueueStatusPayload, ReelPost } from '../../../shared/types'
import { ConfirmModal } from './ConfirmModal'
import { ModalFrame } from './ModalFrame'
import { VideoPreviewModal } from './VideoPreviewModal'
import { moveVisible } from '../../../shared/reorder'
import { isPendingPost } from '../../../shared/reports'
import { scheduleInput } from '../../../shared/schedule-input'

interface QueueViewProps {
  queue: ReelPost[]
  isRunning: boolean
  isPaused?: boolean
  queueStatus?: QueueStatusPayload
  settings?: AppSettings
  onSaveSettings?: (settings: Partial<AppSettings>) => Promise<boolean>
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void
  onStartQueue: () => void
  onPauseQueue?: () => void
  onResumeQueue?: () => void
  onEmergencyStop?: () => void
  onStopQueue: () => void
  onClearQueue: () => void
  onRemoveItem: (id: string) => void
  onPublishNow: (post: ReelPost) => void
  onAddVideosClick: () => void
  onReorderQueue?: (newQueue: ReelPost[]) => void
}

export const QueueView: React.FC<QueueViewProps> = ({
  queue,
  isRunning,
  isPaused = false,
  queueStatus,
  settings,
  onSaveSettings,
  showToast,
  onStartQueue,
  onPauseQueue,
  onResumeQueue,
  onEmergencyStop,
  onStopQueue,
  onClearQueue,
  onRemoveItem,
  onPublishNow,
  onAddVideosClick,
  onReorderQueue
}) => {
  const [requestedFilter, setFilterPage] = useState('all')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)
  const [requestedPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState<number | 'all'>(50)

  // Item inline edit state
  const [editingPost, setEditingPost] = useState<ReelPost | null>(null)
  const [editCaption, setEditCaption] = useState('')
  const [editHashtags, setEditHashtags] = useState('')
  const [editScheduleTime, setEditScheduleTime] = useState('')
  const [editPublishMode, setEditPublishMode] = useState<ReelPost['publishMode']>('schedule')

  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Phase 3: Schedule Intelligence State
  const [conflicts, setConflicts] = useState<{
    conflicts: import('../../../shared/types').ScheduleConflict[]
    conflictMap: Record<string, string>
    hasConflicts: boolean
  }>({
    conflicts: [],
    conflictMap: {},
    hasConflicts: false
  })
  const [dailyStats, setDailyStats] = useState<{
    dailyCounts: Record<string, { date: string; count: number }>
    maxDaily: number
    pageLimits?: Record<string, number>
    profileDailyCounts?: Record<string, { date: string; count: number }>
  }>({
    dailyCounts: {},
    maxDaily: 5,
    pageLimits: {},
    profileDailyCounts: {}
  })
  const [isAligning, setIsAligning] = useState(false)
  const [isResolving, setIsResolving] = useState(false)
  const [isInterleaving, setIsInterleaving] = useState(false)
  const [interleaveToast, setInterleaveToast] = useState<string | null>(null)
  const [showQuotaTracker, setShowQuotaTracker] = useState(true)
  const [previewPost, setPreviewPost] = useState<ReelPost | null>(null)
  const [circuitBreaker, setCircuitBreaker] = useState<{
    isTripped: boolean
    consecutiveFailures: number
    maxAllowed: number
  }>({
    isTripped: false,
    consecutiveFailures: 0,
    maxAllowed: 3
  })

  // 24/7 Autonomous Auto-Pilot State
  const [isAutoPilotArmed, setIsAutoPilotArmed] = useState<boolean>(
    settings?.autoPilot247Enabled ?? false
  )
  const [prevAutoPilotProp, setPrevAutoPilotProp] = useState(settings?.autoPilot247Enabled)
  if (
    settings?.autoPilot247Enabled !== undefined &&
    settings.autoPilot247Enabled !== prevAutoPilotProp
  ) {
    setPrevAutoPilotProp(settings.autoPilot247Enabled)
    setIsAutoPilotArmed(settings.autoPilot247Enabled)
  }
  const [isWakingUp, setIsWakingUp] = useState<boolean>(false)
  const [isReplenishing, setIsReplenishing] = useState<boolean>(false)

  const handleToggleAutoPilot = async () => {
    const nextState = !isAutoPilotArmed
    try {
      if ((await onSaveSettings?.({ autoPilot247Enabled: nextState })) === true)
        setIsAutoPilotArmed(nextState)
    } catch (e) {
      showToast?.(String(e), 'error')
    }
  }

  const handleWakeUpNow = async () => {
    setIsWakingUp(true)
    try {
      if (window.api?.wakeUpQueueNow) {
        const woke = await window.api.wakeUpQueueNow()
        if (woke && showToast) {
          showToast('⚡ Checking scheduled times.', 'success')
        }
      }
    } catch (err) {
      console.error('Failed waking up queue:', err)
    } finally {
      setIsWakingUp(false)
    }
  }

  const handleForceReplenish = async () => {
    setIsReplenishing(true)
    try {
      if (window.api?.replenishQueueNow) {
        const res = await window.api.replenishQueueNow()
        if (res) {
          if (res.replenishedCount > 0) {
            if (showToast) {
              showToast(
                `📦 Replenished ${res.replenishedCount} post(s) across ${res.pagesReplenished} page(s)!`,
                'success'
              )
            }
          } else {
            if (showToast) {
              showToast(
                'No new drafts. Check assigned folders, media formats and Page limits.',
                'info'
              )
            }
          }
        }
      }
    } catch (err) {
      showToast?.(String(err), 'error')
    } finally {
      setIsReplenishing(false)
    }
  }

  const formatRemainingSeconds = (seconds: number): string => {
    if (seconds <= 0) return '00h 00m 00s'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    return `${h.toString().padStart(2, '0')}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`
  }

  useEffect(() => {
    if (window.api?.getCircuitBreakerStatus) {
      window.api
        .getCircuitBreakerStatus()
        .then((status) => {
          if (status) setCircuitBreaker(status)
        })
        .catch(() => null)
    }
    if (window.api?.onCircuitBreakerTripped) {
      const unsub = window.api.onCircuitBreakerTripped((payload) => {
        setCircuitBreaker((prev) => ({
          ...prev,
          isTripped: true,
          consecutiveFailures: payload.consecutiveFailures
        }))
      })
      return unsub
    }
    return undefined
  }, [])

  useEffect(() => {
    const refreshScheduleData = async () => {
      try {
        if (window.api?.detectQueueConflicts) {
          const c = await window.api.detectQueueConflicts()
          setConflicts({
            conflicts: Array.isArray(c?.conflicts) ? c.conflicts : [],
            conflictMap: c?.conflictMap || {},
            hasConflicts: Boolean(c?.hasConflicts)
          })
        }
        if (window.api?.getQueueDailyStats) {
          const s = await window.api.getQueueDailyStats()
          setDailyStats(s || { dailyCounts: {}, maxDaily: 5 })
        }
      } catch (err) {
        console.warn('Queue schedule stats error:', err)
      }
    }
    refreshScheduleData()
    return window.api.onDailyStats(refreshScheduleData)
  }, [queue])

  const handleAlignPeakHours = async () => {
    setIsAligning(true)
    try {
      if (window.api?.alignQueueToPeakHours) {
        const updated = await window.api.alignQueueToPeakHours()
        if (onReorderQueue && updated) {
          onReorderQueue(updated)
        }
        if (window.api?.detectQueueConflicts) {
          const c = await window.api.detectQueueConflicts()
          setConflicts({
            conflicts: Array.isArray(c?.conflicts) ? c.conflicts : [],
            conflictMap: c?.conflictMap || {},
            hasConflicts: Boolean(c?.hasConflicts)
          })
        }
      }
    } catch (e) {
      showToast?.(String(e), 'info')
    } finally {
      setIsAligning(false)
    }
  }

  const handleResolveConflicts = async () => {
    setIsResolving(true)
    try {
      if (window.api?.resolveQueueConflicts) {
        const updated = await window.api.resolveQueueConflicts()
        if (onReorderQueue && updated) {
          onReorderQueue(updated)
        }
        if (window.api?.detectQueueConflicts) {
          const c = await window.api.detectQueueConflicts()
          setConflicts({
            conflicts: Array.isArray(c?.conflicts) ? c.conflicts : [],
            conflictMap: c?.conflictMap || {},
            hasConflicts: Boolean(c?.hasConflicts)
          })
        }
      }
    } catch (e) {
      showToast?.(String(e), 'info')
    } finally {
      setIsResolving(false)
    }
  }

  const handleInterleaveRoundRobin = async () => {
    setIsInterleaving(true)
    try {
      if (window.api?.interleaveQueue) {
        const updated = await window.api.interleaveQueue()
        if (onReorderQueue && updated) {
          onReorderQueue(updated)
        }
        const pending = updated.filter(isPendingPost)
        const distinctPages = new Set(pending.map((p) => p.targetPageId))
        setInterleaveToast(
          `Interleaved ${pending.length} pending posts across ${distinctPages.size} Pages.`
        )
        setTimeout(() => setInterleaveToast(null), 4000)
      }
    } catch (e) {
      showToast?.(String(e), 'error')
    } finally {
      setIsInterleaving(false)
    }
  }

  const fleetPages = useMemo(() => {
    const stats = new Map<
      string,
      { key: string; name: string; publishedToday: number; pendingInQueue: number }
    >()
    for (const row of queue) {
      const key = row.targetPageId || 'unknown'
      const info = stats.get(key) || {
        key,
        name: (row.targetPageName || 'Page') + ' · ' + key,
        publishedToday: dailyStats.dailyCounts[key]?.count || 0,
        pendingInQueue: 0
      }
      if (isPendingPost(row)) info.pendingInQueue++
      stats.set(key, info)
    }
    for (const [key, record] of Object.entries(dailyStats.dailyCounts))
      if (/^\d+$/.test(key) && !stats.has(key))
        stats.set(key, {
          key,
          name: 'Page ' + key,
          publishedToday: record.count,
          pendingInQueue: 0
        })
    return [...stats.values()]
  }, [queue, dailyStats])

  const pendingCount = queue.filter(isPendingPost).length
  const draftCount = queue.filter((p) => p.status === 'idle' && p.publishMode === 'draft').length
  const reviewCount = queue.filter((p) => p.status === 'review').length
  const inProgress = queue.filter(
    (p) => p.status === 'uploading' || p.status === 'editing' || p.status === 'sharing'
  ).length
  const failedCount = queue.filter((p) => p.status === 'failed').length
  const completedCount = queue.filter((p) => p.status === 'completed').length

  const handleClearCompleted = async () => {
    const completedItems = queue.filter((p) => p.status === 'completed')
    if (completedItems.length === 0) return
    try {
      onReorderQueue?.(await window.api.clearCompleted())
    } catch (e) {
      showToast?.(String(e), 'error')
    }
  }

  const handleCopyError = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      showToast?.('Could not copy error.', 'error')
      return
    }
    setCopiedId(id)
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev))
    }, 2000)
  }

  // Filtered queue
  const pagesList = Array.from(
    new Map(queue.map((p) => [p.targetPageId || 'unknown', p.targetPageName || 'Page']))
  )
  const filterPage =
    pagesList.length > 1 && pagesList.some(([id]) => id === requestedFilter)
      ? requestedFilter
      : 'all'
  const filteredQueue =
    filterPage === 'all' ? queue : queue.filter((p) => (p.targetPageId || 'unknown') === filterPage)

  // Move item handler respecting filtered view
  const handleMoveItem = async (id: string, direction: 'up' | 'down') => {
    try {
      const currentIdxInFiltered = filteredQueue.findIndex((p) => p.id === id)
      if (currentIdxInFiltered < 0) return
      const neighborIdxInFiltered =
        direction === 'up' ? currentIdxInFiltered - 1 : currentIdxInFiltered + 1
      if (neighborIdxInFiltered < 0 || neighborIdxInFiltered >= filteredQueue.length) return
      const neighborId = filteredQueue[neighborIdxInFiltered].id

      const newQueue = moveVisible(queue, filteredQueue, id, neighborId)

      if (window.api?.reorderQueue) {
        const updated = await window.api.reorderQueue(newQueue.map((p) => p.id))
        if (onReorderQueue) onReorderQueue(updated)
      }
    } catch (e) {
      showToast?.(String(e), 'error')
    }
  }

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id)
    e.dataTransfer.setData('text/plain', id)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault()
    if (!draggedId || draggedId === targetId) return

    const newQueue = moveVisible(queue, filteredQueue, draggedId, targetId)

    setDraggedId(null)

    try {
      if (window.api?.reorderQueue) {
        const updated = await window.api.reorderQueue(newQueue.map((p) => p.id))
        if (onReorderQueue) onReorderQueue(updated)
      }
    } catch (err) {
      showToast?.(String(err), 'error')
    }
  }

  const handleRetryItem = async (id: string) => {
    try {
      if (window.api?.retryQueueItem) {
        const updated = await window.api.retryQueueItem(id)
        if (updated && onReorderQueue) {
          const newQueue = queue.map((p) => (p.id === id ? updated : p))
          onReorderQueue(newQueue)
        }
      }
    } catch (e) {
      showToast?.(String(e), 'error')
    }
  }

  const [isRetryingAll, setIsRetryingAll] = useState(false)

  const handleRetryAllFailed = async () => {
    if (failedCount === 0 || isRetryingAll) return
    setIsRetryingAll(true)
    try {
      if (window.api?.retryAllFailedQueueItems) {
        const updated = await window.api.retryAllFailedQueueItems()
        if (updated && onReorderQueue) {
          onReorderQueue(updated)
        }
      }
    } catch (e) {
      showToast?.(String(e), 'error')
    } finally {
      setIsRetryingAll(false)
    }
  }

  const handleStartEdit = (post: ReelPost) => {
    setEditingPost(post)
    setEditCaption(post.caption || '')
    setEditHashtags((post.hashtags || []).join(', '))
    setEditScheduleTime(post.scheduledTime || '')
    setCrossPost(post.crossPostToInstagram)
    setEditPublishMode(post.publishMode || 'schedule')
  }

  const [crossPost, setCrossPost] = useState(false)
  const handleSaveEdit = async () => {
    if (!editingPost) return
    const tags = editHashtags
      .split(',')
      .map((h) => h.trim().replace(/^#/, ''))
      .filter(Boolean)
    if (editPublishMode === 'schedule' && !(Date.parse(editScheduleTime) > Date.now())) {
      showToast?.('Choose a future date.', 'error')
      return
    }
    const updates: Partial<ReelPost> = {
      crossPostToInstagram: crossPost,
      caption: editCaption,
      hashtags: tags,
      publishMode: editPublishMode,
      scheduledTime: editPublishMode === 'schedule' ? editScheduleTime : undefined
    }

    try {
      if (window.api?.updateQueueItem) {
        const result = await window.api.updateQueueItem(editingPost.id, updates)
        if (result) Object.assign(updates, result)
      }
      if (onReorderQueue) {
        const updatedQueue = queue.map((p) => (p.id === editingPost.id ? { ...p, ...updates } : p))
        onReorderQueue(updatedQueue)
      }
      setEditingPost(null)
    } catch (e) {
      showToast?.(String(e), 'error')
    }
  }

  const totalPages =
    pageSize === 'all' ? 1 : Math.max(1, Math.ceil(filteredQueue.length / pageSize))
  const currentPage = Math.min(requestedPage, totalPages)
  const [clock, setClock] = useState(Date.now)
  useEffect(() => {
    if (!queueStatus?.nextWakeupTime) return
    const timer = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [queueStatus?.nextWakeupTime])
  const paginatedQueue =
    pageSize === 'all'
      ? filteredQueue
      : filteredQueue.slice(
          (currentPage - 1) * (pageSize as number),
          currentPage * (pageSize as number)
        )

  return (
    <div className="w-full max-w-[1800px] mx-auto p-4 lg:p-6 space-y-6">
      {/* 24/7 Auto-Pilot Resting Card */}
      {queueStatus?.isResting && (
        <div className="bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-slate-900/60 border border-indigo-500/40 rounded-2xl p-5 shadow-2xl animate-in fade-in space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3.5">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 shadow-inner flex-none">
                <Moon className="w-6 h-6 fill-indigo-400/20 animate-pulse text-indigo-300" />
              </div>
              <div>
                <div className="flex items-center space-x-2 flex-wrap">
                  <h4 className="text-base font-bold text-white tracking-wide">
                    Waiting for scheduled posts
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-[10px] font-mono text-indigo-300 font-bold uppercase">
                    Local schedule
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Keep the app running. Quitting or restarting cancels authorization.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2.5">
              <button
                type="button"
                onClick={handleWakeUpNow}
                disabled={isWakingUp}
                className="theme-btn-success px-4 py-2 rounded-xl text-white font-bold text-xs shadow-md cursor-pointer flex items-center space-x-2 disabled:opacity-50"
                title="Recheck scheduled times"
              >
                <Sun className={`w-4 h-4 text-amber-300 ${isWakingUp ? 'animate-spin' : ''}`} />
                <span>{isWakingUp ? 'Waking Up...' : 'Check schedule now'}</span>
              </button>
              <button
                type="button"
                onClick={handleForceReplenish}
                disabled={isReplenishing}
                className="titanium-btn-secondary px-3.5 py-2 rounded-xl text-indigo-200 hover:text-white border-indigo-500/30 font-semibold text-xs shadow-sm cursor-pointer flex items-center space-x-1.5 disabled:opacity-50"
                title="Scan page media folders and pull unused items into the queue"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReplenishing ? 'animate-spin' : ''}`} />
                <span>{isReplenishing ? 'Scanning...' : 'Pull New Media'}</span>
              </button>
            </div>
          </div>

          {/* Resting Countdown Timer Display */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-indigo-500/20">
            <div className="p-3 rounded-xl bg-slate-900/60 border border-indigo-500/20">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 block">
                Next Automated Run
              </span>
              <span className="text-sm font-bold text-white font-mono mt-0.5 block">
                {queueStatus.nextWakeupTime
                  ? new Date(queueStatus.nextWakeupTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })
                  : 'No scheduled time'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-indigo-500/20">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400 block">
                Time Remaining Until Wakeup
              </span>
              <span className="text-sm font-bold text-emerald-400 font-mono mt-0.5 block">
                {formatRemainingSeconds(
                  Math.max(
                    0,
                    Math.ceil((Date.parse(queueStatus.nextWakeupTime || '') - clock) / 1000)
                  )
                )}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/60 border border-indigo-500/20">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Schedule type
              </span>
              <span className="text-sm font-bold text-slate-200 mt-0.5 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Local · keep app running</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Paused Banner Alert */}
      {isPaused && (
        <div className="bg-amber-500/15 border border-amber-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg animate-in fade-in">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 flex-none">
              <Pause className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-200">Queue Automation Paused</h4>
              <p className="text-xs text-slate-300">
                New submissions are paused. An active request can still finish.
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {onResumeQueue && (
              <button
                onClick={onResumeQueue}
                className="theme-btn-success px-3.5 py-1.5 rounded-xl text-white font-bold text-xs shadow-md cursor-pointer flex items-center space-x-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume Queue</span>
              </button>
            )}
            {onEmergencyStop && (
              <button
                onClick={onEmergencyStop}
                className="theme-btn-danger px-3.5 py-1.5 rounded-xl text-white font-semibold text-xs shadow-md cursor-pointer flex items-center space-x-1.5"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Emergency Stop</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Safety Circuit Breaker Alert Banner */}
      {circuitBreaker.isTripped && (
        <div className="bg-rose-500/20 border border-rose-500/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xl animate-in fade-in">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-rose-600/30 border border-rose-500/50 flex items-center justify-center text-rose-300 shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-rose-200">
                Safety Circuit Breaker Tripped ({circuitBreaker.consecutiveFailures} Consecutive
                Upload Failures)
              </h4>
              <p className="text-xs text-slate-300">
                Check the Page authorization and media before retrying.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (window.api?.resetCircuitBreaker) {
                await window.api.resetCircuitBreaker()
                setCircuitBreaker({ isTripped: false, consecutiveFailures: 0, maxAllowed: 3 })
              }
              if (onResumeQueue && isRunning) {
                onResumeQueue()
              }
            }}
            className="theme-btn-danger px-4 py-2 rounded-xl text-white font-bold text-xs shadow-md cursor-pointer flex items-center space-x-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isRunning ? 'Reset Breaker & Resume Queue' : 'Reset Breaker'}</span>
          </button>
        </div>
      )}

      {/* Schedule Conflicts Alert Banner */}
      {conflicts.hasConflicts && (
        <div className="bg-rose-500/15 border border-rose-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg animate-in fade-in">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 flex-none">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-rose-200">
                {conflicts.conflicts.length} Schedule Conflict(s) Detected
              </h4>
              <p className="text-xs text-slate-300">
                Posts for the same Page are closer than the {settings?.minPostGapHours ?? 2}h
                minimum gap.
              </p>
            </div>
          </div>
          <button
            onClick={handleResolveConflicts}
            disabled={isResolving || isRunning}
            className="theme-btn-warning px-4 py-2 rounded-xl text-white font-bold text-xs shadow-md cursor-pointer flex items-center space-x-1.5"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{isResolving ? 'Spacing Posts...' : 'Review schedule changes'}</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Total in Queue</p>
          <h3 className="text-2xl font-bold text-white mt-1">{queue.length}</h3>
          <p className="text-xs text-slate-400">{draftCount} local drafts</p>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Pending publications</p>
          <h3 className="text-2xl font-bold text-blue-400 mt-1">{pendingCount}</h3>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Actively Publishing</p>
          <h3 className="text-2xl font-bold text-amber-400 mt-1">{inProgress}</h3>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400">Failed / Retry</p>
          <h3 className="text-2xl font-bold text-red-400 mt-1">{failedCount}</h3>
          <p className="text-xs text-amber-400">{reviewCount} awaiting review</p>
        </div>
      </div>

      {/* Toast Notification */}
      {interleaveToast && (
        <div className="bg-indigo-500/15 border border-indigo-500/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-indigo-200 shadow-md animate-in fade-in">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 shrink-0">
              <Shuffle className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-semibold">{interleaveToast}</span>
          </div>
          <button
            onClick={() => setInterleaveToast(null)}
            className="text-indigo-300 hover:text-white p-1 rounded-lg hover:bg-indigo-500/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Fleet Daily Quota Live Visualizer */}
      {dailyStats.maxDaily > 0 && fleetPages.length > 0 && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-200 tracking-wide uppercase flex items-center space-x-2">
                  <span>Fleet Daily Quota Tracker</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-400 font-semibold normal-case">
                    Max {dailyStats.maxDaily}/day/page
                  </span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Confirmed posts in this workspace since local midnight. Page limits can override
                  the default.
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowQuotaTracker(!showQuotaTracker)}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center space-x-1.5 py-1 px-2.5 rounded-lg hover:bg-slate-800/60 transition-all cursor-pointer"
            >
              <span>{showQuotaTracker ? 'Hide Meters' : 'Show Meters'}</span>
              {showQuotaTracker ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {showQuotaTracker && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-1">
              {fleetPages.map((page) => {
                const rawLimit = dailyStats.pageLimits?.[page.key]
                const limit = rawLimit !== undefined ? rawLimit : dailyStats.maxDaily
                const isUnlimited = limit === 0
                const isHighLimit = limit >= 15
                const count = page.publishedToday
                const remaining = isUnlimited ? '∞' : Math.max(0, limit - count)
                const percent = isUnlimited ? 0 : Math.min(100, Math.round((count / limit) * 100))
                const isOverQuota = !isUnlimited && count >= limit
                const isNearLimit = !isUnlimited && !isOverQuota && count / limit >= 0.8
                const isQueueOverflow =
                  !isUnlimited && !isOverQuota && count + page.pendingInQueue > limit

                return (
                  <div
                    key={page.key}
                    className={`rounded-xl p-3 border transition-all ${
                      isOverQuota
                        ? 'bg-rose-950/20 border-rose-500/40 shadow-sm'
                        : isNearLimit
                          ? 'bg-amber-950/20 border-amber-500/30'
                          : isHighLimit
                            ? 'bg-indigo-950/20 border-indigo-500/40'
                            : 'bg-slate-800/40 border-slate-700/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center space-x-1.5 truncate">
                        <span className="text-xs font-bold text-white truncate" title={page.name}>
                          {page.name}
                        </span>
                        {isHighLimit && !isUnlimited && (
                          <span className="px-1.5 py-0.2 rounded bg-indigo-500/30 text-indigo-300 font-mono text-[9px] font-bold">
                            15+
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${
                          isOverQuota
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : isNearLimit
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : isHighLimit
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isOverQuota
                          ? 'Limit Reached'
                          : isUnlimited
                            ? 'Unlimited'
                            : `${remaining} left`}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-1.5 rounded-full bg-slate-700/60 overflow-hidden mb-2">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isOverQuota
                            ? 'bg-rose-500'
                            : isNearLimit
                              ? 'bg-amber-500'
                              : isHighLimit
                                ? 'bg-indigo-400'
                                : 'bg-emerald-500'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        <strong className={isOverQuota ? 'text-rose-400' : 'text-slate-200'}>
                          {count}
                        </strong>{' '}
                        / {isUnlimited ? '∞ Unlimited' : `${limit} today`}
                      </span>
                      <span>
                        <span className="text-blue-400 font-semibold">{page.pendingInQueue}</span>{' '}
                        queued
                      </span>
                    </div>

                    {isQueueOverflow && (
                      <p className="mt-1.5 text-[10px] text-amber-400/90 flex items-center space-x-1">
                        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">
                          Queue exceeds today&apos;s remaining capacity
                        </span>
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between bg-slate-900/40 border border-slate-800 rounded-xl p-3.5 gap-3">
        <div className="flex items-center space-x-2.5">
          {isRunning ? (
            <>
              {isPaused ? (
                <button
                  onClick={onResumeQueue || onStartQueue}
                  className="theme-btn-success flex items-center space-x-2 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-md cursor-pointer"
                  title="Resume automated posting pipeline"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Resume Queue</span>
                </button>
              ) : (
                <button
                  onClick={onPauseQueue || onStopQueue}
                  className="theme-btn-warning flex items-center space-x-2 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-md cursor-pointer"
                  title="Pause automated pipeline without losing state"
                >
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause Queue</span>
                </button>
              )}

              <button
                onClick={onEmergencyStop || onStopQueue}
                className="theme-btn-danger flex items-center space-x-2 px-3.5 py-2 rounded-xl text-white text-xs font-semibold shadow-md cursor-pointer"
                title="Stop dispatch and check any interrupted request in Meta"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Emergency Stop</span>
              </button>
            </>
          ) : (
            <button
              onClick={onStartQueue}
              disabled={pendingCount === 0 || circuitBreaker.isTripped}
              className="titanium-btn-primary flex items-center space-x-2 px-4 py-2 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Start Queue Automation</span>
            </button>
          )}

          <button
            onClick={onAddVideosClick}
            className="titanium-btn-secondary px-3.5 py-2 rounded-xl text-slate-200 text-xs font-medium cursor-pointer"
          >
            + Add Content
          </button>

          <button
            onClick={handleInterleaveRoundRobin}
            disabled={
              fleetPages.filter((p) => p.pendingInQueue > 0).length < 2 ||
              isInterleaving ||
              isRunning
            }
            className="titanium-btn-secondary px-3.5 py-2 rounded-xl text-indigo-300 hover:text-white border-indigo-500/30 text-xs font-semibold shadow-sm cursor-pointer flex items-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Alternate pending posts by Page without changing their scheduled times"
          >
            <Shuffle
              className={`w-3.5 h-3.5 text-indigo-400 ${isInterleaving ? 'animate-spin' : ''}`}
            />
            <span>{isInterleaving ? 'Interleaving...' : 'Interleave Pages'}</span>
          </button>

          <button
            onClick={handleAlignPeakHours}
            disabled={
              isRunning ||
              !queue.some((p) => p.status === 'idle' && p.publishMode === 'schedule') ||
              isAligning
            }
            className="titanium-btn-secondary px-3.5 py-2 rounded-xl text-purple-300 hover:text-white border-purple-500/30 text-xs font-semibold shadow-sm cursor-pointer flex items-center space-x-1.5 disabled:opacity-50"
            title="Move scheduled posts to configured time slots"
          >
            <Sparkles
              className={`w-3.5 h-3.5 text-purple-400 ${isAligning ? 'animate-spin' : ''}`}
            />
            <span>{isAligning ? 'Aligning...' : 'Peak Hours'}</span>
          </button>

          {conflicts.hasConflicts && (
            <button
              onClick={handleResolveConflicts}
              disabled={isResolving || isRunning}
              className="theme-btn-danger px-3 py-2 rounded-xl text-white text-xs font-semibold shadow-sm cursor-pointer flex items-center space-x-1.5 animate-pulse"
              title="Use the minimum schedule gap from preferences"
            >
              <Clock className="w-3.5 h-3.5 text-white" />
              <span>Fix Conflicts ({conflicts.conflicts.length})</span>
            </button>
          )}

          {failedCount > 0 && (
            <button
              onClick={handleRetryAllFailed}
              disabled={isRetryingAll || isRunning}
              className="theme-btn-warning px-3 py-2 rounded-xl text-white text-xs font-semibold shadow-sm cursor-pointer flex items-center space-x-1.5"
              title="Reset all failed posts back to idle so they can be re-attempted"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-white ${isRetryingAll ? 'animate-spin' : ''}`}
              />
              <span>Retry Failed ({failedCount})</span>
            </button>
          )}

          {/* 24/7 Auto-Pilot Master Toggle Pill */}
          <div className="flex items-center space-x-2 bg-slate-950/70 border border-indigo-500/30 rounded-xl px-2.5 py-1.5 shadow-sm">
            <button
              type="button"
              onClick={handleToggleAutoPilot}
              className={`flex items-center space-x-1.5 text-xs font-bold transition-all cursor-pointer ${
                isAutoPilotArmed ? 'text-indigo-300' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Add items from configured folders for review at local midnight"
            >
              <Zap
                className={`w-3.5 h-3.5 ${isAutoPilotArmed ? 'text-indigo-400 fill-indigo-400' : 'text-slate-500'}`}
              />
              <span>Daily folder scan</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-mono uppercase tracking-wider font-bold ${
                  isAutoPilotArmed
                    ? 'bg-indigo-500/30 text-indigo-300'
                    : 'bg-slate-800 text-slate-500'
                }`}
              >
                {isAutoPilotArmed ? 'On' : 'Off'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleForceReplenish}
            disabled={isReplenishing}
            className="titanium-btn-secondary px-3 py-2 rounded-xl text-indigo-300 hover:text-white border-indigo-500/30 text-xs font-semibold shadow-sm cursor-pointer flex items-center space-x-1.5 disabled:opacity-50"
            title="Scan active page media folders (videos/images) and replenish unused content up to today's quota"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-indigo-400 ${isReplenishing ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">
              {isReplenishing ? 'Replenishing...' : 'Replenish Media'}
            </span>
          </button>
        </div>

        {/* Filter by Page Pill selector + Daily Quota */}
        <div className="flex items-center space-x-2">
          {dailyStats.maxDaily > 0 && (
            <span
              className="hidden lg:flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-300"
              title="Daily limit for each Page"
            >
              <span className="text-slate-400">Daily Limit:</span>
              <span className="font-semibold text-emerald-400">
                {filterPage !== 'all'
                  ? (dailyStats.dailyCounts[filterPage]?.count || 0) +
                    '/' +
                    (dailyStats.pageLimits?.[filterPage] === 0
                      ? '∞'
                      : (dailyStats.pageLimits?.[filterPage] ?? dailyStats.maxDaily))
                  : `Max ${dailyStats.maxDaily}/page`}
              </span>
            </span>
          )}

          {pagesList.length > 1 && (
            <div className="flex items-center space-x-1.5">
              <span className="text-xs text-slate-400">Filter Page:</span>
              <select
                value={filterPage}
                onChange={(e) => {
                  setFilterPage(e.target.value)
                  setCurrentPage(1)
                }}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
              >
                <option value="all">All Pages ({queue.length})</option>
                {pagesList.map(([pg, name]) => (
                  <option key={pg} value={pg}>
                    {name} · {pg} (
                    {queue.filter((p) => (p.targetPageId || 'unknown') === pg).length})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center space-x-2">
          {completedCount > 0 && (
            <button
              onClick={handleClearCompleted}
              disabled={isRunning}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-emerald-400 hover:text-emerald-300 border-emerald-500/20 text-xs font-medium cursor-pointer"
              title="Remove all completed posts from queue"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Completed ({completedCount})</span>
            </button>
          )}

          <button
            onClick={() => setIsClearConfirmOpen(true)}
            disabled={
              queue.length === 0 || isRunning || queue.some((row) => row.status === 'review')
            }
            title="Stop the queue and check Review items individually before clearing"
            className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-slate-400 hover:text-red-400 disabled:opacity-50 text-xs font-medium cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear Queue</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {queue.length === 0 ? (
          <div className="bg-slate-900/30 border border-slate-800/60 rounded-2xl py-16 text-center">
            <FileVideo className="w-12 h-12 text-slate-700 mx-auto mb-3" />
            <h4 className="text-base font-semibold text-white">Your Queue is Empty</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Open Command Studio to create a draft or scan a Page folder.
            </p>
          </div>
        ) : (
          paginatedQueue.map((post, pageIdx) => {
            const globalIdx =
              pageSize === 'all' ? pageIdx : (currentPage - 1) * (pageSize as number) + pageIdx
            const isActive =
              post.status === 'uploading' || post.status === 'editing' || post.status === 'sharing'
            const isDone = post.status === 'completed'
            const isFailed = post.status === 'failed'

            return (
              <div
                key={post.id}
                draggable={!isActive && !isRunning}
                onDragStart={(e) => handleDragStart(e, post.id)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, post.id)}
                className={`bg-slate-900/50 border ${
                  isActive
                    ? 'border-blue-500/60 shadow-md shadow-blue-500/10'
                    : isFailed
                      ? 'border-red-500/40'
                      : draggedId === post.id
                        ? 'border-indigo-500 bg-indigo-950/20'
                        : 'border-slate-800'
                } rounded-2xl p-4 space-y-3 transition-all cursor-default select-none`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start space-x-3 truncate">
                    {/* Reorder Grip Handle & Shift Buttons */}
                    <div className="flex flex-col items-center justify-center space-y-0.5 pt-1 text-slate-500">
                      <button
                        onClick={() => handleMoveItem(post.id, 'up')}
                        disabled={globalIdx === 0 || isActive || isRunning}
                        className="hover:text-white disabled:opacity-20 cursor-pointer p-0.5"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <GripVertical className="w-3.5 h-3.5 cursor-grab active:cursor-grabbing text-slate-600 hover:text-slate-400" />
                      <button
                        onClick={() => handleMoveItem(post.id, 'down')}
                        disabled={globalIdx === filteredQueue.length - 1 || isActive || isRunning}
                        className="hover:text-white disabled:opacity-20 cursor-pointer p-0.5"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div
                      onClick={() => post.videoPath && setPreviewPost(post)}
                      className={`w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex-none flex items-center justify-center ${
                        post.videoPath
                          ? 'cursor-pointer hover:border-blue-500/60 hover:bg-slate-700/60'
                          : ''
                      } transition-all`}
                      title={post.videoPath ? 'Click to preview video' : undefined}
                    >
                      {post.postType === 'image' ? (
                        <ImageIcon className="w-5 h-5 text-emerald-400" />
                      ) : post.postType === 'text' ? (
                        <FileText className="w-5 h-5 text-amber-400" />
                      ) : (
                        <FileVideo className="w-6 h-6 text-blue-400" />
                      )}
                    </div>

                    <div className="truncate">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-mono font-bold text-slate-500">
                          #{globalIdx + 1}
                        </span>
                        <h4 className="text-sm font-semibold text-white truncate">
                          {post.fileName}
                        </h4>
                        {post.postType !== 'text' && (
                          <span className="text-[11px] text-slate-500">
                            ({(post.fileSize / (1024 * 1024)).toFixed(2)} MB)
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {post.caption || '<No Caption>'}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        {post.targetPageName && (
                          <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-slate-300">
                            <FileText className="w-3 h-3 text-slate-400" />
                            <span>
                              {post.targetPageName} · {post.targetPageId}
                            </span>
                          </span>
                        )}
                        {post.crossPostToInstagram && (
                          <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-slate-300">
                            <InstagramIcon className="w-3 h-3 text-slate-400" />
                            <span>Cross-post</span>
                          </span>
                        )}
                        {post.publishMode && (
                          <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-300">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>
                              {post.publishMode === 'schedule' &&
                              (post.scheduledTime || post.scheduledDate)
                                ? `Scheduled: ${new Date(post.scheduledTime || post.scheduledDate || '').toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                                : post.publishMode.toUpperCase()}
                            </span>
                          </span>
                        )}

                        {post.scheduledTimeSlot && (
                          <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-500/30 text-[11px] font-medium text-purple-300">
                            <Sparkles className="w-3 h-3 text-purple-400" />
                            <span>Peak Slot: {post.scheduledTimeSlot}</span>
                          </span>
                        )}

                        {conflicts?.conflictMap?.[post.id] && (
                          <span
                            className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[11px] font-semibold text-rose-300"
                            title={conflicts.conflictMap[post.id]}
                          >
                            <AlertTriangle className="w-3 h-3 text-rose-400" />
                            <span>Schedule conflict</span>
                          </span>
                        )}

                        {post.retryCount && post.retryCount > 1 && (
                          <span
                            className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[11px] font-semibold text-amber-300 animate-pulse"
                            title={`Retry attempt ${post.retryCount} of ${post.maxRetries || 3}`}
                          >
                            <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
                            <span>
                              Retry {post.retryCount}/{post.maxRetries || 3}
                            </span>
                          </span>
                        )}
                        {post.status === 'review' && (
                          <strong className="text-amber-400">
                            Review · Check Meta before removing{' '}
                            {post.livePostUrl && (
                              <button
                                className="underline"
                                onClick={() =>
                                  void window.api
                                    .openExternalUrl(post.livePostUrl!)
                                    .catch(() =>
                                      showToast?.('Check your browser preference.', 'error')
                                    )
                                }
                              >
                                View receipt
                              </button>
                            )}
                          </strong>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status & Actions */}
                  <div className="flex items-center space-x-4 shrink-0">
                    <div className="text-right hidden sm:block">
                      <div className="flex items-center justify-end space-x-1.5">
                        {isActive && (
                          <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />
                        )}
                        {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                        {isFailed && <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
                        <span
                          className={`text-xs font-semibold ${
                            isActive
                              ? 'text-blue-400'
                              : isDone
                                ? 'text-emerald-400'
                                : isFailed
                                  ? 'text-red-400'
                                  : 'text-slate-400'
                          }`}
                        >
                          {post.statusMessage || post.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {post.publishedAt
                          ? `Published at ${new Date(post.publishedAt).toLocaleTimeString()}`
                          : `Queued: ${new Date(post.createdAt).toLocaleTimeString()}`}
                      </p>
                    </div>

                    <div className="flex items-center space-x-1">
                      {isFailed && (
                        <>
                          <button
                            onClick={() =>
                              handleCopyError(
                                post.id,
                                post.statusMessage || 'Post failed during upload'
                              )
                            }
                            className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-rose-300 hover:text-white border-rose-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer mr-1"
                            title="Copy error reason to clipboard"
                          >
                            {copiedId === post.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="text-emerald-300">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Error</span>
                              </>
                            )}
                          </button>

                          <button
                            onClick={() => handleRetryItem(post.id)}
                            disabled={isRunning}
                            className="theme-btn-warning px-2.5 py-1.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1 cursor-pointer mr-1 shadow-xs"
                            title="Retry this failed item"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                          </button>
                        </>
                      )}

                      {post.videoPath && (
                        <button
                          onClick={() => setPreviewPost(post)}
                          className="titanium-btn-secondary p-2 rounded-xl text-slate-400 hover:text-blue-400 cursor-pointer"
                          title="Preview video and metadata"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={() => handleStartEdit(post)}
                        disabled={isActive || isRunning || post.status === 'review' || isDone}
                        className="titanium-btn-secondary p-2 rounded-xl text-slate-400 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"
                        title="Edit post captions & tags"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => onPublishNow(post)}
                        disabled={
                          isActive ||
                          isRunning ||
                          post.status !== 'idle' ||
                          post.publishMode === 'draft'
                        }
                        className="titanium-btn-primary p-2 rounded-xl text-white disabled:opacity-50 cursor-pointer shadow-xs"
                        title="Authorize this item in its saved mode"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              'Remove this item from the local queue? Check any submission in Meta first.'
                            )
                          )
                            onRemoveItem(post.id)
                        }}
                        disabled={isActive || isRunning}
                        className="titanium-btn-secondary p-2 rounded-xl text-slate-400 hover:text-red-400 disabled:opacity-50 cursor-pointer"
                        title="Remove from queue"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {isActive && (
                  <div className="space-y-1 pt-1">
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-indigo-500 h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(5, post.progress)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Pagination Footer */}
      {filteredQueue.length > 25 && (
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-slate-900/40 border border-slate-800 rounded-xl text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span>
              Showing {paginatedQueue.length} of {filteredQueue.length} items
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(e.target.value === 'all' ? 'all' : Number(e.target.value))
                setCurrentPage(1)
              }}
              className="bg-slate-800 border border-slate-700 text-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
              <option value="all">View All</option>
            </select>
          </div>

          {pageSize !== 'all' && totalPages > 1 && (
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="titanium-btn-secondary p-1.5 rounded-lg text-slate-300 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-white font-medium px-2">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className="titanium-btn-secondary p-1.5 rounded-lg text-slate-300 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Inline Post Editor Modal */}
      {editingPost && (
        <ModalFrame
          label="Edit queue item"
          onCancel={() => setEditingPost(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-[#0f1422] border border-gray-800 rounded-2xl shadow-2xl max-h-full overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-400" />
                <span>Edit Queue Item: {editingPost.fileName}</span>
              </h3>
              <button
                aria-label="Close post editor"
                onClick={() => setEditingPost(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  Caption / Description
                </label>
                <textarea
                  data-initial-focus
                  aria-label="Caption / Description"
                  rows={3}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  Hashtags (Comma Separated)
                </label>
                <input
                  type="text"
                  aria-label="Hashtags"
                  value={editHashtags}
                  onChange={(e) => setEditHashtags(e.target.value)}
                  placeholder="viral, reels, trending"
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              {crossPost && (
                <label className="flex gap-2">
                  <input type="checkbox" checked={crossPost} onChange={() => setCrossPost(false)} />
                  Clear the unsupported Instagram option before publishing
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Publish Mode</label>
                  <select
                    aria-label="Publish Mode"
                    value={editPublishMode}
                    onChange={(e) => setEditPublishMode(e.target.value as typeof editPublishMode)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="now">Publish on authorized start</option>
                    <option value="schedule">Schedule for Later</option>
                    <option value="draft">Save as Draft</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-300 font-semibold block mb-1">Schedule Time</label>
                  <input
                    type="datetime-local"
                    aria-label="Schedule Time"
                    step="any"
                    value={scheduleInput(editScheduleTime)}
                    onChange={(e) => setEditScheduleTime(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="titanium-btn-secondary px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="titanium-btn-primary px-4 py-1.5 text-xs font-semibold text-white rounded-xl cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </ModalFrame>
      )}

      <ConfirmModal
        isOpen={isClearConfirmOpen}
        title="Clear Automation Queue?"
        message={`Remove all ${queue.length} items across all Pages, including ${draftCount} local drafts and ${failedCount} failed posts? History and original media remain. This cannot be undone.`}
        confirmText="Clear All Items"
        cancelText="Keep Queue"
        isDanger={true}
        onConfirm={() => {
          setIsClearConfirmOpen(false)
          onClearQueue()
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <VideoPreviewModal
        isOpen={!!previewPost}
        onClose={() => setPreviewPost(null)}
        post={previewPost}
        onPublishNow={isRunning ? undefined : onPublishNow}
        onEditPost={isRunning ? undefined : handleStartEdit}
      />
    </div>
  )
}
