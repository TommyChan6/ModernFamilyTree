// Surface: slate — a pale grey shale (light) and natural cleft roofing slate
// (dark).
//
// A riven face is a stack of thin sheets: the height is fbm QUANTISED into
// cleavage terraces with soft, ragged risers (the contours are stretched
// along the cleavage, and every sheet takes its own faint shade), crossed by
// fine lamination lines and a low silky grain. The pale shale carries faint
// iron / rust stains and a few tiny pyrite cubes with rusty halos.
//
// Frame: a rough cleft edge — the slab breaks away in irregular ledges that
// step down toward the outside, each ledge edge ragged on its own, fresh
// (darker) cleavage on the lower sheets, each riser shading the ledge below.
import { cavity, fbm, field, hexRGB, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceTone, SurfaceVariant } from './core'
import {
  cells,
  clamp01,
  dimple,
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
    base: '#bdc0c0',
    ink: '#1e2226',
    relief: { shadow: 'rgba(20, 26, 32, 0.4)', light: 'rgba(250, 252, 252, 0.5)' }
  },
  dark: {
    base: '#24282d',
    ink: '#bcc3c9',
    relief: { shadow: 'rgba(0, 0, 0, 0.65)', light: 'rgba(200, 210, 220, 0.14)' }
  }
}

interface SlateLook {
  base: RGB
  /** Shade a sheet may drift toward (per terrace level). */
  alt: RGB
  lam: RGB
  rust: RGB
  rustK: number
  step: number
}

const LOOKS: Record<SurfaceVariant, SlateLook> = {
  light: {
    base: hexRGB('#c1c4c4'),
    alt: hexRGB('#b2b7b9'),
    lam: hexRGB('#9ea3a6'),
    rust: hexRGB('#b48a62'),
    rustK: 0.3,
    step: 0.85
  },
  dark: {
    base: hexRGB('#25292e'),
    alt: hexRGB('#1d2125'),
    lam: hexRGB('#17191c'),
    rust: hexRGB('#2c2420'),
    rustK: 0.3,
    step: 1.3
  }
}

const TAU = Math.PI * 2
const fract = (x: number) => x - Math.floor(x)

interface SlateFields {
  h: Float32Array
  alb: Float32Array
}

/** Terraced height + albedo. `levels` sets how many cleavage sheets the
 *  fbm range is cut into. */
function slateFields(
  variant: SurfaceVariant,
  size: number,
  seed: number,
  mask?: Float32Array
): SlateFields {
  const S = size / 512
  const n = size * size
  const L = LOOKS[variant]
  const sd = mixSeed(seed, variant === 'light' ? 5 : 6, 0x51a7)
  const h = field(size)
  const alb = new Float32Array(n * 3)
  const c: RGB = [0, 0, 0]
  // The sheet field: stretched along the cleavage (x), roughened so the
  // step edges come out ragged rather than smooth contour lines.
  const sheet = lowField(size, 2, (u, v) =>
    fbm(u, v, { px: 2, py: 6, octaves: 4, gain: 0.5, seed: sd + 2 })
  )
  // Angular breaks: a piecewise-constant Voronoi offset drags each step
  // edge along polygon borders (straight runs, sharp corners), plus a
  // little fine roughness.
  const co: CellOut = { f1: 0, f2: 0, id: 0 }
  const rag = lowField(size, 1, (u, v) => {
    cells(u, v, 22, sd + 3, co)
    const a = co.id
    cells(u, v, 57, sd + 9, co)
    return (
      (a - 0.5) * 0.3 + (co.id - 0.5) * 0.1 + fbm(u, v, { px: 48, octaves: 1, seed: sd + 4 }) * 0.05
    )
  })
  const lamWarp = lowField(size, 4, (u, v) => fbm(u, v, { px: 3, octaves: 3, seed: sd + 4 }))
  const lamMask = lowField(size, 4, (u, v) => fbm(u, v, { px: 4, py: 2, octaves: 3, seed: sd + 5 }))
  const mot = lowField(size, 4, (u, v) => fbm(u, v, { px: 5, octaves: 4, seed: sd + 6 }))
  const rust = lowField(size, 4, (u, v) => {
    const w = fbm(u, v, { px: 2, octaves: 3, seed: sd + 7 })
    return fbm(u + 0.3 * w, v + 0.2 * w, { px: 3, octaves: 5, seed: sd + 8 })
  })
  const LEVELS = 5
  const riser = 0.08
  const levelShade = new Float32Array(64)
  for (let k = 0; k < 64; k++) {
    let x = Math.imul(k + 1, 0x9e3779b1) ^ sd
    x = Math.imul(x ^ (x >>> 15), 0x85ebca6b)
    levelShade[k] = ((x >>> 8) & 0xffff) / 65535
  }
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size
    for (let x = 0; x < size; x++, i++) {
      if (mask && !mask[i]) continue
      const u = (x + 0.5) / size
      // Quantised terraces with a soft riser at the top of each step.
      const q = (sheet[i] + 1) * 0.5 * LEVELS + rag[i]
      const lvl = Math.floor(q)
      const f = fract(q)
      const tread = lvl + smoothstep(1 - riser, 1, f)
      h[i] = tread * L.step * S + mot[i] * 0.6 * S
      // Each sheet its own faint shade.
      const ls = levelShade[(lvl + 32) & 63]
      c[0] = L.base[0]
      c[1] = L.base[1]
      c[2] = L.base[2]
      lerp3(c, L.alt, 0.3 * ls, c)
      const m = mot[i]
      const km = 1 + 0.025 * m
      c[0] *= km
      c[1] *= km
      c[2] *= km
      // Lamination: fine near-parallel lines, fading in and out.
      const lp = Math.sin(TAU * (2 * u + 64 * v) + 2.2 * lamWarp[i])
      const lam = smoothstep(0.72, 1, lp) * smoothstep(-0.1, 0.35, lamMask[i])
      lerp3(c, L.lam, 0.3 * lam, c)
      h[i] -= lam * 0.25 * S
      // Iron staining.
      const rs = smoothstep(0.25, 0.6, rust[i])
      if (rs > 0) lerp3(c, L.rust, L.rustK * rs, c)
      void u
      putRGB(alb, i, c[0], c[1], c[2])
    }
  }
  return { h, alb }
}

/** Tiny pyrite cubes with rusty halos (light only, a handful per tile). */
function pyrite(alb: Float32Array, h: Float32Array, size: number, seed: number): void {
  const S = size / 512
  const R = rng(mixSeed(seed, 0x9f17))
  const halo = field(size)
  const cube = field(size)
  const count = 2 + Math.floor(R() * 2)
  for (let k = 0; k < count; k++) {
    const cx = R() * size,
      cy = R() * size
    dimple(halo, size, cx, cy, (4 + R() * 4) * S, 1)
    const a = (1.2 + R() * 1.2) * S
    for (let y = Math.floor(cy - a); y <= Math.ceil(cy + a); y++)
      for (let x = Math.floor(cx - a); x <= Math.ceil(cx + a); x++) {
        const i = (((y % size) + size) % size) * size + (((x % size) + size) % size)
        const e = Math.max(Math.abs(x + 0.5 - cx), Math.abs(y + 0.5 - cy))
        cube[i] = Math.max(cube[i], clamp01(a - e + 0.5))
      }
  }
  const rustC = hexRGB('#a5774c')
  const goldC = hexRGB('#8a7a52')
  const c: RGB = [0, 0, 0]
  for (let i = 0; i < halo.length; i++) {
    if (!halo[i] && !cube[i]) continue
    const j = i * 3
    c[0] = alb[j]
    c[1] = alb[j + 1]
    c[2] = alb[j + 2]
    lerp3(c, rustC, 0.35 * halo[i], c)
    lerp3(c, goldC, cube[i], c)
    putRGB(alb, i, c[0], c[1], c[2])
    h[i] -= cube[i] * 0.8 * S
  }
}

function paintSlate(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const { h, alb } = slateFields(variant, size, seed)
  if (variant === 'light') pyrite(alb, h, size, seed)
  return shade({
    size,
    height: h,
    albedo: alb,
    bump: variant === 'light' ? 0.9 : 1.25,
    ambient: variant === 'light' ? 0.62 : 0.5,
    specular: variant === 'light' ? 0.03 : 0.05,
    shininess: 14
  })
}

const SLICE = 0.18

function paintSlateFrame(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const S = size / 512
  const B = Math.round(SLICE * size)
  const E = size - 2 * B
  const inset = frameInset(size)
  const mask = new Float32Array(size * size)
  for (let i = 0; i < mask.length; i++) mask[i] = inset[i] < B + 2 ? 1 : 0
  // The slate: a seamless tile of side E laid under the frame.
  const src = slateFields(variant, E, 11)
  const h = tileToFrame(src.h, E, size, B)
  const alb = tileToFrame(src.alb, E, size, B, 3)
  // Ledge edges: noise periodic over the edge strip (period E, offset B),
  // so every edge repeats along its length and the corners join it.
  const ledges = [B - 16 * S, B - 36 * S, B - 54 * S, B - 70 * S]
  const amp = [11, 10, 8, 6]
  const R = rng(0x5ea7)
  const seeds = ledges.map(() => Math.floor(R() * 1e6))
  const per = Math.max(2, Math.round(E / (64 * S)))
  const co: CellOut = { f1: 0, f2: 0, id: 0 }
  const dark = hexRGB(variant === 'light' ? '#7f878c' : '#131518')
  const c: RGB = [0, 0, 0]
  // Each ledge's edge offset: smooth wander + an angular Voronoi jog + a
  // little grit, on a coarse grid over the E-periodic strip space.
  const offs = ledges.map((_, k) =>
    tileToFrame(
      lowField(E, 2, (gu, gv) => {
        cells(gu, gv, per * 5, seeds[k] + 3, co)
        return (
          fbm(gu, gv, { px: per, octaves: 3, seed: seeds[k] }) * amp[k] +
          (co.id - 0.5) * 4.5 +
          fbm(gu, gv, { px: per * 8, octaves: 1, seed: seeds[k] + 7 }) * 1.2
        )
      }),
      E,
      size,
      B
    )
  )
  for (let i = 0; i < h.length; i++) {
    if (!mask[i]) continue
    const t = inset[i]
    let drop = 0
    let lower = 0
    for (let k = 0; k < ledges.length; k++) {
      const edge = ledges[k] + offs[k][i] * S
      const s = smoothstep(edge - 1.4 * S, edge + 1.4 * S, t)
      drop += 1 - s
      lower += 1 - s
    }
    // The outer lip: the slab's broken edge falls away.
    const lip = 1 - smoothstep(0, 6 * S, t)
    h[i] -= drop * 4 * S + lip * lip * 5 * S
    const j = i * 3
    c[0] = alb[j]
    c[1] = alb[j + 1]
    c[2] = alb[j + 2]
    // Lower sheets are freshly broken — darker, a touch bluer.
    lerp3(c, dark, clamp01(lower * 0.22 + lip * 0.3), c)
    putRGB(alb, i, c[0], c[1], c[2])
  }
  // Each riser shades the foot of the ledge below it.
  const cav = cavity(h, size, Math.max(1, Math.round(4 * S)))
  const occ = new Float32Array(h.length)
  for (let i = 0; i < occ.length; i++) occ[i] = 1 - clamp01((-cav[i] / S) * 0.09)
  return shade({
    size,
    height: h,
    albedo: alb,
    alpha: featherAlpha(inset, B - 12 * S, B),
    occlusion: occ,
    bump: variant === 'light' ? 1 : 1.3,
    ambient: variant === 'light' ? 0.5 : 0.38,
    specular: variant === 'light' ? 0.04 : 0.08,
    shininess: 14
  })
}

export const slate: SurfaceDef = {
  id: 'slate',
  icon: 'layers',
  tones: TONES,
  paint: paintSlate,
  frame: { slice: SLICE, paint: paintSlateFrame }
}
