<template>
  <!-- The action wheel's chrome for one view: the wheel itself (hold W / Tab),
       the commit burst, the live-mode HUD chip and the feedback flash. Several
       roots on purpose: each one is positioned in the host's stage, so the host's
       z-order (wheel 20 · burst 19 · HUD/flash 8) holds. -->
  <Transition name="wheelfade">
    <ActionWheel
      v-if="wheel.state.open"
      :slots="slots"
      :x="wheel.state.pos.x"
      :y="wheel.state.pos.y"
      :active-id="activeId"
      @update:highlight="onHighlight"
      @pick="onPick"
      @cancel="onCancel"
    />
  </Transition>
  <!-- selection burst: rings blooming out from where the wheel just was -->
  <div
    v-if="wheel.state.burst"
    :key="wheel.state.burst.key"
    class="wheel-burst"
    :style="{
      left: wheel.state.burst.x + 'px',
      top: wheel.state.burst.y + 'px',
      '--mc': wheel.state.burst.color
    }"
    aria-hidden="true"
  ></div>

  <!-- Mode HUD: which edit mode is live, its next step, and the exits -->
  <Transition name="whud">
    <div
      v-if="hud && mode"
      :key="mode.id"
      class="wheel-hud"
      role="status"
      :style="{ '--mc': mode.color || 'var(--accent)' }"
      @pointerdown.stop
      @click.stop
    >
      <span class="wheel-hud-badge">
        <span class="wheel-hud-ring"></span>
        <UiIcon class="wheel-hud-ic" :name="mode.icon" :size="16" />
      </span>
      <div class="wheel-hud-text">
        <div class="wheel-hud-label">{{ mode.label }}</div>
        <div class="wheel-hud-hint">{{ hint ?? mode.hint }}</div>
      </div>
      <button
        v-if="gear"
        class="wheel-hud-btn"
        :title="t('graph.hud.customize')"
        :aria-label="t('graph.hud.customize')"
        @click="emit('config')"
      >
        <UiIcon name="settings" :size="14" />
      </button>
      <button
        class="wheel-hud-btn"
        :title="t('graph.hud.exit')"
        :aria-label="t('graph.hud.exitAria')"
        @click="emit('exit')"
      >
        <UiIcon name="x" :size="14" />
      </button>
    </div>
  </Transition>
  <Transition name="wflash">
    <div v-if="wheel.state.flash" :key="wheel.state.flash.key" class="wheel-flash" role="status">
      <UiIcon class="wheel-flash-ic" :name="wheel.state.flash.icon" :size="14" />{{
        wheel.state.flash.text
      }}
    </div>
  </Transition>
</template>

<script setup>
// Positions follow two custom properties the host may set on its stage:
// --wheel-hud-bottom (HUD chip, default 86px — above the graph's bottom bar)
// and --wheel-flash-bottom (default 50px above the HUD).
import ActionWheel from './ActionWheel.vue'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'

const props = defineProps({
  /** The useActionWheel() return value. */
  wheel: { type: Object, required: true },
  /** The view's 8 resolved slots. */
  slots: { type: Array, required: true },
  /** The running mode's id (lit on the wheel). */
  activeId: { type: String, default: null },
  /** The running mode (resolved slot) for the HUD, or null. */
  mode: { type: Object, default: null },
  /** HUD hint override (the mode's next step); null → the mode's own hint. */
  hint: { type: String, default: null },
  /** Draw the HUD chip (the timeline has its own tool HUD). */
  hud: { type: Boolean, default: true },
  /** Show the customize cog on the HUD. */
  gear: { type: Boolean, default: true }
})
const emit = defineEmits(['exit', 'config'])
const { t } = useI18n()

function onHighlight(i) {
  props.wheel.setHighlight(i)
}
function onPick(i) {
  props.wheel.commitWheel(i)
}
function onCancel() {
  props.wheel.cancelWheel()
}
</script>

<style scoped>
/* Commit burst: a mode-coloured ring blooming out of the wheel's last position,
   chased by a softer second ring. */
.wheel-burst {
  --mc: var(--accent);
  position: absolute;
  z-index: 19;
  width: 250px;
  height: 250px;
  margin: -125px 0 0 -125px;
  border-radius: 50%;
  border: 2px solid var(--mc);
  box-shadow: 0 0 24px color-mix(in srgb, var(--mc) 45%, transparent);
  pointer-events: none;
  animation: wheel-burst 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.wheel-burst::after {
  content: '';
  position: absolute;
  inset: 30%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--mc) 40%, transparent),
    transparent 70%
  );
  animation: wheel-burst-core 0.42s ease-out forwards;
}
@keyframes wheel-burst {
  from {
    transform: scale(0.28);
    opacity: 0.95;
  }
  to {
    transform: scale(1.05);
    opacity: 0;
  }
}
@keyframes wheel-burst-core {
  from {
    transform: scale(0.4);
    opacity: 1;
  }
  to {
    transform: scale(1.6);
    opacity: 0;
  }
}

/* Mode HUD: the floating chip naming the live edit mode. */
.wheel-hud {
  --mc: var(--accent);
  position: absolute;
  left: 50%;
  bottom: var(--wheel-hud-bottom, 86px);
  transform: translateX(-50%);
  z-index: 8;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 9px 7px 8px;
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid color-mix(in srgb, var(--mc) 35%, var(--border));
  border-radius: 999px;
  box-shadow:
    0 8px 28px rgba(0, 0, 0, 0.26),
    0 0 18px color-mix(in srgb, var(--mc) 16%, transparent);
}
.wheel-hud-badge {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--mc) 16%, transparent);
  flex-shrink: 0;
}
.wheel-hud-ic {
  color: var(--mc);
}
/* A comet orbiting the badge — "this mode is live". */
.wheel-hud-ring {
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  background: conic-gradient(
    from 0deg,
    transparent 0 68%,
    color-mix(in srgb, var(--mc) 90%, transparent) 90%,
    transparent 100%
  );
  -webkit-mask: radial-gradient(
    farthest-side,
    transparent calc(100% - 2.5px),
    #000 calc(100% - 2px)
  );
  mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px));
  animation: hud-orbit 2.4s linear infinite;
}
@keyframes hud-orbit {
  to {
    transform: rotate(360deg);
  }
}
.wheel-hud-text {
  min-width: 0;
  padding-right: 2px;
}
.wheel-hud-label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
}
.wheel-hud-hint {
  font-size: 11px;
  color: var(--t3);
  white-space: nowrap;
  max-width: 340px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wheel-hud-btn {
  width: var(--ctl-xs);
  height: var(--ctl-xs);
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background 0.12s,
    color 0.12s,
    transform 0.18s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.wheel-hud-btn:hover {
  background: var(--hover);
  color: var(--t1);
  transform: scale(1.08);
}
.whud-enter-active {
  transition:
    opacity 0.24s ease,
    transform 0.38s cubic-bezier(0.22, 1.3, 0.36, 1),
    filter 0.24s ease;
}
.whud-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.2s ease,
    filter 0.18s ease;
}
.whud-enter-from,
.whud-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(18px) scale(0.9);
  filter: blur(6px);
}

/* Feedback toast riding above the HUD. */
.wheel-flash {
  position: absolute;
  left: 50%;
  bottom: var(--wheel-flash-bottom, calc(var(--wheel-hud-bottom, 86px) + 50px));
  transform: translateX(-50%);
  z-index: 8;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  background: var(--glass-strong);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--t1);
  box-shadow: var(--shadow);
  pointer-events: none;
  white-space: nowrap;
}
.wheel-flash-ic {
  flex: none;
  color: var(--accent-text);
}
.wflash-enter-active {
  transition:
    opacity 0.2s ease,
    transform 0.3s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.wflash-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.24s ease;
}
.wflash-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(10px) scale(0.85);
}
.wflash-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-8px);
}

@media (prefers-reduced-motion: reduce) {
  .wheel-burst,
  .wheel-burst::after,
  .wheel-hud-ring {
    animation: none;
  }
  .wheel-burst {
    display: none;
  }
}
</style>
