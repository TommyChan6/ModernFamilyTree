// Surface: wood — a panel of hand-finished boards. Light = oak (pale, warm,
// ring-porous with medullary-ray flecks), dark = walnut darkening toward
// ebony. Boards run horizontally with thin seams and staggered butt joints;
// each board has its own log: growth rings cut by the board's plane give the
// flat-sawn "cathedral" arches (or near-straight lines when the board was cut
// far from the pith), knots bend the grain around themselves, and a plane or
// adze has left a whisper of tool relief. The frame is a carved border: a
// Norse four-strand plait in raised relief on a ground cut down by the gouge,
// with carved rosettes in corner blocks.
import { cavity, fbm, hash2, hexRGB, pnoise, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceTone, SurfaceVariant } from './core'
import {
  bandAt,
  clamp01,
  forBorder,
  lowField,
  mixSeed,
  smoothstep,
  torusTable,
  wrapD,
  wrapI
} from './_earthwood'
import type { BandPos } from './_earthwood'

const TONES: Record<SurfaceVariant, SurfaceTone> = {
  light: {
    base: '#d4b992',
    ink: '#2e2013',
    relief: { shadow: 'rgba(58, 34, 14, 0.45)', light: 'rgba(255, 240, 214, 0.55)' }
  },
  dark: {
    base: '#442d1e',
    ink: '#d5b98f',
    relief: { shadow: 'rgba(0, 0, 0, 0.62)', light: 'rgba(255, 210, 160, 0.13)' }
  }
}

interface Species {
  early: RGB
  late: RGB
  pore: RGB
  ray: RGB
  knot: RGB
  seam: RGB
  /** Latewood share of the colour swing (ring contrast). */
  ring: number
  pores: number
  rays: number
  /** Where latewood starts within a ring (0..1) — later = narrower band. */
  lw0: number
  /** Strength of the fine in-ring lines / long fibre streaks. */
  fine: number
  fib: number
  /** Pore length along the grain (px at 512). */
  poreLen: number
  /** Ring spacing range in px at 512. */
  lambda: [number, number]
  /** Tool marks: cell length along / across the grain, depth (px at 512). */
  tool: [number, number, number]
  /** Board-to-board tone spread. */
  spread: number
}

const SPECIES: Record<SurfaceVariant, Species> = {
  // Oak: pale earlywood full of pores, a firmer latewood band, ray flecks.
  light: {
    early: hexRGB('#d9bf98'),
    late: hexRGB('#cdb089'),
    pore: hexRGB('#a8865e'),
    ray: hexRGB('#b99366'),
    knot: hexRGB('#7e4f2c'),
    seam: hexRGB('#76593a'),
    ring: 1,
    pores: 1,
    rays: 1,
    lw0: 0.58,
    fine: 0.02,
    fib: 0.02,
    poreLen: 1.6,
    lambda: [7, 12],
    tool: [150, 26, 0.8],
    spread: 0.018
  },
  // Walnut: chocolate with darker figure, few visible pores, no flecks; the
  // adze left shorter, rounder scallops.
  dark: {
    early: hexRGB('#47301f'),
    late: hexRGB('#352317'),
    pore: hexRGB('#2a1b11'),
    ray: hexRGB('#3e2a1b'),
    knot: hexRGB('#1a110b'),
    seam: hexRGB('#0c0806'),
    ring: 1,
    pores: 0.8,
    rays: 0,
    lw0: 0.7,
    fine: 0.035,
    fib: 0.07,
    poreLen: 7,
    lambda: [8, 14],
    tool: [38, 24, 0.85],
    spread: 0.07
  }
}

interface Segment {
  start: number
  len: number
  seed: number
  tone: number
  warm: number
  /** Pith position across the board (px from the board centre line). */
  pq: number
  /** Distance of the board's plane from the pith, and its taper along s. */
  z0: number
  k: number
  lambda: number
  phase: number
  /** Where this board samples the shared warp fields (px). */
  ox: number
  oy: number
}

interface Row {
  y0: number
  y1: number
  segs: Segment[]
}

interface Knot {
  x: number
  y: number
  r: number
  /** Outline wobble phases and the angle of its drying check. */
  ph1: number
  ph2: number
  check: number
}

// ── The tile ────────────────────────────────────────────────────────────────

function layoutBoards(size: number, sc: number, R: () => number, sp: Species): Row[] {
  const count = 5 + (R() < 0.5 ? 1 : 0)
  const w: number[] = []
  for (let k = 0; k < count; k++) w.push(0.8 + R() * 0.45)
  const tot = w.reduce((a, b) => a + b, 0)
  const rows: Row[] = []
  let acc = 0,
    prev = -1
  let lastJ: number[] = []
  for (let k = 0; k < count; k++) {
    const y0 = Math.round((acc / tot) * size)
    acc += w[k]
    const y1 = Math.round((acc / tot) * size)
    // Butt joints: one or two per board, never lined up with the board above.
    const nj = R() < 0.65 ? 1 : 2
    const joints: number[] = []
    for (let tries = 0; joints.length < nj && tries < 40; tries++) {
      const x = R() * size
      const near = (o: number) => Math.abs(wrapD(x - o, size)) < size * 0.16
      if (lastJ.some(near) || joints.some((o) => Math.abs(wrapD(x - o, size)) < size * 0.35))
        continue
      joints.push(Math.round(x))
    }
    if (!joints.length) joints.push(Math.round(wrapI(prev + size / 2, size)))
    joints.sort((a, b) => a - b)
    prev = joints[0]
    lastJ = joints
    const segs: Segment[] = joints.map((j, n) => {
      const next = joints[(n + 1) % joints.length] + (n + 1 === joints.length ? size : 0)
      const h = y1 - y0
      const flat = R() < 0.7
      const lam = (sp.lambda[0] + R() * (sp.lambda[1] - sp.lambda[0])) * sc
      return {
        start: j,
        len: next - j,
        seed: Math.floor(R() * 1e9),
        tone: 1 + (R() * 2 - 1) * sp.spread,
        warm: (R() * 2 - 1) * 0.5,
        // Flat-sawn boards are cut tangent to the rings a few rings out from
        // the pith, and a log tapers, so the plane climbs through the rings
        // along the board: nested cathedral arches. Rift boards sit beside
        // the pith: rings cross the board as near-straight lines.
        pq: flat ? (R() * 2 - 1) * h * 0.35 : (R() < 0.5 ? -1 : 1) * (1.2 + R() * 1.6) * h,
        z0: flat ? (2 + R() * 5) * lam : (0.5 + R() * 2.5) * lam,
        k: (R() < 0.5 ? -1 : 1) * (flat ? 0.06 + R() * 0.08 : 0.004 + R() * 0.01),
        lambda: lam,
        phase: R(),
        ox: Math.floor(R() * size),
        oy: Math.floor(R() * size)
      }
    })
    rows.push({ y0, y1, segs })
  }
  return rows
}

function paintTile(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const sc = size / 512
  const sp = SPECIES[variant]
  const dark = variant === 'dark'
  const S = mixSeed(seed, 0x700d)
  const R = rng(S)
  const n = size * size
  const rows = layoutBoards(size, sc, R, sp)
  const rowOf = new Int32Array(size)
  for (let r = 0; r < rows.length; r++) for (let y = rows[r].y0; y < rows[r].y1; y++) rowOf[y] = r
  // Which board segment owns each column of each row (the joint just left).
  const segOf = new Uint8Array(rows.length * size)
  for (let r = 0; r < rows.length; r++) {
    const segs = rows[r].segs
    for (let x = 0; x < size; x++) {
      let best = 0
      for (let k = 1; k < segs.length; k++)
        if (wrapI(x - segs[k].start, size) < wrapI(x - segs[best].start, size)) best = k
      segOf[r * size + x] = best
    }
  }

  // At most one small, quiet knot per tile (more read as a polka-dot grid
  // once the tile repeats); walnut goes without.
  const knots: Knot[] = []
  const nk = variant === 'dark' ? 0 : 1
  for (let k = 0; k < nk; k++) {
    const row = rows[Math.floor(R() * rows.length)]
    const r = (6 + R() * 3.5) * sc
    const hh = row.y1 - row.y0
    const y = row.y0 + hh / 2 + (R() * 2 - 1) * Math.max(0, hh / 2 - r * 2.2)
    // Keep it off the butt joints (a knot cut in half by a joint reads as a
    // mistake, not as wood).
    let x = R() * size
    for (
      let tries = 0;
      tries < 12 && row.segs.some((sg) => Math.abs(wrapD(x - sg.start, size)) < r * 4);
      tries++
    )
      x = R() * size
    knots.push({ x, y, r, ph1: R() * 6.28, ph2: R() * 6.28, check: R() * 6.28 })
  }

  const h = new Float32Array(n)
  const albedo = new Float32Array(n * 3)
  // Slow board-wide colour drift (mineral streaks, sap stain).
  const drift = lowField(size, 4, (u, v) =>
    fbm(2 * u + v, 2 * v - u, { px: 2, octaves: 3, seed: S + 5 })
  )
  // Grain warps: slow, so a coarse grid (constant cell count at any size)
  // is plenty — they steer the rings, they aren't shaded themselves.
  const dv = Math.max(1, 4 * sc)
  const warpQ = lowField(size, dv, (u, v) => fbm(u, v, { px: 2, py: 6, octaves: 3, seed: S + 20 }))
  const warpQf = lowField(size, dv, (u, v) =>
    fbm(u, v, { px: 9, py: 14, octaves: 2, seed: S + 21 })
  )
  const warpZ = lowField(size, dv, (u, v) => fbm(u, v, { px: 4, py: 5, octaves: 2, seed: S + 22 }))
  const finePh = lowField(size, dv, (u, v) =>
    fbm(u, v, { px: 5, py: 20, octaves: 1, seed: S + 23 })
  )
  // The joint reads mostly through the light on its eased arrises; the gap
  // itself is a hairline, so the panel stays calm under the data.
  // Half the gap's width; a pixel's seam darkness is how much of it the gap
  // covers (box-filtered), so the line weighs the same at every tile size.
  const gapHalf = 0.32 * sc,
    ease = 4.5 * sc
  const [tl, tq, td] = sp.tool
  const tL = tl * sc,
    tQ = tq * sc,
    tD = td * sc

  for (let y = 0, i = 0; y < size; y++) {
    const row = rows[rowOf[y]]
    const hh = row.y1 - row.y0
    const q = y + 0.5 - (row.y0 + hh / 2)
    const dyEdge = Math.min(y + 0.5 - row.y0, row.y1 - y - 0.5)
    for (let x = 0; x < size; x++, i++) {
      const seg = row.segs[segOf[rowOf[y] * size + x]]
      const s = wrapI(x - seg.start, size) + 0.5
      const lam = seg.lambda
      const us = s / size
      // Grain warp: the log's own wobble, slow along, quicker across.
      // Each board reads the shared warp fields at its own offset, so boards
      // differ without paying for per-board noise.
      const wi = wrapI(y + seg.oy, size) * size + wrapI(x + seg.ox, size)
      const wq = (warpQ[wi] * 7 + warpQf[wi] * 2.2) * sc
      const wz = warpZ[wi] * lam * 0.9
      let qq = q - seg.pq + wq
      let knotCore = 0,
        knotTone = 0
      for (const kn of knots) {
        const dx = wrapD(x + 0.5 - kn.x, size),
          dy = wrapD(y + 0.5 - kn.y, size)
        if (Math.abs(dx) > kn.r * 14 || Math.abs(dy) > kn.r * 5) continue
        // Potential flow round a cylinder: the stream function q(1 − r²/ρ²)
        // bends the grain lines around the knot, stretched along the board.
        const ex = dx / 2.4
        const rho2 = ex * ex + dy * dy
        const r2 = kn.r * kn.r
        const fall = Math.exp(-rho2 / (r2 * 22))
        if (rho2 > r2) qq -= ((dy * r2) / rho2) * 1.25 * fall
        else qq -= dy * 1.25 * fall
        // The knot: a branch cut obliquely, so an oval along the grain with a
        // wobbly outline; darkest at its bark ring, resin tails trailing
        // along the grain, often a radial drying check.
        const th = Math.atan2(dy, dx / 1.3)
        const rim =
          kn.r * (1 + 0.06 * Math.sin(3 * th + kn.ph1) + 0.035 * Math.sin(5 * th + kn.ph2))
        const rd = Math.hypot(dx / 1.3, dy) / rim
        let tone = 0.16 * Math.exp(-(dy * dy) / (r2 * 0.4) - (dx * dx) / (r2 * 18)) + 0.08 * fall
        if (rd < 1.08) {
          const inner = 0.42 + 0.1 * Math.sin(rd * 15 + 1.5 * Math.sin(2 * th + kn.ph2))
          const bark = Math.exp(-((rd - 0.94) * (rd - 0.94)) / 0.006) * 0.4
          let da = Math.abs(th - kn.check)
          if (da > Math.PI) da = 2 * Math.PI - da
          const crack = rd < 0.85 && da * rd * kn.r < 0.55 * sc ? 0.35 : 0
          const k = smoothstep(1.08, 0.98, rd)
          tone = Math.max(tone, k * Math.min(0.85, inner + bark + crack))
          knotCore = Math.max(knotCore, k * (1 - rd * 0.5) - crack * 2)
        }
        knotTone = Math.max(knotTone, tone)
      }
      const zz = Math.abs(seg.z0 + seg.k * s + wz)
      const rad0 = Math.sqrt(qq * qq + zz * zz) + 1e-6
      const rad = rad0 / lam
      // Ring width on the board (px per year, from the analytic gradient):
      // where the plane runs tangent to a ring the band spreads into a broad
      // flame, which reads as a cartoon blob at full contrast — soften it.
      const ringPx = (lam * rad0) / Math.hypot(qq, zz * seg.k + 1e-3)
      const contrast = 0.45 + 0.55 * smoothstep(70 * sc, 22 * sc, ringPx)
      // Years differ: ring widths wobble (two incommensurate sines; kept
      // monotonic — their slopes sum to < 1).
      const rr =
        rad +
        0.14 * Math.sin(rad * 0.93 + seg.phase * 6.28) +
        0.07 * Math.sin(rad * 2.31 + us * 9 + seg.phase * 17) +
        seg.phase
      const fr = rr - Math.floor(rr)
      // Earlywood darkens into a narrow latewood band, then snaps back at the
      // ring boundary — a crisp line on one side, a soft one on the other.
      let lw = smoothstep(sp.lw0, 0.97, fr)
      lw *= Math.sqrt(lw)
      // Finer lines inside each ring (vessel rows, density steps), so the
      // figure reads as many hairlines rather than flat bands.
      const fine = Math.sin(rr * 31.4159 + finePh[wi] * 3)
      // Long fibre streaks along the board.
      const fib = pnoise(us * 6, ((y + wq) / size) * 220, 6, 4096, seg.seed + 2)
      let pore = 0
      if (sp.pores && fr < 0.26) {
        // Ring-porous oak: rows of open vessels in the earlywood.
        const pv = pnoise(s / (sp.poreLen * sc), qq / (0.7 * sc), 4096, 4096, seg.seed + 3)
        pore = sp.pores * smoothstep(0.5, 0.68, pv) * (1 - smoothstep(0.06, 0.26, fr))
      }
      let ray = 0
      if (sp.rays) {
        // Medullary rays: short spindles along the grain.
        const cs = 15 * sc,
          cq = 3.2 * sc
        const ci = Math.floor(s / cs),
          cj = Math.floor(qq / cq)
        const hsh = hash2(ci, cj, seg.seed + 4)
        if (hsh < 0.16) {
          const len = cs * (0.18 + hash2(ci, cj, seg.seed + 5) * 0.27)
          const cx = (ci + 0.5) * cs + (hash2(ci, cj, seg.seed + 6) - 0.5) * (cs - 2 * len)
          const cy = (cj + 0.5) * cq
          const a = (s - cx) / len,
            b = (qq - cy) / (0.55 * sc)
          ray = sp.rays * clamp01(1 - a * a - b * b)
        }
      }
      // Tool relief: plane tracks (oak) / adze scallops (walnut), staggered.
      const ti = Math.floor(qq / tQ)
      const off = hash2(ti, 0, seg.seed + 7) * tL
      const ts = Math.floor((s + off) / tL)
      const fs = (s + off) / tL - ts - 0.5,
        fq = qq / tQ - ti - 0.5
      const scoop = Math.max(0, 1 - 4 * (fs * fs * 0.6 + fq * fq))
      // Seams and eased arrises at the board edges and butt joints.
      const dxEdge = Math.min(s, seg.len - s)
      const de = Math.min(dyEdge, dxEdge)
      let seam = 0
      let hgt =
        -scoop * tD + lw * 0.22 * sc - fib * 0.12 * sc - pore * 0.35 * sc + knotCore * 0.22 * sc
      if (de < ease) {
        const e = 1 - de / ease
        hgt -= e * e * 0.85 * sc
        seam = clamp01(gapHalf + 0.5 - de)
        hgt -= seam * 2 * sc
      }
      h[i] = hgt

      // Albedo.
      const t = sp.ring * lw * contrast
      let r = sp.early[0] + (sp.late[0] - sp.early[0]) * t
      let g = sp.early[1] + (sp.late[1] - sp.early[1]) * t
      let b = sp.early[2] + (sp.late[2] - sp.early[2]) * t
      const tone =
        seg.tone * (1 + drift[i] * 0.05) * (1 + fib * sp.fib) * (1 - sp.fine * fine * (1 - lw))
      r *= tone * (1 + seg.warm * 0.03)
      g *= tone
      b *= tone * (1 - seg.warm * 0.05)
      if (pore) {
        r += (sp.pore[0] - r) * pore * 0.6
        g += (sp.pore[1] - g) * pore * 0.6
        b += (sp.pore[2] - b) * pore * 0.6
      }
      if (ray) {
        r += (sp.ray[0] - r) * ray * 0.55
        g += (sp.ray[1] - g) * ray * 0.55
        b += (sp.ray[2] - b) * ray * 0.55
      }
      if (knotTone > 0.005) {
        const kt = knotTone * 0.6
        r += (sp.knot[0] - r) * kt
        g += (sp.knot[1] - g) * kt
        b += (sp.knot[2] - b) * kt
      }
      if (seam) {
        const k = seam * 0.7
        r += (sp.seam[0] - r) * k
        g += (sp.seam[1] - g) * k
        b += (sp.seam[2] - b) * k
      }
      const j = i * 3
      albedo[j] = r
      albedo[j + 1] = g
      albedo[j + 2] = b
    }
  }
  return shade({
    size,
    height: h,
    albedo,
    bump: 0.72,
    ambient: 0.6,
    specular: dark ? 0.05 : 0.035,
    shininess: 30
  })
}

// ── The frame: a carved Norse plait ─────────────────────────────────────────
// Why a plait: interlace is THE carved-wood border of the north (stave
// church portals, Urnes-style panels, chests), it reads at a glance even at
// 40 px, and unlike a key-fret (taken by the stone stele) it shows off what
// wood relief does best — rounded strands passing over and under, with the
// gouge-cut ground in deep shadow between them.
//
// Geometry: three strands, each the same rounded zigzag a = H·g(t − k·p) bouncing
// between the band's edges, with T = n·p so neighbours sit p apart. Strands
// cross every p/2 along t; making the RISING strand the upper one at even
// crossing columns gives true over-under alternation along every
// strand, through the bounces (checked by simulation; for three strands the
// columns are centred on t = p/4 + m·p/2). The pattern repeats
// every p, so p = E / round(E / p₀) tiles the band seamlessly.

const SLICE = 0.1875
const STRANDS = 3

interface FrameWood {
  early: RGB
  late: RGB
  ground: RGB
  shadow: RGB
  /** How much carved recesses darken (old wax and dust). */
  recess: number
}

const FRAME_WOOD: Record<SurfaceVariant, FrameWood> = {
  light: {
    early: hexRGB('#cfae82'),
    late: hexRGB('#b8935f'),
    ground: hexRGB('#8d6a44'),
    shadow: hexRGB('#2a1a0c'),
    recess: 0.42
  },
  dark: {
    early: hexRGB('#4a3222'),
    late: hexRGB('#331f14'),
    ground: hexRGB('#1d120b'),
    shadow: hexRGB('#000000'),
    recess: 0.45
  }
}

function paintFrame(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const sc = size / 512
  const fw = FRAME_WOOD[variant]
  const dark = variant === 'dark'
  const n = size * size
  const B = Math.round(SLICE * size)
  const E = size - 2 * B

  // Across the band (px at 512, from the outer edge in).
  const TOP = 10 * sc // frame surface height above the panel
  const outerW = 11 * sc // outer rounded moulding
  const g0 = 14 * sc,
    g1 = 66 * sc // the sunk ground carrying the plait
  const GROUND = TOP - 7 * sc
  const ac = (g0 + g1) / 2
  const w = 5 * sc // strand half-width
  const gap = 2.1 * sc
  const H = (g1 - g0) / 2 - w - 2.2 * sc
  // Spacing chosen so the strands cross at ~50°.
  const p = E / Math.max(1, Math.round(E / ((4.5 * H) / STRANDS)))
  const T = STRANDS * p
  const RHO = 0.8
  const ASR = Math.asin(RHO)
  const beadA = 72 * sc,
    beadB = 79 * sc
  const coveEnd = 88 * sc
  const shadowEnd = B

  // Corner blocks: plinth with a carved rosette.
  const bs0 = 12 * sc,
    bs1 = 70 * sc
  const bc = (bs0 + bs1) / 2

  const h = new Float32Array(n)
  const alpha = new Float32Array(n)
  const recess = new Float32Array(n)
  const grainT = new Float32Array(n)
  const tArr = new Float32Array(n)
  const shadowA = new Float32Array(n)
  const bp: BandPos = { band: 0, a: 0, t: 0 }
  const gE = (k: number) => Math.max(1, Math.round((k * E) / size))
  const gq = gE(9)

  // Strand centre line and slope at t (rounded zigzag via asin(ρ·sin)).
  const k2 = (2 * Math.PI) / T
  const strandAt = (t: number, out: Float32Array) => {
    const x = k2 * t
    const sn = Math.sin(x)
    const den = Math.sqrt(1 - RHO * RHO * sn * sn)
    out[0] = (H * Math.asin(RHO * sn)) / ASR
    out[1] = (H * RHO * Math.cos(x) * k2) / (den * ASR)
  }
  const tmp = new Float32Array(2)
  const dists = new Float32Array(STRANDS),
    slopes = new Float32Array(STRANDS)

  /** A strand's height above the ground at distance d from its centre line:
   *  rounded top, steep cut walls, a median groove down the strand. */
  const strandH = (d: number): number => {
    const prof = smoothstep(w + 0.6 * sc, w - 1.3 * sc, d)
    if (prof <= 0) return 0
    const dd = d / (w + 0.6 * sc)
    const dome = Math.sqrt(Math.max(0, 1 - dd * dd))
    const groove = Math.max(0, 1 - d / (1.1 * sc)) * 1.1 * sc
    return prof * ((TOP - 0.6 * sc - GROUND) * (0.72 + 0.28 * dome)) - groove * prof
  }

  /** Height of the plait at band coords (t, a) — absolute (GROUND … TOP). */
  const plait = (t: number, a: number): number => {
    const y = a - ac
    for (let k = 0; k < STRANDS; k++) {
      strandAt(t - k * p, tmp)
      dists[k] = Math.abs(y - tmp[0]) / Math.sqrt(1 + tmp[1] * tmp[1])
      slopes[k] = tmp[1]
    }
    let i1 = 0
    for (let k = 1; k < STRANDS; k++) if (dists[k] < dists[i1]) i1 = k
    let i2 = i1 === 0 ? 1 : 0
    for (let k = 0; k < STRANDS; k++) if (k !== i1 && dists[k] < dists[i2]) i2 = k
    let top = i1,
      under = -1
    if (dists[i2] < w + gap + 6 * sc) {
      // Near a crossing: rising strand on top at even columns. With three
      // strands the crossings sit at t = p/4 + m·p/2 (a = ±H/3), so the
      // columns are centred there — rounding t/(p/2) would flip mid-crossing.
      const col = Math.round((t - p / 4) / (p / 2))
      const rising = slopes[i1] > 0 ? i1 : i2
      const falling = rising === i1 ? i2 : i1
      top = (col & 1) === 0 ? rising : falling
      under = top === i1 ? i2 : i1
    }
    const dt = dists[top]
    if (dt < w + 0.6 * sc) return GROUND + strandH(dt)
    if (under >= 0) {
      if (dt < w + gap) return GROUND
      // The lower strand dives toward the crossing.
      const dip = 1 - smoothstep(w + gap, w + gap + 6 * sc, dt)
      const hu = strandH(dists[under])
      return GROUND + hu * (1 - 0.55 * dip)
    }
    return GROUND
  }

  // Profile across the band outside the plait (absolute heights).
  const mould = (a: number): number => {
    if (a < outerW) {
      // Outer ovolo: rounds over from the face down to the edge.
      const e = 1 - a / outerW
      return TOP - 5 * sc * (1 - Math.sqrt(Math.max(0, 1 - e * e)))
    }
    if (a < g0) return TOP - (TOP - GROUND) * smoothstep(outerW, g0, a)
    if (a < g1) return GROUND
    if (a < g1 + 2 * sc) return GROUND + (TOP - GROUND) * smoothstep(g1, g1 + 2 * sc, a)
    if (a < beadA) return TOP
    if (a < beadB) {
      // A half-round bead between fillets.
      const m = (a - (beadA + beadB) / 2) / ((beadB - beadA) / 2)
      return (
        TOP + 1.2 * sc * Math.sqrt(Math.max(0, 1 - m * m)) - 0.8 * sc * (Math.abs(m) > 0.92 ? 1 : 0)
      )
    }
    if (a < coveEnd) {
      // A cove sweeping down to the panel.
      const f = (a - beadB) / (coveEnd - beadB)
      return TOP * (1 - Math.sin((f * Math.PI) / 2))
    }
    return 0
  }

  // Corner rosette: eight rounded petals with a vein, eight pointed sepals
  // between them, a domed boss with a drilled eye.
  const rosette = (dx: number, dy: number): number => {
    const r = Math.hypot(dx, dy)
    const R = (bs1 - bs0) / 2 - 5.5 * sc
    const boss = 5 * sc
    if (r < boss) {
      const dome = Math.sqrt(1 - (r / boss) ** 2)
      const eye = r < 1.3 * sc ? 1.2 * sc : 0
      return GROUND + (TOP - GROUND) * (0.75 + 0.25 * dome) - eye
    }
    const th = Math.atan2(dy, dx)
    let best = GROUND
    for (let layer = 0; layer < 2; layer++) {
      const off = layer ? Math.PI / 8 : 0,
        len = layer ? R * 0.72 : R,
        wid = layer ? 0.24 : 0.36,
        ht = layer ? 0.7 : 0.95
      const seg = Math.PI / 4
      const k = Math.round((th - off) / seg)
      const da = th - off - k * seg
      const along = r * Math.cos(da),
        across = Math.abs(r * Math.sin(da))
      if (along < boss * 0.7 || along > len) continue
      const f = (along - boss * 0.7) / (len - boss * 0.7)
      const halfW =
        wid * len * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.08)), 0.75) * (1 - 0.35 * f)
      if (across >= halfW) continue
      const c = across / halfW
      const dome = Math.sqrt(1 - c * c)
      const vein = Math.max(0, 1 - across / (0.9 * sc)) * 0.9 * sc * (f > 0.12 && f < 0.85 ? 1 : 0)
      const hgt =
        GROUND + (TOP - GROUND) * ht * (0.55 + 0.45 * dome) * smoothstep(0, 0.12, 1 - c) - vein
      if (hgt > best) best = hgt
    }
    return best
  }

  const reach = shadowEnd
  forBorder(size, reach, (x, y, i) => {
    bandAt(x, y, size, B, bp)
    const a = bp.a
    let hh: number
    // Corner blocks sit over the mitre.
    const cx = x + 0.5 < size / 2 ? x + 0.5 : size - x - 0.5,
      cy = y + 0.5 < size / 2 ? y + 0.5 : size - y - 0.5
    const inBlock = cx > bs0 && cx < bs1 && cy > bs0 && cy < bs1
    if (inBlock) {
      const db = Math.min(cx - bs0, bs1 - cx, cy - bs0, bs1 - cy)
      if (db < 3.5 * sc) {
        // The plinth's border fillet, chamfered at its outer edge.
        hh = TOP + 0.6 * sc - 1.4 * sc * Math.max(0, 1 - db / (1.4 * sc))
      } else if (db < 4.5 * sc) {
        hh = TOP - (TOP - GROUND) * smoothstep(3.5 * sc, 4.5 * sc, db)
      } else hh = rosette(cx - bc, cy - bc)
    } else if (a >= g0 && a < g1) {
      hh = plait(bp.t, a)
      // Soft walls where the ground meets the mouldings.
      const wall = Math.min(a - g0, g1 - a)
      if (wall < 1.5 * sc) hh = Math.max(hh, mould(a))
    } else hh = mould(a)
    // The sunk ground keeps the gouge's facets: little scoops, faceted.
    if (hh < GROUND + 0.3 * sc) {
      const gu = bp.t / E,
        gv = a / E
      hh += pnoise(gu * gE(70), gv * gE(70), gE(70), gE(70), 95) * 0.45 * sc
    }
    // The mitre between neighbouring bands: a hairline joint.
    if (!inBlock && Math.abs(cx - cy) < 0.9 * sc && a < coveEnd) hh -= 0.8 * sc
    h[i] = hh
    recess[i] = clamp01((TOP - hh) / (TOP - GROUND))
    // Grain runs along each band (periodic in t); corner blocks get their own.
    grainT[i] = inBlock ? (y + 0.5) / E : a / E
    tArr[i] = bp.t
    // Frame coverage ends at the cove; beyond it only a cast shadow — the
    // frame stands proud, the light comes from the upper left, so the top
    // and left bands throw a shadow onto the panel.
    alpha[i] = a < coveEnd ? 1 : 0
    if (a >= coveEnd - 0.5) {
      const st =
        y + 0.5 < coveEnd + 8 * sc ? 1 - smoothstep(coveEnd - 0.5, coveEnd + 7 * sc, y + 0.5) : 0
      const sl =
        x + 0.5 < coveEnd + 8 * sc ? 1 - smoothstep(coveEnd - 0.5, coveEnd + 7 * sc, x + 0.5) : 0
      shadowA[i] = Math.max(st, sl) * (dark ? 0.6 : 0.38)
    }
  })

  // Albedo: straight grain along the band, recesses darkened.
  const albedo = new Float32Array(n * 3)
  const warpAt = torusTable(Math.max(16, Math.round(E / 4)), (u, v) =>
    fbm(u, v, { px: gE(3), py: gq, octaves: 3, seed: 91 })
  )
  forBorder(size, reach, (_x, _y, i) => {
    if (!alpha[i]) return
    const u = tArr[i] / E
    const v = grainT[i]
    const warp = warpAt(u, v) * 0.02
    const rr = (v + warp) * gE(40)
    const fr = rr - Math.floor(rr)
    let lw = smoothstep(0.6, 0.97, fr)
    lw *= Math.sqrt(lw)
    const fib = pnoise(u * gE(4), (v + warp) * gE(260), gE(4), gE(260), 93)
    // Under the carving the figure matters less than the form: keep it soft.
    lw *= 0.35 + 0.65 * (1 - recess[i])
    const j = i * 3
    const rc = recess[i] * fw.recess
    for (let ch = 0; ch < 3; ch++) {
      let c = fw.early[ch] + (fw.late[ch] - fw.early[ch]) * lw * 0.45
      c *= 1 + fib * 0.03
      c += (fw.ground[ch] - c) * rc
      albedo[j + ch] = c
    }
  })
  // Crevices beside the strands and petals fall into deep shadow.
  const cav = cavity(h, size, 3 * sc)
  const occ = new Float32Array(n)
  for (let i = 0; i < n; i++) occ[i] = Math.max(0.55, Math.min(1.06, 1 + (cav[i] / sc) * 0.09))
  const out = shade({
    size,
    height: h,
    albedo,
    occlusion: occ,
    bump: 0.95,
    ambient: dark ? 0.45 : 0.5,
    specular: dark ? 0.06 : 0.05,
    shininess: 26,
    alpha
  })
  forBorder(size, reach, (_x, _y, i) => {
    const sa = shadowA[i]
    if (alpha[i] || !sa) return
    const q = i * 4
    out[q] = fw.shadow[0] * 255
    out[q + 1] = fw.shadow[1] * 255
    out[q + 2] = fw.shadow[2] * 255
    out[q + 3] = sa * 255
  })
  return out
}

export const wood: SurfaceDef = {
  id: 'wood',
  icon: 'axe',
  tones: TONES,
  paint: (variant, size, seed) => paintTile(variant, size, seed),
  frame: { slice: SLICE, paint: paintFrame }
}
