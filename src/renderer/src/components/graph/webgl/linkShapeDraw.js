// Break-point handles on the overlay canvas (TextGuideOverlay hands it the
// editor's `linkShape` opts — see linkShapeEditor.js). Screen-space Canvas 2D:
// the line's own path outline, magnetic snap guides, the point handles (circles
// for smooth points, rounded squares for corners — the handle morphs with the
// point's sharpness), and the ghost "+" where a click would insert a point.
//
// Looks per theme: accent ring + soft shadow (dark / light), vermilion seal dots
// on rice paper (水墨 — the palette arrives as the overlay's ink colours), lapis
// set in gold leaf (medieval). draw() returns true while something animates (a
// handle popping in, a guide fading) so the renderer keeps frames coming only
// then — idle = 0 frames.

import { worldToScreen } from './coords.js'

const POP_MS = 380
const GUIDE_IN = 120
const GUIDE_OUT = 200

// Spring-ish overshoot (≈ --ease-spring): 0 → 1 with a small bounce past 1.
function spring(k) {
  if (k >= 1) return 1
  if (k <= 0) return 0
  const c1 = 1.9,
    c3 = c1 + 1
  const x = k - 1
  return 1 + c3 * x * x * x + c1 * x * x
}

function roundRect(ctx, x, y, r, cr) {
  const c = Math.max(0, Math.min(r, cr))
  ctx.beginPath()
  ctx.moveTo(x - r + c, y - r)
  ctx.lineTo(x + r - c, y - r)
  ctx.arcTo(x + r, y - r, x + r, y - r + c, c)
  ctx.lineTo(x + r, y + r - c)
  ctx.arcTo(x + r, y + r, x + r - c, y + r, c)
  ctx.lineTo(x - r + c, y + r)
  ctx.arcTo(x - r, y + r, x - r, y + r - c, c)
  ctx.lineTo(x - r, y - r + c)
  ctx.arcTo(x - r, y - r, x - r + c, y - r, c)
  ctx.closePath()
}

export class LinkShapeDrawer {
  constructor() {
    this._gold = null
  }

  _medieval() {
    try {
      if (document.documentElement.dataset.theme !== 'medieval') return null
      if (!this._gold)
        this._gold =
          getComputedStyle(document.documentElement).getPropertyValue('--med-gold').trim() ||
          'rgb(201, 160, 67)'
      return this._gold
    } catch {
      return null
    }
  }

  /**
   * o: { links: [{ active, path?, pts: [{x, y, sharp, hot, sel}], born: [ms] }],
   *      ghost?: { x, y, born }, guides: [{ kind, a, b, born }], dying: [{…, died}],
   *      reduced }
   * c: the overlay palette (handleFill / handleRing / handleGlow / handleArm).
   */
  draw(ctx, o, t, c, ink) {
    if (!o) return false
    const now = performance.now()
    let busy = false
    const gold = ink ? null : this._medieval()
    ctx.save()

    // ── the line's own path (a calm outline while it's being shaped) ─────────
    for (const L of o.links) {
      if (!L.path || L.path.length < 2) continue
      ctx.globalAlpha = ink ? 0.4 : 0.5
      ctx.strokeStyle = c.handleArm
      ctx.lineWidth = 1.25
      ctx.beginPath()
      L.path.forEach((p, i) => {
        const s = worldToScreen(p.x, p.y, t)
        if (i) ctx.lineTo(s.x, s.y)
        else ctx.moveTo(s.x, s.y)
      })
      ctx.stroke()
    }

    // ── snap guides: thin dashed accent lines that fade in / out ─────────────
    const guide = (g, alpha) => {
      const a = worldToScreen(g.a.x, g.a.y, t),
        b = worldToScreen(g.b.x, g.b.y, t)
      const dx = b.x - a.x,
        dy = b.y - a.y
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len,
        uy = dy / len
      const ext = 26
      // Anchored on a person: start just outside their rim (never over the face).
      const rim = g.rim ? g.rim * (t.k || 1) * (a.s || 1) + 3 : 0
      if (rim && len <= rim + 2) return
      const x0 = rim ? a.x + ux * rim : a.x - ux * ext,
        y0 = rim ? a.y + uy * rim : a.y - uy * ext
      ctx.globalAlpha = alpha
      ctx.strokeStyle = c.handleArm
      ctx.lineWidth = 1
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(b.x + ux * ext, b.y + uy * ext)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.lineWidth = 1.25
      ctx.beginPath()
      if (rim) {
        // a small tick across the guide at the rim: "aligned with this person"
        ctx.moveTo(x0 - uy * 3.5, y0 + ux * 3.5)
        ctx.lineTo(x0 + uy * 3.5, y0 - ux * 3.5)
      } else {
        // the anchor it aligned with: a small cross, like a vector editor
        ctx.moveTo(a.x - 3, a.y - 3)
        ctx.lineTo(a.x + 3, a.y + 3)
        ctx.moveTo(a.x + 3, a.y - 3)
        ctx.lineTo(a.x - 3, a.y + 3)
      }
      ctx.stroke()
    }
    for (const g of o.guides) {
      const k = o.reduced ? 1 : Math.min(1, (now - g.born) / GUIDE_IN)
      if (k < 1) busy = true
      guide(g, 0.85 * k)
    }
    for (const g of o.dying) {
      const k = 1 - (now - g.died) / GUIDE_OUT
      if (k <= 0 || o.reduced) continue
      busy = true
      guide(g, 0.85 * k)
    }
    ctx.globalAlpha = 1

    // ── the handles ──────────────────────────────────────────────────────────
    for (const L of o.links) {
      const base = L.active ? 1 : 0.55
      L.pts.forEach((p, i) => {
        const s = worldToScreen(p.x, p.y, t)
        const k = o.reduced ? 1 : (now - (L.born[i] ?? 0)) / POP_MS
        if (k < 1) busy = true
        const pop = o.reduced ? 1 : 0.6 + 0.4 * spring(Math.max(0, k))
        const big = p.sel || p.hot
        const r = (big ? 6.5 : 5) * pop
        const cr = r - (r - 1.8) * Math.max(0, Math.min(1, p.sharp)) // circle → rounded square
        ctx.globalAlpha = base * Math.min(1, Math.max(0, k * 3))
        if (p.sel) {
          // selected: a soft halo around it
          ctx.fillStyle = c.handleGlow
          ctx.globalAlpha *= 0.28
          roundRect(ctx, s.x, s.y, r + 5, cr + 5)
          ctx.fill()
          ctx.globalAlpha = base
        }
        if (ink) {
          // 水墨: a vermilion seal dot with a paper hairline inside
          ctx.fillStyle = c.handleFill
          roundRect(ctx, s.x, s.y, r, cr)
          ctx.fill()
          ctx.strokeStyle = c.handleRing
          ctx.lineWidth = 1
          roundRect(ctx, s.x, s.y, Math.max(1, r - 2), Math.max(0.5, cr - 2))
          ctx.stroke()
          return
        }
        ctx.shadowColor = 'rgba(0,0,0,0.28)'
        ctx.shadowBlur = big ? 8 : 5
        ctx.shadowOffsetY = 1
        ctx.fillStyle = p.sel ? c.handleFill : gold || c.handleRing
        roundRect(ctx, s.x, s.y, r, cr)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0
        ctx.lineWidth = gold ? 1.75 : 2
        ctx.strokeStyle = p.sel ? gold || c.handleRing : c.handleFill
        ctx.stroke()
      })
    }

    // ── the ghost "+": where a click would add a point ──────────────────────
    if (o.ghost) {
      const s = worldToScreen(o.ghost.x, o.ghost.y, t)
      const k = o.reduced ? 1 : (now - o.ghost.born) / POP_MS
      if (k < 1) busy = true
      const r = 7 * (o.reduced ? 1 : 0.6 + 0.4 * spring(Math.max(0, k)))
      ctx.globalAlpha = 0.95 * Math.min(1, Math.max(0, k * 3))
      if (!ink) {
        ctx.shadowColor = 'rgba(0,0,0,0.22)'
        ctx.shadowBlur = 6
        ctx.shadowOffsetY = 1
      }
      ctx.fillStyle = ink ? c.handleRing : gold || c.handleRing
      ctx.beginPath()
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.strokeStyle = c.handleFill
      ctx.lineWidth = 1.5
      ctx.stroke()
      const a = r * 0.5
      ctx.lineWidth = 1.75
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(s.x - a, s.y)
      ctx.lineTo(s.x + a, s.y)
      ctx.moveTo(s.x, s.y - a)
      ctx.lineTo(s.x, s.y + a)
      ctx.stroke()
    }
    ctx.restore()
    return busy
  }
}
