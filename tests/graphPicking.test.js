import { describe, it, expect } from 'vitest'
import { Picker } from '../src/renderer/src/components/graph/webgl/Picking.js'
import { routePoints, LINK_SEGMENTS } from '../src/renderer/src/components/graph/linkRouting.js'
import { linkCurvePoints } from '../src/renderer/src/components/graph/linkHelpers.js'

// A seeded scatter of nodes with random links between them.
function makeGraph(n, m, seed = 7) {
  let s = seed
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: 'n' + i,
    x: rnd() * 2000,
    y: rnd() * 1400
  }))
  const links = Array.from({ length: m }, (_, i) => ({
    id: 'l' + i,
    type: 'parent_child',
    source: nodes[Math.floor(rnd() * n)],
    target: nodes[Math.floor(rnd() * n)]
  }))
  return { nodes, links, rnd }
}

// The pre-cache algorithm: route every link, nearest segment wins.
function bruteLink(wx, wy, links, gs, tol) {
  let best = null,
    bestD = tol
  for (const d of links) {
    const { points } = routePoints(d, gs, LINK_SEGMENTS)
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i],
        b = points[i + 1]
      const dx = b.x - a.x,
        dy = b.y - a.y
      const len2 = dx * dx + dy * dy || 1
      let t = ((wx - a.x) * dx + (wy - a.y) * dy) / len2
      t = Math.max(0, Math.min(1, t))
      const dist = Math.hypot(wx - (a.x + t * dx), wy - (a.y + t * dy))
      if (dist < bestD) {
        bestD = dist
        best = d
      }
    }
  }
  return best
}

describe('graph picking (cached link curves)', () => {
  const gs = { linkRoute: 'organic', lineCurvature: 0.18 }

  it('matches the brute-force pick everywhere', () => {
    const { nodes, links, rnd } = makeGraph(200, 320)
    const picker = new Picker()
    for (let k = 0; k < 400; k++) {
      const x = rnd() * 2000,
        y = rnd() * 1400
      expect(picker.pickLink(x, y, links, gs, 9)?.id ?? null).toBe(
        bruteLink(x, y, links, gs, 9)?.id ?? null
      )
    }
    expect(nodes.length).toBe(200)
  })

  it('re-routes after invalidate (nodes moved) and on a route change', () => {
    const { nodes, links } = makeGraph(40, 60)
    const picker = new Picker()
    const d = links[0]
    const mid = routePoints(d, gs, LINK_SEGMENTS).points[Math.floor(LINK_SEGMENTS / 2)]
    expect(picker.pickLink(mid.x, mid.y, links, gs, 3)).toBeTruthy()
    // Move every node far away: the stale cache would still answer.
    for (const n of nodes) n.x += 10000
    picker.invalidate()
    expect(picker.pickLink(mid.x, mid.y, links, gs, 3)).toBe(null)
    // A different route re-routes without an explicit invalidate.
    const straight = { linkRoute: 'straight', lineCurvature: 0.18 }
    const p = routePoints(d, straight, LINK_SEGMENTS).points[3]
    expect(picker.pickLink(p.x, p.y, links, straight, 9)?.id).toBe(
      bruteLink(p.x, p.y, links, straight, 9)?.id
    )
  })

  it('linkCurvePoints fills a scratch array identically to a fresh one', () => {
    const { links } = makeGraph(30, 30)
    const out = []
    for (const d of links) {
      const a = linkCurvePoints(d, 0.2, 14).points
      const b = linkCurvePoints(d, 0.2, 14, out).points
      expect(b).toBe(out)
      expect(b.map((p) => [p.x, p.y])).toEqual(a.map((p) => [p.x, p.y]))
    }
  })
})
