// The person form's draft of a trait history (see TraitHistory.vue).
// draft[fieldId].history = [{ id, value, timeframe }] in a STABLE order (the
// rows' chronological order when the form opened, new periods appended) so
// the editor's rows don't jump while a year is typed; null = the trait has
// no history draft yet and reads its single value / timeframe instead.

import { sortEntries, setCurrentValue } from '../../../../shared/timeframes'
import { historyCount } from '../../../../shared/timeframeOps'
import { useMainStore } from '../../store/index.js'
import { confirmDialog } from '../../lib/dialogs.js'
import { translate } from '../../i18n'
import { fieldLabel } from '../../lib/dataLabels'

const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))

/** Draft entries from stored rows (chronological). */
export function historyFromRows(rows) {
  return sortEntries(rows || []).map((r) => ({
    id: r.id,
    value: clone(r.value),
    timeframe: clone(r.timeframe)
  }))
}

/** The entries a draft stands for. */
export function draftEntries(draft) {
  if (Array.isArray(draft?.history)) return draft.history
  if (draft && (draft.value != null || draft.timeframe)) {
    return [{ id: 'current', value: draft.value, timeframe: draft.timeframe ?? null }]
  }
  return []
}

/** The main trait input changed on a trait with timeframes: the CURRENT
 *  period takes the value (an empty history gains one timeless period).
 *  Returns the draft patch. */
export function onTraitValue(draft, value) {
  if (!Array.isArray(draft?.history)) return { value }
  const history = setCurrentValue(draft.history, value, () => `new-${Date.now().toString(36)}`)
  return { value, history }
}

/** Confirm turning timeframes off when anyone has a history of this trait
 *  (each keeps their current value). true = go ahead. */
export async function confirmTimeframeOff(def) {
  const store = useMainStore()
  const n = historyCount(store.fieldValues, def.id)
  if (!n) return true
  return confirmDialog({
    title: translate('timeframes.offTitle', { name: fieldLabel(def) }),
    message: translate('timeframes.offBody', { count: n }) + ' ' + translate('dialog.undoHint'),
    confirmLabel: translate('timeframes.offConfirm'),
    icon: 'history'
  })
}

/** One person's rows per field: Map(fieldId → rows). */
export function historyRowsOf(values, personId) {
  const out = new Map()
  for (const v of values) {
    if (v.person_id !== personId) continue
    const list = out.get(v.field_id)
    if (list) list.push(v)
    else out.set(v.field_id, [v])
  }
  return out
}
