<template>
  <div class="ttm-backdrop ink-veil" @click.self="$emit('close')">
    <div
      ref="panelEl"
      class="ttm ink-mount ink-unroll"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ttm-title"
    >
      <div class="ttm-head">
        <span class="ttm-head-ic" aria-hidden="true"><UiIcon name="tags" :size="18" /></span>
        <div class="ttm-head-text">
          <div id="ttm-title" class="ttm-title">{{ t('groups.manage.title') }}</div>
          <div class="ttm-hint">{{ t('groups.manage.hint') }}</div>
        </div>
        <button
          type="button"
          class="icon-btn sm ttm-x"
          :title="t('groups.manage.close')"
          :aria-label="t('groups.manage.close')"
          @click="$emit('close')"
        >
          <UiIcon name="x" :size="16" />
        </button>
      </div>

      <!-- Two tabs share one sliding thumb (transform only). -->
      <div v-tablist class="ttm-tabs" role="tablist" :aria-label="t('groups.manage.tablist')">
        <span
          class="ttm-thumb"
          aria-hidden="true"
          :style="{ transform: `translateX(${tab === 'traits' ? 100 : 0}%)` }"
        ></span>
        <button
          v-for="k in TABS"
          :id="`ttm-tab-${k.id}`"
          :key="k.id"
          type="button"
          role="tab"
          class="ttm-tab"
          :class="{ on: tab === k.id }"
          :aria-selected="tab === k.id"
          :aria-controls="`ttm-panel-${k.id}`"
          @click="setTab(k.id)"
        >
          <UiIcon :name="k.icon" :size="14" />{{ t(`groups.manage.tabs.${k.id}`)
          }}<span class="ttm-tab-n">{{
            k.id === 'tags' ? counts.all : store.fieldDefs.length
          }}</span>
        </button>
      </div>

      <div class="ttm-tools">
        <SearchField
          v-model="query"
          size="sm"
          class="ttm-search"
          :placeholder="
            t(tab === 'tags' ? 'groups.manage.searchTags' : 'groups.manage.searchTraits')
          "
        />
        <div
          v-if="tab === 'tags'"
          class="seg ttm-filters"
          role="radiogroup"
          :aria-label="t('groups.manage.filterLabel')"
        >
          <button
            v-for="f in TAG_FILTERS"
            :key="f"
            type="button"
            class="seg-btn"
            :class="{ active: filter === f }"
            role="radio"
            :aria-checked="filter === f"
            @click="filter = f"
          >
            {{ t(`groups.manage.filter.${f}`) }}<span class="ttm-fn">{{ counts[f] }}</span>
          </button>
        </div>
      </div>

      <!-- Type strip: shows once any tag / trait has a type. Narrows the list below;
           a new tag or trait made while a type is picked joins that type. -->
      <div
        v-if="typeStrip.length"
        class="ttm-types"
        role="group"
        :aria-label="t('groups.manage.typeFilterLabel')"
      >
        <button
          type="button"
          class="ttm-tchip"
          :class="{ on: typeFilter === null }"
          :aria-pressed="typeFilter === null"
          @click="typeFilter = null"
        >
          {{ t('groups.manage.allTypes') }}
        </button>
        <button
          v-for="c in typeStrip"
          :key="c.type"
          type="button"
          class="ttm-tchip"
          :class="{ on: typeFilter === c.type }"
          :aria-pressed="typeFilter === c.type"
          @click="typeFilter = typeFilter === c.type ? null : c.type"
        >
          {{ c.type || t('groups.manage.noType') }}<span class="ttm-fn">{{ c.count }}</span>
        </button>
      </div>

      <datalist id="ttm-known-types">
        <option v-for="ty in suggestedTypes" :key="ty" :value="ty"></option>
      </datalist>

      <!-- ── Tags ── -->
      <div
        v-if="tab === 'tags'"
        id="ttm-panel-tags"
        class="ttm-body"
        role="tabpanel"
        aria-labelledby="ttm-tab-tags"
      >
        <form class="ttm-add" @submit.prevent="addTag">
          <input
            v-model="newTagName"
            class="ttm-input"
            type="text"
            :placeholder="t('groups.manage.newTag')"
            :aria-label="t('groups.manage.newTag')"
          />
          <input
            v-model="newTagType"
            class="ttm-input ttm-add-type"
            type="text"
            list="ttm-known-types"
            maxlength="40"
            :placeholder="t('groups.manage.typePlaceholder')"
            :aria-label="t('groups.manage.tagType')"
          />
          <button type="submit" class="btn btn-primary btn-sm" :disabled="!newTagName.trim()">
            <UiIcon name="plus" :size="14" />{{ t('groups.manage.addTag') }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            :title="t('smartTags.createHint')"
            @click="newSmartTag"
          >
            <UiIcon name="wand-sparkles" :size="14" />{{ t('smartTags.createEntry') }}
          </button>
        </form>

        <TransitionGroup v-if="tagList.length" name="ttm-row" tag="ul" class="ttm-list">
          <li
            v-for="(r, i) in tagList"
            :key="r.tag.id"
            class="ttm-row"
            :class="{ 'smart-shimmer': shimmering(store, r.tag.id) }"
            :style="{ '--i': Math.min(i, 12), '--tag-c': r.tag.color }"
          >
            <label class="ttm-swatch" :title="t('groups.manage.tagColor')">
              <input
                type="color"
                :value="r.tag.color"
                :aria-label="t('groups.manage.tagColor')"
                @change="patchTag(r.tag, { color: $event.target.value })"
              />
              <UiIcon :name="r.tag.icon || 'tag'" :size="13" />
            </label>
            <input
              class="ttm-name"
              type="text"
              :aria-label="t('groups.manage.tagName')"
              :value="r.name"
              @change="renameTag(r.tag, $event)"
            />
            <input
              class="ttm-typein"
              type="text"
              list="ttm-known-types"
              maxlength="40"
              :value="r.type"
              :placeholder="t('groups.manage.typePlaceholder')"
              :aria-label="t('groups.manage.tagType')"
              @change="retype('tag', r.tag, $event)"
            />
            <span
              class="ttm-count"
              :title="memberText(r.members)"
              :aria-label="memberText(r.members)"
              :class="{ zero: !r.members }"
            >
              <UiIcon name="users" :size="12" />{{ r.members }}
            </span>
            <button
              type="button"
              class="ttm-chip"
              :class="{ on: r.placed }"
              :aria-pressed="r.placed"
              :title="r.placed ? t('groups.manage.removeFromScene') : t('groups.manage.addToScene')"
              @click="togglePlaced(r)"
            >
              <UiIcon :name="r.placed ? 'check' : 'plus'" :size="12" />{{
                t('groups.manage.onScene')
              }}
            </button>
            <button
              v-if="r.tag.source === 'derived'"
              type="button"
              class="ttm-ib ttm-smart"
              :title="smartTagTitle(r.tag, store)"
              :aria-label="t('smartTags.editRuleOf', { name: r.name })"
              @click="editSmart(r.tag)"
            >
              <UiIcon name="wand-sparkles" :size="14" />
            </button>
            <button
              type="button"
              class="ttm-ib"
              :title="t('groups.manage.effects')"
              :aria-label="t('groups.manage.effects')"
              @click="openEffects('tag', r.tag.id)"
            >
              <UiIcon name="sparkles" :size="14" />
            </button>
            <button
              type="button"
              class="ttm-ib ttm-del"
              :title="t('groups.manage.deleteTag')"
              :aria-label="t('groups.manage.deleteTag')"
              @click="removeTag(r)"
            >
              <UiIcon name="trash-2" :size="14" />
            </button>
          </li>
        </TransitionGroup>

        <div v-else class="ttm-empty">
          <UiIcon class="ttm-empty-ic" name="tags" :size="34" :stroke="1.6" />
          <div class="ttm-empty-title">
            {{ query.trim() ? t('groups.manage.noMatch', { q: query.trim() }) : emptyTagsTitle }}
          </div>
          <p v-if="!query.trim() && filter === 'all'">{{ t('groups.manage.emptyTagsText') }}</p>
        </div>
      </div>

      <!-- ── Traits ── -->
      <div
        v-else
        id="ttm-panel-traits"
        class="ttm-body"
        role="tabpanel"
        aria-labelledby="ttm-tab-traits"
      >
        <p class="ttm-note">{{ t('groups.manage.traitsNote') }}</p>
        <TransitionGroup v-if="traitList.length" name="ttm-row" tag="ul" class="ttm-list">
          <li
            v-for="(d, i) in traitList"
            :key="d.id"
            class="ttm-row ttm-trait"
            :style="{ '--i': Math.min(i, 12) }"
          >
            <span class="ttm-glyph" :title="typeMeta(d.type).label">
              <UiIcon :name="d.icon || typeMeta(d.type).icon" :size="15" />
              <span class="sr-only">{{ typeMeta(d.type).label }}</span>
            </span>
            <input
              class="ttm-name"
              type="text"
              :aria-label="t('groups.manage.traitName')"
              :value="fieldLabel(d)"
              @change="renameTrait(d, $event)"
            />
            <input
              class="ttm-typein"
              type="text"
              list="ttm-known-types"
              maxlength="40"
              :value="d.category || ''"
              :placeholder="t('groups.manage.typePlaceholder')"
              :aria-label="t('groups.manage.traitType')"
              @change="retype('trait', d, $event)"
            />
            <span v-if="d.slot" class="ttm-slot" :title="slotText(d)">
              <UiIcon :name="slotIcon(d)" :size="12" />
            </span>
            <span
              class="ttm-count"
              :title="usedText(usage.get(d.id) || 0)"
              :aria-label="usedText(usage.get(d.id) || 0)"
              :class="{ zero: !usage.get(d.id) }"
            >
              <UiIcon name="users" :size="12" />{{ usage.get(d.id) || 0 }}
            </span>
            <button
              type="button"
              class="ttm-ib"
              :class="{ on: d.locked }"
              :aria-pressed="d.locked"
              :disabled="!!d.slot"
              :title="lockText(d)"
              :aria-label="lockText(d)"
              @click="toggleLock(d)"
            >
              <UiIcon :name="d.locked ? 'lock' : 'lock-open'" :size="14" />
            </button>
            <button
              type="button"
              class="ttm-ib"
              :title="t('groups.manage.moveUp')"
              :aria-label="t('groups.manage.moveUp')"
              :disabled="reorderOff || allIds.indexOf(d.id) === 0"
              @click="move(d, -1)"
            >
              <UiIcon name="chevron-up" :size="14" />
            </button>
            <button
              type="button"
              class="ttm-ib"
              :title="t('groups.manage.moveDown')"
              :aria-label="t('groups.manage.moveDown')"
              :disabled="reorderOff || allIds.indexOf(d.id) === allIds.length - 1"
              @click="move(d, 1)"
            >
              <UiIcon name="chevron-down" :size="14" />
            </button>
            <button
              type="button"
              class="ttm-ib"
              :title="t('groups.manage.effects')"
              :aria-label="t('groups.manage.effects')"
              @click="openEffects('trait', d.id)"
            >
              <UiIcon name="sparkles" :size="14" />
            </button>
            <button
              type="button"
              class="ttm-ib ttm-del"
              :disabled="!!d.slot"
              :title="d.slot ? t('groups.manage.slottedKeep') : t('groups.manage.deleteTrait')"
              :aria-label="d.slot ? t('groups.manage.slottedKeep') : t('groups.manage.deleteTrait')"
              @click="removeTrait(d)"
            >
              <UiIcon name="trash-2" :size="14" />
            </button>
          </li>
        </TransitionGroup>
        <div v-else class="ttm-empty">
          <UiIcon class="ttm-empty-ic" name="list" :size="34" :stroke="1.6" />
          <div class="ttm-empty-title">
            {{
              query.trim()
                ? t('groups.manage.noMatch', { q: query.trim() })
                : t('groups.manage.emptyTraits')
            }}
          </div>
        </div>
        <AddFieldBar class="ttm-addtrait" @create="createTrait" />
      </div>
    </div>
  </div>
</template>

<script setup>
// Groups view → Manage: every tag and trait of the project in one dialog.
// Tags: rename / recolor / put on or take off this scene / effects / delete,
// plus a quick-create row. Traits: rename / lock / reorder / effects / delete,
// plus the same type palette the person form uses. All writes go through the
// store's existing actions (one undo step each); list math is pure in
// factions/manageModel.ts.
import { computed, nextTick, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { useModalA11y } from '../../lib/a11y'
import { confirmDialog, toast } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import { defaultNameLabel, fieldLabel, nounLabel } from '../../lib/dataLabels'
import { shimmering, smartTagTitle } from '../smartTags/ruleWords.js'
import UiIcon from '../ui/UiIcon.js'
import SearchField from '../ui/SearchField.vue'
import AddFieldBar from '../personForm/AddFieldBar.vue'
import { SLOT_META, typeMeta } from '../personForm/fieldUi.js'
import { nextFactionPosition } from './factionLayout.js'
import {
  TAG_FILTERS,
  knownTypes,
  movedOrder,
  nextTagColor,
  tagFilterCounts,
  tagRows,
  tagTypeChips,
  traitRows,
  traitTypeChips,
  traitUsage
} from './manageModel'

const props = defineProps({
  /** () => { x, y }: where a newly placed tag lands (the stage centre). */
  getCenter: { type: Function, default: () => ({ x: 0, y: 0 }) },
  initialTab: { type: String, default: 'tags' }
})
const emit = defineEmits(['close'])

const store = useMainStore()
const { t } = useI18n()
const panelEl = ref(null)
useModalA11y(panelEl, { onClose: () => emit('close') })

// ── types ──
// One shared strip + suggestion list per tab. null = any type, '' = untyped.
const typeFilter = ref(null)
const newTagType = ref('')
const typeStrip = computed(() =>
  tab.value === 'tags' ? tagTypeChips(store.tags) : traitTypeChips(store.fieldDefs)
)
const suggestedTypes = computed(() =>
  knownTypes(
    tab.value === 'tags'
      ? store.tags.map((tg) => tg.type || '')
      : store.fieldDefs.map((d) => d.category || '')
  )
)

async function retype(kind, item, e) {
  const el = e.target
  const next = el.value.replace(/\s+/g, ' ').trim()
  const cur = (kind === 'tag' ? item.type : item.category) || ''
  el.value = next
  if (next === cur) return
  failed(
    kind === 'tag'
      ? await store.updateTag({ id: item.id, type: next })
      : await store.updateFieldDef({ id: item.id, category: next })
  )
}

const TABS = [
  { id: 'tags', icon: 'tag' },
  { id: 'traits', icon: 'list' }
]
const tab = ref(props.initialTab === 'traits' ? 'traits' : 'tags')
const query = ref('')
const filter = ref('all')
const newTagName = ref('')

function setTab(id) {
  tab.value = id
  query.value = ''
  typeFilter.value = null
}

const noun = computed(() => nounLabel(store.noun).toLowerCase())

// ── tags ──
const placedIds = computed(() => new Set(store.activeGroups.map((g) => g.id)))
const counts = computed(() => tagFilterCounts(store.tags, store.membersOf, placedIds.value))
const tagList = computed(() =>
  tagRows(
    store.tags,
    store.membersOf,
    placedIds.value,
    (tg) => defaultNameLabel(tg.label),
    query.value,
    filter.value,
    typeFilter.value
  )
)
const emptyTagsTitle = computed(() =>
  filter.value === 'all' && typeFilter.value === null
    ? t('groups.manage.emptyTags')
    : t('groups.manage.emptyFilter')
)

function memberText(n) {
  return t(n === 1 ? 'groups.manage.memberOne' : 'groups.manage.memberOther', { n })
}

// A deleted row or a collapsed add-bar takes focus with it, which would leave
// Esc and the Tab trap (both listen on the panel) with nothing to hear them.
async function keepFocus() {
  await nextTick()
  const a = document.activeElement
  if ((!a || a === document.body) && panelEl.value) panelEl.value.focus()
}

function failed(res) {
  if (res && res.success) return false
  toast(t('groups.manage.saveFailed'), { tone: 'error' })
  return true
}

async function addTag() {
  const label = newTagName.value.trim()
  if (!label) return
  // The type box wins; otherwise a picked type chip means "add into this type".
  const type = newTagType.value.replace(/\s+/g, ' ').trim() || (typeFilter.value ?? '')
  const res = await store.createTag({ label, type, color: nextTagColor(store.tags) })
  if (failed(res)) return
  newTagName.value = ''
  // A tag made here goes straight onto the stage so the click has a visible result.
  await placeAtCenter(res.data.id)
}

async function placeAtCenter(tagId) {
  const c = props.getCenter() || { x: 0, y: 0 }
  const pos = nextFactionPosition(store.activeGroups, c.x, c.y)
  return store.placeGroup(tagId, Math.round(pos.x), Math.round(pos.y))
}

async function togglePlaced(r) {
  failed(r.placed ? await store.unplaceGroup(r.tag.id) : await placeAtCenter(r.tag.id))
}

async function patchTag(tag, patch) {
  failed(await store.updateTag({ id: tag.id, ...patch }))
}

async function renameTag(tag, e) {
  const el = e.target
  const next = el.value.trim()
  if (!next || next === defaultNameLabel(tag.label)) {
    el.value = defaultNameLabel(tag.label)
    return
  }
  await patchTag(tag, { label: next })
}

async function removeTag(r) {
  const ok = await confirmDialog({
    title: t('groups.manage.deleteTagTitle', { name: r.name }),
    message:
      (r.members ? t('groups.manage.deleteTagBody', { count: r.members }) + ' ' : '') +
      t('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return
  const res = await store.deleteTag(r.tag.id)
  if (!failed(res)) undoToast(t('groups.manage.tagDeleted', { name: r.name }), 'tags:delete')
  keepFocus()
}

// Smart tags: the rule editor is its own dialog, so this one steps aside.
function newSmartTag() {
  const type = newTagType.value.replace(/\s+/g, ' ').trim() || (typeFilter.value ?? '')
  emit('close')
  store.openSmartTagEditor(null, {
    label: newTagName.value.trim(),
    type,
    afterSave: (tag) => placeAtCenter(tag.id)
  })
}
function editSmart(tag) {
  emit('close')
  store.openSmartTagEditor(tag.id)
}

function openEffects(kind, id) {
  emit('close')
  store.openAuras({ kind, id })
}

// ── traits ──
const usage = computed(() => traitUsage(store.fieldValues))
const traitList = computed(() =>
  traitRows(store.fieldDefs, fieldLabel, query.value, typeFilter.value)
)
const allIds = computed(() => traitRows(store.fieldDefs, fieldLabel).map((d) => d.id))
// Moving inside a filtered view would reorder against rows you can't see.
const reorderOff = computed(() => !!query.value.trim() || typeFilter.value !== null)

function slotMeta(d) {
  return SLOT_META.find((s) => s.slot === d.slot)
}
const slotIcon = (d) => slotMeta(d)?.icon || 'circle-dot'
function slotText(d) {
  return t('groups.manage.slotted', { slot: slotMeta(d)?.label || d.slot })
}
function usedText(n) {
  return t(n === 1 ? 'groups.manage.usedOne' : 'groups.manage.usedOther', { n, noun: noun.value })
}
function lockText(d) {
  if (d.slot) return t('groups.manage.lockedBySlot')
  return d.locked ? t('groups.manage.unlock') : t('groups.manage.lock')
}

async function renameTrait(d, e) {
  const el = e.target
  const next = el.value.trim()
  if (!next || next === fieldLabel(d)) {
    el.value = fieldLabel(d)
    return
  }
  failed(await store.updateFieldDef({ id: d.id, label: next }))
}

async function toggleLock(d) {
  if (d.slot) return
  failed(await store.updateFieldDef({ id: d.id, locked: !d.locked }))
}

async function move(d, dir) {
  const next = movedOrder(allIds.value, d.id, dir)
  if (next) failed(await store.reorderFieldDefs(next))
}

async function createTrait({ label, type, locked, config }) {
  failed(
    await store.createFieldDef({ label, type, locked, config, category: typeFilter.value || '' })
  )
  keepFocus()
}

async function removeTrait(d) {
  if (d.slot) return
  const n = usage.value.get(d.id) || 0
  const ok = await confirmDialog({
    title: t('confirm.deleteTrait', { name: fieldLabel(d) }),
    message: (n ? t('confirm.deleteTraitBody', { count: n }) + ' ' : '') + t('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return
  const res = await store.deleteFieldDef(d.id)
  if (!failed(res))
    undoToast(t('groups.manage.traitDeleted', { name: fieldLabel(d) }), 'fields:deleteDef')
  keepFocus()
}

// A filter that no longer matches anything (the last empty tag got a member)
// would strand the user on a blank list.
watch(
  () => store.tags.length,
  () => {
    if (filter.value !== 'all' && !counts.value[filter.value]) filter.value = 'all'
  }
)
// Same for a type chip whose last member just changed type.
watch(typeStrip, (chips) => {
  if (typeFilter.value !== null && !chips.some((c) => c.type === typeFilter.value))
    typeFilter.value = null
})
</script>

<style scoped>
.ttm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.45);
}
.ttm:focus {
  outline: none;
}
.ttm {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(720px, calc(100vw - 32px));
  max-height: calc(100vh - 64px);
  padding: 16px 18px 14px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg, 16px);
  background: var(--surface);
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.4);
}

/* ── head ── */
.ttm-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ttm-head-ic {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.12);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.3);
}
.ttm-head-text {
  flex: 1;
  min-width: 0;
}
.ttm-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.ttm-hint {
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--t2);
}
.ttm-x {
  color: var(--t3);
}

/* ── tabs ── */
.ttm-tabs {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 3px;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  background: var(--elevated);
}
.ttm-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: calc(var(--r-md) - 3px);
  background: var(--surface);
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.22),
    inset 0 0 0 1px rgba(var(--accent-rgb), 0.4);
  transition: transform 0.32s var(--ease-spring);
}
.ttm-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: var(--ctl-md);
  padding: 0 12px;
  border: none;
  background: none;
  color: var(--t2);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: color var(--dur) ease;
}
.ttm-tab.on {
  color: var(--t1);
}
.ttm-tab-n,
.ttm-fn {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  background: var(--hover);
  color: var(--t2);
  font-size: 11px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

/* ── tools ── */
.ttm-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.ttm-search {
  flex: 1 1 180px;
  min-width: 0;
}
.ttm-filters {
  flex: none;
}
.ttm-filters .seg-btn {
  gap: 5px;
}
.ttm-fn {
  height: 16px;
  min-width: 16px;
  margin-left: 2px;
}

/* ── body + rows ── */
.ttm-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 2px;
}
.ttm-add {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ttm-input {
  flex: 1;
  min-width: 0;
  height: var(--ctl-md);
  padding: 0 10px;
  border: 1px solid var(--control-border);
  border-radius: var(--r-sm);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
}
.ttm-input:focus-visible,
.ttm-name:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.ttm-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--t2);
}
.ttm-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.ttm-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 42px;
  padding: 5px 8px;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  background: var(--elevated);
  transition:
    border-color var(--dur) ease,
    background var(--dur) ease;
}
.ttm-row:hover,
.ttm-row:focus-within {
  border-color: var(--border-strong);
}
.ttm-name {
  flex: 1;
  min-width: 0;
  min-height: var(--ctl-sm);
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
}
.ttm-name:hover {
  border-color: var(--border);
}
.ttm-name:focus {
  border-color: var(--accent);
  background: var(--surface);
}

/* tag colour: a round swatch that carries the tag's icon; the native picker sits invisibly on top */
.ttm-swatch {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: #fff;
  background: var(--tag-c);
  box-shadow:
    0 0 0 2px color-mix(in srgb, var(--tag-c) 28%, transparent),
    0 2px 8px color-mix(in srgb, var(--tag-c) 40%, transparent);
  cursor: pointer;
  transition: transform 0.2s var(--ease-spring);
}
.ttm-swatch:hover {
  transform: scale(1.1);
}
.ttm-swatch:focus-within {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.ttm-swatch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.ttm-swatch :deep(svg) {
  pointer-events: none;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.45));
}
.ttm-glyph {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
}
.ttm-count {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
  min-width: 36px;
  justify-content: flex-end;
  color: var(--t2);
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.ttm-count.zero {
  color: var(--t3);
  font-weight: 600;
}
/* a row's type: reads as a quiet pill until you hover or focus it */
.ttm-typein {
  flex: none;
  width: 104px;
  height: var(--ctl-xs);
  min-height: 24px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--t2);
  font-family: var(--font);
  font-size: 11.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  transition:
    border-color var(--dur) ease,
    color var(--dur) ease;
}
.ttm-typein::placeholder {
  color: var(--t3);
  font-weight: 500;
}
.ttm-typein:hover {
  border-color: var(--border-strong);
}
.ttm-typein:focus {
  border-color: var(--accent);
  color: var(--t1);
}
.ttm-typein:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.ttm-add-type {
  flex: 0 1 150px;
}

/* ── type chip strip ── */
.ttm-types {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding: 1px 0 3px;
}
.ttm-tchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  min-height: var(--ctl-xs);
  padding: 0 10px;
  border: 1px solid var(--control-border);
  border-radius: 999px;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease,
    color var(--dur) ease;
}
.ttm-tchip:hover {
  border-color: var(--accent);
  color: var(--t1);
}
.ttm-tchip.on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}
.ttm-slot {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
}
.ttm-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: var(--ctl-xs);
  min-height: 24px;
  padding: 0 9px;
  border: 1px dashed var(--control-border);
  border-radius: 999px;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease,
    border-color var(--dur) ease;
}
.ttm-chip:hover {
  border-color: var(--accent);
  color: var(--accent-text);
}
.ttm-chip.on {
  border-style: solid;
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.ttm-ib {
  display: grid;
  place-items: center;
  flex: none;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  padding: 0;
  border: none;
  border-radius: var(--r-sm);
  background: none;
  color: var(--t3);
  cursor: pointer;
  transition:
    color var(--dur) ease,
    background var(--dur) ease;
}
.ttm-ib:hover:not(:disabled) {
  background: var(--hover);
  color: var(--t1);
}
.ttm-ib.on,
.ttm-smart {
  color: var(--accent-text);
}
.ttm-ib:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.ttm-del:hover:not(:disabled) {
  background: rgba(var(--danger-rgb), 0.12);
  color: var(--danger-text);
}
.ttm-addtrait {
  margin-top: 2px;
}

/* ── empty state ── */
.ttm-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 26px 14px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-md);
  background: radial-gradient(70% 70% at 50% 20%, rgba(var(--accent-rgb), 0.08), transparent 70%);
  text-align: center;
}
.ttm-empty-ic {
  color: var(--accent-text);
}
.ttm-empty-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--t1);
}
.ttm-empty p {
  margin: 0;
  max-width: 380px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--t2);
}

/* ── motion: staggered entrance, transform + opacity only ── */
.ttm-row-enter-active {
  transition:
    opacity 0.28s var(--ease-out),
    transform 0.36s var(--ease-spring);
  transition-delay: calc(var(--i, 0) * 18ms);
}
.ttm-row-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}
.ttm-row-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}
.ttm-row-leave-to {
  opacity: 0;
  transform: translateX(14px);
}
.ttm-row-move {
  transition: transform 0.3s var(--ease-out);
}
@media (prefers-reduced-motion: reduce) {
  .ttm-thumb,
  .ttm-swatch,
  .ttm-row-enter-active,
  .ttm-row-leave-active,
  .ttm-row-move {
    transition: none;
  }
}

@media (max-width: 640px) {
  .ttm-slot {
    display: none;
  }
  .ttm-typein {
    width: 78px;
  }
  .ttm-add {
    flex-wrap: wrap;
  }
  .ttm-filters {
    flex: 1 1 100%;
    max-width: 100%;
    overflow-x: auto;
  }
  .ttm-filters .seg-btn {
    flex: none;
  }
}

/* ── 水墨 ink theme ── */
:root[data-theme='ink'] .ttm-row,
:root[data-theme='ink'] .ttm-input,
:root[data-theme='ink'] .ttm-name,
:root[data-theme='ink'] .ttm-tabs,
:root[data-theme='ink'] .ttm-thumb,
:root[data-theme='ink'] .ttm-ib {
  border-radius: 2px;
}
:root[data-theme='ink'] .ttm-title,
:root[data-theme='ink'] .ttm-tab,
:root[data-theme='ink'] .ttm-name {
  font-family: var(--font-ink-label);
}
</style>
