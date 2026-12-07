<template>
  <template v-for="(tk, i) in tokens" :key="i">
    <template v-if="tk.t === 'text'">{{ tk.v }}</template>
    <strong v-else-if="tk.t === 'b'" class="di-b">{{ tk.v }}</strong>
    <kbd v-else-if="tk.t === 'kbd'" class="di-kbd">{{ tk.v }}</kbd>
    <button v-else type="button" class="di-link" @click="$emit('go', tk.to)">
      {{ tk.v || linkTitle(tk.to)
      }}<UiIcon class="di-link-arrow" name="arrow-up-right" :size="12" />
    </button>
  </template>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from '../../i18n'
import { parseInline } from './docsCatalog'
import UiIcon from '../ui/UiIcon.js'

// One docs string with its inline markup rendered as real elements (never
// v-html): **bold**, `Key` caps and [[topic#section|text]] cross-links.
const props = defineProps({ text: { type: String, default: '' } })
defineEmits(['go'])
const { t } = useI18n()
const tokens = computed(() => parseInline(props.text))

function linkTitle(to) {
  const [id, sec] = to.split('#')
  const title = t(`docs.topics.${id}.title`)
  return sec ? `${title} › ${t(`docs.topics.${id}.sections.${sec}.title`)}` : title
}
</script>

<style scoped>
.di-b {
  color: var(--t1);
  font-weight: 650;
}
.di-kbd {
  font-size: 0.86em;
  padding: 1px 6px;
  margin: 0 1px;
  vertical-align: 0.06em;
  white-space: nowrap;
}
.di-link {
  display: inline;
  padding: 0 1px;
  border: none;
  background: linear-gradient(currentColor, currentColor) 0 100% / 100% 1px no-repeat;
  color: var(--accent-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: background-size 0.3s var(--ease-out);
}
.di-link:hover {
  background-size: 100% 2px;
}
.di-link:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
  border-radius: 2px;
}
.di-link-arrow {
  display: inline-block;
  vertical-align: -0.05em;
  margin-left: 1px;
  transition: transform 0.3s var(--ease-spring);
}
.di-link:hover .di-link-arrow {
  transform: translate(2px, -2px);
}
</style>
