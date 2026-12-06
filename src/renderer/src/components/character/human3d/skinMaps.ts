// Pure data behind the skin + eye shaders (no THREE / DOM, so it is testable):
//
//  * buildSkinLut — Penner's pre-integrated skin diffusion: for a surface of
//    radius r lit at angle θ, the diffuse light after scattering through skin
//    with d'Eon & Luebke's six-Gaussian diffusion profile (per RGB channel —
//    red travels furthest). One lookup per channel replaces Lambert, giving the
//    soft, red-tinged terminator real skin has, strongest where the surface is
//    tightly curved (nose, lips, ears) and nearly Lambertian on flat cheeks.
//  * buildPoreMap — a tileable micro-relief "derivative map" (slopes, not
//    heights: the shader turns them into a bumped normal without tangents and
//    mip-filters them cleanly, so pores never shimmer): pores, the polygonal
//    furrow network of the epidermis and fine grain, plus a cavity channel.
//  * fitLidCurves — the eyelid aperture as two parabolas in the eye's frame,
//    fitted to the skin vertices that hug the eyeball; the eye shader shades
//    the ball under the upper lid and lays the tear line along the lower one.
//
// Tests: tests/human3dSkin.test.js

// ── Pre-integrated skin diffusion ───────────────────────────────────────────

/**
 * d'Eon & Luebke (GPU Gems 3, ch. 14) skin diffusion profile: Gaussian
 * variances (mm²) and their RGB weights.
 */
export const SKIN_PROFILE: { v: number; rgb: [number, number, number] }[] = [
  { v: 0.0064, rgb: [0.233, 0.455, 0.649] },
  { v: 0.0484, rgb: [0.1, 0.336, 0.344] },
  { v: 0.187, rgb: [0.118, 0.198, 0.0] },
  { v: 0.567, rgb: [0.113, 0.007, 0.007] },
  { v: 1.99, rgb: [0.358, 0.004, 0.0] },
  { v: 7.41, rgb: [0.078, 0.0, 0.0] }
]

/**
 * Diffusion profile R(d) per channel at distance d (mm), as the 1D marginal
 * of each Gaussian (the ring integral below runs along one cross-section).
 */
export function skinProfile(d: number, out: number[] = [0, 0, 0]) {
  out[0] = out[1] = out[2] = 0
  for (const g of SKIN_PROFILE) {
    const k = Math.exp((-d * d) / (2 * g.v)) / Math.sqrt(2 * Math.PI * g.v)
    out[0] += g.rgb[0] * k
    out[1] += g.rgb[1] * k
    out[2] += g.rgb[2] * k
  }
  return out
}

/**
 * Penner's integral: diffuse response of a ring of radius `radiusMm` lit at
 * angle `theta` (0 = facing the light), per channel, normalised so a flat
 * surface (huge radius) gives Lambert's max(cos θ, 0).
 */
export function skinDiffusion(theta: number, radiusMm: number, steps = 256): number[] {
  const num = [0, 0, 0]
  const den = [0, 0, 0]
  const R = [0, 0, 0]
  const dx = (2 * Math.PI) / steps
  for (let i = 0; i < steps; i++) {
    const x = -Math.PI + (i + 0.5) * dx
    const d = Math.abs(2 * radiusMm * Math.sin(x / 2))
    skinProfile(d, R)
    const c = Math.max(0, Math.cos(theta + x))
    for (let k = 0; k < 3; k++) {
      num[k] += c * R[k]
      den[k] += R[k]
    }
  }
  return num.map((n, k) => (den[k] > 0 ? n / den[k] : Math.max(0, Math.cos(theta))))
}

/** LUT row → surface curvature (1/mm): v = sqrt(curvature / LUT_MAX_CURVATURE). */
export const LUT_MAX_CURVATURE = 0.5

/**
 * The pre-integrated LUT, RGBA float, `size`² texels: u = N·L * 0.5 + 0.5 (at
 * texel centres), v = sqrt(curvature / LUT_MAX_CURVATURE). Row 0 is flat skin
 * (Lambert).
 */
export function buildSkinLut(size = 64): Float32Array {
  const out = new Float32Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    const v = j / (size - 1)
    const curv = v * v * LUT_MAX_CURVATURE
    const radius = curv > 1e-6 ? 1 / curv : 1e6
    for (let i = 0; i < size; i++) {
      const ndl = (i / (size - 1)) * 2 - 1
      const theta = Math.acos(Math.max(-1, Math.min(1, ndl)))
      const d =
        radius > 1e5
          ? [Math.max(0, ndl), Math.max(0, ndl), Math.max(0, ndl)]
          : skinDiffusion(theta, radius, 192)
      const o = (j * size + i) * 4
      out[o] = d[0]
      out[o + 1] = d[1]
      out[o + 2] = d[2]
      out[o + 3] = 1
    }
  }
  return out
}

// ── Skin tone → albedo ──────────────────────────────────────────────────────

/** Linear-RGB saturation ((max − min) / max) where taming starts. */
export const TONE_SAT_KNEE = 0.62

/**
 * A plausible skin albedo from a picked tone (linear RGB in, linear out).
 * Measured skin never exceeds ≈ 0.7 linear saturation; older palettes (and
 * free picks) went to 0.85, which renders orange. Above the knee the
 * saturation is compressed softly toward that limit, keeping hue and the
 * brightest channel — so a fantasy blue stays blue, only calmer.
 */
export function tameSkinTone(rgb: [number, number, number]): [number, number, number] {
  const mx = Math.max(rgb[0], rgb[1], rgb[2])
  const mn = Math.min(rgb[0], rgb[1], rgb[2])
  if (mx <= 1e-6) return [rgb[0], rgb[1], rgb[2]]
  const sat = (mx - mn) / mx
  if (sat <= TONE_SAT_KNEE) return [rgb[0], rgb[1], rgb[2]]
  const over = sat - TONE_SAT_KNEE
  const target = TONE_SAT_KNEE + over / (1 + over * 4.5)
  const k = target / sat
  return [mx - (mx - rgb[0]) * k, mx - (mx - rgb[1]) * k, mx - (mx - rgb[2]) * k]
}

// ── Skin types ──────────────────────────────────────────────────────────────

/** The skin sliders a type card writes (state keys of `skin`, all 0..1). */
export interface SkinTypeBundle {
  smooth: number
  evenness: number
  undertone: number
  glow: number
  poreSize: number
  redness: number
  sheen: number
  detail: number
  flush: number
  freckles: number
  sss: number
}

export interface SkinTypeDef {
  id: string
  /** Lucide icon name for the editor card. */
  icon: string
  label: string
  bundle: SkinTypeBundle
  /** Hidden looks the type alone drives (shader): sun-kissed zones, weathering. */
  tan: number
  weather: number
}

/**
 * Skin types: each is a coherent bundle (detail, evenness, sheen + oil, glow,
 * undertone…) a card applies to the sliders, plus the few looks no slider has.
 * `porcelain` is the K-beauty "glass skin" of a beauty-filtered East Asian
 * celebrity: airbrushed, one even tone, a soft dewy glow on the high points and
 * a faint rosy undertone.
 */
export const SKIN_TYPES: SkinTypeDef[] = [
  {
    id: 'natural',
    icon: 'leaf',
    label: 'Natural',
    tan: 0,
    weather: 0,
    bundle: {
      smooth: 0.25,
      evenness: 0.45,
      undertone: 0.5,
      glow: 0.15,
      poreSize: 0.5,
      redness: 0.3,
      sheen: 0.35,
      detail: 0.6,
      flush: 0.35,
      freckles: 0,
      sss: 0.6
    }
  },
  {
    id: 'porcelain',
    icon: 'gem',
    label: 'Glass skin',
    tan: 0,
    weather: 0,
    bundle: {
      smooth: 0.75,
      evenness: 0.9,
      undertone: 0.38,
      glow: 0.7,
      poreSize: 0.2,
      redness: 0.12,
      sheen: 0.6,
      detail: 0.3,
      flush: 0.3,
      freckles: 0,
      sss: 0.75
    }
  },
  {
    id: 'matte',
    icon: 'feather',
    label: 'Matte',
    tan: 0,
    weather: 0,
    bundle: {
      smooth: 0.45,
      evenness: 0.7,
      undertone: 0.5,
      glow: 0,
      poreSize: 0.35,
      redness: 0.2,
      sheen: 0.05,
      detail: 0.45,
      flush: 0.25,
      freckles: 0,
      sss: 0.55
    }
  },
  {
    id: 'dewy',
    icon: 'droplets',
    label: 'Dewy',
    tan: 0,
    weather: 0,
    bundle: {
      smooth: 0.4,
      evenness: 0.6,
      undertone: 0.45,
      glow: 0.55,
      poreSize: 0.4,
      redness: 0.28,
      sheen: 0.8,
      detail: 0.5,
      flush: 0.45,
      freckles: 0,
      sss: 0.7
    }
  },
  {
    id: 'sunkissed',
    icon: 'sun',
    label: 'Sun-kissed',
    tan: 1,
    weather: 0,
    bundle: {
      smooth: 0.3,
      evenness: 0.4,
      undertone: 0.72,
      glow: 0.35,
      poreSize: 0.5,
      redness: 0.4,
      sheen: 0.45,
      detail: 0.6,
      flush: 0.45,
      freckles: 0.15,
      sss: 0.6
    }
  },
  {
    id: 'freckled',
    icon: 'circle-dot',
    label: 'Freckled',
    tan: 0.3,
    weather: 0,
    bundle: {
      smooth: 0.2,
      evenness: 0.35,
      undertone: 0.45,
      glow: 0.15,
      poreSize: 0.5,
      redness: 0.38,
      sheen: 0.35,
      detail: 0.6,
      flush: 0.45,
      freckles: 0.7,
      sss: 0.6
    }
  },
  {
    id: 'rugged',
    icon: 'mountain',
    label: 'Rugged',
    tan: 0.4,
    weather: 1,
    bundle: {
      smooth: 0,
      evenness: 0.15,
      undertone: 0.55,
      glow: 0,
      poreSize: 0.8,
      redness: 0.5,
      sheen: 0.2,
      detail: 0.9,
      flush: 0.3,
      freckles: 0.05,
      sss: 0.5
    }
  }
]

export const SKIN_TYPE_BY_ID = new Map(SKIN_TYPES.map((t) => [t.id, t]))

/** The slider values a type card writes, plus `type` itself (unknown → natural). */
export function skinTypeBundle(id: string): SkinTypeBundle & { type: string } {
  const t = SKIN_TYPE_BY_ID.get(id) || SKIN_TYPES[0]
  return { type: t.id, ...t.bundle }
}

/** The type's hidden shader looks (unknown → none). */
export function skinTypeLook(id: string | undefined): { tan: number; weather: number } {
  const t = (id && SKIN_TYPE_BY_ID.get(id)) || SKIN_TYPES[0]
  return { tan: t.tan, weather: t.weather }
}

// ── Skin bases (which photo albedo) ─────────────────────────────────────────

/** The processed photo albedos in assets/skin/ (scripts/human3d/skin_textures.py). */
export type SkinPhotoId =
  'young-f' | 'young-m' | 'old-f' | 'old-m' | 'asian-f' | 'asian-m' | 'african-f' | 'african-m'

export interface SkinBaseDef {
  id: string
  /** Lucide icon name for the editor card. */
  icon: string
  label: string
  /** The female photo, and the male one (null = the female photo for everyone). */
  female: SkinPhotoId
  male: SkinPhotoId | null
  /** 0..1: photo detail removed from the beard zone (1 = none at all, any gender). */
  clean: number
  /** 0..1: the base's own beauty lift (luminous, even, a touch of rose). */
  beauty: number
  /**
   * 0..1: how much of the photo detail's COLOUR is kept (1 = all). A dark
   * photo's detail ratio carries strong hue swings (bluish lips, orange
   * specks) that read wrong once recoloured to a lighter tone.
   */
  chroma: number
}

/**
 * Skin bases: the photo the skin is built on. Each base loads only its own
 * photos (lazily); the shader recolours the photo's detail ratio by the tone,
 * so any base works on any tone. 'auto' is resolved from the heritage blend
 * (resolveSkinBase) — never a base of its own.
 */
export const SKIN_BASES: SkinBaseDef[] = [
  {
    id: 'auto',
    icon: 'wand-sparkles',
    label: 'Auto',
    female: 'young-f',
    male: 'young-m',
    clean: 0,
    beauty: 0.5,
    chroma: 1
  },
  {
    id: 'classic',
    icon: 'user-round',
    label: 'Classic',
    female: 'young-f',
    male: 'young-m',
    clean: 0,
    beauty: 0.25,
    chroma: 1
  },
  {
    id: 'east-asian',
    icon: 'flower-2',
    label: 'East Asian',
    female: 'asian-f',
    male: 'asian-m',
    clean: 0,
    beauty: 1,
    chroma: 1
  },
  {
    id: 'african',
    icon: 'globe',
    label: 'African',
    female: 'african-f',
    male: 'african-m',
    clean: 0,
    beauty: 0.5,
    chroma: 0.4
  },
  {
    id: 'clean',
    icon: 'sparkles',
    label: 'Flawless',
    female: 'asian-f',
    male: null,
    clean: 1,
    beauty: 0.8,
    chroma: 1
  }
]

export const SKIN_BASE_BY_ID = new Map(SKIN_BASES.map((b) => [b.id, b]))

/**
 * The concrete base for a state (never 'auto'): unknown ids are 'auto', and
 * 'auto' follows the heritage blend — the dominant ancestry: Asian →
 * east-asian, African → african, else (or a tie) classic.
 */
export function resolveSkinBase(
  id: string | undefined,
  heritage: { asian?: number; african?: number; caucasian?: number } = {}
): SkinBaseDef {
  const b = (id && SKIN_BASE_BY_ID.get(id)) || SKIN_BASES[0]
  if (b.id !== 'auto') return b
  const as = Number(heritage.asian) || 0
  const af = Number(heritage.african) || 0
  const ca = Number(heritage.caucasian) || 0
  const pick =
    as > Math.max(af, ca) + 0.02
      ? 'east-asian'
      : af > Math.max(as, ca) + 0.02
        ? 'african'
        : 'classic'
  return SKIN_BASE_BY_ID.get(pick) as SkinBaseDef
}

/**
 * How much of the MALE photo the skin shows for a gender (0 female … 1 male):
 * none at all below 0.35 (a woman never wears the shaved-beard photo), all of
 * it from 0.85; none for single-photo bases.
 */
export function malePhotoWeight(base: SkinBaseDef, gender: number): number {
  if (!base.male) return 0
  const g = Number.isFinite(gender) ? gender : 0.5
  const t = Math.max(0, Math.min(1, (g - 0.35) / 0.5))
  return t * t * (3 - 2 * t)
}

/**
 * Undertone 0..1 (cool pink … neutral … warm golden/olive) → a linear RGB
 * multiplier with unit luminance, so the slider shifts hue, never brightness.
 */
export function undertoneTint(u: number): [number, number, number] {
  const t = Math.max(-1, Math.min(1, (Number.isFinite(u) ? u : 0.5) * 2 - 1))
  // cool: rosy (a little red + blue, less green); warm: golden → olive (less blue)
  const c: [number, number, number] =
    t < 0
      ? [1 + 0.06 * -t, 1 - 0.035 * -t, 1 + 0.05 * -t]
      : [1 + 0.03 * t, 1 + 0.012 * t, 1 - 0.16 * t]
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  return [c[0] / L, c[1] / L, c[2] / L]
}

/** Pore size 0..1 → the pore map's frequency multiplier (bigger pores = lower). */
export function poreScaleFor(size: number): number {
  const s = Math.max(0, Math.min(1, Number.isFinite(size) ? size : 0.5))
  // 0 → 1.6× finer, 0.5 → as built, 1 → 1/1.6 (pores 1.6× wider)
  return Math.pow(1.6, 1 - 2 * s)
}

// ── Pore / micro-relief derivative map ──────────────────────────────────────

/** Slope range encoded in the map's RG channels (±, dimensionless dh/ds). */
export const PORE_SLOPE_MAX = 1.5

function rng(seed: number) {
  let s = seed >>> 0 || 0x9e3779b9
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

/** Tileable value noise on an n×n lattice, sampled at (x, y) in lattice units. */
function tileNoise(lat: Float32Array, n: number, x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  let fx = x - xi
  let fy = y - yi
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const w = (a: number) => ((a % n) + n) % n
  const g = (a: number, b: number) => lat[w(b) * n + w(a)]
  const a = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * fx
  const b = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * fx
  return a + (b - a) * fy
}

export interface PoreMap {
  size: number
  /** RGBA8: R,G = slope (0.5 ± slope / 2 / PORE_SLOPE_MAX), B = cavity (1 open … 0 deep), A = height. */
  data: Uint8Array
  /** Tile edge length in millimetres. */
  tileMm: number
}

/**
 * A seamlessly tiling patch of skin micro-relief, `tileMm` across:
 * follicle pores (pits ~0.1–0.2 mm across, ~0.7 mm apart), the polygonal
 * network of shallow furrows (cells ~0.4 mm) and fine grain.
 */
export function buildPoreMap(size = 512, seed = 7, tileMm = 24): PoreMap {
  const R = rng(seed)
  const n = size
  const pxPerMm = n / tileMm
  const h = new Float32Array(n * n) // height, mm
  const pore = new Float32Array(n * n) // pore depth share (for cavity)
  const wrap = (a: number) => ((a % n) + n) % n

  // 1) Furrow network: tileable Worley F2 − F1 (cell edges)
  const cellMm = 0.5
  const cells = Math.max(4, Math.round(tileMm / cellMm))
  const cpx = n / cells
  const pts = new Float32Array(cells * cells * 2)
  for (let i = 0; i < cells * cells; i++) {
    pts[i * 2] = R()
    pts[i * 2 + 1] = R()
  }
  const grooveW = 0.035 * pxPerMm // half-width in px
  const grooveD = 0.014 // mm
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const gx = x / cpx
      const gy = y / cpx
      const ix = Math.floor(gx)
      const iy = Math.floor(gy)
      let f1 = 1e9
      let f2 = 1e9
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ix + ox
          const cy = iy + oy
          const k = (((cy % cells) + cells) % cells) * cells + (((cx % cells) + cells) % cells)
          const px = cx + pts[k * 2] - gx
          const py = cy + pts[k * 2 + 1] - gy
          const d = px * px + py * py
          if (d < f1) {
            f2 = f1
            f1 = d
          } else if (d < f2) f2 = d
        }
      }
      // distance to the cell edge in px (≈ (F2 − F1) / 2 in cell units)
      const e = ((Math.sqrt(f2) - Math.sqrt(f1)) * cpx) / 2
      h[y * n + x] -= grooveD * Math.exp(-(e * e) / (grooveW * grooveW))
    }
  }

  // 2) Pores: jittered grid, Gaussian-walled pits
  const poreMm = 0.9
  const pg = Math.max(4, Math.round(tileMm / poreMm))
  const ppx = n / pg
  for (let gy = 0; gy < pg; gy++) {
    for (let gx = 0; gx < pg; gx++) {
      if (R() < 0.12) continue // not every cell has a visible pore
      const cx = (gx + 0.15 + R() * 0.7) * ppx
      const cy = (gy + 0.15 + R() * 0.7) * ppx
      const rad = (0.06 + R() * 0.07) * pxPerMm
      const depth = 0.02 + R() * 0.035
      const ell = 0.75 + R() * 0.5
      const ang = R() * Math.PI
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const reach = Math.ceil(rad * 2.6)
      for (let oy = -reach; oy <= reach; oy++) {
        for (let ox = -reach; ox <= reach; ox++) {
          const px = Math.floor(cx) + ox
          const py = Math.floor(cy) + oy
          const dx = px + 0.5 - cx
          const dy = py + 0.5 - cy
          const u = (dx * ca + dy * sa) / ell
          const v = (-dx * sa + dy * ca) * ell
          const r2 = (u * u + v * v) / (rad * rad)
          if (r2 > 6.8) continue
          const pit = depth * Math.exp(-r2 * 1.3)
          const k = wrap(py) * n + wrap(px)
          h[k] -= pit
          pore[k] = Math.max(pore[k], pit / 0.05)
        }
      }
    }
  }

  // 3) Fine grain + soft undulation (tileable value noise)
  const fineN = Math.round(tileMm / 0.16)
  const midN = Math.round(tileMm / 1.1)
  const fine = new Float32Array(fineN * fineN).map(() => R())
  const mid = new Float32Array(midN * midN).map(() => R())
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = y * n + x
      h[k] += (tileNoise(fine, fineN, (x / n) * fineN, (y / n) * fineN) - 0.5) * 0.006
      h[k] += (tileNoise(mid, midN, (x / n) * midN, (y / n) * midN) - 0.5) * 0.022
    }
  }

  // Slopes (wrap-around central differences), cavity, height
  let hmin = Infinity
  let hmax = -Infinity
  for (let i = 0; i < h.length; i++) {
    if (h[i] < hmin) hmin = h[i]
    if (h[i] > hmax) hmax = h[i]
  }
  const data = new Uint8Array(n * n * 4)
  const mmPerPx = tileMm / n
  const enc = (s: number) =>
    Math.max(0, Math.min(255, Math.round((0.5 + s / (2 * PORE_SLOPE_MAX)) * 255)))
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = y * n + x
      const sx = (h[y * n + wrap(x + 1)] - h[y * n + wrap(x - 1)]) / (2 * mmPerPx)
      const sy = (h[wrap(y + 1) * n + x] - h[wrap(y - 1) * n + x]) / (2 * mmPerPx)
      const groove = Math.min(1, Math.max(0, -h[k] / 0.03))
      const cav = 1 - Math.min(1, pore[k]) * 0.75 - groove * 0.2
      data[k * 4] = enc(sx)
      data[k * 4 + 1] = enc(sy)
      data[k * 4 + 2] = Math.round(Math.max(0, Math.min(1, cav)) * 255)
      data[k * 4 + 3] = Math.round(((h[k] - hmin) / (hmax - hmin || 1)) * 255)
    }
  }
  return { size: n, data, tileMm }
}

// ── Iris size ───────────────────────────────────────────────────────────────

/** Visible iris radius of an adult (11.8 mm across; 11.7 ± 0.5 measured). */
export const IRIS_RADIUS_MM = 5.9
/** Corneal dome height above the limbus plane, in eyeball radii. */
export const CORNEA_DOME = 0.085

/**
 * The iris's angular radius on an eyeball of `ballRadiusMm`, so the iris is
 * a real 11.8 mm across whatever the ball (MakeHuman's helper is ≈ 14.7 mm,
 * bigger than a real 12 mm eye — a fixed angle drew a 14.6 mm doll iris).
 * Quantised to 0.005 rad so a slider drag doesn't repaint every frame.
 */
export function irisAngleFor(ballRadiusMm: number): number {
  const r = Number.isFinite(ballRadiusMm) && ballRadiusMm > 0 ? ballRadiusMm : 14.7
  const a = Math.asin(Math.max(0.3, Math.min(0.62, IRIS_RADIUS_MM / r)))
  return Math.round(a / 0.005) * 0.005
}

/** Centre (on the eye's z axis, eye radii) of the sphere through the limbus ring and the dome apex. */
export function corneaCentre(irisAngle: number, dome = CORNEA_DOME): number {
  const s = Math.sin(irisAngle)
  const c = Math.cos(irisAngle)
  const apex = 1 + dome
  // s² + (c − k)² = (apex − k)²  →  k = (s² + c² − apex²) / (2 (c − apex))
  return (s * s + c * c - apex * apex) / (2 * (c - apex))
}

// ── Eyelid aperture ─────────────────────────────────────────────────────────

/** y = c[0] + c[1]·x + c[2]·x² in eye-radius units (eye centre = origin). */
export type Parabola = [number, number, number]

export interface LidCurves {
  upper: Parabola
  lower: Parabola
  /** false when the fit fell back to the defaults. */
  fitted: boolean
}

export const DEFAULT_LIDS: LidCurves = {
  upper: [0.3, 0, -0.42],
  lower: [-0.33, 0, 0.32],
  fitted: false
}

export const evalParabola = (c: Parabola, x: number) => c[0] + c[1] * x + c[2] * x * x

/** Weighted least-squares parabola through (x, y, w) samples. */
export function fitParabola(xs: number[], ys: number[], ws: number[]): Parabola | null {
  // normal equations for [1, x, x²]
  const m = [0, 0, 0, 0, 0] // Σw x^k, k = 0..4
  const b = [0, 0, 0] // Σw y x^k, k = 0..2
  for (let i = 0; i < xs.length; i++) {
    const w = ws[i]
    let p = w
    for (let k = 0; k <= 4; k++) {
      m[k] += p
      if (k <= 2) b[k] += p * ys[i]
      p *= xs[i]
    }
  }
  const A = [
    [m[0], m[1], m[2]],
    [m[1], m[2], m[3]],
    [m[2], m[3], m[4]]
  ]
  const det = (M: number[][]) =>
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
    M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
    M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
  const D = det(A)
  if (!Number.isFinite(D) || Math.abs(D) < 1e-12) return null
  const col = (k: number) => A.map((row, r) => row.map((v, c) => (c === k ? b[r] : v)))
  return [det(col(0)) / D, det(col(1)) / D, det(col(2)) / D]
}

/**
 * Fit the lid aperture from skin vertices around one eye, given in that
 * eye's frame divided by its radius: [x (sideways), y (up), z (forward)].
 * Vertices that hug the ball (|p| ≈ 1) in front are the lids; in each
 * sideways slice the widest vertical gap around the middle is the opening —
 * its top is the upper lid margin, its bottom the lower one.
 */
export function fitLidCurves(points: ArrayLike<number>, count: number): LidCurves {
  const bins = 24
  const lo: number[][] = []
  const hi: number[][] = []
  const slices: number[][] = Array.from({ length: bins }, () => [])
  for (let i = 0; i < count; i++) {
    const x = points[i * 3]
    const y = points[i * 3 + 1]
    const z = points[i * 3 + 2]
    const d = Math.hypot(x, y, z)
    if (d < 0.86 || d > 1.14 || z < 0.18 || Math.abs(x) >= 1 || Math.abs(y) > 1) continue
    slices[Math.min(bins - 1, Math.floor(((x + 1) / 2) * bins))].push(y)
  }
  for (let b = 0; b < bins; b++) {
    const ys = slices[b].sort((p, q) => p - q)
    if (ys.length < 2) continue
    const xc = ((b + 0.5) / bins) * 2 - 1
    let best = -1
    let at = -1
    for (let i = 0; i + 1 < ys.length; i++) {
      const g = ys[i + 1] - ys[i]
      const mid = (ys[i + 1] + ys[i]) / 2
      if (Math.abs(mid) > 0.45) continue
      if (g > best) {
        best = g
        at = i
      }
    }
    // the opening is at least a sliver near the corners, a real gap mid-eye
    if (at < 0 || best < 0.05) continue
    lo.push([xc, ys[at]])
    hi.push([xc, ys[at + 1]])
  }
  const fit = (pts: number[][]): Parabola | null => {
    if (pts.length < 4) return null
    let use = pts
    let c: Parabola | null = null
    for (let pass = 0; pass < 3; pass++) {
      c = fitParabola(
        use.map((p) => p[0]),
        use.map((p) => p[1]),
        use.map((p) => 1.2 - p[0] * p[0])
      )
      if (!c) return null
      const cc = c
      const keep = pts.filter((p) => Math.abs(evalParabola(cc, p[0]) - p[1]) < 0.1)
      if (keep.length < 4 || keep.length === use.length) break
      use = keep
    }
    return c
  }
  const upper = fit(hi)
  const lower = fit(lo)
  const ok =
    upper &&
    lower &&
    upper[0] - lower[0] > 0.25 &&
    upper[0] - lower[0] < 1.4 &&
    upper[2] < 0.3 &&
    lower[2] > -0.3 &&
    Math.abs(upper[1]) < 0.6 &&
    Math.abs(lower[1]) < 0.6
  if (!ok) return { ...DEFAULT_LIDS }
  return { upper: upper as Parabola, lower: lower as Parabola, fitted: true }
}
