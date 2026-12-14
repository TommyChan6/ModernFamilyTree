// Pure model for the Groups view's tag & trait manager: which rows show, in
// what order, with what counts. No Vue, no store, no i18n — callers pass the
// label resolver (seeded names are translated at render time).

export type TagFilter = 'all' | 'placed' | 'unplaced' | 'empty' | 'smart'

export const TAG_FILTERS: TagFilter[] = ['all', 'placed', 'unplaced', 'empty', 'smart']

/** The palette new tags cycle through (same hues as a new group's colour). */
export const TAG_COLORS = [
  '#6c8ef5',
  '#f06292',
  '#f5a623',
  '#4caf72',
  '#a06cf5',
  '#26c6da',
  '#ef5350',
  '#8bc34a',
  '#ff8a65',
  '#7986cb'
]

interface TagLike {
  id: string
  label: string
  color: string
  type?: string
  source?: string
}

interface DefLike {
  id: string
  label: string
  order?: number
  slot?: string | null
  category?: string
}

/** null = any type; '' = only untyped; otherwise exactly that type. */
export type TypeFilter = string | null

const typeOfTag = (t: { type?: string }) => (t.type || '').trim()
const typeOfDef = (d: { category?: string }) => (d.category || '').trim()

function typeOk(filter: TypeFilter, type: string): boolean {
  return filter === null || filter === type
}

export interface TypeChip {
  type: string
  count: number
}

/**
 * The type chips for a list: each distinct type with its count (alphabetical),
 * then "no type" last when any item lacks one. Empty when nothing has a type —
 * the strip only earns its place once types are in use.
 */
export function typeChips(types: string[]): TypeChip[] {
  const counts = new Map<string, number>()
  for (const raw of types) {
    const t = raw.trim()
    counts.set(t, (counts.get(t) || 0) + 1)
  }
  const typed = [...counts.entries()]
    .filter(([t]) => t !== '')
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .map(([type, count]) => ({ type, count }))
  if (!typed.length) return []
  const none = counts.get('')
  return none ? [...typed, { type: '', count: none }] : typed
}

export const tagTypeChips = (tags: TagLike[]) => typeChips(tags.map(typeOfTag))
export const traitTypeChips = (defs: DefLike[]) => typeChips(defs.map(typeOfDef))

/** Distinct existing types, alphabetical — the type input's suggestions. */
export function knownTypes(types: string[]): string[] {
  return [...new Set(types.map((t) => t.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' })
  )
}

interface ValueLike {
  field_id: string
  value?: unknown
}

export interface TagRow<T extends TagLike> {
  tag: T
  name: string
  type: string
  members: number
  placed: boolean
}

/** A value counts as "filled" unless it is null, '' or an empty array. */
function isFilled(v: unknown): boolean {
  if (v == null) return false
  if (typeof v === 'string') return v.trim() !== ''
  if (Array.isArray(v)) return v.length > 0
  return true
}

/** field id → how many people have a real value for it. One pass over values. */
export function traitUsage(values: ValueLike[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const v of values) {
    if (!isFilled(v.value)) continue
    out.set(v.field_id, (out.get(v.field_id) || 0) + 1)
  }
  return out
}

/** Search matches the name or the type, so typing "family" finds the whole type. */
function matches(query: string, ...texts: string[]): boolean {
  return !query || texts.some((t) => t.toLowerCase().includes(query))
}

/**
 * The Tags tab's rows: every tag (smart ones included — their members are
 * computed, but name / colour / type / placement are edited like any other),
 * filtered by search + chip + type, sorted by name. `placed` = already on the
 * active groups scene.
 */
export function tagRows<T extends TagLike>(
  tags: T[],
  membersOf: Map<string, string[]>,
  placedIds: Set<string>,
  labelOf: (t: T) => string,
  query = '',
  filter: TagFilter = 'all',
  typeFilter: TypeFilter = null
): TagRow<T>[] {
  const q = query.trim().toLowerCase()
  const rows: TagRow<T>[] = []
  for (const tag of tags) {
    const name = labelOf(tag)
    const type = typeOfTag(tag)
    if (!matches(q, name, type) || !typeOk(typeFilter, type)) continue
    const members = membersOf.get(tag.id)?.length || 0
    const placed = placedIds.has(tag.id)
    if (filter === 'placed' && !placed) continue
    if (filter === 'unplaced' && placed) continue
    if (filter === 'empty' && members > 0) continue
    if (filter === 'smart' && tag.source !== 'derived') continue
    rows.push({ tag, name, type, members, placed })
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  return rows
}

/** How many tags fall under each filter chip (ignores the search box). */
export function tagFilterCounts<T extends TagLike>(
  tags: T[],
  membersOf: Map<string, string[]>,
  placedIds: Set<string>
): Record<TagFilter, number> {
  const out: Record<TagFilter, number> = { all: 0, placed: 0, unplaced: 0, empty: 0, smart: 0 }
  for (const tag of tags) {
    out.all++
    if (tag.source === 'derived') out.smart++
    if (placedIds.has(tag.id)) out.placed++
    else out.unplaced++
    if (!(membersOf.get(tag.id)?.length || 0)) out.empty++
  }
  return out
}

/** The Traits tab's rows in form order, filtered by search (name or type) and type. */
export function traitRows<D extends DefLike>(
  defs: D[],
  labelOf: (d: D) => string,
  query = '',
  typeFilter: TypeFilter = null
): D[] {
  const q = query.trim().toLowerCase()
  return [...defs]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .filter((d) => matches(q, labelOf(d), typeOfDef(d)) && typeOk(typeFilter, typeOfDef(d)))
}

/** The id order after moving `id` one step (-1 up / +1 down) in the FULL list;
 *  null when it can't move. Search filters the view, never the saved order. */
export function movedOrder(ids: string[], id: string, dir: -1 | 1): string[] | null {
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return null
  const next = ids.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** A fresh tag's colour: the first palette hue not already used, else cycle. */
export function nextTagColor(tags: TagLike[]): string {
  const used = new Set(tags.map((t) => (t.color || '').toLowerCase()))
  return TAG_COLORS.find((c) => !used.has(c)) || TAG_COLORS[tags.length % TAG_COLORS.length]
}
