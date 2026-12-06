<template>
  <svg
    :viewBox="`0 0 ${w} ${h}`"
    class="line-preview"
    :width="w * scale"
    :height="h * scale"
    aria-hidden="true"
    focusable="false"
  >
    <circle v-if="nodes" :cx="nodeR" :cy="h / 2" :r="nodeR - 1" class="lp-node" />
    <circle v-if="nodes" :cx="w - nodeR" :cy="h / 2" :r="nodeR - 1" class="lp-node" />
    <component :is="el.tag" v-for="(el, i) in shapes" :key="i" v-bind="el.attrs" />
  </svg>
</template>

<script setup>
// A small SVG picture of a line look (components/graph/lineLooks.ts): start cap ·
// main line · end cap, in the relationship's colour. Mirrors the graph shader's
// shapes closely enough to choose by; used in the Style Studio (tiles + the big
// preview) and reusable anywhere a relationship's line should be shown.
import { computed } from 'vue'

const props = defineProps({
  start: { type: String, default: 'none' },
  body: { type: String, default: 'solid' },
  end: { type: String, default: 'none' },
  color: { type: String, default: 'currentColor' },
  /** Dash pattern for a natural ('auto') body, e.g. '6,4'; '' = solid. */
  dash: { type: String, default: '' },
  /** The main line's style runs end → start (taper, fade, brush, arrows). */
  reverse: { type: Boolean, default: false },
  w: { type: Number, default: 64 },
  h: { type: Number, default: 20 },
  /** Line half-width in viewBox units. */
  lw: { type: Number, default: 1 },
  /** Draw the two people the line joins (the big preview). */
  nodes: { type: Boolean, default: false },
  scale: { type: Number, default: 1 }
})

const nodeR = computed(() => props.h * 0.42)

// Cap geometry in viewBox units: [len, half, bodyEnd]. Same proportions as capGeom.
function cap(id, lw) {
  const s = Math.max(5.5, lw * 4.2)
  switch (id) {
    case 'arrow':
      return [s * 1.1, s * 0.55, s * 1.1 * Math.min(1, lw / (s * 0.55))]
    case 'dart':
      return [s * 1.15, s * 0.62, s * 0.8]
    case 'chevron':
      return [s, s * 0.6, 0]
    case 'dot':
      return [s * 0.84, s * 0.42, s * 0.42]
    case 'circle':
      return [s * 0.96, s * 0.48, s * 0.96 - lw * 0.6]
    case 'diamond':
      return [s * 1.1, s * 0.4, s * 0.55]
    case 'bar':
      return [Math.max(1.4, lw * 1.4), s * 0.6, 0]
    case 'fade':
      return [s * 2.6, lw, 0]
    default:
      return [0, 0, 0]
  }
}

const shapes = computed(() => {
  const { w, h, lw, color } = props
  const y = h / 2
  const x0 = props.nodes ? nodeR.value * 2 + 2 : 3
  const x1 = w - (props.nodes ? nodeR.value * 2 + 2 : 3)
  const out = []
  const [sLen, sHalf, sStop] = cap(props.start, lw)
  const [eLen, eHalf, eStop] = cap(props.end, lw)
  const bx0 = x0 + sStop
  const bx1 = x1 - eStop
  const fill = (d, op = 1) => ({ tag: 'path', attrs: { d, fill: color, 'fill-opacity': op } })
  const stroke = (d, sw, extra = {}) => ({
    tag: 'path',
    attrs: { d, fill: 'none', stroke: color, 'stroke-width': sw, ...extra }
  })

  // ── main line ──
  const span = Math.max(1, bx1 - bx0)
  // Opacity along the line: the 'fade' body and 'fade' ends dissolve it.
  const alphaAt = (x) => {
    const t = (x - bx0) / span
    let a = props.body === 'fade' ? 1 - 0.92 * (props.reverse ? 1 - t : t) : 1
    if (props.start === 'fade') a *= Math.min(1, (x - x0) / sLen)
    if (props.end === 'fade') a *= Math.min(1, (x1 - x) / eLen)
    return Math.max(0, a)
  }
  const faded = props.body === 'fade' || props.start === 'fade' || props.end === 'fade'
  const runs = faded ? 10 : 1
  const b = props.body
  for (let k = 0; k < runs; k++) {
    const a = bx0 + (span * k) / runs,
      c = bx0 + (span * (k + 1)) / runs
    const op = faded ? alphaAt((a + c) / 2) : 1
    const seg = (yy) => `M${a.toFixed(2)},${yy} L${c.toFixed(2)},${yy}`
    if (b === 'double') {
      const off = lw * 0.95
      out.push(stroke(seg(y - off), lw * 0.75, { 'stroke-opacity': op }))
      out.push(stroke(seg(y + off), lw * 0.75, { 'stroke-opacity': op }))
    } else if (b === 'glow') {
      out.push(stroke(seg(y), lw * 4.5, { 'stroke-opacity': op * 0.22 }))
      out.push(stroke(seg(y), lw * 1.4, { 'stroke-opacity': op }))
    } else if (b === 'dotted') {
      out.push(
        stroke(seg(y), lw * 2.2, {
          'stroke-dasharray': `0 ${lw * 4.4}`,
          'stroke-linecap': 'round',
          'stroke-opacity': op
        })
      )
    } else if (b === 'taper' || b === 'brush' || b === 'arrows') {
      // drawn whole below
    } else {
      const dash = b === 'dashed' ? `${lw * 3.6} ${lw * 2.6}` : b === 'auto' ? props.dash : ''
      out.push(
        stroke(seg(y), lw * 2, {
          'stroke-opacity': op,
          ...(dash ? { 'stroke-dasharray': dash.replace(',', ' ') } : {})
        })
      )
    }
  }
  // Reversed one-way bodies are mirrored about the middle of the line.
  const bodyStart = out.length
  if (b === 'taper') {
    out.push(
      fill(
        `M${bx0},${y - lw * 1.35} L${bx1},${y - lw * 0.3} L${bx1},${y + lw * 0.3} L${bx0},${y + lw * 1.35} Z`
      )
    )
  } else if (b === 'brush') {
    // a pressed entry, a breathing body and a long flicked tail
    const L = span
    const p = (t) => (bx0 + L * t).toFixed(2)
    out.push(
      fill(
        `M${p(0)},${y} C${p(0.02)},${y - lw * 2.2} ${p(0.12)},${y - lw * 1.9} ${p(0.3)},${y - lw * 1.2}` +
          ` C${p(0.6)},${y - lw * 0.7} ${p(0.85)},${y - lw * 0.9} ${p(1)},${y - lw * 0.15}` +
          ` C${p(0.8)},${y + lw * 0.5} ${p(0.55)},${y + lw * 1.1} ${p(0.3)},${y + lw * 1.25}` +
          ` C${p(0.12)},${y + lw * 1.5} ${p(0.03)},${y + lw * 1.6} ${p(0)},${y} Z`,
        0.92
      )
    )
  } else if (b === 'arrows') {
    // darts from one end (the end, or the start when reversed), clear of both caps
    const dl = Math.max(5, lw * 4.4),
      dh = dl * 0.55,
      P = dl * 1.55
    const ax0 = x0 + (sLen ? sLen * 1.15 : 0),
      ax1 = x1 - (eLen ? eLen * 1.15 : 0)
    const dir = props.reverse ? -1 : 1
    for (let k = 0; ; k++) {
      const tip = props.reverse ? ax0 + k * P : ax1 - k * P
      const backX = tip - dir * dl
      if (backX < ax0 - 0.5 || backX > ax1 + 0.5) break
      const X = (d) => (tip - dir * d).toFixed(2)
      out.push(
        fill(`M${X(0)},${y} L${X(dl)},${y - dh} L${X(dl * 0.72)},${y} L${X(dl)},${y + dh} Z`)
      )
    }
  }
  if (props.reverse && (b === 'taper' || b === 'brush'))
    for (let i = bodyStart; i < out.length; i++)
      out[i].attrs.transform = `translate(${(bx0 + bx1).toFixed(2)} 0) scale(-1 1)`

  // ── ends: dir = +1 at the end (pointing right), −1 at the start (pointing left) ──
  const drawCap = (id, x, dir, len, half) => {
    const X = (d) => (x - dir * d).toFixed(2) // d = distance back from the tip
    if (id === 'arrow')
      out.push(fill(`M${X(0)},${y} L${X(len)},${y - half} L${X(len)},${y + half} Z`))
    else if (id === 'dart')
      out.push(
        fill(`M${X(0)},${y} L${X(len)},${y - half} L${X(len * 0.72)},${y} L${X(len)},${y + half} Z`)
      )
    else if (id === 'chevron')
      out.push(
        stroke(`M${X(len)},${y - half} L${X(0)},${y} L${X(len)},${y + half}`, lw * 2, {
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        })
      )
    else if (id === 'dot')
      out.push({ tag: 'circle', attrs: { cx: X(len / 2), cy: y, r: len / 2, fill: color } })
    else if (id === 'circle')
      out.push({
        tag: 'circle',
        attrs: {
          cx: X(len / 2),
          cy: y,
          r: len / 2 - lw * 0.45,
          fill: 'none',
          stroke: color,
          'stroke-width': lw * 0.9 * 2
        }
      })
    else if (id === 'diamond')
      out.push(
        fill(
          `M${X(0)},${y} L${X(len / 2)},${y - half} L${X(len)},${y} L${X(len / 2)},${y + half} Z`
        )
      )
    else if (id === 'bar')
      out.push(
        fill(
          `M${X(0)},${y - half} L${X(len)},${y - half} L${X(len)},${y + half} L${X(0)},${y + half} Z`
        )
      )
  }
  drawCap(props.start, x0, -1, sLen, sHalf)
  drawCap(props.end, x1, 1, eLen, eHalf)
  return out
})
</script>

<style scoped>
.line-preview {
  display: block;
  overflow: visible;
}
.lp-node {
  fill: var(--elevated);
  stroke: var(--t3);
  stroke-width: 1.2;
}
</style>
