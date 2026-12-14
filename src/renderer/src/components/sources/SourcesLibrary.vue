<template>
  <!-- The project's Sources library: every source with search, kind filter and
       usage counts; pick one to read / edit it and see what cites it. Opened
       via store.openSources({ focusId? }) from citation chips, the profile,
       the person form and the command palette. Read-only in a tree visit. -->
  <Teleport to="body">
    <Transition name="sl">
      <div v-if="open" class="sl-overlay ink-veil" @pointerdown.self="close">
        <div
          ref="dialogEl"
          class="sl ink-mount ink-unroll"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="uid + '-title'"
          @keydown.ctrl.s.prevent="saveDraft"
          @keydown.meta.s.prevent="saveDraft"
        >
          <div class="sl-head">
            <span class="sl-head-ic" aria-hidden="true"><UiIcon name="library" :size="17" /></span>
            <div class="sl-head-text">
              <h2 :id="uid + '-title'" class="sl-title">{{ t('sources.library.title') }}</h2>
              <p class="sl-tagline">{{ t('sources.library.tagline') }}</p>
            </div>
            <button
              type="button"
              class="sl-x"
              :title="t('sources.library.close')"
              :aria-label="t('sources.library.close')"
              @click="close"
            >
              <UiIcon name="x" :size="16" />
            </button>
          </div>

          <div class="sl-body">
            <!-- ── list ── -->
            <div class="sl-list-col">
              <div class="sl-tools">
                <SearchField
                  v-model="query"
                  size="sm"
                  class="sl-search"
                  :placeholder="t('sources.library.search')"
                />
                <button
                  v-if="!store.readOnly"
                  type="button"
                  class="btn btn-primary btn-sm sl-new"
                  @click="startNew"
                >
                  <UiIcon name="plus" :size="14" />{{ t('sources.library.new') }}
                </button>
              </div>
              <div class="sl-kinds" role="group" :aria-label="t('sources.field.kind')">
                <button
                  v-for="k in usedKinds"
                  :key="k.id"
                  type="button"
                  class="sl-kind-chip"
                  :class="{ on: kindFilter === k.id }"
                  :aria-pressed="kindFilter === k.id"
                  @click="kindFilter = kindFilter === k.id ? '' : k.id"
                >
                  <UiIcon :name="k.icon" :size="12" />{{ t('sources.kind.' + k.id) }}
                  <span class="sl-kind-n">{{ k.n }}</span>
                </button>
              </div>
              <div class="sl-list" role="listbox" :aria-label="t('sources.library.title')">
                <div
                  v-for="(s, i) in filtered"
                  :key="s.id"
                  v-clickable
                  role="option"
                  tabindex="0"
                  class="sl-row"
                  :class="{ on: s.id === selectedId }"
                  :aria-selected="s.id === selectedId"
                  :style="{ '--i': Math.min(i, 14) }"
                  @click="select(s.id)"
                >
                  <span class="sl-row-ic" aria-hidden="true">
                    <UiIcon :name="kindIcon(s.kind)" :size="15" />
                  </span>
                  <span class="sl-row-text">
                    <span class="sl-row-title">{{ s.title }}</span>
                    <span class="sl-row-meta">{{
                      [s.author, s.date].filter(Boolean).join(' · ') || t('sources.kind.' + s.kind)
                    }}</span>
                  </span>
                  <span
                    class="sl-row-uses"
                    :class="{ zero: !uses(s.id) }"
                    :title="t('sources.usedTimes', { n: uses(s.id) })"
                    >{{ uses(s.id) }}</span
                  >
                </div>
                <div v-if="!filtered.length" class="sl-empty">
                  <UiIcon name="book-open" :size="26" :stroke="1.6" />
                  <p>
                    {{
                      store.sources.length
                        ? t('sources.library.noMatch')
                        : t('sources.library.empty')
                    }}
                  </p>
                </div>
              </div>
            </div>

            <!-- ── detail ── -->
            <div class="sl-detail">
              <template v-if="draft">
                <div class="sl-detail-scroll">
                  <!-- what cites it: a disclosure row at the top, so it's never below the fold -->
                  <div v-if="draft.id" class="sl-cited">
                    <button
                      type="button"
                      class="sl-cited-h"
                      :aria-expanded="citedOpen"
                      :aria-controls="uid + '-cited'"
                      :disabled="!citedBy.total"
                      @click="citedOpen = !citedOpen"
                    >
                      {{ t('sources.library.citedBy') }}
                      <span class="sl-cited-n">{{ citedBy.total }}</span>
                      <span v-if="!citedBy.total" class="sl-cited-empty">
                        {{ t('sources.library.citedNone') }}
                      </span>
                      <UiIcon
                        v-else
                        class="sl-cited-chev"
                        :class="{ open: citedOpen }"
                        name="chevron-down"
                        :size="14"
                      />
                    </button>
                    <div
                      v-if="citedOpen && citedBy.total"
                      :id="uid + '-cited'"
                      class="sl-cited-list"
                    >
                      <div
                        v-for="row in citedBy.rows"
                        :key="row.key"
                        v-clickable
                        class="sl-cite"
                        @click="goTo(row.personId)"
                      >
                        <UiIcon :name="row.icon" :size="13" class="sl-cite-ic" />
                        <span class="sl-cite-who">{{ row.who }}</span>
                        <span class="sl-cite-what">{{ row.what }}</span>
                        <CitationChips :ids="[]" :confidence="row.confidence" inert />
                      </div>
                      <div v-if="citedBy.more" class="sl-cited-more">
                        {{ t('sources.library.andMore', { n: citedBy.more }) }}
                      </div>
                    </div>
                  </div>
                  <SourceCard
                    v-if="store.readOnly"
                    :source="draft"
                    :uses="uses(draft.id)"
                    class="sl-card"
                  />
                  <form v-else :id="uid + '-form'" class="sl-form" @submit.prevent="saveDraft">
                    <label class="sl-field sl-field-wide">
                      <span>{{ t('sources.field.title') }}</span>
                      <input
                        ref="titleInput"
                        v-model="draft.title"
                        class="sl-input"
                        type="text"
                        maxlength="200"
                        :placeholder="t('sources.field.titlePh')"
                      />
                    </label>
                    <div class="sl-field sl-field-wide">
                      <span>{{ t('sources.field.kind') }}</span>
                      <div
                        class="sl-kind-grid"
                        role="radiogroup"
                        :aria-label="t('sources.field.kind')"
                      >
                        <button
                          v-for="k in KIND_LIST"
                          :key="k.id"
                          type="button"
                          role="radio"
                          class="sl-kind-opt"
                          :class="{ on: draft.kind === k.id }"
                          :aria-checked="draft.kind === k.id"
                          @click="draft.kind = k.id"
                        >
                          <UiIcon :name="k.icon" :size="14" />{{ t('sources.kind.' + k.id) }}
                        </button>
                      </div>
                    </div>
                    <label class="sl-field">
                      <span>{{ t('sources.field.author') }}</span>
                      <input v-model="draft.author" class="sl-input" type="text" maxlength="160" />
                    </label>
                    <label class="sl-field">
                      <span>{{ t('sources.field.date') }}</span>
                      <input
                        v-model="draft.date"
                        class="sl-input"
                        type="text"
                        maxlength="60"
                        :placeholder="t('sources.field.datePh')"
                      />
                    </label>
                    <label class="sl-field">
                      <span>{{ t('sources.field.repository') }}</span>
                      <input
                        v-model="draft.repository"
                        class="sl-input"
                        type="text"
                        maxlength="160"
                        :placeholder="t('sources.field.repositoryPh')"
                      />
                    </label>
                    <label class="sl-field">
                      <span>{{ t('sources.field.url') }}</span>
                      <input
                        v-model="draft.url"
                        class="sl-input"
                        type="url"
                        maxlength="2000"
                        placeholder="https://"
                      />
                    </label>
                    <div class="sl-field sl-field-wide">
                      <span>{{ t('sources.field.reliability') }}</span>
                      <div
                        class="seg sl-seg"
                        role="radiogroup"
                        :aria-label="t('sources.field.reliability')"
                      >
                        <button
                          v-for="r in RELS"
                          :key="r || 'none'"
                          type="button"
                          role="radio"
                          class="seg-btn"
                          :class="{ active: draft.reliability === r }"
                          :aria-checked="draft.reliability === r"
                          :title="r ? t('sources.rel.' + r + 'Hint') : ''"
                          @click="draft.reliability = r"
                        >
                          {{ r ? t('sources.rel.' + r) : t('sources.rel.none') }}
                        </button>
                      </div>
                    </div>
                    <label class="sl-field sl-field-wide">
                      <span>{{ t('sources.field.note') }}</span>
                      <textarea
                        v-model="draft.note"
                        class="sl-input sl-note"
                        rows="3"
                        maxlength="4000"
                        :placeholder="t('sources.field.notePh')"
                      ></textarea>
                    </label>
                  </form>
                </div>
                <!-- sticky footer: always reachable, outside the scroll area -->
                <div v-if="!store.readOnly" class="sl-form-actions">
                  <button
                    v-if="draft.id"
                    type="button"
                    class="btn btn-ghost btn-sm sl-del"
                    @click="removeSource"
                  >
                    <UiIcon name="trash-2" :size="14" />{{ t('sources.library.delete') }}
                  </button>
                  <a
                    v-if="safeUrl"
                    class="btn btn-ghost btn-sm"
                    :href="safeUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <UiIcon name="external-link" :size="14" />{{ t('sources.library.visit') }}
                  </a>
                  <span class="sl-spacer"></span>
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm"
                    :disabled="!dirty"
                    @click="revert"
                  >
                    {{ t('sources.library.revert') }}
                  </button>
                  <button
                    type="submit"
                    :form="uid + '-form'"
                    class="btn btn-primary btn-sm"
                    :disabled="!canSave"
                  >
                    {{ draft.id ? t('sources.library.save') : t('sources.library.create') }}
                  </button>
                </div>
              </template>
              <div v-else class="sl-detail-empty">
                <UiIcon name="quote" :size="30" :stroke="1.5" />
                <p>{{ t('sources.library.pick') }}</p>
                <p class="sl-detail-hint">{{ t('sources.library.why') }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useModalA11y } from '../../lib/a11y'
import { confirmDialog } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import { cleanSourceUrl, searchSources, SOURCE_RELIABILITY } from '../../../../shared/sources'
import { fieldLabel, relTypeLabel } from '../../lib/dataLabels'
import UiIcon from '../ui/UiIcon.js'
import SearchField from '../ui/SearchField.vue'
import SourceCard from './SourceCard.vue'
import CitationChips from './CitationChips.vue'
import { useI18n } from '../../i18n'
import { kindIcon, KIND_LIST } from './sourceUi.js'

const store = useMainStore()
const { t } = useI18n()
const uid = 'sl' + Math.random().toString(36).slice(2, 8)
const citedOpen = ref(false)
const RELS = ['', ...SOURCE_RELIABILITY]
const FIELDS = ['title', 'kind', 'author', 'date', 'url', 'repository', 'note', 'reliability']

const dialogEl = ref(null)
const titleInput = ref(null)
const open = computed(() => !!store.sourcesLibrary)
useModalA11y(dialogEl, { onClose: () => close(), initialFocus: '.sl-search input' })

const query = ref('')
const kindFilter = ref('')
const selectedId = ref(null)
const draft = ref(null)

const uses = (id) => store.sourceUsage.get(id) || 0
const usedKinds = computed(() => {
  const n = new Map()
  for (const s of store.sources) n.set(s.kind, (n.get(s.kind) || 0) + 1)
  return KIND_LIST.filter((k) => n.has(k.id)).map((k) => ({ ...k, n: n.get(k.id) }))
})
const filtered = computed(() => {
  const list = kindFilter.value
    ? store.sources.filter((s) => s.kind === kindFilter.value)
    : store.sources
  return searchSources(list, query.value)
})

const saved = computed(() => (draft.value?.id ? store.sourceById.get(draft.value.id) : null))
const dirty = computed(() => {
  if (!draft.value) return false
  if (!draft.value.id) return true
  const s = saved.value
  return !!s && FIELDS.some((k) => (draft.value[k] ?? '') !== (s[k] ?? ''))
})
const canSave = computed(() => dirty.value && !!draft.value?.title?.trim())
const safeUrl = computed(() => (draft.value?.url ? cleanSourceUrl(draft.value.url) : ''))

function blank() {
  return {
    id: null,
    title: '',
    kind: 'document',
    author: '',
    date: '',
    url: '',
    repository: '',
    note: '',
    reliability: ''
  }
}
function select(id) {
  const s = store.sourceById.get(id)
  if (!s) return
  selectedId.value = id
  draft.value = Object.fromEntries([['id', s.id], ...FIELDS.map((k) => [k, s[k] ?? ''])])
}
function startNew() {
  selectedId.value = null
  draft.value = blank()
  draft.value.title = query.value.trim()
  nextTick(() => titleInput.value?.focus())
}
function revert() {
  if (draft.value?.id) select(draft.value.id)
  else draft.value = blank()
}
async function saveDraft() {
  if (store.readOnly || !canSave.value) return
  const { id, ...rest } = draft.value
  const res = await store.saveSource(id ? { id, ...rest } : rest)
  if (res.success) select(res.data.id)
}
async function removeSource() {
  const s = saved.value
  if (!s) return
  const n = uses(s.id)
  const ok = await confirmDialog({
    title: t('sources.library.deleteTitle', { title: s.title }),
    message: n ? t('sources.library.deleteUsed', { n }) : t('sources.library.deleteUnused'),
    confirmLabel: t('sources.library.delete'),
    tone: 'danger'
  })
  if (!ok) return
  const res = await store.deleteSource(s.id)
  if (res.success) {
    draft.value = null
    selectedId.value = null
    undoToast(t('sources.library.deleted', { title: s.title }), 'sources:delete')
  }
}

// Everything citing the open source: trait values (person + trait) and bonds.
const CITE_CAP = 40
const citedBy = computed(() => {
  const id = draft.value?.id
  const out = { rows: [], total: 0, more: 0 }
  if (!id) return out
  const people = new Map(store.persons.map((p) => [p.id, p]))
  const nameOf = (pid) => people.get(pid)?.name || t('personForm.unnamed')
  for (const v of store.fieldValues) {
    if (!v.source_ids?.includes(id)) continue
    out.total++
    if (out.rows.length >= CITE_CAP) continue
    const def = store.fieldDefById.get(v.field_id)
    out.rows.push({
      key: 'v' + v.id,
      personId: v.person_id,
      icon: def?.icon || 'user',
      who: nameOf(v.person_id),
      what: def ? fieldLabel(def) : '',
      confidence: v.confidence ?? null
    })
  }
  for (const r of store.relationships) {
    if (!r.source_ids?.includes(id)) continue
    out.total++
    if (out.rows.length >= CITE_CAP) continue
    const def = store.relTypeByKey.get(r.type)
    out.rows.push({
      key: 'r' + r.id,
      personId: r.person_a_id,
      icon: def?.glyph || 'link-2',
      who: `${nameOf(r.person_a_id)} — ${nameOf(r.person_b_id)}`,
      what: r.label || (def ? relTypeLabel(def) : r.type),
      confidence: r.confidence ?? null
    })
  }
  out.more = out.total - out.rows.length
  return out
})

function goTo(personId) {
  close()
  store.selectPerson(personId)
}
function close() {
  store.closeSources()
}

// Each open: reset the filters and land on the requested source (if any).
watch(
  () => store.sourcesLibrary?.at,
  () => {
    const req = store.sourcesLibrary
    if (!req) return
    query.value = req.query || ''
    kindFilter.value = ''
    if (req.focusId && store.sourceById.has(req.focusId)) select(req.focusId)
    else if (req.create && !store.readOnly) startNew()
    else {
      draft.value = null
      selectedId.value = null
    }
    if (req.focusId) {
      nextTick(() =>
        dialogEl.value?.querySelector('.sl-row.on')?.scrollIntoView({ block: 'nearest' })
      )
    }
  }
)
// A source deleted elsewhere (undo, another window) closes its detail.
watch(
  () => store.sources,
  () => {
    if (draft.value?.id && !store.sourceById.has(draft.value.id)) {
      draft.value = null
      selectedId.value = null
    }
  }
)
</script>

<style scoped>
.sl-overlay {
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
.sl {
  position: relative;
  width: min(900px, 100%);
  height: min(640px, calc(100vh - 32px));
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 18px 16px;
  border-radius: var(--r-xl);
  background: var(--glass-soft);
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.sl::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 90px;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.1), transparent);
  pointer-events: none;
}
.sl-head {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.sl-head-ic {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.45);
}
.sl-head-text {
  flex: 1;
  min-width: 0;
}
.sl-title {
  margin: 0;
  font-size: 16px;
  font-weight: 750;
  color: var(--t1);
}
.sl-tagline {
  margin: 1px 0 0;
  font-size: 12px;
  color: var(--t3);
}
.sl-x {
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.sl-x:hover {
  background: var(--hover);
  color: var(--t1);
}
.sl-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(260px, 340px) 1fr;
  gap: 14px;
}
.sl-list-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}
.sl-tools {
  display: flex;
  gap: 6px;
  --sf-h: var(--ctl-sm);
}
.sl-search {
  flex: 1;
  min-width: 0;
}
.sl-new {
  gap: 4px;
  flex-shrink: 0;
}
.sl-kinds {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.sl-kinds:empty {
  display: none;
}
.sl-kind-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--ctl-xs);
  padding: 0 8px;
  border-radius: var(--r-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.sl-kind-chip:hover {
  color: var(--t1);
  border-color: var(--border-strong);
}
.sl-kind-chip.on {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.6);
  background: rgba(var(--accent-rgb), 0.12);
}
.sl-kind-n {
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.sl-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 2px;
}
.sl-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 8px;
  border-radius: var(--r-md);
  border: 1px solid transparent;
  cursor: pointer;
  animation: sl-in var(--dur-slow) var(--ease-out) both;
  animation-delay: calc(var(--i) * 18ms);
  transition:
    background-color var(--dur-fast) ease,
    border-color var(--dur-fast) ease;
}
@keyframes sl-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
.sl-row:hover {
  background: var(--hover);
}
.sl-row.on {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.45);
}
.sl-row:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.sl-row-ic {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: var(--r-sm);
  background: var(--hover);
  color: var(--t2);
}
.sl-row.on .sl-row-ic {
  color: var(--accent-text);
}
.sl-row-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.sl-row-title {
  font-size: var(--fs-sm);
  font-weight: 650;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sl-row-meta {
  font-size: var(--fs-xs);
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sl-row-uses {
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--t1);
  font-size: var(--fs-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.sl-row-uses.zero {
  background: transparent;
  color: var(--t3);
}
.sl-empty,
.sl-detail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 30px 16px;
  text-align: center;
  color: var(--t3);
  font-size: var(--fs-sm);
}
.sl-empty p,
.sl-detail-empty p {
  margin: 0;
  max-width: 300px;
  line-height: 1.5;
}
.sl-detail-empty {
  height: 100%;
}
.sl-detail-hint {
  font-size: var(--fs-xs);
}
.sl-detail {
  min-height: 0;
  overflow: hidden;
  border-radius: var(--r-lg);
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 60%, transparent);
  display: flex;
  flex-direction: column;
}
/* The fields scroll; the footer (Save / Revert / Delete) stays put below. */
.sl-detail-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sl-form {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 12px;
}
.sl-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.sl-field > span {
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--t2);
}
.sl-field-wide {
  grid-column: 1 / -1;
}
.sl-input {
  height: var(--ctl-sm);
  padding: 0 9px;
  border-radius: var(--r-sm);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  min-width: 0;
}
.sl-input:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.sl-note {
  height: auto;
  min-height: 64px;
  padding: 6px 9px;
  resize: vertical;
  line-height: 1.45;
}
.sl-kind-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 4px;
}
.sl-kind-opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-sm);
  padding: 0 8px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-xs);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
}
.sl-kind-opt:hover {
  color: var(--t1);
  border-color: var(--border-strong);
}
.sl-kind-opt.on {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.6);
  background: rgba(var(--accent-rgb), 0.12);
}
.sl-seg {
  align-self: flex-start;
}
.sl-form-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border-top: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 75%, transparent);
}
.sl-form-actions .btn {
  gap: 5px;
}
.sl-spacer {
  flex: 1;
}
.sl-del {
  color: var(--danger-text);
}
.sl-cited {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}
.sl-cited-h {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: var(--ctl-sm);
  padding: 0 6px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  font-family: inherit;
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--t2);
  text-align: left;
  cursor: pointer;
}
.sl-cited-h:hover:not(:disabled) {
  background: var(--hover);
}
.sl-cited-h:disabled {
  cursor: default;
}
.sl-cited-h .sl-cited-empty {
  font-weight: 400;
  letter-spacing: 0;
  text-transform: none;
}
.sl-cited-chev {
  margin-left: auto;
  color: var(--t3);
  transition: transform var(--dur) var(--ease-out);
}
.sl-cited-chev.open {
  transform: rotate(180deg);
}
.sl-cited-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 220px;
  overflow-y: auto;
}
.sl-cited-n {
  padding: 0 7px;
  border-radius: var(--r-pill);
  background: var(--hover);
  color: var(--t1);
}
.sl-cited-empty,
.sl-cited-more {
  font-size: var(--fs-sm);
  color: var(--t3);
}
.sl-cite {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 6px;
  border-radius: var(--r-sm);
  font-size: var(--fs-sm);
  cursor: pointer;
}
.sl-cite:hover {
  background: var(--hover);
}
.sl-cite:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.sl-cite-ic {
  color: var(--t3);
  flex-shrink: 0;
}
.sl-cite-who {
  color: var(--t1);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sl-cite-what {
  color: var(--t2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sl-enter-active,
.sl-leave-active {
  transition: opacity 0.25s ease;
}
.sl-enter-active .sl,
.sl-leave-active .sl {
  transition:
    transform 0.42s var(--ease-spring),
    opacity 0.25s ease;
}
.sl-enter-from,
.sl-leave-to {
  opacity: 0;
}
.sl-enter-from .sl,
.sl-leave-to .sl {
  transform: translateY(10px) scale(0.97);
  opacity: 0;
}
@media (max-width: 720px) {
  .sl-body {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(180px, 40%) 1fr;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sl-row {
    animation: none;
  }
  .sl-enter-active .sl,
  .sl-leave-active .sl {
    transition: opacity 0.2s ease;
  }
  .sl-enter-from .sl,
  .sl-leave-to .sl {
    transform: none;
  }
}
</style>
