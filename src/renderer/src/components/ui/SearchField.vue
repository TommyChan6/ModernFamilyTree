<template>
  <div
    class="search-field"
    :class="[`sf-${size}`, { 'has-value': !!modelValue }, rootAttrs.class]"
    :style="rootAttrs.style"
  >
    <UiIcon class="sf-icon" name="search" :size="iconSize" :stroke="2.1" />
    <input
      ref="inputEl"
      v-bind="inputAttrs"
      class="sf-input"
      type="text"
      role="searchbox"
      :value="modelValue"
      :placeholder="shownPlaceholder"
      :aria-label="ariaLabel || shownPlaceholder"
      spellcheck="false"
      autocomplete="off"
      @input="onInput"
      @keydown.esc="onEsc"
    />
    <button
      v-if="clearable && modelValue"
      type="button"
      class="sf-clear"
      :title="t('ui.clearSearch')"
      :aria-label="t('ui.clearSearch')"
      @mousedown.prevent
      @click="clear"
    >
      <UiIcon name="x" :size="iconSize - 2" :stroke="2.2" />
    </button>
  </div>
</template>

<script setup>
import { computed, ref, useAttrs } from 'vue'
import UiIcon from './UiIcon.js'
import { useI18n } from '../../i18n'

// The app's one search input: magnifier icon inside the field, an optional
// clear button, Esc-to-clear. Extra attributes (@keydown, @focus, autofocus,
// data-*) land on the <input>; `class`/`style` style the wrapper as usual.
defineOptions({ inheritAttrs: false })

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  ariaLabel: { type: String, default: '' },
  /** 'sm' (28px) · 'md' (34px) · 'lg' (42px) */
  size: { type: String, default: 'md' },
  clearable: { type: Boolean, default: true }
})
const emit = defineEmits(['update:modelValue', 'clear'])

const { t } = useI18n()
// Default placeholder resolves at render time so it follows the UI language.
const shownPlaceholder = computed(() => props.placeholder || t('ui.search'))

const attrs = useAttrs()
// Vue puts class/style into $attrs too once inheritAttrs is off — route them
// to the wrapper and everything else (listeners, autofocus, data-*) to <input>.
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }))
const inputAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs
  return rest
})

const inputEl = ref(null)
const iconSize = computed(() => ({ sm: 15, md: 17, lg: 19 })[props.size] || 17)

function onInput(e) {
  emit('update:modelValue', e.target.value)
}
function clear() {
  emit('update:modelValue', '')
  emit('clear')
  inputEl.value?.focus()
}
function onEsc(e) {
  if (!props.modelValue) return
  e.stopPropagation()
  clear()
}

defineExpose({
  focus: () => inputEl.value?.focus(),
  select: () => inputEl.value?.select(),
  el: inputEl
})
</script>

<style scoped>
/* Height follows the shared control scale (md = --ctl-md, 32px; sm = --ctl-sm;
   lg = --ctl-lg) so a search box matches the buttons in its row. A host can
   set --sf-h on the field itself or on any ancestor; it wins over the size
   default because the default lives in its own variable (--sf-h-def). */
.search-field {
  --sf-h-def: var(--ctl-md);
  --sf-hh: var(--sf-h, var(--sf-h-def));
  --sf-pad: 11px;
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
}
.sf-sm {
  --sf-h-def: var(--ctl-sm);
  --sf-pad: 9px;
}
.sf-lg {
  --sf-h-def: var(--ctl-lg);
  --sf-pad: 14px;
}
.sf-icon {
  position: absolute;
  left: var(--sf-pad);
  top: 50%;
  transform: translateY(-50%);
  color: var(--t3);
  pointer-events: none;
  transition: color var(--dur) ease;
}
.search-field:focus-within .sf-icon {
  color: var(--accent-text);
}
.sf-input {
  width: 100%;
  /* border-box height (the global input rule adds a 1px border and 8px block
     padding; a line-height of the full height on top made md 34px+) */
  height: var(--sf-hh);
  min-height: 0;
  padding: 0 calc(var(--sf-pad) + 4px) 0 calc(var(--sf-pad) + 25px);
  font-size: 13.5px;
  line-height: normal;
  border-radius: var(--r-md);
}
.sf-sm .sf-input {
  padding-left: calc(var(--sf-pad) + 22px);
  font-size: 13px;
  border-radius: var(--r-sm);
}
.sf-lg .sf-input {
  padding-left: calc(var(--sf-pad) + 28px);
  font-size: 15px;
  border-radius: var(--r-lg);
}
.has-value .sf-input {
  padding-right: calc(var(--sf-hh) - 2px);
}
.sf-input::-webkit-search-cancel-button {
  display: none;
}
.sf-clear {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  width: max(24px, calc(var(--sf-hh) - 10px));
  height: max(24px, calc(var(--sf-hh) - 10px));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--r-xs);
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.sf-clear:hover {
  background: var(--hover);
  color: var(--t1);
}
.sf-clear:active {
  scale: 0.92;
}
</style>
