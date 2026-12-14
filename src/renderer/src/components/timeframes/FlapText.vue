<template>
  <span class="flap" :class="'is-' + phase">
    <!-- at rest: ordinary type (also what screen readers read) -->
    <span class="flap-text">{{ shown }}</span>
    <!-- while the value changes: a split-flap board over it -->
    <span v-if="phase !== 'rest'" class="flap-tiles" aria-hidden="true">
      <span
        v-for="(c, i) in cells"
        :key="gen + ':' + i"
        class="flap-cell"
        :class="{ 'flap-wide': c.wide, 'flap-roll': c.roll }"
        :style="c.roll ? { '--d': i * stagger + 'ms' } : null"
      >
        <!-- the new character, both halves (revealed as the leaves turn) -->
        <span class="flap-half flap-top"
          ><span class="flap-g">{{ c.next }}</span></span
        >
        <span class="flap-half flap-bot"
          ><span class="flap-g">{{ c.next }}</span></span
        >
        <!-- the turning leaves: the old top falls, the new bottom lands -->
        <template v-if="c.roll">
          <span class="flap-half flap-bot flap-under"
            ><span class="flap-g">{{ c.prev }}</span></span
          >
          <span class="flap-half flap-top flap-leaf-old"
            ><span class="flap-g">{{ c.prev }}</span></span
          >
          <span class="flap-half flap-bot flap-leaf-new"
            ><span class="flap-g">{{ c.next }}</span></span
          >
        </template>
      </span>
    </span>
  </span>
</template>

<script setup>
// A value that turns over like a station departure board when it changes:
// the tiles appear only for the roll — every character that differs flips
// (old top half falls, new bottom half lands, staggered left to right) —
// then the board cross-fades back into ordinary type. Transform and opacity
// only; under reduced motion the text simply changes.
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  text: { type: String, default: '' },
  /** shown for an empty value */
  dash: { type: String, default: '—' },
  stagger: { type: Number, default: 28 }
})

const reduced = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// Wide = CJK / fullwidth: a full em cell.
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/
/** the cross-fade from tiles back to type, ms (matches the CSS) */
const SETTLE_MS = 240

const shown = computed(() => props.text || props.dash)
const prev = ref(shown.value)
const gen = ref(0)
/** 'rest' = plain text · 'roll' = tiles turning · 'settle' = tiles fading into text */
const phase = ref('rest')
let timer = 0

function stop() {
  clearTimeout(timer)
  timer = 0
}

watch(shown, (next, old) => {
  stop()
  if (reduced()) {
    phase.value = 'rest'
    return
  }
  // a change mid-roll turns over from what the board shows now
  prev.value = old
  gen.value++
  phase.value = 'roll'
  const n = Math.max([...next].length, [...old].length)
  timer = setTimeout(
    () => {
      phase.value = 'settle'
      timer = setTimeout(() => {
        phase.value = 'rest'
        timer = 0
      }, SETTLE_MS)
    },
    340 + n * props.stagger
  )
})

onBeforeUnmount(stop)

const cells = computed(() => {
  const rolling = phase.value === 'roll'
  const a = [...(rolling ? prev.value : shown.value)]
  const b = [...shown.value]
  const n = rolling ? Math.max(a.length, b.length) : b.length
  const out = []
  for (let i = 0; i < n; i++) {
    const p = a[i] ?? ' '
    const q = b[i] ?? ' '
    out.push({
      prev: p,
      next: q,
      wide: WIDE.test(p) || WIDE.test(q),
      roll: rolling && p !== q
    })
  }
  return out
})
</script>

<style scoped>
.flap {
  display: inline-grid;
  align-items: center;
  max-width: 100%;
}
.flap-text,
.flap-tiles {
  grid-area: 1 / 1;
  min-width: 0;
}
.flap-text {
  overflow-wrap: anywhere;
  transition: opacity 0.24s var(--ease-out, ease-out);
}
.is-roll .flap-text {
  opacity: 0;
  transition: none;
}
.flap-tiles {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 1px;
  font-variant-numeric: tabular-nums;
  transition: opacity 0.24s var(--ease-out, ease-out);
}
.is-settle .flap-tiles {
  opacity: 0;
}
.flap-cell {
  position: relative;
  display: inline-block;
  width: 0.72em;
  height: 1.32em;
  perspective: 240px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--t1) 7%, var(--surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--t1) 6%, transparent);
}
.flap-wide {
  width: 1.12em;
}
/* the hinge line across the middle of every cell */
.flap-cell::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: calc(50% - 0.5px);
  height: 1px;
  background: color-mix(in srgb, var(--bg) 55%, transparent);
  z-index: 3;
}
.flap-half {
  position: absolute;
  left: 0;
  right: 0;
  height: 50%;
  overflow: hidden;
  backface-visibility: hidden;
  background: inherit;
}
.flap-top {
  top: 0;
  border-radius: 3px 3px 0 0;
}
.flap-bot {
  bottom: 0;
  border-radius: 0 0 3px 3px;
}
/* each half shows its half of one full-height glyph box */
.flap-g {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 200%;
  line-height: 1.32em;
  text-align: center;
  white-space: pre;
}
.flap-bot .flap-g {
  top: -100%;
}
/* until the new bottom leaf lands, the old bottom half still shows */
.flap-under {
  z-index: 1;
  animation: flap-hide 0.01s calc(var(--d, 0ms) + 0.33s) both;
}
@keyframes flap-hide {
  to {
    opacity: 0;
  }
}
.flap-leaf-old,
.flap-leaf-new {
  background: color-mix(in srgb, var(--t1) 7%, var(--surface));
  z-index: 2;
  will-change: transform;
}
.flap-leaf-old {
  transform-origin: 50% 100%;
  animation: flap-fall 0.16s var(--d, 0ms) ease-in both;
}
.flap-leaf-new {
  transform-origin: 50% 0%;
  transform: rotateX(90deg);
  animation: flap-land 0.18s calc(var(--d, 0ms) + 0.15s) var(--ease-out, ease-out) both;
}
@keyframes flap-fall {
  from {
    transform: rotateX(0deg);
  }
  to {
    transform: rotateX(-90deg);
  }
}
@keyframes flap-land {
  from {
    transform: rotateX(90deg);
  }
  to {
    transform: rotateX(0deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .flap-tiles {
    display: none;
  }
  .is-roll .flap-text {
    opacity: 1;
  }
}
</style>
