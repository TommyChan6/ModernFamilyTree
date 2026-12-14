<template>
  <!-- A chronicle date: a year, optionally refined to a month and a day.
       Emits a year/month/day-precision DateValue, or null when the year is blank.
       Once the project has custom calendars it speaks them (calendars/). -->
  <CalendarDateInput
    v-if="useCalendars"
    :model-value="modelValue"
    :calendar-key="store.displayCalendarKey"
    :placeholder="placeholder"
    switchable
    @update:model-value="emit('update:modelValue', $event)"
  />
  <div
    v-else
    class="di"
    :class="{ empty: !year && year !== 0 }"
    role="group"
    :aria-labelledby="labelledby || undefined"
  >
    <input
      class="di-year"
      type="number"
      :value="year"
      :aria-label="placeholder || t('chronicle.date.year')"
      :placeholder="placeholder || t('chronicle.date.year')"
      step="1"
      @input="setYear($event.target.value)"
    />
    <select
      class="di-month"
      :aria-label="t('chronicle.date.month')"
      :value="month || ''"
      :disabled="!hasYear"
      @change="setMonth($event.target.value)"
    >
      <option value="">{{ t('chronicle.date.month') }}</option>
      <option v-for="(m, i) in months" :key="i" :value="i + 1">{{ m }}</option>
    </select>
    <input
      v-if="month"
      class="di-day"
      type="number"
      min="1"
      max="31"
      :value="day || ''"
      :aria-label="t('chronicle.date.day')"
      :placeholder="t('chronicle.date.day')"
      @input="setDay($event.target.value)"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import CalendarDateInput from '../calendars/CalendarDateInput.vue'

const props = defineProps({
  modelValue: { type: Object, default: null },
  // Blank → the localized 'Year'.
  placeholder: { type: String, default: '' },
  // id of the element that names this date (the group label)
  labelledby: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])

const { t } = useI18n()
const store = useMainStore()
const useCalendars = computed(
  () =>
    store.calendars.length > 0 ||
    (!!props.modelValue?.calendar && props.modelValue.calendar !== 'gregorian')
)
const months = computed(() => {
  const list = t('chronicle.date.months')
  return Array.isArray(list) ? list : []
})
const year = computed(() => props.modelValue?.year ?? '')
const month = computed(() => props.modelValue?.month ?? null)
const day = computed(() => props.modelValue?.day ?? null)
const hasYear = computed(() => year.value !== '' && year.value != null)

function build(y, m, d) {
  if (y === '' || y == null || !Number.isFinite(Number(y))) return null
  const mm = m ? Number(m) : null
  const dd = mm && d ? Math.max(1, Math.min(31, Number(d))) : null
  return {
    year: Math.round(Number(y)),
    month: mm,
    day: dd,
    precision: dd ? 'day' : mm ? 'month' : 'year',
    calendar: 'gregorian'
  }
}
function setYear(v) {
  emit('update:modelValue', build(v, month.value, day.value))
}
function setMonth(v) {
  emit('update:modelValue', build(year.value, v || null, v ? day.value : null))
}
function setDay(v) {
  emit('update:modelValue', build(year.value, month.value, v || null))
}
</script>

<style scoped>
.di {
  display: flex;
  gap: 5px;
  align-items: center;
}
.di input,
.di select {
  min-height: 30px;
  border-radius: var(--r-sm);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  padding: 0 8px;
  outline: none;
  transition:
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.di input:focus,
.di select:focus {
  border-color: var(--accent);
  box-shadow: var(--focus-ring);
}
.di input:focus-visible,
.di select:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.di-year {
  width: 84px;
  font-weight: 700;
}
.di-month {
  width: 82px;
}
.di-month:disabled {
  opacity: 0.45;
}
.di-day {
  width: 58px;
}
</style>
