// Hair bones, part 1: spring-bone CHAINS for the scalp hair that hangs free,
// and every strand point's binding to them (hairDynamics.ts swings the
// chains; hairMaterial.ts's hairBones() moves the points).
//
// Only hair that leaves the head gets bones: a strand is rigid (bind 0) up to
// its LAST point within `onHead` of the head hull — what lies on the scalp
// rides the skull — and its bind weight then ramps to 1 over a few cm of arc
// and never drops again. Short cuts, buns and slicked hair never leave the
// head far enough to shape a chain, so they get none (decided by how far the
// hair reaches off the head, not by style id: new styles just work).
//
// Chains: strands whose free part reaches at least `minReach` and HANGS (the
// tip well below the leave point: standing hair holds itself up) cluster by
// their free PATH (leave point + samples down the whole hair, RMS distance) —
// farthest-point seeds until every strand (of an even sample) is within
// `radius` of one, then a few Lloyd passes — and each cluster's mean path,
// resampled to 4–12 joints (≈ one per `spacing`), is a chain. A ponytail's
// tail is one bundle (a few chains), long hair a sheet around the back (a
// dozen or two), a braid one rope.
//
// FACE LOCKS (kind 1): fringes, bangs and other locks lying over the forehead
// never leave the hull, so they'd stay rigid. A strand left unbound whose tip
// hangs IN FRONT of the face (within `maxAngle` of straight ahead, at least
// halfway down from the head centre to the eyes, above the chin — geometry,
// not the fringe setting or a style id) hinges at the point `hang` above its tip (≈ the hairline) and gets
// short, light chains of its own (3–5 joints). The temples and sideburns,
// further round, never qualify. hairDynamics swings them with a quick,
// springy feel of their own (FACE_FEEL).
//
// LOOPS (kind 2): a strand that leaves the head, droops and comes back to it
// (垂鬟's hanging loops, tied up at both ends) is free in the MIDDLE only: its
// chain hangs from where it leaves, and its bind weight ramps in there and
// out again before it is back on the head. A stiffer, shorter sway (LOOP_FEEL).
//
// Binding (per point, one RGBA texel in the point-texture layout): the
// strand's two nearest chains of its class (inverse-square path distance,
// constant along the strand so it never kinks between chains; only
// NEIGHBOURING chains blend) × the point's position along each chain by ARC
// LENGTH from the strand's own leave point (a short strand maps onto a
// chain's first segments only, so its tip barely moves), encoded as
// segment-midpoint coordinates: floor = global segment, fract = blend toward
// the next one.
//
// Pure: Float32Arrays, decimetres, rest rig space; no THREE. Deterministic.
// Tests: tests/human3dHairBones.test.js

import { hullRadius, type Hull, type V3 } from './hairGroom'

export interface HairRigInput {
  /** Strand points (rest rig space), `points` per strand. */
  pts: Float32Array
  count: number
  points: number
  /** Per-strand width (dm): strands under `minWidth` (single baby hairs) stay unbound. */
  width?: Float32Array | null
  minWidth?: number
  /** The head's collision hull (rest): hair within `onHead` of it lies on the head. */
  head: Hull
  /**
   * The face (HairSystem's HeadFrame, rest): head centre, eye and chin
   * heights. Without it no face locks are rigged.
   */
  face?: { c: V3; eyeY: number; chinY: number } | null
}

/** Face locks (fringes, bangs): what qualifies and how their chains are cut. */
export interface FaceLockOptions {
  /** The tip within this angle (rad) of straight ahead, seen from above the head centre. */
  maxAngle: number
  /** ...hanging at least this far (dm) below the root. */
  minDrop: number
  /** The hinge: the last point this far (dm) above the tip (≈ the hairline); at most 70 % of the drop. */
  hang: number
  /** Arc (dm) over which the bind weight ramps in below the hinge. */
  ramp: number
  minMembers: number
  radius: number
  maxChains: number
  spacing: number
  minJoints: number
  maxJoints: number
}

export interface HairRigOptions {
  /** Distance off the head hull (dm) under which hair lies on the head (rigid). */
  onHead: number
  /** Arc (dm) over which the bind weight ramps to 1 once a strand leaves the head. */
  ramp: number
  /** Free reach (dm, straight-line from the leave point) for a strand to shape a chain. */
  minReach: number
  /** ...and whose tip hangs at least this × that reach below its leave point. */
  minDrop: number
  /** Fewer shaping strands than this: no chains at all. */
  minMembers: number
  /** Cluster radius: RMS free-path distance (dm) every shaping strand keeps to a chain. */
  radius: number
  maxChains: number
  /** Joint spacing along a chain (dm). */
  spacing: number
  minJoints: number
  maxJoints: number
  /** Face locks (null: none). */
  face: Partial<FaceLockOptions> | null
}

export const FACE_DEFAULTS: FaceLockOptions = {
  maxAngle: 0.9,
  minDrop: 0.25,
  hang: 0.6,
  ramp: 0.16,
  minMembers: 3,
  radius: 0.2,
  maxChains: 10,
  spacing: 0.17,
  minJoints: 3,
  maxJoints: 5
}

export const RIG_DEFAULTS: HairRigOptions = {
  onHead: 0.2,
  ramp: 0.35,
  minReach: 0.8,
  minDrop: 0.4,
  minMembers: 6,
  radius: 0.34,
  maxChains: 32,
  spacing: 0.42,
  minJoints: 4,
  maxJoints: 12,
  face: {}
}

export interface HairRig {
  chains: number
  joints: number
  segments: number
  /** Per chain: 0 = hanging hair, 1 = a face lock (fringe), 2 = a loop (tied back up at its end). */
  kind: Uint8Array
  /** How many of the chains are face locks. */
  faceChains: number
  /** Per chain: first joint, joint count, first (global) segment. */
  start: Int32Array
  len: Int32Array
  seg0: Int32Array
  /** Rest joint positions (xyz per joint). */
  rest: Float32Array
  /**
   * Per strand point (s·points + k), 4 floats: chain coordinate A, chain
   * coordinate B (global segment + blend toward the next), weight of A, bind
   * weight (0 = rides the body skinning as before).
   */
  bind: Float32Array
  /** Per chain: its member strands (members[memberStart[c] .. memberStart[c + 1]]). */
  memberStart: Int32Array
  members: Int32Array
  /** Strands with any bound point. */
  bound: number
}

/**
 * Free-path samples (dm of arc from the leave point) the clustering compares —
 * down the WHOLE length: locks that leave the head together but part at the
 * shoulder (one in front, one behind) must not share a chain, or a fling
 * swings the front lock by the back chain's lever (ribbons out at the sides).
 */
const FEAT = [0, 0.12, 0.3, 0.55, 0.85, 1.25, 1.8, 2.5, 3.3, 4.2]
/** ...and for face locks (a few cm below the hinge). */
const FEAT_FACE = [0, 0.08, 0.17, 0.28, 0.4, 0.55]
/** ...and for loops (down and back up). */
const FEAT_LOOP = [0, 0.15, 0.4, 0.7, 1.0, 1.4, 1.8, 2.3]
/** Members per chain averaged into its path and kept for a live reshape's follow. */
const MAX_MEMBERS = 32
/** Shaping strands the clustering looks at (evenly spread; PERF). */
const MAX_SAMPLE = 640

/**
 * Strand s's arc lengths (into `arc`) and its last point lying on the head
 * (within `onHead` of the hull; the root always counts), scanning back from
 * the tip. (A function of its own: it tiers up by call count — PERF.)
 */
function scanStrand(
  pts: Float32Array,
  s: number,
  P: number,
  arc: Float32Array,
  head: Hull,
  far: number,
  onHead: number
) {
  const b = s * P
  const o0 = b * 3
  let a = 0
  arc[b] = 0
  for (let k = 1; k < P; k++) {
    const q = o0 + k * 3
    a += len3(pts[q] - pts[q - 3], pts[q + 1] - pts[q - 2], pts[q + 2] - pts[q - 1])
    arc[b + k] = a
  }
  const [hx, hy, hz] = head.c
  for (let k = P - 1; k > 0; k--) {
    const q = o0 + k * 3
    const dx = pts[q] - hx
    const dy = pts[q + 1] - hy
    const dz = pts[q + 2] - hz
    const d = len3(dx, dy, dz)
    if (d >= far) continue
    if (d < 1e-6) return k
    const r = hullRadius(head, dx / d, dy / d, dz / d)
    if (r > 0 && d - r <= onHead) return k
  }
  return 0
}

/** How far strand s's free part reaches from its leave point (straight line). */
function reachFrom(pts: Float32Array, s: number, P: number, kp: number) {
  const o0 = s * P * 3
  const p0 = o0 + kp * 3
  let r = 0
  for (let k = kp + 1; k < P; k++) {
    const q = o0 + k * 3
    r = Math.max(r, len3(pts[q] - pts[p0], pts[q + 1] - pts[p0 + 1], pts[q + 2] - pts[p0 + 2]))
  }
  return r
}

/** Point at `a` dm of arc past strand s's point kp (extrapolated past its tip). */
function samplePath(
  pts: Float32Array,
  arc: Float32Array,
  P: number,
  s: number,
  kp: number,
  a: number,
  out: Float32Array,
  oo: number
) {
  const b = s * P
  const target = arc[b + kp] + a
  let k = kp
  while (k < P - 2 && arc[b + k + 1] < target) k++
  const q = (b + k) * 3
  const seg = arc[b + k + 1] - arc[b + k]
  // beyond the tip: carry on along the last segment
  const t = seg > 1e-9 ? (target - arc[b + k]) / seg : 0
  out[oo] = pts[q] + (pts[q + 3] - pts[q]) * t
  out[oo + 1] = pts[q + 1] + (pts[q + 4] - pts[q + 1]) * t
  out[oo + 2] = pts[q + 2] + (pts[q + 5] - pts[q + 2]) * t
}

/**
 * Strand s's binding: past its leave point (kp) every point sits on chains A
 * and B by arc length (segment-midpoint coordinates), its weight ramping in;
 * the points on the head stay rigid (still naming chain A). A loop (`out`:
 * the arc from the leave point where it is back on the head) ramps out again.
 */
function bindStrand(
  bind: Float32Array,
  arc: Float32Array,
  P: number,
  s: number,
  kp: number,
  wA: number,
  fade: number,
  ramp: number,
  segA: number,
  lenA: number,
  stepA: number,
  segB: number,
  lenB: number,
  stepB: number,
  out = Infinity
) {
  const a0 = arc[s * P + kp]
  for (let k = 0; k < P; k++) {
    const q = (s * P + k) * 4
    if (k <= kp) {
      bind[q] = bind[q + 1] = segA
      bind[q + 2] = 1
      continue
    }
    const a = arc[s * P + k] - a0
    bind[q] = segA + Math.min(lenA - 2, Math.max(0, a / stepA - 0.5))
    bind[q + 1] = segB + Math.min(lenB - 2, Math.max(0, a / stepB - 0.5))
    bind[q + 2] = wA
    bind[q + 3] = smooth(0, ramp, a) * smooth(0, ramp, out - a) * fade
  }
}

/**
 * Mean squared distance between two sampled paths (n points); gives up once
 * it can't come under `cap` (PERF: the nearest-chain searches).
 */
function pathDist2(
  A: Float32Array,
  ia: number,
  B: Float32Array,
  ib: number,
  n: number,
  cap: number
) {
  const lim = cap * n
  let s = 0
  for (let c = 0; c < n * 3; c += 3) {
    const dx = A[ia + c] - B[ib + c]
    const dy = A[ia + c + 1] - B[ib + c + 1]
    const dz = A[ia + c + 2] - B[ib + c + 2]
    s += dx * dx + dy * dy + dz * dz
    if (s >= lim) return s / n
  }
  return s / n
}

/** (PERF: Math.hypot is several times slower in V8.) */
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function emptyRig(count: number, points: number): HairRig {
  return {
    chains: 0,
    joints: 0,
    segments: 0,
    kind: new Uint8Array(0),
    faceChains: 0,
    start: new Int32Array(0),
    len: new Int32Array(0),
    seg0: new Int32Array(0),
    rest: new Float32Array(0),
    bind: new Float32Array(count * points * 4),
    memberStart: new Int32Array(1),
    members: new Int32Array(0),
    bound: 0
  }
}

/** One class of chains (hanging hair, face locks): how its strands cluster and its chains are cut. */
interface ChainClass {
  kind: number
  feat: number[]
  radius: number
  maxChains: number
  spacing: number
  minJoints: number
  maxJoints: number
  ramp: number
  /** Loops: per strand, the first point back on the head (its free span ends there). */
  end?: Int32Array
}

/** Loops: how far (dm) a free span must reach / droop below where it left the head. */
const LOOP_REACH = 0.8
const LOOP_DROP = 0.6

export function buildHairRig(inp: HairRigInput, opts: Partial<HairRigOptions> = {}): HairRig {
  const o = { ...RIG_DEFAULTS, ...opts }
  const fo: FaceLockOptions | null = o.face && inp.face ? { ...FACE_DEFAULTS, ...o.face } : null
  const { pts, count, points: P, head } = inp
  const arc = new Float32Array(count * P)
  // last point lying on the head (−1 = the strand never hangs free / unbound)
  const pivot = new Int32Array(count).fill(-1)
  const reach = new Float32Array(count)
  const scanned = new Uint8Array(count)
  let hmax = 0
  for (let i = 0; i < head.r.length; i++) if (head.r[i] > hmax) hmax = head.r[i]
  for (let s = 0; s < count; s++) {
    if (inp.width && inp.minWidth && inp.width[s] < inp.minWidth) continue
    scanned[s] = 1
    const kp = scanStrand(pts, s, P, arc, head, hmax + o.onHead, o.onHead)
    if (kp >= P - 1) continue
    pivot[s] = kp
    reach[s] = reachFrom(pts, s, P, kp)
  }

  // the chains as they're built (hanging hair first, then face locks)
  const startL: number[] = []
  const lenL: number[] = []
  const seg0L: number[] = []
  const kindL: number[] = []
  const restL: number[] = []
  const memberStartL: number[] = [0]
  const memberList: number[] = []
  const bind = new Float32Array(count * P * 4)
  let bound = 0
  let J = 0

  /**
   * Cluster `mem`'s free paths (from `piv`) into chains of class `cc`, append
   * them, then bind every strand of `cands` to its nearest two.
   */
  const rigClass = (mem: number[], cands: number[], piv: Int32Array, cc: ChainClass) => {
    const feat = cc.feat
    const nf = feat.length
    const D = nf * 3
    const sampleAt = (s: number, a: number, out: Float32Array, oo: number) =>
      samplePath(pts, arc, P, s, piv[s], a, out, oo)
    const end = cc.end
    const freeLen = (s: number) => arc[s * P + (end ? end[s] : P - 1)] - arc[s * P + piv[s]]
    const NM = mem.length
    const F = new Float32Array(NM * D)
    for (let i = 0; i < NM; i++)
      for (let f = 0; f < nf; f++) sampleAt(mem[i], feat[f], F, i * D + f * 3)
    const dist2 = (A: Float32Array, ia: number, B: Float32Array, ib: number) =>
      pathDist2(A, ia, B, ib, nf, Infinity)

    // ── Farthest-point seeds, then Lloyd (on a sample: PERF) ──────────────
    const nearest = (i: number, C: Float32Array, K: number) => {
      let best = 0
      let bd = Infinity
      for (let k = 0; k < K; k++) {
        const d = pathDist2(F, i * D, C, k * D, nf, bd)
        if (d < bd) {
          bd = d
          best = k
        }
      }
      return best
    }
    const stride = Math.max(1, Math.floor(NM / MAX_SAMPLE))
    const S: number[] = []
    for (let i = 0; i < NM; i += stride) S.push(i)
    const NS = S.length
    const mean = new Float32Array(D)
    for (const i of S) for (let c = 0; c < D; c++) mean[c] += F[i * D + c] / NS
    let first = S[0]
    let bd = Infinity
    for (const i of S) {
      const d = dist2(F, i * D, mean, 0)
      if (d < bd) {
        bd = d
        first = i
      }
    }
    const seeds = [first]
    const dmin = new Float32Array(NS)
    for (let q = 0; q < NS; q++) dmin[q] = dist2(F, S[q] * D, F, first * D)
    const r2 = cc.radius * cc.radius
    while (seeds.length < cc.maxChains) {
      let far = -1
      let fd = r2
      for (let q = 0; q < NS; q++) {
        if (dmin[q] > fd) {
          fd = dmin[q]
          far = q
        }
      }
      if (far < 0) break
      seeds.push(S[far])
      for (let q = 0; q < NS; q++) dmin[q] = Math.min(dmin[q], dist2(F, S[q] * D, F, S[far] * D))
    }
    let K = seeds.length
    let C = new Float32Array(K * D)
    seeds.forEach((m, k) => C.set(F.subarray(m * D, m * D + D), k * D))
    for (let iter = 0; iter < 3; iter++) {
      const sum = new Float32Array(K * D)
      const n = new Int32Array(K)
      for (const i of S) {
        const a = nearest(i, C, K)
        n[a]++
        for (let c = 0; c < D; c++) sum[a * D + c] += F[i * D + c]
      }
      for (let k = 0; k < K; k++) {
        if (!n[k]) continue
        for (let c = 0; c < D; c++) C[k * D + c] = sum[k * D + c] / n[k]
      }
    }
    // every shaping strand to its nearest centre; clusters left with fewer
    // than two strands are dropped (theirs bind to the nearest real chain)
    const asg = new Int32Array(NM)
    const sizes = new Int32Array(K)
    for (let i = 0; i < NM; i++) sizes[(asg[i] = nearest(i, C, K))]++
    const keep: number[] = []
    for (let k = 0; k < K; k++) if (sizes[k] >= 2) keep.push(k)
    if (!keep.length) return
    if (keep.length < K) {
      const C2 = new Float32Array(keep.length * D)
      keep.forEach((k, i) => C2.set(C.subarray(k * D, k * D + D), i * D))
      C = C2
      K = keep.length
      for (let i = 0; i < NM; i++) asg[i] = nearest(i, C, K)
    }
    const members: number[][] = Array.from({ length: K }, () => [])
    for (let i = 0; i < NM; i++) members[asg[i]].push(mem[i])

    // ── Chains: each cluster's mean free path ──────────────────────────────
    const c0 = startL.length
    const step = new Float32Array(K)
    for (let k = 0; k < K; k++) {
      const L = members[k].map(freeLen).sort((a, b) => a - b)
      const Lc = Math.max(cc.spacing, L[Math.min(L.length - 1, Math.floor(L.length * 0.7))])
      const M = Math.max(cc.minJoints, Math.min(cc.maxJoints, Math.round(Lc / cc.spacing) + 1))
      startL.push(J)
      lenL.push(M)
      // (global: every chain before this one has one segment fewer than joints)
      seg0L.push(J - (c0 + k))
      kindL.push(cc.kind)
      step[k] = Lc / (M - 1)
      J += M
    }
    const tmp = new Float32Array(3)
    for (let k = 0; k < K; k++) {
      const ms = members[k]
      // (evenly spread over the cluster when it's big)
      const n = Math.min(ms.length, MAX_MEMBERS)
      const m0 = memberList.length
      for (let i = 0; i < n; i++) memberList.push(ms[Math.floor((i * ms.length) / n)])
      memberStartL.push(memberList.length)
      for (let i = 0; i < lenL[c0 + k]; i++) {
        let x = 0
        let y = 0
        let z = 0
        for (let m = m0; m < m0 + n; m++) {
          sampleAt(memberList[m], i * step[k], tmp, 0)
          x += tmp[0]
          y += tmp[1]
          z += tmp[2]
        }
        restL.push(x / n, y / n, z / n)
      }
    }

    // ── Binding ────────────────────────────────────────────────────────────
    const fs = new Float32Array(D)
    for (const s of cands) {
      const kp = piv[s]
      if (kp < 0) continue
      // nearest two chains by free path, over the samples this strand reaches
      // (a short strand isn't judged by its straight extrapolation)
      const fl = freeLen(s)
      let n = 1
      while (n < nf && feat[n] <= Math.max(fl, feat[1])) n++
      for (let f = 0; f < n; f++) sampleAt(s, feat[f], fs, f * 3)
      let A = 0
      let B = 0
      let dA = Infinity
      let dB = Infinity
      for (let k = 0; k < K; k++) {
        const d = pathDist2(fs, 0, C, k * D, n, dB)
        if (d < dA) {
          B = A
          dB = dA
          A = k
          dA = d
        } else if (d < dB) {
          B = k
          dB = d
        }
      }
      if (K === 1) {
        B = A
        dB = dA
      }
      // strands far from every chain stay on the skin
      const fade = 1 - smooth(cc.radius * 1.25, cc.radius * 2.5, Math.sqrt(dA))
      if (fade <= 0) continue
      // (squared distances: inverse-square weights)
      let wA = dA + dB > 1e-12 ? dB / (dA + dB) : 1
      // ...but only between NEIGHBOURING chains: a strand blended between two
      // far-apart chains (a lock beside the face and one down the back) lands
      // between them when a fling sends them different ways — a ghost lock
      if (B !== A && wA < 1) {
        const dAB = Math.sqrt(pathDist2(C, A * D, C, B * D, nf, Infinity))
        wA = 1 - (1 - wA) * (1 - smooth(cc.radius * 2, cc.radius * 3, dAB))
      }
      const a = c0 + A
      const b = c0 + B
      bindStrand(
        bind,
        arc,
        P,
        s,
        kp,
        wA,
        fade,
        cc.ramp,
        seg0L[a],
        lenL[a],
        step[A],
        seg0L[b],
        lenL[b],
        step[B],
        end ? fl : Infinity
      )
      bound++
    }
  }

  // ── Face locks first: strands whose tip hangs in front of the face ────────
  // (they lie on the forehead, a centimetre or two off the hull: whatever
  // the head-hull scan made of them, they're bangs, not hanging hair)
  const pivF = new Int32Array(count).fill(-1)
  const memF: number[] = []
  if (fo && inp.face) {
    const fc = inp.face
    const tanA = Math.tan(fo.maxAngle)
    for (let s = 0; s < count; s++) {
      if (!scanned[s]) continue
      const t = (s * P + P - 1) * 3
      const tx = pts[t] - fc.c[0]
      const ty = pts[t + 1]
      const tz = pts[t + 2] - fc.c[2]
      // in front of the face — not round at the temples or the sideburns
      if (tz <= 0 || Math.abs(tx) > tz * tanA) continue
      // over the forehead / face: at least halfway down from the head centre
      // to the eyes (a short cut's front corners that just droop at the
      // hairline stay put), above the chin
      if (ty > fc.c[1] - 0.5 * (fc.c[1] - fc.eyeY) || ty < fc.chinY) continue
      const drop = pts[s * P * 3 + 1] - ty
      if (drop < fo.minDrop) continue
      // the hinge (≈ the hairline): the last point `hang` above the tip
      const hy = ty + Math.min(fo.hang, drop * 0.7)
      let k = P - 1
      while (k > 0 && pts[(s * P + k) * 3 + 1] < hy) k--
      if (k >= P - 2) continue
      pivF[s] = k
      memF.push(s)
    }
  }

  // ── Hanging hair ───────────────────────────────────────────────────────────
  const mem: number[] = []
  const cands: number[] = []
  for (let s = 0; s < count; s++) {
    if (pivot[s] < 0 || pivF[s] >= 0) continue
    cands.push(s)
    if (reach[s] < o.minReach) continue
    // ...and HANGS: its tip well below where it left the head (hair standing
    // up or out — a mohawk, an afro's coils — holds itself up)
    const t = (s * P + P - 1) * 3 + 1
    if (pts[(s * P + pivot[s]) * 3 + 1] - pts[t] < o.minDrop * reach[s]) continue
    mem.push(s)
  }
  if (mem.length >= o.minMembers)
    rigClass(mem, cands, pivot, {
      kind: 0,
      feat: FEAT,
      radius: o.radius,
      maxChains: o.maxChains,
      spacing: o.spacing,
      minJoints: o.minJoints,
      maxJoints: o.maxJoints,
      ramp: o.ramp
    })
  if (fo && memF.length >= fo.minMembers)
    rigClass(memF, memF, pivF, {
      kind: 1,
      feat: FEAT_FACE,
      radius: fo.radius,
      maxChains: fo.maxChains,
      spacing: fo.spacing,
      minJoints: fo.minJoints,
      maxJoints: fo.maxJoints,
      ramp: fo.ramp
    })

  // ── Loops: tied back up to the head, free in the middle ───────────────────
  const pivL = new Int32Array(count).fill(-1)
  const endL = new Int32Array(count).fill(-1)
  const memL: number[] = []
  const [hx, hy, hz] = head.c
  const off = (q: number) => {
    const dx = pts[q] - hx
    const dy = pts[q + 1] - hy
    const dz = pts[q + 2] - hz
    const d = len3(dx, dy, dz)
    if (d >= hmax + o.onHead) return true
    if (d < 1e-6) return false
    const r = hullRadius(head, dx / d, dy / d, dz / d)
    return r > 0 && d - r > o.onHead
  }
  for (let s = 0; s < count; s++) {
    // (back on the head at its tip: the hanging scan left it unbound)
    if (!scanned[s] || pivot[s] >= 0 || pivF[s] >= 0) continue
    const b = s * P * 3
    // cheap first: it droops and comes back up
    let yMin = Infinity
    for (let k = 0; k < P; k++) yMin = Math.min(yMin, pts[b + k * 3 + 1])
    if (pts[b + 1] - yMin < LOOP_DROP || pts[b + (P - 1) * 3 + 1] - yMin < LOOP_DROP * 0.5) continue
    let k1 = -1
    let k2 = -1
    for (let k = 1; k < P - 1; k++) {
      if (!off(b + k * 3)) continue
      if (k1 < 0) k1 = k
      k2 = k
    }
    if (k1 < 0) continue
    const kp = k1 - 1
    const ke = k2 + 1
    if (arc[s * P + ke] - arc[s * P + kp] < LOOP_REACH) continue
    let lo = Infinity
    for (let k = kp; k <= ke; k++) lo = Math.min(lo, pts[b + k * 3 + 1])
    if (pts[b + kp * 3 + 1] - lo < LOOP_DROP) continue
    pivL[s] = kp
    endL[s] = ke
    memL.push(s)
  }
  if (memL.length >= o.minMembers)
    rigClass(memL, memL, pivL, {
      kind: 2,
      feat: FEAT_LOOP,
      radius: o.radius,
      maxChains: 8,
      spacing: 0.35,
      minJoints: 4,
      maxJoints: 9,
      ramp: o.ramp,
      end: endL
    })

  const K = startL.length
  if (!K) return emptyRig(count, P)
  return {
    chains: K,
    joints: J,
    segments: J - K,
    kind: Uint8Array.from(kindL),
    faceChains: kindL.filter((k) => k === 1).length,
    start: Int32Array.from(startL),
    len: Int32Array.from(lenL),
    seg0: Int32Array.from(seg0L),
    rest: Float32Array.from(restL),
    bind,
    memberStart: Int32Array.from(memberStartL),
    members: Int32Array.from(memberList),
    bound
  }
}
