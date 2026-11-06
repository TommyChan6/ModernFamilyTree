// Pure model for the Directory's trait filters: which traits can be filtered,
// what a filter looks like per trait kind, and whether a person matches.
// No Vue, no store, no i18n — callers resolve labels and pass the value index.
//
// A filter is a plain object so it can live in a ref and be compared cheaply:
//   select  → { fieldId, kind: 'select',  ids: string[] }        any of these options
//   boolean → { fieldId, kind: 'boolean', want: boolean }
//   number  → { fieldId, kind: 'number',  min: number|null, max: number|null }
//   text    → { fieldId, kind: 'text',    q: string }            contains, case-insensitive
// Several filters AND together; an unset (null) value never matches a filter.

export type TraitFilter =
  | { fieldId: string; kind: 'select'; ids: string[] }
  | { fieldId: string; kind: 'boolean'; want: boolean }
  | { fieldId: string; kind: 'number'; min: number | null; max: number | null }
  | { fieldId: string; kind: 'text'; q: string }

export interface FilterDef {
  id: string
  label: string
  type: string
  order?: number
  category?: string
  config?: { options?: Array<{ id: string; label: string }> }
}

type ValueIndex = Map<string, Map<string, { value?: unknown }>>

/** Trait kinds the Directory can filter on. Dates are covered by the Life facet. */
const KIND_OF: Record<string, TraitFilter['kind'] | undefined> = {
  select: 'select',
  boolean: 'boolean',
  number: 'number',
  slider: 'number',
  text: 'text'
}

export function filterKind(def: Pick<FilterDef, 'type'>): TraitFilter['kind'] | null {
  return KIND_OF[def.type] || null
}

/** Traits the "add a filter" picker offers, in form order. */
export function filterableDefs<D extends FilterDef>(defs: D[]): D[] {
  return defs.filter((d) => filterKind(d)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
}

/** A new, match-everything-ish filter for a trait (select starts empty = off). */
export function emptyFilter(def: FilterDef): TraitFilter | null {
  const kind = filterKind(def)
  if (kind === 'select') return { fieldId: def.id, kind, ids: [] }
  if (kind === 'boolean') return { fieldId: def.id, kind, want: true }
  if (kind === 'number') return { fieldId: def.id, kind, min: null, max: null }
  if (kind === 'text') return { fieldId: def.id, kind, q: '' }
  return null
}

/** A filter only narrows the list once it has something to test. */
export function isActive(f: TraitFilter): boolean {
  switch (f.kind) {
    case 'select':
      return f.ids.length > 0
    case 'boolean':
      return true
    case 'number':
      return f.min != null || f.max != null
    case 'text':
      return f.q.trim() !== ''
  }
}

export function activeCount(filters: TraitFilter[]): number {
  return filters.reduce((n, f) => n + (isActive(f) ? 1 : 0), 0)
}

/** Does one stored value satisfy the filter? */
export function matchesValue(f: TraitFilter, value: unknown): boolean {
  if (!isActive(f)) return true
  if (value == null) return false
  switch (f.kind) {
    case 'select':
      return f.ids.includes(String(value))
    case 'boolean':
      return value === f.want
    case 'number': {
      const n = Number(value)
      if (!Number.isFinite(n)) return false
      if (f.min != null && n < f.min) return false
      if (f.max != null && n > f.max) return false
      return true
    }
    case 'text':
      return String(value).toLowerCase().includes(f.q.trim().toLowerCase())
  }
}

/** Keep the people who satisfy every active filter. */
export function applyTraitFilters<P extends { id: string }>(
  persons: P[],
  filters: TraitFilter[],
  valuesOf: ValueIndex
): P[] {
  const active = filters.filter(isActive)
  if (!active.length) return persons
  return persons.filter((p) => {
    const vals = valuesOf.get(p.id)
    return active.every((f) => matchesValue(f, vals?.get(f.fieldId)?.value))
  })
}

/** How many people hold each select option (for the chip counts). */
export function optionCounts(
  fieldId: string,
  persons: Array<{ id: string }>,
  valuesOf: ValueIndex
): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of persons) {
    const v = valuesOf.get(p.id)?.get(fieldId)?.value
    if (v == null) continue
    out.set(String(v), (out.get(String(v)) || 0) + 1)
  }
  return out
}

/** Min / max of a numeric trait across people — placeholders for the range inputs. */
export function numberExtent(
  fieldId: string,
  persons: Array<{ id: string }>,
  valuesOf: ValueIndex
): { min: number; max: number } | null {
  let min = Infinity
  let max = -Infinity
  for (const p of persons) {
    const v = valuesOf.get(p.id)?.get(fieldId)?.value
    const n = v == null ? NaN : Number(v)
    if (!Number.isFinite(n)) continue
    if (n < min) min = n
    if (n > max) max = n
  }
  return min <= max ? { min, max } : null
}

/**
 * The picker's sections: traits grouped by their type (category), typed groups
 * alphabetical, untyped last. Traits already filtered on are left out.
 */
export function pickerGroups<D extends FilterDef>(
  defs: D[],
  taken: Set<string>
): Array<{ category: string; defs: D[] }> {
  const groups = new Map<string, D[]>()
  for (const d of filterableDefs(defs)) {
    if (taken.has(d.id)) continue
    const c = (d.category || '').trim()
    if (!groups.has(c)) groups.set(c, [])
    groups.get(c)!.push(d)
  }
  return [...groups.entries()]
    .sort(([a], [b]) =>
      a === b
        ? 0
        : a === ''
          ? 1
          : b === ''
            ? -1
            : a.localeCompare(b, undefined, { sensitivity: 'base' })
    )
    .map(([category, list]) => ({ category, defs: list }))
}
