// Measure an attachment ONCE, in the renderer (Chromium decodes everything):
// audio → duration + waveform peaks, video → duration + size + a small poster
// frame, PDF → page count. Results go to the store's probeMedia (a cache on
// the record, not an undo step). One attempt per record per session.

import { api } from '../../api'
import { computePeaks, pdfPageCount, PEAK_BARS, POSTER_MAX_CHARS } from '../../../../shared/media'

export interface MediaProbe {
  duration?: number | null
  pages?: number | null
  peaks?: number[] | null
  poster?: string | null
  width?: number | null
  height?: number | null
}

interface ProbeTarget {
  id: string
  kind: 'audio' | 'video' | 'pdf'
  file: string
  size: number
  peaks: number[] | null
  poster: string | null
  pages: number | null
  duration: number | null
}

/** Decoding a long recording at full rate costs hundreds of MB, so the
 *  waveform decodes at a low rate (envelope only) and skips huge files. */
const DECODE_RATE = 3000
const DECODE_MAX_BYTES = 120 * 1024 * 1024
const PDF_SCAN_MAX_BYTES = 40 * 1024 * 1024

const tried = new Set<string>()

/** Does this record still lack what its tile shows? */
export function needsProbe(m: ProbeTarget): boolean {
  if (!m.file) return false
  if (m.kind === 'audio') return !m.peaks?.length
  if (m.kind === 'video') return !m.poster
  return m.pages == null
}

async function withUrl<T>(ref: string, fn: (url: string) => Promise<T>): Promise<T | null> {
  const url = await api.getMediaUrl?.(ref)
  if (!url) return null
  try {
    return await fn(url)
  } finally {
    api.releaseMediaUrl?.(ref)
  }
}

async function probeAudio(url: string, size: number): Promise<MediaProbe> {
  if (size > DECODE_MAX_BYTES) {
    const duration = await new Promise<number | null>((resolve) => {
      const a = new Audio()
      a.preload = 'metadata'
      a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? a.duration : null)
      a.onerror = () => resolve(null)
      a.src = url
    })
    return { duration }
  }
  const buf = await (await fetch(url)).arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, DECODE_RATE)
  const audio = await ctx.decodeAudioData(buf)
  const channels: Float32Array[] = []
  for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++)
    channels.push(audio.getChannelData(c))
  return { duration: audio.duration, peaks: computePeaks(channels, PEAK_BARS) }
}

function probeVideo(url: string): Promise<MediaProbe> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.muted = true
    v.preload = 'metadata'
    v.crossOrigin = 'anonymous'
    v.playsInline = true
    const done = (out: MediaProbe) => {
      v.removeAttribute('src')
      v.load()
      resolve(out)
    }
    v.onerror = () => reject(new Error('video'))
    v.onloadedmetadata = () => {
      const d = Number.isFinite(v.duration) ? v.duration : 0
      v.currentTime = Math.min(1.5, d * 0.1)
    }
    v.onseeked = () => {
      const base = {
        duration: Number.isFinite(v.duration) ? v.duration : null,
        width: v.videoWidth || null,
        height: v.videoHeight || null
      }
      try {
        const w = 320
        const h = Math.max(1, Math.round((w * (v.videoHeight || 9)) / (v.videoWidth || 16)))
        const c = document.createElement('canvas')
        c.width = w
        c.height = Math.min(h, 400)
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
        let poster = c.toDataURL('image/jpeg', 0.72)
        if (poster.length > POSTER_MAX_CHARS) poster = c.toDataURL('image/jpeg', 0.5)
        done({ ...base, poster: poster.length <= POSTER_MAX_CHARS ? poster : null })
      } catch {
        done(base) // a tainted canvas: no poster, the tile shows its glyph
      }
    }
    v.src = url
  })
}

async function probePdf(url: string, size: number): Promise<MediaProbe> {
  if (size > PDF_SCAN_MAX_BYTES) return { pages: null }
  const buf = await (await fetch(url)).arrayBuffer()
  return { pages: pdfPageCount(new TextDecoder('latin1').decode(buf)) }
}

/** Measure a record (once per session). Resolves to the probe or null. */
export async function probeMedia(m: ProbeTarget): Promise<MediaProbe | null> {
  if (tried.has(m.id) || !needsProbe(m)) return null
  tried.add(m.id)
  try {
    return await withUrl(m.file, (url) =>
      m.kind === 'audio'
        ? probeAudio(url, m.size)
        : m.kind === 'video'
          ? probeVideo(url)
          : probePdf(url, m.size)
    )
  } catch {
    return null
  }
}
