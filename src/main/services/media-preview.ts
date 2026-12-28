import { openAsBlob } from 'node:fs'
import { extname, isAbsolute } from 'node:path'
import type { ReelPost } from '../../shared/types'
import { MediaDoctorService } from './media-doctor-service'

const formats = new Map([
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime'],
  ['.mkv', 'video/x-matroska'],
  ['.avi', 'video/x-msvideo']
])

export async function previewResponse(request: Request, queue: ReelPost[]): Promise<Response> {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 })
  const url = new URL(request.url)
  const file = url.searchParams.get('path')
  const type = file && formats.get(extname(file).toLowerCase())
  if (
    !file ||
    !type ||
    url.hostname !== 'file' ||
    !isAbsolute(file) ||
    /^[\\/]{2}/.test(file) ||
    !queue.some((item) => item.videoPath === file)
  )
    return new Response(null, { status: 403 })

  try {
    if (!MediaDoctorService.validateMediaFile(file).isValid)
      return new Response(null, { status: 404 })
    // Keep the response file-backed. Electron's file: fetch can ignore byte-range headers.
    const blob = await openAsBlob(file, { type })
    const headers = new Headers({
      'Accept-Ranges': 'bytes',
      'Content-Type': type,
      'Cache-Control': 'no-store'
    })
    const range = request.headers.get('range')
    let start = 0,
      end = blob.size - 1
    if (range !== null) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim())
      if (match?.[1]) {
        start = Number(match[1])
        if (match[2]) end = Math.min(end, Number(match[2]))
      } else if (match?.[2]) start = Math.max(0, blob.size - Number(match[2]))
      else start = blob.size
      if (start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
        headers.set('Content-Range', `bytes */${blob.size}`)
        return new Response(null, { status: 416, headers })
      }
      headers.set('Content-Range', `bytes ${start}-${end}/${blob.size}`)
    }
    headers.set('Content-Length', String(end - start + 1))
    return new Response(request.method === 'HEAD' ? null : blob.slice(start, end + 1), {
      status: range === null ? 200 : 206,
      headers
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
