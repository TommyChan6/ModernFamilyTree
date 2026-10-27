// Pure keyboard-navigation math for the graph canvas (WCAG 2.1.1) — no D3, no
// Three, no store, so it is unit-testable like the other layout modules.
//
//  - a stable READING ORDER of nodes (rows top → bottom, left → right) that the
//    `[` / `]` / PageUp / PageDown keys cycle through,
//  - the nearest node in a compass direction,
//  - pan / nudge steps for the arrow keys,
//  - the pan needed to bring an off-screen node back into view.

export interface NavNode {
  id: string
  x: number
  y: number
}

export type Dir = 'left' | 'right' | 'up' | 'down'

/** Band height (world units) that counts as "the same row" for reading order. */
export const ROW_BAND = 60

/**
 * Ids in reading order: rows (y quantised into `band`-high bands) from the top,
 * left → right inside a row, id as the final tie-break so the order is total and
 * deterministic (the same graph always cycles the same way).
 */
export function readingOrder(nodes: NavNode[], band = ROW_BAND): string[] {
  const b = band > 0 ? band : ROW_BAND
  return nodes
    .filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y))
    .map((n) => ({ id: n.id, row: Math.floor(n.y / b), x: n.x }))
    .sort((p, q) => p.row - q.row || p.x - q.x || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
    .map((n) => n.id)
}

/**
 * The next (+1) or previous (-1) id in `order`, wrapping round. With no current
 * (or an unknown current) the first id is returned going forward, the last going
 * back. An empty order gives null.
 */
export function cycleId(order: string[], currentId: string | null, step: 1 | -1): string | null {
  if (!order.length) return null
  const i = currentId == null ? -1 : order.indexOf(currentId)
  if (i < 0) return step > 0 ? order[0] : order[order.length - 1]
  return order[(i + step + order.length) % order.length]
}

const UNIT: Record<Dir, { x: number; y: number }> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 }
}

/**
 * The node nearest to `from` inside a 90° cone along `dir` (y grows downward, as
 * on screen). Distance across the cone counts double, so a node straight ahead
 * beats a closer one off to the side. null when nothing lies that way.
 */
export function nearestInDirection(nodes: NavNode[], fromId: string, dir: Dir): string | null {
  const from = nodes.find((n) => n.id === fromId)
  if (!from) return null
  const u = UNIT[dir]
  let best: string | null = null
  let bestScore = Infinity
  for (const n of nodes) {
    if (n.id === fromId) continue
    const dx = n.x - from.x
    const dy = n.y - from.y
    const along = dx * u.x + dy * u.y
    if (along <= 0) continue
    const across = Math.abs(dx * u.y - dy * u.x)
    if (across > along) continue // outside the 45° half-angle
    const score = along + across * 2
    if (score < bestScore || (score === bestScore && best !== null && n.id < best)) {
      bestScore = score
      best = n.id
    }
  }
  return best
}

/** Direction named by an ArrowKey `key`, or null. */
export function dirOfKey(key: string): Dir | null {
  switch (key) {
    case 'ArrowLeft':
      return 'left'
    case 'ArrowRight':
      return 'right'
    case 'ArrowUp':
      return 'up'
    case 'ArrowDown':
      return 'down'
    default:
      return null
  }
}

export const PAN_STEP = 60
export const PAN_STEP_BIG = 240
export const NUDGE_STEP = 10
export const NUDGE_STEP_BIG = 40

/**
 * Camera translate (screen px) for an arrow key: pressing Right moves the VIEW to
 * the right, i.e. the picture slides left (the way scrolling a page works).
 */
export function panDelta(dir: Dir, big = false): { dx: number; dy: number } {
  const s = big ? PAN_STEP_BIG : PAN_STEP
  const u = UNIT[dir]
  return { dx: -u.x * s, dy: -u.y * s }
}

/** World-space move for an Alt+Arrow node nudge. */
export function nudgeDelta(dir: Dir, big = false): { dx: number; dy: number } {
  const s = big ? NUDGE_STEP_BIG : NUDGE_STEP
  const u = UNIT[dir]
  return { dx: u.x * s, dy: u.y * s }
}

/**
 * Screen-space translate that brings a point at (sx, sy) back inside a
 * `width`×`height` viewport (with `margin` px of breathing room) by centring it.
 * null when it is already comfortably visible.
 */
export function revealDelta(
  sx: number,
  sy: number,
  width: number,
  height: number,
  margin = 64
): { dx: number; dy: number } | null {
  if (sx >= margin && sx <= width - margin && sy >= margin && sy <= height - margin) return null
  return { dx: width / 2 - sx, dy: height / 2 - sy }
}
