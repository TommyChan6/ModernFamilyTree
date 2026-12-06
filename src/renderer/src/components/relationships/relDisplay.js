// Display helpers shared by the Relationships view and its virtualized rows
// (RelRow.vue): type colours/labels, role labels, glyphs and avatar grounds.
// Each reads the store (theme, palette, relationship-type registry) so a
// caller's render effect re-runs when those change.
import { useMainStore } from '../../store/index.js'
import { translate as tr } from '../../i18n'
import { relRoleLabel, relStatusLabel, relTypeLabel } from '../../lib/dataLabels'
import { inkAvatarBg, inkRelColor, inkRelGlyph, isRomanticType } from '../ui/inkChrome'
import { medievalAvatarBg } from '../../lib/medievalArt'

export const PERSON_ICON_PATH =
  'M12 12.5c2.49 0 4.5-2.01 4.5-4.5S14.49 3.5 12 3.5 7.5 5.51 7.5 8s2.01 4.5 4.5 4.5zm0 2.25c-3 0-9 1.51-9 4.5V22h18v-2.75c0-2.99-6-4.5-9-4.5z'

// One shared set of helpers: the store is an app singleton, so every row can
// reuse the same closures instead of building nine per mounted row.
let shared = null
export function useRelDisplay() {
  return (shared ||= makeRelDisplay(useMainStore()))
}

function makeRelDisplay(store) {
  function avatarGradient(gender, id) {
    if (store.isInk) return inkAvatarBg(gender)
    if (store.isMedieval) return medievalAvatarBg(gender, id) // their coat of arms
    // The shared palette's gender colours (Style Studio), deepened toward the corner.
    const gs = store.graphSettings
    const c =
      (gender === 'male' ? gs.maleColor : gender === 'female' ? gs.femaleColor : gs.unknownColor) ||
      '#5c6bc0'
    return `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 68%, #000))`
  }

  function defOf(type) {
    return store.relTypeByKey.get(type)
  }
  function baseMeta(type) {
    const gs = store.graphSettings
    // The legacy trio keeps following the Style panel's colors.
    if (type === 'spouse') return { label: tr('personModal.kin.spouse'), color: gs.spouseColor }
    if (type === 'adopted') return { label: tr('data.relTypes.adopted'), color: gs.adoptedColor }
    if (type === 'parent_child') {
      return { label: tr('relsView.parentOf'), color: gs.parentChildColor }
    }
    const def = defOf(type)
    return { label: relTypeLabel(def) || type, color: def?.color || gs.parentChildColor }
  }
  function meta(type) {
    const m = baseMeta(type)
    return { ...m, color: inkRelColor(type, m.color, store.isInk) }
  }
  // Ink theme: romantic bonds are drawn as the red thread of fate (红线), and
  // every pill is stamped with the type's brushed character.
  function inkThread(rel) {
    return store.isInk && isRomanticType(rel.type)
  }
  function relGlyph(type) {
    return store.isInk ? inkRelGlyph(type, defOf(type)?.label) : ''
  }
  function isDirected(type) {
    const def = defOf(type)
    return def ? def.directed : type !== 'spouse'
  }
  function isDashed(type) {
    if (type === 'adopted') return true
    const def = defOf(type)
    return !!def && def.weight < 0.5 && type !== 'parent_child' && type !== 'spouse'
  }
  function connLabel(rel) {
    if (rel.label) return rel.label // per-edge custom label wins
    if (rel.type === 'spouse') {
      return rel.status === 'divorced' ? relStatusLabel('divorced') : tr('personForm.married')
    }
    if (rel.type === 'parent_child') return tr('relsView.parentOf')
    if (rel.type === 'adopted') return tr('data.relTypes.adopted')
    return meta(rel.type).label
  }
  function roleLabel(type, side) {
    if (type === 'spouse') return tr('relsView.partner')
    const def = defOf(type)
    if (!def) return side === 'a' ? tr('personModal.kin.parent') : tr('personModal.kin.child')
    if (def.directed) return relRoleLabel(def, side) || relTypeLabel(def)
    return relTypeLabel(def)
  }

  return {
    avatarGradient,
    defOf,
    meta,
    inkThread,
    relGlyph,
    isDirected,
    isDashed,
    connLabel,
    roleLabel
  }
}
