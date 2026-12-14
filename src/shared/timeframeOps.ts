// Trait timeframes — the DB side and the as-of label composer. The pure
// rules live in timeframes.ts; this module joins them to the trait system
// (fields.ts) without making fields.ts import back (no cycle).
//
// Writes (all called from dbCore handlers, inside one undo step):
//   setHistory        — replace one (person, trait) history wholesale (the
//                       person form's mini timeline saves this way)
//   applyTemporalPatch — a values-array item carrying `history`, `entry_id`
//                       or `as_of` (the Sheet edits the entry in force at the
//                       scrubbed year; value null there removes that entry)
//   collapseHistory   — `has_timeframe` switched off: every person keeps
//                       their current value as a plain, timeless row

import type { DB, Env, FieldDef, FieldValue } from './types'
import {
  coerceTimeframe,
  coerceValue,
  composeGraphLabel,
  composeName,
  upsertValue,
  valueKey,
  type ValueIndex
} from './fields'
import {
  buildHistory,
  currentEntry,
  entryAtWithin,
  entryForEdit,
  hasValue,
  type History
} from './timeframes'
import { yearDate } from './calendarMath'

/** Most periods one (person, trait) history keeps. */
export const MAX_HISTORY = 64

function rowsOf(db: DB, personId: string, fieldId: string, index?: ValueIndex): FieldValue[] {
  if (index) return index.get(valueKey(personId, fieldId)) || []
  return Object.values(db.field_values || {}).filter(
    (v) => v.person_id === personId && v.field_id === fieldId
  )
}

function syncIndex(
  index: ValueIndex | undefined,
  personId: string,
  fieldId: string,
  rows: FieldValue[]
): void {
  if (!index) return
  const k = valueKey(personId, fieldId)
  if (rows.length) index.set(k, rows)
  else index.delete(k)
}

function newRow(db: DB, env: Env, personId: string, fieldId: string): FieldValue {
  const now = env.nowStr()
  const row: FieldValue = {
    id: env.uuid(),
    person_id: personId,
    field_id: fieldId,
    value: null,
    display_in_graph: false,
    timeframe: null,
    created_at: now,
    updated_at: now
  }
  db.field_values[row.id] = row
  return row
}

/** Does a values-array item need the history path? */
export function isTemporalPatch(v: Record<string, unknown> | null | undefined): boolean {
  return !!v && (Array.isArray(v.history) || !!v.entry_id || (v.as_of != null && v.as_of !== ''))
}

/**
 * Replace a (person, trait) history: `entries` = [{ id?, value, timeframe }].
 * Ids that match an existing row keep it (and its created_at); anything else
 * becomes a new row. Entries with no value are dropped; rows not listed are
 * deleted. A non-temporal def keeps only the current entry. An unlocked trait
 * emptied this way stays attached (one empty row), like upsertValue's rows.
 */
export function setHistory(
  db: DB,
  env: Env,
  personId: string,
  fieldId: string,
  entries: unknown,
  opts: { display?: boolean } = {},
  index?: ValueIndex
): FieldValue[] {
  const def = db.field_defs[fieldId]
  if (!def) throw new Error('Trait not found')
  const existing = rowsOf(db, personId, fieldId, index).slice()
  const byId = new Map(existing.map((r) => [r.id, r]))
  const display = opts.display ?? existing.some((r) => r.display_in_graph)
  const now = env.nowStr()
  let list = (Array.isArray(entries) ? entries : []) as Array<Record<string, unknown>>
  if (!def.has_timeframe) {
    const cur = currentEntry(
      list
        .filter((e) => e && typeof e === 'object')
        .map((e, i) => ({
          id: String(e.id ?? i),
          value: coerceValue(def, e.value),
          timeframe: coerceTimeframe(e.timeframe),
          raw: e
        }))
        .filter(hasValue)
    )
    list = cur ? [{ ...cur.raw, timeframe: cur.timeframe }] : []
  }
  const kept: FieldValue[] = []
  const used = new Set<string>()
  for (const e of list.slice(0, MAX_HISTORY)) {
    if (!e || typeof e !== 'object') continue
    const value = coerceValue(def, e.value)
    if (value == null) continue
    let row = byId.get(String(e.id ?? ''))
    if (!row || used.has(row.id)) row = newRow(db, env, personId, fieldId)
    used.add(row.id)
    row.value = value
    row.timeframe = coerceTimeframe(e.timeframe)
    row.display_in_graph = display
    row.updated_at = now
    kept.push(row)
  }
  for (const r of existing) if (!used.has(r.id)) delete db.field_values[r.id]
  if (!kept.length && !def.locked && existing.length) {
    const row = newRow(db, env, personId, fieldId)
    row.display_in_graph = display
    kept.push(row)
  }
  syncIndex(index, personId, fieldId, kept)
  return kept
}

/**
 * One values-array item on the history path (see isTemporalPatch):
 *  { field_id, history: [...] , display_in_graph? }   → setHistory
 *  { field_id, entry_id, value?, timeframe?, display_in_graph? } → that entry
 *  { field_id, as_of: year, value }  → the entry in force at that year, or a
 *     new period from the year to the next entry when it falls in a gap.
 *  On the last two, value null deletes the targeted entry.
 * A def without timeframes ignores entry_id / as_of and writes its one row.
 */
export function applyTemporalPatch(
  db: DB,
  env: Env,
  personId: string,
  fieldId: string,
  patch: Record<string, unknown>,
  index?: ValueIndex
): void {
  const def = db.field_defs[fieldId]
  if (!def) throw new Error('Trait not found')
  const display = 'display_in_graph' in patch ? !!patch.display_in_graph : undefined
  if (Array.isArray(patch.history)) {
    setHistory(db, env, personId, fieldId, patch.history, { display }, index)
    return
  }
  if (!def.has_timeframe) {
    const plain: Record<string, unknown> = {}
    for (const k of ['value', 'display_in_graph', 'timeframe']) if (k in patch) plain[k] = patch[k]
    upsertValue(db, env, personId, fieldId, plain, index)
    return
  }
  const rows = rowsOf(db, personId, fieldId, index).slice()
  let target: FieldValue | null = null
  if (patch.entry_id) {
    target = rows.find((r) => r.id === String(patch.entry_id)) || null
    if (!target) throw new Error('History entry not found')
  } else {
    const year = Number(patch.as_of)
    if (!Number.isFinite(year)) throw new Error('Bad year')
    const pick = entryForEdit(rows, year)
    if ('entry' in pick) target = pick.entry
    else if ('value' in patch && coerceValue(def, patch.value) != null) {
      target = newRow(db, env, personId, fieldId)
      target.timeframe = coerceTimeframe({
        from: yearDate(pick.create.fromYear),
        to: pick.create.toYear == null ? null : yearDate(pick.create.toYear)
      })
      target.display_in_graph = rows.some((r) => r.display_in_graph)
      rows.push(target)
    }
  }
  const now = env.nowStr()
  if (target) {
    if ('value' in patch) target.value = coerceValue(def, patch.value)
    if ('timeframe' in patch) target.timeframe = coerceTimeframe(patch.timeframe)
    target.updated_at = now
    if (target.value == null && 'value' in patch) {
      // Clearing a period removes it (an unlocked trait keeps one empty row).
      const rest = rows.filter((r) => r !== target)
      if (rest.length || def.locked) {
        delete db.field_values[target.id]
        rows.splice(rows.indexOf(target), 1)
      }
    }
  }
  if (display !== undefined) for (const r of rows) r.display_in_graph = display
  syncIndex(index, personId, fieldId, rows)
}

/** `has_timeframe` off: per person keep the current row, timeless. Returns
 *  the people whose rows changed. */
export function collapseHistory(db: DB, env: Env, fieldId: string): string[] {
  const byPerson = new Map<string, FieldValue[]>()
  for (const v of Object.values(db.field_values || {})) {
    if (v.field_id !== fieldId) continue
    const list = byPerson.get(v.person_id)
    if (list) list.push(v)
    else byPerson.set(v.person_id, [v])
  }
  const touched: string[] = []
  const now = env.nowStr()
  for (const [pid, rows] of byPerson) {
    if (rows.length === 1 && rows[0].timeframe == null) continue
    const keep = currentEntry(rows) as FieldValue
    for (const r of rows) if (r !== keep) delete db.field_values[r.id]
    keep.timeframe = null
    keep.updated_at = now
    touched.push(pid)
  }
  return touched
}

/** How many people hold more than one period (or a dated one) of a trait —
 *  what "turn timeframes off" would flatten. */
export function historyCount(values: readonly FieldValue[], fieldId: string): number {
  const seen = new Map<string, number>()
  for (const v of values) {
    if (v.field_id !== fieldId) continue
    seen.set(v.person_id, (seen.get(v.person_id) || 0) + (v.timeframe ? 2 : 1))
  }
  let n = 0
  for (const c of seen.values()) if (c > 1) n++
  return n
}

// ── As-of graph labels ──────────────────────────────────────────────────────

export interface AsOfLabeler {
  /** The composed node label as of `year`, or null when nothing about this
   *  person's label changes with time (use the snapshot). */
  labelAt(personId: string, year: number): string | null
  /** People whose label can change with time. */
  people: Set<string>
}

/**
 * Build once per data change: `defs` = the project's FieldDefs, `rowsOf`
 * gives a person's rows per field. Only traits with `has_timeframe` that sit
 * in the name slot or are shown in the graph make a label temporal. Each
 * person's answer is cached with the span over which it holds, so scrubbing
 * re-composes a label only when it crosses one of its own boundaries.
 */
export function createAsOfLabeler(
  defs: readonly FieldDef[],
  rowsOf: (personId: string) => Map<string, FieldValue[]> | undefined,
  personIds: Iterable<string>
): AsOfLabeler {
  const temporal = defs.filter((d) => d.has_timeframe)
  const people = new Set<string>()
  const histories = new Map<string, Map<string, History<FieldValue>>>()
  if (temporal.length) {
    for (const pid of personIds) {
      const rows = rowsOf(pid)
      if (!rows) continue
      let hs: Map<string, History<FieldValue>> | null = null
      for (const d of temporal) {
        const list = rows.get(d.id)
        if (!list || !list.length) continue
        if (d.slot !== 'name' && !list.some((r) => r.display_in_graph)) continue
        if (!list.some((r) => r.timeframe)) continue
        if (!hs) hs = new Map()
        hs.set(d.id, buildHistory(list))
      }
      if (hs) {
        histories.set(pid, hs)
        people.add(pid)
      }
    }
  }
  const allDefs = defs.slice()
  const cache = new Map<string, { lo: number; hi: number; label: string }>()
  return {
    people,
    labelAt(personId, year) {
      const hs = histories.get(personId)
      if (!hs) return null
      const hit = cache.get(personId)
      if (hit && year >= hit.lo && year < hit.hi) return hit.label
      const rows = rowsOf(personId)
      let lo = -Infinity
      let hi = Infinity
      const valueOf = (fid: string): unknown => {
        const h = hs.get(fid)
        if (h) {
          const r = entryAtWithin(h, year)
          if (r.lo > lo) lo = r.lo
          if (r.hi < hi) hi = r.hi
          return r.entry ? r.entry.value : null
        }
        return currentEntry(rows?.get(fid))?.value ?? null
      }
      const isDisplayed = (fid: string): boolean =>
        !!rows?.get(fid)?.some((r) => r.display_in_graph)
      const name = composeName(allDefs as FieldDef[], valueOf)
      const label = composeGraphLabel(name, allDefs as FieldDef[], valueOf, isDisplayed)
      cache.set(personId, { lo, hi, label })
      return label
    }
  }
}
