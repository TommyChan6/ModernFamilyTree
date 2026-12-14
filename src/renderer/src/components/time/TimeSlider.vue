<template>
  <div
    v-if="visible"
    class="time-slider"
    role="group"
    :aria-label="t('a11y.time.group')"
    :class="{
      'ts-clean': store.cleanView,
      'ts-timeline': store.activeView === 'timeline',
      'ts-on': active,
      'ts-playing': playing
    }"
    @pointerdown.stop
    @wheel.stop
    @click.stop
    @dblclick.stop
  >
    <!-- Graph labels read as of the scrubbed year (trait timeframes) -->
    <Transition name="ts-asof">
      <div v-if="asOfNote" class="ts-asof">
        <UiIcon name="history" :size="12" />
        <span>{{ asOfNote }}</span>
      </div>
    </Transition>

    <!-- Year readout -->
    <div
      class="ts-readout"
      :title="active ? t('timeSlider.activeHint') : t('timeSlider.presentHint')"
    >
      <div class="ts-readout-cap">
        {{ active ? t('timeSlider.capYear') : t('timeSlider.capNow') }}
      </div>
      <div class="ts-readout-year">{{ calYear(readoutYear) }}</div>
      <div v-if="active && startYear != null" class="ts-readout-span">
        {{ t('timeSlider.from', { year: calYear(Math.floor(startYear)) }) }}
      </div>
      <!-- The era this moment belongs to (the chronicle) -->
      <Transition name="ts-era" mode="out-in">
        <div
          v-if="currentEra"
          :key="currentEra.id"
          class="ts-era"
          :style="{ '--ec': currentEra.color }"
          :title="defaultNameLabel(currentEra.name)"
        >
          <UiIcon class="ts-era-ic" :name="eraIcon" :size="11" />
          <span class="ts-era-name">{{ defaultNameLabel(currentEra.name) }}</span>
        </div>
      </Transition>
    </div>

    <!-- Vertical track: past at the top, present at the bottom. Two nubs frame a
         window of time — drag either; playback advances the end (lower) nub. -->
    <div class="ts-track-zone">
      <div class="ts-endcap">{{ calYear(range.minYear) }}</div>
      <div
        ref="trackEl"
        class="ts-track"
        :title="t('timeSlider.trackHint')"
        @pointerdown="onTrackDown"
      >
        <div class="ts-rail"></div>
        <!-- Era stripes alongside the rail -->
        <div
          v-for="e in eraStripes"
          :key="e.id"
          class="ts-era-stripe"
          :style="{ top: e.top + '%', height: e.h + '%', '--ec': e.color, '--lane': e.lane }"
          :title="defaultNameLabel(e.name)"
        ></div>
        <div class="ts-density">
          <div
            v-for="(d, i) in density"
            :key="i"
            class="ts-density-cell"
            :style="{ opacity: 0.12 + d * 0.88 }"
          ></div>
        </div>
        <div
          class="ts-fill"
          :style="{ top: startPct + '%', height: Math.max(0, pct - startPct) + '%' }"
        ></div>
        <div
          v-show="active"
          class="ts-thumb ts-thumb-start"
          :class="{ 'ts-thumb-grabbed': dragNub === 'start' }"
          :style="{ top: startPct + '%' }"
          role="slider"
          tabindex="0"
          aria-orientation="vertical"
          :aria-label="t('a11y.time.startYear')"
          :aria-valuemin="Math.floor(range.minYear)"
          :aria-valuemax="Math.floor(range.maxYear)"
          :aria-valuenow="Math.floor(startYear ?? range.minYear)"
          @keydown="onThumbKey($event, 'start')"
        >
          <div class="ts-thumb-core"></div>
        </div>
        <div
          class="ts-thumb ts-thumb-end"
          :class="{ 'ts-thumb-grabbed': dragNub === 'end' }"
          :style="{ top: pct + '%' }"
          role="slider"
          tabindex="0"
          aria-orientation="vertical"
          :aria-label="t('a11y.time.year')"
          :aria-valuemin="Math.floor(range.minYear)"
          :aria-valuemax="Math.floor(range.maxYear)"
          :aria-valuenow="readoutYear"
          :aria-valuetext="String(calYear(readoutYear))"
          @keydown="onThumbKey($event, 'end')"
        >
          <div class="ts-thumb-core"></div>
        </div>
      </div>
      <div class="ts-endcap">{{ calYear(range.maxYear) }}</div>
    </div>

    <!-- Transport -->
    <div class="ts-controls">
      <button
        type="button"
        class="ts-btn ts-btn-play"
        :title="playLabel"
        :aria-label="playLabel"
        @click="tt.togglePlay()"
      >
        <UiIcon
          :name="playing ? 'pause' : 'play'"
          :class="{ 'ts-flip': !playing && reversed }"
          :size="14"
        />
      </button>
      <button
        type="button"
        class="ts-btn"
        :disabled="!active"
        :title="t('timeSlider.stop')"
        :aria-label="t('timeSlider.stopAria')"
        @click="tt.stop()"
      >
        <UiIcon name="square" :size="13" />
      </button>
      <button
        type="button"
        class="ts-btn ts-btn-census"
        :class="{ 'ts-btn-active': censusOpen }"
        :title="t('census.toggle')"
        :aria-label="t('census.toggle')"
        :aria-pressed="censusOpen"
        @click="toggleCensus"
      >
        <UiIcon name="users-round" :size="13" />
      </button>
      <template v-if="store.caps.timeControls">
        <div class="ts-ctrl-sep"></div>
        <div class="ts-btn-row">
          <button
            type="button"
            class="ts-btn ts-btn-sm"
            :title="t('timeSlider.prevEvent')"
            :aria-label="t('timeSlider.prevEvent')"
            @click="tt.skipEvent(-1)"
          >
            <UiIcon name="skip-back" :size="12" />
          </button>
          <button
            type="button"
            class="ts-btn ts-btn-sm"
            :title="t('timeSlider.nextEvent')"
            :aria-label="t('timeSlider.nextEvent')"
            @click="tt.skipEvent(1)"
          >
            <UiIcon name="skip-forward" :size="12" />
          </button>
        </div>
        <div class="ts-btn-row">
          <button
            type="button"
            class="ts-btn ts-btn-sm"
            :title="t('timeSlider.backYear')"
            :aria-label="t('timeSlider.backYear')"
            @click="tt.stepYears(-1)"
          >
            −1
          </button>
          <button
            type="button"
            class="ts-btn ts-btn-sm"
            :title="t('timeSlider.fwdYear')"
            :aria-label="t('timeSlider.fwdYear')"
            @click="tt.stepYears(1)"
          >
            +1
          </button>
        </div>
        <button
          type="button"
          class="ts-btn ts-btn-speed"
          :title="t('timeSlider.speed', { speed: speedLabel })"
          :aria-label="t('timeSlider.speed', { speed: speedLabel })"
          @click="tt.cycleSpeed()"
        >
          {{ speedLabel }}
        </button>
        <div class="ts-btn-row">
          <button
            type="button"
            class="ts-btn ts-btn-sm"
            :class="{ 'ts-btn-active': reversed }"
            :title="t('timeSlider.reverse')"
            :aria-label="t('timeSlider.reverse')"
            :aria-pressed="reversed"
            @click="tt.toggleReversed()"
          >
            <UiIcon name="arrow-down-up" :size="12" />
          </button>
          <button
            type="button"
            class="ts-btn ts-btn-sm"
            :class="{ 'ts-btn-active': looping }"
            :title="t('timeSlider.loop')"
            :aria-label="t('timeSlider.loop')"
            :aria-pressed="looping"
            @click="tt.toggleLooping()"
          >
            <UiIcon name="infinity" :size="12" />
          </button>
        </div>
      </template>
    </div>

    <!-- The living census: a demographic ticker for the scrubbed year -->
    <CensusPanel v-if="censusOpen" @close="toggleCensus" />

    <!-- Event feed: what just happened while time flows -->
    <div class="ts-feed">
      <TransitionGroup name="ts-toast">
        <div v-for="n in toasts" :key="n.key" class="ts-toast" :class="'ts-toast-' + n.kind">
          <UiIcon
            class="ts-toast-icon"
            :name="n.kind === 'birth' ? 'baby' : 'heart-handshake'"
            :size="14"
          />
          <span class="ts-toast-label">{{ n.label }}</span>
          <span class="ts-toast-year">{{ n.year }}</span>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useTimeTravel, TIME_SPEEDS } from './useTimeTravel'
import { bucketizeEvents, eventsCrossed } from './timeMath'
import { erasAt, eraLanes } from '../../../../shared/chronicle'
import { toOrdinal } from '../../../../shared/calendarMath'
import UiIcon from '../ui/UiIcon.js'
import { hasIcon } from '../ui/icons.js'
import { useI18n } from '../../i18n'
import { defaultNameLabel } from '../../lib/dataLabels'
import CensusPanel from './CensusPanel.vue'
import { useAsOf } from '../timeframes/useAsOf'

const store = useMainStore()
const { t } = useI18n()
const tt = useTimeTravel()
// Destructured refs auto-unwrap in the template; methods stay on `tt`.
const { year, startYear, playing, reversed, looping, speedIdx } = tt
const active = tt.active
const rangeRef = tt.range

// Shown on the graph and timeline views only; a 3D Space scene owns the whole
// stage (no time gating there), and no dated people means nothing to travel.
const spaceOn = computed(() => {
  if (store.activeView !== 'graph' || !store.caps.space3d) return false
  const s = store.scenes.find((x) => x.id === store.activeSceneIds.graph)
  return s?.type === 'space'
})
const visible = computed(
  () =>
    // Time Travel is a Standard/Advanced affordance — Simple mode keeps the
    // stage uncluttered.
    store.programMode !== 'simple' &&
    (store.activeView === 'graph' || store.activeView === 'timeline') &&
    !spaceOn.value &&
    !!rangeRef.value
)

// If the slider gets hidden mid-scrub (e.g. dropping into Simple mode, or a
// view switch), snap back to the present so the hidden state can't strand the
// data in the past.
watch(visible, (isVisible) => {
  if (!isVisible && active.value) tt.stop()
})

const range = computed(() => rangeRef.value || { minYear: 0, maxYear: 1 })
const pct = computed(() => tt.progress.value * 100) // end/playhead nub
const startPct = computed(() => tt.startProgress.value * 100) // start nub
// The chronicle: which era the readout year sits in, and era stripes along
// the track (same year → % mapping as the thumbs).
const currentEra = computed(() => {
  const y = active.value ? year.value : range.value.maxYear
  const hits = erasAt(store.eras, y)
  return (
    hits.sort((a, b) => (toOrdinal(b.start) ?? -Infinity) - (toOrdinal(a.start) ?? -Infinity))[0] ||
    null
  )
})
// While time travel runs on the graph and some labels carry a trait with a
// history, say so: "Labels as of 1965" (the graph's as-of labels; not in 3D).
const asOf = useAsOf()
const asOfNote = computed(() => {
  if (!active.value || store.activeView !== 'graph') return ''
  if (!asOf.labeler.value.people.size) return ''
  const scene = store.scenes.find((s) => s.id === store.activeSceneIds.graph)
  if (scene?.type === 'space' && store.caps.space3d) return ''
  return t('timeframes.labelsAsOf', { year: calYear(readoutYear.value) })
})
const eraIcon = computed(() =>
  hasIcon(currentEra.value?.icon) ? currentEra.value.icon : 'diamond'
)
const eraStripes = computed(() => {
  const { minYear, maxYear } = range.value
  const span = Math.max(1e-6, maxYear - minYear)
  const { lane } = eraLanes(store.eras)
  return store.eras
    .map((e) => {
      const a = Math.max(minYear, toOrdinal(e.start) ?? minYear)
      const b = Math.min(maxYear, toOrdinal(e.end) ?? maxYear)
      return {
        id: e.id,
        name: e.name,
        color: e.color,
        lane: lane.get(e.id) || 0,
        top: ((a - minYear) / span) * 100,
        h: ((b - a) / span) * 100
      }
    })
    .filter((x) => x.h > 0)
})
const readoutYear = computed(() => (active.value ? Math.floor(year.value) : range.value.maxYear))
/** A year on the shared axis, named in the display calendar (custom calendars). */
const calYear = (y) => (store.displayCalendar && y != null ? store.axisLabel(y) : y)
const speedLabel = computed(() => TIME_SPEEDS[speedIdx.value].label)
const playLabel = computed(() =>
  playing.value
    ? t('timeSlider.pause')
    : reversed.value
      ? t('timeSlider.playBack')
      : t('timeSlider.play')
)

const DENSITY_BUCKETS = 48
const density = computed(() =>
  rangeRef.value ? bucketizeEvents(tt.events.value, rangeRef.value, DENSITY_BUCKETS) : []
)

// ── The census ticker (open/closed remembered per viewer) ─────────────────
const CENSUS_KEY = 'familytree.census.open'
function readCensusOpen() {
  try {
    return localStorage.getItem(CENSUS_KEY) === '1'
  } catch {
    return false
  }
}
const censusOpen = ref(readCensusOpen())
function toggleCensus() {
  censusOpen.value = !censusOpen.value
  try {
    localStorage.setItem(CENSUS_KEY, censusOpen.value ? '1' : '0')
  } catch {
    /* storage blocked — the toggle still works for this session */
  }
}

// ── Scrub the track ─────────────────────────────────────────────────────────
const trackEl = ref(null)
// Which nub the current drag is moving: 'start' (lower bound) or 'end' (playhead).
const dragNub = ref(null)

function fractionAt(clientY) {
  const rect = trackEl.value.getBoundingClientRect()
  return Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(1, rect.height)))
}
function yearAt(clientY) {
  const r = range.value
  return r.minYear + fractionAt(clientY) * (r.maxYear - r.minYear)
}

function applyDrag(clientY) {
  const y = yearAt(clientY)
  if (dragNub.value === 'start') tt.setStartYear(y)
  else tt.setYear(y)
}

function onTrackDown(e) {
  if (e.button !== 0) return
  tt.pause()
  // While engaged, grab whichever nub sits nearest the click; from the resting
  // (present) state a plain click just drops the playhead as before.
  if (active.value) {
    const f = fractionAt(e.clientY)
    dragNub.value =
      Math.abs(f - tt.startProgress.value) < Math.abs(f - tt.progress.value) ? 'start' : 'end'
  } else {
    dragNub.value = 'end'
  }
  applyDrag(e.clientY)
  window.addEventListener('pointermove', onTrackMove)
  window.addEventListener('pointerup', onTrackUp)
}
function onTrackMove(e) {
  applyDrag(e.clientY)
}

// Keyboard twin of the drag: the nubs are sliders. Up/Left = earlier,
// Down/Right = later (the way the nub moves on screen); PageUp/PageDown = 10
// years; Home/End = the ends of the span.
function onThumbKey(e, nub) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const r = range.value
  const cur = nub === 'start' ? (startYear.value ?? r.minYear) : (year.value ?? r.maxYear)
  let next = null
  if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = cur - 1
  else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = cur + 1
  else if (e.key === 'PageUp') next = cur - 10
  else if (e.key === 'PageDown') next = cur + 10
  else if (e.key === 'Home') next = r.minYear
  else if (e.key === 'End') next = r.maxYear
  if (next == null) return
  e.preventDefault()
  tt.pause()
  if (nub === 'start') tt.setStartYear(next)
  else tt.setYear(next)
}
function onTrackUp() {
  dragNub.value = null
  window.removeEventListener('pointermove', onTrackMove)
  window.removeEventListener('pointerup', onTrackUp)
}

// ── Event toasts while time flows forward ───────────────────────────────────
const toasts = ref([]) // { key, kind, label, year }
let toastSeq = 0
const toastTimers = new Set()
// At most one batch every TOAST_GAP ms: scrubbing a big tree crosses births
// every frame, and a toast per frame meant a TransitionGroup enter/leave (+ a
// FLIP reflow of every toast) on each frame of the scrub — the slider's main
// cost at 2000 people, and an unreadable blizzard. Events crossed in between
// are folded into the next batch's window.
const TOAST_GAP = 420
let toastFrom = null
let toastAt = 0

watch(year, (ny, oy) => {
  if (ny == null || oy == null || ny <= oy) {
    toastFrom = null
    return
  }
  if (ny - oy > 30) {
    toastFrom = null
    return // a long jump isn't a story — no toast spam
  }
  if (toastFrom == null) toastFrom = oy
  const now = performance.now()
  if (now - toastAt < TOAST_GAP) return
  const crossed = eventsCrossed(tt.events.value, toastFrom, ny)
  toastFrom = ny
  if (!crossed.length) return
  toastAt = now
  for (const e of crossed.slice(-2)) {
    // A nameless birth reads 'Unnamed' from the pure event index.
    const label =
      e.kind === 'birth' && e.label === 'Unnamed' ? t('timeline.canvas.unnamed') : e.label
    const item = {
      key: ++toastSeq,
      kind: e.kind,
      label: label.length > 26 ? label.slice(0, 25) + '…' : label,
      year: Math.floor(e.year)
    }
    toasts.value.push(item)
    const timer = setTimeout(() => {
      toastTimers.delete(timer)
      const i = toasts.value.indexOf(item)
      if (i >= 0) toasts.value.splice(i, 1)
    }, 2600)
    toastTimers.add(timer)
  }
  if (toasts.value.length > 3) toasts.value.splice(0, toasts.value.length - 3)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onTrackMove)
  window.removeEventListener('pointerup', onTrackUp)
  for (const t of toastTimers) clearTimeout(t)
  toastTimers.clear()
})
</script>

<style scoped>
.time-slider {
  position: absolute;
  left: 14px;
  /* Sits below the view header (≈72px tall with the toggle pills) so the
     title stays readable. */
  top: 82px;
  /* clear of the bottom control bar (≈44px tall at 14px) — they used to overlap, which
     half-covered its first buttons (WCAG 2.5.8 target size) */
  bottom: 70px;
  width: 58px;
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 10px 6px;
  background: var(--glass-soft);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  cursor: default;
  transition:
    transform 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.28s ease,
    border-color 0.25s ease;
}
.time-slider.ts-on {
  border-color: rgba(var(--accent-rgb), 0.45);
}
/* Timeline view: sit past the year gutter, level with the minimap's top (the
   timeline's taller header puts the stage ~118px down); the minimap sits just
   right of the slider (TimelineView `.tl-minimap`), as on the graph. The old
   "below the minimap" spot overlapped it — the timeline minimap is tall. */
.time-slider.ts-timeline {
  left: 76px;
  top: 132px;
  bottom: 118px;
}
/* Clean view slides the panel off with the rest of the chrome */
.time-slider.ts-clean {
  transform: translateX(-130%);
  opacity: 0;
  pointer-events: none;
}

/* ── As-of note: one quiet line beside the transport ──────── */
.ts-asof {
  position: absolute;
  left: calc(100% + 8px);
  bottom: 6px;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px 3px 7px;
  border-radius: var(--r-pill);
  /* (no backdrop blur: the panel's own backdrop-filter roots it) */
  background: color-mix(in srgb, var(--surface) 90%, transparent);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  font-size: var(--fs-xs);
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--t2);
  white-space: nowrap;
  pointer-events: none;
  user-select: none;
}
.ts-asof :deep(svg) {
  color: var(--accent-text);
  flex-shrink: 0;
}
.ts-asof-enter-active,
.ts-asof-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.ts-asof-enter-from,
.ts-asof-leave-to {
  opacity: 0;
  transform: translateX(-4px);
}

/* ── Readout ─────────────────────────────────────────────── */
.ts-readout {
  text-align: center;
  line-height: 1.1;
  user-select: none;
}
.ts-readout-cap {
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 1.4px;
  color: var(--t3);
}
.ts-readout-year {
  font-size: 13.5px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--t2);
  transition: color 0.2s ease;
}
.ts-on .ts-readout-year {
  color: var(--accent-text);
}
.ts-readout-span {
  font-size: var(--fs-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--t3);
  margin-top: 1px;
}
.ts-playing .ts-readout-year {
  animation: ts-tick 1.1s ease-in-out infinite;
}
@keyframes ts-tick {
  50% {
    text-shadow: 0 0 12px rgba(var(--accent-rgb), 0.75);
  }
}

/* ── Track ───────────────────────────────────────────────── */
.ts-track-zone {
  flex: 1 1 0;
  min-height: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  align-self: stretch;
}
.ts-endcap {
  font-size: var(--fs-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--t3);
  user-select: none;
}
.ts-track {
  position: relative;
  flex: 1 1 0;
  min-height: 40px;
  width: 26px;
  cursor: ns-resize;
  touch-action: none;
}
.ts-rail {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 4px;
  transform: translateX(-50%);
  border-radius: 2px;
  background: var(--elevated);
  border: 1px solid var(--border);
}
/* Event-density heat strip beside the rail */
.ts-density {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(50% + 5px);
  width: 5px;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}
.ts-density-cell {
  flex: 1 1 0;
  background: var(--accent);
  border-radius: 2px;
  margin: 0.5px 0;
}
/* Revealed-history fill */
.ts-fill {
  position: absolute;
  top: 0;
  left: 50%;
  width: 4px;
  transform: translateX(-50%);
  border-radius: 2px;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.25), var(--accent));
  pointer-events: none;
}
.ts-thumb {
  position: absolute;
  left: 50%;
  width: 24px;
  height: 24px;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 2;
}
.ts-thumb:focus-visible {
  outline: none;
}
.ts-thumb:focus-visible .ts-thumb-core {
  outline: 2px solid var(--focus-color);
  outline-offset: 3px;
}
.ts-thumb-core {
  position: absolute;
  inset: 6px;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid var(--t1);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
  transition:
    box-shadow 0.2s ease,
    transform 0.18s cubic-bezier(0.34, 1.4, 0.5, 1);
}
/* The start nub is a hollow ring — reads as the opening edge of the span,
   clearly distinct from the solid playhead that sweeps during playback. */
.ts-thumb-start {
  z-index: 1;
}
.ts-thumb-start .ts-thumb-core {
  background: var(--surface);
  border-color: var(--accent);
}
.ts-on .ts-thumb-core {
  box-shadow:
    0 0 0 3px rgba(var(--accent-rgb), 0.22),
    0 2px 10px rgba(0, 0, 0, 0.5);
}
/* Grabbed nub swells for tactile feedback */
.ts-thumb-grabbed .ts-thumb-core {
  transform: scale(1.3);
  box-shadow:
    0 0 0 5px rgba(var(--accent-rgb), 0.2),
    0 3px 12px rgba(0, 0, 0, 0.55);
}
.ts-playing .ts-thumb-end .ts-thumb-core {
  animation: ts-pulse 1.1s ease-in-out infinite;
}
@keyframes ts-pulse {
  50% {
    box-shadow:
      0 0 0 7px rgba(var(--accent-rgb), 0.16),
      0 0 14px rgba(var(--accent-rgb), 0.6);
  }
}

/* ── Controls ────────────────────────────────────────────── */
.ts-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.ts-btn {
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 700;
  width: 34px;
  height: 26px;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background 0.13s,
    color 0.13s,
    border-color 0.13s,
    transform 0.13s;
}
.ts-btn:hover:not(:disabled) {
  background: var(--hover);
  color: var(--t1);
}
.ts-btn:active:not(:disabled) {
  transform: scale(0.94);
}
.ts-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.ts-btn-play {
  width: 38px;
  height: 30px;
  background: var(--adim);
  border-color: rgba(var(--accent-rgb), 0.4);
  color: var(--accent-text);
}
.ts-btn-play:hover {
  background: var(--accent-strong);
  color: var(--on-accent, #fff);
}
.ts-flip {
  transform: scaleX(-1);
}
.ts-btn-row {
  display: flex;
  gap: 4px;
}
.ts-btn-sm {
  width: 24px;
  height: 24px;
  font-size: 12px;
  border-radius: 6px;
}
.ts-btn-speed {
  width: 46px;
  height: 24px;
  font-size: 11px;
  border-radius: 6px;
  letter-spacing: 0.4px;
}
.ts-btn-active {
  background: var(--adim);
  border-color: rgba(var(--accent-rgb), 0.5);
  color: var(--accent-text);
}
.ts-ctrl-sep {
  width: 26px;
  height: 1px;
  background: var(--border);
  margin: 2px 0;
}

/* ── Event feed ──────────────────────────────────────────── */
.ts-feed {
  position: absolute;
  left: calc(100% + 10px);
  bottom: 4px;
  width: 195px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  pointer-events: none;
}
.ts-toast {
  display: flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 5px 11px 5px 8px;
  border-radius: 10px;
  background: var(--glass-strong);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid var(--border);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
  font-size: 12px;
  font-weight: 600;
  color: var(--t1);
  white-space: nowrap;
}
.ts-toast-birth {
  border-left: 2.5px solid var(--green, #57c99b);
}
.ts-toast-marriage {
  border-left: 2.5px solid var(--amber, #f5a623);
}
.ts-toast-icon {
  flex-shrink: 0;
}
.ts-toast-birth .ts-toast-icon {
  color: var(--green, #57c99b);
}
.ts-toast-marriage .ts-toast-icon {
  color: var(--amber, #f5a623);
}
.ts-toast-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.ts-toast-year {
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--t3);
}
.ts-toast-enter-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s cubic-bezier(0.34, 1.45, 0.5, 1);
}
.ts-toast-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s ease;
}
.ts-toast-enter-from {
  opacity: 0;
  transform: translateX(-14px) scale(0.92);
}
.ts-toast-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

/* ── 水墨 ink theme: the time slider is a narrow hanging scroll — a paper
   strip in a silk mount with a roller at each end; the rail is a stroke of
   ink, the years are brushed and the nubs are little seals ───────────── */
:root[data-theme='ink'] .time-slider {
  border-radius: 2px;
  border-color: var(--ink-mount-line);
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(58, 42, 22, 0.22),
    var(--shadow);
}
:root[data-theme='ink'] .time-slider::before,
:root[data-theme='ink'] .time-slider::after {
  content: '';
  position: absolute;
  left: -8px;
  right: -8px;
  height: 7px;
  border-radius: 3px;
  background:
    var(--ink-bone) left / 7px 100% no-repeat,
    var(--ink-bone) right / 7px 100% no-repeat,
    var(--ink-wood);
  box-shadow: 0 2px 3px rgba(40, 24, 10, 0.3);
  pointer-events: none;
}
:root[data-theme='ink'] .time-slider::before {
  top: -9px;
}
:root[data-theme='ink'] .time-slider::after {
  bottom: -9px;
}
:root[data-theme='ink'] .time-slider.ts-on {
  border-color: rgba(179, 53, 42, 0.45);
}
:root[data-theme='ink'] .ts-readout-cap {
  font-family: var(--font-ink-label);
  font-size: 11px;
  font-variant: small-caps;
  letter-spacing: 0.16em;
}
:root[data-theme='ink'] .ts-readout-year {
  font-family: var(--font-brush);
  font-size: 18px;
  font-weight: 400;
}
:root[data-theme='ink'] .ts-endcap,
:root[data-theme='ink'] .ts-readout-span {
  font-family: var(--font-ink-label);
  font-size: 11px;
  font-style: italic;
}
:root[data-theme='ink'] .ts-rail {
  width: 5px;
  border: none;
  border-radius: 2px 3px 2px 3px;
  background: linear-gradient(
    90deg,
    rgba(28, 26, 23, 0.25),
    rgba(28, 26, 23, 0.5),
    rgba(28, 26, 23, 0.2)
  );
}
:root[data-theme='ink'] .ts-density-cell {
  background: var(--ink-black);
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .ts-fill {
  width: 5px;
  background: linear-gradient(180deg, rgba(179, 53, 42, 0.2), var(--accent));
}
:root[data-theme='ink'] .ts-thumb-core {
  border-radius: 2px 3px 2px 4px;
  border: 1.5px solid #fbf4e6;
  box-shadow:
    0 0 0 1px rgba(90, 15, 10, 0.4),
    0 2px 5px rgba(60, 30, 10, 0.35);
  transform: rotate(-5deg);
}
:root[data-theme='ink'] .ts-thumb-start .ts-thumb-core {
  background: var(--surface);
  border-color: var(--accent);
}
:root[data-theme='ink'] .ts-btn {
  border-radius: 3px;
}
:root[data-theme='ink'] .ts-btn-play {
  border-radius: 2px 4px 3px 5px / 4px 2px 5px 3px;
  background: rgba(179, 53, 42, 0.08);
}
:root[data-theme='ink'] .ts-btn-play:hover {
  background:
    var(--ink-paper-light, none) center / 200px 200px,
    var(--accent-strong);
  background-blend-mode: multiply, normal;
  color: var(--on-accent);
}
:root[data-theme='ink'] .ts-toast {
  border-radius: 2px;
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .ts-toast-year {
  font-family: var(--font-brush);
  font-weight: 400;
}

/* ── Chronicle: the current era + era stripes on the track ── */
.ts-era {
  --ec: var(--accent);
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 3px;
  max-width: 64px;
  padding: 1px 5px;
  border-radius: var(--r-pill);
  background: color-mix(in srgb, var(--ec) 20%, transparent);
  border: 1px solid color-mix(in srgb, var(--ec) 55%, transparent);
  box-shadow: 0 0 10px color-mix(in srgb, var(--ec) 30%, transparent);
}
.ts-era-ic {
  flex-shrink: 0;
  color: var(--ec);
}
.ts-era-name {
  font-size: var(--fs-xs);
  font-weight: 750;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ts-era-stripe {
  --ec: var(--accent);
  position: absolute;
  left: calc(50% + 7px + var(--lane) * 4px);
  width: 3px;
  border-radius: 2px;
  background: var(--ec);
  opacity: 0.75;
  pointer-events: none;
  box-shadow: 0 0 6px color-mix(in srgb, var(--ec) 60%, transparent);
}
.ts-era-enter-active,
.ts-era-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.28s var(--ease-spring);
}
.ts-era-enter-from {
  opacity: 0;
  transform: translateY(5px) scale(0.85);
}
.ts-era-leave-to {
  opacity: 0;
  transform: translateY(-5px) scale(0.85);
}
</style>
