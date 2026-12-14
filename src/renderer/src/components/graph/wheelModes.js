// The action wheel's mode catalog — pure, no store/D3/Three dependency.
//
// The wheel has eight directional slots (N, clockwise through NW). Each slot
// holds a small descriptor of an EDIT MODE the canvas can enter:
//   { kind: 'add' }                  — click empty canvas to create a person
//   { kind: 'delete' }               — click a node/bond, click again to confirm
//   { kind: 'link', type: 'friends' }— click two people in a row to bond them
//   { kind: 'tag', tagId: '…' }      — click people to toggle a tag
//   { kind: 'paint', color: '#…' }   — click people to tint their node
//   { kind: 'pin' }                  — click people to pin / release them
//   { kind: 'end' }                  — click a bond to mark it ended
//   { kind: 'swap' }                 — click a directed bond to flip it
//   { kind: 'retime' }               — Birth layout: drag people up/down to
//                                      change their birth year (death stays)
//   { kind: 'shape' }                — add / move / remove break points on
//                                      lines; smooth bends or corners
//   null                             — empty slot (release opens the editor)
//
// `resolveWheelSlot` turns a stored descriptor into everything the UI needs
// (label/icon/color/hint + gating), validating that referenced relationship
// types / tags still exist. Sector geometry lives in ../wheel/wheelCore.ts (shared
// by the timeline and groups wheels) and is re-exported below. This is the
// GRAPH catalog; wheel/timelineWheel.ts and wheel/groupsWheel.ts are the others.

import { hasIcon } from '../ui/icons.js'
import { translate as t } from '../../i18n'
import { relTypeLabel, nounLabel, defaultNameLabel } from '../../lib/dataLabels'
import { WHEEL_SLOT_COUNT } from '../wheel/wheelCore'

// The geometry + slot count are shared by every view's wheel (wheel/wheelCore.ts);
// re-exported so graph callers keep importing from here.
export {
  WHEEL_SLOT_COUNT,
  WHEEL_DIRECTIONS,
  sectorAngle,
  sectorFromPoint,
  sectorPath,
  sectorCentroid,
  sectorUnit
} from '../wheel/wheelCore'

// Same accent presets the Groups view and the action pane offer.
export const WHEEL_PAINT_COLORS = [
  '#6c8ef5',
  '#f06292',
  '#f5a623',
  '#4caf72',
  '#a06cf5',
  '#26c6da',
  '#ef5350',
  '#8a93a6'
]

export const DEFAULT_WHEEL_SLOTS = [
  { kind: 'add' }, // N — grow the tree
  { kind: 'link', type: 'parent_child' }, // NE
  { kind: 'link', type: 'spouse' }, // E
  { kind: 'link', type: 'friends' }, // SE
  { kind: 'delete' }, // S — destructive points down
  { kind: 'pin' }, // SW
  { kind: 'paint', color: '#f5a623' }, // W
  null // NW — an open invitation to customize
]

// Icons are names from components/ui/icons.js (rendered by UiIcon / drawIcon).
const KIND_META = {
  add: { icon: 'plus', color: '#4caf72' },
  delete: { icon: 'trash-2', color: '#ef5350' },
  pin: { icon: 'pin', color: '#f5a623' },
  paint: { icon: 'paintbrush', color: '#a06cf5' },
  tag: { icon: 'tag', color: '#26c6da' },
  end: { icon: 'hourglass', color: '#8a93a6' },
  swap: { icon: 'arrow-right-left', color: '#26c6da' },
  retime: { icon: 'move-vertical', color: '#26c6da' },
  shape: { icon: 'pen-tool', color: '#f06292' },
  link: { icon: 'link', color: '#6c8ef5' }
}

/** A stored icon (tag icon / relationship glyph — a name or a legacy glyph)
 *  when it resolves to a real icon, else the kind's fallback. */
function iconOr(value, fallback) {
  return value && hasIcon(value) ? value : fallback
}

/** The legacy trio reads its color from the Style panel; every other type
 *  carries its own swatch (mirrors relTypeColor in the canvas / action pane). */
function linkTypeColor(def, graphSettings) {
  const gs = graphSettings || {}
  if (def.key === 'spouse') return gs.spouseColor || KIND_META.link.color
  if (def.key === 'adopted') return gs.adoptedColor || KIND_META.link.color
  if (def.key === 'parent_child') return gs.parentChildColor || KIND_META.link.color
  return def.color || gs.parentChildColor || KIND_META.link.color
}

/**
 * Resolve a stored slot descriptor into display + gating info for the wheel,
 * the HUD chip and the config editor.
 *
 * env: { relTypeByKey: Map, tagById: Map, graphSettings, caps, noun }
 * Returns { id, kind, slot, label, icon, color, hint, empty?, disabled?, disabledHint? }
 */
export function resolveWheelSlot(slot, env) {
  // Labels are translated here, at resolve time — callers resolve inside a
  // computed, so a language switch re-resolves every slot.
  const noun = nounLabel(env.noun).toLowerCase()
  const empty = {
    id: 'empty',
    empty: true,
    slot: null,
    label: t('graphWheel.addMode'),
    icon: 'plus'
  }
  if (!slot || !slot.kind) return { ...empty, color: null }
  const meta = KIND_META[slot.kind] || KIND_META.link
  const base = {
    id: slot.kind,
    kind: slot.kind,
    slot,
    icon: meta.icon,
    color: meta.color,
    label: slot.kind,
    hint: ''
  }
  switch (slot.kind) {
    case 'add':
      return {
        ...base,
        label: t('graphWheel.kinds.add.label', { noun }),
        hint: t('graphWheel.kinds.add.hint', { noun })
      }
    case 'delete':
      return {
        ...base,
        label: t('graphWheel.kinds.delete.label'),
        hint: t('graphWheel.kinds.delete.hint')
      }
    case 'pin':
      return {
        ...base,
        label: t('graphWheel.kinds.pin.label'),
        hint: t('graphWheel.kinds.pin.hint')
      }
    case 'end':
      return {
        ...base,
        label: t('graphWheel.kinds.end.label'),
        hint: t('graphWheel.kinds.end.hint')
      }
    case 'swap':
      return {
        ...base,
        label: t('graphWheel.kinds.swap.label'),
        hint: t('graphWheel.kinds.swap.hint')
      }
    case 'retime':
      return {
        ...base,
        label: t('graphWheel.kinds.retime.label'),
        hint: t('graphWheel.kinds.retime.hint')
      }
    case 'shape':
      // Break points on lines (graph/linkShapeEditor.js) — a look, so Simple mode
      // (no Style) keeps it off like paint.
      return {
        ...base,
        label: t('graphWheel.kinds.shape.label'),
        hint: t('graphWheel.kinds.shape.hint'),
        disabled: env.caps && env.caps.style === 'none',
        disabledHint: t('graphWheel.kinds.shape.disabled')
      }
    case 'paint': {
      const color = slot.color || WHEEL_PAINT_COLORS[2]
      return {
        ...base,
        id: `paint:${color}`,
        color,
        label: t('graphWheel.kinds.paint.label'),
        hint: t('graphWheel.kinds.paint.hint'),
        disabled: env.caps && env.caps.style === 'none',
        disabledHint: t('graphWheel.kinds.paint.disabled')
      }
    }
    case 'tag': {
      const tag = env.tagById?.get(slot.tagId)
      if (!tag) return empty
      const label = defaultNameLabel(tag.label)
      return {
        ...base,
        id: `tag:${tag.id}`,
        icon: iconOr(tag.icon, meta.icon),
        color: tag.color || meta.color,
        label,
        hint: t('graphWheel.kinds.tag.hint', { tag: label }),
        disabled: env.caps ? !env.caps.tags : false,
        disabledHint: t('graphWheel.kinds.tag.disabled')
      }
    }
    case 'link': {
      const def = env.relTypeByKey?.get(slot.type)
      if (!def) return empty
      const gated = env.caps && !env.caps.relTypePicker && def.band !== 'family'
      const label = relTypeLabel(def)
      return {
        ...base,
        id: `link:${def.key}`,
        icon: iconOr(def.glyph, meta.icon),
        color: linkTypeColor(def, env.graphSettings),
        label,
        hint: t('graphWheel.kinds.link.hint', { type: label.toLowerCase() }),
        disabled: !!gated,
        disabledHint: t('graphWheel.kinds.link.disabled')
      }
    }
    default:
      return empty
  }
}

/** Resolve a whole stored config (or null → defaults) into 8 display slots. */
export function resolveWheelSlots(stored, env) {
  const raw =
    Array.isArray(stored) && stored.length === WHEEL_SLOT_COUNT ? stored : DEFAULT_WHEEL_SLOTS
  return raw.map((s) => resolveWheelSlot(s, env))
}
