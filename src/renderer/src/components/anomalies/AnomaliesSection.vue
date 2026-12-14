<template>
  <!-- Focus pane → Anomalies: who is special and how they show. The effects
       themselves are drawn on the graph overlay (anomalyDraw.js); this is
       the switchboard and the list. Self-contained: reads/writes the store. -->
  <div class="an" :class="{ on: prefs.on }">
    <label class="an-head">
      <span class="an-icon" aria-hidden="true">
        <span class="an-orb o1"></span>
        <span class="an-orb o2"></span>
      </span>
      <span class="an-title">{{ t('anomalies.title') }}</span>
      <span v-if="prefs.on && list.length" class="an-count">{{ list.length }}</span>
      <input
        type="checkbox"
        class="switch"
        :checked="prefs.on"
        :aria-label="t('anomalies.pane.show')"
        @change="store.setAnomalyPrefs({ on: $event.target.checked })"
      />
    </label>

    <Transition name="an-open">
      <div v-if="prefs.on" class="an-body">
        <div class="an-row">
          <div :id="uid + '-motion'" class="an-label">{{ t('anomalies.pane.motion') }}</div>
          <div class="an-seg" role="group" :aria-labelledby="uid + '-motion'">
            <button
              v-for="m in MOTIONS"
              :key="m"
              type="button"
              class="an-opt"
              :class="{ active: prefs.motion === m }"
              :aria-pressed="prefs.motion === m"
              @click="store.setAnomalyPrefs({ motion: m })"
            >
              {{ t('anomalies.pane.' + m) }}
            </button>
          </div>
        </div>
        <label class="an-row an-check">
          <span class="an-label">{{ t('anomalies.pane.labels') }}</span>
          <span class="an-grow"></span>
          <input
            type="checkbox"
            class="switch"
            :checked="prefs.labels"
            :aria-label="t('anomalies.pane.labels')"
            @change="store.setAnomalyPrefs({ labels: $event.target.checked })"
          />
        </label>

        <ul v-if="list.length" class="an-list">
          <li
            v-for="(a, i) in list"
            :key="a.id"
            class="an-item"
            :class="{ focus: store.anomalyFocusId === a.id }"
            :style="{ '--c': a.color, '--i': i }"
            @pointerenter="store.anomalyFocusId = a.id"
            @pointerleave="clearFocus(a.id)"
          >
            <button
              type="button"
              class="an-main"
              :title="readOnly ? a.title : t('anomalies.editNamed', { name: a.title })"
              :disabled="readOnly"
              @click="store.openAnomalyEditor({ id: a.id })"
              @focus="store.anomalyFocusId = a.id"
              @blur="clearFocus(a.id)"
            >
              <span class="an-kind" aria-hidden="true">
                <UiIcon :name="a.icon" :size="13" />
              </span>
              <span class="an-text">
                <span class="an-name">{{ a.title }}</span>
                <span class="an-who">{{ a.who }}</span>
              </span>
            </button>
            <button
              type="button"
              class="an-gather"
              :title="t('anomalies.pane.focus')"
              :aria-label="t('anomalies.pane.focus') + ': ' + a.title"
              @click="store.gatherAnomaly(a.id)"
            >
              <UiIcon name="scan-search" :size="14" />
            </button>
          </li>
        </ul>
        <p v-else class="an-empty">{{ t('anomalies.pane.empty') }}</p>

        <button
          v-if="!readOnly"
          type="button"
          class="btn btn-sm btn-soft an-new"
          @click="store.openAnomalyEditor(seed())"
        >
          <UiIcon name="sparkles" :size="14" />{{ t('anomalies.new') }}
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import { anomalyColor, anomalyKind } from '../../../../shared/anomalies'
import { anomalyTitle } from './anomalyText'

const store = useMainStore()
const { t } = useI18n()
const uid = useId()
const MOTIONS = ['full', 'calm']

const prefs = computed(() => store.anomalyPrefs)
const readOnly = computed(() => store.readOnly)

// Names come from one id → name map per change of the people list.
const nameOf = computed(() => {
  const m = new Map()
  for (const p of store.persons) m.set(p.id, p.name || t('graph.unnamed'))
  return m
})
const list = computed(() => {
  const names = nameOf.value
  return store.anomalies.map((a) => ({
    id: a.id,
    title: anomalyTitle(a),
    icon: anomalyKind(a.kind).icon,
    color: anomalyColor(a),
    who: a.person_ids.map((id) => names.get(id) || t('graph.unnamed')).join(' · ')
  }))
})

function clearFocus(id) {
  if (store.anomalyFocusId === id) store.anomalyFocusId = null
}
/** A new anomaly starts with the current selection as its cast. */
function seed() {
  const ids = store.selectedPersonIds?.length
    ? store.selectedPersonIds
    : store.selectedPersonId
      ? [store.selectedPersonId]
      : []
  return { person_ids: [...ids] }
}
</script>

<style scoped>
.an {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.an-head {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.an-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--t2);
  flex: 1;
}
.an.on .an-title {
  color: var(--t1);
}
.an-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent-text);
  background: var(--adim);
  border-radius: 999px;
  padding: 1px 8px;
  font-variant-numeric: tabular-nums;
}
/* Two orbs circling one centre — two bodies, one soul. */
.an-icon {
  position: relative;
  width: 20px;
  height: 16px;
  flex-shrink: 0;
}
.an-orb {
  position: absolute;
  top: 4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid var(--t3);
  transition: border-color 0.3s ease;
}
.an-orb.o1 {
  left: 2px;
}
.an-orb.o2 {
  left: 10px;
}
.an.on .an-orb {
  border-color: var(--accent-text);
}
.an.on .an-orb.o1 {
  animation: an-swap 2.8s ease-in-out infinite;
}
.an.on .an-orb.o2 {
  animation: an-swap 2.8s ease-in-out infinite reverse;
}
@keyframes an-swap {
  50% {
    transform: translateX(4px) scale(0.8);
  }
}

.an-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--elevated) 70%, transparent);
  border: 1px solid var(--border);
}
.an-open-enter-active,
.an-open-leave-active {
  transition:
    opacity 0.26s ease,
    transform 0.32s cubic-bezier(0.22, 1.2, 0.36, 1);
  transform-origin: top center;
}
.an-open-enter-from,
.an-open-leave-to {
  opacity: 0;
  transform: translateY(-6px) scaleY(0.92);
}
.an-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.an-check {
  cursor: pointer;
}
.an-grow {
  flex: 1;
}
.an-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--t3);
  min-width: 56px;
  flex-shrink: 0;
}
.an-seg {
  display: flex;
  flex: 1;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--elevated);
}
.an-opt {
  flex: 1;
  height: var(--ctl-xs);
  padding: 0 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--t3);
  font-family: var(--font);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.an-opt.active {
  background: var(--surface);
  color: var(--t1);
  box-shadow: var(--shadow-sm);
}

.an-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 260px;
  overflow-y: auto;
}
.an-item {
  --c: var(--accent);
  display: flex;
  align-items: center;
  gap: 2px;
  border-radius: 9px;
  border: 1px solid transparent;
  animation: an-in 0.34s var(--ease-spring) backwards;
  animation-delay: calc(min(var(--i), 12) * 0.03s);
  transition:
    background var(--dur-fast) ease,
    border-color var(--dur-fast) ease;
}
.an-item.focus,
.an-item:hover {
  background: color-mix(in srgb, var(--c) 10%, var(--surface));
  border-color: color-mix(in srgb, var(--c) 40%, transparent);
}
.an-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 6px;
  border: none;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  border-radius: 8px;
}
.an-main:disabled {
  cursor: default;
}
.an-kind {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  color: var(--t1);
  background: color-mix(in srgb, var(--c) 28%, var(--elevated));
  border: 1px solid color-mix(in srgb, var(--c) 65%, transparent);
}
.an-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.an-name,
.an-who {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.an-name {
  font-size: 12.5px;
  font-weight: 700;
}
.an-who {
  font-size: 11px;
  color: var(--t3);
}
.an-gather {
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.an-gather:hover {
  background: var(--hover);
  color: var(--t1);
}
.an-empty {
  margin: 0;
  font-size: 12px;
  color: var(--t3);
  line-height: 1.45;
}
.an-new {
  align-self: flex-start;
  gap: 6px;
}
@keyframes an-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.97);
  }
}
@media (prefers-reduced-motion: reduce) {
  .an.on .an-orb,
  .an-item {
    animation: none;
  }
}
</style>
