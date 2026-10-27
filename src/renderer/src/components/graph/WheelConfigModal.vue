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
              <h2 class="wcfg-h2">{{ t('graphWheel.config.title') }}</h2>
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

              <section class="wcfg-group">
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

              <section v-if="store.caps.style !== 'none'" class="wcfg-group">
                <h3 class="wcfg-label">{{ t('graphWheel.config.paint') }}</h3>
                <div class="wcfg-swatches">
                  <button
                    v-for="c in WHEEL_PAINT_COLORS"
                    :key="c"
                    class="wcfg-swatch"
                    :class="{ on: currentId === 'paint:' + c }"
                    :style="{ background: c }"
                    :title="t('graphWheel.config.paintTitle', { color: c })"
                    :aria-label="t('graphWheel.config.paintTitle', { color: c })"
                    :aria-pressed="currentId === 'paint:' + c"
                    @click="assign({ kind: 'paint', color: c })"
                  ></button>
                </div>
              </section>

              <section v-if="store.caps.tags && store.tags.length" class="wcfg-group">
                <h3 class="wcfg-label">{{ t('graphWheel.config.tag') }}</h3>
                <div class="wcfg-chips">
                  <button
                    v-for="tg in store.tags"
                    :key="tg.id"
                    class="wcfg-chip"
                    :class="{ on: currentId === 'tag:' + tg.id }"
                    :style="{ '--sc': tg.color || 'var(--accent)' }"
                    :aria-pressed="currentId === 'tag:' + tg.id"
                    @click="assign({ kind: 'tag', tagId: tg.id })"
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
import { ref, computed, watch } from 'vue'
import { useModalA11y } from '../../lib/a11y'
import { useMainStore } from '../../store/index.js'
import UiIcon, { hasIcon } from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { relTypeLabel, nounLabel, defaultNameLabel } from '../../lib/dataLabels'
import {
  DEFAULT_WHEEL_SLOTS,
  WHEEL_DIRECTIONS,
  WHEEL_PAINT_COLORS,
  WHEEL_SLOT_COUNT,
  resolveWheelSlots,
  sectorPath,
  sectorCentroid
} from './wheelModes.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  initialSlot: { type: Number, default: null }
})
const emit = defineEmits(['close'])

const store = useMainStore()
const { t } = useI18n()
const sel = ref(0)
const boxEl = ref(null)
// Escape already closes this dialog (GraphCanvas's global handler), so no onClose.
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

const env = computed(() => ({
  relTypeByKey: store.relTypeByKey,
  tagById: new Map(store.tags.map((t) => [t.id, t])),
  graphSettings: store.graphSettings,
  caps: store.caps,
  noun: store.noun
}))
const rawSlots = computed(() => {
  const s = store.wheelSlots
  return Array.isArray(s) && s.length === WHEEL_SLOT_COUNT
    ? JSON.parse(JSON.stringify(s))
    : JSON.parse(JSON.stringify(DEFAULT_WHEEL_SLOTS))
})
const resolved = computed(() => resolveWheelSlots(store.wheelSlots, env.value))
const currentId = computed(() => resolved.value[sel.value]?.id || 'empty')

// Labels mirror resolveWheelSlot's (same keys), so the card and the slot it
// fills always read alike.
const CORE_KINDS = [
  { id: 'add', icon: 'plus', color: '#4caf72' },
  { id: 'delete', icon: 'trash-2', color: '#ef5350' },
  { id: 'pin', icon: 'pin', color: '#f5a623' },
  { id: 'end', icon: 'hourglass', color: '#8a93a6' },
  { id: 'swap', icon: 'arrow-right-left', color: '#26c6da' },
  { id: 'retime', icon: 'move-vertical', color: '#26c6da' }
]
const coreCards = computed(() => {
  const noun = nounLabel(store.noun).toLowerCase()
  return [
    {
      id: 'empty',
      slot: null,
      icon: 'circle-dashed',
      label: t('graphWheel.empty.label'),
      color: null,
      hint: t('graphWheel.empty.hint')
    },
    ...CORE_KINDS.map((k) => ({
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

/** A stored icon (name or legacy glyph) when it resolves, else a fallback. */
function iconOr(value, fallback) {
  return value && hasIcon(value) ? value : fallback
}

function assign(slot) {
  const next = rawSlots.value
  next[sel.value] = slot ? JSON.parse(JSON.stringify(slot)) : null
  store.setWheelSlots(next)
}

function resetDefaults() {
  store.setWheelSlots(null)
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
