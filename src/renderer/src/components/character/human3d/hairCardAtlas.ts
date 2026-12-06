// The hair-card texture atlas: what game hair is made of. Scalp hair is drawn
// as a few hundred to a few thousand CARDS (strips a centimetre or two wide
// following a groomed guide strand) instead of thousands of single-strand
// ribbons, and each card carries a whole lock of hairs in this texture.
//
// Generated here (deterministic, no asset to license or download): VARIANTS
// locks side by side, each a column `w` px wide running root (v = 0) → tip
// (v = 1). A lock is built the way a hair-card artist paints one:
//   • a DENSE core of ~200 hairs in a few overlapping sub-clumps (hairs that
//     stick together and drift together) — the card is opaque hair, not a
//     comb with gaps, so layered cards never show what is behind them as
//     patches;
//   • FEATHERED edges: toward the sides the hairs thin out into strays, so a
//     card's long edge never reads as a straight polygon edge;
//   • a POINTED, ragged end: outer hairs end first, each hair at its own
//     length, the lock gathering slightly toward its tip;
//   • BAKED self-shadowing: hairs are composited front to back and each one is
//     lit by what the hairs in front of it let through, so hair seen through a
//     gap sits in the shade of the hair around it (the lighting and shadow
//     inside a lock, which the shader can't resolve at card scale).
//
// Channels (RGBA8):
//   R  baked shade: per-hair brightness × the self-shadow from the hairs in
//      front (0 = deep in the lock, 1 = a lit front hair)
//   G  per-hair random id (colour / grey / highlight-shift variation per hair)
//   B  depth in the lock: 0 = a hair at the back … 1 = in front
//   A  coverage
// Colour comes from the hair state in the shader (the texture is achromatic),
// so one atlas serves every colour.
//
// Pure: no THREE / DOM. Tests: tests/human3dHair.test.js

export interface HairAtlas {
  width: number
  height: number
  variants: number
  data: Uint8Array<ArrayBuffer>
}

export interface AtlasOptions {
  variants?: number
  /** Width of one lock column (px). */
  w?: number
  height?: number
  /** Hairs per lock. */
  hairs?: number
  seed?: number
}

function mulberry(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Box-Muller normal sample. */
function gauss(R: () => number) {
  const u = Math.max(1e-9, R())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R())
}

interface Hair {
  /** Across the lock at the root (−0.5 … 0.5 of the width). */
  xn: number
  /** The sub-clump centre it gathers toward (−0.5 … 0.5). */
  cx: number
  start: number
  end: number
  thick: number
  br: number
  hid: number
  /** Depth in the lock: 0 back … 1 front. */
  lay: number
  amp: number
  wl: number
  ph: number
  amp2: number
  wl2: number
  ph2: number
  /** Strays drift across the lock (px per unit height). */
  slant: number
}

export function makeHairAtlas(opts: AtlasOptions = {}): HairAtlas {
  const V = opts.variants ?? 12
  const W = opts.w ?? 128
  const H = opts.height ?? 1024
  const N = opts.hairs ?? 240
  const width = V * W
  const R = mulberry(opts.seed ?? 20261107)
  // front-to-back ("under") compositing accumulators
  const keep = new Float32Array(width * H).fill(1) // Π(1 − c) of the hairs in front
  const shade = new Float32Array(width * H)
  const id = new Float32Array(width * H)
  const layer = new Float32Array(width * H)
  for (let v = 0; v < V; v++) {
    const x0col = v * W
    // Sub-clumps: overlapping bands across the core (structure that still
    // reads at mid distance, where single hairs average out to a tone)
    const K = 4 + Math.floor(R() * 4)
    const subs: {
      c: number
      w: number
      b: number
      e: number
      amp: number
      wl: number
      ph: number
    }[] = []
    for (let k = 0; k < K; k++)
      subs.push({
        c: -0.36 + (0.72 * (k + 0.5)) / K + (R() - 0.5) * (0.3 / K),
        w: (0.55 + R() * 0.35) / K,
        b: 0.82 + R() * 0.26,
        e: 0.84 + R() * 0.17,
        amp: 0.6 + R() * 2.0,
        wl: 300 + R() * 520,
        ph: R() * 6.283
      })
    // Wisps: 5–15 hairs that lie together — the streaks you actually see on
    // real hair at arm's length (single hairs are far below a pixel). They
    // tile the lock side by side (dense: no see-through gaps), each with its
    // own brightness and highlight id, so the structure survives the
    // texture's mip filtering; a sub-clump is a run of neighbouring wisps
    // drifting together.
    const NW = 14 + Math.floor(R() * 7)
    const wisps: { sub: number; c: number; s: number; b: number; id: number; ph: number }[] = []
    for (let m = 0; m < NW; m++) {
      const c = -0.43 + (0.86 * (m + 0.5)) / NW + (R() - 0.5) * (0.5 / NW)
      // the sub-clump whose centre is nearest
      let k = 0
      for (let j = 1; j < K; j++) if (Math.abs(subs[j].c - c) < Math.abs(subs[k].c - c)) k = j
      wisps.push({
        sub: k,
        c,
        s: (0.42 + R() * 0.25) / NW,
        b: 0.72 + R() * 0.42,
        id: R(),
        ph: R() * 6.283
      })
    }
    const hairs: Hair[] = []
    for (let h = 0; h < N; h++) {
      const stray = R() < 0.12
      const wisp = wisps[Math.floor(R() * wisps.length)]
      const sub = subs[wisp.sub]
      // across the lock: inside its wisp; strays anywhere, wider — the
      // feathered edge of the lock
      const xn = stray
        ? Math.max(-0.48, Math.min(0.48, gauss(R) * 0.27))
        : Math.max(-0.47, Math.min(0.47, wisp.c + gauss(R) * wisp.s))
      // the outer hairs are shorter: the lock's end tapers to a ragged point
      const edge = Math.abs(xn) * 2
      // a wisp is a little round bundle: its flank hairs turn away from the
      // light (bright core, darker sides — the streak structure of real hair)
      const wr = stray ? 0 : Math.min(1, Math.abs(xn - wisp.c) / (2 * wisp.s))
      const end =
        H *
        Math.min(1, (stray ? 0.93 : sub.e) - edge * edge * 0.3 - Math.pow(R(), 1.6) * 0.16 + 0.05)
      hairs.push({
        xn,
        cx: stray ? xn * 0.6 : (sub.c + wisp.c) * 0.5,
        // (a tight stagger: the lock spans 40 cm on long hair, and a sparse
        // root stretch there opens the parting into a centimetre of scalp)
        start: H * R() * 0.008,
        end,
        // finer toward the feathered edges
        thick: (0.6 + R() * 0.55) * (1 - 0.3 * edge * edge),
        br:
          (0.9 + 0.1 * Math.pow(R(), 0.6)) * (stray ? 0.88 : sub.b * wisp.b) * (1 - 0.4 * wr * wr),
        hid: stray ? R() : wisp.id * 0.8 + R() * 0.2,
        // the core sits in front, strays + edge hairs further back (a lock
        // is rounder than its card)
        lay: Math.min(1, Math.max(0, R() * 0.75 + 0.25 * (1 - edge) - (stray ? 0.2 : 0))),
        amp: stray ? 0.8 + R() * 2.4 : sub.amp,
        wl: stray ? 260 + R() * 520 : sub.wl,
        ph: stray ? R() * 6.283 : sub.ph + (wisp.ph - 3.14) * 0.08,
        amp2: R() * 0.6,
        wl2: 60 + R() * 90,
        ph2: R() * 6.283,
        slant: stray ? (R() - 0.5) * 0.05 : 0
      })
    }
    // front to back. The self-shadow is AREA-based: a hair is lit by what
    // the hairs in front of it AROUND it let through (a coarse coverage grid,
    // CW × CH px cells, sampled bilinearly) — where a back hair shows, nothing
    // is in front at that very pixel, yet it sits in the lock's shade
    hairs.sort((a, b) => b.lay - a.lay)
    const gw = Math.ceil(W / CW) + 1
    const gh = Math.ceil(H / CH) + 1
    const tauC = new Float32Array(gw * gh)
    const own = new Float32Array(gw * gh)
    const front = (x: number, y: number) => {
      const fx = Math.max(0, Math.min(gw - 1.001, x / CW - 0.5))
      const fy = Math.max(0, Math.min(gh - 1.001, y / CH - 0.5))
      const ix = Math.floor(fx)
      const iy = Math.floor(fy)
      const tx = fx - ix
      const ty = fy - iy
      const o = iy * gw + ix
      const t =
        (tauC[o] * (1 - tx) + tauC[o + 1] * tx) * (1 - ty) +
        (tauC[o + gw] * (1 - tx) + tauC[o + gw + 1] * tx) * ty
      return Math.exp(-t)
    }
    for (const hr of hairs) {
      const x0 = W * (0.5 + hr.xn)
      const cx = W * (0.5 + hr.cx)
      const y0 = Math.floor(hr.start)
      const y1 = Math.min(H - 1, Math.ceil(hr.end))
      own.fill(0)
      for (let y = y0; y <= y1; y++) {
        const t = y / H
        // toward the tip each hair gathers into its sub-clump, and the lock
        // narrows a little as a whole
        const g = 1 - 0.5 * Math.pow(t, 1.4)
        const xs = cx + (x0 - cx) * g + hr.slant * y
        const x =
          W * 0.5 +
          (xs - W * 0.5) * (1 - 0.18 * t * t) +
          hr.amp * Math.sin((y / hr.wl) * 6.283 + hr.ph) +
          hr.amp2 * Math.sin((y / hr.wl2) * 6.283 + hr.ph2)
        // fade in at the root, thin + fade out over the last stretch
        const fin = Math.min(1, (y - hr.start) / 3)
        const fout = Math.min(1, (hr.end - y) / Math.max(10, (hr.end - hr.start) * 0.09))
        const a = Math.max(0, Math.min(1, fin)) * Math.max(0, Math.min(1, fout))
        if (a <= 0) continue
        const tw = hr.thick * (0.5 + 0.5 * Math.min(1, (hr.end - y) / 50))
        const lo = Math.max(0, Math.floor(x - tw - 1))
        const hi = Math.min(W - 1, Math.ceil(x + tw + 1))
        // the light reaching this stretch of the hair through the lock
        const area = front(x, y)
        for (let ix = lo; ix <= hi; ix++) {
          // box-filtered coverage of a hair `tw` wide over this pixel
          const d = Math.abs(ix + 0.5 - x)
          const c = Math.max(0, Math.min(1, tw * 0.5 + 0.5 - d)) * a
          if (c <= 0) continue
          const o = y * width + x0col + ix
          const k = keep[o]
          // lit by what the hairs in front let through (self-shadow)
          const lit = hr.br * (0.3 + 0.7 * Math.min(k, area))
          const vis = k * c
          shade[o] += vis * lit
          id[o] += vis * hr.hid
          layer[o] += vis * hr.lay
          keep[o] = k * (1 - c)
          own[Math.floor(y / CH) * gw + Math.floor(ix / CW)] += c
        }
      }
      // this hair now shades the ones behind it
      for (let i = 0; i < own.length; i++) if (own[i]) tauC[i] += own[i] * (SHADOW_K / (CW * CH))
    }
  }
  const data = new Uint8Array(width * H * 4)
  for (let i = 0; i < width * H; i++) {
    const cov = 1 - keep[i]
    // channels were accumulated weighted by visibility: normalize by coverage
    const inv = cov > 1e-4 ? 1 / cov : 0
    data[i * 4] = Math.round(Math.min(1, shade[i] * inv) * 255)
    data[i * 4 + 1] = Math.round(Math.min(1, id[i] * inv) * 255)
    data[i * 4 + 2] = Math.round(Math.min(1, layer[i] * inv) * 255)
    data[i * 4 + 3] = Math.round(cov * 255)
  }
  return { width, height: H, variants: V, data }
}

/** The self-shadow grid's cell (px) and optical depth of a fully covered cell. */
const CW = 4
const CH = 8
const SHADOW_K = 2.8

let cached: HairAtlas | null = null

/** The shared atlas (built once, ~0.2 s). */
export function hairAtlas(): HairAtlas {
  return (cached ||= makeHairAtlas())
}
