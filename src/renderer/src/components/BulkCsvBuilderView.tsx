import React, { useState, useEffect } from 'react'
import {
  FileSpreadsheet,
  FolderOpen,
  Download,
  Upload,
  Play,
  Trash2,
  Sparkles,
  FileVideo,
  FileText,
  Image as ImageIcon,
  Clock,
  Send
} from 'lucide-react'
import { BulkCampaignRow, FacebookPage, PublishMode, ReelPost } from '../../../shared/types'
import { campaignTime, scheduleInput } from '../../../shared/schedule-input'
import { ConfirmModal } from './ConfirmModal'

interface BulkCsvBuilderViewProps {
  onQueued: (items: ReelPost[]) => void
  onNavigateToQueue?: () => void
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void
}

const formatLocalDateForInput = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  const year = d.getFullYear()
  const month = pad(d.getMonth() + 1)
  const day = pad(d.getDate())
  const hours = pad(d.getHours())
  const minutes = pad(d.getMinutes())
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export const BulkCsvBuilderView: React.FC<BulkCsvBuilderViewProps> = ({
  onQueued,
  onNavigateToQueue,
  showToast
}) => {
  const [rows, setRows] = useState<BulkCampaignRow[]>([])
  const [allPages, setAllPages] = useState<
    (FacebookPage & { profileId: string; profileName: string })[]
  >([])
  const saving = React.useRef(false)
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)

  // Bulk Apply Tools State
  const [templateCaption, setTemplateCaption] = useState('{filename}')
  const [bulkTags, setBulkTags] = useState('')
  const [bulkPageId, setBulkPageId] = useState<string>('')
  const [bulkPublishMode, setBulkPublishMode] = useState<PublishMode>('draft')
  const bulkCrossPost = false

  // Auto Schedule Calculator State
  const [scheduleStartDate, setScheduleStartDate] = useState(() => {
    const d = new Date()
    d.setHours(d.getHours() + 1, 0, 0, 0)
    return formatLocalDateForInput(d)
  })
  const [scheduleIntervalHours, setScheduleIntervalHours] = useState(4)

  // Load profiles and pages
  useEffect(() => {
    const load = async () => {
      try {
        if (window.api?.getProfiles) {
          const profs = await window.api.getProfiles()
          const pages = (profs || []).flatMap((p) =>
            (p.pages || [])
              .filter((pg) => pg.isEnabled !== false)
              .map((pg) => ({ ...pg, profileId: p.id, profileName: p.name }))
          )
          setAllPages(pages)
        }
      } catch (e) {
        console.error(e)
      }
    }
    void load()
    return window.api.onAccountUpdated(() => void load())
  }, [onQueued])

  const scheduledCount = rows.filter((row) => row.publishMode === 'schedule').length
  const newTime = (index: number) =>
    campaignTime(scheduleStartDate, scheduleIntervalHours, scheduledCount + index)

  const handleSelectFolder = async (kind: 'reel' | 'image' | 'text') => {
    try {
      if (window.api?.selectFolder) {
        const folder =
          kind === 'text' ? await window.api.selectTitlesFile() : await window.api.selectFolder()
        if (!folder) return

        showToast('Reading campaign items…', 'info')
        // Automatically generate rows from folder
        const selectedPage = allPages.find((p) => p.pageId === bulkPageId || p.id === bulkPageId)

        // Load folder files
        const generate =
          kind === 'text'
            ? window.api.generateTextPosts
            : kind === 'image'
              ? window.api.generateImagesFromFolder
              : window.api.generateBatchFromFolder
        const batchPosts = await generate({
          videoFolder: kind === 'reel' ? folder : undefined,
          imageFolder: kind === 'image' ? folder : undefined,
          titlesFile: kind === 'text' ? folder : '',
          intervalHours: scheduleIntervalHours,
          startDateTime: scheduleStartDate,
          crossPostToInstagram: bulkCrossPost,
          shareToStory: false,
          closedCaptions: true,
          targetPageId: selectedPage?.pageId || selectedPage?.id,
          targetPageName: selectedPage?.name
        })

        if (batchPosts && batchPosts.length > 0) {
          const newRows: BulkCampaignRow[] = batchPosts.map((p, idx) => {
            return {
              id: `row_${Date.now()}_${idx}`,
              filePath: p.videoPath || p.imagePaths?.[0] || '',
              fileName: p.fileName,
              fileSize: p.fileSize,
              caption: p.caption || p.fileName.replace(/\.[^/.]+$/, ''),
              hashtags: p.hashtags || [],
              tags: p.tags || [],
              targetPageId: selectedPage?.pageId || selectedPage?.id,
              targetPageName: selectedPage?.name,
              targetProfileId: selectedPage?.profileId,
              crossPostToInstagram: bulkCrossPost,
              publishMode: bulkPublishMode,
              scheduleDateTime: newTime(idx),
              postType: kind
            }
          })

          setRows((prev) => [...prev, ...newRows])
          showToast(`Loaded ${newRows.length} rows into the campaign table.`, 'success')
        }
      }
    } catch (err) {
      showToast(`Import failed: ${err instanceof Error ? err.message : String(err)}`, 'error')
    }
  }

  // 2. Select Individual Videos / Images
  const handleSelectFiles = async (isImg: boolean) => {
    try {
      const items = isImg ? await window.api?.selectImages() : await window.api?.selectVideos()

      if (items && items.length > 0) {
        const selectedPage = allPages.find((p) => p.pageId === bulkPageId || p.id === bulkPageId)
        const newRows: BulkCampaignRow[] = items.map((p, idx) => {
          return {
            id: `row_${Date.now()}_${idx}`,
            filePath: p.videoPath || (p.imagePaths && p.imagePaths[0]) || '',
            fileName: p.fileName,
            fileSize: p.fileSize,
            caption: p.caption || p.fileName.replace(/\.[^/.]+$/, ''),
            hashtags: [],
            tags: isImg ? ['Images'] : ['Reels'],
            targetPageId: selectedPage?.pageId || selectedPage?.id,
            targetPageName: selectedPage?.name,
            targetProfileId: selectedPage?.profileId,
            crossPostToInstagram: bulkCrossPost,
            publishMode: bulkPublishMode,
            scheduleDateTime: newTime(idx),
            postType: isImg ? 'image' : 'reel'
          }
        })

        setRows((prev) => [...prev, ...newRows])
        showToast(`Added ${newRows.length} file(s) to campaign table!`, 'success')
      }
    } catch {
      showToast('Error selecting files', 'error')
    }
  }

  // 3. Apply Caption Template to All Rows
  const handleApplyCaptionTemplate = () => {
    if (rows.length === 0) return
    const updated = rows.map((r, idx) => {
      const cleanFileName = r.fileName.replace(/\.[^/.]+$/, '')
      const newCaption = templateCaption
        .replace(/\{filename\}/gi, cleanFileName)
        .replace(/\{title\}/gi, cleanFileName)
        .replace(/\{index\}/gi, String(idx + 1))
        .replace(/\{number\}/gi, String(idx + 1))

      const tagArray = bulkTags
        .split(/[\s,]+/)
        .map((t) => t.replace('#', '').trim())
        .filter(Boolean)

      return {
        ...r,
        caption: newCaption,
        hashtags: tagArray.length > 0 ? tagArray : r.hashtags
      }
    })

    setRows(updated)
    showToast(`Template applied to all ${rows.length} rows!`, 'success')
  }

  // 4. Auto-Calculate Sequential Schedule Dates
  const handleAutoCalculateDates = () => {
    if (rows.length === 0) return
    const startMs = new Date(scheduleStartDate).getTime()
    if (!scheduledCount) {
      showToast('Set at least one row to Schedule first.', 'info')
      return
    }
    if (
      startMs <= Date.now() ||
      !campaignTime(scheduleStartDate, scheduleIntervalHours, scheduledCount - 1)
    ) {
      showToast('Choose a future local start and a whole interval from 1 to 72 hours.', 'error')
      return
    }

    let idx = 0
    const updated = rows.map((r) => {
      if (r.publishMode !== 'schedule') return r
      return {
        ...r,
        scheduleDateTime: campaignTime(scheduleStartDate, scheduleIntervalHours, idx++)
      }
    })

    setRows(updated)
    showToast('Updated times for scheduled rows only.', 'success')
  }

  // 5. Bulk Assign Target Page
  const handleApplyTargetPage = () => {
    const selectedPage = allPages.find((p) => p.pageId === bulkPageId || p.id === bulkPageId)
    if (!selectedPage) return showToast('Choose a Page first.', 'error')

    if (rows.length === 0) {
      showToast('No rows to update', 'info')
      return
    }

    const updated = rows.map((r) => ({
      ...r,
      targetPageId: selectedPage.pageId || selectedPage.id,
      targetPageName: selectedPage.name,
      targetProfileId: selectedPage.profileId
    }))

    setRows(updated)
    showToast(`Assigned "${selectedPage.name}" to all ${rows.length} rows!`, 'success')
  }

  // 6. Bulk Apply Mode and Cross-Posting
  const handleApplyModeAndCrossPost = () => {
    if (rows.length === 0) {
      showToast('No rows to update', 'info')
      return
    }

    const updated = rows.map((r) => ({
      ...r,
      publishMode: bulkPublishMode,
      crossPostToInstagram: bulkCrossPost
    }))

    setRows(updated)
    showToast('Applied ' + bulkPublishMode + ' to all rows. Instagram options cleared.', 'success')
  }

  // 7. Export Campaign to CSV
  const handleExportCsv = async () => {
    if (rows.length === 0) {
      showToast('No campaign data to export', 'error')
      return
    }

    try {
      if (window.api?.exportCampaignCsv) {
        const success = await window.api.exportCampaignCsv(rows)
        if (success) {
          showToast('Campaign exported to CSV successfully!', 'success')
        } else {
          showToast('Export cancelled or file unavailable.', 'info')
        }
      }
    } catch {
      showToast('Failed to export CSV', 'error')
    }
  }

  // 7. Import Campaign from CSV
  const handleImportCsv = async () => {
    try {
      if (window.api?.importCampaignCsv) {
        if (rows.length && !window.confirm('Replace this table with the imported CSV?')) return
        const imported = await window.api.importCampaignCsv()
        if (imported && imported.length > 0) {
          setRows(imported)
          showToast(`Imported ${imported.length} rows from CSV!`, 'success')
        }
      }
    } catch (e) {
      showToast(String(e), 'error')
    }
  }

  // A renamed, disabled or moved Page must be selected again before saving the batch.
  const destinations = new Map(
    allPages.flatMap((pg) => [pg.pageId || pg.id, pg.id].map((id) => [id, pg] as const))
  )
  const destination = (row: BulkCampaignRow) => {
    const page = destinations.get(row.targetPageId || '')
    if (
      !page ||
      (row.targetProfileId && row.targetProfileId !== page.profileId) ||
      (row.targetPageName && row.targetPageName !== page.name)
    )
      return undefined
    return page.pageId || page.id
  }

  const handlePushToQueue = async (startImmediately = false) => {
    if (rows.length === 0) {
      showToast('No rows in campaign to queue.', 'error')
      return
    }

    if (rows.some((row) => row.crossPostToInstagram)) {
      showToast(
        'Instagram cross-posting is unavailable. Apply a mode to all rows to clear it.',
        'error'
      )
      return
    }
    const invalid = rows.findIndex((row) => !destination(row))
    if (invalid >= 0) {
      showToast(`Row ${invalid + 1}: select an enabled Page and check the profile.`, 'error')
      return
    }
    if (saving.current) return
    saving.current = true
    try {
      if (window.api?.saveCampaignAndQueue) {
        const count = rows.length
        onQueued(await window.api.saveCampaignAndQueue(rows, startImmediately))
        setRows([])
        showToast(`Added ${count} posts to the Automation Queue! Opening Queue...`, 'success')
        if (onNavigateToQueue) {
          setTimeout(() => {
            onNavigateToQueue()
          }, 500)
        }
      }
    } catch (e) {
      showToast(String(e), 'error')
    } finally {
      saving.current = false
    }
  }

  // Row update helpers
  const handleUpdateRow = (id: string, updates: Partial<BulkCampaignRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)))
  }

  const handleDeleteRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  const handleClearAll = () => {
    setIsClearConfirmOpen(true)
  }

  return (
    <div className="w-full max-w-[1800px] mx-auto p-4 lg:p-6 space-y-6">
      {/* Header Banner */}
      <div className="titanium-card rounded-2xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-slate-200 shadow-sm">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white tracking-wide">
              Bulk CSV Campaign Builder &amp; Importer
            </h2>
            <p className="text-xs text-slate-400">
              Prepare captions, select Pages and review local schedules. Export a CSV to keep an
              editable copy.
            </p>
          </div>
        </div>

        {/* Action Button Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleImportCsv}
            className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            title="Import an existing .csv campaign spreadsheet"
          >
            <Upload className="w-3.5 h-3.5 text-slate-400" />
            <span>Import CSV</span>
          </button>

          <button
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white cursor-pointer disabled:opacity-40"
            title="Save campaign as .csv file for archiving or sharing"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => handlePushToQueue(false)}
            disabled={rows.length === 0}
            className="titanium-btn-secondary flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-200 hover:text-white cursor-pointer disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5 text-slate-400" />
            <span>Queue ({rows.length})</span>
          </button>

          <button
            onClick={() => handlePushToQueue(true)}
            disabled={rows.length === 0}
            className="titanium-btn-primary flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Queue &amp; Review Start</span>
          </button>
        </div>
      </div>

      {/* Media Loader Card */}
      <div className="titanium-card rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['reel', 'image', 'text'] as const).map((kind) => (
            <button
              key={kind}
              onClick={() => handleSelectFolder(kind)}
              className="titanium-btn-primary flex items-center space-x-2 px-3.5 py-2 rounded-xl text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-slate-300" />
              <span>
                {kind === 'text' ? 'Text file' : kind === 'image' ? 'Image folder' : 'Reel folder'}
              </span>
            </button>
          ))}

          <button
            onClick={() => handleSelectFiles(false)}
            className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-2 rounded-xl text-slate-300 hover:text-white text-xs font-medium cursor-pointer"
          >
            <FileVideo className="w-3.5 h-3.5 text-slate-400" />
            <span>+ Add Videos</span>
          </button>

          <button
            onClick={() => handleSelectFiles(true)}
            className="titanium-btn-secondary flex items-center space-x-1.5 px-3 py-2 rounded-xl text-slate-300 hover:text-white text-xs font-medium cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
            <span>+ Add Images</span>
          </button>
        </div>

        <div className="flex items-center space-x-3 text-xs text-slate-400 font-mono">
          <span>
            Total Items: <strong className="text-white">{rows.length}</strong>
          </span>
          <span>•</span>
          <span>
            Reels:{' '}
            <strong className="text-slate-200">
              {rows.filter((r) => r.postType === 'reel').length}
            </strong>
          </span>
          <span>•</span>
          <span>
            Photos:{' '}
            <strong className="text-slate-200">
              {rows.filter((r) => r.postType === 'image').length}
            </strong>
          </span>
          {rows.length > 0 && (
            <>
              <span>•</span>
              <button
                onClick={handleClearAll}
                className="text-red-400 hover:underline cursor-pointer"
              >
                Clear Table
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bulk Transformation & Schedule Magic Box */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Box A: Caption & Hashtag Template */}
        <div className="titanium-card rounded-2xl p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-slate-400" />
              <span>1. Bulk Caption &amp; Hashtag Template</span>
            </h3>
            <span className="text-[10px] text-slate-500 font-mono">
              Variables: {'{filename}'}, {'{index}'}
            </span>
          </div>

          <div className="space-y-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Caption Template
              </label>
              <input
                type="text"
                value={templateCaption}
                onChange={(e) => setTemplateCaption(e.target.value)}
                placeholder="{filename} - Best Moments #viral"
                className="w-full rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Bulk Hashtags (comma separated)
              </label>
              <input
                type="text"
                value={bulkTags}
                onChange={(e) => setBulkTags(e.target.value)}
                placeholder="viral, reels, fb, gaming"
                className="w-full rounded-xl px-3 py-2 text-xs text-white focus:outline-none font-mono"
              />
            </div>

            <button
              onClick={handleApplyCaptionTemplate}
              disabled={rows.length === 0}
              className="titanium-btn-secondary w-full py-2 rounded-xl text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-40 transition-all"
            >
              Apply Template to All {rows.length} Rows
            </button>
          </div>
        </div>

        {/* Box B: Auto-Schedule Calculator & Page Target */}
        <div className="titanium-card rounded-2xl p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
            <h3 className="text-xs font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>2. Auto-Schedule &amp; Page Allocator</span>
            </h3>
            <span className="text-[10px] text-slate-500 font-mono">Sequential intervals</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Start Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={scheduleStartDate}
                onChange={(e) => setScheduleStartDate(e.target.value)}
                className="w-full rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Interval (Hours)
              </label>
              <input
                type="number"
                min="1"
                max="72"
                value={scheduleIntervalHours}
                onChange={(e) => setScheduleIntervalHours(Number(e.target.value))}
                className="w-full rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Target Page
              </label>
              <select
                value={bulkPageId}
                onChange={(e) => setBulkPageId(e.target.value)}
                className="w-full rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="">Choose a Page…</option>
                {allPages.map((pg) => (
                  <option key={pg.id || pg.pageId} value={pg.pageId || pg.id}>
                    {pg.name} ({pg.profileName}) · {pg.pageId}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-1.5">
              <button
                onClick={handleApplyTargetPage}
                disabled={rows.length === 0}
                className="titanium-btn-secondary flex-1 py-1.5 rounded-xl text-slate-300 text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                Set Page
              </button>
              <button
                onClick={handleAutoCalculateDates}
                disabled={rows.length === 0}
                className="titanium-btn-primary flex-1 py-1.5 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-40 shadow-sm"
              >
                Auto-Date
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center space-x-2">
              <div className="flex-1">
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Mode</label>
                <select
                  value={bulkPublishMode}
                  onChange={(e) => setBulkPublishMode(e.target.value as PublishMode)}
                  className="w-full rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="schedule">Schedule</option>
                  <option value="now">On authorized start</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            <div className="flex items-end">
              <button
                onClick={handleApplyModeAndCrossPost}
                disabled={rows.length === 0}
                className="titanium-btn-secondary w-full py-1.5 rounded-xl text-slate-300 text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                Apply Mode to All
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Spreadsheet Table View */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <span>Campaign Items Grid ({rows.length})</span>
          </h3>
          <span className="text-xs text-slate-400">Inline editable fields</span>
        </div>

        {rows.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <FileSpreadsheet className="w-12 h-12 text-slate-700 mx-auto" />
            <h4 className="text-base font-semibold text-white">Campaign Table is Empty</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Choose a folder, text file or individual media files above to populate your bulk
              campaign matrix.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-950 text-slate-400 sticky top-0 z-10 border-b border-slate-800 select-none">
                <tr>
                  <th className="p-3 w-12 text-center">#</th>
                  <th className="p-3 w-48">Media File</th>
                  <th className="p-3 min-w-[240px]">Caption &amp; Hashtags</th>
                  <th className="p-3 w-40">Target Page</th>
                  <th className="p-3 w-44">Schedule Date/Time</th>

                  <th className="p-3 w-24 text-center">Mode</th>
                  <th className="p-3 w-12 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="p-3 text-center text-slate-500 font-mono font-bold">
                      {idx + 1}
                    </td>

                    <td className="p-3">
                      <div className="flex items-center space-x-2 truncate">
                        {row.postType === 'image' ? (
                          <ImageIcon className="w-3.5 h-3.5 text-slate-400 flex-none" />
                        ) : row.postType === 'text' ? (
                          <FileText className="w-3.5 h-3.5 text-slate-400 flex-none" />
                        ) : (
                          <FileVideo className="w-3.5 h-3.5 text-slate-400 flex-none" />
                        )}
                        <span
                          className="text-slate-200 font-semibold truncate max-w-[150px]"
                          title={row.fileName}
                        >
                          {row.fileName}
                        </span>
                      </div>
                      {row.postType === 'video' || row.postType === 'reel' ? (
                        <select
                          aria-label="Video type"
                          className="bg-slate-800 text-xs rounded px-2 text-white"
                          value={row.postType}
                          onChange={(e) =>
                            handleUpdateRow(row.id, {
                              postType: e.target.value as 'video' | 'reel'
                            })
                          }
                        >
                          <option value="reel">Reel</option>
                          <option value="video">Video</option>
                        </select>
                      ) : (
                        <span className="text-xs capitalize">{row.postType}</span>
                      )}
                      {row.postType !== 'text' && (
                        <span className="text-[10px] text-slate-400 font-mono ml-2">
                          {(row.fileSize / (1024 * 1024)).toFixed(1)} MB
                        </span>
                      )}
                    </td>

                    <td className="p-3 space-y-1">
                      <textarea
                        rows={2}
                        value={row.caption}
                        onChange={(e) => handleUpdateRow(row.id, { caption: e.target.value })}
                        className="w-full bg-slate-800/90 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                      />
                      <input
                        type="text"
                        defaultValue={(row.hashtags || []).map((h) => '#' + h).join(' ')}
                        key={row.hashtags.join(' ')}
                        onBlur={(e) => {
                          const tokens = e.target.value
                            .split(/[\s,]+/)
                            .map((t) => t.replace('#', '').trim())
                            .filter(Boolean)
                          handleUpdateRow(row.id, { hashtags: tokens })
                        }}
                        placeholder="#hashtags"
                        className="w-full bg-slate-900 border border-slate-700/50 rounded px-2 py-0.5 text-[11px] text-indigo-300 focus:outline-none"
                      />
                    </td>

                    <td className="p-3">
                      <select
                        aria-label={`Target Page, row ${idx + 1}`}
                        value={destination(row) || ''}
                        onChange={(e) => {
                          const pg = allPages.find(
                            (p) => p.pageId === e.target.value || p.id === e.target.value
                          )
                          handleUpdateRow(row.id, {
                            targetPageId: e.target.value,
                            targetPageName: pg?.name,
                            targetProfileId: pg?.profileId
                          })
                        }}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                      >
                        <option value="">
                          {row.targetPageId && !destination(row)
                            ? `Reselect Page ${row.targetPageId}`
                            : 'Select a Page…'}
                        </option>
                        {allPages.map((pg) => (
                          <option key={pg.id || pg.pageId} value={pg.pageId || pg.id}>
                            {pg.name} · {pg.profileName} · {pg.pageId}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-3">
                      <input
                        type="datetime-local"
                        step="any"
                        value={scheduleInput(row.scheduleDateTime)}
                        onChange={(e) =>
                          handleUpdateRow(row.id, { scheduleDateTime: e.target.value })
                        }
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                      />
                    </td>

                    <td className="p-3 text-center">
                      <select
                        value={row.publishMode || 'schedule'}
                        onChange={(e) =>
                          handleUpdateRow(row.id, { publishMode: e.target.value as PublishMode })
                        }
                        className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none"
                      >
                        <option value="schedule">Schedule</option>
                        <option value="now">On authorized start</option>
                        <option value="draft">Draft</option>
                      </select>
                    </td>

                    <td className="p-3 text-center">
                      <button
                        onClick={() => handleDeleteRow(row.id)}
                        className="text-slate-500 hover:text-red-400 p-1 transition-all cursor-pointer rounded"
                        title="Delete row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={isClearConfirmOpen}
        title="Clear Campaign Table?"
        message="Are you sure you want to clear all loaded rows from the campaign table?"
        confirmText="Clear All"
        cancelText="Cancel"
        isDanger={true}
        onConfirm={() => {
          setIsClearConfirmOpen(false)
          setRows([])
          showToast('Campaign table cleared', 'info')
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
    </div>
  )
}
