// Pointer drag-to-reorder for a small wrapped list (the name-slot chips):
// the grabbed item follows the pointer, the others make room live (the host
// renders `order` inside a <TransitionGroup>, whose move class does the FLIP
// glide), and the drop reports the new order ONCE — so the host writes one
// undo step per drop. Keyboard twin: `nudge(id, ±1)`.
//
//   const list = useDragList({ ids: () => defs.map(d => d.id), container: el,
//                              onDrop: (orderedIds) => store.reorderNameSlot(orderedIds) })
//   <div v-for="id in list.order.value" :data-drag-id="id"
//        :style="list.styleOf(id)" @pointerdown="list.start(id, $event)">
//
// Hit-testing uses layout boxes (offsetLeft/Top), not getBoundingClientRect,
// so items mid-glide (transformed) don't make the order flicker.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'

const START_PX = 4

export function useDragList({ ids, container, onDrop }) {
  const dragId = ref(null)
  const preview = ref(null) // ids in their live order while dragging
  const offset = ref({ x: 0, y: 0 }) // the grabbed item's translate
  let grab = null // { id, px, py, ox, oy, started }

  const order = computed(() => preview.value || ids())

  function boxes() {
    const root = container.value
    if (!root) return []
    return [...root.querySelectorAll('[data-drag-id]')].map((el) => ({
      id: el.dataset.dragId,
      el,
      x: el.offsetLeft,
      y: el.offsetTop,
      w: el.offsetWidth,
      h: el.offsetHeight
    }))
  }

  function start(id, e) {
    if (e.button !== 0) return
    const box = boxes().find((b) => b.id === id)
    if (!box) return
    grab = { id, px: e.clientX, py: e.clientY, started: false, ox: 0, oy: 0 }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end, { once: true })
    window.addEventListener('pointercancel', cancel, { once: true })
  }

  function move(e) {
    if (!grab) return
    const dx = e.clientX - grab.px
    const dy = e.clientY - grab.py
    if (!grab.started) {
      if (Math.hypot(dx, dy) < START_PX) return
      grab.started = true
      const b = boxes().find((x) => x.id === grab.id)
      // where the pointer held the item, in container coordinates
      const root = container.value.getBoundingClientRect()
      grab.ox = grab.px - root.left - (b ? b.x : 0)
      grab.oy = grab.py - root.top - (b ? b.y : 0)
      dragId.value = grab.id
      preview.value = ids().slice()
    }
    e.preventDefault()
    const root = container.value?.getBoundingClientRect()
    if (!root) return
    const cx = e.clientX - root.left
    const cy = e.clientY - root.top
    // Reading order by the dragged item's CENTRE (not the pointer — it holds
    // the item by its grip, near one edge): everything centred before it.
    const all = boxes()
    const mine = all.find((b) => b.id === grab.id)
    const hx = cx - grab.ox + (mine ? mine.w / 2 : 0)
    const hy = cy - grab.oy + (mine ? mine.h / 2 : 0)
    let at = 0
    for (const b of all) {
      if (b.id === grab.id) continue
      const mx = b.x + b.w / 2
      const my = b.y + b.h / 2
      const sameRow = Math.abs(hy - my) < b.h / 2
      if (hy > b.y + b.h || (sameRow && hx > mx)) at++
    }
    const rest = preview.value.filter((id) => id !== grab.id)
    rest.splice(Math.min(at, rest.length), 0, grab.id)
    grab.cx = cx
    grab.cy = cy
    if (rest.join() !== preview.value.join()) {
      preview.value = rest
      // the item's layout slot moves on the next render — re-seat it then
      nextTick(place)
    }
    place()
  }

  /** Follow the pointer from the item's current layout slot. */
  function place() {
    if (!grab?.started) return
    const me = boxes().find((b) => b.id === grab.id)
    if (me) offset.value = { x: grab.cx - grab.ox - me.x, y: grab.cy - grab.oy - me.y }
  }

  function finish(commit) {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointercancel', cancel)
    const was = ids().join()
    const next = preview.value
    const started = grab?.started
    grab = null
    dragId.value = null
    offset.value = { x: 0, y: 0 }
    if (commit && started && next && next.join() !== was) onDrop(next.slice())
    preview.value = null
  }
  function end() {
    finish(true)
  }
  function cancel() {
    finish(false)
  }

  /** Keyboard: move one item a step earlier (-1) / later (+1). */
  function nudge(id, dir) {
    const list = ids().slice()
    const i = list.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return false
    ;[list[i], list[j]] = [list[j], list[i]]
    onDrop(list)
    return true
  }

  /** Inline style for an item: the grabbed one rides the pointer. */
  function styleOf(id) {
    if (id !== dragId.value) return null
    return {
      transform: `translate(${offset.value.x}px, ${offset.value.y}px) scale(1.03)`,
      zIndex: 2
    }
  }

  onBeforeUnmount(() => finish(false))

  return { order, dragId, start, nudge, styleOf }
}
