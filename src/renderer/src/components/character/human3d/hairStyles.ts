// The hairstyle library: each style turns a root sample into one strand path
// (decimetres, rig space). Falling styles are shaped by CUT LINES (a bob is
// "everything cut at the chin"), short styles by length + comb direction,
// gathered styles (ponytails, twin tails, buns, the ancient Chinese up-dos)
// by a per-head PLAN of ties, knots and bundles (see "Gathered styles"
// below): combed over the scalp to a tie, then along a bundle's centre line
// or round a knot; ornaments (ties, ribbons, crown, pins) come from the same
// plan (styleOrnaments → hairOrnaments.ts). Short cuts follow
// barber zones (topZone / taperZone: a long top above the parietal ridge,
// sides and back tapering to ~1 cm around the ears and nape) and are combed
// flat onto the head (grow's `hug`). Brows (anatomical shape + growth
// pattern), lashes, beards and the hairline's baby hairs live here too.
// Pure math (hairGroom helpers); no THREE. Tests: tests/human3dHair.test.js.

import {
  add,
  cellKey,
  collide,
  cross,
  curlStrand,
  dot,
  grow,
  hullRadius,
  norm,
  resample,
  tangential,
  type Collision,
  type Hull,
  type RootSample,
  type V3
} from './hairGroom'

export interface StyleInfo {
  id: string
  label: string
  /** Strand budget at density 1 / quality high. */
  count: number
  /** Ribbon width (dm) at the root. */
  width: number
  points: number
}

export const HAIR_STYLES: StyleInfo[] = [
  { id: 'bald', label: 'Bald', count: 0, width: 0, points: 2 },
  { id: 'buzz', label: 'Buzz cut', count: 22000, width: 0.0075, points: 3 },
  { id: 'crew', label: 'Crew cut', count: 19000, width: 0.014, points: 6 },
  { id: 'side-part', label: 'Side part', count: 17000, width: 0.018, points: 12 },
  { id: 'two-block', label: 'Two-block', count: 17000, width: 0.018, points: 14 },
  { id: 'slick-back', label: 'Slicked back', count: 16000, width: 0.018, points: 12 },
  { id: 'pompadour', label: 'Pompadour', count: 17000, width: 0.018, points: 14 },
  { id: 'undercut', label: 'Undercut', count: 18000, width: 0.018, points: 14 },
  { id: 'messy', label: 'Messy', count: 17000, width: 0.018, points: 10 },
  { id: 'curly-short', label: 'Short curls', count: 17000, width: 0.016, points: 16 },
  { id: 'mohawk', label: 'Mohawk', count: 22000, width: 0.018, points: 10 },
  { id: 'pixie', label: 'Pixie', count: 16000, width: 0.018, points: 12 },
  { id: 'bob', label: 'Bob', count: 15000, width: 0.02, points: 18 },
  { id: 'shoulder', label: 'Shoulder length', count: 15000, width: 0.021, points: 22 },
  { id: 'long', label: 'Long straight', count: 14500, width: 0.022, points: 28 },
  { id: 'long-wavy', label: 'Long waves', count: 14500, width: 0.022, points: 30 },
  { id: 'curly-long', label: 'Long curls', count: 14500, width: 0.02, points: 32 },
  { id: 'hime', label: 'Hime cut', count: 15000, width: 0.022, points: 28 },
  { id: 'afro', label: 'Afro', count: 15000, width: 0.02, points: 18 },
  { id: 'ponytail', label: 'High ponytail', count: 14000, width: 0.019, points: 28 },
  { id: 'low-ponytail', label: 'Low ponytail', count: 14000, width: 0.019, points: 28 },
  { id: 'twin-tails', label: 'Twin tails', count: 14000, width: 0.019, points: 28 },
  { id: 'bun', label: 'Top bun', count: 14000, width: 0.019, points: 22 },
  { id: 'man-bun', label: 'Man bun', count: 13000, width: 0.019, points: 22 },
  { id: 'braid', label: 'Braid', count: 14000, width: 0.019, points: 32 },
  // ancient Chinese styles (hanfu / costume drama)
  { id: 'topknot', label: 'Crowned topknot', count: 14000, width: 0.019, points: 30 },
  { id: 'half-up', label: 'Half-up with knot', count: 14500, width: 0.021, points: 30 },
  { id: 'twin-buns', label: 'Twin buns', count: 14000, width: 0.019, points: 30 },
  { id: 'hanging-loops', label: 'Hanging loops', count: 14500, width: 0.02, points: 32 },
  { id: 'tang-high-bun', label: 'Tang high bun', count: 14500, width: 0.019, points: 32 },
  { id: 'side-bun', label: 'Low side bun', count: 14000, width: 0.019, points: 30 }
]
export const HAIR_STYLE_BY_ID = new Map(HAIR_STYLES.map((s) => [s.id, s]))

export const FRINGES = [
  { id: 'none', label: 'None' },
  { id: 'blunt', label: 'Blunt bangs' },
  { id: 'see-through', label: 'See-through' },
  { id: 'side', label: 'Side-swept' },
  { id: 'curtain', label: 'Curtain' },
  { id: 'wispy', label: 'Wispy' }
]

/**
 * Styles that wear a fringe of their own while none is picked (the two-block's
 * comma fringe); picking one in FRINGES replaces it.
 */
const OWN_FRINGE: Record<string, string> = { 'two-block': 'comma' }

/** The fringe a style actually grows with `fringe` picked. */
export function styleFringe(style: string, fringe: string) {
  return fringe === 'none' ? OWN_FRINGE[style] || 'none' : fringe
}

export const BROW_STYLES = [
  { id: 'natural', label: 'Natural' },
  { id: 'straight', label: 'Straight' },
  { id: 'arched', label: 'Arched' },
  { id: 'thick', label: 'Thick' },
  { id: 'thin', label: 'Thin' },
  { id: 'bushy', label: 'Bushy' },
  { id: 'none', label: 'None' }
]

export const BEARD_STYLES = [
  { id: 'none', label: 'Clean shaven' },
  { id: 'stubble', label: 'Stubble' },
  { id: 'short-beard', label: 'Short beard' },
  { id: 'full-beard', label: 'Full beard' },
  { id: 'goatee', label: 'Goatee' },
  { id: 'van-dyke', label: 'Van Dyke' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'handlebar', label: 'Handlebar' },
  { id: 'chin-strap', label: 'Chin strap' },
  { id: 'mutton', label: 'Mutton chops' }
]

/** Beard style → zone weights (scripts/human3d/masks.py zones) + length (dm). */
export const BEARD_ZONES: Record<
  string,
  { zones: Record<string, number>; length: number; count: number }
> = {
  stubble: {
    zones: { beard: 1, mustache: 1, goatee: 1, sideburn: 1, neck: 0.6 },
    length: 0.014,
    count: 9000
  },
  'short-beard': {
    zones: { beard: 1, mustache: 1, goatee: 1, sideburn: 1, neck: 0.7 },
    length: 0.09,
    count: 9000
  },
  'full-beard': {
    zones: { beard: 1, mustache: 1, goatee: 1, sideburn: 1, neck: 0.9 },
    length: 0.42,
    count: 9000
  },
  goatee: { zones: { goatee: 1, mustache: 1 }, length: 0.18, count: 3200 },
  'van-dyke': { zones: { goatee: 1, mustache: 1 }, length: 0.28, count: 3200 },
  mustache: { zones: { mustache: 1 }, length: 0.08, count: 2400 },
  chevron: { zones: { mustache: 1 }, length: 0.11, count: 2600 },
  handlebar: { zones: { mustache: 1 }, length: 0.13, count: 2600 },
  'chin-strap': { zones: { beard: 0.5, sideburn: 1, goatee: 1 }, length: 0.05, count: 4000 },
  mutton: { zones: { sideburn: 1, beard: 0.7 }, length: 0.12, count: 4500 }
}

/** Head landmarks the styles shape against (rig space, dm). */
export interface HeadFrame {
  c: V3
  rx: number
  ry: number
  rz: number
  eyeY: number
  browY: number
  chinY: number
  mouthY: number
  shoulderY: number
  chestY: number
  /** Ear centre x (abs). */
  earX: number
  /** Shoulder joint (left, +x) x and z — long hair drapes around it. */
  shoulderX?: number
  shoulderZ?: number
  /** The (left, +x) ear's centre — short cuts taper around it. */
  ear?: V3
}

export interface HairParams {
  length: number
  volume: number
  curl: number
  frizz: number
  part: number
  fringe: string
}

const DOWN: V3 = [0, -1, 0]

/** A comb direction kept in the scalp's tangent plane; where the wanted flow
 *  points into/out of the surface (e.g. "sideways" on the side of the head)
 *  it falls back to combing down. */
function tangentFlow(flow: V3, n: V3): V3 {
  const t = tangential(flow, n)
  const l = Math.hypot(t[0], t[1], t[2])
  if (l > 0.35) return norm(t)
  return norm(add(t, tangential(DOWN, n), 1 - l / 0.35))
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const mixV = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
]

/**
 * Barber's "top" zone (1 above the parietal ridge, dipping toward the crown
 * at the back; 0 on the sides and back) from the head-frame elevation
 * (1 = crown top, 0 = mid-forehead height, −1 = eye level) and frontness.
 */
export function topZone(elev: number, front: number) {
  return smooth(0.2, 0.52, elev + 0.32 * Math.max(0, -front))
}

/** A barber's taper: 0 at the sides' lower edge (ears, nape) … 1 at the ridge. */
export function taperZone(elev: number) {
  return smooth(-1.5, -0.15, elev)
}

/**
 * The two-block's STEP (head-frame elevation): the clipped sides end at about
 * the temple / parietal ridge (≈ 3 cm above the ear), dropping behind the
 * ears to below the occiput (only the nape is clipped at the back). Above it is the long top block; there is no blend between
 * the two — the top falls over the step and hides it.
 */
export function twoBlockStep(front: number) {
  return -0.22 - 0.53 * smooth(-0.1, -0.85, front)
}

/**
 * The diffuse albedo a hair swatch renders with (linear RGB in, linear out).
 * Light hair — white, platinum, blonde — is translucent: its brightness comes
 * from highlights, back-light and light wrapping through it, not from a
 * near-white body colour (which reads as a plaster helmet under a filmic
 * curve). Above a knee the luminance is compressed (white ≈ 0.4 linear); dark
 * and mid colours (brown, black, red) pass unchanged.
 */
export function hairAlbedo(rgb: V3, knee = 0.28, slope = 0.4): V3 {
  const l = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
  if (l <= knee) return [rgb[0], rgb[1], rgb[2]]
  const k = (knee + (l - knee) * slope) / l
  return [rgb[0] * k, rgb[1] * k, rgb[2] * k]
}

/** Curl settings from the 0..1 curl slider. */
export function curlParams(curl: number, frizz: number) {
  return {
    wave: curl < 0.45 ? (curl / 0.45) * 0.085 : 0.085 * Math.max(0, 1 - (curl - 0.45) / 0.35),
    curl: curl > 0.35 ? ((curl - 0.35) / 0.65) * 0.1 : 0,
    period: 1.1 - curl * 0.85,
    frizz: frizz * 0.05
  }
}

/**
 * Grow one scalp strand for `style`. Returns raw points or null (root not
 * used by the style). `R` is the strand's PRNG; `clump` is shared per clump.
 */
export function scalpStrand(
  style: string,
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number,
  clump: number
): number[] | null {
  const p = root.p
  const n = root.n
  const d: V3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]]
  const az = Math.atan2(d[0], d[2])
  const front = Math.cos(az)
  const side = Math.sin(az)
  const elev = d[1] / f.ry
  const partX = hp.part * f.rx * 0.38
  const away = d[0] - partX >= 0 ? 1 : -1
  const lenK = 0.55 + hp.length * 0.9
  const margin = 0.012 + hp.volume * 0.1 * (0.25 + R() * 0.75)
  const lift = 0.12 + hp.volume * 0.35
  const jitter = (s: number) => (R() - 0.5) * s

  // Fringe roots: front of the crown, near the hairline
  // Fringe roots: a TRIANGULAR section at the front, its apex ~4–5 cm back
  // at the centre, narrowing to the temples (a band right across the head
  // reads as a panel with hard edges)
  const fringeW =
    hp.fringe !== 'none'
      ? smooth(0.58, 0.72, front - Math.max(0, elev - 0.2) * 0.4) *
        smooth(0.15, 0.35, elev) *
        smooth(0.9, 0.6, elev)
      : 0
  // (a feathered edge: the fringe's seam with the side hair is ragged, not a line)
  const isFringe =
    fringeW > 0.3 && (FALLING.has(style) || FRINGED_UPDOS.has(style)) && fringeW > 0.3 + R() * 0.45
  if (isFringe) {
    // (a sparse fringe leaves some of its roots to the style's own hair)
    const fr = fringeStrand(hp.fringe, root, f, hp, hull, R)
    if (fr) return fr
  }
  // (the style's own hair along the fringe's seam: narrower cards — wide
  // ones lie over the fringe's sides as a staircase of dark blocks)
  if (fringeW > 0.12 && FALLING.has(style)) root.cardK = Math.min(root.cardK ?? 1, 0.7)

  // Barber zones for the short cuts: `top` = above the parietal ridge (the
  // "horseshoe", dipping toward the crown at the back), `taper` = 0 at the
  // sides' lower edge (around the ears, the nape) … 1 up at the ridge
  const top = topZone(elev, front)
  // ...and tighter still right around the ear (barbers cut around it)
  const earD = f.ear
    ? Math.hypot(Math.abs(p[0]) - f.ear[0], (p[1] - f.ear[1]) * 0.8, p[2] - f.ear[2])
    : 1
  const taper = taperZone(elev) * (0.45 + 0.55 * smooth(0.3, 0.6, earD))
  const buzzSides = () =>
    grow(
      {
        root: p,
        normal: n,
        length: 0.022 + R() * 0.01,
        segments: 2,
        dir: add(tangentFlow([0, -1, -0.6], n), n, 0.35),
        stiffness: 0.9,
        gravity: 0,
        margin: 0.002
      },
      null
    )

  switch (style) {
    case 'buzz':
      return grow(
        {
          root: p,
          normal: n,
          length: 0.026 + R() * 0.012,
          segments: 2,
          // clipped short, lying back and down with the growth direction
          dir: add(tangentFlow([0, -0.4, -1], n), n, 0.45),
          stiffness: 0.9,
          gravity: 0,
          margin: 0.002
        },
        null
      )
    case 'crew': {
      // top 2–3 cm brushed up at the front and back over the crown; sides
      // and back clipped to ~1 cm, tapering to the ears and nape
      const Ltop = 0.19 + 0.12 * smooth(-0.3, 0.9, front)
      const Lside = 0.055 + 0.055 * taper
      const L = (Lside + (Ltop - Lside) * top) * lenK + jitter(0.02)
      const topFlow: V3 = front > 0.35 ? [0, 0.7, 0.45] : [0, 0.05, -1]
      const flow = mixV([0, -1, -0.5], topFlow, top)
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 5,
          dir: add(tangentFlow(flow, n), n, 0.2 + 0.3 * top),
          stiffness: 0.85,
          gravity: 0.04,
          margin: 0.003 + 0.008 * top,
          hug: 0.008 + 0.022 * top,
          hugK: 0.35
        },
        hull
      )
    }
    case 'side-part':
    case 'pixie': {
      // the top (5–8 cm) combed away from the part and a little back, lifted
      // at the front; the sides and back short (1–2.5 cm, tapering to the
      // ears and nape), combed down and back, flat to the head
      const pixie = style === 'pixie'
      const Ltop = (pixie ? 0.62 : 0.5) + (pixie ? 0.28 : 0.26) * smooth(-0.4, 0.8, front)
      const Lside = (pixie ? 0.17 : 0.09) + (pixie ? 0.15 : 0.13) * taper
      const L = (Lside + (Ltop - Lside) * top) * lenK + jitter(0.03 + 0.04 * top)
      const sweep = smooth(-0.6, 0.25, front)
      const topFlow: V3 = [away * (0.95 * sweep + 0.15), -0.05, -0.5 + front * 0.2]
      // pixie: the front sweeps forward across the forehead (side-swept bangs)
      if (pixie && front > 0.55 && elev < 0.5) topFlow[2] = 0.45
      const flow = mixV([-side * 0.1, -1, -0.55], topFlow, top)
      const frontLift = top * smooth(-0.1, 0.8, front)
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 10,
          dir: add(tangentFlow(flow, n), n, 0.06 + frontLift * (0.2 + hp.volume * 0.35)),
          stiffness: 0.8,
          gravity: 0.06 + 0.14 * (1 - top),
          margin: 0.003 + top * margin * 0.5,
          // combed flat: the front lifts, then everything lies on the head
          hug: 0.006 + top * (0.012 + hp.volume * 0.05),
          hugK: 0.55
        },
        hull
      )
    }
    case 'slick-back': {
      // everything combed straight back; sides shorter, flat
      const L = (0.3 + 0.15 * taper + 0.5 * top) * lenK + jitter(0.05)
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 10,
          dir: add(tangentFlow([d[0] * 0.12, 0.15 - (1 - top) * 0.6, -1], n), n, 0.04),
          stiffness: 0.86,
          gravity: 0.18,
          margin: 0.005 + hp.volume * 0.02 * top,
          hug: 0.006 + hp.volume * 0.03 * top,
          hugK: 0.6
        },
        hull
      )
    }
    case 'pompadour': {
      // the front swept UP and rolled back over the top (a crest a few cm
      // high, not a tower); sides short and combed back
      const crest = smooth(0.2, 0.55, front) * smooth(0.2, 0.6, elev)
      const L = (0.12 + 0.1 * taper + 0.25 * top + crest * 0.5) * lenK + jitter(0.04)
      const roll = (_q: V3, s: number): V3 => {
        // up and slightly forward, rolling over and back
        const a = Math.min(1, s / 0.55) * Math.PI * 0.7
        return [0, Math.cos(a), 0.45 * Math.cos(a) - Math.sin(a)]
      }
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 12,
          dir:
            crest > 0.15
              ? add(n, [0, 0.45, 0.55], 1)
              : add(tangentFlow([0, -0.3 * (1 - top), -1], n), n, 0.06 + top * 0.2),
          stiffness: crest > 0.15 ? 0.55 : 0.75,
          gravity: 0.03 + (1 - crest) * 0.12,
          steer: crest > 0.15 ? roll : undefined,
          margin: 0.004 + crest * 0.03,
          hug: 0.01 + top * 0.03 + crest * 0.28,
          hugK: 0.35
        },
        hull
      )
    }
    case 'undercut': {
      // long top, buzzed sides and back
      if (elev < 0.42 + Math.abs(side) * 0.1 || (front < -0.3 && elev < 0.65)) return buzzSides()
      const L = 0.95 * lenK + jitter(0.08)
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 12,
          dir: add(tangentFlow([away * 0.9, 0.3, -0.2], n), n, 0.4),
          stiffness: 0.7,
          gravity: 0.32,
          margin: margin
        },
        hull
      )
    }
    case 'two-block':
      return twoBlockStrand(root, f, hp, hull, R, front, side, elev, taper, fringeW, clump)
    case 'messy': {
      const L = (0.18 + 0.1 * taper + (0.22 + R() * 0.2) * top) * lenK
      const flow: V3 = norm([(clump - 0.5) * 2 + jitter(0.6), 0.6, front > 0 ? 0.7 : -0.5])
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 9,
          dir: add(tangentFlow(mixV([0, -1, -0.4], flow, top), n), n, 0.3 + 0.5 * top),
          stiffness: 0.62,
          gravity: 0.14,
          margin: 0.004 + margin * top,
          hug: 0.012 + 0.05 * top,
          hugK: 0.3
        },
        hull
      )
    }
    case 'curly-short':
      return grow(
        {
          root: p,
          normal: n,
          length: (0.38 + R() * 0.12) * lenK,
          segments: 14,
          dir: add(n, tangential([away * 0.4, 0.4, 0.2], n), 0.6),
          stiffness: 0.7,
          gravity: 0.12,
          margin: margin * 0.8
        },
        hull
      )
    case 'mohawk': {
      const w = smooth(0.2, 0.1, Math.abs(d[0]))
      if (w <= 0 || elev < -0.1 || R() > w) return buzzSides()
      const L = (0.45 + smooth(-0.2, 0.6, front) * 0.6) * lenK + jitter(0.05)
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 9,
          dir: add(n, [0, 0.5, 0.15], 1),
          stiffness: 0.95,
          gravity: 0,
          margin: 0.004
        },
        hull
      )
    }
    case 'afro': {
      const radial = norm(d)
      const R0 = (1.45 + hp.length * 0.5) * (0.9 + hp.volume * 0.25)
      const L = Math.max(0.15, R0 - Math.hypot(d[0], d[1] * 0.92, d[2])) + jitter(0.08)
      return grow(
        {
          root: p,
          normal: n,
          length: L,
          segments: 16,
          dir: add(radial, [0, 0.25, 0], 1),
          stiffness: 0.92,
          gravity: 0,
          margin: 0.01
        },
        hull
      )
    }
    case 'bob':
    case 'shoulder':
    case 'long':
    case 'long-wavy':
    case 'curly-long':
    case 'hime':
      return fallingStrand(style, root, f, hp, hull, R, margin, lift, away, front, side, elev)
    case 'braid':
      return braidStrand(root, f, hp, hull, R, clump)
    case 'bun':
    case 'man-bun':
      return bunStrand(style, root, f, hp, hull, R)
    default: {
      const plan = updoPlan(style, f, hp, hull)
      if (!plan) return null
      return updoStrand(style, plan, root, f, hp, hull, R, {
        front,
        side,
        elev,
        margin,
        lift,
        away
      })
    }
  }
}

const FALLING = new Set(['bob', 'shoulder', 'long', 'long-wavy', 'curly-long', 'hime', 'pixie'])

/**
 * A falling style's strand rooted at the front of the parting, combed straight
 * back over the crown — the retry for a strand whose own comb would hang
 * across the face (those are dropped, and dropping every one of them opened a
 * 2–3 cm wedge of bare scalp at the front of the parting). null = not there.
 */
export function partingStrand(
  style: string,
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number
): number[] | null {
  if (!FALLING.has(style) || hp.fringe !== 'none') return null
  const p = root.p
  const d: V3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]]
  const az = Math.atan2(d[0], d[2])
  const front = Math.cos(az)
  const partX = hp.part * f.rx * 0.38
  if (front < 0.3 || Math.abs(d[0] - partX) > 0.3) return null
  const away = d[0] - partX >= 0 ? 1 : -1
  const side = Math.sin(az)
  return fallingStrand(
    style,
    root,
    f,
    hp,
    hull,
    R,
    0.012,
    0.1,
    away,
    front,
    side,
    d[1] / f.ry,
    false,
    true
  )
}
/** Styles combed away from a parting line (x = part · rx · 0.38). */
export const PARTED = new Set([...FALLING, 'side-part'])
/** Roots this close to the parting (dm) are drawn toward it … */
export const PART_BAND = 0.16
/** … to start this far (dm) either side of the line. */
export const PART_EDGE = 0.012

/**
 * Draw scalp roots near the parting line toward it (in place). Strands either
 * side of a parting comb AWAY from it, so their cards lie sideways and cover
 * only the scalp on their own side: the bare strip a parting shows is the
 * distance from the line to the nearest roots, and with randomly sampled
 * roots (one card per ~2 cm²) that read as a 1.5–2 cm wedge of scalp. Roots
 * within PART_BAND are remapped monotonically (|dx| → EDGE … BAND, denser at
 * the line), so hair starts within a few mm of it on both sides — a parting
 * is a thin line. Only over the top / front (the back falls straight).
 */
export function toParting(root: RootSample, f: HeadFrame, part: number) {
  const p = root.p
  const w = smooth(-0.25, 0.05, p[2] - f.c[2])
  if (w <= 0) return
  const partX = part * f.rx * 0.38
  const dx = p[0] - f.c[0] - partX
  const a = Math.abs(dx)
  if (a >= PART_BAND) return
  const t = PART_EDGE + (PART_BAND - PART_EDGE) * Math.pow(a / PART_BAND, 1.6)
  p[0] = f.c[0] + partX + (dx < 0 ? -1 : 1) * (a + (t - a) * w)
}

/** Updos that take a fringe (their front isn't pulled back into the knot). */
const FRINGED_UPDOS = new Set(['half-up', 'hanging-loops'])

function fallingStrand(
  style: string,
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number,
  margin: number,
  lift: number,
  away: number,
  front: number,
  side: number,
  elev: number,
  /** Combed straight back (the loose part of a half-up): no parting, nothing in front of the shoulders. */
  back = false,
  /** Combed up and back over the crown first (the front of a parting). */
  over = false
): number[] {
  const p = root.p
  const n = root.n
  // Cut line by style; the length slider moves it
  let cutY: number
  const lk = hp.length - 0.5
  if (back) front = Math.min(front, 0)
  switch (style) {
    case 'bob':
      cutY = f.chinY - 0.15 - lk * 0.6 - front * 0.12
      break
    case 'shoulder':
    case 'curly-long':
      cutY = f.shoulderY - 0.1 - lk * 1.2
      break
    default:
      cutY = f.chestY - 0.6 - lk * 3.0
  }
  // Hime: side locks cut at the chin, the rest long
  if (style === 'hime' && Math.abs(side) > 0.55 && front > -0.1 && elev < 0.55)
    cutY = f.chinY - 0.05
  // U-shaped hemline (longest at the centre back), layered + ragged ends
  const x = p[0] - f.c[0]
  if (style !== 'bob' && !(style === 'hime' && cutY === f.chinY - 0.05)) {
    cutY += Math.abs(x) * 0.35 + Math.max(0, front) * 0.35
    cutY += (R() - 0.5) * 0.45 * (style === 'hime' ? 0.15 : 1)
  }
  cutY += (R() - 0.5) * 0.08
  // Comb: away from the part, framing the face; the back falls straight
  const faceFrame = smooth(0.2, 0.8, front)
  // the parting only exists on the top/front; the back falls straight down
  const partW = smooth(-0.35, 0.35, front)
  const flow: V3 = over
    ? [away * 0.3, 0.6, -0.8]
    : back
      ? [-side * 0.15, -0.5, -0.8]
      : [
          away * (0.55 + faceFrame * 0.6) * partW,
          -0.2 - (1 - partW) * 0.6,
          -0.35 - faceFrame * 0.25
        ]
  // at the hairline the hair leaves the skin flat (no lift, no volume
  // gap): a lifted front edge reads as a dark band of bare scalp
  const edge = hairlineEdge(root.u)
  const dir = add(tangentFlow(flow, n), n, lift * 0.6 * (1 - edge))
  // the side of the face a lock is combed to is its side of the PARTING, not
  // of the head's centre: with an off-centre part, strands rooted between the
  // centre line and the part were steered across it, opening a wedge of bare
  // scalp at its front (the combed-back loose part of a half-up: by position)
  const faceSide = (dx: number) => (back ? Math.sign(dx || away) : away)
  return grow(
    {
      root: p,
      normal: n,
      length: 9,
      segments: 30,
      dir,
      stiffness: 0.7,
      gravity: 0.42,
      margin: margin * (1 - 0.6 * edge),
      // over the top and front of the head it lies on the scalp; below, and
      // everywhere at the back, it falls free — pulled into the hollow under
      // the occiput it would wrap inward and show a dark band across the back
      hug: front > -0.25 || elev > 0.6 ? 0.008 + hp.volume * 0.05 : undefined,
      hugK: 0.3,
      hugAbove: f.eyeY + 0.35,
      hugFade: 0.55,
      // below the shoulders the hair lies on the back / chest (layers a
      // little apart by their margin, so the mass keeps some thickness)
      torsoHug: margin * 1.5 + 0.015,
      torsoHugK: 0.45,
      torsoHugBelow: f.shoulderY,
      // Gravity's drape around the shoulders: hair hangs from the HEAD, so a
      // lock reaching the shoulder lies over its top and falls in front of it
      // (face-side locks) or behind it (the rest) — never sliding out over
      // the shoulder tip to hang beside the arms as a cape (the arms lower
      // after the hair is grown, too: hair beside the trunk would be in them)
      constrain: (q, s) => {
        // never down across the face: in front of it, between the brows and
        // the chin, front hair stays beside it (a lock slanting over the eye
        // and cheek otherwise slipped through whenever a fringe was set)
        if (
          q[1] < f.browY - 0.05 &&
          q[1] > f.chinY - 0.1 &&
          q[2] > f.c[2] + f.rz * 0.3 &&
          Math.abs(q[0] - f.c[0]) < f.rx * 0.88
        )
          // (at the face's edge, past the cheekbones: face-framing, not a
          // line down the cheek; on the strand's own side of the PARTING)
          q[0] = f.c[0] + faceSide(q[0] - f.c[0]) * f.rx * 0.88
        if (s < 0.08 || f.shoulderX == null) return
        const below = smooth(f.shoulderY + 0.9, f.shoulderY + 0.1, q[1])
        if (below <= 0) return
        const xMax = f.shoulderX * 0.66 + hp.volume * 0.15
        const ax = Math.abs(q[0])
        if (ax > xMax) q[0] = Math.sign(q[0]) * (ax - (ax - xMax) * 0.55 * below)
        // round the shoulder mass: off its top to the front / back
        const sz = f.shoulderZ ?? 0
        const wide = smooth(f.shoulderX * 0.35, f.shoulderX * 0.6, Math.abs(q[0]))
        const k = 0.35 * below * wide
        if (front > 0.15) {
          const zMin = sz + 0.75
          if (q[2] < zMin) q[2] += (zMin - q[2]) * k
        } else {
          const zMax = sz - 0.6
          if (q[2] > zMax) q[2] -= (q[2] - zMax) * k
        }
      },
      cutY,
      steer: (q, s) => {
        // never curtain the face: in front of it, comb out to the side
        const dx = q[0] - f.c[0]
        if (q[2] > f.c[2] + f.rz * 0.35 && Math.abs(dx) < f.rx * 0.95 && q[1] > f.chinY - 0.1) {
          return [faceSide(dx) * 1.2, -0.2, -0.5]
        }
        // below the jaw, locks settle in front of or behind the shoulders
        // (by where they grew) instead of fanning straight out
        if (s < 0.15 || q[1] > f.chinY) return null
        const inward = -Math.sign(q[0] - f.c[0]) * 0.35
        const ahead = front > 0.15
        // … and once past the shoulder line they lie ON the back / chest
        // (the torso collider holds them on it): steering them on away
        // from the body hung the back hair as a stiff slab standing
        // centimetres off the shoulder blades
        const below = smooth(f.shoulderY + 0.2, f.shoulderY - 0.6, q[1])
        const z = (ahead ? 0.45 : -0.45) * (1 - below) + (ahead ? -0.3 : 0.35) * below
        return [inward, -1, z]
      }
    },
    hull
  )
}

/**
 * Keep `q` (in place) between `lo` and `hi` (dm) above the head hull: pushed
 * out to `lo`, pulled back toward `hi` by `k` of the excess. A short layered
 * cut's VOLUME: each strand lies in its own layer of a shell whose thickness
 * varies over the head (full on the crown, flat over the clipped sides and
 * the forehead) — a collision margin can't do that (it is one value per
 * strand, so a crown strand reaching the forehead would stand off it).
 */
function shellTo(h: Hull, q: V3, lo: number, hi: number, k: number) {
  const dx = q[0] - h.c[0]
  const dy = q[1] - h.c[1]
  const dz = q[2] - h.c[2]
  const d = Math.hypot(dx, dy, dz)
  if (d < 1e-6) return
  const r = hullRadius(h, dx / d, dy / d, dz / d)
  if (r <= 0) return
  const a = d - r
  const t = a < lo ? lo : a > hi ? a - (a - hi) * k : a
  if (t === a) return
  const s = (r + t) / d
  q[0] = h.c[0] + dx * s
  q[1] = h.c[1] + dy * s
  q[2] = h.c[2] + dz * s
}

/** The two-block's parting (x off the head centre, dm): a little off centre, toward `part`. */
function commaPart(hp: HairParams, f: HeadFrame) {
  return (hp.part >= 0 ? 1 : -1) * f.rx * (0.06 + 0.3 * Math.abs(hp.part))
}

/**
 * The Korean two-block (투블럭), the K-drama / idol "flower boy" cut: the
 * sides and back CLIPPED (3 mm at the ears and nape … 1.5 cm) up to a step at
 * the temple / parietal ridge (lower at the back: the occiput), and a long top
 * (≈ 8–12 cm) NOT blended into them — combed forward and down from the crown
 * whorl, it falls over the step and hides it, ending at the top of the ears,
 * the brow tails and the occiput, and in front becomes a textured fringe (the
 * comma, 쉼표머리, unless another fringe is picked). The volume sits on the
 * crown and thins down the sides, so the silhouette tucks in over the clipped
 * hair (no mushroom overhang); the top's edge is point-cut into ragged pieces
 * whose tips tuck onto the clipped hair (no bowl line).
 */
function twoBlockStrand(
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number,
  front: number,
  side: number,
  elev: number,
  taper: number,
  fringeW: number,
  clump: number
): number[] | null {
  const p = root.p
  const n = root.n
  const d: V3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]]
  const jitter = (s: number) => (R() - 0.5) * s
  // ── the clipped sides, back and nape (5 mm round the ears and at the
  // nape … 1.4 cm at the step; combed down and back, lying close)
  if (elev < twoBlockStep(front) + jitter(0.06)) {
    // (finest at the hairline's edge: a fade, not a fringe of stubble that
    // hangs past it onto the neck)
    const L = (0.05 + 0.09 * taper) * (0.85 + R() * 0.3) * (1 - 0.75 * hairlineEdge(root.u))
    // wide cards lying flat: clipped hair mats into an even, darker tone —
    // narrow ones standing off the skin read as dark specks (dirt)
    root.cardK = 1.6
    return grow(
      {
        root: p,
        normal: n,
        length: L,
        segments: 5,
        dir: add(tangentFlow([-side * 0.15, -1, -0.5], n), n, 0.1),
        stiffness: 0.85,
        gravity: 0.04,
        margin: 0.003,
        hug: 0.005,
        hugK: 0.6
      },
      hull
    )
  }
  // ── the top block
  const h = hull.hull
  const lk = hp.length - 0.5
  const fr = styleFringe('two-block', hp.fringe)
  const zf = d[2] / f.rz
  const ax = Math.abs(d[0]) / f.rx
  const tc = 0.09 + hp.volume * 0.32
  const tSide = 0.04 + hp.volume * 0.03
  // (layers go by the clump too: the top breaks into separate pieces; more
  // of them toward the outside, so the silhouette is the full, airy one)
  const layer = 0.12 + 0.88 * (0.6 * Math.sqrt(R()) + 0.4 * clump)
  const edge = hairlineEdge(root.u)
  /** The shell (see shellTo) for a strand `len` long cut at `cut`. */
  const shell = (len: number, cut: number) => (q: V3, s: number) => {
    const e = (q[1] - f.c[1]) / f.ry
    const qx = q[0] - f.c[0]
    const qz = q[2] - f.c[2]
    const fq = qz / (Math.hypot(qx, qz) || 1)
    // lofted over the whole top — arching up and forward from the crown
    // before it falls into the fringe — close over the temples and the
    // clipped sides (volume at the temples is the mushroom's box), and
    // fuller on the top's middle than at its corners (round, not a box)
    const lat = 1 - 0.65 * smooth(0.05, 0.9, Math.abs(qx) / f.rx)
    let T = tSide + (tc - tSide) * smooth(-0.15, 0.6, e + 0.25 * Math.max(0, -fq)) * lat
    // over the forehead it lies on the skin: a fringe, not a visor
    T += (0.02 - T) * smooth(0.35, 0.65, fq) * smooth(-0.05, -0.4, e)
    // the tips tuck in a little onto the clipped hair
    T *= 0.7 + 0.3 * smooth(cut, cut + 0.25, q[1])
    // rising off the scalp from the root; flat at the hairline's edge
    T *= Math.min(1, (s * len) / 0.12) * (1 - 0.6 * edge)
    shellTo(h, q, T * layer * 0.8, T * (0.2 + 0.8 * layer), 0.6)
  }
  // its front: the fringe (a root a sparse fringe skips stays bare — the
  // hair from behind lies over it; combed forward it would hang in the face)
  const fringeRoot =
    fr === 'comma'
      ? zf > 0.5 + jitter(0.12) && ax < 0.72 + jitter(0.1) && elev > -0.25
      : fringeW > 0.3 && fringeW > 0.3 + R() * 0.45
  if (fringeRoot) return fringeStrand(fr, root, f, hp, hull, R, shell)

  // (the hair behind the fringe, combed forward, ends on the top: layered)
  const ahead = zf > 0.05 && ax < 0.6 ? 0.8 : 1
  const L =
    (0.86 + 0.24 * smooth(-0.6, 0.4, front)) * (0.55 + hp.length * 0.9) * ahead + jitter(0.1)
  // the edge (rig y): ~1 cm above the ear on the sides, the occiput at the
  // back (a diagonal behind the ear), well above the brows at the temples
  // (the forehead corners show beside the fringe)
  const earTop = f.ear ? f.ear[1] + 0.26 : f.eyeY + 0.15
  let cut = earTop + 0.1 - lk * 0.16
  cut += (f.eyeY - lk * 0.2 - cut) * smooth(-0.2, -0.85, front)
  cut += (f.browY + 0.18 - cut) * smooth(0.3, 0.75, front)
  // point-cut: ragged pieces sharing a length, a little more per hair
  const az = Math.atan2(d[0], d[2])
  const piece = cellKey(Math.floor(az / 0.085), Math.floor(elev / 0.3), 23, 53) / 4294967296
  cut += (piece - 0.5) * 0.14 + jitter(0.04)
  // ...clear of the ear (barbers cut round it), and the hair combed forward
  // over the top never reaches into the face (that's the fringe's job)
  if (f.ear) {
    const earAz = Math.atan2(f.ear[0] - f.c[0], f.ear[2] - f.c[2])
    if (Math.abs(Math.abs(az) - earAz) < 0.4) cut = Math.max(cut, earTop + 0.03)
  }
  // (ending ON the head: a band of tips at the hairline would wall the fringe in)
  if (zf > -0.3 && ax < 0.6) cut = Math.max(cut, f.c[1] + 0.08)
  const away = d[0] - commaPart(hp, f) >= 0 ? 1 : -1
  // down from the crown whorl: forward over the top, down the sides and back
  // (each clump a little its own way: separated, textured pieces)
  const flow: V3 = [
    away * 0.25 * smooth(0, 0.6, zf) * smooth(0.6, 0.2, ax) + (clump - 0.5) * 0.4,
    -1,
    0.55 - 0.8 * smooth(0.45, 0.75, ax)
  ]
  const eyeX = f.rx * 0.7
  const sh = shell(L, cut)
  return grow(
    {
      root: p,
      normal: n,
      length: Math.max(0.1, L),
      segments: 13,
      dir: add(tangentFlow(flow, n), n, 0.15 + hp.volume * 0.4 * smooth(-0.2, 0.6, elev)),
      stiffness: 0.78,
      gravity: 0.1,
      margin: 0.004,
      cutY: cut,
      constrain: (q, s) => {
        sh(q, s)
        // beside the eyes, never over them
        if (q[1] < f.browY + 0.06 && q[1] > f.chinY && q[2] > f.c[2] + f.rz * 0.3) {
          const dx = q[0] - f.c[0]
          if (Math.abs(dx) < eyeX) q[0] = f.c[0] + Math.sign(dx || away) * eyeX
        }
      }
    },
    hull
  )
}

/**
 * One fringe (bangs) strand, after the fringes East Asian actresses and idols
 * wear (see-through air bangs, full soft ぱっつん, 八字 curtain, side-swept):
 * from its roots 1.5–2 cm behind the hairline the hair runs forward over it
 * and lies ON the forehead (never a slab standing off it), curving with it.
 * The fringe is cut in PIECES ~1–1.3 cm wide: a piece's strands share a
 * length and converge at their tips, so the ends separate into soft, uneven
 * points instead of one hard edge; the outer pieces are longer and sweep out
 * into the side hair. Long pieces fall beside the eyes, never over them.
 * Returns null for a root a sparse fringe leaves to the style's own hair.
 * `shell` (a short layered cut's volume — see shellTo; a factory taking the
 * strand's length and cut) replaces the plain forehead hug.
 */
function fringeStrand(
  fringe: string,
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number,
  shell?: (len: number, cut: number) => (q: V3, s: number) => void
): number[] | null {
  const p = root.p
  const n = root.n
  const x = p[0] - f.c[0]
  const sx = x >= 0 ? 1 : -1
  // 0 at the centre … ~0.7 at the temples
  const ax = Math.min(1, Math.abs(x) / f.rx)
  const sgn = hp.part >= 0 ? 1 : -1
  const see = fringe === 'see-through'
  // density: air bangs are a few separated wisps, the forehead between them
  const keep = see ? 0.4 : fringe === 'wispy' ? 0.7 : fringe === 'comma' ? 0.85 : 1
  if (keep < 1 && R() > keep) return null
  // the piece this root's hair belongs to (deterministic by position)
  const pw = see ? 0.1 : fringe === 'comma' ? 0.14 : 0.13
  const pc = Math.floor(x / pw)
  const pr = cellKey(pc, 7, fringe.length, 31) / 4294967296
  const px = (pc + 0.5) * pw
  const rj = R() - 0.5
  // the outer pieces: longer, framing the face
  const sideW = smooth(0.38, 0.62, ax)
  // cut line (rig y), sideways drift at the tip (dm), tip convergence 0..1
  let cut: number
  let drift: number
  let conv: number
  // (comma: the tips' side of the parting, and how far their ends turn back in)
  let sp = sx
  let hook = 0
  switch (fringe) {
    case 'see-through':
      // 시스루뱅 / 空气刘海: thin wisps at the brows, longer at the sides
      cut = f.browY - 0.01 - ax * 0.15 - sideW * 0.35 + (pr - 0.5) * 0.08 + rj * 0.03
      drift = sx * (0.02 + sideW * 0.18)
      conv = 0.75
      break
    case 'wispy':
      cut = f.browY - 0.02 - ax * 0.1 - sideW * 0.2 + (pr - 0.5) * 0.07 + rj * 0.03
      drift = sx * (0.02 + sideW * 0.12)
      conv = 0.6
      break
    case 'curtain':
      // 八字刘海: parted in the middle, sweeping out and down to the cheekbones
      cut = f.browY - 0.04 - ax * 0.55 + (pr - 0.5) * 0.05 + rj * 0.02
      drift = sx * (0.2 + ax * 0.2)
      conv = 0.4
      break
    case 'side': {
      // swept from the parting across the forehead, longest at the far temple
      const across = (-sgn * x) / f.rx + 0.7
      cut = f.browY + 0.06 - across * 0.18 + (pr - 0.5) * 0.04 + rj * 0.02
      drift = -sgn * (0.18 + 0.1 * across)
      conv = 0.4
      break
    }
    case 'comma': {
      // 쉼표머리, the two-block's fringe: parted a little off centre; at the
      // parting the pieces are cut shorter and swept apart (the opening — a
      // sliver of forehead), beside it they are longest (to the brows), and
      // toward the temples they sweep up and out, their ends turning back in
      // (each side a comma; the outer forehead corners show)
      const xr = x - commaPart(hp, f)
      const ar = Math.min(1, Math.abs(xr) / f.rx)
      sp = xr >= 0 ? 1 : -1
      // the opening at the parting, and the sweep up toward the temples
      // (the outer forehead corners show): longest just beside the parting
      const open = smooth(0.17, 0.02, ar)
      const sweep = smooth(0.22, 0.7, ax)
      // layered (thinned) the Korean way: most of the fringe is cut short
      // (and the hair from further back shorter still), only a few pieces
      // reach the brows — the tips thin out down the forehead and it shows
      // between the pieces; whole pieces vary too (a point-cut, not a ruler)
      const back = smooth(0.75, 0.45, (p[2] - f.c[2]) / f.rz)
      const thin = smooth(0.2, 0.55, R())
      const pieceLen = cellKey(pc, 11, 5, 97) / 4294967296
      cut =
        f.browY -
        0.02 +
        back * 0.12 +
        thin * (0.1 + 0.14 * R()) +
        open * 0.24 +
        sweep * 0.27 -
        (hp.length - 0.5) * 0.1 +
        (pieceLen - 0.5) * 0.16 +
        (pr - 0.5) * 0.06 +
        rj * 0.04
      // (over the eyes it stops at the brows, however long the cut)
      cut = Math.max(cut, f.browY - 0.05)
      // swept apart at the parting and out toward the temples, the ends
      // curling back in toward the face (the comma)
      drift = sp * (0.04 + open * 0.12 + sweep * 0.12)
      hook = sp * (0.03 + sweep * 0.05)
      conv = 0.78
      break
    }
    default:
      // ぱっつん: full, at the brows, softly rounded and piecey
      cut = f.browY - 0.025 - ax * 0.12 - sideW * 0.15 + (pr - 0.5) * 0.05 + rj * 0.03
      drift = sx * (0.01 + sideW * 0.08)
      conv = 0.5
  }
  // the tip's x: the strand's own, drawn toward its piece's
  const tx = f.c[0] + (x + drift) * (1 - conv) + (px + drift) * conv
  const long = cut < f.browY - 0.06
  const eyeX = f.rx * 0.66
  // a long piece passes beside the eyes, not over them
  const besideEyes = (q: V3) => {
    if (!long || q[1] > f.browY - 0.03 || q[1] < f.chinY || q[2] < f.c[2] + f.rz * 0.3) return
    const dx = q[0] - f.c[0]
    if (Math.abs(dx) < eyeX) q[0] = f.c[0] + Math.sign(dx || sp) * eyeX
  }
  // (in a shell the roots sit further back, over the top: finer steps, and
  // the hair runs forward over the head before it falls)
  const len = shell ? 2.2 : 3.2
  const sh = shell?.(len, cut)
  // (fine cards: a see-through comma shows the forehead between its pieces)
  // (every fringe: a centimetre-and-a-half card cut at the brows ends in a
  // flat-topped block — bangs are PIECES, so narrower cards, finest for the
  // see-through / wispy ones)
  root.cardK =
    fringe === 'comma'
      ? 0.55
      : see
        ? 0.45
        : fringe === 'wispy'
          ? 0.55
          : fringe === 'blunt'
            ? 0.8
            : 0.7
  root.piece = fringe !== 'comma'
  const path = grow(
    {
      root: p,
      normal: n,
      length: len,
      segments: shell ? 28 : 20,
      // forward over the hairline, a little air at the root
      dir: add(tangential([drift * 1.5, 0.15, 1], n), n, 0.22),
      stiffness: 0.55,
      gravity: shell ? 0.4 : 0.55,
      margin: shell ? 0.004 : 0.01,
      // then lying ON the forehead (a few mm of fullness, never a slab)
      hug: sh ? undefined : 0.02 + hp.volume * 0.03,
      hugK: 0.4,
      cutY: cut,
      // fall toward the tip the piece shares (the comma's ends swing out,
      // then back in over the last few cm)
      steer: (q) => [
        ((tx + hook * smooth(cut + 0.05, cut + 0.25, q[1]) - q[0]) / Math.max(0.05, q[1] - cut)) *
          0.8,
        -1,
        sh ? 0.1 + 1.4 * smooth(f.c[1] - 0.15, f.c[1] + 0.25, q[1]) : 0.1
      ],
      constrain: sh
        ? (q, s) => {
            sh(q, s)
            besideEyes(q)
          }
        : besideEyes
    },
    hull
  )
  // (grow lands the tip on the cut line after its constraint: hold it too)
  const q: V3 = [0, 0, 0]
  for (let i = 0; i < path.length; i += 3) {
    q[0] = path[i]
    q[1] = path[i + 1]
    q[2] = path[i + 2]
    besideEyes(q)
    path[i] = q[0]
  }
  return path
}

/** The braid: combed along the scalp to the nape, then three interleaved bundles. */
function braidStrand(
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number,
  clump: number
): number[] {
  const p = root.p
  const n = root.n
  const tailLen = (2.2 + hp.length * 3.2) * (0.85 + R() * 0.3) * 1.1
  // the gather: on the back of the head, just off the scalp
  const G = scalpAt(f, hull, [0, -0.62, -0.88], 0.02).p
  const tail: V3 = [0, -0.7, -0.4]
  const a = R() * Math.PI * 2
  const rr = Math.sqrt(R()) * 0.07
  const out = norm([G[0] - f.c[0], G[1] - f.c[1], G[2] - f.c[2]])
  const bu = norm(cross(out, [0, 1, 0]))
  const bv = norm(cross(out, bu))
  const start: V3 = add(add(add(G, bu, Math.cos(a) * rr), bv, Math.sin(a) * rr), out, 0.05)
  // Phase 1: combed over the scalp into the gather
  const pts: number[] = []
  combTo(p, n, start, hull, pts)
  // Phase 2: three interleaved bundles down the back
  const k = Math.floor(clump * 3)
  const segs = 40
  let c: V3 = [...start]
  let dir = norm(tail)
  const w = 0.12
  const period = 0.55
  for (let i = 1; i <= segs; i++) {
    const s = i / segs
    dir = norm(add([dir[0] * 0.8, dir[1] * 0.8, dir[2] * 0.8], [0, -1, 0], 0.2 + s * 0.3))
    c = add(c, dir, tailLen / segs)
    collide(hull, c, 0, 0.12)
    const ph = (s * tailLen) / period + k / 3
    const taper = s > 0.85 ? 1 - ((s - 0.85) / 0.15) * 0.6 : 1
    const ox = Math.sin(ph * Math.PI * 2) * w * taper
    const oz = Math.sin(ph * Math.PI * 4) * w * 0.4 * taper
    const jit = (R() - 0.5) * 0.03
    pts.push(c[0] + ox + jit, c[1] + jit, c[2] + oz + jit)
  }
  return pts
}

// ── Gathered styles: tails, knots and loops ──────────────────────────────────
// A gathered style is PLANNED once per head (updoPlan, memoised on the frame +
// collision it grows against): its ties, knots and the centre lines of its
// bundles (tails, loops), grown against the body. A strand combs over the
// scalp (combTo) to its slot on a tie — on the side of the tie it comes from,
// so strands never cross inside the bundle — and then follows the bundle's
// centre line at that offset (cross-section angle a, radius rr, carried in a
// twist-free frame): one cohesive bundle, a little fuller below the tie,
// narrowing to its end, where the outer strands stop a little sooner (lengths
// vary) so the tip thins — never a fan, never a blunt cut. Knots and buns are
// COILS: each strand winds 1–2 turns round the knot's axis, rising over its
// dome (wrapped hair, the same way round for every strand). Loops (Tang
// buns, hanging loops) are bundles whose centre line leaves and returns.

/** A bundle's centre line, evenly resampled, with a twist-free frame (u, v ⊥ it). */
export interface Bundle {
  n: number
  len: number
  p: Float32Array
  u: Float32Array
  v: Float32Array
  /** Radius at the tie (dm) and its profile along the bundle (t = arc / len). */
  r0: number
  prof: (t: number) => number
  /** Cross-section stretch along u / v (a flat tail is wide in u). */
  eu: number
  ev: number
  /** Turn of the cross-section over the whole bundle (radians). */
  twist: number
}

/** A knot / bun: base centre (on the scalp), axis out of the head, size (dm). */
export interface Knot {
  c: V3
  axis: V3
  u: V3
  v: V3
  /** Base radius and height. */
  r: number
  h: number
  /** Mean turns per strand, shell thickness (0..1 of r), round (ball) or dome. */
  turns: number
  shell: number
  ball: boolean
}

export type OrnamentMaterial = 'elastic' | 'gold' | 'silver' | 'jade' | 'lacquer' | 'silk'

/**
 * A hair ornament for hairOrnaments.ts (rest rig space, dm): elastic ties,
 * ribbon bands, a small crown (发冠), hairpins (簪), a comb (梳).
 */
export interface OrnamentSpec {
  kind: 'tie' | 'band' | 'crown' | 'pin' | 'comb'
  material: OrnamentMaterial
  /** Pins: the finial's material. */
  accent?: OrnamentMaterial
  p: V3
  /** Main axis (tie / band: the bundle's direction; crown: up; pin: along it). */
  axis: V3
  /** A second axis ⊥ `axis` (tie / crown: across). */
  side: V3
  /** Radius along `side` and along axis × side (pins: the rod's radius). */
  r: number
  r2: number
  /** Length (pin), width (tie / band), height (crown / comb). */
  len: number
}

export interface UpdoPlan {
  tails: Bundle[]
  loops: Bundle[]
  knots: Knot[]
  ornaments: OrnamentSpec[]
}

/** A tail's radius along it: pinched by the tie, a little fuller below it, then narrowing. */
export function tailProfile(t: number) {
  return (0.72 + 0.5 * smooth(0, 0.11, t)) * (1 - 0.3 * smooth(0.65, 1, t))
}

/** A knot's radius (× its base radius) at height x (0 base … 1 top). */
export function knotShape(x: number, ball: boolean) {
  const t = Math.min(1, Math.max(0, x))
  return ball ? Math.pow(Math.sin(Math.PI * (0.22 + 0.78 * t)), 0.6) : Math.sqrt(1 - t * t)
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2])
const at3 = (a: ArrayLike<number>, i: number): V3 => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]

/** A point `lift` dm above the head (its hull) toward head-frame coords `l`. */
function scalpAt(f: HeadFrame, col: Collision, l: V3, lift: number) {
  const h = col.hull
  const q: V3 = [f.c[0] + l[0] * f.rx, f.c[1] + l[1] * f.ry, f.c[2] + l[2] * f.rz]
  const d = norm(sub(q, h.c))
  const r = hullRadius(h, d[0], d[1], d[2]) || len3(sub(q, h.c))
  return { p: add(h.c, d, r + lift), n: d }
}

function makeBundle(
  path: ArrayLike<number>,
  n: number,
  ref: V3,
  r0: number,
  prof: (t: number) => number,
  eu = 1,
  ev = 1,
  twist = 0
): Bundle {
  const p = resample(path, n)
  let len = 0
  for (let i = 1; i < n; i++)
    len += Math.hypot(
      p[i * 3] - p[i * 3 - 3],
      p[i * 3 + 1] - p[i * 3 - 2],
      p[i * 3 + 2] - p[i * 3 - 1]
    )
  const u = new Float32Array(n * 3)
  const v = new Float32Array(n * 3)
  let U: V3 = ref
  for (let i = 0; i < n; i++) {
    const T = norm(sub(at3(p, Math.min(n - 1, i + 1)), at3(p, Math.max(0, i - 1))))
    // parallel transport: the previous u, minus its part along the new tangent
    let w = tangential(U, T)
    if (len3(w) < 0.2) w = tangential(Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], T)
    U = norm(w)
    const V = cross(T, U)
    u.set(U, i * 3)
    v.set(V, i * 3)
  }
  return { n, len: len || 1e-6, p, u, v, r0, prof, eu, ev, twist }
}

/** The point at arc `s` of bundle B, at cross-section slot (a, rr). */
function bundleAt(B: Bundle, s: number, a: number, rr: number): V3 {
  const t = Math.min(1, Math.max(0, s / B.len))
  const x = t * (B.n - 1)
  const i = Math.min(B.n - 2, Math.floor(x))
  const w = x - i
  const ang = a + B.twist * t
  const rad = B.r0 * rr * B.prof(t)
  const cu = Math.cos(ang) * rad * B.eu
  const sv = Math.sin(ang) * rad * B.ev
  const o = i * 3
  const r: V3 = [0, 0, 0]
  for (let c = 0; c < 3; c++) {
    const P = B.p[o + c] + (B.p[o + 3 + c] - B.p[o + c]) * w
    const U = B.u[o + c] + (B.u[o + 3 + c] - B.u[o + c]) * w
    const V = B.v[o + c] + (B.v[o + 3 + c] - B.v[o + c]) * w
    r[c] = P + U * cu + V * sv
  }
  return r
}

/** A strand's slot in a bundle's cross-section: on the side of the tie it comes from. */
function tieSlot(B: Bundle, from: V3, R: () => number) {
  const d = sub(from, at3(B.p, 0))
  const a = Math.atan2(dot(d, at3(B.v, 0)) / B.ev, dot(d, at3(B.u, 0)) / B.eu) + (R() - 0.5) * 0.6
  const rr = Math.sqrt(0.06 + 0.94 * R())
  return { a, rr }
}

/**
 * The head hull's outward surface normal at the point of its surface in the
 * direction of `q` (finite differences of the radial map). Not the radial
 * direction: under the occiput, the nape faces back while "away from the
 * head centre" points down.
 */
function hullNormal(h: Hull, q: V3): V3 | null {
  const d = norm(sub(q, h.c))
  const r0 = hullRadius(h, d[0], d[1], d[2])
  if (r0 <= 0) return null
  const t1 = norm(Math.abs(d[1]) < 0.9 ? cross(d, [0, 1, 0]) : cross(d, [1, 0, 0]))
  const t2 = cross(d, t1)
  // (~7 mm across the head: smoother than the hull's bins)
  const e = 0.08
  const d1 = norm(add(d, t1, e))
  const d2 = norm(add(d, t2, e))
  const r1 = hullRadius(h, d1[0], d1[1], d1[2]) || r0
  const r2 = hullRadius(h, d2[0], d2[1], d2[2]) || r0
  const a = sub(add(h.c, d1, r1), add(h.c, d, r0))
  const b = sub(add(h.c, d2, r2), add(h.c, d, r0))
  const n = norm(cross(a, b))
  return dot(n, d) < 0 ? [-n[0], -n[1], -n[2]] : n
}

/**
 * Comb from `p` over the head to `T`, points into `out` (`first`: include the
 * start). Each step heads for T but SLIDES along the scalp (its part into the
 * surface dropped), then is pushed back out of the body. (Straight steps
 * pushed out radially stall below the head centre: the push points down
 * while the step climbs, and nape strands combed up to a crown knot
 * zigzagged in place — a band of short, tangled cards along the hairline.)
 */
function combTo(p: V3, n: V3, T: V3, col: Collision, out: number[], lift = 0.006, first = true) {
  // (a slot on a tilted tie disk / a knot's base ring can dip under the scalp)
  T = [T[0], T[1], T[2]]
  collide(col, T, 0, lift)
  const q: V3 = add(p, n, 0.003)
  const h = col.hull
  if (first) {
    // start ON the hull (the blurred hull sits up to a few mm above the skin
    // at the hairline): every later point is held above it, so a root left
    // under it rose steeply to the next point — a card whose first segment
    // stands off the scalp twists across it (the criss-cross band of short
    // card pieces along an up-do's nape)
    const rad = norm(sub(q, h.c))
    const r = hullRadius(h, rad[0], rad[1], rad[2])
    const depth = r + lift - len3(sub(q, h.c))
    if (r > 0 && depth > 0 && depth < 0.03) {
      q[0] += rad[0] * depth
      q[1] += rad[1] * depth
      q[2] += rad[2] * depth
    }
    out.push(q[0], q[1], q[2])
  }
  // Hair combed UP (to a knot, a high tie) leaves the hairline going
  // straight up the scalp for the first few cm — neighbours parallel — and
  // only then turns toward its own slot; heading straight for the slots from
  // the root, the nape's strands left it at different angles and crossed
  // (a basket weave along the hairline).
  const climb = first && T[1] - p[1] > 0.3 ? 0.4 : 0
  let walked = 0
  for (let i = 0; i < 120; i++) {
    const dx = T[0] - q[0]
    const dy = T[1] - q[1]
    const dz = T[2] - q[2]
    const dist = Math.hypot(dx, dy, dz)
    if (dist < 0.05) break
    let dir: V3 = [dx / dist, dy / dist, dz / dist]
    // on the scalp (and not yet over the target): slide along it
    let ns = hullNormal(h, q)
    if (ns) {
      const dn = dot(dir, ns)
      const r = hullRadius(h, ...norm(sub(q, h.c)))
      const onScalp = len3(sub(q, h.c)) < r + lift + 0.06
      if (dn < 0 && onScalp) {
        const t = add(dir, ns, -dn)
        const tl = len3(t)
        if (tl > 0.15) dir = [t[0] / tl, t[1] / tl, t[2] / tl]
      }
      if (walked < climb && onScalp) {
        const up = tangential([0, 1, 0], ns)
        const ul = len3(up)
        const w = smooth(0.12, climb, walked)
        if (ul > 0.35)
          dir = norm(
            add([(up[0] / ul) * (1 - w), (up[1] / ul) * (1 - w), (up[2] / ul) * (1 - w)], dir, w)
          )
      }
    }
    const k = Math.min(walked < climb ? 0.04 : 0.08, dist)
    walked += k
    q[0] += dir[0] * k
    q[1] += dir[1] * k
    q[2] += dir[2] * k
    // back out of the head along its surface normal (see above), then
    // everything else (body proxies, and the hull as a guarantee)
    const rad = norm(sub(q, h.c))
    const r = hullRadius(h, rad[0], rad[1], rad[2])
    const depth = r + lift - len3(sub(q, h.c))
    if (r > 0 && depth > 0 && (ns = hullNormal(h, q))) {
      const m = depth * Math.max(0.25, dot(rad, ns))
      q[0] += ns[0] * m
      q[1] += ns[1] * m
      q[2] += ns[2] * m
    }
    collide(col, q, 0, lift)
    out.push(q[0], q[1], q[2])
  }
  out.push(T[0], T[1], T[2])
}

/** Follow bundle B from arc s0 to s1 at slot (a, rr); points into `out`. */
function followBundle(
  B: Bundle,
  s0: number,
  s1: number,
  a: number,
  rr: number,
  col: Collision,
  out: number[]
) {
  const step = B.len / (B.n - 1)
  const m = Math.max(1, Math.ceil((s1 - s0) / step))
  for (let i = 1; i <= m; i++) {
    const q = bundleAt(B, s0 + ((s1 - s0) * i) / m, a, rr)
    collide(col, q, 0, 0.008)
    out.push(q[0], q[1], q[2])
  }
}

/** A strand into a tail: comb to its slot on the tie, then down the bundle. */
function tailStrand(
  B: Bundle,
  root: RootSample,
  col: Collision,
  R: () => number,
  lift = 0.006,
  /** Comb by way of this point (over the top of the ear). */
  via?: V3
) {
  const out: number[] = []
  const { a, rr } = tieSlot(B, via ?? root.p, R)
  if (via) {
    combTo(root.p, root.n, via, col, out, lift)
    combTo(via, [0, 0, 0], bundleAt(B, 0, a, rr), col, out, lift, false)
  } else combTo(root.p, root.n, bundleAt(B, 0, a, rr), col, out, lift)
  // the outer layer ends a little sooner: the tail thins to a soft point
  followBundle(B, 0, B.len * (1 - 0.1 * rr * rr - 0.05 * R()), a, rr, col, out)
  return out
}

/** A strand round a loop: comb to its slot, follow the loop back to the head. */
function loopStrand(B: Bundle, root: RootSample, col: Collision, R: () => number) {
  const out: number[] = []
  const { a, rr } = tieSlot(B, root.p, R)
  combTo(root.p, root.n, bundleAt(B, 0, a, rr), col, out)
  followBundle(B, 0, B.len * (0.985 + 0.015 * R()), a, rr, col, out)
  return out
}

/** Where a strand arriving from `from` enters knot K's base ring. */
function knotEntry(K: Knot, from: V3, R: () => number) {
  const d = sub(from, K.c)
  const a0 = Math.atan2(dot(d, K.v), dot(d, K.u)) + (R() - 0.5) * 0.5
  const rr = 1 - K.shell * R()
  const rad = K.r * rr * knotShape(0, K.ball)
  const E = add(add(K.c, K.u, Math.cos(a0) * rad), K.v, Math.sin(a0) * rad)
  return { a0, rr, E }
}

/** A strand into a knot: comb to the base ring, then coil up round the axis. */
function knotStrand(
  K: Knot,
  root: RootSample,
  col: Collision,
  R: () => number,
  lift = 0.006,
  /** Comb by way of this point (round the head above the ear, not across the temple). */
  via?: V3
) {
  const out: number[] = []
  const { a0, rr, E } = knotEntry(K, via ?? root.p, R)
  if (via) {
    combTo(root.p, root.n, via, col, out, lift)
    combTo(via, [0, 0, 0], E, col, out, lift, false)
  } else combTo(root.p, root.n, E, col, out, lift)
  const turns = K.turns * (0.75 + 0.5 * R())
  // most strands reach well up the dome: its surface is wrapped, not bare
  const top = K.h * (0.3 + 0.7 * Math.sqrt(R()))
  const N = Math.max(10, Math.round(turns * 16))
  for (let i = 1; i <= N; i++) {
    const t = i / N
    const th = a0 + turns * Math.PI * 2 * t
    const z = top * t
    const rad = K.r * rr * Math.max(0.12, knotShape(z / K.h, K.ball))
    const c = Math.cos(th) * rad
    const s = Math.sin(th) * rad
    out.push(
      K.c[0] + K.axis[0] * z + K.u[0] * c + K.v[0] * s,
      K.c[1] + K.axis[1] * z + K.u[1] * c + K.v[1] * s,
      K.c[2] + K.axis[2] * z + K.u[2] * c + K.v[2] * s
    )
  }
  return out
}

/**
 * A loose lock by the face: from the temple it hangs straight down BESIDE
 * the face, in front of the ear, past the jaw — held out at the side of the
 * head (never over the eye, nose or cheek), then in front of the shoulder.
 */
function looseLock(
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  col: Collision,
  R: () => number,
  sx: number,
  reach: number
): number[] {
  const n = root.n
  // (just outside the ear lobe's reach: the lock falls past it, not over it)
  const xMin = f.rx * 1.04
  const zMax = f.c[2] + f.rz * 0.36
  return grow(
    {
      root: root.p,
      normal: n,
      length: 5,
      segments: 24,
      dir: add(tangentFlow([sx * 0.2, -1, -0.1], n), n, 0.1),
      stiffness: 0.75,
      gravity: 0.45,
      margin: 0.02,
      cutY: f.shoulderY - 0.3 - reach * (0.9 + hp.length * 0.8) + (R() - 0.5) * 0.2,
      steer: (q) => (q[1] < f.chinY ? [0, -1, 0.3] : [sx * 0.08, -1, 0]),
      constrain: (q) => {
        // beside the face, from the temple down past the jaw (eased in below
        // the root and out below the chin: no kinks where the hold starts / ends)
        const k =
          smooth(root.p[1] - 0.02, root.p[1] - 0.3, q[1]) *
          smooth(f.chinY - 1.2, f.chinY - 0.3, q[1])
        if (k <= 0) return
        const ox = (q[0] - f.c[0]) * sx
        if (ox < xMin) q[0] += sx * (xMin - ox) * k
        if (q[2] > zMax) q[2] -= (q[2] - zMax) * k
      }
    },
    col
  )
}

/** A temple root in front of the ear (on side `bx`, or either): a loose lock's root. */
function templeRoot(g: RootGeo, bx = 0) {
  const sd = bx ? g.side * bx : Math.abs(g.side)
  return g.front > 0.2 && g.front < 0.6 && sd > 0.75 && g.elev > -1.1 && g.elev < 0.3
}

/** A tail's centre line, grown from its tie against the body. */
function tailBundle(
  f: HeadFrame,
  col: Collision,
  tie: V3,
  dir: V3,
  length: number,
  r0: number,
  o: {
    gravity: number
    steer?: (q: V3, s: number) => V3 | null
    constrain?: (q: V3, s: number) => void
    /** Lie on the back / chest below the shoulders (pulled onto the torso). */
    lie?: boolean
    /** Centre line clearance off the body (default: the bundle's radius + a bit). */
    pad?: number
    ref?: V3
    eu?: number
    ev?: number
    twist?: number
    /** Radius profile along the tail (default tailProfile). */
    prof?: (t: number) => number
  }
): Bundle {
  const pad = o.pad ?? r0 * 1.3 + 0.03
  const path = grow(
    {
      root: tie,
      normal: dir,
      length,
      segments: 40,
      dir,
      stiffness: 0.86,
      gravity: o.gravity,
      margin: pad,
      steer: o.steer,
      constrain: o.constrain,
      ...(o.lie ? { torsoHug: pad + 0.02, torsoHugK: 0.3, torsoHugBelow: f.shoulderY } : {})
    },
    col
  )
  // (grow starts a hair off the root: the bundle starts AT the tie)
  path[0] = tie[0]
  path[1] = tie[1]
  path[2] = tie[2]
  return makeBundle(
    path,
    44,
    o.ref ?? [1, 0, 0],
    r0,
    o.prof ?? tailProfile,
    o.eu ?? 1,
    o.ev ?? 1,
    o.twist ?? 0.35
  )
}

/** A loop's centre line: Catmull–Rom through `ctrl`, held `pad` off the body (ends excepted). */
function curveBundle(
  ctrl: V3[],
  col: Collision,
  pad: number,
  n: number,
  ref: V3,
  r0: number,
  prof: (t: number) => number,
  ev = 1,
  eu = 1
): Bundle {
  const path: number[] = []
  const m = ctrl.length
  const seg = 10
  for (let i = 0; i < m - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)]
    const p1 = ctrl[i]
    const p2 = ctrl[i + 1]
    const p3 = ctrl[Math.min(m - 1, i + 2)]
    for (let k = i === 0 ? 0 : 1; k <= seg; k++) {
      const t = k / seg
      const t2 = t * t
      const t3 = t2 * t
      const q: V3 = [0, 0, 0]
      for (let c = 0; c < 3; c++)
        q[c] =
          0.5 *
          (2 * p1[c] +
            (p2[c] - p0[c]) * t +
            (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 +
            (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)
      const end = (i === 0 && k === 0) || (i === m - 2 && k === seg)
      if (!end) collide(col, q, 0, pad)
      path.push(q[0], q[1], q[2])
    }
  }
  return makeBundle(path, n, ref, r0, prof, eu, ev, 0)
}

function knotAt(
  f: HeadFrame,
  col: Collision,
  l: V3,
  lift: number,
  r: number,
  h: number,
  o: { turns: number; shell: number; tilt?: V3; ball?: boolean }
): Knot {
  const s = scalpAt(f, col, l, lift)
  const axis = o.tilt ? norm(add(s.n, o.tilt)) : s.n
  let u = tangential([1, 0, 0], axis)
  if (len3(u) < 0.3) u = tangential([0, 0, -1], axis)
  u = norm(u)
  return {
    c: s.p,
    axis,
    u,
    v: cross(axis, u),
    r,
    h,
    turns: o.turns,
    shell: o.shell,
    ball: !!o.ball
  }
}

// ── Ornament specs ──
function tieAt(
  B: Bundle,
  i: number,
  kind: 'tie' | 'band',
  material: OrnamentMaterial,
  len: number
): OrnamentSpec {
  const u = at3(B.u, i)
  const v = at3(B.v, i)
  // (snug round the bundle: its strands at most r0 · prof out)
  const k = B.prof(i / (B.n - 1))
  return {
    kind,
    material,
    p: at3(B.p, i),
    axis: cross(u, v),
    side: u,
    r: B.r0 * B.eu * k + 0.03,
    r2: B.r0 * B.ev * k + 0.03,
    len
  }
}
function knotBand(K: Knot, material: OrnamentMaterial): OrnamentSpec {
  const r = K.r * knotShape(0.12, K.ball) + 0.025
  return {
    kind: 'band',
    material,
    p: add(K.c, K.axis, K.h * 0.12),
    axis: K.axis,
    side: K.u,
    r,
    r2: r,
    len: 0.075
  }
}
function crownOn(K: Knot, material: OrnamentMaterial, k = 1): OrnamentSpec {
  return {
    kind: 'crown',
    material,
    p: add(K.c, K.axis, K.h * 0.04),
    axis: K.axis,
    side: K.u,
    r: K.r * 1.1 * k,
    r2: K.r * 1.38 * k,
    len: (K.h * 1.0 + 0.05) * k
  }
}
/**
 * A pin through knot K at height `at` (0..1) along `dir` (its finial that
 * way), slid `shift` × its length toward the finial (its point stays in the bun).
 */
function pinThrough(
  K: Knot,
  dir: V3,
  at: number,
  stick: number,
  material: OrnamentMaterial,
  accent: OrnamentMaterial,
  shift = 0
): OrnamentSpec {
  const d = norm(dir)
  return {
    kind: 'pin',
    material,
    accent,
    p: add(add(K.c, K.axis, K.h * at), d, (2 * K.r + stick) * shift),
    axis: d,
    side: K.axis,
    r: 0.024,
    r2: 0.024,
    len: 2 * K.r + stick
  }
}

/** The plan of a gathered style (null: not one). */
function makePlan(style: string, f: HeadFrame, hp: HairParams, col: Collision): UpdoPlan | null {
  const vol = 0.85 + hp.volume * 0.3
  const L = hp.length
  const plan: UpdoPlan = { tails: [], loops: [], knots: [], ornaments: [] }
  const O = plan.ornaments
  switch (style) {
    case 'ponytail': {
      // high on the crown: leaves the tie up and back, then falls
      const r0 = 0.19 * vol
      const tie = scalpAt(f, col, [0, 0.62, -0.88], r0 * 0.55)
      const B = tailBundle(f, col, tie.p, norm([0, 0.5, -0.86]), 2.5 + L * 3.2, r0, {
        gravity: 0.42,
        eu: 1.3,
        ev: 0.85
      })
      plan.tails.push(B)
      O.push(tieAt(B, 0, 'tie', 'elastic', 0.05))
      return plan
    }
    case 'low-ponytail': {
      // gathered at the nape just above the hairline, a full tail hanging
      // down the middle of the back
      const r0 = 0.23 * vol
      const tie = scalpAt(f, col, [0, -1.7, -0.95], r0 * 0.5)
      const B = tailBundle(f, col, tie.p, norm([0, -0.6, -0.8]), 2.4 + L * 3.2, r0, {
        gravity: 0.36,
        lie: true,
        eu: 1.3,
        ev: 0.85,
        // full to its last third, then a soft end (never a stick)
        prof: (t) => (0.66 + 0.5 * smooth(0, 0.11, t)) * (1 - 0.25 * smooth(0.7, 1, t))
      })
      plan.tails.push(B)
      O.push(tieAt(B, 0, 'tie', 'elastic', 0.05))
      return plan
    }
    case 'twin-tails': {
      // high at the sides, behind the ears; they fall just in front of the shoulders
      const r0 = 0.15 * vol
      const zMin = (f.shoulderZ ?? f.c[2] - 0.2) + 0.6
      const xMax = (f.shoulderX ?? f.rx * 2.2) * 0.62
      for (const sx of [1, -1]) {
        const tie = scalpAt(f, col, [sx * 0.94, 0.32, -0.05], r0 * 0.55)
        const B = tailBundle(f, col, tie.p, norm([sx * 0.42, -0.25, -0.05]), 2.4 + L * 3.2, r0, {
          gravity: 0.6,
          ref: [0, 0, 1],
          ev: 1.1,
          steer: (q) => (q[1] < f.eyeY ? [0, -1, 0.3] : null),
          // over the front of the shoulder, inside its tip — never sliding
          // out along its slope
          constrain: (q) => {
            const below = smooth(f.shoulderY + 1.0, f.shoulderY + 0.15, q[1])
            if (below <= 0) return
            if (q[2] < zMin) q[2] += (zMin - q[2]) * 0.5 * below
            const ax = Math.abs(q[0] - f.c[0])
            if (ax > xMax) q[0] -= Math.sign(q[0] - f.c[0]) * (ax - xMax) * 0.5 * below
          }
        })
        plan.tails.push(B)
        O.push(tieAt(B, 0, 'tie', 'elastic', 0.05))
      }
      return plan
    }
    case 'topknot': {
      // 束发冠: everything up into a compact knot on the crown, a small crown
      // over it and a hairpin through both
      const K = knotAt(f, col, [0, 1, -0.15], 0.012, 0.2 * vol, 0.32 * vol, {
        turns: 1.5,
        shell: 0.3,
        tilt: [0, 0, 0.1]
      })
      plan.knots.push(K)
      O.push(crownOn(K, 'gold'), pinThrough(K, K.u, 0.55, 0.5, 'gold', 'jade'))
      return plan
    }
    case 'twin-buns': {
      // 双丫髻: two round buns high on either side of the crown, a centre parting
      for (const sx of [1, -1]) {
        const K = knotAt(f, col, [sx * 0.44, 1, -0.05], 0.01, 0.29 * vol, 0.5 * vol, {
          turns: 1.6,
          shell: 0.3,
          ball: true,
          tilt: [sx * 0.15, 0.15, 0]
        })
        plan.knots.push(K)
        O.push(knotBand(K, 'silk'))
      }
      return plan
    }
    case 'tang-high-bun': {
      // 高髻 / 飞天髻: a coiled base on the crown with two tall loops rising
      // from it, leaning apart; the sides and nape combed up smooth
      const base = knotAt(f, col, [0, 1, -0.3], 0.01, 0.3 * vol, 0.3 * vol, {
        turns: 1.3,
        shell: 0.35,
        tilt: [0, 0.2, -0.05]
      })
      plan.knots.push(base)
      const front = norm(cross(base.u, base.axis))
      const H = (0.95 + 0.3 * L) * vol
      const r0 = 0.15 * vol
      for (const sx of [1, -1]) {
        const up = norm(add(base.axis, base.u, sx * 0.3))
        const w = norm(tangential([base.u[0] * sx, base.u[1] * sx, base.u[2] * sx], up))
        const S = add(add(base.c, base.axis, base.h * 0.45), base.u, sx * base.r * 0.35)
        const ctrl: V3[] = []
        for (let k = 0; k <= 12; k++) {
          const ph = k / 12
          const across = 0.3 * vol * Math.sin(2 * Math.PI * ph) + 0.08 * (1 - 2 * ph)
          ctrl.push(add(add(S, w, across), up, H * Math.pow(Math.sin(Math.PI * ph), 0.75)))
        }
        // full, smooth loops: a rope of hair, fuller at the top, tucking in at its end
        plan.loops.push(
          curveBundle(
            ctrl,
            col,
            r0 + 0.02,
            48,
            front,
            r0,
            (t) => (1 + 0.12 * Math.sin(Math.PI * t)) * (1 - 0.3 * smooth(0.85, 1, t)),
            0.8
          )
        )
        // gold pins from the front corners, their points kept inside the bun
        const dir = add(
          add([base.u[0] * sx, base.u[1] * sx, base.u[2] * sx], front, 0.8),
          base.axis,
          0.35
        )
        O.push(pinThrough(base, dir, 0.55, 0.3, 'gold', 'jade', 0.3))
      }
      O.push({
        kind: 'comb',
        material: 'gold',
        p: add(add(base.c, base.axis, base.h * 0.3), front, base.r * 0.92),
        axis: base.axis,
        side: base.u,
        r: base.r * 0.8,
        r2: base.r * 0.8,
        len: 0.2
      })
      return plan
    }
    case 'side-bun': {
      // 堕马髻: a low, loose bun slipping to one side of the nape
      const sx = hp.part >= 0 ? 1 : -1
      const K = knotAt(f, col, [sx * 0.42, -1.1, -0.9], 0.01, 0.34 * vol, 0.5 * vol, {
        turns: 1.4,
        shell: 0.35,
        ball: true,
        tilt: [sx * 0.35, -0.2, 0]
      })
      plan.knots.push(K)
      O.push(pinThrough(K, add(K.u, K.axis, 0.45), 0.55, 0.4, 'jade', 'gold', 0.18))
      return plan
    }
    case 'half-up': {
      // 半披发: the top section into a small knot at the crown (part of it
      // falling on as a half-ponytail); the rest long and straight down the back
      const K = knotAt(f, col, [0, 0.66, -0.8], 0.01, 0.15 * vol, 0.2 * vol, {
        turns: 1.6,
        shell: 0.3,
        tilt: [0, 0.3, -0.1]
      })
      plan.knots.push(K)
      const r0 = 0.1 * vol
      const tie = scalpAt(f, col, [0, 0.25, -1], r0 * 0.6 + 0.035)
      plan.tails.push(
        tailBundle(f, col, tie.p, norm([0, -0.75, -0.65]), 3.6 + L * 3.0, r0, {
          gravity: 0.34,
          lie: true,
          pad: r0 + 0.08
        })
      )
      O.push(crownOn(K, 'silver', 0.9), pinThrough(K, K.u, 0.5, 0.45, 'silver', 'jade'))
      return plan
    }
    case 'hanging-loops': {
      // 垂鬟分肖髻: a centre parting; each side looped down beside the ear and
      // tied back up behind it; a small knot at the back and a long, flat
      // tail falling from it
      const K = knotAt(f, col, [0, -0.15, -1], 0.01, 0.17 * vol, 0.2 * vol, {
        turns: 1.5,
        shell: 0.3,
        tilt: [0, 0.1, -0.15]
      })
      plan.knots.push(K)
      const rt = 0.15 * vol
      const tie = scalpAt(f, col, [0, -0.85, -0.98], rt * 0.5)
      const T = tailBundle(f, col, tie.p, norm([0, -0.85, -0.5]), 3.4 + L * 3.0, rt, {
        gravity: 0.34,
        lie: true,
        eu: 1.5,
        ev: 0.65,
        pad: rt * 0.75 + 0.04,
        twist: 0
      })
      plan.tails.push(T)
      const rl = 0.12 * vol
      for (const sx of [1, -1]) {
        const A = scalpAt(f, col, [sx * 0.98, -0.6, 0.3], rl * 0.6).p
        const C = scalpAt(f, col, [sx * 0.85, -1.0, -0.62], rl * 0.6).p
        // the bottom of each loop near the jaw, close beside the cheek
        const bot: V3 = [sx * (f.rx + 0.02 + 0.03 * L), f.mouthY - 0.08 - 0.12 * L, f.c[2] + 0.06]
        const ctrl = [A, add(A, [sx * 0.05, -0.45, 0.04]), bot, add(C, [sx * 0.07, -0.5, -0.02]), C]
        // a flattened ribbon of hair, its broad side to the cheek
        const B = curveBundle(ctrl, col, rl * 0.6 + 0.03, 40, [sx, 0, 0], rl, () => 1, 1.3, 0.6)
        plan.loops.push(B)
        O.push(tieAt(B, B.n - 1, 'band', 'silk', 0.07))
      }
      O.push(tieAt(T, 0, 'band', 'silk', 0.07), pinThrough(K, K.u, 0.45, 0.45, 'gold', 'jade'))
      return plan
    }
  }
  return null
}

let planMemo: {
  style: string
  f: HeadFrame
  col: Collision
  hp: string
  plan: UpdoPlan | null
} | null = null

/**
 * The plan of a gathered style for this head (null: not a gathered style).
 * Pure; memoised on (style, frame, collision, length/volume/part) — every
 * strand of one grow shares it.
 */
export function updoPlan(
  style: string,
  f: HeadFrame,
  hp: HairParams,
  col: Collision
): UpdoPlan | null {
  const hk = hp.length + ',' + hp.volume + ',' + hp.part
  const m = planMemo
  if (m && m.style === style && m.f === f && m.col === col && m.hp === hk) return m.plan
  const plan = makePlan(style, f, hp, col)
  planMemo = { style, f, col, hp: hk, plan }
  return plan
}

/** The ornaments (ties, ribbons, crown, pins) a style wears on this head. */
export function styleOrnaments(
  style: string,
  f: HeadFrame,
  hp: HairParams,
  col: Collision
): OrnamentSpec[] {
  return updoPlan(style, f, hp, col)?.ornaments ?? []
}

interface RootGeo {
  front: number
  side: number
  elev: number
  margin: number
  lift: number
  away: number
}

/** One strand of a gathered style. */
function updoStrand(
  style: string,
  plan: UpdoPlan,
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  col: Collision,
  R: () => number,
  g: RootGeo
): number[] | null {
  const sx = root.p[0] - f.c[0] >= 0 ? 1 : -1
  const side = sx > 0 ? 0 : 1
  switch (style) {
    case 'ponytail':
      return tailStrand(plan.tails[0], root, col, R)
    case 'low-ponytail': {
      // soft, not skull-tight: the top and back lie a few mm full; the sides
      // are combed back loosely OVER the tops of the ears
      const loft = (0.012 + hp.volume * 0.05) * smooth(-1.2, 0.4, g.elev)
      const via =
        Math.abs(g.side) > 0.45 && g.front > -0.55 && g.elev < 0.6
          ? scalpAt(f, col, [sx * 0.98, -0.9, -0.35], 0.012 + hp.volume * 0.02).p
          : undefined
      return tailStrand(plan.tails[0], root, col, R, 0.006 + loft, via)
    }
    case 'twin-tails':
      return tailStrand(plan.tails[side], root, col, R)
    case 'topknot':
      return knotStrand(plan.knots[0], root, col, R)
    case 'twin-buns':
      return knotStrand(plan.knots[side], root, col, R)
    case 'tang-high-bun':
      // a third coils the base; the rest go round the loops
      return R() < 0.34
        ? knotStrand(plan.knots[0], root, col, R)
        : loopStrand(plan.loops[side], root, col, R)
    case 'side-bun': {
      const bx = hp.part >= 0 ? 1 : -1
      // a lock or two left loose by the face, on the bun's side
      if (templeRoot(g, bx) && R() < 0.3) return looseLock(root, f, hp, col, R, sx, 0.45)
      // a soft sweep: the front lies a little fuller, and goes back round
      // above the ear (the straight way to a low bun crosses the temple)
      const via =
        g.front > -0.1
          ? scalpAt(f, col, [sx * 0.72, -0.25, -0.55], 0.006 + hp.volume * 0.02).p
          : undefined
      return knotStrand(
        plan.knots[0],
        root,
        col,
        R,
        0.006 + hp.volume * 0.02 * Math.max(0, g.front),
        via
      )
    }
    case 'half-up': {
      // two thin locks framing the face, in front of the ears
      if (templeRoot(g) && R() < 0.25) return looseLock(root, f, hp, col, R, sx, 1)
      const top = g.front > 0.35 || g.elev > 0.12 + 0.22 * Math.max(0, -g.front)
      if (!top)
        return fallingStrand(
          'long',
          root,
          f,
          hp,
          col,
          R,
          g.margin,
          g.lift,
          g.away,
          g.front,
          g.side,
          g.elev,
          true
        )
      return R() < 0.5
        ? knotStrand(plan.knots[0], root, col, R)
        : tailStrand(plan.tails[0], root, col, R)
    }
    case 'hanging-loops': {
      if (g.front > -0.2) {
        // the front half (centre parting) goes round its side's loop, then on
        // behind the ear, under the ribbon, to the knot
        const out = loopStrand(plan.loops[side], root, col, R)
        const end = at3(out, out.length / 3 - 1)
        combTo(end, [0, 0, 0], knotEntry(plan.knots[0], end, R).E, col, out, 0.006, false)
        return out
      }
      return R() < 0.38
        ? knotStrand(plan.knots[0], root, col, R)
        : tailStrand(plan.tails[0], root, col, R)
    }
  }
  return null
}

function bunStrand(
  style: string,
  root: RootSample,
  f: HeadFrame,
  hp: HairParams,
  hull: Collision,
  R: () => number
): number[] {
  const p = root.p
  const n = root.n
  const local: V3 = style === 'bun' ? [0, 0.98, -0.28] : [0, 0.25, -1.0]
  const G: V3 = add(f.c, [f.rx * local[0], f.ry * local[1], f.rz * local[2]])
  // comb to G's point ON the scalp (G itself may lie inside the skull, where
  // the comb could never arrive); the wrap starts where it arrived
  const pts: number[] = []
  combTo(p, n, scalpAt(f, hull, local, 0.01).p, hull, pts)
  pts.length -= 3
  const q = at3(pts, pts.length / 3 - 1)
  // Wrap: an arc on the bun sphere
  const out = norm([G[0] - f.c[0], G[1] - f.c[1], G[2] - f.c[2]])
  const rb = (style === 'bun' ? 0.36 : 0.27) * (0.8 + hp.volume * 0.5)
  const B = add(G, out, rb * 0.75)
  let a: V3 = norm([R() - 0.5, R() - 0.5, R() - 0.5])
  a = norm(add(a, out, -dot(a, out)))
  const start = norm([q[0] - B[0], q[1] - B[1], q[2] - B[2]])
  const axis = norm(cross(start, a))
  const sweep = Math.PI * (1.2 + R() * 1.2)
  const r0 = rb * (0.85 + R() * 0.2)
  for (let i = 1; i <= 18; i++) {
    const th = (i / 18) * sweep
    // rotate `start` about `axis` by th (Rodrigues)
    const c = Math.cos(th)
    const s = Math.sin(th)
    const k = axis
    const v = start
    const kv = cross(k, v)
    const kd = dot(k, v)
    const r: V3 = [
      v[0] * c + kv[0] * s + k[0] * kd * (1 - c),
      v[1] * c + kv[1] * s + k[1] * kd * (1 - c),
      v[2] * c + kv[2] * s + k[2] * kd * (1 - c)
    ]
    const rad = r0 * (1 - (i / 18) * 0.25)
    pts.push(B[0] + r[0] * rad, B[1] + r[1] * rad, B[2] + r[2] * rad)
  }
  return pts
}

// ── Brows ────────────────────────────────────────────────────────────────────
// Brow coordinates (u along: 0 = the head, above the inner canthus … 1 = the
// mask's tail end; v across in dm, 0 on the anatomical centre line rising from
// the head to an arch peak above the outer limbus) are computed ANALYTICALLY
// from each vertex's reference position (`browCoords`, the same formula as
// scripts/human3d/masks.py). The baked browU/browV masks are premultiplied by
// the band, so subdividing them mixed real values with the zeros outside it:
// along the band's edge u/v were garbage, which planted stray hairs off the
// tail and painted triangular smudges above thin brows.
// Styles reshape that: rise of the arch, thickness profile, reach. Target look
// (beauty-guide anatomy + well-groomed East Asian brows): a soft, faded head
// above the inner canthus, an even body, a gentle arch peaking ~2/3 along, the
// tail tapering to the alar-base → outer-canthus line, ending about level with
// the head; men's sit lower, straighter and fuller. Hairs lie FLAT along the
// brow in the herringbone — head up, body outward (lower rows up, upper rows
// down, converging on the centre line), tail outward-down — following the
// curve, so the outline stays clean instead of a fringe of upright hairs.
const BROW_SHAPE: Record<
  string,
  {
    /** Body half-height × (BROW_HALF). */
    thick: number
    /** Centre-line rise head → arch peak (dm) at the default arch slider. */
    rise: number
    len: number
    /** Tail half-height as a fraction of the body's. */
    taper: number
    mess: number
    /** u where the roots end (the hair length carries the tail a little further). */
    reach: number
    /** Head half-height vs the body's. */
    head: number
  }
> = {
  natural: { thick: 1, rise: 0.03, len: 1, taper: 0.3, mess: 0.16, reach: 0.88, head: 0.95 },
  straight: { thick: 1, rise: 0.01, len: 1, taper: 0.42, mess: 0.12, reach: 0.9, head: 1 },
  arched: { thick: 0.85, rise: 0.058, len: 0.95, taper: 0.26, mess: 0.1, reach: 0.9, head: 0.85 },
  thick: { thick: 1.35, rise: 0.024, len: 1.05, taper: 0.5, mess: 0.2, reach: 0.93, head: 1 },
  thin: { thick: 0.55, rise: 0.04, len: 0.85, taper: 0.4, mess: 0.06, reach: 0.86, head: 0.8 },
  bushy: { thick: 1.45, rise: 0.024, len: 1.25, taper: 0.55, mess: 0.55, reach: 0.96, head: 1.05 }
}

/** The mask centre line's rise (0 head … 1 arch peak at u 0.6 … 1/6 tail). */
export function browRise(u: number) {
  const t = Math.min(1, Math.max(0, u))
  return t <= 0.6
    ? Math.sin((t / 0.6) * (Math.PI / 2))
    : 1 - Math.pow((t - 0.6) / 0.4, 1.5) * (0.05 / 0.06)
}

/** The mask centre line: head at |x| 0.15 … tail at 0.59 (dm); y 7.455 + 6 mm × rise. */
const BROW_X0 = 0.15
const BROW_DX = 0.44
/** Body half-height (dm) at thickness 0.5 before the style's factor. */
const BROW_HALF = 0.033

/**
 * Brow coordinates of a reference-space point (hm08 frame, dm): u along, v
 * across (dm) and w, the rooting envelope (0 outside: behind the face front,
 * far off the band or past either end).
 */
export function browCoords(x: number, y: number, z: number) {
  const t = (Math.abs(x) - BROW_X0) / BROW_DX
  const v = y - (7.455 + 0.06 * browRise(t))
  const w =
    smooth(0.85, 1.15, z) *
    (1 - smooth(0.09, 0.12, Math.abs(v))) *
    smooth(-0.12, -0.02, t) *
    (1 - smooth(1.0, 1.08, t))
  return { u: Math.min(1, Math.max(0, t)), v, w }
}

/** browCoords over a packed xyz array (one entry per vertex). */
export function browField(ref: ArrayLike<number>, count: number) {
  const u = new Float32Array(count)
  const v = new Float32Array(count)
  const w = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const c = browCoords(ref[i * 3], ref[i * 3 + 1], ref[i * 3 + 2])
    u[i] = c.u
    v[i] = c.v
    w[i] = c.w
  }
  return { u, v, w }
}

/** The style's total centre-line rise (dm) for an arch slider value and maleness. */
function browRiseOf(style: string, arch: number, male: number) {
  const s = BROW_SHAPE[style] || BROW_SHAPE.natural
  return Math.max(-0.005, (s.rise + (arch - 0.4) * 0.05) * (1 - male * 0.35))
}

/**
 * A brow's shape at u: centre-line offset `c` from the mask's line and
 * half-height `half` (dm), or null past the brow's end. `male` (0..1, the
 * body's gender) sits the brow lower, flatter and fuller.
 */
export function browShape(style: string, thickness: number, arch: number, u: number, male = 0) {
  const s = BROW_SHAPE[style]
  if (!s || u > s.reach) return null
  const rise = browRise(u)
  const c = (browRiseOf(style, arch, male) - 0.06) * rise - male * 0.012
  const along = Math.max(0, u) / s.reach
  let half = BROW_HALF * s.thick * (0.55 + thickness * 0.9) * (1 + male * 0.15)
  // head: its own height, rounded off at the very start
  half *= s.head + (1 - s.head) * smooth(0, 0.3, along)
  half *= 0.6 + 0.4 * smooth(0, 0.09, along)
  // tail: taper from the arch to `taper`, then to a point
  half *= 1 - smooth(0.42, 1, along) * (1 - s.taper)
  half *= 1 - smooth(0.88, 1, along) * 0.5
  return { c, half }
}

/** Centre-line height above the mask's head (dm) at u. */
function browCentre(style: string, arch: number, u: number, male: number) {
  return browRiseOf(style, arch, male) * browRise(u)
}

/** Accept a brow root? (u along 0..1, v across in dm). */
export function browAccept(
  style: string,
  thickness: number,
  arch: number,
  u: number,
  v: number,
  R: () => number,
  male = 0
) {
  const s = BROW_SHAPE[style]
  const sh = browShape(style, thickness, arch, u, male)
  if (!s || !sh) return false
  const dv = Math.abs(v - sh.c) / sh.half
  if (dv > 1) return false
  const along = Math.max(0, u) / s.reach
  // the head fades in (soft, sparse start — never a hard block), the tail thins
  const dens = (0.72 + 0.28 * smooth(0, 0.26, along)) * (1 - 0.3 * smooth(0.7, 1, along))
  // feathered edges, sparser toward the outline — the upper edge crisper
  // (the brow's defined top line), the lower one softer
  // (the head's lower edge crisp too: upright hairs rooted there poke out below)
  const lo = 3 + 2 * (1 - smooth(0, 0.2, along))
  return R() < (1 - Math.pow(dv, v > sh.c ? 6 : lo) * 0.75) * dens
}

/** Painted-underlay coverage of a brow at (u, v): 1 inside, soft edge, faded head. */
export function browPaint(
  style: string,
  thickness: number,
  arch: number,
  u: number,
  v: number,
  male = 0
) {
  const s = BROW_SHAPE[style]
  const sh = browShape(style, thickness, arch, u, male)
  if (!s || !sh) return 0
  const dv = Math.abs(v - sh.c) / sh.half
  const along = Math.max(0, u) / s.reach
  return (
    (1 - smooth(v > sh.c ? 0.55 : 0.4, v > sh.c ? 0.95 : 1.05, dv)) *
    (0.55 + 0.45 * smooth(0, 0.3, along)) *
    (1 - 0.35 * smooth(0.75, 1, along))
  )
}

/**
 * The skin shader's copy of `browShape` + `browPaint` (skinMaterial.ts
 * `browPaintAt`, evaluated per FRAGMENT from the reference position — the
 * render mesh has only a few dozen vertices inside a brow, so a per-vertex
 * underlay drew triangular smudges): [rise, body half, head, taper] and
 * [reach, male drop, 0, 0], or null (no brow).
 */
export function browPaintUniforms(style: string, thickness: number, arch: number, male = 0) {
  const s = BROW_SHAPE[style]
  if (!s) return null
  return {
    a: [
      browRiseOf(style, arch, male),
      BROW_HALF * s.thick * (0.55 + thickness * 0.9) * (1 + male * 0.15),
      s.head,
      s.taper
    ] as [number, number, number, number],
    b: [s.reach, male * 0.012, 0, 0] as [number, number, number, number]
  }
}

/**
 * Hair growth angle in the face plane (degrees, 0 = toward the temple,
 * 90 = straight up) at (u, vN = −1 lower edge … +1 upper edge), plus the
 * brow line's own slope there (degrees): the head grows up (its lower rows
 * steeper), the body outward along the line with the lower rows angled up and
 * the upper rows down (the hairs converge on the centre line — the
 * herringbone), the tail outward and down.
 */
export function browAngle(u: number, vN: number, slope = 0) {
  const head = 60 - vN * 12 - Math.max(0, u) * 36
  const body = 8 - vN * 13 + slope
  const tail = -8 - vN * 14 + slope
  const a = head + (body - head) * smooth(0.04, 0.28, u)
  return a + (tail - a) * smooth(0.62, 0.92, u)
}

export function browStrand(
  style: string,
  root: RootSample,
  R: () => number,
  thickness = 0.5,
  arch = 0.4,
  male = 0
): number[] {
  const s = BROW_SHAPE[style] || BROW_SHAPE.natural
  const n = root.n
  const sideX = root.p[0] >= 0 ? 1 : -1
  const u = root.u
  const sh = browShape(style, thickness, arch, u, male) || { c: 0, half: 0.04 }
  const vN = Math.max(-1, Math.min(1, (root.v - sh.c) / sh.half))
  // the line's slope in the face plane (u spans BROW_DX dm across)
  const du = 0.02
  const slope =
    (Math.atan2(
      browCentre(style, arch, u + du, male) - browCentre(style, arch, u - du, male),
      2 * du * BROW_DX
    ) *
      180) /
    Math.PI
  const along0 = Math.max(0, u) / s.reach
  // (less scatter in the head and the tail: they read as a fray, not texture)
  const jitter =
    (12 + s.mess * 30) * (1 - 0.3 * smooth(0.12, 0, along0) - 0.45 * smooth(0.7, 1, along0))
  const ang = ((browAngle(u, vN, slope) + (R() - 0.5) * jitter) * Math.PI) / 180
  // laid FLAT on the skin: leave at a shallow angle, then hug it
  const flat = norm(tangential([sideX * Math.cos(ang), Math.sin(ang), 0], n))
  const along = along0
  // short at the head (upright hairs would stack into a block), longest
  // through the body, shorter again in the tail
  const L =
    (0.036 + R() * 0.026) *
    s.len *
    (0.45 + 0.55 * smooth(0, 0.22, along)) *
    (1 - 0.2 * smooth(0.7, 1, along))
  return grow(
    {
      root: root.p,
      normal: n,
      length: L,
      segments: 4,
      dir: add(flat, n, 0.08 + s.mess * 0.12),
      stiffness: 0.7,
      gravity: 0,
      margin: 0,
      plane: 0.0012,
      steer: () => add(flat, n, -0.2)
    },
    null
  )
}

// ── Lashes ───────────────────────────────────────────────────────────────────
/**
 * One lash. Upper lashes leave the lid margin forward and curl up in a J (the
 * outer ones sweep out toward the temple), longest just past the middle;
 * lower lashes are few, short and fine, angled down and out.
 */
export function lashStrand(
  root: RootSample,
  eyeC: V3,
  upper: boolean,
  length: number,
  R: () => number
): number[] {
  const p = root.p
  // root.n = the helper strip's lash direction; lean it out of the eye a little
  const radial = norm(add(root.n, norm([p[0] - eyeC[0], p[1] - eyeC[1], p[2] - eyeC[2]]), 0.6))
  const u = root.u // 0 inner … 1 outer
  const prof = upper
    ? 0.45 + Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.9) * 0.55 + u * 0.12
    : 0.35 + Math.sin(u * Math.PI) * 0.65
  const L = (upper ? 0.09 : 0.032) * prof * (0.6 + length * 0.9) * (0.82 + R() * 0.36)
  const sideX = p[0] >= 0 ? 1 : -1
  // seen from the front the upper lashes FAN: inner ones lean in, the outer
  // third sweeps out toward the temple; each curls up, tips rolling back
  const fan = sideX * (u - 0.38) * 1.1
  const curlDir: V3 = upper ? [fan, 1, -0.3] : [sideX * (0.25 + u * 0.5), -1, 0.2]
  const pts: number[] = [...p]
  let q: V3 = [...p]
  let dir = norm(add(radial, [fan * 0.35, 0, 0]))
  const segs = 5
  const bend = upper ? 0.17 : 0.1
  for (let i = 1; i <= segs; i++) {
    dir = norm(add(dir, curlDir, bend * i))
    q = add(q, dir, L / segs)
    pts.push(...q)
  }
  return pts
}

// ── Beards ───────────────────────────────────────────────────────────────────
export function beardStrand(
  style: string,
  root: RootSample,
  f: HeadFrame,
  length: number,
  hull: Collision,
  R: () => number
): number[] {
  const spec = BEARD_ZONES[style]
  const p = root.p
  const n = root.n
  const x = p[0] - f.c[0]
  const sx = x >= 0 ? 1 : -1
  const zone = root.tag // 0 beard, 1 mustache, 2 goatee, 3 sideburn, 4 neck
  let L = spec.length * (0.5 + length)
  let flow: V3 = [sx * 0.15, -1, 0.25]
  let gravity = 0.25
  if (zone === 1) {
    // mustache: down and outward from the philtrum
    flow = [sx * (0.5 + Math.abs(x) * 1.5), -0.8, 0.35]
    L *= style === 'mustache' || style === 'chevron' || style === 'handlebar' ? 1 : 0.7
    gravity = 0.15
  } else if (zone === 2) {
    flow = [sx * 0.08, -1, 0.35]
    if (style === 'van-dyke' || style === 'goatee' || style === 'full-beard') L *= 1.25
  } else if (zone === 4) {
    flow = [0, -0.6, 0.8]
    L *= 0.8
  } else if (zone === 3) {
    flow = [0, -1, 0.1]
    L *= style === 'mutton' ? 1.2 : 0.7
  } else {
    // cheeks/jaw: chin longest
    const chinness = smooth(0.5, 0.05, Math.abs(x))
    L *= 0.55 + chinness * 0.6
  }
  L *= 0.8 + R() * 0.4
  const steer =
    style === 'handlebar' && zone === 1
      ? (_q: V3, s: number): V3 | null => (s > 0.5 ? [sx * 0.6, 0.9, 0.1] : null)
      : undefined
  return grow(
    {
      root: p,
      normal: n,
      length: L,
      segments: L > 0.15 ? 9 : L > 0.04 ? 5 : 2,
      dir: add(tangential(norm(flow), n), n, 0.35),
      stiffness: 0.7,
      gravity,
      margin: 0.004 + Math.min(0.03, L * 0.12),
      // short beards lie on their own patch of skin; only long ones (below
      // the jaw, in front of the neck) need the body hull
      plane: 0.002 + Math.min(0.012, L * 0.08),
      steer
    },
    L > 0.15 ? hull : null
  )
}

// ── Hairline ─────────────────────────────────────────────────────────────────
/** 0 inside the hair … 1 at the very edge of the hairline (scalp mask value). */
export function hairlineEdge(mask: number) {
  const t = Math.min(1, Math.max(0, (0.9 - mask) / 0.65))
  return t * t * (3 - 2 * t)
}

/**
 * A baby hair at the hairline: a short (3–10 mm), fine, slightly wispy hair
 * leaving in the direction its neighbouring strand set off, lying low.
 */
export function babyHair(root: RootSample, path: number[], R: () => number): number[] | null {
  if (path.length < 6) return null
  const n = root.n
  // between the neighbouring strand's heading and "down the skin" — out over
  // the hairline's edge, the way baby hairs grow — flattened onto the skin,
  // with a little scatter
  const d0 = norm(tangential([path[3] - path[0], path[4] - path[1], path[5] - path[2]], n))
  const down = norm(tangential([0, -1, 0.15], n))
  const d: V3 = add(add(d0, down, 1.4), [R() - 0.5, R() - 0.5, R() - 0.5], 1.1)
  const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
  const dir: V3 = norm([d[0] - n[0] * dn, d[1] - n[1] * dn, d[2] - n[2] * dn])
  const L = 0.025 + R() * 0.06
  const pts: number[] = []
  const q: V3 = [root.p[0] + n[0] * 0.002, root.p[1] + n[1] * 0.002, root.p[2] + n[2] * 0.002]
  pts.push(...q)
  const segs = 4
  for (let k = 1; k <= segs; k++) {
    const lift = 0.12 - k * 0.05 // rises off the skin, then lies back down
    const step: V3 = [dir[0] + n[0] * lift, dir[1] + n[1] * lift, dir[2] + n[2] * lift]
    const sl = Math.hypot(...step) || 1
    q[0] += (step[0] / sl) * (L / segs)
    q[1] += (step[1] / sl) * (L / segs)
    q[2] += (step[2] / sl) * (L / segs)
    pts.push(...q)
  }
  return pts
}

export { resample, curlStrand, DOWN }
