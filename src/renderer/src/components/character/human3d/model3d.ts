// Pure look logic for the 3D style: curated palettes, archetype presets,
// seeding a look from the person's data, 2D ↔ 3D mapping (switching a look's
// style keeps its colours / hair / outfit), lock-aware randomize, and
// genetics (a child's face from its parents' 3D looks). No THREE / DOM.
//
// Tests: tests/human3dMath.test.js

import {
  DEFAULT_HUMAN3D,
  defaultModel3D,
  sanitizeModel3D,
  type Human3DState
} from '../../../../../shared/character3d'
import { ALL_SHAPE_GROUPS, FACE_GROUPS } from './catalog'
import { skinTypeBundle } from './skinMaps'

// ── Palettes ─────────────────────────────────────────────────────────────────
/**
 * Skin tones (albedo), very fair → very deep, alternating rosy / neutral /
 * golden-olive undertones. Laid out in CIELAB along measured human skin
 * (L* 20–82, chroma 10–22 peaking in the mid tones, hue angle 51–64°) —
 * real skin is far less saturated than it looks, and a more chromatic
 * albedo renders orange.
 */
export const SKIN_TONES = [
  '#dec8bb',
  '#dbbeaf',
  '#d3b6a2',
  '#d0ac98',
  '#c7a48d',
  '#c39b87',
  '#b69179',
  '#aa876c',
  '#a37b64',
  '#946f57',
  '#87624e',
  '#785743',
  '#6a4b3c',
  '#5b4132',
  '#4c362c',
  '#3d2d25'
]
export const HAIR_COLORS = [
  '#0f0c0b',
  '#231a15',
  '#3b2a1e',
  '#56392a',
  '#6f4a33',
  '#8a5a3a',
  '#a8794d',
  '#c79a5b',
  '#dcb87a',
  '#ecd5a0',
  '#a8462b',
  '#c25a2c',
  '#8e8a85',
  '#cfcac2',
  '#f2efe9'
]
export const FANTASY_HAIR = [
  '#2b3a8f',
  '#5a2b8f',
  '#c2347e',
  '#2a8f7a',
  '#e05a2b',
  '#7fd0ff',
  '#b8f06a'
]
export const EYE_COLORS = [
  '#3a2416',
  '#5b3a22',
  '#7a5230',
  '#8c6a3a',
  '#6b6a3a',
  '#5b7a3a',
  '#3f6b4a',
  '#2f6a6a',
  '#4a6f8f',
  '#5b84b0',
  '#7aa2c8',
  '#8a8f98'
]
export const FANTASY_EYES = ['#c23a3a', '#d9a02b', '#9b4ad8', '#2bd9a0', '#e8e8f0']

/**
 * The eye colour a heritage blend most likely has (iris, outer ring): East
 * Asian and African eyes are dark brown almost without exception; European
 * ones are the only population with many light eyes, so their share warms the
 * brown toward a light hazel-brown. An automatic look starts here (an olive
 * green on an East Asian face read as wrong) and follows the heritage sliders
 * while the user hasn't picked a colour of their own (Character3DEditor).
 */
export function naturalIris(body: {
  african: number
  asian: number
  caucasian: number
}): [string, string] {
  const sum = Math.max(1e-4, body.african + body.asian + body.caucasian)
  const eu = clamp(body.caucasian / sum, 0, 1)
  const af = clamp(body.african / sum, 0, 1)
  const dark = mixHex('#3f2818', '#33200f', af / Math.max(1e-4, 1 - eu || 1))
  const iris = mixHex(dark, '#7a5634', eu * eu)
  return [iris, darken(iris, 0.45)]
}
export const LIP_COLORS = [
  '#b0474f',
  '#c2185b',
  '#8e2430',
  '#d4776e',
  '#e09a8a',
  '#7a3048',
  '#5a2a3a',
  '#ff6f61'
]
export const SHADOW_COLORS = [
  '#7a5a8c',
  '#5a4a3a',
  '#a07850',
  '#3a4a6a',
  '#6a8a5a',
  '#c98fb0',
  '#1d1d24',
  '#b08a4a'
]
export const BLUSH_COLORS = ['#e07a7a', '#e89a8a', '#d4606a', '#f0a090', '#c0706a']
export const CLOTH_COLORS = [
  '#f2efe8',
  '#d8d0c4',
  '#9a9a9a',
  '#3d3d42',
  '#15161a',
  '#2b2f38',
  '#3d4a5c',
  '#345c8a',
  '#2e6b5a',
  '#5a6b2e',
  '#8a6b3a',
  '#8a3b2e',
  '#b03a62',
  '#6a3a8a',
  '#c9a45c',
  '#e8c35a',
  // denim washes, khaki, camel, burgundy, leather brown
  '#26354f',
  '#4d6b8f',
  '#b5a27c',
  '#a87a4a',
  '#5c1f2a',
  '#4a2c1c'
]
export const METAL_COLORS = ['#c9a45c', '#d8d8dc', '#b87333', '#2b2b2e', '#e8c9b0']

export type Rng = () => number

export function seeded(seed: number): Rng {
  let s = seed >>> 0 || 0x2545f491
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

const pick = <T>(R: Rng, list: readonly T[]): T => list[Math.floor(R() * list.length) % list.length]
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const gauss = (R: Rng) => (R() + R() + R() - 1.5) / 1.5 // ≈ N(0, 0.33²) in −1..1

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (v: number, s: number) => (v >> s) & 255
  const out = [16, 8, 0].map((s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t))
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('')
}

export function darken(hex: string, k: number) {
  return mixHex(hex, '#000000', k)
}

// ── Hair / outfit pools ──────────────────────────────────────────────────────
const FEMININE_HAIR = [
  'long',
  'long-wavy',
  'bob',
  'shoulder',
  'ponytail',
  'bun',
  'pixie',
  'curly-long',
  'braid',
  'hime',
  'low-ponytail',
  'twin-tails'
]
const MASCULINE_HAIR = [
  'side-part',
  'crew',
  'slick-back',
  'messy',
  'undercut',
  'buzz',
  'pompadour',
  'curly-short',
  'man-bun',
  'afro',
  'two-block'
]
const TOPS_F = [
  'tee',
  'vneck',
  'longsleeve',
  'sweater',
  'dress',
  'shirt',
  'turtleneck',
  'tank',
  'blouse',
  'oversized',
  'cardigan',
  'hoodie',
  'blazer',
  'qipao'
]
const TOPS_M = [
  'tee',
  'longsleeve',
  'shirt',
  'sweater',
  'vneck',
  'turtleneck',
  'oversized',
  'hoodie',
  'blazer',
  'coat'
]
const BOTTOMS_F = [
  'jeans',
  'trousers',
  'skirt',
  'midi-skirt',
  'leggings',
  'long-skirt',
  'pleated',
  'a-line',
  'wide-leg'
]
const BOTTOMS_M = ['jeans', 'trousers', 'shorts', 'wide-leg']

// ── Presets ──────────────────────────────────────────────────────────────────
/**
 * The East Asian celebrity faces (beauty-filtered idol / drama photos, not
 * candid ones), as slider offsets on top of the asian macro + calibration.
 * Judged side by side with reference stills; kept within ±2 SD of the
 * anthropometric norms (tests/faceProportions.test.js) — the V-line, the small
 * nose and the big eyes are pushed as far as still reads as a real person.
 */
const IDOL_FACE_F: Record<string, number> = {
  // a slightly shorter head with a softly rounded forehead and full temples
  'head-scale-vert-decr-incr': -0.04,
  'forehead-trans-backward-forward': 0.15,
  'forehead-temple-decr-incr': 0.35,
  'head-scale-horiz-decr-incr': 0.06,
  // clearly larger, soft doe eyes: a longer, more open fissure whose outer corner tips down (puppy
  // eye), a soft double lid, the aegyo-sal roll
  'eye-scale-decr-incr': 0.5,
  'eye-push2-in-out': 0.25,
  'eye-trans-in-out': 0.15,
  'eye-corner1-down-up': -0.12,
  'eye-corner2-down-up': 0.05,
  'eye-height3-decr-incr': -0.05,
  'eye-epicanthus-in-out': -0.35,
  'eye-eyefold-down-up': 0.15,
  'eye-eyefold-concave-convex': -0.15,
  'x-aegyosal-decr-incr': 1,
  // a small nose: narrow alar base, slim straight bridge, a small refined tip with a slight upturn
  'nose-scale-horiz-decr-incr': -0.25,
  'nose-scale-vert-decr-incr': -0.25,
  'nose-width1-decr-incr': -0.3,
  'nose-width2-decr-incr': -0.2,
  'nose-greek-decr-incr': 0.3,
  'nose-hump-decr-incr': -0.3,
  'nose-point-width-decr-incr': -0.25,
  'nose-point-down-up': 0.25,
  'nose-nostrils-width-decr-incr': -0.15,
  'nose-volume-decr-incr': -0.25,
  'nose-scale-depth-decr-incr': -0.1,
  // a soft, closed mouth that sits back (never a pout)
  'mouth-cupidsbow-decr-incr': 0.15,
  'mouth-angles-down-up': 0,
  'mouth-trans-down-up': 0.05,
  'mouth-scale-depth-decr-incr': -0.1,
  'mouth-lowerlip-volume-decr-incr': -0.1,
  // soft, youthful cheeks: full apples, no hollows
  'cheek-inner-decr-incr': 0.35,
  'cheek-volume-decr-incr': 0.1,
  'cheek-bones-decr-incr': -0.2,
  'x-cheekhollow-decr-incr': -0.1,
  // the V-line: a small, short lower face, narrow jaw angles and a narrow, softly pointed chin
  'x-vline-decr-incr': 0.55,
  'x-facesize-decr-incr': -0.4,
  'x-jaw-angle-in-out': -0.35,
  'chin-bones-decr-incr': -0.2,
  'x-lowerface-decr-incr': -0.2,
  'chin-height-decr-incr': -0.1,
  'chin-width-decr-incr': -0.45,
  'x-chinpoint-decr-incr': 0.3,
  'x-chinfront': -0.3,
  'x-jawline-decr-incr': 0.35,
  'x-jowl-decr-incr': -0.3,
  // a clean under-chin; the idol style already slims the neck
  'neck-double-decr-incr': -0.2,
  'measure-neck-circ-decr-incr': 0.32
}

const IDOL_FACE_M: Record<string, number> = {
  // a touch shorter head, a smooth forehead
  'head-scale-vert-decr-incr': -0.05,
  'forehead-trans-backward-forward': 0.1,
  // longer, slightly narrower soft eyes (a lower lid fold, more iris than sclera), low straight
  // brows, a hint of aegyo-sal
  'eye-scale-decr-incr': 0.5,
  'eye-push1-in-out': 0.1,
  'eye-push2-in-out': 0.3,
  'eye-trans-in-out': 0.1,
  'eye-corner1-down-up': 0.08,
  'eye-height2-decr-incr': -0.15,
  'eye-epicanthus-in-out': -0.25,
  'eye-eyefold-down-up': 0.05,
  'x-aegyosal-decr-incr': 0.5,
  'eyebrows-trans-down-up': -0.12,
  // a straight, high, slim bridge and a refined tip
  'nose-greek-decr-incr': 0.4,
  'nose-hump-decr-incr': -0.3,
  'nose-width1-decr-incr': -0.25,
  'nose-scale-horiz-decr-incr': -0.2,
  'nose-point-width-decr-incr': -0.25,
  'nose-nostrils-width-decr-incr': -0.15,
  'nose-point-down-up': 0.1,
  'nose-volume-decr-incr': -0.15,
  'nose-scale-vert-decr-incr': -0.15,
  // soft lips that sit back
  'mouth-scale-horiz-decr-incr': 0.05,
  'mouth-lowerlip-volume-decr-incr': -0.1,
  'mouth-scale-depth-decr-incr': -0.2,
  'mouth-upperlip-volume-decr-incr': -0.1,
  // no hollows
  'cheek-inner-decr-incr': 0.2,
  'x-cheekhollow-decr-incr': 0.05,
  // a slim but defined V jaw, a short lower face
  'x-vline-decr-incr': 0.3,
  'x-facesize-decr-incr': -0.3,
  'x-jaw-angle-in-out': -0.2,
  'x-jawline-decr-incr': 0.6,
  'chin-width-decr-incr': -0.1,
  'x-chinpoint-decr-incr': 0.1,
  'chin-prominent-decr-incr': 0.1,
  'x-lowerface-decr-incr': -0.4,
  'chin-height-decr-incr': -0.15,
  // a clean under-chin, broader shoulders
  'neck-double-decr-incr': -0.3,
  'measure-shoulder-dist-decr-incr': 0.15
}

const ACTRESS_FACE: Record<string, number> = {
  // an elegant oval: full temples, a softly rounded forehead
  'head-scale-horiz-decr-incr': 0.06,
  'forehead-trans-backward-forward': 0.1,
  'forehead-temple-decr-incr': 0.3,
  // long almond eyes lifted at the outer corner, a soft double lid, aegyo-sal
  'eye-scale-decr-incr': 0.45,
  'eye-push2-in-out': 0.3,
  'eye-trans-in-out': 0.12,
  'eye-corner1-down-up': 0.15,
  'eye-epicanthus-in-out': -0.3,
  'eye-eyefold-down-up': 0.1,
  'eye-height2-decr-incr': -0.05,
  'x-aegyosal-decr-incr': 0.6,
  // a slim, straight nose with a refined tip
  'nose-scale-horiz-decr-incr': -0.2,
  'nose-width1-decr-incr': -0.3,
  'nose-greek-decr-incr': 0.35,
  'nose-hump-decr-incr': -0.25,
  'nose-point-width-decr-incr': -0.25,
  'nose-point-down-up': 0.15,
  'nose-nostrils-width-decr-incr': -0.15,
  'nose-volume-decr-incr': -0.2,
  'nose-scale-vert-decr-incr': -0.1,
  // a calm, closed mouth
  'mouth-scale-depth-decr-incr': -0.15,
  'mouth-lowerlip-volume-decr-incr': -0.1,
  'mouth-angles-down-up': 0,
  // soft cheeks
  'cheek-inner-decr-incr': 0.25,
  'cheek-bones-decr-incr': 0.05,
  // a slim V jaw tapering to a narrow chin
  'x-vline-decr-incr': 0.4,
  'x-facesize-decr-incr': -0.35,
  'x-jaw-angle-in-out': -0.25,
  'x-lowerface-decr-incr': -0.3,
  'chin-width-decr-incr': -0.4,
  'x-chinpoint-decr-incr': 0.25,
  'x-chinfront': -0.2,
  'x-jawline-decr-incr': 0.35,
  'x-jowl-decr-incr': -0.25,
  'neck-double-decr-incr': -0.3
}

/**
 * The cute look (귀여운 / 可爱 — the youthful K-drama heroine, the game
 * creator's "cute" slot): a short, round-cheeked face whose small chin is
 * rounded, not pointed; big, open, slightly down-tilted (puppy) eyes over a
 * full aegyo-sal; a small, short, softly upturned nose; a small mouth with a
 * full, bowed upper lip and corners that rest up. On top of the style's face.
 */
const CUTE_FACE: Record<string, number> = {
  'head-scale-horiz-decr-incr': 0.1,
  // a short face with a softly rounded forehead and full temples
  'head-scale-vert-decr-incr': -0.12,
  'forehead-trans-backward-forward': 0.25,
  'forehead-temple-decr-incr': 0.3,
  // big, round, open puppy eyes, soft double lid, a full aegyo-sal
  'eye-scale-decr-incr': 0.6,
  'eye-height2-decr-incr': 0.15,
  'eye-corner1-down-up': -0.06,
  'eye-trans-in-out': 0.1,
  'eye-epicanthus-in-out': -0.3,
  'eye-eyefold-down-up': 0.15,
  'x-aegyosal-decr-incr': 1,
  // a small, short button nose: narrow alae, a small tip turned up a touch
  'nose-scale-vert-decr-incr': -0.3,
  'nose-scale-horiz-decr-incr': -0.35,
  'nose-nostrils-width-decr-incr': -0.15,
  'nose-point-down-up': 0.12,
  'nose-point-width-decr-incr': -0.3,
  'nose-volume-decr-incr': -0.3,
  'nose-hump-decr-incr': -0.3,
  'nose-scale-depth-decr-incr': -0.15,
  // a bowed upper lip, a soft closed mouth (a NARROWER mouth purses into a
  // pout; pushing it back folds the cheeks round the corners)
  'mouth-upperlip-height-decr-incr': 0.1,
  'mouth-lowerlip-volume-decr-incr': -0.05,
  'mouth-cupidsbow-decr-incr': 0.25,
  'mouth-angles-down-up': 0.02,
  'mouth-scale-depth-decr-incr': -0.1,
  // round apple cheeks
  'cheek-volume-decr-incr': 0.15,
  'cheek-inner-decr-incr': 0.1,
  'x-cheekhollow-decr-incr': -0.2,
  // a SHORT lower face, a small ROUND chin, a soft rounded jaw
  'x-vline-decr-incr': 0.2,
  'x-facesize-decr-incr': -0.45,
  'x-lowerface-decr-incr': -0.45,
  'chin-height-decr-incr': -0.25,
  'chin-width-decr-incr': -0.2,
  'x-chinpoint-decr-incr': -0.3,
  'x-chinfront': -0.35,
  'x-jaw-angle-in-out': -0.1,
  'x-jowl-decr-incr': -0.3,
  'neck-double-decr-incr': -0.2
}

/**
 * 唐朝仕女 as the costume dramas paint her: a full, soft oval (Tang taste
 * prized round cheeks, never a V), long almond "phoenix" eyes lifted at the
 * outer corner, a slim straight nose, a "cherry" mouth — painted small by
 * the lipstick, not shaped small (a narrower mouth purses into a pout).
 */
const TANG_FACE: Record<string, number> = {
  'head-scale-horiz-decr-incr': 0.06,
  'forehead-trans-backward-forward': 0.15,
  'forehead-temple-decr-incr': 0.3,
  'eye-scale-decr-incr': 0.35,
  'eye-push2-in-out': 0.25,
  'eye-corner1-down-up': 0.25,
  'eye-trans-in-out': 0.08,
  'eye-epicanthus-in-out': -0.15,
  'eye-eyefold-down-up': 0.1,
  'x-aegyosal-decr-incr': 0.4,
  'nose-scale-horiz-decr-incr': -0.2,
  'nose-width1-decr-incr': -0.25,
  'nose-greek-decr-incr': 0.3,
  'nose-hump-decr-incr': -0.2,
  'nose-point-width-decr-incr': -0.2,
  'nose-point-down-up': 0.1,
  'nose-volume-decr-incr': -0.2,
  'mouth-scale-depth-decr-incr': -0.15,
  'mouth-cupidsbow-decr-incr': 0.15,
  'mouth-angles-down-up': 0.08,
  'cheek-volume-decr-incr': 0.1,
  'cheek-inner-decr-incr': 0.3,
  'x-cheekhollow-decr-incr': -0.25,
  'x-vline-decr-incr': 0.2,
  'x-facesize-decr-incr': -0.25,
  'x-lowerface-decr-incr': -0.25,
  'chin-width-decr-incr': -0.25,
  'x-chinpoint-decr-incr': -0.05,
  'x-jaw-angle-in-out': -0.2,
  'x-jowl-decr-incr': -0.25,
  'neck-double-decr-incr': -0.3
}

export interface Preset3D {
  id: string
  label: string
  icon: string
  /** A beauty-filter look: deliberately outside the anthropometric norms on
   *  the beauty measures (tests/faceProportions.test.js names the exemptions). */
  beauty?: boolean
  apply: (m: Human3DState) => void
}

export const PRESETS_3D: Preset3D[] = [
  {
    id: 'young-woman',
    label: 'Young woman',
    icon: 'venus',
    apply: (m) => {
      Object.assign(m.body, {
        gender: 0.05,
        age: 24,
        muscle: 0.45,
        weight: 0.42,
        height: 0.45,
        breastSize: 0.55
      })
      Object.assign(m.hair, { style: 'long-wavy', length: 0.55, fringe: 'curtain', curl: 0.25 })
      // natural "no make-up" make-up: a rosy lip, soft blush, groomed brows
      Object.assign(m.makeup, {
        lipColor: '#c4606a',
        lips: 0.35,
        gloss: 0.35,
        mascara: 0.4,
        blush: 0.25,
        blushColor: '#e89a8a'
      })
      Object.assign(m.skin, { smooth: 0.45, evenness: 0.6, circles: 0.05 })
      Object.assign(m.brows, { thickness: 0.5, density: 0.72, arch: 0.3 })
      Object.assign(m.eyes, { lashLength: 0.55, lashDensity: 0.6 })
      m.beard.style = 'none'
      Object.assign(m.outfit, {
        top: 'vneck',
        bottom: 'jeans',
        bottomColor: '#26354f',
        shoes: 'sneakers',
        accessories: ['earrings']
      })
    }
  },
  {
    id: 'young-man',
    label: 'Young man',
    icon: 'mars',
    apply: (m) => {
      Object.assign(m.body, { gender: 0.95, age: 27, muscle: 0.6, weight: 0.5, height: 0.6 })
      Object.assign(m.hair, { style: 'side-part', length: 0.5, fringe: 'none' })
      Object.assign(m.beard, { style: 'stubble', stubble: 0.25 })
      Object.assign(m.makeup, { lips: 0, mascara: 0, blush: 0, shadow: 0, liner: 0 })
      Object.assign(m.skin, { smooth: 0.35, evenness: 0.55, circles: 0.1 })
      Object.assign(m.brows, { thickness: 0.6, density: 0.8, arch: 0.15 })
      Object.assign(m.eyes, { lashLength: 0.32, lashDensity: 0.5 })
      Object.assign(m.outfit, {
        top: 'tee',
        bottom: 'jeans',
        bottomColor: '#26354f',
        shoes: 'sneakers',
        accessories: []
      })
    }
  },
  {
    id: 'elder',
    label: 'Grandparent',
    icon: 'hourglass',
    apply: (m) => {
      Object.assign(m.body, { age: 76, muscle: 0.35, weight: 0.58, height: 0.4 })
      Object.assign(m.hair, { grey: 0.9, color: '#cfcac2', volume: 0.35 })
      m.skin.wrinkles = 0.6
      m.skin.circles = 0.45
      Object.assign(m.outfit, {
        top: 'sweater',
        bottom: 'trousers',
        shoes: 'loafers',
        accessories: ['glasses']
      })
    }
  },
  {
    id: 'child',
    label: 'Child',
    icon: 'baby',
    apply: (m) => {
      Object.assign(m.body, { age: 11, muscle: 0.4, weight: 0.45, height: 0.45 })
      Object.assign(m.makeup, { lips: 0, mascara: 0, blush: 0, shadow: 0, liner: 0 })
      m.beard.style = 'none'
      m.skin.flush = 0.5
      m.skin.freckles = 0.25
      Object.assign(m.outfit, { top: 'tee', bottom: 'shorts', shoes: 'sneakers', accessories: [] })
    }
  },
  {
    id: 'athlete',
    label: 'Athlete',
    icon: 'medal',
    apply: (m) => {
      Object.assign(m.body, {
        age: 26,
        muscle: 0.95,
        weight: 0.45,
        height: 0.65,
        proportions: 0.85
      })
      Object.assign(m.outfit, {
        top: 'tank',
        bottom: 'shorts',
        shoes: 'sneakers',
        accessories: ['watch']
      })
    }
  },
  {
    id: 'scholar',
    label: 'Scholar',
    icon: 'graduation-cap',
    apply: (m) => {
      Object.assign(m.body, { age: 45, muscle: 0.35, weight: 0.55 })
      Object.assign(m.outfit, {
        top: 'shirt',
        topPattern: 'pinstripe',
        bottom: 'trousers',
        shoes: 'loafers',
        accessories: ['glasses', 'watch']
      })
      Object.assign(m.hair, { style: m.body.gender > 0.5 ? 'slick-back' : 'bun', grey: 0.25 })
    }
  },
  {
    id: 'royal',
    label: 'Royalty',
    icon: 'crown',
    apply: (m) => {
      Object.assign(m.outfit, {
        top: m.body.gender > 0.5 ? 'robe' : 'gown',
        topColor: '#6a3a8a',
        topColor2: '#c9a45c',
        topPattern: 'solid',
        shoes: 'loafers',
        accessories: ['crown', 'necklace'],
        metal: '#c9a45c'
      })
      m.light = 'golden'
    }
  },
  {
    id: 'knight',
    label: 'Knight',
    icon: 'shield',
    apply: (m) => {
      Object.assign(m.body, { muscle: 0.85 })
      Object.assign(m.outfit, {
        top: 'armor',
        topColor: '#9aa0a8',
        bottom: 'trousers',
        bottomColor: '#3a2e26',
        shoes: 'boots',
        shoesColor: '#3a2e26',
        accessories: []
      })
      m.light = 'noir'
    }
  },
  {
    // 武侠: the half-up knot of the wuxia / xianxia hero, in a pale robe
    id: 'wuxia',
    label: 'Wuxia hero',
    icon: 'sword',
    apply: (m) => {
      Object.assign(m.body, { age: 26, muscle: 0.6, weight: 0.45 })
      Object.assign(m.hair, {
        style: 'half-up',
        length: 0.75,
        fringe: 'none',
        curl: 0.05,
        color: '#0f0c0b'
      })
      m.beard.style = 'none'
      Object.assign(m.outfit, {
        top: 'robe',
        topColor: '#e8e2d6',
        topColor2: '#2b2f38',
        topPattern: 'solid',
        shoes: 'boots',
        shoesColor: '#15161a',
        accessories: []
      })
    }
  },
  {
    // K-pop / C-pop idol, the beauty-filtered photo look: a small oval face
    // tapering to a soft V, a short, softly rounded chin, big bright eyes
    // with a double lid and aegyo-sal, a narrow straight nose with a small
    // tip, small full gradient lips, full cheek apples, straight soft brows,
    // glass skin; see-through bangs; a slim long-legged idol figure
    id: 'idol-f',
    label: 'Idol (woman)',
    icon: 'sparkles',
    beauty: true,
    apply: (m) => {
      Object.assign(m.body, {
        gender: 0.03,
        age: 22,
        height: 0.55,
        weight: 0.42,
        muscle: 0.4,
        breastSize: 0.45,
        breastFirmness: 0.6,
        african: 0,
        asian: 1,
        caucasian: 0,
        ideal: 0.75,
        style: 'idol',
        stylize: 0.45
      })
      m.shape = { ...IDOL_FACE_F }
      m.skin = {
        ...m.skin,
        tone: '#e3c6b4',
        ...skinTypeBundle('porcelain'),
        circles: 0,
        flush: 0.4
      }
      Object.assign(m.skin, { base: 'east-asian', moles: 0.05, wrinkles: 0, freckles: 0 })
      Object.assign(m.makeup, {
        lipColor: '#d65f6b',
        lips: 0.4,
        gloss: 0.45,
        blushColor: '#f0a0a0',
        blush: 0.32,
        liner: 0.06,
        mascara: 0.3,
        shadow: 0.12,
        shadowColor: '#c48b7c'
      })
      Object.assign(m.eyes, {
        iris: '#5a3a24',
        irisOuter: '#2e1d12',
        irisRight: '',
        pupil: 0.45,
        lashLength: 0.5,
        lashDensity: 0.55
      })
      m.brows = { style: 'straight', color: '#4a3428', thickness: 0.62, density: 0.75, arch: 0.08 }
      Object.assign(m.hair, {
        style: 'long',
        color: '#2a1d17',
        tip: '',
        highlight: '',
        length: 0.75,
        volume: 0.5,
        curl: 0.08,
        frizz: 0.05,
        part: 0,
        fringe: 'curtain',
        gloss: 0.7,
        grey: 0
      })
      m.beard.style = 'none'
      Object.assign(m.outfit, {
        top: 'cardigan',
        topColor: '#e8dccb',
        topColor2: '#f6f3ee',
        topPattern: 'solid',
        bottom: 'pleated',
        bottomColor: '#3a4660',
        shoes: 'loafers',
        shoesColor: '#15161a',
        accessories: ['earrings'],
        metal: '#d8d8dc'
      })
      m.expression = 'neutral'
      m.light = 'beauty'
    }
  },
  {
    // the "flower boy" idol / drama lead: a clean oval face and jaw, a high
    // straight nose bridge, double lids, straight brows, clear glass skin,
    // a soft fringe; a lean, broad-shouldered idol figure
    id: 'idol-m',
    label: 'Idol (man)',
    icon: 'star',
    beauty: true,
    apply: (m) => {
      Object.assign(m.body, {
        gender: 0.97,
        age: 24,
        height: 0.62,
        weight: 0.45,
        muscle: 0.58,
        african: 0,
        asian: 1,
        caucasian: 0,
        ideal: 0.9,
        style: 'idol',
        stylize: 0.6
      })
      m.shape = { ...IDOL_FACE_M }
      m.skin = { ...m.skin, tone: '#dcbca6', ...skinTypeBundle('porcelain') }
      Object.assign(m.skin, {
        base: 'clean',
        glow: 0.45,
        sheen: 0.45,
        flush: 0.25,
        circles: 0,
        moles: 0.05,
        wrinkles: 0,
        freckles: 0
      })
      Object.assign(m.makeup, {
        lipColor: '#c47a78',
        lips: 0.1,
        gloss: 0.3,
        blush: 0,
        liner: 0,
        mascara: 0,
        shadow: 0
      })
      Object.assign(m.eyes, {
        iris: '#3a2416',
        irisOuter: '#1e120a',
        irisRight: '',
        pupil: 0.45,
        lashLength: 0.45,
        lashDensity: 0.55
      })
      m.brows = { style: 'straight', color: '#1e1510', thickness: 0.7, density: 0.85, arch: 0 }
      Object.assign(m.hair, {
        // the Korean two-block: clipped sides, an airy top and its own
        // comma fringe (grown while `fringe` is 'none' — see styleFringe)
        style: 'two-block',
        color: '#1a1410',
        tip: '',
        highlight: '',
        length: 0.55,
        volume: 0.55,
        curl: 0.1,
        frizz: 0.05,
        part: 0.3,
        fringe: 'none',
        gloss: 0.6,
        grey: 0
      })
      Object.assign(m.beard, { style: 'none', stubble: 0 })
      Object.assign(m.outfit, {
        top: 'blazer',
        topColor: '#d8d0c4',
        topColor2: '#f2efe8',
        topPattern: 'solid',
        bottom: 'trousers',
        bottomColor: '#2b2f38',
        shoes: 'loafers',
        shoesColor: '#15161a',
        accessories: [],
        metal: '#d8d8dc'
      })
      m.expression = 'neutral'
      m.light = 'beauty'
    }
  },
  {
    // the C-drama leading actress: an elegant oval face, long straight hair
    // with a centre part, a naturally arched brow, a refined nose, a calm
    // rose lip, luminous skin; a graceful figure in a qipao
    id: 'actress',
    label: 'Screen actress',
    icon: 'clapperboard',
    beauty: true,
    apply: (m) => {
      Object.assign(m.body, {
        gender: 0.03,
        age: 28,
        height: 0.58,
        weight: 0.42,
        muscle: 0.42,
        breastSize: 0.5,
        african: 0,
        asian: 1,
        caucasian: 0,
        ideal: 0.85,
        style: 'natural',
        stylize: 0.7
      })
      m.shape = { ...ACTRESS_FACE }
      m.skin = { ...m.skin, tone: '#e6c9b7', ...skinTypeBundle('porcelain') }
      Object.assign(m.skin, {
        base: 'east-asian',
        glow: 0.55,
        flush: 0.32,
        circles: 0,
        moles: 0.05,
        wrinkles: 0,
        freckles: 0
      })
      Object.assign(m.makeup, {
        lipColor: '#b0474f',
        lips: 0.45,
        gloss: 0.35,
        blushColor: '#e89a8a',
        blush: 0.2,
        liner: 0.12,
        mascara: 0.35,
        shadow: 0.15,
        shadowColor: '#a07850'
      })
      Object.assign(m.eyes, {
        iris: '#3a2416',
        irisOuter: '#1e120a',
        irisRight: '',
        pupil: 0.42,
        lashLength: 0.55,
        lashDensity: 0.6
      })
      m.brows = { style: 'natural', color: '#2f2219', thickness: 0.56, density: 0.75, arch: 0.25 }
      Object.assign(m.hair, {
        style: 'long',
        color: '#120e0c',
        tip: '',
        highlight: '',
        length: 0.85,
        volume: 0.45,
        curl: 0.05,
        frizz: 0.04,
        part: 0,
        fringe: 'none',
        gloss: 0.75,
        grey: 0
      })
      m.beard.style = 'none'
      Object.assign(m.outfit, {
        top: 'qipao',
        topColor: '#5c1f2a',
        topColor2: '#c9a45c',
        topPattern: 'solid',
        bottom: 'none',
        shoes: 'loafers',
        shoesColor: '#15161a',
        accessories: ['earrings'],
        metal: '#c9a45c'
      })
      m.expression = 'neutral'
      m.light = 'beauty'
    }
  },
  {
    // the cute heroine: a petite, youthful figure, a round-cheeked face with
    // big puppy eyes and aegyo-sal, dewy flushed skin, pink gloss and a
    // see-through-bang bob; a pastel knit over a pleated skirt
    id: 'cute',
    label: 'Sweetheart',
    icon: 'candy',
    beauty: true,
    apply: (m) => {
      Object.assign(m.body, {
        gender: 0.02,
        age: 20,
        height: 0.45,
        weight: 0.42,
        muscle: 0.4,
        breastSize: 0.42,
        breastFirmness: 0.6,
        african: 0,
        asian: 1,
        caucasian: 0,
        ideal: 0.7,
        style: 'natural',
        stylize: 0.5
      })
      m.shape = { ...CUTE_FACE }
      m.skin = { ...m.skin, tone: '#f0d6c8', ...skinTypeBundle('dewy') }
      Object.assign(m.skin, {
        base: 'east-asian',
        flush: 0.42,
        circles: 0,
        moles: 0,
        wrinkles: 0,
        freckles: 0
      })
      Object.assign(m.makeup, {
        lipColor: '#e0707e',
        lips: 0.45,
        gloss: 0.6,
        blushColor: '#f2b0b4',
        blush: 0.2,
        liner: 0.04,
        mascara: 0.3,
        shadow: 0.12,
        shadowColor: '#e0a090'
      })
      Object.assign(m.eyes, {
        iris: '#4a2e1a',
        irisOuter: '#24160c',
        irisRight: '',
        pupil: 0.5,
        lashLength: 0.55,
        lashDensity: 0.55
      })
      m.brows = { style: 'straight', color: '#3a2a20', thickness: 0.58, density: 0.72, arch: 0.08 }
      Object.assign(m.hair, {
        style: 'bob',
        color: '#2a1d17',
        tip: '',
        highlight: '',
        length: 0.5,
        volume: 0.5,
        curl: 0.12,
        frizz: 0.04,
        part: 0,
        fringe: 'see-through',
        gloss: 0.65,
        grey: 0
      })
      Object.assign(m.beard, { style: 'none', stubble: 0 })
      Object.assign(m.outfit, {
        top: 'sweater',
        topColor: '#f2c9d2',
        topColor2: '#f6f3ee',
        topPattern: 'solid',
        bottom: 'pleated',
        bottomColor: '#efe6d8',
        shoes: 'loafers',
        shoesColor: '#5a3a2e',
        accessories: ['earrings'],
        metal: '#e8c9b0'
      })
      m.expression = 'neutral'
      m.light = 'beauty'
    }
  },
  {
    // 唐朝仕女: a Tang court lady's tall looped bun, a rose silk robe
    id: 'tang-lady',
    label: 'Tang lady',
    icon: 'flower-2',
    beauty: true,
    apply: (m) => {
      Object.assign(m.body, {
        gender: 0.03,
        age: 24,
        weight: 0.5,
        muscle: 0.4,
        height: 0.5,
        breastSize: 0.55,
        african: 0,
        asian: 1,
        caucasian: 0,
        ideal: 0.8,
        style: 'natural',
        stylize: 0.5
      })
      m.shape = { ...TANG_FACE }
      m.skin = { ...m.skin, tone: '#ecd3c3', ...skinTypeBundle('porcelain') }
      Object.assign(m.skin, {
        base: 'east-asian',
        glow: 0.5,
        flush: 0.4,
        circles: 0,
        moles: 0,
        wrinkles: 0,
        freckles: 0
      })
      // Tang court make-up: a small deep-red mouth, rouged cheeks, a warm lid
      Object.assign(m.makeup, {
        lipColor: '#b3263a',
        lips: 0.7,
        gloss: 0.3,
        blushColor: '#e8788a',
        blush: 0.45,
        liner: 0.12,
        mascara: 0.35,
        shadow: 0.25,
        shadowColor: '#c8706a'
      })
      Object.assign(m.eyes, {
        iris: '#3f2818',
        irisOuter: '#23160d',
        irisRight: '',
        pupil: 0.42,
        lashLength: 0.5,
        lashDensity: 0.6
      })
      m.brows = { style: 'natural', color: '#1e1510', thickness: 0.55, density: 0.7, arch: 0.45 }
      Object.assign(m.hair, {
        style: 'tang-high-bun',
        length: 0.5,
        fringe: 'none',
        color: '#0f0c0b',
        tip: '',
        highlight: '',
        gloss: 0.7,
        grey: 0
      })
      Object.assign(m.beard, { style: 'none', stubble: 0 })
      Object.assign(m.outfit, {
        top: 'robe',
        topColor: '#b03a62',
        topColor2: '#e8c35a',
        topPattern: 'solid',
        shoes: 'loafers',
        accessories: ['earrings'],
        metal: '#c9a45c'
      })
      m.expression = 'neutral'
    }
  }
]

// ── Seeding from the person ──────────────────────────────────────────────────
export interface PersonLike {
  gender?: string | null
  gender_t?: number | null
  birth?: { year: number | null } | null
  death?: { year: number | null } | null
}

/** A sensible starting look for a person (sex + age from their data). */
export function model3dForPerson(
  person: PersonLike | null,
  refYear: number,
  seed = 1
): Human3DState {
  const m = defaultModel3D()
  const R = seeded(seed)
  // The gender label wins; gender_t (0 = male colour … 1 = female colour in
  // the Style panel) is the fallback — MakeHuman's axis runs the other way.
  const label = (person?.gender || '').toLowerCase()
  let g = /^(f|woman|girl|lady|mother|wife|daughter)/.test(label)
    ? 0.05
    : /^(m|man|boy|father|husband|son)/.test(label)
      ? 0.95
      : typeof person?.gender_t === 'number'
        ? clamp(1 - person.gender_t, 0, 1)
        : 0.5
  if (!Number.isFinite(g)) g = 0.5
  m.body.gender = g
  const born = person?.birth?.year
  const died = person?.death?.year
  if (typeof born === 'number') {
    const at = typeof died === 'number' ? Math.min(died, refYear) : refYear
    m.body.age = clamp(at - born, 11, 90)
  }
  m.skin.tone = pick(R, SKIN_TONES.slice(1, 12))
  m.hair.color = pick(R, HAIR_COLORS.slice(0, 9))
  m.brows.color = darken(m.hair.color, 0.22)
  m.beard.color = m.hair.color
  // eye colour by heritage: mostly the natural brown, light eyes only as
  // often as the European share makes them likely
  const eu = m.body.caucasian / Math.max(1e-4, m.body.african + m.body.asian + m.body.caucasian)
  ;[m.eyes.iris, m.eyes.irisOuter] = naturalIris(m.body)
  if (R() < 0.6 * eu) {
    m.eyes.iris = pick(R, EYE_COLORS.slice(2))
    m.eyes.irisOuter = darken(m.eyes.iris, 0.45)
  }
  m.hair.style =
    g < 0.4
      ? pick(R, FEMININE_HAIR.slice(0, 7))
      : g > 0.6
        ? pick(R, MASCULINE_HAIR.slice(0, 6))
        : 'bob'
  if (g < 0.4) {
    m.outfit.top = 'vneck'
    m.makeup.mascara = 0.3
    // a groomed, softly arched brow (the default reads heavy and flat on a woman)
    Object.assign(m.brows, { thickness: 0.5, density: 0.72, arch: 0.3 })
  }
  // (a man's lashes are shorter and sparser: full lashes read as mascara)
  if (g > 0.6) Object.assign(m.eyes, { lashLength: 0.32, lashDensity: 0.5 })
  if (m.body.age > 55) m.hair.grey = clamp((m.body.age - 50) / 35, 0, 1)
  return m
}

// ── 2D ↔ 3D ──────────────────────────────────────────────────────────────────
const HAIR_2D: Record<string, string> = {
  'hair-short': 'side-part',
  'hair-spiky': 'messy',
  'hair-bob': 'bob',
  'hair-long': 'long',
  'hair-buns': 'bun',
  'hair-ponytail': 'ponytail',
  'hair-curly': 'curly-short',
  'hair-sidepart': 'side-part',
  'hair-none': 'bald'
}
const BEARD_2D: Record<string, string> = {
  'beard-stubble': 'stubble',
  'beard-full': 'full-beard',
  'beard-goatee': 'goatee',
  mustache: 'mustache'
}
const TOP_2D: Record<string, string> = {
  'torso-tee': 'tee',
  'torso-hoodie': 'hoodie',
  'torso-dress': 'dress',
  'torso-suit': 'blazer',
  'torso-sweater': 'sweater',
  'torso-robe': 'robe',
  'torso-armor': 'armor'
}
const LEGS_2D: Record<string, string> = {
  'legs-pants': 'trousers',
  'legs-shorts': 'shorts',
  'legs-skirt': 'skirt',
  'legs-longskirt': 'long-skirt'
}
const FEET_2D: Record<string, string> = {
  'feet-sneakers': 'sneakers',
  'feet-boots': 'boots',
  'feet-sandals': 'loafers'
}
const HAT_2D: Record<string, string> = {
  'hat-cap': 'cap',
  'hat-beanie': 'beanie',
  'hat-crown': 'crown',
  'hat-headband': 'headband'
}
const ACC_2D: Record<string, string> = {
  'acc-glasses': 'glasses',
  'acc-shades': 'sunglasses',
  'acc-earrings': 'earrings',
  'acc-necklace': 'necklace',
  'acc-monocle': 'glasses'
}
export const EXPR_2D_TO_3D: Record<string, string> = {
  neutral: 'neutral',
  happy: 'smile',
  laugh: 'laugh',
  surprised: 'surprised',
  angry: 'angry',
  sad: 'sad',
  smug: 'smirk',
  shy: 'smile'
}

interface Doc2D {
  parts?: Record<string, { partId: string | null } | undefined>
  palette?: Record<string, string>
  morph?: { height?: number; build?: number; headSize?: number; age?: number }
  expression?: string
}

/** Best-effort 3D look from a 2D look (on top of `base`, e.g. a person seed). */
export function model3dFrom2D(doc: Doc2D, base: Human3DState = defaultModel3D()): Human3DState {
  const m: Human3DState = JSON.parse(JSON.stringify(base))
  const pal = doc.palette || {}
  const part = (slot: string) => doc.parts?.[slot]?.partId ?? null
  if (pal.skin) m.skin.tone = pal.skin
  if (pal.hair) {
    m.hair.color = pal.hair
    m.brows.color = darken(pal.hair, 0.2)
    m.beard.color = pal.hair
  }
  if (pal.eyes) {
    m.eyes.iris = pal.eyes
    m.eyes.irisOuter = darken(pal.eyes, 0.45)
  }
  if (pal.outfitA) m.outfit.topColor = pal.outfitA
  if (pal.outfitB) m.outfit.bottomColor = pal.outfitB
  if (pal.accent) {
    m.outfit.shoesColor = pal.accent
    m.outfit.topColor2 = pal.accent
  }
  const age = doc.morph?.age
  if (typeof age === 'number') m.body.age = age < 0 ? 28 + age * 16 : 28 + age * 52
  if (typeof doc.morph?.height === 'number')
    m.body.height = clamp(0.5 + doc.morph.height * 0.35, 0, 1)
  if (typeof doc.morph?.build === 'number')
    m.body.weight = clamp(0.5 + doc.morph.build * 0.35, 0, 1)
  const hair = part('hair')
  if (hair && HAIR_2D[hair]) m.hair.style = HAIR_2D[hair]
  const fh = part('facialHair')
  m.beard.style = (fh && BEARD_2D[fh]) || 'none'
  const top = part('torso')
  if (top && TOP_2D[top]) m.outfit.top = TOP_2D[top]
  const legs = part('legs')
  if (legs && LEGS_2D[legs]) m.outfit.bottom = LEGS_2D[legs]
  const feet = part('feet')
  if (feet && FEET_2D[feet]) m.outfit.shoes = FEET_2D[feet]
  const acc: string[] = []
  const hat = part('headwear')
  if (hat && HAT_2D[hat]) acc.push(HAT_2D[hat])
  const a = part('accessory')
  if (a && ACC_2D[a]) acc.push(ACC_2D[a])
  m.outfit.accessories = acc
  if (doc.expression) m.expression = EXPR_2D_TO_3D[doc.expression] || 'neutral'
  return sanitizeModel3D(m)
}

/** The 2D palette channels a 3D look implies (so switching back looks alike). */
export function paletteFrom3D(m: Human3DState): Record<string, string> {
  return {
    skin: m.skin.tone,
    hair: m.hair.color,
    eyes: m.eyes.iris,
    outfitA: m.outfit.topColor,
    outfitB: m.outfit.bottomColor,
    accent: m.outfit.shoesColor
  }
}

// ── Randomize ────────────────────────────────────────────────────────────────
export type Lock3D = 'body' | 'face' | 'skin' | 'hair' | 'eyes' | 'makeup' | 'outfit'

/**
 * How far (1 σ) the randomizer may push a face slider: ≈ 0.4 SD of the
 * anthropometric measurement that slider moves most, from the slider
 * Jacobian of the default woman and man (anthropometry.ts norms). Unlisted
 * sliders barely move a measured landmark: RANDOM_SPREAD_DEFAULT.
 */
export const RANDOM_SPREAD: Record<string, number> = {
  'head-scale-horiz-decr-incr': 0.07,
  'head-oval': 0.08,
  'head-round': 0.08,
  'head-triangular': 0.1,
  'head-scale-vert-decr-incr': 0.09,
  'forehead-scale-vert-decr-incr': 0.1,
  'nose-scale-depth-decr-incr': 0.09,
  'forehead-nubian-decr-incr': 0.1,
  'head-fat-decr-incr': 0.12,
  'eye-trans-in-out': 0.12,
  'chin-height-decr-incr': 0.12,
  'head-square': 0.14,
  'eye-scale-decr-incr': 0.15,
  'eye-height2-decr-incr': 0.15,
  'mouth-scale-horiz-decr-incr': 0.15,
  'mouth-lowerlip-height-decr-incr': 0.17,
  'neck-scale-horiz-decr-incr': 0.17,
  'eye-height1-decr-incr': 0.19,
  'eye-push2-in-out': 0.19,
  'nose-curve-concave-convex': 0.19,
  'nose-septumangle-decr-incr': 0.19,
  'mouth-philtrum-volume-decr-incr': 0.19,
  'head-age-decr-incr': 0.2,
  'eye-push1-in-out': 0.2,
  'nose-width3-decr-incr': 0.2,
  'nose-nostrils-width-decr-incr': 0.2,
  'mouth-upperlip-volume-decr-incr': 0.21,
  'mouth-lowerlip-middle-down-up': 0.21,
  'nose-scale-vert-decr-incr': 0.23,
  'nose-greek-decr-incr': 0.23,
  'nose-point-down-up': 0.23,
  'mouth-scale-depth-decr-incr': 0.24,
  'mouth-trans-backward-forward': 0.24,
  'head-rectangular': 0.25,
  'head-invertedtriangular': 0.25,
  'eye-height3-decr-incr': 0.25
}
export const RANDOM_SPREAD_DEFAULT = 0.28

/** Never randomized: head tilt and sideways shifts read as deformity, not variety. */
const RANDOM_SKIP = new Set([
  'head-angle-in-out',
  'head-trans-down-up',
  'head-trans-backward-forward',
  'head-trans-in-out',
  'nose-trans-in-out',
  'mouth-trans-in-out',
  'neck-trans-backward-forward',
  'neck-trans-down-up',
  // the synthetic jaw sliders (jawTargets.ts) stay out of the dice: the
  // MakeHuman chin/jaw targets already vary the lower face, and skipping them
  // keeps every seed's random look exactly what it was before they existed
  'x-chin-shape',
  'x-jaw-angle-in-out',
  'x-jaw-angle-backward-forward',
  'x-jawline-decr-incr',
  'x-vline-decr-incr',
  'x-jowl-decr-incr',
  'x-lowerface-decr-incr',
  'x-chinfront',
  'x-chinpoint-decr-incr',
  'x-chinpad-decr-incr',
  'x-sulcus-decr-incr',
  'x-chintilt-back-forward',
  'x-facesize-decr-incr',
  'x-cheekhollow-decr-incr',
  'x-aegyosal-decr-incr'
])

/** A random face: bounded per-slider spread, at most one head-shape blend. */
export function randomFaceShape(R: Rng): Record<string, number> {
  const shape: Record<string, number> = {}
  const heads: string[] = []
  for (const g of FACE_GROUPS) {
    for (const s of g.sliders) {
      if (RANDOM_SKIP.has(s.id)) continue
      if (s.unipolar) {
        heads.push(s.id)
        continue
      }
      if (R() > 0.55) continue
      const sigma = RANDOM_SPREAD[s.id] ?? RANDOM_SPREAD_DEFAULT
      // gauss() ≈ N(0, 0.33²) on −1..1 → N(0, σ²), clipped at ±3σ
      const v = gauss(R) * 3 * sigma
      if (Math.abs(v) > 0.03) shape[s.id] = Math.round(v * 100) / 100
    }
  }
  if (heads.length && R() < 0.7) {
    const id = pick(R, heads)
    const amp = Math.min(0.4, Math.max(0.15, 4 * (RANDOM_SPREAD[id] ?? RANDOM_SPREAD_DEFAULT)))
    const v = Math.round(R() * amp * 100) / 100
    if (v > 0.03) shape[id] = v
  }
  return shape
}

/** A fresh random look, keeping locked sections from `base`. */
export function randomizeModel3D(
  base: Human3DState,
  R: Rng = Math.random,
  locks: Lock3D[] = []
): Human3DState {
  const m: Human3DState = JSON.parse(JSON.stringify(base))
  const has = (k: Lock3D) => locks.includes(k)
  if (!has('body')) {
    const g = R() < 0.5 ? 0.02 + R() * 0.12 : 0.86 + R() * 0.12
    Object.assign(m.body, {
      gender: g,
      age: Math.round(16 + Math.pow(R(), 1.6) * 62),
      muscle: clamp(0.5 + gauss(R) * 0.6, 0.1, 0.95),
      weight: clamp(0.5 + gauss(R) * 0.55, 0.15, 0.9),
      height: clamp(0.5 + gauss(R) * 0.6, 0.1, 0.9),
      proportions: clamp(0.55 + gauss(R) * 0.4, 0.2, 1),
      breastSize: clamp(0.5 + gauss(R) * 0.6, 0.1, 0.95),
      breastFirmness: clamp(0.5 + gauss(R) * 0.5, 0.2, 0.9)
    })
    const w = [R(), R(), R()]
    const sum = w[0] + w[1] + w[2]
    m.body.african = w[0] / sum
    m.body.asian = w[1] / sum
    m.body.caucasian = w[2] / sum
  }
  if (!has('face')) {
    const shape = randomFaceShape(R)
    // keep body sliders from the base
    for (const [k, v] of Object.entries(m.shape)) {
      const id = k.split('@')[0]
      if (!FACE_GROUPS.some((g) => g.sliders.some((s) => s.id === id))) shape[k] = v
    }
    m.shape = shape
  }
  const female = m.body.gender < 0.5
  if (!has('skin')) {
    Object.assign(m.skin, {
      tone: pick(R, SKIN_TONES),
      flush: clamp(0.3 + gauss(R) * 0.5, 0, 1),
      freckles: R() < 0.25 ? R() * 0.8 : 0,
      moles: R() * 0.4,
      circles: R() * 0.5
    })
  }
  if (!has('hair')) {
    const style = female
      ? pick(R, FEMININE_HAIR)
      : R() < 0.12
        ? pick(R, ['bald', 'long', 'shoulder'])
        : pick(R, MASCULINE_HAIR)
    const natural = R() < 0.9
    const color = natural ? pick(R, HAIR_COLORS.slice(0, 12)) : pick(R, FANTASY_HAIR)
    Object.assign(m.hair, {
      style,
      color,
      tip: R() < 0.15 ? pick(R, HAIR_COLORS.slice(6, 10)) : '',
      highlight: R() < 0.15 ? pick(R, HAIR_COLORS.slice(6, 10)) : '',
      length: clamp(0.5 + gauss(R) * 0.6, 0.1, 1),
      volume: clamp(0.45 + gauss(R) * 0.5, 0.1, 1),
      curl: R() < 0.3 ? R() * 0.8 : R() * 0.2,
      part: Math.round(gauss(R) * 100) / 100,
      fringe: female && R() < 0.4 ? pick(R, ['blunt', 'side', 'curtain', 'wispy']) : 'none',
      grey: m.body.age > 50 ? clamp((m.body.age - 45) / 40 + gauss(R) * 0.2, 0, 1) : 0
    })
    m.brows = {
      style: pick(R, ['natural', 'natural', 'straight', 'arched', 'thick', 'thin']),
      color: darken(color, 0.15),
      thickness: clamp(0.5 + gauss(R) * 0.5, 0.1, 1),
      density: clamp(0.65 + gauss(R) * 0.4, 0.2, 1),
      arch: Math.round(gauss(R) * 80) / 100
    }
    m.beard = {
      ...m.beard,
      style: female
        ? 'none'
        : pick(R, [
            'none',
            'none',
            'stubble',
            'short-beard',
            'full-beard',
            'goatee',
            'mustache',
            'van-dyke'
          ]),
      color,
      length: R(),
      density: clamp(0.6 + gauss(R) * 0.4, 0.2, 1)
    }
  }
  if (!has('eyes')) {
    // by heritage: mostly the population's own brown, light eyes about as
    // often as the European share makes them likely, a rare fantasy colour
    const b = m.body
    const eu = b.caucasian / Math.max(1e-4, b.african + b.asian + b.caucasian)
    const roll = R()
    const iris =
      roll < 0.04
        ? pick(R, FANTASY_EYES)
        : roll < 0.04 + 0.6 * eu
          ? pick(R, EYE_COLORS.slice(2))
          : mixHex(naturalIris(b)[0], '#5b3a22', R() * 0.6)
    Object.assign(m.eyes, {
      iris,
      irisOuter: darken(iris, 0.4 + R() * 0.2),
      irisRight: R() < 0.03 ? pick(R, EYE_COLORS) : '',
      pupil: 0.3 + R() * 0.3,
      pattern: 0.4 + R() * 0.6,
      lashLength: clamp(0.5 + gauss(R) * 0.4, 0.1, 1)
    })
  }
  if (!has('makeup')) {
    const on = female && R() < 0.6
    Object.assign(m.makeup, {
      lipColor: pick(R, LIP_COLORS),
      lips: on ? R() * 0.7 : 0,
      gloss: R() * 0.6,
      shadowColor: pick(R, SHADOW_COLORS),
      shadow: on && R() < 0.5 ? R() * 0.6 : 0,
      liner: on && R() < 0.4 ? R() * 0.7 : 0,
      blushColor: pick(R, BLUSH_COLORS),
      blush: on ? R() * 0.4 : 0,
      mascara: on ? R() * 0.8 : 0
    })
  }
  if (!has('outfit')) {
    const top = female ? pick(R, TOPS_F) : pick(R, TOPS_M)
    m.outfit = {
      top,
      topColor: pick(R, CLOTH_COLORS),
      topColor2: pick(R, CLOTH_COLORS),
      topPattern: R() < 0.7 ? 'solid' : pick(R, ['stripes', 'plaid', 'dots', 'pinstripe']),
      bottom: female ? pick(R, BOTTOMS_F) : pick(R, BOTTOMS_M),
      bottomColor: pick(R, CLOTH_COLORS.slice(2, 12)),
      shoes: pick(R, ['sneakers', 'sneakers', 'boots', 'loafers']),
      shoesColor: pick(R, CLOTH_COLORS),
      accessories: [
        ...(R() < 0.2 ? ['glasses'] : []),
        ...(female && R() < 0.4 ? ['earrings'] : []),
        ...(R() < 0.15 ? ['necklace'] : []),
        ...(R() < 0.15 ? ['watch'] : [])
      ],
      metal: pick(R, ['#c9a45c', '#d8d8dc'])
    }
  }
  return sanitizeModel3D(m)
}

// ── Genetics ─────────────────────────────────────────────────────────────────
/**
 * A child's look from its parents' 3D looks: body/face sliders are a
 * weighted blend + mutation, colours inherit with a dominance bias toward the
 * darker parent, hair texture from either side. `resemblance` 1 = close to
 * the parents, 0 = wild card.
 */
export function inheritModel3D(
  parents: Human3DState[],
  base: Human3DState,
  opts: { resemblance?: number } = {},
  R: Rng = Math.random
): Human3DState {
  const ps = parents.filter(Boolean)
  if (!ps.length) return sanitizeModel3D(base)
  const res = clamp(opts.resemblance ?? 0.8, 0, 1)
  const m: Human3DState = JSON.parse(JSON.stringify(base))
  const w = ps.map(() => 0.3 + R())
  const sw = w.reduce((a, b) => a + b, 0)
  const blend = (get: (p: Human3DState) => number) =>
    ps.reduce((acc, p, i) => acc + get(p) * (w[i] / sw), 0)
  const mutate = (v: number, span: number) => v + gauss(R) * span * (1 - res + 0.15)
  // ancestry + shape blend; the child's own sex/age stay
  for (const k of [
    'african',
    'asian',
    'caucasian',
    'muscle',
    'weight',
    'height',
    'proportions'
  ] as const) {
    m.body[k] = clamp(
      mutate(
        blend((p) => p.body[k]),
        0.25
      ),
      0,
      1
    )
  }
  const keys = new Set(ps.flatMap((p) => Object.keys(p.shape)))
  const shape: Record<string, number> = {}
  for (const k of keys) {
    const v = clamp(
      mutate(
        blend((p) => p.shape[k] || 0),
        0.35
      ),
      -1,
      1
    )
    if (Math.abs(v) > 0.03) shape[k] = Math.round(v * 100) / 100
  }
  m.shape = shape
  const dominant = ps.slice().sort((a, b) => lum(a.skin.tone) - lum(b.skin.tone))
  const pa = dominant[0]
  const pb = dominant[dominant.length - 1]
  m.skin.tone = mixHex(pa.skin.tone, pb.skin.tone, 0.35 + R() * 0.3)
  m.skin.freckles = clamp(blend((p) => p.skin.freckles) + (R() - 0.5) * 0.2, 0, 1)
  const hairParent = pick(R, ps)
  const darkHair = ps.slice().sort((a, b) => lum(a.hair.color) - lum(b.hair.color))[0]
  m.hair.color = R() < 0.65 ? darkHair.hair.color : hairParent.hair.color
  m.hair.curl = clamp(
    blend((p) => p.hair.curl),
    0,
    1
  )
  m.brows.color = darken(m.hair.color, 0.22)
  m.beard.color = m.hair.color
  const eyeParent = ps.slice().sort((a, b) => lum(a.eyes.iris) - lum(b.eyes.iris))[
    R() < 0.7 ? 0 : ps.length - 1
  ]
  m.eyes.iris = eyeParent.eyes.iris
  m.eyes.irisOuter = eyeParent.eyes.irisOuter
  return sanitizeModel3D(m)
}

function lum(hex: string) {
  const v = parseInt(hex.slice(1), 16)
  return 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)
}

/** Reset every slider in a shape group (or all) to neutral. */
export function resetShape(m: Human3DState, groupId?: string) {
  if (!groupId) {
    m.shape = {}
    return
  }
  const g = ALL_SHAPE_GROUPS.find((x) => x.id === groupId)
  if (!g) return
  const ids = new Set(g.sliders.map((s) => s.id))
  for (const k of Object.keys(m.shape)) if (ids.has(k.split('@')[0])) delete m.shape[k]
}

export { DEFAULT_HUMAN3D }
