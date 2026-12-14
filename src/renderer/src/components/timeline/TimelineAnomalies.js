// Anomalies on the Timeline — the drawing (the plan is pure, anomalyTimeline.ts).
// A canvas-2D layer between the GL world and the label canvas, owned by the
// TimelineRenderer and painted at the end of each of its frames, so it pans,
// zooms, warps and tilts with everything else and does no work while the
// view is hidden (the renderer skips hidden frames). Everything is in FLAT
// stage px; tilted, the drawing goes through a projecting context
// (tiltCanvas.ts). Animation is analytic in time (no particle state), so a
// paused tab or a dropped frame never desyncs anything.
//
//   wormhole   portal swirls at departure + arrival, a twisting tunnel arcing
//              between them with sparks flowing in the direction of travel,
//              a ghost echo of the life where they land, a "1888 → 2024" pill.
//   passage    a bead-strung S-curve from one life's end to the next life's
//              birth with embers drifting along it; a guttering flame where
//              the soul leaves, a lotus blooming round the next pin.
//   numeral    I, II, III… beside each life's pin.
//   tether     a wavering spectral thread from the soul to the vessel with
//              wisps flowing along it, then a ghost lifeline beside the
//              vessel; a release burst at `until`; the soul's own life after
//              it left, dotted (vacated).
//   braid      a soft shared membrane between two bodies over the years both
//              live, two strands weaving across it, one soul spark riding.
//   seam       a crackling RGB-split mirror seam half way between two selves,
//              with reflection ticks and a glint running down it.
//   link       a dotted thread across the gap when two lives never overlap.
//   ghost      a resurrection flare (rings + ghost flames) and, past death, a
//              wavering ghost lifeline fading out with wisps rising off it.
//   gilded     a thin gilt line down the life, a light sheen travelling down
//              it, and a tail that fades on past the end (it never ends).
//
// The view hands the model in through `r.hooks.getAnomalies()`:
//   { list, prefs: { on, motion, labels }, focusId, ignite: { id, at } | null }

import {
  planAnomalies,
  primYears,
  wormholeBulge,
  sampleCubic,
  offsetPoly,
  crackleSeed,
  braidMix
} from './anomalyTimeline'
import {
  roman,
  hash01,
  hashStr,
  lifeEnvelope,
  arcTable,
  pointAlong
} from '../anomalies/anomalyGeometry'
import { TiltCanvas, billboard } from './tiltCanvas'
import { riverScreenX } from './TimelineRivers.js'
import { drawIcon } from '../../lib/canvasIcon.js'
import { drawAgeTicks } from './TimelineAgeTicks.js'
import { translate } from '../../i18n'

const TAU = Math.PI * 2
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'
const IGNITE_S = 1.5
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const frac = (v) => v - Math.floor(v)
const INK_RGB = [40, 34, 28]

function hexRgb(hex) {
  const h = String(hex || '').replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16)
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [108, 142, 245]
}
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k))
const css = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a < 0 ? 0 : a > 1 ? 1 : a})`

/** The light chip/text colours the canvas text sits on (per theme). */
function chipPalette(light, ink) {
  if (ink) return { surface: 'rgba(245,239,224,0.94)', text: '#1f1b16' }
  return light
    ? { surface: 'rgba(255,255,255,0.94)', text: '#1d2230' }
    : { surface: 'rgba(16,18,28,0.9)', text: '#eef0f8' }
}

export class TimelineAnomalies {
  constructor(canvas) {
    this.canvas = canvas
    this.raw = canvas.getContext('2d')
    this.g = this.raw
    this._tc = null
    this.dpr = 1
    this.w = 0
    this.h = 0
    this._plans = []
    this._planList = null
    this._planLayout = null
    this._sprites = new Map() // 'r,g,b' -> glow sprite canvas
    this._wasDrawn = false
  }

  resize(w, h, dpr) {
    this.w = w
    this.h = h
    this.dpr = dpr
  }

  /** The stage transform: tilted → draw through a projecting context. */
  setView(view, tilted) {
    if (tilted) {
      if (!this._tc) this._tc = new TiltCanvas(this.raw, view)
      this._tc.setView(view)
      this.g = this._tc.ctx
    } else this.g = this.raw
  }

  _clear() {
    const g = this.raw
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    g.clearRect(0, 0, this.w, this.h)
  }

  /** A soft round glow (drawn once per colour, then blitted). On dark
   *  grounds a white-hot core; on light ones a deeper core (a white core
   *  vanishes on paper). */
  _glow(c, light) {
    const key = c.join(',') + (light ? 'l' : 'd')
    let s = this._sprites.get(key)
    if (s) return s
    s = document.createElement('canvas')
    s.width = s.height = 64
    const g = s.getContext('2d')
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grd.addColorStop(0, css(mix(c, light ? [0, 0, 0] : [255, 255, 255], light ? 0.25 : 0.55), 1))
    grd.addColorStop(light ? 0.3 : 0.25, css(c, light ? 0.6 : 0.75))
    grd.addColorStop(1, css(c, 0))
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
    if (this._sprites.size > 40) this._sprites.clear()
    this._sprites.set(key, s)
    return s
  }

  /**
   * Paint one frame. `ts` = the renderer's clock (ms); `settled` = an export
   * capture (motion frozen, no ignition). Returns true while it wants more
   * frames (something animated is on screen).
   */
  draw(r, ts, settled = false) {
    const m = r.hooks.getAnomalies ? r.hooks.getAnomalies() : null
    const L = r.layout
    const on = !!m && m.prefs?.on !== false && m.list?.length > 0 && L.people.length > 0
    if (!on) {
      if (this._wasDrawn) this._clear()
      this._wasDrawn = false
      return false
    }
    this._clear()
    this._wasDrawn = true
    if (m.list !== this._planList || L !== this._planLayout) {
      const lives = new Map(L.people.map((p) => [p.id, p]))
      this._plans = planAnomalies(m.list, lives)
      this._planList = m.list
      this._planLayout = L
    }
    const ages = m.worldlines?.size ? m.worldlines : null // physical-age ticks
    if (!this._plans.length && !ages) return false

    const reduced = !!r._reduced
    const calm = m.prefs?.motion === 'calm'
    const moving = !reduced && !settled
    const speed = calm ? 0.4 : 1
    const now = performance.now()
    const S = {
      r,
      g: this.g,
      T: moving ? (ts / 1000) * speed : 0,
      moving,
      calm,
      light: !!r.light,
      ink: !!r.ink,
      lighter: !r.light && !r.ink,
      labels: m.prefs?.labels !== false,
      fb: r.flatBounds(),
      chip: chipPalette(!!r.light, !!r.ink),
      pinR: 15 * (r.hooks.getStyle?.().avatarSize ?? 1)
    }
    // Years on screen (± margin) for culling.
    const yA = r.yearAt(S.fb.y0 - 80),
      yB = r.yearAt(S.fb.y1 + 80)
    const yLo = Math.min(yA, yB),
      yHi = Math.max(yA, yB)
    const focus = m.focusId || null
    const ign = !settled && m.ignite ? m.ignite : null
    let drawn = false,
      igniting = false
    const g = this.g
    g.save()
    g.lineCap = 'round'
    g.lineJoin = 'round'
    for (const plan of this._plans) {
      let alpha = focus ? (plan.id === focus ? 1 : 0.4) : 0.92
      // Fade with the people (filters, time-travel curtain, entrance).
      let op = 1
      for (const id of plan.people) op = Math.min(op, r._pAnim.get(id)?.op ?? 1)
      alpha *= op
      if (alpha <= 0.02) continue
      const base = hexRgb(plan.color)
      // Paper wants deeper pigment (a pale gold vanishes on cream).
      const c = S.ink ? mix(base, INK_RGB, 0.45) : S.light ? mix(base, [0, 0, 0], 0.34) : base
      const P = {
        id: plan.id,
        seed: hashStr(plan.id),
        c,
        bright: S.ink ? c : S.light ? mix(base, [0, 0, 0], 0.16) : mix(base, [255, 255, 255], 0.35),
        a: Math.min(1, alpha * (S.light ? 1.15 : 1)),
        lift: plan.id === focus ? 1.3 : 1
      }
      for (const prim of plan.prims) {
        const [p0, p1] = primYears(prim)
        if (p1 < yLo || p0 > yHi) continue
        if (this._prim(S, P, prim)) drawn = true
      }
      // Ignition: a shockwave + sparks off every member's pin, once.
      if (ign && ign.id === plan.id) {
        const k = (now - ign.at) / 1000 / IGNITE_S
        if (k >= 0 && k < 1) {
          igniting = true
          for (const id of plan.people) this._ignite(S, P, id, k)
        }
      }
    }
    if (ages) drawAgeTicks(this, S, ages, yLo, yHi)
    g.restore()
    return (drawn && moving) || igniting
  }

  // ── Shared helpers ──────────────────────────────────────────────────────────

  _p(S, id) {
    return S.r._pById?.get(id) || null
  }
  /** Flat x of a life at a (fractional) year — lane or river path. */
  _x(S, p, year) {
    const r = S.r
    return p.path ? riverScreenX(r, p, year) : r.sx(r._lane(p.id, p.laneX))
  }
  _onScreenX(S, ...xs) {
    const fb = S.fb
    return xs.some((x) => x > fb.x0 - 260 && x < fb.x1 + 260)
  }
  _poly(g, pts) {
    g.beginPath()
    g.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
  }
  _stroke(g, pts, color, width, dash = null, offset = 0) {
    if (pts.length < 4) return
    this._poly(g, pts)
    g.strokeStyle = color
    g.lineWidth = width
    if (dash) {
      g.setLineDash(dash)
      g.lineDashOffset = offset
    }
    g.stroke()
    if (dash) g.setLineDash([])
  }
  _spark(S, x, y, size, c, a) {
    if (a <= 0.01) return
    const g = S.g
    g.globalAlpha = clamp01(a)
    if (S.lighter) g.globalCompositeOperation = 'lighter'
    g.drawImage(this._glow(c, S.light || S.ink), x - size / 2, y - size / 2, size, size)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
  }
  _ring(g, x, y, rad, color, width) {
    g.beginPath()
    g.arc(x, y, Math.max(0.1, rad), 0, TAU)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  _pill(S, x, y, text, P) {
    const g = S.g
    billboard(g, x, y, () => {
      g.font = `700 10.5px ${FONT}`
      const w = g.measureText(text).width + 14
      const h = 18
      g.globalAlpha = Math.min(1, P.a + 0.1)
      g.beginPath()
      if (g.roundRect) g.roundRect(x, y - h / 2, w, h, h / 2)
      else g.rect(x, y - h / 2, w, h)
      g.fillStyle = S.chip.surface
      g.fill()
      g.strokeStyle = css(P.c, 0.8)
      g.lineWidth = 1
      g.stroke()
      g.fillStyle = S.chip.text
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      g.fillText(text, x + 7, y + 0.5)
      g.globalAlpha = 1
    })
  }

  // ── Primitives ──────────────────────────────────────────────────────────────

  _prim(S, P, prim) {
    switch (prim.t) {
      case 'wormhole':
        return this._wormhole(S, P, prim)
      case 'passage':
        return this._passage(S, P, prim, true)
      case 'link':
        return this._passage(
          S,
          P,
          { a: prim.a, b: prim.b, fromYear: prim.fromYear, toYear: prim.toYear },
          false
        )
      case 'numeral':
        return this._numeral(S, P, prim)
      case 'tether':
        return this._tether(S, P, prim)
      case 'braid':
        return this._braid(S, P, prim)
      case 'seam':
        return this._seam(S, P, prim)
      case 'ghost':
        return this._ghost(S, P, prim)
      case 'gilded':
        return this._gilded(S, P, prim)
    }
    return false
  }

  /** A portal: three nested ellipses swirling (in at a departure, out at an
   *  arrival) round a bright eye. */
  _portal(S, P, x, y, spin, big) {
    const g = S.g
    const rx = (big ? 15 : 12) * P.lift,
      ry = rx * 0.42
    for (let j = 0; j < 3; j++) {
      const k = 1 - j * 0.24
      const a0 = S.T * (2.2 + j * 0.9) * spin + j * 2.1 + P.seed
      g.beginPath()
      g.ellipse(x, y, rx * k, ry * k, 0, a0, a0 + TAU * 0.68)
      g.strokeStyle = css(j === 1 ? P.bright : P.c, P.a * (0.9 - j * 0.2))
      g.lineWidth = 1.8 - j * 0.4
      g.stroke()
    }
    this._spark(S, x, y, rx * 1.6, P.bright, P.a * (0.55 + 0.25 * Math.sin(S.T * 3 + P.seed)))
  }

  _wormhole(S, P, w) {
    const r = S.r,
      g = S.g
    const p = this._p(S, w.pid)
    if (!p) return false
    const D = w.from != null ? { x: this._x(S, p, w.from), y: r.sy(w.from) } : null
    const A = w.to != null ? { x: this._x(S, p, w.to), y: r.sy(w.to) } : null
    if (!this._onScreenX(S, D?.x ?? A.x)) return false
    if (D && A) {
      const bulge = wormholeBulge(A.y - D.y, w.i) * P.lift
      const pts = sampleCubic(
        42,
        D.x,
        D.y,
        D.x + bulge * 1.3,
        D.y + (A.y - D.y) * 0.08,
        A.x + bulge * 1.3,
        A.y - (A.y - D.y) * 0.08,
        A.x,
        A.y
      )
      const len = Math.abs(A.y - D.y) + Math.abs(bulge) * 2
      const turns = Math.max(2, len / 46)
      // the tunnel: a soft bore, two helix strands twisting along it, a
      // dashed core flowing in the direction of travel
      this._stroke(g, pts, css(P.c, P.a * 0.12), 12 * P.lift)
      for (let k = 0; k < 2; k++) {
        const strand = offsetPoly(
          pts,
          (u) =>
            Math.sin(u * turns * TAU + k * Math.PI - S.T * 3.2) *
            4.6 *
            Math.sqrt(Math.sin(Math.PI * u))
        )
        this._stroke(g, strand, css(k ? P.c : P.bright, P.a * (k ? 0.38 : 0.6)), 1.3)
      }
      this._stroke(g, pts, css(P.bright, P.a * 0.75), 1.5, [2, 7], -S.T * 26)
      // sparks rushing through
      const table = arcTable(pts)
      const n = S.moving ? (S.calm ? 4 : 7) : 3
      for (let i = 0; i < n; i++) {
        const u = frac(S.T * 0.24 + i / n + hash01(P.seed, i) * 0.1)
        const env = lifeEnvelope(u, 0.1, 0.15)
        for (let tr = 0; tr < 4; tr++) {
          const q = pointAlong(pts, table, u - tr * 0.012)
          this._spark(S, q.x, q.y, (11 - tr * 2) * P.lift, P.bright, P.a * env * (1 - tr * 0.22))
        }
      }
      // the life's ghost echo where they land: a short dashed trace fading on
      for (let s = 0; s < 4; s++) {
        g.globalAlpha = P.a * (0.5 - s * 0.11)
        this._stroke(g, [A.x, A.y + 8 + s * 12, A.x, A.y + 18 + s * 12], css(P.c, 1), 2.2, [3, 3])
      }
      g.globalAlpha = 1
    }
    if (D) this._portal(S, P, D.x, D.y, 1, false)
    if (A) this._portal(S, P, A.x, A.y, -1, true)
    if (S.labels && (D || A)) {
      const yr = (v) => (v == null ? translate('anomalies.canvas.unknown') : String(Math.round(v)))
      const at = A || D
      const side = w.i % 2 ? -1 : 1
      const text = translate('anomalies.canvas.jump', { from: yr(w.from), to: yr(w.to) })
      if (side > 0) this._pill(S, at.x + 20, at.y, text, P)
      else {
        g.font = `700 10.5px ${FONT}`
        this._pill(S, at.x - 20 - (g.measureText(text).width + 14), at.y, text, P)
      }
    }
    return true
  }

  _passage(S, P, ps, embers) {
    const r = S.r,
      g = S.g
    const a = this._p(S, ps.a),
      b = this._p(S, ps.b)
    if (!a || !b) return false
    const E = { x: this._x(S, a, ps.fromYear), y: r.sy(ps.fromYear) }
    const B = { x: this._x(S, b, ps.toYear), y: embers ? r.avatarY(b) : r.sy(ps.toYear) }
    if (!this._onScreenX(S, E.x, B.x)) return false
    const dy = B.y - E.y
    const reach = Math.max(34, Math.abs(dy) * 0.45)
    // nudge sideways when the lanes coincide, so the S still reads
    const sideX = Math.abs(B.x - E.x) < 8 ? 36 : 0
    const pts = sampleCubic(
      36,
      E.x,
      E.y,
      E.x + sideX,
      E.y + reach,
      B.x + sideX,
      B.y - reach,
      B.x,
      B.y
    )
    this._stroke(g, pts, css(P.c, P.a * 0.1), 8 * P.lift)
    if (embers) {
      // beads of light flowing from the old life into the new
      this._stroke(g, pts, css(P.bright, P.a * 0.8), 3 * P.lift, [0.1, 9], -S.T * 30)
      const table = arcTable(pts)
      const n = S.moving ? (S.calm ? 5 : 10) : 4
      for (let i = 0; i < n; i++) {
        const u = frac(S.T * 0.11 + hash01(P.seed + 7, i))
        const q = pointAlong(pts, table, u)
        const wob = Math.sin(u * 14 + i * 1.7 + S.T * 2) * 5
        const flick = 0.7 + 0.3 * Math.sin(S.T * 9 + i * 3.1)
        this._spark(
          S,
          q.x - q.dy * wob,
          q.y + q.dx * wob,
          (6 + 3 * hash01(P.seed, i)) * flick * P.lift,
          P.bright,
          P.a * lifeEnvelope(u)
        )
      }
      // the flame gutters where the soul leaves…
      for (let j = 0; j < 3; j++) {
        const h = (9 + 4 * Math.sin(S.T * 6 + j * 2.3)) * P.lift
        const x = E.x + (j - 1) * 4
        g.beginPath()
        g.moveTo(x - 2.5, E.y)
        g.quadraticCurveTo(x, E.y - h * 0.4, x + Math.sin(S.T * 4 + j) * 1.5, E.y - h)
        g.quadraticCurveTo(x, E.y - h * 0.4, x + 2.5, E.y)
        g.fillStyle = css(j === 1 ? P.bright : P.c, P.a * 0.55)
        g.fill()
      }
      // …and a lotus opens round the next life's pin
      const R = S.pinR * 1.18 * P.lift
      const petals = 8
      const turn = S.T * 0.25 + P.seed
      for (let i = 0; i < petals; i++) {
        const ang = turn + (i / petals) * TAU
        const cx = B.x + Math.cos(ang) * R,
          cy = B.y + Math.sin(ang) * R
        const tx = B.x + Math.cos(ang) * (R + 7 * P.lift),
          ty = B.y + Math.sin(ang) * (R + 7 * P.lift)
        const nx = -Math.sin(ang) * 3.2,
          ny = Math.cos(ang) * 3.2
        g.beginPath()
        g.moveTo(cx - nx * 0.3, cy - ny * 0.3)
        g.quadraticCurveTo(cx + nx + (tx - cx) * 0.5, cy + ny + (ty - cy) * 0.5, tx, ty)
        g.quadraticCurveTo(
          cx - nx + (tx - cx) * 0.5,
          cy - ny + (ty - cy) * 0.5,
          cx + nx * 0.3,
          cy + ny * 0.3
        )
        g.fillStyle = css(P.c, P.a * 0.4)
        g.fill()
      }
    } else {
      this._stroke(g, pts, css(P.c, P.a * 0.7), 1.4, [2, 6], -S.T * 18)
    }
    return true
  }

  _numeral(S, P, nm) {
    const r = S.r,
      g = S.g
    const p = this._p(S, nm.pid)
    if (!p || r.camera2.ls < 0.35) return false
    const x = this._x(S, p, p.birthYear),
      y = r.avatarY(p)
    const fb = S.fb
    if (x < fb.x0 - 40 || x > fb.x1 + 40 || y < fb.y0 - 40 || y > fb.y1 + 40) return false
    const bx = x - S.pinR - 9,
      by = y - S.pinR + 2
    billboard(g, bx, by, () => {
      g.globalAlpha = Math.min(1, P.a + 0.08)
      g.beginPath()
      g.arc(bx, by, 9, 0, TAU)
      g.fillStyle = S.chip.surface
      g.fill()
      g.strokeStyle = css(P.c, 0.95)
      g.lineWidth = 1.4
      g.stroke()
      g.fillStyle = css(P.c, 1)
      g.font = `700 ${nm.n > 9 ? 7.5 : 8.5}px Georgia, 'Times New Roman', serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(roman(nm.n), bx, by + 0.5)
      g.globalAlpha = 1
    })
    return false // static: never keeps the loop alive on its own
  }

  _tether(S, P, t) {
    const r = S.r,
      g = S.g
    const soul = this._p(S, t.soul),
      vessel = this._p(S, t.vessel)
    if (!soul || !vessel) return false
    const Sx = this._x(S, soul, t.soulYear),
      Sy = r.sy(t.soulYear)
    const Vx = this._x(S, vessel, t.year),
      Vy = r.sy(t.year)
    const Gy = r.sy(t.ghostTo)
    if (!this._onScreenX(S, Sx, Vx)) return false
    // the vacated life: the soul's own lifeline after it left, dotted
    if (soul.endYear > t.soulYear + 0.5) {
      const y1 = r.sy(soul.endYear)
      this._stroke(
        g,
        [Sx, Sy + 6, this._x(S, soul, soul.endYear), y1],
        css(P.c, P.a * 0.4),
        2,
        [1, 6]
      )
    }
    // the spectral thread, arching over, wavering toward the vessel
    const lift = Math.max(20, Math.abs(Vx - Sx) * 0.18)
    const pts = sampleCubic(
      30,
      Sx,
      Sy,
      Sx + (Vx - Sx) * 0.3,
      Sy - lift,
      Vx - (Vx - Sx) * 0.3,
      Vy - lift,
      Vx,
      Vy
    )
    this._stroke(g, pts, css(P.c, P.a * 0.12), 7 * P.lift)
    const wave = offsetPoly(
      pts,
      (u) => Math.sin(u * Math.PI * 7 - S.T * 4.5) * 3 * Math.sin(Math.PI * u)
    )
    this._stroke(g, wave, css(P.bright, P.a * 0.6), 1.3)
    const table = arcTable(pts)
    const n = S.moving ? 3 : 2
    for (let i = 0; i < n; i++) {
      const u = frac(S.T * 0.32 + i / n)
      const env = lifeEnvelope(u, 0.12, 0.12)
      // a wisp: a bright head and a wavy, thinning tail
      for (let k = 0; k < 9; k++) {
        const uu = u - k * 0.018
        if (uu < 0) break
        const q = pointAlong(pts, table, uu)
        const wob = Math.sin(uu * 40 - S.T * 6) * k * 0.55
        this._spark(
          S,
          q.x - q.dy * wob,
          q.y + q.dx * wob,
          (10 - k) * P.lift,
          P.bright,
          P.a * env * (1 - k / 9)
        )
      }
    }
    // the soul arriving: a ring pulsing out from the vessel
    const q = S.moving ? frac(S.T * 0.55) : 0.4
    this._ring(g, Vx, Vy, (5 + 13 * q) * P.lift, css(P.bright, P.a * (1 - q) * 0.8), 1.6)
    // the ghost lifeline beside the vessel's, wavering, until it leaves
    if (Gy - Vy > 2) {
      const step = 6
      const out = []
      const y0 = Math.max(Vy, S.fb.y0 - 40),
        y1 = Math.min(Gy, S.fb.y1 + 40)
      for (let y = y0; y <= y1; y += step) {
        const yr = r.yearAt(y)
        out.push(this._x(S, vessel, yr) + 7 + 1.7 * Math.sin(y * 0.06 - S.T * 2.4), y)
      }
      if (out.length >= 4) {
        this._stroke(g, out, css(P.c, P.a * 0.14), 6)
        this._stroke(g, out, css(P.bright, P.a * 0.75), 1.6, [6, 4], -S.T * 14)
      }
      if (t.until != null && Gy > S.fb.y0 - 40 && Gy < S.fb.y1 + 40) {
        // released: a ring, and the soul drifting off upward
        const gx = this._x(S, vessel, t.ghostTo) + 7
        this._ring(g, gx, Gy, 7 * P.lift, css(P.c, P.a * 0.7), 1.4)
        for (let k = 0; k < 3; k++) {
          const u = frac(S.T * 0.3 + k / 3)
          this._spark(
            S,
            gx + Math.sin(u * 9 + k) * 5,
            Gy - u * 26,
            7,
            P.bright,
            P.a * lifeEnvelope(u)
          )
        }
      }
    }
    return true
  }

  /** Sample two lives over [y0, y1] years: flat [xa, xb, y] rows. */
  _rows(S, a, b, y0, y1) {
    const r = S.r
    const top = Math.max(r.sy(y0), S.fb.y0 - 60),
      bot = Math.min(r.sy(y1), S.fb.y1 + 60)
    if (bot - top < 2) return null
    const n = Math.max(2, Math.min(180, Math.ceil((bot - top) / 7)))
    const rows = []
    for (let i = 0; i <= n; i++) {
      const y = top + ((bot - top) * i) / n
      const yr = r.yearAt(y)
      rows.push([this._x(S, a, yr), this._x(S, b, yr), y])
    }
    return { rows, top, bot, full0: r.sy(y0), full1: r.sy(y1) }
  }

  _braid(S, P, br) {
    const g = S.g
    const a = this._p(S, br.a),
      b = this._p(S, br.b)
    if (!a || !b) return false
    const R = this._rows(S, a, b, br.y0, br.y1)
    if (!R) return false
    const { rows } = R
    const mid = rows[rows.length >> 1]
    if (!this._onScreenX(S, mid[0], mid[1])) return false
    const gap = Math.abs(mid[1] - mid[0])
    const gf = gap < 140 ? 1 : Math.max(0.35, 1 - (gap - 140) / 700)
    // the shared membrane
    g.beginPath()
    g.moveTo(rows[0][0], rows[0][2])
    for (const q of rows) g.lineTo(q[0], q[2])
    for (let i = rows.length - 1; i >= 0; i--) g.lineTo(rows[i][1], rows[i][2])
    g.closePath()
    g.fillStyle = css(P.c, P.a * (S.light ? 0.07 : 0.06) * gf)
    g.fill()
    // two strands weaving across it (phase anchored to the full span, so a
    // pan doesn't make them slide)
    const span = Math.max(1, R.full1 - R.full0)
    const turns = span / 80
    for (let k = 0; k < 2; k++) {
      const pts = []
      for (const q of rows) {
        const u = (q[2] - R.full0) / span
        pts.push(q[0] + (q[1] - q[0]) * braidMix(u, k, turns, S.T * 0.12), q[2])
      }
      this._stroke(g, pts, css(k ? P.c : P.bright, P.a * 0.55 * gf), 1.4 * P.lift)
    }
    // the soul spark riding the first strand down the shared years
    const u = S.moving ? frac(S.T * 0.07 + hash01(P.seed, 3)) : 0.5
    const y = R.full0 + span * u
    if (y > R.top && y < R.bot) {
      for (let tr = 0; tr < 6; tr++) {
        const uu = u - tr * 0.006
        const yy = R.full0 + span * uu
        const yyr = S.r.yearAt(yy)
        const xa = this._x(S, a, yyr),
          xb = this._x(S, b, yyr)
        this._spark(
          S,
          xa + (xb - xa) * braidMix(uu, 0, turns, S.T * 0.12),
          yy,
          (12 - tr * 1.6) * P.lift,
          P.bright,
          P.a * (1 - tr / 6)
        )
      }
    }
    // knots where the shared life begins and ends
    for (const yk of [R.full0, R.full1]) {
      if (yk < S.fb.y0 - 20 || yk > S.fb.y1 + 20) continue
      const yr = S.r.yearAt(yk)
      for (const p of [a, b])
        this._ring(g, this._x(S, p, yr), yk, 5 * P.lift, css(P.c, P.a * 0.8), 1.5)
    }
    return true
  }

  _seam(S, P, sm) {
    const g = S.g
    const a = this._p(S, sm.a),
      b = this._p(S, sm.b)
    if (!a || !b) return false
    const R = this._rows(S, a, b, sm.y0, sm.y1)
    if (!R) return false
    const { rows } = R
    const mid = rows[rows.length >> 1]
    if (!this._onScreenX(S, mid[0], mid[1])) return false
    const seed = crackleSeed(S.T, S.moving && !S.calm) + P.seed
    const seam = []
    rows.forEach((q, i) => {
      const jit = (hash01(seed, i) * 2 - 1) * 2.4
      seam.push((q[0] + q[1]) / 2 + jit, q[2])
    })
    const shift = (dx) => seam.map((v, i) => (i % 2 ? v : v + dx))
    // reflection ticks: a dash from the seam toward each self, every ~5 rows
    for (let i = 0; i < rows.length; i += 5) {
      const q = rows[i]
      const m = (q[0] + q[1]) / 2
      const len = Math.min(18, Math.abs(q[1] - q[0]) / 2 - 8)
      if (len < 3) continue
      const s = Math.sign(q[1] - q[0]) || 1
      g.globalAlpha = P.a * 0.35
      this._stroke(g, [m - s * 4, q[2], m - s * (4 + len), q[2]], css(P.c, 1), 1)
      this._stroke(g, [m + s * 4, q[2], m + s * (4 + len), q[2]], css(P.c, 1), 1)
      g.globalAlpha = 1
    }
    if (S.ink) {
      this._stroke(g, seam, css(P.c, P.a * 0.8), 1.3)
    } else {
      // the RGB split: two fringes either side of the core
      const fringeA = S.light ? [0, 140, 170] : [80, 230, 255]
      const fringeB = S.light ? [170, 0, 120] : [255, 80, 200]
      const k = S.moving && !S.calm && hash01(Math.floor(S.T * 2), P.seed) > 0.86 ? 3.2 : 1.4
      this._stroke(g, shift(-k), css(fringeA, P.a * 0.45), 1.2)
      this._stroke(g, shift(k), css(fringeB, P.a * 0.45), 1.2)
      this._stroke(g, seam, css(P.bright, P.a * 0.9), 1.1)
    }
    // a glint running down the mirror
    const span = Math.max(1, R.full1 - R.full0)
    const y = R.full0 + span * (S.moving ? frac(S.T * 0.09 + hash01(P.seed, 9)) : 0.5)
    if (y > R.top && y < R.bot) {
      const yr = S.r.yearAt(y)
      const x = (this._x(S, a, yr) + this._x(S, b, yr)) / 2
      this._spark(S, x, y, 14 * P.lift, P.bright, P.a * 0.9)
      this._stroke(g, [x, y - 16, x, y + 16], css(P.bright, P.a * 0.7), 1.6)
    }
    return true
  }

  _ghost(S, P, gh) {
    const r = S.r,
      g = S.g
    const p = this._p(S, gh.pid)
    if (!p) return false
    const fx = this._x(S, p, gh.flare),
      fy = r.sy(gh.flare)
    if (!this._onScreenX(S, fx)) return false
    // the ghost lifeline past death: wavering, fading out in chunks
    if (gh.to > gh.from) {
      const y0 = r.sy(gh.from),
        y1 = r.sy(gh.to)
      const x0 = this._x(S, p, gh.from)
      const chunks = 8
      for (let c = 0; c < chunks; c++) {
        const ya = y0 + ((y1 - y0) * c) / chunks,
          yb = y0 + ((y1 - y0) * (c + 1)) / chunks
        if (yb < S.fb.y0 - 20 || ya > S.fb.y1 + 20) continue
        const pts = []
        for (let s = 0; s <= 6; s++) {
          const y = ya + ((yb - ya) * s) / 6
          pts.push(x0 + 1.8 * Math.sin(y * 0.05 - S.T * 2), y)
        }
        const fade = 1 - c / chunks
        this._stroke(g, pts, css(P.c, P.a * 0.12 * fade), 6)
        this._stroke(g, pts, css(P.bright, P.a * 0.8 * fade), 1.8, [5, 4], -S.T * 10)
      }
      // wisps rising off it
      const n = S.moving ? (S.calm ? 2 : 4) : 2
      for (let k = 0; k < n; k++) {
        const u = frac(S.T * 0.18 + hash01(P.seed, k))
        const base = y0 + (y1 - y0) * hash01(P.seed + 1, k)
        const y = base - u * 34
        this._spark(
          S,
          x0 + Math.sin(u * 8 + k) * 6,
          y,
          8 * P.lift,
          P.bright,
          P.a * lifeEnvelope(u) * 0.8
        )
      }
    }
    // the resurrection flare: rings rolling out, ghost flames licking up
    const q = S.moving ? frac(S.T * 0.5) : 0.35
    this._ring(g, fx, fy, (6 + 16 * q) * P.lift, css(P.bright, P.a * (1 - q) * 0.8), 1.8)
    this._ring(g, fx, fy, 7 * P.lift, css(P.c, P.a * 0.85), 1.6)
    for (let j = 0; j < 5; j++) {
      const ang = -Math.PI / 2 + (j - 2) * 0.42
      const h = (10 + 5 * Math.sin(S.T * 5 + j * 1.9)) * P.lift
      const bx = fx + Math.cos(ang) * 7,
        by = fy + Math.sin(ang) * 7
      const tx = fx + Math.cos(ang) * (7 + h),
        ty = fy + Math.sin(ang) * (7 + h) - h * 0.3
      const nx = -Math.sin(ang) * 2.6,
        ny = Math.cos(ang) * 2.6
      g.beginPath()
      g.moveTo(bx - nx, by - ny)
      g.quadraticCurveTo(bx + (tx - bx) * 0.5 - nx, by + (ty - by) * 0.5 - ny, tx, ty)
      g.quadraticCurveTo(bx + (tx - bx) * 0.5 + nx, by + (ty - by) * 0.5 + ny, bx + nx, by + ny)
      g.fillStyle = css(j === 2 ? P.bright : P.c, P.a * 0.5)
      g.fill()
    }
    return true
  }

  _gilded(S, P, gd) {
    const r = S.r,
      g = S.g
    const p = this._p(S, gd.pid)
    if (!p) return false
    const x = this._x(S, p, gd.from)
    if (!this._onScreenX(S, x)) return false
    const ys = r.avatarY(p),
      ye = r.sy(gd.to),
      yt = r.sy(gd.tail)
    // a thin gilt line down the life
    const pts = []
    const top = Math.max(ys, S.fb.y0 - 40),
      bot = Math.min(ye, S.fb.y1 + 40)
    if (bot > top) {
      for (let s = 0; s <= 16; s++) {
        const y = top + ((bot - top) * s) / 16
        pts.push(this._x(S, p, r.yearAt(y)) + 0.01, y)
      }
      this._stroke(g, pts, css(P.c, P.a * 0.2), 7 * P.lift)
      this._stroke(g, pts, css(P.bright, P.a * 0.55), 1.2)
    }
    // the sheen: a short band of light travelling down the whole life
    const span = Math.max(1, ye - ys)
    const band = 70
    const y = ys - band + frac(S.T * 0.14 + hash01(P.seed, 1)) * (span + band * 2)
    const a0 = Math.max(ys, y - band / 2),
      a1 = Math.min(ye, y + band / 2)
    if (a1 > a0 && a1 > S.fb.y0 && a0 < S.fb.y1) {
      const xs = this._x(S, p, r.yearAt((a0 + a1) / 2))
      const grd = g.createLinearGradient(xs, y - band / 2, xs, y + band / 2)
      grd.addColorStop(0, css(P.bright, 0))
      grd.addColorStop(0.5, css(S.ink ? P.c : [255, 248, 220], P.a * 0.95))
      grd.addColorStop(1, css(P.bright, 0))
      this._stroke(g, [xs, a0, xs, a1], grd, 3.2 * P.lift)
    }
    // the tail: the life fading on past its end — it never ends
    if (yt > ye + 2 && ye < S.fb.y1 + 40) {
      const xe = this._x(S, p, gd.to)
      const chunks = 6
      for (let c = 0; c < chunks; c++) {
        const ya = ye + ((yt - ye) * c) / chunks,
          yb = ye + ((yt - ye) * (c + 1)) / chunks
        this._stroke(
          g,
          [xe, ya, xe, yb],
          css(P.c, P.a * 0.6 * (1 - c / chunks)),
          2.4,
          [1, 5],
          -S.T * 8
        )
      }
      if (S.r.camera2.px >= 1.2 && yt < S.fb.y1 + 20) {
        g.globalAlpha = P.a * 0.85
        drawIcon(g, 'infinity', xe, yt + 9, 13, { color: css(P.c, 1), lineWidth: 2.2 })
        g.globalAlpha = 1
      }
    }
    return true
  }

  /** The ignition: a shockwave and a ring of sparks off a member's pin. */
  _ignite(S, P, id, k) {
    const p = this._p(S, id)
    if (!p) return
    const r = S.r
    const x = this._x(S, p, p.birthYear),
      y = r.avatarY(p)
    const e = 1 - Math.pow(1 - k, 3)
    const fade = Math.pow(1 - k, 1.6)
    this._ring(S.g, x, y, S.pinR * (1 + e * 3.2), css(P.bright, fade * 0.9), 3 * (1 - k) + 0.5)
    this._ring(S.g, x, y, S.pinR * (1 + e * 2), css(P.c, fade * 0.5), 1.5)
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * TAU + hash01(P.seed, i) * 0.4
      const d = S.pinR * (1.2 + e * (2.4 + hash01(P.seed + 3, i) * 1.6))
      this._spark(
        S,
        x + Math.cos(ang) * d,
        y + Math.sin(ang) * d,
        9 * (1 - k * 0.6),
        P.bright,
        fade
      )
    }
  }
}
