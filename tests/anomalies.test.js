import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, createInitialDB } from '../src/shared/dbCore'
import {
  ANOMALY_KINDS,
  anomalyColor,
  anomalyIndex,
  anomalyKind,
  anomalyProblem,
  anomalyRole,
  applyAnomalyPatch,
  blankAnomaly,
  dropMembers,
  jumpSegments,
  sanitizeJumps
} from '../src/shared/anomalies'
import {
  arcTable,
  bowCurve,
  catmullRom,
  distToPoly,
  figureEight,
  flipAngle,
  lifeEnvelope,
  metaballBridge,
  mirrorPane,
  pointAlong,
  polyLength,
  riftLine,
  roman,
  shortestTree,
  trimToRims
} from '../src/renderer/src/components/anomalies/anomalyGeometry'
import { anomalyFormation } from '../src/renderer/src/components/anomalies/anomalyFormation'
import en from '../src/renderer/src/i18n/locales/en.js'

const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {}
}
const invoke = (db, channel, data) => channelHandlers[channel](db, data, env)
const Y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })

let db
beforeEach(() => {
  db = createInitialDB(env)
})
const people = () => Object.values(db.persons).filter((p) => p.project_id === db.activeProjectId)
const list = () => invoke(db, 'anomalies:getAll')
const save = (data) => invoke(db, 'anomalies:save', data)

describe('anomaly catalog + sanitizer (pure)', () => {
  it('every kind has an icon, a colour, roles and strings in en', () => {
    for (const k of ANOMALY_KINDS) {
      expect(k.icon).toBeTruthy()
      expect(k.color).toMatch(/^#[0-9a-f]{6}$/i)
      expect(k.min).toBeGreaterThanOrEqual(1)
      expect(k.max).toBeGreaterThanOrEqual(k.min)
      expect(en.anomalies.kinds[k.id].name).toBeTruthy()
      expect(en.anomalies.peopleHelp[k.id]).toBeTruthy()
      for (const r of k.roles) expect(en.anomalies.roles[r]).toBeTruthy()
    }
    expect(anomalyKind('nonsense').id).toBe('twin_soul')
  })

  it('roles follow the member order (the last role repeats)', () => {
    expect(anomalyRole({ kind: 'possession' }, 0)).toBe('soul')
    expect(anomalyRole({ kind: 'possession' }, 1)).toBe('vessel')
    expect(anomalyRole({ kind: 'reborn' }, 5)).toBe('life')
    expect(anomalyRole({ kind: 'twin_soul' }, 3)).toBe('body')
  })

  it('sanitizes members, colour, text and clears dates a kind does not use', () => {
    const real = new Set(['a', 'b', 'c'])
    const a = applyAnomalyPatch(
      blankAnomaly('x', 'p', 'now'),
      {
        kind: 'possession',
        person_ids: ['a', 'a', 'ghost', 'b', 'c'],
        color: 'red',
        name: '  The Rider  ',
        when: 1900,
        until: Y(1850),
        jumps: [{ from: 1, to: 2 }]
      },
      (id) => real.has(id)
    )
    expect(a.person_ids).toEqual(['a', 'b']) // deduped, real, cut to max 2
    expect(a.color).toBe('')
    expect(a.name).toBe('The Rider')
    // a reversed span is put in order
    expect(a.when.year).toBe(1850)
    expect(a.until.year).toBe(1900)
    expect(a.jumps).toEqual([]) // possession takes a span, not jumps
    applyAnomalyPatch(a, { kind: 'twin_soul' }, () => true)
    expect(a.when).toBeNull()
    expect(a.until).toBeNull()
  })

  it('keeps time-travel jumps as given (backwards is allowed), drops empty ones', () => {
    const j = sanitizeJumps([
      { from: 2024, to: 1888 },
      { from: null, to: null },
      { from: '1066' },
      'junk'
    ])
    expect(j).toHaveLength(2)
    expect(j[0].from.year).toBe(2024)
    expect(j[0].to.year).toBe(1888)
    expect(jumpSegments({ jumps: j })).toEqual([
      { from: 2024, to: 1888, back: true },
      { from: 1066, to: null, back: false }
    ])
    expect(
      sanitizeJumps(Array.from({ length: 30 }, (_, i) => ({ from: i, to: i + 1 })))
    ).toHaveLength(12)
  })

  it('knows when an anomaly has too few people, and drops members', () => {
    expect(anomalyProblem({ kind: 'reborn', person_ids: ['a'] })).toBe('too_few')
    expect(anomalyProblem({ kind: 'time_traveler', person_ids: ['a'] })).toBe('')
    const twins = { kind: 'twin_soul', person_ids: ['a', 'b'] }
    const trio = { kind: 'parallel', person_ids: ['a', 'b', 'c'] }
    const { changed, dropped } = dropMembers([twins, trio], ['a'])
    expect(dropped).toEqual([twins])
    expect(changed).toEqual([trio])
    expect(trio.person_ids).toEqual(['b', 'c'])
  })

  it('indexes people → anomalies and resolves colours', () => {
    const x = { id: 'x', kind: 'reborn', color: '', person_ids: ['a', 'b'] }
    const y = { id: 'y', kind: 'immortal', color: '#123456', person_ids: ['a'] }
    const idx = anomalyIndex([x, y])
    expect(idx.get('a')).toEqual([x, y])
    expect(idx.get('b')).toEqual([x])
    expect(anomalyColor(x)).toBe(anomalyKind('reborn').color)
    expect(anomalyColor(y)).toBe('#123456')
  })
})

describe('anomalies channels', () => {
  it('creates, updates and deletes; refuses too few people', () => {
    const [a, b] = people()
    const res = save({ kind: 'twin_soul', person_ids: [a.id, b.id], name: 'Mirror' })
    expect(res.anomalies).toHaveLength(1)
    const id = res.id
    expect(db.anomalies[id].project_id).toBe(db.activeProjectId)
    save({ id, name: 'Echo' })
    expect(list()[0].name).toBe('Echo')
    expect(list()[0].person_ids).toEqual([a.id, b.id])
    expect(() => save({ kind: 'reborn', person_ids: [a.id] })).toThrow()
    expect(() => save({ id, person_ids: [a.id] })).toThrow()
    expect(list()[0].person_ids).toEqual([a.id, b.id]) // a refused update changes nothing
    expect(invoke(db, 'anomalies:delete', { id }).anomalies).toHaveLength(0)
    expect(() => invoke(db, 'anomalies:delete', { id })).toThrow()
  })

  it('every write is one undo step', () => {
    const [a, b] = people()
    const { id } = save({ kind: 'possession', person_ids: [a.id, b.id], when: 1970 })
    save({ id, until: 1980 })
    invoke(db, 'history:undo')
    expect(db.anomalies[id].until).toBeNull()
    invoke(db, 'history:undo')
    expect(db.anomalies[id]).toBeUndefined()
    invoke(db, 'history:redo')
    expect(db.anomalies[id].when.year).toBe(1970)
  })

  it('a deleted person leaves anomalies; one left too small goes — undo brings it back', () => {
    const [a, b, c] = people()
    const twins = save({ kind: 'twin_soul', person_ids: [a.id, b.id] }).id
    const selves = save({ kind: 'parallel', person_ids: [a.id, b.id, c.id] }).id
    invoke(db, 'persons:delete', { id: a.id })
    expect(db.anomalies[twins]).toBeUndefined()
    expect(db.anomalies[selves].person_ids).toEqual([b.id, c.id])
    invoke(db, 'history:undo')
    expect(db.anomalies[twins].person_ids).toEqual([a.id, b.id])
    expect(db.anomalies[selves].person_ids).toEqual([a.id, b.id, c.id])
  })

  it('is scoped to the active project', () => {
    const [a] = people()
    const { id } = save({ kind: 'immortal', person_ids: [a.id] })
    const other = invoke(db, 'projects:create', { name: 'Other' })
    invoke(db, 'projects:setActive', { id: other.id })
    expect(list()).toHaveLength(0)
    expect(() => save({ id, name: 'Theirs' })).toThrow()
    expect(() => invoke(db, 'anomalies:delete', { id })).toThrow()
    // another project's people can't be cast
    expect(() => save({ kind: 'immortal', person_ids: [a.id] })).toThrow()
  })
})

describe('project copies carry anomalies', () => {
  it('export → import remaps members; hand-edited rows are sanitized', () => {
    const [a, b] = people()
    save({ kind: 'time_traveler', person_ids: [a.id], jumps: [{ from: 2024, to: 1888 }] })
    save({ kind: 'reborn', person_ids: [a.id, b.id], color: '#ff0000' })
    const file = invoke(db, 'projects:export', { id: db.activeProjectId })
    expect(file.rows.anomalies).toHaveLength(2)
    file.rows.anomalies.push({ id: 'bad', kind: 'reborn', person_ids: [a.id, 'nobody'] })
    const imported = invoke(db, 'projects:import', { file })
    invoke(db, 'projects:setActive', { id: imported.id })
    const rows = list()
    expect(rows).toHaveLength(2) // the one-life "reborn" was dropped
    const tt = rows.find((r) => r.kind === 'time_traveler')
    expect(tt.person_ids[0]).not.toBe(a.id)
    expect(db.persons[tt.person_ids[0]].project_id).toBe(imported.id)
    expect(tt.jumps[0].to.year).toBe(1888)
    expect(rows.find((r) => r.kind === 'reborn').color).toBe('#ff0000')
  })

  it('duplicating copies anomalies; deleting a project removes them', () => {
    const [a] = people()
    save({ kind: 'revenant', person_ids: [a.id], when: 1999 })
    const pid = db.activeProjectId
    const dup = invoke(db, 'projects:duplicate', { id: pid })
    const copies = Object.values(db.anomalies).filter((x) => x.project_id === dup.id)
    expect(copies).toHaveLength(1)
    expect(copies[0].person_ids[0]).not.toBe(a.id)
    invoke(db, 'projects:delete', { id: pid })
    expect(Object.values(db.anomalies).filter((x) => x.project_id === pid)).toHaveLength(0)
  })
})

describe('anomaly geometry (pure)', () => {
  it('walks a polyline by length', () => {
    const line = [0, 0, 10, 0, 10, 10]
    const tab = arcTable(line)
    expect(polyLength(line)).toBe(20)
    expect(pointAlong(line, tab, 0.25)).toMatchObject({ x: 5, y: 0, dx: 1, dy: 0 })
    expect(pointAlong(line, tab, 0.75)).toMatchObject({ x: 10, y: 5 })
    expect(pointAlong(line, tab, 2).y).toBe(10) // open paths clamp
    const sq = [0, 0, 10, 0, 10, 10, 0, 10]
    const closed = arcTable(sq, true)
    expect(closed[closed.length - 1]).toBe(40)
    expect(pointAlong(sq, closed, 1.125, true)).toMatchObject({ x: 5, y: 0 }) // wraps
    expect(distToPoly(line, 5, 3)).toBeCloseTo(3)
  })

  it('the soul figure-eight loops round both bodies and crosses between them', () => {
    const A = { x: 0, y: 0, r: 10 },
      B = { x: 100, y: 0, r: 10 }
    const path = figureEight(A, B, 30)
    let nearA = 0,
      nearB = 0,
      maxAbsY = 0
    for (let i = 0; i < path.length; i += 2) {
      const x = path[i],
        y = path[i + 1]
      if (Math.abs(Math.hypot(x, y) - 10) < 1e-6) nearA++
      if (Math.abs(Math.hypot(x - 100, y) - 10) < 1e-6) nearB++
      maxAbsY = Math.max(maxAbsY, Math.abs(y))
    }
    expect(nearA).toBeGreaterThan(20)
    expect(nearB).toBeGreaterThan(20)
    expect(maxAbsY).toBeLessThanOrEqual(10 + 1e-9)
    // it really is an "8": both lobes are traced in opposite turning senses
    const turn = (from, to) => {
      let s = 0
      for (let i = from; i < to - 4; i += 2) {
        const ax = path[i + 2] - path[i],
          ay = path[i + 3] - path[i + 1]
        const bx = path[i + 4] - path[i + 2],
          by = path[i + 5] - path[i + 3]
        s += ax * by - ay * bx
      }
      return Math.sign(s)
    }
    const half = path.length / 2
    expect(turn(0, half)).toBe(-turn(half, path.length))
    // overlapping bodies get one oval instead
    expect(figureEight(A, { x: 12, y: 0, r: 10 }, 10).length).toBe(40)
  })

  it('bridges near circles with a metaball and gives up when far', () => {
    const A = { x: 0, y: 0, r: 10 }
    const mb = metaballBridge(A, { x: 30, y: 0, r: 10 }, 0.5)
    expect(mb).not.toBeNull()
    expect(Math.hypot(mb.p1.x, mb.p1.y)).toBeCloseTo(10)
    expect(Math.sign(mb.p1.y)).toBe(Math.sign(mb.p3.y)) // p1/p3 share a side
    expect(Math.sign(mb.p2.y)).toBe(Math.sign(mb.p4.y))
    expect(Math.sign(mb.p1.y)).toBe(-Math.sign(mb.p2.y))
    expect(metaballBridge(A, { x: 200, y: 0, r: 10 }, 0.5)).toBeNull()
  })

  it('splines through every life, bows curves and trims them to rims', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 50, y: 20 },
      { x: 100, y: 0 }
    ]
    const sp = catmullRom(pts, 8)
    expect(sp.slice(0, 2)).toEqual([0, 0])
    expect(sp.slice(-2)).toEqual([100, 0])
    expect(sp).toContain(50)
    const bow = bowCurve({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.2, 10)
    expect(bow[11]).toBeCloseTo(10) // mid-point bowed by bow × length, then halved by the quad
    const trimmed = trimToRims(bow, 15, 15)
    expect(Math.hypot(trimmed[0], trimmed[1])).toBeGreaterThanOrEqual(15)
  })

  it('rifts crackle by seed but stay pinned at both ends; panes are perpendicular', () => {
    const a = { x: 0, y: 0 },
      b = { x: 100, y: 0 }
    const r1 = riftLine(a, b, 1, 8, 10)
    const r2 = riftLine(a, b, 2, 8, 10)
    expect(r1.slice(0, 2)).toEqual([0, 0])
    expect(r1.slice(-2)).toEqual([100, 0])
    expect(r1).not.toEqual(r2)
    expect(riftLine(a, b, 1, 8, 10)).toEqual(r1)
    for (let i = 1; i < r1.length; i += 2) expect(Math.abs(r1[i])).toBeLessThanOrEqual(10)
    const [m0, m1] = mirrorPane(a, b, 40)
    expect(m0.x).toBeCloseTo(50)
    expect(m1.x).toBeCloseTo(50)
    expect(Math.abs(m1.y - m0.y)).toBeCloseTo(40)
  })

  it('joins members with the shortest tree, numbers lives, and times the flips', () => {
    const pairs = shortestTree([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 10, y: 0 }
    ])
    expect(pairs).toHaveLength(2)
    expect(pairs).toContainEqual([0, 2])
    expect(roman(1)).toBe('I')
    expect(roman(4)).toBe('IV')
    expect(roman(12)).toBe('XII')
    expect(roman(0)).toBe('0')
    expect(lifeEnvelope(0)).toBe(0)
    expect(lifeEnvelope(0.5)).toBe(1)
    expect(flipAngle(0)).toBe(0)
    expect(flipAngle(1)).toBeCloseTo(Math.PI) // settled after one flip
  })
})

describe('gather formations (pure)', () => {
  const pts = (...xy) => xy.map(([x, y], i) => ({ id: 'p' + i, x, y }))

  it('nothing to gather for one person', () => {
    expect(anomalyFormation('immortal', pts([0, 0]), { radius: 18 }).size).toBe(0)
  })

  it('twin souls sit side by side, close; selves wider', () => {
    const twins = anomalyFormation('twin_soul', pts([0, 0], [500, 300]), { radius: 18 })
    const a = twins.get('p0'),
      b = twins.get('p1')
    expect(a.y).toBe(b.y)
    expect(b.x - a.x).toBeCloseTo(18 * 3.1)
    expect(a.x).toBeLessThan(b.x) // keeps left/right order
    const selves = anomalyFormation('parallel', pts([0, 0], [500, 300]), { radius: 18 })
    expect(selves.get('p1').x - selves.get('p0').x).toBeGreaterThan(b.x - a.x)
  })

  it('the soul hovers over its vessel, which stays put', () => {
    const f = anomalyFormation('possession', pts([0, 0], [300, 200]), { radius: 20 })
    expect(f.get('p1')).toEqual({ x: 300, y: 200 })
    expect(f.get('p0').x).toBe(300)
    expect(f.get('p0').y).toBeLessThan(200)
  })

  it('lives rise on an arch in order; Birth keeps every y', () => {
    const f = anomalyFormation('reborn', pts([0, 0], [10, 0], [20, 0]), { radius: 20 })
    const [l0, l1, l2] = ['p0', 'p1', 'p2'].map((id) => f.get(id))
    expect(l0.x).toBeLessThan(l1.x)
    expect(l1.x).toBeLessThan(l2.x)
    expect(l1.y).toBeLessThan(l0.y) // the middle life highest
    const keep = anomalyFormation('reborn', pts([0, 5], [10, 50], [20, 90]), {
      radius: 20,
      keepY: true
    })
    expect([...keep.values()].map((p) => p.y)).toEqual([5, 50, 90])
  })

  it('three or more selves stand on a ring', () => {
    const f = anomalyFormation('parallel', pts([0, 0], [100, 0], [50, 80]), { radius: 18 })
    const cs = [...f.values()]
    const cx = cs.reduce((s, p) => s + p.x, 0) / 3,
      cy = cs.reduce((s, p) => s + p.y, 0) / 3
    const rs = cs.map((p) => Math.hypot(p.x - cx, p.y - cy))
    expect(rs[0]).toBeCloseTo(rs[1])
    expect(rs[1]).toBeCloseTo(rs[2])
  })
})
