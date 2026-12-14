<template>
  <section class="tcs" :aria-label="t('tagCluster.title')" @pointerdown.stop @wheel.stop>
    <header class="tcs-head">
      <span class="tcs-badge" aria-hidden="true"><UiIcon name="magnet" :size="14" /></span>
      <span class="tcs-title">{{ t('tagCluster.title') }}</span>
      <span v-if="activeCount" class="tcs-live">{{
        t('tagCluster.activeCount', { n: activeCount })
      }}</span>
      <button
        class="tcs-icon-btn"
        :disabled="!activeCount"
        :title="t('tagCluster.clear')"
        :aria-label="t('tagCluster.clear')"
        @click="emit('clear')"
      >
        <UiIcon name="eraser" :size="14" />
      </button>
      <button
        class="tcs-icon-btn"
        :title="t('tagCluster.close')"
        :aria-label="t('tagCluster.close')"
        @click="emit('close')"
      >
        <UiIcon name="x" :size="14" />
      </button>
    </header>

    <p v-if="!supported" class="tcs-note">
      <UiIcon name="info" :size="13" />{{ t('tagCluster.unsupported') }}
    </p>
    <p v-else-if="!groups.length" class="tcs-note">
      <UiIcon name="tags" :size="13" />{{ t('tagCluster.noTags') }}
    </p>
    <template v-else>
      <div
        v-if="groups.length > 1"
        v-tablist
        class="tcs-tabs"
        role="tablist"
        :aria-label="t('tagCluster.types')"
      >
        <button
          v-for="g in groups"
          :key="g.type"
          type="button"
          class="tcs-tab"
          :class="{ active: g.type === tab }"
          role="tab"
          :aria-selected="g.type === tab"
          @click="tab = g.type"
        >
          {{ typeLabel(g.type) }}
          <span v-if="typeLive(g)" class="tcs-tab-dot" aria-hidden="true"></span>
        </button>
      </div>

      <div v-if="current" :key="current.type" class="tcs-body" role="tabpanel">
        <div class="tcs-typebar">
          <button
            class="tcs-all"
            :class="{ on: activeType === current.type }"
            :aria-pressed="activeType === current.type"
            :disabled="current.tags.length < 2"
            :title="t('tagCluster.allHint')"
            @click="emit('toggle-type', current.type)"
          >
            <UiIcon name="group" :size="14" />
            {{ t('tagCluster.all', { type: typeLabel(current.type) }) }}
          </button>
          <span class="tcs-people">{{ t('tagCluster.people', { n: current.people }) }}</span>
        </div>
        <div class="tcs-chips" role="group" :aria-label="typeLabel(current.type)">
          <button
            v-for="(tag, i) in current.tags"
            :key="tag.id"
            class="tcs-chip"
            :class="{
              on: activeSet.has(tag.id),
              empty: !tag.count,
              'smart-shimmer': store.tagShimmer?.id === tag.id
            }"
            :style="{ '--tc': tag.color || 'var(--accent)', '--i': Math.min(i, 18) }"
            :aria-pressed="activeSet.has(tag.id)"
            :title="
              tag.count ? t('tagCluster.chipHint', { name: tag.label }) : t('tagCluster.emptyTag')
            "
            @click="emit('toggle-tag', tag.id)"
            @pointerenter="emit('focus', tag.id)"
            @pointerleave="emit('focus', null)"
            @focus="emit('focus', tag.id)"
            @blur="emit('focus', null)"
          >
            <span class="tcs-dot" aria-hidden="true"></span>
            <span class="tcs-chip-label">{{ tag.label }}</span>
            <SmartTagMark v-if="smartOf(tag.id)" :tag="smartOf(tag.id)" :size="11" />
            <span class="tcs-count">{{ tag.count }}</span>
          </button>
        </div>
      </div>

      <label class="tcs-strength">
        <span class="tcs-strength-label">{{ t('tagCluster.strength') }}</span>
        <input
          class="tcs-range"
          type="range"
          min="0"
          max="1"
          step="0.05"
          :value="strength"
          :style="{ '--p': Math.round(strength * 100) + '%' }"
          :aria-valuetext="Math.round(strength * 100) + '%'"
          @input="emit('strength', +$event.target.value)"
        />
        <span class="tcs-strength-val" aria-hidden="true">{{ Math.round(strength * 100) }}%</span>
      </label>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import SmartTagMark from '../smartTags/SmartTagMark.vue'
import { useMainStore } from '../../store/index.js'

// The graph's floating tag strip: tag types as tabs, that type's tags as
// chips in their own colours with member counts. A chip clusters its tag; the
// type's "cluster all" gives every tag of the type a neighbourhood. The host
// (GraphCanvas via useTagClusters) owns the state; this only renders it.
const props = defineProps({
  groups: { type: Array, required: true }, // tagTypeGroups()
  activeSet: { type: Set, required: true },
  activeType: { type: String, default: null },
  supported: { type: Boolean, default: true },
  strength: { type: Number, default: 0.5 }
})
const emit = defineEmits(['toggle-tag', 'toggle-type', 'clear', 'close', 'focus', 'strength'])
const { t } = useI18n()
const store = useMainStore()
/** The store tag when it's a smart tag (chips wear the wand), else null. */
const smartOf = (id) => {
  const tag = store.tags.find((tg) => tg.id === id)
  return tag?.source === 'derived' ? tag : null
}

const tab = ref(null)
const current = computed(
  () => props.groups.find((g) => g.type === tab.value) || props.groups[0] || null
)
const activeCount = computed(() => props.activeSet.size)
// Open on the type that is clustering (or holds a clustered tag), else the first.
watch(
  () => [props.groups, props.activeType],
  () => {
    if (props.groups.some((g) => g.type === tab.value)) return
    const live =
      props.groups.find((g) => g.type === props.activeType) ||
      props.groups.find((g) => g.tags.some((x) => props.activeSet.has(x.id)))
    tab.value = (live || props.groups[0])?.type ?? null
  },
  { immediate: true }
)

function typeLabel(type) {
  return type ? type : t('tagCluster.untyped')
}
function typeLive(g) {
  return g.tags.some((x) => props.activeSet.has(x.id))
}
</script>

<style scoped>
.tcs {
  --ctl: var(--ctl-sm);
  position: absolute;
  z-index: 6;
  width: min(352px, calc(100% - 120px));
  padding: 10px 12px 12px;
  border-radius: var(--r-lg);
  background: var(--glass-soft);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid var(--border);
  box-shadow:
    0 1px 0 rgba(255, 255, 255, 0.04) inset,
    var(--shadow-sm),
    var(--shadow);
  color: var(--t1);
  display: flex;
  flex-direction: column;
  gap: 9px;
  user-select: none;
}

.tcs-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--ctl);
}
.tcs-badge {
  width: var(--ctl);
  height: var(--ctl);
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 9px;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.14);
  box-shadow: 0 0 0 1px rgba(var(--accent-rgb), 0.3) inset;
}
.tcs-title {
  font-size: var(--fs-sm);
  font-weight: 750;
  letter-spacing: 0.2px;
  white-space: nowrap;
}
.tcs-live {
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--accent-text);
  padding: 2px 7px;
  border-radius: var(--r-pill);
  background: rgba(var(--accent-rgb), 0.12);
  white-space: nowrap;
}
.tcs-icon-btn {
  width: var(--ctl);
  height: var(--ctl);
  flex: none;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t2);
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.tcs-icon-btn:first-of-type {
  margin-left: auto;
}
.tcs-icon-btn:hover:not(:disabled) {
  background: var(--hover);
  color: var(--t1);
}
.tcs-icon-btn:disabled {
  color: var(--t3);
  cursor: default;
}

.tcs-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin: 0;
  font-size: var(--fs-xs);
  line-height: 1.45;
  color: var(--t2);
}
.tcs-note :deep(svg) {
  flex: none;
  margin-top: 2px;
}

/* ── type tabs: a segmented strip that scrolls sideways when long ── */
.tcs-tabs {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 11px;
  background: var(--hover);
  overflow-x: auto;
  scrollbar-width: none;
}
.tcs-tabs::-webkit-scrollbar {
  display: none;
}
.tcs-tab {
  position: relative;
  flex: 1 0 auto;
  height: calc(var(--ctl) - 4px);
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t2);
  font-size: var(--fs-xs);
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.tcs-tab:hover {
  color: var(--t1);
}
.tcs-tab.active {
  background: var(--surface);
  color: var(--t1);
  box-shadow: var(--shadow-sm);
}
.tcs-tab-dot {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
}

.tcs-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: tcs-body-in var(--dur-slow) var(--ease-out);
}
@keyframes tcs-body-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
.tcs-typebar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.tcs-all {
  height: var(--ctl);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 11px;
  border-radius: var(--r-pill);
  border: 1px solid var(--control-border);
  background: transparent;
  color: var(--t1);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease,
    color var(--dur) ease,
    transform var(--dur-slow) var(--ease-spring);
}
.tcs-all:hover:not(:disabled) {
  background: var(--hover);
  transform: translateY(-1px);
}
.tcs-all:active:not(:disabled) {
  transform: scale(0.96);
}
.tcs-all.on {
  background: var(--accent-strong);
  border-color: transparent;
  color: var(--on-accent);
}
.tcs-all.on:hover:not(:disabled) {
  background: var(--accent-strong-hover);
}
.tcs-all:disabled {
  color: var(--t3);
  cursor: default;
}
.tcs-people {
  margin-left: auto;
  font-size: var(--fs-xs);
  color: var(--t3);
  white-space: nowrap;
}

/* ── chips: one per tag, in the tag's own colour ── */
.tcs-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 136px;
  overflow-y: auto;
  padding: 2px;
  margin: -2px;
  scrollbar-width: thin;
}
.tcs-chip {
  height: var(--ctl);
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 4px 0 10px;
  border-radius: var(--r-pill);
  border: 1px solid color-mix(in srgb, var(--tc) 38%, var(--border));
  background: color-mix(in srgb, var(--tc) 7%, transparent);
  color: var(--t1);
  font-size: var(--fs-xs);
  font-weight: 650;
  cursor: pointer;
  animation: tcs-chip-in 0.46s var(--ease-spring) backwards;
  animation-delay: calc(var(--i) * 28ms);
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease,
    box-shadow var(--dur-slow) ease,
    transform var(--dur-slow) var(--ease-spring);
}
@keyframes tcs-chip-in {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.86);
  }
}
.tcs-chip:hover {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--tc) 14%, transparent);
}
.tcs-chip:active {
  transform: scale(0.95);
}
.tcs-chip.on {
  background: color-mix(in srgb, var(--tc) 22%, transparent);
  border-color: color-mix(in srgb, var(--tc) 80%, transparent);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--tc) 50%, transparent),
    0 4px 14px color-mix(in srgb, var(--tc) 28%, transparent);
}
.tcs-chip.empty {
  color: var(--t3);
}
.tcs-dot {
  position: relative;
  width: 9px;
  height: 9px;
  flex: none;
  border-radius: 50%;
  background: var(--tc);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--tc) 22%, transparent);
}
/* the click: the dot sends out a ring as the membrane inks in on the canvas */
.tcs-dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px solid var(--tc);
  opacity: 0;
}
.tcs-chip.on .tcs-dot::after {
  animation: tcs-ring 0.7s var(--ease-out);
}
@keyframes tcs-ring {
  from {
    opacity: 0.9;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(3.2);
  }
}
.tcs-chip-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tcs-count {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  display: grid;
  place-items: center;
  border-radius: var(--r-pill);
  background: var(--hover);
  color: var(--t2);
  font-size: 11px;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.tcs-chip.on .tcs-count {
  background: color-mix(in srgb, var(--tc) 30%, transparent);
  color: var(--t1);
}

/* ── strength ── */
.tcs-strength {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--ctl);
  padding-top: 2px;
  border-top: 1px solid var(--border);
}
.tcs-strength-label {
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--t2);
  white-space: nowrap;
}
.tcs-strength-val {
  width: 36px;
  text-align: right;
  font-size: 11px;
  font-weight: 700;
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.tcs-range {
  flex: 1;
  min-width: 0;
  height: 4px;
  appearance: none;
  -webkit-appearance: none;
  border-radius: 2px;
  background: linear-gradient(
    to right,
    var(--accent) var(--p),
    color-mix(in srgb, var(--t3) 35%, transparent) var(--p)
  );
  cursor: pointer;
}
.tcs-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid var(--accent);
  box-shadow: var(--shadow-sm);
  transition: transform var(--dur) var(--ease-spring);
}
.tcs-range:hover::-webkit-slider-thumb {
  transform: scale(1.15);
}
.tcs-range::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid var(--accent);
}
.tcs-range:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 4px;
}

/* the strip itself springs out of the header toggle (Transition name="tcs-pop") */
.tcs.tcs-pop-enter-active {
  transition:
    opacity 0.26s var(--ease-out),
    transform 0.44s var(--ease-spring);
}
.tcs.tcs-pop-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.2s ease;
}
.tcs.tcs-pop-enter-from,
.tcs.tcs-pop-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .tcs.tcs-pop-enter-active,
  .tcs.tcs-pop-leave-active {
    transition: opacity 0.15s linear;
  }
  .tcs.tcs-pop-enter-from,
  .tcs.tcs-pop-leave-to {
    transform: none;
  }
  .tcs-body,
  .tcs-chip,
  .tcs-chip.on .tcs-dot::after {
    animation: none;
  }
  .tcs-chip,
  .tcs-all {
    transition: none;
  }
}
</style>
