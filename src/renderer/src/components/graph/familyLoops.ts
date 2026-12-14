// Family loops (Focus pane → Loops): draw a soft, formless loop around a set of
// relatives — a mother and her children, a father and his sons, a couple and
// their brood — optionally reaching down several generations. Pure: who goes in
// each loop (`buildFamilyLoops`, over the kinship index) and the loop's outline
// (`loopOutline`, a smooth iso-contour around node circles bridged along a
// minimum spanning tree so far-apart members still share ONE loop). Drawing
// lives in `webgl/familyLoopsDraw.js`.
//
// Line rule: with "all children" a loop descends through children of the
// root's own sex (mothers → daughters, fathers → sons, couples → everyone), so
// "mother, 2 generations" = the mother, her children and her daughters'
// children. With a children filter (daughters / sons) it descends through the
// children it keeps (mother + sons, 2 gens = her sons and their sons).

import type { KinIndex, Sex } from '../kinship/kinshipGraph'

export type LoopAnchor = 'mother' | 'father' | 'parents'
export type LoopKids = 'all' | 'daughters' | 'sons'
export type LoopStyle =
  'halo' | 'haze' | 'watercolor' | 'lasso' | 'ants' | 'dotted' | 'aurora' | 'bubble' | 'comet'
export type LoopColor = 'spectrum' | 'lineage' | 'accent'
/** The outline's geometry: soft blob, squared-off box, or scalloped cloud. */
export type LoopShape = 'round' | 'square' | 'cloud'

export const LOOP_ANCHORS: LoopAnchor[] = ['mother', 'father', 'parents']
export const LOOP_KIDS: LoopKids[] = ['all', 'daughters', 'sons']
export const LOOP_STYLES: LoopStyle[] = [
  'halo',
  'haze',
  'watercolor',
  'lasso',
  'ants',
  'dotted',
  'aurora',
  'bubble',
  'comet'
]
export const LOOP_COLORS: LoopColor[] = ['spectrum', 'lineage', 'accent']
export const LOOP_SHAPES: LoopShape[] = ['round', 'square', 'cloud']
/**
 * The tuning sliders: `line` = stroke thickness (×), `room` = clearance around
 * each person (×), `waist` = how thick the loop runs between two people
 * (0 = a thread, 1 = as thick as around a person).
 */
export const LOOP_TUNING = {
  line: { min: 0.5, max: 3, step: 0.1, def: 1 },
  room: { min: 0.5, max: 2, step: 0.05, def: 1 },
  waist: { min: 0, max: 1, step: 0.05, def: 0.45 }
} as const
export type LoopTuningKey = keyof typeof LOOP_TUNING
/** Styles that move on their own (keep a frame loop alive while shown). */
export const ANIMATED_STYLES = new Set<LoopStyle>(['ants', 'aurora', 'bubble', 'comet'])
export const MAX_GENERATIONS = 4
/** Hard cap on loops drawn at once (huge trees in "everyone" scope). */
export const MAX_LOOPS = 600

export interface LoopOptions {
  anchor: LoopAnchor
  kids: LoopKids
  /** 1 = root + children, 2 = + grandchildren along the line, … */
  generations: number
  /** null = every family; a set = only loops touching these people */
  selection?: Set<string> | null
}

export interface FamilyLoop {
  /** stable id: anchor + root ids (same family → same id across rebuilds) */
  id: string
  roots: string[]
  members: string[]
  /** generation depth of the root (0 = founders); older loops wrap wider */
  gen: number
  /** generations actually reached below the root (≤ options.generations) */
  depth: number
  anchor: LoopAnchor
}

export interface LoopPrefs {
  on: boolean
  anchor: LoopAnchor
  kids: LoopKids
  generations: number
  scope: 'all' | 'selection'
  style: LoopStyle
  color: LoopColor
  shape: LoopShape
  line: number
  room: number
  waist: number
}

export const DEFAULT_LOOP_PREFS: LoopPrefs = {
  on: false,
  anchor: 'mother',
  kids: 'all',
  generations: 1,
  scope: 'all',
  style: 'halo',
  color: 'spectrum',
  shape: 'round',
  line: LOOP_TUNING.line.def,
  room: LOOP_TUNING.room.def,
  waist: LOOP_TUNING.waist.def
}

/** Coerce stored / foreign prefs onto the known values. */
export function sanitizeLoopPrefs(raw: unknown): LoopPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pick = <T>(v: unknown, list: readonly T[], d: T): T =>
    list.includes(v as T) ? (v as T) : d
  const g = Math.round(Number(r.generations))
  const tune = (key: LoopTuningKey): number => {
    const spec = LOOP_TUNING[key]
    const v = Number(r[key])
    return Number.isFinite(v) ? Math.min(spec.max, Math.max(spec.min, v)) : spec.def
  }
  return {
    on: r.on === true,
    anchor: pick(r.anchor, LOOP_ANCHORS, DEFAULT_LOOP_PREFS.anchor),
    kids: pick(r.kids, LOOP_KIDS, DEFAULT_LOOP_PREFS.kids),
    generations: Number.isFinite(g) ? Math.min(MAX_GENERATIONS, Math.max(1, g)) : 1,
    scope: r.scope === 'selection' ? 'selection' : 'all',
    style: pick(r.style, LOOP_STYLES, DEFAULT_LOOP_PREFS.style),
    color: pick(r.color, LOOP_COLORS, DEFAULT_LOOP_PREFS.color),
    shape: pick(r.shape, LOOP_SHAPES, DEFAULT_LOOP_PREFS.shape),
    line: tune('line'),
    room: tune('room'),
    waist: tune('waist')
  }
}

type LoopIndex = Pick<KinIndex, 'ids' | 'sex' | 'parents' | 'children'> &
  Partial<Pick<KinIndex, 'born'>>

/** Generation depth per person: 0 for founders, else 1 + the deepest parent. */
export function generationDepths(index: LoopIndex): Map<string, number> {
  const out = new Map<string, number>()
  const busy = new Set<string>()
  const visit = (id: string): number => {
    const known = out.get(id)
    if (known != null) return known
    if (busy.has(id)) return 0 // bad-data cycle: cut it here
    busy.add(id)
    let g = 0
    for (const p of index.parents.get(id) || []) g = Math.max(g, visit(p.id) + 1)
    busy.delete(id)
    out.set(id, g)
    return g
  }
  for (const id of index.ids) visit(id)
  return out
}

function keepsKid(sex: Sex | undefined, kids: LoopKids): boolean {
  if (kids === 'daughters') return sex === 'f'
  if (kids === 'sons') return sex === 'm'
  return true
}

function continuesLine(sex: Sex | undefined, kids: LoopKids, anchor: LoopAnchor): boolean {
  if (kids !== 'all') return keepsKid(sex, kids)
  if (anchor === 'mother') return sex === 'f'
  if (anchor === 'father') return sex === 'm'
  return true
}

/** Children sorted eldest first (stable for undated). */
function kidsOf(index: LoopIndex, id: string): string[] {
  const list = (index.children.get(id) || []).map((c) => c.id)
  const born = index.born
  if (!born) return list
  return list
    .map((k, i) => ({ k, i, b: born.get(k) ?? null }))
    .sort((a, b) => (a.b ?? Infinity) - (b.b ?? Infinity) || a.i - b.i)
    .map((x) => x.k)
}

/** Grow a loop from its roots down the line; `firstKids` overrides generation 1. */
function grow(
  index: LoopIndex,
  roots: string[],
  firstKids: string[],
  opts: LoopOptions
): { members: string[]; depth: number } {
  const members = new Set<string>(roots)
  const order = [...roots]
  let frontier = firstKids
  let depth = 0
  for (let g = 1; g <= opts.generations && frontier.length; g++) {
    const next: string[] = []
    let added = false
    for (const c of frontier) {
      if (members.has(c)) continue
      const sex = index.sex.get(c)
      if (keepsKid(sex, opts.kids)) {
        members.add(c)
        order.push(c)
        added = true
      }
      if (g < opts.generations && continuesLine(sex, opts.kids, opts.anchor)) {
        for (const k of kidsOf(index, c)) if (!members.has(k)) next.push(k)
      }
    }
    if (added) depth = g
    frontier = next
  }
  return { members: order, depth }
}

/**
 * Every loop for the chosen anchor / children / depth. Mother and father loops
 * are rooted at each person of that sex with children; couple loops at each
 * parent set (two parents, or one when the other is unknown). Loops with no
 * one besides the root(s) are dropped. Sorted oldest generation first (outer
 * loops paint under inner ones), capped at MAX_LOOPS.
 */
export function buildFamilyLoops(index: LoopIndex, opts: LoopOptions): FamilyLoop[] {
  const gens = generationDepths(index)
  const out: FamilyLoop[] = []
  const generations = Math.min(MAX_GENERATIONS, Math.max(1, Math.round(opts.generations || 1)))
  const o = { ...opts, generations }

  if (o.anchor === 'parents') {
    // Group each child by their parent set → one family unit per set.
    const units = new Map<string, { roots: string[]; kids: string[] }>()
    for (const id of index.ids) {
      const ps = [...new Set((index.parents.get(id) || []).map((p) => p.id))].sort()
      if (!ps.length) continue
      const key = ps.join('+')
      let u = units.get(key)
      if (!u) units.set(key, (u = { roots: ps, kids: [] }))
      u.kids.push(id)
    }
    for (const [key, u] of units) {
      const born = index.born
      const kids = born
        ? [...u.kids].sort((a, b) => (born.get(a) ?? Infinity) - (born.get(b) ?? Infinity))
        : u.kids
      const { members, depth } = grow(index, u.roots, kids, o)
      if (members.length <= u.roots.length) continue
      out.push({
        id: 'parents:' + key,
        roots: u.roots,
        members,
        gen: Math.min(...u.roots.map((r) => gens.get(r) ?? 0)),
        depth,
        anchor: 'parents'
      })
    }
  } else {
    const want: Sex = o.anchor === 'mother' ? 'f' : 'm'
    for (const id of index.ids) {
      if (index.sex.get(id) !== want) continue
      const kids = kidsOf(index, id)
      if (!kids.length) continue
      const { members, depth } = grow(index, [id], kids, o)
      if (members.length < 2) continue
      out.push({
        id: o.anchor + ':' + id,
        roots: [id],
        members,
        gen: gens.get(id) ?? 0,
        depth,
        anchor: o.anchor
      })
    }
  }

  let list = out
  const sel = o.selection
  if (sel) list = list.filter((l) => l.members.some((m) => sel.has(m)))
  list.sort(
    (a, b) => a.gen - b.gen || b.members.length - a.members.length || (a.id < b.id ? -1 : 1)
  )
  return list.length > MAX_LOOPS ? list.slice(0, MAX_LOOPS) : list
}

/** A stable hue (0..360) per loop id — the same family keeps its colour. */
export function loopHue(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  // golden-angle spread of the hash so neighbours differ clearly
  return (((h >>> 0) % 997) * 137.508) % 360
}

// ── Outline ────────────────────────────────────────────────────────────────

export interface LoopPoint {
  x: number
  y: number
  /** node radius (world units) */
  r: number
}

export interface OutlineOptions {
  /** clearance around each node beyond its radius (world units) */
  pad: number
  /** bridge thickness as a share of the node clearance radius (0..1) */
  bridge?: number
  /** merge softness (world units); defaults to pad */
  smooth?: number
  /** max grid cells per side (detail vs. cost) */
  maxCells?: number
  /**
   * Waist between two members, 0 (a thread) … 1 (as thick as the clearance
   * around a member). Overrides `bridge` when set.
   */
  waist?: number
  /**
   * 'square': members become rounded boxes joined by family-tree style
   * elbow connectors (down, across, down), for a squared-off outline.
   */
  shape?: 'round' | 'square'
}

/** Minimum spanning tree over points (Prim, O(n²)) → edges as index pairs. */
export function spanningTree(pts: { x: number; y: number }[]): [number, number][] {
  const n = pts.length
  if (n < 2) return []
  const inTree = new Uint8Array(n)
  const best = new Float64Array(n).fill(Infinity)
  const from = new Int32Array(n).fill(-1)
  const edges: [number, number][] = []
  best[0] = 0
  for (let it = 0; it < n; it++) {
    let u = -1
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i] < best[u])) u = i
    inTree[u] = 1
    if (from[u] >= 0) edges.push([from[u], u])
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue
      const d = (pts[u].x - pts[v].x) ** 2 + (pts[u].y - pts[v].y) ** 2
      if (d < best[v]) {
        best[v] = d
        from[v] = u
      }
    }
  }
  return edges
}

/** Signed distance to an axis-aligned box (half sizes hx, hy, corner radius rc). */
function roundBox(px: number, py: number, hx: number, hy: number, rc: number): number {
  const qx = Math.abs(px) - (hx - rc),
    qy = Math.abs(py) - (hy - rc)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc
}

/** Polynomial smooth-min (k = blend width). */
function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/**
 * A smooth closed outline around the points: the zero contour of a smooth
 * union of discs (r + pad) and capsules along the spanning tree, traced by
 * marching squares and chained into closed rings (world coords, flat
 * [x0,y0,x1,y1,…]). Usually one ring; an enclosed gap adds a hole ring.
 */
export function loopOutline(points: LoopPoint[], opts: OutlineOptions): number[][] {
  const n = points.length
  if (!n) return []
  const pad = Math.max(1, opts.pad)
  const k = opts.smooth ?? pad
  const bridgeK = Math.min(1, Math.max(0.15, opts.bridge ?? 0.55))
  const maxCells = opts.maxCells ?? 96
  const waist = opts.waist == null ? null : Math.min(1, Math.max(0, opts.waist))
  const square = opts.shape === 'square'

  let minR = Infinity,
    x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const p of points) {
    const R = p.r + pad
    if (R < minR) minR = R
    if (p.x - R < x0) x0 = p.x - R
    if (p.y - R < y0) y0 = p.y - R
    if (p.x + R > x1) x1 = p.x + R
    if (p.y + R > y1) y1 = p.y + R
  }
  // Lone member: a plain circle (no grid needed).
  if (n === 1 && !square) {
    const p = points[0]
    const R = p.r + pad
    const ring: number[] = []
    const seg = 40
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2
      ring.push(p.x + Math.cos(a) * R, p.y + Math.sin(a) * R)
    }
    return [ring]
  }

  const margin = k + 2
  x0 -= margin
  y0 -= margin
  x1 += margin
  y1 += margin
  // Thin waists need a finer grid or the marching squares lose the thread.
  const thinnest = waist == null ? minR : Math.max(minR * 0.1, minR * 1.1 * waist)
  const cell = Math.max(
    Math.min(minR * (square ? 0.25 : 0.45), thinnest * 0.8),
    Math.max(x1 - x0, y1 - y0) / maxCells,
    0.5
  )
  const nx = Math.ceil((x1 - x0) / cell) + 2
  const ny = Math.ceil((y1 - y0) / cell) + 2
  const field = new Float32Array(nx * ny).fill(1e9)

  // Splat one primitive's distance onto the grid around its box.
  const splat = (
    bx0: number,
    by0: number,
    bx1: number,
    by1: number,
    dist: (x: number, y: number) => number
  ) => {
    const reach = k + cell * 2
    const i0 = Math.max(0, Math.floor((bx0 - reach - x0) / cell))
    const i1 = Math.min(nx - 1, Math.ceil((bx1 + reach - x0) / cell))
    const j0 = Math.max(0, Math.floor((by0 - reach - y0) / cell))
    const j1 = Math.min(ny - 1, Math.ceil((by1 + reach - y0) / cell))
    for (let j = j0; j <= j1; j++) {
      const y = y0 + j * cell
      const row = j * nx
      for (let i = i0; i <= i1; i++) {
        const idx = row + i
        field[idx] = smin(field[idx], dist(x0 + i * cell, y), k)
      }
    }
  }

  for (const p of points) {
    const R = p.r + pad
    if (square) {
      const rc = R * 0.3 // corner rounding of each member's box
      splat(p.x - R, p.y - R, p.x + R, p.y + R, (x, y) => roundBox(x - p.x, y - p.y, R, R, rc))
    } else splat(p.x - R, p.y - R, p.x + R, p.y + R, (x, y) => Math.hypot(x - p.x, y - p.y) - R)
  }
  for (const [a, b] of spanningTree(points)) {
    const A = points[a],
      B = points[b]
    const rb =
      waist == null
        ? Math.min(A.r, B.r) * 0.5 + pad * bridgeK
        : Math.max(cell * 0.7, (Math.min(A.r, B.r) + pad) * 1.1 * waist)
    if (square) {
      // elbow connector: down from A to the midline, across, down to B
      const my = (A.y + B.y) / 2
      const bar = (ax: number, ay: number, bx: number, by: number) => {
        const cx = (ax + bx) / 2,
          cy = (ay + by) / 2
        const hx = Math.abs(bx - ax) / 2 + rb,
          hy = Math.abs(by - ay) / 2 + rb
        splat(cx - hx, cy - hy, cx + hx, cy + hy, (x, y) => roundBox(x - cx, y - cy, hx, hy, 0))
      }
      bar(A.x, A.y, A.x, my)
      bar(A.x, my, B.x, my)
      bar(B.x, my, B.x, B.y)
      continue
    }
    const dx = B.x - A.x,
      dy = B.y - A.y
    const L2 = dx * dx + dy * dy || 1
    splat(
      Math.min(A.x, B.x) - rb,
      Math.min(A.y, B.y) - rb,
      Math.max(A.x, B.x) + rb,
      Math.max(A.y, B.y) + rb,
      (x, y) => {
        const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2))
        return Math.hypot(x - A.x - t * dx, y - A.y - t * dy) - rb
      }
    )
  }

  return marchingRings(field, nx, ny, x0, y0, cell)
}

/**
 * Marching squares on a scalar grid (inside = negative), chained into closed
 * rings. The grid's border must be outside (positive) so every ring closes.
 * Edge ids: horizontal edge (i,j)→(i+1,j) = 2·(j·nx+i), vertical (i,j)→(i,j+1)
 * = 2·(j·nx+i)+1.
 */
export function marchingRings(
  field: Float32Array | number[],
  nx: number,
  ny: number,
  ox: number,
  oy: number,
  cell: number
): number[][] {
  const link = new Map<number, number[]>()
  const connect = (a: number, b: number) => {
    let la = link.get(a)
    if (!la) link.set(a, (la = []))
    la.push(b)
    let lb = link.get(b)
    if (!lb) link.set(b, (lb = []))
    lb.push(a)
  }
  const pos = new Map<number, [number, number]>()
  const edgePoint = (e: number): [number, number] => {
    let p = pos.get(e)
    if (p) return p
    const base = e >> 1
    const i = base % nx,
      j = (base / nx) | 0
    const va = field[base]
    const vb = e & 1 ? field[base + nx] : field[base + 1]
    const t = va === vb ? 0.5 : va / (va - vb)
    p = e & 1 ? [ox + i * cell, oy + (j + t) * cell] : [ox + (i + t) * cell, oy + j * cell]
    pos.set(e, p)
    return p
  }
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i
      const v0 = field[a] < 0 ? 1 : 0, // top-left
        v1 = field[a + 1] < 0 ? 1 : 0, // top-right
        v2 = field[a + nx + 1] < 0 ? 1 : 0, // bottom-right
        v3 = field[a + nx] < 0 ? 1 : 0 // bottom-left
      const c = v0 | (v1 << 1) | (v2 << 2) | (v3 << 3)
      if (c === 0 || c === 15) continue
      const top = 2 * a,
        bottom = 2 * (a + nx),
        left = 2 * a + 1,
        right = 2 * (a + 1) + 1
      switch (c) {
        case 1:
        case 14:
          connect(top, left)
          break
        case 2:
        case 13:
          connect(top, right)
          break
        case 3:
        case 12:
          connect(left, right)
          break
        case 4:
        case 11:
          connect(right, bottom)
          break
        case 6:
        case 9:
          connect(top, bottom)
          break
        case 7:
        case 8:
          connect(left, bottom)
          break
        case 5:
        case 10: {
          // saddle: the centre decides whether the inside corners join
          const centre = (field[a] + field[a + 1] + field[a + nx] + field[a + nx + 1]) / 4
          const joined = centre < 0 ? c === 5 : c === 10
          if (joined) {
            connect(top, right)
            connect(left, bottom)
          } else {
            connect(top, left)
            connect(right, bottom)
          }
          break
        }
      }
    }
  }
  const seen = new Set<number>()
  const rings: number[][] = []
  for (const start of link.keys()) {
    if (seen.has(start)) continue
    const ring: number[] = []
    let prev = -1,
      cur = start
    for (let guard = 0; guard < 200000; guard++) {
      seen.add(cur)
      const p = edgePoint(cur)
      ring.push(p[0], p[1])
      const nb = link.get(cur) || []
      const nxt = nb[0] !== prev ? nb[0] : nb[1]
      if (nxt == null || nxt === start || seen.has(nxt)) break
      prev = cur
      cur = nxt
    }
    if (ring.length >= 6) rings.push(chaikin(ring))
  }
  return rings
}

/** One round of Chaikin corner cutting on a closed flat ring. */
export function chaikin(ring: number[]): number[] {
  const n = ring.length / 2
  if (n < 3) return ring
  const out: number[] = new Array(n * 4)
  for (let i = 0; i < n; i++) {
    const ax = ring[i * 2],
      ay = ring[i * 2 + 1]
    const j = (i + 1) % n
    const bx = ring[j * 2],
      by = ring[j * 2 + 1]
    out[i * 4] = ax * 0.75 + bx * 0.25
    out[i * 4 + 1] = ay * 0.75 + by * 0.25
    out[i * 4 + 2] = ax * 0.25 + bx * 0.75
    out[i * 4 + 3] = ay * 0.25 + by * 0.75
  }
  return out
}

/** Signed area of a flat ring (positive = clockwise in screen space, y down). */
export function ringArea(ring: number[]): number {
  let s = 0
  const n = ring.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    s += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]
  }
  return s / 2
}

/** Even-odd point-in-rings test (rings flat [x,y,…]). */
export function pointInRings(rings: number[][], x: number, y: number): boolean {
  let inside = false
  for (const r of rings) {
    const n = r.length / 2
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = r[i * 2],
        yi = r[i * 2 + 1],
        xj = r[j * 2],
        yj = r[j * 2 + 1]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}
