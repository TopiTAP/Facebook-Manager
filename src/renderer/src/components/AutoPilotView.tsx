import React, { useState, useEffect, useMemo } from 'react'
import {
  Plus,
  RefreshCw,
  Trash2,
  ExternalLink,
  Clock,
  Layers,
  Sparkles,
  Tag,
  Sliders,
  Check,
  X,
  Search,
  Radio,
  ChevronDown,
  ChevronUp
} from 'lucide-react'
import {
  Account,
  AutoPilotStatus,
  FacebookPage,
  TikTokChannelMonitor,
  TikTokCreatorPreview
} from '../../../shared/types'
import { ConfirmModal } from './ConfirmModal'
import { ModalFrame } from './ModalFrame'

interface AutoPilotViewProps {
  account: Account | undefined
  profiles?: Account[]
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void
  onNavigateToQueue?: () => void
}

export const AutoPilotView: React.FC<AutoPilotViewProps> = ({
  account,
  profiles = [],
  showToast,
  onNavigateToQueue
}) => {
  const [creators, setCreators] = useState<TikTokChannelMonitor[]>([])
  const [status, setStatus] = useState<AutoPilotStatus | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [syncingCreatorId, setSyncingCreatorId] = useState<string | null>(null)
  const [isSyncingAll, setIsSyncingAll] = useState(false)
  const [activeProgress, setActiveProgress] = useState<{
    creatorId: string
    username: string
    status: string
    message: string
  } | null>(null)

  // Fallback to fetch profiles if not provided via props
  const [internalProfiles, setInternalProfiles] = useState<Account[]>([])

  useEffect(() => {
    if (!profiles || profiles.length === 0) {
      if (window.api?.getProfiles) {
        window.api
          .getProfiles()
          .then((p) => {
            if (p && p.length > 0) setInternalProfiles(p)
          })
          .catch(() => {})
      }
    }
  }, [profiles])

  const activeProfilesList = profiles && profiles.length > 0 ? profiles : internalProfiles

  // Flatten all pages across all vault accounts for 1,000+ pages support
  const allAvailablePages = useMemo(() => {
    const list: { page: FacebookPage; profileName: string; profileId: string }[] = []
    const sourceProfiles =
      activeProfilesList.length > 0 ? activeProfilesList : account ? [account] : []
    const seenIds = new Set<string>()

    for (const prof of sourceProfiles) {
      const pgs = prof.pages || []
      for (const pg of pgs) {
        if (!seenIds.has(pg.id)) {
          seenIds.add(pg.id)
          list.push({ page: pg, profileName: prof.name || 'Default Account', profileId: prof.id })
        }
      }
    }
    return list
  }, [activeProfilesList, account])

  // Search & Filter state for 1,000+ pages selector
  const [pageSearchQuery, setPageSearchQuery] = useState('')
  const [selectedProfileFilter, setSelectedProfileFilter] = useState<string>('all')
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all')
  const [isPagePickerOpen, setIsPagePickerOpen] = useState(false)

  // Add Creator Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [creatorInputUrl, setCreatorInputUrl] = useState('')
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)
  const [previewData, setPreviewData] = useState<TikTokCreatorPreview | null>(null)
  const [targetPageId, setTargetPageId] = useState<string>('')
  const [dailyLimit, setDailyLimit] = useState<number>(1)
  const [captionStyle, setCaptionStyle] = useState<'original_clean' | 'spintax'>('original_clean')
  const [spintaxTemplate, setSpintaxTemplate] = useState('{New clip|Latest update}')
  const [customHashtags, setCustomHashtags] = useState('')
  const [publishMode, setPublishMode] = useState<'queue' | 'schedule' | 'now'>('queue')

  const filteredPages = useMemo(() => {
    let result = allAvailablePages

    if (selectedProfileFilter !== 'all') {
      result = result.filter((item) => item.profileId === selectedProfileFilter)
    }

    if (selectedCategoryFilter !== 'all') {
      result = result.filter(
        (item) => (item.page.category || '').toLowerCase() === selectedCategoryFilter.toLowerCase()
      )
    }

    if (pageSearchQuery.trim()) {
      const q = pageSearchQuery.toLowerCase()
      result = result.filter(
        (item) =>
          item.page.name.toLowerCase().includes(q) ||
          item.page.id.toLowerCase().includes(q) ||
          item.profileName.toLowerCase().includes(q) ||
          (item.page.category && item.page.category.toLowerCase().includes(q))
      )
    }

    return result
  }, [allAvailablePages, selectedProfileFilter, selectedCategoryFilter, pageSearchQuery])

  const availableCategories = useMemo(() => {
    const cats = new Set<string>()
    for (const item of allAvailablePages) {
      if (item.page.category) cats.add(item.page.category)
    }
    return Array.from(cats)
  }, [allAvailablePages])

  const currentSelectedPageItem = useMemo(() => {
    return allAvailablePages.find((item) => item.page.id === targetPageId) || null
  }, [allAvailablePages, targetPageId])

  // Confirm Modal State
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)

  // Load creators and status on mount
  const loadData = async (showLoadingSpinner = false) => {
    if (showLoadingSpinner) setIsLoading(true)
    try {
      if (window.api?.getMonitoredCreators) {
        const list = await window.api.getMonitoredCreators()
        setCreators(list || [])
      }
      if (window.api?.getAutoPilotStatus) {
        const st = await window.api.getAutoPilotStatus()
        setStatus(st)
      }
    } catch (e) {
      console.error('[AutoPilotView] Failed loading data:', e)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        if (window.api?.getMonitoredCreators) {
          const list = await window.api.getMonitoredCreators()
          if (active) setCreators(list || [])
        }
        if (window.api?.getAutoPilotStatus) {
          const st = await window.api.getAutoPilotStatus()
          if (active) setStatus(st)
        }
      } catch (e) {
        console.error('[AutoPilotView] Failed loading data:', e)
      } finally {
        if (active) setIsLoading(false)
      }
    }
    init()
    const off = window.api.onDailyStats(init)
    return () => {
      active = false
      off()
    }
  }, [])

  // Listen for real-time progress events from main process
  useEffect(() => {
    if (window.api?.onAutoPilotProgress) {
      let dismiss: ReturnType<typeof setTimeout> | undefined
      const unsub = window.api.onAutoPilotProgress((data) => {
        clearTimeout(dismiss)
        setActiveProgress(data)
        if (['completed', 'skipped', 'failed'].includes(data.status)) {
          loadData()
          dismiss = setTimeout(() => setActiveProgress(null), 4000)
        }
      })
      return () => {
        clearTimeout(dismiss)
        unsub()
      }
    }
    return undefined
  }, [])

  // Handle Lookup Preview
  const handleLookupCreator = async () => {
    if (!creatorInputUrl.trim()) {
      showToast('Please enter a TikTok handle or profile URL', 'error')
      return
    }

    setIsPreviewLoading(true)
    setPreviewData(null)
    showToast('Resolving TikTok profile and latest video...', 'info')

    try {
      if (window.api?.previewTikTokCreator) {
        const res = await window.api.previewTikTokCreator(creatorInputUrl.trim())
        setPreviewData(res)
        if (res.success) {
          showToast(`Found profile for @${res.username}!`, 'success')
        } else {
          showToast(res.error || 'Failed to resolve TikTok profile', 'error')
        }
      }
    } catch (e) {
      showToast(`Lookup error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsPreviewLoading(false)
    }
  }

  // Handle Add Creator to Auto-Pilot
  const handleSaveCreator = async () => {
    if (!previewData || !previewData.success) {
      showToast('Please look up and verify the profile first', 'error')
      return
    }

    const selectedItem = allAvailablePages.find((p) => p.page.id === targetPageId)
    if (!selectedItem) {
      showToast('Choose a Page before saving.', 'error')
      return
    }
    const targetPage = selectedItem?.page
    const parsedTags = customHashtags
      .split(/[,#\s]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0)

    const newCreator: TikTokChannelMonitor = {
      id: `creator_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      url: previewData.url,
      username: previewData.username,
      nickname: previewData.nickname,
      avatarUrl: previewData.avatarUrl,
      isEnabled: true,
      targetPageId: targetPage?.id || '',
      targetPageName: targetPage?.name || 'Primary Page',
      dailyLimit,
      syncedTodayCount: 0,
      publishMode,
      captionStyle,
      spintaxTemplate: captionStyle === 'spintax' ? spintaxTemplate : undefined,
      customHashtags: parsedTags,
      downloadedVideoIds: [],
      totalVideosSynced: 0,
      createdAt: new Date().toISOString()
    }

    try {
      if (window.api?.addMonitoredCreator) {
        await window.api.addMonitoredCreator(newCreator)
        showToast(`Added @${newCreator.username} to Auto-Pilot!`, 'success')
        setIsAddModalOpen(false)
        setCreatorInputUrl('')
        setPreviewData(null)
        await loadData()
      }
    } catch (e) {
      showToast(`Error adding creator: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }

  // Handle Sync One Creator
  const handleSyncCreator = async (creatorId: string) => {
    setSyncingCreatorId(creatorId)
    const creator = creators.find((c) => c.id === creatorId)
    showToast(`Checking latest video for @${creator?.username || 'creator'}...`, 'info')

    try {
      if (window.api?.syncTikTokCreator) {
        const res = await window.api.syncTikTokCreator(creatorId)
        if (res.success) {
          if (res.newVideosCount > 0) {
            showToast(`New reel auto-synced and queued for ${creator?.targetPageName}!`, 'success')
          } else {
            showToast(res.message || 'Already up to date', 'info')
          }
          await loadData()
        } else {
          showToast(res.message || res.error || 'Sync failed', 'error')
        }
      }
    } catch (e) {
      showToast(`Sync error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setSyncingCreatorId(null)
      setActiveProgress(null)
    }
  }

  // Handle Sync All Creators
  const handleSyncAll = async () => {
    setIsSyncingAll(true)
    showToast(
      `Checking ${creators.filter((c) => c.isEnabled).length} active creator channels...`,
      'info'
    )

    try {
      if (window.api?.syncAllTikTokCreators) {
        const results = await window.api.syncAllTikTokCreators()
        const totalNew = results.reduce((sum, r) => sum + (r.newVideosCount || 0), 0)
        const failed = results.filter((r) => !r.success)
        showToast(
          'Queued ' +
            totalNew +
            ' reel(s). ' +
            (failed.length ? failed.length + ' channel(s) failed: ' + failed[0].message : ''),
          failed.length ? 'error' : 'success'
        )
        await loadData()
      }
    } catch (e) {
      showToast(`Auto-Pilot sync error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsSyncingAll(false)
      setActiveProgress(null)
    }
  }

  // Handle Toggle Creator Enable/Disable
  const handleToggleCreator = async (creator: TikTokChannelMonitor) => {
    const updatedStatus = !creator.isEnabled
    try {
      if (window.api?.updateMonitoredCreator) {
        await window.api.updateMonitoredCreator(creator.id, { isEnabled: updatedStatus })
        setCreators((prev) =>
          prev.map((c) => (c.id === creator.id ? { ...c, isEnabled: updatedStatus } : c))
        )
        showToast(`@${creator.username} ${updatedStatus ? 'enabled' : 'paused'}`, 'info')
      }
    } catch (e) {
      showToast(`Failed to update status: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }

  // Handle Delete Creator
  const handleDeleteCreator = async () => {
    if (!deleteTargetId) return
    try {
      if (window.api?.deleteMonitoredCreator) {
        await window.api.deleteMonitoredCreator(deleteTargetId)
        setCreators((prev) => prev.filter((c) => c.id !== deleteTargetId))
        showToast('Creator channel removed from Auto-Pilot', 'info')
      }
    } catch (e) {
      showToast(`Error deleting creator: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setDeleteTargetId(null)
    }
  }

  return (
    <div className="w-full max-w-[1800px] mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl titanium-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-white/[0.06] text-slate-300 border border-white/[0.1] inline-flex items-center gap-1.5">
              <Radio className="w-3 h-3 text-cyan-400" />
              <span>
                {status?.enabled
                  ? `Channel checks every ${status.intervalHours}h`
                  : 'Manual channel checks'}
              </span>
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
              Channels: {creators.length} Monitored
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
              Synced Today: {status?.syncedTodayTotal || 0} Reels
            </span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Creator Channel Watcher</h2>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed mt-1">
            Monitor your own TikTok channels with local yt-dlp. New clips are added to the pipeline.
            Review and authorize each batch before publishing.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleSyncAll}
            disabled={isSyncingAll || !creators.some((c) => c.isEnabled)}
            className="titanium-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            title="Check all monitored creators now for latest uploads"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-cyan-400 ${isSyncingAll ? 'animate-spin' : ''}`}
            />
            <span>{isSyncingAll ? 'Syncing All Channels...' : 'Sync All Channels'}</span>
          </button>

          <button
            onClick={() => {
              setPreviewData(null)
              setCreatorInputUrl('')
              setIsAddModalOpen(true)
            }}
            className="titanium-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add TikTok Channel</span>
          </button>

          {onNavigateToQueue && (
            <button
              onClick={onNavigateToQueue}
              className="titanium-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-slate-300 hover:text-white"
              title="View Automation Pipeline Queue"
            >
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>View Queue</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Sync Progress Banner */}
      {activeProgress && (
        <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-500/30 flex items-center justify-between text-xs animate-in fade-in duration-150">
          <div className="flex items-center space-x-2.5">
            <RefreshCw className="w-4 h-4 text-cyan-400 animate-spin" />
            <div>
              <span className="font-bold text-white">Channel check:</span>{' '}
              <span className="text-slate-300 font-mono">@{activeProgress.username}</span> —{' '}
              <span className="text-cyan-300">{activeProgress.message}</span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/20 text-cyan-300 uppercase">
            {activeProgress.status.replace(/_/g, ' ')}
          </span>
        </div>
      )}

      {/* Creator Channel Cards Grid */}
      {creators.length === 0 && !isLoading ? (
        <div className="p-12 rounded-2xl bg-[#0c0d12]/60 border border-dashed border-white/[0.1] text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mx-auto">
            <Radio className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-white">No Monitored TikTok Channels Yet</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Add a TikTok channel you manage. Check it manually or turn on scheduled checks in System
            Preferences.
          </p>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="titanium-btn-primary px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer mt-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Your First Channel</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {creators.map((creator) => {
            const isSyncing = syncingCreatorId === creator.id || isSyncingAll
            const dailyQuotaUsed = creator.syncedTodayCount || 0
            const dailyQuotaMax = creator.dailyLimit || 1
            const isQuotaReached = dailyQuotaUsed >= dailyQuotaMax

            return (
              <div
                key={creator.id}
                className={`p-5 rounded-2xl border transition-all space-y-4 ${
                  creator.isEnabled
                    ? 'titanium-card border-white/[0.08] hover:border-white/[0.14]'
                    : 'bg-black/30 border-white/[0.04] opacity-75'
                }`}
              >
                {/* Creator Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    {creator.avatarUrl ? (
                      <img
                        src={creator.avatarUrl}
                        alt={creator.username}
                        className="w-11 h-11 rounded-xl object-cover border border-white/[0.1] flex-shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center font-bold font-mono text-sm border border-cyan-500/20 flex-shrink-0">
                        @{creator.username.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-bold text-white truncate text-sm">
                          {creator.nickname || `@${creator.username}`}
                        </h4>
                      </div>
                      <a
                        href={creator.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-mono text-slate-400 hover:text-cyan-300 inline-flex items-center gap-1 truncate"
                      >
                        <span>@{creator.username}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>

                  <button
                    onClick={() => handleToggleCreator(creator)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
                      creator.isEnabled
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {creator.isEnabled ? 'Active' : 'Paused'}
                  </button>
                </div>

                {/* Target Facebook Page Badge */}
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Layers className="w-3 h-3 text-cyan-400" />
                      <span>Target Facebook Page:</span>
                    </span>
                    <strong className="text-white truncate max-w-[150px]">
                      {creator.targetPageName}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-400" />
                      <span>Daily Quota:</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        isQuotaReached ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {dailyQuotaUsed} / {dailyQuotaMax} Reels Today
                    </span>
                  </div>

                  {/* Quota Meter */}
                  <div className="w-full bg-slate-800/80 rounded-full h-1 overflow-hidden">
                    <div
                      className={`h-1 rounded-full transition-all ${
                        isQuotaReached ? 'bg-amber-500' : 'bg-cyan-500'
                      }`}
                      style={{
                        width: `${Math.min(100, (dailyQuotaUsed / dailyQuotaMax) * 100)}%`
                      }}
                    />
                  </div>
                </div>

                {/* Metadata & Quality Tags */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                  <span className="px-2 py-0.5 rounded-md bg-white/[0.04] text-slate-300 border border-white/[0.06] capitalize">
                    {creator.captionStyle.replace('_', ' ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                    Total: {creator.totalVideosSynced || 0} Synced
                  </span>
                </div>

                {/* Last Synced Video Preview */}
                {creator.lastSyncedVideoTitle && (
                  <div className="text-[11px] text-slate-400 border-t border-white/[0.05] pt-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">
                      Last Synced Clip:
                    </span>
                    <p className="font-mono text-slate-300 truncate mt-0.5">
                      &quot;{creator.lastSyncedVideoTitle}&quot;
                    </p>
                  </div>
                )}

                {/* Card Action Buttons */}
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.05]">
                  <button
                    onClick={() => setDeleteTargetId(creator.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="Remove monitored channel"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleSyncCreator(creator.id)}
                    disabled={isSyncing || isQuotaReached || !creator.isEnabled}
                    className="titanium-btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                    title="Check and download latest video upload"
                  >
                    <RefreshCw
                      className={`w-3 h-3 text-cyan-400 ${isSyncing ? 'animate-spin' : ''}`}
                    />
                    <span>{isSyncing ? 'Checking...' : 'Sync Now'}</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add Creator Modal */}
      {isAddModalOpen && (
        <ModalFrame
          label="Add TikTok Creator Channel"
          onCancel={() => setIsAddModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div
            className="w-full max-w-xl titanium-card-elevated border border-white/[0.12] rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.8)] max-h-full overflow-y-auto space-y-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  <Radio className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Add TikTok Creator Channel</h3>
                  <p className="text-[11px] text-slate-400">
                    Enter TikTok profile handle or URL to automatically monitor
                  </p>
                </div>
              </div>
              <button
                aria-label="Close channel setup"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Input & Lookup */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-slate-300">
                TikTok Username or Channel Link
              </label>
              <div className="flex space-x-2">
                <input
                  type="text"
                  aria-label="TikTok Username or Channel Link"
                  data-initial-focus
                  value={creatorInputUrl}
                  onChange={(e) => setCreatorInputUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleLookupCreator()
                  }}
                  placeholder="@mrbeast or https://www.tiktok.com/@creator"
                  className="flex-1 titanium-input rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 font-mono focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleLookupCreator}
                  disabled={isPreviewLoading}
                  className="px-4 py-2.5 titanium-btn-secondary rounded-xl text-xs font-semibold text-slate-200 hover:text-white cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Search className={`w-3.5 h-3.5 ${isPreviewLoading ? 'animate-spin' : ''}`} />
                  <span>{isPreviewLoading ? 'Checking...' : 'Lookup'}</span>
                </button>
              </div>

              {/* Resolved Preview Card */}
              {previewData && previewData.success && (
                <div className="p-3.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30 flex items-start space-x-3 text-xs">
                  {previewData.avatarUrl ? (
                    <img
                      src={previewData.avatarUrl}
                      alt={previewData.username}
                      className="w-12 h-12 rounded-xl object-cover border border-cyan-500/30 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center font-bold font-mono">
                      @{previewData.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-white text-sm truncate">
                        {previewData.nickname}
                      </h4>
                      <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        Verified Channel
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-cyan-300">@{previewData.username}</p>
                    {previewData.latestVideo && (
                      <p className="text-[11px] text-slate-400 truncate pt-1 border-t border-white/[0.05]">
                        <strong>Latest Upload:</strong> &quot;{previewData.latestVideo.title}&quot;
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Target Facebook Page Selector (Engineered for 1,000+ pages) */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Target Facebook Page</span>
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {allAvailablePages.length} {allAvailablePages.length === 1 ? 'Page' : 'Pages'}{' '}
                    Across Accounts
                  </span>
                </div>

                {/* Current Selection Trigger Card */}
                <div
                  onClick={() => setIsPagePickerOpen(!isPagePickerOpen)}
                  className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.1] hover:border-cyan-500/40 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 flex items-center justify-center font-bold text-xs flex-shrink-0 group-hover:scale-105 transition-transform">
                      {currentSelectedPageItem?.page.name?.slice(0, 2).toUpperCase() || 'FB'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-white truncate">
                          {currentSelectedPageItem?.page.name || 'Select a Facebook Page...'}
                        </p>
                        {currentSelectedPageItem?.page.category && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 flex-shrink-0">
                            {currentSelectedPageItem.page.category}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5 font-mono">
                        Account:{' '}
                        <span className="text-slate-300 font-semibold">
                          {currentSelectedPageItem?.profileName || 'Default Account'}
                        </span>
                        {currentSelectedPageItem?.page.id && (
                          <span className="text-slate-500 ml-1.5">
                            · ID: {currentSelectedPageItem.page.id.slice(0, 10)}...
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 flex-shrink-0">
                    <span className="text-[11px] font-medium text-cyan-400 group-hover:underline">
                      {isPagePickerOpen ? 'Done' : 'Change'}
                    </span>
                    <div className="p-1 rounded-md bg-white/[0.05] text-slate-400 group-hover:text-white transition-transform">
                      {isPagePickerOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable Search Drawer for 1,000+ Pages */}
                {isPagePickerOpen && (
                  <div className="p-3 rounded-xl bg-[#0e1018] border border-cyan-500/30 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-150 shadow-xl">
                    {/* Search Input & Account Filter */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={pageSearchQuery}
                          onChange={(e) => setPageSearchQuery(e.target.value)}
                          placeholder="Search pages by name, ID, or account..."
                          className="w-full bg-[#141828] border border-white/[0.1] focus:border-cyan-500 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                          autoFocus
                        />
                        {pageSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setPageSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Profile/Account Dropdown Filter */}
                      {activeProfilesList.length > 1 && (
                        <select
                          value={selectedProfileFilter}
                          onChange={(e) => setSelectedProfileFilter(e.target.value)}
                          className="bg-[#141828] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 max-w-[170px]"
                        >
                          <option value="all">All Accounts ({allAvailablePages.length})</option>
                          {activeProfilesList.map((prof) => (
                            <option key={prof.id} value={prof.id}>
                              {prof.name} ({(prof.pages || []).length})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Category Filter Chips */}
                    {availableCategories.length > 1 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
                        <button
                          type="button"
                          onClick={() => setSelectedCategoryFilter('all')}
                          className={`px-2 py-0.5 rounded-md font-mono text-[10px] transition-colors whitespace-nowrap cursor-pointer ${
                            selectedCategoryFilter === 'all'
                              ? 'bg-cyan-500 text-black font-bold'
                              : 'bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.06]'
                          }`}
                        >
                          All Categories
                        </button>
                        {availableCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategoryFilter(cat)}
                            className={`px-2 py-0.5 rounded-md font-mono text-[10px] transition-colors whitespace-nowrap cursor-pointer ${
                              selectedCategoryFilter === cat
                                ? 'bg-cyan-500 text-black font-bold'
                                : 'bg-white/[0.04] text-slate-400 hover:text-white border border-white/[0.06]'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* High Density Scrollable Pages List */}
                    <div className="max-h-52 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                      {filteredPages.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-500">
                          No pages match &quot;{pageSearchQuery}&quot;. Try clearing filters.
                        </div>
                      ) : (
                        filteredPages.slice(0, 80).map((item) => {
                          const isSelected = item.page.id === targetPageId
                          return (
                            <div
                              key={`${item.profileId}_${item.page.id}`}
                              onClick={() => {
                                setTargetPageId(item.page.id)
                                setIsPagePickerOpen(false)
                              }}
                              className={`p-2 rounded-lg transition-all flex items-center justify-between gap-2 cursor-pointer border ${
                                isSelected
                                  ? 'bg-cyan-500/15 border-cyan-500/40 text-white'
                                  : 'bg-white/[0.02] hover:bg-white/[0.06] border-transparent text-slate-300 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                                <div
                                  className={`w-6 h-6 rounded flex items-center justify-center font-bold text-[10px] flex-shrink-0 ${
                                    isSelected
                                      ? 'bg-cyan-500 text-black'
                                      : 'bg-white/[0.08] text-slate-300'
                                  }`}
                                >
                                  {item.page.name?.slice(0, 1).toUpperCase() || 'P'}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold truncate leading-tight">
                                    {item.page.name}
                                  </p>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[10px] font-mono text-slate-400 truncate">
                                      {item.profileName}
                                    </span>
                                    {item.page.category && (
                                      <span className="text-[9px] px-1 py-0.2 rounded bg-white/[0.05] text-slate-400">
                                        {item.page.category}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {isSelected ? (
                                <Check className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                              ) : (
                                <span className="text-[10px] text-slate-500 hover:text-cyan-400 font-mono">
                                  Select
                                </span>
                              )}
                            </div>
                          )
                        })
                      )}
                    </div>

                    {/* Scalability Notice if > 80 results */}
                    {filteredPages.length > 80 && (
                      <div className="text-[10px] font-mono text-slate-500 text-center pt-1 border-t border-white/[0.05]">
                        Showing top 80 of {filteredPages.length} matching pages. Type above to
                        refine.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Daily Limit & Publishing Mode Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                    <Sliders className="w-3 h-3 text-amber-400" />
                    <span>Daily Max Videos: {dailyLimit}</span>
                  </label>
                  <select
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(parseInt(e.target.value) || 1)}
                    className="w-full bg-[#141828] border border-[#1E2335] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value={1}>1 Reel Per Day (Recommended)</option>
                    <option value={2}>2 Reels Per Day</option>
                    <option value={3}>3 Reels Per Day</option>
                    <option value={5}>5 Reels Per Day</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-400" />
                    <span>Publishing Mode</span>
                  </label>
                  <select
                    value={publishMode}
                    onChange={(e) => setPublishMode(e.target.value as typeof publishMode)}
                    className="w-full bg-[#141828] border border-[#1E2335] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="schedule">Schedule locally in one hour</option>
                    <option value="queue">Save local draft</option>
                    <option value="now">Ready on next authorized start</option>
                  </select>
                </div>
              </div>

              {/* Caption & Hashtag Style */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>Caption Generation Style</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCaptionStyle('original_clean')}
                    className={`p-2 rounded-xl text-center text-xs font-semibold border transition-all cursor-pointer ${
                      captionStyle === 'original_clean'
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-white/[0.02] text-slate-400 border-white/[0.06]'
                    }`}
                  >
                    Clean Original (No Spam)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCaptionStyle('spintax')}
                    className={`p-2 rounded-xl text-center text-xs font-semibold border transition-all cursor-pointer ${
                      captionStyle === 'spintax'
                        ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                        : 'bg-white/[0.02] text-slate-400 border-white/[0.06]'
                    }`}
                  >
                    Spintax Syntax
                  </button>
                </div>
              </div>

              {captionStyle === 'spintax' && (
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400 font-mono">Spintax Template</label>
                  <input
                    type="text"
                    value={spintaxTemplate}
                    onChange={(e) => setSpintaxTemplate(e.target.value)}
                    className="w-full titanium-input rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
                  <Tag className="w-3 h-3 text-amber-400" />
                  <span>Custom Hashtags (comma separated)</span>
                </label>
                <input
                  type="text"
                  value={customHashtags}
                  onChange={(e) => setCustomHashtags(e.target.value)}
                  placeholder="reels, viral, trending, fbpost"
                  className="w-full titanium-input rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="titanium-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCreator}
                disabled={!previewData || !previewData.success}
                className="titanium-btn-primary px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Channel to Auto-Pilot</span>
              </button>
            </div>
          </div>
        </ModalFrame>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deleteTargetId}
        title="Remove TikTok Channel?"
        message="Are you sure you want to stop monitoring this creator channel? Previously synced clips in your queue will not be deleted."
        confirmText="Remove Channel"
        cancelText="Cancel"
        isDanger={true}
        onConfirm={handleDeleteCreator}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  )
}
