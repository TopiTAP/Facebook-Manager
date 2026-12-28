import React, { useState, useMemo, useEffect } from 'react'
import {
  Trash2,
  CheckCircle2,
  Terminal,
  FileVideo,
  Search,
  Download,
  FileText,
  BarChart3,
  TrendingUp,
  Globe,
  Award,
  Activity,
  Layers,
  Calendar,
  Filter,
  AlertTriangle
} from 'lucide-react'
import { InstagramIcon } from './InstagramIcon'
import { AutomationLog, ReelPost } from '../../../shared/types'
import { ConfirmModal } from './ConfirmModal'
import {
  historyPage,
  historyPageLabel,
  publicationDay,
  publishedRows,
  reportCsv
} from '../../../shared/reports'

interface HistoryLogsViewProps {
  history: ReelPost[]
  logs: AutomationLog[]
  onClearHistory: () => void
  onClearLogs: () => void
}

export const HistoryLogsView: React.FC<HistoryLogsViewProps> = ({
  history,
  logs,
  onClearHistory,
  onClearLogs
}) => {
  const [viewMode, setViewMode] = useState<'analytics' | 'console' | 'table'>('analytics')
  const [logSearch, setLogSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState<'all' | 'error' | 'warning' | 'success' | 'info'>(
    'all'
  )
  const [historySearch, setHistorySearch] = useState('')
  const [historyDateRange, setHistoryDateRange] = useState<'all' | 'today' | '7days' | '30days'>(
    'all'
  )
  const [requestedPage, setHistoryPageFilter] = useState<string>('all')
  const [historyTypeFilter, setHistoryTypeFilter] = useState<
    'all' | 'reel' | 'video' | 'image' | 'text'
  >('all')
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)
  const [currentTimestamp, setCurrentTimestamp] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setCurrentTimestamp(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  // Distinct Pages in History for Filter Dropdown
  const distinctHistoryPages = useMemo(() => {
    const pages = new Map<string, string>()
    history.forEach((h) => {
      if (!pages.has(historyPage(h))) pages.set(historyPage(h), historyPageLabel(h))
    })
    return Array.from(pages).sort((a, b) => a[1].localeCompare(b[1]))
  }, [history])
  const historyPageFilter = distinctHistoryPages.some(([id]) => id === requestedPage)
    ? requestedPage
    : 'all'

  // Phase 5: Analytics Aggregation Engine
  const analytics = useMemo(() => {
    const published = publishedRows(history)
    const totalPublished = published.length
    const totalErrors = logs.filter((l) => l.level === 'error').length

    // Unique active pages
    const pageMap = new Map<string, number>()
    published.forEach((h) => {
      const name = historyPage(h)
      pageMap.set(name, (pageMap.get(name) || 0) + 1)
    })
    const activePagesCount = pageMap.size

    // Post type breakdown
    let reels = 0
    let videos = 0
    let photos = 0
    let text = 0
    published.forEach((h) => {
      if (h.postType === 'video') videos++
      else if (h.postType === 'image') photos++
      else if (h.postType === 'text') text++
      else reels++
    })

    // Last 14 days activity
    const days: { dateStr: string; label: string; count: number }[] = []
    const now = new Date(currentTimestamp)
    for (let i = 13; i >= 0; i--) {
      const d = new Date(currentTimestamp)
      d.setDate(now.getDate() - i)
      const dateKey = publicationDay(d.getTime())
      const label = d.toLocaleDateString([], { month: 'short', day: 'numeric' })
      const count = published.filter((h) => {
        const itemDate = publicationDay(h.publishedAt)
        return itemDate === dateKey
      }).length
      days.push({ dateStr: dateKey, label, count })
    }
    const maxDayCount = Math.max(...days.map((d) => d.count), 1)

    // Top performing pages
    const labels = new Map(distinctHistoryPages)
    const topPages = Array.from(pageMap.entries())
      .map(([id, count]) => ({ id, name: labels.get(id) || id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    return {
      totalPublished,
      totalErrors,
      today: days[13].count,
      activePagesCount,
      reels,
      videos,
      photos,
      text,
      days,
      maxDayCount,
      topPages
    }
  }, [history, logs, currentTimestamp, distinctHistoryPages])

  // Filter logs
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchesLevel = levelFilter === 'all' || log.level === levelFilter
      const q = logSearch.trim().toLowerCase()
      const matchesSearch =
        !q ||
        log.message.toLowerCase().includes(q) ||
        log.step.toLowerCase().includes(q) ||
        log.timestamp.toLowerCase().includes(q)
      return matchesLevel && matchesSearch
    })
  }, [logs, logSearch, levelFilter])

  // Advanced Filter history by search, page, postType, and date range
  const filteredHistory = useMemo(() => {
    const now = currentTimestamp
    const oneDayMs = 24 * 60 * 60 * 1000

    return history.filter((p) => {
      // 1. Text Search
      const q = historySearch.trim().toLowerCase()
      if (q) {
        const matchesQ =
          (p.fileName || '').toLowerCase().includes(q) ||
          (p.caption && p.caption.toLowerCase().includes(q)) ||
          (p.targetPageName && p.targetPageName.toLowerCase().includes(q))
        if (!matchesQ) return false
      }

      // 2. Page Filter
      if (historyPageFilter !== 'all') {
        if (historyPage(p) !== historyPageFilter) return false
      }

      // 3. Format/Type Filter
      if (historyTypeFilter !== 'all') {
        const pType = p.postType || 'reel'
        if (pType !== historyTypeFilter) return false
      }

      // 4. Date Range Filter
      if (historyDateRange !== 'all') {
        const postDateStr = p.publishedAt || p.createdAt
        if (!postDateStr) return false
        const postTime = new Date(postDateStr).getTime()
        const diffMs = now - postTime
        if (!Number.isFinite(diffMs) || diffMs < 0) return false

        if (historyDateRange === 'today') {
          if (publicationDay(postTime) !== publicationDay(currentTimestamp)) return false
        } else if (historyDateRange === '7days') {
          if (diffMs > 7 * oneDayMs) return false
        } else if (historyDateRange === '30days') {
          if (diffMs > 30 * oneDayMs) return false
        }
      }

      return true
    })
  }, [
    history,
    historySearch,
    historyPageFilter,
    historyTypeFilter,
    historyDateRange,
    currentTimestamp
  ])

  // Export history report to CSV
  const handleExportHistoryCsv = () => {
    if (filteredHistory.length === 0) return
    const headers = [
      'Post ID',
      'File Name',
      'Page Name',
      'Page ID',
      'Format',
      'Publish Mode',
      'Published Date',
      'Instagram Cross-Post',
      'Caption',
      'Hashtags',
      'Status',
      'Outcome',
      'Facebook URL'
    ]
    const rows = filteredHistory.map((p) => [
      p.id,
      p.fileName,
      p.targetPageName,
      p.targetPageId,
      p.postType || 'reel',
      p.publishMode,
      p.publishedAt,
      p.crossPostToInstagram ? 'Yes' : 'No',
      p.caption,
      (p.hashtags || []).join(' '),
      p.status,
      p.outcome || 'unverified',
      p.livePostUrl
    ])
    const csvContent = reportCsv(headers, rows)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `facebook_post_history_report_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Export logs to .txt file
  const handleExportLogs = () => {
    if (filteredLogs.length === 0) return
    const lines = filteredLogs.map(
      (l) => `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.step}] ${l.message}`
    )
    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `meta_reels_logs_${new Date().toISOString().slice(0, 10)}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="w-full max-w-[1800px] mx-auto p-4 lg:p-6 space-y-6 select-none font-sans">
      {/* Top Bar Switcher & Actions */}
      <div className="flex flex-wrap items-center justify-between bg-slate-900/40 border border-slate-800 rounded-xl p-3 gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setViewMode('analytics')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
              viewMode === 'analytics'
                ? 'titanium-btn-primary text-white shadow-xs'
                : 'titanium-btn-secondary text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Publishing Analytics</span>
          </button>

          <button
            onClick={() => setViewMode('console')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
              viewMode === 'console'
                ? 'titanium-btn-primary text-white shadow-xs'
                : 'titanium-btn-secondary text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Live Automation Logs ({logs.length})</span>
          </button>

          <button
            onClick={() => setViewMode('table')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer ${
              viewMode === 'table'
                ? 'titanium-btn-primary text-white shadow-xs'
                : 'titanium-btn-secondary text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileVideo className="w-3.5 h-3.5" />
            <span>Post History ({history.length})</span>
          </button>
        </div>

        <div className="flex items-center space-x-2">
          {viewMode === 'console' && (
            <button
              onClick={handleExportLogs}
              disabled={filteredLogs.length === 0}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-slate-300 hover:text-white disabled:opacity-40 text-xs font-medium cursor-pointer"
              title="Export filtered logs to a .txt file"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Logs</span>
            </button>
          )}

          {viewMode === 'table' && (
            <button
              onClick={handleExportHistoryCsv}
              disabled={filteredHistory.length === 0}
              className="theme-btn-success flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-white disabled:opacity-40 text-xs font-semibold shadow-xs cursor-pointer"
              title="Export filtered post history report to CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV Report</span>
            </button>
          )}

          {viewMode !== 'analytics' && (
            <button
              onClick={() => setIsClearConfirmOpen(true)}
              disabled={viewMode === 'console' ? logs.length === 0 : history.length === 0}
              className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-slate-400 hover:text-red-400 disabled:opacity-40 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{viewMode === 'console' ? 'Clear Logs' : 'Clear History'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. PHASE 5: PUBLISHING ANALYTICS & METRICS DASHBOARD */}
      {viewMode === 'analytics' && (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-4.5 shadow-md flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Confirmed in history
                </p>
                <h3 className="text-2xl font-black text-white mt-1">{analytics.totalPublished}</h3>
                <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Up to 200 retained records</span>
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <FileVideo className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-4.5 shadow-md flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Published today
                </p>
                <h3 className="text-2xl font-black text-white mt-1">{analytics.today}</h3>
                <p className="text-[11px] text-sky-400 mt-1 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  <span>Local time · retained history</span>
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-emerald-600/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Activity className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-4.5 shadow-md flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Active Target Pages
                </p>
                <h3 className="text-2xl font-black text-white mt-1">
                  {analytics.activePagesCount}
                </h3>
                <p className="text-[11px] text-indigo-400 mt-1 flex items-center gap-1">
                  <Globe className="w-3 h-3" />
                  <span>Receiving Content</span>
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                <Globe className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-4.5 shadow-md flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  System Logs
                </p>
                <h3 className="text-2xl font-black text-white mt-1">{logs.length}</h3>
                <p className="text-[11px] text-amber-400 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{analytics.totalErrors} Errors Recorded</span>
                </p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-amber-600/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <Terminal className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Daily Publishing Activity Bar Chart (Last 14 Days) */}
          <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-5 shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                <h4 className="text-sm font-bold text-white">
                  Daily Publishing Activity (Last 14 Days)
                </h4>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Total 14-day Posts: {analytics.days.reduce((acc, d) => acc + d.count, 0)}
              </span>
            </div>

            <div className="pt-4 pb-2">
              <div className="flex items-end justify-between gap-1.5 sm:gap-2 h-40">
                {analytics.days.map((day) => {
                  const heightPercent = Math.max(
                    8,
                    Math.round((day.count / analytics.maxDayCount) * 100)
                  )
                  const hasPosts = day.count > 0
                  return (
                    <div
                      key={day.dateStr}
                      className="flex-1 flex flex-col items-center gap-2 group relative"
                    >
                      {/* Hover Tooltip */}
                      <div className="absolute -top-9 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-800 border border-slate-700 text-white text-[10px] font-mono px-2 py-1 rounded shadow-lg pointer-events-none z-10 whitespace-nowrap">
                        {day.label}: {day.count} {day.count === 1 ? 'post' : 'posts'}
                      </div>

                      {/* Bar */}
                      <div className="w-full max-w-[32px] bg-slate-900 rounded-t-md h-full flex items-end">
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className={`w-full rounded-t-md transition-all duration-500 ${
                            hasPosts
                              ? 'bg-gradient-to-t from-blue-600 to-indigo-500 group-hover:from-blue-500 group-hover:to-indigo-400'
                              : 'bg-slate-800/40'
                          }`}
                        />
                      </div>

                      {/* Day Label */}
                      <span className="text-[10px] text-slate-400 font-mono rotate-45 sm:rotate-0 truncate max-w-full text-center">
                        {day.label.split(' ')[1]}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Breakdown & Top Performing Pages Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Post Type Breakdown */}
            <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-5 shadow-md space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-400" />
                <h4 className="text-sm font-bold text-white">Content Distribution by Post Type</h4>
              </div>

              <div className="space-y-3 pt-1">
                {[
                  {
                    label: 'Reels (Vertical 9:16)',
                    count: analytics.reels,
                    color: 'bg-indigo-500'
                  },
                  {
                    label: 'Standard Videos (16:9)',
                    count: analytics.videos,
                    color: 'bg-blue-500'
                  },
                  {
                    label: 'Single/Carousel Photos',
                    count: analytics.photos,
                    color: 'bg-emerald-500'
                  },
                  { label: 'Text & Status Updates', count: analytics.text, color: 'bg-amber-500' }
                ].map((item) => {
                  const pct =
                    analytics.totalPublished > 0
                      ? Math.round((item.count / analytics.totalPublished) * 100)
                      : 0
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-medium">{item.label}</span>
                        <span className="text-slate-400 font-mono">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full ${item.color} rounded-full transition-all duration-500`}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Top Performing Pages Leaderboard */}
            <div className="bg-[#0f111a] border border-slate-800/80 rounded-2xl p-5 shadow-md space-y-4">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-bold text-white">Top Target Pages by Output</h4>
              </div>

              {analytics.topPages.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No published page data available yet.
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  {analytics.topPages.map((page, idx) => {
                    const pct =
                      analytics.totalPublished > 0
                        ? Math.round((page.count / analytics.totalPublished) * 100)
                        : 0
                    return (
                      <div
                        key={page.id}
                        className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                              idx === 0
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                                : idx === 1
                                  ? 'bg-slate-300/20 text-slate-300 border border-slate-400/30'
                                  : idx === 2
                                    ? 'bg-amber-700/20 text-amber-600 border border-amber-700/30'
                                    : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <span className="font-semibold text-white truncate">{page.name}</span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] font-mono text-slate-400">
                            {pct}% of total
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-bold font-mono text-xs">
                            {page.count} {page.count === 1 ? 'post' : 'posts'}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. CONSOLE / LIVE LOGS VIEW */}
      {viewMode === 'console' && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 h-[560px] flex flex-col space-y-3">
          {/* Header Controls: Search & Level Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 rounded-full bg-red-500/80" />
              <div className="w-3 h-3 rounded-full bg-amber-500/80" />
              <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
              <span className="ml-2 text-xs font-mono text-slate-500">execution-console</span>
            </div>

            <div className="flex items-center space-x-2 flex-1 max-w-md justify-end">
              {/* Filter Pills with Distinct Color Accents */}
              <div className="flex items-center space-x-1 bg-black/40 border border-white/[0.08] rounded-xl p-1 text-[11px]">
                {(
                  [
                    {
                      id: 'all',
                      label: 'All',
                      active: 'bg-white/[0.16] text-white border-white/[0.25]',
                      inactive: 'text-slate-400 hover:text-white'
                    },
                    {
                      id: 'error',
                      label: 'Errors',
                      active: 'bg-rose-500/25 text-rose-300 border-rose-500/40 font-bold',
                      inactive: 'text-rose-400/60 hover:text-rose-300'
                    },
                    {
                      id: 'warning',
                      label: 'Warnings',
                      active: 'bg-amber-500/25 text-amber-300 border-amber-500/40 font-bold',
                      inactive: 'text-amber-400/60 hover:text-amber-300'
                    },
                    {
                      id: 'success',
                      label: 'Success',
                      active: 'bg-emerald-500/25 text-emerald-300 border-emerald-500/40 font-bold',
                      inactive: 'text-emerald-400/60 hover:text-emerald-300'
                    },
                    {
                      id: 'info',
                      label: 'Info',
                      active: 'bg-sky-500/25 text-sky-300 border-sky-500/40 font-bold',
                      inactive: 'text-sky-400/60 hover:text-sky-300'
                    }
                  ] as const
                ).map((lvl) => {
                  const isSelected = levelFilter === lvl.id
                  return (
                    <button
                      key={lvl.id}
                      onClick={() => setLevelFilter(lvl.id)}
                      className={`px-2.5 py-1 rounded-lg border border-transparent transition-all cursor-pointer ${
                        isSelected
                          ? `${lvl.active} shadow-sm`
                          : `${lvl.inactive} hover:bg-white/[0.04]`
                      }`}
                    >
                      {lvl.label}
                    </button>
                  )
                })}
              </div>

              {/* Search */}
              <div className="relative w-52">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search logs & steps..."
                  className="w-full bg-black/40 border border-white/[0.08] rounded-xl pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/[0.2] font-mono"
                />
                {logSearch && (
                  <button
                    type="button"
                    onClick={() => setLogSearch('')}
                    className="absolute right-2 top-2 text-slate-500 hover:text-white text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Logs Output */}
          <div className="flex-1 overflow-y-auto space-y-1.5 font-mono text-xs pr-2">
            {filteredLogs.length === 0 ? (
              <div className="py-20 text-center text-slate-600">
                {logs.length === 0 ? 'No logs recorded yet.' : 'No logs match the current filter.'}
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start space-x-2.5 py-1 px-2 rounded hover:bg-slate-900/50 transition-colors"
                >
                  <span className="text-slate-500 flex-none text-[11px]">[{log.timestamp}]</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex-none ${
                      log.level === 'success'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : log.level === 'error'
                          ? 'bg-red-500/20 text-red-300'
                          : log.level === 'warning'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-blue-500/20 text-blue-300'
                    }`}
                  >
                    {log.step}
                  </span>
                  <span
                    className={`flex-1 break-words ${
                      log.level === 'success'
                        ? 'text-emerald-200'
                        : log.level === 'error'
                          ? 'text-red-300'
                          : log.level === 'warning'
                            ? 'text-amber-200'
                            : 'text-slate-300'
                    }`}
                  >
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. PUBLISHED HISTORY TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="space-y-4">
          {/* Advanced Filter & Search Toolbar */}
          {history.length > 0 && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
                  {/* Search query input */}
                  <div className="relative flex-1 min-w-[180px] max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search title, filename, caption..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Target Page selector */}
                  <select
                    value={historyPageFilter}
                    onChange={(e) => setHistoryPageFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="all">All Pages ({distinctHistoryPages.length})</option>
                    {distinctHistoryPages.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>

                  {/* Format selector */}
                  <select
                    value={historyTypeFilter}
                    onChange={(e) =>
                      setHistoryTypeFilter(e.target.value as typeof historyTypeFilter)
                    }
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="all">All Formats</option>
                    <option value="reel">Reels</option>
                    <option value="video">Videos</option>
                    <option value="image">Photos</option>
                    <option value="text">Text</option>
                  </select>

                  {/* Date Range selector */}
                  <select
                    value={historyDateRange}
                    onChange={(e) => setHistoryDateRange(e.target.value as typeof historyDateRange)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="all">All Time</option>
                    <option value="today">Today Only</option>
                    <option value="7days">Last 7 Days</option>
                    <option value="30days">Last 30 Days</option>
                  </select>
                </div>

                <div className="flex items-center space-x-2 text-xs text-slate-400">
                  <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono text-[11px]">
                    Showing <strong className="text-white">{filteredHistory.length}</strong> of{' '}
                    {history.length} posts
                  </span>
                  {(historySearch ||
                    historyPageFilter !== 'all' ||
                    historyTypeFilter !== 'all' ||
                    historyDateRange !== 'all') && (
                    <button
                      onClick={() => {
                        setHistorySearch('')
                        setHistoryPageFilter('all')
                        setHistoryTypeFilter('all')
                        setHistoryDateRange('all')
                      }}
                      className="text-indigo-400 hover:text-indigo-300 text-[11px] underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {filteredHistory.length === 0 ? (
            <div className="bg-slate-900/30 border border-slate-800/60 rounded-2xl py-16 text-center">
              <FileVideo className="w-12 h-12 text-slate-700 mx-auto mb-3" />
              <h4 className="text-base font-semibold text-white">No Published Posts Found</h4>
              <p className="text-xs text-slate-500 mt-1">
                {history.length === 0
                  ? 'Confirmed Facebook Page posts will appear here.'
                  : 'No posts match your search query.'}
              </p>
            </div>
          ) : (
            filteredHistory.map((post) => (
              <div
                key={post.id}
                className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-slate-700 transition-colors"
              >
                <div className="flex items-center space-x-3.5 truncate flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    {post.outcome === 'published' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-400" />
                    )}
                  </div>
                  <div className="truncate min-w-0">
                    <div className="flex items-center space-x-2">
                      <h4 className="text-sm font-semibold text-white truncate">{post.fileName}</h4>
                      {post.postType && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-300 border border-slate-700">
                          {post.postType}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {post.caption || '<No Caption>'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
                  <span>
                    {post.outcome || 'Unverified'} · {post.publishMode}
                  </span>
                  {post.targetPageName && (
                    <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.08] text-slate-300 text-[11px] font-mono font-medium flex items-center gap-1">
                      <FileText className="w-3 h-3 text-slate-400" />
                      <span>{historyPageLabel(post)}</span>
                    </span>
                  )}

                  {post.crossPostToInstagram && (
                    <span className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white/[0.05] text-[11px] font-mono font-medium text-slate-300 border border-white/[0.08]">
                      <InstagramIcon className="w-3 h-3 text-slate-400" />
                      <span>Cross-post</span>
                    </span>
                  )}

                  <span className="text-slate-400 font-mono text-[11px]">
                    {post.publishedAt
                      ? new Date(post.publishedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'No publication time'}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={isClearConfirmOpen}
        title={viewMode === 'console' ? 'Clear All Logs?' : 'Clear Published History?'}
        message={
          viewMode === 'console'
            ? 'Are you sure you want to clear all automation logs? This will reset the console history.'
            : 'Are you sure you want to clear your published history list? This will not affect published posts on Facebook.'
        }
        confirmText="Clear All"
        cancelText="Cancel"
        isDanger={true}
        onConfirm={() => {
          setIsClearConfirmOpen(false)
          if (viewMode === 'console') {
            onClearLogs()
          } else {
            onClearHistory()
          }
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
    </div>
  )
}
