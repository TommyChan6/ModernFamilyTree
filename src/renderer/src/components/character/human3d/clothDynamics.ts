// Cloth bones: spring-bone chains for the garments that hang free (skirts and
// the skirts of dresses, gowns and robes), the hair bones' sibling
// (hairRig.ts + hairDynamics.ts). wardrobe.ts builds a rig on the skirt
// shell's own rest geometry and skins it the game way: cloth bones appended
// to a per-garment THREE.Skeleton (body bones + cloth bones), so every pass
// that skins (colour, shadow map, the AO normal pass) follows for free and no
// vertex attribute is added (desktop ANGLE/D3D11 has 16).
//
// CHAINS: `chains` radial chains round the garment at fixed angles in the
// skirt helper's REFERENCE space (θ round the axis, chain 0 at the front),
// from the hip line (`rootY`) down to the hem in equal reference steps of
// about `spacing`. A joint's rest position is a kernel average of the shell
// vertices round its (θ, y), so it rides the shell through a live reshape.
//
// BONES per chain: a PIN (the chain root's goal; never swings) + one per
// segment. A bone's skin matrix = SWING (its goal segment → the simulated
// one, a rigid motion) × GOAL (a blend of the body-bone skin matrices: the
// helper's own pelvis/leg weights, least-squares fitted to the vertices the
// bone binds). At rest the swing is the identity, so each vertex is skinned
// by (nearly exactly) its old weights and the drape is today's.
//
// BINDING (vertices below the hip line; above it they keep their body skin):
// the two chains either side by angle (linear) × the vertex's place along
// them in segment-midpoint coordinates (as hairRig: a vertex mid-segment
// rides that segment, one at a joint blends both). Over the first `ramp`
// below the hip line the pin hands over to the first segment, so the waist
// never tears. 2 bones per chain, 4 per vertex.
//
// SOLVER (ClothDynamics): hairDynamics' spring bones (verlet, fixed 1/120 s
// substeps, air drag, internal damping, an elastic pull toward the posed
// segment hung from the simulated parent, slack, segment length, gravity
// only where the pose tilts the cloth) run in the TURN frame: the state
// lives in a frame turned by −yaw about the vertical axis, so when the user
// spins the camera round the figure the goals sweep round in it and the
// cloth lags, flares out (centrifugal) and swings past when the turn stops,
// all scaled by how fast the camera turned. A yaw is invariant under gravity,
// so rest stays a fixed point. Leg capsules (thigh, calf) posed by their
// bones and fitted to the GOAL every frame stop a swing going into the legs
// and never push the rest drape.
//
// Pure: Float32Arrays, decimetres, rig space; no THREE. Deterministic.
// Tests: tests/human3dClothBones.test.js

import { framePoints, turnFrame, turnFrameInverse, type Turn } from './springFrame'

export type V3 = [number, number, number]

/** How a garment moves. Per-substep values (SUBSTEP), interpolated root → hem. */
export interface ClothFeel {
  /** Pull toward the posed shape per substep (0..1). */
  elastic: [number, number]
  /** Velocity lost per substep to the air (0..1). */
  drag: [number, number]
  /** Velocity RELATIVE to the parent joint lost per substep (0..1). */
  damp: [number, number]
  /** Max sway off the posed shape per joint, × its segment length. */
  slack: [number, number]
  /** Gravity's pull (dm/s²) toward hanging where the pose tilts the cloth. */
  gravity: number
  /**
   * Max swing off the goal per dm of chain below the hip line (≈ the widest
   * bell / the furthest trail, in radians): a skirt is held at the waist and
   * by its own shear, it never wraps round the legs.
   */
  reach: number
}

/** A garment's rig: chain count, joint spacing (reference dm) and feel. */
export interface ClothSpec {
  chains: number
  spacing: number
  feel: ClothFeel
}

const F = (
  elastic: [number, number],
  drag: [number, number],
  damp: [number, number],
  slack: [number, number],
  gravity: number,
  reach: number
): ClothFeel => ({ elastic, drag, damp, slack, gravity, reach })

/**
 * Garments that hang free (the skirt helper's garments). Light fabrics are
 * lively; floor-length gowns and robes heavier and slower; canvas stiffer.
 * Tuned on a synthetic skirt and in renders (a half turn in 0.7 s, eased):
 * a long hem flares ~13 cm and trails ~30°, a short skirt ~7 cm / ~15°;
 * either swings past when the turn stops and settles in under a second. A
 * turntable or a slow 30°/s orbit moves the hem by a millimetre or two.
 */
const SPECS: Record<string, ClothSpec> = {
  // cotton, above the knee: quick and springy
  skirt: {
    chains: 18,
    spacing: 0.65,
    feel: F([0.07, 0.04], [0.012, 0.012], [0.13, 0.12], [0.45, 0.8], 20, 0.5)
  },
  // silk, mid-calf / knee: fluid
  'midi-skirt': {
    chains: 16,
    spacing: 0.8,
    feel: F([0.085, 0.048], [0.01, 0.01], [0.14, 0.13], [0.45, 0.8], 20, 0.4)
  },
  dress: {
    chains: 16,
    spacing: 0.8,
    feel: F([0.08, 0.045], [0.01, 0.01], [0.14, 0.13], [0.45, 0.8], 20, 0.4)
  },
  // silk, ankle length: a long, slower swing
  'long-skirt': {
    chains: 20,
    spacing: 0.9,
    feel: F([0.1, 0.05], [0.012, 0.012], [0.15, 0.14], [0.45, 0.8], 20, 0.35)
  },
  // floor-length silk: heavy, slower still and more damped
  gown: {
    chains: 20,
    spacing: 0.9,
    feel: F([0.085, 0.045], [0.016, 0.016], [0.17, 0.16], [0.4, 0.75], 22, 0.33)
  },
  // hanfu robe, floor-length cotton / linen: heavy, a slow full swing
  robe: {
    chains: 20,
    spacing: 0.9,
    feel: F([0.11, 0.06], [0.018, 0.018], [0.18, 0.17], [0.38, 0.65], 22, 0.3)
  },
  // the ruqun's long pleated silk skirt: fluid, the pleats swing open
  ruqun: {
    chains: 22,
    spacing: 0.9,
    feel: F([0.09, 0.045], [0.014, 0.014], [0.16, 0.15], [0.42, 0.78], 22, 0.33)
  },
  // wool knife pleats, above the knee: springy, a pleat per chain
  pleated: {
    chains: 24,
    spacing: 0.6,
    feel: F([0.08, 0.05], [0.014, 0.014], [0.15, 0.14], [0.45, 0.8], 20, 0.45)
  },
  // cotton A-line to the knee
  'a-line': {
    chains: 18,
    spacing: 0.75,
    feel: F([0.08, 0.045], [0.012, 0.012], [0.14, 0.13], [0.45, 0.8], 20, 0.42)
  },
  // fitted silk to below the knee: little swing (the slits open a touch)
  qipao: {
    chains: 14,
    spacing: 0.8,
    feel: F([0.16, 0.1], [0.016, 0.016], [0.2, 0.19], [0.3, 0.55], 22, 0.2)
  },
  // wool coat tails: heavy, damped
  coat: {
    chains: 16,
    spacing: 0.8,
    feel: F([0.12, 0.07], [0.018, 0.018], [0.19, 0.18], [0.35, 0.6], 22, 0.28)
  },
  // hanfu wide sleeves (rigged along the arm, elbow → hem): light and lively
  sleeve: {
    chains: 8,
    spacing: 0.7,
    feel: F([0.05, 0.03], [0.012, 0.014], [0.12, 0.11], [0.5, 0.85], 24, 0.55)
  }
}

/** The rig spec for a garment id, or null (tee, jeans …: nothing hangs free). */
export function clothSpecFor(id: string): ClothSpec | null {
  return SPECS[id] || null
}

/** Fixed substep (s) — the hair bones' too. */
export const SUBSTEP = 1 / 120
/** Substeps per frame at most (a hitch drops the rest of its time). */
const MAX_STEPS = 4
/** A goal moving further than this (dm) in one frame resets the chains. */
const TELEPORT = 2.5
/** Clearance kept below a joint's goal clearance (dm): the pose is never pushed. */
const EPS = 0.004

// ── Rig ──────────────────────────────────────────────────────────────────────
export interface ClothRigInput {
  /** Garment rest (bind) positions, rig space (dm), `count` vertices. */
  pos: Float32Array
  /** Reference-space position per vertex (the helper's unmorphed base). */
  ref: Float32Array
  /** The garment's body skin (top 4 per vertex, asset bone indices). */
  skinIndex: Uint16Array
  skinWeight: Float32Array
  count: number
  /** Vertices [0, anchorCount) may anchor joints (the cut surface, not the rim). */
  anchorCount?: number
  /** Reference height of the chain roots (the hip line) and of the hem. */
  rootY: number
  hemY: number
  /** Reference-space (x, z) of the axis the chains go round. */
  axis: [number, number]
  chains: number
  /** Joint spacing (reference dm). */
  spacing: number
  /** Pin → first segment hand-over below the hip line (dm, ≤ half a step). */
  ramp?: number
  /** Body bones the rig must carry besides the skin's (the colliders'). */
  extraBones?: number[]
}

export interface ClothRig {
  chains: number
  /** Joints per chain (every chain alike). */
  joints: number
  /** Cloth bones: per chain a pin + one per segment (= joints), chain-major. */
  bones: number
  /** Reference spacing of the joints (dm). */
  step: number
  /** Body bones (asset indices) the goals blend: the "slots", in this order. */
  body: Int32Array
  /** Rest joints (chains × joints × 3, rig space). */
  rest: Float32Array
  /** Joint anchors (CSR over joints): rest joint = Σ w · pos[vertex]. */
  anchorStart: Int32Array
  anchorVert: Int32Array
  anchorW: Float32Array
  /** Per joint: goal weights over the slots (dense, joints × slots). */
  jointGoal: Float32Array
  /** Per cloth bone: goal weights over the slots (dense, bones × slots). */
  boneGoal: Float32Array
  /** Per vertex: 4 cloth bones + weights (only where bound[v]). */
  bindIndex: Int32Array
  bindWeight: Float32Array
  /** 1 = rides the cloth bones, 0 = keeps its body skin (above the hip line). */
  bound: Uint8Array
}

/** Bone id of chain c's pin (k = 0) or segment k − 1 (k ≥ 1). */
export const clothBone = (rig: { joints: number }, c: number, k: number) => c * rig.joints + k

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Chains + binding for a garment, or null when nothing hangs free (the hem
 * is less than a step below the hip line). Deterministic.
 */
export function buildClothRig(inp: ClothRigInput): ClothRig | null {
  const { pos, ref, count, rootY, hemY, axis } = inp
  const length = rootY - hemY
  if (length < inp.spacing * 1.2 || inp.chains < 3) return null
  const C = inp.chains
  const n = Math.max(3, Math.round(length / inp.spacing) + 1)
  const step = length / (n - 1)
  const ramp = Math.min(inp.ramp ?? 0.45, step * 0.5)
  const dA = (Math.PI * 2) / C
  const nA = inp.anchorCount ?? count

  // per vertex: angle, radius, depth below the hip line
  const ang = new Float32Array(count)
  const rad = new Float32Array(count)
  const depth = new Float32Array(count)
  for (let v = 0; v < count; v++) {
    const x = ref[v * 3] - axis[0]
    const z = ref[v * 3 + 2] - axis[1]
    ang[v] = Math.atan2(x, z)
    rad[v] = Math.sqrt(x * x + z * z)
    depth[v] = rootY - ref[v * 3 + 1]
  }

  // slots: every body bone the bound skin (and the root ring's anchors, a
  // little above the hip line) uses + the extras, sorted
  const used = new Set<number>(inp.extraBones || [])
  for (let v = 0; v < count; v++) {
    if (depth[v] <= -0.5) continue
    for (let k = 0; k < 4; k++)
      if (inp.skinWeight[v * 4 + k] > 0) used.add(inp.skinIndex[v * 4 + k])
  }
  const body = Int32Array.from([...used].sort((a, b) => a - b))
  const slotOf = new Map<number, number>()
  body.forEach((b, s) => slotOf.set(b, s))
  const NS = body.length
  const skinRow = (v: number, out: Float64Array, w: number) => {
    for (let k = 0; k < 4; k++) {
      const sw = inp.skinWeight[v * 4 + k]
      if (sw > 0) out[slotOf.get(inp.skinIndex[v * 4 + k]) as number] += sw * w
    }
  }

  // joint anchors: a Gaussian round (θ_c, y_j) on the shell
  const J = C * n
  const sig = 0.18
  const aStart = new Int32Array(J + 1)
  const aVert: number[] = []
  const aW: number[] = []
  const rest = new Float32Array(J * 3)
  const jointGoal = new Float32Array(J * NS)
  const row = new Float64Array(NS)
  // (PERF: the candidates sorted by height — each joint scans only its band)
  const byY = Int32Array.from({ length: nA }, (_, v) => v).sort(
    (a, b) => ref[a * 3 + 1] - ref[b * 3 + 1] || a - b
  )
  const lowerBound = (y: number) => {
    let lo = 0
    let hi = nA
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (ref[byY[mid] * 3 + 1] < y) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  const cut2 = 6.25 * sig * sig
  const arcDist2 = (v: number, th: number, yt: number) => {
    let da = ang[v] - th
    da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2
    const arc = da * Math.max(0.5, rad[v])
    const dy = ref[v * 3 + 1] - yt
    return arc * arc + dy * dy
  }
  for (let c = 0; c < C; c++) {
    const th = c * dA
    for (let j = 0; j < n; j++) {
      const id = c * n + j
      aStart[id] = aVert.length
      const yt = rootY - j * step
      let tot = 0
      const from = aVert.length
      for (let q = lowerBound(yt - 2.5 * sig); q < nA; q++) {
        const v = byY[q]
        if (ref[v * 3 + 1] > yt + 2.5 * sig) break
        const d2 = arcDist2(v, th, yt)
        if (d2 > cut2) continue
        const w = Math.exp(-d2 / (2 * sig * sig))
        aVert.push(v)
        aW.push(w)
        tot += w
      }
      if (!tot) {
        // nothing within reach (a hole): the nearest vertex
        let best = 0
        let bd = Infinity
        for (let v = 0; v < nA; v++) {
          const d2 = arcDist2(v, th, yt)
          if (d2 < bd) {
            bd = d2
            best = v
          }
        }
        aVert.push(best)
        aW.push(1)
        tot = 1
      }
      row.fill(0)
      for (let q = from; q < aVert.length; q++) {
        aW[q] /= tot
        const v = aVert[q]
        for (let r = 0; r < 3; r++) rest[id * 3 + r] += pos[v * 3 + r] * aW[q]
        skinRow(v, row, aW[q])
      }
      normalizeRow(row)
      for (let s = 0; s < NS; s++) jointGoal[id * NS + s] = row[s]
    }
  }
  aStart[J] = aVert.length

  // binding
  const bindIndex = new Int32Array(count * 4)
  const bindWeight = new Float32Array(count * 4)
  const bound = new Uint8Array(count)
  const nseg = n - 1
  for (let v = 0; v < count; v++) {
    const dv = depth[v]
    if (dv <= 0) continue
    bound[v] = 1
    let a = ang[v] / dA
    a -= Math.floor(a / C) * C
    const c0 = Math.min(C - 1, Math.floor(a))
    const fa = a - c0
    const c1 = (c0 + 1) % C
    const d = smooth(0, ramp, dv)
    // segment-midpoint coordinate (segment k−1 is bone k)
    const s = Math.min(nseg - 1, Math.max(0, dv / step - 0.5))
    const i = Math.min(nseg - 1, Math.floor(s))
    const f = i < nseg - 1 ? s - i : 0
    let k0: number
    let k1: number
    let w0: number
    let w1: number
    if (d < 1) {
      // the pin hands over to the first segment (s is 0 here: ramp ≤ step/2)
      k0 = 0
      k1 = 1
      w0 = 1 - d
      w1 = d
    } else {
      k0 = i + 1
      k1 = Math.min(nseg, i + 2)
      w0 = 1 - f
      w1 = f
    }
    const o = v * 4
    bindIndex[o] = c0 * n + k0
    bindIndex[o + 1] = c0 * n + k1
    bindIndex[o + 2] = c1 * n + k0
    bindIndex[o + 3] = c1 * n + k1
    bindWeight[o] = w0 * (1 - fa)
    bindWeight[o + 1] = w1 * (1 - fa)
    bindWeight[o + 2] = w0 * fa
    bindWeight[o + 3] = w1 * fa
  }

  // bone goals: least squares over the vertices each binds — Σ_k β_vk ω_k ≈
  // the vertex's own skin ω_v (start from the β-weighted means, then damped
  // Jacobi on the normal equations)
  const B = J
  const boneGoal = new Float64Array(B * NS)
  const diag = new Float64Array(B)
  const sumB = new Float64Array(B)
  const skin = new Float64Array(count * NS)
  for (let v = 0; v < count; v++) {
    if (!bound[v]) continue
    row.fill(0)
    skinRow(v, row, 1)
    normalizeRow(row)
    skin.set(row, v * NS)
    for (let q = 0; q < 4; q++) {
      const w = bindWeight[v * 4 + q]
      if (!w) continue
      const k = bindIndex[v * 4 + q]
      sumB[k] += w
      diag[k] += w * w
      for (let s = 0; s < NS; s++) boneGoal[k * NS + s] += w * row[s]
    }
  }
  for (let k = 0; k < B; k++) {
    if (sumB[k] > 1e-9) for (let s = 0; s < NS; s++) boneGoal[k * NS + s] /= sumB[k]
    else {
      // an unused bone (a pin or segment with no vertex): its joint's goal
      const j = Math.min(J - 1, k)
      for (let s = 0; s < NS; s++) boneGoal[k * NS + s] = jointGoal[j * NS + s]
    }
  }
  const res = new Float64Array(count * NS)
  const acc = new Float64Array(B * NS)
  for (let it = 0; it < 10; it++) {
    acc.fill(0)
    for (let v = 0; v < count; v++) {
      if (!bound[v]) continue
      for (let s = 0; s < NS; s++) res[v * NS + s] = skin[v * NS + s]
      for (let q = 0; q < 4; q++) {
        const w = bindWeight[v * 4 + q]
        if (!w) continue
        const k = bindIndex[v * 4 + q]
        for (let s = 0; s < NS; s++) res[v * NS + s] -= w * boneGoal[k * NS + s]
      }
      for (let q = 0; q < 4; q++) {
        const w = bindWeight[v * 4 + q]
        if (!w) continue
        const k = bindIndex[v * 4 + q]
        for (let s = 0; s < NS; s++) acc[k * NS + s] += w * res[v * NS + s]
      }
    }
    for (let k = 0; k < B; k++) {
      if (diag[k] < 1e-9) continue
      const g = 0.5 / diag[k]
      for (let s = 0; s < NS; s++) boneGoal[k * NS + s] += acc[k * NS + s] * g
    }
  }
  // (each row sums to 1 by construction: every update's residual sums to 0)
  return {
    chains: C,
    joints: n,
    bones: B,
    step,
    body,
    rest,
    anchorStart: aStart,
    anchorVert: Int32Array.from(aVert),
    anchorW: Float32Array.from(aW),
    jointGoal,
    boneGoal: Float32Array.from(boneGoal),
    bindIndex,
    bindWeight,
    bound
  }
}

function normalizeRow(r: Float64Array) {
  let t = 0
  for (let i = 0; i < r.length; i++) t += r[i]
  if (t > 1e-12) for (let i = 0; i < r.length; i++) r[i] /= t
}

/** Rest joints from the shell's current positions (a live reshape). */
export function clothRestFrom(
  rig: ClothRig,
  pos: Float32Array,
  out: Float32Array = new Float32Array(rig.rest.length)
) {
  const J = rig.chains * rig.joints
  for (let j = 0; j < J; j++) {
    let x = 0
    let y = 0
    let z = 0
    for (let q = rig.anchorStart[j]; q < rig.anchorStart[j + 1]; q++) {
      const v = rig.anchorVert[q] * 3
      const w = rig.anchorW[q]
      x += pos[v] * w
      y += pos[v + 1] * w
      z += pos[v + 2] * w
    }
    out[j * 3] = x
    out[j * 3 + 1] = y
    out[j * 3 + 2] = z
  }
  return out
}

// ── Leg colliders ────────────────────────────────────────────────────────────
/**
 * A tapered capsule a → b (radius ra → rb), at rest in rig space; each end
 * rides its own slot's skin matrix (thigh: hip joint → knee joint …).
 */
export interface ClothCapsule {
  a: V3
  b: V3
  ra: number
  rb: number
  slotA: number
  slotB: number
  /** Standoff kept from the surface (dm). */
  pad: number
}

/**
 * Radii of a limb round its axis a → b from surface points (xyz): per slice
 * along the axis a high percentile of the radial distance, then the taper
 * line that stays above every slice (the calf's bulge mid-way included).
 */
export function fitCapsule(
  pts: ArrayLike<number>,
  a: V3,
  b: V3,
  pct = 0.9
): { ra: number; rb: number } {
  const abx = b[0] - a[0]
  const aby = b[1] - a[1]
  const abz = b[2] - a[2]
  const L2 = abx * abx + aby * aby + abz * abz || 1
  const NSL = 8
  const T0 = 0.08
  const T1 = 0.92
  const slices: number[][] = Array.from({ length: NSL }, () => [])
  for (let i = 0; i + 2 < pts.length; i += 3) {
    const px = pts[i] - a[0]
    const py = pts[i + 1] - a[1]
    const pz = pts[i + 2] - a[2]
    const t = (px * abx + py * aby + pz * abz) / L2
    if (t < T0 || t > T1) continue
    const s = Math.min(NSL - 1, Math.floor(((t - T0) / (T1 - T0)) * NSL))
    slices[s].push(len3(px - abx * t, py - aby * t, pz - abz * t))
  }
  const ts: number[] = []
  const ds: number[] = []
  slices.forEach((arr, s) => {
    if (arr.length < 4) return
    arr.sort((x, y) => x - y)
    ts.push(T0 + ((s + 0.5) / NSL) * (T1 - T0))
    ds.push(arr[Math.min(arr.length - 1, Math.floor(arr.length * pct))])
  })
  if (!ts.length) return { ra: 0, rb: 0 }
  // the far end from the last slices, the near end lifted until the line
  // clears every slice
  const k = ts.length - 1
  let rb = ds[k]
  let ra = ds[0]
  for (let i = 0; i < ts.length; i++) ra = Math.max(ra, (ds[i] - rb * ts[i]) / (1 - ts[i]))
  for (let i = 0; i < ts.length; i++) rb = Math.max(rb, (ds[i] - ra * (1 - ts[i])) / ts[i])
  return { ra, rb }
}

// ── Turn frame ───────────────────────────────────────────────────────────────
/** The camera's turn round the figure (HumanStage.turn, springFrame.ts). */
export type ClothTurn = Pick<Turn, 'spin' | 'axis'>

const NO_TURN: ClothTurn = { spin: 0, axis: [0, 0] }

// ── Solver ───────────────────────────────────────────────────────────────────
export class ClothDynamics {
  readonly chains: number
  readonly joints: number
  readonly bones: number
  readonly slots: number
  /**
   * Per cloth bone, 12 floats: its rig-space skin matrix (rest → posed and
   * swung), 3×4 row-major — what wardrobe.ts hands to the bone.
   */
  readonly out: Float32Array
  /** Last frame's largest joint offset from its goal (dm). */
  maxDev = 0
  /** Leg-collider pushes during the last step (tests / debugging). */
  contacts = 0

  private rest: Float32Array
  /** Goal weights over the slots, sparse (PERF: the colliders' extra bones are 0). */
  private jointGoal: Sparse
  private boneGoal: Sparse
  /** Simulated joints (turn frame): now / one substep ago. */
  private x: Float32Array
  private xp: Float32Array
  /** Goals this frame / last frame (rig space). */
  private g: Float32Array
  private gPrev: Float32Array
  /** Simulated joints back in rig space (output). */
  private xr: Float32Array
  private grav: Float32Array
  private G: Float32Array
  private elastic: Float32Array
  private drag: Float32Array
  private damp: Float32Array
  private slackK: Float32Array
  /** Per joint: max distance from its goal (dm). */
  private reachLim: Float32Array
  private reachK: number
  private caps: ClothCapsule[]
  /** Posed capsule ends this frame / last (rig space, 6 per capsule); turn frame. */
  private capP: Float32Array
  private capPrev: Float32Array
  private capT: Float32Array
  /** Per capsule: an AABB round it (min xyz, max xyz) — rig / turn frame. */
  private capBox: Float32Array
  private capBoxT: Float32Array
  /** Per joint × capsule: margin it may come to over the radius (dm). */
  private allowed: Float32Array
  /** ...and the midpoint of the chord to the next chain's joint (the hoop). */
  private allowedMid: Float32Array
  private gravity: number
  private spin = 0
  private spinPrev = 0
  private axis: [number, number] = [0, 0]
  private acc = 0
  private fresh = true
  private rebase = false
  /** This step's slot matrices (output() blends the bones from them). */
  private mats: Float32Array = new Float32Array(0)
  private F = new Float32Array(12)
  private tmp = new Float32Array(12)

  /**
   * Per joint: which REST direction hangs plumb in the pose the garment was
   * built for (unit, J × 3) — a skirt is built hanging in the rest pose
   * (default: rest −y); a wide sleeve is baked hanging in the current pose,
   * so its plumb line in rest space is that pose's down carried back.
   */
  private restDown: Float32Array | null

  constructor(
    rig: ClothRig,
    opts: { feel: ClothFeel; colliders?: ClothCapsule[]; restDown?: Float32Array }
  ) {
    this.restDown = opts.restDown || null
    this.chains = rig.chains
    this.joints = rig.joints
    this.bones = rig.bones
    this.slots = rig.body.length
    this.jointGoal = sparse(rig.jointGoal, rig.chains * rig.joints, rig.body.length)
    this.boneGoal = sparse(rig.boneGoal, rig.bones, rig.body.length)
    const J = rig.chains * rig.joints
    this.rest = Float32Array.from(rig.rest)
    this.x = new Float32Array(J * 3)
    this.xp = new Float32Array(J * 3)
    this.g = new Float32Array(J * 3)
    this.gPrev = new Float32Array(J * 3)
    this.xr = new Float32Array(J * 3)
    this.grav = new Float32Array(J * 3)
    this.G = new Float32Array(J * 12)
    this.elastic = new Float32Array(J)
    this.drag = new Float32Array(J)
    this.damp = new Float32Array(J)
    this.slackK = new Float32Array(J)
    this.reachLim = new Float32Array(J)
    const f = opts.feel
    this.gravity = f.gravity
    this.reachK = f.reach
    const lerp = (p: [number, number], t: number) => p[0] + (p[1] - p[0]) * t
    for (let c = 0; c < rig.chains; c++) {
      for (let i = 0; i < rig.joints; i++) {
        const t = i / Math.max(1, rig.joints - 1)
        const j = c * rig.joints + i
        this.elastic[j] = lerp(f.elastic, t)
        this.drag[j] = lerp(f.drag, t)
        this.damp[j] = lerp(f.damp, t)
        this.slackK[j] = lerp(f.slack, t)
      }
    }
    this.caps = opts.colliders || []
    this.capP = new Float32Array(this.caps.length * 6)
    this.capPrev = new Float32Array(this.caps.length * 6)
    this.capT = new Float32Array(this.caps.length * 6)
    this.capBox = new Float32Array(this.caps.length * 6)
    this.capBoxT = new Float32Array(this.caps.length * 6)
    this.allowed = new Float32Array(J * this.caps.length)
    this.allowedMid = new Float32Array(J * this.caps.length)
    this.stampJ = new Int32Array(J * this.caps.length).fill(-1)
    this.stampC = new Int32Array(J * this.caps.length).fill(-1)
    this.out = new Float32Array(rig.bones * 12)
    this.reaches()
  }

  /** New rest joints (a live reshape carried them along); offsets are kept. */
  setRest(rest: Float32Array, colliders?: ClothCapsule[]) {
    this.rest.set(rest)
    if (colliders && colliders.length === this.caps.length) this.caps = colliders
    this.reaches()
    if (!this.fresh) this.rebase = true
  }

  /** Reach limits from the rest chain (arc length below each root). */
  private reaches() {
    const R = this.rest
    const n = this.joints
    for (let c = 0; c < this.chains; c++) {
      let arc = 0
      for (let i = 0; i < n; i++) {
        const j = c * n + i
        if (i)
          arc += len3(
            R[j * 3] - R[j * 3 - 3],
            R[j * 3 + 1] - R[j * 3 - 2],
            R[j * 3 + 2] - R[j * 3 - 1]
          )
        this.reachLim[j] = this.reachK * arc
      }
    }
  }

  /** Snap every chain onto its goal on the next step. */
  reset() {
    this.fresh = true
  }

  /**
   * Bones at their goals for this pose, without stepping (a garment just
   * built, before its first frame): the state stays fresh, so the first
   * step() starts from the goals in that step's turn frame.
   */
  pose(mats: Float32Array) {
    this.mats = mats
    this.goals(mats)
    this.xr.set(this.g)
    this.maxDev = 0
    for (let k = 0; k < this.bones; k++) blend(mats, this.boneGoal, k, this.out, k * 12)
    this.fresh = true
  }

  /**
   * Advance by `dt` seconds against the posed body (`mats`: slots × 12, the
   * slots' rig-space skin matrices, rest → posed, 3×4 row-major) and the
   * camera's turn (`spin`: the felt yaw, continuous — springFrame.ts). Fills
   * `out`.
   */
  step(dt: number, mats: Float32Array, turn: ClothTurn | null = null) {
    const J = this.chains * this.joints
    const t = turn || NO_TURN
    this.mats = mats
    this.goals(mats)
    this.posedCapsules(mats)
    this.fitColliders()
    const { x, xp, g, gPrev } = this
    if (!this.fresh) {
      let jump = 0
      for (let i = 0; i < J * 3; i += 3)
        jump = Math.max(
          jump,
          len3(g[i] - gPrev[i], g[i + 1] - gPrev[i + 1], g[i + 2] - gPrev[i + 2])
        )
      if (jump > TELEPORT) this.fresh = true
    }
    this.axis = [t.axis[0], t.axis[1]]
    if (this.fresh) {
      this.fresh = false
      this.rebase = false
      this.acc = 0
      this.spin = this.spinPrev = t.spin
      framePoints(turnFrame(t.spin, this.axis, this.F), g, x)
      xp.set(x)
      gPrev.set(g)
      this.capPrev.set(this.capP)
    } else if (this.rebase) {
      // the rest moved under the chains (a reshape): keep their offsets
      this.rebase = false
      const F = turnFrame(this.spin, this.axis, this.F)
      for (let i = 0; i < J * 3; i += 3) {
        const dx = g[i] - gPrev[i]
        const dy = g[i + 1] - gPrev[i + 1]
        const dz = g[i + 2] - gPrev[i + 2]
        for (let r = 0; r < 3; r++) {
          const d = F[r * 4] * dx + F[r * 4 + 1] * dy + F[r * 4 + 2] * dz
          x[i + r] += d
          xp[i + r] += d
        }
      }
      gPrev.set(g)
      this.capPrev.set(this.capP)
    }
    this.spinPrev = this.spin
    this.spin = t.spin
    this.contacts = 0
    this.acc += Math.max(0, dt)
    let n = Math.floor(this.acc / SUBSTEP + 1e-3)
    if (n > MAX_STEPS) {
      n = MAX_STEPS
      this.acc = 0
    } else this.acc = Math.max(0, this.acc - n * SUBSTEP)
    for (let s = 0; s < n; s++) this.substep((s + 1) / n)
    gPrev.set(g)
    this.capPrev.set(this.capP)
    this.spinPrev = this.spin
    this.output()
  }

  /** Goal frames (body blend) and goal joints; gravity's tilt share. */
  private goals(M: Float32Array) {
    const J = this.chains * this.joints
    const W = this.jointGoal
    const G = this.G
    const R = this.rest
    const g = this.g
    for (let j = 0; j < J; j++) {
      blend(M, W, j, G, j * 12)
      const o = j * 12
      const x = R[j * 3]
      const y = R[j * 3 + 1]
      const z = R[j * 3 + 2]
      for (let r = 0; r < 3; r++)
        g[j * 3 + r] =
          G[o + r * 4] * x + G[o + r * 4 + 1] * y + G[o + r * 4 + 2] * z + G[o + r * 4 + 3]
      // the pose's "down" here: −(column 1) — or the rest plumb line it was
      // built along, carried by the pose; gravity only for its tilt
      let dx = -G[o + 1]
      let dy = -G[o + 5]
      let dz = -G[o + 9]
      const RD = this.restDown
      if (RD) {
        const ax = RD[j * 3]
        const ay = RD[j * 3 + 1]
        const az = RD[j * 3 + 2]
        dx = G[o] * ax + G[o + 1] * ay + G[o + 2] * az
        dy = G[o + 4] * ax + G[o + 5] * ay + G[o + 6] * az
        dz = G[o + 8] * ax + G[o + 9] * ay + G[o + 10] * az
      }
      const dl = len3(dx, dy, dz) || 1
      this.grav[j * 3] = this.gravity * (0 - dx / dl)
      this.grav[j * 3 + 1] = this.gravity * (-1 - dy / dl)
      this.grav[j * 3 + 2] = this.gravity * (0 - dz / dl)
    }
  }

  private posedCapsules(M: Float32Array) {
    const P = this.capP
    this.caps.forEach((k, ci) => {
      xform(M, k.slotA * 12, k.a, P, ci * 6)
      xform(M, k.slotB * 12, k.b, P, ci * 6 + 3)
    })
  }

  /**
   * The colliders' frame: their boxes, and a new stamp so each joint's and
   * chord's allowed margin is fitted to its goal the first time this frame it
   * comes near a limb (PERF: most never do).
   */
  private fitColliders() {
    if (!this.caps.length) return
    capsuleBoxes(this.capP, this.caps, this.capBox)
    this.frame++
  }

  private frame = 0
  private stampJ = new Int32Array(0)
  private stampC = new Int32Array(0)

  /** How close joint j may come to capsule ci: never closer than its goal is. */
  private allowedAt(j: number, ci: number) {
    const NC = this.caps.length
    const q = j * NC + ci
    if (this.stampJ[q] === this.frame) return this.allowed[q]
    this.stampJ[q] = this.frame
    const g = this.g
    const k = this.caps[ci]
    // (outside the box: further than the pad from the surface)
    const m = inBox(this.capBox, ci, g, j, j)
      ? capsuleGap(this.capP, ci * 6, k, g[j * 3], g[j * 3 + 1], g[j * 3 + 2])
      : Infinity
    return (this.allowed[q] = Math.min(k.pad, m - EPS))
  }

  /** ...and its chord to the next chain round (the cloth between them). */
  private allowedChordAt(j: number, ci: number) {
    const NC = this.caps.length
    const q = j * NC + ci
    if (this.stampC[q] === this.frame) return this.allowedMid[q]
    this.stampC[q] = this.frame
    const g = this.g
    const k = this.caps[ci]
    const n = this.joints
    const o = ((((j / n) | 0) + 1) % this.chains) * n + (j % n)
    const m = inBox(this.capBox, ci, g, j, o)
      ? chordGap(this.capP, ci * 6, k, g, j, o, this.hitGoal)
      : Infinity
    return (this.allowedMid[q] = Math.min(k.pad, m - EPS))
  }

  private substep(a: number) {
    const { x, xp, g, gPrev, grav, elastic, drag, damp, slackK, reachLim } = this
    const h2 = SUBSTEP * SUBSTEP
    const b = 1 - a
    // the turn frame at this substep (the spin interpolated through the frame)
    const F = turnFrame(this.spinPrev * b + this.spin * a, this.axis, this.F)
    const f0 = F[0]
    const f2 = F[2]
    const f3 = F[3]
    const f8 = F[8]
    const f10 = F[10]
    const f11 = F[11]
    // goal j (interpolated through the frame) into the turn frame → gp
    const gp = this.tmp
    const goalAt = (j: number) => {
      const px = gPrev[j] * b + g[j] * a
      const pz = gPrev[j + 2] * b + g[j + 2] * a
      gp[0] = f0 * px + f2 * pz + f3
      gp[1] = gPrev[j + 1] * b + g[j + 1] * a
      gp[2] = f8 * px + f10 * pz + f11
    }
    const NC = this.caps.length
    for (let q = 0; q < NC * 6; q += 3) {
      const px = this.capPrev[q] * b + this.capP[q] * a
      const pz = this.capPrev[q + 2] * b + this.capP[q + 2] * a
      this.capT[q] = f0 * px + f2 * pz + f3
      this.capT[q + 1] = this.capPrev[q + 1] * b + this.capP[q + 1] * a
      this.capT[q + 2] = f8 * px + f10 * pz + f11
    }
    if (NC) capsuleBoxes(this.capT, this.caps, this.capBoxT)
    const n = this.joints
    for (let c = 0; c < this.chains; c++) {
      const j0 = c * n * 3
      // the root rides its goal (kinematic)
      goalAt(j0)
      let gpx = gp[0]
      let gpy = gp[1]
      let gpz = gp[2]
      xp[j0] = x[j0]
      xp[j0 + 1] = x[j0 + 1]
      xp[j0 + 2] = x[j0 + 2]
      x[j0] = gpx
      x[j0 + 1] = gpy
      x[j0 + 2] = gpz
      for (let i = 1; i < n; i++) {
        const jj = c * n + i
        const j = jj * 3
        const p = j - 3
        goalAt(j)
        // the posed segment (turn frame)
        const sx = gp[0] - gpx
        const sy = gp[1] - gpy
        const sz = gp[2] - gpz
        gpx = gp[0]
        gpy = gp[1]
        gpz = gp[2]
        const L = len3(sx, sy, sz)
        // inertia: the parent's motion this substep + this joint's own motion
        // relative to it (internally damped), all slowed by the air
        const ka = 1 - drag[jj]
        const kd = 1 - damp[jj]
        let px = x[j]
        let py = x[j + 1]
        let pz = x[j + 2]
        const ux = x[p] - xp[p]
        const uy = x[p + 1] - xp[p + 1]
        const uz = x[p + 2] - xp[p + 2]
        // the tilt's gravity, turned into the frame (y is untouched by a yaw)
        const grx = f0 * grav[j] + f2 * grav[j + 2]
        const grz = f8 * grav[j] + f10 * grav[j + 2]
        const nx = px + (ux + (px - xp[j] - ux) * kd) * ka + grx * h2
        const ny = py + (uy + (py - xp[j + 1] - uy) * kd) * ka + grav[j + 1] * h2
        const nz = pz + (uz + (pz - xp[j + 2] - uz) * kd) * ka + grz * h2
        xp[j] = px
        xp[j + 1] = py
        xp[j + 2] = pz
        px = nx
        py = ny
        pz = nz
        // elastic pull toward the posed segment hung from the simulated parent
        const tx = x[p] + sx
        const ty = x[p + 1] + sy
        const tz = x[p + 2] + sz
        const e = elastic[jj]
        px += (tx - px) * e
        py += (ty - py) * e
        pz += (tz - pz) * e
        // slack
        const ox = px - tx
        const oy = py - ty
        const oz = pz - tz
        const od = len3(ox, oy, oz)
        const sl = slackK[jj] * L
        if (od > sl) {
          const f = sl / od
          px = tx + ox * f
          py = ty + oy * f
          pz = tz + oz * f
        }
        // reach: never further from the goal than the garment allows
        const qx = px - gpx
        const qy = py - gpy
        const qz = pz - gpz
        const qd = len3(qx, qy, qz)
        const rl = reachLim[jj]
        if (qd > rl) {
          const f = rl / qd
          px = gpx + qx * f
          py = gpy + qy * f
          pz = gpz + qz * f
        }
        // the segment's length from its parent
        const ex = px - x[p]
        const ey = py - x[p + 1]
        const ez = pz - x[p + 2]
        const el = len3(ex, ey, ez)
        if (el > 1e-9) {
          const f = L / el
          px = x[p] + ex * f
          py = x[p + 1] + ey * f
          pz = x[p + 2] + ez * f
        }
        x[j] = px
        x[j + 1] = py
        x[j + 2] = pz
        // the legs last: a joint never ends a substep inside one (a second
        // pass when pushed: thigh and calf overlap round the knee)
        if (NC && this.collide(jj)) this.collide(jj)
      }
    }
    // the cloth BETWEEN the chains: each chord kept out of the limbs too
    // (at its closest approach, both ends pushed), or it cuts through a calf
    // mid-swing
    if (NC) {
      for (let c = 0; c < this.chains; c++)
        for (let i = 1; i < n; i++) this.collideChord(c * n + i, ((c + 1) % this.chains) * n + i)
    }
  }

  /** Push the chord j–k out of the limbs where it comes closest (both ends). */
  private collideChord(j: number, k: number) {
    const x = this.x
    const NC = this.caps.length
    const h = this.hit
    for (let ci = 0; ci < NC; ci++) {
      if (!inBox(this.capBoxT, ci, x, j, k)) continue
      const gap = chordGap(this.capT, ci * 6, this.caps[ci], x, j, k, h)
      // (beyond the pad: clear whatever the goal's margin)
      if (gap >= this.caps[ci].pad) continue
      const push = this.allowedChordAt(j, ci) - gap
      if (!(push > 0)) continue
      // least motion that moves the closest point out by `push`
      const s = h[0]
      const w0 = (1 - s) / ((1 - s) * (1 - s) + s * s)
      const w1 = s / ((1 - s) * (1 - s) + s * s)
      for (let r = 0; r < 3; r++) {
        x[j * 3 + r] += h[1 + r] * push * w0
        x[k * 3 + r] += h[1 + r] * push * w1
      }
      this.contacts++
    }
  }

  /** chordGap's contact: [s along the chord, outward normal xyz] (the goal's apart). */
  private hit = new Float32Array(4)
  private hitGoal = new Float32Array(4)

  /** Push joint j out of the legs; true when it moved. */
  private collide(j: number) {
    const x = this.x
    const NC = this.caps.length
    const P = this.capT
    let hit = false
    for (let ci = 0; ci < NC; ci++) {
      if (!inBox(this.capBoxT, ci, x, j, j)) continue
      const k = this.caps[ci]
      const o = ci * 6
      const ax = P[o]
      const ay = P[o + 1]
      const az = P[o + 2]
      const abx = P[o + 3] - ax
      const aby = P[o + 4] - ay
      const abz = P[o + 5] - az
      const px = x[j * 3] - ax
      const py = x[j * 3 + 1] - ay
      const pz = x[j * 3 + 2] - az
      const t = (px * abx + py * aby + pz * abz) / (abx * abx + aby * aby + abz * abz || 1)
      if (t < 0 || t > 1) continue
      const qx = px - abx * t
      const qy = py - aby * t
      const qz = pz - abz * t
      const d = len3(qx, qy, qz)
      const r = k.ra + (k.rb - k.ra) * t
      if (d >= r + k.pad || d < 1e-6) continue
      const keep = r + this.allowedAt(j, ci)
      if (d >= keep) continue
      const f = keep / d
      x[j * 3] = ax + abx * t + qx * f
      x[j * 3 + 1] = ay + aby * t + qy * f
      x[j * 3 + 2] = az + abz * t + qz * f
      hit = true
      this.contacts++
    }
    return hit
  }

  /** Bone skin matrices: pins = goal blend; segments = swing × goal blend. */
  private output() {
    const { x, g, xr } = this
    const n = this.joints
    const J = this.chains * n
    framePoints(turnFrameInverse(this.spin, this.axis, this.F), x, xr, J)
    let dev = 0
    for (let i = 0; i < J; i++) {
      const o = i * 3
      if (i % n === 0) {
        // (the roots are their goals; spare them the round trip's rounding)
        xr[o] = g[o]
        xr[o + 1] = g[o + 1]
        xr[o + 2] = g[o + 2]
        continue
      }
      dev = Math.max(dev, len3(xr[o] - g[o], xr[o + 1] - g[o + 1], xr[o + 2] - g[o + 2]))
    }
    this.maxDev = dev
    const BG = this.boneGoal
    const O = this.out
    const D = this.tmp
    const swing = dev > 1e-5
    for (let c = 0; c < this.chains; c++) {
      for (let k = 0; k < n; k++) {
        const id = c * n + k
        blend(this.mats, BG, id, O, id * 12)
        if (k === 0 || !swing) continue
        segmentTransform(g, xr, (c * n + k - 1) * 3, D, 0)
        premul(D, O, id * 12)
      }
    }
  }

  /** The simulated joints in rig space (tests / debugging). */
  get positions(): Float32Array {
    return this.xr
  }

  /** The goal joints of the last step (rig space). */
  get goalPositions(): Float32Array {
    return this.g
  }

  /** Posed capsule ends (rig space, a then b, 6 per capsule) — tests. */
  get capsules(): Float32Array {
    return this.capP
  }

  /** The margin over capsule `ci`'s surface joint `j` may come to this frame (tests). */
  allowedMargin(j: number, ci: number) {
    return this.allowedAt(j, ci)
  }

  /** ...and its chord to the next chain round (tests). */
  allowedChordMargin(j: number, ci: number) {
    return this.allowedChordAt(j, ci)
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
/** (PERF: Math.hypot is several times slower in V8.) */
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

/** Sparse rows of slot weights (CSR). */
interface Sparse {
  start: Int32Array
  slot: Int32Array
  w: Float32Array
}

/** Dense rows × NS → sparse (exact zeros dropped). */
function sparse(W: Float32Array, rows: number, NS: number): Sparse {
  const start = new Int32Array(rows + 1)
  const slot: number[] = []
  const w: number[] = []
  for (let r = 0; r < rows; r++) {
    start[r] = slot.length
    for (let s = 0; s < NS; s++) {
      const v = W[r * NS + s]
      if (Math.abs(v) < 1e-9) continue
      slot.push(s)
      w.push(v)
    }
  }
  start[rows] = slot.length
  return { start, slot: Int32Array.from(slot), w: Float32Array.from(w) }
}

/** Σ_s w[s] · M[s] over row r's slots (3×4 each) → out at o. */
function blend(M: Float32Array, W: Sparse, r: number, out: Float32Array, o: number) {
  out.fill(0, o, o + 12)
  for (let q = W.start[r]; q < W.start[r + 1]; q++) {
    const w = W.w[q]
    const m = W.slot[q] * 12
    for (let e = 0; e < 12; e++) out[o + e] += M[m + e] * w
  }
}

/** p (V3) through the 3×4 at M[o] → out at oo. */
function xform(M: Float32Array, o: number, p: V3, out: Float32Array, oo: number) {
  for (let r = 0; r < 3; r++)
    out[oo + r] =
      M[o + r * 4] * p[0] + M[o + r * 4 + 1] * p[1] + M[o + r * 4 + 2] * p[2] + M[o + r * 4 + 3]
}

/** M[o] ← D · M[o] (3×4 affine, D at 0), column by column. */
function premul(D: Float32Array, M: Float32Array, o: number) {
  for (let c = 0; c < 4; c++) {
    const m0 = M[o + c]
    const m1 = M[o + 4 + c]
    const m2 = M[o + 8 + c]
    const t = c === 3 ? 1 : 0
    M[o + c] = D[0] * m0 + D[1] * m1 + D[2] * m2 + D[3] * t
    M[o + 4 + c] = D[4] * m0 + D[5] * m1 + D[6] * m2 + D[7] * t
    M[o + 8 + c] = D[8] * m0 + D[9] * m1 + D[10] * m2 + D[11] * t
  }
}

/**
 * An AABB round each capsule (ends ± its larger radius + its pad + a little):
 * a point outside is further than the pad from the surface.
 */
function capsuleBoxes(P: Float32Array, caps: ClothCapsule[], out: Float32Array) {
  for (let ci = 0; ci < caps.length; ci++) {
    const k = caps[ci]
    const r = Math.max(k.ra, k.rb) + Math.max(0, k.pad) + 0.02
    for (let c = 0; c < 3; c++) {
      const a = P[ci * 6 + c]
      const b = P[ci * 6 + 3 + c]
      out[ci * 6 + c] = Math.min(a, b) - r
      out[ci * 6 + 3 + c] = Math.max(a, b) + r
    }
  }
  return out
}

/** Whether the segment p[j] → p[k] (or the point, j = k) can touch box ci. */
function inBox(box: Float32Array, ci: number, p: Float32Array, j: number, k: number) {
  const o = ci * 6
  for (let c = 0; c < 3; c++) {
    const a = p[j * 3 + c]
    const b = p[k * 3 + c]
    if (Math.max(a, b) < box[o + c] || Math.min(a, b) > box[o + 3 + c]) return false
  }
  return true
}

/** A point's margin over a capsule's (tapered) surface; Infinity past the ends. */
function capsuleGap(P: Float32Array, o: number, k: ClothCapsule, x: number, y: number, z: number) {
  const ax = P[o]
  const ay = P[o + 1]
  const az = P[o + 2]
  const abx = P[o + 3] - ax
  const aby = P[o + 4] - ay
  const abz = P[o + 5] - az
  const px = x - ax
  const py = y - ay
  const pz = z - az
  const t = (px * abx + py * aby + pz * abz) / (abx * abx + aby * aby + abz * abz || 1)
  if (t < 0 || t > 1) return Infinity
  const d = len3(px - abx * t, py - aby * t, pz - abz * t)
  return d - (k.ra + (k.rb - k.ra) * t)
}

/**
 * The chord p[j] → p[k]'s closest approach to a capsule's axis (segment to
 * segment, Ericson's RTCD 5.1.9): its margin over the tapered surface there
 * (Infinity when it is closest past either end of the axis: the cylinder
 * only, as for the joints), and in `hit` the chord parameter + outward normal.
 */
function chordGap(
  P: Float32Array,
  o: number,
  k: ClothCapsule,
  p: Float32Array,
  j: number,
  q: number,
  hit: Float32Array
) {
  const ax = P[o]
  const ay = P[o + 1]
  const az = P[o + 2]
  const ex = P[o + 3] - ax
  const ey = P[o + 4] - ay
  const ez = P[o + 5] - az
  const p0x = p[j * 3]
  const p0y = p[j * 3 + 1]
  const p0z = p[j * 3 + 2]
  const dx = p[q * 3] - p0x
  const dy = p[q * 3 + 1] - p0y
  const dz = p[q * 3 + 2] - p0z
  const rx = p0x - ax
  const ry = p0y - ay
  const rz = p0z - az
  const A = dx * dx + dy * dy + dz * dz
  const E = ex * ex + ey * ey + ez * ez || 1
  const Fv = ex * rx + ey * ry + ez * rz
  const Cv = dx * rx + dy * ry + dz * rz
  const Bv = dx * ex + dy * ey + dz * ez
  const den = A * E - Bv * Bv
  let s = den > 1e-12 ? Math.min(1, Math.max(0, (Bv * Fv - Cv * E) / den)) : 0
  let t = (Bv * s + Fv) / E
  if (t < 0 || t > 1) return Infinity
  // (t inside: s is already the closest for it)
  s = A > 1e-12 ? Math.min(1, Math.max(0, (t * Bv - Cv) / A)) : 0
  t = (Bv * s + Fv) / E
  if (t < 0 || t > 1) return Infinity
  const nx = rx + dx * s - ex * t
  const ny = ry + dy * s - ey * t
  const nz = rz + dz * s - ez * t
  const d = len3(nx, ny, nz)
  if (d < 1e-6) return Infinity
  hit[0] = s
  hit[1] = nx / d
  hit[2] = ny / d
  hit[3] = nz / d
  return d - (k.ra + (k.rb - k.ra) * t)
}

/**
 * The rigid transform taking the goal segment (g[j] → g[j+1]) onto the
 * simulated one (x[j] → x[j+1]): the shortest-arc rotation between their
 * directions, about the goal joint, then onto the simulated joint (a copy of
 * hairDynamics' — that module is the hair agent's).
 */
function segmentTransform(g: Float32Array, x: Float32Array, j: number, T: Float32Array, o: number) {
  let ux = g[j + 3] - g[j]
  let uy = g[j + 4] - g[j + 1]
  let uz = g[j + 5] - g[j + 2]
  let vx = x[j + 3] - x[j]
  let vy = x[j + 4] - x[j + 1]
  let vz = x[j + 5] - x[j + 2]
  const ul = len3(ux, uy, uz) || 1
  const vl = len3(vx, vy, vz) || 1
  ux /= ul
  uy /= ul
  uz /= ul
  vx /= vl
  vy /= vl
  vz /= vl
  const d = ux * vx + uy * vy + uz * vz
  let qx: number
  let qy: number
  let qz: number
  let qw: number
  if (d < -0.999999) {
    let ax = 0
    let ay = -uz
    let az = uy
    if (Math.hypot(ay, az) < 1e-6) {
      ax = uz
      ay = 0
      az = -ux
    }
    const al = len3(ax, ay, az)
    qx = ax / al
    qy = ay / al
    qz = az / al
    qw = 0
  } else {
    qx = uy * vz - uz * vy
    qy = uz * vx - ux * vz
    qz = ux * vy - uy * vx
    qw = 1 + d
    const ql = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
    qx /= ql
    qy /= ql
    qz /= ql
    qw /= ql
  }
  const r00 = 1 - 2 * (qy * qy + qz * qz)
  const r01 = 2 * (qx * qy - qz * qw)
  const r02 = 2 * (qx * qz + qy * qw)
  const r10 = 2 * (qx * qy + qz * qw)
  const r11 = 1 - 2 * (qx * qx + qz * qz)
  const r12 = 2 * (qy * qz - qx * qw)
  const r20 = 2 * (qx * qz - qy * qw)
  const r21 = 2 * (qy * qz + qx * qw)
  const r22 = 1 - 2 * (qx * qx + qy * qy)
  const gx = g[j]
  const gy = g[j + 1]
  const gz = g[j + 2]
  T[o] = r00
  T[o + 1] = r01
  T[o + 2] = r02
  T[o + 3] = x[j] - (r00 * gx + r01 * gy + r02 * gz)
  T[o + 4] = r10
  T[o + 5] = r11
  T[o + 6] = r12
  T[o + 7] = x[j + 1] - (r10 * gx + r11 * gy + r12 * gz)
  T[o + 8] = r20
  T[o + 9] = r21
  T[o + 10] = r22
  T[o + 11] = x[j + 2] - (r20 * gx + r21 * gy + r22 * gz)
}

/** 3×4 identity row-major per slot (the rest pose; tests, a stage with no rig). */
export function identitySlots(slots: number) {
  const m = new Float32Array(slots * 12)
  for (let s = 0; s < slots; s++) {
    m[s * 12] = 1
    m[s * 12 + 5] = 1
    m[s * 12 + 10] = 1
  }
  return m
}
