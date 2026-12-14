// Surfaces on screen — the pure math behind components/webgl/SurfaceBackdrop.js
// (no DOM; tests/surfaces.test.js). A surface is the board the tree is drawn
// on: its tile pans 1:1 with the camera, zoom breathes it only gently (a stone
// that grew 4× with the zoom would read as a photo, not a material), and the
// drawing can look carved into it with a pair of CSS drop-shadows.
import { surfaceById, surfaceVariant, THEME_SURFACE } from './index'
import type { SurfaceDef, SurfaceVariant } from './core'

/** On-screen size of one tile, CSS px (the image is 512 or 1024 px). */
export const SURFACE_TILE_CSS = 512
/** Range of the gentle zoom scale (k^ZOOM_POW, clamped). */
export const ZOOM_MIN = 0.6
export const ZOOM_MAX = 1.5
export const ZOOM_POW = 0.3
/** How far the tile layer overhangs the view on the top/left (CSS px): one
 *  tile at the largest scale, so sliding by up to a tile never uncovers it. */
export const LAYER_PAD = Math.ceil(SURFACE_TILE_CSS * ZOOM_MAX)
/** A frame image of `FRAME_IMAGE` px is shown at half size (2 image px per
 *  CSS px — native on HiDPI screens), so its border is slice × this. */
export const FRAME_IMAGE = 512
export const FRAME_CSS = FRAME_IMAGE / 2

export interface CameraLike {
  x?: number
  y?: number
  k?: number
}

/** The tile's zoom scale for a camera zoom `k`. */
export function surfaceZoom(k: number | undefined): number {
  const kk = k && k > 0 && Number.isFinite(k) ? k : 1
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.pow(kk, ZOOM_POW)))
}

const mod = (a: number, n: number) => ((a % n) + n) % n

/**
 * Transform of the oversized tile layer (positioned at −LAYER_PAD, origin
 * 0 0): translate (x, y) then scale s. The pattern's lattice lands on the
 * camera's pan × `depth` (1 = the surface moves with the drawing), modulo one
 * scaled tile, so the layer never travels more than a tile — a compositor-only
 * slide, never a repaint.
 */
export function surfaceLayerTransform(
  t: CameraLike,
  depth = 1,
  tile = SURFACE_TILE_CSS,
  pad = LAYER_PAD
): { x: number; y: number; s: number } {
  const s = surfaceZoom(t.k)
  const ts = tile * s
  const ox = (t.x || 0) * depth
  const oy = (t.y || 0) * depth
  return { x: mod(ox + pad, ts), y: mod(oy + pad, ts), s }
}

/** The CSS transform string for surfaceLayerTransform (rounded to 0.1 px so
 *  sub-pixel jitter doesn't restyle). */
export function surfaceTransformCss(t: CameraLike, depth = 1): string {
  const { x, y, s } = surfaceLayerTransform(t, depth)
  return `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})`
}

/** How strongly the surface follows the pan under a perspective tilt (0..1 =
 *  flat … full tilt): the board leans away, the surface stays a calm wall
 *  behind it, drifting with a little parallax instead of sliding 1:1. */
export function surfaceDepth(tiltAmount: number): number {
  const a = Math.max(0, Math.min(1, tiltAmount || 0))
  return 1 - 0.75 * a
}

/** Image size of a tile for a device pixel ratio (512 CSS px shown). */
export function surfaceTileSize(dpr: number): number {
  return (dpr || 1) >= 1.5 ? 1024 : 512
}

/** Border width (CSS px) of a frame with this slice. */
export function frameBorderCss(slice: number): number {
  return Math.round(Math.max(0, slice) * FRAME_CSS)
}

export interface ResolvedSurface {
  def: SurfaceDef
  variant: SurfaceVariant
}

/** A backdrop setting → the surface to paint, or null for the theme's own
 *  backdrop (unknown / legacy values fall back to 'theme'). */
export function resolveSurface(
  setting: string | null | undefined,
  isLight: boolean
): ResolvedSurface | null {
  if (!setting || setting === THEME_SURFACE) return null
  const def = surfaceById(setting)
  return def ? { def, variant: surfaceVariant(isLight) } : null
}

/** A known backdrop id, or 'theme'. */
export function sanitizeBackdrop(v: unknown): string {
  return typeof v === 'string' && surfaceById(v) ? v : THEME_SURFACE
}

/** Clamp a 0..1 slider value (NaN → fallback). */
export function unit(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback
}

/** Parse `rgba(r, g, b, a)` / `rgb()` / `#rrggbb` → [r, g, b, a] (0..255, a 0..1). */
export function parseCssColor(c: string): [number, number, number, number] | null {
  const s = String(c || '').trim()
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i)
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]]
  const h = s.match(/^#([0-9a-f]{6})$/i)
  if (h) {
    const n = parseInt(h[1], 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]
  }
  return null
}

function rgba(c: [number, number, number, number], k: number): string {
  const a = Math.max(0, Math.min(1, c[3] * k))
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a.toFixed(3)})`
}

/**
 * The carved-in look for drawings on a surface: a dark edge cast up-left and a
 * caught light down-right (letterpress / intaglio), as a CSS `filter`: two
 * drop-shadows with a sub-pixel blur. `amount` 0..1 (0 = 'none'); `scale`
 * grows the offsets for big exports.
 */
export function reliefFilter(
  relief: { shadow: string; light: string } | null | undefined,
  amount: number,
  scale = 1
): string {
  const a = unit(amount, 0)
  if (!relief || a <= 0.001) return 'none'
  const sh = parseCssColor(relief.shadow)
  const li = parseCssColor(relief.light)
  if (!sh || !li) return 'none'
  const sc = Math.max(0.5, scale || 1)
  const d = ((0.6 + 0.8 * a) * sc).toFixed(2)
  // a hair of blur rounds the cut's edge (a zero blur reads as a ghost copy)
  const b = ((0.35 + 0.45 * a) * sc).toFixed(2)
  const k = 0.55 + 0.7 * a
  return `drop-shadow(-${d}px -${d}px ${b}px ${rgba(sh, k)}) drop-shadow(${d}px ${d}px ${b}px ${rgba(li, k)})`
}

/** One drawImage of a 9-slice: source rect → destination rect. */
export type SliceOp = [number, number, number, number, number, number, number, number]

/**
 * CSS border-image `round` for a canvas (the image export draws the frame the
 * way the live view's CSS does): four corners, then each edge repeated a whole
 * number of times, stretched to fit. `img` = the frame image's side (px),
 * `border` = the destination border width (px).
 */
export function nineSliceOps(
  W: number,
  H: number,
  border: number,
  img: number,
  slice: number
): SliceOp[] {
  const s = Math.round(slice * img)
  const B = border
  if (!(s > 0) || !(B > 0) || W < 2 * B || H < 2 * B) return []
  const e = img - 2 * s // source edge length
  const unit = (e * B) / s // one repeat on screen
  const ops: SliceOp[] = [
    [0, 0, s, s, 0, 0, B, B],
    [img - s, 0, s, s, W - B, 0, B, B],
    [0, img - s, s, s, 0, H - B, B, B],
    [img - s, img - s, s, s, W - B, H - B, B, B]
  ]
  const run = (len: number, put: (o: number, w: number) => void) => {
    if (len <= 0) return
    const n = Math.max(1, Math.round(len / unit))
    const w = len / n
    for (let i = 0; i < n; i++) put(B + i * w, w)
  }
  run(W - 2 * B, (x, w) => {
    ops.push([s, 0, e, s, x, 0, w, B])
    ops.push([s, img - s, e, s, x, H - B, w, B])
  })
  run(H - 2 * B, (y, h) => {
    ops.push([0, s, s, e, 0, y, B, h])
    ops.push([img - s, s, s, e, W - B, y, B, h])
  })
  return ops
}
