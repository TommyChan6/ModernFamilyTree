// The Timeline's action-wheel catalog — pure (no Vue / store / DOM).
//
// Slots name the SAME tools as the Edit rail and keys 1–6 (timelineEdit.js
// TIMELINE_TOOLS: add, child, link, event, retime, delete) — picking one on the
// wheel just sets the view's `tool`, so the rail, the keys, the HUD and the
// wheel always agree. On top come wheel-only verbs the timeline already has:
//   { kind: 'trace' }     — a mode: click a life, then another → the chain lights
//   { kind: 'kinship' }   — one-shot: the kinship lens through the selected life
//                           (no selection: opens / closes the Kinship pane)
//   { kind: 'timeDrag' }  — one-shot: toggles Time drag (shared with the graph)
//   { kind: 'select' }    — one-shot: back to plain selecting (no tool)
// Labels are translated through the injected `t` at resolve time, so callers
// resolve inside a computed and a language switch re-resolves every slot.

import type { ResolvedWheelSlot, WheelSlotDesc } from './wheelCore'
import { WHEEL_SLOT_COUNT, normalizeSlots } from './wheelCore'

/** The tool ids the Edit rail owns (mirrors TIMELINE_TOOLS in timelineEdit.js). */
export const TIMELINE_TOOL_IDS = ['add', 'child', 'link', 'event', 'retime', 'delete'] as const

/** Wheel-only kinds: [kind, icon, colour, one-shot?]. */
const EXTRA: Record<string, { icon: string; color: string; action: boolean }> = {
  trace: { icon: 'route', color: '#6c8ef5', action: false },
  kinship: { icon: 'dna', color: '#f06292', action: true },
  timeDrag: { icon: 'calendar-clock', color: '#f5a623', action: true },
  select: { icon: 'mouse-pointer-2', color: '#8a93a6', action: true }
}
export const TIMELINE_WHEEL_EXTRA_KINDS = Object.keys(EXTRA)

/** Every kind the timeline wheel can hold, in the config editor's card order. */
export const TIMELINE_WHEEL_KINDS = [...TIMELINE_TOOL_IDS, ...TIMELINE_WHEEL_EXTRA_KINDS]

export const DEFAULT_TIMELINE_SLOTS: WheelSlotDesc[] = [
  { kind: 'add' }, // N — a new life begins
  { kind: 'child' }, // NE
  { kind: 'link' }, // E
  { kind: 'event' }, // SE
  { kind: 'delete' }, // S — destructive points down, as on the graph
  { kind: 'retime' }, // SW
  { kind: 'trace' }, // W
  { kind: 'kinship' } // NW
]

export interface TimelineTool {
  id: string
  icon: string
  color: string
  key?: string
  labelKey: string
  hintKey: string
}

export interface TimelineWheelEnv {
  t: (key: string, params?: Record<string, unknown>) => string
  /** TIMELINE_TOOLS (passed in so this module stays free of the JS one). */
  tools: readonly TimelineTool[]
  /** Live state of the toggles, so their sectors read "on". */
  on?: { timeDrag?: boolean; kinship?: boolean }
  /** A visited tree: editing tools resolve disabled. */
  readOnly?: boolean
}

export interface TimelineResolvedSlot extends ResolvedWheelSlot {
  /** The rail tool this slot drives (null for wheel-only kinds). */
  tool?: string | null
  /** The rail key (1–6) shown in the HUD. */
  key?: string | null
  on?: boolean
}

/** True when a kind is one of the rail's tools (the wheel just sets `tool`). */
export function isTimelineTool(kind: string | null | undefined): boolean {
  return !!kind && (TIMELINE_TOOL_IDS as readonly string[]).includes(kind)
}

/** Resolve a stored slot into display + behaviour info. */
export function resolveTimelineSlot(
  slot: WheelSlotDesc,
  env: TimelineWheelEnv
): TimelineResolvedSlot {
  const { t } = env
  const empty: TimelineResolvedSlot = {
    id: 'empty',
    empty: true,
    slot: null,
    label: t('graphWheel.addMode'),
    icon: 'plus',
    color: null
  }
  if (!slot || typeof slot.kind !== 'string') return empty
  const kind = slot.kind
  if (isTimelineTool(kind)) {
    const tool = env.tools.find((x) => x.id === kind)
    if (!tool) return empty
    return {
      id: kind,
      kind,
      slot: { kind },
      tool: kind,
      key: tool.key || null,
      label: t(tool.labelKey),
      hint: t(tool.hintKey),
      icon: tool.icon,
      color: tool.color,
      edits: true,
      disabled: !!env.readOnly,
      disabledHint: t('viewWheel.readOnly')
    }
  }
  const meta = EXTRA[kind]
  if (!meta) return empty
  const on =
    kind === 'timeDrag' ? !!env.on?.timeDrag : kind === 'kinship' ? !!env.on?.kinship : false
  const res: TimelineResolvedSlot = {
    id: kind,
    kind,
    slot: { kind },
    tool: null,
    label: t(`viewWheel.timeline.${kind}.label`),
    hint: t(`viewWheel.timeline.${kind}.hint`),
    icon: meta.icon,
    color: meta.color,
    action: meta.action,
    on
  }
  // Time drag retimes lives — an edit, so a visited tree refuses it.
  if (kind === 'timeDrag') {
    res.edits = true
    res.disabled = !!env.readOnly
    res.disabledHint = t('viewWheel.readOnly')
  }
  return res
}

/** Resolve a whole stored layout (or null → defaults) into 8 display slots. */
export function resolveTimelineSlots(
  stored: unknown,
  env: TimelineWheelEnv
): TimelineResolvedSlot[] {
  const raw = normalizeSlots(stored, DEFAULT_TIMELINE_SLOTS)
  return raw.slice(0, WHEEL_SLOT_COUNT).map((s) => resolveTimelineSlot(s, env))
}
