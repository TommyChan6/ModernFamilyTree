// Tag clusters + the Physics chapter's extra forces, wired into GraphCanvas's
// d3 simulation (pure maths in ./tagClusters.ts, membranes drawn by
// ./webgl/tagClusterDraw.js through TextGuideOverlay, the strip is
// ./TagClusterStrip.vue).
//
// The cluster choice is a VIEW LENS stored per scene layout
// (`scene.layouts[type].config.tagClusters`): it never changes data, it is
// allowed in read-only visits, and it is NOT an undo step — the same chip
// click (or Clear) takes it back, and interleaving lens toggles with data
// edits on the Ctrl+Z timeline would make undo surprising. Organic gets a live
// force; Free / Birth / Generations pin everyone, so the strip glides people
// to planned spots (and back home when cleared, unless the user moved them
// by hand meanwhile).
import { computed, ref, toRaw, watch } from 'vue'
import {
  activeTagIds,
  clearClusters,
  clusterForce,
  clusterK,
  clusterMembership,
  gatherTargets,
  homeMoves,
  isClustering,
  layoutCentres,
  physicsForce,
  pinnedTargets,
  restingPositions,
  sanitizeClusterConfig,
  tagTypeGroups,
  toggleClusterTag,
  toggleClusterType
} from './tagClusters'
import { generationDepths } from './familyLoops'
import { INK_FONTS } from '../../lib/inkArt'

/** The layout modes the strip works in (Spotlight / Fan / Space don't). */
export const CLUSTER_MODES = new Set(['auto', 'custom', 'age', 'generation'])
const OPEN_KEY = 'familytree.tagStrip.open'
/** Above this many people Organic glides people into their clusters first. */
const GATHER_MIN = 120

function hexRgb(hex, fallback) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return fallback
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * @param {object} o
 * @param {object} o.store         the main Pinia store
 * @param {object} o.ctx           GraphCanvas's plain simulation context
 * @param {import('vue').Ref<string>} o.mode        the current layout mode id
 * @param {import('vue').Ref<string>} o.sceneId     the active graph scene id
 * @param {(sceneId: string) => object|null} o.workingOf  the active layout's working copy
 * @param {(sceneId: string) => void} o.persist     autosave the scene
 * @param {(moved: Map<string,{x,y}>) => void} o.glide  glide pinned people (no undo step)
 * @param {(n: object) => boolean} o.hidden         time-travel hidden
 * @param {() => object} o.kinIndex                 the shared kinship index
 * @param {() => void} [o.relink]                   re-read the link force's strengths
 * @param {() => void} [o.frame]                    keep the clusters in view (clear of the strip)
 */
export function useTagClusters(o) {
  const { store, ctx } = o
  const force = clusterForce()
  const physics = physicsForce()

  // ── strip open state (per viewer) ──
  let saved = false
  try {
    saved = localStorage.getItem(OPEN_KEY) === '1'
  } catch {
    /* storage blocked */
  }
  const open = ref(saved)
  watch(open, (v) => {
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0')
    } catch {
      /* storage blocked: it just won't persist */
    }
  })

  const supported = computed(() => CLUSTER_MODES.has(o.mode.value))
  const config = ref(null)
  const focusId = ref(null) // a chip under the pointer lifts its membrane

  const tagInfos = computed(() =>
    store.tags.map((t) => ({ id: t.id, label: t.label, type: t.type || '', color: t.color }))
  )
  const groups = computed(() => tagTypeGroups(tagInfos.value, store.membersOf))
  const activeIds = computed(() =>
    supported.value ? activeTagIds(config.value, tagInfos.value) : []
  )
  const activeSet = computed(() => new Set(activeIds.value))

  // ── read / write the scene's choice ──
  function readConfig() {
    const w = o.workingOf(o.sceneId.value)
    config.value = sanitizeClusterConfig(w?.config?.tagClusters)
  }
  function writeConfig(cfg) {
    const w = o.workingOf(o.sceneId.value)
    if (!w) return
    const keep = cfg && (isClustering(cfg) || cfg.home)
    if (keep) w.config.tagClusters = JSON.parse(JSON.stringify(cfg))
    else delete w.config.tagClusters
    config.value = keep ? cfg : null
    o.persist(o.sceneId.value)
  }

  function nodeRadius() {
    return store.graphSettings.nodeRadius || 22
  }
  function minDist() {
    return nodeRadius() * 2 + 30
  }

  /** Membership over the people actually on the graph. */
  function membership() {
    const ids = new Set(ctx.nodesData.map((n) => n.id))
    return clusterMembership(activeIds.value, toRaw(store.membersOf), (id) => ids.has(id))
  }

  // ── Organic: the live force ──
  // Bonds BETWEEN clusters are slackened while clustering (group-in-a-box):
  // when every family spans every house, full-strength springs between the
  // houses out-pull any cluster force and the houses never part.
  let linkTags = null // person → active tags, only while Organic clusters
  let linkSlack = 1
  function setLinkTags(m) {
    const next = m && m.size ? m : null
    const slack = 1 - 0.85 * Math.max(0, Math.min(1, store.graphSettings.clusterStrength ?? 0.5))
    if (next === linkTags && slack === linkSlack) return
    if (!next && !linkTags) return
    linkTags = next
    linkSlack = slack
    o.relink?.()
  }
  /** A link's strength factor (GraphCanvas's link force multiplies by it). */
  function linkFactor(d) {
    if (!linkTags) return 1
    const a = linkTags.get(d.source?.id ?? d.source)
    const b = linkTags.get(d.target?.id ?? d.target)
    if (!a || !b) return 1
    for (const t of a) if (b.includes(t)) return 1
    return linkSlack
  }
  function syncForce(reheat) {
    const sim = ctx.simulation
    if (!sim) return
    force.strength(clusterK(store.graphSettings.clusterStrength ?? 0.5))
    if (o.mode.value !== 'auto' || !activeIds.value.length) {
      const was = force.active()
      force.setClusters(null)
      setLinkTags(null)
      if (was && reheat && o.mode.value === 'auto')
        sim.alpha(Math.max(sim.alpha(), reheat)).restart()
      return
    }
    const m = membership()
    setLinkTags(m)
    const ids = activeIds.value
    let centres
    if (ids.length === 1) centres = new Map([[ids[0], null]])
    else {
      const byId = new Map(ctx.nodesData.map((n) => [n.id, n]))
      const acc = new Map()
      for (const [pid, tags] of m) {
        const n = byId.get(pid)
        if (!n) continue
        for (const t of tags) {
          const a = acc.get(t) || { x: 0, y: 0, count: 0 }
          a.x += n.x
          a.y += n.y
          a.count++
          acc.set(t, a)
        }
      }
      let ox = 0,
        oy = 0
      for (const n of ctx.nodesData) {
        ox += n.x
        oy += n.y
      }
      const N = ctx.nodesData.length || 1
      const list = [...acc].map(([id, a]) => ({
        id,
        count: a.count,
        x: a.x / a.count,
        y: a.y / a.count
      }))
      centres = new Map()
      for (const [id, c] of layoutCentres(list, { x: ox / N, y: oy / N }, organicSpacing()))
        centres.set(id, { x: c.x, y: c.y })
    }
    force.setClusters(m, centres)
    // A big organic picture is a jammed packing (charge + collide): a gentle
    // pull can't make people flow past each other, so the houses stayed mixed.
    // On a user toggle, glide everyone most of the way first (the same centres
    // the force uses), then let the force hold and settle them.
    if (reheat >= 0.35 && ctx.nodesData.length > GATHER_MIN) {
      const homes = new Map(ctx.nodesData.map((n) => [n.id, { x: n.x, y: n.y }]))
      const moved = gatherTargets({
        homes,
        membership: m,
        minDist: collideDist(),
        spacing: organicSpacing()
      })
      if (moved.size) {
        o.glide(moved)
        return
      }
    }
    if (reheat) sim.alpha(Math.max(sim.alpha(), reheat)).restart()
  }
  /** Organic's own centre-to-centre need: the collide force's diameter. */
  function collideDist() {
    return 2 * (nodeRadius() + (store.graphSettings.collidePad ?? 30))
  }
  function organicSpacing() {
    // ≥ 1.25 × the collide diameter, so clusterRadius() covers the packed disc
    // gatherTargets() shrinks each cluster into (0.67 · d · √n)
    return Math.max(collideDist() * 1.25, (store.graphSettings.linkDistance || 160) * 0.62)
  }

  // ── Free / Birth / Generations: plan + glide ──
  function planPinned() {
    const mode = o.mode.value
    if (!ctx.nodesData.length) return
    const current = new Map(ctx.nodesData.map((n) => [n.id, { x: n.x, y: n.y }]))
    const cfg = config.value
    if (!activeIds.value.length) {
      const back = homeMoves(current, cfg)
      writeConfig(cfg ? clearClusters({ tags: [], type: null }) : null)
      if (back.size) o.glide(back)
      return
    }
    const rest = restingPositions(current, cfg)
    const targets = pinnedTargets({
      homes: rest,
      membership: membership(),
      axis: mode === 'custom' ? 'xy' : 'x',
      minDist: minDist(),
      strength: store.graphSettings.clusterStrength ?? 0.5,
      spacing: minDist() * 1.15
    })
    const home = {}
    const placed = {}
    const moved = new Map()
    for (const [id, now] of current) {
      const t = targets.get(id)
      const r = rest.get(id)
      const dest = t || r
      if (t) {
        home[id] = { x: r.x, y: r.y }
        placed[id] = { x: t.x, y: t.y }
      }
      if (Math.abs(dest.x - now.x) > 0.5 || Math.abs(dest.y - now.y) > 0.5) moved.set(id, dest)
    }
    writeConfig({ tags: cfg?.tags || [], type: cfg?.type ?? null, home, placed })
    if (moved.size) o.glide(moved)
  }

  /** Re-apply after the choice (or strength / membership) changed. */
  function apply(reheat = 0.35) {
    if (!supported.value) return
    if (o.mode.value === 'auto') syncForce(reheat)
    else planPinned()
    ctx.renderer?.requestRedraw()
  }

  // ── user actions ──
  function commit(next) {
    if (o.mode.value === 'auto') {
      // Organic has nothing to send home: drop any pinned-layout memory
      const { home: _h, placed: _p, ...rest } = next
      void _h
      void _p
      writeConfig(rest)
    } else config.value = next // planPinned writes it (with homes)
    apply()
    // Organic gathers live: once it has mostly settled, keep the clusters in
    // view and out from under the strip (pinned layouts do it on their glide)
    clearTimeout(frameTimer)
    if (o.mode.value === 'auto' && activeIds.value.length)
      frameTimer = setTimeout(() => o.frame?.(), 1500)
  }
  let frameTimer = null
  function toggleTag(id) {
    if (!supported.value) return
    commit(toggleClusterTag(config.value, id, tagInfos.value))
  }
  function toggleType(type) {
    if (!supported.value) return
    commit(toggleClusterType(config.value, type))
  }
  function clear() {
    if (!supported.value) return
    commit(clearClusters(config.value))
  }

  // ── keep in step with the scene / data ──
  watch(
    [o.sceneId, o.mode],
    () => {
      readConfig()
      focusId.value = null
      // Organic picks the force up when its entry restarts the simulation;
      // pinned layouts restore their saved (already gathered) positions.
      if (o.mode.value === 'auto') syncForce(0)
      else force.setClusters(null)
      ctx.renderer?.requestRedraw()
    },
    { flush: 'post' }
  )
  // Members joining / leaving, tags deleted or retyped, people added.
  let dataTimer = null
  watch([() => store.membersOf, tagInfos, () => store.persons.length], () => {
    if (!activeIds.value.length && !config.value?.home) return
    clearTimeout(dataTimer)
    dataTimer = setTimeout(() => {
      dataTimer = null
      if (o.mode.value === 'auto') syncForce(0.15)
      else if (supported.value) planPinned()
      ctx.renderer?.requestRedraw()
    }, 260)
  })
  // The strength slider (strip or Physics chapter): re-plan once it rests.
  let strengthTimer = null
  watch(
    () => store.graphSettings.clusterStrength,
    () => {
      force.strength(clusterK(store.graphSettings.clusterStrength ?? 0.5))
      if (!activeIds.value.length) return
      clearTimeout(strengthTimer)
      strengthTimer = setTimeout(() => {
        strengthTimer = null
        apply(0.25)
      }, 240)
    }
  )

  // ── the Physics chapter's gravity + generation pull ──
  let depthsSrc = null
  let depths = null
  function applyPhysics() {
    const gs = store.graphSettings
    const genPull = gs.genPull ?? 0
    if (genPull > 0) {
      const idx = o.kinIndex()
      if (idx !== depthsSrc) {
        depthsSrc = idx
        depths = idx ? generationDepths(idx) : null
      }
    }
    const center = ctx.simulation?.force('center')
    physics.configure({
      gravity: gs.centerGravity ?? 0,
      genPull,
      depths: genPull > 0 ? depths : null,
      rowGap: (gs.linkDistance || 160) * 1.1,
      cx: center?.x?.() ?? 0,
      cy: center?.y?.() ?? 0
    })
  }
  watch(
    () => o.kinIndex(),
    () => {
      if ((store.graphSettings.genPull ?? 0) > 0) applyPhysics()
    }
  )

  // ── what the overlay draws ──
  const decorated = computed(() => {
    if (!supported.value || !activeIds.value.length) return null
    const byId = new Map(tagInfos.value.map((t) => [t.id, t]))
    const members = toRaw(store.membersOf)
    let accent = [168, 50, 33]
    void store.accent
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb')
      const parts = v.split(',').map((x) => Number(x.trim()))
      if (parts.length === 3 && parts.every(Number.isFinite)) accent = parts
    } catch {
      /* tests / no DOM */
    }
    return activeIds.value.map((id) => {
      const t = byId.get(id)
      const ids = [...new Set(members.get(id) || [])]
      return {
        id,
        label: `${t?.label || '?'} · ${ids.length}`,
        color: hexRgb(t?.color, accent),
        members: ids
      }
    })
  })
  watch(decorated, () => ctx.renderer?.requestRedraw())
  watch(focusId, () => ctx.renderer?.requestRedraw())

  let nodeMap = null,
    nodeSrc = null,
    nodeLen = -1
  function nodeById() {
    const nodes = ctx.nodesData
    if (nodes !== nodeSrc || nodes.length !== nodeLen) {
      nodeMap = new Map(nodes.map((n) => [n.id, n]))
      nodeSrc = nodes
      nodeLen = nodes.length
    }
    return nodeMap
  }
  /** The per-frame overlay spec (null = no membranes; drawn ones evaporate). */
  function overlay(radiusOf, avoid = null) {
    const list = decorated.value
    if (!list) return null
    const light = store.isLightTheme
    return {
      clusters: list,
      nodeById: nodeById(),
      radiusOf,
      hidden: o.hidden,
      baseRadius: nodeRadius(),
      light,
      ink: store.isInk,
      reduced: prefersReduced(),
      focusId: focusId.value,
      labelBg: store.isInk
        ? 'rgba(245,239,224,0.95)'
        : light
          ? 'rgba(255,255,255,0.95)'
          : 'rgba(15,17,23,0.88)',
      labelFg: light ? '#1d2230' : '#eef0f8',
      // 水墨 pills take the brush hand like every other ink label
      labelFont: store.isInk ? `14px ${INK_FONTS.kai}` : null,
      // the open strip's rect (canvas px): label pills step out from under it
      avoid
    }
  }

  return {
    force,
    physics,
    linkFactor,
    applyPhysics,
    open,
    supported,
    config,
    groups,
    activeIds,
    activeSet,
    focusId,
    toggleTag,
    toggleType,
    clear,
    overlay
  }
}

function prefersReduced() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
