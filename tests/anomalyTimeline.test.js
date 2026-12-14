import { describe, it, expect } from 'vitest'
import {
  planAnomalies,
  primYears,
  overlapYears,
  ghostLinger,
  IMMORTAL_TAIL,
  wormholeBulge,
  sampleCubic,
  offsetPoly,
  crackleSeed,
  braidMix
} from '../src/renderer/src/components/timeline/anomalyTimeline'

const Y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })
const life = (id, birthYear, endYear, dead = true) => [id, { id, birthYear, endYear, dead }]
const lives = new Map([
  life('a', 1800, 1860),
  life('b', 1840, 1900),
  life('c', 1910, 1980),
  life('d', 1950, 2026, false)
])
const anomaly = (kind, person_ids, extra = {}) => ({
  id: kind + ':' + person_ids.join(','),
  project_id: 'p',
  kind,
  name: '',
  person_ids,
  color: '',
  jumps: [],
  when: null,
  until: null,
  note: '',
  created_at: '',
  updated_at: '',
  ...extra
})

describe('anomalies on the timeline — plan', () => {
  it('a time traveller gets one wormhole per jump, keeping backward jumps', () => {
    const [plan] = planAnomalies(
      [
        anomaly('time_traveler', ['a'], {
          jumps: [
            { from: Y(1830), to: Y(1950) },
            { from: Y(1955), to: Y(1700) },
            { from: null, to: null }
          ]
        })
      ],
      lives
    )
    expect(plan.prims).toHaveLength(2)
    expect(plan.prims[0]).toMatchObject({
      t: 'wormhole',
      pid: 'a',
      from: 1830,
      to: 1950,
      back: false,
      i: 0
    })
    expect(plan.prims[1]).toMatchObject({ from: 1955, to: 1700, back: true, i: 1 })
    expect(primYears(plan.prims[1])).toEqual([1700, 1955])
    expect(plan.color).toMatch(/^#/)
  })

  it('a rebirth chain links each life to the next and numbers them in order', () => {
    const [plan] = planAnomalies([anomaly('reborn', ['a', 'zz', 'c', 'd'])], lives)
    const numerals = plan.prims.filter((p) => p.t === 'numeral')
    // the missing life keeps its number (III for c)
    expect(numerals.map((n) => [n.pid, n.n])).toEqual([
      ['a', 1],
      ['c', 3],
      ['d', 4]
    ])
    const passages = plan.prims.filter((p) => p.t === 'passage')
    expect(passages).toEqual([{ t: 'passage', a: 'c', b: 'd', fromYear: 1980, toYear: 1950, n: 4 }])
  })

  it('possession tethers the soul to the vessel and haunts it until it leaves', () => {
    const [p1] = planAnomalies(
      [anomaly('possession', ['a', 'b'], { when: Y(1870), until: Y(1890) })],
      lives
    )
    expect(p1.prims[0]).toMatchObject({
      t: 'tether',
      soul: 'a',
      vessel: 'b',
      soulYear: 1860, // the soul died before — it leaves its life at its end
      year: 1870,
      until: 1890,
      ghostTo: 1890
    })
    // unknown dates: from the later birth to the vessel's end
    const [p2] = planAnomalies([anomaly('possession', ['a', 'b'])], lives)
    expect(p2.prims[0]).toMatchObject({ soulYear: 1840, year: 1840, until: null, ghostTo: 1900 })
  })

  it('twin souls braid over their shared years, or link across a gap', () => {
    const [plan] = planAnomalies([anomaly('twin_soul', ['a', 'b', 'c'])], lives)
    expect(plan.prims[0]).toEqual({ t: 'braid', a: 'a', b: 'b', y0: 1840, y1: 1860 })
    expect(plan.prims[1]).toEqual({ t: 'link', a: 'b', b: 'c', fromYear: 1900, toYear: 1910 })
    expect(overlapYears(lives.get('c'), lives.get('d'))).toEqual([1950, 1980])
    expect(overlapYears(lives.get('a'), lives.get('c'))).toBeNull()
  })

  it('alternate selves get a mirror seam over their overlap', () => {
    const [plan] = planAnomalies([anomaly('parallel', ['d', 'c'])], lives)
    expect(plan.prims).toEqual([{ t: 'seam', a: 'd', b: 'c', y0: 1950, y1: 1980 }])
  })

  it('a dead revenant haunts past death; a living one only flares', () => {
    const [dead] = planAnomalies([anomaly('revenant', ['c'], { when: Y(1960) })], lives)
    expect(dead.prims[0]).toEqual({
      t: 'ghost',
      pid: 'c',
      flare: 1960,
      from: 1980,
      to: 1980 + ghostLinger(lives.get('c'))
    })
    const [until] = planAnomalies(
      [anomaly('revenant', ['c'], { when: Y(1960), until: Y(2001) })],
      lives
    )
    expect(until.prims[0].to).toBe(2001)
    const [alive] = planAnomalies([anomaly('revenant', ['d'], { when: Y(1990) })], lives)
    expect(alive.prims[0]).toMatchObject({ flare: 1990, from: 2026, to: 2026 })
    expect(ghostLinger({ birthYear: 0, endYear: 4 })).toBe(10)
    expect(ghostLinger({ birthYear: 0, endYear: 1000 })).toBe(40)
  })

  it('the undying wear a gilded life with a tail past its end', () => {
    const [plan] = planAnomalies([anomaly('immortal', ['b'])], lives)
    expect(plan.prims[0]).toEqual({
      t: 'gilded',
      pid: 'b',
      from: 1840,
      to: 1900,
      tail: 1900 + IMMORTAL_TAIL
    })
  })

  it('anomalies with nobody on the timeline are left out', () => {
    expect(planAnomalies([anomaly('immortal', ['nobody'])], lives)).toEqual([])
    expect(planAnomalies([anomaly('time_traveler', ['a'])], lives)).toEqual([]) // no jumps
    expect(planAnomalies([anomaly('possession', ['a', 'nobody'])], lives)).toEqual([])
  })
})

describe('anomalies on the timeline — shapes', () => {
  it('wormhole bulges grow with the jump, clamp, and alternate sides', () => {
    expect(wormholeBulge(10, 0)).toBe(34)
    expect(wormholeBulge(-10000, 0)).toBe(210)
    expect(wormholeBulge(300, 1)).toBeCloseTo(-96)
  })

  it('sampleCubic hits both ends; offsetPoly moves along the normal', () => {
    const pts = sampleCubic(10, 0, 0, 0, 10, 0, 20, 0, 30)
    expect(pts.slice(0, 2)).toEqual([0, 0])
    expect(pts.slice(-2)).toEqual([0, 30])
    expect(pts).toHaveLength(22)
    const off = offsetPoly(pts, () => 5)
    // travelling +y, the left normal is −x
    for (let i = 0; i < off.length; i += 2) expect(off[i]).toBeCloseTo(-5)
  })

  it('the seam crackles only while moving; braid strands sit opposite', () => {
    expect(crackleSeed(1.3, false)).toBe(0)
    expect(crackleSeed(1.3, true)).toBe(10)
    expect(braidMix(0.3, 0, 4, 0.2) + braidMix(0.3, 1, 4, 0.2)).toBeCloseTo(1)
    const v = braidMix(0.17, 0, 3, 0)
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThanOrEqual(1)
  })
})
