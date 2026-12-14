// Shared verbs of the media UI: report what an add did, and the drop-files-
// onto-a-profile behaviour (useMediaDrop).

import { ref } from 'vue'
import { api } from '../../api'
import { useMainStore } from '../../store/index.js'
import { toast } from '../../lib/dialogs.js'
import { translate as t } from '../../i18n'
import { MEDIA_FILE_MAX, formatBytes, mediaKindOf } from '../../../../shared/media'

const PLAN_LIMIT_RE = /plan limit reached/i

/** Toast the outcome of store.addMedia / pickAndAddMedia. Plan-limit
 *  refusals are left to the app-wide upgrade toast (api onPlanLimit). */
export function reportAddResults(results) {
  if (!results?.length) return
  const ok = results.filter((r) => r.success).length
  const failed = results.find((r) => !r.success)
  if (ok) {
    toast(ok === 1 ? t('media.addedOne') : t('media.addedMany', { n: ok }), {
      tone: 'success',
      icon: 'paperclip'
    })
  }
  if (failed && !PLAN_LIMIT_RE.test(failed.error || '')) {
    const err = failed.error || ''
    const msg = /too large/i.test(err)
      ? t('media.tooLarge', { size: formatBytes(MEDIA_FILE_MAX) })
      : /unsupported/i.test(err)
        ? t('media.unsupported')
        : t('media.failed')
    toast(msg, { tone: 'error' })
  }
}

const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files')

/** Drop audio / video / PDF files onto a person's profile to attach them.
 *  Returns `active` (a file is over the target) and the three handlers. */
export function useMediaDrop(personIdOf) {
  const store = useMainStore()
  const active = ref(false)
  let depth = 0

  function over(e) {
    if (store.readOnly || !hasFiles(e) || !personIdOf()) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    active.value = true
  }
  function enter(e) {
    if (store.readOnly || !hasFiles(e)) return
    depth++
  }
  function leave(e) {
    if (!hasFiles(e)) return
    depth = Math.max(0, depth - 1)
    if (!depth) active.value = false
  }
  async function drop(e) {
    if (store.readOnly || !hasFiles(e)) return
    e.preventDefault()
    depth = 0
    active.value = false
    const personId = personIdOf()
    if (!personId) return
    const files = Array.from(e.dataTransfer.files || [])
    const usable = files.filter((f) => mediaKindOf(f.type, f.name))
    if (!usable.length) {
      toast(t('media.dropUnsupported'), { tone: 'warning' })
      return
    }
    const picks = usable.map((f) => api.stageMediaFile(f)).filter(Boolean)
    if (!picks.length) {
      toast(t('media.failed'), { tone: 'error' })
      return
    }
    reportAddResults(await store.addMedia(personId, picks))
  }
  return { active, over, enter, leave, drop }
}
