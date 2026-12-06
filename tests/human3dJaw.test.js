// The synthetic lower-face targets (jawTargets.ts) that fill the gaps in
// MakeHuman's chin/jaw set: built at asset parse, symmetric, paired, the
// teeth / tongue / eyes never deformed, and every jaw slider wired to them.
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { parseHumanAsset } from '../src/renderer/src/components/character/human3d/humanAsset'
import {
  JAW_TARGET_NAMES,
  jawBorder
} from '../src/renderer/src/components/character/human3d/jawTargets'
import {
  FACE_GROUPS,
  shapeTargetWeights
} from '../src/renderer/src/components/character/human3d/catalog'
import { applyTargets } from '../src/renderer/src/components/character/human3d/humanMorph'
import {
  measureShape,
  landmarkPositions,
  resolveLandmarks
} from '../src/renderer/src/components/character/human3d/anthropometry'
import { randomFaceShape, seeded } from '../src/renderer/src/components/character/human3d/model3d'
import { defaultModel3D } from '../src/shared/character3d'

let asset
beforeAll(() => {
  const raw = gunzipSync(
    readFileSync('src/renderer/src/components/character/human3d/assets/human3d.bin')
  )
  asset = parseHumanAsset(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
})

/** Dense delta (dm) of a target. */
function dense(name) {
  const t = asset.targets.get(name)
  const out = new Float32Array(asset.vertexCount * 3)
  for (let i = 0; i < t.idx.length; i++)
    for (let c = 0; c < 3; c++) out[t.idx[i] * 3 + c] = t.d[i * 3 + c] * t.scale
  return out
}

function groupVerts(key) {
  return [...new Set(asset.groups[key].quads)]
}

describe('synthetic jaw targets', () => {
  it('adds every synthetic target, each pair the negative of the other', () => {
    for (const n of JAW_TARGET_NAMES) expect(asset.targets.has(n), n).toBe(true)
    const a = dense('x-vline-incr')
    const b = dense('x-vline-decr')
    let max = 0
    for (let i = 0; i < a.length; i++) {
      expect(Math.abs(a[i] + b[i])).toBeLessThan(1e-4)
      max = Math.max(max, Math.abs(a[i]))
    }
    // a real displacement, not a few microns: ≈ 6 mm
    expect(max).toBeGreaterThan(0.04)
    expect(max).toBeLessThan(0.1)
  })

  it('is mirror-symmetric and confined to the lower face', () => {
    const base = asset.base
    for (const n of JAW_TARGET_NAMES) {
      const t = asset.targets.get(n)
      let sx = 0
      for (let i = 0; i < t.idx.length; i++) {
        const v = t.idx[i]
        sx += t.d[i * 3] * t.scale
        // nothing above the cheekbones or behind the ears moves (the
        // aegyo-sal roll sits just under the lower lid margin)
        expect(base[v * 3 + 1], n).toBeLessThan(n.startsWith('x-aegyosal') ? 7.3 : 7.2)
        expect(base[v * 3 + 1], n).toBeGreaterThan(5.5)
      }
      // left and right sideways moves cancel
      expect(Math.abs(sx) / Math.max(1, t.idx.length), n).toBeLessThan(1e-3)
    }
  })

  it('never deforms the teeth, tongue or eyes (the mouth moves as a block)', () => {
    for (const n of JAW_TARGET_NAMES) {
      const d = dense(n)
      for (const g of ['upper-teeth', 'lower-teeth', 'tongue', 'l-eye', 'r-eye']) {
        const vs = groupVerts(g)
        const first = [d[vs[0] * 3], d[vs[0] * 3 + 1], d[vs[0] * 3 + 2]]
        for (const v of vs)
          for (let c = 0; c < 3; c++) expect(Math.abs(d[v * 3 + c] - first[c]), `${n} ${g}`).toBe(0)
        if (g.endsWith('-eye')) expect(Math.hypot(...first), n).toBe(0)
      }
    }
    // the lower-face length carries the teeth down with the mouth
    const lf = dense('x-lowerface-incr')
    expect(lf[groupVerts('lower-teeth')[0] * 3 + 1]).toBeLessThan(-0.02)
  })

  it('traces the mandible border from the chin to the angle', () => {
    const [y0, z0] = jawBorder(0)
    const [y5, z5] = jawBorder(0.5)
    expect(y0).toBeCloseTo(6.17, 2)
    expect(z0).toBeCloseTo(1.3, 2)
    expect(y5).toBeGreaterThan(6.4)
    expect(z5).toBeLessThan(1.05)
  })

  it('exposes a full jaw & chin slider set', () => {
    const jaw = FACE_GROUPS.find((g) => g.id === 'jaw')
    const ids = jaw.sliders.map((s) => s.id)
    for (const id of [
      'chin-width-decr-incr',
      'chin-height-decr-incr',
      'chin-prominent-decr-incr',
      'x-chin-shape',
      'chin-cleft-decr-incr',
      'x-jaw-angle-in-out',
      'chin-bones-decr-incr',
      'x-jaw-angle-backward-forward',
      'x-jawline-decr-incr',
      'x-vline-decr-incr',
      'x-jowl-decr-incr',
      'x-lowerface-decr-incr',
      'chin-prognathism-decr-incr',
      'x-chinfront',
      'x-chinpoint-decr-incr',
      'x-chinpad-decr-incr',
      'x-sulcus-decr-incr',
      'x-chintilt-back-forward',
      'x-facesize-decr-incr'
    ])
      expect(ids).toContain(id)
    for (const s of jaw.sliders) expect(s.ends, s.id).toBeDefined()
    const cheeks = FACE_GROUPS.find((g) => g.id === 'cheeks')
    expect(cheeks.sliders.map((s) => s.id)).toContain('x-cheekhollow-decr-incr')
  })

  it('keeps every synthetic slider out of the randomizer', () => {
    for (let i = 1; i <= 12; i++) {
      const shape = randomFaceShape(seeded(i * 104729 + 7))
      for (const k of Object.keys(shape)) expect(k.startsWith('x-'), k).toBe(false)
    }
  })

  it('moves each chin option the way its label says (measured on the mesh)', () => {
    const cage = new Float32Array(asset.vertexCount * 3)
    const at = (shape) => {
      const s = defaultModel3D()
      Object.assign(s.body, { gender: 0.05, age: 25 })
      s.shape = shape
      applyTargets(asset.base, asset.targets, shapeTargetWeights(s), cage)
      const m = measureShape(asset, cage, { eyes: false })
      const P = landmarkPositions(resolveLandmarks(asset), cage)
      return { m, P }
    }
    const base = at({})
    const d = (shape, key) => at(shape).m[key] - base.m[key]
    // a deeper / smoother crease under the lower lip (≈ ±2.5 mm)
    expect(d({ 'x-sulcus-decr-incr': 1 }, 'mentolabialDepth')).toBeGreaterThan(1.5)
    expect(d({ 'x-sulcus-decr-incr': -1 }, 'mentolabialDepth')).toBeLessThan(-0.8)
    // a fuller chin pad and a pointed profile bring the soft-tissue chin forward
    expect(d({ 'x-chinpad-decr-incr': 1 }, 'chinProjection')).toBeGreaterThan(2)
    expect(d({ 'x-chinpoint-decr-incr': 1 }, 'chinProjection')).toBeGreaterThan(0.3)
    // tilting the chin forward swings its lower edge (gnathion) forward
    const tilt = at({ 'x-chintilt-back-forward': 1 }).P.get('gn')
    expect((tilt[2] - base.P.get('gn')[2]) * 100).toBeGreaterThan(1.5)
    // a smaller lower face: a narrower jaw and mouth, a shorter lower third
    expect(d({ 'x-facesize-decr-incr': -1 }, 'go-go')).toBeLessThan(-4)
    expect(d({ 'x-facesize-decr-incr': -1 }, 'sn-gn')).toBeLessThan(-2)
    expect(d({ 'x-facesize-decr-incr': -1 }, 'ch-ch')).toBeLessThan(-1.5)
    // … that leaves the eyes, nose bridge and cheekbones where they were
    for (const k of ['ex-ex', 'en-en', 'zy-zy'])
      expect(Math.abs(d({ 'x-facesize-decr-incr': -1 }, k)), k).toBeLessThan(0.3)
  })

  it('shapes the chin front and the cheek hollow without touching the profile', () => {
    const lat = dense('x-chinfront-flat')
    const hol = dense('x-cheekhollow-incr')
    const B = asset.base
    let side = 0
    let mid = 0
    let cheek = 0
    for (let v = 0; v < asset.meshVertexCount; v++) {
      const x = B[v * 3]
      const y = B[v * 3 + 1]
      const z = B[v * 3 + 2]
      if (y > 6.2 && y < 6.36 && z > 1.3) {
        if (Math.abs(x) > 0.12 && Math.abs(x) < 0.2) side = Math.max(side, lat[v * 3 + 2])
        if (Math.abs(x) < 0.01) mid = Math.max(mid, lat[v * 3 + 2])
      }
      // the hollow sinks inward (toward the midline) on both sides
      cheek = Math.min(cheek, Math.sign(x) * hol[v * 3])
    }
    expect(side).toBeGreaterThan(0.02) // the chin's sides come forward ≥ 2 mm
    expect(mid).toBeLessThan(0.002) // its centre doesn't
    expect(cheek).toBeLessThan(-0.03)
  })

  it('swells the aegyo-sal under the lower lid, leaving the lid margin and the eye open', () => {
    const ae = dense('x-aegyosal-incr')
    const B = asset.base
    let peak = 0
    let atMargin = 0
    for (let v = 0; v < asset.meshVertexCount; v++) {
      const ax = Math.abs(B[v * 3])
      const y = B[v * 3 + 1]
      if (ax < 0.25 || ax > 0.37) continue
      if (y > 7.18 && y < 7.23) peak = Math.max(peak, ae[v * 3 + 2])
      if (y > 7.25 && y < 7.3)
        atMargin = Math.max(atMargin, Math.hypot(ae[v * 3], ae[v * 3 + 1], ae[v * 3 + 2]))
    }
    expect(peak).toBeGreaterThan(0.01) // ≥ 1 mm forward
    expect(atMargin).toBeLessThan(0.002)
    // the eye opening (lid margins against the eyeball) barely changes
    const cage = new Float32Array(asset.vertexCount * 3)
    const s = defaultModel3D()
    Object.assign(s.body, { gender: 0.05, age: 25 })
    applyTargets(asset.base, asset.targets, shapeTargetWeights(s), cage)
    const m0 = measureShape(asset, cage)
    s.shape = { 'x-aegyosal-decr-incr': 1 }
    applyTargets(asset.base, asset.targets, shapeTargetWeights(s), cage)
    const m1 = measureShape(asset, cage)
    expect(Math.abs(m1.mrd2 - m0.mrd2)).toBeLessThan(0.4)
    expect(Math.abs(m1.mrd1 - m0.mrd1)).toBeLessThan(0.2)
  })
})
