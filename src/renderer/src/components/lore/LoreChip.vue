<template>
  <!-- An internal link: a person (avatar), story event (its kind's glyph) or
       era (its colour) as an inline chip. Hover / focus blooms a mini card out
       of it; click follows the link. A link whose target is gone reads struck
       through. --><s v-if="!target" class="lore-chip lore-dead" :title="t('lore.dead')"
    ><UiIcon name="unlink" :size="11" />{{ deadText }}</s
  ><button
    v-else-if="ctx.interactive"
    ref="chipEl"
    type="button"
    class="lore-chip"
    :class="'lore-chip-' + target.kind"
    :style="{ '--lc': tint }"
    :aria-describedby="cardOpen ? cardId : undefined"
    @pointerenter="hoverIn"
    @pointerleave="hoverOut"
    @focus="showNow"
    @blur="hide"
    @click="follow"
  >
    <LoreChipFace :target="target" :record="record" :text="text" :glyph="glyph" /><LoreMiniCard
      v-if="cardOpen"
      :id="cardId"
      :target="target"
      :anchor="anchor"
    /></button
  ><span
    v-else
    ref="chipEl"
    class="lore-chip"
    :class="'lore-chip-' + target.kind"
    :style="{ '--lc': tint }"
    @pointerenter="hoverIn"
    @pointerleave="hoverOut"
    ><LoreChipFace :target="target" :record="record" :text="text" :glyph="glyph" /><LoreMiniCard
      v-if="cardOpen"
      :target="target"
      :anchor="anchor"
  /></span>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref } from 'vue'
import { resolveRef } from '../../../../shared/lore'
import { eventKind } from '../../../../shared/chronicle'
import { useI18n } from '../../i18n'
import { defaultNameLabel } from '../../lib/dataLabels'
import UiIcon from '../ui/UiIcon.js'
import LoreChipFace from './LoreChipFace.vue'
import LoreMiniCard from './LoreMiniCard.vue'

const props = defineProps({
  node: { type: Object, required: true }
})
const { t } = useI18n()
const ctx = inject('lore')

const target = computed(() => resolveRef(props.node, ctx.lookup.value))
const record = computed(() =>
  target.value ? ctx.lookup.value[target.value.kind].get(target.value.id) : null
)

const text = computed(() => {
  if (props.node.label) return props.node.label
  const r = record.value
  if (!r) return props.node.id
  if (target.value.kind === 'person') return r.name || t('personForm.unnamed')
  return defaultNameLabel(target.value.kind === 'event' ? r.title : r.name)
})
const deadText = computed(
  () => props.node.label || (props.node.kind === 'name' ? props.node.id : t('lore.missing'))
)
const glyph = computed(() => {
  const r = record.value
  if (target.value?.kind === 'event') return r?.icon || eventKind(r?.kind).icon
  return r?.icon || 'diamond'
})
// The chip's tint: an era's band colour, an event's kind colour; people take
// the page's accent (the profile's --pa).
const tint = computed(() => {
  const r = record.value
  if (target.value?.kind === 'era') return r?.color || null
  if (target.value?.kind === 'event') return r?.color || eventKind(r?.kind).color
  return null
})

// ── Mini card ───────────────────────────────────────────────────────────────
const chipEl = ref(null)
const cardOpen = ref(false)
const anchor = ref(null)
const cardId = 'lore-card-' + Math.random().toString(36).slice(2, 9)
let timer = 0

function showNow() {
  clearTimeout(timer)
  if (!chipEl.value) return
  anchor.value = chipEl.value.getBoundingClientRect()
  cardOpen.value = true
}
function hoverIn(e) {
  if (e.pointerType === 'touch') return
  clearTimeout(timer)
  timer = setTimeout(showNow, 260)
}
function hoverOut() {
  clearTimeout(timer)
  timer = setTimeout(hide, 90)
}
function hide() {
  clearTimeout(timer)
  cardOpen.value = false
}
function follow() {
  if (!target.value) return
  hide()
  ctx.navigate(target.value, chipEl.value)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>
