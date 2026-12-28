import React, { useState, useEffect, useMemo } from 'react'
import {
  Layers,
  Wand2,
  Copy,
  ExternalLink,
  Check,
  CheckCircle2,
  AlertCircle,
  Users,
  Search,
  Filter,
  Trash2,
  ShieldCheck,
  Tag,
  Zap,
  Download,
  CheckSquare,
  Square,
  TrendingUp,
  TrendingDown
} from 'lucide-react'
import { FacebookProfile, PageCategory } from '../../../shared/types'
import { ConfirmModal } from './ConfirmModal'
import { ModalFrame } from './ModalFrame'
import { reportCsv } from '../../../shared/reports'

interface PagesDirectoryViewProps {
  onProfileChanged: () => void
  onNavigateToCreator: () => void
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void
}

export const PagesDirectoryView: React.FC<PagesDirectoryViewProps> = ({
  onProfileChanged,
  onNavigateToCreator,
  showToast
}) => {
  // Data state
  const [profiles, setProfiles] = useState<FacebookProfile[]>([])
  const [copiedUrlPageId, setCopiedUrlPageId] = useState<string | null>(null)
  const [copiedIdPageId, setCopiedIdPageId] = useState<string | null>(null)

  // Directory Filtering & Search
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [selectedProfileFilter, setSelectedProfileFilter] = useState<string>('ALL')
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL')

  // Rescue Switch & Auto-Sync State

  // Bulk Multi-Select & Actions State
  const [checkedKeys, setSelectedPageKeys] = useState<Set<string>>(new Set())
  const [isBulkProcessing, setIsBulkProcessing] = useState<boolean>(false)
  const [showBulkCategoryModal, setShowBulkCategoryModal] = useState<boolean>(false)
  const [bulkTargetCategory, setBulkTargetCategory] = useState<PageCategory>('Reels')
  const [showBulkLimitModal, setShowBulkLimitModal] = useState<boolean>(false)
  const [bulkTargetLimit, setBulkTargetLimit] = useState<number>(15)

  // Daily Quota Tracking State
  const [dailyStats, setDailyStats] = useState<{
    dailyCounts: Record<string, { date: string; count: number }>
    maxDaily: number
    pageLimits: Record<string, number>
    profileDailyCounts: Record<string, { date: string; count: number }>
  }>({
    dailyCounts: {},
    maxDaily: 5,
    pageLimits: {},
    profileDailyCounts: {}
  })

  // Delete Confirm State
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean
    title: string
    message: string
    onConfirm: () => void
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  })

  // Load profiles from main store
  const loadProfiles = async () => {
    try {
      if (window.api?.getProfiles) {
        const profs = await window.api.getProfiles()
        setProfiles(profs || [])
      }
    } catch (e) {
      console.error('[PagesDirectoryView] Failed loading profiles:', e)
    }
  }

  const loadDailyStats = async () => {
    try {
      if (window.api?.getQueueDailyStats) {
        const stats = await window.api.getQueueDailyStats()
        setDailyStats({
          dailyCounts: stats.dailyCounts || {},
          maxDaily: stats.maxDaily || 5,
          pageLimits: stats.pageLimits || {},
          profileDailyCounts: stats.profileDailyCounts || {}
        })
      }
    } catch (e) {
      console.warn('[PagesDirectoryView] Failed loading daily stats:', e)
    }
  }

  const handleSetPageDailyLimit = async (profileId: string, pageId: string, limit: number) => {
    try {
      if (window.api?.setPageDailyLimit) {
        await window.api.setPageDailyLimit(profileId, pageId, limit)
        showToast(
          `Daily post limit set to ${limit === 0 ? 'Unlimited' : `${limit} posts/day`}`,
          'success'
        )
        await loadProfiles()
        await loadDailyStats()
        onProfileChanged()
      }
    } catch (e) {
      showToast(`Failed to update daily limit: ${String(e)}`, 'error')
    }
  }

  const handleBulkSetDailyLimit = async (limit: number) => {
    if (selectedPageKeys.size === 0) return
    setIsBulkProcessing(true)
    try {
      const updates = selection.map((page) => ({ ...page, limit }))
      await window.api.bulkSetPageDailyLimit(updates)
      showToast(
        `Daily limit set to ${limit === 0 ? 'Unlimited' : `${limit} posts/day`} across ${updates.length} page(s)!`,
        'success'
      )
      setShowBulkLimitModal(false)
      setSelectedPageKeys(new Set())
      await loadProfiles()
      await loadDailyStats()
      onProfileChanged()
    } catch (e) {
      showToast(`Bulk update failed: ${String(e)}`, 'error')
    } finally {
      setIsBulkProcessing(false)
    }
  }

  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        if (window.api?.getProfiles) {
          const profs = await window.api.getProfiles()
          if (active) setProfiles(profs || [])
        }
        if (window.api?.getQueueDailyStats) {
          const stats = await window.api.getQueueDailyStats()
          if (active && stats) {
            setDailyStats({
              dailyCounts: stats.dailyCounts || {},
              maxDaily: stats.maxDaily || 5,
              pageLimits: stats.pageLimits || {},
              profileDailyCounts: stats.profileDailyCounts || {}
            })
          }
        }
      } catch (err) {
        console.error('Error loading pages directory data:', err)
      }
    }
    init()
    const unsubscribe = window.api.onDailyStats(init)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  // Flattened pages across all profiles
  const allFlattenedPages = useMemo(() => {
    return profiles.flatMap((prof) =>
      (prof.pages || []).map((pg, idx) => ({
        ...pg,
        profileId: prof.id,
        profileName: prof.name,
        profileHealth: prof.sessionHealth,
        indexInAccount: idx + 1
      }))
    )
  }, [profiles])

  // Filtered pages for directory view
  const filteredPages = useMemo(() => {
    return allFlattenedPages.filter((pg) => {
      if (selectedProfileFilter !== 'ALL' && pg.profileId !== selectedProfileFilter) {
        return false
      }
      if (selectedCategoryFilter !== 'ALL' && pg.category !== selectedCategoryFilter) {
        return false
      }
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim()
        const matchName = pg.name.toLowerCase().includes(q)
        const matchProfile = pg.profileName.toLowerCase().includes(q)
        const matchId = (pg.pageId || pg.id || '').toLowerCase().includes(q)
        const matchCategory = (pg.category || '').toLowerCase().includes(q)
        if (!matchName && !matchProfile && !matchId && !matchCategory) return false
      }
      return true
    })
  }, [allFlattenedPages, selectedProfileFilter, selectedCategoryFilter, searchQuery])
  const selection = filteredPages
    .filter((p) => checkedKeys.has(`${p.profileId}:::${p.id}`))
    .map((p) => ({ profileId: p.profileId, pageId: p.id }))
  const selectedPageKeys = new Set(selection.map((p) => `${p.profileId}:::${p.pageId}`))

  // Group filtered pages by account profile
  const groupedByProfile = useMemo(() => {
    const map = new Map<string, { profile: FacebookProfile; pages: typeof filteredPages }>()
    for (const pg of filteredPages) {
      if (!map.has(pg.profileId)) {
        const prof = profiles.find((p) => p.id === pg.profileId)!
        map.set(pg.profileId, { profile: prof, pages: [] })
      }
      map.get(pg.profileId)!.pages.push(pg)
    }
    return Array.from(map.values())
  }, [filteredPages, profiles])

  // Total metrics
  const totalPagesCount = allFlattenedPages.length
  const totalActivePages = allFlattenedPages.filter((p) => p.isEnabled !== false).length
  const totalFollowersCount = allFlattenedPages.reduce((acc, p) => acc + (p.followersCount || 0), 0)

  // 1-Click Copy Direct Facebook URL
  const handleCopyDirectUrl = async (pageIdKey: string, url: string, pageName: string) => {
    if (!url) {
      showToast('No URL available to copy', 'error')
      return
    }
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url)
      }
      setCopiedUrlPageId(pageIdKey)
      showToast(`Copied direct URL for "${pageName}" to clipboard!`, 'success')
      setTimeout(() => setCopiedUrlPageId(null), 2500)
    } catch {
      showToast('Failed to copy to clipboard', 'error')
    }
  }

  // 1-Click Copy Numeric Page ID
  const handleCopyPageId = async (pageIdKey: string, numericId: string) => {
    if (!numericId) return
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(numericId)
      }
      setCopiedIdPageId(pageIdKey)
      showToast(`Copied Page ID: ${numericId}`, 'info')
      setTimeout(() => setCopiedIdPageId(null), 2000)
    } catch {}
  }

  // 1-Click Open in Browser
  const handleOpenInBrowser = async (url: string) => {
    if (!url) return
    try {
      if (window.api?.openExternalUrl) {
        await window.api.openExternalUrl(url)
      } else {
        window.open(url, '_blank')
      }
    } catch {
      showToast('Could not open URL in browser', 'error')
    }
  }

  // Toggle Page Enable/Disable
  const handleTogglePageEnabled = async (
    profileId: string,
    pageId: string,
    currentEnabled?: boolean
  ) => {
    try {
      if (window.api?.updatePage) {
        await window.api.updatePage(profileId, pageId, { isEnabled: !currentEnabled })
        await loadProfiles()
        onProfileChanged()
      }
    } catch (e) {
      showToast(`Failed to toggle status: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }

  // Delete Page
  const handleDeletePage = (profileId: string, pageId: string, pageName: string) => {
    setDeleteConfirm({
      isOpen: true,
      title: `Remove "${pageName}"?`,
      message: `Are you sure you want to remove this page from the manager? The actual Facebook page on Meta will remain safe.`,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))
        try {
          if (window.api?.deletePage) {
            if (!(await window.api.deletePage(profileId, pageId)))
              throw new Error('Page no longer exists.')
            setSelectedPageKeys(new Set())
            showToast(`Page "${pageName}" removed`, 'info')
            await loadProfiles()
            onProfileChanged()
          }
        } catch (e) {
          showToast(`Error removing page: ${e instanceof Error ? e.message : String(e)}`, 'error')
        }
      }
    })
  }

  // Multi-Select & Export Handlers
  const handleToggleSelectPage = (key: string) => {
    setSelectedPageKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleSelectAllFiltered = () => {
    if (selectedPageKeys.size === filteredPages.length && filteredPages.length > 0) {
      setSelectedPageKeys(new Set())
    } else {
      const allKeys = filteredPages.map((p) => `${p.profileId}:::${p.id}`)
      setSelectedPageKeys(new Set(allKeys))
    }
  }

  const handleBulkSetEnabled = async (enabled: boolean) => {
    if (selectedPageKeys.size === 0) return
    setIsBulkProcessing(true)
    try {
      const updatedCount = await window.api.applyPageSelection(
        selection,
        enabled ? 'enable' : 'disable'
      )
      showToast(`Updated ${updatedCount} page(s) to ${enabled ? 'Active' : 'Paused'}`, 'success')
      setSelectedPageKeys(new Set())
      await loadProfiles()
      onProfileChanged()
    } catch (e) {
      showToast(`Bulk status error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsBulkProcessing(false)
    }
  }

  const handleBulkApplyCategory = async () => {
    if (selectedPageKeys.size === 0) return
    setIsBulkProcessing(true)
    try {
      const count = await window.api.applyPageSelection(selection, { category: bulkTargetCategory })
      showToast(`Applied category "${bulkTargetCategory}" to ${count} page(s)!`, 'success')
      setShowBulkCategoryModal(false)
      setSelectedPageKeys(new Set())
      await loadProfiles()
      onProfileChanged()
    } catch (e) {
      showToast(`Bulk category error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsBulkProcessing(false)
    }
  }

  const handleBulkDelete = () => {
    if (selectedPageKeys.size === 0) return
    setDeleteConfirm({
      isOpen: true,
      title: `Delete ${selectedPageKeys.size} Selected Pages?`,
      message: `Are you sure you want to remove these ${selectedPageKeys.size} pages from the manager? The actual pages on Facebook remain completely safe.`,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))
        setIsBulkProcessing(true)
        try {
          const count = await window.api.applyPageSelection(selection, 'delete')
          showToast(`Removed ${count} pages from the manager.`, 'info')
          setSelectedPageKeys(new Set())
          await loadProfiles()
          onProfileChanged()
        } catch (e) {
          showToast(`Bulk delete error: ${e instanceof Error ? e.message : String(e)}`, 'error')
        } finally {
          setIsBulkProcessing(false)
        }
      }
    })
  }

  const handleExportPagesCsv = (pagesToExport?: typeof allFlattenedPages) => {
    const list =
      pagesToExport ||
      (selectedPageKeys.size > 0
        ? allFlattenedPages.filter((p) => selectedPageKeys.has(`${p.profileId}:::${p.id}`))
        : allFlattenedPages)

    if (list.length === 0) {
      showToast('No pages available to export', 'error')
      return
    }

    const headers = [
      'Account Name',
      'Profile ID',
      'Page #',
      'Page Name',
      'Page ID',
      'Category',
      'Followers',
      'Follower Growth',
      'Direct URL',
      'Status'
    ]
    const rows = list.map((p) => [
      p.profileName,
      p.profileId,
      p.indexInAccount,
      p.name,
      p.pageId,
      p.category || 'Reels',
      p.followersCount || 0,
      p.followerGrowth || 0,
      p.directUrl,
      p.isEnabled !== false ? 'Active' : 'Paused'
    ])

    const encodedUri = URL.createObjectURL(
      new Blob([reportCsv(headers, rows)], { type: 'text/csv;charset=utf-8' })
    )
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `facebook_pages_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(encodedUri)
    showToast(`CSV download requested for ${list.length} Page(s).`, 'info')
  }

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Banner & Fast Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[var(--card-bg,#121624)] border border-[var(--border-color,rgba(255,255,255,0.08))] shadow-lg">
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-bold text-white tracking-wide">
                Facebook Pages Directory
              </h2>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/30">
                Pages Directory
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Manage local Page links, daily limits and folders permissions
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2.5">
          <button
            type="button"
            onClick={onNavigateToCreator}
            className="theme-btn-primary flex items-center space-x-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-md cursor-pointer transition hover:scale-[1.02]"
            title="Register an authorized Page"
          >
            <Wand2 className="w-3.5 h-3.5 text-emerald-300" />
            <span>Add Facebook Page</span>
          </button>
        </div>
      </div>

      {/* Top 4 Quick Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="titanium-card p-3.5 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center font-bold text-xs">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] text-slate-400 font-medium">Total Facebook Pages</p>
            <p className="text-base font-bold text-white font-mono">{totalPagesCount}</p>
          </div>
        </div>

        <div className="titanium-card p-3.5 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-bold text-xs">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] text-slate-400 font-medium">Active for Publishing</p>
            <p className="text-base font-bold text-white font-mono">{totalActivePages}</p>
          </div>
        </div>

        <div className="titanium-card p-3.5 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center font-bold text-xs">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] text-slate-400 font-medium">Total Followers</p>
            <p className="text-base font-bold text-white font-mono">
              {totalFollowersCount.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="titanium-card p-3.5 rounded-2xl flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center font-bold text-xs">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[11px] text-slate-400 font-medium">Connected Facebook IDs</p>
            <p className="text-base font-bold text-white font-mono">{profiles.length}</p>
          </div>
        </div>
      </div>

      {/* Quick Search & Filter Chips Bar */}
      <div className="titanium-card rounded-2xl p-4 space-y-3 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[260px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSelectedPageKeys(new Set())
                setSearchQuery(e.target.value)
              }}
              placeholder="Search by page name, numeric ID, or account..."
              className="w-full pl-9 pr-3 py-1.5 bg-black/40 border border-white/[0.08] rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleSelectAllFiltered}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-2 rounded-xl text-slate-300 hover:text-white border border-white/[0.08] text-xs font-semibold cursor-pointer"
              title={
                selectedPageKeys.size === filteredPages.length
                  ? 'Deselect all pages'
                  : 'Select all filtered pages for bulk actions'
              }
            >
              {selectedPageKeys.size === filteredPages.length && filteredPages.length > 0 ? (
                <CheckSquare className="w-3.5 h-3.5 text-blue-400" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>
                {selectedPageKeys.size > 0 ? `Selected (${selectedPageKeys.size})` : 'Select All'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleExportPagesCsv(allFlattenedPages)}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-2 rounded-xl text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/10 text-xs font-semibold shadow-sm cursor-pointer"
              title="Export all pages to a clean CSV spreadsheet"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Account Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.04]">
          <span className="text-[11px] text-slate-400 font-medium mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3 text-slate-500" />
            <span>Account:</span>
          </span>

          <button
            onClick={() => {
              setSelectedPageKeys(new Set())
              setSelectedProfileFilter('ALL')
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              selectedProfileFilter === 'ALL'
                ? 'bg-blue-600 text-white shadow-sm font-semibold'
                : 'bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            All Accounts ({allFlattenedPages.length})
          </button>

          {profiles.map((prof) => {
            const count = (prof.pages || []).length
            const isSelected = selectedProfileFilter === prof.id
            return (
              <button
                key={prof.id}
                onClick={() => {
                  setSelectedPageKeys(new Set())
                  setSelectedProfileFilter(isSelected ? 'ALL' : prof.id)
                }}
                className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-sm font-semibold'
                    : 'bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <span>{prof.name}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px] font-mono">
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.04]">
          <span className="text-[11px] text-slate-400 font-medium mr-1 flex items-center gap-1">
            <Tag className="w-3 h-3 text-purple-400" />
            <span>Category:</span>
          </span>

          {(['ALL', 'Reels', 'Videos', 'Images'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedPageKeys(new Set())
                setSelectedCategoryFilter(cat)
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                selectedCategoryFilter === cat
                  ? 'bg-purple-600 text-white shadow-sm font-semibold'
                  : 'bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {cat === 'ALL' ? 'All Categories' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Action Bar (when pages selected) */}
      {selectedPageKeys.size > 0 && (
        <div className="sticky top-2 z-30 p-3 rounded-2xl bg-blue-950/90 border border-blue-500/40 backdrop-blur-xl shadow-xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-1 rounded-xl bg-blue-500/30 font-mono text-xs font-bold text-blue-200">
              {selectedPageKeys.size} Selected
            </span>
            <span className="text-xs text-blue-100 font-medium">Batch Operations:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkSetEnabled(true)}
              disabled={isBulkProcessing}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Enable all selected pages for automated posting"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Activate All</span>
            </button>

            <button
              type="button"
              onClick={() => handleBulkSetEnabled(false)}
              disabled={isBulkProcessing}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-amber-300 hover:text-amber-200 border border-amber-500/30 hover:bg-amber-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Pause all selected pages"
            >
              <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
              <span>Pause All</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBulkCategoryModal(true)}
              disabled={isBulkProcessing}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-purple-300 hover:text-purple-200 border border-purple-500/30 hover:bg-purple-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Change category for all selected pages"
            >
              <Tag className="w-3.5 h-3.5 text-purple-400" />
              <span>Set Category</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBulkLimitModal(true)}
              disabled={isBulkProcessing}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-amber-300 hover:text-amber-200 border border-amber-500/30 hover:bg-amber-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Configure daily post limits across all selected pages"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Set Daily Limit</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportPagesCsv()}
              disabled={isBulkProcessing}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-sky-300 hover:text-sky-200 border border-sky-500/30 hover:bg-sky-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Export selected pages to CSV"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Export ({selectedPageKeys.size})</span>
            </button>

            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={isBulkProcessing}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-rose-400 hover:text-rose-300 border border-rose-500/30 hover:bg-rose-500/10 text-xs font-semibold cursor-pointer disabled:opacity-50"
              title="Delete selected pages"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Delete</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPageKeys(new Set())}
              className="text-slate-400 hover:text-white text-xs px-2.5 py-1.5 rounded-lg hover:bg-white/[0.05] cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Grouped Pages by Facebook Profile ID */}
      {groupedByProfile.length === 0 ? (
        <div className="titanium-card rounded-2xl p-12 text-center space-y-3">
          <Layers className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-white">No pages match your filter</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            No Facebook pages were found with current search or account criteria.
          </p>
          <button
            onClick={() => {
              setSearchQuery('')
              setSelectedProfileFilter('ALL')
            }}
            className="titanium-btn-secondary px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        groupedByProfile.map(({ profile, pages }) => {
          return (
            <div
              key={profile.id}
              className="titanium-card rounded-2xl overflow-hidden shadow-md space-y-0"
            >
              {/* Account Group Header Banner */}
              <div className="p-4 bg-[var(--card-inner-bg,#0c0e17)] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/30 text-blue-400 flex items-center justify-center font-bold text-xs font-mono">
                    {profile.name ? profile.name.substring(0, 2).toUpperCase() : 'FB'}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <p className="text-sm font-bold text-white">{profile.name}</p>
                      <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 font-mono text-[10px] font-semibold">
                        {pages.length} Pages
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                          profile.sessionHealth === 'active'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        Local profile
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      Account ID: <span className="text-slate-300">{profile.id}</span>
                    </p>
                  </div>
                </div>

                {/* Right: Rescue Switch Button & Auto-Detect for this Account */}
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    className="theme-btn-secondary p-2 rounded-xl text-xs"
                    onClick={() =>
                      void window.api
                        .openExternalUrl('https://business.facebook.com/')
                        .catch((e) => showToast(String(e), 'error'))
                    }
                  >
                    Open Business Suite
                  </button>
                </div>
              </div>

              {/* Pages Rows List */}
              <div className="divide-y divide-white/[0.04]">
                {pages.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 italic">
                    No pages found under this profile
                  </div>
                ) : (
                  pages.map((pg) => {
                    const pageKey = `${profile.id}:::${pg.id}`
                    const isPageSelected = selectedPageKeys.has(pageKey)
                    const isCopiedUrl = copiedUrlPageId === pg.id
                    const isCopiedId = copiedIdPageId === pg.id
                    const rawId = pg.pageId || pg.id

                    // Current page limit and today's posted count
                    const limitVal =
                      dailyStats.pageLimits[rawId] ?? pg.dailyPostLimit ?? dailyStats.maxDaily
                    const countToday = dailyStats.dailyCounts[rawId]?.count || 0

                    return (
                      <div
                        key={pg.id}
                        className={`p-3.5 transition-colors flex flex-wrap items-center justify-between gap-3 ${
                          isPageSelected
                            ? 'bg-blue-500/10 border-l-2 border-blue-500'
                            : 'hover:bg-white/[0.02]'
                        }`}
                      >
                        {/* Left: Checkbox, # Index, Name, Category */}
                        <div className="flex items-center space-x-3 min-w-[240px] flex-1">
                          <button
                            type="button"
                            onClick={() => handleToggleSelectPage(pageKey)}
                            className="cursor-pointer text-slate-500 hover:text-white shrink-0 p-0.5"
                            title={
                              isPageSelected ? 'Deselect page' : 'Select page for bulk actions'
                            }
                          >
                            {isPageSelected ? (
                              <CheckSquare className="w-4 h-4 text-blue-400" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-500" />
                            )}
                          </button>

                          <span className="w-6 text-center font-mono font-bold text-xs text-slate-500">
                            #{pg.indexInAccount}
                          </span>

                          <div className="truncate">
                            <div className="flex items-center space-x-2">
                              <p className="font-bold text-white text-xs truncate">{pg.name}</p>
                              {pg.category && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-300 font-mono text-[9px] font-semibold">
                                  {pg.category}
                                </span>
                              )}
                              {pg.isEnabled !== false ? (
                                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 font-mono text-[9px] font-semibold">
                                  Active
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.2 rounded-full bg-slate-500/20 text-slate-400 font-mono text-[9px]">
                                  Paused
                                </span>
                              )}
                            </div>

                            <div className="flex items-center space-x-2 text-[10px] text-slate-400 mt-0.5 font-mono">
                              <span className="flex items-center gap-1 text-slate-400">
                                <span>ID:</span>
                                <strong className="text-slate-300">{rawId || 'Auto'}</strong>
                                {rawId && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPageId(pg.id, rawId)}
                                    className="text-slate-500 hover:text-white cursor-pointer ml-0.5"
                                    title="Copy Numeric ID"
                                  >
                                    {isCopiedId ? (
                                      <Check className="w-2.5 h-2.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                )}
                              </span>
                              {pg.followersCount !== undefined && pg.followersCount > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="text-purple-300 font-semibold">
                                    {pg.followersCount.toLocaleString()} followers
                                  </span>
                                  {pg.followerGrowth && pg.followerGrowth !== 0 ? (
                                    <span
                                      className={`flex items-center text-[9px] font-bold font-mono px-1.5 py-0.2 rounded-full ${
                                        pg.followerGrowth > 0
                                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                          : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                      }`}
                                      title={`Follower growth since previous scan: ${pg.followerGrowth > 0 ? '+' : ''}${pg.followerGrowth}`}
                                    >
                                      {pg.followerGrowth > 0 ? (
                                        <TrendingUp className="w-2.5 h-2.5 mr-0.5" />
                                      ) : (
                                        <TrendingDown className="w-2.5 h-2.5 mr-0.5" />
                                      )}
                                      {pg.followerGrowth > 0
                                        ? `+${pg.followerGrowth}`
                                        : pg.followerGrowth}
                                    </span>
                                  ) : null}
                                </>
                              )}
                            </div>

                            {/* Daily Quota & High Limit Controls */}
                            <div className="flex items-center space-x-2 text-[10px] text-slate-400 mt-1 font-mono">
                              <span className="text-slate-400">Daily Quota:</span>
                              <span
                                className={`font-bold ${countToday >= (limitVal || 5) && limitVal > 0 ? 'text-amber-400' : 'text-emerald-400'}`}
                              >
                                {countToday} posted today
                              </span>
                              <span>•</span>
                              <span className="text-slate-400">Limit:</span>
                              <select
                                value={limitVal}
                                onChange={(e) =>
                                  handleSetPageDailyLimit(
                                    profile.id,
                                    pg.id,
                                    parseInt(e.target.value, 10)
                                  )
                                }
                                className="bg-black/40 border border-white/[0.08] text-[10px] rounded px-1.5 py-0.5 text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
                                title="Custom maximum posts per day for this specific page"
                              >
                                <option value={0}>Unlimited</option>
                                {![0, 1, 3, 5, 10, 15, 20, 30, 50].includes(limitVal) && (
                                  <option value={limitVal}>{limitVal} / day</option>
                                )}
                                <option value={1}>1 / day</option>
                                <option value={3}>3 / day</option>
                                <option value={5}>5 / day</option>
                                <option value={10}>10 / day</option>
                                <option value={15}>15 / day</option>
                                <option value={20}>20 / day</option>
                                <option value={30}>30 / day</option>
                                <option value={50}>50 / day</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Right: 1-Click Copy URL, Open Browser, Status Toggle, Delete */}
                        <div className="flex items-center space-x-2 shrink-0">
                          {/* 1-Click Direct Copy URL */}
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyDirectUrl(pg.id, pg.directUrl || pg.metaUrl || '', pg.name)
                            }
                            className={`titanium-btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer transition ${
                              isCopiedUrl
                                ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40'
                                : 'text-slate-300 hover:text-white'
                            }`}
                            title="1-Click: Instant copy of direct Facebook Page URL to share"
                          >
                            {isCopiedUrl ? (
                              <Check className="w-3.5 h-3.5 text-white" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-blue-400" />
                            )}
                            <span>{isCopiedUrl ? 'Copied URL!' : 'Copy Page URL'}</span>
                          </button>

                          {/* 1-Click Open in Browser */}
                          <button
                            type="button"
                            onClick={() => handleOpenInBrowser(pg.directUrl || pg.metaUrl || '')}
                            className="titanium-btn-secondary p-1.5 rounded-xl text-slate-400 hover:text-sky-400 cursor-pointer"
                            title="Open Page directly in web browser"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>

                          {/* Toggle Automation Status */}
                          <button
                            type="button"
                            onClick={() =>
                              handleTogglePageEnabled(profile.id, pg.id, pg.isEnabled !== false)
                            }
                            className={`p-1.5 rounded-xl cursor-pointer transition-colors ${
                              pg.isEnabled !== false
                                ? 'text-emerald-400 hover:text-emerald-300 bg-emerald-500/10'
                                : 'text-slate-500 hover:text-slate-400 bg-white/[0.04]'
                            }`}
                            title={
                              pg.isEnabled !== false
                                ? 'Page is active for automation (click to pause)'
                                : 'Page is paused (click to activate)'
                            }
                          >
                            {pg.isEnabled !== false ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Square className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* Delete Page from profile */}
                          <button
                            type="button"
                            onClick={() => handleDeletePage(profile.id, pg.id, pg.name)}
                            className="titanium-btn-secondary p-1.5 rounded-xl text-slate-400 hover:text-rose-400 cursor-pointer"
                            title="Remove page from manager"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )
        })
      )}

      {/* Bulk Category Modal */}
      {showBulkCategoryModal && (
        <ModalFrame
          label="Assign category"
          onCancel={() => setShowBulkCategoryModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--card-bg,#121624)] border border-white/[0.12] p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-purple-400" />
              <span>Assign Category to {selectedPageKeys.size} Pages</span>
            </h3>
            <p className="text-xs text-slate-400">
              Select the automation pipeline category for all selected pages:
            </p>

            <div className="grid grid-cols-3 gap-2">
              {(['Reels', 'Videos', 'Images'] as PageCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBulkTargetCategory(cat)}
                  className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    bulkTargetCategory === cat
                      ? 'bg-purple-600 text-white shadow-md'
                      : 'bg-white/[0.05] text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setShowBulkCategoryModal(false)}
                className="px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkApplyCategory}
                disabled={isBulkProcessing}
                className="theme-btn-primary px-4 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
              >
                Apply Category
              </button>
            </div>
          </div>
        </ModalFrame>
      )}

      {/* Bulk Daily Limit Modal */}
      {showBulkLimitModal && (
        <ModalFrame
          label="Set daily limit"
          onCancel={() => setShowBulkLimitModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--card-bg,#121624)] border border-white/[0.12] p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Set Daily Limit for {selectedPageKeys.size} Pages</span>
            </h3>
            <p className="text-xs text-slate-400">
              Configure maximum automated dispatches allowed per day for each selected page:
            </p>

            <div className="grid grid-cols-4 gap-2">
              {[0, 3, 5, 10, 15, 20, 30, 50].map((lim) => (
                <button
                  key={lim}
                  type="button"
                  onClick={() => setBulkTargetLimit(lim)}
                  className={`py-2 rounded-xl text-xs font-bold font-mono transition cursor-pointer ${
                    bulkTargetLimit === lim
                      ? 'bg-amber-600 text-white shadow-md'
                      : 'bg-white/[0.05] text-slate-400 hover:text-white'
                  }`}
                >
                  {lim === 0 ? 'Unlimited' : `${lim}/day`}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setShowBulkLimitModal(false)}
                className="px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleBulkSetDailyLimit(bulkTargetLimit)}
                disabled={isBulkProcessing}
                className="theme-btn-primary px-4 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
              >
                Apply Limits
              </button>
            </div>
          </div>
        </ModalFrame>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        message={deleteConfirm.message}
        confirmText="Remove"
        isDanger={true}
        onConfirm={deleteConfirm.onConfirm}
        onCancel={() => setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  )
}
