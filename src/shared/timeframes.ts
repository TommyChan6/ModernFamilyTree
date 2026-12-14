// Trait timeframes — pure "value as of year Y" math. No store, DOM or platform
// dependency (imports only types + calendarMath), so fields.ts, the shells and
// every renderer read the same rules.
//
// A trait whose def has `has_timeframe` holds a HISTORY: several FieldValue
// rows for one (person, trait), each with an optional `timeframe` { from, to }
// (open ends allowed; no timeframe at all = "always"). The rules:
//
//   • A row's span is [start of `from`'s period, end of `to`'s period) on the
//     calendarMath ordinal axis — a year-precision `to: 1886` covers all of
//     1886. A missing `from` reaches back forever, a missing `to` forward.
//   • valueAsOf(rows, y): among the rows whose span contains y, the LATEST
//     START wins (ties: the later row), so "apprentice 1880–1886, smith 1886–"
//     reads smith in 1886. No covering row = a gap → null ("—").
//   • currentEntry(rows) — what the SNAPSHOT columns, the graph label without
//     time travel, and every non-temporal reader use — is independent of the
//     scrubbed year: the row still in force at the open end of the history
//     (open-ended rows, latest start wins; "always" rows count), else the row
//     that ends LAST (ties: latest start, then the later row). Rows whose value
//     is null are placeholders and never win either rule.
//   • Two rows whose spans meet in the same period (`to: 1886`, `from: 1886`)
//     are a HANDOVER, not an overlap; anything beyond that is flagged.
//
// Lookups are O(log n): buildHistory() cuts the axis into pieces between every
// span boundary once per data change and stores each piece's winner, so a
// scrub is one binary search (and returns the piece, for caching labels).

import type { DateValue, FieldValue, Timeframe } from './types'
import { toOrdinal } from './calendarMath'

/** The minimum a history entry needs (FieldValue rows and form drafts both fit). */
export interface TimedEntry {
  id: string
  value: unknown
  timeframe: Timeframe | null
  created_at?: string
}

export interface Span {
  /** inclusive start (ordinal years); -Infinity = open */
  lo: number
  /** exclusive end; +Infinity = open */
  hi: number
}

// ── Date keys ────────────────────────────────────────────────────────────────

/** A DateValue's ordinal, or null when unknown / not on the shared axis
 *  (a calendar calendarMath can't place yet reads as an open end). */
export function dateKey(d: DateValue | null | undefined): number | null {
  if (!d || d.year == null) return null
  try {
    return toOrdinal(d)
  } catch {
    return null
  }
}

/** Length of one period at the date's precision, in ordinal years. */
function periodOf(d: DateValue): number {
  if (d.precision === 'day' && d.month && d.day) return 1 / 372
  if (d.precision !== 'year' && d.month) return 1 / 12
  return 1
}

/** The exclusive end of the period a DateValue names (1886 → 1887): the
 *  ordinal of the NEXT period in the date's own calendar (so a custom
 *  calendar's longer or shorter years/months land right on the shared axis),
 *  falling back to the Gregorian period length. */
export function dateEndKey(d: DateValue | null | undefined): number | null {
  const k = dateKey(d)
  if (k == null || !d) return null
  const next: DateValue =
    d.precision === 'day' && d.month && d.day
      ? { ...d, day: d.day + 1 }
      : d.precision !== 'year' && d.month
        ? { ...d, month: d.month + 1, day: null }
        : { ...d, year: (d.year as number) + 1, month: null, day: null, precision: 'year' }
  const nk = dateKey(next)
  return nk != null && nk > k && nk - k <= 50 * periodOf(d) ? nk : k + periodOf(d)
}

/** A timeframe's span on the ordinal axis (reversed ends are swapped). */
export function spanOf(tf: Timeframe | null | undefined): Span {
  const lo = dateKey(tf?.from) ?? -Infinity
  const hi = dateEndKey(tf?.to) ?? Infinity
  if (hi <= lo && Number.isFinite(lo) && Number.isFinite(hi)) {
    // to < from: read it the right way round (the editor also flags it).
    const lo2 = dateKey(tf?.to) as number
    const hi2 = dateEndKey(tf?.from) as number
    return { lo: lo2, hi: hi2 }
  }
  return { lo, hi }
}

export const hasValue = (e: { value: unknown }): boolean => e.value != null && e.value !== ''

// ── Ordering ─────────────────────────────────────────────────────────────────

/** Chronological order: start, then end, then creation. Open starts first. */
export function sortEntries<T extends TimedEntry>(rows: readonly T[]): T[] {
  const keyed = rows.map((r, i) => ({ r, i, s: spanOf(r.timeframe) }))
  keyed.sort(
    (a, b) =>
      a.s.lo - b.s.lo ||
      a.s.hi - b.s.hi ||
      (a.r.created_at && b.r.created_at && a.r.created_at !== b.r.created_at
        ? a.r.created_at < b.r.created_at
          ? -1
          : 1
        : a.i - b.i)
  )
  return keyed.map((k) => k.r)
}

const createdCmp = (a: TimedEntry, b: TimedEntry): number =>
  a.created_at && b.created_at && a.created_at !== b.created_at
    ? a.created_at < b.created_at
      ? -1
      : 1
    : 0

/** > 0 when `b` is more "current" than `a` (see the header). A total order,
 *  so a pairwise reduce picks the same row as currentEntry(). Equal rows
 *  compare 0 — callers then keep the LATER one, as the old last-wins scan did. */
export function compareCurrent(a: TimedEntry, b: TimedEntry): number {
  const va = hasValue(a)
  const vb = hasValue(b)
  if (va !== vb) return va ? -1 : 1
  const sa = spanOf(a.timeframe)
  const sb = spanOf(b.timeframe)
  const oa = sa.hi === Infinity
  const ob = sb.hi === Infinity
  if (oa !== ob) return oa ? -1 : 1
  if (oa) {
    if (sa.lo !== sb.lo) return sb.lo > sa.lo ? 1 : -1
  } else {
    if (sa.hi !== sb.hi) return sb.hi > sa.hi ? 1 : -1
    if (sa.lo !== sb.lo) return sb.lo > sa.lo ? 1 : -1
  }
  return -createdCmp(b, a) || 0
}

/** The row that stands for the trait "now" (snapshots, non-temporal readers).
 *  null for no rows. With only empty rows the last of them. */
export function currentEntry<T extends TimedEntry>(
  rows: readonly T[] | null | undefined
): T | null {
  if (!rows || rows.length === 0) return null
  let best = rows[0]
  for (let i = 1; i < rows.length; i++) if (compareCurrent(best, rows[i]) >= 0) best = rows[i]
  return best
}

export function currentValue(rows: readonly TimedEntry[] | null | undefined): unknown {
  const e = currentEntry(rows)
  return e && hasValue(e) ? e.value : null
}

/** Pairwise form for index Maps: keep whichever of two rows is more current. */
export function moreCurrent<T extends TimedEntry>(prev: T, next: T): T {
  return compareCurrent(prev, next) >= 0 ? next : prev
}

// ── Histories: piecewise-constant winners ───────────────────────────────────

export interface History<T extends TimedEntry = TimedEntry> {
  /** every row, chronological (sortEntries) */
  entries: T[]
  /** piece starts: cuts[0] = -Infinity; piece i = [cuts[i], cuts[i+1]) */
  cuts: number[]
  /** the winner of each piece (null = a gap) */
  win: (T | null)[]
  /** finite extent of the dated entries ([NaN, NaN] when nothing is dated) */
  min: number
  max: number
}

/** Cut the axis at every boundary and resolve each piece once. */
export function buildHistory<T extends TimedEntry>(rows: readonly T[]): History<T> {
  const entries = sortEntries(rows)
  const spans = entries.map((e) => spanOf(e.timeframe))
  const bounds = new Set<number>()
  let min = Infinity
  let max = -Infinity
  for (const s of spans) {
    if (Number.isFinite(s.lo)) {
      bounds.add(s.lo)
      min = Math.min(min, s.lo)
      max = Math.max(max, s.lo)
    }
    if (Number.isFinite(s.hi)) {
      bounds.add(s.hi)
      min = Math.min(min, s.hi)
      max = Math.max(max, s.hi)
    }
  }
  const cuts = [-Infinity, ...[...bounds].sort((a, b) => a - b)]
  const win: (T | null)[] = new Array(cuts.length)
  for (let i = 0; i < cuts.length; i++) {
    // A probe inside piece i (pieces are [cuts[i], cuts[i+1]) ).
    const a = cuts[i]
    const b = i + 1 < cuts.length ? cuts[i + 1] : Infinity
    const probe =
      a === -Infinity ? (b === Infinity ? 0 : b - 1) : b === Infinity ? a + 1 : (a + b) / 2
    let best: T | null = null
    let bestLo = -Infinity
    for (let j = 0; j < entries.length; j++) {
      const s = spans[j]
      if (!hasValue(entries[j]) || probe < s.lo || probe >= s.hi) continue
      // latest start wins; ties go to the later entry (sorted order)
      if (best == null || s.lo >= bestLo) {
        best = entries[j]
        bestLo = s.lo
      }
    }
    win[i] = best
  }
  // Merge neighbouring pieces with the same winner (fewer cuts, longer
  // validity for cached labels).
  const mc: number[] = [cuts[0]]
  const mw: (T | null)[] = [win[0]]
  for (let i = 1; i < cuts.length; i++) {
    if (win[i] === mw[mw.length - 1]) continue
    mc.push(cuts[i])
    mw.push(win[i])
  }
  return {
    entries,
    cuts: mc,
    win: mw,
    min: Number.isFinite(min) ? min : NaN,
    max: Number.isFinite(max) ? max : NaN
  }
}

/** Index of the piece holding `year` (binary search). */
function pieceAt(h: History, year: number): number {
  const c = h.cuts
  let lo = 0
  let hi = c.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (c[mid] <= year) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** The entry in force at `year` (null = a gap). */
export function entryAt<T extends TimedEntry>(h: History<T>, year: number): T | null {
  return h.win[pieceAt(h, year)] as T | null
}

/** entryAt + the span over which that answer holds (for caches). */
export function entryAtWithin<T extends TimedEntry>(
  h: History<T>,
  year: number
): { entry: T | null; lo: number; hi: number } {
  const i = pieceAt(h, year)
  return { entry: h.win[i] as T | null, lo: h.cuts[i], hi: h.cuts[i + 1] ?? Infinity }
}

/** The value in force at `year`: rows or a prebuilt History. null = gap. */
export function valueAsOf(rows: readonly TimedEntry[] | History, year: number): unknown {
  const h = Array.isArray(rows) ? buildHistory(rows as TimedEntry[]) : (rows as History)
  const e = entryAt(h, year)
  return e ? e.value : null
}

// ── Checks the editor shows ──────────────────────────────────────────────────

/** Pairs of entries whose spans overlap beyond a shared handover period. */
export function findOverlaps(rows: readonly TimedEntry[]): Array<[string, string]> {
  const list = sortEntries(rows).filter(hasValue)
  const out: Array<[string, string]> = []
  for (let i = 0; i < list.length; i++) {
    const a = spanOf(list[i].timeframe)
    for (let j = i + 1; j < list.length; j++) {
      const b = spanOf(list[j].timeframe)
      if (b.lo >= a.hi) break // sorted by start: nothing later can overlap a
      const lo = Math.max(a.lo, b.lo)
      const hi = Math.min(a.hi, b.hi)
      if (hi <= lo) continue
      // a ends in the very period b starts: a handover, not an overlap
      const aTo = list[i].timeframe?.to
      const bFrom = list[j].timeframe?.from
      if (aTo && bFrom && lo === dateKey(bFrom) && hi === dateEndKey(aTo) && lo === dateKey(aTo))
        continue
      out.push([list[i].id, list[j].id])
    }
  }
  return out
}

/** Unknown stretches between dated entries: [{ lo, hi }] in ordinal years. */
export function findGaps(rows: readonly TimedEntry[]): Span[] {
  const h = buildHistory(rows.filter(hasValue))
  const out: Span[] = []
  for (let i = 0; i < h.win.length; i++) {
    const lo = h.cuts[i]
    const hi = h.cuts[i + 1] ?? Infinity
    if (h.win[i] == null && Number.isFinite(lo) && Number.isFinite(hi)) out.push({ lo, hi })
  }
  return out
}

/** Every year where the value in force changes (for timeline ticks):
 *  [{ year, entry }] with entry null where a gap starts. Open starts skipped. */
export function changePoints<T extends TimedEntry>(
  h: History<T>
): Array<{ at: number; entry: T | null }> {
  const out: Array<{ at: number; entry: T | null }> = []
  for (let i = 1; i < h.cuts.length; i++) out.push({ at: h.cuts[i], entry: h.win[i] as T | null })
  return out
}

// ── Writes (pure helpers; the DB side lives in timeframeOps.ts) ──────────────

/** Which entry an "edit the value at year Y" writes: the one in force, or —
 *  in a gap — a new period from Y up to the next entry (open if none). */
export function entryForEdit<T extends TimedEntry>(
  rows: readonly T[],
  year: number
): { entry: T } | { create: { fromYear: number; toYear: number | null } } {
  const h = buildHistory(rows)
  const hit = entryAt(h, year)
  if (hit) return { entry: hit }
  const y = Math.floor(year)
  let next = Infinity
  for (const e of h.entries) {
    if (!hasValue(e)) continue
    const s = spanOf(e.timeframe)
    if (s.lo > year && s.lo < next) next = s.lo
  }
  return {
    create: { fromYear: y, toYear: Number.isFinite(next) ? Math.max(y, Math.ceil(next) - 1) : null }
  }
}

/** A draft history after the main input changed: the current entry takes the
 *  value (an empty history gains one "always" entry). Returns a new array. */
export function setCurrentValue<T extends TimedEntry>(
  rows: readonly T[],
  value: unknown,
  makeId: () => string
): TimedEntry[] {
  const cur = currentEntry(rows.filter(hasValue)) ?? currentEntry(rows)
  if (!cur) return value == null ? [] : [{ id: makeId(), value, timeframe: null }]
  return rows.map((r) => (r === cur ? { ...r, value } : r))
}

/** The year a period that follows the history would start: the end of the
 *  last dated period, else the year after the last start, else `fallback`. */
export function nextPeriodStart(rows: readonly TimedEntry[], fallback: number): number {
  let last = -Infinity
  for (const r of rows) {
    const s = spanOf(r.timeframe)
    if (Number.isFinite(s.hi)) last = Math.max(last, Math.ceil(s.hi) - 1)
    else if (Number.isFinite(s.lo)) last = Math.max(last, Math.floor(s.lo) + 1)
  }
  return Number.isFinite(last) ? last : fallback
}

/** Rows of one (person, field) out of a flat value list, grouped. */
export function groupRows(values: readonly FieldValue[]): Map<string, Map<string, FieldValue[]>> {
  const out = new Map<string, Map<string, FieldValue[]>>()
  for (const v of values) {
    let m = out.get(v.person_id)
    if (!m) out.set(v.person_id, (m = new Map()))
    const list = m.get(v.field_id)
    if (list) list.push(v)
    else m.set(v.field_id, [v])
  }
  return out
}
