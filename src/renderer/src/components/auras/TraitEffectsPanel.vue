<template>
  <section
    class="tep"
    :style="{ '--aura-c': accent }"
    :aria-label="t('auras.panel.title', { trait: fieldLabel(def) })"
  >
    <header class="tep-head">
      <span class="tep-badge" aria-hidden="true"><UiIcon name="sparkles" :size="14" /></span>
      <h4 class="tep-title">{{ t('auras.panel.title', { trait: fieldLabel(def) }) }}</h4>
      <button
        type="button"
        class="icon-btn sm"
        :title="t('auras.panel.studio')"
        :aria-label="t('auras.panel.studio')"
        @click="openStudio"
      >
        <UiIcon name="palette" :size="14" />
      </button>
      <button
        type="button"
        class="icon-btn sm"
        :title="t('auras.panel.close')"
        :aria-label="t('auras.panel.close')"
        @click="emit('close')"
      >
        <UiIcon name="x" :size="14" />
      </button>
    </header>
    <p class="tep-intro">{{ t(introKey, { noun }) }}</p>

    <!-- smart starters: built from the trait's shape (order / options) -->
    <Transition name="tep-fade">
      <div v-if="!rules.length || showStarters" class="tep-starters">
        <button
          v-for="(s, i) in starters"
          :key="s.id"
          type="button"
          class="tep-starter"
          :style="{ '--sc': s.color, '--sc2': s.color2, '--i': i }"
          :disabled="busy"
          @click="runStarter(s)"
        >
          <span class="tep-starter-ic" aria-hidden="true"
            ><UiIcon :name="s.icon" :size="16"
          /></span>
          <span class="tep-starter-txt">
            <b>{{ t(s.labelKey) }}</b>
            <small>{{ t(s.hintKey, s.params || {}) }}</small>
          </span>
        </button>
      </div>
    </Transition>

    <TransitionGroup v-if="rules.length" name="tep-rule" tag="ul" class="tep-rules">
      <li
        v-for="r in rules"
        :key="r.id"
        class="tep-rule"
        :class="{ open: open === r.id, live: liveIds.has(r.id) }"
        :style="{ '--rc': r.color, '--rc2': secondColor(r) }"
      >
        <div class="tep-row">
          <button
            type="button"
            class="tep-rule-head"
            :aria-expanded="open === r.id"
            :title="open === r.id ? t('auras.collapse') : t('auras.edit')"
            @click="toggle(r.id)"
          >
            <span class="tep-rule-ic" aria-hidden="true"
              ><UiIcon :name="lookIcon(r)" :size="15"
            /></span>
            <span class="tep-rule-cond">{{ summary(r) }}</span>
            <span v-if="liveIds.has(r.id)" class="tep-live">
              <UiIcon name="sparkle" :size="11" />{{ t('auras.panel.wears', { noun }) }}
            </span>
            <span class="tep-count" :title="bearersText(count(r))">
              <UiIcon name="users" :size="11" />{{ count(r) }}
            </span>
            <UiIcon class="tep-chev" name="chevron-down" :size="14" />
          </button>
          <button
            type="button"
            class="tep-x"
            :title="t('auras.remove')"
            :aria-label="t('auras.remove')"
            @click="remove(r)"
          >
            <UiIcon name="trash-2" :size="14" />
          </button>
        </div>
        <Transition name="tep-open">
          <div v-if="open === r.id" class="tep-body">
            <AuraEditor :aura="r" :def="def" @update="onUpdate(r, $event)" />
          </div>
        </Transition>
      </li>
    </TransitionGroup>

    <footer v-if="rules.length" class="tep-foot">
      <button
        type="button"
        class="btn btn-soft btn-xs"
        :disabled="busy || rules.length >= MAX_TRAIT_AURAS"
        @click="addRule"
      >
        <UiIcon name="plus" :size="13" />{{ t('auras.panel.addRule') }}
      </button>
      <button
        v-if="!showStarters && starters.length > 1"
        type="button"
        class="btn btn-ghost btn-xs"
        @click="showStarters = true"
      >
        <UiIcon name="wand-sparkles" :size="13" />{{ t('auras.panel.ideas') }}
      </button>
    </footer>
  </section>
</template>

<script setup>
// A trait's special effects, edited right where the trait is — in the
// Add/Edit person form's trait row (the Style Studio's Special effects
// chapter edits the same rules). Lists the trait's rules, marks the ones the
// person being edited would wear with their current (unsaved) value, and
// offers smart starters built from the trait's shape:
//   ordered (number / slider / range / date): "glow with the value" (scaled +
//   colour-ramped) and gold/silver/bronze tiers over its range;
//   select: one effect per option; everything: a single effect.
// Writes go through store.setTraitAuras, serialized, one undo step each.
import { computed, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import AuraEditor from './AuraEditor.vue'
import {
  MAX_TRAIT_AURAS,
  canScale,
  matchStrength,
  numericOf,
  sanitizeTraitAuras,
  secondColor,
  sourceKey
} from '../../../../shared/auras'
import { fieldLabel, nounLabel, optionLabel } from '../../lib/dataLabels'
import { toast } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import {
  conditionSummary,
  lookIcon,
  newRuleFor,
  optionRules,
  tierRules,
  valueGlowRule
} from './auraCatalog.js'

const props = defineProps({
  /** The trait (FieldDef). */
  def: { type: Object, required: true },
  /** The person's current (draft) value of it — lights the rules they'd wear. */
  value: { type: null, default: null }
})
const emit = defineEmits(['close'])
const store = useMainStore()
const { t } = useI18n()

const newId = () => crypto.randomUUID()
const open = ref('')
const showStarters = ref(false)
const busy = ref(false)

const noun = computed(() => nounLabel(store.noun).toLowerCase())
const rules = computed(() => sanitizeTraitAuras(props.def.auras, props.def))
const ordered = computed(() => canScale(props.def))

/** What the trait's values span in this project (tiers on a trait with no
 *  min/max, e.g. a date). */
const span = computed(() => {
  let lo = null
  let hi = null
  for (const v of store.fieldValues) {
    if (v.field_id !== props.def.id) continue
    const n = numericOf(props.def, v.value)
    if (n == null) continue
    if (lo == null || n < lo) lo = n
    if (hi == null || n > hi) hi = n
  }
  return lo == null ? null : { lo, hi }
})

const liveIds = computed(() => {
  const out = new Set()
  for (const r of rules.value)
    if (matchStrength(r, props.def, props.value, span.value) > 0) out.add(r.id)
  return out
})
const accent = computed(() => {
  const live = rules.value.find((r) => liveIds.value.has(r.id))
  return (live || rules.value[0])?.color || 'var(--accent)'
})

const introKey = computed(() => {
  if (props.def.type === 'select') return 'auras.panel.introSelect'
  if (ordered.value) return 'auras.panel.introOrdered'
  if (props.def.type === 'boolean') return 'auras.panel.introBoolean'
  return 'auras.panel.introText'
})

const starters = computed(() => {
  const list = []
  const def = props.def
  if (ordered.value) {
    list.push({
      id: 'glow',
      icon: 'thermometer',
      color: '#4fa3ff',
      color2: '#ff4f6d',
      labelKey: 'auras.panel.starters.glow',
      hintKey: 'auras.panel.starters.glowHint',
      build: () => [valueGlowRule(newId)]
    })
    const tiers = tierRules(def, span.value, newId)
    if (tiers.length)
      list.push({
        id: 'tiers',
        icon: 'trophy',
        color: '#f5c542',
        color2: '#cd7f32',
        labelKey: 'auras.panel.starters.tiers',
        hintKey: 'auras.panel.starters.tiersHint',
        params: {
          lo: def.config?.min ?? span.value?.lo,
          hi: def.config?.max ?? span.value?.hi
        },
        build: () => tierRules(def, span.value, newId)
      })
  }
  if (def.type === 'select' && def.config?.options?.length > 1)
    list.push({
      id: 'options',
      icon: 'palette',
      color: '#c9a7ff',
      color2: '#5fe3c0',
      labelKey: 'auras.panel.starters.options',
      hintKey: 'auras.panel.starters.optionsHint',
      params: { n: def.config.options.length },
      build: () => optionRules(def, newId)
    })
  list.push({
    id: 'single',
    icon: 'sparkles',
    color: '#f5c542',
    color2: '#ff9ec7',
    labelKey: 'auras.panel.starters.single',
    hintKey: ordered.value
      ? 'auras.panel.starters.singleOrdered'
      : 'auras.panel.starters.singleHint',
    build: () => [newRuleFor(def, fieldLabel(def), rules.value.length, newId)]
  })
  return list
})

// ── display ──
function summary(r) {
  const s = conditionSummary(r, props.def, optionLabel)
  const text = t(s.key, s.params)
  return s.scaled ? `${text} · ${t('auras.when.sumScaled')}` : text
}
function count(r) {
  return (
    store.auraResolution?.counts.get(
      sourceKey({ kind: 'trait', id: props.def.id, ruleId: r.id })
    ) || 0
  )
}
function bearersText(n) {
  if (!n) return t('auras.bearersNone')
  return t(n === 1 ? 'auras.bearersOne' : 'auras.bearersOther', { n, noun: noun.value })
}
function toggle(id) {
  open.value = open.value === id ? '' : id
}

// ── writes (serialized: each runs against the latest rules) ──
let chain = Promise.resolve()
function write(edit) {
  chain = chain
    .then(async () => {
      const def = store.fieldDefs.find((d) => d.id === props.def.id)
      if (!def) return true
      const next = edit(sanitizeTraitAuras(def.auras, def)).slice(0, MAX_TRAIT_AURAS)
      const res = await store.setTraitAuras(def.id, next)
      if (res && res.success) return false
      toast(t('auras.saveFailed'), { tone: 'error' })
      return true
    })
    .catch(() => true)
  return chain
}

async function runStarter(s) {
  const fresh = s.build()
  if (!fresh.length) return
  busy.value = true
  const bad = await write((list) => [...list, ...fresh])
  busy.value = false
  if (bad) return
  showStarters.value = false
  open.value = fresh.length === 1 ? fresh[0].id : ''
}
function addRule() {
  return runStarter(starters.value[starters.value.length - 1])
}
function onUpdate(r, next) {
  return write((list) => list.map((x) => (x.id === r.id ? { ...next, id: r.id } : x)))
}
async function remove(r) {
  if (open.value === r.id) open.value = ''
  const bad = await write((list) => list.filter((x) => x.id !== r.id))
  if (!bad) undoToast(t('auras.removed', { name: fieldLabel(props.def) }), 'fields:updateDef')
}
function openStudio() {
  store.openAuras({ kind: 'trait', id: props.def.id })
}
</script>

<style scoped>
.tep {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 8px;
  padding: 12px;
  border-radius: var(--r-md);
  border: 1px solid color-mix(in srgb, var(--aura-c) 38%, var(--border));
  background:
    radial-gradient(
      120% 90% at 0% 0%,
      color-mix(in srgb, var(--aura-c) 12%, transparent),
      transparent 60%
    ),
    var(--surface);
  box-shadow: 0 6px 22px color-mix(in srgb, var(--aura-c) 14%, transparent);
  animation: tep-in 0.32s var(--ease-out);
}
@keyframes tep-in {
  from {
    opacity: 0;
    transform: translateY(-4px) scale(0.985);
  }
}
.tep-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.tep-badge {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  color: var(--aura-c);
  background: color-mix(in srgb, var(--aura-c) 16%, transparent);
  box-shadow: 0 0 14px color-mix(in srgb, var(--aura-c) 40%, transparent);
}
.tep-badge :deep(svg) {
  animation: tep-twinkle 2.6s ease-in-out infinite;
}
@keyframes tep-twinkle {
  50% {
    transform: rotate(18deg) scale(1.12);
  }
}
.tep-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tep-intro {
  margin: 0;
  font-size: 12px;
  color: var(--t2);
  line-height: 1.45;
}

/* ── starters ── */
.tep-starters {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 6px;
}
.tep-starter {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 9px 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  animation: st-pop-in 0.36s var(--ease-out) backwards;
  animation-delay: calc(var(--i) * 0.05s);
  transition:
    transform 0.22s var(--ease-spring),
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.tep-starter::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    120deg,
    color-mix(in srgb, var(--sc) 14%, transparent),
    color-mix(in srgb, var(--sc2) 14%, transparent)
  );
  opacity: 0;
  transition: opacity var(--dur) ease;
}
.tep-starter:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--sc) 55%, var(--border));
  box-shadow: 0 6px 18px color-mix(in srgb, var(--sc) 22%, transparent);
}
.tep-starter:hover:not(:disabled)::before {
  opacity: 1;
}
.tep-starter:disabled {
  cursor: progress;
}
.tep-starter-ic {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(135deg, var(--sc), var(--sc2));
  box-shadow: 0 2px 10px color-mix(in srgb, var(--sc) 45%, transparent);
}
.tep-starter-txt {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.tep-starter-txt b {
  font-size: 12.5px;
  font-weight: 700;
}
.tep-starter-txt small {
  font-size: 11px;
  color: var(--t2);
  line-height: 1.35;
}

/* ── rules ── */
.tep-rules {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.tep-rule {
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--elevated);
  transition:
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.tep-rule.live {
  border-color: color-mix(in srgb, var(--rc) 55%, var(--border));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--rc) 25%, transparent);
}
.tep-row {
  display: flex;
  align-items: center;
}
.tep-rule-head {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--ctl-md);
  padding: 0 8px;
  border: none;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.tep-rule-ic {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  color: var(--rc);
  background: color-mix(in srgb, var(--rc) 16%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--rc) 35%, transparent);
}
.tep-rule.live .tep-rule-ic {
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--rc) 55%, transparent),
    0 0 12px color-mix(in srgb, var(--rc) 50%, transparent);
}
.tep-rule-cond {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tep-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: var(--t1);
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--rc) 28%, transparent),
    color-mix(in srgb, var(--rc2) 28%, transparent)
  );
}
.tep-count {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
  font-size: 11px;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.tep-chev {
  flex: none;
  color: var(--t3);
  transition: transform var(--dur) var(--ease-out);
}
.tep-rule.open .tep-chev {
  transform: rotate(180deg);
}
.tep-x {
  display: grid;
  place-items: center;
  flex: none;
  width: var(--ctl-md);
  height: var(--ctl-md);
  border: none;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  border-radius: var(--r-sm);
}
.tep-x:hover {
  color: var(--danger-text);
}
.tep-body {
  padding: 4px 10px 12px;
  border-top: 1px solid var(--border);
}
.tep-foot {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

/* ── motion ── */
.tep-fade-enter-active,
.tep-fade-leave-active {
  transition: opacity 0.2s ease;
}
.tep-fade-enter-from,
.tep-fade-leave-to {
  opacity: 0;
}
.tep-rule-enter-active {
  transition:
    opacity 0.28s ease,
    transform 0.28s var(--ease-out);
}
.tep-rule-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.tep-rule-enter-from {
  opacity: 0;
  transform: translateY(-6px);
}
.tep-rule-leave-to {
  opacity: 0;
  transform: translateX(10px);
}
.tep-open-enter-active,
.tep-open-leave-active {
  transition: opacity 0.2s ease;
}
.tep-open-enter-from,
.tep-open-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .tep,
  .tep-starter,
  .tep-badge :deep(svg) {
    animation: none;
  }
}
</style>
