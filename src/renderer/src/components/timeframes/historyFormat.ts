// Display helpers for trait histories (the person form's mini timeline, the
// profile's "Through the years" section, the Sheet's as-of cells).

import { translate as t } from '../../i18n'
import { formatValue } from '../../../../shared/fields'
import { format as formatDate } from '../../../../shared/calendarMath'
import {
  buildHistory,
  dateKey,
  hasValue,
  spanOf,
  type TimedEntry
} from '../../../../shared/timeframes'
import { fieldLabel, optionLabel } from '../../lib/dataLabels'
import type { DateValue, FieldDef, Timeframe } from '../../../../shared/types'

/** A value as words (select options translated, booleans as yes/no). */
export function displayValue(def: FieldDef, value: unknown): string {
  if (value == null || value === '') return ''
  if (def.type === 'select') {
    const opt = (def.config?.options || []).find((o) => o.id === value)
    return opt ? optionLabel(opt) : String(value)
  }
  if (def.type === 'boolean') return value === true ? fieldLabel(def) : t('timeframes.no')
  return formatValue(def, value)
}

const fmt = (d: DateValue | null | undefined): string => (d ? formatDate(d) : '')

/** "1880–1886", "since 1886", "until 1886", "always". */
export function spanText(tf: Timeframe | null | undefined): string {
  const a = fmt(tf?.from)
  const b = fmt(tf?.to)
  if (a && b) return a === b ? a : `${a}–${b}`
  if (a) return t('timeframes.since', { year: a })
  if (b) return t('timeframes.until', { year: b })
  return t('timeframes.always')
}

/** Whole year of an ordinal (display). */
export const yearOf = (k: number): number => Math.floor(k + 1e-9)

/** The year span a history bar should cover: every dated boundary, the
 *  person's life when known, padded a little; [lo, hi) in ordinal years. */
export function historyDomain(
  entries: readonly TimedEntry[],
  life: { birth?: number | null; death?: number | null; now?: number | null } = {}
): { lo: number; hi: number } {
  let lo = Infinity
  let hi = -Infinity
  let openEnd = false
  for (const e of entries) {
    const s = spanOf(e.timeframe)
    if (s.hi === Infinity && Number.isFinite(s.lo)) openEnd = true
    for (const k of [s.lo, s.hi]) {
      if (!Number.isFinite(k)) continue
      lo = Math.min(lo, k)
      hi = Math.max(hi, k)
    }
  }
  for (const k of [life.birth, life.death != null ? life.death + 1 : null]) {
    if (k == null || !Number.isFinite(k)) continue
    lo = Math.min(lo, k)
    hi = Math.max(hi, k)
  }
  // an open-ended period runs on to the death, else to "now"
  if (openEnd && life.death == null && life.now != null && Number.isFinite(lo)) {
    hi = Math.max(hi, life.now + 1)
  }
  if (!Number.isFinite(lo)) {
    const now = life.now ?? new Date().getFullYear()
    return { lo: now - 40, hi: now + 1 }
  }
  if (hi - lo < 10) {
    const pad = (10 - (hi - lo)) / 2
    lo -= pad
    hi += pad
  }
  const pad = Math.max(1, Math.round((hi - lo) * 0.04))
  return { lo: Math.floor(lo - pad), hi: Math.ceil(hi + pad) }
}

/** What's in force where: [{ lo, hi, entry|null }] clipped to the domain —
 *  the collapsed bar draws these (gaps hatched). */
export function piecesIn<T extends TimedEntry>(
  entries: readonly T[],
  lo: number,
  hi: number
): Array<{ lo: number; hi: number; entry: T | null }> {
  const h = buildHistory(entries.filter(hasValue))
  const out: Array<{ lo: number; hi: number; entry: T | null }> = []
  for (let i = 0; i < h.cuts.length; i++) {
    const a = Math.max(lo, h.cuts[i])
    const b = Math.min(hi, h.cuts[i + 1] ?? Infinity)
    if (b > a) out.push({ lo: a, hi: b, entry: h.win[i] as T | null })
  }
  return out
}

/** Greedy lanes so overlapping periods sit on separate rows (≤ maxLanes).
 *  A HANDOVER (one period ends in the year the next starts) shares a lane;
 *  `clip` then holds where the earlier one should stop being drawn. */
export function laneOf(
  entries: readonly TimedEntry[],
  maxLanes = 3
): Map<string, number> & { clip?: Map<string, number> } {
  const last: Array<TimedEntry | null> = []
  const out = new Map<string, number>() as Map<string, number> & { clip?: Map<string, number> }
  const clip = new Map<string, number>()
  for (const e of entries) {
    const s = spanOf(e.timeframe)
    let lane = -1
    let hand: TimedEntry | null = null
    for (let i = 0; i < last.length; i++) {
      const p = last[i]
      if (!p) continue
      const ps = spanOf(p.timeframe)
      if (ps.hi <= s.lo) {
        lane = i
        break
      }
      const pTo = dateKey(p.timeframe?.to)
      if (pTo != null && pTo === dateKey(e.timeframe?.from) && ps.hi <= s.hi) {
        lane = i
        hand = p
        break
      }
    }
    if (lane < 0) lane = last.length < maxLanes ? last.length : maxLanes - 1
    if (hand) clip.set(hand.id, s.lo)
    last[lane] = e
    out.set(e.id, lane)
  }
  out.clip = clip
  return out
}
