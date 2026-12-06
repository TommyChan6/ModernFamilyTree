import { describe, it, expect } from 'vitest'
import {
  familyIndex,
  siblingClusters,
  chronoSort,
  arrangeSiblingsXY,
  arrangeSiblingsOrder,
  couplePairs,
  leftPartner,
  arrangeCouplesXY,
  arrangeCouplesOrder,
  scopedRefreshTargets,
  scopedRefreshOrder
} from '../src/renderer/src/components/graph/arrangeFamily'

const P = (id, gender, year) => ({ id, gender, birth: year ? { year } : null })
const pc = (a, b) => ({ type: 'parent_child', person_a_id: a, person_b_id: b })
const sp = (a, b) => ({ type: 'spouse', person_a_id: a, person_b_id: b })

// F + M → c1 (1950), c2 (1945), c3 (1960); F + M2 → h (1970); c2 married w.
const persons = [
  P('F', 'male', 1920),
  P('M', 'female', 1922),
  P('M2', 'female', 1930),
  P('c1', 'male', 1950),
  P('c2', 'female', 1945),
  P('c3', 'male', 1960),
  P('h', 'female', 1970),
  P('w', 'male', 1944),
  P('x', 'male', 1950) // an outsider
]
const rels = [
  sp('F', 'M'),
  sp('F', 'M2'),
  pc('F', 'c1'),
  pc('M', 'c1'),
  pc('F', 'c2'),
  pc('M', 'c2'),
  pc('F', 'c3'),
  pc('M', 'c3'),
  pc('F', 'h'),
  pc('M2', 'h'),
  sp('c2', 'w')
]
const idx = () => familyIndex(persons, rels)
const ptMap = (obj) => new Map(Object.entries(obj).map(([id, x]) => [id, { x, y: 0 }]))

describe('sibling clusters', () => {
  it('joins half-siblings through the shared father', () => {
    const cl = siblingClusters(idx())
    expect(cl).toHaveLength(1)
    expect(new Set(cl[0])).toEqual(new Set(['c1', 'c2', 'c3', 'h']))
  })
  it('scopes to the selected children, or to a selected parent’s brood', () => {
    expect(siblingClusters(idx(), new Set(['c1']))).toEqual([])
    expect(new Set(siblingClusters(idx(), new Set(['c1', 'c3']))[0])).toEqual(new Set(['c1', 'c3']))
    expect(new Set(siblingClusters(idx(), new Set(['M']))[0])).toEqual(new Set(['c1', 'c2', 'c3']))
  })
  it('sorts by birth, undated at the young end, mirrored for rtl', () => {
    const ix = familyIndex([...persons, P('u', 'male', null)], [...rels, pc('F', 'u')])
    const pos = (id) => ['c1', 'c2', 'c3', 'h', 'u'].indexOf(id)
    const ids = ['c1', 'c2', 'c3', 'h', 'u']
    expect(chronoSort(ids, ix, 'ltr', pos)).toEqual(['c2', 'c1', 'c3', 'h', 'u'])
    expect(chronoSort(ids, ix, 'rtl', pos)).toEqual(['u', 'h', 'c3', 'c1', 'c2'])
  })
})

// A bigger family for the packing tests: c1 married s and has k1–k3, c3 has
// j1 and j2 alone; k2 married o and has g1, g2.
const bigPersons = [
  ...persons,
  P('s', 'female', 1952),
  P('k1', 'male', 1975),
  P('k2', 'female', 1977),
  P('k3', 'male', 1980),
  P('j1', 'female', 1985),
  P('j2', 'male', 1987),
  P('o', 'male', 1976),
  P('g1', 'male', 2000),
  P('g2', 'female', 2003)
]
const bigRels = [
  ...rels,
  sp('c1', 's'),
  ...['k1', 'k2', 'k3'].flatMap((k) => [pc('c1', k), pc('s', k)]),
  pc('c3', 'j1'),
  pc('c3', 'j2'),
  sp('k2', 'o'),
  ...['g1', 'g2'].flatMap((g) => [pc('k2', g), pc('o', g)])
]
const bigIdx = () => familyIndex(bigPersons, bigRels)
// Scattered: rows by y (0 parents, 100 children, 200 grandchildren, 300 next).
const bigPos = () =>
  new Map(
    Object.entries({
      F: [150, 0],
      M: [206, 0],
      M2: [420, 0],
      c1: [700, 100],
      s: [740, 100],
      c2: [-300, 100],
      w: [-250, 100],
      c3: [60, 100],
      h: [900, 100],
      k1: [500, 200],
      k2: [-50, 200],
      o: [0, 200],
      k3: [1200, 200],
      j1: [300, 200],
      j2: [320, 200],
      g1: [80, 300],
      g2: [-400, 300]
    }).map(([id, [x, y]]) => [id, { x, y }])
  )
const GAPS = { spouseGap: 56, siblingGap: 100, familyGap: 140 }
const after = (pos, moved) => (id) => moved.get(id) ?? pos.get(id)
/** Neighbours on one row: never nearer than the spouse gap. */
function rowsClear(p, ids, min = 56) {
  const rows = new Map()
  for (const id of ids) {
    const y = p(id).y
    rows.set(y, [...(rows.get(y) ?? []), p(id).x])
  }
  for (const xs of rows.values()) {
    xs.sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(min - 1e-6)
  }
}

describe('siblings on the graph', () => {
  it('packs the run eldest-left under the parents and carries a spouse along', () => {
    // row: c1  c2 w  c3  h
    const pos = ptMap({ c1: 0, c2: 100, w: 156, c3: 256, h: 356, F: 150, M: 206, M2: 300 })
    const moved = arrangeSiblingsXY(pos, idx(), 'ltr', { ...GAPS, reach: 140 })
    const x = (id) => after(pos, moved)(id).x
    // c2+w, c1, c3 a sibling gap apart; h (F+M2) a sibling gap past c3, both
    // families as near their parents' midpoints (178, 225) as that allows
    expect(x('w') - x('c2')).toBe(56)
    expect(x('c1') - x('w')).toBe(100)
    expect(x('c3') - x('c1')).toBe(100)
    expect(x('h') - x('c3')).toBe(100)
    expect(x('c2')).toBeCloseTo(-40.5)
    expect(moved.has('F')).toBe(false)
  })
  it('makes room for the children below and centres every family under its parents', () => {
    const pos = bigPos()
    const moved = arrangeSiblingsXY(pos, bigIdx(), 'ltr', GAPS)
    const p = after(pos, moved)
    const x = (id) => p(id).x
    const ids = [...pos.keys()]
    rowsClear(p, ids)
    // birth order on every row of siblings
    expect(x('c2')).toBeLessThan(x('c1'))
    expect(x('c1')).toBeLessThan(x('c3'))
    expect(x('k1')).toBeLessThan(x('k2'))
    expect(x('k2')).toBeLessThan(x('k3'))
    expect(x('j1')).toBeLessThan(x('j2'))
    expect(x('g1')).toBeLessThan(x('g2'))
    // siblings a sibling gap apart, spouses a spouse gap
    expect(x('j2') - x('j1')).toBe(100)
    expect(x('s') - x('c1')).toBe(56)
    // c1's and c3's children don't interleave and keep the cousin gap
    expect(x('j1') - x('k3')).toBeGreaterThanOrEqual(140)
    // each family centred under its parents
    expect((x('k1') + x('k3')) / 2).toBeCloseTo((x('c1') + x('s')) / 2)
    expect((x('j1') + x('j2')) / 2).toBeCloseTo(x('c3'))
    expect((x('g1') + x('g2')) / 2).toBeCloseTo((x('k2') + x('o')) / 2)
    // rows level out and keep their place; parents stay
    expect(p('k3').y).toBe(200)
    expect(moved.has('F')).toBe(false)
    expect(moved.has('M')).toBe(false)
  })
  it('keeps half-siblings by another partner in their own run', () => {
    const pos = bigPos()
    const moved = arrangeSiblingsXY(pos, bigIdx(), 'ltr', GAPS)
    const x = (id) => after(pos, moved)(id).x
    // M (206) is left of M2 (420): F+M's children all come before h
    for (const c of ['c1', 'c2', 'c3']) expect(x(c)).toBeLessThan(x('h'))
  })
  it('rtl puts the eldest on the right and keeps y with keepY', () => {
    const pos = new Map([
      ['c1', { x: 0, y: 5 }],
      ['c2', { x: 100, y: 6 }],
      ['c3', { x: 200, y: 7 }]
    ])
    const ix = familyIndex(
      persons.filter((p) => p.id !== 'h'),
      rels
    )
    const moved = arrangeSiblingsXY(pos, ix, 'rtl', { ...GAPS, reach: 0, keepY: true })
    const p = after(pos, moved)
    expect(p('c1').x - p('c3').x).toBe(100)
    expect(p('c2').x - p('c1').x).toBe(100)
    expect(p('c3').y).toBe(7)
  })
  it('levels a row when y is free', () => {
    const pos = new Map([
      ['F', { x: 0, y: 0 }],
      ['M', { x: 56, y: 0 }],
      ['c1', { x: -200, y: 90 }],
      ['c2', { x: 300, y: 130 }]
    ])
    const moved = arrangeSiblingsXY(pos, idx(), 'ltr', GAPS)
    const p = after(pos, moved)
    expect(p('c1').y).toBe(110)
    expect(p('c2').y).toBe(110)
    expect(p('c1').x - p('c2').x).toBe(100)
    expect((p('c1').x + p('c2').x) / 2).toBe(28)
  })
  it('with a selection, only the selected one’s row and what hangs below it move', () => {
    const pos = bigPos()
    const moved = arrangeSiblingsXY(pos, bigIdx(), 'ltr', { ...GAPS, scope: new Set(['k2']) })
    expect(moved.has('k1')).toBe(true) // k2's own row
    expect(moved.has('g1') || moved.has('g2')).toBe(true) // and her children
    for (const id of ['c1', 's', 'c3', 'j1', 'j2', 'h']) expect(moved.has(id)).toBe(false)
    const x = (id) => after(pos, moved)(id).x
    expect((x('k1') + x('k3')) / 2).toBeCloseTo(720) // under c1 + s, who stay
  })
  it('a big random family: rows clear, sibling runs never interleave, fast', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    const ps = []
    const rs = []
    const pos = new Map()
    let n = 0
    const person = (gen, gender) => {
      const id = `p${n++}`
      ps.push(P(id, gender, 1800 + gen * 25 + Math.floor(rnd() * 20)))
      pos.set(id, { x: rnd() * 4000 - 2000, y: gen * 100 })
      return id
    }
    let rowOfGen = [person(0, 'male')]
    for (let gen = 0; gen < 6; gen++) {
      const next = []
      for (const id of rowOfGen) {
        if (rnd() < 0.25) continue
        const mate = person(gen, rnd() < 0.5 ? 'male' : 'female')
        rs.push(sp(id, mate))
        const kids = 1 + Math.floor(rnd() * 4)
        for (let k = 0; k < kids; k++) {
          const c = person(gen + 1, rnd() < 0.5 ? 'male' : 'female')
          rs.push(pc(id, c), pc(mate, c))
          next.push(c)
        }
      }
      rowOfGen = next
    }
    const ix = familyIndex(ps, rs)
    const t0 = performance.now()
    const moved = arrangeSiblingsXY(pos, ix, 'ltr', GAPS)
    expect(performance.now() - t0).toBeLessThan(2000)
    const p = after(pos, moved)
    rowsClear(p, [...pos.keys()])
    // every family's children span a stretch of their row no other family enters
    const spans = new Map()
    for (const [kid, parents] of ix.parentsOf) {
      const key = [...parents].sort().join('|')
      const s = spans.get(key) ?? { y: p(kid).y, lo: Infinity, hi: -Infinity }
      s.lo = Math.min(s.lo, p(kid).x)
      s.hi = Math.max(s.hi, p(kid).x)
      spans.set(key, s)
    }
    const all = [...spans.values()].sort((a, b) => a.y - b.y || a.lo - b.lo)
    for (let i = 1; i < all.length; i++) {
      if (all[i].y === all[i - 1].y) expect(all[i].lo).toBeGreaterThan(all[i - 1].hi)
    }
    expect(ps.length).toBeGreaterThan(200)
  })
  it('survives a loop in the data', () => {
    const ps = [P('a', 'male', 1900), P('b', 'female', 1920), P('c', 'male', 1940)]
    const rs = [pc('a', 'b'), pc('b', 'a'), pc('b', 'c')]
    const pos = ptMap({ a: 0, b: 50, c: 400 })
    expect(() => arrangeSiblingsXY(pos, familyIndex(ps, rs), 'ltr', GAPS)).not.toThrow()
  })
})

describe('siblings on the timeline', () => {
  it('keeps the run’s lanes and seats the spouse beside its partner', () => {
    const order = ['F', 'M', 'c1', 'x', 'c2', 'w', 'c3', 'M2', 'h']
    const out = arrangeSiblingsOrder(order, idx(), 'ltr')
    expect(out).toHaveLength(order.length)
    expect(new Set(out)).toEqual(new Set(order))
    const at = (id) => out.indexOf(id)
    expect(at('c2')).toBeLessThan(at('c1'))
    expect(at('c1')).toBeLessThan(at('c3'))
    expect(at('c3')).toBeLessThan(at('h'))
    expect(at('w')).toBe(at('c2') + 1)
    expect(out.slice(0, 2)).toEqual(['F', 'M'])
  })
})

describe('couples', () => {
  it('lists each partner pair once, scoped by either partner', () => {
    expect(couplePairs(idx())).toHaveLength(3)
    expect(couplePairs(idx(), new Set(['w']))).toEqual([['c2', 'w']])
  })
  it('picks the left partner by the rule, or by a coin', () => {
    const ix = idx()
    expect(leftPartner(ix, 'F', 'M', 'maleLeft')).toBe('F')
    expect(leftPartner(ix, 'F', 'M', 'maleRight')).toBe('M')
    expect(leftPartner(ix, 'c1', 'c3', 'maleLeft')).toBe(null) // two men: no rule
    expect(leftPartner(ix, 'F', 'M', 'random', () => 0.9)).toBe('M')
  })
  it('swaps a couple already together, and brings a distant one over', () => {
    const pos = new Map([
      ['F', { x: 100, y: 0 }],
      ['M', { x: 44, y: 0 }],
      ['M2', { x: 900, y: 300 }],
      ['c2', { x: 0, y: 200 }],
      ['w', { x: 500, y: 600 }]
    ])
    const moved = arrangeCouplesXY(pos, idx(), 'maleLeft', { ...GAPS, gap: 56 })
    const p = (id) => moved.get(id) ?? pos.get(id)
    expect(p('F').x).toBe(44)
    expect(p('M').x).toBe(100)
    // M2 is married in → joins F on the right, past M
    expect(p('M2')).toEqual({ x: 44 + 112, y: 0 })
    // c2 has parents → her row is re-laid with her straight under F+M
    // (midpoint 72), w (a man) on her left, on her row
    expect(p('c2').x).toBe(72)
    expect(p('w').x).toBe(16)
    expect(p('w').y).toBe(200)
  })
  it('packs the row around a couple brought together', () => {
    const pos = bigPos()
    pos.set('w', { x: 2000, y: 400 }) // far away
    const moved = arrangeCouplesXY(pos, bigIdx(), 'maleLeft', { ...GAPS, gap: 56 })
    const p = after(pos, moved)
    const x = (id) => p(id).x
    expect(x('c2') - x('w')).toBe(56)
    expect(p('w').y).toBe(100)
    rowsClear(p, [...pos.keys()])
    // the siblings keep their current left → right order (c2, c3, c1)
    expect(x('c2')).toBeLessThan(x('c3'))
    expect(x('c3')).toBeLessThan(x('c1'))
    // and the couples' children stay centred under them
    expect((x('g1') + x('g2')) / 2).toBeCloseTo((x('k2') + x('o')) / 2)
  })
  it('keepY moves x only (Birth layout)', () => {
    const pos = new Map([
      ['c2', { x: 0, y: 200 }],
      ['w', { x: 500, y: 180 }]
    ])
    const moved = arrangeCouplesXY(pos, idx(), 'maleRight', { gap: 56, keepY: true })
    expect(moved.get('w')).toEqual({ x: 56, y: 180 })
  })
  it('seats partners in neighbouring lanes on the timeline', () => {
    const order = ['M', 'F', 'c1', 'c2', 'x', 'w', 'M2', 'h']
    const out = arrangeCouplesOrder(order, idx(), 'maleLeft')
    const at = (id) => out.indexOf(id)
    expect(at('F')).toBe(at('M') - 1)
    expect(at('w')).toBe(at('c2') - 1)
    expect(new Set(out)).toEqual(new Set(order))
  })
})

describe('scoped refresh', () => {
  it('moves only the scope, aligned on its unselected family', () => {
    const current = new Map([
      ['F', { x: 1000, y: 0 }],
      ['M', { x: 1056, y: 0 }],
      ['c1', { x: 3000, y: 3000 }],
      ['x', { x: -500, y: 0 }]
    ])
    const fresh = { F: { x: 0, y: 0 }, M: { x: 56, y: 0 }, c1: { x: 28, y: 140 }, x: { x: 0 } }
    const t = scopedRefreshTargets(current, fresh, new Set(['c1']), idx())
    expect(t.c1).toEqual({ x: 1028, y: 140 })
    expect(t.F).toEqual({ x: 1000, y: 0 })
    expect(t.x).toEqual({ x: -500, y: 0 })
  })
  it('re-seats selected lanes after their fresh predecessor', () => {
    const cur = ['a', 'b', 'c', 'd', 'e']
    const fresh = ['e', 'a', 'd', 'b', 'c']
    expect(scopedRefreshOrder(cur, fresh, new Set(['d']))).toEqual(['a', 'd', 'b', 'c', 'e'])
    expect(scopedRefreshOrder(cur, fresh, new Set(['e', 'c']))).toEqual(['e', 'a', 'b', 'c', 'd'])
  })
})
