// Surface: silk — painting silk (绢, light) and indigo silk (dark). A fine
// plain weave with sinusoidal thread profiles (no hard edges, so it doesn't
// moiré when scaled), thread-to-thread thickness and tone variation, slubs
// along single threads, weft bars (the faint horizontal banding of
// hand-woven silk) and a slow tone drift. Frame: a brocade scroll mounting
// (绫): a cloud-damask band in a contrasting mounting colour (the motif is
// woven, so it shows only as a change of twill direction and sheen), a thin
// inner border strip (隔水) between two fine lines, and a soft shadow onto
// the painting.
import { fbm, hexRGB, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceVariant } from './core'
import { clamp01, lowField, smoothstep } from './_fibre'

interface SilkLook {
  base: RGB
  /** The weft is dyed / aged a touch differently from the warp. */
  weft: RGB
  weave: number
  bars: number
  drift: number
  bump: number
  specular: number
  slub: number
}

const LOOKS: Record<SurfaceVariant, SilkLook> = {
  light: {
    base: hexRGB('#e8dcc0'),
    weft: hexRGB('#e3d3b2'),
    weave: 0.022,
    bars: 0.02,
    drift: 0.035,
    bump: 0.14,
    specular: 0.05,
    slub: 0.03
  },
  dark: {
    base: hexRGB('#181d2a'),
    weft: hexRGB('#1c1f2b'),
    weave: 0.1,
    bars: 0.06,
    drift: 0.07,
    bump: 0.14,
    specular: 0.03,
    slub: 0.07
  }
}

/** Threads per tile (an integer, so the weave tiles) — ≈ 4.9 px at 512. */
const THREADS = 104

function paintSilk(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const L = LOOKS[variant]
  const s = size / 512
  const n = size * size
  const r = rng(seed * 2671 + (variant === 'dark' ? 911 : 3))
  const sn = (seed * 389) % 100000
  const P = size / THREADS
  // per-thread jitter, thickness and tone
  const wJit = new Float32Array(THREADS),
    wTh = new Float32Array(THREADS),
    wTone = new Float32Array(THREADS)
  const fJit = new Float32Array(THREADS),
    fTh = new Float32Array(THREADS),
    fTone = new Float32Array(THREADS)
  for (let k = 0; k < THREADS; k++) {
    wJit[k] = (r() - 0.5) * 0.16
    wTh[k] = 0.85 + r() * 0.3
    wTone[k] = (r() - 0.5) * 2
    fJit[k] = (r() - 0.5) * 0.16
    fTh[k] = 0.85 + r() * 0.3 + (r() < 0.08 ? 0.25 : 0)
    fTone[k] = (r() - 0.5) * 2
  }
  // weft bars: runs of weft beaten a little denser / lighter
  const bar = new Float32Array(THREADS)
  for (let k = 0; k < THREADS; k++)
    bar[k] = fbm(k / THREADS, 0.3, { px: 7, py: 1, octaves: 2, seed: sn + 8 })

  const drift = lowField(size, 64, (u, v) => fbm(u, v, { px: 3, octaves: 3, seed: sn + 2 }))
  // slubs: thicker, brighter stretches of a single thread
  const slub = lowField(size, 256, (u, v) => fbm(u, v, { px: 40, py: 6, octaves: 1, seed: sn + 5 }))
  const slubW = lowField(size, 256, (u, v) =>
    fbm(u, v, { px: 6, py: 40, octaves: 1, seed: sn + 6 })
  )

  const H = new Float32Array(n)
  const A = new Float32Array(n * 3)
  const PI = Math.PI
  for (let y = 0, i = 0; y < size; y++) {
    const fy = (y + 0.5) / P
    const fj = Math.floor(fy) % THREADS
    for (let x = 0; x < size; x++, i++) {
      const fx = (x + 0.5) / P
      const wi = Math.floor(fx) % THREADS
      // warp (vertical threads): profile across x, over/under along y
      const ax = fx - Math.floor(fx) - 0.5 - wJit[wi]
      const sl = Math.max(0, slubW[i] - 0.35) * 2.2
      const wthick = wTh[wi] * (1 + sl * 0.35)
      const warpAcross = Math.cos(clamp01(Math.abs(ax) / (0.5 * wthick)) * PI * 0.5)
      const warpAlong = 0.5 + 0.5 * Math.sin(PI * fy + (wi & 1 ? PI : 0))
      // weft (horizontal threads)
      const ay = fy - Math.floor(fy) - 0.5 - fJit[fj]
      const sf = Math.max(0, slub[i] - 0.35) * 2.2
      const fthick = fTh[fj] * (1 + sf * 0.35)
      const weftAcross = Math.cos(clamp01(Math.abs(ay) / (0.5 * fthick)) * PI * 0.5)
      const weftAlong = 0.5 - 0.5 * Math.sin(PI * fx + (fj & 1 ? PI : 0))
      // threads summed (not max'd): a soft grid, no hard cells to moiré
      const hw = warpAcross * (0.82 + 0.18 * warpAlong) * wthick
      const hf = weftAcross * (0.82 + 0.18 * weftAlong) * fthick
      const tw = hf / (hw + hf + 1e-6)
      const h = 0.5 * (hw + hf)
      H[i] = h * 0.9 * s
      // albedo: the thread on top shows its colour; gaps between threads
      // read a little darker
      const tone = (fTone[fj] * 0.016 + bar[fj] * L.bars) * tw + wTone[wi] * 0.014 * (1 - tw)
      const k =
        1 + (h - 0.55) * L.weave + tone + drift[i] * L.drift + (sf * tw + sl * (1 - tw)) * L.slub
      const j = i * 3
      A[j] = (L.base[0] + (L.weft[0] - L.base[0]) * tw) * k
      A[j + 1] = (L.base[1] + (L.weft[1] - L.base[1]) * tw) * k
      A[j + 2] = (L.base[2] + (L.weft[2] - L.base[2]) * tw) * k
    }
  }
  return shade({
    size,
    height: H,
    albedo: A,
    bump: L.bump,
    ambient: 0.62,
    specular: L.specular,
    shininess: 30
  })
}

// ── the mounting ────────────────────────────────────────────────────────────

interface MountLook {
  /** The damask band. */
  band: RGB
  /** Damask motif (same thread, other face of the twill → another sheen). */
  motif: RGB
  /** The thin inner strip (隔水) and its fine lines. */
  strip: RGB
  line: RGB
  /** Outer fold of the mounting. */
  edge: RGB
  shadow: number
  /** How much of the motif colour the damask shows. */
  contrast: number
}

const MOUNTS: Record<SurfaceVariant, MountLook> = {
  light: {
    band: hexRGB('#9aaba6'),
    motif: hexRGB('#b3c1bb'),
    strip: hexRGB('#d8c79c'),
    line: hexRGB('#5d6b66'),
    edge: hexRGB('#6f7f7a'),
    shadow: 0.3,
    contrast: 0.6
  },
  dark: {
    band: hexRGB('#2a2219'),
    motif: hexRGB('#3a2f21'),
    strip: hexRGB('#4b3d25'),
    line: hexRGB('#120e09'),
    edge: hexRGB('#16120d'),
    shadow: 0.55,
    contrast: 0.8
  }
}

/** Signed-ish cloud (祥云) membership in motif-cell coords (−0.5..0.5):
 *  returns [inside 0..1, curl line 0..1]. */
function cloud(px: number, py: number): [number, number] {
  // three lobes + a smaller left curl and a trailing tail
  const lobes: [number, number, number][] = [
    [0, -0.05, 0.2],
    [-0.2, 0.06, 0.14],
    [0.2, 0.06, 0.14],
    [0.05, 0.16, 0.12]
  ]
  let inside = 0,
    curl = 0
  for (const [cx, cy, rr] of lobes) {
    const d = Math.hypot(px - cx, py - cy)
    inside = Math.max(inside, smoothstep(rr + 0.02, rr - 0.02, d))
    // the curl: a ring at ~55% of the lobe radius, opened on one side
    const ring = Math.abs(d - rr * 0.55)
    const open = Math.atan2(py - cy, px - cx)
    if (open > -2.2) curl = Math.max(curl, smoothstep(0.035, 0.012, ring))
  }
  // tail: a tapering stroke sweeping out to the right
  const tx = px - 0.18,
    ty = py - 0.22
  if (tx > 0 && tx < 0.26) {
    const yc = -0.06 * Math.sin((tx / 0.26) * Math.PI)
    const w = 0.05 * (1 - tx / 0.26)
    inside = Math.max(inside, smoothstep(w + 0.015, w - 0.015, Math.abs(ty - yc)))
  }
  return [inside, curl * inside]
}

function paintMount(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const M = MOUNTS[variant]
  const S = size,
    s = S / 512
  const B = Math.round(SLICE * S)
  const E = S - 2 * B
  const cell = E / 8 // motif repeat (divides the edge period)
  const tw = cell / 10 // twill pitch
  const n = S * S
  const H = new Float32Array(n)
  const A = new Float32Array(n * 3)
  const alpha = new Float32Array(n)
  // one motif cell, tabulated (the pattern repeats every cell)
  const T = 96
  const tab = new Float32Array(T * T)
  for (let ty = 0; ty < T; ty++)
    for (let tx = 0; tx < T; tx++) {
      const [ins, curl] = cloud((tx + 0.5) / T - 0.5, (ty + 0.5) / T - 0.5)
      tab[ty * T + tx] = ins * (1 - curl)
    }
  const motifAt = (u: number, v: number) => {
    const fu = u - Math.floor(u),
      fv = v - Math.floor(v)
    return tab[Math.min(T - 1, (fv * T) | 0) * T + Math.min(T - 1, (fu * T) | 0)]
  }
  const c: RGB = [0, 0, 0]
  // band layout (distance from the outside, px at 512)
  const fold = 3 * s
  const stripOut = B - 13 * s,
    stripIn = B - 3 * s
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x
      const d = Math.min(x, y, S - 1 - x, S - 1 - y) + 0.5 // distance from outside
      if (d > B + 8 * s) continue
      const j = i * 3
      if (d > stripIn) {
        // the painting: only the mounting's soft shadow (stronger below /
        // right of the top / left bands — the light is upper-left)
        const t = d - stripIn
        const topLeft = Math.min(x, y) <= Math.min(S - 1 - x, S - 1 - y) ? 1 : 0.45
        const a = M.shadow * topLeft * Math.exp(-t / (2.2 * s)) * (t < 7 * s ? 1 : 0)
        alpha[i] = a
        A[j] = A[j + 1] = A[j + 2] = 0
        H[i] = 0
        continue
      }
      alpha[i] = 1
      const u = (x - B) / cell,
        v = (y - B) / cell
      let h = 0.6 * s
      if (d < fold) {
        // rolled outer fold
        c[0] = M.edge[0]
        c[1] = M.edge[1]
        c[2] = M.edge[2]
        h = Math.sin((d / fold) * Math.PI * 0.5) * 0.6 * s
      } else if (d < stripOut) {
        // damask band: half-drop lattice of clouds
        const motif = motifAt(Math.floor(v) & 1 ? u + 0.5 : u, v) * M.contrast
        // twill: ground runs one diagonal, the motif the other
        const tg = Math.cos(((x - B + (y - B)) / tw) * Math.PI * 2)
        const tm = Math.cos(((x - B - (y - B)) / tw) * Math.PI * 2)
        const twill = tg * (1 - motif) + tm * motif
        const k = 1 + twill * 0.014
        c[0] = (M.band[0] + (M.motif[0] - M.band[0]) * motif) * k
        c[1] = (M.band[1] + (M.motif[1] - M.band[1]) * motif) * k
        c[2] = (M.band[2] + (M.motif[2] - M.band[2]) * motif) * k
        h = 0.6 * s + motif * 0.15 * s + twill * 0.05 * s
      } else {
        // inner strip between two fine lines
        const a = d - stripOut,
          b = stripIn - d
        const line = smoothstep(1.6 * s, 0.6 * s, Math.min(a, b))
        const k = 1 + Math.cos(((x + y) / (tw * 0.8)) * Math.PI * 2) * 0.012
        c[0] = (M.strip[0] + (M.line[0] - M.strip[0]) * line) * k
        c[1] = (M.strip[1] + (M.line[1] - M.strip[1]) * line) * k
        c[2] = (M.strip[2] + (M.line[2] - M.strip[2]) * line) * k
        h = 0.5 * s - line * 0.3 * s
        // the strip's inner edge turns down onto the painting
        if (b < 1.5 * s) h *= b / (1.5 * s)
      }
      A[j] = c[0]
      A[j + 1] = c[1]
      A[j + 2] = c[2]
      H[i] = h
    }
  }
  return shade({
    size: S,
    height: H,
    albedo: A,
    bump: 0.8,
    ambient: 0.6,
    alpha,
    specular: 0.04,
    shininess: 20
  })
}

const SLICE = 0.18

export const silk: SurfaceDef = {
  id: 'silk',
  icon: 'ribbon',
  tones: {
    light: {
      base: '#e6d9bd',
      ink: '#3a2a1c',
      relief: { shadow: 'rgba(70, 52, 28, 0.3)', light: 'rgba(255, 250, 236, 0.55)' }
    },
    dark: {
      base: '#1a1e2b',
      ink: '#d6cdb4',
      relief: { shadow: 'rgba(0, 0, 0, 0.6)', light: 'rgba(200, 210, 255, 0.12)' }
    }
  },
  paint: paintSilk,
  frame: { slice: SLICE, paint: paintMount }
}
