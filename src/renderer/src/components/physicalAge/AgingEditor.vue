<template>
  <!-- The anomaly editor's "Aging" section (single-person kinds): when the
       body stops aging, and stretches where it ages at another speed — as
       inputs, and as the aging graph above them you can drag. -->
  <div class="ag">
    <p class="ag-help">{{ t(`physicalAge.editor.help.${kindKey}`) }}</p>

    <div v-if="chartInput" class="ag-chart">
      <AgingChart
        :input="chartInput"
        :ref-year="refYear"
        :color="color"
        editable
        @span="onChartSpan"
        @stop="onChartStop"
        @jump="(j) => emit('jump', j)"
      />
    </div>
    <p v-else class="ag-empty">
      <UiIcon name="calendar-x" :size="14" />
      {{
        person
          ? t('physicalAge.editor.noBirth', { name: personName })
          : t('physicalAge.editor.noPerson')
      }}
    </p>

    <!-- stop age -->
    <div class="ag-row">
      <label class="ag-switch">
        <input
          type="checkbox"
          class="switch"
          :checked="aging.stopOn"
          @change="patch({ stopOn: $event.target.checked })"
        />
        <span>{{ t('physicalAge.editor.stopAt') }}</span>
      </label>
      <input
        class="ag-input ag-year ag-num"
        type="number"
        min="0"
        inputmode="numeric"
        :disabled="!aging.stopOn"
        :aria-label="t('physicalAge.editor.stopAge')"
        :value="aging.stopAt"
        @input="onStopInput($event.target.value)"
      />
      <span class="ag-unit">{{ t('physicalAge.editor.years') }}</span>
    </div>

    <!-- stretches -->
    <ol v-if="aging.spans.length" class="ag-spans">
      <li v-for="(s, i) in aging.spans" :key="s.key" class="ag-span">
        <span :id="`${uid}-f${i}`" class="ag-l">{{ t('physicalAge.editor.from') }}</span>
        <input
          class="ag-input ag-year"
          type="number"
          inputmode="numeric"
          :aria-labelledby="`${uid}-f${i}`"
          :placeholder="t('physicalAge.editor.since')"
          :value="s.from ?? ''"
          @input="setSpan(i, { from: yearIn($event.target.value) })"
        />
        <span :id="`${uid}-t${i}`" class="ag-l">{{ t('physicalAge.editor.to') }}</span>
        <input
          class="ag-input ag-year"
          type="number"
          inputmode="numeric"
          :aria-labelledby="`${uid}-t${i}`"
          :placeholder="t('physicalAge.editor.forGood')"
          :value="s.to ?? ''"
          @input="setSpan(i, { to: yearIn($event.target.value) })"
        />
        <select
          class="ag-input ag-rate"
          :aria-label="t('physicalAge.editor.speed')"
          :value="String(s.rate)"
          @change="setSpan(i, { rate: Number($event.target.value) })"
        >
          <option v-for="r in rateOptions(s.rate)" :key="r" :value="String(r)">
            {{ rateLabel(r) }}
          </option>
        </select>
        <button
          type="button"
          class="ag-mini"
          :title="t('physicalAge.editor.removeSpan')"
          :aria-label="t('physicalAge.editor.removeSpan')"
          @click="removeSpan(i)"
        >
          <UiIcon name="trash-2" :size="13" />
        </button>
      </li>
    </ol>
    <button
      v-if="aging.spans.length < AGING_SPANS_MAX"
      type="button"
      class="ag-add"
      @click="addSpan"
    >
      <UiIcon name="plus" :size="14" />{{ t('physicalAge.editor.addSpan') }}
    </button>
  </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import AgingChart from './AgingChart.vue'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import { AGING_RATE_STOPS, AGING_SPANS_MAX, dateYear } from '../../../../shared/physicalAge'
import { fmtRate } from '../timeline/TimelineAgeTicks.js'

const props = defineProps({
  /** { stopOn, stopAt, spans: [{ key, from, to, rate }] } (years). */
  aging: { type: Object, required: true },
  kind: { type: String, required: true },
  personId: { type: String, default: null },
  /** The draft's jumps (time traveller): [{ from, to }] years. */
  jumps: { type: Array, default: () => [] },
  color: { type: String, default: 'var(--accent)' }
})
const emit = defineEmits(['update:aging', 'jump'])
const { t } = useI18n()
const store = useMainStore()
const uid = useId()

const kindKey = computed(() =>
  ['time_traveler', 'immortal', 'revenant', 'stasis'].includes(props.kind) ? props.kind : 'stasis'
)
const refYear = computed(() => store.currentDate?.year ?? new Date().getFullYear())
const person = computed(() =>
  props.personId ? store.persons.find((p) => p.id === props.personId) || null : null
)
const personName = computed(() => person.value?.name || t('personForm.unnamed'))
const chartInput = computed(() => {
  const p = person.value
  const birth = p ? dateYear(p.birth) : null
  if (birth == null) return null
  return {
    birth,
    death: dateYear(p.death),
    jumps: props.kind === 'time_traveler' ? props.jumps : [],
    spans: props.aging.spans.filter((s) => s.from != null || s.to != null),
    stopAt: props.aging.stopOn ? props.aging.stopAt : null
  }
})

let key = 1000
function patch(p) {
  emit('update:aging', { ...props.aging, ...p })
}
function setSpan(i, p) {
  const spans = props.aging.spans.map((s, k) => (k === i ? { ...s, ...p } : s))
  patch({ spans })
}
function removeSpan(i) {
  patch({ spans: props.aging.spans.filter((_, k) => k !== i) })
}
function addSpan() {
  // A fresh stretch: twenty years after the last one (or 20 years into the life).
  const birth = chartInput.value?.birth ?? null
  const last = props.aging.spans[props.aging.spans.length - 1]
  const from = last?.to != null ? last.to + 10 : birth != null ? Math.round(birth + 20) : null
  const to = from != null ? from + 20 : null
  patch({ spans: [...props.aging.spans, { key: ++key, from, to, rate: 0 }] })
}
const yearIn = (raw) => {
  if (raw === '' || raw == null) return null
  const n = Math.round(Number(raw))
  return Number.isFinite(n) ? n : null
}
function onStopInput(raw) {
  const n = Number(raw)
  if (raw !== '' && Number.isFinite(n)) patch({ stopAt: Math.max(0, n) })
}
function onChartSpan({ i, ...p }) {
  setSpan(i, p)
}
function onChartStop(age) {
  patch({ stopAt: age })
}
const rateOptions = (cur) =>
  AGING_RATE_STOPS.includes(cur)
    ? AGING_RATE_STOPS
    : [...AGING_RATE_STOPS, cur].sort((a, b) => a - b)
const rateLabel = (r) =>
  r === 0
    ? t('physicalAge.rates.frozen')
    : r === 1
      ? t('physicalAge.rates.normal')
      : t('physicalAge.rateX', { n: fmtRate(r) })
</script>

<style scoped>
.ag {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.ag-help {
  margin: 0;
  font-size: 12px;
  color: var(--t3);
  line-height: 1.45;
}
.ag-chart {
  border: 1px solid var(--border);
  border-radius: var(--r-md, 10px);
  background: var(--bg-elev, transparent);
  padding: 6px 8px 2px;
}
.ag-empty {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 12px;
  color: var(--t3);
}
.ag-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ag-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--t2);
  cursor: pointer;
}
.ag-num {
  width: 72px;
}
.ag-unit {
  font-size: 12px;
  color: var(--t3);
}
.ag-spans {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ag-span {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ag-l {
  font-size: 12px;
  color: var(--t3);
}
.ag-input {
  border-radius: var(--r-sm);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  padding: 0 9px;
  height: var(--ctl-sm);
  outline: none;
  min-width: 0;
}
.ag-input:focus {
  border-color: var(--accent);
  box-shadow: var(--focus-ring);
}
.ag-input:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.ag-input:disabled {
  opacity: 0.55;
}
.ag-year {
  flex: 0 0 84px;
  width: 84px;
  font-variant-numeric: tabular-nums;
}
.ag-mini {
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
.ag-mini:hover {
  background: var(--hover);
  color: var(--t1);
}
.ag-add {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-sm);
  border: 1px dashed var(--border-strong);
  background: transparent;
  color: var(--accent-text);
  border-radius: var(--r-pill);
  padding: 0 12px 0 9px;
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.ag-add:hover {
  background: var(--hover);
}
.ag-rate {
  width: auto;
  min-width: 92px;
}
</style>
