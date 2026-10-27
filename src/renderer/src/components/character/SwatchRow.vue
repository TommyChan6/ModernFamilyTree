<template>
  <div class="sw-row">
    <button
      v-for="c in colors"
      :key="c"
      class="sw-dot"
      :class="{ active: c.toLowerCase() === (modelValue || '').toLowerCase() }"
      :aria-pressed="c.toLowerCase() === (modelValue || '').toLowerCase()"
      :aria-label="t('a11y.character.swatch', { color: c })"
      :style="{ '--c': c }"
      :title="c"
      @click="$emit('pick', c)"
    ></button>
    <label class="sw-custom" :title="t('character.customColor')" :style="{ '--c': modelValue }">
      <input
        type="color"
        :aria-label="t('character.customColor')"
        :value="modelValue || '#8f87a3'"
        @input="$emit('live', $event.target.value)"
        @change="$emit('done')"
      />
      <UiIcon class="sw-plus" name="plus" :size="12" :stroke="3" />
    </label>
  </div>
</template>

<script setup>
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'

// One palette channel's quick-pick row: curated swatches + a custom picker.
// `pick` is a discrete edit; `live`/`done` bracket a color-picker drag so the
// whole drag is one undo step.

defineProps({
  modelValue: { type: String, default: '' },
  colors: { type: Array, required: true }
})
defineEmits(['pick', 'live', 'done'])
const { t } = useI18n()
</script>

<style scoped>
.sw-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sw-dot,
.sw-custom {
  position: relative;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  background: var(--c);
  cursor: pointer;
  padding: 0;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.18);
  transition:
    transform 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.5),
    border-color 0.15s;
}

.sw-dot:hover,
.sw-custom:hover {
  transform: scale(1.18);
}

.sw-dot.active {
  border-color: var(--t1);
  transform: scale(1.12);
}

.sw-custom {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: conic-gradient(from 0deg, #f66, #fd6, #6f8, #6df, #86f, #f6c, #f66);
  overflow: hidden;
}

.sw-custom:focus-within {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}

.sw-plus {
  color: #fff;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.6));
  pointer-events: none;
}

.sw-custom input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
</style>
