<template>
  <div ref="rootRef" class="showcase" :class="'mode-' + active">
    <!-- View picker -->
    <div class="tabs">
      <div v-tablist class="tabs-list" role="tablist" :aria-label="t('a11y.home.viewTabs')">
        <button
          v-for="view in VIEWS"
          :key="view.id"
          class="tab"
          :class="{ active: active === view.id }"
          type="button"
          role="tab"
          :aria-selected="active === view.id"
          aria-controls="showcase-caption"
          @click="pick(view.id)"
        >
          <UiIcon class="tab-icon" :name="view.icon" :size="16" />
          <span class="tab-name">{{ t(view.nameKey) }}</span>
          <span
            v-if="autoplay && active === view.id"
            :key="cycle"
            class="tab-progress"
            aria-hidden="true"
          ></span>
        </button>
      </div>
      <button
        v-if="autoplay"
        type="button"
        class="tab tab-pause"
        :title="t('a11y.home.pauseDemo')"
        :aria-label="t('a11y.home.pauseDemo')"
        @click="stopAutoplay"
      >
        <UiIcon name="pause" :size="16" />
      </button>
    </div>

    <!-- The stage: one family, morphing between five layouts -->
    <div
      class="stage-frame"
      aria-hidden="true"
      @mousemove="stageTilt"
      @mouseleave="stageLeave"
      @focusout="stageLeave"
    >
      <div class="stage-stars" aria-hidden="true"></div>
      <span class="live-chip"><span class="live-dot"></span> {{ t('home.showcase.live') }}</span>
      <div class="stage-hover">
        <div class="stage-tilt" :class="{ tilted: active === 'space' }">
          <div class="stage-spin" :class="{ spinning: active === 'space' }">
            <!-- Group zone discs (groups view only) -->
            <div
              v-for="(g, gi) in GROUPS"
              :key="'g' + gi"
              class="disc"
              :class="'disc-' + gi"
              :style="discStyle(g)"
            >
              <span class="disc-label"
                ><UiIcon :name="g.icon" :size="12" />{{ t('home.showcase.groups.' + g.id) }}</span
              >
            </div>

            <!-- Timeline year grid (timeline view only) -->
            <div v-for="year in YEARS" :key="'y' + year" class="yearline" :style="yearStyle(year)">
              <span class="yearline-label">{{ year }}</span>
            </div>

            <!-- Orbit rings (space view only) -->
            <div class="orbit orbit-a"></div>
            <div class="orbit orbit-b"></div>

            <!-- Family links (tree view only) -->
            <div
              v-for="(link, li) in LINKS"
              :key="'l' + li"
              class="link"
              :class="'link-' + link.kind"
              :style="linkStyle(link)"
            ></div>

            <!-- The twelve family members -->
            <div
              v-for="(p, i) in PEOPLE"
              :key="p.id"
              class="dot"
              :class="'c' + p.c"
              :style="dotStyle(p, i)"
            >
              <span class="dot-label">
                <span class="dot-name">{{ p.name }}</span>
                <span class="dot-sub">{{ t('home.born', { year: p.birth }) }}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Caption -->
    <Transition name="caption" mode="out-in">
      <p id="showcase-caption" :key="active" class="caption" role="tabpanel">
        <strong>{{ t('home.showcase.views.' + active + '.title') }}</strong
        >{{ t('home.showcase.sep') }}{{ t('home.showcase.views.' + active + '.caption') }}
      </p>
    </Transition>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'

const { t } = useI18n()

// ── One tiny family, five layouts ────────────────────────────────────────────
// Positions live in a 100×60 design space; the stage keeps that aspect ratio,
// so x/y units map to identical pixel scales and link angles stay honest.

const PEOPLE = [
  { id: 0, name: 'Astrid', gen: 0, birth: 1921, death: 1996, group: 0, c: 0 },
  { id: 1, name: 'Henrik', gen: 0, birth: 1918, death: 1989, group: 0, c: 2 },
  { id: 2, name: 'Nora', gen: 1, birth: 1946, death: 2011, group: 1, c: 1 },
  { id: 3, name: 'Emil', gen: 1, birth: 1949, death: null, group: 0, c: 0 },
  { id: 4, name: 'Ingrid', gen: 1, birth: 1952, death: null, group: 2, c: 3 },
  { id: 5, name: 'Jonas', gen: 1, birth: 1950, death: 2019, group: 1, c: 2 },
  { id: 6, name: 'Sofia', gen: 2, birth: 1975, death: null, group: 1, c: 1 },
  { id: 7, name: 'Mateo', gen: 2, birth: 1978, death: null, group: 2, c: 0 },
  { id: 8, name: 'Freya', gen: 2, birth: 1981, death: null, group: 0, c: 3 },
  { id: 9, name: 'Kai', gen: 2, birth: 1984, death: null, group: 2, c: 2 },
  { id: 10, name: 'Vera', gen: 2, birth: 1987, death: null, group: 1, c: 1 },
  { id: 11, name: 'Theo', gen: 2, birth: 1990, death: null, group: 0, c: 0 }
]

const TREE_POS = {
  0: { x: 44, y: 9 },
  1: { x: 56, y: 9 },
  2: { x: 20, y: 29 },
  5: { x: 30, y: 29 },
  3: { x: 52, y: 30 },
  4: { x: 74, y: 29 },
  6: { x: 10, y: 50 },
  7: { x: 21, y: 52 },
  10: { x: 32, y: 50 },
  8: { x: 47, y: 51 },
  11: { x: 58, y: 50 },
  9: { x: 74, y: 50 }
}

const LINKS = [
  { kind: 'union', from: TREE_POS[0], to: TREE_POS[1] },
  { kind: 'union', from: TREE_POS[2], to: TREE_POS[5] },
  { kind: 'child', from: { x: 50, y: 9 }, to: TREE_POS[2] },
  { kind: 'child', from: { x: 50, y: 9 }, to: TREE_POS[3] },
  { kind: 'child', from: { x: 50, y: 9 }, to: TREE_POS[4] },
  { kind: 'child', from: { x: 25, y: 29 }, to: TREE_POS[6] },
  { kind: 'child', from: { x: 25, y: 29 }, to: TREE_POS[7] },
  { kind: 'child', from: { x: 25, y: 29 }, to: TREE_POS[10] },
  { kind: 'child', from: TREE_POS[3], to: TREE_POS[8] },
  { kind: 'child', from: TREE_POS[3], to: TREE_POS[11] },
  { kind: 'child', from: TREE_POS[4], to: TREE_POS[9] }
]

const GROUPS = [
  { id: 'farm', icon: 'wheat', x: 21, y: 34, r: 13.5 },
  { id: 'seafarers', icon: 'anchor', x: 52, y: 32, r: 14.5 },
  { id: 'musicians', icon: 'music', x: 81, y: 30, r: 11.5 }
]

const YEARS = [1920, 1940, 1960, 1980, 2000]
const yearToX = (year) => 8 + ((year - 1915) / (2026 - 1915)) * 84

// Titles + captions live under home.showcase.views.<id> in the locales.
const VIEWS = [
  { id: 'tree', icon: 'graph', nameKey: 'rail.graph' },
  { id: 'timeline', icon: 'timeline', nameKey: 'rail.timeline' },
  { id: 'groups', icon: 'groups', nameKey: 'rail.groups' },
  { id: 'grid', icon: 'directory', nameKey: 'rail.directory' },
  { id: 'space', icon: 'orbit', nameKey: 'home.showcase.spaceName' }
]

const active = ref('tree')
const autoplay = ref(true)
const cycle = ref(0)

// Pointer-tracked 3D tilt on the stage (its own layer, so it composes with
// the space mode's scripted tilt underneath).
const allowTilt = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function stageTilt(e) {
  if (!allowTilt) return
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  const nx = (e.clientX - rect.left) / rect.width - 0.5
  const ny = (e.clientY - rect.top) / rect.height - 0.5
  el.style.setProperty('--hx', (-ny * 4).toFixed(2) + 'deg')
  el.style.setProperty('--hy', (nx * 5).toFixed(2) + 'deg')
}

function stageLeave(e) {
  e.currentTarget.style.setProperty('--hx', '0deg')
  e.currentTarget.style.setProperty('--hy', '0deg')
}

let timer = 0
let io = null
const rootRef = ref(null)
function stopAutoplay() {
  autoplay.value = false
  clearInterval(timer)
  timer = 0
}
// The demo only cycles while it is on screen: off-screen it would keep
// re-laying out the stage (and the countdown) for nobody.
function runAutoplay(on) {
  clearInterval(timer)
  timer = 0
  if (!on || !autoplay.value) return
  cycle.value++ // restart the countdown sweep in step with the timer
  timer = setInterval(() => {
    const idx = VIEWS.findIndex((v) => v.id === active.value)
    active.value = VIEWS[(idx + 1) % VIEWS.length].id
    cycle.value++
  }, 4600)
}
function pick(id) {
  // A human touched the tabs — hand them the wheel for good.
  stopAutoplay()
  active.value = id
}

onMounted(() => {
  // The auto-cycling demo never starts under reduced motion.
  if (!allowTilt) {
    autoplay.value = false
    return
  }
  io = new IntersectionObserver((entries) => runAutoplay(entries[0]?.isIntersecting))
  if (rootRef.value) io.observe(rootRef.value)
})
onUnmounted(() => {
  clearInterval(timer)
  io?.disconnect()
})

// ── Layout math (design units → CSS percentages) ─────────────────────────────

const pct = (x, y, w, h) => ({
  left: x + '%',
  top: (y / 60) * 100 + '%',
  width: w + '%',
  height: (h / 60) * 100 + '%'
})

// Row order for the timeline: sorted by birth year.
const rowOf = {}
;[...PEOPLE].sort((a, b) => a.birth - b.birth).forEach((p, i) => (rowOf[p.id] = i))

// Ring slot inside each group disc.
const groupSlot = {}
GROUPS.forEach((g, gi) => {
  const members = PEOPLE.filter((p) => p.group === gi)
  members.forEach((p, i) => {
    const angle = (i / members.length) * Math.PI * 2 - Math.PI / 2
    groupSlot[p.id] = {
      x: g.x + Math.cos(angle) * g.r * 0.55,
      y: g.y + Math.sin(angle) * g.r * 0.55
    }
  })
})

// Fixed per-person depth for the 3D lens.
const DEPTHS = [-70, 40, -30, 60, -55, 25, 70, -45, 35, -65, 50, -20]

function dotLayout(p) {
  switch (active.value) {
    case 'timeline': {
      const x0 = yearToX(p.birth)
      const x1 = yearToX(p.death ?? 2026)
      return { x: (x0 + x1) / 2, y: 7 + rowOf[p.id] * 4.3, w: x1 - x0, h: 2.6, round: true }
    }
    case 'groups': {
      const s = groupSlot[p.id]
      return { x: s.x, y: s.y, w: 3.4, h: 3.4, round: true }
    }
    case 'grid': {
      const col = p.id % 4
      const row = Math.floor(p.id / 4)
      return { x: 12.5 + col * 25, y: 12 + row * 18, w: 22, h: 14, round: false }
    }
    case 'space': {
      const t = TREE_POS[p.id]
      return {
        x: 50 + (t.x - 50) * 1.12,
        y: 30 + (t.y - 30) * 1.12,
        w: 3.8,
        h: 3.8,
        round: true,
        z: DEPTHS[p.id]
      }
    }
    default: {
      const t = TREE_POS[p.id]
      const size = p.gen === 0 ? 4.6 : 3.6
      return { x: t.x, y: t.y, w: size, h: size, round: true }
    }
  }
}

function dotStyle(p, i) {
  const l = dotLayout(p)
  return {
    ...pct(l.x, l.y, l.w, l.h),
    borderRadius: l.round ? '999px' : '10px',
    transform: `translate(-50%, -50%) translateZ(${l.z ?? 0}px)`,
    transitionDelay: i * 36 + 'ms'
  }
}

function linkStyle(link) {
  const dx = link.to.x - link.from.x
  const dy = link.to.y - link.from.y
  return {
    left: link.from.x + '%',
    top: (link.from.y / 60) * 100 + '%',
    width: Math.hypot(dx, dy) + '%',
    transform: `translateY(-50%) rotate(${Math.atan2(dy, dx)}rad)`
  }
}

function discStyle(g) {
  return pct(g.x, g.y, g.r * 2, g.r * 2)
}

function yearStyle(year) {
  return { left: yearToX(year) + '%' }
}
</script>

<style scoped>
.showcase {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ── Tabs ─────────────────────────────────────────────────────────────────── */
.tabs {
  display: flex;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
}

.tabs-list {
  display: contents;
}
.tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: var(--ctl-lg);
  padding: 0 15px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  overflow: hidden;
  transition:
    color 0.25s ease,
    border-color 0.25s ease,
    background 0.25s ease,
    transform 0.2s ease;
}

.tab:hover {
  color: var(--t1);
  transform: translateY(-1px);
}

.tab.active {
  color: var(--t1);
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  background: var(--adim);
  box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 22%, transparent);
}

/* autoplay countdown sweeping along the bottom edge of the active tab */
.tab-progress {
  position: absolute;
  left: 0;
  bottom: 0;
  right: 0;
  height: 2px;
  background: var(--accent);
  transform-origin: left;
  animation: tab-progress 4.6s linear forwards;
  opacity: 0.8;
}

@keyframes tab-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

/* ── Stage ────────────────────────────────────────────────────────────────── */
.stage-frame {
  position: relative;
  aspect-ratio: 100 / 60;
  max-width: 860px;
  width: 100%;
  margin: 0 auto;
  border: 1px solid var(--border);
  border-radius: 20px;
  background:
    radial-gradient(
      ellipse 90% 70% at 50% 0%,
      color-mix(in srgb, var(--accent) 7%, transparent),
      transparent
    ),
    var(--surface);
  overflow: hidden;
  perspective: 900px;
}

/* an ember of light slowly orbiting the frame's border */
@property --vspin {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

.stage-frame::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 20px;
  padding: 1px;
  background: conic-gradient(
    from var(--vspin),
    transparent 0deg 40deg,
    color-mix(in srgb, var(--accent) 85%, transparent) 90deg,
    transparent 150deg 360deg
  );
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  mask-composite: exclude;
  animation: vspin-turn 7s linear infinite;
  opacity: 0.8;
  pointer-events: none;
  z-index: 6;
}

@keyframes vspin-turn {
  to {
    --vspin: 360deg;
  }
}

/* deep-space specks that fade in for the 3D lens */
.stage-stars {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.9s ease;
  background-image:
    radial-gradient(circle, color-mix(in srgb, var(--t1) 70%, transparent) 1px, transparent 1.6px),
    radial-gradient(circle, color-mix(in srgb, var(--t1) 40%, transparent) 0.8px, transparent 1.4px);
  background-size:
    140px 120px,
    90px 100px;
  background-position:
    20px 30px,
    54px 72px;
}

.mode-space .stage-stars {
  opacity: 0.5;
  animation: star-drift 34s linear infinite;
}

@keyframes star-drift {
  to {
    background-position:
      160px 30px,
      144px 72px;
  }
}

.live-chip {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 7;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--glass-strong);
  border: 1px solid var(--border);
  backdrop-filter: blur(8px);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1.2px;
  text-transform: uppercase;
  color: var(--t2);
  pointer-events: none;
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--green);
  box-shadow: 0 0 8px var(--green);
  animation: live-pulse 1.6s ease-in-out infinite;
}

@keyframes live-pulse {
  50% {
    opacity: 0.35;
    transform: scale(0.75);
  }
}

/* hover tilt lives on its own wrapper so it can be snappy while the space
   mode's big scripted tilt below stays slow and cinematic */
.stage-hover {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transform: rotateX(var(--hx, 0deg)) rotateY(var(--hy, 0deg));
  transition: transform 0.3s ease-out;
}

.stage-tilt {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transition: transform 1.1s cubic-bezier(0.22, 1, 0.36, 1);
}

.stage-tilt.tilted {
  transform: rotateX(14deg) rotateY(-8deg) scale(0.92);
}

.stage-spin {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
}

.stage-spin.spinning {
  animation: stage-drift 11s ease-in-out infinite;
}

@keyframes stage-drift {
  0%,
  100% {
    transform: rotateY(0deg);
  }
  25% {
    transform: rotateY(7deg) rotateX(2deg);
  }
  75% {
    transform: rotateY(-7deg) rotateX(-2deg);
  }
}

/* ── People dots (they morph: star → lifeline → orbiter → card) ───────────── */
.dot {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  transition:
    left 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    top 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    border-radius 0.85s ease,
    transform 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    background 0.5s ease,
    box-shadow 0.5s ease;
}

.dot.c0 {
  --dot: var(--accent);
}
.dot.c1 {
  --dot: var(--pink);
}
.dot.c2 {
  --dot: var(--green);
}
.dot.c3 {
  --dot: var(--amber);
}

.dot {
  background: linear-gradient(135deg, var(--dot), color-mix(in srgb, var(--dot) 55%, #fff));
  box-shadow: 0 0 12px color-mix(in srgb, var(--dot) 55%, transparent);
}

.mode-space .dot {
  box-shadow:
    0 0 18px color-mix(in srgb, var(--dot) 80%, transparent),
    0 0 46px color-mix(in srgb, var(--dot) 30%, transparent);
}

/* Directory mode: the dot IS the card */
.mode-grid .dot {
  background: var(--elevated);
  border: 1px solid var(--border);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
  justify-content: flex-start;
  padding-left: 9%;
}

.dot-label {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  opacity: 0;
  transform: translateY(4px);
  transition:
    opacity 0.4s ease 0.3s,
    transform 0.4s ease 0.3s;
  pointer-events: none;
  white-space: nowrap;
}

.mode-grid .dot-label {
  opacity: 1;
  transform: translateY(0);
}

.dot-name {
  font-size: clamp(8px, 1.5vw, 13px);
  font-weight: 700;
  color: var(--t1);
}

.dot-sub {
  font-size: clamp(7px, 1.1vw, 10.5px);
  color: var(--t2);
}

/* a color chip on each directory card, painted with the person's hue */
.mode-grid .dot::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: var(--dot);
}

/* Timeline mode: name floats inside the lifeline pill */
.mode-timeline .dot-label {
  opacity: 1;
  transform: none;
  flex-direction: row;
  align-items: center;
}

.mode-timeline .dot-name {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.92);
}

.mode-timeline .dot-sub {
  display: none;
}

/* ── Links (tree view only) ───────────────────────────────────────────────── */
.link {
  position: absolute;
  height: 1.5px;
  transform-origin: 0 50%;
  border-radius: 2px;
  opacity: 0;
  transition:
    opacity 0.5s ease,
    left 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    top 0.85s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.85s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.link-child {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--accent) 65%, transparent),
    color-mix(in srgb, var(--accent) 25%, transparent)
  );
}

.link-union {
  background: var(--pink);
  height: 2px;
  box-shadow: 0 0 8px color-mix(in srgb, var(--pink) 60%, transparent);
}

.mode-tree .link {
  opacity: 0.75;
}

/* ── Group discs ──────────────────────────────────────────────────────────── */
.disc {
  --disc-c: var(--accent);
  position: absolute;
  transform: translate(-50%, -50%) scale(0.7);
  border-radius: 50%;
  background: color-mix(in srgb, var(--disc-c) 6%, transparent);
  opacity: 0;
  transition:
    opacity 0.55s ease,
    transform 0.75s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

/* the dashed rim spins on its own layer so the label pill can stay upright */
.disc::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px dashed color-mix(in srgb, var(--disc-c) 42%, transparent);
}

.disc-1 {
  --disc-c: var(--pink);
}

.disc-2 {
  --disc-c: var(--amber);
}

.mode-groups .disc {
  opacity: 1;
  transform: translate(-50%, -50%) scale(1);
}

.mode-groups .disc::before {
  animation: disc-spin 40s linear infinite;
}

@keyframes disc-spin {
  to {
    transform: rotate(360deg);
  }
}

.disc-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  position: absolute;
  top: -12px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--glass-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px 11px;
  font-size: 12px;
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
  backdrop-filter: blur(6px);
}

/* ── Timeline year grid ───────────────────────────────────────────────────── */
.yearline {
  position: absolute;
  top: 4%;
  bottom: 4%;
  width: 1px;
  background: linear-gradient(
    180deg,
    transparent,
    var(--border) 20%,
    var(--border) 80%,
    transparent
  );
  opacity: 0;
  transition: opacity 0.55s ease;
  pointer-events: none;
}

.mode-timeline .yearline {
  opacity: 1;
}

.yearline-label {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 11px;
  font-weight: 600;
  color: var(--t3);
}

/* ── Space orbit rings ────────────────────────────────────────────────────── */
.orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent);
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.7s ease;
  pointer-events: none;
}

.orbit-a {
  width: 64%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%) rotateX(72deg);
}

.orbit-b {
  width: 88%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%) rotateX(72deg) rotateY(14deg);
  border-color: color-mix(in srgb, var(--pink) 22%, transparent);
}

.mode-space .orbit {
  opacity: 1;
}

/* ── Caption ──────────────────────────────────────────────────────────────── */
.caption {
  text-align: center;
  font-size: 14px;
  color: var(--t2);
  margin: 0;
  min-height: 22px;
}

.caption strong {
  color: var(--t1);
}

.caption-enter-active,
.caption-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.caption-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.caption-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .dot,
  .link,
  .disc,
  .stage-tilt,
  .stage-spin,
  .stage-hover,
  .stage-frame::before,
  .stage-stars,
  .live-dot {
    transition: none;
    animation: none !important;
  }
}

/* ── 水墨 ink theme: the demo stage is a mounted painting ───────────────── */
:root[data-theme='ink'] .tab {
  border-radius: 3px 5px 4px 6px / 5px 3px 6px 4px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .stage-frame {
  border-radius: 2px;
  border-color: var(--ink-mount-line);
  background:
    var(--ink-landscape, none) center bottom / auto 40% repeat-x,
    var(--ink-sheet),
    var(--surface);
  background-size:
    auto 40%,
    512px 512px;
  box-shadow:
    var(--ink-mount-rings),
    0 18px 40px rgba(60, 40, 15, 0.16);
}
:root[data-theme='ink'] .stage-frame::before,
:root[data-theme='ink'] .stage-stars {
  display: none;
}
:root[data-theme='ink'] .dot {
  box-shadow: none;
  filter: saturate(0.55);
}
:root[data-theme='ink'] .link {
  opacity: 0.7;
}
:root[data-theme='ink'] .dot-name {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 14px;
}
:root[data-theme='ink'] .live-chip {
  border-radius: 2px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .caption strong {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 17px;
}
</style>
