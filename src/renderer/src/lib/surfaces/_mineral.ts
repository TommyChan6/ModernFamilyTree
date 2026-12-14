// Shared helpers for the mineral surfaces (stone, marble, slate, bronze):
// small maths, chisel-cut axis-aligned grooves with mitred ends, and the
// band geometry the carved frames share — a motif designed once in band
// coordinates (s along the edge, t in from the outer edge) and laid onto all
// four edges clockwise, so every edge repeats seamlessly along its length.
import type { RGB } from './core'

export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Write an sRGB triple into a 3-float-per-pixel albedo buffer. */
export function putRGB(alb: Float32Array, i: number, r: number, g: number, b: number): void {
  const j = i * 3
  alb[j] = r
  alb[j + 1] = g
  alb[j + 2] = b
}

/** Mix `c` toward `t` by k into out (all RGB). */
export function lerp3(c: RGB, t: RGB, k: number, out: RGB): RGB {
  out[0] = c[0] + (t[0] - c[0]) * k
  out[1] = c[1] + (t[1] - c[1]) * k
  out[2] = c[2] + (t[2] - c[2]) * k
  return out
}

/** A seeded integer from a few numbers (variant/size/seed mixing). */
export function mixSeed(...n: number[]): number {
  let h = 0x811c9dc5
  for (const v of n) {
    h ^= v | 0
    h = Math.imul(h, 0x01000193)
    h ^= h >>> 15
  }
  return h >>> 0
}

/**
 * A chisel-cut groove (or a raised bead, when stamped into a height-positive
 * field) along an AXIS-ALIGNED segment. Distance is Chebyshev to the segment,
 * so the ends stop square (a chisel stop) and two grooves meeting at a corner
 * mitre exactly like a real V-cut. Non-wrapping (frames); combined with max.
 * `profile` 'v' = V-section, 'u' = rounded, 'flat' = flat-bottomed with
 * steep 1-px-feathered walls (a sunk channel).
 */
export function stampAA(
  f: Float32Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  depth: number,
  profile: 'v' | 'u' | 'flat' = 'v'
): void {
  const hw = width / 2
  const ax0 = Math.min(x0, x1),
    ax1 = Math.max(x0, x1),
    ay0 = Math.min(y0, y1),
    ay1 = Math.max(y0, y1)
  const X0 = Math.max(0, Math.floor(ax0 - hw)),
    X1 = Math.min(size - 1, Math.ceil(ax1 + hw)),
    Y0 = Math.max(0, Math.floor(ay0 - hw)),
    Y1 = Math.min(size - 1, Math.ceil(ay1 + hw))
  for (let y = Y0; y <= Y1; y++) {
    const py = y + 0.5
    const oy = py < ay0 ? ay0 - py : py > ay1 ? py - ay1 : 0
    for (let x = X0; x <= X1; x++) {
      const px = x + 0.5
      const ox = px < ax0 ? ax0 - px : px > ax1 ? px - ax1 : 0
      const d = (ox > oy ? ox : oy) / hw
      if (d >= 1) continue
      const k =
        profile === 'v' ? 1 - d : profile === 'u' ? Math.sqrt(1 - d * d) : clamp01((1 - d) * hw)
      const c = depth * k
      const i = y * size + x
      if (c > f[i]) f[i] = c
    }
  }
}

/** Clockwise band → image mapping. Edge 0 = top (s runs right), 1 = right
 *  (s runs down), 2 = bottom (s runs left), 3 = left (s runs up); s = 0 is
 *  where the edge strip leaves the corner (B px from the image side), t is
 *  measured in from the outer edge. */
export function edgeXY(e: number, size: number, B: number, s: number, t: number): [number, number] {
  switch (e) {
    case 0:
      return [B + s, t]
    case 1:
      return [size - t, B + s]
    case 2:
      return [size - B - s, size - t]
    default:
      return [t, size - B - s]
  }
}

/**
 * Stamp a polyline given in band coordinates ([s, t, s, t, …]) onto all four
 * edges, clipped to s ∈ [sMin, sMax]. Axis-aligned segments use the mitred
 * `stampAA`; others the round-ended `groove`.
 */
export function stampBand(
  f: Float32Array,
  size: number,
  B: number,
  pts: number[],
  sMin: number,
  sMax: number,
  width: number,
  depth: number,
  profile: 'v' | 'u' | 'flat' = 'v'
): void {
  for (let k = 0; k + 3 < pts.length; k += 2) {
    let s0 = pts[k],
      t0 = pts[k + 1],
      s1 = pts[k + 2],
      t1 = pts[k + 3]
    // Clip to the s window.
    if (s0 > s1) {
      ;[s0, s1, t0, t1] = [s1, s0, t1, t0]
    }
    if (s1 < sMin || s0 > sMax) continue
    if (s0 < sMin) {
      t0 = s1 === s0 ? t0 : t0 + ((t1 - t0) * (sMin - s0)) / (s1 - s0)
      s0 = sMin
    }
    if (s1 > sMax) {
      t1 = s1 === s0 ? t1 : t0 + ((t1 - t0) * (sMax - s0)) / (s1 - s0)
      s1 = sMax
    }
    const aligned = Math.abs(s1 - s0) < 1e-6 || Math.abs(t1 - t0) < 1e-6
    for (let e = 0; e < 4; e++) {
      const [x0, y0] = edgeXY(e, size, B, s0, t0)
      const [x1, y1] = edgeXY(e, size, B, s1, t1)
      if (aligned) stampAA(f, size, x0, y0, x1, y1, width, depth, profile)
      else groove(f, size, x0, y0, x1, y1, width, depth, profile === 'v' ? 'v' : 'u')
    }
  }
}

/** Per-pixel inset from the nearest image side (mitred: t = min distance). */
export function frameInset(size: number): Float32Array {
  const t = new Float32Array(size * size)
  for (let y = 0, i = 0; y < size; y++) {
    const dy = Math.min(y + 0.5, size - y - 0.5)
    for (let x = 0; x < size; x++, i++) {
      const dx = Math.min(x + 0.5, size - x - 0.5)
      t[i] = dx < dy ? dx : dy
    }
  }
  return t
}

/** Square rings / crosses in all four corners, mirrored from a top-left
 *  design given as axis-aligned segments [x0, y0, x1, y1] in image px. */
export function stampCorners(
  f: Float32Array,
  size: number,
  segs: number[][],
  width: number,
  depth: number,
  profile: 'v' | 'u' | 'flat' = 'v'
): void {
  for (const [x0, y0, x1, y1] of segs)
    for (let m = 0; m < 4; m++) {
      const fx = (x: number) => (m & 1 ? size - x : x)
      const fy = (y: number) => (m & 2 ? size - y : y)
      stampAA(f, size, fx(x0), fy(y0), fx(x1), fy(y1), width, depth, profile)
    }
}

/** A closed axis-aligned square as four segments. */
export function squareSegs(a: number, b: number): number[][] {
  return [
    [a, a, b, a],
    [b, a, b, b],
    [b, b, a, b],
    [a, b, a, a]
  ]
}

/** Alpha that is 1 out to `solid` px from the outer edge, then feathers to 0
 *  at `clear` (smoothstep), 0 inside. */
export function featherAlpha(inset: Float32Array, solid: number, clear: number): Float32Array {
  const a = new Float32Array(inset.length)
  const c = Math.max(clear, solid + 0.5)
  for (let i = 0; i < a.length; i++) a[i] = 1 - smoothstep(solid, c, inset[i])
  return a
}

const wrap = (a: number, n: number): number => ((a % n) + n) % n

/**
 * A groove along any segment (pixels, WRAPPING) — like core's carveSegment
 * but visiting only the pixels of the capsule, row by row (thin diagonal
 * strokes by the thousand stay cheap). Combined with max.
 */
export function groove(
  f: Float32Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  depth: number,
  profile: 'v' | 'u' | 'bowl' = 'v'
): void {
  const hw = width / 2
  const dx = x1 - x0,
    dy = y1 - y0
  const L2 = dx * dx + dy * dy || 1e-9
  const L = Math.sqrt(L2)
  const ya = Math.floor(Math.min(y0, y1) - hw),
    yb = Math.ceil(Math.max(y0, y1) + hw)
  const xa = Math.floor(Math.min(x0, x1) - hw),
    xb = Math.ceil(Math.max(x0, x1) + hw)
  const hw2 = hw * hw
  for (let y = ya; y <= yb; y++) {
    const py = y + 0.5 - y0
    // x-span of the infinite band |cross| < hw on this row.
    let lo = xa,
      hi = xb
    if (Math.abs(dy) > 1e-6) {
      const xc = (py * dx) / dy
      const half = Math.abs((hw * L) / dy)
      lo = Math.max(lo, Math.floor(x0 + xc - half - 0.5))
      hi = Math.min(hi, Math.ceil(x0 + xc + half))
    }
    const row = wrap(y, size) * size
    for (let x = lo; x <= hi; x++) {
      const px = x + 0.5 - x0
      let t = (px * dx + py * dy) / L2
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const ex = px - t * dx,
        ey = py - t * dy
      const d2 = ex * ex + ey * ey
      if (d2 >= hw2) continue
      const q = d2 / hw2
      const c =
        depth *
        (profile === 'v'
          ? 1 - Math.sqrt(q)
          : profile === 'u'
            ? Math.sqrt(1 - q)
            : (1 - q) * (1 - q))
      const i = row + wrap(x, size)
      if (c > f[i]) f[i] = c
    }
  }
}

/** A round pit, WRAPPING, combined with max — a smooth bowl ((1 − r²)²,
 *  no vertical rim), so it shades the same at every tile resolution. */
export function dimple(
  f: Float32Array,
  size: number,
  cx: number,
  cy: number,
  r: number,
  depth: number
): void {
  const x0 = Math.floor(cx - r),
    x1 = Math.ceil(cx + r),
    y0 = Math.floor(cy - r),
    y1 = Math.ceil(cy + r)
  const ir2 = 1 / (r * r)
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    const row = wrap(y, size) * size
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const q = (dx * dx + dy * dy) * ir2
      if (q >= 1) continue
      const c = depth * (1 - q) * (1 - q)
      const i = row + wrap(x, size)
      if (c > f[i]) f[i] = c
    }
  }
}

/**
 * A smooth low-frequency field computed on a coarse grid (size / div) and
 * bilinearly upsampled with wrap-around — for mottling, stains and broad
 * undulation, where per-pixel noise would be wasted work. `fn(u, v)` gets
 * tile positions in [0, 1).
 */
export function lowField(
  size: number,
  div: number,
  fn: (u: number, v: number) => number
): Float32Array {
  const m = Math.max(4, Math.round(size / div))
  const g = new Float32Array(m * m)
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) g[y * m + x] = fn(x / m, y / m)
  const out = new Float32Array(size * size)
  const k = m / size
  for (let y = 0, i = 0; y < size; y++) {
    const gy = (y + 0.5) * k
    const yi = Math.floor(gy)
    const fy = gy - yi
    const r0 = wrap(yi, m) * m,
      r1 = wrap(yi + 1, m) * m
    for (let x = 0; x < size; x++, i++) {
      const gx = (x + 0.5) * k
      const xi = Math.floor(gx)
      const fx = gx - xi
      const c0 = wrap(xi, m),
        c1 = wrap(xi + 1, m)
      const a = g[r0 + c0] + (g[r0 + c1] - g[r0 + c0]) * fx
      const b = g[r1 + c0] + (g[r1 + c1] - g[r1 + c0]) * fx
      out[i] = a + (b - a) * fy
    }
  }
  return out
}

function hashCell(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/** Output of `cells()`: f1, f2 distances (cell units) and the nearest cell's id. */
export interface CellOut {
  f1: number
  f2: number
  id: number
}

/**
 * Periodic cellular noise like core's `worley`, but ~3× cheaper for the
 * hot loops here: squared distances, one hash per cell (jitter and id all
 * from its bits), a single sqrt per result.
 */
export function cells(u: number, v: number, n: number, seed: number, o: CellOut): CellOut {
  const x = u * n,
    y = v * n
  const xi = Math.floor(x),
    yi = Math.floor(y)
  let d1 = 1e9,
    d2 = 1e9,
    id = 0
  for (let j = -1; j <= 1; j++) {
    const cy = yi + j
    let wy = cy % n
    if (wy < 0) wy += n
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i
      let wx = cx % n
      if (wx < 0) wx += n
      const h = hashCell(wx, wy, seed)
      const dx = cx + (h & 1023) / 1024 - x,
        dy = cy + ((h >>> 10) & 1023) / 1024 - y
      const d = dx * dx + dy * dy
      if (d < d1) {
        d2 = d1
        d1 = d
        id = (h >>> 20) / 4096
      } else if (d < d2) d2 = d
    }
  }
  o.f1 = Math.sqrt(d1)
  o.f2 = Math.sqrt(d2)
  o.id = id
  return o
}

/**
 * Lay a seamless material tile of side `E` (the frame's edge-strip length)
 * under a frame image: frame pixel (x, y) takes tile pixel ((x − B) mod E,
 * (y − B) mod E). Every edge strip then repeats seamlessly along its length
 * (CSS border-image `round`) and the corners continue it. `comps` = values
 * per pixel (1 for height, 3 for albedo).
 */
export function tileToFrame(
  src: Float32Array,
  E: number,
  size: number,
  B: number,
  comps = 1
): Float32Array {
  const out = new Float32Array(size * size * comps)
  for (let y = 0; y < size; y++) {
    const ty = wrap(y - B, E) * E
    for (let x = 0; x < size; x++) {
      const s = (ty + wrap(x - B, E)) * comps,
        d = (y * size + x) * comps
      for (let k = 0; k < comps; k++) out[d + k] = src[s + k]
    }
  }
  return out
}
