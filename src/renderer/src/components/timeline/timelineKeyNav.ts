// Pure keyboard model for the Timeline canvas (WCAG 2.1.1 / 2.5.7): no Vue, no
// DOM. The view feeds a keydown's modifier flags in and gets back an action to
// perform, so the mapping and the number crunching are testable.
//
//   Arrows            pan (Shift = bigger steps)
//   + / = / - / 0     zoom in / out / fit all          (bare keys: single-key gated)
//   [ / ]             previous / next life by birth    (bare keys: single-key gated)
//   Enter             open the selected life's profile
//   Alt+Shift+Arrows  move the selected lives ±1 year (Alt+Shift+PgUp/PgDn = ±10)
//
// Escape is owned by the view's layered "peel one thing" handler.

export interface KeyFlags {
  key: string
  shiftKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  metaKey?: boolean
}

export type TimelineKeyAction =
  | { type: 'pan'; dx: number; dy: number }
  | { type: 'zoom'; factor: number }
  | { type: 'fit' }
  | { type: 'cycle'; dir: 1 | -1 }
  | { type: 'open' }
  | { type: 'shift'; years: number }
  | null

/** Pixels the view travels for one arrow press. */
export const PAN_STEP = 72
export const PAN_STEP_BIG = 288
/** Zoom factor per `+` / `-` press (matches the on-screen zoom buttons). */
export const ZOOM_STEP = 1.3333

/**
 * Map a keydown on the focused timeline canvas to an action.
 * `singleKey` = whether bare-character shortcuts are enabled (Settings switch).
 * Arrow keys pan the VIEW: ArrowLeft reveals what is to the left, so the
 * content moves right (positive dx).
 */
export function timelineKeyAction(e: KeyFlags, singleKey: boolean): TimelineKeyAction {
  if (e.ctrlKey || e.metaKey) return null
  const k = e.key
  if (e.altKey) {
    // Retime the selection: a time axis runs top→bottom, so Up = earlier.
    if (!e.shiftKey) return null
    if (k === 'ArrowLeft' || k === 'ArrowUp') return { type: 'shift', years: -1 }
    if (k === 'ArrowRight' || k === 'ArrowDown') return { type: 'shift', years: 1 }
    if (k === 'PageUp') return { type: 'shift', years: -10 }
    if (k === 'PageDown') return { type: 'shift', years: 10 }
    return null
  }
  const step = e.shiftKey ? PAN_STEP_BIG : PAN_STEP
  switch (k) {
    case 'ArrowLeft':
      return { type: 'pan', dx: step, dy: 0 }
    case 'ArrowRight':
      return { type: 'pan', dx: -step, dy: 0 }
    case 'ArrowUp':
      return { type: 'pan', dx: 0, dy: step }
    case 'ArrowDown':
      return { type: 'pan', dx: 0, dy: -step }
    case 'Enter':
      return { type: 'open' }
    default:
      break
  }
  if (!singleKey) return null
  switch (k) {
    case '+':
    case '=':
      return { type: 'zoom', factor: ZOOM_STEP }
    case '-':
    case '_':
      return { type: 'zoom', factor: 1 / ZOOM_STEP }
    case '0':
      return { type: 'fit' }
    case ']':
      return { type: 'cycle', dir: 1 }
    case '[':
      return { type: 'cycle', dir: -1 }
    default:
      return null
  }
}

export interface LifeRef {
  id: string
  birthYear: number
}

/** Lives in birth order (ties keep input order) — the order `[` / `]` walk. */
export function lifeOrder<T extends LifeRef>(people: readonly T[]): T[] {
  return people
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.birthYear - b.p.birthYear || a.i - b.i)
    .map((x) => x.p)
}

/**
 * The id after/before `current` in `ordered` (wraps). No current (or one that
 * is not in the list) starts at the first life going forward, the last going back.
 */
export function cycleLife(
  ordered: readonly { id: string }[],
  current: string | null | undefined,
  dir: 1 | -1
): string | null {
  const n = ordered.length
  if (!n) return null
  const i = current ? ordered.findIndex((p) => p.id === current) : -1
  if (i < 0) return ordered[dir === 1 ? 0 : n - 1].id
  return ordered[(i + dir + n) % n].id
}

export interface AltLife {
  id: string
  name: string
  birthYear: number
  endYear: number
  living: boolean
}

/** Whole-year "1820–1890" / "1950–" text for a life; `living` leaves the end open. */
export function lifeSpanText(l: Pick<AltLife, 'birthYear' | 'endYear' | 'living'>): string {
  const b = Math.floor(l.birthYear)
  return l.living ? `${b}–` : `${b}–${Math.floor(l.endYear)}`
}

/** The first `cap` lives by birth year plus how many were left out. */
export function altLives(
  people: readonly { id: string; birthYear: number; endYear: number }[],
  nameOf: (id: string) => string,
  livingOf: (id: string) => boolean,
  cap = 300
): { rows: AltLife[]; more: number } {
  const ordered = lifeOrder(people)
  const rows = ordered.slice(0, cap).map((p) => ({
    id: p.id,
    name: nameOf(p.id),
    birthYear: p.birthYear,
    endYear: p.endYear,
    living: livingOf(p.id)
  }))
  return { rows, more: Math.max(0, ordered.length - rows.length) }
}
