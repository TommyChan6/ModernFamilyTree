import { h, ref, watch, onMounted, onUnmounted } from 'vue'

// A number that counts up to `value` (from 0 on mount, from wherever it is on
// a change). The tween writes the span's text directly — no reactive state per
// frame, so the parent page (often a big template) never re-renders for it.
// Re-key it to replay the count from zero.
export default {
  name: 'CountUp',
  props: {
    value: { type: Number, default: 0 },
    duration: { type: Number, default: 950 },
    /** value → text (defaults to the plain integer) */
    format: { type: Function, default: null }
  },
  setup(props) {
    const el = ref(null)
    let shown = 0
    let raf = 0
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const text = (v) => (props.format ? props.format(v) : String(v))

    function paint(v) {
      shown = v
      if (el.value) el.value.textContent = text(v)
    }

    function run(to) {
      cancelAnimationFrame(raf)
      to = Number(to) || 0
      if (reduced || to === shown) return paint(to)
      const from = shown
      const t0 = performance.now()
      const step = (now) => {
        const k = Math.min(1, (now - t0) / props.duration)
        const e = 1 - Math.pow(1 - k, 3)
        paint(Math.round(from + (to - from) * e))
        if (k < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }

    onMounted(() => run(props.value))
    watch(() => props.value, run)
    onUnmounted(() => cancelAnimationFrame(raf))
    return () => h('span', { ref: el }, text(shown))
  }
}
