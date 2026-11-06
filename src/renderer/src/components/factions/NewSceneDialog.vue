<template>
  <div class="nsd-backdrop ink-veil" @click.self="$emit('close')">
    <form
      ref="panelEl"
      class="nsd ink-mount ink-unroll"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nsd-title"
      tabindex="-1"
      @submit.prevent="submit"
    >
      <div class="nsd-head">
        <div class="nsd-head-text">
          <div id="nsd-title" class="nsd-title">{{ t('groups.newScene.title') }}</div>
          <div class="nsd-hint">{{ t('groups.newScene.hint') }}</div>
        </div>
        <button
          type="button"
          class="icon-btn sm nsd-x"
          :title="t('groups.manage.close')"
          :aria-label="t('groups.manage.close')"
          @click="$emit('close')"
        >
          <UiIcon name="x" :size="16" />
        </button>
      </div>

      <!-- The data is the decoration: the picked groups, sized by members, in their own colours. -->
      <div class="nsd-stage" aria-hidden="true">
        <svg class="nsd-svg" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid meet">
          <g
            v-for="d in dots"
            :key="d.id"
            class="nsd-dot"
            :style="{ transform: `translate(${d.x}px, ${d.y}px)`, '--c': d.color }"
          >
            <circle class="nsd-disc" :r="d.r" />
            <circle class="nsd-core" :r="Math.max(3, d.r * 0.28)" />
          </g>
        </svg>
        <div v-if="!dots.length" class="nsd-stage-empty">
          <UiIcon name="layers" :size="26" :stroke="1.6" />
          <span>{{ t('groups.newScene.emptyPreview') }}</span>
        </div>
      </div>

      <div class="nsd-chips-head">
        <span id="nsd-types" class="nsd-label">{{ t('groups.newScene.fromTypes') }}</span>
        <button type="button" class="nsd-link" @click="toggleAll">
          {{ allOn ? t('groups.newScene.clear') : t('groups.newScene.all') }}
        </button>
      </div>
      <div class="nsd-chips" role="group" aria-labelledby="nsd-types">
        <button
          v-for="(c, i) in choices"
          :key="c.type"
          type="button"
          class="nsd-chip"
          :class="{ on: selected.has(c.type) }"
          :aria-pressed="selected.has(c.type)"
          :style="{ '--i': Math.min(i, 10) }"
          @click="toggle(c.type)"
        >
          <UiIcon :name="selected.has(c.type) ? 'check' : 'tag'" :size="13" />
          {{ c.type || t('groups.newScene.noType') }}
          <span class="nsd-n">{{ c.count }}</span>
        </button>
      </div>

      <div class="nsd-actions">
        <button type="button" class="btn btn-ghost btn-sm" @click="$emit('close')">
          {{ t('dialog.cancel') }}
        </button>
        <button type="submit" class="btn btn-primary btn-sm">
          <UiIcon :name="picked.length ? 'sparkles' : 'plus'" :size="14" />{{ submitLabel }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
// Groups view → "+" scene button, when tags exist: start the new scene empty or
// seeded with every tag of the chosen types (one atomic placement). The parent
// does the writing; this only picks types and previews the ring.
import { computed, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { useModalA11y } from '../../lib/a11y'
import UiIcon from '../ui/UiIcon.js'
import { arrangeInRing, factionRadius } from './factionLayout.js'
import { tagsForTypes, typeChoices } from './sceneSeed'

const emit = defineEmits(['close', 'create'])
const store = useMainStore()
const { t } = useI18n()
const panelEl = ref(null)
useModalA11y(panelEl, { onClose: () => emit('close') })

const W = 320
const H = 170

const choices = computed(() => typeChoices(store.tags))
const selected = ref(new Set())
const allOn = computed(
  () => choices.value.length > 0 && selected.value.size === choices.value.length
)

const picked = computed(() => tagsForTypes(store.tags, selected.value))

function toggle(type) {
  const next = new Set(selected.value)
  next.has(type) ? next.delete(type) : next.add(type)
  selected.value = next
}
function toggleAll() {
  selected.value = allOn.value ? new Set() : new Set(choices.value.map((c) => c.type))
}

// Same ring the scene is built with, scaled to fit the preview.
const dots = computed(() => {
  const list = picked.value.map((tg) => ({
    id: tg.id,
    member_ids: store.membersOf.get(tg.id) || [],
    color: tg.color || 'var(--accent)'
  }))
  const pos = arrangeInRing(list, 0, 0)
  if (!pos.length) return []
  const radii = list.map((f) => factionRadius(f.member_ids.length))
  const reachX = Math.max(...pos.map((p, i) => Math.abs(p.x) + radii[i]))
  const reachY = Math.max(...pos.map((p, i) => Math.abs(p.y) + radii[i]))
  // fit the whole ring; a lone group would otherwise balloon to fill the box
  const k = Math.min((W / 2 - 8) / reachX, (H / 2 - 8) / reachY, 0.45)
  return pos.map((p, i) => ({
    id: p.id,
    x: W / 2 + p.x * k,
    y: H / 2 + p.y * k,
    r: Math.max(5, radii[i] * k),
    color: list[i].color
  }))
})

const submitLabel = computed(() =>
  picked.value.length
    ? t(picked.value.length === 1 ? 'groups.newScene.createOne' : 'groups.newScene.createMany', {
        n: picked.value.length
      })
    : t('groups.newScene.createEmpty')
)

// Nothing is pre-selected: the empty scene stays one Enter away.
function submit() {
  emit('create', [...selected.value])
}
</script>

<style scoped>
.nsd-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.45);
}
.nsd {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(460px, calc(100vw - 32px));
  max-height: calc(100vh - 64px);
  padding: 16px 18px 14px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--r-lg, 16px);
  background: var(--surface);
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.4);
}
.nsd:focus {
  outline: none;
}
.nsd-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.nsd-head-text {
  flex: 1;
  min-width: 0;
}
.nsd-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.nsd-hint {
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--t2);
}
.nsd-x {
  color: var(--t3);
}

/* ── preview ── */
.nsd-stage {
  position: relative;
  height: 170px;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  background:
    radial-gradient(60% 80% at 50% 50%, rgba(var(--accent-rgb), 0.08), transparent 75%),
    var(--elevated);
  overflow: hidden;
}
.nsd-svg {
  width: 100%;
  height: 100%;
}
.nsd-dot {
  transition: transform 0.45s var(--ease-spring);
}
.nsd-disc {
  fill: color-mix(in srgb, var(--c) 20%, transparent);
  stroke: color-mix(in srgb, var(--c) 70%, transparent);
  stroke-width: 1.5;
}
.nsd-core {
  fill: var(--c);
}
.nsd-stage-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--t3);
  font-size: 12.5px;
}

/* ── chips ── */
.nsd-chips-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.nsd-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--t3);
}
.nsd-link {
  border: none;
  background: none;
  padding: 2px 4px;
  color: var(--accent-text);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.nsd-link:hover {
  text-decoration: underline;
}
.nsd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 148px;
  overflow-y: auto;
}
.nsd-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: var(--ctl-sm);
  padding: 0 11px;
  border: 1px solid var(--control-border);
  border-radius: 999px;
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  animation: nsd-in 0.3s var(--ease-spring) both;
  animation-delay: calc(var(--i) * 25ms);
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease,
    transform 0.15s var(--ease-spring);
}
.nsd-chip:hover {
  border-color: var(--accent);
}
.nsd-chip:active {
  transform: scale(0.96);
}
.nsd-chip.on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}
.nsd-n {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  background: var(--hover);
  color: var(--t2);
  font-size: 11px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
@keyframes nsd-in {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.94);
  }
}
.nsd-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (prefers-reduced-motion: reduce) {
  .nsd-dot,
  .nsd-chip {
    transition: none;
    animation: none;
  }
}

/* ── 水墨 ink theme ── */
:root[data-theme='ink'] .nsd-stage,
:root[data-theme='ink'] .nsd-chip {
  border-radius: 2px;
}
:root[data-theme='ink'] .nsd-title,
:root[data-theme='ink'] .nsd-chip {
  font-family: var(--font-ink-label);
}
</style>
