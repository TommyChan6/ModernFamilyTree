<template>
  <div class="rv" @contextmenu="onViewMenu">
    <!-- Toolbar -->
    <div class="rv-toolbar">
      <div class="rv-heading">
        <span class="rv-title">{{ t('rail.relationships') }}</span>
        <span
          class="rv-count"
          :title="
            rows.length !== store.relationships.length
              ? t('directory.toolbar.countOf', {
                  n: rows.length,
                  total: store.relationships.length
                })
              : undefined
          "
          >{{ rows.length
          }}<span v-if="rows.length !== store.relationships.length" class="rv-count-of">
            / {{ store.relationships.length }}</span
          ></span
        >
      </div>

      <div class="rv-controls">
        <div class="rv-search">
          <SearchField
            ref="searchRef"
            v-model="query"
            aria-keyshortcuts="/"
            :placeholder="t('relsView.searchPh')"
          />
        </div>

        <div class="rv-chips" role="group" :aria-label="t('a11y.rels.typeFilter')">
          <button
            v-for="chip in chips"
            :key="chip.id"
            type="button"
            class="rv-chip"
            :class="{ active: typeFilter === chip.id }"
            :aria-pressed="typeFilter === chip.id"
            :style="{ '--chip-c': chip.color }"
            @click="typeFilter = chip.id"
          >
            <span class="rv-chip-dot" aria-hidden="true"></span>
            <span>{{ chip.label }}</span>
            <span class="rv-chip-count">{{ chip.count }}</span>
          </button>
          <Transition name="rv-chip-pop">
            <button
              v-if="issueCount > 0"
              type="button"
              class="rv-chip rv-chip-issues"
              :class="{ active: typeFilter === 'issues' }"
              :aria-pressed="typeFilter === 'issues'"
              :title="t('relsView.issuesHint')"
              @click="typeFilter = 'issues'"
            >
              <UiIcon name="triangle-alert" :size="14" />
              <span>{{ t('relsView.issues') }}</span>
              <span class="rv-chip-count">{{ issueCount }}</span>
            </button>
          </Transition>
        </div>

        <button
          type="button"
          class="rv-filter-btn"
          :class="{ active: filtersOpen || activeFilterCount > 0 }"
          :aria-expanded="filtersOpen"
          :aria-controls="uid + '-filters'"
          @click="filtersOpen = !filtersOpen"
        >
          <UiIcon name="sliders-horizontal" :size="16" />
          {{ t('relsView.filters') }}
          <Transition name="rv-badge">
            <span v-if="activeFilterCount" class="rv-filter-badge">{{ activeFilterCount }}</span>
          </Transition>
        </button>

        <button
          v-if="store.caps.customRelTypes"
          type="button"
          class="rv-filter-btn"
          :class="{ active: typesOpen }"
          :title="t('relsView.manageTypes')"
          aria-haspopup="dialog"
          @click="typesOpen = true"
        >
          <UiIcon name="settings" :size="16" />
          {{ t('relsView.types') }}
        </button>

        <button type="button" class="btn btn-primary rv-add-btn" @click="toggleAdd">
          <UiIcon :name="editing?.id === 'new' ? 'x' : 'plus'" :size="16" />
          {{ editing?.id === 'new' ? t('dialog.cancel') : t('relsView.addRel') }}
        </button>
      </div>
    </div>

    <Teleport to="body">
      <Transition name="rv-fade">
        <RelTypesPanel v-if="typesOpen" @close="typesOpen = false" />
      </Transition>
    </Teleport>

    <!-- Secondary facet panel: slides open beneath the toolbar -->
    <div :id="uid + '-filters'" class="rv-filters" :class="{ open: filtersOpen }">
      <div class="rv-filters-inner">
        <div class="rv-facet">
          <span :id="uid + '-f-dates'" class="rv-facet-label">{{ t('relsView.dates') }}</span>
          <div class="rv-facet-chips" role="group" :aria-labelledby="uid + '-f-dates'">
            <button
              type="button"
              class="rv-fchip"
              :class="{ on: dateFilter === 'all' }"
              :aria-pressed="dateFilter === 'all'"
              @click="dateFilter = 'all'"
            >
              {{ t('relsView.any') }}
            </button>
            <button
              type="button"
              class="rv-fchip"
              :class="{ on: dateFilter === 'dated' }"
              :aria-pressed="dateFilter === 'dated'"
              @click="dateFilter = dateFilter === 'dated' ? 'all' : 'dated'"
            >
              <UiIcon name="calendar" :size="14" />
              {{ t('relsView.dated') }}
            </button>
            <button
              type="button"
              class="rv-fchip"
              :class="{ on: dateFilter === 'undated' }"
              :aria-pressed="dateFilter === 'undated'"
              @click="dateFilter = dateFilter === 'undated' ? 'all' : 'undated'"
            >
              <UiIcon name="circle-dashed" :size="14" />
              {{ t('relsView.undated') }}
            </button>
          </div>
        </div>

        <div v-if="hasSpouses" class="rv-facet">
          <span :id="uid + '-f-marriage'" class="rv-facet-label">{{ t('relsView.marriage') }}</span>
          <div class="rv-facet-chips" role="group" :aria-labelledby="uid + '-f-marriage'">
            <button
              type="button"
              class="rv-fchip"
              :class="{ on: marriageFilter === 'all' }"
              :aria-pressed="marriageFilter === 'all'"
              @click="marriageFilter = 'all'"
            >
              {{ t('relsView.any') }}
            </button>
            <button
              type="button"
              class="rv-fchip m-current"
              :class="{ on: marriageFilter === 'current' }"
              :aria-pressed="marriageFilter === 'current'"
              @click="marriageFilter = marriageFilter === 'current' ? 'all' : 'current'"
            >
              <UiIcon name="heart" :size="14" />
              {{ t('relsView.together') }}
            </button>
            <button
              type="button"
              class="rv-fchip m-ended"
              :class="{ on: marriageFilter === 'ended' }"
              :aria-pressed="marriageFilter === 'ended'"
              @click="marriageFilter = marriageFilter === 'ended' ? 'all' : 'ended'"
            >
              <UiIcon name="heart-crack" :size="14" />
              {{ t('personForm.ended') }}
            </button>
          </div>
        </div>

        <div v-if="store.caps.tags && groupOptions.length" class="rv-facet rv-facet-groups">
          <span :id="uid + '-f-groups'" class="rv-facet-label">{{ t('relsView.groupLens') }}</span>
          <div class="rv-facet-chips" role="group" :aria-labelledby="uid + '-f-groups'">
            <button
              v-for="g in groupOptions"
              :key="g.id"
              type="button"
              class="rv-fchip"
              :class="{ on: groupSel.has(g.id) }"
              :aria-pressed="groupSel.has(g.id)"
              :style="{ '--fchip-c': g.color }"
              @click="toggleGroup(g.id)"
            >
              <span class="rv-fchip-dot" aria-hidden="true" :style="{ background: g.color }"></span>
              <UiIcon v-if="g.icon" class="rv-fchip-icon" :name="g.icon" :size="14" />
              {{ defaultNameLabel(g.label) }}
            </button>
          </div>
          <Transition name="rv-clear">
            <div
              v-if="groupSel.size"
              class="rv-endpoints"
              role="group"
              :aria-label="t('relsView.endpointsHint')"
              :title="t('relsView.endpointsHint')"
            >
              <button
                type="button"
                class="rv-seg"
                :class="{ on: groupMode === 'either' }"
                :aria-pressed="groupMode === 'either'"
                @click="groupMode = 'either'"
              >
                {{ t('relsView.either') }}
              </button>
              <button
                type="button"
                class="rv-seg"
                :class="{ on: groupMode === 'both' }"
                :aria-pressed="groupMode === 'both'"
                @click="groupMode = 'both'"
              >
                {{ t('relsView.both') }}
              </button>
            </div>
          </Transition>
        </div>

        <Transition name="rv-clear">
          <button v-if="activeFilterCount" type="button" class="rv-clear" @click="clearFilters">
            <UiIcon name="x" :size="14" />
            {{
              t(
                activeFilterCount > 1 ? 'relsView.clearFilters.other' : 'relsView.clearFilters.one',
                {
                  n: activeFilterCount
                }
              )
            }}
          </button>
        </Transition>
      </div>
    </div>

    <!-- New relationship editor -->
    <Transition name="rv-expand">
      <div v-if="editing && editing.id === 'new'" class="rv-editor rv-editor-new">
        <div class="rv-editor-label">{{ t('relsView.newRel') }}</div>
        <div class="rv-editor-grid">
          <div class="rv-field rv-field-picker">
            <label :id="uid + '-n-a-l'" :for="uid + '-n-a'">{{ t('relsView.personA') }}</label>
            <button
              :id="uid + '-n-a'"
              class="rv-pick-btn"
              type="button"
              :aria-labelledby="uid + '-n-a-l ' + uid + '-n-a'"
              aria-haspopup="listbox"
              :aria-expanded="pickerSide === 'a'"
              @click="togglePicker('a')"
            >
              {{ pickedLabel(editing.person_a_id) }}
            </button>
            <PersonPicker
              v-if="pickerSide === 'a'"
              class="rv-picker-pop"
              :exclude="[editing.person_b_id].filter(Boolean)"
              @pick="onPickPerson"
              @cancel="pickerSide = null"
            />
          </div>
          <button
            type="button"
            class="rv-swap-btn"
            :title="t('relsView.swapAB')"
            :aria-label="t('relsView.swapAB')"
            @click="swapEditing"
          >
            <UiIcon name="arrow-left-right" :size="16" />
          </button>
          <div class="rv-field">
            <label :for="uid + '-n-type'">{{ t('relsView.relationship') }}</label>
            <select :id="uid + '-n-type'" v-model="editing.type">
              <option v-for="d in store.relTypes" :key="d.key" :value="d.key">
                {{ typeOptionLabel(d) }}
              </option>
            </select>
          </div>
          <div class="rv-field rv-field-picker">
            <label :id="uid + '-n-b-l'" :for="uid + '-n-b'">{{ t('relsView.personB') }}</label>
            <button
              :id="uid + '-n-b'"
              class="rv-pick-btn"
              type="button"
              :aria-labelledby="uid + '-n-b-l ' + uid + '-n-b'"
              aria-haspopup="listbox"
              :aria-expanded="pickerSide === 'b'"
              @click="togglePicker('b')"
            >
              {{ pickedLabel(editing.person_b_id) }}
            </button>
            <PersonPicker
              v-if="pickerSide === 'b'"
              class="rv-picker-pop"
              :exclude="[editing.person_a_id].filter(Boolean)"
              @pick="onPickPerson"
              @cancel="pickerSide = null"
            />
          </div>
          <div class="rv-field rv-field-sm">
            <label :for="uid + '-n-year'">{{
              editing.type === 'spouse' ? t('relsView.marriedYear') : t('relsView.sinceYear')
            }}</label>
            <input
              :id="uid + '-n-year'"
              v-model="editing.formed_year"
              type="number"
              :placeholder="t('personForm.input.year')"
              min="1"
              max="2200"
              @keydown.enter="saveEdit"
            />
          </div>
          <div v-if="statusesOf(editing.type).length > 1" class="rv-field rv-field-sm">
            <label :for="uid + '-n-ended'">{{ t('relsView.endedYear') }}</label>
            <input
              :id="uid + '-n-ended'"
              v-model="editing.ended_year"
              type="number"
              placeholder="—"
              min="1"
              max="2200"
              @keydown.enter="saveEdit"
            />
          </div>
          <div v-if="statusesOf(editing.type).length > 1" class="rv-field rv-field-sm">
            <label :for="uid + '-n-status'">{{ t('personForm.status') }}</label>
            <select :id="uid + '-n-status'" v-model="editing.status">
              <option v-for="s in statusesOf(editing.type)" :key="s" :value="s">
                {{ statusLabel(editing.type, s) }}
              </option>
            </select>
          </div>
        </div>
        <EdgeFeeling
          v-model:sentiment="editing.sentiment"
          v-model:intensity="editing.intensity"
          :type-key="editing.type"
        />
        <div class="rv-editor-footer">
          <div class="rv-editor-preview" :style="{ '--rel-c': meta(editing.type).color }">
            {{ previewSentence }}
          </div>
          <Transition name="rv-fade">
            <span v-if="editError" class="rv-editor-error" role="alert">{{ editError }}</span>
          </Transition>
          <button type="button" class="btn btn-ghost btn-sm" @click="cancelEdit">
            {{ t('dialog.cancel') }}
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="saveEdit">
            {{ t('personForm.create') }}
          </button>
        </div>
      </div>
    </Transition>

    <!-- Table (virtualized rows: only the visible window exists in the DOM) -->
    <div ref="scrollEl" class="rv-scroll" @scroll.passive="onScroll">
      <div v-if="rows.length" class="rv-table">
        <!-- Header -->
        <div class="rv-head">
          <button
            type="button"
            class="rv-th"
            :aria-label="sortLabel('from', t('relsView.colFrom'))"
            @click="setSort('from')"
          >
            {{ t('relsView.colFrom') }}
            <UiIcon
              class="rv-sort-arrow"
              :class="arrowClass('from')"
              name="chevron-up"
              :size="12"
            />
          </button>
          <button
            type="button"
            class="rv-th rv-th-center"
            :aria-label="sortLabel('type', t('relsView.colRelation'))"
            @click="setSort('type')"
          >
            {{ t('relsView.colRelation') }}
            <UiIcon
              class="rv-sort-arrow"
              :class="arrowClass('type')"
              name="chevron-up"
              :size="12"
            />
          </button>
          <button
            type="button"
            class="rv-th"
            :aria-label="sortLabel('to', t('relsView.colTo'))"
            @click="setSort('to')"
          >
            {{ t('relsView.colTo') }}
            <UiIcon class="rv-sort-arrow" :class="arrowClass('to')" name="chevron-up" :size="12" />
          </button>
          <button
            type="button"
            class="rv-th"
            :aria-label="sortLabel('since', t('personForm.since'))"
            @click="setSort('since')"
          >
            {{ t('personForm.since') }}
            <UiIcon
              class="rv-sort-arrow"
              :class="arrowClass('since')"
              name="chevron-up"
              :size="12"
            />
          </button>
          <div class="rv-th rv-th-plain"></div>
        </div>

        <!-- Rows -->
        <div
          :key="listVersion"
          class="rv-body"
          role="list"
          :aria-label="t('rail.relationships')"
          :style="{ height: bodyH + 'px' }"
        >
          <template v-for="row in visibleRows" :key="row.rel.id">
            <div
              v-if="row._skel"
              class="rv-skel-row"
              role="listitem"
              aria-busy="true"
              :aria-setsize="rows.length"
              :aria-posinset="row._i + 1"
              :style="{ transform: `translateY(${row._y}px)` }"
            >
              <span class="rv-skel-cell"
                ><span class="rv-skel-dot"></span><span class="rv-skel-bar"></span
              ></span>
              <span class="rv-skel-cell rv-skel-mid"><span class="rv-skel-pill"></span></span>
              <span class="rv-skel-cell"
                ><span class="rv-skel-dot"></span><span class="rv-skel-bar"></span
              ></span>
            </div>
            <RelRow
              v-else
              :rel="row.rel"
              :a="row.a"
              :b="row.b"
              :issues="row.issues"
              :y="row._y"
              :pos="row._i + 1"
              :setsize="rows.length"
              :expanded="editing?.id === row.rel.id"
              :animate="animWindow"
              :stagger="animWindow ? row._stagger : 0"
              @toggle="toggleRow"
              @pill="onPill"
              @since="setSince"
              @swap="swapRel"
              @edit="startEdit"
              @remove="removeRel"
            >
              <!-- Inline row editor, shown by the expanded row only. The slot must not
                 read the v-for row: a slot that does is compiled as dynamic and
                 would re-render every row on each window shift. -->
              <div v-if="editing" class="rv-editor" @click.stop>
                <div class="rv-editor-grid">
                  <div class="rv-field rv-field-picker">
                    <label :id="uid + '-e-a-l'" :for="uid + '-e-a'">{{
                      t('relsView.personA')
                    }}</label>
                    <button
                      :id="uid + '-e-a'"
                      class="rv-pick-btn"
                      type="button"
                      :aria-labelledby="uid + '-e-a-l ' + uid + '-e-a'"
                      aria-haspopup="listbox"
                      :aria-expanded="pickerSide === 'a'"
                      @click="togglePicker('a')"
                    >
                      {{ pickedLabel(editing.person_a_id) }}
                    </button>
                    <PersonPicker
                      v-if="pickerSide === 'a'"
                      class="rv-picker-pop"
                      :exclude="[editing.person_b_id].filter(Boolean)"
                      @pick="onPickPerson"
                      @cancel="pickerSide = null"
                    />
                  </div>
                  <button
                    type="button"
                    class="rv-swap-btn"
                    :title="t('relsView.swapAB')"
                    :aria-label="t('relsView.swapAB')"
                    @click="swapEditing"
                  >
                    <UiIcon name="arrow-left-right" :size="16" />
                  </button>
                  <div class="rv-field">
                    <label :for="uid + '-e-type'">{{ t('relsView.relationship') }}</label>
                    <select :id="uid + '-e-type'" v-model="editing.type">
                      <option v-for="d in store.relTypes" :key="d.key" :value="d.key">
                        {{ typeOptionLabel(d) }}
                      </option>
                    </select>
                  </div>
                  <div class="rv-field rv-field-picker">
                    <label :id="uid + '-e-b-l'" :for="uid + '-e-b'">{{
                      t('relsView.personB')
                    }}</label>
                    <button
                      :id="uid + '-e-b'"
                      class="rv-pick-btn"
                      type="button"
                      :aria-labelledby="uid + '-e-b-l ' + uid + '-e-b'"
                      aria-haspopup="listbox"
                      :aria-expanded="pickerSide === 'b'"
                      @click="togglePicker('b')"
                    >
                      {{ pickedLabel(editing.person_b_id) }}
                    </button>
                    <PersonPicker
                      v-if="pickerSide === 'b'"
                      class="rv-picker-pop"
                      :exclude="[editing.person_a_id].filter(Boolean)"
                      @pick="onPickPerson"
                      @cancel="pickerSide = null"
                    />
                  </div>
                  <div class="rv-field rv-field-sm">
                    <label :for="uid + '-e-year'">{{
                      editing.type === 'spouse'
                        ? t('relsView.marriedYear')
                        : t('relsView.sinceYear')
                    }}</label>
                    <input
                      :id="uid + '-e-year'"
                      v-model="editing.formed_year"
                      type="number"
                      :placeholder="t('personForm.input.year')"
                      min="1"
                      max="2200"
                      @keydown.enter="saveEdit"
                    />
                  </div>
                  <div v-if="statusesOf(editing.type).length > 1" class="rv-field rv-field-sm">
                    <label :for="uid + '-e-ended'">{{ t('relsView.endedYear') }}</label>
                    <input
                      :id="uid + '-e-ended'"
                      v-model="editing.ended_year"
                      type="number"
                      placeholder="—"
                      min="1"
                      max="2200"
                      @keydown.enter="saveEdit"
                    />
                  </div>
                  <div v-if="statusesOf(editing.type).length > 1" class="rv-field rv-field-sm">
                    <label :for="uid + '-e-status'">{{ t('personForm.status') }}</label>
                    <select :id="uid + '-e-status'" v-model="editing.status">
                      <option v-for="s in statusesOf(editing.type)" :key="s" :value="s">
                        {{ statusLabel(editing.type, s) }}
                      </option>
                    </select>
                  </div>
                </div>
                <EdgeFeeling
                  v-model:sentiment="editing.sentiment"
                  v-model:intensity="editing.intensity"
                  :type-key="editing.type"
                />
                <div class="rv-editor-footer">
                  <div class="rv-editor-preview" :style="{ '--rel-c': meta(editing.type).color }">
                    {{ previewSentence }}
                  </div>
                  <Transition name="rv-fade">
                    <span v-if="editError" class="rv-editor-error" role="alert">{{
                      editError
                    }}</span>
                  </Transition>
                  <button type="button" class="btn btn-ghost btn-sm" @click="cancelEdit">
                    {{ t('dialog.cancel') }}
                  </button>
                  <button type="button" class="btn btn-primary btn-sm" @click="saveEdit">
                    {{ t('relsView.save') }}
                  </button>
                </div>
              </div>
            </RelRow>
          </template>
        </div>
      </div>

      <!-- Empty state -->
      <div v-else class="rv-empty">
        <div class="rv-empty-icon">
          <UiIcon :name="emptyIcon" :size="44" :stroke="1.5" />
        </div>
        <div class="rv-empty-title">
          {{
            store.relationships.length
              ? typeFilter === 'issues'
                ? t('relsView.empty.noIssues')
                : t('relsView.empty.noMatches')
              : t('relsView.empty.noRels')
          }}
        </div>
        <div class="rv-empty-text">
          {{
            store.relationships.length
              ? typeFilter === 'issues'
                ? t('relsView.empty.noIssuesText')
                : t('relsView.empty.noMatchesText')
              : t('relsView.empty.noRelsText')
          }}
        </div>
        <button
          v-if="!store.relationships.length && store.persons.length >= 2"
          type="button"
          class="btn btn-primary btn-sm"
          @click="startAdd"
        >
          <UiIcon name="plus" :size="14" />
          {{ t('relsView.addRel') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, useId } from 'vue'
import { useMainStore } from '../store/index.js'
import { yearDate } from '../../../shared/calendarMath'
import PersonPicker from './personForm/PersonPicker.vue'
import EdgeFeeling from './sentiment/EdgeFeeling.vue'
import RelTypesPanel from './RelTypesPanel.vue'
import UiIcon from './ui/UiIcon.js'
import SearchField from './ui/SearchField.vue'
import { derivedSiblings } from './graph/graphInsights.js'
import { nameCollator } from './people/personSearch'
import { useSlashSearch } from './people/useSlashSearch.js'
import { confirmDialog } from '../lib/dialogs.js'
import { undoToast } from '../lib/undoToast.js'
import { translate as tr, useI18n } from '../i18n'
import { defaultNameLabel, relRoleLabel, relStatusLabel, relTypeLabel } from '../lib/dataLabels'
import RelRow from './relationships/RelRow.vue'
import { useRelDisplay } from './relationships/relDisplay.js'
import { openContextMenu } from '../lib/contextMenu'
import { personMenu, relationshipMenu, docsEntry } from '../lib/menus'

const store = useMainStore()
const { t } = useI18n()
const uid = useId()
const typesOpen = ref(false)

// ── searchable person picking (replaces the old scroll-forever dropdowns) ────
const pickerSide = ref(null) // 'a' | 'b' | null

function togglePicker(side) {
  pickerSide.value = pickerSide.value === side ? null : side
}

function pickedLabel(id) {
  const p = id ? personById.value[id] : null
  if (!p) return tr('relsView.selectPerson')
  const name = p.name || tr('personForm.unnamed')
  return p.birth?.year
    ? tr('relsView.nameBorn', { name, born: tr('personForm.bornAbbr', { year: p.birth.year }) })
    : name
}

function onPickPerson(person) {
  if (!editing.value || !pickerSide.value) return
  if (pickerSide.value === 'a') editing.value.person_a_id = person.id
  else editing.value.person_b_id = person.id
  pickerSide.value = null
}

// Virtualization geometry: every row is a fixed 57px (56 + 1px border); the
// expanded inline editor adds a fixed block below its row.
const ROW_H = 57
const EDITOR_EXPAND = 196 // the editor grid + the Feeling strip + footer
const HEAD_OFFSET = 55 // scroll padding + sticky header above the row body
const OVERSCAN_ROWS = 5

const query = ref('')
const searchRef = ref(null)
useSlashSearch(searchRef)
const typeFilter = ref('all') // 'all' | 'parent_child' | 'spouse' | 'adopted' | 'issues'
const sortKey = ref('type')
const sortDir = ref(1)

// ── Secondary filters (the sliding facet panel) ─────────────────────────────
// Complements the type chips: whether the bond is dated, marriage state, and a
// "group lens" that narrows to bonds touching (or bridging) chosen groups.
const filtersOpen = ref(false)
const dateFilter = ref('all') // 'all' | 'dated' | 'undated'
const marriageFilter = ref('all') // 'all' | 'current' | 'ended'
const groupSel = ref(new Set())
const groupMode = ref('either') // 'either' | 'both' endpoints in a chosen group

const hasSpouses = computed(() => store.relationships.some((r) => r.type === 'spouse'))

// Group facets — tags with at least one member person, busiest first.
const groupOptions = computed(() => {
  const personIds = new Set(store.persons.map((p) => p.id))
  return store.tags
    .map((t) => {
      const members = store.membersOf.get(t.id) || []
      const count = members.reduce((n, id) => n + (personIds.has(id) ? 1 : 0), 0)
      return { id: t.id, label: t.label, color: t.color || 'var(--accent)', icon: t.icon, count }
    })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
})

function personInSelectedGroup(personId) {
  const tags = store.tagsOf.get(personId)
  return tags ? tags.some((t) => groupSel.value.has(t.id)) : false
}

function toggleGroup(id) {
  const next = new Set(groupSel.value)
  next.has(id) ? next.delete(id) : next.add(id)
  groupSel.value = next
}

const activeFilterCount = computed(
  () =>
    (dateFilter.value !== 'all' ? 1 : 0) +
    (marriageFilter.value !== 'all' ? 1 : 0) +
    groupSel.value.size
)

function clearFilters() {
  dateFilter.value = 'all'
  marriageFilter.value = 'all'
  groupSel.value = new Set()
}
const editing = ref(null) // { id: 'new' | relId, person_a_id, person_b_id, type, formed_year, status }
const editError = ref('')

const personById = computed(() => {
  const m = {}
  store.persons.forEach((p) => {
    m[p.id] = p
  })
  return m
})
// Type colours/labels shared with the row component.
const { meta, defOf, isDirected } = useRelDisplay()
function statusesOf(type) {
  return defOf(type)?.statuses || ['active']
}
function statusLabel(type, s) {
  if (type === 'spouse' && s === 'active') return tr('personForm.married')
  return s ? relStatusLabel(s) : s
}
function typeOptionLabel(def) {
  return def.directed
    ? `${relRoleLabel(def, 'a') || 'A'} → ${relRoleLabel(def, 'b') || 'B'}`
    : relTypeLabel(def)
}
// ── Consistency checks ──────────────────────────────────────────────────────
const issuesByRel = computed(() => {
  const out = {}
  const add = (id, msg) => {
    ;(out[id] ||= []).push(msg)
  }
  const rels = store.relationships
  const pairKey = (r) => [r.person_a_id, r.person_b_id].sort().join('~')

  const byPairType = {}
  const parentCount = {} // childId -> number of biological parents
  rels.forEach((r) => {
    ;(byPairType[pairKey(r) + '~' + r.type] ||= []).push(r.id)
    if (r.type === 'parent_child')
      parentCount[r.person_b_id] = (parentCount[r.person_b_id] || 0) + 1
  })

  rels.forEach((r) => {
    const a = personById.value[r.person_a_id]
    const b = personById.value[r.person_b_id]
    if (r.person_a_id === r.person_b_id) add(r.id, tr('relsView.issue.self'))
    if (!a || !b) add(r.id, tr('relsView.issue.missing'))
    if (byPairType[pairKey(r) + '~' + r.type].length > 1) add(r.id, tr('relsView.issue.duplicate'))
    // A pair holding several DIFFERENT bonds (married + parent, mentor +
    // rival…) is deliberate and allowed — only exact duplicates are flagged.
    if (
      (r.type === 'parent_child' || r.type === 'adopted') &&
      a?.birth?.year &&
      b?.birth?.year &&
      a.birth.year >= b.birth.year
    ) {
      add(r.id, tr('relsView.issue.parentYounger', { a: a.birth.year, b: b.birth.year }))
    }
    if (r.type === 'parent_child' && parentCount[r.person_b_id] > 2) {
      add(
        r.id,
        tr('relsView.issue.tooManyParents', { name: b?.name || tr('relsView.issue.thisChild') })
      )
    }
    // Siblinghood is derived from shared parents — an explicit row on top of
    // that is redundant (explicit rows are for half/step cases the tree can't see).
    if (
      r.type === 'sibling' &&
      derivedSibs.value.get(r.person_a_id)?.has(r.person_b_id) &&
      r.person_a_id !== r.person_b_id
    ) {
      add(r.id, tr('relsView.issue.redundantSibling'))
    }
  })
  return out
})

// Derived siblinghood (shared vertical-edge parent) — feeds the redundancy check.
const derivedSibs = computed(() =>
  derivedSiblings(
    store.relationships,
    store.relTypeRoles.size ? (t) => store.relTypeRoles.get(t) || 'none' : undefined
  )
)
const issueCount = computed(() => Object.keys(issuesByRel.value).length)

// If the user is on the Issues filter and the last issue gets fixed, fall back to All
watch(issueCount, (n) => {
  if (n === 0 && typeFilter.value === 'issues') typeFilter.value = 'all'
})

// ── Filter chips ────────────────────────────────────────────────────────────
// One chip per registry type that's actually in use, in registry order.
const chips = computed(() => {
  const rels = store.relationships
  const counts = new Map()
  rels.forEach((r) => counts.set(r.type, (counts.get(r.type) || 0) + 1))
  const list = [
    { id: 'all', label: tr('relsView.all'), count: rels.length, color: 'var(--accent)' }
  ]
  for (const def of store.relTypes) {
    const count = counts.get(def.key) || 0
    if (!count) continue
    list.push({
      id: def.key,
      label: def.key === 'parent_child' ? tr('personModal.kin.parent') : relTypeLabel(def),
      count,
      color: meta(def.key).color
    })
  }
  return list
})

// ── Rows (sort once, then filter) ───────────────────────────────────────────
// Sorted once per data/sort change with precomputed lower-cased names and one
// shared collator; typing in the search box or flipping a facet only filters
// (filter keeps the order). Re-sorting 4k rows with per-comparison
// toLowerCase + localeCompare on every keystroke cost ~100 ms at scale.
const sortedRows = computed(() => {
  const pb = personById.value
  const issues = issuesByRel.value
  const list = store.relationships.map((r) => {
    const a = pb[r.person_a_id] || null
    const b = pb[r.person_b_id] || null
    return {
      rel: r,
      a,
      b,
      issues: issues[r.id] || [],
      an: (a?.name || '').toLowerCase(),
      bn: (b?.name || '').toLowerCase()
    }
  })
  const dir = sortDir.value
  const key = sortKey.value
  const yr = (r) => r.formed?.year || 9e9
  const cmp = nameCollator.compare
  list.sort((x, y) => {
    let c = 0
    if (key === 'from') c = cmp(x.an, y.an)
    else if (key === 'to') c = cmp(x.bn, y.bn)
    else if (key === 'since') c = yr(x.rel) - yr(y.rel)
    else c = cmp(x.rel.type, y.rel.type)
    if (c === 0) c = cmp(x.an, y.an)
    return c * dir
  })
  return list
})

const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  let list = sortedRows.value
  if (typeFilter.value === 'issues') list = list.filter((x) => x.issues.length)
  else if (typeFilter.value !== 'all') list = list.filter((x) => x.rel.type === typeFilter.value)
  if (q) list = list.filter((x) => x.an.includes(q) || x.bn.includes(q))
  if (dateFilter.value !== 'all') {
    const wantDated = dateFilter.value === 'dated'
    list = list.filter((x) => !!x.rel.formed?.year === wantDated)
  }
  if (marriageFilter.value !== 'all') {
    // Marriage state only applies to spouse bonds, so this narrows to marriages.
    const wantEnded = marriageFilter.value === 'ended'
    list = list.filter(
      (x) => x.rel.type === 'spouse' && (x.rel.status === 'divorced') === wantEnded
    )
  }
  if (groupSel.value.size) {
    list = list.filter((x) => {
      const aIn = x.a ? personInSelectedGroup(x.a.id) : false
      const bIn = x.b ? personInSelectedGroup(x.b.id) : false
      return groupMode.value === 'both' ? aIn && bIn : aIn || bIn
    })
  }
  return list
})

// Accessible name of a sortable column header: "From, sorted ascending".
function sortLabel(key, label) {
  if (sortKey.value !== key) return label
  return t(sortDir.value > 0 ? 'a11y.rels.sortedAsc' : 'a11y.rels.sortedDesc', { column: label })
}

function setSort(key) {
  if (sortKey.value === key) sortDir.value = -sortDir.value
  else {
    sortKey.value = key
    sortDir.value = 1
  }
}
const emptyIcon = computed(() =>
  store.relationships.length ? (typeFilter.value === 'issues' ? 'circle-check' : 'search') : 'link'
)

function arrowClass(key) {
  if (sortKey.value !== key) return 'hidden'
  return sortDir.value === 1 ? 'asc' : 'desc'
}

// ── Virtual window ──────────────────────────────────────────────────────────
const scrollEl = ref(null)
const scrollTop = ref(0)
const viewH = ref(600)

let scrollRaf = 0
// While the list moves, rows ignore the pointer (`.is-scrolling` → no hover):
// otherwise every row sliding under a parked cursor starts its hover
// transitions and re-styles mid-fling. Toggled on the element directly so the
// flag never re-renders the view.
//
// Scroll-seek placeholders: during a fast fling (faster than anyone reads),
// rows ENTERING the window render as a one-element skeleton instead of a full
// row (no components, no avatars, a few static bars); rows already on screen
// stay as they are. When the scroll slows below SEEK_EXIT, or settles, they
// hydrate a few per frame, on-screen rows first. Velocity is px/ms between
// handled frames, so a device that can't keep up (long frames) falls back to
// placeholders sooner, not later.
const SETTLE_MS = 140
const SEEK_ENTER = 2.2 // ≈ 35px per 16ms frame — over half a row a frame
const SEEK_EXIT = 0.9
const HYDRATE_PER_FRAME = 5
const seeking = ref(false)
const hydrateTick = ref(0)
let lastSeekTop = 0
let lastSeekT = 0
let lastScrollAt = 0
let settleTimer = 0
let settleRaf = 0
let hydrateRaf = 0
let scrollFlagged = false

// Settled = SETTLE_MS without a scroll AND two frames painted since. A timer
// alone flaps on a slow machine (frames longer than the timeout), and every
// flap re-arms hover mid-scroll, which makes the frames slower still.
function settleCheck() {
  settleTimer = 0
  settleRaf = requestAnimationFrame(() => {
    settleRaf = requestAnimationFrame(() => {
      settleRaf = 0
      if (performance.now() - lastScrollAt < SETTLE_MS) return // re-armed meanwhile
      scrollFlagged = false
      lastSeekT = 0
      scrollEl.value?.classList.remove('is-scrolling')
      seeking.value = false // hydrate any placeholder rows
    })
  })
}
function onScroll() {
  lastScrollAt = performance.now()
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    const top = scrollEl.value?.scrollTop || 0
    const now = performance.now()
    const v = lastSeekT ? Math.abs(top - lastSeekTop) / Math.max(1, now - lastSeekT) : 0
    lastSeekTop = top
    lastSeekT = now
    if (!seeking.value && v > SEEK_ENTER) seeking.value = true
    else if (seeking.value && v < SEEK_EXIT) seeking.value = false
    if (!scrollFlagged) {
      scrollFlagged = true
      scrollEl.value?.classList.add('is-scrolling')
    }
    clearTimeout(settleTimer)
    if (settleRaf) cancelAnimationFrame(settleRaf)
    settleRaf = 0
    settleTimer = setTimeout(settleCheck, SETTLE_MS)
    scrollTop.value = top
  })
}

let liveRowIds = new Set() // rows currently rendered in full
let skelRowIds = new Set() // rows currently rendered as placeholders

const editIdx = computed(() => {
  if (!editing.value || editing.value.id === 'new') return -1
  return rows.value.findIndex((r) => r.rel.id === editing.value.id)
})

const bodyH = computed(() => rows.value.length * ROW_H + (editIdx.value >= 0 ? EDITOR_EXPAND : 0))

// Primitive computeds so the window only shifts when the scroll actually
// crosses a row boundary — not on every scrolled pixel.
const startIdx = computed(() => {
  let rel = scrollTop.value - HEAD_OFFSET
  if (editIdx.value >= 0 && rel > editIdx.value * ROW_H + EDITOR_EXPAND) rel -= EDITOR_EXPAND
  return Math.max(0, Math.floor(rel / ROW_H) - OVERSCAN_ROWS)
})
const endIdx = computed(() =>
  Math.min(rows.value.length, startIdx.value + Math.ceil(viewH.value / ROW_H) + OVERSCAN_ROWS * 2)
)

const visibleRows = computed(() => {
  void hydrateTick.value // re-run to hydrate the next batch of placeholders
  const out = []
  const list = rows.value
  const eIdx = editIdx.value
  const seek = seeking.value
  const editId = editing.value?.id
  const first = startIdx.value
  // on-screen rows (past the top overscan) hydrate before the overscan
  const firstOnScreen = first + OVERSCAN_ROWS
  const lastOnScreen = firstOnScreen + Math.ceil(viewH.value / ROW_H)
  const live = new Set()
  const skel = new Set()
  const waiting = [] // placeholders that may hydrate this frame
  for (let i = first; i < endIdx.value; i++) {
    const id = list[i].rel.id
    let isSkel = false
    // A row already showing in full stays full, and the row being edited is
    // never a placeholder. New arrivals become placeholders mid-fling; a row
    // that already is one hydrates within this frame's budget.
    if (!liveRowIds.has(id) && id !== editId) {
      if (seek) isSkel = true
      else if (skelRowIds.has(id)) {
        isSkel = true
        waiting.push(i)
      }
    }
    out.push({
      ...list[i],
      _i: i,
      _y: i * ROW_H + (eIdx >= 0 && i > eIdx ? EDITOR_EXPAND : 0),
      _stagger: Math.min(i - first, 20),
      _skel: isSkel
    })
  }
  if (waiting.length) {
    const onScreen = (i) => i >= firstOnScreen && i <= lastOnScreen
    waiting.sort((x, y) => onScreen(y) - onScreen(x))
    for (const i of waiting.slice(0, HYDRATE_PER_FRAME)) out[i - first]._skel = false
  }
  for (const r of out) (r._skel ? skel : live).add(r.rel.id)
  liveRowIds = live
  skelRowIds = skel
  return out
})

// Placeholders left after this frame's batch: hydrate more next frame.
watch(
  visibleRows,
  (list) => {
    if (seeking.value || hydrateRaf || !list.some((r) => r._skel)) return
    hydrateRaf = requestAnimationFrame(() => {
      hydrateRaf = 0
      hydrateTick.value++
    })
  },
  { flush: 'post' }
)

// Stagger entrance replays when the filter/sort/search changes; rows scrolled
// into view afterwards appear instantly.
const listVersion = ref(0)
const animWindow = ref(true)
let animTimer = setTimeout(() => {
  animWindow.value = false
}, 1100)
watch(
  [query, typeFilter, sortKey, sortDir, dateFilter, marriageFilter, groupSel, groupMode],
  () => {
    listVersion.value++
    animWindow.value = true
    clearTimeout(animTimer)
    animTimer = setTimeout(() => {
      animWindow.value = false
    }, 1100)
  }
)

let ro = null
onMounted(() => {
  const measure = () => {
    viewH.value = scrollEl.value?.clientHeight || 600
  }
  measure()
  ro = new ResizeObserver(measure)
  if (scrollEl.value) ro.observe(scrollEl.value)
})
onBeforeUnmount(() => {
  if (ro) ro.disconnect()
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (settleRaf) cancelAnimationFrame(settleRaf)
  if (hydrateRaf) cancelAnimationFrame(hydrateRaf)
  clearTimeout(settleTimer)
  if (animTimer) clearTimeout(animTimer)
})

// ── Editing ─────────────────────────────────────────────────────────────────
function startAdd() {
  editError.value = ''
  editing.value = {
    id: 'new',
    person_a_id: '',
    person_b_id: '',
    type: 'parent_child',
    formed_year: '',
    ended_year: '',
    status: 'active',
    sentiment: null, // null = inherit the type's feeling (Dynamics lens)
    intensity: null
  }
}
function startEdit(rel) {
  editError.value = ''
  editing.value = {
    id: rel.id,
    person_a_id: rel.person_a_id,
    person_b_id: rel.person_b_id,
    type: rel.type,
    formed_year: rel.formed?.year || '',
    ended_year: rel.ended?.year || '',
    status: rel.status || 'active',
    sentiment: rel.sentiment ?? null,
    intensity: rel.intensity ?? null
  }
}
// Row clicks (RelRow emits): the row body toggles its inline editor; the
// connector pill flips a marriage's status, or opens the editor for other bonds.
function toggleRow(rel) {
  if (editing.value?.id === rel.id) cancelEdit()
  else startEdit(rel)
}
function onPill(row) {
  if (row.rel.type === 'spouse') toggleStatus(row)
  else startEdit(row.rel)
}
function toggleAdd() {
  if (editing.value?.id === 'new') cancelEdit()
  else startAdd()
}
function cancelEdit() {
  editing.value = null
  editError.value = ''
  pickerSide.value = null
}
function swapEditing() {
  const e = editing.value
  if (!e) return
  ;[e.person_a_id, e.person_b_id] = [e.person_b_id, e.person_a_id]
}

// Switching the type resets the status to the new type's default when the
// current one isn't valid for it.
watch(
  () => editing.value?.type,
  (t) => {
    const e = editing.value
    if (!e || !t) return
    const valid = statusesOf(t)
    if (!valid.includes(e.status)) e.status = valid[0] || 'active'
  }
)

const previewSentence = computed(() => {
  const e = editing.value
  if (!e) return ''
  const a = personById.value[e.person_a_id]?.name || tr('relsView.personA')
  const b = personById.value[e.person_b_id]?.name || tr('relsView.personB')
  if (e.type === 'spouse') {
    return e.status === 'divorced'
      ? tr('relsView.preview.divorced', { a, b })
      : tr('relsView.preview.married', { a, b })
  }
  if (e.type === 'adopted') return tr('relsView.preview.adopted', { a, b })
  if (e.type === 'parent_child') return tr('relsView.preview.parent', { a, b })
  const def = defOf(e.type)
  if (!def) return tr('relsView.preview.generic', { a, b })
  if (def.directed) {
    const role = (relRoleLabel(def, 'a') || relTypeLabel(def)).toLowerCase()
    return tr('relsView.preview.directed', { a, b, role })
  }
  return tr('relsView.preview.symmetric', { a, b, type: relTypeLabel(def).toLowerCase() })
})

async function saveEdit() {
  const e = editing.value
  if (!e) return
  if (!e.person_a_id || !e.person_b_id) {
    editError.value = tr('relsView.err.chooseBoth')
    return
  }
  if (e.person_a_id === e.person_b_id) {
    editError.value = tr('relsView.err.self')
    return
  }
  const dup = store.relationships.some(
    (r) =>
      r.id !== e.id &&
      r.type === e.type &&
      ((r.person_a_id === e.person_a_id && r.person_b_id === e.person_b_id) ||
        (r.person_a_id === e.person_b_id && r.person_b_id === e.person_a_id))
  )
  if (dup) {
    editError.value = tr('relsView.err.exists')
    return
  }

  const validStatuses = statusesOf(e.type)
  const payload = {
    person_a_id: e.person_a_id,
    person_b_id: e.person_b_id,
    type: e.type,
    formed: yearDate(e.formed_year),
    ended: yearDate(e.ended_year),
    status: validStatuses.includes(e.status) ? e.status : validStatuses[0] || 'active',
    sentiment: e.sentiment ?? null,
    intensity: e.intensity ?? null
  }
  const res =
    e.id === 'new'
      ? await store.createRelationship(payload)
      : await store.updateRelationship({ id: e.id, ...payload })
  if (!res.success) {
    editError.value = res.error || tr('relsView.err.couldNotSave')
    return
  }
  cancelEdit()
}

// ── Quick row actions ───────────────────────────────────────────────────────
async function removeRel(row) {
  const aName = row.a?.name || tr('relsView.unknown')
  const bName = row.b?.name || tr('relsView.unknown')
  const kind =
    row.rel.type === 'spouse'
      ? tr('relsView.kind.marriage')
      : row.rel.type === 'adopted'
        ? tr('relsView.kind.adoption')
        : row.rel.type === 'parent_child'
          ? tr('relsView.kind.parentChild')
          : (meta(row.rel.type).label || '').toLowerCase()
  const ok = await confirmDialog({
    title: tr('confirm.deleteBond', { kind }),
    message: tr('confirm.deleteBondBetween', { a: aName, b: bName }) + ' ' + tr('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return
  if (editing.value?.id === row.rel.id) cancelEdit()
  const res = await store.deleteRelationship(row.rel.id)
  if (res?.success) undoToast(tr('toasts.deletedBond'), 'relationships:delete')
}
// ── Right-click ──────────────────────────────────────────────────────────────
// One delegated listener: a person cell → the person menu, a row → the
// relationship menu (Edit opens the row's inline editor), anywhere else →
// the view's own verbs. The inline editor keeps the app's fallback menu.
function onViewMenu(e) {
  if (e.defaultPrevented) return
  const el = e.target instanceof Element ? e.target : null
  if (!el || el.closest('.rv-editor')) return
  if (
    el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], a[href]')
  )
    return
  if (String(window.getSelection?.() || '').trim()) return
  const pid = el.closest('.rv-person[data-person-id]')?.dataset.personId
  if (pid) {
    const m = personMenu(pid)
    openContextMenu(e, m.items, m.header)
    return
  }
  const relId = el.closest('[data-rel-id]')?.dataset.relId
  const row = relId && rows.value.find((x) => x.rel.id === relId)
  if (row) {
    const m = relationshipMenu(relId, {
      onEdit: () => startEdit(row.rel),
      extra: [
        !store.readOnly &&
          isDirected(row.rel.type) && {
            label: t('relsView.swapDirection'),
            icon: 'arrow-left-right',
            run: () => swapRel(row)
          }
      ]
    })
    openContextMenu(e, m.items, m.header)
    return
  }
  openContextMenu(e, [
    !store.readOnly && {
      label: t('relsView.addRel'),
      icon: 'plus',
      run: () => {
        if (editing.value?.id !== 'new') startAdd()
      }
    },
    store.caps.customRelTypes && {
      label: t('relsView.manageTypes'),
      icon: 'settings',
      run: () => (typesOpen.value = true)
    },
    { separator: true },
    docsEntry('relationships'),
    docsEntry('rel-types')
  ])
}

async function swapRel(row) {
  await store.updateRelationship({
    id: row.rel.id,
    person_a_id: row.rel.person_b_id,
    person_b_id: row.rel.person_a_id
  })
}
async function setSince(row, val) {
  const y = parseInt(val)
  await store.updateRelationship({ id: row.rel.id, formed: y && y > 0 ? yearDate(y) : null })
}
async function toggleStatus(row) {
  if (row.rel.type !== 'spouse') return
  await store.updateRelationship({
    id: row.rel.id,
    status: row.rel.status === 'divorced' ? 'active' : 'divorced'
  })
}
</script>

<style scoped>
.rv {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background:
    radial-gradient(1200px 600px at 20% -10%, rgba(240, 98, 146, 0.06), transparent 60%), var(--bg);
  min-height: 0;
}

/* ── Toolbar ─────────────────────────────────────────────── */
.rv-toolbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--border);
  background: var(--glass-soft);
  backdrop-filter: blur(10px);
  flex-wrap: wrap;
  z-index: 2;
}
.rv-heading {
  display: flex;
  align-items: center;
  gap: 10px;
}
.rv-title {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.2px;
  color: var(--t1);
}
.rv-count {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--adim);
  padding: 2px 9px;
  border-radius: 20px;
}
.rv-count-of {
  font-weight: 600;
  color: var(--t2);
}
.rv-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

/* ── Filter toggle button + facet panel ──────────────────── */
.rv-filter-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: var(--ctl-md);
  padding: 0 13px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    color 0.18s,
    background 0.18s,
    border-color 0.18s;
}
.rv-filter-btn:hover {
  color: var(--t1);
  background: var(--hover);
}
.rv-filter-btn.active {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.45);
}
.rv-filter-badge {
  min-width: 17px;
  height: 17px;
  padding: 0 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: var(--accent-strong);
  color: var(--on-accent);
  font-size: 11.5px;
  font-weight: 800;
}
.rv-badge-enter-active,
.rv-badge-leave-active {
  transition:
    transform 0.24s cubic-bezier(0.34, 1.5, 0.5, 1),
    opacity 0.2s ease;
}
.rv-badge-enter-from,
.rv-badge-leave-to {
  transform: scale(0);
  opacity: 0;
}

.rv-filters {
  flex: 0 0 auto;
  display: grid;
  grid-template-rows: 0fr;
  background: var(--glass-soft);
  border-bottom: 1px solid transparent;
  transition:
    grid-template-rows 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.34s ease;
  z-index: 2;
}
.rv-filters.open {
  grid-template-rows: 1fr;
  border-bottom-color: var(--border);
}
.rv-filters-inner {
  overflow: hidden;
  min-height: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 22px;
  padding: 0 22px;
  transition: padding 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}
.rv-filters.open .rv-filters-inner {
  padding: 13px 22px;
}
.rv-facet {
  display: flex;
  align-items: center;
  gap: 9px;
}
.rv-facet-groups {
  flex-wrap: wrap;
}
.rv-facet-label {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: var(--t3);
}
.rv-facet-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.rv-fchip {
  --fchip-c: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--elevated);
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
.rv-fchip:hover {
  transform: translateY(-1px);
  color: var(--t1);
}
.rv-fchip.on {
  background: color-mix(in srgb, var(--fchip-c) 16%, transparent);
  border-color: color-mix(in srgb, var(--fchip-c) 50%, transparent);
  color: var(--t1);
}
.rv-fchip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--fchip-c);
  flex-shrink: 0;
}
.rv-fchip-icon {
  color: var(--fchip-c);
}
.m-current {
  --fchip-c: var(--green);
}
.m-ended {
  --fchip-c: var(--pink);
}
.rv-endpoints {
  display: inline-flex;
  padding: 3px;
  gap: 2px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--elevated);
}
.rv-seg {
  display: inline-flex;
  align-items: center;
  height: 24px;
  border: none;
  background: transparent;
  color: var(--t3);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 700;
  padding: 0 10px;
  border-radius: 6px;
  cursor: pointer;
  transition:
    color 0.15s,
    background 0.15s;
}
.rv-seg.on {
  background: var(--accent-strong);
  color: var(--on-accent);
}
.rv-clear {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 20px;
  background: transparent;
  color: var(--t3);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    color 0.15s,
    background 0.15s;
}
.rv-clear:hover {
  color: var(--danger-text);
  background: rgba(var(--danger-rgb), 0.1);
}
.rv-clear-enter-active,
.rv-clear-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.rv-clear-enter-from,
.rv-clear-leave-to {
  opacity: 0;
  transform: translateX(-6px);
}

/* One control height across the toolbar (search, chips, buttons). */
.rv-search {
  width: 220px;
  min-width: 190px;
}
.rv-search .search-field {
  --sf-h: var(--ctl-md);
}
.rv-add-btn {
  gap: 6px;
}

/* Filter chips */
.rv-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.rv-chip {
  --chip-c: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-md);
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.18s,
    color 0.18s,
    border-color 0.18s,
    transform 0.18s;
}
.rv-chip:hover {
  color: var(--t1);
  transform: translateY(-1px);
}
.rv-chip.active {
  background: color-mix(in srgb, var(--chip-c) 15%, transparent);
  border-color: color-mix(in srgb, var(--chip-c) 45%, transparent);
  color: var(--t1);
}
.rv-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--chip-c);
  flex-shrink: 0;
  transition: transform 0.2s;
}
.rv-chip.active .rv-chip-dot {
  transform: scale(1.25);
}
.rv-chip-count {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--t3);
}
.rv-chip.active .rv-chip-count {
  color: var(--chip-c);
}

.rv-chip-issues {
  --chip-c: var(--warning);
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 35%, transparent);
}
.rv-chip-issues:hover {
  color: var(--warning);
}
.rv-chip-issues.active {
  color: var(--warning);
}
.rv-chip-issues .rv-chip-count {
  color: var(--warning);
}
.rv-chip-pop-enter-active {
  transition: all 0.3s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.rv-chip-pop-leave-active {
  transition: all 0.2s ease;
}
.rv-chip-pop-enter-from,
.rv-chip-pop-leave-to {
  opacity: 0;
  transform: scale(0.8);
}

/* ── Editor ──────────────────────────────────────────────── */
.rv-editor {
  background: var(--elevated);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px 16px;
}
.rv-editor-new {
  margin: 14px 22px 0;
  flex: 0 0 auto;
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.2);
}
.rv-editor-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--accent-text);
  margin-bottom: 10px;
}
.rv-editor-grid {
  display: grid;
  grid-template-columns: 1fr auto 1fr 1fr 92px 92px auto;
  gap: 10px;
  align-items: end;
}
.rv-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.rv-field label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--t3);
}
.rv-field select,
.rv-field input {
  height: 34px;
  padding: 0 10px;
  font-size: 13px;
  background: var(--surface);
}
.rv-field select {
  padding-right: 28px;
}
.rv-field-sm {
  max-width: 130px;
}
.rv-field-picker {
  position: relative;
}

.rv-pick-btn {
  width: 100%;
  text-align: left;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: border-color 0.15s;
}

.rv-pick-btn:hover {
  border-color: var(--accent);
}

.rv-picker-pop {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  min-width: 240px;
  z-index: 40;
}

.rv-swap-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  width: 34px;
  padding: 0;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--t2);
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s,
    transform 0.25s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.rv-swap-btn:hover {
  color: var(--accent-text);
  border-color: var(--accent);
  transform: rotate(180deg);
}
.rv-editor-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}
.rv-editor-preview {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-style: italic;
  color: var(--t2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-left: 10px;
  border-left: 3px solid var(--rel-c, var(--accent));
}
.rv-editor-error {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--danger-text);
  background: rgba(var(--danger-rgb), 0.12);
  padding: 4px 10px;
  border-radius: 8px;
  white-space: nowrap;
}
.rv-fade-enter-active,
.rv-fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.rv-fade-enter-from,
.rv-fade-leave-to {
  opacity: 0;
  transform: translateY(3px);
}

/* New-relationship editor expand/collapse */
.rv-expand-enter-active {
  transition:
    max-height 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.28s ease,
    margin 0.28s ease;
  overflow: hidden;
}
.rv-expand-leave-active {
  transition:
    max-height 0.22s ease,
    opacity 0.18s ease,
    margin 0.18s ease;
  overflow: hidden;
}
.rv-expand-enter-from,
.rv-expand-leave-to {
  max-height: 0;
  opacity: 0;
  margin-top: 0;
  margin-bottom: 0;
}
.rv-expand-enter-to,
.rv-expand-leave-from {
  max-height: 260px;
  opacity: 1;
}

/* ── Table ───────────────────────────────────────────────── */
.rv-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
  padding: 16px 22px 26px;
  /* A scroller with a transparent background isn't composited (Chrome keeps
     LCD text), so every scrolled pixel repainted and re-layerized the table on
     the main thread (~2 ms a frame). This hint scrolls it on the compositor. */
  will-change: scroll-position;
}
.rv-table {
  --grid: minmax(175px, 1.3fr) minmax(165px, 1fr) minmax(175px, 1.3fr) 76px 120px;
  min-width: 740px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  /* clip (not hidden) — hidden would turn the card into the sticky header's
     scroll container and the header would never pin to the view edge */
  overflow: clip;
  box-shadow: 0 2px 14px rgba(0, 0, 0, 0.14);
}

.rv-head {
  display: grid;
  grid-template-columns: var(--grid);
  align-items: center;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  position: sticky;
  top: 0;
  z-index: 3;
}
.rv-th {
  display: flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  font-family: var(--font);
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  color: var(--t3);
  text-align: left;
  padding: 11px 14px;
  cursor: pointer;
  transition: color 0.15s;
}
.rv-th:hover {
  color: var(--t1);
}
.rv-th-center {
  justify-content: center;
}
.rv-th-plain {
  cursor: default;
}
.rv-sort-arrow {
  transition:
    transform 0.25s cubic-bezier(0.34, 1.4, 0.5, 1),
    opacity 0.2s;
}
.rv-sort-arrow.hidden {
  opacity: 0;
}
.rv-th:hover .rv-sort-arrow.hidden {
  opacity: 0.35;
}
.rv-sort-arrow.asc {
  opacity: 1;
  color: var(--accent-text);
}
.rv-sort-arrow.desc {
  opacity: 1;
  color: var(--accent-text);
  transform: rotate(180deg);
}

/* ── Rows (virtualized: absolutely positioned within a fixed-height body) ── */
.rv-body {
  position: relative;
}

.rv-rowwrap.expanded .rv-editor {
  margin: 0 14px 12px;
  height: 128px;
}
/* Scroll-seek placeholder: what a row entering mid-fling shows until the
   scroll slows (static — no shimmer, it only lives for a moment) */
.rv-skel-row {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 57px;
  display: grid;
  grid-template-columns: var(--grid);
  align-items: center;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  contain: strict;
}
.rv-skel-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  min-width: 0;
}
.rv-skel-mid {
  justify-content: center;
}
.rv-skel-dot,
.rv-skel-bar,
.rv-skel-pill {
  flex-shrink: 0;
  background: color-mix(in srgb, var(--t3) 20%, transparent);
}
.rv-skel-dot {
  width: 32px;
  height: 32px;
  border-radius: 50%;
}
.rv-skel-bar {
  width: 55%;
  max-width: 130px;
  height: 10px;
  border-radius: 5px;
}
.rv-skel-pill {
  width: 64px;
  height: 14px;
  border-radius: 7px;
}
:root[data-theme='ink'] .rv-skel-row {
  background: transparent;
  border-bottom-color: rgba(48, 36, 20, 0.1);
}
/* rows ignore the pointer while the list scrolls (set by onScroll) */
.rv-scroll.is-scrolling .rv-body {
  pointer-events: none;
}

/* ── Empty state ─────────────────────────────────────────── */
.rv-empty {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  color: var(--t2);
}
.rv-empty-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--t3);
}
.rv-empty-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.rv-empty-text {
  font-size: 13px;
  max-width: 300px;
}
.rv-empty .btn {
  margin-top: 8px;
}

/* ── 水墨 ink theme ───────────────────────────────────────────────────────
   The table is a mounted handscroll of bonds: rows on paper, each bond a
   brush stroke in its pigment with the type's character stamped on its pill;
   romantic bonds are the red thread of fate (红线), knotted — or cut. */
:root[data-theme='ink'] .rv {
  background: transparent;
}
:root[data-theme='ink'] .rv-toolbar {
  background: color-mix(in srgb, var(--surface) 72%, transparent);
  backdrop-filter: none;
  border-bottom-color: transparent;
  box-shadow: 0 1px 0 rgba(48, 36, 20, 0.14);
}
:root[data-theme='ink'] .rv-title {
  position: relative;
  font-family: var(--font-brush);
  font-size: 25px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
:root[data-theme='ink'] .rv-title::after {
  content: '';
  position: absolute;
  left: -3%;
  right: -6%;
  bottom: -5px;
  height: 7px;
  background-color: var(--accent);
  opacity: 0.75;
  -webkit-mask: var(--ink-underline) center / 100% 100% no-repeat;
  mask: var(--ink-underline) center / 100% 100% no-repeat;
  animation: rv-ink-write 0.9s 0.15s var(--ease-out) backwards;
}
@keyframes rv-ink-write {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
:root[data-theme='ink'] .rv-count {
  background: transparent;
  box-shadow: inset 0 0 0 1px rgba(179, 53, 42, 0.6);
  border-radius: 2px 3px 2px 4px;
  font-family: var(--font-ink-label);
  padding: 0 7px;
}
:root[data-theme='ink'] .rv-search :deep(.sf-input),
:root[data-theme='ink'] .rv-filter-btn,
:root[data-theme='ink'] .rv-chip,
:root[data-theme='ink'] .rv-fchip,
:root[data-theme='ink'] .rv-clear {
  border-radius: 3px 5px 4px 6px / 5px 3px 6px 4px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .rv-search :deep(.sf-input) {
  background: rgba(255, 251, 240, 0.55);
  border-color: rgba(48, 36, 20, 0.2);
}
:root[data-theme='ink'] .rv-search :deep(.sf-input:focus) {
  border-color: rgba(179, 53, 42, 0.55);
  box-shadow: 0 0 0 3px rgba(179, 53, 42, 0.1);
}
:root[data-theme='ink'] .rv-filter-btn,
:root[data-theme='ink'] .rv-chip {
  background:
    radial-gradient(closest-side, rgba(40, 30, 18, 0.1), transparent) center / 0% 0% no-repeat,
    color-mix(in srgb, var(--surface) 70%, transparent);
  transition:
    background-size 0.5s var(--ease-out),
    color 0.18s,
    border-color 0.18s,
    transform 0.18s;
}
:root[data-theme='ink'] .rv-filter-btn:hover,
:root[data-theme='ink'] .rv-chip:hover {
  background-size:
    220% 220%,
    auto;
}
:root[data-theme='ink'] .rv-chip.active {
  background-color: color-mix(in srgb, var(--chip-c) 10%, var(--surface));
}
/* chip dots become little ink dabs */
:root[data-theme='ink'] .rv-chip-dot,
:root[data-theme='ink'] .rv-fchip-dot {
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .rv-filter-badge {
  border-radius: 2px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .rv-filters {
  background: color-mix(in srgb, var(--surface) 60%, transparent);
}
:root[data-theme='ink'] .rv-seg.on {
  background: var(--accent-strong);
  color: var(--on-accent);
}

/* the table is mounted on silk */
:root[data-theme='ink'] .rv-scroll {
  padding: 22px 30px 34px;
}
:root[data-theme='ink'] .rv-table {
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  border-color: var(--ink-mount-line);
  border-radius: 2px;
  box-shadow:
    0 0 0 4px var(--ink-silk),
    0 0 0 5px rgba(58, 42, 22, 0.2),
    0 12px 30px rgba(60, 40, 15, 0.14);
}
:root[data-theme='ink'] .rv-head {
  background: color-mix(in srgb, var(--ink-silk) 45%, var(--surface));
  border-bottom-color: rgba(48, 36, 20, 0.25);
}
:root[data-theme='ink'] .rv-th {
  font-family: var(--font-ink-label);
  font-size: 12.5px;
  font-weight: 600;
  font-variant: small-caps;
  text-transform: lowercase;
  letter-spacing: 0.14em;
  color: var(--t2);
}
/* editors: a sheet of paper laid on the scroll */
:root[data-theme='ink'] .rv-editor {
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  border-color: var(--ink-mount-line);
}
:root[data-theme='ink'] .rv-editor-label {
  font-family: var(--font-brush);
  font-size: 17px;
  font-weight: 400;
  text-transform: none;
  letter-spacing: 0.02em;
  color: var(--t1);
}

/* empty state: the ensō, drawn in */
:root[data-theme='ink'] .rv-empty-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 110px;
  height: 110px;
  color: var(--t2);
}
:root[data-theme='ink'] .rv-empty-icon .ui-icon {
  width: 34px;
  height: 34px;
}
:root[data-theme='ink'] .rv-empty-icon::before {
  content: '';
  position: absolute;
  inset: 0;
  background-color: var(--ink-black);
  opacity: 0.8;
  -webkit-mask: var(--ink-enso) center / contain no-repeat;
  mask: var(--ink-enso) center / contain no-repeat;
  animation: ink-enso-draw 1.4s var(--ease-out) both;
}
:root[data-theme='ink'] .rv-empty-title {
  font-family: var(--font-brush);
  font-size: 22px;
  font-weight: 400;
}
</style>
