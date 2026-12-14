<template>
  <!-- The lore page editor: a calm writing surface (Markdown subset, shared/
       lore.ts) with a small toolbar, a live preview beside it (or a Write /
       Preview toggle when narrow) and a [[ link autocomplete for people,
       events and eras. Keyboard-first: Ctrl+B / I / K, Ctrl+S or Ctrl+Enter
       saves, Esc asks before dropping edits. The parent persists `save`. -->
  <Teleport to="body">
    <Transition name="le" appear>
      <div v-if="open" class="le-overlay ink-veil" @pointerdown.self="requestClose">
        <div
          ref="dialogEl"
          class="le ink-mount ink-unroll"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="uid + '-title'"
          @keydown="onDialogKey"
        >
          <header class="le-head">
            <span class="le-head-ic" aria-hidden="true"
              ><UiIcon name="book-open" :size="17"
            /></span>
            <div class="le-head-text">
              <h2 :id="uid + '-title'" class="le-title">{{ title || t('lore.editor.title') }}</h2>
              <p v-if="subtitle" class="le-sub">{{ subtitle }}</p>
            </div>
            <div class="seg le-modes" role="group" :aria-label="t('lore.editor.layout')">
              <button
                v-for="m in modes"
                :key="m"
                type="button"
                class="seg-btn"
                :class="{ active: mode === m }"
                :aria-pressed="mode === m"
                @click="mode = m"
              >
                {{ t('lore.editor.' + m) }}
              </button>
            </div>
            <button
              type="button"
              class="icon-btn le-x"
              :title="t('lore.editor.cancel')"
              :aria-label="t('lore.editor.cancel')"
              @click="requestClose"
            >
              <UiIcon name="x" :size="16" />
            </button>
          </header>

          <div class="le-toolbar" role="toolbar" :aria-label="t('lore.editor.toolbar')">
            <button
              v-for="b in tools"
              :key="b.id"
              type="button"
              class="le-tool"
              :class="{ 'le-tool-gap': b.gap }"
              :title="b.title"
              :aria-label="b.title"
              :disabled="mode === 'preview'"
              @mousedown.prevent
              @click="b.run"
            >
              <UiIcon :name="b.icon" :size="15" :stroke="2.1" />
            </button>
            <span class="le-tool-hint">{{ t('lore.editor.mentionHint') }}</span>
          </div>

          <div class="le-body" :class="'le-mode-' + mode">
            <div v-show="mode !== 'preview'" class="le-write">
              <textarea
                ref="ta"
                v-model="text"
                class="le-ta"
                spellcheck="true"
                :aria-label="t('lore.editor.source')"
                :placeholder="t('lore.editor.placeholder')"
                aria-autocomplete="list"
                :aria-expanded="!!ac"
                :aria-controls="ac ? uid + '-ac' : undefined"
                :aria-activedescendant="ac && acItems.length ? uid + '-ac-' + acIndex : undefined"
                @input="onInput"
                @keydown="onTaKey"
                @click="syncAc"
                @keyup="onTaKeyUp"
                @scroll="ac = ac && { ...ac }"
                @blur="onTaBlur"
              ></textarea>
              <div
                v-if="ac"
                :id="uid + '-ac'"
                class="le-ac"
                role="listbox"
                :aria-label="t('lore.editor.acTitle')"
                :style="acStyle"
                @mousedown.prevent
              >
                <div class="le-ac-head">
                  {{ t('lore.editor.acTitle') }}
                  <span v-if="ac.q" class="le-ac-q">“{{ ac.q }}”</span>
                </div>
                <template v-for="(it, i) in acItems" :key="it.kind + it.id">
                  <div v-if="it.first" class="le-ac-sec">{{ t('lore.editor.ac.' + it.kind) }}</div>
                  <div
                    :id="uid + '-ac-' + i"
                    v-clickable
                    class="le-ac-item"
                    :class="{ active: i === acIndex }"
                    role="option"
                    tabindex="-1"
                    :aria-selected="i === acIndex"
                    :style="it.color ? { '--lc': it.color } : null"
                    @pointerenter="acIndex = i"
                    @click="pick(it)"
                  >
                    <span v-if="it.kind === 'person'" class="le-ac-av" aria-hidden="true">
                      <img v-if="it.img" :src="it.img" alt="" draggable="false" />
                      <template v-else>{{ initialsOf(it.name) }}</template>
                    </span>
                    <span v-else class="le-ac-ic" aria-hidden="true"
                      ><UiIcon :name="it.icon" :size="13"
                    /></span>
                    <span class="le-ac-name">{{ it.name }}</span>
                    <span v-if="it.sub" class="le-ac-sub">{{ it.sub }}</span>
                  </div>
                </template>
                <div v-if="!acItems.length" class="le-ac-none">
                  {{ t('lore.editor.acNone', { q: ac.q }) }}
                </div>
                <div class="le-ac-foot">{{ t('lore.editor.acHint') }}</div>
              </div>
            </div>
            <div
              v-show="mode !== 'write'"
              class="le-preview"
              :aria-label="t('lore.editor.preview')"
            >
              <LoreRender
                v-if="previewSrc.trim()"
                :source="previewSrc"
                drop-cap
                compact
                :interactive="false"
              />
              <p v-else class="le-empty">{{ t('lore.editor.empty') }}</p>
            </div>
          </div>

          <footer class="le-foot">
            <span class="le-count" :class="{ 'le-over': over }">
              {{ t('lore.editor.words', { n: words }) }}
              <template v-if="over"> · {{ t('lore.editor.tooLong', { max: maxLabel }) }}</template>
            </span>
            <span class="le-help">{{ t('lore.editor.help') }}</span>
            <span class="le-spacer"></span>
            <button type="button" class="btn btn-ghost btn-sm" @click="requestClose">
              {{ t('lore.editor.cancel') }}
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :class="{ 'is-loading': saving }"
              :disabled="over || saving"
              @click="save"
            >
              <UiIcon name="check" :size="14" />
              {{ t('lore.editor.save') }} <kbd>Ctrl S</kbd>
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { api } from '../../api'
import { useModalA11y } from '../../lib/a11y'
import { confirmDialog } from '../../lib/dialogs.js'
import {
  LORE_MAX,
  friendlyLinkMarkup,
  fromFriendlySource,
  loreWordCount,
  toFriendlySource
} from '../../../../shared/lore'
import { useLoreLookup } from './useLore.js'
import { eventKind } from '../../../../shared/chronicle'
import { defaultNameLabel } from '../../lib/dataLabels'
import { buildSearchIndex, topMatches } from '../people/personSearch'
import { fmtDate, initialsOf } from '../profile/profileFormat'
import { caretOffset } from './caret.js'
import UiIcon from '../ui/UiIcon.js'
import LoreRender from './LoreRender.vue'

const props = defineProps({
  open: { type: Boolean, default: true },
  /** The page source to start from. */
  value: { type: String, default: '' },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  saving: { type: Boolean, default: false },
  /** Leave this person out of the link suggestions (the page's own subject). */
  selfId: { type: String, default: '' }
})
const emit = defineEmits(['save', 'close'])

const store = useMainStore()
const { t } = useI18n()
const uid = 'le-' + Math.random().toString(36).slice(2, 8)

const dialogEl = ref(null)
const ta = ref(null)
useModalA11y(dialogEl, { onClose: requestClose, initialFocus: '.le-ta' })

// The writer sees friendly links ([[Dorothy Anderson]]); `idMap` (this
// session's page links + autocomplete picks) turns them back into id links on
// save and for the preview.
const lookup = useLoreLookup()
let idMap = new Map()
function friendly(v) {
  const f = toFriendlySource(v || '', lookup.value)
  idMap = f.map
  return f.text
}
const text = ref(friendly(props.value))
let initial = text.value
watch(
  () => props.value,
  (v) => {
    if (text.value !== initial) return
    text.value = friendly(v)
    initial = text.value
  }
)
const stored = (v) => fromFriendlySource(v, idMap)
const dirty = computed(() => text.value !== initial)

// ── Layout ──────────────────────────────────────────────────────────────────
const wide = ref(typeof window !== 'undefined' ? window.innerWidth >= 960 : true)
const modes = computed(() => (wide.value ? ['write', 'split', 'preview'] : ['write', 'preview']))
const mode = ref(wide.value ? 'split' : 'write')
function onResize() {
  wide.value = window.innerWidth >= 960
  if (!wide.value && mode.value === 'split') mode.value = 'write'
}
window.addEventListener('resize', onResize)

// ── Live preview (debounced: a 100k page re-parses at most every 140 ms) ────
const previewSrc = ref(stored(text.value))
let previewTimer = 0
watch(text, (v) => {
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => (previewSrc.value = stored(v)), v.length > 20000 ? 400 : 140)
})
const words = computed(() => loreWordCount(previewSrc.value))
// ids make the stored page longer than what's shown: judge the debounced stored form too
const over = computed(() => text.value.length > LORE_MAX || previewSrc.value.length > LORE_MAX)
const maxLabel = LORE_MAX.toLocaleString()

// ── Editing primitives (execCommand keeps the textarea's own Ctrl+Z) ────────
function replaceRange(start, end, str, selStart, selEnd) {
  const el = ta.value
  if (!el) return
  el.focus()
  el.setSelectionRange(start, end)
  let ok = false
  try {
    ok = document.execCommand('insertText', false, str)
  } catch {
    ok = false
  }
  if (!ok) {
    el.setRangeText(str, start, end, 'end')
    text.value = el.value
  }
  if (selStart != null) el.setSelectionRange(selStart, selEnd ?? selStart)
}

function wrap(before, after, placeholder) {
  const el = ta.value
  if (!el) return
  const s = el.selectionStart
  const e = el.selectionEnd
  const sel = el.value.slice(s, e)
  // Toggle off when the selection is already wrapped.
  const v = el.value
  if (sel && v.slice(s - before.length, s) === before && v.slice(e, e + after.length) === after) {
    replaceRange(s - before.length, e + after.length, sel, s - before.length, e - before.length)
    return
  }
  const inner = sel || placeholder
  replaceRange(s, e, before + inner + after, s + before.length, s + before.length + inner.length)
}

/** Prefix every line the selection touches (toggle off if all have it). */
function prefixLines(make, test) {
  const el = ta.value
  if (!el) return
  const v = el.value
  const s = el.selectionStart
  const e = el.selectionEnd
  const from = v.lastIndexOf('\n', s - 1) + 1
  let to = v.indexOf('\n', e > s && v[e - 1] === '\n' ? e - 1 : e)
  if (to < 0) to = v.length
  const lines = v.slice(from, to).split('\n')
  const allOn = lines.every((l) => test.test(l))
  const next = lines.map((l, i) => (allOn ? l.replace(test, '') : make(i) + l.replace(test, '')))
  const out = next.join('\n')
  replaceRange(from, to, out, from, from + out.length)
}

const tools = computed(() => [
  {
    id: 'b',
    icon: 'bold',
    title: t('lore.editor.bold'),
    run: () => wrap('**', '**', t('lore.editor.boldPh'))
  },
  {
    id: 'i',
    icon: 'italic',
    title: t('lore.editor.italic'),
    run: () => wrap('*', '*', t('lore.editor.italicPh'))
  },
  {
    id: 'h',
    icon: 'heading',
    title: t('lore.editor.heading'),
    gap: true,
    run: () => prefixLines(() => '## ', /^#{1,6} +/)
  },
  {
    id: 'ul',
    icon: 'list',
    title: t('lore.editor.list'),
    run: () => prefixLines(() => '- ', /^[-*+] +/)
  },
  {
    id: 'ol',
    icon: 'list-ordered',
    title: t('lore.editor.numbered'),
    run: () => prefixLines((i) => `${i + 1}. `, /^\d{1,9}[.)] +/)
  },
  {
    id: 'q',
    icon: 'quote',
    title: t('lore.editor.quote'),
    run: () => prefixLines(() => '> ', /^> ?/)
  },
  { id: 'hr', icon: 'minus', title: t('lore.editor.rule'), run: insertRule },
  { id: 'a', icon: 'link', title: t('lore.editor.link'), gap: true, run: insertWebLink },
  { id: 'm', icon: 'link-2', title: t('lore.editor.mention'), run: startMention }
])

function insertRule() {
  const el = ta.value
  if (!el) return
  const s = el.selectionStart
  const v = el.value
  const lead = s === 0 || v[s - 1] === '\n' ? (s > 1 && v[s - 2] !== '\n' ? '\n' : '') : '\n\n'
  const str = lead + '---\n\n'
  replaceRange(s, el.selectionEnd, str, s + str.length)
}
function insertWebLink() {
  const el = ta.value
  if (!el) return
  const s = el.selectionStart
  const e = el.selectionEnd
  const label = el.value.slice(s, e) || t('lore.editor.linkPh')
  const url = 'https://'
  const str = `[${label}](${url})`
  // select the URL so typing replaces it
  const at = s + label.length + 3
  replaceRange(s, e, str, at, at + url.length)
}
function startMention() {
  const el = ta.value
  if (!el) return
  const s = el.selectionStart
  const sel = el.value.slice(s, el.selectionEnd)
  replaceRange(s, el.selectionEnd, '[[' + sel, s + 2 + sel.length)
  syncAc()
}

// Enter on a list line continues the list; on an empty item it ends it.
function continueList(e) {
  const el = ta.value
  if (el.selectionStart !== el.selectionEnd) return false
  const v = el.value
  const s = el.selectionStart
  const from = v.lastIndexOf('\n', s - 1) + 1
  const line = v.slice(from, s)
  const m = /^(\s*)([-*+]|(\d{1,9})([.)]))( +)(.*)$/.exec(line)
  const q = !m && /^(> ?)(.*)$/.exec(line)
  if (!m && !q) return false
  e.preventDefault()
  if (q) {
    if (!q[2].trim()) replaceRange(from, s, '', from)
    else replaceRange(s, s, '\n> ', s + 3)
    return true
  }
  if (!m[6].trim()) {
    replaceRange(from, s, '', from) // empty item: end the list
    return true
  }
  const marker = m[3] ? `${Number(m[3]) + 1}${m[4]}` : m[2]
  const str = '\n' + m[1] + marker + m[5]
  replaceRange(s, s, str, s + str.length)
  return true
}

// ── [[ autocomplete ─────────────────────────────────────────────────────────
const ac = ref(null) // { start, q, x, y }
const acIndex = ref(0)
const searchIndex = computed(() => buildSearchIndex(store.persons))

function syncAc() {
  const el = ta.value
  if (!el || el.selectionStart !== el.selectionEnd) {
    ac.value = null
    return
  }
  const caret = el.selectionStart
  const before = el.value.slice(Math.max(0, caret - 90), caret)
  const at = before.lastIndexOf('[[')
  const q = at < 0 ? null : before.slice(at + 2)
  if (q == null || q.length > 60 || /[\]\n|[]/.test(q)) {
    ac.value = null
    return
  }
  const start = caret - q.length - 2
  if (!ac.value || ac.value.start !== start) acIndex.value = 0
  const { x, y, line } = caretOffset(el, start)
  ac.value = { start, q, x, y, line }
}

const acItems = computed(() => {
  if (!ac.value) return []
  const q = ac.value.q.trim().toLowerCase()
  const exclude = props.selfId ? new Set([props.selfId]) : undefined
  const people = topMatches(searchIndex.value, q, q ? 6 : 5, exclude).map((p) => ({
    kind: 'person',
    id: p.id,
    name: p.name || t('personForm.unnamed'),
    img: p.primary_image ? api.getImageUrl(p.primary_image) || '' : '',
    sub: p.birth?.year ? `${fmtDate(p.birth)}${p.death?.year ? '–' + fmtDate(p.death) : ''}` : ''
  }))
  const match = (s) => !q || (s || '').toLowerCase().includes(q)
  const events = store.events
    .filter((e) => match(defaultNameLabel(e.title)))
    .slice(0, 3)
    .map((e) => {
      const k = eventKind(e.kind)
      return {
        kind: 'event',
        id: e.id,
        name: defaultNameLabel(e.title),
        icon: e.icon || k.icon,
        color: e.color || k.color,
        sub: fmtDate(e.date)
      }
    })
  const eras = store.eras
    .filter((e) => match(defaultNameLabel(e.name)))
    .slice(0, 3)
    .map((e) => ({
      kind: 'era',
      id: e.id,
      name: defaultNameLabel(e.name),
      icon: e.icon || 'diamond',
      color: e.color,
      sub: fmtDate(e.start)
    }))
  const out = [...people, ...events, ...eras]
  out.forEach((it, i) => (it.first = i === 0 || out[i - 1].kind !== it.kind))
  return out
})
watch(acItems, (items) => {
  if (acIndex.value >= items.length) acIndex.value = Math.max(0, items.length - 1)
})

const acStyle = computed(() => {
  const a = ac.value
  const el = ta.value
  if (!a || !el) return {}
  const w = 300
  const left = Math.max(8, Math.min(el.clientWidth - w - 8, a.x - el.scrollLeft))
  const top = a.y - el.scrollTop + a.line + 6
  // flip above the caret when the list would run off the bottom
  const flip = top + 300 > el.clientHeight && a.y - el.scrollTop > 220
  return flip
    ? { left: left + 'px', bottom: el.clientHeight - (a.y - el.scrollTop) + 6 + 'px' }
    : { left: left + 'px', top: top + 'px' }
})

function pick(it) {
  const el = ta.value
  const a = ac.value
  if (!el || !a) return
  const caret = el.selectionStart
  // swallow a "]]" the writer already typed after the query
  const end = el.value.slice(caret, caret + 2) === ']]' ? caret + 2 : caret
  const str = friendlyLinkMarkup(idMap, it.kind, it.id, it.name)
  ac.value = null
  replaceRange(a.start, end, str, a.start + str.length)
}

// ── Keys ────────────────────────────────────────────────────────────────────
function onTaKey(e) {
  if (ac.value) {
    const n = acItems.value.length
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault()
      acIndex.value = (acIndex.value + 1) % n
      return
    }
    if (e.key === 'ArrowUp' && n) {
      e.preventDefault()
      acIndex.value = (acIndex.value - 1 + n) % n
      return
    }
    if ((e.key === 'Enter' || e.key === 'Tab') && n && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      pick(acItems.value[acIndex.value])
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      ac.value = null
      return
    }
  }
  const mod = (e.ctrlKey || e.metaKey) && !e.altKey
  if (mod && !e.shiftKey && e.key.toLowerCase() === 'b') {
    e.preventDefault()
    wrap('**', '**', t('lore.editor.boldPh'))
  } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'i') {
    e.preventDefault()
    wrap('*', '*', t('lore.editor.italicPh'))
  } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    insertWebLink()
  } else if (e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey) {
    continueList(e)
  }
}
function onTaKeyUp(e) {
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) syncAc()
  if (!ac.value && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) syncAc()
}
function onInput() {
  syncAc()
}
function onTaBlur() {
  // let a click on a suggestion land first (mousedown is prevented there)
  setTimeout(() => {
    if (document.activeElement !== ta.value) ac.value = null
  }, 0)
}

function onDialogKey(e) {
  const mod = (e.ctrlKey || e.metaKey) && !e.altKey
  const k = e.key.toLowerCase()
  if ((mod && k === 's') || (mod && e.key === 'Enter')) {
    // Ours, not the app's checkpoint save.
    e.preventDefault()
    e.stopPropagation()
    save()
  }
}

// ── Save / close ────────────────────────────────────────────────────────────
function save() {
  if (over.value || props.saving) return
  const out = stored(text.value)
  if (out.length > LORE_MAX) return
  emit('save', out)
}

let asking = false
async function requestClose() {
  if (asking) return
  if (!dirty.value) {
    emit('close')
    return
  }
  asking = true
  const ok = await confirmDialog({
    title: t('lore.editor.discardTitle'),
    message: t('lore.editor.discardText'),
    confirmLabel: t('lore.editor.discard'),
    cancelLabel: t('lore.editor.keep'),
    tone: 'danger',
    icon: 'book-open'
  })
  asking = false
  if (ok) emit('close')
  else nextTick(() => ta.value?.focus())
}

onBeforeUnmount(() => {
  clearTimeout(previewTimer)
  window.removeEventListener('resize', onResize)
})
</script>

<style scoped>
.le-overlay {
  position: fixed;
  inset: 0;
  /* above the full-screen profile (100) and the person form (200/400) */
  z-index: 500;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(8, 10, 18, 0.5);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
}
.le {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(1180px, 100%);
  height: min(780px, calc(100vh - 40px));
  border-radius: var(--r-xl);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.le-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px 10px 18px;
}
.le-head-ic {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: var(--accent-text);
  background: var(--adim);
  border: 1px solid rgba(var(--accent-rgb), 0.4);
}
.le-head-text {
  flex: 1;
  min-width: 0;
}
.le-title {
  margin: 0;
  font-size: var(--fs-lg, 16px);
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.le-sub {
  margin: 1px 0 0;
  color: var(--t2);
  font-size: var(--fs-sm, 12.5px);
}
.le-modes .seg-btn {
  height: var(--ctl-sm, 28px);
}

.le-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 14px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
.le-tool {
  display: grid;
  place-items: center;
  width: var(--ctl-sm, 28px);
  height: var(--ctl-sm, 28px);
  border: 1px solid transparent;
  border-radius: var(--r-sm, 6px);
  background: transparent;
  color: var(--t2);
  cursor: pointer;
  transition:
    background-color var(--dur) ease,
    color var(--dur) ease;
}
.le-tool:hover:not(:disabled) {
  background: var(--hover);
  color: var(--t1);
}
.le-tool:disabled {
  color: var(--t3);
  cursor: default;
}
.le-tool-gap {
  margin-left: 10px;
}
.le-tool-hint {
  margin-left: auto;
  color: var(--t3);
  font-size: var(--fs-xs, 11px);
}

.le-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr;
}
.le-mode-split {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.le-write {
  position: relative;
  min-height: 0;
  display: flex;
}
.le-ta {
  flex: 1;
  width: 100%;
  min-height: 0;
  margin: 0;
  padding: 20px 24px 40px;
  border: 0;
  resize: none;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  font-size: 14.5px;
  line-height: 1.7;
  tab-size: 4;
  outline: none;
}
.le-ta:focus-visible {
  box-shadow: inset 0 0 0 2px var(--focus-color);
}
.le-ta::placeholder {
  color: var(--t3);
}
.le-preview {
  min-height: 0;
  overflow-y: auto;
  padding: 22px 30px 40px;
  background: color-mix(in srgb, var(--elevated) 55%, var(--surface));
}
.le-mode-split .le-preview {
  border-left: 1px solid var(--border);
}
.le-mode-preview .le-preview {
  display: flex;
  justify-content: center;
}
.le-empty {
  margin: 0;
  color: var(--t3);
  font-style: italic;
}

/* [[ autocomplete */
.le-ac {
  position: absolute;
  z-index: 3;
  width: 300px;
  max-height: 300px;
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--r-lg);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  transform-origin: top left;
  animation: le-pop 0.2s var(--ease-spring) both;
}
@keyframes le-pop {
  from {
    opacity: 0;
    transform: scale(0.92) translateY(-4px);
  }
}
.le-ac-head {
  padding: 4px 8px 6px;
  color: var(--t2);
  font-size: var(--fs-xs, 11px);
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.le-ac-q {
  color: var(--t1);
  letter-spacing: 0;
  text-transform: none;
}
.le-ac-sec {
  padding: 6px 8px 3px;
  color: var(--t3);
  font-size: var(--fs-xs, 11px);
  font-weight: 650;
}
.le-ac-item {
  --lc: var(--accent);
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 8px;
  border-radius: var(--r-md, 8px);
  cursor: pointer;
}
.le-ac-item.active {
  background: var(--adim);
}
.le-ac-av,
.le-ac-ic {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  overflow: hidden;
  font-size: 11px;
  font-weight: 700;
  background: color-mix(in srgb, var(--accent) 20%, var(--elevated));
}
.le-ac-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.le-ac-ic {
  border-radius: 7px;
  color: var(--lc);
  background: color-mix(in srgb, var(--lc) 18%, var(--elevated));
}
.le-ac-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
.le-ac-sub {
  flex-shrink: 0;
  color: var(--t2);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.le-ac-none {
  padding: 8px;
  color: var(--t2);
  font-size: 12.5px;
}
.le-ac-foot {
  margin-top: 4px;
  padding: 6px 8px 2px;
  border-top: 1px solid var(--border);
  color: var(--t3);
  font-size: var(--fs-xs, 11px);
}

.le-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--border);
}
.le-count {
  color: var(--t2);
  font-size: var(--fs-sm, 12px);
  font-variant-numeric: tabular-nums;
}
.le-over {
  color: var(--danger-text);
}
.le-help {
  color: var(--t3);
  font-size: var(--fs-xs, 11px);
}
.le-spacer {
  flex: 1;
}
.le-foot kbd {
  margin-left: 4px;
}

/* open / close */
.le-enter-active,
.le-leave-active {
  transition: opacity var(--dur-slow, 0.3s) var(--ease-out);
}
.le-enter-active .le,
.le-leave-active .le {
  transition: transform var(--dur-slow, 0.3s) var(--ease-spring);
}
.le-enter-from,
.le-leave-to {
  opacity: 0;
}
.le-enter-from .le,
.le-leave-to .le {
  transform: translateY(14px) scale(0.98);
}

@media (max-width: 720px) {
  .le-help,
  .le-tool-hint {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .le-ac {
    animation: none;
  }
  .le-enter-active,
  .le-leave-active,
  .le-enter-active .le,
  .le-leave-active .le {
    transition: none;
  }
}

/* 水墨 ink: a sheet of paper on its mount */
:root[data-theme='ink'] .le-ta {
  font-family: var(--font-ink-serif);
  font-size: 15.5px;
}
:root[data-theme='ink'] .le-title {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 19px;
}
:root[data-theme='ink'] .le-preview {
  background: transparent;
}
/* Medieval: the title is a rubric */
:root[data-theme='medieval'] .le-title {
  font-family: var(--font-gothic);
  font-weight: 400;
  font-size: 19px;
  color: var(--med-vermilion);
}
:root[data-theme='medieval'] .le-ta {
  font-family: var(--font-codex-serif);
  font-size: 15.5px;
}
</style>
