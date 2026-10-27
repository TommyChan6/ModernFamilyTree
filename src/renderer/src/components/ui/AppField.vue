<template>
  <div class="app-field" :class="{ 'app-field-inline': inline }">
    <label :for="id" class="app-field-label" :class="{ 'sr-only': hideLabel }">
      {{ label }}<span v-if="required" class="app-field-req" aria-hidden="true"> *</span>
    </label>
    <slot :id="id" :described-by="hint ? hintId : undefined" />
    <p v-if="hint" :id="hintId" class="app-field-hint">{{ hint }}</p>
  </div>
</template>

<script setup>
import { useId } from 'vue'

// A visible (or screen-reader-only) <label> bound to its control: the slot
// receives the generated `id` (and `described-by` when a hint is set).
//   <AppField :label="t('x')" v-slot="{ id }"><input :id="id" v-model="x" /></AppField>
defineProps({
  label: { type: String, required: true },
  hint: { type: String, default: '' },
  inline: { type: Boolean, default: false },
  required: { type: Boolean, default: false },
  hideLabel: { type: Boolean, default: false }
})

const id = useId()
const hintId = `${id}-hint`
</script>

<style scoped>
.app-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.app-field-inline {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.app-field-label {
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--t2);
}
.app-field-req {
  color: var(--danger-text);
}
.app-field-hint {
  font-size: var(--fs-sm);
  color: var(--t3);
}
</style>
