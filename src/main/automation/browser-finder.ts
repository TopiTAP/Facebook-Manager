import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

import { spawn } from 'node:child_process'
import type { DetectedBrowser } from '../../shared/types'

export class BrowserFinder {
  private static executable(file: string): boolean {
    if (!path.isAbsolute(file) || /^[\\/]{2}/.test(file)) return false
    try {
      fs.accessSync(file, fs.constants.X_OK)
      if (!fs.statSync(file).isFile()) return false
      if (process.platform === 'win32') {
        if (
          !/^(chrome|msedge|opera|brave|vivaldi|chromium|firefox|launcher)\.exe$/i.test(
            path.basename(file)
          )
        )
          return false
        if (
          path.basename(file).toLowerCase() === 'launcher.exe' &&
          !/^Opera( GX)?$/i.test(path.basename(path.dirname(file)))
        )
          return false
        const fd = fs.openSync(file, 'r')
        try {
          const header = Buffer.alloc(2)
          fs.readSync(fd, header, 0, 2, 0)
          return header.toString() === 'MZ'
        } finally {
          fs.closeSync(fd)
        }
      }
      return /^(Google Chrome|Microsoft Edge|Brave Browser|chromium(-browser)?|google-chrome(-stable)?|brave-browser|microsoft-edge|opera|vivaldi|firefox)$/i.test(
        path.basename(file)
      )
    } catch {
      return false
    }
  }

  static async open(address: string, preference?: string): Promise<boolean> {
    const url = new URL(address)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      !/(^|\.)(facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be)$/.test(url.hostname)
    )
      throw new Error('Unsupported website')
    const browser = this.findBestBrowser(preference)
    if (!browser)
      throw new Error('Selected browser unavailable. Rescan in System Preferences or choose Auto.')
    return new Promise((resolve, reject) => {
      const child = spawn(browser.executablePath, [url.href], {
        stdio: 'ignore',
        detached: true,
        shell: false
      })
      child.once('error', () =>
        reject(new Error('Browser could not open. Check System Preferences.'))
      )
      child.once('spawn', () => {
        child.unref()
        resolve(true)
      })
    })
  }
  /**
   * List of candidate browser paths across 32-bit, 64-bit and LocalAppData paths
   */
  public static getAllInstalledBrowsers(): DetectedBrowser[] {
    const browsers: DetectedBrowser[] = []
    const isWindows = process.platform === 'win32'

    if (!isWindows) {
      // macOS / Linux candidates
      const unixCandidates = [
        {
          name: 'Mozilla Firefox',
          path: '/usr/bin/firefox',
          type: 'firefox' as const,
          channel: undefined
        },
        {
          name: 'Mozilla Firefox',
          path: '/Applications/Firefox.app/Contents/MacOS/firefox',
          type: 'firefox' as const,
          channel: undefined
        },
        {
          name: 'Chromium',
          path: '/usr/bin/chromium',
          type: 'chromium' as const,
          channel: 'chromium' as const
        },
        {
          name: 'Brave',
          path: '/usr/bin/brave-browser',
          type: 'brave' as const,
          channel: undefined
        },
        {
          name: 'Microsoft Edge',
          path: '/usr/bin/microsoft-edge',
          type: 'edge' as const,
          channel: 'msedge' as const
        },
        {
          name: 'Google Chrome',
          path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          type: 'chrome' as const,
          channel: 'chrome' as const
        },
        {
          name: 'Microsoft Edge',
          path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          type: 'edge' as const,
          channel: 'msedge' as const
        },
        {
          name: 'Brave Browser',
          path: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
          type: 'brave' as const
        },
        {
          name: 'Chromium',
          path: '/usr/bin/chromium-browser',
          type: 'chromium' as const,
          channel: 'chromium' as const
        },
        {
          name: 'Google Chrome Linux',
          path: '/usr/bin/google-chrome',
          type: 'chrome' as const,
          channel: 'chrome' as const
        }
      ]
      for (const cand of unixCandidates) {
        if (this.executable(cand.path) && !browsers.some((b) => b.type === cand.type)) {
          browsers.push({
            name: cand.name,
            executablePath: cand.path,
            channel: cand.channel,
            type: cand.type,
            isDefaultAvailable: true
          })
        }
      }
      return browsers
    }

    // Windows Program Files & LocalAppData resolution
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files'
    const progFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')

    const winCandidates: {
      name: string
      paths: string[]
      type: DetectedBrowser['type']
      channel?: DetectedBrowser['channel']
    }[] = [
      {
        name: 'Microsoft Edge',
        type: 'edge',
        channel: 'msedge',
        paths: [
          path.join(progFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(progFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
        ]
      },
      {
        name: 'Google Chrome',
        type: 'chrome',
        channel: 'chrome',
        paths: [
          path.join(progFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(progFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
        ]
      },
      {
        name: 'Brave Browser',
        type: 'brave',
        paths: [
          path.join(progFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
          path.join(progFilesX86, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
          path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
        ]
      },
      {
        name: 'Chromium',
        type: 'chromium',
        channel: 'chromium',
        paths: [
          path.join(progFiles, 'Chromium', 'Application', 'chrome.exe'),
          path.join(progFilesX86, 'Chromium', 'Application', 'chrome.exe'),
          path.join(localAppData, 'Chromium', 'Application', 'chrome.exe')
        ]
      },
      {
        name: 'Mozilla Firefox',
        type: 'firefox',
        paths: [progFiles, progFilesX86, localAppData].map((dir) =>
          path.join(dir, 'Mozilla Firefox', 'firefox.exe')
        )
      },
      {
        name: 'Opera',
        type: 'opera',
        paths: [
          path.join(localAppData, 'Programs', 'Opera', 'launcher.exe'),
          path.join(progFiles, 'Opera', 'launcher.exe'),
          path.join(localAppData, 'Programs', 'Opera GX', 'launcher.exe')
        ]
      },
      {
        name: 'Vivaldi',
        type: 'vivaldi',
        paths: [
          path.join(localAppData, 'Vivaldi', 'Application', 'vivaldi.exe'),
          path.join(progFiles, 'Vivaldi', 'Application', 'vivaldi.exe')
        ]
      }
    ]

    for (const cand of winCandidates) {
      for (const p of cand.paths) {
        if (this.executable(p)) {
          browsers.push({
            name: cand.name,
            executablePath: p,
            channel: cand.channel,
            type: cand.type,
            isDefaultAvailable: true
          })
          break // Pick highest priority path for this browser type
        }
      }
    }

    return browsers
  }

  /**
   * Selects the most optimal browser available on this system.
   * Auto-falls back to Chrome/Brave/Chromium if Edge is missing on older Windows machines.
   */
  public static findBestBrowser(customOverridePath?: string): DetectedBrowser | null {
    // Check if custom path provided and valid
    if (customOverridePath?.trim()) {
      if (!this.executable(customOverridePath)) return null
      const standard = this.getAllInstalledBrowsers().find(
        (b) => b.executablePath === customOverridePath
      )
      if (standard) return standard
      return {
        name: 'Custom Browser',
        executablePath: customOverridePath,
        type: 'custom',
        isDefaultAvailable: true
      }
    }

    const available = this.getAllInstalledBrowsers()
    if (available.length > 0) {
      // 1. Prefer Edge if present
      const edge = available.find((b) => b.type === 'edge')
      if (edge) return edge

      // 2. Fallback to Google Chrome (especially Windows 7 / 8 where Edge is missing)
      const chrome = available.find((b) => b.type === 'chrome')
      if (chrome) return chrome

      // 3. Fallback to Brave
      const brave = available.find((b) => b.type === 'brave')
      if (brave) return brave

      // 4. Return the first remaining supported browser.
      return available[0]
    }

    return null
  }

  /**
   * System OS Diagnostic information
   */
  public static getSystemDiagnostics(): {
    osRelease: string
    isLegacyWindows: boolean
    freeMemMB: number
    installedBrowsers: string[]
  } {
    const isWindows = process.platform === 'win32'
    const release = os.release()
    // Windows 7 (6.1), Windows 8 (6.2), Windows 8.1 (6.3)
    const isLegacyWindows =
      isWindows &&
      (release.startsWith('6.1') || release.startsWith('6.2') || release.startsWith('6.3'))
    const installed = this.getAllInstalledBrowsers().map((b) => b.name)

    return {
      osRelease: release,
      isLegacyWindows,
      freeMemMB: Math.round(os.freemem() / (1024 * 1024)),
      installedBrowsers: installed
    }
  }
}
