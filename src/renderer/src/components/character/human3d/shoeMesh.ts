// Procedural shoes (pure — no THREE). A shoe is built on a LAST fitted to the
// foot: per slice along the foot, a superellipse arch (flat-sided, rounded
// over the top) that encloses every foot point of that slice plus clearance,
// blended with a designed outline (heel cup, arch waist, ball, toe box) so the
// result reads as a shoe, never as a sock over toes. On that last:
//   * the upper (opening cut out with the shared iso-cut, padded collar roll),
//   * a sole slab with real thickness, rounded edges and toe spring (heel
//     block + shank gap for loafers and boots),
//   * sneakers: a tongue, eyelets and bar laces with a bow.
// Everything is in the body's rig space (decimetres); the caller parents the
// meshes to the foot bone and lifts the body by `lift` (the sole thickness).
//
// Tests: tests/human3dWardrobe.test.js

import { boundaryLoops, cutQuads, rollRim } from './clothCut'

export type V3 = [number, number, number]

export type ShoeKind = 'sneaker' | 'loafer' | 'boot'

export interface ShoeFrame {
  /** Heel back point on the ground, on the foot's centre line. */
  origin: V3
  /** Heel → toe (horizontal unit). */
  u: V3
  /** Lateral, pointing away from the body's midline (horizontal unit). */
  v: V3
  /** Heel back → toe tip (dm). */
  length: number
}

/** Mesh payload: positions (rig space), shader coords and triangles. */
export interface ShoePart {
  pos: Float32Array
  /** Stable pattern coords: (s·length, lateral, height) in dm. */
  ref: Float32Array
  /** Fabric shader channels (see fabricMaterial.ts aCloth). */
  cloth: Float32Array
  /** Edge kind, seam kind per vertex (fabricMaterial.ts aKind). */
  kind: Float32Array
  index: Uint32Array
}

export interface ShoeBuild {
  upper: ShoePart
  sole: ShoePart
  laces: ShoePart | null
  eyelets: ShoePart | null
  /** Outsole thickness below the foot (dm): lift the body by this. */
  lift: number
  /** Last cross-section (for keep-out tests): per slice s, centre, half-width, top, base. */
  last: {
    s: Float64Array
    c: Float64Array
    a: Float64Array
    h: Float64Array
    b: Float64Array
    p: number
  }
  frame: ShoeFrame
}

// Dimensions are for a 25 cm foot and scale with the foot's length.
interface Style {
  toe: number // toe allowance beyond the toes (dm)
  heel: number // pad behind the heel (dm)
  clear: number // clearance around the foot (dm)
  sole: number // outsole thickness (dm)
  wrap: number // cupsole sidewall rise above the insole (dm)
  spring: number // toe spring (dm)
  collarBack: number // collar height at the heel (dm)
  collarSide: number // collar height under the ankle bone (dm)
  throat: number // s where the opening ends
  laceGap: number // half-width of the lacing gap (dm), 0 = none
  laceFrom: number // s (front) …
  laceTo: number // … to s (back)
  p: number // superellipse exponent (squareness)
  toePoint: number // 0 round … 1 almond
  shank: number // 0 flat sole … 1 heel block + raised shank
  roll: number // collar roll radius (dm)
  toeH: number // toe-box height as a share of the instep
  bumper: number // sole wraps up the toe (dm)
  toeLift: number // 0 toe tip at the sole, 1 at mid toe-box height
  capStart: number // s where the toe box starts rounding over
}

const DIMS: (keyof Style)[] = [
  'toe',
  'heel',
  'clear',
  'sole',
  'wrap',
  'spring',
  'collarBack',
  'collarSide',
  'laceGap',
  'roll',
  'bumper'
]

const STYLES: Record<ShoeKind, Style> = {
  sneaker: {
    toe: 0.15,
    heel: 0.04,
    clear: 0.045,
    sole: 0.19,
    wrap: 0.13,
    spring: 0.1,
    collarBack: 0.8,
    collarSide: 0.58,
    throat: 0.4,
    laceGap: 0.115,
    laceFrom: 0.7,
    laceTo: 0.36,
    p: 3.2,
    toePoint: 0.1,
    shank: 0,
    roll: 0.055,
    toeH: 0.6,
    bumper: 0.06,
    toeLift: 0.5,
    capStart: 0.88
  },
  loafer: {
    toe: 0.22,
    heel: 0.03,
    clear: 0.035,
    sole: 0.1,
    wrap: 0.015,
    spring: 0.06,
    collarBack: 0.62,
    collarSide: 0.42,
    throat: 0.5,
    laceGap: 0,
    laceFrom: 0,
    laceTo: 0,
    p: 2.8,
    toePoint: 0.55,
    shank: 1,
    roll: 0.025,
    toeH: 0.5,
    bumper: 0,
    toeLift: 0.05,
    capStart: 0.84
  },
  boot: {
    toe: 0.18,
    heel: 0.05,
    clear: 0.05,
    sole: 0.24,
    wrap: 0.06,
    spring: 0.07,
    collarBack: 1.35,
    collarSide: 1.3,
    throat: 0.34,
    laceGap: 0,
    laceFrom: 0,
    laceTo: 0,
    p: 3,
    toePoint: 0.25,
    shank: 1,
    roll: 0.04,
    toeH: 0.6,
    bumper: 0.02,
    toeLift: 0.3,
    capStart: 0.86
  }
}

const SS = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const spow = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e)

/** Foot frame from foot surface points (rig space, n×3) on one side. */
export function footFrame(pts: Float32Array, side: 1 | -1): ShoeFrame {
  const n = pts.length / 3
  let ground = Infinity
  for (let i = 0; i < n; i++) ground = Math.min(ground, pts[i * 3 + 1])
  // plan-view PCA of the low points
  let cx = 0
  let cz = 0
  let m = 0
  for (let i = 0; i < n; i++) {
    if (pts[i * 3 + 1] - ground > 0.45) continue
    cx += pts[i * 3]
    cz += pts[i * 3 + 2]
    m++
  }
  cx /= m || 1
  cz /= m || 1
  let sxx = 0
  let sxz = 0
  let szz = 0
  for (let i = 0; i < n; i++) {
    if (pts[i * 3 + 1] - ground > 0.45) continue
    const dx = pts[i * 3] - cx
    const dz = pts[i * 3 + 2] - cz
    sxx += dx * dx
    sxz += dx * dz
    szz += dz * dz
  }
  // major eigenvector of [[sxx, sxz], [sxz, szz]]
  const tr = sxx + szz
  const det = sxx * szz - sxz * sxz
  const l1 = tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  let ux = sxz
  let uz = l1 - sxx
  if (Math.hypot(ux, uz) < 1e-9) {
    ux = 0
    uz = 1
  }
  const ul = Math.hypot(ux, uz)
  ux /= ul
  uz /= ul
  if (uz < 0) {
    ux = -ux
    uz = -uz
  }
  // lateral = up × u … pointing away from the midline
  let vx = uz
  let vz = -ux
  if (vx * side < 0) {
    vx = -vx
    vz = -vz
  }
  let smin = Infinity
  let smax = -Infinity
  for (let i = 0; i < n; i++) {
    if (pts[i * 3 + 1] - ground > 0.6) continue
    const s = (pts[i * 3] - cx) * ux + (pts[i * 3 + 2] - cz) * uz
    smin = Math.min(smin, s)
    smax = Math.max(smax, s)
  }
  return {
    origin: [cx + ux * smin, ground, cz + uz * smin],
    u: [ux, 0, uz],
    v: [vx, 0, vz],
    length: smax - smin
  }
}

/** Designed half-width profile (share of the ball half-width) along s. */
function designWidth(s: number, st: Style) {
  // heel cup → arch waist → ball → toe
  const heel = 0.66 + 0.1 * SS(0, 0.25, s)
  const waist = 0.8 + 0.2 * SS(0.45, 0.7, s)
  const w = s < 0.3 ? heel + (0.78 - heel) * SS(0.15, 0.3, s) : waist
  return Math.min(1, w) * (1 - 0.06 * st.toePoint * SS(0.7, 0.95, s))
}

/** Signed foot-local coordinates of a rig-space point. */
export function toFoot(f: ShoeFrame, x: number, y: number, z: number) {
  const dx = x - f.origin[0]
  const dz = z - f.origin[2]
  return {
    s: (dx * f.u[0] + dz * f.u[2]) / f.length,
    l: dx * f.v[0] + dz * f.v[2],
    h: y - f.origin[1]
  }
}

function fromFoot(
  f: ShoeFrame,
  s: number,
  l: number,
  h: number,
  out: number[] | Float32Array,
  o: number
) {
  out[o] = f.origin[0] + f.u[0] * s * f.length + f.v[0] * l
  out[o + 1] = f.origin[1] + h
  out[o + 2] = f.origin[2] + f.u[2] * s * f.length + f.v[2] * l
}

/**
 * Build a shoe around `pts` (foot + low ankle surface points, rig space).
 * `side` = +1 for the character's left foot (x > 0), −1 for the right.
 */
export function buildShoe(pts: Float32Array, side: 1 | -1, kind: ShoeKind): ShoeBuild {
  const f = footFrame(pts, side)
  const L = f.length
  const st = { ...STYLES[kind] }
  const scale = Math.min(1.25, Math.max(0.6, L / 2.5))
  for (const k of DIMS) st[k] *= scale
  const n = pts.length / 3
  // (u, v, up) handedness: our grids wind outward for a left-handed frame
  const flip = f.u[2] * f.v[0] - f.u[0] * f.v[2] > 0
  // ── fit the last ────────────────────────────────────────────────────────
  const s0 = -st.heel / L
  const s1 = 1 + st.toe / L
  const S = 56
  const sArr = new Float64Array(S)
  for (let i = 0; i < S; i++) sArr[i] = s0 + ((s1 - s0) * i) / (S - 1)
  const slice = (s: number) => Math.round(((s - s0) / (s1 - s0)) * (S - 1))
  const all: { s: number; l: number; h: number }[] = []
  for (let i = 0; i < n; i++) all.push(toFoot(f, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]))
  // instep: the top of the foot ahead of the ankle
  let instep = 0
  for (const q of all) if (q.s > 0.42 && q.s < 0.62 && q.h < 1.2) instep = Math.max(instep, q.h)
  instep = Math.min(Math.max(instep, 0.45), 1.1) + st.clear
  const collarH = (s: number) => {
    // back: collarBack; sides: dip under the ankle bones; front: up to the throat
    const sideDip = st.collarBack + (st.collarSide - st.collarBack) * SS(0.0, 0.2, s)
    return sideDip + (instep * 0.92 - sideDip) * SS(st.throat - 0.16, st.throat, s)
  }
  // points the last must enclose: below the collar behind the throat (the
  // leg leaves through the opening), the whole foot ahead of it
  const loc = all.filter((q) => q.h < (q.s < st.throat ? collarH(q.s) + 0.12 : 1.4))
  const minL = new Float64Array(S).fill(Infinity)
  const maxL = new Float64Array(S).fill(-Infinity)
  const maxH = new Float64Array(S).fill(-Infinity)
  for (const q of loc) {
    const k = slice(q.s)
    for (const kk of [k - 1, k, k + 1]) {
      if (kk < 0 || kk >= S) continue
      minL[kk] = Math.min(minL[kk], q.l)
      maxL[kk] = Math.max(maxL[kk], q.l)
      maxH[kk] = Math.max(maxH[kk], q.h)
    }
  }
  // ball half-width (widest foot slice near s≈0.7)
  let ballW = 0
  for (let i = 0; i < S; i++) {
    if (sArr[i] < 0.55 || sArr[i] > 0.85 || !Number.isFinite(minL[i])) continue
    ballW = Math.max(ballW, (maxL[i] - minL[i]) / 2)
  }
  ballW += st.clear
  const c = new Float64Array(S)
  const a = new Float64Array(S)
  const H = new Float64Array(S)
  const has = new Uint8Array(S)
  for (let i = 0; i < S; i++) {
    const s = sArr[i]
    // designed outline
    let w = designWidth(Math.min(1, Math.max(0, s)), st) * ballW
    // toe box closes in plan: round … almond
    const xt = Math.min(1, Math.max(0, (s - 0.8) / (s1 - 0.8)))
    w *= Math.pow(Math.max(0, 1 - Math.pow(xt, 2.2 - st.toePoint)), 0.5 + 0.25 * st.toePoint)
    // heel cup closes in plan
    const xh = Math.min(1, Math.max(0, (0.12 - s) / (0.12 - s0)))
    w *= Math.sqrt(Math.max(0, 1 - xh * xh))
    // designed height: instep → toe box, rounded at the tip; heel up to the collar
    let h = instep * (1 - (1 - st.toeH) * SS(0.45, 0.85, s))
    h *= 1 - 0.4 * SS(0.93, s1, s)
    h = Math.max(h, (st.collarBack + 0.08) * (1 - SS(0.1, 0.32, s)))
    if (Number.isFinite(minL[i]) && s > -0.02 && s < 1.02) {
      has[i] = 1
      c[i] = (maxL[i] + minL[i]) / 2
      w = Math.max(w, (maxL[i] - minL[i]) / 2 + st.clear)
      h = Math.max(h, maxH[i] + st.clear)
    }
    a[i] = Math.max(0.03, w)
    H[i] = Math.max(0.12, h)
  }
  // centres of slices without foot points: the nearest slice that has some
  for (let i = 0; i < S; i++) {
    if (has[i]) continue
    let best = -1
    for (let d = 1; d < S && best < 0; d++) {
      if (i - d >= 0 && has[i - d]) best = i - d
      else if (i + d < S && has[i + d]) best = i + d
    }
    c[i] = best >= 0 ? c[best] : 0
  }
  const smooth = (arr: Float64Array, passes: number) => {
    const t = new Float64Array(S)
    for (let p = 0; p < passes; p++) {
      t.set(arr)
      for (let i = 1; i < S - 1; i++) arr[i] = (t[i - 1] + 2 * t[i] + t[i + 1]) / 4
    }
  }
  smooth(c, 6)
  smooth(a, 2)
  smooth(H, 3)
  // round both ends over in elevation too: top and base converge on a pole
  // (a rounded toe box and heel, never a pinched vertical seam)
  const B = new Float64Array(S).fill(-0.06)
  const iCap = Math.max(0, Math.min(S - 1, slice(st.capStart)))
  const pT = -0.06 + st.toeLift * (H[iCap] * 0.42 + 0.06)
  const iHeel = Math.max(0, Math.min(S - 1, slice(0.12)))
  const pH = -0.06 + 0.3 * (H[iHeel] * 0.45 + 0.06)
  for (let i = 0; i < S; i++) {
    const s = sArr[i]
    const xt = Math.min(1, Math.max(0, (s - st.capStart) / (s1 - st.capStart)))
    if (xt > 0) {
      const kv = Math.cbrt(Math.max(0, 1 - xt * xt * xt))
      H[i] = pT + (H[i] - pT) * kv
      B[i] = pT - (pT - B[i]) * kv
    }
    const xh = Math.min(1, Math.max(0, (0.05 - s) / (0.05 - s0)))
    if (xh > 0) {
      const kv = Math.pow(Math.max(0, 1 - xh ** 4), 0.25)
      H[i] = pH + (H[i] - pH) * kv
      B[i] = pH - (pH - B[i]) * kv
    }
  }
  // every enclosed point inside the superellipse of its slice (+ clearance)
  const P = st.p
  for (let pass = 0; pass < 3; pass++) {
    const k = new Float64Array(S).fill(1)
    for (const q of loc) {
      const i = slice(q.s)
      if (i < 0 || i >= S) continue
      const nrm =
        Math.pow(Math.abs(q.l - c[i]) / a[i], P) +
        Math.pow(Math.max(0, q.h - B[i]) / Math.max(0.05, H[i] - B[i]), P)
      const need = Math.pow(nrm, 1 / P) * (1 + st.clear * 0.5)
      if (need > k[i]) k[i] = need
    }
    for (let i = 0; i < S; i++) {
      if (k[i] <= 1) continue
      a[i] *= k[i]
      H[i] = B[i] + (H[i] - B[i]) * Math.min(k[i], 1.12)
    }
    smooth(a, 1)
    smooth(H, 1)
  }
  // ── surfaces on the last (grid over slice × arch angle) ─────────────────
  const PH = 34
  const spring = (s: number) => st.spring * Math.pow(SS(0.84, s1, s), 2)
  const grid = (inset: number) => {
    const g = { pos: new Float32Array(S * PH * 3), ref: new Float32Array(S * PH * 3) }
    for (let i = 0; i < S; i++) {
      const s = sArr[i]
      for (let j = 0; j < PH; j++) {
        const phi = (j / (PH - 1)) * Math.PI
        const l = c[i] - a[i] * inset * spow(Math.cos(phi), 2 / P)
        // the bottom edge tucks into the cupsole
        const h = B[i] + (H[i] - B[i]) * inset * Math.pow(Math.sin(phi), 2 / P) + spring(s)
        const o = (i * PH + j) * 3
        fromFoot(f, s, l, h, g.pos, o)
        g.ref[o] = s * L
        g.ref[o + 1] = l
        g.ref[o + 2] = h
      }
    }
    return g
  }
  const quads: number[] = []
  for (let i = 0; i < S - 1; i++) {
    for (let j = 0; j < PH - 1; j++) {
      const p = i * PH + j
      if (flip) quads.push(p, p + PH, p + PH + 1, p + 1)
      else quads.push(p, p + 1, p + PH + 1, p + PH)
    }
  }
  const lastAt = (s: number) => {
    const fi = Math.min(S - 1, Math.max(0, ((s - s0) / (s1 - s0)) * (S - 1)))
    const i0 = Math.floor(fi)
    const i1 = Math.min(S - 1, i0 + 1)
    const t = fi - i0
    return {
      c: c[i0] * (1 - t) + c[i1] * t,
      a: a[i0] * (1 - t) + a[i1] * t,
      h: H[i0] * (1 - t) + H[i1] * t,
      b: B[i0] * (1 - t) + B[i1] * t
    }
  }
  /** Cut a grid surface by a field, roll its open edges, fill shader channels. */
  const part = (
    g: { pos: Float32Array; ref: Float32Array },
    fieldAt: (s: number, l: number, h: number) => number,
    roll: number,
    keepLoop: (meanH: number) => boolean,
    channels: (
      s: number,
      l: number,
      h: number,
      rim: boolean,
      out: Float32Array,
      o: number,
      kind: Float32Array
    ) => void
  ): ShoePart => {
    const field = new Float32Array(S * PH)
    for (let v = 0; v < S * PH; v++)
      field[v] = fieldAt(g.ref[v * 3] / L, g.ref[v * 3 + 1], g.ref[v * 3 + 2])
    const cut = cutQuads(quads, field, 0.5)
    const nk = cut.a.length
    const cpos = new Float32Array(nk * 3)
    const cref = new Float32Array(nk * 3)
    for (let k = 0; k < nk; k++) {
      const A = cut.a[k] * 3
      const B = cut.b[k] * 3
      const t = cut.t[k]
      for (let d = 0; d < 3; d++) {
        cpos[k * 3 + d] = g.pos[A + d] * (1 - t) + g.pos[B + d] * t
        cref[k * 3 + d] = g.ref[A + d] * (1 - t) + g.ref[B + d] * t
      }
    }
    const loops = boundaryLoops(cut.index, nk).filter((lp) => {
      let hs = 0
      for (const v of lp) hs += cref[v * 3 + 2]
      return keepLoop(hs / lp.length)
    })
    const rim = rollRim(cpos, cut.index, loops, roll, 4, roll * 1.5)
    const tot = nk + rim.src.length
    const pos = new Float32Array(tot * 3)
    const ref = new Float32Array(tot * 3)
    pos.set(cpos)
    ref.set(cref)
    pos.set(rim.pos, nk * 3)
    for (let k = 0; k < rim.src.length; k++) {
      const s = rim.src[k] * 3
      ref.set(cref.subarray(s, s + 3), (nk + k) * 3)
    }
    const index = new Uint32Array(cut.index.length + rim.index.length)
    index.set(cut.index)
    index.set(rim.index, cut.index.length)
    const cloth = new Float32Array(tot * 4)
    const kinds = new Float32Array(tot * 2)
    for (let k = 0; k < tot; k++)
      channels(ref[k * 3] / L, ref[k * 3 + 1], ref[k * 3 + 2], k >= nk, cloth, k * 4, kinds)
    return { pos, ref, cloth, kind: kinds, index }
  }
  // the upper: opening behind the throat, lacing gap on top
  const laceGapAt = (s: number) => {
    const end = SS(st.laceFrom - 0.05, st.laceFrom, s)
    return st.laceGap * (1 - end) - 0.03 * end
  }
  const upperField = (s: number, l: number, h: number) => {
    const la = lastAt(s)
    let fl = 9
    if (s < st.throat) fl = 0.5 + 6 * (collarH(s) - h)
    if (st.laceGap > 0 && s > st.laceTo - 0.03 && s < st.laceFrom)
      fl = Math.min(
        fl,
        0.5 + 6 * (Math.abs(l - la.c) - laceGapAt(s)) + 6 * Math.max(0, 0.55 * la.h - h)
      )
    return fl
  }
  const upperCh = (
    s: number,
    l: number,
    h: number,
    rim: boolean,
    out: Float32Array,
    o: number,
    kinds: Float32Array
  ) => {
    const la = lastAt(s)
    let edge = 9
    if (s < st.throat + 0.05) edge = Math.max(0, collarH(s) - h)
    if (st.laceGap > 0 && s > st.laceTo - 0.03 && s < st.laceFrom)
      edge = Math.min(edge, Math.max(0, Math.abs(l - la.c) - laceGapAt(s)))
    if (rim) edge = 0
    const lat = Math.abs(l - la.c) / Math.max(0.05, la.a)
    // signed distances to the panel seams; the nearest one wins
    const cands: number[] = []
    let seamKind = 2
    if (kind === 'sneaker') {
      cands.push((s - (0.84 - 0.08 * lat * lat)) * L) // toe cap
      cands.push((0.2 + 0.12 * Math.min(1, h / Math.max(0.1, la.h)) - s) * L) // heel counter
      if (s > st.laceTo - 0.06 && s < st.laceFrom + 0.04)
        cands.push(Math.abs(l - la.c) - st.laceGap - 0.15 * scale) // eyestay
      if (s > 0.24 && s < 0.78) cands.push(h - (0.3 + 0.1 * SS(0.3, 0.7, s)) * scale) // quarter
      seamKind = 3
    } else if (kind === 'loafer') {
      // moccasin apron round the vamp + the saddle strap across the instep
      if (s > 0.5 && h > la.h * 0.5)
        cands.push(Math.hypot((s - 0.8) * L * 0.85, l - la.c) - (la.a * 0.68 + 0.04))
      if (h > la.h * 0.45) {
        cands.push((s - 0.5) * L)
        cands.push((s - 0.56) * L)
      }
    } else {
      cands.push((s - (0.8 - 0.06 * lat * lat)) * L)
      cands.push((0.22 - s) * L)
    }
    let seam = 9
    for (const v of cands) if (Math.abs(v) < Math.abs(seam)) seam = v
    out[o] = Math.min(15, edge)
    out[o + 1] = Math.max(-15, Math.min(15, seam))
    out[o + 2] = s * L + h * 0.8
    // sneakers: the toe cap is perforated (fabric shader reads w > 0.5)
    const lat2 = Math.abs(l - la.c) / Math.max(0.05, la.a)
    out[o + 3] =
      kind === 'sneaker' && s > 0.86 - 0.08 * lat2 * lat2 && h > la.b + (la.h - la.b) * 0.66 && !rim
        ? 1
        : 0.12
    kinds[(o / 4) * 2] = 2 // edge kind: collar
    kinds[(o / 4) * 2 + 1] = seamKind
  }
  const upper = part(grid(1), upperField, st.roll, (mh) => mh > 0.15, upperCh)
  // sneakers: a padded tongue under the lacing gap, standing out of the throat
  let tongue: ShoePart | null = null
  if (st.laceGap > 0) {
    const sA = st.laceTo - 0.15
    const sB = st.laceFrom + 0.05
    const top = collarH(st.laceTo) + 0.16
    const tf = (s: number, l: number, h: number) => {
      const la = lastAt(s)
      return Math.min(
        0.5 + 8 * (s - sA) * L,
        0.5 + 8 * (sB - s) * L,
        0.5 + 8 * (st.laceGap + 0.1 - Math.abs(l - la.c)),
        0.5 + 8 * (h - 0.42 * la.h),
        0.5 + 8 * (top - h)
      )
    }
    const tch = (
      s: number,
      l: number,
      h: number,
      rim: boolean,
      out: Float32Array,
      o: number,
      kinds: Float32Array
    ) => {
      out[o] = rim ? 0 : Math.min(15, Math.max(0, top - h))
      out[o + 1] = 15
      out[o + 2] = s * L + l
      out[o + 3] = 0.1
      kinds[(o / 4) * 2] = 2
    }
    tongue = part(grid(0.975), tf, 0.035, (mh) => mh > top - 0.25, tch)
  }
  const sole = buildSole(f, st, c, a, B, sArr, s1, spring, flip)
  const lace = st.laceGap > 0 ? buildLaces(f, st, c, a, H, B, sArr, spring, scale) : null
  return {
    upper: tongue ? mergeParts(upper, tongue) : upper,
    sole,
    laces: lace ? lace.laces : null,
    eyelets: lace ? lace.eyelets : null,
    lift: st.sole,
    last: { s: sArr, c, a, h: H, b: B, p: P },
    frame: f
  }
}

function mergeParts(a: ShoePart, b: ShoePart): ShoePart {
  const na = a.pos.length / 3
  const cat = (x: Float32Array, y: Float32Array) => {
    const o = new Float32Array(x.length + y.length)
    o.set(x)
    o.set(y, x.length)
    return o
  }
  const index = new Uint32Array(a.index.length + b.index.length)
  index.set(a.index)
  for (let i = 0; i < b.index.length; i++) index[a.index.length + i] = b.index[i] + na
  return {
    pos: cat(a.pos, b.pos),
    ref: cat(a.ref, b.ref),
    cloth: cat(a.cloth, b.cloth),
    kind: cat(a.kind, b.kind),
    index
  }
}

/** The sole slab: rounded sidewall around the outline, outsole + insole caps. */
function buildSole(
  f: ShoeFrame,
  st: Style,
  c: Float64Array,
  a: Float64Array,
  B: Float64Array,
  sArr: Float64Array,
  s1: number,
  spring: (s: number) => number,
  flip: boolean
): ShoePart {
  const S = sArr.length
  const L = f.length
  const margin = st.wrap > 0.05 ? 0.05 : 0.035
  // outline ring: medial edge heel→toe, lateral edge toe→heel
  const ring: { s: number; l: number; i: number }[] = []
  for (let i = 0; i < S; i++) ring.push({ s: sArr[i], l: c[i] - a[i] - margin, i })
  for (let i = S - 1; i >= 0; i--) ring.push({ s: sArr[i], l: c[i] + a[i] + margin, i })
  const R = ring.length
  // profile from the top of the wall (inside lip) down round the edge to the
  // outsole: [lipIn, top, upper wall, mid, edge-round x3, bottom, bottomIn]
  const T = st.sole
  // the wall rises at the heel, lower under the forefoot, wraps the toe
  const topAt = (s: number, i: number) =>
    Math.max(st.wrap * (1 - 0.45 * SS(0.25, 0.85, s)) + st.bumper * SS(0.9, s1, s), B[i] + 0.04)
  const bottomAt = (s: number) => {
    // heel block + raised shank for heeled soles
    const shank = st.shank * SS(0.24, 0.3, s) * (1 - SS(0.5, 0.62, s))
    return -T + shank * (T * 0.55) + spring(s)
  }
  const prof = (s: number, i: number) => {
    const top = topAt(s, i)
    const b = bottomAt(s)
    const sp = spring(s)
    const r = Math.min(0.06, (top - b) * 0.25)
    return [
      { h: Math.min(0.04, top) + sp, d: -0.05 }, // inside lip
      { h: top + sp, d: -0.015 },
      { h: top + sp - 0.02, d: 0 },
      { h: (top + b) / 2 + sp * 0.5, d: 0.012 },
      { h: b + r, d: 0.01 },
      { h: b + r * 0.3, d: 0.01 - r * 0.3 },
      { h: b, d: -r },
      { h: b, d: -r - 0.08 }
    ]
  }
  const PR = 8
  const pos: number[] = []
  const ref: number[] = []
  const cloth: number[] = []
  const nrmDir = (k: number) => {
    // outward horizontal direction at ring point k (perp to the outline)
    const p0 = ring[(k + R - 1) % R]
    const p1 = ring[(k + 1) % R]
    const ds = (p1.s - p0.s) * L
    const dl = p1.l - p0.l
    const len = Math.hypot(ds, dl) || 1
    // ring runs CCW in (s, l)?  medial (l<0) heel→toe then lateral back
    return { ds: dl / len, dl: -ds / len }
  }
  for (let k = 0; k < R; k++) {
    const q = ring[k]
    const nd = nrmDir(k)
    const pr = prof(q.s, q.i)
    for (let j = 0; j < PR; j++) {
      const s = q.s + (nd.ds * pr[j].d) / L
      const l = q.l + nd.dl * pr[j].d
      const o = pos.length
      pos.push(0, 0, 0)
      fromFoot(f, s, l, pr[j].h, pos, o)
      ref.push(s * L, l, pr[j].h)
      cloth.push(16 * 0 + 15, 15, s * L, j / (PR - 1))
    }
  }
  const index: number[] = []
  for (let k = 0; k < R; k++) {
    const k1 = (k + 1) % R
    for (let j = 0; j < PR - 1; j++) {
      const a0 = k * PR + j
      const b0 = k1 * PR + j
      if (flip) index.push(a0, b0 + 1, b0, a0, a0 + 1, b0 + 1)
      else index.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1)
    }
  }
  // caps: grid between the medial and lateral ring points of each slice
  const cap = (j: number, up: boolean) => {
    const base = pos.length / 3
    const ACROSS = 8
    for (let i = 0; i < S; i++) {
      const m = i * PR + j
      const lt = (2 * S - 1 - i) * PR + j
      for (let t = 0; t <= ACROSS; t++) {
        const w = t / ACROSS
        for (let d = 0; d < 3; d++) pos.push(pos[m * 3 + d] * (1 - w) + pos[lt * 3 + d] * w)
        for (let d = 0; d < 3; d++) ref.push(ref[m * 3 + d] * (1 - w) + ref[lt * 3 + d] * w)
        cloth.push(15, 15, ref[m * 3], j / (PR - 1))
      }
    }
    for (let i = 0; i < S - 1; i++) {
      for (let t = 0; t < ACROSS; t++) {
        const p = base + i * (ACROSS + 1) + t
        const q = p + ACROSS + 1
        if (up === flip) index.push(p, q, q + 1, p, q + 1, p + 1)
        else index.push(p, p + 1, q + 1, p, q + 1, q)
      }
    }
  }
  cap(PR - 1, false) // outsole
  cap(0, true) // insole
  return {
    pos: Float32Array.from(pos),
    ref: Float32Array.from(ref),
    cloth: Float32Array.from(cloth),
    kind: plainKinds(pos.length / 3),
    index: Uint32Array.from(index)
  }
}

function plainKinds(n: number) {
  const k = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) k[i * 2] = 5
  return k
}

/** Criss-cross laces over the lacing gap, eyelet rings on the eyestays, a bow. */
function buildLaces(
  f: ShoeFrame,
  st: Style,
  c: Float64Array,
  a: Float64Array,
  H: Float64Array,
  B: Float64Array,
  sArr: Float64Array,
  spring: (s: number) => number,
  scale: number
) {
  const S = sArr.length
  const L = f.length
  const at = (s: number) => {
    let i = 0
    while (i < S - 2 && sArr[i + 1] < s) i++
    const t = Math.min(1, Math.max(0, (s - sArr[i]) / (sArr[i + 1] - sArr[i])))
    return {
      c: c[i] * (1 - t) + c[i + 1] * t,
      a: a[i] * (1 - t) + a[i + 1] * t,
      h: H[i] * (1 - t) + H[i + 1] * t,
      b: B[i] * (1 - t) + B[i + 1] * t
    }
  }
  // height of the last's surface at lateral offset l in slice s
  const surf = (s: number, l: number) => {
    const q = at(s)
    const x = Math.min(1, Math.abs(l - q.c) / q.a)
    return q.b + (q.h - q.b) * Math.pow(Math.max(0, 1 - Math.pow(x, st.p)), 1 / st.p) + spring(s)
  }
  const pos: number[] = []
  const ref: number[] = []
  const cloth: number[] = []
  const index: number[] = []
  const W = (s: number, l: number, h: number) => {
    const o = [0, 0, 0]
    fromFoot(f, s, l, h, o, 0)
    return o
  }
  const tube = (pts: number[][], r: number, flat = 0.45, segs = 6) => {
    const base = pos.length / 3
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const q = pts[Math.min(pts.length - 1, i + 1)]
      const o = pts[Math.max(0, i - 1)]
      let tx = q[0] - o[0]
      let ty = q[1] - o[1]
      let tz = q[2] - o[2]
      const tl = Math.hypot(tx, ty, tz) || 1
      tx /= tl
      ty /= tl
      tz /= tl
      // frame: a = up × t (flat side lies on the shoe), b = t × a
      let ax = -tz
      let az = tx
      const al = Math.hypot(ax, az) || 1
      ax /= al
      az /= al
      const bx = ty * az
      const by = tz * ax - tx * az
      const bz = -ty * ax
      for (let k = 0; k < segs; k++) {
        const an = (k / segs) * Math.PI * 2
        const cs = Math.cos(an) * r
        const sn = Math.sin(an) * r * flat
        pos.push(p[0] + ax * cs + bx * sn, p[1] + by * sn, p[2] + az * cs + bz * sn)
        ref.push(i * 0.05, k, 0)
        cloth.push(15, 15, i * 0.05, 0)
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = 0; k < segs; k++) {
        const a0 = base + i * segs + k
        const a1 = base + i * segs + ((k + 1) % segs)
        const b0 = a0 + segs
        const b1 = a1 + segs
        index.push(a0, b0, b1, a0, b1, a1)
      }
    }
  }
  const eo = st.laceGap + 0.06 * scale
  const lr = 0.026 * scale
  const N = Math.max(4, Math.round(5.5 * scale + 0.5))
  const rows: { s: number; c: number }[] = []
  for (let k = 0; k < N; k++) {
    const s = st.laceFrom - 0.05 - ((st.laceFrom - st.laceTo - 0.07) * k) / (N - 1)
    rows.push({ s, c: at(s).c })
  }
  const holes: { s: number; l: number }[] = []
  for (const rw of rows) holes.push({ s: rw.s, l: rw.c - eo }, { s: rw.s, l: rw.c + eo })
  /** A lace run from (s0, l0) to (s1, l1) riding `lift` above the surface. */
  const run = (s0: number, l0: number, s1: number, l1: number, lift: number) => {
    const pts: number[][] = []
    const M = 10
    for (let t = 0; t <= M; t++) {
      const u = t / M
      const s = s0 + (s1 - s0) * u
      const l = l0 + (l1 - l0) * u
      // dips into the eyelets at the ends
      const h = surf(s, l) + lift * Math.sin(Math.PI * Math.min(1, u * 1.15, (1 - u) * 1.15)) ** 0.5
      pts.push(W(s, l, h + 0.004))
    }
    tube(pts, lr)
  }
  // the front bar straight across, then criss-cross pairs
  run(rows[0].s, rows[0].c - eo, rows[0].s, rows[0].c + eo, 0.02 * scale)
  for (let k = 0; k < N - 1; k++) {
    const A = rows[k]
    const Bw = rows[k + 1]
    run(A.s, A.c - eo, Bw.s, Bw.c + eo, 0.03 * scale) // over
    run(A.s, A.c + eo, Bw.s, Bw.c - eo, 0.017 * scale) // under
  }
  // bow at the top row
  const top = rows[N - 1]
  const hTop = surf(top.s, top.c) + 0.035 * scale
  for (const sgn of [-1, 1]) {
    const loop: number[][] = []
    for (let t = 0; t <= 18; t++) {
      const an = (t / 18) * Math.PI * 2
      const l = top.c + sgn * (0.04 + 0.13 * Math.sin(an / 2) ** 2) * scale
      const s = top.s + ((0.035 * Math.sin(an)) / L) * scale
      loop.push(W(s, l, Math.max(hTop, surf(s, l) + 0.02) + 0.03 * Math.sin(an / 2) ** 2 * scale))
    }
    tube(loop, lr)
    const end: number[][] = []
    for (let t = 0; t <= 10; t++) {
      const u = t / 10
      const l = top.c + sgn * (0.05 + 0.16 * u) * scale
      const s = top.s - ((0.02 + 0.07 * u) / L) * scale
      end.push(W(s, l, Math.max(surf(s, l) + 0.018, hTop - 0.4 * u * u * scale)))
    }
    tube(end, lr)
  }
  const laces: ShoePart = {
    pos: Float32Array.from(pos),
    ref: Float32Array.from(ref),
    cloth: Float32Array.from(cloth),
    kind: plainKinds(pos.length / 3),
    index: Uint32Array.from(index)
  }
  // eyelet rings following the eyestay surface
  const ep: number[] = []
  const ec: number[] = []
  const ei: number[] = []
  const rr0 = 0.03 * scale
  const rt = 0.009 * scale
  for (const hl of holes) {
    const base = ep.length / 3
    const RS = 12
    const TS = 5
    for (let i = 0; i < RS; i++) {
      const an = (i / RS) * Math.PI * 2
      for (let j = 0; j < TS; j++) {
        const bn = (j / TS) * Math.PI * 2
        const rr = rr0 + rt * Math.cos(bn)
        const s = hl.s + (Math.cos(an) * rr) / L
        const l = hl.l + Math.sin(an) * rr
        const o = ep.length
        ep.push(0, 0, 0)
        fromFoot(f, s, l, surf(s, l) + 0.004 + rt * Math.sin(bn), ep, o)
        ec.push(15, 15, 0, 0)
      }
    }
    for (let i = 0; i < RS; i++) {
      for (let j = 0; j < TS; j++) {
        const a0 = base + i * TS + j
        const a1 = base + i * TS + ((j + 1) % TS)
        const b0 = base + ((i + 1) % RS) * TS + j
        const b1 = base + ((i + 1) % RS) * TS + ((j + 1) % TS)
        ei.push(a0, b1, b0, a0, a1, b1)
      }
    }
  }
  const eyelets: ShoePart = {
    pos: Float32Array.from(ep),
    ref: new Float32Array(ep.length),
    cloth: Float32Array.from(ec),
    kind: plainKinds(ep.length / 3),
    index: Uint32Array.from(ei)
  }
  return { laces, eyelets }
}

/**
 * Keep-out: push a rig-space point out of the shoe's last (plus margin),
 * for trouser hems resting on the shoe. Returns true if it moved.
 */
export function pushOutOfLast(b: ShoeBuild, p: number[] | Float32Array, o: number, margin: number) {
  const f = b.frame
  const q = toFoot(f, p[o], p[o + 1], p[o + 2])
  const { s, c, a, h, b: base, p: P } = b.last
  const S = s.length
  if (q.s < s[0] || q.s > s[S - 1]) return false
  const fi = ((q.s - s[0]) / (s[S - 1] - s[0])) * (S - 1)
  const i0 = Math.floor(fi)
  const i1 = Math.min(S - 1, i0 + 1)
  const t = fi - i0
  const cc = c[i0] * (1 - t) + c[i1] * t
  const bb = base[i0] * (1 - t) + base[i1] * t
  const aa = a[i0] * (1 - t) + a[i1] * t + margin
  const hh = h[i0] * (1 - t) + h[i1] * t + margin - bb
  if (q.h < bb) return false
  const nrm = Math.pow(Math.abs(q.l - cc) / aa, P) + Math.pow((q.h - bb) / hh, P)
  if (nrm >= 1) return false
  const k = Math.pow(Math.max(nrm, 1e-6), -1 / P)
  // scale (l - c, h - base) out of the cross-section centre (cc, base)
  const l = cc + (q.l - cc) * k
  const hn = bb + (q.h - bb) * k
  fromFoot(f, q.s, l, hn, p, o)
  return true
}
