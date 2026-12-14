// Anomalies on the graph overlay — special statuses drawn around the people
// who carry them (see shared/anomalies.ts for the kinds, anomalyGeometry.ts
// for the pure shapes). Everything is screen space, recomputed per frame
// from the projected nodes (cheap: a handful of polylines per anomaly), so
// pan / zoom / tilt / drags just work.
//
// The visual language, one signature per kind:
//   twin_soul      a living membrane bridging the bodies (gooey when close, a
//                  stretched lens when far), one shared heartbeat, and the soul
//                  itself — two sparks running a figure-eight round both.
//   time_traveler  a clock ring with a radar sweep, temporal afterimages that
//                  skip now and then, a flipping hourglass; on the Birth layout
//                  (a year axis) each jump opens a wormhole from the year they
//                  left to the year they landed.
//   possession     ghost wisps streaming from the soul's own body into the
//                  vessel; the vessel wears the soul as a misaligned double,
//                  the soul's own body a hollow, vacated ring.
//   reborn         a karmic thread through the lives in order, beads and embers
//                  flowing life → life, a lotus opening around each life
//                  (fuller with every rebirth) and its numeral.
//   parallel       a crackling RGB-split rift between the selves, a glass
//                  mirror pane with a sliding glint at its midpoint, chromatic
//                  rings that glitch.
//   revenant       a broken ring, ghost-fire licking upward, wisps rising.
//   immortal       an ouroboros — a serpent ring eating its tail — and orbiting
//                  twinkles.
// New/re-cast anomalies ignite (a shockwave + spark burst, then the effect
// springs in); toggling off fades out. Hovering a member (or the anomaly in a
// list) lifts it and quietens the rest. Reduced motion: everything still.
import { drawIcon } from '../../lib/canvasIcon.js'
import {
  figureEight,
  metaballBridge,
  catmullRom,
  bowCurve,
  trimToRims,
  arcTable,
  pointAlong,
  distToPoly,
  riftLine,
  mirrorPane,
  shortestTree,
  roman,
  lifeEnvelope,
  flipAngle,
  hash01
} from './anomalyGeometry'
import { anomalyKind } from '../../../../shared/anomalies'

const TAU = Math.PI * 2
const INTRO_MS = 1100
const IGNITE_MS = 1500
const FADE_MS = 380
const CROWD = 90 // more anomalies on screen than this: no particles

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const frac = (v) => v - Math.floor(v)
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp01(a)})`
const mix = (c, d, k) => [
  Math.round(c[0] + (d[0] - c[0]) * k),
  Math.round(c[1] + (d[1] - c[1]) * k),
  Math.round(c[2] + (d[2] - c[2]) * k)
]
const easeOutBack = (p) => {
  const c1 = 1.7,
    c3 = c1 + 1
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
}
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3)

/** '#rrggbb' → [r, g, b] (a soft blue for anything else). */
export function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return [108, 142, 245]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const CYAN = [80, 225, 255]
const MAGENTA = [255, 80, 200]
const EMBER = [255, 214, 120]
const INK = [31, 27, 22]

// ── Glow sprites (a soft radial dot per colour, painted once) ────────────────
const sprites = new Map()
function glowSprite(c) {
  const key = c.join(',')
  let s = sprites.get(key)
  if (s) return s
  if (typeof document === 'undefined') return null
  s = document.createElement('canvas')
  s.width = s.height = 64
  const g = s.getContext('2d')
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.18, rgba(mix(c, [255, 255, 255], 0.55), 0.95))
  gr.addColorStop(0.45, rgba(c, 0.45))
  gr.addColorStop(1, rgba(c, 0))
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  if (sprites.size > 64) sprites.clear()
  sprites.set(key, s)
  return s
}

// ── Frame state shared by the kind painters ──────────────────────────────────
// S = { g, T (s), speed, still, light, ink, crowd, labels, add (glow op),
//       surface, text, hits[], badgeSlots: Map }

function glow(S, x, y, size, c, a) {
  if (a <= 0.01 || size <= 0.3) return
  const sp = glowSprite(S.ink ? mix(c, INK, 0.2) : c)
  if (!sp) return
  const g = S.g
  g.globalAlpha = clamp01(a)
  const prev = g.globalCompositeOperation
  g.globalCompositeOperation = S.add
  g.drawImage(sp, x - size, y - size, size * 2, size * 2)
  g.globalCompositeOperation = prev
  g.globalAlpha = 1
}

function circle(g, x, y, r) {
  g.beginPath()
  g.arc(x, y, Math.max(0.1, r), 0, TAU)
}

/** A fading trail ending at fraction u of a path, `len` px long. */
function trail(S, poly, table, u, len, c, a, w, closed) {
  const total = table[table.length - 1]
  if (total <= 0 || a <= 0.01) return
  const g = S.g
  const N = 14
  const du = len / total / N
  let prev = pointAlong(poly, table, u, closed)
  g.lineCap = 'round'
  for (let i = 1; i <= N; i++) {
    const uu = u - du * i
    if (!closed && uu < 0) break
    const p = pointAlong(poly, table, uu, closed)
    const k = 1 - i / N
    g.strokeStyle = rgba(c, a * k * k)
    g.lineWidth = Math.max(0.4, w * (0.35 + 0.65 * k))
    g.beginPath()
    g.moveTo(prev.x, prev.y)
    g.lineTo(p.x, p.y)
    g.stroke()
    prev = p
  }
}

/** The 4-point twinkle star. */
function twinkle(g, x, y, s, c, a) {
  if (s <= 0.2 || a <= 0.01) return
  g.fillStyle = rgba(c, a)
  g.beginPath()
  g.moveTo(x, y - s)
  g.quadraticCurveTo(x, y, x + s, y)
  g.quadraticCurveTo(x, y, x, y + s)
  g.quadraticCurveTo(x, y, x - s, y)
  g.quadraticCurveTo(x, y, x, y - s)
  g.fill()
}

/** A small round badge on a member's rim with the kind's icon (or a short
 *  text). Badges of several anomalies on one person stack along the rim. */
function badge(S, p, c, a, icon, text, rot = 0) {
  if (!S.labels || p.r < 6 || a <= 0.05) return
  const slot = S.badgeSlots.get(p.id) || 0
  S.badgeSlots.set(p.id, slot + 1)
  const ang = -Math.PI / 4 - slot * 0.62
  const rr = 7.5
  const bx = p.x + Math.cos(ang) * (p.r + rr * 0.55),
    by = p.y + Math.sin(ang) * (p.r + rr * 0.55)
  const g = S.g
  g.globalAlpha = clamp01(a)
  circle(g, bx, by, rr)
  g.fillStyle = S.surface
  g.fill()
  g.lineWidth = 1.4
  g.strokeStyle = rgba(c, 0.95)
  g.stroke()
  if (text) {
    g.fillStyle = rgba(S.light || S.ink ? mix(c, INK, 0.35) : c, 1)
    g.font = '800 8.5px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, bx, by + 0.5)
  } else if (icon) {
    g.save()
    g.translate(bx, by)
    if (rot) g.rotate(rot)
    drawIcon(g, icon, 0, 0, 9.5, { color: rgba(S.light ? mix(c, INK, 0.3) : c, 1), lineWidth: 2.4 })
    g.restore()
  }
  g.globalAlpha = 1
}

/** One ripple of an ignition: a shockwave ring + a burst of sparks. */
function igniteBurst(S, p, c, q, seed) {
  if (q <= 0 || q >= 1) return
  const g = S.g
  const r0 = Math.max(p.r, 4)
  const k = easeOutCubic(q)
  g.lineWidth = 3 * (1 - q) + 0.5
  g.strokeStyle = rgba(c, (1 - q) * (1 - q) * 0.9)
  circle(g, p.x, p.y, r0 * (1.2 + 5.5 * k))
  g.stroke()
  g.lineWidth = 1
  g.strokeStyle = rgba(c, (1 - q) * 0.45)
  circle(g, p.x, p.y, r0 * (1.1 + 3.4 * k))
  g.stroke()
  if (S.crowd) return
  for (let i = 0; i < 16; i++) {
    const h = hash01(seed, i)
    const ang = (i / 16) * TAU + h * 0.6
    const d = r0 * (1.25 + 5 * k * (0.55 + 0.45 * h))
    glow(S, p.x + Math.cos(ang) * d, p.y + Math.sin(ang) * d, 5 * (1 - q) + 1, c, 1 - q)
  }
}

// ── Kind painters: (S, it, P, a, e) — P = projected members (null = hidden),
//    a = opacity, e = intro scale (springs past 1) ─────────────────────────

function paintTwinSoul(S, it, P, a, e) {
  const g = S.g,
    c = it.col
  const vis = P.filter(Boolean)
  const T = S.T
  const ringOf = (p) => ({ x: p.x, y: p.y, r: Math.max(3, p.r * 1.38 * e) })
  const pairs = vis.length === 2 ? [[0, 1]] : shortestTree(vis)
  // ── the membrane ──
  for (const [i, j] of pairs) {
    const A = ringOf(vis[i]),
      B = ringOf(vis[j])
    const spread = 0.42 + (S.still ? 0 : 0.12 * Math.sin(T * 1.7))
    const mb = metaballBridge(A, B, spread, 2.4)
    g.beginPath()
    if (mb) {
      g.moveTo(mb.p1.x, mb.p1.y)
      g.arc(A.x, A.y, A.r, mb.a1, mb.a2, false)
      g.bezierCurveTo(mb.h2.x, mb.h2.y, mb.h4.x, mb.h4.y, mb.p4.x, mb.p4.y)
      g.arc(B.x, B.y, B.r, mb.a4, mb.a3, false)
      g.bezierCurveTo(mb.h3.x, mb.h3.y, mb.h1.x, mb.h1.y, mb.p1.x, mb.p1.y)
      g.closePath()
    } else {
      // Far apart: the membrane stretches into a pinched lens between rims.
      const ang = Math.atan2(B.y - A.y, B.x - A.x)
      const breath = S.still ? 1 : 1 + 0.18 * Math.sin(T * 1.7)
      const neck = Math.max(1.2, Math.min(A.r, B.r) * 0.1 * breath)
      const nx = -Math.sin(ang),
        ny = Math.cos(ang)
      const s1 = { x: A.x + Math.cos(ang + 0.62) * A.r, y: A.y + Math.sin(ang + 0.62) * A.r }
      const t2 = {
        x: B.x + Math.cos(ang + Math.PI + 0.62) * B.r,
        y: B.y + Math.sin(ang + Math.PI + 0.62) * B.r
      }
      // Cubic sides pinched near both ends: the membrane necks down fast to
      // a taut strand across the gap (taffy), instead of a flat band.
      const dx = B.x - A.x,
        dy = B.y - A.y
      const near = Math.min(0.3, (Math.max(A.r, B.r) * 2.2) / Math.max(1, Math.hypot(dx, dy)))
      const P1 = (f, side) => [A.x + dx * f + nx * neck * side, A.y + dy * f + ny * neck * side]
      g.moveTo(s1.x, s1.y)
      g.arc(A.x, A.y, A.r, ang + 0.62, ang - 0.62 + TAU, false)
      g.bezierCurveTo(...P1(near, -1), ...P1(1 - near, -1), t2.x, t2.y)
      g.arc(B.x, B.y, B.r, ang + Math.PI + 0.62, ang + Math.PI - 0.62 + TAU, false)
      g.bezierCurveTo(...P1(1 - near, 1), ...P1(near, 1), s1.x, s1.y)
      g.closePath()
    }
    // Bright at the bodies, thinning to a glassy veil across the gap; on
    // dark grounds it adds light (a tint alone greyed the background).
    const fg = g.createLinearGradient(A.x, A.y, B.x, B.y)
    const edge = (S.light ? 0.13 : 0.16) * a
    fg.addColorStop(0, rgba(c, edge))
    fg.addColorStop(0.5, rgba(c, edge * (mb ? 0.75 : 0.25)))
    fg.addColorStop(1, rgba(c, edge))
    g.fillStyle = fg
    const op = g.globalCompositeOperation
    g.globalCompositeOperation = S.add
    g.fill()
    g.globalCompositeOperation = op
    g.lineWidth = 6
    g.strokeStyle = rgba(c, 0.1 * a)
    g.stroke()
    g.lineWidth = 1.4
    g.strokeStyle = rgba(c, 0.62 * a)
    g.stroke()
    S.hits.push({ id: it.id, poly: [A.x, A.y, B.x, B.y], pad: Math.max(A.r, B.r) * 0.6 })
  }
  // ── one heartbeat for every body (lub-dub) ──
  if (!S.still) {
    const q = frac(T * 0.62)
    for (const [start, amp] of [
      [0, 1],
      [0.16, 0.6]
    ]) {
      const k = (q - start) / 0.34
      if (k <= 0 || k >= 1) continue
      for (const p of vis) {
        g.lineWidth = 2 * (1 - k) + 0.4
        g.strokeStyle = rgba(c, (1 - k) * 0.55 * amp * a)
        circle(g, p.x, p.y, p.r * 1.38 * e + p.r * 0.75 * easeOutCubic(k))
        g.stroke()
      }
    }
  }
  // ── the soul: two sparks running a figure-eight round each pair ──
  for (const [i, j] of pairs) {
    const A = vis[i],
      B = vis[j]
    const path = figureEight(
      { x: A.x, y: A.y, r: Math.max(4, A.r * 1.72 * e) },
      { x: B.x, y: B.y, r: Math.max(4, B.r * 1.72 * e) },
      34
    )
    const table = arcTable(path, true)
    const len = table[table.length - 1]
    const period = Math.min(9, Math.max(2.4, len / 150))
    g.lineWidth = 1
    g.setLineDash([2, 6])
    g.strokeStyle = rgba(c, 0.22 * a)
    g.beginPath()
    g.moveTo(path[0], path[1])
    for (let k = 2; k < path.length; k += 2) g.lineTo(path[k], path[k + 1])
    g.closePath()
    g.stroke()
    g.setLineDash([])
    const u0 = S.still ? 0.12 : frac(T / period)
    for (const u of [u0, u0 + 0.5]) {
      if (!S.crowd) trail(S, path, table, u, 95, mix(c, [255, 255, 255], 0.25), a * 0.9, 3, true)
      const h = pointAlong(path, table, u, true)
      glow(S, h.x, h.y, 11, c, a)
    }
  }
  for (const p of vis) badge(S, p, c, a, 'infinity', null)
}

function paintTimeTraveler(S, it, P, a, e) {
  const p = P[0]
  if (!p) return
  const g = S.g,
    c = it.col,
    T = S.T
  const R = Math.max(4, p.r)
  const back = it.jumps.some((j) => j.back)
  const dir = back ? -1 : 1
  const rho = R * 1.62 * e
  // radar sweep between the rim and the clock ring
  if (g.createConicGradient && !S.still && !S.ink) {
    const ang = T * 1.25 * dir
    // the bright edge leads the turn; the tail fades out behind it
    const cg = g.createConicGradient(ang, p.x, p.y)
    const stops =
      dir > 0
        ? [
            [0, 0],
            [0.72, 0],
            [0.985, 0.34],
            [1, 0]
          ]
        : [
            [0, 0],
            [0.015, 0.34],
            [0.28, 0],
            [1, 0]
          ]
    for (const [o, al] of stops) cg.addColorStop(o, rgba(c, al * a))
    g.fillStyle = cg
    g.beginPath()
    g.arc(p.x, p.y, rho, 0, TAU)
    g.arc(p.x, p.y, R * 1.08, 0, TAU, true)
    g.fill('evenodd')
  }
  // the clock face: 12 ticks turning (backwards for a traveller to the past)
  const rot = S.still ? 0 : T * 0.12 * dir
  g.lineCap = 'round'
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * TAU + rot
    const major = i % 3 === 0
    const r1 = rho - (major ? R * 0.3 : R * 0.15)
    g.lineWidth = major ? 2 : 1.1
    g.strokeStyle = rgba(c, (major ? 0.9 : 0.6) * a)
    g.beginPath()
    g.moveTo(p.x + Math.cos(t) * r1, p.y + Math.sin(t) * r1)
    g.lineTo(p.x + Math.cos(t) * rho, p.y + Math.sin(t) * rho)
    g.stroke()
  }
  g.lineWidth = 1
  g.strokeStyle = rgba(c, 0.35 * a)
  circle(g, p.x, p.y, rho + 2.5)
  g.stroke()
  // the hands: two beads riding the ring at minute and hour speed
  const ha = -Math.PI / 2 + (S.still ? 0.9 : T * 1.1 * dir)
  const hb = -Math.PI / 2 + (S.still ? 2.6 : T * 0.09 * dir)
  glow(S, p.x + Math.cos(ha) * rho, p.y + Math.sin(ha) * rho, 6, c, a)
  glow(
    S,
    p.x + Math.cos(hb) * (rho - R * 0.18),
    p.y + Math.sin(hb) * (rho - R * 0.18),
    4.5,
    c,
    a * 0.8
  )
  // temporal afterimages: echoes of the body trailing behind, skipping now
  // and then (a glitch every few seconds)
  const glitch = !S.still && frac(T / 4.3 + it.seed01) < 0.045
  const ea = S.still ? it.seed01 * TAU : T * 0.33 + it.seed01 * TAU
  const tints = [mix(c, CYAN, 0.55), mix(c, MAGENTA, 0.55), c]
  for (let k = 1; k <= 3; k++) {
    const off =
      R * 0.3 * k * (glitch ? 2.4 : 1) * (S.still ? 1 : 0.75 + 0.25 * Math.sin(T * 1.1 + k))
    g.lineWidth = 1.3
    g.strokeStyle = rgba(S.ink ? c : tints[k - 1], ((0.5 / k) * a) / (glitch ? 0.7 : 1))
    circle(g, p.x - Math.cos(ea) * off, p.y - Math.sin(ea) * off, R * 1.02)
    g.stroke()
  }
  S.hits.push({ id: it.id, poly: [p.x, p.y], pad: rho + 4 })
  // the hourglass, turning over now and then
  badge(S, p, c, a, 'hourglass', null, S.still ? 0 : flipAngle(T + it.seed01 * 3))
  // Wormholes on a year axis (the Birth layout).
  if (S.yToScreen && it.jumps.length) paintWormholes(S, it, p, a, e)
  else if (S.labels && (it.lift || R >= 13) && it.jumps.length) {
    const j = it.jumps[0]
    pill(S, p.x, p.y + R * 1.62 + 22, S.jumpText(j), c, a * 0.95)
  }
}

/** Time-traveller wormholes on the Birth layout: a portal at the year they
 *  left (on a tether from the body) and one at the year they landed, joined
 *  by an arcing tunnel with sparks streaming the way they travelled. */
function paintWormholes(S, it, p, a, e) {
  const g = S.g,
    c = it.col,
    T = S.T
  const R = Math.max(4, p.r)
  const side = it.seed01 > 0.5 ? 1 : -1
  it.jumps.forEach((j, idx) => {
    if (j.to == null) return
    const dx = side * (R * 3.4 + idx * R * 1.6)
    const D = j.from == null ? { x: p.x, y: p.y } : S.yToScreen(p, j.from, dx)
    const A = S.yToScreen(p, j.to, dx)
    if (!D || !A) return
    // tether from the body to the departure portal
    if (j.from != null) {
      g.lineWidth = 1
      g.setLineDash([2, 4])
      g.strokeStyle = rgba(c, 0.4 * a)
      g.beginPath()
      g.moveTo(p.x, p.y)
      g.lineTo(D.x, D.y)
      g.stroke()
      g.setLineDash([])
    }
    // the tunnel
    const tunnel = bowCurve(D, A, 0.32 * side, 36)
    const table = arcTable(tunnel)
    g.lineWidth = 7
    g.strokeStyle = rgba(c, 0.08 * a)
    strokePoly(g, tunnel)
    g.lineWidth = 1.4
    g.setLineDash([7, 6])
    g.lineDashOffset = S.still ? 0 : -T * 40
    g.strokeStyle = rgba(c, 0.6 * a)
    strokePoly(g, tunnel)
    g.setLineDash([])
    g.lineDashOffset = 0
    if (!S.crowd) {
      for (let k = 0; k < 5; k++) {
        const u = S.still ? k / 5 : frac(T * 0.35 + k / 5)
        const h = pointAlong(tunnel, table, u)
        glow(S, h.x, h.y, 5.5, c, a * lifeEnvelope(u, 0.1, 0.15))
      }
    }
    portal(S, D, R * 0.8 * e, c, a, 1)
    portal(S, A, R * 0.8 * e, c, a, -1)
    // the arrival echo: a dashed ghost of the body
    g.lineWidth = 1.2
    g.setLineDash([3, 3])
    g.strokeStyle = rgba(c, 0.55 * a)
    circle(g, A.x, A.y, R * 1.05)
    g.stroke()
    g.setLineDash([])
    S.hits.push({ id: it.id, poly: tunnel, pad: 6 })
    if (S.labels) {
      yearTag(S, D, R, j.from, c, a)
      yearTag(S, A, R, j.to, c, a)
    }
  })
}

function portal(S, P, r, c, a, spin) {
  const g = S.g,
    T = S.T
  r = Math.max(3, r)
  const gr = g.createRadialGradient(P.x, P.y, 0, P.x, P.y, r * 1.5)
  gr.addColorStop(0, rgba(S.light ? mix(c, INK, 0.4) : [10, 12, 20], 0.55 * a))
  gr.addColorStop(0.55, rgba(c, 0.2 * a))
  gr.addColorStop(1, rgba(c, 0))
  g.fillStyle = gr
  circle(g, P.x, P.y, r * 1.5)
  g.fill()
  for (let k = 0; k < 3; k++) {
    const rot = (S.still ? 0 : T * 2.2 * spin) + (k * TAU) / 3
    g.lineWidth = 1.6 - k * 0.3
    g.strokeStyle = rgba(c, (0.85 - k * 0.2) * a)
    g.beginPath()
    g.ellipse(P.x, P.y, r * (1 - k * 0.22), r * (0.55 - k * 0.1), rot, 0, Math.PI * 1.3)
    g.stroke()
  }
}

function yearTag(S, P, R, year, c, a) {
  if (year == null) return
  const g = S.g
  g.font = '700 10px system-ui, sans-serif'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillStyle = rgba(S.light || S.ink ? mix(c, INK, 0.45) : mix(c, [255, 255, 255], 0.3), a)
  g.fillText(String(year), P.x + R * 1.3 + 4, P.y + 0.5)
}

function pill(S, x, y, text, c, a) {
  if (!text || a <= 0.05) return
  const g = S.g
  g.font = '700 10.5px system-ui, sans-serif'
  const w = g.measureText(text).width + 14
  const h = 17
  g.globalAlpha = clamp01(a)
  g.beginPath()
  if (g.roundRect) g.roundRect(x - w / 2, y - h / 2, w, h, h / 2)
  else g.rect(x - w / 2, y - h / 2, w, h)
  g.fillStyle = S.surface
  g.fill()
  g.lineWidth = 1
  g.strokeStyle = rgba(c, 0.8)
  g.stroke()
  g.fillStyle = S.text
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, x, y + 0.5)
  g.globalAlpha = 1
}

function strokePoly(g, poly, closed = false) {
  if (poly.length < 4) return
  g.beginPath()
  g.moveTo(poly[0], poly[1])
  for (let k = 2; k < poly.length; k += 2) g.lineTo(poly[k], poly[k + 1])
  if (closed) g.closePath()
  g.stroke()
}

function paintPossession(S, it, P, a, e) {
  const g = S.g,
    c = it.col,
    T = S.T
  const soul = P[0],
    vessel = P[1]
  // The stream of the soul, from its own body into the vessel.
  if (soul && vessel) {
    const path = trimToRims(bowCurve(soul, vessel, 0.2, 30), soul.r * 1.3, vessel.r * 1.38)
    if (path.length >= 4) {
      const table = arcTable(path)
      g.lineWidth = 1.2
      g.setLineDash([2, 7])
      g.lineDashOffset = S.still ? 0 : -T * 26
      g.strokeStyle = rgba(c, 0.38 * a)
      strokePoly(g, path)
      g.setLineDash([])
      g.lineDashOffset = 0
      const total = table[table.length - 1]
      const n = S.crowd ? 1 : 3
      for (let i = 0; i < n; i++) {
        const u = S.still ? 0.55 : frac(T * 0.3 + i / n)
        const env = lifeEnvelope(u, 0.12, 0.12)
        // a wavy ghost tail
        const N = 16
        let prev = null
        g.lineCap = 'round'
        for (let k = 0; k <= N; k++) {
          const uu = u - (k / N) * (70 / Math.max(1, total))
          if (uu < 0) break
          const q = pointAlong(path, table, uu)
          const wob = Math.sin((S.still ? 0 : T * 7) - k * 0.55 + i) * 6 * (k / N)
          const x = q.x - q.dy * wob,
            y = q.y + q.dx * wob
          if (prev) {
            const f = 1 - k / N
            g.strokeStyle = rgba(mix(c, [255, 255, 255], 0.35), a * env * f * 0.9)
            g.lineWidth = 0.6 + 3.4 * f
            g.beginPath()
            g.moveTo(prev.x, prev.y)
            g.lineTo(x, y)
            g.stroke()
          }
          prev = { x, y }
        }
        const h = pointAlong(path, table, u)
        glow(S, h.x, h.y, 10, c, a * env)
        // the vessel takes it in: a flash as the wisp arrives
        const fq = (u - 0.86) / 0.14
        if (fq > 0 && fq < 1 && !S.still) {
          g.lineWidth = 2 * (1 - fq)
          g.strokeStyle = rgba(c, (1 - fq) * 0.6 * a)
          circle(g, vessel.x, vessel.y, vessel.r * (1.3 + 0.55 * fq))
          g.stroke()
        }
      }
      S.hits.push({ id: it.id, poly: path, pad: 7 })
    }
  }
  if (vessel) {
    // the soul inside: a turning dashed ring…
    g.lineWidth = 1.7
    g.setLineDash([5, 4])
    g.lineDashOffset = S.still ? 0 : T * 18
    g.strokeStyle = rgba(c, 0.85 * a)
    circle(g, vessel.x, vessel.y, vessel.r * 1.3 * e)
    g.stroke()
    g.setLineDash([])
    g.lineDashOffset = 0
    // …and a double that doesn't quite sit in the body
    const da = S.still ? 0.8 : T * 0.85
    const off = vessel.r * (0.2 + (S.still ? 0 : 0.06 * Math.sin(T * 2.3)))
    const gx = vessel.x + Math.cos(da) * off,
      gy = vessel.y + Math.sin(da) * off
    circle(g, gx, gy, vessel.r * 1.03 * e)
    g.fillStyle = rgba(c, 0.13 * a)
    g.fill()
    g.lineWidth = 1.2
    g.strokeStyle = rgba(c, 0.5 * a)
    g.stroke()
    S.hits.push({ id: it.id, poly: [vessel.x, vessel.y], pad: vessel.r * 1.4 })
    badge(S, vessel, c, a, 'ghost', null)
  }
  if (soul) {
    // the vacated body: a hollow ring turning the other way
    g.lineWidth = 1.2
    g.setLineDash([2, 5])
    g.lineDashOffset = S.still ? 0 : -T * 10
    g.strokeStyle = rgba(c, 0.42 * a)
    circle(g, soul.x, soul.y, soul.r * 1.28 * e)
    g.stroke()
    g.setLineDash([])
    g.lineDashOffset = 0
    badge(S, soul, c, a * 0.8, 'ghost', null)
  }
  if (S.labels && S.liftAny && it.lift) {
    if (soul) pill(S, soul.x, soul.y - soul.r * 1.6 - 14, it.roleText[0], c, a)
    if (vessel) pill(S, vessel.x, vessel.y - vessel.r * 1.6 - 14, it.roleText[1], c, a)
  }
}

function paintReborn(S, it, P, a, e) {
  const g = S.g,
    c = it.col,
    T = S.T
  const lives = []
  P.forEach((p, i) => p && lives.push({ ...p, i }))
  if (lives.length >= 2) {
    const spline = catmullRom(lives, 16)
    const table = arcTable(spline)
    g.lineCap = 'round'
    g.lineWidth = 7
    g.strokeStyle = rgba(c, 0.11 * a)
    strokePoly(g, spline)
    // beads of light flowing from life to life
    g.lineWidth = 3
    g.setLineDash([0.1, 11])
    g.lineDashOffset = S.still ? 0 : -T * 30
    g.strokeStyle = rgba(mix(c, EMBER, 0.3), 0.8 * a)
    strokePoly(g, spline)
    g.setLineDash([])
    g.lineDashOffset = 0
    g.lineWidth = 1
    g.strokeStyle = rgba(c, 0.45 * a)
    strokePoly(g, spline)
    // embers drifting along the thread
    if (!S.crowd && !S.still) {
      const K = Math.min(36, 9 * (lives.length - 1))
      for (let k = 0; k < K; k++) {
        const h = hash01(it.seed, k)
        const u = frac(T * (0.05 + 0.04 * h) + h)
        const q = pointAlong(spline, table, u)
        const wob = Math.sin(T * 2 + k * 1.7) * 7 * (0.4 + h)
        const x = q.x - q.dy * wob,
          y = q.y + q.dx * wob
        const s = 2 + 2.5 * h * (0.6 + 0.4 * Math.sin(T * 9 + k))
        glow(S, x, y, s * 1.6, mix(c, EMBER, h), a * lifeEnvelope(u, 0.08, 0.2) * 0.9)
      }
    }
    S.hits.push({ id: it.id, poly: spline, pad: 7 })
  }
  // a lotus around every life — fuller with each rebirth
  const n = P.length
  for (const p of lives) {
    const petals = 5 + Math.min(p.i, 5)
    const rot = S.still ? p.i * 0.3 : T * 0.12 * (p.i % 2 ? -1 : 1) + p.i * 0.3
    const r0 = p.r * 1.16 * e
    const r1 = p.r * (1.62 + (S.still ? 0 : 0.06 * Math.sin(T * 1.3 + p.i))) * e
    const bright = 0.55 + (0.45 * (p.i + 1)) / n
    for (let k = 0; k < petals; k++) {
      const ang = rot + (k / petals) * TAU
      const half = (Math.PI / petals) * 0.78
      const bx = p.x + Math.cos(ang) * r0,
        by = p.y + Math.sin(ang) * r0
      const tx = p.x + Math.cos(ang) * r1,
        ty = p.y + Math.sin(ang) * r1
      const lr = (r0 + r1) / 2
      g.beginPath()
      g.moveTo(bx, by)
      g.quadraticCurveTo(
        p.x + Math.cos(ang - half) * lr * 1.08,
        p.y + Math.sin(ang - half) * lr * 1.08,
        tx,
        ty
      )
      g.quadraticCurveTo(
        p.x + Math.cos(ang + half) * lr * 1.08,
        p.y + Math.sin(ang + half) * lr * 1.08,
        bx,
        by
      )
      g.fillStyle = rgba(c, 0.14 * bright * a)
      g.fill()
      g.lineWidth = 1
      g.strokeStyle = rgba(c, 0.62 * bright * a)
      g.stroke()
    }
    badge(S, p, c, a, null, roman(p.i + 1))
  }
}

function paintParallel(S, it, P, a, e) {
  const g = S.g,
    c = it.col,
    T = S.T
  const vis = []
  P.forEach((p, i) => p && vis.push({ ...p, i }))
  const tc = S.ink ? c : mix(c, CYAN, 0.6),
    tm = S.ink ? c : mix(c, MAGENTA, 0.6)
  const pairs = vis.length === 2 ? [[0, 1]] : shortestTree(vis)
  const tick = S.still ? 3 : Math.floor(T * 7)
  for (const [i, j] of pairs) {
    const A = vis[i],
      B = vis[j]
    const d = Math.hypot(B.x - A.x, B.y - A.y)
    if (d < 2) continue
    const ux = (B.x - A.x) / d,
      uy = (B.y - A.y) / d
    const a0 = { x: A.x + ux * A.r * 1.3, y: A.y + uy * A.r * 1.3 }
    const b0 = { x: B.x - ux * B.r * 1.3, y: B.y - uy * B.r * 1.3 }
    if ((b0.x - a0.x) * ux + (b0.y - a0.y) * uy > 4) {
      const segs = Math.max(5, Math.min(18, Math.round(d / 28)))
      const rift = riftLine(a0, b0, it.seed ^ tick, segs, Math.min(12, d * 0.06))
      const nx = -uy * 1.5,
        ny = ux * 1.5
      g.lineJoin = 'round'
      for (const [col, ox, oy, al, w] of [
        [tc, nx, ny, 0.45, 1.1],
        [tm, -nx, -ny, 0.45, 1.1],
        [c, 0, 0, 0.85, 1.2]
      ]) {
        g.save()
        g.translate(ox, oy)
        g.lineWidth = w
        g.strokeStyle = rgba(col, al * a)
        strokePoly(g, rift)
        g.restore()
      }
      S.hits.push({ id: it.id, poly: rift, pad: 7 })
    }
    // the mirror pane at the midpoint, with a sliding glint
    const len = ((A.r + B.r) / 2) * 2.6 * e
    const [m0, m1] = mirrorPane(A, B, len)
    g.lineCap = 'round'
    g.lineWidth = 4
    g.strokeStyle = rgba(S.light ? c : mix(c, [255, 255, 255], 0.6), 0.22 * a)
    g.beginPath()
    g.moveTo(m0.x, m0.y)
    g.lineTo(m1.x, m1.y)
    g.stroke()
    g.lineWidth = 1.2
    g.strokeStyle = rgba(c, 0.85 * a)
    g.stroke()
    const gu = S.still ? 0.5 : frac(T / 2.6 + it.seed01)
    const gx = m0.x + (m1.x - m0.x) * gu,
      gy = m0.y + (m1.y - m0.y) * gu
    glow(S, gx, gy, 7, mix(c, [255, 255, 255], 0.5), a * Math.sin(gu * Math.PI))
    for (const m of [m0, m1]) {
      g.fillStyle = rgba(c, 0.9 * a)
      g.beginPath()
      g.moveTo(m.x, m.y - 3)
      g.lineTo(m.x + 3, m.y)
      g.lineTo(m.x, m.y + 3)
      g.lineTo(m.x - 3, m.y)
      g.closePath()
      g.fill()
    }
  }
  // chromatic rings that glitch now and then
  for (const p of vis) {
    const glitch = !S.still && frac(T / 3.3 + p.i * 0.37 + it.seed01) < 0.03
    const off = glitch ? 5 : 1.6
    const r = p.r * 1.24 * e
    g.lineWidth = 1.3
    g.strokeStyle = rgba(tc, 0.7 * a)
    circle(g, p.x - off, p.y, r)
    g.stroke()
    g.strokeStyle = rgba(tm, 0.7 * a)
    circle(g, p.x + off, p.y, r)
    g.stroke()
    S.hits.push({ id: it.id, poly: [p.x, p.y], pad: r + 3 })
    badge(S, p, c, a, null, String.fromCharCode(65 + (p.i % 26)))
  }
}

function paintRevenant(S, it, P, a, e) {
  const p = P[0]
  if (!p) return
  const g = S.g,
    c = it.col,
    T = S.T
  const R = Math.max(4, p.r)
  // ghost fire licking upward round the crown
  const n = 7
  for (let i = 0; i < n; i++) {
    const phi = -Math.PI / 2 + (i - (n - 1) / 2) * 0.34
    const fl = S.still
      ? 0.6
      : 0.5 + 0.5 * Math.sin(T * 5.3 + i * 1.9) * Math.sin(T * 3.1 + i * 0.7 + it.seed01 * 9)
    const h = R * (0.5 + 0.45 * fl) * e
    const bx = p.x + Math.cos(phi) * R * 1.2,
      by = p.y + Math.sin(phi) * R * 1.2
    let dx = Math.cos(phi),
      dy = Math.sin(phi) - 1.1
    const dl = Math.hypot(dx, dy)
    dx /= dl
    dy /= dl
    const sway = S.still ? 0 : Math.sin(T * 4 + i) * 0.25
    const tx = bx + (dx + sway * dy) * h,
      ty = by + (dy - sway * dx) * h
    const w = R * 0.2
    const gr = g.createLinearGradient(bx, by, tx, ty)
    gr.addColorStop(0, rgba(c, 0.5 * a))
    gr.addColorStop(1, rgba(c, 0))
    g.fillStyle = gr
    g.beginPath()
    g.moveTo(bx - dy * w, by + dx * w)
    g.quadraticCurveTo(bx + dx * h * 0.45 - dy * w * 1.2, by + dy * h * 0.45 + dx * w * 1.2, tx, ty)
    g.quadraticCurveTo(
      bx + dx * h * 0.45 + dy * w * 1.2,
      by + dy * h * 0.45 - dx * w * 1.2,
      bx + dy * w,
      by - dx * w
    )
    g.closePath()
    g.fill()
  }
  // the broken ring
  const rot = S.still ? 0.4 : T * 0.22
  const r = R * 1.34 * e
  g.lineCap = 'round'
  g.lineWidth = 2
  g.strokeStyle = rgba(c, 0.85 * a)
  for (let k = 0; k < 3; k++) {
    const s = rot + (k * TAU) / 3
    g.beginPath()
    g.arc(p.x, p.y, r, s + 0.2, s + TAU / 3 - 0.2)
    g.stroke()
  }
  // wisps rising off the body
  if (!S.crowd && !S.still) {
    for (let k = 0; k < 5; k++) {
      const h = hash01(it.seed, k + 40)
      const u = frac(T * (0.35 + 0.15 * h) + h)
      const x = p.x + (h - 0.5) * R * 1.6 + Math.sin(u * 6 + k) * R * 0.15
      const y = p.y - R * 1.1 - u * R * 2.4
      glow(S, x, y, 3 + 2 * h, c, a * lifeEnvelope(u, 0.15, 0.4) * 0.85)
    }
  }
  S.hits.push({ id: it.id, poly: [p.x, p.y], pad: r + 4 })
  badge(S, p, c, a, 'skull', null)
  if (S.labels && it.lift && it.spanText) pill(S, p.x, p.y + R * 1.6 + 22, it.spanText, c, a)
}

function paintImmortal(S, it, P, a, e) {
  const p = P[0]
  if (!p) return
  const g = S.g,
    c = it.col,
    T = S.T
  const R = Math.max(4, p.r)
  const rho = R * 1.5 * e
  // a soft gilded halo outside the rim
  const gr = g.createRadialGradient(p.x, p.y, R, p.x, p.y, rho * 1.45)
  gr.addColorStop(0, rgba(c, 0))
  gr.addColorStop(0.45, rgba(c, 0.16 * a))
  gr.addColorStop(1, rgba(c, 0))
  g.fillStyle = gr
  g.beginPath()
  g.arc(p.x, p.y, rho * 1.45, 0, TAU)
  g.arc(p.x, p.y, R, 0, TAU, true)
  g.fill('evenodd')
  // the ouroboros: thick at the head, tapering to the tail in its mouth
  const head = S.still ? -0.6 : T * 0.35
  const N = 54
  const span = TAU - 0.34
  g.lineCap = 'round'
  let prev = null
  for (let k = 0; k <= N; k++) {
    const t = k / N
    const ang = head - 0.16 - t * span
    const und = S.still ? 0 : Math.sin(t * 26 - T * 3) * 0.9
    const r = rho + und
    const x = p.x + Math.cos(ang) * r,
      y = p.y + Math.sin(ang) * r
    if (prev) {
      g.lineWidth = 0.9 + 3.6 * Math.pow(1 - t, 0.75)
      g.strokeStyle = rgba(c, (Math.floor(t * 28) % 2 ? 0.62 : 0.92) * a)
      g.beginPath()
      g.moveTo(prev.x, prev.y)
      g.lineTo(x, y)
      g.stroke()
    }
    prev = { x, y }
  }
  // the head, swallowing the tail
  const hx = p.x + Math.cos(head) * rho,
    hy = p.y + Math.sin(head) * rho
  g.save()
  g.translate(hx, hy)
  g.rotate(head + Math.PI / 2)
  g.fillStyle = rgba(c, a)
  g.beginPath()
  g.ellipse(0, 0, 3.2, 4.6, 0, 0, TAU)
  g.fill()
  g.fillStyle = rgba(S.light ? [255, 255, 255] : [12, 14, 20], a)
  g.beginPath()
  g.arc(1.3, 1.2, 0.95, 0, TAU)
  g.fill()
  g.restore()
  // twinkles orbiting far out
  for (let k = 0; k < 4; k++) {
    const ang = (S.still ? 0 : -T * 0.2) + (k * Math.PI) / 2 + it.seed01
    const tw = S.still ? 0.7 : 0.5 + 0.5 * Math.sin(T * 3 + k * 1.7)
    twinkle(
      g,
      p.x + Math.cos(ang) * R * 2.1,
      p.y + Math.sin(ang) * R * 2.1,
      3.6 * tw * e,
      mix(c, [255, 255, 255], 0.4),
      a * (0.4 + 0.6 * tw)
    )
  }
  S.hits.push({ id: it.id, poly: [p.x, p.y], pad: rho + 4 })
  badge(S, p, c, a, 'orbit', null)
}

// stasis — altered aging (shared/physicalAge.ts): a frozen clock face. A
// ring of twelve hour ticks rimed with frost, six ice spikes standing out
// like a snowflake, both hands stopped, and a slow shimmer crawling round the
// rim (the only thing that still moves).
function paintStasis(S, it, P, a, e) {
  const p = P[0]
  if (!p) return
  const g = S.g,
    c = it.col,
    T = S.T
  const R = Math.max(4, p.r)
  const rho = R * 1.42 * e
  const ice = mix(c, [255, 255, 255], S.light ? 0.1 : 0.45)
  // a cold breath outside the rim
  const gr = g.createRadialGradient(p.x, p.y, R, p.x, p.y, rho * 1.5)
  gr.addColorStop(0, rgba(c, 0))
  gr.addColorStop(0.5, rgba(c, 0.14 * a))
  gr.addColorStop(1, rgba(c, 0))
  g.fillStyle = gr
  g.beginPath()
  g.arc(p.x, p.y, rho * 1.5, 0, TAU)
  g.arc(p.x, p.y, R, 0, TAU, true)
  g.fill('evenodd')
  // the dial ring + hour ticks
  g.lineCap = 'round'
  g.strokeStyle = rgba(c, 0.75 * a)
  g.lineWidth = 1.4
  circle(g, p.x, p.y, rho)
  g.stroke()
  for (let k = 0; k < 12; k++) {
    const ang = (k * TAU) / 12
    const long = k % 3 === 0
    const r0 = rho - (long ? 4.5 : 2.5),
      r1 = rho
    g.lineWidth = long ? 1.8 : 1
    g.beginPath()
    g.moveTo(p.x + Math.cos(ang) * r0, p.y + Math.sin(ang) * r0)
    g.lineTo(p.x + Math.cos(ang) * r1, p.y + Math.sin(ang) * r1)
    g.stroke()
  }
  // six ice spikes with side barbs (a snowflake behind the dial)
  g.strokeStyle = rgba(ice, 0.85 * a)
  g.lineWidth = 1.3
  for (let k = 0; k < 6; k++) {
    const ang = (k * TAU) / 6 + Math.PI / 6
    const cs = Math.cos(ang),
      sn = Math.sin(ang)
    const r0 = rho + 2,
      r1 = rho + R * 0.55 * e
    g.beginPath()
    g.moveTo(p.x + cs * r0, p.y + sn * r0)
    g.lineTo(p.x + cs * r1, p.y + sn * r1)
    const rb = r0 + (r1 - r0) * 0.55,
      bl = (r1 - r0) * 0.35
    for (const side of [-1, 1]) {
      const ba = ang + side * 0.6
      g.moveTo(p.x + cs * rb, p.y + sn * rb)
      g.lineTo(p.x + cs * rb + Math.cos(ba) * bl, p.y + sn * rb + Math.sin(ba) * bl)
    }
    g.stroke()
  }
  // the stopped hands (ten to two, the way stopped clocks are shown)
  g.strokeStyle = rgba(c, 0.95 * a)
  for (const [ang, len, lw] of [
    [-Math.PI / 2 - (2 * TAU) / 12, 0.55, 2],
    [-Math.PI / 2 + (2 * TAU) / 12, 0.78, 1.4]
  ]) {
    g.lineWidth = lw
    g.beginPath()
    g.moveTo(p.x, p.y)
    g.lineTo(p.x + Math.cos(ang) * rho * len, p.y + Math.sin(ang) * rho * len)
    g.stroke()
  }
  // a slow shimmer of rime crawling round the rim
  const sh = S.still ? 0.8 : T * 0.25 + it.seed01 * TAU
  g.strokeStyle = rgba(mix(ice, [255, 255, 255], 0.5), 0.7 * a)
  g.lineWidth = 2.2
  g.beginPath()
  g.arc(p.x, p.y, rho, sh, sh + 0.55)
  g.stroke()
  S.hits.push({ id: it.id, poly: [p.x, p.y], pad: rho + 4 })
  badge(S, p, c, a, 'snowflake', null)
}

const PAINTERS = {
  twin_soul: paintTwinSoul,
  time_traveler: paintTimeTraveler,
  possession: paintPossession,
  reborn: paintReborn,
  parallel: paintParallel,
  revenant: paintRevenant,
  immortal: paintImmortal,
  stasis: paintStasis
}

/** Palette for the frame (surface/text of badges and pills, glow mode). */
function frameStyle(spec) {
  const ink = !!spec.ink
  const light = !!spec.light
  return {
    light,
    ink,
    add: light || ink ? 'source-over' : 'lighter',
    surface: ink
      ? 'rgba(245,239,224,0.95)'
      : light
        ? 'rgba(255,255,255,0.95)'
        : 'rgba(15,17,23,0.88)',
    text: ink ? 'rgba(31,27,22,0.95)' : light ? '#1d2230' : '#eef0f8'
  }
}

/** An anomaly's colour as the frame paints it (ink washes it toward sumi,
 *  light grounds deepen it a little so it reads on white). */
function paintColor(rgb, spec) {
  if (spec.ink) return mix(rgb, INK, 0.45)
  if (spec.light) return mix(rgb, [20, 24, 40], 0.18)
  return rgb
}

export class AnomalyDrawer {
  constructor() {
    this.born = new Map() // id → intro start (ms)
    this.emph = new Map() // id → tweened 0..1 lift
    this.key = ''
    this.ignited = null // the last ignite { id, at } played
    this.last = null
    this.fadeT0 = 0
    this.prevNow = 0
    this.hits = []
  }

  /** The anomaly under a screen point (from the last frame), or null. */
  anomalyAt(x, y) {
    let best = null,
      bestD = Infinity
    for (const h of this.hits) {
      const d = distToPoly(h.poly, x, y) - h.pad
      if (d < 0 && d < bestD) {
        bestD = d
        best = h.id
      }
    }
    return best
  }

  /**
   * spec: { items: [{ id, kind, col:[r,g,b], members:[ids], jumps:[{from,to,back}],
   *                   seed, seed01, roleText:[…], spanText }],
   *         key, nodeById: Map, project(n) → {x, y, r} | null (screen; null = off),
   *         hidden(n), light, ink, reduced, calm, labels, hoverPersonId, focusId,
   *         ignite: { id, at } | null, yToScreen(p, year, dx) → {x, y} | null,
   *         jumpText(j) → string }
   * Returns true while it needs more frames.
   */
  draw(g, spec, w, h) {
    const now = performance.now()
    const dt = this.prevNow ? Math.min(100, now - this.prevNow) : 16
    this.prevNow = now
    let fade = 1
    if (!spec) {
      this.hits = []
      if (!this.last) return false
      if (!this.fadeT0) this.fadeT0 = now
      fade = 1 - (now - this.fadeT0) / FADE_MS
      if (fade <= 0 || this.last.reduced) {
        this.last = null
        this.fadeT0 = 0
        this.key = ''
        this.born.clear()
        this.emph.clear()
        return false
      }
      spec = this.last
    } else {
      this.fadeT0 = 0
      this.last = spec
    }
    const items = spec.items || []
    const reduced = !!spec.reduced
    if (spec.key !== this.key) {
      // switched on / a new project: everyone rises in, staggered
      this.key = spec.key
      this.born.clear()
      items.forEach((it, i) => this.born.set(it.id, reduced ? -1e9 : now + i * 70))
    }
    const ig = spec.ignite
    if (ig && ig !== this.ignited) {
      this.ignited = ig
      if (!reduced && now - ig.at < IGNITE_MS) this.born.set(ig.id, ig.at)
    }
    if (!items.length) {
      this.hits = []
      return fade < 1
    }

    const S = {
      g,
      ...frameStyle(spec),
      T: reduced ? 0 : (now / 1000) * (spec.calm ? 0.45 : 1),
      still: reduced,
      labels: spec.labels !== false,
      hits: [],
      badgeSlots: new Map(),
      yToScreen: spec.yToScreen || null,
      jumpText: spec.jumpText || ((j) => `${j.from ?? '?'} → ${j.to ?? '?'}`),
      crowd: false,
      liftAny: false
    }

    // Project members once; skip anomalies wholly off screen.
    const M = 60
    const work = []
    for (const it of items) {
      const P = it.members.map((id) => {
        const n = spec.nodeById.get(id)
        if (!n || !Number.isFinite(n.x) || (spec.hidden && spec.hidden(n))) return null
        return spec.project(n)
      })
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity,
        any = 0
      for (const p of P) {
        if (!p) continue
        any++
        const pad = p.r * 2.4 + 10
        if (p.x - pad < x0) x0 = p.x - pad
        if (p.y - pad < y0) y0 = p.y - pad
        if (p.x + pad > x1) x1 = p.x + pad
        if (p.y + pad > y1) y1 = p.y + pad
      }
      if (!any) continue
      // wormholes reach along the year axis — never cull a traveller that has them
      const reach = it.kind === 'time_traveler' && S.yToScreen && it.jumps.length
      if (!reach && (x1 < -M || y1 < -M || x0 > w + M || y0 > h + M)) continue
      const lift =
        it.id === spec.focusId ||
        (spec.hoverPersonId != null && it.members.includes(spec.hoverPersonId))
      if (lift) S.liftAny = true
      work.push({ it, P, lift })
    }
    S.crowd = work.length > CROWD
    let busy = fade < 1

    for (const { it, P, lift } of work) {
      const target = lift ? 1 : S.liftAny ? 0.32 : 0.85
      let em = this.emph.get(it.id)
      if (em == null) em = target
      const step = dt / 180
      em = em < target ? Math.min(target, em + step) : Math.max(target, em - step)
      if (em !== target) busy = true
      this.emph.set(it.id, em)

      const born = this.born.has(it.id) ? this.born.get(it.id) : (this.born.set(it.id, now), now)
      const q = reduced ? 1 : (now - born) / INTRO_MS
      if (q < 0) {
        busy = true
        continue // waiting its turn in the stagger
      }
      const qi = Math.min(1, q)
      const e = reduced ? 1 : Math.max(0.02, easeOutBack(Math.min(1, qi * 1.25)))
      const a = fade * em * Math.min(1, qi * 2.2)
      if (qi < 1) busy = true
      // the ignition burst (new / re-cast anomalies)
      const iq = reduced ? 1 : (now - born) / IGNITE_MS
      if (
        iq < 1 &&
        this.ignited &&
        this.ignited.id === it.id &&
        now - this.ignited.at < IGNITE_MS + 200
      ) {
        busy = true
        for (const p of P) if (p) igniteBurst(S, p, it.col, iq, it.seed)
      }
      const painter = PAINTERS[it.kind]
      if (!painter) continue
      const col = paintColor(it.col, spec)
      g.save()
      painter(S, { ...it, col, lift }, P, a, e)
      g.restore()
      // lifted: its title floats over the topmost member (possession labels
      // its two roles itself)
      if (lift && S.labels && it.kind !== 'possession' && it.title) {
        let top = null
        for (const p of P) if (p && (!top || p.y - p.r < top.y - top.r)) top = p
        if (top) pill(S, top.x, top.y - top.r * 1.75 - 16, it.title, col, a)
      }
    }
    this.hits = S.hits
    // Prune state for anomalies that are gone.
    if (this.emph.size > items.length * 2 + 16) {
      const live = new Set(items.map((i) => i.id))
      for (const id of this.emph.keys()) if (!live.has(id)) this.emph.delete(id)
      for (const id of this.born.keys()) if (!live.has(id)) this.born.delete(id)
    }
    return busy || (!reduced && work.length > 0)
  }
}

// ── Editor previews ──────────────────────────────────────────────────────────

const PREVIEW_LAYOUT = {
  1: [[0.5, 0.52]],
  2: [
    [0.3, 0.55],
    [0.7, 0.45]
  ],
  3: [
    [0.2, 0.64],
    [0.5, 0.38],
    [0.8, 0.62]
  ]
}

/**
 * A self-contained mini scene for the editor's kind cards: a few little
 * people and the kind's effect, at `time` seconds. `ctx` is already scaled
 * for the device pixel ratio (units = CSS px).
 */
export function drawAnomalyPreview(
  ctx,
  { kind, color, w, h, time = 0, light = false, ink = false }
) {
  const k = anomalyKind(kind)
  const count = k.id === 'reborn' ? 3 : Math.max(1, Math.min(2, k.min))
  const R = Math.max(5, Math.min(w, h) * (count === 1 ? 0.16 : 0.11))
  const P = PREVIEW_LAYOUT[count].map(([fx, fy], i) => ({
    id: 'p' + i,
    x: fx * w,
    y: k.id === 'twin_soul' || k.id === 'parallel' ? h * 0.52 : fy * h,
    r: R
  }))
  ctx.clearRect(0, 0, w, h)
  const style = frameStyle({ light, ink })
  const col = paintColor(hexRgb(color || k.color), { light, ink })
  // the little people
  for (const p of P) {
    const gr = ctx.createRadialGradient(p.x - R * 0.3, p.y - R * 0.35, R * 0.1, p.x, p.y, R)
    gr.addColorStop(0, light || ink ? '#ffffff' : '#3a4160')
    gr.addColorStop(1, light || ink ? '#dfe3ee' : '#1c2133')
    ctx.fillStyle = gr
    circle(ctx, p.x, p.y, R)
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = rgba(col, 0.55)
    ctx.stroke()
  }
  const S = {
    g: ctx,
    ...style,
    T: time,
    still: false,
    labels: true,
    hits: [],
    badgeSlots: new Map(),
    yToScreen: null,
    jumpText: () => '',
    crowd: false,
    liftAny: false
  }
  const it = {
    id: 'preview',
    kind: k.id,
    col,
    members: P.map((p) => p.id),
    jumps: k.id === 'time_traveler' ? [{ from: 2024, to: 1888, back: true }] : [],
    seed: 7,
    seed01: 0.3,
    roleText: [],
    spanText: '',
    lift: false
  }
  ctx.save()
  // the previews skip the badge on time travellers (the card shows the icon)
  PAINTERS[k.id](S, it, P, 1, 1)
  ctx.restore()
}
