<template>
  <Teleport to="body">
    <Transition name="mv">
      <div
        v-if="rec"
        ref="root"
        class="mv"
        role="dialog"
        aria-modal="true"
        :aria-label="t('media.viewer')"
        @click.self="close"
        @keydown="onKey"
      >
        <div class="mv-card" :class="`mv-k-${rec.kind}`">
          <!-- ── Header ── -->
          <header class="mv-head">
            <span class="mv-kind">
              <UiIcon :name="KIND_ICONS[rec.kind]" :size="14" />
              {{ t(`media.kinds.${rec.kind}`) }}
            </span>
            <div class="mv-titles">
              <h2 class="mv-title">{{ title }}</h2>
              <span class="mv-meta">{{ meta }}</span>
            </div>
            <div v-if="list.length > 1" class="mv-nav">
              <button
                type="button"
                class="icon-btn"
                :title="t('media.prev')"
                :aria-label="t('media.prev')"
                @click="step(-1)"
              >
                <UiIcon name="chevron-left" :size="18" />
              </button>
              <span class="mv-count">{{ pos + 1 }} / {{ list.length }}</span>
              <button
                type="button"
                class="icon-btn"
                :title="t('media.next')"
                :aria-label="t('media.next')"
                @click="step(1)"
              >
                <UiIcon name="chevron-right" :size="18" />
              </button>
            </div>
            <button
              type="button"
              class="icon-btn mv-x"
              :title="t('media.close')"
              :aria-label="t('media.close')"
              @click="close"
            >
              <UiIcon name="x" :size="18" />
            </button>
          </header>

          <!-- ── Stage ── -->
          <div class="mv-stage">
            <div v-if="unavailable" class="mv-empty">
              <UiIcon name="file-x" :size="34" :stroke="1.5" />
              <b>{{ store.readOnly ? t('media.notShared') : t('media.missing') }}</b>
              <span>{{ store.readOnly ? t('media.notSharedText') : t('media.missingText') }}</span>
            </div>
            <AudioStage
              v-else-if="rec.kind === 'audio'"
              ref="audioStage"
              :key="rec.id"
              :item="rec"
            />
            <template v-else-if="rec.kind === 'video'">
              <div v-if="stageError" class="mv-empty">
                <UiIcon name="triangle-alert" :size="34" :stroke="1.5" />
                <b>{{ stageError === 'missing' ? t('media.missing') : t('media.cantPlay') }}</b>
                <span>{{
                  stageError === 'missing' ? t('media.missingText') : t('media.cantPlayText')
                }}</span>
              </div>
              <!-- eslint-disable-next-line vuejs-accessibility/media-has-caption -- user-uploaded home films carry no caption track -->
              <video
                v-else-if="url"
                ref="videoEl"
                :key="rec.id"
                class="mv-video"
                :src="url"
                :poster="rec.poster || undefined"
                controls
                playsinline
                preload="metadata"
                @play="onVideoPlay"
                @error="onVideoError"
              ></video>
              <span v-else class="spinner"></span>
            </template>
            <template v-else>
              <div v-if="stageError" class="mv-empty">
                <UiIcon name="file-x" :size="34" :stroke="1.5" />
                <b>{{ t('media.missing') }}</b>
                <span>{{ t('media.missingText') }}</span>
              </div>
              <PdfStage v-else-if="url" :key="rec.id" :url="url" :title="title" />
              <span v-else class="spinner"></span>
            </template>
          </div>

          <!-- ── Details ── -->
          <footer class="mv-foot">
            <form v-if="editing" class="mv-edit" @submit.prevent="saveEdit">
              <label class="mv-field mv-f-title">
                <span>{{ t('media.fieldTitle') }}</span>
                <input v-model="draft.title" class="mv-input" maxlength="200" />
              </label>
              <label class="mv-field mv-f-year">
                <span>{{ t('media.fieldYear') }}</span>
                <input
                  v-model="draft.year"
                  class="mv-input"
                  inputmode="numeric"
                  :placeholder="t('media.yearPlaceholder')"
                />
              </label>
              <label v-if="eventOptions.length" class="mv-field mv-f-event">
                <span>{{ t('media.fieldEvent') }}</span>
                <select v-model="draft.event_id" class="mv-input">
                  <option :value="null">{{ t('media.noEvent') }}</option>
                  <option v-for="ev in eventOptions" :key="ev.id" :value="ev.id">
                    {{ ev.title }}
                  </option>
                </select>
              </label>
              <label class="mv-field mv-f-note">
                <span>{{ t('media.fieldNote') }}</span>
                <textarea
                  v-model="draft.note"
                  class="mv-input"
                  rows="3"
                  maxlength="4000"
                ></textarea>
              </label>
              <div class="mv-edit-actions">
                <button type="button" class="btn btn-ghost btn-sm" @click="editing = false">
                  {{ t('media.cancel') }}
                </button>
                <button type="submit" class="btn btn-primary btn-sm">{{ t('media.save') }}</button>
              </div>
            </form>
            <template v-else>
              <div class="mv-notes">
                <p v-if="rec.note" class="mv-note">{{ rec.note }}</p>
                <span v-if="linkedEvent" class="chip mv-event">
                  <UiIcon name="scroll-text" :size="12" />
                  {{ linkedEvent.title }}
                </span>
              </div>
              <div class="mv-actions">
                <button
                  v-if="!store.readOnly"
                  type="button"
                  class="btn btn-ghost btn-sm"
                  @click="startEdit"
                >
                  <UiIcon name="pencil" :size="14" /> {{ t('media.edit') }}
                </button>
                <button
                  v-if="canOpenExternal"
                  type="button"
                  class="btn btn-ghost btn-sm"
                  @click="openExternal"
                >
                  <UiIcon name="external-link" :size="14" /> {{ t('media.openExternal') }}
                </button>
                <a
                  v-else-if="url && !unavailable"
                  class="btn btn-ghost btn-sm"
                  :href="url"
                  :download="rec.name || title"
                >
                  <UiIcon name="download" :size="14" /> {{ t('media.download') }}
                </a>
                <button
                  v-if="!store.readOnly"
                  type="button"
                  class="btn btn-ghost btn-sm mv-del"
                  @click="remove"
                >
                  <UiIcon name="trash-2" :size="14" /> {{ t('media.delete') }}
                </button>
              </div>
            </template>
            <div class="mv-keys" aria-hidden="true">{{ keysHint }}</div>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import './media.css'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { api } from '../../api'
import { useModalA11y } from '../../lib/a11y'
import { confirmDialog, toast } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import UiIcon from '../ui/UiIcon.js'
import AudioStage from './AudioStage.vue'
import PdfStage from './PdfStage.vue'
import { formatBytes, formatDuration } from '../../../../shared/media'
import { KIND_ICONS, mediaYear, pagesLabel } from './mediaUi'
import { classifyFailure, claimPlayback } from './useAudioPlayer'

const store = useMainStore()
const { t } = useI18n()

const root = ref(null)
const audioStage = ref(null)
const videoEl = ref(null)
const editing = ref(false)
const stageError = ref(null)
const url = ref(null)
let heldRef = null

const byId = computed(() => new Map(store.media.map((m) => [m.id, m])))
const rec = computed(() => (store.mediaViewer ? byId.value.get(store.mediaViewer.id) : null))
const list = computed(() => (store.mediaViewer?.list || []).filter((id) => byId.value.has(id)))
const pos = computed(() => Math.max(0, list.value.indexOf(rec.value?.id)))
const person = computed(() =>
  rec.value ? store.persons.find((p) => p.id === rec.value.person_id) : null
)
const title = computed(() => rec.value?.title || rec.value?.name || t('media.untitled'))
const unavailable = computed(() => !!rec.value && (!rec.value.file || store.readOnly))
const canOpenExternal = computed(() => !!api.openMediaExternal && !unavailable.value)

const meta = computed(() => {
  const m = rec.value
  if (!m) return ''
  const parts = []
  if (person.value?.name) parts.push(person.value.name)
  const y = mediaYear(m)
  if (y) parts.push(y)
  if (m.kind === 'pdf' && m.pages) parts.push(pagesLabel(t, m.pages))
  else if (m.duration) parts.push(formatDuration(m.duration))
  if (m.size) parts.push(formatBytes(m.size))
  return parts.join(' · ')
})

const linkedEvent = computed(() =>
  rec.value?.event_id ? store.events.find((e) => e.id === rec.value.event_id) : null
)
// Events this person takes part in first, then the rest.
const eventOptions = computed(() => {
  const pid = rec.value?.person_id
  const mine = store.events.filter((e) => e.person_ids?.includes(pid))
  const rest = store.events.filter((e) => !e.person_ids?.includes(pid))
  return [...mine, ...rest]
})

const keysHint = computed(() =>
  rec.value?.kind === 'pdf' ? t('media.keysPdf') : t('media.keysPlayer')
)

// ── The file URL (video / PDF; the audio stage resolves its own) ──
function releaseUrl() {
  if (heldRef) api.releaseMediaUrl?.(heldRef)
  heldRef = null
  url.value = null
}
watch(
  () => [rec.value?.id, rec.value?.file, store.readOnly],
  async () => {
    releaseUrl()
    stageError.value = null
    editing.value = false
    const m = rec.value
    if (!m || unavailable.value) return
    const ref0 = m.file
    const u = (await api.getMediaUrl?.(ref0)) ?? null
    // The PDF viewer would print a bare 404 page: ask first (desktop files).
    const gone = !u || (m.kind === 'pdf' && (await classifyFailure(u)) === 'missing')
    if (rec.value?.file !== ref0) {
      if (u) api.releaseMediaUrl?.(ref0)
      return
    }
    heldRef = u ? ref0 : null
    url.value = u
    if (gone && m.kind !== 'audio') stageError.value = 'missing'
  },
  { immediate: true }
)

function onVideoPlay() {
  claimPlayback(() => videoEl.value?.pause())
}
async function onVideoError() {
  stageError.value = await classifyFailure(url.value)
}

// ── Navigation / closing ──
function close() {
  store.closeMediaViewer()
}
function step(d) {
  const ids = list.value
  if (ids.length < 2) return
  const next = ids[(pos.value + d + ids.length) % ids.length]
  store.mediaViewer = { ...store.mediaViewer, id: next }
}
watch(rec, (now, before) => {
  if (!now && before) releaseUrl()
})

useModalA11y(root, { onClose: close, initialFocus: '.mv-x' })

function onKey(e) {
  const tag = e.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (e.key === 'PageDown' || e.key === 'PageUp') {
    e.preventDefault()
    step(e.key === 'PageDown' ? 1 : -1)
    return
  }
  const kind = rec.value?.kind
  if (kind === 'pdf' || unavailable.value) return
  if (e.key === ' ' || e.key === 'Spacebar') {
    if (tag === 'BUTTON' && !e.target.classList.contains('mv-x')) return // a focused button's own press
    e.preventDefault()
    if (kind === 'audio') audioStage.value?.toggle()
    else if (videoEl.value) {
      if (videoEl.value.paused) videoEl.value.play().catch(() => {})
      else videoEl.value.pause()
    }
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    const dir = e.key === 'ArrowRight' ? 1 : -1
    if (kind === 'audio') audioStage.value?.nudge(dir, e.shiftKey)
    else if (videoEl.value) {
      const v = videoEl.value
      const d = Number.isFinite(v.duration) ? v.duration : Infinity
      v.currentTime = Math.max(0, Math.min(d, v.currentTime + dir * (e.shiftKey ? 15 : 5)))
    }
  }
}

// ── Editing ──
const draft = reactive({ title: '', note: '', year: '', event_id: null })
function startEdit() {
  const m = rec.value
  draft.title = m.title || ''
  draft.note = m.note || ''
  draft.year = m.date?.year != null ? String(m.date.year) : ''
  draft.event_id = m.event_id || null
  editing.value = true
  nextTick(() => root.value?.querySelector('.mv-f-title input')?.focus())
}
async function saveEdit() {
  const m = rec.value
  if (!m) return
  const y = String(draft.year).trim()
  const yearNum = y === '' ? null : Number(y)
  if (y !== '' && !Number.isFinite(yearNum)) {
    toast(t('media.badYear'), { tone: 'warning' })
    return
  }
  const date =
    yearNum == null
      ? null
      : m.date && m.date.year === yearNum
        ? m.date
        : {
            year: Math.round(yearNum),
            month: null,
            day: null,
            precision: 'year',
            calendar: 'gregorian'
          }
  const res = await store.updateMedia({
    id: m.id,
    title: draft.title,
    note: draft.note,
    date,
    event_id: draft.event_id
  })
  if (res.success) editing.value = false
  else toast(t('media.failed'), { tone: 'error' })
}

async function remove() {
  const m = rec.value
  if (!m) return
  const ok = await confirmDialog({
    title: t('media.confirmDelete.title'),
    message: t('media.confirmDelete.text', {
      title: title.value,
      name: person.value?.name || t('personModal.them')
    }),
    confirmLabel: t('media.confirmDelete.ok'),
    tone: 'danger'
  })
  if (!ok) return
  const name = title.value
  const res = await store.deleteMedia(m.id)
  if (res.success) undoToast(t('media.deleted', { title: name }), 'media:delete')
}

async function openExternal() {
  const ok = await api.openMediaExternal?.(rec.value.file)
  if (!ok) toast(t('media.missingText'), { tone: 'warning' })
}
</script>

<style scoped>
.mv {
  position: fixed;
  inset: 0;
  z-index: 600;
  display: grid;
  place-items: center;
  padding: 28px;
  background: color-mix(in srgb, var(--bg) 72%, transparent);
  backdrop-filter: blur(10px);
}
.mv-card {
  display: flex;
  flex-direction: column;
  width: min(980px, 100%);
  height: min(760px, 100%);
  border: 1px solid var(--border-strong);
  border-radius: var(--r-xl);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.mv-k-audio {
  height: min(520px, 100%);
}

.mv-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px 12px 20px;
  border-bottom: 1px solid var(--border);
}
.mv-kind {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--r-pill);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  white-space: nowrap;
}
.mv-titles {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.mv-title {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mv-meta {
  font-size: var(--fs-xs);
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.mv-nav {
  display: flex;
  align-items: center;
  gap: 4px;
}
.mv-count {
  min-width: 44px;
  text-align: center;
  font-size: var(--fs-xs);
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}

.mv-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  background: var(--media-desk);
}
.mv-video {
  max-width: 100%;
  max-height: 100%;
  width: 100%;
  height: 100%;
  background: var(--bg);
  object-fit: contain;
}
.mv-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: 360px;
  text-align: center;
  color: var(--t2);
  font-size: var(--fs-sm);
}
.mv-empty b {
  color: var(--t1);
  font-size: var(--fs-md);
}

.mv-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px 16px;
  padding: 12px 20px 14px;
  border-top: 1px solid var(--border);
}
.mv-notes {
  flex: 1;
  min-width: 220px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.mv-note {
  margin: 0;
  max-height: 72px;
  overflow: auto;
  color: var(--t1);
  font-size: var(--fs-sm);
  line-height: 1.5;
  white-space: pre-wrap;
}
.mv-event {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.mv-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mv-actions .btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
}
.mv-del:hover {
  color: var(--danger-text);
}
.mv-keys {
  flex-basis: 100%;
  font-size: 11px;
  color: var(--t3);
}

.mv-edit {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 110px 1fr;
  gap: 8px 12px;
}
.mv-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--fs-xs);
  color: var(--t2);
  font-weight: 600;
}
.mv-f-note {
  grid-column: 1 / -1;
}
.mv-input {
  height: var(--ctl-sm);
  padding: 0 10px;
  border: 1px solid var(--control-border);
  border-radius: var(--r-sm);
  background: var(--bg);
  color: var(--t1);
  font: inherit;
  font-size: var(--fs-sm);
}
textarea.mv-input {
  height: auto;
  padding: 6px 10px;
  resize: vertical;
}
.mv-edit-actions {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* entrance: the card rises out of the dim */
.mv-enter-active,
.mv-leave-active {
  transition: opacity var(--dur) var(--ease-out);
}
.mv-enter-active .mv-card,
.mv-leave-active .mv-card {
  transition: transform var(--dur-slow) var(--ease-spring);
}
.mv-enter-from,
.mv-leave-to {
  opacity: 0;
}
.mv-enter-from .mv-card,
.mv-leave-to .mv-card {
  transform: translateY(18px) scale(0.97);
}
@media (prefers-reduced-motion: reduce) {
  .mv-enter-active .mv-card,
  .mv-leave-active .mv-card {
    transition: none;
  }
}
</style>
