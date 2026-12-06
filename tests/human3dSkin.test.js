import { describe, it, expect } from 'vitest'
import {
  skinProfile,
  skinDiffusion,
  buildSkinLut,
  buildPoreMap,
  fitLidCurves,
  fitParabola,
  evalParabola,
  DEFAULT_LIDS,
  PORE_SLOPE_MAX
} from '../src/renderer/src/components/character/human3d/skinMaps'

describe('pre-integrated skin diffusion', () => {
  it('the profile scatters red furthest', () => {
    const near = skinProfile(0.05)
    const far = skinProfile(2)
    expect(near[2]).toBeGreaterThan(0)
    expect(far[0]).toBeGreaterThan(far[1] * 10)
    expect(far[0]).toBeGreaterThan(far[2] * 10)
  })

  it('is Lambert on flat skin', () => {
    for (const theta of [0, 0.5, 1.2, 1.7, 2.5]) {
      const d = skinDiffusion(theta, 5000)
      for (const c of d) expect(c).toBeCloseTo(Math.max(0, Math.cos(theta)), 2)
    }
  })

  it('bleeds red past the terminator on curved skin', () => {
    const d = skinDiffusion(Math.PI / 2 + 0.15, 3)
    expect(d[0]).toBeGreaterThan(0.02)
    expect(d[0]).toBeGreaterThan(d[1])
    expect(d[1]).toBeGreaterThanOrEqual(d[2] - 1e-6)
    // and the lit side loses a little of its red to it
    const lit = skinDiffusion(0, 3)
    expect(lit[0]).toBeLessThan(1)
    expect(lit[0]).toBeLessThanOrEqual(lit[2] + 1e-6)
  })

  it('builds a monotone LUT whose first row is Lambert', () => {
    const size = 16
    const lut = buildSkinLut(size)
    expect(lut.length).toBe(size * size * 4)
    for (let i = 0; i < size; i++) {
      const ndl = (i / (size - 1)) * 2 - 1
      expect(lut[i * 4]).toBeCloseTo(Math.max(0, ndl), 4)
    }
    for (let j = 0; j < size; j++) {
      for (let i = 1; i < size; i++) {
        const o = (j * size + i) * 4
        for (let c = 0; c < 3; c++) expect(lut[o + c]).toBeGreaterThanOrEqual(lut[o - 4 + c] - 1e-6)
      }
    }
    // the most curved row: warm shadow side
    const o = ((size - 1) * size + Math.round((size - 1) * 0.45)) * 4
    expect(lut[o]).toBeGreaterThan(lut[o + 2])
  })
})

describe('pore derivative map', () => {
  const map = buildPoreMap(128, 3, 12)
  const at = (x, y, c) => map.data[(((y + 128) % 128) * 128 + ((x + 128) % 128)) * 4 + c]

  it('encodes slopes around a flat mean', () => {
    let sx = 0
    let sy = 0
    for (let i = 0; i < 128 * 128; i++) {
      sx += map.data[i * 4] - 127.5
      sy += map.data[i * 4 + 1] - 127.5
    }
    // a periodic height field has zero mean slope
    expect(Math.abs(sx / (128 * 128))).toBeLessThan(1.5)
    expect(Math.abs(sy / (128 * 128))).toBeLessThan(1.5)
    expect(PORE_SLOPE_MAX).toBeGreaterThan(0)
  })

  it('tiles seamlessly (no jump across the wrap)', () => {
    let edge = 0
    let inner = 0
    for (let y = 0; y < 128; y++) {
      edge += Math.abs(at(0, y, 3) - at(127, y, 3))
      inner += Math.abs(at(64, y, 3) - at(63, y, 3))
    }
    expect(edge).toBeLessThan(inner * 2 + 128)
  })

  it('has pores: some deep cavities, mostly open skin', () => {
    let deep = 0
    let open = 0
    for (let i = 0; i < 128 * 128; i++) {
      const c = map.data[i * 4 + 2]
      if (c < 140) deep++
      if (c > 200) open++
    }
    expect(deep).toBeGreaterThan(20)
    expect(open).toBeGreaterThan(128 * 128 * 0.6)
  })
})

describe('eyelid aperture fit', () => {
  it('fits an exact parabola', () => {
    const xs = [-0.6, -0.3, 0, 0.3, 0.6]
    const ys = xs.map((x) => 0.3 + 0.05 * x - 0.4 * x * x)
    const c = fitParabola(
      xs,
      ys,
      xs.map(() => 1)
    )
    expect(c[0]).toBeCloseTo(0.3, 6)
    expect(c[1]).toBeCloseTo(0.05, 6)
    expect(c[2]).toBeCloseTo(-0.4, 6)
  })

  it('recovers the opening from lid vertices hugging a ball', () => {
    const up = [0.28, 0.03, -0.45]
    const low = [-0.32, -0.02, 0.3]
    const pts = []
    const push = (x, y) => {
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y))
      pts.push(x, y, z)
    }
    for (let x = -0.85; x <= 0.85; x += 0.02) {
      const yu = evalParabola(up, x)
      const yl = evalParabola(low, x)
      if (yu <= yl) continue
      // the lids: a few rows of skin above the upper margin, below the lower
      for (let k = 0; k < 4; k++) {
        push(x, yu + k * 0.09)
        push(x, yl - k * 0.09)
      }
    }
    const lids = fitLidCurves(pts, pts.length / 3)
    expect(lids.fitted).toBe(true)
    expect(lids.upper[0]).toBeCloseTo(up[0], 1)
    expect(lids.lower[0]).toBeCloseTo(low[0], 1)
    expect(lids.upper[2]).toBeLessThan(0)
    expect(lids.lower[2]).toBeGreaterThan(0)
  })

  it('falls back to defaults on junk', () => {
    const lids = fitLidCurves([0, 0, 1, 0.1, 0.1, 0.98], 2)
    expect(lids.fitted).toBe(false)
    expect(lids.upper).toEqual(DEFAULT_LIDS.upper)
  })
})

describe('skin tone taming', () => {
  it('leaves plausible skin alone and calms orange picks', async () => {
    const { tameSkinTone, TONE_SAT_KNEE } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    const sat = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c)
    const calm = [0.57, 0.373, 0.268]
    expect(tameSkinTone(calm)).toEqual(calm)
    const orange = [0.27, 0.107, 0.047] // old '#8f5c3d'
    const t = tameSkinTone(orange)
    expect(sat(t)).toBeLessThan(sat(orange))
    expect(sat(t)).toBeGreaterThan(TONE_SAT_KNEE)
    expect(sat(t)).toBeLessThan(0.75)
    expect(t[0]).toBeCloseTo(orange[0], 6) // brightest channel kept
    expect(t[1]).toBeGreaterThan(t[2]) // hue order kept
    expect(tameSkinTone([0, 0, 0])).toEqual([0, 0, 0])
  })

  it('every palette swatch is a plausible skin colour', async () => {
    const { SKIN_TONES } = await import('../src/renderer/src/components/character/human3d/model3d')
    const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    let lastL = Infinity
    for (const hex of SKIN_TONES) {
      const c = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255))
      const sat = (Math.max(...c) - Math.min(...c)) / Math.max(...c)
      expect(sat).toBeLessThan(0.72)
      expect(c[0]).toBeGreaterThan(c[1])
      expect(c[1]).toBeGreaterThan(c[2])
      const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
      expect(L).toBeLessThan(lastL) // fair → deep
      lastL = L
    }
  })
})

describe('iris size', () => {
  it('draws a real 11.8 mm iris whatever the eyeball', async () => {
    const { irisAngleFor, corneaCentre, IRIS_RADIUS_MM, CORNEA_DOME } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    for (const ball of [12, 13.5, 14.7, 16]) {
      const a = irisAngleFor(ball)
      expect(Math.abs(Math.sin(a) * ball - IRIS_RADIUS_MM)).toBeLessThan(0.1)
    }
    // MakeHuman's ≈ 14.7 mm ball → ≈ 0.41 rad (the old fixed 0.52 drew 14.6 mm)
    expect(irisAngleFor(14.7)).toBeGreaterThan(0.4)
    expect(irisAngleFor(14.7)).toBeLessThan(0.43)
    expect(irisAngleFor(NaN)).toBe(irisAngleFor(14.7))
    // the corneal sphere passes through the limbus ring and the dome apex
    const a = 0.41
    const k = corneaCentre(a)
    const rim = Math.hypot(Math.sin(a), Math.cos(a) - k)
    expect(rim).toBeCloseTo(1 + CORNEA_DOME - k, 6)
  })
})

describe('skin types', () => {
  it('every type is a complete, in-range bundle with a valid id + icon', async () => {
    const { SKIN_TYPES, skinTypeBundle, skinTypeLook } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    const { DEFAULT_HUMAN3D, sanitizeModel3D } = await import('../src/shared/character3d')
    const { hasIcon } = await import('../src/renderer/src/components/ui/icons.js')
    const keys = Object.keys(SKIN_TYPES[0].bundle)
    const ids = new Set()
    for (const t of SKIN_TYPES) {
      expect(t.id).toMatch(/^[a-z0-9][a-z0-9_-]{0,39}$/)
      expect(ids.has(t.id)).toBe(false)
      ids.add(t.id)
      expect(Object.keys(t.bundle).sort()).toEqual(keys.slice().sort())
      for (const k of keys) {
        expect(t.bundle[k]).toBeGreaterThanOrEqual(0)
        expect(t.bundle[k]).toBeLessThanOrEqual(1)
        // every bundle key is a real skin state key
        expect(typeof DEFAULT_HUMAN3D.skin[k]).toBe('number')
      }
      expect(hasIcon(t.icon)).toBe(true)
      // a bundle survives the state gate unchanged
      const s = sanitizeModel3D({ skin: skinTypeBundle(t.id) }).skin
      expect(s.type).toBe(t.id)
      for (const k of keys) expect(s[k]).toBeCloseTo(t.bundle[k], 4)
    }
    // the default look IS the natural type
    const nat = skinTypeBundle('natural')
    expect(DEFAULT_HUMAN3D.skin.type).toBe('natural')
    for (const k of keys) expect(DEFAULT_HUMAN3D.skin[k]).toBe(nat[k])
    // unknown ids fall back to natural; only sun-kissed / rugged carry hidden looks
    expect(skinTypeBundle('nope').type).toBe('natural')
    expect(skinTypeLook('sunkissed').tan).toBe(1)
    expect(skinTypeLook('rugged').weather).toBe(1)
    expect(skinTypeLook(undefined)).toEqual({ tan: 0, weather: 0 })
  })

  it('glass skin is the smoothest, most even, most luminous type', async () => {
    const { SKIN_TYPES, skinTypeBundle } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    const g = skinTypeBundle('porcelain')
    for (const t of SKIN_TYPES) {
      if (t.id === 'porcelain') continue
      expect(g.smooth).toBeGreaterThan(t.bundle.smooth)
      expect(g.evenness).toBeGreaterThan(t.bundle.evenness)
      expect(g.glow).toBeGreaterThan(t.bundle.glow)
      expect(g.poreSize).toBeLessThan(t.bundle.poreSize)
    }
    // rosy (cool side of neutral), and matte has no glow / least sheen
    expect(g.undertone).toBeLessThan(0.5)
    const matte = skinTypeBundle('matte')
    expect(matte.glow).toBe(0)
    for (const t of SKIN_TYPES) expect(matte.sheen).toBeLessThanOrEqual(t.bundle.sheen)
  })

  it('undertone shifts hue at equal luminance; pore size maps monotonically', async () => {
    const { undertoneTint, poreScaleFor } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    for (const u of [0, 0.25, 0.5, 0.75, 1]) expect(lum(undertoneTint(u))).toBeCloseTo(1, 6)
    expect(undertoneTint(0.5)).toEqual([1, 1, 1])
    const cool = undertoneTint(0)
    const warm = undertoneTint(1)
    expect(cool[2]).toBeGreaterThan(1) // cool = bluer / pinker
    expect(warm[2]).toBeLessThan(0.9) // warm = golden (less blue)
    expect(warm[0]).toBeGreaterThan(warm[2])
    expect(undertoneTint(NaN)).toEqual([1, 1, 1])
    expect(poreScaleFor(0.5)).toBeCloseTo(1, 6)
    let last = Infinity
    for (let s = 0; s <= 1.0001; s += 0.1) {
      const k = poreScaleFor(s)
      expect(k).toBeLessThan(last)
      last = k
    }
    expect(poreScaleFor(0)).toBeCloseTo(1.6, 6)
    expect(poreScaleFor(1)).toBeCloseTo(1 / 1.6, 6)
  })
})

describe('skin bases', () => {
  it('lists unique ids with Lucide icons, Auto first, and photos that exist', async () => {
    const { SKIN_BASES } = await import('../src/renderer/src/components/character/human3d/skinMaps')
    const fs = await import('node:fs')
    const path = await import('node:path')
    const dir = path.resolve(
      __dirname,
      '../src/renderer/src/components/character/human3d/assets/skin'
    )
    expect(SKIN_BASES[0].id).toBe('auto')
    expect(new Set(SKIN_BASES.map((b) => b.id)).size).toBe(SKIN_BASES.length)
    expect(SKIN_BASES.length).toBeGreaterThanOrEqual(5)
    for (const b of SKIN_BASES) {
      expect(b.id).toMatch(/^[a-z][a-z0-9-]*$/)
      expect(b.icon).toMatch(/^[a-z0-9-]+$/)
      for (const k of [b.clean, b.beauty, b.chroma]) {
        expect(k).toBeGreaterThanOrEqual(0)
        expect(k).toBeLessThanOrEqual(1)
      }
      for (const id of [b.female, b.male].filter(Boolean)) {
        expect(fs.existsSync(path.join(dir, id + '.webp'))).toBe(true)
      }
    }
  })

  it('has a clean base with no beard-zone photo detail and no male photo', async () => {
    const { SKIN_BASE_BY_ID } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    const c = SKIN_BASE_BY_ID.get('clean')
    expect(c.clean).toBe(1)
    expect(c.male).toBeNull()
    expect(SKIN_BASE_BY_ID.get('east-asian').female).toBe('asian-f')
  })

  it('resolves auto from the dominant ancestry, unknown ids as auto', async () => {
    const { resolveSkinBase } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    expect(resolveSkinBase('auto', { asian: 1, african: 0, caucasian: 0 }).id).toBe('east-asian')
    expect(resolveSkinBase('auto', { asian: 0.2, african: 0.6, caucasian: 0.2 }).id).toBe('african')
    expect(resolveSkinBase('auto', { asian: 0.333, african: 0.333, caucasian: 0.334 }).id).toBe(
      'classic'
    )
    expect(resolveSkinBase('nonsense', { asian: 1 }).id).toBe('east-asian')
    expect(resolveSkinBase(undefined).id).toBe('classic')
    expect(resolveSkinBase('clean', { asian: 1 }).id).toBe('clean')
  })

  it('never shows the male photo on a woman', async () => {
    const { SKIN_BASE_BY_ID, malePhotoWeight } =
      await import('../src/renderer/src/components/character/human3d/skinMaps')
    const classic = SKIN_BASE_BY_ID.get('classic')
    for (const g of [0, 0.1, 0.2, 0.3, 0.35]) expect(malePhotoWeight(classic, g)).toBe(0)
    expect(malePhotoWeight(classic, 1)).toBe(1)
    let prev = 0
    for (let g = 0; g <= 1; g += 0.05) {
      const w = malePhotoWeight(classic, g)
      expect(w).toBeGreaterThanOrEqual(prev)
      prev = w
    }
    // single-photo bases: never
    expect(malePhotoWeight(SKIN_BASE_BY_ID.get('clean'), 1)).toBe(0)
  })

  it('sanitizes skin.base: default auto, old saves filled, bad strings rejected', async () => {
    const { sanitizeModel3D, DEFAULT_HUMAN3D } = await import('../src/shared/character3d')
    expect(DEFAULT_HUMAN3D.skin.base).toBe('auto')
    expect(sanitizeModel3D({ skin: { tone: '#e3c6b4' } }).skin.base).toBe('auto')
    expect(sanitizeModel3D({ skin: { base: 'east-asian' } }).skin.base).toBe('east-asian')
    expect(sanitizeModel3D({ skin: { base: '<script>' } }).skin.base).toBe('auto')
    expect(sanitizeModel3D({ skin: { base: 42 } }).skin.base).toBe('auto')
  })
})
