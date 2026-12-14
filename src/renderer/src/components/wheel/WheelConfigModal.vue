<template>
  <Teleport to="body">
    <Transition name="wcfg">
      <div v-if="open" class="wcfg-backdrop" @click.self="emit('close')">
        <div
          ref="boxEl"
          class="wcfg-box"
          role="dialog"
          aria-modal="true"
          :aria-label="t('graphWheel.config.aria')"
        >
          <header class="wcfg-header">
            <div>
              <h2 class="wcfg-h2">
                {{ t('graphWheel.config.title') }}
                <span class="wcfg-view">
                  <UiIcon :name="view" :size="12" />{{ t('rail.' + view) }}
                </span>
              </h2>
              <p class="wcfg-sub">
                {{ t('graphWheel.config.subPre') }} <b>W</b> {{ t('graphWheel.config.subPost') }}
              </p>
            </div>
            <button
              type="button"
              class="wcfg-close"
              :title="t('graphWheel.config.close')"
              :aria-label="t('graphWheel.config.closeAria')"
              @click="emit('close')"
            >
              <UiIcon name="x" :size="16" />
            </button>
          </header>

          <div class="wcfg-body">
            <!-- ── Preview wheel: click a sector to edit that direction ────── -->
            <div class="wcfg-wheel-pane">
              <svg
                class="wcfg-wheel"
                viewBox="-104 -104 208 208"
                role="group"
                :aria-label="t('a11y.graph.wcfgDirections')"
              >
                <circle class="wcfg-base" r="94" />
                <g
                  v-for="(s, i) in resolved"
                  :key="i"
                  v-clickable
                  class="wcfg-sector"
                  :class="{ on: i === sel, 'is-empty': s.empty }"
                  :style="{ '--sc': s.color || 'var(--accent)', '--i': i }"
                  :aria-label="sectorLabel(i, s)"
                  :aria-pressed="i === sel"
                  @click="sel = i"
                >
                  <path class="wcfg-fill" :d="sectorPath(i, 32, 90)" />
                  <UiIcon
                    class="wcfg-ic"
                    :name="s.empty ? 'plus' : s.icon"
                    :size="16"
                    :x="sectorCentroid(i, 61).x - 8"
                    :y="sectorCentroid(i, 61).y - 8"
                  />
                </g>
                <UiIcon class="wcfg-hub-ic" name="move" :size="16" x="-8" y="-8" />
              </svg>
              <div class="wcfg-dir">
                <span class="wcfg-dir-badge">{{
                  t('graphWheel.dirs.' + WHEEL_DIRECTIONS[sel])
                }}</span>
                {{ resolved[sel].empty ? t('graphWheel.config.emptySlot') : resolved[sel].label }}
              </div>
            </div>

            <!-- ── Catalog for the selected direction ──────────────────────── -->
            <div class="wcfg-catalog">
              <section class="wcfg-group">
                <h3 class="wcfg-label">{{ t('graphWheel.config.mode') }}</h3>
                <div class="wcfg-cards">
                  <button
                    v-for="c in coreCards"
                    :key="c.id"
                    class="wcfg-card"
                    :class="{ on: currentId === c.id }"
                    :style="{ '--sc': c.color || 'var(--accent)' }"
                    :title="c.hint"
                    :aria-pressed="currentId === c.id"
                    @click="assign(c.slot)"
                  >
                    <UiIcon class="wcfg-card-ic" :name="c.icon" :size="16" />
                    <span class="wcfg-card-label">{{ c.label }}</span>
                  </button>
                </div>
              </section>

              <section v-if="view === 'graph'" class="wcfg-group">
                <h3 class="wcfg-label">{{ t('graphWheel.config.forge') }}</h3>
                <p class="wcfg-note">{{ t('graphWheel.config.forgeNote') }}</p>
                <div class="wcfg-chips">
                  <button
                    v-for="d in linkDefs"
                    :key="d.key"
                    class="wcfg-chip"
                    :class="{ on: currentId === 'link:' + d.key }"
                    :style="{ '--sc': typeColor(d) }"
                    :aria-pressed="currentId === 'link:' + d.key"
                    @click="assign({ kind: 'link', type: d.key })"
                  >
                    <UiIcon class="wcfg-chip-glyph" :name="iconOr(d.glyph, 'link')" :size="14" />
                    {{ relTypeLabel(d) }}
                  </button>
                </div>
              </section>

              <section
                v-if="view === 'groups' || (view === 'graph' && store.caps.style !== 'none')"
                class="wcfg-group"
              >
                <h3 class="wcfg-label">
                  {{
                    view === 'groups'
                      ? t('viewWheel.config.recolour')
                      : t('graphWheel.config.paint')
                  }}
                </h3>
                <div class="wcfg-swatches">
                  <button
                    v-for="c in WHEEL_PAINT_COLORS"
                    :key="c"
                    class="wcfg-swatch"
                    :class="{ on: currentId === 'paint:' + c }"
                    :style="{ background: c }"
                    :title="paintTitle(c)"
                    :aria-label="paintTitle(c)"
                    :aria-pressed="currentId === 'paint:' + c"
                    @click="assign({ kind: 'paint', color: c })"
                  ></button>
                </div>
              </section>

              <section
                v-if="
                  store.tags.length && ((view === 'graph' && store.caps.tags) || view === 'groups')
                "
                class="wcfg-group"
              >
                <h3 class="wcfg-label">
                  {{ view === 'groups' ? t('viewWheel.config.join') : t('graphWheel.config.tag') }}
                </h3>
                <p v-if="view === 'groups'" class="wcfg-note">
                  {{ t('viewWheel.config.joinNote') }}
                </p>
                <div class="wcfg-chips">
                  <button
                    v-for="tg in store.tags"
                    :key="tg.id"
                    class="wcfg-chip"
                    :class="{ on: currentId === tagKind + ':' + tg.id }"
                    :style="{ '--sc': tg.color || 'var(--accent)' }"
                    :aria-pressed="currentId === tagKind + ':' + tg.id"
                    @click="assign({ kind: tagKind, tagId: tg.id })"
                  >
                    <UiIcon class="wcfg-chip-glyph" :name="iconOr(tg.icon, 'tag')" :size="14" />
                    {{ defaultNameLabel(tg.label) }}
                  </button>
                </div>
              </section>
            </div>
          </div>

          <footer class="wcfg-footer">
            <button class="wcfg-btn" @click="resetDefaults">
              {{ t('graphWheel.config.reset') }}
            </button>
            <button class="wcfg-btn wcfg-btn-primary" @click="emit('close')">
              {{ t('graphWheel.config.done') }}
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
// Customize a view's action wheel: pick a direction on the preview ring, then
// give it a job from the view's catalog. One modal for all three wheels — the
// `view` prop picks the catalog (graph: wheelModes.js; timeline:
// timelineWheel.ts; groups: groupsWheel.ts) and the settings key the layout is
// saved under (store.setWheelSlots(slots, view)).
import { ref, computed, watch } from 'vue'
import { useModalA11y } from '../../lib/a11y'
import { useMainStore } from '../../store/index.js'
import UiIcon, { hasIcon } from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { relTypeLabel, nounLabel, defaultNameLabel } from '../../lib/dataLabels'
import { DEFAULT_WHEEL_SLOTS, WHEEL_PAINT_COLORS, resolveWheelSlots } from '../graph/wheelModes.js'
import { WHEEL_DIRECTIONS, assignSlot, sectorPath, sectorCentroid } from './wheelCore'
import {
  DEFAULT_TIMELINE_SLOTS,
  TIMELINE_WHEEL_KINDS,
  resolveTimelineSlot,
  resolveTimelineSlots
} from './timelineWheel'
import {
  DEFAULT_GROUPS_SLOTS,
  GROUPS_WHEEL_CORE_KINDS,
  resolveGroupsSlot,
  resolveGroupsSlots
} from './groupsWheel'
import { TIMELINE_TOOLS } from '../timeline/timelineEdit.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  initialSlot: { type: Number, default: null },
  /** Which view's wheel: 'graph' | 'timeline' | 'groups'. */
  view: { type: String, default: 'graph' }
})
const emit = defineEmits(['close'])

const store = useMainStore()
const { t } = useI18n()
const sel = ref(0)
const boxEl = ref(null)
// Escape already closes this dialog (the host view's Esc chain), so no onClose.
useModalA11y(boxEl)

function sectorLabel(i, s) {
  const dir = t('graphWheel.dirs.' + WHEEL_DIRECTIONS[i])
  return `${dir}: ${s.empty ? t('graphWheel.config.emptySlot') : s.label}`
}

watch(
  () => props.open,
  (o) => {
    if (o) sel.value = props.initialSlot ?? 0
  }
)

const tagById = computed(() => new Map(store.tags.map((tg) => [tg.id, tg])))
const nounLower = computed(() => nounLabel(store.noun).toLowerCase())

// Each view's stored layout, defaults and resolver.
const stored = computed(() => store.wheelSlotsFor(props.view))
const defaults = computed(() =>
  props.view === 'timeline'
    ? DEFAULT_TIMELINE_SLOTS
    : props.view === 'groups'
      ? DEFAULT_GROUPS_SLOTS
      : DEFAULT_WHEEL_SLOTS
)
const timelineEnv = computed(() => ({ t, tools: TIMELINE_TOOLS }))
const groupsEnv = computed(() => ({
  t,
  tagById: tagById.value,
  noun: nounLower.value,
  tagLabel: defaultNameLabel,
  hasIcon
}))
const graphEnv = computed(() => ({
  relTypeByKey: store.relTypeByKey,
  tagById: tagById.value,
  graphSettings: store.graphSettings,
  caps: store.caps,
  noun: store.noun
}))
const resolved = computed(() => {
  if (props.view === 'timeline') return resolveTimelineSlots(stored.value, timelineEnv.value)
  if (props.view === 'groups') return resolveGroupsSlots(stored.value, groupsEnv.value)
  return resolveWheelSlots(stored.value, graphEnv.value)
})
const currentId = computed(() => resolved.value[sel.value]?.id || 'empty')
// The graph toggles a TAG; the groups wheel toggles a GROUP's members.
const tagKind = computed(() => (props.view === 'groups' ? 'join' : 'tag'))

const emptyCard = computed(() => ({
  id: 'empty',
  slot: null,
  icon: 'circle-dashed',
  label: t('graphWheel.empty.label'),
  color: null,
  hint: t('graphWheel.empty.hint')
}))

// Labels mirror each catalog's resolver (same keys), so the card and the slot
// it fills always read alike.
const GRAPH_CORE_KINDS = [
  { id: 'add', icon: 'plus', color: '#4caf72' },
  { id: 'delete', icon: 'trash-2', color: '#ef5350' },
  { id: 'pin', icon: 'pin', color: '#f5a623' },
  { id: 'end', icon: 'hourglass', color: '#8a93a6' },
  { id: 'swap', icon: 'arrow-right-left', color: '#26c6da' },
  { id: 'retime', icon: 'move-vertical', color: '#26c6da' },
  { id: 'shape', icon: 'pen-tool', color: '#f06292' }
]
const coreCards = computed(() => {
  if (props.view === 'timeline') {
    return [
      emptyCard.value,
      ...TIMELINE_WHEEL_KINDS.map((k) => resolveTimelineSlot({ kind: k }, timelineEnv.value))
    ]
  }
  if (props.view === 'groups') {
    return [
      emptyCard.value,
      ...GROUPS_WHEEL_CORE_KINDS.map((k) => resolveGroupsSlot({ kind: k }, groupsEnv.value))
    ]
  }
  const noun = nounLower.value
  return [
    emptyCard.value,
    ...GRAPH_CORE_KINDS.map((k) => ({
      id: k.id,
      slot: { kind: k.id },
      icon: k.icon,
      label: t(`graphWheel.kinds.${k.id}.label`, { noun }),
      color: k.color,
      hint: t(`graphWheel.kinds.${k.id}.hint`, { noun })
    }))
  ]
})

// Simple mode keeps the picker to the family band, same as the action pane.
const linkDefs = computed(() =>
  store.caps.relTypePicker ? store.relTypes : store.relTypes.filter((d) => d.band === 'family')
)
function typeColor(def) {
  const gs = store.graphSettings
  if (def.key === 'spouse') return gs.spouseColor
  if (def.key === 'adopted') return gs.adoptedColor
  if (def.key === 'parent_child') return gs.parentChildColor
  return def.color || gs.parentChildColor
}

function paintTitle(c) {
  return props.view === 'groups'
    ? t('viewWheel.config.recolourTitle', { color: c })
    : t('graphWheel.config.paintTitle', { color: c })
}

/** A stored icon (name or legacy glyph) when it resolves, else a fallback. */
function iconOr(value, fallback) {
  return value && hasIcon(value) ? value : fallback
}

function assign(slot) {
  store.setWheelSlots(assignSlot(stored.value, defaults.value, sel.value, slot), props.view)
}

function resetDefaults() {
  store.setWheelSlots(null, props.view)
}
</script>

<style scoped>
.wcfg-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(8, 10, 18, 0.55);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
}
.wcfg-box {
  width: min(680px, calc(100vw - 48px));
  max-height: calc(100vh - 64px);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
/* Signature accent shimmer along the top edge (same language as the panes). */
.wcfg-box::before {
  content: '';
  display: block;
  height: 1px;
  margin: 0 10%;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  opacity: 0.55;
}

.wcfg-enter-active {
  transition: opacity 0.22s ease;
}
.wcfg-enter-active .wcfg-box {
  transition:
    transform 0.34s cubic-bezier(0.22, 1.3, 0.36, 1),
    opacity 0.22s ease;
}
.wcfg-leave-active {
  transition: opacity 0.16s ease;
}
.wcfg-leave-active .wcfg-box {
  transition: transform 0.16s ease;
}
.wcfg-enter-from,
.wcfg-leave-to {
  opacity: 0;
}
.wcfg-enter-from .wcfg-box {
  transform: translateY(22px) scale(0.94);
}
.wcfg-leave-to .wcfg-box {
  transform: translateY(10px) scale(0.97);
}

.wcfg-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 10px;
}
.wcfg-h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.wcfg-view {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--adim);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 700;
  vertical-align: 2px;
}
.wcfg-sub {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--t3);
}
.wcfg-sub b {
  color: var(--t2);
}
.wcfg-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  transition:
    background 0.12s,
    color 0.12s;
}
.wcfg-close:hover {
  background: var(--hover);
  color: var(--t1);
}

.wcfg-body {
  display: flex;
  gap: 18px;
  padding: 8px 20px 14px;
  overflow: hidden;
  min-height: 0;
}

/* ── Preview wheel ─────────────────────────────────────────────────────── */
.wcfg-wheel-pane {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.wcfg-wheel {
  width: 224px;
  height: 224px;
}
.wcfg-base {
  fill: var(--glass-strong);
  stroke: var(--border);
}
.wcfg-sector {
  cursor: pointer;
  transition: transform 0.2s cubic-bezier(0.34, 1.55, 0.5, 1);
  animation: wcfg-in 0.4s cubic-bezier(0.22, 1.35, 0.36, 1) backwards;
  animation-delay: calc(var(--i) * 0.03s);
}
@keyframes wcfg-in {
  from {
    transform: scale(0.5);
    opacity: 0;
  }
}
.wcfg-fill {
  fill: color-mix(in srgb, var(--surface) 55%, transparent);
  stroke: var(--border);
  transition:
    fill 0.16s ease,
    stroke 0.16s ease;
}
.wcfg-sector:hover .wcfg-fill {
  fill: color-mix(in srgb, var(--sc) 14%, var(--surface));
}
.wcfg-sector:focus {
  outline: none;
}
.wcfg-sector:focus-visible .wcfg-fill {
  stroke: var(--focus-color);
  stroke-width: 3;
}
.wcfg-sector.on {
  transform: scale(1.04);
}
.wcfg-sector.on .wcfg-fill {
  fill: color-mix(in srgb, var(--sc) 26%, var(--surface));
  stroke: color-mix(in srgb, var(--sc) 65%, transparent);
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--sc) 40%, transparent));
}
.wcfg-sector.is-empty .wcfg-fill {
  fill: transparent;
  stroke-dasharray: 4 5;
}
.wcfg-ic {
  color: var(--t2);
  overflow: visible;
  pointer-events: none;
}
.wcfg-hub-ic {
  color: var(--t3);
  overflow: visible;
}
.wcfg-dir {
  font-size: 12px;
  font-weight: 600;
  color: var(--t2);
  display: flex;
  align-items: center;
  gap: 6px;
}
.wcfg-dir-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  padding: 1px 5px;
  border-radius: 6px;
  background: var(--adim);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 700;
}

/* ── Catalog ───────────────────────────────────────────────────────────── */
.wcfg-catalog {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-right: 4px;
}
.wcfg-label {
  margin: 0 0 6px;
  font-size: var(--fs-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
}
.wcfg-note {
  margin: -4px 0 6px;
  font-size: 11.5px;
  color: var(--t3);
}
.wcfg-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.wcfg-card {
  --sc: var(--accent);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 8px 4px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    transform 0.18s cubic-bezier(0.34, 1.5, 0.5, 1),
    box-shadow 0.18s ease;
}
.wcfg-card:hover {
  transform: translateY(-1.5px);
  border-color: color-mix(in srgb, var(--sc) 40%, var(--border));
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}
.wcfg-card.on {
  background: color-mix(in srgb, var(--sc) 12%, transparent);
  border-color: color-mix(in srgb, var(--sc) 55%, transparent);
  color: var(--t1);
}
.wcfg-card-ic {
  color: var(--sc);
}
.wcfg-card-label {
  font-size: var(--fs-sm);
  font-weight: 600;
}

.wcfg-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.wcfg-chip {
  --sc: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--ctl-sm);
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--sc) 28%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--sc) 8%, transparent);
  color: var(--t2);
  font-family: var(--font);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    transform 0.18s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.wcfg-chip:hover {
  background: color-mix(in srgb, var(--sc) 18%, transparent);
  color: var(--t1);
  transform: translateY(-1.5px);
}
.wcfg-chip.on {
  background: color-mix(in srgb, var(--sc) 24%, transparent);
  color: var(--t1);
  border-color: color-mix(in srgb, var(--sc) 60%, transparent);
}
.wcfg-chip-glyph {
  color: var(--sc);
}

.wcfg-swatches {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.wcfg-swatch {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  padding: 0;
  cursor: pointer;
  transition:
    transform 0.16s cubic-bezier(0.34, 1.6, 0.64, 1),
    border-color 0.16s ease,
    box-shadow 0.16s ease;
}
.wcfg-swatch:hover {
  transform: scale(1.18);
}
.wcfg-swatch.on {
  border-color: var(--t1);
  transform: scale(1.1);
  box-shadow: 0 0 8px rgba(0, 0, 0, 0.3);
}

.wcfg-footer {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 20px 16px;
  border-top: 1px solid var(--border);
}
.wcfg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--ctl-md);
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-md);
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    transform 0.18s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.wcfg-btn:hover {
  background: var(--hover);
  color: var(--t1);
  transform: translateY(-1px);
}
.wcfg-btn-primary {
  background: var(--accent-strong);
  border-color: var(--accent);
  color: var(--on-accent);
}
.wcfg-btn-primary:hover {
  background: var(--accent-strong-hover);
  color: var(--on-accent);
}

@media (prefers-reduced-motion: reduce) {
  .wcfg-sector {
    animation: none;
  }
}
</style>
