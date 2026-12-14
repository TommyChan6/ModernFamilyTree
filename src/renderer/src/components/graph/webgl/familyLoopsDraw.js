// Family loops on the graph overlay (see ../familyLoops.ts for who goes in a
// loop and how its outline is traced). Outlines are traced in WORLD space and
// cached per loop until a member moves (re-tracing is time-budgeted per frame,
// stale shapes stand in meanwhile), then projected through the camera — so
// pan / zoom / tilt cost only the projection.
//
// Motion: on first show every loop inflates out of its members and its rim
// traces itself in, oldest generations first, while a ripple leaves the
// root(s). Hovering a loop (or a person) lifts the loops they belong to and
// fades the rest; switching off fades everything out. Styles: halo, haze (a
// soft blurred area, no rim), watercolor (layered washes pooling at the
// edge), lasso (hand-drawn rope with a loose end), ants (marching dashes),
// dotted (a string of beads), aurora (a slowly turning colour ring), bubble
// (soap film with a glint), comet (a spark running the rim). Shapes: round,
// square (traced as boxes + elbow connectors in familyLoops.ts) and cloud
// (the rim scalloped here, in screen space, so bumps keep their size at any
// zoom). Tuning: spec.line scales strokes, spec.room the clearance, spec.waist
// the thickness between two people. Reduced motion: no intro, all still.
import { worldToScreen } from './coords.js'
import { loopOutline, pointInRings, ringArea } from '../familyLoops'

const INTRO_MS = 950
const FADE_MS = 360
const BUDGET_MS = 9

const easeOutBack = (p) => {
  const c1 = 1.55,
    c3 = c1 + 1
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
}
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3)
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

function hashOf(id) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
// deterministic per-vertex jitter in −1..1
function jit(seed, i) {
  let x = Math.imul(seed ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return ((x >>> 0) / 4294967295) * 2 - 1
}

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a < 0 ? 0 : a > 1 ? 1 : a})`

export class FamilyLoopsDrawer {
  constructor() {
    this.cache = new Map() // id → { sig, rings, cx, cy, box }
    this.born = new Map() // id → intro start (ms)
    this.emph = new Map() // id → tweened 0..1 lift (hover)
    this.key = ''
    this.last = null // the last spec drawn (for the fade-out)
    this.fadeT0 = 0
    this.hits = [] // screen rings of the drawn loops (for loopAt)
    this.prevNow = 0
  }

  /** The smallest drawn loop under a screen point, or null. */
  loopAt(x, y) {
    let best = null,
      bestA = Infinity
    for (const h of this.hits) {
      if (x < h.box[0] || x > h.box[2] || y < h.box[1] || y > h.box[3]) continue
      if (!pointInRings(h.rings, x, y)) continue
      if (h.area < bestA) {
        bestA = h.area
        best = h.id
      }
    }
    return best
  }

  /**
   * spec: { loops: [{ id, roots, members, gen, color:[r,g,b], label }], style, key,
   *         hoverLoopId, hoverPersonId, nodeById: Map, radiusOf(n), hidden(n),
   *         baseRadius, light, reduced, labelBg, labelFg,
   *         shape: 'round'|'square'|'cloud', line, room, waist }
   * Returns true while the loops still need frames (intro, motion, fades).
   */
  draw(ctx, spec, t, w, h) {
    const now = performance.now()
    const dt = this.prevNow ? Math.min(100, now - this.prevNow) : 16
    this.prevNow = now
    let alpha = 1
    if (!spec) {
      this.hits = []
      if (!this.last) return false
      if (!this.fadeT0) this.fadeT0 = now
      alpha = 1 - (now - this.fadeT0) / FADE_MS
      if (alpha <= 0 || this.last.reduced) {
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
    if (spec.key !== this.key) {
      this.key = spec.key
      this.born.clear()
    }
    const loops = spec.loops
    if (!loops.length) {
      this.hits = []
      return alpha < 1
    }
    const reduced = !!spec.reduced
    const T = reduced ? 0 : now
    let busy = alpha < 1

    // ── trace / reuse the world outlines ──
    let maxGen = 0,
      minGen = Infinity
    for (const l of loops) {
      if (l.gen > maxGen) maxGen = l.gen
      if (l.gen < minGen) minGen = l.gen
    }
    const R0 = spec.baseRadius || 18
    const shape = spec.shape || 'round'
    const square = shape === 'square'
    const room = spec.room ?? 1
    const waist = spec.waist ?? 0.45
    const t0 = performance.now()
    const live = new Set()
    for (const l of loops) {
      live.add(l.id)
      const pts = []
      let sig = 0
      for (const id of l.members) {
        const n = spec.nodeById.get(id)
        if (!n || !Number.isFinite(n.x) || (spec.hidden && spec.hidden(n))) continue
        const r = spec.radiusOf(n)
        pts.push({ x: n.x, y: n.y, r })
        sig =
          (Math.imul(sig, 31) +
            Math.round(n.x * 2) * 7 +
            Math.round(n.y * 2) * 13 +
            Math.round(r * 4)) |
          0
      }
      const nest = Math.min(4, maxGen - l.gen)
      const pad = R0 * (0.62 + 0.4 * nest) * room
      sig = (sig ^ Math.round(pad * 8) ^ (Math.round(waist * 100) * 131) ^ (square ? 7919 : 0)) | 0
      const c = this.cache.get(l.id)
      if (pts.length < 2) {
        this.cache.delete(l.id)
        continue
      }
      if (c && c.sig === sig) continue
      if (c && performance.now() - t0 > BUDGET_MS) {
        busy = true // stale shape this frame; finish next frame
        continue
      }
      if (!c && performance.now() - t0 > BUDGET_MS * 2.5) {
        busy = true
        continue
      }
      const rings = loopOutline(pts, {
        pad,
        waist,
        shape: square ? 'square' : 'round',
        // square keeps crisp corners; round blends more as the waist thickens
        smooth: square ? pad * 0.22 : pad * (0.6 + 1.1 * waist),
        maxCells: 110
      })
      let cx = 0,
        cy = 0,
        x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity
      for (const p of pts) {
        cx += p.x
        cy += p.y
      }
      cx /= pts.length
      cy /= pts.length
      for (const r of rings)
        for (let i = 0; i < r.length; i += 2) {
          if (r[i] < x0) x0 = r[i]
          if (r[i] > x1) x1 = r[i]
          if (r[i + 1] < y0) y0 = r[i + 1]
          if (r[i + 1] > y1) y1 = r[i + 1]
        }
      this.cache.set(l.id, { sig, rings, cx, cy, box: [x0, y0, x1, y1] })
    }
    if (this.cache.size > loops.length * 2 + 50)
      for (const id of this.cache.keys()) if (!live.has(id)) this.cache.delete(id)

    // ── hover lift ──
    const focus = new Set()
    if (spec.hoverLoopId) focus.add(spec.hoverLoopId)
    else if (spec.hoverPersonId)
      for (const l of loops) if (l.members.includes(spec.hoverPersonId)) focus.add(l.id)
    const anyFocus = focus.size > 0
    const k = reduced ? 1 : 1 - Math.exp(-dt / 90)

    // ── intro clocks ──
    let order = 0
    for (const l of loops) {
      if (!this.born.has(l.id)) {
        const stagger = reduced
          ? 0
          : Math.min(1100, (l.gen - minGen) * 140 + Math.min(order, 40) * 16)
        this.born.set(l.id, now + stagger)
      }
      order++
    }

    // ── draw ──
    const hits = []
    const labels = []
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const l of loops) {
      const c = this.cache.get(l.id)
      if (!c) continue
      // cull on the projected world box
      const a = worldToScreen(c.box[0], c.box[1], t),
        b = worldToScreen(c.box[2], c.box[3], t),
        a2 = worldToScreen(c.box[0], c.box[3], t),
        b2 = worldToScreen(c.box[2], c.box[1], t)
      const sx0 = Math.min(a.x, b.x, a2.x, b2.x),
        sx1 = Math.max(a.x, b.x, a2.x, b2.x),
        sy0 = Math.min(a.y, b.y, a2.y, b2.y),
        sy1 = Math.max(a.y, b.y, a2.y, b2.y)
      if (sx1 < -40 || sy1 < -40 || sx0 > w + 40 || sy0 > h + 40) continue

      const p = reduced ? 1 : clamp01((now - this.born.get(l.id)) / INTRO_MS)
      if (p < 1) busy = true
      if (p <= 0) continue
      const target = anyFocus ? (focus.has(l.id) ? 1 : 0) : 0.5
      let e = this.emph.get(l.id) ?? 0.5
      e += (target - e) * k
      if (Math.abs(target - e) > 0.01) busy = true
      else e = target
      this.emph.set(l.id, e)
      // 0 = faded back, 0.5 = resting, 1 = lifted
      const dim = e < 0.5 ? 0.22 + 0.78 * (e / 0.5) : 1
      const lift = e > 0.5 ? (e - 0.5) * 2 : 0
      const la = alpha * dim

      // project (scaled out of the members' centre during the intro)
      const sc = reduced ? 1 : 0.8 + 0.2 * easeOutBack(clamp01(p * 1.15))
      const C = worldToScreen(c.cx, c.cy, t)
      const seed = hashOf(l.id)
      const wob = !square && (spec.style === 'bubble' || spec.style === 'aurora')
      // cloud bumps: about a node's width, in screen px
      const bump = Math.min(40, Math.max(7, R0 * room * 0.8 * t.k * sc))
      const rings = []
      for (const r of c.rings) {
        const out = []
        let lx = Infinity,
          ly = Infinity
        for (let i = 0; i < r.length; i += 2) {
          const s = worldToScreen(r[i], r[i + 1], t)
          const x = C.x + (s.x - C.x) * sc,
            y = C.y + (s.y - C.y) * sc
          if (Math.abs(x - lx) + Math.abs(y - ly) < 1.6) continue
          out.push(x, y)
          lx = x
          ly = y
        }
        if (out.length < 6) continue
        let ring = shape === 'cloud' ? scallop(out, bump) : out
        if (wob && T) ring = wobble(ring, T, seed, 1.2 + lift)
        rings.push(ring)
      }
      if (!rings.length) continue
      let area = 0
      for (const r of rings) area += Math.abs(ringArea(r))
      hits.push({ id: l.id, rings, area, box: [sx0, sy0, sx1, sy1] })

      const col = l.color
      const path = new Path2D()
      for (const r of rings) smoothPath(path, r)
      const reveal = easeOutCubic(clamp01(p * 1.25))
      const len = reveal < 1 ? perimeter(rings) : 0
      const draw = STYLES[spec.style] || STYLES.halo
      draw(ctx, {
        path,
        rings,
        col,
        a: la,
        lift,
        reveal,
        len,
        T,
        seed,
        C,
        light: spec.light,
        fillK: easeOutCubic(p),
        lw: spec.line ?? 1
      })

      // root ripple during the intro, a seed ring on the roots when lifted
      if (p < 0.7 || lift > 0.05) {
        for (const id of l.roots) {
          const n = spec.nodeById.get(id)
          if (!n) continue
          const s = worldToScreen(n.x, n.y, t)
          const R = spec.radiusOf(n) * t.k * (s.s ?? 1)
          ctx.lineWidth = 1.6
          if (p < 0.7) {
            const q = p / 0.7
            ctx.strokeStyle = rgba(col, (1 - q) * 0.75 * alpha)
            ctx.beginPath()
            ctx.arc(s.x, s.y, R * (1.1 + q * 2.6), 0, Math.PI * 2)
            ctx.stroke()
          }
          if (lift > 0.05) {
            ctx.strokeStyle = rgba(col, lift * 0.9 * alpha)
            ctx.setLineDash([3, 3])
            ctx.lineDashOffset = T ? -T * 0.01 : 0
            ctx.beginPath()
            ctx.arc(s.x, s.y, R + 4.5, 0, Math.PI * 2)
            ctx.stroke()
            ctx.setLineDash([])
          }
        }
      }
      if (lift > 0.3 && l.label) {
        // the label sits on the loop's highest point
        let tx = 0,
          ty = Infinity
        for (const r of rings)
          for (let i = 0; i < r.length; i += 2)
            if (r[i + 1] < ty) {
              ty = r[i + 1]
              tx = r[i]
            }
        labels.push({ text: l.label, x: tx, y: ty, col, a: lift * alpha })
      }
    }
    if (labels.length <= 5) for (const L of labels) this._label(ctx, L, spec)
    ctx.restore()
    this.hits = hits
    const moving = !reduced && ANIMATED.has(spec.style)
    return busy || moving
  }

  _label(ctx, L, spec) {
    ctx.save()
    ctx.font = '700 11px system-ui, sans-serif'
    const tw = ctx.measureText(L.text).width
    const pw = tw + 18,
      ph = 20
    const x = Math.round(L.x - pw / 2),
      y = Math.round(L.y - ph - 6)
    ctx.globalAlpha = L.a
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, pw, ph, ph / 2)
    else ctx.rect(x, y, pw, ph)
    ctx.fillStyle = spec.labelBg
    ctx.fill()
    ctx.lineWidth = 1.2
    ctx.strokeStyle = rgba(L.col, 0.9)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x + 9, y + ph / 2, 3, 0, Math.PI * 2)
    ctx.fillStyle = rgba(L.col, 1)
    ctx.fill()
    ctx.fillStyle = spec.labelFg
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(L.text, x + 15, y + ph / 2 + 0.5)
    ctx.restore()
  }
}

const ANIMATED = new Set(['ants', 'aurora', 'bubble', 'comet'])

// ── geometry helpers (screen space) ─────────────────────────────────────────

/** A closed curve through the midpoints of a flat ring (smooth corners). */
function smoothPath(path, r) {
  const n = r.length / 2
  const mx = (i) => (r[(i % n) * 2] + r[((i + 1) % n) * 2]) / 2
  const my = (i) => (r[(i % n) * 2 + 1] + r[((i + 1) % n) * 2 + 1]) / 2
  path.moveTo(mx(0), my(0))
  for (let i = 1; i <= n; i++)
    path.quadraticCurveTo(r[(i % n) * 2], r[(i % n) * 2 + 1], mx(i), my(i))
  path.closePath()
}

/** Evenly spaced points along a closed flat ring (whole number of steps). */
function resample(r, step) {
  const n = r.length / 2
  let L = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    L += Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1])
  }
  const count = Math.max(3, Math.round(L / step))
  const gap = L / count
  const out = []
  let want = 0,
    acc = 0
  for (let i = 0; i < n && out.length < count * 2; i++) {
    const j = (i + 1) % n
    const ax = r[i * 2],
      ay = r[i * 2 + 1]
    const seg = Math.hypot(r[j * 2] - ax, r[j * 2 + 1] - ay)
    while (want <= acc + seg && out.length < count * 2) {
      const f = seg ? (want - acc) / seg : 0
      out.push(ax + (r[j * 2] - ax) * f, ay + (r[j * 2 + 1] - ay) * f)
      want += gap
    }
    acc += seg
  }
  return out
}

/** Scallop a ring into a cloud: a half-round bump outward between samples. */
export function scallop(r, bump) {
  const pts = resample(r, bump)
  const m = pts.length / 2
  if (m < 3) return r
  const sign = ringArea(r) > 0 ? -1 : 1
  const SUB = 6
  const out = []
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m
    const ax = pts[i * 2],
      ay = pts[i * 2 + 1]
    const dx = pts[j * 2] - ax,
      dy = pts[j * 2 + 1] - ay
    const len = Math.hypot(dx, dy) || 1
    const nx = (-dy / len) * sign,
      ny = (dx / len) * sign
    const h = len * 0.42
    for (let k = 0; k < SUB; k++) {
      const u = k / SUB
      const b = h * Math.sin(Math.PI * u)
      out.push(ax + dx * u + nx * b, ay + dy * u + ny * b)
    }
  }
  return out
}

function perimeter(rings) {
  let L = 0
  for (const r of rings) {
    const n = r.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      L += Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1])
    }
  }
  return L
}

/** Outward normals per vertex (ring orientation-aware). */
function normals(r) {
  const n = r.length / 2
  const sign = ringArea(r) > 0 ? -1 : 1 // area > 0 = clockwise on screen (y down)
  const out = new Float32Array(r.length)
  for (let i = 0; i < n; i++) {
    const a = ((i - 1 + n) % n) * 2,
      b = ((i + 1) % n) * 2
    const dx = r[b] - r[a],
      dy = r[b + 1] - r[a + 1]
    const L = Math.hypot(dx, dy) || 1
    out[i * 2] = (-dy / L) * sign
    out[i * 2 + 1] = (dx / L) * sign
  }
  return out
}

/** A slow living ripple along the rim. */
function wobble(r, T, seed, amp) {
  const N = normals(r)
  const out = new Array(r.length)
  const ph = (seed % 1000) / 159
  for (let i = 0; i < r.length; i += 2) {
    const k = i / 2
    const d =
      amp * (Math.sin(T * 0.0017 + k * 0.33 + ph) + 0.6 * Math.sin(T * 0.0011 - k * 0.19 + ph * 2))
    out[i] = r[i] + N[i] * d
    out[i + 1] = r[i + 1] + N[i + 1] * d
  }
  return out
}

function offsetRing(r, N, d, seed, jitterAmp) {
  const out = new Array(r.length)
  for (let i = 0; i < r.length; i += 2) {
    const k = i / 2
    // low-frequency hand wobble: blend two neighbouring jitters
    const j = jitterAmp * (jit(seed, k >> 2) * 0.7 + jit(seed + 7, k >> 3) * 0.3)
    out[i] = r[i] + N[i] * (d + j)
    out[i + 1] = r[i + 1] + N[i + 1] * (d + j)
  }
  return out
}

function hueShift(col, deg) {
  // rotate an rgb triple around the grey axis (cheap hue shift)
  const a = (deg * Math.PI) / 180
  const cosA = Math.cos(a),
    sinA = Math.sin(a)
  const k = 1 / 3,
    sq = Math.sqrt(k)
  const m00 = cosA + (1 - cosA) * k,
    m01 = k * (1 - cosA) - sq * sinA,
    m02 = k * (1 - cosA) + sq * sinA
  const m10 = k * (1 - cosA) + sq * sinA,
    m11 = cosA + k * (1 - cosA),
    m12 = k * (1 - cosA) - sq * sinA
  const m20 = k * (1 - cosA) - sq * sinA,
    m21 = k * (1 - cosA) + sq * sinA,
    m22 = cosA + k * (1 - cosA)
  const [r, g, b] = col
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)))
  return [
    cl(r * m00 + g * m01 + b * m02),
    cl(r * m10 + g * m11 + b * m12),
    cl(r * m20 + g * m21 + b * m22)
  ]
}

/** Stroke a path progressively during the intro (dash trick). */
function revealStroke(ctx, o, path) {
  if (o.reveal < 1 && o.len > 0) {
    ctx.setLineDash([o.len * o.reveal, o.len + 10])
    ctx.lineDashOffset = 0
  }
  ctx.stroke(path)
  if (o.reveal < 1) ctx.setLineDash([])
}

function conic(ctx, o, angle, hues, alphaK) {
  if (!ctx.createConicGradient) return rgba(o.col, alphaK)
  const g = ctx.createConicGradient(angle, o.C.x, o.C.y)
  hues.forEach((d, i) => g.addColorStop(i / (hues.length - 1), rgba(hueShift(o.col, d), alphaK)))
  return g
}

// ── styles ──────────────────────────────────────────────────────────────────
// o: { path, rings, col, a, lift, reveal, len, T, seed, C, light, fillK }
const STYLES = {
  halo(ctx, o) {
    ctx.fillStyle = rgba(o.col, (o.light ? 0.07 : 0.09) * o.a * o.fillK * (1 + o.lift))
    ctx.fill(o.path, 'evenodd')
    ctx.strokeStyle = rgba(o.col, (0.12 + 0.12 * o.lift) * o.a)
    ctx.lineWidth = (7 + 5 * o.lift) * o.lw
    revealStroke(ctx, o, o.path)
    ctx.strokeStyle = rgba(o.col, 0.9 * o.a)
    ctx.lineWidth = (1.7 + 1.2 * o.lift) * o.lw
    revealStroke(ctx, o, o.path)
  },

  haze(ctx, o) {
    // a soft area with no rim: the fill itself is blurred (Line = softness)
    const soft = 9 * o.lw + 5 * o.lift
    const a = (o.light ? 0.2 : 0.24) * o.a * o.fillK * (1 + 0.5 * o.lift)
    if ('filter' in ctx) {
      const prev = ctx.filter
      ctx.filter = `blur(${soft.toFixed(1)}px)`
      ctx.fillStyle = rgba(o.col, a)
      ctx.fill(o.path, 'evenodd')
      ctx.filter = prev
    } else {
      // no canvas filters (older Safari): stacked translucent rims
      ctx.fillStyle = rgba(o.col, a * 0.55)
      ctx.fill(o.path, 'evenodd')
      ctx.strokeStyle = rgba(o.col, a * 0.18)
      for (const w of [2.4, 1.6, 0.9]) {
        ctx.lineWidth = soft * w
        ctx.stroke(o.path)
      }
    }
  },

  watercolor(ctx, o) {
    // three slightly misregistered washes; pigment pools at their edges
    const k = o.fillK
    const N = o.rings.map(normals)
    for (let pass = 0; pass < 3; pass++) {
      const p = new Path2D()
      o.rings.forEach((r, i) =>
        smoothPath(p, offsetRing(r, N[i], (pass - 1) * 1.8, o.seed + pass * 53, 3.4))
      )
      ctx.fillStyle = rgba(
        hueShift(o.col, (pass - 1) * 12),
        (o.light ? 0.075 : 0.085) * o.a * k * (1 + 0.6 * o.lift)
      )
      ctx.fill(p, 'evenodd')
      if (pass !== 1) {
        ctx.strokeStyle = rgba(o.col, (o.light ? 0.34 : 0.28) * o.a * (0.4 + 0.6 * k))
        ctx.lineWidth = (pass ? 1.2 : 0.7) * (1 + o.lift) * o.lw
        revealStroke(ctx, o, p)
      }
    }
  },

  lasso(ctx, o) {
    ctx.fillStyle = rgba(o.col, 0.035 * o.a * o.fillK * (1 + 2 * o.lift))
    ctx.fill(o.path, 'evenodd')
    for (let pass = 0; pass < 2; pass++) {
      const p = new Path2D()
      for (const r of o.rings)
        smoothPath(p, offsetRing(r, normals(r), pass ? -1.2 : 0.8, o.seed + pass * 31, 2.1))
      ctx.strokeStyle = rgba(o.col, (pass ? 0.45 : 0.85) * o.a)
      ctx.lineWidth = ((pass ? 1 : 1.6) + o.lift) * o.lw
      revealStroke(ctx, o, p)
    }
    // the rope's loose end, curling off the rim
    const r = o.rings[0]
    if (!r || o.reveal < 1) return
    const n = r.length / 2
    const i = o.seed % n
    const N = normals(r)
    const x = r[i * 2],
      y = r[i * 2 + 1],
      nx = N[i * 2],
      ny = N[i * 2 + 1]
    const tx = -ny,
      ty = nx
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(
      x + nx * 14 + tx * 4,
      y + ny * 14 + ty * 4,
      x + nx * 22 - tx * 10,
      y + ny * 22 - ty * 10,
      x + nx * 12 - tx * 12,
      y + ny * 12 - ty * 12
    )
    ctx.bezierCurveTo(
      x + nx * 6 - tx * 13,
      y + ny * 6 - ty * 13,
      x + nx * 9 - tx * 4,
      y + ny * 9 - ty * 4,
      x + nx * 18 + tx * 2,
      y + ny * 18 + ty * 2
    )
    ctx.strokeStyle = rgba(o.col, 0.75 * o.a)
    ctx.lineWidth = (1.3 + o.lift) * o.lw
    ctx.stroke()
  },

  ants(ctx, o) {
    ctx.fillStyle = rgba(o.col, 0.06 * o.a * o.fillK * (1 + o.lift))
    ctx.fill(o.path, 'evenodd')
    ctx.strokeStyle = rgba(o.col, 0.25 * o.a)
    ctx.lineWidth = o.lw
    revealStroke(ctx, o, o.path)
    if (o.reveal < 1) return
    const dk = Math.max(1, o.lw)
    ctx.setLineDash([7 * dk, 6 * dk])
    ctx.lineDashOffset = -(o.T * 0.028) % (13 * dk)
    ctx.strokeStyle = rgba(o.col, 0.95 * o.a)
    ctx.lineWidth = (2 + o.lift) * o.lw
    ctx.stroke(o.path)
    ctx.setLineDash([])
  },

  dotted(ctx, o) {
    // a string of beads along the rim (Line = bead size)
    ctx.fillStyle = rgba(o.col, 0.05 * o.a * o.fillK * (1 + o.lift))
    ctx.fill(o.path, 'evenodd')
    const rad = 1.7 * o.lw + 0.9 * o.lift
    const gap = Math.max(6, rad * 4.4)
    ctx.fillStyle = rgba(o.col, 0.92 * o.a)
    ctx.beginPath()
    for (const r of o.rings) {
      const pts = resample(r, gap)
      const m = pts.length / 2
      const show = o.reveal < 1 ? Math.floor(m * o.reveal) : m
      for (let i = 0; i < show; i++) {
        const x = pts[i * 2],
          y = pts[i * 2 + 1]
        ctx.moveTo(x + rad, y)
        ctx.arc(x, y, rad, 0, Math.PI * 2)
      }
    }
    ctx.fill()
  },

  aurora(ctx, o) {
    const ang = (o.T * 0.0005 + (o.seed % 628) / 100) % (Math.PI * 2)
    const hues = [0, 45, 100, 45, -40, -70, -40, 0]
    ctx.fillStyle = rgba(o.col, 0.05 * o.a * o.fillK * (1 + o.lift))
    ctx.fill(o.path, 'evenodd')
    const prev = ctx.globalCompositeOperation
    if (!o.light) ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = conic(ctx, o, ang, hues, (o.light ? 0.18 : 0.14) * o.a * (1 + o.lift))
    ctx.lineWidth = (11 + 6 * o.lift) * o.lw
    revealStroke(ctx, o, o.path)
    ctx.globalCompositeOperation = prev
    ctx.strokeStyle = conic(ctx, o, ang, hues, 0.92 * o.a)
    ctx.lineWidth = (2.6 + 1.2 * o.lift) * o.lw
    revealStroke(ctx, o, o.path)
  },

  bubble(ctx, o) {
    const r0 = o.rings[0]
    let ext = 0
    for (let i = 0; i < r0.length; i += 2)
      ext = Math.max(ext, Math.hypot(r0[i] - o.C.x, r0[i + 1] - o.C.y))
    const g = ctx.createRadialGradient(o.C.x, o.C.y, ext * 0.15, o.C.x, o.C.y, ext)
    g.addColorStop(0, rgba(o.col, 0))
    g.addColorStop(0.7, rgba(o.col, 0.04 * o.a * o.fillK))
    g.addColorStop(1, rgba(o.col, (o.light ? 0.16 : 0.2) * o.a * o.fillK * (1 + o.lift * 0.5)))
    ctx.fillStyle = g
    ctx.fill(o.path, 'evenodd')
    // iridescent film
    const ang = o.T * 0.0003 + (o.seed % 628) / 100
    ctx.strokeStyle = conic(ctx, o, ang, [0, 70, 150, 220, 290, 360], 0.7 * o.a)
    ctx.lineWidth = (1.6 + o.lift) * o.lw
    revealStroke(ctx, o, o.path)
    if (o.reveal < 1) return
    // the glint: the rim facing the light (up-left), inset a little
    for (const r of o.rings) {
      const N = normals(r)
      const n = r.length / 2
      ctx.beginPath()
      let open = false
      for (let i = 0; i < n; i++) {
        const facing = -N[i * 2] * 0.6 - N[i * 2 + 1] * 0.8
        if (facing > 0.82) {
          const x = r[i * 2] - N[i * 2] * 5,
            y = r[i * 2 + 1] - N[i * 2 + 1] * 5
          if (open) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
          open = true
        } else open = false
      }
      ctx.strokeStyle = `rgba(255,255,255,${(o.light ? 0.75 : 0.5) * o.a})`
      ctx.lineWidth = 2.4 * o.lw
      ctx.stroke()
    }
  },

  comet(ctx, o) {
    ctx.fillStyle = rgba(o.col, 0.04 * o.a * o.fillK * (1 + o.lift))
    ctx.fill(o.path, 'evenodd')
    ctx.strokeStyle = rgba(o.col, (0.28 + 0.2 * o.lift) * o.a)
    ctx.lineWidth = (1.2 + o.lift) * o.lw
    revealStroke(ctx, o, o.path)
    if (o.reveal < 1) return
    const r = o.rings[0]
    const n = r.length / 2
    const cum = new Float32Array(n + 1)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      cum[i + 1] = cum[i] + Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1])
    }
    const L = cum[n]
    if (L < 20) return
    const comets = L > 900 ? 2 : 1
    const trail = Math.min(L * 0.32, 170)
    const at = (d) => {
      d = ((d % L) + L) % L
      let lo = 0,
        hi = n
      while (lo < hi - 1) {
        const m = (lo + hi) >> 1
        if (cum[m] <= d) lo = m
        else hi = m
      }
      const i = lo,
        j = (i + 1) % n
      const f = (d - cum[i]) / (cum[i + 1] - cum[i] || 1)
      return [
        r[i * 2] + (r[j * 2] - r[i * 2]) * f,
        r[i * 2 + 1] + (r[j * 2 + 1] - r[i * 2 + 1]) * f
      ]
    }
    const prev = ctx.globalCompositeOperation
    if (!o.light) ctx.globalCompositeOperation = 'lighter'
    for (let cI = 0; cI < comets; cI++) {
      const head = o.T * 0.11 + (o.seed % 997) + (cI * L) / comets
      const steps = 22
      let p0 = at(head - trail)
      for (let s = 1; s <= steps; s++) {
        const q = s / steps
        const p1 = at(head - trail + trail * q)
        ctx.strokeStyle = rgba(o.col, q * q * 0.9 * o.a)
        ctx.lineWidth = (0.8 + q * (2.6 + o.lift)) * o.lw
        ctx.beginPath()
        ctx.moveTo(p0[0], p0[1])
        ctx.lineTo(p1[0], p1[1])
        ctx.stroke()
        p0 = p1
      }
      const g = ctx.createRadialGradient(p0[0], p0[1], 0, p0[0], p0[1], 9 + 3 * o.lift)
      g.addColorStop(0, `rgba(255,255,255,${0.95 * o.a})`)
      g.addColorStop(0.3, rgba(o.col, 0.85 * o.a))
      g.addColorStop(1, rgba(o.col, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(p0[0], p0[1], 9 + 3 * o.lift, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = prev
  }
}
