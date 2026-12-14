<template>
  <!-- The anomaly editor: pick a kind (each card plays its own effect, drawn
       by the same code as the graph), cast its people in their roles, add
       dates, a colour and a note. Opened anywhere via store.openAnomalyEditor. -->
  <Teleport to="body">
    <Transition name="ae">
      <div v-if="open" class="ae-overlay ink-veil" @pointerdown.self="requestClose">
        <div
          ref="dialogEl"
          class="ae ink-mount ink-unroll"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="uid + '-title'"
          :style="{ '--kc': color }"
          @keydown.ctrl.enter="save"
          @keydown.meta.enter="save"
        >
          <div class="ae-head">
            <span class="ae-head-ic" aria-hidden="true">
              <UiIcon :name="kind.icon" :size="16" />
            </span>
            <div class="ae-head-text">
              <h2 :id="uid + '-title'" class="ae-title">{{ heading }}</h2>
              <p class="ae-tagline">{{ t('anomalies.tagline') }}</p>
            </div>
            <button
              type="button"
              class="ae-x"
              :title="t('anomalies.cancel')"
              :aria-label="t('anomalies.cancel')"
              @click="requestClose"
            >
              <UiIcon name="x" :size="16" />
            </button>
          </div>

          <!-- ── Kind cards ── -->
          <div class="ae-kinds" role="radiogroup" :aria-label="t('anomalies.fields.kind')">
            <button
              v-for="(k, i) in ANOMALY_KINDS"
              :key="k.id"
              :ref="(el) => setCard(k.id, el)"
              type="button"
              role="radio"
              class="ae-kind"
              :class="{ on: draft.kind === k.id }"
              :aria-checked="draft.kind === k.id"
              :tabindex="draft.kind === k.id ? 0 : -1"
              :style="{ '--c': colorFor(k.id), '--i': i }"
              @click="pickKind(k.id)"
              @keydown="onKindKey($event, i)"
            >
              <canvas
                :ref="(el) => setCanvas(k.id, el)"
                class="ae-kind-cv"
                aria-hidden="true"
              ></canvas>
              <span class="ae-kind-l">
                <UiIcon class="ae-kind-ic" :name="k.icon" :size="13" />
                <span class="ae-kind-n">{{ kindShort(k.id) }}</span>
              </span>
            </button>
          </div>
          <Transition name="ae-fade" mode="out-in">
            <p :key="draft.kind" class="ae-desc">
              <b>{{ kindName(draft.kind) }}</b> · {{ t(`anomalies.kinds.${kind.id}.desc`) }}
            </p>
          </Transition>

          <!-- ── Title ── -->
          <div class="ae-row">
            <label class="ae-label" :for="uid + '-name'">{{ t('anomalies.fields.name') }}</label>
            <input
              :id="uid + '-name'"
              ref="nameEl"
              v-model="draft.name"
              class="ae-input"
              :placeholder="t('anomalies.fields.namePlaceholder')"
              :maxlength="ANOMALY_NAME_MAX"
            />
          </div>

          <!-- ── People in their roles ── -->
          <div class="ae-row ae-row-top">
            <span :id="uid + '-people'" class="ae-label">{{ t('anomalies.fields.people') }}</span>
            <div class="ae-people" role="group" :aria-labelledby="uid + '-people'">
              <p class="ae-help">{{ t(`anomalies.peopleHelp.${kind.id}`) }}</p>
              <TransitionGroup name="ae-chip" tag="ol" class="ae-slots">
                <li v-for="(p, i) in cast" :key="p.id" class="ae-slot" :style="{ '--pc': p.color }">
                  <span class="ae-role">{{ roleLabel(draft, i) }}</span>
                  <span class="ae-dot" aria-hidden="true"></span>
                  <span class="ae-pname">{{ p.name }}</span>
                  <template v-if="kind.ordered && cast.length > 1">
                    <button
                      type="button"
                      class="ae-mini"
                      :disabled="i === 0"
                      :title="t('anomalies.fields.moveUp', { name: p.name })"
                      :aria-label="t('anomalies.fields.moveUp', { name: p.name })"
                      @click="move(i, -1)"
                    >
                      <UiIcon name="arrow-up" :size="13" />
                    </button>
                    <button
                      type="button"
                      class="ae-mini"
                      :disabled="i === cast.length - 1"
                      :title="t('anomalies.fields.moveDown', { name: p.name })"
                      :aria-label="t('anomalies.fields.moveDown', { name: p.name })"
                      @click="move(i, 1)"
                    >
                      <UiIcon name="arrow-down" :size="13" />
                    </button>
                  </template>
                  <button
                    type="button"
                    class="ae-mini"
                    :title="t('anomalies.fields.removePerson', { name: p.name })"
                    :aria-label="t('anomalies.fields.removePerson', { name: p.name })"
                    @click="removePerson(p.id)"
                  >
                    <UiIcon name="x" :size="13" />
                  </button>
                </li>
              </TransitionGroup>
              <template v-if="cast.length < kind.max">
                <button v-if="!picking" type="button" class="ae-add" @click="picking = true">
                  <UiIcon name="plus" :size="14" />
                  <span>{{ t('anomalies.fields.addPerson') }}</span>
                  <span class="ae-next-role">{{ roleLabel(draft, cast.length) }}</span>
                </button>
                <div v-else class="ae-picker">
                  <PersonPicker
                    :exclude="draft.person_ids"
                    :allow-create="false"
                    :placeholder="t('anomalies.fields.addPerson')"
                    @pick="addPerson"
                    @cancel="picking = false"
                  />
                </div>
              </template>
            </div>
          </div>

          <!-- ── Dates ── -->
          <div v-if="kind.dates === 'jumps'" class="ae-row ae-row-top">
            <span class="ae-label">{{ t('anomalies.fields.jumps') }}</span>
            <div class="ae-jumps">
              <p v-if="!draft.jumps.length" class="ae-help">{{ t('anomalies.fields.noJumps') }}</p>
              <TransitionGroup name="ae-chip" tag="ol" class="ae-jump-list">
                <li v-for="(j, i) in draft.jumps" :key="j.key" class="ae-jump">
                  <span :id="`${uid}-jf${i}`" class="ae-jl">{{
                    t('anomalies.fields.jumpFrom')
                  }}</span>
                  <input
                    class="ae-input ae-year"
                    type="number"
                    inputmode="numeric"
                    :aria-labelledby="`${uid}-jf${i}`"
                    :placeholder="t('anomalies.fields.year')"
                    :value="j.from ?? ''"
                    @input="setJump(i, 'from', $event.target.value)"
                  />
                  <UiIcon
                    class="ae-jarrow"
                    :class="{ back: isBack(j) }"
                    name="arrow-right"
                    :size="14"
                    aria-hidden="true"
                  />
                  <span :id="`${uid}-jt${i}`" class="ae-jl">{{
                    t('anomalies.fields.jumpTo')
                  }}</span>
                  <input
                    class="ae-input ae-year"
                    type="number"
                    inputmode="numeric"
                    :aria-labelledby="`${uid}-jt${i}`"
                    :placeholder="t('anomalies.fields.year')"
                    :value="j.to ?? ''"
                    @input="setJump(i, 'to', $event.target.value)"
                  />
                  <button
                    type="button"
                    class="ae-mini"
                    :title="t('anomalies.fields.removeJump')"
                    :aria-label="t('anomalies.fields.removeJump')"
                    @click="removeJump(i)"
                  >
                    <UiIcon name="trash-2" :size="13" />
                  </button>
                </li>
              </TransitionGroup>
              <button
                v-if="draft.jumps.length < ANOMALY_JUMPS_MAX"
                type="button"
                class="ae-add"
                @click="addJump"
              >
                <UiIcon name="plus" :size="14" />{{ t('anomalies.fields.addJump') }}
              </button>
            </div>
          </div>
          <template v-else-if="kind.dates === 'span'">
            <div class="ae-row">
              <label class="ae-label" :for="uid + '-when'">{{
                t(`anomalies.span.${kind.id}.when`)
              }}</label>
              <input
                :id="uid + '-when'"
                v-model="draft.when"
                class="ae-input ae-year"
                type="number"
                inputmode="numeric"
                :placeholder="t('anomalies.fields.year')"
              />
              <label class="ae-label ae-label-2" :for="uid + '-until'">{{
                t(`anomalies.span.${kind.id}.until`)
              }}</label>
              <input
                :id="uid + '-until'"
                v-model="draft.until"
                class="ae-input ae-year"
                type="number"
                inputmode="numeric"
                :placeholder="t('anomalies.fields.year')"
              />
            </div>
          </template>

          <!-- ── Physical aging (single-person kinds; physicalAge/AgingEditor.vue) ── -->
          <div v-if="agingApplies(draft.kind)" class="ae-row ae-row-top">
            <span class="ae-label">{{ t('physicalAge.editor.title') }}</span>
            <AgingEditor
              v-model:aging="draft.aging"
              class="ae-aging"
              :kind="draft.kind"
              :person-id="draft.person_ids[0] || null"
              :jumps="draft.jumps"
              :color="color"
              @jump="onChartJump"
            />
          </div>

          <!-- ── Colour ── -->
          <div class="ae-row">
            <span :id="uid + '-colour'" class="ae-label">{{ t('anomalies.fields.color') }}</span>
            <div class="ae-swatches" role="group" :aria-labelledby="uid + '-colour'">
              <button
                type="button"
                class="ae-swatch ae-swatch-auto"
                :class="{ on: !draft.color }"
                :style="{ background: kind.color, '--i': 0 }"
                :title="t('anomalies.fields.kindColor')"
                :aria-label="t('anomalies.fields.kindColor')"
                :aria-pressed="!draft.color"
                @click="draft.color = ''"
              >
                <UiIcon name="sparkles" :size="12" />
              </button>
              <button
                v-for="(c, i) in swatches"
                :key="c"
                type="button"
                class="ae-swatch"
                :class="{ on: draft.color === c }"
                :style="{ background: c, '--i': i + 1 }"
                :aria-label="c"
                :aria-pressed="draft.color === c"
                @click="draft.color = c"
              ></button>
            </div>
          </div>

          <!-- ── Note ── -->
          <textarea
            v-model="draft.note"
            class="ae-input ae-note"
            rows="2"
            :maxlength="ANOMALY_NOTE_MAX"
            :aria-label="t('anomalies.fields.note')"
            :placeholder="t('anomalies.fields.notePlaceholder')"
          ></textarea>

          <div class="ae-foot">
            <button v-if="!isNew" type="button" class="btn btn-sm btn-danger" @click="remove">
              {{ t('anomalies.delete') }}
            </button>
            <span class="ae-spacer"></span>
            <span v-if="problemText" class="ae-problem" role="status">{{ problemText }}</span>
            <button type="button" class="btn btn-sm btn-ghost" @click="requestClose">
              {{ t('anomalies.cancel') }}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-primary"
              :class="{ 'is-loading': saving }"
              :disabled="!!problemText"
              @click="save"
            >
              {{ isNew ? t('anomalies.create') : t('anomalies.save') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, watch } from 'vue'
import { useModalA11y } from '../../lib/a11y'
import { useMainStore } from '../../store/index.js'
import {
  ANOMALY_COLORS,
  ANOMALY_JUMPS_MAX,
  ANOMALY_KINDS,
  ANOMALY_NAME_MAX,
  ANOMALY_NOTE_MAX,
  anomalyKind,
  anomalyProblem
} from '../../../../shared/anomalies'
import UiIcon from '../ui/UiIcon.js'
import PersonPicker from '../personForm/PersonPicker.vue'
import { confirmDialog, toast } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import { useKinship } from '../kinship/useKinship'
import { useI18n } from '../../i18n'
import { kindName, kindShort, roleLabel, anomalyTitle } from './anomalyText'
import { drawAnomalyPreview } from './anomalyDraw.js'
import AgingEditor from '../physicalAge/AgingEditor.vue'
import { agingApplies, agingOf, IMMORTAL_STOP_AT } from '../../../../shared/physicalAge'

const store = useMainStore()
const { t } = useI18n()
const kin = useKinship()
const uid = useId()

const ed = computed(() => store.anomalyEditor)
const open = computed(() => !!ed.value && !store.readOnly)
const isNew = computed(() => !ed.value?.data?.id)

const dialogEl = ref(null)
// Esc is handled by our own capture listener (asks before dropping edits).
useModalA11y(dialogEl)

let jumpKey = 0
const draft = reactive({
  id: null,
  kind: 'twin_soul',
  name: '',
  person_ids: [],
  color: '',
  jumps: [],
  when: '',
  until: '',
  aging: { stopOn: false, stopAt: IMMORTAL_STOP_AT, spans: [] },
  note: ''
})
const picking = ref(false)
const saving = ref(false)
const confirming = ref(false)
const nameEl = ref(null)
let initial = ''
const formState = () => JSON.stringify(draft)

const yearIn = (d) => (d && Number.isFinite(d.year) ? d.year : '')

watch(
  ed,
  (v) => {
    if (!v) return
    const d = v.data || {}
    const k = anomalyKind(d.kind)
    Object.assign(draft, {
      id: d.id || null,
      kind: k.id,
      name: d.name || '',
      person_ids: [...new Set(d.person_ids || [])].slice(0, k.max),
      color: d.color || '',
      jumps: (d.jumps || []).map((j) => ({
        key: ++jumpKey,
        from: yearIn(j.from) === '' ? null : yearIn(j.from),
        to: yearIn(j.to) === '' ? null : yearIn(j.to)
      })),
      when: yearIn(d.when),
      until: yearIn(d.until),
      aging: agingDraft(d),
      note: d.note || ''
    })
    // A fresh time traveller starts with one empty jump to fill in.
    if (!draft.id && k.dates === 'jumps' && !draft.jumps.length) addJump()
    if (!draft.id && k.id === 'stasis' && !draft.aging.spans.length) seedStasis()
    picking.value = !draft.person_ids.length
    initial = formState()
    nextTick(() => {
      const on = cards.get(draft.kind)
      ;(on || nameEl.value)?.focus()
      startPreviews()
    })
  },
  { immediate: true }
)

const kind = computed(() => anomalyKind(draft.kind))
const color = computed(() => draft.color || kind.value.color)
const colorFor = (id) => (id === draft.kind ? color.value : anomalyKind(id).color)
const swatches = computed(() => ANOMALY_COLORS.filter((c) => c !== kind.value.color))
const heading = computed(() =>
  isNew.value
    ? t('anomalies.new')
    : t('anomalies.editNamed', { name: anomalyTitle({ name: draft.name, kind: draft.kind }) })
)

const cast = computed(() =>
  draft.person_ids.map((id) => ({ id, name: kin.personName(id), color: kin.personColor(id) }))
)

const problemText = computed(() => {
  if (!anomalyProblem(draft)) return ''
  const n = kind.value.min
  return n === 1 ? t('anomalies.problems.tooFewOne') : t('anomalies.problems.tooFew', { n })
})

function pickKind(id) {
  if (draft.kind === id) return
  // the undying's default stop age doesn't follow into another kind
  if (draft.kind === 'immortal' && draft.aging.stopOn && draft.aging.stopAt === IMMORTAL_STOP_AT)
    draft.aging = { ...draft.aging, stopOn: false }
  draft.kind = id
  const k = anomalyKind(id)
  if (draft.person_ids.length > k.max) draft.person_ids = draft.person_ids.slice(0, k.max)
  if (k.dates === 'jumps' && !draft.jumps.length) addJump()
  if (id === 'stasis' && !draft.aging.spans.length) seedStasis()
  if (id === 'immortal' && !draft.aging.stopOn && !draft.aging.spans.length)
    draft.aging = { ...draft.aging, stopOn: true }
}
// ── Physical aging (shared/physicalAge.ts) ──────────────────────────────────
let spanKey = 0
/** The editor's aging draft: the anomaly's own, else its kind's default. */
function agingDraft(d) {
  const g = agingOf({ kind: anomalyKind(d.kind).id, aging: d.aging })
  return {
    stopOn: g.stopAt != null,
    stopAt: g.stopAt ?? IMMORTAL_STOP_AT,
    spans: g.spans.map((s) => ({
      key: ++spanKey,
      from: yearIn(s.from) === '' ? null : yearIn(s.from),
      to: yearIn(s.to) === '' ? null : yearIn(s.to),
      rate: s.rate
    }))
  }
}
/** A fresh sleeper: frozen for twenty years from twenty (when born is known). */
function seedStasis() {
  const p = store.persons.find((x) => x.id === draft.person_ids[0])
  const b = p?.birth?.year
  const from = Number.isFinite(b) ? b + 20 : null
  draft.aging = {
    ...draft.aging,
    spans: [{ key: ++spanKey, from, to: from != null ? from + 20 : null, rate: 0 }]
  }
}
function onChartJump({ i, end, year }) {
  if (draft.jumps[i]) draft.jumps[i][end] = year
}
watch(
  () => draft.person_ids[0],
  (id) => {
    if (!id || draft.kind !== 'stasis') return
    const s = draft.aging.spans
    if (s.length === 1 && s[0].from == null && s[0].to == null) seedStasis()
  }
)
// Arrow keys move through the kind cards (a radio group).
function onKindKey(e, i) {
  const step =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -1
        : 0
  if (!step) return
  e.preventDefault()
  const n = ANOMALY_KINDS.length
  const next = ANOMALY_KINDS[(i + step + n) % n].id
  pickKind(next)
  nextTick(() => cards.get(next)?.focus())
}

function addPerson(p) {
  if (!p?.id) return
  if (!draft.person_ids.includes(p.id) && draft.person_ids.length < kind.value.max)
    draft.person_ids = [...draft.person_ids, p.id]
  picking.value = false
}
function removePerson(id) {
  draft.person_ids = draft.person_ids.filter((x) => x !== id)
}
function move(i, d) {
  const j = i + d
  if (j < 0 || j >= draft.person_ids.length) return
  const next = draft.person_ids.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  draft.person_ids = next
}

function addJump() {
  if (draft.jumps.length >= ANOMALY_JUMPS_MAX) return
  draft.jumps.push({ key: ++jumpKey, from: null, to: null })
}
function removeJump(i) {
  draft.jumps.splice(i, 1)
}
function setJump(i, end, raw) {
  const n = raw === '' ? null : Math.round(Number(raw))
  draft.jumps[i][end] = Number.isFinite(n) ? n : null
}
const isBack = (j) => j.from != null && j.to != null && j.to < j.from

function close() {
  stopPreviews()
  store.closeAnomalyEditor()
}
async function requestClose() {
  if (confirming.value) return
  if (formState() === initial) return close()
  confirming.value = true
  const ok = await confirmDialog({
    title: t('chronicle.editor.discardTitle'),
    message: t('chronicle.editor.discardBody'),
    confirmLabel: t('chronicle.editor.discard'),
    cancelLabel: t('chronicle.editor.keepEditing'),
    tone: 'danger',
    icon: 'undo-2'
  })
  confirming.value = false
  if (ok) close()
}

function onKey(e) {
  if (!open.value || e.key !== 'Escape' || confirming.value) return
  e.stopImmediatePropagation()
  e.preventDefault()
  if (picking.value && draft.person_ids.length) picking.value = false
  else requestClose()
}
window.addEventListener('keydown', onKey, true)

const yearPayload = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v))

async function save() {
  if (saving.value || problemText.value) return
  saving.value = true
  try {
    const payload = {
      kind: draft.kind,
      name: draft.name,
      person_ids: draft.person_ids.slice(),
      color: draft.color,
      jumps: draft.jumps.map((j) => ({ from: j.from, to: j.to })),
      when: yearPayload(draft.when),
      until: yearPayload(draft.until),
      note: draft.note
    }
    if (agingApplies(draft.kind)) {
      payload.aging = {
        spans: draft.aging.spans
          .filter((s) => s.from != null || s.to != null)
          .map((s) => ({ from: s.from, to: s.to, rate: s.rate })),
        stopAt: draft.aging.stopOn ? Number(draft.aging.stopAt) || 0 : null
      }
    }
    if (draft.id) payload.id = draft.id
    const res = await store.saveAnomaly(payload)
    if (!res.success)
      return toast(res.error || t('anomalies.problems.tooFewOne'), { tone: 'danger' })
    toast(t('anomalies.saved'), { tone: 'success' })
    close()
  } finally {
    saving.value = false
  }
}

async function remove() {
  const name = anomalyTitle({ name: draft.name, kind: draft.kind })
  const ok = await confirmDialog({
    title: t('anomalies.delete'),
    message: t('anomalies.deleteConfirm', { name }),
    confirmLabel: t('anomalies.delete'),
    tone: 'danger'
  })
  if (!ok) return
  const res = await store.deleteAnomaly(draft.id)
  if (res.success) {
    close()
    undoToast(t('anomalies.deleted'), 'anomalies:delete')
  }
}

// ── Live kind previews ──────────────────────────────────────────────────────
// One rAF loop paints every card's canvas through drawAnomalyPreview (the
// graph drawer's own code), only while the dialog is up and the page visible.
// Reduced motion: a single still frame, repainted when the colour/theme changes.
const cards = new Map()
const canvases = new Map()
function setCard(id, el) {
  if (el) cards.set(id, el)
  else cards.delete(id)
}
function setCanvas(id, el) {
  if (el) canvases.set(id, el)
  else canvases.delete(id)
}
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
let raf = 0
let t0 = 0
function paint(now) {
  const time = reduced() ? 1.6 : (now - t0) / 1000
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const light = store.isLightTheme
  const ink = store.isInk
  for (const [id, cv] of canvases) {
    const w = cv.clientWidth,
      h = cv.clientHeight
    if (!w || !h) continue
    const W = Math.round(w * dpr),
      H = Math.round(h * dpr)
    if (cv.width !== W || cv.height !== H) {
      cv.width = W
      cv.height = H
    }
    const g = cv.getContext('2d')
    if (!g) continue
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    if (typeof drawAnomalyPreview !== 'function') continue
    try {
      drawAnomalyPreview(g, { kind: id, color: colorFor(id), w, h, time, light, ink })
    } catch {
      /* a preview must never break the dialog */
    }
  }
}
function loop(now) {
  raf = 0
  if (!open.value) return
  if (document.visibilityState === 'visible') paint(now)
  if (!reduced()) raf = requestAnimationFrame(loop)
}
function startPreviews() {
  if (raf || !open.value) return
  t0 = performance.now()
  raf = requestAnimationFrame(loop)
}
function stopPreviews() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}
function onVisibility() {
  if (document.visibilityState === 'visible' && open.value && !reduced()) startPreviews()
}
document.addEventListener('visibilitychange', onVisibility)
// A still frame (reduced motion) follows colour / kind / theme changes.
watch([color, () => draft.kind, () => store.isLightTheme, () => store.isInk], () => {
  if (open.value && reduced()) nextTick(() => paint(performance.now()))
})
watch(open, (v) => (v ? nextTick(startPreviews) : stopPreviews()))

onBeforeUnmount(() => {
  stopPreviews()
  window.removeEventListener('keydown', onKey, true)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<style scoped>
.ae-overlay {
  position: fixed;
  inset: 0;
  /* above the full-screen profile (100), which can open it */
  z-index: 110;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(8, 10, 18, 0.5);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
}
.ae {
  --kc: var(--accent);
  position: relative;
  width: min(640px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  border-radius: var(--r-xl);
  background: var(--glass-soft);
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
  padding: 14px 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}
/* a faint wash of the chosen kind's colour across the top */
.ae::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 120px;
  background: radial-gradient(
    120% 100% at 50% 0%,
    color-mix(in srgb, var(--kc) 16%, transparent),
    transparent 70%
  );
  pointer-events: none;
  transition: background 0.4s ease;
}

.ae-head {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.ae-head-ic {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: var(--t1);
  background: color-mix(in srgb, var(--kc) 26%, var(--elevated));
  border: 1px solid color-mix(in srgb, var(--kc) 60%, transparent);
}
.ae-head-text {
  flex: 1;
  min-width: 0;
}
.ae-title {
  margin: 0;
  font-size: 16px;
  font-weight: 750;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ae-tagline {
  margin: 1px 0 0;
  font-size: 12px;
  color: var(--t3);
}
.ae-x {
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.ae-x:hover {
  background: var(--hover);
  color: var(--t1);
}

/* ── Kind cards ── */
.ae-kinds {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 7px;
}
.ae-kind {
  --c: var(--accent);
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0;
  padding: 0;
  overflow: hidden;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  cursor: pointer;
  text-align: left;
  animation: ae-pop 0.42s var(--ease-spring) backwards;
  animation-delay: calc(var(--i) * 0.035s);
  transition:
    border-color var(--dur) ease,
    transform 0.32s var(--ease-spring),
    color var(--dur) ease;
}
/* the selection glow: a pre-drawn shadow faded by opacity (compositor only) */
.ae-kind::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow:
    0 0 0 1px var(--c) inset,
    0 6px 26px color-mix(in srgb, var(--c) 45%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease;
}
.ae-kind:hover {
  transform: translateY(-2px);
  color: var(--t1);
}
.ae-kind.on {
  transform: translateY(-2px) scale(1.04);
  border-color: var(--c);
  color: var(--t1);
  z-index: 1;
}
.ae-kind.on::after {
  opacity: 1;
}
.ae-kind-cv {
  display: block;
  width: 100%;
  height: 62px;
  background: color-mix(in srgb, var(--c) 7%, var(--surface));
}
.ae-kind-l {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px 6px;
  font-size: 12px;
  font-weight: 700;
}
.ae-kind-ic {
  flex-shrink: 0;
  color: var(--c);
}
.ae-kind-n {
  min-width: 0;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.ae-desc {
  margin: -2px 0 0;
  font-size: 12.5px;
  color: var(--t2);
}
.ae-desc b {
  color: var(--t1);
}

/* ── Rows ── */
.ae-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.ae-row-top {
  align-items: flex-start;
}
.ae-label {
  width: 78px;
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--t3);
  padding-top: 2px;
}
.ae-label-2 {
  width: auto;
}
.ae-input {
  border-radius: var(--r-sm);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  padding: 0 9px;
  height: var(--ctl-sm);
  outline: none;
  flex: 1;
  min-width: 0;
}
.ae-input:focus {
  border-color: var(--accent);
  box-shadow: var(--focus-ring);
}
.ae-input:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.ae-year {
  flex: 0 0 92px;
  font-variant-numeric: tabular-nums;
}
.ae-note {
  height: auto;
  min-height: 52px;
  padding: 6px 9px;
  resize: vertical;
}
.ae-aging {
  flex: 1;
}
.ae-help {
  margin: 0;
  font-size: 12px;
  color: var(--t3);
}

/* ── People ── */
.ae-people,
.ae-jumps {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.ae-slots,
.ae-jump-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
}
.ae-slot {
  --pc: var(--accent);
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 3px 4px 3px 4px;
  border-radius: var(--r-pill);
  background: color-mix(in srgb, var(--pc) 12%, var(--elevated));
  border: 1px solid color-mix(in srgb, var(--pc) 35%, transparent);
  font-size: 13px;
  color: var(--t1);
}
.ae-role {
  flex-shrink: 0;
  min-width: 64px;
  padding: 2px 8px;
  border-radius: var(--r-pill);
  font-size: 11px;
  font-weight: 800;
  text-align: center;
  color: var(--t1);
  background: color-mix(in srgb, var(--kc) 24%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--kc) 55%, transparent);
}
.ae-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--pc);
  flex-shrink: 0;
}
.ae-pname {
  flex: 1;
  min-width: 0;
  font-weight: 650;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ae-mini {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.ae-mini:hover:not(:disabled) {
  background: var(--hover);
  color: var(--t1);
}
.ae-mini:disabled {
  color: var(--t4, var(--t3));
  cursor: default;
}
.ae-add {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-sm);
  border: 1px dashed var(--border-strong);
  background: transparent;
  color: var(--accent-text);
  border-radius: var(--r-pill);
  padding: 0 12px 0 9px;
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.ae-add:hover {
  background: var(--hover);
}
.ae-next-role {
  font-size: 11px;
  font-weight: 700;
  color: var(--t3);
}
.ae-picker {
  width: 100%;
  max-width: 340px;
}

/* ── Jumps ── */
.ae-jump {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ae-jl {
  font-size: 12px;
  font-weight: 650;
  color: var(--t2);
}
.ae-jarrow {
  color: var(--kc);
  transition: transform 0.35s var(--ease-spring);
}
.ae-jarrow.back {
  transform: scaleX(-1);
}

/* ── Colour ── */
.ae-swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.ae-swatch {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  padding: 0;
  cursor: pointer;
  display: inline-grid;
  place-items: center;
  color: var(--on-accent);
  animation: ae-pop 0.4s var(--ease-spring) backwards;
  animation-delay: calc(var(--i) * 0.02s);
  transition: transform 0.2s var(--ease-spring);
}
.ae-swatch:hover {
  transform: scale(1.15);
}
.ae-swatch.on {
  border-color: var(--t1);
  box-shadow: 0 0 0 2px var(--surface) inset;
}

.ae-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 2px;
}
.ae-spacer {
  flex: 1;
}
.ae-problem {
  font-size: 12px;
  font-weight: 650;
  color: var(--danger-text);
}

@keyframes ae-pop {
  from {
    opacity: 0;
    transform: scale(0.7);
  }
}

/* Transitions */
.ae-enter-active,
.ae-leave-active {
  transition: opacity 0.25s ease;
}
.ae-enter-active .ae,
.ae-leave-active .ae {
  transition:
    transform 0.42s var(--ease-spring),
    opacity 0.25s ease;
}
.ae-enter-from,
.ae-leave-to {
  opacity: 0;
}
.ae-enter-from .ae,
.ae-leave-to .ae {
  transform: translateY(18px) scale(0.95);
  opacity: 0;
}
.ae-fade-enter-active,
.ae-fade-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.25s var(--ease-out);
}
.ae-fade-enter-from,
.ae-fade-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
.ae-chip-enter-active {
  transition:
    transform 0.35s var(--ease-spring),
    opacity 0.2s ease;
}
.ae-chip-leave-active {
  transition:
    transform 0.2s ease,
    opacity 0.18s ease;
}
.ae-chip-move {
  transition: transform 0.32s var(--ease-spring);
}
.ae-chip-enter-from,
.ae-chip-leave-to {
  opacity: 0;
  transform: scale(0.8);
}

@media (max-width: 520px) {
  .ae-label {
    width: 100%;
  }
  .ae-kinds {
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  }
}
@media (prefers-reduced-motion: reduce) {
  .ae-kind,
  .ae-swatch {
    animation: none;
  }
}
</style>
