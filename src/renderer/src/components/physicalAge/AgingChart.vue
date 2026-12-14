<template>
  <!-- The aging graph: calendar year across, physical age up. An ordinary
       life is the faint diagonal; this body's own clock is the bright line —
       flat where it froze, steeper or shallower where it quickened or slowed,
       and a dotted leap where it jumped through time. Editable: drag a
       stretch's edges (years), its middle up/down (speed), the stop line
       (age) or a jump's ends (years). Inputs beside it are the keyboard way. -->
  <svg
    ref="svgEl"
    class="ac"
    :class="{ 'ac-edit': editable, 'ac-drawn': drawn, 'ac-dragging': !!drag }"
    :viewBox="`0 0 ${width} ${H}`"
    role="img"
    :aria-label="ariaText"
    :style="{ '--lc': color }"
  >
    <defs>
      <pattern
        :id="uid + '-frost'"
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <line x1="0" y1="0" x2="0" y2="6" class="ac-hatch" />
      </pattern>
      <clipPath :id="uid + '-clip'">
        <rect :x="L" :y="T" :width="width - L - R" :height="H - T - B" />
      </clipPath>
    </defs>

    <!-- grid + axes -->
    <g class="ac-grid">
      <line v-for="tk in xTicks" :key="'x' + tk" :x1="X(tk)" :x2="X(tk)" :y1="T" :y2="H - B" />
      <line v-for="tk in yTicks" :key="'y' + tk" :x1="L" :x2="width - R" :y1="Y(tk)" :y2="Y(tk)" />
    </g>
    <g class="ac-axis-text">
      <text v-for="tk in xTicks" :key="'xt' + tk" :x="X(tk)" :y="H - B + 15" text-anchor="middle">
        {{ tk }}
      </text>
      <text v-for="tk in yTicks" :key="'yt' + tk" :x="L - 6" :y="Y(tk) + 4" text-anchor="end">
        {{ tk }}
      </text>
    </g>

    <g :clip-path="`url(#${uid}-clip)`">
      <!-- stretches of altered aging -->
      <g v-for="b in bands" :key="'b' + b.i" class="ac-band" :class="b.cls">
        <rect
          :x="b.x0"
          :y="T"
          :width="Math.max(1, b.x1 - b.x0)"
          :height="H - T - B"
          @pointerdown="editable && start($event, { kind: 'band', i: b.i })"
        />
        <!-- frost hatch over a frozen stretch -->
        <rect
          v-if="b.rate === 0"
          class="ac-frost"
          :x="b.x0"
          :y="T"
          :width="Math.max(1, b.x1 - b.x0)"
          :height="H - T - B"
          :style="{ fill: `url(#${uid}-frost)` }"
        />
        <text :x="(b.x0 + b.x1) / 2" :y="T + 14" text-anchor="middle" class="ac-band-label">
          {{ b.label }}
        </text>
      </g>

      <!-- an ordinary life, for comparison -->
      <line class="ac-diag" :x1="X(diag.x0)" :y1="Y(diag.y0)" :x2="X(diag.x1)" :y2="Y(diag.y1)" />

      <!-- the stop line -->
      <line
        v-if="stopAt != null"
        class="ac-stop"
        :x1="L"
        :x2="width - R"
        :y1="Y(stopAt)"
        :y2="Y(stopAt)"
      />

      <!-- the body's own clock -->
      <polyline
        v-for="(run, k) in runs"
        :key="'r' + k"
        class="ac-life"
        :style="{ '--k': k }"
        pathLength="1"
        :points="run"
      />
      <!-- jumps: a dotted leap at the same age -->
      <path v-for="(j, k) in jumpArcs" :key="'j' + k" class="ac-jump" :d="j.d" />
    </g>

    <!-- markers + handles -->
    <circle v-if="startPt" class="ac-dot" :cx="startPt.x" :cy="startPt.y" r="3.5" />
    <circle v-if="endPt" class="ac-dot ac-dot-end" :cx="endPt.x" :cy="endPt.y" r="3.5" />
    <template v-if="editable">
      <g v-for="b in bands" :key="'h' + b.i">
        <rect
          v-if="b.from != null"
          class="ac-edge"
          :x="b.x0 - 4"
          :y="T"
          width="8"
          :height="H - T - B"
          @pointerdown="start($event, { kind: 'edge', i: b.i, end: 'from' })"
        />
        <rect
          v-if="b.to != null"
          class="ac-edge"
          :x="b.x1 - 4"
          :y="T"
          width="8"
          :height="H - T - B"
          @pointerdown="start($event, { kind: 'edge', i: b.i, end: 'to' })"
        />
      </g>
      <g v-if="stopAt != null" class="ac-stop-h" @pointerdown="start($event, { kind: 'stop' })">
        <rect :x="L" :y="Y(stopAt) - 5" :width="width - L - R" height="10" class="ac-hit" />
        <rect
          :x="width - R - 30"
          :y="Y(stopAt) - 7"
          width="26"
          height="14"
          rx="7"
          class="ac-knob"
        />
        <text :x="width - R - 17" :y="Y(stopAt) + 4" text-anchor="middle" class="ac-knob-t">
          {{ Math.round(stopAt) }}
        </text>
      </g>
      <g v-for="(j, k) in jumpHandles" :key="'jh' + k">
        <circle
          class="ac-jh"
          :cx="j.x"
          :cy="j.y"
          r="5.5"
          @pointerdown="start($event, { kind: 'jump', i: j.i, end: j.end })"
        />
      </g>
    </template>

    <!-- axis titles -->
    <text class="ac-title" :x="width - R" :y="H - B - 6" text-anchor="end">
      {{ t('physicalAge.chart.year') }}
    </text>
    <text class="ac-title" :x="4" :y="T - 3">{{ t('physicalAge.chart.age') }}</text>
    <text
      v-if="diagLabel"
      class="ac-diag-t"
      :x="diagLabel.x"
      :y="diagLabel.y"
      text-anchor="middle"
      :transform="`rotate(${diagLabel.rot} ${diagLabel.x} ${diagLabel.y})`"
    >
      {{ t('physicalAge.chart.ordinary') }}
    </text>
  </svg>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useI18n } from '../../i18n'
import {
  AGING_RATE_STOPS,
  buildWorldline,
  physicalAgeAt,
  worldlinePath
} from '../../../../shared/physicalAge'
import { fmtRate } from '../timeline/TimelineAgeTicks.js'

const props = defineProps({
  /** { birth, death, jumps: [{from,to}], spans: [{from,to,rate}], stopAt } — years. */
  input: { type: Object, required: true },
  /** The present (open lives are drawn up to here). */
  refYear: { type: Number, default: () => new Date().getFullYear() },
  editable: { type: Boolean, default: false },
  color: { type: String, default: 'var(--accent)' }
})
const emit = defineEmits(['span', 'stop', 'jump'])
const { t } = useI18n()
const uid = 'ac' + useId().replace(/[^a-z0-9]/gi, '')

// Drawn in CSS px: the viewBox follows the element's width (text stays crisp
// and at its real size whatever the host's width).
const width = ref(520)
const H = 196
const L = 36
const R = 12
const T = 16
const B = 24

const w = computed(() => buildWorldline(props.input))
const stopAt = computed(() => (props.input.stopAt == null ? null : props.input.stopAt))

// ── Domain ───────────────────────────────────────────────────────────────────
const fin = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const domain = computed(() => {
  const wl = w.value
  const xs = [props.input.birth, props.input.death]
  for (const j of props.input.jumps || []) xs.push(j.from, j.to)
  for (const s of props.input.spans || []) xs.push(s.from, s.to)
  if (wl) for (const p of wl.pieces) xs.push(p.c0, p.c1)
  const vals = xs.map(fin).filter((v) => v != null)
  if (!vals.length) vals.push(props.refYear - 50, props.refYear)
  let x0 = Math.min(...vals)
  let x1 = Math.max(...vals)
  // open lives run to the present (but never shrink the span below 20 years)
  if (wl && !wl.end) x1 = Math.max(x1, props.refYear)
  if (x1 - x0 < 20) x1 = x0 + 20
  const pad = (x1 - x0) * 0.04
  const until = x1
  let amax = 10
  if (wl) {
    for (const run of worldlinePath(wl, until)) {
      for (let i = 1; i < run.pts.length; i += 2) amax = Math.max(amax, run.pts[i])
    }
  }
  if (stopAt.value != null) amax = Math.max(amax, stopAt.value)
  return { x0: x0 - pad, x1: x1 + pad, until, amax: amax * 1.14 }
})
const X = (c) =>
  L + ((c - domain.value.x0) / (domain.value.x1 - domain.value.x0)) * (width.value - L - R)
const Y = (a) => H - B - (a / domain.value.amax) * (H - T - B)
const yearAtX = (x) =>
  domain.value.x0 + ((x - L) / (width.value - L - R)) * (domain.value.x1 - domain.value.x0)
const ageAtY = (y) => ((H - B - y) / (H - T - B)) * domain.value.amax

function niceTicks(lo, hi, n) {
  const span = hi - lo
  if (!(span > 0)) return []
  const raw = span / n
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || mag * 10
  const out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v))
  return out
}
const xTicks = computed(() =>
  niceTicks(domain.value.x0, domain.value.x1, Math.max(2, Math.round(width.value / 110)))
)
const yTicks = computed(() => niceTicks(0, domain.value.amax, 4))

// ── Drawing ──────────────────────────────────────────────────────────────────
const runs = computed(() => {
  const wl = w.value
  if (!wl) return []
  return worldlinePath(wl, domain.value.until).map((run) => {
    const out = []
    for (let i = 0; i < run.pts.length; i += 2)
      out.push(`${X(run.pts[i]).toFixed(1)},${Y(run.pts[i + 1]).toFixed(1)}`)
    return out.join(' ')
  })
})
const jumpArcs = computed(() => {
  const wl = w.value
  if (!wl) return []
  return wl.jumps.map((j) => {
    const x0 = X(j.from),
      x1 = X(j.to),
      y = Y(j.age)
    const lift = Math.min(56, 14 + Math.abs(x1 - x0) * 0.2)
    return { d: `M${x0},${y} C${x0},${y - lift} ${x1},${y - lift} ${x1},${y}` }
  })
})
const jumpHandles = computed(() => {
  const out = []
  ;(props.input.jumps || []).forEach((j, i) => {
    const wl = w.value
    const taken = wl?.jumps.find((x) => x.from === j.from && x.to === j.to)
    const age = taken ? taken.age : null
    if (age == null) return
    if (fin(j.from) != null) out.push({ i, end: 'from', x: X(j.from), y: Y(age) })
    if (fin(j.to) != null && !taken.lost) out.push({ i, end: 'to', x: X(j.to), y: Y(age) })
  })
  return out
})
const startPt = computed(() => {
  const b = fin(props.input.birth)
  return b == null ? null : { x: X(b), y: Y(0) }
})
const endPt = computed(() => {
  const e = w.value?.end
  return e ? { x: X(e.c), y: Y(e.a) } : null
})
const diag = computed(() => {
  const b = fin(props.input.birth) ?? domain.value.x0
  const x1 = Math.min(domain.value.x1, b + domain.value.amax)
  return { x0: b, y0: 0, x1, y1: Math.max(0, x1 - b) }
})
// The "ordinary life" caption rides along the diagonal, below it, where the
// body's own line has left it (no caption while the two coincide).
const diagLabel = computed(() => {
  const d = diag.value
  if (d.y1 < domain.value.amax * 0.3) return null
  const f = 0.7
  const c = d.x0 + (d.x1 - d.x0) * f
  const a = d.y0 + (d.y1 - d.y0) * f
  const wl = w.value
  const here = wl ? physicalAgeAt(wl, c) : null
  if (here != null && Math.abs(Y(here) - Y(a)) < 16) return null
  const rot = (Math.atan2(Y(d.y1) - Y(d.y0), X(d.x1) - X(d.x0)) * 180) / Math.PI
  const nx = Math.sin((rot * Math.PI) / 180) * -11,
    ny = Math.cos((rot * Math.PI) / 180) * 11
  return { x: X(c) + nx, y: Y(a) + ny, rot }
})
const bands = computed(() =>
  (props.input.spans || []).map((s, i) => {
    const from = fin(s.from),
      to = fin(s.to)
    const x0 = X(from ?? domain.value.x0),
      x1 = X(to ?? domain.value.x1)
    const rate = s.rate
    return {
      i,
      from,
      to,
      x0,
      x1,
      rate,
      cls: rate === 0 ? 'frozen' : rate < 1 ? 'slow' : rate > 1 ? 'fast' : 'normal',
      label:
        x1 - x0 < 34
          ? ''
          : rate === 0
            ? t('physicalAge.rates.frozen')
            : t('physicalAge.rateX', { n: fmtRate(rate) })
    }
  })
)
const ariaText = computed(() => {
  const wl = w.value
  if (!wl) return t('physicalAge.chart.aria')
  const end = wl.end ? Math.floor(wl.end.a) : null
  return (
    t('physicalAge.chart.aria') +
    (end != null ? ' · ' + t('physicalAge.diedAt', { n: end }) : '') +
    (wl.jumps.length ? ' · ' + t('physicalAge.chart.jumps', { n: wl.jumps.length }) : '')
  )
})

// ── Draw-in on open (one shot; none under reduced motion) ───────────────────
const drawn = ref(false)
let ro = null
onMounted(() => {
  requestAnimationFrame(() => (drawn.value = true))
  const el = svgEl.value
  if (!el) return
  const fit = () => {
    const wpx = Math.round(el.clientWidth)
    if (wpx > 40 && wpx !== width.value) width.value = wpx
  }
  fit()
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(fit)
    ro.observe(el)
  }
})
onBeforeUnmount(() => ro?.disconnect())

// ── Dragging ─────────────────────────────────────────────────────────────────
const svgEl = ref(null)
const drag = ref(null)
function local(e) {
  const svg = svgEl.value
  const m = svg?.getScreenCTM()
  if (!m) return { x: 0, y: 0 }
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
  return { x: p.x, y: p.y }
}
const stopIndex = (rate) => {
  let best = 0
  AGING_RATE_STOPS.forEach((r, i) => {
    if (Math.abs(r - rate) < Math.abs(AGING_RATE_STOPS[best] - rate)) best = i
  })
  return best
}
function start(e, what) {
  if (!props.editable || e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  const p = local(e)
  const span = what.kind === 'band' ? props.input.spans[what.i] : null
  drag.value = { ...what, y0: p.y, idx0: span ? stopIndex(span.rate) : 0 }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end, { once: true })
}
function move(e) {
  const d = drag.value
  if (!d) return
  const p = local(e)
  if (d.kind === 'edge') {
    emit('span', { i: d.i, [d.end]: Math.round(yearAtX(p.x)) })
  } else if (d.kind === 'band') {
    const n = AGING_RATE_STOPS.length
    const idx = Math.max(0, Math.min(n - 1, d.idx0 + Math.round((d.y0 - p.y) / 16)))
    emit('span', { i: d.i, rate: AGING_RATE_STOPS[idx] })
  } else if (d.kind === 'stop') {
    emit('stop', Math.max(0, Math.round(ageAtY(p.y))))
  } else if (d.kind === 'jump') {
    emit('jump', { i: d.i, end: d.end, year: Math.round(yearAtX(p.x)) })
  }
}
function end() {
  drag.value = null
  window.removeEventListener('pointermove', move)
}
onBeforeUnmount(end)
</script>

<style scoped>
.ac {
  display: block;
  width: 100%;
  height: 196px;
  overflow: visible;
  user-select: none;
  touch-action: none;
}
.ac-grid line {
  stroke: var(--border);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.ac-axis-text text,
.ac-title,
.ac-diag-t {
  fill: var(--t3);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.ac-title {
  font-weight: 650;
  fill: var(--t2);
}
.ac-diag-t {
  font-style: italic;
}
.ac-diag {
  stroke: var(--t3);
  stroke-width: 1.2;
  stroke-dasharray: 4 5;
  opacity: 0.8;
}
.ac-band rect {
  fill: rgba(var(--accent-rgb), 0.07);
  stroke: none;
}
.ac-band .ac-frost {
  pointer-events: none;
}
.ac-band.frozen rect {
  stroke: none;
}
.ac-hatch {
  stroke: var(--t2);
  stroke-width: 1.2;
  opacity: 0.3;
}
.ac-band.fast rect {
  fill: rgba(var(--accent-rgb), 0.14);
}
.ac-band-label {
  fill: var(--t2);
  font-size: 12px;
  font-weight: 650;
}
.ac-stop {
  stroke: var(--lc);
  stroke-width: 1.2;
  stroke-dasharray: 2 4;
  opacity: 0.8;
}
.ac-life {
  fill: none;
  stroke: var(--lc);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
}
.ac-drawn .ac-life {
  transition: stroke-dashoffset 900ms var(--ease-out, ease-out);
  transition-delay: calc(var(--k) * 260ms);
  stroke-dashoffset: 0;
}
.ac-jump {
  fill: none;
  stroke: var(--lc);
  stroke-width: 1.6;
  stroke-dasharray: 1.5 4;
  stroke-linecap: round;
  opacity: 0;
}
.ac-drawn .ac-jump {
  opacity: 0.85;
  transition: opacity 400ms var(--ease-out, ease-out) 600ms;
}
.ac-dot {
  fill: var(--bg-elev, var(--bg));
  stroke: var(--lc);
  stroke-width: 2;
}
.ac-dot-end {
  fill: var(--lc);
}
.ac-edit .ac-band rect {
  cursor: ns-resize;
}
.ac-edge {
  fill: transparent;
  cursor: ew-resize;
}
.ac-edge:hover {
  fill: rgba(var(--accent-rgb), 0.18);
}
.ac-stop-h {
  cursor: ns-resize;
}
.ac-hit {
  fill: transparent;
}
.ac-knob {
  fill: var(--lc);
}
.ac-knob-t {
  fill: var(--on-accent);
  font-size: 11px;
  font-weight: 700;
}
.ac-jh {
  fill: var(--bg-elev, var(--bg));
  stroke: var(--lc);
  stroke-width: 2;
  cursor: ew-resize;
}
.ac-jh:hover {
  fill: var(--lc);
}
.ac-dragging,
.ac-dragging * {
  cursor: grabbing;
}
@media (prefers-reduced-motion: reduce) {
  .ac-life {
    stroke-dashoffset: 0;
    stroke-dasharray: none;
  }
  .ac-drawn .ac-life,
  .ac-drawn .ac-jump {
    transition: none;
  }
}
</style>
