<template>
  <section :id="id" class="canvas-alt" :aria-label="label">
    <slot />
  </section>
</template>

<script setup>
// Text alternative for a canvas/WebGL view (WCAG 1.1.1 / 2.1.1): real DOM a
// screen reader (or keyboard user) can read and tab through. It is visually
// hidden until something inside it takes focus, when it opens as a scrollable
// panel over the view — so sighted keyboard users see where they are too.
//
//   <canvas aria-describedby="graph-alt" ... />
//   <CanvasAlt id="graph-alt" :label="t('a11y.graph.altLabel')"> …list/table… </CanvasAlt>
//
// Keep the slot small: cap long lists (e.g. first 200 rows + a button that
// opens the Directory) so it never builds thousands of nodes.
defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true }
})
</script>

<style scoped>
.canvas-alt:not(:focus-within) {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.canvas-alt:focus-within {
  position: absolute;
  inset: 12px;
  z-index: 60;
  overflow: auto;
  padding: 14px 16px;
  border-radius: var(--r-lg);
  border: 1px solid var(--control-border);
  background: var(--surface);
  color: var(--t1);
  box-shadow: var(--shadow-lg);
}
</style>
