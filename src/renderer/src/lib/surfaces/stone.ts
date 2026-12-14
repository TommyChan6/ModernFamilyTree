// Surface: stone — a pale limestone stele (light) and a black basalt /
// granite stele (dark), the stone of the Forest of Steles.
//
// Light: a bush-hammered face — thousands of blows of a toothed hammer, each
// a small grid of pits — crossed by patches of claw-chisel drag (groups of
// parallel tooth-scratches at varying angles), a faint mineral speckle,
// hairline calcite veins and gentle weathering stains (warm ochre where water
// sat, grey where it ran). Dark: honed basalt — a fine crystal mosaic, sparse
// pale feldspar / quartz flecks and scattered gas vesicles.
//
// Frame: the stele's incised border band — two V-cut rules enclosing a
// running key-fret (回纹 / meander) cut as one continuous line, every groove
// with one wall catching the raking light and one in shadow; the corners are
// square cartouches holding a 回 with a sunk pyramid at its heart. On black
// stone the fresh cuts are pale, as on a real inscribed stele.
import { applyCut, blurWrap, cavity, fbm, field, hexRGB, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceTone, SurfaceVariant } from './core'
import {
  cells,
  clamp01,
  dimple,
  featherAlpha,
  groove,
  lowField,
  frameInset,
  lerp3,
  mixSeed,
  putRGB,
  smoothstep,
  squareSegs,
  stampAA,
  stampBand,
  stampCorners,
  tileToFrame
} from './_mineral'
import type { CellOut } from './_mineral'

const TONES: Record<SurfaceVariant, SurfaceTone> = {
  light: {
    base: '#d3ccbf',
    ink: '#2b2722',
    relief: { shadow: 'rgba(60, 48, 32, 0.42)', light: 'rgba(255, 252, 244, 0.6)' }
  },
  dark: {
    base: '#2b2c2e',
    ink: '#d4d1ca',
    relief: { shadow: 'rgba(0, 0, 0, 0.65)', light: 'rgba(214, 210, 200, 0.22)' }
  }
}

interface StoneFields {
  h: Float32Array
  alb: Float32Array
  occ: Float32Array
}

/** Height (px), albedo and occlusion of the stone face. `mask` (optional)
 *  limits the per-pixel noise to where it is non-zero (frames). `finish`
 *  scales the tooling (bush hammer / claw) — a dressed border is finer. */
function stoneFields(
  variant: SurfaceVariant,
  size: number,
  seed: number,
  mask?: Float32Array,
  finish = 1
): StoneFields {
  const S = size / 512
  const n = size * size
  const R = rng(mixSeed(seed, variant === 'light' ? 1 : 2, 0x570e))
  const cut = field(size)
  const h = field(size)
  const alb = new Float32Array(n * 3)
  const area = S * S
  const cutAlb = field(size) // albedo-only marks (fresh tooling is paler)
  const grains = field(size) // albedo-only: dark mineral grains (+) and glints (−)

  if (variant === 'light') {
    // Bush hammer: each blow = a small grid of teeth, rotated, some teeth
    // missing, some biting deeper.
    const blows = Math.round(1900 * area * finish)
    for (let b = 0; b < blows; b++) {
      const cx = R() * size,
        cy = R() * size
      const a = R() * Math.PI * 0.5
      const ca = Math.cos(a),
        sa = Math.sin(a)
      const teeth = R() < 0.6 ? 3 : 4
      const sp = 2.8 * S
      const d0 = (0.6 + 0.8 * R()) * S * finish
      for (let j = 0; j < teeth; j++)
        for (let i = 0; i < teeth; i++) {
          if (R() < 0.3) continue
          const ox = (i - (teeth - 1) / 2) * sp + (R() - 0.5) * 0.6 * S
          const oy = (j - (teeth - 1) / 2) * sp + (R() - 0.5) * 0.6 * S
          dimple(
            cut,
            size,
            cx + ox * ca - oy * sa,
            cy + ox * sa + oy * ca,
            (0.85 + 0.5 * R()) * S,
            d0 * (0.6 + 0.7 * R())
          )
        }
    }
    // Claw-chisel drag: patches of parallel tooth scratches, each patch at
    // its own angle, strokes overlapping along the drag direction.
    const patches = Math.round(26 * area * finish)
    for (let p = 0; p < patches; p++) {
      const cx = R() * size,
        cy = R() * size
      const th = R() * Math.PI
      const dx = Math.cos(th),
        dy = Math.sin(th)
      const nx = -dy,
        ny = dx
      const strokes = 3 + Math.floor(R() * 4)
      const L = (16 + R() * 22) * S
      const teeth = 4 + Math.floor(R() * 3)
      const sp = (2.6 + R() * 0.8) * S
      const dep = (0.45 + 0.45 * R()) * S * finish
      for (let k = 0; k < strokes; k++) {
        const along = (k - (strokes - 1) / 2) * L * 0.55
        const side = (R() - 0.5) * sp * 2.5
        const bx = cx + dx * along + nx * side,
          by = cy + dy * along + ny * side
        const dk = dep * (0.6 + 0.5 * R())
        for (let t = 0; t < teeth; t++) {
          const off = (t - (teeth - 1) / 2) * sp
          const l0 = (0.5 + (R() - 0.5) * 0.3) * L,
            l1 = (0.5 + (R() - 0.5) * 0.3) * L
          const x0 = bx + nx * off - dx * l0,
            y0 = by + ny * off - dy * l0
          const x1 = bx + nx * off + dx * l1,
            y1 = by + ny * off + dy * l1
          groove(cut, size, x0, y0, x1, y1, 2 * S, dk * (0.7 + 0.5 * R()), 'bowl')
          groove(cutAlb, size, x0, y0, x1, y1, 1.3 * S, 1, 'u')
        }
      }
    }
    // Mineral speckle: sparse round dark grains (iron, glauconite) and a
    // few sparry calcite glints.
    const nGrain = Math.round(2200 * area)
    for (let k = 0; k < nGrain; k++) {
      const r = (0.5 + Math.pow(R(), 3) * 1.3) * S
      dimple(grains, size, R() * size, R() * size, r, 0.35 + 0.65 * R())
    }
    const nGlint = Math.round(500 * area)
    const glint = field(size)
    for (let k = 0; k < nGlint; k++)
      dimple(glint, size, R() * size, R() * size, (0.6 + 0.6 * R()) * S, 1)
    for (let i = 0; i < n; i++) grains[i] -= glint[i] * 0.7
  } else {
    // Gas vesicles: scattered round pits, deep for their size.
    const ves = Math.round(520 * area)
    for (let k = 0; k < ves; k++) {
      const r = (0.5 + Math.pow(R(), 2.2) * 2.2) * S
      dimple(cut, size, R() * size, R() * size, r, r * 0.9)
    }
    // Phenocrysts: small pale feldspar / quartz flecks — some stubby laths,
    // some irregular grains (two or three overlapping blobs), faint to clear.
    const flecks = Math.round(230 * area)
    for (let k = 0; k < flecks; k++) {
      const cx = R() * size,
        cy = R() * size
      const op = 0.25 + 0.75 * Math.pow(R(), 1.5)
      if (R() < 0.45) {
        const a = R() * Math.PI
        const L = (0.4 + R() * 1.8) * S
        const ex = Math.cos(a) * L,
          ey = Math.sin(a) * L
        groove(grains, size, cx - ex, cy - ey, cx + ex, cy + ey, (1.8 + 1.2 * R()) * S, op, 'u')
      } else {
        const parts = 1 + Math.floor(R() * 3)
        for (let q = 0; q < parts; q++)
          dimple(
            grains,
            size,
            cx + (R() - 0.5) * 2.4 * S,
            cy + (R() - 0.5) * 2.4 * S,
            (0.9 + R() * 1.1) * S,
            op
          )
      }
    }
    // …and a few amygdales: old gas bubbles filled with pale zeolite.
    const amyg = Math.round(22 * area)
    for (let k = 0; k < amyg; k++)
      dimple(grains, size, R() * size, R() * size, (1.2 + 1.3 * R()) * S, 0.8)
  }

  const sd = mixSeed(seed, 0x2b)
  const w: CellOut = { f1: 0, f2: 0, id: 0 }
  const c: RGB = [0, 0, 0]
  if (variant === 'light') {
    const base = hexRGB('#d8d1c4')
    const warm = hexRGB('#cbb999')
    const grey = hexRGB('#bebcb7')
    const speckD = hexRGB('#8f877a')
    const calcite = hexRGB('#e9e5dc')
    // Low-frequency fields on a coarse grid: undulation, mottling, stains
    // (domain-warped) and the warped noise whose zero-crossings are veins.
    const broad = lowField(size, 4, (u, v) => fbm(u, v, { px: 4, octaves: 4, seed: sd }))
    const mot = lowField(size, 4, (u, v) => fbm(u, v, { px: 6, octaves: 3, seed: sd + 3 }))
    const stain = lowField(size, 4, (u, v) => {
      const wx = fbm(u, v, { px: 2, octaves: 3, seed: sd + 5 })
      const wy = fbm(u, v, { px: 2, octaves: 3, seed: sd + 6 })
      return fbm(u + 0.3 * wx, v + 0.3 * wy, { px: 4, octaves: 4, seed: sd + 7 })
    })
    const vein = lowField(size, 2, (u, v) => {
      const wx = fbm(u, v, { px: 3, octaves: 2, seed: sd + 8 })
      return fbm(u + 0.15 * wx, v + 0.1 * wx, { px: 3, py: 5, octaves: 4, seed: sd + 11 })
    })
    const veinMask = lowField(size, 8, (u, v) => fbm(u, v, { px: 2, octaves: 2, seed: sd + 12 }))
    for (let i = 0; i < n; i++) {
      if (mask && !mask[i]) continue
      // The worked face is never dead flat.
      h[i] = broad[i] * 1.8 * S
      const m = mot[i],
        st = stain[i]
      c[0] = base[0] * (1 + 0.03 * m)
      c[1] = base[1] * (1 + 0.03 * m)
      c[2] = base[2] * (1 + 0.032 * m)
      // Weathering: warm where water stood, grey where it ran.
      lerp3(c, warm, 0.24 * smoothstep(0.1, 0.55, st), c)
      lerp3(c, grey, 0.25 * smoothstep(0.12, 0.55, -st), c)
      // Hairline calcite veins — only where the bed carries them.
      const vm = smoothstep(0.05, 0.35, veinMask[i])
      if (vm > 0) lerp3(c, calcite, 0.32 * vm * (1 - smoothstep(0.0, 0.01, Math.abs(vein[i]))), c)
      // Mineral speckle.
      const gr = grains[i]
      if (gr > 0) lerp3(c, speckD, 0.55 * gr, c)
      else if (gr < 0) lerp3(c, calcite, -0.6 * gr, c)
      // Fresh claw scratches read a touch paler (crushed crystals).
      const ca = cutAlb[i]
      if (ca > 0) lerp3(c, calcite, 0.22 * ca, c)
      putRGB(alb, i, c[0], c[1], c[2])
    }
  } else {
    const base = hexRGB('#2c2d2f')
    const fleck = hexRGB('#747069')
    const deep = hexRGB('#1f2022')
    const olive = hexRGB('#2a2d27')
    const broad = lowField(size, 4, (u, v) => fbm(u, v, { px: 4, octaves: 4, seed: sd }))
    for (let y = 0, i = 0; y < size; y++) {
      const v = (y + 0.5) / size
      for (let x = 0; x < size; x++, i++) {
        if (mask && !mask[i]) continue
        const u = (x + 0.5) / size
        h[i] = broad[i] * 1.2 * S
        // Groundmass: a fine crystal mosaic, each grain its own shade, a
        // few olive-dark olivine grains.
        cells(u, v, 170, sd + 21, w)
        const k = 1 + (w.id - 0.5) * 0.12 + 0.05 * broad[i]
        c[0] = base[0] * k
        c[1] = base[1] * k
        c[2] = base[2] * k * 1.01
        if (w.id < 0.06)
          lerp3(c, w.id < 0.03 ? deep : olive, 0.8 * smoothstep(0.02, 0.1, w.f2 - w.f1), c)
        // Grain boundaries are hairline dark.
        lerp3(c, deep, 0.2 * (1 - smoothstep(0.0, 0.05, w.f2 - w.f1)), c)
        h[i] += (w.id - 0.5) * 0.12 * S
        // Pale phenocrysts and amygdales.
        const gr = grains[i]
        if (gr > 0) lerp3(c, fleck, 0.8 * Math.min(1, gr * 1.6), c)
        putRGB(alb, i, c[0], c[1], c[2])
      }
    }
  }
  // Tool marks are a few px across: pre-filter them at a radius that scales
  // with the tile, so every resolution resolves them alike (unfiltered, a
  // 1024 tile resolves the pit rims a 512 tile cannot and shades twice as
  // busy).
  blurWrap(cut, size, Math.max(1, Math.round(1.25 * S)), 1)
  applyCut(h, cut)
  // Occlusion: pits and scratches hold shadow and grime.
  const cav = cavity(h, size, Math.max(1, Math.round(2 * S)))
  const occ = new Float32Array(n)
  const kOcc = variant === 'light' ? 0.09 : 0.14
  for (let i = 0; i < n; i++) occ[i] = 1 - clamp01((-cav[i] / S) * kOcc)
  if (variant === 'dark')
    for (let i = 0; i < n; i++) {
      // Vesicles are glassy-dark inside.
      const d = clamp01(cut[i] / (1.2 * S))
      const j = i * 3
      const k = 1 - 0.45 * d
      alb[j] *= k
      alb[j + 1] *= k
      alb[j + 2] *= k
    }
  return { h, alb, occ }
}

function paintStone(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const { h, alb, occ } = stoneFields(variant, size, seed)
  return shade({
    size,
    height: h,
    albedo: alb,
    occlusion: occ,
    bump: variant === 'light' ? 0.75 : 0.8,
    ambient: variant === 'light' ? 0.62 : 0.6,
    specular: variant === 'dark' ? 0.025 : 0,
    shininess: 30
  })
}

const SLICE = 0.19

function paintStoneFrame(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const S = size / 512
  const B = Math.round(SLICE * size)
  const E = size - 2 * B
  const n = Math.max(2, Math.round(E / (53 * S)))
  const P = E / n
  const g = P / 4
  // Rule 2 sits half a grid step outside the edge strip so the key's rail
  // stub meets it; rule 1 is five grid steps further out (gap · key · gap).
  const r2 = B - g / 2
  const r1 = r2 - 5 * g
  const inset = frameInset(size)
  // The stone itself: a seamless tile of side E laid under the frame, so
  // each edge strip repeats without a seam.
  const src = stoneFields(variant, E, 7, undefined, variant === 'light' ? 0.55 : 1)
  const h = tileToFrame(src.h, E, size, B)
  const alb = tileToFrame(src.alb, E, size, B, 3)

  const cut = field(size)
  const wR = 0.5 * g,
    dR = 0.36 * g,
    wM = 0.42 * g,
    dM = 0.3 * g
  // Rule 1: a closed ring. Rule 2: full lines that cross in the corners,
  // closing the corner cartouches.
  for (const s of squareSegs(r1, size - r1)) stampAA(cut, size, s[0], s[1], s[2], s[3], wR, dR)
  stampAA(cut, size, r1, r2, size - r1, r2, wR, dR)
  stampAA(cut, size, r1, size - r2, size - r1, size - r2, wR, dR)
  stampAA(cut, size, r2, r1, r2, size - r1, wR, dR)
  stampAA(cut, size, size - r2, r1, size - r2, size - r1, wR, dR)
  // The running key, one continuous line: 4 × 3 grid units per period.
  const KEY = [0, 3, 0, 0, 3, 0, 3, 2, 2, 2, 2, 1, 1, 1, 1, 3]
  const pts: number[] = []
  const top = r1 + g
  for (let k = -1; k <= n; k++)
    for (let q = 0; q < KEY.length; q += 2) pts.push(k * P + KEY[q] * g, top + KEY[q + 1] * g)
  stampBand(cut, size, B, pts, r2 - B, E + B - r2, wM, dM)
  // Corner cartouches: a 回 — a square with a sunk pyramid at its heart.
  stampCorners(cut, size, squareSegs(r1 + g, r2 - g), wM, dM)
  const mid = (r1 + r2) / 2
  stampCorners(cut, size, [[mid, mid, mid, mid]], 1.15 * g, 0.34 * g)

  // Weathering, on E-periodic fields so every edge still repeats: patches
  // where the carving has worn shallower, small chips knocked out of the
  // groove lips, and an outer arris that rounds away unevenly.
  const co: CellOut = { f1: 0, f2: 0, id: 0 }
  const wear = tileToFrame(
    lowField(E, 2, (u, v) =>
      smoothstep(-0.05, 0.45, fbm(u, v, { px: 3, octaves: 4, seed: 0x3a1 }))
    ),
    E,
    size,
    B
  )
  const chips = tileToFrame(
    lowField(E, 1, (u, v) => {
      cells(u, v, 70, 0x5c1, co)
      return co.id > 0.72 ? 1 - smoothstep(0.08, 0.3, co.f1) : 0
    }),
    E,
    size,
    B
  )
  for (let i = 0; i < h.length; i++) {
    let k = cut[i]
    if (k > 0) {
      if (k < 0.55 * dM && chips[i] > 0) k = Math.max(k, chips[i] * 0.6 * dM)
      cut[i] = k * (1 - 0.25 * wear[i])
    }
    const t = inset[i]
    if (t > 14 * S) continue
    const w = (7 + 5 * wear[i]) * S
    const a = 1 - smoothstep(0, w, t)
    h[i] -= a * a * 6 * S
  }
  // Fresh cuts: on black stone pale (unpolished crystal), on limestone a
  // little grime in the groove bottoms.
  const pale = hexRGB('#8e8b85')
  const grime = hexRGB('#a69c8b')
  const c: RGB = [0, 0, 0]
  for (let i = 0; i < cut.length; i++) {
    const k = cut[i]
    if (k <= 0) continue
    const j = i * 3
    c[0] = alb[j]
    c[1] = alb[j + 1]
    c[2] = alb[j + 2]
    const f = clamp01(k / (0.18 * g))
    if (variant === 'dark') lerp3(c, pale, 0.62 * f, c)
    else lerp3(c, grime, 0.35 * f * f, c)
    putRGB(alb, i, c[0], c[1], c[2])
  }
  applyCut(h, cut)
  const cav = cavity(h, size, Math.max(1, Math.round(3 * S)))
  const occ = new Float32Array(h.length)
  for (let i = 0; i < occ.length; i++) occ[i] = 1 - clamp01((-cav[i] / S) * 0.07)
  const alpha = featherAlpha(inset, r2 + 0.45 * g, B)
  return shade({
    size,
    height: h,
    albedo: alb,
    occlusion: occ,
    alpha,
    bump: 1,
    ambient: variant === 'light' ? 0.55 : 0.4,
    specular: variant === 'dark' ? 0.06 : 0,
    shininess: 40
  })
}

export const stone: SurfaceDef = {
  id: 'stone',
  icon: 'landmark',
  tones: TONES,
  paint: paintStone,
  frame: { slice: SLICE, paint: paintStoneFrame }
}
