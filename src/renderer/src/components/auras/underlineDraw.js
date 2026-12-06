// Name underlines — the aura slot painted on the LABEL canvases (the Graph's
// text overlay, the Timeline's foreground, the live preview). Canvas 2D; one
// gradient per call at most; animated off a clock `t` in seconds (pass 0 for
// a still — reduced motion, performance mode, exports).
//
// drawUnderline(ctx, { style, c1, c2 }, x0, x1, baseline, px, t, alpha)
//   x0..x1   the name's extent; px = the font size (everything scales with it)

const TAU = Math.PI * 2

function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  const n = parseInt(m ? m[1] : 'f5c542', 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function rgba(hex, a) {
  const [r, g, b] = parseHex(hex)
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`
}
function mixHex(a, b, k) {
  const p = parseHex(a)
  const q = parseHex(b)
  const m = (i) => Math.round(p[i] + (q[i] - p[i]) * k)
  return `rgb(${m(0)},${m(1)},${m(2)})`
}
/** A gradient c1 → c2 across [a, b] with a white shimmer band at `pos`
 *  (0..1 across; outside = no shimmer). */
function shimmerGrad(ctx, a, b, y, c1, c2, pos, band = 0.09) {
  const g = ctx.createLinearGradient(a, y, b, y)
  const stops = [[0, c1 === c2 ? c1 : mixHex(c1, c2, 0)]]
  if (pos > -band && pos < 1 + band) {
    const lo = Math.max(0.001, pos - band)
    const hi = Math.min(0.999, pos + band)
    const mid = Math.min(Math.max(pos, lo + 0.0005), hi - 0.0005)
    if (lo < mid) stops.push([lo, mixHex(c1, c2, lo)])
    stops.push([mid, '#ffffff'])
    if (hi > mid) stops.push([hi, mixHex(c1, c2, hi)])
  }
  stops.push([1, mixHex(c1, c2, 1)])
  for (const [o, c] of stops) g.addColorStop(o, c)
  return g
}
/** c → transparent at both ends (so a rule melts out instead of stopping). */
function fadeEnds(ctx, a, b, y, c, alpha = 1, edge = 0.14) {
  const g = ctx.createLinearGradient(a, y, b, y)
  g.addColorStop(0, rgba(c, 0))
  g.addColorStop(edge, rgba(c, alpha))
  g.addColorStop(1 - edge, rgba(c, alpha))
  g.addColorStop(1, rgba(c, 0))
  return g
}
function line(ctx, a, b, y) {
  ctx.beginPath()
  ctx.moveTo(a, y)
  ctx.lineTo(b, y)
  ctx.stroke()
}
function sparkle(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
}

export function drawUnderline(ctx, ul, x0, x1, baseline, px, t = 0, alpha = 1) {
  if (!ul || !ul.style || ul.style === 'none' || alpha <= 0.01 || !(x1 > x0) || !(px > 0)) return
  const c1 = ul.c1 || '#f5c542'
  const c2 = ul.c2 || c1
  const pad = px * 0.16
  const a = x0 - pad
  const b = x1 + pad
  const w = b - a
  const y = baseline + px * 0.3
  const th = Math.max(1.3, px * 0.12)
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash?.([])
  switch (ul.style) {
    case 'glow': {
      // A neon tube: three soft passes and a white-hot core, breathing.
      const pulse = 0.78 + 0.22 * Math.sin(t * 2.6)
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c1, 0.13 * pulse)
      ctx.lineWidth = th * 4.4
      line(ctx, a, b, y)
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c1, 0.26 * pulse)
      ctx.lineWidth = th * 2.4
      line(ctx, a, b, y)
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c1, 0.95, 0.06)
      ctx.lineWidth = th * 1.1
      line(ctx, a, b, y)
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, '#ffffff', 0.85 * pulse, 0.1)
      ctx.lineWidth = th * 0.4
      line(ctx, a + th, b - th, y)
      break
    }
    case 'gradient': {
      // Colour to colour, a shimmer of light sweeping across every few seconds.
      const pos = ((t * 0.32) % 1.7) - 0.35
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c1, 0.25)
      ctx.lineWidth = th * 2.6
      line(ctx, a, b, y)
      ctx.strokeStyle = shimmerGrad(ctx, a, b, y, c1, c2, pos)
      ctx.lineWidth = th
      line(ctx, a, b, y)
      break
    }
    case 'wave': {
      // A flowing sine, calmer at its ends.
      const amp = th * 0.95
      const k = TAU / Math.max(px * 1.15, 6)
      const steps = Math.max(12, Math.min(80, Math.round(w / 3)))
      ctx.beginPath()
      for (let i = 0; i <= steps; i++) {
        const u = i / steps
        const x = a + w * u
        const env = Math.sin(Math.PI * u) ** 0.6
        const yy = y + Math.sin(x * k - t * 4.2) * amp * env
        if (i) ctx.lineTo(x, yy)
        else ctx.moveTo(x, yy)
      }
      ctx.strokeStyle = shimmerGrad(ctx, a, b, y, c1, c2, -1)
      ctx.lineWidth = th * 0.85
      ctx.stroke()
      break
    }
    case 'double': {
      // Two fine rules, a bead of light running along the top one.
      ctx.lineWidth = th * 0.55
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c1, 1, 0.05)
      line(ctx, a, b, y)
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c2, 0.9, 0.12)
      line(ctx, a + w * 0.1, b - w * 0.1, y + th * 1.9)
      const u = (t * 0.38) % 1
      const bx = a + w * u
      const r = th * 3
      const g = ctx.createRadialGradient(bx, y, 0, bx, y, r)
      g.addColorStop(0, 'rgba(255,255,255,0.95)')
      g.addColorStop(0.35, rgba(c1, 0.6))
      g.addColorStop(1, rgba(c1, 0))
      ctx.globalAlpha = alpha * Math.sin(Math.PI * u)
      ctx.fillStyle = g
      ctx.fillRect(bx - r, y - r, r * 2, r * 2)
      break
    }
    case 'sparkle': {
      // A fine gilded rule with glints twinkling along it.
      ctx.strokeStyle = fadeEnds(ctx, a, b, y, c1, 0.95)
      ctx.lineWidth = th * 0.55
      line(ctx, a, b, y)
      const glint = mixHex(c2, '#ffffff', 0.55)
      for (let i = 0; i < 4; i++) {
        const u = (i * 0.27 + 0.1 + t * 0.07) % 1
        const tw = Math.max(0, Math.sin(t * 2.7 + i * 2.1)) ** 3
        const r = th * (1 + 2.2 * tw)
        ctx.globalAlpha = alpha * (0.35 + 0.65 * tw) * Math.sin(Math.PI * u)
        sparkle(ctx, a + w * u, y, r, glint)
      }
      break
    }
    case 'brush': {
      // A calligraphic stroke: swelling in the middle, tapering to points,
      // a sheen sliding over the wet ink.
      const steps = 28
      const top = []
      const bot = []
      for (let i = 0; i <= steps; i++) {
        const u = i / steps
        const x = a + w * u
        const h = th * 1.05 * Math.sin(Math.PI * u) ** 0.55 * (1 + 0.12 * Math.sin(u * 11 + 1.3))
        const yy = y + (u - 0.5) * th * 0.9
        top.push(x, yy - h)
        bot.push(x, yy + h * 0.8)
      }
      ctx.beginPath()
      ctx.moveTo(top[0], top[1])
      for (let i = 2; i < top.length; i += 2) ctx.lineTo(top[i], top[i + 1])
      for (let i = bot.length - 2; i >= 0; i -= 2) ctx.lineTo(bot[i], bot[i + 1])
      ctx.closePath()
      ctx.fillStyle = shimmerGrad(ctx, a, b, y, c1, c2, ((t * 0.25) % 1.8) - 0.4, 0.12)
      ctx.fill()
      break
    }
    case 'flourish': {
      // A calligrapher's swash: curls at both ends, a lozenge in the middle
      // that breathes.
      const r = Math.min(px * 0.42, w * 0.18)
      const g = ctx.createLinearGradient(a, y, b, y)
      g.addColorStop(0, c1)
      g.addColorStop(0.5, c2)
      g.addColorStop(1, c1)
      ctx.strokeStyle = g
      ctx.lineWidth = th * 0.7
      const mx = (a + b) / 2
      ctx.beginPath()
      ctx.moveTo(a + r * 1.2, y - r * 0.9)
      ctx.bezierCurveTo(a - r * 0.4, y - r * 1.4, a - r * 0.5, y, a + r * 0.6, y)
      ctx.lineTo(mx - r * 0.7, y)
      ctx.moveTo(mx + r * 0.7, y)
      ctx.lineTo(b - r * 0.6, y)
      ctx.bezierCurveTo(b + r * 0.5, y, b + r * 0.4, y - r * 1.4, b - r * 1.2, y - r * 0.9)
      ctx.stroke()
      const s = r * (0.42 + 0.08 * Math.sin(t * 2.2))
      ctx.fillStyle = c2
      ctx.beginPath()
      ctx.moveTo(mx, y - s)
      ctx.lineTo(mx + s * 0.75, y)
      ctx.lineTo(mx, y + s)
      ctx.lineTo(mx - s * 0.75, y)
      ctx.closePath()
      ctx.fill()
      ctx.globalAlpha = alpha * (0.4 + 0.4 * Math.sin(t * 2.2))
      sparkle(ctx, mx, y, s * 0.6, '#ffffff')
      break
    }
    case 'rainbow': {
      // Every hue, drifting along the line.
      const h0 = (t * 45) % 360
      const g = ctx.createLinearGradient(a, y, b, y)
      for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(h0 + i * 60) % 360}, 90%, 60%)`)
      ctx.globalAlpha = alpha * 0.28
      ctx.strokeStyle = g
      ctx.lineWidth = th * 2.8
      line(ctx, a, b, y)
      ctx.globalAlpha = alpha
      ctx.lineWidth = th
      line(ctx, a, b, y)
      break
    }
    default:
      break
  }
  ctx.restore()
}
