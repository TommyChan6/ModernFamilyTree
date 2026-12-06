// Hair bones: spring-bone chains for hair that hangs free (hairRig.ts) and
// their solver (hairDynamics.ts), incl. face locks (fringes), loops, and the
// TURN frame the user's orbit drag spins them in (springFrame.ts). The grooms
// come from the real scalpStrand on a synthetic head (a sphere hull), neck and
// torso at real scale (dm).
import { describe, it, expect } from 'vitest'
import {
  buildHull,
  hullRadius,
  resample,
  rng
} from '../src/renderer/src/components/character/human3d/hairGroom'
import {
  HAIR_STYLE_BY_ID,
  scalpStrand
} from '../src/renderer/src/components/character/human3d/hairStyles'
import { buildHairRig } from '../src/renderer/src/components/character/human3d/hairRig'
import {
  HairDynamics,
  SLOT,
  SLOTS,
  hairFeel,
  identityMats
} from '../src/renderer/src/components/character/human3d/hairDynamics'
import {
  TURN,
  advanceTurn,
  cameraAzimuth,
  createTurn,
  framePoints,
  turnFrame,
  turnFrameInverse
} from '../src/renderer/src/components/character/human3d/springFrame'

// ── A synthetic figure (rig space, decimetres) ──────────────────────────────
function sphereHull(c, r, n = 7000) {
  const pts = []
  for (let i = 0; i < n; i++) {
    const u = (i * 0.618034) % 1
    const v = ((i * 0.7548776) % 1) * 2 - 1
    const s = Math.sqrt(1 - v * v)
    pts.push(
      c[0] + Math.cos(u * Math.PI * 2) * s * r[0],
      c[1] + v * r[1],
      c[2] + Math.sin(u * Math.PI * 2) * s * r[2]
    )
  }
  return buildHull(c, new Float32Array(pts), Math.max(...r) * 1.2)
}
const HEAD_C = [0, 16, 0]
const HEAD = sphereHull(HEAD_C, [0.78, 0.95, 0.95])
// (the trunk up to the base of the neck, as HairSystem builds it — not around the neck)
const TORSO = sphereHull([0, 11.3, -0.05], [1.55, 2.4, 1.0])
const frame = {
  c: HEAD_C,
  rx: 0.75,
  ry: 0.62,
  rz: 0.95,
  eyeY: 15.38,
  browY: 15.56,
  chinY: 14.3,
  mouthY: 14.65,
  shoulderY: 14.0 - 0.45,
  chestY: 12.05,
  earX: 0.8,
  shoulderX: 1.75,
  shoulderZ: -0.1
}
const neck = { kind: 'capsule', a: [0, 13.9, -0.1], b: [0, 15.1, -0.1], r: 0.5 }
const shoulders = [1, -1].map((s) => ({
  kind: 'ellipsoid',
  c: [s * 1.5, 13.6, -0.1],
  r: [0.38, 0.48, 0.54]
}))
const COL = { hull: HEAD, torso: TORSO, torsoPad: 0.03, parts: [neck, ...shoulders] }
const HEAD_Y = 14.9
const NECK_Y = 14.1
const hp = { length: 0.5, volume: 0.5, curl: 0.1, frizz: 0.15, part: 0.4, fringe: 'none' }

/** Scalp roots on the head sphere (a hairline lower at the back than the front). */
function scalpRoots(n) {
  const out = []
  for (let i = 0; out.length < n && i < n * 6; i++) {
    const u = (i * 0.618034) % 1
    const v = ((i * 0.7548776) % 1) * 2 - 1
    const s = Math.sqrt(1 - v * v)
    const d = [Math.cos(u * Math.PI * 2) * s, v, Math.sin(u * Math.PI * 2) * s]
    const front = d[2]
    if (d[1] < 0.15 + 0.45 * front - 0.25 * Math.abs(d[0])) continue
    const p = [HEAD_C[0] + d[0] * 0.78, HEAD_C[1] + d[1] * 0.95, HEAD_C[2] + d[2] * 0.95]
    out.push({ p, n: d, u: 1, v: 0, tag: 0 })
  }
  return out
}
const ROOTS = scalpRoots(700)

const cache = new Map()
/** A groomed scalp batch for a style (as HairSystem resamples it). */
function groom(style, params = hp) {
  const key = style + JSON.stringify(params)
  if (cache.has(key)) return cache.get(key)
  const info = HAIR_STYLE_BY_ID.get(style)
  const R = rng(1337)
  const paths = []
  for (const root of ROOTS) {
    const path = scalpStrand(style, root, frame, params, COL, R, (root.p[0] * 7.1 + root.p[1]) % 1)
    if (path && path.length >= 6) paths.push(path)
  }
  const P = info.points
  const pts = new Float32Array(paths.length * P * 3)
  paths.forEach((p, i) => resample(p, P, pts, i * P * 3))
  const b = { pts, count: paths.length, points: P }
  cache.set(key, b)
  return b
}
const rigOf = (style, params) => buildHairRig({ ...groom(style, params), head: HEAD })

const colliders = () => [
  { kind: 'hull', slot: SLOT.head, hull: HEAD, pad: 0.03 },
  { kind: 'hull', slot: SLOT.chest, hull: TORSO, pad: 0.04 },
  { kind: 'cylinder', slot: SLOT.neck, a: neck.a, b: neck.b, r: neck.r, pad: 0.03 },
  { kind: 'ellipsoid', slot: SLOT.shoulderL, ...shoulders[0], pad: 0.03 },
  { kind: 'ellipsoid', slot: SLOT.shoulderR, ...shoulders[1], pad: 0.03 }
]
const dynOf = (rig, style) =>
  new HairDynamics(rig, {
    feel: hairFeel(style),
    colliders: colliders(),
    headY: HEAD_Y,
    neckY: NECK_Y
  })

// ── Pose matrices (rig-space 3×4 row-major per slot) ────────────────────────
/** Rotation (yaw about y, then pitch about x) about a pivot, as a 3×4. */
function rot34(yaw, pitch, pivot) {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  // R = Ry · Rx
  const R = [
    [cy, sy * sp, sy * cp],
    [0, cp, -sp],
    [-sy, cy * sp, cy * cp]
  ]
  const m = new Float32Array(12)
  for (let r = 0; r < 3; r++) {
    m[r * 4] = R[r][0]
    m[r * 4 + 1] = R[r][1]
    m[r * 4 + 2] = R[r][2]
    m[r * 4 + 3] = pivot[r] - (R[r][0] * pivot[0] + R[r][1] * pivot[1] + R[r][2] * pivot[2])
  }
  return m
}
/** A head turn: the head fully, the upper neck partly (as the gaze does). */
function headTurn(yaw, pitch = 0) {
  const m = identityMats()
  m.set(rot34(yaw, pitch, [0, NECK_Y + 0.4, -0.1]), SLOT.head * 12)
  m.set(rot34(yaw * 0.4, pitch * 0.4, [0, NECK_Y, -0.1]), SLOT.neck * 12)
  return m
}
/** The upper body leaning (chest + everything above it). */
function lean(pitch) {
  const m = identityMats()
  const piv = [0, 10.5, 0]
  for (const s of [SLOT.head, SLOT.neck, SLOT.chest, SLOT.shoulderL, SLOT.shoulderR])
    m.set(rot34(0, pitch, piv), s * 12)
  return m
}
const run = (dyn, seconds, mats, fps = 60) => {
  for (let t = 0; t < seconds; t += 1 / fps)
    dyn.step(1 / fps, typeof mats === 'function' ? mats(t) : mats)
}
const maxIdentityError = (T, segments) => {
  let e = 0
  for (let s = 0; s < segments; s++)
    for (let i = 0; i < 12; i++) {
      const id = i === 0 || i === 5 || i === 10 ? 1 : 0
      e = Math.max(e, Math.abs(T[s * 12 + i] - id))
    }
  return e
}
/** The tip joint of every chain. */
const tips = (rig) => Array.from(rig.start, (s, c) => s + rig.len[c] - 1)
/**
 * Settled after a motion: chains that don't rest on the body are back on
 * their groom; draped ones (released to gravity) lie still wherever they fell.
 */
function expectSettled(dyn, rig, key) {
  let back = 0
  for (let c = 0; c < rig.chains; c++) {
    let draped = false
    for (let i = 0; i < rig.len[c]; i++) if (dyn.drape[rig.start[c] + i] > 0) draped = true
    if (draped) continue
    for (let i = 0; i < rig.len[c]; i++) {
      const j = (rig.start[c] + i) * 3
      const x = dyn.positions
      const g = dyn.goalPositions
      back = Math.max(back, Math.hypot(x[j] - g[j], x[j + 1] - g[j + 1], x[j + 2] - g[j + 2]))
    }
  }
  expect(back, key).toBeLessThan(2e-3)
  const a = Float32Array.from(dyn.positions)
  run(dyn, 0.5, identityMats())
  let still = 0
  for (let i = 0; i < a.length; i++) still = Math.max(still, Math.abs(a[i] - dyn.positions[i]))
  expect(still, key).toBeLessThan(1e-3)
}

// ── Chains ───────────────────────────────────────────────────────────────────
describe('Hair bones: chains', () => {
  it('gives short cuts, buns and standing styles no bones', () => {
    for (const style of [
      'buzz',
      'crew',
      'side-part',
      'slick-back',
      'undercut',
      'pixie',
      'messy',
      'two-block',
      'pompadour',
      'curly-short',
      'bun',
      'man-bun',
      'mohawk',
      'afro',
      // the set Chinese updos (束发冠, 双丫髻, 高髻, 堕马髻)
      'topknot',
      'twin-buns',
      'tang-high-bun',
      'side-bun'
    ]) {
      // (a mohawk or an afro at full length reaches well off the head, but
      // stands: it holds itself up)
      const long = style === 'mohawk' || style === 'afro'
      const rig = rigOf(style, long ? { ...hp, length: 1 } : hp)
      expect(rig.chains, style).toBe(0)
      expect(
        rig.bind.every((v, i) => i % 4 !== 3 || v === 0),
        style
      ).toBe(true)
    }
  })

  it('gives hanging hair chains sized to it', () => {
    const counts = {}
    for (const style of [
      'long',
      'long-wavy',
      'shoulder',
      'bob',
      'ponytail',
      'low-ponytail',
      'twin-tails',
      'braid',
      'half-up'
    ]) {
      const rig = rigOf(style)
      counts[style] = rig.chains
      expect(rig.chains, style).toBeGreaterThan(0)
      for (let c = 0; c < rig.chains; c++) {
        expect(rig.len[c]).toBeGreaterThanOrEqual(4)
        expect(rig.len[c]).toBeLessThanOrEqual(12)
      }
    }
    // a sheet around the back vs bundles
    expect(counts.long).toBeGreaterThanOrEqual(8)
    expect(counts.ponytail).toBeLessThanOrEqual(8)
    expect(counts.braid).toBeLessThanOrEqual(4)
    expect(counts['twin-tails']).toBeGreaterThanOrEqual(2)
    expect(counts.long).toBeGreaterThan(counts.ponytail)
    // (半披发: the loose half is long hair down the back)
    expect(counts['half-up']).toBeGreaterThanOrEqual(6)
  })

  it('binds only what leaves the head, ramping up and never dropping', () => {
    const b = groom('long')
    const rig = rigOf('long')
    const P = b.points
    let bound = 0
    for (let s = 0; s < b.count; s++) {
      let last = 0
      for (let k = 0; k < P; k++) {
        const q = (s * P + k) * 4
        const w = rig.bind[q + 3]
        expect(w).toBeGreaterThanOrEqual(0)
        expect(w).toBeLessThanOrEqual(1)
        // weight of chain A in 0..1 (B gets the rest)
        expect(rig.bind[q + 2]).toBeGreaterThanOrEqual(0)
        expect(rig.bind[q + 2]).toBeLessThanOrEqual(1)
        expect(w).toBeGreaterThanOrEqual(last - 1e-6)
        last = w
      }
      // roots are rigid
      expect(rig.bind[s * P * 4 + 3]).toBe(0)
      if (last > 0) bound++
    }
    expect(bound).toBe(rig.bound)
    expect(bound).toBeGreaterThan(b.count * 0.5)
    // chain coordinates stay on their chain
    const segOwner = new Int32Array(rig.segments)
    for (let c = 0; c < rig.chains; c++)
      for (let i = 0; i < rig.len[c] - 1; i++) segOwner[rig.seg0[c] + i] = c
    for (let q = 0; q < rig.bind.length; q += 4) {
      if (rig.bind[q + 3] <= 0) continue
      for (const v of [rig.bind[q], rig.bind[q + 1]]) {
        const i = Math.floor(v)
        expect(i).toBeGreaterThanOrEqual(0)
        expect(i).toBeLessThan(rig.segments)
        if (v - i > 1e-4) expect(segOwner[i + 1]).toBe(segOwner[i])
      }
    }
  })

  it('keeps points lying on the head rigid', () => {
    const b = groom('ponytail')
    const rig = rigOf('ponytail')
    const P = b.points
    for (let s = 0; s < b.count; s++)
      for (let k = 0; k < P; k++) {
        const o = (s * P + k) * 3
        const dx = b.pts[o] - HEAD_C[0]
        const dy = b.pts[o + 1] - HEAD_C[1]
        const dz = b.pts[o + 2] - HEAD_C[2]
        // well inside the 2 cm band over the head ellipsoid: never bound
        const e = Math.hypot(dx / 0.78, dy / 0.95, dz / 0.95)
        if (e < 1.08) expect(rig.bind[(s * P + k) * 4 + 3]).toBe(0)
      }
  })

  it('is deterministic', () => {
    const a = rigOf('long-wavy')
    const b = buildHairRig({ ...groom('long-wavy'), head: HEAD })
    expect(b.rest).toEqual(a.rest)
    expect(b.bind).toEqual(a.bind)
    expect(b.members).toEqual(a.members)
  })

  it('builds a rig quickly', () => {
    // ~2.4k long cards, as the high-quality scalp
    const b = groom('long')
    const reps = Math.ceil(2400 / b.count)
    const P = b.points
    const pts = new Float32Array(b.count * reps * P * 3)
    for (let r = 0; r < reps; r++) pts.set(b.pts, r * b.count * P * 3)
    const t0 = performance.now()
    const rig = buildHairRig({ pts, count: b.count * reps, points: P, head: HEAD })
    const ms = performance.now() - t0
    expect(rig.chains).toBeGreaterThan(0)
    expect(ms).toBeLessThan(120)
  })
})

// ── Dynamics ─────────────────────────────────────────────────────────────────
describe('Hair bones: dynamics', () => {
  it('holds still at rest: identity transforms, nothing moves', () => {
    for (const style of ['long', 'ponytail', 'braid', 'bob', 'twin-tails']) {
      const rig = rigOf(style)
      const dyn = dynOf(rig, style)
      dyn.step(1 / 60, identityMats())
      expect(maxIdentityError(dyn.transforms, rig.segments), style).toBeLessThan(1e-6)
      run(dyn, 2, identityMats())
      let move = 0
      for (let i = 0; i < rig.joints * 3; i++)
        move = Math.max(move, Math.abs(dyn.positions[i] - rig.rest[i]))
      expect(move, style).toBeLessThan(1e-4)
      expect(maxIdentityError(dyn.transforms, rig.segments), style).toBeLessThan(1e-5)
    }
  })

  it('settles to a still equilibrium under a held pose (no drift)', () => {
    const rig = rigOf('long')
    const dyn = dynOf(rig, 'long')
    const pose = headTurn(0.3, 0.12)
    run(dyn, 4, pose)
    const a = Float32Array.from(dyn.positions)
    run(dyn, 1, pose)
    let d = 0
    for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - dyn.positions[i]))
    expect(d).toBeLessThan(1e-4)
  })

  it('lets the tips lag a head turn, then settle back', () => {
    for (const style of ['ponytail', 'twin-tails', 'long']) {
      const rig = rigOf(style)
      const dyn = dynOf(rig, style)
      run(dyn, 0.5, identityMats())
      // a quick 25° look aside and back
      let lag = 0
      run(dyn, 0.7, (t) => {
        const y = 0.44 * Math.sin(Math.min(1, t / 0.6) * Math.PI)
        return headTurn(y)
      })
      for (let t = 0; t < 0.7; t += 1 / 60) {
        dyn.step(1 / 60, identityMats())
        for (const j of tips(rig)) {
          const g = dyn.goalPositions
          const x = dyn.positions
          lag = Math.max(
            lag,
            Math.hypot(
              x[j * 3] - g[j * 3],
              x[j * 3 + 1] - g[j * 3 + 1],
              x[j * 3 + 2] - g[j * 3 + 2]
            )
          )
        }
      }
      expect(lag, style).toBeGreaterThan(0.03)
      run(dyn, 5, identityMats())
      expectSettled(dyn, rig, style)
    }
  })

  it('swings back after a nod', () => {
    const rig = rigOf('ponytail')
    const dyn = dynOf(rig, 'ponytail')
    run(dyn, 0.3, identityMats())
    run(dyn, 0.4, (t) => headTurn(0, 0.35 * Math.sin(Math.min(1, t / 0.4) * Math.PI)))
    let peak = 0
    for (let t = 0; t < 1; t += 1 / 60) {
      dyn.step(1 / 60, identityMats())
      peak = Math.max(peak, dyn.maxDev)
    }
    expect(peak).toBeGreaterThan(0.02)
    run(dyn, 5, identityMats())
    expect(dyn.maxDev).toBeLessThan(2e-3)
  })

  it('never lets a swing push a joint into the head, back or shoulders', () => {
    // a collider's clearance of point i of p, the collider posed by the 3×4 m
    // (rigid: into its rest frame by the transpose)
    const toRest = (p, i, m) => {
      const x = p[i] - m[3]
      const y = p[i + 1] - m[7]
      const z = p[i + 2] - m[11]
      return [
        m[0] * x + m[4] * y + m[8] * z,
        m[1] * x + m[5] * y + m[9] * z,
        m[2] * x + m[6] * y + m[10] * z
      ]
    }
    const hullClear = (hull, p, i, m) => {
      const q = toRest(p, i, m)
      const d = Math.hypot(q[0] - hull.c[0], q[1] - hull.c[1], q[2] - hull.c[2])
      const r = hullRadius(
        hull,
        (q[0] - hull.c[0]) / d,
        (q[1] - hull.c[1]) / d,
        (q[2] - hull.c[2]) / d
      )
      return r > 0 ? d - r : Infinity
    }
    const ellClear = (e, p, i, m) => {
      const q = toRest(p, i, m)
      const ravg = (e.r[0] + e.r[1] + e.r[2]) / 3
      return (
        (Math.hypot((q[0] - e.c[0]) / e.r[0], (q[1] - e.c[1]) / e.r[1], (q[2] - e.c[2]) / e.r[2]) -
          1) *
        ravg
      )
    }
    const shapes = [
      { clear: (p, i, m) => hullClear(HEAD, p, i, m), slot: SLOT.head, pad: 0.03 },
      { clear: (p, i, m) => hullClear(TORSO, p, i, m), slot: SLOT.chest, pad: 0.04 },
      { clear: (p, i, m) => ellClear(shoulders[0], p, i, m), slot: SLOT.shoulderL, pad: 0.03 },
      { clear: (p, i, m) => ellClear(shoulders[1], p, i, m), slot: SLOT.shoulderR, pad: 0.03 }
    ]
    // how far any joint gets inside a collider beyond where its goal is
    const worstOf = (withColliders) => {
      const rig = rigOf('long')
      const dyn = new HairDynamics(rig, {
        feel: hairFeel('long'),
        colliders: withColliders ? colliders() : [],
        headY: HEAD_Y,
        neckY: NECK_Y
      })
      const roots = new Set(rig.start)
      let worst = Infinity
      for (let t = 0; t < 3; t += 1 / 60) {
        // shake the head (look around, nod), then rock the upper body
        const m =
          t < 2
            ? headTurn(0.5 * Math.sin(t * 5), 0.4 * Math.sin(t * 3.3))
            : lean(0.25 * Math.sin((t - 2) * 6))
        dyn.step(1 / 60, m)
        for (let j = 0; j < rig.joints; j++) {
          if (roots.has(j)) continue
          for (const k of shapes) {
            const ms = m.subarray(k.slot * 12, k.slot * 12 + 12)
            const cx = k.clear(dyn.positions, j * 3, ms)
            const cg = k.clear(dyn.goalPositions, j * 3, ms)
            if (!isFinite(cx) || !isFinite(cg)) continue
            worst = Math.min(worst, cx - Math.min(k.pad, cg))
          }
        }
      }
      return worst
    }
    // (the test shakes hard enough to drive free joints into the body...)
    expect(worstOf(false)).toBeLessThan(-0.05)
    // ...and with colliders none goes deeper than its goal, give or take the
    // millimetres a hull's per-frame sphere and the coarse test hull allow
    expect(worstOf(true)).toBeGreaterThan(-0.02)
  })

  it('carries a reshape along without a swing', () => {
    const rig = rigOf('ponytail')
    const dyn = dynOf(rig, 'ponytail')
    run(dyn, 0.5, identityMats())
    const moved = Float32Array.from(rig.rest, (v, i) => (i % 3 === 1 ? v + 0.4 : v))
    dyn.setRest(moved, [0, 0.4, 0])
    dyn.step(1 / 60, identityMats())
    expect(dyn.maxDev).toBeLessThan(1e-4)
    for (let i = 0; i < rig.joints * 3; i++) expect(dyn.positions[i]).toBeCloseTo(moved[i], 4)
  })

  it('resets on a teleport and on request', () => {
    const rig = rigOf('ponytail')
    const dyn = dynOf(rig, 'ponytail')
    run(dyn, 0.3, identityMats())
    const far = identityMats()
    for (let s = 0; s < SLOTS; s++) far[s * 12 + 3] = 20
    dyn.step(1 / 60, far)
    expect(dyn.maxDev).toBeLessThan(1e-4)
    run(dyn, 0.2, (t) => headTurn(t * 2))
    expect(dyn.maxDev).toBeGreaterThan(1e-3)
    dyn.reset()
    dyn.step(1 / 60, headTurn(0.4))
    expect(dyn.maxDev).toBeLessThan(1e-4)
  })

  it('is deterministic', () => {
    const rig = rigOf('twin-tails')
    const a = dynOf(rig, 'twin-tails')
    const b = dynOf(rig, 'twin-tails')
    const motion = (t) => headTurn(0.4 * Math.sin(t * 4), 0.2 * Math.sin(t * 2.5))
    run(a, 1.5, motion)
    run(b, 1.5, motion)
    expect(b.transforms).toEqual(a.transforms)
  })

  it('stays cheap per frame', () => {
    const rig = rigOf('long')
    const dyn = dynOf(rig, 'long')
    const motion = (t) => headTurn(0.4 * Math.sin(t * 4), 0.2 * Math.sin(t * 2.5))
    run(dyn, 0.5, motion)
    const t0 = performance.now()
    run(dyn, 2, motion)
    const perFrame = (performance.now() - t0) / 120
    // (per ~100 joints: a long sheet of ~300 stays well under the 0.5 ms budget)
    expect(perFrame / Math.max(1, rig.joints / 100)).toBeLessThan(0.5)
  })
})

// ── Turning the figure (springFrame.ts) ─────────────────────────────────────
/** An OrbitControls drag: `deg` of input over `dur` s, damped 0.08 a 60 Hz frame. */
function dragSpin(deg, dur, total = 3) {
  const out = []
  const u = (deg * Math.PI) / 180 / dur
  let pend = 0
  let a = 0
  for (let t = 0; t < total; t += 1 / 60) {
    if (t < dur) pend += u / 60
    const d = pend * 0.08
    pend -= d
    a += d
    out.push(a)
  }
  return out
}
const AXIS = [0, -0.05]
const radiusOf = (p, j) => Math.hypot(p[j * 3] - AXIS[0], p[j * 3 + 2] - AXIS[1])
const azOf = (p, j) => Math.atan2(p[j * 3] - AXIS[0], p[j * 3 + 2] - AXIS[1])
const wrapA = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI
/** A joint's clearance from the (rest-posed) head / torso hulls and shoulders. */
function clearances(p, j) {
  const hull = (h) => {
    const d = Math.hypot(p[j * 3] - h.c[0], p[j * 3 + 1] - h.c[1], p[j * 3 + 2] - h.c[2])
    const r = hullRadius(
      h,
      (p[j * 3] - h.c[0]) / d,
      (p[j * 3 + 1] - h.c[1]) / d,
      (p[j * 3 + 2] - h.c[2]) / d
    )
    return r > 0 ? d - r : Infinity
  }
  const ell = (e) =>
    (Math.hypot(
      (p[j * 3] - e.c[0]) / e.r[0],
      (p[j * 3 + 1] - e.c[1]) / e.r[1],
      (p[j * 3 + 2] - e.c[2]) / e.r[2]
    ) -
      1) *
    ((e.r[0] + e.r[1] + e.r[2]) / 3)
  return [hull(HEAD), hull(TORSO), ell(shoulders[0]), ell(shoulders[1])]
}
const PADS = [0.03, 0.04, 0.03, 0.03]
/** Spin a rig through `spins` (one per 60 Hz frame): lag, flare, penetration, deviation. */
function spinRun(rig, style, spins, opts = {}) {
  const dyn = opts.dyn || dynOf(rig, style)
  const F = new Float32Array(12)
  const tipJ = tips(rig)
  const roots = new Set(rig.start)
  const r = { lag: 0, flare: 0, worst: Infinity, dev: 0, dyn }
  spins.forEach((sp, i) => {
    dyn.step(1 / 60, opts.mats || identityMats(), turnFrame(sp, AXIS, F))
    const x = dyn.positions
    const g = dyn.goalPositions
    r.dev = Math.max(r.dev, dyn.maxDev)
    // (while the camera is still speeding up: the tips trail the turn)
    if (i < 24)
      for (const j of tipJ) r.lag = Math.max(r.lag, wrapA(azOf(x, j) - azOf(g, j)) * radiusOf(g, j))
    for (const j of tipJ) r.flare = Math.max(r.flare, radiusOf(x, j) - radiusOf(g, j))
    if (opts.colliders === false) return
    for (let j = 0; j < rig.joints; j++) {
      if (roots.has(j)) continue
      const cx = clearances(x, j)
      const cg = clearances(g, j)
      for (let k = 0; k < 4; k++)
        if (isFinite(cx[k]) && isFinite(cg[k]))
          r.worst = Math.min(r.worst, cx[k] - Math.min(PADS[k], cg[k]))
    }
  })
  return r
}

describe('Hair bones: turning the figure', () => {
  it('advances the turn: felt drags, re-anchored jumps, capped rates', () => {
    const t = createTurn()
    advanceTurn(t, 0.3, 1 / 60, { jump: true })
    expect(t.jump).toBe(true)
    expect(t.spin).toBe(0)
    expect(t.yaw).toBeCloseTo(0.3, 9)
    // a drag: felt in full
    for (let i = 1; i <= 30; i++) advanceTurn(t, 0.3 + i * 0.05, 1 / 60)
    expect(t.jump).toBe(false)
    expect(t.spin).toBeCloseTo(1.5, 6)
    expect(t.rate).toBeGreaterThan(2.5)
    // across ±π the yaw unwraps
    const w = createTurn()
    advanceTurn(w, 3.1, 1 / 60, { jump: true })
    advanceTurn(w, -3.1, 1 / 60)
    expect(w.spin).toBeCloseTo(2 * Math.PI - 6.2, 6)
    // a huge one-frame change is a cut, not a turn
    const before = t.spin
    advanceTurn(t, t.yaw + 1.2, 1 / 60)
    expect(t.jump).toBe(true)
    expect(t.spin).toBe(before)
    // a glide is felt, but calmly; a violent flick is capped
    advanceTurn(t, t.yaw + 0.2, 1 / 60, { calm: true })
    expect(t.spin - before).toBeCloseTo(TURN.calmRate / 60, 6)
    const s0 = t.spin
    advanceTurn(t, t.yaw + 0.4, 1 / 60)
    expect(t.spin - s0).toBeCloseTo(TURN.maxRate / 60, 6)
    // the rate dies away once the camera rests
    for (let i = 0; i < 120; i++) advanceTurn(t, t.yaw, 1 / 60)
    expect(Math.abs(t.rate)).toBeLessThan(1e-3)
  })

  it('frames the world as the camera sees it', () => {
    const az = 1.1
    const cam = new Float32Array([Math.sin(az) * 30 + 0.2, 17, Math.cos(az) * 30 - 0.05])
    const F = turnFrame(az, [0.2, -0.05])
    const c = framePoints(F, cam, new Float32Array(3))
    // the camera lands straight in front of the axis
    expect(c[0]).toBeCloseTo(0.2, 4)
    expect(c[2]).toBeCloseTo(29.95, 3)
    expect(cameraAzimuth(cam[0], cam[2], 0.2, -0.05)).toBeCloseTo(az, 6)
    const back = framePoints(turnFrameInverse(az, [0.2, -0.05]), c, new Float32Array(3))
    for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(cam[i], 4)
  })

  it('holds still at any constant spin (rest stays a fixed point)', () => {
    for (const style of ['long', 'ponytail']) {
      const rig = rigOf(style)
      const r = spinRun(rig, style, new Array(120).fill(2.3), { colliders: false })
      expect(r.dev, style).toBeLessThan(1e-4)
      expect(maxIdentityError(r.dyn.transforms, rig.segments), style).toBeLessThan(1e-5)
    }
  })

  it('flings tails and long hair out and behind a brisk turn, then settles', () => {
    // 180° in 0.5 s, damped like OrbitControls
    for (const style of ['ponytail', 'twin-tails', 'long', 'braid']) {
      const rig = rigOf(style)
      const r = spinRun(rig, style, dragSpin(180, 0.5))
      // the tips trail the turn and fly outward (centrifugal)
      expect(r.lag, style).toBeGreaterThan(0.3)
      expect(r.flare, style).toBeGreaterThan(0.25)
      // never into the head, back or shoulders (beyond where the pose has them)
      expect(r.worst, style).toBeGreaterThan(-0.02)
      // ...and settles once the camera stops
      run(r.dyn, 4, identityMats())
      expectSettled(r.dyn, rig, style)
    }
  })

  it('barely moves for a slow orbit or the turntable', () => {
    const rig = rigOf('ponytail')
    const slow = spinRun(rig, 'ponytail', dragSpin(45, 1.5), { colliders: false })
    const brisk = spinRun(rig, 'ponytail', dragSpin(180, 0.5), { colliders: false })
    expect(slow.dev).toBeLessThan(brisk.dev * 0.2)
    // OrbitControls autoRotateSpeed 1.2: a turn in 50 s
    const table = spinRun(
      rig,
      'ponytail',
      Array.from({ length: 300 }, (_, i) => (i / 60) * ((2 * Math.PI) / 50)),
      { colliders: false }
    )
    expect(table.dev).toBeLessThan(0.1)
  })

  it('keeps a violent flick in one piece and out of the body', () => {
    // 720° of input in 0.4 s, the felt rate capped as HumanStage caps it
    const raw = dragSpin(720, 0.4)
    const spins = []
    let a = 0
    raw.forEach((v, i) => {
      const d = i ? v - raw[i - 1] : 0
      a += Math.max(-TURN.maxRate / 60, Math.min(TURN.maxRate / 60, d))
      spins.push(a)
    })
    for (const style of ['long', 'ponytail']) {
      const rig = rigOf(style)
      const r = spinRun(rig, style, spins)
      expect(r.worst, style).toBeGreaterThan(-0.02)
      // every segment keeps its length (no explosion)
      const x = r.dyn.positions
      for (let c = 0; c < rig.chains; c++)
        for (let i = 1; i < rig.len[c]; i++) {
          const j = rig.start[c] + i
          const L = Math.hypot(
            rig.rest[j * 3] - rig.rest[j * 3 - 3],
            rig.rest[j * 3 + 1] - rig.rest[j * 3 - 2],
            rig.rest[j * 3 + 2] - rig.rest[j * 3 - 1]
          )
          const l = Math.hypot(
            x[j * 3] - x[j * 3 - 3],
            x[j * 3 + 1] - x[j * 3 - 2],
            x[j * 3 + 2] - x[j * 3 - 1]
          )
          expect(Math.abs(l - L), style).toBeLessThan(0.05)
        }
    }
  })
})

// ── Face locks (fringes) and loops ─────────────────────────────────────────
const faceRigOf = (style, fringe) =>
  buildHairRig({ ...groom(style, { ...hp, fringe }), head: HEAD, face: frame })
const kindTips = (rig, kind) => {
  const out = []
  for (let c = 0; c < rig.chains; c++)
    if (rig.kind[c] === kind) out.push(rig.start[c] + rig.len[c] - 1)
  return out
}
const tipDev = (dyn, js) => {
  let m = 0
  const x = dyn.positions
  const g = dyn.goalPositions
  for (const j of js)
    m = Math.max(
      m,
      Math.hypot(x[j * 3] - g[j * 3], x[j * 3 + 1] - g[j * 3 + 1], x[j * 3 + 2] - g[j * 3 + 2])
    )
  return m
}

describe('Hair bones: face locks and loops', () => {
  it('gives fringes short chains of their own, decided by geometry', () => {
    for (const [style, fringe] of [
      ['long', 'blunt'],
      ['long', 'side'],
      ['long', 'curtain'],
      ['long', 'wispy'],
      ['bob', 'blunt'],
      ['pixie', 'blunt'],
      ['half-up', 'blunt']
    ]) {
      const rig = faceRigOf(style, fringe)
      const key = style + ' ' + fringe
      expect(rig.faceChains, key).toBeGreaterThanOrEqual(2)
      expect(rig.faceChains, key).toBeLessThanOrEqual(10)
      for (let c = 0; c < rig.chains; c++) {
        if (rig.kind[c] !== 1) continue
        expect(rig.len[c]).toBeGreaterThanOrEqual(3)
        expect(rig.len[c]).toBeLessThanOrEqual(5)
        // in front of the face, never round at the temples
        const j = rig.start[c] + rig.len[c] - 1
        const x = rig.rest[j * 3] - frame.c[0]
        const z = rig.rest[j * 3 + 2] - frame.c[2]
        expect(z, key).toBeGreaterThan(0)
        expect(Math.abs(Math.atan2(x, z)), key).toBeLessThan(0.95)
      }
    }
    // no fringe: no face locks (the temples, sideburns and a short cut's
    // front corners stay put)
    for (const style of ['long', 'bob', 'side-part', 'messy', 'undercut', 'crew', 'ponytail'])
      expect(faceRigOf(style, 'none').faceChains, style).toBe(0)
  })

  it("rigs the two-block's own comma fringe as face locks only, at any length", () => {
    for (const length of [0, 0.5, 1]) {
      const rig = buildHairRig({
        ...groom('two-block', { ...hp, length }),
        head: HEAD,
        face: frame
      })
      // (the top lies on the head, the sides are clipped: nothing hangs;
      // only the comma's longer pieces may sway as face locks)
      expect(rig.chains, String(length)).toBe(rig.faceChains)
      expect(rig.faceChains, String(length)).toBeLessThanOrEqual(10)
      if (length === 1) expect(rig.faceChains).toBeGreaterThanOrEqual(1)
    }
  })

  it('swings bangs a centimetre or so, quickly settled, never into the face', () => {
    for (const [style, fringe] of [
      ['long', 'blunt'],
      ['pixie', 'blunt'],
      ['long', 'curtain']
    ]) {
      const key = style + ' ' + fringe
      const rig = faceRigOf(style, fringe)
      const js = kindTips(rig, 1)
      // a brisk head turn (35° in 0.25 s, held)
      const dyn = dynOf(rig, style)
      run(dyn, 0.3, identityMats())
      let amp = 0
      let still = -1
      for (let t = 0; t < 1.5; t += 1 / 60) {
        dyn.step(1 / 60, headTurn(0.6 * Math.min(1, t / 0.25)))
        const a = tipDev(dyn, js)
        amp = Math.max(amp, a)
        if (t < 0.25 || a > 0.01) still = -1
        else if (still < 0) still = t - 0.25
      }
      expect(amp, key).toBeGreaterThan(0.06)
      expect(amp, key).toBeLessThan(0.2)
      expect(still, key).toBeGreaterThanOrEqual(0)
      expect(still, key).toBeLessThan(0.6)
      // ...and a brisk spin of the figure: a centimetre or so, never into the face
      const r = spinRun(rig, style, dragSpin(180, 0.5))
      let spin = 0
      const F = new Float32Array(12)
      const d2 = dynOf(rig, style)
      for (const sp of dragSpin(180, 0.5)) {
        d2.step(1 / 60, identityMats(), turnFrame(sp, AXIS, F))
        spin = Math.max(spin, tipDev(d2, js))
      }
      expect(spin, key).toBeGreaterThan(0.06)
      expect(spin, key).toBeLessThan(0.2)
      expect(r.worst, key).toBeGreaterThan(-0.02)
    }
  })

  it('holds a fringe still at rest', () => {
    const rig = faceRigOf('long', 'blunt')
    const still = dynOf(rig, 'long')
    still.step(1 / 60, identityMats())
    expect(maxIdentityError(still.transforms, rig.segments)).toBeLessThan(1e-6)
    run(still, 2, identityMats())
    expect(still.maxDev).toBeLessThan(1e-4)
  })

  it('gives hanging loops a stiff sway, tied at both ends', () => {
    const b = groom('hanging-loops')
    const rig = buildHairRig({ ...b, head: HEAD, face: frame })
    let loops = 0
    for (let c = 0; c < rig.chains; c++) if (rig.kind[c] === 2) loops++
    expect(loops).toBeGreaterThanOrEqual(2)
    // a loop strand's binding ramps in and out again: both ends ride the head
    const P = b.points
    let inOut = 0
    for (let s = 0; s < b.count; s++) {
      let peak = 0
      for (let k = 0; k < P; k++) peak = Math.max(peak, rig.bind[(s * P + k) * 4 + 3])
      if (peak > 0.5 && rig.bind[(s * P + P - 1) * 4 + 3] === 0) inOut++
    }
    expect(inOut).toBeGreaterThan(5)
    // a loop sways less than the long tail
    const dyn = dynOf(rig, 'hanging-loops')
    const loopJ = kindTips(rig, 2)
    const tailJ = kindTips(rig, 0)
    run(dyn, 0.3, identityMats())
    let lA = 0
    let tA = 0
    for (let t = 0; t < 1; t += 1 / 60) {
      dyn.step(1 / 60, headTurn(0.44 * Math.sin(Math.min(1, t / 0.6) * Math.PI)))
      lA = Math.max(lA, tipDev(dyn, loopJ))
      tA = Math.max(tA, tipDev(dyn, tailJ))
    }
    expect(lA).toBeGreaterThan(0.01)
    expect(lA).toBeLessThan(tA)
    run(dyn, 4, identityMats())
    expect(dyn.maxDev).toBeLessThan(2e-3)
  })
})

// ── Drape: hair resting on the body falls by gravity once moved ─────────────
/** Shoulders + chest lifted `h` dm (a shrug). */
function shrug(h) {
  const m = identityMats()
  for (const sl of [SLOT.shoulderL, SLOT.shoulderR, SLOT.chest]) m[sl * 12 + 7] = h
  return m
}
/** Draped chains whose tip lies in front of the shoulders. */
function frontLocks(rig, dyn) {
  const out = []
  for (let c = 0; c < rig.chains; c++) {
    const t = rig.start[c] + rig.len[c] - 1
    if (rig.rest[t * 3 + 2] > 0.2 && dyn.drape[t] > 0) out.push(c)
  }
  return out
}

describe('Hair bones: drape on the shoulders', () => {
  it('drapes long hair from where it meets the body, never the crown or tails', () => {
    for (const style of ['long', 'long-wavy', 'half-up']) {
      const rig = rigOf(style)
      const dyn = dynOf(rig, style)
      let draped = 0
      for (let c = 0; c < rig.chains; c++) {
        // the root (on the head) never drapes; once a chain drapes it stays draped down
        expect(dyn.drape[rig.start[c]]).toBe(0)
        let on = false
        for (let i = 0; i < rig.len[c]; i++) {
          const w = dyn.drape[rig.start[c] + i]
          if (on) expect(w).toBe(1)
          if (w === 1) on = true
        }
        if (on) draped++
      }
      expect(draped, style).toBeGreaterThan(rig.chains * 0.4)
    }
    // a high ponytail swings free of the body
    const pr = rigOf('ponytail')
    const pd = dynOf(pr, 'ponytail')
    expect(pd.drape.every((w) => w === 0)).toBe(true)
  })

  it('keeps the groom while nothing moves (rest is a fixed point)', () => {
    for (const style of ['long', 'long-wavy', 'half-up']) {
      const rig = rigOf(style)
      const dyn = dynOf(rig, style)
      run(dyn, 3, identityMats())
      expect(dyn.maxDev, style).toBeLessThan(1e-4)
      expect(
        dyn.release.every((r) => r === 0),
        style
      ).toBe(true)
    }
  })

  it('keeps the groom through idle life (breathing, a slight sway)', () => {
    const rig = rigOf('long')
    const dyn = dynOf(rig, 'long')
    run(dyn, 6, (t) => {
      const m = shrug(0.012 * Math.sin(t * 1.45))
      m.set(
        rot34(0.03 * Math.sin(t * 0.53), 0.02 * Math.sin(t * 0.71), [0, NECK_Y + 0.4, -0.1]),
        SLOT.head * 12
      )
      return m
    })
    expect(dyn.release.every((r) => r === 0)).toBe(true)
    run(dyn, 3, identityMats())
    expect(dyn.maxDev).toBeLessThan(2e-3)
  })

  it('lets a shoulder lock fall after a shrug instead of springing back', () => {
    for (const style of ['long', 'long-wavy']) {
      const rig = rigOf(style)
      const dyn = dynOf(rig, style)
      const front = frontLocks(rig, dyn)
      expect(front.length, style).toBeGreaterThan(1)
      run(dyn, 0.5, identityMats())
      run(dyn, 0.6, (t) => shrug(0.35 * Math.sin(Math.min(1, t / 0.6) * Math.PI)))
      run(dyn, 4, identityMats())
      const x = dyn.positions
      const g = dyn.goalPositions
      let lower = 0
      let off = 0
      for (const c of front) {
        const t = rig.start[c] + rig.len[c] - 1
        lower = Math.max(lower, g[t * 3 + 1] - x[t * 3 + 1])
        for (let i = 0; i < rig.len[c]; i++) {
          const j = (rig.start[c] + i) * 3
          off = Math.max(off, Math.hypot(x[j] - g[j], x[j + 1] - g[j + 1], x[j + 2] - g[j + 2]))
        }
      }
      // it hangs lower, where gravity left it — not back on the groom
      expect(lower, style).toBeGreaterThan(0.03)
      expect(off, style).toBeGreaterThan(0.05)
      // ...and lies still there
      expectSettled(dyn, rig, style)
    }
  })

  it('lies still once settled after a turn and a pose change', () => {
    const rig = rigOf('long')
    const r = spinRun(rig, 'long', dragSpin(180, 0.5, 1.5))
    // the upper body leans forward and back (a pose change)
    run(r.dyn, 1, (t) => lean(0.2 * Math.sin(Math.min(1, t) * Math.PI)))
    run(r.dyn, 4, identityMats())
    const a = Float32Array.from(r.dyn.positions)
    run(r.dyn, 3, identityMats())
    let d = 0
    for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - r.dyn.positions[i]))
    expect(d).toBeLessThan(1e-3)
  })

  it('keeps draped hair out of the shoulders, chest and back', () => {
    for (const style of ['long', 'long-wavy']) {
      const rig = rigOf(style)
      const spins = dragSpin(180, 0.5, 2)
      const dyn = dynOf(rig, style)
      // released by a shrug, then spun (the colliders checked every frame)
      run(dyn, 0.6, (t) => shrug(0.3 * Math.sin(Math.min(1, t / 0.6) * Math.PI)))
      const r = spinRun(rig, style, spins, { dyn })
      expect(r.worst, style).toBeGreaterThan(-0.02)
    }
  })
})
