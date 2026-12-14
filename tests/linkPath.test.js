import { describe, it, expect } from 'vitest'
import {
  SHAPE_MAX_POINTS,
  shapeSegments,
  fromFrame,
  toFrame,
  readShape,
  mirrorShape,
  shapeRecord,
  densePath,
  resampleByImportance,
  samplePath,
  nearestOnPolyline,
  insertIndexAt,
  insertPoint,
  straightenShape,
  snapPoint,
  captureFrame,
  blendFrom,
  easeInOut
} from '../src/renderer/src/components/graph/linkPath'
import {
  routePoints,
  linkSegments,
  LINK_SEGMENTS
} from '../src/renderer/src/components/graph/linkRouting.js'
import { trimEnds } from '../src/renderer/src/components/graph/linkEnds.js'

const S = { x: 0, y: 0 }
const T = { x: 200, y: 0 }
const minDist = (pts, p) => Math.min(...pts.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))
const pathLen = (pts) => {
  let L = 0
  for (let i = 1; i < pts.length; i++)
    L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return L
}
// distance from p to the infinite line a→b
const lineDist = (p, a, b) =>
  Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y)

describe('chord frame', () => {
  it('round-trips and follows the endpoints', () => {
    const A = { x: 10, y: 20 },
      B = { x: 110, y: -30 }
    const p = { x: 60, y: 40 }
    const [u, v] = toFrame(A, B, p)
    const q = fromFrame(A, B, u, v)
    expect(q.x).toBeCloseTo(60, 9)
    expect(q.y).toBeCloseTo(40, 9)
    // the chord midpoint is (½, 0); the left normal is +v
    expect(toFrame(S, T, { x: 100, y: 0 })).toEqual([0.5, 0])
    expect(fromFrame(S, T, 0.5, 0.25)).toEqual({ x: 100, y: 50 })
    // scaling both endpoints scales the point with them
    const r = fromFrame({ x: 0, y: 0 }, { x: 400, y: 0 }, 0.5, 0.25)
    expect(r).toEqual({ x: 200, y: 100 })
  })
})

describe('records', () => {
  it('reads, validates and caps stored points', () => {
    expect(readShape(null)).toBeNull()
    expect(readShape({ a: [0.3, 0.1], b: [0.6, 0.1] })).toBeNull() // a legacy cubic
    expect(readShape({ p: [] })).toBeNull()
    const pts = readShape({
      p: [
        [0.2, 0.1, 1],
        ['x', 0],
        [0.5, NaN],
        [0.7, -0.2, 7],
        [999, 0]
      ]
    })
    expect(pts).toEqual([
      [0.2, 0.1, 1],
      [0.7, -0.2, 0]
    ])
    const many = { p: Array.from({ length: 40 }, (_, i) => [i / 40, 0.1, 0]) }
    expect(readShape(many)).toHaveLength(SHAPE_MAX_POINTS)
  })

  it('mirrors a shape recorded before the endpoints were swapped', () => {
    const rec = {
      p: [
        [0.2, 0.3, 1],
        [0.6, -0.1, 0]
      ],
      s: 'alice'
    }
    expect(readShape(rec, 'alice')).toEqual(rec.p)
    const m = readShape(rec, 'bob')
    expect(m[0][0]).toBeCloseTo(0.4)
    expect(m[0][1]).toBeCloseTo(0.1)
    expect(m[0][2]).toBe(0)
    expect(m[1]).toEqual([0.8, -0.3, 1])
    // mirroring twice is the identity, and the absolute points are the same
    const twice = mirrorShape(mirrorShape(rec.p))
    twice.forEach((q, i) => {
      expect(q[0]).toBeCloseTo(rec.p[i][0], 12)
      expect(q[1]).toBeCloseTo(rec.p[i][1], 12)
      expect(q[2]).toBe(rec.p[i][2])
    })
    const P = fromFrame(S, T, 0.2, 0.3),
      Q = fromFrame(T, S, m[1][0], m[1][1])
    expect(Q.x).toBeCloseTo(P.x, 9)
    expect(Q.y).toBeCloseTo(P.y, 9)
  })

  it('writes compact JSON records', () => {
    const rec = shapeRecord([[0.123456789, -0.5, 1]], 'p1')
    expect(rec).toEqual({ p: [[0.12346, -0.5, 1]], s: 'p1' })
    expect(JSON.parse(JSON.stringify(rec))).toEqual(rec)
  })
})

describe('sample budget', () => {
  it('grows with the points and is capped', () => {
    expect(shapeSegments(1)).toBeGreaterThan(LINK_SEGMENTS)
    expect(shapeSegments(5)).toBeGreaterThan(shapeSegments(1))
    expect(shapeSegments(SHAPE_MAX_POINTS)).toBeLessThanOrEqual(240)
    expect(shapeSegments(1000)).toBe(shapeSegments(SHAPE_MAX_POINTS + 50))
  })
})

describe('the path', () => {
  it('runs straight with no points and returns exactly n + 1 samples', () => {
    const pts = samplePath(S, T, [], [], 20)
    expect(pts).toHaveLength(21)
    expect(pts[0]).toEqual(S)
    expect(pts[20]).toEqual(T)
    for (const p of pts) expect(Math.abs(p.y)).toBeLessThan(1e-9)
  })

  it('passes through every smooth point', () => {
    const ctrl = [
      { x: 60, y: 50 },
      { x: 140, y: -40 }
    ]
    const { pts, knots } = densePath(S, T, ctrl, [0, 0])
    expect(knots).toHaveLength(2)
    for (let i = 0; i < 2; i++) {
      expect(pts[knots[i]].x).toBeCloseTo(ctrl[i].x, 6)
      expect(pts[knots[i]].y).toBeCloseTo(ctrl[i].y, 6)
    }
    // and the resampled line stays close to them too
    const out = samplePath(S, T, ctrl, [0, 0], shapeSegments(2))
    for (const c of ctrl) expect(minDist(out, c)).toBeLessThan(1.5)
  })

  it('makes corners: straight legs and a small round fillet', () => {
    const P = { x: 0, y: 150 } // an L: down, then across
    const Tl = { x: 150, y: 150 }
    const { pts } = densePath(S, Tl, [P], [1], 7)
    // every sample lies on one of the two legs (or inside the 7-unit fillet)
    for (const p of pts) {
      const onLegs = Math.min(lineDist(p, S, P), lineDist(p, P, Tl))
      if (Math.hypot(p.x - P.x, p.y - P.y) > 7.01) expect(onLegs).toBeLessThan(1e-6)
    }
    // the fillet keeps the line off the exact corner, but only just
    const d = minDist(pts, P)
    expect(d).toBeGreaterThan(0.5)
    expect(d).toBeLessThan(3.5)
  })

  it('morphs continuously from smooth to corner', () => {
    const ctrl = [{ x: 100, y: 80 }]
    const at = (s) => samplePath(S, T, ctrl, [s], 40)
    let prev = at(0)
    for (let k = 1; k <= 10; k++) {
      const cur = at(k / 10)
      let maxStep = 0
      for (let i = 0; i < cur.length; i++)
        maxStep = Math.max(maxStep, Math.hypot(cur[i].x - prev[i].x, cur[i].y - prev[i].y))
      expect(maxStep).toBeLessThan(12) // no jumps between neighbouring sharpness steps
      prev = cur
    }
  })

  it('never loops or overshoots wildly on uneven spacing (centripetal)', () => {
    // a tight cluster next to a long span — uniform Catmull-Rom loops here
    const ctrl = [
      { x: 100, y: 0.5 },
      { x: 101, y: 1 },
      { x: 102, y: 0.5 }
    ]
    const out = samplePath(S, T, ctrl, [0, 0, 0], shapeSegments(3))
    for (const p of out) {
      expect(p.x).toBeGreaterThan(-10)
      expect(p.x).toBeLessThan(210)
      expect(Math.abs(p.y)).toBeLessThan(20)
    }
  })

  it('survives duplicate and coincident points', () => {
    const ctrl = [
      { x: 0, y: 0 }, // on S
      { x: 80, y: 40 },
      { x: 80, y: 40 }, // duplicate
      { x: 200, y: 0 } // on T
    ]
    const out = samplePath(S, T, ctrl, [1, 0, 1, 0], 60)
    expect(out).toHaveLength(61)
    for (const p of out) {
      expect(Number.isFinite(p.x)).toBe(true)
      expect(Number.isFinite(p.y)).toBe(true)
    }
    expect(minDist(out, { x: 80, y: 40 })).toBeLessThan(4)
    // a zero-length link with points collapses quietly
    const z = samplePath(S, S, [{ x: 0, y: 0 }], [0], 10)
    for (const p of z) expect(p).toEqual({ x: 0, y: 0 })
  })

  it('spends samples on bends, not on straight runs', () => {
    const P = { x: 0, y: 300 }
    const Tl = { x: 300, y: 300 }
    const out = samplePath(S, Tl, [P], [1], 40)
    const near = out.filter((p) => Math.hypot(p.x - P.x, p.y - P.y) < 10).length
    expect(near).toBeGreaterThanOrEqual(8) // the fillet is a tiny part of the length
    expect(pathLen(out)).toBeGreaterThan(590)
    expect(pathLen(out)).toBeLessThan(601)
  })

  it('resamples an arbitrary polyline with exact endpoints', () => {
    const poly = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 }
    ]
    const out = resampleByImportance(poly, 8)
    expect(out).toHaveLength(9)
    expect(out[0]).toEqual({ x: 0, y: 0 })
    expect(out[8]).toEqual({ x: 10, y: 10 })
  })
})

describe('editing helpers', () => {
  it('finds the nearest point and where an insert goes', () => {
    const ctrl = [{ x: 100, y: 60 }]
    const { pts, knots } = densePath(S, T, ctrl, [0])
    const before = nearestOnPolyline(pts, { x: 40, y: 50 })
    const after = nearestOnPolyline(pts, { x: 170, y: 50 })
    expect(before.dist).toBeLessThan(30)
    expect(insertIndexAt(knots, before.s)).toBe(0)
    expect(insertIndexAt(knots, after.s)).toBe(1)
    const exact = nearestOnPolyline(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 }
      ],
      { x: 4, y: 3 }
    )
    expect(exact).toMatchObject({ s: 0.4, x: 4, y: 0, dist: 3 })
  })

  it('inserts within the cap and straightens onto the chord', () => {
    let pts = [[0.3, 0.2, 0]]
    pts = insertPoint(pts, 1, 0.7, -0.1, 1)
    expect(pts).toEqual([
      [0.3, 0.2, 0],
      [0.7, -0.1, 1]
    ])
    const full = Array.from({ length: SHAPE_MAX_POINTS }, () => [0.5, 0, 0])
    expect(insertPoint(full, 0, 0.1, 0.1)).toBe(full)
    expect(straightenShape(pts)).toEqual([
      [0.3, 0, 0],
      [0.7, 0, 1]
    ])
    expect(straightenShape([])).toEqual([[0.5, 0, 0]])
  })
})

describe('snapping', () => {
  const tol = 6
  it('aligns with a neighbour horizontally and vertically', () => {
    const r = snapPoint({ x: 103, y: 47 }, { neighbours: [{ x: 100, y: 0 }], align: [], tol })
    expect(r.x).toBe(100)
    expect(r.guides.map((g) => g.kind)).toContain('x')
    const h = snapPoint({ x: 60, y: 4 }, { neighbours: [{ x: 0, y: 0 }], align: [], tol })
    expect(h.y).toBe(0)
  })

  it('snaps to 45° from a neighbour', () => {
    const r = snapPoint({ x: 52, y: 48 }, { neighbours: [{ x: 0, y: 0 }], align: [], tol })
    expect(r.x).toBeCloseTo(r.y, 9)
    expect(r.guides[0].kind).toBe('angle')
  })

  it('combines an axis alignment with a diagonal', () => {
    // x pinned by a node centre, y found on the 45° line from the neighbour
    const r = snapPoint(
      { x: 61, y: 57 },
      { neighbours: [{ x: 0, y: 0 }], align: [{ x: 60, y: 400 }], tol }
    )
    expect(r.x).toBe(60)
    expect(r.y).toBeCloseTo(60, 9)
    expect(r.guides.map((g) => g.kind).sort()).toEqual(['angle', 'x'])
  })

  it('leaves the point alone out of range', () => {
    const p = { x: 37, y: 81 }
    const r = snapPoint(p, { neighbours: [{ x: 0, y: 0 }], align: [{ x: 200, y: 200 }], tol })
    expect(r).toEqual({ x: 37, y: 81, guides: [] })
  })
})

describe('morphs', () => {
  it('captures a shape that follows the endpoints and blends from it', () => {
    const old = samplePath(S, T, [{ x: 100, y: 80 }], [0], 30)
    const from = captureFrame(old, S, T, 32)
    const now = samplePath(S, T, [], [], 30) // straightened
    const k0 = blendFrom(
      now.map((p) => ({ ...p })),
      from,
      S,
      T,
      0
    )
    expect(Math.max(...k0.map((p) => p.y))).toBeGreaterThan(70) // still the old bow
    const k1 = blendFrom(
      now.map((p) => ({ ...p })),
      from,
      S,
      T,
      1
    )
    expect(k1).toEqual(now)
    const half = blendFrom(
      now.map((p) => ({ ...p })),
      from,
      S,
      T,
      0.5
    )
    const peak = Math.max(...half.map((p) => p.y))
    expect(peak).toBeGreaterThan(30)
    expect(peak).toBeLessThan(50)
    expect(easeInOut(0)).toBe(0)
    expect(easeInOut(1)).toBe(1)
    expect(easeInOut(0.5)).toBeCloseTo(0.5)
  })
})

describe('routing integration', () => {
  const node = (id, x, y) => ({ id, x, y })
  it('a shaped link overrides every route and carries more samples', () => {
    const d = {
      id: 'r1',
      source: node('a', 0, 0),
      target: node('b', 200, 0),
      _shape: { pts: [[0.5, 0.4, 1]], sharp: [1] }
    }
    const n = linkSegments(d)
    expect(n).toBe(shapeSegments(1))
    for (const route of ['organic', 'straight', 'elbow', 'trident', 'bezier', 'brush', 'wave']) {
      const { points } = routePoints(d, { linkRoute: route, lineCurvature: 0.2 }, n)
      expect(points).toHaveLength(n + 1)
      expect(minDist(points, { x: 100, y: 80 })).toBeLessThan(4) // through the corner
    }
    // the cut at the node rims still finds both ends along the curve
    const { points } = routePoints(d, { linkRoute: 'organic' }, n)
    const span = trimEnds(points, 22, 22)
    expect(span).not.toBeNull()
    expect(span.len).toBeGreaterThan(200)
    // without points it is an ordinary link again
    expect(linkSegments({ ...d, _shape: null })).toBe(LINK_SEGMENTS)
  })

  it('blends from a captured shape while a morph runs', () => {
    const d = { id: 'r2', source: node('a', 0, 0), target: node('b', 200, 0) }
    const bow = samplePath(S, T, [{ x: 100, y: 90 }], [0], 30)
    d._morph = { from: captureFrame(bow, S, T), k: 0 }
    const { points } = routePoints(d, { linkRoute: 'straight' }, LINK_SEGMENTS)
    expect(Math.max(...points.map((p) => p.y))).toBeGreaterThan(80)
  })
})
