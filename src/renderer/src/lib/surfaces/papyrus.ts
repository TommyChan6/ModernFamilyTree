// Surface: papyrus — pale golden papyrus (light) and aged, smoke-darkened
// papyrus (dark). The sheet is two layers of pith strips pressed together:
// the top layer runs horizontally (long fibre streaks, dark vascular
// threads, a raised seam where neighbouring strips overlap), the under layer
// runs vertically and shows through faintly as broad ribs and streaks.
// Frame: frayed strip ends on the left/right edges (each strip broken off at
// its own length), the under-layer fibres poking out top and bottom.
import { cavity, fbm, field, hexRGB, pnoise, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceVariant } from './core'
import {
  alongX,
  alongY,
  locate,
  lowField,
  partition,
  smoothstep,
  threadLines,
  tornEdgeFrame
} from './_fibre'

interface PapyrusLook {
  base: RGB
  /** Darker, browner tone of the vascular threads and seams. */
  vein: RGB
  /** Lighter, paler pith. */
  pale: RGB
  /** Per-strip tone spread, streak strength, vein strength. */
  stripTone: number
  streak: number
  veins: number
  under: number
  bump: number
}

const LOOKS: Record<SurfaceVariant, PapyrusLook> = {
  light: {
    base: hexRGB('#dcc492'),
    vein: hexRGB('#94713f'),
    pale: hexRGB('#efe0b8'),
    stripTone: 0.035,
    streak: 0.05,
    veins: 0.38,
    under: 0.03,
    bump: 0.6
  },
  dark: {
    base: hexRGB('#2c2217'),
    vein: hexRGB('#15100a'),
    pale: hexRGB('#3b2f20'),
    stripTone: 0.06,
    streak: 0.07,
    veins: 0.4,
    under: 0.04,
    bump: 0.55
  }
}

function paintPapyrus(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const L = LOOKS[variant]
  const s = size / 512
  const n = size * size
  const r = rng(seed * 4513 + (variant === 'dark' ? 77 : 5))
  const sn = (seed * 197) % 100000

  // top layer: horizontal strips (uneven widths), seams wobble a little
  const nTop = 8 + Math.floor(r() * 3)
  const topCuts = partition(nTop, size, 0.45, r)
  const topOv = topCuts.map(() => (2.5 + r() * 4) * s) // overlap width
  const topTone = topCuts.map(() => (r() - 0.5) * 2)
  // under layer: vertical strips
  const nUnder = 7 + Math.floor(r() * 3)
  const underCuts = partition(nUnder, size, 0.45, r)

  const topShift = topCuts.map(() => Math.floor(r() * size))
  const underShift = underCuts.map(() => Math.floor(r() * size))
  const underTone = underCuts.map(() => (r() - 0.5) * 2)
  const wob = lowField(size, 64, (u, v) => fbm(u, v, { px: 4, py: 3, octaves: 2, seed: sn + 1 }))
  const uwob = lowField(size, 64, (u, v) => fbm(u, v, { px: 3, py: 4, octaves: 2, seed: sn + 4 }))
  const blot = lowField(size, 64, (u, v) => fbm(u, v, { px: 3, octaves: 3, seed: sn + 2 }))
  const mottle = lowField(size, 128, (u, v) =>
    fbm(u, v, { px: 5, py: 12, octaves: 3, gain: 0.6, seed: sn + 5 })
  )
  // the fibres wander a little
  const vw = (u: number, v: number) =>
    v + fbm(u, v, { px: 4, py: 6, octaves: 2, seed: sn + 3 }) * 0.006
  const step = 8 * s
  // long streaks along x (pith cells squashed into ribbons)
  const streak = alongX(size, step, (u, v) => {
    const w = vw(u, v)
    return (
      fbm(u, w, { px: 3, py: 60, octaves: 3, gain: 0.65, seed: sn + 10 }) * 0.65 +
      pnoise(u * 8, w * 220, 8, 220, sn + 20) * 0.35
    )
  })
  // vascular threads: fine dark lines every few px, broken along x, and a
  // sparser set of bold ones
  const hline = alongX(size, step, (u, v) => {
    const w = vw(u, v)
    return Math.max(
      threadLines(u, w, 128, size, 0.6 * s, 0.75, sn + 30) * 0.5,
      threadLines(u, w, 26, size, 0.9 * s, 0.6, sn + 31)
    )
  })
  // the under layer's fibres, imprinted through the top
  const vline = alongY(size, step, (u, v) => threadLines(v, u, 100, size, 0.6 * s, 0.7, sn + 40))
  const H = field(size)
  const A = new Float32Array(n * 3)
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const yy = y + 0.5 + wob[i] * 3 * s
      const [ti, toff] = locate(topCuts, size, yy)
      // the strip ABOVE overlaps this one at its top edge (a raised double
      // layer, ending in its own torn edge); this one's bottom edge tucks
      // under the next
      const ov = topOv[ti]
      const inOv = smoothstep(0, 3 * s, toff) * (1 - smoothstep(ov - s, ov + 0.6 * s, toff))
      const seamLine = Math.exp(-((toff - ov) * (toff - ov)) / (2 * s * s + 0.5))
      const ts = y * size + ((x + topShift[ti]) % size)
      const st = streak[ts],
        hl = hline[ts]
      const [ui, uoff, uw] = locate(underCuts, size, x + 0.5 + uwob[i] * 3 * s)
      const ue = Math.min(uoff, uw - uoff)
      const rib = Math.exp(-(ue * ue) / (16 * s * s))
      const vl = vline[((y + underShift[ui]) % size) * size + x]
      const mot = mottle[i]
      H[i] =
        st * 0.4 * s +
        inOv * 0.6 * s +
        hl * 0.3 * s -
        vl * 0.18 * s +
        rib * 0.4 * s +
        blot[i] * 2 * s
      const k =
        1 +
        topTone[ti] * L.stripTone +
        underTone[ui] * L.under * 0.4 +
        blot[i] * 0.04 +
        mot * 0.035 +
        st * L.streak -
        rib * L.under * 0.5 +
        inOv * 0.015
      let rr = L.base[0] * k,
        gg = L.base[1] * k,
        bb = L.base[2] * k
      // paler, glassier pith in the streak highs and the light patches
      const pl = Math.max(0, st * 0.7 + mot * 0.5) * 0.3
      rr += (L.pale[0] - rr) * pl
      gg += (L.pale[1] - gg) * pl
      bb += (L.pale[2] - bb) * pl
      const vk = Math.min(
        1,
        hl * L.veins + vl * L.under * 3 + seamLine * 0.14 + Math.max(0, -mot) * 0.1
      )
      rr += (L.vein[0] - rr) * vk
      gg += (L.vein[1] - gg) * vk
      bb += (L.vein[2] - bb) * vk
      const j = i * 3
      A[j] = rr
      A[j + 1] = gg
      A[j + 2] = bb
    }
  }
  const cav = cavity(H, size, 3 * s)
  for (let i = 0; i < n; i++) cav[i] = 1 + Math.max(-0.06, Math.min(0.03, (cav[i] * 0.05) / s))
  return shade({ size, height: H, albedo: A, bump: L.bump, ambient: 0.6, occlusion: cav })
}

export const papyrus: SurfaceDef = {
  id: 'papyrus',
  icon: 'leaf',
  tones: {
    light: {
      base: '#d7bf8e',
      ink: '#2b2012',
      relief: { shadow: 'rgba(80, 56, 20, 0.34)', light: 'rgba(255, 246, 214, 0.55)' }
    },
    dark: {
      base: '#2b2217',
      ink: '#d8c18c',
      relief: { shadow: 'rgba(0, 0, 0, 0.6)', light: 'rgba(255, 230, 180, 0.12)' }
    }
  },
  paint: paintPapyrus,
  frame: {
    slice: 0.16,
    paint(variant, size) {
      const light = variant === 'light'
      return tornEdgeFrame({
        size,
        slice: 0.16,
        seed: light ? 811 : 823,
        inset: 0.4,
        wave: 2.5,
        fray: 1.2,
        feather: 4,
        corner: 6,
        board: light ? hexRGB('#3e3327') : hexRGB('#0a0806'),
        boardAlpha: light ? 0.9 : 0.94,
        shadow: light
          ? { dx: 3.5, dy: 4.5, soft: 5, strength: 0.55 }
          : { dx: 3, dy: 4, soft: 5, strength: 0.5 },
        wisps: {
          perPx: 0.7,
          len: [4, 15],
          spread: 0.3,
          mode: 'h',
          reach: 3,
          bend: 0.05,
          gain: 0.6
        },
        steps: { sides: [2, 3], count: 9, amp: 6 },
        rim: light
          ? { color: hexRGB('#8a6a38'), alpha: 0.35, width: 7 }
          : { color: hexRGB('#5e4a2e'), alpha: 0.55, width: 4 },
        fibreColor: light ? hexRGB('#cdb27a') : hexRGB('#3a2e1f')
      })
    }
  }
}
