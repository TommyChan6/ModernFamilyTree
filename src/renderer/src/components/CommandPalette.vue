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
            @keydown.enter.prevent="pick(results[cursor])"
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
          <div
            v-for="(p, i) in results"
            :id="optId(p)"
            :key="p.id"
            class="cp-item"
            :class="{ active: i === cursor }"
            role="option"
            :aria-selected="i === cursor"
            @mouseenter="cursor = i"
            @click="pick(p)"
          >
            <span class="cp-dot" :style="{ background: genderColor(p.gender) }"></span>
            <span class="cp-name">{{ p.name || t('commands.unnamed') }}</span>
            <span class="cp-meta">
              <template v-if="p.birth?.year">{{
                t('commands.born', { year: p.birth.year })
              }}</template>
              <template v-if="p.birth?.year && p.occupation"> · </template>
              {{ p.occupation }}
            </span>
          </div>
          <div v-if="!results.length" class="cp-empty">{{ t('commands.noMatches') }}</div>
        </div>
        <div class="sr-only" role="status" aria-live="polite">
          {{ t('a11y.palette.count', { n: results.length }) }}
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useModalA11y } from '../lib/a11y'
import { useMainStore } from '../store/index.js'
import SearchField from './ui/SearchField.vue'
import { useI18n } from '../i18n'

// ⌘K / Ctrl+K command palette: fuzzy-ish jump to any entity. Picking one
// selects it (opening the profile) wherever you are.
const store = useMainStore()
const { t } = useI18n()

const open = ref(false)
const query = ref('')
const cursor = ref(0)
const inputRef = ref(null)
const listEl = ref(null)
const panelRef = ref(null)
const LIST_ID = 'cp-listbox'

// Esc is handled on the search input itself, so no onClose here.
useModalA11y(panelRef)

const optId = (p) => `cp-opt-${p.id}`

// The shared SearchField pins role="searchbox"; this palette is a combobox over
// a listbox, so the input is re-roled and wired to the active option here.
function syncCombobox() {
  const input = inputRef.value?.el
  if (!input) return
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-haspopup', 'listbox')
  input.setAttribute('aria-expanded', results.value.length ? 'true' : 'false')
  input.setAttribute('aria-controls', LIST_ID)
  const active = results.value[cursor.value]
  if (active) input.setAttribute('aria-activedescendant', optId(active))
  else input.removeAttribute('aria-activedescendant')
}

const results = computed(() => {
  const q = query.value.toLowerCase().trim()
  const list = q
    ? store.persons.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.occupation || '').toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q)
      )
    : store.persons
  return list.slice(0, 50)
})

watch(results, () => {
  cursor.value = 0
})
watch([open, results, cursor], () => nextTick(syncCombobox), { flush: 'post' })

function move(delta) {
  if (!results.value.length) return
  cursor.value = (cursor.value + delta + results.value.length) % results.value.length
  nextTick(() => {
    listEl.value?.querySelector('.cp-item.active')?.scrollIntoView({ block: 'nearest' })
  })
}

function pick(person) {
  if (!person) return
  close()
  store.selectPerson(person.id)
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

function genderColor(g) {
  const gs = store.graphSettings
  if (g === 'male') return gs.maleColor
  if (g === 'female') return gs.femaleColor
  return gs.unknownColor
}

function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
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
  width: min(520px, calc(100vw - 32px));
  max-height: 60vh;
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
  overflow-y: auto;
  padding: 6px;
}

.cp-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 10px;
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

.cp-dot {
  width: 8px;
  height: 8px;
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

.cp-enter-active,
.cp-leave-active {
  transition: opacity 0.15s ease;
}

.cp-enter-from,
.cp-leave-to {
  opacity: 0;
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
:root[data-theme='ink'] .cp-dot {
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .cp-name {
  font-family: var(--font-brush);
  font-size: 17px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
:root[data-theme='ink'] .cp-meta {
  font-size: 12.5px;
  font-style: italic;
}
:root[data-theme='ink'] .cp-empty {
  font-family: var(--font-brush);
  font-size: 16px;
}
</style>
