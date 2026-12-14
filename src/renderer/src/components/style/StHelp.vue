<template>
  <span class="sth">
    <button
      ref="btnEl"
      type="button"
      class="sth-btn"
      :class="{ open }"
      :aria-label="t('physics.help.aria', { name: label })"
      :aria-expanded="open"
      :aria-controls="open ? popId : undefined"
      @click="toggle"
    >
      <UiIcon name="circle-help" :size="14" />
    </button>
    <Teleport to="body">
      <Transition name="sth-pop">
        <div
          v-if="open"
          :id="popId"
          ref="popEl"
          class="sth-pop"
          role="dialog"
          aria-modal="false"
          :aria-labelledby="popId + '-t'"
          :style="popStyle"
        >
          <div class="sth-stage" :class="'sth-' + kind" aria-hidden="true">
            <PhysicsDemo :kind="kind" />
          </div>
          <div :id="popId + '-t'" class="sth-title">{{ label }}</div>
          <p class="sth-text">{{ text }}</p>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import PhysicsDemo from './PhysicsDemo.vue'

// A round "?" beside a studio control: opens a small popover with one
// plain-language sentence and a tiny looping picture of what the control does
// (PhysicsDemo — HTML dots and springs, transform-only, still under reduced
// motion). Esc or a click outside closes it; Esc hands focus back.
defineProps({
  /** the control's name (popover title) */
  label: { type: String, required: true },
  /** the explanation, one sentence */
  text: { type: String, required: true },
  /** which illustration (PhysicsDemo kinds) */
  kind: { type: String, default: 'gravity' }
})
const { t } = useI18n()
const open = ref(false)
const btnEl = ref(null)
const popEl = ref(null)
const pos = ref({ x: 0, y: 0, side: 'right' })
const popId = `sth-${Math.random().toString(36).slice(2, 8)}`
const W = 288
const H = 260 // generous height estimate (stage + title + 3 lines)

const popStyle = computed(() => ({
  left: pos.value.x + 'px',
  top: pos.value.y + 'px',
  '--sth-origin': pos.value.side === 'right' ? 'left center' : 'right center'
}))

// Open BESIDE the panel the "?" lives in (the Style Studio), level with its
// row, so the popover never covers the sibling sliders it is explaining;
// flips to the left when there is no room on the right.
function place() {
  const r = btnEl.value?.getBoundingClientRect()
  if (!r) return
  const host = btnEl.value.closest('.studio, [role="dialog"], aside') || btnEl.value
  const p = host.getBoundingClientRect()
  const vw = window.innerWidth,
    vh = window.innerHeight
  const gap = 12
  let side = 'right'
  let x = p.right + gap
  if (x + W > vw - 8) {
    side = 'left'
    x = p.left - gap - W
  }
  if (x < 8) {
    // no room on either side: under the panel's edge, still clear of the row
    side = 'right'
    x = Math.max(8, Math.min(vw - W - 8, r.right + gap))
  }
  const y = Math.max(8, Math.min(vh - H - 8, r.top + r.height / 2 - 60))
  pos.value = { x, y, side }
}
function onDown(e) {
  if (popEl.value?.contains(e.target) || btnEl.value?.contains(e.target)) return
  close(false)
}
function onKey(e) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    close(true)
  }
}
async function toggle() {
  if (open.value) return close(true)
  place()
  open.value = true
  window.addEventListener('pointerdown', onDown, true)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', place)
  await nextTick()
}
function close(refocus) {
  if (!open.value) return
  open.value = false
  window.removeEventListener('pointerdown', onDown, true)
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', place)
  if (refocus) btnEl.value?.focus()
}
onBeforeUnmount(() => close(false))
</script>

<style scoped>
.sth {
  display: inline-flex;
  flex: none;
}
.sth-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  transition:
    color var(--dur) ease,
    background var(--dur) ease,
    transform var(--dur-slow) var(--ease-spring);
}
.sth-btn:hover,
.sth-btn.open {
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.12);
}
.sth-btn:hover {
  transform: scale(1.1);
}

.sth-pop {
  position: fixed;
  z-index: 4000;
  width: 288px;
  padding: 10px 12px 12px;
  border-radius: var(--r-lg);
  background: var(--glass-soft);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  color: var(--t1);
  transform-origin: var(--sth-origin);
}
.sth-stage {
  position: relative;
  height: 116px;
  border-radius: var(--r-md);
  background:
    radial-gradient(circle at 50% 50%, rgba(var(--accent-rgb), 0.14), transparent 72%),
    var(--surface-2, var(--hover));
  border: 1px solid var(--border);
  overflow: hidden;
  margin-bottom: 9px;
}
.sth-title {
  font-size: var(--fs-sm);
  font-weight: 750;
  margin-bottom: 3px;
}
.sth-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--t2);
}

.sth-pop-enter-active {
  transition:
    opacity 0.18s var(--ease-out),
    transform 0.32s var(--ease-spring);
}
.sth-pop-leave-active {
  transition:
    opacity 0.12s ease,
    transform 0.14s ease;
}
.sth-pop-enter-from,
.sth-pop-leave-to {
  opacity: 0;
  transform: scale(0.92);
}
@media (prefers-reduced-motion: reduce) {
  .sth-pop-enter-active,
  .sth-pop-leave-active {
    transition: opacity 0.12s linear;
  }
  .sth-pop-enter-from,
  .sth-pop-leave-to {
    transform: none;
  }
}
</style>
