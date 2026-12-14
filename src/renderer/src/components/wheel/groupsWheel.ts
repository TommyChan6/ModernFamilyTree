// The Groups view's action-wheel catalog — pure (no Vue / store / DOM).
//
// A Group is a tag placed in the active groups scene; membership is the shared
// entity_tags join. Every mode below runs an existing store action:
//   { kind: 'add' }                — click empty space: a new person (inside a
//                                    group's zone they join it)
//   { kind: 'assign' }             — click a person, then a group: they join it
//   { kind: 'remove' }             — click a member: they leave the group they
//                                    sit in (the one under the cursor)
//   { kind: 'join', tagId: '…' }   — click people to toggle one group's membership
//   { kind: 'newGroup' }           — click empty space: a new group right there
//   { kind: 'place' }              — click empty space: put an existing tag there
//   { kind: 'unplace' }            — click a group: take it off this scene (the
//                                    tag and its members are kept)
//   { kind: 'paint', color: '#…' } — click a group to recolour it
//   { kind: 'edit' }               — click a group: its name / colour / icon card
//   { kind: 'delete' }             — click a person, click again to confirm
// Labels are translated through the injected `t` at resolve time.

import type { ResolvedWheelSlot, WheelSlotDesc } from './wheelCore'
import { WHEEL_SLOT_COUNT, normalizeSlots } from './wheelCore'

const KIND_META: Record<string, { icon: string; color: string }> = {
  add: { icon: 'user-plus', color: '#4caf72' },
  assign: { icon: 'log-in', color: '#6c8ef5' },
  remove: { icon: 'log-out', color: '#f5a623' },
  join: { icon: 'tag', color: '#26c6da' },
  newGroup: { icon: 'circle-plus', color: '#a06cf5' },
  place: { icon: 'layers', color: '#26c6da' },
  unplace: { icon: 'eye-off', color: '#8a93a6' },
  paint: { icon: 'paint-bucket', color: '#a06cf5' },
  edit: { icon: 'square-pen', color: '#6c8ef5' },
  delete: { icon: 'trash-2', color: '#ef5350' }
}

/** Kinds that need no parameter, in the config editor's card order. */
export const GROUPS_WHEEL_CORE_KINDS = [
  'add',
  'assign',
  'remove',
  'newGroup',
  'place',
  'unplace',
  'edit',
  'delete'
]
/** Every kind the groups wheel understands. */
export const GROUPS_WHEEL_KINDS = [...GROUPS_WHEEL_CORE_KINDS, 'join', 'paint']

/** What each kind's click lands on: people, groups or empty space. */
export const GROUPS_WHEEL_TARGET: Record<string, 'person' | 'group' | 'space' | 'person>group'> = {
  add: 'space',
  assign: 'person>group',
  remove: 'person',
  join: 'person',
  newGroup: 'space',
  place: 'space',
  unplace: 'group',
  paint: 'group',
  edit: 'group',
  delete: 'person'
}

export const DEFAULT_GROUPS_SLOTS: WheelSlotDesc[] = [
  { kind: 'add' }, // N — grow the cast
  { kind: 'assign' }, // NE
  { kind: 'remove' }, // E
  { kind: 'newGroup' }, // SE
  { kind: 'delete' }, // S — destructive points down, as on the graph
  { kind: 'unplace' }, // SW
  { kind: 'paint', color: '#f5a623' }, // W
  null // NW — an open invitation to customize
]

export interface GroupsWheelEnv {
  t: (key: string, params?: Record<string, unknown>) => string
  /** Tag id → { id, label, color, icon } (a 'join' slot names one). */
  tagById?: Map<string, { id: string; label?: string; color?: string; icon?: string }>
  /** The person noun, already translated + lower-cased ("person", "character"). */
  noun?: string
  /** Display name for a stored tag label (dataLabels.defaultNameLabel). */
  tagLabel?: (label: string | undefined) => string
  /** True when `icon` resolves to a real icon name (ui/icons.js hasIcon). */
  hasIcon?: (icon: string) => boolean
  readOnly?: boolean
}

export interface GroupsResolvedSlot extends ResolvedWheelSlot {
  target?: 'person' | 'group' | 'space' | 'person>group'
}

/** Resolve a stored slot into display + behaviour info. */
export function resolveGroupsSlot(slot: WheelSlotDesc, env: GroupsWheelEnv): GroupsResolvedSlot {
  const { t } = env
  const noun = env.noun || 'person'
  const empty: GroupsResolvedSlot = {
    id: 'empty',
    empty: true,
    slot: null,
    label: t('graphWheel.addMode'),
    icon: 'plus',
    color: null
  }
  if (!slot || typeof slot.kind !== 'string') return empty
  const kind = slot.kind
  const meta = KIND_META[kind]
  if (!meta) return empty
  const base: GroupsResolvedSlot = {
    id: kind,
    kind,
    slot: { kind },
    icon: meta.icon,
    color: meta.color,
    label: t(`viewWheel.groups.${kind}.label`, { noun }),
    hint: t(`viewWheel.groups.${kind}.hint`, { noun }),
    target: GROUPS_WHEEL_TARGET[kind],
    edits: true,
    disabled: !!env.readOnly,
    disabledHint: t('viewWheel.readOnly')
  }
  if (kind === 'paint') {
    const color = typeof slot.color === 'string' && slot.color ? slot.color : '#f5a623'
    return { ...base, id: `paint:${color}`, slot: { kind, color }, color }
  }
  if (kind === 'join') {
    const tag = typeof slot.tagId === 'string' ? env.tagById?.get(slot.tagId) : null
    if (!tag) return empty
    const label = env.tagLabel ? env.tagLabel(tag.label) : tag.label || ''
    const icon = tag.icon && (!env.hasIcon || env.hasIcon(tag.icon)) ? tag.icon : meta.icon
    return {
      ...base,
      id: `join:${tag.id}`,
      slot: { kind, tagId: tag.id },
      icon,
      color: tag.color || meta.color,
      label,
      hint: t('viewWheel.groups.join.hint', { group: label })
    }
  }
  return base
}

/** Resolve a whole stored layout (or null → defaults) into 8 display slots. */
export function resolveGroupsSlots(stored: unknown, env: GroupsWheelEnv): GroupsResolvedSlot[] {
  const raw = normalizeSlots(stored, DEFAULT_GROUPS_SLOTS)
  return raw.slice(0, WHEEL_SLOT_COUNT).map((s) => resolveGroupsSlot(s, env))
}

/**
 * Which group a person click in `remove` mode means: the zone under the cursor
 * when they belong to it, else their only group, else null (ambiguous — the
 * view asks the user to click inside the group they should leave).
 */
export function groupToLeave(
  memberships: readonly string[],
  zoneUnderCursor: string | null | undefined
): string | null {
  if (zoneUnderCursor && memberships.includes(zoneUnderCursor)) return zoneUnderCursor
  return memberships.length === 1 ? memberships[0] : null
}
