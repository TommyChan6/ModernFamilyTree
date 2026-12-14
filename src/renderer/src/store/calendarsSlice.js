// Custom calendars — the store's slice (shared/calendars.ts + calendarMath's
// registry). Kept beside the main store and spread into it so index.js only
// holds the hook lines. The registry calendarMath reads (toOrdinal / format)
// is NOT reactive, so every change goes through `adoptCalendars`, which
// refills it and bumps `calendarsRev` — formatters that must re-run read it.
import { ref, computed } from 'vue'
import { setCalendars, format, toOrdinal } from '../../../shared/calendarMath'
import { setDateDisplay } from '../components/profile/profileFormat'
import { setYearDisplay } from '../lib/yearText'
import {
  axisTicks,
  axisYearLabel,
  axisYearLength,
  convertDate,
  elapsedYears,
  formatCalendarDate,
  formatCalendarYear
} from '../../../shared/calendars'

/**
 * @param {object} deps
 * @param {object} deps.api
 * @param {Function} deps.adoptRows
 * @param {import('vue').Ref<any[]>} deps.persons
 */
export function createCalendarsSlice({ api, adoptRows, persons }) {
  const plain = (v) => JSON.parse(JSON.stringify(v))
  const calendars = ref([])
  /** The project's display calendar key ('gregorian' or a calendar key). */
  const displayCalendarKey = ref('gregorian')
  const calendarsRev = ref(0)

  const calendarByKey = computed(() => new Map(calendars.value.map((c) => [c.key, c])))
  /** The display CalendarDef, or null for Gregorian (incl. a key that's gone). */
  const displayCalendar = computed(() => calendarByKey.value.get(displayCalendarKey.value) || null)

  /** Adopt the server's list and refill calendarMath's registry. When a
   *  calendar's shape changed, people dated in it get a fresh persons array
   *  so every layout re-reads their ordinals. */
  function adoptCalendars(list) {
    const before = new Map(calendars.value.map((c) => [c.key, c.updated_at]))
    adoptRows(calendars, list || [])
    setCalendars(calendars.value)
    calendarsRev.value++
    const changed = new Set(
      calendars.value
        .filter((c) => before.has(c.key) && before.get(c.key) !== c.updated_at)
        .map((c) => c.key)
    )
    for (const k of before.keys()) if (!calendarByKey.value.has(k)) changed.add(k)
    if (
      changed.size &&
      persons.value.some((p) => changed.has(p.birth?.calendar) || changed.has(p.death?.calendar))
    ) {
      persons.value = persons.value.slice()
    }
  }

  async function refreshCalendars() {
    const [res, settings] = await Promise.all([
      api.invoke('calendars:getAll'),
      api.invoke('settings:getAll')
    ])
    // A backend without calendars (hosted, for now) = Gregorian only.
    adoptCalendars(res.success ? res.data : [])
    // Undo/redo of a delete also restores / resets the display setting.
    if (settings?.success) adoptDisplayKey(settings.data?.calendar)
    return res
  }
  function adoptDisplayKey(k) {
    const next = typeof k === 'string' && k ? k : 'gregorian'
    if (next === displayCalendarKey.value) return
    displayCalendarKey.value = next
    calendarsRev.value++
  }

  /** loadAll hook: the list (already fetched) + the project's settings. */
  function loadCalendars(res, saved) {
    adoptCalendars(res?.success ? res.data : [])
    const k = saved?.calendar
    displayCalendarKey.value = typeof k === 'string' && k ? k : 'gregorian'
  }

  /** Create (no id; `preset` + localized `names` allowed) or update. */
  async function saveCalendar(data) {
    const res = await api.invoke('calendars:save', plain(data))
    if (res.success) adoptCalendars(res.data.calendars)
    return res
  }

  async function calendarUsage(id) {
    return api.invoke('calendars:usage', { id })
  }

  /** Delete; `convertTo` ('gregorian' | key) rewrites dates still using it. */
  async function deleteCalendar(id, convertTo) {
    const res = await api.invoke('calendars:delete', convertTo ? { id, convertTo } : { id })
    if (res.success) {
      adoptCalendars(res.data.calendars)
      // the server reset the display setting if it named this calendar
      if (res.data.display) adoptDisplayKey(res.data.display)
    }
    return res
  }

  function setDisplayCalendar(key) {
    displayCalendarKey.value = key || 'gregorian'
    calendarsRev.value++
    api.invoke('settings:set', { key: 'calendar', value: displayCalendarKey.value })
  }

  // ── Reactive formatting helpers (read calendarsRev so they re-run) ─────────

  /** A date in its own calendar ("12 Haymoon 304 AF" / "1950-06-12"). */
  function formatDateValue(dv) {
    void calendarsRev.value
    return format(dv)
  }

  /** A date shown in the display calendar (converted when it's in another
   *  one); `{ text, native, converted, unknown }`. */
  function displayDate(dv) {
    void calendarsRev.value
    if (!dv || dv.year == null) return { text: '', native: '', converted: false, unknown: false }
    const own = dv.calendar || 'gregorian'
    const unknown = own !== 'gregorian' && !calendarByKey.value.has(own)
    const native = format(dv)
    const target = displayCalendar.value
    const targetKey = target ? target.key : 'gregorian'
    if (unknown || own === targetKey) {
      return { text: native, native, converted: false, unknown, value: dv, target: own }
    }
    const from = own === 'gregorian' ? null : calendarByKey.value.get(own)
    const conv = convertDate(dv, from, target)
    const text = target ? formatCalendarDate(target, conv) : format(conv)
    return { text, native, converted: true, unknown, value: conv, target: targetKey }
  }

  /** Whole years between two dates, counted in the display calendar. */
  function yearsBetween(a, b) {
    void calendarsRev.value
    return elapsedYears(displayCalendar.value, a, b, (k) => calendarByKey.value.get(k) || null)
  }

  /** Just the YEAR of a date, in the display calendar ("304 AF" / "1950"). */
  function displayYear(dv) {
    void calendarsRev.value
    if (!dv || dv.year == null) return ''
    const own = dv.calendar || 'gregorian'
    const target = displayCalendar.value
    const from = own === 'gregorian' ? null : calendarByKey.value.get(own)
    if (own !== 'gregorian' && !from) return String(dv.year) // a calendar that's gone
    if (own === (target ? target.key : 'gregorian')) {
      return target ? formatCalendarYear(target, dv.year) : String(dv.year)
    }
    const conv = convertDate({ ...dv, month: null, day: null, precision: 'year' }, from, target)
    return target ? formatCalendarYear(target, conv.year) : String(conv.year)
  }

  /** An age measured on the shared axis (Gregorian years) in display years. */
  function displayAge(axisYears) {
    void calendarsRev.value
    const cal = displayCalendar.value
    if (!cal || axisYears == null) return axisYears
    return Math.max(0, Math.floor((axisYears + 0.5) / axisYearLength(cal)))
  }

  /** An axis value (shared ordinal) as a year label in the display calendar. */
  function axisLabel(ordinal) {
    void calendarsRev.value
    const cal = displayCalendar.value
    return cal ? axisYearLabel(cal, ordinal) : String(Math.floor(ordinal))
  }

  /** The axis labeller renderers take (null = plain Gregorian years). */
  const axisCalendar = computed(() => {
    void calendarsRev.value
    const cal = displayCalendar.value
    if (!cal) return null
    return {
      key: cal.key,
      rev: cal.updated_at,
      ticks: (o0, o1, px, minPx) => axisTicks(cal, o0, o1, px, minPx),
      label: (o) => axisYearLabel(cal, o)
    }
  })

  /** Shared ordinal of a DateValue (registry-aware, re-runs on calendar edits). */
  function ordinalOf(dv) {
    void calendarsRev.value
    return toOrdinal(dv)
  }

  // Profiles (profile/profileFormat.ts) show dates through the display calendar.
  setDateDisplay(displayDate)
  setYearDisplay(displayYear)

  // ── The calendar editor dialog ─────────────────────────────────────────────
  const calendarEditor = ref(null) // { focusId?, at } | null
  function openCalendars(opts = {}) {
    calendarEditor.value = { ...opts, at: Date.now() }
  }
  function closeCalendars() {
    calendarEditor.value = null
  }

  return {
    calendars,
    calendarsRev,
    calendarByKey,
    displayCalendarKey,
    displayCalendar,
    axisCalendar,
    refreshCalendars,
    loadCalendars,
    saveCalendar,
    calendarUsage,
    deleteCalendar,
    setDisplayCalendar,
    formatDateValue,
    displayDate,
    yearsBetween,
    displayYear,
    displayAge,
    axisLabel,
    ordinalOf,
    calendarEditor,
    openCalendars,
    closeCalendars
  }
}
