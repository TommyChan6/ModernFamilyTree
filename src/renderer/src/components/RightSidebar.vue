<template>
  <aside class="right-sidebar">
    <!-- Header -->
    <div class="sidebar-header">
      <h2 class="sidebar-title">{{ t('rail.directory') }}</h2>
      <span class="badge">{{ store.personCount }}</span>
    </div>

    <!-- Search -->
    <div class="search-wrap">
      <SearchField v-model="searchQuery" size="sm" :placeholder="t('directory.toolbar.search')" />
    </div>

    <!-- Person List (virtualized: only rows near the viewport are in the DOM) -->
    <div ref="listEl" class="person-list" @scroll.passive="onScroll" @contextmenu="onRowMenu">
      <div
        class="person-list-body"
        role="list"
        :aria-label="t('rail.directory')"
        :style="{ height: totalH + 'px' }"
      >
        <div
          v-for="row in visiblePersons"
          :key="row.p.id"
          class="person-row"
          role="listitem"
          :aria-setsize="filteredPersons.length"
          :aria-posinset="row.i + 1"
          :style="{ transform: `translateY(${row.y}px)`, height: row.h + 'px' }"
        >
          <button
            type="button"
            class="person-card"
            :class="{ selected: store.selectedPersonId === row.p.id }"
            :data-person-id="row.p.id"
            :aria-current="store.selectedPersonId === row.p.id ? 'true' : undefined"
            draggable="true"
            @click="store.selectPerson(row.p.id)"
            @dragstart="onDragStart(row.p, $event)"
            @dragend="store.draggingPersonId = null"
          >
            <span class="avatar" :style="{ background: avatarGradient(row.p) }">
              <img
                v-if="row.p.primary_image && imageUrl(row.p.primary_image)"
                class="avatar-img"
                :src="imageUrl(row.p.primary_image)"
                alt=""
              />
              <svg v-else class="avatar-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path :d="PERSON_ICON_PATH" transform="translate(-5.28 -2.16) scale(1.44)" />
              </svg>
            </span>
            <span class="person-info">
              <span class="person-name" :class="{ unnamed: !row.p.name }">
                {{ row.p.name || t('directory.common.unnamed') }}
              </span>
              <span class="person-meta">
                <span v-if="row.p.birth?.year">{{
                  t('directory.common.born', { year: row.p.birth.year })
                }}</span>
                <span v-if="row.p.birth?.year && row.p.occupation"> · </span>
                <span v-if="row.p.occupation" class="person-occ">{{ row.p.occupation }}</span>
              </span>
              <span v-if="row.p.location" class="person-location">
                <UiIcon name="map-pin" :size="12" />
                <span class="person-location-text">{{ row.p.location }}</span>
              </span>
            </span>
            <span class="gender-dot" :style="{ background: genderColor(row.p) }"></span>
          </button>
        </div>
      </div>

      <div v-if="filteredPersons.length === 0" class="empty-state">
        <div class="empty-icon"><UiIcon name="user" :size="28" :stroke="1.6" /></div>
        <div class="empty-text">{{ t('dock.noPeopleFound') }}</div>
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
  </aside>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, useId } from 'vue'
import { useMainStore } from '../store/index.js'
import { useI18n } from '../i18n'
import { nounLabel } from '../lib/dataLabels'
import { api } from '../api'
import { inkAvatarBg } from './ui/inkChrome'
import { medievalAvatarBg } from '../lib/medievalArt'
import { nodeColor } from './graph/linkHelpers.js'
import UiIcon from './ui/UiIcon.js'
import SearchField from './ui/SearchField.vue'
import { openContextMenu } from '../lib/contextMenu'
import { personMenu } from '../lib/menus'

const store = useMainStore()
const { t } = useI18n()
const searchQuery = ref('')
const groupSelectId = useId()

// Right-click a roster row: the shared person menu (one delegated listener).
function onRowMenu(e) {
  if (e.defaultPrevented) return
  const id = e.target instanceof Element && e.target.closest('[data-person-id]')?.dataset.personId
  if (!id) return
  if (store.selectedPersonId !== id) store.selectPerson(id, { modal: false })
  const m = personMenu(id)
  openContextMenu(e, m.items, m.header)
}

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

// Dragging a member onto the Factions stage assigns them to the ring they
// are dropped on. The store carries the dragged id (dataTransfer is not
// readable during dragover); a transparent drag image lets the stage draw
// its own ghost.
const BLANK_DRAG_IMG = new Image()
BLANK_DRAG_IMG.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

function onDragStart(person, e) {
  store.draggingPersonId = person.id
  e.dataTransfer.setData('text/plain', person.id)
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setDragImage(BLANK_DRAG_IMG, 0, 0)
}

const filteredPersons = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  if (!q) return store.persons
  return store.persons.filter(
    (p) =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.occupation || '').toLowerCase().includes(q) ||
      (p.location || '').toLowerCase().includes(q)
  )
})

// ── Virtual window (rows with a location line are taller) ───────────────────
const ROW_PLAIN = 57
const ROW_LOC = 71
const OVERSCAN = 200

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
  const list = filteredPersons.value
  const offs = new Float64Array(list.length + 1)
  for (let i = 0; i < list.length; i++) {
    offs[i + 1] = offs[i] + (list[i].location ? ROW_LOC : ROW_PLAIN)
  }
  return offs
})
const totalH = computed(() => offsets.value[filteredPersons.value.length] || 0)

const visiblePersons = computed(() => {
  const list = filteredPersons.value
  const offs = offsets.value
  const n = list.length
  const top = Math.max(0, scrollTop.value - OVERSCAN)
  const bottom = scrollTop.value + viewH.value + OVERSCAN
  let lo = 0,
    hi = n
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (offs[mid + 1] <= top) lo = mid + 1
    else hi = mid
  }
  const out = []
  for (let i = lo; i < n && offs[i] < bottom; i++) {
    out.push({ p: list[i], i, y: offs[i], h: (list[i].location ? ROW_LOC : ROW_PLAIN) - 3 })
  }
  return out
})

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
})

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
  padding: 14px 16px 10px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--border);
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
}

.person-list-body {
  position: relative;
}

.person-row {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
}

.person-card {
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
