// Small formatting helpers shared by every profile presentation
// (PersonModal's cinematic page and the ProfileScroll handscroll).

export interface DateValueLike {
  year?: number | null
  month?: number | null
  day?: number | null
  precision?: string | null
  calendar?: string | null
}

import { translate } from '../../i18n'
import { toOrdinal } from '../../../../shared/calendarMath'
import type { DateValue } from '../../../../shared/types'

/** How the store shows a date in the project's display calendar (custom
 *  calendars — store/calendarsSlice.js installs it). */
type DateDisplay = (dv: DateValueLike) => {
  text: string
  converted: boolean
  unknown: boolean
  value?: DateValueLike | null
  target?: string
}
let display: DateDisplay | null = null
export function setDateDisplay(fn: DateDisplay | null): void {
  display = fn
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Short month name in the active UI language (profile.months). */
function monthName(m: number): string {
  const names = translate('profile.months') as unknown
  return Array.isArray(names) && names[m - 1] ? String(names[m - 1]) : MONTHS[m - 1]
}

export function fmtDate(dv: DateValueLike | null | undefined): string {
  if (!dv || dv.year == null) return ''
  const custom = !!dv.calendar && dv.calendar !== 'gregorian'
  if (display && (custom || display(dv).converted)) {
    const d = display(dv)
    if (d.unknown) return `${d.text} (?)`
    // Shown in Gregorian: the localized form below; else the calendar's own.
    if (d.target === 'gregorian' && d.value) return gregorianText(d.value)
    return d.text
  }
  return gregorianText(dv)
}

function gregorianText(dv: DateValueLike): string {
  if (dv.year == null) return ''
  const m = dv.month
  if (dv.precision === 'day' && m && dv.day) {
    return translate('profile.dateDay', { d: dv.day, m: monthName(m), mn: m, y: dv.year }) as string
  }
  if ((dv.precision === 'day' || dv.precision === 'month') && m)
    return translate('profile.dateMonth', { m: monthName(m), mn: m, y: dv.year }) as string
  return String(dv.year)
}

export function dateOrd(dv: DateValueLike | null | undefined): number | null {
  if (!dv || dv.year == null) return null
  if (dv.calendar && dv.calendar !== 'gregorian') return toOrdinal(dv as DateValue)
  return dv.year + ((dv.month || 1) - 1) / 12 + ((dv.day || 1) - 1) / 372
}

export function initialsOf(name: string | null | undefined): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return (parts[0] || '?').substring(0, 2).toUpperCase()
}
