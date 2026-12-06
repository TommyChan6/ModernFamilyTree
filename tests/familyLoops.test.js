import { describe, it, expect } from 'vitest'
import { buildKinIndex } from '../src/renderer/src/components/kinship/kinshipGraph'
import {
  buildFamilyLoops,
  generationDepths,
  loopOutline,
  pointInRings,
  ringArea,
  sanitizeLoopPrefs,
  spanningTree,
  loopHue,
  MAX_GENERATIONS
} from '../src/renderer/src/components/graph/familyLoops'

// Grandma Gm + Grandpa Gp → Mom (f), Uncle (m)
// Mom + Dad → Dau (f, 1990), Son (m, 1985)
// Uncle + Aunt → Cousin (m)
// Dau + Partner → GrandDau (f), GrandSon (m)
// Son + Wife → SonKid (m)
const P = (id, gender, year) => ({ id, name: id, gender, birth: year ? { year } : null })
const persons = [
  P('Gm', 'female'),
  P('Gp', 'male'),
  P('Mom', 'female'),
  P('Uncle', 'male'),
  P('Dad', 'male'),
  P('Aunt', 'female'),
  P('Dau', 'female', 1990),
  P('Son', 'male', 1985),
  P('Cousin', 'male'),
  P('Partner', 'male'),
  P('Wife', 'female'),
  P('GrandDau', 'female'),
  P('GrandSon', 'male'),
  P('SonKid', 'male')
]
let rid = 0
const pc = (a, b) => ({ id: 'r' + rid++, person_a_id: a, person_b_id: b, type: 'parent_child' })
const sp = (a, b) => ({ id: 'r' + rid++, person_a_id: a, person_b_id: b, type: 'spouse' })
const rels = [
  pc('Gm', 'Mom'),
  pc('Gp', 'Mom'),
  pc('Gm', 'Uncle'),
  pc('Gp', 'Uncle'),
  pc('Mom', 'Dau'),
  pc('Dad', 'Dau'),
  pc('Mom', 'Son'),
  pc('Dad', 'Son'),
  pc('Uncle', 'Cousin'),
  pc('Aunt', 'Cousin'),
  pc('Dau', 'GrandDau'),
  pc('Partner', 'GrandDau'),
  pc('Dau', 'GrandSon'),
  pc('Partner', 'GrandSon'),
  pc('Son', 'SonKid'),
  pc('Wife', 'SonKid'),
  sp('Gm', 'Gp'),
  sp('Mom', 'Dad')
]
const index = buildKinIndex(persons, rels)
const byRoot = (loops) => new Map(loops.map((l) => [l.roots.join('+'), l]))

describe('family loops: membership', () => {
  it('mother + all children, one generation', () => {
    const loops = byRoot(buildFamilyLoops(index, { anchor: 'mother', kids: 'all', generations: 1 }))
    expect([...loops.keys()].sort()).toEqual(['Aunt', 'Dau', 'Gm', 'Mom', 'Wife'])
    // eldest first after the root
    expect(loops.get('Mom').members).toEqual(['Mom', 'Son', 'Dau'])
    expect(loops.get('Gm').members).toEqual(['Gm', 'Mom', 'Uncle'])
  })

  it('mother, two generations, descends through the daughters only', () => {
    const loops = byRoot(buildFamilyLoops(index, { anchor: 'mother', kids: 'all', generations: 2 }))
    // Mom's loop: her children + her daughter's children, not her son's child
    expect(new Set(loops.get('Mom').members)).toEqual(
      new Set(['Mom', 'Son', 'Dau', 'GrandDau', 'GrandSon'])
    )
    expect(loops.get('Mom').depth).toBe(2)
    // Gm's daughter Mom continues; Uncle's son does not
    expect(new Set(loops.get('Gm').members)).toEqual(new Set(['Gm', 'Mom', 'Uncle', 'Son', 'Dau']))
  })

  it('father, two generations, descends through the sons', () => {
    const loops = byRoot(buildFamilyLoops(index, { anchor: 'father', kids: 'all', generations: 2 }))
    expect(new Set(loops.get('Dad').members)).toEqual(new Set(['Dad', 'Son', 'Dau', 'SonKid']))
    expect(new Set(loops.get('Gp').members)).toEqual(new Set(['Gp', 'Mom', 'Uncle', 'Cousin']))
  })

  it('a children filter keeps and follows only those children', () => {
    const d = byRoot(
      buildFamilyLoops(index, { anchor: 'mother', kids: 'daughters', generations: 3 })
    )
    expect(d.get('Gm').members).toEqual(['Gm', 'Mom', 'Dau', 'GrandDau'])
    const s = byRoot(buildFamilyLoops(index, { anchor: 'father', kids: 'sons', generations: 2 }))
    expect(s.get('Dad').members).toEqual(['Dad', 'Son', 'SonKid'])
    // a father with only daughters has no sons loop
    expect(s.has('Partner')).toBe(true) // GrandSon
    const fd = byRoot(buildFamilyLoops(index, { anchor: 'father', kids: 'sons', generations: 1 }))
    expect(fd.get('Uncle').members).toEqual(['Uncle', 'Cousin'])
  })

  it('couples loop both parents with their joint children', () => {
    const loops = byRoot(
      buildFamilyLoops(index, { anchor: 'parents', kids: 'all', generations: 1 })
    )
    expect(loops.get('Dad+Mom').members.slice(0, 2).sort()).toEqual(['Dad', 'Mom'])
    expect(new Set(loops.get('Dad+Mom').members)).toEqual(new Set(['Mom', 'Dad', 'Son', 'Dau']))
    const deep = byRoot(buildFamilyLoops(index, { anchor: 'parents', kids: 'all', generations: 2 }))
    expect(new Set(deep.get('Dad+Mom').members)).toEqual(
      new Set(['Mom', 'Dad', 'Son', 'Dau', 'GrandDau', 'GrandSon', 'SonKid'])
    )
  })

  it('selection scope keeps only loops touching the selection', () => {
    const loops = buildFamilyLoops(index, {
      anchor: 'mother',
      kids: 'all',
      generations: 1,
      selection: new Set(['Dau'])
    })
    expect(loops.map((l) => l.roots[0]).sort()).toEqual(['Dau', 'Mom'])
  })

  it('orders oldest generations first and ids stay stable', () => {
    const loops = buildFamilyLoops(index, { anchor: 'mother', kids: 'all', generations: 1 })
    expect(loops[0].roots).toEqual(['Gm'])
    for (let i = 1; i < loops.length; i++)
      expect(loops[i].gen).toBeGreaterThanOrEqual(loops[i - 1].gen)
    const again = buildFamilyLoops(index, { anchor: 'mother', kids: 'all', generations: 1 })
    expect(again.map((l) => l.id)).toEqual(loops.map((l) => l.id))
    expect(loopHue(loops[0].id)).toBe(loopHue(again[0].id))
  })

  it('generation depths survive a parent cycle', () => {
    const bad = buildKinIndex([P('A', 'female'), P('B', 'male')], [pc('A', 'B'), pc('B', 'A')])
    const g = generationDepths(bad)
    expect(g.size).toBe(2)
    expect(() =>
      buildFamilyLoops(bad, { anchor: 'mother', kids: 'all', generations: 4 })
    ).not.toThrow()
    expect(generationDepths(index).get('GrandDau')).toBe(3)
  })
})

describe('family loops: outline', () => {
  it('one ring that wraps every member, even far apart ones', () => {
    const pts = [
      { x: 0, y: 0, r: 10 },
      { x: 300, y: 0, r: 10 },
      { x: 150, y: 200, r: 10 }
    ]
    const rings = loopOutline(pts, { pad: 12 })
    const outer = rings.filter((r) => Math.abs(ringArea(r)) > 500)
    expect(outer.length).toBe(1)
    for (const p of pts) expect(pointInRings(rings, p.x, p.y)).toBe(true)
    // the bridge joins the far members (a point on the way is inside)…
    expect(pointInRings(rings, 75, 100)).toBe(true) // A → C (the tree skips A → B)
    expect(pointInRings(rings, 225, 100)).toBe(true) // C → B
    // …but the loop is formless, not a convex hull: the triangle's middle is open
    expect(pointInRings(rings, 150, 60)).toBe(false)
    expect(pointInRings(rings, 800, 800)).toBe(false)
  })

  it('a lone member gets a circle with the padding', () => {
    const [ring] = loopOutline([{ x: 5, y: 5, r: 10 }], { pad: 6 })
    expect(Math.hypot(ring[0] - 5, ring[1] - 5)).toBeCloseTo(16, 5)
  })

  it('spanning tree connects n points with n − 1 edges', () => {
    const pts = Array.from({ length: 12 }, (_, i) => ({ x: (i * 37) % 100, y: (i * 61) % 90 }))
    const e = spanningTree(pts)
    expect(e.length).toBe(11)
    const seen = new Set([0])
    let grew = true
    while (grew) {
      grew = false
      for (const [a, b] of e)
        if (seen.has(a) !== seen.has(b)) {
          seen.add(a)
          seen.add(b)
          grew = true
        }
    }
    expect(seen.size).toBe(12)
  })
})

describe('family loops: prefs', () => {
  it('sanitizes stored prefs', () => {
    expect(sanitizeLoopPrefs(null).on).toBe(false)
    const p = sanitizeLoopPrefs({
      on: true,
      anchor: 'x',
      generations: 99,
      style: 'comet',
      scope: 'selection'
    })
    expect(p).toMatchObject({
      on: true,
      anchor: 'mother',
      generations: MAX_GENERATIONS,
      style: 'comet',
      scope: 'selection'
    })
  })
})
