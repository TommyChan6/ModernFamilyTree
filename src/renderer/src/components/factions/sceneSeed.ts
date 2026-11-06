// Pure model for "start a new Groups scene from tag types": which types exist,
// which tags a selection pulls in, and in what order they are laid out.
// No Vue, no store, no i18n. Positions come from factionLayout.arrangeInRing.

interface TagLike {
  id: string
  label: string
  type?: string
  source?: string
}

export interface TypeChoice {
  /** The type label; '' = tags with no type. */
  type: string
  count: number
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' })

const typeOf = (t: TagLike) => (t.type || '').trim()

/** Manual tags only — derived tags are computed, never placed by hand. */
const placeable = <T extends TagLike>(tags: T[]) => tags.filter((t) => t.source !== 'derived')

/**
 * The chips the new-scene dialog offers: each type with its tag count, the
 * biggest first (name breaks ties), then "no type" last when any tag has none.
 */
export function typeChoices(tags: TagLike[]): TypeChoice[] {
  const counts = new Map<string, number>()
  for (const t of placeable(tags)) counts.set(typeOf(t), (counts.get(typeOf(t)) || 0) + 1)
  const typed = [...counts.entries()]
    .filter(([type]) => type !== '')
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || byName(a.type, b.type))
  const untyped = counts.get('')
  return untyped ? [...typed, { type: '', count: untyped }] : typed
}

/**
 * Tags a selection of types pulls into the scene, grouped by type (so a type's
 * groups sit together on the ring) and by name within a type. Selecting
 * nothing selects nothing.
 */
export function tagsForTypes<T extends TagLike>(tags: T[], selected: Set<string>): T[] {
  return placeable(tags)
    .filter((t) => selected.has(typeOf(t)))
    .sort((a, b) => {
      const ta = typeOf(a)
      const tb = typeOf(b)
      // untyped tags go last, like the chips
      if (ta !== tb) return ta === '' ? 1 : tb === '' ? -1 : byName(ta, tb)
      return byName(a.label, b.label)
    })
}
