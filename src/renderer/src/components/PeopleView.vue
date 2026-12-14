<template>
  <div
    class="people-view"
    role="region"
    :aria-label="t('rail.directory')"
    @contextmenu="onContextMenu"
  >
    <!-- Toolbar -->
    <div class="pv-toolbar">
      <div class="pv-heading">
        <span class="pv-title">{{ t('rail.directory') }}</span>
        <!-- Narrowed by search/filters: "123 / 2400", so the roster size stays in view -->
        <span
          v-if="displayed.length !== store.persons.length"
          class="pv-count"
          :title="
            t('directory.toolbar.countOf', { n: displayed.length, total: store.persons.length })
          "
          >{{ displayed.length
          }}<span class="pv-count-of"> / {{ store.persons.length }}</span></span
        >
        <span v-else class="pv-count">{{ displayed.length }}</span>
      </div>

      <div class="pv-controls">
        <ViewModeSwitch />
        <!-- Card styles only apply to the card-based modes -->
        <Transition name="pv-stylepick">
          <CardStylePicker v-if="isCardMode" />
        </Transition>

        <div class="pv-search">
          <SearchField
            ref="searchRef"
            v-model="query"
            aria-keyshortcuts="/"
            :placeholder="t('directory.toolbar.search')"
          />
        </div>

        <!-- The Sheet sorts by its own column headers; the Handscroll is
             always chronological -->
        <Transition name="pv-stylepick">
          <div
            v-if="!OWN_ORDER.has(store.viewMode)"
            class="pv-sort"
            role="group"
            :aria-label="t('a11y.people.sortBy')"
          >
            <div class="pv-sort-track">
              <div
                class="pv-sort-thumb"
                :style="{ transform: `translateX(${sortIndex * 100}%)` }"
              ></div>
            </div>
            <button
              v-for="opt in sortOptions"
              :key="opt.id"
              type="button"
              class="pv-sort-opt"
              :class="{ active: sortBy === opt.id }"
              :aria-pressed="sortBy === opt.id"
              @click="sortBy = opt.id"
            >
              {{ t(opt.labelKey) }}
            </button>
          </div>
        </Transition>

        <button
          type="button"
          class="pv-filter-btn"
          :class="{ active: filtersOpen || activeFilterCount > 0 }"
          aria-controls="pv-filters-panel"
          :aria-expanded="filtersOpen"
          @click="filtersOpen = !filtersOpen"
        >
          <UiIcon name="sliders-horizontal" :size="16" />
          {{ t('directory.toolbar.filters') }}
          <Transition name="pv-badge">
            <span v-if="activeFilterCount" class="pv-filter-badge">{{ activeFilterCount }}</span>
          </Transition>
        </button>
      </div>
    </div>

    <!-- Facet panel: slides open, grouped chip rows over the live roster -->
    <div id="pv-filters-panel" class="pv-filters" :class="{ open: filtersOpen }">
      <div class="pv-filters-inner">
        <div class="pv-facet">
          <span id="pv-fl-life" class="pv-facet-label">{{ t('directory.filters.life') }}</span>
          <div class="pv-chips" role="group" aria-labelledby="pv-fl-life">
            <button
              type="button"
              :aria-pressed="lifeFilter === 'all'"
              class="pv-chip"
              :class="{ on: lifeFilter === 'all' }"
              @click="lifeFilter = 'all'"
            >
              {{ t('directory.filters.all') }}
            </button>
            <button
              type="button"
              :aria-pressed="lifeFilter === 'living'"
              class="pv-chip life-living"
              :class="{ on: lifeFilter === 'living' }"
              @click="lifeFilter = lifeFilter === 'living' ? 'all' : 'living'"
            >
              <span class="pv-chip-dot"></span>{{ t('directory.filters.living') }}
              <span class="pv-chip-n">{{ lifeCounts.living }}</span>
            </button>
            <button
              type="button"
              :aria-pressed="lifeFilter === 'deceased'"
              class="pv-chip life-deceased"
              :class="{ on: lifeFilter === 'deceased' }"
              @click="lifeFilter = lifeFilter === 'deceased' ? 'all' : 'deceased'"
            >
              <span class="pv-chip-dot"></span>{{ t('directory.filters.remembered') }}
              <span class="pv-chip-n">{{ lifeCounts.deceased }}</span>
            </button>
          </div>
        </div>

        <div v-if="genderOptions.length > 1" class="pv-facet">
          <span id="pv-fl-gender" class="pv-facet-label">{{ t('directory.filters.gender') }}</span>
          <div class="pv-chips" role="group" aria-labelledby="pv-fl-gender">
            <button
              v-for="g in genderOptions"
              :key="g.key"
              type="button"
              :aria-pressed="genderSel.has(g.key)"
              class="pv-chip"
              :class="{ on: genderSel.has(g.key) }"
              :style="{ '--chip-c': g.color }"
              @click="toggleSet(genderSel, g.key)"
            >
              <UiIcon :name="g.icon" :size="14" :style="{ color: g.color }" />
              {{ g.label }}
              <span class="pv-chip-n">{{ g.count }}</span>
            </button>
          </div>
        </div>

        <div class="pv-facet">
          <span id="pv-fl-ties" class="pv-facet-label">{{ t('directory.filters.ties') }}</span>
          <div class="pv-chips" role="group" aria-labelledby="pv-fl-ties">
            <button
              type="button"
              :aria-pressed="connFilter === 'all'"
              class="pv-chip"
              :class="{ on: connFilter === 'all' }"
              @click="connFilter = 'all'"
            >
              {{ t('directory.filters.everyone') }}
            </button>
            <button
              type="button"
              :aria-pressed="connFilter === 'connected'"
              class="pv-chip"
              :class="{ on: connFilter === 'connected' }"
              @click="connFilter = connFilter === 'connected' ? 'all' : 'connected'"
            >
              <UiIcon name="link" :size="14" />
              {{ t('directory.filters.connected') }}
            </button>
            <button
              type="button"
              :aria-pressed="connFilter === 'isolated'"
              class="pv-chip"
              :class="{ on: connFilter === 'isolated' }"
              @click="connFilter = connFilter === 'isolated' ? 'all' : 'isolated'"
            >
              <UiIcon name="unlink" :size="14" />
              {{ t('directory.filters.unlinked') }}
            </button>
          </div>
        </div>

        <!-- Groups, sectioned by tag type once any tag has one; a type's name selects
             all of its tags at once. -->
        <div v-if="store.caps.tags && tagOptions.length" class="pv-facet pv-facet-tags">
          <span id="pv-fl-groups" class="pv-facet-label">{{ t('rail.groups') }}</span>
          <div class="pv-tag-groups" role="group" aria-labelledby="pv-fl-groups">
            <div v-for="g in tagGroups" :key="g.type" class="pv-tag-group">
              <button
                v-if="g.type"
                type="button"
                class="pv-type"
                :class="{ on: g.allOn }"
                :aria-pressed="g.allOn"
                :title="t('directory.filters.typeToggle', { type: g.type })"
                @click="toggleType(g)"
              >
                {{ g.type }}
              </button>
              <span v-else-if="tagGroups.length > 1" class="pv-type pv-type-none">{{
                t('directory.filters.noType')
              }}</span>
              <div class="pv-chips">
                <button
                  v-for="tg in g.tags"
                  :key="tg.id"
                  type="button"
                  :aria-pressed="tagSel.has(tg.id)"
                  class="pv-chip"
                  :class="{ on: tagSel.has(tg.id) }"
                  :style="{ '--chip-c': tg.color }"
                  @click="toggleSet(tagSel, tg.id)"
                >
                  <span class="pv-chip-dot" :style="{ background: tg.color }"></span>
                  <UiIcon v-if="tg.icon" class="pv-chip-icon" :name="tg.icon" :size="14" />
                  {{ defaultNameLabel(tg.label) }}
                  <SmartTagMark v-if="tg.smart" :tag="tg.tag" :size="11" />
                  <span class="pv-chip-n">{{ tg.count }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <TraitFilters v-model="traitFilters" />

        <Transition name="pv-clear">
          <button v-if="activeFilterCount" type="button" class="pv-clear" @click="clearFilters">
            <UiIcon name="x" :size="14" />
            {{
              t(
                activeFilterCount > 1
                  ? 'directory.filters.clearOther'
                  : 'directory.filters.clearOne',
                { n: activeFilterCount }
              )
            }}
          </button>
        </Transition>
      </div>
    </div>

    <!-- Scrollable grid. Native vertical scroll (smooth, real scrollbar) plus
         grab-and-drag navigation; only the rows near the viewport exist in the
         DOM. Every card sits at its OWN absolute spot in the full-height sizer
         (top/left, no transforms, no promoted layer), so crossing a row only
         paints the row that enters — shifting one shared block instead moved
         every card inside it and repainted the whole screen per row. Kept
         mounted (v-show) while a stage mode is active so its ResizeObserver +
         scroll state survive mode switches. -->
    <div
      v-show="store.viewMode === 'grid'"
      ref="scrollEl"
      class="pv-scroll"
      :class="{ dragging }"
      @scroll.passive="onScroll"
      @pointerdown="onPointerDown"
    >
      <div v-if="displayed.length === 0" class="pv-empty">
        <div class="pv-empty-icon">
          <UiIcon :name="store.persons.length ? 'search' : 'users'" :size="44" :stroke="1.5" />
        </div>
        <div class="pv-empty-title">
          {{
            store.persons.length ? t('directory.empty.noMatches') : t('directory.empty.noPeople')
          }}
        </div>
        <div class="pv-empty-text">
          {{
            store.persons.length
              ? t('directory.empty.noMatchesHint')
              : t('directory.empty.noPeopleHint')
          }}
        </div>
      </div>

      <div v-else class="pv-sizer" :style="{ height: totalHeight + 'px' }">
        <div
          :key="listVersion"
          class="pv-grid"
          role="list"
          :aria-label="t('rail.directory')"
          :style="gridStyle"
        >
          <div
            v-for="c in visibleCards"
            :key="c.p.id"
            class="pv-cell"
            :class="{ 'pv-fresh': c.fresh }"
            :data-person-id="c.p.id"
            :style="{ left: c.x + 'px', top: c.y + 'px' }"
            role="listitem"
            :aria-setsize="displayed.length"
            :aria-posinset="c.i + 1"
          >
            <!-- Scroll-seek placeholder: a card entering during a fast fling is a
                 handful of static boxes (plus the name, so the fling still reads);
                 the real card replaces it a row per frame once scrolling slows. -->
            <div v-if="c.skel" class="pv-skel" :class="'g-' + (c.p.gender || 'other')">
              <div class="pv-skel-banner"></div>
              <div class="pv-skel-avatar"></div>
              <div class="pv-skel-name">{{ c.p.name || t('directory.card.unnamed') }}</div>
              <div class="pv-skel-line"></div>
              <div class="pv-skel-line pv-skel-short"></div>
            </div>
            <PersonCard
              v-else
              :person="c.p"
              :selected="store.selectedPersonId === c.p.id"
              :kin="stats(c.p.id).kin"
              :children="stats(c.p.id).children"
              :ref-year="refYear"
              :tags="store.tagsOf.get(c.p.id) || NO_TAGS"
              :card-style="store.cardStyle"
              :entering="animWindow"
              :stagger="c.stagger"
              @select="onCardClick"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 3D card stages (carousel / flow / hand / deck) — windowed rendering,
         shared drag/momentum physics; see people/CardStage.vue. -->
    <CardStage
      v-if="isStageMode"
      :mode="store.viewMode"
      :persons="displayed"
      :stats-of="stats"
      :ref-year="refYear"
    />

    <!-- Non-card mediums -->
    <HiveView v-if="store.viewMode === 'hive'" :persons="displayed" :ref-year="refYear" />
    <ReelView
      v-if="store.viewMode === 'reel'"
      :persons="displayed"
      :stats-of="stats"
      :ref-year="refYear"
    />

    <!-- Sheet: an editable spreadsheet over every trait (animates its own
         entrance — no leave transition, so it never shares the column with
         the next medium mid-swap) -->
    <SheetView
      v-if="store.viewMode === 'sheet'"
      :persons="displayed"
      :stats-of="stats"
      :ref-year="refYear"
    />

    <!-- Showcase mediums: each draws the same filtered, sorted roster its own
         way (see the showcase gallery in ViewModeSwitch). One mounts at a time. -->
    <Transition name="pv-medium" mode="out-in">
      <component
        :is="showcaseView"
        v-if="showcaseView"
        :key="store.viewMode"
        :persons="displayed"
        :stats-of="stats"
        :ref-year="refYear"
      />
    </Transition>
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useMainStore } from '../store/index.js'
import { useI18n } from '../i18n'
import { genderLabel, defaultNameLabel } from '../lib/dataLabels'
import PersonCard from './people/PersonCard.vue'
import CardStylePicker from './people/CardStylePicker.vue'
import ViewModeSwitch from './people/ViewModeSwitch.vue'
import TraitFilters from './people/TraitFilters.vue'
import { activeCount as traitFilterCount, applyTraitFilters } from './people/traitFilters'
import CardStage from './people/CardStage.vue'
import HiveView from './people/HiveView.vue'
import ReelView from './people/ReelView.vue'
import SheetView from './people/SheetView.vue'
import RosterView from './people/RosterView.vue'
import CodexView from './people/CodexView.vue'
import BoardView from './people/BoardView.vue'
import ElementsView from './people/ElementsView.vue'
import RanksView from './people/RanksView.vue'
import BubblesView from './people/BubblesView.vue'
import HandscrollView from './people/HandscrollView.vue'
import UiIcon from './ui/UiIcon.js'
import SearchField from './ui/SearchField.vue'
import { useVirtualGrid } from './people/useVirtualGrid.js'
import { useDragScroll } from './people/useDragScroll.js'
import { useSlashSearch } from './people/useSlashSearch.js'
import { ageOf, pickHydration, CARD_W, CARD_H, GAP, PAD, ROW_H } from './people/peopleLayout.js'
import { nameCollator } from './people/personSearch'
import SmartTagMark from './smartTags/SmartTagMark.vue'
import { openContextMenu } from '../lib/contextMenu'
import { personMenu, docsEntry } from '../lib/menus'

const store = useMainStore()
const { t } = useI18n()

const refYear = computed(() => store.currentDate?.year ?? new Date().getFullYear())

// Which family of renderer the current view mode belongs to: the card modes
// (grid + 3D stages) show PersonCards and the style picker; the non-card
// mediums (hive / reel) draw people their own way.
const isStageMode = computed(() => ['wheel', 'flow', 'fan', 'deck'].includes(store.viewMode))
const isCardMode = computed(() => store.viewMode === 'grid' || isStageMode.value)
const SHOWCASE_VIEWS = {
  roster: RosterView,
  codex: CodexView,
  board: BoardView,
  elements: ElementsView,
  ranks: RanksView,
  bubbles: BubblesView,
  handscroll: HandscrollView
}
const showcaseView = computed(() => SHOWCASE_VIEWS[store.viewMode] || null)
// Mediums that order people themselves (the A–Z/Year/Age pill hides).
const OWN_ORDER = new Set(['sheet', 'handscroll'])

const query = ref('')
const searchRef = ref(null)
// "/" focuses the search — except in the Sheet, whose grid owns the keyboard.
useSlashSearch(searchRef, () => store.viewMode !== 'sheet')
const sortBy = ref('name')
const sortOptions = [
  { id: 'name', labelKey: 'directory.sort.name' },
  { id: 'birth', labelKey: 'directory.sort.year' },
  { id: 'age', labelKey: 'directory.sort.age' }
]

// ── Filters ───────────────────────────────────────────────────────────────
// A tucked-away panel of live facets over the roster: life status, gender,
// how connected a person is, and (outside Simple mode) group membership.
// Every facet reads counts off the current data so empty options never show.
const filtersOpen = ref(false)
const lifeFilter = ref('all') // 'all' | 'living' | 'deceased'
const connFilter = ref('all') // 'all' | 'connected' | 'isolated'
const genderSel = ref(new Set())
const tagSel = ref(new Set())
const traitFilters = ref([]) // TraitFilter[] — see people/traitFilters.ts

const isDeceased = (p) => !!(p.death && (p.death.year != null || p.death.precision))

const genderKey = (p) => (p.gender || '').trim().toLowerCase()
function genderMeta(k) {
  if (k === 'male') {
    return { label: genderLabel('male'), color: store.graphSettings.maleColor, icon: 'mars' }
  }
  if (k === 'female') {
    return { label: genderLabel('female'), color: store.graphSettings.femaleColor, icon: 'venus' }
  }
  if (k === '') {
    return {
      label: t('directory.filters.unknown'),
      color: store.graphSettings.unknownColor,
      icon: 'circle-help'
    }
  }
  return {
    label: k[0].toUpperCase() + k.slice(1),
    color: store.graphSettings.unknownColor,
    icon: 'non-binary'
  }
}
// Distinct genders present, ordered male → female → others → unknown, each with a count.
const genderOptions = computed(() => {
  const counts = new Map()
  for (const p of store.persons) {
    const k = genderKey(p)
    counts.set(k, (counts.get(k) || 0) + 1)
  }
  const order = (k) => (k === 'male' ? 0 : k === 'female' ? 1 : k === '' ? 3 : 2)
  return [...counts.entries()]
    .map(([k, count]) => ({ key: k, count, ...genderMeta(k) }))
    .sort((a, b) => order(a.key) - order(b.key) || a.label.localeCompare(b.label))
})

// Group (tag) facets — only those with at least one person, busiest first.
const tagOptions = computed(() => {
  const personIds = new Set(store.persons.map((p) => p.id))
  return store.tags
    .map((t) => {
      const members = store.membersOf.get(t.id) || []
      const count = members.reduce((n, id) => n + (personIds.has(id) ? 1 : 0), 0)
      return {
        id: t.id,
        label: t.label,
        type: (t.type || '').trim(),
        color: t.color || 'var(--accent)',
        icon: t.icon,
        smart: t.source === 'derived',
        tag: t,
        count
      }
    })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
})

// The same chips sectioned by tag type: typed sections A–Z, untyped last. With
// no types in use there is one header-less section — the facet looks as before.
const tagGroups = computed(() => {
  const by = new Map()
  for (const tg of tagOptions.value) {
    if (!by.has(tg.type)) by.set(tg.type, [])
    by.get(tg.type).push(tg)
  }
  return [...by.entries()]
    .sort(([a], [b]) =>
      a === b
        ? 0
        : a === ''
          ? 1
          : b === ''
            ? -1
            : a.localeCompare(b, undefined, { sensitivity: 'base' })
    )
    .map(([type, tags]) => ({ type, tags, allOn: tags.every((tg) => tagSel.value.has(tg.id)) }))
})

function toggleType(g) {
  const next = new Set(tagSel.value)
  for (const tg of g.tags) g.allOn ? next.delete(tg.id) : next.add(tg.id)
  tagSel.value = next
}

const lifeCounts = computed(() => {
  let living = 0
  let deceased = 0
  for (const p of store.persons) isDeceased(p) ? deceased++ : living++
  return { living, deceased }
})

function toggleSet(setRef, value) {
  const next = new Set(setRef.value)
  next.has(value) ? next.delete(value) : next.add(value)
  setRef.value = next
}

const activeFilterCount = computed(
  () =>
    (lifeFilter.value !== 'all' ? 1 : 0) +
    (connFilter.value !== 'all' ? 1 : 0) +
    genderSel.value.size +
    tagSel.value.size +
    traitFilterCount(traitFilters.value)
)

function clearFilters() {
  lifeFilter.value = 'all'
  connFilter.value = 'all'
  genderSel.value = new Set()
  tagSel.value = new Set()
  traitFilters.value = []
}
const sortIndex = computed(() =>
  Math.max(
    0,
    sortOptions.findIndex((o) => o.id === sortBy.value)
  )
)

// Relations/children counts, computed once per data change and looked up by id.
const statsMap = computed(() => {
  const m = {}
  store.persons.forEach((p) => {
    m[p.id] = { kin: 0, children: 0 }
  })
  store.relationships.forEach((r) => {
    if (m[r.person_a_id]) {
      m[r.person_a_id].kin++
      // Children = vertical edges where this person is the parent side.
      if (store.relTypeRoles.get(r.type) === 'vertical') m[r.person_a_id].children++
    }
    if (m[r.person_b_id]) m[r.person_b_id].kin++
  })
  return m
})
function stats(id) {
  return statsMap.value[id] || { kin: 0, children: 0 }
}

// The roster in the chosen order — sorted once per data/sort change, so typing
// in the search box or toggling a facet only FILTERS (order is kept by filter).
// Sort keys are computed once per person and names compare through one shared
// Intl.Collator (localeCompare with options built a collator per comparison:
// ~150 ms per keystroke at 2–3k people).
const sortedPersons = computed(() => {
  const persons = store.persons
  const mode = sortBy.value
  const ry = refYear.value
  const keyed = persons.map((p) => ({
    p,
    k: mode === 'birth' ? (p.birth?.year ?? Infinity) : mode === 'age' ? (ageOf(p, ry) ?? -1) : 0
  }))
  const byName = (a, b) => nameCollator.compare(a.p.name || '', b.p.name || '')
  if (mode === 'birth') keyed.sort((a, b) => a.k - b.k || byName(a, b))
  else if (mode === 'age') keyed.sort((a, b) => b.k - a.k || byName(a, b))
  else keyed.sort(byName)
  return keyed.map((x) => x.p)
})

// Lower-cased search text per person (name · occupation · location), built once
// per data change instead of three toLowerCase() calls per person per keystroke.
const searchText = computed(() => {
  const m = new Map()
  for (const p of store.persons) {
    const text = [p.name || '', p.occupation || '', p.location || ''].join('\u0001')
    m.set(p.id, text.toLowerCase())
  }
  return m
})

const displayed = computed(() => {
  const q = query.value.trim().toLowerCase()
  let list = sortedPersons.value
  if (q) {
    const text = searchText.value
    list = list.filter((p) => (text.get(p.id) || '').includes(q))
  }
  if (lifeFilter.value !== 'all') {
    const wantDead = lifeFilter.value === 'deceased'
    list = list.filter((p) => isDeceased(p) === wantDead)
  }
  if (genderSel.value.size) {
    list = list.filter((p) => genderSel.value.has(genderKey(p)))
  }
  if (connFilter.value !== 'all') {
    const wantConnected = connFilter.value === 'connected'
    list = list.filter((p) => stats(p.id).kin > 0 === wantConnected)
  }
  if (tagSel.value.size) {
    list = list.filter((p) => {
      const tags = store.tagsOf.get(p.id)
      return tags ? tags.some((t) => tagSel.value.has(t.id)) : false
    })
  }
  return applyTraitFilters(list, traitFilters.value, store.fieldValuesOf)
})

// ── Virtualization ──────────────────────────────────────────────────────────
const scrollEl = ref(null)
const { cols, totalHeight, win, seeking, viewRows, gridLeft, onScroll, remeasure, scrollToTop } =
  useVirtualGrid(scrollEl, () => displayed.value.length)
const { dragging, onPointerDown, wasDragged } = useDragScroll(scrollEl)

// One shared empty list, so an untagged card's `tags` prop is the same object on
// every render (a fresh `[]` each time re-rendered that card on every update).
const NO_TAGS = Object.freeze([])

const gridStyle = computed(() => {
  const gs = store.graphSettings
  return {
    '--card-w': CARD_W + 'px',
    '--card-h': CARD_H + 'px',
    '--gap': GAP + 'px',
    '--pad': PAD + 'px',
    // The shared palette's gender colours tint the scroll-seek placeholders.
    '--skel-male': gs.maleColor || 'var(--accent)',
    '--skel-female': gs.femaleColor || 'var(--accent)',
    '--skel-other': gs.unknownColor || 'var(--accent)'
  }
})

// ── Scroll seek: skeleton placeholders during fast flings ───────────────────
// `skel` holds the ids currently drawn as placeholders. Cards that ENTER the
// window while the grid is seeking (a fast fling / scrollbar drag) join it; cards
// already mounted stay real. Once the fling slows or settles, placeholders are
// upgraded a row per frame, on-screen rows first (pickHydration), so the stop
// never mounts a whole screen of cards in one frame.
const skel = shallowRef(new Set())
// Ids upgraded from a placeholder since the window last moved: their cell plays
// a short fade so the swap doesn't snap. Plain Set — read during the render that
// follows each skel change.
let fresh = new Set()
watch(
  () => [win.value.startIndex, win.value.endIndex],
  ([s, e], [ps, pe]) => {
    fresh = new Set()
    const list = displayed.value
    let next = null
    if (seeking.value) {
      for (let i = s; i < e; i++) {
        if (i >= ps && i < pe) continue
        const id = list[i]?.id
        if (id && !skel.value.has(id)) (next ||= new Set(skel.value)).add(id)
      }
    }
    // Forget placeholders that scrolled out of the window.
    if (skel.value.size) {
      const inWin = new Set()
      for (let i = s; i < e; i++) if (list[i]) inWin.add(list[i].id)
      for (const id of next || skel.value)
        if (!inWin.has(id)) (next ||= new Set(skel.value)).delete(id)
    }
    if (next) skel.value = next
  }
)
let hydrateRaf = 0
function hydrateFrame() {
  hydrateRaf = 0
  if (seeking.value || !skel.value.size) return
  const list = displayed.value
  const { startIndex, endIndex } = win.value
  const entries = []
  for (let i = startIndex; i < endIndex; i++) {
    if (list[i] && skel.value.has(list[i].id)) entries.push({ id: list[i].id, i })
  }
  if (!entries.length) {
    skel.value = new Set()
    return
  }
  const c = cols.value
  const ids = pickHydration(entries, viewRows.value.first * c, viewRows.value.last * c, c)
  const next = new Set(skel.value)
  for (const id of ids) {
    next.delete(id)
    fresh.add(id)
  }
  skel.value = next
  if (next.size) hydrateRaf = requestAnimationFrame(hydrateFrame)
}
watch(seeking, (on) => {
  if (hydrateRaf) cancelAnimationFrame(hydrateRaf)
  hydrateRaf = on ? 0 : requestAnimationFrame(hydrateFrame)
})
// A new result set starts fully real.
watch(displayed, () => {
  if (skel.value.size) skel.value = new Set()
})

const visibleCards = computed(() => {
  const list = displayed.value
  const { startIndex, endIndex } = win.value
  const sk = skel.value
  const c = cols.value
  const x0 = gridLeft.value
  const out = []
  for (let i = startIndex; i < endIndex; i++) {
    const p = list[i]
    out.push({
      p,
      i,
      x: x0 + (i % c) * (CARD_W + GAP),
      y: PAD + Math.floor(i / c) * ROW_H,
      stagger: Math.min(i - startIndex, 24),
      skel: sk.has(p.id),
      fresh: fresh.has(p.id)
    })
  }
  return out
})

function onCardClick(id) {
  // Swallow the click that ends a drag-to-scroll gesture.
  if (wasDragged()) return
  store.selectPerson(id)
}

// ── Entrance animation ────────────────────────────────────────────────────────
// Re-key the grid on search/sort so the stagger entrance replays; cards scrolled
// into view afterwards just appear. The window guards against cards that mount
// mid-scroll animating in late.
const listVersion = ref(0)
const animWindow = ref(true)
let animTimer = setTimeout(() => {
  animWindow.value = false
}, 1300)
function replayEntrance() {
  animWindow.value = true
  clearTimeout(animTimer)
  animTimer = setTimeout(() => {
    animWindow.value = false
  }, 1300)
}
watch([sortBy, lifeFilter, connFilter, genderSel, tagSel, traitFilters], () => {
  listVersion.value++
  replayEntrance()
  // A new result set reads from the top; jump there before the stagger plays.
  // The cached scroll position is reset with it so the grid's offset can't lag
  // a frame behind at the old scroll depth.
  scrollToTop()
})
// Typing doesn't re-deal the whole grid on every keystroke (that remounted every
// visible card per key): cards that stay keep their element, newcomers deal in.
watch(query, () => {
  replayEntrance()
  scrollToTop()
})

// Switching card style re-deals the visible cards with the new style's
// entrance animation — same re-key trick, but the scroll position stays put.
watch(
  () => store.cardStyle,
  () => {
    listVersion.value++
    replayEntrance()
  }
)

// Keep the window in sync when the data set (not just the view) changes size —
// e.g. a person added/removed elsewhere clamps the native scroll position.
watch(
  () => displayed.value.length,
  () => {
    nextTick(remeasure)
  }
)

onMounted(() => {
  // A second measure after layout settles (the view mounts inside a transition).
  nextTick(remeasure)
})
onBeforeUnmount(() => {
  if (animTimer) clearTimeout(animTimer)
  if (hydrateRaf) cancelAnimationFrame(hydrateRaf)
})

// ── Right-click ──────────────────────────────────────────────────────────────
// ONE delegated listener for every medium: a person is whatever element under
// the pointer carries `data-person-id` (canvas-painted modes — the Board's
// overview, the Bubbles dot canvas — hit-test themselves and tag the event
// with `kithPersonId`). Anywhere else gets the Directory's own menu.
const SHOWCASE_IDS = ['roster', 'codex', 'board', 'elements', 'ranks', 'bubbles', 'handscroll']
const PLAIN_IDS = ['grid', 'wheel', 'flow', 'fan', 'deck', 'hive', 'reel', 'sheet']
function modeEntry(id) {
  return {
    label: t(`directory.modes.${id}.label`),
    checked: store.viewMode === id,
    run: () => store.setViewMode(id)
  }
}
function onContextMenu(e) {
  if (e.defaultPrevented) return
  const el = e.target instanceof Element ? e.target : null
  if (!el) return
  if (
    el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], a[href]')
  )
    return
  if (String(window.getSelection?.() || '').trim()) return
  const id = e.kithPersonId || el.closest('[data-person-id]')?.dataset.personId
  if (id && store.persons.some((p) => p.id === id)) {
    // Highlight first (like a click, minus the profile modal) so the menu reads as theirs.
    if (store.selectedPersonId !== id) store.selectPerson(id, { modal: false })
    const m = personMenu(id, { topic: 'directory' })
    openContextMenu(e, m.items, m.header)
    return
  }
  openContextMenu(e, [
    !store.readOnly && {
      label: t('ctx.addPerson'),
      icon: 'user-plus',
      kbd: 'Alt N',
      run: () => store.openForm()
    },
    {
      label: t('ctx.dir.viewMode'),
      icon: 'layout-grid',
      items: [
        ...PLAIN_IDS.map(modeEntry),
        { heading: t('directory.modes.showcaseViews') },
        ...SHOWCASE_IDS.map(modeEntry)
      ]
    },
    { separator: true },
    docsEntry('directory'),
    store.viewMode === 'sheet' && docsEntry('sheet')
  ])
}
</script>

<style scoped>
.people-view {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background:
    radial-gradient(1200px 600px at 80% -10%, rgba(var(--accent-rgb), 0.08), transparent 60%),
    var(--bg);
  min-height: 0;
}

/* Showcase medium swap: a soft rise + blur-in (the mediums animate their own
   content on mount, this just keeps the hand-off from snapping). */
.pv-medium-enter-active,
.pv-medium-leave-active {
  transition:
    opacity 0.28s ease,
    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    filter 0.28s ease;
}
.pv-medium-enter-from,
.pv-medium-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.99);
  filter: blur(4px);
}

/* ── Toolbar ─────────────────────────────────────────────── */
.pv-toolbar {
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
.pv-heading {
  display: flex;
  align-items: center;
  gap: 10px;
}
.pv-title {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.2px;
  color: var(--t1);
}
.pv-count {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--adim);
  padding: 2px 9px;
  border-radius: 20px;
}
.pv-count-of {
  font-weight: 600;
  color: var(--t2);
}
.pv-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

/* Every toolbar control (mode switch, card style, search, sort, filters)
   shares one height: --ctl-md. */
.pv-search {
  width: 240px;
  min-width: 200px;
}
.pv-search .search-field {
  --sf-h: var(--ctl-md);
}

.pv-sort {
  position: relative;
  display: flex;
  background: var(--elevated);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 3px;
  height: var(--ctl-md);
}
.pv-sort-track {
  position: absolute;
  inset: 3px;
  pointer-events: none;
}
.pv-sort-thumb {
  position: absolute;
  top: 0;
  left: 0;
  width: 33.333%;
  height: 100%;
  background: var(--accent-strong);
  border-radius: 7px;
  box-shadow: 0 2px 8px rgba(var(--accent-rgb), 0.35);
  transition: transform 0.28s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.pv-sort-opt {
  position: relative;
  z-index: 1;
  border: none;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 0 16px;
  border-radius: 7px;
  transition: color 0.2s;
}
.pv-sort-opt.active {
  color: var(--on-accent);
}

/* ── Filter toggle button ────────────────────────────────── */
.pv-filter-btn {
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
.pv-filter-btn:hover {
  color: var(--t1);
  background: var(--hover);
}
.pv-filter-btn.active {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.45);
}
.pv-filter-badge {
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
.pv-badge-enter-active,
.pv-badge-leave-active {
  transition:
    transform 0.24s cubic-bezier(0.34, 1.5, 0.5, 1),
    opacity 0.2s ease;
}
.pv-badge-enter-from,
.pv-badge-leave-to {
  transform: scale(0);
  opacity: 0;
}

/* Card-style picker slips away when a non-card medium is active */
.pv-stylepick-enter-active {
  transition:
    opacity 0.25s ease,
    transform 0.3s cubic-bezier(0.34, 1.3, 0.5, 1);
}
.pv-stylepick-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.18s ease;
}
.pv-stylepick-enter-from,
.pv-stylepick-leave-to {
  opacity: 0;
  transform: scale(0.85);
}

/* ── Facet panel (grid-rows slide-open) ──────────────────── */
.pv-filters {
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
.pv-filters.open {
  grid-template-rows: 1fr;
  border-bottom-color: var(--border);
}
.pv-filters-inner {
  overflow: hidden;
  min-height: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 20px;
  padding: 0 22px;
  transition: padding 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}
.pv-filters.open .pv-filters-inner {
  padding: 14px 22px;
  /* trait filters can stack up; scroll the panel instead of eating the roster */
  max-height: 42vh;
  overflow-y: auto;
}
/* closed panel: its chips must not stay tabbable */
.pv-filters:not(.open) .pv-filters-inner {
  visibility: hidden;
  transition:
    padding 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    visibility 0s 0.34s;
}

.pv-facet {
  display: flex;
  align-items: center;
  gap: 9px;
}
.pv-facet-label {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: var(--t3);
}
.pv-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pv-facet-tags {
  align-items: flex-start;
}
.pv-facet-tags .pv-facet-label {
  padding-top: 7px;
}
.pv-tag-groups {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
}
.pv-tag-group {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
/* a type's name: a quiet small-caps tab in front of its chips */
.pv-type {
  flex: none;
  height: 28px;
  padding: 0 4px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--t3);
  font-family: var(--font);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    color 0.15s,
    border-color 0.15s;
}
button.pv-type:hover {
  color: var(--t1);
}
button.pv-type.on {
  color: var(--accent-text);
  border-bottom-color: var(--accent);
}
.pv-type-none {
  display: inline-flex;
  align-items: center;
  cursor: default;
  font-weight: 700;
}

.pv-chip {
  --chip-c: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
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
.pv-chip:hover {
  transform: translateY(-1px);
  color: var(--t1);
}
.pv-chip.on {
  background: color-mix(in srgb, var(--chip-c) 16%, transparent);
  border-color: color-mix(in srgb, var(--chip-c) 50%, transparent);
  color: var(--t1);
}
.pv-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--chip-c);
  flex-shrink: 0;
  transition: transform 0.2s;
}
.pv-chip.on .pv-chip-dot {
  transform: scale(1.25);
}
.pv-chip-icon {
  color: var(--chip-c);
}
.pv-chip-n {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.pv-chip.on .pv-chip-n {
  color: color-mix(in srgb, var(--chip-c) 80%, var(--t1));
}
.life-living {
  --chip-c: var(--green);
}
.life-deceased {
  --chip-c: var(--t3);
}

.pv-clear {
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
.pv-clear:hover {
  color: var(--danger);
  background: rgba(var(--danger-rgb), 0.1);
}
.pv-clear-enter-active,
.pv-clear-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.pv-clear-enter-from,
.pv-clear-leave-to {
  opacity: 0;
  transform: translateX(-6px);
}

/* ── Scrollable grid ─────────────────────────────────────── */
.pv-scroll {
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  /* Reserve the scrollbar gutter so the column count never reflows when the
     scrollbar appears or disappears. */
  scrollbar-gutter: stable;
  cursor: grab;
  /* Composited scrolling, always. Below a 1.5 device scale Chrome won't
     composite a transparent scroller (it can't keep LCD text), so every
     scrolled frame repainted, re-layerized and re-rastered the visible cards on
     the main thread. This promotes the scroller so the GPU just moves it. */
  will-change: scroll-position;
}
.pv-scroll.dragging {
  cursor: grabbing;
  user-select: none;
}
/* While panning or scrolling, skip card hover/hit-testing entirely. Under a parked
   pointer every card sliding beneath it would start its hover lift, glow and
   spinning rim, and those repaint the page on every frame. `is-scrolling` is set
   by useVirtualGrid (directly on the element) and cleared ~150 ms after the
   scroll settles. */
.pv-scroll.dragging :deep(.pcard),
.pv-scroll.is-scrolling :deep(.pcard) {
  pointer-events: none;
}

/* Full-height spacer that gives the scroll container its scrollbar; the grid is
   positioned inside it. */
.pv-sizer {
  position: relative;
  width: 100%;
}

.pv-cell {
  position: absolute;
  width: var(--card-w);
  height: var(--card-h);
}

/* ── Scroll-seek placeholder ─────────────────────────────────────────────────
   Static, flat boxes: no shadow, no animation, no per-card layer — a fling can
   mount a row of these per frame for almost nothing. Tinted by the shared
   palette's gender colour like the real card's banner. */
.pv-skel {
  --c: var(--skel-other);
  width: var(--card-w);
  height: var(--card-h);
  contain: strict;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
}
.pv-skel.g-male {
  --c: var(--skel-male);
}
.pv-skel.g-female {
  --c: var(--skel-female);
}
.pv-skel-banner {
  align-self: stretch;
  height: 62px;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--c) 34%, var(--surface));
}
.pv-skel-avatar {
  width: 72px;
  height: 72px;
  margin-top: -34px;
  border-radius: 50%;
  border: 3px solid var(--surface);
  background: color-mix(in srgb, var(--c) 22%, var(--elevated));
}
.pv-skel-name {
  max-width: 86%;
  margin-top: 14px;
  font-size: 15px;
  font-weight: 700;
  color: var(--t2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pv-skel-line {
  width: 58%;
  height: 9px;
  margin-top: 14px;
  border-radius: 5px;
  background: var(--elevated);
}
.pv-skel-short {
  width: 38%;
  margin-top: 9px;
}
/* A card that just replaced its placeholder fades in instead of snapping. */
.pv-fresh > :deep(.pcard) {
  animation: pv-hydrate 0.2s ease-out;
}
@keyframes pv-hydrate {
  from {
    opacity: 0.35;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pv-fresh > :deep(.pcard) {
    animation: none;
  }
}
.pv-grid {
  position: absolute;
  inset: 0;
}

/* ── 水墨 Ink theme: the heading is brushed, with a writing-in underline ── */
:root[data-theme='ink'] .pv-title {
  position: relative;
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 22px;
  letter-spacing: 0.5px;
}
:root[data-theme='ink'] .pv-title::after {
  content: '';
  position: absolute;
  left: -4px;
  right: -6px;
  bottom: -5px;
  height: 7px;
  background: var(--ink-cinnabar);
  opacity: 0.75;
  -webkit-mask: var(--ink-underline, none) center / 100% 100% no-repeat;
  mask: var(--ink-underline, none) center / 100% 100% no-repeat;
  animation: pv-ink-write 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.15s backwards;
}
@keyframes pv-ink-write {
  from {
    clip-path: inset(0 100% 0 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  :root[data-theme='ink'] .pv-title::after {
    animation: none;
  }
}

/* ── Empty state ─────────────────────────────────────────── */
.pv-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  color: var(--t2);
  pointer-events: none;
}
.pv-empty-icon {
  display: flex;
  color: var(--t3);
}
.pv-empty-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.pv-empty-text {
  font-size: 13px;
  max-width: 280px;
}
</style>
