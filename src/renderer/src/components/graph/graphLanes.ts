// Graph lanes — pure math (no D3 / Three / store). Tests: tests/graphLanes.test.js.
//
// With lanes on (Free, Birth and Generations; per scene layout type, stored as
// `scene.layouts[type].config.lanes`) every person stands in a vertical
// column at x = lane · width. Lanes are SHARED: two people collide only when
// they stand in the same lane AND their vertical bands overlap (|Δy| <
// clearance) — so a grandparent and a grandchild can share a column, and in
// Generations a cell is one lane × one row.
//
// Positions stay the source of truth (the lane is derived from x), so every
// existing save / undo / export path keeps working unchanged.
//
// Moves:
//   • push  — the dropped people take their cells; whoever they land on slides
//             one lane over (`dir`), and the ripple stops at the first gap.
//   • insert — a whole lane opens: everyone at/after the target lane (in `dir`)
//             shifts by one, whatever their height.

export type LaneWidth = 'narrow' | 'normal' | 'wide'
/** Where everyone stood the moment lanes were turned on (id → [x, y]), so
 *  turning them off can put the picture back. */
export type LaneHome = Record<string, [number, number]>
export interface LanesConfig {
  width: LaneWidth
  home?: LaneHome
}
export interface LaneItem {
  id: string
  x: number
  y: number
}
export interface LaneSeat {
  lane: number
  y: number
}

export const LANE_WIDTHS: Record<LaneWidth, number> = { narrow: 0.72, normal: 1, wide: 1.45 }
/** Base lane width (world units) at the base node radius — a sibling gap. */
export const LANE_BASE = 100
const BASE_RADIUS = 22
/** Safety cap on push ripples (each step moves one person one lane). */
const MAX_STEPS = 200000

/** A stored config, cleaned; null = lanes off. */
export function sanitizeLanes(v: unknown): LanesConfig | null {
  if (!v || typeof v !== 'object') return null
  const w = (v as { width?: unknown }).width
  const out: LanesConfig = {
    width: typeof w === 'string' && w in LANE_WIDTHS ? (w as LaneWidth) : 'normal'
  }
  const home = cleanHome((v as { home?: unknown }).home)
  if (home) out.home = home
  return out
}

function cleanHome(v: unknown): LaneHome | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const out: LaneHome = {}
  let any = false
  for (const [id, p] of Object.entries(v as Record<string, unknown>)) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    out[id] = [p[0], p[1]]
    any = true
  }
  return any ? out : null
}

/** The positions to remember when lanes go on (rounded: it is saved). */
export function homeOf(items: LaneItem[]): LaneHome {
  const r = (v: number) => Math.round(v * 10) / 10
  const out: LaneHome = {}
  for (const it of items) out[it.id] = [r(it.x), r(it.y)]
  return out
}

/**
 * Lanes off: everyone who was there when lanes went on goes back to that spot
 * (id → {x, y}, only those who would move). People added since stay put.
 * `keepY` = only x goes back (Birth: height is the birth year; Generations:
 * rows may have been renumbered since).
 */
export function returnHome(
  items: LaneItem[],
  home: LaneHome | null | undefined,
  keepY = false
): Map<string, { x: number; y: number }> {
  const moved = new Map<string, { x: number; y: number }>()
  if (!home) return moved
  for (const it of items) {
    const h = home[it.id]
    if (!h) continue
    const x = h[0]
    const y = keepY ? it.y : h[1]
    if (Math.abs(x - it.x) > 0.5 || Math.abs(y - it.y) > 0.5) moved.set(it.id, { x, y })
  }
  return moved
}

/** Lane width in world units for a node radius and a width preset. */
export function laneWidthFor(nodeRadius: number, width: LaneWidth = 'normal'): number {
  const s = Math.max(1, (nodeRadius || BASE_RADIUS) / BASE_RADIUS)
  return LANE_BASE * s * (LANE_WIDTHS[width] ?? 1)
}

export const laneOf = (x: number, w: number): number => Math.round(x / w)
export const laneX = (lane: number, w: number): number => lane * w

/**
 * The lane a drag over world x lands in, and which way it pushes: a cursor on
 * the LEFT half of a lane inserts before its occupant (they slide right, +1),
 * on the right half after it (−1). Hysteresis keeps the previous answer near
 * the borders so the preview doesn't flicker: the lane changes only past
 * `margin` beyond the border, the direction only outside a dead zone round the
 * lane centre.
 */
export function dropTarget(
  x: number,
  w: number,
  prev: { lane: number; dir: 1 | -1 } | null = null,
  margin = 0.08,
  dead = 0.12
): { lane: number; dir: 1 | -1 } {
  const u = x / w
  let lane = Math.round(u)
  if (prev && Math.abs(u - prev.lane) <= 0.5 + margin) lane = prev.lane
  const f = u - lane
  let dir: 1 | -1
  if (f < -dead) dir = 1
  else if (f > dead) dir = -1
  else if (prev && prev.lane === lane) dir = prev.dir
  else dir = f <= 0 ? 1 : -1
  return { lane, dir }
}

/** Occupancy index: lane → seats (id, y). */
class Board {
  lanes = new Map<number, Map<string, number>>()
  where = new Map<string, number>()
  constructor(private clear: number) {}
  add(id: string, lane: number, y: number) {
    let m = this.lanes.get(lane)
    if (!m) this.lanes.set(lane, (m = new Map()))
    m.set(id, y)
    this.where.set(id, lane)
  }
  remove(id: string) {
    const lane = this.where.get(id)
    if (lane == null) return
    this.lanes.get(lane)?.delete(id)
    this.where.delete(id)
  }
  /** Ids in `lane` whose band overlaps y (excluding `except`). */
  hits(lane: number, y: number, except?: string): string[] {
    const m = this.lanes.get(lane)
    if (!m) return []
    const out: string[] = []
    for (const [id, oy] of m) if (id !== except && Math.abs(oy - y) < this.clear) out.push(id)
    return out
  }
  free(lane: number, y: number, except?: string): boolean {
    const m = this.lanes.get(lane)
    if (!m) return true
    for (const [id, oy] of m) if (id !== except && Math.abs(oy - y) < this.clear) return false
    return true
  }
}

/**
 * Seat everyone in a lane, keeping left-to-right order: people are taken in x
 * order and each takes the lane nearest its x that is free at its height
 * (trying right first — the people still to come stand there — then left).
 * Someone already on a free lane stays exactly there, so a healthy board comes
 * back unchanged. Returns id → lane.
 */
export function snapAll(items: LaneItem[], w: number, clear: number): Map<string, number> {
  const board = new Board(clear)
  const out = new Map<string, number>()
  const sorted = [...items].sort((a, b) => a.x - b.x || a.y - b.y || (a.id < b.id ? -1 : 1))
  for (const it of sorted) {
    const want = laneOf(it.x, w)
    let lane = want
    for (let d = 0; ; d++) {
      if (board.free(want + d, it.y)) {
        lane = want + d
        break
      }
      if (d > 0 && board.free(want - d, it.y)) {
        lane = want - d
        break
      }
      if (d > items.length + 2) {
        lane = want + d + 1
        break
      }
    }
    board.add(it.id, lane, it.y)
    out.set(it.id, lane)
  }
  return out
}

/**
 * Seat only `fresh` people (newcomers) into free cells nearest their x,
 * leaving everyone else where they stand. Returns id → lane for the fresh.
 */
export function seatFresh(
  items: LaneItem[],
  fresh: Set<string>,
  w: number,
  clear: number
): Map<string, number> {
  const board = new Board(clear)
  for (const it of items) if (!fresh.has(it.id)) board.add(it.id, laneOf(it.x, w), it.y)
  const out = new Map<string, number>()
  for (const it of items) {
    if (!fresh.has(it.id)) continue
    const want = laneOf(it.x, w)
    let lane = want
    for (let d = 0; d <= items.length + 2; d++) {
      if (board.free(want + d, it.y)) {
        lane = want + d
        break
      }
      if (d > 0 && board.free(want - d, it.y)) {
        lane = want - d
        break
      }
    }
    board.add(it.id, lane, it.y)
    out.set(it.id, lane)
  }
  return out
}

/**
 * Where everyone ends up when `moving` (id → target seat) is dropped.
 * `others` = everyone else at their CURRENT lane + y (their home before the
 * drag). Push mode: whoever a dropped person lands on slides one lane in
 * `dir`; a slid person landing on someone pushes them on, and the ripple stops
 * at the first gap. Insert mode: everyone at/after the target lane (in `dir`)
 * shifts one lane, regardless of height — a fresh column opens.
 * Returns id → lane for every person whose lane CHANGED (movers included).
 */
export function planDrop(
  others: { id: string; lane: number; y: number }[],
  moving: Map<string, LaneSeat>,
  dir: 1 | -1,
  clear: number,
  mode: 'push' | 'insert' = 'push'
): Map<string, number> {
  const out = new Map<string, number>()
  for (const [id, s] of moving) out.set(id, s.lane)
  if (!moving.size) return out

  if (mode === 'insert') {
    // The lane the block lands on (its first lane in the push direction).
    let edge = dir > 0 ? Infinity : -Infinity
    for (const s of moving.values())
      edge = dir > 0 ? Math.min(edge, s.lane) : Math.max(edge, s.lane)
    const span = new Set([...moving.values()].map((s) => s.lane)).size
    for (const o of others) {
      if (moving.has(o.id)) continue
      if (dir > 0 ? o.lane >= edge : o.lane <= edge) out.set(o.id, o.lane + dir * span)
    }
    return out
  }

  const board = new Board(clear)
  const fixed = new Set(moving.keys())
  for (const o of others) if (!fixed.has(o.id)) board.add(o.id, o.lane, o.y)
  const yOf = new Map<string, number>(others.map((o) => [o.id, o.y]))
  const movingBoard = new Board(clear)
  for (const [id, s] of moving) movingBoard.add(id, s.lane, s.y)

  // Worklist of (lane, y, self) footprints that may displace people.
  const queue: { id: string; lane: number; y: number }[] = []
  for (const [id, s] of moving) queue.push({ id, lane: s.lane, y: s.y })
  let steps = 0
  while (queue.length && steps++ < MAX_STEPS) {
    const p = queue.shift()!
    for (const q of board.hits(p.lane, p.y, p.id)) {
      const y = yOf.get(q)!
      let lane = board.where.get(q)! + dir
      // Never come to rest on a dropped person: keep sliding past the block.
      while (movingBoard.hits(lane, y).length) lane += dir
      board.remove(q)
      board.add(q, lane, y)
      out.set(q, lane)
      queue.push({ id: q, lane, y })
    }
  }
  // Drop entries that came back to their own lane.
  for (const o of others) if (out.get(o.id) === o.lane && !moving.has(o.id)) out.delete(o.id)
  return out
}

/** Close empty lanes: the used lanes become consecutive, keeping their order
 *  and the leftmost lane where it is. Returns id → new lane (changed only). */
export function closeGaps(lanes: Map<string, number>): Map<string, number> {
  const used = [...new Set(lanes.values())].sort((a, b) => a - b)
  if (!used.length) return new Map()
  const remap = new Map<number, number>()
  used.forEach((l, i) => remap.set(l, used[0] + i))
  const out = new Map<string, number>()
  for (const [id, l] of lanes) {
    const n = remap.get(l)!
    if (n !== l) out.set(id, n)
  }
  return out
}

/** The span of lanes in use (inclusive), or null. */
export function laneSpan(lanes: Iterable<number>): [number, number] | null {
  let lo = Infinity,
    hi = -Infinity
  for (const l of lanes) {
    if (l < lo) lo = l
    if (l > hi) hi = l
  }
  return lo <= hi ? [lo, hi] : null
}
