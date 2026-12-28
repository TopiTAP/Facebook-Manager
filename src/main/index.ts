import { app, dialog, BrowserWindow, Tray, Menu, nativeImage, screen, protocol } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'node:url'
import { BrowserFinder } from './automation/browser-finder'
import { BackupService } from './services/backup-service'
import { TikTokMonitorService } from './services/tiktok-monitor-service'
import { VideoDownloaderService } from './services/video-downloader-service'
import { previewResponse } from './services/media-preview'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerIpcHandlers } from './ipc/handlers'
import { AppStore } from './db/store'
import { QueueService } from './services/queue-service'
import { FolderWatcherService } from './services/folder-watcher-service'
import { DiscordWebhookService } from './services/discord-webhook-service'
import { CrashRecoveryService } from './services/crash-recovery-service'
import { DataPathManager } from './db/data-paths'
import { isPendingPost } from '../shared/reports'

// Prevent Chromium disk cache blockfile corruption (e.g. Failing CreateMapBlock)
app.commandLine.appendSwitch('disable-http-cache')

// Register standard privileged media streaming scheme before app ready
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media-stream',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
])

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

export function updateTrayStatus(): void {
  if (!tray || tray.isDestroyed()) return

  try {
    const isRunning = QueueService.isQueueRunning()
    const isPaused = QueueService.isQueuePaused()
    const store = AppStore.getInstance()
    const queue = store.getQueue()
    const pendingCount = queue.filter(isPendingPost).length
    const drafts = queue.filter((p) => p.status === 'idle' && p.publishMode === 'draft').length
    const held = queue.filter((p) => p.status === 'review' || p.status === 'failed').length
    const activeCount = queue.filter(
      (p) => p.status === 'uploading' || p.status === 'editing' || p.status === 'sharing'
    ).length
    const completedCount = queue.filter((p) => p.status === 'completed').length

    let statusHeader = 'Queue: Idle (0 pending)'
    let tooltipText = 'Facebook Manager'

    if (isRunning) {
      if (isPaused) {
        statusHeader = `Queue Paused: ${pendingCount} pending`
        tooltipText = `Facebook Manager - Paused (${pendingCount} pending)`
      } else if (activeCount > 0) {
        statusHeader = `Publishing: ${activeCount} active, ${pendingCount} pending`
        tooltipText = `Facebook Manager - Publishing (${pendingCount} pending)`
      } else {
        statusHeader = `Queue Running: ${pendingCount} pending`
        tooltipText = `Facebook Manager - Running (${pendingCount} pending)`
      }
    } else if (held || activeCount) {
      statusHeader = `Check pipeline: ${held + activeCount} need attention`
      tooltipText = `Facebook Manager - ${statusHeader}`
    } else if (pendingCount > 0) {
      statusHeader = `Queue Stopped: ${pendingCount} pending`
      tooltipText = `Facebook Manager - Stopped (${pendingCount} pending)`
    } else if (drafts) {
      statusHeader = `Queue: ${drafts} local draft(s)`
      tooltipText = `Facebook Manager - ${statusHeader}`
    } else if (completedCount > 0) {
      statusHeader = `All Completed: ${completedCount} finished`
      tooltipText = `Facebook Manager - All ${completedCount} finished`
    }

    tray.setToolTip(tooltipText)

    const contextMenu = Menu.buildFromTemplate([
      {
        label: statusHeader,
        enabled: false
      },
      { type: 'separator' },
      {
        label: 'Open Facebook Manager',
        click: () => {
          if (mainWindow) {
            mainWindow.show()
            mainWindow.focus()
          }
        }
      },
      { type: 'separator' },
      ...(isRunning
        ? [
            {
              label: isPaused ? 'Resume Queue Automation' : 'Pause Queue Automation',
              click: () => {
                if (isPaused) {
                  QueueService.resumeQueue(mainWindow)
                } else {
                  QueueService.pauseQueue(mainWindow)
                }
                updateTrayStatus()
              }
            },
            {
              label: 'Stop Queue Automation',
              click: () => {
                QueueService.stopQueue()
                updateTrayStatus()
              }
            },
            {
              label: 'Emergency Stop',
              click: () => {
                QueueService.emergencyStop(mainWindow)
                updateTrayStatus()
              }
            }
          ]
        : [
            {
              label: 'Start Queue Automation',
              enabled: pendingCount > 0 && !QueueService.getCircuitBreakerStatus().isTripped,
              click: () => {
                void QueueService.startQueue(mainWindow).catch(() =>
                  dialog.showErrorBox('Queue', 'Unable to start. Check the pipeline.')
                )
                updateTrayStatus()
              }
            }
          ]),
      { type: 'separator' },
      {
        label: 'Quit Application',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])
    tray.setContextMenu(contextMenu)
  } catch (err) {
    console.error('Failed to update tray status:', err)
  }
}

function createTray(): void {
  const iconPath = join(__dirname, '../../resources/icon.png')
  const icon = nativeImage.createFromPath(iconPath)

  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
  tray.setToolTip('Facebook Manager')

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show()
      mainWindow.focus()
    }
  })

  // Hook QueueService status changes to live tray updates
  QueueService.setOnStatusChangeHook(() => {
    updateTrayStatus()
  })

  updateTrayStatus()
}

function createWindow(): void {
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width, height } = primaryDisplay.workAreaSize

  mainWindow = new BrowserWindow({
    width: Math.min(1600, width),
    height: Math.min(1000, height),
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    title: 'Facebook Manager',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.maximize()
    mainWindow?.show()
    mainWindow?.focus()
  })

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true)
  })

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false)
  })

  mainWindow.on('close', (event) => {
    const store = AppStore.getInstance()
    const settings = store.getSettings()
    if (!isQuitting && settings.minimizeToTray !== false) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    void BrowserFinder.open(details.url, AppStore.getInstance().getSettings().browserPath).catch(
      () =>
        dialog.showErrorBox(
          'Cannot open link',
          'Check browser preferences and the website address.'
        )
    )
    return { action: 'deny' }
  })

  const rendererUrl =
    is.dev && process.env.ELECTRON_RENDERER_URL
      ? new URL(process.env.ELECTRON_RENDERER_URL).href
      : pathToFileURL(join(__dirname, '../renderer/index.html')).href
  // Reset and restore reload the workspace. Keep the window on the exact app URL.
  mainWindow.webContents.on('will-navigate', (event) => {
    if (event.url !== rendererUrl) event.preventDefault()
  })
  registerIpcHandlers(mainWindow)
  mainWindow.loadURL(rendererUrl)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    mainWindow?.restore()
    mainWindow?.show()
    mainWindow?.focus()
  })
  app
    .whenReady()
    .then(() => {
      electronApp.setAppUserModelId('com.facebookmanager.app')

      // Stream local media files safely to renderer HTML5 <video> elements
      protocol.handle('media-stream', (request) =>
        previewResponse(request, AppStore.getInstance().getQueue())
      )

      app.on('browser-window-created', (_, window) => {
        optimizer.watchWindowShortcuts(window)
      })

      const store = AppStore.getInstance()

      createWindow()
      createTray()
      CrashRecoveryService.initialize(mainWindow)
      updateTrayStatus()
      FolderWatcherService.initialize(mainWindow)
      const maintain = (): void => {
        try {
          if (
            BackupService.runScheduledBackupIfDue().performed &&
            mainWindow &&
            !mainWindow.isDestroyed()
          )
            mainWindow.webContents.send('backup:completed', store.getSettings().lastBackupDate)
        } catch {
          dialog.showErrorBox(
            'Backup failed',
            'Check available disk space and workspace permissions.'
          )
        }
      }
      maintain()
      setInterval(maintain, 3600000).unref()
      let lastDay = new Date().toDateString()
      setInterval(() => {
        const today = new Date().toDateString()
        if (today === lastDay) return
        lastDay = today
        if (mainWindow && !mainWindow.isDestroyed())
          mainWindow.webContents.send('queue:daily-stats-updated')
        try {
          if (store.getSettings().autoPilot247Enabled) QueueService.replenishNow(mainWindow)
        } catch {
          dialog.showErrorBox('Folder scan failed', 'Review Page folder settings.')
        }
      }, 60000).unref()

      // Phase 3: Automated Weekly Report Discord Webhook Check (hourly check)
      setInterval(
        () => {
          try {
            const s = AppStore.getInstance().getSettings()
            if (s.discordWeeklyReportEnabled === true && s.discordWebhookUrl) {
              const now = new Date()
              const targetDay = s.discordWeeklyReportDay ?? 1 // 1 = Monday
              if (now.getDay() === targetDay) {
                const lastSent = s.lastWeeklyReportSent
                  ? new Date(s.lastWeeklyReportSent).getTime()
                  : 0
                if (Date.now() - lastSent > 5 * 24 * 3600 * 1000) {
                  DiscordWebhookService.sendWeeklyReport().catch(() => null)
                }
              }
            }
          } catch {}
        },
        60 * 60 * 1000
      )

      app.on('activate', () => mainWindow?.show())
    })
    .catch(() => {
      dialog.showErrorBox(
        'Workspace unavailable',
        'Startup stopped to protect your files. Check disk permissions or restore a verified copy. Workspace: ' +
          DataPathManager.workspacePath()
      )
      app.quit()
    })
}

app.on('before-quit', () => {
  isQuitting = true
  QueueService.stopQueue()
  VideoDownloaderService.cancelBatch()
  FolderWatcherService.stopWatching()
  TikTokMonitorService.stopScheduler()
})

app.on('window-all-closed', () => {
  app.quit()
})
