// Custom calendars — pure date math for project-defined calendars (no store,
// DOM or platform dependency). A CalendarDef names its units, lists its months
// (variable lengths, intercalary festival days), an optional leap rule, eras
// (forward or counting backwards) and an ANCHOR: the proleptic Gregorian day
// its year `anchor.year` began. Every date therefore maps to one absolute day
// number (days since 1970-01-01, proleptic Gregorian, astronomical years), and
// from there onto the app's shared axis — the Gregorian fractional-year
// ordinal calendarMath.toOrdinal has always produced — so mixed projects sort,
// age and lay out on one line. Gregorian itself is NOT a CalendarDef; it stays
// the built-in in calendarMath.ts.
//
// Years in a custom calendar are CONTINUOUS integers (…, -1, 0, 1, …): 0 and
// negatives are ordinary years; eras only change how a year reads ("12 BL").

import type { CalendarDef, CalendarEra, CalendarMonth, DateValue, DB } from './types'

export const GREGORIAN = 'gregorian'
export const MAX_MONTHS = 40
export const MAX_ERAS = 12
export const MAX_MONTH_DAYS = 400
const DAYS_PER_GREG_YEAR = 365.2425

// ── Gregorian day numbers ─────────────────────────────────────────────────────

/** Days since 1970-01-01 of a proleptic Gregorian date (astronomical years;
 *  Hinnant's days_from_civil). */
export function gregorianToDays(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y
  const era = Math.floor(yy / 400)
  const yoe = yy - era * 400
  const mp = (m + 9) % 12
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

/** Inverse of gregorianToDays. */
export function daysToGregorian(z: number): { year: number; month: number; day: number } {
  const zz = z + 719468
  const era = Math.floor(zz / 146097)
  const doe = zz - era * 146097
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365
  )
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp < 10 ? mp + 3 : mp - 9
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day }
}

export function gregorianMonthDays(y: number, m: number): number {
  if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
}

/** The shared axis value of a Gregorian day — exactly calendarMath's
 *  Gregorian toOrdinal at day precision, so the same day in two calendars
 *  lands on the same point. */
export function axisOfDays(z: number): number {
  const g = daysToGregorian(z)
  return g.year + (g.month - 1) / 12 + (g.day - 1) / 372
}

/** Inverse of axisOfDays (any axis value → the day it falls on). */
export function daysOfAxis(o: number): number {
  const y = Math.floor(o)
  const f = (o - y) * 12
  const m = Math.min(12, Math.max(1, Math.floor(f + 1e-9) + 1))
  const d = Math.min(
    gregorianMonthDays(y, m),
    Math.max(1, Math.floor((f - (m - 1)) * 31 + 1e-6) + 1)
  )
  return gregorianToDays(y, m, d)
}

// ── One calendar's structure ──────────────────────────────────────────────────

const floorDiv = (a: number, b: number): number => Math.floor(a / b)
const mod = (a: number, b: number): number => ((a % b) + b) % b

/** Days in a common (non-leap) year. */
export function baseYearDays(cal: CalendarDef): number {
  let n = 0
  for (const m of cal.months) n += m.days
  return n
}

export function isLeapYear(cal: CalendarDef, year: number): boolean {
  return !!cal.leap && mod(year, cal.leap.every) === 0
}

export function yearDays(cal: CalendarDef, year: number): number {
  return baseYearDays(cal) + (isLeapYear(cal, year) ? (cal.leap as { days: number }).days : 0)
}

export function monthDays(cal: CalendarDef, year: number, month: number): number {
  const m = cal.months[month - 1]
  if (!m) return 0
  const extra =
    cal.leap && cal.leap.month === month - 1 && isLeapYear(cal, year) ? cal.leap.days : 0
  return m.days + extra
}

/** Mean year length in days (leap rule included). */
export function meanYearDays(cal: CalendarDef): number {
  return baseYearDays(cal) + (cal.leap ? cal.leap.days / cal.leap.every : 0)
}

/** Days from the start of year 1 to the start of `year` (negative before it). */
export function daysBeforeYear(cal: CalendarDef, year: number): number {
  const leaps = cal.leap ? floorDiv(year - 1, cal.leap.every) * cal.leap.days : 0
  return (year - 1) * baseYearDays(cal) + leaps
}

/** Absolute day number of year 1, month 1, day 1. */
export function epochDays(cal: CalendarDef): number {
  const a = cal.anchor
  return gregorianToDays(a.gYear, a.gMonth, a.gDay) - daysBeforeYear(cal, a.year)
}

/** A calendar date → absolute day (missing month/day = the first). */
export function calendarToDays(
  cal: CalendarDef,
  year: number,
  month: number | null = null,
  day: number | null = null
): number {
  let n = epochDays(cal) + daysBeforeYear(cal, year)
  const mm = month ? Math.min(cal.months.length, Math.max(1, Math.round(month))) : 1
  for (let i = 1; i < mm; i++) n += monthDays(cal, year, i)
  if (month && day) n += Math.min(monthDays(cal, year, mm), Math.max(1, Math.round(day))) - 1
  return n
}

/** Absolute day → { year, month, day } in this calendar. */
export function daysToCalendar(
  cal: CalendarDef,
  z: number
): { year: number; month: number; day: number } {
  const n = z - epochDays(cal)
  const mean = meanYearDays(cal) || 1
  let year = Math.floor(n / mean) + 1
  while (daysBeforeYear(cal, year) > n) year--
  while (daysBeforeYear(cal, year + 1) <= n) year++
  let rest = n - daysBeforeYear(cal, year)
  let month = 1
  while (month < cal.months.length && rest >= monthDays(cal, year, month)) {
    rest -= monthDays(cal, year, month)
    month++
  }
  return { year, month, day: rest + 1 }
}

// ── DateValue ↔ axis ──────────────────────────────────────────────────────────

/** Where a DateValue in this calendar sits on the shared axis (start of its
 *  year / month / day, per its precision). */
export function calendarOrdinal(cal: CalendarDef, date: DateValue): number | null {
  if (!date || date.year == null || !Number.isFinite(date.year)) return null
  const month = date.precision !== 'year' && date.month ? date.month : null
  const day = date.precision === 'day' && month && date.day ? date.day : null
  return axisOfDays(calendarToDays(cal, date.year, month, day))
}

/** The span [startDay, endDay) a DateValue covers in its own calendar. */
function spanOf(cal: CalendarDef, date: DateValue): [number, number] {
  const y = date.year as number
  if (date.precision === 'day' && date.month && date.day) {
    const s = calendarToDays(cal, y, date.month, date.day)
    return [s, s + 1]
  }
  if (date.precision !== 'year' && date.month) {
    const s = calendarToDays(cal, y, date.month)
    return [s, s + Math.max(1, monthDays(cal, y, date.month))]
  }
  const s = calendarToDays(cal, y)
  return [s, s + Math.max(1, yearDays(cal, y))]
}

function gregSpan(date: DateValue): [number, number] {
  const y = date.year as number
  if (date.precision === 'day' && date.month && date.day) {
    const s = gregorianToDays(y, date.month, Math.min(gregorianMonthDays(y, date.month), date.day))
    return [s, s + 1]
  }
  if (date.precision !== 'year' && date.month) {
    const s = gregorianToDays(y, date.month, 1)
    return [s, s + gregorianMonthDays(y, date.month)]
  }
  const s = gregorianToDays(y, 1, 1)
  return [s, gregorianToDays(y + 1, 1, 1)]
}

/**
 * Convert a date between calendars (null `from`/`to` def = Gregorian). The
 * precision is kept; a coarse date converts through the MIDDLE of its span, so
 * "the year 1950" lands in the custom year that overlaps it most.
 */
export function convertDate(
  date: DateValue,
  from: CalendarDef | null,
  to: CalendarDef | null
): DateValue {
  if (date.year == null) return { ...date, calendar: to ? to.key : GREGORIAN }
  const [s, e] = from ? spanOf(from, date) : gregSpan(date)
  const mid = date.precision === 'day' ? s : Math.floor((s + e - 1) / 2)
  const c = to ? daysToCalendar(to, mid) : daysToGregorian(mid)
  if (!to && c.year === 0 && date.precision === 'year') {
    // Gregorian has no stored year 0 (calendarMath.yearDate rejects it).
    c.year = mid < gregorianToDays(0, 7, 2) ? -1 : 1
  }
  return {
    year: c.year,
    month: date.precision === 'year' ? null : c.month,
    day: date.precision === 'day' ? c.day : null,
    precision: date.precision,
    calendar: to ? to.key : GREGORIAN
  }
}

/** Whole years elapsed from `a` to `b`, counted in this calendar (null def =
 *  Gregorian). Birthdays not yet reached that year don't count. */
export function elapsedYears(
  cal: CalendarDef | null,
  a: DateValue,
  b: DateValue,
  lookup: (key: string) => CalendarDef | null = () => null
): number | null {
  if (a?.year == null || b?.year == null) return null
  const own = cal ? cal.key : GREGORIAN
  const into = (d: DateValue): DateValue =>
    d.calendar === own
      ? d
      : convertDate(d, d.calendar === GREGORIAN ? null : lookup(d.calendar), cal)
  const ca = into(a)
  const cb = into(b)
  let n = (cb.year as number) - (ca.year as number)
  if (ca.precision !== 'year' && cb.precision !== 'year' && ca.month && cb.month) {
    const am = ca.month * 100 + (ca.precision === 'day' ? ca.day || 0 : 0)
    const bm = cb.month * 100 + (cb.precision === 'day' ? cb.day || 0 : 0)
    if (bm < am) n -= n > 0 ? 1 : 0
  }
  return n
}

// ── Eras ──────────────────────────────────────────────────────────────────────

/** Which era a continuous year reads in, and its number there. Forward eras
 *  win (the latest that has begun); before them, the nearest backward era
 *  counts down; with no eras (or none matching) the plain number. */
export function eraOf(cal: CalendarDef, year: number): { era: CalendarEra | null; n: number } {
  let best: CalendarEra | null = null
  for (const e of cal.eras) {
    if (!e.backward && e.start <= year && (!best || e.start > best.start)) best = e
  }
  if (best) return { era: best, n: year - best.start + 1 }
  let back: CalendarEra | null = null
  for (const e of cal.eras) {
    if (e.backward && e.start >= year && (!back || e.start < back.start)) back = e
  }
  if (back) return { era: back, n: back.start - year + 1 }
  return { era: null, n: year }
}

/** An era-relative number back to the continuous year. */
export function yearFromEra(cal: CalendarDef, eraId: string | null, n: number): number {
  const e = eraId ? cal.eras.find((x) => x.id === eraId) : null
  if (!e) return n
  return e.backward ? e.start - n + 1 : e.start + n - 1
}

// ── Formatting ────────────────────────────────────────────────────────────────

/** "304 TA" / "12 BL" / "304". */
export function formatCalendarYear(cal: CalendarDef, year: number): string {
  const { era, n } = eraOf(cal, year)
  return era && era.label ? `${n} ${era.label}` : String(n)
}

const pad2 = (n: number): string => String(n).padStart(2, '0')

/** A date in its calendar's display format, honouring the precision. */
export function formatCalendarDate(cal: CalendarDef, date: DateValue): string {
  if (!date || date.year == null) return ''
  const y = formatCalendarYear(cal, date.year)
  const m = date.precision !== 'year' && date.month ? date.month : null
  const d = date.precision === 'day' && m && date.day ? date.day : null
  if (!m) return y
  const numeric = cal.format.monthStyle === 'number'
  const name = cal.months[m - 1]?.name || String(m)
  const order = cal.format.order
  if (numeric) {
    if (order === 'ymd') return d ? `${y} · ${pad2(m)}-${pad2(d)}` : `${y} · ${pad2(m)}`
    if (!d) return `${pad2(m)}/${y}`
    return order === 'mdy' ? `${pad2(m)}/${pad2(d)}/${y}` : `${pad2(d)}/${pad2(m)}/${y}`
  }
  if (order === 'ymd') return d ? `${y}, ${name} ${d}` : `${y}, ${name}`
  if (order === 'mdy') return d ? `${name} ${d}, ${y}` : `${name} ${y}`
  return d ? `${d} ${name} ${y}` : `${name} ${y}`
}

// ── Sanitizing ────────────────────────────────────────────────────────────────

const str = (v: unknown, max: number): string =>
  v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, max)
const int = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt
}
const YEAR_LIMIT = 1_000_000

function cleanMonths(raw: unknown, fallback: CalendarMonth[]): CalendarMonth[] {
  if (!Array.isArray(raw)) return fallback
  const out: CalendarMonth[] = []
  for (const r of raw.slice(0, MAX_MONTHS)) {
    if (!r || typeof r !== 'object') continue
    const o = r as Partial<CalendarMonth>
    const m: CalendarMonth = {
      name: str(o.name, 32) || `${out.length + 1}`,
      days: int(o.days, 1, MAX_MONTH_DAYS, 30)
    }
    if (o.intercalary) m.intercalary = true
    out.push(m)
  }
  return out.length ? out : fallback
}

function cleanEras(raw: unknown, fallback: CalendarEra[], uuid: () => string): CalendarEra[] {
  if (!Array.isArray(raw)) return fallback
  const out: CalendarEra[] = []
  const seen = new Set<string>()
  for (const r of raw.slice(0, MAX_ERAS)) {
    if (!r || typeof r !== 'object') continue
    const o = r as Partial<CalendarEra>
    let id = str(o.id, 64)
    if (!id || seen.has(id)) id = uuid()
    seen.add(id)
    out.push({
      id,
      label: str(o.label, 12),
      name: str(o.name, 40),
      start: int(o.start, -YEAR_LIMIT, YEAR_LIMIT, 1),
      backward: !!o.backward
    })
  }
  return out
}

let fallbackSeq = 0
const localId = (): string => `era-${Date.now().toString(36)}-${(fallbackSeq++).toString(36)}`

/**
 * Apply a raw patch onto a calendar (in place), sanitizing every field. Keys
 * absent from the patch keep their value. Throws only for a calendar that
 * can't exist (no days at all).
 */
export function applyCalendarPatch(
  cal: CalendarDef,
  raw: Record<string, unknown>,
  uuid: () => string = localId
): CalendarDef {
  const p = raw || {}
  if ('name' in p) cal.name = str(p.name, 60) || cal.name || 'Calendar'
  if ('units' in p && p.units && typeof p.units === 'object') {
    const u = p.units as Record<string, unknown>
    cal.units = {
      year: str(u.year, 24) || cal.units?.year || 'year',
      month: str(u.month, 24) || cal.units?.month || 'month',
      day: str(u.day, 24) || cal.units?.day || 'day'
    }
  }
  if ('months' in p) cal.months = cleanMonths(p.months, cal.months)
  if ('leap' in p) {
    const l = p.leap as Record<string, unknown> | null
    cal.leap =
      l && typeof l === 'object' && Number(l.every) >= 1 && Number(l.days) >= 1
        ? {
            every: int(l.every, 1, 10000, 4),
            month: int(l.month, 0, Math.max(0, cal.months.length - 1), 0),
            days: int(l.days, 1, 60, 1)
          }
        : null
  }
  if (cal.leap) cal.leap.month = Math.min(cal.leap.month, Math.max(0, cal.months.length - 1))
  if ('eras' in p) cal.eras = cleanEras(p.eras, cal.eras, uuid)
  if ('anchor' in p && p.anchor && typeof p.anchor === 'object') {
    const a = p.anchor as Record<string, unknown>
    const gYear = int(a.gYear, -YEAR_LIMIT, YEAR_LIMIT, 1)
    const gMonth = int(a.gMonth, 1, 12, 1)
    cal.anchor = {
      year: int(a.year, -YEAR_LIMIT, YEAR_LIMIT, 1),
      gYear,
      gMonth,
      gDay: int(a.gDay, 1, gregorianMonthDays(gYear, gMonth), 1)
    }
  }
  if ('format' in p && p.format && typeof p.format === 'object') {
    const f = p.format as Record<string, unknown>
    cal.format = {
      order: f.order === 'mdy' || f.order === 'ymd' ? f.order : 'dmy',
      monthStyle: f.monthStyle === 'number' ? 'number' : 'name'
    }
  }
  if ('today' in p) {
    const t = p.today as Record<string, unknown> | null
    if (t && typeof t === 'object' && t.year != null && Number.isFinite(Number(t.year))) {
      const year = int(t.year, -YEAR_LIMIT, YEAR_LIMIT, 1)
      const month = t.month ? int(t.month, 1, cal.months.length, 1) : null
      const day = month && t.day ? int(t.day, 1, monthDays(cal, year, month) || 1, 1) : null
      cal.today = { year, month, day }
    } else cal.today = null
  }
  if ('color' in p) cal.color = /^#[0-9a-f]{6}$/i.test(String(p.color)) ? String(p.color) : ''
  if ('preset' in p) cal.preset = str(p.preset, 32)
  if (baseYearDays(cal) < 1) throw new Error('A calendar needs at least one day')
  return cal
}

/** A fresh calendar with sane defaults (12 × 30, no eras, year 1 = 1 Jan 1). */
export function blankCalendar(
  id: string,
  projectId: string,
  key: string,
  now: string
): CalendarDef {
  return {
    id,
    project_id: projectId,
    key,
    name: 'Calendar',
    units: { year: 'year', month: 'month', day: 'day' },
    months: Array.from({ length: 12 }, (_, i) => ({ name: String(i + 1), days: 30 })),
    leap: null,
    eras: [],
    anchor: { year: 1, gYear: 1, gMonth: 1, gDay: 1 },
    format: { order: 'dmy', monthStyle: 'name' },
    today: null,
    color: '',
    preset: '',
    created_at: now,
    updated_at: now
  }
}

// ── Presets (original names; month/unit names localized by the UI) ───────────

export interface CalendarPreset {
  id: string
  /** Default English data — the UI passes localized names over these. */
  name: string
  units: { year: string; month: string; day: string }
  months: CalendarMonth[]
  leap: CalendarDef['leap']
  eras: Array<Omit<CalendarEra, 'id'>>
  anchor: CalendarDef['anchor']
  format: CalendarDef['format']
  today: CalendarDef['today']
}

const named = (names: string[], days: number): CalendarMonth[] =>
  names.map((name) => ({ name, days }))

export const CALENDAR_PRESETS: CalendarPreset[] = [
  {
    // A 360-day fantasy year: twelve moons of thirty days.
    id: 'twelve-moons',
    name: 'Twelve-Moon Reckoning',
    units: { year: 'year', month: 'moon', day: 'day' },
    months: named(
      [
        'Deepfrost',
        'Thawing',
        'Seedtide',
        'Rainmoon',
        'Blossom',
        'Highsun',
        'Haymoon',
        'Harvest',
        'Mistfall',
        'Leafdrop',
        'Embermoon',
        'Longnight'
      ],
      30
    ),
    leap: null,
    eras: [
      { label: 'AF', name: 'After the Founding', start: 1, backward: false },
      { label: 'BF', name: 'Before the Founding', start: 0, backward: true }
    ],
    anchor: { year: 1, gYear: 1, gMonth: 1, gDay: 1 },
    format: { order: 'dmy', monthStyle: 'name' },
    today: { year: 1204, month: 6, day: 14 }
  },
  {
    // Thirteen 28-night moons + one Still Day (two in a leap year) = 365.
    id: 'thirteen-tides',
    name: 'Thirteen Tides',
    units: { year: 'year', month: 'tide', day: 'night' },
    months: [
      ...named(
        [
          'Wolf Tide',
          'Snow Tide',
          'Hollow Tide',
          'Seed Tide',
          'Hare Tide',
          'Bloom Tide',
          'Honey Tide'
        ],
        28
      ),
      ...named(
        ['Hay Tide', 'Grain Tide', 'Fruit Tide', 'Hunter Tide', 'Frost Tide', 'Cold Tide'],
        28
      ),
      { name: 'Still Day', days: 1, intercalary: true }
    ],
    leap: { every: 4, month: 13, days: 1 },
    eras: [],
    anchor: { year: 1, gYear: 1, gMonth: 1, gDay: 1 },
    format: { order: 'dmy', monthStyle: 'name' },
    today: null
  },
  {
    // 12 × 30 + 5 festival days outside the months (a leap Midyear every 4).
    id: 'hearth-reckoning',
    name: 'Hearth Reckoning',
    units: { year: 'year', month: 'month', day: 'day' },
    months: [
      { name: 'Firstyule', days: 1, intercalary: true },
      ...named(['Morrowfrost', 'Sleetmonth', 'Greening', 'Sowing', 'Brightleaf', 'Fairing'], 30),
      { name: 'Midyear Days', days: 3, intercalary: true },
      ...named(['Haysel', 'Sheafing', 'Applefall', 'Smokemonth', 'Gloaming', 'Hearthfast'], 30),
      { name: 'Lastyule', days: 1, intercalary: true }
    ],
    leap: { every: 4, month: 7, days: 1 },
    eras: [{ label: 'HR', name: 'Hearth Reckoning', start: 1, backward: false }],
    anchor: { year: 1, gYear: 1, gMonth: 1, gDay: 1 },
    format: { order: 'dmy', monthStyle: 'name' },
    today: null
  },
  {
    // Sci-fi: a 400-rotation standard cycle in ten phases; AL / BL eras.
    id: 'standard-cycle',
    name: 'Standard Cycle',
    units: { year: 'cycle', month: 'phase', day: 'rotation' },
    months: named(
      ['Ignis', 'Aqua', 'Terra', 'Ventus', 'Lux', 'Umbra', 'Ferrum', 'Vitrum', 'Sal', 'Nox'],
      40
    ),
    leap: null,
    eras: [
      { label: 'AL', name: 'After Landfall', start: 1, backward: false },
      { label: 'BL', name: 'Before Landfall', start: 0, backward: true }
    ],
    anchor: { year: 1, gYear: 2240, gMonth: 1, gDay: 1 },
    format: { order: 'ymd', monthStyle: 'number' },
    today: { year: 212, month: 3, day: 17 }
  }
]

export interface PresetNames {
  name?: string
  units?: { year?: string; month?: string; day?: string }
  months?: string[]
  eras?: Array<{ label?: string; name?: string }>
}

/** A preset as a calendar patch (localized names laid over the English data). */
export function presetPatch(presetId: string, names: PresetNames = {}): Record<string, unknown> {
  const p = CALENDAR_PRESETS.find((x) => x.id === presetId)
  if (!p) throw new Error('Unknown calendar preset')
  return {
    preset: p.id,
    name: names.name || p.name,
    units: {
      ...p.units,
      ...Object.fromEntries(Object.entries(names.units || {}).filter(([, v]) => v))
    },
    months: p.months.map((m, i) => ({ ...m, name: names.months?.[i] || m.name })),
    leap: p.leap ? { ...p.leap } : null,
    eras: p.eras.map((e, i) => ({
      ...e,
      label: names.eras?.[i]?.label || e.label,
      name: names.eras?.[i]?.name || e.name
    })),
    anchor: { ...p.anchor },
    format: { ...p.format },
    today: p.today ? { ...p.today } : null
  }
}

// ── The almanac (editor preview) ──────────────────────────────────────────────

export interface AlmanacSegment {
  index: number
  name: string
  days: number
  /** Day-of-year the segment starts on (0-based). */
  start: number
  intercalary: boolean
  leap: number
}

/** The year's months laid end to end — the editor's wheel/strip. */
export function almanac(
  cal: CalendarDef,
  year: number
): { total: number; segments: AlmanacSegment[] } {
  const segments: AlmanacSegment[] = []
  let start = 0
  cal.months.forEach((m, i) => {
    const days = monthDays(cal, year, i + 1)
    segments.push({
      index: i + 1,
      name: m.name,
      days,
      start,
      intercalary: !!m.intercalary,
      leap: days - m.days
    })
    start += days
  })
  return { total: start, segments }
}

// ── The axis (Timeline gutter, Time slider) ───────────────────────────────────

const NICE = [
  1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000
]

/** Axis length of one of this calendar's years, in shared-axis (Gregorian) years. */
export function axisYearLength(cal: CalendarDef): number {
  return meanYearDays(cal) / DAYS_PER_GREG_YEAR
}

/** The calendar year containing an axis point. */
export function yearAtAxis(cal: CalendarDef, o: number): number {
  return daysToCalendar(cal, daysOfAxis(o)).year
}

/**
 * Year ticks between two axis points for a labelled axis: `ords` (axis
 * positions of each tick year's first day), `labels`, `years` and `parity`
 * (alternating band shading). The step is the first nice number whose ticks
 * stand ≥ `minPx` apart at `pxPerYear`; ticks follow each era's own numbering
 * (10 BL, 20 BL … 1 AL, 10 AL), with an era's first year always marked.
 */
export function axisTicks(
  cal: CalendarDef,
  o0: number,
  o1: number,
  pxPerYear: number,
  minPx = 46
): { step: number; ords: number[]; labels: string[]; years: number[]; parity: number[] } {
  const len = axisYearLength(cal)
  const step = NICE.find((s) => s * len * pxPerYear >= minPx) || NICE[NICE.length - 1]
  const y0 = yearAtAxis(cal, Math.min(o0, o1)) - step
  const y1 = yearAtAxis(cal, Math.max(o0, o1)) + step
  const years = new Set<number>()
  // Walk the era segments overlapping [y0, y1] and take each one's multiples.
  const cuts = new Set<number>([y0, y1 + 1])
  for (const e of cal.eras) {
    const b = e.backward ? e.start + 1 : e.start
    if (b > y0 && b <= y1) cuts.add(b)
  }
  const bounds = [...cuts].sort((a, b) => a - b)
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i]
    const b = bounds[i + 1] - 1
    if (b < a) continue
    const ea = eraOf(cal, a)
    if (ea.era && i > 0) years.add(a) // an era begins (forward) / ends (backward)
    // era number n = k·year + c (k = ±1); collect years where n % step === 0
    const k = ea.era?.backward ? -1 : 1
    const c = ea.n - k * a
    const nA = k * a + c
    const nB = k * b + c
    const lo = Math.min(nA, nB)
    const hi = Math.max(nA, nB)
    for (let n = Math.ceil(lo / step) * step; n <= hi; n += step) {
      if (n === 0 && ea.era) continue
      years.add(k * (n - c))
    }
    if (years.size > 600) break
  }
  const sorted = [...years].sort((a, b) => a - b)
  const ords: number[] = []
  const labels: string[] = []
  const ys: number[] = []
  const parity: number[] = []
  let prev = -Infinity
  for (const y of sorted) {
    const o = axisOfDays(calendarToDays(cal, y))
    if (o - prev < step * len * 0.45) continue // an era start crowding a multiple
    prev = o
    ords.push(o)
    labels.push(formatCalendarYear(cal, y))
    ys.push(y)
    parity.push(mod(Math.round(eraOf(cal, y).n / step), 2))
  }
  return { step, ords, labels, years: ys, parity }
}

/** A short year label for any axis point ("304 TA"). */
export function axisYearLabel(cal: CalendarDef, o: number): string {
  return formatCalendarYear(cal, yearAtAxis(cal, o))
}

// ── Project-wide date walks (calendars:usage / calendars:delete convert) ─────

const NOT_PROJECT_TABLES = new Set([
  'users',
  'sessions',
  'projects',
  'activeProjectId',
  'settings',
  'globalSettings',
  'billing',
  'calendars'
])

function isDateValue(o: Record<string, unknown>): boolean {
  return 'precision' in o && 'calendar' in o && 'year' in o
}

/** Visit every DateValue stored in a project's rows (any table, any depth —
 *  trait values, timeframes, eras, events, anomalies, media…). `fn` returns a
 *  replacement or undefined to keep the date. */
export function walkProjectDates(
  db: DB,
  pid: string,
  fn: (d: DateValue) => DateValue | undefined
): void {
  const personIds = new Set<string>()
  for (const p of Object.values(db.persons || {})) if (p.project_id === pid) personIds.add(p.id)
  const visit = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || depth > 12) return
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const v = node[i]
        if (v && typeof v === 'object' && !Array.isArray(v) && isDateValue(v)) {
          const next = fn(v as DateValue)
          if (next) node[i] = next
        } else visit(v, depth + 1)
      }
      return
    }
    const obj = node as Record<string, unknown>
    for (const k of Object.keys(obj)) {
      const v = obj[k]
      if (!v || typeof v !== 'object') continue
      if (!Array.isArray(v) && isDateValue(v as Record<string, unknown>)) {
        const next = fn(v as DateValue)
        if (next) obj[k] = next
      } else visit(v, depth + 1)
    }
  }
  for (const [table, rows] of Object.entries(db as unknown as Record<string, unknown>)) {
    if (NOT_PROJECT_TABLES.has(table) || !rows || typeof rows !== 'object') continue
    for (const row of Object.values(rows as Record<string, unknown>)) {
      if (!row || typeof row !== 'object') continue
      const r = row as Record<string, unknown>
      const mine =
        r.project_id === pid || (table === 'field_values' && personIds.has(String(r.person_id)))
      if (mine) visit(r, 0)
    }
  }
}

/** How many stored dates are written in a calendar (by key). */
export function countCalendarDates(db: DB, pid: string, key: string): number {
  let n = 0
  walkProjectDates(db, pid, (d) => {
    if (d.calendar === key && d.year != null) n++
    return undefined
  })
  return n
}

/** Rewrite every date in calendar `from` into calendar `to` (null = Gregorian),
 *  in place. The absolute day is kept; precision too. Returns the count. */
export function convertProjectDates(
  db: DB,
  pid: string,
  from: CalendarDef,
  to: CalendarDef | null
): number {
  let n = 0
  walkProjectDates(db, pid, (d) => {
    if (d.calendar !== from.key) return undefined
    n++
    if (d.year == null) return { ...d, calendar: to ? to.key : GREGORIAN }
    return convertDate(d, from, to)
  })
  return n
}
