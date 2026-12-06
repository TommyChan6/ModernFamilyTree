// The 3D creator's look data: studio light presets (studio.ts) and the
// fabric shading table (fabricMaterial.ts).
import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import {
  LIGHT_PRESETS,
  LIGHT_BY_ID,
  lightDir
} from '../src/renderer/src/components/character/human3d/studio'
import {
  FABRICS,
  FABRIC_PARAMS,
  WEAVE
} from '../src/renderer/src/components/character/human3d/fabricMaterial'
import { resolveIcon } from '../src/renderer/src/components/ui/icons.js'
import en from '../src/renderer/src/i18n/locales/en.js'
import zhHans from '../src/renderer/src/i18n/locales/zh-Hans.js'
import zhHant from '../src/renderer/src/i18n/locales/zh-Hant.js'
import nb from '../src/renderer/src/i18n/locales/nb.js'

const HEX = /^#[0-9a-f]{6}$/i
const lum = (hex) => {
  const c = new THREE.Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}
/** Light falling on a face-forward surface (normal +z) from a lamp. */
const onFace = (l) => Math.max(0, lightDir(l.az, l.el).z) * l.intensity

describe('studio light presets', () => {
  it('has unique ids, the portrait studio first (the default), and a beauty preset', () => {
    const ids = LIGHT_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids[0]).toBe('studio')
    expect(LIGHT_BY_ID.get('beauty')).toBeTruthy()
  })

  it('labels every preset in all four locales and uses a known icon', () => {
    for (const p of LIGHT_PRESETS) {
      for (const loc of [en, zhHans, zhHant, nb]) expect(loc.human3d.light[p.id]).toBeTruthy()
      expect(resolveIcon(p.icon)).toBe(p.icon)
    }
  })

  it('keeps every colour a hex and every number in range', () => {
    for (const p of LIGHT_PRESETS) {
      const colours = [
        ...p.bg,
        p.halo[0],
        ...p.floor,
        p.key.color,
        p.fill.color,
        p.rimA.color,
        p.rimB.color,
        p.ambient[0],
        p.ambient[1],
        p.glow,
        p.podium,
        p.motes[0],
        p.grade.lift,
        p.grade.gain
      ]
      for (const c of colours) expect(c).toMatch(HEX)
      expect(p.exposure).toBeGreaterThan(0.6)
      expect(p.exposure).toBeLessThan(1.4)
      expect(p.grade.sat).toBeGreaterThanOrEqual(0)
      expect(p.grade.vignette).toBeLessThanOrEqual(0.6)
      if (p.bloomThreshold !== undefined) expect(p.bloomThreshold).toBeGreaterThan(0.5)
    }
  })

  it('lights the default studio flatteringly: neutral backdrop, ≈ 2–4 : 1 key to fill, rims behind', () => {
    const s = LIGHT_BY_ID.get('studio')
    // a neutral grey seamless (no purple cast): channels within a few levels
    for (const c of [...s.bg, s.halo[0]]) {
      const { r, g, b } = new THREE.Color(c)
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(0.03)
    }
    // mid-key, not a dark void
    expect(lum(s.bg[1])).toBeGreaterThan(0.1)
    const key = onFace(s.key)
    const fill = onFace(s.fill)
    expect(key / fill).toBeGreaterThan(2)
    expect(key / fill).toBeLessThan(4)
    for (const rim of [s.rimA, s.rimB]) expect(Math.abs(rim.az)).toBeGreaterThan(120)
    // a near-white key (a warm key turns white shirts peach)
    const k = new THREE.Color(s.key.color)
    expect(k.b / k.r).toBeGreaterThan(0.85)
  })

  it('builds the beauty preset as a high-key clamshell with a ring catchlight', () => {
    const b = LIGHT_BY_ID.get('beauty')
    expect(Math.abs(b.key.az)).toBeLessThan(25)
    expect(b.key.el).toBeGreaterThan(20)
    expect(Math.abs(b.fill.az)).toBeLessThan(10)
    expect(b.fill.el).toBeLessThan(0)
    expect(b.ring).toBeGreaterThan(0)
    expect(lum(b.bg[1])).toBeGreaterThan(0.75)
    expect(b.grade.vignette).toBeLessThan(0.1)
  })
})

describe('fabric shading table', () => {
  it('has parameters for every fabric id, in range', () => {
    const weaves = new Set(Object.values(WEAVE))
    for (const f of FABRICS) {
      const p = FABRIC_PARAMS[f]
      expect(p, f).toBeTruthy()
      expect(p.rough).toBeGreaterThan(0)
      expect(p.rough).toBeLessThanOrEqual(1)
      expect(p.aniso).toBeGreaterThanOrEqual(0)
      expect(p.aniso).toBeLessThanOrEqual(1)
      expect(p.wrap).toBeGreaterThanOrEqual(0)
      expect(p.wrap).toBeLessThan(1)
      expect(weaves.has(p.weave)).toBe(true)
      expect(p.scale).toBeGreaterThan(0)
    }
  })

  it('shades silk and satin anisotropically (soft bands, not a leather glare) and cotton with fuzz', () => {
    for (const f of ['silk', 'satin']) {
      const p = FABRIC_PARAMS[f]
      expect(p.aniso).toBeGreaterThanOrEqual(0.5)
      expect(p.specTint).toBeGreaterThan(0.3)
      expect(p.clear).toBe(0)
    }
    expect(FABRIC_PARAMS.satin.rough).toBeLessThan(FABRIC_PARAMS.silk.rough)
    // fibre fabrics: Charlie fuzz on, no plastic Fresnel rim
    for (const f of ['cotton', 'jersey', 'knit', 'wool', 'denim', 'linen', 'canvas']) {
      const p = FABRIC_PARAMS[f]
      expect(p.sheen, f).toBeGreaterThan(0.3)
      expect(p.f90, f).toBeLessThanOrEqual(0.6)
      expect(p.spec, f).toBeLessThan(1)
    }
    expect(FABRIC_PARAMS.velvet.velvet).toBeGreaterThan(0)
    expect(FABRIC_PARAMS.knit.wrap).toBeGreaterThan(FABRIC_PARAMS.leather.wrap)
  })
})
