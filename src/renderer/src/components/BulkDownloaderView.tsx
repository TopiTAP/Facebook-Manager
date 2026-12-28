import React, { useState, useEffect, useMemo } from 'react'
import {
  Download,
  Link,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileVideo,
  Play,
  Trash2,
  Sliders,
  User,
  RotateCcw,
  Search,
  Copy,
  ClipboardPaste,
  X,
  ExternalLink,
  FolderCheck,
  ShieldCheck,
  Zap,
  Send,
  Flag,
  Check
} from 'lucide-react'
import { Account, FacebookPage, ReelPost, VideoDownloadItem } from '../../../shared/types'

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
)

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.42a6.33 6.33 0 0 0-5.45 2.19 6.33 6.33 0 0 0 4.54 10.74 6.33 6.33 0 0 0 6.33-6.33V8.89a8.28 8.28 0 0 0 4.83 1.56V7.01a4.84 4.84 0 0 1-1.05-.32z" />
  </svg>
)

const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
)

interface BulkDownloaderViewProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void
  account?: Account | undefined
  onAddToQueue?: (items: ReelPost[]) => Promise<void>
  onNavigateToStudio?: () => void
}

import { detectPlatform } from '../../../shared/download-platform'
type Destination = FacebookPage & { profileId: string; profileName: string }
const convertItemToPost = (item: VideoDownloadItem, targetPage?: Destination): ReelPost => {
  const rawFileName = item.savedPath
    ? item.savedPath.split(/[\\/]/).pop() || item.title || 'video.mp4'
    : item.title || 'video.mp4'
  const cleanTitle = (item.title || rawFileName)
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
  const hashtags =
    item.extractedHashtags && item.extractedHashtags.length > 0 ? item.extractedHashtags : []

  return {
    id: `post_dl_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    postType: 'reel',
    videoPath: item.savedPath,
    fileName: rawFileName,
    fileSize: item.fileSize || 0,
    caption: item.extractedCaption || cleanTitle,
    hashtags,
    tags: ['Downloaded', item.platform || 'video'],
    crossPostToInstagram: false,
    publishMode: 'draft',
    shareToStory: false,
    closedCaptions: true,
    targetPageId: targetPage?.pageId || targetPage?.id,
    targetPageName: targetPage?.name || 'Main Page',
    targetProfileId: targetPage?.profileId,
    status: 'idle',
    progress: 0,
    statusMessage: 'Local draft',
    createdAt: new Date().toISOString()
  }
}

export const BulkDownloaderView: React.FC<BulkDownloaderViewProps> = ({
  account,
  showToast,
  onAddToQueue,
  onNavigateToStudio
}) => {
  const [urlInput, setUrlInput] = useState('')
  const [targetFolder, setTargetFolder] = useState('')
  const [resolution, setResolution] = useState<'best' | '1080p' | '720p' | 'audio'>('best')
  const [isDownloading, setIsDownloading] = useState(false)
  const [items, setItems] = useState<VideoDownloadItem[]>([])
  const [filterStatus, setFilterStatus] = useState<'all' | 'downloading' | 'completed' | 'failed'>(
    'all'
  )

  // Target Page & Queue Integration State
  const [allPages, setAllPages] = useState<Destination[]>([])
  const [selectedTargetPageId, setSelectedTargetPageId] = useState<string>('')
  const [autoQueueEnabled, setAutoQueueEnabled] = useState<boolean>(false)
  const [queuedItemIds, setQueuedItemIds] = useState<Set<string>>(new Set())

  // Load available Facebook pages across accounts
  useEffect(() => {
    let isMounted = true
    window.api
      ?.getProfiles?.()
      .then((profs) => {
        if (!isMounted || !profs) return
        const pages = profs.flatMap((p) =>
          (p.pages || [])
            .filter((pg) => pg.isEnabled !== false)
            .map((pg) => ({
              ...pg,
              profileId: p.id,
              profileName: p.name
            }))
        )
        setAllPages(pages)
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [account])

  // YouTube Shorts Scraper
  const [ytChannelInput, setYtChannelInput] = useState('')
  const [ytScrapeCount, setYtScrapeCount] = useState(10)
  const [isScrapingYt, setIsScrapingYt] = useState(false)
  const [showYtScraper, setShowYtScraper] = useState(false)

  // Download Counter Badge (saved per day)
  const todayKey = (): string => `meta_dl_today_${new Date().toLocaleDateString('sv-SE')}`
  const readCounter = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(todayKey()) || 'null')
      if (Number.isSafeInteger(saved?.count) && Number.isFinite(saved?.mb))
        return { count: Number(saved.count), mb: Number(saved.mb) }
    } catch {}
    return { count: 0, mb: 0 }
  }
  const [downloadedToday, setDownloadedToday] = useState(readCounter)
  const countSaved = (files: VideoDownloadItem[]) => {
    const current = readCounter()
    const updated = {
      count: current.count + files.length,
      mb: current.mb + files.reduce((sum, item) => sum + (item.fileSize || 0) / 1048576, 0)
    }
    setDownloadedToday(updated)
    try {
      localStorage.setItem(todayKey(), JSON.stringify(updated))
    } catch {}
  }
  const cancelBatch = async () => {
    try {
      if (await window.api.cancelDownloads()) showToast('Cancelling downloads…', 'info')
    } catch {
      showToast('Could not cancel downloads. Check the list.', 'error')
    }
  }

  // A repeated URL may be a new task or a retry. Keep the original result independent.
  useEffect(() => {
    const update = (item: VideoDownloadItem): void => {
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, ...item } : row)))
    }
    const offProgress = window.api.onDownloaderProgress(update)
    const offComplete = window.api.onDownloaderCompleted(update)
    return () => {
      offProgress()
      offComplete()
    }
  }, [])

  // Breakdown of detected platforms from URL input
  const urlStats = useMemo(() => {
    const rawLines = urlInput
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean)

    let tiktok = 0
    let instagram = 0
    let youtube = 0
    let unsupported = 0

    rawLines.forEach((u) => {
      const platform = detectPlatform(u)
      if (platform === 'tiktok') tiktok++
      else if (platform === 'instagram') instagram++
      else if (platform === 'youtube') youtube++
      else unsupported++
    })

    return {
      total: rawLines.length,
      tiktok,
      instagram,
      youtube,
      unsupported
    }
  }, [urlInput])

  // Select destination folder via native file dialog
  const handleSelectCustomFolder = async () => {
    if (window.api?.selectFolder) {
      const folder = await window.api.selectFolder(targetFolder)
      if (folder) {
        setTargetFolder(folder)
        showToast(`Destination folder set to: ${folder}`, 'success')
      }
    }
  }

  // Open destination folder in Windows Explorer
  const handleOpenDownloadsFolder = async (customPath?: string) => {
    try {
      const folderToOpen = customPath || targetFolder
      await window.api.openDownloadFolder(folderToOpen || undefined)
    } catch {
      showToast('Could not open folder in Explorer', 'error')
    }
  }

  // Paste links directly from system clipboard
  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (!text || !text.trim()) {
        showToast('Clipboard is empty or contains no text', 'info')
        return
      }

      const lines = text
        .split(/[\r\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && (s.startsWith('http://') || s.startsWith('https://')))

      if (lines.length === 0) {
        showToast('No valid http/https video links found in clipboard', 'error')
        return
      }

      setUrlInput((prev) => {
        const existing = prev.trim()
        return existing ? `${existing}\n${lines.join('\n')}` : lines.join('\n')
      })

      showToast(`Pasted ${lines.length} video link(s) from clipboard!`, 'success')
    } catch {
      showToast('Could not access clipboard. Please paste manually.', 'error')
    }
  }

  // Scrape YouTube Shorts by channel handle
  const handleScrapeYouTubeShorts = async () => {
    if (!ytChannelInput.trim()) {
      showToast('Enter your YouTube channel URL or handle.', 'error')
      return
    }
    setIsScrapingYt(true)
    try {
      if (window.api?.scrapeYouTubeShorts) {
        const res = await window.api.scrapeYouTubeShorts(ytChannelInput.trim(), ytScrapeCount)
        if (res.success && res.videos && res.videos.length > 0) {
          const newUrls = res.videos.map((v) => v.url)
          setUrlInput((prev) => {
            const existing = prev.trim()
            return existing ? `${existing}\n${newUrls.join('\n')}` : newUrls.join('\n')
          })
          showToast(
            `Scraped ${res.videos.length} YouTube Shorts from ${res.channelTitle || ytChannelInput}!`,
            'success'
          )
          setShowYtScraper(false)
          setYtChannelInput('')
        } else {
          showToast(res.error || 'Failed to fetch shorts from channel', 'error')
        }
      }
    } catch (err) {
      showToast(
        `YouTube scrape error: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      )
    } finally {
      setIsScrapingYt(false)
    }
  }

  // Clear completed downloads
  const handleClearCompleted = () => {
    setItems((prev) => prev.filter((i) => i.status !== 'completed'))
    showToast('Cleared completed download tasks', 'info')
  }

  // Clear all items
  const handleClearAll = () => {
    setItems([])
    showToast('Cleared all download tasks', 'info')
  }

  // Open video in default media player
  const handleOpenVideo = (filePath?: string) => {
    if (!filePath) return
    if (window.api?.openVideoFile) {
      void window.api
        .openVideoFile(filePath)
        .then((ok) => {
          if (!ok) showToast('File unavailable.', 'error')
        })
        .catch(() => showToast('Cannot open file.', 'error'))
    }
  }

  // Copy link
  const handleCopyLink = (url: string) => {
    void navigator.clipboard
      .writeText(url)
      .then(() => showToast('Link copied to clipboard!', 'info'))
      .catch(() => showToast('Could not copy link.', 'error'))
  }

  // Start Bulk Download Execution
  const handleStartDownload = async () => {
    const rawLines = urlInput
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean)

    if (rawLines.length === 0) {
      showToast('Please paste at least 1 valid TikTok, Instagram, or YouTube URL', 'error')
      return
    }

    // Auto-remove duplicate URLs and notify user
    const uniqueUrls: string[] = []
    let duplicateCount = 0
    for (const u of rawLines) {
      if (!uniqueUrls.includes(u)) {
        uniqueUrls.push(u)
      } else {
        duplicateCount++
      }
    }

    if (duplicateCount > 0) {
      showToast(`${duplicateCount} duplicate link(s) removed automatically!`, 'info')
      setUrlInput(uniqueUrls.join('\n'))
    }

    const unsupported = uniqueUrls.filter((u) => detectPlatform(u) === 'unsupported')

    if (unsupported.length > 0) {
      showToast(
        `Only TikTok, Instagram, and YouTube links are supported! (${unsupported.length} unsupported link)`,
        'error'
      )
      return
    }

    if (autoQueueEnabled && (resolution === 'audio' || !getSelectedPage())) {
      showToast('Select a Page and video resolution or turn off auto-queue.', 'error')
      return
    }
    const urls = uniqueUrls

    setIsDownloading(true)
    showToast(
      `Starting download (${resolution.toUpperCase()}) for ${urls.length} link(s)...`,
      'info'
    )

    try {
      const initialItems: VideoDownloadItem[] = urls.map((u) => {
        const kind = detectPlatform(u)
        const plat = kind === 'unsupported' ? 'other' : kind

        return {
          id: crypto.randomUUID(),
          url: u,
          platform: plat,
          status: 'pending',
          progress: 5,
          resolution
        }
      })

      setItems((prev) => [...initialItems, ...prev])

      const completed = await window.api.downloadBatchAdvanced({
        urls,
        itemIds: initialItems.map((item) => item.id),
        targetFolder: targetFolder || undefined,
        resolution,
        autoQueue: false
      })
      const results = new Map(completed.map((item) => [item.id, item]))
      setItems((prev) => prev.map((row) => results.get(row.id) ?? row))

      const successful = completed.filter((c) => c.status === 'completed' && c.savedPath)
      const cancelled = completed.some((c) => c.status === 'cancelled')
      showToast(
        (cancelled ? 'Batch cancelled. ' : '') +
          `Saved ${successful.length} of ${urls.length} files. Check each result below.`,
        successful.length === urls.length
          ? 'success'
          : successful.length || cancelled
            ? 'info'
            : 'error'
      )
      if (successful.length) countSaved(successful)

      if (
        !cancelled &&
        autoQueueEnabled &&
        successful.length > 0 &&
        getSelectedPage() &&
        successful.every((i) => i.resolution !== 'audio')
      ) {
        const targetPage = getSelectedPage()
        const postsToQueue = successful.map((item) => convertItemToPost(item, targetPage))
        try {
          if (onAddToQueue) {
            await onAddToQueue(postsToQueue)
          } else if (window.api?.addToQueue) {
            await window.api.addToQueue(postsToQueue)
          }
          setQueuedItemIds((prev) => {
            const next = new Set(prev)
            successful.forEach((i) => next.add(i.id))
            return next
          })
          showToast(`Added ${postsToQueue.length} video(s) as local drafts.`, 'success')
        } catch (qErr) {
          showToast('Files saved, but draft creation failed: ' + String(qErr), 'error')
        }
      }
    } catch (e) {
      setItems((prev) =>
        prev.map((item) =>
          urls.includes(item.url) && ['pending', 'downloading', 'retrying'].includes(item.status)
            ? { ...item, status: 'failed', error: String(e) }
            : item
        )
      )
      showToast(
        `Error during bulk download: ${e instanceof Error ? e.message : String(e)}`,
        'error'
      )
    } finally {
      setIsDownloading(false)
    }
  }

  // Retry a failed item
  const handleRetryItem = async (item: VideoDownloadItem) => {
    if (!item.url || isDownloading) return
    setIsDownloading(true)
    showToast(`Retrying download for: ${item.title || item.url}`, 'info')
    try {
      if (window.api?.downloadBatchAdvanced) {
        const completed = await window.api.downloadBatchAdvanced({
          urls: [item.url],
          itemIds: [item.id],
          targetFolder: targetFolder || undefined,
          resolution: item.resolution || resolution,
          autoQueue: false
        })
        if (completed && completed.length > 0) {
          const res = completed[0]
          setItems((prev) => prev.map((i) => (i.id === item.id ? res : i)))
          if (res.status === 'completed') {
            countSaved([res])
            showToast('Retry successful!', 'success')
          } else
            showToast(res.error || 'Retry failed.', res.status === 'cancelled' ? 'info' : 'error')
        }
      }
    } catch (e) {
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...item, status: 'failed', error: String(e) } : row
        )
      )
      showToast(`Retry failed: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsDownloading(false)
    }
  }

  const getSelectedPage = (): Destination | undefined => {
    return allPages.find((p) => p.pageId === selectedTargetPageId || p.id === selectedTargetPageId)
  }

  const handleQueueSingleItem = async (item: VideoDownloadItem) => {
    if (!getSelectedPage() || item.resolution === 'audio') {
      showToast('Choose a Page and a video to queue.', 'error')
      return
    }
    if (!item.savedPath || item.status !== 'completed') {
      showToast('Video file must be completed before queueing.', 'error')
      return
    }
    const targetPage = getSelectedPage()
    const post = convertItemToPost(item, targetPage)
    try {
      if (onAddToQueue) {
        await onAddToQueue([post])
      } else if (window.api?.addToQueue) {
        await window.api.addToQueue(post)
      }
      setQueuedItemIds((prev) => new Set(prev).add(item.id))
      showToast(`Added "${post.fileName}" to Queue for ${targetPage?.name || 'Page'}!`, 'success')
    } catch (e) {
      showToast(`Failed to queue item: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }

  const handleQueueAllCompleted = async () => {
    const completedItems = items.filter(
      (i) =>
        i.status === 'completed' &&
        i.savedPath &&
        i.resolution !== 'audio' &&
        !queuedItemIds.has(i.id)
    )
    if (completedItems.length === 0) {
      showToast('No unqueued completed videos available.', 'info')
      return
    }
    const targetPage = getSelectedPage()
    if (!targetPage) {
      showToast('Choose a Page first.', 'error')
      return
    }
    const posts = completedItems.map((item) => convertItemToPost(item, targetPage))
    try {
      if (onAddToQueue) {
        await onAddToQueue(posts)
      } else if (window.api?.addToQueue) {
        await window.api.addToQueue(posts)
      }
      setQueuedItemIds((prev) => {
        const next = new Set(prev)
        completedItems.forEach((i) => next.add(i.id))
        return next
      })
      showToast(
        `Added ${posts.length} downloaded video(s) to Queue for ${targetPage?.name || 'Target Page'}!`,
        'success'
      )
    } catch (e) {
      showToast(`Failed to queue items: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }

  // Filtered download items
  const filteredItems = useMemo(() => {
    if (filterStatus === 'downloading') {
      return items.filter(
        (i) => i.status === 'downloading' || i.status === 'pending' || i.status === 'retrying'
      )
    }
    if (filterStatus === 'completed') {
      return items.filter((i) => i.status === 'completed')
    }
    if (filterStatus === 'failed') {
      return items.filter((i) => i.status === 'failed')
    }
    return items
  }, [items, filterStatus])

  const downloadingCount = items.filter(
    (i) => i.status === 'downloading' || i.status === 'pending' || i.status === 'retrying'
  ).length
  const completedCount = items.filter((i) => i.status === 'completed').length
  const failedCount = items.filter((i) => i.status === 'failed').length
  const cancelledCount = items.filter((i) => i.status === 'cancelled').length
  const queueableCount = items.filter(
    (i) =>
      i.status === 'completed' &&
      i.savedPath &&
      i.resolution !== 'audio' &&
      !queuedItemIds.has(i.id)
  ).length

  return (
    <div className="w-full max-w-[1800px] mx-auto space-y-6 animate-in fade-in duration-200 p-4 lg:p-6">
      {/* 1. Header Banner */}
      <div className="p-6 rounded-3xl titanium-card border border-white/[0.1] shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30 inline-flex items-center gap-1.5">
              <Download className="w-3 h-3 text-cyan-400" />
              <span>TIKTOK • INSTAGRAM • YOUTUBE</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
              Today: {downloadedToday.count} files ({downloadedToday.mb.toFixed(1)} MiB)
            </span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Direct Video Downloader</span>
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              yt-dlp
            </span>
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed mt-1">
            Use only media you own or have permission to download. Requires local yt-dlp. FFmpeg is
            needed to merge video and audio.
          </p>
        </div>

        {/* Quick Header Actions */}
        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={handlePasteClipboard}
            className="titanium-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer text-cyan-300 hover:text-white border-cyan-500/30 hover:bg-cyan-500/10 transition-all shadow-sm"
            title="Paste links directly from clipboard"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-cyan-400" />
            <span>Paste from Clipboard</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenDownloadsFolder()}
            className="titanium-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer text-slate-300 hover:text-white transition-all shadow-sm"
            title="Open download folder in Windows Explorer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>Open Folder</span>
          </button>

          {onNavigateToStudio && (
            <button
              type="button"
              onClick={onNavigateToStudio}
              className="titanium-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 cursor-pointer text-indigo-300 hover:text-white transition-all shadow-sm"
              title="Go to Studio / Reels Dispatcher"
            >
              <Zap className="w-3.5 h-3.5 text-indigo-400" />
              <span>Go to Studio</span>
            </button>
          )}

          {urlInput && (
            <button
              type="button"
              onClick={() => setUrlInput('')}
              className="titanium-btn-secondary px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white cursor-pointer transition-all shadow-sm"
              title="Clear input text"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 2. Main Input & Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8-Columns: URLs Input Card */}
        <div className="lg:col-span-8 space-y-4">
          <div className="p-5 rounded-3xl bg-[#0c0d15]/90 border border-white/[0.08] space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
              <div className="flex items-center space-x-2">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Link className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Video Links (One Per Line)
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Use only media you own or have permission to download and reuse.
                  </p>
                </div>
              </div>

              {/* Scrape Shorts Toggle & Detection Pills */}
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setShowYtScraper(!showYtScraper)}
                  className="px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-[11px] font-semibold flex items-center space-x-1.5 transition-all cursor-pointer"
                  title="Find Shorts from a channel you manage"
                >
                  <YouTubeIcon className="w-3.5 h-3.5 text-red-400" />
                  <span>{showYtScraper ? 'Close Scraper' : 'Scrape YouTube Channel'}</span>
                </button>
              </div>
            </div>

            {/* Collapsible YouTube Shorts Channel Scraper Box */}
            {showYtScraper && (
              <div className="bg-red-950/20 border border-red-500/30 rounded-2xl p-4 space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-bold text-red-200">
                    <YouTubeIcon className="w-4 h-4 text-red-400" />
                    <span>Scrape Shorts from YouTube Channel Handle</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Local yt-dlp core</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={ytChannelInput}
                    onChange={(e) => setYtChannelInput(e.target.value)}
                    placeholder="Your handle or https://youtube.com/@channel/shorts"
                    className="flex-1 min-w-[240px] bg-black/50 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500 font-mono"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleScrapeYouTubeShorts()
                      }
                    }}
                  />
                  <select
                    value={ytScrapeCount}
                    onChange={(e) => setYtScrapeCount(Number(e.target.value))}
                    className="bg-black/50 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white focus:outline-none font-mono cursor-pointer"
                  >
                    <option value={5}>Latest 5 Shorts</option>
                    <option value={10}>Latest 10 Shorts</option>
                    <option value={15}>Latest 15 Shorts</option>
                    <option value={25}>Latest 25 Shorts</option>
                    <option value={50}>Latest 50 Shorts</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleScrapeYouTubeShorts}
                    disabled={isScrapingYt}
                    className="theme-btn-danger px-4 py-2 rounded-xl disabled:opacity-50 text-white font-bold text-xs cursor-pointer flex items-center space-x-1.5 shrink-0 shadow-md"
                  >
                    <Search className={`w-3.5 h-3.5 ${isScrapingYt ? 'animate-spin' : ''}`} />
                    <span>{isScrapingYt ? 'Scraping Channel...' : 'Fetch Shorts'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* URL Input Textarea */}
            <div className="relative">
              <textarea
                aria-label="Video links"
                rows={9}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Paste video links here, one per line:&#10;https://www.tiktok.com/@creator/video/7106594312292453678&#10;https://www.instagram.com/reel/C3abcXYZ123/&#10;https://youtube.com/shorts/xxxxxx&#10;https://www.youtube.com/watch?v=xxxxxx"
                className="w-full bg-black/40 border border-white/[0.08] focus:border-cyan-500/60 rounded-2xl p-4 text-xs text-slate-100 placeholder-slate-500 font-mono focus:outline-none leading-relaxed transition-all shadow-inner"
              />
            </div>

            {/* Platform Detection Stats Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400 font-semibold">
                  Detected ({urlStats.total} Total):
                </span>
                {urlStats.tiktok > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-mono text-[10px] flex items-center gap-1">
                    <TikTokIcon className="w-2.5 h-2.5" />
                    <span>{urlStats.tiktok} TikTok</span>
                  </span>
                )}
                {urlStats.instagram > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 font-mono text-[10px] flex items-center gap-1">
                    <InstagramIcon className="w-2.5 h-2.5" />
                    <span>{urlStats.instagram} Instagram</span>
                  </span>
                )}
                {urlStats.youtube > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 font-mono text-[10px] flex items-center gap-1">
                    <YouTubeIcon className="w-2.5 h-2.5" />
                    <span>{urlStats.youtube} YouTube</span>
                  </span>
                )}
                {urlStats.unsupported > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] flex items-center gap-1">
                    <AlertCircle className="w-2.5 h-2.5 text-amber-400" />
                    <span>{urlStats.unsupported} Unsupported</span>
                  </span>
                )}
                {urlStats.total === 0 && (
                  <span className="text-[11px] text-slate-500 italic">No links pasted yet</span>
                )}
              </div>

              <span className="text-[10px] font-mono text-slate-500">
                Auto-removes duplicates on start
              </span>
            </div>
          </div>
        </div>

        {/* Right 4-Columns: Download Settings & Launch */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-3xl bg-[#0c0d15]/90 border border-white/[0.08] space-y-5 shadow-xl flex flex-col justify-between h-full">
            <div className="space-y-4">
              <div className="flex items-center space-x-2 pb-2 border-b border-white/[0.06]">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Download Configuration
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Quality &amp; Local Storage Target
                  </p>
                </div>
              </div>

              {/* Quality / Resolution Dropdown */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Output Quality</span>
                  </label>
                  <span className="text-[10px] font-mono text-indigo-400 font-bold">
                    {resolution.toUpperCase()}
                  </span>
                </div>
                <select
                  value={resolution}
                  disabled={isDownloading}
                  onChange={(e) => setResolution(e.target.value as typeof resolution)}
                  className="w-full bg-black/40 border border-white/[0.1] focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none cursor-pointer font-mono"
                >
                  <option value="best">Best available</option>
                  <option value="1080p">Up to 1080p</option>
                  <option value="720p">Up to 720p</option>
                  <option value="audio">Audio only (MP3, requires FFmpeg)</option>
                </select>
                <p className="text-[10px] text-slate-500">
                  Available formats depend on the source. Audio files cannot be queued.
                </p>
              </div>

              {/* Destination Save Folder */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                    <span>Destination Folder</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleOpenDownloadsFolder()}
                    className="text-[10px] text-amber-400 hover:text-amber-300 hover:underline font-mono flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                </div>
                <div className="flex items-center space-x-1.5">
                  <input
                    type="text"
                    value={targetFolder}
                    disabled={isDownloading}
                    onChange={(e) => setTargetFolder(e.target.value)}
                    placeholder="Data/Downloads/ (Default Local Folder)"
                    className="flex-1 min-w-0 bg-black/40 border border-white/[0.1] focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none font-mono truncate"
                  />
                  <button
                    type="button"
                    onClick={handleSelectCustomFolder}
                    disabled={isDownloading}
                    className="titanium-btn-secondary px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white cursor-pointer shrink-0 shadow-xs"
                  >
                    Browse
                  </button>
                </div>
                <p className="text-[10px] text-slate-500">
                  Leave empty to save to the default self-contained <code>Data/Downloads/</code>{' '}
                  folder.
                </p>
              </div>

              {/* Target Facebook Page for Queue Integration */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5 text-blue-400" />
                    <span>Target Facebook Page</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">For Queueing</span>
                </label>
                <select
                  aria-label="Download Page"
                  value={selectedTargetPageId}
                  disabled={isDownloading}
                  onChange={(e) => setSelectedTargetPageId(e.target.value)}
                  className="w-full bg-black/40 border border-white/[0.1] focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer truncate"
                >
                  <option value="">Choose a Page…</option>
                  {allPages.length > 0 ? (
                    allPages.map((pg) => (
                      <option key={pg.id || pg.pageId} value={pg.pageId || pg.id}>
                        {pg.name} · {pg.pageId}
                        {pg.profileName ? ` (${pg.profileName})` : ''}
                      </option>
                    ))
                  ) : (
                    <option disabled value="unavailable">
                      Register a Page to queue drafts
                    </option>
                  )}
                </select>
              </div>

              {/* Auto-Queue Toggle */}
              <div className="p-3 rounded-2xl bg-black/30 border border-white/[0.06] flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-200">Auto-Queue After Download</p>
                  <p className="text-[10px] text-slate-400">
                    Add successful videos as local drafts
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label="Auto-Queue After Download"
                    checked={autoQueueEnabled}
                    disabled={isDownloading}
                    onChange={(e) => setAutoQueueEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Local Engine Info Badges */}
              <div className="p-3 rounded-2xl bg-black/30 border border-white/[0.06] space-y-2 text-[10px] font-mono text-slate-400">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" /> Local processing
                  </span>
                  <span className="text-slate-400">Source quality varies</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-sky-400">
                    <Zap className="w-3.5 h-3.5" /> One link at a time
                  </span>
                  <span className="text-slate-500">yt-dlp + ffmpeg</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-indigo-400">
                    <FolderCheck className="w-3.5 h-3.5" /> Save to disk
                  </span>
                  <span className="text-slate-400">No automatic publishing</span>
                </div>
              </div>
            </div>

            {/* Launch Download Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleStartDownload}
                disabled={isDownloading || urlStats.total === 0}
                className="w-full py-3.5 rounded-2xl titanium-btn-primary text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2 shadow-lg shadow-blue-600/30 hover:scale-[1.01]"
              >
                {isDownloading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Downloading…</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>
                      Start Bulk Download ({urlStats.total}{' '}
                      {urlStats.total === 1 ? 'link' : 'links'})
                    </span>
                  </>
                )}
              </button>
              {isDownloading && (
                <button
                  type="button"
                  className="titanium-btn-secondary mt-2 w-full rounded-xl p-3 text-rose-300 text-xs"
                  onClick={cancelBatch}
                >
                  Cancel downloads
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Live Download Tasks & History Section */}
      <div className="p-5 rounded-3xl bg-[#0c0d15]/90 border border-white/[0.08] space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <FileVideo className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-wide">
                Download Tasks &amp; History
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {completedCount} Completed • {downloadingCount} Active • {failedCount} Failed
                {cancelledCount > 0 && ` • ${cancelledCount} Cancelled`}
              </p>
            </div>
          </div>

          {/* Filter Status Tabs & Actions */}
          <div className="flex items-center space-x-2 flex-wrap gap-1">
            <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/[0.08] text-xs">
              {(['all', 'downloading', 'completed', 'failed'] as const).map((tab) => {
                const count =
                  tab === 'all'
                    ? items.length
                    : tab === 'downloading'
                      ? downloadingCount
                      : tab === 'completed'
                        ? completedCount
                        : failedCount

                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterStatus(tab)}
                    className={`px-3 py-1 rounded-lg text-xs font-mono capitalize transition-all cursor-pointer ${
                      filterStatus === tab
                        ? 'bg-blue-600 text-white font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <span>{tab}</span>
                    <span className="ml-1 opacity-70">({count})</span>
                  </button>
                )
              })}
            </div>

            {!isDownloading && queueableCount > 0 && (
              <button
                type="button"
                onClick={handleQueueAllCompleted}
                className="titanium-btn-primary px-3 py-1.5 rounded-xl text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                title="Send all completed downloaded videos to Automation Queue"
              >
                <Send className="w-3 h-3" />
                <span>Queue All Completed ({queueableCount})</span>
              </button>
            )}

            {!isDownloading && completedCount > 0 && (
              <button
                type="button"
                onClick={handleClearCompleted}
                className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                title="Clear completed tasks from list"
              >
                <Trash2 className="w-3 h-3 text-slate-400" />
                <span>Clear Completed</span>
              </button>
            )}

            {!isDownloading && items.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border-rose-500/20 flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                title="Clear all tasks"
              >
                <X className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* Task Items List */}
        {filteredItems.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-2 border border-dashed border-white/[0.08] rounded-2xl">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto text-slate-500">
              <Download className="w-6 h-6" />
            </div>
            <p className="text-xs font-medium text-slate-300">
              {items.length === 0
                ? 'No download tasks yet'
                : `No tasks matching filter "${filterStatus}"`}
            </p>
            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
              Paste TikTok, Instagram, or YouTube links in the box above and click &quot;Start Bulk
              Download&quot; to download videos straight to your disk.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[460px] overflow-y-auto custom-scrollbar pr-1">
            {filteredItems.map((item, idx) => {
              const platform = item.platform || detectPlatform(item.url)

              return (
                <div
                  key={item.id || idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl bg-[#10121c]/90 border border-white/[0.06] hover:border-white/[0.12] text-xs gap-3 transition-all shadow-sm"
                >
                  <div className="flex items-start space-x-3 min-w-0 flex-1">
                    {/* Platform Icon Badge */}
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border shadow-sm ${
                        platform === 'tiktok'
                          ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                          : platform === 'youtube'
                            ? 'bg-red-500/15 border-red-500/30 text-red-400'
                            : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                      }`}
                      title={platform.toUpperCase()}
                    >
                      {platform === 'tiktok' ? (
                        <TikTokIcon className="w-4 h-4" />
                      ) : platform === 'youtube' ? (
                        <YouTubeIcon className="w-4 h-4" />
                      ) : (
                        <InstagramIcon className="w-4 h-4" />
                      )}
                    </div>

                    {/* Metadata & Title */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p
                          className="font-mono text-slate-100 font-semibold truncate max-w-md"
                          title={item.title || item.url}
                        >
                          {item.title || item.url}
                        </p>
                        {item.resolution && (
                          <span className="px-2 py-0.2 rounded-md text-[9px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase">
                            {item.resolution}
                          </span>
                        )}
                        {item.fileSize && item.fileSize > 0 ? (
                          <span className="text-[10px] font-mono text-slate-400">
                            {(item.fileSize / (1024 * 1024)).toFixed(1)} MB
                          </span>
                        ) : null}
                      </div>

                      {/* Author & Extracted Details */}
                      {item.author && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                          <User className="w-3 h-3 text-cyan-400" />
                          <span>@{item.author}</span>
                        </div>
                      )}

                      {/* Status / Speed / Progress */}
                      <div className="flex items-center space-x-2 text-[10px] text-slate-400">
                        <span>
                          {item.status === 'downloading'
                            ? `Downloading... ${item.progress || 0}%`
                            : item.status === 'retrying'
                              ? `Retrying (Attempt ${item.retryCount || 1}/3)...`
                              : item.status === 'completed'
                                ? 'Saved to Local Folder'
                                : item.error || 'Queued / Initializing...'}
                        </span>
                        {item.status === 'downloading' && (item.speed || item.eta) && (
                          <span className="text-cyan-400 font-mono">
                            {item.speed && `• ${item.speed}`} {item.eta && `• ETA: ${item.eta}`}
                          </span>
                        )}
                      </div>

                      {/* Progress Bar (Visible while downloading) */}
                      {item.status === 'downloading' && (
                        <div className="w-full max-w-sm bg-black/60 rounded-full h-1.5 overflow-hidden mt-1">
                          <div
                            className="bg-gradient-to-r from-blue-500 to-cyan-400 h-1.5 rounded-full transition-all duration-300"
                            style={{ width: `${item.progress || 0}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Column */}
                  <div className="flex items-center space-x-2 shrink-0 self-end sm:self-center">
                    {/* Status Badges */}
                    {item.status === 'completed' && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>Done</span>
                      </span>
                    )}

                    {/* Add to Automation Queue */}
                    {!isDownloading &&
                      item.status === 'completed' &&
                      item.resolution !== 'audio' &&
                      item.savedPath &&
                      (queuedItemIds.has(item.id) ? (
                        <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20">
                          <Check className="w-3 h-3" />
                          <span>Queued</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleQueueSingleItem(item)}
                          className="titanium-btn-primary px-2.5 py-1.5 rounded-xl text-[11px] font-mono text-white flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                          title="Add this video to Automation Queue"
                        >
                          <Send className="w-3 h-3" />
                          <span>Queue</span>
                        </button>
                      ))}

                    {item.status === 'failed' && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 text-rose-400" />
                        <span>Failed</span>
                      </span>
                    )}

                    {/* Open Video */}
                    {item.status === 'completed' && item.savedPath && (
                      <button
                        type="button"
                        onClick={() => handleOpenVideo(item.savedPath)}
                        className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-mono text-cyan-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                        title="Open video in default media player"
                      >
                        <Play className="w-3 h-3 text-cyan-400" />
                        <span>Play</span>
                      </button>
                    )}

                    {/* Open in Folder */}
                    {item.status === 'completed' && item.savedPath && (
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenDownloadsFolder(item.savedPath?.replace(/[\\/][^\\/]+$/, ''))
                        }
                        className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-mono text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                        title="Show in Explorer"
                      >
                        <FolderOpen className="w-3 h-3 text-amber-400" />
                        <span>Folder</span>
                      </button>
                    )}

                    {/* Retry on Failure */}
                    {!isDownloading &&
                      (item.status === 'failed' || item.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => handleRetryItem(item)}
                          className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-[11px] font-mono text-amber-300 hover:text-amber-200 border-amber-500/30 flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                          title="Retry download"
                        >
                          <RotateCcw className="w-3 h-3 text-amber-400" />
                          <span>Retry</span>
                        </button>
                      )}

                    {/* Copy Link */}
                    {item.url && (
                      <button
                        type="button"
                        onClick={() => handleCopyLink(item.url)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                        title="Copy original video URL"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Delete Item from List */}
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                      disabled={isDownloading}
                      className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Remove from history list"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
