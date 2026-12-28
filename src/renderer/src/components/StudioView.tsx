import React, { useState, useEffect, useMemo } from 'react'
import {
  FileVideo,
  Image as ImageIcon,
  Sliders,
  Layers,
  CheckCircle2,
  Clock,
  Zap,
  Play,
  Search,
  FolderOpen,
  CheckSquare,
  FileText,
  AlertTriangle,
  Radio,
  ArrowUpRight,
  RefreshCw,
  List,
  LayoutGrid,
  ChevronDown,
  ChevronUp
} from 'lucide-react'
import {
  Account,
  AutoPilotStatus,
  FacebookPage,
  FacebookProfile,
  PostType,
  ReelPost
} from '../../../shared/types'

interface StudioViewProps {
  active: boolean
  account: Account | undefined
  onAddToQueue: (items: ReelPost[]) => Promise<void>
  onStartQueue?: (ids: string[]) => void
  onNavigateToQueue?: () => void
  onNavigateToAutoPilot?: () => void
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void
  selectedCategory?: 'reels' | 'videos' | 'images' | 'manual'
  onCategoryChange?: (category: 'reels' | 'videos' | 'images' | 'manual') => void
}

type StudioTab = 'reels' | 'videos' | 'images' | 'manual'

export const StudioView: React.FC<StudioViewProps> = ({
  active: studioVisible,
  account,
  onAddToQueue,
  onStartQueue,
  onNavigateToAutoPilot,
  showToast,
  selectedCategory,
  onCategoryChange
}) => {
  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (showToast) {
      showToast(msg, type)
    } else {
      console.log(`[StudioView] ${type}: ${msg}`)
    }
  }

  const [activeTab, setActiveTab] = useState<StudioTab>(selectedCategory || 'reels')
  const [prevSelectedCategory, setPrevSelectedCategory] = useState(selectedCategory)
  if (selectedCategory && selectedCategory !== prevSelectedCategory) {
    setPrevSelectedCategory(selectedCategory)
    setActiveTab(selectedCategory)
  }

  const handleTabChange = (newTab: StudioTab) => {
    setActiveTab(newTab)
    if (onCategoryChange) {
      onCategoryChange(newTab)
    }
  }

  // Multi-Page Hub State
  const [allProfiles, setAllProfiles] = useState<FacebookProfile[]>([])
  const [multiSelectedPageIds, setMultiSelectedPageIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('studio_selected_pages')
      const ids = saved ? JSON.parse(saved) : []
      return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
    } catch {
      return []
    }
  })
  const [selectedProfileFilter, setSelectedProfileFilter] = useState<string>('ALL')
  const [multiSearchQuery, setMultiSearchQuery] = useState<string>('')
  const [isMultiScanning, setIsMultiScanning] = useState(false)
  const [previewRows, setMultiBatchPreview] = useState<ReelPost[]>([])
  const [previewKey, setPreviewKey] = useState('')
  const [folderStats, setFolderStats] = useState<
    Record<string, { exists: boolean; videoCount: number; imageCount: number }>
  >({})

  // Persist selected pages to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('studio_selected_pages', JSON.stringify(multiSelectedPageIds))
    } catch (e) {
      console.error('Failed to persist studio_selected_pages:', e)
    }
  }, [multiSelectedPageIds])

  // The Studio stays mounted while other screens are open.
  useEffect(() => {
    if (!studioVisible || activeTab === 'manual') return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('[role="dialog"]')
      )
        return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return
      setMultiSelectedPageIds([])
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [studioVisible, activeTab])

  const [manualSelectedPageId, setManualSelectedPageId] = useState<string>('')

  // View Mode: 'compact' (Default & High-density row list) vs 'grid' (Cards)
  const [pageViewMode, setPageViewMode] = useState<'compact' | 'grid'>(() => {
    try {
      return (localStorage.getItem('studio_page_view_mode') as 'compact' | 'grid') || 'compact'
    } catch {
      return 'compact'
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('studio_page_view_mode', pageViewMode)
    } catch {
      // ignore
    }
  }, [pageViewMode])

  // Readiness Quick Filter Chip: 'ALL' | 'READY' | 'NO_FOLDER' | 'SELECTED'
  const [readinessFilter, setReadinessFilter] = useState<
    'ALL' | 'READY' | 'NO_FOLDER' | 'SELECTED'
  >('ALL')

  // Auto-Pilot Banner Collapsed State
  const [isAutoPilotBannerCollapsed, setIsAutoPilotBannerCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('studio_autopilot_collapsed') === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('studio_autopilot_collapsed', String(isAutoPilotBannerCollapsed))
    } catch {
      // ignore
    }
  }, [isAutoPilotBannerCollapsed])

  // Post Frequency Dropdown & Custom Interval State
  const [intervalOption, setIntervalOption] = useState<string>('5h')
  const [customIntervalValue, setCustomIntervalValue] = useState<number>(5)
  const [customIntervalUnit, setCustomIntervalUnit] = useState<'hours' | 'minutes'>('hours')

  // Calculate effective intervalHours when options change
  const intervalHours = React.useMemo(() => {
    if (intervalOption === '30m') return 0.5
    if (intervalOption === '1h') return 1
    if (intervalOption === '2h') return 2
    if (intervalOption === '3h') return 3
    if (intervalOption === '4h') return 4
    if (intervalOption === '5h') return 5
    if (intervalOption === '6h') return 6
    if (intervalOption === '8h') return 8
    if (intervalOption === '12h') return 12
    if (intervalOption === '24h') return 24
    if (intervalOption === 'custom') {
      return customIntervalUnit === 'minutes'
        ? customIntervalValue / 60
        : Math.max(0.1, customIntervalValue)
    }
    return 5
  }, [intervalOption, customIntervalValue, customIntervalUnit])

  // Manual Composer State
  const [manualType, setManualType] = useState<PostType>('reel')
  const [selectedVideos, setSelectedVideos] = useState<ReelPost[]>([])
  const [caption, setCaption] = useState('')

  // Auto-Pilot Channel Status Engine
  const [autoPilotStatus, setAutoPilotStatus] = useState<AutoPilotStatus | null>(null)
  const [isAutoPilotSyncing, setIsAutoPilotSyncing] = useState(false)

  const loadAutoPilotStatus = async () => {
    try {
      if (window.api?.getAutoPilotStatus) {
        const status = await window.api.getAutoPilotStatus()
        setAutoPilotStatus(status)
      }
    } catch (e) {
      console.error('Error loading autopilot status:', e)
    }
  }

  const handleAutoPilotSyncNow = async () => {
    setIsAutoPilotSyncing(true)
    notify('Starting Auto-Pilot sync across all monitored channels...', 'info')
    try {
      if (window.api?.syncAllTikTokCreators) {
        const results = await window.api.syncAllTikTokCreators()
        const downloaded = results.reduce((acc, r) => acc + (r.newVideosCount || 0), 0)
        const skipped = results.reduce((acc, r) => acc + (r.skippedCount || 0), 0)
        const errors = results.filter((r) => !r.success)
        notify(
          `Queued ${downloaded}, skipped ${skipped}, failed ${errors.length}. ${errors[0]?.message || ''}`,
          errors.length ? 'error' : downloaded ? 'success' : 'info'
        )
        await loadAutoPilotStatus()
      }
    } catch (err) {
      notify(`Auto-Pilot sync failed: ${err instanceof Error ? err.message : String(err)}`, 'error')
    } finally {
      setIsAutoPilotSyncing(false)
    }
  }

  // Initialize selection ref
  const initialSelectionDoneRef = React.useRef(false)

  // Load all profiles and pages
  const loadAllProfiles = async () => {
    try {
      if (window.api?.getProfiles) {
        const profs = await window.api.getProfiles()
        setAllProfiles(profs || [])
        if (!initialSelectionDoneRef.current) {
          initialSelectionDoneRef.current = true
          try {
            const saved = localStorage.getItem('studio_selected_pages')
            if (saved) {
              const parsed = JSON.parse(saved)
              if (Array.isArray(parsed) && parsed.length > 0) {
                setMultiSelectedPageIds([...new Set(parsed.filter((id) => typeof id === 'string'))])
                return
              }
            }
          } catch {
            // fallback
          }
          const flat = (profs || [])
            .flatMap((p) => p.pages || [])
            .filter((pg) => pg.isSelected && pg.isEnabled !== false)
          setMultiSelectedPageIds(flat.map((p) => p.id))
        }
      }
    } catch (e) {
      console.error('Error loading profiles:', e)
    }
  }

  useEffect(() => {
    let active = true
    const init = async () => {
      await loadAllProfiles()
      if (active) await loadAutoPilotStatus()
    }
    init()
    return () => {
      active = false
    }
  }, [account])

  const handleQuickSetPageFolder = async (pageId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      if (window.api?.selectFolder) {
        const folder = await window.api.selectFolder()
        if (folder) {
          const owner = allProfiles.find((p) => p.pages.some((pg) => pg.id === pageId))
          if (!owner) throw new Error('Page missing')
          await window.api.updatePage(
            owner.id,
            pageId,
            activeTab === 'images' ? { imageFolder: folder } : { videoFolder: folder }
          )
          await loadAllProfiles()
          notify('Folder updated for page!', 'success')
        }
      }
    } catch (err) {
      notify(String(err), 'error')
    }
  }

  // Flattened pages across all profiles
  const allFlattenedPages = useMemo(() => {
    return allProfiles.flatMap((prof) =>
      (prof.pages || [])
        .filter((page) => page.isEnabled !== false)
        .map((page) => ({
          ...page,
          id:
            page.id ||
            (page.pageId
              ? `page_${page.pageId}`
              : `page_${prof.id}_${(page.name || '').replace(/\s+/g, '_')}`),
          pageId: page.pageId || page.id || '',
          profileId: prof.id,
          profileName: prof.name,
          category: page.category || 'Reels'
        }))
    )
  }, [allProfiles])

  useEffect(() => {
    let isSubscribed = true
    if (allFlattenedPages.length > 0) {
      const folders = Array.from(
        new Set(
          allFlattenedPages
            .flatMap((p) => [p.videoFolder, p.imageFolder])
            .filter((f): f is string => Boolean(f && f.trim()))
        )
      )
      if (folders.length > 0 && window.api?.getPageFolderStats) {
        window.api
          .getPageFolderStats(folders)
          .then((stats) => {
            if (isSubscribed && stats) {
              setFolderStats((prev) => ({ ...prev, ...stats }))
            }
          })
          .catch((err) => console.error(err))
      }
    }
    return () => {
      isSubscribed = false
    }
  }, [allFlattenedPages])

  const activeManualPageId = manualSelectedPageId

  // Pages strictly belonging to the active Category section
  const currentCategoryPages = useMemo(() => {
    if (activeTab === 'reels') {
      return allFlattenedPages.filter((p) => (p.category || 'Reels') === 'Reels')
    }
    if (activeTab === 'videos') {
      return allFlattenedPages.filter((p) => p.category === 'Videos')
    }
    if (activeTab === 'images') {
      return allFlattenedPages.filter((p) => p.category === 'Images')
    }
    return allFlattenedPages
  }, [allFlattenedPages, activeTab])

  // Filtered pages for current section based on search & profile filter
  const filteredPages = useMemo(() => {
    return currentCategoryPages.filter((p) => {
      const q = multiSearchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.pageId && p.pageId.includes(q)) ||
        (p.profileName && p.profileName.toLowerCase().includes(q))
      const matchesProfile =
        selectedProfileFilter === 'ALL' || p.profileId === selectedProfileFilter
      return matchesSearch && matchesProfile
    })
  }, [currentCategoryPages, multiSearchQuery, selectedProfileFilter])

  // Section Metadata mapping
  const sectionMeta = useMemo(() => {
    if (activeTab === 'videos') {
      return {
        title: 'Standard Videos Multi-Page Dispatcher',
        subtitle: 'Scan assigned video folders, pair titles and review a local schedule.',
        icon: <Layers className="w-5 h-5 text-blue-400" />,
        badgeText: 'VIDEOS ENGINE',
        unit: 'Videos',
        getFolder: (p: FacebookPage) => p.videoFolder,
        getCount: (stats?: { videoCount: number; imageCount: number }) => stats?.videoCount ?? 0,
        postTypeLabel: 'Video'
      }
    }
    if (activeTab === 'images') {
      return {
        title: 'Photos & Images Multi-Page Dispatcher',
        subtitle: 'Scan assigned photo folders, pair captions and review a local schedule.',
        icon: <ImageIcon className="w-5 h-5 text-emerald-400" />,
        badgeText: 'IMAGES ENGINE',
        unit: 'Photos',
        getFolder: (p: FacebookPage) => p.imageFolder,
        getCount: (stats?: { videoCount: number; imageCount: number }) => stats?.imageCount ?? 0,
        postTypeLabel: 'Photo'
      }
    }
    return {
      title: 'Reels Multi-Page Dispatcher',
      subtitle: 'Scan assigned reel folders, pair captions and review a local schedule.',
      icon: <FileVideo className="w-5 h-5 text-indigo-400" />,
      badgeText: 'REELS ENGINE',
      unit: 'Reels',
      getFolder: (p: FacebookPage) => p.videoFolder,
      getCount: (stats?: { videoCount: number; imageCount: number }) => stats?.videoCount ?? 0,
      postTypeLabel: 'Reel'
    }
  }, [activeTab])

  // Readiness counts
  const { readyPagesCount, missingFolderPagesCount } = useMemo(() => {
    let ready = 0
    let missing = 0
    filteredPages.forEach((page) => {
      const folder = sectionMeta.getFolder(page)
      const stats = folder ? folderStats[folder] : undefined
      const count = stats && stats.exists ? sectionMeta.getCount(stats) : 0
      if (folder && stats?.exists && count > 0) {
        ready++
      }
      if (!folder || (stats && !stats.exists)) {
        missing++
      }
    })
    return { readyPagesCount: ready, missingFolderPagesCount: missing }
  }, [filteredPages, folderStats, sectionMeta])

  // Displayed pages based on readiness filter
  const displayedPages = useMemo(() => {
    return filteredPages.filter((page) => {
      const folder = sectionMeta.getFolder(page)
      const stats = folder ? folderStats[folder] : undefined
      const count = stats && stats.exists ? sectionMeta.getCount(stats) : 0
      const isSelected = multiSelectedPageIds.includes(page.id)

      if (readinessFilter === 'READY') {
        return Boolean(folder && stats?.exists && count > 0)
      }
      if (readinessFilter === 'NO_FOLDER') {
        return !folder || (stats && !stats.exists)
      }
      if (readinessFilter === 'SELECTED') {
        return isSelected
      }
      return true
    })
  }, [filteredPages, readinessFilter, folderStats, sectionMeta, multiSelectedPageIds])

  // IDs selected within the active section
  const selectedInSectionIds = useMemo(() => {
    return multiSelectedPageIds.filter((id) => currentCategoryPages.some((p) => p.id === id))
  }, [multiSelectedPageIds, currentCategoryPages])
  const scanKey = JSON.stringify([
    activeTab,
    intervalHours,
    selectedInSectionIds,
    currentCategoryPages.map((p) => [p.id, p.name, p.videoFolder, p.imageFolder])
  ])
  const multiBatchPreview = previewKey === scanKey ? previewRows : []

  // Clear batch preview when switching category tab
  const prevTabRef = React.useRef(activeTab)
  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab
      setMultiBatchPreview([])
    }
  }, [activeTab])

  const handleSelectAllInSection = () => {
    const sectionIdsToAdd = displayedPages.map((p) => p.id)
    setMultiSelectedPageIds((prev) => Array.from(new Set([...prev, ...sectionIdsToAdd])))
  }

  const handleDeselectAllInSection = () => {
    const targetIds = new Set(displayedPages.map((p) => p.id))
    setMultiSelectedPageIds((prev) => prev.filter((id) => !targetIds.has(id)))
  }

  const allDisplayedSelected = useMemo(() => {
    return (
      displayedPages.length > 0 && displayedPages.every((p) => multiSelectedPageIds.includes(p.id))
    )
  }, [displayedPages, multiSelectedPageIds])

  const handleToggleSelectAll = () => {
    if (allDisplayedSelected) {
      handleDeselectAllInSection()
    } else {
      handleSelectAllInSection()
    }
  }

  const handleTogglePageSelect = (pageKey: string) => {
    setMultiSelectedPageIds((prev) =>
      prev.includes(pageKey) ? prev.filter((id) => id !== pageKey) : [...prev, pageKey]
    )
  }

  // Multi-Batch Scan & Generator for Active Category
  const handleGenerateMultiBatch = async () => {
    const postType: 'reel' | 'video' | 'image' =
      activeTab === 'videos' ? 'video' : activeTab === 'images' ? 'image' : 'reel'
    const sectionLabel =
      activeTab === 'videos' ? 'Videos' : activeTab === 'images' ? 'Images' : 'Reels'

    if (selectedInSectionIds.length === 0) {
      notify(`Please select at least 1 ${sectionLabel} page to generate batch posts.`, 'error')
      return
    }

    setIsMultiScanning(true)
    setMultiBatchPreview([])
    try {
      if (window.api?.generateMultiPageBatch) {
        const posts = await window.api.generateMultiPageBatch({
          pageIds: selectedInSectionIds,
          postType,
          intervalHours,
          publishMode: 'schedule',
          crossPostToInstagram: false,
          interleavePages: true
        })

        if (posts && posts.length > 0) {
          // Phase 2: Duplicate Video Detection
          const paths = posts
            .map((p) => p.videoPath || (p.imagePaths && p.imagePaths[0]) || '')
            .filter(Boolean)
          if (paths.length > 0 && window.api?.checkDuplicates) {
            try {
              const dupes = await window.api.checkDuplicates(paths)
              let duplicateCount = 0
              posts.forEach((p) => {
                const targetP = p.videoPath || (p.imagePaths && p.imagePaths[0]) || ''
                if (dupes[targetP]?.isDuplicate) {
                  p.isDuplicate = true
                  p.duplicateWarning = `Already published to "${dupes[targetP].pageName || 'page'}" on ${dupes[targetP].postedAt ? new Date(dupes[targetP].postedAt!).toLocaleDateString() : 'recent date'}`
                  duplicateCount++
                }
              })
              if (duplicateCount > 0) {
                notify(`Flagged ${duplicateCount} previously published files in preview.`, 'info')
              }
            } catch (dupErr) {
              console.warn('Duplicate check error:', dupErr)
            }
          }

          setPreviewKey(scanKey)
          setMultiBatchPreview(posts)
          notify(
            `Generated ${posts.length} posts for ${new Set(posts.map((row) => row.targetPageId)).size} of ${selectedInSectionIds.length} selected Pages.`,
            'success'
          )
        } else {
          notify(
            `No media files found in the configured folders for the selected ${sectionLabel} pages. Please check your folder paths.`,
            'error'
          )
        }
      }
    } catch (err) {
      notify(`Multi-batch scan error: ${err instanceof Error ? err.message : String(err)}`, 'error')
    } finally {
      setIsMultiScanning(false)
    }
  }

  const handleRemoveDuplicates = () => {
    const clean = multiBatchPreview.filter((p) => !p.isDuplicate)
    const removedCount = multiBatchPreview.length - clean.length
    setMultiBatchPreview(clean)
    notify(`Removed ${removedCount} duplicate posts from batch preview!`, 'success')
  }

  const submitting = React.useRef(false)
  const submit = async (items: ReelPost[]) => {
    if (submitting.current) return false
    submitting.current = true
    try {
      await onAddToQueue(items)
      return true
    } catch {
      return false
    } finally {
      submitting.current = false
    }
  }
  const handleAddMultiBatchToQueue = async (startImmediately = false) => {
    if (multiBatchPreview.length === 0) return
    if (!(await submit(multiBatchPreview))) return
    setMultiBatchPreview([])
    if (startImmediately && onStartQueue) {
      onStartQueue(multiBatchPreview.map((row) => row.id))
    }
  }

  const handleSelectManualFiles = async (isImg: boolean) => {
    try {
      if (isImg && window.api?.selectImages) {
        const items = await window.api.selectImages()
        if (items) setSelectedVideos((prev) => [...prev, ...items])
      } else if (!isImg && window.api?.selectVideos) {
        const items = await window.api.selectVideos()
        if (items) setSelectedVideos((prev) => [...prev, ...items])
      }
    } catch (err) {
      notify(String(err), 'error')
    }
  }

  const handleAddManualToQueue = async () => {
    const targetPage = allFlattenedPages.find((p) => p.id === activeManualPageId)
    if (!targetPage) {
      notify('Select a Facebook Page first.', 'error')
      return
    }

    let itemsToAdd: ReelPost[] = []
    if (manualType === 'text') {
      if (!caption.trim()) {
        notify('Write a caption first.', 'error')
        return
      }
      itemsToAdd = [
        {
          id: `post_txt_${Date.now()}`,
          postType: 'text',
          fileName: 'Manual Text Post',
          fileSize: caption.length,
          caption,
          hashtags: [],
          tags: targetPage?.tags || [],
          crossPostToInstagram: false,
          publishMode: 'now',
          shareToStory: false,
          closedCaptions: false,
          targetPageId: targetPage?.pageId || targetPage?.id,
          targetPageName: targetPage?.name,
          targetMetaUrl: targetPage?.metaUrl,
          status: 'idle',
          progress: 0,
          statusMessage: 'Ready (Text Post)',
          createdAt: new Date().toISOString()
        }
      ]
    } else {
      if (selectedVideos.length === 0) {
        notify('Choose media first.', 'error')
        return
      }
      itemsToAdd = selectedVideos.map((v) => ({
        ...v,
        postType: manualType,
        caption: caption || v.caption,
        targetPageId: targetPage?.pageId || targetPage?.id,
        targetPageName: targetPage?.name,
        targetMetaUrl: targetPage?.metaUrl
      }))
    }

    if (!itemsToAdd.length) {
      notify('Choose media first.', 'error')
      return
    }
    if (
      !(await submit(
        itemsToAdd.map((row) => ({
          ...row,
          targetProfileId: targetPage.profileId,
          crossPostToInstagram: false,
          publishMode: 'draft',
          statusMessage: 'Local draft'
        }))
      ))
    )
      return
    setSelectedVideos([])
    setCaption('')
  }

  const isDedicatedCategorySection =
    activeTab === 'reels' || activeTab === 'videos' || activeTab === 'images'

  return (
    <div className="w-full max-w-[1800px] mx-auto p-4 lg:p-6 space-y-6">
      {/* 1. Tactical Command Header & Mode Switcher */}
      <div className="titanium-card rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Section 1: Reels */}
          <button
            type="button"
            onClick={() => {
              handleTabChange('reels')
              setMultiBatchPreview([])
            }}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'reels'
                ? 'titanium-card-elevated text-[var(--accent-blue,#3b82f6)] border-[var(--accent-blue-border,rgba(59,130,246,0.4))] shadow-sm'
                : 'text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <FileVideo className="w-4 h-4 text-indigo-400" />
            <span>Reels Dispatcher</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--card-inner-bg,#0a0c13)] text-[var(--text-secondary,#cbd5e1)] border border-[var(--border-subtle,rgba(255,255,255,0.06))] font-mono font-bold">
              {allFlattenedPages.filter((p) => (p.category || 'Reels') === 'Reels').length}
            </span>
          </button>

          {/* Section 2: Videos */}
          <button
            type="button"
            onClick={() => {
              handleTabChange('videos')
              setMultiBatchPreview([])
            }}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'videos'
                ? 'titanium-card-elevated text-[var(--accent-blue,#3b82f6)] border-[var(--accent-blue-border,rgba(59,130,246,0.4))] shadow-sm'
                : 'text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <Layers className="w-4 h-4 text-blue-400" />
            <span>Videos Dispatcher</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--card-inner-bg,#0a0c13)] text-[var(--text-secondary,#cbd5e1)] border border-[var(--border-subtle,rgba(255,255,255,0.06))] font-mono font-bold">
              {allFlattenedPages.filter((p) => p.category === 'Videos').length}
            </span>
          </button>

          {/* Section 3: Images */}
          <button
            type="button"
            onClick={() => {
              handleTabChange('images')
              setMultiBatchPreview([])
            }}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'images'
                ? 'titanium-card-elevated text-[var(--accent-blue,#3b82f6)] border-[var(--accent-blue-border,rgba(59,130,246,0.4))] shadow-sm'
                : 'text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <ImageIcon className="w-4 h-4 text-emerald-400" />
            <span>Images Dispatcher</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--card-inner-bg,#0a0c13)] text-[var(--text-secondary,#cbd5e1)] border border-[var(--border-subtle,rgba(255,255,255,0.06))] font-mono font-bold">
              {allFlattenedPages.filter((p) => p.category === 'Images').length}
            </span>
          </button>

          {/* Manual Quick Composer */}
          <button
            type="button"
            onClick={() => {
              handleTabChange('manual')
              setMultiBatchPreview([])
            }}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'manual'
                ? 'titanium-card-elevated text-[var(--accent-blue,#3b82f6)] border-[var(--accent-blue-border,rgba(59,130,246,0.4))] shadow-sm'
                : 'text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-slate-400" />
            <span>Quick Composer</span>
          </button>
        </div>
      </div>

      {/* Auto-Pilot Quick Monitor Strip (Collapsible & Compact) */}
      <div className="titanium-card rounded-2xl p-3.5 shadow-md border border-white/[0.08] relative overflow-hidden bg-gradient-to-r from-cyan-950/20 via-blue-950/10 to-transparent">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 flex items-center justify-center shrink-0">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs font-bold text-white tracking-wide">
                  TikTok Creator Auto-Pilot
                </h4>
                <span className="px-2 py-0.2 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-mono text-[9px] font-semibold">
                  {autoPilotStatus?.isRunning ? 'Auto-Sync Active' : 'Ready'}
                </span>
                <span className="px-2 py-0.2 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono text-[9px] font-semibold">
                  {autoPilotStatus?.enabled ? 'Scheduled checks on' : 'Scheduled checks off'}
                </span>
                {!isAutoPilotBannerCollapsed && (
                  <span className="text-[11px] text-slate-400 font-mono hidden md:inline">
                    {autoPilotStatus && autoPilotStatus.creatorsCount > 0
                      ? `(${autoPilotStatus.creatorsCount} channels • ${autoPilotStatus.syncedTodayTotal} reels synced)`
                      : '(No saved channels)'}
                  </span>
                )}
              </div>
              {!isAutoPilotBannerCollapsed && (
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {autoPilotStatus && autoPilotStatus.creatorsCount > 0
                    ? `${autoPilotStatus.activeCreatorsCount} enabled channel(s) • ${autoPilotStatus.syncedTodayTotal} reel(s) synced today • ${autoPilotStatus.enabled ? 'Check interval: ' + autoPilotStatus.intervalHours + 'h' : 'Manual checks only'}`
                    : 'Add channels you have permission to use. Review new videos in the queue.'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {autoPilotStatus && autoPilotStatus.creatorsCount > 0 && (
              <button
                type="button"
                onClick={handleAutoPilotSyncNow}
                disabled={isAutoPilotSyncing}
                className="titanium-btn-secondary px-2.5 py-1.5 rounded-xl text-xs font-semibold text-cyan-300 hover:text-cyan-200 border-cyan-500/30 flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${isAutoPilotSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isAutoPilotSyncing ? 'Syncing...' : 'Sync Channels'}
                </span>
              </button>
            )}

            {onNavigateToAutoPilot && (
              <button
                type="button"
                onClick={onNavigateToAutoPilot}
                className="titanium-btn-primary px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center space-x-1.5 cursor-pointer shadow-md"
              >
                <span>
                  {autoPilotStatus && autoPilotStatus.creatorsCount > 0
                    ? 'Channels'
                    : 'Auto-Pilot Tab'}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Collapse / Expand Toggle */}
            <button
              type="button"
              onClick={() => setIsAutoPilotBannerCollapsed(!isAutoPilotBannerCollapsed)}
              className="titanium-btn-secondary p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer"
              title={
                isAutoPilotBannerCollapsed
                  ? 'Expand Auto-Pilot Banner'
                  : 'Collapse Auto-Pilot Banner'
              }
            >
              {isAutoPilotBannerCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3 DEDICATED CATEGORY DISPATCHERS: REELS / VIDEOS / IMAGES */}
      {/* ============================================================== */}
      {isDedicatedCategorySection && (
        <div className="space-y-5 animate-in fade-in">
          {/* Main Command Card */}
          <div className="titanium-card rounded-2xl p-5 space-y-4 shadow-xl">
            {/* Top Row: Title, Live Stats, and Category Engine Badge */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div className="flex items-center space-x-3.5">
                <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-slate-200 shadow-sm shrink-0">
                  {sectionMeta.icon}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white tracking-wide">
                      {sectionMeta.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-mono text-[10px] font-semibold">
                      {sectionMeta.badgeText}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{sectionMeta.subtitle}</p>
                </div>
              </div>

              {/* Category Indicator Badge */}
              <div className="flex items-center space-x-2 bg-black/40 px-3 py-1.5 rounded-xl border border-white/[0.08] shrink-0 self-start lg:self-center">
                <span className="text-xs font-mono font-medium text-slate-400">Section Scope:</span>
                <span className="px-2.5 py-0.5 rounded-lg bg-white/[0.08] text-white text-xs font-bold font-mono">
                  {sectionMeta.unit} Pages Only ({currentCategoryPages.length})
                </span>
              </div>
            </div>

            {/* Filter & Selection Control Bar */}
            <div className="space-y-3">
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                {/* Search Input */}
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={multiSearchQuery}
                    onChange={(e) => setMultiSearchQuery(e.target.value)}
                    placeholder={`Search ${sectionMeta.unit} pages by name, ID, or profile...`}
                    className="w-full rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none font-mono bg-black/30 border border-white/[0.08]"
                  />
                  {multiSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setMultiSearchQuery('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Account Profile Filter (if multiple) */}
                {allProfiles.length > 1 && (
                  <select
                    value={selectedProfileFilter}
                    onChange={(e) => setSelectedProfileFilter(e.target.value)}
                    className="rounded-xl px-3 py-2 text-xs text-white bg-black/30 border border-white/[0.08] focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Profiles ({allProfiles.length})</option>
                    {allProfiles.map((prof) => (
                      <option key={prof.id} value={prof.id}>
                        {prof.name}
                      </option>
                    ))}
                  </select>
                )}

                {/* Bulk Select / Deselect Buttons */}
                <div className="flex items-center space-x-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSelectAllInSection}
                    className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs text-slate-200 hover:text-white font-medium cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-slate-400" />
                    <span>Select visible ({displayedPages.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeselectAllInSection}
                    className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white font-medium cursor-pointer"
                  >
                    <span>Deselect visible</span>
                  </button>
                  <span className="px-2.5 py-1 rounded-xl bg-white/[0.05] border border-white/[0.08] text-slate-300 font-mono text-xs font-semibold">
                    {selectedInSectionIds.length} / {currentCategoryPages.length} selected in this
                    category
                  </span>
                </div>
              </div>
            </div>

            {/* Target Pages Matrix for this Category */}
            <div className="pt-2 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {/* Left: Title + Readiness Filter Chips */}
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    {sectionMeta.unit} Target Pages ({displayedPages.length}/{filteredPages.length})
                  </p>

                  <div className="flex items-center space-x-1 pl-1 border-l border-white/[0.08]">
                    {[
                      { key: 'ALL', label: `All (${filteredPages.length})` },
                      {
                        key: 'SELECTED',
                        label: `Selected (${filteredPages.filter((p) => multiSelectedPageIds.includes(p.id)).length})`
                      },
                      {
                        key: 'READY',
                        label: `Ready (${readyPagesCount})`,
                        color: 'text-emerald-400'
                      },
                      {
                        key: 'NO_FOLDER',
                        label: `Missing Folder (${missingFolderPagesCount})`,
                        color: 'text-amber-400'
                      }
                    ].map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setReadinessFilter(chip.key as typeof readinessFilter)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-mono transition-all cursor-pointer ${
                          readinessFilter === chip.key
                            ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40 font-bold'
                            : 'text-slate-400 hover:text-white bg-white/[0.03] border border-transparent'
                        }`}
                      >
                        <span className={chip.color || ''}>{chip.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Right: View Mode Toggle (Compact Row List vs Grid Cards) */}
                <div className="flex items-center space-x-1 bg-black/40 p-0.5 rounded-xl border border-white/[0.08] shrink-0">
                  <button
                    type="button"
                    onClick={() => setPageViewMode('compact')}
                    className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      pageViewMode === 'compact'
                        ? 'titanium-btn-primary text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Compact Row List (High-density, ideal for 100+ pages)"
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Compact List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageViewMode('grid')}
                    className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      pageViewMode === 'grid'
                        ? 'titanium-btn-primary text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Grid Cards View"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Grid Cards</span>
                  </button>
                </div>
              </div>

              {/* View Mode 1: Compact Table List (High Density, Capped at 320px max-height) */}
              {displayedPages.length > 0 && pageViewMode === 'compact' && (
                <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-black/25 shadow-inner">
                  {/* Table Header Row */}
                  <div className="grid grid-cols-12 gap-2 px-3.5 py-2 bg-black/40 border-b border-white/[0.08] text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider select-none items-center">
                    <div className="col-span-4 flex items-center space-x-2">
                      <div
                        onClick={handleToggleSelectAll}
                        className={`w-4 h-4 rounded-md flex items-center justify-center border cursor-pointer text-[10px] font-bold transition-all ${
                          allDisplayedSelected
                            ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                            : 'border-white/[0.2] hover:border-blue-400 text-transparent'
                        }`}
                        title={allDisplayedSelected ? 'Deselect all pages' : 'Select all pages'}
                      >
                        ✓
                      </div>
                      <span>Page &amp; Facebook Profile</span>
                    </div>
                    <div className="col-span-2">Category / Tag</div>
                    <div className="col-span-3">Media Status</div>
                    <div className="col-span-2">Assigned Folder</div>
                    <div className="col-span-1 text-right">Folder</div>
                  </div>

                  {/* Scrollable Rows List */}
                  <div className="max-h-[310px] overflow-y-auto custom-scrollbar divide-y divide-white/[0.04]">
                    {displayedPages.map((page) => {
                      const pageKey = page.id
                      const isSelected = multiSelectedPageIds.includes(pageKey)
                      const configuredFolder = sectionMeta.getFolder(page)
                      const stats = configuredFolder ? folderStats[configuredFolder] : undefined
                      const count = stats && stats.exists ? sectionMeta.getCount(stats) : 0
                      const initials = (page.name || 'FB').slice(0, 2).toUpperCase()

                      return (
                        <div
                          key={pageKey}
                          onClick={() => handleTogglePageSelect(pageKey)}
                          className={`grid grid-cols-12 gap-2 px-3.5 py-2 items-center text-xs transition-colors cursor-pointer select-none group ${
                            isSelected
                              ? 'bg-blue-600/10 hover:bg-blue-600/15 border-l-2 border-blue-500'
                              : 'hover:bg-white/[0.03] border-l-2 border-transparent'
                          }`}
                        >
                          {/* Col 1: Checkbox + Avatar + Name + Account */}
                          <div className="col-span-4 flex items-center space-x-2.5 min-w-0">
                            <div
                              className={`w-4 h-4 rounded-md shrink-0 flex items-center justify-center text-[10px] font-mono font-bold transition-all ${
                                isSelected
                                  ? 'bg-blue-600 border border-blue-500 text-white shadow-sm'
                                  : 'border border-white/[0.2] text-transparent group-hover:border-blue-400'
                              }`}
                            >
                              {isSelected ? '✓' : ''}
                            </div>
                            <div className="w-6 h-6 rounded-lg bg-white/[0.06] border border-white/[0.1] text-slate-300 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                              {initials}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className="font-bold text-white text-xs truncate"
                                title={page.name}
                              >
                                {page.name}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono truncate">
                                {page.profileName || 'Facebook Profile'}
                              </p>
                            </div>
                          </div>

                          {/* Col 2: Category & Instagram */}
                          <div className="col-span-2 flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span className="px-1.5 py-0.2 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono text-[9px] font-semibold">
                              {page.category || 'Reels'}
                            </span>
                            {page.igUsername && (
                              <span
                                className="px-1.5 py-0.2 rounded bg-white/[0.04] text-slate-400 font-mono text-[9px] truncate max-w-[80px]"
                                title={`@${page.igUsername}`}
                              >
                                @{page.igUsername}
                              </span>
                            )}
                          </div>

                          {/* Col 3: Media Readiness Status */}
                          <div className="col-span-3 min-w-0">
                            {configuredFolder ? (
                              !stats ? (
                                <span className="text-[10px] text-slate-500 font-mono">
                                  Checking...
                                </span>
                              ) : !stats.exists ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-300 font-mono text-[10px] font-semibold flex items-center gap-1 w-max">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                  Folder Missing
                                </span>
                              ) : (
                                <span
                                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold flex items-center gap-1 w-max ${
                                    count > 0
                                      ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                                      : 'bg-amber-500/10 border border-amber-500/25 text-amber-300'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${count > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                                  />
                                  {count} {sectionMeta.unit} Ready
                                </span>
                              )
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-slate-400 font-mono text-[10px] flex items-center gap-1 w-max">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                                No Folder Set
                              </span>
                            )}
                          </div>

                          {/* Col 4: Assigned Folder */}
                          <div className="col-span-2 min-w-0">
                            <span
                              className="text-[11px] font-mono text-slate-400 truncate flex items-center gap-1 hover:text-white"
                              title={configuredFolder || 'Folder not set'}
                            >
                              <FolderOpen className="w-3 h-3 text-slate-500 shrink-0" />
                              <span className="truncate">
                                {configuredFolder ? configuredFolder.split('\\').pop() : 'Not Set'}
                              </span>
                            </span>
                          </div>

                          {/* Col 5: Folder Action Button */}
                          <div className="col-span-1 text-right">
                            <button
                              type="button"
                              onClick={(e) => handleQuickSetPageFolder(page.id, e)}
                              title="Assign or change media folder"
                              className="titanium-btn-secondary p-1 rounded-lg text-slate-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
                            >
                              <FolderOpen className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* View Mode 2: Grid Cards (Capped at 320px max-height) */}
              {displayedPages.length > 0 && pageViewMode === 'grid' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[320px] overflow-y-auto custom-scrollbar pr-1">
                  {displayedPages.map((page) => {
                    const pageKey = page.id
                    const isSelected = multiSelectedPageIds.includes(pageKey)
                    const configuredFolder = sectionMeta.getFolder(page)

                    return (
                      <div
                        key={pageKey}
                        onClick={() => handleTogglePageSelect(pageKey)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer select-none space-y-2 group relative ${
                          isSelected
                            ? 'titanium-card-elevated border-[var(--accent-blue-border,rgba(59,130,246,0.4))] shadow-sm'
                            : 'titanium-card border-[var(--border-color,rgba(255,255,255,0.06))] hover:border-[var(--border-active,rgba(255,255,255,0.14))] opacity-80 hover:opacity-100'
                        }`}
                      >
                        {/* Card Header: Checkbox, Name, Profile */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start space-x-2 min-w-0">
                            <div
                              className={`w-4 h-4 rounded-md mt-0.5 shrink-0 flex items-center justify-center text-[10px] font-mono font-bold transition-all ${
                                isSelected
                                  ? 'bg-blue-600 border border-blue-500 text-white shadow-sm'
                                  : 'border border-[var(--border-color,rgba(255,255,255,0.2))] text-transparent group-hover:border-blue-400'
                              }`}
                            >
                              {isSelected ? '✓' : ''}
                            </div>
                            <div className="min-w-0">
                              <h5
                                className="text-xs font-bold text-[var(--text-primary,#ffffff)] truncate"
                                title={page.name}
                              >
                                {page.name}
                              </h5>
                              <p className="text-[10px] text-[var(--text-muted,#64748b)] font-mono truncate">
                                {page.profileName || 'Facebook Profile'}
                              </p>
                            </div>
                          </div>

                          {/* Quick Folder Assign Button */}
                          <button
                            type="button"
                            onClick={(e) => handleQuickSetPageFolder(page.id, e)}
                            title="Change or set dedicated folder for this page"
                            className="titanium-btn-secondary p-1 rounded-lg text-slate-400 hover:text-white shrink-0 cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Category & Instagram Handle */}
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-1.5 py-0.2 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono text-[9px] font-semibold">
                            {page.category || 'Reels'}
                          </span>
                          {page.igUsername && (
                            <span className="px-1.5 py-0.2 rounded bg-white/[0.04] text-slate-400 font-mono text-[9px]">
                              @{page.igUsername}
                            </span>
                          )}
                        </div>

                        {/* Folder Path & Readiness Indicator */}
                        <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between text-[10px] font-mono">
                          <span
                            className="truncate max-w-[110px] text-slate-400 flex items-center gap-1"
                            title={configuredFolder || 'Folder not set'}
                          >
                            <FolderOpen className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">
                              {configuredFolder ? configuredFolder.split('\\').pop() : 'Not Set'}
                            </span>
                          </span>
                          {configuredFolder ? (
                            (() => {
                              const stats = folderStats[configuredFolder]
                              if (!stats) {
                                return <span className="text-slate-500 shrink-0">Checking...</span>
                              }
                              if (!stats.exists) {
                                return (
                                  <span
                                    className="text-rose-400 font-semibold flex items-center gap-1 shrink-0"
                                    title="Configured folder does not exist on disk"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                    Folder Not Found
                                  </span>
                                )
                              }
                              const count = sectionMeta.getCount(stats)
                              return (
                                <span
                                  className={`font-semibold flex items-center gap-1 shrink-0 ${count > 0 ? 'text-emerald-400' : 'text-amber-400'}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${count > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`}
                                  />
                                  {count} {sectionMeta.unit} Ready
                                </span>
                              )
                            })()
                          ) : (
                            <span className="text-amber-400/80 shrink-0 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              No Folder
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Empty State */}
              {displayedPages.length === 0 && (
                <div className="p-8 text-center rounded-xl bg-black/20 border border-white/[0.06] space-y-2">
                  <p className="text-xs font-semibold text-slate-300">
                    {filteredPages.length === 0
                      ? `No pages match your current search or profile filter.`
                      : `No pages match the active "${readinessFilter}" filter chip.`}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {filteredPages.length === 0
                      ? 'Try clearing the search query or selecting "All Profiles" above.'
                      : 'Click "All" above to show all pages in this section.'}
                  </p>
                  {readinessFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setReadinessFilter('ALL')}
                      className="titanium-btn-secondary px-3 py-1 rounded-lg text-xs font-semibold text-blue-300 cursor-pointer mt-2"
                    >
                      Reset Filter to All
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* STEP 2: Dispatch Strategy & Simultaneous Multi-ID Launch Bar */}
          <div className="titanium-card rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <span>Schedule by Page</span>
              </h4>
              <span className="text-[10px] text-slate-400 font-mono">
                Interleaved round-robin execution across profiles
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Upload Interval Dropdown & Custom Cadence Card (NO RANGE SLIDER) */}
              <div className="titanium-card-elevated p-3.5 rounded-xl space-y-2.5 border border-[var(--border-color,rgba(255,255,255,0.1))]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-bold text-[var(--text-primary,#ffffff)]">
                    <Clock className="w-3.5 h-3.5 text-[var(--text-muted,#64748b)]" />
                    <span>Post Cadence &amp; Frequency</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-[var(--accent-blue,#3b82f6)] px-2 py-0.5 rounded-md bg-[var(--accent-blue-bg,rgba(59,130,246,0.12))] border border-[var(--accent-blue-border,rgba(59,130,246,0.25))]">
                    {intervalOption === 'custom'
                      ? `Every ${customIntervalValue} ${customIntervalUnit}`
                      : `Every ${intervalHours} Hours`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Frequency Preset Dropdown */}
                  <div className="flex-1 min-w-[160px]">
                    <select
                      value={intervalOption}
                      onChange={(e) => setIntervalOption(e.target.value)}
                      className="w-full rounded-xl px-3 py-1.5 text-xs text-white bg-black/40 border border-white/[0.1] focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="30m">Every 30 Minutes (Rapid)</option>
                      <option value="1h">Every 1 Hour</option>
                      <option value="2h">Every 2 Hours</option>
                      <option value="3h">Every 3 Hours</option>
                      <option value="4h">Every 4 Hours</option>
                      <option value="5h">Every 5 Hours (Default)</option>
                      <option value="6h">Every 6 Hours</option>
                      <option value="8h">Every 8 Hours</option>
                      <option value="12h">Every 12 Hours (Twice Daily)</option>
                      <option value="24h">Every 24 Hours (Daily)</option>
                      <option value="custom">Custom Cadence...</option>
                    </select>
                  </div>

                  {/* Inline Custom Number + Unit Input when Custom is selected */}
                  {intervalOption === 'custom' && (
                    <div className="flex items-center space-x-1.5 shrink-0 animate-in fade-in duration-150">
                      <input
                        type="number"
                        min="1"
                        max="1440"
                        value={customIntervalValue}
                        onChange={(e) =>
                          setCustomIntervalValue(
                            Math.min(1440, Math.max(1, Math.round(Number(e.target.value))))
                          )
                        }
                        className="w-16 rounded-xl px-2.5 py-1.5 text-xs text-white bg-black/40 border border-white/[0.1] font-mono text-center focus:outline-none focus:border-blue-500"
                        placeholder="Value"
                      />
                      <select
                        value={customIntervalUnit}
                        onChange={(e) =>
                          setCustomIntervalUnit(e.target.value as 'hours' | 'minutes')
                        }
                        className="rounded-xl px-2 py-1.5 text-xs text-white bg-black/40 border border-white/[0.1] focus:outline-none cursor-pointer"
                      >
                        <option value="hours">Hours</option>
                        <option value="minutes">Minutes</option>
                      </select>
                    </div>
                  )}

                  {/* Quick Preset Buttons */}
                  <div className="flex items-center space-x-1 shrink-0">
                    {[
                      { key: '1h', label: '1h' },
                      { key: '2h', label: '2h' },
                      { key: '4h', label: '4h' },
                      { key: '6h', label: '6h' },
                      { key: '12h', label: '12h' },
                      { key: 'custom', label: 'Custom' }
                    ].map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => setIntervalOption(btn.key)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono cursor-pointer transition-all ${
                          intervalOption === btn.key
                            ? 'bg-[var(--accent-blue-bg,rgba(59,130,246,0.2))] text-[var(--accent-blue,#3b82f6)] border border-[var(--accent-blue-border,rgba(59,130,246,0.35))] font-bold shadow-sm'
                            : 'text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] bg-[var(--card-inner-bg,#0a0c13)] border border-[var(--border-subtle,rgba(255,255,255,0.06))]'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Estimated Batch Duration Badge */}
            {selectedInSectionIds.length > 0 &&
              (() => {
                const counts = selectedInSectionIds.map((pageId) => {
                  const page = allFlattenedPages.find((p) => p.id === pageId)
                  if (!page) return 0
                  const folder = sectionMeta.getFolder(page)
                  if (!folder) return 0
                  const stats = folderStats[folder]
                  return stats?.exists ? sectionMeta.getCount(stats) : 0
                })
                const estimatedTotalPosts = counts.reduce((a, b) => a + b, 0)
                const minutes = Math.round(Math.max(...counts) * intervalHours * 60)
                const estimatedScheduleText = `${Math.floor(minutes / 60)}h ${minutes % 60}m`

                return (
                  <div className="p-3 rounded-xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-transparent border border-blue-500/20 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-blue-300">
                    <div className="flex items-center space-x-2">
                      <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>
                        Estimated Schedule:{' '}
                        <strong className="text-white font-bold">{estimatedScheduleText}</strong>{' '}
                        (Total {estimatedTotalPosts} {sectionMeta.unit} across{' '}
                        {selectedInSectionIds.length} Pages)
                      </span>
                    </div>
                    <span className="text-[10px] text-blue-400/80">
                      Per Page: one post every {Math.round(intervalHours * 60)} min
                    </span>
                  </div>
                )
              })()}

            {/* Launch Action Hub */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleGenerateMultiBatch}
                disabled={isMultiScanning || selectedInSectionIds.length === 0}
                className="titanium-btn-primary w-full py-3.5 rounded-xl text-white text-xs font-semibold shadow-md cursor-pointer disabled:opacity-40 flex items-center justify-center space-x-2.5 transition-all"
              >
                <Zap className="w-4 h-4 text-slate-200" />
                <span className="tracking-wide">
                  {isMultiScanning
                    ? `Scanning ${sectionMeta.unit} Folders for All Pages...`
                    : `Scan Media & Preview (${selectedInSectionIds.length} Pages)`}
                </span>
              </button>
            </div>
          </div>

          {/* Batch Preview & Direct Launch Section */}
          {multiBatchPreview.length > 0 && (
            <div className="titanium-card rounded-2xl p-5 space-y-4 shadow-2xl animate-in fade-in">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400" />
                    <span>
                      {multiBatchPreview.length} Posts Generated Across{' '}
                      {new Set(multiBatchPreview.map((row) => row.targetPageId)).size} Pages
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Review each Page and caption. The first post is scheduled one interval from now.
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  {multiBatchPreview.some((p) => p.isDuplicate) && (
                    <button
                      type="button"
                      onClick={handleRemoveDuplicates}
                      className="theme-btn-warning px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-white" />
                      <span>
                        Remove Duplicates ({multiBatchPreview.filter((p) => p.isDuplicate).length})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAddMultiBatchToQueue(false)}
                    className="titanium-btn-secondary px-4 py-2 rounded-xl text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Add All to Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddMultiBatchToQueue(true)}
                    className="titanium-btn-primary flex items-center space-x-1.5 px-5 py-2 rounded-xl text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Add &amp; Review Start</span>
                  </button>
                </div>
              </div>

              {/* Breakdown Preview */}
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {multiBatchPreview.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-black/40 border border-white/[0.06] text-xs"
                  >
                    <div className="truncate max-w-[360px]">
                      <span className="font-bold text-white truncate">
                        #{idx + 1} {item.caption}
                      </span>
                      <p className="text-[11px] text-slate-400 font-mono mt-0.5">{item.fileName}</p>
                    </div>
                    <div className="flex items-center space-x-2 flex-none">
                      {item.isDuplicate && (
                        <span
                          title={item.duplicateWarning}
                          className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono text-[10px] flex items-center gap-1 font-bold"
                        >
                          <AlertTriangle className="w-3 h-3 text-amber-400" />
                          <span>DUPLICATE</span>
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300 font-mono text-[11px] flex items-center gap-1">
                        <FileText className="w-3 h-3 text-slate-400" />
                        <span>{item.targetPageName}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-slate-300 font-mono text-[11px]">
                        {item.postType === 'video'
                          ? 'Video'
                          : item.postType === 'image'
                            ? 'Photo'
                            : 'Reel'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. MANUAL COMPOSER */}
      {/* ============================================================== */}
      {activeTab === 'manual' && (
        <div className="titanium-card rounded-2xl p-6 space-y-5 shadow-lg">
          <div>
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
              1. Select Facebook Page
            </label>
            <select
              value={activeManualPageId}
              onChange={(e) => setManualSelectedPageId(e.target.value)}
              className="w-full rounded-xl px-4 py-2.5 text-sm text-white font-semibold focus:outline-none cursor-pointer bg-black/40 border border-white/[0.08]"
            >
              <option value="">Choose a Page…</option>
              {allFlattenedPages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.profileName} · {p.pageId}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-white/[0.06]">
            <button
              onClick={() => {
                setManualType('reel')
                setSelectedVideos([])
              }}
              className={`py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                manualType === 'reel'
                  ? 'titanium-card-elevated text-white border-white/[0.18] shadow-sm'
                  : 'titanium-btn-secondary text-slate-400 hover:text-white'
              }`}
            >
              Reel
            </button>
            <button
              onClick={() => {
                setManualType('video')
                setSelectedVideos([])
              }}
              className={`py-2 rounded-xl text-xs font-medium cursor-pointer ${manualType === 'video' ? 'titanium-card-elevated text-white' : 'titanium-btn-secondary text-slate-400'}`}
            >
              Video
            </button>
            <button
              onClick={() => {
                setManualType('image')
                setSelectedVideos([])
              }}
              className={`py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                manualType === 'image'
                  ? 'titanium-card-elevated text-white border-white/[0.18] shadow-sm'
                  : 'titanium-btn-secondary text-slate-400 hover:text-white'
              }`}
            >
              Photo
            </button>
            <button
              onClick={() => {
                setManualType('text')
                setSelectedVideos([])
              }}
              className={`py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                manualType === 'text'
                  ? 'titanium-card-elevated text-white border-white/[0.18] shadow-sm'
                  : 'titanium-btn-secondary text-slate-400 hover:text-white'
              }`}
            >
              Text Post
            </button>
          </div>

          {manualType !== 'text' && (
            <div
              onClick={() => handleSelectManualFiles(manualType === 'image')}
              className="border-2 border-dashed border-slate-700 hover:border-blue-500 bg-slate-800/40 rounded-2xl p-6 text-center cursor-pointer transition-all"
            >
              <p className="text-xs font-semibold text-white">
                {selectedVideos.length > 0
                  ? `${selectedVideos.length} file(s) • one draft per file. Click to add more.`
                  : `Click to Select ${manualType === 'image' ? 'Photo' : 'Video'}`}
              </p>
              {selectedVideos.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  title="Remove from selection"
                  className="block text-xs mt-1 max-w-full truncate"
                  onClick={(event) => {
                    event.stopPropagation()
                    setSelectedVideos((prev) => prev.filter((p) => p.id !== row.id))
                  }}
                >
                  {row.fileName} ×
                </button>
              ))}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">Caption / Description</label>
              <span
                className={`text-[10px] font-mono ${caption.length > 2200 ? 'text-rose-400 font-bold' : 'text-slate-400'}`}
              >
                {caption.length.toLocaleString()} / 2,200 chars
              </span>
            </div>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write post caption..."
              rows={3}
              className="w-full bg-black/40 border border-white/[0.08] focus:border-white/[0.2] rounded-xl p-3 text-xs text-white focus:outline-none"
            />
          </div>

          <button
            onClick={handleAddManualToQueue}
            className="titanium-btn-primary w-full py-3 rounded-xl text-white text-xs font-bold shadow-md cursor-pointer"
          >
            Add local draft to queue
          </button>
        </div>
      )}
    </div>
  )
}
