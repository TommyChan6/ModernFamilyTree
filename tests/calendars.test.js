import { describe, it, expect, beforeEach } from 'vitest'
import {
  gregorianToDays,
  daysToGregorian,
  axisOfDays,
  daysOfAxis,
  blankCalendar,
  applyCalendarPatch,
  presetPatch,
  CALENDAR_PRESETS,
  calendarToDays,
  daysToCalendar,
  daysBeforeYear,
  yearDays,
  monthDays,
  isLeapYear,
  eraOf,
  yearFromEra,
  formatCalendarYear,
  formatCalendarDate,
  convertDate,
  elapsedYears,
  almanac,
  axisTicks,
  axisYearLabel,
  calendarOrdinal
} from '../src/shared/calendars'
import {
  setCalendars,
  toOrdinal,
  format,
  duration,
  isKnownCalendar,
  getCalendar
} from '../src/shared/calendarMath'

let seq = 0
const uuid = () => `id-${++seq}`
const make = (presetId, key = presetId) =>
  applyCalendarPatch(
    blankCalendar(uuid(), 'p1', key, '2026-01-01'),
    presetId ? presetPatch(presetId) : {},
    uuid
  )
const dv = (year, month = null, day = null, precision = 'year', calendar = 'gregorian') => ({
  year,
  month,
  day,
  precision,
  calendar
})

describe('gregorian day numbers', () => {
  it('matches the Unix epoch and round-trips', () => {
    expect(gregorianToDays(1970, 1, 1)).toBe(0)
    expect(gregorianToDays(2000, 3, 1)).toBe(11017)
    for (const [y, m, d] of [
      [1, 1, 1],
      [0, 2, 29],
      [-500, 12, 31],
      [1600, 2, 29],
      [2026, 12, 11]
    ]) {
      expect(daysToGregorian(gregorianToDays(y, m, d))).toEqual({ year: y, month: m, day: d })
    }
  })

  it('the axis of a day equals the Gregorian ordinal, and inverts', () => {
    const z = gregorianToDays(1950, 6, 15)
    expect(axisOfDays(z)).toBe(toOrdinal(dv(1950, 6, 15, 'day')))
    expect(daysOfAxis(axisOfDays(z))).toBe(z)
    expect(daysOfAxis(1950)).toBe(gregorianToDays(1950, 1, 1))
  })
})

describe('calendar structure', () => {
  it('counts years, leap years and months', () => {
    const tides = make('thirteen-tides')
    expect(yearDays(tides, 3)).toBe(365)
    expect(yearDays(tides, 4)).toBe(366)
    expect(isLeapYear(tides, 0)).toBe(true)
    expect(isLeapYear(tides, -4)).toBe(true)
    expect(monthDays(tides, 4, 14)).toBe(2)
    expect(monthDays(tides, 5, 14)).toBe(1)
    expect(daysBeforeYear(tides, 1)).toBe(0)
    expect(daysBeforeYear(tides, 5)).toBe(4 * 365 + 1)
    expect(daysBeforeYear(tides, 0)).toBe(-366)
  })

  it('round-trips date ↔ day number, including year 0 and negative years', () => {
    for (const id of CALENDAR_PRESETS.map((p) => p.id)) {
      const cal = make(id)
      for (const y of [-1203, -1, 0, 1, 2, 4, 99, 1204]) {
        for (let m = 1; m <= cal.months.length; m += 3) {
          const last = monthDays(cal, y, m)
          for (const d of [1, last]) {
            const z = calendarToDays(cal, y, m, d)
            expect(daysToCalendar(cal, z)).toEqual({ year: y, month: m, day: d })
          }
        }
      }
    }
  })

  it('day numbers are consecutive across a year boundary', () => {
    const cal = make('hearth-reckoning')
    const lastDay = calendarToDays(cal, 4, 15, monthDays(cal, 4, 15))
    expect(calendarToDays(cal, 5, 1, 1)).toBe(lastDay + 1)
  })

  it('the anchor pins a year to its Gregorian day', () => {
    const cyc = make('standard-cycle')
    expect(calendarToDays(cyc, 1)).toBe(gregorianToDays(2240, 1, 1))
    const moons = make('twelve-moons')
    expect(calendarToDays(moons, 1)).toBe(gregorianToDays(1, 1, 1))
  })
})

describe('eras', () => {
  const moons = make('twelve-moons')
  it('reads forward and backward eras', () => {
    expect(eraOf(moons, 304)).toMatchObject({ n: 304, era: { label: 'AF' } })
    expect(eraOf(moons, 0)).toMatchObject({ n: 1, era: { label: 'BF' } })
    expect(eraOf(moons, -11)).toMatchObject({ n: 12, era: { label: 'BF' } })
    expect(formatCalendarYear(moons, -11)).toBe('12 BF')
    expect(formatCalendarYear(moons, 1)).toBe('1 AF')
  })
  it('turns era numbers back into continuous years', () => {
    const bf = moons.eras.find((e) => e.backward).id
    const af = moons.eras.find((e) => !e.backward).id
    expect(yearFromEra(moons, bf, 12)).toBe(-11)
    expect(yearFromEra(moons, af, 304)).toBe(304)
    expect(yearFromEra(moons, null, 7)).toBe(7)
  })
  it('a calendar without eras shows plain numbers (0 and negatives too)', () => {
    const cal = make('thirteen-tides')
    expect(formatCalendarYear(cal, 0)).toBe('0')
    expect(formatCalendarYear(cal, -40)).toBe('-40')
  })
})

describe('formatting', () => {
  it('honours precision and the display order', () => {
    const moons = make('twelve-moons')
    expect(formatCalendarDate(moons, dv(304, null, null, 'year', 'x'))).toBe('304 AF')
    expect(formatCalendarDate(moons, dv(304, 7, null, 'month', 'x'))).toBe('Haymoon 304 AF')
    expect(formatCalendarDate(moons, dv(304, 7, 12, 'day', 'x'))).toBe('12 Haymoon 304 AF')
    applyCalendarPatch(moons, { format: { order: 'mdy', monthStyle: 'name' } })
    expect(formatCalendarDate(moons, dv(304, 7, 12, 'day', 'x'))).toBe('Haymoon 12, 304 AF')
    const cyc = make('standard-cycle')
    expect(formatCalendarDate(cyc, dv(212, 3, 17, 'day', 'x'))).toBe('212 AL · 03-17')
  })
})

describe('the registry in calendarMath', () => {
  let moons
  beforeEach(() => {
    moons = make('twelve-moons', 'moons')
    setCalendars([moons])
  })

  it('orders a custom date on the shared axis', () => {
    const o = toOrdinal(dv(1000, null, null, 'year', 'moons'))
    expect(o).toBe(calendarOrdinal(moons, dv(1000)))
    // 999 years of 360 days ≈ 984.8 Gregorian years after 1 Jan 1
    expect(o).toBeGreaterThan(985)
    expect(o).toBeLessThan(986)
    expect(toOrdinal(dv(1000, 2, null, 'month', 'moons'))).toBeGreaterThan(o)
  })

  it('formats through the calendar and reports unknown keys', () => {
    expect(format(dv(304, 7, 12, 'day', 'moons'))).toBe('12 Haymoon 304 AF')
    expect(isKnownCalendar('moons')).toBe(true)
    expect(isKnownCalendar('gone')).toBe(false)
    expect(getCalendar('gregorian')).toBeNull()
  })

  it('falls back to raw numbers for a deleted calendar, never throwing', () => {
    const lost = dv(304, 7, 12, 'day', 'gone')
    expect(toOrdinal(lost)).toBeCloseTo(304 + 6 / 12 + 11 / 372)
    expect(format(lost)).toBe('304-07-12')
  })

  it('keeps Gregorian identical', () => {
    expect(toOrdinal(dv(1950))).toBe(1950)
    expect(format(dv(1950, 6, 2, 'day'))).toBe('1950-06-02')
    expect(duration(dv(1950), dv(2000))).toBe(50)
  })

  it('measures durations across calendars', () => {
    const a = dv(1950, 1, 1, 'day')
    const b = convertDate(dv(2000, 1, 1, 'day'), null, moons)
    expect(duration(a, b)).toBeCloseTo(50, 5)
  })
})

describe('conversion', () => {
  it('round-trips day-precision dates exactly between calendars', () => {
    const moons = make('twelve-moons', 'moons')
    const tides = make('thirteen-tides', 'tides')
    const g = dv(1873, 3, 2, 'day')
    const m = convertDate(g, null, moons)
    expect(m.calendar).toBe('moons')
    expect(convertDate(m, moons, null)).toEqual(g)
    const t = convertDate(m, moons, tides)
    expect(convertDate(t, tides, null)).toEqual(g)
  })

  it('converts coarse dates through the middle of their span', () => {
    const cyc = make('standard-cycle', 'cyc')
    const y = convertDate(dv(2240), null, cyc)
    expect(y).toMatchObject({ year: 1, month: null, day: null, precision: 'year' })
    // 2241 mid-year is still inside cycle 1 (400 days long)
    expect(convertDate(dv(2241), null, cyc).year).toBe(2)
  })

  it('counts elapsed years in a calendar', () => {
    const moons = make('twelve-moons', 'moons')
    expect(elapsedYears(moons, dv(100, 5, 10, 'day', 'moons'), dv(130, 5, 9, 'day', 'moons'))).toBe(
      29
    )
    expect(
      elapsedYears(moons, dv(100, 5, 10, 'day', 'moons'), dv(130, 5, 10, 'day', 'moons'))
    ).toBe(30)
    // Gregorian 130 is moons-year 132 (360-day years run ahead)
    expect(elapsedYears(moons, dv(100, null, null, 'year', 'moons'), dv(130))).toBe(32)
    expect(elapsedYears(null, dv(1950), dv(2000))).toBe(50)
  })
})

describe('sanitizing', () => {
  it('clamps garbage and refuses a dayless calendar', () => {
    const cal = blankCalendar('c', 'p', 'k', 'now')
    applyCalendarPatch(cal, {
      name: '  My   World ',
      months: [{ name: 'A', days: 9999 }, null, { name: '', days: -3, intercalary: 1 }],
      leap: { every: 0, days: 1 },
      eras: [{ label: 'TOOLONGLABELXX', start: 'x', backward: 1 }],
      anchor: { year: 5, gYear: 2001, gMonth: 2, gDay: 31 },
      format: { order: 'nope' },
      color: 'red'
    })
    expect(cal.name).toBe('My World')
    expect(cal.months).toEqual([
      { name: 'A', days: 400 },
      { name: '2', days: 1, intercalary: true }
    ])
    expect(cal.leap).toBeNull()
    expect(cal.eras[0]).toMatchObject({ label: 'TOOLONGLABEL', start: 1, backward: true })
    expect(cal.anchor).toEqual({ year: 5, gYear: 2001, gMonth: 2, gDay: 28 })
    expect(cal.format).toEqual({ order: 'dmy', monthStyle: 'name' })
    expect(cal.color).toBe('')
  })

  it('keeps the leap month inside the month list', () => {
    const cal = make('thirteen-tides')
    applyCalendarPatch(cal, { months: [{ name: 'Only', days: 365 }] })
    expect(cal.leap.month).toBe(0)
  })

  it('localizes preset names', () => {
    const p = presetPatch('twelve-moons', { name: 'Zwölf', months: ['Eins'] })
    expect(p.name).toBe('Zwölf')
    expect(p.months[0].name).toBe('Eins')
    expect(p.months[1].name).toBe('Thawing')
    expect(() => presetPatch('nope')).toThrow()
  })
})

describe('almanac + axis', () => {
  it('lays the year out end to end', () => {
    const cal = make('hearth-reckoning')
    const a = almanac(cal, 4)
    expect(a.total).toBe(366)
    expect(a.segments[7]).toMatchObject({
      name: 'Midyear Days',
      intercalary: true,
      leap: 1,
      start: 181
    })
  })

  it('ticks follow each era’s numbering', () => {
    const moons = make('twelve-moons')
    const lo = calendarOrdinal(moons, dv(-40, null, null, 'year', 'x'))
    const hi = calendarOrdinal(moons, dv(40, null, null, 'year', 'x'))
    const t = axisTicks(moons, lo, hi, 4)
    expect(t.step).toBe(20)
    expect(t.labels).toContain('20 BF')
    expect(t.labels).toContain('1 AF')
    expect(t.labels).toContain('20 AF')
    for (let i = 1; i < t.ords.length; i++) expect(t.ords[i]).toBeGreaterThan(t.ords[i - 1])
    expect(axisYearLabel(moons, t.ords[t.labels.indexOf('20 AF')] + 0.01)).toBe('20 AF')
  })
})

// ── The calendars:* channels (dbCore) — undo, usage, convert, copy/import ──
import { randomUUID } from 'crypto'
import { channelHandlers, createInitialDB } from '../src/shared/dbCore'

describe('calendars:* channels', () => {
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
  const birthDef = () =>
    Object.values(db.field_defs).find(
      (d) => d.project_id === db.activeProjectId && d.sys === 'birth'
    )
  const firstPerson = () =>
    Object.values(db.persons).find((p) => p.project_id === db.activeProjectId)

  it('creates from a preset with localized names, sanitizes updates, lists per project', () => {
    const res = invoke(db, 'calendars:save', {
      preset: 'twelve-moons',
      names: { name: 'Mondrekning', months: ['Én'] }
    })
    expect(res.key).toMatch(/^cal-/)
    const cal = res.calendars[0]
    expect(cal).toMatchObject({ name: 'Mondrekning', preset: 'twelve-moons' })
    expect(cal.months[0].name).toBe('Én')
    const upd = invoke(db, 'calendars:save', {
      id: cal.id,
      name: '  X  ',
      key: 'hijack',
      months: []
    })
    expect(upd.calendars[0]).toMatchObject({ name: 'X', key: cal.key })
    expect(upd.calendars[0].months).toHaveLength(12) // an empty list keeps the months
    expect(() => invoke(db, 'calendars:save', { id: 'nope' })).toThrow(/not found/)
  })

  it('a birth in a custom calendar snapshots onto the person and sorts on the shared axis', () => {
    const { key } = invoke(db, 'calendars:save', { preset: 'standard-cycle' })
    const p = firstPerson()
    invoke(db, 'fields:setValue', {
      personId: p.id,
      fieldId: birthDef().id,
      value: { year: 12, month: 3, day: 5, precision: 'day', calendar: key }
    })
    expect(db.persons[p.id].birth).toMatchObject({ year: 12, calendar: key })
    setCalendars(invoke(db, 'calendars:getAll'))
    expect(toOrdinal(db.persons[p.id].birth)).toBeGreaterThan(2250)
  })

  it('refuses to delete a calendar in use, converts on request, and undoes in one step', () => {
    const { key, id } = invoke(db, 'calendars:save', { preset: 'twelve-moons' })
    const p = firstPerson()
    invoke(db, 'fields:setValue', {
      personId: p.id,
      fieldId: birthDef().id,
      value: { year: 1000, month: 7, day: 12, precision: 'day', calendar: key }
    })
    expect(invoke(db, 'calendars:usage', { id })).toEqual({ dates: 2, traits: 0 }) // value + snapshot
    expect(() => invoke(db, 'calendars:delete', { id })).toThrow(/in use by 2/)
    const cal = db.calendars[id]
    const expected = convertDate(db.persons[p.id].birth, cal, null)
    const res = invoke(db, 'calendars:delete', { id, convertTo: 'gregorian' })
    expect(res.converted).toBe(2)
    expect(res.calendars).toEqual([])
    expect(db.persons[p.id].birth).toEqual(expected)
    invoke(db, 'history:undo')
    expect(db.calendars[id]).toBeTruthy()
    expect(db.persons[p.id].birth).toMatchObject({ year: 1000, calendar: key })
  })

  it('deleting the display calendar resets the setting in the same undo step', () => {
    const { key, id } = invoke(db, 'calendars:save', { preset: 'hearth-reckoning' })
    invoke(db, 'settings:set', { key: 'calendar', value: key })
    const res = invoke(db, 'calendars:delete', { id })
    expect(res.display).toBe('gregorian')
    expect(invoke(db, 'settings:getAll').calendar).toBe('gregorian')
    invoke(db, 'history:undo')
    expect(db.calendars[id]).toBeTruthy()
    expect(invoke(db, 'settings:getAll').calendar).toBe(key)
    invoke(db, 'history:redo')
    expect(db.calendars[id]).toBeUndefined()
    expect(invoke(db, 'settings:getAll').calendar).toBe('gregorian')
    // Undoing an unrelated edit leaves a setting the user changed since alone.
    invoke(db, 'history:undo')
    const p = firstPerson()
    invoke(db, 'persons:update', { id: p.id, name: 'Renamed' })
    invoke(db, 'settings:set', { key: 'calendar', value: 'gregorian' })
    invoke(db, 'history:undo')
    expect(invoke(db, 'settings:getAll').calendar).toBe('gregorian')
  })

  it('a pinned custom_date trait follows a converted delete', () => {
    const { key, id } = invoke(db, 'calendars:save', { preset: 'thirteen-tides' })
    const { def } = invoke(db, 'fields:createDef', {
      label: 'Coronation',
      type: 'custom_date',
      config: { calendar: key }
    })
    expect(invoke(db, 'calendars:usage', { id }).traits).toBe(1)
    invoke(db, 'calendars:delete', { id, convertTo: 'gregorian' })
    expect(db.field_defs[def.id].config.calendar).toBe('gregorian')
  })

  it('travels through export → import with its key, and leaves with its project', () => {
    const { key } = invoke(db, 'calendars:save', { preset: 'hearth-reckoning' })
    const p = firstPerson()
    invoke(db, 'fields:setValue', {
      personId: p.id,
      fieldId: birthDef().id,
      value: { year: 40, precision: 'year', calendar: key }
    })
    const file = invoke(db, 'projects:export', {})
    expect(file.rows.calendars).toHaveLength(1)
    const imported = invoke(db, 'projects:import', { file })
    const copies = Object.values(db.calendars).filter((c) => c.project_id === imported.id)
    expect(copies).toHaveLength(1)
    expect(copies[0].key).toBe(key)
    const birthCopy = Object.values(db.persons).find(
      (x) => x.project_id === imported.id && x.birth?.calendar === key
    )
    expect(birthCopy).toBeTruthy()
    invoke(db, 'projects:delete', { id: imported.id })
    expect(Object.values(db.calendars).filter((c) => c.project_id === imported.id)).toEqual([])
  })

  it('an old project file without calendars still imports', () => {
    const file = invoke(db, 'projects:export', {})
    delete file.rows.calendars
    expect(() => invoke(db, 'projects:import', { file })).not.toThrow()
  })
})
