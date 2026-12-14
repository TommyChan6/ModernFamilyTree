// Surface: bamboo — 竹简, bamboo slips standing side by side (light: pale
// shaved bamboo; dark: smoked / charred slips). Each slip has its own width,
// tone and fibre striation, rounded (bevelled) long edges, a thin dark gap
// to its neighbour and a node (节) — a faint horizontal ridge — at its own
// height. Frame: the binding cords (编绳) — a twisted cord across the top
// and bottom bands with lit plies and a shadow on the slips, knotted at the
// corners with short frayed tails; the sides are the plain edges of the
// outermost slips.
import { fbm, field, hexRGB, pnoise, rng, shade } from './core'
import type { RGB, SurfaceDef, SurfaceVariant } from './core'
import { alongY, clamp01, locate, lowField, partition, smoothstep, threadLines } from './_fibre'

interface BambooLook {
  base: RGB
  /** Browner / greener ends of the per-slip tone spread. */
  warm: RGB
  cool: RGB
  /** The gap between slips (what shows between them). */
  gap: RGB
  /** Fibre lines. */
  fibre: RGB
  slipTone: number
  fibres: number
  bump: number
}

const LOOKS: Record<SurfaceVariant, BambooLook> = {
  light: {
    base: hexRGB('#d8bf86'),
    warm: hexRGB('#c9a66a'),
    cool: hexRGB('#d9c995'),
    gap: hexRGB('#94733f'),
    fibre: hexRGB('#a98a52'),
    slipTone: 0.36,
    fibres: 0.18,
    bump: 0.5
  },
  dark: {
    base: hexRGB('#2c2216'),
    warm: hexRGB('#33241a'),
    cool: hexRGB('#2a2519'),
    gap: hexRGB('#0d0905'),
    fibre: hexRGB('#1b140c'),
    slipTone: 0.6,
    fibres: 0.4,
    bump: 0.7
  }
}

/** Slip width ≈ 36 px at 512. */
const SLIPS = 14

function paintBamboo(variant: SurfaceVariant, size: number, seed: number): Uint8ClampedArray {
  const L = LOOKS[variant]
  const s = size / 512
  const n = size * size
  const r = rng(seed * 6007 + (variant === 'dark' ? 401 : 9))
  const sn = (seed * 241) % 100000
  const cuts = partition(SLIPS, size, 0.18, r)
  const tone = cuts.map(() => r())
  const bright = cuts.map(() => (r() - 0.5) * 2)
  const shift = cuts.map(() => Math.floor(r() * size))
  // one node per slip per tile, staggered
  const node = cuts.map(() => r() * size)
  const nodeW = cuts.map(() => (3 + r() * 2.5) * s)
  const gapW = 0.9 * s
  const bevel = 4.5 * s

  // fibre striation (vertical): fine dark threads + soft streaks
  const fib = alongY(size, 8 * s, (u, v) =>
    Math.max(
      threadLines(v, u, 150, size, 0.55 * s, 0.7, sn + 3) * 0.7,
      threadLines(v, u, 40, size, 0.8 * s, 0.5, sn + 4)
    )
  )
  const streak = alongY(size, 8 * s, (u, v) =>
    fbm(u, v, { px: 90, py: 3, octaves: 2, gain: 0.6, seed: sn + 5 })
  )
  const blotch = lowField(size, 64, (u, v) => fbm(u, v, { px: 4, py: 2, octaves: 3, seed: sn + 6 }))

  const H = field(size)
  const A = new Float32Array(n * 3)
  const occ = new Float32Array(n)
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const [si, off, w] = locate(cuts, size, x + 0.5)
      const e = Math.min(off, w - off) // distance to the nearer long edge
      // rounded edge → flat face; the gap itself sinks
      // a rounded shoulder: quarter-ellipse profile, softened at the foot
      const q = clamp01(e / (gapW + bevel))
      const face = Math.sqrt(1 - (1 - q) * (1 - q)) * smoothstep(0, 0.35, q)
      const inGap = 1 - smoothstep(gapW * 0.4, gapW * 1.1, e)
      // the node: a soft ridge with a fine groove on its crown
      let dy = Math.abs(y + 0.5 - node[si])
      dy = Math.min(dy, size - dy)
      const nw = nodeW[si]
      const ridge = Math.exp(-(dy * dy) / (nw * nw))
      const groove = Math.exp(-(dy * dy) / (0.5 * s * s + 0.2))
      const j0 = ((y + shift[si]) % size) * size + x
      const f = fib[j0],
        st = streak[j0]
      H[i] =
        face * 0.8 * s +
        ridge * face * 0.9 * s -
        groove * face * 0.25 * s +
        st * 0.15 * s -
        f * 0.2 * s
      occ[i] = 1 - inGap * 0.12 - (1 - face) * 0.04
      // albedo: slip tone between cool (fresh) and warm (aged)
      const t = tone[si] * L.slipTone + blotch[i] * 0.25
      let rr = L.cool[0] + (L.warm[0] - L.cool[0]) * t,
        gg = L.cool[1] + (L.warm[1] - L.cool[1]) * t,
        bb = L.cool[2] + (L.warm[2] - L.cool[2]) * t
      rr = (rr + L.base[0]) / 2
      gg = (gg + L.base[1]) / 2
      bb = (bb + L.base[2]) / 2
      const k = 1 + bright[si] * 0.025 + st * 0.035 + ridge * 0.015 - groove * 0.06
      const fk = f * L.fibres
      rr = (rr + (L.fibre[0] - rr) * fk) * k
      gg = (gg + (L.fibre[1] - gg) * fk) * k
      bb = (bb + (L.fibre[2] - bb) * fk) * k
      const g = inGap * 0.36
      const j = i * 3
      A[j] = rr + (L.gap[0] - rr) * g
      A[j + 1] = gg + (L.gap[1] - gg) * g
      A[j + 2] = bb + (L.gap[2] - bb) * g
    }
  }
  return shade({
    size,
    height: H,
    albedo: A,
    bump: L.bump,
    ambient: 0.6,
    occlusion: occ,
    specular: 0.03,
    shininess: 18
  })
}

// ── the binding cords ───────────────────────────────────────────────────────

interface CordLook {
  cord: RGB
  board: RGB
  boardAlpha: number
  shadow: number
}

const CORDS: Record<SurfaceVariant, CordLook> = {
  light: { cord: hexRGB('#86402c'), board: hexRGB('#3b2f22'), boardAlpha: 0.88, shadow: 0.42 },
  dark: { cord: hexRGB('#8a6a3a'), board: hexRGB('#070504'), boardAlpha: 0.94, shadow: 0.6 }
}

const SLICE = 0.17

function paintCords(variant: SurfaceVariant, size: number): Uint8ClampedArray {
  const C = CORDS[variant]
  const L = LOOKS[variant]
  const S = size,
    s = S / 512
  const B = Math.round(SLICE * S)
  const E = S - 2 * B
  const n = S * S
  // geometry (px at 512 → scaled)
  const endT = 11 * s // board beyond the slip ends (top / bottom)
  const sideB = 10 * s // board beyond the outer slips (left / right)
  const slipW = 34 * s // the outermost slip
  const cordY = B * 0.52 // cord centre line, from the outside
  const cordR = 7.5 * s
  const twist = E / Math.round(E / (5.2 * s)) // ply pitch (divides the edge period)
  const knotX = sideB + slipW * 0.5 // knots sit on the outer slips

  // cord coverage + height: one layer, drawn as a set of capsules (wrapless)
  const ch = new Float32Array(n) // cord height in px (0 = none)
  const cpl = new Float32Array(n) // ply bulge 0 (groove) .. 1 (crown of a ply)
  const ccv = new Float32Array(n) // coverage (antialiased silhouette)
  const put = (i: number, prof: number, rad: number, phase: number) => {
    // 2-ply twist: each ply a rounded lump, grooves between
    const f = phase - Math.floor(phase)
    const bulge = Math.sin(f * Math.PI)
    const h = prof * rad * (0.7 + 0.3 * bulge)
    if (h > ch[i]) {
      ch[i] = h
      cpl[i] = bulge
    }
    const c = smoothstep(0, 0.3, prof)
    if (c > ccv[i]) ccv[i] = c
  }
  // a cord along a polyline of [x, y] points, ply stripes along its length
  const shapes: number[] = [] // capsules [x0, y0, x1, y1, r] for the shadow pass
  const strand = (pts: number[], rad: number, phase0: number, alongX = false) => {
    let along = phase0
    for (let k = 0; k + 3 < pts.length; k += 2)
      shapes.push(pts[k], pts[k + 1], pts[k + 2], pts[k + 3], rad)
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const x0 = pts[k],
        y0 = pts[k + 1],
        x1 = pts[k + 2],
        y1 = pts[k + 3]
      const dx = x1 - x0,
        dy = y1 - y0
      const len = Math.hypot(dx, dy) || 1e-6
      const tx = dx / len,
        ty = dy / len
      const xa = Math.max(0, Math.floor(Math.min(x0, x1) - rad - 1)),
        xb = Math.min(S - 1, Math.ceil(Math.max(x0, x1) + rad + 1))
      const ya = Math.max(0, Math.floor(Math.min(y0, y1) - rad - 1)),
        yb = Math.min(S - 1, Math.ceil(Math.max(y0, y1) + rad + 1))
      for (let y = ya; y <= yb; y++)
        for (let x = xa; x <= xb; x++) {
          const px = x + 0.5 - x0,
            py = y + 0.5 - y0
          const t = px * tx + py * ty
          if (t < -rad || t > len + rad) continue
          const tc = Math.max(0, Math.min(len, t))
          const across = (px - tc * tx) * -ty + (py - tc * ty) * tx // signed
          const d = Math.hypot(px - tc * tx, py - tc * ty)
          if (d >= rad) continue
          const a = across / rad
          const h = Math.sqrt(Math.max(0, 1 - (d / rad) * (d / rad)))
          // two plies twisting: diagonal stripes (S-twist)
          put(y * S + x, h, rad, (along + (alongX ? t * tx : t)) / twist + a * 0.55)
        }
      along = alongX ? along + dx : along + len
    }
  }
  // top and bottom cords: straight, a little sag between slips (periodic)
  for (const top of [true, false]) {
    const x0 = knotX,
      x1 = S - knotX
    const yc = top ? cordY : S - cordY
    const pts = [x0, yc, x1, yc]
    // phase anchored at x = B so the band repeats with period E
    // (twist pitch must divide E: choose the nearest)
    strand(pts, cordR, x0 - B, true)
  }
  // knots + tails at the four corners
  const knot = (cx: number, cy: number, down: number, side: number) => {
    // knot: a fat round lump of cord
    const kr = cordR * 1.55
    shapes.push(cx, cy, cx, cy, kr)
    for (let y = Math.floor(cy - kr - 1); y <= cy + kr + 1; y++)
      for (let x = Math.floor(cx - kr - 1); x <= cx + kr + 1; x++) {
        if (x < 0 || y < 0 || x >= S || y >= S) continue
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
        if (d >= kr) continue
        const h = Math.sqrt(1 - (d / kr) * (d / kr))
        const ang = Math.atan2(y + 0.5 - cy, x + 0.5 - cx)
        // wraps of cord around the knot's core
        put(y * S + x, h, kr, (ang / (Math.PI * 2)) * 3 + d / (twist * 1.2))
      }
    // two short tails hanging away from the view
    for (const tl of [0, 1]) {
      const len = (tl ? 20 : 28) * s
      const A0 = tl ? 0.75 : 0.3
      const pts: number[] = []
      for (let k = 0; k <= 6; k++) {
        const t = (k / 6) * len
        const A = A0 + (k / 6) * 0.25 // the tail curls outward a little
        pts.push(cx - side * Math.sin(A) * t, cy + down * Math.cos(A) * t)
      }
      strand(pts, cordR * 0.7, tl * 3)
    }
  }
  knot(knotX, cordY, -1, 1)
  knot(S - knotX, cordY, -1, -1)
  knot(knotX, S - cordY, 1, 1)
  knot(S - knotX, S - cordY, 1, -1)

  // cord shadow: every cord capsule again, shifted down-right, soft-edged
  const sh = new Float32Array(n)
  const ox = 3 * s,
    oy = 4 * s,
    soft = 3.5 * s
  for (let k = 0; k < shapes.length; k += 5) {
    const x0 = shapes[k] + ox,
      y0 = shapes[k + 1] + oy,
      x1 = shapes[k + 2] + ox,
      y1 = shapes[k + 3] + oy,
      rad = shapes[k + 4] * 0.9
    const dx = x1 - x0,
      dy = y1 - y0
    const L2 = dx * dx + dy * dy || 1e-6
    const R = rad + soft
    const xa = Math.max(0, Math.floor(Math.min(x0, x1) - R)),
      xb = Math.min(S - 1, Math.ceil(Math.max(x0, x1) + R))
    const ya = Math.max(0, Math.floor(Math.min(y0, y1) - R)),
      yb = Math.min(S - 1, Math.ceil(Math.max(y0, y1) + R))
    for (let y = ya; y <= yb; y++)
      for (let x = xa; x <= xb; x++) {
        const px = x + 0.5 - x0,
          py = y + 0.5 - y0
        let t = (px * dx + py * dy) / L2
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const d = Math.hypot(px - t * dx, py - t * dy)
        if (d >= R) continue
        const v = smoothstep(R, rad - soft, d)
        const i = y * S + x
        if (v > sh[i]) sh[i] = v
      }
  }

  const out = new Uint8ClampedArray(n * 4)
  const lx = -0.55,
    ly = -0.6,
    lz = 0.58
  const ll = Math.hypot(lx, ly, lz)
  const acc = new Float64Array(4)
  const over = (cr: number, cg: number, cb: number, ca: number) => {
    acc[0] = cr * ca + acc[0] * (1 - ca)
    acc[1] = cg * ca + acc[1] * (1 - ca)
    acc[2] = cb * ca + acc[2] * (1 - ca)
    acc[3] = ca + acc[3] * (1 - ca)
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x
      const dTop = y + 0.5,
        dBot = S - y - 0.5,
        dL = x + 0.5,
        dR = S - x - 0.5
      if (dTop > B + 4 * s && dBot > B + 4 * s && dL > B + 4 * s && dR > B + 4 * s) continue
      acc[0] = acc[1] = acc[2] = acc[3] = 0
      const dSide = Math.min(dL, dR)
      const dEnd = Math.min(dTop, dBot)
      // 1 board beyond the slip ends / outer slips
      const beyondEnd = dEnd < endT
      const beyondSide = dSide < sideB
      if (beyondEnd || beyondSide) {
        // the slips' shadow on the board (bottom / right sides)
        const shd =
          (dBot < endT ? smoothstep(endT - 6 * s, endT, dBot) : 0) +
          (dR < sideB ? smoothstep(sideB - 6 * s, sideB, dR) : 0)
        const k = 1 - 0.6 * Math.min(1, shd)
        over(C.board[0] * k, C.board[1] * k, C.board[2] * k, C.boardAlpha)
      } else if (dSide < sideB + slipW) {
        // 2 the outermost slip (opaque), its rounded long edges + fibres
        const off = dSide - sideB
        const e = Math.min(off, slipW - off)
        const outerEdge = off < slipW / 2
        const face = Math.sin(clamp01(e / (4 * s)) * Math.PI * 0.5)
        // facing: the left slip's outer edge faces the light, the right's away
        const isLeft = dL < dR
        const lit = outerEdge === isLeft ? 1 : -1
        const slope = (1 - face) * lit
        const v = (y - B) / E
        const fl = threadLines(v, off / slipW, 10, slipW, 0.6 * s, 0.8, 71)
        const st = pnoise(off / (6 * s), v * 5, 1000, 5, 72) * 0.5
        const end = smoothstep(endT, endT + 2.5 * s, dEnd) // bevelled slip end
        let k = 1 + slope * 0.35 + st * 0.04 - fl * 0.08 - (1 - end) * 0.25
        if (dTop < dBot) k += (1 - end) * 0.5 // the top end catches the light
        const gap = 1 - smoothstep(0.4 * s, 1.4 * s, slipW - off)
        k *= 1 - gap * 0.55
        over(L.base[0] * k, L.base[1] * k, L.base[2] * k, 1)
      } else if (dSide < sideB + slipW + 2 * s) {
        // 3 the gap to the first tile slip: a soft dark line
        const t = dSide - (sideB + slipW)
        over(0, 0, 0, 0.5 * (1 - t / (2 * s)))
      }
      // the ends of the tile's slips: a shaded bevel just inside the end
      if (!beyondEnd && !beyondSide && dSide >= sideB + slipW) {
        const t = dEnd - endT
        if (t < 3 * s) {
          if (dTop < dBot) over(1, 0.97, 0.9, 0.25 * (1 - t / (3 * s)))
          else over(0, 0, 0, 0.35 * (1 - t / (3 * s)))
        }
      }
      // 4 cord shadow
      if (sh[i] > 0.01 && ccv[i] < 1) over(0, 0, 0, C.shadow * Math.min(1, sh[i]))
      // 5 the cord
      const cov = ccv[i]
      if (cov > 0) {
        const h = ch[i]
        // normal from the cord's height field (finite differences, px)
        const hx = (x + 1 < S ? ch[i + 1] : h) - (x > 0 ? ch[i - 1] : h)
        const hy = (y + 1 < S ? ch[i + S] : h) - (y > 0 ? ch[i - S] : h)
        const nx = -hx * 0.5,
          ny = -hy * 0.5
        const nl = Math.hypot(nx, ny, 1)
        const ndl = Math.max(0, (nx * lx + ny * ly + lz) / (nl * ll))
        // fibre sheen along the ply + dark grooves between plies
        let k = (0.4 + 0.8 * ndl) * (0.55 + 0.45 * cpl[i])
        k += Math.pow(ndl, 12) * 0.25 * cpl[i]
        over(C.cord[0] * k, C.cord[1] * k, C.cord[2] * k, cov)
      }
      const a = acc[3]
      if (a <= 0.002) continue
      const q = i * 4
      out[q] = (acc[0] / a) * 255
      out[q + 1] = (acc[1] / a) * 255
      out[q + 2] = (acc[2] / a) * 255
      out[q + 3] = a * 255
    }
  }
  return out
}

export const bamboo: SurfaceDef = {
  id: 'bamboo',
  icon: 'grip-vertical',
  tones: {
    light: {
      base: '#d6bd85',
      ink: '#2a200f',
      relief: { shadow: 'rgba(70, 48, 16, 0.36)', light: 'rgba(255, 244, 210, 0.5)' }
    },
    dark: {
      base: '#2b2116',
      ink: '#d6c48f',
      relief: { shadow: 'rgba(0, 0, 0, 0.6)', light: 'rgba(255, 225, 170, 0.12)' }
    }
  },
  paint: paintBamboo,
  frame: { slice: SLICE, paint: paintCords }
}
