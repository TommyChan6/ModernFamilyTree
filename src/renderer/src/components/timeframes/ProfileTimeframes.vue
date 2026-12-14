<template>
  <section v-if="rows.length" class="pv-section ptf">
    <h2 class="ptf-h">
      {{ t('timeframes.profile.title') }}
      <span class="ptf-when" :class="{ 'ptf-when-past': year != null }">
        <UiIcon :name="year != null ? 'history' : 'clock'" :size="12" />
        {{
          year != null ? t('timeframes.inYear', { year: Math.floor(year) }) : t('timeframes.now')
        }}
      </span>
    </h2>

    <!-- scrub this life: the values below roll to the year -->
    <div class="ptf-scrub">
      <input
        class="ptf-range"
        type="range"
        :min="domain.lo"
        :max="domain.hi - 1"
        step="1"
        :value="year ?? domain.hi - 1"
        :aria-label="t('timeframes.profile.scrub')"
        :aria-valuetext="
          year != null ? t('timeframes.inYear', { year: Math.floor(year) }) : t('timeframes.now')
        "
        @input="scrub($event.target.value)"
      />
      <button
        v-if="local != null"
        class="ptf-now"
        type="button"
        :title="t('timeframes.profile.backToNow')"
        @click="local = null"
      >
        {{ t('timeframes.now') }}
      </button>
    </div>

    <div class="ptf-list">
      <div v-for="(r, i) in rows" :key="r.def.id" class="ptf-row" :style="{ '--i': i }">
        <div class="ptf-head">
          <UiIcon v-if="r.def.icon" :name="r.def.icon" :size="13" />
          <span>{{ fieldLabel(r.def) }}</span>
          <span v-if="r.active" class="ptf-span">{{ spanText(r.active.timeframe) }}</span>
        </div>
        <div class="ptf-value" :class="{ 'ptf-unknown': !r.text }">
          <FlapText :text="r.text" :dash="t('timeframes.unknownDash')" />
        </div>
        <HistoryBar
          class="ptf-bar"
          :entries="r.entries"
          :domain="domain"
          :label-of="(e) => displayValue(r.def, e.value)"
          :color-of="(e) => colorOf(r.def, e)"
          :playhead="year"
          :selected-id="r.active ? r.active.id : null"
          @select="jumpTo(r, $event)"
        />
      </div>
    </div>
  </section>
</template>

<script setup>
// The profile's "Through the years": every trait with a history, its value
// as of the scrubbed year on a split-flap board (FlapText — the board rolls
// as the Time slider or this section's own scrubber moves) and the whole
// history as a bar with a playhead. Clicking a period travels there.
import { computed, ref, watch } from 'vue'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import UiIcon from '../ui/UiIcon.js'
import FlapText from './FlapText.vue'
import HistoryBar from './HistoryBar.vue'
import { useAsOf } from './useAsOf'
import { displayValue, historyDomain, spanText } from './historyFormat'
import { fieldLabel } from '../../lib/dataLabels'
import { currentEntry, entryAt, hasValue, spanOf } from '../../../../shared/timeframes'

const props = defineProps({
  person: { type: Object, required: true }
})
const { t } = useI18n()
const store = useMainStore()
const asOf = useAsOf()

// The year shown: this section's own scrub, else the Time slider's, else now.
const local = ref(null)
watch(asOf.year, () => (local.value = null))
watch(
  () => props.person?.id,
  () => (local.value = null)
)
const year = computed(() => local.value ?? asOf.year.value)

const histories = computed(() => {
  const pid = props.person?.id
  if (!pid || !asOf.temporalIds.value.size) return []
  const out = []
  for (const def of store.fieldDefs) {
    if (!def.has_timeframe) continue
    const h = asOf.historyOf(pid, def.id)
    if (!h || !h.entries.some(hasValue)) continue
    out.push({ def, h, entries: h.entries.filter(hasValue) })
  }
  return out
})

const rows = computed(() =>
  histories.value.map(({ def, h, entries }) => {
    const active = year.value == null ? currentEntry(entries) : entryAt(h, year.value)
    return { def, entries, active, text: active ? displayValue(def, active.value) : '' }
  })
)

const domain = computed(() =>
  historyDomain(
    histories.value.flatMap((r) => r.entries),
    {
      birth: props.person?.birth?.year ?? null,
      death: props.person?.death?.year ?? null,
      now: store.currentDate?.year ?? new Date().getFullYear()
    }
  )
)

function scrub(raw) {
  const y = Number(raw)
  if (Number.isFinite(y)) local.value = y
}
function jumpTo(r, id) {
  const e = r.entries.find((x) => x.id === id)
  if (!e) return
  const s = spanOf(e.timeframe)
  local.value = Number.isFinite(s.lo) ? s.lo : Number.isFinite(s.hi) ? s.hi - 1 : null
}
function colorOf(def, e) {
  if (def.type !== 'select') return ''
  return (def.config?.options || []).find((o) => o.id === e.value)?.color || ''
}
</script>

<style scoped>
.ptf-h {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 14px;
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 2.2px;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--pa, var(--accent)) 65%, var(--t2));
}
.ptf-when {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.3px;
  text-transform: none;
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.ptf-when-past {
  color: var(--accent-text);
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
}
.ptf-scrub {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.ptf-range {
  flex: 1;
  height: 18px;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
}
.ptf-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--t3) 35%, transparent);
}
.ptf-range::-moz-range-track {
  height: 4px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--t3) 35%, transparent);
}
.ptf-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5px;
  border-radius: 50%;
  background: var(--accent-strong, var(--accent));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
}
.ptf-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 50%;
  background: var(--accent-strong, var(--accent));
}
.ptf-range:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 3px;
}
.ptf-now {
  height: var(--ctl-xs);
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--t2);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.ptf-now:hover {
  color: var(--accent-text);
  border-color: var(--accent);
}
.ptf-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ptf-row {
  display: grid;
  grid-template-columns: minmax(120px, 0.9fr) minmax(0, 2fr);
  grid-template-areas:
    'head bar'
    'value bar';
  column-gap: 16px;
  row-gap: 4px;
  align-items: center;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--glass-strong, var(--surface));
}
.ptf-head {
  grid-area: head;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--t3);
}
.ptf-span {
  margin-left: auto;
  font-weight: 600;
  letter-spacing: 0.2px;
  text-transform: none;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ptf-value {
  grid-area: value;
  font-size: 15px;
  font-weight: 700;
  color: var(--t1);
  min-width: 0;
}
.ptf-unknown {
  color: var(--t3);
}
.ptf-bar {
  grid-area: bar;
}
@media (max-width: 640px) {
  .ptf-row {
    grid-template-columns: 1fr;
    grid-template-areas: 'head' 'value' 'bar';
  }
}
:root[data-theme='ink'] .ptf-row,
:root[data-theme='ink'] .ptf-when {
  border-radius: 2px;
}
:root[data-theme='medieval'] .ptf-h {
  font-family: var(--font-caps, inherit);
}
/* values read in the theme's book face */
:root[data-theme='ink'] .ptf-value {
  font-family: var(--font-ink-serif, inherit);
  font-weight: 600;
}
:root[data-theme='medieval'] .ptf-value {
  font-family: var(--font-codex-serif, inherit);
  font-weight: 600;
}
</style>
