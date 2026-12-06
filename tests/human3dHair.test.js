import { describe, it, expect } from 'vitest'
import {
  buildHull,
  cellKey,
  clumpStrands,
  collide,
  hugHull,
  hullRadius,
  grow,
  liftAbove,
  resample,
  rng,
  smoothStrand,
  volumeDepth
} from '../src/renderer/src/components/character/human3d/hairGroom'
import { makeHairAtlas } from '../src/renderer/src/components/character/human3d/hairCardAtlas'
import {
  babyHair,
  beardStrand,
  browAccept,
  browAngle,
  browCoords,
  browPaint,
  browPaintUniforms,
  browShape,
  HAIR_STYLE_BY_ID,
  hairAlbedo,
  hairlineEdge,
  knotShape,
  lashStrand,
  PART_BAND,
  PART_EDGE,
  scalpStrand,
  styleFringe,
  styleOrnaments,
  tailProfile,
  taperZone,
  toParting,
  topZone,
  twoBlockStep
} from '../src/renderer/src/components/character/human3d/hairStyles'

// a unit sphere of points as the head hull
function sphere(r = 1) {
  const pts = []
  for (let i = 0; i < 6000; i++) {
    const u = (i * 0.618034) % 1
    const v = ((i * 0.7548776) % 1) * 2 - 1
    const s = Math.sqrt(1 - v * v)
    pts.push(Math.cos(u * Math.PI * 2) * s * r, v * r, Math.sin(u * Math.PI * 2) * s * r)
  }
  return buildHull([0, 0, 0], new Float32Array(pts), 3)
}
const hull = sphere()
const col = { hull, parts: [] }
const len = (p) => {
  let L = 0
  for (let i = 3; i < p.length; i += 3)
    L += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1])
  return L
}
const unit = (v) => {
  const l = Math.hypot(...v)
  return v.map((x) => x / l)
}
const root = (p, extra = {}) => ({ p: unit(p), n: unit(p), u: 1, v: 0, tag: 0, ...extra })
const frame = {
  c: [0, 0, 0],
  rx: 1,
  ry: 1,
  rz: 1,
  eyeY: -1,
  browY: -0.75,
  chinY: -2.2,
  mouthY: -1.9,
  shoulderY: -3,
  chestY: -4.5,
  earX: 1
}
const hp = { length: 0.5, volume: 0.5, curl: 0.1, frizz: 0.15, part: 0.4, fringe: 'none' }

describe('Hair grooming helpers', () => {
  it('clumps strands into locks without moving their roots', () => {
    // two parallel strands 0.2 apart + a loner
    const pts = new Float32Array([
      0, 0, 0, 0, -1, 0, 0, -2, 0, 0.2, 0, 0, 0.2, -1, 0, 0.2, -2, 0, 5, 0, 0, 5, -1, 0, 5, -2, 0
    ])
    clumpStrands(pts, 3, [1, 1, 2], () => 1, 0)
    expect(pts[0]).toBe(0)
    expect(pts[9]).toBeCloseTo(0.2)
    // tips meet at the lock's mean path
    expect(pts[6]).toBeCloseTo(0.1)
    expect(pts[15]).toBeCloseTo(0.1)
    // a lock of one is left alone
    expect(pts[24]).toBe(5)
  })

  it('hashes cells deterministically', () => {
    expect(cellKey(1, 2, 3)).toBe(cellKey(1, 2, 3))
    expect(cellKey(1, 2, 3)).not.toBe(cellKey(1, 2, 4))
    expect(cellKey(1, 2, 3, 7)).not.toBe(cellKey(1, 2, 3))
  })

  it('keeps facial hair above its own skin plane', () => {
    const p = [0, 0, -0.01]
    expect(liftAbove(p, 0, [0, 0, 0], [0, 0, 1], 0.002)).toBe(true)
    expect(p[2]).toBeCloseTo(0.002)
    expect(liftAbove([0, 0, 0.5], 0, [0, 0, 0], [0, 0, 1], 0.002)).toBe(false)
  })

  it('combs strands back down onto the head', () => {
    const q = [0, 0, 1.5]
    const dir = hugHull(hull, q, [0, 0, 1], 0.05, 1)
    expect(Math.hypot(...q)).toBeLessThan(1.1)
    expect(dir[2]).toBeLessThan(0.5)
    // within the allowed height nothing moves
    const q2 = [0, 0, 1.02]
    hugHull(hull, q2, [0, 1, 0], 0.05, 1)
    expect(q2[2]).toBe(1.02)
  })

  it('lays long hair on the back below the shoulders instead of hanging off it', () => {
    // a head at the origin, a "back" (torso hull) whose surface is 1.5 behind
    // a centre below it: a strand falling from the back of the head
    const torso = sphere(1.5)
    torso.c = [0, -3, 0]
    const col = { hull: sphere(1), torso, torsoPad: 0, parts: [] }
    const spec = {
      root: [0, 0, -1],
      normal: [0, 0, -1],
      length: 5,
      segments: 25,
      dir: [0, -0.3, -1],
      stiffness: 0.7,
      gravity: 0.42,
      margin: 0.01
    }
    const free = grow(spec, col)
    const laid = grow({ ...spec, torsoHug: 0.05, torsoHugK: 0.5, torsoHugBelow: -2 }, col)
    // compare how far each strand stands off the torso at the same height
    const off = (pts) => {
      let best = Infinity
      for (let i = 0; i < pts.length; i += 3) {
        if (Math.abs(pts[i + 1] + 3) > 0.3) continue
        best = Math.min(best, Math.hypot(pts[i], pts[i + 1] + 3, pts[i + 2]) - 1.5)
      }
      return best
    }
    expect(off(laid)).toBeLessThan(off(free))
    expect(off(laid)).toBeLessThan(0.12)
    expect(off(laid)).toBeGreaterThanOrEqual(-1e-6)
  })

  it('builds a hair-card atlas of feathered locks', () => {
    const a = makeHairAtlas({ variants: 2, w: 64, height: 256, hairs: 60, seed: 7 })
    expect(a.width).toBe(128)
    expect(a.data.length).toBe(128 * 256 * 4)
    // deterministic
    expect(makeHairAtlas({ variants: 2, w: 64, height: 256, hairs: 60, seed: 7 }).data).toEqual(
      a.data
    )
    const cov = (x0, x1, y0, y1) => {
      let s = 0
      let n = 0
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          s += a.data[(y * a.width + x) * 4 + 3]
          n++
        }
      return s / n / 255
    }
    // a lock: dense near the root, thinning to feathered tips
    const root = cov(0, 64, 8, 40)
    const tip = cov(0, 64, 236, 256)
    expect(root).toBeGreaterThan(0.45)
    expect(tip).toBeLessThan(root * 0.6)
    // denser in the middle than at its edges (a bundle, not a sheet)
    expect(cov(24, 40, 8, 120)).toBeGreaterThan(cov(0, 6, 8, 120))
    // per-hair ids vary across the lock
    const ids = new Set()
    for (let x = 0; x < 64; x++) ids.add(a.data[(60 * a.width + x) * 4 + 1] >> 4)
    expect(ids.size).toBeGreaterThan(4)
  })

  it('bakes the lock: dense core, self-shadowed back hairs, wisps that survive minification', () => {
    const a = makeHairAtlas({ variants: 3, w: 128, height: 512, seed: 11 })
    const px = (x, y, c) => a.data[(y * a.width + x) * 4 + c] / 255
    // the core is opaque hair, not a comb: no see-through gaps mid-lock
    let core = 0
    let n = 0
    for (let y = 40; y < 200; y++)
      for (let x = 32; x < 96; x++) {
        core += px(x, y, 3)
        n++
      }
    expect(core / n).toBeGreaterThan(0.85)
    // hairs at the back of the lock (low B) are shaded darker (R) than the front
    let back = 0
    let nb = 0
    let front = 0
    let nf = 0
    for (let y = 20; y < 400; y++)
      for (let x = 0; x < a.width; x++) {
        if (px(x, y, 3) < 0.5) continue
        if (px(x, y, 2) < 0.3) {
          back += px(x, y, 0)
          nb++
        } else if (px(x, y, 2) > 0.7) {
          front += px(x, y, 0)
          nf++
        }
      }
    expect(nb).toBeGreaterThan(50)
    expect(back / nb).toBeLessThan((front / nf) * 0.95)
    // wisp ids: averaged over 4-px boxes (a 4× minified mip) the id still
    // varies across the lock — the streaks a card shows at arm's length
    const box = []
    for (let x = 16; x < 112; x += 4) {
      let s = 0
      for (let dx = 0; dx < 4; dx++) for (let y = 100; y < 104; y++) s += px(x + dx, y, 1)
      box.push(s / 16)
    }
    const mean = box.reduce((p, q) => p + q, 0) / box.length
    const sd = Math.sqrt(box.reduce((p, q) => p + (q - mean) ** 2, 0) / box.length)
    expect(sd).toBeGreaterThan(0.08)
  })

  it('treats the neck proxy as a flat-ended cylinder (no cap reaching into the jaw)', () => {
    const neck = { kind: 'capsule', a: [0, 0, 0], b: [0, 1, 0], r: 0.5 }
    const inside = [0.1, 0.5, 0]
    expect(collide({ hull: sphere(0.01), parts: [neck] }, inside, 0, 0)).toBe(true)
    expect(Math.hypot(inside[0], inside[2])).toBeCloseTo(0.5)
    // just above the top end: a capsule would push it out, the cylinder not
    expect(collide({ hull: sphere(0.01), parts: [neck] }, [0.1, 1.2, 0], 0, 0)).toBe(false)
  })
})

describe('Hair volume shading', () => {
  it('measures depth within the hair volume, smoothly, whatever its thickness', () => {
    // two shells of hair around the origin: r 1.0 (inner) and r 1.3 (outer)
    const pts = []
    for (const r of [1, 1.3])
      for (let i = 0; i < 3000; i++) {
        const u = (i * 0.618034) % 1
        const v = ((i * 0.7548776) % 1) * 1.6 - 0.8
        const s = Math.sqrt(1 - v * v)
        pts.push(Math.cos(u * Math.PI * 2) * s * r, v * r, Math.sin(u * Math.PI * 2) * s * r)
      }
    const out = new Float32Array(pts.length / 3)
    volumeDepth(Float32Array.from(pts), [0, 0, 0], out)
    const mean = (a, b) => out.slice(a, b).reduce((x, y) => x + y, 0) / (b - a)
    expect(mean(0, 3000)).toBeLessThan(0.15)
    expect(mean(3000, 6000)).toBeGreaterThan(0.85)
    // a single thin layer is all "outside" (lit), never dark
    const thin = new Float32Array(3000)
    volumeDepth(Float32Array.from(pts.slice(0, 9000)), [0, 0, 0], thin)
    expect(Math.min(...thin)).toBe(1)
  })

  it('relaxes kinks without moving the root or tip', () => {
    const pts = new Float32Array([0, 0, 0, 1, 0, 0, 1, -1, 0, 1, -2, 0])
    smoothStrand(pts, 0, 4, 3)
    expect(Array.from(pts.slice(0, 3))).toEqual([0, 0, 0])
    expect(Array.from(pts.slice(9, 12))).toEqual([1, -2, 0])
    // the right-angle corner at point 1 got rounded
    expect(pts[3]).toBeLessThan(1)
    expect(pts[4]).toBeLessThan(0)
  })

  it('fades the scalp hug out below the head instead of cutting it off', () => {
    const spec = {
      root: [0, 1, 0],
      normal: [0, 1, 0],
      length: 3,
      segments: 30,
      dir: [0, 0, 1],
      stiffness: 0.9,
      gravity: 0.4,
      margin: 0.02,
      hug: 0.02,
      hugK: 0.8,
      hugAbove: 0.4,
      hugFade: 0.3
    }
    const s = grow(spec, hull)
    // high up it stays on the head; far below the fade it hangs free
    expect(Math.hypot(s[3], s[4], s[5])).toBeLessThan(1.06)
    const tipR = Math.hypot(s[s.length - 3], s[s.length - 1])
    expect(s[s.length - 2]).toBeLessThan(-0.5)
    expect(tipR).toBeGreaterThan(0.3)
  })
})

describe('Hair colour', () => {
  it('renders white and blonde hair translucent, leaves brown and black alone', () => {
    const brown = [0.159, 0.067, 0.034]
    expect(hairAlbedo(brown)).toEqual(brown)
    const white = hairAlbedo([0.62, 0.59, 0.54])
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    expect(lum(white)).toBeLessThan(0.45)
    expect(lum(white)).toBeGreaterThan(0.35)
    // hue kept: the channels scale together
    expect(white[0] / white[2]).toBeCloseTo(0.62 / 0.54, 5)
    // lighter in stays lighter out (monotonic)
    expect(lum(hairAlbedo([0.9, 0.9, 0.9]))).toBeGreaterThan(lum(white))
  })
})

describe('Short cuts', () => {
  it('splits the head into a barber top and tapered sides', () => {
    expect(topZone(0.9, 0.5)).toBe(1)
    expect(topZone(-0.5, 0.5)).toBe(0)
    // the top dips toward the crown at the back
    expect(topZone(0.15, -1)).toBeGreaterThan(topZone(0.15, 1))
    expect(taperZone(-1.6)).toBe(0)
    expect(taperZone(0)).toBe(1)
  })

  it('cuts a side part long on top, short and tapered on the sides', () => {
    const R = rng(5)
    const top = scalpStrand('side-part', root([0.15, 0.95, 0.25]), frame, hp, col, R, 0.5)
    const side = scalpStrand('side-part', root([1, -0.35, 0.05]), frame, hp, col, R, 0.5)
    const nape = scalpStrand('side-part', root([0, -1.2, -0.9]), frame, hp, col, R, 0.5)
    expect(len(top)).toBeGreaterThan(0.45)
    expect(len(top)).toBeLessThan(0.85)
    expect(len(side)).toBeLessThan(0.3)
    expect(len(nape)).toBeLessThan(0.2)
    // combed flat: nothing flies more than ~3 cm off the head
    for (const s of [top, side, nape])
      for (let i = 0; i < s.length; i += 3)
        expect(Math.hypot(s[i], s[i + 1], s[i + 2])).toBeLessThan(1.3)
  })

  it('keeps crew-cut sides around a centimetre', () => {
    const R = rng(9)
    const side = scalpStrand('crew', root([1, -0.5, 0]), frame, hp, col, R, 0.5)
    const top = scalpStrand('crew', root([0, 1, 0.2]), frame, hp, col, R, 0.5)
    expect(len(side)).toBeLessThan(0.13)
    expect(len(top)).toBeGreaterThan(len(side))
    expect(len(top)).toBeLessThan(0.36)
  })
})

describe('Hairline, brows, lashes, stubble', () => {
  it('thins the hairline over a narrow soft edge', () => {
    expect(hairlineEdge(1)).toBe(0)
    expect(hairlineEdge(0.2)).toBe(1)
    expect(hairlineEdge(0.5)).toBeGreaterThan(hairlineEdge(0.7))
  })

  it('grows short, fine baby hairs that stay on the skin', () => {
    const r = root([0, 0, 1])
    const path = [0, 0, 1, 0, 0.1, 1.01, 0, 0.2, 1.02]
    const b = babyHair(r, path, rng(3))
    expect(len(b)).toBeLessThan(0.11)
    for (let i = 0; i < b.length; i += 3) expect(b[i + 2]).toBeLessThan(1.02)
  })

  it('shapes brows anatomically: soft head, gentle arch, tapered tail', () => {
    const head = browShape('natural', 0.5, 0.4, 0.05)
    const body = browShape('natural', 0.5, 0.4, 0.5)
    const tail = browShape('natural', 0.5, 0.4, 0.86)
    expect(tail.half).toBeLessThan(body.half)
    expect(body.half).toBeLessThanOrEqual(browShape('natural', 0.5, 0.4, 0.15).half)
    expect(head.half).toBeGreaterThan(tail.half)
    // the tail ends on the alar-base -> outer-canthus line, not out at the temple
    expect(browShape('natural', 0.5, 0.4, 0.95)).toBeNull()
    // a soft, gentle arch: the default rises ~3 mm (the mask's line rises 6),
    // more arch lifts the peak, straight brows stay flatter, men's sit lower
    const rise = (st, arch, male = 0) =>
      browShape(st, 0.5, arch, 0.6, male).c - browShape(st, 0.5, arch, 0, male).c + 0.06
    expect(rise('natural', 0.4)).toBeGreaterThan(0.02)
    expect(rise('natural', 0.4)).toBeLessThan(0.04)
    expect(rise('natural', 1)).toBeGreaterThan(rise('natural', 0.4))
    expect(rise('straight', 0.4)).toBeLessThan(rise('natural', 0.4))
    expect(rise('natural', 0.4, 1)).toBeLessThan(rise('natural', 0.4))
    expect(browShape('natural', 0.5, 0.4, 0.5, 1).c).toBeLessThan(body.c)
    expect(browShape('natural', 0.5, 0.4, 0.5, 1).half).toBeGreaterThan(body.half)
    const R = rng(3)
    expect(browAccept('natural', 0.5, 0.4, 0.5, body.c, R)).toBe(true)
    expect(browAccept('natural', 0.5, 0.4, 0.5, body.c + 0.1, R)).toBe(false)
    expect(browPaint('natural', 0.5, 0.4, 0.5, body.c)).toBeCloseTo(1, 5)
    expect(browPaint('natural', 0.5, 0.4, 0.5, body.c + 0.1)).toBe(0)
    // the head is a soft fade, never a hard painted block
    expect(browPaint('natural', 0.5, 0.4, 0, head.c)).toBeLessThan(0.7)
  })

  it('computes brow coordinates from the reference position', () => {
    // the head above the inner canthus, the mask's centre line
    const h = browCoords(0.15, 7.455, 1.35)
    expect(h.u).toBeCloseTo(0, 5)
    expect(h.v).toBeCloseTo(0, 5)
    expect(h.w).toBeCloseTo(1, 5)
    const t = browCoords(-0.59, 7.465, 1.2)
    expect(t.u).toBeCloseTo(1, 5)
    expect(t.v).toBeCloseTo(0, 3)
    // off the band, behind the face front, past the tail: no roots
    expect(browCoords(0.3, 7.7, 1.3).w).toBe(0)
    expect(browCoords(0.3, 7.5, 0.6).w).toBe(0)
    expect(browCoords(0.7, 7.47, 1.2).w).toBe(0)
  })

  it('lays brow hairs in their growth pattern', () => {
    // head grows up, body outward (lower rows steeper than upper ones), tail down
    expect(browAngle(0, 0)).toBeGreaterThan(50)
    expect(browAngle(0, -1)).toBeGreaterThan(browAngle(0, 1))
    expect(browAngle(0.5, -1)).toBeGreaterThan(browAngle(0.5, 1))
    expect(browAngle(0.5, 0)).toBeLessThan(30)
    expect(browAngle(1, 0)).toBeLessThan(0)
    // the hairs follow the brow's own slope
    expect(browAngle(0.8, 0, -10)).toBeLessThan(browAngle(0.8, 0))
    // the shader's copy of the shape
    const u = browPaintUniforms('natural', 0.5, 0.4, 0)
    expect(u.a[1]).toBeCloseTo(browShape('natural', 0.5, 0.4, 0.3).half, 2)
    expect(browPaintUniforms('none', 0.5, 0.4)).toBeNull()
  })

  it('curls upper lashes up and lower lashes down', () => {
    const R = rng(1)
    const eye = [0, 0, 0]
    const up = lashStrand(
      { p: [0, 0.1, 0.1], n: [0, 0.3, 1], u: 0.5, v: 0, tag: 0 },
      eye,
      true,
      0.5,
      R
    )
    const lo = lashStrand(
      { p: [0, -0.1, 0.1], n: [0, -0.3, 1], u: 0.5, v: 0, tag: 0 },
      eye,
      false,
      0.5,
      R
    )
    expect(up[up.length - 2]).toBeGreaterThan(up[1] + 0.03)
    expect(lo[lo.length - 2]).toBeLessThan(lo[1])
    expect(len(lo)).toBeLessThan(len(up) * 0.5)
  })

  it('keeps stubble at skin level (no hairs flung off the face)', () => {
    const R = rng(2)
    const r = { ...root([0.6, -1.6, 0.8]), tag: 0 }
    for (let k = 0; k < 20; k++) {
      const s = beardStrand('stubble', r, frame, 0.4, col, R)
      for (let i = 0; i < s.length; i += 3)
        expect(Math.hypot(s[i] - r.p[0], s[i + 1] - r.p[1], s[i + 2] - r.p[2])).toBeLessThan(0.03)
    }
  })
})

// ── Gathered styles: tails, knots, loops (real scale, dm) ──────────────────
// The bones test's synthetic figure: a head ellipsoid hull, the trunk below,
// a neck cylinder and shoulder ellipsoids.
function ellHull(c, r, n = 7000) {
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
const HC = [0, 16, 0]
const HEAD = ellHull(HC, [0.78, 0.95, 0.95])
const FIG = {
  hull: HEAD,
  torso: ellHull([0, 11.3, -0.05], [1.55, 2.4, 1.0]),
  torsoPad: 0.03,
  parts: [
    { kind: 'capsule', a: [0, 13.9, -0.1], b: [0, 15.1, -0.1], r: 0.5 },
    ...[1, -1].map((s) => ({ kind: 'ellipsoid', c: [s * 1.5, 13.6, -0.1], r: [0.38, 0.48, 0.54] }))
  ]
}
const FRAME = {
  c: HC,
  rx: 0.75,
  ry: 0.62,
  rz: 0.95,
  eyeY: 15.38,
  browY: 15.56,
  chinY: 14.3,
  mouthY: 14.65,
  shoulderY: 13.55,
  chestY: 12.05,
  earX: 0.8,
  shoulderX: 1.75,
  shoulderZ: -0.1
}
const HEAD_TOP = HC[1] + 0.95
const ROOTS = []
for (let i = 0; ROOTS.length < 600 && i < 4000; i++) {
  const u = (i * 0.618034) % 1
  const v = ((i * 0.7548776) % 1) * 2 - 1
  const s = Math.sqrt(1 - v * v)
  const d = [Math.cos(u * Math.PI * 2) * s, v, Math.sin(u * Math.PI * 2) * s]
  if (d[1] < 0.15 + 0.45 * d[2] - 0.25 * Math.abs(d[0])) continue
  ROOTS.push({ p: [d[0] * 0.78, HC[1] + d[1] * 0.95, d[2] * 0.95], n: d, u: 1, v: 0, tag: 0 })
}
/** Every strand of a style on the figure (raw paths), grown with a fresh PRNG. */
function groomStyle(style, frame = FRAME, params = hp) {
  const R = rng(1337)
  const out = []
  for (const r of ROOTS) {
    const p = scalpStrand(style, r, frame, params, FIG, R, (r.p[0] * 7.1 + r.p[1]) % 1)
    if (p && p.length >= 6) out.push(p)
  }
  return out
}
const pctl = (a, k) => {
  const s = [...a].sort((x, y) => x - y)
  return s[Math.min(s.length - 1, Math.floor(s.length * k))]
}
const CHINESE = ['topknot', 'half-up', 'twin-buns', 'hanging-loops', 'tang-high-bun', 'side-bun']

describe('Gathered styles', () => {
  it('lists the ancient Chinese styles', () => {
    for (const id of CHINESE) {
      const s = HAIR_STYLE_BY_ID.get(id)
      expect(s, id).toBeTruthy()
      expect(s.count).toBeGreaterThan(0)
      expect(s.points).toBeGreaterThanOrEqual(26)
      expect(s.points).toBeLessThanOrEqual(32)
    }
  })

  it('grows every gathered style deterministically', () => {
    for (const id of [...CHINESE, 'ponytail', 'low-ponytail', 'twin-tails', 'braid']) {
      const a = groomStyle(id)
      // (a fresh frame object: the per-head plan is rebuilt, not reused)
      const b = groomStyle(id, { ...FRAME })
      expect(a.length, id).toBeGreaterThan(ROOTS.length * 0.9)
      expect(b, id).toEqual(a)
    }
  })

  it('keeps every strand out of the head', () => {
    for (const id of [...CHINESE, 'ponytail', 'low-ponytail', 'twin-tails']) {
      for (const path of groomStyle(id)) {
        const P = resample(path, HAIR_STYLE_BY_ID.get(id).points)
        for (let i = 3; i < P.length; i += 3) {
          const dx = P[i] - HC[0]
          const dy = P[i + 1] - HC[1]
          const dz = P[i + 2] - HC[2]
          const d = Math.hypot(dx, dy, dz)
          expect(d, id).toBeGreaterThan(hullRadius(HEAD, dx / d, dy / d, dz / d) - 0.01)
        }
      }
    }
  })

  it('combs nape hair up over the occiput without stalling', () => {
    // a nape root combed up to a crown bun / down to a braid arrives in a
    // bounded number of steps (pushed out radially, straight steps stalled
    // below the head centre and piled up a zigzag of short segments)
    const r = { p: [0, HC[1] - 0.55, -0.77], n: [0, -0.5, -0.87], u: 1, v: 0, tag: 0 }
    for (const [id, tail] of [
      ['bun', 18],
      ['braid', 40]
    ]) {
      const path = scalpStrand(id, r, FRAME, hp, FIG, rng(7), 0.5)
      // (half-size steps over the first 4 cm; a stall ran to the 60–90 cap)
      expect(path.length / 3 - tail, id).toBeLessThan(36)
    }
  })

  it('hangs tails as one bundle that narrows to its end, never a fan', () => {
    // fuller just below the tie than at it, most of the width kept down to
    // the last third, softly narrower at the end
    expect(tailProfile(0.1)).toBeGreaterThan(tailProfile(0) * 1.4)
    expect(tailProfile(0.66)).toBeGreaterThan(tailProfile(0.1) * 0.95)
    expect(tailProfile(1)).toBeLessThan(tailProfile(0.5) * 0.8)
    for (const [id, side] of [
      ['ponytail', 0],
      ['low-ponytail', 0],
      ['twin-tails', 1],
      ['twin-tails', -1]
    ]) {
      const tips = groomStyle(id)
        .filter((p) => !side || Math.sign(p[0]) === side)
        .map((p) => p.slice(-3))
      // the tips gather at the end of the tail, far below the head …
      expect(
        pctl(
          tips.map((t) => t[1]),
          0.9
        ),
        id
      ).toBeLessThan(FRAME.shoulderY)
      // … within a few centimetres, not spread out like a fan
      for (const c of [0, 2]) {
        const v = tips.map((t) => t[c])
        expect(pctl(v, 0.95) - pctl(v, 0.05), id).toBeLessThan(0.45)
      }
    }
  })

  it('shapes the Chinese silhouettes', () => {
    const pts = (id) => groomStyle(id).flat()
    const each = (a, f) => {
      for (let i = 0; i < a.length; i += 3) f(a[i], a[i + 1], a[i + 2])
    }
    // 束发冠: a compact knot standing on the crown
    let top = -Infinity
    let wide = 0
    each(pts('topknot'), (x, y) => {
      top = Math.max(top, y)
      if (y > HEAD_TOP + 0.05) wide = Math.max(wide, Math.abs(x))
    })
    expect(top).toBeGreaterThan(HEAD_TOP + 0.2)
    expect(top).toBeLessThan(HEAD_TOP + 0.5)
    expect(wide).toBeLessThan(0.35)
    // 双丫髻: two buns, one either side of the centre parting
    const hi = { l: -Infinity, r: -Infinity, mid: -Infinity }
    each(pts('twin-buns'), (x, y) => {
      const k = x > 0.25 ? 'l' : x < -0.25 ? 'r' : Math.abs(x) < 0.06 ? 'mid' : null
      if (k) hi[k] = Math.max(hi[k], y)
    })
    expect(hi.l).toBeGreaterThan(hi.mid + 0.12)
    expect(hi.r).toBeGreaterThan(hi.mid + 0.12)
    // 高髻: loops standing ~10 cm above the head
    let tang = -Infinity
    each(pts('tang-high-bun'), (x, y) => (tang = Math.max(tang, y)))
    expect(tang).toBeGreaterThan(HEAD_TOP + 0.8)
    // 半披发 and 垂鬟分肖髻: hair down to the middle of the back
    for (const id of ['half-up', 'hanging-loops']) {
      let low = Infinity
      each(pts(id), (x, y) => (low = Math.min(low, y)))
      expect(low, id).toBeLessThan(FRAME.chestY)
    }
    // 堕马髻: the bun slips to the side of the parting
    let sx = 0
    let n = 0
    each(pts('side-bun'), (x, y, z) => {
      if (y < FRAME.eyeY && z < -0.4) {
        sx += x
        n++
      }
    })
    expect(sx / n).toBeGreaterThan(0.15)
    expect(sx / n).toBeLessThan(1)
  })

  it('hangs loose locks beside the face, never across it', () => {
    for (const id of ['side-bun', 'half-up']) {
      let locks = 0
      for (const path of groomStyle(id)) {
        let low = false
        for (let i = 3; i < path.length; i += 3) {
          const [x, y, z] = [path[i], path[i + 1], path[i + 2]]
          // nothing over the eyes, nose or cheeks (±4.8 cm: past it the
          // synthetic head is still scalp, where combed hair lies)
          const onFace = Math.abs(x) < 0.48 && y < FRAME.browY && y > FRAME.chinY && z > 0.3
          expect(onFace, id).toBe(false)
          if (y < FRAME.chinY && z > -0.3) low = true
        }
        if (low) locks++
      }
      // … and the lock is there: hanging past the jaw, in front
      expect(locks, id).toBeGreaterThan(0)
    }
  })

  it('dresses the styles with their ornaments', () => {
    const kinds = (id) => styleOrnaments(id, FRAME, hp, FIG).map((o) => o.kind)
    expect(kinds('topknot')).toEqual(expect.arrayContaining(['crown', 'pin']))
    expect(kinds('twin-buns').filter((k) => k === 'band')).toHaveLength(2)
    expect(kinds('twin-tails').filter((k) => k === 'tie')).toHaveLength(2)
    expect(kinds('long')).toEqual([])
    // the ponytail's elastic sits where the tail is tied, just off the head
    const [tie] = styleOrnaments('ponytail', FRAME, hp, FIG)
    const d = Math.hypot(tie.p[0] - HC[0], tie.p[1] - HC[1], tie.p[2] - HC[2])
    const r = hullRadius(
      HEAD,
      (tie.p[0] - HC[0]) / d,
      (tie.p[1] - HC[1]) / d,
      (tie.p[2] - HC[2]) / d
    )
    expect(d - r).toBeGreaterThan(0)
    expect(d - r).toBeLessThan(0.2)
    // a dome knot is widest at its base; a round bun bulges above its base
    expect(knotShape(0, false)).toBeGreaterThan(knotShape(0.9, false))
    expect(knotShape(0.4, true)).toBeGreaterThan(knotShape(0, true))
  })
})

describe('Fringes', () => {
  // roots over the front of the head, from the hairline back
  const FRONT = []
  for (let i = 0; FRONT.length < 500 && i < 20000; i++) {
    const u = (i * 0.618034) % 1
    const v = ((i * 0.7548776) % 1) * 2 - 1
    const s = Math.sqrt(1 - v * v)
    const d = [Math.cos(u * Math.PI * 2) * s, v, Math.sin(u * Math.PI * 2) * s]
    const elev = (d[1] * 0.95) / FRAME.ry
    if (d[2] < 0.55 || elev < 0.2 || elev > 0.85) continue
    FRONT.push({ p: [d[0] * 0.78, HC[1] + d[1] * 0.95, d[2] * 0.95], n: d, u: 1, v: 0, tag: 0 })
  }
  const fringe = (id) => {
    const R = rng(11)
    return FRONT.map((r) =>
      scalpStrand('long', r, FRAME, { ...hp, fringe: id }, FIG, R, 0.5)
    ).filter((p) => p && p.length >= 6)
  }
  // a bang: its tip in front of the forehead, around the brows
  const bangs = (paths) =>
    paths.filter((p) => {
      const t = p.slice(-3)
      return (
        t[2] > 0.5 && t[1] < FRAME.browY + 0.2 && t[1] > FRAME.eyeY - 0.5 && Math.abs(t[0]) < 0.5
      )
    })

  it('cuts the fringe in pieces: uneven, separated tips, never one hard edge', () => {
    const tips = bangs(fringe('blunt')).map((p) => p[p.length - 2])
    expect(tips.length).toBeGreaterThan(20)
    expect(pctl(tips, 0.9) - pctl(tips, 0.1)).toBeGreaterThan(0.03)
  })

  it('makes see-through bangs sparse wisps', () => {
    const full = bangs(fringe('blunt')).length
    const air = bangs(fringe('see-through')).length
    expect(air).toBeGreaterThan(3)
    expect(air).toBeLessThan(full * 0.6)
  })

  it('lays the fringe on the forehead, clear of the eyes', () => {
    for (const id of ['blunt', 'see-through', 'curtain', 'side', 'wispy']) {
      const off = []
      for (const p of bangs(fringe(id))) {
        for (let i = 3; i < p.length; i += 3) {
          const [x, y, z] = [p[i], p[i + 1], p[i + 2]]
          const dx = x - HC[0]
          const dy = y - HC[1]
          const dz = z - HC[2]
          const d = Math.hypot(dx, dy, dz)
          if (y < FRAME.browY + 0.3) off.push(d - hullRadius(HEAD, dx / d, dy / d, dz / d))
          // below the brows only beside the eyes
          if (y < FRAME.browY - 0.08) expect(Math.abs(x), id).toBeGreaterThan(0.45)
        }
      }
      // lying on the head, never a slab standing off it (the old fringe: a
      // median ~1.9 cm off this egg-shaped head, which recedes below its
      // middle where a forehead doesn't — on the real head it is ~2 mm)
      expect(pctl(off, 0.5), id).toBeLessThan(0.12)
    }
  })
})

describe('Two-block', () => {
  // the figure's head with a real hairline: down to the ears and the nape
  const TB = { ...FRAME, ear: [0.8, 15.22, 0] }
  const LOW = []
  for (let i = 0; LOW.length < 1400 && i < 12000; i++) {
    const u = (i * 0.618034) % 1
    const v = ((i * 0.7548776) % 1) * 2 - 1
    const s = Math.sqrt(1 - v * v)
    const d = [Math.cos(u * Math.PI * 2) * s, v, Math.sin(u * Math.PI * 2) * s]
    if (d[1] < -0.35 + 0.95 * d[2] - 0.25 * Math.abs(d[0])) continue
    LOW.push({ p: [d[0] * 0.78, HC[1] + d[1] * 0.95, d[2] * 0.95], n: d, u: 1, v: 0, tag: 0 })
  }
  const groom = (params = hp) => {
    const R = rng(1337)
    const out = []
    for (const r of LOW) {
      const p = scalpStrand('two-block', r, TB, params, FIG, R, (r.p[0] * 7.1 + r.p[1]) % 1)
      if (p && p.length >= 6) out.push({ r, p })
    }
    return out
  }
  const offHull = (x, y, z) => {
    const d = Math.hypot(x - HC[0], y - HC[1], z - HC[2])
    return d - hullRadius(HEAD, (x - HC[0]) / d, (y - HC[1]) / d, (z - HC[2]) / d)
  }
  const ELEV = (r) => (r.p[1] - HC[1]) / TB.ry
  const FRONT = (r) => Math.cos(Math.atan2(r.p[0] - HC[0], r.p[2] - HC[2]))

  it('is listed as a short cut with a comma fringe of its own', () => {
    const s = HAIR_STYLE_BY_ID.get('two-block')
    expect(s).toBeTruthy()
    expect(s.count).toBeGreaterThan(0)
    expect(s.points).toBeLessThanOrEqual(14)
    expect(styleFringe('two-block', 'none')).toBe('comma')
    // picking a fringe replaces it; other styles have none of their own
    expect(styleFringe('two-block', 'blunt')).toBe('blunt')
    expect(styleFringe('pixie', 'none')).toBe('none')
    // the step sits lower at the back (only the nape is clipped there)
    expect(twoBlockStep(-1)).toBeLessThan(twoBlockStep(0))
    expect(twoBlockStep(0)).toBe(twoBlockStep(1))
  })

  it('clips the sides and nape short under a long top', () => {
    const all = groom()
    expect(all.length).toBeGreaterThan(LOW.length * 0.85)
    const clipped = all.filter(({ r }) => ELEV(r) < twoBlockStep(FRONT(r)) - 0.05)
    const top = all.filter(({ r }) => ELEV(r) > twoBlockStep(FRONT(r)) + 0.05)
    expect(clipped.length).toBeGreaterThan(80)
    // 5 mm … 1.5 cm
    const C = clipped.map(({ p }) => len(p))
    for (const l of C) expect(l).toBeLessThan(0.17)
    expect(pctl(C, 0.5)).toBeGreaterThan(0.04)
    // the top: 8–12 cm (its ends layered over the head)
    const L = top.map(({ p }) => len(p))
    expect(pctl(L, 0.5)).toBeGreaterThan(0.6)
    expect(pctl(L, 0.9)).toBeLessThan(1.4)
  })

  it('ends over the sides above the ears: the ears stay visible', () => {
    let beside = 0
    for (const { r, p } of groom()) {
      if (ELEV(r) < twoBlockStep(FRONT(r)) + 0.05) continue
      const t = p.slice(-3)
      // a tip beside the ear (not in front of it, not behind it)
      if (Math.abs(t[0]) < 0.6 || Math.abs(t[2] - TB.ear[2]) > 0.3) continue
      expect(t[1]).toBeGreaterThan(TB.ear[1] + 0.2)
      beside++
    }
    expect(beside).toBeGreaterThan(10)
  })

  it('cuts the comma fringe in separate pieces to the brows, clear of the eyes', () => {
    const all = groom()
    const bangs = all.filter(({ p }) => {
      const t = p.slice(-3)
      return t[2] > 0.5 && t[1] < TB.browY + 0.35 && t[1] > TB.eyeY - 0.4 && Math.abs(t[0]) < 0.6
    })
    expect(bangs.length).toBeGreaterThan(15)
    const tipY = bangs.map(({ p }) => p[p.length - 2])
    // layered: some pieces reach the brows, most end higher (it thins out)
    expect(pctl(tipY, 0.1)).toBeLessThan(TB.browY + 0.05)
    expect(pctl(tipY, 0.9) - pctl(tipY, 0.1)).toBeGreaterThan(0.08)
    // separated pieces: the tips cluster, leaving gaps between them
    const bins = new Set(bangs.map(({ p }) => Math.floor(p[p.length - 3] / 0.04)))
    const span = Math.floor(0.6 / 0.04) * 2
    expect(bins.size).toBeLessThan(span * 0.8)
    for (const { p } of bangs) {
      for (let i = 3; i < p.length; i += 3) {
        // never down over the eyes
        if (Math.abs(p[i]) < TB.rx * 0.6) expect(p[i + 1]).toBeGreaterThan(TB.browY - 0.07)
      }
    }
    // lying on the forehead (a few mm), not a visor
    const off = []
    for (const { p } of bangs)
      for (let i = 3; i < p.length; i += 3)
        if (p[i + 1] < TB.browY + 0.3) off.push(offHull(p[i], p[i + 1], p[i + 2]))
    expect(pctl(off, 0.5)).toBeLessThan(0.06)
  })

  it('puts the volume on the crown, not the sides', () => {
    const height = (params) => {
      let crown = 0
      let sides = 0
      for (const { p } of groom(params)) {
        for (let i = 3; i < p.length; i += 3) {
          const h = offHull(p[i], p[i + 1], p[i + 2])
          if (p[i + 1] > HC[1] + 0.75) crown = Math.max(crown, h)
          else if (Math.abs(p[i]) > 0.7 && p[i + 1] < HC[1] - 0.1) sides = Math.max(sides, h)
        }
      }
      return { crown, sides }
    }
    const mid = height(hp)
    expect(mid.crown).toBeGreaterThan(0.12)
    expect(mid.sides).toBeLessThan(mid.crown * 0.75)
    expect(height({ ...hp, volume: 1 }).crown).toBeGreaterThan(height({ ...hp, volume: 0 }).crown)
  })

  it('grows deterministically', () => {
    const a = groom()
    const b = groom()
    expect(a.length).toBe(b.length)
    for (let i = 0; i < a.length; i += 37) expect(a[i].p).toEqual(b[i].p)
  })
})

describe('Partings', () => {
  const partX = (part) => part * FRAME.rx * 0.38
  it('draws roots near the parting to within a few mm of it, keeping their side and order', () => {
    for (const part of [0, 0.4, -0.6]) {
      const px = partX(part)
      let prev = -Infinity
      for (let k = -40; k <= 40; k++) {
        const dx = (k / 40) * PART_BAND * 1.2
        const r = {
          p: [HC[0] + px + dx, HC[1] + 0.8, HC[2] + 0.4],
          n: [0, 1, 0],
          u: 1,
          v: 0,
          tag: 0
        }
        toParting(r, FRAME, part)
        const nx = r.p[0] - HC[0] - px
        // monotone, same side, outside the band untouched
        expect(nx).toBeGreaterThanOrEqual(prev)
        prev = nx
        if (dx !== 0) expect(Math.sign(nx)).toBe(Math.sign(dx))
        if (Math.abs(dx) >= PART_BAND) expect(nx).toBeCloseTo(dx, 9)
        else expect(Math.abs(nx)).toBeGreaterThanOrEqual(PART_EDGE - 1e-9)
        // (y / z never move)
        expect(r.p[1]).toBe(HC[1] + 0.8)
      }
      // drawn toward the line: 5 mm → under 4 mm, 1 cm → under 8.5 mm
      for (const [d0, max] of [
        [0.05, 0.04],
        [0.1, 0.085]
      ]) {
        const r = {
          p: [HC[0] + px + d0, HC[1] + 0.8, HC[2] + 0.4],
          n: [0, 1, 0],
          u: 1,
          v: 0,
          tag: 0
        }
        toParting(r, FRAME, part)
        expect(r.p[0] - HC[0] - px).toBeLessThan(max)
      }
    }
  })

  it('leaves the back of the head alone (no parting there)', () => {
    const r = { p: [HC[0] + 0.03, HC[1] + 0.5, HC[2] - 0.6], n: [0, 0, -1], u: 1, v: 0, tag: 0 }
    toParting(r, FRAME, 0)
    expect(r.p[0]).toBe(HC[0] + 0.03)
  })

  it('marks fringe roots as pieces with narrower cards', () => {
    const d = unit([0.1, 0.45, 0.88])
    for (const id of ['see-through', 'blunt', 'wispy']) {
      const R = rng(3)
      let marked = 0
      for (let k = 0; k < 30; k++) {
        const r = {
          p: [HC[0] + d[0] * 0.78, HC[1] + d[1] * 0.95, HC[2] + d[2] * 0.95],
          n: d,
          u: 1,
          v: 0,
          tag: 0
        }
        const path = scalpStrand('bob', r, FRAME, { ...hp, part: 0, fringe: id }, FIG, R, 0.5)
        if (path && r.piece) {
          marked++
          expect(r.cardK).toBeLessThan(id === 'blunt' ? 0.85 : 0.6)
        }
      }
      expect(marked, id).toBeGreaterThan(0)
    }
  })
})
