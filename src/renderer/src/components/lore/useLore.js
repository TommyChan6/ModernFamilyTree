// Shared lore state for the renderer: the link lookup (who/what a [[link]]
// points at) and the backlink index ("mentioned in…"), each built once per
// data change and shared by every reader, editor and profile — never per chip.
// The computeds live in a DETACHED effect scope: created inside the first
// caller's setup they would otherwise die with that component.
import { computed, effectScope } from 'vue'
import { useMainStore } from '../../store/index.js'
import { buildBacklinks, buildLoreLookup } from '../../../../shared/lore'

let shared = null

function init() {
  if (shared) return shared
  const store = useMainStore()
  const scope = effectScope(true)
  shared = scope.run(() => {
    const defs = computed(() =>
      store.fieldDefs
        .filter((d) => d.type === 'markdown')
        .sort((a, b) => a.order - b.order || (a.created_at > b.created_at ? 1 : -1))
    )
    const lookup = computed(() =>
      buildLoreLookup({ persons: store.persons, events: store.events, eras: store.eras })
    )
    const backlinks = computed(() => {
      const ids = new Set(defs.value.map((d) => d.id))
      if (!ids.size && !store.events.length && !store.eras.length) return new Map()
      return buildBacklinks({
        values: ids.size ? store.fieldValues : [],
        isLore: (id) => ids.has(id),
        events: store.events,
        eras: store.eras,
        lookup: lookup.value
      })
    })
    return { defs, lookup, backlinks }
  })
  return shared
}

/** The project's markdown (lore page) traits, in form order. */
export const useLoreDefs = () => init().defs

/**
 * One person's lore, for the profile: `pages` ([{ def, value }] — every lore
 * trait they filled in), `mentions` (the pages that link to them) and `show`
 * (the profile section is worth showing: content, or an invitation to write).
 * Wrap in reactive() to read it in a template.
 */
export function useProfileLore(personId) {
  const store = useMainStore()
  const { defs, backlinks } = init()
  const pages = computed(() => {
    const id = personId()
    const vals = id ? store.fieldValuesOf.get(id) : null
    if (!vals) return []
    return defs.value
      .map((def) => ({ def, value: vals.get(def.id)?.value }))
      .filter((p) => typeof p.value === 'string' && p.value.trim() !== '')
  })
  const mentions = computed(() => {
    const id = personId()
    return (id && backlinks.value.get('person:' + id)) || []
  })
  const show = computed(
    () => pages.value.length > 0 || mentions.value.length > 0 || !store.readOnly
  )
  return { pages, mentions, show }
}
/** People / events / eras by id and by name (lore.ts buildLoreLookup). */
export const useLoreLookup = () => init().lookup
/** 'person:<id>' / 'event:<id>' / 'era:<id>' → the pages that mention it. */
export const useLoreBacklinks = () => init().backlinks
