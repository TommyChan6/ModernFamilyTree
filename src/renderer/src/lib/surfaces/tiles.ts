// Surface images for the DOM: every (surface, variant, size) tile and frame is
// painted ONCE — in a Web Worker (surfaceWorker.ts), never blocking input —
// encoded to PNG and cached as a blob URL for the life of the page. Callers
// get a Promise<string | null> (null = it could not be painted).
//
// Jobs run one at a time in priority order (the tile on screen first, then
// its frame, picker thumbnails last), so opening the Style Studio's Surface
// chapter never delays the surface the user just picked. Results are keyed by
// what they paint, so a stale result can never land on the wrong surface —
// consumers still drop answers to superseded requests (SurfaceBackdrop's
// token). If workers are unavailable (or the first one fails to start), jobs
// paint on the main thread in idle time, at most 512 px.
import { surfaceById } from './index'
import type { SurfaceVariant } from './core'

type Kind = 'tile' | 'frame'
/** Lower runs first. */
export const PRIORITY = { tile: 0, frame: 1, thumb: 2 } as const

interface Pending {
  key: string
  kind: Kind
  id: string
  variant: SurfaceVariant
  size: number
  seed: number
  prio: number
  order: number
  resolve: (url: string | null) => void
}

const cache = new Map<string, Promise<string | null>>()
const queue: Pending[] = []
let order = 0
let busy = false
let worker: Worker | null = null
let workerBroken = false
let jobSeq = 0
const inFlight = new Map<number, Pending>()

/** The seed every surface is painted with (the look is designed at it). */
export const SURFACE_SEED = 1

function canUseDom(): boolean {
  return typeof document !== 'undefined'
}

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('./surfaceWorker.ts', import.meta.url), { type: 'module' })
  } catch {
    workerBroken = true
    return null
  }
  worker.onmessage = (e: MessageEvent) => {
    const d = e.data || {}
    const p = inFlight.get(d.job)
    if (!p) return
    inFlight.delete(d.job)
    if (d.blob) finish(p, URL.createObjectURL(d.blob))
    else if (d.rgba) encode(d.rgba, d.size).then((url) => finish(p, url))
    else finish(p, null)
  }
  // A worker that can't load (blocked origin, old browser) fails as an error
  // event: fall back to the main thread for what it held, and from now on.
  worker.onerror = (e) => {
    e.preventDefault?.()
    workerBroken = true
    worker?.terminate()
    worker = null
    const held = [...inFlight.values()]
    inFlight.clear()
    busy = false
    for (const p of held) queue.unshift(p)
    pump()
  }
  return worker
}

function finish(p: Pending, url: string | null) {
  busy = false
  p.resolve(url)
  pump()
}

async function encode(px: Uint8ClampedArray, size: number): Promise<string | null> {
  if (!canUseDom()) return null
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  if (!g) return null
  g.putImageData(new ImageData(new Uint8ClampedArray(px), size, size), 0, 0)
  return new Promise((res) => {
    if (c.toBlob) c.toBlob((b) => res(b ? URL.createObjectURL(b) : c.toDataURL()), 'image/png')
    else res(c.toDataURL())
  })
}

function paintHere(p: Pending): Uint8ClampedArray | null {
  const def = surfaceById(p.id)
  if (!def) return null
  if (p.kind === 'frame') return def.frame ? def.frame.paint(p.variant, p.size) : null
  return def.paint(p.variant, p.size, p.seed)
}

function pump() {
  if (busy || !queue.length) return
  queue.sort((a, b) => a.prio - b.prio || a.order - b.order)
  const p = queue.shift() as Pending
  busy = true
  const w = getWorker()
  if (w) {
    const job = ++jobSeq
    inFlight.set(job, p)
    w.postMessage({ job, kind: p.kind, id: p.id, variant: p.variant, size: p.size, seed: p.seed })
    return
  }
  // Main-thread fallback: wait for an idle moment, paint small (the image is
  // shown at a fixed CSS size, so a 512 stand-in for 1024 only softens it).
  p.size = Math.min(p.size, 512)
  const idle: (fn: () => void) => void =
    typeof window !== 'undefined' && 'requestIdleCallback' in window
      ? (fn) => window.requestIdleCallback(fn, { timeout: 1500 })
      : (fn) => setTimeout(fn, 60)
  idle(() => {
    let px: Uint8ClampedArray | null = null
    try {
      px = paintHere(p)
    } catch {
      px = null
    }
    if (!px) return finish(p, null)
    encode(px, p.size).then((url) => finish(p, url))
  })
}

function request(
  kind: Kind,
  id: string,
  variant: SurfaceVariant,
  size: number,
  prio: number
): Promise<string | null> {
  if (!canUseDom() || !surfaceById(id)) return Promise.resolve(null)
  // The main-thread fallback never paints more than 512 px.
  const sz = workerBroken || typeof Worker === 'undefined' ? Math.min(size, 512) : size
  const key = `${kind}|${id}|${variant}|${sz}`
  const hit = cache.get(key)
  if (hit) {
    // Someone wants it sooner: bump a still-queued job's priority.
    const q = queue.find((p) => p.key === key)
    if (q && prio < q.prio) q.prio = prio
    return hit
  }
  const promise = new Promise<string | null>((resolve) => {
    queue.push({
      key,
      kind,
      id,
      variant,
      size: sz,
      seed: SURFACE_SEED,
      prio,
      order: ++order,
      resolve
    })
  })
  cache.set(key, promise)
  pump()
  return promise
}

/** The tile of a surface (`size` × `size` image, tiling seamlessly). */
export function surfaceTileUrl(
  id: string,
  variant: SurfaceVariant,
  size = 512,
  prio: number = PRIORITY.tile
): Promise<string | null> {
  return request('tile', id, variant, size, prio)
}

/** The surface's frame (9-slice border image), or null if it has none. */
export function surfaceFrameUrl(
  id: string,
  variant: SurfaceVariant,
  size = 512,
  prio: number = PRIORITY.frame
): Promise<string | null> {
  if (!surfaceById(id)?.frame) return Promise.resolve(null)
  return request('frame', id, variant, size, prio)
}

/** A small tile + frame for the Style Studio picker (lowest priority; 256 px —
 *  the whole tile at about a third of its real scale, crisp on HiDPI). */
export function surfaceThumbUrls(
  id: string,
  variant: SurfaceVariant
): Promise<{ tile: string | null; frame: string | null }> {
  return Promise.all([
    surfaceTileUrl(id, variant, 256, PRIORITY.thumb),
    surfaceFrameUrl(id, variant, 256, PRIORITY.thumb)
  ]).then(([tile, frame]) => ({ tile, frame }))
}

const images = new Map<string, Promise<HTMLImageElement | null>>()
/** A decoded image for a cached URL (image export draws these). */
export function surfaceImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url || !canUseDom()) return Promise.resolve(null)
  let p = images.get(url)
  if (!p) {
    p = new Promise((res) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = () => res(null)
      img.src = url
    })
    images.set(url, p)
  }
  return p
}
