<template>
  <!-- Citation chips: an optional "≈" confidence mark, then one superscript
       chip per cited source ([n] + its kind icon). Hover / focus = the source
       card; click = the source in the library. `inert` renders plain spans
       for use inside another button (no nested controls). -->
  <span v-if="cites.length || uncertain" class="cc" :class="{ 'cc-inert': inert }">
    <span
      v-if="uncertain"
      class="cc-conf"
      :class="'cc-l' + level"
      :title="t(stepKey(confidence)) + ' — ' + t(stepHintKey(confidence))"
      role="img"
      :aria-label="t('sources.confAria', { step: t(stepKey(confidence)) })"
      >≈</span
    >
    <template v-for="c in cites" :key="c.id">
      <span
        v-if="inert"
        class="cc-chip"
        :title="c.source.title"
        role="img"
        :aria-label="t('sources.citeAria', { n: c.n, title: c.source.title })"
      >
        <UiIcon :name="kindIcon(c.source.kind)" :size="10" />{{ c.n }}
      </span>
      <button
        v-else
        type="button"
        class="cc-chip"
        :aria-label="t('sources.citeAria', { n: c.n, title: c.source.title })"
        @mouseenter="show(c, $event)"
        @mouseleave="hide"
        @focus="show(c, $event)"
        @blur="hide"
        @click.stop="open(c)"
      >
        <UiIcon :name="kindIcon(c.source.kind)" :size="10" />{{ c.n }}
      </button>
    </template>
    <Teleport to="body">
      <Transition name="cc-pop">
        <div
          v-if="hover"
          class="cc-card"
          role="tooltip"
          :style="hover.pos"
          @mouseenter="keep"
          @mouseleave="hide"
          @focusin="keep"
          @focusout="hide"
        >
          <SourceCard :source="hover.source" :n="hover.n" :uses="uses(hover.source.id)" compact />
          <div class="cc-card-hint">{{ t('sources.openHint') }}</div>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>

<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import { useMainStore } from '../../store/index.js'
import { isUncertain } from '../../../../shared/sources'
import UiIcon from '../ui/UiIcon.js'
import SourceCard from './SourceCard.vue'
import { useI18n } from '../../i18n'
import { confidenceLevel, kindIcon, placePopover, stepHintKey, stepKey } from './sourceUi.js'

const props = defineProps({
  ids: { type: Array, default: () => [] },
  confidence: { type: Number, default: null },
  /** source id → footnote number (the profile's numbering); else 1..n. */
  numbers: { type: Object, default: null },
  inert: { type: Boolean, default: false }
})
const store = useMainStore()
const { t } = useI18n()

const uncertain = computed(() => isUncertain(props.confidence))
const level = computed(() => confidenceLevel(props.confidence))
const cites = computed(() => {
  const out = []
  for (const id of props.ids || []) {
    const source = store.sourceById.get(id)
    if (!source) continue
    const n = props.numbers?.get ? props.numbers.get(id) : null
    out.push({ id, source, n: n ?? out.length + 1 })
  }
  return out
})
const uses = (id) => store.sourceUsage.get(id) || 0

const hover = ref(null)
let hideTimer = 0
function show(c, e) {
  clearTimeout(hideTimer)
  const rect = e.currentTarget.getBoundingClientRect()
  hover.value = { source: c.source, n: c.n, pos: placePopover(rect, 300, 190) }
}
function keep() {
  clearTimeout(hideTimer)
}
function hide() {
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => (hover.value = null), 140)
}
function open(c) {
  hover.value = null
  store.openSources({ focusId: c.id })
}
onBeforeUnmount(() => clearTimeout(hideTimer))
</script>

<style scoped>
.cc {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
  margin-left: 6px;
  vertical-align: super;
  line-height: 1;
}
.cc-conf {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 15px;
  min-width: 15px;
  padding: 0 3px;
  border-radius: var(--r-pill);
  font-size: 12px;
  font-weight: 800;
  color: var(--t1);
  border: 1px dotted var(--cf);
  background: color-mix(in srgb, var(--cf) 14%, transparent);
  cursor: help;
}
.cc-l1 {
  --cf: var(--amber);
}
.cc-l2 {
  --cf: color-mix(in srgb, var(--amber) 50%, var(--pink));
}
.cc-l3 {
  --cf: var(--pink);
}
.cc-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 15px;
  padding: 0 4px;
  border: 1px solid var(--border-strong);
  border-radius: var(--r-xs);
  background: var(--surface);
  color: var(--t2);
  font-family: var(--font);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    color var(--dur-fast) ease,
    border-color var(--dur-fast) ease,
    transform var(--dur-fast) var(--ease-spring);
}
button.cc-chip:hover,
button.cc-chip:focus-visible {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.6);
  transform: translateY(-1px);
}
.cc-inert .cc-chip {
  cursor: inherit;
}
.cc-card {
  position: fixed;
  z-index: 4000;
  width: 300px;
  padding: 12px 14px 10px;
  border-radius: var(--r-md);
  background: var(--elevated);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  pointer-events: auto;
}
.cc-card-hint {
  margin-top: 8px;
  font-size: var(--fs-xs);
  color: var(--t3);
}
.cc-pop-enter-active,
.cc-pop-leave-active {
  transition:
    opacity var(--dur-fast) ease,
    transform var(--dur-fast) var(--ease-out);
}
.cc-pop-enter-from,
.cc-pop-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
@media (prefers-reduced-motion: reduce) {
  .cc-pop-enter-active,
  .cc-pop-leave-active {
    transition: opacity var(--dur-fast) ease;
  }
  .cc-pop-enter-from,
  .cc-pop-leave-to {
    transform: none;
  }
}
</style>
