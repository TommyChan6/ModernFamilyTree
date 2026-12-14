// One person's citations for the profile: the footnote numbering (sources
// cited by their trait values in form order, then by their bonds) and quick
// lookups for a value's / a bond's citation row.
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { personFootnotes } from '../../../../shared/sources'

export function usePersonCitations(personId) {
  const store = useMainStore()
  const values = computed(() => {
    const id = personId.value
    const map = id ? store.fieldValuesOf.get(id) : null
    return map ? [...map.values()] : []
  })
  const bonds = computed(() => {
    const id = personId.value
    if (!id) return []
    return store.relationships.filter((r) => r.person_a_id === id || r.person_b_id === id)
  })
  const order = computed(() => new Map(store.fieldDefs.map((d, i) => [d.id, i])))
  /** source id → footnote number. */
  const footnotes = computed(() =>
    personFootnotes(values.value, bonds.value, (f) => order.value.get(f) ?? 1e9)
  )
  const valueRow = (fieldId) => {
    const id = personId.value
    return (id && store.fieldValuesOf.get(id)?.get(fieldId)) || null
  }
  const bondById = computed(() => new Map(bonds.value.map((r) => [r.id, r])))
  const bondRow = (relId) => bondById.value.get(relId) || null
  return { footnotes, valueRow, bondRow }
}
