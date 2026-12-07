// The app-wide right-click menu. One menu at a time, rendered by
// components/ui/ContextMenuHost.vue (mounted once by App.vue).
//
//   function onContextMenu(e: MouseEvent) {
//     openContextMenu(e, [
//       { label: t('ctx.edit'), icon: 'pencil', run: () => store.openForm(p) },
//       { separator: true },
//       docsEntry('people')
//     ], { title: p.name })
//   }
//
// Entries may be falsy (`cond && {...}`) — they are dropped, and separators
// are tidied so a menu never starts, ends or doubles up on a divider.
// openContextMenu() calls preventDefault() on the event, so a container's own
// @contextmenu handler (and App.vue's fallback menu) can skip an event a child
// already handled by checking `e.defaultPrevented`.
//
// The placement math below is pure (tests/contextMenu.test.js).
import { reactive } from 'vue'

export interface MenuItem {
  /** Stable id (tests, analytics); optional. */
  id?: string
  label: string
  /** A UiIcon name. */
  icon?: string
  /** A colour dot instead of an icon (e.g. a tag's colour). */
  swatch?: string
  /** Right-aligned shortcut text, rendered as <kbd>. */
  kbd?: string
  /** Right-aligned muted text (a count, the current value…). */
  hint?: string
  danger?: boolean
  disabled?: boolean
  /** A toggle: shows a check and is announced as a menuitemcheckbox. */
  checked?: boolean
  run?: () => unknown
  /** A submenu (opens to the side). */
  items?: MenuEntry[]
}
export interface MenuSeparator {
  separator: true
}
export interface MenuHeading {
  heading: string
}
export type MenuEntry = MenuItem | MenuSeparator | MenuHeading
export type MenuInput = MenuEntry | null | undefined | false | 0 | ''

export interface MenuHeader {
  title: string
  subtitle?: string
  /** A colour for the header's dot (a person's node colour…). */
  color?: string
  /** A UiIcon name for the header badge (used when there's no colour). */
  icon?: string
}

export interface ContextMenuState {
  open: boolean
  /** Bumped on every open so the host replays its entrance. */
  key: number
  x: number
  y: number
  items: MenuEntry[]
  header: MenuHeader | null
  /** Opened from the keyboard (Shift+F10 / the Menu key): focus the first item. */
  viaKeyboard: boolean
}

export const menuState: ContextMenuState = reactive({
  open: false,
  key: 0,
  x: 0,
  y: 0,
  items: [],
  header: null,
  viaKeyboard: false
})

export const isSeparator = (e: MenuEntry): e is MenuSeparator =>
  !!e && (e as MenuSeparator).separator === true
export const isHeading = (e: MenuEntry): e is MenuHeading =>
  !!e && typeof (e as MenuHeading).heading === 'string'
export const isItem = (e: MenuEntry): e is MenuItem => !!e && !isSeparator(e) && !isHeading(e)

/** Drop falsy entries, empty submenus and stray separators/headings. */
export function normalizeEntries(input: readonly MenuInput[]): MenuEntry[] {
  const kept: MenuEntry[] = []
  for (const e of input) {
    if (!e) continue
    if (isItem(e) && e.items) {
      const sub = normalizeEntries(e.items)
      if (!sub.length) continue
      kept.push({ ...e, items: sub })
    } else kept.push(e)
  }
  const out: MenuEntry[] = []
  for (let i = 0; i < kept.length; i++) {
    const e = kept[i]
    if (isSeparator(e)) {
      const prev = out[out.length - 1]
      if (!prev || isSeparator(prev) || isHeading(prev)) continue
    }
    if (isHeading(e)) {
      // A heading needs at least one item before the next divider/heading.
      const next = kept[i + 1]
      if (!next || !isItem(next)) continue
    }
    out.push(e)
  }
  while (out.length && (isSeparator(out[out.length - 1]) || isHeading(out[out.length - 1])))
    out.pop()
  return out
}

type PointLike = { clientX: number; clientY: number }
type EventLike = PointLike & {
  preventDefault?: () => void
  stopPropagation?: () => void
  target?: EventTarget | null
}

// Shift+F10 / the Menu key make the browser fire a `contextmenu` event on the
// focused element; the host notes the key so that menu opens anchored to the
// element (not wherever the pointer happens to rest) with its first row lit.
let menuKeyAt = 0
export function noteMenuKey(e: KeyboardEvent): void {
  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) menuKeyAt = Date.now()
}

/** Open the menu at a pointer event (or a point). Returns false when nothing
 *  was left to show (the event is then left alone, so the native menu shows). */
export function openContextMenu(
  e: EventLike | { x: number; y: number },
  entries: readonly MenuInput[],
  header: MenuHeader | null = null,
  { viaKeyboard = false }: { viaKeyboard?: boolean } = {}
): boolean {
  const items = normalizeEntries(entries)
  if (!items.length) return false
  const ev = e as EventLike
  ev.preventDefault?.()
  let x = 'clientX' in e ? e.clientX : e.x
  let y = 'clientY' in e ? e.clientY : e.y
  const kbd = viaKeyboard || Date.now() - menuKeyAt < 600
  if (kbd) {
    menuKeyAt = 0
    const el = ev.target instanceof Element ? ev.target : document.activeElement
    if (el && el !== document.body) ({ x, y } = anchorOf(el))
  }
  menuState.x = x
  menuState.y = y
  menuState.items = items
  menuState.header = header
  menuState.viaKeyboard = kbd
  menuState.key++
  menuState.open = true
  return true
}

export function closeContextMenu(): void {
  menuState.open = false
}

/** Where a keyboard-opened menu should appear for an element (its centre-left). */
export function anchorOf(el: Element): { x: number; y: number } {
  const r = el.getBoundingClientRect()
  return { x: Math.round(r.left + Math.min(24, r.width / 2)), y: Math.round(r.top + r.height / 2) }
}

// ── Placement (pure) ─────────────────────────────────────────────────────────

export interface Placement {
  left: number
  top: number
  /** Which corner sits on the pointer — drives the transform-origin. */
  flipX: boolean
  flipY: boolean
}

/**
 * Place a w×h menu for a click at (x, y) inside a vw×vh viewport: down-right
 * of the pointer by default, flipped to the other side of the pointer on an
 * axis where it would overflow, and finally clamped `margin` px inside.
 */
export function placeMenu(
  x: number,
  y: number,
  w: number,
  h: number,
  vw: number,
  vh: number,
  margin = 8
): Placement {
  let left = x + 2
  let top = y + 2
  let flipX = false
  let flipY = false
  if (left + w > vw - margin) {
    // Flip only when there is more room on the other side.
    if (x - w - 2 >= margin || x > vw - x) {
      left = x - w - 2
      flipX = true
    }
  }
  if (top + h > vh - margin) {
    if (y - h - 2 >= margin || y > vh - y) {
      top = y - h - 2
      flipY = true
    }
  }
  left = clamp(left, margin, Math.max(margin, vw - w - margin))
  top = clamp(top, margin, Math.max(margin, vh - h - margin))
  return { left: Math.round(left), top: Math.round(top), flipX, flipY }
}

/**
 * Place a submenu beside its parent row (`row` = the row's rect). Opens to the
 * right (overlapping the parent by `overlap`), or to the left when the right
 * side lacks room; its first row lines up with the parent row.
 */
export function placeSubmenu(
  row: { left: number; right: number; top: number },
  w: number,
  h: number,
  vw: number,
  vh: number,
  { margin = 8, overlap = 4, padTop = 6 } = {}
): Placement {
  let left = row.right - overlap
  let flipX = false
  if (left + w > vw - margin) {
    const alt = row.left - w + overlap
    if (alt >= margin || row.left > vw - row.right) {
      left = alt
      flipX = true
    }
  }
  let top = row.top - padTop
  const flipY = top + h > vh - margin
  left = clamp(left, margin, Math.max(margin, vw - w - margin))
  top = clamp(top, margin, Math.max(margin, vh - h - margin))
  return { left: Math.round(left), top: Math.round(top), flipX, flipY }
}

/** Type-ahead: the next enabled item (after `from`, wrapping) whose label
 *  starts with `prefix` (case- and accent-insensitive). -1 when none. */
export function typeAheadIndex(
  labels: readonly (string | null)[],
  from: number,
  prefix: string
): number {
  const p = fold(prefix)
  if (!p) return -1
  const n = labels.length
  for (let k = 1; k <= n; k++) {
    const i = (from + k + n) % n
    const l = labels[i]
    if (l != null && fold(l).startsWith(p)) return i
  }
  return -1
}

/** The next enabled index from `from` in direction `dir` (±1), wrapping. */
export function stepIndex(enabled: readonly boolean[], from: number, dir: 1 | -1): number {
  const n = enabled.length
  if (!n) return -1
  for (let k = 1; k <= n; k++) {
    const i = (((from + dir * k) % n) + n) % n
    if (enabled[i]) return i
  }
  return -1
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}
