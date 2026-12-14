import { app } from 'electron'
import path from 'path'
import fs from 'fs'
import { Readable } from 'stream'
import { randomUUID } from 'crypto'
import { MEDIA_TYPES, isMediaRef, mediaKindOf, mediaRefFor, parseRange } from '../shared/media'

// Desktop storage for media attachments (src/shared/media.ts): files live in
// <userData>/media/<uuid>.<ext> and are served to the renderer by the
// privileged `appmedia://media/<ref>` protocol — streamed, with HTTP Range
// support so <video>/<audio> can seek. Only well-formed refs inside that one
// folder are ever served or deleted; the renderer never sees a file path
// except the one it picked itself.

export const mediaDir = () => path.join(app.getPath('userData'), 'media')

/** The absolute path of a stored ref, or null when the ref is malformed. */
export function mediaPath(ref) {
  return isMediaRef(ref) ? path.join(mediaDir(), ref) : null
}

/** env.storeMediaFile: copy a picked file into userData/media. */
export async function storeMediaFile(src, { name, kind, maxBytes }) {
  if (typeof src !== 'string' || !src) throw new Error('No file')
  if (!mediaKindOf('', src) && !mediaKindOf('', name)) throw new Error('Unsupported file type')
  const stat = await fs.promises.stat(src).catch(() => null)
  if (!stat || !stat.isFile()) throw new Error('File not found')
  if (stat.size > maxBytes) throw new Error('File too large')
  await fs.promises.mkdir(mediaDir(), { recursive: true })
  const ref = mediaRefFor(randomUUID(), name || src, kind)
  await fs.promises.copyFile(src, path.join(mediaDir(), ref))
  return { ref, size: stat.size }
}

/** env.removeMediaFile: best-effort delete of a stored ref. */
export function removeMediaFile(ref) {
  const p = mediaPath(ref)
  if (!p) return
  fs.promises.unlink(p).catch(() => {})
}

/** The native picker's filters, in the order offered. */
export function mediaDialogFilters() {
  const by = (kind) => Object.keys(MEDIA_TYPES).filter((e) => MEDIA_TYPES[e].kind === kind)
  const all = Object.keys(MEDIA_TYPES)
  return [
    { name: 'Audio, video, PDF', extensions: all },
    { name: 'Audio', extensions: by('audio') },
    { name: 'Video', extensions: by('video') },
    { name: 'PDF', extensions: ['pdf'] }
  ]
}

/** A picked path → what the renderer needs for media:add. */
export async function describePick(filePath) {
  const stat = await fs.promises.stat(filePath).catch(() => null)
  if (!stat || !stat.isFile()) return null
  return { src: filePath, name: path.basename(filePath), size: stat.size, mime: '' }
}

/** protocol.handle('appmedia', …): stream a stored file, honouring Range. */
export async function serveMedia(request) {
  const url = new URL(request.url)
  const ref = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
  const file = mediaPath(ref)
  const stat = file ? await fs.promises.stat(file).catch(() => null) : null
  if (!stat || !stat.isFile()) return new Response('Not found', { status: 404 })
  const size = stat.size
  const type = MEDIA_TYPES[ref.split('.').pop()]?.mime || 'application/octet-stream'
  const range = parseRange(request.headers.get('range'), size)
  if (range === 'invalid') {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  }
  const start = range ? range.start : 0
  const end = range ? range.end : size - 1
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(size ? end - start + 1 : 0),
    'Cache-Control': 'no-cache',
    // the renderer captures a video poster frame with crossOrigin='anonymous'
    'Access-Control-Allow-Origin': '*'
  }
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  const body =
    size && request.method !== 'HEAD'
      ? Readable.toWeb(fs.createReadStream(file, { start, end }))
      : null
  return new Response(body, { status: range ? 206 : 200, headers })
}
