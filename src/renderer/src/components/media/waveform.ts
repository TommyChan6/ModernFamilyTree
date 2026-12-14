// The hand-drawn waveform (audio tiles + the viewer's player). Pure geometry
// (`waveformShape`, tested) + one canvas painter. The shape is a mirrored
// ribbon through the stored peaks — a soft ink contour with a little seeded
// wobble so it reads as drawn, not plotted. The PLAYED part is the same shape
// on a second canvas in the accent colour, revealed by a clip-path the player
// moves per frame (no redraws while playing).

import { resamplePeaks } from '../../../../shared/media'

export interface WavePoint {
  x: number
  top: number
  bottom: number
}

/** Small deterministic PRNG (mulberry32) for the hand wobble. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** FNV-1a of a string → seed (a record id keeps its wobble forever). */
export function seedOf(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** A placeholder contour for audio not measured yet: a calm, speech-like
 *  swell (deterministic per seed) so the tile never shows a flat line. */
export function placeholderPeaks(seed: number, n = 48): number[] {
  const r = rng(seed)
  const out: number[] = []
  let v = 30
  for (let i = 0; i < n; i++) {
    v += (r() - 0.5) * 34
    v = Math.max(12, Math.min(78, v))
    const env = Math.sin((Math.PI * (i + 0.5)) / n) ** 0.4
    out.push(Math.round(v * env))
  }
  return out
}

/**
 * The contour: `n` stations across `width`, each with a top / bottom y around
 * the mid line. Peaks (0..100) map to half-heights with a floor so silence
 * still draws a thread; the wobble shifts stations ±`wobble` px.
 */
export function waveformShape(
  peaks: number[] | null,
  width: number,
  height: number,
  { n = 64, seed = 1, floor = 0.06, wobble = 0.9 } = {}
): WavePoint[] {
  const bars = resamplePeaks(peaks, n)
  const r = rng(seed)
  const mid = height / 2
  const pts: WavePoint[] = []
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? width / 2 : (i / (n - 1)) * width
    const a = Math.max(floor, Math.min(1, (bars[i] || 0) / 100)) * (mid - 1)
    const jt = (r() - 0.5) * 2 * wobble
    const jb = (r() - 0.5) * 2 * wobble
    pts.push({ x, top: mid - a + jt, bottom: mid + a * 0.92 + jb })
  }
  return pts
}

/** Trace the ribbon (top edge left→right, bottom edge back) with smooth
 *  quadratic joins. */
function traceRibbon(ctx: CanvasRenderingContext2D, pts: WavePoint[]): void {
  if (!pts.length) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].top)
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]
    const q = pts[i]
    ctx.quadraticCurveTo(p.x, p.top, (p.x + q.x) / 2, (p.top + q.top) / 2)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last.x, last.top)
  ctx.lineTo(last.x, last.bottom)
  for (let i = pts.length - 2; i >= 0; i--) {
    const p = pts[i + 1]
    const q = pts[i]
    ctx.quadraticCurveTo(p.x, p.bottom, (p.x + q.x) / 2, (p.bottom + q.bottom) / 2)
  }
  ctx.lineTo(pts[0].x, pts[0].bottom)
  ctx.closePath()
}

/** Paint the contour on a canvas sized to its CSS box × dpr. `fill` /
 *  `stroke` are resolved CSS colours; `hatch` adds the fine vertical strokes
 *  that make it read as drawn. */
export function paintWaveform(
  canvas: HTMLCanvasElement,
  peaks: number[] | null,
  {
    fill,
    stroke,
    seed = 1,
    n = 64,
    hatch = true,
    strong = false
  }: {
    fill: string
    stroke: string
    seed?: number
    n?: number
    hatch?: boolean
    /** The PLAYED layer: a denser wash and bolder pen. */
    strong?: boolean
  }
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.max(1, canvas.clientWidth)
  const h = Math.max(1, canvas.clientHeight)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const pad = 2
  const pts = waveformShape(peaks, w - pad * 2, h - pad * 2, { n, seed }).map((p) => ({
    x: p.x + pad,
    top: p.top + pad,
    bottom: p.bottom + pad
  }))
  ctx.save()
  traceRibbon(ctx, pts)
  ctx.globalAlpha = strong ? 0.62 : 0.28
  ctx.fillStyle = fill
  ctx.fill()
  ctx.restore()
  if (hatch) {
    // Fine pen strokes inside the contour, one per station.
    ctx.save()
    traceRibbon(ctx, pts)
    ctx.clip()
    ctx.strokeStyle = fill
    ctx.globalAlpha = strong ? 1 : 0.75
    ctx.lineWidth = strong ? 1.5 : 1.25
    ctx.lineCap = 'round'
    const r = rng(seedOf('hatch') ^ (pts.length * 977))
    for (const p of pts) {
      const x = p.x + (r() - 0.5) * 0.8
      ctx.beginPath()
      ctx.moveTo(x, p.top - 1)
      ctx.lineTo(x + (r() - 0.5) * 1.2, p.bottom + 1)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.save()
  traceRibbon(ctx, pts)
  ctx.globalAlpha = 0.9
  ctx.strokeStyle = stroke
  ctx.lineWidth = strong ? 1.4 : 1.1
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

/** Resolve a CSS custom property on an element to a usable colour string. */
export function cssColor(el: Element, name: string, fallback = 'gray'): string {
  const v = getComputedStyle(el).getPropertyValue(name).trim()
  return v || fallback
}
