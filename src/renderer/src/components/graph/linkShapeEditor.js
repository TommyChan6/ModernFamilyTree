// Break points on graph links — the interaction side (GraphCanvas hands it
// pointer / key / menu events; the math is pure in linkPath.ts, the drawing in
// webgl/linkShapeDraw.js).
//
// Where it works:
//   • Shape mode (Edit pill / action wheel kind 'shape'): hover a line → it glows
//     and a ghost "+" shows where a point would go; press inserts one and drags it.
//     Points of the line you last touched show as handles.
//   • Outside the mode, a SELECTED line that already has points shows its handles
//     (drag / double-click / Alt-click / right-click work there too).
// Gestures: drag a handle (magnetic snapping to 0/45/90° segments and to
// neighbours / node centres, with guides — Alt turns it off), double-click =
// smooth ↔ corner (the line morphs), Alt-click or Delete/Backspace = remove,
// arrows nudge the selected point (1 world unit, Shift = 10), right-click = menu. Each gesture is ONE arrangement undo step ('curve').
//
// Points live in the scene bag's `curves` map beside the bezier handles:
// `curves[relId] = { p: [[u, v, kind]…], s: person_a_id }` (linkPath.ts). A link
// with points overrides the automatic route (linkRouting.routePoints) under every
// line type. The hot path stays outside Vue: everything here is plain state, and
// a small rAF loop runs only while a morph tweens.

import {
  readShape,
  shapeRecord,
  fromFrame,
  toFrame,
  densePath,
  nearestOnPolyline,
  insertIndexAt,
  insertPoint,
  straightenShape,
  snapPoint,
  captureFrame,
  easeInOut,
  SHAPE_MAX_POINTS
} from './linkPath'
import { routePoints, linkSegments } from './linkRouting.js'
import { worldToScreen, screenToWorld } from './webgl/coords.js'
import { openContextMenu } from '../../lib/contextMenu'
import { docsEntry } from '../../lib/menus'

const HANDLE_PICK = 11 // px — a handle grabs within this radius
const SNAP_PX = 7 // px — snapping tolerance
const MORPH_MS = 260
const TOGGLE_MS = 340
const POP_STAGGER = 28 // ms between handles popping in
const NUDGE_IDLE = 600 // ms — arrow presses this close together are ONE undo step
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
// Modifiers that may ride along within one nudge burst (Ctrl ends it: Ctrl+Z).
const QUIET_KEYS = new Set(['Shift', 'Alt', 'AltGraph', 'Meta', 'CapsLock'])

const xy = (n) => ({ x: n.x || 0, y: n.y || 0 })

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * deps: {
 *   store, t, getLinks(), getNodes(), getCurves(), getTransform(), getRenderer(),
 *   overlayEl(), clientToWorld(x, y), pickLink(w) (time-hidden filtered),
 *   pickNode(w), nodeRadius(n) (drawn rim, world units),
 *   capture() → memento, record(memento), persist(),
 *   reshape() (a line changed shape: re-tessellate + re-pick + redraw),
 *   redraw() (only the overlay changed),
 *   modeOn() (shape mode active, flat graph, editable), enabled() (flat + editable),
 *   onEnterMode(link) (switch the Edit mode to Shape), flash(icon, text)
 * }
 */
export function createLinkShapeEditor(deps) {
  const { store, t } = deps
  let focusId = null // the line whose handles show (shape mode)
  let hoverId = null // the line under the pointer (shape mode)
  let ghost = null // { x, y, born } — the "+" insertion marker, world coords
  let hot = null // { id, i } — handle under the pointer
  let sel = null // { id, i } — the selected point
  let drag = null
  let guides = [] // live snap guides [{ kind, a, b, born }]
  let dying = [] // guides fading out [{ …, died }]
  const born = new Map() // link id → per-point appear times (the spring pop)
  const morphing = new Set() // links with a live d._morph
  const toggles = [] // [{ d, i, from, to, t0 }] — sharpness tweens
  let raf = 0
  let nudge = null // { id, before, timer } — an arrow-key burst in progress

  const gs = () => store.graphSettings
  const now = () => performance.now()
  const linkById = (id) => (id ? deps.getLinks().find((l) => l.id === id) || null : null)
  const live = (d) => d && typeof d.source === 'object' && typeof d.target === 'object'

  // ── Stamping (GraphCanvas.applyCurves) ──────────────────────────────────────
  /** Put the stored points on a live link. True when it has points (the caller
   *  then skips its bezier handles). */
  function stamp(d, rec) {
    const pts = readShape(rec, d.person_a_id)
    if (!pts) {
      d._shape = null
      return false
    }
    d._shape = { pts, sharp: pts.map((p) => p[2]) }
    return true
  }

  function write(d) {
    const curves = deps.getCurves()
    if (d._shape?.pts.length) curves[d.id] = shapeRecord(d._shape.pts, d.person_a_id)
    else delete curves[d.id]
  }

  // ── Which line is being edited ──────────────────────────────────────────────
  function activeLink() {
    if (!deps.enabled()) return null
    let d = null
    if (deps.modeOn()) d = linkById(focusId)
    else {
      d = linkById(store.relPopup?.rel?.id)
      if (d && !d._shape) d = null
    }
    return live(d) ? d : null
  }
  /** Lines whose handles are drawn: the active one, plus (in the mode) a hovered
   *  shaped line as a preview. */
  function shownLinks() {
    const a = activeLink()
    const out = a ? [a] : []
    if (deps.modeOn() && hoverId && hoverId !== a?.id) {
      const h = linkById(hoverId)
      if (live(h) && h._shape) out.push(h)
    }
    return out
  }

  function handlesOf(d) {
    const S = xy(d.source),
      T = xy(d.target)
    return d._shape ? d._shape.pts.map((p) => fromFrame(S, T, p[0], p[1])) : []
  }

  function pickHandle(clientX, clientY) {
    const el = deps.overlayEl()
    if (!el) return null
    const r = el.getBoundingClientRect()
    const px = clientX - r.left,
      py = clientY - r.top
    const tr = deps.getTransform()
    let best = null,
      bestD = HANDLE_PICK
    for (const d of shownLinks()) {
      handlesOf(d).forEach((h, i) => {
        const s = worldToScreen(h.x, h.y, tr)
        const dist = Math.hypot(s.x - px, s.y - py)
        if (dist < bestD) {
          bestD = dist
          best = { d, i }
        }
      })
    }
    return best
  }

  // ── Animation: morphs + sharpness tweens + the overlay's pops ──────────────
  function beginMorph(d) {
    if (reducedMotion() || !live(d)) return
    const S = xy(d.source),
      T = xy(d.target)
    const { points } = routePoints(d, gs(), linkSegments(d))
    d._morph = { from: captureFrame(points, S, T, 48), k: 0, t0: now() }
    morphing.add(d)
    loop()
  }

  function tweenSharp(d, i, to) {
    if (!d._shape) return
    for (let q = toggles.length - 1; q >= 0; q--)
      if (toggles[q].d === d && toggles[q].i === i) toggles.splice(q, 1)
    if (reducedMotion()) {
      d._shape.sharp[i] = to
      return
    }
    toggles.push({ d, i, from: d._shape.sharp[i] ?? 0, to, t0: now() })
    loop()
  }

  function dropTweens(d) {
    for (let q = toggles.length - 1; q >= 0; q--) if (toggles[q].d === d) toggles.splice(q, 1)
    if (d._shape) d._shape.sharp = d._shape.pts.map((p) => p[2])
  }

  function loop() {
    if (!raf) raf = requestAnimationFrame(step)
  }
  function step() {
    raf = 0
    const tn = now()
    for (const d of morphing) {
      const k = (tn - d._morph?.t0) / MORPH_MS
      if (!d._morph || !(k < 1)) {
        d._morph = null
        morphing.delete(d)
      } else d._morph.k = easeInOut(k)
    }
    for (let q = toggles.length - 1; q >= 0; q--) {
      const a = toggles[q]
      const k = (tn - a.t0) / TOGGLE_MS
      if (!a.d._shape || a.i >= a.d._shape.sharp.length) {
        toggles.splice(q, 1)
        continue
      }
      a.d._shape.sharp[a.i] = a.from + (a.to - a.from) * easeInOut(Math.min(1, k))
      if (k >= 1) toggles.splice(q, 1)
    }
    deps.reshape()
    if (morphing.size || toggles.length) raf = requestAnimationFrame(step)
  }

  // Appear times for a line's handles (the spring pop): staggered on first show.
  function bornOf(d) {
    const n = d._shape?.pts.length || 0
    let b = born.get(d.id)
    if (!b) {
      const t0 = now()
      b = Array.from({ length: n }, (_, i) => t0 + i * POP_STAGGER)
      born.set(d.id, b)
    }
    while (b.length < n) b.push(now())
    if (b.length > n) b.length = n
    return b
  }

  // ── Edits (each one ONE undo step) ──────────────────────────────────────────
  /** An arrow-key burst ends: its moves become one undo step. */
  function settle() {
    if (!nudge) return
    const n = nudge
    nudge = null
    clearTimeout(n.timer)
    deps.record(n.before)
    deps.persist()
  }
  /** The before-memento of a gesture (a pending nudge burst is recorded first). */
  function capture() {
    settle()
    return deps.capture()
  }

  function commit(before) {
    deps.record(before)
    deps.persist()
    deps.reshape()
  }

  function insertAt(d, w) {
    const S = xy(d.source),
      T = xy(d.target)
    let at = 0,
      p
    if (d._shape) {
      const ctrl = handlesOf(d)
      const dense = densePath(S, T, ctrl, d._shape.sharp)
      const near = nearestOnPolyline(dense.pts, w)
      at = insertIndexAt(dense.knots, near.s)
      p = { x: near.x, y: near.y }
    } else {
      const { points } = routePoints(d, gs(), linkSegments(d))
      const near = nearestOnPolyline(points, w)
      p = { x: near.x, y: near.y }
    }
    const pts = d._shape?.pts || []
    if (pts.length >= SHAPE_MAX_POINTS) {
      deps.flash('lock', t('graph.shape.flash.full', { n: SHAPE_MAX_POINTS }))
      return -1
    }
    beginMorph(d)
    const [u, v] = toFrame(S, T, p)
    const next = insertPoint(pts, at, u, v, 0)
    const sharp = d._shape ? [...d._shape.sharp] : []
    sharp.splice(at, 0, 0)
    d._shape = { pts: next, sharp }
    d._curve = null
    const b = bornOf(d)
    b.splice(Math.min(at, b.length), 0, now())
    b.length = next.length
    write(d)
    return at
  }

  function removePoint(d, i, gesture = true) {
    if (!d._shape || i < 0 || i >= d._shape.pts.length) return
    const before = gesture ? capture() : null
    beginMorph(d)
    dropTweens(d)
    const pts = d._shape.pts.filter((_, q) => q !== i)
    const b = born.get(d.id)
    if (b) b.splice(i, 1)
    d._shape = pts.length ? { pts, sharp: pts.map((p) => p[2]) } : null
    write(d)
    if (sel?.id === d.id) sel = d._shape ? { id: d.id, i: Math.min(i, pts.length - 1) } : null
    hot = null
    if (gesture) commit(before)
    else deps.reshape()
  }

  function setKind(d, i, kind) {
    if (!d._shape || !d._shape.pts[i] || d._shape.pts[i][2] === kind) return
    const before = capture()
    const pts = d._shape.pts.map((p, q) => (q === i ? [p[0], p[1], kind] : p))
    d._shape = { pts, sharp: d._shape.sharp.slice() }
    tweenSharp(d, i, kind)
    write(d)
    commit(before)
  }

  function straighten(d) {
    if (!live(d)) return
    const before = capture()
    beginMorph(d)
    dropTweens(d)
    const pts = straightenShape(d._shape?.pts || [])
    d._shape = { pts, sharp: pts.map((p) => p[2]) }
    d._curve = null
    write(d)
    commit(before)
  }

  function reset(d) {
    if (!live(d)) return
    const curves = deps.getCurves()
    if (!curves[d.id] && !d._shape) return
    const before = capture()
    beginMorph(d)
    dropTweens(d)
    delete curves[d.id]
    d._shape = null
    d._curve = null
    born.delete(d.id)
    if (sel?.id === d.id) sel = null
    commit(before)
    deps.flash('rotate-ccw', t('graph.flash.curveReset'))
  }

  // ── Snapping while a point drags ────────────────────────────────────────────
  function snapFor(d, i, p) {
    const S = xy(d.source),
      T = xy(d.target)
    const hs = handlesOf(d)
    const neighbours = [i > 0 ? hs[i - 1] : S, i < hs.length - 1 ? hs[i + 1] : T]
    const align = []
    hs.forEach((h, q) => {
      if (q !== i && q !== i - 1 && q !== i + 1) align.push(h)
    })
    if (i > 0) align.push(S)
    if (i < hs.length - 1) align.push(T)
    // node centres on screen (the people a line is routed around)
    const tr = deps.getTransform()
    const el = deps.overlayEl()
    const W = el?.clientWidth || 2000,
      H = el?.clientHeight || 2000
    for (const n of deps.getNodes()) {
      if (n === d.source || n === d.target) continue
      const s = worldToScreen(n.x, n.y, tr)
      if (s.x < -40 || s.y < -40 || s.x > W + 40 || s.y > H + 40) continue
      align.push(n)
    }
    const k = (tr?.k || 1) * Math.max(0.35, tr?.sx ?? 1)
    const snap = snapPoint(p, { neighbours, align, tol: SNAP_PX / k })
    // A guide anchored on a person stops at their rim (no marker over the face).
    for (const g of snap.guides) {
      const n = [d.source, d.target, ...align].find(
        (q) => q.id != null && Math.abs(q.x - g.a.x) < 1e-6 && Math.abs(q.y - g.a.y) < 1e-6
      )
      if (n) g.rim = deps.nodeRadius?.(n) || n.radius || 20
    }
    return snap
  }

  function setGuides(next) {
    const tn = now()
    const key = (g) => `${g.kind}:${Math.round(g.a.x)}:${Math.round(g.a.y)}`
    const old = new Map(guides.map((g) => [key(g), g]))
    const kept = new Set()
    guides = next.map((g) => {
      const k = key(g)
      kept.add(k)
      return { ...g, born: old.get(k)?.born ?? tn }
    })
    for (const [k, g] of old) if (!kept.has(k)) dying.push({ ...g, died: tn })
  }

  // ── Pointer events ──────────────────────────────────────────────────────────
  /** Press: a handle (drag / Alt-click remove), or in Shape mode a line (insert
   *  + drag). True = consumed. Runs BEFORE the Alt-tilt and node drag. */
  function pointerDown(e) {
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || !deps.enabled()) return false
    const h = pickHandle(e.clientX, e.clientY)
    const w = deps.clientToWorld(e.clientX, e.clientY)
    if (h) {
      if (e.altKey) {
        removePoint(h.d, h.i)
        return true
      }
      if (deps.modeOn()) focusId = h.d.id
      sel = { id: h.d.id, i: h.i }
      const p = handlesOf(h.d)[h.i]
      startDrag(e, h.d, h.i, { x: p.x - w.x, y: p.y - w.y }, capture(), false)
      return true
    }
    if (!deps.modeOn() || e.altKey) return false
    if (deps.pickNode(w)) return false // people stay draggable in the mode
    const d = deps.pickLink(w)
    if (!d || !live(d)) {
      // empty canvas: let go of the line
      if (focusId || sel) {
        focusId = null
        sel = null
        deps.redraw()
      }
      return false
    }
    const before = capture()
    focusId = d.id
    const i = insertAt(d, w)
    if (i < 0) return true
    sel = { id: d.id, i }
    startDrag(e, d, i, { x: 0, y: 0 }, before, true)
    // the drag will start from the inserted point, exactly on the line
    const p = handlesOf(d)[i]
    drag.grab = { x: p.x - w.x, y: p.y - w.y }
    deps.reshape()
    return true
  }

  function startDrag(e, d, i, grab, before, inserted) {
    drag = { d, i, grab, before, inserted, moved: false, downX: e.clientX, downY: e.clientY }
    try {
      deps.overlayEl()?.setPointerCapture(e.pointerId)
    } catch {
      /* not capturable — fine */
    }
  }

  function pointerMove(e) {
    if (!drag) return false
    if (!drag.moved && Math.hypot(e.clientX - drag.downX, e.clientY - drag.downY) > 2)
      drag.moved = true
    if (!drag.moved) return true
    const d = drag.d
    if (!d._shape || !live(d)) return true
    const w = deps.clientToWorld(e.clientX, e.clientY)
    let p = { x: w.x + drag.grab.x, y: w.y + drag.grab.y }
    if (!e.altKey) {
      const s = snapFor(d, drag.i, p)
      p = { x: s.x, y: s.y }
      setGuides(s.guides)
    } else setGuides([])
    const [u, v] = toFrame(xy(d.source), xy(d.target), p)
    const pts = d._shape.pts.slice()
    pts[drag.i] = [u, v, pts[drag.i][2]]
    d._shape = { pts, sharp: d._shape.sharp }
    write(d)
    deps.reshape()
    return true
  }

  function pointerUp() {
    if (!drag) return false
    const g = drag
    drag = null
    setGuides([])
    if (g.moved || g.inserted) commit(g.before)
    else deps.redraw()
    return true
  }

  /** Hover: lights a handle (returns the cursor), or in Shape mode tracks the
   *  ghost "+" on the line under the pointer (returns null — GraphCanvas still
   *  runs its own bond hover so the line glows). */
  function hover(e) {
    if (drag) return 'grabbing'
    if (!deps.enabled()) return null
    const h = pickHandle(e.clientX, e.clientY)
    const nh = h ? { id: h.d.id, i: h.i } : null
    if (nh?.id !== hot?.id || nh?.i !== hot?.i) {
      hot = nh
      deps.redraw()
    }
    if (!deps.modeOn()) return h ? 'grab' : null
    const w = deps.clientToWorld(e.clientX, e.clientY)
    let d = h ? h.d : deps.pickNode(w) ? null : deps.pickLink(w)
    if (d && !live(d)) d = null
    if ((d?.id || null) !== hoverId) {
      hoverId = d?.id || null
      ghost = null
      deps.redraw()
    }
    if (h) {
      if (ghost) {
        ghost = null
        deps.redraw()
      }
      return 'grab'
    }
    if (d && (d._shape?.pts.length || 0) < SHAPE_MAX_POINTS) {
      const { points } = routePoints(d, gs(), linkSegments(d))
      const near = nearestOnPolyline(points, w)
      ghost = { x: near.x, y: near.y, born: ghost?.born ?? now() }
      deps.redraw()
    } else if (ghost) {
      ghost = null
      deps.redraw()
    }
    return null
  }

  function leave() {
    if (hot || ghost || hoverId) {
      hot = null
      ghost = null
      hoverId = null
      deps.redraw()
    }
  }

  /** Double-click a handle: smooth ↔ corner. */
  function dblClick(e) {
    if (!deps.enabled()) return false
    const h = pickHandle(e.clientX, e.clientY)
    if (!h) return false
    const k = h.d._shape.pts[h.i][2]
    setKind(h.d, h.i, k ? 0 : 1)
    sel = { id: h.d.id, i: h.i }
    return true
  }

  /** Arrows nudge the selected point by 1 world unit (Shift = 10) in the
   *  direction it moves ON SCREEN (so tilt / turn are honoured); presses closer
   *  than NUDGE_IDLE make one undo step. */
  function nudgeKey(e, dir) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    if (!sel || !deps.enabled() || drag) return false
    const d = activeLink()
    if (!d || d.id !== sel.id || !d._shape?.pts[sel.i]) return false
    e.preventDefault()
    const tr = deps.getTransform()
    const p = handlesOf(d)[sel.i]
    const s = worldToScreen(p.x, p.y, tr)
    const q = screenToWorld(s.x + dir[0] * 10, s.y + dir[1] * 10, tr)
    const dx = q.x - p.x,
      dy = q.y - p.y
    const len = Math.hypot(dx, dy) || 1
    const step = e.shiftKey ? 10 : 1
    if (nudge?.id !== d.id) {
      settle()
      nudge = { id: d.id, before: deps.capture(), timer: 0 }
    }
    clearTimeout(nudge.timer)
    nudge.timer = setTimeout(settle, NUDGE_IDLE)
    const [u, v] = toFrame(xy(d.source), xy(d.target), {
      x: p.x + (dx / len) * step,
      y: p.y + (dy / len) * step
    })
    const pts = d._shape.pts.slice()
    pts[sel.i] = [u, v, pts[sel.i][2]]
    d._shape = { pts, sharp: d._shape.sharp }
    write(d)
    deps.reshape()
    return true
  }

  /** Delete / Backspace removes the selected point; arrows nudge it. Any other
   *  key ends a nudge burst (so Ctrl+Z sees it as its own step). */
  function keyDown(e) {
    const dir = ARROWS[e.key]
    if (dir) return nudgeKey(e, dir)
    if (!QUIET_KEYS.has(e.key)) settle()
    if (e.key !== 'Delete' && e.key !== 'Backspace') return false
    if (!sel || !deps.enabled() || drag) return false
    const d = activeLink()
    if (!d || d.id !== sel.id || !d._shape) return false
    e.preventDefault()
    removePoint(d, sel.i)
    return true
  }

  // ── Menus ───────────────────────────────────────────────────────────────────
  function pointMenu(e, d, i) {
    const kind = d._shape.pts[i][2]
    sel = { id: d.id, i }
    deps.redraw()
    return openContextMenu(
      e,
      [
        {
          id: 'corner',
          label: t('graph.shape.menu.corner'),
          icon: 'corner-down-right',
          checked: kind === 1,
          run: () => setKind(d, i, 1)
        },
        {
          id: 'smooth',
          label: t('graph.shape.menu.smooth'),
          icon: 'spline',
          checked: kind === 0,
          run: () => setKind(d, i, 0)
        },
        {
          id: 'remove',
          label: t('graph.shape.menu.remove'),
          icon: 'circle-minus',
          kbd: 'Del',
          run: () => removePoint(d, i)
        },
        { separator: true },
        ...lineItems(d),
        { separator: true },
        docsEntry('graph-edit#shape')
      ],
      { title: t('graph.shape.menu.pointTitle', { n: i + 1 }), icon: 'spline' }
    )
  }

  function lineItems(d) {
    const shaped = !!(deps.getCurves()[d.id] || d._shape)
    return [
      {
        id: 'straighten',
        label: t('graph.shape.menu.straighten'),
        icon: 'minus',
        run: () => straighten(d)
      },
      shaped && {
        id: 'reset',
        label: t('graph.shape.menu.reset'),
        icon: 'rotate-ccw',
        run: () => reset(d)
      }
    ]
  }

  /** Right-click a handle → the point menu. True = handled. */
  function contextMenu(e) {
    if (!deps.enabled()) return false
    const h = pickHandle(e.clientX, e.clientY)
    if (!h) return false
    return pointMenu(e, h.d, h.i)
  }

  /** Extra verbs for the bond menu (GraphCanvas.openBondMenu). */
  function bondMenuItems(link) {
    if (!deps.enabled()) return []
    const d = linkById(link.id)
    if (!live(d)) return []
    return [
      !deps.modeOn() && {
        id: 'shape',
        label: t('graph.shape.menu.edit'),
        icon: 'spline',
        run: () => {
          deps.onEnterMode()
          focusId = d.id
          deps.redraw()
        }
      },
      ...lineItems(d)
    ]
  }

  /** zoomFilter: would this press be ours (so d3 must not pan)? */
  function wantsPress(e) {
    if (!deps.enabled() || e.altKey) return false
    if (pickHandle(e.clientX, e.clientY)) return true
    if (!deps.modeOn()) return false
    const w = deps.clientToWorld(e.clientX, e.clientY)
    return !deps.pickNode(w) && !!deps.pickLink(w)
  }

  // ── What the overlay draws ──────────────────────────────────────────────────
  function overlayOpts() {
    const tn = now()
    dying = dying.filter((g) => tn - g.died < 200)
    const shown = shownLinks()
    if (!shown.length && !ghost && !dying.length) {
      if (born.size) born.clear()
      return null
    }
    const a = shown[0]
    const links = shown.map((d) => {
      const isActive = d === a
      const S = xy(d.source),
        T = xy(d.target)
      return {
        id: d.id,
        active: isActive,
        path: isActive && deps.modeOn() ? routePoints(d, gs(), linkSegments(d)).points : null,
        pts: d._shape.pts.map((p, i) => ({
          ...fromFrame(S, T, p[0], p[1]),
          sharp: d._shape.sharp[i] ?? p[2],
          hot: hot?.id === d.id && hot.i === i,
          sel: sel?.id === d.id && sel.i === i
        })),
        born: bornOf(d)
      }
    })
    // forget pop times of lines no longer shown (they pop again next time)
    for (const id of born.keys()) if (!shown.some((d) => d.id === id)) born.delete(id)
    return {
      links,
      ghost: deps.modeOn() && ghost && !hot && !drag ? ghost : null,
      guides,
      dying,
      reduced: reducedMotion()
    }
  }

  /** The Edit mode changed (or a scene / data reload): start clean. */
  function reset_() {
    settle()
    focusId = null
    hoverId = null
    ghost = null
    hot = null
    sel = null
    drag = null
    guides = []
    dying = []
    born.clear()
  }

  function dispose() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    reset_()
  }

  return {
    stamp,
    pointerDown,
    pointerMove,
    pointerUp,
    hover,
    leave,
    dblClick,
    keyDown,
    contextMenu,
    bondMenuItems,
    wantsPress,
    overlayOpts,
    reset: reset_,
    dispose,
    /** For the HUD: a point is selected. */
    hasSelection: () => !!sel,
    dragging: () => !!drag,
    focus(id) {
      focusId = id
      deps.redraw()
    }
  }
}
