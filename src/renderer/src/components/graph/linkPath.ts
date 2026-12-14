// Hand-shaped links — pure path math, no D3/Three/store dependency.
//
// A link can carry BREAK POINTS the user placed by hand (Shape mode, see
// linkShapeEditor.js). Each point is stored in the link's CHORD FRAME — the same
// frame the bezier route keeps its two handles in (linkRouting.js
// fromCurveFrame): `u` runs along source → target in chord lengths, `v` along the
// chord's left normal in chord lengths — so a shaped line rotates and scales with
// its two people when they move.
//
//   record (scene bag `curves[relId]`): { p: [[u, v, kind], …], s: person_a_id }
//   kind 0 = smooth bend, 1 = corner
//
// The path through S, the points and T is a centripetal Catmull-Rom spline
// (no loops or cusps inside a span) written in Hermite form, so every point can
// carry a SHARPNESS σ ∈ [0, 1]: the spline's tangent there is scaled by 1 − σ
// (σ = 1 → the two spans meet at a true corner, straight between corners) and a
// small round fillet of σ · `fillet` world units is cut into the corner so it
// reads crafted, not jagged. Tweening σ morphs a point between the two kinds.
//
// The dense path is resampled to exactly n + 1 samples (the ribbon / picker
// budget) by an importance measure — half arc length, half turning — so bends
// and fillets get the samples and straight runs only their ends.

export interface XY {
  x: number
  y: number
}
/** One stored break point: chord-frame u, v and its kind (0 smooth, 1 corner). */
export type ShapePt = [number, number, number]

/** Most break points one link may carry. */
export const SHAPE_MAX_POINTS = 24
/** Corner fillet radius (world units) at full sharpness. */
export const CORNER_FILLET = 7
const SEG_BASE = 24
const SEG_PER_POINT = 9
const SEG_MAX = 232

/** Ribbon / picker samples (segments) for a link with `n` break points. */
export function shapeSegments(n: number): number {
  return Math.min(SEG_MAX, SEG_BASE + SEG_PER_POINT * Math.max(0, n | 0))
}

// ── Chord frame ──────────────────────────────────────────────────────────────

/** Absolute point for chord-frame coords (u, v) of the S → T chord. */
export function fromFrame(S: XY, T: XY, u: number, v: number, out: XY = { x: 0, y: 0 }): XY {
  const dx = T.x - S.x,
    dy = T.y - S.y
  out.x = S.x + dx * u - dy * v
  out.y = S.y + dy * u + dx * v
  return out
}

/** Chord-frame [u, v] of absolute point `p` (inverse of fromFrame). */
export function toFrame(S: XY, T: XY, p: XY): [number, number] {
  const dx = T.x - S.x,
    dy = T.y - S.y
  const len2 = dx * dx + dy * dy || 1
  const px = p.x - S.x,
    py = p.y - S.y
  return [(px * dx + py * dy) / len2, (py * dx - px * dy) / len2]
}

// ── Stored records ───────────────────────────────────────────────────────────

const FRAME_LIMIT = 60 // |u|, |v| beyond this are junk (60 chord lengths away)

/** The break points of a stored `curves` record, validated and in the CURRENT
 *  link orientation (`personAId` = the live link's person_a; a record shaped
 *  before the endpoints were swapped is mirrored). null = no points. */
export function readShape(rec: unknown, personAId?: string | null): ShapePt[] | null {
  const r = rec as { p?: unknown; s?: unknown } | null
  if (!r || !Array.isArray(r.p) || !r.p.length) return null
  const pts: ShapePt[] = []
  for (const q of r.p) {
    if (!Array.isArray(q)) continue
    const u = Number(q[0]),
      v = Number(q[1])
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue
    if (Math.abs(u) > FRAME_LIMIT || Math.abs(v) > FRAME_LIMIT) continue
    pts.push([u, v, q[2] === 1 ? 1 : 0])
    if (pts.length >= SHAPE_MAX_POINTS) break
  }
  if (!pts.length) return null
  if (r.s && personAId && r.s !== personAId) return mirrorShape(pts)
  return pts
}

/** The same points seen from the other end (endpoints swapped). */
export function mirrorShape(pts: ShapePt[]): ShapePt[] {
  return pts.map(([u, v, k]) => [1 - u, -v, k] as ShapePt).reverse()
}

const r5 = (x: number) => Math.round(x * 1e5) / 1e5

/** The `curves` record for these points (compact, JSON-safe). */
export function shapeRecord(pts: ShapePt[], personAId?: string | null) {
  const p = pts.slice(0, SHAPE_MAX_POINTS).map(([u, v, k]) => [r5(u), r5(v), k === 1 ? 1 : 0])
  return personAId ? { p, s: personAId } : { p }
}

// ── The path ─────────────────────────────────────────────────────────────────

/** Points closer than this merge (zero-length spans would divide by ~0). */
const MERGE = 0.5

interface Dense {
  pts: XY[]
  /** Dense index of each INPUT control point (merged ones share an index). */
  knots: number[]
}

const hermite = (p0: XY, m0: XY, p1: XY, m1: XY, t: number): XY => {
  const t2 = t * t,
    t3 = t2 * t
  const a = 2 * t3 - 3 * t2 + 1,
    b = t3 - 2 * t2 + t,
    c = -2 * t3 + 3 * t2,
    d = t3 - t2
  return {
    x: a * p0.x + b * m0.x + c * p1.x + d * m1.x,
    y: a * p0.y + b * m0.y + c * p1.y + d * m1.y
  }
}

function polyLen(p: XY[]): number {
  let L = 0
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)
  return L
}

/** Drop `r` of arc length off the START of a polyline (in place). */
function cutStart(p: XY[], r: number): void {
  let left = r
  while (p.length > 1) {
    const a = p[0],
      b = p[1]
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l > left) {
      const f = left / l
      p[0] = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
      return
    }
    left -= l
    p.shift()
  }
}

/** Drop `r` of arc length off the END of a polyline (in place). */
function cutEnd(p: XY[], r: number): void {
  let left = r
  while (p.length > 1) {
    const a = p[p.length - 1],
      b = p[p.length - 2]
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l > left) {
      const f = left / l
      p[p.length - 1] = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
      return
    }
    left -= l
    p.pop()
  }
}

/** The full-resolution path S → ctrl… → T. `sharp[i]` ∈ [0, 1] per control
 *  point (missing = 0, smooth). Also returns where each control point sits in
 *  the dense list (for "insert a point here" and handle bookkeeping). */
export function densePath(
  S: XY,
  T: XY,
  ctrl: XY[],
  sharp: ArrayLike<number> = [],
  fillet = CORNER_FILLET
): Dense {
  // Control list with duplicates merged (a merged point keeps the sharper kind).
  const Q: XY[] = [{ x: S.x, y: S.y }]
  const sig: number[] = [0]
  const owner: number[] = [] // input ctrl index → Q index
  for (let i = 0; i < ctrl.length; i++) {
    const p = ctrl[i]
    const s = Math.min(1, Math.max(0, Number(sharp[i]) || 0))
    const last = Q[Q.length - 1]
    if (Math.hypot(p.x - last.x, p.y - last.y) < MERGE) {
      owner.push(Q.length - 1)
      if (Q.length > 1) sig[Q.length - 1] = Math.max(sig[Q.length - 1], s)
      continue
    }
    owner.push(Q.length)
    Q.push({ x: p.x, y: p.y })
    sig.push(s)
  }
  {
    const last = Q[Q.length - 1]
    if (Q.length > 1 && Math.hypot(T.x - last.x, T.y - last.y) < MERGE) {
      // The last point sits on T: T takes its place.
      Q[Q.length - 1] = { x: T.x, y: T.y }
      sig[Q.length - 1] = 0
    } else {
      Q.push({ x: T.x, y: T.y })
      sig.push(0)
    }
  }
  const m = Q.length
  if (m < 2 || (m === 2 && Math.hypot(T.x - S.x, T.y - S.y) < 1e-9)) {
    const pts = [
      { x: S.x, y: S.y },
      { x: T.x, y: T.y }
    ]
    return { pts, knots: ctrl.map(() => 0) }
  }

  // Centripetal knot spacing (α = ½) and the knot-parameter velocity at each
  // control point (Barry–Goldman in Hermite form), damped by its sharpness.
  const dk: number[] = []
  for (let i = 0; i < m - 1; i++)
    dk.push(Math.max(1e-4, Math.sqrt(Math.hypot(Q[i + 1].x - Q[i].x, Q[i + 1].y - Q[i].y))))
  const V: XY[] = []
  for (let i = 0; i < m; i++) {
    const prev = i > 0 ? Q[i - 1] : { x: 2 * Q[0].x - Q[1].x, y: 2 * Q[0].y - Q[1].y }
    const next =
      i < m - 1 ? Q[i + 1] : { x: 2 * Q[m - 1].x - Q[m - 2].x, y: 2 * Q[m - 1].y - Q[m - 2].y }
    const d0 = i > 0 ? dk[i - 1] : dk[0]
    const d1 = i < m - 1 ? dk[i] : dk[m - 2]
    const k = 1 - sig[i]
    V.push({
      x: k * ((Q[i].x - prev.x) / d0 - (next.x - prev.x) / (d0 + d1) + (next.x - Q[i].x) / d1),
      y: k * ((Q[i].y - prev.y) / d0 - (next.y - prev.y) / (d0 + d1) + (next.y - Q[i].y) / d1)
    })
  }

  // Each span sampled densely (more samples for longer spans).
  const spans: XY[][] = []
  for (let i = 0; i < m - 1; i++) {
    const a = Q[i],
      b = Q[i + 1]
    const m0 = { x: V[i].x * dk[i], y: V[i].y * dk[i] }
    const m1 = { x: V[i + 1].x * dk[i], y: V[i + 1].y * dk[i] }
    const chord = Math.hypot(b.x - a.x, b.y - a.y)
    const K = Math.max(6, Math.min(28, Math.round(chord / 6) + 4))
    const span: XY[] = []
    for (let s = 0; s <= K; s++) span.push(hermite(a, m0, b, m1, s / K))
    span[0] = { x: a.x, y: a.y }
    span[K] = { x: b.x, y: b.y }
    spans.push(span)
  }

  // Fillets: cut r = σ·fillet off both spans at each sharp interior point
  // (never more than 45% of either span, so neighbouring fillets can't overlap).
  const fil: (null | { r: number })[] = new Array(m).fill(null)
  const lens = spans.map(polyLen)
  for (let i = 1; i < m - 1; i++) {
    if (sig[i] <= 0 || fillet <= 0) continue
    const r = Math.min(sig[i] * fillet, 0.45 * lens[i - 1], 0.45 * lens[i])
    if (r > 0.05) fil[i] = { r }
  }
  for (let i = 1; i < m - 1; i++) {
    if (!fil[i]) continue
    cutEnd(spans[i - 1], fil[i]!.r)
    cutStart(spans[i], fil[i]!.r)
  }

  // Assemble.
  const pts: XY[] = []
  const qKnot: number[] = new Array(m).fill(0)
  const FS = 8 // fillet samples
  for (let i = 0; i < m - 1; i++) {
    const span = spans[i]
    if (i > 0 && fil[i]) {
      // Quadratic fillet from the cut end of the previous span to this span's
      // cut start, its control point the corner itself.
      const A = pts[pts.length - 1],
        B = span[0],
        C = Q[i]
      for (let s = 1; s < FS; s++) {
        const t = s / FS,
          u = 1 - t
        pts.push({
          x: u * u * A.x + 2 * u * t * C.x + t * t * B.x,
          y: u * u * A.y + 2 * u * t * C.y + t * t * B.y
        })
        if (s === FS / 2) qKnot[i] = pts.length - 1
      }
    } else if (i > 0) qKnot[i] = pts.length - 1
    for (let s = 0; s < span.length; s++) {
      if (s === 0 && i > 0 && !fil[i]) continue // the shared joint, already in
      pts.push(span[s])
    }
  }
  qKnot[m - 1] = pts.length - 1
  return { pts, knots: owner.map((q) => qKnot[q]) }
}

/** Resample a polyline to exactly n + 1 samples into `out`, spending them half
 *  by arc length and half by turning (bends stay round, straight runs cheap).
 *  Endpoints are kept exactly. */
export function resampleByImportance(dense: XY[], n: number, out: XY[] = []): XY[] {
  const N = Math.max(1, n | 0)
  for (let i = 0; i <= N; i++) if (!out[i]) out[i] = { x: 0, y: 0 }
  out.length = N + 1
  const P = dense.length
  if (P < 2) {
    const p = dense[0] || { x: 0, y: 0 }
    for (const o of out) {
      o.x = p.x
      o.y = p.y
    }
    return out
  }
  const len = new Float64Array(P - 1)
  let L = 0
  for (let j = 0; j < P - 1; j++) {
    len[j] = Math.hypot(dense[j + 1].x - dense[j].x, dense[j + 1].y - dense[j].y)
    L += len[j]
  }
  const turn = new Float64Array(P)
  let Th = 0
  for (let j = 1; j < P - 1; j++) {
    const ax = dense[j].x - dense[j - 1].x,
      ay = dense[j].y - dense[j - 1].y
    const bx = dense[j + 1].x - dense[j].x,
      by = dense[j + 1].y - dense[j].y
    const la = Math.hypot(ax, ay),
      lb = Math.hypot(bx, by)
    if (la < 1e-9 || lb < 1e-9) continue
    const c = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))
    turn[j] = Math.acos(c)
    Th += turn[j]
  }
  const useTurn = Th > 1e-3
  const w = new Float64Array(P - 1)
  let W = 0
  for (let j = 0; j < P - 1; j++) {
    const a = L > 0 ? len[j] / L : 1 / (P - 1)
    w[j] = useTurn ? 0.5 * a + (0.5 * (turn[j] + turn[j + 1])) / (2 * Th) : a
    W += w[j]
  }
  out[0].x = dense[0].x
  out[0].y = dense[0].y
  out[N].x = dense[P - 1].x
  out[N].y = dense[P - 1].y
  let j = 0,
    acc = 0
  for (let i = 1; i < N; i++) {
    const target = (i / N) * W
    while (j < P - 2 && acc + w[j] < target) {
      acc += w[j]
      j++
    }
    const f = w[j] > 0 ? Math.min(1, Math.max(0, (target - acc) / w[j])) : 0
    out[i].x = dense[j].x + (dense[j + 1].x - dense[j].x) * f
    out[i].y = dense[j].y + (dense[j + 1].y - dense[j].y) * f
  }
  return out
}

/** The shaped path through S, the control points and T as n + 1 samples. */
export function samplePath(
  S: XY,
  T: XY,
  ctrl: XY[],
  sharp: ArrayLike<number>,
  n: number,
  out: XY[] = [],
  fillet = CORNER_FILLET
): XY[] {
  return resampleByImportance(densePath(S, T, ctrl, sharp, fillet).pts, n, out)
}

// ── Hit-testing / editing helpers ────────────────────────────────────────────

export interface Nearest {
  /** Fractional index along the polyline (segment + fraction). */
  s: number
  x: number
  y: number
  dist: number
}

/** The point of a polyline nearest to `p`. */
export function nearestOnPolyline(pts: XY[], p: XY): Nearest {
  let best: Nearest = { s: 0, x: pts[0]?.x ?? 0, y: pts[0]?.y ?? 0, dist: Infinity }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1]
    const dx = b.x - a.x,
      dy = b.y - a.y
    const l2 = dx * dx + dy * dy
    let f = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0
    f = Math.max(0, Math.min(1, f))
    const x = a.x + dx * f,
      y = a.y + dy * f
    const d = Math.hypot(p.x - x, p.y - y)
    if (d < best.dist) best = { s: i + f, x, y, dist: d }
  }
  if (pts.length === 1) best.dist = Math.hypot(p.x - best.x, p.y - best.y)
  return best
}

/** Where a new point at dense position `s` goes in the control list: the
 *  number of control points that come before it along the path. */
export function insertIndexAt(knots: number[], s: number): number {
  let k = 0
  for (const q of knots) if (q <= s) k++
  return k
}

/** Insert a point (chord-frame u, v) at index `at`; refuses past the cap. */
export function insertPoint(pts: ShapePt[], at: number, u: number, v: number, kind = 0): ShapePt[] {
  if (pts.length >= SHAPE_MAX_POINTS) return pts
  const i = Math.max(0, Math.min(pts.length, at | 0))
  return [...pts.slice(0, i), [u, v, kind ? 1 : 0], ...pts.slice(i)]
}

/** Every point dropped onto the chord (v = 0): the straightened line keeps its
 *  points, so they can be pulled out again. */
export function straightenShape(pts: ShapePt[]): ShapePt[] {
  if (!pts.length) return [[0.5, 0, 0]]
  return pts.map(([u, , k]) => [u, 0, k] as ShapePt)
}

// ── Snapping ─────────────────────────────────────────────────────────────────

export interface SnapGuide {
  kind: 'x' | 'y' | 'angle'
  a: XY
  b: XY
}
export interface SnapResult {
  x: number
  y: number
  guides: SnapGuide[]
}
export interface SnapOpts {
  /** The dragged point's neighbours along the path (segments to snap 0/45/90°). */
  neighbours: XY[]
  /** Points to align with (other points of the link, node centres…). */
  align: XY[]
  /** Tolerance in world units. */
  tol: number
}

const DIAG = [
  { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: Math.SQRT1_2, y: -Math.SQRT1_2 }
]

/** Magnetic snapping for a dragged break point: x / y alignment with the
 *  neighbours and `align` points (horizontal / vertical segments come from
 *  aligning with a neighbour), then 45° diagonals from a neighbour — combined
 *  when one axis is already pinned. Returns the snapped point + guide lines. */
export function snapPoint(p: XY, o: SnapOpts): SnapResult {
  const tol = Math.max(0, o.tol)
  const cands = [...o.neighbours, ...o.align]
  let bx: XY | null = null,
    by: XY | null = null,
    dxBest = tol,
    dyBest = tol
  for (const c of cands) {
    const ex = Math.abs(c.x - p.x),
      ey = Math.abs(c.y - p.y)
    // Prefer the nearer candidate along the other axis on ties (a closer guide).
    if (ex < dxBest || (bx && ex === dxBest && Math.abs(c.y - p.y) < Math.abs(bx.y - p.y))) {
      dxBest = ex
      bx = c
    }
    if (ey < dyBest || (by && ey === dyBest && Math.abs(c.x - p.x) < Math.abs(by.x - p.x))) {
      dyBest = ey
      by = c
    }
  }
  let x = bx ? bx.x : p.x,
    y = by ? by.y : p.y
  let diag: { a: XY } | null = null
  if (!bx || !by) {
    let best = tol
    let pick: { a: XY; d: XY } | null = null
    for (const a of o.neighbours) {
      for (const d of DIAG) {
        const dist = Math.abs((p.x - a.x) * d.y - (p.y - a.y) * d.x)
        if (dist < best && Math.hypot(p.x - a.x, p.y - a.y) > tol) {
          best = dist
          pick = { a, d }
        }
      }
    }
    if (pick) {
      const { a, d } = pick
      if (bx) {
        const ny = a.y + ((x - a.x) * d.y) / d.x
        if (Math.abs(ny - p.y) <= tol * 1.5) {
          y = ny
          diag = { a }
        }
      } else if (by) {
        const nx = a.x + ((y - a.y) * d.x) / d.y
        if (Math.abs(nx - p.x) <= tol * 1.5) {
          x = nx
          diag = { a }
        }
      } else {
        const t = (p.x - a.x) * d.x + (p.y - a.y) * d.y
        x = a.x + d.x * t
        y = a.y + d.y * t
        diag = { a }
      }
    }
  }
  const guides: SnapGuide[] = []
  if (bx) guides.push({ kind: 'x', a: { x, y: bx.y }, b: { x, y } })
  if (by) guides.push({ kind: 'y', a: { x: by.x, y }, b: { x, y } })
  if (diag) guides.push({ kind: 'angle', a: diag.a, b: { x, y } })
  return { x, y, guides }
}

// ── Morphing between two shapes ──────────────────────────────────────────────

/** A polyline as M + 1 chord-frame samples at uniform arc fractions — a
 *  memento of the drawn line that follows its people while a morph runs. */
export function captureFrame(pts: XY[], S: XY, T: XY, M = 48): Float64Array {
  const out = new Float64Array((M + 1) * 2)
  const P = pts.length
  if (!P) return out
  const cum = new Float64Array(P)
  for (let i = 1; i < P; i++)
    cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  const L = cum[P - 1]
  let j = 0
  for (let k = 0; k <= M; k++) {
    const target = (k / M) * L
    while (j < P - 2 && cum[j + 1] < target) j++
    const seg = cum[Math.min(j + 1, P - 1)] - cum[j]
    const f = seg > 0 ? Math.min(1, Math.max(0, (target - cum[j]) / seg)) : 0
    const a = pts[j],
      b = pts[Math.min(j + 1, P - 1)]
    const uv = toFrame(S, T, { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
    out[k * 2] = uv[0]
    out[k * 2 + 1] = uv[1]
  }
  return out
}

/** Blend `pts` (in place) from the captured shape `from` toward itself:
 *  k = 0 → exactly the old line, k = 1 → untouched. Samples are matched by arc
 *  fraction, so the line slides from one shape into the other. */
export function blendFrom(pts: XY[], from: Float64Array, S: XY, T: XY, k: number): XY[] {
  if (k >= 1 || !pts.length || from.length < 4) return pts
  const P = pts.length
  const M = from.length / 2 - 1
  const cum = new Float64Array(P)
  for (let i = 1; i < P; i++)
    cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  const L = cum[P - 1] || 1
  const q = { x: 0, y: 0 }
  const e = Math.max(0, k)
  for (let i = 0; i < P; i++) {
    const f = (cum[i] / L) * M
    const a = Math.min(M - 1, Math.floor(f))
    const t = Math.min(1, f - a)
    const u = from[a * 2] + (from[a * 2 + 2] - from[a * 2]) * t
    const v = from[a * 2 + 1] + (from[a * 2 + 3] - from[a * 2 + 1]) * t
    fromFrame(S, T, u, v, q)
    pts[i].x = q.x + (pts[i].x - q.x) * e
    pts[i].y = q.y + (pts[i].y - q.y) * e
  }
  return pts
}

/** Smooth in-out easing for the morphs (cubic). */
export function easeInOut(k: number): number {
  const x = Math.min(1, Math.max(0, k))
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
