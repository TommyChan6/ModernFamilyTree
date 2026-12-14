<template>
  <!-- Profile → Special status: each anomaly this person belongs to — the
       kind, their role in it, who shares it (click to go to them), its dates
       and note. The host wraps it in its own section heading. -->
  <ul class="pa">
    <li
      v-for="(a, i) in rows"
      :key="a.id"
      class="pa-card"
      :style="{ '--c': a.color, '--i': i }"
      @pointerenter="store.anomalyFocusId = a.id"
      @pointerleave="clearFocus(a.id)"
    >
      <span class="pa-ic" aria-hidden="true"><UiIcon :name="a.icon" :size="16" /></span>
      <div class="pa-body">
        <div class="pa-top">
          <span class="pa-title">{{ a.title }}</span>
          <span class="pa-role">{{ a.role }}</span>
          <button
            v-if="!store.readOnly"
            type="button"
            class="pa-edit"
            :title="t('anomalies.editNamed', { name: a.title })"
            :aria-label="t('anomalies.editNamed', { name: a.title })"
            @click="store.openAnomalyEditor({ id: a.id })"
          >
            <UiIcon name="pencil" :size="13" />
          </button>
        </div>
        <div v-if="a.kindLine" class="pa-kind">{{ a.kindLine }}</div>
        <div v-if="a.others.length" class="pa-others">
          <button
            v-for="o in a.others"
            :key="o.id"
            type="button"
            class="pa-chip"
            :style="{ '--pc': o.color }"
            @click="emit('navigate', o.id)"
          >
            <span class="pa-chip-role">{{ o.role }}</span>
            <span class="pa-chip-name">{{ o.name }}</span>
          </button>
        </div>
        <div v-if="a.dates" class="pa-dates">
          <UiIcon name="hourglass" :size="12" />{{ a.dates }}
        </div>
        <p v-if="a.note" class="pa-note">{{ a.note }}</p>
      </div>
    </li>
  </ul>
</template>

<script setup>
import { computed } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import { useKinship } from '../kinship/useKinship'
import { anomalyColor, anomalyKind } from '../../../../shared/anomalies'
import { anomalyDates, anomalyTitle, kindName, roleLabel, roleOf } from './anomalyText'

const props = defineProps({
  personId: { type: String, required: true }
})
const emit = defineEmits(['navigate'])
const store = useMainStore()
const { t, locale } = useI18n()
const kin = useKinship()

const rows = computed(() => {
  void locale.value
  const list = store.anomaliesOf.get(props.personId) || []
  return list.map((a) => {
    const title = anomalyTitle(a)
    return {
      id: a.id,
      title,
      icon: anomalyKind(a.kind).icon,
      color: anomalyColor(a),
      role: roleOf(a, props.personId),
      // With a custom title, still say what kind it is.
      kindLine: a.name ? kindName(a.kind) : '',
      others: a.person_ids
        .map((id, i) => ({ id, i }))
        .filter((o) => o.id !== props.personId)
        .map((o) => ({
          id: o.id,
          name: kin.personName(o.id),
          color: kin.personColor(o.id),
          role: roleLabel(a, o.i)
        })),
      dates: anomalyDates(a),
      note: a.note
    }
  })
})

function clearFocus(id) {
  if (store.anomalyFocusId === id) store.anomalyFocusId = null
}
</script>

<style scoped>
.pa {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pa-card {
  --c: var(--accent);
  position: relative;
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--c) 8%, var(--elevated));
  border: 1px solid color-mix(in srgb, var(--c) 38%, transparent);
  overflow: hidden;
  animation: pa-in 0.4s var(--ease-spring) backwards;
  animation-delay: calc(var(--i) * 0.05s);
}
/* a slow sheen crossing the card on hover (transform only) */
.pa-card::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    105deg,
    transparent 35%,
    color-mix(in srgb, var(--c) 22%, transparent) 50%,
    transparent 65%
  );
  transform: translateX(-100%);
  pointer-events: none;
}
.pa-card:hover::after {
  transform: translateX(100%);
  transition: transform 0.9s var(--ease-out);
}
.pa-ic {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--t1);
  background: color-mix(in srgb, var(--c) 28%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
  box-shadow: 0 0 14px color-mix(in srgb, var(--c) 35%, transparent);
}
.pa-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pa-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.pa-title {
  font-size: 14px;
  font-weight: 750;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pa-role {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: var(--r-pill);
  font-size: 11px;
  font-weight: 800;
  color: var(--t1);
  background: color-mix(in srgb, var(--c) 22%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
}
.pa-edit {
  margin-left: auto;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.pa-edit:hover {
  background: var(--hover);
  color: var(--t1);
}
.pa-kind {
  font-size: 12px;
  color: var(--t3);
}
.pa-others {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.pa-chip {
  --pc: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-sm);
  padding: 0 10px 0 4px;
  border-radius: var(--r-pill);
  border: 1px solid color-mix(in srgb, var(--pc) 45%, transparent);
  background: color-mix(in srgb, var(--pc) 12%, var(--surface));
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  cursor: pointer;
  transition: transform 0.2s var(--ease-spring);
}
.pa-chip:hover {
  transform: translateY(-1px);
}
.pa-chip-role {
  padding: 1px 7px;
  border-radius: var(--r-pill);
  font-size: 11px;
  font-weight: 750;
  color: var(--t2);
  background: var(--elevated);
}
.pa-chip-name {
  font-weight: 650;
}
.pa-dates {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 650;
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.pa-note {
  margin: 2px 0 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--t2);
  white-space: pre-wrap;
}
@keyframes pa-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .pa-card {
    animation: none;
  }
  .pa-card:hover::after {
    transition: none;
  }
}
</style>
