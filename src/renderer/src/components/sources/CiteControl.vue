<template>
  <!-- The compact "where from / how sure" control beside a trait value or a
       bond: a chip (quote mark + citation count, a dot in the confidence
       colour) that opens a small popover — four confidence steps, the
       project's sources to tick, a quick "new source", the library. Emits
       update({ source_ids?, confidence? }); the host saves it. -->
  <button
    ref="btn"
    type="button"
    class="ctl"
    :class="{ none: !count && !uncertain, open, ['ctl-l' + level]: uncertain }"
    :title="chipTitle"
    :aria-label="t('sources.control.aria', { what: label || t('sources.control.thisValue') })"
    aria-haspopup="dialog"
    :aria-expanded="open"
    @pointerdown.stop
    @click.stop="toggle"
  >
    <span v-if="uncertain" class="ctl-dot" aria-hidden="true"></span>
    <UiIcon name="quote" :size="11" />
    <span v-if="count">{{ count }}</span>
  </button>
  <Teleport to="body">
    <Transition name="ctl-pop">
      <div
        v-if="open"
        ref="pop"
        class="ctl-pop"
        role="dialog"
        aria-modal="false"
        :aria-label="t('sources.control.title')"
        :style="pos"
        @pointerdown.stop
        @keydown.esc.stop.prevent="close"
      >
        <div class="ctl-sec">
          <div class="ctl-h">{{ t('sources.control.confidence') }}</div>
          <div class="ctl-steps" role="radiogroup" :aria-label="t('sources.control.confidence')">
            <button
              v-for="s in STEPS"
              :key="s.id"
              type="button"
              role="radio"
              class="ctl-step"
              :class="['ctl-s' + s.level, { on: s.level === level }]"
              :aria-checked="s.level === level"
              :title="t('sources.conf.' + s.id + 'Hint')"
              @click="setConfidence(s.value)"
            >
              <svg class="ctl-line" viewBox="0 0 28 6" aria-hidden="true">
                <line
                  x1="2"
                  y1="3"
                  x2="26"
                  y2="3"
                  :stroke-dasharray="s.level ? '0.1 ' + (2.6 + s.level * 1.6) : ''"
                />
              </svg>
              {{ t('sources.conf.' + s.id) }}
            </button>
          </div>
        </div>

        <div class="ctl-sec">
          <div class="ctl-h">
            {{ t('sources.control.sources') }}
            <span v-if="count" class="ctl-h-n">{{ count }}</span>
          </div>
          <SearchField
            v-model="query"
            size="sm"
            class="ctl-search"
            :placeholder="t('sources.control.search')"
          />
          <div class="ctl-list" role="group" :aria-label="t('sources.control.sources')">
            <label v-for="s in shown" :key="s.id" class="ctl-item" :class="{ on: cited.has(s.id) }">
              <input type="checkbox" :checked="cited.has(s.id)" @change="toggleSource(s.id)" />
              <UiIcon class="ctl-item-ic" :name="kindIcon(s.kind)" :size="13" />
              <span class="ctl-item-title">{{ s.title }}</span>
              <span v-if="s.date" class="ctl-item-date">{{ s.date }}</span>
            </label>
            <div v-if="!shown.length" class="ctl-empty">
              {{ store.sources.length ? t('sources.control.noMatch') : t('sources.control.none') }}
            </div>
          </div>
          <form v-if="adding" class="ctl-new" @submit.prevent="createSource">
            <input
              ref="newInput"
              v-model="draftTitle"
              class="ctl-new-input"
              type="text"
              maxlength="200"
              :placeholder="t('sources.control.newPh')"
              :aria-label="t('sources.field.title')"
            />
            <select v-model="draftKind" class="ctl-new-kind" :aria-label="t('sources.field.kind')">
              <option v-for="k in KIND_LIST" :key="k.id" :value="k.id">
                {{ t('sources.kind.' + k.id) }}
              </option>
            </select>
            <button type="submit" class="btn btn-primary btn-xs" :disabled="!draftTitle.trim()">
              {{ t('sources.control.add') }}
            </button>
          </form>
          <div class="ctl-actions">
            <button v-if="!adding" type="button" class="btn btn-ghost btn-xs" @click="startAdd">
              <UiIcon name="plus" :size="13" />{{ t('sources.control.new') }}
            </button>
            <button type="button" class="btn btn-ghost btn-xs" @click="openLibrary">
              <UiIcon name="library" :size="13" />{{ t('sources.library.open') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { isUncertain, searchSources } from '../../../../shared/sources'
import UiIcon from '../ui/UiIcon.js'
import SearchField from '../ui/SearchField.vue'
import { useI18n } from '../../i18n'
import { confidenceLevel, kindIcon, KIND_LIST, placePopover, STEPS, stepKey } from './sourceUi.js'

const props = defineProps({
  sourceIds: { type: Array, default: () => [] },
  confidence: { type: Number, default: null },
  /** What is being cited (the trait / bond name) — for the screen reader. */
  label: { type: String, default: '' }
})
const emit = defineEmits(['update'])
const store = useMainStore()
const { t } = useI18n()

const btn = ref(null)
const pop = ref(null)
const newInput = ref(null)
const open = ref(false)
const pos = ref({})
const query = ref('')
const adding = ref(false)
const draftTitle = ref('')
const draftKind = ref('document')

const ids = computed(() => (props.sourceIds || []).filter((id) => store.sourceById.has(id)))
const cited = computed(() => new Set(ids.value))
const count = computed(() => ids.value.length)
const uncertain = computed(() => isUncertain(props.confidence))
const level = computed(() => confidenceLevel(props.confidence))
const chipTitle = computed(() => {
  const parts = []
  if (uncertain.value) parts.push(t(stepKey(props.confidence)))
  parts.push(
    count.value ? t('sources.control.citedN', { n: count.value }) : t('sources.control.cite')
  )
  return parts.join(' · ')
})
// Cited first, then the search ranking; capped so a big library stays quick.
const shown = computed(() => {
  const list = searchSources(store.sources, query.value)
  const on = list.filter((s) => cited.value.has(s.id))
  const off = list.filter((s) => !cited.value.has(s.id))
  return on.concat(off).slice(0, 60)
})

function place() {
  const el = btn.value
  if (!el) return
  pos.value = placePopover(el.getBoundingClientRect(), 300, 380)
}
function onDoc(e) {
  if (pop.value?.contains(e.target) || btn.value?.contains(e.target)) return
  close()
}
function toggle() {
  if (open.value) return close()
  query.value = ''
  adding.value = false
  place()
  open.value = true
  document.addEventListener('pointerdown', onDoc, true)
  window.addEventListener('resize', close)
  nextTick(() => pop.value?.querySelector('.ctl-step.on')?.focus())
}
function close() {
  if (!open.value) return
  open.value = false
  document.removeEventListener('pointerdown', onDoc, true)
  window.removeEventListener('resize', close)
  btn.value?.focus()
}
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDoc, true)
  window.removeEventListener('resize', close)
})

function setConfidence(v) {
  emit('update', { confidence: v })
}
function toggleSource(id) {
  const next = cited.value.has(id) ? ids.value.filter((x) => x !== id) : ids.value.concat(id)
  emit('update', { source_ids: next })
}
function startAdd() {
  adding.value = true
  draftTitle.value = query.value.trim()
  nextTick(() => newInput.value?.focus())
}
async function createSource() {
  const title = draftTitle.value.trim()
  if (!title) return
  const res = await store.saveSource({ title, kind: draftKind.value })
  if (!res.success) return
  emit('update', { source_ids: ids.value.concat(res.data.id) })
  adding.value = false
  draftTitle.value = ''
  query.value = ''
}
function openLibrary() {
  close()
  store.openSources({})
}
</script>

<style scoped>
.ctl {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 20px;
  min-width: 24px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--t2);
  font-family: var(--font);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    border-color var(--dur) ease,
    background-color var(--dur) ease,
    transform 0.2s var(--ease-spring);
}
.ctl.none {
  border-color: transparent;
  background: transparent;
  color: var(--t3);
}
.ctl:hover,
.ctl.open {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.5);
  transform: translateY(-1px);
}
.ctl-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1.5px dotted var(--cf);
  background: color-mix(in srgb, var(--cf) 35%, transparent);
}
.ctl-l1,
.ctl-s1 {
  --cf: var(--amber);
}
.ctl-l2,
.ctl-s2 {
  --cf: color-mix(in srgb, var(--amber) 50%, var(--pink));
}
.ctl-l3,
.ctl-s3 {
  --cf: var(--pink);
}
.ctl-s0 {
  --cf: var(--green);
}
.ctl-pop {
  position: fixed;
  z-index: 3900;
  width: 300px;
  max-height: 380px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border-radius: var(--r-md);
  background: var(--elevated);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.ctl-sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
}
.ctl-sec:last-child {
  flex: 1;
}
.ctl-h {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--t2);
}
.ctl-h-n {
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: var(--hover);
  color: var(--t1);
}
.ctl-steps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}
.ctl-step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 6px 2px 5px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 11px;
  cursor: pointer;
  transition:
    border-color var(--dur-fast) ease,
    background-color var(--dur-fast) ease,
    color var(--dur-fast) ease;
}
.ctl-step:hover {
  color: var(--t1);
  border-color: var(--border-strong);
}
.ctl-step.on {
  color: var(--t1);
  border-color: var(--cf);
  background: color-mix(in srgb, var(--cf) 14%, transparent);
}
.ctl-line {
  width: 28px;
  height: 6px;
}
.ctl-line line {
  stroke: var(--cf);
  stroke-width: 2.6;
  stroke-linecap: round;
}
.ctl-search {
  --sf-h: var(--ctl-sm);
}
.ctl-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-height: 40px;
  max-height: 150px;
  overflow-y: auto;
}
.ctl-item {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 4px 6px;
  border-radius: var(--r-sm);
  color: var(--t2);
  font-size: var(--fs-sm);
  cursor: pointer;
}
.ctl-item:hover {
  background: var(--hover);
  color: var(--t1);
}
.ctl-item.on {
  color: var(--t1);
}
.ctl-item-ic {
  flex: 0 0 auto;
  color: var(--t3);
}
.ctl-item.on .ctl-item-ic {
  color: var(--accent-text);
}
.ctl-item-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ctl-item-date {
  flex: 0 0 auto;
  font-size: var(--fs-xs);
  color: var(--t3);
}
.ctl-empty {
  padding: 8px 6px;
  font-size: var(--fs-sm);
  color: var(--t3);
}
.ctl-new {
  display: flex;
  gap: 4px;
}
.ctl-new-input {
  flex: 1;
  min-width: 0;
  height: var(--ctl-xs);
  padding: 0 8px;
  border-radius: var(--r-sm);
  border: 1px solid var(--control-border);
  background: var(--bg);
  color: var(--t1);
  font: inherit;
  font-size: var(--fs-sm);
}
.ctl-new-kind {
  width: 92px;
  height: var(--ctl-xs);
  font-size: var(--fs-xs);
}
.ctl-actions {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}
.ctl-actions .btn {
  gap: 4px;
}
.ctl-pop-enter-active,
.ctl-pop-leave-active {
  transition:
    opacity var(--dur-fast) ease,
    transform var(--dur) var(--ease-spring);
}
.ctl-pop-enter-from,
.ctl-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
@media (prefers-reduced-motion: reduce) {
  .ctl-pop-enter-active,
  .ctl-pop-leave-active {
    transition: opacity var(--dur-fast) ease;
  }
  .ctl-pop-enter-from,
  .ctl-pop-leave-to {
    transform: none;
  }
}
</style>
