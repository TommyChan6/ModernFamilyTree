import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import {
  buildWorldline,
  physicalAgeAt,
  physicalAgesAt,
  ageAt,
  calendarYearAtPhysicalAge,
  ageAtDeath,
  ageMarks,
  worldlinePath,
  sanitizeAging,
  sanitizeRate,
  agingOf,
  agingApplies,
  worldlineFor,
  worldlineIndex,
  rebirthLinks,
  dateYear,
  IMMORTAL_STOP_AT,
  AGING_SPANS_MAX,
  AGING_RATE_MAX
} from '../src/shared/physicalAge'
import { applyAnomalyPatch, blankAnomaly, ANOMALY_KINDS } from '../src/shared/anomalies'
import { createInitialDB, channelHandlers } from '../src/shared/dbCore'
import en from '../src/renderer/src/i18n/locales/en.js'

const Y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })

describe('worldline math (pure)', () => {
  it('an ordinary life is not altered and ages one year per year', () => {
    const w = buildWorldline({ birth: 1900, death: 1970 })
    expect(w.altered).toBe(false)
    expect(physicalAgeAt(w, 1950)).toBe(50)
    expect(ageAtDeath(w)).toEqual({ physical: 70, calendar: 70 })
    expect(buildWorldline({ birth: null })).toBeNull()
  })

  it('a time traveller keeps their age across a jump into the past', () => {
    // born 1990, leaves 2020 at 30, lands 1850, dies 1880 at 60
    const w = buildWorldline({ birth: 1990, death: 1880, jumps: [{ from: 2020, to: 1850 }] })
    expect(w.altered).toBe(true)
    expect(w.jumps).toEqual([{ from: 2020, to: 1850, age: 30, back: true, lost: false }])
    expect(physicalAgeAt(w, 2010)).toBe(20)
    expect(physicalAgeAt(w, 1850)).toBe(30)
    expect(physicalAgeAt(w, 1870)).toBe(50)
    expect(physicalAgeAt(w, 1900)).toBeNull() // nowhere in 1900
    expect(ageAt(w, 1900)).toBe(60) // after their death: age at death
    expect(ageAt(w, 1800)).toBeNull() // before they ever appear
    expect(ageAtDeath(w)).toEqual({ physical: 60, calendar: -110 })
    expect(calendarYearAtPhysicalAge(w, 25)).toBe(2015)
    expect(calendarYearAtPhysicalAge(w, 45)).toBe(1865)
    expect(calendarYearAtPhysicalAge(w, 61)).toBeNull()
  })

  it('present twice in one year: both ages, the readout is the later self', () => {
    const w = buildWorldline({ birth: 1980, death: 2030, jumps: [{ from: 2010, to: 2000 }] })
    // 2005: the native 25-year-old and the traveller who left at 30 (35 now)
    expect(physicalAgesAt(w, 2005)).toEqual([25, 35])
    expect(physicalAgeAt(w, 2005)).toBe(35)
    expect(ageAtDeath(w).physical).toBe(60)
  })

  it('a forward jump skips the years in between (absent, age kept)', () => {
    const w = buildWorldline({ birth: 1900, jumps: [{ from: 1920, to: 1970 }] })
    expect(physicalAgeAt(w, 1950)).toBeNull()
    expect(ageAt(w, 1950)).toBe(20)
    expect(physicalAgeAt(w, 1980)).toBe(30)
  })

  it('stasis freezes, slow and fast spans bend the slope', () => {
    const w = buildWorldline({
      birth: 1900,
      death: 2000,
      spans: [
        { from: 1920, to: 1970, rate: 0 },
        { from: 1980, to: 1990, rate: 2 }
      ]
    })
    expect(physicalAgeAt(w, 1920)).toBe(20)
    expect(physicalAgeAt(w, 1960)).toBe(20)
    expect(physicalAgeAt(w, 1975)).toBe(25)
    expect(physicalAgeAt(w, 1990)).toBe(50)
    expect(ageAtDeath(w)).toEqual({ physical: 60, calendar: 100 })
    // the inverse of a frozen age is the start of the flat
    expect(calendarYearAtPhysicalAge(w, 20)).toBe(1920)
  })

  it('an undying stops aging at the cap', () => {
    const w = buildWorldline({ birth: 1500, stopAt: 25 })
    expect(physicalAgeAt(w, 1510)).toBe(10)
    expect(physicalAgeAt(w, 2026)).toBe(25)
    expect(w.pieces.at(-1)).toMatchObject({ c0: 1525, rate: 0, a0: 25 })
    // a cap never reached is no alteration
    expect(buildWorldline({ birth: 1900, death: 1920, stopAt: 25 }).altered).toBe(false)
  })

  it('a death before the jump lands = lost in transit', () => {
    const w = buildWorldline({ birth: 1990, death: 1845, jumps: [{ from: 2020, to: 1850 }] })
    expect(w.lost).toBe(true)
    expect(w.jumps[0].lost).toBe(true)
    expect(w.end).toEqual({ c: 2020, a: 30 })
    // a death before a later jump (and outside where it lands): it never happened
    const v = buildWorldline({ birth: 1990, death: 2010, jumps: [{ from: 2020, to: 2015 }] })
    expect(v.jumps).toHaveLength(0)
    expect(v.altered).toBe(false)
  })

  it('ignores impossible or half-known jumps', () => {
    const w = buildWorldline({
      birth: 1990,
      jumps: [
        { from: null, to: 1800 },
        { from: 1980, to: 1700 }, // leaves before being born
        { from: 2000, to: 2000 }, // nowhere
        { from: 2000, to: 1950 }
      ]
    })
    expect(w.jumps.map((j) => j.from)).toEqual([2000])
  })

  it('overlapping spans are clipped, open ends run to the edge', () => {
    const w = buildWorldline({
      birth: 1900,
      spans: [
        { from: 1950, to: null, rate: 0.5 },
        { from: 1920, to: 1960, rate: 0 }
      ]
    })
    // 1920–1960 frozen at 20, then half speed
    expect(physicalAgeAt(w, 1960)).toBe(20)
    expect(physicalAgeAt(w, 1980)).toBe(30)
  })

  it('marks ticks every N physical years, flats and jumps', () => {
    const w = buildWorldline({
      birth: 1900,
      death: 1820,
      spans: [{ from: 1925, to: 1955, rate: 0 }],
      jumps: [{ from: 1970, to: 1800 }]
    })
    const m = ageMarks(w, 10)
    expect(m.flats).toEqual([{ c0: 1925, c1: 1955, a: 25, leg: 0 }])
    expect(m.ticks.map((t) => [t.c, t.a])).toEqual([
      [1910, 10],
      [1920, 20],
      [1960, 30],
      [1970, 40],
      [1810, 50],
      [1820, 60]
    ])
    expect(m.jumps).toHaveLength(1)
    // open lives are cut at `until`
    const open = buildWorldline({ birth: 1900, stopAt: 30 })
    expect(ageMarks(open, 10, 2000).flats[0]).toMatchObject({ c0: 1930, c1: 2000, a: 30 })
    const runs = worldlinePath(w, 2000)
    expect(runs).toHaveLength(2)
    expect(runs[1].pts.slice(0, 2)).toEqual([1800, 40])
  })
})

describe('aging sanitizer + anomaly integration', () => {
  it('sanitizes spans and stop age', () => {
    expect(sanitizeAging(null)).toBeNull()
    expect(sanitizeAging('x')).toBeNull()
    const a = sanitizeAging({
      spans: [
        { from: 1970, to: 1920, rate: 0 }, // reversed → swapped
        { from: 1950, to: 1990, rate: 99 }, // overlaps → starts at 1970, rate clamped
        { from: 2000, to: 2000, rate: 1 }, // zero length → dropped
        'junk'
      ],
      stopAt: -4
    })
    expect(a.spans.map((s) => [s.from?.year, s.to?.year, s.rate])).toEqual([
      [1920, 1970, 0],
      [1970, 1990, AGING_RATE_MAX]
    ])
    expect(a.stopAt).toBe(0)
    expect(sanitizeRate('nope')).toBe(1)
    const many = sanitizeAging({
      spans: Array.from({ length: 40 }, (_, i) => ({ from: 1000 + i * 10, to: 1005 + i * 10 }))
    })
    expect(many.spans).toHaveLength(AGING_SPANS_MAX)
    // after an open-ended span nothing survives
    const open = sanitizeAging({
      spans: [
        { from: 1900, to: null, rate: 0 },
        { from: 1950, to: 1960, rate: 2 }
      ]
    })
    expect(open.spans).toHaveLength(1)
  })

  it('aging is kept only on single-person kinds, and the undying default to 25', () => {
    const real = () => true
    const t = applyAnomalyPatch(
      blankAnomaly('x', 'p', 'now'),
      { kind: 'stasis', person_ids: ['a'], aging: { spans: [{ from: 1920, to: 1930, rate: 0 }] } },
      real
    )
    expect(t.aging.spans).toHaveLength(1)
    const r = applyAnomalyPatch(t, { kind: 'reborn', person_ids: ['a', 'b'] }, real)
    expect(r.aging).toBeNull()
    expect(agingApplies('immortal')).toBe(true)
    expect(agingOf({ kind: 'immortal' }).stopAt).toBe(IMMORTAL_STOP_AT)
    expect(agingOf({ kind: 'immortal', aging: { spans: [], stopAt: null } }).stopAt).toBeNull()
    expect(agingOf({ kind: 'twin_soul', aging: { spans: [], stopAt: 3 } }).stopAt).toBeNull()
    // the new kind has strings
    const k = ANOMALY_KINDS.find((x) => x.id === 'stasis')
    expect(en.anomalies.kinds.stasis.name).toBeTruthy()
    expect(en.anomalies.roles[k.roles[0]]).toBeTruthy()
  })

  it('derives worldlines from anomalies (traveller jumps + spans + stop age)', () => {
    const person = { birth: Y(1990), death: Y(1880) }
    const w = worldlineFor(person, [
      { kind: 'time_traveler', person_ids: ['a'], jumps: [{ from: Y(2020), to: Y(1850) }] }
    ])
    expect(physicalAgeAt(w, 1870)).toBe(50)
    expect(worldlineFor(person, [{ kind: 'reborn', person_ids: ['a', 'b'], jumps: [] }])).toBeNull()
    const persons = new Map([
      ['a', { birth: Y(1500) }],
      ['b', { birth: Y(1900), death: Y(1950) }],
      ['c', { birth: null }]
    ])
    const idx = worldlineIndex(
      (id) => persons.get(id),
      [
        { kind: 'immortal', person_ids: ['a'], jumps: [] },
        { kind: 'immortal', person_ids: ['b'], jumps: [] }, // dies at 50: capped at 25
        { kind: 'immortal', person_ids: ['c'], jumps: [] }, // no birth
        { kind: 'twin_soul', person_ids: ['a', 'b'], jumps: [] }
      ]
    )
    expect([...idx.keys()].sort()).toEqual(['a', 'b'])
    expect(ageAt(idx.get('b'), 2026)).toBe(25)
    const y = dateYear({ year: 1950, month: 7, day: null, precision: 'month', calendar: 'x' })
    expect(y >= 1950 && y < 1951).toBe(true)
  })

  it('rebirth links: previous and next life', () => {
    const list = [{ id: 'r', kind: 'reborn', person_ids: ['a', 'b', 'c'] }]
    expect(rebirthLinks('b', list)).toEqual([
      { id: 'r', index: 1, lives: ['a', 'b', 'c'], prev: 'a', next: 'c' }
    ])
    expect(rebirthLinks('z', list)).toEqual([])
  })
})

describe('aging through the anomalies channel (undo, export/import)', () => {
  const env = {
    uuid: () => randomUUID(),
    nowStr: () => '2026-01-01 00:00:00',
    storeImageFile: (p) => p,
    removeImageFile: () => {}
  }
  const invoke = (db, channel, data) => channelHandlers[channel](db, data, env)
  let db
  beforeEach(() => {
    db = createInitialDB(env)
  })
  const firstPerson = () =>
    Object.values(db.persons).find((p) => p.project_id === db.activeProjectId)

  it('saves, undoes and round-trips aging through a project file', async () => {
    const p = firstPerson()
    const aging = { spans: [{ from: 1930, to: 1960, rate: 0 }], stopAt: null }
    const res = await invoke(db, 'anomalies:save', { kind: 'stasis', person_ids: [p.id], aging })
    const saved = db.anomalies[res.id]
    expect(saved.aging.spans[0]).toMatchObject({ from: Y(1930), to: Y(1960), rate: 0 })
    // undoable
    const st = await invoke(db, 'history:status')
    expect(st.canUndo).toBe(true)
    await invoke(db, 'history:undo')
    expect(db.anomalies[res.id]).toBeUndefined()
    await invoke(db, 'history:redo')
    expect(db.anomalies[res.id].aging.spans).toHaveLength(1)
    // export → import keeps it
    const file = await invoke(db, 'projects:export', { id: db.activeProjectId })
    const imp = await invoke(db, 'projects:import', { file })
    const copy = Object.values(db.anomalies).find(
      (a) => a.project_id === imp.id && a.kind === 'stasis'
    )
    expect(copy?.aging?.spans?.[0]?.rate).toBe(0)
  })
})

describe('census in physical ages', () => {
  it('corrects mean, median, oldest and the pyramid only for altered people', async () => {
    const { buildCensus, censusAt, agePyramid } =
      await import('../src/renderer/src/components/time/censusMath')
    const { physicalSnapshot, physicalPyramid } =
      await import('../src/renderer/src/components/time/physicalCensus')
    const persons = [
      { id: 'a', birth: Y(1900), death: Y(1990), gender_t: 0 },
      { id: 'b', birth: Y(1950), death: Y(2000), gender_t: 1 },
      { id: 'u', birth: Y(1880), death: Y(2000), gender_t: 1 } // undying from 25
    ]
    const index = buildCensus(persons, [], new Map(), { refYear: 2026 })
    const w = buildWorldline({ birth: 1880, death: 2000, stopAt: 25 })
    const ageOf = (id, y) => (id === 'u' ? ageAt(w, y) : null)
    const raw = censusAt(index, 1960)
    expect(raw.oldestId).toBe('u')
    const s = physicalSnapshot(index, raw, ['u'], ageOf)
    // ages 60, 10, 25 (not 80)
    expect(s.meanAge).toBeCloseTo((60 + 10 + 25) / 3)
    expect(s.medianAge).toBe(25)
    expect(s.oldestId).toBe('a')
    expect(s.alive).toBe(3)
    // nobody altered alive → untouched
    expect(physicalSnapshot(index, censusAt(index, 1890), ['b'], ageOf)).toEqual(
      censusAt(index, 1890)
    )
    const pyr = physicalPyramid(index, agePyramid(index, 1960), ['u'], ageOf)
    expect(pyr.bands[2].female).toBe(1) // 25 → the 20s
    expect(pyr.bands[8].female).toBe(0) // not 80
  })
})
