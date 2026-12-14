import { describe, it, expect } from 'vitest'
import {
  UNTYPED,
  sanitizeClusterConfig,
  isClustering,
  tagTypeGroups,
  activeTagIds,
  toggleClusterTag,
  toggleClusterType,
  clearClusters,
  clusterMembership,
  clusterCounts,
  clusterRadius,
  layoutCentres,
  layoutColumns,
  meanCentre,
  clusterForce,
  clusterK,
  pinnedTargets,
  gatherTargets,
  relaxTargets,
  homeMoves,
  restingPositions,
  physicsForce
} from '../src/renderer/src/components/graph/tagClusters'
import { solidRings } from '../src/renderer/src/components/graph/webgl/tagClusterDraw.js'

const TAGS = [
  { id: 'stark', label: 'Stark', type: 'House', color: '#888888' },
  { id: 'lan', label: 'Lannister', type: 'House', color: '#aa2222' },
  { id: 'tyr', label: 'Tyrell', type: 'House', color: '#22aa22' },
  { id: 'fire', label: 'Fire', type: 'Element', color: '#ff5500' },
  { id: 'misc', label: 'Misc', type: '', color: '#5555ff' }
]
const MEMBERS = new Map([
  ['stark', ['a', 'b', 'c']],
  ['lan', ['d', 'e']],
  ['tyr', []],
  ['fire', ['a', 'd']],
  ['misc', ['f']]
])

describe('config', () => {
  it('sanitizes junk and keeps the useful parts', () => {
    expect(sanitizeClusterConfig(null)).toBe(null)
    expect(sanitizeClusterConfig({ tags: [] })).toBe(null)
    const c = sanitizeClusterConfig({
      tags: ['a', 'a', 3, '', 'b'],
      type: 7,
      home: { x: { x: 1, y: 2 }, bad: { x: 'q' } }
    })
    expect(c).toEqual({ tags: ['a', 'b'], type: null, home: { x: { x: 1, y: 2 } } })
    expect(isClustering(c)).toBe(true)
    expect(isClustering({ tags: [], type: null, home: {} })).toBe(false)
    expect(sanitizeClusterConfig({ tags: [], type: '' })).toEqual({ tags: [], type: '' })
  })

  it('groups tags by type, typed A→Z then untyped, biggest tags first', () => {
    const g = tagTypeGroups(TAGS, MEMBERS)
    expect(g.map((x) => x.type)).toEqual(['Element', 'House', UNTYPED])
    const house = g[1]
    expect(house.tags.map((t) => t.id)).toEqual(['stark', 'lan', 'tyr'])
    expect(house.tags.map((t) => t.count)).toEqual([3, 2, 0])
    expect(house.people).toBe(5)
  })

  it('expands a whole type live and drops deleted tags', () => {
    expect(activeTagIds({ tags: [], type: 'House' }, TAGS)).toEqual(['stark', 'lan', 'tyr'])
    expect(activeTagIds({ tags: [], type: UNTYPED }, TAGS)).toEqual(['misc'])
    expect(activeTagIds({ tags: ['gone', 'fire'], type: null }, TAGS)).toEqual(['fire'])
    expect(activeTagIds(null, TAGS)).toEqual([])
  })

  it('toggles chips, types and clears (remembering homes)', () => {
    let c = toggleClusterTag(null, 'stark', TAGS)
    expect(c).toEqual({ tags: ['stark'], type: null })
    c = toggleClusterTag(c, 'fire', TAGS)
    expect(c.tags).toEqual(['stark', 'fire'])
    c = toggleClusterTag(c, 'stark', TAGS)
    expect(c.tags).toEqual(['fire'])
    c = toggleClusterType({ ...c, home: { a: { x: 0, y: 0 } } }, 'House')
    expect(c.type).toBe('House')
    expect(c.home).toEqual({ a: { x: 0, y: 0 } })
    // a chip click inside a whole-type selection makes it explicit
    const d = toggleClusterTag(c, 'lan', TAGS)
    expect(d).toMatchObject({ type: null, tags: ['stark', 'tyr'] })
    expect(toggleClusterType(c, 'House').type).toBe(null)
    const e = clearClusters(c)
    expect(isClustering(e)).toBe(false)
    expect(e.home).toEqual({ a: { x: 0, y: 0 } })
  })

  it('maps people to their active tags (several = overlap)', () => {
    const m = clusterMembership(['stark', 'fire'], MEMBERS)
    expect(m.get('a')).toEqual(['stark', 'fire'])
    expect(m.get('d')).toEqual(['fire'])
    expect(m.has('f')).toBe(false)
    const alive = clusterMembership(['stark'], MEMBERS, (id) => id !== 'b')
    expect([...alive.keys()]).toEqual(['a', 'c'])
    expect(clusterCounts(m).get('stark')).toBe(3)
  })
})

describe('centres', () => {
  it('grows a cluster with its member count', () => {
    expect(clusterRadius(9, 50)).toBeGreaterThan(clusterRadius(1, 50))
    expect(clusterRadius(0, 50)).toBe(clusterRadius(1, 50))
  })

  it('keeps one cluster on its own centroid', () => {
    const c = layoutCentres([{ id: 'a', count: 3, x: 40, y: -10 }], { x: 0, y: 0 }, 60)
    expect(c.get('a')).toMatchObject({ x: 40, y: -10 })
  })

  it('rings several clusters without overlap, in their angular order', () => {
    const list = [
      { id: 'e', count: 5, x: 100, y: 0 },
      { id: 's', count: 12, x: 0, y: 100 },
      { id: 'w', count: 2, x: -100, y: 0 },
      { id: 'n', count: 8, x: 0, y: -100 }
    ]
    const c = layoutCentres(list, { x: 0, y: 0 }, 60)
    const arr = [...c.values()]
    for (let i = 0; i < arr.length; i++)
      for (let j = i + 1; j < arr.length; j++)
        expect(Math.hypot(arr[i].x - arr[j].x, arr[i].y - arr[j].y)).toBeGreaterThanOrEqual(
          arr[i].r + arr[j].r
        )
    // the east cluster stays east-ish, the west one west-ish
    expect(c.get('e').x).toBeGreaterThan(0)
    expect(c.get('w').x).toBeLessThan(0)
  })

  it('puts many clusters on a non-overlapping grid', () => {
    const list = Array.from({ length: 30 }, (_, i) => ({
      id: 't' + i,
      count: 1 + (i % 7),
      x: Math.cos(i) * 300,
      y: Math.sin(i) * 300
    }))
    const c = layoutCentres(list, { x: 0, y: 0 }, 50)
    expect(c.size).toBe(30)
    const arr = [...c.values()]
    for (let i = 0; i < arr.length; i++)
      for (let j = i + 1; j < arr.length; j++)
        expect(Math.hypot(arr[i].x - arr[j].x, arr[i].y - arr[j].y)).toBeGreaterThanOrEqual(
          arr[i].r + arr[j].r - 1e-6
        )
  })

  it('lays row-layout columns side by side in their left→right order', () => {
    const c = layoutColumns(
      [
        { id: 'r', count: 4, x: 500 },
        { id: 'l', count: 2, x: -500 }
      ],
      0,
      80
    )
    expect(c.get('l')).toBeLessThan(c.get('r'))
    expect(layoutColumns([{ id: 'a', count: 3, x: 12 }], 0, 80).get('a')).toBe(12)
  })

  it('averages the centres of a person in several clusters', () => {
    const C = new Map([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 10, y: 20 }]
    ])
    expect(meanCentre(['a', 'b', 'gone'], (t) => C.get(t))).toEqual({ x: 5, y: 10 })
    expect(meanCentre(['gone'], (t) => C.get(t))).toBe(null)
  })
})

describe('clusterForce', () => {
  const nodes = () => [
    { id: 'a', x: -100, y: 0, vx: 0, vy: 0 },
    { id: 'b', x: 100, y: 0, vx: 0, vy: 0 },
    { id: 'u', x: 0, y: 300, vx: 0, vy: 0 }
  ]
  it('pulls members toward their live centroid; untagged feel nothing', () => {
    const ns = nodes()
    const f = clusterForce().strength(0.2)
    f.initialize(ns)
    f.setClusters(
      new Map([
        ['a', ['t']],
        ['b', ['t']]
      ]),
      new Map([['t', null]])
    )
    expect(f.active()).toBe(true)
    f(1)
    expect(ns[0].vx).toBeCloseTo(20)
    expect(ns[1].vx).toBeCloseTo(-20)
    expect(ns[2].vx).toBe(0)
    expect(ns[2].vy).toBe(0)
  })
  it('pulls a person in two tags to the mean of the fixed centres', () => {
    const ns = nodes()
    const f = clusterForce().strength(0.5)
    f.initialize(ns)
    f.setClusters(
      new Map([['u', ['p', 'q']]]),
      new Map([
        ['p', { x: 0, y: 0 }],
        ['q', { x: 100, y: 0 }]
      ])
    )
    f(1)
    expect(ns[2].vx).toBeCloseTo(25)
    expect(ns[2].vy).toBeCloseTo(-150)
  })
  it('switches off cleanly', () => {
    const f = clusterForce()
    f.initialize(nodes())
    f.setClusters(null)
    expect(f.active()).toBe(false)
    f(1)
    expect(clusterK(0)).toBeLessThan(clusterK(1))
  })
})

describe('pinned layouts', () => {
  const grid = () => {
    // two rows of 6, 100 apart; tag t = the outer two of each row
    const homes = new Map()
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 6; i++) homes.set(`p${r}${i}`, { x: i * 100, y: r * 200 })
    return homes
  }
  it('Free: members gather, nobody overlaps, outsiders stay near home', () => {
    const homes = grid()
    const membership = new Map(['p00', 'p05', 'p10', 'p15'].map((id) => [id, ['t']]))
    const moved = pinnedTargets({
      homes,
      membership,
      axis: 'xy',
      minDist: 70,
      strength: 1,
      spacing: 80
    })
    const pos = new Map(homes)
    for (const [id, p] of moved) pos.set(id, p)
    const m = ['p00', 'p05', 'p10', 'p15'].map((id) => pos.get(id))
    const spread = Math.max(...m.map((p) => p.x)) - Math.min(...m.map((p) => p.x))
    expect(spread).toBeLessThan(300) // was 500
    const all = [...pos.values()]
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++)
        expect(Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y)).toBeGreaterThan(60)
  })
  it('Birth / Generations: sideways only — y never changes', () => {
    const homes = grid()
    const membership = new Map([
      ['p00', ['a']],
      ['p13', ['a']],
      ['p05', ['b']],
      ['p10', ['b']]
    ])
    const moved = pinnedTargets({
      homes,
      membership,
      axis: 'x',
      minDist: 70,
      strength: 1,
      spacing: 80
    })
    for (const [id, p] of moved) expect(p.y).toBe(homes.get(id).y)
    const pos = new Map(homes)
    for (const [id, p] of moved) pos.set(id, p)
    // a's column is left of b's (a's members sat further left on average)
    const ax = (pos.get('p00').x + pos.get('p13').x) / 2
    const bx = (pos.get('p05').x + pos.get('p10').x) / 2
    expect(ax).toBeLessThan(bx)
    // within a row nobody overlaps
    for (const row of [0, 200]) {
      const xs = [...pos.values()]
        .filter((p) => p.y === row)
        .map((p) => p.x)
        .sort((a, b) => a - b)
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(60)
    }
  })
  it('nothing clustered = nothing moves', () => {
    expect(
      pinnedTargets({
        homes: grid(),
        membership: new Map(),
        axis: 'xy',
        minDist: 70,
        strength: 1,
        spacing: 80
      }).size
    ).toBe(0)
  })
  it('relaxation separates a stack deterministically', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      id: 'n' + i,
      x: 0,
      y: 0,
      ax: 0,
      ay: 0,
      pull: 0.05,
      hx: i
    }))
    const again = items.map((i) => ({ ...i }))
    relaxTargets(items, { axis: 'x', minDist: 50, iterations: 80 })
    relaxTargets(again, { axis: 'x', minDist: 50, iterations: 80 })
    expect(again.map((i) => i.x)).toEqual(items.map((i) => i.x)) // deterministic
    const xs = items.map((i) => i.x).sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(40)
  })
  it('sends people home unless they were moved by hand since', () => {
    const cfg = {
      tags: [],
      type: null,
      home: { a: { x: 0, y: 0 }, b: { x: 10, y: 10 } },
      placed: { a: { x: 100, y: 0 }, b: { x: 200, y: 0 } }
    }
    const now = new Map([
      ['a', { x: 100, y: 0 }], // still where it was put
      ['b', { x: 260, y: 40 }] // dragged since
    ])
    const back = homeMoves(now, cfg)
    expect(back.get('a')).toEqual({ x: 0, y: 0 })
    expect(back.has('b')).toBe(false)
    const rest = restingPositions(now, cfg)
    expect(rest.get('a')).toEqual({ x: 0, y: 0 })
    expect(rest.get('b')).toEqual({ x: 260, y: 40 })
  })
  it('plans 2 000 people quickly', () => {
    const homes = new Map()
    const membership = new Map()
    for (let i = 0; i < 2000; i++) {
      homes.set('p' + i, { x: (i % 50) * 90, y: Math.floor(i / 50) * 160 })
      if (i % 3 === 0) membership.set('p' + i, ['t' + (i % 7)])
    }
    const t0 = performance.now()
    const moved = pinnedTargets({
      homes,
      membership,
      axis: 'xy',
      minDist: 70,
      strength: 0.6,
      spacing: 80
    })
    expect(performance.now() - t0).toBeLessThan(1500)
    expect(moved.size).toBeGreaterThan(500)
  })
})

describe('organic gather (big pictures)', () => {
  // an interleaved blob: three houses dealt round-robin over a packed grid
  const homes = new Map()
  const membership = new Map()
  for (let i = 0; i < 900; i++) {
    homes.set('p' + i, { x: (i % 30) * 104, y: Math.floor(i / 30) * 104 })
    membership.set('p' + i, ['h' + (i % 3)])
  }
  const t0 = performance.now()
  const moved = gatherTargets({ homes, membership, minDist: 104, spacing: 130 })
  const ms = performance.now() - t0
  const pos = new Map(homes)
  for (const [id, p] of moved) pos.set(id, p)
  const stats = (h) => {
    const ps = [...pos].filter(([id]) => membership.get(id)[0] === h).map(([, p]) => p)
    const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length
    const cy = ps.reduce((s, p) => s + p.y, 0) / ps.length
    const r = Math.sqrt(ps.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / ps.length)
    return { cx, cy, r }
  }

  it('sorts a mixed blob into separate discs', () => {
    const s = ['h0', 'h1', 'h2'].map(stats)
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        const d = Math.hypot(s[i].cx - s[j].cx, s[i].cy - s[j].cy)
        // centres further apart than the two discs' RMS radii (√2 × RMS ≈ edge)
        expect(d).toBeGreaterThan(Math.SQRT2 * (s[i].r + s[j].r) * 0.85)
      }
  })
  it('keeps each house in its old arrangement (left stays left)', () => {
    const a = pos.get('p0') // top-left of h0
    const b = pos.get('p27') // top-right of h0
    expect(a.x).toBeLessThan(b.x)
  })
  it('packs without overlaps, quickly', () => {
    const all = [...pos.values()]
    let close = 0
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++)
        if (Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y) < 104 * 0.8) close++
    expect(close).toBeLessThan(all.length * 0.02)
    expect(ms).toBeLessThan(1500)
  })
})

describe('physicsForce', () => {
  it('centre gravity pulls in, generation pull sorts rows', () => {
    const ns = [
      { id: 'old', x: 0, y: 200, vx: 0, vy: 0 },
      { id: 'kid', x: 0, y: -200, vx: 0, vy: 0 }
    ]
    const f = physicsForce()
    f.initialize(ns)
    expect(f.active()).toBe(false)
    f.configure({
      genPull: 1,
      depths: new Map([
        ['old', 0],
        ['kid', 1]
      ]),
      rowGap: 100
    })
    f(1)
    expect(ns[0].vy).toBeLessThan(0) // the founder rises
    expect(ns[1].vy).toBeGreaterThan(0) // the child sinks
    const g = physicsForce()
    const m = [{ id: 'x', x: 500, y: 0, vx: 0, vy: 0 }]
    g.initialize(m)
    g.configure({ gravity: 1, cx: 0, cy: 0 })
    g(1)
    expect(m[0].vx).toBeLessThan(0)
  })
})

describe('solid membranes', () => {
  const circle = (cx, cy, r, n = 24) => {
    const ring = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      ring.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    }
    return ring
  }
  it('drops holes (rings nested in the outline) whatever their winding', () => {
    const outer = circle(0, 0, 300)
    const hole = circle(20, 0, 120)
    expect(solidRings([hole, outer], 0)).toEqual([outer])
  })
  it('drops small stray islands but keeps big separate bodies', () => {
    const main = circle(0, 0, 300)
    const stray = circle(900, 0, 30)
    const body = circle(-1200, 0, 200)
    const out = solidRings([stray, main, body], Math.PI * 40 * 40 * 4)
    expect(out).toContain(main)
    expect(out).toContain(body)
    expect(out).not.toContain(stray)
  })
  it('keeps a lone ring however small', () => {
    const tiny = circle(0, 0, 10)
    expect(solidRings([tiny], 1e9)).toEqual([tiny])
  })
})
