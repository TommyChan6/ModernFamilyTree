// Tag clusters on the graph — pure maths, no D3 / Three / store.
//
// The on-canvas tag strip (TagClusterStrip.vue) turns tags into
// NEIGHBOURHOODS: every active tag gets a centre and its members are pulled
// there. A person in several active tags is pulled to the mean of their
// centres (so they sit where the neighbourhoods overlap); untagged people feel
// nothing extra. Family links keep acting, so they stretch between clusters.
//
//  - Organic: a live d3-compatible force (`clusterForce`). One active tag
//    gathers around its members' own (live) centroid; several are given fixed
//    centres on a ring (or a shelf grid past RING_MAX) sized by member counts,
//    in the angular order their members already sit in, so nobody crosses the
//    whole graph.
//  - Free / Birth / Generations pin everyone, so there the strip computes
//    target positions (`pinnedTargets`) that the canvas glides people to:
//    2D in Free, sideways-only in Birth and Generations (the year / generation
//    axis stays truthful). `relaxTargets` resolves the overlaps.
//
// The choice is stored per scene layout (`config.tagClusters`), sanitized by
// `sanitizeClusterConfig`; `home` remembers where pinned layouts had people
// before they were gathered, `placed` where they were put (a person dragged
// since is left where the user put them when the clusters are cleared).

export const UNTYPED = '' // the type key of tags without a type
export const RING_MAX = 10 // more clusters than this go on a grid
export const MAX_ACTIVE = 60 // cap on simultaneously active tags (perf)

export interface ClusterTagInfo {
  id: string
  label: string
  type: string
  color: string
}

export interface XY {
  x: number
  y: number
}

/** Persisted per scene layout. */
export interface ClusterConfig {
  /** explicitly picked tag ids (ignored while `type` is set) */
  tags: string[]
  /** a whole tag type: every tag of that type clusters (live — new tags join) */
  type: string | null
  /** pinned layouts: people's positions before they were gathered */
  home?: Record<string, XY>
  /** pinned layouts: where they were put (to spot a later hand move) */
  placed?: Record<string, XY>
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function cleanPoints(raw: unknown): Record<string, XY> | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const out: Record<string, XY> = {}
  let any = false
  for (const [id, p] of Object.entries(raw as Record<string, unknown>)) {
    const q = p as { x?: unknown; y?: unknown }
    if (q && finite(q.x) && finite(q.y)) {
      out[id] = { x: q.x, y: q.y }
      any = true
    }
  }
  return any ? out : undefined
}

/** A stored config made safe; null when nothing is clustered. */
export function sanitizeClusterConfig(raw: unknown): ClusterConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const tags = Array.isArray(r.tags)
    ? [...new Set(r.tags.filter((x): x is string => typeof x === 'string' && !!x))].slice(
        0,
        MAX_ACTIVE
      )
    : []
  const type = typeof r.type === 'string' ? r.type : null
  const home = cleanPoints(r.home)
  const placed = cleanPoints(r.placed)
  if (!tags.length && type == null && !home) return null
  const out: ClusterConfig = { tags, type }
  if (home) out.home = home
  if (placed) out.placed = placed
  return out
}

/** Is anything clustered (as opposed to a config only remembering homes)? */
export function isClustering(cfg: ClusterConfig | null): boolean {
  return !!cfg && (cfg.type != null || cfg.tags.length > 0)
}

export interface TypeGroup {
  /** the type label ('' = untyped) */
  type: string
  tags: (ClusterTagInfo & { count: number })[]
  /** members across the type's tags (a person counted once) */
  people: number
}

/**
 * Tags grouped by type for the strip: typed groups A→Z, untyped last; tags
 * inside by member count (desc) then label. Empty tags stay listed (count 0).
 */
export function tagTypeGroups(
  tags: ClusterTagInfo[],
  membersOf: ReadonlyMap<string, readonly string[]>
): TypeGroup[] {
  const by = new Map<string, TypeGroup>()
  for (const t of tags) {
    const type = t.type || UNTYPED
    let g = by.get(type)
    if (!g) by.set(type, (g = { type, tags: [], people: 0 }))
    g.tags.push({ ...t, type, count: new Set(membersOf.get(t.id) || []).size })
  }
  for (const g of by.values()) {
    g.tags.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    const seen = new Set<string>()
    for (const t of g.tags) for (const id of membersOf.get(t.id) || []) seen.add(id)
    g.people = seen.size
  }
  return [...by.values()].sort((a, b) => {
    if (a.type === UNTYPED) return 1
    if (b.type === UNTYPED) return -1
    return a.type.localeCompare(b.type)
  })
}

/** The tag ids that cluster right now (missing tags dropped, type expanded). */
export function activeTagIds(cfg: ClusterConfig | null, tags: ClusterTagInfo[]): string[] {
  if (!cfg) return []
  if (cfg.type != null) {
    const type = cfg.type
    return tags
      .filter((t) => (t.type || UNTYPED) === type)
      .map((t) => t.id)
      .slice(0, MAX_ACTIVE)
  }
  const known = new Set(tags.map((t) => t.id))
  return cfg.tags.filter((id) => known.has(id))
}

/** Click on a chip: toggle that tag (a whole-type selection becomes explicit). */
export function toggleClusterTag(
  cfg: ClusterConfig | null,
  tagId: string,
  tags: ClusterTagInfo[]
): ClusterConfig {
  const cur = activeTagIds(cfg, tags)
  const next = cur.includes(tagId) ? cur.filter((id) => id !== tagId) : [...cur, tagId]
  return { ...keepMemory(cfg), tags: next.slice(0, MAX_ACTIVE), type: null }
}

/** "Cluster all" on a type tab: that type on, or off when it already is. */
export function toggleClusterType(cfg: ClusterConfig | null, type: string): ClusterConfig {
  const on = cfg?.type === type
  return { ...keepMemory(cfg), tags: [], type: on ? null : type }
}

/** Clear: nothing clusters (pinned layouts keep `home` to glide people back). */
export function clearClusters(cfg: ClusterConfig | null): ClusterConfig {
  return { ...keepMemory(cfg), tags: [], type: null }
}

function keepMemory(cfg: ClusterConfig | null): Partial<ClusterConfig> {
  const out: Partial<ClusterConfig> = {}
  if (cfg?.home) out.home = cfg.home
  if (cfg?.placed) out.placed = cfg.placed
  return out
}

/** person id → the active tags they belong to (people in none are absent). */
export function clusterMembership(
  activeIds: readonly string[],
  membersOf: ReadonlyMap<string, readonly string[]>,
  alive?: (personId: string) => boolean
): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const tagId of activeIds) {
    for (const pid of membersOf.get(tagId) || []) {
      if (alive && !alive(pid)) continue
      const list = out.get(pid)
      if (!list) out.set(pid, [tagId])
      else if (!list.includes(tagId)) list.push(tagId)
    }
  }
  return out
}

/** Member counts per active tag (from a membership map). */
export function clusterCounts(membership: ReadonlyMap<string, readonly string[]>) {
  const out = new Map<string, number>()
  for (const tags of membership.values()) for (const t of tags) out.set(t, (out.get(t) || 0) + 1)
  return out
}

/** The radius a cluster of `count` people needs at `spacing` per person. */
export function clusterRadius(count: number, spacing: number): number {
  return spacing * (0.45 + 0.55 * Math.sqrt(Math.max(1, count)))
}

export interface CentreInput {
  id: string
  count: number
  /** where its members sit now (their centroid) */
  x: number
  y: number
}

/**
 * Centres for several clusters around `origin`: a ring (≤ RING_MAX) whose
 * circumference fits every cluster's diameter plus a gap, each cluster given
 * an arc share by its size and seated in the angular order its members
 * already have (so nobody crosses the whole graph); past RING_MAX a shelf
 * grid in that order. One cluster sits on its own centroid.
 */
export function layoutCentres(
  list: CentreInput[],
  origin: XY,
  spacing: number
): Map<string, XY & { r: number }> {
  const out = new Map<string, XY & { r: number }>()
  if (!list.length) return out
  const radii = list.map((c) => clusterRadius(c.count, spacing))
  if (list.length === 1) {
    out.set(list[0].id, { x: list[0].x, y: list[0].y, r: radii[0] })
    return out
  }
  const gap = spacing * 1.1
  const order = list
    .map((c, i) => ({ c, r: radii[i], a: Math.atan2(c.y - origin.y, c.x - origin.x) }))
    .sort((p, q) => p.a - q.a || (p.c.id < q.c.id ? -1 : 1))
  if (list.length <= RING_MAX) {
    const total = order.reduce((s, p) => s + 2 * p.r + gap, 0)
    const maxR = Math.max(...radii)
    const R = Math.max(total / (2 * Math.PI), maxR + gap * 0.6)
    // start where the first cluster already is, then walk round by arc share
    let a = order[0].a - ((order[0].r + gap / 2) / total) * Math.PI * 2
    for (const p of order) {
      const share = ((2 * p.r + gap) / total) * Math.PI * 2
      const mid = a + share / 2
      out.set(p.c.id, { x: origin.x + Math.cos(mid) * R, y: origin.y + Math.sin(mid) * R, r: p.r })
      a += share
    }
    return out
  }
  // shelf grid: rows up to a width that makes the block roughly square
  const area = order.reduce((s, p) => s + (2 * p.r + gap) ** 2, 0)
  const W = Math.sqrt(area) * 1.15
  const rows: { items: typeof order; w: number; h: number }[] = []
  let row = { items: [] as typeof order, w: 0, h: 0 }
  for (const p of order) {
    const d = 2 * p.r + gap
    if (row.items.length && row.w + d > W) {
      rows.push(row)
      row = { items: [], w: 0, h: 0 }
    }
    row.items.push(p)
    row.w += d
    row.h = Math.max(row.h, d)
  }
  rows.push(row)
  const H = rows.reduce((s, r) => s + r.h, 0)
  let y = origin.y - H / 2
  for (const r of rows) {
    let x = origin.x - r.w / 2
    for (const p of r.items) {
      const d = 2 * p.r + gap
      out.set(p.c.id, { x: x + d / 2, y: y + r.h / 2, r: p.r })
      x += d
    }
    y += r.h
  }
  return out
}

/**
 * Columns for the row layouts (Birth / Generations): x only. Each cluster
 * gets a band as wide as it needs, side by side in the order its members
 * already sit (left → right), centred on `originX`. One cluster stays put.
 */
export function layoutColumns(
  list: { id: string; count: number; x: number; rows?: number }[],
  originX: number,
  spacing: number
): Map<string, number> {
  const out = new Map<string, number>()
  if (!list.length) return out
  if (list.length === 1) {
    out.set(list[0].id, list[0].x)
    return out
  }
  const gap = spacing * 1.2
  // a band holds its widest row: count spread over the rows it touches
  const width = (c: { count: number; rows?: number }) =>
    spacing * Math.max(1, Math.ceil(c.count / Math.max(1, c.rows || 1)))
  const order = [...list].sort((a, b) => a.x - b.x || (a.id < b.id ? -1 : 1))
  const total = order.reduce((s, c) => s + width(c), 0) + gap * (order.length - 1)
  let x = originX - total / 2
  for (const c of order) {
    const w = width(c)
    out.set(c.id, x + w / 2)
    x += w + gap
  }
  return out
}

/** Mean of the centres of a person's tags (null when none resolve). */
export function meanCentre(
  tags: readonly string[],
  centreOf: (tagId: string) => XY | null | undefined
): XY | null {
  let x = 0,
    y = 0,
    n = 0
  for (const t of tags) {
    const c = centreOf(t)
    if (!c) continue
    x += c.x
    y += c.y
    n++
  }
  return n ? { x: x / n, y: y / n } : null
}

// ── The live force (Organic) ────────────────────────────────────────────────

export interface ForceNode {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  fx?: number | null
  fy?: number | null
}

export interface ClusterForce {
  (alpha: number): void
  initialize(nodes: ForceNode[]): void
  /** membership + fixed centres (tag id → centre, or null = live centroid) */
  setClusters(membership: Map<string, string[]> | null, centres?: Map<string, XY | null>): void
  strength(k: number): ClusterForce
  active(): boolean
}

/**
 * A d3-compatible force: each clustered person's velocity is nudged toward
 * the mean of their tags' centres (`k · alpha` of the distance, like forceX/Y).
 * A tag with a null centre gathers on its members' own centroid, recomputed
 * per tick in O(members).
 */
export function clusterForce(): ClusterForce {
  let nodes: ForceNode[] = []
  let byId = new Map<string, ForceNode>()
  let membership: Map<string, string[]> | null = null
  let centres = new Map<string, XY | null>()
  let k = 0.12
  let live: string[] = [] // tags whose centre is their members' centroid
  const liveC = new Map<string, XY>()
  // flat per-member work list, rebuilt when nodes or clusters change
  let work: { n: ForceNode; tags: string[] }[] = []

  const rebuild = () => {
    work = []
    if (!membership) return
    for (const [id, tags] of membership) {
      const n = byId.get(id)
      if (n) work.push({ n, tags })
    }
    live = [...centres.entries()].filter(([, c]) => c == null).map(([t]) => t)
  }

  const force = ((alpha: number) => {
    if (!work.length || k <= 0) return
    if (live.length) {
      liveC.clear()
      const acc = new Map<string, [number, number, number]>()
      for (const t of live) acc.set(t, [0, 0, 0])
      for (const w of work)
        for (const t of w.tags) {
          const a = acc.get(t)
          if (!a) continue
          a[0] += w.n.x
          a[1] += w.n.y
          a[2]++
        }
      for (const [t, a] of acc) if (a[2]) liveC.set(t, { x: a[0] / a[2], y: a[1] / a[2] })
    }
    const s = k * alpha
    for (const w of work) {
      let x = 0,
        y = 0,
        c = 0
      for (const t of w.tags) {
        const p = centres.get(t) ?? liveC.get(t)
        if (!p) continue
        x += p.x
        y += p.y
        c++
      }
      if (!c) continue
      const n = w.n
      n.vx += (x / c - n.x) * s
      n.vy += (y / c - n.y) * s
    }
  }) as ClusterForce

  force.initialize = (ns: ForceNode[]) => {
    nodes = ns
    byId = new Map(nodes.map((n) => [n.id, n]))
    rebuild()
  }
  force.setClusters = (m, c) => {
    membership = m && m.size ? m : null
    centres = c || new Map()
    rebuild()
  }
  force.strength = (v: number) => {
    k = Math.max(0, v)
    return force
  }
  force.active = () => work.length > 0 && k > 0
  return force
}

/** Cluster strength (0..1 setting) → the force's k (forceX-like units). */
export function clusterK(strength: number): number {
  const s = Math.max(0, Math.min(1, strength))
  return 0.03 + 0.27 * s
}

// ── Pinned layouts (Free / Birth / Generations) ─────────────────────────────

export interface PinnedInput {
  /** every node: where it rests without clusters (its home) */
  homes: Map<string, XY>
  membership: Map<string, string[]>
  /** 'xy' = Free (2D); 'x' = Birth / Generations (sideways only) */
  axis: 'xy' | 'x'
  /** centre-to-centre distance two nodes need */
  minDist: number
  /** 0..1 — how far members travel toward their centre */
  strength: number
  /** cluster spacing per person (for the centre layout) */
  spacing: number
}

/**
 * Where everyone should stand with the clusters on (only entries that move
 * more than half a pixel are returned). Members start AT their target (no
 * passing through crowds), everyone is then relaxed apart; non-members are
 * held near home and only move to make room.
 */
export function pinnedTargets(inp: PinnedInput): Map<string, XY> {
  const { homes, membership, axis } = inp
  const out = new Map<string, XY>()
  if (!membership.size) return out
  const sEff = 0.3 + 0.7 * Math.max(0, Math.min(1, inp.strength))

  // each active tag's current centroid + count (+ the rows it touches)
  const acc = new Map<string, { x: number; y: number; n: number; rows: Set<number> }>()
  for (const [pid, tags] of membership) {
    const h = homes.get(pid)
    if (!h) continue
    for (const t of tags) {
      let a = acc.get(t)
      if (!a) acc.set(t, (a = { x: 0, y: 0, n: 0, rows: new Set() }))
      a.x += h.x
      a.y += h.y
      a.n++
      a.rows.add(Math.round(h.y / Math.max(1, inp.minDist)))
    }
  }
  if (!acc.size) return out
  let ox = 0,
    oy = 0,
    on = 0
  for (const h of homes.values()) {
    ox += h.x
    oy += h.y
    on++
  }
  const origin = { x: ox / (on || 1), y: oy / (on || 1) }
  const centres = new Map<string, XY>()
  if (axis === 'xy') {
    const list = [...acc].map(([id, a]) => ({ id, count: a.n, x: a.x / a.n, y: a.y / a.n }))
    for (const [id, c] of layoutCentres(list, origin, inp.spacing)) centres.set(id, c)
  } else {
    const list = [...acc].map(([id, a]) => ({
      id,
      count: a.n,
      x: a.x / a.n,
      rows: a.rows.size
    }))
    for (const [id, x] of layoutColumns(list, origin.x, inp.spacing)) centres.set(id, { x, y: 0 })
  }

  const items: RelaxItem[] = []
  for (const [id, h] of homes) {
    const tags = membership.get(id)
    const c = tags ? meanCentre(tags, (t) => centres.get(t)) : null
    if (c) {
      const ax = h.x + (c.x - h.x) * sEff
      const ay = axis === 'xy' ? h.y + (c.y - h.y) * sEff : h.y
      items.push({ id, x: ax, y: ay, ax, ay, pull: 0.2, hx: h.x })
    } else items.push({ id, x: h.x, y: h.y, ax: h.x, ay: h.y, pull: 0.1, hx: h.x })
  }
  // members of one cluster start on one spot: seed a little sunflower so the
  // relaxation can tell them apart (deterministic: by home x, then id)
  seedSpread(items, membership, axis, inp.minDist)
  relaxTargets(items, { axis, minDist: inp.minDist, iterations: 70 })
  for (const it of items) {
    const h = homes.get(it.id)!
    if (Math.abs(it.x - h.x) > 0.5 || Math.abs(it.y - h.y) > 0.5)
      out.set(it.id, { x: it.x, y: axis === 'xy' ? it.y : h.y })
  }
  return out
}

export interface GatherInput {
  homes: Map<string, XY>
  membership: Map<string, string[]>
  /** centre-to-centre distance two nodes need (the collide diameter) */
  minDist: number
  /** cluster spacing per person — MUST match the live force's centres */
  spacing: number
}

/**
 * Organic's jump-start for big pictures (a jammed packing can't sort itself
 * under a gentle pull): each cluster's members are packed into a disc on the
 * cluster's laid-out centre, keeping their rough polar arrangement so the
 * lines don't re-tangle. People in several clusters take the mean of their
 * clusters' slots; non-members stay put
 * and only move to make room. Returns only entries that move > 0.5 px.
 */
export function gatherTargets(inp: GatherInput): Map<string, XY> {
  const { homes, membership, minDist } = inp
  const out = new Map<string, XY>()
  if (!membership.size) return out
  const acc = new Map<string, { x: number; y: number; n: number }>()
  for (const [pid, tags] of membership) {
    const h = homes.get(pid)
    if (!h) continue
    for (const t of tags) {
      let a = acc.get(t)
      if (!a) acc.set(t, (a = { x: 0, y: 0, n: 0 }))
      a.x += h.x
      a.y += h.y
      a.n++
    }
  }
  if (!acc.size) return out
  for (const a of acc.values()) {
    a.x /= a.n
    a.y /= a.n
  }
  let ox = 0,
    oy = 0,
    on = 0
  for (const h of homes.values()) {
    ox += h.x
    oy += h.y
    on++
  }
  const list = [...acc].map(([id, a]) => ({ id, count: a.n, x: a.x, y: a.y }))
  const centres = layoutCentres(list, { x: ox / (on || 1), y: oy / (on || 1) }, inp.spacing)
  // Each cluster packs into a sunflower disc (spacing ≈ 1.1 · minDist). The
  // members keep their polar layout: ranked by distance from the cluster's
  // centroid into √n bands, and inside a band matched to its slots by angle —
  // inner stays inner, the north side stays north, nobody overlaps.
  const members = new Map<string, string[]>()
  for (const [pid, tags] of membership) {
    if (!homes.has(pid)) continue
    for (const t of tags) {
      let l = members.get(t)
      if (!l) members.set(t, (l = []))
      l.push(pid)
    }
  }
  const slotOf = new Map<string, XY[]>() // person → one slot per cluster
  for (const [t, ids] of members) {
    const a = acc.get(t)!
    const C = centres.get(t)
    if (!C) continue
    const n = ids.length
    const polar = ids.map((id) => {
      const h = homes.get(id)!
      const dx = h.x - a.x,
        dy = h.y - a.y
      return { id, d: dx * dx + dy * dy, ang: Math.atan2(dy, dx) }
    })
    polar.sort((p, q) => p.d - q.d || (p.id < q.id ? -1 : 1))
    const band = Math.max(1, Math.ceil(Math.sqrt(n)))
    for (let b0 = 0; b0 < n; b0 += band) {
      const b1 = Math.min(n, b0 + band)
      const ms = polar.slice(b0, b1).sort((p, q) => p.ang - q.ang)
      const slots: { x: number; y: number; ang: number }[] = []
      for (let i = b0; i < b1; i++) {
        const r = 0.62 * minDist * Math.sqrt(i + 0.5)
        const ang = Math.atan2(Math.sin(i * GOLDEN), Math.cos(i * GOLDEN))
        slots.push({ x: C.x + Math.cos(ang) * r, y: C.y + Math.sin(ang) * r, ang })
      }
      slots.sort((p, q) => p.ang - q.ang)
      ms.forEach((m, k) => {
        let l = slotOf.get(m.id)
        if (!l) slotOf.set(m.id, (l = []))
        l.push(slots[k])
      })
    }
  }

  const items: RelaxItem[] = []
  for (const [id, h] of homes) {
    const sl = slotOf.get(id)
    if (sl && sl.length) {
      const ax = sl.reduce((s, p) => s + p.x, 0) / sl.length
      const ay = sl.reduce((s, p) => s + p.y, 0) / sl.length
      items.push({ id, x: ax, y: ay, ax, ay, pull: 0.2, hx: h.x })
    } else items.push({ id, x: h.x, y: h.y, ax: h.x, ay: h.y, pull: 0.1, hx: h.x })
  }
  relaxTargets(items, { axis: 'xy', minDist, iterations: 40 })
  for (const it of items) {
    const h = homes.get(it.id)!
    if (Math.abs(it.x - h.x) > 0.5 || Math.abs(it.y - h.y) > 0.5)
      out.set(it.id, { x: it.x, y: it.y })
  }
  return out
}

export interface RelaxItem {
  id: string
  x: number
  y: number
  /** anchor it is pulled back toward */
  ax: number
  ay: number
  /** spring toward the anchor per iteration (0..1) */
  pull: number
  /** tie-break for exact overlaps (home x) */
  hx: number
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
// numeric spatial-hash key (a rare collision only costs a few extra checks)
const cellKey = (gx: number, gy: number) => gx * 73856093 + gy * 19349663

function seedSpread(
  items: RelaxItem[],
  membership: Map<string, string[]>,
  axis: 'xy' | 'x',
  minDist: number
) {
  // group members by their (rounded) anchor so co-located people fan out
  const groups = new Map<string, RelaxItem[]>()
  for (const it of items) {
    if (!membership.has(it.id)) continue
    const key = `${Math.round(it.ax / 4)}|${axis === 'xy' ? Math.round(it.ay / 4) : Math.round(it.y / minDist)}`
    let g = groups.get(key)
    if (!g) groups.set(key, (g = []))
    g.push(it)
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue
    g.sort((a, b) => a.hx - b.hx || (a.id < b.id ? -1 : 1))
    if (axis === 'x') {
      const w = (g.length - 1) * minDist
      g.forEach((it, i) => {
        it.x = it.ax - w / 2 + i * minDist
      })
    } else {
      g.forEach((it, i) => {
        const r = minDist * 0.62 * Math.sqrt(i + 0.5)
        it.x = it.ax + Math.cos(i * GOLDEN) * r
        it.y = it.ay + Math.sin(i * GOLDEN) * r
      })
    }
  }
}

/**
 * Overlap relaxation on a spatial hash: pairs closer than `minDist` are pushed
 * apart (in 'x' mode only pairs on nearly the same height, and only
 * sideways — by the horizontal room they need at that height), then everyone
 * springs a little toward their anchor. Mutates `items`.
 */
export function relaxTargets(
  items: RelaxItem[],
  opts: { axis: 'xy' | 'x'; minDist: number; iterations?: number }
): RelaxItem[] {
  const D = Math.max(1, opts.minDist)
  const D2 = D * D
  const iters = opts.iterations ?? 60
  const n = items.length
  if (n < 2) return items
  const cell = D
  for (let it = 0; it < iters; it++) {
    const grid = new Map<number, number[]>()
    for (let i = 0; i < n; i++) {
      const key = cellKey(Math.floor(items[i].x / cell), Math.floor(items[i].y / cell))
      let b = grid.get(key)
      if (!b) grid.set(key, (b = []))
      b.push(i)
    }
    for (let i = 0; i < n; i++) {
      const a = items[i]
      const cx = Math.floor(a.x / cell),
        cy = Math.floor(a.y / cell)
      for (let gx = cx - 1; gx <= cx + 1; gx++)
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const b = grid.get(cellKey(gx, gy))
          if (!b) continue
          for (const j of b) {
            if (j <= i) continue
            const o = items[j]
            let dx = o.x - a.x
            const dy = o.y - a.y
            if (opts.axis === 'x') {
              const ady = Math.abs(dy)
              if (ady >= D) continue
              const need = Math.sqrt(D2 - dy * dy)
              const adx = Math.abs(dx)
              if (adx >= need) continue
              if (adx < 1e-6) dx = a.hx < o.hx || (a.hx === o.hx && a.id < o.id) ? 1e-3 : -1e-3
              const push = (need - Math.abs(dx)) / 2
              const sx = Math.sign(dx)
              a.x -= sx * push
              o.x += sx * push
            } else {
              let d2 = dx * dx + dy * dy
              if (d2 >= D2) continue
              let ddy = dy
              if (d2 < 1e-9) {
                const ang = ((i * 7 + j * 13) % 360) * (Math.PI / 180)
                dx = Math.cos(ang) * 1e-3
                ddy = Math.sin(ang) * 1e-3
                d2 = dx * dx + ddy * ddy
              }
              const d = Math.sqrt(d2)
              const push = (D - d) / 2 / d
              a.x -= dx * push
              a.y -= ddy * push
              o.x += dx * push
              o.y += ddy * push
            }
          }
        }
    }
    if (it === iters - 1) break
    for (const a of items) {
      a.x += (a.ax - a.x) * a.pull
      if (opts.axis === 'xy') a.y += (a.ay - a.y) * a.pull
    }
  }
  return items
}

/**
 * Where an un-clustered person goes back to: their home, unless the user has
 * moved them by hand since they were placed (then they stay). Returns the
 * moves (id → home) for everyone still on their placed spot.
 */
export function homeMoves(
  current: Map<string, XY>,
  cfg: ClusterConfig | null,
  keep: ReadonlySet<string> = new Set(),
  tolerance = 2
): Map<string, XY> {
  const out = new Map<string, XY>()
  if (!cfg?.home) return out
  for (const [id, h] of Object.entries(cfg.home)) {
    if (keep.has(id)) continue
    const now = current.get(id)
    if (!now) continue
    const placed = cfg.placed?.[id]
    if (placed && Math.hypot(now.x - placed.x, now.y - placed.y) > tolerance) continue
    if (Math.abs(now.x - h.x) > 0.5 || Math.abs(now.y - h.y) > 0.5) out.set(id, { x: h.x, y: h.y })
  }
  return out
}

/**
 * The resting positions to plan from: the stored home of anyone still on the
 * spot they were placed at, else where they are now (a hand-moved person's
 * new spot becomes their home).
 */
export function restingPositions(
  current: Map<string, XY>,
  cfg: ClusterConfig | null,
  tolerance = 2
): Map<string, XY> {
  const out = new Map<string, XY>()
  for (const [id, now] of current) {
    const h = cfg?.home?.[id]
    const placed = cfg?.placed?.[id]
    if (h && (!placed || Math.hypot(now.x - placed.x, now.y - placed.y) <= tolerance))
      out.set(id, { x: h.x, y: h.y })
    else out.set(id, { x: now.x, y: now.y })
  }
  return out
}

// ── Organic physics extras (the Style Studio's Physics chapter) ─────────────

export interface PhysicsForce {
  (alpha: number): void
  initialize(nodes: ForceNode[]): void
  configure(o: {
    gravity?: number
    genPull?: number
    depths?: Map<string, number> | null
    rowGap?: number
    cx?: number
    cy?: number
  }): void
  active(): boolean
}

/**
 * Centre gravity (a pull toward the middle, stronger far out — unlike
 * forceCenter, which only shifts the mean) and generation pull (people drift
 * into rows by generation depth: founders on top). Both 0 = no effect.
 */
export function physicsForce(): PhysicsForce {
  let nodes: ForceNode[] = []
  let gravity = 0
  let genPull = 0
  let depths: Map<string, number> | null = null
  let rowGap = 180
  let cx = 0,
    cy = 0
  let midDepth = 0
  const force = ((alpha: number) => {
    if (gravity > 0) {
      const s = gravity * 0.06 * alpha
      for (const n of nodes) {
        n.vx += (cx - n.x) * s
        n.vy += (cy - n.y) * s
      }
    }
    if (genPull > 0 && depths) {
      const s = genPull * 0.16 * alpha
      // rows hang off the current mean height so the pull never drags the
      // whole graph somewhere new
      let my = 0
      for (const n of nodes) my += n.y
      my /= nodes.length || 1
      for (const n of nodes) {
        const d = depths.get(n.id)
        if (d == null) continue
        n.vy += (my + (d - midDepth) * rowGap - n.y) * s
      }
    }
  }) as PhysicsForce
  force.initialize = (ns) => {
    nodes = ns
  }
  force.configure = (o) => {
    if (o.gravity != null) gravity = Math.max(0, o.gravity)
    if (o.genPull != null) genPull = Math.max(0, o.genPull)
    if (o.depths !== undefined) {
      depths = o.depths
      if (depths && depths.size) {
        let lo = Infinity,
          hi = -Infinity
        for (const d of depths.values()) {
          if (d < lo) lo = d
          if (d > hi) hi = d
        }
        midDepth = (lo + hi) / 2
      } else midDepth = 0
    }
    if (o.rowGap != null) rowGap = o.rowGap
    if (o.cx != null) cx = o.cx
    if (o.cy != null) cy = o.cy
  }
  force.active = () => gravity > 0 || (genPull > 0 && !!depths)
  return force
}
