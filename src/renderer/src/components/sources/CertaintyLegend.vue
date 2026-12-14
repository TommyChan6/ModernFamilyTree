<template>
  <!-- The Certainty lens key: the four confidence steps (each a line sample
       that looks like the graph draws it), how many bonds sit on each, and a
       replay of the ripple. Shown in the graph's pane stack while the lens is on. -->
  <div
    class="cel canvas-pane"
    role="region"
    :aria-label="t('sources.lens.legendTitle')"
    @pointerdown.stop
    @wheel.stop
    @click.stop
  >
    <div class="cel-head">
      <UiIcon class="cel-ic" name="circle-dashed" :size="14" />
      <span class="cel-title">{{ t('sources.lens.legendTitle') }}</span>
      <button
        class="icon-btn sm cel-x"
        type="button"
        :title="t('sources.lens.ripple')"
        :aria-label="t('sources.lens.ripple')"
        @click="$emit('ripple')"
      >
        <UiIcon name="refresh-cw" :size="13" />
      </button>
      <button
        class="icon-btn sm cel-x"
        type="button"
        :title="t('sources.lens.close')"
        :aria-label="t('sources.lens.close')"
        @click="$emit('close')"
      >
        <UiIcon name="x" :size="14" />
      </button>
    </div>
    <ul class="cel-steps">
      <li v-for="(s, i) in rows" :key="s.id" class="cel-step">
        <svg class="cel-line" viewBox="0 0 54 8" aria-hidden="true">
          <line
            x1="3"
            y1="4"
            x2="51"
            y2="4"
            :stroke="s.color"
            :stroke-opacity="s.opacity"
            :stroke-dasharray="s.dash"
          />
        </svg>
        <span class="cel-name">{{ t('sources.conf.' + s.id) }}</span>
        <span class="cel-n">{{ counts ? counts.links[i] : 0 }}</span>
      </li>
    </ul>
    <div class="cel-note">{{ t('sources.lens.note') }}</div>
    <div v-if="counts && counts.people" class="cel-note">
      {{ t('sources.lens.people', { n: counts.people }) }}
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import { CONFIDENCE_STEPS } from '../../../../shared/sources'
import { certaintyColor } from './certainty'

const props = defineProps({
  /** { links: [certain, probable, possible, speculative], people } or null. */
  counts: { type: Object, default: null },
  light: { type: Boolean, default: false }
})
defineEmits(['close', 'ripple'])
const { t } = useI18n()

// Sparser dots + fainter ink per step — the same rhythm the shader draws.
const DASH = ['', '0.1 4.4', '0.1 6.6', '0.1 9.6']
const rows = computed(() =>
  CONFIDENCE_STEPS.map((s, i) => ({
    id: s.id,
    color: certaintyColor(i, props.light),
    opacity: i === 0 ? 1 : 0.45 + 0.5 * (s.value ?? 1),
    dash: DASH[i]
  }))
)
</script>

<style scoped>
.cel {
  width: 230px;
  padding: 10px 12px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cel-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.cel-ic {
  color: var(--t2);
}
.cel-title {
  flex: 1;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--t2);
}
.cel-x {
  color: var(--t3);
}
.cel-steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.cel-step {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.cel-line {
  flex: none;
  width: 54px;
  height: 8px;
  stroke-width: 3;
  stroke-linecap: round;
}
.cel-name {
  flex: 1;
  color: var(--t1);
  font-weight: 600;
}
.cel-n {
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.cel-note {
  font-size: 11px;
  line-height: 1.4;
  color: var(--t3);
}
</style>
