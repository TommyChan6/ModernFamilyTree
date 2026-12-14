// The Fan layout type's glue between GraphCanvas and the pure math
// (graph/fanLayout.ts) + the overlay drawer (webgl/fanGuidesDraw.js).
//
// One person holds the fan (per scene: `layouts.fan.config.mainId`, with the
// span / descendants / compact choices beside it). Entering Fan unfolds the
// tree like a hand fan: every ancestor folds onto the fan's closed rib at
// their own ring and sweeps out to their wedge, generation by generation,
// while the plate's arcs draw on with them. Re-centring glides everyone round
// the new hub. Arrangement only — every change is one journal step, so undo
// and tree visits (read-only) behave like Spotlight.
import { ref, computed, watch } from 'vue'
import * as d3 from 'd3'
import { computeFanLayout, defaultFanCentre, fanSlotAt, fanPath, FAN_SPANS } from './fanLayout'
import { addRelative } from '../../lib/menus'

const ENTER_DURATION = 620
const ENTER_STAGGER = 420
const SWEEP_SPLIT = 0.34

export function useFanMode(deps) {
  const {
    store,
    ctx,
    kinship,
    tr,
    workingOf,
    activeSceneId,
    activeScene,
    currentMode,
    areaSize,
    animate,
    cancelAnimation,
    hasSnapshot,
    snapshotMode,
    reapplyDrag,
    markNodeStyles,
    markLinkStyles,
    captureLayoutState,
    switchMode,
    flash,
    removeYearLine,
    spotlightMainId,
    pathActive,
    reducedMotion
  } = deps

  const fanMain = ref(null)
  const fanPickerOpen = ref(false)
  const fanActive = computed(() => currentMode.value === 'fan')
  // The HUD's view of the scene's choices (the working copy isn't reactive).
  const fanCfg = ref({ span: 180, descendants: null, compact: true })
  const fanHasKids = computed(
    () => !!fanMain.value && (kinship.index.value.children.get(fanMain.value) || []).length > 0
  )
  const fanShowsDescendants = computed(() => {
    const c = fanCfg.value
    if (c.span >= 360) return false
    return c.descendants == null ? fanHasKids.value : !!c.descendants
  })

  let res = null // the last FanResult — the overlay's geometry
  let intro = null // the draw-on clock for the guides
  let hoverSlot = null
  let galleryRank = 1 // the gallery opens after the outermost ring
  // The hub swells a little; the gallery waits in the wings, dimmer.
  const HUB_SCALE = 1.22
  const CROWD = 40 // a gallery bigger than this packs small and quiet
  const CROWD_SIZE = 0.55

  const alive = (id) => !!id && store.persons.some((p) => p.id === id)

  function readCfg() {
    const c = workingOf(activeSceneId.value, 'fan')?.config || {}
    const span = FAN_SPANS.includes(c.span) ? c.span : 180
    fanCfg.value = {
      span,
      descendants: c.descendants === true || c.descendants === false ? c.descendants : null,
      compact: c.compact !== false
    }
    return fanCfg.value
  }

  /** The scene's hub: its saved choice, else the selection, else the
   *  Spotlight lead, else the person with the deepest ancestry. */
  function resolveMain() {
    const w = workingOf(activeSceneId.value, 'fan')
    let id = w?.config?.mainId
    if (!alive(id)) {
      const spot = workingOf(activeSceneId.value, 'spotlight')?.config?.mainId
      id = alive(store.selectedPersonId)
        ? store.selectedPersonId
        : alive(spot)
          ? spot
          : alive(spotlightMainId?.value)
            ? spotlightMainId.value
            : defaultFanCentre(
                kinship.index.value,
                store.persons.map((p) => p.id)
              )
    }
    if (w && id) w.config.mainId = id
    fanMain.value = id || null
    readCfg()
    return fanMain.value
  }

  function targetsFor(mainId) {
    const { width, height } = areaSize(ctx.containerRef)
    const R = store.graphSettings.nodeRadius || 22
    const cfg = readCfg()
    const gt = new Map(store.persons.map((p) => [p.id, p.gender_t]))
    res = computeFanLayout(
      ctx.nodesData.map((n) => n.id),
      mainId,
      kinship.index.value,
      {
        cx: width / 2,
        cy: height / 2,
        span: cfg.span,
        descendants: cfg.descendants,
        compact: cfg.compact,
        base: R * 6.2,
        ringGap: R * 4.4,
        spacing: R * 4.1,
        gallerySpacing: R * 2.7,
        crowd: CROWD,
        crowdSpacing: R * 1.55,
        genderOf: (id) => gt.get(id)
      }
    )
    galleryRank = res.rings.reduce((m, r) => Math.max(m, r.gen), 0) + 1
    return res.targets
  }

  // Each person's place in the opening wave: the hub, then ring by ring
  // (ancestors and descendants side by side), the gallery last.
  function rankOf(id) {
    const g = res?.genOf[id]
    if (g == null) return galleryRank
    return res.kinOf[id] ? 1 : Math.abs(g) // siblings / spouses open with the parents
  }

  /** The animation options: the fan unfolding ('enter') or gliding round a
   *  new hub ('glide'). */
  function motion(kind) {
    const mainId = fanMain.value
    if (reducedMotion()) {
      intro = null
      return { ease: d3.easeCubicOut, duration: 160 }
    }
    // the same normalisation useGraphAnimation applies to staggerBy
    let hi = 1
    for (const n of ctx.nodesData) hi = Math.max(hi, rankOf(n.id))
    const lo = 0
    const centreT = () => ctx.motionTargets?.[mainId] || { x: 0, y: 0 }
    const sweepFor = (id) => {
      const g = res?.genOf[id]
      if (kind !== 'enter' || !g) return null
      return { fold: g > 0 ? res.axis : res.descAxis, to: res.angleOf[id] }
    }
    intro =
      kind === 'enter'
        ? {
            start: performance.now(),
            duration: ENTER_DURATION,
            stagger: ENTER_STAGGER,
            split: SWEEP_SPLIT,
            lo,
            hi
          }
        : null
    // The camera frames the fan + the hub's generation beside it; the
    // gallery waits just outside, a scroll away. Headroom above for the HUD.
    let fit
    if (res) {
      const b = res.bounds
      const R = store.graphSettings.nodeRadius || 22
      fit = [
        { x: b.minX, y: b.minY - (b.maxY - b.minY) * 0.1 - R },
        { x: b.maxX, y: b.maxY + R }
      ]
    }
    return {
      ease: kind === 'enter' ? d3.easeBackOut.overshoot(0.7) : d3.easeCubicInOut,
      duration: kind === 'enter' ? ENTER_DURATION : 560,
      stagger: kind === 'enter' ? ENTER_STAGGER : 120,
      staggerBy: (n) => rankOf(n.id),
      path: (n, s, e, t) => fanPath(s, e, centreT(), t, sweepFor(n.id), SWEEP_SPLIT),
      fit
    }
  }

  function land() {
    ctx.nodesData.forEach((n) => {
      n.fx = n.x
      n.fy = n.y
    })
    snapshotMode()
    reapplyDrag()
  }

  function enterFanMode() {
    ctx.simulation.stop()
    removeYearLine()
    const mainId = resolveMain()
    if (!mainId || !ctx.containerRef) return
    // The plate always comes from a fresh pass; a saved arrangement keeps
    // everyone where they were left (newcomers take their slot).
    const fresh = targetsFor(mainId)
    const targets = hasSnapshot() ? { ...fresh, ...ctx.activeSnapshot } : fresh
    animate(targets, land, motion('enter'))
    markNodeStyles()
    markLinkStyles()
  }

  /** Re-run the fan from scratch (refresh, a new hub, a new span). */
  function layoutFan(kind = 'enter') {
    const mainId = resolveMain()
    if (!mainId || !ctx.containerRef) return
    cancelAnimation()
    ctx.simulation.stop()
    animate(targetsFor(mainId), land, motion(kind))
    markNodeStyles()
    markLinkStyles()
  }

  /** Hand the fan to someone (switching the scene to Fan if needed). */
  function setFanCentre(id) {
    if (!alive(id) || !activeScene.value) return
    fanPickerOpen.value = false
    store.recordLayoutStep(captureLayoutState(), 'layout')
    const w = workingOf(activeSceneId.value, 'fan')
    const was = w.config.mainId
    w.config.mainId = id
    w.positions = {}
    if (!fanActive.value) switchMode('fan')
    else layoutFan(was && was !== id ? 'glide' : 'enter')
    flash('rainbow', tr('graph.fan.takes', { name: kinship.personName(id) }))
  }

  /** Change the span / descendants / compact choice — the fan re-opens. */
  function setFanConfig(patch) {
    if (!activeScene.value || !fanActive.value) return
    store.recordLayoutStep(captureLayoutState(), 'layout')
    const w = workingOf(activeSceneId.value, 'fan')
    w.config = { ...(w.config || {}), ...patch }
    w.positions = {}
    layoutFan('enter')
  }

  // Entering / leaving Fan restyles everyone (the gallery's dimming).
  watch(fanActive, () => {
    markNodeStyles()
    markLinkStyles()
  })

  // The hub was deleted → someone else holds the fan.
  watch(
    () => store.persons.length,
    () => {
      if (fanActive.value && fanMain.value && !alive(fanMain.value)) layoutFan()
    }
  )

  const nodeById = () => {
    const m = new Map()
    for (const n of ctx.nodesData) m.set(n.id, n)
    return m
  }

  /** What the overlay draws for Fan (null when it's not the layout). */
  function fanOverlay() {
    if (!fanActive.value || !fanMain.value || !res || pathActive.value) return null
    const hub = ctx.nodesData.find((x) => x.id === fanMain.value)
    if (!hub) return null
    if (intro && performance.now() > intro.start + intro.duration + intro.stagger + 200) {
      intro = null
    }
    let byId = null
    return {
      x: hub.x,
      y: hub.y,
      res,
      intro,
      reduced: reducedMotion(),
      look: {
        theme: store.theme,
        light: store.isLightTheme,
        ink: ctx.renderer?.overlay?.ink || null,
        accent: store.accent
      },
      colorOf: (id) => kinship.personColor(id),
      posOf: (id) => {
        byId = byId || nodeById()
        return byId.get(id) || null
      },
      hover: hoverSlot,
      hoverText: fanHoverTitle(),
      readOnly: store.readOnly,
      hubId: fanMain.value,
      hubRadius: store.graphSettings.nodeRadius || 22,
      hubScale: HUB_SCALE,
      // names: the captions keep clear of them
      nameOf: (id) => kinship.personName(id),
      labelSize: store.graphSettings.labelSize,
      showLabels: store.graphSettings.showLabels,
      galleryRadius: (store.graphSettings.nodeRadius || 22) * (crowded() ? CROWD_SIZE : 1)
    }
  }

  const crowded = () => !!res && res.others.length > CROWD

  function fanNodeStyle(n) {
    if (!fanActive.value || !res) return null
    if (n.id === fanMain.value) return { radiusMul: HUB_SCALE, opacityMul: 1 }
    if (res.genOf[n.id] == null) {
      // a big gallery shrinks and fades so the fan stays the focal point
      return crowded()
        ? { radiusMul: CROWD_SIZE, opacityMul: 0.15 }
        : { radiusMul: 1, opacityMul: 0.4 }
    }
    return null
  }

  /** A crowded gallery keeps its names quiet — shown only for the hovered,
   *  selected or searched-for person (read per frame by the label pass). */
  function fanQuietLabel(n, hoverId, query) {
    if (!fanActive.value || !crowded() || res.genOf[n.id] != null) return false
    if (n.id === hoverId || n.id === store.selectedPersonId) return false
    return !(query && (n.name || '').toLowerCase().includes(query))
  }

  /** Bonds reaching into the gallery recede with its people (× opacity). */
  function fanLinkDim(d) {
    if (!fanActive.value || !res || pathActive.value) return 1
    const a = typeof d.source === 'object' ? d.source.id : d.source
    const b = typeof d.target === 'object' ? d.target.id : d.target
    const inA = res.genOf[a] != null
    const inB = res.genOf[b] != null
    return inA && inB ? 1 : inA || inB ? 0.22 : 0.1
  }

  function slotAt(w) {
    if (!fanActive.value || !res || !fanMain.value) return null
    const hub = ctx.nodesData.find((x) => x.id === fanMain.value)
    if (!hub) return null
    const R = store.graphSettings.nodeRadius || 22
    return fanSlotAt(res, hub.x, hub.y, w.x, w.y, R * 0.9)
  }

  /** Pointer over empty canvas (world point): light an empty / echo slot.
   *  Returns true when the cursor should read as clickable. */
  function fanHover(w) {
    const s = w ? slotAt(w) : null
    if (s !== hoverSlot) {
      hoverSlot = s
      ctx.renderer?.requestRedraw()
    }
    return !!s
  }

  /** A click on empty canvas: an empty slot → add that parent; an echo →
   *  select the person it repeats. True when handled. */
  function fanClick(w) {
    const s = slotAt(w)
    if (!s) return false
    if (s.ghostOf) {
      store.selectPerson(s.ghostOf, { modal: false })
      return true
    }
    if (s.desc || store.readOnly) return false
    addRelative(s.from, 'parent')
    return true
  }

  /** The tooltip for the hovered slot (null when none). */
  function fanHoverTitle() {
    if (!hoverSlot) return null
    if (hoverSlot.ghostOf)
      return tr('graph.fan.echo', { name: kinship.personName(hoverSlot.ghostOf) })
    return store.readOnly
      ? tr('graph.fan.unknown')
      : tr('graph.fan.addParent', { name: kinship.personName(hoverSlot.from) })
  }

  return {
    fanMain,
    fanPickerOpen,
    fanActive,
    fanCfg,
    fanHasKids,
    fanShowsDescendants,
    enterFanMode,
    layoutFan,
    setFanCentre,
    setFanConfig,
    fanOverlay,
    fanNodeStyle,
    fanLinkDim,
    fanQuietLabel,
    fanHover,
    fanClick,
    fanHoverTitle
  }
}
