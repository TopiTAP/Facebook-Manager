import * as fs from 'node:fs'
import * as path from 'node:path'
import type { ReelPost } from '../../shared/types'
import { MediaDoctorService } from './media-doctor-service'

const graph = 'https://graph.facebook.com/v24.0'
type Reply = {
  id?: string
  name?: string
  post_id?: string
  video_id?: string
  upload_url?: string
  success?: boolean
  published?: boolean
}
export class RejectedRequest extends Error {}

async function request(
  url: string,
  token: string,
  signal: AbortSignal,
  body?: BodyInit,
  size?: number
): Promise<Reply> {
  const headers: Record<string, string> = { Authorization: 'Bearer ' + token }
  if (size !== undefined)
    Object.assign(headers, {
      Authorization: 'OAuth ' + token,
      offset: '0',
      file_size: String(size),
      'Content-Type': 'application/octet-stream'
    })
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(body ? 600000 : 20000)]),
    body
  })
  if (!response.ok) {
    if ([400, 401, 403, 404].includes(response.status))
      throw new RejectedRequest(
        `Meta rejected the request (${response.status}). Check Page permissions and media.`
      )
    throw new Error('Unconfirmed Meta response')
  }
  return (await response.json()) as Reply
}

// Authorized Page access is scoped to the current process. Tokens never go into exports or logs.
export class PageApi {
  private static access = new Map<string, string>()
  private static revision = 0
  static clear(id?: string): void {
    this.revision++
    if (id) this.access.delete(id)
    else this.access.clear()
  }
  static connected(): string[] {
    return [...this.access.keys()]
  }
  static async connect(id: string, value: string): Promise<string> {
    const revision = ++this.revision
    const token = value.trim()
    if (!/^\d+$/.test(id) || !token) throw new Error('Enter an authorized Page token.')
    const reply = await request(
      graph + '/me?fields=id,name',
      token,
      new AbortController().signal
    ).catch(() => {
      throw new Error('Page authorization failed. Check permissions and connection.')
    })
    if (reply.id !== id || !reply.name)
      throw new Error('Token does not match the selected Page ID.')
    if (revision !== this.revision) throw new Error('Page selection changed. Connect again.')
    this.access.set(id, token)
    return reply.name
  }
  static validate(post: ReelPost, id: string): void {
    if (!this.access.has(id)) throw new Error('Connect the Page in Local Profiles first.')
    if (post.crossPostToInstagram || post.shareToStory || post.customThumbnailPath)
      throw new Error(
        'Instagram, Stories and custom covers require manual review in Business Suite. Disable these options to use the Page API.'
      )
    if (post.postType === 'text') {
      if (!post.caption.trim()) throw new Error('Enter a caption.')
      return
    }
    const photo = post.postType === 'image'
    const file = photo ? post.imagePaths?.[0] : post.videoPath
    if (
      !file ||
      !path.isAbsolute(file) ||
      file.startsWith('\\\\') ||
      fs.lstatSync(file).isSymbolicLink() ||
      (photo && post.imagePaths?.length !== 1)
    )
      throw new Error('Select one local media file.')
    const info = MediaDoctorService.validateMediaFile(file)
    if (!info.isValid || info.mediaType !== (photo ? 'image' : 'video'))
      throw new Error('Check media file format and contents.')
  }
  static async publish(
    post: ReelPost,
    id: string,
    signal: AbortSignal
  ): Promise<{ id: string; confirmed: boolean }> {
    if (
      !['now', 'schedule'].includes(post.publishMode) ||
      post.status !== 'idle' ||
      (post.publishMode === 'schedule' && !(Date.parse(post.scheduledTime || '') <= Date.now()))
    )
      throw new Error('Post is not due')
    this.validate(post, id)
    const token = this.access.get(id)!
    const existing = new Set(post.caption.toLowerCase().match(/#[\p{L}\p{M}\d_]+/gu) || [])
    const parts = [post.caption]
    for (const tag of post.hashtags) {
      const text = tag.trim().replace(/^#+/, '')
      const key = '#' + text.toLowerCase()
      if (!text || existing.has(key)) continue
      existing.add(key)
      parts.push('#' + text)
    }
    const message = parts.filter(Boolean).join(' ')
    const endpoint = graph + '/' + id
    let result: Reply
    if (post.postType === 'text') {
      result = await request(endpoint + '/feed', token, signal, new URLSearchParams({ message }))
    } else {
      const photo = post.postType === 'image'
      const file = photo ? post.imagePaths![0] : post.videoPath!
      const blob = await fs.openAsBlob(file)
      if (post.postType === 'reel') {
        const start = await request(
          endpoint + '/video_reels',
          token,
          signal,
          new URLSearchParams({ upload_phase: 'start' })
        )
        if (
          !start.video_id ||
          !/^\d+$/.test(start.video_id) ||
          !start.upload_url ||
          new URL(start.upload_url).origin !== 'https://rupload.facebook.com'
        )
          throw new Error('Missing Meta upload address')
        const upload = await request(start.upload_url, token, signal, blob, blob.size)
        if (!upload.success) throw new Error('Upload unconfirmed')
        const finish = await request(
          endpoint + '/video_reels',
          token,
          signal,
          new URLSearchParams({
            upload_phase: 'finish',
            video_id: start.video_id,
            video_state: 'PUBLISHED',
            description: message
          })
        )
        if (!finish.success) throw new Error('Submission unconfirmed')
        result = { id: start.video_id }
      } else {
        const form = new FormData()
        form.set('source', blob, path.basename(file))
        form.set(photo ? 'caption' : 'description', message)
        result = await request(endpoint + (photo ? '/photos' : '/videos'), token, signal, form)
      }
    }
    const objectId = result.post_id || result.id
    if (!objectId || !/^\d+(_\d+)?$/.test(objectId)) throw new Error('Missing post ID')
    if (post.postType === 'video' || post.postType === 'reel') {
      const check = await request(
        graph + '/' + objectId + '?fields=published',
        token,
        signal
      ).catch(() => null)
      return { id: objectId, confirmed: check?.published === true }
    }
    return { id: objectId, confirmed: post.postType === 'text' || !!result.post_id }
  }
}
