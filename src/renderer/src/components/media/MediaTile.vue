<template>
  <div
    class="mt"
    :class="[
      `mt-${item.kind}`,
      {
        'is-playing': player.playing.value,
        'is-missing': unavailable,
        'is-new': fresh
      }
    ]"
    :style="{ '--i': index }"
  >
    <button
      type="button"
      class="mt-open"
      :aria-label="t('media.openNamed', { title: displayTitle })"
      @click="emit('open', item.id)"
    >
      <!-- ── The visual ── -->
      <span class="mt-visual" aria-hidden="true">
        <template v-if="item.kind === 'audio'">
          <span class="mt-glow"></span>
          <span ref="waveBox" class="mt-wave">
            <canvas ref="baseCanvas" class="mt-wave-c" aria-hidden="true"></canvas>
            <canvas ref="fillCanvas" class="mt-wave-c mt-wave-fill" aria-hidden="true"></canvas>
          </span>
        </template>
        <template v-else-if="item.kind === 'video'">
          <img v-if="item.poster" class="mt-poster" :src="item.poster" alt="" />
          <span v-else class="mt-film">
            <UiIcon name="film" :size="30" :stroke="1.4" />
          </span>
          <span class="mt-video-play"><UiIcon name="play" :size="18" /></span>
        </template>
        <template v-else>
          <span class="mt-paper">
            <span class="mt-paper-fold"></span>
            <span class="mt-paper-title">{{ displayTitle }}</span>
            <span v-for="n in 5" :key="n" class="mt-paper-line" :style="{ '--w': lineW(n) }"></span>
          </span>
        </template>
        <span v-if="unavailable" class="mt-missing">
          <UiIcon name="file-x" :size="14" />
          {{ store.readOnly ? t('media.notShared') : t('media.missing') }}
        </span>
      </span>

      <!-- ── The caption ── -->
      <span class="mt-cap">
        <span class="mt-kind">
          <UiIcon :name="KIND_ICONS[item.kind]" :size="12" />
          {{ t(`media.kinds.${item.kind}`) }}
        </span>
        <span class="mt-title">{{ displayTitle }}</span>
        <span class="mt-sub">{{ subline }}</span>
      </span>
    </button>

    <button
      v-if="item.kind === 'audio' && !unavailable"
      type="button"
      class="mt-play"
      :aria-label="player.playing.value ? t('media.pause') : t('media.play')"
      :aria-pressed="player.playing.value"
      :title="player.playing.value ? t('media.pause') : t('media.play')"
      @click="player.toggle()"
    >
      <span v-if="player.loading.value" class="spinner mt-spin"></span>
      <UiIcon v-else :name="player.playing.value ? 'pause' : 'play'" :size="15" />
    </button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import { formatDuration } from '../../../../shared/media'
import { cssColor, paintWaveform, placeholderPeaks, seedOf } from './waveform'
import { useAudioPlayer } from './useAudioPlayer'
import { needsProbe, probeMedia } from './mediaProbe'
import { KIND_ICONS, mediaYear, pagesLabel } from './mediaUi'

const props = defineProps({
  item: { type: Object, required: true },
  index: { type: Number, default: 0 }
})
const emit = defineEmits(['open'])
const store = useMainStore()
const { t } = useI18n()

const waveBox = ref(null)
const baseCanvas = ref(null)
const fillCanvas = ref(null)

const player = useAudioPlayer(() => props.item.file || null, {
  fill: fillCanvas,
  duration: () => props.item.duration
})

const unavailable = computed(
  () => !props.item.file || store.readOnly || player.error.value === 'missing'
)
const displayTitle = computed(() => props.item.title || props.item.name || t('media.untitled'))
const fresh = computed(
  () => store.mediaArrival?.id === props.item.id && performance.now() - store.mediaArrival.at < 4000
)

const subline = computed(() => {
  const m = props.item
  const parts = []
  if (m.kind === 'pdf') {
    if (m.pages) parts.push(pagesLabel(t, m.pages))
  } else if (m.duration) {
    parts.push(
      player.playing.value || player.second.value
        ? `${formatDuration(player.second.value)} / ${formatDuration(m.duration)}`
        : formatDuration(m.duration)
    )
  }
  const y = mediaYear(m)
  if (y) parts.push(y)
  return parts.join(' · ') || t(`media.kinds.${m.kind}`)
})

// A PDF tile's ruled lines, fixed per record.
const seed = computed(() => seedOf(props.item.id))
function lineW(n) {
  const s = (seed.value >> (n * 3)) & 7
  return `${n === 5 ? 38 + s * 4 : 72 + s * 3}%`
}

// ── Waveform painting (static; the fill canvas is revealed by clip-path) ──
function paint() {
  if (props.item.kind !== 'audio' || !baseCanvas.value || !fillCanvas.value) return
  const peaks = props.item.peaks?.length ? props.item.peaks : placeholderPeaks(seed.value)
  const host = waveBox.value
  paintWaveform(baseCanvas.value, peaks, {
    fill: cssColor(host, '--t3'),
    stroke: cssColor(host, '--t2'),
    seed: seed.value,
    n: 56
  })
  paintWaveform(fillCanvas.value, peaks, {
    fill: cssColor(host, '--accent'),
    stroke: cssColor(host, '--accent-text'),
    seed: seed.value,
    n: 56,
    strong: true
  })
  player.paint()
}

let ro = null
onMounted(() => {
  paint()
  if (props.item.kind === 'audio' && waveBox.value) {
    ro = new ResizeObserver(() => paint())
    ro.observe(waveBox.value)
  }
  maybeProbe()
})
onBeforeUnmount(() => ro?.disconnect())
watch(
  () => [props.item.peaks, store.theme, store.accent],
  () => requestAnimationFrame(paint)
)

// ── Measure once (duration, waveform, poster, pages) ──
function maybeProbe() {
  const m = props.item
  if (store.readOnly || !needsProbe(m)) return
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200))
  idle(async () => {
    const probe = await probeMedia(m)
    if (probe) store.probeMedia(m.id, probe)
  })
}
</script>

<style scoped>
.mt {
  position: relative;
  flex: 0 0 auto;
  width: 214px;
  scroll-snap-align: start;
  animation: mt-rise 0.5s var(--ease-out) calc(0.3s + var(--i, 0) * 0.06s) backwards;
}
.mt.is-new {
  animation: mt-arrive 0.7s var(--ease-spring) backwards;
}
@keyframes mt-rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
@keyframes mt-arrive {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.9);
  }
}
.mt-open {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  overflow: hidden;
  background: var(--elevated);
  color: var(--t1);
  text-align: left;
  cursor: pointer;
  transition:
    transform var(--dur) var(--ease-out),
    border-color var(--dur) var(--ease-out),
    box-shadow var(--dur) var(--ease-out);
}
.mt-open:hover,
.mt-open:focus-visible {
  transform: translateY(-4px);
  border-color: color-mix(in srgb, var(--pa, var(--accent)) 50%, var(--border));
  box-shadow: 0 14px 30px -14px color-mix(in srgb, var(--pa, var(--accent)) 55%, transparent);
}

/* ── visual area ── */
.mt-visual {
  position: relative;
  display: block;
  height: 112px;
  overflow: hidden;
  background: color-mix(in srgb, var(--surface) 70%, var(--bg));
}
.mt-wave {
  position: absolute;
  inset: 22px 16px 22px 54px;
}
.mt-wave-c {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.mt-wave-fill {
  clip-path: inset(0 100% 0 0);
}
/* the breathing glow behind a playing recording */
.mt-glow {
  position: absolute;
  inset: 8px 0 8px 40px;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgba(var(--accent-rgb), 0.38),
    rgba(var(--accent-rgb), 0) 72%
  );
  opacity: 0;
  transform: scale(0.85);
  transition:
    opacity var(--dur-slow) var(--ease-out),
    transform var(--dur-slow) var(--ease-out);
  pointer-events: none;
}
.mt.is-playing .mt-glow {
  opacity: 0.7;
  transform: scale(1);
  animation: mt-breathe 3.4s ease-in-out infinite;
}
@keyframes mt-breathe {
  50% {
    opacity: 1;
    transform: scale(1.08);
  }
}

.mt-poster {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.5s var(--ease-out);
}
.mt-open:hover .mt-poster {
  transform: scale(1.06);
}
.mt-film {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--t3);
}
.mt-video-play {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 40px;
  height: 40px;
  margin: -20px 0 0 -20px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, var(--bg) 55%, transparent);
  color: var(--t1);
  border: 1px solid var(--border-strong);
  transition: transform var(--dur) var(--ease-spring);
}
.mt-open:hover .mt-video-play {
  transform: scale(1.12);
}

/* a letter on the desk */
.mt-paper {
  position: absolute;
  left: 50%;
  top: 14px;
  bottom: -14px;
  width: 116px;
  margin-left: -58px;
  padding: 12px 12px 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--media-paper);
  border-radius: 3px 3px 0 0;
  box-shadow: 0 6px 18px -8px rgba(0, 0, 0, 0.45);
  transform: rotate(-2.5deg);
  transition: transform var(--dur-slow) var(--ease-spring);
}
.mt-open:hover .mt-paper {
  transform: rotate(0deg) translateY(-4px);
}
.mt-paper-fold {
  position: absolute;
  top: 0;
  right: 0;
  width: 16px;
  height: 16px;
  background: linear-gradient(225deg, var(--media-desk) 50%, var(--media-paper-shade) 50%);
}
.mt-paper-title {
  font-size: 11px;
  font-weight: 800;
  line-height: 1.1;
  color: var(--media-ink);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  padding-right: 8px;
}
.mt-paper-line {
  display: block;
  height: 2px;
  width: var(--w);
  border-radius: 2px;
  background: var(--media-ink);
  opacity: 0.22;
}

.mt-missing {
  position: absolute;
  left: 8px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--r-pill);
  background: color-mix(in srgb, var(--bg) 80%, transparent);
  color: var(--t2);
  font-size: var(--fs-xs);
  font-weight: 600;
}

/* ── caption ── */
.mt-cap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 9px 12px 11px;
  min-width: 0;
}
.mt-kind {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--t3);
}
.mt-title {
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mt-sub {
  font-size: var(--fs-xs);
  color: var(--t2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── the round play button on a recording ── */
.mt-play {
  position: absolute;
  left: 12px;
  top: 37px;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: none;
  background: var(--accent-strong);
  color: var(--on-accent);
  box-shadow: 0 6px 16px -6px rgba(var(--accent-rgb), 0.7);
  cursor: pointer;
  transition: transform var(--dur) var(--ease-spring);
}
.mt-play:hover {
  transform: scale(1.1);
}
.mt-play:active {
  transform: scale(0.94);
}
.mt-spin {
  width: 14px;
  height: 14px;
}

@media (prefers-reduced-motion: reduce) {
  .mt,
  .mt.is-new {
    animation: none;
  }
  .mt.is-playing .mt-glow {
    animation: none;
  }
}
</style>
