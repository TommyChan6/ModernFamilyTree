// Surface: paper — handmade cream paper / washi (light) and black sumi paper
// (dark). A felt of thousands of short curved fibres in height + albedo, a
// few long translucent kozo fibres, pulp flocculation ("formation"), rare
// bark specks, faint laid / chain lines from the mould and low-frequency
// cockling. Frame: a torn deckle edge with wisps of fibre reaching out over
// the board the sheet lies on, casting a soft shadow down-right.
import { blurWrap, cavity, fbm, field, hexRGB, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceVariant } from './core'
import { capsule, clamp01, fibre, lowField, normalizeMean, tornEdgeFrame } from './_fibre'

interface PaperLook {
  base: RGB
  /** Colour of the raised fibres (mixed in by fibre density). */
  fibre: RGB
  /** Long kozo fibres (translucent, a touch whiter / greyer). */
  kozo: RGB
  speck: RGB
  /** Albedo modulation strengths. */
  felt: number
  formation: number
  laid: number
  kozoK: number
  bump: number
  ambient: number
}

const LOOKS: Record<SurfaceVariant, PaperLook> = {
  light: {
    base: hexRGB('#ece2cb'),
    fibre: hexRGB('#f6efdd'),
    kozo: hexRGB('#fbf6ea'),
    speck: hexRGB('#6e5536'),
    felt: 0.3,
    formation: 0.045,
    laid: 0.012,
    kozoK: 0.6,
    bump: 0.55,
    ambient: 0.6
  },
  dark: {
    base: hexRGB('#1d1b19'),
    fibre: hexRGB('#2a2825'),
    kozo: hexRGB('#36332f'),
    speck: hexRGB('#5a5140'),
    felt: 0.3,
    formation: 0.06,
    laid: 0.02,
    kozoK: 0.25,
    bump: 0.5,
    ambient: 0.62
  }
}

function paintPaper(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const L = LOOKS[variant]
  const s = size / 512
  const n = size * size
  const r = rng(seed * 7919 + (variant === 'dark' ? 1301 : 17))
  const seedN = (seed * 131) % 100000

  // ── fibre felt: thousands of short, slightly curved fibres, a little
  // aligned with the pour (washi is shaken across the mould, east–west).
  const felt = field(size)
  const nFelt = Math.round(7000 * s * s)
  for (let k = 0; k < nFelt; k++) {
    const ang = r() < 0.55 ? (r() - 0.5) * 1.4 : r() * Math.PI
    const len = (5 + r() * r() * 22) * s
    fibre(
      felt,
      size,
      r() * size,
      r() * size,
      ang,
      len,
      ((r() - 0.5) * 0.08) / s,
      0.02 / s,
      0.6 + r() * 0.6,
      r
    )
  }
  blurWrap(felt, size, 0.75 * s, 1)
  normalizeMean(felt)

  // ── long kozo fibres: few, long, wavy, translucent.
  const kozo = field(size)
  const nKozo = Math.round(46 * s * s)
  for (let k = 0; k < nKozo; k++) {
    const len = (70 + r() * 230) * s
    fibre(
      kozo,
      size,
      r() * size,
      r() * size,
      (r() - 0.5) * 1.8,
      len,
      ((r() - 0.5) * 0.008) / s,
      0.005 / s,
      1,
      r,
      undefined,
      0.9
    )
  }
  blurWrap(kozo, size, 0.75 * s, 1)
  let kMax = 0
  for (let i = 0; i < n; i++) if (kozo[i] > kMax) kMax = kozo[i]
  for (let i = 0; i < n; i++) kozo[i] = Math.min(1, kozo[i] / (kMax * 0.45 || 1))

  // ── bark specks (chiri): small dark elongated flecks, rare.
  const speck = field(size)
  const nSpeck = Math.round(20 * s * s)
  for (let k = 0; k < nSpeck; k++) {
    const big = r() < 0.18
    const len = (big ? 4 + r() * 7 : 1 + r() * 3.5) * s
    const cx = r() * size,
      cy = r() * size,
      a = r() * Math.PI
    const rad = (big ? 0.75 : 0.55 + r() * 0.35) * s
    const w = 0.3 + 0.7 * Math.pow(r(), 1.5)
    const hx = (Math.cos(a) * len) / 2,
      hy = (Math.sin(a) * len) / 2
    capsule(speck, size, cx - hx, cy - hy, cx + hx, cy + hy, rad, w)
    // bark bits are ragged: a second, offset fleck half the time
    if (big || r() < 0.4)
      capsule(
        speck,
        size,
        cx + hy * 0.3,
        cy - hx * 0.3,
        cx + hx * 0.6,
        cy + hy * 0.6,
        rad * 0.8,
        w * 0.7
      )
  }

  // ── height: cockling + formation + fibres
  const H = field(size)
  const form = field(size)
  const cockleF = lowField(size, 96, (u, v) => fbm(u, v, { px: 3, octaves: 3, seed: seedN + 3 }))
  const driftF = lowField(size, 64, (u, v) => fbm(u, v, { px: 2, octaves: 2, seed: seedN + 21 }))
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size
    for (let x = 0; x < size; x++, i++) {
      const u = (x + 0.5) / size
      const cockle = cockleF[i] * 3.2 * s
      const fm = fbm(u, v, { px: 18, octaves: 4, gain: 0.55, seed: seedN + 11 })
      form[i] = fm
      H[i] =
        cockle + fm * 0.6 * s + (felt[i] - 1) * 0.16 * s + kozo[i] * 0.3 * s - speck[i] * 0.15 * s
    }
  }
  const cav = cavity(H, size, 2 * s)

  // ── albedo
  const A = new Float32Array(n * 3)
  const laidN = 96,
    chainN = 5
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size
    // laid lines (horizontal, from the mould's bamboo strips) — whisper faint,
    // broken by the formation
    const laid = Math.cos(v * laidN * 2 * Math.PI)
    for (let x = 0; x < size; x++, i++) {
      const u = (x + 0.5) / size
      const chainD = Math.abs(((u * chainN + 0.25) % 1) - 0.5) // 0 at the chain line
      const chain = Math.exp(-(chainD * chainD) / 0.0009)
      const drift = driftF[i]
      const fm = form[i]
      // thicker (cloudier) pulp reflects a touch more
      let k = 1 + fm * L.formation + drift * 0.012
      k += L.laid * (laid * 0.5 * (0.6 + 0.4 * fm) - chain * 0.8)
      const fd = clamp01((felt[i] - 1) * 0.5) * L.felt
      const kz = kozo[i] * L.kozoK
      const sp = speck[i] * 0.9
      let rr = L.base[0],
        gg = L.base[1],
        bb = L.base[2]
      // warm/cool drift
      rr *= 1 + drift * 0.01
      bb *= 1 - drift * 0.018
      rr += (L.fibre[0] - rr) * fd
      gg += (L.fibre[1] - gg) * fd
      bb += (L.fibre[2] - bb) * fd
      rr += (L.kozo[0] - rr) * kz
      gg += (L.kozo[1] - gg) * kz
      bb += (L.kozo[2] - bb) * kz
      const j = i * 3
      A[j] = (rr + (L.speck[0] - rr) * sp) * k
      A[j + 1] = (gg + (L.speck[1] - gg) * sp) * k
      A[j + 2] = (bb + (L.speck[2] - bb) * sp) * k
    }
  }
  // occlusion: fibre crossings and the felt's pits darken a hair
  const occ = cav
  for (let i = 0; i < n; i++) occ[i] = 1 + Math.max(-0.05, Math.min(0.03, (cav[i] * 0.06) / s))

  return shade({ size, height: H, albedo: A, bump: L.bump, ambient: L.ambient, occlusion: occ })
}

export const paper: SurfaceDef = {
  id: 'paper',
  icon: 'scroll-text',
  tones: {
    light: {
      base: '#ece2cb',
      ink: '#2a2118',
      relief: { shadow: 'rgba(74, 56, 30, 0.32)', light: 'rgba(255, 252, 240, 0.6)' }
    },
    dark: {
      base: '#1e1c1a',
      ink: '#ddd2bb',
      relief: { shadow: 'rgba(0, 0, 0, 0.6)', light: 'rgba(255, 245, 225, 0.12)' }
    }
  },
  paint: paintPaper,
  frame: {
    slice: 0.16,
    paint(variant, size) {
      const light = variant === 'light'
      return tornEdgeFrame({
        size,
        slice: 0.16,
        seed: light ? 401 : 433,
        inset: 0.36,
        wave: 6,
        fray: 1.5,
        feather: 7,
        corner: 10,
        board: light ? hexRGB('#4a4036') : hexRGB('#0b0a09'),
        boardAlpha: light ? 0.9 : 0.94,
        shadow: light
          ? { dx: 3.5, dy: 4.5, soft: 5, strength: 0.55 }
          : { dx: 3, dy: 4, soft: 5, strength: 0.5 },
        wisps: {
          perPx: 1.2,
          len: [2, 9],
          spread: 0.9,
          mode: 'out',
          reach: 2.5,
          bend: 0.4,
          gain: 0.42
        },
        rim: light
          ? { color: hexRGB('#d9cdb2'), alpha: 0.18, width: 3 }
          : { color: hexRGB('#67615a'), alpha: 0.6, width: 3 },
        fibreColor: light ? hexRGB('#e6dcc4') : hexRGB('#48443e')
      })
    }
  }
}
