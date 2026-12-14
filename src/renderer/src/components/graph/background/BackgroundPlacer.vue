<template>
  <!-- Place mode for the scene's background picture: a frame over it (drag to
       move), corner handles (resize, Shift = free aspect), a round handle to
       rotate, magnet guides to the tree's bounds, and a small bar with Fit /
       Straighten / Done. Esc finishes. The wheel still zooms the graph. -->
  <div class="bgp" @wheel="onWheel">
    <svg class="bgp-svg" :viewBox="`0 0 ${vw} ${vh}`" aria-hidden="true">
      <template v-if="frame">
        <line
          v-for="(g, i) in guideLines"
          :key="'g' + i"
          class="bgp-guide"
          :x1="g[0].x"
          :y1="g[0].y"
          :x2="g[1].x"
          :y2="g[1].y"
        />
        <polygon class="bgp-frame-shade" :points="framePoints" />
        <polygon
          class="bgp-frame"
          :class="{ dragging: !!drag }"
          :points="framePoints"
          @pointerdown="startMove"
        />
        <line
          class="bgp-stem"
          :x1="frame.topMid.x"
          :y1="frame.topMid.y"
          :x2="frame.rotH.x"
          :y2="frame.rotH.y"
        />
        <circle
          class="bgp-rot"
          :cx="frame.rotH.x"
          :cy="frame.rotH.y"
          r="7"
          @pointerdown="startRotate"
        />
        <rect
          v-for="(c, i) in frame.cs"
          :key="i"
          class="bgp-corner"
          :class="'c' + i"
          :x="c.x - 6"
          :y="c.y - 6"
          width="12"
          height="12"
          rx="3"
          @pointerdown="startCorner($event, i)"
        />
      </template>
    </svg>
    <div class="bgp-bar" role="toolbar" :aria-label="t('graphLooks.bg.placeTitle')">
      <UiIcon class="bgp-ic" name="image" :size="15" />
      <span class="bgp-k">{{ t('graphLooks.bg.placeTitle') }}</span>
      <span class="bgp-hint">{{ t('graphLooks.bg.placeHint') }}</span>
      <span class="bgp-sep" aria-hidden="true"></span>
      <button class="btn btn-ghost btn-sm" type="button" @click="fit">
        <UiIcon name="scan" :size="14" />{{ t('graphLooks.bg.fit') }}
      </button>
      <button
        class="btn btn-ghost btn-sm"
        type="button"
        :disabled="!bg || !bg.rot"
        @click="straighten"
      >
        <UiIcon name="rotate-ccw" :size="14" />{{ t('graphLooks.bg.straighten') }}
      </button>
      <button class="btn btn-primary btn-sm" type="button" @click="done">
        <UiIcon name="check" :size="14" />{{ t('graphLooks.bg.done') }}
      </button>
    </div>
  </div>
</template>

<script setup>
// Gestures write through graphBackground.actions.setBg: the first change of a
// gesture records ONE journal step (the placement before it), later ones ride
// along, so Ctrl+Z undoes a whole drag.
import { computed, onMounted, onUnmounted, ref } from 'vue'
import UiIcon from '../../ui/UiIcon.js'
import { useI18n } from '../../../i18n'
import { worldToScreen, screenToWorld } from '../webgl/coords.js'
import { graphBackground as S, placementOf } from './useGraphBackground.js'
import {
  corners,
  moveBy,
  resizeFromCorner,
  rotateTo,
  snapToBounds,
  ROT_STEP,
  SNAP_PX
} from './bgPlacement'

const props = defineProps({
  /** () → the camera the background layer draws with ({ x, y, k, sx, sy, tl, yw, vw, vh }). */
  getCamera: { type: Function, required: true },
  /** () → the tree's world bounds or null. */
  getBounds: { type: Function, required: true },
  /** The element the graph's zoom listens on (wheel events are passed to it). */
  wheelTarget: { type: Function, default: null }
})

const { t } = useI18n()
const drag = ref(null)

const bg = computed(() => S.bg)
const cam = computed(() => {
  void S.camTick
  void S.bg
  return props.getCamera()
})
const vw = computed(() => cam.value?.vw || 1)
const vh = computed(() => cam.value?.vh || 1)
const place = computed(() => (S.bg && S.iw ? placementOf(S.bg, S.iw, S.ih) : null))

const toScreen = (p) => worldToScreen(p.x, p.y, cam.value)

const frame = computed(() => {
  const p = place.value
  if (!p) return null
  const cs = corners(p).map(toScreen)
  const topMid = { x: (cs[0].x + cs[1].x) / 2, y: (cs[0].y + cs[1].y) / 2 }
  const ctr = toScreen(p)
  let dx = topMid.x - ctr.x,
    dy = topMid.y - ctr.y
  const l = Math.hypot(dx, dy) || 1
  dx /= l
  dy /= l
  return { cs, topMid, rotH: { x: topMid.x + dx * 30, y: topMid.y + dy * 30 } }
})
const framePoints = computed(() =>
  frame.value ? frame.value.cs.map((c) => `${c.x},${c.y}`).join(' ') : ''
)

/** Snap guides (world x / y lines) drawn across the picture's span. */
const guideLines = computed(() => {
  const g = S.guides
  const p = place.value
  if (!g || !p) return []
  const reach = Math.max(p.w, p.h) * 0.75 + 200
  const out = []
  for (const x of g.x) out.push([toScreen({ x, y: p.y - reach }), toScreen({ x, y: p.y + reach })])
  for (const y of g.y) out.push([toScreen({ x: p.x - reach, y }), toScreen({ x: p.x + reach, y })])
  return out
})

function worldAt(e) {
  const r =
    e.currentTarget.ownerSVGElement?.getBoundingClientRect() ||
    e.currentTarget.getBoundingClientRect()
  return screenToWorld(e.clientX - r.left, e.clientY - r.top, cam.value)
}

/** Patch the stored placement from a drawable { x, y, w, h, rot }. */
function commit(p) {
  const a = S.iw / S.ih
  const stretch = (p.h * a) / p.w
  const first = !drag.value.moved
  drag.value.moved = true
  S.actions?.setBg(
    { x: p.x, y: p.y, w: p.w, stretch: Math.max(0.05, Math.min(20, stretch)), rot: p.rot },
    { record: first }
  )
}

function begin(e, kind, extra = {}) {
  if (e.button !== 0 || !place.value) return
  e.preventDefault()
  e.stopPropagation()
  e.currentTarget.setPointerCapture?.(e.pointerId)
  drag.value = { kind, p0: { ...place.value }, w0: worldAt(e), moved: false, ...extra }
  const el = e.currentTarget
  const move = (ev) => onMove(ev, el)
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    drag.value = null
    S.guides = null
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}
const startMove = (e) => begin(e, 'move')
const startRotate = (e) => begin(e, 'rotate')
const startCorner = (e, i) => begin(e, 'corner', { ci: i })

function onMove(e, el) {
  const d = drag.value
  if (!d) return
  const fake = { currentTarget: el, clientX: e.clientX, clientY: e.clientY }
  const w = worldAt(fake)
  let p
  if (d.kind === 'move') {
    p = moveBy(d.p0, w.x - d.w0.x, w.y - d.w0.y)
    const c = cam.value
    const tol = SNAP_PX / Math.max(1e-6, c.k * Math.min(c.sx ?? 1, c.sy ?? 1))
    const s = e.altKey ? { p, guides: null } : snapToBounds(p, props.getBounds(), tol, 'move')
    p = s.p
    S.guides = s.guides && (s.guides.x.length || s.guides.y.length) ? s.guides : null
  } else if (d.kind === 'corner') {
    p = resizeFromCorner(d.p0, d.ci, w, e.shiftKey)
  } else {
    p = rotateTo(d.p0, d.w0, w, e.shiftKey ? ROT_STEP : 0)
  }
  commit(p)
}

function onWheel(e) {
  const el = props.wheelTarget?.()
  if (!el) return
  e.preventDefault()
  el.dispatchEvent(
    new WheelEvent('wheel', {
      clientX: e.clientX,
      clientY: e.clientY,
      deltaX: e.deltaX,
      deltaY: e.deltaY,
      deltaMode: e.deltaMode,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey,
      bubbles: true,
      cancelable: true
    })
  )
}

function fit() {
  S.actions?.fit()
}
function straighten() {
  S.actions?.setBg({ rot: 0 })
}
function done() {
  S.actions?.endPlace()
}
function onKey(e) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const tag = e.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return
  e.preventDefault()
  done()
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.bgp {
  position: absolute;
  inset: 0;
  z-index: 6;
  pointer-events: none;
}
.bgp-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.bgp-frame-shade {
  fill: none;
  stroke: rgba(0, 0, 0, 0.35);
  stroke-width: 4;
  pointer-events: none;
}
.bgp-frame {
  fill: rgba(var(--accent-rgb), 0.06);
  stroke: var(--accent);
  stroke-width: 1.5;
  stroke-dasharray: 7 5;
  pointer-events: all;
  cursor: move;
}
.bgp-frame.dragging {
  fill: rgba(var(--accent-rgb), 0.1);
}
.bgp-stem {
  stroke: var(--accent);
  stroke-width: 1.5;
  pointer-events: none;
}
.bgp-rot,
.bgp-corner {
  fill: var(--surface);
  stroke: var(--accent);
  stroke-width: 2;
  pointer-events: all;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35));
  transition: fill var(--dur) ease;
}
.bgp-rot {
  cursor: grab;
}
.bgp-rot:hover,
.bgp-corner:hover {
  fill: var(--accent);
}
.bgp-corner.c0,
.bgp-corner.c2 {
  cursor: nwse-resize;
}
.bgp-corner.c1,
.bgp-corner.c3 {
  cursor: nesw-resize;
}
.bgp-guide {
  stroke: var(--brand-2, var(--accent));
  stroke-width: 1;
  stroke-dasharray: 2 4;
  pointer-events: none;
}
.bgp-bar {
  position: absolute;
  /* above the bottom bars, clear of the minimap / search / legend up top */
  bottom: 78px;
  z-index: 12;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px 5px 12px;
  border-radius: var(--r-pill);
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid rgba(var(--accent-rgb), 0.38);
  box-shadow:
    var(--shadow-sm),
    0 0 24px rgba(var(--accent-rgb), 0.12);
  white-space: nowrap;
  pointer-events: auto;
  animation: bgp-in 0.32s var(--ease-std, ease) both;
}
@keyframes bgp-in {
  from {
    opacity: 0;
    transform: translate(-50%, 8px);
  }
}
.bgp-ic {
  flex: none;
  color: var(--accent-text);
}
.bgp-k {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--t2);
}
.bgp-hint {
  font-size: 12px;
  color: var(--t3);
  max-width: 380px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bgp-sep {
  width: 1px;
  height: 18px;
  background: var(--border);
  margin: 0 2px;
}
.bgp-bar .btn {
  gap: 5px;
}
@media (prefers-reduced-motion: reduce) {
  .bgp-bar {
    animation: none;
  }
}
@media (max-width: 760px) {
  .bgp-hint {
    display: none;
  }
}
</style>
