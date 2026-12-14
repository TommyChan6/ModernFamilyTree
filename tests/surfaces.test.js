import { describe, it, expect } from 'vitest'
import {
  SURFACES,
  SURFACE_IDS,
  THEME_SURFACE,
  surfaceById,
  surfaceVariant
} from '../src/renderer/src/lib/surfaces/index'
import { tileStats, hexRGB, relLuminance } from '../src/renderer/src/lib/surfaces/core'
import {
  LAYER_PAD,
  SURFACE_TILE_CSS,
  ZOOM_MAX,
  ZOOM_MIN,
  frameBorderCss,
  nineSliceOps,
  parseCssColor,
  reliefFilter,
  resolveSurface,
  sanitizeBackdrop,
  surfaceDepth,
  surfaceLayerTransform,
  surfaceTileSize,
  surfaceTransformCss,
  surfaceZoom,
  unit
} from '../src/renderer/src/lib/surfaces/backdropMath'
import { LUCIDE } from '../src/renderer/src/components/ui/lucideIcons.js'
import { GRAPH_THEMES, THEME_KEYS } from '../src/renderer/src/components/graph/graphThemes.js'
import {
  VIEW_CHAPTERS,
  STYLE_ENTRIES,
  SURFACE_KEYS
} from '../src/renderer/src/components/style/styleCatalog'

// ── Pixel helpers ──────────────────────────────────────────────────────────
const lumAt = (px, i) => relLuminance(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255)

/** Mean |Δ luminance| between column a and column b (rows y0..y1), or rows. */
function colStep(px, size, a, b, y0 = 0, y1 = size) {
  let s = 0
  for (let y = y0; y < y1; y++)
    s += Math.abs(lumAt(px, (y * size + a) * 4) - lumAt(px, (y * size + b) * 4))
  return s / (y1 - y0)
}
function rowStep(px, size, a, b, x0 = 0, x1 = size) {
  let s = 0
  for (let x = x0; x < x1; x++)
    s += Math.abs(lumAt(px, (a * size + x) * 4) - lumAt(px, (b * size + x) * 4))
  return s / (x1 - x0)
}
const quantile = (arr, q) => {
  const s = [...arr].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
/** A seam is a step well above what neighbouring interior columns show. */
function seamLimit(steps) {
  return Math.max(3 * quantile(steps, 0.5), quantile(steps, 0.97)) + 0.004
}

const VARIANTS = ['light', 'dark']
const SIZES = [128, 256]
const KIT_IDS = [
  'paper',
  'papyrus',
  'silk',
  'bamboo',
  'stone',
  'marble',
  'slate',
  'bronze',
  'clay',
  'wood'
]

// Paint each (surface, variant, size) once and share it between the checks.
const tiles = new Map()
function tile(def, variant, size) {
  const key = `${def.id}|${variant}|${size}`
  if (!tiles.has(key)) tiles.set(key, def.paint(variant, size, 1))
  return tiles.get(key)
}

describe('surface registry', () => {
  it('lists the ten designed surfaces, unique, in picker order', () => {
    expect(SURFACE_IDS).toEqual(KIT_IDS)
    expect(new Set(SURFACE_IDS).size).toBe(SURFACE_IDS.length)
    expect(SURFACES.map((s) => s.id)).toEqual(SURFACE_IDS)
  })

  it('looks surfaces up by id and picks the variant by theme lightness', () => {
    expect(surfaceById('stone')?.id).toBe('stone')
    expect(surfaceById('granite')).toBe(null)
    expect(surfaceById(THEME_SURFACE)).toBe(null)
    expect(surfaceById(undefined)).toBe(null)
    expect(surfaceVariant(true)).toBe('light')
    expect(surfaceVariant(false)).toBe('dark')
  })
})

describe.each(SURFACES.map((s) => [s.id, s]))('surface %s', (id, def) => {
  it('has a registered Lucide icon and parseable tones', () => {
    expect(typeof def.icon).toBe('string')
    expect(LUCIDE[def.icon], `icon ${def.icon}`).toBeTruthy()
    for (const v of VARIANTS) {
      const tone = def.tones[v]
      expect(tone.base).toMatch(/^#[0-9a-f]{6}$/i)
      expect(tone.ink).toMatch(/^#[0-9a-f]{6}$/i)
      expect(parseCssColor(tone.relief.shadow), `${v} relief.shadow`).not.toBe(null)
      expect(parseCssColor(tone.relief.light), `${v} relief.light`).not.toBe(null)
    }
  })

  for (const variant of VARIANTS)
    for (const size of SIZES) {
      it(`${variant} ${size}: opaque, sized, deterministic`, () => {
        const a = tile(def, variant, size)
        expect(a).toBeInstanceOf(Uint8ClampedArray)
        expect(a.length).toBe(size * size * 4)
        for (let i = 3; i < a.length; i += 4)
          if (a[i] !== 255) throw new Error(`alpha ${a[i]} at ${i}`)
        const b = def.paint(variant, size, 1)
        let diff = 0
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++
        expect(diff).toBe(0)
      })

      it(`${variant} ${size}: tiles seamlessly`, () => {
        const px = tile(def, variant, size)
        const cols = [],
          rows = []
        for (let x = 0; x + 1 < size; x++) cols.push(colStep(px, size, x, x + 1))
        for (let y = 0; y + 1 < size; y++) rows.push(rowStep(px, size, y, y + 1))
        expect(colStep(px, size, size - 1, 0), 'x wrap').toBeLessThanOrEqual(seamLimit(cols))
        expect(rowStep(px, size, size - 1, 0), 'y wrap').toBeLessThanOrEqual(seamLimit(rows))
      })

      it(`${variant} ${size}: calm enough to draw on, base ≈ the mean`, () => {
        const st = tileStats(tile(def, variant, size))
        if (variant === 'light') {
          expect(st.mean).toBeGreaterThanOrEqual(0.42)
          expect(st.mean).toBeLessThanOrEqual(0.88)
          expect(st.std).toBeLessThanOrEqual(0.07)
        } else {
          expect(st.mean).toBeGreaterThanOrEqual(0.006)
          expect(st.mean).toBeLessThanOrEqual(0.06)
          expect(st.std).toBeLessThanOrEqual(0.03)
        }
        const base = hexRGB(def.tones[variant].base)
        for (let c = 0; c < 3; c++)
          expect(Math.abs(base[c] - st.meanRGB[c]), `base channel ${c}`).toBeLessThanOrEqual(0.06)
      })
    }

  if (def.frame)
    it('frame: centre transparent, edge bands repeat seamlessly', () => {
      const fr = def.frame
      expect(fr.slice).toBeGreaterThan(0.08)
      expect(fr.slice).toBeLessThan(0.3)
      for (const v of VARIANTS) {
        const S = 256
        const px = fr.paint(v, S)
        expect(px.length).toBe(S * S * 4)
        const B = Math.round(fr.slice * S)
        // the centre (inside the border, with a little feather allowance)
        const m = Math.ceil(B * 1.25) + 2
        for (let y = m; y < S - m; y += 3)
          for (let x = m; x < S - m; x += 3) {
            const a = px[(y * S + x) * 4 + 3]
            if (a > 8) throw new Error(`${v}: centre alpha ${a} at ${x},${y}`)
          }
        // something is drawn in the border
        let ink = 0
        for (let y = 0; y < B; y++)
          for (let x = 0; x < S; x++) ink += px[(y * S + x) * 4 + 3] > 0 ? 1 : 0
        expect(ink, `${v}: empty top band`).toBeGreaterThan(B * S * 0.2)
        // each edge band is repeated by border-image: its last column must
        // run on into its first (top / bottom bands), rows for left / right
        const steps = []
        for (let x = B; x + 1 < S - B; x++) steps.push(colStep(px, S, x, x + 1, 0, B))
        const lim = seamLimit(steps) + 0.01
        expect(colStep(px, S, S - B - 1, B, 0, B), `${v}: top band`).toBeLessThanOrEqual(lim)
        expect(colStep(px, S, S - B - 1, B, S - B, S), `${v}: bottom band`).toBeLessThanOrEqual(lim)
        const rsteps = []
        for (let y = B; y + 1 < S - B; y++) rsteps.push(rowStep(px, S, y, y + 1, 0, B))
        const rlim = seamLimit(rsteps) + 0.01
        expect(rowStep(px, S, S - B - 1, B, 0, B), `${v}: left band`).toBeLessThanOrEqual(rlim)
        expect(rowStep(px, S, S - B - 1, B, S - B, S), `${v}: right band`).toBeLessThanOrEqual(rlim)
      }
    })
})

describe('surface backdrop math', () => {
  it('zooms gently and clamps', () => {
    expect(surfaceZoom(1)).toBe(1)
    expect(surfaceZoom(2)).toBeCloseTo(Math.pow(2, 0.3), 6)
    expect(surfaceZoom(0.01)).toBe(ZOOM_MIN)
    expect(surfaceZoom(1000)).toBe(ZOOM_MAX)
    expect(surfaceZoom(NaN)).toBe(1)
    expect(surfaceZoom(undefined)).toBe(1)
  })

  it('slides the tile layer by the pan, modulo one scaled tile', () => {
    for (const t of [
      { x: 0, y: 0, k: 1 },
      { x: 123.4, y: -987.6, k: 1 },
      { x: -40000, y: 2500, k: 2.7 },
      { x: 17, y: 9, k: 0.2 }
    ])
      for (const depth of [1, 0.4]) {
        const { x, y, s } = surfaceLayerTransform(t, depth)
        const ts = SURFACE_TILE_CSS * s
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThan(ts + 1e-9)
        // the lattice (layer origin −PAD + x) lands on the camera's pan × depth
        const lat = (v, o) => ((((v - o) % ts) + ts) % ts) % ts
        const r = lat(-LAYER_PAD + x, t.x * depth)
        expect(Math.min(r, ts - r)).toBeLessThan(1e-6)
        const r2 = lat(-LAYER_PAD + y, t.y * depth)
        expect(Math.min(r2, ts - r2)).toBeLessThan(1e-6)
      }
  })

  it('panning by a whole tile changes nothing; panning 1 px moves 1 px', () => {
    const a = surfaceLayerTransform({ x: 10, y: 20, k: 1 })
    const b = surfaceLayerTransform({ x: 10 + SURFACE_TILE_CSS, y: 20 - SURFACE_TILE_CSS, k: 1 })
    expect(b.x).toBeCloseTo(a.x, 9)
    expect(b.y).toBeCloseTo(a.y, 9)
    const c = surfaceLayerTransform({ x: 11, y: 20, k: 1 })
    expect(c.x - a.x).toBeCloseTo(1, 9)
    expect(surfaceTransformCss({ x: 0, y: 0, k: 1 })).toMatch(
      /^translate3d\(.+\) scale\(1\.0000\)$/
    )
  })

  it('keeps the layer covering the view at every scale', () => {
    // layer left = −PAD + x ≤ 0 and its right edge (W/ZOOM_MIN + 2·PAD)·s ≥ W
    for (const k of [0.1, 0.5, 1, 2, 4])
      for (const W of [320, 1280, 3840]) {
        const { x, s } = surfaceLayerTransform({ x: 333, y: 0, k })
        expect(-LAYER_PAD + x).toBeLessThanOrEqual(0)
        expect(-LAYER_PAD + x + (W / ZOOM_MIN + 2 * LAYER_PAD) * s).toBeGreaterThanOrEqual(W)
      }
  })

  it('follows the pan less under a perspective tilt', () => {
    expect(surfaceDepth(0)).toBe(1)
    expect(surfaceDepth(1)).toBeCloseTo(0.25, 9)
    expect(surfaceDepth(5)).toBeCloseTo(0.25, 9)
    expect(surfaceDepth(-1)).toBe(1)
  })

  it('sizes tiles by device pixel ratio and frames by slice', () => {
    expect(surfaceTileSize(1)).toBe(512)
    expect(surfaceTileSize(1.25)).toBe(512)
    expect(surfaceTileSize(2)).toBe(1024)
    expect(surfaceTileSize(0)).toBe(512)
    expect(frameBorderCss(0.18)).toBe(46)
  })

  it('resolves settings, falling back to the theme for unknown values', () => {
    expect(resolveSurface('theme', true)).toBe(null)
    expect(resolveSurface('granite', true)).toBe(null)
    expect(resolveSurface(null, false)).toBe(null)
    const r = resolveSurface('clay', false)
    expect(r.def.id).toBe('clay')
    expect(r.variant).toBe('dark')
    expect(sanitizeBackdrop('wood')).toBe('wood')
    expect(sanitizeBackdrop('granite')).toBe('theme')
    expect(sanitizeBackdrop(3)).toBe('theme')
    expect(unit(2, 0)).toBe(1)
    expect(unit(-1, 0)).toBe(0)
    expect(unit('x', 0.3)).toBe(0.3)
  })

  it('builds the carved-in filter from the relief colours', () => {
    const relief = { shadow: 'rgba(0, 0, 0, 0.4)', light: 'rgba(255, 255, 255, 0.5)' }
    expect(reliefFilter(relief, 0)).toBe('none')
    expect(reliefFilter(null, 1)).toBe('none')
    expect(reliefFilter({ shadow: 'oops', light: '#fff' }, 1)).toBe('none')
    const f = reliefFilter(relief, 1)
    expect(f.match(/drop-shadow/g).length).toBe(2)
    // shadow up-left, light down-right, a sub-pixel blur
    expect(f).toMatch(/^drop-shadow\(-[\d.]+px -[\d.]+px [\d.]+px rgba\(0,0,0,/)
    expect(f).toMatch(/drop-shadow\([\d.]+px [\d.]+px [\d.]+px rgba\(255,255,255,/)
    // a bigger export pushes the offsets out
    const off = (s) => +s.match(/-([\d.]+)px/)[1]
    expect(off(reliefFilter(relief, 1, 3))).toBeGreaterThan(off(f))
    expect(parseCssColor('#a0b0c0')).toEqual([160, 176, 192, 1])
    expect(parseCssColor('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1])
  })

  it('lays a frame out like CSS border-image round', () => {
    const W = 1000,
      H = 600,
      B = 40,
      img = 512,
      slice = 0.18
    const ops = nineSliceOps(W, H, B, img, slice)
    expect(ops.length).toBeGreaterThan(8)
    const s = Math.round(slice * img)
    // the four corners
    expect(ops[0]).toEqual([0, 0, s, s, 0, 0, B, B])
    expect(ops[3]).toEqual([img - s, img - s, s, s, W - B, H - B, B, B])
    // the top edge pieces tile the span between the corners exactly
    const top = ops.filter((o) => o[1] === 0 && o[0] === s && o[5] === 0)
    const span = top.reduce((a, o) => a + o[6], 0)
    expect(span).toBeCloseTo(W - 2 * B, 6)
    const w0 = top[0][6]
    for (const o of top) expect(o[6]).toBeCloseTo(w0, 9)
    // each piece is close to the edge's natural length at this border width
    expect(Math.abs(w0 - ((img - 2 * s) * B) / s)).toBeLessThan(w0 * 0.5 + 1)
    expect(nineSliceOps(50, 50, 40, img, slice)).toEqual([])
  })
})

describe('surfaces in the style studio and presets', () => {
  it('both the graph and the timeline have a Surface chapter with its keys', () => {
    for (const view of ['graph', 'timeline']) {
      const ch = VIEW_CHAPTERS[view].find((c) => c.id === 'surface')
      expect(ch, view).toBeTruthy()
      expect(ch.keys).toEqual(SURFACE_KEYS)
      for (const key of SURFACE_KEYS)
        expect(STYLE_ENTRIES.some((e) => e.scope === view && e.key === key)).toBe(true)
    }
  })

  it('every graph preset names its surface; the old looks keep the theme', () => {
    expect(THEME_KEYS.has('backdrop')).toBe(true)
    expect(THEME_KEYS.has('backdropRelief')).toBe(true)
    const surfaced = GRAPH_THEMES.filter((t) => t.settings.backdrop !== 'theme')
    expect(surfaced.map((t) => t.id).sort()).toEqual(['scroll', 'stele', 'tablet', 'woodcut'])
    for (const t of GRAPH_THEMES) {
      expect(sanitizeBackdrop(t.settings.backdrop)).toBe(t.settings.backdrop)
      expect(unit(t.settings.backdropRelief, -1)).toBe(t.settings.backdropRelief)
    }
    expect(GRAPH_THEMES.find((t) => t.id === 'classic').settings.backdrop).toBe('theme')
  })
})
