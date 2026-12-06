import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import {
  columnCount,
  gridHeight,
  rowWindow,
  seekStep,
  CARD_W,
  GAP,
  PAD,
  ROW_H,
  OVERSCAN_ROWS
} from './peopleLayout.js'

// Windowed CSS-grid virtualization over a native scroll container.
//
// Owns the reactive glue that the pure math in peopleLayout.js can't: the element
// measurements (via ResizeObserver) and the scroll position (rAF-coalesced so we
// touch state at most once per frame, no matter how fast wheel/trackpad events
// fire). All listeners/observers/frames are torn down on unmount.
//
// Scroll-time smoothness contracts:
//   · The window is published as PRIMITIVE computeds (first/last row), so a
//     scrolled frame that doesn't cross a row boundary changes nothing reactive —
//     the view doesn't re-render, no card is re-diffed. (A fresh window object
//     per frame used to re-render the view and every card on every frame.)
//   · `is-scrolling` is put on the scroll element (directly, no reactivity) while
//     a scroll is in flight and taken off ~150 ms after it settles. CSS uses it to
//     switch card hover OFF: under a parked pointer, cards sliding beneath it
//     each started their hover lift/glow/spin, repainting the page every frame.
//   · `seeking` turns true during a fast fling (scrollbar drag, trackpad flick —
//     see seekStep for the velocity hysteresis) and false once it slows or
//     settles. The view renders cards that enter while seeking as cheap skeleton
//     placeholders and hydrates them after ("scroll seek placeholders").
//
//   scrollEl  — ref to the scroll container element
//   count     — ref or getter returning the current item count
//   opts      — geometry overrides (defaults come from peopleLayout.js)
//
// Returns reactive { cols, totalHeight, win: {firstRow,lastRow,startIndex,endIndex,
// offsetY}, seeking, viewRows: {first,last}, gridLeft }, plus onScroll, remeasure,
// scrollToTop. Each item is meant to be absolutely positioned at
// (gridLeft + col·(cardW+gap), pad + row·rowH) — see PeopleView.
const SETTLE_MS = 150 // quiet time before a scroll counts as finished

export function useVirtualGrid(scrollEl, count, opts = {}) {
  const cardW = opts.cardW ?? CARD_W
  const gap = opts.gap ?? GAP
  const pad = opts.pad ?? PAD
  const rowH = opts.rowH ?? ROW_H
  const overscan = opts.overscan ?? OVERSCAN_ROWS

  const scrollTop = ref(0)
  const viewW = ref(0)
  const viewH = ref(0)
  const seeking = ref(false)

  const itemCount = () => (typeof count === 'function' ? count() : count.value)

  const cols = computed(() => columnCount(viewW.value - pad * 2, cardW, gap))
  const totalHeight = computed(() => gridHeight(itemCount(), cols.value, rowH, pad, gap))
  const rawWin = () =>
    rowWindow(scrollTop.value, viewH.value, itemCount(), cols.value, { rowH, pad, overscan })
  // Primitive computeds: they only notify when the value actually changes.
  const firstRow = computed(() => rawWin().firstRow)
  const lastRow = computed(() => rawWin().lastRow)
  const win = computed(() => {
    const c = cols.value
    const f = firstRow.value
    return {
      firstRow: f,
      lastRow: lastRow.value,
      startIndex: f * c,
      endIndex: Math.min(itemCount(), lastRow.value * c),
      offsetY: pad + f * rowH
    }
  })
  // The rows actually on screen (no overscan) — hydration does these first.
  const viewFirst = computed(() => Math.max(0, Math.floor((scrollTop.value - pad) / rowH)))
  const viewLast = computed(() =>
    Math.max(0, Math.ceil((scrollTop.value - pad + viewH.value) / rowH))
  )
  const viewRows = computed(() => ({ first: viewFirst.value, last: viewLast.value }))

  // Coalesce a burst of scroll events into a single state write per frame.
  let raf = 0
  let lastTop = 0
  let lastT = 0
  let speed = 0
  let settleTimer = 0
  let settleRaf = 0
  let flagged = false
  let lastScrollAt = 0
  // Settled = SETTLE_MS without a scroll AND two frames painted since. Timer-only
  // settling flapped when frames ran longer than the timeout (a slow machine):
  // every flap re-armed card hover mid-scroll, which made the frames slower still.
  function settleCheck() {
    settleTimer = 0
    settleRaf = requestAnimationFrame(() => {
      settleRaf = requestAnimationFrame(() => {
        settleRaf = 0
        if (performance.now() - lastScrollAt < SETTLE_MS) return // a scroll re-armed it
        speed = 0
        seeking.value = false
        flagged = false
        scrollEl.value?.classList.remove('is-scrolling')
      })
    })
  }
  function onScroll() {
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      const el = scrollEl.value
      const top = el?.scrollTop || 0
      const now = performance.now()
      const step = seekStep(seeking.value, speed, top - lastTop, now - lastT)
      speed = step.speed
      lastTop = top
      lastT = now
      if (step.seeking !== seeking.value) seeking.value = step.seeking
      scrollTop.value = top
      if (el && !flagged) {
        flagged = true
        el.classList.add('is-scrolling')
      }
      lastScrollAt = now
      clearTimeout(settleTimer)
      if (settleRaf) cancelAnimationFrame(settleRaf)
      settleRaf = 0
      settleTimer = setTimeout(settleCheck, SETTLE_MS)
    })
  }

  // Re-read the container box. clientWidth/Height exclude the scrollbar, so the
  // column math stays honest whether or not the scrollbar is showing. Also resync
  // the cached scroll position — after the list shrinks the browser clamps the
  // real scrollTop, and this keeps our window from lagging a frame behind.
  function remeasure() {
    const el = scrollEl.value
    if (!el) return
    viewW.value = el.clientWidth
    viewH.value = el.clientHeight
    scrollTop.value = el.scrollTop
    lastTop = el.scrollTop
  }

  // Jump to the top without reading layout (remeasure() forces a synchronous
  // reflow of the old DOM — ~15 ms per keystroke at a full grid).
  function scrollToTop() {
    const el = scrollEl.value
    if (el) el.scrollTop = 0
    scrollTop.value = 0
    lastTop = 0
  }

  let ro = null
  onMounted(() => {
    remeasure()
    ro = new ResizeObserver(remeasure)
    if (scrollEl.value) ro.observe(scrollEl.value)
  })
  onBeforeUnmount(() => {
    if (ro) {
      ro.disconnect()
      ro = null
    }
    if (raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
    clearTimeout(settleTimer)
    if (settleRaf) cancelAnimationFrame(settleRaf)
  })

  // Left edge of the first column: the columns are centred in the padded box,
  // like `justify-content: center` would place them.
  const gridLeft = computed(() => {
    const w = cols.value * cardW + (cols.value - 1) * gap
    return pad + Math.max(0, Math.floor((viewW.value - pad * 2 - w) / 2))
  })

  return {
    cols,
    totalHeight,
    win,
    seeking,
    viewRows,
    gridLeft,
    onScroll,
    remeasure,
    scrollToTop
  }
}
