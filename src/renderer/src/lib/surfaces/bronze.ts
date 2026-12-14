// Surface: bronze — polished warm bronze (light) and a heavily patinated
// ritual bronze (dark).
//
// A cast surface: broad undulation from the mould, scattered porosity with
// clusters of shrinkage pits, faint polishing hairlines. Colour follows the
// relief the way it does on real metal: high points are rubbed bright,
// cavities hold the patina — red-brown cuprite at the rims, blue-green
// verdigris pooling deepest — found with `cavity()`. The dark variant is
// mostly crust (olive-brown patina, granular verdigris patches) with only
// the high points worn through to dull metal.
//
// Frame: a 云雷纹 cloud-and-thunder band as on Shang / Zhou ritual vessels —
// pairs of squared (thunder) and rounded (cloud) spirals in low relief on a
// sunk ground between two raised ribs, the corners holding a nipple boss
// (乳钉). The patina pools in the ground; the lines and ribs are bright.
import { applyCut, blurWrap, cavity, fbm, field, hexRGB, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceTone, SurfaceVariant } from './core'
import {
  cells,
  clamp01,
  dimple,
  featherAlpha,
  frameInset,
  groove,
  lerp3,
  lowField,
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
    base: '#d3b277',
    ink: '#2c2114',
    relief: { shadow: 'rgba(70, 44, 14, 0.45)', light: 'rgba(255, 240, 200, 0.6)' }
  },
  dark: {
    base: '#2d2c23',
    ink: '#d2b67c',
    relief: { shadow: 'rgba(0, 0, 0, 0.65)', light: 'rgba(214, 184, 120, 0.2)' }
  }
}

interface BronzeLook {
  metal: RGB
  bright: RGB
  tarnish: RGB
  cuprite: RGB
  verdigris: RGB
  /** Overall patina amount (0 polished … 1 crusted). */
  patina: number
}

const LOOKS: Record<SurfaceVariant, BronzeLook> = {
  light: {
    metal: hexRGB('#d9b173'),
    bright: hexRGB('#f2d59b'),
    tarnish: hexRGB('#bd8f55'),
    cuprite: hexRGB('#9a5a38'),
    verdigris: hexRGB('#6e9a85'),
    patina: 0.25
  },
  dark: {
    metal: hexRGB('#4f4329'),
    bright: hexRGB('#6a5a37'),
    tarnish: hexRGB('#2c2b21'),
    cuprite: hexRGB('#3a2a21'),
    verdigris: hexRGB('#2c4339'),
    patina: 1
  }
}

interface BronzeBase {
  h: Float32Array
  /** Mottling −1…1 (tarnish / patina drift). */
  mot: Float32Array
  /** Verdigris crust patches 0…1 (dark variant mostly). */
  crust: Float32Array
  /** Crust colour override (the dark tile's muted verdigris). */
  verdigris?: RGB
  /** Polishing hairlines 0…1 (albedo only). */
  hair: Float32Array
}

/** `fine`: the dark TILE's crust — small-scale, granular and muted, a hint
 *  under the data rather than a pattern (the frame keeps the broad bloom). */
function bronzeBase(variant: SurfaceVariant, size: number, seed: number, fine = false): BronzeBase {
  const S = size / 512
  const area = S * S
  const sd = mixSeed(seed, variant === 'light' ? 7 : 8, 0xb20e)
  const R = rng(sd)
  const broad = lowField(size, 4, (u, v) => fbm(u, v, { px: 3, octaves: 4, seed: sd + 1 }))
  const mot = lowField(size, 4, (u, v) => {
    const w = fbm(u, v, { px: 2, octaves: 3, seed: sd + 2 })
    return fbm(u + 0.25 * w, v - 0.2 * w, { px: 4, octaves: 4, seed: sd + 3 })
  })
  const poreZone = lowField(size, 8, (u, v) => fbm(u, v, { px: 3, octaves: 2, seed: sd + 4 }))
  // Crust: broad drift broken up by finer blotches, so it reads as a
  // mottled bloom rather than camouflage patches.
  const crustF = lowField(size, 2, (u, v) => {
    const w = fbm(u, v, { px: 3, octaves: 3, seed: sd + 5 })
    if (fine)
      return (
        0.35 * fbm(u + 0.1 * w, v + 0.1 * w, { px: 7, octaves: 3, seed: sd + 6 }) +
        0.65 * fbm(u, v, { px: 20, octaves: 3, seed: sd + 9 })
      )
    return (
      0.6 * fbm(u + 0.2 * w, v + 0.2 * w, { px: 3, octaves: 3, seed: sd + 6 }) +
      0.5 * fbm(u, v, { px: 10, octaves: 3, seed: sd + 9 })
    )
  })
  const h = field(size)
  const cut = field(size)
  const hair = field(size)
  // Casting porosity: scattered pits, denser in shrinkage clusters.
  const pores = Math.round(700 * area)
  for (let k = 0; k < pores; k++) {
    const x = R() * size,
      y = R() * size
    const i = (Math.floor(y) % size) * size + (Math.floor(x) % size)
    if (R() > 0.08 + 0.92 * smoothstep(0, 0.4, poreZone[i])) continue
    const r = (0.7 + Math.pow(R(), 2.5) * 1.8) * S
    dimple(cut, size, x, y, r, r * 0.8)
  }
  // Polishing hairlines: short, shallow, in loose bundles.
  const bundles = Math.round(40 * area)
  for (let b = 0; b < bundles; b++) {
    const cx = R() * size,
      cy = R() * size
    const a = R() * Math.PI
    const dx = Math.cos(a),
      dy = Math.sin(a)
    const lines = 4 + Math.floor(R() * 6)
    for (let k = 0; k < lines; k++) {
      const o = (R() - 0.5) * 14 * S
      const L = (10 + R() * 26) * S
      const ox = cx - dy * o + (R() - 0.5) * 6 * S,
        oy = cy + dx * o + (R() - 0.5) * 6 * S
      groove(
        hair,
        size,
        ox - dx * L,
        oy - dy * L,
        ox + dx * L,
        oy + dy * L,
        1.3 * S,
        0.4 + 0.6 * R(),
        'bowl'
      )
    }
  }
  blurWrap(cut, size, Math.max(1, Math.round(S)), 1)
  const co: CellOut = { f1: 0, f2: 0, id: 0 }
  const crust = new Float32Array(size * size)
  const crustAmt = variant === 'dark' ? 1 : 0.3
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size
    for (let x = 0; x < size; x++, i++) {
      const u = (x + 0.5) / size
      h[i] = broad[i] * 1.4 * S
      // Crust patches, granular: built up of little nodules.
      const cm = smoothstep(fine ? 0.0 : -0.05, 0.45, crustF[i]) * crustAmt
      if (cm > 0) {
        cells(u, v, fine ? 230 : 140, sd + 7, co)
        const nod = 1 - clamp01(co.f1 * 1.4)
        h[i] += cm * (fine ? 0.12 + nod * 0.2 : 0.5 + nod * 0.7) * S
        // Fine crust is granular: the grains carry it, the gaps barely.
        crust[i] = fine ? cm * 0.6 * (0.3 + 0.7 * nod) : cm * (0.75 + 0.25 * nod)
      }
    }
  }
  applyCut(h, cut)
  return fine ? { h, mot, crust, hair, verdigris: hexRGB('#323f39') } : { h, mot, crust, hair }
}

/** Colour a bronze height field: bright high points, cuprite rims,
 *  verdigris pooled in the cavities, crust patches. Returns albedo +
 *  occlusion. `ground` (optional) marks sunk ground that collects extra
 *  patina (the frame's recessed band). */
function bronzeColour(
  variant: SurfaceVariant,
  size: number,
  b: BronzeBase,
  ground?: Float32Array,
  reflect = true
): { alb: Float32Array; occ: Float32Array } {
  const S = size / 512
  const L = LOOKS[variant]
  const n = size * size
  const fine = cavity(b.h, size, Math.max(1, Math.round(2 * S)))
  const wide = cavity(b.h, size, Math.max(2, Math.round(7 * S)))
  const alb = new Float32Array(n * 3)
  const occ = new Float32Array(n)
  const c: RGB = [0, 0, 0]
  const dark = variant === 'dark'
  // Polished metal reads by what it reflects: the broad undulation turns
  // each patch toward a brighter or darker part of the room — soft bands of
  // light and shade following the form (a fake environment lookup on the
  // smoothed normal).
  const refl = new Float32Array(n)
  if (reflect) {
    const env = blurWrap(Float32Array.from(b.h), size, Math.max(4, Math.round(18 * S)), 2)
    let rms = 0
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        const dx = env[y * size + ((x + 1) % size)] - env[y * size + ((x - 1 + size) % size)]
        const dy = env[((y + 1) % size) * size + x] - env[((y - 1 + size) % size) * size + x]
        const k = -0.7 * dx - 0.5 * dy
        refl[i] = k
        rms += k * k
      }
    // Normalised by the slope spread, so the bands are the same at any size.
    const kr = 1.1 / (Math.sqrt(rms / n) || 1)
    for (let i = 0; i < n; i++) refl[i] = Math.sin(refl[i] * kr) // a window, a wall, a window…
  }
  for (let i = 0; i < n; i++) {
    const m = b.mot[i]
    const cf = fine[i] / S,
      cw = wide[i] / S
    const g = ground ? ground[i] : 0
    if (dark) {
      // Crusted: olive-brown patina everywhere, cuprite blooms, verdigris
      // crust; only rubbed high points show metal.
      c[0] = L.tarnish[0]
      c[1] = L.tarnish[1]
      c[2] = L.tarnish[2]
      lerp3(c, L.cuprite, 0.5 * smoothstep(0.1, 0.5, m), c)
      lerp3(c, b.verdigris || L.verdigris, Math.min(1, b.crust[i] * 0.85 + g * 0.6), c)
      lerp3(
        c,
        L.metal,
        smoothstep(0.25, 0.9, cw + 0.35 * cf + 0.3 * refl[i]) * (1 - b.crust[i]) * (1 - g),
        c
      )
      lerp3(c, L.bright, 0.5 * smoothstep(0.6, 1.4, cw + cf) * (1 - b.crust[i]) * (1 - g), c)
    } else {
      // Polished: warm metal with tarnish drift; patina only in hollows.
      c[0] = L.metal[0]
      c[1] = L.metal[1]
      c[2] = L.metal[2]
      lerp3(c, L.tarnish, 0.45 * smoothstep(-0.1, 0.5, m), c)
      lerp3(c, L.bright, 0.55 * smoothstep(0.08, 0.7, cw + 0.5 * cf) * (1 - g), c)
      const rf = refl[i] * (1 - g)
      if (rf > 0) lerp3(c, L.bright, 0.4 * rf, c)
      else lerp3(c, L.tarnish, -0.4 * rf, c)
      lerp3(c, L.bright, 0.35 * b.hair[i] * (1 - g), c)
      const hollow = smoothstep(0.05, 0.5, -cf) + g * (0.55 + 0.45 * smoothstep(-0.3, 0.5, m))
      lerp3(c, L.cuprite, 0.55 * Math.min(1, hollow) * smoothstep(-0.4, 0.4, -m), c)
      lerp3(
        c,
        L.verdigris,
        0.85 * Math.min(1, smoothstep(0.3, 1.1, -cf) + g * smoothstep(-0.2, 0.4, m)),
        c
      )
      lerp3(c, L.verdigris, 0.6 * b.crust[i] * smoothstep(0.0, 0.5, -cw), c)
    }
    putRGB(alb, i, c[0], c[1], c[2])
    occ[i] = 1 - clamp01(-cf * (dark ? 0.12 : 0.08))
  }
  return { alb, occ }
}

function paintBronze(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const b = bronzeBase(variant, size, seed, variant === 'dark')
  const { alb, occ } = bronzeColour(variant, size, b)
  return shade({
    size,
    height: b.h,
    albedo: alb,
    occlusion: occ,
    bump: variant === 'light' ? 0.8 : 0.9,
    ambient: 0.6,
    specular: variant === 'light' ? 0.16 : 0.05,
    shininess: 28
  })
}

const SLICE = 0.19

/** Round the corners of a polyline ([x, y, …], grid units) with arcs of
 *  radius r — the cloud (云) spirals are the thunder (雷) ones, softened. */
function fillet(pts: number[], r: number): number[] {
  const out: number[] = [pts[0], pts[1]]
  for (let k = 2; k + 2 < pts.length; k += 2) {
    const px = pts[k - 2],
      py = pts[k - 1],
      x = pts[k],
      y = pts[k + 1],
      nx = pts[k + 2],
      ny = pts[k + 3]
    const l0 = Math.hypot(x - px, y - py),
      l1 = Math.hypot(nx - x, ny - y)
    const rr = Math.min(r, l0 / 2, l1 / 2)
    const ax = x + ((px - x) / l0) * rr,
      ay = y + ((py - y) / l0) * rr
    const bx = x + ((nx - x) / l1) * rr,
      by = y + ((ny - y) / l1) * rr
    // Quadratic Bézier through the corner, 5 steps.
    for (let q = 0; q <= 5; q++) {
      const t = q / 5
      const a = (1 - t) * (1 - t),
        m = 2 * t * (1 - t),
        z = t * t
      out.push(a * ax + m * x + z * bx, a * ay + m * y + z * by)
    }
  }
  out.push(pts[pts.length - 2], pts[pts.length - 1])
  return out
}

function paintBronzeFrame(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const S = size / 512
  const B = Math.round(SLICE * size)
  const E = size - 2 * B
  const n = Math.max(1, Math.round(E / (106 * S)))
  const P = E / n
  const g = P / 10
  const r2 = B - g / 2
  const r1 = r2 - 6 * g
  const inset = frameInset(size)
  const base = bronzeBase(variant, E, 9)
  const h = tileToFrame(base.h, E, size, B)
  const fb: BronzeBase = {
    h,
    mot: tileToFrame(base.mot, E, size, B),
    crust: tileToFrame(base.crust, E, size, B),
    hair: tileToFrame(base.hair, E, size, B)
  }
  // Raised work = a LINE field (1 on the raised lines); the band ground
  // between the ribs is sunk, the lines stand at the original surface.
  const line = field(size)
  const wL = 0.42 * g
  // One spiral, 4 × 4 grid units, entering at its bottom-left corner.
  const SPIRAL = [0, 4, 0, 0, 4, 0, 4, 4, 1, 4, 1, 1, 3, 1, 3, 3, 2, 3, 2, 2]
  const top = r1 + g
  const sMin = r2 - B,
    sMax = E + B - r2
  for (let k = -1; k <= n; k++) {
    const s0 = k * P
    // Thunder: squared spiral; cloud: its mirror, rounded.
    const thunder: number[] = [],
      cloud: number[] = []
    for (let q = 0; q < SPIRAL.length; q += 2) {
      thunder.push(s0 + SPIRAL[q] * g, top + SPIRAL[q + 1] * g)
      cloud.push(s0 + (9 - SPIRAL[q]) * g, top + SPIRAL[q + 1] * g)
    }
    stampBand(line, size, B, thunder, sMin, sMax, wL, 1, 'u')
    stampBand(line, size, B, fillet(cloud, 0.7 * g), sMin, sMax, wL, 1, 'u')
    // The pair is joined to the next along the bottom.
    stampBand(
      line,
      size,
      B,
      [s0 + 9 * g, top + 4 * g, s0 + 10 * g, top + 4 * g],
      sMin,
      sMax,
      wL,
      1,
      'u'
    )
  }
  // Ribs: rib 1 a closed ring, rib 2 lines crossing in the corners.
  const rib = field(size)
  const wR = 0.8 * g
  for (const sg of squareSegs(r1, size - r1))
    stampAA(rib, size, sg[0], sg[1], sg[2], sg[3], wR, 1, 'u')
  stampAA(rib, size, r1, r2, size - r1, r2, wR, 1, 'u')
  stampAA(rib, size, r1, size - r2, size - r1, size - r2, wR, 1, 'u')
  stampAA(rib, size, r2, r1, r2, size - r1, wR, 1, 'u')
  stampAA(rib, size, size - r2, r1, size - r2, size - r1, wR, 1, 'u')
  // Corner cartouche: a squared ring around a nipple boss.
  stampCorners(line, size, squareSegs(r1 + 1.1 * g, r2 - 1.1 * g), wL, 1, 'u')
  const mid = (r1 + r2) / 2
  const bossR = 1.55 * g
  const boss = field(size)
  for (let m = 0; m < 4; m++) {
    const cx = m & 1 ? size - mid : mid,
      cy = m & 2 ? size - mid : mid
    dimple(boss, size, cx, cy, bossR, 1)
  }
  const ground = new Float32Array(size * size)
  const gd = 2.6 * S
  for (let i = 0; i < h.length; i++) {
    const t = inset[i]
    // Band ground: between the ribs (and inside the corner cartouches).
    const inBand =
      smoothstep(r1 - 0.2 * g, r1 + 0.6 * g, t) * (1 - smoothstep(r2 - 0.6 * g, r2 + 0.2 * g, t))
    const x = i % size,
      y = (i - x) / size
    const cx = Math.min(x + 0.5, size - x - 0.5),
      cy = Math.min(y + 0.5, size - y - 0.5)
    const inCorner =
      smoothstep(r1 - 0.2 * g, r1 + 0.6 * g, cx) *
      (1 - smoothstep(r2 - 0.6 * g, r2 + 0.2 * g, cx)) *
      smoothstep(r1 - 0.2 * g, r1 + 0.6 * g, cy) *
      (1 - smoothstep(r2 - 0.6 * g, r2 + 0.2 * g, cy))
    const sunk = Math.max(inBand, inCorner) * (1 - Math.max(line[i], boss[i] > 0 ? 1 : 0))
    ground[i] = sunk
    h[i] -= sunk * gd
    h[i] += line[i] * 0.6 * S + rib[i] * 3.2 * S + boss[i] * 6 * S
    // The cast lip rounds away at the outer edge.
    const lip = 1 - smoothstep(0, 9 * S, t)
    h[i] -= lip * lip * 6 * S
  }
  // (No fake reflection here: the relief and the specular carry the metal.)
  const { alb, occ } = bronzeColour(variant, size, fb, ground, false)
  return shade({
    size,
    height: h,
    albedo: alb,
    occlusion: occ,
    alpha: featherAlpha(inset, r2 + 0.5 * g, B),
    bump: 1,
    ambient: 0.5,
    specular: variant === 'light' ? 0.3 : 0.12,
    shininess: 26
  })
}

export const bronze: SurfaceDef = {
  id: 'bronze',
  icon: 'bell',
  tones: TONES,
  paint: paintBronze,
  frame: { slice: SLICE, paint: paintBronzeFrame }
}
