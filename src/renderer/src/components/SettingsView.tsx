import React, { useState, useEffect } from 'react'
import {
  Save,
  FolderOpen,
  Trash2,
  Bell,
  Zap,
  Upload,
  Download,
  Send,
  Loader2,
  Settings,
  HardDrive
} from 'lucide-react'
import {
  AppSettings,
  DetectedBrowser,
  FacebookProfile,
  WatchedFolderConfig
} from '../../../shared/types'
import { ConfirmModal } from './ConfirmModal'
import { BrowserPicker } from './BrowserPicker'

interface SettingsViewProps {
  active: boolean
  onBrowserDetected: (browser: DetectedBrowser | null) => void
  profiles: FacebookProfile[]
  settings: AppSettings
  onSaveSettings: (settings: Partial<AppSettings>) => Promise<boolean>
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void
}

type TabType = 'autopilot' | 'alerts' | 'storage'

function reloadWorkspace(): void {
  try {
    localStorage.removeItem('studio_selected_pages')
  } catch {
    // The database has already changed. A blocked local cache must not prevent reload.
  }
  window.location.reload()
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  active,
  onBrowserDetected,
  profiles,
  settings,
  onSaveSettings,
  showToast
}) => {
  const [edits, setEdits] = useState<Partial<AppSettings>>({})
  const formData = { ...settings, ...edits }
  const update = (values: Partial<AppSettings>): void => {
    setEdits((current) => {
      const next = { ...current, ...values }
      for (const key of Object.keys(values) as (keyof AppSettings)[]) {
        if (next[key] === settings[key]) delete next[key]
      }
      return next
    })
  }
  const watched = formData.watchedFolders || []
  const folders = profiles.flatMap((p) => p.pages.filter((page) => page.videoFolder))
  const selectFolders = (watchedFolders: WatchedFolderConfig[]): void =>
    update({ watchedFolders, autoWatchFoldersEnabled: watchedFolders.length > 0 })
  const [busy, setBusy] = useState(false)
  const [activeTab, setActiveTab] = useState<TabType>('autopilot')
  const [dataPath, setDataPath] = useState<string>('')

  // Test states
  const [isTestingDiscord, setIsTestingDiscord] = useState(false)
  const [isTestingTelegram, setIsTestingTelegram] = useState(false)
  const [isExportingZip, setIsExportingZip] = useState(false)
  const [isRestoringZip, setIsRestoringZip] = useState(false)
  const [isCleaningStorage, setIsCleaningStorage] = useState(false)
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false)

  useEffect(() => {
    const loadDataPath = async () => {
      try {
        if (window.api?.getDataPath) {
          const p = await window.api.getDataPath()
          setDataPath(p)
        }
      } catch {}
    }
    loadDataPath()
  }, [])

  const handleSave = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (await onSaveSettings(edits)) {
        setEdits((current) => {
          const remaining = { ...current }
          for (const key of Object.keys(edits) as (keyof AppSettings)[]) {
            if (current[key] === edits[key]) delete remaining[key]
          }
          return remaining
        })
      }
    } finally {
      setBusy(false)
    }
  }

  const handleOpenDataFolder = async () => {
    try {
      if (window.api?.openDataFolder) {
        await window.api.openDataFolder()
      }
    } catch (e) {
      if (showToast)
        showToast(
          `Could not open Data folder: ${e instanceof Error ? e.message : String(e)}`,
          'error'
        )
    }
  }

  const handleTestDiscord = async () => {
    if (!formData.discordWebhookUrl) {
      if (showToast) showToast('Please enter a Discord Webhook URL first.', 'error')
      return
    }
    setIsTestingDiscord(true)
    try {
      if (window.api?.testDiscordWebhook) {
        const ok = await window.api.testDiscordWebhook(formData.discordWebhookUrl)
        if (ok.success) {
          if (showToast) showToast('Test notification sent to Discord!', 'success')
        } else {
          if (showToast) showToast('Failed to send Discord test message.', 'error')
        }
      }
    } catch (e) {
      if (showToast)
        showToast(`Discord test failed: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsTestingDiscord(false)
    }
  }

  const handleTestTelegram = async () => {
    if (!formData.telegramBotToken || !formData.telegramChatId) {
      if (showToast) showToast('Please enter both Telegram Bot Token and Chat ID.', 'error')
      return
    }
    setIsTestingTelegram(true)
    try {
      if (window.api?.testTelegramBot) {
        const ok = await window.api.testTelegramBot(
          formData.telegramBotToken,
          formData.telegramChatId
        )
        if (ok.success) {
          if (showToast) showToast('Telegram test message delivered!', 'success')
        } else {
          if (showToast) showToast('Failed to send Telegram test message.', 'error')
        }
      }
    } catch (e) {
      if (showToast)
        showToast(`Telegram test failed: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsTestingTelegram(false)
    }
  }

  const handleExportFullWorkspaceZip = async () => {
    setIsExportingZip(true)
    if (showToast) showToast('Exporting workspace backup (.ZIP)...', 'info')
    try {
      if (window.api?.exportFullWorkspaceZip) {
        const res = await window.api.exportFullWorkspaceZip()
        if (res.success) {
          const mb = (res.sizeBytes / (1024 * 1024)).toFixed(1)
          if (showToast) showToast(`Backup created: ${mb} MB (${res.fileCount} files)!`, 'success')
        } else if (res.error && res.error !== 'User cancelled export') {
          if (showToast) showToast(`Backup failed: ${res.error}`, 'error')
        }
      }
    } catch (e) {
      if (showToast)
        showToast(`Backup error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsExportingZip(false)
    }
  }

  const handleRestoreFullWorkspaceZip = async () => {
    setIsRestoringZip(true)
    try {
      if (window.api?.restoreFullWorkspaceZip) {
        const res = await window.api.restoreFullWorkspaceZip()
        if (res.success) {
          if (showToast) showToast('Workspace restored! Reloading application...', 'success')
          reloadWorkspace()
        } else if (res.error && res.error !== 'User cancelled restore') {
          if (showToast) showToast(`Restore failed: ${res.error}`, 'error')
        }
      }
    } catch (e) {
      if (showToast)
        showToast(`Restore error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsRestoringZip(false)
    }
  }

  const handleStorageCleanup = async () => {
    if (!window.confirm('Clean incomplete backup files older than seven days?')) return
    setIsCleaningStorage(true)
    showToast?.('Checking for old temporary backups…', 'info')
    try {
      if (window.api?.cleanupStorage) {
        const res = await window.api.cleanupStorage()
        if (showToast) {
          showToast(`Cleaned ${res.reclaimedMb.toFixed(1)} MB temporary cache!`, 'success')
        }
      }
    } catch (e) {
      if (showToast)
        showToast(`Cleanup error: ${e instanceof Error ? e.message : String(e)}`, 'error')
    } finally {
      setIsCleaningStorage(false)
    }
  }

  const handleResetAllData = async () => {
    try {
      if (window.api?.resetAllData) {
        await window.api.resetAllData()
        showToast?.('Workspace database reset. Reloading…', 'info')
        reloadWorkspace()
      }
    } catch (err) {
      if (showToast)
        showToast(`Reset failed: ${err instanceof Error ? err.message : String(err)}`, 'error')
    } finally {
      setIsResetConfirmOpen(false)
    }
  }

  if (!active) return null
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-5 select-none font-sans">
      {/* Top Header */}
      <div className="bg-[#10121d] border border-slate-800/80 rounded-2xl p-5 shadow-lg flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-inner">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">System Preferences</h3>
            <p className="text-xs text-slate-400">
              {Object.keys(edits).length
                ? 'Unsaved preferences'
                : 'Browser selection, scheduling and local storage'}
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={busy}
          className="titanium-btn-primary flex items-center space-x-2 px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow-lg cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{busy ? 'Saving…' : 'Save Changes'}</span>
        </button>
      </div>

      <BrowserPicker
        value={formData.browserPath || ''}
        saved={settings.browserPath || ''}
        onBrowserDetected={onBrowserDetected}
        onChange={(browserPath) => update({ browserPath })}
      />
      {/* Tab Navigation Pill Bar */}
      <div className="flex items-center space-x-2 p-1.5 bg-[#10121d] border border-slate-800/80 rounded-2xl shadow-inner overflow-x-auto">
        <button
          onClick={() => setActiveTab('autopilot')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'autopilot'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <Zap className="w-4 h-4 text-amber-400" />
          <span>Queue &amp; media</span>
        </button>

        <button
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <Bell className="w-4 h-4 text-sky-400" />
          <span>🔔 Alerts &amp; Logs</span>
        </button>

        <button
          onClick={() => setActiveTab('storage')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'storage'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <HardDrive className="w-4 h-4 text-rose-400" />
          <span>💾 Storage &amp; Backup</span>
        </button>
      </div>

      {activeTab === 'autopilot' && (
        <div className="theme-card p-5 rounded-2xl space-y-4 text-sm">
          <h3 className="font-bold">Publishing and media</h3>
          <p className="text-xs text-slate-400">
            Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}. Schedules run locally.
            Keep the app open and authorize each batch. Drafts stay on this device.
          </p>
          {(
            [
              ['minimizeToTray', 'Keep running in the tray on close'],
              [
                'usedMediaArchiveEnabled',
                'Copy confirmed media to _Used after the last queued reference. Originals stay in place.'
              ],
              ['autoDailyBackupEnabled', 'Daily planning backup while open'],
              ['autoPilotEnabled', 'Check saved creator channels on schedule'],
              [
                'autoPilot247Enabled',
                'Scan assigned folders at local midnight and add items for review'
              ]
            ] as const
          ).map(([key, label]) => (
            <label className="flex gap-3 items-center" key={key}>
              <input
                type="checkbox"
                checked={formData[key] ?? key === 'minimizeToTray'}
                onChange={(e) => update({ [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          {(
            [
              ['maxPostsPerPagePerDay', 'Daily limit per Page'],
              ['minPostGapHours', 'Minimum schedule gap (hours)'],
              ['backupRetentionDays', 'Daily backups to keep'],
              ['autoPilotIntervalHours', 'Channel check interval (hours)']
            ] as const
          ).map(([key, label]) => (
            <label className="flex gap-3 items-center" key={key}>
              <input
                type="number"
                className="w-20 rounded-md bg-slate-800 text-white p-2"
                min={1}
                max={365}
                value={formData[key] ?? 1}
                onChange={(e) =>
                  update({
                    [key]: Math.min(365, Math.max(1, Math.trunc(Number(e.target.value))))
                  })
                }
              />
              {label}
            </label>
          ))}
          <fieldset className="space-y-2 border-t border-slate-700 pt-3">
            <legend className="font-semibold pr-2">Watch video folders</legend>
            <p className="text-xs text-slate-400">
              Assign a folder in Command Studio. While the app is open, new files in checked folders
              become local drafts. Existing files are skipped. Choose one Page per folder.
            </p>
            {folders.map((page) => (
              <label key={page.id} className="flex gap-3 items-center break-all">
                <input
                  type="checkbox"
                  checked={watched.some((c) => c.id === page.id)}
                  onChange={(event) =>
                    selectFolders(
                      event.target.checked
                        ? [
                            ...watched,
                            {
                              id: page.id,
                              folderPath: page.videoFolder!,
                              targetPageId: page.id,
                              targetPageName: page.name,
                              postType: page.category === 'Videos' ? 'video' : 'reel',
                              intervalHours: page.intervalHours || 5,
                              crossPostToInstagram: false,
                              isEnabled: true
                            }
                          ]
                        : watched.filter((c) => c.id !== page.id)
                    )
                  }
                />
                {page.name} ({page.pageId}) · {page.videoFolder}
              </label>
            ))}
            {watched.length > 0 && (
              <button type="button" className="text-indigo-300" onClick={() => selectFolders([])}>
                Uncheck all folders
              </button>
            )}
          </fieldset>
          <p>Last automatic backup: {formData.lastBackupDate || 'None recorded'}</p>
        </div>
      )}
      {/* TAB 3: 🔔 ALERTS & NOTIFICATIONS */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="bg-[#10121d] border border-slate-800/80 rounded-2xl p-5 space-y-4 shadow-lg">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-400" />
              <span>Remote Alerts &amp; Notifications</span>
            </h4>
            <p className="text-xs text-slate-400">
              Test sends a message immediately. Save a destination to receive the checked alerts.
              These can include Page names, captions, filenames and errors. Clear the destination
              and save to disconnect.
            </p>

            {/* Telegram */}
            <div className="space-y-3 p-4 rounded-xl bg-white/[0.02] border border-white/[0.05]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-sky-400">Telegram Bot Notifications</span>
                <button
                  onClick={handleTestTelegram}
                  disabled={isTestingTelegram}
                  className="titanium-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200 cursor-pointer flex items-center space-x-1"
                >
                  {isTestingTelegram ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                  <span>Test Telegram</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Bot Token</label>
                  <input
                    type="password"
                    placeholder="Bot token"
                    value={formData.telegramBotToken || ''}
                    onChange={(e) => update({ telegramBotToken: e.target.value })}
                    className="w-full bg-[#181b2a] border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Chat ID</label>
                  <input
                    type="text"
                    placeholder="-100123456789 or 987654321"
                    value={formData.telegramChatId || ''}
                    onChange={(e) => update({ telegramChatId: e.target.value })}
                    className="w-full bg-[#181b2a] border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                {(
                  [
                    ['telegramNotifyOnSuccess', 'Published'],
                    ['telegramNotifyOnError', 'Failed'],
                    ['telegramNotifyOnBreaker', 'Queue paused after errors']
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData[key] !== false}
                      onChange={(e) => update({ [key]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            {/* Discord */}
            <div className="space-y-3 p-4 rounded-xl bg-white/[0.02] border border-white/[0.05]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-400">Discord Webhook</span>
                <button
                  onClick={handleTestDiscord}
                  disabled={isTestingDiscord}
                  className="titanium-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200 cursor-pointer flex items-center space-x-1"
                >
                  {isTestingDiscord ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                  <span>Test Discord</span>
                </button>
              </div>
              <input
                type="password"
                placeholder="https://discord.com/api/webhooks/..."
                value={formData.discordWebhookUrl || ''}
                onChange={(e) => update({ discordWebhookUrl: e.target.value })}
                className="w-full bg-[#181b2a] border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
              />
              <div className="flex flex-wrap gap-4 text-xs">
                {(
                  [
                    ['discordNotifyOnSuccess', 'Published'],
                    ['discordNotifyOnError', 'Failed']
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData[key] !== false}
                      onChange={(e) => update({ [key]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.discordWeeklyReportEnabled === true}
                    onChange={(e) => update({ discordWeeklyReportEnabled: e.target.checked })}
                  />
                  Weekly report
                </label>
                {formData.discordWeeklyReportEnabled && (
                  <select
                    aria-label="Weekly report day"
                    className="bg-slate-800 text-white rounded"
                    value={formData.discordWeeklyReportDay ?? 1}
                    onChange={(e) => update({ discordWeeklyReportDay: Number(e.target.value) })}
                  >
                    {[
                      'Sunday',
                      'Monday',
                      'Tuesday',
                      'Wednesday',
                      'Thursday',
                      'Friday',
                      'Saturday'
                    ].map((label, day) => (
                      <option value={day} key={day}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Desktop & Audio Chimes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-slate-200">
                    Windows Desktop Notifications
                  </span>
                  <p className="text-[11px] text-slate-400">
                    Shows system toast on publish/complete
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.desktopNotificationsEnabled !== false}
                  onChange={(e) => update({ desktopNotificationsEnabled: e.target.checked })}
                  className="w-4 h-4 accent-indigo-500 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-slate-200">Audio Chimes</span>
                  <p className="text-[11px] text-slate-400">
                    Play pleasant subtle sound on actions
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.enableAudioChimes !== false}
                  onChange={(e) => update({ enableAudioChimes: e.target.checked })}
                  className="w-4 h-4 accent-indigo-500 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'storage' && (
        <div className="space-y-4">
          <div className="bg-[#10121d] border border-slate-800/80 rounded-2xl p-5 space-y-4 shadow-lg">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-rose-400" />
              <span>Dedicated Local Storage &amp; Workspace</span>
            </h4>

            <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.05] flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-200">Local Data Root</span>
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                  {dataPath || 'Locating workspace…'}
                </p>
              </div>
              <button
                onClick={handleOpenDataFolder}
                className="titanium-btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold text-slate-200 cursor-pointer flex items-center space-x-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5 text-indigo-400" />
                <span>Open in Explorer</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <button
                onClick={handleExportFullWorkspaceZip}
                disabled={isExportingZip}
                className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] hover:bg-white/[0.05] transition-all text-left cursor-pointer"
              >
                <div className="flex items-center space-x-2 text-indigo-400 mb-1">
                  <Download className="w-4 h-4" />
                  <span className="text-xs font-bold">Export Backup (.ZIP)</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Profiles, Pages, queue, history and preferences. No media or credentials.
                </p>
              </button>

              <button
                onClick={handleRestoreFullWorkspaceZip}
                disabled={isRestoringZip}
                className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] hover:bg-white/[0.05] transition-all text-left cursor-pointer"
              >
                <div className="flex items-center space-x-2 text-emerald-400 mb-1">
                  <Upload className="w-4 h-4" />
                  <span className="text-xs font-bold">Restore Backup (.ZIP)</span>
                </div>
                <p className="text-[11px] text-slate-400">Restore from previous ZIP snapshot</p>
              </button>

              <button
                onClick={handleStorageCleanup}
                disabled={isCleaningStorage}
                className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] hover:bg-white/[0.05] transition-all text-left cursor-pointer"
              >
                <div className="flex items-center space-x-2 text-amber-400 mb-1">
                  <Trash2 className="w-4 h-4" />
                  <span>Clean backup temp files</span>
                </div>
                <p className="text-xs">Remove incomplete backup files older than 7 days.</p>
              </button>
            </div>

            {/* Danger Zone */}
            <div className="pt-4 border-t border-slate-800/80">
              <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-500/20 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-rose-300">Reset workspace database</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Clears planning records and preferences. Media and backup files remain.
                  </p>
                </div>
                <button
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 border border-rose-500/30 text-xs font-bold cursor-pointer"
                >
                  Reset database
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      <ConfirmModal
        isOpen={isResetConfirmOpen}
        title="Reset database?"
        message="Replace profiles, Pages, queue, history, logs, channels and settings with defaults? A planning backup will be created. Original media, browser data and backups remain."
        confirmText="Reset database"
        cancelText="Cancel"
        isDanger={true}
        onConfirm={handleResetAllData}
        onCancel={() => setIsResetConfirmOpen(false)}
      />
    </div>
  )
}
