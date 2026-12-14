<template>
  <div
    ref="trackEl"
    class="hb"
    :class="{ 'hb-compact': compact, 'hb-edit': editable, 'hb-dragging': drag }"
    :style="{ '--lanes': compact ? 1 : laneCount }"
  >
    <div class="hb-track" aria-hidden="true"></div>
    <!-- collapsed: what's in force where (gaps hatched) -->
    <template v-if="compact">
      <div
        v-for="(pc, i) in pieces"
        :key="i"
        class="hb-piece"
        :class="{
          'hb-gap': !pc.entry,
          'hb-open-l': pc.lo <= domain.lo,
          'hb-open-r': pc.hi >= domain.hi
        }"
        :style="pieceStyle(pc)"
        :title="
          pc.entry
            ? labelOf(pc.entry) + ' · ' + spanText(pc.entry.timeframe)
            : t('timeframes.unknown')
        "
      >
        <span v-if="pc.entry && showText" class="hb-text">{{ labelOf(pc.entry) }}</span>
      </div>
    </template>
    <!-- expanded: every period on its lane, with drag handles -->
    <template v-else>
      <div
        v-for="(e, i) in sorted"
        :key="e.id"
        class="hb-seg"
        :class="{
          'hb-sel': e.id === selectedId,
          'hb-warn': warnIds && warnIds.has(e.id),
          'hb-open-l': openL(e),
          'hb-open-r': openR(e)
        }"
        :style="segStyle(e, i)"
      >
        <button
          class="hb-seg-body"
          type="button"
          :aria-pressed="e.id === selectedId"
          :aria-label="labelOf(e) + ', ' + spanText(e.timeframe)"
          :title="labelOf(e) + ' · ' + spanText(e.timeframe)"
          @click="emit('select', e.id)"
        >
          <span class="hb-text">{{ labelOf(e) || t('timeframes.empty') }}</span>
        </button>
        <template v-if="editable">
          <button
            v-if="!openL(e)"
            class="hb-handle hb-h-l"
            type="button"
            :aria-label="t('timeframes.a11y.start', { value: labelOf(e) })"
            aria-keyshortcuts="ArrowLeft ArrowRight"
            @pointerdown="startDrag($event, e, 'from')"
            @keydown="nudge($event, e, 'from')"
          ></button>
          <button
            v-if="!openR(e)"
            class="hb-handle hb-h-r"
            type="button"
            :aria-label="t('timeframes.a11y.end', { value: labelOf(e) })"
            aria-keyshortcuts="ArrowLeft ArrowRight"
            @pointerdown="startDrag($event, e, 'to')"
            @keydown="nudge($event, e, 'to')"
          ></button>
        </template>
      </div>
    </template>
    <div
      v-if="playhead != null && inDomain(playhead)"
      class="hb-playhead"
      :style="{ left: pct(playhead) + '%' }"
    >
      <span class="hb-ph-dot"></span>
    </div>
    <div
      v-if="drag"
      class="hb-drag-year"
      :style="{ left: pct(drag.year + (drag.side === 'to' ? 1 : 0)) + '%' }"
    >
      {{ drag.year }}
    </div>
    <div v-if="axis" class="hb-axis" aria-hidden="true">
      <span>{{ Math.round(domain.lo) }}</span>
      <span>{{ Math.round(domain.hi) - 1 }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../../i18n'
import { spanOf, sortEntries } from '../../../../shared/timeframes'
import { piecesIn, laneOf, spanText } from './historyFormat'

const props = defineProps({
  entries: { type: Array, required: true }, // [{ id, value, timeframe }]
  domain: { type: Object, required: true }, // { lo, hi } in years
  labelOf: { type: Function, required: true }, // entry → text
  colorOf: { type: Function, default: null }, // entry → css colour | ''
  compact: { type: Boolean, default: false },
  editable: { type: Boolean, default: false },
  selectedId: { type: String, default: null },
  warnIds: { type: Object, default: null }, // Set of entry ids
  playhead: { type: Number, default: null },
  axis: { type: Boolean, default: false },
  showText: { type: Boolean, default: true }
})
const emit = defineEmits(['select', 'retime'])
const { t } = useI18n()

const trackEl = ref(null)
const sorted = computed(() => sortEntries(props.entries))
const lanes = computed(() => laneOf(sorted.value))
const laneCount = computed(() =>
  sorted.value.length ? Math.max(0, ...lanes.value.values()) + 1 : 1
)
const pieces = computed(() => piecesIn(props.entries, props.domain.lo, props.domain.hi))

const span = (e) => spanOf(e.timeframe)
const openL = (e) => span(e).lo === -Infinity
const openR = (e) => span(e).hi === Infinity
const width = () => props.domain.hi - props.domain.lo || 1
const pct = (k) => Math.max(0, Math.min(100, ((k - props.domain.lo) / width()) * 100))
const inDomain = (k) => k >= props.domain.lo && k <= props.domain.hi

const PALETTE = [
  'var(--accent)',
  'var(--brand-2, var(--accent))',
  'color-mix(in oklab, var(--accent) 55%, var(--brand-2, var(--t2)))',
  'color-mix(in oklab, var(--accent) 60%, var(--t2))'
]
function colour(e, i) {
  return (props.colorOf && props.colorOf(e)) || PALETTE[i % PALETTE.length]
}
function pieceStyle(pc) {
  const i = pc.entry ? sorted.value.indexOf(pc.entry) : 0
  return {
    left: pct(pc.lo) + '%',
    width: Math.max(0.5, pct(pc.hi) - pct(pc.lo)) + '%',
    '--seg': pc.entry ? colour(pc.entry, i) : 'transparent'
  }
}
function segStyle(e, i) {
  const s = span(e)
  const a = pct(s.lo === -Infinity ? props.domain.lo : s.lo)
  // a handover's earlier period stops where the next one starts
  const hi = Math.min(s.hi, lanes.value.clip?.get(e.id) ?? Infinity)
  const b = pct(hi === Infinity ? props.domain.hi : hi)
  return {
    left: a + '%',
    width: Math.max(1.2, b - a) + '%',
    '--lane': lanes.value.get(e.id) || 0,
    '--seg': colour(e, i)
  }
}

// ── dragging an edge (year snapped; one draft update per year crossed) ─────
const drag = ref(null) // { id, side, year }
function yearAtX(clientX) {
  const r = trackEl.value.getBoundingClientRect()
  const k = props.domain.lo + ((clientX - r.left) / Math.max(1, r.width)) * width()
  return Math.round(k)
}
function limits(e, side) {
  const s = span(e)
  // a period keeps at least its own year
  if (side === 'from') return [-Infinity, s.hi === Infinity ? Infinity : Math.ceil(s.hi) - 1]
  return [s.lo === -Infinity ? -Infinity : Math.floor(s.lo), Infinity]
}
function startDrag(ev, e, side) {
  if (ev.button !== 0) return
  ev.preventDefault()
  ev.currentTarget.setPointerCapture?.(ev.pointerId)
  emit('select', e.id)
  const [min, max] = limits(e, side)
  const move = (m) => {
    // the "to" handle sits at the END of its year: aim it a year earlier
    const raw = yearAtX(m.clientX) - (side === 'to' ? 1 : 0)
    const year = Math.min(max, Math.max(min, raw))
    if (drag.value && drag.value.year === year) return
    drag.value = { id: e.id, side, year }
    emit('retime', e.id, side, year)
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    drag.value = null
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}
function nudge(ev, e, side) {
  const d = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0
  if (!d) return
  ev.preventDefault()
  const s = span(e)
  const cur = side === 'from' ? Math.floor(s.lo) : Math.ceil(s.hi) - 1
  const [min, max] = limits(e, side)
  const year = Math.min(max, Math.max(min, cur + d * (ev.shiftKey ? 10 : 1)))
  if (year !== cur) emit('retime', e.id, side, year)
}
</script>

<style scoped>
.hb {
  --lane-h: 24px;
  position: relative;
  height: calc(var(--lanes) * (var(--lane-h) + 4px) + 4px);
  user-select: none;
}
.hb-compact {
  --lane-h: 8px;
  height: 10px;
}
.hb-compact.hb-labels {
  height: 18px;
}
.hb-track {
  position: absolute;
  inset: 0;
  border-radius: 6px;
  background: color-mix(in srgb, var(--elevated) 70%, transparent);
  border: 1px solid var(--border);
}
.hb-compact .hb-track {
  border-radius: 999px;
}
.hb-piece {
  position: absolute;
  top: 1px;
  bottom: 1px;
  background: color-mix(in srgb, var(--seg) 55%, transparent);
  border-radius: 999px;
  overflow: hidden;
}
.hb-piece.hb-gap {
  background: repeating-linear-gradient(
    -45deg,
    transparent 0 3px,
    color-mix(in srgb, var(--t3) 35%, transparent) 3px 4px
  );
}
.hb-piece .hb-text {
  display: none;
}
.hb-open-l.hb-piece,
.hb-open-l .hb-seg-body {
  mask-image: linear-gradient(to right, transparent, #000 18px);
}
.hb-open-r.hb-piece,
.hb-open-r .hb-seg-body {
  mask-image: linear-gradient(to left, transparent, #000 18px);
}
.hb-open-l.hb-open-r.hb-piece,
.hb-open-l.hb-open-r .hb-seg-body {
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 18px,
    #000 calc(100% - 18px),
    transparent
  );
}

.hb-seg {
  position: absolute;
  top: calc(4px + var(--lane) * (var(--lane-h) + 4px));
  height: var(--lane-h);
  transition:
    left 0.12s var(--ease-out, ease-out),
    width 0.12s var(--ease-out, ease-out);
}
.hb-dragging .hb-seg {
  transition: none;
}
.hb-seg-body {
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  padding: 0 8px;
  border: none;
  border-top: 2px solid var(--seg);
  border-radius: 5px;
  background: color-mix(in srgb, var(--seg) 20%, var(--surface));
  color: var(--t1);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  min-width: 0;
  overflow: hidden;
}
.hb-seg-body:hover {
  background: color-mix(in srgb, var(--seg) 30%, var(--surface));
}
.hb-sel .hb-seg-body {
  box-shadow:
    0 0 0 1.5px var(--seg),
    0 2px 8px rgba(0, 0, 0, 0.12);
}
.hb-warn .hb-seg-body {
  background-image: repeating-linear-gradient(
    -45deg,
    transparent 0 5px,
    rgba(var(--danger-rgb), 0.16) 5px 7px
  );
}
.hb-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hb-handle {
  position: absolute;
  top: 2px;
  bottom: 2px;
  width: 10px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: ew-resize;
  touch-action: none;
}
.hb-handle::after {
  content: '';
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 4px;
  width: 2px;
  border-radius: 2px;
  background: var(--seg);
  opacity: 0;
  transition: opacity 0.12s;
}
.hb-seg:hover .hb-handle::after,
.hb-sel .hb-handle::after,
.hb-handle:focus-visible::after {
  opacity: 1;
}
.hb-handle:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
  border-radius: 3px;
}
.hb-h-l {
  left: -5px;
}
.hb-h-r {
  right: -5px;
}
.hb-playhead {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  margin-left: -1px;
  background: var(--accent-text);
  border-radius: 1px;
  pointer-events: none;
  transition: left 0.08s linear;
}
.hb-ph-dot {
  position: absolute;
  top: -3px;
  left: -3px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-text);
}
.hb-drag-year {
  position: absolute;
  top: -22px;
  transform: translateX(-50%);
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--t1);
  color: var(--bg);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.hb-axis {
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  display: flex;
  justify-content: space-between;
  padding-top: 3px;
  font-size: 11px;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  .hb-seg,
  .hb-playhead {
    transition: none;
  }
}
:root[data-theme='ink'] .hb-seg-body,
:root[data-theme='ink'] .hb-track {
  border-radius: 2px;
}
</style>
