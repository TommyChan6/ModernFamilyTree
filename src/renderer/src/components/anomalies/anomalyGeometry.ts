// Pure screen-space geometry behind the anomaly effects (anomalyDraw.js):
// the soul's figure-eight around two bodies, the gooey membrane bridging
// them, the karmic spline through a chain of lives, the jagged rift between
// alternate selves, and deterministic particle placement — no canvas, no
// Vue, no store (tests/anomalies.test.js).

export interface Pt {
  x: number
  y: number
}
export interface Circle extends Pt {
  r: number
}

const TAU = Math.PI * 2

/** A flat [x0, y0, x1, y1, …] polyline. */
export type Poly = number[]

export function polyLength(poly: Poly, closed = false): number {
  let len = 0
  const n = poly.length / 2
  for (let i = 1; i < n; i++)
    len += Math.hypot(poly[i * 2] - poly[i * 2 - 2], poly[i * 2 + 1] - poly[i * 2 - 1])
  if (closed && n > 1)
    len += Math.hypot(poly[0] - poly[(n - 1) * 2], poly[1] - poly[(n - 1) * 2 + 1])
  return len
}

/** Cumulative arc lengths of a polyline (closed adds the closing edge). */
export function arcTable(poly: Poly, closed = false): Float64Array {
  const n = poly.length / 2
  const m = closed ? n + 1 : n
  const out = new Float64Array(Math.max(1, m))
  for (let i = 1; i < m; i++) {
    const a = (i - 1) % n,
      b = i % n
    out[i] = out[i - 1] + Math.hypot(poly[b * 2] - poly[a * 2], poly[b * 2 + 1] - poly[a * 2 + 1])
  }
  return out
}

/**
 * The point at fraction u (0..1) of a polyline's length, with the direction
 * of travel there. `table` = arcTable(poly, closed). u wraps on a closed path
 * and clamps on an open one.
 */
export function pointAlong(
  poly: Poly,
  table: Float64Array,
  u: number,
  closed = false
): { x: number; y: number; dx: number; dy: number } {
  const n = poly.length / 2
  if (n === 0) return { x: 0, y: 0, dx: 1, dy: 0 }
  const total = table[table.length - 1]
  if (n === 1 || total <= 0) return { x: poly[0], y: poly[1], dx: 1, dy: 0 }
  let f = closed ? u - Math.floor(u) : Math.min(1, Math.max(0, u))
  const s = f * total
  // binary search the segment
  let lo = 0,
    hi = table.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (table[mid] <= s) lo = mid
    else hi = mid
  }
  const a = lo % n,
    b = hi % n
  const seg = table[hi] - table[lo]
  f = seg > 0 ? (s - table[lo]) / seg : 0
  const ax = poly[a * 2],
    ay = poly[a * 2 + 1],
    bx = poly[b * 2],
    by = poly[b * 2 + 1]
  const dl = Math.hypot(bx - ax, by - ay) || 1
  return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, dx: (bx - ax) / dl, dy: (by - ay) / dl }
}

/** Distance from a point to a polyline. */
export function distToPoly(poly: Poly, x: number, y: number, closed = false): number {
  const n = poly.length / 2
  if (n === 1) return Math.hypot(x - poly[0], y - poly[1])
  let best = Infinity
  const m = closed ? n : n - 1
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % n
    const ax = poly[i * 2],
      ay = poly[i * 2 + 1],
      bx = poly[j * 2],
      by = poly[j * 2 + 1]
    const vx = bx - ax,
      vy = by - ay
    const l2 = vx * vx + vy * vy
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0
    const d = Math.hypot(x - (ax + vx * t), y - (ay + vy * t))
    if (d < best) best = d
  }
  return best
}

/**
 * The soul's path around two bodies: a closed figure-eight that loops round
 * body A (radius ra), crosses between them, loops round B (radius rb) the
 * other way and crosses back — the ∞ of one soul shared by two. Works at any
 * distance (the crossing just gets longer). When the loops would overlap
 * (bodies very close) it degrades to one oval around both.
 */
export function figureEight(a: Circle, b: Circle, steps = 40): Poly {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const d = Math.hypot(dx, dy)
  const out: Poly = []
  if (d < 1e-6) {
    for (let i = 0; i < steps * 2; i++) {
      const t = (i / (steps * 2)) * TAU
      out.push(a.x + Math.cos(t) * a.r, a.y + Math.sin(t) * a.r)
    }
    return out
  }
  const ux = dx / d,
    uy = dy / d
  if (d <= a.r + b.r) {
    // one oval around both
    const cx = (a.x + b.x) / 2,
      cy = (a.y + b.y) / 2
    const rx = d / 2 + Math.max(a.r, b.r),
      ry = Math.max(a.r, b.r)
    for (let i = 0; i < steps * 2; i++) {
      const t = (i / (steps * 2)) * TAU
      const lx = Math.cos(t) * rx,
        ly = Math.sin(t) * ry
      out.push(cx + lx * ux - ly * uy, cy + lx * uy + ly * ux)
    }
    return out
  }
  // The crossing point divides the gap in proportion to the radii (the
  // internal homothetic centre), so both lobes leave it tangentially.
  const cx = a.x + ux * d * (a.r / (a.r + b.r)),
    cy = a.y + uy * d * (a.r / (a.r + b.r))
  // Angle (from each centre's axis) of the internal tangent points.
  const da = Math.hypot(cx - a.x, cy - a.y),
    db = Math.hypot(cx - b.x, cy - b.y)
  const ta = Math.acos(Math.min(1, a.r / da)),
    tb = Math.acos(Math.min(1, b.r / db))
  const axis = Math.atan2(uy, ux)
  // Lobe A: from the upper tangent point round the far side to the lower one.
  const loopA0 = axis + ta,
    loopA1 = axis - ta + TAU
  for (let i = 0; i <= steps; i++) {
    const t = loopA0 + ((loopA1 - loopA0) * i) / steps
    out.push(a.x + Math.cos(t) * a.r, a.y + Math.sin(t) * a.r)
  }
  // …cross through the centre (an internal tangent: its two radii point
  // opposite ways) to B, loop round B the other way, and cross back on the
  // other internal tangent (closing the path).
  const axisB = axis + Math.PI
  const loopB0 = axisB - tb,
    loopB1 = axisB + tb - TAU
  for (let i = 0; i <= steps; i++) {
    const t = loopB0 + ((loopB1 - loopB0) * i) / steps
    out.push(b.x + Math.cos(t) * b.r, b.y + Math.sin(t) * b.r)
  }
  return out
}

/**
 * The gooey "metaball" bridge between two circles (after Hiroyuki Sato):
 * four tangent points and their bezier handles, or null when the circles
 * are too far apart to stay joined (then the caller draws a stretched lens).
 * `spread` 0..1 = how wide the neck opens (it breathes); `reach` = the most
 * the bridge spans, as a multiple of the radii sum.
 */
export function metaballBridge(
  a: Circle,
  b: Circle,
  spread = 0.5,
  reach = 2.6
): {
  p1: Pt
  p2: Pt
  p3: Pt
  p4: Pt
  h1: Pt
  h2: Pt
  h3: Pt
  h4: Pt
  /** Rim angles of p1..p4 (p1/p3 on one side of the axis, p2/p4 on the other). */
  a1: number
  a2: number
  a3: number
  a4: number
} | null {
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  const maxDist = (a.r + b.r) * reach
  if (d > maxDist || d <= Math.abs(a.r - b.r)) return null
  let u1 = 0,
    u2 = 0
  if (d < a.r + b.r) {
    u1 = Math.acos((a.r * a.r + d * d - b.r * b.r) / (2 * a.r * d))
    u2 = Math.acos((b.r * b.r + d * d - a.r * a.r) / (2 * b.r * d))
  }
  const angle = Math.atan2(b.y - a.y, b.x - a.x)
  const maxSpread = Math.acos((a.r - b.r) / d)
  const a1 = angle + u1 + (maxSpread - u1) * spread
  const a2 = angle - u1 - (maxSpread - u1) * spread
  const a3 = angle + Math.PI - u2 - (Math.PI - u2 - maxSpread) * spread
  const a4 = angle - Math.PI + u2 + (Math.PI - u2 - maxSpread) * spread
  const P = (c: Circle, t: number): Pt => ({
    x: c.x + Math.cos(t) * c.r,
    y: c.y + Math.sin(t) * c.r
  })
  const p1 = P(a, a1),
    p2 = P(a, a2),
    p3 = P(b, a3),
    p4 = P(b, a4)
  const total = a.r + b.r
  const d2 = Math.min(spread * 2.4, Math.hypot(p1.x - p3.x, p1.y - p3.y) / total)
  const k = d2 * Math.min(1, (d * 2) / total)
  const ra = a.r * k,
    rb = b.r * k
  const H = (p: Pt, t: number, r: number): Pt => ({
    x: p.x + Math.cos(t) * r,
    y: p.y + Math.sin(t) * r
  })
  return {
    p1,
    p2,
    p3,
    p4,
    h1: H(p1, a1 - Math.PI / 2, ra),
    h2: H(p2, a2 + Math.PI / 2, ra),
    h3: H(p3, a3 + Math.PI / 2, rb),
    h4: H(p4, a4 - Math.PI / 2, rb),
    a1,
    a2,
    a3,
    a4
  }
}

/** A Catmull-Rom spline through points (open), sampled `per` steps a span. */
export function catmullRom(pts: Pt[], per = 14): Poly {
  const n = pts.length
  if (n === 0) return []
  if (n === 1) return [pts[0].x, pts[0].y]
  const out: Poly = []
  const P = (i: number) => pts[Math.max(0, Math.min(n - 1, i))]
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1),
      p1 = P(i),
      p2 = P(i + 1),
      p3 = P(i + 2)
    for (let s = 0; s < per; s++) {
      const t = s / per,
        t2 = t * t,
        t3 = t2 * t
      out.push(
        0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
      )
    }
  }
  out.push(pts[n - 1].x, pts[n - 1].y)
  return out
}

/** A quadratic curve from a to b bowed sideways by `bow` × its length
 *  (positive = to the left of travel), sampled into a polyline. */
export function bowCurve(a: Pt, b: Pt, bow = 0.22, steps = 28): Poly {
  const mx = (a.x + b.x) / 2,
    my = (a.y + b.y) / 2
  const dx = b.x - a.x,
    dy = b.y - a.y
  const cx = mx - dy * bow,
    cy = my + dx * bow
  const out: Poly = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      u = 1 - t
    out.push(u * u * a.x + 2 * u * t * cx + t * t * b.x, u * u * a.y + 2 * u * t * cy + t * t * b.y)
  }
  return out
}

/** Trim a polyline's ends so it starts/ends on the rims of two circles. */
export function trimToRims(poly: Poly, ra: number, rb: number): Poly {
  const n = poly.length / 2
  if (n < 2) return poly.slice()
  const sx = poly[0],
    sy = poly[1],
    ex = poly[(n - 1) * 2],
    ey = poly[(n - 1) * 2 + 1]
  let i0 = 0,
    i1 = n - 1
  while (i0 < n - 1 && Math.hypot(poly[i0 * 2] - sx, poly[i0 * 2 + 1] - sy) < ra) i0++
  while (i1 > i0 && Math.hypot(poly[i1 * 2] - ex, poly[i1 * 2 + 1] - ey) < rb) i1--
  if (i1 <= i0) return [(sx + ex) / 2, (sy + ey) / 2]
  return poly.slice(i0 * 2, i1 * 2 + 2)
}

/** Small deterministic hash → 0..1 (particle seeds). */
export function hash01(seed: number, i: number): number {
  let x = Math.imul(seed ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967295
}

/** FNV-1a of a string (per-anomaly seeds). */
export function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * A jagged, lightning-like rift from a to b: `segs` pieces whose joints
 * wander sideways by up to `amp` (largest mid-way, zero at the ends). The
 * same seed gives the same rift — callers step the seed to make it crackle.
 */
export function riftLine(a: Pt, b: Pt, seed: number, segs = 9, amp = 10): Poly {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const d = Math.hypot(dx, dy) || 1
  const nx = -dy / d,
    ny = dx / d
  const out: Poly = [a.x, a.y]
  for (let i = 1; i < segs; i++) {
    const t = i / segs
    const env = Math.sin(t * Math.PI)
    const off = (hash01(seed, i) * 2 - 1) * amp * env
    out.push(a.x + dx * t + nx * off, a.y + dy * t + ny * off)
  }
  out.push(b.x, b.y)
  return out
}

/** The mirror pane between two selves: a segment through their midpoint,
 *  perpendicular to the line joining them, `len` long. */
export function mirrorPane(a: Pt, b: Pt, len: number): [Pt, Pt] {
  const mx = (a.x + b.x) / 2,
    my = (a.y + b.y) / 2
  const dx = b.x - a.x,
    dy = b.y - a.y
  const d = Math.hypot(dx, dy) || 1
  const nx = (-dy / d) * (len / 2),
    ny = (dx / d) * (len / 2)
  return [
    { x: mx - nx, y: my - ny },
    { x: mx + nx, y: my + ny }
  ]
}

/** Join several points with the shortest tree (Prim's) — which pairs of an
 *  anomaly with 3+ members get a bridge. Returns index pairs. */
export function shortestTree(pts: Pt[]): [number, number][] {
  const n = pts.length
  if (n < 2) return []
  const inTree = new Array(n).fill(false)
  const best = new Array(n).fill(Infinity)
  const from = new Array(n).fill(-1)
  best[0] = 0
  const out: [number, number][] = []
  for (let k = 0; k < n; k++) {
    let v = -1
    for (let i = 0; i < n; i++) if (!inTree[i] && (v < 0 || best[i] < best[v])) v = i
    inTree[v] = true
    if (from[v] >= 0) out.push([from[v], v])
    for (let i = 0; i < n; i++) {
      if (inTree[i]) continue
      const d = Math.hypot(pts[i].x - pts[v].x, pts[i].y - pts[v].y)
      if (d < best[i]) {
        best[i] = d
        from[i] = v
      }
    }
  }
  return out
}

/** 1 → I, 4 → IV, 12 → XII (rebirth numerals; 1..39, else the number). */
export function roman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 39) return String(n)
  const tens = ['', 'X', 'XX', 'XXX'][Math.floor(n / 10)]
  const ones = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10]
  return tens + ones
}

/** Smooth 0→1→0 envelope over a particle's life (fade in, hold, fade out). */
export function lifeEnvelope(u: number, fadeIn = 0.15, fadeOut = 0.2): number {
  if (u <= 0 || u >= 1) return 0
  if (u < fadeIn) return u / fadeIn
  if (u > 1 - fadeOut) return (1 - u) / fadeOut
  return 1
}

/** The hourglass's flip: 0 → π over `dur` seconds once every `every`
 *  seconds (eased), so the icon turns over now and then. */
export function flipAngle(t: number, every = 3.2, dur = 0.55): number {
  const k = Math.floor(t / every)
  const p = Math.min(1, (t - k * every) / dur)
  const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
  return (k + e) * Math.PI
}
