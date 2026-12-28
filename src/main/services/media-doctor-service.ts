import * as fs from 'fs'
import * as path from 'path'

export interface MediaValidationResult {
  isValid: boolean
  mediaType: 'video' | 'image' | 'unknown'
  fileSize: number
  reason?: string
}

export class MediaDoctorService {
  private static readonly VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.avi', '.webm'])
  private static readonly IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

  /**
   * Check the local file and common container signatures. This is not a decoder.
   */
  public static validateMediaFile(filePath?: string): MediaValidationResult {
    if (!filePath || !fs.existsSync(filePath)) {
      return {
        isValid: false,
        mediaType: 'unknown',
        fileSize: 0,
        reason: 'File does not exist on disk'
      }
    }

    try {
      const stat = fs.lstatSync(filePath)
      if (!stat.isFile()) {
        return {
          isValid: false,
          mediaType: 'unknown',
          fileSize: 0,
          reason: 'Select a regular media file'
        }
      }

      // Reject 0-byte or suspiciously small stub files (< 1 KB)
      if (stat.size < 1024) {
        return {
          isValid: false,
          mediaType: 'unknown',
          fileSize: stat.size,
          reason: `Corrupted or 0-byte file (Size: ${stat.size} bytes)`
        }
      }

      const ext = path.extname(filePath).toLowerCase()
      const isVideo = this.VIDEO_EXTS.has(ext)
      const isImage = this.IMAGE_EXTS.has(ext)

      if (!isVideo && !isImage) {
        return {
          isValid: false,
          mediaType: 'unknown',
          fileSize: stat.size,
          reason: `Unsupported file extension (${ext})`
        }
      }

      // Read initial 64-byte binary magic header
      const buffer = Buffer.alloc(64)
      let fd: number | null = null
      let bytesRead = 0
      try {
        fd = fs.openSync(filePath, 'r')
        bytesRead = fs.readSync(fd, buffer, 0, 64, 0)
      } finally {
        if (fd !== null) {
          try {
            fs.closeSync(fd)
          } catch {}
        }
      }

      if (bytesRead < 16) {
        return {
          isValid: false,
          mediaType: isVideo ? 'video' : 'image',
          fileSize: stat.size,
          reason: 'Truncated binary header (less than 16 bytes)'
        }
      }

      // 1. Inspect Video Magic Signatures
      if (isVideo) {
        const boxSize = buffer.readUInt32BE(0)
        const hasMp4Box =
          ['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide'].includes(
            buffer.toString('latin1', 4, 8)
          ) &&
          (boxSize === 0 ||
            (boxSize === 1
              ? buffer.readBigUInt64BE(8) >= 16n && buffer.readBigUInt64BE(8) <= BigInt(stat.size)
              : boxSize >= 8 && boxSize <= stat.size))

        // Matroska / WebM: starts with 0x1A 0x45 0xDF 0xA3
        const isMatroska =
          buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3

        // AVI: starts with 'RIFF' and contains 'AVI '
        const isAvi =
          buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'AVI '

        if (!(ext === '.avi' ? isAvi : ['.mkv', '.webm'].includes(ext) ? isMatroska : hasMp4Box)) {
          return {
            isValid: false,
            mediaType: 'video',
            fileSize: stat.size,
            reason: 'Video header is damaged or does not match the file extension'
          }
        }

        return { isValid: true, mediaType: 'video', fileSize: stat.size }
      }

      // 2. Inspect Image Magic Signatures
      if (isImage) {
        // JPEG: 0xFF 0xD8 0xFF
        const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff

        // PNG: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A (\x89PNG\r\n\x1a\n)
        const isPng = buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))

        // WebP: starts with 'RIFF' and offset 8..12 is 'WEBP'
        const isWebp =
          buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
          buffer.slice(8, 12).toString('ascii') === 'WEBP'

        // GIF: starts with 'GIF87a' or 'GIF89a'
        const gifSig = buffer.slice(0, 6).toString('ascii')
        const isGif = gifSig === 'GIF87a' || gifSig === 'GIF89a'

        if (
          !{ '.jpg': isJpeg, '.jpeg': isJpeg, '.png': isPng, '.webp': isWebp, '.gif': isGif }[ext]
        ) {
          return {
            isValid: false,
            mediaType: 'image',
            fileSize: stat.size,
            reason: 'Image header is damaged or does not match the file extension'
          }
        }

        return { isValid: true, mediaType: 'image', fileSize: stat.size }
      }

      return { isValid: true, mediaType: 'unknown', fileSize: stat.size }
    } catch (err) {
      return {
        isValid: false,
        mediaType: 'unknown',
        fileSize: 0,
        reason: `Inspection error: ${err instanceof Error ? err.message : String(err)}`
      }
    }
  }
}
