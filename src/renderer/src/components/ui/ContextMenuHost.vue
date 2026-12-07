<template>
  <Teleport to="body">
    <Transition name="cm">
      <div
        v-if="menuState.open"
        :key="menuState.key"
        class="cm-layer"
        @contextmenu.prevent="onLayerContext"
      >
        <!-- a ring that pings once where the menu was called up -->
        <span
          v-if="!menuState.viaKeyboard"
          class="cm-ping"
          aria-hidden="true"
          :style="{ left: menuState.x + 'px', top: menuState.y + 'px' }"
        ></span>
        <div
          v-for="(pl, lv) in panels"
          :key="pl.id"
          :ref="(el) => (panelEls[lv] = el)"
          class="cm-panel"
          :class="{
            placed: pl.placed,
            sub: lv > 0,
            'flip-x': pl.flipX,
            'flip-y': pl.flipY
          }"
          role="menu"
          tabindex="-1"
          :aria-label="lv === 0 ? menuState.header?.title || t('ctx.menu') : pl.label"
          :style="{ left: pl.left + 'px', top: pl.top + 'px' }"
          @pointerenter="cancelSubTimer"
        >
          <div v-if="lv === 0 && menuState.header" class="cm-head" role="presentation">
            <span
              class="cm-head-badge"
              :style="menuState.header.color ? { '--hc': menuState.header.color } : null"
            >
              <UiIcon
                v-if="!menuState.header.color"
                :name="menuState.header.icon || 'mouse-pointer-click'"
                :size="14"
              />
            </span>
            <span class="cm-head-text">
              <span class="cm-head-title">{{ menuState.header.title }}</span>
              <span v-if="menuState.header.subtitle" class="cm-head-sub">{{
                menuState.header.subtitle
              }}</span>
            </span>
          </div>
          <div class="cm-rows">
            <span
              class="cm-hl"
              :class="{ on: pl.hl.on, danger: pl.hl.danger }"
              aria-hidden="true"
              :style="{ transform: `translateY(${pl.hl.y}px)`, height: pl.hl.h + 'px' }"
            ></span>
            <template v-for="(e, i) in pl.entries" :key="i">
              <div v-if="isSeparator(e)" class="cm-sep" role="separator"></div>
              <div v-else-if="isHeading(e)" class="cm-heading" role="presentation">
                {{ e.heading }}
              </div>
              <button
                v-else
                :ref="(el) => setRow(lv, i, el)"
                type="button"
                class="cm-item"
                :class="{
                  danger: e.danger,
                  active: pl.active === i,
                  open: !!e.items && panels[lv + 1]?.parentIndex === i
                }"
                :style="{ '--i': Math.min(i, 14) }"
                :role="e.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'"
                :aria-checked="e.checked !== undefined ? String(!!e.checked) : undefined"
                :aria-haspopup="e.items ? 'menu' : undefined"
                :aria-expanded="e.items ? String(panels[lv + 1]?.parentIndex === i) : undefined"
                :disabled="e.disabled"
                tabindex="-1"
                @pointermove="hover(lv, i)"
                @click="activate(lv, i)"
              >
                <span class="cm-ic" aria-hidden="true">
                  <span v-if="e.swatch" class="cm-sw" :style="{ background: e.swatch }"></span>
                  <UiIcon v-else-if="e.icon" :name="e.icon" :size="15" />
                </span>
                <span class="cm-label">{{ e.label }}</span>
                <span v-if="e.hint" class="cm-hint">{{ e.hint }}</span>
                <kbd v-if="e.kbd" class="cm-kbd">{{ e.kbd }}</kbd>
                <span v-if="e.checked !== undefined" class="cm-check" :class="{ on: e.checked }">
                  <UiIcon name="check" :size="14" :stroke="2.6" />
                </span>
                <UiIcon v-if="e.items" class="cm-chev" name="chevron-right" :size="14" />
              </button>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { nextTick, reactive, ref, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from '../../i18n'
import {
  menuState,
  closeContextMenu,
  isSeparator,
  isHeading,
  isItem,
  noteMenuKey,
  placeMenu,
  placeSubmenu,
  stepIndex,
  typeAheadIndex
} from '../../lib/contextMenu'
import UiIcon from './UiIcon.js'

// Renders lib/contextMenu.ts. A stack of panels (the root + open submenus);
// each glides one highlight pill between its rows. While open the menu owns
// the keyboard (arrows, Home/End, Enter/Space, → / ← for submenus, letters
// for type-ahead, Esc / Tab to close) and swallows other keys, so view
// hotkeys underneath never fire behind it.
const { t } = useI18n()

let seq = 0
const panels = ref([])
const panelEls = []
const rowEls = [] // [level][index] → button
let restoreFocus = null
let subTimer = 0
let typed = ''
let typedAt = 0

function newPanel(entries, extra = {}) {
  return reactive({
    id: ++seq,
    entries,
    left: -9999,
    top: -9999,
    flipX: false,
    flipY: false,
    placed: false,
    active: -1,
    parentIndex: -1,
    label: '',
    hl: { on: false, y: 0, h: 0, danger: false },
    ...extra
  })
}

function setRow(lv, i, el) {
  if (!rowEls[lv]) rowEls[lv] = []
  rowEls[lv][i] = el
}

// ── Open / close ────────────────────────────────────────────────────────────
watch(
  () => menuState.key,
  async () => {
    if (!menuState.open) return
    if (!panels.value.length) restoreFocus = document.activeElement
    clearTimeout(subTimer)
    rowEls.length = 0
    panelEls.length = 0
    panels.value = [newPanel(menuState.items)]
    await nextTick()
    placeRoot()
  }
)

watch(
  () => menuState.open,
  (open) => {
    if (open) {
      window.addEventListener('keydown', onKey, true)
      window.addEventListener('pointerdown', onOutside, true)
      window.addEventListener('wheel', onWheel, { capture: true, passive: true })
      window.addEventListener('resize', close)
      window.addEventListener('blur', close)
    } else {
      teardown()
      panels.value = []
    }
  }
)

function teardown() {
  clearTimeout(subTimer)
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('pointerdown', onOutside, true)
  window.removeEventListener('wheel', onWheel, { capture: true })
  window.removeEventListener('resize', close)
  window.removeEventListener('blur', close)
}
onMounted(() => window.addEventListener('keydown', noteMenuKey, true))
onUnmounted(() => {
  teardown()
  window.removeEventListener('keydown', noteMenuKey, true)
})

function placeRoot() {
  const el = panelEls[0]
  const pl = panels.value[0]
  if (!el || !pl) return
  const p = placeMenu(
    menuState.x,
    menuState.y,
    el.offsetWidth,
    el.offsetHeight,
    window.innerWidth,
    window.innerHeight
  )
  Object.assign(pl, p, { placed: true })
  el.focus?.({ preventScroll: true })
  if (menuState.viaKeyboard) move(0, 1, -1)
}

function close({ restore = false } = {}) {
  if (!menuState.open) return
  closeContextMenu()
  if (restore && restoreFocus && typeof restoreFocus.focus === 'function') {
    restoreFocus.focus({ preventScroll: true })
  }
  restoreFocus = null
}

function onOutside(e) {
  if (e.target instanceof Element && e.target.closest('.cm-panel')) return
  close()
}
function onWheel(e) {
  if (e.target instanceof Element && e.target.closest('.cm-panel')) return
  close()
}
function onLayerContext(e) {
  // Right-click on the menu itself does nothing; on the dimless layer it
  // simply closes (the event underneath is not re-dispatched).
  if (!(e.target instanceof Element && e.target.closest('.cm-panel'))) close()
}

// ── Highlight + submenus ────────────────────────────────────────────────────
function setActive(lv, i, { focus = true } = {}) {
  const pl = panels.value[lv]
  if (!pl) return
  pl.active = i
  const row = rowEls[lv]?.[i]
  if (!row) {
    pl.hl.on = false
    return
  }
  pl.hl.on = true
  pl.hl.y = row.offsetTop
  pl.hl.h = row.offsetHeight
  pl.hl.danger = !!pl.entries[i]?.danger
  if (focus) row.focus({ preventScroll: true })
  row.scrollIntoView?.({ block: 'nearest' })
}

function cancelSubTimer() {
  clearTimeout(subTimer)
}

function hover(lv, i) {
  const pl = panels.value[lv]
  if (!pl || pl.active === i) return
  const e = pl.entries[i]
  if (!isItem(e) || e.disabled) return
  setActive(lv, i)
  clearTimeout(subTimer)
  // A short grace period so a diagonal move toward an open submenu doesn't
  // snap it shut on the way.
  subTimer = setTimeout(() => {
    if (e.items) openSub(lv, i)
    else closeFrom(lv + 1)
  }, 130)
}

function closeFrom(level) {
  if (panels.value.length > level) panels.value.splice(level)
}

async function openSub(lv, i, { focusFirst = false } = {}) {
  const parent = panels.value[lv]
  const e = parent?.entries[i]
  if (!isItem(e) || !e.items) return
  if (panels.value[lv + 1]?.parentIndex === i) {
    if (focusFirst) move(lv + 1, 1, -1)
    return
  }
  closeFrom(lv + 1)
  if (rowEls[lv + 1]) rowEls[lv + 1].length = 0
  panels.value.push(newPanel(e.items, { parentIndex: i, label: e.label }))
  await nextTick()
  const el = panelEls[lv + 1]
  const row = rowEls[lv]?.[i]
  const pl = panels.value[lv + 1]
  if (!el || !row || !pl) return
  const p = placeSubmenu(
    row.getBoundingClientRect(),
    el.offsetWidth,
    el.offsetHeight,
    window.innerWidth,
    window.innerHeight
  )
  Object.assign(pl, p, { placed: true })
  if (focusFirst) move(lv + 1, 1, -1)
}

// ── Activation ──────────────────────────────────────────────────────────────
function activate(lv, i) {
  const e = panels.value[lv]?.entries[i]
  if (!isItem(e) || e.disabled) return
  if (e.items) {
    clearTimeout(subTimer)
    openSub(lv, i, { focusFirst: true })
    return
  }
  close({ restore: true })
  if (e.run) Promise.resolve().then(() => e.run())
}

// ── Keyboard ────────────────────────────────────────────────────────────────
function enabledOf(pl) {
  return pl.entries.map((e) => isItem(e) && !e.disabled)
}

function move(lv, dir, from) {
  const pl = panels.value[lv]
  if (!pl) return
  const start = from ?? pl.active
  const i = stepIndex(enabledOf(pl), start, dir)
  if (i >= 0) setActive(lv, i)
}

function onKey(e) {
  if (!menuState.open) return
  const lv = panels.value.length - 1
  const pl = panels.value[lv]
  if (!pl) return
  const k = e.key
  const handled = () => {
    e.preventDefault()
    e.stopPropagation()
  }
  if (k === 'Escape') {
    handled()
    if (lv > 0) {
      const parentIndex = pl.parentIndex
      closeFrom(lv)
      setActive(lv - 1, parentIndex)
    } else close({ restore: true })
  } else if (k === 'Tab') {
    handled()
    close({ restore: true })
  } else if (k === 'ArrowDown') {
    handled()
    move(lv, 1)
  } else if (k === 'ArrowUp') {
    handled()
    move(lv, -1)
  } else if (k === 'Home') {
    handled()
    move(lv, 1, -1)
  } else if (k === 'End') {
    handled()
    move(lv, -1, pl.entries.length)
  } else if (k === 'ArrowRight') {
    handled()
    const cur = pl.entries[pl.active]
    if (isItem(cur) && cur.items) openSub(lv, pl.active, { focusFirst: true })
  } else if (k === 'ArrowLeft') {
    handled()
    if (lv > 0) {
      const parentIndex = pl.parentIndex
      closeFrom(lv)
      setActive(lv - 1, parentIndex)
    }
  } else if (k === 'Enter' || k === ' ') {
    handled()
    if (pl.active >= 0) activate(lv, pl.active)
  } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    handled()
    const now = Date.now()
    typed = now - typedAt > 700 ? k : typed + k
    typedAt = now
    const labels = pl.entries.map((x) => (isItem(x) && !x.disabled ? x.label : null))
    const i = typeAheadIndex(labels, typed.length > 1 ? pl.active - 1 : pl.active, typed)
    if (i >= 0) setActive(lv, i)
  } else {
    // Swallow everything else (Ctrl+Z, view hotkeys…) while the menu is up.
    e.stopPropagation()
  }
}
</script>

<style scoped>
.cm-layer {
  position: fixed;
  inset: 0;
  z-index: 9050;
  pointer-events: none;
}

/* ── The ping where the menu was called up ───────────────────────────────── */
.cm-ping {
  position: absolute;
  width: 34px;
  height: 34px;
  margin: -17px 0 0 -17px;
  border-radius: 50%;
  border: 1.5px solid rgba(var(--accent-rgb), 0.7);
  opacity: 0;
  animation: cm-ping 0.5s var(--ease-out);
}
@keyframes cm-ping {
  from {
    opacity: 0.9;
    transform: scale(0.2);
  }
  to {
    opacity: 0;
    transform: scale(1.25);
  }
}

/* ── Panels ──────────────────────────────────────────────────────────────── */
.cm-panel {
  position: absolute;
  min-width: 212px;
  max-width: 320px;
  max-height: calc(100vh - 16px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 5px;
  border-radius: var(--r-lg);
  background: var(--glass-soft);
  backdrop-filter: blur(20px) saturate(1.35);
  -webkit-backdrop-filter: blur(20px) saturate(1.35);
  border: 1px solid var(--border);
  box-shadow:
    0 0 0 1px rgba(var(--accent-rgb), 0.04),
    var(--shadow-lg);
  pointer-events: auto;
  outline: none;
  opacity: 0;
  transform-origin: 0 0;
}
.cm-panel:focus-visible {
  box-shadow:
    0 0 0 2px var(--focus-color),
    var(--shadow-lg);
}
.cm-panel.flip-x {
  transform-origin: 100% 0;
}
.cm-panel.flip-y {
  transform-origin: 0 100%;
}
.cm-panel.flip-x.flip-y {
  transform-origin: 100% 100%;
}
/* Placed (measured + positioned): unfurl from the pointer's corner. */
.cm-panel.placed {
  opacity: 1;
  animation: cm-in 0.28s cubic-bezier(0.2, 1.25, 0.35, 1) both;
}
@keyframes cm-in {
  from {
    opacity: 0;
    transform: scale(0.86);
    filter: blur(3px);
  }
  60% {
    filter: blur(0);
  }
}
.cm-panel.sub.placed {
  animation: cm-sub-in 0.22s var(--ease-out) both;
}
@keyframes cm-sub-in {
  from {
    opacity: 0;
    transform: translateX(-8px) scale(0.97);
  }
}
.cm-panel.sub.flip-x.placed {
  animation-name: cm-sub-in-left;
}
@keyframes cm-sub-in-left {
  from {
    opacity: 0;
    transform: translateX(8px) scale(0.97);
  }
}

/* Leaving: everything settles back toward the pointer quickly. */
.cm-leave-active {
  transition: opacity 0.12s ease;
}
.cm-leave-active .cm-panel {
  transition:
    transform 0.12s ease,
    opacity 0.12s ease;
}
.cm-leave-to {
  opacity: 0;
}
.cm-leave-to .cm-panel {
  transform: scale(0.96);
}

/* ── Header ──────────────────────────────────────────────────────────────── */
.cm-head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 9px 9px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--border);
  animation: cm-row 0.3s var(--ease-out) 0.03s backwards;
}
.cm-head-badge {
  --hc: var(--accent);
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: var(--accent-text);
  background:
    radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.35), transparent 55%),
    color-mix(in srgb, var(--hc) 85%, transparent);
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--hc) 22%, transparent),
    0 4px 12px color-mix(in srgb, var(--hc) 35%, transparent);
  animation: cm-badge 0.5s var(--ease-spring) 0.05s backwards;
}
.cm-head-badge:has(svg) {
  background: var(--adim);
  box-shadow: none;
}
@keyframes cm-badge {
  from {
    transform: scale(0.3) rotate(-30deg);
    opacity: 0;
  }
}
.cm-head-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.cm-head-title {
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-head-sub {
  font-size: var(--fs-xs);
  color: var(--t3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── Rows ────────────────────────────────────────────────────────────────── */
.cm-rows {
  position: relative;
}
/* One pill that glides from row to row instead of each row lighting up. */
.cm-hl {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  border-radius: var(--r-sm);
  background: linear-gradient(
    90deg,
    rgba(var(--accent-rgb), 0.2),
    rgba(var(--accent-rgb), 0.09) 70%,
    rgba(var(--accent-rgb), 0.05)
  );
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.18);
  opacity: 0;
  pointer-events: none;
  transition:
    transform 0.2s var(--ease-out),
    height 0.2s var(--ease-out),
    opacity 0.14s ease,
    background 0.2s ease;
}
.cm-hl.on {
  opacity: 1;
}
.cm-hl.danger {
  background: rgba(var(--danger-rgb), 0.14);
  box-shadow: inset 0 0 0 1px rgba(var(--danger-rgb), 0.24);
}

.cm-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 32px;
  padding: 6px 9px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-md);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: color var(--dur-fast) ease;
  animation: cm-row 0.3s var(--ease-out) backwards;
  animation-delay: calc(0.03s + var(--i, 0) * 0.016s);
}
.flip-x .cm-item {
  animation-name: cm-row-left;
}
@keyframes cm-row {
  from {
    opacity: 0;
    transform: translateX(-7px);
  }
}
@keyframes cm-row-left {
  from {
    opacity: 0;
    transform: translateX(7px);
  }
}
/* The glide pill is the hover/focus state; rows only change their text. */
.cm-item:active:not(:disabled) {
  scale: 0.985;
}
.cm-item.active,
.cm-item.open {
  color: var(--t1);
}
.cm-item:focus-visible {
  box-shadow: inset 0 0 0 2px var(--focus-color);
}
.cm-item:disabled {
  color: var(--t3);
  cursor: default;
}
.cm-item.danger {
  color: var(--danger-text);
}

.cm-ic {
  flex-shrink: 0;
  width: 16px;
  display: grid;
  place-items: center;
  color: var(--t3);
  transition:
    color var(--dur-fast) ease,
    transform 0.3s var(--ease-spring);
}
.cm-item.active .cm-ic,
.cm-item.open .cm-ic {
  color: var(--accent-text);
  transform: scale(1.12) rotate(-6deg);
}
.cm-item.danger .cm-ic {
  color: var(--danger-text);
}
.cm-sw {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.14);
}

.cm-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cm-hint {
  flex-shrink: 0;
  font-size: var(--fs-xs);
  color: var(--t3);
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cm-kbd {
  flex-shrink: 0;
  font-size: var(--fs-xs);
  padding: 0 5px;
}
.cm-check {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  color: var(--on-accent);
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--control-border);
  transition:
    background 0.2s ease,
    box-shadow 0.2s ease;
}
.cm-check svg {
  opacity: 0;
  transform: scale(0.4);
  transition:
    opacity 0.15s ease,
    transform 0.3s var(--ease-spring);
}
.cm-check.on {
  background: var(--accent-strong);
  box-shadow: none;
}
.cm-check.on svg {
  opacity: 1;
  transform: none;
}
.cm-chev {
  flex-shrink: 0;
  color: var(--t3);
  transition: transform 0.25s var(--ease-spring);
}
.cm-item.active .cm-chev,
.cm-item.open .cm-chev {
  color: var(--accent-text);
  transform: translateX(2px);
}

.cm-sep {
  height: 1px;
  margin: 5px 8px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--border) 15%,
    var(--border) 85%,
    transparent
  );
}
.cm-heading {
  padding: 8px 9px 3px;
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--t3);
}

/* ── 水墨 ink: a paper slip; the glide pill is an ink wash ─────────────────── */
:root[data-theme='ink'] .cm-panel {
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  border-color: var(--ink-mount-line);
  border-radius: 2px;
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(58, 42, 22, 0.22),
    var(--shadow-lg);
}
:root[data-theme='ink'] .cm-item {
  font-family: var(--font-ink-label);
  font-size: 14px;
  border-radius: 2px;
}
:root[data-theme='ink'] .cm-hl {
  border-radius: 2px;
  background: radial-gradient(closest-side, rgba(40, 30, 18, 0.16), rgba(40, 30, 18, 0.04));
  box-shadow: none;
}
:root[data-theme='ink'] .cm-ping {
  border-color: rgba(40, 30, 18, 0.5);
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .cm-head-title {
  font-family: var(--font-ink-label);
  font-size: 15px;
}

/* ── Medieval: a vellum leaf in a gilt rule ───────────────────────────────── */
:root[data-theme='medieval'] .cm-panel {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  background: var(--surface);
  border-radius: 3px;
  box-shadow:
    inset 0 0 0 1px rgba(176, 132, 46, 0.45),
    0 0 0 1px rgba(90, 60, 20, 0.35),
    var(--shadow-lg);
}
:root[data-theme='medieval'] .cm-hl {
  border-radius: 2px;
  box-shadow: inset 0 0 0 1px rgba(176, 132, 46, 0.4);
}
:root[data-theme='medieval'] .cm-heading {
  color: var(--rubric, var(--danger-text));
}

@media (prefers-reduced-motion: reduce) {
  .cm-ping {
    display: none;
  }
  .cm-hl {
    transition: opacity 0.01ms;
  }
}
</style>
