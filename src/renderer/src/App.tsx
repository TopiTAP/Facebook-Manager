import React, { useEffect, useState, useMemo, useRef } from 'react'
import { StudioView } from './components/StudioView'
import { AutoPilotView } from './components/AutoPilotView'
import { ProfilesView } from './components/ProfilesView'
import { PagesDirectoryView } from './components/PagesDirectoryView'
import { PageSetupView } from './components/PageSetupView'
import { BulkCsvBuilderView } from './components/BulkCsvBuilderView'
import { BulkDownloaderView } from './components/BulkDownloaderView'
import { QueueView } from './components/QueueView'
import { HistoryLogsView } from './components/HistoryLogsView'
import { SettingsView } from './components/SettingsView'
import { SplashScreen } from './components/SplashScreen'
import { TitleBar } from './components/TitleBar'
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal'
import { CommandPaletteModal, CommandItem } from './components/CommandPaletteModal'
import { CrashRecoveryBanner } from './components/CrashRecoveryBanner'
import { FleetPulseBar } from './components/FleetPulseBar'
import { SoundService } from './services/sound-service'
import { isPendingPost, publishedRows } from '../../shared/reports'
import logoImg from '../../../resources/icon.png'
import {
  Account,
  AppSettings,
  AutomationLog,
  DetectedBrowser,
  FacebookProfile,
  QueueStatusPayload,
  ReelPost
} from '../../shared/types'
import {
  LayoutDashboard,
  Users,
  FileSpreadsheet,
  ListOrdered,
  History,
  Settings,
  Play,
  Pause,
  RefreshCw,
  FolderOpen,
  Search,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Download,
  Sun,
  Moon,
  Film,
  Video,
  Image as ImageIcon,
  Sliders,
  Square,
  Trash2,
  Keyboard,
  Radio,
  Flag,
  Wand2,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react'

interface ToastState {
  id: number
  message: string
  type: 'success' | 'error' | 'info'
}

export default function App(): React.ReactElement {
  // Theme Engine: Obsidian Dark / Daylight Light
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('app_theme')
      return saved === 'light' || saved === 'dark' ? saved : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('app_theme', theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  // Splash Screen Animated Fade-Out States & Hydration Progress
  const [isSplashVisible, setIsSplashVisible] = useState(true)
  const [isSplashFading, setIsSplashFading] = useState(false)
  const [splashState, setSplashState] = useState<{
    step: string
    subText: string
    percent: number
    detectedEngine?: string
    profilesLoaded?: number
  }>({
    step: 'Initializing Workspace...',
    subText: 'Connecting to local datastore and preferences',
    percent: 15
  })
  const [detectedBrowser, setDetectedBrowser] = useState<DetectedBrowser | null>(null)

  // Main App Tabs & Active Category
  const [activeTab, setActiveTab] = useState<
    | 'studio'
    | 'autopilot'
    | 'downloader'
    | 'profiles'
    | 'pages'
    | 'creator'
    | 'csvbuilder'
    | 'queue'
    | 'history'
    | 'settings'
  >('studio')
  const [studioCategory, setStudioCategory] = useState<'reels' | 'videos' | 'images' | 'manual'>(
    'reels'
  )

  const [account, setAccount] = useState<Account | undefined>(undefined)
  const [profiles, setProfiles] = useState<FacebookProfile[]>([])
  const [queue, setQueue] = useState<ReelPost[]>([])
  const [history, setHistory] = useState<ReelPost[]>([])
  const [logs, setLogs] = useState<AutomationLog[]>([])
  const [toasts, setToasts] = useState<ToastState[]>([])
  const [settings, setSettings] = useState<AppSettings>({
    browserChannel: 'msedge',
    defaultCrossPost: false,
    defaultShareToStory: false,
    defaultClosedCaptions: true,
    uploadDelaySeconds: 5,
    profileDir: '',
    lastVideoFolder: '',
    lastImageFolder: '',
    lastTitlesFile: '',
    defaultIntervalHours: 5,
    autoCleanVideoMetadata: false,
    autoWatchFoldersEnabled: false
  })
  const [isQueueRunning, setIsQueueRunning] = useState(false)
  const [isQueuePaused, setIsQueuePaused] = useState(false)
  const [queueStatus, setQueueStatus] = useState<QueueStatusPayload>({ isRunning: false })
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false)
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('app_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })
  const settingsRef = useRef<AppSettings>(settings)
  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    try {
      localStorage.setItem('app_sidebar_collapsed', String(isSidebarCollapsed))
    } catch {
      // ignore
    }
  }, [isSidebarCollapsed])

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4000)
  }

  const reloadData = async () => {
    try {
      if (window.api) {
        const [acc, q, h, l, settingsRes, detectedB, profs] = await Promise.all([
          window.api.getActiveAccount(),
          window.api.getQueue(),
          window.api.getHistory(),
          window.api.getLogs(),
          window.api.getSettings(),
          window.api.getBestBrowser ? window.api.getBestBrowser() : null,
          window.api.getProfiles ? window.api.getProfiles() : null
        ])
        if (acc) setAccount(acc)
        if (q) setQueue(q)
        if (h) setHistory(h)
        if (l) setLogs(l)
        if (settingsRes) setSettings(settingsRes)
        setDetectedBrowser(detectedB)
        if (profs) setProfiles(profs)
      }
    } catch (err) {
      console.error('Failed to load app data:', err)
    }
  }

  // 1. Initial Launch Sequential Data Hydration with Real-time Progress
  useEffect(() => {
    let isMounted = true

    const runHydration = async () => {
      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

      try {
        if (!window.api) {
          if (isMounted) {
            setIsSplashFading(true)
            setTimeout(() => setIsSplashVisible(false), 500)
          }
          return
        }

        // Stage 1: Load Settings & App Preferences (15% -> 30%)
        setSplashState((prev) => ({
          ...prev,
          step: 'Loading Preferences & Config...',
          subText: 'Reading your workspace preferences',
          percent: 30
        }))
        const settingsRes = await window.api.getSettings().catch(() => null)
        if (isMounted && settingsRes) setSettings(settingsRes)
        await sleep(200)

        // Stage 2: Probe Browser Engine (30% -> 55%)
        setSplashState((prev) => ({
          ...prev,
          step: 'Finding installed browsers…',
          subText: 'Checking for installed browsers',
          percent: 55
        }))
        const browser = await window.api.getBestBrowser()
        if (isMounted) setDetectedBrowser(browser)
        const engineName = browser?.name || 'Browser unavailable'
        setSplashState((prev) => ({
          ...prev,
          detectedEngine: engineName,
          subText: browser ? 'Detected: ' + engineName : 'You can continue editing offline'
        }))
        await sleep(200)

        // Stage 3: Load Facebook Local Profiles (55% -> 80%)
        setSplashState((prev) => ({
          ...prev,
          step: 'Loading Local Profiles...',
          subText: 'Loading local profiles and Pages',
          percent: 80
        }))
        const [acc, profs] = await Promise.all([
          window.api.getActiveAccount().catch(() => null),
          window.api.getProfiles ? window.api.getProfiles().catch(() => []) : Promise.resolve([])
        ])
        if (isMounted) {
          if (acc) setAccount(acc)
          if (profs) setProfiles(profs)
        }
        const profileCount = profs?.length || 0
        setSplashState((prev) => ({
          ...prev,
          profilesLoaded: profileCount,
          subText: `Loaded ${profileCount} profile${profileCount === 1 ? '' : 's'} (${acc?.name ? `Active: ${acc.name}` : 'No active profile'})`
        }))
        await sleep(220)

        // Stage 4: Restore Pipelines & Queues (80% -> 95%)
        setSplashState((prev) => ({
          ...prev,
          step: 'Restoring Automation Queues...',
          subText: 'Syncing pending dispatch pipeline & audit logs',
          percent: 95
        }))
        const [q, h, l, status] = await Promise.all([
          window.api.getQueue(),
          window.api.getHistory(),
          window.api.getLogs(),
          window.api.getQueueStatus()
        ])

        if (isMounted) {
          setQueueStatus(status)
          setIsQueueRunning(status.isRunning)
          setIsQueuePaused(!!status.isPaused)
          setQueue(q)
          if (h) setHistory(h)
          if (l) setLogs(l)
        }
        await sleep(220)

        // Stage 5: Ready & Armed (100%)
        if (isMounted) {
          setSplashState((prev) => ({
            ...prev,
            step: 'Workspace ready',
            subText: 'Review your Pages and queue before publishing',
            percent: 100
          }))
        }
        await sleep(400)

        // Smooth fade out
        if (isMounted) {
          setIsSplashFading(true)
          setTimeout(() => {
            if (isMounted) setIsSplashVisible(false)
          }, 500)
        }
      } catch (err) {
        console.error('Initial hydration failed:', err)
        if (isMounted) {
          setIsSplashFading(true)
          setTimeout(() => {
            if (isMounted) setIsSplashVisible(false)
          }, 500)
        }
      }
    }

    runHydration()

    return () => {
      isMounted = false
    }
  }, [])

  // 2. Real-time Electron IPC Event Listeners & Audio Chimes
  useEffect(() => {
    if (window.api) {
      const unsubAccount = window.api.onAccountUpdated((acc) => {
        setAccount(acc)
        if (window.api?.getProfiles) {
          window.api
            .getProfiles()
            .then((profs) => {
              if (profs) setProfiles(profs)
            })
            .catch(() => {})
        }
      })

      const unsubUpdated = window.api.onQueueItemUpdated((item) => {
        setQueue((prev) =>
          prev.some((p) => p.id === item.id)
            ? prev.map((p) => (p.id === item.id ? item : p))
            : [...prev, item]
        )
      })

      const unsubCompleted = window.api.onQueueItemCompleted((item) => {
        setQueue((prev) => prev.filter((p) => p.id !== item.id))
        setHistory((prev) => [item, ...prev.filter((p) => p.id !== item.id)].slice(0, 200))
        showToast(
          `Published successfully: ${item.caption?.slice(0, 30) || item.fileName}`,
          'success'
        )
        if (settingsRef.current.enableAudioChimes !== false) {
          SoundService.playSuccess(settingsRef.current.audioChimeVolume ?? 0.5)
        }
      })

      const unsubStatus = window.api.onQueueStatusChanged((status) => {
        setQueueStatus(status)
        setIsQueueRunning(status.isRunning)
        setIsQueuePaused(Boolean(status.isPaused))
      })

      const unsubLog = window.api.onAutomationLog((log) => {
        setLogs((prev) => [log, ...prev.filter((p) => p.id !== log.id)].slice(0, 500))
        if (log.level === 'error' && settingsRef.current.enableAudioChimes !== false) {
          SoundService.playError(settingsRef.current.audioChimeVolume ?? 0.5)
        }
      })

      const offQueue = window.api.onQueueChanged(setQueue)
      const offBackup = window.api.onBackupCompleted((lastBackupDate) =>
        setSettings((prev) => ({ ...prev, lastBackupDate }))
      )
      return () => {
        offBackup()
        unsubAccount()
        unsubUpdated()
        unsubCompleted()
        unsubStatus()
        unsubLog()
        offQueue()
      }
    }
    return undefined
  }, [])

  const handleAddToQueue = async (items: ReelPost[]): Promise<void> => {
    try {
      const updatedQueue = await window.api.addToQueue(items)
      setQueue(updatedQueue)
      showToast(`Added ${items.length} post(s) to Queue!`, 'success')
      setActiveTab('queue')
    } catch (err) {
      showToast(String(err), 'error')
      throw err
    }
  }

  const handlePublishNow = async (post: ReelPost): Promise<void> => {
    try {
      const success = await window.api.publishNow(post)
      if (success) {
        showToast('Dispatch authorized. Check the queue for the result.', 'info')
      } else {
        showToast('No dispatch started. Check mode or queue status.', 'info')
      }
      await reloadData()
    } catch {
      showToast('Error during publishing', 'error')
    }
  }

  const handleStartQueue = async (ids?: string[]): Promise<void> => {
    try {
      if (!(await window.api.startQueue(ids)))
        showToast('No run started. Check pending items, drafts and the circuit breaker.', 'info')
    } catch {
      showToast('Failed to start queue', 'error')
    }
  }

  const handlePauseQueue = async (): Promise<void> => {
    try {
      if (window.api?.pauseQueue) {
        const res = await window.api.pauseQueue()
        setIsQueueRunning(res.isRunning)
        setIsQueuePaused(Boolean(res.isPaused))
        showToast('Paused. An active request may still finish.', 'info')
      }
    } catch {
      showToast('Failed to pause queue', 'error')
    }
  }

  const handleResumeQueue = async (): Promise<void> => {
    try {
      if (window.api?.resumeQueue) {
        const res = await window.api.resumeQueue()
        setIsQueueRunning(res.isRunning)
        setIsQueuePaused(Boolean(res.isPaused))
        showToast(
          res.isPaused ? 'Reset the circuit breaker first.' : 'Queue resumed.',
          res.isPaused ? 'info' : 'success'
        )
      }
    } catch {
      showToast('Failed to resume queue', 'error')
    }
  }

  const handleEmergencyStop = async (): Promise<void> => {
    try {
      if (window.api?.emergencyStop) {
        const res = await window.api.emergencyStop()
        setIsQueueRunning(res.isRunning)
        setIsQueuePaused(Boolean(res.isPaused))
        showToast('Stop requested. Verify any interrupted submission in Meta.', 'info')
      }
    } catch {
      showToast('Failed to emergency stop queue', 'error')
    }
  }

  const handleStopQueue = async (): Promise<void> => {
    try {
      await window.api.stopQueue()
      showToast('Stop requested. Check any interrupted post in Meta.', 'info')
    } catch {
      showToast('Failed to stop queue', 'error')
    }
  }

  const handleClearQueue = async (): Promise<void> => {
    try {
      await window.api.clearQueue()
      setQueue([])
      showToast('Queue cleared', 'info')
    } catch (error) {
      showToast(String(error), 'error')
    }
  }

  // Keep emergency stop available while an editor or confirmation is open.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        handleEmergencyStop()
        return
      }
      if (e.defaultPrevented || e.isComposing) return
      const paletteKey =
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'p')
      if (document.querySelector('[role="dialog"]')) {
        if (isCommandPaletteOpen && paletteKey) {
          e.preventDefault()
          setIsCommandPaletteOpen(false)
        } else if (isShortcutsOpen && (e.key === 'F1' || e.key === '?')) {
          e.preventDefault()
          setIsShortcutsOpen(false)
        }
        return
      }
      if (paletteKey) {
        e.preventDefault()
        setIsCommandPaletteOpen(true)
        return
      }

      // 2. Global Shortcut: F1 opens Shortcuts cheat-sheet anywhere
      if (e.key === 'F1') {
        e.preventDefault()
        setIsShortcutsOpen((prev) => !prev)
        return
      }

      // Interleave Queue (Ctrl+Shift+I)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i') {
        e.preventDefault()
        if (window.api?.interleaveQueue) {
          window.api
            .interleaveQueue()
            .then((updated) => {
              setQueue(updated)
              showToast('Queue interleaved round-robin across target pages!', 'success')
            })
            .catch(() => {
              showToast('Failed to interleave queue', 'error')
            })
        }
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        void window.api
          .alignQueueToPeakHours()
          .then(setQueue)
          .catch((err) => showToast(String(err), 'info'))
        return
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        setActiveTab('downloader')
        return
      }

      // Guard typing in input fields for single-key shortcuts
      const target = e.target instanceof HTMLElement ? e.target : null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if (isTyping) return

      // ? opens Shortcuts modal when not typing
      if (e.key === '?') {
        e.preventDefault()
        setIsShortcutsOpen((prev) => !prev)
        return
      }

      // Toggle Theme with Ctrl+T / Cmd+T
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't') {
        e.preventDefault()
        toggleTheme()
        return
      }

      // Toggle Sidebar with Ctrl+B / Cmd+B
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setIsSidebarCollapsed((prev) => !prev)
        return
      }

      // Ctrl+Space starts or pauses the queue outside inputs and buttons.
      if (
        e.code === 'Space' &&
        (e.ctrlKey || e.metaKey) &&
        !e.repeat &&
        !isCommandPaletteOpen &&
        !isShortcutsOpen &&
        !target?.closest('button,[role=dialog],video')
      ) {
        e.preventDefault()
        if (isQueueRunning) {
          if (isQueuePaused) handleResumeQueue()
          else handlePauseQueue()
        } else {
          handleStartQueue()
        }
        return
      }

      // Module Switchers: Alt+1..9,0 or Ctrl+1..9,0
      if ((e.altKey || e.ctrlKey || e.metaKey) && !e.shiftKey) {
        if (e.key === '1') {
          e.preventDefault()
          setActiveTab('studio')
        }
        if (e.key === '2') {
          e.preventDefault()
          setActiveTab('autopilot')
        }
        if (e.key === '3') {
          e.preventDefault()
          setActiveTab('downloader')
        }
        if (e.key === '4') {
          e.preventDefault()
          setActiveTab('profiles')
        }
        if (e.key === '5') {
          e.preventDefault()
          setActiveTab('pages')
        }
        if (e.key === '6') {
          e.preventDefault()
          setActiveTab('creator')
        }
        if (e.key === '7') {
          e.preventDefault()
          setActiveTab('csvbuilder')
        }
        if (e.key === '8') {
          e.preventDefault()
          setActiveTab('queue')
        }
        if (e.key === '9') {
          e.preventDefault()
          setActiveTab('history')
        }
        if (e.key === '0') {
          e.preventDefault()
          setActiveTab('settings')
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  const handleRemoveQueueItem = async (id: string): Promise<void> => {
    try {
      const updatedQueue = await window.api.removeFromQueue(id)
      setQueue(updatedQueue)
      showToast('Item removed from queue', 'info')
    } catch {
      showToast('Failed to remove item', 'error')
    }
  }

  const handleClearHistory = async (): Promise<void> => {
    try {
      await window.api.clearHistory()
      setHistory([])
      showToast('History cleared', 'info')
    } catch {
      showToast('Failed to clear history', 'error')
    }
  }

  const handleClearLogs = async (): Promise<void> => {
    try {
      await window.api.clearLogs()
      setLogs([])
      showToast('Logs cleared', 'info')
    } catch {
      showToast('Failed to clear logs', 'error')
    }
  }

  const handleSaveSettings = async (newSettings: Partial<AppSettings>): Promise<boolean> => {
    try {
      const updated = await window.api.saveSettings(newSettings)
      setSettings(updated)
      setDetectedBrowser(await window.api.getBestBrowser().catch(() => null))
      showToast('Preferences saved', 'success')
      return true
    } catch (err) {
      showToast(String(err), 'error')
      return false
    }
  }

  const handleOpenDataFolder = async (): Promise<void> => {
    try {
      if (window.api?.openDataFolder) {
        await window.api.openDataFolder()
      }
    } catch {
      showToast('Could not open Data/ folder in File Explorer', 'error')
    }
  }

  // Active Profile & Page calculations
  const activeProfile = useMemo(() => {
    if (profiles.length > 0) {
      if (account?.id) {
        const match = profiles.find((p) => p.id === account.id)
        if (match) return match
      }
      return profiles[0]
    }
    return null
  }, [profiles, account])

  const allPages = useMemo(() => {
    return profiles.flatMap((p) => p.pages || [])
  }, [profiles])

  const reelsPagesCount = allPages.filter((p) => (p.category || 'Reels') === 'Reels').length
  const videosPagesCount = allPages.filter((p) => p.category === 'Videos').length
  const imagesPagesCount = allPages.filter((p) => p.category === 'Images').length

  const handleSwitchProfile = async (profId: string) => {
    try {
      if (window.api?.setActiveProfile) {
        const updated = await window.api.setActiveProfile(profId)
        if (updated) {
          setAccount(updated)
          await reloadData()
          showToast(`Switched active profile to "${updated.name}"`, 'success')
        }
      }
    } catch (err) {
      showToast(
        `Failed to switch profile: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      )
    }
  }

  // Phase 5: Spotlight Command Palette Command Registry
  const paletteCommands: CommandItem[] = (() => {
    const cmds: CommandItem[] = [
      // Navigation
      {
        id: 'nav-studio',
        title: 'Content Studio & Reels',
        subtitle: 'Create, schedule, or batch upload video posts',
        category: 'Navigation',
        icon: Film,
        shortcut: 'Ctrl+1',
        action: () => setActiveTab('studio')
      },
      {
        id: 'nav-autopilot',
        title: 'Auto-Pilot Channels',
        subtitle: 'Check your channels and queue new clips for review',
        category: 'Navigation',
        icon: Radio,
        shortcut: 'Ctrl+2',
        action: () => setActiveTab('autopilot')
      },
      {
        id: 'nav-downloader',
        title: 'Bulk Video Downloader',
        subtitle: 'Download media you own or have permission to use',
        category: 'Navigation',
        icon: Download,
        shortcut: 'Ctrl+3',
        action: () => setActiveTab('downloader')
      },
      {
        id: 'nav-profiles',
        title: 'Facebook Profiles & Pages',
        subtitle: 'Manage local workspaces and authorized Pages',
        category: 'Navigation',
        icon: Users,
        shortcut: 'Ctrl+4',
        action: () => setActiveTab('profiles')
      },
      {
        id: 'nav-pages',
        title: 'Facebook Pages Directory',
        subtitle: 'Manage Page links, folders and daily limits',
        category: 'Navigation',
        icon: Flag,
        shortcut: 'Ctrl+5',
        action: () => setActiveTab('pages')
      },
      {
        id: 'nav-creator',
        title: 'Add Facebook Page',
        subtitle: 'Register a Page you manage with Meta Business Suite',
        category: 'Navigation',
        icon: Wand2,
        shortcut: 'Ctrl+6',
        action: () => setActiveTab('creator')
      },
      {
        id: 'nav-csv',
        title: 'Bulk CSV Builder',
        subtitle: 'Generate bulk metadata spreadsheets and schedules',
        category: 'Navigation',
        icon: FileSpreadsheet,
        shortcut: 'Ctrl+7',
        action: () => setActiveTab('csvbuilder')
      },
      {
        id: 'nav-queue',
        title: 'Pipeline Automation Queue',
        subtitle: `View drafts, pending posts and results (${queue.length} items)`,
        category: 'Navigation',
        icon: ListOrdered,
        shortcut: 'Ctrl+8',
        action: () => setActiveTab('queue')
      },
      {
        id: 'nav-history',
        title: 'History & Audit Logs',
        subtitle: 'Review publishing history and local activity',
        category: 'Navigation',
        icon: History,
        shortcut: 'Ctrl+9',
        action: () => setActiveTab('history')
      },
      {
        id: 'nav-settings',
        title: 'System Preferences',
        subtitle: 'Browsers, storage and notifications',
        category: 'Navigation',
        icon: Settings,
        shortcut: 'Ctrl+0',
        action: () => setActiveTab('settings')
      },

      // Queue Automation
      {
        id: 'queue-start-pause',
        title: isQueueRunning
          ? isQueuePaused
            ? 'Resume Publishing Queue'
            : 'Pause Publishing Queue'
          : 'Start Publishing Queue',
        subtitle: isQueueRunning
          ? isQueuePaused
            ? 'Continue posting pending jobs'
            : 'Temporarily hold next upload'
          : 'Begin automated sequential posting',
        category: 'Queue Automation',
        icon: isQueueRunning && !isQueuePaused ? Pause : Play,
        shortcut: 'Ctrl+Space',
        action: () => {
          if (isQueueRunning) {
            if (isQueuePaused) handleResumeQueue()
            else handlePauseQueue()
          } else {
            handleStartQueue()
          }
        }
      },
      {
        id: 'queue-emergency-stop',
        title: 'Emergency Stop Queue',
        subtitle: 'Cancel the active request and stop the queue',
        category: 'Queue Automation',
        icon: Square,
        shortcut: 'Ctrl+Shift+E',
        action: () => handleEmergencyStop()
      },
      {
        id: 'queue-interleave',
        title: 'Interleave Queue (Round-Robin Pages)',
        subtitle: 'Alternate pending items across Pages without changing their times',
        category: 'Queue Automation',
        icon: RefreshCw,
        shortcut: 'Ctrl+Shift+I',
        action: async () => {
          try {
            if (window.api?.interleaveQueue) {
              const updated = await window.api.interleaveQueue()
              setQueue(updated)
              showToast('Queue interleaved round-robin across target pages!', 'success')
            }
          } catch {
            showToast('Failed to interleave queue', 'error')
          }
        }
      },
      {
        id: 'queue-clear',
        title: 'Clear Pipeline Queue',
        subtitle: 'Clear the queue, including local drafts and failed posts',
        category: 'Queue Automation',
        icon: Trash2,
        action: () => {
          if (
            window.confirm(
              'Clear the queue, including drafts? Review items must be checked and removed individually.'
            )
          )
            void handleClearQueue()
        }
      },

      // Preferences & Tools
      {
        id: 'pref-theme',
        title: theme === 'dark' ? 'Switch to Daylight Light Mode' : 'Switch to Obsidian Dark Mode',
        subtitle: 'Toggle application color scheme',
        category: 'Preferences',
        icon: theme === 'dark' ? Sun : Moon,
        shortcut: 'Ctrl+T',
        action: () => toggleTheme()
      },
      {
        id: 'pref-sidebar',
        title: isSidebarCollapsed ? 'Expand Navigation Sidebar' : 'Collapse Navigation Sidebar',
        subtitle: 'Toggle sidebar width for maximum workspace canvas',
        category: 'Preferences',
        icon: isSidebarCollapsed ? PanelLeftOpen : PanelLeftClose,
        shortcut: 'Ctrl+B',
        action: () => setIsSidebarCollapsed((prev) => !prev)
      },
      {
        id: 'tool-data-folder',
        title: 'Open Data Directory in Explorer',
        subtitle: 'Browse workspace files and backups',
        category: 'Tools & Maintenance',
        icon: FolderOpen,
        action: () => handleOpenDataFolder()
      },
      {
        id: 'tool-shortcuts-help',
        title: 'Keyboard Shortcuts Cheat-Sheet',
        subtitle: 'View all keyboard shortcuts and productivity hotkeys',
        category: 'Tools & Maintenance',
        icon: Keyboard,
        shortcut: '?',
        action: () => setIsShortcutsOpen(true)
      },
      {
        id: 'tool-refresh-data',
        title: 'Reload workspace',
        subtitle: 'Resync queue, account profiles, and history from disk',
        category: 'Tools & Maintenance',
        icon: RefreshCw,
        action: () => reloadData()
      }
    ]

    // Profile switching items
    if (profiles && profiles.length > 0) {
      profiles.forEach((p) => {
        cmds.push({
          id: `profile-${p.id}`,
          title: `Switch Profile: ${p.name}`,
          subtitle: (p.pages?.length || 0) + ' Pages attached',
          category: 'Tools & Maintenance',
          icon: Users,
          action: () => {
            handleSwitchProfile(p.id)
          }
        })
      })
    }

    return cmds
  })()

  const totalAllPagesCount = profiles.reduce((sum, p) => sum + (p.pages?.length || 0), 0)
  const pendingCount = queue.filter(isPendingPost).length
  const canStart = pendingCount > 0 && !queueStatus.isCircuitBroken
  const hasExpiringSoonProfiles = profiles.some((p) => p.sessionHealth === 'expiring_soon')
  const hasExpiredProfiles = profiles.some((p) => p.sessionHealth === 'expired')

  const navItems = [
    {
      id: 'studio',
      label: 'Command Studio',
      icon: LayoutDashboard,
      key: 'Alt+1',
      count: null,
      warning: null
    },
    {
      id: 'autopilot',
      label: 'Auto-Pilot Channels',
      icon: Radio,
      key: 'Alt+2',
      count: null,
      warning: null
    },
    {
      id: 'downloader',
      label: 'Bulk Downloader',
      icon: Download,
      key: 'Alt+3',
      count: null,
      warning: null
    },
    {
      id: 'profiles',
      label: 'Local Profiles',
      icon: Users,
      key: 'Alt+4',
      count: profiles.length,
      warning: hasExpiredProfiles ? 'expired' : hasExpiringSoonProfiles ? 'expiring_soon' : null
    },
    {
      id: 'pages',
      label: 'Facebook Pages',
      icon: Flag,
      key: 'Alt+5',
      count: totalAllPagesCount,
      warning: null
    },
    {
      id: 'creator',
      label: 'Add Facebook Page',
      icon: Wand2,
      key: 'Alt+6',
      count: null,
      warning: null
    },
    {
      id: 'csvbuilder',
      label: 'Bulk CSV Dispatch',
      icon: FileSpreadsheet,
      key: 'Alt+7',
      count: null,
      warning: null
    },
    {
      id: 'queue',
      label: 'Automation Pipeline',
      icon: ListOrdered,
      key: 'Alt+8',
      count: queue.length,
      warning: null
    },
    {
      id: 'history',
      label: 'Audit Logs & History',
      icon: History,
      key: 'Alt+9',
      count: history.length,
      warning: null
    },
    {
      id: 'settings',
      label: 'System Preferences',
      icon: Settings,
      key: 'Alt+0',
      count: null,
      warning: null
    }
  ]

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--app-bg,#08090d)] text-[var(--text-secondary,#cbd5e1)] font-sans select-none antialiased relative transition-colors duration-200">
      {/* 0. Custom Frameless Titanium Title Bar */}
      <TitleBar />

      {/* Main Workspace (Theme 09 Dual-Sidebar + Center Canvas) */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden relative">
        {/* Discord-style centered splash screen overlay with smooth fade-out */}
        {isSplashVisible && (
          <SplashScreen
            isFading={isSplashFading}
            step={splashState.step}
            subText={splashState.subText}
            percent={splashState.percent}
            detectedEngine={splashState.detectedEngine}
            profilesLoaded={splashState.profilesLoaded}
          />
        )}

        {/* Floating Toast Notification Container */}
        <div
          aria-live="polite"
          className="fixed top-4 right-4 z-[60] space-y-2 max-w-sm pointer-events-none"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between p-3.5 rounded-2xl shadow-2xl border backdrop-blur-xl animate-in slide-in-from-top-2 text-xs font-semibold ${
                t.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                  : t.type === 'error'
                    ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                    : 'bg-[var(--card-bg,#121624)]/95 border-[var(--border-color,rgba(255,255,255,0.12))] text-[var(--text-primary,#ffffff)]'
              }`}
            >
              <div className="flex items-center space-x-2.5">
                {t.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-none" />
                )}
                {t.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 flex-none" />}
                {t.type === 'info' && <Info className="w-4 h-4 text-slate-300 flex-none" />}
                <span>{t.message}</span>
              </div>
              <button
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="ml-3 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* ========================================================================= */}
        {/* UNIFIED MODERN SAAS SIDEBAR (COLLAPSIBLE / EXPANDABLE)                    */}
        {/* ========================================================================= */}
        <aside
          className={`${
            isSidebarCollapsed ? 'w-16' : 'w-64'
          } bg-[var(--sidebar-bg,#0f121d)] border-r border-[var(--border-color,rgba(255,255,255,0.08))] flex flex-col flex-none z-20 select-none transition-all duration-200 overflow-hidden`}
        >
          {/* Top Brand Header */}
          {isSidebarCollapsed ? (
            <div className="h-14 border-b border-[var(--border-color,rgba(255,255,255,0.08))] flex items-center justify-center flex-none">
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                className="w-9 h-9 rounded-xl bg-[var(--card-bg,#121624)] hover:bg-blue-600/20 border border-[var(--border-color,rgba(255,255,255,0.08))] hover:border-blue-500/40 text-[var(--accent-blue,#3b82f6)] flex items-center justify-center transition-all cursor-pointer group shadow-sm hover:scale-105"
                title="Expand Sidebar (Ctrl+B)"
              >
                <PanelLeftOpen className="w-4.5 h-4.5 group-hover:scale-110 transition-transform" />
              </button>
            </div>
          ) : (
            <div className="h-14 border-b border-[var(--border-color,rgba(255,255,255,0.08))] flex items-center justify-between px-3.5 flex-none">
              <div
                onClick={() => setActiveTab('studio')}
                className="flex items-center space-x-2.5 cursor-pointer min-w-0"
                title="Facebook Manager"
              >
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-blue-700 to-indigo-600 text-white font-black flex items-center justify-center text-xs shadow-md shrink-0 hover:scale-105 transition-all">
                  <img src={logoImg} alt="fM" className="w-5.5 h-5.5 object-contain" />
                </div>
                <div className="min-w-0 flex-1 animate-in fade-in duration-150">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs text-[var(--text-primary,#ffffff)] tracking-wide truncate">
                      Facebook Manager
                    </span>
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-blue-500/15 border border-blue-500/30 text-blue-400">
                      1.0
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--text-muted,#64748b)] font-mono truncate">
                    Page workspace
                  </p>
                </div>
              </div>

              {/* Collapse Toggle Button */}
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(true)}
                className="p-1.5 rounded-lg text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
                title="Collapse Sidebar (Ctrl+B)"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Multi-Account Vault Summary Pill (Replaces restrictive single-account switcher) */}
          <div className="p-2.5 flex-none border-b border-[var(--border-subtle,rgba(255,255,255,0.04))]">
            <div
              onClick={() => setActiveTab('profiles')}
              className={`theme-card rounded-xl border border-[var(--border-color,rgba(255,255,255,0.08))] hover:border-blue-500/30 hover:bg-white/[0.03] cursor-pointer transition-all shadow-sm ${
                isSidebarCollapsed
                  ? 'p-2 flex justify-center items-center'
                  : 'p-2.5 flex items-center justify-between gap-2.5'
              }`}
              title="Click to view & manage Facebook Local Profiles"
            >
              {isSidebarCollapsed ? (
                <div className="relative flex items-center justify-center">
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-blue-bg,rgba(59,130,246,0.12))] text-[var(--accent-blue,#3b82f6)] flex items-center justify-center border border-[var(--accent-blue-border,rgba(59,130,246,0.25))]">
                    <Users className="w-4 h-4" />
                  </div>
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] font-mono font-bold flex items-center justify-center border-2 border-[var(--sidebar-bg,#0f121d)]">
                    {profiles.length}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[var(--accent-blue-bg,rgba(59,130,246,0.12))] text-[var(--accent-blue,#3b82f6)] flex items-center justify-center shrink-0 border border-[var(--accent-blue-border,rgba(59,130,246,0.25))]">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--text-primary,#ffffff)] truncate">
                          Local Profiles
                        </span>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      </div>
                      <p className="text-[10px] text-[var(--text-muted,#64748b)] font-mono truncate">
                        {profiles.length} ID{profiles.length === 1 ? '' : 's'} •{' '}
                        {totalAllPagesCount} Page{totalAllPagesCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <div className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-sky-400 bg-sky-500/10 border border-sky-500/20 shrink-0">
                    Ready
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Main Navigation Links */}
          <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as typeof activeTab)}
                  title={isSidebarCollapsed ? `${item.label} (${item.key})` : undefined}
                  className={`w-full flex items-center rounded-xl transition-all cursor-pointer group relative ${
                    isSidebarCollapsed
                      ? 'justify-center p-2.5'
                      : 'justify-between px-3 py-2 text-xs font-semibold'
                  } ${
                    isActive
                      ? 'bg-[var(--accent-blue-bg,rgba(59,130,246,0.15))] text-[var(--accent-blue,#3b82f6)] border border-[var(--accent-blue-border,rgba(59,130,246,0.3))] shadow-sm'
                      : 'text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)] hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <div
                    className={`flex items-center ${isSidebarCollapsed ? '' : 'space-x-2.5 min-w-0'}`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                        isActive ? 'text-[var(--accent-blue,#3b82f6)]' : ''
                      }`}
                    />
                    {!isSidebarCollapsed && (
                      <span className="truncate tracking-wide">{item.label}</span>
                    )}
                  </div>

                  {!isSidebarCollapsed && (
                    <div className="flex items-center space-x-1.5 shrink-0">
                      {item.warning === 'expired' && (
                        <span
                          className="w-2 h-2 rounded-full bg-rose-500 shadow-sm"
                          title="Account session has expired"
                        />
                      )}
                      {item.warning === 'expiring_soon' && (
                        <span
                          className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shadow-sm"
                          title="Account session expires in < 24h"
                        />
                      )}
                      {item.count !== null && item.count > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-[var(--accent-blue,#3b82f6)] text-white font-mono text-[9px] font-bold">
                          {item.count > 99 ? '99+' : item.count}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-[var(--text-muted,#64748b)] opacity-60">
                        {item.key}
                      </span>
                    </div>
                  )}

                  {isSidebarCollapsed && (
                    <>
                      {item.warning && (
                        <span
                          className={`absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full border-2 border-[var(--sidebar-bg,#0f121d)] ${
                            item.warning === 'expired'
                              ? 'bg-rose-500'
                              : 'bg-amber-400 animate-pulse'
                          }`}
                        />
                      )}
                      {item.count !== null && item.count > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--accent-blue,#3b82f6)] text-white font-mono text-[9px] font-bold flex items-center justify-center shadow-sm">
                          {item.count > 99 ? '99+' : item.count}
                        </span>
                      )}
                    </>
                  )}
                </button>
              )
            })}

            {/* Studio-Context Category Sections (Only shown when activeTab === 'studio' & expanded) */}
            {!isSidebarCollapsed && activeTab === 'studio' && (
              <div className="pt-3 mt-2 border-t border-[var(--border-subtle,rgba(255,255,255,0.06))] space-y-1 animate-in fade-in duration-150">
                <span className="text-[10px] uppercase font-mono text-[var(--text-muted,#64748b)] font-bold px-2 block">
                  Studio Workflows
                </span>

                <button
                  type="button"
                  onClick={() => setStudioCategory('reels')}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex justify-between items-center transition cursor-pointer ${
                    studioCategory === 'reels'
                      ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                      : 'hover:bg-white/[0.04] text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Reels Dispatcher</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-black/30 text-indigo-300">
                    {reelsPagesCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setStudioCategory('videos')}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex justify-between items-center transition cursor-pointer ${
                    studioCategory === 'videos'
                      ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                      : 'hover:bg-white/[0.04] text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Video className="w-3.5 h-3.5 text-blue-400" />
                    <span>Standard Videos</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-black/30 text-blue-300">
                    {videosPagesCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setStudioCategory('images')}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex justify-between items-center transition cursor-pointer ${
                    studioCategory === 'images'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'hover:bg-white/[0.04] text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Photos &amp; Images</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-black/30 text-emerald-300">
                    {imagesPagesCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setStudioCategory('manual')}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex justify-between items-center transition cursor-pointer ${
                    studioCategory === 'manual'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'hover:bg-white/[0.04] text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-amber-400" />
                    <span>Quick Composer</span>
                  </span>
                </button>
              </div>
            )}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-2.5 border-t border-[var(--border-color,rgba(255,255,255,0.08))] flex-none space-y-2">
            <button
              className="w-full py-2 theme-btn-secondary rounded-lg text-xs"
              onClick={() => setActiveTab('settings')}
              title="Browser preferences"
            >
              {isSidebarCollapsed ? 'Web' : detectedBrowser?.name || 'Set up browser'}
            </button>

            {!isSidebarCollapsed && (
              <div className="text-[10px] font-mono text-[var(--text-muted,#64748b)] flex items-center justify-between px-1">
                <span className="flex items-center gap-1 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Local workspace</span>
                </span>
                <span>Ctrl+B toggle</span>
              </div>
            )}
          </div>
        </aside>

        {/* ========================================================================= */}
        {/* 3. CENTER MAIN STAGE */}
        {/* ========================================================================= */}
        <main className="flex-1 flex flex-col min-w-0 bg-[var(--app-bg,#08090d)] overflow-hidden">
          {/* Top Command Header Bar */}
          <header className="h-14 bg-[var(--sidebar-bg,#0f121d)]/90 backdrop-blur-xl border-b border-[var(--border-color,rgba(255,255,255,0.08))] px-6 flex items-center justify-between shrink-0 z-10 gap-3">
            {/* Breadcrumb / Section Title */}
            <div className="flex items-center space-x-3 shrink-0">
              <h2 className="text-sm font-bold text-[var(--text-primary,#ffffff)] tracking-wide">
                {activeTab === 'studio'
                  ? studioCategory === 'videos'
                    ? 'Standard Videos Dispatcher'
                    : studioCategory === 'images'
                      ? 'Photos & Images Dispatcher'
                      : studioCategory === 'manual'
                        ? 'Quick Composer'
                        : 'Reels Dispatcher'
                  : navItems.find((n) => n.id === activeTab)?.label}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                  isQueueRunning
                    ? isQueuePaused
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 animate-pulse'
                    : 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                }`}
              >
                {isQueueRunning
                  ? isQueuePaused
                    ? 'Pipeline Paused'
                    : 'Pipeline Running'
                  : 'Pipeline Idle'}
              </span>
            </div>

            {/* Quick Spotlight Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              className="flex-1 max-w-md hidden md:flex items-center justify-between px-3.5 py-1.5 rounded-xl border border-[var(--border-color,rgba(255,255,255,0.08))] bg-[var(--card-bg,rgba(255,255,255,0.03))] hover:border-[var(--accent-blue,#3b82f6)]/40 hover:bg-[var(--card-bg,rgba(255,255,255,0.06))] transition-all cursor-pointer text-xs text-[var(--text-muted,#64748b)] group font-mono select-none"
              title="Open Spotlight Command Palette (Ctrl+K or Ctrl+P)"
            >
              <div className="flex items-center space-x-2.5">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted,#64748b)] group-hover:text-[var(--accent-blue,#3b82f6)] transition-colors" />
                <span className="text-[var(--text-muted,#64748b)] group-hover:text-[var(--text-primary,#ffffff)] transition-colors">
                  Search actions, queue, profiles...
                </span>
              </div>
              <div className="flex items-center space-x-1">
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--sidebar-bg,#0f121d)] border border-[var(--border-color,rgba(255,255,255,0.12))] text-[10px] text-[var(--text-muted,#94a3b8)] font-sans">
                  Ctrl
                </kbd>
                <kbd className="px-1.5 py-0.5 rounded bg-[var(--sidebar-bg,#0f121d)] border border-[var(--border-color,rgba(255,255,255,0.12))] text-[10px] text-[var(--text-muted,#94a3b8)] font-sans">
                  K
                </kbd>
              </div>
            </button>

            {/* Actions: Controls & Sliding Theme Switcher */}
            <div className="flex items-center space-x-2 shrink-0">
              {/* Queue Controls */}
              {isQueueRunning ? (
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={isQueuePaused ? handleResumeQueue : handlePauseQueue}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center space-x-1.5 shadow-sm transition cursor-pointer"
                    title={isQueuePaused ? 'Resume publishing' : 'Pause publishing'}
                  >
                    {isQueuePaused ? (
                      <Play className="w-3 h-3 fill-current" />
                    ) : (
                      <Pause className="w-3 h-3 fill-current" />
                    )}
                    <span>{isQueuePaused ? 'Resume' : 'Pause'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleEmergencyStop}
                    className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs border border-rose-500/30 flex items-center space-x-1.5 shadow-sm transition cursor-pointer"
                    title="Stop the publishing queue and cancel the active request"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartQueue()}
                  disabled={!canStart}
                  className="theme-btn-primary px-3.5 py-1.5 rounded-xl text-white font-bold text-xs flex items-center space-x-1.5 shadow-sm transition cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Start Queue</span>
                </button>
              )}

              {/* Local Data Folder Button */}
              <button
                type="button"
                onClick={handleOpenDataFolder}
                className="theme-btn-secondary flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                title="Open Data/ folder in File Explorer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--text-muted,#64748b)]" />
                <span className="hidden lg:inline">Data/ Folder</span>
              </button>

              {/* TACTILE DARK / LIGHT MODE SLIDER SWITCH */}
              <div className="flex items-center pl-1 border-l border-[var(--border-color,rgba(255,255,255,0.08))]">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className={`relative flex items-center w-14 h-7 p-0.5 rounded-full transition-colors duration-300 focus:outline-none cursor-pointer select-none ${
                    theme === 'dark'
                      ? 'bg-[#151928] border border-white/[0.12] shadow-inner'
                      : 'bg-slate-200 border border-slate-300 shadow-inner'
                  }`}
                  title={
                    theme === 'dark'
                      ? 'Switch to Daylight Light Mode'
                      : 'Switch to Obsidian Dark Mode'
                  }
                  aria-label="Toggle Dark/Light Mode"
                >
                  <div className="w-full flex items-center justify-between px-1.5 pointer-events-none">
                    <Moon
                      className={`w-3 h-3 transition-opacity ${theme === 'dark' ? 'text-indigo-300 opacity-90' : 'text-slate-400 opacity-40'}`}
                    />
                    <Sun
                      className={`w-3 h-3 transition-opacity ${theme === 'light' ? 'text-amber-500 opacity-90' : 'text-slate-500 opacity-40'}`}
                    />
                  </div>
                  <div
                    className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full flex items-center justify-center shadow-md transform transition-all duration-300 ${
                      theme === 'dark'
                        ? 'translate-x-0 bg-gradient-to-tr from-indigo-500 to-blue-600 text-white'
                        : 'translate-x-7 bg-white text-amber-500 border border-slate-300'
                    }`}
                  >
                    {theme === 'dark' ? (
                      <Moon className="w-3 h-3 fill-current" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 fill-current text-amber-500" />
                    )}
                  </div>
                </button>

                {/* Keyboard Shortcuts Trigger Button */}
                <button
                  type="button"
                  onClick={() => setIsShortcutsOpen(true)}
                  className="theme-btn-secondary p-1.5 rounded-xl text-xs font-medium cursor-pointer ml-1"
                  title="Keyboard Shortcuts Cheat-Sheet (? or F1)"
                >
                  <Keyboard className="w-4 h-4 text-[var(--text-muted,#64748b)] hover:text-[var(--text-primary,#ffffff)]" />
                </button>
              </div>
            </div>
          </header>

          {/* Real-time Session Crash Recovery Banner */}
          <CrashRecoveryBanner onQueueStarted={reloadData} />

          {/* Style 2: SaaS Fleet Pulse Bar */}
          <FleetPulseBar
            profilesCount={profiles.length}
            pagesCount={totalAllPagesCount}
            queueCount={queue.length}
            canStart={canStart}
            isQueueRunning={isQueueRunning}
            isQueuePaused={isQueuePaused}
            onOpenProfiles={() => setActiveTab('profiles')}
            onStartQueue={() => void handleStartQueue()}
            onPauseQueue={isQueuePaused ? handleResumeQueue : handlePauseQueue}
            onEmergencyStop={handleEmergencyStop}
          />

          {/* View Workspace */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[var(--app-bg,#08090d)]">
            <div hidden={activeTab !== 'studio'}>
              <StudioView
                active={activeTab === 'studio'}
                account={account}
                onAddToQueue={handleAddToQueue}
                onStartQueue={handleStartQueue}
                onNavigateToQueue={() => setActiveTab('queue')}
                onNavigateToAutoPilot={() => setActiveTab('autopilot')}
                showToast={showToast}
                selectedCategory={studioCategory}
                onCategoryChange={setStudioCategory}
              />
            </div>

            {activeTab === 'autopilot' && (
              <AutoPilotView
                account={account}
                profiles={profiles}
                showToast={showToast}
                onNavigateToQueue={() => setActiveTab('queue')}
              />
            )}

            <div hidden={activeTab !== 'downloader'}>
              <BulkDownloaderView
                account={account}
                onAddToQueue={handleAddToQueue}
                onNavigateToStudio={() => setActiveTab('studio')}
                showToast={showToast}
              />
            </div>

            {activeTab === 'profiles' && (
              <ProfilesView
                onProfileChanged={reloadData}
                showToast={showToast}
                onNavigateToPages={() => setActiveTab('pages')}
              />
            )}

            {activeTab === 'pages' && (
              <PagesDirectoryView
                onProfileChanged={reloadData}
                onNavigateToCreator={() => setActiveTab('creator')}
                showToast={showToast}
              />
            )}

            <div className={activeTab === 'creator' ? 'block' : 'hidden'}>
              <PageSetupView
                profiles={profiles}
                activeId={account?.id}
                onProfileChanged={reloadData}
                onNavigateToDirectory={() => setActiveTab('pages')}
                showToast={showToast}
              />
            </div>

            <div hidden={activeTab !== 'csvbuilder'}>
              <BulkCsvBuilderView
                onQueued={setQueue}
                onNavigateToQueue={() => setActiveTab('queue')}
                showToast={showToast}
              />
            </div>

            {activeTab === 'queue' && (
              <QueueView
                queue={queue}
                isRunning={isQueueRunning}
                isPaused={isQueuePaused}
                queueStatus={queueStatus}
                settings={settings}
                onSaveSettings={handleSaveSettings}
                showToast={showToast}
                onStartQueue={() => void handleStartQueue()}
                onPauseQueue={handlePauseQueue}
                onResumeQueue={handleResumeQueue}
                onEmergencyStop={handleEmergencyStop}
                onStopQueue={handleStopQueue}
                onClearQueue={handleClearQueue}
                onRemoveItem={handleRemoveQueueItem}
                onPublishNow={handlePublishNow}
                onAddVideosClick={() => {
                  setActiveTab('studio')
                  setStudioCategory('reels')
                }}
                onReorderQueue={(newQ) => setQueue(newQ)}
              />
            )}

            {activeTab === 'history' && (
              <HistoryLogsView
                history={history}
                logs={logs}
                onClearHistory={handleClearHistory}
                onClearLogs={handleClearLogs}
              />
            )}

            <div hidden={activeTab !== 'settings'}>
              <SettingsView
                active={activeTab === 'settings'}
                onBrowserDetected={setDetectedBrowser}
                profiles={profiles}
                settings={settings}
                onSaveSettings={handleSaveSettings}
                showToast={showToast}
              />
            </div>
          </div>

          {/* Bottom Status Strip (Theme 09 Status Bar) */}
          <footer className="h-9 border-t border-[var(--border-color,rgba(255,255,255,0.08))] px-6 flex items-center justify-between bg-[var(--sidebar-bg,#0f121d)]/80 text-[11px] font-mono text-[var(--text-muted,#64748b)] shrink-0 select-none">
            <div className="flex items-center space-x-4">
              <span>
                Active profile:{' '}
                <strong className="text-[var(--text-primary,#ffffff)]">
                  {activeProfile?.name || 'None'}
                </strong>
              </span>
              <span>•</span>
              <span>Browser: {detectedBrowser?.name || 'Unavailable'}</span>
            </div>
            <div className="flex items-center space-x-3">
              <span>
                Pipeline:{' '}
                <strong className="text-[var(--accent-blue,#3b82f6)]">
                  {pendingCount} pending
                </strong>
              </span>
              <span>•</span>
              <span>
                Published:{' '}
                <strong className="text-[var(--text-primary,#ffffff)]">
                  {publishedRows(history).length}
                </strong>
              </span>
            </div>
          </footer>
        </main>
      </div>

      {/* Phase 5: Command Palette Modal */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={paletteCommands}
      />

      {/* Phase 5: Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} />
    </div>
  )
}
