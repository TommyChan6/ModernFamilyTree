import { describe, it, expect } from 'vitest'
import { buildKinIndex } from '../src/renderer/src/components/kinship/kinshipGraph'
import {
  computeFanLayout,
  orderedParents,
  ancestryDepth,
  defaultFanCentre,
  fanWantsDescendants,
  generationLabel,
  fanSlotAt,
  fanPath,
  lerpAngle,
  baselineKin,
  arcLabelSpot,
  FAN_AXIS
} from '../src/renderer/src/components/graph/fanLayout'

const P = (id, gender, year, gender_t) => ({
  id,
  gender,
  gender_t,
  birth: year ? { year } : null
})
let n = 0
const R = (a, b, type = 'parent_child') => ({ id: 'r' + ++n, person_a_id: a, person_b_id: b, type })

// Three generations up from Me, a son below, an in-law and a loner.
const persons = [
  P('FF', 'male', 1900),
  P('FM', 'female', 1902),
  P('MF', 'male', 1905),
  P('MM', 'female', 1906),
  P('Dad', 'male', 1930),
  P('Mom', 'female', 1932),
  P('Me', 'male', 1960),
  P('Wife', 'female', 1961),
  P('Son', 'male', 1990),
  P('Daughter', 'female', 1988),
  P('Loner', 'female', 1950)
]
const rels = [
  R('FF', 'Dad'),
  R('FM', 'Dad'),
  R('MF', 'Mom'),
  R('MM', 'Mom'),
  R('Dad', 'Mom', 'spouse'),
  R('Dad', 'Me'),
  R('Mom', 'Me'),
  R('Me', 'Wife', 'spouse'),
  R('Me', 'Son'),
  R('Wife', 'Son'),
  R('Me', 'Daughter')
]
const ids = persons.map((p) => p.id)
const index = buildKinIndex(persons, rels)

const dist = (res, id) => Math.hypot(res.targets[id].x, res.targets[id].y)

describe('fan layout — ancestors', () => {
  const res = computeFanLayout(ids, 'Me', index, { span: 180, descendants: false })

  it('puts the hub at the centre and every ancestor on their generation ring', () => {
    expect(res.targets.Me).toEqual({ x: 0, y: 0 })
    expect(res.genOf).toMatchObject({ Me: 0, Dad: 1, Mom: 1, FF: 2, FM: 2, MF: 2, MM: 2 })
    expect(dist(res, 'Dad')).toBeCloseTo(dist(res, 'Mom'))
    expect(dist(res, 'FF')).toBeGreaterThan(dist(res, 'Dad'))
  })

  it("keeps the father's line left and the mother's right, all above the hub", () => {
    for (const id of ['Dad', 'Mom', 'FF', 'FM', 'MF', 'MM'])
      expect(res.targets[id].y).toBeLessThan(0)
    expect(res.targets.Dad.x).toBeLessThan(0)
    expect(res.targets.Mom.x).toBeGreaterThan(0)
    expect(res.targets.FF.x).toBeLessThan(0)
    expect(res.targets.MM.x).toBeGreaterThan(0)
    // Left → right within each half: FF, FM | MF, MM.
    const order = ['FF', 'FM', 'MF', 'MM'].map((id) => res.angleOf[id])
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('names the halves and nests the wedges', () => {
    const dad = res.slots.find((s) => s.id === 'Dad')
    const ff = res.slots.find((s) => s.id === 'FF')
    expect(dad.side).toBe('p')
    expect(res.slots.find((s) => s.id === 'MM').side).toBe('m')
    expect(ff.a0).toBeGreaterThanOrEqual(dad.a0 - 1e-9)
    expect(ff.a1).toBeLessThanOrEqual(dad.a1 + 1e-9)
  })

  it('parks everyone else on the gallery orbits, never on one point', () => {
    for (const id of ['Son', 'Daughter', 'Loner']) expect(res.others).toContain(id)
    expect(res.others).not.toContain('Wife') // the spouse stands beside the hub
    const pts = res.others.map((id) => res.targets[id])
    const keys = new Set(pts.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`))
    expect(keys.size).toBe(pts.length)
    // Closest kin first: a son (1 hop) before the loner (unconnected).
    expect(res.others.indexOf('Son')).toBeLessThan(res.others.indexOf('Loner'))
    for (const id of res.others) expect(dist(res, id)).toBeGreaterThanOrEqual(res.gallery.r0 - 1e-6)
  })

  it('hugs the fan: the first orbit sits just past the outer band, packed from the top', () => {
    const outer = Math.max(...res.rings.map((r) => r.r1))
    expect(res.gallery.r0).toBeGreaterThan(outer)
    expect(res.gallery.r0).toBeLessThan(outer + 90)
    // a partial orbit: people sit round the top, not spread round the circle
    for (const id of res.others) expect(res.targets[id].y).toBeLessThan(0)
    expect(res.gallery.spans[0]).toBeLessThan(Math.PI)
  })

  it('adds empty slots where parents are unknown', () => {
    const empties = res.slots.filter((s) => !s.id && !s.ghostOf)
    // the four grandparents' parents: 8 unknown slots on ring 3
    expect(empties.filter((s) => s.gen === 3)).toHaveLength(8)
    expect(res.rings.filter((r) => !r.desc).map((r) => r.gen)).toEqual([1, 2, 3])
  })

  it('keeps neighbours apart on every ring', () => {
    const spacing = 90
    const ringIds = (g) =>
      Object.keys(res.genOf)
        .filter((id) => res.genOf[id] === g)
        .map((id) => res.targets[id])
    for (const g of [1, 2]) {
      const pts = ringIds(g)
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++)
          expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(
            spacing * 0.6
          )
    }
  })
})

describe('fan layout — spans, descendants, compact', () => {
  it('auto-adds the descendant bow-tie when the hub has children, below the hub', () => {
    expect(fanWantsDescendants(index, 'Me', null)).toBe(true)
    expect(fanWantsDescendants(index, 'Loner', null)).toBe(false)
    const res = computeFanLayout(ids, 'Me', index, { span: 180 })
    expect(res.descendants).toBe(true)
    expect(res.genOf.Son).toBe(-1)
    expect(res.targets.Son.y).toBeGreaterThan(0)
    expect(res.targets.Daughter.y).toBeGreaterThan(0)
    // Elder (Daughter, 1988) on the left.
    expect(res.targets.Daughter.x).toBeLessThan(res.targets.Son.x)
  })

  it('a 270° fan opens around and leaves the bottom quarter to descendants', () => {
    const res = computeFanLayout(ids, 'Me', index, { span: 270 })
    expect(res.span).toBeCloseTo((3 * Math.PI) / 2)
    expect(res.descSpan).toBeCloseTo(Math.PI / 2)
    // The outermost wedges reach below the hub's horizon.
    const g1 = res.slots.filter((s) => s.gen === 1 && !s.desc)
    expect(Math.min(...g1.map((s) => s.a0))).toBeCloseTo(FAN_AXIS - (3 * Math.PI) / 4)
  })

  it('a full circle has no room for descendants', () => {
    const res = computeFanLayout(ids, 'Me', index, { span: 360, descendants: true })
    expect(res.descendants).toBe(false)
    expect(res.others).toContain('Son')
    expect(res.targets.Dad.x).toBeLessThan(0)
    expect(res.targets.Mom.x).toBeGreaterThan(0)
  })

  it('compact narrows empty branches, classic keeps equal slots', () => {
    // Mom's side known two generations deep, Dad's side not at all.
    const ps = [
      P('A', 'male', 1960),
      P('Dad2', 'male'),
      P('Mom2', 'female'),
      P('X', 'male'),
      P('Y', 'female')
    ]
    const rs = [R('Dad2', 'A'), R('Mom2', 'A'), R('X', 'Mom2'), R('Y', 'Mom2')]
    const idx = buildKinIndex(ps, rs)
    const pid = ps.map((p) => p.id)
    const wedge = (res, id) => {
      const s = res.slots.find((x) => x.id === id)
      return s.a1 - s.a0
    }
    const classic = computeFanLayout(pid, 'A', idx, { compact: false })
    const compact = computeFanLayout(pid, 'A', idx, { compact: true })
    expect(wedge(classic, 'Dad2')).toBeCloseTo(wedge(classic, 'Mom2'))
    expect(wedge(compact, 'Mom2')).toBeGreaterThan(wedge(compact, 'Dad2'))
  })
})

describe('fan layout — collapse, adoption, gender order', () => {
  it('places a pedigree-collapse ancestor once and leaves a ghost slot', () => {
    // Cousins marry: Kid's parents share the grandparents G1 + G2.
    const ps = [
      P('G1', 'male'),
      P('G2', 'female'),
      P('S1', 'male'),
      P('S2', 'female'),
      P('C1', 'male'),
      P('C2', 'female'),
      P('Kid', 'male')
    ]
    const rs = [
      R('G1', 'S1'),
      R('G2', 'S1'),
      R('G1', 'S2'),
      R('G2', 'S2'),
      R('S1', 'C1'),
      R('S2', 'C2'),
      R('C1', 'Kid'),
      R('C2', 'Kid')
    ]
    const idx = buildKinIndex(ps, rs)
    const res = computeFanLayout(
      ps.map((p) => p.id),
      'Kid',
      idx,
      { descendants: false }
    )
    expect(res.genOf.G1).toBe(3)
    const ghosts = res.slots.filter((s) => s.ghostOf)
    expect(ghosts.map((s) => s.ghostOf).sort()).toEqual(['G1', 'G2'])
    // The ghost sits on the maternal side; the original on the paternal one.
    expect(res.slots.find((s) => s.id === 'G1').side).toBe('p')
    expect(ghosts.every((s) => s.side === 'm')).toBe(true)
  })

  it('shows adoptive parents, marked, beside the birth parents', () => {
    const ps = [P('K', 'female'), P('BF', 'male'), P('BM', 'female'), P('AF', 'male')]
    const rs = [R('BF', 'K'), R('BM', 'K'), R('AF', 'K', 'adopted')]
    const idx = buildKinIndex(ps, rs)
    const order = orderedParents(idx, 'K').map((p) => p.id)
    expect(order).toEqual(['BF', 'AF', 'BM'])
    const res = computeFanLayout(
      ps.map((p) => p.id),
      'K',
      idx
    )
    expect(res.slots.find((s) => s.id === 'AF').adoptive).toBe(true)
    expect(res.genOf.AF).toBe(1)
  })

  it('orders parents by the gender slot, unknown in the middle', () => {
    const ps = [P('K', 'x'), P('A', '', null, 0.9), P('B', '', null, 0.1), P('C', '', null, null)]
    const rs = [R('A', 'K'), R('B', 'K'), R('C', 'K')]
    const idx = buildKinIndex(ps, rs)
    expect(orderedParents(idx, 'K').map((p) => p.id)).toEqual(['B', 'C', 'A'])
    // a gender_t lookup wins over the index's coarse sex
    const t = { A: 0, B: 1, C: 0.5 }
    expect(orderedParents(idx, 'K', (id) => t[id]).map((p) => p.id)).toEqual(['A', 'C', 'B'])
  })

  it('a lone mother takes the right half; the father slot stays empty', () => {
    const ps = [P('K', 'male'), P('M', 'female')]
    const idx = buildKinIndex(ps, [R('M', 'K')])
    const res = computeFanLayout(['K', 'M'], 'K', idx)
    expect(res.targets.M.x).toBeGreaterThan(0)
    const g1 = res.slots.filter((s) => s.gen === 1)
    expect(g1).toHaveLength(2)
    expect(g1.find((s) => !s.id).side).toBe('p')
  })
})

describe('fan helpers', () => {
  it('measures ancestry and picks the deepest hub', () => {
    expect(ancestryDepth(index, 'Me')).toBe(2)
    expect(ancestryDepth(index, 'Son')).toBe(3)
    expect(defaultFanCentre(index, ids)).toBe('Son')
  })

  it('labels generations', () => {
    expect(generationLabel(1, false).key).toBe('parents')
    expect(generationLabel(2, true).key).toBe('grandchildren')
    expect(generationLabel(3, false)).toEqual({ key: 'greatGrandparents', n: 3 })
    expect(generationLabel(5, true).key).toBe('gen5Down')
    expect(generationLabel(7, false)).toEqual({ key: 'nthUp', n: 7 })
  })

  it('finds the empty slot under the pointer', () => {
    const res = computeFanLayout(ids, 'Me', index, { descendants: false })
    const empty = res.slots.find((s) => !s.id && s.gen === 3)
    const ring = res.rings.find((r) => r.gen === 3)
    const mid = (empty.a0 + empty.a1) / 2
    const hit = fanSlotAt(res, 0, 0, Math.cos(mid) * ring.r, Math.sin(mid) * ring.r, 20)
    expect(hit).toBe(empty)
    expect(fanSlotAt(res, 0, 0, 0, 5, 20)).toBe(null)
  })

  it('opens along the rib: fold first, then sweep to the wedge', () => {
    const c = { x: 0, y: 0 }
    const e = { x: -100, y: 0 } // left
    const s = { x: 50, y: 50 }
    const sweep = { fold: -Math.PI / 2, to: -Math.PI }
    const mid = fanPath(s, e, c, 0.36, sweep)
    expect(mid.x).toBeCloseTo(0)
    expect(mid.y).toBeCloseTo(-100) // on its ring, straight up
    const end = fanPath(s, e, c, 1, sweep)
    expect(end.x).toBeCloseTo(-100)
    expect(end.y).toBeCloseTo(0)
    // without a sweep it glides round the hub at a lerped radius
    const p = fanPath({ x: 100, y: 0 }, { x: 0, y: 100 }, c, 0.5, null)
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(100)
    expect(lerpAngle(3, -3, 1)).toBeCloseTo(2 * Math.PI - 3)
  })

  it('stays fast on a big tree', () => {
    const ps = []
    const rs = []
    // a binary pedigree 10 deep (2047 people) + 2000 bystanders
    for (let i = 1; i < 2048; i++) ps.push(P('a' + i, i % 2 ? 'female' : 'male'))
    for (let i = 2; i < 2048; i++) rs.push(R('a' + i, 'a' + Math.floor(i / 2)))
    for (let i = 0; i < 2000; i++) ps.push(P('o' + i, 'male'))
    const idx = buildKinIndex(ps, rs)
    const t0 = performance.now()
    const res = computeFanLayout(
      ps.map((p) => p.id),
      'a1',
      idx
    )
    const ms = performance.now() - t0
    expect(Object.keys(res.targets)).toHaveLength(ps.length)
    expect(res.genOf.a1024).toBe(10)
    expect(ms).toBeLessThan(400)
  })
})

describe("fan layout — the hub's generation beside it", () => {
  const people = [
    ...persons,
    P('Brother', 'male', 1955),
    P('Sister', 'female', 1965),
    P('Stepmom', 'female', 1940),
    P('HalfBro', 'male', 1970)
  ]
  const links = [
    ...rels,
    R('Dad', 'Brother'),
    R('Mom', 'Brother'),
    R('Dad', 'Sister'),
    R('Mom', 'Sister'),
    R('Dad', 'HalfBro'),
    R('Stepmom', 'HalfBro')
  ]
  const all = people.map((p) => p.id)
  const idx = buildKinIndex(people, links)

  it('finds spouses first, then full and half siblings by birth', () => {
    expect(baselineKin(idx, 'Me').map((k) => [k.id, k.kind])).toEqual([
      ['Wife', 'spouse'],
      ['Brother', 'sibling'],
      ['Sister', 'sibling'],
      ['HalfBro', 'half']
    ])
  })

  it('180°: lines them up on the baseline — elder left, spouse then younger right', () => {
    const res = computeFanLayout(all, 'Me', idx, { span: 180, descendants: false })
    for (const id of ['Wife', 'Brother', 'Sister', 'HalfBro']) {
      expect(res.targets[id].y).toBe(0)
      expect(res.genOf[id]).toBe(0)
      expect(res.others).not.toContain(id)
    }
    expect(res.kinOf).toMatchObject({ Wife: 'spouse', Brother: 'sibling', HalfBro: 'half' })
    expect(res.targets.Brother.x).toBeLessThan(0)
    expect(res.targets.Wife.x).toBeGreaterThan(0)
    expect(res.targets.Sister.x).toBeGreaterThan(res.targets.Wife.x)
    expect(res.targets.HalfBro.x).toBeGreaterThan(res.targets.Sister.x)
    expect(res.kinRow.kind).toBe('row')
    // the frame includes them
    expect(res.bounds.maxX).toBeGreaterThan(res.targets.HalfBro.x)
  })

  it('180° with descendants: the children keep clear of the row', () => {
    const res = computeFanLayout(all, 'Me', idx, { span: 180, descendants: true })
    expect(res.descSpan).toBeLessThan(Math.PI)
    for (const id of ['Son', 'Daughter']) expect(res.targets[id].y).toBeGreaterThan(40)
  })

  it("270° / 360°: a small ring inside the hub's hole, the fan pushed out to fit", () => {
    for (const span of [270, 360]) {
      const res = computeFanLayout(all, 'Me', idx, { span, descendants: false })
      expect(res.kinRow.kind).toBe('ring')
      const ring1 = res.rings.find((r) => r.gen === 1 && !r.desc)
      for (const id of ['Wife', 'Brother', 'Sister', 'HalfBro']) {
        expect(dist(res, id)).toBeCloseTo(res.kinRow.r)
        expect(dist(res, id)).toBeLessThan(ring1.r0)
      }
    }
  })

  it('packs a big gallery tighter (crowdSpacing)', () => {
    const extra = Array.from({ length: 60 }, (_, i) => P('x' + i, 'male', 1900 + i))
    const big = buildKinIndex([...people, ...extra], links)
    const allIds = [...all, ...extra.map((p) => p.id)]
    const loose = computeFanLayout(allIds, 'Me', big, { span: 180, descendants: false })
    const tight = computeFanLayout(allIds, 'Me', big, {
      span: 180,
      descendants: false,
      crowd: 40,
      crowdSpacing: 30
    })
    expect(tight.gallery.r1).toBeLessThan(loose.gallery.r1)
  })
})

describe('arcLabelSpot — ring captions keep off people', () => {
  const box = (x, y, w, h) => ({
    minX: x - w / 2,
    minY: y - h / 2,
    maxX: x + w / 2,
    maxY: y + h / 2
  })
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r]

  it('takes the largest free stretch and never touches a box', () => {
    // upper half (−π..0), people at −150° and −60°: the biggest gap is between them
    const r = 200
    const boxes = [
      box(...at((-150 * Math.PI) / 180, r), 40, 40),
      box(...at((-60 * Math.PI) / 180, r), 40, 40)
    ]
    const spot = arcLabelSpot(boxes, 0, 0, r, -Math.PI, 0, 120, 16)
    expect(spot).not.toBeNull()
    expect(spot.a).toBeGreaterThan((-150 * Math.PI) / 180)
    expect(spot.a).toBeLessThan((-60 * Math.PI) / 180)
    // the caption's whole run is clear of both boxes (with half its height)
    const half = 120 / 2 / r
    for (let a = spot.a - half; a <= spot.a + half; a += 0.005) {
      const [x, y] = at(a, r)
      for (const b of boxes) {
        const inside = x >= b.minX - 8 && x <= b.maxX + 8 && y >= b.minY - 8 && y <= b.maxY + 8
        expect(inside).toBe(false)
      }
    }
  })

  it('a name box hanging over the circle blocks it too', () => {
    const r = 100
    // a person just inside the circle at the top, their name below touching the arc
    const boxes = [box(0, -110, 30, 30), box(0, -100, 90, 14)]
    const spot = arcLabelSpot(boxes, 0, 0, r, -Math.PI, 0, 40, 12)
    expect(spot).not.toBeNull()
    const [x] = at(spot.a, r)
    expect(Math.abs(x)).toBeGreaterThan(45)
  })

  it('returns null when no stretch is long enough (the caller tries another radius)', () => {
    const r = 100
    const boxes = []
    for (let i = 0; i < 12; i++) boxes.push(box(...at(-Math.PI + (i / 11) * Math.PI, r), 30, 30))
    expect(arcLabelSpot(boxes, 0, 0, r, -Math.PI, 0, 80, 12)).toBeNull()
    expect(arcLabelSpot(boxes, 0, 0, r + 60, -Math.PI, 0, 80, 12)).not.toBeNull()
  })

  it('the real fans: every caption spot clears every person', () => {
    for (const span of [180, 270, 360]) {
      for (const descendants of [false, true]) {
        const res = computeFanLayout(ids, 'Me', index, { span, descendants })
        const R = 22
        const boxes = Object.keys(res.genOf).flatMap((id) => {
          const p = res.targets[id]
          return [box(p.x, p.y, R * 2, R * 2), box(p.x, p.y + R + 12, 120, 16)]
        })
        for (const ring of res.rings) {
          const axis = ring.desc ? res.descAxis : res.axis
          const sp = ring.desc ? res.descSpan : res.span
          const spot = arcLabelSpot(boxes, 0, 0, ring.r1, axis - sp / 2, axis + sp / 2, 110, 16)
          if (!spot) continue // the drawer moves it to another radius
          const [x, y] = at(spot.a, ring.r1)
          for (const b of boxes)
            expect(x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY).toBe(false)
        }
      }
    }
  })
})
