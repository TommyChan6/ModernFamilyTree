<template>
  <div class="as" :class="{ 'is-playing': player.playing.value }">
    <div class="as-glow" aria-hidden="true"></div>
    <div v-if="player.error.value" class="as-error">
      <UiIcon :name="player.error.value === 'missing' ? 'file-x' : 'triangle-alert'" :size="22" />
      <span>{{
        player.error.value === 'missing' ? t('media.missingText') : t('media.cantPlay')
      }}</span>
    </div>
    <div
      ref="waveBox"
      class="as-wave"
      role="slider"
      tabindex="0"
      :aria-label="t('media.position')"
      aria-valuemin="0"
      :aria-valuemax="Math.round(player.duration.value || 0)"
      :aria-valuenow="player.second.value"
      :aria-valuetext="`${formatDuration(player.second.value)} / ${formatDuration(player.duration.value)}`"
      @pointerdown="onScrub"
      @keydown="onWaveKey"
    >
      <canvas ref="baseCanvas" class="as-c" aria-hidden="true"></canvas>
      <canvas ref="fillCanvas" class="as-c as-fill" aria-hidden="true"></canvas>
    </div>
    <div class="as-bar">
      <button
        type="button"
        class="as-play"
        :aria-label="player.playing.value ? t('media.pause') : t('media.play')"
        :aria-pressed="player.playing.value"
        :title="player.playing.value ? t('media.pause') : t('media.play')"
        :disabled="player.error.value === 'missing'"
        @click="player.toggle()"
      >
        <span v-if="player.loading.value" class="spinner as-spin"></span>
        <UiIcon v-else :name="player.playing.value ? 'pause' : 'play'" :size="22" />
      </button>
      <span class="as-time">
        <b>{{ formatDuration(player.second.value) }}</b>
        <span>/ {{ formatDuration(player.duration.value) }}</span>
      </span>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import { formatDuration } from '../../../../shared/media'
import { cssColor, paintWaveform, placeholderPeaks, seedOf } from './waveform'
import { useAudioPlayer } from './useAudioPlayer'

const props = defineProps({ item: { type: Object, required: true } })
const store = useMainStore()
const { t } = useI18n()

const waveBox = ref(null)
const baseCanvas = ref(null)
const fillCanvas = ref(null)
const player = useAudioPlayer(() => props.item.file || null, {
  fill: fillCanvas,
  duration: () => props.item.duration
})

function paint() {
  if (!baseCanvas.value || !fillCanvas.value) return
  const seed = seedOf(props.item.id)
  const peaks = props.item.peaks?.length ? props.item.peaks : placeholderPeaks(seed, 72)
  const host = waveBox.value
  paintWaveform(baseCanvas.value, peaks, {
    fill: cssColor(host, '--t3'),
    stroke: cssColor(host, '--t2'),
    seed,
    n: 96
  })
  paintWaveform(fillCanvas.value, peaks, {
    fill: cssColor(host, '--accent'),
    stroke: cssColor(host, '--accent-text'),
    seed,
    n: 96,
    strong: true
  })
  player.paint()
}

let ro = null
onMounted(() => {
  paint()
  ro = new ResizeObserver(() => paint())
  if (waveBox.value) ro.observe(waveBox.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(
  () => [props.item.peaks, store.theme, store.accent],
  () => requestAnimationFrame(paint)
)

// Click / drag on the waveform to move through the recording.
function onScrub(e) {
  const box = waveBox.value
  if (!box) return
  const at = (ev) => {
    const r = box.getBoundingClientRect()
    return Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width)))
  }
  player.seekFraction(at(e))
  box.setPointerCapture?.(e.pointerId)
  const move = (ev) => player.seekFraction(at(ev))
  const up = () => {
    box.removeEventListener('pointermove', move)
    box.removeEventListener('pointerup', up)
    box.removeEventListener('pointercancel', up)
  }
  box.addEventListener('pointermove', move)
  box.addEventListener('pointerup', up)
  box.addEventListener('pointercancel', up)
}

function onWaveKey(e) {
  if (e.key === 'Home') {
    e.preventDefault()
    player.seekFraction(0)
  } else if (e.key === 'End') {
    e.preventDefault()
    player.seekFraction(1)
  }
}

defineExpose({
  toggle: () => player.toggle(),
  nudge: (dir, big) => player.nudge(dir, big)
})
</script>

<style scoped>
.as {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
  width: 100%;
  height: 100%;
  padding: 28px 32px 22px;
}
.as-glow {
  position: absolute;
  inset: 10% 6%;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgba(var(--accent-rgb), 0.3),
    rgba(var(--accent-rgb), 0) 75%
  );
  opacity: 0.25;
  transform: scale(0.9);
  transition:
    opacity var(--dur-slow) var(--ease-out),
    transform var(--dur-slow) var(--ease-out);
  pointer-events: none;
}
.as.is-playing .as-glow {
  opacity: 0.8;
  transform: scale(1);
  animation: as-breathe 3.6s ease-in-out infinite;
}
@keyframes as-breathe {
  50% {
    opacity: 1;
    transform: scale(1.06);
  }
}
.as-wave {
  position: relative;
  height: 150px;
  cursor: pointer;
  border-radius: var(--r-md);
  touch-action: none;
}
.as-wave:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 4px;
}
.as-c {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.as-fill {
  clip-path: inset(0 100% 0 0);
}
.as-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
}
.as-play {
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  background: var(--accent-strong);
  color: var(--on-accent);
  box-shadow: 0 10px 24px -10px rgba(var(--accent-rgb), 0.8);
  cursor: pointer;
  transition: transform var(--dur) var(--ease-spring);
}
.as-play:hover:not(:disabled) {
  transform: scale(1.07);
}
.as-play:disabled {
  opacity: 0.5;
  cursor: default;
}
.as-spin {
  width: 18px;
  height: 18px;
}
.as-time {
  display: inline-flex;
  gap: 6px;
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-lg);
  color: var(--t2);
}
.as-time b {
  color: var(--t1);
  font-weight: 700;
}
.as-error {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--t2);
  font-size: var(--fs-sm);
}
@media (prefers-reduced-motion: reduce) {
  .as.is-playing .as-glow {
    animation: none;
  }
}
</style>
