<template>
  <!-- One control per FieldType. modelValue is always the CANONICAL value
       shape (see coerceValue in src/shared/fields.ts); empty = null. -->

  <!-- text -->
  <textarea
    v-if="def.type === 'text' && def.config.multiline"
    class="fi fi-area"
    :value="modelValue ?? ''"
    :aria-label="lbl"
    :placeholder="placeholder"
    rows="3"
    @input="emitVal($event.target.value)"
  ></textarea>
  <input
    v-else-if="def.type === 'text'"
    class="fi"
    type="text"
    :value="modelValue ?? ''"
    :aria-label="lbl"
    :placeholder="placeholder"
    @input="emitVal($event.target.value)"
  />

  <!-- boolean -->
  <button
    v-else-if="def.type === 'boolean'"
    class="fi-toggle"
    :class="{ on: modelValue === true, unset: modelValue == null }"
    type="button"
    :aria-label="lbl"
    :aria-pressed="modelValue == null ? 'mixed' : modelValue === true ? 'true' : 'false'"
    :title="modelValue == null ? t('personForm.input.notSetHint') : ''"
    @click="cycleBool"
  >
    <span class="fi-toggle-track"><span class="fi-toggle-thumb"></span></span>
    <span class="fi-toggle-label">{{ boolLabel }}</span>
    <!-- Pointer shortcut only: keyboard users reach "not set" by cycling the toggle. -->
    <span
      v-if="modelValue != null"
      class="fi-clear"
      aria-hidden="true"
      :title="t('personForm.input.clear')"
      @click.stop="emit('update:modelValue', null)"
      ><UiIcon name="x" :size="12"
    /></span>
  </button>

  <!-- number -->
  <div v-else-if="def.type === 'number'" class="fi-num-wrap">
    <input
      class="fi fi-num"
      type="number"
      :value="modelValue ?? ''"
      :min="def.config.min"
      :max="def.config.max"
      :step="def.config.step"
      :aria-label="lbl"
      :placeholder="placeholder || '—'"
      @input="emitVal($event.target.value)"
    />
    <span v-if="def.unit" class="fi-unit">{{ def.unit }}</span>
  </div>

  <!-- number_range -->
  <div v-else-if="def.type === 'number_range'" class="fi-range">
    <input
      class="fi fi-num"
      type="number"
      :value="rangeA"
      :aria-label="lbl + ' — ' + t('personForm.input.from')"
      :placeholder="t('personForm.input.from')"
      @input="emitRange('a', $event.target.value)"
    />
    <span class="fi-range-dash">–</span>
    <input
      class="fi fi-num"
      type="number"
      :value="rangeB"
      :aria-label="lbl + ' — ' + t('personForm.input.to')"
      :placeholder="t('personForm.input.to')"
      @input="emitRange('b', $event.target.value)"
    />
    <span v-if="def.unit" class="fi-unit">{{ def.unit }}</span>
  </div>

  <!-- select: chips when few options, dropdown when many -->
  <div
    v-else-if="def.type === 'select' && options.length <= 5"
    class="fi-chips"
    role="group"
    :aria-label="lbl"
  >
    <button
      v-for="opt in options"
      :key="opt.id"
      type="button"
      class="fi-chip"
      :class="{ active: modelValue === opt.id }"
      :aria-pressed="modelValue === opt.id"
      :style="opt.color ? { '--chip-c': opt.color } : {}"
      @click="emit('update:modelValue', modelValue === opt.id ? null : opt.id)"
    >
      <span v-if="opt.color" class="fi-chip-dot" aria-hidden="true"></span>{{ optionLabel(opt) }}
    </button>
  </div>
  <select
    v-else-if="def.type === 'select'"
    class="fi"
    :value="modelValue ?? ''"
    :aria-label="lbl"
    @change="emit('update:modelValue', $event.target.value || null)"
  >
    <option value="">—</option>
    <option v-for="opt in options" :key="opt.id" :value="opt.id">{{ optionLabel(opt) }}</option>
  </select>

  <!-- slider -->
  <div v-else-if="def.type === 'slider'" class="fi-slider" :class="{ unset: modelValue == null }">
    <span v-if="def.config.leftLabel" class="fi-slider-end">{{ def.config.leftLabel }}</span>
    <div class="fi-slider-track-wrap">
      <input
        class="fi-slider-input"
        :style="trackStyle"
        type="range"
        :min="def.config.min ?? 0"
        :max="def.config.max ?? 100"
        :step="def.config.step ?? 1"
        :aria-label="lbl"
        :aria-valuetext="sliderText"
        :value="modelValue ?? middle"
        @input="emitVal($event.target.value)"
      />
      <span class="fi-slider-bubble" aria-hidden="true" :style="{ left: bubbleLeft }">
        {{ modelValue == null ? '—' : modelValue + (def.unit ? ' ' + def.unit : '') }}
      </span>
    </div>
    <span v-if="def.config.rightLabel" class="fi-slider-end">{{ def.config.rightLabel }}</span>
    <button
      v-if="modelValue != null"
      class="fi-clear"
      type="button"
      :title="t('personForm.input.clear')"
      :aria-label="t('personForm.input.clear')"
      @click="emit('update:modelValue', null)"
    >
      <UiIcon name="x" :size="12" />
    </button>
  </div>

  <!-- dates in a custom calendar (calendars/), or any date once the project
       has calendars: [era] year [month] [day] + a converting calendar chip -->
  <CalendarDateInput
    v-else-if="calendarDate"
    class="fi-cal"
    :model-value="modelValue"
    :calendar-key="calKey"
    :switchable="def.type === 'date'"
    :aria-label="lbl"
    @update:model-value="emit('update:modelValue', $event)"
  />
  <div v-else-if="calendarRange" class="fi-cal-range">
    <CalendarDateInput
      :model-value="modelValue?.from ?? null"
      :calendar-key="rangeKey"
      :switchable="def.type === 'date_range'"
      :aria-label="lbl + ' — ' + t('personForm.input.from')"
      @update:model-value="emitCalRange('from', $event)"
    />
    <span class="fi-range-dash">–</span>
    <CalendarDateInput
      :model-value="modelValue?.to ?? null"
      :calendar-key="rangeKey"
      :aria-label="lbl + ' — ' + t('personForm.input.to')"
      @update:model-value="emitCalRange('to', $event)"
    />
  </div>

  <!-- date (year-precision editing for now, like the rest of the app) -->
  <div v-else-if="def.type === 'date'" class="fi-num-wrap">
    <input
      class="fi fi-num"
      type="number"
      :value="modelValue?.year ?? ''"
      :aria-label="lbl"
      :placeholder="t('personForm.input.year')"
      @input="emit('update:modelValue', yearDate($event.target.value))"
    />
  </div>

  <!-- date_range -->
  <div v-else-if="def.type === 'date_range'" class="fi-range">
    <input
      class="fi fi-num"
      type="number"
      :value="modelValue?.from?.year ?? ''"
      :aria-label="lbl + ' — ' + t('personForm.input.from')"
      :placeholder="t('personForm.input.from')"
      @input="emitDateRange('from', $event.target.value)"
    />
    <span class="fi-range-dash">–</span>
    <input
      class="fi fi-num"
      type="number"
      :value="modelValue?.to?.year ?? ''"
      :aria-label="lbl + ' — ' + t('personForm.input.to')"
      :placeholder="t('personForm.input.to')"
      @input="emitDateRange('to', $event.target.value)"
    />
  </div>

  <!-- markdown: a lore page, edited in its own editor (components/lore/) -->
  <LoreFieldInput
    v-else-if="def.type === 'markdown'"
    :def="def"
    :model-value="modelValue"
    :aria-label="lbl"
    @update:model-value="emit('update:modelValue', $event)"
  />

  <!-- reserved types -->
  <div v-else class="fi-reserved">{{ t('personForm.input.reserved') }}</div>
</template>

<script setup>
import { computed } from 'vue'
import { yearDate } from '../../../../shared/calendarMath'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { fieldLabel, optionLabel } from '../../lib/dataLabels'
import CalendarDateInput from '../calendars/CalendarDateInput.vue'
import LoreFieldInput from '../lore/LoreFieldInput.vue'
import { useMainStore } from '../../store/index.js'

const props = defineProps({
  def: { type: Object, required: true },
  modelValue: { type: null, default: null },
  placeholder: { type: String, default: '' },
  /** Accessible name (defaults to the trait's label). */
  ariaLabel: { type: String, default: '' },
  /** CSS gradient for the slider track (the gender bay passes one). */
  trackGradient: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()

const lbl = computed(() => props.ariaLabel || fieldLabel(props.def))

// ── Calendars (shared/calendars.ts) ──────────────────────────────────────────
// A plain Gregorian project keeps the year box; once the project has custom
// calendars (or the value / trait is in one) dates get the calendar input.
const store = useMainStore()
const isCustomKey = (k) => !!k && k !== 'gregorian'
const hasCalendars = computed(() => store.calendars.length > 0)
const calKey = computed(() =>
  props.def.type === 'custom_date'
    ? props.def.config.calendar || 'gregorian'
    : props.modelValue?.calendar || store.displayCalendarKey || 'gregorian'
)
const rangeKey = computed(() =>
  props.def.type === 'custom_date_range'
    ? props.def.config.calendar || 'gregorian'
    : props.modelValue?.from?.calendar ||
      props.modelValue?.to?.calendar ||
      store.displayCalendarKey ||
      'gregorian'
)
const calendarDate = computed(
  () =>
    props.def.type === 'custom_date' ||
    (props.def.type === 'date' && (hasCalendars.value || isCustomKey(props.modelValue?.calendar)))
)
const calendarRange = computed(
  () =>
    props.def.type === 'custom_date_range' ||
    (props.def.type === 'date_range' &&
      (hasCalendars.value ||
        isCustomKey(props.modelValue?.from?.calendar) ||
        isCustomKey(props.modelValue?.to?.calendar)))
)
function emitCalRange(side, v) {
  const cur = props.modelValue || { from: null, to: null }
  let next = { ...cur, [side]: v }
  // Switching the "from" calendar moves an empty "to" along with it.
  if (side === 'from' && v && next.to && next.to.calendar !== v.calendar && next.to.year == null) {
    next = { ...next, to: null }
  }
  emit('update:modelValue', next.from == null && next.to == null ? null : next)
}
const sliderText = computed(() =>
  props.modelValue == null
    ? t('personForm.input.notSet')
    : props.modelValue + (props.def.unit ? ' ' + props.def.unit : '')
)
const options = computed(() => props.def.config.options || [])
const middle = computed(() => {
  const min = props.def.config.min ?? 0
  const max = props.def.config.max ?? 100
  return (min + max) / 2
})

const boolLabel = computed(() => {
  if (props.modelValue == null) return t('personForm.input.notSet')
  const { leftLabel, rightLabel } = props.def.config
  return props.modelValue === true
    ? rightLabel || t('personForm.input.yes')
    : leftLabel || t('personForm.input.no')
})

const rangeA = computed(() => props.modelValue?.a ?? '')
const rangeB = computed(() => props.modelValue?.b ?? '')

const bubbleLeft = computed(() => {
  const min = props.def.config.min ?? 0
  const max = props.def.config.max ?? 100
  const v = props.modelValue ?? middle.value
  const frac = max > min ? (v - min) / (max - min) : 0.5
  return `${frac * 100}%`
})

const trackStyle = computed(() =>
  props.trackGradient ? { '--fi-track': props.trackGradient } : {}
)

function emitVal(raw) {
  if (props.def.type === 'text') {
    emit('update:modelValue', String(raw).trim() === '' ? null : String(raw))
  } else {
    emit('update:modelValue', raw === '' || raw == null ? null : Number(raw))
  }
}

function cycleBool() {
  // null → yes → no → null (a tap always does something visible)
  const v = props.modelValue
  emit('update:modelValue', v == null ? true : v === true ? false : null)
}

function emitRange(side, raw) {
  const cur = props.modelValue || { a: null, b: null }
  const num = raw === '' ? null : Number(raw)
  const next = { ...cur, [side]: Number.isFinite(num) ? num : null }
  emit('update:modelValue', next.a == null && next.b == null ? null : next)
}

function emitDateRange(side, raw) {
  const cur = props.modelValue || { from: null, to: null }
  const next = { ...cur, [side]: yearDate(raw) }
  emit('update:modelValue', next.from == null && next.to == null ? null : next)
}
</script>

<style scoped>
.fi {
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  outline: none;
  transition:
    border-color 0.15s,
    box-shadow 0.2s;
}
.fi:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--adim);
}
.fi:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.fi-cal-range {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.fi-area {
  resize: vertical;
  min-height: 56px;
}

/* toggle */
.fi-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  padding: 4px 0;
  cursor: pointer;
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
}
.fi-toggle-track {
  width: 34px;
  height: 19px;
  border-radius: 999px;
  background: var(--elevated);
  border: 1px solid var(--border);
  position: relative;
  transition: background 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  flex-shrink: 0;
}
.fi-toggle-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--t3);
  transition:
    transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1),
    background 0.2s;
}
.fi-toggle.on .fi-toggle-track {
  background: var(--adim);
  border-color: var(--accent);
}
.fi-toggle.on .fi-toggle-thumb {
  transform: translateX(15px);
  background: var(--accent);
}
.fi-toggle.unset .fi-toggle-thumb {
  transform: translateX(7.5px);
  opacity: 0.45;
}
.fi-toggle-label {
  color: var(--t2);
}
.fi-toggle.on .fi-toggle-label {
  color: var(--t1);
}

.fi-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  padding: 0;
  border-radius: 4px;
}
.fi-clear:hover {
  color: var(--danger-text);
}

/* number + ranges */
.fi-num-wrap,
.fi-range {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fi-num {
  min-width: 0;
}
.fi-unit {
  font-size: 12px;
  color: var(--t3);
  flex-shrink: 0;
}
.fi-range-dash {
  color: var(--t3);
  flex-shrink: 0;
}

/* select chips */
.fi-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.fi-chip {
  --chip-c: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  cursor: pointer;
  transition:
    transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1),
    background 0.16s,
    border-color 0.16s,
    color 0.16s;
}
.fi-chip:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--chip-c) 45%, transparent);
}
.fi-chip:active {
  transform: scale(0.94);
}
.fi-chip.active {
  background: color-mix(in srgb, var(--chip-c) 16%, transparent);
  border-color: var(--chip-c);
  color: var(--t1);
}
.fi-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--chip-c);
}

/* slider */
.fi-slider {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.fi-slider-end {
  font-size: 11.5px;
  color: var(--t3);
  flex-shrink: 0;
  max-width: 72px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fi-slider-track-wrap {
  position: relative;
  flex: 1;
  padding-top: 14px;
}
.fi-slider-input {
  --fi-track: linear-gradient(90deg, var(--adim), var(--accent));
  width: 100%;
  appearance: none;
  height: 6px;
  border-radius: 999px;
  background: var(--fi-track);
  outline: none;
  cursor: pointer;
}
.fi-slider-input:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 4px;
}
.fi-slider-input::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--t1);
  border: 2px solid var(--surface);
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.4);
  transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.fi-slider-input::-webkit-slider-thumb:hover {
  transform: scale(1.25);
}
.fi-slider.unset .fi-slider-input::-webkit-slider-thumb {
  opacity: 0.5;
}
.fi-slider-bubble {
  position: absolute;
  top: -4px;
  transform: translateX(-50%);
  font-size: 11px;
  font-weight: 600;
  color: var(--t2);
  background: var(--elevated);
  border: 1px solid var(--border);
  padding: 1px 6px;
  border-radius: 6px;
  pointer-events: none;
  white-space: nowrap;
  transition: left 0.08s linear;
}

.fi-reserved {
  font-size: 12.5px;
  color: var(--t3);
  font-style: italic;
  padding: 6px 0;
}

/* ── 水墨 ink theme: inputs are paper wells; toggles are little seals ────── */
:root[data-theme='ink'] .fi {
  border-radius: 3px;
  background: rgba(255, 251, 240, 0.55);
  border-color: rgba(48, 36, 20, 0.2);
  font-size: 13.5px;
  box-shadow: inset 0 1px 2px rgba(60, 40, 15, 0.06);
}
:root[data-theme='ink'] .fi:focus {
  border-color: rgba(179, 53, 42, 0.6);
  background: rgba(255, 252, 244, 0.85);
  box-shadow:
    inset 0 -1px 0 rgba(179, 53, 42, 0.5),
    0 0 0 3px rgba(179, 53, 42, 0.12);
}
:root[data-theme='ink'] .fi-toggle-track,
:root[data-theme='ink'] .fi-toggle-thumb {
  border-radius: 2px;
}
:root[data-theme='ink'] .fi-chip {
  border-radius: 3px 5px 4px 6px / 5px 3px 6px 4px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .fi-chip-dot {
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
</style>
