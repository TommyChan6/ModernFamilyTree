<template>
  <div ref="rootEl" class="arr" @keydown="onKey">
    <button
      ref="btnEl"
      class="arr-btn"
      :class="{ 'arr-btn-open': open }"
      :style="{ width: size + 'px', height: size + 'px' }"
      :title="t(`arrange.${kind}Title`)"
      :aria-label="t(`arrange.${kind}`)"
      aria-haspopup="menu"
      :aria-expanded="open"
      :disabled="disabled"
      @click="toggle"
    >
      <UiIcon :name="kind === 'siblings' ? 'list-ordered' : 'heart-handshake'" :size="16" />
    </button>
    <!-- Teleported: the control bars scroll sideways (overflow-x: auto), which
         would clip a menu standing above them. -->
    <Teleport to="body">
      <Transition name="arr-pop">
        <div
          v-if="open"
          ref="popEl"
          class="arr-pop"
          role="menu"
          tabindex="-1"
          :style="popStyle"
          :aria-label="t(`arrange.${kind}`)"
          @keydown="onKey"
        >
          <div class="arr-head">{{ t(`arrange.${kind}`) }}</div>
          <button
            v-for="o in options"
            :key="o.id"
            class="arr-item"
            role="menuitem"
            @click="pick(o.id)"
          >
            <UiIcon class="arr-item-icon" :name="o.icon" :size="15" />
            <span class="arr-item-text">
              <span class="arr-item-label">{{ t(`arrange.${o.id}`) }}</span>
              <span v-if="o.hint" class="arr-item-hint">{{ t(`arrange.${o.hint}`) }}</span>
            </span>
          </button>
          <div class="arr-scope">{{ scopeText }}</div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
// A control-bar button that opens a small menu of arrangement choices:
// "siblings" (eldest left / eldest right) or "couples" (man left / man right /
// random). Emits `pick` with the choice; the view does the moving. Shared by
// the Graph and the Timeline control bars.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'

const props = defineProps({
  kind: { type: String, required: true }, // 'siblings' | 'couples'
  size: { type: Number, default: 32 },
  /** How many people are selected (0 = the whole tree). */
  scopeCount: { type: Number, default: 0 },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['pick'])
const { t } = useI18n()

const SIBLING_OPTIONS = [
  { id: 'ltr', icon: 'arrow-right', hint: 'ltrHint' },
  { id: 'rtl', icon: 'arrow-left', hint: 'rtlHint' }
]
const COUPLE_OPTIONS = [
  { id: 'maleLeft', icon: 'mars' },
  { id: 'maleRight', icon: 'venus' },
  { id: 'random', icon: 'shuffle' }
]
const options = computed(() => (props.kind === 'siblings' ? SIBLING_OPTIONS : COUPLE_OPTIONS))
const scopeText = computed(() => {
  const n = props.scopeCount
  if (!n) return t('arrange.scopeAll')
  return t(props.kind === 'siblings' ? 'arrange.scopeSelSiblings' : 'arrange.scopeSel', { n })
})

const open = ref(false)
const rootEl = ref(null)
const btnEl = ref(null)
const popEl = ref(null)
const popStyle = ref({})
const EDGE = 8 // keep the menu this far inside the window

function items() {
  return [...(popEl.value?.querySelectorAll('.arr-item') ?? [])]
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
function pick(id) {
  close(true)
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
.arr {
  position: relative;
  display: flex;
  flex: none;
}
.arr-btn {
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
.arr-btn:hover:not(:disabled) {
  background: var(--hover);
  color: var(--t1);
}
.arr-btn:disabled {
  cursor: default;
  color: var(--t3);
}
.arr-btn-open {
  background: var(--adim);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.3);
}
.arr-pop {
  position: fixed;
  transform: translateX(-50%);
  min-width: 232px;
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
.arr-head {
  padding: 4px 8px 6px;
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--t3);
}
.arr-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: var(--ctl-lg);
  padding: 4px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
}
.arr-item:hover,
.arr-item:focus-visible {
  background: var(--hover);
}
.arr-item:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -2px;
}
.arr-item-icon {
  flex: none;
  color: var(--accent-text);
}
.arr-item-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.arr-item-label {
  font-size: var(--fs-sm);
  font-weight: 600;
}
.arr-item-hint {
  font-size: var(--fs-xs);
  color: var(--t2);
}
.arr-scope {
  margin-top: 4px;
  padding: 6px 8px 2px;
  border-top: 1px solid var(--border);
  font-size: var(--fs-xs);
  color: var(--t2);
  line-height: 1.35;
}
.arr-pop-enter-active,
.arr-pop-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}
.arr-pop-enter-from,
.arr-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, 6px);
}
@media (prefers-reduced-motion: reduce) {
  .arr-pop-enter-active,
  .arr-pop-leave-active {
    transition: none;
  }
}
</style>
