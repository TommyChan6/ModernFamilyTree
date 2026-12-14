<template>
  <!-- A date in any calendar: [era] year [month] [day], plus (switchable) a
       calendar chip that converts the value when you change calendars.
       Emits a DateValue in `calendarKey` (or the switched one), or null. -->
  <!-- The outer box is a size container: wide, the calendar chip shows the
       calendar's name; narrow (a form's Birth/Death slot), a short code; very
       narrow, just the icon — so year · era · month · day stay on one row. -->
  <div class="cdi-box">
    <div
      class="cdi"
      :class="{ empty: yearText === '', unknown }"
      role="group"
      :aria-label="ariaLabel || undefined"
    >
      <button
        v-if="switchable && options.length > 1"
        type="button"
        class="cdi-cal"
        :class="{ custom: key !== 'gregorian' }"
        aria-haspopup="menu"
        :aria-label="t('calendars.input.calendarIs', { name: current.name })"
        :title="t('calendars.input.calendarIs', { name: current.name })"
        :disabled="disabled"
        @click="openPicker"
      >
        <UiIcon name="calendar-days" :size="13" />
        <span class="cdi-cal-name">{{ current.name }}</span>
        <span class="cdi-cal-code">{{ current.code }}</span>
      </button>
      <input
        class="cdi-year"
        type="number"
        step="1"
        :value="yearText"
        :aria-label="t('calendars.input.year', { unit: unitYear })"
        :placeholder="placeholder || unitYearCap"
        :disabled="disabled"
        @input="setYear($event.target.value)"
      />
      <select
        v-if="eras.length"
        class="cdi-era"
        :value="eraId"
        :aria-label="t('calendars.input.era')"
        :disabled="disabled"
        @change="setEra($event.target.value)"
      >
        <option v-for="e in eras" :key="e.id" :value="e.id">{{ e.label || e.name }}</option>
      </select>
      <select
        class="cdi-month"
        :value="month || ''"
        :aria-label="t('calendars.input.month', { unit: unitMonth })"
        :disabled="disabled || yearText === ''"
        @change="setMonth($event.target.value)"
      >
        <option value="">{{ unitMonthCap }}</option>
        <option v-for="(m, i) in months" :key="i" :value="i + 1">{{ m }}</option>
      </select>
      <input
        v-if="month"
        class="cdi-day"
        type="number"
        min="1"
        :max="maxDay"
        :value="day || ''"
        :aria-label="t('calendars.input.day', { unit: unitDay })"
        :placeholder="unitDayCap"
        :disabled="disabled"
        @input="setDay($event.target.value)"
      />
      <span v-if="unknown" class="cdi-warn" :title="t('calendars.input.unknown')">
        <UiIcon name="circle-alert" :size="13" />
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import UiIcon from '../ui/UiIcon.js'
import { openContextMenu } from '../../lib/contextMenu'
import {
  convertDate,
  eraOf,
  gregorianMonthDays,
  monthDays,
  yearFromEra
} from '../../../../shared/calendars'

const props = defineProps({
  modelValue: { type: Object, default: null },
  /** 'gregorian' or a calendar key; the value's own calendar wins when set. */
  calendarKey: { type: String, default: 'gregorian' },
  /** A CalendarDef to read instead of the saved one (the editor's draft). */
  calendar: { type: Object, default: null },
  /** Offer a calendar chip (converts the value on change). */
  switchable: { type: Boolean, default: false },
  placeholder: { type: String, default: '' },
  ariaLabel: { type: String, default: '' },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const store = useMainStore()

// A calendar picked while the date is still empty (nothing to convert yet).
const pendingKey = ref(null)
const key = computed(
  () => props.modelValue?.calendar || pendingKey.value || props.calendarKey || 'gregorian'
)
const cal = computed(() => {
  if (key.value === 'gregorian') return null
  if (props.calendar && props.calendar.key === key.value) return props.calendar
  return store.calendarByKey.get(key.value) || null
})
const unknown = computed(() => key.value !== 'gregorian' && !cal.value)

const options = computed(() => [
  { key: 'gregorian', name: t('calendars.gregorian'), code: t('calendars.input.gregShort') },
  ...store.calendars.map((c) => ({ key: c.key, name: c.name, code: shortCode(c.name) }))
])
/** A calendar's chip code: its name's first word ("Twelve-Moon Reckoning" → "Twelve"). */
function shortCode(name) {
  const first =
    String(name || '')
      .trim()
      .split(/\s+/)[0] || ''
  const word = [...first].length > 8 ? first.split(/[-–]/)[0] : first
  const chars = [...word]
  // CJK names have no spaces: two characters read as the short form
  if (/[\u2E80-\uFFEF]/.test(word)) return chars.slice(0, 2).join('')
  return chars.length > 9 ? chars.slice(0, 8).join('') + '…' : word
}
const current = computed(
  () =>
    options.value.find((o) => o.key === key.value) || {
      key: key.value,
      name: t('calendars.input.unknown'),
      code: '?'
    }
)

/** The calendar list, as a menu under the chip (the app's context-menu host). */
function openPicker(e) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  openContextMenu(
    { x: Math.round(r.left), y: Math.round(r.bottom + 4) },
    [
      { heading: t('calendars.input.calendar') },
      ...options.value.map((o) => ({
        id: o.key,
        label: o.name,
        icon: o.key === 'gregorian' ? 'globe' : 'calendar-days',
        checked: o.key === key.value,
        run: () => switchCalendar(o.key)
      }))
    ],
    null,
    { viaKeyboard: e.detail === 0 }
  )
}

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const unitYear = computed(() => cal.value?.units.year || t('calendars.units.year'))
const unitMonth = computed(() => cal.value?.units.month || t('calendars.units.month'))
const unitDay = computed(() => cal.value?.units.day || t('calendars.units.day'))
const unitYearCap = computed(() => cap(unitYear.value))
const unitMonthCap = computed(() => cap(unitMonth.value))
const unitDayCap = computed(() => cap(unitDay.value))

const eras = computed(() => cal.value?.eras || [])
const year = computed(() => props.modelValue?.year ?? null)
const month = computed(() => props.modelValue?.month ?? null)
const day = computed(() => props.modelValue?.day ?? null)

/** The era the current year reads in (default: the first forward era). */
const eraId = computed(() => {
  if (!cal.value || !eras.value.length) return ''
  if (year.value == null) return (eras.value.find((e) => !e.backward) || eras.value[0]).id
  return eraOf(cal.value, year.value).era?.id || ''
})
const yearText = computed(() => {
  if (year.value == null) return ''
  return cal.value && eras.value.length
    ? String(eraOf(cal.value, year.value).n)
    : String(year.value)
})

const months = computed(() => {
  if (cal.value) return cal.value.months.map((m) => m.name)
  const list = t('chronicle.date.months')
  return Array.isArray(list) ? list : []
})
const maxDay = computed(() => {
  if (year.value == null || !month.value) return 31
  return cal.value
    ? monthDays(cal.value, year.value, month.value)
    : gregorianMonthDays(year.value, month.value)
})

function build(y, m, d) {
  if (y == null || !Number.isFinite(y)) return null
  if (!cal.value && !unknown.value && y === 0) return null // Gregorian has no year 0
  const mm = m ? Number(m) : null
  const lim =
    mm == null ? 31 : cal.value ? monthDays(cal.value, y, mm) || 1 : gregorianMonthDays(y, mm)
  const dd = mm && d ? Math.max(1, Math.min(lim, Math.round(Number(d)))) : null
  return {
    year: Math.round(y),
    month: mm,
    day: dd,
    precision: dd ? 'day' : mm ? 'month' : 'year',
    calendar: key.value
  }
}

function setYear(raw) {
  if (raw === '' || raw == null || !Number.isFinite(Number(raw))) {
    emit('update:modelValue', null)
    return
  }
  const n = Math.round(Number(raw))
  const y = cal.value && eras.value.length ? yearFromEra(cal.value, eraId.value, n) : n
  emit('update:modelValue', build(y, month.value, day.value))
}
function setEra(id) {
  if (year.value == null || !cal.value) return
  const n = eraOf(cal.value, year.value).n
  emit('update:modelValue', build(yearFromEra(cal.value, id, n), month.value, day.value))
}
function setMonth(v) {
  emit('update:modelValue', build(year.value, v || null, v ? day.value : null))
}
function setDay(v) {
  emit('update:modelValue', build(year.value, month.value, v || null))
}

/** Change calendars: the same day, re-expressed (precision kept). */
function switchCalendar(next) {
  const v = props.modelValue
  const to = next === 'gregorian' ? null : store.calendarByKey.get(next) || null
  if (!v || v.year == null) {
    pendingKey.value = next
    return
  }
  pendingKey.value = null
  // A value in a calendar that's gone can't be converted — re-label it.
  if (unknown.value) emit('update:modelValue', { ...v, calendar: next })
  else emit('update:modelValue', convertDate(v, cal.value, to))
}
</script>

<style scoped>
.cdi-box {
  container-type: inline-size;
  width: 100%;
  min-width: 0;
}
.cdi {
  display: flex;
  gap: 5px;
  align-items: center;
  min-width: 0;
  flex-wrap: wrap;
}
.cdi input,
.cdi select {
  min-height: 30px;
  border-radius: var(--r-sm);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  padding: 0 8px;
  outline: none;
  min-width: 0;
  transition:
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.cdi input:focus,
.cdi select:focus {
  border-color: var(--accent);
  box-shadow: var(--focus-ring);
}
.cdi input:focus-visible,
.cdi select:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.cdi-cal {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  max-width: 150px;
  min-height: 30px;
  padding: 0 9px;
  border: 1px solid var(--control-border);
  border-radius: 999px;
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.cdi-cal.custom {
  border-color: rgba(var(--accent-rgb), 0.45);
  color: var(--accent-text);
}
.cdi-cal:hover:not(:disabled) {
  background: var(--hover);
}
.cdi-cal:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.cdi-cal-name {
  overflow: hidden;
  text-overflow: ellipsis;
}
.cdi-cal-code {
  display: none;
}
/* A narrow box (a slot card): a short code, and every field shares one row. */
@container (max-width: 400px) {
  .cdi {
    flex-wrap: nowrap;
  }
  .cdi-cal {
    padding: 0 7px;
  }
  .cdi-cal-name {
    display: none;
  }
  .cdi-cal-code {
    display: inline;
  }
  .cdi-year {
    flex: 1 1 64px;
    min-width: 46px;
    width: auto;
  }
  .cdi-era {
    flex: 0 1 56px;
    min-width: 44px;
    width: auto;
  }
  .cdi-month {
    flex: 1 1 96px;
    min-width: 58px;
    width: auto;
  }
  .cdi-day {
    flex: 0 1 46px;
    min-width: 38px;
    width: auto;
  }
  .cdi input,
  .cdi select {
    padding: 0 6px;
  }
}
/* Very narrow: the chip keeps only its icon (its name is in the label). */
@container (max-width: 320px) {
  .cdi-cal {
    padding: 0 7px;
  }
  .cdi-cal-code {
    display: none;
  }
}
.cdi-year {
  width: 76px;
  font-weight: 700;
}
.cdi-era {
  width: 64px;
}
.cdi-month {
  width: 104px;
}
.cdi-month:disabled {
  opacity: 0.55;
}
.cdi-day {
  width: 56px;
}
.cdi-warn {
  display: inline-flex;
  color: var(--warning, var(--t3));
}
</style>
