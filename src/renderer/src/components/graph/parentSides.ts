// Mother / father line colours — pure, no store / Three.js.
//
// "Colour parent lines by side" (Style Studio → Whole app → Palette) paints
// every parent → child bond in its PARENT's side colour: father-side and
// mother-side, '' = follow the palette's male / female gender colours. The side
// is read from the gender slot's gradient position `gender_t` (0 = the male end
// of the palette … 1 = the female end), so custom genders and sliders land
// in between as a mix; a parent with no gender value leaves the bond alone.
// The Focus → Lineage lens (Paternal / Maternal) uses the same colours.
//
// Which bonds count: relationship types whose registry `symmetryRole` is
// 'vertical' (parent_child, adopted and custom vertical types) — never type
// literals. person_a / the link's source is the parent.

import { lerpColorHex } from '../../../../shared/fields'

export interface SideSettings {
  maleColor: string
  femaleColor: string
  parentChildColor?: string
  adoptedColor?: string
  fatherColor?: string
  motherColor?: string
  parentSides?: boolean
  parentSideFade?: boolean
}

export interface SideParent {
  gender?: string | null
  gender_t?: number | null
}

export interface SideLink {
  type: string
  person_a_id?: string
  source?: unknown
}

/** How far toward the child's normal line colour the gradient fades (the
 *  child end keeps 70% of the side colour — the parent-child purple sits
 *  between the default blue and pink, so a deeper fade made both sides read
 *  as the same purple). */
export const SIDE_FADE = 0.3
/** Side colours are kept at least this light (OKLab L) on dark grounds… */
export const DARK_MIN_L = 0.76
/** …and at most this light on light grounds, so both read as lines. */
export const LIGHT_MAX_L = 0.58

/** What the lines are drawn over: 'dark' / 'light' (null = as picked). */
export type SideGround = 'dark' | 'light' | null
/** How much of the adopted line colour an adoptive bond keeps under its side. */
export const ADOPTED_SOFTEN = 0.3

const HEX = /^#[0-9a-f]{6}$/i

// ── OKLab (the same transform as shared/sentiment.ts) ──────────────────────
type V3 = [number, number, number]
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const toGam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)
function hexLab(hex: string): V3 {
  const n = parseInt(hex.slice(1), 16)
  const r = toLin(((n >> 16) & 255) / 255),
    g = toLin(((n >> 8) & 255) / 255),
    b = toLin((n & 255) / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q
  ]
}
function labRgb([L, A, B]: V3): V3 {
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3)
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3)
  const q = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3)
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * q,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * q,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * q
  ]
}
/** Keep the lightness, give up chroma until the colour fits in sRGB (plain
 *  channel clipping would drop a lifted blue's lightness again). */
function inGamut([L, A, B]: V3): V3 {
  for (let k = 1; k > 0; k -= 0.04) {
    const rgb = labRgb([L, A * k, B * k])
    if (rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4)) return [L, A * k, B * k]
  }
  return [L, 0, 0]
}
function labHex(lab: V3): string {
  const rgb = labRgb(lab)
  return (
    '#' +
    rgb
      .map((c) =>
        Math.round(Math.min(1, Math.max(0, toGam(c))) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
/** OKLab lightness of a hex colour (0..1). */
export function sideLightness(hex: string): number {
  return HEX.test(hex) ? hexLab(hex)[0] : 0.5
}
/** Mix two hex colours in OKLab (keeps hue and chroma honest). */
export function mixSide(a: string, b: string, t: number): string {
  if (!HEX.test(a) || !HEX.test(b)) return HEX.test(a) ? a : b
  const A = hexLab(a),
    B = hexLab(b)
  const k = Math.min(1, Math.max(0, t))
  return labHex([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k])
}

/**
 * A side colour made to read as a LINE on its ground: on dark grounds lifted
 * to at least DARK_MIN_L with a touch more chroma (a deep node blue would
 * sink into the night as a hairline); on light grounds held at or below
 * LIGHT_MAX_L. Hue is kept, so father and mother stay as far apart as the
 * node colours.
 */
export function sideForGround(hex: string, ground: SideGround): string {
  if (!ground || !HEX.test(hex)) return hex
  const [L, A, B] = hexLab(hex)
  if (ground === 'dark') {
    if (L >= DARK_MIN_L) return hex
    return labHex(inGamut([DARK_MIN_L, A * 1.12, B * 1.12]))
  }
  if (L <= LIGHT_MAX_L) return hex
  return labHex(inGamut([LIGHT_MAX_L, A * 1.08, B * 1.08]))
}

/** A side line's two ends on its ground: the side colour at the parent and,
 *  with the fade on, a 70 / 30 OKLab mix toward the normal line colour. */
export function sideEnds(
  color: string,
  base: string,
  fade: boolean,
  ground: SideGround = null
): { color: string; colorEnd: string } {
  const c = sideForGround(color, ground)
  if (!fade || !HEX.test(base)) return { color: c, colorEnd: c }
  return { color: c, colorEnd: mixSide(c, sideForGround(base, ground), SIDE_FADE) }
}

/** The parent's position on the father (0) … mother (1) axis, or null when
 *  unknown. gender_t wins; the legacy 'male' / 'female' strings are the
 *  fallback for pre-trait data. */
export function sideOfParent(p: SideParent | null | undefined): number | null {
  if (!p) return null
  const t = p.gender_t
  if (typeof t === 'number' && Number.isFinite(t)) return Math.min(1, Math.max(0, t))
  if (p.gender === 'male') return 0
  if (p.gender === 'female') return 1
  return null
}

/** Which lineage a parent belongs to for the Focus lens: 'father' below the
 *  middle of the gradient, 'mother' above it, null at the exact middle / unknown. */
export function sideLabel(t: number | null): 'father' | 'mother' | null {
  if (t == null) return null
  if (t < 0.5) return 'father'
  if (t > 0.5) return 'mother'
  return null
}

/** The resolved father / mother colours ('' / invalid = the gender colours). */
export function parentSideColors(gs: SideSettings): { father: string; mother: string } {
  const pick = (v: string | undefined, fallback: string): string =>
    typeof v === 'string' && HEX.test(v) ? v : fallback
  return {
    father: pick(gs.fatherColor, gs.maleColor),
    mother: pick(gs.motherColor, gs.femaleColor)
  }
}

/** The side colour at gradient position t (in-between genders mix). */
export function sideColor(t: number, colors: { father: string; mother: string }): string {
  if (t <= 0) return colors.father
  if (t >= 1) return colors.mother
  return lerpColorHex(colors.father, colors.mother, t)
}

/** The parent end of a vertical bond: the resolved source node, else a lookup. */
export function parentOf<P extends SideParent>(
  d: SideLink,
  lookup?: (id: string) => P | null | undefined
): P | null {
  const s = d.source as P | string | undefined
  if (s && typeof s === 'object') return s
  if (lookup && d.person_a_id) return lookup(d.person_a_id) || null
  return null
}

export interface SideStroke {
  /** Colour at the parent end. */
  color: string
  /** Colour at the child end (the same when the fade is off). */
  colorEnd: string
  /** 'father' | 'mother' | null (in-between). */
  side: 'father' | 'mother' | null
}

/**
 * A vertical bond's side colouring, or null when it doesn't apply (not a
 * parent bond, the parent's gender unknown). `base` is the bond's normal
 * colour (for the fade toward the child and the adoptive softening);
 * `opts.ground` lifts / deepens the colours to read on a dark / light ground.
 */
export function parentSideStroke(
  d: SideLink,
  role: string | null | undefined,
  parent: SideParent | null,
  gs: SideSettings,
  base: string,
  opts: { fade?: boolean; ground?: SideGround } = {}
): SideStroke | null {
  if (role !== 'vertical') return null
  const t = sideOfParent(parent)
  if (t == null) return null
  let color = sideColor(t, parentSideColors(gs))
  const safeBase = HEX.test(base) ? base : color
  if (d.type === 'adopted') color = lerpColorHex(color, safeBase, ADOPTED_SOFTEN)
  const fade = opts.fade ?? gs.parentSideFade !== false
  return { ...sideEnds(color, safeBase, fade, opts.ground ?? null), side: sideLabel(t) }
}
