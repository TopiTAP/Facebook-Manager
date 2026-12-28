import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import { AppStore } from '../db/store'

export class MediaIndex {
  /**
   * Memory-efficient streaming SHA-256 hash calculation (never loads entire file into RAM)
   */
  public static async getFileHash(filePath: string): Promise<string> {
    if (!fs.existsSync(filePath)) return ''
    return new Promise((resolve) => {
      try {
        const hash = crypto.createHash('sha256')
        const stream = fs.createReadStream(filePath)
        stream.on('data', (chunk) => hash.update(chunk))
        stream.on('end', () => resolve(hash.digest('hex')))
        stream.on('error', () => resolve(''))
      } catch {
        resolve('')
      }
    })
  }

  /**
   * Phase 2: Duplicate Video Detector
   * Calculates SHA-256 hash for multiple files and checks against AppStore's postedVideoHashes.
   */
  public static async checkBatchDuplicates(filePaths: string[]): Promise<
    Record<
      string,
      {
        isDuplicate: boolean
        hash: string
        previousFileName?: string
        postedAt?: string
        pageName?: string
      }
    >
  > {
    const store = AppStore.getInstance()
    const results: Record<
      string,
      {
        isDuplicate: boolean
        hash: string
        previousFileName?: string
        postedAt?: string
        pageName?: string
      }
    > = {}

    for (const fp of filePaths) {
      if (!fs.existsSync(fp)) continue
      const hash = await this.getFileHash(fp)
      if (!hash) continue

      const status = store.isHashPosted(hash)
      results[fp] = {
        isDuplicate: status.isDuplicate,
        hash,
        previousFileName: status.fileName,
        postedAt: status.postedAt,
        pageName: status.pageName
      }
    }

    return results
  }

  /**
   * Phase 2: Post Type Auto-Detector
   * Identifies if a file is a Reel, standard Video, or Image based on extension and properties.
   */
  public static detectPostType(filePath: string): {
    postType: 'reel' | 'video' | 'image'
    reason: string
  } {
    const ext = path.extname(filePath).toLowerCase()
    const name = path.basename(filePath).toLowerCase()

    const videoExts = ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.wmv']
    const imageExts = ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif']

    if (imageExts.includes(ext)) {
      return { postType: 'image', reason: 'Image file format detected' }
    }

    if (videoExts.includes(ext)) {
      if (
        name.includes('reel') ||
        name.includes('short') ||
        name.includes('tiktok') ||
        name.includes('clip')
      ) {
        return { postType: 'reel', reason: 'Short-form clip keyword matched' }
      }

      // Check file size heuristic (< 85MB typically represents short Reels)
      try {
        const stats = fs.statSync(filePath)
        if (stats.size < 85 * 1024 * 1024) {
          return { postType: 'reel', reason: 'File size suitable for short-form Reel' }
        }
      } catch {}

      return { postType: 'video', reason: 'Standard long-form video format' }
    }

    return { postType: 'reel', reason: 'Defaulting to Reel' }
  }
}
