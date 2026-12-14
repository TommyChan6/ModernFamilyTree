// Surface: marble — white Carrara (light) and black Nero Marquina (dark).
//
// Light: a soft grey-white ground with cloudy mottling, the fine sugary
// crystal texture of statuary marble, and veins drawn as the zero-crossings
// of domain-warped anisotropic noise — a soft grey halo around a crisper
// core, plus a finer feathery network that clusters near the main veins.
// Dark: near-black with sparse, crisp white calcite fracture veins (ridged
// noise), fainter grey ghost veins and a few fossil-grey clouds. Polished:
// barely any relief, a whisper of specular.
//
// Frame: a polished moulded bevel — fillet, cove, bead, ogee, fillet —
// mitred at the corners, so a line of light runs along the moulding's
// up-left faces and shade along the others.
import { fbm, field, hexRGB, shade } from './core'
import type { RGB, SurfaceDef, SurfaceTone, SurfaceVariant } from './core'
import {
  cells,
  clamp01,
  featherAlpha,
  frameInset,
  lerp3,
  lowField,
  mixSeed,
  putRGB,
  smoothstep,
  tileToFrame
} from './_mineral'
import type { CellOut } from './_mineral'

const TONES: Record<SurfaceVariant, SurfaceTone> = {
  light: {
    base: '#e7e6e2',
    ink: '#2a2c30',
    relief: { shadow: 'rgba(40, 44, 52, 0.32)', light: 'rgba(255, 255, 255, 0.7)' }
  },
  dark: {
    base: '#19191c',
    ink: '#dcd9d2',
    relief: { shadow: 'rgba(0, 0, 0, 0.7)', light: 'rgba(225, 222, 214, 0.16)' }
  }
}

interface MarbleFields {
  h: Float32Array
  alb: Float32Array
}

/** Height + albedo of the marble. Positions are taken as u = x / span so a
 *  frame (span = its size) gets the same marble, just not tiling. */
function marbleFields(
  variant: SurfaceVariant,
  size: number,
  seed: number,
  mask?: Float32Array
): MarbleFields {
  const S = size / 512
  const n = size * size
  const sd = mixSeed(seed, variant === 'light' ? 3 : 4, 0x3a7b)
  const h = field(size)
  const alb = new Float32Array(n * 3)
  const c: RGB = [0, 0, 0]
  const co: CellOut = { f1: 0, f2: 0, id: 0 }
  // Shared warp: veins meander, never run straight.
  const cloud = lowField(size, 4, (u, v) => fbm(u, v, { px: 3, octaves: 5, seed: sd + 3 }))
  // Veins = zero-crossings of sin(2π(a·u + b·v) + turbulence): integer
  // (a, b) keep it periodic, the turbulence makes long flowing veins with a
  // dominant drift, and a mask lets each vein swell, thin and vanish.
  const TAU = Math.PI * 2
  const turb1 = lowField(size, 2, (u, v) => {
    const q = fbm(u, v, { px: 2, octaves: 3, seed: sd + 4 })
    return fbm(u + 0.2 * q, v - 0.2 * q, { px: 2, octaves: 5, gain: 0.5, seed: sd + 5 })
  })
  const turb2 = lowField(size, 2, (u, v) =>
    fbm(u, v, { px: 3, octaves: 5, gain: 0.5, seed: sd + 6 })
  )
  const mask1 = lowField(size, 8, (u, v) => fbm(u, v, { px: 2, octaves: 3, seed: sd + 7 }))
  const mask2 = lowField(size, 8, (u, v) => fbm(u, v, { px: 3, octaves: 3, seed: sd + 8 }))
  if (variant === 'light') {
    const base = hexRGB('#eeedea')
    const cloudC = hexRGB('#dcdddf')
    const veinC = hexRGB('#80868e')
    const haloC = hexRGB('#cbced2')
    for (let y = 0, i = 0; y < size; y++) {
      const v = (y + 0.5) / size
      for (let x = 0; x < size; x++, i++) {
        if (mask && !mask[i]) continue
        const u = (x + 0.5) / size
        const cl = cloud[i]
        c[0] = base[0]
        c[1] = base[1]
        c[2] = base[2]
        lerp3(c, cloudC, 0.55 * smoothstep(-0.1, 0.45, cl), c)
        // Main veins: drifting up-right, soft grey halo, crisper core.
        const s1 = Math.abs(Math.sin(TAU * (u + v) + 3.6 * turb1[i]))
        const m1 = smoothstep(-0.12, 0.3, mask1[i])
        const halo = (1 - smoothstep(0, 0.4, s1)) * m1
        const core = (1 - smoothstep(0.004, 0.05, s1)) * m1
        lerp3(c, haloC, 0.5 * halo * halo, c)
        lerp3(c, veinC, 0.55 * core, c)
        // A finer, fainter family across them.
        const s2 = Math.abs(Math.sin(TAU * (2 * u - v) + 3.2 * turb2[i]))
        const m2 = smoothstep(0.05, 0.35, mask2[i])
        lerp3(c, veinC, 0.3 * (1 - smoothstep(0.003, 0.03, s2)) * m2, c)
        lerp3(c, haloC, 0.25 * (1 - smoothstep(0, 0.2, s2)) * m2, c)
        // Saccharoidal crystals: each grain a hair lighter or darker.
        cells(u, v, 230, sd + 9, co)
        const k = 1 + (co.id - 0.5) * 0.025
        putRGB(alb, i, c[0] * k, c[1] * k, c[2] * k)
        // Polished, but the softer vein calcite sits a hair lower.
        h[i] = cl * 0.6 * S - core * 0.25 * S + (co.id - 0.5) * 0.06 * S
      }
    }
  } else {
    const base = hexRGB('#161619')
    const ghost = hexRGB('#2c2c2f')
    const veinC = hexRGB('#8a867f')
    const coreC = hexRGB('#d2cec5')
    const fossil = hexRGB('#232220')
    for (let y = 0, i = 0; y < size; y++) {
      const v = (y + 0.5) / size
      for (let x = 0; x < size; x++, i++) {
        if (mask && !mask[i]) continue
        const u = (x + 0.5) / size
        const cl = cloud[i]
        c[0] = base[0]
        c[1] = base[1]
        c[2] = base[2]
        lerp3(c, fossil, 0.45 * smoothstep(0.1, 0.55, cl), c)
        // Ghost veins: a grey family, soft.
        const s2 = Math.abs(Math.sin(TAU * (2 * u - v) + 4 * turb2[i]))
        lerp3(
          c,
          ghost,
          0.6 * (1 - smoothstep(0.005, 0.12, s2)) * smoothstep(-0.1, 0.3, mask2[i]),
          c
        )
        // White calcite veins: thin, wandering hard, swelling and fading.
        const s1 = Math.abs(Math.sin(TAU * (u + v) + 3.2 * turb1[i]))
        const m1 = smoothstep(-0.05, 0.35, mask1[i])
        const vein = (1 - smoothstep(0.004, 0.045, s1)) * m1
        lerp3(c, veinC, 0.7 * vein, c)
        lerp3(
          c,
          coreC,
          0.6 * (1 - smoothstep(0.002, 0.014, s1)) * m1 * smoothstep(0.15, 0.45, mask1[i]),
          c
        )
        cells(u, v, 230, sd + 9, co)
        const k = 1 + (co.id - 0.5) * 0.05
        putRGB(alb, i, c[0] * k, c[1] * k, c[2] * k)
        h[i] = cl * 0.5 * S - vein * 0.2 * S
      }
    }
  }
  return { h, alb }
}

function paintMarble(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const { h, alb } = marbleFields(variant, size, seed)
  return shade({
    size,
    height: h,
    albedo: alb,
    bump: 0.6,
    ambient: 0.72,
    specular: variant === 'light' ? 0.05 : 0.04,
    shininess: 90
  })
}

const SLICE = 0.16

/** The moulding's height (px at 512) at inset t (px at 512) from the
 *  outer edge: arris, fillet, cove, bead, ogee, fillet, step to the field. */
function moulding(t: number): number {
  const ss = smoothstep
  if (t < 6) {
    const k = 1 - t / 6
    return 11 - 9 * k * k // the outer arris rounds away
  }
  if (t < 13) return 11 // top fillet
  if (t < 20) {
    const k = (t - 13) / 7
    return 11 - 4 * Math.sin((k * Math.PI) / 2) // cove (concave quarter)
  }
  if (t < 34) {
    const k = (t - 20) / 14
    return 7 + 3 * Math.sin(k * Math.PI) // bead (half round)
  }
  if (t < 56) {
    // Ogee (cyma recta): concave then convex, 7 → 2.
    const k = (t - 34) / 22
    return 7 - 5 * ss(0, 1, k)
  }
  if (t < 64) return 2 // inner fillet
  if (t < 69) return 2 - 2 * ss(64, 69, t) // a small step down to the field
  return 0
}

function paintMarbleFrame(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const S = size / 512
  const B = Math.round(SLICE * size)
  const E = size - 2 * B
  const inset = frameInset(size)
  // The marble: a seamless tile of side E laid under the frame (each edge
  // strip repeats without a seam).
  const src = marbleFields(variant, E, 5)
  const h = tileToFrame(src.h, E, size, B)
  const alb = tileToFrame(src.alb, E, size, B, 3)
  for (let i = 0; i < h.length; i++) {
    if (inset[i] > B + 1) continue
    const t = inset[i] / S
    h[i] = h[i] * 0.5 + moulding(t) * S * 0.9
    // The deepest quirks of the moulding hold a little shadow.
    if (t > 12 && t < 22) {
      const k = clamp01(1 - Math.abs(t - 18) / 5) * 0.08
      const j = i * 3
      alb[j] *= 1 - k
      alb[j + 1] *= 1 - k
      alb[j + 2] *= 1 - k
    }
  }
  return shade({
    size,
    height: h,
    albedo: alb,
    alpha: featherAlpha(inset, 70 * S, B),
    bump: 1,
    ambient: 0.6,
    specular: variant === 'light' ? 0.25 : 0.5,
    shininess: variant === 'light' ? 40 : 24
  })
}

export const marble: SurfaceDef = {
  id: 'marble',
  icon: 'gem',
  tones: TONES,
  paint: paintMarble,
  frame: { slice: SLICE, paint: paintMarbleFrame }
}
