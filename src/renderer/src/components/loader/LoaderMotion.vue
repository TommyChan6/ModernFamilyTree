<template>
  <!-- The loading animations (loaderMotions.ts). Colours come from the theme:
       the thread is the accent, the shuttle / second person the brand teal. -->
  <svg class="lm" :class="'lm-' + motion" viewBox="0 0 200 160" :width="size" aria-hidden="true">
    <!-- ── Weave ─────────────────────────────────────────────────────────── -->
    <template v-if="motion === 'weave'">
      <g class="lm-warps">
        <line
          v-for="(p, i) in warpPieces"
          :key="'w' + i"
          :x1="p.x"
          :x2="p.x"
          :y1="p.y0"
          :y2="p.y1"
        />
        <!-- bridges: the warp shows through until the weft passes over it -->
        <line
          v-for="(b, i) in bridges"
          v-show="!covered(b)"
          :key="'b' + i"
          :x1="b.x"
          :x2="b.x"
          :y1="b.y - L.gap"
          :y2="b.y + L.gap"
        />
      </g>
      <line
        class="lm-reed"
        x1="32"
        x2="168"
        :y1="frame.reed.y"
        :y2="frame.reed.y"
        :style="{ opacity: frame.reed.a * 0.7 }"
      />
      <g class="lm-cloth" :style="{ opacity: frame.alpha }">
        <line
          class="lm-weft"
          :x1="L.knotA.x"
          :x2="L.left"
          :y1="L.knotA.y - frame.lift[0]"
          :y2="L.knotA.y - frame.lift[0]"
          :style="{ opacity: frame.knotA > 0.5 ? 1 : 0 }"
        />
        <g v-for="(row, r) in L.rows" :key="'r' + r" :transform="`translate(0 ${-frame.lift[r]})`">
          <line
            v-for="(s, j) in visibleSegments(row, frame.rows[r])"
            :key="j"
            class="lm-weft"
            :x1="s.x0"
            :x2="s.x1"
            :y1="row.y"
            :y2="row.y"
          />
        </g>
        <path
          v-for="(d, r) in loopPaths"
          :key="'l' + r"
          class="lm-weft lm-loop"
          :d="d"
          pathLength="1"
          :style="{ strokeDashoffset: 1 - frame.loops[r] }"
        />
        <line
          v-if="frame.tail > 0"
          class="lm-weft"
          :x1="lastRow.to"
          :x2="lastRow.to + (L.knotB.x - lastRow.to) * frame.tail"
          :y1="lastRow.y"
          :y2="lastRow.y"
        />
        <circle
          class="lm-knot-a"
          :cx="L.knotA.x"
          :cy="L.knotA.y - frame.lift[0]"
          r="6.5"
          :style="{ transform: `scale(${frame.knotA})` }"
        />
        <circle
          class="lm-knot-b"
          :cx="L.knotB.x"
          :cy="L.knotB.y"
          r="6.5"
          :style="{ transform: `scale(${frame.knotB})` }"
        />
      </g>
      <path
        v-if="frame.shuttle.on"
        class="lm-shuttle"
        :transform="`translate(${frame.shuttle.x} ${frame.shuttle.y})`"
        d="M-9 0Q-4-4.2 0-4.2Q4-4.2 9 0Q4 4.2 0 4.2Q-4 4.2-9 0Z"
      />
    </template>

    <!-- the alternatives share one 160×80 stage, centred -->
    <g v-else transform="translate(8 34) scale(1.15)">
      <!-- ── Heartbeat: two people, a living thread between them ── -->
      <g v-if="motion === 'heartbeat'">
        <path class="lm-beat-thread" d="M36 40 C60 14 100 66 124 40" />
        <circle class="lm-beat-node lm-n1" cx="30" cy="40" r="9" />
        <circle class="lm-beat-node lm-n2" cx="130" cy="40" r="9" />
      </g>
      <!-- ── Thousand Threads: threads grow from one root, one by one ── -->
      <g v-else-if="motion === 'bloom'">
        <path
          v-for="(d, i) in BLOOM"
          :key="i"
          class="lm-bloom"
          :class="{ 'lm-bloom-a': i === 4 }"
          :d="d"
          pathLength="1"
          :style="{ animationDelay: i * 0.09 + 's' }"
        />
        <circle class="lm-root" cx="80" cy="76" r="4" />
      </g>
      <!-- ── Turning Knot: the endless knot 盘长 turns like a tassel ── -->
      <g v-else-if="motion === 'knotspin'" class="lm-spin">
        <svg x="52" y="12" width="56" height="56" viewBox="0 0 64 64" overflow="visible">
          <g transform="rotate(45 32 32) translate(32 32) scale(.8) translate(-32 -32)">
            <path v-for="(d, i) in KNOT" :key="i" class="lm-cord" :d="d" />
            <path v-for="(d, i) in KNOT_OVER" :key="'o' + i" class="lm-cord-gap" :d="d" />
            <path v-for="(d, i) in KNOT_OVER" :key="'p' + i" class="lm-cord" :d="d" />
          </g>
          <path class="lm-cord lm-thin" d="M32 58.5V63" />
        </svg>
      </g>
      <!-- ── Ripple: rings reach the relatives, like the kinship lens ── -->
      <g v-else-if="motion === 'ripple'">
        <circle v-for="k in 3" :key="k" class="lm-rip" :class="'lm-r' + k" cx="80" cy="40" r="9" />
        <circle class="lm-far" cx="34" cy="40" r="4" />
        <circle class="lm-far" cx="126" cy="40" r="4" />
        <circle class="lm-far lm-dim" cx="80" cy="8" r="3" />
        <circle class="lm-core" cx="80" cy="40" r="6.5" />
      </g>
      <!-- ── Lantern Sway: a red lantern swings on its cord ── -->
      <g v-else-if="motion === 'sway'" class="lm-sway">
        <svg x="44" y="2" width="72" height="72" viewBox="0 0 64 64" overflow="visible">
          <path class="lm-cord lm-th lm-thin" d="M32 9V16" />
          <circle class="lm-dot" cx="32" cy="8" r="2.8" />
          <path class="lm-cord" d="M25 17C11 23 11 41 25 47M39 17C53 23 53 41 39 47" />
          <path
            class="lm-cord lm-thin"
            d="M29 17C22 25 22 39 29 47M35 17C42 25 42 39 35 47M32 17V47"
          />
          <path class="lm-cord lm-cap" d="M23 16.5H41M23 47.5H41" />
          <path class="lm-cord lm-cap lm-thin" d="M32 48V52M30 57L28.5 62M32 57V63M34 57L35.5 62" />
          <circle class="lm-tassel" cx="32" cy="54.4" r="2.4" />
        </svg>
      </g>
    </g>
  </svg>
</template>

<script setup>
import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { weaveLayout, weaveFrame, weaveStill } from './loaderMotions'

const props = defineProps({
  motion: { type: String, default: 'weave' },
  size: { type: [Number, String], default: 220 }
})

// ── weave ──
const L = weaveLayout()
const lastRow = L.rows[L.rows.length - 1]
const reduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const frame = shallowRef(reduced ? weaveStill(L) : weaveFrame(0, L))

// The warp, cut wherever a row passes OVER it (bridges fill those cuts until
// the row is woven there).
const warpPieces = []
const bridges = []
L.warps.forEach((x, i) => {
  const cuts = L.rows
    .map((row, r) => ({ y: row.y, r }))
    .filter(({ r }) => L.rows[r].over[i])
    .sort((a, b) => a.y - b.y)
  let y = L.top
  for (const c of cuts) {
    warpPieces.push({ x, y0: y, y1: c.y - L.gap })
    bridges.push({ x, y: c.y, r: c.r })
    y = c.y + L.gap
  }
  warpPieces.push({ x, y0: y, y1: L.bottom })
})
/** Has row b.r been woven across warp b.x yet? */
function covered(b) {
  const row = L.rows[b.r]
  const p = frame.value.rows[b.r]
  if (p <= 0 || frame.value.alpha < 0.5) return false
  const xs = row.from + (row.to - row.from) * p
  return row.dir > 0 ? xs >= b.x : xs <= b.x
}
function visibleSegments(row, p) {
  if (p <= 0) return []
  const xs = row.from + (row.to - row.from) * p
  const out = []
  for (const s of row.segments) {
    if (row.dir > 0) {
      if (xs > s.x0) out.push({ x0: s.x0, x1: Math.min(s.x1, xs) })
    } else if (xs < s.x1) out.push({ x0: Math.max(s.x0, xs), x1: s.x1 })
  }
  return out
}
// Selvedge loops: round the edge where row r ends, up to row r + 1.
const loopPaths = L.rows.slice(0, -1).map((row, r) => {
  const y2 = L.rows[r + 1].y
  return row.to === L.right
    ? `M${L.right} ${row.y}A${L.loop} ${L.loop} 0 0 0 ${L.right} ${y2}`
    : `M${L.left} ${row.y}A${L.loop} ${L.loop} 0 0 1 ${L.left} ${y2}`
})

let raf = 0
let t0 = 0
function tick(now) {
  if (!t0) t0 = now
  frame.value = weaveFrame((now - t0) / 1000, L)
  raf = requestAnimationFrame(tick)
}
function start() {
  stop()
  if (props.motion !== 'weave' || reduced) return
  t0 = 0
  raf = requestAnimationFrame(tick)
}
function stop() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}
onMounted(start)
onBeforeUnmount(stop)
watch(() => props.motion, start)

// ── the alternatives (static geometry) ──
const BLOOM = Array.from({ length: 9 }, (_, i) => {
  const a = ((-64 + 16 * i) * Math.PI) / 180
  const r2 = (v) => Math.round(v * 100) / 100
  return `M80 76 Q${r2(80 + 6 * Math.sin(a))} 40 ${r2(80 + 44 * Math.sin(a))} ${r2(76 - 66 * Math.cos(a))}`
})
const EAR = 'M27 17 C27 8 20 5 14 5 C8.5 5 5 8.5 5 14 C5 20 8 27 17 27'
const KNOT = [
  ...[0, 90, 180, 270].map((deg) => rotatePath(EAR, deg)),
  'M27 17 V47',
  'M37 17 V47',
  'M17 27 H47',
  'M17 37 H47'
]
const KNOT_OVER = ['M23 27 H31', 'M37 23 V31', 'M27 33 V41', 'M33 37 H41']
/** Rotate an absolute path's coordinates about (32,32) by a multiple of 90°. */
function rotatePath(d, deg) {
  const k = (((deg / 90) % 4) + 4) % 4
  return d.replace(/(-?\d*\.?\d+)\s+(-?\d*\.?\d+)/g, (_, xs, ys) => {
    let x = +xs - 32
    let y = +ys - 32
    for (let i = 0; i < k; i++) [x, y] = [-y, x]
    return `${x + 32} ${y + 32}`
  })
}
</script>

<style scoped>
.lm {
  display: block;
  height: auto;
  overflow: visible;
  --lm-a: var(--focus-color, var(--accent)); /* a brighter vermilion on dark grounds */
  --lm-b: var(--brand-2);
  --lm-th: var(--t1);
}
line,
path {
  fill: none;
  stroke-linecap: round;
}

/* weave */
/* opacity on the group, so a bridge overlapping a warp piece never doubles up */
.lm-warps {
  opacity: 0.38;
}
.lm-warps line {
  stroke: var(--lm-th);
  stroke-width: 2.6;
}
.lm-weft {
  stroke: var(--lm-a);
  stroke-width: 3.6;
}
.lm-loop {
  stroke-dasharray: 1;
}
.lm-reed {
  stroke: var(--lm-th);
  stroke-width: 2;
}
.lm-knot-a,
.lm-knot-b {
  transform-box: fill-box;
  transform-origin: center;
}
.lm-knot-a {
  fill: var(--lm-a);
}
.lm-knot-b {
  fill: var(--lm-b);
}
.lm-shuttle {
  fill: var(--lm-b);
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
}

/* heartbeat */
.lm-beat-thread {
  stroke: var(--lm-a);
  stroke-width: 3;
  stroke-dasharray: 4 7;
  animation: lm-flow 0.9s linear infinite;
}
.lm-beat-node {
  transform-box: fill-box;
  transform-origin: center;
  animation: lm-beat 1.8s ease-in-out infinite;
}
.lm-n1 {
  fill: var(--lm-th);
}
.lm-n2 {
  fill: var(--lm-b);
  animation-delay: 0.9s;
}
@keyframes lm-flow {
  to {
    stroke-dashoffset: -11;
  }
}
@keyframes lm-beat {
  0%,
  100% {
    transform: scale(1);
  }
  20% {
    transform: scale(1.35);
  }
  40% {
    transform: scale(1);
  }
}

/* thousand threads */
.lm-bloom {
  stroke: var(--t2);
  stroke-width: 2;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: lm-grow 2.4s var(--ease-out) infinite;
}
.lm-bloom-a {
  stroke: var(--lm-a);
}
.lm-root {
  fill: var(--lm-th);
}
@keyframes lm-grow {
  0% {
    stroke-dashoffset: 1;
    opacity: 1;
  }
  55% {
    stroke-dashoffset: 0;
    opacity: 1;
  }
  85% {
    stroke-dashoffset: 0;
    opacity: 0;
  }
  100% {
    stroke-dashoffset: 1;
    opacity: 0;
  }
}

/* turning knot + lantern */
.lm-cord {
  stroke: var(--lm-a);
  stroke-width: 3.4;
  stroke-linejoin: round;
}
.lm-thin {
  stroke-width: 2.1;
}
.lm-cord-gap {
  stroke: var(--surface);
  stroke-width: 8;
}
.lm-th {
  stroke: var(--lm-th);
}
.lm-cap {
  stroke: var(--lm-b);
}
.lm-dot {
  fill: var(--lm-th);
}
.lm-tassel {
  fill: none;
  stroke: var(--lm-b);
  stroke-width: 2;
}
.lm-spin {
  transform-origin: 80px 40px;
  animation: lm-turn 6s linear infinite;
}
.lm-sway {
  transform-origin: 80px 11px;
  animation: lm-sway 2.6s ease-in-out infinite alternate;
}
@keyframes lm-turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes lm-sway {
  from {
    transform: rotate(-9deg);
  }
  to {
    transform: rotate(9deg);
  }
}

/* ripple */
.lm-rip {
  fill: none;
  stroke: var(--lm-a);
  stroke-width: 2;
  transform-box: fill-box;
  transform-origin: center;
  animation: lm-rip 2.4s ease-out infinite;
}
.lm-r2 {
  animation-delay: 0.8s;
}
.lm-r3 {
  animation-delay: 1.6s;
}
.lm-far {
  fill: var(--t2);
}
.lm-dim {
  fill: var(--t3);
}
.lm-core {
  fill: var(--lm-a);
}
@keyframes lm-rip {
  from {
    transform: scale(0.6);
    opacity: 0.9;
  }
  to {
    transform: scale(3.6);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lm-beat-thread,
  .lm-beat-node,
  .lm-spin,
  .lm-sway,
  .lm-rip {
    animation: none;
  }
  .lm-bloom {
    animation: none;
    stroke-dashoffset: 0;
  }
}
</style>
