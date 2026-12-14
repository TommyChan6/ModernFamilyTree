// Shared helpers for the fibre surfaces (paper, papyrus, silk, bamboo):
// wrapped fibre strokes, periodic partitions, 1-D periodic edge profiles and
// a torn-edge frame painter (paper's deckle, papyrus's frayed strip ends).
// Pure — no DOM; everything that touches the tile wraps.
import { fbm, hash2, pnoise, rng } from './core'
import type { RGB } from './core'

export const wrap = (a: number, n: number): number => ((a % n) + n) % n
export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)
export function smoothstep(a: number, b: number, t: number): number {
  const k = clamp01((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}

/** Bilinear additive splat of weight `w` at (x, y), wrapping. */
export function splat(f: Float32Array, size: number, x: number, y: number, w: number): void {
  const fx = Math.floor(x),
    fy = Math.floor(y)
  const ax = x - fx,
    ay = y - fy
  const x0 = wrap(fx, size),
    x1 = x0 + 1 === size ? 0 : x0 + 1
  const y0 = wrap(fy, size),
    y1 = y0 + 1 === size ? 0 : y0 + 1
  const r0 = y0 * size,
    r1 = y1 * size
  f[r0 + x0] += w * (1 - ax) * (1 - ay)
  f[r0 + x1] += w * ax * (1 - ay)
  f[r1 + x0] += w * (1 - ax) * ay
  f[r1 + x1] += w * ax * ay
}

/** Bilinear splat clipped to a non-wrapping `w` × `h` image. */
export function splatClip(
  f: Float32Array,
  w: number,
  h: number,
  x: number,
  y: number,
  k: number
): void {
  const fx = Math.floor(x),
    fy = Math.floor(y)
  if (fx < 0 || fy < 0 || fx + 1 >= w || fy + 1 >= h) return
  const ax = x - fx,
    ay = y - fy
  const i = fy * w + fx
  f[i] += k * (1 - ax) * (1 - ay)
  f[i + 1] += k * ax * (1 - ay)
  f[i + w] += k * (1 - ax) * ay
  f[i + w + 1] += k * ax * ay
}

/**
 * One fibre: a gently curving path of `len` px starting at (x, y) heading
 * `ang`, deposited as a line of density `amp` per px (tapered at both ends).
 * `bend` = curvature (rad/px), `wobble` = random change of curvature, `damp`
 * (< 1) pulls the curvature back toward `bend` so long fibres don't loop.
 */
export function fibre(
  f: Float32Array,
  size: number,
  x: number,
  y: number,
  ang: number,
  len: number,
  bend: number,
  wobble: number,
  amp: number,
  r: () => number,
  splatFn?: (x: number, y: number, w: number) => void,
  damp = 1
): void {
  const step = 0.6
  const n = Math.max(2, Math.ceil(len / step))
  let a = ang,
    c = bend
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1)
    const taper = Math.sqrt(Math.sin(Math.PI * (0.08 + 0.84 * t)))
    if (splatFn) splatFn(x, y, amp * step * taper)
    else splat(f, size, x, y, amp * step * taper)
    if ((k & 3) === 0) c = bend + (c - bend) * damp + (r() - 0.5) * wobble
    a += c * step
    x += Math.cos(a) * step
    y += Math.sin(a) * step
  }
}

/** Mean of a field. */
export function meanOf(f: Float32Array): number {
  let s = 0
  for (let i = 0; i < f.length; i++) s += f[i]
  return s / f.length
}

/** Scale a field so its mean is 1 (fibre density → size-independent units). */
export function normalizeMean(f: Float32Array): Float32Array {
  const m = meanOf(f) || 1
  for (let i = 0; i < f.length; i++) f[i] /= m
  return f
}

/** `n` cut points in [0, size) splitting it into uneven parts (sorted; the
 *  last part wraps to the first). `jitter` 0..1 = unevenness. */
export function partition(n: number, size: number, jitter: number, r: () => number): number[] {
  const w: number[] = []
  let sum = 0
  for (let k = 0; k < n; k++) {
    const v = 1 + (r() - 0.5) * 2 * jitter
    w.push(v)
    sum += v
  }
  const off = r() * (size / n)
  const cuts: number[] = []
  let acc = off
  for (let k = 0; k < n; k++) {
    cuts.push(acc)
    acc += (w[k] / sum) * size
  }
  return cuts
}

/** Locate `p` (wrapped) among periodic cut points → [index, offset from its
 *  start, width of that part]. */
export function locate(cuts: number[], size: number, p: number): [number, number, number] {
  const n = cuts.length
  p = wrap(p - cuts[0], size)
  // cuts relative to the first
  let lo = 0
  for (let k = 1; k < n; k++) {
    if (cuts[k] - cuts[0] <= p) lo = k
    else break
  }
  const start = cuts[lo] - cuts[0]
  const end = lo + 1 < n ? cuts[lo + 1] - cuts[0] : size
  return [lo, p - start, end - start]
}

/** A 1-D periodic profile sampled per pixel: `out[k]` for coordinate
 *  k − `offset`, period `period` px. ≈ [-1, 1]. */
export function edgeProfile(
  count: number,
  offset: number,
  period: number,
  cells: number,
  octaves: number,
  seed: number
): Float32Array {
  const out = new Float32Array(count)
  for (let k = 0; k < count; k++) {
    const t = wrap(k - offset + 0.5, period) / period
    out[k] = fbm(t, 0.37, { px: cells, py: 1, octaves, seed })
  }
  return out
}

/** Rounded min of two inside-distances (a rounded corner of radius `r`). */
export function rmin(a: number, b: number, r: number): number {
  if (a < r && b < r) return r - Math.hypot(r - a, r - b)
  return a < b ? a : b
}

// ── Torn-edge frame ─────────────────────────────────────────────────────────

export interface TornEdgeOpts {
  size: number
  /** Border width as a fraction of the image (the SurfaceFrame slice). */
  slice: number
  seed: number
  /** Where the sheet's edge sits, as a fraction of the border width from
   *  the OUTSIDE. */
  inset: number
  /** Coarse / fine waviness of the edge, px at 512. */
  wave: number
  fray: number
  /** Feathered (thin, translucent) zone inside the edge, px at 512. */
  feather: number
  /** Corner rounding, px at 512. */
  corner: number
  /** What the sheet lies on. */
  board: RGB
  boardAlpha: number
  /** Cast shadow of the sheet on the board (offset px at 512, softness px). */
  shadow: { dx: number; dy: number; soft: number; strength: number }
  /** Wisps of fibre reaching out past the edge. `aniso`: per side, fibres
   *  run along x on left/right edges (`h`), along y on top/bottom (`v`) or
   *  roughly outward (`out`). */
  wisps: {
    perPx: number
    len: [number, number]
    spread: number
    mode: 'out' | 'h' | 'v' | 'hv'
    /** How far outside the edge fibres may start (px at 512). */
    reach: number
    /** Curliness (rad/px). */
    bend: number
    /** Coverage per unit fibre density. */
    gain: number
  }
  /** Optional rim tint just inside the edge (light catching / browning). */
  rim?: { color: RGB; alpha: number; width: number }
  /** Stepped edges (papyrus strip ends): on these sides the edge jumps
   *  by up to ±`amp` px (at 512) between `count` uneven segments. */
  steps?: { sides: number[]; count: number; amp: number }
  /** Optional per-pixel colour of the frayed fibres where the board is
   *  thinned (defaults to letting the tile show through). */
  fibreColor?: RGB
}

/** Paint a sheet's torn / deckled edge as a frame: the board (with the
 *  sheet's cast shadow) outside an irregular, feathered, wisp-fringed edge;
 *  transparent inside, where the tile shows. Each edge band repeats with
 *  period size − 2·border. */
export function tornEdgeFrame(o: TornEdgeOpts): Uint8ClampedArray {
  const S = o.size,
    s = S / 512
  const B = Math.round(o.slice * S)
  const E = S - 2 * B
  const inset = o.inset * B
  // per-side edge positions (distance of the edge from the outside)
  const side = (k: number) => {
    const coarse = edgeProfile(S, B, E, 6, 4, o.seed + k * 31)
    const fine = edgeProfile(S, B, E, 64, 2, o.seed + k * 31 + 7)
    const e = new Float32Array(S)
    for (let i = 0; i < S; i++) e[i] = inset + o.wave * s * coarse[i] + o.fray * s * fine[i]
    const st = o.steps
    if (st && st.sides.includes(k)) {
      const rr = rng(o.seed * 31 + k * 7 + 1)
      const cuts = partition(st.count, E, 0.5, rr)
      const offs = cuts.map(() => (rr() - 0.5) * 2 * st.amp * s)
      const soft = 1.5 * s
      for (let i = 0; i < S; i++) {
        const [idx, off] = locate(cuts, E, i - B)
        const prev = offs[(idx + offs.length - 1) % offs.length]
        // ease into each segment over a px or two (torn, not cut)
        e[i] += prev + (offs[idx] - prev) * smoothstep(0, soft * 2, off)
      }
    }
    return e
  }
  const eT = side(0),
    eB = side(1),
    eL = side(2),
    eR = side(3)
  const R = o.corner * s
  const ci = (i: number) => (i < 0 ? 0 : i >= S ? S - 1 : i)
  const D = (x: number, y: number) => {
    const xi = ci(Math.round(x)),
      yi = ci(Math.round(y))
    const aT = y - eT[xi],
      aB = S - y - eB[xi],
      aL = x - eL[yi],
      aR = S - x - eR[yi]
    return rmin(aL < aR ? aL : aR, aT < aB ? aT : aB, R)
  }
  // wisps
  const W = new Float32Array(S * S)
  const r = rng(o.seed * 977 + 13)
  const sp = (x: number, y: number, w: number) => splatClip(W, S, S, x, y, w)
  const nPer = Math.round(o.wisps.perPx * E)
  for (let k = 0; k < 4; k++) {
    const e = [eT, eB, eL, eR][k]
    // outward direction per side
    const out = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][k]
    for (let j = 0; j < nPer; j++) {
      const t = r() * E
      // fibres come in clumps: some stretches of the edge are clean
      const clump = fbm(t / E, 0.71, { px: 9, py: 1, octaves: 2, seed: o.seed + k * 17 })
      if (r() > 0.15 + 0.85 * smoothstep(-0.35, 0.35, clump)) continue
      const len = (o.wisps.len[0] + r() * (o.wisps.len[1] - o.wisps.len[0])) * s
      let ang: number
      const m = o.wisps.mode
      const sp2 = o.wisps.spread
      const along = (k < 2 ? 0 : Math.PI / 2) + (r() < 0.5 ? Math.PI : 0)
      if (m === 'out') ang = r() < 0.3 ? out + (r() - 0.5) * 2 * sp2 : along + (r() - 0.5) * 2 * sp2
      else {
        // fibres lie along the strips: horizontal strips fray on the
        // left/right edges (pointing out), lie flat along top/bottom
        const horiz = m === 'h' || (m === 'hv' && k >= 2)
        const dir = horiz ? 0 : Math.PI / 2
        const pointsOut = horiz === k >= 2
        ang = pointsOut
          ? out + (r() - 0.5) * 2 * sp2 * 0.35
          : dir + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 2 * sp2 * 0.3
      }
      const bend = (r() - 0.5) * o.wisps.bend
      const amp = 0.45 + r() * 0.7
      const depth = -o.wisps.reach * s * r() * r() + r() * o.feather * s
      const seedR = r() * 1e9
      for (let rep = -1; rep <= 1; rep++) {
        const tt = t + rep * E
        const p = B + tt
        if (p < -2 || p > S + 2) continue
        const pi = ci(Math.round(p))
        const d = e[pi] + depth
        let x: number, y: number
        if (k === 0) [x, y] = [p, d]
        else if (k === 1) [x, y] = [p, S - d]
        else if (k === 2) [x, y] = [d, p]
        else [x, y] = [S - d, p]
        if (D(x, y) < -1) continue
        fibre(W, S, x, y, ang, len, bend / s, 0.04 / s, amp, rng(seedR), sp)
      }
    }
  }
  const out = new Uint8ClampedArray(S * S * 4)
  const F = o.feather * s
  const sdx = o.shadow.dx * s,
    sdy = o.shadow.dy * s,
    ssoft = o.shadow.soft * s
  for (let y = 0; y < S; y++) {
    const inY = y >= B && y < S - B
    for (let x = 0; x < S; x++) {
      if (inY && x >= B && x < S - B) continue
      const i = y * S + x
      const d = D(x + 0.5, y + 0.5)
      // fuzz: the edge is fibrous, not a cut line
      const u = (x - B) / E,
        v = (y - B) / E
      const fz =
        pnoise(u * 64, v * 64, 64, 64, o.seed + 5) * 0.6 +
        pnoise(u * 160, v * 160, 160, 160, o.seed + 9) * 0.4
      const dd = d + fz * F * 0.6
      let cov = smoothstep(-0.5 * s, F, dd)
      cov *= cov // the pulp thins out toward the edge
      // …unevenly: translucent thin patches in the margin
      const thin = 0.5 + 0.5 * pnoise(u * 40, v * 40, 40, 40, o.seed + 3)
      cov *= 1 - 0.4 * thin * (1 - smoothstep(0, F * 1.6, dd))
      const wv = W[i]
      cov = clamp01(cov + wv * o.wisps.gain * (1 - cov))
      if (cov >= 0.999 && !(o.rim && d < o.rim.width * s)) continue
      // board + cast shadow
      const sh = smoothstep(-ssoft, ssoft, D(x + 0.5 - sdx, y + 0.5 - sdy) + ssoft * 0.3)
      const k = 1 - o.shadow.strength * sh
      let bA = o.boardAlpha * (1 - cov)
      let cr = o.board[0] * k,
        cg = o.board[1] * k,
        cb = o.board[2] * k
      if (o.fibreColor && wv > 0 && cov < 1) {
        const t = clamp01(wv * 1.2) * (1 - smoothstep(0, F, dd))
        cr += (o.fibreColor[0] - cr) * t
        cg += (o.fibreColor[1] - cg) * t
        cb += (o.fibreColor[2] - cb) * t
        bA = Math.max(bA, t * 0.9 * (1 - cov) + bA * (1 - t))
      }
      // rim tint just inside the edge
      let tA = 0
      if (o.rim) tA = o.rim.alpha * cov * (1 - smoothstep(0, o.rim.width * s, dd))
      const a = tA + bA * (1 - tA)
      if (a <= 0.002) continue
      const q = i * 4
      const rc = o.rim ? o.rim.color : o.board
      out[q] = ((rc[0] * tA + cr * bA * (1 - tA)) / a) * 255
      out[q + 1] = ((rc[1] * tA + cg * bA * (1 - tA)) / a) * 255
      out[q + 2] = ((rc[2] * tA + cb * bA * (1 - tA)) / a) * 255
      out[q + 3] = a * 255
    }
  }
  return out
}

/** A smooth, low-frequency periodic field: `fn(u, v)` evaluated on a
 *  `grid` × `grid` lattice and bilinearly upsampled (wrapping) — for
 *  cockling / tone drift that would waste full-resolution noise calls. */
export function lowField(
  size: number,
  grid: number,
  fn: (u: number, v: number) => number
): Float32Array {
  const g = Math.min(grid, size)
  const lat = new Float32Array(g * g)
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) lat[j * g + i] = fn(i / g, j / g)
  const out = new Float32Array(size * size)
  const k = g / size
  for (let y = 0; y < size; y++) {
    const fy = y * k
    const y0 = Math.floor(fy),
      ay = fy - y0
    const r0 = (y0 % g) * g,
      r1 = ((y0 + 1) % g) * g
    for (let x = 0; x < size; x++) {
      const fx = x * k
      const x0 = Math.floor(fx),
        ax = fx - x0
      const x0w = x0 % g,
        x1 = (x0 + 1) % g
      const a = lat[r0 + x0w] + (lat[r0 + x1] - lat[r0 + x0w]) * ax
      const b = lat[r1 + x0w] + (lat[r1 + x1] - lat[r1 + x0w]) * ax
      out[y * size + x] = a + (b - a) * ay
    }
  }
  return out
}

/** A soft-edged capsule (segment with radius `rad`, px), combined with max —
 *  flecks, knots, thread slubs. Wraps. */
export function capsule(
  f: Float32Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rad: number,
  w: number
): void {
  const dx = x1 - x0,
    dy = y1 - y0
  const L2 = dx * dx + dy * dy || 1e-6
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2
  const R = Math.sqrt(L2) / 2 + rad + 1
  const xa = Math.floor(cx - R),
    xb = Math.ceil(cx + R),
    ya = Math.floor(cy - R),
    yb = Math.ceil(cy + R)
  for (let y = ya; y <= yb; y++) {
    const row = wrap(y, size) * size
    const py = y + 0.5 - y0
    for (let x = xa; x <= xb; x++) {
      const px = x + 0.5 - x0
      let t = (px * dx + py * dy) / L2
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const d = Math.hypot(px - t * dx, py - t * dy)
      if (d >= rad + 0.6) continue
      const v = w * smoothstep(rad + 0.6, rad - 0.6, d)
      const i = row + wrap(x, size)
      if (v > f[i]) f[i] = v
    }
  }
}

/** An anisotropic periodic field whose features run along x (streaks,
 *  fibres): `fn` is evaluated every `step` px in x (all rows) and linearly
 *  interpolated between — cheap, as long as it varies slowly along x. */
export function alongX(
  size: number,
  step: number,
  fn: (u: number, v: number) => number
): Float32Array {
  const cols = Math.max(1, Math.round(size / step))
  const st = size / cols
  const out = new Float32Array(size * size)
  const c = new Float32Array(cols)
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size
    for (let k = 0; k < cols; k++) c[k] = fn((k * st + 0.5) / size, v)
    const row = y * size
    for (let x = 0; x < size; x++) {
      const f = x / st
      const k0 = Math.floor(f),
        a = f - k0
      const k1 = k0 + 1 === cols ? 0 : k0 + 1
      out[row + x] = c[k0] + (c[k1] - c[k0]) * a
    }
  }
  return out
}

/** As alongX, for features that run along y. */
export function alongY(
  size: number,
  step: number,
  fn: (u: number, v: number) => number
): Float32Array {
  const t = alongX(size, step, (u, v) => fn(v, u))
  // transpose
  const out = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] = t[x * size + y]
  return out
}

/**
 * Parallel thread lines across a periodic coordinate `w` ∈ [0, 1) (e.g. the
 * warped v of horizontal fibres): `n` lines per tile, unevenly spaced, each
 * with its own strength, broken along `u`. Returns 0..1 (line darkness).
 * `width` = line half-width in px, `size` the tile size.
 */
export function threadLines(
  u: number,
  w: number,
  n: number,
  size: number,
  width: number,
  presence: number,
  seed: number
): number {
  const t = wrap(w, 1) * n
  const i0 = Math.floor(t)
  let best = 0
  for (let d = -1; d <= 1; d++) {
    const idx = wrap(i0 + d, n)
    const hs = hash2(idx, 0, seed)
    if (hs > presence) continue
    const off = (hash2(idx, 1, seed) - 0.5) * 0.7
    const dpx = Math.abs(t - (i0 + d + 0.5 + off)) * (size / n)
    if (dpx > width * 3) continue
    const strength = 0.35 + 0.65 * hash2(idx, 2, seed)
    // broken along its length
    const brk = smoothstep(-0.35, 0.45, pnoise(u * 9, idx * 0.618, 9, 1e6, seed + idx))
    const v = strength * brk * Math.exp(-(dpx * dpx) / (width * width))
    if (v > best) best = v
  }
  return best
}
