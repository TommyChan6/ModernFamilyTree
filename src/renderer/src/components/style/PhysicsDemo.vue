<template>
  <div class="pd" :class="'pd-' + kind">
    <span v-for="(g, i) in scene.guides" :key="'g' + i" class="pd-guide" :style="g"></span>
    <span v-for="(b, i) in scene.blobs" :key="'b' + i" class="pd-blob" :style="b"></span>
    <span v-for="(l, i) in scene.lines" :key="'l' + i" class="pd-line" :style="l"></span>
    <span v-for="(d, i) in scene.dots" :key="'d' + i" class="pd-dot" :style="d">
      <span v-if="d.ring" class="pd-ring"></span>
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue'

// Tiny looping pictures of what a physics knob does, for the StHelp "?"
// popovers. Plain HTML dots and lines on a 224 × 72 stage, animated with
// transform / opacity only (compositor-friendly, no SVG animation); every
// element carries its own --dx / --dy / --s so one keyframe set serves all.
// Reduced motion shows the starting picture, still.
const props = defineProps({
  /** gravity | linkStrength | linkDistance | repulsion | genPull | collide | cluster */
  kind: { type: String, default: 'gravity' }
})

const A = 'var(--accent)'
const B = 'var(--accent-2, var(--accent))'
const dot = (x, y, o = {}) => ({
  left: x - 7 + 'px',
  top: y - 7 + 'px',
  '--c': o.c || A,
  '--dx': (o.dx || 0) + 'px',
  '--dy': (o.dy || 0) + 'px',
  '--d': (o.delay || 0) + 's',
  '--t': (o.dur || 2.4) + 's',
  ...(o.ring ? { ring: true } : {})
})
const line = (x, y, w, o = {}) => ({
  left: x + 'px',
  top: y - 1 + 'px',
  width: w + 'px',
  '--s': o.s ?? 1,
  '--t': (o.dur || 2.4) + 's',
  '--d': (o.delay || 0) + 's',
  ...(o.spring ? { '--pat': '1' } : {})
})

const scene = computed(() => {
  const k = props.kind
  if (k === 'gravity') {
    const pts = [
      [24, 14],
      [200, 18],
      [34, 60],
      [190, 58],
      [112, 8],
      [70, 40],
      [160, 34]
    ]
    return {
      guides: [{ left: '106px', top: '30px', width: '12px', height: '12px', borderRadius: '50%' }],
      lines: [],
      blobs: [],
      dots: pts.map(([x, y], i) =>
        dot(x, y, { dx: (112 - x) * 0.6, dy: (36 - y) * 0.6, delay: i * 0.05 })
      )
    }
  }
  if (k === 'linkStrength') {
    // top: a stiff spring barely gives; bottom: a stretchy one swings wide
    return {
      guides: [],
      blobs: [],
      lines: [
        line(48, 22, 96, { s: 1.12, dur: 1.2, spring: true }),
        line(48, 52, 96, { s: 1.6, dur: 2.4, spring: true })
      ],
      dots: [
        dot(48, 22),
        dot(144, 22, { dx: 11.5, dur: 1.2 }),
        dot(48, 52, { c: B }),
        dot(144, 52, { c: B, dx: 57.6 })
      ]
    }
  }
  if (k === 'linkDistance') {
    return {
      guides: [],
      blobs: [],
      lines: [line(56, 36, 60, { s: 1.9 })],
      dots: [dot(56, 36, { dx: -26 }), dot(116, 36, { dx: 28 })].map((d, i) =>
        i === 0 ? { ...d, '--anchor': 1 } : d
      )
    }
  }
  if (k === 'repulsion') {
    const out = []
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 - Math.PI / 2
      out.push(
        dot(112 + Math.cos(a) * 14, 36 + Math.sin(a) * 12, {
          dx: Math.cos(a) * 40,
          dy: Math.sin(a) * 16
        })
      )
    }
    return { guides: [], blobs: [], lines: [], dots: [dot(112, 36, { c: B }), ...out] }
  }
  if (k === 'genPull') {
    const rows = [16, 36, 56]
    const pts = [
      [30, 44, 0],
      [62, 20, 1],
      [94, 60, 1],
      [126, 30, 2],
      [158, 50, 0],
      [190, 26, 2]
    ]
    return {
      guides: rows.map((y) => ({ left: '12px', top: y + 'px', width: '200px', height: '1px' })),
      blobs: [],
      lines: [],
      dots: pts.map(([x, y, r], i) =>
        dot(x, y, { dy: rows[r] - y, delay: i * 0.06, c: r === 0 ? A : r === 1 ? B : A })
      )
    }
  }
  if (k === 'collide') {
    return {
      guides: [],
      blobs: [],
      lines: [],
      dots: [dot(40, 36, { dx: 46, ring: true }), dot(184, 36, { dx: -46, c: B, ring: true })]
    }
  }
  // cluster: two colours scattered → two neighbourhoods, a membrane inks in
  const pts = [
    [20, 20, A, 60, 30],
    [100, 58, A, 46, 42],
    [180, 16, A, 66, 46],
    [140, 40, A, 52, 24],
    [44, 56, B, 164, 30],
    [120, 12, B, 176, 46],
    [200, 54, B, 158, 46],
    [70, 30, B, 172, 22]
  ]
  return {
    guides: [],
    lines: [],
    blobs: [
      { left: '30px', top: '12px', width: '60px', height: '46px', '--c': A },
      { left: '138px', top: '10px', width: '60px', height: '50px', '--c': B }
    ],
    dots: pts.map(([x, y, c, tx, ty], i) =>
      dot(x, y, { c, dx: tx - x, dy: ty - y, delay: i * 0.04 })
    )
  }
})
</script>

<style scoped>
.pd {
  /* the 224 × 72 picture, scaled up to fill the popover's stage */
  position: absolute;
  left: 50%;
  top: 50%;
  width: 224px;
  height: 72px;
  transform: translate(-50%, -50%) scale(1.18);
}
.pd-dot {
  position: absolute;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--c);
  box-shadow:
    0 0 0 2.5px color-mix(in srgb, var(--c) 35%, transparent),
    0 0 10px color-mix(in srgb, var(--c) 60%, transparent);
  animation: pd-move var(--t) var(--d) ease-in-out infinite alternate;
  will-change: transform;
}
@keyframes pd-move {
  0%,
  12% {
    transform: translate(0, 0);
  }
  88%,
  100% {
    transform: translate(var(--dx), var(--dy));
  }
}
.pd-line {
  position: absolute;
  height: 2px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--t1) 70%, transparent);
  transform-origin: 0 50%;
  animation: pd-stretch var(--t) var(--d) ease-in-out infinite alternate;
}
@keyframes pd-stretch {
  0%,
  12% {
    transform: scaleX(1);
  }
  88%,
  100% {
    transform: scaleX(var(--s));
  }
}
.pd-guide {
  position: absolute;
  background: color-mix(in srgb, var(--t2) 55%, transparent);
}
.pd-gravity .pd-guide {
  background: transparent;
  border: 1.5px dashed color-mix(in srgb, var(--t2) 70%, transparent);
}
.pd-ring {
  position: absolute;
  inset: -9px;
  border-radius: 50%;
  border: 1.5px dashed color-mix(in srgb, var(--c) 70%, transparent);
}
.pd-blob {
  position: absolute;
  border-radius: 46% 54% 50% 50% / 52% 46% 54% 48%;
  background: color-mix(in srgb, var(--c) 16%, transparent);
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--c) 55%, transparent);
  opacity: 0;
  animation: pd-ink 2.4s ease-in-out infinite alternate;
}
@keyframes pd-ink {
  0%,
  45% {
    opacity: 0;
    transform: scale(0.7);
  }
  92%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
/* the link-distance pair: the left dot moves out too (the line stays centred) */
.pd-linkDistance .pd-line {
  animation-name: pd-stretch-mid;
}
@keyframes pd-stretch-mid {
  0%,
  12% {
    transform: translateX(0) scaleX(1);
  }
  88%,
  100% {
    transform: translateX(-26px) scaleX(var(--s));
  }
}
@media (prefers-reduced-motion: reduce) {
  .pd-dot,
  .pd-line,
  .pd-blob {
    animation: none;
  }
  .pd-blob {
    opacity: 1;
  }
}
</style>
