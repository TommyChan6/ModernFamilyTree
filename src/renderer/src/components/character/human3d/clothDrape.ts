// Cloth drape for the procedural garment shells (pure — no THREE).
//
// A shell starts as the skin pushed out by the fabric's thickness. Real cloth
// doesn't shrink-wrap: it spans hollows (between the breasts, the small of
// the back, the gluteal fold, behind the knee, the crotch) and hangs from the
// widest point above. Per body "tube" (torso, each leg, each arm) we model
// that in a polar grid around the tube's axis:
//   1. per slice, the largest skin radius in each angular bin,
//   2. a partial convex hull of each slice — cloth bridges concavities across,
//   3. a slope-limited envelope down the tube — cloth hangs from above and can
//      only taper inward so fast (the garment's "fit"),
//   3b. optionally a ball dilation (roundAt) — over the bust the hull and the
//      hanging envelope meet in a cone tipped by the nipple; cloth caps it,
//   4. a small blur; then every vertex is pushed out radially to the envelope.
// Callers blend the per-tube displacements by the vertices' tube weights.
//
// Tests: tests/human3dWardrobe.test.js

export type V3 = [number, number, number]

export interface Tube {
  origin: V3
  /** Unit axis — the direction the cloth hangs along (t grows that way). */
  axis: V3
  /** Unit reference direction ⟂ axis (angle 0). */
  ref: V3
}

export interface DrapeOptions {
  /** Max inward taper going down the tube (dm of radius per dm of axis). */
  slope: number
  /**
   * Max taper going UP the tube (dm per dm; default none): the envelope is
   * carried both ways, so a dip between two bulges is spanned from both
   * sides — a sleeve pulled taut from the forearm over the elbow's hollow,
   * not just hanging from the bicep.
   */
  rise?: number
  /** 0..1 — how fully each slice bridges concavities (1 = convex hull). */
  hull: number
  /** Max stand-off from the skin (dm). */
  maxSlack: number
  /** Bin size along the axis (dm). */
  binT?: number
  /** Angular bins. */
  bins?: number
  /** Per vertex: > 0.5 may seed the envelope (others only receive it). */
  seed?: Float32Array
  /** Only vertices whose tube weight exceeds this seed the grid. */
  seedWeight?: number
  /**
   * EASE (dm): the garment's room over the body, added to the envelope — a
   * pattern is cut larger than the body it wraps (fitted ≈ 0.05, regular
   * ≈ 0.12, relaxed ≈ 0.2, oversized ≈ 0.35 of radius), so the cloth stands
   * off even where the hull already touches. Still capped by maxSlack.
   */
  ease?: number
  /** Per vertex: scales the ease (e.g. less over the shoulder cap). */
  easeMap?: Float32Array
  /**
   * ROUNDING radius (dm) per grid cell (t down the tube, angle in rad; 0 =
   * none): the envelope is dilated by a ball of that radius (a height-field
   * Minkowski sum, flat cloth unchanged). Cloth under tension can't follow a
   * point: over the bust apex the hull + hanging envelope meet in a cone
   * whose tip is the nipple — a woven cap rounds it off.
   */
  roundAt?: (t: number, ang: number) => number
}

/**
 * Dilate a polar height grid (rows × K, radius per cell) by a ball of radius
 * ρ(cell): h'(p) = max over q within ρ of h(q) + √(ρ² − d²) − ρ, d measured
 * on the cloth (axis step `binT`, arc = angle step × radius). Never lowers a
 * cell; leaves flat regions as they are; turns a cone's tip into a cap of
 * radius ρ. NaN cells are skipped.
 */
export function roundGrid(
  grid: Float64Array,
  rows: number,
  K: number,
  binT: number,
  rho: (r: number, k: number) => number
) {
  const src = Float64Array.from(grid)
  const da = (Math.PI * 2) / K
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < K; k++) {
      const c = src[r * K + k]
      if (!Number.isFinite(c)) continue
      const R = rho(r, k)
      if (!(R > 0)) continue
      const arc = Math.max(1e-3, c * da)
      const nr = Math.ceil(R / binT)
      const nk = Math.min(K >> 1, Math.ceil(R / arc))
      let best = c
      for (let dr = -nr; dr <= nr; dr++) {
        const rr = r + dr
        if (rr < 0 || rr >= rows) continue
        const ty = dr * binT
        for (let dk = -nk; dk <= nk; dk++) {
          const v = src[rr * K + ((k + dk + K) % K)]
          if (!Number.isFinite(v)) continue
          const tx = dk * arc
          const d2 = ty * ty + tx * tx
          if (d2 >= R * R) continue
          const h = v + Math.sqrt(R * R - d2) - R
          if (h > best) best = h
        }
      }
      grid[r * K + k] = best
    }
  }
  return grid
}

/** Cylindrical coordinates of p around a tube: t, angle (rad), radius, unit radial. */
export function tubeCoords(tube: Tube, x: number, y: number, z: number) {
  const { origin: o, axis: a, ref: r } = tube
  const dx = x - o[0]
  const dy = y - o[1]
  const dz = z - o[2]
  const t = dx * a[0] + dy * a[1] + dz * a[2]
  const qx = dx - t * a[0]
  const qy = dy - t * a[1]
  const qz = dz - t * a[2]
  const rad = Math.hypot(qx, qy, qz)
  // side = axis × ref
  const sx = a[1] * r[2] - a[2] * r[1]
  const sy = a[2] * r[0] - a[0] * r[2]
  const sz = a[0] * r[1] - a[1] * r[0]
  const ang = Math.atan2(qx * sx + qy * sy + qz * sz, qx * r[0] + qy * r[1] + qz * r[2])
  const inv = rad > 1e-9 ? 1 / rad : 0
  return { t, ang, rad, ux: qx * inv, uy: qy * inv, uz: qz * inv }
}

/**
 * Convex hull of a polar profile, resampled at the same angles. `r[k]` is the
 * radius at angle 2πk/K (NaN = no sample). Returns the hull radius per bin
 * (NaN where the hull can't be formed, e.g. < 3 samples or the origin lies
 * outside it).
 */
export function polarHull(r: Float64Array | number[]): Float64Array {
  const K = r.length
  const out = new Float64Array(K).fill(NaN)
  const pts: [number, number][] = []
  for (let k = 0; k < K; k++) {
    if (!Number.isFinite(r[k])) continue
    const a = (k / K) * Math.PI * 2
    pts.push([Math.cos(a) * r[k], Math.sin(a) * r[k]])
  }
  if (pts.length < 3) return out
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const cross = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0)
      lower.pop()
    lower.push(p)
  }
  const upper: [number, number][] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0)
      upper.pop()
    upper.push(p)
  }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1))
  if (hull.length < 3) return out
  // the origin must be inside (CCW hull: every edge has it on the left)
  for (let i = 0; i < hull.length; i++) {
    if (cross(hull[i], hull[(i + 1) % hull.length], [0, 0]) < 0) return out
  }
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    let best = NaN
    for (let i = 0; i < hull.length; i++) {
      const A = hull[i]
      const B = hull[(i + 1) % hull.length]
      // ray s·d = A + u·(B − A)
      const ex = B[0] - A[0]
      const ey = B[1] - A[1]
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-12) continue
      const s = (A[0] * ey - A[1] * ex) / den
      const u = (A[0] * dy - A[1] * dx) / den
      if (s > 0 && u >= -1e-9 && u <= 1 + 1e-9 && !(best <= s)) best = s
    }
    out[k] = best
  }
  return out
}

/**
 * Slope-limited envelope along a column (index order = hanging direction):
 * e[i] = max(v[i], e[i−1] − drop). NaN entries pass the envelope through.
 */
export function hangingEnvelope(v: Float64Array, drop: number): Float64Array {
  const e = new Float64Array(v.length)
  let prev = NaN
  for (let i = 0; i < v.length; i++) {
    const carried = Number.isFinite(prev) ? prev - drop : NaN
    const x = v[i]
    e[i] = Number.isFinite(x) ? (Number.isFinite(carried) ? Math.max(x, carried) : x) : carried
    prev = e[i]
  }
  return e
}

/**
 * Drape one tube. `pos` is the shell before draping (skin + thickness, n×3);
 * vertices with `weight` > 0 receive a radial push, written as
 * `out += weight · push` (n×3) and `slack += weight · |push|`.
 */
export function drapeTube(
  pos: Float32Array,
  weight: Float32Array,
  tube: Tube,
  opts: DrapeOptions,
  out: Float32Array,
  slack?: Float32Array
) {
  const n = weight.length
  const binT = opts.binT ?? 0.1
  const K = opts.bins ?? 64
  const seedW = opts.seedWeight ?? 0.5
  const T = new Float32Array(n)
  const ANG = new Float32Array(n)
  const RAD = new Float32Array(n)
  const U = new Float32Array(n * 3)
  let tMin = Infinity
  let tMax = -Infinity
  for (let i = 0; i < n; i++) {
    if (weight[i] <= 0.01) continue
    const c = tubeCoords(tube, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
    T[i] = c.t
    ANG[i] = c.ang < 0 ? c.ang + Math.PI * 2 : c.ang
    RAD[i] = c.rad
    U[i * 3] = c.ux
    U[i * 3 + 1] = c.uy
    U[i * 3 + 2] = c.uz
    if (c.t < tMin) tMin = c.t
    if (c.t > tMax) tMax = c.t
  }
  if (!(tMax > tMin)) return
  const rows = Math.ceil((tMax - tMin) / binT) + 1
  const grid = new Float64Array(rows * K).fill(NaN)
  const angBin = (a: number) => Math.round((a / (Math.PI * 2)) * K) % K
  for (let i = 0; i < n; i++) {
    if (weight[i] < seedW) continue
    if (opts.seed && opts.seed[i] < 0.5) continue
    const row = Math.round((T[i] - tMin) / binT)
    const g = row * K + angBin(ANG[i])
    if (!(grid[g] >= RAD[i])) grid[g] = RAD[i]
  }
  // 1-bin gaps in a row (sparse sampling) are filled from their neighbours so
  // the hull and envelope don't see false notches
  for (let r = 0; r < rows; r++) {
    const o = r * K
    for (let k = 0; k < K; k++) {
      if (Number.isFinite(grid[o + k])) continue
      const a = grid[o + ((k + K - 1) % K)]
      const b = grid[o + ((k + 1) % K)]
      if (Number.isFinite(a) && Number.isFinite(b)) grid[o + k] = Math.min(a, b)
    }
  }
  // 2. partial convex hull per slice
  if (opts.hull > 0) {
    const row = new Float64Array(K)
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < K; k++) row[k] = grid[r * K + k]
      const h = polarHull(row)
      for (let k = 0; k < K; k++) {
        const v = row[k]
        if (Number.isFinite(v) && Number.isFinite(h[k]))
          grid[r * K + k] = v + opts.hull * Math.max(0, h[k] - v)
      }
    }
  }
  // 3. slope-limited hanging envelope down each angular column
  const drop = opts.slope * binT
  const col = new Float64Array(rows)
  const rcol = new Float64Array(rows)
  for (let k = 0; k < K; k++) {
    for (let r = 0; r < rows; r++) col[r] = grid[r * K + k]
    const e = hangingEnvelope(col, drop)
    if (opts.rise) {
      // (the same envelope carried up the tube, from the far end)
      for (let r = 0; r < rows; r++) rcol[r] = col[rows - 1 - r]
      const u = hangingEnvelope(rcol, opts.rise * binT)
      for (let r = 0; r < rows; r++) {
        const v = u[rows - 1 - r]
        if (Number.isFinite(v) && !(e[r] >= v)) e[r] = v
      }
    }
    for (let r = 0; r < rows; r++) grid[r * K + k] = e[r]
  }
  // 3b. round the envelope where asked (a cap over the bust apex)
  if (opts.roundAt) {
    const f = opts.roundAt
    const rho = new Float64Array(rows * K)
    let any = false
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < K; k++) {
        const a = (k / K) * Math.PI * 2
        const v = f(tMin + r * binT, a > Math.PI ? a - Math.PI * 2 : a)
        rho[r * K + k] = v
        if (v > 0) any = true
      }
    if (any) roundGrid(grid, rows, K, binT, (r, k) => rho[r * K + k])
  }
  // 4. blur (angle, then axis) over finite cells
  const tmp = new Float64Array(rows * K)
  for (let pass = 0; pass < 2; pass++) {
    tmp.set(grid)
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < K; k++) {
        const c = tmp[r * K + k]
        if (!Number.isFinite(c)) continue
        let s = c * 2
        let w = 2
        for (const kk of [(k + K - 1) % K, (k + 1) % K]) {
          const v = tmp[r * K + kk]
          if (Number.isFinite(v)) {
            s += v
            w += 1
          }
        }
        for (const rr of [r - 1, r + 1]) {
          if (rr < 0 || rr >= rows) continue
          const v = tmp[rr * K + k]
          if (Number.isFinite(v)) {
            s += v
            w += 1
          }
        }
        grid[r * K + k] = s / w
      }
    }
  }
  // apply: bilinear lookup, push out radially (never in)
  for (let i = 0; i < n; i++) {
    const w = weight[i]
    if (w <= 0.01) continue
    const fr = Math.min(rows - 1, Math.max(0, (T[i] - tMin) / binT))
    const r0 = Math.floor(fr)
    const r1 = Math.min(rows - 1, r0 + 1)
    const ft = fr - r0
    const fa = (ANG[i] / (Math.PI * 2)) * K
    const k0 = Math.floor(fa) % K
    const k1 = (k0 + 1) % K
    const fk = fa - Math.floor(fa)
    let s = 0
    let sw = 0
    const add = (r: number, k: number, ww: number) => {
      const v = grid[r * K + k]
      if (ww > 0 && Number.isFinite(v)) {
        s += v * ww
        sw += ww
      }
    }
    add(r0, k0, (1 - ft) * (1 - fk))
    add(r0, k1, (1 - ft) * fk)
    add(r1, k0, ft * (1 - fk))
    add(r1, k1, ft * fk)
    if (sw <= 0) continue
    const env = s / sw + (opts.ease ?? 0) * (opts.easeMap ? opts.easeMap[i] : 1)
    const push = Math.min(opts.maxSlack, Math.max(0, env - RAD[i])) * w
    if (push <= 0) continue
    out[i * 3] += U[i * 3] * push
    out[i * 3 + 1] += U[i * 3 + 1] * push
    out[i * 3 + 2] += U[i * 3 + 2] * push
    if (slack) slack[i] += push
  }
}

/** Unit vector helper. */
export function unit(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** A reference direction ⟂ axis, as close as possible to `hint`. */
export function perpRef(axis: V3, hint: V3): V3 {
  const d = hint[0] * axis[0] + hint[1] * axis[1] + hint[2] * axis[2]
  return unit([hint[0] - d * axis[0], hint[1] - d * axis[1], hint[2] - d * axis[2]])
}

// ── Fold helpers ─────────────────────────────────────────────────────────────

/** Deterministic value noise in [0, 1) (3D, smooth). */
export function noise3(x: number, y: number, z: number) {
  const h = (i: number, j: number, k: number) => {
    let s = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)
    s = Math.imul(s ^ (s >>> 13), 1274126177)
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296
  }
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  let fx = x - xi
  let fy = y - yi
  let fz = z - zi
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  fz = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), fx), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy),
    l(
      l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx),
      l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx),
      fy
    ),
    fz
  )
}

/**
 * Cloth fold profile over a fold coordinate (period 1): broad rounded ridges
 * with sharp creases between them, in [−0.5, 0.5].
 */
export function foldRidge(x: number) {
  const c = 0.5 + 0.5 * Math.cos(x * Math.PI * 2)
  return 0.5 - (1 - c) * (1 - c)
}

/**
 * Radial envelope of a point cloud round a centre on a latitude/longitude
 * grid (lat 0 = straight up … phiMax, lon 0 = +z, toward +x): the largest
 * distance per direction bin, gaps filled from neighbours, then smoothed.
 * `at(dx, dy, dz)` returns the radius toward a unit direction. Hats are built
 * on it so they sit on the actual skull (+ hair) of any head shape.
 */
export function radialEnvelope(
  pts: ArrayLike<number>,
  center: V3,
  lat = 24,
  lon = 48,
  phiMax = Math.PI * 0.75
) {
  const g = new Float64Array(lat * lon).fill(NaN)
  const n = pts.length / 3
  for (let i = 0; i < n; i++) {
    const x = pts[i * 3] - center[0]
    const y = pts[i * 3 + 1] - center[1]
    const z = pts[i * 3 + 2] - center[2]
    const r = Math.hypot(x, y, z)
    if (r < 1e-6) continue
    const phi = Math.acos(Math.max(-1, Math.min(1, y / r)))
    if (phi > phiMax) continue
    const th = Math.atan2(x, z)
    const a = Math.min(lat - 1, Math.round((phi / phiMax) * (lat - 1)))
    const b = ((Math.round((th / (Math.PI * 2)) * lon) % lon) + lon) % lon
    const k = a * lon + b
    if (!(g[k] >= r)) g[k] = r
  }
  // fill gaps from neighbours (repeat until stable)
  for (let pass = 0; pass < lat + lon; pass++) {
    let missing = 0
    const t = Float64Array.from(g)
    for (let a = 0; a < lat; a++) {
      for (let b = 0; b < lon; b++) {
        if (Number.isFinite(t[a * lon + b])) continue
        let s = 0
        let c = 0
        for (const [da, db] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1]
        ]) {
          const aa = a + da
          if (aa < 0 || aa >= lat) continue
          const v = t[aa * lon + ((b + db + lon) % lon)]
          if (Number.isFinite(v)) {
            s += v
            c++
          }
        }
        if (c) g[a * lon + b] = s / c
        else missing++
      }
    }
    if (!missing) break
  }
  for (let k = 0; k < g.length; k++) if (!Number.isFinite(g[k])) g[k] = 0
  // smooth (max-preserving-ish: blend toward the local max a little)
  for (let pass = 0; pass < 2; pass++) {
    const t = Float64Array.from(g)
    for (let a = 0; a < lat; a++) {
      for (let b = 0; b < lon; b++) {
        let s = t[a * lon + b] * 2
        let c = 2
        let mx = t[a * lon + b]
        for (const [da, db] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1]
        ]) {
          const aa = a + da
          if (aa < 0 || aa >= lat) continue
          const v = t[aa * lon + ((b + db + lon) % lon)]
          s += v
          c++
          mx = Math.max(mx, v)
        }
        g[a * lon + b] = (s / c) * 0.5 + mx * 0.5
      }
    }
  }
  const at = (dx: number, dy: number, dz: number) => {
    const phi = Math.acos(Math.max(-1, Math.min(1, dy)))
    const fa = Math.min(lat - 1, (Math.min(phi, phiMax) / phiMax) * (lat - 1))
    let fb = (Math.atan2(dx, dz) / (Math.PI * 2)) * lon
    fb = ((fb % lon) + lon) % lon
    const a0 = Math.floor(fa)
    const a1 = Math.min(lat - 1, a0 + 1)
    const b0 = Math.floor(fb) % lon
    const b1 = (b0 + 1) % lon
    const ta = fa - a0
    const tb = fb - Math.floor(fb)
    return (
      (g[a0 * lon + b0] * (1 - tb) + g[a0 * lon + b1] * tb) * (1 - ta) +
      (g[a1 * lon + b0] * (1 - tb) + g[a1 * lon + b1] * tb) * ta
    )
  }
  return { at, grid: g, lat, lon, phiMax }
}
