<template>
  <div class="ps" :class="{ 'is-open': opened, 'is-settled': settled }">
    <div class="ps-sheet">
      <!-- The letter itself (Chromium's built-in PDF viewer) -->
      <iframe
        v-if="url"
        class="ps-frame"
        :src="`${url}#view=FitH`"
        :title="title"
        @load="loaded = true"
      ></iframe>
      <!-- A letter folded in three, opening (transform + opacity only) -->
      <div v-if="!settled" class="ps-fold" aria-hidden="true">
        <span class="ps-panel ps-top"><span class="ps-lines"></span></span>
        <span class="ps-panel ps-mid">
          <span class="ps-heading">{{ title }}</span>
          <span class="ps-lines"></span>
        </span>
        <span class="ps-panel ps-bot"><span class="ps-lines"></span></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps({
  url: { type: String, default: null },
  title: { type: String, default: '' }
})

const opened = ref(false)
const settled = ref(false)
const loaded = ref(false)
let timer = 0

onMounted(() => {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    opened.value = true
    settled.value = true
    return
  }
  // Two frames so the folded state paints first, then the panels open.
  requestAnimationFrame(() => requestAnimationFrame(() => (opened.value = true)))
  timer = setTimeout(() => (settled.value = true), 1500)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.ps {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  padding: 18px;
  perspective: 1600px;
}
.ps-sheet {
  position: relative;
  width: min(100%, 880px);
  height: 100%;
  transform: translateY(14px) scale(0.94);
  transition: transform 0.9s var(--ease-out);
}
.ps.is-open .ps-sheet {
  transform: none;
}
.ps-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  border-radius: 4px;
  background: var(--media-paper);
  box-shadow: 0 24px 60px -24px rgba(0, 0, 0, 0.55);
  opacity: 0;
  transition: opacity 0.45s var(--ease-out) 0.95s;
}
.ps.is-open .ps-frame {
  opacity: 1;
}

/* ── the folded letter ── */
.ps-fold {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: 1fr 1fr 1fr;
  transform-style: preserve-3d;
  transition: opacity 0.4s var(--ease-out) 1s;
}
.ps.is-open .ps-fold {
  opacity: 0;
}
.ps-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 26px 34px;
  background: var(--media-paper);
  backface-visibility: hidden;
  box-shadow: inset 0 0 40px -18px var(--media-paper-shade);
  transition: transform 0.75s cubic-bezier(0.3, 0.7, 0.2, 1);
}
/* the creases: a soft shade along each fold line */
.ps-top {
  transform-origin: 50% 100%;
  transform: rotateX(-178deg);
  border-radius: 4px 4px 0 0;
  background: linear-gradient(to bottom, var(--media-paper) 70%, var(--media-paper-shade));
  transition-delay: 0.38s;
}
.ps-mid {
  z-index: 1;
}
.ps-bot {
  transform-origin: 50% 0%;
  transform: rotateX(178deg);
  border-radius: 0 0 4px 4px;
  background: linear-gradient(to top, var(--media-paper) 70%, var(--media-paper-shade));
  transition-delay: 0.06s;
}
.ps.is-open .ps-top,
.ps.is-open .ps-bot {
  transform: rotateX(0deg);
}
.ps-heading {
  font-weight: 800;
  font-size: var(--fs-lg);
  color: var(--media-ink);
  opacity: 0.85;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ps-lines {
  display: block;
  height: 54px;
  background: repeating-linear-gradient(
    to bottom,
    transparent 0 11px,
    color-mix(in srgb, var(--media-ink) 18%, transparent) 11px 13px
  );
  opacity: 0.8;
}
</style>
