// Fan chart layout — one person at the hub, their ancestors on concentric arcs
// (parents on ring 1, grandparents on ring 2…), the father's line on one half
// and the mother's on the other, optionally their descendants fanned out in
// the opposite half (a "bow-tie"). Pure math: no D3 / Three / store / i18n
// (tests: tests/fanLayout.test.js). The guides drawer (webgl/fanGuidesDraw.js)
// and the GraphCanvas glue (graph/useFanMode.js) read its result.
//
// Geometry (screen space, y down — angle 0 = right, −π/2 = up):
//   • The ancestor fan spans `span` degrees centred on straight up. Every
//     person's wedge is split between their parents, ordered by the gender
//     slot (gender_t: male-ish left, female-ish right; unknown → biological
//     before adoptive, then birth, then id). In `compact` mode a wedge's width
//     follows how much of the tree hangs from it (empty branches shrink); in
//     classic mode every parent slot gets an equal share — the old paper chart.
//   • A missing parent is an EMPTY slot (drawn, never holds a node), so the
//     chart shows where the record runs out. Someone reached twice (pedigree
//     collapse) is placed once, at their first slot in generation order; the
//     other slot is a GHOST echo pointing at them, and nothing hangs above it.
//   • Ring radii grow so neighbours never sit closer than `spacing` along the
//     arc, and rings stay at least `ringGap` apart.
//   • Descendants (children by birth order) fan out in the opposite half —
//     whatever the ancestor span leaves (a 360° fan leaves no room: none).
//   • The hub's own generation stands beside them: spouses/partners right
//     next to the hub, siblings (full, half) flanking it — on the baseline of
//     a 180° fan (elder siblings left, the spouse and younger ones right), on
//     a small ring inside the hub's hole for 270° / 360° (`baselineKin`).
//   • Everyone else waits on faint outer orbits ("the gallery") hugging the
//     fan, closest kin first, packed from the top — never piled on one point.

import type { KinIndex } from '../kinship/kinshipGraph'
import { hopsFrom } from '../kinship/kinshipGraph'

export type FanSpan = 180 | 270 | 360
export const FAN_SPANS: FanSpan[] = [180, 270, 360]

export interface FanConfig {
  mainId?: string | null
  span?: FanSpan
  /** null/undefined = auto (on when the hub has children) */
  descendants?: boolean | null
  /** false = classic fixed slots */
  compact?: boolean
}

export interface FanSlot {
  /** generation: 1 = parents … (always positive; `desc` tells the side) */
  gen: number
  desc: boolean
  /** wedge, radians (screen space), a0 < a1 */
  a0: number
  a1: number
  /** the person standing in this slot; null = unknown parent (empty slot) */
  id: string | null
  /** pedigree collapse: this slot repeats `ghostOf`, placed elsewhere */
  ghostOf?: string
  /** the person one generation nearer the hub this slot hangs from */
  from: string
  /** the link to `from` is an adoption */
  adoptive?: boolean
  /** which half of the ancestor fan ('p' paternal, 'm' maternal), 'd' below */
  side: 'p' | 'm' | 'd'
}

export interface FanRing {
  gen: number
  desc: boolean
  /** node radius (centre of the band) */
  r: number
  /** band edges */
  r0: number
  r1: number
  /** real people on it */
  count: number
}

export type FanKinKind = 'spouse' | 'sibling' | 'half'

export interface FanResult {
  targets: Record<string, { x: number; y: number }>
  /** the hub's own generation beside it (spouses, siblings) — genOf 0 too */
  kinOf: Record<string, FanKinKind>
  /** where they stand: the baseline row (180°) or a ring in the hub's hole */
  kinRow: { kind: 'row'; y: number; x0: number; x1: number } | { kind: 'ring'; r: number } | null
  slots: FanSlot[]
  rings: FanRing[]
  /** person id → generation (>0 ancestor, <0 descendant, 0 hub); the gallery is absent */
  genOf: Record<string, number>
  /** person id → their wedge's centre angle, UNWRAPPED within the fan */
  angleOf: Record<string, number>
  /** people parked on the gallery orbits, closest first */
  others: string[]
  /** the gallery's radial extent (null when nobody waits there) */
  gallery: { r0: number; r1: number; rings: number[]; spans: number[] } | null
  /** fan geometry, radians */
  axis: number
  span: number
  descAxis: number
  descSpan: number
  /** were descendants laid out */
  descendants: boolean
  /** the fan's own extent (hub + every ring, without the gallery) */
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
}

export interface FanOpts {
  cx?: number
  cy?: number
  span?: FanSpan | number
  descendants?: boolean | null
  compact?: boolean
  /** radius of ring 1 */
  base?: number
  /** minimum gap between consecutive rings */
  ringGap?: number
  /** minimum arc distance between neighbours on a ring */
  spacing?: number
  /** gallery spacing (arc + orbit step) */
  gallerySpacing?: number
  /** tighter gallery spacing once more than `crowd` people wait there */
  crowdSpacing?: number
  crowd?: number
  /** deepest generation drawn (each side) */
  maxGen?: number
  /** gender_t (0 male … 1 female) per person; null/undefined = unknown */
  genderOf?: (id: string) => number | null | undefined
}

const TAU = Math.PI * 2
export const FAN_AXIS = -Math.PI / 2

interface TreeNode {
  id: string | null
  ghostOf?: string
  from: string
  adoptive?: boolean
  gen: number
  kids: TreeNode[]
  weight: number
  side: 'p' | 'm' | 'd'
  a0: number
  a1: number
}

/** Who stands where in the gender order: 0 = left (male-ish) … 1 = right. */
function genderPos(index: KinIndex, id: string, genderOf?: FanOpts['genderOf']): number {
  const t = genderOf?.(id)
  if (typeof t === 'number' && Number.isFinite(t)) return Math.max(0, Math.min(1, t))
  const s = index.sex.get(id)
  return s === 'm' ? 0 : s === 'f' ? 1 : 0.5
}

/** A person's parents in fan order (left → right), with their adoption flag.
 *  Exported for the tests. */
export function orderedParents(
  index: KinIndex,
  id: string,
  genderOf?: FanOpts['genderOf']
): { id: string; adoptive: boolean }[] {
  const ps = (index.parents.get(id) || []).map((p) => ({ id: p.id, adoptive: !!p.adoptive }))
  return ps.sort((a, b) => {
    const ga = genderPos(index, a.id, genderOf)
    const gb = genderPos(index, b.id, genderOf)
    if (ga !== gb) return ga - gb
    if (a.adoptive !== b.adoptive) return a.adoptive ? 1 : -1
    const ba = index.born.get(a.id) ?? Infinity
    const bb = index.born.get(b.id) ?? Infinity
    if (ba !== bb) return ba - bb
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

/** Children in birth order (undated last, then id) — the descendant fan's order. */
function orderedChildren(index: KinIndex, id: string): { id: string; adoptive: boolean }[] {
  const cs = (index.children.get(id) || []).map((c) => ({ id: c.id, adoptive: !!c.adoptive }))
  return cs.sort((a, b) => {
    const ba = index.born.get(a.id) ?? Infinity
    const bb = index.born.get(b.id) ?? Infinity
    if (ba !== bb) return ba - bb
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

/** How many generations of ancestors a person has on record (0 = none). */
export function ancestryDepth(index: KinIndex, id: string, cap = 24): number {
  let depth = 0
  let frontier = [id]
  const seen = new Set([id])
  while (frontier.length && depth < cap) {
    const next: string[] = []
    for (const p of frontier) {
      for (const par of index.parents.get(p) || []) {
        if (seen.has(par.id)) continue
        seen.add(par.id)
        next.push(par.id)
      }
    }
    if (!next.length) break
    depth++
    frontier = next
  }
  return depth
}

/** Default hub: the person with the deepest ancestry (ties → most ancestors
 *  on record, then first in `ids`). */
export function defaultFanCentre(index: KinIndex, ids: string[]): string | null {
  let best: string | null = null
  let bestDepth = -1
  let bestCount = -1
  for (const id of ids) {
    // Only people with parents can beat a leafless default — skip the scan.
    if (bestDepth > 0 && !(index.parents.get(id) || []).length) continue
    const d = ancestryDepth(index, id)
    if (d < bestDepth) continue
    let count = 0
    if (d === bestDepth || d > 0) {
      const seen = new Set<string>()
      const stack = [id]
      while (stack.length) {
        const p = stack.pop()!
        for (const par of index.parents.get(p) || []) {
          if (seen.has(par.id)) continue
          seen.add(par.id)
          stack.push(par.id)
        }
      }
      count = seen.size
    }
    if (d > bestDepth || (d === bestDepth && count > bestCount)) {
      best = id
      bestDepth = d
      bestCount = count
    }
  }
  return best
}

/** Does the hub get a descendant fan? (explicit choice, else: has children) */
export function fanWantsDescendants(index: KinIndex, mainId: string, cfg?: boolean | null) {
  if (cfg === true || cfg === false) return cfg
  return (index.children.get(mainId) || []).length > 0
}

/** The generation caption key for a ring — the canvas translates it
 *  (graph.fan.gen.<key>, `n` = the generation number for the generic ones):
 *  parents, grandparents, great-grandparents, 2× and 3× great, then
 *  "nth-generation ancestors"; the same ladder downward for descendants. */
const UP_KEYS = ['parents', 'grandparents', 'greatGrandparents', 'gen4Up', 'gen5Up']
const DOWN_KEYS = ['children', 'grandchildren', 'greatGrandchildren', 'gen4Down', 'gen5Down']
export function generationLabel(gen: number, desc: boolean): { key: string; n: number } {
  const g = Math.max(1, Math.round(gen))
  const keys = desc ? DOWN_KEYS : UP_KEYS
  return { key: g <= keys.length ? keys[g - 1] : desc ? 'nthDown' : 'nthUp', n: g }
}

/** The hub's own generation, nearest first: spouses / partners (current
 *  before ended), then siblings by birth — full siblings share every parent,
 *  half siblings some (explicit `sibling` rows count as full). */
export function baselineKin(
  index: KinIndex,
  mainId: string
): { id: string; kind: FanKinKind; born: number | null }[] {
  const out: { id: string; kind: FanKinKind; born: number | null }[] = []
  const seen = new Set<string>([mainId])
  const born = (id: string) => index.born.get(id) ?? null
  const spouses = [...(index.spouses.get(mainId) || [])].sort(
    (a, b) => Number(a.ended) - Number(b.ended) || cmpBorn(born(a.id), born(b.id), a.id, b.id)
  )
  for (const sp of spouses) {
    if (seen.has(sp.id)) continue
    seen.add(sp.id)
    out.push({ id: sp.id, kind: 'spouse', born: born(sp.id) })
  }
  const mine = new Set((index.parents.get(mainId) || []).map((p) => p.id))
  const sibs: { id: string; kind: FanKinKind; born: number | null }[] = []
  for (const pid of mine) {
    for (const c of index.children.get(pid) || []) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      const theirs = (index.parents.get(c.id) || []).map((p) => p.id)
      const shared = theirs.filter((x) => mine.has(x)).length
      const full = shared === mine.size && shared === new Set(theirs).size
      sibs.push({ id: c.id, kind: full ? 'sibling' : 'half', born: born(c.id) })
    }
  }
  for (const id of index.explicitSiblings.get(mainId) || []) {
    if (seen.has(id)) continue
    seen.add(id)
    sibs.push({ id, kind: 'sibling', born: born(id) })
  }
  sibs.sort((a, b) => cmpBorn(a.born, b.born, a.id, b.id))
  return out.concat(sibs)
}

function cmpBorn(a: number | null, b: number | null, ia: string, ib: string) {
  if (a != null && b != null && a !== b) return a - b
  if (a == null && b != null) return 1
  if (b == null && a != null) return -1
  return ia < ib ? -1 : ia > ib ? 1 : 0
}

/** Build one side of the fan (ancestors or descendants) as a slot tree.
 *  `placed` is shared across both sides so nobody stands twice. */
function buildTree(
  index: KinIndex,
  mainId: string,
  desc: boolean,
  maxGen: number,
  placed: Set<string>,
  genderOf?: FanOpts['genderOf']
): TreeNode {
  const root: TreeNode = {
    id: mainId,
    from: mainId,
    gen: 0,
    kids: [],
    weight: 0,
    side: desc ? 'd' : 'p',
    a0: 0,
    a1: 0
  }
  // Breadth-first, so the FIRST slot (generation order, then left → right)
  // keeps the person and a later one becomes their ghost.
  let level: TreeNode[] = [root]
  for (let g = 1; g <= maxGen && level.length; g++) {
    const next: TreeNode[] = []
    for (const node of level) {
      if (!node.id || node.ghostOf) continue
      const rel = desc ? orderedChildren(index, node.id) : orderedParents(index, node.id, genderOf)
      const kids: TreeNode[] = rel.map((r) => {
        const ghost = placed.has(r.id)
        if (!ghost) placed.add(r.id)
        return {
          id: ghost ? null : r.id,
          ghostOf: ghost ? r.id : undefined,
          from: node.id!,
          adoptive: r.adoptive || undefined,
          gen: g,
          kids: [],
          weight: 0,
          side: desc ? 'd' : node.side,
          a0: 0,
          a1: 0
        }
      })
      if (!desc) {
        // Two parent slots at least: a lone known parent takes their own
        // half, the other half stays an empty (unknown) slot.
        if (kids.length === 0) {
          kids.push(emptySlot(node, g), emptySlot(node, g))
        } else if (kids.length === 1) {
          const k = kids[0]
          const pos = genderPos(index, k.id || k.ghostOf || '', genderOf)
          if (pos > 0.5) kids.unshift(emptySlot(node, g))
          else kids.push(emptySlot(node, g))
        }
        if (g === 1) {
          // The hub's own parents name the halves: left paternal, right maternal.
          kids.forEach((k, i) => (k.side = i < kids.length / 2 ? 'p' : 'm'))
        }
      }
      for (const k of kids) if (k.id) next.push(k)
      // Angles grow right → left along the bottom: reverse so the eldest
      // child stands on the left, as on the ancestor side.
      node.kids = desc ? kids.reverse() : kids
    }
    level = next
  }
  return root
}

function emptySlot(node: TreeNode, g: number): TreeNode {
  return {
    id: null,
    from: node.id!,
    gen: g,
    kids: [],
    weight: 0,
    side: node.side,
    a0: 0,
    a1: 0
  }
}

/** Subtree weights: compact = leaves count (an empty / ghost slot is half a
 *  leaf), classic = 1 (equal shares are applied while dividing). */
function weigh(node: TreeNode): number {
  if (!node.kids.length) {
    node.weight = node.id ? 1 : 0.5
    return node.weight
  }
  let sum = 0
  for (const k of node.kids) sum += weigh(k)
  node.weight = Math.max(node.id ? 1 : 0.5, sum)
  return node.weight
}

function divide(node: TreeNode, a0: number, a1: number, compact: boolean, out: TreeNode[]) {
  node.a0 = a0
  node.a1 = a1
  if (node.gen > 0) out.push(node)
  const kids = node.kids
  if (!kids.length) return
  const total = compact ? kids.reduce((s, k) => s + k.weight, 0) : kids.length
  let a = a0
  for (const k of kids) {
    const share = compact ? k.weight / total : 1 / kids.length
    const b = a + (a1 - a0) * share
    divide(k, a, b, compact, out)
    a = b
  }
}

/** Radii for one side: ring g sits at least ringGap past ring g−1 and far
 *  enough out that neighbouring slots are `spacing` apart along the arc. */
function ringRadii(
  bySlotGen: Map<number, TreeNode[]>,
  maxG: number,
  base: number,
  ringGap: number,
  spacing: number,
  fullCircle: boolean
): number[] {
  const radii: number[] = [0]
  for (let g = 1; g <= maxG; g++) {
    const slots = (bySlotGen.get(g) || []).slice().sort((a, b) => a.a0 - b.a0)
    let need = 0
    for (let i = 0; i < slots.length; i++) {
      const a = slots[i]
      const j = i + 1 < slots.length ? i + 1 : fullCircle && slots.length > 1 ? 0 : -1
      if (j < 0) break
      const b = slots[j]
      let gap = (b.a0 + b.a1) / 2 - (a.a0 + a.a1) / 2
      if (j === 0) gap += TAU
      if (gap <= 1e-9) continue
      // Two people need the full spacing; an empty / ghost marker is smaller.
      const want = spacing * ((a.id ? 0.5 : 0.3) + (b.id ? 0.5 : 0.3))
      need = Math.max(need, want / gap)
    }
    const prev = radii[g - 1]
    radii.push(Math.max(g === 1 ? base : prev + ringGap, need))
  }
  return radii
}

/** Lay the fan out around `mainId`. `ids` = everyone on the graph. */
export function computeFanLayout(
  ids: string[],
  mainId: string,
  index: KinIndex,
  opts: FanOpts = {}
): FanResult {
  const cx = opts.cx ?? 0
  const cy = opts.cy ?? 0
  const spanDeg = FAN_SPANS.includes(opts.span as FanSpan) ? (opts.span as number) : 180
  const span = (spanDeg / 360) * TAU
  const compact = opts.compact !== false
  const base = opts.base ?? 170
  const ringGap = opts.ringGap ?? 120
  const spacing = opts.spacing ?? 90
  let gSpacing = opts.gallerySpacing ?? spacing * 0.62
  const maxGen = Math.max(1, Math.min(24, opts.maxGen ?? 12))
  const fullCircle = spanDeg >= 360

  const targets: FanResult['targets'] = {}
  const genOf: Record<string, number> = {}
  const angleOf: Record<string, number> = {}
  const slots: FanSlot[] = []
  const rings: FanRing[] = []
  const present = new Set(ids)
  const axis = FAN_AXIS
  const descAxis = axis + Math.PI
  let descSpan = fullCircle ? 0 : Math.min(Math.PI, TAU - span)
  const wantDesc = descSpan > 0 && fanWantsDescendants(index, mainId, opts.descendants)
  const kinOf: Record<string, FanKinKind> = {}
  let kinRow: FanResult['kinRow'] = null

  let minX = cx,
    maxX = cx,
    minY = cy,
    maxY = cy
  const grow = (x: number, y: number) => {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  const placed = new Set<string>([mainId])
  if (present.has(mainId)) {
    targets[mainId] = { x: cx, y: cy }
    genOf[mainId] = 0
  }

  // ── The hub's generation: spouses + siblings beside it ───────────────────
  // (placed before the fan so an ancestor never doubles as a sibling there)
  const kin = baselineKin(index, mainId).filter((k) => present.has(k.id))
  let ringBase = base
  let kinOuter = 0
  // Sides: elder siblings left (eldest farthest), the spouse then younger
  // siblings right; undated siblings balance the sides.
  const hubBorn = index.born.get(mainId) ?? null
  const left: string[] = []
  const right: string[] = []
  const loose: string[] = []
  for (const k of kin) {
    if (k.kind === 'spouse') right.push(k.id)
    else if (k.born == null || hubBorn == null) loose.push(k.id)
    else if (k.born < hubBorn) left.unshift(k.id)
    else right.push(k.id)
  }
  for (const id of loose) (left.length <= right.length ? left : right).push(id)
  if (kin.length && spanDeg <= 180) {
    // The baseline row (the hub's swell + name need a little extra room).
    const at = (i: number) => (i + 1.15) * spacing
    left.forEach((id, i) => (targets[id] = { x: cx - at(i), y: cy }))
    right.forEach((id, i) => (targets[id] = { x: cx + at(i), y: cy }))
    kinRow = {
      kind: 'row',
      y: cy,
      x0: left.length ? cx - at(left.length - 1) : cx,
      x1: right.length ? cx + at(right.length - 1) : cx
    }
    kinOuter = at(Math.max(left.length, right.length) - 1)
    grow(kinRow.x0 - spacing * 0.5, cy + spacing * 0.45)
    grow(kinRow.x1 + spacing * 0.5, cy + spacing * 0.45)
    // Descendants keep clear of the row: their fan opens a little below it.
    if (wantDesc) {
      const m = Math.asin(Math.min(0.6, (spacing * 0.62) / base))
      descSpan = Math.max(descSpan * 0.3, descSpan - 2 * m)
    }
  } else if (kin.length) {
    // 270° / 360°: a small ring inside the hub's hole — level with the hub
    // at first (left / right as on the row), then curling down round it; at
    // 360° (parents level with the hub) they start below it instead.
    const pitch = spacing * 0.72
    const rk = Math.max(spacing * 1.05, (Math.max(left.length, right.length) * pitch) / Math.PI)
    ringBase = Math.max(base, rk + ringGap * 0.8)
    const step = pitch / rk
    const put = (id: string, a: number) =>
      (targets[id] = { x: cx + Math.cos(a) * rk, y: cy + Math.sin(a) * rk })
    if (fullCircle) {
      // 360°: the parents sit level with the hub — the kin hang below it
      left.forEach((id, i) => put(id, Math.PI / 2 + (i + 0.5) * step))
      right.forEach((id, i) => put(id, Math.PI / 2 - (i + 0.5) * step))
    } else {
      left.forEach((id, i) => put(id, Math.PI - i * step))
      right.forEach((id, i) => put(id, i * step))
    }
    kinRow = { kind: 'ring', r: rk }
    kinOuter = rk
    grow(cx - rk - spacing * 0.4, cy - rk - spacing * 0.4)
    grow(cx + rk + spacing * 0.4, cy + rk + spacing * 0.45)
  }
  for (const k of kin) {
    placed.add(k.id)
    kinOf[k.id] = k.kind
    genOf[k.id] = 0
  }

  const layoutSide = (desc: boolean, a0: number, a1: number) => {
    const root = buildTree(index, mainId, desc, maxGen, placed, opts.genderOf)
    if (!root.kids.length) return 0
    weigh(root)
    const flat: TreeNode[] = []
    divide(root, a0, a1, compact, flat)
    const byGen = new Map<number, TreeNode[]>()
    let maxG = 0
    for (const n of flat) {
      if (!byGen.has(n.gen)) byGen.set(n.gen, [])
      byGen.get(n.gen)!.push(n)
      maxG = Math.max(maxG, n.gen)
    }
    const radii = ringRadii(byGen, maxG, ringBase, ringGap, spacing, !desc && fullCircle)
    for (let g = 1; g <= maxG; g++) {
      const r = radii[g]
      const inner = g === 1 ? r - ringGap * 0.5 : (radii[g - 1] + r) / 2
      const outer = g < maxG ? (r + radii[g + 1]) / 2 : r + ringGap * 0.5
      let count = 0
      for (const n of byGen.get(g) || []) {
        slots.push({
          gen: g,
          desc,
          a0: n.a0,
          a1: n.a1,
          id: n.id,
          ghostOf: n.ghostOf,
          from: n.from,
          adoptive: n.adoptive,
          side: n.side
        })
        if (!n.id) continue
        count++
        if (!present.has(n.id)) continue
        const mid = (n.a0 + n.a1) / 2
        const x = cx + Math.cos(mid) * r
        const y = cy + Math.sin(mid) * r
        targets[n.id] = { x, y }
        genOf[n.id] = desc ? -g : g
        angleOf[n.id] = mid
      }
      rings.push({ gen: g, desc, r, r0: inner, r1: outer, count })
      // The band's outer edge bounds the fan (sampled along the wedge).
      for (let i = 0; i <= 16; i++) {
        const a = a0 + ((a1 - a0) * i) / 16
        grow(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
      }
    }
    return radii[maxG] + ringGap * 0.5
  }

  const outerA = layoutSide(false, axis - span / 2, axis + span / 2)
  const outerD = wantDesc ? layoutSide(true, descAxis - descSpan / 2, descAxis + descSpan / 2) : 0

  // ── The gallery: everyone else on outer orbits, closest kin first ─────────
  const others = ids.filter((id) => !(id in targets))
  let gallery: FanResult['gallery'] = null
  if (others.length) {
    const hops = hopsFrom(index, mainId)
    others.sort((a, b) => {
      const ha = hops.get(a) ?? Infinity
      const hb = hops.get(b) ?? Infinity
      if (ha !== hb) return ha - hb
      return a < b ? -1 : a > b ? 1 : 0
    })
    if (others.length > (opts.crowd ?? 40) && opts.crowdSpacing) gSpacing = opts.crowdSpacing
    // Hug the fan: the first orbit sits just past its outermost band.
    const r0 = Math.max(outerA, outerD, kinOuter + spacing * 0.5, base * 0.6) + gSpacing * 0.9
    const step = gSpacing * 1.1
    const orbitRs: number[] = []
    const spans: number[] = []
    let i = 0
    let r = r0
    while (i < others.length) {
      const cap = Math.max(6, Math.floor((TAU * r) / gSpacing))
      const n = Math.min(cap, others.length - i)
      // A full orbit spreads evenly (alternate orbits offset half a step,
      // like a brick wall); a partial one packs outward from the top.
      const off = (orbitRs.length % 2) * 0.5
      const pitch = gSpacing / r
      for (let j = 0; j < n; j++) {
        const a =
          n === cap
            ? axis + ((j + off) / n) * TAU
            : axis + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * pitch
        const id = others[i + j]
        targets[id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }
      }
      orbitRs.push(r)
      // each orbit's occupied half-angle round the top (π = all the way)
      spans.push(n === cap ? Math.PI : Math.min(Math.PI, (Math.ceil((n - 1) / 2) + 0.7) * pitch))
      i += n
      r += step
    }
    gallery = { r0, r1: orbitRs[orbitRs.length - 1], rings: orbitRs, spans }
  }

  return {
    targets,
    kinOf,
    kinRow,
    slots,
    rings,
    genOf,
    angleOf,
    others,
    gallery,
    axis,
    span,
    descAxis,
    descSpan: wantDesc ? descSpan : 0,
    descendants: wantDesc,
    bounds: { minX, minY, maxX, maxY }
  }
}

/** An axis-aligned obstacle (a node disc or its name), world units. */
export interface FanBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Where a ring's caption can run without touching anyone: the centre angle
 *  of the LARGEST free stretch of the circle (radius `r` round `cx, cy`,
 *  between angles `lo` and `hi`) that no box comes within `thick / 2` of,
 *  provided it is at least `need` long (world units, padding included).
 *  null = no stretch is long enough (the caller tries another radius). */
export function arcLabelSpot(
  boxes: FanBox[],
  cx: number,
  cy: number,
  r: number,
  lo: number,
  hi: number,
  need: number,
  thick: number
): { a: number; free: number } | null {
  if (!(r > 0) || !(hi > lo)) return null
  const h = thick / 2
  // only boxes that reach the band [r − h, r + h] matter
  const near = boxes.filter((b) => {
    const dx = Math.max(b.minX - cx, 0, cx - b.maxX)
    const dy = Math.max(b.minY - cy, 0, cy - b.maxY)
    const dMin = Math.hypot(dx, dy)
    const fx = Math.max(Math.abs(b.minX - cx), Math.abs(b.maxX - cx))
    const fy = Math.max(Math.abs(b.minY - cy), Math.abs(b.maxY - cy))
    const dMax = Math.hypot(fx, fy)
    return dMax >= r - h && dMin <= r + h
  })
  const n = Math.max(32, Math.min(1440, Math.ceil(((hi - lo) * r) / Math.max(1, h * 0.5))))
  const step = (hi - lo) / n
  let best = -1
  let bestLen = 0
  let runStart = -1
  for (let i = 0; i <= n + 1; i++) {
    let blocked = i > n
    if (!blocked) {
      const a = lo + i * step
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      for (const b of near) {
        if (x >= b.minX - h && x <= b.maxX + h && y >= b.minY - h && y <= b.maxY + h) {
          blocked = true
          break
        }
      }
    }
    if (!blocked) {
      if (runStart < 0) runStart = i
    } else if (runStart >= 0) {
      const len = (i - 1 - runStart) * step
      if (len > bestLen) {
        bestLen = len
        best = runStart
      }
      runStart = -1
    }
  }
  if (best < 0 || bestLen * r < need) return null
  return { a: lo + best * step + bestLen / 2, free: bestLen * r }
}

/** The slot whose marker sits nearest a world point (within `tol`), for the
 *  empty-slot / ghost hover. `cx, cy` = the hub's current position. */
export function fanSlotAt(
  res: Pick<FanResult, 'slots' | 'rings'>,
  cx: number,
  cy: number,
  x: number,
  y: number,
  tol: number
): FanSlot | null {
  const d = Math.hypot(x - cx, y - cy)
  if (d < 1e-6) return null
  let best: FanSlot | null = null
  let bestD = tol
  for (const s of res.slots) {
    if (s.id) continue
    const ring = res.rings.find((r) => r.gen === s.gen && r.desc === s.desc)
    if (!ring) continue
    if (Math.abs(d - ring.r) > tol) continue
    const mid = (s.a0 + s.a1) / 2
    const px = cx + Math.cos(mid) * ring.r
    const py = cy + Math.sin(mid) * ring.r
    const dd = Math.hypot(px - x, py - y)
    if (dd < bestD) {
      bestD = dd
      best = s
    }
  }
  return best
}

/** Angle on a fan between `from` and `to` after a polar glide of t ∈ [0, 1]
 *  the short way round (the re-fan glide). */
export function lerpAngle(from: number, to: number, t: number): number {
  let d = (((to - from) % TAU) + TAU) % TAU
  if (d > Math.PI) d -= TAU
  return from + d * t
}

/**
 * The fan's signature entrance: a node folds onto the fan's closed rib (its
 * own ring, on the axis) and then sweeps out to its wedge — the fan opening.
 * `sweep.to` is the node's UNWRAPPED wedge angle (so a 360° fan opens each
 * half its own way round). `t` may overshoot 1 (a springy ease): the sweep
 * runs a touch past and back. Without `sweep` (the gallery, a re-centre) the
 * node glides in polar coordinates around the hub.
 */
export function fanPath(
  s: { x: number; y: number },
  e: { x: number; y: number },
  c: { x: number; y: number },
  t: number,
  sweep: { fold: number; to: number } | null,
  split = 0.36
): { x: number; y: number } {
  const re = Math.hypot(e.x - c.x, e.y - c.y)
  if (!sweep || re < 1e-6) {
    const rs = Math.hypot(s.x - c.x, s.y - c.y)
    const as = Math.atan2(s.y - c.y, s.x - c.x)
    const ae = Math.atan2(e.y - c.y, e.x - c.x)
    const r = rs + (re - rs) * t
    const a = lerpAngle(as, ae, Math.min(1, Math.max(0, t)))
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }
  }
  if (t < split) {
    const u = t / split
    const fx = c.x + Math.cos(sweep.fold) * re
    const fy = c.y + Math.sin(sweep.fold) * re
    return { x: s.x + (fx - s.x) * u, y: s.y + (fy - s.y) * u }
  }
  const u = (t - split) / (1 - split)
  const a = sweep.fold + (sweep.to - sweep.fold) * u
  return { x: c.x + Math.cos(a) * re, y: c.y + Math.sin(a) * re }
}
