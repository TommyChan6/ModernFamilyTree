import { describe, it, expect } from 'vitest'
import {
  pointAt,
  exitIndex,
  enterIndex,
  arcBetween,
  backAlong,
  resampleRange,
  trimEnds
} from '../src/renderer/src/components/graph/linkEnds.js'
import { cubicAt } from '../src/renderer/src/components/graph/linkRouting.js'

const N = 18
const line = (x0, y0, x1, y1) =>
  Array.from({ length: N + 1 }, (_, i) => ({
    x: x0 + ((x1 - x0) * i) / N,
    y: y0 + ((y1 - y0) * i) / N
  }))
// The bezier route's default parent → child swoop: leaves and arrives VERTICALLY
// although the chord runs diagonally — the case where the old end-tangent arrow drifted.
const swoop = () => {
  const S = { x: 0, y: 0 },
    T = { x: 200, y: 160 }
  const c1 = { x: 0, y: 80 },
    c2 = { x: 200, y: 80 }
  return Array.from({ length: N + 1 }, (_, i) => cubicAt(S, c1, c2, T, i / N))
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// Distance from p to the polyline (min over its segments).
function distToCurve(pts, p) {
  let best = Infinity
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1]
    const ex = b.x - a.x,
      ey = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey)))
    best = Math.min(best, Math.hypot(a.x + ex * t - p.x, a.y + ey * t - p.y))
  }
  return best
}

describe('polyline walking', () => {
  it('interpolates fractional indices', () => {
    const pts = line(0, 0, 180, 0)
    expect(pointAt(pts, 2.5).x).toBeCloseTo(25)
    expect(pointAt(pts, -1).x).toBe(0)
    expect(pointAt(pts, 99).x).toBe(180)
  })

  it('finds where the curve leaves a disc at either end', () => {
    const pts = line(0, 0, 180, 0)
    expect(pointAt(pts, exitIndex(pts, pts[N], 22)).x).toBeCloseTo(158, 5)
    expect(pointAt(pts, enterIndex(pts, pts[0], 22)).x).toBeCloseTo(22, 5)
    expect(exitIndex(pts, pts[N], 500)).toBeNull()
    expect(enterIndex(pts, pts[0], 500)).toBeNull()
  })

  it('measures and walks arc length', () => {
    const pts = line(0, 0, 180, 0)
    expect(arcBetween(pts, 2.2, 16.5)).toBeCloseTo(143, 5)
    expect(arcBetween(pts, 3.1, 3.6)).toBeCloseTo(5, 5)
    expect(pointAt(pts, backAlong(pts, 16, 35)).x).toBeCloseTo(125, 5)
    expect(backAlong(pts, 3, 1000)).toBe(0)
  })

  it('resamples onto a span of the same curve', () => {
    const pts = swoop()
    const out = Array.from({ length: N + 1 }, () => ({ x: 0, y: 0 }))
    resampleRange(pts, 2.25, 12.5, out)
    expect(dist(out[0], pointAt(pts, 2.25))).toBeLessThan(1e-9)
    expect(dist(out[N], pointAt(pts, 12.5))).toBeLessThan(1e-9)
    for (const p of out) expect(distToCurve(pts, p)).toBeLessThan(1e-6)
  })
})

describe('trimEnds', () => {
  it('cuts a styled end on the node rim, on the curve', () => {
    const pts = swoop()
    const span = trimEnds(pts, 0, 23.5)
    expect(span.s0).toBe(0) // the plain start still runs to the centre
    const end = pointAt(pts, span.s1)
    expect(dist(end, pts[N])).toBeCloseTo(23.5, 4)
    expect(distToCurve(pts, end)).toBeLessThan(1e-6)
  })

  it('follows the bend at the rim, not the hidden end tangent', () => {
    const pts = swoop()
    const span = trimEnds(pts, 0, 23.5)
    const tip = pointAt(pts, span.s1)
    const back = pointAt(pts, backAlong(pts, span.s1, 9))
    const dir = Math.atan2(tip.y - back.y, tip.x - back.x)
    const a = pts[N - 1],
      b = pts[N]
    const hidden = Math.atan2(b.y - a.y, b.x - a.x) // straight down, under the node
    expect(Math.abs(dir - hidden)).toBeGreaterThan((10 * Math.PI) / 180)
    expect(Math.cos(dir)).toBeGreaterThan(0.3) // still travelling right as well as down
  })

  it('trims both ends and reports the kept length', () => {
    const pts = line(0, 0, 180, 0)
    const span = trimEnds(pts, 20, 30)
    expect(pointAt(pts, span.s0).x).toBeCloseTo(20, 5)
    expect(pointAt(pts, span.s1).x).toBeCloseTo(150, 5)
    expect(span.len).toBeCloseTo(130, 5)
  })

  it('gives up when the rims overlap', () => {
    expect(trimEnds(line(0, 0, 30, 0), 20, 20)).toBeNull()
    expect(trimEnds(line(0, 0, 10, 0), 0, 23.5)).toBeNull()
  })
})
