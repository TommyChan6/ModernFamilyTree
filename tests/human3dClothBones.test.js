// Cloth bones for the 3D character's free-hanging garments (skirts, the
// skirts of dresses / gowns / robes): chain building + binding
// (buildClothRig) and the spring-bone solver (ClothDynamics), on a synthetic
// skirt round two synthetic legs. Rig space: decimetres, y up, +z front.
import { describe, it, expect } from 'vitest'
import {
  ClothDynamics,
  SUBSTEP,
  buildClothRig,
  clothRestFrom,
  clothSpecFor,
  fitCapsule,
  identitySlots
} from '../src/renderer/src/components/character/human3d/clothDynamics'

// ── A synthetic skirt: rings from the waist (y 1.2) to the hem (y −6) ───────
const TOP = 1.2
const HEM = -6
const ROOT = 0.3
const RING = 48
const radiusAt = (y) => 1.55 + 0.06 * Math.max(0, ROOT - y)

/** Body bones: 0 pelvis, 1 thigh L, 2 thigh R, 3 shin L, 4 shin R. */
function skirt() {
  const pos = []
  const si = []
  const sw = []
  for (let y = TOP; y >= HEM - 1e-6; y -= 0.2) {
    for (let k = 0; k < RING; k++) {
      const a = (k / RING) * Math.PI * 2
      const r = radiusAt(y)
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r)
      // pelvis above, the legs below (left = +x), thighs → shins round the knee
      const wp = Math.min(1, Math.max(0, (y + 1) / 2))
      const wl = (1 - wp) * (0.5 + 0.42 * Math.sin(a))
      const wr = (1 - wp) * (0.5 - 0.42 * Math.sin(a))
      const shin = Math.min(1, Math.max(0, (-2.5 - y) / 1.5))
      const w = [wp, wl * (1 - shin), wr * (1 - shin), wl * shin, wr * shin]
      const top = w
        .map((v, b) => [b, v])
        .sort((p, q) => q[1] - p[1])
        .slice(0, 4)
      const tot = top.reduce((s, [, v]) => s + v, 0)
      for (const [b, v] of top) {
        si.push(b)
        sw.push(v / tot)
      }
    }
  }
  const P = Float32Array.from(pos)
  return {
    pos: P,
    ref: P,
    skinIndex: Uint16Array.from(si),
    skinWeight: Float32Array.from(sw),
    count: P.length / 3
  }
}

const SPEC = clothSpecFor('long-skirt')
const HIP = { L: [0.9, 0.5, 0], R: [-0.9, 0.5, 0] }
const KNEE = { L: [0.95, -3, 0.1], R: [-0.95, -3, 0.1] }
const ANKLE = { L: [1.0, -6.6, 0], R: [-1.0, -6.6, 0] }

function rigOf(geo = skirt(), spec = SPEC) {
  return buildClothRig({
    ...geo,
    rootY: ROOT,
    hemY: HEM,
    axis: [0, 0],
    chains: spec.chains,
    spacing: spec.spacing,
    extraBones: [1, 2, 3, 4]
  })
}

/** Leg capsules (thigh: hip ← thigh bone, knee ← shin bone; calf: shin). */
function legs(rig) {
  const slot = (b) => Array.from(rig.body).indexOf(b)
  const caps = []
  for (const [s, th, sh] of [
    ['L', 1, 3],
    ['R', 2, 4]
  ]) {
    caps.push({
      a: HIP[s],
      b: KNEE[s],
      ra: 0.62,
      rb: 0.45,
      slotA: slot(th),
      slotB: slot(sh),
      pad: 0.04
    })
    caps.push({
      a: KNEE[s],
      b: ANKLE[s],
      ra: 0.45,
      rb: 0.3,
      slotA: slot(sh),
      slotB: slot(sh),
      pad: 0.04
    })
  }
  return caps
}

/** Body-bone skin matrices (bone index → 3×4 row-major), then gathered into the rig's slots. */
function rotX(deg, pivot) {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  // p' = R (p − pivot) + pivot, R about x
  const [, py, pz] = pivot
  return [1, 0, 0, 0, 0, c, -s, py - (c * py - s * pz), 0, s, c, pz - (s * py + c * pz)]
}
function rotZ(deg, pivot) {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const [px, py] = pivot
  return [c, -s, 0, px - (c * px - s * py), s, c, 0, py - (s * px + c * py), 0, 0, 1, 0]
}
const mul = (A, B) => {
  const o = new Array(12).fill(0)
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++)
      o[r * 4 + c] =
        A[r * 4] * B[c] +
        A[r * 4 + 1] * B[4 + c] +
        A[r * 4 + 2] * B[8 + c] +
        (c === 3 ? A[r * 4 + 3] : 0)
  return o
}
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]

/** A pose: thighs swung (flex, x) and spread (z), knees bent. k ∈ 0..1 blends it in. */
function poseBones(k, o = { flexL: -10, flexR: 6, spreadL: 6, spreadR: -4, kneeL: 20, kneeR: 5 }) {
  const thL = mul(rotZ(o.spreadL * k, HIP.L), rotX(o.flexL * k, HIP.L))
  const thR = mul(rotZ(o.spreadR * k, HIP.R), rotX(o.flexR * k, HIP.R))
  const kneeL = mul(thL, rotX(o.kneeL * k, KNEE.L))
  const kneeR = mul(thR, rotX(o.kneeR * k, KNEE.R))
  return [I, thL, thR, kneeL, kneeR]
}
function slotsOf(rig, bones) {
  const m = new Float32Array(rig.body.length * 12)
  Array.from(rig.body).forEach((b, s) => m.set(bones[b], s * 12))
  return m
}

const apply = (M, o, p) => [
  M[o] * p[0] + M[o + 1] * p[1] + M[o + 2] * p[2] + M[o + 3],
  M[o + 4] * p[0] + M[o + 5] * p[1] + M[o + 6] * p[2] + M[o + 7],
  M[o + 8] * p[0] + M[o + 9] * p[1] + M[o + 10] * p[2] + M[o + 11]
]

/** A vertex skinned by the cloth bones (as the GPU does: Σ w · M_k v). */
function clothSkin(rig, out, geo, v) {
  const p = [geo.pos[v * 3], geo.pos[v * 3 + 1], geo.pos[v * 3 + 2]]
  const r = [0, 0, 0]
  for (let q = 0; q < 4; q++) {
    const w = rig.bindWeight[v * 4 + q]
    if (!w) continue
    const t = apply(out, rig.bindIndex[v * 4 + q] * 12, p)
    for (let c = 0; c < 3; c++) r[c] += t[c] * w
  }
  return r
}
/** ...and by its own body skin (the drape as it was). */
function bodySkin(bones, geo, v) {
  const p = [geo.pos[v * 3], geo.pos[v * 3 + 1], geo.pos[v * 3 + 2]]
  const r = [0, 0, 0]
  for (let q = 0; q < 4; q++) {
    const w = geo.skinWeight[v * 4 + q]
    if (!w) continue
    const t = apply(bones[geo.skinIndex[v * 4 + q]], 0, p)
    for (let c = 0; c < 3; c++) r[c] += t[c] * w
  }
  return r
}

const hemRadius = (dyn, rig) => {
  let s = 0
  for (let c = 0; c < rig.chains; c++) {
    const j = (c * rig.joints + rig.joints - 1) * 3
    s += Math.hypot(dyn.positions[j], dyn.positions[j + 2])
  }
  return s / rig.chains
}

const DT = 1 / 60

describe('cloth bones: which garments', () => {
  it('rigs only the garments that hang free', () => {
    for (const id of [
      'skirt',
      'midi-skirt',
      'long-skirt',
      'dress',
      'gown',
      'robe',
      'ruqun',
      'pleated',
      'a-line',
      'qipao',
      'coat',
      'sleeve'
    ])
      expect(clothSpecFor(id)).not.toBeNull()
    for (const id of ['tee', 'jeans', 'trousers', 'shorts', 'leggings', 'shirt', 'armor', 'none'])
      expect(clothSpecFor(id)).toBeNull()
    // a hem that barely clears the hip line: no chains
    const geo = skirt()
    expect(
      buildClothRig({
        ...geo,
        rootY: ROOT,
        hemY: ROOT - 0.5,
        axis: [0, 0],
        chains: 12,
        spacing: 0.9
      })
    ).toBeNull()
  })

  it('builds radial chains from the hip line to the hem', () => {
    const rig = rigOf()
    expect(rig.chains).toBe(SPEC.chains)
    expect(rig.joints).toBeGreaterThanOrEqual(3)
    expect(rig.bones).toBe(rig.chains * rig.joints)
    for (let c = 0; c < rig.chains; c++) {
      const r0 = c * rig.joints * 3
      const rn = (c * rig.joints + rig.joints - 1) * 3
      expect(rig.rest[r0 + 1]).toBeCloseTo(ROOT, 0)
      expect(rig.rest[rn + 1]).toBeLessThan(HEM + 0.25)
      // on the shell
      for (let j = 0; j < rig.joints; j++) {
        const o = (c * rig.joints + j) * 3
        const r = Math.hypot(rig.rest[o], rig.rest[o + 2])
        expect(Math.abs(r - radiusAt(rig.rest[o + 1]))).toBeLessThan(0.05)
      }
    }
  })
})

describe('cloth bones: binding', () => {
  it('weights sum to 1; above the hip line the body skin stays', () => {
    const geo = skirt()
    const rig = rigOf(geo)
    let bound = 0
    for (let v = 0; v < geo.count; v++) {
      const y = geo.ref[v * 3 + 1]
      if (y >= ROOT) {
        expect(rig.bound[v]).toBe(0)
        continue
      }
      expect(rig.bound[v]).toBe(1)
      bound++
      let s = 0
      for (let q = 0; q < 4; q++) {
        const w = rig.bindWeight[v * 4 + q]
        expect(w).toBeGreaterThanOrEqual(0)
        expect(rig.bindIndex[v * 4 + q]).toBeLessThan(rig.bones)
        s += w
      }
      expect(s).toBeCloseTo(1, 5)
    }
    expect(bound).toBeGreaterThan(geo.count / 2)
    const NS = rig.body.length
    for (const [W, n] of [
      [rig.boneGoal, rig.bones],
      [rig.jointGoal, rig.chains * rig.joints]
    ]) {
      for (let k = 0; k < n; k++) {
        let s = 0
        for (let q = 0; q < NS; q++) s += W[k * NS + q]
        expect(s).toBeCloseTo(1, 4)
      }
    }
  })

  it('rest skinning is the drape: exact at the bind pose, within mm posed', () => {
    const geo = skirt()
    const rig = rigOf(geo)
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel })
    // bind pose
    dyn.step(DT, identitySlots(rig.body.length))
    for (let v = 0; v < geo.count; v += 7) {
      if (!rig.bound[v]) continue
      const p = clothSkin(rig, dyn.out, geo, v)
      for (let c = 0; c < 3; c++) expect(p[c]).toBeCloseTo(geo.pos[v * 3 + c], 5)
    }
    // a pose (thighs swung + spread, a knee bent 20°)
    const bones = poseBones(1)
    const d2 = new ClothDynamics(rig, { feel: SPEC.feel })
    d2.step(DT, slotsOf(rig, bones))
    let max = 0
    let sum = 0
    let n = 0
    for (let v = 0; v < geo.count; v++) {
      if (!rig.bound[v]) continue
      const a = clothSkin(rig, d2.out, geo, v)
      const b = bodySkin(bones, geo, v)
      const e = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      max = Math.max(max, e)
      sum += e
      n++
    }
    // (a strong pose; the app's are milder — measured on the real skirt:
    // relaxed ~0.3 mm mean / 2 mm max)
    expect(sum / n).toBeLessThan(0.01) // < 1 mm on average
    expect(max).toBeLessThan(0.06) // < 6 mm anywhere
  })

  it('a live reshape carries the rest joints along', () => {
    const geo = skirt()
    const rig = rigOf(geo)
    const moved = Float32Array.from(geo.pos, (v, i) => (i % 3 === 0 ? v * 1.1 : v))
    const rest = clothRestFrom(rig, moved)
    for (let j = 0; j < rig.chains * rig.joints; j++) {
      expect(rest[j * 3]).toBeCloseTo(rig.rest[j * 3] * 1.1, 4)
      expect(rest[j * 3 + 1]).toBeCloseTo(rig.rest[j * 3 + 1], 4)
    }
  })
})

describe('cloth bones: dynamics', () => {
  it('rest is a fixed point (and under a constant spin)', () => {
    const rig = rigOf()
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel, colliders: legs(rig) })
    // the body turned a little about y (a weight shift) — no tilt to hang from
    const yaw = [0.98, 0, 0.199, 0.1, 0, 1, 0, 0, -0.199, 0, 0.98, -0.05]
    const mats = slotsOf(rig, [yaw, yaw, yaw, yaw, yaw])
    const turn = { spin: 1.234, axis: [0.1, -0.2] }
    for (let i = 0; i < 300; i++) {
      dyn.step(DT, mats, turn)
      expect(dyn.maxDev).toBeLessThan(1e-5)
    }
    // the bones are exactly their goal blends (no swing)
    const NS = rig.body.length
    for (let k = 0; k < rig.bones; k++) {
      for (let e = 0; e < 12; e++) {
        let s = 0
        for (let q = 0; q < NS; q++) s += rig.boneGoal[k * NS + q] * mats[q * 12 + e]
        expect(dyn.out[k * 12 + e]).toBeCloseTo(s, 5)
      }
    }
  })

  it('posed, it hangs still (gravity only takes up the tilt)', () => {
    const rig = rigOf()
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel, colliders: legs(rig) })
    const mats = slotsOf(rig, poseBones(1))
    const prev = new Float32Array(rig.chains * rig.joints * 3)
    for (let i = 0; i < 300; i++) {
      prev.set(dyn.positions)
      dyn.step(DT, mats)
    }
    let moved = 0
    for (let i = 0; i < prev.length; i++)
      moved = Math.max(moved, Math.abs(dyn.positions[i] - prev[i]))
    expect(moved).toBeLessThan(1e-5)
    // the thighs swung 10° and a knee bent 20°: the hem hangs ~2 mm off the
    // skinned drape
    expect(dyn.maxDev).toBeLessThan(0.03)
  })

  it('a brisk turn flares the hem and trails it; it swings past and settles', () => {
    const rig = rigOf()
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel, colliders: legs(rig) })
    const mats = identitySlots(rig.body.length)
    const turn = { spin: 0, axis: [0, 0] }
    dyn.step(DT, mats, turn)
    const r0 = hemRadius(dyn, rig)
    let peak = 0
    let lag = 0
    // a half turn in 0.5 s (eased), then hold
    const T = 0.5
    for (let t = 0; t <= T + 1e-9; t += DT) {
      const k = t / T
      turn.spin = Math.PI * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)
      dyn.step(DT, mats, turn)
      peak = Math.max(peak, hemRadius(dyn, rig) - r0)
      // trailing: the hem joints sit behind their goals in the turn's sense
      // (the figure turns by −spin in the camera frame → the hem lags at +)
      let s = 0
      for (let c = 0; c < rig.chains; c++) {
        const j = (c * rig.joints + rig.joints - 1) * 3
        const gx = dyn.goalPositions[j]
        const gz = dyn.goalPositions[j + 2]
        const x = dyn.positions[j]
        const z = dyn.positions[j + 2]
        s += Math.atan2(gx * z - gz * x, gx * x + gz * z)
      }
      lag = Math.max(lag, Math.abs(s / rig.chains))
    }
    expect(peak).toBeGreaterThan(0.3) // > 3 cm of flare at the hem
    expect(lag).toBeGreaterThan(0.05) // the hem trails the turn
    // stopping: it swings on, then settles
    let after = 0
    for (let t = 0; t < 0.4; t += DT) {
      dyn.step(DT, mats, turn)
      after = Math.max(after, dyn.maxDev)
    }
    expect(after).toBeGreaterThan(0.1)
    for (let t = 0; t < 4; t += DT) dyn.step(DT, mats, turn)
    expect(dyn.maxDev).toBeLessThan(0.01)
    expect(Math.abs(hemRadius(dyn, rig) - r0)).toBeLessThan(0.01)
  })

  it('a slow orbit (the turntable) barely moves it', () => {
    const rig = rigOf()
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel })
    const mats = identitySlots(rig.body.length)
    const turn = { spin: 0, axis: [0, 0] }
    let dev = 0
    // the turntable (1.2 × 2π/60 rad/s), then a slow 30°/s drag — eased in
    // and out as OrbitControls' damping does
    let rate = 0
    for (const [goal, T] of [
      [0.126, 3],
      [0.52, 3],
      [0, 2]
    ]) {
      for (let t = 0; t < T; t += DT) {
        rate += (goal - rate) * (1 - Math.exp(-DT / 0.25))
        turn.spin += rate * DT
        dyn.step(DT, mats, turn)
        dev = Math.max(dev, dyn.maxDev)
      }
    }
    expect(dev).toBeLessThan(0.04) // < 4 mm
  })

  it('a pose change sways the skirt a little and it settles', () => {
    const rig = rigOf()
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel, colliders: legs(rig) })
    let peak = 0
    const T = 0.6
    const prev = new Float32Array(rig.chains * rig.joints * 3)
    for (let t = 0; t < T + 3; t += DT) {
      const k = Math.min(1, t / T)
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      prev.set(dyn.positions)
      dyn.step(DT, slotsOf(rig, poseBones(e)))
      peak = Math.max(peak, dyn.maxDev)
    }
    expect(peak).toBeGreaterThan(0.05) // it swayed (> 5 mm)
    expect(peak).toBeLessThan(1)
    // settled: still, hanging off the tilted thighs by gravity alone
    let moved = 0
    for (let i = 0; i < prev.length; i++)
      moved = Math.max(moved, Math.abs(dyn.positions[i] - prev[i]))
    expect(moved).toBeLessThan(1e-4)
    expect(dyn.maxDev).toBeLessThan(0.03)
  })

  it('never puts a joint inside a leg (fling + legs moving)', () => {
    const geo = skirt()
    const rig = rigOf(geo)
    const caps = legs(rig)
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel, colliders: caps })
    const turn = { spin: 0, axis: [0, 0] }
    const J = rig.chains * rig.joints
    let contacts = 0
    let worst = Infinity
    let worstChord = Infinity
    for (let f = 0; f < 360; f++) {
      const t = f * DT
      // whip back and forth, the legs striding
      turn.spin = 2.2 * Math.sin(t * 5)
      const k = 0.5 + 0.5 * Math.sin(t * 3)
      const mats = slotsOf(
        rig,
        poseBones(k, { flexL: -25, flexR: 20, spreadL: 10, spreadR: -10, kneeL: 35, kneeR: 10 })
      )
      dyn.step(DT, mats, turn)
      contacts += dyn.contacts
      const P = dyn.capsules
      for (let ci = 0; ci < caps.length; ci++) {
        const k2 = caps[ci]
        const ax = P[ci * 6]
        const ay = P[ci * 6 + 1]
        const az = P[ci * 6 + 2]
        const abx = P[ci * 6 + 3] - ax
        const aby = P[ci * 6 + 4] - ay
        const abz = P[ci * 6 + 5] - az
        for (let j = 0; j < J; j++) {
          if (j % rig.joints === 0) continue
          const px = dyn.positions[j * 3] - ax
          const py = dyn.positions[j * 3 + 1] - ay
          const pz = dyn.positions[j * 3 + 2] - az
          const tt = (px * abx + py * aby + pz * abz) / (abx * abx + aby * aby + abz * abz)
          if (tt < 0 || tt > 1) continue
          const d = Math.hypot(px - abx * tt, py - aby * tt, pz - abz * tt)
          const gap = d - (k2.ra + (k2.rb - k2.ra) * tt) - dyn.allowedMargin(j, ci)
          worst = Math.min(worst, gap)
          // the cloth between this chain and the next round
          const o = ((Math.floor(j / rig.joints) + 1) % rig.chains) * rig.joints + (j % rig.joints)
          const mx = (dyn.positions[j * 3] + dyn.positions[o * 3]) / 2 - ax
          const my = (dyn.positions[j * 3 + 1] + dyn.positions[o * 3 + 1]) / 2 - ay
          const mz = (dyn.positions[j * 3 + 2] + dyn.positions[o * 3 + 2]) / 2 - az
          const tm = (mx * abx + my * aby + mz * abz) / (abx * abx + aby * aby + abz * abz)
          if (tm < 0 || tm > 1) continue
          const dm = Math.hypot(mx - abx * tm, my - aby * tm, mz - abz * tm)
          const gm = dm - (k2.ra + (k2.rb - k2.ra) * tm) - dyn.allowedChordMargin(j, ci)
          worstChord = Math.min(worstChord, gm)
        }
      }
    }
    expect(contacts).toBeGreaterThan(0) // the legs did stop the cloth
    // (a push out of one leg or the next chain's chord can leave a hair)
    expect(worst).toBeGreaterThan(-0.003)
    expect(worstChord).toBeGreaterThan(-0.003)
  })

  it('is deterministic', () => {
    const run = () => {
      const rig = rigOf()
      const dyn = new ClothDynamics(rig, { feel: SPEC.feel, colliders: legs(rig) })
      const turn = { spin: 0, axis: [0, 0] }
      for (let f = 0; f < 120; f++) {
        turn.spin = Math.min(Math.PI, f * 0.06)
        dyn.step(DT, slotsOf(rig, poseBones(Math.min(1, f / 40))), turn)
      }
      return {
        out: Array.from(dyn.out),
        bind: Array.from(rig.bindWeight),
        goal: Array.from(rig.boneGoal)
      }
    }
    expect(run()).toEqual(run())
  })

  it('fits a limb capsule from surface points', () => {
    const pts = []
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const r = 0.6 + (0.4 - 0.6) * t
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2
        pts.push(Math.cos(a) * r, -t * 4, Math.sin(a) * r)
      }
    }
    const { ra, rb } = fitCapsule(pts, [0, 0, 0], [0, -4, 0])
    expect(ra).toBeGreaterThan(0.5)
    expect(ra).toBeLessThan(0.62)
    expect(rb).toBeGreaterThan(0.38)
    expect(rb).toBeLessThan(0.48)
  })

  it('substeps at a fixed 1/120 s', () => {
    expect(SUBSTEP).toBeCloseTo(1 / 120, 9)
  })
})

describe('cloth bones: a garment baked hanging in a pose (restDown)', () => {
  // the skirt rigged as if it were a sleeve baked in a pose where its slots
  // are all turned 35° about z: that pose's plumb line, carried back to rest
  const R = rotZ(35, [0, 0.3, 0])
  const restDownFor = (rig) => {
    const J = rig.chains * rig.joints
    const out = new Float32Array(J * 3)
    for (let j = 0; j < J; j++) {
      // Rᵀ · (0, −1, 0)
      const v = [-R[4], -R[5], -R[6]]
      const l = Math.hypot(...v)
      out.set([v[0] / l, v[1] / l, v[2] / l], j * 3)
    }
    return out
  }
  it('is a fixed point in the pose it was baked in, and re-hangs when the pose changes', () => {
    const rig = rigOf()
    const mats = slotsOf(rig, [R, R, R, R, R])
    const dyn = new ClothDynamics(rig, { feel: SPEC.feel, restDown: restDownFor(rig) })
    for (let i = 0; i < 200; i++) {
      dyn.step(DT, mats)
      expect(dyn.maxDev).toBeLessThan(1e-5)
    }
    // without the plumb line the same pose reads as a 35° tilt: gravity pulls
    const plain = new ClothDynamics(rig, { feel: SPEC.feel })
    for (let i = 0; i < 200; i++) plain.step(DT, mats)
    expect(plain.maxDev).toBeGreaterThan(0.01)
    // back in the rest pose, the baked garment re-hangs under gravity
    const id = identitySlots(rig.body.length)
    for (let i = 0; i < 300; i++) dyn.step(DT, id)
    expect(dyn.maxDev).toBeGreaterThan(0.01)
  })
})

describe('cloth bones on the real human: hanfu wide sleeves', () => {
  it('rig both sleeves, rest still in their pose, fling on a turn and settle', async () => {
    const THREE = await import('three')
    const { readFileSync } = await import('fs')
    const { gunzipSync } = await import('zlib')
    const H = '../src/renderer/src/components/character/human3d/'
    const { parseHumanAsset } = await import(H + 'humanAsset')
    const { HumanBody } = await import(H + 'HumanBody')
    const { Wardrobe } = await import(H + 'wardrobe')
    const { shapeTargetWeights } = await import(H + 'catalog')
    const { POSE_BY_ID, poseOps, poseQuaternions } = await import(H + 'poses')
    const { defaultModel3D } = await import('../src/shared/character3d')
    const raw = gunzipSync(
      readFileSync('src/renderer/src/components/character/human3d/assets/human3d.bin')
    )
    const asset = parseHumanAsset(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
    const body = new HumanBody(asset, { default: new THREE.MeshBasicMaterial() })
    const st = defaultModel3D()
    Object.assign(st.body, { gender: 0.95, age: 27 })
    st.outfit.top = 'robe'
    st.pose = 'relaxed'
    body.setShape(shapeTargetWeights(st))
    // pose the rig as the stage would
    const dirs = new Map()
    for (const b of asset.bones) {
      const d = body
        .jointPos(b.tail, new THREE.Vector3())
        .sub(body.jointPos(b.head, new THREE.Vector3()))
      if (d.lengthSq() > 1e-10) dirs.set(b.name, d.normalize())
    }
    const q = poseQuaternions(poseOps(POSE_BY_ID.get('relaxed')), (n) => dirs.get(n) || null)
    for (const bone of body.bones) bone.quaternion.copy(q.get(bone.name) || new THREE.Quaternion())
    body.root.updateMatrixWorld(true)
    const w = new Wardrobe(body)
    w.setState(st)
    const rigs = w.clothRigs
    expect(rigs.has('sleeve.L')).toBe(true)
    expect(rigs.has('sleeve.R')).toBe(true)
    const L = rigs.get('sleeve.L').dyn
    const turn = { spin: 0, axis: [0, 0] }
    // still: draped for this very pose
    for (let i = 0; i < 120; i++) w.simulate(DT, turn)
    expect(L.maxDev).toBeLessThan(0.02)
    // a brisk half turn: the sleeves fling out, then swing back and settle
    let peak = 0
    for (let t = 0; t <= 0.6; t += DT) {
      const k = t / 0.6
      turn.spin = Math.PI * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)
      w.simulate(DT, turn)
      peak = Math.max(peak, L.maxDev)
    }
    expect(peak).toBeGreaterThan(0.2)
    for (let t = 0; t < 4; t += DT) w.simulate(DT, turn)
    expect(L.maxDev).toBeLessThan(0.03)
    w.dispose()
  }, 120000)
})
