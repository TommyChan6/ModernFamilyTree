<template>
  <div class="rv-avatar" :style="{ background }">
    <img
      v-if="src"
      class="rv-avatar-img"
      :src="src"
      alt=""
      width="32"
      height="32"
      decoding="async"
      draggable="false"
    />
    <svg v-else class="rv-avatar-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path :d="PERSON_ICON_PATH" transform="translate(-5.28 -2.16) scale(1.44)" />
    </svg>
  </div>
</template>

<script setup>
// A 32px row avatar. Photos come from the shared thumbnail cache (downscaled
// once, decoded off the main thread, requests drained in idle time) instead of
// the full-size image — during a fling the gender ground + person glyph stand
// in until the scroll settles.
import { computed } from 'vue'
import { useThumbnail } from '../people/useThumbnail.js'
import { PERSON_ICON_PATH, useRelDisplay } from './relDisplay.js'

const props = defineProps({
  person: { type: Object, default: null }
})

const { avatarGradient } = useRelDisplay()
const background = computed(() => avatarGradient(props.person?.gender, props.person?.id))
// 64 = 2× the 32px avatar for HiDPI.
const { src } = useThumbnail(() => props.person?.primary_image || '', 64)
</script>

<style scoped>
.rv-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  flex-shrink: 0;
  overflow: hidden;
  transition: transform 0.22s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.rv-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.rv-avatar-icon {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
  fill: rgba(255, 255, 255, 0.92);
}
:root[data-theme='ink'] .rv-avatar {
  box-shadow:
    0 0 0 2px var(--surface),
    0 0 0 3px rgba(48, 36, 20, 0.18);
}
:root[data-theme='ink'] .rv-avatar-icon {
  fill: rgba(251, 244, 230, 0.88);
}
</style>
