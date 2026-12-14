<template>
  <!-- The almanac: a calendar's year as a ring of months (arc length = days),
       festival days as beads, a notch on the leap month, a tick for "today in
       your world" and a dot for the sample date. Month names are set along
       their arcs OUTSIDE the ring, at full length when they fit and shortened
       when they don't; hovering an arc (or focusing a month in the editor's
       list — the `focus` prop) shows its full name + length in the centre.
       Re-lays with a short tween whenever the months change (instant under
       reduced motion). Decorative: the editor's month list says the same
       things, so the SVG is aria-hidden. -->
  <svg
    ref="svgEl"
    class="aw"
    :class="{ mini }"
    :viewBox="`0 0 ${S} ${S}`"
    :width="S"
    :height="S"
    :style="mini ? { width: size + 'px', height: size + 'px' } : null"
    aria-hidden="true"
    focusable="false"
    @pointerleave="hoverIdx = -1"
  >
    <circle class="aw-track" :cx="C" :cy="C" :r="R" />
    <g
      v-for="(seg, i) in shown"
      :key="i"
      class="aw-seg"
      :class="{ lit: i === litIdx }"
      @pointerenter="onHover(i)"
    >
      <title v-if="!mini && seg.name">{{ seg.name }}</title>
      <path
        v-if="!seg.intercalary"
        class="aw-arc"
        :class="{ odd: i % 2 === 1, hot: i === hotIndex }"
        :d="arc(seg.a0, seg.a1, R)"
        :style="{ opacity: seg.o }"
      />
      <!-- a wide invisible band so a thin arc / a bead is easy to hover -->
      <path v-if="!mini" class="aw-hit" :d="arc(seg.a0 - GAP / 2, seg.a1 + GAP / 2, R + 8)" />
      <circle
        v-if="seg.intercalary"
        class="aw-bead"
        :class="{ hot: i === hotIndex }"
        :cx="pt((seg.a0 + seg.a1) / 2, R).x"
        :cy="pt((seg.a0 + seg.a1) / 2, R).y"
        :r="mini ? 3 : 4.6"
        :style="{ opacity: seg.o }"
      />
      <path
        v-if="seg.leap > 0.5 && !mini"
        class="aw-leap"
        :d="arc(Math.max(seg.a0, seg.a1 - 4), seg.a1, R - BAND / 2 - 5)"
        :style="{ opacity: seg.o }"
      />
    </g>
    <!-- month names, curved along their arcs (bottom half flipped to read upright) -->
    <template v-if="!mini">
      <defs>
        <path v-for="l in labels" :id="l.id" :key="l.id" :d="l.d" />
      </defs>
      <text
        v-for="l in labels"
        :key="'t' + l.id"
        class="aw-label"
        :class="{ lit: l.i === litIdx }"
        dominant-baseline="central"
        :style="{ opacity: l.o }"
      >
        <textPath :href="'#' + l.id" startOffset="50%" text-anchor="middle">{{ l.text }}</textPath>
      </text>
    </template>
    <g v-if="todayAngle != null" class="aw-today">
      <line
        :x1="pt(todayAngle, R - BAND / 2 - 9).x"
        :y1="pt(todayAngle, R - BAND / 2 - 9).y"
        :x2="pt(todayAngle, R + BAND / 2 + 3).x"
        :y2="pt(todayAngle, R + BAND / 2 + 3).y"
      />
      <circle
        :cx="pt(todayAngle, R - BAND / 2 - 9).x"
        :cy="pt(todayAngle, R - BAND / 2 - 9).y"
        :r="mini ? 2.6 : 3.4"
      />
    </g>
    <circle
      v-if="sampleAngle != null"
      class="aw-sample"
      :cx="pt(sampleAngle, R).x"
      :cy="pt(sampleAngle, R).y"
      :r="mini ? 3.4 : 5.5"
    />
    <circle v-if="mini" class="aw-hub" :cx="C" :cy="C" r="3" />
    <template v-else-if="centre.name">
      <text class="aw-c-name" :x="C" :y="C - 10" text-anchor="middle" :style="centre.style">
        {{ centre.name }}
      </text>
      <text class="aw-unit" :x="C" :y="C + 12" text-anchor="middle">{{ centre.sub }}</text>
    </template>
    <template v-else>
      <text class="aw-total" :x="C" :y="C - 4" text-anchor="middle">{{ total }}</text>
      <text class="aw-unit" :x="C" :y="C + 16" text-anchor="middle">{{ centerLabel }}</text>
    </template>
  </svg>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { almanac } from '../../../../shared/calendars'

const props = defineProps({
  /** A CalendarDef (draft or saved). */
  calendar: { type: Object, required: true },
  /** Which year to lay out (leap years differ). */
  year: { type: Number, default: 1 },
  /** Rendered size in px (the full wheel draws 1 unit = 1 px). */
  size: { type: Number, default: 280 },
  mini: { type: Boolean, default: false },
  /** Day-of-year (0-based) of "today in your world", or null. */
  todayDay: { type: Number, default: null },
  /** Day-of-year of the sample date, or null. */
  sampleDay: { type: Number, default: null },
  /** Segment (1-based month) to highlight (the sample date's month). */
  hot: { type: Number, default: 0 },
  /** Segment (1-based) focused in the editor's month list: named in the centre. */
  focus: { type: Number, default: 0 },
  centerLabel: { type: String, default: '' },
  /** (n) → "n days" for the centre readout of a focused / hovered month. */
  unitLabel: { type: Function, default: null }
})

const uid = `aw${Math.random().toString(36).slice(2, 8)}`
// Mini cards keep their 200-unit drawing scaled down; the full wheel is 1:1 so
// its text renders at its real px size.
const S = props.mini ? 200 : props.size
const C = S / 2
const BAND = props.mini ? 12 : 14
const R = props.mini ? 82 : Math.round(S / 2 - 40)
const LR = R + BAND / 2 + 12 // the label line, just outside the ring
const FONT_PX = 11.5
const GAP = 1.1 // degrees between months

const lay = computed(() => almanac(props.calendar, props.year))
const total = computed(() => lay.value.total)
const hotIndex = computed(() => (props.hot ? props.hot - 1 : -1))
const hoverIdx = ref(-1)
function onHover(i) {
  if (!props.mini) hoverIdx.value = i
}
const litIdx = computed(() => (hoverIdx.value >= 0 ? hoverIdx.value : props.focus - 1))

/** Target angles (degrees, 0 = top, clockwise) for each segment. */
const target = computed(() => {
  const tot = Math.max(1, lay.value.total)
  const n = lay.value.segments.length
  const usable = 360 - (n > 1 ? GAP * n : 0)
  let a = 0
  return lay.value.segments.map((s) => {
    const w = (s.days / tot) * usable
    const seg = {
      a0: a,
      a1: a + w,
      intercalary: s.intercalary,
      leap: s.leap,
      name: s.name,
      days: s.days,
      o: 1
    }
    a += w + (n > 1 ? GAP : 0)
    return seg
  })
})

// ── The re-lay tween ─────────────────────────────────────────────────────────
const shown = ref(target.value.map((s) => ({ ...s })))
let raf = 0
const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

watch(target, (next) => {
  cancelAnimationFrame(raf)
  if (reduced()) {
    shown.value = next.map((s) => ({ ...s }))
    return
  }
  const from = shown.value.map((s) => ({ ...s }))
  const end = from.length ? from[from.length - 1].a1 : 0
  // New segments grow out of the old ring's end; removed ones fade there.
  const start = next.map((s, i) => from[i] || { ...s, a0: end, a1: end, o: 0 })
  const gone = from.slice(next.length).map((s) => ({ ...s }))
  const t0 = performance.now()
  const DUR = 420
  const step = (now) => {
    const k = Math.min(1, (now - t0) / DUR)
    const e = 1 - Math.pow(1 - k, 3)
    const cur = next.map((s, i) => ({
      ...s,
      a0: start[i].a0 + (s.a0 - start[i].a0) * e,
      a1: start[i].a1 + (s.a1 - start[i].a1) * e,
      o: start[i].o + (1 - start[i].o) * e
    }))
    for (const g of gone)
      cur.push({ ...g, a0: g.a0 + (360 - g.a0) * e, a1: g.a1 + (360 - g.a1) * e, o: 1 - e })
    shown.value = cur
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

// ── Text fitting ─────────────────────────────────────────────────────────────
const svgEl = ref(null)
const family = ref('sans-serif')
let measureCtx = null
const widths = new Map()
onMounted(() => {
  if (svgEl.value) family.value = getComputedStyle(svgEl.value).fontFamily || 'sans-serif'
})
/** Width in px of `text` at `px` (600 weight) in the wheel's own font. */
function textWidth(text, px = FONT_PX) {
  const key = `${family.value}|${px}|${text}`
  let w = widths.get(key)
  if (w == null) {
    if (!measureCtx && typeof document !== 'undefined') {
      measureCtx = document.createElement('canvas').getContext('2d')
    }
    if (measureCtx) {
      measureCtx.font = `600 ${px}px ${family.value}`
      w = measureCtx.measureText(text).width
    } else w = text.length * px * 0.58
    widths.set(key, w)
  }
  return w
}
/** The longest form of a month name that fits `room` px: the full name, else
 *  a 3-letter (CJK: 1–2 character) shortening, else nothing. */
function fitName(name, room) {
  if (!name) return ''
  if (textWidth(name) <= room) return name
  const chars = [...name]
  const wide = /[⺀-￯]/.test(name)
  for (const n of wide ? [2, 1] : [3]) {
    if (chars.length <= n) continue
    const s = chars.slice(0, n).join('')
    if (textWidth(s) <= room) return s
  }
  return ''
}

const labels = computed(() => {
  if (props.mini) return []
  void family.value
  const out = []
  shown.value.forEach((seg, i) => {
    const mid = (seg.a0 + seg.a1) / 2
    // Festival beads are only days wide: give them a little room either side.
    const span = seg.intercalary ? Math.max(seg.a1 - seg.a0, 7) : seg.a1 - seg.a0
    const room = (span * Math.PI * LR) / 180 - 3
    const text = fitName(seg.name, room)
    if (!text) return
    const half = Math.max(span, 4) / 2 + 2
    const flip = mid > 90 && mid < 270
    out.push({
      id: `${uid}-${i}`,
      i,
      text,
      o: seg.o,
      d: flip ? arc(mid + half, mid - half, LR, true) : arc(mid - half, mid + half, LR)
    })
  })
  return out
})

// ── The centre readout: a hovered / focused month by name, else the total ──
const centre = computed(() => {
  const seg = litIdx.value >= 0 ? shown.value[litIdx.value] : null
  if (!seg || props.mini) return { name: '' }
  const name = seg.name || String(litIdx.value + 1)
  const room = 2 * (R - BAND / 2 - 16)
  let px = 15
  while (px > 11 && textWidth(name, px) > room) px -= 0.5
  return {
    name,
    sub: props.unitLabel ? props.unitLabel(seg.days) : String(seg.days),
    style: { fontSize: px + 'px' }
  }
})

const angleOfDay = (d) =>
  d == null || !total.value
    ? null
    : ((d + 0.5) / total.value) *
        (360 - (lay.value.segments.length > 1 ? GAP * lay.value.segments.length : 0)) +
      dayGapOffset(d)
/** Gaps passed before a day (so markers sit inside their month). */
function dayGapOffset(d) {
  if (lay.value.segments.length <= 1) return 0
  let k = 0
  for (const s of lay.value.segments) if (d >= s.start + s.days) k++
  return k * GAP
}
const todayAngle = computed(() => angleOfDay(props.todayDay))
const sampleAngle = computed(() => angleOfDay(props.sampleDay))

function pt(deg, r) {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) }
}
/** An arc a0 → a1 (clockwise), or counter-clockwise when `ccw`. */
function arc(a0, a1, r, ccw = false) {
  const span = Math.max(0.01, Math.abs(a1 - a0))
  if (span >= 359.99) {
    const p = pt(a0, r)
    const q = pt(a0 + 180, r)
    return `M${p.x} ${p.y}A${r} ${r} 0 1 1 ${q.x} ${q.y}A${r} ${r} 0 1 1 ${p.x} ${p.y}`
  }
  const p = pt(a0, r)
  const q = pt(ccw ? a0 - span : a0 + span, r)
  return `M${p.x.toFixed(2)} ${p.y.toFixed(2)}A${r} ${r} 0 ${span > 180 ? 1 : 0} ${ccw ? 0 : 1} ${q.x.toFixed(2)} ${q.y.toFixed(2)}`
}
</script>

<style scoped>
.aw {
  display: block;
  flex: none;
  overflow: visible;
}
.aw-track {
  fill: none;
  stroke: var(--border);
  stroke-width: 14;
  opacity: 0.35;
}
.mini .aw-track {
  stroke-width: 12;
}
.aw-arc {
  fill: none;
  stroke: var(--accent);
  stroke-width: 14;
  stroke-linecap: butt;
  opacity: 0.9;
  transition: stroke-width var(--dur) var(--ease-out);
}
.mini .aw-arc {
  stroke-width: 12;
}
.aw-arc.odd {
  stroke: rgba(var(--accent-rgb), 0.55);
}
.aw-arc.hot {
  stroke: var(--brand-2, var(--accent));
}
.aw-seg.lit .aw-arc {
  stroke-width: 19;
}
.aw-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 34;
  pointer-events: stroke;
}
.mini .aw-seg {
  pointer-events: none;
}
.aw-bead {
  fill: var(--surface);
  stroke: var(--accent-text);
  stroke-width: 2;
}
.aw-bead.hot,
.aw-seg.lit .aw-bead {
  fill: var(--accent);
}
.aw-leap {
  fill: none;
  stroke: var(--accent-text);
  stroke-width: 3;
  stroke-linecap: round;
}
.aw-label {
  fill: var(--t2);
  font-size: 11.5px;
  font-weight: 600;
  pointer-events: none;
}
.aw-label.lit {
  fill: var(--t1);
}
.aw-today line {
  stroke: var(--t1);
  stroke-width: 1.6;
}
.aw-today circle {
  fill: var(--t1);
}
.aw-sample {
  fill: var(--surface);
  stroke: var(--t1);
  stroke-width: 2.2;
  pointer-events: none;
  transition:
    cx var(--dur) var(--ease-out),
    cy var(--dur) var(--ease-out);
}
.aw-hub {
  fill: var(--t3);
}
.aw-total {
  fill: var(--t1);
  font-size: 26px;
  font-weight: 800;
}
.aw-c-name {
  fill: var(--t1);
  font-size: 15px;
  font-weight: 700;
}
.aw-unit {
  fill: var(--t3);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
@media (prefers-reduced-motion: reduce) {
  .aw-sample,
  .aw-arc {
    transition: none;
  }
}
</style>
