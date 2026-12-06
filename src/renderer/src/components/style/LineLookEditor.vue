<template>
  <section class="st-section lle" data-skey="lineLooks">
    <h4 class="st-sec-title">{{ t('graphStyle.labels.lineStyle') }}</h4>
    <p class="st-note">{{ t('graphStyle.lineLooks.hint') }}</p>

    <!-- Which relationship's lines -->
    <div class="lle-scopes" role="group" :aria-label="t('graphStyle.lineLooks.scope')">
      <button
        v-for="o in scopes"
        :key="o.key"
        type="button"
        class="lle-scope"
        :class="{ on: scope === o.key }"
        :aria-pressed="scope === o.key"
        @click="scope = o.key"
      >
        <span class="lle-dot" :style="{ background: o.color }" aria-hidden="true"></span>
        <span class="lle-scope-name">{{ o.label }}</span>
        <span
          v-if="o.custom"
          class="lle-custom"
          :title="t('graphStyle.lineLooks.custom')"
          aria-hidden="true"
        ></span>
      </button>
    </div>

    <!-- The whole look, between two people -->
    <div class="lle-stage" :style="{ color: current.color }">
      <LinePreview
        :start="shown.start"
        :body="shown.body"
        :end="shown.end"
        :dash="current.dash"
        :reverse="shown.reverse"
        :w="236"
        :h="34"
        :lw="1.7"
        nodes
      />
      <div class="lle-stage-foot">
        <span class="lle-stage-name">{{ current.label }}</span>
        <button
          v-if="scope !== ALL && hasOwn"
          type="button"
          class="btn btn-ghost btn-xs"
          @click="resetScope"
        >
          <UiIcon name="rotate-ccw" :size="12" />{{ t('graphStyle.lineLooks.reset') }}
        </button>
      </div>
    </div>

    <!-- Start · Line · End -->
    <div v-for="p in PARTS" :key="p" class="lle-part" :data-skey="'lineLook-' + p">
      <h5 class="lle-part-title">
        {{ t('graphStyle.lineLooks.parts.' + p) }}
        <span class="lle-part-now">{{ optionLabel(p, selected(p)) }}</span>
        <button
          v-if="p === 'body'"
          type="button"
          class="lle-reverse"
          :class="{ on: shown.reverse && canReverse }"
          :aria-pressed="shown.reverse"
          :disabled="!canReverse"
          :title="
            t(canReverse ? 'graphStyle.lineLooks.reverseHint' : 'graphStyle.lineLooks.reverseOff')
          "
          @click="toggleReverse"
        >
          <UiIcon name="arrow-left-right" :size="12" />{{ t('graphStyle.lineLooks.reverse') }}
        </button>
      </h5>
      <div class="lle-tiles" role="group" :aria-label="t('graphStyle.lineLooks.parts.' + p)">
        <button
          v-for="(o, i) in optionsFor(p)"
          :key="String(o)"
          type="button"
          class="lle-tile"
          :class="{ on: selected(p) === o, inherit: o === null }"
          :style="{ '--i': i }"
          :aria-pressed="selected(p) === o"
          :aria-label="optionLabel(p, o)"
          :title="optionTitle(p, o)"
          @click="choose(p, o)"
        >
          <LinePreview v-bind="tilePreview(p, o)" :dash="current.dash" :w="56" :h="18" />
          <span class="lle-tile-label">{{ optionLabel(p, o) }}</span>
        </button>
      </div>
    </div>
    <p v-if="gs.lineFx && gs.lineFx !== 'none'" class="st-hint">
      <UiIcon name="info" :size="13" />{{ t('graphStyle.lineLooks.fxNote') }}
    </p>
  </section>
</template>

<script setup>
// Style Studio → Lines → Line style: how relationship lines are PAINTED (their
// start, main line and end), for every relationship or one type at a time.
// Data + resolution rules: components/graph/lineLooks.ts.
import { computed, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { relTypeLabel } from '../../lib/dataLabels'
import {
  ALL_LINES as ALL,
  DIRECTIONAL_BODIES,
  LINE_BODIES,
  LINE_CAPS,
  NATURAL_LOOK,
  lookFor,
  resolveCap,
  setLookPart
} from '../graph/lineLooks'
import { getDashArray } from '../graph/linkHelpers.js'
import LinePreview from './LinePreview.vue'
import UiIcon from '../ui/UiIcon.js'

const store = useMainStore()
const { t } = useI18n()
const gs = computed(() => store.graphSettings)
const looks = computed(() => gs.value.lineLooks || {})
const PARTS = ['start', 'body', 'end']
const scope = ref(ALL)

const LEGACY_COLOR = {
  parent_child: 'parentChildColor',
  spouse: 'spouseColor',
  adopted: 'adoptedColor'
}
function typeColor(def) {
  const legacy = LEGACY_COLOR[def.key]
  if (legacy) return gs.value[legacy]
  return def.color || gs.value.parentChildColor
}

const scopes = computed(() => [
  {
    key: ALL,
    label: t('graphStyle.lineLooks.all'),
    color: 'var(--t2)',
    custom: !!looks.value[ALL]
  },
  ...[...store.relTypes]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((def) => ({
      key: def.key,
      label: relTypeLabel(def),
      color: typeColor(def),
      custom: !!looks.value[def.key]
    }))
])

// The chosen scope's natural look: its colour, whether it's one-way (an arrow at
// the end) and its own dash pattern (couples, adoption, affinity overlays).
const current = computed(() => {
  if (scope.value === ALL)
    return { label: t('graphStyle.lineLooks.all'), color: 'var(--t1)', directed: true, dash: '' }
  const def = store.relTypeByKey.get(scope.value)
  if (!def) return { label: scope.value, color: 'var(--t1)', directed: false, dash: '' }
  return {
    label: relTypeLabel(def),
    color: typeColor(def),
    directed: def.key === 'parent_child' || def.key === 'adopted' || !!def.directed,
    dash: getDashArray({ type: def.key, status: '' }, def) || ''
  }
})

// What the graph will draw for this scope (inheritance resolved).
const shown = computed(() => {
  const lk = lookFor(looks.value, scope.value === ALL ? '' : scope.value)
  return {
    start: resolveCap(lk.start, false, current.value.directed),
    body: lk.body,
    end: resolveCap(lk.end, true, current.value.directed),
    reverse: lk.reverse
  }
})
// Reverse only means something for a main line that runs one way.
const canReverse = computed(() => DIRECTIONAL_BODIES.has(shown.value.body))
function toggleReverse() {
  const want = !shown.value.reverse
  // Store nothing when the choice matches what this scope would inherit anyway.
  const inherited =
    scope.value === ALL ? false : lookFor({ [ALL]: looks.value[ALL] || {} }, '').reverse
  store.updateGraphSetting(
    'lineLooks',
    setLookPart(looks.value, scope.value, 'reverse', want === inherited ? null : want)
  )
}
const hasOwn = computed(() => !!looks.value[scope.value])

// Options per part. A single type can also follow "All relationships" (null).
// 'auto' means "natural": the type's own dashes, an arrow on one-way bonds; a
// start has no natural mark, so it isn't offered there.
function optionsFor(part) {
  const ids =
    part === 'body'
      ? LINE_BODIES.map((b) => b.id)
      : LINE_CAPS.map((c) => c.id).filter((id) => part === 'end' || id !== 'auto')
  return scope.value === ALL ? ids : [null, ...ids]
}
function selected(part) {
  const own = looks.value[scope.value]?.[part]
  if (own) return own
  return scope.value === ALL ? NATURAL_LOOK[part] : null
}
function choose(part, value) {
  // On "All relationships" the natural value is the default: store nothing.
  const v = scope.value === ALL && value === NATURAL_LOOK[part] ? null : value
  store.updateGraphSetting('lineLooks', setLookPart(looks.value, scope.value, part, v))
}
function resetScope() {
  let next = looks.value
  for (const p of [...PARTS, 'reverse']) next = setLookPart(next, scope.value, p, null)
  store.updateGraphSetting('lineLooks', next)
}

function optionLabel(part, id) {
  if (id === null) return t('graphStyle.lineLooks.inherit')
  if (id === 'auto') return t('graphStyle.lineLooks.natural')
  return t((part === 'body' ? 'graphStyle.lineLooks.bodies.' : 'graphStyle.lineLooks.caps.') + id)
}
function optionTitle(part, id) {
  if (id === 'auto') return t('graphStyle.lineLooks.naturalHint.' + part)
  if (id === null) {
    const all = lookFor({ [ALL]: looks.value[ALL] || {} }, '')[part]
    return t('graphStyle.lineLooks.inheritHint', { style: optionLabel(part, all) })
  }
  return optionLabel(part, id)
}
// A tile shows its own part on a plain line; "Same as all" shows what it inherits.
function tilePreview(part, id) {
  const value = id === null ? lookFor({ [ALL]: looks.value[ALL] || {} }, '')[part] : id
  const dir = current.value.directed
  return {
    start: part === 'start' ? resolveCap(value, false, dir) : 'none',
    body: part === 'body' ? value : 'solid',
    end: part === 'end' ? resolveCap(value, true, dir) : 'none',
    reverse: part === 'body' && shown.value.reverse
  }
}
</script>

<style scoped>
.lle-scopes {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.lle-scope {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-sm);
  padding: 0 10px;
  border-radius: var(--r-pill);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t2);
  font: inherit;
  font-size: var(--fs-xs);
  cursor: pointer;
  transition:
    border-color var(--dur) ease,
    color var(--dur) ease,
    background var(--dur) ease;
}
.lle-scope:hover {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.5);
}
.lle-scope.on {
  color: var(--t1);
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
}
.lle-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex: none;
}
.lle-custom {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  flex: none;
}

.lle-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin: 10px 0 4px;
  padding: 12px 10px 8px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--surface);
}
.lle-stage-foot {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: var(--ctl-xs);
}
.lle-stage-name {
  color: var(--t2);
  font-size: var(--fs-xs);
  font-weight: 600;
}

.lle-part {
  margin-top: 10px;
}
.lle-part-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 6px;
  color: var(--t1);
  font-size: var(--fs-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.lle-reverse {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  height: var(--ctl-xs);
  padding: 0 8px;
  border-radius: var(--r-pill);
  border: 1px solid var(--control-border);
  background: var(--elevated);
  color: var(--t2);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
  cursor: pointer;
  align-self: center;
}
.lle-reverse:hover:not(:disabled) {
  color: var(--t1);
  border-color: rgba(var(--accent-rgb), 0.5);
}
.lle-reverse.on {
  color: var(--accent-text);
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
}
.lle-reverse:disabled {
  cursor: default;
  color: var(--t3);
}
.lle-part-now {
  color: var(--t3);
  font-weight: 500;
  text-transform: none;
  letter-spacing: 0;
}
.lle-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  gap: 5px;
}
.lle-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 6px 2px 5px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font: inherit;
  cursor: pointer;
  animation: st-pop-in 0.38s var(--ease-out) backwards;
  animation-delay: calc(var(--i) * 0.02s);
  transition:
    transform 0.22s var(--ease-spring),
    border-color var(--dur) ease,
    color var(--dur) ease;
}
.lle-tile:hover {
  transform: translateY(-2px);
  color: var(--t1);
}
.lle-tile.on {
  color: var(--t1);
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.lle-tile.inherit {
  border-style: dashed;
}
.lle-tile-label {
  font-size: 11px;
  line-height: 1.2;
  text-align: center;
}
</style>
