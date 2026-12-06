// Line ends of routed links — pure geometry, no D3/Three/store dependency.
//
// A routed link is a polyline of `segments + 1` samples that runs from the
// source node's centre to the target node's centre (see linkRouting.js). When a
// line has a styled START or END (an arrow, a dot, a bar … — see lineLooks.ts)
// that part must sit where the CURVE leaves the node's disc, and follow the
// curve there: the old code aimed along the last sample segment — hidden under
// the portrait — and backed off along that straight tangent, so on a bent curve
// the arrow floated beside the line and pointed a different way. Here the
// polyline is cut at the rim(s) and resampled, so the ribbon itself runs from
// rim to rim and the shader draws each end inside it.
//
// Positions along the polyline are FRACTIONAL SAMPLE INDICES `s` (0 … n−1):
// floor(s) is the segment, the fraction is how far along it.

/** Point at fractional index `s`. Writes into `out` (allocation-free hot path). */
export function pointAt(pts, s, out = { x: 0, y: 0 }) {
  const last = pts.length - 1
  if (s <= 0) {
    out.x = pts[0].x
    out.y = pts[0].y
    return out
  }
  if (s >= last) {
    out.x = pts[last].x
    out.y = pts[last].y
    return out
  }
  const i = Math.floor(s),
    f = s - i
  out.x = pts[i].x + (pts[i + 1].x - pts[i].x) * f
  out.y = pts[i].y + (pts[i + 1].y - pts[i].y) * f
  return out
}

// Where segment a→b crosses the circle (c, r) — `a` outside, `b` inside — as
// the fraction along a→b (the crossing nearest `a`).
function crossing(a, b, c, r, da, db) {
  const ex = b.x - a.x,
    ey = b.y - a.y
  const fx = a.x - c.x,
    fy = a.y - c.y
  const A = ex * ex + ey * ey
  if (A < 1e-9) return 0
  const B = 2 * (fx * ex + fy * ey)
  const C = fx * fx + fy * fy - r * r
  const disc = B * B - 4 * A * C
  const f = disc > 0 ? (-B - Math.sqrt(disc)) / (2 * A) : (da - r) / Math.max(da - db, 1e-6)
  return Math.min(1, Math.max(0, f))
}

/** Where the curve last leaves the disc of radius `r` around `c`, walking back
 *  from the end: the fractional index of that crossing, or null when the whole
 *  curve lies inside (overlapping nodes). */
export function exitIndex(pts, c, r) {
  const last = pts.length - 1
  let db = Math.hypot(pts[last].x - c.x, pts[last].y - c.y)
  if (db >= r) return last // the end is already outside (r = 0 or an odd route)
  for (let i = last - 1; i >= 0; i--) {
    const da = Math.hypot(pts[i].x - c.x, pts[i].y - c.y)
    if (da >= r) return i + crossing(pts[i], pts[i + 1], c, r, da, db)
    db = da
  }
  return null
}

/** Mirror of exitIndex for the START: where the curve first leaves the disc
 *  around `c`, walking forward from the first sample. */
export function enterIndex(pts, c, r) {
  let db = Math.hypot(pts[0].x - c.x, pts[0].y - c.y)
  if (db >= r) return 0
  for (let i = 1; i < pts.length; i++) {
    const da = Math.hypot(pts[i].x - c.x, pts[i].y - c.y)
    if (da >= r) return i - crossing(pts[i], pts[i - 1], c, r, da, db)
    db = da
  }
  return null
}

/** Curve length between fractional indices s0 < s1. */
export function arcBetween(pts, s0, s1) {
  if (!(s1 > s0)) return 0
  const a = pointAt(pts, s0),
    b = pointAt(pts, s1)
  const i0 = Math.floor(s0) + 1,
    i1 = Math.ceil(s1) - 1
  if (i0 > i1) return Math.hypot(b.x - a.x, b.y - a.y)
  let len = Math.hypot(pts[i0].x - a.x, pts[i0].y - a.y)
  for (let i = i0; i < i1; i++) len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y)
  return len + Math.hypot(b.x - pts[i1].x, b.y - pts[i1].y)
}

/** Walk `dist` world units back along the curve from fractional index `s`.
 *  Returns the fractional index reached (clamped at 0). */
export function backAlong(pts, s, dist) {
  let i = Math.min(Math.floor(s), pts.length - 2)
  let f = s - i
  let left = dist
  while (i >= 0) {
    const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y)
    const here = segLen * f // length from sample i up to the current spot
    if (here >= left && segLen > 1e-9) return i + (here - left) / segLen
    left -= here
    i--
    f = 1
  }
  return 0
}

/** Resample the polyline over [s0, s1] into `out` (same sample count), keeping
 *  the route's own sample spacing (fillet-dense routes stay dense where they
 *  turn) — the ribbon then simply runs from s0 to s1. */
export function resampleRange(pts, s0, s1, out) {
  const n = pts.length - 1
  for (let k = 0; k <= n; k++) pointAt(pts, s0 + (k / n) * (s1 - s0), out[k])
  return out
}

/** Cut a routed polyline at the node rims. `r0` / `r1` = clear radius around
 *  the first / last sample (null = leave that end alone, running to the centre
 *  under the node as plain lines always have). Returns { s0, s1, len } — the
 *  kept span and its curve length — or null when nothing is left between the
 *  two rims (the nodes overlap). */
export function trimEnds(pts, r0, r1) {
  const last = pts.length - 1
  const s0 = r0 > 0 ? enterIndex(pts, pts[0], r0) : 0
  const s1 = r1 > 0 ? exitIndex(pts, pts[last], r1) : last
  if (s0 == null || s1 == null || !(s1 > s0)) return null
  return { s0, s1, len: arcBetween(pts, s0, s1) }
}
