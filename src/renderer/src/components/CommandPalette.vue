<template>
  <Transition name="cp">
    <div v-if="open" class="cp-backdrop ink-veil" @click.self="close">
      <div
        ref="panelRef"
        class="cp-panel ink-mount ink-unroll ink-rollers"
        role="dialog"
        aria-modal="true"
        :aria-label="t('a11y.palette.title')"
      >
        <div class="cp-search-row">
          <SearchField
            ref="inputRef"
            v-model="query"
            class="cp-search"
            size="lg"
            :placeholder="t('commands.searchPh')"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.page-down.prevent="move(8)"
            @keydown.page-up.prevent="move(-8)"
            @keydown.enter.prevent="pick(flat[cursor], $event)"
            @keydown.escape="close"
          />
          <kbd class="cp-kbd">Esc</kbd>
        </div>
        <div
          :id="LIST_ID"
          ref="listEl"
          class="cp-results"
          role="listbox"
          :aria-label="t('a11y.palette.results')"
        >
          <template v-for="sec in sections" :key="sec.id">
            <div v-if="sec.items.length" class="cp-section" role="presentation">
              {{ sec.title }}
            </div>
            <div
              v-for="item in sec.items"
              :id="optId(item)"
              :key="item.key"
              class="cp-item"
              :class="{ active: item.index === cursor, 'cp-cmd': item.kind === 'cmd' }"
              role="option"
              tabindex="-1"
              :aria-selected="item.index === cursor"
              @mousedown.prevent
              @mouseenter="cursor = item.index"
              @focus="cursor = item.index"
              @click="pick(item, $event)"
            >
              <template v-if="item.kind === 'cmd'">
                <span class="cp-cmd-icon" aria-hidden="true">
                  <UiIcon :name="item.cmd.icon" :size="15" />
                </span>
                <span class="cp-name">{{ item.cmd.label }}</span>
                <kbd v-if="item.cmd.keys" class="cp-keys">{{ item.cmd.keys }}</kbd>
              </template>
              <template v-else>
                <span class="cp-dot" :style="{ background: personColor(item.person) }"></span>
                <span class="cp-name">{{ item.person.name || t('commands.unnamed') }}</span>
                <span class="cp-meta">
                  <template v-if="item.person.birth?.year">{{
                    t('commands.born', { year: item.person.birth.year })
                  }}</template>
                  <template v-if="item.person.birth?.year && item.person.occupation"> · </template>
                  {{ item.person.occupation }}
                </span>
              </template>
            </div>
          </template>
          <div v-if="!flat.length" class="cp-empty">{{ t('commands.noMatches') }}</div>
        </div>
        <div class="cp-foot" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> {{ t('commands.footMove') }}</span>
          <span><kbd>Enter</kbd> {{ t('commands.footOpen') }}</span>
          <span><kbd>Shift</kbd>+<kbd>Enter</kbd> {{ t('commands.footSelect') }}</span>
        </div>
        <div class="sr-only" role="status" aria-live="polite">
          {{ t('a11y.palette.count', { n: flat.length }) }}
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { defaultNameLabel } from '../lib/dataLabels'
import { DOC_TOPICS } from './docs/docsCatalog'
import { promptRenameProject } from '../lib/menus'
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useModalA11y } from '../lib/a11y'
import { useMainStore } from '../store/index.js'
import SearchField from './ui/SearchField.vue'
import UiIcon from './ui/UiIcon.js'
import { useI18n } from '../i18n'
import { rankPeople, rankCommands } from '../lib/paletteSearch'
import { nodeColor } from './graph/linkHelpers.js'

// ⌘K / Ctrl+K command palette: jump to anyone, or run a command (switch view,
// add a person, theme, undo/redo, save…) without hunting for its button —
// every command shows its own shortcut, so the palette doubles as the app's
// keyboard cheat sheet. Picking a person opens their profile (Shift+Enter
// only selects them). App.vue hands in the actions it owns (save, undo…).
const props = defineProps({
  /** { save, undo, redo, exportImage, projects, browse, home } — all optional. */
  actions: { type: Object, default: () => ({}) },
  /** Hotkey gate from App.vue (overlays / auth / curtain) — true = blocked. */
  blocked: { type: Function, default: null }
})

const store = useMainStore()
const { t } = useI18n()

const open = ref(false)
const query = ref('')
const cursor = ref(0)
const inputRef = ref(null)
const listEl = ref(null)
const panelRef = ref(null)
const LIST_ID = 'cp-listbox'
const MOD = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl'

// Esc is handled on the search input itself, so no onClose here.
useModalA11y(panelRef)

const optId = (item) => `cp-opt-${item.key}`

// The shared SearchField pins role="searchbox"; this palette is a combobox over
// a listbox, so the input is re-roled and wired to the active option here.
function syncCombobox() {
  const input = inputRef.value?.el
  if (!input) return
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-haspopup', 'listbox')
  input.setAttribute('aria-expanded', flat.value.length ? 'true' : 'false')
  input.setAttribute('aria-controls', LIST_ID)
  const active = flat.value[cursor.value]
  if (active) input.setAttribute('aria-activedescendant', optId(active))
  else input.removeAttribute('aria-activedescendant')
}

// ── The command catalog (rebuilt only while the palette is open) ───────────
const VIEW_ORDER = ['graph', 'directory', 'relationships', 'timeline', 'groups', 'map', 'character']

const commands = computed(() => {
  if (!open.value) return []
  const a = props.actions
  const list = []
  const views = VIEW_ORDER.filter((v) => store.caps.views.includes(v))
  views.forEach((v, i) => {
    if (v === store.activeView) return
    list.push({
      id: 'view:' + v,
      icon: v,
      label: t('commands.goTo', { view: t('rail.' + v) }),
      keywords: [t('rail.' + v)],
      keys: i < 9 ? `Alt+${i + 1}` : '',
      run: () => (store.activeView = v)
    })
  })
  if (!store.readOnly) {
    list.push({
      id: 'add',
      icon: 'add',
      label: t('rail.addPerson'),
      keywords: [store.noun],
      keys: 'Alt+N',
      run: () => store.openForm()
    })
    list.push({
      id: 'new-anomaly',
      icon: 'sparkles',
      label: t('anomalies.new'),
      keywords: [t('anomalies.title'), t('anomalies.give')],
      run: () => store.openAnomalyEditor({})
    })
  }
  // Custom calendars (components/calendars/CalendarEditor.vue)
  list.push({
    id: 'calendars',
    icon: 'calendar-days',
    label: t('calendars.menu'),
    keywords: [t('calendars.palette.keywords')],
    run: () => store.openCalendars({})
  })
  // Sources & citations (components/sources/SourcesLibrary.vue)
  list.push({
    id: 'sources',
    icon: 'library',
    label: t('sources.library.open'),
    keywords: [t('sources.library.title'), t('sources.palette.keywords')],
    run: () => store.openSources({})
  })
  list.push({
    id: 'certainty-lens',
    icon: 'circle-dashed',
    label: store.certaintyLens ? t('sources.lens.off') : t('sources.lens.on'),
    keywords: [t('sources.lens.name'), t('sources.palette.lensKeywords')],
    run: () => {
      store.setCertaintyLens(!store.certaintyLens)
      store.activeView = 'graph'
    }
  })
  if (!store.readOnly && a.undo && store.historyStatus.canUndo) {
    list.push({
      id: 'undo',
      icon: 'undo-2',
      label: t('topbar.undo'),
      keys: `${MOD}+Z`,
      run: a.undo
    })
  }
  if (!store.readOnly && a.redo && store.historyStatus.canRedo) {
    list.push({
      id: 'redo',
      icon: 'redo-2',
      label: t('topbar.redo'),
      keys: `${MOD}+Y`,
      run: a.redo
    })
  }
  if (!store.readOnly && a.save) {
    list.push({
      id: 'save',
      icon: 'save',
      label: t('projectMenu.save'),
      keywords: [t('projectMenu.saveHint')],
      keys: `${MOD}+S`,
      run: a.save
    })
  }
  if (store.caps.style !== 'none') {
    list.push({
      id: 'style',
      icon: 'style',
      label: t('commands.openStyle'),
      keywords: [t('rail.style')],
      run: () => store.toggleSettings(true)
    })
  }
  list.push({
    id: 'theme',
    icon: store.isLightTheme ? 'moon' : 'sun',
    label: store.isLightTheme ? t('topbar.darkMode') : t('topbar.lightMode'),
    keywords: [t('commands.theme')],
    run: () => store.setTheme(store.isLightTheme ? 'dark' : 'light')
  })
  list.push({
    id: 'ink',
    icon: 'brush',
    label: store.isInk ? t('topbar.inkOff') : t('topbar.inkOn'),
    keywords: [t('commands.theme')],
    run: () => store.toggleInk()
  })
  list.push({
    id: 'medieval',
    icon: 'castle',
    label: store.isMedieval ? t('topbar.medievalOff') : t('topbar.medievalOn'),
    keywords: [t('commands.theme')],
    run: () => store.toggleMedieval()
  })
  if (a.projects) {
    list.push({
      id: 'projects',
      icon: 'folder',
      label: t('topbar.projectsHint'),
      keywords: [t('topbar.projects')],
      run: a.projects
    })
  }
  if (a.browse && !store.readOnly) {
    list.push({
      id: 'browse',
      icon: 'browse',
      label: t('browse.buttonHint'),
      keywords: [t('browse.button')],
      run: a.browse
    })
  }
  if (a.exportImage && (!store.readOnly || store.visiting?.canExport)) {
    list.push({
      id: 'export',
      icon: 'image',
      label: t('topbar.exportImage'),
      keywords: [t('topbar.export')],
      run: a.exportImage
    })
  }
  list.push({
    id: 'settings',
    icon: 'settings',
    label: t('topbar.settingsHint'),
    keywords: [t('topbar.settings')],
    run: () => store.openAppSettings('general')
  })
  if (!store.readOnly && store.activeProject) {
    list.push({
      id: 'rename-project',
      icon: 'pencil',
      label: t('ctx.project.rename'),
      keywords: [t('topbar.projects'), defaultNameLabel(store.activeProject.name)],
      run: () => promptRenameProject(store.activeProjectId)
    })
  }
  list.push({
    id: 'docs',
    icon: 'book-open',
    label: t('docs.page.open'),
    keywords: [t('commands.help'), t('docs.page.eyebrow')],
    keys: '?',
    run: () => store.openDocs()
  })
  list.push({
    id: 'shortcuts',
    icon: 'keyboard',
    label: t('help.shortcuts.title'),
    keywords: [t('commands.help')],
    run: () => store.openDocs('shortcuts#global')
  })
  // Every handbook topic, findable by its title and summary.
  for (const tp of DOC_TOPICS) {
    list.push({
      id: 'docs:' + tp.id,
      icon: tp.icon,
      label: t('ctx.learnAbout', { topic: t(`docs.topics.${tp.id}.title`) }),
      keywords: [t(`docs.topics.${tp.id}.title`), t(`docs.topics.${tp.id}.summary`)],
      run: () => store.openDocs(tp.id)
    })
  }
  return list
})

// ── Results: commands + people, one flat keyboard order ────────────────────
const sections = computed(() => {
  const q = query.value
  // With no query the palette opens on a few view jumps + everyone; typing
  // narrows both lists.
  const cmds = rankCommands(commands.value, q, q.trim() ? 6 : 5)
  const people = rankPeople(store.persons, q, 50)
  let index = 0
  const cmdItems = cmds.map((cmd) => ({ kind: 'cmd', key: 'c-' + cmd.id, cmd, index: index++ }))
  const personItems = people.map((person) => ({
    kind: 'person',
    key: 'p-' + person.id,
    person,
    index: index++
  }))
  return [
    { id: 'cmds', title: t('commands.sectionActions'), items: cmdItems },
    { id: 'people', title: t('commands.sectionPeople'), items: personItems }
  ]
})
const flat = computed(() => sections.value.flatMap((s) => s.items))

watch(query, () => {
  cursor.value = 0
})
watch([open, flat, cursor], () => nextTick(syncCombobox), { flush: 'post' })

function move(delta) {
  const n = flat.value.length
  if (!n) return
  // Arrows wrap; page jumps clamp at the ends.
  if (Math.abs(delta) === 1) cursor.value = (cursor.value + delta + n) % n
  else cursor.value = Math.max(0, Math.min(n - 1, cursor.value + delta))
  nextTick(() => {
    listEl.value?.querySelector('.cp-item.active')?.scrollIntoView({ block: 'nearest' })
  })
}

function pick(item, e) {
  if (!item) return
  close()
  if (item.kind === 'cmd') {
    item.cmd.run()
    return
  }
  // Shift+Enter / Shift+click: just select (the views centre on it) — no profile.
  store.selectPerson(item.person.id, { modal: !e?.shiftKey })
}

function show() {
  open.value = true
  query.value = ''
  cursor.value = 0
  nextTick(() => inputRef.value?.focus())
}

function close() {
  open.value = false
}

const personColor = (p) => nodeColor(p.gender, store.graphSettings, p.gender_t)

function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
    if (!open.value && props.blocked?.()) return
    e.preventDefault()
    open.value ? close() : show()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

defineExpose({ show })
</script>

<style scoped>
.cp-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  z-index: 200;
  display: flex;
  justify-content: center;
  padding-top: 12vh;
}

.cp-panel {
  width: min(560px, calc(100vw - 32px));
  max-height: 64vh;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  align-self: flex-start;
}

.cp-search-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
}

.cp-search {
  flex: 1;
}

.cp-kbd {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--t3);
}

.cp-results {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}

.cp-section {
  padding: 8px 10px 4px;
  font-size: var(--fs-xs);
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--t3);
  user-select: none;
}

.cp-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 34px;
  padding: 6px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t2);
  font-size: 13px;
  font-family: var(--font);
  cursor: pointer;
  text-align: left;
}

.cp-item.active {
  background: var(--adim);
  color: var(--t1);
}

.cp-cmd-icon {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 6px;
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
}

.cp-keys {
  margin-left: auto;
  flex-shrink: 0;
  font-size: var(--fs-xs);
  color: var(--t3);
}

.cp-dot {
  width: 8px;
  height: 8px;
  margin: 0 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.cp-name {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cp-meta {
  margin-left: auto;
  font-size: 12px;
  color: var(--t3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 45%;
}

.cp-empty {
  padding: 18px;
  text-align: center;
  font-size: 13px;
  color: var(--t3);
}

/* Key legend along the bottom edge */
.cp-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  padding: 7px 14px;
  border-top: 1px solid var(--border);
  font-size: var(--fs-xs);
  color: var(--t3);
  user-select: none;
}
.cp-foot kbd {
  margin: 0 2px;
  font-size: var(--fs-xs);
}

.cp-enter-active,
.cp-leave-active {
  transition: opacity 0.15s ease;
}
.cp-enter-active .cp-panel {
  transition: transform 0.22s var(--ease-out);
}

.cp-enter-from,
.cp-leave-to {
  opacity: 0;
}
.cp-enter-from .cp-panel {
  transform: translateY(-8px) scale(0.985);
}

@media (prefers-reduced-motion: reduce) {
  .cp-enter-from .cp-panel {
    transform: none;
  }
}

/* ── 水墨 ink theme: a small hanging scroll unrolls to search on; the row
   under the cursor is marked by a cinnabar stroke and a soft wash ─────── */
:root[data-theme='ink'] .cp-panel {
  position: relative;
  overflow: visible;
}
:root[data-theme='ink'] .cp-search-row {
  border-bottom: none;
  background: linear-gradient(rgba(28, 26, 23, 0.28), rgba(28, 26, 23, 0.28)) 14px 100% /
    calc(100% - 28px) 1px no-repeat;
  padding: 14px 16px;
}
:root[data-theme='ink'] .cp-search :deep(.sf-input) {
  font-size: 17px;
}
:root[data-theme='ink'] .cp-search :deep(.sf-input)::placeholder {
  font-style: italic;
}
:root[data-theme='ink'] .cp-kbd {
  font-family: var(--font-ink-label);
  font-variant: small-caps;
  border-radius: 2px;
  border-color: rgba(48, 36, 20, 0.25);
}
:root[data-theme='ink'] .cp-section {
  font-family: var(--font-ink-label);
  font-variant: small-caps;
  text-transform: lowercase;
  letter-spacing: 0.12em;
  font-size: 12.5px;
}
:root[data-theme='ink'] .cp-item {
  position: relative;
  border-radius: 2px;
  background: radial-gradient(closest-side, rgba(40, 30, 18, 0.09), transparent) 30% 50% / 0% 0%
    no-repeat;
  transition: background-size 0.45s var(--ease-out);
}
:root[data-theme='ink'] .cp-item.active {
  background-color: transparent;
  background-size: 160% 300%;
}
:root[data-theme='ink'] .cp-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 22%;
  bottom: 22%;
  width: 3px;
  background: var(--accent);
  border-radius: 2px 1px 3px 1px;
  transform: scaleY(0);
  transition: transform 0.3s var(--ease-out);
}
:root[data-theme='ink'] .cp-item.active::before {
  transform: scaleY(1);
}
:root[data-theme='ink'] .cp-cmd-icon {
  border-radius: 3px 4px 2px 5px;
  background: transparent;
  box-shadow: inset 0 0 0 1px rgba(179, 53, 42, 0.45);
}
:root[data-theme='ink'] .cp-dot {
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .cp-name {
  font-family: var(--font-brush);
  font-size: 17px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
:root[data-theme='ink'] .cp-cmd .cp-name {
  font-family: var(--font-ink-label);
  font-size: 14px;
  font-weight: 600;
}
:root[data-theme='ink'] .cp-meta {
  font-size: 12.5px;
  font-style: italic;
}
:root[data-theme='ink'] .cp-empty {
  font-family: var(--font-brush);
  font-size: 16px;
}
:root[data-theme='ink'] .cp-foot {
  border-top-color: rgba(48, 36, 20, 0.14);
  font-style: italic;
}

/* ── Medieval codex: rubricated section heads, lapis command glyphs ─────── */
:root[data-theme='medieval'] .cp-section {
  font-family: var(--font-caps);
  letter-spacing: 0.1em;
  color: var(--med-vermilion, var(--t3));
}
:root[data-theme='medieval'] .cp-cmd-icon {
  border-radius: 2px;
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.35);
}
</style>
