// Hair bones, part 2: the spring-bone solver that swings hairRig.ts's chains
// (the games' way: VRM SpringBone / Unity Dynamic Bone / UE AnimDynamics).
//
// Every joint has a GOAL: its rest position skinned exactly as the hair shader
// skins the scalp (head → neck02 → spine01 blended by height — so at rest the
// goal IS the posed hair and nothing moves while nothing moves). Per fixed
// 1/120 s substep, root to tip:
//   - verlet inertia with air drag, plus internal damping of each joint's
//     velocity relative to its parent (no whip: the chain swings as a lock);
//   - an elastic pull toward the posed segment hung from the SIMULATED parent
//     (Dynamic Bone's rest shape: the chain keeps its groomed shape and lags
//     link by link, so the tips trail furthest);
//   - a little gravity — only the part the pose turns away from straight
//     down (the groom already hangs the hair: rest must not sag);
//   - slack: never further than a fraction of a segment from that target;
//   - the segment's rest length from its parent (the root joint is pinned);
//   - colliders posed by the bones (skull hull, neck, chest/back hull,
//     shoulders), fitted to the GOAL every frame: a joint may always come as
//     close as its posed goal is (the proxies are crude, and the skinned pose
//     is what the hair looked like before it had bones) — they only stop a
//     swing from going deeper.
// A goal that jumps (> TELEPORT in one frame) resets the chains.
//
// DRAPE: hair resting on the shoulders, chest or back is held by gravity and
// contact, not by its groomed shape. Each hanging chain is DRAPED from the
// first joint whose rest lies within DRAPE_NEAR of a body collider (torso,
// shoulders, neck) down. Untouched — and through idle life (breathing, sway)
// — a chain stays on its groom (rest is a fixed point). Once the figure has
// really moved it (a joint DRAPE_FROM off its goal: a turn, a pose change, a
// brisk head turn) the chain is RELEASED for good (until a reset / regrow),
// handing over in DRAPE_HANDOVER: its draped joints keep only DRAPE_KEEP of
// the pull toward the groom, hang by real gravity (DRAPE_G), may sway
// DRAPE_SLACK segments off their posed direction (free, but they can't wrap
// round the body), slow in the air (DRAPE_DRAG) and slide on the colliders
// with friction (static DRAPE_MU_S: they stay put where they come to rest;
// kinetic DRAPE_MU_K) — a lock pushed off the shoulder falls off it and
// rests where gravity and the body leave it. The crown above stays stiff:
// the hairstyle keeps its shape.
//
// Output, per segment, a rig-space 3×4 (row-major) taking the POSED (goal)
// segment onto the simulated one; hairMaterial's hairBones() applies it to
// the already-skinned points, so identity = exactly the body skinning.
//
// Pure: Float32Arrays, decimetres, rig space; no THREE. Deterministic.
// Tests: tests/human3dHairBones.test.js

import { hullRadius, type Hull, type V3 } from './hairGroom'
import { frameMats, framePoints } from './springFrame'

/** How a hairstyle moves. Per-substep values (SUBSTEP), interpolated root → tip. */
export interface HairFeel {
  /** Pull toward the posed shape per substep (0..1). */
  elastic: [number, number]
  /** Velocity lost per substep to the air (0..1): slows the whole swing. */
  drag: [number, number]
  /**
   * Velocity RELATIVE to the parent joint lost per substep (0..1): the hair's
   * internal friction. Without it the one-way springs resonate link to link
   * and the tips whip.
   */
  damp: [number, number]
  /** Max sway off the posed shape per joint, × its segment length. */
  slack: [number, number]
  /** Gravity's pull (dm/s²) toward hanging where the pose tilts the hair. */
  gravity: number
}

/** Bone slots read per frame: rig-space skin matrices (rest → posed), 3×4 row-major. */
export const SLOT = { head: 0, neck: 1, chest: 2, shoulderL: 3, shoulderR: 4 } as const
export const SLOTS = 5

export type HairCollider =
  | { kind: 'hull'; slot: number; hull: Hull; pad: number }
  | { kind: 'ellipsoid'; slot: number; c: V3; r: V3; pad: number }
  /** A flat-ended cylinder (the neck), a → b. */
  | { kind: 'cylinder'; slot: number; a: V3; b: V3; r: number; pad: number }

/** The chain layout (a HairRig satisfies it). */
export interface ChainSet {
  /** Per chain: 1 = a face lock (fringe: `faceFeel`), 2 = a loop (`loopFeel`), else hanging hair. */
  kind?: Uint8Array
  chains: number
  joints: number
  segments: number
  start: Int32Array
  len: Int32Array
  seg0: Int32Array
  rest: Float32Array
}

/** Fixed substep (s). */
export const SUBSTEP = 1 / 120
/** Substeps per frame at most (a hitch drops the rest of its time). */
const MAX_STEPS = 4
/** A goal moving further than this (dm) in one frame resets the chains. */
const TELEPORT = 3
/** Clearance kept below a joint's goal clearance (dm): the pose is never pushed. */
const EPS = 0.004
/** Drape: rest within this (dm) of a body collider = resting on it. */
const DRAPE_NEAR = 0.2
/** ...released once any joint of its chain is this far (dm) off its goal, over DRAPE_HANDOVER s. */
const DRAPE_FROM = 0.15
const DRAPE_HANDOVER = 0.3
/** Gravity on draped hair (dm/s²; a little under g: hair's own stiffness). */
const DRAPE_G = 80
/** The groom's pull left on draped hair (fraction). */
const DRAPE_KEEP = 0.15
/** Friction on the body: static (sticks below μ·push), kinetic. */
const DRAPE_MU_S = 0.3
const DRAPE_MU_K = 0.2
/** Extra sway (× segment length) draped hair may take off its posed segment: free, but it can't wrap round the body. */
const DRAPE_SLACK = 0.4
/** Extra air drag per substep on draped hair (it comes to rest). */
const DRAPE_DRAG = 0.04
/** Segments per texture row (3 texels each) — hairMaterial's hairSeg() matches. */
export const SEGS_PER_ROW = 128

export class HairDynamics {
  readonly chains: number
  readonly joints: number
  readonly segments: number
  /**
   * Per segment (+ an identity pad), 12 floats: a rig-space 3×4 row-major
   * (goal → simulated). Laid out as texture rows of SEGS_PER_ROW segments
   * (3 RGBA texels each), so this array IS the texture data.
   */
  readonly transforms: Float32Array<ArrayBuffer>
  readonly texWidth = SEGS_PER_ROW * 3
  readonly texHeight: number
  /** Last frame's largest joint offset from its goal (dm). */
  maxDev = 0

  private start: Int32Array
  private len: Int32Array
  private seg0: Int32Array
  private rest: Float32Array
  private wBlend: Float32Array
  private x: Float32Array
  private xp: Float32Array
  private g: Float32Array
  private gPrev: Float32Array
  private grav: Float32Array
  private elastic: Float32Array
  private drag: Float32Array
  private damp: Float32Array
  private slackK: Float32Array
  private slack: Float32Array
  private cols: HairCollider[]
  private colMax: Float32Array
  /** Per joint × collider: how close it may come (hull: clearance in dm). */
  private allowed: Float32Array
  /** Per joint × hull: squared distance from its centre beyond which it can't touch. */
  private near: Float32Array
  private colM = new Float32Array(0)
  private colI = new Float32Array(0)
  /** Hull centres, posed (xyz per collider). */
  private colC = new Float32Array(0)
  private headY: number
  private neckY: number
  /** Per joint: its feel's gravity (dm/s²). */
  private gravity: Float32Array
  /** Per joint: how much it rests on the body (0 = crown / free, 1 = draped). */
  readonly drape: Float32Array
  /** Per chain: released from its groom (0..1, only ever grows until a reset). */
  readonly release: Float32Array
  /** Per collider: whether it's the body (drape contact). */
  private colBody = new Uint8Array(0)
  private acc = 0
  private fresh = true
  private rebase = false
  private identity = true

  constructor(
    set: ChainSet,
    opts: {
      feel: HairFeel
      /** Face locks' feel (chains of kind 1); default FACE_FEEL. */
      faceFeel?: HairFeel
      /** Loops' feel (chains of kind 2); default LOOP_FEEL. */
      loopFeel?: HairFeel
      colliders?: HairCollider[]
      headY: number
      neckY: number
    }
  ) {
    this.chains = set.chains
    this.joints = set.joints
    this.segments = set.segments
    this.start = set.start
    this.len = set.len
    this.seg0 = set.seg0
    this.headY = opts.headY
    this.neckY = opts.neckY
    const J = set.joints
    this.gravity = new Float32Array(J)
    this.rest = Float32Array.from(set.rest)
    this.wBlend = new Float32Array(J * 3)
    this.x = new Float32Array(J * 3)
    this.xp = new Float32Array(J * 3)
    this.g = new Float32Array(J * 3)
    this.gPrev = new Float32Array(J * 3)
    this.grav = new Float32Array(J * 3)
    this.elastic = new Float32Array(J)
    this.drag = new Float32Array(J)
    this.damp = new Float32Array(J)
    this.slackK = new Float32Array(J)
    this.slack = new Float32Array(J)
    this.drape = new Float32Array(J)
    this.release = new Float32Array(set.chains)
    this.kind = set.kind ? Uint8Array.from(set.kind) : new Uint8Array(set.chains)
    for (let c = 0; c < set.chains; c++) {
      const kind = set.kind?.[c] || 0
      const f =
        kind === 1
          ? opts.faceFeel || FACE_FEEL
          : kind === 2
            ? opts.loopFeel || LOOP_FEEL
            : opts.feel
      const n = set.len[c]
      for (let i = 0; i < n; i++) {
        const t = i / Math.max(1, n - 1)
        const j = set.start[c] + i
        this.elastic[j] = f.elastic[0] + (f.elastic[1] - f.elastic[0]) * t
        this.drag[j] = f.drag[0] + (f.drag[1] - f.drag[0]) * t
        this.damp[j] = f.damp[0] + (f.damp[1] - f.damp[0]) * t
        this.slackK[j] = f.slack[0] + (f.slack[1] - f.slack[0]) * t
        this.gravity[j] = f.gravity
      }
    }
    this.cols = opts.colliders || []
    this.colMax = new Float32Array(this.cols.length)
    this.colBody = new Uint8Array(this.cols.length)
    this.cols.forEach((k, i) => {
      if (k.kind === 'hull') {
        let m = 0
        for (let q = 0; q < k.hull.r.length; q++) m = Math.max(m, k.hull.r[q])
        this.colMax[i] = m
      }
      this.colBody[i] = k.slot === SLOT.head ? 0 : 1
    })
    this.allowed = new Float32Array(J * this.cols.length)
    this.near = new Float32Array(J * this.cols.length)
    const segRows = Math.ceil((set.segments + 1) / SEGS_PER_ROW)
    this.texHeight = Math.max(1, segRows)
    this.transforms = new Float32Array(this.texHeight * SEGS_PER_ROW * 12)
    for (let s = 0; s < this.texHeight * SEGS_PER_ROW; s++) setIdentity(this.transforms, s * 12)
    this.setRest(this.rest)
  }

  /**
   * New rest joints (a live reshape carried the chains along): blend weights,
   * segment slack and collider clearances follow; `shift` translates the rest
   * colliders. The simulated state keeps its offsets from the goals.
   */
  setRest(rest: Float32Array, shift?: V3) {
    if (rest !== this.rest) this.rest.set(rest)
    const J = this.joints
    const R = this.rest
    if (shift && (shift[0] || shift[1] || shift[2])) {
      this.cols = this.cols.map((k) => shiftCollider(k, shift))
    }
    for (let j = 0; j < J; j++) {
      const y = R[j * 3 + 1]
      let wh = 1
      let wn = 0
      let wc = 0
      // the shader's scalp blend (above head + 0.2 the roots ride the head)
      if (y < this.headY + 0.2) {
        wh = clamp01((y - this.neckY) / (this.headY + 0.2 - this.neckY))
        wc = clamp01((this.neckY - y) / 1.2)
        wn = Math.max(0, 1 - wh - wc)
      }
      this.wBlend[j * 3] = wh
      this.wBlend[j * 3 + 1] = wn
      this.wBlend[j * 3 + 2] = wc
    }
    for (let c = 0; c < this.chains; c++) {
      for (let i = 1; i < this.len[c]; i++) {
        const j = this.start[c] + i
        const L = len3(
          R[j * 3] - R[j * 3 - 3],
          R[j * 3 + 1] - R[j * 3 - 2],
          R[j * 3 + 2] - R[j * 3 - 1]
        )
        this.slack[j] = this.slackK[j] * L
      }
    }
    this.fitDrape()
    if (!this.fresh) this.rebase = true
  }

  /**
   * Which joints rest on the body: per hanging chain, from the first joint
   * whose rest lies within DRAPE_NEAR of a body collider down (its parent
   * half way), in the colliders' rest frames.
   */
  private fitDrape() {
    const R = this.rest
    const q = this.tmp
    this.drape.fill(0)
    for (let c = 0; c < this.chains; c++) {
      if (this.kind[c] !== 0) continue
      const j0 = this.start[c]
      const n = this.len[c]
      let i0 = -1
      for (let i = 1; i < n && i0 < 0; i++) {
        const j = j0 + i
        q[0] = R[j * 3]
        q[1] = R[j * 3 + 1]
        q[2] = R[j * 3 + 2]
        for (let ci = 0; ci < this.cols.length; ci++) {
          if (!this.colBody[ci]) continue
          if (bodyClearance(this.cols[ci], q) < DRAPE_NEAR) {
            i0 = i
            break
          }
        }
      }
      if (i0 < 0) continue
      for (let i = i0; i < n; i++) this.drape[j0 + i] = 1
      if (i0 > 1) this.drape[j0 + i0 - 1] = 0.5
    }
  }

  /** Per chain: 1 = a face lock, 2 = a loop, 0 = hanging hair. */
  private kind: Uint8Array

  /** Snap every chain onto its goal on the next step (an instant pose / jump). */
  reset() {
    this.fresh = true
    this.release.fill(0)
  }

  /**
   * Advance by `dt` seconds against the posed bones (`mats`: SLOTS × 12, rest →
   * posed rig-space 3×4 row-major). `frame` (springFrame.ts `turnFrame`): the
   * world → turn-frame 3×4 the chains integrate in (the user spinning the
   * figure: inertia makes them lag and flare); the output stays in world.
   * Returns true when `transforms` changed.
   */
  step(dt: number, mats: Float32Array, frame?: Float32Array | null): boolean {
    const J = this.joints
    if (!J) return false
    let M = mats
    this.framed = !!frame
    if (frame) {
      if (this.matsF.length !== mats.length) this.matsF = new Float32Array(mats.length)
      M = frameMats(frame, mats, this.matsF, Math.floor(mats.length / 12))
      invert34(frame, 0, this.frameInv, 0)
    }
    this.goals(M)
    this.colliderFrames(M)
    this.fitColliders()
    const { x, xp, g, gPrev } = this
    if (!this.fresh) {
      // a teleport (the figure jumped, a pose snapped): start over there
      let jump = 0
      for (let j = 0; j < J * 3; j += 3)
        jump = Math.max(
          jump,
          len3(g[j] - gPrev[j], g[j + 1] - gPrev[j + 1], g[j + 2] - gPrev[j + 2])
        )
      if (jump > TELEPORT) this.fresh = true
    }
    if (this.fresh) {
      this.fresh = false
      this.rebase = false
      this.acc = 0
      x.set(g)
      xp.set(g)
      gPrev.set(g)
    } else if (this.rebase) {
      // the rest moved under the chains (a reshape): keep their offsets
      this.rebase = false
      for (let i = 0; i < J * 3; i++) {
        const d = g[i] - gPrev[i]
        x[i] += d
        xp[i] += d
      }
      gPrev.set(g)
    }
    this.acc += Math.max(0, dt)
    let n = Math.floor(this.acc / SUBSTEP + 1e-3)
    if (n > MAX_STEPS) {
      n = MAX_STEPS
      this.acc = 0
    } else this.acc = Math.max(0, this.acc - n * SUBSTEP)
    // (a released chain hands over from its groom to gravity in DRAPE_HANDOVER)
    for (let c = 0; c < this.chains; c++)
      if (this.release[c] > 0 && this.release[c] < 1)
        this.release[c] = Math.min(1, this.release[c] + (n * SUBSTEP) / DRAPE_HANDOVER)
    for (let s = 0; s < n; s++) this.substep((s + 1) / n)
    gPrev.set(g)
    return this.output()
  }

  /** Goals: the rest joints skinned as the shader skins the scalp. */
  private goals(M: Float32Array) {
    const J = this.joints
    const R = this.rest
    const W = this.wBlend
    const g = this.g
    const grav = this.grav
    for (let j = 0; j < J; j++) {
      const G = this.gravity[j]
      const wh = W[j * 3]
      const wn = W[j * 3 + 1]
      const wc = W[j * 3 + 2]
      const x = R[j * 3]
      const y = R[j * 3 + 1]
      const z = R[j * 3 + 2]
      let dx = 0
      let dy = 0
      let dz = 0
      for (let r = 0; r < 3; r++) {
        const o = r * 4
        const m0 = M[o] * wh + M[12 + o] * wn + M[24 + o] * wc
        const m1 = M[o + 1] * wh + M[13 + o] * wn + M[25 + o] * wc
        const m2 = M[o + 2] * wh + M[14 + o] * wn + M[26 + o] * wc
        const m3 = M[o + 3] * wh + M[15 + o] * wn + M[27 + o] * wc
        g[j * 3 + r] = m0 * x + m1 * y + m2 * z + m3
        // the pose's "down" here: −(column 1)
        if (r === 0) dx = -m1
        else if (r === 1) dy = -m1
        else dz = -m1
      }
      const dl = len3(dx, dy, dz) || 1
      // gravity: only what the pose turned away from hanging straight down
      grav[j * 3] = G * (0 - dx / dl)
      grav[j * 3 + 1] = G * (-1 - dy / dl)
      grav[j * 3 + 2] = G * (0 - dz / dl)
    }
  }

  private colliderFrames(M: Float32Array) {
    const NC = this.cols.length
    if (this.colM.length !== NC * 12) {
      this.colM = new Float32Array(NC * 12)
      this.colI = new Float32Array(NC * 12)
    }
    if (this.colC.length !== NC * 3) this.colC = new Float32Array(NC * 3)
    for (let ci = 0; ci < NC; ci++) {
      const k = this.cols[ci]
      const s = k.slot * 12
      this.colM.set(M.subarray(s, s + 12), ci * 12)
      invert34(M, s, this.colI, ci * 12)
      if (k.kind === 'hull') {
        const c = k.hull.c
        for (let r = 0; r < 3; r++)
          this.colC[ci * 3 + r] =
            M[s + r * 4] * c[0] +
            M[s + r * 4 + 1] * c[1] +
            M[s + r * 4 + 2] * c[2] +
            M[s + r * 4 + 3]
      }
    }
  }

  /**
   * Per joint + collider, once a frame: how close it may come — never closer
   * than its goal is (a hull: the goal's clearance in its own direction, then
   * a squared radius past which the joint can't touch it this frame).
   */
  private fitColliders() {
    const NC = this.cols.length
    const g = this.g
    const I = this.colI
    const q = this.tmp
    for (let ci = 0; ci < NC; ci++) {
      const k = this.cols[ci]
      const o = ci * 12
      for (let j = 0; j < this.joints; j++) {
        const gx = g[j * 3]
        const gy = g[j * 3 + 1]
        const gz = g[j * 3 + 2]
        q[0] = I[o] * gx + I[o + 1] * gy + I[o + 2] * gz + I[o + 3]
        q[1] = I[o + 4] * gx + I[o + 5] * gy + I[o + 6] * gz + I[o + 7]
        q[2] = I[o + 8] * gx + I[o + 9] * gy + I[o + 10] * gz + I[o + 11]
        if (k.kind !== 'hull') {
          this.allowed[j * NC + ci] = colliderAllowed(k, clearance(k, q, 0))
          continue
        }
        const c = k.hull.c
        const ux = q[0] - c[0]
        const uy = q[1] - c[1]
        const uz = q[2] - c[2]
        const dg = len3(ux, uy, uz)
        const rg = dg > 1e-6 ? hullRadius(k.hull, ux / dg, uy / dg, uz / dg) : 0
        const al = rg > 0 ? Math.min(k.pad, dg - rg - EPS) : k.pad
        this.allowed[j * NC + ci] = al
        // (a joint further out than the hull's largest radius can't touch it
        // — a bound from the GOAL's direction let a fling that swept long
        // hair from the back round to the flank sink into the wider torso)
        const reach = this.colMax[ci] + Math.max(k.pad, al) + 0.05
        this.near[j * NC + ci] = reach * reach
      }
    }
  }

  private tmp = new Float32Array(3)

  private substep(a: number) {
    const { x, xp, g, gPrev, grav, elastic, drag, damp, slack } = this
    const h2 = SUBSTEP * SUBSTEP
    const b = 1 - a
    for (let c = 0; c < this.chains; c++) {
      const j0 = this.start[c]
      const n = this.len[c]
      const rel = this.release[c]
      // the root rides its goal (kinematic)
      for (let r = 0; r < 3; r++) {
        const q = j0 * 3 + r
        xp[q] = x[q]
        x[q] = gPrev[q] * b + g[q] * a
      }
      for (let i = 1; i < n; i++) {
        const j = (j0 + i) * 3
        const p = j - 3
        // posed segment (interpolated through the frame)
        const sx = (gPrev[j] - gPrev[p]) * b + (g[j] - g[p]) * a
        const sy = (gPrev[j + 1] - gPrev[p + 1]) * b + (g[j + 1] - g[p + 1]) * a
        const sz = (gPrev[j + 2] - gPrev[p + 2]) * b + (g[j + 2] - g[p + 2]) * a
        const L = len3(sx, sy, sz)
        // inertia: the parent's motion this substep + this joint's own
        // motion relative to it (internally damped), all slowed by the air
        // (draped + released: more air drag — a rope comes to rest)
        const dr = rel * this.drape[j / 3]
        const ka = 1 - drag[j / 3] - dr * DRAPE_DRAG
        const kd = 1 - damp[j / 3]
        let px = x[j]
        let py = x[j + 1]
        let pz = x[j + 2]
        const ux = x[p] - xp[p]
        const uy = x[p + 1] - xp[p + 1]
        const uz = x[p + 2] - xp[p + 2]
        // (draped + released: real gravity instead of the pose's tilt only)
        const gk = 1 - dr
        const nx = px + (ux + (px - xp[j] - ux) * kd) * ka + grav[j] * gk * h2
        const ny =
          py + (uy + (py - xp[j + 1] - uy) * kd) * ka + (grav[j + 1] * gk - DRAPE_G * dr) * h2
        const nz = pz + (uz + (pz - xp[j + 2] - uz) * kd) * ka + grav[j + 2] * gk * h2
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
        const e = elastic[j / 3] * (1 - dr * (1 - DRAPE_KEEP))
        px += (tx - px) * e
        py += (ty - py) * e
        pz += (tz - pz) * e
        // slack
        const ox = px - tx
        const oy = py - ty
        const oz = pz - tz
        const od = len3(ox, oy, oz)
        const sl = slack[j / 3] + dr * DRAPE_SLACK * L
        if (od > sl) {
          const f = sl / od
          px = tx + ox * f
          py = ty + oy * f
          pz = tz + oz * f
        }
        x[j] = px
        x[j + 1] = py
        x[j + 2] = pz
        // the segment's length from its parent
        const ex = x[j] - x[p]
        const ey = x[j + 1] - x[p + 1]
        const ez = x[j + 2] - x[p + 2]
        const el = len3(ex, ey, ez)
        if (el > 1e-9) {
          const f = L / el
          x[j] = x[p] + ex * f
          x[j + 1] = x[p + 1] + ey * f
          x[j + 2] = x[p + 2] + ez * f
        }
        // colliders last: a joint never ends a substep inside one (the
        // stretch it may leave is taken back by the next substep's length)
        if (this.cols.length) this.collide(j / 3, dr)
      }
    }
  }

  /**
   * Out of every collider. `dr` (0..1): how draped + released the joint is —
   * it then slides on the body with friction.
   */
  private collide(j: number, dr: number) {
    const x = this.x
    const bx = x[j * 3]
    const by = x[j * 3 + 1]
    const bz = x[j * 3 + 2]
    if (!this.project(j) || dr <= 0) return
    // resting on the body: friction. Stuck = back where the substep began
    // (re-projected only if the body moved into it — sticking to the
    // projected point instead creeps outward, as a hull pushes radially)
    if (this.friction(j, x[j * 3] - bx, x[j * 3 + 1] - by, x[j * 3 + 2] - bz, dr)) {
      x[j * 3] = this.xp[j * 3]
      x[j * 3 + 1] = this.xp[j * 3 + 1]
      x[j * 3 + 2] = this.xp[j * 3 + 2]
      this.project(j)
    }
  }

  /** Push joint j out of every collider; true when a body collider pushed it. */
  private project(j: number): boolean {
    const x = this.x
    const NC = this.cols.length
    const I = this.colI
    const M = this.colM
    let body = false
    for (let ci = 0; ci < NC; ci++) {
      const al = this.allowed[j * NC + ci]
      const k = this.cols[ci]
      const o = ci * 12
      if (k.kind === 'hull') {
        // radially out of the hull (posed: centre colC, directions turned
        // into its rest frame for the lookup)
        const C = this.colC
        const dx = x[j * 3] - C[ci * 3]
        const dy = x[j * 3 + 1] - C[ci * 3 + 1]
        const dz = x[j * 3 + 2] - C[ci * 3 + 2]
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 >= this.near[j * NC + ci] || d2 < 1e-12) continue
        const d = Math.sqrt(d2)
        const r = hullRadius(
          k.hull,
          (I[o] * dx + I[o + 1] * dy + I[o + 2] * dz) / d,
          (I[o + 4] * dx + I[o + 5] * dy + I[o + 6] * dz) / d,
          (I[o + 8] * dx + I[o + 9] * dy + I[o + 10] * dz) / d
        )
        const keep = r + al
        if (r <= 0 || d >= keep) continue
        const f = keep / d
        x[j * 3] = C[ci * 3] + dx * f
        x[j * 3 + 1] = C[ci * 3 + 1] + dy * f
        x[j * 3 + 2] = C[ci * 3 + 2] + dz * f
        if (this.colBody[ci]) body = true
        continue
      }
      const px = x[j * 3]
      const py = x[j * 3 + 1]
      const pz = x[j * 3 + 2]
      // into the collider's rest frame
      let rx = I[o] * px + I[o + 1] * py + I[o + 2] * pz + I[o + 3]
      let ry = I[o + 4] * px + I[o + 5] * py + I[o + 6] * pz + I[o + 7]
      let rz = I[o + 8] * px + I[o + 9] * py + I[o + 10] * pz + I[o + 11]
      if (k.kind === 'ellipsoid') {
        const ex = (rx - k.c[0]) / k.r[0]
        const ey = (ry - k.c[1]) / k.r[1]
        const ez = (rz - k.c[2]) / k.r[2]
        const e = len3(ex, ey, ez)
        // (al: the allowed scaled radius)
        if (e >= al || e < 1e-6) continue
        const f = al / e
        rx = k.c[0] + (rx - k.c[0]) * f
        ry = k.c[1] + (ry - k.c[1]) * f
        rz = k.c[2] + (rz - k.c[2]) * f
      } else {
        const abx = k.b[0] - k.a[0]
        const aby = k.b[1] - k.a[1]
        const abz = k.b[2] - k.a[2]
        const t =
          ((rx - k.a[0]) * abx + (ry - k.a[1]) * aby + (rz - k.a[2]) * abz) /
          (abx * abx + aby * aby + abz * abz || 1)
        if (t < 0 || t > 1) continue
        const qx = k.a[0] + abx * t
        const qy = k.a[1] + aby * t
        const qz = k.a[2] + abz * t
        const dx = rx - qx
        const dy = ry - qy
        const dz = rz - qz
        const d = len3(dx, dy, dz)
        // (al: the allowed radius)
        if (d >= al || d < 1e-6) continue
        const f = al / d
        rx = qx + dx * f
        ry = qy + dy * f
        rz = qz + dz * f
      }
      x[j * 3] = M[o] * rx + M[o + 1] * ry + M[o + 2] * rz + M[o + 3]
      x[j * 3 + 1] = M[o + 4] * rx + M[o + 5] * ry + M[o + 6] * rz + M[o + 7]
      x[j * 3 + 2] = M[o + 8] * rx + M[o + 9] * ry + M[o + 10] * rz + M[o + 11]
      if (this.colBody[ci]) body = true
    }
    return body
  }

  /**
   * Friction against the body (position-based): the push out (cx, cy, cz)
   * is the contact normal and its size the normal force; this substep's
   * motion along the surface sticks below μs × push (returns true: the
   * caller puts the joint back), else is slowed by μk.
   */
  private friction(j: number, cx: number, cy: number, cz: number, dr: number): boolean {
    const cl = len3(cx, cy, cz)
    if (cl < 1e-9) return false
    const nx = cx / cl
    const ny = cy / cl
    const nz = cz / cl
    const { x, xp } = this
    const mx = x[j * 3] - xp[j * 3]
    const my = x[j * 3 + 1] - xp[j * 3 + 1]
    const mz = x[j * 3 + 2] - xp[j * 3 + 2]
    const mn = mx * nx + my * ny + mz * nz
    const tx = mx - mn * nx
    const ty = my - mn * ny
    const tz = mz - mn * nz
    const tl = len3(tx, ty, tz)
    if (tl < DRAPE_MU_S * cl && dr > 0.5) return true
    const k = (tl < DRAPE_MU_S * cl ? 1 : Math.min(1, (DRAPE_MU_K * cl) / Math.max(tl, 1e-12))) * dr
    x[j * 3] -= tx * k
    x[j * 3 + 1] -= ty * k
    x[j * 3 + 2] -= tz * k
    return false
  }

  /** Per-segment transforms (goal → simulated); false when nothing changed. */
  private output(): boolean {
    const { x, g } = this
    const T = this.transforms
    let dev = 0
    for (let c = 0; c < this.chains; c++) {
      const j0 = this.start[c] * 3
      x[j0] = g[j0]
      x[j0 + 1] = g[j0 + 1]
      x[j0 + 2] = g[j0 + 2]
    }
    for (let c = 0; c < this.chains; c++) {
      const j0 = this.start[c]
      let dc = 0
      for (let i = j0 * 3; i < (j0 + this.len[c]) * 3; i += 3)
        dc = Math.max(dc, len3(x[i] - g[i], x[i + 1] - g[i + 1], x[i + 2] - g[i + 2]))
      dev = Math.max(dev, dc)
      // moved off its groom: the hair resting on the body is released to
      // gravity for good (a reset / regrow grooms it again)
      if (dc > DRAPE_FROM && this.release[c] === 0) this.release[c] = 1e-3
    }
    this.maxDev = dev
    // (in a turn frame: back to world, where the shader skins)
    let xs = x
    let gs = g
    if (this.framed) {
      if (this.xw.length !== x.length) {
        this.xw = new Float32Array(x.length)
        this.gw = new Float32Array(x.length)
      }
      xs = framePoints(this.frameInv, x, this.xw, this.joints)
      gs = framePoints(this.frameInv, g, this.gw, this.joints)
    }
    if (dev < 1e-6) {
      if (this.identity) return false
      for (let s = 0; s < this.segments; s++) setIdentity(T, s * 12)
      this.identity = true
      return true
    }
    this.identity = false
    for (let c = 0; c < this.chains; c++) {
      const n = this.len[c]
      for (let i = 0; i < n - 1; i++) {
        const j = (this.start[c] + i) * 3
        segmentTransform(gs, xs, j, T, (this.seg0[c] + i) * 12)
      }
    }
    return true
  }

  /** The simulated joints of the last step (world xyz per joint) — tests / debugging. */
  get positions(): Float32Array {
    return this.framed ? this.xw : this.x
  }

  /** The goal joints of the last step (world xyz per joint). */
  get goalPositions(): Float32Array {
    return this.framed ? this.gw : this.g
  }

  // (the turn frame: posed slot matrices in it, and its inverse)
  private framed = false
  private matsF = new Float32Array(0)
  private frameInv = new Float32Array(12)
  private xw = new Float32Array(0)
  private gw = new Float32Array(0)
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
/** (PERF: Math.hypot is several times slower in V8.) */
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

function setIdentity(T: Float32Array, o: number) {
  T.fill(0, o, o + 12)
  T[o] = 1
  T[o + 5] = 1
  T[o + 10] = 1
}

/** 3×4 identity row-major, per slot — the rest pose (tests, a stage with no rig). */
export function identityMats(slots = SLOTS) {
  const m = new Float32Array(slots * 12)
  for (let s = 0; s < slots; s++) setIdentity(m, s * 12)
  return m
}

/** Inverse of a 3×4 affine (row-major) at `o` into `out` at `oo`. */
function invert34(m: Float32Array, o: number, out: Float32Array, oo: number) {
  const a = m[o]
  const b = m[o + 1]
  const c = m[o + 2]
  const d = m[o + 4]
  const e = m[o + 5]
  const f = m[o + 6]
  const g = m[o + 8]
  const h = m[o + 9]
  const i = m[o + 10]
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  const k = Math.abs(det) > 1e-12 ? 1 / det : 0
  const r00 = A * k
  const r01 = -(b * i - c * h) * k
  const r02 = (b * f - c * e) * k
  const r10 = B * k
  const r11 = (a * i - c * g) * k
  const r12 = -(a * f - c * d) * k
  const r20 = C * k
  const r21 = -(a * h - b * g) * k
  const r22 = (a * e - b * d) * k
  const tx = m[o + 3]
  const ty = m[o + 7]
  const tz = m[o + 11]
  out[oo] = r00
  out[oo + 1] = r01
  out[oo + 2] = r02
  out[oo + 3] = -(r00 * tx + r01 * ty + r02 * tz)
  out[oo + 4] = r10
  out[oo + 5] = r11
  out[oo + 6] = r12
  out[oo + 7] = -(r10 * tx + r11 * ty + r12 * tz)
  out[oo + 8] = r20
  out[oo + 9] = r21
  out[oo + 10] = r22
  out[oo + 11] = -(r20 * tx + r21 * ty + r22 * tz)
}

/**
 * The rigid transform taking the goal segment (g[j] → g[j+1]) onto the
 * simulated one (x[j] → x[j+1]): the shortest-arc rotation between their
 * directions, about the goal joint, then onto the simulated joint.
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
    // opposite: half a turn about any perpendicular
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

/**
 * A point's clearance from an ellipsoid (its scaled radius) or a cylinder (its
 * distance from the axis; Infinity beyond the ends), in the collider's rest frame.
 */
function clearance(k: HairCollider, p: Float32Array, o: number): number {
  const x = p[o]
  const y = p[o + 1]
  const z = p[o + 2]
  if (k.kind === 'hull') return Infinity
  if (k.kind === 'ellipsoid') {
    return len3((x - k.c[0]) / k.r[0], (y - k.c[1]) / k.r[1], (z - k.c[2]) / k.r[2])
  }
  const abx = k.b[0] - k.a[0]
  const aby = k.b[1] - k.a[1]
  const abz = k.b[2] - k.a[2]
  const t =
    ((x - k.a[0]) * abx + (y - k.a[1]) * aby + (z - k.a[2]) * abz) /
    (abx * abx + aby * aby + abz * abz || 1)
  if (t < 0 || t > 1) return Infinity
  return len3(x - (k.a[0] + abx * t), y - (k.a[1] + aby * t), z - (k.a[2] + abz * t))
}

/**
 * What a joint may come to (ellipsoid: scaled radius; cylinder: radius) — the
 * collider's padded surface, or its goal's clearance if that sits closer: the
 * pose is never pushed.
 */
function colliderAllowed(k: HairCollider, clear: number): number {
  if (k.kind === 'ellipsoid') {
    const ravg = (k.r[0] + k.r[1] + k.r[2]) / 3
    return Math.max(0, Math.min(1 + k.pad / ravg, clear - EPS / ravg))
  }
  if (k.kind === 'cylinder') return Math.max(0, Math.min(k.r + k.pad, clear - EPS))
  return k.pad
}

/** A point's distance (dm, ≈) outside a collider, in its rest frame. */
function bodyClearance(k: HairCollider, p: Float32Array): number {
  if (k.kind === 'hull') {
    const dx = p[0] - k.hull.c[0]
    const dy = p[1] - k.hull.c[1]
    const dz = p[2] - k.hull.c[2]
    const d = len3(dx, dy, dz)
    if (d < 1e-6) return -Infinity
    const r = hullRadius(k.hull, dx / d, dy / d, dz / d)
    return r > 0 ? d - r : Infinity
  }
  if (k.kind === 'ellipsoid') return (clearance(k, p, 0) - 1) * ((k.r[0] + k.r[1] + k.r[2]) / 3)
  return clearance(k, p, 0) - k.r
}

function shiftCollider(k: HairCollider, s: V3): HairCollider {
  const add = (p: V3): V3 => [p[0] + s[0], p[1] + s[1], p[2] + s[2]]
  if (k.kind === 'hull') return { ...k, hull: { ...k.hull, c: add(k.hull.c) } }
  if (k.kind === 'ellipsoid') return { ...k, c: add(k.c) }
  return { ...k, a: add(k.a), b: add(k.b) }
}

// ── Feel per style ───────────────────────────────────────────────────────────
// (per 1/120 s substep; root → tip)
const F = (
  elastic: [number, number],
  drag: [number, number],
  damp: [number, number],
  slack: [number, number],
  gravity: number
): HairFeel => ({ elastic, drag, damp, slack, gravity })

// Tuned on a synthetic figure (a 35° look aside and back in 0.35 s each): a
// ponytail's tip trails ~7 cm and swings past a few times, settling in ~1.7 s
// (twin tails alike); long hair (mostly riding the back) ~3 cm; a bob ~1.5 cm,
// settled in ~0.4 s; a braid one heavy swing.
const FEELS: Record<string, HairFeel> = {
  // long, straight: soft and heavy — a slow swing, tips trailing
  long: F([0.016, 0.005], [0.012, 0.01], [0.16, 0.13], [0.45, 0.85], 20),
  hime: F([0.016, 0.005], [0.012, 0.01], [0.16, 0.13], [0.45, 0.85], 20),
  'long-wavy': F([0.018, 0.006], [0.012, 0.01], [0.16, 0.13], [0.42, 0.8], 18),
  // curls are springier (they bounce back)
  'curly-long': F([0.026, 0.012], [0.014, 0.012], [0.16, 0.13], [0.35, 0.65], 14),
  shoulder: F([0.022, 0.01], [0.014, 0.012], [0.18, 0.15], [0.35, 0.65], 16),
  // a bob: stiff, a small quick sway
  bob: F([0.035, 0.016], [0.018, 0.016], [0.22, 0.18], [0.25, 0.45], 8),
  // tails: a pendulum from the gather point
  ponytail: F([0.012, 0.005], [0.01, 0.009], [0.13, 0.1], [0.5, 0.9], 22),
  'low-ponytail': F([0.012, 0.005], [0.01, 0.009], [0.13, 0.1], [0.5, 0.9], 22),
  'twin-tails': F([0.014, 0.006], [0.011, 0.01], [0.13, 0.1], [0.5, 0.9], 22),
  // a braid: a heavy rope, damped
  braid: F([0.014, 0.009], [0.016, 0.014], [0.22, 0.2], [0.3, 0.6], 24),
  // 半披发: the loose half falls long and straight down the back
  'half-up': F([0.016, 0.005], [0.012, 0.01], [0.16, 0.13], [0.45, 0.85], 20),
  // 垂鬟分肖髻: the long, flat tail down the back (its side loops swing with
  // LOOP_FEEL — hairRig makes them kind-2 chains)
  'hanging-loops': F([0.015, 0.006], [0.012, 0.01], [0.16, 0.13], [0.42, 0.8], 20)
}

/** Anything else that grows long enough to hang (new styles, long fringes). */
const DEFAULT_FEEL = F([0.022, 0.01], [0.014, 0.012], [0.18, 0.15], [0.35, 0.65], 16)

/**
 * Face locks (fringes, bangs; hairRig kind 1): short, light and springy — a
 * centimetre or so at the tips for a brisk head turn or spin, settled in
 * under half a second.
 */
export const FACE_FEEL = F([0.08, 0.05], [0.025, 0.025], [0.14, 0.12], [0.12, 0.25], 2)

/** Loops (hairRig kind 2: tied back up at both ends — 垂鬟): a stiffer, shorter sway. */
export const LOOP_FEEL = F([0.05, 0.035], [0.02, 0.02], [0.22, 0.2], [0.2, 0.35], 6)

/** Short, set styles that still reach off the head (a long mohawk, an afro): a stiff wobble. */
const STIFF_FEEL = F([0.12, 0.07], [0.03, 0.03], [0.35, 0.3], [0.1, 0.2], 2)
// (the set buns — 束发冠, 双丫髻, 高髻, 堕马髻 — grow no chains; if a long
// setting ever lets a wisp hang, it wobbles stiffly)
const STIFF = new Set([
  'mohawk',
  'afro',
  'pompadour',
  'bun',
  'man-bun',
  'curly-short',
  'topknot',
  'twin-buns',
  'tang-high-bun',
  'side-bun'
])

/** The feel for a hairstyle (curl makes falling hair springier). */
export function hairFeel(style: string, curl = 0): HairFeel {
  if (STIFF.has(style)) return STIFF_FEEL
  const f = FEELS[style] || DEFAULT_FEEL
  if (curl <= 0.3 || style === 'curly-long') return f
  const k = Math.min(1, (curl - 0.3) / 0.6)
  const c = FEELS['curly-long']
  const mix = (a: [number, number], b: [number, number]): [number, number] => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k
  ]
  return F(
    mix(f.elastic, c.elastic),
    mix(f.drag, c.drag),
    mix(f.damp, c.damp),
    mix(f.slack, c.slack),
    f.gravity + (c.gravity - f.gravity) * k
  )
}
