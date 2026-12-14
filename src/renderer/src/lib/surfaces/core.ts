// Surfaces — the material a graph or timeline is drawn ON (paper, stone, clay,
// wood…). Every surface is painted procedurally as a seamlessly tiling RGBA
// pixel buffer: a HEIGHT field (grain, fibres, chisel marks, carved motifs)
// plus an ALBEDO field, lit by one raking light from the upper left, so
// carvings and impressions read as physical relief.
//
// This module is the shared, PURE toolkit (no DOM, no canvas — runs in Node,
// in a Worker and on the main thread alike): seeded RNG, periodic noise that
// wraps at the tile edge, wrap-around field ops, carving stamps and the
// shading pass. Painters live beside it, one file per surface
// (paper.ts, stone.ts, clay.ts, wood.ts…), and are listed in index.ts.
//
// Coordinates: a tile is `size` × `size` pixels; painters design at 512 px
// and multiply lengths by `size / 512` so 512 / 768 / 1024 tiles look alike.
// Everything that touches a pixel near an edge must WRAP (use the helpers) —
// the tile repeats in both directions.

export type SurfaceVariant = 'light' | 'dark'

export interface SurfaceTone {
  /** Flat fill shown under the tile (≈ the tile's mean colour, `#rrggbb`). */
  base: string
  /** The colour ink / paint / pigment takes on this surface (`#rrggbb`). */
  ink: string
  /** The carved-in look for drawings on this surface: CSS colours (with
   *  alpha) of the shadow cast up-left and the light caught down-right. */
  relief: { shadow: string; light: string }
}

export interface SurfaceFrame {
  /** Border width as a fraction of the frame image's side (9-slice). */
  slice: number
  /** A square RGBA image, `size` × `size`: four corners + four edges, the
   *  centre transparent. Each EDGE must repeat seamlessly along its length
   *  (it is stretched/repeated with CSS border-image `round`). */
  paint(variant: SurfaceVariant, size: number): Uint8ClampedArray
}

export interface SurfaceDef {
  id: string
  /** Lucide icon name (components/ui/lucideIcons.js), never an emoji. */
  icon: string
  tones: Record<SurfaceVariant, SurfaceTone>
  /** RGBA, `size` × `size`, tiling seamlessly in x and y. Deterministic in
   *  (variant, size, seed). */
  paint(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray
  /** Optional carved / bound border around the whole view. */
  frame?: SurfaceFrame
}

// ── Random ──────────────────────────────────────────────────────────────────

/** mulberry32 — a small seeded PRNG returning [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 0x9e3779b9
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Integer lattice hash → [0, 1). */
export function hash2(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const mod = (a: number, n: number) => ((a % n) + n) % n

// ── Periodic noise ──────────────────────────────────────────────────────────
// All noise is periodic: `px`/`py` = lattice cells across the tile. Feed it
// x = u·px, y = v·py with u, v ∈ [0, 1) the tile position and it wraps.

// Unit gradients, looked up by hash (no trig in the hot loop).
const GN = 1024
const GX = new Float32Array(GN),
  GY = new Float32Array(GN)
for (let k = 0; k < GN; k++) {
  GX[k] = Math.cos((k / GN) * 6.283185307)
  GY[k] = Math.sin((k / GN) * 6.283185307)
}
function hashU(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/** Periodic 2D gradient (Perlin) noise, ≈ [-1, 1]. */
export function pnoise(x: number, y: number, px: number, py: number, seed = 0): number {
  const xi = Math.floor(x),
    yi = Math.floor(y)
  const fx = x - xi,
    fy = y - yi
  let x0 = xi % px,
    y0 = yi % py
  if (x0 < 0) x0 += px
  if (y0 < 0) y0 += py
  let x1 = x0 + 1,
    y1 = y0 + 1
  if (x1 >= px) x1 -= px
  if (y1 >= py) y1 -= py
  const ga = hashU(x0, y0, seed) & (GN - 1),
    gb = hashU(x1, y0, seed) & (GN - 1),
    gc = hashU(x0, y1, seed) & (GN - 1),
    gd = hashU(x1, y1, seed) & (GN - 1)
  const a = GX[ga] * fx + GY[ga] * fy,
    b = GX[gb] * (fx - 1) + GY[gb] * fy,
    c = GX[gc] * fx + GY[gc] * (fy - 1),
    d = GX[gd] * (fx - 1) + GY[gd] * (fy - 1)
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  return 1.41421356 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v)
}

/** Periodic value noise, [0, 1]. Blobbier than pnoise; good for mottling. */
export function vnoise(x: number, y: number, px: number, py: number, seed = 0): number {
  const xi = Math.floor(x),
    yi = Math.floor(y)
  const fx = x - xi,
    fy = y - yi
  const x0 = mod(xi, px),
    y0 = mod(yi, py)
  const x1 = (x0 + 1) % px,
    y1 = (y0 + 1) % py
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy)
  const a = hash2(x0, y0, seed),
    b = hash2(x1, y0, seed),
    c = hash2(x0, y1, seed),
    d = hash2(x1, y1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

export interface FbmOpts {
  /** Lattice cells across the tile at the first octave (x, y). */
  px: number
  py?: number
  octaves?: number
  /** Amplitude falloff per octave (0.5 = pink). */
  gain?: number
  seed?: number
}

/** Fractal (periodic) gradient noise at tile position (u, v) ∈ [0,1)², ≈ [-1, 1].
 *  Each octave doubles the period, so the sum still tiles. */
export function fbm(u: number, v: number, o: FbmOpts): number {
  const oct = o.octaves ?? 4,
    gain = o.gain ?? 0.5,
    seed = o.seed ?? 0
  let px = o.px,
    py = o.py ?? o.px,
    amp = 1,
    sum = 0,
    norm = 0
  for (let i = 0; i < oct; i++) {
    sum += amp * pnoise(u * px, v * py, px, py, seed + i * 101)
    norm += amp
    amp *= gain
    px *= 2
    py *= 2
  }
  return sum / norm
}

/** Ridged fractal noise, [0, 1] — sharp creases (veins, cracks, fibres). */
export function ridged(u: number, v: number, o: FbmOpts): number {
  const oct = o.octaves ?? 4,
    gain = o.gain ?? 0.5,
    seed = o.seed ?? 0
  let px = o.px,
    py = o.py ?? o.px,
    amp = 1,
    sum = 0,
    norm = 0
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(pnoise(u * px, v * py, px, py, seed + i * 131))
    sum += amp * n * n
    norm += amp
    amp *= gain
    px *= 2
    py *= 2
  }
  return sum / norm
}

export interface WorleyOut {
  f1: number
  f2: number
  /** Stable hash of the nearest cell, [0, 1) — colour each cell/pebble. */
  id: number
}

/** Periodic cellular (Worley) noise; distances in cell units. Writes `out`
 *  (pass a reused object in hot loops). */
export function worley(u: number, v: number, cells: number, seed = 0, out?: WorleyOut): WorleyOut {
  const o = out || { f1: 0, f2: 0, id: 0 }
  const x = u * cells,
    y = v * cells
  const xi = Math.floor(x),
    yi = Math.floor(y)
  let f1 = 1e9,
    f2 = 1e9,
    id = 0
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i,
        cy = yi + j
      const wx = mod(cx, cells),
        wy = mod(cy, cells)
      const fx = cx + hash2(wx, wy, seed),
        fy = cy + hash2(wx, wy, seed + 7)
      const d = Math.hypot(fx - x, fy - y)
      if (d < f1) {
        f2 = f1
        f1 = d
        id = hash2(wx, wy, seed + 13)
      } else if (d < f2) f2 = d
    }
  o.f1 = f1
  o.f2 = f2
  o.id = id
  return o
}

// ── Fields (size × size Float32Arrays, all ops wrap) ───────────────────────

export function field(size: number, fill = 0): Float32Array {
  const f = new Float32Array(size * size)
  if (fill) f.fill(fill)
  return f
}

/** Fill a field from f(u, v, x, y) with u, v ∈ [0, 1) the pixel centre. */
export function fillField(
  f: Float32Array,
  size: number,
  fn: (u: number, v: number, x: number, y: number) => number
): Float32Array {
  for (let y = 0, i = 0; y < size; y++) {
    const v = (y + 0.5) / size
    for (let x = 0; x < size; x++, i++) f[i] = fn((x + 0.5) / size, v, x, y)
  }
  return f
}

/** Wrap-around box blur (separable, `passes` × ≈ a Gaussian). In place. */
export function blurWrap(f: Float32Array, size: number, radius: number, passes = 2): Float32Array {
  const r = Math.max(0, Math.round(radius))
  if (!r) return f
  const tmp = new Float32Array(size)
  const inv = 1 / (2 * r + 1)
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < size; y++) {
      const row = y * size
      let s = 0
      for (let k = -r; k <= r; k++) s += f[row + mod(k, size)]
      for (let x = 0; x < size; x++) {
        tmp[x] = s * inv
        s += f[row + mod(x + r + 1, size)] - f[row + mod(x - r, size)]
      }
      f.set(tmp, row)
    }
    for (let x = 0; x < size; x++) {
      let s = 0
      for (let k = -r; k <= r; k++) s += f[mod(k, size) * size + x]
      for (let y = 0; y < size; y++) {
        tmp[y] = s * inv
        s += f[mod(y + r + 1, size) * size + x] - f[mod(y - r, size) * size + x]
      }
      for (let y = 0; y < size; y++) f[y * size + x] = tmp[y]
    }
  }
  return f
}

/** Local cavity: height minus its blurred self (> 0 ridges, < 0 pits). */
export function cavity(h: Float32Array, size: number, radius: number): Float32Array {
  const b = blurWrap(Float32Array.from(h), size, radius)
  for (let i = 0; i < h.length; i++) b[i] = h[i] - b[i]
  return b
}

/** Visit every pixel within `r` of (cx, cy) — wrapped indices, offsets from
 *  the centre in pixels. */
export function forEachWrapped(
  size: number,
  cx: number,
  cy: number,
  r: number,
  fn: (i: number, dx: number, dy: number) => void
): void {
  const x0 = Math.floor(cx - r),
    x1 = Math.ceil(cx + r),
    y0 = Math.floor(cy - r),
    y1 = Math.ceil(cy + r)
  for (let y = y0; y <= y1; y++) {
    const wy = mod(y, size) * size
    const dy = y + 0.5 - cy
    for (let x = x0; x <= x1; x++) fn(wy + mod(x, size), x + 0.5 - cx, dy)
  }
}

// ── Carving ─────────────────────────────────────────────────────────────────
// Carve into a separate CUT field (depth ≥ 0, combined with max so crossing
// strokes don't double-dig), then subtract it from the height field.

/** V- or U-section groove along a segment (pixels, wrapping). */
export function carveSegment(
  cut: Float32Array,
  size: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  depth: number,
  profile: 'v' | 'u' = 'v'
): void {
  const dx = x1 - x0,
    dy = y1 - y0
  const L2 = dx * dx + dy * dy || 1
  const hw = width / 2
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2
  const r = Math.sqrt(L2) / 2 + hw + 1
  forEachWrapped(size, cx, cy, r, (i, ox, oy) => {
    const px = cx + ox - x0,
      py = cy + oy - y0
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / L2))
    const d = Math.hypot(px - t * dx, py - t * dy) / hw
    if (d >= 1) return
    const k = profile === 'v' ? 1 - d : Math.sqrt(1 - d * d)
    const c = depth * k
    if (c > cut[i]) cut[i] = c
  })
}

/** A polyline groove (points as [x, y, x, y, …]). */
export function carvePath(
  cut: Float32Array,
  size: number,
  pts: number[],
  width: number,
  depth: number,
  profile: 'v' | 'u' = 'v'
): void {
  for (let k = 0; k + 3 < pts.length; k += 2)
    carveSegment(cut, size, pts[k], pts[k + 1], pts[k + 2], pts[k + 3], width, depth, profile)
}

/** A round dimple / drill hole (spherical cap), radius in pixels. */
export function carveDimple(
  cut: Float32Array,
  size: number,
  cx: number,
  cy: number,
  radius: number,
  depth: number
): void {
  forEachWrapped(size, cx, cy, radius + 1, (i, dx, dy) => {
    const d2 = (dx * dx + dy * dy) / (radius * radius)
    if (d2 >= 1) return
    const c = depth * Math.sqrt(1 - d2)
    if (c > cut[i]) cut[i] = c
  })
}

/** Subtract a cut field from a height field (in place on `h`). */
export function applyCut(h: Float32Array, cut: Float32Array, scale = 1): Float32Array {
  for (let i = 0; i < h.length; i++) h[i] -= cut[i] * scale
  return h
}

// ── Colour ──────────────────────────────────────────────────────────────────

export type RGB = [number, number, number]

/** '#rrggbb' → [r, g, b] in 0..1 (sRGB, not linearised). */
export function hexRGB(hex: string): RGB {
  const h = hex.replace('#', '')
  const n = parseInt(
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h,
    16
  )
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function mixRGB(a: RGB, b: RGB, t: number, out: RGB = [0, 0, 0]): RGB {
  out[0] = a[0] + (b[0] - a[0]) * t
  out[1] = a[1] + (b[1] - a[1]) * t
  out[2] = a[2] + (b[2] - a[2]) * t
  return out
}

/** Piecewise-linear colour ramp: stops = [[t, '#hex'], …] sorted by t. */
export function ramp(stops: [number, string][]): (t: number, out?: RGB) => RGB {
  const cs = stops.map(([t, c]) => [t, hexRGB(c)] as [number, RGB])
  return (t, out = [0, 0, 0]) => {
    if (t <= cs[0][0]) return mixRGB(cs[0][1], cs[0][1], 0, out)
    for (let k = 1; k < cs.length; k++)
      if (t <= cs[k][0]) {
        const [ta, ca] = cs[k - 1],
          [tb, cb] = cs[k]
        return mixRGB(ca, cb, (t - ta) / (tb - ta || 1), out)
      }
    return mixRGB(cs[cs.length - 1][1], cs[cs.length - 1][1], 0, out)
  }
}

/** WCAG relative luminance of an sRGB colour in 0..1. */
export function relLuminance(r: number, g: number, b: number): number {
  const l = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b)
}

/** Mean / standard deviation of relative luminance over an RGBA buffer
 *  (alpha-weighted) — the surface tests keep textures calm enough for data. */
export function tileStats(rgba: Uint8ClampedArray): { mean: number; std: number; meanRGB: RGB } {
  let s = 0,
    s2 = 0,
    w = 0,
    r = 0,
    g = 0,
    b = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255
    if (!a) continue
    const R = rgba[i] / 255,
      G = rgba[i + 1] / 255,
      B = rgba[i + 2] / 255
    const L = relLuminance(R, G, B)
    s += L * a
    s2 += L * L * a
    w += a
    r += R * a
    g += G * a
    b += B * a
  }
  const mean = w ? s / w : 0
  return {
    mean,
    std: w ? Math.sqrt(Math.max(0, s2 / w - mean * mean)) : 0,
    meanRGB: w ? [r / w, g / w, b / w] : [0, 0, 0]
  }
}

// ── Shading ─────────────────────────────────────────────────────────────────

export interface ShadeOpts {
  size: number
  /** Height in PIXEL units (a groove 3 px deep = -3). */
  height: Float32Array
  /** sRGB albedo, 3 floats per pixel, 0..1. */
  albedo: Float32Array
  /** Light direction toward the light (normalised internally). Default: a
   *  raking light from the upper left, ~35° above the surface. */
  light?: [number, number, number]
  /** Multiplies the slopes (0 = flat, 1 = true pixel heights). */
  bump?: number
  /** Ambient share of the lighting (the rest is Lambert); flat areas always
   *  keep their albedo exactly. */
  ambient?: number
  /** Optional per-pixel occlusion 0..1 (1 = open) — e.g. from cavity(). */
  occlusion?: Float32Array
  /** Optional glossy highlight strength (bronze, marble, lacquer). */
  specular?: number
  /** Specular exponent (higher = tighter). */
  shininess?: number
  /** Optional alpha per pixel 0..1 (frames); default opaque. */
  alpha?: Float32Array
}

/** Light a height + albedo field into an RGBA tile (wrapping derivatives). */
export function shade(o: ShadeOpts): Uint8ClampedArray {
  const { size, height: h, albedo } = o
  const bump = o.bump ?? 1
  const amb = o.ambient ?? 0.55
  const spec = o.specular ?? 0
  const shin = o.shininess ?? 24
  let [lx, ly, lz] = o.light ?? [-0.55, -0.6, 0.58]
  const ll = Math.hypot(lx, ly, lz)
  lx /= ll
  ly /= ll
  lz /= ll
  // Blinn half vector with the viewer straight above.
  let hx = lx,
    hy = ly,
    hz = lz + 1
  const hl = Math.hypot(hx, hy, hz)
  hx /= hl
  hy /= hl
  hz /= hl
  const flat = amb + (1 - amb) * lz
  const flatSpec = Math.pow(hz, shin)
  const out = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    const yu = mod(y - 1, size) * size,
      yd = mod(y + 1, size) * size,
      yr = y * size
    for (let x = 0; x < size; x++) {
      const i = yr + x
      const xl = mod(x - 1, size),
        xr = mod(x + 1, size)
      const dx = (h[yr + xr] - h[yr + xl]) * 0.5 * bump
      const dy = (h[yd + x] - h[yu + x]) * 0.5 * bump
      const nl = Math.hypot(dx, dy, 1)
      const nx = -dx / nl,
        ny = -dy / nl,
        nz = 1 / nl
      const nDotL = Math.max(0, nx * lx + ny * ly + nz * lz)
      let k = (amb + (1 - amb) * nDotL) / flat
      if (o.occlusion) k *= o.occlusion[i]
      let s = 0
      if (spec) {
        const nh = Math.max(0, nx * hx + ny * hy + nz * hz)
        s = spec * (Math.pow(nh, shin) - flatSpec)
      }
      const j = i * 3,
        q = i * 4
      out[q] = (albedo[j] * k + s) * 255
      out[q + 1] = (albedo[j + 1] * k + s) * 255
      out[q + 2] = (albedo[j + 2] * k + s) * 255
      out[q + 3] = o.alpha ? o.alpha[i] * 255 : 255
    }
  }
  return out
}

/** A flat albedo buffer of one colour (painters usually overwrite it). */
export function albedoField(size: number, c: RGB): Float32Array {
  const a = new Float32Array(size * size * 3)
  for (let i = 0; i < a.length; i += 3) {
    a[i] = c[0]
    a[i + 1] = c[1]
    a[i + 2] = c[2]
  }
  return a
}
