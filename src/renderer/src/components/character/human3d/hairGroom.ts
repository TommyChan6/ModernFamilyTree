// Procedural grooming: grows hair strands from root samples on the scalp /
// brow / beard regions along per-style flow rules, against a collision
// "hull" (a spherical radius map around the head that also covers the neck,
// shoulders and face — hair can't sink into anything it would rest on), then
// curls, frizzes and clumps them and resamples each to a fixed point count.
// Pure math on Float32Arrays (decimetres, rig space); no THREE.
//
// Tests: tests/human3dMath.test.js, tests/human3dHair.test.js

export type V3 = [number, number, number]

export interface RootSample {
  p: V3
  n: V3
  /** Region-specific coordinates (brows: u along, v across). */
  u: number
  v: number
  /** Which beard zone / lid the root came from (style-specific tag). */
  tag: number
  /**
   * Card width multiplier a style asks for (set by the grower: fine,
   * see-through bang pieces); the hair system scales the card by it.
   */
  cardK?: number
  /** A fringe piece (bangs): drawn with soft edges, a long root fade and a pointed taper. */
  piece?: boolean
  /** A root inside a parted style (not on the hairline): its card barely feathers in. */
  firmRoot?: boolean
}

/** Spherical radius map: outer hull radius around `c` by direction. */
export interface Hull {
  c: V3
  nAz: number
  nEl: number
  r: Float32Array
}

export function buildHull(
  c: V3,
  points: Float32Array,
  maxDist: number,
  nAz = 96,
  nEl = 64,
  include?: (i: number) => boolean,
  /** Extra blur passes (smoother hull: hair rounds over a collar, no crease). */
  smoothPasses = 1
): Hull {
  const r = new Float32Array(nAz * nEl)
  for (let i = 0; i < points.length; i += 3) {
    if (include && !include(i / 3)) continue
    const dx = points[i] - c[0]
    const dy = points[i + 1] - c[1]
    const dz = points[i + 2] - c[2]
    const d = Math.hypot(dx, dy, dz)
    if (d > maxDist || d < 1e-6) continue
    const [a, e] = binOf(dx / d, dy / d, dz / d, nAz, nEl)
    const k = e * nAz + a
    if (d > r[k]) r[k] = d
  }
  // fill small holes (dilate) then blur once so the hull is smooth; large
  // empty regions (below the jaw) stay open — colliders handle the body
  for (let pass = 0; pass < 2; pass++) {
    const next = r.slice()
    for (let e = 0; e < nEl; e++) {
      for (let a = 0; a < nAz; a++) {
        const k = e * nAz + a
        if (r[k] > 0) continue
        let best = 0
        for (const [da, de] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ]) {
          const ee = e + de
          if (ee < 0 || ee >= nEl) continue
          best = Math.max(best, r[ee * nAz + ((a + da + nAz) % nAz)])
        }
        next[k] = best
      }
    }
    r.set(next)
  }
  let blurred = r
  for (let pass = 0; pass < smoothPasses; pass++) {
    const src = blurred
    blurred = src.slice()
    for (let e = 0; e < nEl; e++) {
      for (let a = 0; a < nAz; a++) {
        let s = 0
        let w = 0
        for (let de = -1; de <= 1; de++) {
          const ee = e + de
          if (ee < 0 || ee >= nEl) continue
          for (let da = -1; da <= 1; da++) {
            const v = src[ee * nAz + ((a + da + nAz) % nAz)]
            if (v > 0) {
              s += Math.max(v, src[e * nAz + a])
              w++
            }
          }
        }
        if (w) blurred[e * nAz + a] = s / w
      }
    }
  }
  return { c, nAz, nEl, r: blurred }
}

function binOf(x: number, y: number, z: number, nAz: number, nEl: number): [number, number] {
  const az = Math.atan2(x, z) // −π..π, 0 = front
  const el = Math.asin(Math.max(-1, Math.min(1, y))) // −π/2..π/2
  const a = Math.min(nAz - 1, Math.floor(((az + Math.PI) / (2 * Math.PI)) * nAz))
  const e = Math.min(nEl - 1, Math.floor(((el + Math.PI / 2) / Math.PI) * nEl))
  return [a, e]
}

/** Bilinear hull radius in a direction (unit vector components). */
export function hullRadius(h: Hull, x: number, y: number, z: number): number {
  const az = Math.atan2(x, z)
  const el = Math.asin(Math.max(-1, Math.min(1, y)))
  const fa = ((az + Math.PI) / (2 * Math.PI)) * h.nAz - 0.5
  const fe = ((el + Math.PI / 2) / Math.PI) * h.nEl - 0.5
  const a0 = Math.floor(fa)
  const e0 = Math.max(0, Math.min(h.nEl - 2, Math.floor(fe)))
  const ta = fa - a0
  const te = Math.max(0, Math.min(1, fe - e0))
  // (inline index math, no per-call closure: this runs for every strand
  // point against every hull on each regrow)
  const n = h.nAz
  const c0 = ((a0 % n) + n) % n
  const c1 = (((a0 + 1) % n) + n) % n
  const row0 = e0 * n
  const row1 = (e0 + 1) * n
  // Interpolate over the non-empty bins only: blending a real radius with an
  // empty bin (no surface in that direction) would shrink the hull at its
  // edges and let hair sink into the jaw.
  const r00 = h.r[row0 + c0]
  const r10 = h.r[row0 + c1]
  const r01 = h.r[row1 + c0]
  const r11 = h.r[row1 + c1]
  const w00 = r00 > 0 ? (1 - ta) * (1 - te) : 0
  const w10 = r10 > 0 ? ta * (1 - te) : 0
  const w01 = r01 > 0 ? (1 - ta) * te : 0
  const w11 = r11 > 0 ? ta * te : 0
  const ws = w00 + w10 + w01 + w11
  if (ws < 1e-6) return 0
  return (r00 * w00 + r10 * w10 + r01 * w01 + r11 * w11) / ws
}

/** Body proxies: ellipsoids (axis-aligned) and flat-ended cylinders ('capsule'). */
export type Collider =
  { kind: 'ellipsoid'; c: V3; r: V3 } | { kind: 'capsule'; a: V3; b: V3; r: number }

/** Everything hair can't pass through: the head hull + body proxies. */
export interface Collision {
  hull: Hull
  /** Optional second radial hull (the torso). */
  torso?: Hull | null
  /** Extra clearance over the torso hull (dm) — hair rests ON clothing. */
  torsoPad?: number
  parts: Collider[]
}

function pushCollider(k: Collider, p: number[] | Float32Array, o: number, margin: number): boolean {
  if (k.kind === 'ellipsoid') {
    const ex = (p[o] - k.c[0]) / (k.r[0] + margin)
    const ey = (p[o + 1] - k.c[1]) / (k.r[1] + margin)
    const ez = (p[o + 2] - k.c[2]) / (k.r[2] + margin)
    const d = Math.hypot(ex, ey, ez)
    if (d >= 1 || d < 1e-6) return false
    p[o] = k.c[0] + (ex / d) * (k.r[0] + margin)
    p[o + 1] = k.c[1] + (ey / d) * (k.r[1] + margin)
    p[o + 2] = k.c[2] + (ez / d) * (k.r[2] + margin)
    return true
  }
  // (scalars, not arrays: this runs per strand point per collider)
  const abx = k.b[0] - k.a[0]
  const aby = k.b[1] - k.a[1]
  const abz = k.b[2] - k.a[2]
  const apx = p[o] - k.a[0]
  const apy = p[o + 1] - k.a[1]
  const apz = p[o + 2] - k.a[2]
  const t = (apx * abx + apy * aby + apz * abz) / (abx ** 2 + aby ** 2 + abz ** 2 || 1)
  // a flat-ended cylinder, not a capsule: the neck's rounded top cap would
  // reach up into the jaw and fling every face hair near it outward
  if (t < 0 || t > 1) return false
  const qx = k.a[0] + abx * t
  const qy = k.a[1] + aby * t
  const qz = k.a[2] + abz * t
  const dx = p[o] - qx
  const dy = p[o + 1] - qy
  const dz = p[o + 2] - qz
  const d = Math.hypot(dx, dy, dz)
  const R = k.r + margin
  if (d >= R || d < 1e-6) return false
  p[o] = qx + (dx / d) * R
  p[o + 1] = qy + (dy / d) * R
  p[o + 2] = qz + (dz / d) * R
  return true
}

/** Push a point out of the head hull and every body proxy (+margin). */
export function collide(
  col: Collision | Hull,
  p: number[] | Float32Array,
  o: number,
  margin: number
): boolean {
  if ('hull' in col) {
    let moved = collideHull(col.hull, p, o, margin)
    if (col.torso) moved = collideHull(col.torso, p, o, margin + (col.torsoPad || 0)) || moved
    for (const k of col.parts) moved = pushCollider(k, p, o, margin) || moved
    return moved
  }
  return collideHull(col, p, o, margin)
}

const hullMaxCache = new WeakMap<Float32Array, number>()

/** Largest radius in a hull (cached per radius map). */
function hullMax(h: Hull): number {
  let m = hullMaxCache.get(h.r)
  if (m === undefined) {
    m = 0
    for (let i = 0; i < h.r.length; i++) if (h.r[i] > m) m = h.r[i]
    hullMaxCache.set(h.r, m)
  }
  return m
}

function collideHull(h: Hull, p: number[] | Float32Array, o: number, margin: number): boolean {
  const dx = p[o] - h.c[0]
  const dy = p[o + 1] - h.c[1]
  const dz = p[o + 2] - h.c[2]
  const d = Math.hypot(dx, dy, dz)
  if (d < 1e-6) return false
  // beyond the hull's largest radius no direction can push it: skip the
  // trigonometry (the result is the same — most strand points are out there)
  if (d >= hullMax(h) + margin) return false
  const r = hullRadius(h, dx / d, dy / d, dz / d)
  if (r <= 0 || d >= r + margin) return false
  const k = (r + margin) / d
  p[o] = h.c[0] + dx * k
  p[o + 1] = h.c[1] + dy * k
  p[o + 2] = h.c[2] + dz * k
  return true
}

/** A small deterministic PRNG (xorshift32). */
export function rng(seed: number) {
  let s = seed >>> 0 || 0x9e3779b9
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
/** Remove the normal component (stay on the surface). */
const tangential = (v: V3, n: V3, keep = 0): V3 => add(v, n, -dot(v, n) * (1 - keep))

// ── Strand growth ────────────────────────────────────────────────────────────
export interface GrowSpec {
  root: V3
  normal: V3
  length: number
  segments: number
  /** Initial direction. */
  dir: V3
  /** 0..1: how much the previous direction persists each step. */
  stiffness: number
  gravity: number
  /** Optional steering (target direction at arc fraction s and position p). */
  steer?: (p: V3, s: number) => V3 | null
  /** Collision margin above the hull (layering / volume). */
  margin: number
  /** Cut: stop growing below this y (rig space), or null. */
  cutY?: number | null
  /**
   * Keep at least this far (dm) above the root's tangent plane — a LOCAL skin
   * constraint for short facial hair, where the radial head hull (blurred,
   * inflated around the nose, lips and ears) would push hairs off the skin.
   */
  plane?: number
  /**
   * Keep the strand combed down onto the head: wherever it rises more than
   * this far (dm) above the head hull, pull it back toward the scalp (by
   * `hugK`, 0..1) and bend its heading along the surface. Short cuts and
   * the top of long styles lie ON the head instead of flying off it.
   */
  hug?: number
  hugK?: number
  /**
   * Hug only around and above this height (rig y): the pull fades out over
   * ±`hugFade` dm below/above it, so long hair leaves the head smoothly and
   * falls free (a hard cut-off shows as a horizontal band across the hair).
   */
  hugAbove?: number
  hugFade?: number
  /**
   * Lie on the torso: below `torsoHugBelow` (rig y, faded in over 0.4 dm),
   * wherever the strand stands more than `torsoHug` (dm) off the torso hull,
   * pull it back by `torsoHugK`. Real long hair rests on the back and chest
   * because the layers weigh on each other; strand by strand, gravity alone
   * hangs the crown's hair straight down off the occiput, a slab standing
   * centimetres behind the shoulder blades.
   */
  torsoHug?: number
  torsoHugK?: number
  torsoHugBelow?: number
  /**
   * A position constraint after each step (the style's drape — e.g. long hair
   * falling in front of / behind the shoulders instead of over their tips);
   * collisions are re-applied after it, so it can never sink a strand.
   */
  constrain?: (p: V3, s: number) => void
}

/** Grow one strand; returns flat points (segments + 1 entries, or fewer if cut). */
export function grow(spec: GrowSpec, hull: Collision | Hull | null): number[] {
  const seg = spec.length / spec.segments
  const p: V3 = add(spec.root, spec.normal, 0.003)
  const pts: number[] = [...p]
  let dir = norm(spec.dir)
  for (let i = 1; i <= spec.segments; i++) {
    const s = i / spec.segments
    // steering blends by stiffness; gravity bends per unit length (so long
    // strands fall and slide over the head, short ones keep their set)
    const st = spec.steer?.(p, s)
    if (st) {
      const k = spec.stiffness
      dir = norm(add([dir[0] * k, dir[1] * k, dir[2] * k], norm(st), 1 - k))
    }
    dir = norm(add(dir, [0, -1, 0], spec.gravity * seg * 7))
    const next: V3 = add(p, dir, seg)
    const bx = next[0]
    const by = next[1]
    const bz = next[2]
    // keep the first stretch a little off the hull so roots don't sink
    if (hull) collide(hull, next, 0, spec.margin * Math.min(1, 0.4 + s * 3))
    if (spec.plane != null)
      liftAbove(next, 0, spec.root, spec.normal, spec.plane * Math.min(1, 0.4 + s * 2))
    if (spec.hug != null && hull) {
      let k = spec.hugK ?? 0.6
      if (spec.hugAbove != null) {
        const fade = spec.hugFade ?? 0.35
        const t = Math.min(1, Math.max(0, (next[1] - spec.hugAbove + fade) / (2 * fade)))
        k *= t * t * (3 - 2 * t)
      }
      if (k > 0) dir = hugHull('hull' in hull ? hull.hull : hull, next, dir, spec.hug, k)
    }
    if (spec.torsoHug != null && hull && 'hull' in hull && hull.torso) {
      const t = Math.min(1, Math.max(0, ((spec.torsoHugBelow ?? Infinity) - next[1]) / 0.4))
      const k = (spec.torsoHugK ?? 0.3) * t * t * (3 - 2 * t)
      if (k > 0) dir = hugHull(hull.torso, next, dir, spec.torsoHug + (hull.torsoPad || 0), k)
    }
    if (spec.constrain) {
      spec.constrain(next, s)
      if (hull) collide(hull, next, 0, spec.margin * Math.min(1, 0.4 + s * 3))
    }
    // A collision SLIDES the strand along the surface: drop the part of the
    // heading that pointed into it, but never keep the push as momentum (or
    // hair flares out wherever the head ends)
    const px = next[0] - bx
    const py = next[1] - by
    const pz = next[2] - bz
    const pl = Math.hypot(px, py, pz)
    if (pl > 1e-9) {
      const n: V3 = [px / pl, py / pl, pz / pl]
      const d = dot(dir, n)
      if (d < 0) dir = norm(add(dir, n, -d))
    }
    p[0] = next[0]
    p[1] = next[1]
    p[2] = next[2]
    if (spec.cutY != null && p[1] < spec.cutY) {
      // land the tip exactly on the cut line
      const prevY = pts[pts.length - 2]
      const f = (prevY - spec.cutY) / Math.max(1e-6, prevY - p[1])
      const n = pts.length
      pts.push(
        pts[n - 3] + (p[0] - pts[n - 3]) * f,
        spec.cutY,
        pts[n - 1] + (p[2] - pts[n - 1]) * f
      )
      break
    }
    pts.push(p[0], p[1], p[2])
  }
  return pts
}

/**
 * Pull point `q` (in place) back toward the hull wherever it is more than
 * `hug` above it, by `k` of the excess; returns the heading with its outward
 * (radial) part reduced by `k`.
 */
export function hugHull(h: Hull, q: V3, dir: V3, hug: number, k: number): V3 {
  const dx = q[0] - h.c[0]
  const dy = q[1] - h.c[1]
  const dz = q[2] - h.c[2]
  const d = Math.hypot(dx, dy, dz)
  if (d < 1e-6) return dir
  const rad: V3 = [dx / d, dy / d, dz / d]
  const r = hullRadius(h, rad[0], rad[1], rad[2])
  const over = d - r - hug
  if (r <= 0 || over <= 0) return dir
  const kk = Math.min(1, Math.max(0, k))
  q[0] -= rad[0] * over * kk
  q[1] -= rad[1] * over * kk
  q[2] -= rad[2] * over * kk
  const out = dot(dir, rad)
  return out > 0 ? norm(add(dir, rad, -out * kk)) : dir
}

/**
 * Push a point (at p[o]) up to `h` above the plane through `root` with unit
 * normal `n`. Returns whether it moved.
 */
export function liftAbove(
  p: number[] | Float32Array,
  o: number,
  root: V3,
  n: V3,
  h: number
): boolean {
  const d = (p[o] - root[0]) * n[0] + (p[o + 1] - root[1]) * n[1] + (p[o + 2] - root[2]) * n[2]
  if (d >= h) return false
  p[o] += n[0] * (h - d)
  p[o + 1] += n[1] * (h - d)
  p[o + 2] += n[2] * (h - d)
  return true
}

/** Resample a polyline to `n` points evenly spaced by arc length. */
export function resample(
  pts: ArrayLike<number>,
  n: number,
  out: Float32Array = new Float32Array(n * 3),
  o = 0
): Float32Array {
  const m = pts.length / 3
  if (m < 2) {
    for (let i = 0; i < n; i++) {
      out[o + i * 3] = pts[0]
      out[o + i * 3 + 1] = pts[1]
      out[o + i * 3 + 2] = pts[2]
    }
    return out
  }
  const acc = [0]
  for (let i = 1; i < m; i++) {
    acc.push(
      acc[i - 1] +
        Math.hypot(
          pts[i * 3] - pts[i * 3 - 3],
          pts[i * 3 + 1] - pts[i * 3 - 2],
          pts[i * 3 + 2] - pts[i * 3 - 1]
        )
    )
  }
  const total = acc[m - 1] || 1e-6
  let j = 0
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * total
    while (j < m - 2 && acc[j + 1] < s) j++
    const f = Math.min(1, Math.max(0, (s - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j])))
    for (let c = 0; c < 3; c++)
      out[o + i * 3 + c] = pts[j * 3 + c] + (pts[j * 3 + 3 + c] - pts[j * 3 + c]) * f
  }
  return out
}

/**
 * Clump strands into locks: every strand (`points` each, packed in `pts`) is
 * pulled toward its group's mean path, more toward the tip (`from` = where
 * the pull starts, as a fraction of the strand) — roots never move. Groups of
 * one are left alone. `strength(group)` is 0..1.
 */
export function clumpStrands(
  pts: Float32Array,
  points: number,
  groups: ArrayLike<number>,
  strength: (group: number) => number,
  from = 0.15
) {
  const n = groups.length
  const sums = new Map<number, { n: number; s: Float64Array }>()
  for (let i = 0; i < n; i++) {
    let e = sums.get(groups[i])
    if (!e) sums.set(groups[i], (e = { n: 0, s: new Float64Array(points * 3) }))
    e.n++
    const o = i * points * 3
    for (let k = 0; k < points * 3; k++) e.s[k] += pts[o + k]
  }
  for (let i = 0; i < n; i++) {
    const e = sums.get(groups[i]) as { n: number; s: Float64Array }
    if (e.n < 2) continue
    const st = Math.min(1, Math.max(0, strength(groups[i])))
    const o = i * points * 3
    for (let k = 1; k < points; k++) {
      const t = k / (points - 1)
      const r = Math.min(1, Math.max(0, (t - from) / (1 - from)))
      const w = st * r * r * (3 - 2 * r)
      for (let c = 0; c < 3; c++) {
        const a = o + k * 3 + c
        pts[a] += (e.s[k * 3 + c] / e.n - pts[a]) * w
      }
    }
  }
}

/**
 * How far out in the hair VOLUME each point sits: 0 against the scalp (or the
 * innermost layer along its ray from `c`) … 1 on the outermost layer. Rays are
 * binned by direction; per bin the innermost and outermost radii of all hair
 * points (blurred, then sampled bilinearly — never in steps) normalise every
 * point's radius, so the visible surface of any hairstyle reads lit and only
 * the layers under it go dark, whatever the hair's thickness there. Where the
 * hair is a single thin layer (< `thin` dm), everything counts as outside.
 */
export function volumeDepth(
  pts: Float32Array,
  c: V3,
  out: Float32Array,
  nAz = 72,
  nEl = 48,
  thin = 0.02
) {
  const n = pts.length / 3
  const lo = new Float32Array(nAz * nEl).fill(Infinity)
  const hi = new Float32Array(nAz * nEl).fill(-Infinity)
  const rr = new Float32Array(n)
  const fa = new Float32Array(n)
  const fe = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const dx = pts[i * 3] - c[0]
    const dy = pts[i * 3 + 1] - c[1]
    const dz = pts[i * 3 + 2] - c[2]
    const r = Math.hypot(dx, dy, dz) || 1e-6
    rr[i] = r
    fa[i] = ((Math.atan2(dx, dz) + Math.PI) / (2 * Math.PI)) * nAz - 0.5
    fe[i] = ((Math.asin(Math.max(-1, Math.min(1, dy / r))) + Math.PI / 2) / Math.PI) * nEl - 0.5
    const a = ((Math.round(fa[i]) % nAz) + nAz) % nAz
    const e = Math.max(0, Math.min(nEl - 1, Math.round(fe[i])))
    const k = e * nAz + a
    if (r < lo[k]) lo[k] = r
    if (r > hi[k]) hi[k] = r
  }
  // spread into empty neighbours, then a 3×3 blur (min/max stay ordered)
  for (let pass = 0; pass < 3; pass++) {
    const l2 = lo.slice()
    const h2 = hi.slice()
    for (let e = 0; e < nEl; e++) {
      for (let a = 0; a < nAz; a++) {
        let sl = 0
        let sh = 0
        let w = 0
        for (let de = -1; de <= 1; de++) {
          const ee = e + de
          if (ee < 0 || ee >= nEl) continue
          for (let da = -1; da <= 1; da++) {
            const k = ee * nAz + ((a + da + nAz) % nAz)
            if (!isFinite(lo[k])) continue
            sl += lo[k]
            sh += hi[k]
            w++
          }
        }
        if (w) {
          l2[e * nAz + a] = sl / w
          h2[e * nAz + a] = sh / w
        }
      }
    }
    lo.set(l2)
    hi.set(h2)
  }
  // (PERF: runs per hair point on each settle — the four bilinear taps are
  // unrolled with no per-point arrays/closures; same sums in the same order)
  for (let i = 0; i < n; i++) {
    const a0 = Math.floor(fa[i])
    const e0 = Math.floor(fe[i])
    const ta = fa[i] - a0
    const te = fe[i] - e0
    let l = 0
    let h = 0
    let w = 0
    const ra = ((a0 % nAz) + nAz) % nAz
    const rb = (((a0 + 1) % nAz) + nAz) % nAz
    const ea = Math.max(0, Math.min(nEl - 1, e0)) * nAz
    const eb = Math.max(0, Math.min(nEl - 1, e0 + 1)) * nAz
    for (let tap = 0; tap < 4; tap++) {
      const k = (tap & 2 ? eb : ea) + (tap & 1 ? rb : ra)
      const ww =
        tap === 0
          ? (1 - ta) * (1 - te)
          : tap === 1
            ? ta * (1 - te)
            : tap === 2
              ? (1 - ta) * te
              : ta * te
      const lv = lo[k]
      if (!isFinite(lv)) continue
      l += lv * ww
      h += hi[k] * ww
      w += ww
    }
    if (!w) {
      out[i] = 1
      continue
    }
    l /= w
    h /= w
    const span = h - l
    out[i] = span < thin ? 1 : Math.min(1, Math.max(0, (rr[i] - l) / span))
  }
}

/**
 * Relax kinks out of a resampled strand in place (Laplacian smoothing, root
 * and tip pinned). A strand bent sharply where it leaves the skull or rounds
 * a collar shows its kink as a hard horizontal line in the shading.
 */
export function smoothStrand(pts: Float32Array, o: number, n: number, iters = 2, k = 0.5) {
  const tmp = new Float32Array(n * 3)
  for (let it = 0; it < iters; it++) {
    tmp.set(pts.subarray(o, o + n * 3))
    for (let i = 1; i < n - 1; i++) {
      for (let c = 0; c < 3; c++) {
        const a = i * 3 + c
        pts[o + a] = tmp[a] * (1 - k) + (tmp[a - 3] + tmp[a + 3]) * 0.5 * k
      }
    }
  }
}

/** A small integer hash of a cell (x, y, z integer coordinates). */
export function cellKey(x: number, y: number, z: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177 + salt * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Curl / wave / frizz a resampled strand in place. `phase` and `axisSeed`
 * should be shared within a clump so neighbouring strands curl together.
 */
export function curlStrand(
  out: Float32Array,
  o: number,
  n: number,
  opts: {
    curl: number
    wave: number
    frizz: number
    period: number
    phase: number
    jitter: () => number
    from?: number
  }
) {
  if (opts.curl <= 0 && opts.wave <= 0 && opts.frizz <= 0) return
  const from = opts.from ?? 0.12
  // arc length per point
  let len = 0
  for (let i = 1; i < n; i++) {
    const a = o + i * 3
    len += Math.hypot(out[a] - out[a - 3], out[a + 1] - out[a - 2], out[a + 2] - out[a - 1])
  }
  // (PERF: runs per point of every scalp strand on each settle — scalar
  // maths over a reused scratch copy, no per-point arrays; same arithmetic
  // as the vector helpers, so the result is bit-identical)
  if (curlBase.length < n * 3) curlBase = new Float32Array(n * 3)
  const base = curlBase
  for (let k = 0; k < n * 3; k++) base[k] = out[o + k]
  let sx = 1
  let sy = 0
  let sz = 0
  for (let i = 1; i < n; i++) {
    const a = o + i * 3
    const t = i / (n - 1)
    // tan = norm(segment)
    let tx = base[i * 3] - base[i * 3 - 3]
    let ty = base[i * 3 + 1] - base[i * 3 - 2]
    let tz = base[i * 3 + 2] - base[i * 3 - 1]
    let l = Math.hypot(tx, ty, tz) || 1
    tx /= l
    ty /= l
    tz /= l
    // parallel-transported frame (keeps the helix from twisting): b = tan × side
    let bx = ty * sz - tz * sy
    let by = tz * sx - tx * sz
    let bz = tx * sy - ty * sx
    if (Math.hypot(bx, by, bz) < 1e-4) {
      // tan × (0, 1, 0)
      bx = ty * 0 - tz * 1
      by = tz * 0 - tx * 0
      bz = tx * 1 - ty * 0
    }
    l = Math.hypot(bx, by, bz) || 1
    bx /= l
    by /= l
    bz /= l
    // side = norm(b × tan)
    sx = by * tz - bz * ty
    sy = bz * tx - bx * tz
    sz = bx * ty - by * tx
    l = Math.hypot(sx, sy, sz) || 1
    sx /= l
    sy /= l
    sz /= l
    const ramp = Math.min(1, Math.max(0, (t - from) / 0.2))
    const s = (t * len) / opts.period + opts.phase
    const ang = s * Math.PI * 2
    const cr = opts.curl * ramp
    const wv = opts.wave * ramp
    const fz = opts.frizz * ramp * t
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    const sh = Math.sin(ang * 0.5)
    out[a] = base[i * 3] + (ca * sx + sa * bx) * cr + sh * sx * wv + (opts.jitter() - 0.5) * fz
    out[a + 1] =
      base[i * 3 + 1] + (ca * sy + sa * by) * cr + sh * sy * wv + (opts.jitter() - 0.5) * fz
    out[a + 2] =
      base[i * 3 + 2] + (ca * sz + sa * bz) * cr + sh * sz * wv + (opts.jitter() - 0.5) * fz
  }
}
/** curlStrand's scratch copy of the strand (grown on demand, never shrunk). */
let curlBase = new Float32Array(96)

export { norm, add, dot, cross, tangential }
