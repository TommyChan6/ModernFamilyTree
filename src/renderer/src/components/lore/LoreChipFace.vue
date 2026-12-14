<template>
  <!-- What a lore chip shows: avatar / glyph + its text. --><span
    v-if="target.kind === 'person'"
    class="lore-chip-av"
    aria-hidden="true"
    ><img v-if="avatarUrl" :src="avatarUrl" alt="" draggable="false" /><template v-else>{{
      initialsOf(record?.name)
    }}</template></span
  ><span v-else class="lore-chip-ic" aria-hidden="true"
    ><UiIcon :name="glyph" :size="11" :stroke="2.2" /></span
  ><span class="lore-chip-tx">{{ text }}</span>
</template>

<script setup>
import { computed } from 'vue'
import { api } from '../../api'
import { initialsOf } from '../profile/profileFormat'
import UiIcon from '../ui/UiIcon.js'

const props = defineProps({
  target: { type: Object, required: true },
  record: { type: Object, default: null },
  text: { type: String, default: '' },
  glyph: { type: String, default: 'diamond' }
})

const avatarUrl = computed(() => {
  const img = props.target.kind === 'person' ? props.record?.primary_image : null
  return img ? api.getImageUrl(img) || '' : ''
})
</script>
