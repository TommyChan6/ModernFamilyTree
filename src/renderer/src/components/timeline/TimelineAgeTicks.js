// Physical-age ticks on the Timeline (shared/physicalAge.ts). Lifelines stay
// in CALENDAR time; for anyone whose body keeps its own clock this marks the
// body's age along the line: a tick every N physical years (so a frozen
// stretch shows none — a frost bracket instead — a slowed one spreads them
// out and a quickened one bunches them), a break at each jump with the age
// they left / landed at, and a faint trace of the life lived where they
// landed. Painted by TimelineAnomalies (same layer, flat stage px, through
// the tilt proxy); static — it never asks for frames.

import { ageMarks } from '../../../../shared/physicalAge'
import { billboard } from './tiltCanvas'
import { drawIcon } from '../../lib/canvasIcon.js'
import { translate } from '../../i18n'

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'
const FROST = [127, 184, 232] // the stasis kind's colour
const FROST_INK = [52, 92, 128]

const css = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a < 0 ? 0 : a > 1 ? 1 : a})`

// Marks per worldline object (the store rebuilds them on data change only).
const cache = new WeakMap()
function marksOf(w, step, until) {
  const key = step + ':' + until
  const hit = cache.get(w)
  if (hit && hit.key === key) return hit.m
  const m = ageMarks(w, step, until)
  cache.set(w, { key, m })
  return m
}

/** Tick spacing in physical years: 10 when it reads, wider when zoomed out. */
function stepFor(r, y) {
  const px = Math.abs(r.sy(y + 10) - r.sy(y))
  return px >= 18 ? 10 : px * 2 >= 18 ? 20 : px * 5 >= 18 ? 50 : 100
}

/**
 * Draw every bent worldline. `host` = the TimelineAnomalies instance (lane
 * x helpers); `S` its frame state; `yLo..yHi` the years on screen.
 */
export function drawAgeTicks(host, S, worldlines, yLo, yHi) {
  const r = S.r,
    g = S.g
  const ink = S.ink,
    light = S.light || S.ink
  const tickCol = light ? [40, 44, 58] : [226, 230, 242]
  const frost = ink ? FROST_INK : light ? [40, 110, 170] : FROST
  const step = stepFor(r, (yLo + yHi) / 2)
  const half = 6.5
  g.save()
  g.lineCap = 'round'
  for (const [id, w] of worldlines) {
    const p = host._p(S, id)
    if (!p) continue
    const op = r._pAnim.get(id)?.op ?? 1
    if (op <= 0.02) continue
    const until = Math.max(p.endYear, p.birthYear)
    const m = marksOf(w, step, until)
    const X = (c) => host._x(S, p, c)
    const capLo = Math.min(p.birthYear, p.endYear),
      capHi = Math.max(p.birthYear, p.endYear)

    // The life lived where they landed (outside the drawn capsule): a faint
    // dotted trace, so the ticks there sit on something.
    for (const pc of w.pieces) {
      if (pc.leg === 0) continue
      const c0 = pc.c0,
        c1 = Math.min(pc.c1, until)
      if (!(c1 > c0) || c1 < yLo || c0 > yHi) continue
      const segs = [
        [c0, Math.min(c1, capLo)],
        [Math.max(c0, capHi), c1]
      ]
      for (const [a, b] of segs) {
        if (!(b > a)) continue
        g.beginPath()
        g.moveTo(X(a), r.sy(a))
        g.lineTo(X(b), r.sy(b))
        g.setLineDash([2, 5])
        g.strokeStyle = css(tickCol, 0.42 * op)
        g.lineWidth = 2
        g.stroke()
        g.setLineDash([])
      }
    }

    // Frozen stretches: a frost bracket beside the line.
    for (const f of m.flats) {
      if (f.c1 < yLo || f.c0 > yHi) continue
      const x0 = X(f.c0) + 10,
        y0 = r.sy(f.c0),
        y1 = r.sy(f.c1)
      g.strokeStyle = css(frost, 0.85 * op)
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(x0 - 4, y0)
      g.lineTo(x0, y0)
      g.lineTo(X(f.c1) + 10, y1)
      g.lineTo(X(f.c1) + 6, y1)
      g.stroke()
      g.strokeStyle = css(frost, 0.35 * op)
      g.lineWidth = 1
      g.setLineDash([1.5, 3.5])
      g.beginPath()
      g.moveTo(x0 + 3, y0 + 3)
      g.lineTo(X(f.c1) + 13, y1 - 3)
      g.stroke()
      g.setLineDash([])
      const mx = (x0 + X(f.c1) + 10) / 2,
        my = (y0 + y1) / 2
      if (Math.abs(y1 - y0) > 34 && S.labels) {
        billboard(g, mx + 11, my, () => {
          drawIcon(g, 'snowflake', mx + 11, my - 8, 12, { color: css(frost, op), lineWidth: 2 })
          g.font = `600 10px ${FONT}`
          g.fillStyle = css(frost, op)
          g.textAlign = 'left'
          g.textBaseline = 'middle'
          g.fillText(
            translate('physicalAge.canvas.frozen', { n: Math.floor(f.a + 1e-9) }),
            mx + 3,
            my + 7
          )
        })
      }
    }

    // Slowed / quickened stretches: a dotted bracket with the speed.
    for (const b of m.bent) {
      if (b.c1 < yLo || b.c0 > yHi) continue
      const y0 = r.sy(b.c0),
        y1 = r.sy(b.c1)
      g.strokeStyle = css(tickCol, 0.5 * op)
      g.lineWidth = 1.2
      g.setLineDash([1, 3])
      g.beginPath()
      g.moveTo(X(b.c0) - 10, y0)
      g.lineTo(X(b.c1) - 10, y1)
      g.stroke()
      g.setLineDash([])
      if (Math.abs(y1 - y0) > 30 && S.labels) {
        const mx = (X(b.c0) + X(b.c1)) / 2 - 14,
          my = (y0 + y1) / 2
        billboard(g, mx, my, () => {
          g.font = `600 10px ${FONT}`
          g.fillStyle = css(tickCol, 0.8 * op)
          g.textAlign = 'right'
          g.textBaseline = 'middle'
          g.fillText(translate('physicalAge.rateX', { n: fmtRate(b.rate) }), mx, my)
        })
      }
    }

    // The ticks.
    let lastY = -Infinity
    // A tick that falls on a jump is said by the break's own label.
    const onJump = (t) =>
      m.jumps.some(
        (j) =>
          Math.abs(j.age - t.a) < 0.01 &&
          (Math.abs(j.from - t.c) < 0.01 || Math.abs(j.to - t.c) < 0.01)
      )
    for (const t of m.ticks) {
      if (t.c < yLo || t.c > yHi || onJump(t)) continue
      const x = X(t.c),
        y = r.sy(t.c)
      g.strokeStyle = css(tickCol, 0.7 * op)
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(x - half, y)
      g.lineTo(x + half, y)
      g.stroke()
      if (S.labels && Math.abs(y - lastY) >= 15) {
        lastY = y
        billboard(g, x + half + 3, y, () => {
          g.font = `600 9.5px ${FONT}`
          g.fillStyle = css(tickCol, 0.78 * op)
          g.textAlign = 'left'
          g.textBaseline = 'middle'
          g.fillText(String(t.a), x + half + 3, y + 0.5)
        })
      }
    }

    // Jumps: a break across the line where they left and where they landed.
    for (const j of m.jumps) {
      for (const [c, k] of [
        [j.from, 0],
        [j.to, 1]
      ]) {
        if (k === 1 && j.lost) continue
        if (c < yLo || c > yHi) continue
        const x = X(c),
          y = r.sy(c)
        g.strokeStyle = css(tickCol, 0.85 * op)
        g.lineWidth = 1.6
        for (const d of [-2.5, 2.5]) {
          g.beginPath()
          g.moveTo(x - 8, y + d + 3)
          g.lineTo(x + 8, y + d - 3)
          g.stroke()
        }
        if (S.labels) {
          billboard(g, x - 12, y, () => {
            g.font = `700 10px ${FONT}`
            g.fillStyle = css(tickCol, 0.9 * op)
            g.textAlign = 'right'
            g.textBaseline = 'middle'
            g.fillText(
              translate(k ? 'physicalAge.canvas.landed' : 'physicalAge.canvas.left', {
                n: Math.floor(j.age + 1e-9)
              }),
              x - 12,
              y + 0.5
            )
          })
        }
      }
    }
  }
  g.restore()
}

/** "0.5", "2", "0.25" — a rate without trailing zeros. */
export function fmtRate(rate) {
  return String(Math.round(rate * 100) / 100)
}
