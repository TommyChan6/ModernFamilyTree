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
  MAX_GENERATIONS,
  LOOP_TUNING
} from '../src/renderer/src/components/graph/familyLoops'
import { scallop } from '../src/renderer/src/components/graph/webgl/familyLoopsDraw.js'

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

describe('family loops: shapes, room and waist', () => {
  const pair = [
    { x: 0, y: 0, r: 10 },
    { x: 200, y: 0, r: 10 }
  ]
  // half-height of the loop at the midpoint between the two people
  const neckAt = (rings) => {
    let h = 0
    while (h < 60 && pointInRings(rings, 100, h + 0.5)) h += 0.5
    return h
  }

  it('the waist slider thins and thickens the loop between two people', () => {
    const thin = neckAt(loopOutline(pair, { pad: 10, waist: 0.1, smooth: 8 }))
    const mid = neckAt(loopOutline(pair, { pad: 10, waist: 0.45, smooth: 8 }))
    const thick = neckAt(loopOutline(pair, { pad: 10, waist: 1, smooth: 8 }))
    expect(thin).toBeGreaterThan(0) // still one loop, never cut in two
    expect(thin).toBeLessThan(mid)
    expect(mid).toBeLessThan(thick)
    expect(thick).toBeGreaterThan(18) // about as wide as around a person (r 10 + pad 10)
    for (const w of [0, 0.1, 1]) {
      const rings = loopOutline(pair, { pad: 10, waist: w, smooth: 8 })
      expect(rings.filter((r) => Math.abs(ringArea(r)) > 100).length).toBe(1)
    }
  })

  it('more room = a wider loop around each person', () => {
    const near = loopOutline(pair, { pad: 6, waist: 0.45 })
    const far = loopOutline(pair, { pad: 20, waist: 0.45 })
    expect(pointInRings(near, -20, 0)).toBe(false)
    expect(pointInRings(far, -20, 0)).toBe(true)
  })

  it('without a waist the outline is unchanged (tag clusters rely on it)', () => {
    const a = loopOutline(pair, { pad: 12, bridge: 0.5 })
    const b = loopOutline(pair, { pad: 12, bridge: 0.5, shape: 'round' })
    expect(b).toEqual(a)
  })

  it('square shape wraps people in boxes joined by elbow connectors', () => {
    const one = [{ x: 0, y: 0, r: 10 }]
    // a rounded box (R 18) fills far more than the circle: ~1271 vs ~1018
    const box = Math.abs(ringArea(loopOutline(one, { pad: 8, shape: 'square', smooth: 2 })[0]))
    const disc = Math.abs(ringArea(loopOutline(one, { pad: 8 })[0]))
    expect(box).toBeGreaterThan(disc * 1.15)
    expect(box).toBeLessThan(36 * 36)
    // parent above, child below and to the side: the connector turns a corner
    const fam = [
      { x: 0, y: 0, r: 10 },
      { x: 160, y: 160, r: 10 }
    ]
    const sq = loopOutline(fam, { pad: 8, waist: 0.3, shape: 'square', smooth: 2 })
    expect(pointInRings(sq, 0, 80)).toBe(true) // down from the parent
    expect(pointInRings(sq, 80, 80)).toBe(true) // across at the midline
    expect(pointInRings(sq, 160, 120)).toBe(true) // down to the child
    expect(pointInRings(sq, 80, 40)).toBe(false) // no diagonal shortcut
    const rd = loopOutline(fam, { pad: 8, waist: 0.3 })
    expect(pointInRings(rd, 80, 80)).toBe(true) // round goes straight across
    expect(pointInRings(rd, 0, 80)).toBe(false)
  })

  it('cloud scallops bulge outward and keep the loop closed', () => {
    const [ring] = loopOutline([{ x: 0, y: 0, r: 10 }], { pad: 10 })
    const cloud = scallop(ring, 8)
    expect(cloud.length).toBeGreaterThan(ring.length)
    let maxR = 0,
      minR = Infinity
    for (let i = 0; i < cloud.length; i += 2) {
      const d = Math.hypot(cloud[i], cloud[i + 1])
      maxR = Math.max(maxR, d)
      minR = Math.min(minR, d)
    }
    expect(minR).toBeGreaterThan(19) // cusps stay on the original rim (r 20)
    expect(maxR).toBeGreaterThan(21.5) // bumps stick out
    expect(Math.sign(ringArea(cloud))).toBe(Math.sign(ringArea(ring)))
  })

  it('sanitizes shape and tuning prefs into range', () => {
    const d = sanitizeLoopPrefs(null)
    expect(d).toMatchObject({ shape: 'round', line: 1, room: 1, waist: LOOP_TUNING.waist.def })
    const p = sanitizeLoopPrefs({ shape: 'cloud', style: 'haze', line: 99, room: -3, waist: 'x' })
    expect(p.shape).toBe('cloud')
    expect(p.style).toBe('haze')
    expect(p.line).toBe(LOOP_TUNING.line.max)
    expect(p.room).toBe(LOOP_TUNING.room.min)
    expect(p.waist).toBe(LOOP_TUNING.waist.def)
    expect(sanitizeLoopPrefs({ shape: 'hexagon' }).shape).toBe('round')
  })
})
