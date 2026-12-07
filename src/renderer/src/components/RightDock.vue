<template>
  <!-- Collapsed: a slim strip with just the expand handle -->
  <aside v-if="collapsed" class="right-dock collapsed">
    <button
      type="button"
      class="dock-collapse"
      :title="t('dock.expand')"
      :aria-label="t('dock.expand')"
      @click="$emit('toggle-collapse')"
    >
      <UiIcon name="chevron-left" :size="16" />
    </button>
  </aside>

  <aside v-else class="right-dock">
    <div class="dock-tabs">
      <div v-tablist class="dock-tablist" role="tablist" :aria-label="t('dock.inspector')">
        <button
          id="dock-tab-inspector"
          type="button"
          role="tab"
          class="dock-tab"
          :class="{ active: store.inspectorTab === 'inspector' }"
          :aria-selected="store.inspectorTab === 'inspector'"
          aria-controls="dock-panel"
          @click="store.inspectorTab = 'inspector'"
        >
          {{ t('dock.inspector') }}
        </button>
        <button
          id="dock-tab-directory"
          type="button"
          role="tab"
          class="dock-tab"
          :class="{ active: store.inspectorTab === 'directory' }"
          :aria-selected="store.inspectorTab === 'directory'"
          aria-controls="dock-panel"
          @click="store.inspectorTab = 'directory'"
        >
          {{ t('rail.directory') }}
        </button>
      </div>
      <button
        type="button"
        class="dock-collapse"
        :title="t('dock.collapse')"
        :aria-label="t('dock.collapse')"
        @click="$emit('toggle-collapse')"
      >
        <UiIcon name="chevron-right" :size="16" />
      </button>
    </div>

    <!-- Inspector: the selected entity's details + quick edit -->
    <div
      v-if="store.inspectorTab === 'inspector'"
      id="dock-panel"
      class="dock-body inspector"
      role="tabpanel"
      aria-labelledby="dock-tab-inspector"
    >
      <template v-if="person">
        <div class="insp-hero" @contextmenu="onPersonMenu($event, person.id)">
          <div class="insp-avatar" :style="{ background: avatarGradient(person) }">
            <img
              v-if="person.primary_image && imageUrl(person.primary_image)"
              class="insp-avatar-img"
              :src="imageUrl(person.primary_image)"
              alt=""
            />
            <span v-else class="insp-initials">{{ initials(person.name) }}</span>
          </div>
          <div class="insp-name">{{ person.name || t('directory.common.unnamed') }}</div>
          <div class="insp-dates">
            <template v-if="person.birth?.year || person.death?.year">
              {{ person.birth?.year || '?' }}
              <template v-if="person.death?.year"> – {{ person.death.year }}</template>
            </template>
            <template v-else>{{ t('dock.noDates') }}</template>
          </div>
        </div>

        <div class="insp-fields">
          <div v-if="person.occupation" class="insp-field">
            <span class="insp-label">{{ t('data.fields.occupation') }}</span
            >{{ person.occupation }}
          </div>
          <div v-if="person.location" class="insp-field">
            <span class="insp-label">{{ t('data.fields.location') }}</span
            >{{ person.location }}
          </div>
          <div v-if="person.bio" class="insp-field insp-bio">
            <span class="insp-label">{{ t('data.fields.bio') }}</span
            >{{ person.bio }}
          </div>
        </div>

        <!-- Family: direct ties as chips — one click walks the tree -->
        <div v-if="kinGroups.length || kin.others" class="insp-section insp-kin">
          <div class="insp-label">{{ t('dock.family') }}</div>
          <div v-for="g in kinGroups" :key="g.key" class="kin-row">
            <span class="kin-role">{{ g.label }}</span>
            <span class="kin-chips">
              <button
                v-for="p in g.people"
                :key="p.id"
                type="button"
                class="chip kin-chip"
                :title="t('dock.selectKin', { name: p.name || t('directory.common.unnamed') })"
                @click="store.selectPerson(p.id, { modal: false })"
                @contextmenu="onPersonMenu($event, p.id)"
              >
                <span class="kin-dot" :style="{ background: dotColor(p) }"></span>
                <span class="kin-name">{{ p.name || t('directory.common.unnamed') }}</span>
              </button>
              <span v-if="g.more" class="kin-more">+{{ g.more }}</span>
            </span>
          </div>
          <div v-if="kin.others" class="kin-others">
            {{ t('dock.otherTies', { n: kin.others }) }}
          </div>
        </div>

        <div v-if="store.caps.tags && !store.readOnly" class="insp-section">
          <div class="insp-label">{{ t('dock.tags') }}</div>
          <TagChipsEditor :entity-id="person.id" />
        </div>

        <div class="insp-actions">
          <button type="button" class="btn btn-ghost btn-sm" @click="store.selectPerson(person.id)">
            {{ t('dock.openProfile') }}
          </button>
          <button
            v-if="!store.readOnly"
            type="button"
            class="btn btn-primary btn-sm"
            @click="store.openForm(person)"
          >
            <UiIcon name="pencil" :size="14" />
            {{ t('dock.edit') }}
          </button>
        </div>
      </template>

      <div v-else class="insp-empty">
        <div class="insp-empty-icon">
          <UiIcon name="mouse-pointer-click" :size="28" :stroke="1.6" />
        </div>
        <div class="insp-empty-text">
          {{ t('dock.emptyHint') }}
        </div>
      </div>
    </div>

    <!-- Directory: the searchable, draggable roster -->
    <RightSidebar
      v-else
      id="dock-panel"
      class="dock-body"
      role="tabpanel"
      aria-labelledby="dock-tab-directory"
    />
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useMainStore } from '../store/index.js'
import { useI18n } from '../i18n'
import { api } from '../api'
import RightSidebar from './RightSidebar.vue'
import TagChipsEditor from './TagChipsEditor.vue'
import { inkAvatarBg } from './ui/inkChrome'
import { medievalAvatarBg } from '../lib/medievalArt'
import { nodeColor } from './graph/linkHelpers.js'
import { closeKin } from '../lib/closeKin'
import UiIcon from './ui/UiIcon.js'
import { openContextMenu } from '../lib/contextMenu'
import { personMenu } from '../lib/menus'

// The tabbed, collapsible right dock: Inspector (selection details + quick
// edit) and Directory (the draggable member roster, dragged onto a canvas to
// place/assign).
const store = useMainStore()
const { t } = useI18n()

defineProps({ collapsed: { type: Boolean, default: false } })
defineEmits(['toggle-collapse'])

const person = computed(() => store.selectedPerson)

// Right-click the inspected person or a family chip: the shared person menu.
function onPersonMenu(e, id) {
  if (e.defaultPrevented || !id) return
  const m = personMenu(id)
  openContextMenu(e, m.items, m.header)
}

// ── Family strip (lib/closeKin.ts): only computed while the Inspector shows
// someone, one pass over the bonds + one over the people.
const KIN_CAP = 8
const kin = computed(() =>
  store.inspectorTab === 'inspector' && person.value
    ? closeKin(person.value.id, store.relationships, store.relTypeRoles)
    : { parents: [], partners: [], children: [], siblings: [], others: 0 }
)
const kinGroups = computed(() => {
  const k = kin.value
  const groups = [
    { key: 'parents', ids: k.parents },
    { key: 'partners', ids: k.partners },
    { key: 'siblings', ids: k.siblings },
    { key: 'children', ids: k.children }
  ].filter((g) => g.ids.length)
  if (!groups.length) return []
  const want = new Set(groups.flatMap((g) => g.ids.slice(0, KIN_CAP)))
  const byId = new Map()
  for (const p of store.persons) if (want.has(p.id)) byId.set(p.id, p)
  return groups.map((g) => ({
    key: g.key,
    label: t('dock.kin.' + g.key),
    people: g.ids
      .slice(0, KIN_CAP)
      .map((id) => byId.get(id))
      .filter(Boolean),
    more: Math.max(0, g.ids.length - KIN_CAP)
  }))
})
function dotColor(p) {
  return nodeColor(p.gender, store.graphSettings, p.gender_t)
}

function imageUrl(filename) {
  return api.getImageUrl(filename) || ''
}

function initials(name) {
  return (name || '?')
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

// The Style Studio's shared gender palette (as on the graph's nodes).
function avatarGradient(p) {
  if (store.isInk) return inkAvatarBg(p.gender)
  if (store.isMedieval) return medievalAvatarBg(p.gender, p.id) // their coat of arms
  const c = nodeColor(p.gender, store.graphSettings, p.gender_t)
  return `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 68%, #000))`
}
</script>

<style scoped>
.right-dock {
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border-left: 1px solid var(--border);
  min-width: 0;
  overflow: hidden;
}

.right-dock.collapsed {
  align-items: center;
  padding-top: 8px;
}

.dock-tabs {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 8px 0;
  border-bottom: 1px solid var(--border);
}

.dock-tablist {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.dock-tab {
  flex: 1;
  padding: 7px 10px 9px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--t3);
  font-size: 12.5px;
  font-weight: 600;
  font-family: var(--font);
  cursor: pointer;
  transition:
    color 0.12s,
    border-color 0.12s;
}

.dock-tab:hover {
  color: var(--t1);
}

.dock-tab.active {
  color: var(--accent-text);
  border-bottom-color: var(--accent);
}

.dock-collapse {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  flex-shrink: 0;
}
.dock-tabs .dock-collapse {
  margin-bottom: 4px;
}

.dock-collapse:hover {
  background: var(--hover);
  color: var(--t1);
}

.dock-body {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ── Inspector ── */
.inspector {
  overflow-y: auto;
  padding: 16px 14px;
  gap: 14px;
}

.insp-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}

.insp-avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.insp-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.insp-initials {
  font-size: 20px;
  font-weight: 700;
  color: #fff;
}

.insp-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--t1);
}

.insp-dates {
  font-size: 12.5px;
  color: var(--t3);
}

.insp-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.insp-field {
  font-size: 13px;
  color: var(--t2);
}

.insp-bio {
  white-space: pre-wrap;
}

.insp-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
  margin-bottom: 3px;
}

.insp-section {
  display: flex;
  flex-direction: column;
}

.insp-kin {
  gap: 6px;
}
.kin-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.kin-role {
  flex: 0 0 64px;
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--t3);
}
.kin-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}
.kin-chip {
  max-width: 100%;
  min-height: var(--ctl-xs);
  padding: 0 9px 0 7px;
}
.kin-name {
  overflow: hidden;
  text-overflow: ellipsis;
}
.kin-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.kin-more,
.kin-others {
  font-size: var(--fs-xs);
  color: var(--t3);
  align-self: center;
}

.insp-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: center;
  padding-top: 4px;
}

.insp-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  text-align: center;
  padding: 24px;
}

.insp-empty-icon {
  display: flex;
  color: var(--t3);
}

.insp-empty-text {
  font-size: 12.5px;
  color: var(--t3);
  line-height: 1.6;
  max-width: 200px;
}

/* ── 水墨 ink theme: the dock is a side panel of the mount — paper with a
   silk band along its inner edge; the active tab is underlined by a brush ── */
:root[data-theme='ink'] .right-dock {
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  border-left-color: var(--ink-mount-line);
  box-shadow:
    inset 4px 0 0 var(--ink-silk),
    inset 5px 0 0 rgba(58, 42, 22, 0.18);
}
:root[data-theme='ink'] .dock-tabs {
  border-bottom-color: rgba(48, 36, 20, 0.14);
  padding-left: 12px;
}
:root[data-theme='ink'] .dock-tab {
  position: relative;
  border-bottom: none;
  font-family: var(--font-ink-label);
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
}
:root[data-theme='ink'] .dock-tab::after {
  content: '';
  position: absolute;
  left: 14%;
  right: 14%;
  bottom: 1px;
  height: 6px;
  background-color: var(--accent);
  -webkit-mask: var(--ink-underline) center / 100% 100% no-repeat;
  mask: var(--ink-underline) center / 100% 100% no-repeat;
  clip-path: inset(0 100% 0 0);
  transition: clip-path 0.5s var(--ease-out);
}
:root[data-theme='ink'] .dock-tab.active::after {
  clip-path: inset(0 0 0 0);
}
:root[data-theme='ink'] .dock-tab:hover:not(.active)::after {
  background-color: rgba(28, 26, 23, 0.3);
  clip-path: inset(0 0 0 0);
}
:root[data-theme='ink'] .dock-collapse {
  border-radius: 3px;
}
:root[data-theme='ink'] .insp-avatar {
  box-shadow:
    0 0 0 3px var(--surface),
    0 0 0 4px rgba(48, 36, 20, 0.2);
}
:root[data-theme='ink'] .insp-initials {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 24px;
  color: #fbf4e6;
}
:root[data-theme='ink'] .insp-name {
  font-family: var(--font-brush);
  font-size: 22px;
  font-weight: 400;
}
:root[data-theme='ink'] .insp-label {
  font-family: var(--font-ink-label);
  font-size: 12.5px;
  font-weight: 600;
  font-variant: small-caps;
  text-transform: lowercase;
  letter-spacing: 0.12em;
}
:root[data-theme='ink'] .insp-field {
  font-size: 13.5px;
}
:root[data-theme='ink'] .insp-empty-icon {
  position: relative;
  width: 84px;
  height: 84px;
  display: grid;
  place-items: center;
  color: var(--accent-text);
}
:root[data-theme='ink'] .insp-empty-icon .ui-icon {
  width: 24px;
  height: 24px;
}
:root[data-theme='ink'] .insp-empty-icon::before {
  content: '';
  position: absolute;
  inset: 0;
  background-color: var(--ink-black);
  -webkit-mask: var(--ink-enso) center / contain no-repeat;
  mask: var(--ink-enso) center / contain no-repeat;
  animation: ink-enso-draw 1.4s var(--ease-out) both;
}
:root[data-theme='ink'] .insp-empty-text {
  font-size: 13px;
}
</style>
