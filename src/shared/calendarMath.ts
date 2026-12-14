// Pure date math over DateValue — no store, DOM, or platform dependency.
// Gregorian is built in; custom calendars (src/shared/calendars.ts) are
// looked up by the DateValue's `calendar` key in a small registry the active
// project fills (`setCalendars` — the store, and dbCore before it sorts by
// date). Every entry point takes a calendar id so layout/sorting code never
// special-cases one: a custom date's ordinal lands on the same shared axis
// (Gregorian fractional years) as a Gregorian date of the same day.

import type { CalendarDef, DateValue } from './types'
import { calendarOrdinal, formatCalendarDate, GREGORIAN } from './calendars'

const registry = new Map<string, CalendarDef>()
let registryVersion = 0

/** Replace the known custom calendars (the active project's). */
export function setCalendars(defs: CalendarDef[] | null | undefined): void {
  registry.clear()
  for (const d of defs || []) if (d?.key) registry.set(d.key, d)
  registryVersion++
}

/** Bumped on every setCalendars — lets non-reactive caches notice. */
export function calendarsVersion(): number {
  return registryVersion
}

/** The custom calendar behind a key (null for Gregorian / unknown keys). */
export function getCalendar(key: string | null | undefined): CalendarDef | null {
  return key && key !== GREGORIAN ? registry.get(key) || null : null
}

/** True for Gregorian and every registered calendar — false means a value
 *  names a calendar that was deleted / never imported (shown as raw numbers). */
export function isKnownCalendar(key: string | null | undefined): boolean {
  return !key || key === GREGORIAN || registry.has(key)
}

/** Wrap a plain year (number or numeric string) as a year-precision Gregorian
 *  DateValue; null/blank/zero stays null. */
export function yearDate(year: number | string | null | undefined): DateValue | null {
  if (year == null || year === '') return null
  const y = Number(year)
  if (!Number.isFinite(y) || y === 0) return null
  return { year: y, month: null, day: null, precision: 'year', calendar: 'gregorian' }
}

function gregorianOrdinal(date: DateValue): number {
  const month = date.precision !== 'year' && date.month ? date.month : null
  const day = date.precision === 'day' && date.day ? date.day : null
  return (date.year as number) + (month ? (month - 1) / 12 : 0) + (day ? (day - 1) / 372 : 0)
}

/** Map a DateValue onto a single sortable axis measured in (fractional) years.
 *  A year-precision date maps exactly to its year; month/day precision adds a
 *  fraction so finer dates order correctly within the year. Unknown → null.
 *  A custom-calendar date maps to the axis point of its first day. A date
 *  whose OWN calendar is unknown falls back to its raw numbers; an explicitly
 *  requested unknown calendar is a programming error and throws. */
export function toOrdinal(date: DateValue | null | undefined, calendar?: string): number | null {
  const key = calendar ?? date?.calendar ?? GREGORIAN
  const cal = key === GREGORIAN ? null : registry.get(key) || null
  if (!cal && key !== GREGORIAN && calendar !== undefined) {
    throw new Error(`Unsupported calendar: ${calendar}`)
  }
  if (!date || date.year == null) return null
  return cal ? calendarOrdinal(cal, date) : gregorianOrdinal(date)
}

/** Human-readable form honouring the date's precision: "1950", "1950-06",
 *  "1950-06-12" — or the custom calendar's own format ("12 Haymoon 304 AF").
 *  Unknown → "". */
export function format(date: DateValue | null | undefined, calendar?: string): string {
  const key = calendar ?? date?.calendar ?? GREGORIAN
  const cal = key === GREGORIAN ? null : registry.get(key) || null
  if (!cal && key !== GREGORIAN && calendar !== undefined) {
    throw new Error(`Unsupported calendar: ${calendar}`)
  }
  if (!date || date.year == null) return ''
  if (cal) return formatCalendarDate(cal, date)
  const pad = (n: number): string => String(n).padStart(2, '0')
  if (date.precision === 'day' && date.month && date.day)
    return `${date.year}-${pad(date.month)}-${pad(date.day)}`
  if (date.precision !== 'year' && date.month) return `${date.year}-${pad(date.month)}`
  return String(date.year)
}

/** Elapsed time from `a` to `b` in (fractional) axis years; null when either
 *  side is unknown. Each date is read in its own calendar unless one is given. */
export function duration(
  a: DateValue | null | undefined,
  b: DateValue | null | undefined,
  calendar?: string
): number | null {
  const oa = toOrdinal(a, calendar)
  const ob = toOrdinal(b, calendar)
  if (oa == null || ob == null) return null
  return ob - oa
}
