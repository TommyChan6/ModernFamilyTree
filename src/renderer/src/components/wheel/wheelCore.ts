// The action wheel's view-agnostic core — pure, no Vue / store / DOM.
//
// Every view that offers the radial edit-mode wheel (graph, timeline, groups)
// shares this: eight directional slots, the sector geometry the wheel and the
// config editor both draw, stored-slot normalisation, the per-view settings
// key, the header Edit rail's de-duplicated mode list and the hold-key gate.
// Each view brings its own CATALOG (graph/wheelModes.js, timelineWheel.ts,
// groupsWheel.ts) that resolves a stored slot descriptor into display info.

export const WHEEL_SLOT_COUNT = 8

export const WHEEL_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

export type WheelView = 'graph' | 'timeline' | 'groups'
export const WHEEL_VIEWS: WheelView[] = ['graph', 'timeline', 'groups']

/** A stored slot: a small JSON descriptor (`{ kind, …params }`) or null = empty. */
export type WheelSlotDesc = { kind: string; [k: string]: unknown } | null

/** What every catalog's resolver hands the wheel, the HUD, the rail and the editor. */
export interface ResolvedWheelSlot {
  id: string
  kind?: string
  slot: WheelSlotDesc
  label: string
  icon: string
  color: string | null
  hint?: string
  empty?: boolean
  disabled?: boolean
  disabledHint?: string
  /** One-shot: picking it runs a verb (a toggle) instead of entering a mode. */
  action?: boolean
  /** The verb edits data (hidden / refused while visiting a tree read-only). */
  edits?: boolean
}

// ── Settings ────────────────────────────────────────────────────────────────

/** The per-project settings key a view's slot layout is saved under. The graph
 *  keeps the original `wheelSlots` key (back-compat); the others get their own. */
export function wheelSettingKey(view: WheelView): string {
  return view === 'graph' ? 'wheelSlots' : `wheelSlots:${view}`
}

/** Parse a saved slot layout (JSON string) — null / garbage → null (= defaults). */
export function parseWheelSlots(raw: unknown): WheelSlotDesc[] | null {
  if (raw == null || raw === '') return null
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(v) ? (v as WheelSlotDesc[]) : null
  } catch {
    return null
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

/** A stored layout when it is a well-formed 8-slot array (each slot an object
 *  with a string `kind`, or null), else the defaults — always a fresh copy. */
export function normalizeSlots(
  stored: unknown,
  defaults: readonly WheelSlotDesc[]
): WheelSlotDesc[] {
  const ok =
    Array.isArray(stored) &&
    stored.length === WHEEL_SLOT_COUNT &&
    stored.every((s) => s === null || (s && typeof s === 'object' && typeof s.kind === 'string'))
  return clone((ok ? stored : defaults) as WheelSlotDesc[])
}

/** Write `slot` into direction `idx` of a layout, returning a new array. */
export function assignSlot(
  stored: unknown,
  defaults: readonly WheelSlotDesc[],
  idx: number,
  slot: WheelSlotDesc
): WheelSlotDesc[] {
  const next = normalizeSlots(stored, defaults)
  if (idx >= 0 && idx < WHEEL_SLOT_COUNT) next[idx] = slot ? clone(slot) : null
  return next
}

/** The header Edit rail: the resolved slots minus empty ones and duplicates. */
export function railModes<T extends ResolvedWheelSlot>(slots: readonly T[]): T[] {
  const seen = new Set<string>()
  return slots.filter((s) => {
    if (!s || s.empty || seen.has(s.id)) return false
    seen.add(s.id)
    return true
  })
}

// ── The hold key ────────────────────────────────────────────────────────────

export interface WheelKeyLike {
  key: string
  shiftKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  metaKey?: boolean
}

/**
 * Which hold key (if any) a keydown opens the wheel with. `W` works anywhere on
 * the view (a bare-letter shortcut: off with Settings → General → Single-key
 * shortcuts, and never with Shift/Ctrl/Alt/Meta); Tab only while the canvas has
 * POINTER focus (a keyboard-focused canvas never captures Tab — WCAG 2.1.2) and
 * not as the second quick tap after a wheel tap (that one moves focus on).
 */
export function wheelOpenKey(
  e: WheelKeyLike,
  ctx: { singleKeyOk: boolean; pointerFocus: boolean; recentTabTap: boolean }
): 'tab' | 'w' | null {
  if (e.key === 'Tab') {
    if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return null
    if (!ctx.pointerFocus || ctx.recentTabTap) return null
    return 'tab'
  }
  if (e.key === 'w' || e.key === 'W') {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return null
    return ctx.singleKeyOk ? 'w' : null
  }
  return null
}

/** A release shorter than this is a TAP (toggles back out instead of committing). */
export const WHEEL_TAP_MS = 230

/** Keep the wheel (264 px + its tip) fully inside the view: centre clamped. */
export function clampWheelCenter(
  px: number | null | undefined,
  py: number | null | undefined,
  width: number,
  height: number
): { x: number; y: number } {
  const mx = 150,
    mTop = 168,
    mBot = 168
  const x = px ?? width / 2
  const y = py ?? height / 2
  return {
    x: Math.min(Math.max(x, mx), Math.max(mx, width - mx)),
    y: Math.min(Math.max(y, mTop), Math.max(mTop, height - mBot))
  }
}

// ── Sector geometry ─────────────────────────────────────────────────────────
// Slot 0 points up (north) and the ring runs clockwise. Each sector spans 45°,
// centred on its direction, with a small angular gap between neighbours.

/** The angle (radians) at the CENTRE of sector i, 0 = up, clockwise. */
export function sectorAngle(i: number): number {
  return (i * Math.PI) / 4 - Math.PI / 2
}

/** Which sector a pointer offset (dx, dy from the wheel centre) falls in,
 *  or null inside the dead zone. */
export function sectorFromPoint(dx: number, dy: number, deadZone = 28): number | null {
  if (Math.hypot(dx, dy) < deadZone) return null
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI // -180..180, 0 = east
  return (Math.round((deg + 90) / 45) + WHEEL_SLOT_COUNT) % WHEEL_SLOT_COUNT
}

/** SVG path for sector i as a donut wedge between radii r0..r1 (origin 0,0). */
export function sectorPath(i: number, r0: number, r1: number, gap = 0.045): string {
  const halfSpan = Math.PI / 8 - gap
  const c = sectorAngle(i)
  const a0 = c - halfSpan
  const a1 = c + halfSpan
  const p = (r: number, a: number) =>
    `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
  return [
    `M ${p(r0, a0)}`,
    `A ${r0} ${r0} 0 0 1 ${p(r0, a1)}`,
    `L ${p(r1, a1)}`,
    `A ${r1} ${r1} 0 0 0 ${p(r1, a0)}`,
    'Z'
  ].join(' ')
}

/** The centroid of sector i at radius r (for icon placement). */
export function sectorCentroid(i: number, r: number): { x: number; y: number } {
  const a = sectorAngle(i)
  return { x: r * Math.cos(a), y: r * Math.sin(a) }
}

/** Unit direction of sector i — the highlight nudge direction. */
export function sectorUnit(i: number): { x: number; y: number } {
  const a = sectorAngle(i)
  return { x: Math.cos(a), y: Math.sin(a) }
}
