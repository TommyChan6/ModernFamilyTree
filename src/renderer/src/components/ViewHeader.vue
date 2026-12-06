<template>
  <header class="vh">
    <div class="vh-heading">
      <UiIcon v-if="icon" class="vh-icon" :name="icon" :size="18" />
      <h2 class="vh-title">{{ title }}</h2>
      <Transition name="vh-count" mode="out-in">
        <span v-if="count !== null" :key="count" class="vh-count">{{ count }}</span>
      </Transition>
      <span v-if="hint" class="vh-hint">{{ hint }}</span>
    </div>

    <div class="vh-actions">
      <slot />
    </div>

    <!-- animated gradient hairline -->
    <span class="vh-rule" aria-hidden="true"></span>
  </header>
</template>

<script setup>
// The consistent title header shared by the canvas views (graph, character),
// mirroring the DOM views' toolbars so every view reads the same. Left: a
// breathing view glyph + title + an animated count pill. Right: a slot for the
// shared CanvasToggles cluster (or any per-view controls).
import UiIcon from './ui/UiIcon.js'

defineProps({
  /** An icon name (components/ui/icons.js); legacy emoji still resolve. */
  icon: { type: String, default: '' },
  title: { type: String, required: true },
  /** null = no count pill. */
  count: { type: [Number, null], default: null },
  hint: { type: String, default: '' }
})
</script>

<style scoped>
.vh {
  position: relative;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  /* Compact title bar: 6px + one toggle rail (--ctl-md buttons + 3px rail
     padding, see the :deep rule below) + 6px ≈ 51px. */
  padding: 6px 20px;
  background: var(--glass-soft);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--border);
  z-index: 6;
}

.vh-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.vh-icon {
  color: var(--accent-text);
  transform-origin: 50% 60%;
  /* A couple of breaths as the view opens, then still: an endless loop on a
     filtered SVG repainted the header every frame of an idle window. */
  animation: vh-breathe 5.5s ease-in-out 2;
  filter: drop-shadow(0 2px 6px rgba(var(--accent-rgb), 0.35));
}
.vh:hover .vh-icon {
  animation-iteration-count: infinite;
}
@keyframes vh-breathe {
  0%,
  100% {
    transform: translateY(0) rotate(0deg) scale(1);
  }
  50% {
    transform: translateY(-2px) rotate(-4deg) scale(1.06);
  }
}
.vh-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.2px;
  color: var(--t1);
  white-space: nowrap;
  animation: vh-title-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes vh-title-in {
  from {
    opacity: 0;
    transform: translateX(-8px);
  }
}
.vh-count {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--adim);
  padding: 2px 9px;
  border-radius: 20px;
  min-width: 22px;
  text-align: center;
}
/* Count swaps with a springy pop whenever the number changes */
.vh-count-enter-active {
  transition:
    transform 0.32s cubic-bezier(0.34, 1.6, 0.5, 1),
    opacity 0.2s ease;
}
.vh-count-leave-active {
  transition:
    transform 0.16s ease,
    opacity 0.16s ease;
  position: absolute;
}
.vh-count-enter-from {
  transform: scale(0) translateY(-6px);
  opacity: 0;
}
.vh-count-leave-to {
  transform: scale(0.4);
  opacity: 0;
}
.vh-hint {
  font-size: 12.5px;
  color: var(--t3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-left: 4px;
}
.vh-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
/* Toggle rails sit tighter in the title bar than when they float over a
   canvas (Timeline/Groups), keeping the bar compact: 32px buttons + 2px
   padding + 1px border = 38px. */
.vh-actions :deep(.ct-rail) {
  padding: 2px;
  border-radius: 11px;
}

/* A slow flowing gradient hairline that reads as "alive" without distracting.
   The gradient rides on a wide strip that slides by TRANSFORM (two tiles of
   220% each, moved one tile per loop) — animating background-position
   repainted the header, and the canvas under its backdrop blur, every frame. */
.vh-rule {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  overflow: hidden;
  opacity: 0.55;
  pointer-events: none;
}
.vh-rule::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 440%;
  height: 100%;
  background: linear-gradient(
    90deg,
    transparent 0%,
    color-mix(in srgb, var(--accent) 55%, transparent) 20%,
    color-mix(in srgb, var(--pink) 55%, transparent) 50%,
    color-mix(in srgb, var(--accent) 55%, transparent) 80%,
    transparent 100%
  );
  background-size: 50% 100%;
  transform: translateX(-50%);
  will-change: transform;
  animation: vh-rule-flow 9s linear infinite;
}
@keyframes vh-rule-flow {
  to {
    transform: translateX(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .vh-icon,
  .vh-rule::before {
    animation: none;
  }
}

/* ── 水墨 ink theme: the title is brushed and underlined by a stroke that
   writes itself in; the count is a little seal; the glyph is ink-washed ── */
:root[data-theme='ink'] .vh {
  background: color-mix(in srgb, var(--surface) 72%, transparent);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  border-bottom-color: rgba(48, 36, 20, 0.14);
}
:root[data-theme='ink'] .vh-icon {
  filter: none;
  animation: none;
}
:root[data-theme='ink'] .vh-title {
  position: relative;
  font-family: var(--font-brush);
  font-size: 21px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
:root[data-theme='ink'] .vh-title::after {
  content: '';
  position: absolute;
  left: -3%;
  right: -6%;
  bottom: -5px;
  height: 7px;
  background-color: var(--accent);
  opacity: 0.75;
  -webkit-mask: var(--ink-underline) center / 100% 100% no-repeat;
  mask: var(--ink-underline) center / 100% 100% no-repeat;
  animation: vh-ink-write 0.9s 0.15s var(--ease-out) backwards;
}
@keyframes vh-ink-write {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
:root[data-theme='ink'] .vh-count {
  background: transparent;
  box-shadow: inset 0 0 0 1px rgba(179, 53, 42, 0.6);
  border-radius: 2px 3px 2px 4px;
  font-family: var(--font-ink-label);
  padding: 0 7px;
}
:root[data-theme='ink'] .vh-hint {
  font-style: italic;
  font-size: 13px;
}
/* the flowing hairline becomes a dry brush stroke */
:root[data-theme='ink'] .vh-rule {
  height: 5px;
  bottom: -3px;
  background: rgba(28, 26, 23, 0.32);
  -webkit-mask: var(--ink-divider) center / 100% 100% no-repeat;
  mask: var(--ink-divider) center / 100% 100% no-repeat;
  opacity: 1;
  animation: vh-ink-write 1.1s var(--ease-out) backwards;
}
:root[data-theme='ink'] .vh-rule::before {
  display: none;
}
@media (prefers-reduced-motion: reduce) {
  :root[data-theme='ink'] .vh-title::after,
  :root[data-theme='ink'] .vh-rule {
    animation: none;
  }
}
</style>
