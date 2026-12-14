// Pure layout math + display helpers for the People view — no Vue, DOM, or store.
//
// The card grid is virtualized over a native scroll container: only the rows near
// the viewport exist in the DOM. These geometry constants are the single source of
// truth — the view feeds them to CSS via custom properties, so the JS windowing
// math and the CSS grid can never disagree about card size or spacing.

import { toOrdinal } from '../../../../shared/calendarMath'
import { physicalAgeFor } from '../../lib/physicalAges'

export const CARD_W = 210 // card width (px) — A4 short edge (210mm) at 1px/mm
export const CARD_H = 297 // card height (px) — A4 long edge (297mm): portrait A4 aspect
export const GAP = 22 // gap between cards, both axes (px)
export const PAD = 24 // padding around the grid (px)
export const OVERSCAN_ROWS = 2 // extra card rows kept mounted above/below the viewport
export const MAX_COLS = 6 // never lay out more than this many cards per row

export const ROW_H = CARD_H + GAP // vertical distance between card rows (px)

// How many columns of fixed-width cards fit in `availWidth` px of content box
// (the grid's horizontal padding has already been subtracted). Always ≥ 1 so the
// layout never collapses while the container is still being measured (width 0),
// and capped at MAX_COLS so very wide screens don't sprawl into tiny rows.
export function columnCount(availWidth, cardW = CARD_W, gap = GAP, maxCols = MAX_COLS) {
  if (!(availWidth > 0)) return 1
  return Math.min(maxCols, Math.max(1, Math.floor((availWidth + gap) / (cardW + gap))))
}

// Total scrollable height for `count` cards laid out in `cols` columns — the
// height of the sizer element that gives the scroll container its scrollbar.
export function gridHeight(count, cols, rowH = ROW_H, pad = PAD, gap = GAP) {
  if (count <= 0 || cols <= 0) return 0
  const rows = Math.ceil(count / cols)
  return pad * 2 + rows * rowH - gap // no trailing gap after the last row
}

// The window of items to render for a given scroll position. The result is
// row-aligned (startIndex is always a multiple of cols) so the first rendered
// card starts a fresh grid row and columns stay aligned. `offsetY` is where the
// rendered block sits, applied as a single translateY on the grid container.
//
// Everything is clamped to the real row range, so a stale scrollTop (e.g. right
// after the list shrinks and the browser clamps the scroll position) can only
// ever produce an empty window — never an out-of-bounds slice.
export function rowWindow(scrollTop, viewH, count, cols, opts = {}) {
  const { rowH = ROW_H, pad = PAD, overscan = OVERSCAN_ROWS } = opts
  const rows = cols > 0 ? Math.ceil(Math.max(0, count) / cols) : 0
  if (rows === 0) return { firstRow: 0, lastRow: 0, startIndex: 0, endIndex: 0, offsetY: pad }

  const top = scrollTop - pad
  const firstRow = Math.min(rows, Math.max(0, Math.floor(top / rowH) - overscan))
  const lastRow = Math.min(rows, Math.max(firstRow, Math.ceil((top + viewH) / rowH) + overscan))

  return {
    firstRow,
    lastRow,
    startIndex: firstRow * cols,
    endIndex: Math.min(count, lastRow * cols),
    offsetY: pad + firstRow * rowH
  }
}

// ── Scroll seek (skeleton placeholders during fast flings) ──────────────────
// Velocities in px/ms, smoothed with an exponential moving average. A fling has
// to clearly outrun normal wheel scrolling (~1–3 px/ms) to start seeking, and
// must slow well below that before it stops — the gap keeps it from flickering.
export const SEEK_ENTER = 6
export const SEEK_EXIT = 1.5
const SEEK_SMOOTH = 0.6 // weight of the newest sample

// One scroll sample → the next { seeking, speed }. `dy` px moved over `dt` ms
// since the previous sample; a first sample after a pause (dt unknown or long)
// counts as standing still, so a lone programmatic jump never starts seeking.
export function seekStep(seeking, speed, dy, dt) {
  const v = dt > 0 && dt < 250 ? Math.abs(dy) / dt : 0
  const s = (speed || 0) * (1 - SEEK_SMOOTH) + v * SEEK_SMOOTH
  return { seeking: seeking ? s >= SEEK_EXIT : s > SEEK_ENTER, speed: s }
}

// Which skeleton placeholders to upgrade to real cards next: those on screen
// first (top to bottom), then the overscan rows, at most `max` per frame so a
// settle never mounts a whole screen of cards in one frame.
//   entries — [{ id, i }] skeletons still in the window (i = list index)
//   viewStart/viewEnd — list-index range that is actually on screen
export function pickHydration(entries, viewStart, viewEnd, max) {
  const onScreen = []
  const rest = []
  for (const e of entries) (e.i >= viewStart && e.i < viewEnd ? onScreen : rest).push(e)
  onScreen.sort((a, b) => a.i - b.i)
  rest.sort((a, b) => Math.abs(a.i - viewStart) - Math.abs(b.i - viewStart))
  return onScreen
    .concat(rest)
    .slice(0, Math.max(0, max))
    .map((e) => e.id)
}

// ── Person display helpers ──────────────────────────────────────────────────
// Deceased only if a death date exists and is at or before the reference year
// (people with a future "death" date are still alive as of `refYear`).
export function isDeceased(p, refYear) {
  const death = toOrdinal(p.death)
  return death != null && death <= refYear
}

// Age at the reference year, capped at the death date; null when unknown or
// nonsensical (birth after the reference year).
export function ageOf(p, refYear) {
  // A body on its own clock (time travel, stasis, the undying): physical age.
  const phys = physicalAgeFor(p.id, refYear)
  if (phys !== undefined) return phys
  const birth = toOrdinal(p.birth)
  if (birth == null) return null
  const death = toOrdinal(p.death)
  const end = death != null ? Math.min(death, refYear) : refYear
  const age = Math.floor(end - birth)
  return age >= 0 ? age : null
}

export function genderLabel(g) {
  if (g === 'male') return 'Male'
  if (g === 'female') return 'Female'
  return 'Person'
}

// Icon name (components/ui/icons.js) to show beside genderLabel().
export function genderIcon(g) {
  if (g === 'male') return 'mars'
  if (g === 'female') return 'venus'
  return 'user'
}
