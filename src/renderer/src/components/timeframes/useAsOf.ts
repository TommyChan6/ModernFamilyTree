// Trait timeframes in the renderer: "the value as of the scrubbed year" for
// every view (graph labels, profile, Sheet, timeline ticks). One app-wide
// instance, like useTimeTravel, so the histories are built once per data
// change however many views read them; lookups are O(log n) per person.
//
// `year` is the Time slider's year while time travel is engaged, else null —
// null means "now": readers then show the CURRENT value (timeframes.ts
// currentEntry), which is also what the snapshot columns hold.

import { computed, effectScope, type ComputedRef } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useTimeTravel } from '../time/useTimeTravel'
import {
  buildHistory,
  currentEntry,
  entryAt,
  groupRows,
  type History
} from '../../../../shared/timeframes'
import { createAsOfLabeler, type AsOfLabeler } from '../../../../shared/timeframeOps'
import type { FieldDef, FieldValue } from '../../../../shared/types'

export interface AsOf {
  /** The as-of year (fractional while playing) or null = now. */
  year: ComputedRef<number | null>
  /** Ids of the traits with timeframes on. */
  temporalIds: ComputedRef<Set<string>>
  /** person → field → rows (every trait; built only while any def is temporal). */
  grouped: ComputedRef<Map<string, Map<string, FieldValue[]>>>
  /** A person's history of one temporal trait (cached per data change). */
  historyOf(personId: string, fieldId: string): History<FieldValue> | null
  /** The value to show: as of `year` (default: the scrubbed year) for a
   *  temporal trait, else the current row's value. */
  valueOf(personId: string, def: FieldDef, year?: number | null): unknown
  /** Is this trait shown as-of right now (temporal + time travel on)? */
  isAsOf(def: FieldDef | null | undefined): boolean
  /** The graph-label composer for the current data. */
  labeler: ComputedRef<AsOfLabeler>
}

let instance: AsOf | null = null

function create(): AsOf {
  const store = useMainStore()
  const tt = useTimeTravel()

  const year = computed<number | null>(() => (tt.active.value ? (tt.year.value as number) : null))
  const temporalIds = computed(
    () =>
      new Set<string>(
        (store.fieldDefs as FieldDef[]).filter((d) => d.has_timeframe).map((d) => d.id)
      )
  )
  const EMPTY = new Map<string, Map<string, FieldValue[]>>()
  const grouped = computed(() =>
    temporalIds.value.size ? groupRows(store.fieldValues as FieldValue[]) : EMPTY
  )

  // Histories are built lazily and cached until the grouping changes.
  let cacheFor: unknown = null
  let cache = new Map<string, History<FieldValue> | null>()
  function historyOf(personId: string, fieldId: string): History<FieldValue> | null {
    const g = grouped.value
    if (cacheFor !== g) {
      cacheFor = g
      cache = new Map()
    }
    const key = personId + '\u0000' + fieldId
    let h = cache.get(key)
    if (h === undefined) {
      const rows = g.get(personId)?.get(fieldId)
      h = rows && rows.length ? buildHistory(rows) : null
      cache.set(key, h)
    }
    return h
  }

  function isAsOf(def: FieldDef | null | undefined): boolean {
    return !!def && year.value != null && temporalIds.value.has(def.id)
  }

  function valueOf(personId: string, def: FieldDef, y?: number | null): unknown {
    const at = y === undefined ? year.value : y
    if (temporalIds.value.has(def.id)) {
      const h = historyOf(personId, def.id)
      if (!h) return null
      if (at == null) return currentEntry(h.entries.filter((e) => e.value != null))?.value ?? null
      const e = entryAt(h, at)
      return e ? e.value : null
    }
    return store.fieldValuesOf.get(personId)?.get(def.id)?.value ?? null
  }

  const labeler = computed(() =>
    createAsOfLabeler(
      store.fieldDefs as FieldDef[],
      (pid) => grouped.value.get(pid),
      temporalIds.value.size ? (store.persons as Array<{ id: string }>).map((p) => p.id) : []
    )
  )

  return { year, temporalIds, grouped, historyOf, valueOf, isAsOf, labeler }
}

export function useAsOf(): AsOf {
  if (!instance) {
    const scope = effectScope(true)
    instance = scope.run(create) as AsOf
  }
  return instance
}
