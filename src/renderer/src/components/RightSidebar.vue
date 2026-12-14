<template>
  <aside class="right-sidebar">
    <!-- Header -->
    <div class="sidebar-header">
      <div class="sidebar-heading">
        <h2 class="sidebar-title">{{ t('rail.directory') }}</h2>
        <span class="badge">{{ store.personCount }}</span>
      </div>
      <div class="sidebar-tools">
        <button
          type="button"
          class="icon-btn sm"
          :class="{ 'is-active': graphFilter !== 'all' }"
          :aria-pressed="graphFilter !== 'all' ? 'true' : 'false'"
          :title="t('roster.graph.filterTitle') + ' — ' + t('roster.graph.' + graphFilter)"
          :aria-label="t('roster.graph.filterTitle')"
          @click="openGraphFilter"
        >
          <UiIcon name="funnel" :size="16" />
        </button>
        <button
          v-if="store.folders.length"
          type="button"
          class="icon-btn sm"
          :title="anyOpen ? t('roster.collapseAll') : t('roster.expandAll')"
          :aria-label="anyOpen ? t('roster.collapseAll') : t('roster.expandAll')"
          @click="toggleAll"
        >
          <UiIcon :name="anyOpen ? 'chevrons-down-up' : 'chevrons-up-down'" :size="16" />
        </button>
        <button
          v-if="!store.readOnly"
          type="button"
          class="icon-btn sm"
          :title="t('roster.newFolder')"
          :aria-label="t('roster.newFolder')"
          @click="newFolder()"
        >
          <UiIcon name="folder-plus" :size="16" />
        </button>
      </div>
    </div>

    <!-- Search -->
    <div class="search-wrap">
      <SearchField v-model="searchQuery" size="sm" :placeholder="t('directory.toolbar.search')" />
    </div>

    <!-- The roster: folders + people, flattened and virtualized (only rows near
         the viewport are in the DOM). Drag people or folders onto a folder to
         file them; every drag has a menu alternative (right-click / Shift+F10). -->
    <div
      ref="listEl"
      class="person-list"
      :class="{ 'drop-root': dropHint && dropHint.key === null }"
      @scroll.passive="onScroll"
      @contextmenu="onListMenu"
      @dragover="onListDragOver"
      @dragleave="onListDragLeave"
      @drop="onListDrop"
    >
      <div
        class="person-list-body"
        role="list"
        :aria-label="t('rail.directory')"
        :style="{ height: totalH + 'px' }"
      >
        <div
          v-for="item in visibleRows"
          :key="item.row.key"
          class="roster-row"
          :class="rowClass(item.row)"
          role="listitem"
          :aria-setsize="rows.length"
          :aria-posinset="item.i + 1"
          :data-row-key="item.row.key"
          :style="rowStyle(item)"
        >
          <button
            v-if="item.row.kind === 'person'"
            type="button"
            class="person-card"
            :class="{ selected: selectedSet.has(item.row.id) }"
            :data-person-id="item.row.id"
            :aria-current="selectedSet.has(item.row.id) ? 'true' : undefined"
            :title="hiddenOnGraph.has(item.row.id) ? hiddenTitle(item.row.p) : undefined"
            draggable="true"
            @click="onPersonClick(item.row, $event)"
            @dragstart="onPersonDragStart(item.row, $event)"
            @dragend="endDrag"
          >
            <span class="avatar" :style="{ background: avatarGradient(item.row.p) }">
              <img
                v-if="item.row.p.primary_image && imageUrl(item.row.p.primary_image)"
                class="avatar-img"
                :src="imageUrl(item.row.p.primary_image)"
                alt=""
              />
              <svg v-else class="avatar-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path :d="PERSON_ICON_PATH" transform="translate(-5.28 -2.16) scale(1.44)" />
              </svg>
            </span>
            <span class="person-info">
              <span class="person-name" :class="{ unnamed: !item.row.p.name }">
                {{ item.row.p.name || t('directory.common.unnamed') }}
              </span>
              <span class="person-meta">
                <span v-if="item.row.p.birth?.year">{{
                  t('directory.common.born', { year: store.displayYear(item.row.p.birth) })
                }}</span>
                <span v-if="item.row.p.birth?.year && item.row.p.occupation"> · </span>
                <span v-if="item.row.p.occupation" class="person-occ">{{
                  item.row.p.occupation
                }}</span>
              </span>
              <span v-if="item.row.p.location" class="person-location">
                <UiIcon name="map-pin" :size="12" />
                <span class="person-location-text">{{ item.row.p.location }}</span>
              </span>
            </span>
            <span
              v-if="anomalyBadges.has(item.row.id)"
              class="anomaly-badges"
              role="img"
              :aria-label="anomalyBadges.get(item.row.id).text"
              :title="anomalyBadges.get(item.row.id).text"
            >
              <span
                v-for="b in anomalyBadges.get(item.row.id).shown"
                :key="b.id"
                class="anomaly-badge"
                :style="{ '--c': b.color }"
              >
                <UiIcon :name="b.icon" :size="11" />
              </span>
              <span v-if="anomalyBadges.get(item.row.id).more" class="anomaly-more"
                >+{{ anomalyBadges.get(item.row.id).more }}</span
              >
            </span>
            <span
              v-if="!hiddenOnGraph.has(item.row.id)"
              class="graph-badge"
              role="img"
              :aria-label="t('roster.graph.badge')"
              :title="t('roster.graph.badge')"
            >
              <UiIcon name="eye" :size="14" />
            </span>
            <span v-else class="sr-only">{{ t('roster.graph.unplaced') }}</span>
            <span class="gender-dot" :style="{ background: genderColor(item.row.p) }"></span>
          </button>

          <div v-else-if="item.row.kind === 'hint'" class="folder-hint">
            {{ t('roster.dropHere') }}
          </div>

          <div
            v-else
            class="folder-row"
            :class="{ unfiled: item.row.kind === 'unfiled', open: item.row.open }"
            :data-folder-id="item.row.kind === 'folder' ? item.row.id : UNFILED_KEY"
          >
            <button
              type="button"
              class="folder-main"
              :aria-expanded="item.row.open ? 'true' : 'false'"
              :aria-label="folderAria(item.row)"
              :draggable="item.row.kind === 'folder' && !store.readOnly ? 'true' : 'false'"
              @click="toggleRow(item.row)"
              @keydown="onFolderKey(item.row, $event)"
              @dragstart="onFolderDragStart(item.row, $event)"
              @dragend="endDrag"
            >
              <UiIcon class="folder-chevron" name="chevron-right" :size="14" />
              <span
                class="folder-glyph"
                :style="
                  item.row.kind === 'folder' && item.row.folder.color
                    ? { color: item.row.folder.color }
                    : null
                "
              >
                <UiIcon :name="glyphOf(item.row)" :size="16" />
              </span>
              <span class="folder-name">{{ folderName(item.row) }}</span>
              <span class="folder-count" aria-hidden="true">{{ item.row.count }}</span>
            </button>
            <button
              v-if="item.row.kind === 'folder'"
              type="button"
              class="folder-more"
              :title="t('roster.folderMenu')"
              :aria-label="t('roster.folderMenuFor', { name: item.row.folder.name })"
              @click="openFolderMenuFrom(item.row, $event)"
            >
              <UiIcon name="ellipsis" :size="16" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="rows.length === 0" class="empty-state">
        <div class="empty-icon"><UiIcon name="user" :size="28" :stroke="1.6" /></div>
        <div class="empty-text">{{ emptyText }}</div>
      </div>
    </div>

    <!-- Add Person Footer -->
    <div class="sidebar-footer">
      <!-- Keyboard / click alternative to dragging a person onto a group ring -->
      <div v-if="groupChoices.length" class="sidebar-group">
        <label class="sidebar-group-label" :for="groupSelectId">{{
          t('a11y.directory.addToGroup', { name: selectedName })
        }}</label>
        <select
          :id="groupSelectId"
          class="sidebar-group-select"
          :value="''"
          @change="addSelectedToGroup($event)"
        >
          <option value="">{{ t('a11y.directory.chooseGroup') }}</option>
          <option v-for="g in groupChoices" :key="g.id" :value="g.id">{{ g.name }}</option>
        </select>
      </div>
      <button
        v-if="!store.readOnly"
        type="button"
        class="btn btn-primary sidebar-add"
        @click="store.openForm()"
      >
        <UiIcon name="plus" :size="16" />
        {{ t('dock.addNoun', { noun: nounLabel(store.noun).toLowerCase() }) }}
      </button>
    </div>

    <!-- What's being dragged, drawn by us (the native drag image is blank so
         the canvases can draw their own ghost). Positioned by direct DOM
         writes from dragover, never through reactive state. -->
    <Teleport to="body">
      <div ref="ghostEl" class="roster-ghost" aria-hidden="true">
        <UiIcon :name="ghost.icon" :size="14" />
        <span class="roster-ghost-label">{{ ghost.label }}</span>
      </div>
    </Teleport>
  </aside>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount, useId } from 'vue'
import { useMainStore } from '../store/index.js'
import { useI18n } from '../i18n'
import { nounLabel } from '../lib/dataLabels'
import { api } from '../api'
import { inkAvatarBg } from './ui/inkChrome'
import { medievalAvatarBg } from '../lib/medievalArt'
import { nodeColor } from './graph/linkHelpers.js'
import UiIcon from './ui/UiIcon.js'
import SearchField from './ui/SearchField.vue'
import { openContextMenu, anchorOf } from '../lib/contextMenu'
import {
  personMenu,
  folderMenu,
  docsEntry,
  countNoun,
  fileIntoFolder,
  promptNewFolder,
  promptRenameFolder,
  deleteFolderConfirm
} from '../lib/menus'
import { toast } from '../lib/dialogs.js'
import { useTimeTravel } from './time/useTimeTravel'
import { anomalyColor, anomalyKind } from '../../../shared/anomalies'
import { kindShort, roleOf } from './anomalies/anomalyText'
import {
  buildRosterRows,
  folderDropPlan,
  folderDropZone,
  folderKey,
  GRAPH_FILTERS,
  graphHiddenIds,
  peopleToFile,
  personDropFolder,
  UNFILED_KEY
} from './roster/rosterTree'

const store = useMainStore()
const { t, locale } = useI18n()
const searchQuery = ref('')
const groupSelectId = useId()

// Drag-to-group has a non-drag alternative: with the Groups view up and someone
// selected, a select lists the groups they are not yet in.
const groupChoices = computed(() => {
  if (store.activeView !== 'groups' || !store.selectedPersonId) return []
  const pid = store.selectedPersonId
  return (store.activeGroups || []).filter((g) => !(g.member_ids || []).includes(pid))
})
const selectedName = computed(() => store.selectedPerson?.name || t('directory.common.unnamed'))
function addSelectedToGroup(e) {
  const tagId = e.target.value
  e.target.value = ''
  if (tagId && store.selectedPersonId) store.addPersonToGroup(store.selectedPersonId, tagId)
}

// Default human silhouette (Material "person" icon, 24×24 viewBox) — matches the graph nodes
const PERSON_ICON_PATH =
  'M12 12.5c2.49 0 4.5-2.01 4.5-4.5S14.49 3.5 12 3.5 7.5 5.51 7.5 8s2.01 4.5 4.5 4.5zm0 2.25c-3 0-9 1.51-9 4.5V22h18v-2.75c0-2.99-6-4.5-9-4.5z'

function imageUrl(filename) {
  return api.getImageUrl(filename) || ''
}

// ── Folder open/closed state: per viewer (localStorage), not project data ────
const COLLAPSE_KEY = 'familytree.roster.collapsed'
function loadCollapsed() {
  try {
    const v = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]')
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}
const collapsed = ref(loadCollapsed())
function saveCollapsed() {
  try {
    // Ids of deleted folders linger harmlessly; keep the newest few hundred.
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...collapsed.value].slice(-400)))
  } catch {
    /* storage full / disabled — the state just won't persist */
  }
}
const collapseIdOf = (row) => (row.kind === 'folder' ? row.id : UNFILED_KEY)
function setOpen(id, open) {
  if (collapsed.value.has(id) !== open) return
  const s = new Set(collapsed.value)
  if (open) s.delete(id)
  else s.add(id)
  collapsed.value = s
  saveCollapsed()
}
function toggleRow(row) {
  if (searchQuery.value.trim()) return // a search shows every hit's folder open
  setOpen(collapseIdOf(row), !row.open)
}
const anyOpen = computed(() =>
  rows.value.some((r) => (r.kind === 'folder' || r.kind === 'unfiled') && r.open)
)
function toggleAll() {
  if (anyOpen.value) collapsed.value = new Set([UNFILED_KEY, ...store.folders.map((f) => f.id)])
  else collapsed.value = new Set()
  saveCollapsed()
}

// ── On the graph now? (pure: graphHiddenIds) ────────────────────────────────
// Every person is on every graph scene; Time Travel is what takes people off
// it (born after the scrubbed year / before the window's start). The Set keeps
// its identity while its members don't change, so scrubbing or playback only
// redraws the roster when someone actually appears or disappears.
const tt = useTimeTravel()
let lastHidden = new Set()
const hiddenOnGraph = computed(() => {
  const next = graphHiddenIds(store.persons, tt.gateYear.value, tt.gateStartYear.value)
  if (next.size === lastHidden.size && [...next].every((id) => lastHidden.has(id))) {
    return lastHidden
  }
  lastHidden = next
  return next
})
// Special statuses (shared/anomalies.ts): a little kind icon per anomaly a
// person belongs to (two at most, then "+n"). Built once per change of the
// anomaly list or the language, never per row render.
const anomalyBadges = computed(() => {
  void locale.value
  const out = new Map()
  for (const [pid, list] of store.anomaliesOf) {
    const shown = list.slice(0, 2).map((a) => ({
      id: a.id,
      icon: anomalyKind(a.kind).icon,
      color: anomalyColor(a)
    }))
    const text = list
      .map((a) => t('anomalies.badge', { kind: kindShort(a.kind), role: roleOf(a, pid) }))
      .join(' · ')
    out.set(pid, { shown, more: Math.max(0, list.length - 2), text })
  }
  return out
})

function hiddenTitle(p) {
  const year = Math.floor(tt.gateYear.value)
  const born = p.birth?.year
  return born != null && born > year
    ? t('roster.graph.notBornYet', { year, born })
    : t('roster.graph.outsideWindow')
}

// The All / On the graph / Not on the graph filter (per viewer).
const FILTER_KEY = 'familytree.roster.graphFilter'
const graphFilter = ref(
  (() => {
    try {
      const v = localStorage.getItem(FILTER_KEY)
      return GRAPH_FILTERS.includes(v) ? v : 'all'
    } catch {
      return 'all'
    }
  })()
)
function setGraphFilter(v) {
  graphFilter.value = v
  try {
    localStorage.setItem(FILTER_KEY, v)
  } catch {
    /* not persisted — fine */
  }
}
function openGraphFilter(e) {
  const btn = e.currentTarget
  const r = btn.getBoundingClientRect()
  const hidden = hiddenOnGraph.value.size
  const total = store.persons.length
  const counts = { all: total, placed: total - hidden, unplaced: hidden }
  const icons = { all: 'users', placed: 'eye', unplaced: 'eye-off' }
  const items = [
    { heading: t('roster.graph.filterTitle') },
    ...GRAPH_FILTERS.map((f) => ({
      id: 'graph-filter:' + f,
      label: t('roster.graph.' + f),
      icon: icons[f],
      hint: String(counts[f]),
      checked: graphFilter.value === f,
      run: () => setGraphFilter(f)
    })),
    !tt.active.value && { separator: true },
    !tt.active.value && { heading: t('roster.graph.everyoneNow') }
  ]
  const at = e.detail === 0 ? anchorOf(btn) : { x: Math.round(r.left), y: Math.round(r.bottom) }
  openContextMenu(at, items, null, { viaKeyboard: e.detail === 0 })
}
const emptyText = computed(() => {
  if (searchQuery.value.trim() || graphFilter.value === 'all') return t('dock.noPeopleFound')
  return graphFilter.value === 'unplaced'
    ? t('roster.graph.noneHidden')
    : t('roster.graph.noneShown')
})

// ── The rows: folders, people, hints (pure: roster/rosterTree.ts) ────────────
const rows = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  return buildRosterRows({
    folders: store.folders,
    persons: store.persons,
    collapsed: collapsed.value,
    match: q
      ? (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.occupation || '').toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q)
      : null,
    matchFolder: q ? (f) => f.name.toLowerCase().includes(q) : null,
    keep:
      graphFilter.value === 'all'
        ? null
        : graphFilter.value === 'placed'
          ? (p) => !hiddenOnGraph.value.has(p.id)
          : (p) => hiddenOnGraph.value.has(p.id)
  })
})
const rowIndex = computed(() => new Map(rows.value.map((r, i) => [r.key, i])))
const rowByKey = (key) => rows.value[rowIndex.value.get(key) ?? -1] || null
const selectedSet = computed(() => new Set(store.selectedPersonIds))

function folderName(row) {
  return row.kind === 'folder' ? row.folder.name : t('roster.unfiled')
}
function folderAria(row) {
  const count = countNoun(row.count)
  return row.kind === 'folder'
    ? t('roster.folderAria', { name: row.folder.name, count })
    : t('roster.unfiledAria', { count })
}
function glyphOf(row) {
  if (row.kind === 'unfiled') return 'inbox'
  return row.open && !row.empty ? 'folder-open' : 'folder'
}

// ── Virtual window (rows have different heights) ────────────────────────────
const ROW_PLAIN = 57
const ROW_LOC = 71
const ROW_FOLDER = 36
const ROW_HINT = 30
const ROW_GAP = 3
const OVERSCAN = 200
/** Indent per level, and the deepest level drawn indented (deeper still nest). */
const INDENT = 14
const VISUAL_DEPTH_MAX = 6

function rowHeight(r) {
  if (r.kind === 'person') return r.p.location ? ROW_LOC : ROW_PLAIN
  return r.kind === 'hint' ? ROW_HINT : ROW_FOLDER
}

const listEl = ref(null)
const scrollTop = ref(0)
const viewH = ref(600)

let scrollRaf = 0
function onScroll() {
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    scrollTop.value = listEl.value?.scrollTop || 0
  })
}

// Prefix offsets so variable row heights stay O(log n) to search.
const offsets = computed(() => {
  const list = rows.value
  const offs = new Float64Array(list.length + 1)
  for (let i = 0; i < list.length; i++) offs[i + 1] = offs[i] + rowHeight(list[i])
  return offs
})
const totalH = computed(() => offsets.value[rows.value.length] || 0)

// The window as two PRIMITIVES: scrolling within the same rows changes
// neither, so the row list below doesn't rebuild per scroll frame.
const winStart = computed(() => {
  const offs = offsets.value
  const top = Math.max(0, scrollTop.value - OVERSCAN)
  let lo = 0
  let hi = rows.value.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (offs[mid + 1] <= top) lo = mid + 1
    else hi = mid
  }
  return lo
})
const winEnd = computed(() => {
  const offs = offsets.value
  const n = rows.value.length
  const bottom = scrollTop.value + viewH.value + OVERSCAN
  let i = winStart.value
  while (i < n && offs[i] < bottom) i++
  return i
})
// The row being dragged stays mounted even when auto-scroll carries it out of
// the window — an unmounted drag source never hears its dragend.
const dragKey = ref(null)
const visibleRows = computed(() => {
  const list = rows.value
  const offs = offsets.value
  const out = []
  const item = (i) => ({ row: list[i], i, y: offs[i], h: rowHeight(list[i]) - ROW_GAP })
  for (let i = winStart.value; i < winEnd.value; i++) out.push(item(i))
  const pinned = dragKey.value ? (rowIndex.value.get(dragKey.value) ?? -1) : -1
  if (pinned !== -1 && (pinned < winStart.value || pinned >= winEnd.value)) out.push(item(pinned))
  return out
})

function rowStyle(item) {
  const depth = Math.min(item.row.depth, VISUAL_DEPTH_MAX)
  return {
    transform: `translateY(${item.y}px)`,
    height: item.h + 'px',
    paddingLeft: depth * INDENT + 'px',
    '--depth': depth
  }
}

let ro = null
onMounted(() => {
  const measure = () => {
    viewH.value = listEl.value?.clientHeight || 600
  }
  measure()
  ro = new ResizeObserver(measure)
  if (listEl.value) ro.observe(listEl.value)
})
onBeforeUnmount(() => {
  if (ro) ro.disconnect()
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  endDrag()
  clearTimeout(pulseTimer)
})

/** Scroll a row into view (if needed) and focus it. */
async function revealRow(key, { focus = true } = {}) {
  await nextTick()
  const idx = rows.value.findIndex((r) => r.key === key)
  const el = listEl.value
  if (idx < 0 || !el) return
  const top = offsets.value[idx]
  const h = rowHeight(rows.value[idx])
  if (top < el.scrollTop || top + h > el.scrollTop + el.clientHeight) {
    el.scrollTop = Math.max(0, top - Math.round(el.clientHeight / 3))
    scrollTop.value = el.scrollTop
  }
  if (!focus) return
  await nextTick()
  requestAnimationFrame(() => {
    const row = el.querySelector(`[data-row-key="${CSS.escape(key)}"]`)
    row?.querySelector('.folder-main, .person-card')?.focus({ preventScroll: true })
  })
}

// A brief glow on a folder that just received something (it may be closed).
const pulseKey = ref(null)
let pulseTimer = 0
function pulse(key) {
  pulseKey.value = key
  clearTimeout(pulseTimer)
  pulseTimer = setTimeout(() => (pulseKey.value = null), 900)
}

// ── Selection: click, Ctrl/⌘-click to add, Shift-click for a range ──────────
let anchorId = null
function onPersonClick(row, e) {
  const id = row.id
  if (e.ctrlKey || e.metaKey) {
    store.toggleSelectPerson(id)
    anchorId = id
    return
  }
  if (e.shiftKey && anchorId && anchorId !== id) {
    const people = rows.value.filter((r) => r.kind === 'person')
    const a = people.findIndex((r) => r.id === anchorId)
    const b = people.findIndex((r) => r.id === id)
    if (a !== -1 && b !== -1) {
      const [lo, hi] = a < b ? [a, b] : [b, a]
      const range = people.slice(lo, hi + 1).map((r) => r.id)
      // The clicked one ends up primary (last).
      store.selectPeople(range.filter((x) => x !== id).concat(id))
      return
    }
  }
  anchorId = id
  store.selectPerson(id)
}

// ── Menus ───────────────────────────────────────────────────────────────────
function onListMenu(e) {
  if (e.defaultPrevented) return
  const el = e.target instanceof Element ? e.target : null
  const personEl = el?.closest('[data-person-id]')
  if (personEl) {
    const id = personEl.dataset.personId
    const sel = store.selectedPersonIds
    const multi = sel.length > 1 && sel.includes(id)
    if (!multi && store.selectedPersonId !== id) store.selectPerson(id, { modal: false })
    const m = personMenu(id, multi ? { selection: [...sel], topic: 'people#folders' } : {})
    openContextMenu(e, m.items, m.header)
    return
  }
  const folderEl = el?.closest('[data-folder-id]')
  if (folderEl && folderEl.dataset.folderId !== UNFILED_KEY) {
    const m = folderMenu(folderEl.dataset.folderId)
    openContextMenu(e, m.items, m.header)
    return
  }
  openContextMenu(e, listMenu(), { title: t('rail.directory'), icon: 'folder-tree' })
}

function listMenu() {
  const has = store.folders.length > 0
  return [
    !store.readOnly && {
      id: 'new-folder',
      label: t('roster.newFolderEllipsis'),
      icon: 'folder-plus',
      run: () => newFolder()
    },
    has && {
      id: 'expand-all',
      label: t('roster.expandAll'),
      icon: 'chevrons-up-down',
      run: () => {
        collapsed.value = new Set()
        saveCollapsed()
      }
    },
    has && {
      id: 'collapse-all',
      label: t('roster.collapseAll'),
      icon: 'chevrons-down-up',
      run: () => {
        collapsed.value = new Set([UNFILED_KEY, ...store.folders.map((f) => f.id)])
        saveCollapsed()
      }
    },
    { separator: true },
    docsEntry('people#folders')
  ]
}

function openFolderMenuFrom(row, e) {
  const btn = e.currentTarget
  const m = folderMenu(row.id)
  const r = btn.getBoundingClientRect()
  // A keyboard click (detail 0) opens with its first row lit.
  const at = e.detail === 0 ? anchorOf(btn) : { x: Math.round(r.left), y: Math.round(r.bottom) }
  openContextMenu(at, m.items, m.header, { viaKeyboard: e.detail === 0 })
}

async function newFolder(parentId = null) {
  const id = await promptNewFolder({ parentId })
  if (!id) return
  if (parentId) setOpen(parentId, true)
  revealRow(folderKey(id))
}

function onFolderKey(row, e) {
  if (row.kind !== 'folder') {
    if (e.key === 'ArrowRight' && !row.open) toggleRow(row)
    else if (e.key === 'ArrowLeft' && row.open) toggleRow(row)
    return
  }
  if (e.key === 'ArrowRight' && !row.open) {
    e.preventDefault()
    toggleRow(row)
  } else if (e.key === 'ArrowLeft' && row.open) {
    e.preventDefault()
    toggleRow(row)
  } else if (e.key === 'F2' && !store.readOnly) {
    e.preventDefault()
    promptRenameFolder(row.id).then(() => revealRow(row.key))
  } else if (e.key === 'Delete' && !store.readOnly) {
    e.preventDefault()
    deleteFolderConfirm(row.id)
  }
}

// ── Drag & drop ─────────────────────────────────────────────────────────────
// People drag out to the canvases as before (store.draggingPersonId — the
// canvases draw their own ghost, so the native drag image is blank) AND onto
// folders here. Folders drag only within the roster: top/bottom of a folder
// row = reorder, middle = nest. Invalid drops show no target.
const FOLDER_MIME = 'application/x-kith-folder'
const BLANK_DRAG_IMG = new Image()
BLANK_DRAG_IMG.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

/** The drag in flight (plain — never rendered): { kind: 'people', ids } | { kind: 'folder', id }. */
let drag = null
/** The current drop target: { key (row to light; null = the whole list = top level),
 *  zone, folderId, people, plan? } */
const dropHint = ref(null)
const ghost = ref({ icon: 'user', label: '' })
const ghostEl = ref(null)

function beginDrag(d, key, e, label, icon) {
  drag = d
  dragKey.value = key
  e.dataTransfer.setDragImage(BLANK_DRAG_IMG, 0, 0)
  ghost.value = { icon, label }
  // Belt and braces: should the dragend still go missing, the next press
  // anywhere clears the drag state.
  window.addEventListener('pointerdown', endDrag, { once: true, capture: true })
}

function onPersonDragStart(row, e) {
  const sel = store.selectedPersonIds
  const ids = sel.length > 1 && sel.includes(row.id) ? [...sel] : [row.id]
  store.draggingPersonId = row.id
  e.dataTransfer.setData('text/plain', row.id)
  e.dataTransfer.effectAllowed = 'copyMove'
  const label = ids.length > 1 ? countNoun(ids.length) : row.p.name || t('directory.common.unnamed')
  beginDrag({ kind: 'people', ids }, row.key, e, label, ids.length > 1 ? 'users' : 'user')
}

function onFolderDragStart(row, e) {
  if (row.kind !== 'folder' || store.readOnly) {
    e.preventDefault()
    return
  }
  e.dataTransfer.setData(FOLDER_MIME, row.id)
  e.dataTransfer.effectAllowed = 'move'
  beginDrag({ kind: 'folder', id: row.id }, row.key, e, row.folder.name, 'folder')
}

function endDrag() {
  window.removeEventListener('pointerdown', endDrag, { capture: true })
  drag = null
  dragKey.value = null
  if (store.draggingPersonId) store.draggingPersonId = null
  dropHint.value = null
  clearExpand()
  stopAutoScroll()
  hideGhost()
}

function sameHint(a, b) {
  return a && b && a.key === b.key && a.zone === b.zone && a.folderId === b.folderId
}

function targetFor(e) {
  const el = e.target instanceof Element ? e.target.closest('[data-row-key]') : null
  const row = el ? rowByKey(el.dataset.rowKey) : null
  if (!drag || store.readOnly) return null
  if (drag.kind === 'people') {
    if (!store.folders.length) return null
    // Below the last row = the Unfiled pseudo-folder (also the last row).
    const folderId = row ? personDropFolder(row) : null
    if (!peopleToFile(drag.ids, folderId, store.folderOfPerson).length) return null
    return {
      key: folderId ? folderKey(folderId) : UNFILED_KEY,
      zone: 'into',
      folderId,
      people: true,
      row
    }
  }
  // A folder: empty space below the rows = the top level, at the end.
  const zone =
    row?.kind === 'folder'
      ? folderDropZone(e.clientY - el.getBoundingClientRect().top, el.offsetHeight)
      : 'into'
  const plan = folderDropPlan(store.folders, drag.id, row || { kind: 'unfiled' }, zone)
  if (!plan) return null
  const onFolder = row?.kind === 'folder'
  return {
    key: onFolder ? row.key : plan.parentId ? folderKey(plan.parentId) : null,
    zone: onFolder ? zone : 'into',
    folderId: plan.parentId,
    people: false,
    plan,
    row
  }
}

function onListDragOver(e) {
  if (!drag) return // something from outside (a file, another view)
  moveGhost(e)
  autoScroll(e)
  const hint = targetFor(e)
  if (!hint) {
    if (dropHint.value) dropHint.value = null
    clearExpand()
    return // not a drop target here: the cursor says so
  }
  e.preventDefault()
  e.dataTransfer.dropEffect = 'move'
  const { row, ...rest } = hint
  if (!sameHint(dropHint.value, rest)) dropHint.value = rest
  // Hovering a closed folder opens it after a beat.
  if (row?.kind === 'folder' && !row.open && rest.zone === 'into') armExpand(row)
  else clearExpand()
}

function onListDragLeave(e) {
  if (e.relatedTarget && listEl.value?.contains(e.relatedTarget)) return
  dropHint.value = null
  clearExpand()
  stopAutoScroll()
  hideGhost()
}

async function onListDrop(e) {
  const hint = dropHint.value
  const d = drag
  dropHint.value = null
  clearExpand()
  stopAutoScroll()
  hideGhost()
  if (!hint || !d) return
  e.preventDefault()
  if (d.kind === 'people') {
    const ids = peopleToFile(d.ids, hint.folderId, store.folderOfPerson)
    if (await fileIntoFolder(ids, hint.folderId, { quiet: true })) {
      pulse(hint.folderId ? folderKey(hint.folderId) : UNFILED_KEY)
    }
    return
  }
  const res = await store.moveFolder(d.id, hint.plan.parentId, hint.plan.beforeId)
  if (!res?.success) {
    toast(res?.error || t('roster.failed'), { tone: 'error' })
    return
  }
  if (hint.plan.parentId) setOpen(hint.plan.parentId, true)
  pulse(folderKey(d.id))
}

// Open a closed folder after hovering it for a moment mid-drag.
let expandTimer = 0
let expandId = null
function armExpand(row) {
  if (expandId === row.id) return
  clearExpand()
  expandId = row.id
  expandTimer = setTimeout(() => {
    if (drag && expandId === row.id) setOpen(row.id, true)
    expandId = null
  }, 650)
}
function clearExpand() {
  clearTimeout(expandTimer)
  expandId = null
}

// Scroll while dragging near the list's top/bottom edge.
let scrollV = 0
let autoRaf = 0
function autoScroll(e) {
  const el = listEl.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const edge = 44
  let v = 0
  if (e.clientY < r.top + edge) v = -Math.ceil((r.top + edge - e.clientY) / 3)
  else if (e.clientY > r.bottom - edge) v = Math.ceil((e.clientY - (r.bottom - edge)) / 3)
  scrollV = Math.max(-16, Math.min(16, v))
  if (scrollV && !autoRaf) autoRaf = requestAnimationFrame(stepAutoScroll)
}
function stepAutoScroll() {
  autoRaf = 0
  const el = listEl.value
  if (!scrollV || !drag || !el) return
  el.scrollTop += scrollV
  autoRaf = requestAnimationFrame(stepAutoScroll)
}
function stopAutoScroll() {
  scrollV = 0
  if (autoRaf) cancelAnimationFrame(autoRaf)
  autoRaf = 0
}

function moveGhost(e) {
  const g = ghostEl.value
  if (!g) return
  g.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 12}px)`
  g.classList.add('on')
}
function hideGhost() {
  ghostEl.value?.classList.remove('on')
}

function rowClass(row) {
  const h = dropHint.value
  const out = {
    nested: row.depth > 0,
    pulse: pulseKey.value === row.key
  }
  if (!h) return out
  if (row.key === h.key) {
    out['drop-into'] = h.zone === 'into'
    out['drop-before'] = h.zone === 'before'
    out['drop-after'] = h.zone === 'after'
  }
  if (h.people && (row.kind === 'person' || row.kind === 'hint')) {
    out['in-drop'] = row.folderId === h.folderId
  }
  return out
}

// ── Colours ─────────────────────────────────────────────────────────────────
// Roster colours follow the Style Studio's shared gender palette (and the
// gender slot's gradient position), like the graph's nodes — not a fixed blue/pink.
function genderColor(p) {
  if (store.isInk)
    return p.gender === 'male' ? '#3d5a73' : p.gender === 'female' ? '#a2496a' : '#6e6a61'
  return nodeColor(p.gender, store.graphSettings, p.gender_t)
}

function avatarGradient(p) {
  if (store.isInk) return inkAvatarBg(p.gender)
  if (store.isMedieval) return medievalAvatarBg(p.gender, p.id) // their coat of arms
  const c = nodeColor(p.gender, store.graphSettings, p.gender_t)
  return `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 68%, #000))`
}
</script>

<style scoped>
.right-sidebar {
  background: var(--surface);
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 10px 10px 16px;
  min-height: 48px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--border);
}
.sidebar-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.sidebar-tools {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.sidebar-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--t1);
}

.search-wrap {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.person-list {
  flex: 1 1 0;
  overflow-y: auto;
  padding: 8px;
  /* Composite the scroller (Chrome won't for a transparent one below 1.5×). */
  will-change: scroll-position;
  border-radius: 10px;
  transition: box-shadow 0.12s;
}
/* A folder dragged onto empty space goes to the top level. */
.person-list.drop-root {
  box-shadow: inset 0 0 0 2px rgba(var(--accent-rgb), 0.5);
}

.person-list-body {
  position: relative;
}

.roster-row {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  box-sizing: border-box;
}

/* Indent guides: a hairline under each ancestor folder's chevron. */
.roster-row.nested::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: -3px; /* through the gap below the row */
  left: 11px;
  width: calc(var(--depth) * 14px - 10px);
  background: linear-gradient(90deg, var(--border) 0 1px, transparent 1px) 0 0 / 14px 100% repeat-x;
  pointer-events: none;
}

.person-card {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.13s;
}

.person-card:hover {
  background: var(--hover);
}

.person-card.selected {
  background: var(--adim);
  outline: 1px solid rgba(var(--accent-rgb), 0.3);
}

.person-card:focus-visible,
.person-card.selected:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -1px;
}

/* People in the folder a drag would drop them into. */
.roster-row.in-drop .person-card,
.roster-row.in-drop .folder-hint {
  background: rgba(var(--accent-rgb), 0.07);
}

.avatar {
  display: block;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
  overflow: hidden;
  position: relative;
}

.avatar-icon {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
  fill: rgba(255, 255, 255, 0.92);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.person-info {
  display: block;
  flex: 1;
  min-width: 0;
}

.person-name {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.person-name.unnamed {
  color: var(--t3);
  font-style: italic;
  font-weight: 500;
}

.person-meta {
  display: block;
  font-size: 12px;
  color: var(--t2);
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.person-occ {
  color: var(--t3);
}

.person-location {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 11px;
  color: var(--t3);
  margin-top: 1px;
}
.person-location-text {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gender-dot {
  display: block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  opacity: 0.75;
}

/* Special statuses: small kind icons in the anomaly's colour. */
.anomaly-badges {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.anomaly-badge {
  --c: var(--accent);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--t1);
  background: color-mix(in srgb, var(--c) 26%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
}
.anomaly-more {
  font-size: 11px;
  font-weight: 700;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}

/* "On the graph now" (Time Travel can take people off it). */
.graph-badge {
  display: flex;
  flex-shrink: 0;
  color: var(--accent-text);
}

/* ── Folder rows ── */
.folder-row {
  position: relative;
  display: flex;
  align-items: center;
  height: 100%;
  border-radius: 8px;
  transition:
    background 0.13s,
    box-shadow 0.13s;
}
.folder-row:hover {
  background: var(--hover);
}

.folder-main {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px 0 4px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t1);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.folder-main:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -2px;
}

.folder-chevron {
  flex-shrink: 0;
  color: var(--t3);
  transition: transform 0.16s var(--ease-out);
}
.folder-row.open .folder-chevron {
  transform: rotate(90deg);
}

.folder-glyph {
  display: flex;
  flex-shrink: 0;
  color: var(--t3);
}

.folder-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.folder-row.unfiled .folder-name {
  color: var(--t2);
  font-weight: 500;
}

.folder-count {
  flex-shrink: 0;
  min-width: 20px;
  padding: 1px 6px;
  border-radius: 10px;
  background: var(--hover);
  color: var(--t2);
  font-size: 11px;
  font-weight: 600;
  text-align: center;
}

/* The ⋯ button: shown on hover / keyboard focus (always on touch screens). */
.folder-more {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-xs);
  height: var(--ctl-xs);
  margin-right: 4px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--t2);
  cursor: pointer;
  opacity: 0;
}
.folder-row:hover .folder-more,
.folder-row:focus-within .folder-more {
  opacity: 1;
}
@media (hover: none) {
  .folder-more {
    opacity: 1;
  }
}
.folder-more:hover {
  background: var(--surface);
  color: var(--t1);
}
.folder-more:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -1px;
}

.folder-hint {
  display: flex;
  align-items: center;
  height: 100%;
  padding: 0 12px 0 30px;
  border-radius: 8px;
  color: var(--t3);
  font-size: var(--fs-xs);
  font-style: italic;
}

/* Drop targets */
.roster-row.drop-into .folder-row {
  background: rgba(var(--accent-rgb), 0.14);
  box-shadow: inset 0 0 0 2px rgba(var(--accent-rgb), 0.6);
}
.roster-row.drop-before .folder-row,
.roster-row.drop-after .folder-row {
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.25);
}
.roster-row.drop-before::after,
.roster-row.drop-after::after {
  content: '';
  position: absolute;
  left: calc(var(--depth) * 14px + 4px);
  right: 4px;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
  pointer-events: none;
}
.roster-row.drop-before::after {
  top: -2px;
}
.roster-row.drop-after::after {
  bottom: -2px;
}

@media (prefers-reduced-motion: no-preference) {
  .roster-row.pulse .folder-row {
    animation: folder-pulse 0.9s var(--ease-out);
  }
}
@keyframes folder-pulse {
  0% {
    background: rgba(var(--accent-rgb), 0.28);
  }
  100% {
    background: transparent;
  }
}

/* The drag ghost (teleported to <body>). */
.roster-ghost {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 10000;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 4px 10px 4px 8px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--t1);
  box-shadow: var(--shadow-lg);
  border: 1px solid var(--border);
  font-size: var(--fs-sm);
  font-weight: 600;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.12s;
}
.roster-ghost.on {
  opacity: 1;
}
.roster-ghost-label {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px 20px;
  gap: 8px;
}

.empty-icon {
  display: flex;
  color: var(--t3);
}

.empty-text {
  font-size: 12.5px;
  color: var(--t3);
}

.sidebar-footer {
  padding: 10px 12px;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}
.sidebar-add {
  width: 100%;
  gap: 6px;
}
.sidebar-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}
.sidebar-group-label {
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--t2);
}
.sidebar-group-select {
  min-height: var(--ctl-sm);
  padding: 0 8px;
  border: 1px solid var(--control-border);
  border-radius: var(--r-sm, 6px);
  background: var(--surface);
  color: var(--t1);
  font: inherit;
  font-size: var(--fs-sm);
}

/* ── 水墨 ink theme: the roster is a paper list; names are brushed, the
   selected one carries a cinnabar mark, hovers bloom like wet ink ──────── */
:root[data-theme='ink'] .right-sidebar {
  background: transparent;
}
:root[data-theme='ink'] .sidebar-header {
  border-bottom-color: transparent;
  background: linear-gradient(rgba(28, 26, 23, 0.32), rgba(28, 26, 23, 0.32)) 12px 100% /
    calc(100% - 24px) 1px no-repeat;
}
:root[data-theme='ink'] .sidebar-title {
  font-size: 19px;
}
:root[data-theme='ink'] .search-wrap {
  border-bottom-color: rgba(48, 36, 20, 0.12);
}
:root[data-theme='ink'] .search-wrap :deep(.sf-input) {
  font-size: 13.5px;
  background: none;
  box-shadow: none;
}
:root[data-theme='ink'] .person-card {
  border-radius: 3px;
  background: radial-gradient(closest-side, rgba(40, 30, 18, 0.08), transparent) 30% 50% / 0% 0%
    no-repeat;
  transition: background-size 0.55s var(--ease-out);
}
:root[data-theme='ink'] .person-card:hover {
  background-size: 190% 260%;
}
:root[data-theme='ink'] .person-card.selected {
  outline: none;
  background:
    linear-gradient(90deg, rgba(179, 53, 42, 0.1), rgba(179, 53, 42, 0.02) 70%, transparent),
    transparent;
  box-shadow: inset 3px 0 0 var(--accent);
}
:root[data-theme='ink'] .person-card.selected:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -1px;
}
:root[data-theme='ink'] .avatar {
  box-shadow:
    0 0 0 2px var(--surface),
    0 0 0 3px rgba(48, 36, 20, 0.16);
}
:root[data-theme='ink'] .avatar-icon {
  fill: rgba(251, 244, 230, 0.88);
}
:root[data-theme='ink'] .person-name {
  font-family: var(--font-brush);
  font-size: 16px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
:root[data-theme='ink'] .person-name.unnamed {
  font-family: var(--font);
  font-size: 13px;
}
:root[data-theme='ink'] .gender-dot {
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .folder-row,
:root[data-theme='ink'] .folder-main {
  border-radius: 3px;
}
:root[data-theme='ink'] .folder-name {
  font-family: var(--font-ink-label);
  font-size: 14px;
  letter-spacing: 0.02em;
}
:root[data-theme='ink'] .folder-count {
  background: none;
  box-shadow: inset 0 0 0 1px rgba(48, 36, 20, 0.2);
  border-radius: 3px;
}
:root[data-theme='ink'] .roster-row.nested::before {
  background-image: linear-gradient(90deg, rgba(48, 36, 20, 0.14) 0 1px, transparent 1px);
}
:root[data-theme='ink'] .empty-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 70px;
  height: 70px;
}
:root[data-theme='ink'] .empty-icon .ui-icon {
  width: 22px;
  height: 22px;
}
:root[data-theme='ink'] .empty-icon::before {
  content: '';
  position: absolute;
  inset: 0;
  background-color: var(--ink-black);
  -webkit-mask: var(--ink-enso) center / contain no-repeat;
  mask: var(--ink-enso) center / contain no-repeat;
  animation: ink-enso-draw 1.4s var(--ease-out) both;
}
:root[data-theme='ink'] .sidebar-footer {
  border-top-color: rgba(48, 36, 20, 0.14);
}
</style>
