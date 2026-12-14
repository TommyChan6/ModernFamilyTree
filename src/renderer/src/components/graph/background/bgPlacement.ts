// Graph background image — pure placement math (no DOM / store / Three.js).
//
// A scene's picture lives in WORLD space (the graph's y-down units): a centre
// (x, y), a size (w × h) and a rotation `rot` (radians, clockwise on screen).
// The live view shows it as one DOM layer whose CSS matrix3d is the exact
// composite  picture px → world → flat camera px → (yaw + tilt homography) →
// screen, so it pans, zooms, stretches and tilts with the tree (coords.js is
// the reference mapping). Exports draw the same mapping into a canvas.
//
// Also here: "Fit to tree", the place-mode gestures (move, corner resize with
// the opposite corner pinned, rotate), magnet snapping to the tree's bounds,
// and how each blend option looks in each theme.

import { tiltParams } from '../webgl/coords.js'

export interface Placement {
  x: number
  y: number
  w: number
  h: number
  rot: number
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface CameraT {
  x: number
  y: number
  k: number
  sx?: number
  sy?: number
  tl?: number
  yw?: number
  vw?: number
  vh?: number
}

export interface Pt {
  x: number
  y: number
}

/** Smallest side a picture may be resized to (world units). */
export const MIN_SIDE = 24
/** Margin "Fit to tree" leaves around the people (in node radii-ish units). */
export const FIT_PAD = 120
/** Screen distance (px) within which an edge magnets onto the tree's bounds. */
export const SNAP_PX = 10
/** Rotation snap step with Shift (radians). */
export const ROT_STEP = Math.PI / 12

type M3 = [number, number, number, number, number, number, number, number, number]

/** Row-major 3×3 product a·b. */
export function mul3(a: M3, b: M3): M3 {
  const o = new Array(9) as M3
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
  return o
}

/** Apply a 3×3 homography to a point (with the perspective divide). */
export function apply3(m: M3, x: number, y: number): Pt {
  const w = m[6] * x + m[7] * y + m[8]
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w }
}

/** Picture pixel (px, py) of an iw × ih picture → world, as a 3×3. */
export function pictureToWorld(p: Placement, iw: number, ih: number): M3 {
  const c = Math.cos(p.rot),
    s = Math.sin(p.rot)
  const ax = p.w / Math.max(1, iw),
    ay = p.h / Math.max(1, ih)
  // world = C + R · ((px·ax − w/2), (py·ay − h/2))
  const ox = -p.w / 2,
    oy = -p.h / 2
  return [c * ax, -s * ay, p.x + c * ox - s * oy, s * ax, c * ay, p.y + s * ox + c * oy, 0, 0, 1]
}

/** World → screen for a camera transform (flat mapping + optional tilt/yaw),
 *  exactly coords.worldToScreen as a 3×3. */
export function worldToScreenM(t: CameraT): M3 {
  const sx = t.sx ?? 1,
    sy = t.sy ?? 1
  const flat: M3 = [sx * t.k, 0, t.x, 0, sy * t.k, t.y, 0, 0, 1]
  const p = tiltParams(t)
  if (!p) return flat
  const q = p.s / p.f
  // ru = yc·(u−cx) − ys·(v−cy);  dv = ys·(u−cx) + yc·(v−cy)
  const ru = [p.yc, -p.ys, -p.yc * p.cx + p.ys * p.cy]
  const dv = [p.ys, p.yc, -p.ys * p.cx - p.yc * p.cy]
  // W = 1 − q·dv;  X = cx·W + ru;  Y = cy·W + c·dv
  const W = [-q * dv[0], -q * dv[1], 1 - q * dv[2]]
  const tilt: M3 = [
    p.cx * W[0] + ru[0],
    p.cx * W[1] + ru[1],
    p.cx * W[2] + ru[2],
    p.cy * W[0] + p.c * dv[0],
    p.cy * W[1] + p.c * dv[1],
    p.cy * W[2] + p.c * dv[2],
    W[0],
    W[1],
    W[2]
  ]
  return mul3(tilt, flat)
}

/** Picture pixel → screen pixel (the live layer's transform). */
export function pictureToScreen(p: Placement, iw: number, ih: number, t: CameraT): M3 {
  return mul3(worldToScreenM(t), pictureToWorld(p, iw, ih))
}

/** The CSS `matrix3d(…)` for a 3×3 homography on the z = 0 plane
 *  (column-major 4×4; z passes through untouched). Normalised so m[8] = 1. */
export function cssMatrix3d(m: M3): string {
  const n = Math.abs(m[8]) > 1e-12 ? m[8] : 1
  const v = m.map((x) => x / n)
  const f = (x: number): string => (Math.abs(x) < 1e-12 ? '0' : String(+x.toPrecision(10)))
  return `matrix3d(${[v[0], v[3], 0, v[6], v[1], v[4], 0, v[7], 0, 0, 1, 0, v[2], v[5], 0, v[8]]
    .map(f)
    .join(',')})`
}

/** The picture's four world corners: top-left, top-right, bottom-right, bottom-left. */
export function corners(p: Placement): Pt[] {
  const c = Math.cos(p.rot),
    s = Math.sin(p.rot)
  const hw = p.w / 2,
    hh = p.h / 2
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ].map(([u, v]) => ({ x: p.x + c * u - s * v, y: p.y + s * u + c * v }))
}

/** A world point in the picture's frame, as fractions (0..1 inside). */
export function worldToPicture(p: Placement, wx: number, wy: number): Pt {
  const c = Math.cos(p.rot),
    s = Math.sin(p.rot)
  const dx = wx - p.x,
    dy = wy - p.y
  return { x: (c * dx + s * dy) / p.w + 0.5, y: (-s * dx + c * dy) / p.h + 0.5 }
}

/** Expand bounds by a margin. */
function padded(b: Bounds, pad: number): Bounds {
  return { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad }
}

/**
 * "Fit to tree": the picture, unrotated, just COVERING the tree's bounds (plus
 * a margin) at its own aspect — every person lands on the picture. With no
 * people, a 1600-wide picture centred on the origin.
 */
export function fitToBounds(aspect: number, b: Bounds | null, pad = FIT_PAD): Placement {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1
  if (!b) return { x: 0, y: 0, w: 1600, h: 1600 / a, rot: 0 }
  const q = padded(b, pad)
  const bw = Math.max(MIN_SIDE, q.maxX - q.minX),
    bh = Math.max(MIN_SIDE, q.maxY - q.minY)
  const w = Math.max(bw, bh * a)
  return { x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2, w, h: w / a, rot: 0 }
}

/** Move by a world delta. */
export function moveBy(p: Placement, dx: number, dy: number): Placement {
  return { ...p, x: p.x + dx, y: p.y + dy }
}

/**
 * Resize from corner `ci` (0 TL, 1 TR, 2 BR, 3 BL) to the world point `to`,
 * the opposite corner pinned. Keeps the aspect unless `free`.
 */
export function resizeFromCorner(p: Placement, ci: number, to: Pt, free = false): Placement {
  const cs = corners(p)
  const o = cs[(ci + 2) % 4]
  const c = Math.cos(p.rot),
    s = Math.sin(p.rot)
  // The dragged corner's direction from the pinned one, in the picture frame.
  const sxn = ci === 1 || ci === 2 ? 1 : -1
  const syn = ci === 2 || ci === 3 ? 1 : -1
  const dx = to.x - o.x,
    dy = to.y - o.y
  const lx = (c * dx + s * dy) * sxn,
    ly = (-s * dx + c * dy) * syn
  let w: number, h: number
  if (free) {
    w = Math.max(MIN_SIDE, lx)
    h = Math.max(MIN_SIDE, ly)
  } else {
    // Project onto the diagonal so the corner tracks the pointer smoothly.
    const k = (lx * p.w + ly * p.h) / (p.w * p.w + p.h * p.h)
    const kMin = MIN_SIDE / Math.min(p.w, p.h)
    const kk = Math.max(kMin, k)
    w = p.w * kk
    h = p.h * kk
  }
  const hx = (sxn * w) / 2,
    hy = (syn * h) / 2
  return { ...p, w, h, x: o.x + c * hx - s * hy, y: o.y + s * hx + c * hy }
}

/** Rotate so the handle that started at `from` points at `to` (about the
 *  centre); `step` > 0 snaps the result. */
export function rotateTo(p0: Placement, from: Pt, to: Pt, step = 0): Placement {
  const a0 = Math.atan2(from.y - p0.y, from.x - p0.x)
  const a1 = Math.atan2(to.y - p0.y, to.x - p0.x)
  let rot = p0.rot + (a1 - a0)
  if (step > 0) rot = Math.round(rot / step) * step
  rot = Math.atan2(Math.sin(rot), Math.cos(rot))
  if (Math.abs(rot) < 1e-9) rot = 0
  return { ...p0, rot }
}

/**
 * Magnet snapping for an unrotated picture: an edge within `tol` (world units)
 * of the tree's padded bounds lands exactly on it, and a centre within `tol`
 * of the tree's centre snaps to it. Returns the snapped placement and which
 * guides fired (for drawing). `mode` 'move' keeps the size; 'size' keeps the
 * opposite edges (only the moving ones snap, so a corner drag can't jump).
 */
export function snapToBounds(
  p: Placement,
  b: Bounds | null,
  tol: number,
  mode: 'move' | 'size' = 'move',
  pad = FIT_PAD
): { p: Placement; guides: { x: number[]; y: number[] } } {
  const guides = { x: [] as number[], y: [] as number[] }
  if (!b || Math.abs(p.rot) > 1e-6 || !(tol > 0)) return { p, guides }
  const q = padded(b, pad)
  const out = { ...p }
  const cx = (q.minX + q.maxX) / 2,
    cy = (q.minY + q.maxY) / 2
  if (mode === 'move') {
    const xs: Array<[number, number]> = [
      [out.x - out.w / 2, q.minX],
      [out.x + out.w / 2, q.maxX],
      [out.x, cx]
    ]
    let best: [number, number] | null = null
    for (const [have, want] of xs)
      if (Math.abs(want - have) <= tol && (!best || Math.abs(want - have) < Math.abs(best[1])))
        best = [want, want - have]
    if (best) {
      out.x += best[1]
      guides.x.push(best[0])
    }
    const ys: Array<[number, number]> = [
      [out.y - out.h / 2, q.minY],
      [out.y + out.h / 2, q.maxY],
      [out.y, cy]
    ]
    let bestY: [number, number] | null = null
    for (const [have, want] of ys)
      if (Math.abs(want - have) <= tol && (!bestY || Math.abs(want - have) < Math.abs(bestY[1])))
        bestY = [want, want - have]
    if (bestY) {
      out.y += bestY[1]
      guides.y.push(bestY[0])
    }
  }
  return { p: out, guides }
}

/** The bounds of a placement's corners (world). */
export function placementBounds(p: Placement): Bounds {
  const cs = corners(p)
  return {
    minX: Math.min(...cs.map((c) => c.x)),
    minY: Math.min(...cs.map((c) => c.y)),
    maxX: Math.max(...cs.map((c) => c.x)),
    maxY: Math.max(...cs.map((c) => c.y))
  }
}

export type BgTheme = 'dark' | 'light' | 'ink' | 'medieval'

/**
 * How a blend option looks in a theme: the CSS `mix-blend-mode` (also the
 * canvas composite op for exports) and a CSS / canvas `filter`.
 *  normal     — as drawn.
 *  multiply   — white paper vanishes into the ground, ink lines stay.
 *  soft-light — a gentle wash that takes the ground's tone.
 *  tint       — "tint to theme": desaturated into the theme's own inks
 *               (dark: inverted to light lines on the night ground).
 * Multiply and soft light over a near-black ground leave next to nothing, so
 * the dark theme gives them their night equivalents: a dim monochrome print
 * (luminosity) and a soft glow (screen, dimmed).
 */
export function blendLook(
  blend: string,
  theme: BgTheme
): { mix: 'normal' | 'multiply' | 'soft-light' | 'screen' | 'luminosity'; filter: string } {
  const dark = theme === 'dark'
  if (blend === 'multiply')
    return dark
      ? { mix: 'luminosity', filter: 'brightness(0.6) contrast(1.1)' }
      : { mix: 'multiply', filter: 'none' }
  if (blend === 'soft-light')
    return dark
      ? { mix: 'screen', filter: 'brightness(0.5) saturate(0.85)' }
      : { mix: 'soft-light', filter: 'none' }
  if (blend === 'tint') {
    if (theme === 'dark')
      return { mix: 'screen', filter: 'grayscale(1) invert(1) contrast(1.05) brightness(0.72)' }
    if (theme === 'ink')
      return { mix: 'multiply', filter: 'grayscale(1) sepia(0.3) contrast(1.12)' }
    if (theme === 'medieval')
      return { mix: 'multiply', filter: 'sepia(0.75) saturate(0.85) contrast(1.06)' }
    return { mix: 'multiply', filter: 'grayscale(1) contrast(1.08)' }
  }
  return { mix: 'normal', filter: 'none' }
}

/**
 * Downscale target for a picked picture: the longest side capped at `max`,
 * never upscaled, at least 1 px.
 */
export function downscaleSize(w: number, h: number, max: number): { w: number; h: number } {
  const W = Math.max(1, Math.round(w)),
    H = Math.max(1, Math.round(h))
  const s = Math.min(1, max / Math.max(W, H))
  return { w: Math.max(1, Math.round(W * s)), h: Math.max(1, Math.round(H * s)) }
}

/**
 * Affine triangles for drawing a picture through a homography on a 2D canvas
 * (canvas has no perspective transform): the picture is cut into an n × n grid
 * and each cell's two triangles get the affine map of their own corners.
 * Returns, per triangle, the source triangle (picture px) and the destination
 * (screen px). With an affine `m` one cell (two triangles) is exact.
 */
export function meshTriangles(
  m: M3,
  iw: number,
  ih: number,
  n: number
): Array<{ src: [Pt, Pt, Pt]; dst: [Pt, Pt, Pt] }> {
  const affine = Math.abs(m[6]) < 1e-12 && Math.abs(m[7]) < 1e-12
  const N = affine ? 1 : Math.max(1, Math.round(n))
  const tris: Array<{ src: [Pt, Pt, Pt]; dst: [Pt, Pt, Pt] }> = []
  const pt = (i: number, j: number): Pt => ({ x: (iw * i) / N, y: (ih * j) / N })
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = pt(i, j),
        b = pt(i + 1, j),
        c = pt(i + 1, j + 1),
        d = pt(i, j + 1)
      const P = (q: Pt): Pt => apply3(m, q.x, q.y)
      tris.push({ src: [a, b, c], dst: [P(a), P(b), P(c)] })
      tris.push({ src: [a, c, d], dst: [P(a), P(c), P(d)] })
    }
  return tris
}

/** The affine (a, b, c, d, e, f — canvas setTransform order) taking triangle
 *  `s` onto triangle `d`, or null when `s` is degenerate. */
export function triangleAffine(
  s: [Pt, Pt, Pt],
  d: [Pt, Pt, Pt]
): [number, number, number, number, number, number] | null {
  const x1 = s[1].x - s[0].x,
    y1 = s[1].y - s[0].y
  const x2 = s[2].x - s[0].x,
    y2 = s[2].y - s[0].y
  const det = x1 * y2 - x2 * y1
  if (Math.abs(det) < 1e-12) return null
  const u1 = d[1].x - d[0].x,
    v1 = d[1].y - d[0].y
  const u2 = d[2].x - d[0].x,
    v2 = d[2].y - d[0].y
  const a = (u1 * y2 - u2 * y1) / det
  const c = (u2 * x1 - u1 * x2) / det
  const b = (v1 * y2 - v2 * y1) / det
  const dd = (v2 * x1 - v1 * x2) / det
  const e = d[0].x - a * s[0].x - c * s[0].y
  const f = d[0].y - b * s[0].x - dd * s[0].y
  return [a, b, c, dd, e, f]
}
