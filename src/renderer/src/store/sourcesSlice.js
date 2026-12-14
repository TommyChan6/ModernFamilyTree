// Sources & citations + confidence — the store's slice (shared/sources.ts).
// Kept beside the main store and spread into it so index.js only holds the
// hook lines. Every write is one undoable step on the server; the slice
// adopts the answer (rows REPLACED, never mutated in place).
import { ref, computed } from 'vue'
import { citationCounts } from '../../../shared/sources'

const LENS_KEY = 'familytree.certaintyLens'

/**
 * @param {object} deps
 * @param {object} deps.api            the api seam
 * @param {Function} deps.adoptRows    (ref, rows) — keeps unchanged rows
 * @param {import('vue').Ref<any[]>} deps.fieldValues
 * @param {import('vue').Ref<any[]>} deps.relationships
 * @param {import('vue').Ref<any[]>} deps.persons
 */
export function createSourcesSlice({ api, adoptRows, fieldValues, relationships, persons }) {
  const plain = (v) => JSON.parse(JSON.stringify(v))
  const sources = ref([])
  const sourceById = computed(() => new Map(sources.value.map((s) => [s.id, s])))
  /** source id → how many values + bonds cite it (the library's usage column). */
  const sourceUsage = computed(() => citationCounts(fieldValues.value, relationships.value))

  async function refreshSources() {
    const res = await api.invoke('sources:getAll')
    // A backend without sources (hosted, for now) simply shows none.
    if (res.success) adoptRows(sources, res.data)
    else sources.value = []
    return res
  }

  /** Create (no id) or update a source. Resolves to the api result ({ id, sources }). */
  async function saveSource(data) {
    const res = await api.invoke('sources:save', plain(data))
    if (res.success) adoptRows(sources, res.data.sources)
    return res
  }

  /** Delete a source; every citation of it goes in the same undo step. */
  async function deleteSource(id) {
    const res = await api.invoke('sources:delete', { id })
    if (!res.success) return res
    adoptRows(sources, res.data.sources)
    const vals = new Map(res.data.values.map((v) => [v.id, v]))
    if (vals.size) fieldValues.value = fieldValues.value.map((v) => vals.get(v.id) || v)
    const rels = new Map(res.data.relationships.map((r) => [r.id, r]))
    if (rels.size) relationships.value = relationships.value.map((r) => rels.get(r.id) || r)
    return res
  }

  /** Cite / state confidence on one trait value: patch = { source_ids?, confidence? }. */
  async function citeValue(personId, fieldId, patch) {
    const res = await api.invoke('fields:setValue', { personId, fieldId, ...plain(patch) })
    if (res.success) {
      const row = res.data.value
      const has = fieldValues.value.some((v) => v.id === row.id)
      fieldValues.value = has
        ? fieldValues.value.map((v) => (v.id === row.id ? row : v))
        : fieldValues.value.concat(row)
      const person = res.data.person
      if (person) persons.value = persons.value.map((p) => (p.id === person.id ? person : p))
    }
    return res
  }

  /** Cite / state confidence on a relationship. */
  async function citeRelationship(id, patch) {
    const res = await api.invoke('relationships:update', { id, ...plain(patch) })
    if (res.success)
      relationships.value = relationships.value.map((r) => (r.id === id ? res.data : r))
    return res
  }

  // The library dialog: { focusId?, query?, pick?: { ids, onPick } } | null.
  const sourcesLibrary = ref(null)
  function openSources(opts = {}) {
    sourcesLibrary.value = { ...opts, at: Date.now() }
  }
  function closeSources() {
    sourcesLibrary.value = null
  }

  // The graph's Certainty lens — a per-viewer toggle (like the other lenses
  // it is a way of looking, not data).
  const certaintyLens = ref(false)
  try {
    certaintyLens.value = localStorage.getItem(LENS_KEY) === '1'
  } catch {
    /* storage unavailable */
  }
  function setCertaintyLens(on) {
    certaintyLens.value = !!on
    try {
      localStorage.setItem(LENS_KEY, on ? '1' : '0')
    } catch {
      /* storage unavailable */
    }
  }

  return {
    sources,
    sourceById,
    sourceUsage,
    refreshSources,
    saveSource,
    deleteSource,
    citeValue,
    citeRelationship,
    sourcesLibrary,
    openSources,
    closeSources,
    certaintyLens,
    setCertaintyLens
  }
}
