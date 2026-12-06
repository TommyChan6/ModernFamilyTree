<template>
  <!-- The Kith 千丝 mark, "Warp & Weft" (经纬): three warp threads with two
       weft threads woven through them, each weft pulled out of the cloth into
       a person (the knots). The weave is drawn with real GAPS, not strokes
       painted in the background colour, so it reads on any surface. -->
  <svg
    class="kith-mark"
    :class="{ 'kith-mark-draw': draw }"
    viewBox="0 0 64 64"
    :width="size"
    :height="size"
    fill="none"
    stroke-linecap="round"
    aria-hidden="true"
    focusable="false"
  >
    <path class="km-warp" :d="WARPS" />
    <path class="km-weft km-a" :d="WEFT_A" pathLength="1" />
    <path class="km-weft km-b" :d="WEFT_B" pathLength="1" />
    <circle class="km-knot km-a" cx="10" cy="25" r="4.6" />
    <circle class="km-knot km-b" cx="54" cy="39" r="4.6" />
  </svg>
</template>

<script setup>
defineProps({
  size: { type: [Number, String], default: 24 },
  /** Draw the threads in once on mount (splash, sign-in). */
  draw: { type: Boolean, default: false }
})

// Over/under: weft A (y 25) passes over warps 22 and 42, under 32; weft B
// (y 39) under 22 and 42, over 32. The thread that goes UNDER is the one cut.
const WARPS = 'M22 12V20.8M22 29.2V52M32 12V34.8M32 43.2V52M42 12V20.8M42 29.2V52'
const WEFT_A = 'M12 25H27.8M36.2 25H50'
const WEFT_B = 'M14 39H17.8M26.2 39H37.8M46.2 39H52'
</script>

<style scoped>
/* Colours come from the surroundings: warps take currentColor, the wefts and
   their knots the accent and the brand's second thread colour. Override
   --km-a / --km-b (e.g. light threads on a solid tile). */
.kith-mark {
  display: block;
  flex: none;
  overflow: visible;
}
.km-warp,
.km-weft {
  stroke-width: 3.4;
}
.km-warp {
  stroke: currentColor;
}
.km-weft.km-a {
  stroke: var(--km-a, var(--accent));
}
.km-weft.km-b {
  stroke: var(--km-b, var(--brand-2));
}
.km-knot.km-a {
  fill: var(--km-a, var(--accent));
}
.km-knot.km-b {
  fill: var(--km-b, var(--brand-2));
}

/* Draw-in: warps settle, the wefts are woven across, the knots pop. */
.kith-mark-draw .km-warp {
  animation: km-warp 0.6s var(--ease-out) both;
}
.kith-mark-draw .km-weft {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: km-weave 0.9s 0.25s var(--ease-out) forwards;
}
.kith-mark-draw .km-b {
  animation-delay: 0.5s;
}
.kith-mark-draw .km-knot {
  transform-box: fill-box;
  transform-origin: center;
  animation: km-pop 0.5s 0.9s var(--ease-spring) both;
}
.kith-mark-draw .km-knot.km-b {
  animation-delay: 1.15s;
}
@keyframes km-warp {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
@keyframes km-weave {
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes km-pop {
  from {
    transform: scale(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .kith-mark-draw .km-warp,
  .kith-mark-draw .km-weft,
  .kith-mark-draw .km-knot {
    animation: none;
    stroke-dashoffset: 0;
  }
}
</style>
