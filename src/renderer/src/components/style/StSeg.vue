<template>
  <div class="st-row" :data-skey="skey || undefined">
    <span class="st-label">{{ label }}</span>
    <!-- tabindex -1: the group itself is no tab stop (the checked radio is) -->
    <div class="seg st-seg" role="radiogroup" :aria-label="label" tabindex="-1" @keydown="onKey">
      <button
        v-for="o in options"
        :key="String(o.id)"
        type="button"
        class="seg-btn"
        :class="{ active: modelValue === o.id }"
        role="radio"
        :aria-checked="modelValue === o.id"
        :tabindex="modelValue === o.id || !hasSelected ? 0 : -1"
        :title="o.title || undefined"
        @click="emit('update:modelValue', o.id)"
      >
        <UiIcon v-if="o.icon" :name="o.icon" :size="13" />{{ o.label }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import UiIcon from '../ui/UiIcon.js'

// A studio choice row: label · the app's segmented control.
const props = defineProps({
  label: { type: String, required: true },
  modelValue: { type: [String, Boolean, Number], required: true },
  /** [{ id, label, title?, icon? }] */
  options: { type: Array, required: true },
  skey: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])

const hasSelected = computed(() => props.options.some((o) => o.id === props.modelValue))

// Radio-group keyboard model: arrows move + select, Home/End jump; one tab stop.
function onKey(e) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  const opts = props.options
  if (!opts.length) return
  let i = opts.findIndex((o) => o.id === props.modelValue)
  if (step) i = (Math.max(i, 0) + step + opts.length) % opts.length
  else if (e.key === 'Home') i = 0
  else if (e.key === 'End') i = opts.length - 1
  else return
  e.preventDefault()
  emit('update:modelValue', opts[i].id)
  e.currentTarget.querySelectorAll('[role="radio"]')[i]?.focus()
}
</script>
