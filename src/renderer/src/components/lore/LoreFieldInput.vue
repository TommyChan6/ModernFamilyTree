<template>
  <!-- A lore-page trait on the person form: a quiet preview of the page and
       an "Open editor" button (the page is too big for an inline box). The
       value is written back on save like every other trait. -->
  <div class="lfi" :class="{ 'lfi-empty': !modelValue }">
    <button type="button" class="lfi-card" :aria-label="openLabel" @click="editing = true">
      <span class="lfi-ic" aria-hidden="true"><UiIcon name="book-open" :size="15" /></span>
      <span class="lfi-text">
        <span class="lfi-excerpt">{{ modelValue ? excerpt : t('lore.field.empty') }}</span>
        <span v-if="modelValue" class="lfi-meta">{{ t('lore.editor.words', { n: words }) }}</span>
      </span>
      <span class="lfi-open"><UiIcon name="pen-line" :size="13" />{{ t('lore.field.open') }}</span>
    </button>
    <LoreEditor
      v-if="editing"
      :value="modelValue || ''"
      :title="lbl"
      :subtitle="personName"
      :self-id="store.editingPerson?.id || ''"
      @save="onSave"
      @close="editing = false"
    />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { fieldLabel } from '../../lib/dataLabels'
import { loreExcerpt, loreWordCount } from '../../../../shared/lore'
import UiIcon from '../ui/UiIcon.js'
import LoreEditor from './LoreEditor.vue'

const props = defineProps({
  def: { type: Object, required: true },
  modelValue: { type: null, default: null },
  ariaLabel: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])
const store = useMainStore()
const { t } = useI18n()

const editing = ref(false)
const lbl = computed(() => props.ariaLabel || fieldLabel(props.def))
const openLabel = computed(() => t('lore.field.openLabel', { label: lbl.value }))
const personName = computed(() => store.editingPerson?.name || '')
const excerpt = computed(() => loreExcerpt(props.modelValue || '', 140))
const words = computed(() => loreWordCount(props.modelValue || ''))

function onSave(text) {
  emit('update:modelValue', text.trim() === '' ? null : text)
  editing.value = false
}
</script>

<style scoped>
.lfi-card {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: 1px solid var(--control-border);
  border-radius: 8px;
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.lfi-card:hover {
  border-color: var(--accent);
}
.lfi-empty .lfi-card {
  border-style: dashed;
}
.lfi-ic {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--accent-text);
  background: var(--adim);
}
.lfi-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.lfi-excerpt {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 12.5px;
  line-height: 1.45;
}
.lfi-empty .lfi-excerpt {
  color: var(--t2);
  font-style: italic;
}
.lfi-meta {
  margin-top: 2px;
  color: var(--t2);
  font-size: 11px;
}
.lfi-open {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--adim);
  color: var(--accent-text);
  font-size: 12px;
  font-weight: 600;
}
</style>
