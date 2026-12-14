// Helpers shared by the clay and wood painters (and their frames). Pure, like
// core.ts: no DOM, runs in a Worker.

import { hash2 } from './core'

export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

export const wrapI = (a: number, n: number): number => ((a % n) + n) % n

/** Shortest wrapped offset (tile coordinates repeat every `n`). */
export function wrapD(d: number, n: number): number {
  d = d % n
  if (d > n / 2) d -= n
  else if (d < -n / 2) d += n
  return d
}

/** Integer seed mix — keeps unrelated streams of one painter apart. */
export const mixSeed = (seed: number, salt: number): number =>
  (Math.imul((seed | 0) ^ 0x5bd1e995, 0x27d4eb2d) + Math.imul(salt, 0x165667b1)) | 0

// ── Frame geometry ─────────────────────────────────────────────────────────
// A 9-slice frame is four edge bands meeting in mitred corners. Every band is
// described in its own coordinates: `a` = distance in from the outer edge,
// `t` = position along the band, running CLOCKWISE (top →, right ↓, bottom ←,
// left ↑) so a motif drawn in (t, a) keeps its handedness on every side, with
// "up" pointing outward. `t` is taken mod E = size − 2B, the length CSS repeats,
// so anything periodic in t with period E tiles seamlessly along the band.

export interface BandPos {
  band: number
  a: number
  t: number
}

export function bandAt(x: number, y: number, size: number, B: number, out: BandPos): BandPos {
  const E = size - 2 * B
  const r = size - 1 - x,
    b = size - 1 - y
  let a = y,
    band = 0,
    t = x - B
  if (r < a) {
    a = r
    band = 1
    t = y - B
  }
  if (b < a) {
    a = b
    band = 2
    t = r - B
  }
  if (x < a) {
    a = x
    band = 3
    t = b - B
  }
  out.band = band
  out.a = a + 0.5
  out.t = wrapI(t, E)
  return out
}

/** Signed distance to a rounded rectangle inset `m` from a size² square
 *  (negative inside). */
export function sdRoundSquare(x: number, y: number, size: number, m: number, r: number): number {
  const c = size / 2
  const qx = Math.abs(x - c) - (c - m - r),
    qy = Math.abs(y - c) - (c - m - r)
  const ox = Math.max(qx, 0),
    oy = Math.max(qy, 0)
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r
}

/** A W × H float grid that may wrap along x (a frame band's strip). */
export interface Grid {
  f: Float32Array
  w: number
  h: number
  wrapX: boolean
}

/** Visit grid pixels in a box around (cx, cy); x wraps if the grid does. */
export function forEachIn(
  g: Grid,
  cx: number,
  cy: number,
  r: number,
  fn: (i: number, px: number, py: number) => void
): void {
  const x0 = Math.floor(cx - r),
    x1 = Math.ceil(cx + r)
  const y0 = Math.max(0, Math.floor(cy - r)),
    y1 = Math.min(g.h - 1, Math.ceil(cy + r))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let wx = x
      if (g.wrapX) wx = wrapI(x, g.w)
      else if (x < 0 || x >= g.w) continue
      fn(y * g.w + wx, x + 0.5, y + 0.5)
    }
  }
}

/** Separable box blur that clamps at the edges (frames are not periodic). */
export function blurClamp(
  f: Float32Array,
  w: number,
  h: number,
  radius: number,
  passes = 2
): Float32Array {
  const r = Math.max(0, Math.round(radius))
  if (!r) return f
  const tmp = new Float32Array(Math.max(w, h))
  const inv = 1 / (2 * r + 1)
  const cl = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v)
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w
      let s = 0
      for (let k = -r; k <= r; k++) s += f[row + cl(k, w)]
      for (let x = 0; x < w; x++) {
        tmp[x] = s * inv
        s += f[row + cl(x + r + 1, w)] - f[row + cl(x - r, w)]
      }
      f.set(tmp.subarray(0, w), row)
    }
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let k = -r; k <= r; k++) s += f[cl(k, h) * w + x]
      for (let y = 0; y < h; y++) {
        tmp[y] = s * inv
        s += f[cl(y + r + 1, h) * w + x] - f[cl(y - r, h) * w + x]
      }
      for (let y = 0; y < h; y++) f[y * w + x] = tmp[y]
    }
  }
  return f
}

/** Distance (cell units) from (u, v) ∈ [0,1)² to the nearest edge of a
 *  periodic Voronoi diagram with `cells` cells per side. Unlike f2 − f1 it
 *  stays honest when two seeds nearly coincide (f2 − f1 then goes small over
 *  a whole blob, which reads as a pit, not a crack). */
export function voronoiEdge(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells,
    y = v * cells
  const xi = Math.floor(x),
    yi = Math.floor(y)
  let best = 1e9,
    bx = 0,
    by = 0
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i,
        cy = yi + j
      const wx = wrapI(cx, cells),
        wy = wrapI(cy, cells)
      const px = cx + hash2(wx, wy, seed) - x,
        py = cy + hash2(wx, wy, seed + 7) - y
      const d = px * px + py * py
      if (d < best) {
        best = d
        bx = px
        by = py
      }
    }
  let edge = 1e9
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const cx = xi + i,
        cy = yi + j
      const wx = wrapI(cx, cells),
        wy = wrapI(cy, cells)
      const px = cx + hash2(wx, wy, seed) - x,
        py = cy + hash2(wx, wy, seed + 7) - y
      const ex = px - bx,
        ey = py - by
      const l2 = ex * ex + ey * ey
      if (l2 < 1e-9) continue
      const l = Math.sqrt(l2)
      const d = ((bx + px) * 0.5 * ex + (by + py) * 0.5 * ey) / l
      if (d < edge) edge = d
    }
  return edge
}

/** A smooth periodic field evaluated on a coarse grid (period / div per
 *  side) and bilinearly upsampled to size² — for mottling, masks and warps,
 *  never for heights that get shaded (bilinear creases show in the light).
 *  fn takes (u, v) ∈ [0,1)² over one period; pixel x maps to
 *  u = (x + 0.5 − offset) / period (frames: period E, offset B). */
export function lowField(
  size: number,
  div: number,
  fn: (u: number, v: number) => number,
  period = size,
  offset = 0
): Float32Array {
  const g = Math.max(8, Math.round(period / div))
  const lo = new Float32Array(g * g)
  for (let j = 0, k = 0; j < g; j++) for (let i = 0; i < g; i++, k++) lo[k] = fn(i / g, j / g)
  const out = new Float32Array(size * size)
  const s = g / period
  const cx = new Int32Array(size),
    cx1 = new Int32Array(size),
    fxs = new Float32Array(size)
  for (let x = 0; x < size; x++) {
    const gx = (x + 0.5 - offset) * s
    const x0 = Math.floor(gx)
    fxs[x] = gx - x0
    cx[x] = wrapI(x0, g)
    cx1[x] = wrapI(x0 + 1, g)
  }
  for (let y = 0, o = 0; y < size; y++) {
    const gy = (y + 0.5 - offset) * s
    const y0 = Math.floor(gy),
      fy = gy - y0
    const r0 = wrapI(y0, g) * g,
      r1 = wrapI(y0 + 1, g) * g
    for (let x = 0; x < size; x++, o++) {
      const c0 = cx[x],
        c1 = cx1[x],
        fx = fxs[x]
      const a = lo[r0 + c0] + (lo[r0 + c1] - lo[r0 + c0]) * fx
      const b = lo[r1 + c0] + (lo[r1 + c1] - lo[r1 + c0]) * fx
      out[o] = a + (b - a) * fy
    }
  }
  return out
}

/** Visit only the pixels within `depth` of the image edge — a frame's
 *  centre is transparent, so there's no point painting it. */
export function forBorder(
  size: number,
  depth: number,
  fn: (x: number, y: number, i: number) => void
): void {
  const d = Math.min(Math.ceil(depth), size >> 1)
  for (let y = 0; y < size; y++) {
    const row = y * size
    if (y < d || y >= size - d) {
      for (let x = 0; x < size; x++) fn(x, y, row + x)
    } else {
      for (let x = 0; x < d; x++) fn(x, y, row + x)
      for (let x = size - d; x < size; x++) fn(x, y, row + x)
    }
  }
}

/** A periodic (u, v) ↦ value function tabulated on an n × n grid and read
 *  back bilinearly — for slow warps sampled in non-image coordinates (a
 *  frame band's (t, a)). */
export function torusTable(
  n: number,
  fn: (u: number, v: number) => number
): (u: number, v: number) => number {
  const tb = new Float32Array(n * n)
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) tb[k] = fn(i / n, j / n)
  return (u, v) => {
    const gx = u * n,
      gy = v * n
    const x0 = Math.floor(gx),
      y0 = Math.floor(gy)
    const fx = gx - x0,
      fy = gy - y0
    const c0 = wrapI(x0, n),
      c1 = wrapI(x0 + 1, n)
    const r0 = wrapI(y0, n) * n,
      r1 = wrapI(y0 + 1, n) * n
    const a = tb[r0 + c0] + (tb[r0 + c1] - tb[r0 + c0]) * fx
    const b = tb[r1 + c0] + (tb[r1 + c1] - tb[r1 + c0]) * fx
    return a + (b - a) * fy
  }
}
