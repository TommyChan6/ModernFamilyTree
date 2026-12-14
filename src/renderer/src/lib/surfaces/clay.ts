// Surface: clay — a Mesopotamian tablet. Light = sun-dried buff clay, dark =
// fired black-brown clay. The tile is the tablet's writing face between the
// lines: hand-pressed undulation, grit and pores, patches burnished smooth by
// the scribe's palm, sparse hairline drying cracks, a rare faint fingerprint.
// The frame is the tablet itself: a pillowed rim rolling away into shadow,
// ruled registers and rows of real reed-stylus wedges, DINGIR stars at the
// corners.
import {
  carveDimple,
  carveSegment,
  cavity,
  fbm,
  forEachWrapped,
  hexRGB,
  pnoise,
  rng,
  shade
} from './core'
import type { RGB, SurfaceDef, SurfaceTone, SurfaceVariant } from './core'
import {
  bandAt,
  blurClamp,
  clamp01,
  forBorder,
  forEachIn,
  lowField,
  mixSeed,
  sdRoundSquare,
  smoothstep
} from './_earthwood'
import type { BandPos, Grid } from './_earthwood'

const TONES: Record<SurfaceVariant, SurfaceTone> = {
  light: {
    base: '#d6bd98',
    ink: '#3a2816',
    relief: { shadow: 'rgba(70, 42, 18, 0.42)', light: 'rgba(255, 244, 224, 0.6)' }
  },
  dark: {
    base: '#2e211a',
    ink: '#d7b88d',
    relief: { shadow: 'rgba(0, 0, 0, 0.62)', light: 'rgba(255, 214, 170, 0.13)' }
  }
}

interface Palette {
  base: RGB
  warm: RGB
  cool: RGB
  speckLight: RGB
  speckDark: RGB
  /** How much ridges brighten / pits darken the albedo. */
  tie: number
  crack: number
}

const PALETTES: Record<SurfaceVariant, Palette> = {
  light: {
    base: hexRGB('#d9c09b'),
    warm: hexRGB('#d8b48d'),
    cool: hexRGB('#d5c5a6'),
    speckLight: hexRGB('#f2e9d6'),
    speckDark: hexRGB('#8a6a4a'),
    tie: 0.55,
    crack: 0.18
  },
  dark: {
    base: hexRGB('#2e211a'),
    warm: hexRGB('#38251a'),
    cool: hexRGB('#28201b'),
    speckLight: hexRGB('#6a5644'),
    speckDark: hexRGB('#17110e'),
    tie: 0.8,
    crack: 0.24
  }
}

/** Albedo of clay at one pixel: mottling, the height tie (ridges paler, pits
 *  darker — dust settles low, light scuffs high) and cracks. */
function clayColour(
  p: Palette,
  mott: number,
  cav: number,
  crack: number,
  burnish: number,
  out: RGB
): RGB {
  const w = mott > 0 ? mott * 0.65 : 0,
    c = mott < 0 ? -mott * 0.65 : 0
  let r = p.base[0] + (p.warm[0] - p.base[0]) * w + (p.cool[0] - p.base[0]) * c
  let g = p.base[1] + (p.warm[1] - p.base[1]) * w + (p.cool[1] - p.base[1]) * c
  let b = p.base[2] + (p.warm[2] - p.base[2]) * w + (p.cool[2] - p.base[2]) * c
  // A burnished patch is compacted: a touch deeper and richer.
  const k =
    (1 + Math.max(-0.16, Math.min(0.1, cav * p.tie * 0.1))) *
    (1 - p.crack * crack) *
    (1 - 0.035 * burnish)
  r *= k
  g *= k * (1 - 0.012 * burnish)
  b *= k * (1 - 0.03 * burnish)
  out[0] = r
  out[1] = g
  out[2] = b
  return out
}

// ── The tile ────────────────────────────────────────────────────────────────

function paintTile(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const sc = size / 512
  const P = PALETTES[variant]
  const dark = variant === 'dark'
  const S = mixSeed(seed, 0xc1a7)
  const R = rng(S)
  const n = size * size
  const h = new Float32Array(n)
  const crackF = new Float32Array(n)
  const speck = new Float32Array(n)
  // Slow fields live on a coarse grid (they only steer, never get shaded).
  const burnF = lowField(size, 4, (u, v) =>
    smoothstep(0.02, 0.32, fbm(u, v, { px: 3, octaves: 2, seed: S + 2 }))
  )
  const selF = lowField(size, 4, (u, v) => smoothstep(-0.2, 0.2, pnoise(u * 2, v * 2, 2, 2, S + 3)))
  const wvF = lowField(size, 4, (u, v) => pnoise(u * 4, v * 4, 4, 4, S + 4) * 0.6)
  // Mottling, domain-warped so firing clouds / damp patches have ragged
  // outlines instead of round noise blobs.
  // The lattice is turned by atan(1/2) through an integer matrix (still
  // periodic) so Perlin's axis-aligned blocks don't show.
  const mott = lowField(size, 4, (u, v) => {
    const wu = pnoise(u * 4, v * 4, 4, 4, S + 13) * 0.06,
      wv2 = pnoise(u * 4, v * 4, 4, 4, S + 14) * 0.06
    const ru = 2 * (u + wu) + (v + wv2),
      rv = 2 * (v + wv2) - (u + wu)
    return fbm(ru, rv, { px: 2, octaves: 4, gain: 0.55, seed: S + 12 })
  })

  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size
    for (let x = 0; x < size; x++, i++) {
      const u = (x + 0.5) / size
      // Hand-pressed body: broad pillows down to thumb-sized dents.
      const body = fbm(u, v, { px: 3, octaves: 5, gain: 0.42, seed: S + 1 })
      // Burnishing: patches where a palm or a smooth tool dragged the face,
      // stroking along integer lattice directions (1,1) / (2,−1) so the
      // anisotropic noise stays periodic.
      const bm = burnF[i],
        sel = selF[i],
        wv = wvF[i]
      let streak = 0
      if (bm > 0.01) {
        const sa = pnoise((u + v) * 3, (v - u) * 46 + wv, 3, 46, S + 5)
        const sb = pnoise((2 * u - v) * 3, (u + 2 * v) * 30 + wv, 3, 30, S + 6)
        streak = (sa * sel + sb * (1 - sel)) * bm
      }
      // Grit: fine tooth everywhere, smoothed away where burnished.
      const grit = pnoise(u * 130, v * 130, 130, 130, S + 7) * (1 - 0.75 * bm)
      h[i] = (body * 9 + streak * 0.32 + grit * 0.4) * sc
    }
  }

  // Drying cracks: a few hairlines that wander, fork now and then, and taper
  // shut at both ends — the way a tablet shrinks as it dries.
  const crackCut = new Float32Array(n)
  const crackRun = (
    x: number,
    y: number,
    dir: number,
    len: number,
    w0: number,
    depth: number,
    gen: number
  ) => {
    const step = 2.5 * sc
    const steps = Math.max(2, Math.round(len / step))
    // Jagged but straight overall: each step zig-zags around a heading that
    // itself only drifts slowly (an accumulated walk curls like a hair).
    let heading = dir,
      turn = (R() - 0.5) * 0.03
    for (let k = 0; k < steps; k++) {
      const f = k / steps
      const taper = Math.sin(Math.PI * Math.min(1, f + 0.04))
      heading += turn
      turn += (R() - 0.5) * 0.012
      const a = heading + (R() - 0.5) * 0.9
      const nx = x + Math.cos(a) * step,
        ny = y + Math.sin(a) * step
      carveSegment(
        crackCut,
        size,
        x,
        y,
        nx,
        ny,
        Math.max(0.35 * sc, w0 * taper),
        depth * taper,
        'v'
      )
      if (gen < 1 && k > 3 && R() < 0.03) {
        const side = R() < 0.5 ? -1 : 1
        crackRun(
          nx,
          ny,
          heading + side * (0.7 + R() * 0.5),
          len * (0.15 + R() * 0.25),
          w0 * 0.7,
          depth * 0.7,
          gen + 1
        )
      }
      x = nx
      y = ny
    }
  }
  // Only a couple, short and faint: they are the tile's most recognisable
  // feature, so anything bolder repeats as a grid at view scale.
  const cracks = 2 + (R() < 0.5 ? 1 : 0)
  for (let k = 0; k < cracks; k++)
    crackRun(
      R() * size,
      R() * size,
      R() * Math.PI * 2,
      (40 + R() * 60) * sc,
      (0.75 + R() * 0.3) * sc,
      0.85 * sc,
      0
    )
  for (let i = 0; i < n; i++) {
    h[i] -= crackCut[i]
    crackF[i] = Math.min(1, crackCut[i] / (0.9 * sc))
  }

  // Pores (air pockets, chaff burnt out) and a few coarser pits.
  const cut = new Float32Array(n)
  for (let k = 0; k < 1100; k++) {
    const r = (0.5 + R() * 0.8) * sc
    carveDimple(cut, size, R() * size, R() * size, r, (0.35 + R() * 0.5) * sc)
  }
  for (let k = 0; k < 60; k++) {
    const r = (1.3 + R() * 1.3) * sc
    carveDimple(cut, size, R() * size, R() * size, r, (0.6 + R() * 0.6) * sc)
  }
  // Grit inclusions: small grains standing proud, pale (lime, quartz) or
  // dark (iron). They catch the raking light like real temper.
  for (let k = 0; k < 70; k++) {
    const cx = R() * size,
      cy = R() * size
    const r = (0.7 + R() * 1.1) * sc
    const tone = R() < 0.6 ? 1 : -1
    const hgt = (0.5 + R() * 0.5) * sc
    forEachWrapped(size, cx, cy, r + 1, (i, dx, dy) => {
      const d2 = (dx * dx + dy * dy) / (r * r)
      if (d2 >= 1) return
      const k2 = 1 - d2
      h[i] += hgt * k2
      speck[i] = tone * Math.sqrt(k2)
    })
  }
  // A rare partial fingerprint — the scribe's thumb steadying the tablet.
  const prints = R() < 0.8 ? (R() < 0.25 ? 2 : 1) : 0
  for (let k = 0; k < prints; k++) {
    const cx = R() * size,
      cy = R() * size
    const rad = (24 + R() * 8) * sc
    const ang = R() * Math.PI * 2
    const ca = Math.cos(ang),
      sa = Math.sin(ang)
    const spacing = 2.3 * sc
    const ph = R() * 6.28
    // Only part of the pad touched: cut by a soft line through the print.
    const cutA = R() * Math.PI * 2
    const cx2 = Math.cos(cutA),
      cy2 = Math.sin(cutA)
    forEachWrapped(size, cx, cy, rad, (i, dx, dy) => {
      const lx = (dx * ca + dy * sa) / 1.25,
        ly = -dx * sa + dy * ca
      const r = Math.hypot(lx, ly)
      if (r >= rad) return
      const env =
        smoothstep(rad, rad * 0.45, r) * smoothstep(-0.35, 0.25, (dx * cx2 + dy * cy2) / rad)
      if (env <= 0) return
      // A loose whorl: rings with a slow spiral twist.
      const th = Math.atan2(ly, lx)
      const ridge = Math.cos((r / spacing) * 6.2832 + th * 0.5 + ph)
      h[i] += ridge * env * 0.22 * sc
    })
  }

  for (let i = 0; i < n; i++) h[i] -= cut[i]
  const cav = cavity(h, size, 3 * sc)
  const occ = new Float32Array(n)
  for (let i = 0; i < n; i++) occ[i] = Math.max(0.72, Math.min(1.04, 1 + (cav[i] / sc) * 0.05))

  const albedo = new Float32Array(n * 3)
  const c: RGB = [0, 0, 0]
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    clayColour(P, mott[i], cav[i] / sc, crackF[i], burnF[i], c)
    const s = speck[i]
    if (s) {
      const t = Math.abs(s) * (dark ? 0.55 : 0.6)
      const sp = s > 0 ? P.speckLight : P.speckDark
      c[0] += (sp[0] - c[0]) * t
      c[1] += (sp[1] - c[1]) * t
      c[2] += (sp[2] - c[2]) * t
    }
    albedo[j] = c[0]
    albedo[j + 1] = c[1]
    albedo[j + 2] = c[2]
  }
  return shade({
    size,
    height: h,
    albedo,
    occlusion: occ,
    bump: dark ? 0.9 : 0.75,
    ambient: dark ? 0.5 : 0.58,
    specular: dark ? 0.035 : 0,
    shininess: 18
  })
}

// ── Cuneiform ───────────────────────────────────────────────────────────────
// A wedge is what a square reed stylus leaves when its corner is pressed in
// at an angle: a deep three-faceted triangular HEAD (an inverted pyramid whose
// lowest point sits near the head's base edge) running out into a thin V
// TAIL made by the stylus edge, shallowing toward its end.

function stampWedge(
  g: Grid,
  hx: number,
  hy: number,
  ang: number,
  L: number,
  W: number,
  D: number
): void {
  const c = Math.cos(ang),
    s = Math.sin(ang)
  const Lh = Math.min(L, W * 0.95)
  const ps = Lh * 0.28
  const hw = W / 2
  const sideN = Math.hypot(Lh, hw)
  const dBaseP = ps
  const dSideP = (hw * (1 - ps / Lh) * Lh) / sideN
  const tailL = Math.max(L - ps, 1e-3)
  const cx = hx + c * (L / 2),
    cy = hy + s * (L / 2)
  forEachIn(g, cx, cy, L / 2 + W, (i, px, py) => {
    const dx = px - hx,
      dy = py - hy
    const ls = dx * c + dy * s
    const lq = Math.abs(-dx * s + dy * c)
    let d = 0
    if (ls >= 0 && ls <= Lh) {
      const dSide = ((hw * (1 - ls / Lh) - lq) * Lh) / sideN
      if (dSide > 0) d = D * Math.min(ls / dBaseP, dSide / dSideP)
    }
    if (ls >= ps && ls <= L) {
      const f = (ls - ps) / tailL
      const tw = W * 0.13 * (1 - 0.5 * f) + 0.45
      if (lq < tw) {
        const dt = D * 0.6 * Math.pow(1 - f, 0.85) * (1 - lq / tw)
        if (dt > d) d = dt
      }
    }
    if (d > g.f[i]) g.f[i] = d
  })
}

type Rand = () => number

/** One sign = 1–3 columns of wedges; returns its width. Coordinates: x along
 *  the line, y down, `cy` the line's centre, `gh` the sign height. */
function stampSign(
  g: Grid,
  R: Rand,
  x0: number,
  cy: number,
  gh: number,
  sc: number,
  place: boolean
): number {
  const cols = 1 + Math.floor(R() * R() * 3.2)
  const D = 3 * sc
  const W = gh * 0.42
  let x = x0
  const jit = () => (R() - 0.5) * 0.09
  const dep = () => D * (0.85 + R() * 0.3)
  // Same RNG draws whether or not we stamp (the measure pass relies on it).
  const wedge = (hx: number, hy: number, ang: number, L: number, w: number) => {
    const a = ang + jit(),
      d = dep()
    if (place) stampWedge(g, hx, hy, a, L, w, d)
  }
  for (let k = 0; k < cols; k++) {
    const kind = R()
    let cw: number
    if (kind < 0.38) {
      // Stacked horizontals (head left, tail right).
      const m = R() < 0.45 ? 1 : R() < 0.75 ? 2 : 3
      cw = gh * (0.55 + R() * 0.3)
      for (let j = 0; j < m; j++) {
        const yy = cy + (m === 1 ? 0 : (j / (m - 1) - 0.5) * gh * (m === 2 ? 0.42 : 0.62))
        const len = cw * (j === 0 || R() < 0.6 ? 1 : 0.75)
        wedge(x, yy, 0, len, W * (m === 3 ? 0.8 : 0.92))
      }
    } else if (kind < 0.62) {
      // An upright: head at the top.
      cw = W * 0.95
      wedge(x + cw / 2, cy - gh / 2, Math.PI / 2, gh, W)
    } else if (kind < 0.8) {
      // Winkelhaken: the stylus corner alone, a little "<".
      const m = R() < 0.55 ? 2 : 1
      cw = W * 1.05
      for (let j = 0; j < m; j++) {
        const yy = m === 1 ? cy : cy + (j - 0.5) * gh * 0.46
        wedge(x + cw, yy, Math.PI, W * 1.05, W * 1.05)
      }
    } else if (kind < 0.9) {
      // A diagonal stroke, head upper left.
      cw = gh * 0.62
      wedge(x, cy - gh * 0.45, Math.atan2(gh * 0.9, cw), gh * 1.05, W * 0.9)
    } else {
      // A long horizontal crossed by an upright near its tail.
      cw = gh * 0.95
      wedge(x, cy + gh * 0.08, 0, cw, W * 0.95)
      wedge(x + cw * 0.62, cy - gh / 2, Math.PI / 2, gh, W)
    }
    x += cw + 1.6 * sc
  }
  return x - x0
}

/** Fill [t0, t1] of a ruled line with signs. Uses a cloned RNG to measure
 *  first, so a sign that would cross t1 is never stamped half-way. */
function writeLine(
  g: Grid,
  R: Rand,
  t0: number,
  t1: number,
  cy: number,
  gh: number,
  sc: number
): void {
  let x = t0 + (1.5 + R() * 3) * sc
  for (let guard = 0; guard < 80; guard++) {
    const state = R()
    const measure = rng(Math.floor(state * 4294967296))
    const w = stampSign(g, measure, x, cy, gh, sc, false)
    if (x + w > t1 - 1.5 * sc) break
    stampSign(g, rng(Math.floor(state * 4294967296)), x, cy, gh, sc, true)
    x += w + (3.5 + R() * 4) * sc
  }
}

// ── The frame ───────────────────────────────────────────────────────────────

// slice·512 = 96 px exactly, so every frame size slices on whole pixels.
const SLICE = 0.1875

function paintFrame(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const sc = size / 512
  const P = PALETTES[variant]
  const dark = variant === 'dark'
  const n = size * size
  const B = Math.round(SLICE * size)
  const E = size - 2 * B
  // Across the band, from the outer edge in.
  const rimW = 23 * sc
  const a1 = 25 * sc,
    a3 = 72 * sc,
    a2 = (a1 + a3) / 2
  const lineH = (a3 - a1) / 2
  const g = B - a3 // where the corner boxes' inner rules cross a band

  // Wedges are carved per band into a strip (along = t, wrapping at E;
  // across = a − a1), then sampled into the image.
  const stripH = Math.ceil(a3 - a1)
  const strips: Grid[] = []
  for (let band = 0; band < 4; band++) {
    const strip: Grid = { f: new Float32Array(E * stripH), w: E, h: stripH, wrapX: true }
    const R = rng(mixSeed(band + 1, 0xcf))
    for (let row = 0; row < 2; row++) {
      const cy = (row + 0.5) * lineH
      const gh = lineH * 0.7
      // Two runs between the places where the corner rules cross the band
      // (t ≡ −g and t ≡ +g), so no wedge is ever sliced by a rule.
      writeLine(strip, R, -g + 2 * sc, g - 2 * sc, cy, gh, sc)
      writeLine(strip, R, g + 2 * sc, E - g - 2 * sc, cy, gh, sc)
    }
    strips.push(strip)
  }

  const cut = new Float32Array(n)
  const img: Grid = { f: cut, w: size, h: size, wrapX: false }
  const bp: BandPos = { band: 0, a: 0, t: 0 }
  forBorder(size, a3, (x, y, i) => {
    bandAt(x, y, size, B, bp)
    if (bp.a < a1 || bp.a >= a3) return
    // The band's sign area stops at the corner boxes.
    const along =
      bp.band === 0 ? x : bp.band === 1 ? y : bp.band === 2 ? size - 1 - x : size - 1 - y
    if (along < a3 || along >= size - a3) return
    const q = Math.floor(bp.a - a1)
    if (q >= 0 && q < stripH) cut[i] = strips[bp.band].f[q * E + Math.floor(bp.t)]
  })

  // Ruled registers: incised with a straight edge, overshooting at crossings.
  // Axis-aligned, so carved row by row (V section, `w` half-width).
  const rule = (x0: number, y0: number, x1: number, y1: number) => {
    const w = 1.4 * sc,
      D = 1.3 * sc
    const horiz = y0 === y1
    const c0 = horiz ? y0 : x0
    const l0 = Math.min(horiz ? x0 : y0, horiz ? x1 : y1),
      l1 = Math.max(horiz ? x0 : y0, horiz ? x1 : y1)
    for (let k = Math.max(0, Math.floor(c0 - w)); k <= Math.min(size - 1, Math.ceil(c0 + w)); k++) {
      const d = Math.abs(k + 0.5 - c0)
      if (d >= w) continue
      for (let l = Math.max(0, Math.floor(l0)); l <= Math.min(size - 1, Math.ceil(l1)); l++) {
        // The stylus lifts off at the line's ends.
        const end = Math.min(1, (l + 0.5 - l0) / w + 0.5, (l1 - l - 0.5) / w + 0.5)
        if (end <= 0) continue
        const c = D * (1 - d / w) * end
        const i = horiz ? k * size + l : l * size + k
        if (c > cut[i]) cut[i] = c
      }
    }
  }
  const o = 3 * sc,
    far = size - 1
  for (const a of [a1, a3]) {
    rule(a1 - o, a, far - a1 + o, a)
    rule(a1 - o, far - a, far - a1 + o, far - a)
    rule(a, a1 - o, a, far - a1 + o)
    rule(far - a, a1 - o, far - a, far - a1 + o)
  }
  rule(a3, a2, far - a3, a2)
  rule(a3, far - a2, far - a3, far - a2)
  rule(a2, a3, a2, far - a3)
  rule(far - a2, a3, far - a2, far - a3)

  // Corner boxes: the DINGIR star — eight wedges, heads out, tails meeting.
  const cb = (a1 + a3) / 2
  for (const [cx, cy] of [
    [cb, cb],
    [far - cb, cb],
    [cb, far - cb],
    [far - cb, far - cb]
  ]) {
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2
      const long = k % 2 === 0
      const r0 = (long ? 17 : 14.5) * sc
      stampWedge(
        img,
        cx + Math.cos(ang) * r0,
        cy + Math.sin(ang) * r0,
        ang + Math.PI,
        r0 - 2 * sc,
        6.4 * sc,
        2.2 * sc
      )
    }
  }

  // Displaced clay piles up into a faint lip around every impression.
  const lip = blurClamp(Float32Array.from(cut), size, size, 1.6 * sc)

  const h = new Float32Array(n)
  const alpha = new Float32Array(n)
  const edge = new Float32Array(n)
  const m = 3 * sc,
    rc = 30 * sc
  const pE = (k: number) => Math.max(1, Math.round((k * E) / size))
  // Material noise periodic over E in both axes, so every band repeats.
  const mott = lowField(size, 4, (u, v) => fbm(u, v, { px: pE(3), octaves: 3, seed: 79 }), E, B)
  const g3 = pE(3),
    g150 = pE(150)
  const dOut = new Float32Array(n)
  const reach = a3 + 14 * sc
  forBorder(size, reach, (x, y, i) => {
    const u = (x - B) / E,
      v = (y - B) / E
    const body = fbm(u, v, { px: g3, octaves: 4, gain: 0.42, seed: 77 })
    const grit = pnoise(u * g150, v * g150, g150, g150, 78) * 0.4
    const d = -sdRoundSquare(x + 0.5, y + 0.5, size, m, rc)
    dOut[i] = d
    // A tablet is a pillow: the face crowns gently, then rolls over
    // steeply at the edge.
    const e = clamp01(1 - d / rimW)
    const rim = -rimW * (0.62 * (1 - Math.sqrt(1 - e * e)) + 0.12 * e * e)
    edge[i] = e
    h[i] = rim + (body * 5 + grit) * sc * (1 - e * 0.6) - cut[i] + lip[i] * 0.55
    const a = Math.min(x, y, far - x, far - y) + 0.5
    // End just past the inner rule: the frame never lies over the view
    // as a slab, the tile's own clay carries on beyond it.
    alpha[i] = clamp01(d + 0.5) * (1 - smoothstep(a3 + 2 * sc, a3 + 13 * sc, a))
  })

  const cav = cavity(h, size, 3 * sc)
  const occ = new Float32Array(n)
  const albedo = new Float32Array(n * 3)
  const c: RGB = [0, 0, 0]
  forBorder(size, reach, (_x, _y, i) => {
    const j = i * 3
    occ[i] = Math.max(0.6, Math.min(1.05, 1 + (cav[i] / sc) * 0.05))
    clayColour(P, mott[i], cav[i] / sc, 0, 0, c)
    // Impressions hold dust; the rim darkens as it turns from the viewer.
    const dirt = 1 - (dark ? 0.12 : 0.16) * clamp01(cut[i] / (2 * sc))
    const turn = 1 - 0.55 * Math.pow(edge[i], 2.2)
    albedo[j] = c[0] * dirt * turn
    albedo[j + 1] = c[1] * dirt * turn
    albedo[j + 2] = c[2] * dirt * turn
  })
  const out = shade({
    size,
    height: h,
    albedo,
    occlusion: occ,
    bump: 0.85,
    ambient: dark ? 0.5 : 0.55,
    specular: dark ? 0.03 : 0,
    alpha
  })
  // Beyond the outline: the tablet's soft shadow on whatever it rests on.
  forBorder(size, m + rc, (_x, _y, i) => {
    const d = dOut[i]
    if (d >= 0.5) return
    const q = i * 4
    const sh = (dark ? 0.75 : 0.5) * smoothstep(-m - 6 * sc, 0, d)
    const k = clamp01(d + 0.5)
    const a = k + (1 - k) * sh
    if (a <= 0) return
    const ka = k / a
    out[q] = out[q] * ka
    out[q + 1] = out[q + 1] * ka
    out[q + 2] = out[q + 2] * ka
    out[q + 3] = a * 255
  })
  return out
}

export const clay: SurfaceDef = {
  id: 'clay',
  icon: 'tablet',
  tones: TONES,
  paint: (variant, size, seed) => paintTile(variant, size, seed),
  frame: { slice: SLICE, paint: paintFrame }
}
