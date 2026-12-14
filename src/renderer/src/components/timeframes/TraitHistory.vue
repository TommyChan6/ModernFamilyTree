<template>
  <div class="th" :class="{ 'th-open': open }">
    <div class="th-strip">
      <button
        class="th-toggle"
        type="button"
        :aria-expanded="open"
        :title="t('timeframes.historyHint')"
        @click="open = !open"
      >
        <UiIcon name="history" :size="13" />
        <span>{{ summary }}</span>
        <UiIcon class="th-chev" name="chevron-down" :size="13" />
      </button>
      <HistoryBar
        v-if="!open && dated"
        class="th-mini"
        compact
        :entries="entries"
        :domain="domain"
        :label-of="labelOf"
        :color-of="colorOf"
      />
      <span
        v-if="overlapIds.size"
        class="th-warn-ic"
        :title="t('timeframes.overlapHint')"
        role="img"
        :aria-label="t('timeframes.overlapHint')"
      >
        <UiIcon name="triangle-alert" :size="13" />
      </span>
    </div>

    <Transition name="th-body">
      <div v-if="open" class="th-body">
        <HistoryBar
          v-if="entries.length"
          editable
          axis
          :entries="entries"
          :domain="frozenDomain || domain"
          :label-of="labelOf"
          :color-of="colorOf"
          :selected-id="selId"
          :warn-ids="overlapIds"
          @select="selId = $event"
          @retime="retime"
        />
        <ol class="th-list" :class="{ 'th-list-axis': entries.length }">
          <li
            v-for="e in entries"
            :key="e.id"
            class="th-row"
            :class="{ 'th-sel': e.id === selId, 'th-overlap': overlapIds.has(e.id) }"
            @focusin="selId = e.id"
          >
            <div class="th-years">
              <input
                class="th-year"
                type="number"
                :aria-label="t('timeframes.from')"
                :placeholder="t('timeframes.fromPh')"
                :value="e.timeframe?.from?.year ?? ''"
                @input="setYear(e, 'from', $event.target.value)"
              />
              <span class="th-dash">–</span>
              <input
                class="th-year"
                type="number"
                :aria-label="t('timeframes.to')"
                :placeholder="t('timeframes.toPh')"
                :value="e.timeframe?.to?.year ?? ''"
                @input="setYear(e, 'to', $event.target.value)"
              />
            </div>
            <div class="th-value">
              <FieldInput
                :def="def"
                :model-value="e.value"
                :aria-label="fieldLabel(def) + ', ' + spanText(e.timeframe)"
                @update:model-value="setValue(e, $event)"
              />
            </div>
            <button
              class="th-x"
              type="button"
              :title="t('timeframes.removePeriod')"
              :aria-label="t('timeframes.removePeriod')"
              @click="remove(e)"
            >
              <UiIcon name="x" :size="14" />
            </button>
          </li>
        </ol>
        <div class="th-foot">
          <button class="btn btn-soft btn-xs" type="button" @click="addPeriod">
            <UiIcon name="plus" :size="13" />{{ t('timeframes.addPeriod') }}
          </button>
          <span v-if="overlapIds.size" class="th-note th-note-warn">
            <UiIcon name="triangle-alert" :size="12" />{{ t('timeframes.overlapHint') }}
          </span>
          <span v-else-if="gaps.length" class="th-note">{{
            t('timeframes.gapHint', { n: gaps.length })
          }}</span>
          <span v-else class="th-note">{{ t('timeframes.dragHint') }}</span>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
// The person form's history editor for a trait with timeframes: a compact
// strip under the input (what was in force when) that opens into a mini
// timeline — periods as segments you retime by dragging their edges, a row
// per period to edit its value and years, "+ Add period". Edits change the
// form draft only (`draft.history`); the form saves them as ONE write.
import { computed, ref, watch } from 'vue'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import UiIcon from '../ui/UiIcon.js'
import FieldInput from '../personForm/FieldInput.vue'
import HistoryBar from './HistoryBar.vue'
import { displayValue, historyDomain, spanText } from './historyFormat'
import { draftEntries } from './historyDraft'
import { fieldLabel } from '../../lib/dataLabels'
import { yearDate } from '../../../../shared/calendarMath'
import {
  findOverlaps,
  findGaps,
  currentValue,
  nextPeriodStart,
  spanOf
} from '../../../../shared/timeframes'

const props = defineProps({
  def: { type: Object, required: true },
  draft: { type: Object, required: true }
})
const emit = defineEmits(['update'])
const { t } = useI18n()
const store = useMainStore()
// The person's life frames the bar (when known).
const life = computed(() => ({
  birth: store.editingPerson?.birth?.year ?? null,
  death: store.editingPerson?.death?.year ?? null,
  now: store.currentDate?.year ?? new Date().getFullYear()
}))

const open = ref(false)
const selId = ref(null)
const entries = computed(() => draftEntries(props.draft))
const dated = computed(() => entries.value.some((e) => e.timeframe))
const domain = computed(() => historyDomain(entries.value, life.value))
// While an edge drags, the scale holds still (else the bar slides under the
// pointer as the domain follows the edit).
const frozenDomain = ref(null)
let unfreeze = 0
function freeze() {
  if (!frozenDomain.value) frozenDomain.value = domain.value
  clearTimeout(unfreeze)
  unfreeze = setTimeout(() => (frozenDomain.value = null), 700)
}

const overlapIds = computed(() => new Set(findOverlaps(entries.value).flat()))
const gaps = computed(() => findGaps(entries.value))
const summary = computed(() => {
  const n = entries.value.filter((e) => e.value != null && e.value !== '').length
  if (!n) return t('timeframes.none')
  if (!dated.value) return t('timeframes.alwaysSummary')
  return t('timeframes.periods', { n })
})

const labelOf = (e) => displayValue(props.def, e.value)
function colorOf(e) {
  if (props.def.type !== 'select') return ''
  return (props.def.config?.options || []).find((o) => o.id === e.value)?.color || ''
}

let tmp = 0
const newId = () => `new-${Date.now().toString(36)}-${++tmp}`

function commit(list) {
  const history = list.map((e) => ({ id: e.id, value: e.value, timeframe: e.timeframe }))
  emit('update', { history, value: currentValue(history) })
}
function patch(id, change) {
  commit(entries.value.map((e) => (e.id === id ? { ...e, ...change } : e)))
}

function setValue(e, value) {
  patch(e.id, { value })
}
function withYear(tf, side, year) {
  const next = { from: tf?.from ?? null, to: tf?.to ?? null, [side]: yearDate(year) }
  return next.from == null && next.to == null ? null : next
}
function setYear(e, side, raw) {
  patch(e.id, { timeframe: withYear(e.timeframe, side, raw) })
}
function retime(id, side, year) {
  freeze()
  const e = entries.value.find((x) => x.id === id)
  if (e) patch(id, { timeframe: withYear(e.timeframe, side, year) })
}
function remove(e) {
  commit(entries.value.filter((x) => x.id !== e.id))
}

/** A new period after the last one; the period that was open-ended (or
 *  timeless) is closed where the new one starts — a handover. */
function addPeriod() {
  const fallback = life.value.death ?? new Date().getFullYear()
  const start = nextPeriodStart(entries.value, fallback)
  const list = entries.value.map((e) => {
    const s = spanOf(e.timeframe)
    if (s.hi !== Infinity || s.lo > start) return e
    return { ...e, timeframe: { from: e.timeframe?.from ?? null, to: yearDate(start) } }
  })
  const id = newId()
  list.push({ id, value: null, timeframe: { from: yearDate(start), to: null } })
  selId.value = id
  open.value = true
  commit(list)
}

// A trait just switched to timeframes opens its editor once, so the change
// is visible where the user is looking.
watch(
  () => props.def.has_timeframe,
  (on, was) => {
    if (on && was === false) open.value = true
  }
)
</script>

<style scoped>
.th {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.th-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.th-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  height: var(--ctl-xs);
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--t2);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.12s,
    color 0.12s;
}
.th-toggle:hover,
.th-open .th-toggle {
  color: var(--accent-text);
  border-color: var(--accent);
}
.th-chev {
  transition: transform 0.18s var(--ease-out, ease-out);
}
.th-open .th-chev {
  transform: rotate(180deg);
}
.th-mini {
  flex: 1;
  min-width: 40px;
}
.th-warn-ic {
  display: inline-flex;
  color: var(--danger-text);
}
.th-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 26px 8px 8px;
  border: 1px dashed var(--border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--elevated) 55%, transparent);
}
.th-body-enter-active,
.th-body-leave-active {
  transition:
    opacity 0.18s,
    transform 0.18s var(--ease-out, ease-out);
}
.th-body-enter-from,
.th-body-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}
.th-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.th-list-axis {
  margin-top: 14px;
}
.th-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 4px 4px 6px;
  border-radius: 8px;
  border: 1px solid transparent;
}
.th-sel {
  border-color: var(--border);
  background: var(--surface);
}
.th-overlap .th-years {
  color: var(--danger-text);
}
.th-years {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.th-year {
  width: 64px;
  height: var(--ctl-sm);
  padding: 0 6px;
  font: inherit;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  border: 1px solid var(--control-border, var(--border));
  border-radius: 6px;
  background: var(--surface);
  color: var(--t1);
}
.th-year:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.th-dash {
  color: var(--t3);
}
.th-value {
  flex: 1;
  min-width: 0;
}
.th-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.th-x:hover {
  background: rgba(var(--danger-rgb), 0.1);
  color: var(--danger-text);
}
.th-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.th-note {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--t3);
}
.th-note-warn {
  color: var(--danger-text);
}
:root[data-theme='ink'] .th-toggle,
:root[data-theme='ink'] .th-body,
:root[data-theme='ink'] .th-year {
  border-radius: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .th-body-enter-active,
  .th-body-leave-active,
  .th-chev {
    transition: none;
  }
}
</style>
