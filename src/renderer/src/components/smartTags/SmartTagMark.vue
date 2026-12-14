<template>
  <!-- The small wand a smart tag wears on every chip. Tooltip = the rule in
       words; `editable` makes it a button that opens the rule editor. -->
  <button
    v-if="editable && !store.readOnly"
    type="button"
    class="smart-mark is-btn"
    :title="title"
    :aria-label="t('smartTags.editRuleOf', { name: defaultNameLabel(tag.label) })"
    @click.stop="store.openSmartTagEditor(tag.id)"
  >
    <UiIcon name="wand-sparkles" :size="size" />
  </button>
  <span v-else class="smart-mark" role="img" :title="title" :aria-label="title">
    <UiIcon name="wand-sparkles" :size="size" />
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { defaultNameLabel } from '../../lib/dataLabels'
import UiIcon from '../ui/UiIcon.js'
import { smartTagTitle } from './ruleWords.js'

const props = defineProps({
  tag: { type: Object, required: true },
  size: { type: Number, default: 12 },
  editable: { type: Boolean, default: false }
})
const store = useMainStore()
const { t, locale } = useI18n()
const title = computed(() => {
  void locale.value
  return smartTagTitle(props.tag, store)
})
</script>

<style scoped>
.smart-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--accent-text);
  opacity: 0.85;
}
.smart-mark.is-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.smart-mark.is-btn:hover {
  opacity: 1;
  background: var(--hover);
}
</style>

<style>
/* One soft light sweep across a smart tag's chip after its rule is saved
   (store.tagShimmer). Animations sit above normal declarations in the
   cascade, so this paints over any chip's own background. */
.smart-shimmer {
  animation: kith-smart-shimmer 1.1s var(--ease-out) 1;
}
@keyframes kith-smart-shimmer {
  from {
    background-image: linear-gradient(
      105deg,
      transparent 35%,
      rgba(var(--accent-rgb), 0.28) 50%,
      transparent 65%
    );
    background-size: 260% 100%;
    background-position: 130% 0;
    box-shadow: 0 0 0 0 rgba(var(--accent-rgb), 0.35);
  }
  to {
    background-image: linear-gradient(
      105deg,
      transparent 35%,
      rgba(var(--accent-rgb), 0.28) 50%,
      transparent 65%
    );
    background-size: 260% 100%;
    background-position: -30% 0;
    box-shadow: 0 0 0 6px rgba(var(--accent-rgb), 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .smart-shimmer {
    animation: none;
  }
}
</style>
