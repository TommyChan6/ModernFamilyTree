import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { contrastRatio, parseHex } from '../src/renderer/src/lib/accent.js'

// WCAG 2.2 AA contrast of the design tokens in every theme (global.css, ink.css,
// medieval.css). Tokens are parsed straight out of the stylesheets, so a
// careless colour tweak fails here instead of shipping unreadable text.
const css = (f) => readFileSync(new URL(`../src/renderer/src/styles/${f}`, import.meta.url), 'utf8')
const GLOBAL = css('global.css')
const INK = css('ink.css')
const MEDIEVAL = css('medieval.css')

/** `--name: value;` declarations of the first rule whose selector line matches. */
function tokens(source, selectorRe) {
  const m = selectorRe.exec(source)
  if (!m) throw new Error(`selector not found: ${selectorRe}`)
  const start = source.indexOf('{', m.index) + 1
  let depth = 1
  let i = start
  while (depth && i < source.length) {
    if (source[i] === '{') depth++
    else if (source[i] === '}') depth--
    i++
  }
  const out = {}
  for (const d of source.slice(start, i - 1).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out[d[1]] = d[2]
      .replace(/!important/, '')
      .replace(/\/\*.*?\*\//g, '')
      .trim()
  }
  return out
}

const DARK = tokens(GLOBAL, /:root,\s*\n?\[data-theme='dark'\]\s*\{/)
const THEMES = {
  dark: DARK,
  light: { ...DARK, ...tokens(GLOBAL, /^\[data-theme='light'\]\s*\{/m) },
  ink: { ...DARK, ...tokens(INK, /:root\[data-theme='ink'\]\s*\{/) },
  medieval: { ...DARK, ...tokens(MEDIEVAL, /:root\[data-theme='medieval'\]\s*\{/) }
}

function resolve(theme, name, depth = 0) {
  let v = theme[name]
  if (v == null || depth > 6) return v
  const ref = /^var\((--[\w-]+)\)$/.exec(v)
  return ref ? resolve(theme, ref[1], depth + 1) : v
}

/** '#rrggbb' | 'rgba(r,g,b,a)' → [r,g,b,a] */
function color(v) {
  const hex = parseHex(v)
  if (hex && /^#/.test(v)) return [...hex, 1]
  const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?\s*\)/.exec(v)
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]]
  throw new Error(`cannot parse colour: ${v}`)
}
const over = ([r, g, b, a], [br, bg, bb]) => [
  r * a + br * (1 - a),
  g * a + bg * (1 - a),
  b * a + bb * (1 - a)
]
const rgbOf = (theme, name) => color(resolve(theme, name))
const ratio = (fg, bg) => contrastRatio(fg.slice(0, 3), bg.slice(0, 3))

// The solid surfaces text / controls sit on.
const SURFACES = ['--bg', '--surface', '--elevated', '--hover']

for (const [name, theme] of Object.entries(THEMES)) {
  describe(`${name} theme tokens`, () => {
    it('body and secondary text reach 4.5:1 on every surface', () => {
      for (const t of ['--t1', '--t2', '--t3']) {
        for (const s of SURFACES) {
          expect(ratio(rgbOf(theme, t), rgbOf(theme, s)), `${t} on ${s}`).toBeGreaterThanOrEqual(
            4.5
          )
        }
      }
    })

    it('form-control borders reach 3:1 against the surface they sit on', () => {
      const border = rgbOf(theme, '--control-border')
      for (const s of ['--bg', '--surface', '--elevated']) {
        const bg = rgbOf(theme, s)
        expect(ratio(over(border, bg), bg), `--control-border on ${s}`).toBeGreaterThanOrEqual(3)
      }
    })

    it('danger text reaches 4.5:1 on the elevated surface', () => {
      expect(
        ratio(rgbOf(theme, '--danger-text'), rgbOf(theme, '--elevated')),
        '--danger-text'
      ).toBeGreaterThanOrEqual(4.5)
    })

    it('white label on the solid danger fill reaches 4.5:1', () => {
      expect(ratio([255, 255, 255, 1], rgbOf(theme, '--danger-solid'))).toBeGreaterThanOrEqual(4.5)
    })

    it('status and kinship hues used as text reach 4.5:1 on elevated', () => {
      for (const t of [
        '--pink',
        '--amber',
        '--green',
        '--kin-blood',
        '--kin-spouse',
        '--kin-marriage',
        '--kin-step',
        '--kin-social',
        '--kin-distant'
      ]) {
        expect(ratio(rgbOf(theme, t), rgbOf(theme, '--elevated')), t).toBeGreaterThanOrEqual(4.5)
      }
    })
  })
}

describe('theme accents', () => {
  it('ink and medieval ship a fixed, readable accent family (labels, text, focus)', () => {
    for (const name of ['ink', 'medieval']) {
      const th = THEMES[name]
      expect(ratio(rgbOf(th, '--on-accent'), rgbOf(th, '--accent-strong'))).toBeGreaterThanOrEqual(
        4.5
      )
      expect(ratio(rgbOf(th, '--accent-text'), rgbOf(th, '--hover'))).toBeGreaterThanOrEqual(4.5)
      expect(ratio(rgbOf(th, '--focus-color'), rgbOf(th, '--hover'))).toBeGreaterThanOrEqual(3)
    }
  })

  it('the default accent fallback tokens match accentVars() for the default accent', async () => {
    const { accentVars, DEFAULT_ACCENT } = await import('../src/renderer/src/lib/accent.js')
    const v = accentVars(DEFAULT_ACCENT)
    for (const k of [
      '--accent-strong',
      '--accent-strong-hover',
      '--accent-strong-2',
      '--accent-text-d',
      '--accent-text-l',
      '--focus-d',
      '--focus-l'
    ]) {
      expect(DARK[k], k).toBe(v[k])
    }
  })
})
