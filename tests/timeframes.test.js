import { describe, it, expect } from 'vitest'
import {
  spanOf,
  sortEntries,
  currentEntry,
  currentValue,
  buildHistory,
  entryAt,
  entryAtWithin,
  valueAsOf,
  findOverlaps,
  findGaps,
  entryForEdit,
  setCurrentValue,
  nextPeriodStart,
  changePoints,
  moreCurrent
} from '../src/shared/timeframes'
import {
  setHistory,
  applyTemporalPatch,
  collapseHistory,
  createAsOfLabeler,
  historyCount
} from '../src/shared/timeframeOps'
import { createInitialDB, channelHandlers } from '../src/shared/dbCore'
import { buildValueIndex, recomputeSnapshots } from '../src/shared/fields'
import { groupRows } from '../src/shared/timeframes'
import {
  traitTicksFor,
  ticksInLife,
  tickYear
} from '../src/renderer/src/components/timeline/traitTicks'

const y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })
const ym = (year, month) => ({ year, month, day: null, precision: 'month', calendar: 'gregorian' })
const tf = (from, to) => ({ from: from == null ? null : y(from), to: to == null ? null : y(to) })
let seq = 0
const e = (value, from, to, extra = {}) => ({
  id: `e${++seq}`,
  value,
  timeframe: from == null && to == null ? null : tf(from, to),
  ...extra
})

describe('spans', () => {
  it('covers whole periods, open ends reach forever', () => {
    expect(spanOf(tf(1880, 1886))).toEqual({ lo: 1880, hi: 1887 })
    expect(spanOf(null)).toEqual({ lo: -Infinity, hi: Infinity })
    expect(spanOf(tf(1900, null))).toEqual({ lo: 1900, hi: Infinity })
    expect(spanOf(tf(null, 1900))).toEqual({ lo: -Infinity, hi: 1901 })
    const m = spanOf({ from: ym(1886, 3), to: ym(1886, 3) })
    expect(m.hi - m.lo).toBeCloseTo(1 / 12)
  })
  it('reads reversed ends the right way round', () => {
    expect(spanOf(tf(1920, 1900))).toEqual({ lo: 1900, hi: 1921 })
  })
})

describe('value as of a year', () => {
  const smith = [e('apprentice', 1880, 1886), e('smith', 1886, 1920)]
  it('latest start wins a shared year; gaps are null', () => {
    expect(valueAsOf(smith, 1879)).toBe(null)
    expect(valueAsOf(smith, 1880)).toBe('apprentice')
    expect(valueAsOf(smith, 1885.5)).toBe('apprentice')
    expect(valueAsOf(smith, 1886)).toBe('smith')
    expect(valueAsOf(smith, 1920.9)).toBe('smith')
    expect(valueAsOf(smith, 1921)).toBe(null)
  })
  it('an "always" row fills every gap but loses to a dated one', () => {
    const rows = [e('Bergen'), e('Oslo', 1900, 1910)]
    expect(valueAsOf(rows, 1850)).toBe('Bergen')
    expect(valueAsOf(rows, 1905)).toBe('Oslo')
    expect(valueAsOf(rows, 1911)).toBe('Bergen')
  })
  it('overlaps: the later start wins inside the overlap', () => {
    const rows = [e('A', 1900, 1950), e('B', 1920, 1930)]
    expect(valueAsOf(rows, 1910)).toBe('A')
    expect(valueAsOf(rows, 1925)).toBe('B')
    expect(valueAsOf(rows, 1940)).toBe('A')
  })
  it('empty rows never win', () => {
    expect(valueAsOf([e(null, 1900, null), e('x', 1800, null)], 1950)).toBe('x')
  })
  it('lookups report the span the answer holds for', () => {
    const h = buildHistory(smith)
    const r = entryAtWithin(h, 1882)
    expect(r.entry.value).toBe('apprentice')
    expect([r.lo, r.hi]).toEqual([1880, 1886])
    expect(entryAtWithin(h, 2000)).toMatchObject({ entry: null, lo: 1921, hi: Infinity })
    expect(entryAt(h, -5000)).toBe(null)
  })
  it('stays fast on long histories (binary search over pieces)', () => {
    const rows = []
    for (let i = 0; i < 500; i++) rows.push(e(`v${i}`, 1000 + i * 2, 1000 + i * 2 + 1))
    const h = buildHistory(rows)
    expect(entryAt(h, 1000 + 250 * 2).value).toBe('v250')
    const t0 = performance.now()
    let hits = 0
    for (let k = 0; k < 100000; k++) if (entryAt(h, 1000 + (k % 1000))) hits++
    expect(hits).toBeGreaterThan(0)
    expect(performance.now() - t0).toBeLessThan(500)
  })
  it('change points list each boundary', () => {
    const pts = changePoints(buildHistory(smith)).map((p) => [p.at, p.entry?.value ?? null])
    expect(pts).toEqual([
      [1880, 'apprentice'],
      [1886, 'smith'],
      [1921, null]
    ])
  })
})

describe('the current value (snapshots)', () => {
  it('open-ended rows win, latest start first', () => {
    expect(currentValue([e('Prince', 1900, 1920), e('King', 1920, null)])).toBe('King')
    expect(currentValue([e('Bergen'), e('Oslo', 1900, 1910)])).toBe('Bergen')
    expect(currentValue([e('a', 1800, null), e('b', 1850, null)])).toBe('b')
  })
  it('else the row that ends last', () => {
    expect(currentValue([e('smith', 1886, 1920), e('apprentice', 1880, 1886)])).toBe('smith')
  })
  it('is a total order (reduce = scan); equal rows → the later one', () => {
    const rows = [e('x'), e('y'), e('z', 1900, 1910)]
    const reduced = rows.reduce((a, b) => moreCurrent(a, b))
    expect(reduced).toBe(currentEntry(rows))
    expect(currentEntry([e('p'), e('q')]).value).toBe('q')
    expect(currentEntry([])).toBe(null)
    expect(currentValue([e(null)])).toBe(null)
  })
})

describe('editor checks', () => {
  it('a handover year is not an overlap; more is', () => {
    expect(findOverlaps([e('a', 1880, 1886), e('b', 1886, 1920)])).toEqual([])
    const a = e('a', 1880, 1890)
    const b = e('b', 1886, 1920)
    expect(findOverlaps([a, b])).toEqual([[a.id, b.id]])
    expect(findOverlaps([e('a'), e('b', 1900, 1910)]).length).toBe(1)
  })
  it('gaps between dated periods', () => {
    expect(findGaps([e('a', 1880, 1885), e('b', 1890, 1900)])).toEqual([{ lo: 1886, hi: 1890 }])
    expect(findGaps([e('a', 1880, 1886), e('b', 1886, 1900)])).toEqual([])
  })
  it('sorts chronologically, open starts first', () => {
    const rows = [e('c', 1950, null), e('a'), e('b', 1900, 1940)]
    expect(sortEntries(rows).map((r) => r.value)).toEqual(['a', 'b', 'c'])
  })
  it('edit targets: the entry in force, or a new period filling the gap', () => {
    const rows = [e('a', 1880, 1885), e('b', 1890, 1900)]
    expect(entryForEdit(rows, 1882)).toEqual({ entry: rows[0] })
    expect(entryForEdit(rows, 1887.4)).toEqual({ create: { fromYear: 1887, toYear: 1889 } })
    expect(entryForEdit(rows, 1950)).toEqual({ create: { fromYear: 1950, toYear: null } })
  })
  it('the main input edits the current entry', () => {
    const rows = [e('apprentice', 1880, 1886), e('smith', 1886, null)]
    const next = setCurrentValue(rows, 'master smith', () => 'new')
    expect(next.map((r) => r.value)).toEqual(['apprentice', 'master smith'])
    expect(setCurrentValue([], 'x', () => 'n1')).toEqual([
      { id: 'n1', value: 'x', timeframe: null }
    ])
  })
  it('a new period starts after the last one', () => {
    expect(nextPeriodStart([e('a', 1880, 1886)], 2000)).toBe(1886)
    expect(nextPeriodStart([e('a', 1880, null)], 2000)).toBe(1881)
    expect(nextPeriodStart([e('a')], 2000)).toBe(2000)
  })
})

// ── DB side ─────────────────────────────────────────────────────────────────

function makeEnv() {
  let n = 0
  return {
    uuid: () => `id-${++n}`,
    nowStr: () => `2026-01-01 00:00:${String(++n).padStart(2, '0')}`,
    storeImageFile: (p) => p,
    removeImageFile: () => {}
  }
}
function seeded() {
  const env = makeEnv()
  const db = createInitialDB(env)
  const pid = Object.keys(db.persons)[0]
  const person = db.persons[pid]
  db.activeProjectId = person.project_id
  const occ = Object.values(db.field_defs).find(
    (d) => d.project_id === person.project_id && d.sys === 'occupation'
  )
  occ.has_timeframe = true
  return { db, env, pid, occ }
}
const rowsFor = (db, pid, fid) =>
  Object.values(db.field_values).filter((v) => v.person_id === pid && v.field_id === fid)

describe('history writes', () => {
  it('setHistory replaces the rows; snapshots read the current entry', () => {
    const { db, env, pid, occ } = seeded()
    setHistory(db, env, pid, occ.id, [
      { value: 'apprentice', timeframe: tf(1880, 1886) },
      { value: 'smith', timeframe: tf(1886, 1920) },
      { value: '', timeframe: tf(1921, null) } // empty: dropped
    ])
    recomputeSnapshots(db, [pid])
    const rows = rowsFor(db, pid, occ.id)
    expect(rows.map((r) => r.value).sort()).toEqual(['apprentice', 'smith'])
    expect(db.persons[pid].occupation).toBe('smith')
    // keeps ids it knows; drops the rest
    const keepId = rows.find((r) => r.value === 'smith').id
    setHistory(db, env, pid, occ.id, [
      { id: keepId, value: 'blacksmith', timeframe: tf(1886, null) }
    ])
    const after = rowsFor(db, pid, occ.id)
    expect(after.length).toBe(1)
    expect(after[0].id).toBe(keepId)
  })

  it('the index stays in step (batch path)', () => {
    const { db, env, pid, occ } = seeded()
    const index = buildValueIndex(db)
    setHistory(db, env, pid, occ.id, [e('a', 1880, 1885), e('b', 1886, null)], {}, index)
    applyTemporalPatch(db, env, pid, occ.id, { as_of: 1882, value: 'A!' }, index)
    recomputeSnapshots(db, [pid], index)
    expect(db.persons[pid].occupation).toBe('b')
    expect(rowsFor(db, pid, occ.id).find((r) => r.value === 'A!')).toBeTruthy()
    const fresh = buildValueIndex(db)
    const key = [...fresh.keys()].find((k) => k.startsWith(pid) && k.endsWith(occ.id))
    expect(new Set(fresh.get(key).map((r) => r.id))).toEqual(
      new Set(index.get(key).map((r) => r.id))
    )
  })

  it('as_of in a gap creates a period up to the next one; null removes', () => {
    const { db, env, pid, occ } = seeded()
    setHistory(db, env, pid, occ.id, [e('a', 1880, 1885), e('b', 1890, null)])
    applyTemporalPatch(db, env, pid, occ.id, { as_of: 1887, value: 'between' })
    const mid = rowsFor(db, pid, occ.id).find((r) => r.value === 'between')
    expect(mid.timeframe.from.year).toBe(1887)
    expect(mid.timeframe.to.year).toBe(1889)
    applyTemporalPatch(db, env, pid, occ.id, { as_of: 1888, value: null })
    expect(rowsFor(db, pid, occ.id).length).toBe(2)
  })

  it('entry_id edits one period; unknown ids throw', () => {
    const { db, env, pid, occ } = seeded()
    const [a] = setHistory(db, env, pid, occ.id, [e('a', 1880, 1885), e('b', 1890, null)])
    applyTemporalPatch(db, env, pid, occ.id, { entry_id: a.id, timeframe: tf(1870, 1885) })
    expect(db.field_values[a.id].timeframe.from.year).toBe(1870)
    expect(() =>
      applyTemporalPatch(db, env, pid, occ.id, { entry_id: 'nope', value: 'x' })
    ).toThrow()
  })

  it('a non-temporal def keeps one row', () => {
    const { db, env, pid, occ } = seeded()
    occ.has_timeframe = false
    setHistory(db, env, pid, occ.id, [e('a', 1880, 1885), e('b', 1890, null)])
    expect(rowsFor(db, pid, occ.id).map((r) => r.value)).toEqual(['b'])
    applyTemporalPatch(db, env, pid, occ.id, { as_of: 1700, value: 'c' })
    expect(rowsFor(db, pid, occ.id).map((r) => r.value)).toEqual(['c'])
  })

  it('collapse keeps each person their current value, timeless', () => {
    const { db, env, pid, occ } = seeded()
    setHistory(db, env, pid, occ.id, [e('a', 1880, 1885), e('b', 1890, null)])
    expect(historyCount(Object.values(db.field_values), occ.id)).toBe(1)
    expect(collapseHistory(db, env, occ.id)).toEqual([pid])
    const rows = rowsFor(db, pid, occ.id)
    expect(rows.length).toBe(1)
    expect(rows[0]).toMatchObject({ value: 'b', timeframe: null })
  })
})

describe('channels', () => {
  it('fields:setHistory + setValues/batch history items are one undo step each', async () => {
    const { db, env, pid, occ } = seeded()
    const h = channelHandlers
    const res = h['fields:setHistory'](
      db,
      {
        personId: pid,
        fieldId: occ.id,
        entries: [e('Prince', 1900, 1919), e('King', 1920, null)],
        display_in_graph: true
      },
      env
    )
    expect(res.person.occupation).toBe('King')
    expect(res.person.graph_label).toContain('King')
    expect(rowsFor(db, pid, occ.id).every((r) => r.display_in_graph)).toBe(true)
    // the batch path (Sheet): edit the entry in force at 1905
    h['fields:setValuesBatch'](
      db,
      {
        updates: [
          { personId: pid, values: [{ field_id: occ.id, value: 'Crown prince', as_of: 1905 }] }
        ]
      },
      env
    )
    expect(
      rowsFor(db, pid, occ.id)
        .map((r) => r.value)
        .sort()
    ).toEqual(['Crown prince', 'King'])
    // fields:setValue with as_of
    h['fields:setValue'](
      db,
      { personId: pid, fieldId: occ.id, as_of: 1950, value: 'Old king' },
      env
    )
    expect(db.persons[pid].occupation).toBe('Old king')
    // turning timeframes off flattens
    h['fields:updateDef'](db, { id: occ.id, has_timeframe: false }, env)
    expect(rowsFor(db, pid, occ.id).length).toBe(1)
    expect(db.persons[pid].occupation).toBe('Old king')
  })

  it('carries histories through export → import', async () => {
    const { db, env, pid, occ } = seeded()
    channelHandlers['fields:setHistory'](
      db,
      { personId: pid, fieldId: occ.id, entries: [e('a', 1880, 1885), e('b', 1890, null)] },
      env
    )
    const file = await channelHandlers['projects:export'](db, { id: db.activeProjectId }, env)
    const data = file?.file ?? file
    const imported = await channelHandlers['projects:import'](db, { file: data, data }, env)
    expect(imported).toBeTruthy()
    const name = db.persons[pid].name
    const copies = Object.values(db.persons).filter(
      (p) => p.name === name && p.id !== pid && p.project_id !== db.persons[pid].project_id
    )
    expect(copies.length).toBeGreaterThan(0)
    const copy = copies[0]
    const rows = Object.values(db.field_values).filter(
      (v) => v.person_id === copy.id && v.timeframe
    )
    expect(rows.map((r) => r.value).sort()).toEqual(['a', 'b'])
    expect(copy.occupation).toBe('b')
  })
})

describe('as-of graph labels', () => {
  it('recompose only temporal people, cached per span', () => {
    const { db, env, pid, occ } = seeded()
    setHistory(db, env, pid, occ.id, [e('Prince', 1900, 1919), e('King', 1920, null)], {
      display: true
    })
    recomputeSnapshots(db, [pid])
    const defs = Object.values(db.field_defs).filter((d) => d.project_id === db.activeProjectId)
    const groups = groupRows(Object.values(db.field_values))
    const ids = Object.keys(db.persons)
    const L = createAsOfLabeler(defs, (id) => groups.get(id), ids)
    expect([...L.people]).toEqual([pid])
    const name = db.persons[pid].name
    expect(L.labelAt(pid, 1910)).toBe(`${name} · Prince`)
    expect(L.labelAt(pid, 1915)).toBe(`${name} · Prince`)
    expect(L.labelAt(pid, 1925)).toBe(`${name} · King`)
    expect(L.labelAt(pid, 1800)).toBe(name)
    expect(
      L.labelAt(
        ids.find((i) => i !== pid),
        1900
      )
    ).toBe(null)
  })
})

describe('scale', () => {
  it('5 000 people with histories: build once, scrub 600 steps fast', () => {
    const now = '2026-01-01 00:00:00'
    const def = (id, extra) => ({
      id,
      project_id: 'p',
      label: id,
      type: 'text',
      config: {},
      locked: true,
      order: 0,
      has_timeframe: false,
      slot: null,
      slot_order: 0,
      icon: '',
      unit: '',
      sys: '',
      created_at: now,
      updated_at: now,
      ...extra
    })
    const defs = [def('name', { slot: 'name' }), def('job', { has_timeframe: true, order: 1 })]
    const values = []
    const ids = []
    for (let i = 0; i < 5000; i++) {
      const pid = `p${i}`
      ids.push(pid)
      const b = 1700 + (i % 250)
      values.push({
        id: `n${i}`,
        person_id: pid,
        field_id: 'name',
        value: `Person ${i}`,
        display_in_graph: false,
        timeframe: null,
        created_at: now,
        updated_at: now
      })
      for (let k = 0; k < 4; k++) {
        values.push({
          id: `j${i}-${k}`,
          person_id: pid,
          field_id: 'job',
          value: `job ${k}`,
          display_in_graph: true,
          timeframe: tf(b + 15 + k * 12, b + 26 + k * 12),
          created_at: now,
          updated_at: now
        })
      }
    }
    const t0 = performance.now()
    const groups = groupRows(values)
    const L = createAsOfLabeler(defs, (id) => groups.get(id), ids)
    const built = performance.now() - t0
    expect(L.people.size).toBe(5000)
    const t1 = performance.now()
    let n = 0
    for (let step = 0; step < 600; step++) {
      const year = 1700 + step * 0.5
      for (const id of ids) if (L.labelAt(id, year)) n++
    }
    const perStep = (performance.now() - t1) / 600
    expect(n).toBeGreaterThan(0)
    // generous bounds for CI; locally ≈ 20–40 ms to build, < 1 ms per step
    expect(built).toBeLessThan(1500)
    expect(perStep).toBeLessThan(16)
  })
})

describe('timeline change ticks (traitTicks.ts)', () => {
  const text = (fid, v) => (v == null ? '' : String(v))
  it('marks each change with the value before and after', () => {
    const h = buildHistory([
      e('Apprentice', 1966, 1967),
      e('Blacksmith', 1968, 1992),
      e('Master', 1993, null)
    ])
    const ticks = traitTicksFor([{ fieldId: 'occ', history: h }], text)
    expect(ticks.map((t) => [tickYear(t), t.text, t.prevText])).toEqual([
      [1966, 'Apprentice', ''],
      [1968, 'Blacksmith', 'Apprentice'],
      [1993, 'Master', 'Blacksmith']
    ])
  })
  it('flags gaps and skips pieces whose words do not change', () => {
    const h = buildHistory([e('Oslo', 1950, 1959), e('Oslo', 1960, 1969), e('Bergen', 1975, 1980)])
    const ticks = traitTicksFor([{ fieldId: 'loc', history: h }], text)
    expect(ticks.map((t) => [tickYear(t), t.text, t.gap])).toEqual([
      [1950, 'Oslo', false],
      [1970, '', true],
      [1975, 'Bergen', false],
      [1981, '', true]
    ])
  })
  it('merges traits chronologically and clips to the life', () => {
    const a = buildHistory([e('Clerk', null, 1979), e('Captain', 1980, null)])
    const b = buildHistory([e('Bergen', 1940, 1969), e('Oslo', 1970, null)])
    const ticks = traitTicksFor(
      [
        { fieldId: 'occ', history: a },
        { fieldId: 'loc', history: b }
      ],
      text
    )
    expect(ticks.map((t) => tickYear(t))).toEqual([1940, 1970, 1980])
    // born 1948, alive: the 1940 move happened before birth
    expect(ticksInLife(ticks, 1948, 2026).map((t) => t.text)).toEqual(['Oslo', 'Captain'])
  })
  it('a timeless single row has no ticks', () => {
    expect(
      traitTicksFor([{ fieldId: 'x', history: buildHistory([e('Always', null, null)]) }], text)
    ).toEqual([])
  })
})
