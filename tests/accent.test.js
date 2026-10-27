import { describe, it, expect } from 'vitest'
import {
  parseHex,
  normalizeHex,
  accentVars,
  luminance,
  contrastRatio,
  ACCENT_PRESETS,
  DEFAULT_ACCENT
} from '../src/renderer/src/lib/accent.js'

describe('accent color math', () => {
  it('parses 3- and 6-digit hex with or without #', () => {
    expect(parseHex('#6c8ef5')).toEqual([108, 142, 245])
    expect(parseHex('FFF')).toEqual([255, 255, 255])
    expect(parseHex(' #000 ')).toEqual([0, 0, 0])
  })

  it('rejects junk', () => {
    expect(parseHex('')).toBeNull()
    expect(parseHex('#12345')).toBeNull()
    expect(parseHex('rgb(1,2,3)')).toBeNull()
    expect(parseHex(null)).toBeNull()
    expect(normalizeHex('nope')).toBeNull()
    expect(normalizeHex('#ABC')).toBe('#aabbcc')
  })

  it('derives the default token family exactly as global.css declares it', () => {
    const v = accentVars(DEFAULT_ACCENT)
    expect(v['--accent']).toBe('#6c8ef5')
    expect(v['--accent-rgb']).toBe('108, 142, 245')
    expect(v['--adim']).toBe('rgba(108, 142, 245, 0.14)')
    expect(v['--on-accent']).toBe('#ffffff')
  })

  it('hover is darker than the accent; partner is a different hue', () => {
    for (const { hex } of ACCENT_PRESETS) {
      const v = accentVars(hex)
      expect(luminance(parseHex(v['--accent-hover']))).toBeLessThan(luminance(parseHex(hex)))
      expect(v['--accent-2']).not.toBe(v['--accent'])
      expect(v['--accent-2']).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('flips the on-accent label color for very light accents', () => {
    expect(accentVars('#fff7a0')['--on-accent']).toBe('#11131c')
  })

  it('falls back to the default accent for invalid input', () => {
    expect(accentVars('garbage')['--accent']).toBe(DEFAULT_ACCENT)
  })

  it('handles greys (zero saturation) without NaN', () => {
    const v = accentVars('#808080')
    expect(Object.values(v).join(' ')).not.toMatch(/NaN/)
  })

  it('contrastRatio matches the WCAG reference values', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5)
  })

  describe('WCAG-safe derived tokens (every preset + the awkward mid-tones)', () => {
    const hexes = [...ACCENT_PRESETS.map((p) => p.hex), '#808080', '#ffff00', '#000000', '#ffffff']
    const DARK_TEXT_BG = parseHex('#2a3352')
    const LIGHT_TEXT_BG = parseHex('#cdd5ec')
    const rgb = (v) => parseHex(v)

    it('solid accent fills carry a ≥4.5:1 label, and so do their hover/gradient partners', () => {
      for (const hex of hexes) {
        const v = accentVars(hex)
        const on = rgb(v['--on-accent'])
        for (const k of ['--accent-strong', '--accent-strong-hover', '--accent-strong-2']) {
          expect(contrastRatio(rgb(v[k]), on), `${hex} ${k}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    })

    it('keeps white labels on the default accent', () => {
      expect(accentVars(DEFAULT_ACCENT)['--on-accent']).toBe('#ffffff')
    })

    it('accent text is ≥4.5:1 and the focus colour ≥3:1 on their themes', () => {
      for (const hex of hexes) {
        const v = accentVars(hex)
        expect(contrastRatio(rgb(v['--accent-text-d']), DARK_TEXT_BG), hex).toBeGreaterThanOrEqual(
          4.5
        )
        expect(contrastRatio(rgb(v['--accent-text-l']), LIGHT_TEXT_BG), hex).toBeGreaterThanOrEqual(
          4.5
        )
        expect(contrastRatio(rgb(v['--focus-d']), parseHex('#181c27')), hex).toBeGreaterThanOrEqual(
          3
        )
        expect(contrastRatio(rgb(v['--focus-l']), parseHex('#dde3f0')), hex).toBeGreaterThanOrEqual(
          3
        )
      }
    })
  })
})
