// Graph lanes, wired into GraphCanvas (pure maths in ./graphLanes.ts, stripes
// drawn by TextGuideOverlay._drawLanes, the bar control is
// ../arrange/LanesMenu.vue).
//
// Lanes are a per-scene-layout setting (`scene.layouts[type].config.lanes`,
// Free / Birth / Generations): with them on, everyone stands in a column at
// x = lane · width. Positions remain the source of truth — the lane is derived
// from x — so saves, undo mementos and exports need nothing new beyond the
// config itself (captureLayoutState carries it, so undo puts the switch back
// too). Turning lanes on, changing the width and closing gaps are each ONE
// arrangement step ('lanes'); a drag is the usual 'move' step.
//
// Turning lanes on remembers where everyone stood (`config.lanes.home`);
// turning them off puts them back there — unless the viewer ticked "Keep
// positions" (per viewer, localStorage KEEP_KEY), which leaves the lane
// arrangement as it is.
//
// Dragging: the grabbed person follows the cursor; the lane under it lights,
// and whoever stands in the way slides aside LIVE (eased per frame, outside Vue)
// so the drop is never a surprise. Drop = everyone glides onto their lanes.
import { computed, ref, shallowRef, watch } from 'vue'
import {
  closeGaps,
  dropTarget,
  homeOf,
  laneOf,
  laneSpan,
  laneWidthFor,
  laneX,
  planDrop,
  returnHome,
  sanitizeLanes,
  seatFresh,
  snapAll
} from './graphLanes'
import { getNewGenY, nearestGenRowY } from './guideLines'

/** The layout modes lanes work in (Organic is a live simulation; Spotlight,
 *  Fan and Space compute their positions). */
export const LANE_MODES = new Set(['custom', 'age', 'generation'])
const KEEP_KEY = 'familytree.graphLanes.keep'
/** "Always open a new lane": a plain drop inserts (Shift then pushes). */
const INSERT_KEY = 'familytree.graphLanes.insert'
function readPref(key) {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
/** A per-viewer on/off preference (localStorage). */
function prefRef(key) {
  const r = ref(readPref(key))
  const set = (v) => {
    r.value = !!v
    try {
      localStorage.setItem(key, r.value ? '1' : '0')
    } catch {
      /* storage full / blocked: the choice lasts this session */
    }
  }
  return [r, set]
}

/**
 * @param {object} o
 * @param {object} o.store
 * @param {object} o.ctx                       GraphCanvas's plain context
 * @param {import('vue').Ref<string>} o.mode   current layout mode id
 * @param {import('vue').Ref<string>} o.sceneId
 * @param {(sceneId: string) => object|null} o.workingOf
 * @param {(sceneId: string) => void} o.persist
 * @param {() => object|null} o.capture        undo memento of the arrangement
 * @param {(moved: Map<string,{x:number,y:number}>) => void} o.glide  no undo step
 * @param {() => void} o.finish                land any running layout animation
 * @param {() => void} o.ticked                redraw after moving nodes in place
 * @param {() => void} o.snapshot              save the live arrangement
 * @param {() => boolean} o.reduced            prefers-reduced-motion
 */
export function useGraphLanes(o) {
  const { store, ctx } = o
  // shallow: the config (with its `home` map) is written back into the scene
  // as-is, and a reactive proxy there would fail to cross the desktop IPC.
  const cfg = shallowRef(null)
  /** "Keep positions": lanes off leaves people where the lanes put them. */
  const [keep, setKeep] = prefRef(KEEP_KEY)
  /** "Always open a new lane": drops insert a lane; Shift flips it either way. */
  const [insertDrops, setInsertDrops] = prefRef(INSERT_KEY)
  const inserting = (shift) => !!shift !== insertDrops.value
  const supported = computed(() => LANE_MODES.has(o.mode.value))
  const active = computed(() => supported.value && !!cfg.value)

  // The hook paths (animations, newcomers) read the working copy directly:
  // they can run in the same tick as a scene / type switch, before `cfg`.
  function liveCfg() {
    if (!LANE_MODES.has(o.mode.value)) return null
    return sanitizeLanes(o.workingOf(o.sceneId.value)?.config?.lanes)
  }
  function read() {
    cfg.value = liveCfg()
  }
  function write(next) {
    const w = o.workingOf(o.sceneId.value)
    if (!w) return
    if (!w.config) w.config = {}
    if (next) w.config.lanes = { ...next }
    else delete w.config.lanes
    cfg.value = next
    o.persist(o.sceneId.value)
  }
  watch([o.sceneId, o.mode], read, { immediate: true })

  const radius = () => store.graphSettings.nodeRadius ?? 22
  const widthOf = (c) => laneWidthFor(radius(), c?.width || 'normal')
  /** Vertical band two people in one lane must keep clear of each other. */
  function clearance() {
    if (o.mode.value === 'generation') return (ctx.genRowSpacing || 140) * 0.5
    return radius() * 2 + 20
  }
  /** The height a person will stand at (Generations: the row a drop lands on). */
  function seatY(n) {
    if (o.mode.value !== 'generation' || !ctx.genRowYValues?.length) return n.y
    return getNewGenY(n.y, ctx) ?? nearestGenRowY(n.y, ctx)
  }
  const items = (pos) =>
    ctx.nodesData.map((n) => {
      const p = pos?.[n.id]
      return { id: n.id, x: p ? p.x : n.x, y: p ? p.y : n.y }
    })

  /** Everyone onto a lane (order-preserving): id → {x, y} for those who move. */
  function snapMoves(c) {
    const w = widthOf(c)
    const lanes = snapAll(items(), w, clearance())
    const moved = new Map()
    for (const n of ctx.nodesData) {
      const x = laneX(lanes.get(n.id), w)
      if (Math.abs(x - n.x) > 0.5) moved.set(n.id, { x, y: n.y })
    }
    return moved
  }

  // ── animation hook: every layout glide lands on lanes ──
  /** Called by useGraphAnimation for each glide (not history restores). */
  function snapTargets(targets) {
    const c = liveCfg()
    if (!c || !targets) return targets
    const w = widthOf(c)
    const lanes = snapAll(items(targets), w, clearance())
    const out = {}
    for (const id in targets) {
      const l = lanes.get(id)
      out[id] = l == null ? targets[id] : { x: laneX(l, w), y: targets[id].y }
    }
    return out
  }

  /** Newcomers placed outside an animation: seat them in free cells. */
  function seatNewcomers(ids) {
    const c = liveCfg()
    if (!c || !ids?.length || ctx.animTimer) return // a glide snaps them on landing
    const w = widthOf(c)
    const seats = seatFresh(items(), new Set(ids), w, clearance())
    if (!seats.size) return
    const byId = new Map(ctx.nodesData.map((n) => [n.id, n]))
    for (const [id, lane] of seats) {
      const n = byId.get(id)
      if (!n) continue
      n.x = n.fx = laneX(lane, w)
    }
    o.ticked()
    o.snapshot()
  }

  // ── user actions (each one undo step) ──
  function step(change) {
    if (!supported.value || !ctx.nodesData.length) return
    o.finish()
    const before = o.capture()
    const moved = change()
    store.recordLayoutStep(before, 'lanes')
    if (moved?.size) o.glide(moved)
    ctx.renderer?.requestRedraw()
  }
  /** Returns what happened: 'on' | 'restored' | 'kept' (null = nothing). */
  function setOn(on, width = null) {
    if (on === !!cfg.value || !supported.value || !ctx.nodesData.length) return null
    let result = null
    step(() => {
      if (on) {
        // Remember the picture first (after finish(), so x/y have landed).
        const next = { width: width || 'normal', home: homeOf(items()) }
        write(next)
        result = 'on'
        return snapMoves(next)
      }
      const home = cfg.value?.home
      write(null)
      if (keep.value || !home) {
        result = 'kept'
        return null
      }
      result = 'restored'
      // Birth: height IS the birth year; Generations: rows may have been
      // renumbered while lanes were on — only the columns go back there.
      return returnHome(items(), home, o.mode.value !== 'custom')
    })
    return result
  }
  const toggle = () => setOn(!cfg.value)
  /** Picking a width while lanes are off turns them on at that width. */
  function setWidth(width) {
    if (!cfg.value) return setOn(true, width)
    if (cfg.value.width === width) return
    step(() => {
      const oldW = widthOf(cfg.value)
      const next = { ...cfg.value, width }
      const newW = widthOf(next)
      write(next)
      const moved = new Map()
      for (const n of ctx.nodesData) {
        const x = laneX(laneOf(n.x, oldW), newW)
        if (Math.abs(x - n.x) > 0.5) moved.set(n.id, { x, y: n.y })
      }
      return moved
    })
  }
  function tidy() {
    if (!cfg.value) return
    step(() => {
      const w = widthOf(cfg.value)
      const lanes = new Map(ctx.nodesData.map((n) => [n.id, laneOf(n.x, w)]))
      const moved = new Map()
      const byId = new Map(ctx.nodesData.map((n) => [n.id, n]))
      for (const [id, lane] of closeGaps(lanes)) {
        const n = byId.get(id)
        moved.set(id, { x: laneX(lane, w), y: n.y })
      }
      return moved
    })
  }

  // ── dragging ──
  let dr = null
  /** A drag starts: remember where everyone else stands. */
  function beginDrag(node, members) {
    dr = null
    if (!active.value) return
    const w = widthOf(cfg.value)
    const set = new Set(members.map((m) => m.id))
    const home = []
    for (const n of ctx.nodesData) {
      if (set.has(n.id)) continue
      home.push({ n, x: n.x, lane: laneOf(n.x, w), y: n.y })
    }
    const base = laneOf(node.x, w)
    dr = {
      node,
      w,
      clear: clearance(),
      offs: members.map((m) => ({ n: m, dl: laneOf(m.x, w) - base })),
      home,
      target: null,
      insert: false,
      key: '',
      plan: new Map(),
      raf: 0
    }
  }
  function replan(insert) {
    if (!dr) return
    const t = dropTarget(dr.node.x, dr.w, dr.target)
    const moving = new Map(dr.offs.map(({ n, dl }) => [n.id, { lane: t.lane + dl, y: seatY(n) }]))
    const key = `${t.lane}|${t.dir}|${insert ? 1 : 0}|${[...moving.values()].map((s) => Math.round(s.y)).join(',')}`
    dr.target = t
    dr.insert = !!insert
    if (key === dr.key) return
    dr.key = key
    dr.plan = planDrop(
      dr.home.map((h) => ({ id: h.n.id, lane: h.lane, y: h.y })),
      moving,
      t.dir,
      dr.clear,
      insert ? 'insert' : 'push'
    )
    loop()
    ctx.renderer?.requestRedraw()
  }
  /** Pointer moved (the grabbed people already follow it). `shift` = Shift
   *  held: the opposite of the viewer's default drop (push ↔ new lane). */
  function moveDrag(shift) {
    replan(inserting(shift))
  }
  // Ease the displaced people toward their planned lanes (and back home when
  // the plan lets them go) — plain object writes, one ticked() per frame.
  function loop() {
    if (!dr || dr.raf) return
    const tick = () => {
      if (!dr) return
      dr.raf = 0
      const k = o.reduced() ? 1 : 0.32
      let busy = false
      for (const h of dr.home) {
        const l = dr.plan.get(h.n.id)
        const tx = l == null ? h.x : laneX(l, dr.w)
        const d = tx - h.n.x
        if (Math.abs(d) < 0.3) {
          if (d) h.n.x = h.n.fx = tx
          continue
        }
        h.n.x += d * k
        h.n.fx = h.n.x
        busy = true
      }
      o.ticked()
      if (busy) dr.raf = requestAnimationFrame(tick)
    }
    dr.raf = requestAnimationFrame(tick)
  }
  /** The drop: id → {x, y} for everyone who should glide onto a lane (the
   *  dragged people at their final heights — Generations resolves rows first). */
  function endDrag(shift) {
    if (!dr) return null
    dr.key = '' // final heights may differ from the preview's (rows resolved)
    replan(inserting(shift))
    const d = dr
    if (d.raf) cancelAnimationFrame(d.raf)
    dr = null
    const moved = new Map()
    for (const { n } of d.offs) moved.set(n.id, { x: laneX(d.plan.get(n.id), d.w), y: n.y })
    for (const h of d.home) {
      const l = d.plan.get(h.n.id)
      const x = l == null ? h.x : laneX(l, d.w)
      moved.set(h.n.id, { x, y: h.n.y })
    }
    ctx.renderer?.requestRedraw()
    return moved
  }
  /** The drag was dropped without a move, or the graph rebuilt under it. */
  function cancelDrag() {
    if (!dr) return
    const d = dr
    if (d.raf) cancelAnimationFrame(d.raf)
    dr = null
    let moved = false
    for (const h of d.home) {
      if (h.n.x !== h.x) {
        h.n.x = h.n.fx = h.x
        moved = true
      }
    }
    if (moved) o.ticked()
    ctx.renderer?.requestRedraw()
  }
  const dragging = () => !!dr

  // ── overlay: the stripes + the lane a drop will land in ──
  function overlay() {
    if (!active.value || !ctx.nodesData.length) return null
    const w = dr ? dr.w : widthOf(cfg.value)
    let y0 = Infinity,
      y1 = -Infinity
    const lanes = []
    for (const n of ctx.nodesData) {
      if (n.y < y0) y0 = n.y
      if (n.y > y1) y1 = n.y
      lanes.push(laneOf(n.x, w))
    }
    const span = laneSpan(lanes)
    if (!span) return null
    const pad = radius() * 2 + 90
    return {
      w,
      lo: span[0] - 1,
      hi: span[1] + 1,
      y0: y0 - pad,
      y1: y1 + pad,
      dragging: !!dr,
      target: dr?.target ? { lane: dr.target.lane, dir: dr.target.dir, insert: dr.insert } : null
    }
  }

  return {
    cfg,
    keep,
    setKeep,
    insertDrops,
    setInsertDrops,
    supported,
    active,
    read,
    toggle,
    setOn,
    setWidth,
    tidy,
    snapTargets,
    seatNewcomers,
    beginDrag,
    moveDrag,
    endDrag,
    cancelDrag,
    dragging,
    overlay
  }
}
