import { ref, computed } from 'vue'
import { api } from '../api'
import { mediaIndex } from '../../../shared/media'

// The media-attachments slice of the main store (src/shared/media.ts; UI in
// components/media/). Kept in its own module so the store file only carries
// the hooks: `loadMedia()` with the project's other slices, `reloadMedia()`
// after undo/redo, `dropMediaOf(gone)` after people are deleted.
//
// Rows are REPLACED, never edited in place (big-array watchers use deep: 1).

export function createMediaSlice({ adoptRows, refreshUsage, readOnly }) {
  /** The active project's attachments (MediaRecord rows). */
  const media = ref([])
  /** person id → their attachments, in display order. */
  const mediaOf = computed(() => mediaIndex(media.value))
  /** The attachment open in the viewer: { id, list: [ids] } or null. */
  const mediaViewer = ref(null)
  /** The last attachment added: { id, at } — its tile plays an entrance. */
  const mediaArrival = ref(null)

  const plain = (v) => JSON.parse(JSON.stringify(v))

  async function loadMedia() {
    const res = await api.invoke('media:getAll')
    // (A backend without media channels simply shows none.)
    media.value = res.success ? res.data : []
  }

  async function reloadMedia() {
    const res = await api.invoke('media:getAll')
    if (res.success) adoptRows(media, res.data)
  }

  function upsert(row) {
    const i = media.value.findIndex((m) => m.id === row.id)
    media.value = i === -1 ? [...media.value, row] : media.value.map((m, j) => (j === i ? row : m))
  }

  /** Attach picked files ({ src, name, size, mime } — from media:openDialog
   *  or api.stageMediaFile) to a person. Each file is its own undo step; the
   *  results come back in order (a refusal stops the batch). */
  async function addMedia(personId, picks, extra = {}) {
    const out = []
    for (const pick of picks || []) {
      const res = await api.invoke('media:add', plain({ personId, ...pick, ...extra }))
      out.push(res)
      if (!res.success) break
      upsert(res.data)
      mediaArrival.value = { id: res.data.id, at: performance.now() }
    }
    if (out.some((r) => r.success)) refreshUsage?.()
    return out
  }

  /** Open the native / browser picker, then attach what was picked. */
  async function pickAndAddMedia(personId) {
    if (readOnly.value) return []
    const dlg = await api.invoke('media:openDialog')
    if (!dlg.success || !dlg.data?.length) return []
    return addMedia(personId, dlg.data)
  }

  async function updateMedia(patch) {
    const res = await api.invoke('media:update', plain(patch))
    if (res.success) upsert(res.data)
    return res
  }

  /** Remember what the player measured (not an undo step; never in a visit). */
  async function probeMedia(id, probe) {
    if (readOnly.value) return null
    const res = await api.invoke('media:probe', plain({ id, ...probe }))
    if (res.success) upsert(res.data)
    return res
  }

  async function deleteMedia(id) {
    const res = await api.invoke('media:delete', { id })
    if (res.success) {
      media.value = media.value.filter((m) => m.id !== id)
      if (mediaViewer.value?.id === id) mediaViewer.value = null
      refreshUsage?.()
    }
    return res
  }

  /** Mirror the server's person cascade. */
  function dropMediaOf(gone) {
    if (media.value.some((m) => gone.has(m.person_id))) {
      media.value = media.value.filter((m) => !gone.has(m.person_id))
    }
  }

  function openMediaViewer(id, list = null) {
    const ids = list || [id]
    mediaViewer.value = { id, list: ids }
  }
  function closeMediaViewer() {
    mediaViewer.value = null
  }

  return {
    media,
    mediaOf,
    mediaViewer,
    mediaArrival,
    loadMedia,
    reloadMedia,
    addMedia,
    pickAndAddMedia,
    updateMedia,
    probeMedia,
    deleteMedia,
    dropMediaOf,
    openMediaViewer,
    closeMediaViewer
  }
}
