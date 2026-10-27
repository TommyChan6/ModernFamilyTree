// Shared accessibility helpers (WCAG 2.2 AA) — pure DOM/Vue, no store.
//
//  - `useModalA11y(rootRef, opts)`  focus-in, Tab trap, Esc, focus restore for any dialog
//  - `vClickable`                   makes a non-<button> click target keyboard-operable
//  - `vTablist`                     arrow-key roving + roving tabindex for role="tablist"
//  - `announce(msg)`                polite live-region message for canvas/state changes
//  - `focusableIn(root)`            visible, enabled tabbables inside a root
//
// The directives are registered globally in main.js (`v-clickable`, `v-tablist`);
// the composable is imported where a dialog is written.
import { nextTick, onBeforeUnmount, watch, type Directive, type Ref } from 'vue'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]'
].join(',')

/** Visible, enabled tab stops inside `root`, in DOM order. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  )
}

type RootLike = HTMLElement | { $el?: unknown } | null | undefined

function resolveEl(root: RootLike): HTMLElement | null {
  if (!root) return null
  if (root instanceof HTMLElement) return root
  const el = (root as { $el?: unknown }).$el
  return el instanceof HTMLElement ? el : null
}

export interface ModalA11yOptions {
  /** Called on Escape. Omit when the dialog already closes on Escape itself. */
  onClose?: () => void
  /** CSS selector of the element to focus first (default: first tab stop, else the root). */
  initialFocus?: string
}

/**
 * Dialog behaviour for a root element ref: when the element appears, remember
 * the opener and move focus inside; trap Tab within it; optionally close on
 * Escape; when it goes away (v-if) or the component unmounts, give focus back.
 * The root should also carry `role="dialog" aria-modal="true"` and a name
 * (`aria-labelledby` / `aria-label`).
 */
export function useModalA11y(root: Ref<RootLike>, opts: ModalA11yOptions = {}): void {
  let opener: HTMLElement | null = null
  let active: HTMLElement | null = null

  function onKey(e: KeyboardEvent): void {
    const el = active
    if (!el) return
    if (e.key === 'Escape' && opts.onClose && !e.defaultPrevented) {
      e.stopPropagation()
      opts.onClose()
      return
    }
    if (e.key !== 'Tab') return
    const stops = focusableIn(el)
    if (!stops.length) {
      e.preventDefault()
      el.focus()
      return
    }
    const first = stops[0]
    const last = stops[stops.length - 1]
    const cur = document.activeElement as HTMLElement | null
    if (e.shiftKey && (cur === first || !el.contains(cur))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (cur === last || !el.contains(cur))) {
      e.preventDefault()
      first.focus()
    }
  }

  function release(): void {
    if (active) active.removeEventListener('keydown', onKey)
    active = null
    const back = opener
    opener = null
    if (back && back.isConnected && typeof back.focus === 'function') back.focus()
  }

  watch(
    () => resolveEl(root.value),
    async (el, prev) => {
      if (prev && !el) release()
      if (!el || el === active) return
      if (active) release()
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
      active = el
      el.addEventListener('keydown', onKey)
      await nextTick()
      if (el.contains(document.activeElement) && document.activeElement !== el) return
      const target =
        (opts.initialFocus && el.querySelector<HTMLElement>(opts.initialFocus)) ||
        focusableIn(el)[0]
      if (target) target.focus()
      else {
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
        el.focus()
      }
    },
    { immediate: true, flush: 'post' }
  )

  onBeforeUnmount(release)
}

// ── v-clickable ───────────────────────────────────────────────────────────────
// For an element that must stay a <div>/<article>/<g> (layout, drag, nested
// controls) but acts as a button: adds role="button", tabindex="0" and
// Enter/Space activation. Existing role/tabindex are respected. Pass `false`
// to switch it off (e.g. `v-clickable="!editing"`).
const ADDED = Symbol('clickableAdded')
interface ClickableEl extends Element {
  [ADDED]?: { role: boolean; tabindex: boolean; handler: (e: Event) => void }
}

function onClickableKey(e: Event): void {
  const ke = e as KeyboardEvent
  const el = ke.currentTarget as Element
  if (ke.target !== el || ke.defaultPrevented) return
  if (ke.key === 'Enter' || ke.key === ' ' || ke.key === 'Spacebar') {
    ke.preventDefault()
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }))
  }
}

function applyClickable(el: ClickableEl, on: boolean): void {
  const st = el[ADDED]
  if (!on) {
    if (!st) return
    if (st.role) el.removeAttribute('role')
    if (st.tabindex) el.removeAttribute('tabindex')
    el.removeEventListener('keydown', st.handler)
    delete el[ADDED]
    return
  }
  if (st) return
  const added = { role: false, tabindex: false, handler: onClickableKey }
  if (!el.hasAttribute('role')) {
    el.setAttribute('role', 'button')
    added.role = true
  }
  if (!el.hasAttribute('tabindex')) {
    el.setAttribute('tabindex', '0')
    added.tabindex = true
  }
  el.addEventListener('keydown', onClickableKey)
  el[ADDED] = added
}

export const vClickable: Directive<Element, boolean | undefined> = {
  mounted: (el, { value }) => applyClickable(el, value !== false),
  updated: (el, { value }) => applyClickable(el, value !== false),
  beforeUnmount: (el) => applyClickable(el, false)
}

// ── v-tablist ─────────────────────────────────────────────────────────────────
// On a role="tablist" container: arrows/Home/End move focus AND activate the
// tab (automatic activation), and only the selected tab is a tab stop.
function tabsOf(list: Element): HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(
    (t) => !t.hasAttribute('disabled') && t.getAttribute('aria-disabled') !== 'true'
  )
}

function syncRoving(list: Element): void {
  const tabs = tabsOf(list)
  const sel = tabs.find((t) => t.getAttribute('aria-selected') === 'true')
  if (!sel) return
  for (const t of tabs) t.setAttribute('tabindex', t === sel ? '0' : '-1')
}

function onTablistKey(e: Event): void {
  const ke = e as KeyboardEvent
  const list = ke.currentTarget as Element
  const tabs = tabsOf(list)
  const i = tabs.indexOf(ke.target as HTMLElement)
  if (i < 0 || ke.altKey || ke.ctrlKey || ke.metaKey) return
  const vertical = list.getAttribute('aria-orientation') === 'vertical'
  const next = vertical ? 'ArrowDown' : 'ArrowRight'
  const prev = vertical ? 'ArrowUp' : 'ArrowLeft'
  let to = -1
  if (ke.key === next) to = (i + 1) % tabs.length
  else if (ke.key === prev) to = (i - 1 + tabs.length) % tabs.length
  else if (ke.key === 'Home') to = 0
  else if (ke.key === 'End') to = tabs.length - 1
  if (to < 0) return
  ke.preventDefault()
  tabs[to].focus()
  tabs[to].click()
}

export const vTablist: Directive<Element> = {
  mounted(el) {
    el.addEventListener('keydown', onTablistKey)
    syncRoving(el)
  },
  updated: (el) => syncRoving(el),
  beforeUnmount: (el) => el.removeEventListener('keydown', onTablistKey)
}

// ── live-region announcements ─────────────────────────────────────────────────
let liveEl: HTMLElement | null = null
let liveTimer: ReturnType<typeof setTimeout> | null = null

/**
 * Speak `message` to screen readers without moving focus (selection changes on
 * a canvas, "N people shown", etc.). Repeats of the same text still announce.
 */
export function announce(message: string, politeness: 'polite' | 'assertive' = 'polite'): void {
  if (typeof document === 'undefined' || !message) return
  if (!liveEl || !liveEl.isConnected) {
    liveEl = document.createElement('div')
    liveEl.className = 'sr-only'
    liveEl.setAttribute('role', 'status')
    liveEl.setAttribute('aria-atomic', 'true')
    document.body.appendChild(liveEl)
  }
  liveEl.setAttribute('aria-live', politeness)
  liveEl.textContent = ''
  if (liveTimer) clearTimeout(liveTimer)
  // Clearing first then setting on the next tick makes identical repeats re-announce.
  liveTimer = setTimeout(() => {
    if (liveEl) liveEl.textContent = message
  }, 30)
}
