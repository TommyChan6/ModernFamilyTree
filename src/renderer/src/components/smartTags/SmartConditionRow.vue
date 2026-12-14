<template>
  <!-- One condition as a sentence: [subject ▾] [op ▾] [value] ×. -->
  <li class="scr" :class="{ broken: hard }">
    <div class="scr-line">
      <select
        class="scr-subject"
        :value="cond.fieldId"
        :aria-label="t('smartTags.chooseField')"
        @change="setField($event.target.value)"
      >
        <option v-if="missing" :value="cond.fieldId">{{ t('smartTags.missingTrait') }}</option>
        <optgroup :label="t('smartTags.traitsGroup')">
          <option v-for="d in traitChoices" :key="d.id" :value="d.id">{{ fieldLabel(d) }}</option>
        </optgroup>
        <optgroup :label="t('smartTags.builtinsGroup')">
          <option v-for="b in SMART_BUILTINS" :key="b" :value="b">
            {{ t(`smartTags.builtin.${b.slice(1)}`) }}
          </option>
        </optgroup>
      </select>

      <select
        class="scr-op"
        :value="cond.op"
        :aria-label="t('smartTags.chooseOp')"
        @change="setOp($event.target.value)"
      >
        <option v-for="op in ops" :key="op" :value="op">{{ opWords(cond.fieldId, op) }}</option>
      </select>

      <!-- value -->
      <input
        v-if="vk === 'text'"
        class="scr-in scr-text"
        type="text"
        maxlength="200"
        :value="cond.value ?? ''"
        :placeholder="t('smartTags.valuePh')"
        :aria-label="t('smartTags.valuePh')"
        @input="setValue($event.target.value)"
      />
      <span v-else-if="vk === 'number'" class="scr-num">
        <input
          class="scr-in scr-n"
          :class="{ 'scr-n-wide': cond.fieldId === '@aliveIn' && asOf }"
          type="number"
          :step="cond.fieldId === '@birthDecade' ? 10 : 'any'"
          :value="cond.value ?? ''"
          :placeholder="numberPh"
          :aria-label="numberPh"
          @input="setValue(numOrNull($event.target.value))"
        />
        <span v-if="cond.fieldId === '@birthDecade'" class="scr-suffix" aria-hidden="true">s</span>
      </span>
      <span v-else-if="vk === 'range'" class="scr-range">
        <input
          class="scr-in scr-n"
          type="number"
          :value="cond.value?.min ?? ''"
          :placeholder="t('smartTags.min')"
          :aria-label="t('smartTags.min')"
          @input="setRange('min', $event.target.value)"
        />
        <span class="scr-dash" aria-hidden="true">–</span>
        <input
          class="scr-in scr-n"
          type="number"
          :value="cond.value?.max ?? ''"
          :placeholder="t('smartTags.max')"
          :aria-label="t('smartTags.max')"
          @input="setRange('max', $event.target.value)"
        />
      </span>
      <select
        v-else-if="vk === 'key'"
        class="scr-in scr-key"
        :value="cond.value ?? ''"
        :aria-label="keyLabel"
        @change="setValue($event.target.value)"
      >
        <option value="" disabled>{{ keyLabel }}</option>
        <option v-for="k in keyChoices" :key="k.id" :value="k.id">{{ k.label }}</option>
      </select>

      <button
        type="button"
        class="scr-x"
        :title="t('smartTags.removeCondition')"
        :aria-label="t('smartTags.removeCondition')"
        @click="emit('remove')"
      >
        <UiIcon name="x" :size="14" />
      </button>
    </div>

    <!-- select options as toggle chips -->
    <div
      v-if="vk === 'options'"
      class="scr-opts"
      role="group"
      :aria-label="t('smartTags.pickOptions')"
    >
      <button
        v-for="o in options"
        :key="o.id"
        type="button"
        class="scr-opt"
        :class="{ on: picked.has(o.id) }"
        :aria-pressed="picked.has(o.id)"
        :style="o.color ? { '--oc': o.color } : null"
        @click="toggleOption(o.id)"
      >
        <span class="scr-opt-dot" aria-hidden="true"></span>{{ optionLabel(o) }}
      </button>
      <span v-if="!options.length" class="scr-none">{{ t('smartTags.noOptions') }}</span>
    </div>

    <div v-if="issue" class="scr-issue" :class="{ soft: !hard }">
      <UiIcon :name="hard ? 'triangle-alert' : 'info'" :size="12" />
      {{ t(`smartTags.issue.${issue}`) }}
    </div>
  </li>
</template>

<script setup>
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import { defaultNameLabel, fieldLabel, optionLabel, relTypeLabel } from '../../lib/dataLabels'
import {
  SMART_BUILTINS,
  conditionIssue,
  isBuiltin,
  newCondition,
  opsFor,
  valueKindOf,
  withOp
} from '../../../../shared/smartTags'
import { opWords } from './ruleWords.js'

const props = defineProps({
  cond: { type: Object, required: true },
  /** The smart tag being edited (excluded from "Tag is in…"). */
  selfId: { type: String, default: null },
  /** The rule follows the Time slider (an alive-in may leave its year empty). */
  asOf: { type: Boolean, default: false }
})
const emit = defineEmits(['update', 'remove'])
const { t } = useI18n()
const store = useMainStore()

const def = computed(() => store.fieldDefById.get(props.cond.fieldId) || null)
const missing = computed(() => !isBuiltin(props.cond.fieldId) && !def.value)
const kind = computed(() =>
  isBuiltin(props.cond.fieldId) ? props.cond.fieldId : String(def.value?.type ?? '')
)
const textual = computed(() => kind.value === 'text' || kind.value === 'markdown')
const ops = computed(() => {
  const list = opsFor(kind.value)
  return list.includes(props.cond.op) ? list : [props.cond.op, ...list]
})
// Text "is exactly" takes a word; numeric "equals" a number.
const vk = computed(() =>
  props.cond.op === 'equals' && textual.value ? 'text' : valueKindOf(props.cond.op)
)
const traitChoices = computed(() => [...store.fieldDefs].sort((a, b) => a.order - b.order))
const options = computed(() => def.value?.config?.options || [])
const picked = computed(() => new Set(Array.isArray(props.cond.value) ? props.cond.value : []))

const tagIds = computed(() => new Set(store.tags.map((tg) => tg.id)))
const issue = computed(() =>
  conditionIssue(props.cond, store.fieldDefById, tagIds.value, { asOf: props.asOf })
)
const hard = computed(() => !!issue.value && issue.value !== 'incomplete')

const numberPh = computed(() => {
  if (props.cond.fieldId === '@birthDecade') return t('smartTags.decadePh')
  if (props.cond.fieldId === '@generation') return t('smartTags.generationPh')
  if (props.cond.fieldId === '@aliveIn' && props.asOf) return t('smartTags.sliderYearPh')
  if (props.cond.fieldId === '@aliveIn' || kind.value === 'date' || kind.value === 'date_range')
    return t('smartTags.yearPh')
  return t('smartTags.numberPh')
})
const keyLabel = computed(() =>
  props.cond.fieldId === '@tag' ? t('smartTags.pickTag') : t('smartTags.pickType')
)
const keyChoices = computed(() => {
  if (props.cond.fieldId === '@tag')
    return store.tags
      .filter((tg) => tg.id !== props.selfId)
      .map((tg) => ({ id: tg.id, label: defaultNameLabel(tg.label) }))
  return store.relTypes.map((d) => ({ id: d.key, label: relTypeLabel(d) }))
})

const numOrNull = (s) => (s === '' || s == null || !Number.isFinite(Number(s)) ? null : Number(s))

function setField(fieldId) {
  emit('update', newCondition(props.cond.id, fieldId, store.fieldDefById.get(fieldId)))
}
function setOp(op) {
  emit('update', withOp(props.cond, op, textual.value))
}
function setValue(value) {
  emit('update', { ...props.cond, value })
}
function setRange(end, raw) {
  emit('update', { ...props.cond, value: { ...(props.cond.value || {}), [end]: numOrNull(raw) } })
}
function toggleOption(id) {
  const next = new Set(picked.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  // keep the def's option order
  emit('update', {
    ...props.cond,
    value: options.value.map((o) => o.id).filter((x) => next.has(x))
  })
}
</script>

<style scoped>
.scr {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 8px 8px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--elevated) 55%, transparent);
  transition:
    border-color var(--dur) ease,
    background-color var(--dur) ease;
}
.scr.broken {
  border-color: color-mix(in srgb, var(--amber, var(--danger)) 55%, var(--border));
}
.scr-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.scr-subject,
.scr-op,
.scr-in {
  min-height: var(--ctl-sm);
  padding: 0 8px;
  border: 1px solid var(--control-border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  min-width: 0;
}
.scr-subject {
  font-weight: 700;
  max-width: 180px;
}
.scr-op {
  color: var(--t2);
  max-width: 170px;
}
.scr-text {
  flex: 1 1 120px;
}
.scr-n {
  width: 92px;
}
/* "Slider year" placeholder (Follow the Time slider) needs room to read whole. */
.scr-n-wide {
  width: 16ch;
}
.scr-key {
  flex: 1 1 140px;
}
.scr-subject:focus-visible,
.scr-op:focus-visible,
.scr-in:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.scr-num,
.scr-range {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.scr-suffix,
.scr-dash {
  color: var(--t3);
  font-size: 13px;
}
.scr-x {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.scr-x:hover {
  color: var(--danger-text);
  background: var(--hover);
}
.scr-opts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.scr-opt {
  --oc: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: var(--ctl-xs);
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--t2);
  font-size: 12px;
  cursor: pointer;
  transition:
    background-color var(--dur) ease,
    border-color var(--dur) ease,
    color var(--dur) ease;
}
.scr-opt-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--oc);
  opacity: 0.55;
}
.scr-opt.on {
  border-color: color-mix(in srgb, var(--oc) 70%, var(--border));
  background: color-mix(in srgb, var(--oc) 16%, transparent);
  color: var(--t1);
}
.scr-opt.on .scr-opt-dot {
  opacity: 1;
}
.scr-none {
  font-size: 12px;
  color: var(--t3);
  font-style: italic;
}
.scr-issue {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--danger-text);
}
.scr-issue.soft {
  color: var(--t3);
}

:root[data-theme='ink'] .scr,
:root[data-theme='medieval'] .scr {
  border-radius: 3px;
}
</style>
