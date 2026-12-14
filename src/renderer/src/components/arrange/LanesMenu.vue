<template>
  <div ref="rootEl" class="ln" @keydown="onKey">
    <button
      ref="btnEl"
      class="ln-btn"
      :class="{ 'ln-btn-on': on, 'ln-btn-open': open }"
      :style="{ height: size + 'px', width: size + 'px' }"
      :title="on ? t('graph.lanes.onTitle') : t('graph.lanes.offTitle')"
      :aria-label="t('graph.lanes.toggle')"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="toggle"
    >
      <UiIcon name="columns-3" :size="16" />
    </button>
    <!-- Teleported: the control bars scroll sideways (overflow-x: auto), which
         would clip a menu standing above them. -->
    <Teleport to="body">
      <Transition name="ln-pop">
        <div
          v-if="open"
          ref="popEl"
          class="ln-pop"
          role="menu"
          tabindex="-1"
          :style="popStyle"
          :aria-label="t('graph.lanes.options')"
          @keydown="onKey"
        >
          <button
            class="ln-item"
            role="menuitemcheckbox"
            :aria-checked="on"
            @click="pick('toggle')"
          >
            <span class="ln-check" :class="{ 'ln-check-on': on }" aria-hidden="true">
              <UiIcon v-if="on" name="check" :size="12" />
            </span>
            <span class="ln-item-text">
              <span class="ln-item-label">{{ t('graph.lanes.toggle') }}</span>
              <span class="ln-item-hint">{{ t('graph.lanes.toggleHint') }}</span>
            </span>
            <kbd class="ln-kbd">L</kbd>
          </button>
          <div class="ln-head">{{ t('graph.lanes.width') }}</div>
          <button
            v-for="w in WIDTHS"
            :key="w"
            class="ln-item"
            role="menuitemradio"
            :aria-checked="on && width === w"
            @click="pick(w)"
          >
            <span
              class="ln-radio"
              :class="{ 'ln-radio-on': on && width === w }"
              aria-hidden="true"
            ></span>
            <span class="ln-item-label">{{ t(`graph.lanes.widths.${w}`) }}</span>
          </button>
          <div class="ln-sep" role="separator"></div>
          <button class="ln-item" role="menuitem" :disabled="!on" @click="pick('tidy')">
            <UiIcon class="ln-item-icon" name="fold-horizontal" :size="15" />
            <span class="ln-item-text">
              <span class="ln-item-label">{{ t('graph.lanes.tidy') }}</span>
              <span class="ln-item-hint">{{ t('graph.lanes.tidyHint') }}</span>
            </span>
          </button>
          <button
            class="ln-item"
            role="menuitemcheckbox"
            :aria-checked="insert"
            @click="pick('insert', true)"
          >
            <span class="ln-check" :class="{ 'ln-check-on': insert }" aria-hidden="true">
              <UiIcon v-if="insert" name="check" :size="12" />
            </span>
            <span class="ln-item-text">
              <span class="ln-item-label">{{ t('graph.lanes.insert') }}</span>
              <span class="ln-item-hint">{{
                insert ? t('graph.lanes.insertOnHint') : t('graph.lanes.insertOffHint')
              }}</span>
            </span>
          </button>
          <button
            class="ln-item"
            role="menuitemcheckbox"
            :aria-checked="keep"
            @click="pick('keep', true)"
          >
            <span class="ln-check" :class="{ 'ln-check-on': keep }" aria-hidden="true">
              <UiIcon v-if="keep" name="check" :size="12" />
            </span>
            <span class="ln-item-text">
              <span class="ln-item-label">{{ t('graph.lanes.keep') }}</span>
              <span class="ln-item-hint">{{
                keep ? t('graph.lanes.keepOnHint') : t('graph.lanes.keepOffHint')
              }}</span>
            </span>
          </button>
          <div class="ln-tip">{{ insert ? t('graph.lanes.tipInsert') : t('graph.lanes.tip') }}</div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
// The graph control bar's Lanes button: a small menu — lanes on / off for the
// current layout type (also the L key), the lane width (picking one while off
// turns lanes on at that width), close gaps, "Always open a new lane" (a plain
// drop inserts a lane; Shift then pushes) and "Keep positions" (whether
// turning lanes off puts people back where they stood before). Emits `pick`
// with 'toggle' | 'tidy' | 'insert' | 'keep' | a width id; GraphCanvas
// (graph/useGraphLanes.js) does the moving.
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'

defineProps({
  on: { type: Boolean, default: false },
  width: { type: String, default: 'normal' },
  keep: { type: Boolean, default: false },
  insert: { type: Boolean, default: false },
  size: { type: Number, default: 32 }
})
const emit = defineEmits(['pick'])
const { t } = useI18n()

const WIDTHS = ['narrow', 'normal', 'wide']
const open = ref(false)
const rootEl = ref(null)
const btnEl = ref(null)
const popEl = ref(null)
const popStyle = ref({})
const EDGE = 8 // keep the menu this far inside the window

function items() {
  return [...(popEl.value?.querySelectorAll('.ln-item:not(:disabled)') ?? [])]
}
// Centred above the button, nudged back inside the window at its edges.
function place() {
  const b = btnEl.value?.getBoundingClientRect()
  if (!b) return
  const w = popEl.value?.offsetWidth ?? 240
  const half = w / 2
  const cx = Math.min(Math.max(b.left + b.width / 2, EDGE + half), window.innerWidth - EDGE - half)
  popStyle.value = { left: cx + 'px', bottom: window.innerHeight - b.top + 12 + 'px' }
}
function onDocDown(e) {
  if (rootEl.value?.contains(e.target) || popEl.value?.contains(e.target)) return
  close(false)
}
function onAway() {
  close(false)
}
function listen(on) {
  const fn = on ? 'addEventListener' : 'removeEventListener'
  document[fn]('pointerdown', onDocDown, true)
  window[fn]('resize', onAway)
  window[fn]('blur', onAway)
}
async function show() {
  place()
  open.value = true
  listen(true)
  await nextTick()
  place() // now that its real width is known
  items()[0]?.focus()
}
function close(refocus) {
  if (!open.value) return
  open.value = false
  listen(false)
  if (refocus) btnEl.value?.focus()
}
function toggle() {
  if (open.value) close(false)
  else show()
}
// `stay`: a preference tick keeps the menu open (it moves nobody).
function pick(id, stay = false) {
  if (!stay) close(true)
  emit('pick', id)
}
function onKey(e) {
  if (!open.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    close(true)
    return
  }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  e.stopPropagation()
  const list = items()
  if (!list.length) return
  const at = list.indexOf(document.activeElement)
  const step = e.key === 'ArrowDown' ? 1 : -1
  list[(at + step + list.length) % list.length].focus()
}
onBeforeUnmount(() => listen(false))
</script>

<style scoped>
.ln {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  gap: 1px;
}
.ln-btn {
  flex: none;
  padding: 0;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  color: var(--t2);
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background 0.12s,
    color 0.12s;
  font-family: var(--font);
}
.ln-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.ln-btn-on,
.ln-btn-open {
  background: var(--adim);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.3);
}
.ln-btn-on:hover {
  background: var(--adim);
  color: var(--accent-text);
}
.ln-btn-open:not(.ln-btn-on) {
  background: var(--hover);
  color: var(--t1);
  border-color: var(--border);
}
.ln-pop {
  position: fixed;
  transform: translateX(-50%);
  min-width: 248px;
  max-width: 300px;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--shadow-lg, var(--shadow));
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 900;
}
.ln-head {
  padding: 4px 8px 6px;
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--t3);
}
.ln-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: var(--ctl-md);
  padding: 4px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
}
.ln-item:disabled {
  cursor: default;
  color: var(--t3);
}
.ln-item:disabled .ln-item-icon,
.ln-item:disabled .ln-item-hint {
  color: var(--t3);
}
.ln-item:hover:not(:disabled),
.ln-item:focus-visible {
  background: var(--hover);
}
.ln-item:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -2px;
}
.ln-item-icon {
  flex: none;
  color: var(--accent-text);
}
.ln-check,
.ln-radio {
  flex: none;
  width: 15px;
  height: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1.5px solid var(--control-border);
  color: var(--on-accent);
}
.ln-check {
  border-radius: 4px;
}
.ln-radio {
  border-radius: 50%;
}
.ln-check-on {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
}
.ln-radio-on {
  border: 4.5px solid var(--accent-strong);
}
.ln-kbd {
  margin-left: auto;
  flex: none;
}
.ln-item-text {
  flex: 1 1 auto;
}
.ln-item-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.ln-item-label {
  font-size: var(--fs-sm);
  font-weight: 600;
}
.ln-item-hint {
  font-size: var(--fs-xs);
  color: var(--t2);
}
.ln-sep {
  height: 1px;
  margin: 4px 2px;
  background: var(--border);
}
.ln-tip {
  margin-top: 4px;
  padding: 6px 8px 2px;
  border-top: 1px solid var(--border);
  font-size: var(--fs-xs);
  color: var(--t2);
  line-height: 1.4;
}
.ln-pop-enter-active,
.ln-pop-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}
.ln-pop-enter-from,
.ln-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, 6px);
}
@media (prefers-reduced-motion: reduce) {
  .ln-pop-enter-active,
  .ln-pop-leave-active {
    transition: none;
  }
}
</style>
