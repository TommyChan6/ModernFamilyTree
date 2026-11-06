<template>
  <div class="tf">
    <div class="tf-head">
      <span id="tf-label" class="tf-label">{{ t('directory.filters.traits') }}</span>
      <select
        v-if="groups.length"
        v-model="pick"
        class="tf-add"
        :aria-label="t('directory.filters.addTrait')"
        @change="addFilter"
      >
        <option value="" disabled>{{ t('directory.filters.addTrait') }}</option>
        <optgroup
          v-for="g in groups"
          :key="g.category"
          :label="g.category || t('directory.filters.noType')"
        >
          <option v-for="d in g.defs" :key="d.id" :value="d.id">{{ fieldLabel(d) }}</option>
        </optgroup>
      </select>
    </div>

    <TransitionGroup name="tf-row" tag="div" class="tf-rows" aria-labelledby="tf-label">
      <div
        v-for="f in modelValue"
        :key="f.fieldId"
        class="tf-row"
        role="group"
        :aria-label="labelOf(f)"
      >
        <span class="tf-name" :title="labelOf(f)">
          <UiIcon :name="iconOf(f)" :size="13" />{{ labelOf(f) }}
        </span>

        <div v-if="f.kind === 'select'" class="tf-chips">
          <button
            v-for="o in optionsOf(f)"
            :key="o.id"
            type="button"
            class="tf-chip"
            :class="{ on: f.ids.includes(o.id), zero: !o.count }"
            :aria-pressed="f.ids.includes(o.id)"
            @click="toggleOption(f, o.id)"
          >
            <i
              v-if="o.color"
              class="tf-dot"
              aria-hidden="true"
              :style="{ background: o.color }"
            ></i>
            {{ o.label }}<span class="tf-n">{{ o.count }}</span>
          </button>
        </div>

        <div v-else-if="f.kind === 'boolean'" class="tf-chips">
          <button
            v-for="b in boolChoices(f)"
            :key="String(b.want)"
            type="button"
            class="tf-chip"
            :class="{ on: f.want === b.want }"
            :aria-pressed="f.want === b.want"
            @click="replace({ ...f, want: b.want })"
          >
            {{ b.label }}<span class="tf-n">{{ b.count }}</span>
          </button>
        </div>

        <div v-else-if="f.kind === 'number'" class="tf-range">
          <input
            class="tf-input"
            type="number"
            inputmode="decimal"
            :value="f.min ?? ''"
            :placeholder="extentOf(f)?.min ?? t('directory.filters.from')"
            :aria-label="`${labelOf(f)} — ${t('directory.filters.from')}`"
            @input="setNumber(f, 'min', $event.target.value)"
          />
          <span class="tf-dash" aria-hidden="true">–</span>
          <input
            class="tf-input"
            type="number"
            inputmode="decimal"
            :value="f.max ?? ''"
            :placeholder="extentOf(f)?.max ?? t('directory.filters.to')"
            :aria-label="`${labelOf(f)} — ${t('directory.filters.to')}`"
            @input="setNumber(f, 'max', $event.target.value)"
          />
        </div>

        <input
          v-else
          class="tf-input tf-text"
          type="text"
          :value="f.q"
          :placeholder="t('directory.filters.contains')"
          :aria-label="`${labelOf(f)} — ${t('directory.filters.contains')}`"
          @input="replace({ ...f, q: $event.target.value })"
        />

        <button
          type="button"
          class="tf-x"
          :title="t('directory.filters.removeTrait')"
          :aria-label="`${t('directory.filters.removeTrait')}: ${labelOf(f)}`"
          @click="remove(f)"
        >
          <UiIcon name="x" :size="13" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup>
// Directory → Filters → Traits. Pick any select / yes-no / number / text trait
// (the picker groups them by their type) and narrow the roster by its value.
// Filters AND together; the matching math is pure in people/traitFilters.ts.
import { computed, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import { fieldLabel, optionLabel } from '../../lib/dataLabels'
import { typeMeta } from '../personForm/fieldUi.js'
import { emptyFilter, numberExtent, optionCounts, pickerGroups } from './traitFilters'

const props = defineProps({
  /** The active filters (TraitFilter[]); replaced, never mutated. */
  modelValue: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue'])

const store = useMainStore()
const { t } = useI18n()
const pick = ref('')

const defOf = (f) => store.fieldDefById.get(f.fieldId)

const groups = computed(() =>
  pickerGroups(store.fieldDefs, new Set(props.modelValue.map((f) => f.fieldId)))
)

function labelOf(f) {
  return fieldLabel(defOf(f))
}
function iconOf(f) {
  const d = defOf(f)
  return d?.icon || typeMeta(d?.type).icon
}

function replace(next) {
  emit(
    'update:modelValue',
    props.modelValue.map((f) => (f.fieldId === next.fieldId ? next : f))
  )
}
function remove(f) {
  emit(
    'update:modelValue',
    props.modelValue.filter((x) => x.fieldId !== f.fieldId)
  )
}
function addFilter() {
  const def = store.fieldDefById.get(pick.value)
  pick.value = ''
  const f = def && emptyFilter(def)
  if (f) emit('update:modelValue', [...props.modelValue, f])
}

// ── per-kind controls ──
function toggleOption(f, id) {
  const ids = f.ids.includes(id) ? f.ids.filter((x) => x !== id) : [...f.ids, id]
  replace({ ...f, ids })
}

function optionsOf(f) {
  const counts = optionCounts(f.fieldId, store.persons, store.fieldValuesOf)
  return (defOf(f)?.config?.options || []).map((o) => ({
    id: o.id,
    label: optionLabel(o),
    color: o.color || '',
    count: counts.get(o.id) || 0
  }))
}

function boolChoices(f) {
  const def = defOf(f)
  const counts = optionCounts(f.fieldId, store.persons, store.fieldValuesOf)
  const label = (side, key) => def?.config?.[side] || t(key)
  return [
    {
      want: true,
      label: label('rightLabel', 'directory.filters.yes'),
      count: counts.get('true') || 0
    },
    {
      want: false,
      label: label('leftLabel', 'directory.filters.no'),
      count: counts.get('false') || 0
    }
  ]
}

function extentOf(f) {
  return numberExtent(f.fieldId, store.persons, store.fieldValuesOf)
}

function setNumber(f, side, raw) {
  const n = raw === '' ? null : Number(raw)
  replace({ ...f, [side]: Number.isFinite(n) ? n : null })
}
</script>

<style scoped>
.tf {
  flex: 1 1 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tf-head {
  display: flex;
  align-items: center;
  gap: 9px;
}
.tf-label {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: var(--t3);
}
.tf-add,
.tf-input {
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--control-border);
  border-radius: 20px;
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
}
.tf-add {
  cursor: pointer;
  max-width: 220px;
}
.tf-add:focus-visible,
.tf-input:focus-visible,
.tf-chip:focus-visible,
.tf-x:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.tf-rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tf-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 6px 8px 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  background: var(--elevated);
}
.tf-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  min-width: 96px;
  max-width: 160px;
  overflow: hidden;
  color: var(--t1);
  font-size: 12.5px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tf-name :deep(svg) {
  flex: none;
  color: var(--accent-text);
}
.tf-chips {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}
.tf-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.16s,
    color 0.16s,
    border-color 0.16s,
    transform 0.16s;
}
.tf-chip:hover {
  transform: translateY(-1px);
  color: var(--t1);
}
.tf-chip.zero:not(.on) {
  color: var(--t3);
}
.tf-chip.on {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.5);
  color: var(--t1);
}
.tf-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}
.tf-n {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.tf-range {
  display: flex;
  align-items: center;
  flex: 1;
  gap: 6px;
}
.tf-range .tf-input {
  width: 92px;
}
.tf-dash {
  color: var(--t3);
}
.tf-text {
  flex: 1;
  min-width: 140px;
}
.tf-x {
  display: grid;
  place-items: center;
  flex: none;
  width: 26px;
  height: 26px;
  margin-left: auto;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}
.tf-x:hover {
  background: rgba(var(--danger-rgb), 0.12);
  color: var(--danger-text);
}

.tf-row-enter-active,
.tf-row-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.26s var(--ease-out);
}
.tf-row-enter-from,
.tf-row-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
@media (prefers-reduced-motion: reduce) {
  .tf-row-enter-active,
  .tf-row-leave-active,
  .tf-chip {
    transition: none;
  }
}

/* ── 水墨 ink theme ── */
:root[data-theme='ink'] .tf-row {
  border-radius: 2px;
}
:root[data-theme='ink'] .tf-name,
:root[data-theme='ink'] .tf-chip {
  font-family: var(--font-ink-label);
}
</style>
