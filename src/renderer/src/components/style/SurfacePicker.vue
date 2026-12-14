<template>
  <div class="sfp">
    <!-- The material the view is drawn on: the theme's own ground, or one of
         the painted surfaces (lib/surfaces), each shown by its real tile and
         frame corner. Shared by the Graph and Timeline style sheets. -->
    <p class="st-note">{{ t('styleStudio.surface.intro') }}</p>
    <div
      class="sfp-grid"
      role="group"
      data-skey="backdrop"
      :aria-label="t('styleStudio.surface.pickLabel')"
    >
      <button
        type="button"
        class="sfp-card"
        :class="{ on: current === THEME_SURFACE }"
        :aria-pressed="current === THEME_SURFACE"
        :style="{ '--i': 0 }"
        @click="pick(THEME_SURFACE)"
      >
        <span class="sfp-swatch sfp-swatch-theme" aria-hidden="true">
          <UiIcon name="sun-moon" :size="18" />
        </span>
        <span class="sfp-text">
          <span class="sfp-name">{{ t('styleStudio.surface.themeDefault') }}</span>
          <span class="sfp-tag">{{ t('styleStudio.surface.themeDefaultHint') }}</span>
        </span>
      </button>
      <button
        v-for="(s, i) in cards"
        :key="s.id"
        type="button"
        class="sfp-card"
        :class="{ on: current === s.id }"
        :aria-pressed="current === s.id"
        :style="{ '--i': i + 1 }"
        @click="pick(s.id)"
      >
        <span class="sfp-swatch" :style="s.swatch" aria-hidden="true">
          <span v-if="s.frame" class="sfp-frame" :style="s.frame"></span>
          <span class="sfp-badge" :style="s.badge"><UiIcon :name="s.icon" :size="13" /></span>
        </span>
        <span class="sfp-text">
          <span class="sfp-name">{{ t(`styleStudio.surface.materials.${s.id}.name`) }}</span>
          <span class="sfp-tag">{{ t(`styleStudio.surface.materials.${s.id}.tagline`) }}</span>
        </span>
      </button>
    </div>
    <section class="st-section">
      <StSlider
        skey="backdropGrain"
        :label="t('styleStudio.surface.texture')"
        :model-value="grain"
        :min="0"
        :max="1"
        :step="0.05"
        :format="pct"
        :disabled="!on"
        @update:model-value="emit('set', 'backdropGrain', $event)"
      />
      <StSlider
        skey="backdropRelief"
        :label="t('styleStudio.surface.carving')"
        :model-value="relief"
        :min="0"
        :max="1"
        :step="0.05"
        :format="pct"
        :disabled="!on || performance"
        @update:model-value="emit('set', 'backdropRelief', $event)"
      />
      <StSwitch
        skey="backdropFrame"
        :label="t('styleStudio.surface.frame')"
        :hint="t('styleStudio.surface.frameHint')"
        :model-value="settings.backdropFrame !== false"
        :disabled="!on || !hasFrame"
        @update:model-value="emit('set', 'backdropFrame', $event)"
      />
    </section>
    <p v-if="on && performance" class="st-callout">
      <span><UiIcon name="zap" :size="14" />{{ t('styleStudio.surface.perfNote') }}</span>
    </p>
    <p v-else-if="on" class="st-hint">
      <UiIcon name="info" :size="13" />{{ t('styleStudio.surface.carvingHint') }}
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import StSlider from './StSlider.vue'
import StSwitch from './StSwitch.vue'
import { SURFACES, THEME_SURFACE, surfaceVariant } from '../../lib/surfaces/index'
import { sanitizeBackdrop, unit } from '../../lib/surfaces/backdropMath'
import { surfaceThumbUrls } from '../../lib/surfaces/tiles'

const props = defineProps({
  /** The view's settings object (graphSettings / timelineSettings). */
  settings: { type: Object, required: true }
})
// set(key, value) — the sheet writes it (persistSetting batching, presets → custom).
const emit = defineEmits(['set'])

const store = useMainStore()
const { t } = useI18n()
const pct = (v) => Math.round(v * 100) + '%'

const current = computed(() => sanitizeBackdrop(props.settings.backdrop))
const on = computed(() => current.value !== THEME_SURFACE)
const grain = computed(() => unit(props.settings.backdropGrain, 1))
const relief = computed(() => unit(props.settings.backdropRelief, 0))
const hasFrame = computed(() => !!SURFACES.find((s) => s.id === current.value)?.frame)
// Carving is a per-frame filter pass: the app's performance mode turns it off.
const performance = computed(() => store.graphSettings.renderQuality === 'performance')
const variant = computed(() => surfaceVariant(store.isLightTheme))

// Thumbnails: the real tile (and frame) of each surface, painted at picker size
// in the background worker, lowest priority.
const thumbs = reactive({})
function loadThumbs() {
  const v = variant.value
  for (const s of SURFACES) {
    const key = `${s.id}|${v}`
    if (thumbs[key]) continue
    thumbs[key] = { tile: null, frame: null }
    surfaceThumbUrls(s.id, v).then((r) => (thumbs[key] = r))
  }
}
onMounted(loadThumbs)
watch(variant, loadThumbs)

const cards = computed(() =>
  SURFACES.map((s) => {
    const v = variant.value
    const tone = s.tones[v]
    const th = thumbs[`${s.id}|${v}`] || {}
    return {
      id: s.id,
      icon: s.icon,
      swatch: {
        backgroundColor: tone.base,
        backgroundImage: th.tile ? `url("${th.tile}")` : 'none',
        '--sfp-ink': tone.ink
      },
      badge: { color: tone.ink },
      frame:
        s.frame && th.frame
          ? {
              borderImageSource: `url("${th.frame}")`,
              borderImageSlice: `${(s.frame.slice * 100).toFixed(2)}%`
            }
          : null
    }
  })
)

function pick(id) {
  emit('set', 'backdrop', id)
}
</script>

<style scoped>
.sfp {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sfp-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.sfp-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 5px 5px 7px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  animation: st-pop-in 0.42s var(--ease-out) backwards;
  animation-delay: calc(var(--i) * 0.032s);
  transition:
    transform 0.24s var(--ease-spring),
    border-color var(--dur) ease,
    box-shadow var(--dur) ease;
}
.sfp-card:hover {
  transform: translateY(-3px);
  border-color: var(--border-strong);
}
.sfp-card.on {
  color: var(--t1);
  border-color: var(--accent);
  box-shadow:
    0 0 0 1px var(--accent),
    0 8px 22px rgba(var(--accent-rgb), 0.22);
}
.sfp-swatch {
  position: relative;
  display: block;
  height: 58px;
  border-radius: calc(var(--r-md) - 3px);
  overflow: hidden;
  background-size: 176px 176px;
  background-repeat: repeat;
  box-shadow: inset 0 0 0 1px var(--border);
}
.sfp-swatch-theme {
  display: grid;
  place-items: center;
  color: var(--t2);
  background:
    radial-gradient(110% 120% at 15% 0%, rgba(var(--accent-rgb), 0.16), transparent 60%), var(--bg);
}
/* the surface's frame, at picker scale: its real corner and edges */
.sfp-frame {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border-style: solid;
  border-color: transparent;
  border-width: 11px;
  border-image-repeat: round;
}
.sfp-badge {
  position: absolute;
  right: 6px;
  bottom: 5px;
  display: grid;
  place-items: center;
  opacity: 0.72;
  transition: transform 0.4s var(--ease-spring);
}
.sfp-card:hover .sfp-badge,
.sfp-card.on .sfp-badge {
  transform: rotate(-12deg) scale(1.12);
}
.sfp-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 0 3px;
  min-width: 0;
}
.sfp-name {
  font-size: 12px;
  font-weight: 700;
}
.sfp-tag {
  font-size: 11px;
  line-height: 1.3;
  color: var(--t3);
}
</style>
