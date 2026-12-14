// Trait change ticks on the Timeline lifelines (pure plan: traitTicks.ts).
// Each change of a displayed temporal trait is a small diamond on the life at
// the year it happened; the hovered one grows and the view shows its card
// ("1968 · Blacksmith"). Drawn on the fg canvas (classic and ink) in FLAT
// stage px — the tilt proxy projects it — culled to the viewport. Static: it
// never asks for frames (the fg redraws on pointer moves already).

import { riverScreenX } from './TimelineRivers.js'

const R = 4.4 // diamond half-diagonal, px
const R_HOVER = 6.2

/** Stable key of one tick (hover identity). */
export const traitTickKey = (id, t) => id + '\u0000' + t.fieldId + '\u0000' + t.year

/** Is this tick on the drawn part of the life? (after birth, up to its end / the scrubbed year) */
function shown(p, t, tYear) {
  return t.year > p.birthYear && t.year <= p.endYear && (tYear == null || t.year <= tYear)
}

/** Screen-flat x of a person's line at a year (rivers bend; lanes don't). */
function lineX(r, p, year, x0) {
  return p.path ? riverScreenX(r, p, year) : x0
}

/** Ticks are worth drawing once a decade spans a few px. */
export function traitTicksVisible(r) {
  return r.camera2.px * 10 >= 6
}

/**
 * Draw every tick. `ticks` = Map personId → TraitTick[] (chronological);
 * `hoverKey` = the hovered tick's traitTickKey or null.
 */
export function drawTraitTicks(r, ctx, c, ticks, hoverKey) {
  if (!ticks || !ticks.size || !traitTicksVisible(r)) return
  const L = r.layout
  const fb = r.flatBounds()
  const tYear = r.hooks.getTimeYear ? r.hooks.getTimeYear() : null
  ctx.save()
  ctx.lineJoin = 'round'
  let hov = null
  for (let i = 0; i < L.people.length; i++) {
    const p = L.people[i]
    const list = ticks.get(p.id)
    if (!list) continue
    const a = r._pAnim.get(p.id)
    if (!a || a.op < 0.05) continue
    const x0 = r.sx(r._lane(p.id, p.laneX))
    if (!p.path && (x0 < fb.x0 - 12 || x0 > fb.x1 + 12)) continue
    for (const t of list) {
      if (!shown(p, t, tYear)) continue
      const y = r.sy(t.year)
      if (y < fb.y0 - 8 || y > fb.y1 + 8) continue
      const x = lineX(r, p, t.year, x0)
      if (hoverKey && traitTickKey(p.id, t) === hoverKey) {
        hov = { x, y, t, op: a.op }
        continue
      }
      diamond(ctx, c, x, y, R, t.gap, a.op * 0.95)
    }
  }
  // the hovered one last, on top, with a soft ring
  if (hov) {
    ctx.globalAlpha = hov.op * 0.25
    ctx.fillStyle = c.accentStrong
    ctx.beginPath()
    ctx.arc(hov.x, hov.y, R_HOVER + 4, 0, Math.PI * 2)
    ctx.fill()
    diamond(ctx, c, hov.x, hov.y, R_HOVER, hov.t.gap, hov.op)
  }
  ctx.restore()
}

function diamond(ctx, c, x, y, s, gap, alpha) {
  // A paper diamond with a coloured rim reads on any lifeline colour (an
  // accent fill vanished into lifelines of the same hue); a gap (the value
  // ended, nothing new) gets a quiet grey rim.
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.moveTo(x, y - s)
  ctx.lineTo(x + s, y)
  ctx.lineTo(x, y + s)
  ctx.lineTo(x - s, y)
  ctx.closePath()
  ctx.fillStyle = c.bg
  ctx.fill()
  ctx.lineWidth = 1.8
  ctx.strokeStyle = gap ? c.t3 : c.accentStrong
  ctx.stroke()
  if (!gap) {
    // a dot of colour at the heart
    ctx.beginPath()
    ctx.arc(x, y, s * 0.32, 0, Math.PI * 2)
    ctx.fillStyle = c.accentStrong
    ctx.fill()
  }
}

/**
 * The tick under a flat stage point: { id, tick, key } or null. Analytic (no
 * draw needed); the nearest within `tol` px wins.
 */
export function traitTickAt(r, ticks, mx, my, tol = 7) {
  if (!ticks || !ticks.size || !traitTicksVisible(r)) return null
  const L = r.layout
  const tYear = r.hooks.getTimeYear ? r.hooks.getTimeYear() : null
  let best = null
  let bestD = tol * tol
  for (let i = 0; i < L.people.length; i++) {
    const p = L.people[i]
    const list = ticks.get(p.id)
    if (!list) continue
    const a = r._pAnim.get(p.id)
    if (!a || a.op < 0.05) continue
    const x0 = r.sx(r._lane(p.id, p.laneX))
    if (!p.path && Math.abs(x0 - mx) > tol) continue
    for (const t of list) {
      if (!shown(p, t, tYear)) continue
      const dy = r.sy(t.year) - my
      if (dy * dy > bestD) continue
      const dx = lineX(r, p, t.year, x0) - mx
      const d = dx * dx + dy * dy
      if (d <= bestD) {
        bestD = d
        best = { id: p.id, tick: t, key: traitTickKey(p.id, t) }
      }
    }
  }
  return best
}
