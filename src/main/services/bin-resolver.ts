import * as fs from 'node:fs'
import * as path from 'node:path'
import { app } from 'electron'

export class BinResolver {
  static getBinaries(): {
    ffmpegPath?: string
    ffprobePath?: string
    ytDlpPath?: string
    binDir?: string
  } {
    const roots = [
      path.join(app.getAppPath(), 'bin'),
      path.join(process.resourcesPath || app.getAppPath(), 'bin'),
      ...(process.env.PATH || '').split(path.delimiter)
    ]
    function resolve(name: string): string | undefined {
      for (const dir of roots) {
        if (!path.isAbsolute(dir)) continue
        const candidate = path.join(dir, name + (process.platform === 'win32' ? '.exe' : ''))
        try {
          fs.accessSync(candidate, fs.constants.X_OK)
          if (fs.statSync(candidate).isFile()) return candidate
        } catch {
          continue
        }
      }
      return undefined
    }
    const ffmpegPath = resolve('ffmpeg')
    return {
      ffmpegPath,
      ffprobePath: resolve('ffprobe'),
      ytDlpPath: resolve('yt-dlp'),
      binDir: ffmpegPath ? path.dirname(ffmpegPath) : undefined
    }
  }
  static getFfmpegPath(): string {
    const file = this.getBinaries().ffmpegPath
    if (!file) throw new Error('FFmpeg missing. Install it on PATH and restart Facebook Manager.')
    return file
  }
  static getYtDlpPath(): string {
    const file = this.getBinaries().ytDlpPath
    if (!file) throw new Error('yt-dlp missing. Install it on PATH and restart Facebook Manager.')
    return file
  }
  static getBinDir(): string {
    return this.getBinaries().binDir || ''
  }
}
