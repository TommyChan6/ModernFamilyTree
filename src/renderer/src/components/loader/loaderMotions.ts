// Loading animations — pure data + math, no Vue/DOM (rendered by LoaderMotion.vue).
//
// The brand loader is the WEAVE: a single accent thread starts from a person
// (a knot), a teal shuttle carries it over and under the warp row by row —
// looping round the selvedge at each edge, the reed beating each new row down
// into the cloth — and when the cloth is done the thread ends in a second
// person. "Everyone is tied to someone." Then the cloth fades and it begins
// again. The other motions are alternatives the user can pick, or let rotate.

export const LOADER_MOTIONS = ['weave', 'heartbeat', 'bloom', 'knotspin', 'ripple', 'sway'] as const
export type LoaderMotionId = (typeof LOADER_MOTIONS)[number]
/** What the Style Studio offers: one motion, or 'rotate' through them all. */
export const LOADER_SETTINGS = [...LOADER_MOTIONS, 'rotate'] as const
export type LoaderSetting = (typeof LOADER_SETTINGS)[number]

/** The motion a loading screen plays. 'rotate' walks the list one step per
 *  loading screen (`turn` = how many have been shown); anything unknown falls
 *  back to the weave. */
export function pickLoaderMotion(setting: string, turn = 0): LoaderMotionId {
  if (setting === 'rotate') {
    const n = LOADER_MOTIONS.length
    return LOADER_MOTIONS[(((Math.floor(turn) || 0) % n) + n) % n]
  }
  return (LOADER_MOTIONS as readonly string[]).includes(setting)
    ? (setting as LoaderMotionId)
    : 'weave'
}

/** A random tip index that differs from the previous one (when there is a choice). */
export function nextTipIndex(count: number, previous = -1, rand = Math.random): number {
  if (count <= 1) return 0
  let i = Math.floor(rand() * count) % count
  if (i === previous) i = (i + 1) % count
  return i
}

// ── the weave ─────────────────────────────────────────────────────────────
// viewBox 0 0 200 160. Warps hang vertically; rows are woven from the bottom
// (the fell of the cloth) upward, alternating direction like a real shuttle.

export interface WeaveSegment {
  x0: number
  x1: number
}
export interface WeaveRow {
  y: number
  /** +1 = left → right, −1 = right → left */
  dir: 1 | -1
  /** Where the shuttle enters and leaves this row. */
  from: number
  to: number
  /** The weft's visible pieces: it is CUT where it passes under a warp. */
  segments: WeaveSegment[]
  /** For each warp: does this row pass OVER it (so the warp is cut instead)? */
  over: boolean[]
}
export interface WeaveLayout {
  warps: number[]
  top: number
  bottom: number
  rows: WeaveRow[]
  left: number
  right: number
  gap: number
  /** Selvedge loop radius (half the row pitch). */
  loop: number
  /** Knot A (where the thread starts) and knot B (where it ends). */
  knotA: { x: number; y: number }
  knotB: { x: number; y: number }
}

const WARP_COUNT = 7
const ROW_COUNT = 6
const PITCH = 18

export function weaveLayout(): WeaveLayout {
  const warps = Array.from({ length: WARP_COUNT }, (_, i) => 40 + i * 20)
  const left = 26
  const right = 174
  const gap = 5
  const rows: WeaveRow[] = []
  for (let r = 0; r < ROW_COUNT; r++) {
    const y = 122 - r * PITCH
    const dir: 1 | -1 = r % 2 === 0 ? 1 : -1
    const over = warps.map((_, i) => (i + r) % 2 === 0)
    // cut the weft around every warp it passes UNDER
    const segments: WeaveSegment[] = []
    let x = left
    warps.forEach((wx, i) => {
      if (!over[i]) {
        segments.push({ x0: x, x1: wx - gap })
        x = wx + gap
      }
    })
    segments.push({ x0: x, x1: right })
    rows.push({ y, dir, from: dir > 0 ? left : right, to: dir > 0 ? right : left, segments, over })
  }
  const last = rows[rows.length - 1]
  return {
    warps,
    top: 20,
    bottom: 140,
    rows,
    left,
    right,
    gap,
    loop: PITCH / 2,
    knotA: { x: 12, y: rows[0].y },
    knotB: { x: last.to === left ? 12 : 188, y: last.y }
  }
}

/** Timing (seconds). */
export const WEAVE_TIMING = {
  intro: 0.3, // knot A pops
  row: 0.5, // shuttle crossing one row
  turn: 0.14, // selvedge loop + reed beat
  outro: 0.3, // the tail runs to knot B
  hold: 0.55,
  fade: 0.45
}
export const WEAVE_CYCLE =
  WEAVE_TIMING.intro +
  ROW_COUNT * (WEAVE_TIMING.row + WEAVE_TIMING.turn) +
  WEAVE_TIMING.outro +
  WEAVE_TIMING.hold +
  WEAVE_TIMING.fade

export interface WeaveFrame {
  /** Per row: 0 = not reached, 1 = woven right across. */
  rows: number[]
  /** Per row: how far it still floats above its place (the reed beats it to 0). */
  lift: number[]
  /** Per row except the last: selvedge loop drawn 0..1. */
  loops: number[]
  shuttle: { x: number; y: number; on: boolean; dir: 1 | -1 }
  /** The reed (a faint comb line) and its strength 0..1. */
  reed: { y: number; a: number }
  knotA: number
  knotB: number
  /** The tail from the last row to knot B, 0..1. */
  tail: number
  /** Whole-cloth opacity (fades at the end of each cycle). */
  alpha: number
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeInOut = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2)
const easeOutBack = (v: number) => {
  if (v <= 0) return 0
  if (v >= 1) return 1
  const c = 1.7
  return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2
}

/** The state of the weave at time `t` seconds (any t — it loops). */
export function weaveFrame(t: number, L: WeaveLayout = weaveLayout()): WeaveFrame {
  const T = WEAVE_TIMING
  const cyc = ((t % WEAVE_CYCLE) + WEAVE_CYCLE) % WEAVE_CYCLE
  const n = L.rows.length
  const rowSpan = T.row + T.turn
  const weaveEnd = T.intro + n * rowSpan
  const rows: number[] = []
  const lift: number[] = []
  const loops: number[] = []
  let shuttle = { x: L.rows[0].from, y: L.rows[0].y, on: false, dir: 1 as 1 | -1 }
  let reed = { y: L.rows[0].y, a: 0 }
  for (let r = 0; r < n; r++) {
    const start = T.intro + r * rowSpan
    const p = clamp01((cyc - start) / T.row)
    const e = easeInOut(p)
    rows.push(e)
    // floats 4 units high while being woven, beaten down during the turn
    const beat = clamp01((cyc - start - T.row) / T.turn)
    lift.push(p <= 0 ? 4 : 4 * (1 - easeOutBack(beat)))
    if (r < n - 1) loops.push(clamp01((cyc - start - T.row) / T.turn))
    const row = L.rows[r]
    if (e > 0 && e < 1) {
      shuttle = {
        x: row.from + (row.to - row.from) * e,
        y: row.y - 4,
        on: true,
        dir: row.dir
      }
    }
    if (beat > 0 && beat < 1) reed = { y: row.y - 10 * (1 - beat), a: Math.sin(beat * Math.PI) }
  }
  const tail = clamp01((cyc - weaveEnd) / T.outro)
  const fadeStart = weaveEnd + T.outro + T.hold
  return {
    rows,
    lift,
    loops,
    shuttle,
    reed,
    // the knots pop with a little overshoot (scale may briefly exceed 1)
    knotA: easeOutBack(clamp01(cyc / T.intro)),
    knotB: tail >= 1 ? 1 : easeOutBack(clamp01((tail - 0.6) / 0.4)),
    tail: easeInOut(tail),
    alpha: 1 - clamp01((cyc - fadeStart) / T.fade)
  }
}

/** The finished cloth — what reduced motion shows, held still. */
export function weaveStill(L: WeaveLayout = weaveLayout()): WeaveFrame {
  return weaveFrame(WEAVE_CYCLE - WEAVE_TIMING.fade - WEAVE_TIMING.hold / 2, L)
}
