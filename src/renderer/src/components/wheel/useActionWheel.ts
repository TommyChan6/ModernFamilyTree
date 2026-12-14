// The action wheel's shared behaviour — one composable for every view that
// offers it (GraphCanvas, TimelineView, FactionsView).
//
// It owns the wheel's UI state (open / where / aimed sector / the config editor
// / the feedback flash / the commit burst) and the hold-key protocol: `W`
// anywhere on the view or Tab on a POINTER-focused canvas blooms the wheel under
// the cursor; releasing commits the aimed slot, a quick tap with nothing aimed
// toggles back out of the running mode, `C` while it's up opens the editor. The
// host view keeps its MODE: it says which one is running (`activeId`) and what
// picking a slot does (`activate`) — the timeline maps slots onto its rail
// tools, so the Edit rail, keys 1–6 and the wheel always agree.
//
// Hotkeys are gated the same everywhere: the view must be showing, no tree
// visit (read-only), no modal / person form / editor / full-screen page /
// landing page, no text field focused, plus the host's own `blocked()`.
// The host registers `onKeyDown` / `onKeyUp` on window and calls `escape()`
// first in its Esc peel-back chain.

import { reactive, ref, type Ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { translate } from '../../i18n'
import { singleKeyAllowed } from '../../lib/shortcuts'
import {
  WHEEL_TAP_MS,
  clampWheelCenter,
  wheelOpenKey,
  type ResolvedWheelSlot,
  type WheelView
} from './wheelCore'

export interface ActionWheelOptions<S extends ResolvedWheelSlot = ResolvedWheelSlot> {
  view: WheelView
  /** The view's resolved 8 slots (call inside, so it reads the live computed). */
  slots: () => S[]
  /** The positioned element the wheel / HUD / flash are drawn in. */
  containerEl: Ref<HTMLElement | null>
  /** The canvas whose POINTER focus lets Tab open the wheel. */
  tabTarget: () => HTMLElement | null
  /** Last pointer position in container px — where the wheel opens. */
  pointer: () => { x: number; y: number } | null
  /** Is the view on screen and the one in charge of the keys? */
  isActive: () => boolean
  /** Extra view-level gate (a name bubble open, the 3D stage…). */
  blocked?: () => boolean
  /** The running mode's id (lit on the wheel), or null. */
  activeId: () => string | null
  /** Enter a mode (or toggle it off when it's already running) / run a one-shot. */
  activate: (s: S) => void
  /** Leave the running mode. */
  exit: () => void
  /** The container's layout size (the graph corrects for CSS transforms). */
  size?: (el: HTMLElement) => { width: number; height: number }
}

export interface WheelFlash {
  icon: string
  text: string
  key: number
}
export interface WheelBurst {
  x: number
  y: number
  color: string
  key: number
}

function isTypingTarget(el: Element | null | EventTarget): boolean {
  const e = el as HTMLElement | null
  if (!e || !e.tagName) return false
  const tag = e.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.isContentEditable === true
}

// Which element the POINTER last focused. `:focus-visible` can't tell: Chrome
// flips a mouse-focused element to :focus-visible on the very keydown we're
// handling (any key press while focused counts as keyboard modality), so a held
// Tab was never captured. One window-level tracker (installed once) instead:
// focus that lands within a moment of a pointer press is pointer focus; focus
// arriving any other way (Tab, script) is keyboard focus and never captures Tab.
let pointerFocusEl: EventTarget | null = null
let lastPointerDownAt = 0
let lastPointerDownTarget: Node | null = null
let trackerInstalled = false
function installFocusTracker() {
  if (trackerInstalled || typeof window === 'undefined') return
  trackerInstalled = true
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastPointerDownAt = performance.now()
      lastPointerDownTarget = e.target instanceof Node ? e.target : null
      // pressing an already-focused element keeps it pointer-focused
      if (e.target && e.target === document.activeElement) pointerFocusEl = e.target
    },
    true
  )
  window.addEventListener(
    'focusin',
    (e) => {
      // the press focuses the nearest focusable ancestor of what was pressed
      const t = e.target instanceof Element ? e.target : null
      const byPointer =
        !!t &&
        performance.now() - lastPointerDownAt < 500 &&
        !!lastPointerDownTarget &&
        t.contains(lastPointerDownTarget)
      pointerFocusEl = byPointer ? t : null
    },
    true
  )
}

/** A canvas focused by mouse (not keyboard) may capture Tab (WCAG 2.1.2). */
function hasPointerFocus(el: HTMLElement | null): boolean {
  return !!el && document.activeElement === el && pointerFocusEl === el
}

export function useActionWheel<S extends ResolvedWheelSlot>(opts: ActionWheelOptions<S>) {
  const store = useMainStore()
  installFocusTracker()

  const wheelOpen = ref(false)
  const wheelPos = ref({ x: 0, y: 0 })
  const wheelHighlight = ref<number | null>(null)
  const wheelConfigOpen = ref(false)
  const wheelConfigSlot = ref<number | null>(null) // direction preselected in the editor
  const wheelFlash = ref<WheelFlash | null>(null) // transient toast
  const wheelBurst = ref<WheelBurst | null>(null) // commit ring burst

  let flashTimer: ReturnType<typeof setTimeout> | null = null
  let burstTimer: ReturnType<typeof setTimeout> | null = null
  let downAt = 0
  let openedBy: 'tab' | 'w' | null = null
  let lastTabTapAt = 0
  let closedAt = 0

  function onKeyDown(e: KeyboardEvent) {
    if (!opts.isActive()) return
    if (wheelOpen.value && (e.key === 'c' || e.key === 'C') && singleKeyAllowed(e)) {
      e.preventDefault()
      cancelWheel()
      openConfig()
      return
    }
    const isTab = e.key === 'Tab'
    const isW = (e.key === 'w' || e.key === 'W') && !e.ctrlKey && !e.metaKey && !e.altKey
    if (!isTab && !isW) return
    if (store.readOnly) return // a visited tree has no edit modes
    if (store.modalOpen || store.formOpen || wheelConfigOpen.value) return
    if (opts.blocked?.()) return
    // Full-screen overlays (landing page, auth, curtain, pages) own the stage —
    // the view is merely mounted beneath them.
    if (!store.authUser || store.curtain.active || store.fullPageOpen) return
    if (document.querySelector('.home')) return
    if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return
    const by = wheelOpenKey(e, {
      singleKeyOk: singleKeyAllowed(e),
      pointerFocus: isTab && hasPointerFocus(opts.tabTarget()),
      recentTabTap: performance.now() - lastTabTapAt < 1500 // second quick tap: move on
    })
    if (!by) return
    e.preventDefault() // the held key drives the wheel (Tab: must not cycle focus)
    if (e.repeat || wheelOpen.value) return
    downAt = performance.now()
    openedBy = by
    openWheel()
  }

  function onKeyUp(e: KeyboardEvent) {
    if (!wheelOpen.value) return
    const isTab = e.key === 'Tab' && openedBy === 'tab'
    const isW = (e.key === 'w' || e.key === 'W') && openedBy === 'w'
    if (!isTab && !isW) return
    e.preventDefault()
    if (isTab && performance.now() - downAt < WHEEL_TAP_MS && wheelHighlight.value == null)
      lastTabTapAt = performance.now()
    commitWheel(wheelHighlight.value)
  }

  function openWheel() {
    const el = opts.containerEl.value
    if (!el) return
    const { width, height } = opts.size
      ? opts.size(el)
      : { width: el.clientWidth, height: el.clientHeight }
    const p = opts.pointer()
    wheelPos.value = clampWheelCenter(p?.x, p?.y, width, height)
    wheelHighlight.value = null
    wheelOpen.value = true
  }

  function cancelWheel() {
    if (wheelOpen.value) closedAt = performance.now()
    wheelOpen.value = false
    wheelHighlight.value = null
  }

  /** The wheel closed a moment ago: a pointer pick's trailing `click` lands on
   *  the canvas below — hosts whose clicks act (mode verbs) skip it. */
  function justClosed(ms = 350): boolean {
    return performance.now() - closedAt < ms
  }

  function commitWheel(idx: number | null) {
    const quickTap = performance.now() - downAt < WHEEL_TAP_MS
    const pos = { ...wheelPos.value }
    cancelWheel()
    if (idx == null) {
      // A quick empty tap toggles back out of the active mode.
      if (quickTap && opts.activeId()) opts.exit()
      return
    }
    const s = opts.slots()[idx]
    if (!s) return
    if (s.empty) {
      openConfig(idx) // an empty slot IS the invitation to fill it
      return
    }
    if (s.disabled) {
      showFlash('lock', s.disabledHint || translate('graph.flash.unavailable'))
      return
    }
    spawnBurst(pos, s.color)
    opts.activate(s)
  }

  /** The header Edit rail's click: same gate as the wheel, no burst. */
  function pickMode(s: S) {
    if (s.disabled) {
      showFlash('lock', s.disabledHint || translate('graph.flash.unavailable'))
      return
    }
    opts.activate(s)
  }

  function openConfig(slotIdx: number | null = null) {
    wheelConfigSlot.value = slotIdx
    wheelConfigOpen.value = true
  }

  function showFlash(icon: string, text: string) {
    wheelFlash.value = { icon, text, key: Date.now() }
    if (flashTimer) clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      wheelFlash.value = null
      flashTimer = null
    }, 1700)
  }

  function spawnBurst(pos: { x: number; y: number }, color: string | null | undefined) {
    wheelBurst.value = { x: pos.x, y: pos.y, color: color || '#6c8ef5', key: Date.now() }
    if (burstTimer) clearTimeout(burstTimer)
    burstTimer = setTimeout(() => {
      wheelBurst.value = null
      burstTimer = null
    }, 620)
  }

  /** The wheel's aimed sector (ActionWheel's update:highlight). */
  function setHighlight(i: number | null) {
    wheelHighlight.value = i
  }

  /** Esc's first layers: the editor, then the open wheel. True when consumed. */
  function escape(): boolean {
    if (wheelConfigOpen.value) {
      wheelConfigOpen.value = false
      return true
    }
    if (wheelOpen.value) {
      cancelWheel()
      return true
    }
    return false
  }

  /** Close everything (the view went hidden / unmounts). */
  function dispose() {
    cancelWheel()
    wheelConfigOpen.value = false
    if (flashTimer) clearTimeout(flashTimer)
    if (burstTimer) clearTimeout(burstTimer)
    flashTimer = burstTimer = null
    wheelFlash.value = null
    wheelBurst.value = null
  }

  // One reactive bag for templates that take the whole wheel as a prop
  // (WheelLayer): reactive() unwraps the refs and stays linked to them.
  const state = reactive({
    open: wheelOpen,
    pos: wheelPos,
    highlight: wheelHighlight,
    flash: wheelFlash,
    burst: wheelBurst
  })

  return {
    view: opts.view,
    state,
    wheelOpen,
    wheelPos,
    wheelHighlight,
    wheelConfigOpen,
    wheelConfigSlot,
    wheelFlash,
    wheelBurst,
    onKeyDown,
    onKeyUp,
    openWheel,
    cancelWheel,
    setHighlight,
    justClosed,
    commitWheel,
    pickMode,
    openConfig,
    showFlash,
    spawnBurst,
    escape,
    dispose
  }
}

export type ActionWheelApi = ReturnType<typeof useActionWheel>
