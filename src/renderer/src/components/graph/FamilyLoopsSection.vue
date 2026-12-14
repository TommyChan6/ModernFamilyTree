<template>
  <div class="fl" :class="{ on: prefs.on }" :style="{ '--fl-f': femaleColor, '--fl-m': maleColor }">
    <label class="fl-head">
      <span class="fl-icon" aria-hidden="true">
        <span class="fl-icon-blob b1"></span>
        <span class="fl-icon-blob b2"></span>
      </span>
      <span class="fl-title">{{ t('graph.loops.title') }}</span>
      <span v-if="prefs.on" class="fl-count">{{ countLabel }}</span>
      <input
        type="checkbox"
        class="switch"
        :checked="prefs.on"
        :aria-label="t('graph.loops.title')"
        @change="set('on', $event.target.checked)"
      />
    </label>

    <Transition name="fl-open">
      <div v-if="prefs.on" class="fl-body">
        <div class="fl-row cp-stagger" :style="{ '--i': 0 }">
          <div class="fl-label">{{ t('graph.loops.around') }}</div>
          <div class="fl-seg" role="group" :aria-label="t('graph.loops.around')">
            <button
              v-for="a in LOOP_ANCHORS"
              :key="a"
              class="fl-opt"
              :class="{ active: prefs.anchor === a, ['tone-' + a]: true }"
              :aria-pressed="prefs.anchor === a"
              @click="set('anchor', a)"
            >
              <UiIcon :name="ANCHOR_ICON[a]" :size="13" />
              {{ t('graph.loops.anchor.' + a) }}
            </button>
          </div>
        </div>

        <div class="fl-row cp-stagger" :style="{ '--i': 1 }">
          <div class="fl-label">{{ t('graph.loops.children') }}</div>
          <div class="fl-seg" role="group" :aria-label="t('graph.loops.children')">
            <button
              v-for="k in LOOP_KIDS"
              :key="k"
              class="fl-opt"
              :class="{ active: prefs.kids === k }"
              :aria-pressed="prefs.kids === k"
              @click="set('kids', k)"
            >
              {{ t('graph.loops.kids.' + k) }}
            </button>
          </div>
        </div>

        <div class="fl-row cp-stagger" :style="{ '--i': 2 }">
          <div class="fl-label">{{ t('graph.loops.depth') }}</div>
          <div class="fl-gens" role="group" :aria-label="t('graph.loops.depth')">
            <button
              v-for="g in GENS"
              :key="g"
              class="fl-gen"
              :class="{ active: prefs.generations === g }"
              :aria-pressed="prefs.generations === g"
              :title="t(g > 1 ? 'graph.loops.gensOther' : 'graph.loops.gensOne', { n: g })"
              :aria-label="t(g > 1 ? 'graph.loops.gensOther' : 'graph.loops.gensOne', { n: g })"
              @click="set('generations', g)"
            >
              <span
                v-for="r in g"
                :key="r"
                class="fl-gen-ring"
                :style="{ '--r': r, '--n': g }"
                aria-hidden="true"
              ></span>
              <span class="fl-gen-num">{{ g }}</span>
            </button>
          </div>
        </div>
        <div class="fl-line cp-stagger" :style="{ '--i': 3 }">{{ lineHint }}</div>

        <div class="fl-row cp-stagger" :style="{ '--i': 4 }">
          <div class="fl-label">{{ t('graph.loops.show') }}</div>
          <div class="fl-seg" role="group" :aria-label="t('graph.loops.show')">
            <button
              v-for="s in SCOPES"
              :key="s"
              class="fl-opt"
              :class="{ active: prefs.scope === s }"
              :aria-pressed="prefs.scope === s"
              @click="set('scope', s)"
            >
              {{ t('graph.loops.scope.' + s) }}
            </button>
          </div>
        </div>

        <div
          class="fl-styles cp-stagger"
          :style="{ '--i': 5 }"
          role="group"
          :aria-label="t('graph.loops.style')"
        >
          <button
            v-for="s in LOOP_STYLES"
            :key="s"
            class="fl-style"
            :class="{ active: prefs.style === s }"
            :aria-pressed="prefs.style === s"
            :title="t('graph.loops.styles.' + s)"
            @click="set('style', s)"
          >
            <span class="fl-swatch" :class="'sw-' + s" aria-hidden="true">
              <span class="fl-sw-dot d1"></span>
              <span class="fl-sw-dot d2"></span>
              <span class="fl-sw-dot d3"></span>
              <span class="fl-sw-fx"></span>
            </span>
            <span class="fl-style-name">{{ t('graph.loops.styles.' + s) }}</span>
          </button>
        </div>

        <div class="fl-row cp-stagger" :style="{ '--i': 6 }">
          <div class="fl-label">{{ t('graph.loops.shape') }}</div>
          <div class="fl-seg" role="group" :aria-label="t('graph.loops.shape')">
            <button
              v-for="sh in LOOP_SHAPES"
              :key="sh"
              class="fl-opt"
              :class="{ active: prefs.shape === sh }"
              :aria-pressed="prefs.shape === sh"
              @click="set('shape', sh)"
            >
              <UiIcon :name="SHAPE_ICON[sh]" :size="13" />
              {{ t('graph.loops.shapes.' + sh) }}
            </button>
          </div>
        </div>

        <div class="fl-tune cp-stagger" :style="{ '--i': 7 }">
          <div class="fl-tune-head">
            <span class="fl-tune-title">{{ t('graph.loops.tune.title') }}</span>
            <button
              v-if="tuned"
              class="fl-reset"
              :title="t('graph.loops.tune.reset')"
              @click="resetTuning"
            >
              <UiIcon name="rotate-ccw" :size="12" />
              {{ t('graph.loops.tune.reset') }}
            </button>
          </div>
          <!-- live preview: the real outline maths on a tiny family of three -->
          <div class="fl-preview" role="img" :aria-label="t('graph.loops.tune.preview')">
            <svg :viewBox="preview.box" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <path class="fl-pv-loop" :d="preview.d" :stroke-width="preview.sw" />
              <circle
                v-for="(m, i) in PREVIEW_PEOPLE"
                :key="i"
                class="fl-pv-node"
                :cx="m.x"
                :cy="m.y"
                :r="m.r"
              />
            </svg>
          </div>
          <div v-for="k in TUNE_KEYS" :key="k" class="fl-tune-row">
            <label
              class="fl-tune-label"
              :for="uid + k"
              :title="t('graph.loops.tune.' + k + 'Hint')"
            >
              {{ t('graph.loops.tune.' + k) }}
            </label>
            <input
              :id="uid + k"
              class="fl-range"
              type="range"
              :min="LOOP_TUNING[k].min"
              :max="LOOP_TUNING[k].max"
              :step="LOOP_TUNING[k].step"
              :value="prefs[k]"
              :style="{ '--p': pct(k) }"
              :aria-describedby="uid + k + '-hint'"
              @input="setNum(k, $event.target.value)"
            />
            <span class="fl-tune-val">{{ fmt(k) }}</span>
            <span :id="uid + k + '-hint'" class="fl-sr">{{
              t('graph.loops.tune.' + k + 'Hint')
            }}</span>
          </div>
          <div class="fl-waist-ends" aria-hidden="true">
            <span>{{ t('graph.loops.tune.thin') }}</span>
            <span>{{ t('graph.loops.tune.thick') }}</span>
          </div>
        </div>

        <div class="fl-row cp-stagger" :style="{ '--i': 8 }">
          <div class="fl-label">{{ t('graph.loops.colour') }}</div>
          <div class="fl-seg" role="group" :aria-label="t('graph.loops.colour')">
            <button
              v-for="c in LOOP_COLORS"
              :key="c"
              class="fl-opt"
              :class="{ active: prefs.color === c }"
              :aria-pressed="prefs.color === c"
              @click="set('color', c)"
            >
              <span class="fl-chip" :class="'chip-' + c" aria-hidden="true"></span>
              {{ t('graph.loops.colours.' + c) }}
            </button>
          </div>
        </div>

        <div class="fl-hint cp-stagger" :style="{ '--i': 9 }">
          {{
            prefs.scope === 'selection' && !hasSelection
              ? t('graph.loops.needSel')
              : t('graph.loops.hint')
          }}
        </div>
      </div>
    </Transition>
  </div>
</template>

<script>
// ids for the slider labels, unique per mounted section
let uidSeq = 0
</script>

<script setup>
// Focus pane → Family loops: the controls. The loops themselves are built in
// GraphCanvas (familyLoops.ts) and drawn on the overlay (familyLoopsDraw.js).
import { computed } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import {
  LOOP_ANCHORS,
  LOOP_KIDS,
  LOOP_STYLES,
  LOOP_COLORS,
  LOOP_SHAPES,
  LOOP_TUNING,
  MAX_GENERATIONS,
  loopOutline
} from './familyLoops'
import { scallop } from './webgl/familyLoopsDraw.js'

const props = defineProps({
  prefs: { type: Object, required: true },
  count: { type: Number, default: 0 },
  hasSelection: { type: Boolean, default: false },
  /** the graph palette's gender colours (Style Studio) */
  femaleColor: { type: String, default: 'var(--accent)' },
  maleColor: { type: String, default: 'var(--accent)' }
})
const emit = defineEmits(['update:prefs'])
const { t } = useI18n()

const GENS = Array.from({ length: MAX_GENERATIONS }, (_, i) => i + 1)
const SCOPES = ['all', 'selection']
const ANCHOR_ICON = { mother: 'venus', father: 'mars', parents: 'users' }
const SHAPE_ICON = { round: 'circle', square: 'square', cloud: 'cloud' }
const TUNE_KEYS = ['line', 'room', 'waist']
const uid = 'fl-' + ++uidSeq + '-'
// A parent and two children, as on the graph (world-ish units).
const PREVIEW_PEOPLE = [
  { x: 80, y: 16, r: 7 },
  { x: 40, y: 60, r: 7 },
  { x: 120, y: 60, r: 7 }
]

function set(key, value) {
  if (props.prefs[key] === value) return
  emit('update:prefs', { ...props.prefs, [key]: value })
}

function setNum(key, raw) {
  const spec = LOOP_TUNING[key]
  const v = Math.min(spec.max, Math.max(spec.min, Number(raw)))
  if (Number.isFinite(v)) set(key, Math.round(v * 100) / 100)
}
function pct(key) {
  const spec = LOOP_TUNING[key]
  return ((props.prefs[key] - spec.min) / (spec.max - spec.min)) * 100 + '%'
}
function fmt(key) {
  const v = props.prefs[key]
  return key === 'waist' ? Math.round(v * 100) + '%' : '×' + v.toFixed(1)
}
const tuned = computed(() => TUNE_KEYS.some((k) => props.prefs[k] !== LOOP_TUNING[k].def))
function resetTuning() {
  const next = { ...props.prefs }
  for (const k of TUNE_KEYS) next[k] = LOOP_TUNING[k].def
  emit('update:prefs', next)
}

/** The preview outline: the same tracer the graph uses, on three dots. */
const preview = computed(() => {
  const p = props.prefs
  const pad = 7 * 0.62 * p.room
  let rings = loopOutline(PREVIEW_PEOPLE, {
    pad,
    waist: p.waist,
    shape: p.shape === 'square' ? 'square' : 'round',
    smooth: p.shape === 'square' ? pad * 0.22 : pad * (0.6 + 1.1 * p.waist),
    maxCells: 90
  })
  if (p.shape === 'cloud') rings = rings.map((r) => scallop(r, 7))
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  let d = ''
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      d += (i ? 'L' : 'M') + r[i].toFixed(1) + ' ' + r[i + 1].toFixed(1)
      x0 = Math.min(x0, r[i])
      x1 = Math.max(x1, r[i])
      y0 = Math.min(y0, r[i + 1])
      y1 = Math.max(y1, r[i + 1])
    }
    d += 'Z'
  }
  const m = 4 + 1.6 * p.line
  const box = Number.isFinite(x0)
    ? `${(x0 - m).toFixed(1)} ${(y0 - m).toFixed(1)} ${(x1 - x0 + 2 * m).toFixed(1)} ${(y1 - y0 + 2 * m).toFixed(1)}`
    : '0 0 160 76'
  return { d, box, sw: 1.6 * p.line }
})

const countLabel = computed(() =>
  t(props.count === 1 ? 'graph.loops.countOne' : 'graph.loops.countOther', { n: props.count })
)

/** Spell out who a loop takes, so the line rule is never a surprise. */
const lineHint = computed(() => {
  const p = props.prefs
  if (p.generations <= 1) return t('graph.loops.line.one.' + p.anchor + '.' + p.kids)
  const via =
    p.kids === 'daughters'
      ? 'daughters'
      : p.kids === 'sons'
        ? 'sons'
        : p.anchor === 'mother'
          ? 'daughters'
          : p.anchor === 'father'
            ? 'sons'
            : 'all'
  return t('graph.loops.line.deep.' + via, { n: p.generations })
})
</script>

<style scoped>
.fl {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.fl-head {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.fl-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--t2);
  flex: 1;
}
.fl.on .fl-title {
  color: var(--t1);
}
.fl-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent-text);
  background: var(--adim);
  border-radius: 999px;
  padding: 1px 8px;
  font-variant-numeric: tabular-nums;
}
/* Two overlapping blobs: they drift apart and back while loops are on. */
.fl-icon {
  position: relative;
  width: 20px;
  height: 16px;
  flex-shrink: 0;
}
.fl-icon-blob {
  position: absolute;
  top: 1px;
  width: 12px;
  height: 13px;
  border: 1.5px solid var(--t3);
  border-radius: 58% 42% 55% 45% / 50% 60% 40% 50%;
  transition:
    border-color 0.3s ease,
    transform 0.4s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.fl-icon-blob.b1 {
  left: 0;
}
.fl-icon-blob.b2 {
  left: 7px;
  border-radius: 45% 55% 42% 58% / 60% 45% 55% 40%;
}
.fl.on .fl-icon-blob.b1 {
  border-color: var(--fl-f);
  animation: fl-drift 3.2s ease-in-out infinite;
}
.fl.on .fl-icon-blob.b2 {
  border-color: var(--fl-m);
  animation: fl-drift 3.2s ease-in-out infinite reverse;
}
@keyframes fl-drift {
  50% {
    transform: translateX(-1.5px) rotate(-14deg) scale(1.08);
  }
}

.fl-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--elevated) 70%, transparent);
  border: 1px solid var(--border);
}
.fl-open-enter-active,
.fl-open-leave-active {
  transition:
    opacity 0.26s ease,
    transform 0.32s cubic-bezier(0.22, 1.2, 0.36, 1),
    filter 0.26s ease;
  transform-origin: top center;
}
.fl-open-enter-from,
.fl-open-leave-to {
  opacity: 0;
  transform: translateY(-6px) scaleY(0.92);
  filter: blur(4px);
}

.fl-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.fl-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--t3);
  min-width: 56px;
  flex-shrink: 0;
}
.fl-seg {
  display: flex;
  flex: 1;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--elevated);
}
.fl-opt {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: var(--ctl-xs);
  padding: 0 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--t3);
  font: 500 11.5px var(--font);
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.18s ease,
    background 0.22s ease,
    box-shadow 0.22s ease;
}
.fl-opt:hover {
  color: var(--t1);
}
.fl-opt.active {
  color: var(--t1);
  font-weight: 700;
  background: var(--adim);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent);
}
.fl-opt.tone-mother.active {
  background: color-mix(in srgb, var(--fl-f) 22%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fl-f) 45%, transparent);
}
.fl-opt.tone-father.active {
  background: color-mix(in srgb, var(--fl-m) 22%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fl-m) 45%, transparent);
}

/* Generation buttons: nested arcs, one per generation */
.fl-gens {
  display: flex;
  gap: 5px;
  flex: 1;
}
.fl-gen {
  position: relative;
  flex: 1;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--elevated);
  color: var(--t2);
  font: 700 11.5px var(--font);
  cursor: pointer;
  overflow: hidden;
  transition:
    border-color 0.18s ease,
    color 0.18s ease,
    background 0.18s ease,
    transform 0.2s cubic-bezier(0.34, 1.55, 0.5, 1);
}
.fl-gen:hover {
  transform: translateY(-1px);
  color: var(--t1);
}
.fl-gen.active {
  border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  background: var(--adim);
  color: var(--accent-text);
}
.fl-gen-num {
  position: relative;
  z-index: 1;
}
.fl-gen-ring {
  position: absolute;
  left: 50%;
  bottom: -9px;
  width: calc(var(--r) * 10px + 6px);
  height: calc(var(--r) * 10px + 6px);
  margin-left: calc((var(--r) * 10px + 6px) / -2);
  border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  border-radius: 52% 48% 50% 50% / 55% 55% 45% 45%;
  opacity: 0.45;
  pointer-events: none;
  transition: transform 0.35s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.fl-gen.active .fl-gen-ring {
  animation: fl-gen-breathe 2.6s ease-in-out infinite;
  animation-delay: calc(var(--r) * 0.18s);
  opacity: 0.8;
}
@keyframes fl-gen-breathe {
  50% {
    transform: scale(1.12);
  }
}
.fl-line {
  font-size: 11px;
  color: var(--t2);
  line-height: 1.4;
  padding-left: 64px;
  margin-top: -3px;
}

/* Style swatches: a tiny family inside a loop drawn in each style */
.fl-styles {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.fl-style {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 6px 4px 5px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--elevated);
  color: var(--t2);
  font: 600 11px var(--font);
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    background 0.18s ease,
    transform 0.2s cubic-bezier(0.34, 1.55, 0.5, 1);
}
.fl-style:hover {
  transform: translateY(-1px);
  color: var(--t1);
}
.fl-style.active {
  border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  background: var(--adim);
  color: var(--accent-text);
}
.fl-swatch {
  --c: var(--accent);
  position: relative;
  width: 46px;
  height: 26px;
  border-radius: 58% 42% 55% 45% / 50% 60% 40% 50%;
  border: 1.5px solid var(--c);
}
.fl-sw-dot {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--t2);
}
.fl-sw-dot.d1 {
  left: 9px;
  top: 5px;
}
.fl-sw-dot.d2 {
  left: 21px;
  top: 13px;
}
.fl-sw-dot.d3 {
  left: 32px;
  top: 6px;
}
.fl-sw-fx {
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  pointer-events: none;
}
.fl-sw-dot {
  z-index: 1;
}
.sw-haze {
  border-color: transparent;
}
.sw-haze .fl-sw-fx {
  inset: -3px;
  background: color-mix(in srgb, var(--c) 34%, transparent);
  filter: blur(4px);
}
.sw-watercolor {
  border: 1px solid color-mix(in srgb, var(--c) 60%, transparent);
  background:
    radial-gradient(
      circle at 34% 40%,
      color-mix(in srgb, var(--c) 26%, transparent),
      transparent 72%
    ),
    radial-gradient(
      circle at 68% 62%,
      color-mix(in srgb, var(--c) 20%, transparent),
      transparent 70%
    );
}
.sw-watercolor .fl-sw-fx {
  border: 1px solid color-mix(in srgb, var(--c) 35%, transparent);
  border-radius: 54% 46% 60% 40% / 46% 58% 42% 54%;
  transform: translate(1.5px, 1px) rotate(5deg);
}
.sw-dotted {
  border-style: dotted;
  border-width: 2.5px;
}
.sw-halo {
  background: color-mix(in srgb, var(--c) 14%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 16%, transparent);
}
.sw-lasso {
  border-width: 1.2px;
  border-radius: 62% 38% 58% 42% / 45% 62% 38% 55%;
}
.sw-lasso .fl-sw-fx {
  border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
  border-radius: 52% 48% 46% 54% / 58% 44% 56% 42%;
  transform: rotate(-4deg) scale(1.04);
}
.sw-ants {
  border-style: dashed;
  border-width: 1.8px;
}
.sw-aurora {
  border-color: transparent;
}
.sw-aurora .fl-sw-fx {
  inset: -1.5px;
  padding: 2px;
  background: conic-gradient(
    from var(--fl-a, 0deg),
    #ff6fae,
    #ffc56b,
    #6bffb8,
    #6bb8ff,
    #b36bff,
    #ff6fae
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}
.sw-bubble {
  border-color: color-mix(in srgb, var(--c) 60%, #9fd8ff);
  background: radial-gradient(
    circle at 50% 55%,
    transparent 45%,
    color-mix(in srgb, var(--c) 22%, transparent)
  );
}
.sw-bubble .fl-sw-fx::after {
  content: '';
  position: absolute;
  left: 7px;
  top: 3px;
  width: 12px;
  height: 5px;
  border-top: 2px solid rgba(255, 255, 255, 0.75);
  border-radius: 50%;
  transform: rotate(-14deg);
}
.sw-comet {
  border-color: color-mix(in srgb, var(--c) 40%, transparent);
}
.sw-comet .fl-sw-fx::after {
  content: '';
  position: absolute;
  top: -3px;
  left: 50%;
  width: 6px;
  height: 6px;
  margin-left: -3px;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 6px 2px var(--c),
    -6px 1px 0 -1px color-mix(in srgb, var(--c) 60%, transparent),
    -11px 2px 0 -2px color-mix(in srgb, var(--c) 35%, transparent);
}
/* Only the picked swatch moves (one small animation, never per idle card). */
.fl-style.active .sw-ants {
  animation: fl-spin 6s linear infinite;
}
.fl-style.active .sw-aurora .fl-sw-fx,
.fl-style.active .sw-comet .fl-sw-fx {
  animation: fl-spin 3.2s linear infinite;
}
.fl-style.active .sw-bubble,
.fl-style.active .sw-halo,
.fl-style.active .sw-haze .fl-sw-fx,
.fl-style.active .sw-dotted {
  animation: fl-wobble 2.8s ease-in-out infinite;
}
.fl-style.active .sw-ants .fl-sw-dot,
.fl-style.active .sw-comet .fl-sw-dot {
  animation: fl-spin 6s linear infinite reverse;
}
@keyframes fl-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes fl-wobble {
  50% {
    border-radius: 48% 52% 45% 55% / 58% 46% 54% 42%;
    transform: scale(1.04);
  }
}
.fl-style-name {
  line-height: 1.1;
}

.fl-chip {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
.chip-spectrum {
  background: conic-gradient(#ff6f91, #ffc56b, #7be0a6, #6bb8ff, #b48cff, #ff6f91);
}
.chip-lineage {
  background: linear-gradient(90deg, var(--fl-f) 50%, var(--fl-m) 50%);
}
.chip-accent {
  background: var(--accent);
}

/* Fine-tune: live preview + Line / Room / Waist sliders */
.fl-tune {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 9px;
  background: var(--elevated);
}
.fl-tune-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 20px;
}
.fl-tune-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--t3);
}
.fl-reset {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 7px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--accent-text);
  font: 600 11px var(--font);
  cursor: pointer;
}
.fl-reset:hover {
  background: var(--adim);
}
.fl-preview {
  height: 64px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--bg) 55%, transparent);
  border: 1px solid var(--border);
}
.fl-preview svg {
  display: block;
  width: 100%;
  height: 100%;
}
.fl-pv-loop {
  fill: color-mix(in srgb, var(--accent) 14%, transparent);
  stroke: var(--accent);
  stroke-linejoin: round;
  transition: stroke-width 0.15s ease;
}
.fl-pv-node {
  fill: var(--t2);
}
.fl-tune-row {
  display: grid;
  grid-template-columns: 50px 1fr 40px;
  align-items: center;
  gap: 8px;
}
.fl-tune-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--t2);
  cursor: help;
}
.fl-tune-val {
  font-size: 11px;
  font-weight: 600;
  color: var(--t2);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.fl-range {
  width: 100%;
  height: 16px;
  margin: 0;
  padding: 0;
  border: none;
  box-shadow: none;
  background: transparent;
  accent-color: var(--accent);
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}
.fl-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(
    90deg,
    var(--accent) var(--p, 50%),
    color-mix(in srgb, var(--t3) 35%, transparent) var(--p, 50%)
  );
}
.fl-range::-moz-range-track {
  height: 4px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--t3) 35%, transparent);
}
.fl-range::-moz-range-progress {
  height: 4px;
  border-radius: 2px;
  background: var(--accent);
}
.fl-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 13px;
  height: 13px;
  margin-top: -4.5px;
  border-radius: 50%;
  background: var(--accent-strong);
  border: 2px solid var(--on-accent);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: transform 0.15s ease;
}
.fl-range::-moz-range-thumb {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--accent-strong);
  border: 2px solid var(--on-accent);
}
.fl-range:hover::-webkit-slider-thumb,
.fl-range:active::-webkit-slider-thumb {
  transform: scale(1.18);
}
.fl-range:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
  border-radius: 4px;
}
.fl-waist-ends {
  display: flex;
  justify-content: space-between;
  margin: -4px 48px 0 58px;
  font-size: 11px;
  color: var(--t3);
}
.fl-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.fl-hint {
  font-size: 11px;
  color: var(--t3);
  line-height: 1.4;
}

@media (prefers-reduced-motion: reduce) {
  .fl.on .fl-icon-blob,
  .fl-gen.active .fl-gen-ring,
  .fl-style.active .fl-swatch,
  .fl-style.active .fl-sw-fx,
  .fl-style.active .fl-sw-dot {
    animation: none;
  }
}
</style>
