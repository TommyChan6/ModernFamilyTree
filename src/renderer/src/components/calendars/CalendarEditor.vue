<template>
  <!-- The project's calendars: pick one on the left (Gregorian is built in),
       shape it on the right — units, months (variable lengths, festival days),
       a leap rule, eras that count up or down, the Gregorian anchor and the
       display format. The ALMANAC on top re-lays live as you edit and a sample
       date converts between every calendar as you type. Opened via
       store.openCalendars({ focusId? }). Read-only in a tree visit. -->
  <Teleport to="body">
    <Transition name="ce">
      <div v-if="open" class="ce-overlay ink-veil" @pointerdown.self="close">
        <div
          ref="dialogEl"
          class="ce ink-mount ink-unroll"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="uid + '-title'"
          @keydown.ctrl.s.prevent="save"
          @keydown.meta.s.prevent="save"
        >
          <div class="ce-head">
            <span class="ce-head-ic" aria-hidden="true"
              ><UiIcon name="calendar-days" :size="17"
            /></span>
            <div class="ce-head-text">
              <h2 :id="uid + '-title'" class="ce-title">{{ t('calendars.editor.title') }}</h2>
              <p class="ce-tagline">{{ t('calendars.editor.tagline') }}</p>
            </div>
            <button
              type="button"
              class="ce-x"
              :title="t('calendars.editor.close')"
              :aria-label="t('calendars.editor.close')"
              @click="close"
            >
              <UiIcon name="x" :size="16" />
            </button>
          </div>

          <div class="ce-body">
            <!-- ── the list ── -->
            <nav class="ce-list" :aria-label="t('calendars.editor.list')">
              <button
                type="button"
                class="ce-item"
                :class="{ on: selectedId === 'gregorian' }"
                :aria-current="selectedId === 'gregorian' ? 'true' : undefined"
                @click="select('gregorian')"
              >
                <span class="ce-dot greg" aria-hidden="true"></span>
                <span class="ce-item-name">{{ t('calendars.gregorian') }}</span>
                <span
                  v-if="store.displayCalendarKey === 'gregorian' || !store.displayCalendar"
                  class="ce-badge"
                >
                  {{ t('calendars.editor.displayBadge') }}
                </span>
              </button>
              <button
                v-for="c in store.calendars"
                :key="c.id"
                type="button"
                class="ce-item"
                :class="{ on: selectedId === c.id }"
                :aria-current="selectedId === c.id ? 'true' : undefined"
                @click="select(c.id)"
              >
                <span
                  class="ce-dot"
                  :style="c.color ? { background: c.color } : null"
                  aria-hidden="true"
                ></span>
                <span class="ce-item-name">{{ c.name }}</span>
                <span v-if="store.displayCalendarKey === c.key" class="ce-badge">
                  {{ t('calendars.editor.displayBadge') }}
                </span>
              </button>
              <button
                v-if="!store.readOnly"
                type="button"
                class="btn btn-soft btn-sm ce-new"
                :class="{ on: selectedId === 'new' }"
                @click="select('new')"
              >
                <UiIcon name="plus" :size="14" />{{ t('calendars.editor.new') }}
              </button>
            </nav>

            <!-- ── new: preset cards ── -->
            <section
              v-if="selectedId === 'new'"
              class="ce-main ce-presets"
              :aria-label="t('calendars.editor.new')"
            >
              <p class="ce-lead">{{ t('calendars.editor.presetLead') }}</p>
              <div class="ce-preset-grid">
                <button
                  v-for="p in presetCards"
                  :key="p.id"
                  type="button"
                  class="ce-preset"
                  :disabled="busy"
                  @click="createFrom(p.id)"
                >
                  <AlmanacWheel :calendar="p.preview" :size="74" mini />
                  <span class="ce-preset-text">
                    <span class="ce-preset-name">{{ p.name }}</span>
                    <span class="ce-preset-desc">{{ p.desc }}</span>
                  </span>
                </button>
              </div>
            </section>

            <!-- ── Gregorian (built in) ── -->
            <section v-else-if="selectedId === 'gregorian'" class="ce-main ce-greg">
              <div class="ce-almanac">
                <AlmanacWheel
                  :calendar="gregPreview"
                  :size="300"
                  :today-day="gregToday"
                  :center-label="pluralUnit(t('calendars.units.day'))"
                />
                <div class="ce-almanac-side">
                  <h3 class="ce-h">{{ t('calendars.gregorian') }}</h3>
                  <p class="ce-note">{{ t('calendars.editor.gregNote') }}</p>
                  <label class="ce-check">
                    <input
                      type="radio"
                      name="ce-display"
                      :checked="!store.displayCalendar"
                      @change="store.setDisplayCalendar('gregorian')"
                    />
                    {{ t('calendars.editor.useForDisplay') }}
                  </label>
                </div>
              </div>
            </section>

            <!-- ── a custom calendar ── -->
            <section v-else-if="draft" class="ce-main">
              <div class="ce-almanac">
                <AlmanacWheel
                  :calendar="draft"
                  :year="almanacYear"
                  :size="300"
                  :today-day="todayDay"
                  :sample-day="sampleDay"
                  :hot="sample?.month || 0"
                  :focus="hot"
                  :center-label="pluralUnit(draft.units.day)"
                  :unit-label="dayCount"
                />
                <div class="ce-almanac-side">
                  <div class="ce-today">
                    <span class="eyebrow">{{ t('calendars.editor.todayInWorld') }}</span>
                    <strong class="ce-today-text">{{ todayText }}</strong>
                    <span v-if="!draft.today" class="ce-sub">{{
                      t('calendars.editor.todayFromEarth')
                    }}</span>
                  </div>
                  <div class="ce-try">
                    <span :id="uid + '-try'" class="eyebrow">{{
                      t('calendars.editor.tryDate')
                    }}</span>
                    <CalendarDateInput
                      v-model="sample"
                      :calendar="draft"
                      :calendar-key="draft.key"
                      :aria-label="t('calendars.editor.tryDate')"
                    />
                    <ul class="ce-conv" aria-live="polite">
                      <li v-for="c in conversions" :key="c.key" class="ce-conv-row">
                        <span class="ce-conv-name">{{ c.name }}</span>
                        <span class="ce-conv-val">{{ c.text }}</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <fieldset class="ce-fields" :disabled="store.readOnly">
                <!-- name + units -->
                <div class="ce-sec">
                  <label class="ce-lab" :for="uid + '-name'">{{ t('calendars.field.name') }}</label>
                  <input
                    :id="uid + '-name'"
                    v-model="draft.name"
                    class="ce-in ce-name"
                    maxlength="60"
                  />
                  <div class="ce-units">
                    <label v-for="u in ['year', 'month', 'day']" :key="u" class="ce-unit">
                      <span class="ce-sub">{{ t('calendars.field.unit.' + u) }}</span>
                      <input v-model="draft.units[u]" class="ce-in" maxlength="24" />
                    </label>
                  </div>
                </div>

                <!-- months -->
                <div class="ce-sec">
                  <div class="ce-sec-head">
                    <h3 class="ce-h">
                      {{ t('calendars.field.months', { unit: pluralUnit(draft.units.month) }) }}
                    </h3>
                    <span class="ce-sub">{{
                      t('calendars.field.yearLength', {
                        n: baseDays,
                        unit: pluralUnit(draft.units.day)
                      })
                    }}</span>
                  </div>
                  <ol class="ce-months">
                    <li
                      v-for="(m, i) in draft.months"
                      :key="i"
                      class="ce-month"
                      :class="{ ic: m.intercalary }"
                    >
                      <span class="ce-month-n">{{ i + 1 }}</span>
                      <input
                        v-model="m.name"
                        class="ce-in ce-month-name"
                        maxlength="32"
                        :aria-label="t('calendars.field.monthName', { n: i + 1 })"
                        @focus="hot = i + 1"
                        @blur="hot = 0"
                      />
                      <input
                        v-model.number="m.days"
                        type="number"
                        min="1"
                        :max="MAX_MONTH_DAYS"
                        class="ce-in ce-month-days"
                        :aria-label="t('calendars.field.monthDays', { n: i + 1 })"
                        @focus="hot = i + 1"
                        @blur="hot = 0"
                      />
                      <button
                        type="button"
                        class="icon-btn ce-mini"
                        :class="{ on: m.intercalary }"
                        :aria-pressed="m.intercalary ? 'true' : 'false'"
                        :title="t('calendars.field.intercalary')"
                        :aria-label="t('calendars.field.intercalary')"
                        @click="toggleIntercalary(i)"
                      >
                        <UiIcon name="sparkles" :size="13" />
                      </button>
                      <button
                        type="button"
                        class="icon-btn ce-mini"
                        :disabled="i === 0"
                        :title="t('calendars.field.moveUp')"
                        :aria-label="t('calendars.field.moveUp')"
                        @click="moveMonth(i, -1)"
                      >
                        <UiIcon name="chevron-up" :size="13" />
                      </button>
                      <button
                        type="button"
                        class="icon-btn ce-mini"
                        :disabled="draft.months.length <= 1"
                        :title="t('calendars.field.remove')"
                        :aria-label="t('calendars.field.remove')"
                        @click="removeMonth(i)"
                      >
                        <UiIcon name="x" :size="13" />
                      </button>
                    </li>
                  </ol>
                  <button type="button" class="btn btn-ghost btn-xs" @click="addMonth">
                    <UiIcon name="plus" :size="13" />{{
                      t('calendars.field.addMonth', { unit: draft.units.month })
                    }}
                  </button>
                </div>

                <!-- leap rule -->
                <div class="ce-sec">
                  <label class="ce-row">
                    <input
                      type="checkbox"
                      class="switch"
                      :checked="!!draft.leap"
                      @change="toggleLeap"
                    />
                    <span class="ce-h">{{ t('calendars.field.leap') }}</span>
                  </label>
                  <div v-if="draft.leap" class="ce-leap">
                    <span>{{ t('calendars.field.leapEvery') }}</span>
                    <input
                      v-model.number="draft.leap.every"
                      type="number"
                      min="1"
                      class="ce-in ce-num"
                      :aria-label="t('calendars.field.leapEveryLabel')"
                    />
                    <span>{{
                      t('calendars.field.leapYears', { unit: pluralUnit(draft.units.year) })
                    }}</span>
                    <select
                      v-model.number="draft.leap.month"
                      class="ce-in"
                      :aria-label="t('calendars.field.leapMonth')"
                    >
                      <option v-for="(m, i) in draft.months" :key="i" :value="i">
                        {{ m.name }}
                      </option>
                    </select>
                    <span>{{ t('calendars.field.leapGains') }}</span>
                    <input
                      v-model.number="draft.leap.days"
                      type="number"
                      min="1"
                      max="60"
                      class="ce-in ce-num"
                      :aria-label="t('calendars.field.leapDays')"
                    />
                    <span>{{ pluralUnit(draft.units.day) }}</span>
                  </div>
                </div>

                <!-- eras -->
                <div class="ce-sec">
                  <div class="ce-sec-head">
                    <h3 class="ce-h">{{ t('calendars.field.eras') }}</h3>
                    <span class="ce-sub">{{ t('calendars.field.erasHint') }}</span>
                  </div>
                  <div v-for="(e, i) in draft.eras" :key="e.id" class="ce-era">
                    <input
                      v-model="e.label"
                      class="ce-in ce-era-label"
                      maxlength="12"
                      :placeholder="t('calendars.field.eraLabel')"
                      :aria-label="t('calendars.field.eraLabel')"
                    />
                    <input
                      v-model="e.name"
                      class="ce-in ce-era-name"
                      maxlength="40"
                      :placeholder="t('calendars.field.eraName')"
                      :aria-label="t('calendars.field.eraName')"
                    />
                    <label class="ce-era-start">
                      <span class="ce-sub">{{ t('calendars.field.eraStart') }}</span>
                      <input v-model.number="e.start" type="number" class="ce-in ce-num" />
                    </label>
                    <div
                      class="seg ce-seg"
                      role="group"
                      :aria-label="t('calendars.field.eraDirection')"
                    >
                      <button
                        type="button"
                        class="seg-btn"
                        :class="{ on: !e.backward }"
                        :aria-pressed="!e.backward ? 'true' : 'false'"
                        @click="e.backward = false"
                      >
                        <UiIcon name="arrow-up" :size="12" />{{ t('calendars.field.countsUp') }}
                      </button>
                      <button
                        type="button"
                        class="seg-btn"
                        :class="{ on: e.backward }"
                        :aria-pressed="e.backward ? 'true' : 'false'"
                        @click="e.backward = true"
                      >
                        <UiIcon name="arrow-down" :size="12" />{{ t('calendars.field.countsDown') }}
                      </button>
                    </div>
                    <button
                      type="button"
                      class="icon-btn ce-mini"
                      :title="t('calendars.field.remove')"
                      :aria-label="t('calendars.field.remove')"
                      @click="draft.eras.splice(i, 1)"
                    >
                      <UiIcon name="x" :size="13" />
                    </button>
                  </div>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs"
                    :disabled="draft.eras.length >= MAX_ERAS"
                    @click="addEra"
                  >
                    <UiIcon name="plus" :size="13" />{{ t('calendars.field.addEra') }}
                  </button>
                </div>

                <!-- anchor -->
                <div class="ce-sec">
                  <h3 class="ce-h">{{ t('calendars.field.anchor') }}</h3>
                  <div class="ce-anchor">
                    <span>{{ t('calendars.field.anchorYear', { unit: draft.units.year }) }}</span>
                    <input
                      v-model.number="draft.anchor.year"
                      type="number"
                      class="ce-in ce-num"
                      :aria-label="t('calendars.field.anchorYearLabel')"
                    />
                    <span>{{ t('calendars.field.anchorBegan') }}</span>
                    <input
                      v-model.number="draft.anchor.gYear"
                      type="number"
                      class="ce-in ce-num"
                      :aria-label="t('calendars.field.gYear')"
                    />
                    <select
                      v-model.number="draft.anchor.gMonth"
                      class="ce-in"
                      :aria-label="t('calendars.field.gMonth')"
                    >
                      <option v-for="(m, i) in gregMonths" :key="i" :value="i + 1">{{ m }}</option>
                    </select>
                    <input
                      v-model.number="draft.anchor.gDay"
                      type="number"
                      min="1"
                      max="31"
                      class="ce-in ce-num ce-day"
                      :aria-label="t('calendars.field.gDay')"
                    />
                  </div>
                  <p class="ce-sub">{{ t('calendars.field.anchorHint') }}</p>
                </div>

                <!-- format -->
                <div class="ce-sec">
                  <div class="ce-sec-head">
                    <h3 class="ce-h">{{ t('calendars.field.format') }}</h3>
                    <span class="ce-sub ce-format-preview">{{ formatPreview }}</span>
                  </div>
                  <div class="ce-row">
                    <div class="seg" role="group" :aria-label="t('calendars.field.order')">
                      <button
                        v-for="o in ['dmy', 'mdy', 'ymd']"
                        :key="o"
                        type="button"
                        class="seg-btn"
                        :class="{ on: draft.format.order === o }"
                        :aria-pressed="draft.format.order === o ? 'true' : 'false'"
                        @click="draft.format.order = o"
                      >
                        {{ t('calendars.field.orders.' + o) }}
                      </button>
                    </div>
                    <div class="seg" role="group" :aria-label="t('calendars.field.monthStyle')">
                      <button
                        v-for="o in ['name', 'number']"
                        :key="o"
                        type="button"
                        class="seg-btn"
                        :class="{ on: draft.format.monthStyle === o }"
                        :aria-pressed="draft.format.monthStyle === o ? 'true' : 'false'"
                        @click="draft.format.monthStyle = o"
                      >
                        {{ t('calendars.field.monthStyles.' + o) }}
                      </button>
                    </div>
                  </div>
                </div>

                <!-- today in your world -->
                <div class="ce-sec">
                  <h3 class="ce-h">{{ t('calendars.field.today') }}</h3>
                  <div class="ce-row">
                    <CalendarDateInput
                      :model-value="todayValue"
                      :calendar="draft"
                      :calendar-key="draft.key"
                      :aria-label="t('calendars.field.today')"
                      @update:model-value="setToday"
                    />
                    <button
                      v-if="draft.today"
                      type="button"
                      class="btn btn-ghost btn-xs"
                      @click="draft.today = null"
                    >
                      {{ t('calendars.field.clearToday') }}
                    </button>
                  </div>
                </div>
              </fieldset>
            </section>
          </div>

          <div v-if="draft && selectedId !== 'new' && selectedId !== 'gregorian'" class="ce-foot">
            <button
              v-if="!store.readOnly"
              type="button"
              class="btn btn-ghost btn-sm ce-del"
              :disabled="busy"
              @click="remove"
            >
              <UiIcon name="trash-2" :size="14" />{{ t('calendars.editor.delete') }}
            </button>
            <label class="ce-check ce-display">
              <input
                type="radio"
                name="ce-display"
                :checked="store.displayCalendarKey === draft.key"
                @change="store.setDisplayCalendar(draft.key)"
              />
              {{ t('calendars.editor.useForDisplay') }}
            </label>
            <span class="ce-spacer"></span>
            <span v-if="error" class="ce-error" role="alert">{{ error }}</span>
            <template v-if="!store.readOnly">
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                :disabled="!dirty || busy"
                @click="revert"
              >
                {{ t('calendars.editor.revert') }}
              </button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                :class="{ 'is-loading': busy }"
                :disabled="!dirty || busy"
                @click="save"
              >
                {{ t('calendars.editor.save') }}
              </button>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useModalA11y } from '../../lib/a11y'
import { confirmDialog, toast } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import AlmanacWheel from './AlmanacWheel.vue'
import CalendarDateInput from './CalendarDateInput.vue'
import { format } from '../../../../shared/calendarMath'
import {
  applyCalendarPatch,
  baseYearDays,
  blankCalendar,
  calendarToDays,
  CALENDAR_PRESETS,
  convertDate,
  formatCalendarDate,
  gregorianToDays,
  MAX_ERAS,
  MAX_MONTH_DAYS,
  presetPatch
} from '../../../../shared/calendars'

const store = useMainStore()
const { t } = useI18n()
const uid = 'ce' + Math.random().toString(36).slice(2, 8)

const dialogEl = ref(null)
const open = computed(() => !!store.calendarEditor)
useModalA11y(dialogEl, { onClose: () => close(), initialFocus: '.ce-item.on, .ce-new' })

const selectedId = ref('gregorian')
const draft = ref(null)
const sample = ref(null)
const hot = ref(0)
const busy = ref(false)
const error = ref('')

const clone = (v) => JSON.parse(JSON.stringify(v))
const saved = computed(() => store.calendars.find((c) => c.id === selectedId.value) || null)
const dirty = computed(
  () =>
    !!draft.value && !!saved.value && JSON.stringify(draft.value) !== JSON.stringify(saved.value)
)

// ── Open / select ────────────────────────────────────────────────────────────
watch(
  () => store.calendarEditor,
  (req) => {
    if (!req) return
    error.value = ''
    const focus = req.focusId && store.calendars.find((c) => c.id === req.focusId)
    const disp = store.displayCalendar
    if (focus) select(focus.id)
    else if (req.create && !store.readOnly) select('new')
    else if (disp) select(disp.id)
    else if (store.calendars.length) select(store.calendars[0].id)
    else select(store.readOnly ? 'gregorian' : 'new')
  }
)

function select(id) {
  selectedId.value = id
  error.value = ''
  hot.value = 0
  const c = store.calendars.find((x) => x.id === id)
  draft.value = c ? clone(c) : null
  sample.value = c ? defaultSample(c) : null
}

// A saved calendar changed underneath (undo, another save): follow it,
// unless the draft holds unsaved edits.
watch(saved, (c, old) => {
  if (c && old && draft.value && JSON.stringify(draft.value) === JSON.stringify(old)) {
    draft.value = clone(c)
  }
})

function close() {
  if (dirty.value) {
    confirmDialog({
      title: t('calendars.editor.discardTitle'),
      message: t('calendars.editor.discardBody'),
      confirmLabel: t('calendars.editor.discard'),
      tone: 'danger',
      icon: 'undo-2'
    }).then((ok) => {
      if (ok) {
        draft.value = null
        store.closeCalendars()
      }
    })
    return
  }
  store.closeCalendars()
}

// ── Presets ──────────────────────────────────────────────────────────────────
function presetNames(id) {
  const base = `calendars.presets.${id}`
  const arr = (k) => {
    const v = t(`${base}.${k}`)
    return Array.isArray(v) ? v : []
  }
  return {
    name: t(`${base}.name`),
    units: {
      year: t(`${base}.units.year`),
      month: t(`${base}.units.month`),
      day: t(`${base}.units.day`)
    },
    months: arr('months'),
    eras: arr('eras')
  }
}
const presetCards = computed(() => [
  ...CALENDAR_PRESETS.map((p) => {
    const names = presetNames(p.id)
    const preview = applyCalendarPatch(blankCalendar('p', 'p', 'p', ''), presetPatch(p.id, names))
    return { id: p.id, name: names.name, desc: t(`calendars.presets.${p.id}.desc`), preview }
  }),
  {
    id: 'blank',
    name: t('calendars.presets.blank.name'),
    desc: t('calendars.presets.blank.desc'),
    preview: blankCalendar('b', 'b', 'b', '')
  }
])

async function createFrom(presetId) {
  if (busy.value) return
  busy.value = true
  const payload =
    presetId === 'blank'
      ? {
          name: t('calendars.presets.blank.name'),
          units: {
            year: t('calendars.units.year'),
            month: t('calendars.units.month'),
            day: t('calendars.units.day')
          },
          months: Array.from({ length: 12 }, (_, i) => ({
            name: t('calendars.presets.blank.month', { n: i + 1 }),
            days: 30
          }))
        }
      : { preset: presetId, names: presetNames(presetId) }
  const res = await store.saveCalendar(payload)
  busy.value = false
  if (!res.success) {
    error.value = res.error || ''
    return
  }
  select(res.data.id)
  // The first calendar of a project becomes how it shows dates.
  if (store.calendars.length === 1) store.setDisplayCalendar(res.data.key)
  toast(
    t('calendars.editor.created', {
      name: store.calendars.find((c) => c.id === res.data.id)?.name || ''
    }),
    { tone: 'success' }
  )
}

// ── Editing helpers ──────────────────────────────────────────────────────────
function addMonth() {
  const n = draft.value.months.length + 1
  draft.value.months.push({
    name: t('calendars.presets.blank.month', { n }),
    days: draft.value.months.at(-1)?.days || 30
  })
  hot.value = n
}
function removeMonth(i) {
  draft.value.months.splice(i, 1)
  if (draft.value.leap)
    draft.value.leap.month = Math.min(draft.value.leap.month, draft.value.months.length - 1)
}
function moveMonth(i, d) {
  const j = i + d
  const list = draft.value.months
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j], list[i]]
  if (draft.value.leap) {
    if (draft.value.leap.month === i) draft.value.leap.month = j
    else if (draft.value.leap.month === j) draft.value.leap.month = i
  }
  hot.value = j + 1
}
function toggleIntercalary(i) {
  const m = draft.value.months[i]
  if (m.intercalary) delete m.intercalary
  else m.intercalary = true
}
function toggleLeap() {
  draft.value.leap = draft.value.leap
    ? null
    : { every: 4, month: Math.max(0, draft.value.months.length - 1), days: 1 }
}
function addEra() {
  const first = draft.value.eras.length === 0
  draft.value.eras.push({
    id: crypto.randomUUID(),
    label: first ? t('calendars.field.eraLabelDefault') : '',
    name: '',
    start: first ? 1 : 0,
    backward: !first
  })
}

// A sanitized copy of the draft — what the previews read (never throws).
const safe = computed(() => {
  if (!draft.value) return null
  try {
    const c = clone(draft.value)
    c.months = c.months.map((m) => ({
      ...m,
      days: Math.max(1, Math.min(MAX_MONTH_DAYS, Math.round(Number(m.days) || 1)))
    }))
    return applyCalendarPatch(blankCalendar(c.id, c.project_id, c.key, ''), c)
  } catch {
    return null
  }
})
const baseDays = computed(() => (safe.value ? baseYearDays(safe.value) : 0))

// ── The almanac: today + the sample date ─────────────────────────────────────
const earthToday = () => {
  const d = new Date()
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    precision: 'day',
    calendar: 'gregorian'
  }
}
function defaultSample(c) {
  if (c.today)
    return {
      ...c.today,
      precision: c.today.day ? 'day' : c.today.month ? 'month' : 'year',
      calendar: c.key
    }
  try {
    return convertDate(earthToday(), null, c)
  } catch {
    return null
  }
}
const todayValue = computed(() => {
  const td = draft.value?.today
  if (!td) return null
  return {
    ...td,
    precision: td.day ? 'day' : td.month ? 'month' : 'year',
    calendar: draft.value.key
  }
})
function setToday(v) {
  draft.value.today =
    v && v.year != null ? { year: v.year, month: v.month ?? null, day: v.day ?? null } : null
}
const todayResolved = computed(() => {
  if (!safe.value) return null
  return todayValue.value || convertDate(earthToday(), null, safe.value)
})
const todayText = computed(() =>
  todayResolved.value && safe.value ? formatCalendarDate(safe.value, todayResolved.value) : ''
)
const almanacYear = computed(() => sample.value?.year ?? todayResolved.value?.year ?? 1)
function dayOfYear(dv) {
  if (!dv || dv.year == null || !safe.value) return null
  if (dv.year !== almanacYear.value) return null
  const start = calendarToDays(safe.value, dv.year)
  return calendarToDays(safe.value, dv.year, dv.month || 1, dv.day || 1) - start
}
const todayDay = computed(() =>
  todayResolved.value?.month ? dayOfYear(todayResolved.value) : null
)
const sampleDay = computed(() => (sample.value?.month ? dayOfYear(sample.value) : null))

/** The sample date in every other calendar (Gregorian first). */
const conversions = computed(() => {
  const s = sample.value
  const cal = safe.value
  if (!s || s.year == null || !cal) return []
  const out = [
    { key: 'gregorian', name: t('calendars.gregorian'), text: format(convertDate(s, cal, null)) }
  ]
  for (const c of store.calendars) {
    if (c.key === cal.key) continue
    out.push({ key: c.key, name: c.name, text: formatCalendarDate(c, convertDate(s, cal, c)) })
  }
  // …and a sense of scale: which Gregorian day the year begins on.
  const begins = format({
    ...convertDate(
      { year: s.year, month: 1, day: 1, precision: 'day', calendar: cal.key },
      cal,
      null
    )
  })
  out.push({
    key: '_begins',
    name: t('calendars.editor.yearBegins', {
      year: formatCalendarDate(cal, {
        year: s.year,
        month: null,
        day: null,
        precision: 'year',
        calendar: cal.key
      })
    }),
    text: begins
  })
  return out
})

const formatPreview = computed(() => {
  const cal = safe.value
  if (!cal) return ''
  const s = sample.value?.year != null ? sample.value : todayResolved.value
  if (!s) return ''
  const full = { ...s, month: s.month || 1, day: s.day || 1, precision: 'day' }
  return formatCalendarDate(cal, full)
})

const gregMonths = computed(() => {
  const list = t('chronicle.date.months')
  return Array.isArray(list) ? list : []
})
const gregPreview = computed(() => {
  const y = new Date().getFullYear()
  const names = gregMonths.value
  const c = blankCalendar('g', 'g', 'gregorian', '')
  c.months = Array.from({ length: 12 }, (_, i) => ({
    name: names[i] || String(i + 1),
    days: [
      31,
      (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28,
      31,
      30,
      31,
      30,
      31,
      31,
      30,
      31,
      30,
      31
    ][i]
  }))
  return c
})
const gregToday = computed(() => {
  const d = new Date()
  return (
    gregorianToDays(d.getFullYear(), d.getMonth() + 1, d.getDate()) -
    gregorianToDays(d.getFullYear(), 1, 1)
  )
})

const pluralUnit = (u) => t('calendars.plural', { unit: u || '' })
/** "30 days" / "1 day" for the almanac's centre readout. */
const dayCount = (n) =>
  `${n} ${n === 1 ? draft.value?.units.day || '' : pluralUnit(draft.value?.units.day)}`

// ── Save / revert / delete ───────────────────────────────────────────────────
function revert() {
  if (saved.value) draft.value = clone(saved.value)
  error.value = ''
}

async function save() {
  if (!draft.value || !dirty.value || busy.value || store.readOnly) return
  busy.value = true
  error.value = ''
  const { id, name, units, months, leap, eras, anchor, format: fmt, today, color } = draft.value
  const res = await store.saveCalendar({
    id,
    name,
    units,
    months,
    leap,
    eras,
    anchor,
    format: fmt,
    today,
    color
  })
  busy.value = false
  if (!res.success) {
    error.value = res.error || t('calendars.editor.saveFailed')
    return
  }
  const fresh = store.calendars.find((c) => c.id === id)
  if (fresh) draft.value = clone(fresh)
  toast(t('calendars.editor.saved'), { tone: 'success' })
}

async function remove() {
  const c = saved.value
  if (!c || busy.value) return
  const usage = await store.calendarUsage(c.id)
  const n = usage.success ? usage.data.dates + usage.data.traits : 0
  const ok = await confirmDialog({
    title: t('calendars.delete.title', { name: c.name }),
    message: n ? t('calendars.delete.inUse', { n }) : t('calendars.delete.body'),
    confirmLabel: n ? t('calendars.delete.convert') : t('calendars.delete.confirm'),
    tone: 'danger'
  })
  if (!ok) return
  busy.value = true
  const res = await store.deleteCalendar(c.id, n ? 'gregorian' : undefined)
  busy.value = false
  if (!res.success) {
    error.value = res.error || ''
    return
  }
  undoToast(
    n
      ? t('calendars.delete.doneConverted', { name: c.name, n: res.data.converted })
      : t('calendars.delete.done', { name: c.name }),
    'calendars:delete'
  )
  select(store.displayCalendar?.id || store.calendars[0]?.id || 'gregorian')
}
</script>

<style scoped>
.ce-overlay {
  position: fixed;
  inset: 0;
  z-index: 115;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(8, 10, 18, 0.5);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
}
.ce {
  position: relative;
  width: min(940px, 100%);
  height: min(700px, calc(100vh - 32px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 18px 14px;
  border-radius: var(--r-xl);
  background: var(--glass-soft);
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.ce::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 90px;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.1), transparent);
  pointer-events: none;
}
.ce-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
}
.ce-head-ic {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--r-md);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}
.ce-head-text {
  flex: 1;
  min-width: 0;
}
.ce-title {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--t1);
}
.ce-tagline {
  margin: 1px 0 0;
  font-size: var(--fs-sm);
  color: var(--t2);
}
.ce-x {
  display: grid;
  place-items: center;
  width: var(--ctl-md);
  height: var(--ctl-md);
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--t2);
  cursor: pointer;
}
.ce-x:hover {
  background: var(--hover);
  color: var(--t1);
}
.ce-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 210px 1fr;
  gap: 14px;
}
.ce-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  overflow-y: auto;
  padding-right: 4px;
  border-right: 1px solid var(--border);
}
.ce-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--ctl-md);
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--t1);
  font: inherit;
  font-size: var(--fs-sm);
  text-align: left;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease;
}
.ce-item:hover {
  background: var(--hover);
}
.ce-item.on {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.35);
}
.ce-dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--accent);
}
.ce-dot.greg {
  background: var(--t3);
}
.ce-item-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.ce-badge {
  flex: none;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.ce-new {
  margin-top: 6px;
  justify-content: flex-start;
}
.ce-main {
  min-width: 0;
  overflow-y: auto;
  padding-right: 6px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ce-lead {
  margin: 2px 0 0;
  color: var(--t2);
  font-size: var(--fs-sm);
}
.ce-preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}
.ce-preset {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--elevated);
  color: var(--t1);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    transform var(--dur) var(--ease-spring),
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.ce-preset:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.45);
  box-shadow: var(--shadow-sm);
}
.ce-preset-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.ce-preset-name {
  font-weight: 700;
  font-size: var(--fs-md);
}
.ce-preset-desc {
  color: var(--t2);
  font-size: var(--fs-sm);
  line-height: 1.35;
}
.ce-almanac {
  display: flex;
  gap: 18px;
  align-items: center;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--elevated);
}
.ce-almanac-side {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ce-today {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ce-today-text {
  font-size: var(--fs-lg);
  color: var(--t1);
}
.ce-try {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ce-conv {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.ce-conv-row {
  display: flex;
  gap: 10px;
  justify-content: space-between;
  font-size: var(--fs-sm);
}
.ce-conv-name {
  color: var(--t2);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ce-conv-val {
  color: var(--t1);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ce-fields {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ce-sec {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.ce-sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.ce-h {
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: 800;
  color: var(--t1);
}
.ce-lab {
  font-size: var(--fs-sm);
  font-weight: 800;
  color: var(--t1);
}
.ce-sub {
  font-size: var(--fs-xs);
  color: var(--t3);
}
.ce-note {
  margin: 0;
  color: var(--t2);
  font-size: var(--fs-sm);
  line-height: 1.45;
}
.ce-in {
  min-height: var(--ctl-sm);
  padding: 0 8px;
  border: 1px solid var(--control-border);
  border-radius: var(--r-sm);
  background: var(--elevated);
  color: var(--t1);
  font: inherit;
  font-size: var(--fs-sm);
  outline: none;
  min-width: 0;
}
.ce-in:focus {
  border-color: var(--accent);
  box-shadow: var(--focus-ring);
}
.ce-in:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.ce-name {
  font-weight: 700;
  font-size: var(--fs-md);
}
.ce-units {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.ce-unit {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.ce-months {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 4px 10px;
}
.ce-month {
  display: flex;
  align-items: center;
  gap: 4px;
}
.ce-month.ic .ce-month-name {
  font-style: italic;
  border-style: dashed;
}
.ce-month-n {
  width: 20px;
  text-align: right;
  color: var(--t3);
  font-size: var(--fs-xs);
  font-variant-numeric: tabular-nums;
}
.ce-month-name {
  flex: 1;
}
.ce-month-days {
  width: 58px;
}
.ce-mini {
  width: var(--ctl-sm);
  height: var(--ctl-sm);
}
.ce-mini.on {
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.14);
}
.ce-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.ce-leap,
.ce-anchor {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: var(--fs-sm);
  color: var(--t2);
}
.ce-num {
  width: 74px;
}
.ce-day {
  width: 56px;
}
.ce-era {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ce-era-label {
  width: 70px;
  font-weight: 700;
}
.ce-era-name {
  flex: 1;
  min-width: 140px;
}
.ce-era-start {
  display: flex;
  align-items: center;
  gap: 5px;
}
.ce-seg .seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.ce-format-preview {
  color: var(--accent-text);
  font-weight: 700;
  font-size: var(--fs-sm);
}
.ce-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--fs-sm);
  color: var(--t1);
  cursor: pointer;
}
.ce-foot {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.ce-spacer {
  flex: 1;
}
.ce-error {
  color: var(--danger-text);
  font-size: var(--fs-sm);
}
.ce-del {
  color: var(--danger-text);
}
.ce-enter-active,
.ce-leave-active {
  transition: opacity var(--dur) ease;
}
.ce-enter-active .ce,
.ce-leave-active .ce {
  transition: transform var(--dur2, 0.32s) var(--ease-spring);
}
.ce-enter-from,
.ce-leave-to {
  opacity: 0;
}
.ce-enter-from .ce,
.ce-leave-to .ce {
  transform: translateY(10px) scale(0.98);
}
@media (max-width: 720px) {
  .ce-body {
    grid-template-columns: 1fr;
  }
  .ce-list {
    flex-direction: row;
    flex-wrap: wrap;
    border-right: 0;
    border-bottom: 1px solid var(--border);
    padding-bottom: 6px;
  }
  .ce-almanac {
    flex-direction: column;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ce-preset,
  .ce-enter-active .ce,
  .ce-leave-active .ce {
    transition: none;
  }
}
</style>
