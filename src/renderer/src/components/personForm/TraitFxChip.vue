<template>
  <!-- A trait's special-effects chip: the rule count, lit in the effect's
       colour when this person's value wears one. Toggles the inline panel. -->
  <button
    v-if="always || rules.length"
    type="button"
    class="tfx"
    :class="{ live: !!live, open, none: !rules.length }"
    :style="{ '--fx': (live || rules[0])?.color || 'var(--accent)' }"
    :title="
      live
        ? t('auras.panel.chipLive')
        : rules.length
          ? t('auras.panel.chip')
          : t('auras.panel.chipAdd')
    "
    :aria-label="t('auras.panel.title', { trait: fieldLabel(def) })"
    :aria-expanded="open"
    @click="emit('toggle')"
  >
    <UiIcon name="sparkles" :size="12" />
    <span v-if="rules.length">{{ rules.length }}</span>
  </button>
</template>

<script setup>
import { computed } from 'vue'
import { matchStrength, sanitizeTraitAuras } from '../../../../shared/auras'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { fieldLabel } from '../../lib/dataLabels'

const props = defineProps({
  def: { type: Object, required: true },
  value: { type: null, default: null },
  open: { type: Boolean, default: false },
  /** Show even before the trait has any effect (slot cards have no menu). */
  always: { type: Boolean, default: false }
})
const emit = defineEmits(['toggle'])
const { t } = useI18n()

const rules = computed(() => sanitizeTraitAuras(props.def.auras, props.def))
/** The rule this person's current value wears (first match), or null. */
const live = computed(
  () => rules.value.find((r) => matchStrength(r, props.def, props.value) > 0) || null
)
</script>

<style scoped>
.tfx {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 20px;
  min-width: 24px;
  margin-left: auto;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--fx) 40%, var(--border));
  background: color-mix(in srgb, var(--fx) 10%, transparent);
  color: var(--t2);
  font-family: var(--font);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    border-color var(--dur) ease,
    background-color var(--dur) ease,
    box-shadow var(--dur) ease,
    transform 0.2s var(--ease-spring);
}
.tfx.none {
  border-color: transparent;
  background: transparent;
  color: var(--t3);
}
.tfx:hover,
.tfx.open {
  color: var(--t1);
  transform: translateY(-1px);
}
.tfx.none:hover,
.tfx.none.open {
  border-color: color-mix(in srgb, var(--fx) 40%, var(--border));
  background: color-mix(in srgb, var(--fx) 10%, transparent);
}
.tfx.live {
  color: var(--t1);
  border-color: color-mix(in srgb, var(--fx) 70%, transparent);
  box-shadow: 0 0 10px color-mix(in srgb, var(--fx) 45%, transparent);
}
.tfx.live :deep(svg) {
  color: var(--fx);
  animation: tfx-twinkle 2.2s ease-in-out infinite;
}
@keyframes tfx-twinkle {
  50% {
    transform: rotate(20deg) scale(1.18);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tfx.live :deep(svg) {
    animation: none;
  }
}
</style>
