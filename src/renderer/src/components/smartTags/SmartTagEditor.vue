<template>
  <Transition name="ste-fade" appear>
    <div v-if="open" class="ste-backdrop ink-veil" @click.self="close">
      <form
        ref="panelEl"
        class="ste ink-mount ink-unroll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ste-title"
        tabindex="-1"
        @submit.prevent="save"
      >
        <div class="ste-head">
          <span class="ste-head-ic" aria-hidden="true"
            ><UiIcon name="wand-sparkles" :size="18"
          /></span>
          <div class="ste-head-text">
            <div id="ste-title" class="ste-title">
              {{ existing ? t('smartTags.editTitle') : t('smartTags.newTitle') }}
            </div>
            <div class="ste-hint">{{ t('smartTags.hint') }}</div>
          </div>
          <button
            type="button"
            class="icon-btn sm ste-x"
            :title="t('smartTags.close')"
            :aria-label="t('smartTags.close')"
            @click="close"
          >
            <UiIcon name="x" :size="16" />
          </button>
        </div>

        <!-- identity -->
        <div class="ste-ident">
          <label class="ste-swatch" :style="{ '--c': draft.color }" :title="t('smartTags.color')">
            <input v-model="draft.color" type="color" :aria-label="t('smartTags.color')" />
            <UiIcon name="wand-sparkles" :size="14" />
          </label>
          <input
            ref="nameEl"
            v-model="draft.label"
            class="ste-in ste-name"
            type="text"
            maxlength="80"
            :placeholder="t('smartTags.namePh')"
            :aria-label="t('smartTags.name')"
          />
          <input
            v-model="draft.type"
            class="ste-in ste-type"
            type="text"
            maxlength="40"
            list="ste-known-types"
            :placeholder="t('smartTags.typePh')"
            :aria-label="t('smartTags.type')"
          />
          <datalist id="ste-known-types">
            <option v-for="ty in knownTypes" :key="ty" :value="ty"></option>
          </datalist>
        </div>

        <!-- the rule -->
        <div class="ste-match">
          <span>{{ t('smartTags.matchLead') }}</span>
          <div class="seg ste-seg" role="radiogroup" :aria-label="t('smartTags.matchLabel')">
            <button
              v-for="m in ['all', 'any']"
              :key="m"
              type="button"
              class="seg-btn"
              :class="{ active: draft.match === m }"
              role="radio"
              :aria-checked="draft.match === m"
              @click="draft.match = m"
            >
              {{ t(`smartTags.match.${m}`) }}
            </button>
          </div>
          <span>{{ t('smartTags.matchTail') }}</span>
        </div>

        <!-- follows the Time slider: temporal traits read as of its year -->
        <label class="ste-asof">
          <input v-model="draft.asOf" type="checkbox" class="switch" />
          <UiIcon class="ste-asof-ic" name="history" :size="15" />
          <span class="ste-asof-l">{{ t('smartTags.asOf') }}</span>
          <span class="ste-asof-hint">{{ t('smartTags.asOfHint') }}</span>
        </label>

        <TransitionGroup name="ste-row" tag="ul" class="ste-conds">
          <SmartConditionRow
            v-for="c in draft.conditions"
            :key="c.id"
            :cond="c"
            :self-id="existing?.id || null"
            :as-of="draft.asOf"
            @update="updateCond(c.id, $event)"
            @remove="removeCond(c.id)"
          />
        </TransitionGroup>
        <div v-if="!draft.conditions.length" class="ste-empty">
          <UiIcon name="filter" :size="16" />{{ t('smartTags.emptyRule') }}
        </div>

        <div class="ste-add">
          <select
            class="ste-in ste-add-pick"
            :value="''"
            :aria-label="t('smartTags.addCondition')"
            @change="addCond($event)"
          >
            <option value="" disabled>{{ t('smartTags.addCondition') }}</option>
            <optgroup :label="t('smartTags.traitsGroup')">
              <option v-for="d in traitChoices" :key="d.id" :value="d.id">
                {{ fieldLabel(d) }}
              </option>
            </optgroup>
            <optgroup :label="t('smartTags.builtinsGroup')">
              <option v-for="b in SMART_BUILTINS" :key="b" :value="b">
                {{ t(`smartTags.builtin.${b.slice(1)}`) }}
              </option>
            </optgroup>
          </select>
        </div>

        <!-- live members: avatars fly in / out as the rule changes -->
        <section class="ste-live" :aria-label="t('smartTags.liveLabel')">
          <div class="ste-live-head">
            <span class="ste-count">
              <CountUp :value="members.length" :duration="420" />
            </span>
            <span class="ste-count-l">{{
              t(members.length === 1 ? 'smartTags.matchOne' : 'smartTags.matchOther')
            }}</span>
            <span v-if="liveYear != null" class="ste-year">
              <UiIcon name="history" :size="12" />{{ t('smartTags.inYear', { year: liveYear }) }}
            </span>
            <span class="ste-words" :title="words">{{ words }}</span>
          </div>
          <TransitionGroup name="ste-av" tag="div" class="ste-strip" aria-hidden="true">
            <span
              v-for="p in shown"
              :key="p.id"
              class="ste-av"
              :style="{ background: avatarBg(p) }"
              :title="p.name"
            >
              <img v-if="imageOf(p)" :src="imageOf(p)" alt="" class="ste-av-img" />
              <span v-else class="ste-av-ini">{{ initial(p) }}</span>
            </span>
            <span v-if="extra > 0" key="__more" class="ste-av ste-more">+{{ extra }}</span>
          </TransitionGroup>
          <span class="sr-only" aria-live="polite">{{
            t(members.length === 1 ? 'smartTags.liveOne' : 'smartTags.liveOther', {
              n: members.length
            })
          }}</span>
        </section>

        <div class="ste-actions">
          <button
            v-if="existing"
            type="button"
            class="btn btn-ghost btn-sm ste-plain"
            :title="t('smartTags.convertHint')"
            @click="makeOrdinary"
          >
            <UiIcon name="tag" :size="14" />{{ t('smartTags.convert') }}
          </button>
          <span class="ste-gap"></span>
          <button type="button" class="btn btn-ghost btn-sm" @click="close">
            {{ t('dialog.cancel') }}
          </button>
          <button
            type="submit"
            class="btn btn-primary btn-sm"
            :disabled="!draft.label.trim() || busy"
          >
            <UiIcon name="wand-sparkles" :size="14" />{{
              existing ? t('smartTags.save') : t('smartTags.create')
            }}
          </button>
        </div>
      </form>
    </div>
  </Transition>
</template>

<script setup>
// The smart-tag rule editor (store.smartTagEditor, mounted once in App.vue).
// Sentence-style condition rows; a live member count + avatar strip evaluated
// against the store's data with a SmartContext (src/shared/smartTags.ts) on
// every edit — the strip's avatars fly in and out (FLIP + spring) as the rule
// changes. Saving is ONE tags:create / tags:update (one undo step).
import { computed, nextTick, reactive, ref, toRaw, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { useModalA11y } from '../../lib/a11y'
import { toast } from '../../lib/dialogs.js'
import { fieldLabel } from '../../lib/dataLabels'
import { api } from '../../api'
import UiIcon from '../ui/UiIcon.js'
import CountUp from '../ui/CountUp.js'
import SmartConditionRow from './SmartConditionRow.vue'
import { nodeColor } from '../graph/linkHelpers.js'
import { inkAvatarBg } from '../ui/inkChrome'
import { medievalAvatarBg } from '../../lib/medievalArt'
import { SMART_BUILTINS, SmartContext, newCondition } from '../../../../shared/smartTags'
import { nextTagColor } from '../factions/manageModel'
import { ruleInWords, wordsCtx } from './ruleWords.js'

const STRIP_MAX = 14

const store = useMainStore()
const { t } = useI18n()
const panelEl = ref(null)
const nameEl = ref(null)
const busy = ref(false)

const open = computed(() => !!store.smartTagEditor && !store.readOnly)
const existing = computed(() => {
  const id = store.smartTagEditor?.tagId
  return id ? store.tags.find((tg) => tg.id === id) || null : null
})

const draft = reactive({
  label: '',
  color: '#6c8ef5',
  type: '',
  match: 'all',
  asOf: false,
  conditions: []
})
let seq = 0
const newId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`

function populate() {
  const ed = store.smartTagEditor
  if (!ed) return
  const tag = existing.value
  const seed = ed.seed || {}
  const rule = tag?.rule || seed.rule || null
  draft.label = tag ? tag.label : seed.label || ''
  draft.color = tag?.color || seed.color || nextTagColor(store.tags)
  draft.type = tag ? tag.type || '' : seed.type || ''
  draft.match = rule?.match === 'any' ? 'any' : 'all'
  draft.asOf = !!rule?.asOf
  draft.conditions = (rule?.conditions || []).map((c) => JSON.parse(JSON.stringify(c)))
  nextTick(() => nameEl.value?.focus())
}
watch(
  () => store.smartTagEditor,
  (ed) => {
    if (ed) populate()
  },
  { immediate: true }
)

useModalA11y(panelEl, { onClose: () => close() })

const knownTypes = computed(() => [
  ...new Set(store.tags.map((tg) => (tg.type || '').trim()).filter(Boolean))
])
const traitChoices = computed(() => [...store.fieldDefs].sort((a, b) => a.order - b.order))

// ── live evaluation ──
// One context per data snapshot (lazy indexes), queried on every rule edit.
const ctx = computed(() => {
  if (!open.value) return null
  return new SmartContext({
    persons: toRaw(store.persons),
    defs: toRaw(store.fieldDefs),
    values: toRaw(store.fieldValues),
    relationships: toRaw(store.relationships),
    relTypeRoles: store.relTypeRoles,
    entityTags: toRaw(store.entityTags),
    tags: toRaw(store.tags)
  })
})
const plainRule = computed(() =>
  JSON.parse(
    JSON.stringify({
      match: draft.match,
      ...(draft.asOf ? { asOf: true } : {}),
      conditions: draft.conditions
    })
  )
)
// "in 1965" while the rule follows an engaged Time slider
const liveYear = computed(() => (draft.asOf ? store.smartAsOfYear : null))
const memberIds = computed(() => {
  if (!ctx.value) return []
  const c = liveYear.value != null ? ctx.value.atYear(liveYear.value) : ctx.value
  return c.members(plainRule.value)
})
const personById = computed(() => new Map(store.persons.map((p) => [p.id, p])))
const members = computed(() =>
  memberIds.value.map((id) => personById.value.get(id)).filter(Boolean)
)
const shown = computed(() => members.value.slice(0, STRIP_MAX))
const extra = computed(() => members.value.length - shown.value.length)
const words = computed(() => ruleInWords(plainRule.value, wordsCtx(store)))

function avatarBg(p) {
  if (store.isInk) return inkAvatarBg(p.gender)
  if (store.isMedieval) return medievalAvatarBg(p.gender, p.id)
  const c = nodeColor(p.gender, store.graphSettings, p.gender_t)
  return `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 68%, #000))`
}
function imageOf(p) {
  return p.primary_image ? api.getImageUrl(p.primary_image) || '' : ''
}
function initial(p) {
  return (p.name || '?').trim().charAt(0).toUpperCase() || '?'
}

// ── editing ──
function updateCond(id, next) {
  draft.conditions = draft.conditions.map((c) => (c.id === id ? next : c))
}
function removeCond(id) {
  draft.conditions = draft.conditions.filter((c) => c.id !== id)
}
function addCond(e) {
  const fieldId = e.target.value
  e.target.value = ''
  if (!fieldId) return
  draft.conditions = [
    ...draft.conditions,
    newCondition(newId(), fieldId, store.fieldDefById.get(fieldId))
  ]
}

function close() {
  store.closeSmartTagEditor()
}

async function save() {
  const label = draft.label.trim()
  if (!label || busy.value) return
  busy.value = true
  try {
    const res = await store.saveSmartTag({
      id: existing.value?.id || null,
      label,
      color: draft.color,
      type: draft.type.trim(),
      rule: plainRule.value
    })
    if (!res.success) {
      toast(res.error || t('smartTags.saveFailed'), { tone: 'error' })
      return
    }
    const after = store.smartTagEditor?.seed?.afterSave
    close()
    if (!existing.value && typeof after === 'function') after(res.data)
  } finally {
    busy.value = false
  }
}

async function makeOrdinary() {
  if (!existing.value) return
  const res = await store.updateTag({ id: existing.value.id, rule: null })
  if (res.success) {
    toast(t('smartTags.converted'), { tone: 'success' })
    close()
  }
}
</script>

<style scoped>
.ste-backdrop {
  position: fixed;
  inset: 0;
  z-index: 320; /* above the person form (200) and the Groups manager */
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.45);
}
.ste {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(600px, calc(100vw - 32px));
  max-height: calc(100vh - 64px);
  padding: 16px 18px 14px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--r-lg, 16px);
  background: var(--surface);
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.4);
}
.ste:focus {
  outline: none;
}
.ste-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.ste-head-ic {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.12);
  flex-shrink: 0;
}
.ste-head-text {
  flex: 1;
  min-width: 0;
}
.ste-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.ste-hint {
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--t2);
}
.ste-x {
  color: var(--t3);
}
.ste-ident {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ste-swatch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-md);
  height: var(--ctl-md);
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--c) 60%, var(--border));
  background: color-mix(in srgb, var(--c) 18%, transparent);
  color: var(--c);
  cursor: pointer;
  flex-shrink: 0;
}
.ste-swatch input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.ste-swatch:focus-within {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.ste-in {
  min-height: var(--ctl-md);
  padding: 0 10px;
  border: 1px solid var(--control-border);
  border-radius: 8px;
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  min-width: 0;
}
.ste-in:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.ste-name {
  flex: 1;
  font-weight: 600;
}
.ste-type {
  flex: 0 1 150px;
}
.ste-match {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--t2);
}
.ste-seg {
  height: var(--ctl-sm);
}
.ste-asof {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--t2);
  cursor: pointer;
}
.ste-asof-ic {
  color: var(--accent-text);
}
.ste-asof-l {
  font-weight: 600;
  color: var(--t1);
}
.ste-asof-hint {
  font-size: 12px;
  color: var(--t3);
}
.ste-year {
  display: inline-flex;
  flex-shrink: 0;
  white-space: nowrap;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.12);
}
.ste-conds {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.ste-row-enter-active,
.ste-row-leave-active,
.ste-row-move {
  transition:
    transform var(--dur-slow) var(--ease-spring),
    opacity var(--dur) ease;
}
.ste-row-enter-from,
.ste-row-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
.ste-row-leave-active {
  position: absolute;
  left: 0;
  right: 0;
}
.ste-empty {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px dashed var(--border);
  border-radius: 10px;
  font-size: 12.5px;
  color: var(--t3);
}
.ste-add-pick {
  min-height: var(--ctl-sm);
  color: var(--accent-text);
  font-weight: 600;
  cursor: pointer;
}

/* live strip */
.ste-live {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--elevated) 60%, transparent);
}
.ste-live-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}
.ste-count {
  font-size: 20px;
  font-weight: 800;
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
}
.ste-count-l {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--t2);
  flex-shrink: 0;
}
.ste-words {
  margin-left: 8px;
  font-size: 12px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.ste-strip {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 34px;
}
.ste-av {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  overflow: hidden;
  box-shadow: 0 0 0 2px var(--surface);
  color: rgba(255, 255, 255, 0.95);
  font-size: 13px;
  font-weight: 700;
}
.ste-av-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ste-more {
  background: var(--elevated);
  color: var(--t2);
  font-size: 11px;
  border: 1px solid var(--border);
}
/* the signature: members fly in on a spring, leavers drop out, the rest glide */
.ste-av-move {
  transition: transform 0.42s var(--ease-spring);
}
.ste-av-enter-active {
  transition:
    transform 0.46s var(--ease-spring),
    opacity 0.22s ease;
}
.ste-av-leave-active {
  position: absolute;
  transition:
    transform 0.26s var(--ease-out),
    opacity 0.2s ease;
}
.ste-av-enter-from {
  opacity: 0;
  transform: translateY(14px) scale(0.3);
}
.ste-av-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.4);
}

.ste-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ste-gap {
  flex: 1;
}
.ste-plain {
  color: var(--t2);
}

.ste-fade-enter-active,
.ste-fade-leave-active {
  transition: opacity var(--dur) ease;
}
.ste-fade-enter-from,
.ste-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .ste-av-move,
  .ste-av-enter-active,
  .ste-av-leave-active,
  .ste-row-enter-active,
  .ste-row-leave-active,
  .ste-row-move {
    transition: none;
  }
}

:root[data-theme='ink'] .ste-title,
:root[data-theme='ink'] .ste-count {
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .ste-live,
:root[data-theme='ink'] .ste-in,
:root[data-theme='ink'] .ste-swatch,
:root[data-theme='medieval'] .ste-live {
  border-radius: 3px;
}
</style>
