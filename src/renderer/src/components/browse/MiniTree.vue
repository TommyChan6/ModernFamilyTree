<template>
  <!-- Cover: the real tree as a small plotted chart, fitted into the card art.
       Colours come from --mt-* custom properties so the card can retint it per theme. -->
  <svg
    v-if="variant === 'cover'"
    class="mt-cover"
    :viewBox="coverBox"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
  >
    <line
      v-for="g in layout.generations"
      :key="'g' + g"
      class="mt-rule"
      :x1="-0.9"
      :x2="layout.width + 0.9"
      :y1="(g - 1) * ROW"
      :y2="(g - 1) * ROW"
    />
    <path v-for="(l, i) in coverLinks" :key="'l' + i" :d="l.d" class="mt-clink" :class="l.kind" />
    <circle
      v-for="n in layout.nodes"
      :key="n.id"
      :cx="n.x"
      :cy="n.y * ROW"
      :r="highlightSet.has(n.name) ? 0.3 : 0.19"
      class="mt-cnode"
      :class="[n.gender, { hit: highlightSet.has(n.name) }]"
    />
  </svg>

  <!-- Hero: a large pedigree plate — generation rules with roman numerals, the
       lines ink themselves in generation by generation, then each person lands. -->
  <svg
    v-else-if="variant === 'hero'"
    class="mt-hero"
    :viewBox="heroBox"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
  >
    <g v-for="g in layout.generations" :key="'g' + g">
      <line
        class="mt-rule"
        :x1="HERO_LEFT + 0.55"
        :x2="layout.width + 0.8"
        :y1="(g - 1) * hrow"
        :y2="(g - 1) * hrow"
      />
      <text class="mt-numeral" font-size="0.34" :x="HERO_LEFT" :y="(g - 1) * hrow" dy="0.35em">
        {{ roman(g) }}
      </text>
    </g>
    <path
      v-for="(l, i) in heroLinks"
      :key="'l' + i"
      :d="l.d"
      pathLength="1"
      class="mt-hlink"
      :class="l.kind"
      :style="{ animationDelay: l.delay }"
    />
    <g
      v-for="n in layout.nodes"
      :key="n.id"
      class="mt-hnode"
      :class="[n.gender, { hit: highlightSet.has(n.name) }]"
      :transform="`translate(${n.x} ${n.y * hrow})`"
    >
      <g class="mt-hpop" :style="{ animationDelay: nodeDelay(n) }">
        <circle class="mt-hdot" r="0.27" />
        <text class="mt-hinitial" font-size="0.26" dy="0.36em">{{ initial(n.name) }}</text>
      </g>
      <text
        v-if="heroLabels"
        class="mt-hname"
        font-size="0.19"
        y="0.56"
        dy="0.35em"
        :style="{ animationDelay: nodeDelay(n) }"
      >
        {{ firstName(n.name) }}
      </text>
    </g>
  </svg>

  <!-- Full: pan / zoom / pick -->
  <div
    v-else
    ref="boxRef"
    class="mt-full"
    :class="{ dragging }"
    @wheel.prevent="onWheel"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @dblclick="fit"
  >
    <svg
      class="mt-svg"
      role="group"
      :aria-label="t('a11y.browse.tree', { n: layout.nodes.length })"
    >
      <g :transform="`translate(${view.tx} ${view.ty}) scale(${view.k})`">
        <path
          v-for="(l, i) in fullLinks"
          :key="'l' + i"
          :d="l.d"
          class="mt-link"
          :class="[l.kind, 't-' + l.type, { lit: litIds.has(l.a) || litIds.has(l.b) }]"
        >
          <title v-if="l.label">{{ l.label }}</title>
        </path>
        <g
          v-for="n in layout.nodes"
          :key="n.id"
          class="mt-node"
          role="button"
          tabindex="0"
          :aria-label="nodeLabel(n)"
          :aria-pressed="n.id === selected"
          :class="[
            n.gender,
            {
              sel: n.id === selected,
              hit: highlightSet.has(n.name),
              dim: dimOthers && !litIds.has(n.id)
            }
          ]"
          :transform="`translate(${n.x * UX} ${n.y * UY})`"
          @pointerenter="hover = n.id"
          @pointerleave="hover = null"
          @click.stop="pick(n.id)"
          @keydown.enter.space.self.prevent="pick(n.id)"
        >
          <circle class="mt-halo" r="24" />
          <circle class="mt-dot" r="16" />
          <text class="mt-initial" dy="0.36em">{{ initial(n.name) }}</text>
          <text class="mt-name" y="31">{{ short(n.name) }}</text>
          <text v-if="n.role" class="mt-role" y="43">{{ short(n.role, 16) }}</text>
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { computed, reactive, ref, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useI18n } from '../../i18n'
import { genderLabel } from '../../lib/dataLabels'

const props = defineProps({
  /** TreeLayout from browseModel.treeOf() */
  layout: { type: Object, required: true },
  variant: { type: String, default: 'cover' }, // 'cover' | 'full'
  selected: { type: String, default: null },
  /** Person names to make glow (search hits). */
  highlight: { type: Array, default: () => [] }
})
const emit = defineEmits(['pick'])

const { t } = useI18n()
// Spoken name of a node: name, role and (colour-coded) gender in words.
function nodeLabel(n) {
  const g = n.gender === 'm' ? genderLabel('male') : n.gender === 'f' ? genderLabel('female') : ''
  return [n.name, n.role, g].filter(Boolean).join(', ')
}

const ROW = 1.35 // cover row height in layout units
const UX = 96 // full-view px per layout unit
const UY = 118

const highlightSet = computed(() => new Set(props.highlight))
const nodeById = computed(() => new Map(props.layout.nodes.map((n) => [n.id, n])))

// ── Cover ────────────────────────────────────────────────────────────────────
const coverBox = computed(() => {
  const w = Math.max(props.layout.width, 3)
  const h = Math.max((props.layout.generations - 1) * ROW, 1.2)
  const padX = 0.9
  const padY = 0.8
  const ox = (props.layout.width - w) / 2
  return `${ox - padX} ${-padY} ${w + padX * 2} ${h + padY * 2}`
})

function linkPath(a, b, kind, sx, sy) {
  const x1 = a.x * sx
  const y1 = a.y * sy
  const x2 = b.x * sx
  const y2 = b.y * sy
  if (kind === 'parent') {
    const my = (y1 + y2) / 2
    return `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`
  }
  if (kind === 'spouse' && a.y === b.y) {
    const lift = Math.min(Math.abs(x2 - x1) * 0.12, sy * 0.25)
    return `M${x1} ${y1} Q${(x1 + x2) / 2} ${y1 - lift} ${x2} ${y2}`
  }
  // Other bonds arc above the pair so they read as overlays, not lineage.
  const lift = Math.max(sy * 0.35, Math.abs(x2 - x1) * 0.22)
  return `M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.min(y1, y2) - lift} ${x2} ${y2}`
}

const coverLinks = computed(() =>
  props.layout.links
    .map((l) => {
      const a = nodeById.value.get(l.a)
      const b = nodeById.value.get(l.b)
      return a && b ? { kind: l.kind, d: linkPath(a, b, l.kind, 1, ROW) } : null
    })
    .filter(Boolean)
)

// ── Hero ─────────────────────────────────────────────────────────────────────
// Row height adapts to the tree's shape so a deep, narrow lineage still fills
// the (wide) plate: aim for a ~0.55 height/width ratio, within sane bounds.
const hrow = computed(() => {
  const gaps = Math.max(props.layout.generations - 1, 1)
  return Math.min(1.5, Math.max(0.62, (Math.max(props.layout.width, 3) * 0.55) / gaps))
})
const HERO_LEFT = -1.5 // the numeral margin, left of the first node
const STEP = 0.17 // seconds between generations in the draw-in
const heroBox = computed(() => {
  const w = Math.max(props.layout.width, 3)
  const h = Math.max((props.layout.generations - 1) * hrow.value, 1.2)
  return `${HERO_LEFT - 0.35} -0.75 ${w - HERO_LEFT + 1.25} ${h + 1.7}`
})
// Names only while they can't collide into mush.
const heroLabels = computed(() => props.layout.nodes.length <= 34 && hrow.value >= 1.1)
const heroLinks = computed(() =>
  props.layout.links
    .map((l) => {
      const a = nodeById.value.get(l.a)
      const b = nodeById.value.get(l.b)
      if (!a || !b) return null
      const gen = Math.min(a.y, b.y) + (l.kind === 'parent' ? 0.5 : 0.8)
      return { kind: l.kind, d: linkPath(a, b, l.kind, 1, hrow.value), delay: `${gen * STEP}s` }
    })
    .filter(Boolean)
)
function nodeDelay(n) {
  return `${n.y * STEP + 0.12}s`
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
function roman(n) {
  return ROMAN[n - 1] || String(n)
}
function firstName(name) {
  const clean = name.replace(/^[“"'(]/, '')
  // Latin names: the first word; CJK names have no spaces, so keep a few glyphs.
  const word = clean.includes(' ') ? clean.split(' ')[0] : clean
  return short(word, 9)
}

// ── Full ─────────────────────────────────────────────────────────────────────
const boxRef = ref(null)
const view = reactive({ k: 1, tx: 0, ty: 0 })
const hover = ref(null)
const dragging = ref(false)

const fullLinks = computed(() =>
  props.layout.links
    .map((l) => {
      const a = nodeById.value.get(l.a)
      const b = nodeById.value.get(l.b)
      return a && b ? { ...l, d: linkPath(a, b, l.kind, UX, UY) } : null
    })
    .filter(Boolean)
)

// The hovered (or selected) person and everyone they're bonded to.
const focusId = computed(() => hover.value || props.selected)
const litIds = computed(() => {
  const id = focusId.value
  const out = new Set()
  if (!id) return out
  out.add(id)
  for (const l of props.layout.links) {
    if (l.a === id) out.add(l.b)
    if (l.b === id) out.add(l.a)
  }
  return out
})
const dimOthers = computed(() => !!focusId.value)

function initial(name) {
  const clean = name.replace(/^[“"'(]/, '')
  return [...clean][0] || '?'
}
function short(s, max = 13) {
  const chars = [...s]
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : s
}

function fit() {
  const el = boxRef.value
  if (!el) return
  const cw = el.clientWidth
  const ch = el.clientHeight
  const w = props.layout.width * UX + UX * 1.4
  const h = (props.layout.generations - 1) * UY + UY * 1.3
  const k = Math.min(cw / w, ch / h, 1.35)
  view.k = k
  view.tx = (cw - props.layout.width * UX * k) / 2
  view.ty = (ch - (props.layout.generations - 1) * UY * k) / 2 - 6 * k
}

function zoomAt(px, py, factor) {
  const k = Math.min(3, Math.max(0.25, view.k * factor))
  const f = k / view.k
  view.tx = px - (px - view.tx) * f
  view.ty = py - (py - view.ty) * f
  view.k = k
}

function onWheel(e) {
  const r = boxRef.value.getBoundingClientRect()
  zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015))
}

let drag = null
function onDown(e) {
  if (e.button !== 0) return
  drag = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false }
}
function onMove(e) {
  if (!drag) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 4) return
  if (!drag.moved) {
    drag.moved = true
    dragging.value = true
    boxRef.value?.setPointerCapture?.(e.pointerId)
  }
  view.tx = drag.tx + dx
  view.ty = drag.ty + dy
}
function onUp() {
  // A drag that moved must not also count as a click on the node under it.
  if (drag?.moved) suppressClick = Date.now()
  drag = null
  dragging.value = false
}
let suppressClick = 0
function pick(id) {
  if (Date.now() - suppressClick < 60) return
  emit('pick', props.selected === id ? null : id)
}

let ro = null
onMounted(async () => {
  if (props.variant !== 'full') return
  await nextTick()
  fit()
  ro = new ResizeObserver(() => fit())
  if (boxRef.value) ro.observe(boxRef.value)
})
onUnmounted(() => ro?.disconnect())
watch(
  () => props.layout,
  () => nextTick(fit)
)

defineExpose({ fit, zoomIn: () => zoomCenter(1.25), zoomOut: () => zoomCenter(0.8) })
function zoomCenter(f) {
  const el = boxRef.value
  if (el) zoomAt(el.clientWidth / 2, el.clientHeight / 2, f)
}
</script>

<style scoped>
/* Colours are custom properties so the host retints the art per theme:
   the defaults are light ink on a dark plate (BrowseCard / BrowsePage swap
   them for dark ink on paper in the light themes). Everything here is static
   on purpose — dozens of covers × dozens of nodes; an infinite animation or a
   per-node filter would keep the whole grid repainting. */
.mt-cover,
.mt-hero {
  --_line: var(--mt-line, rgba(255, 255, 255, 0.34));
  --_strong: var(--mt-strong, rgba(255, 255, 255, 0.62));
  --_node: var(--mt-node, #eef1f8);
  --_m: var(--mt-m, #a9c6ff);
  --_f: var(--mt-f, #ffb9d3);
  --_hit: var(--mt-hit, #ffd866);
  --_rule: var(--mt-rule, rgba(255, 255, 255, 0.08));
  --_label: var(--mt-label, rgba(255, 255, 255, 0.78));
  --_plate: var(--mt-plate, #1a1d2a);
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}
.mt-rule {
  stroke: var(--_rule);
  stroke-width: 0.03;
  stroke-dasharray: 0.06 0.1;
}
.mt-clink {
  fill: none;
  stroke: var(--_line);
  stroke-width: 0.05;
  stroke-linecap: round;
}
.mt-clink.spouse {
  stroke: var(--_strong);
  stroke-width: 0.065;
}
.mt-clink.other {
  stroke-dasharray: 0.12 0.12;
  opacity: 0.7;
}
.mt-cnode {
  fill: var(--_node);
}
.mt-cnode.m {
  fill: var(--_m);
}
.mt-cnode.f {
  fill: var(--_f);
}
.mt-cnode.hit {
  fill: var(--_hit);
  stroke: var(--_plate);
  stroke-width: 0.06;
}

/* ── Hero plate ──────────────────────────────────────────────────────────── */
.mt-hero .mt-rule {
  stroke-width: 0.022;
}
.mt-numeral {
  fill: var(--_label);
  opacity: 0.55;
  font-family: var(--font-ink-serif);
  font-style: italic;
  text-anchor: start;
}
.mt-hlink {
  fill: none;
  stroke: var(--_line);
  stroke-width: 0.035;
  stroke-linecap: round;
  /* drawn in once: dash = the whole (normalised) path, offset slides to 0 */
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
  animation: mt-ink 0.7s var(--ease-out) backwards;
}
.mt-hlink.spouse {
  stroke: var(--_strong);
  stroke-width: 0.05;
}
.mt-hlink.other {
  opacity: 0.6;
}
@keyframes mt-ink {
  from {
    stroke-dashoffset: 1;
  }
}
.mt-hpop {
  transform-box: fill-box;
  transform-origin: center;
  animation: mt-land 0.5s var(--ease-spring) backwards;
}
@keyframes mt-land {
  from {
    opacity: 0;
    transform: scale(0.3);
  }
}
.mt-hdot {
  fill: var(--_node);
  stroke: var(--_plate);
  stroke-width: 0.05;
}
.mt-hnode.m .mt-hdot {
  fill: var(--_m);
}
.mt-hnode.f .mt-hdot {
  fill: var(--_f);
}
.mt-hnode.hit .mt-hdot {
  fill: var(--_hit);
}
.mt-hinitial {
  fill: var(--_plate);
  font-weight: 700;
  text-anchor: middle;
}
.mt-hname {
  fill: var(--_label);
  font-weight: 600;
  text-anchor: middle;
  animation: mt-fade 0.5s ease backwards;
}
@keyframes mt-fade {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mt-hlink,
  .mt-hpop,
  .mt-hname {
    animation: none;
  }
}

.mt-full {
  position: absolute;
  inset: 0;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.mt-full.dragging {
  cursor: grabbing;
}
.mt-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.mt-link {
  fill: none;
  stroke: rgba(255, 255, 255, 0.28);
  stroke-width: 1.6;
  stroke-linecap: round;
  transition:
    stroke 0.2s ease,
    opacity 0.2s ease,
    stroke-width 0.2s ease;
}
.mt-link.spouse {
  stroke: rgba(255, 255, 255, 0.6);
  stroke-width: 2.2;
}
.mt-link.other {
  stroke-dasharray: 5 5;
  stroke-width: 1.8;
  opacity: 0.8;
}
.mt-link.t-rival {
  stroke: var(--danger);
}
.mt-link.t-friends {
  stroke: var(--green);
}
.mt-link.t-mentor,
.mt-link.t-subordinate {
  stroke: var(--accent-2);
}
.mt-link.t-likes {
  stroke: var(--pink);
}
.mt-link.t-sibling {
  stroke: var(--amber);
}
.mt-link.lit {
  stroke-width: 3.2;
  opacity: 1;
}
.mt-full:has(.mt-node.dim) .mt-link:not(.lit) {
  opacity: 0.18;
}

.mt-node:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 3px;
}
.mt-node {
  cursor: pointer;
  transition: opacity 0.2s ease;
}
.mt-node.dim {
  opacity: 0.35;
}
.mt-halo {
  fill: rgba(255, 255, 255, 0.08);
}
.mt-dot {
  fill: #eef3ff;
  stroke: rgba(255, 255, 255, 0.9);
  stroke-width: 2;
}
.mt-node.m .mt-dot {
  fill: #cfe0ff;
}
.mt-node.f .mt-dot {
  fill: #ffd4e5;
}
.mt-node:hover .mt-halo {
  fill: rgba(255, 255, 255, 0.16);
}
.mt-node.sel .mt-halo {
  fill: rgba(255, 226, 122, 0.3);
}
.mt-node.hit .mt-halo {
  fill: rgba(255, 226, 122, 0.35);
}
.mt-initial {
  fill: #1a1d2e;
  font-size: 14px;
  font-weight: 800;
  text-anchor: middle;
  pointer-events: none;
}
.mt-name {
  fill: #f4f6ff;
  font-size: 12.5px;
  font-weight: 700;
  text-anchor: middle;
  paint-order: stroke;
  stroke: rgba(8, 10, 20, 0.75);
  stroke-width: 3px;
  pointer-events: none;
}
.mt-role {
  fill: rgba(235, 240, 255, 0.82);
  font-size: 11px;
  text-anchor: middle;
  paint-order: stroke;
  stroke: rgba(8, 10, 20, 0.7);
  stroke-width: 2.5px;
  pointer-events: none;
}

/* ── 水墨 ink theme: covers are paper, so the tree is drawn in ink ──────── */
:root[data-theme='ink'] .mt-clink {
  stroke: rgba(28, 26, 23, 0.42);
}
:root[data-theme='ink'] .mt-clink.spouse {
  stroke: rgba(179, 53, 42, 0.65);
}
:root[data-theme='ink'] .mt-clink.other {
  stroke: rgba(28, 26, 23, 0.25);
}
:root[data-theme='ink'] .mt-cnode {
  fill: #2b2722;
}
:root[data-theme='ink'] .mt-cnode.m {
  fill: #3d5a73;
}
:root[data-theme='ink'] .mt-cnode.f {
  fill: #a2496a;
}
:root[data-theme='ink'] .mt-cnode.hit {
  fill: #b3352a;
  stroke: none;
}

:root[data-theme='ink'] .mt-link {
  stroke: rgba(28, 26, 23, 0.4);
}
:root[data-theme='ink'] .mt-link.spouse {
  stroke: rgba(179, 53, 42, 0.7);
}
:root[data-theme='ink'] .mt-halo {
  fill: rgba(28, 26, 23, 0.05);
}
:root[data-theme='ink'] .mt-node:hover .mt-halo {
  fill: rgba(28, 26, 23, 0.1);
}
:root[data-theme='ink'] .mt-node.sel .mt-halo,
:root[data-theme='ink'] .mt-node.hit .mt-halo {
  fill: rgba(179, 53, 42, 0.18);
}
:root[data-theme='ink'] .mt-dot {
  fill: #5d5850;
  stroke: #f5efe0;
}
:root[data-theme='ink'] .mt-node.m .mt-dot {
  fill: #3d5a73;
}
:root[data-theme='ink'] .mt-node.f .mt-dot {
  fill: #a2496a;
}
:root[data-theme='ink'] .mt-initial {
  fill: #fbf4e6;
  font-family: var(--font-brush);
  font-weight: 400;
}
:root[data-theme='ink'] .mt-name {
  fill: var(--t1);
  stroke: rgba(245, 239, 224, 0.9);
  font-family: var(--font-brush);
  font-size: 13px;
  font-weight: 400;
}
:root[data-theme='ink'] .mt-role {
  fill: var(--t2);
  stroke: rgba(245, 239, 224, 0.85);
}
</style>
