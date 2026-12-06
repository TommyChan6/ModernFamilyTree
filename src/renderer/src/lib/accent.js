// The user-selectable accent color (Settings → General → Accent).
//
// Pure color math: from one hex color derive the whole accent token family
// that styles/global.css defines (`--accent`, `--accent-rgb`, `--accent-hover`,
// `--accent-2`, `--adim`). The store applies the result to <html> inline, so it
// wins over the stylesheet defaults in both themes.

// Kith 千丝's Imperial vermilion (宫墙红) — the brand default.
export const DEFAULT_ACCENT = '#a83221'

export const ACCENT_PRESETS = [
  { id: 'vermilion', hex: '#a83221' },
  { id: 'periwinkle', hex: '#6c8ef5' },
  { id: 'violet', hex: '#9b7cf5' },
  { id: 'rose', hex: '#f06292' },
  { id: 'coral', hex: '#ff7a59' },
  { id: 'amber', hex: '#f0a020' },
  { id: 'emerald', hex: '#2fbf82' },
  { id: 'teal', hex: '#22b3c4' },
  { id: 'sky', hex: '#3fa2f5' }
]

/** '#abc' | '#aabbcc' (any case, optional #) → [r,g,b], or null. */
export function parseHex(hex) {
  const s = String(hex ?? '')
    .trim()
    .replace(/^#/, '')
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return null
  const full = s.length === 3 ? [...s].map((c) => c + c).join('') : s
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex([r, g, b]) {
  const h = (v) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`
}

/** Normalize to a lowercase 6-digit hex, or null when unparseable. */
export function normalizeHex(hex) {
  const rgb = parseHex(hex)
  return rgb ? toHex(rgb) : null
}

function rgbToHsl([r, g, b]) {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return [h * 60, s, l]
}

function hslToRgb([h, s, l]) {
  h = (((h % 360) + 360) % 360) / 360
  if (s === 0) return [l * 255, l * 255, l * 255]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const f = (t) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]
}

/** Relative luminance (WCAG) of an [r,g,b] color, 0..1. */
export function luminance([r, g, b]) {
  const c = (v) => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b)
}

/** WCAG contrast ratio (1..21) between two [r,g,b] colors. */
export function contrastRatio(a, b) {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/**
 * Nudge a color's lightness (dir −1 darker, +1 lighter) in 1% steps, keeping
 * hue and saturation, until it reaches `min`:1 against `other`. Returns the
 * color unchanged when it already passes.
 */
export function fitContrast(rgb, other, min, dir) {
  if (contrastRatio(rgb, other) >= min) return rgb
  const [h, s, l] = rgbToHsl(rgb)
  let cur = rgb
  for (let i = 1; i <= 100; i++) {
    const nl = Math.min(1, Math.max(0, l + dir * 0.01 * i))
    cur = hslToRgb([h, s, nl]).map(Math.round)
    if (contrastRatio(cur, other) >= min || nl === 0 || nl === 1) break
  }
  return cur
}

const WHITE = [255, 255, 255]
export const ON_ACCENT_DARK = '#11131c'
const ON_ACCENT_DARK_RGB = parseHex(ON_ACCENT_DARK)
// Worst-case surfaces accent-coloured TEXT sits on: an accent-tinted chip on
// the theme's elevated/hover surface. Fitting against these keeps every
// `--accent-text` use (badges, chips, soft buttons) at 4.5:1 or better.
const TEXT_BG_DARK = parseHex('#2a3352')
const TEXT_BG_LIGHT = parseHex('#cdd5ec')
const FOCUS_BG_DARK = parseHex('#181c27')
const FOCUS_BG_LIGHT = parseHex('#dde3f0')

/**
 * The CSS custom properties for an accent. Invalid input falls back to the
 * default accent. Contrast-safe variants (WCAG 2.2 AA) are derived alongside:
 *  - `--on-accent` / `--accent-strong*`: label colour + fill for SOLID accent
 *    surfaces (primary buttons). Mid-tone accents keep white text on a slightly
 *    deepened fill; light accents (amber, teal…) take near-black text on the
 *    vivid accent. Always ≥4.5:1.
 *  - `--accent-text-d/-l`: the accent as TEXT on dark / light surfaces (≥4.5:1).
 *  - `--focus-d/-l`: the accent as a focus indicator on dark / light (≥3:1).
 * The theme CSS picks the -d or -l member (global.css `--accent-text`/`--focus-color`).
 */
export function accentVars(hex) {
  const rgb = parseHex(hex) ?? parseHex(DEFAULT_ACCENT)
  const [h, s, l] = rgbToHsl(rgb)
  const hover = hslToRgb([h, s, Math.max(0, l - 0.07)])
  // Gradient partner: a hue step toward violet/pink, same energy.
  const partner = hslToRgb([h + 38, Math.min(1, s * 1.05), Math.min(0.72, l + 0.02)])

  // Solid-fill family: white text where it is (nearly) reachable, else dark text.
  const whiteRatio = contrastRatio(rgb, WHITE)
  const useWhite = whiteRatio >= 2.9
  const text = useWhite ? WHITE : ON_ACCENT_DARK_RGB
  const dir = useWhite ? -1 : 1
  const fit = (c) => fitContrast(c.map(Math.round), text, 4.7, dir)
  const strong = fit(rgb)
  const [sh, ss, sl] = rgbToHsl(strong)
  const strongHover = fit(hslToRgb([sh, ss, Math.min(1, Math.max(0, sl + dir * 0.05))]))
  const strongPartner = fit(partner)

  return {
    '--accent': toHex(rgb),
    '--accent-rgb': rgb.join(', '),
    '--accent-hover': toHex(hover),
    '--accent-2': toHex(partner),
    '--on-accent': useWhite ? '#ffffff' : ON_ACCENT_DARK,
    '--accent-strong': toHex(strong),
    '--accent-strong-hover': toHex(strongHover),
    '--accent-strong-2': toHex(strongPartner),
    '--accent-text-d': toHex(fitContrast(rgb, TEXT_BG_DARK, 4.5, 1)),
    '--accent-text-l': toHex(fitContrast(rgb, TEXT_BG_LIGHT, 4.5, -1)),
    '--focus-d': toHex(fitContrast(rgb, FOCUS_BG_DARK, 3.2, 1)),
    '--focus-l': toHex(fitContrast(rgb, FOCUS_BG_LIGHT, 3.2, -1)),
    '--adim': `rgba(${rgb.join(', ')}, 0.14)`
  }
}
