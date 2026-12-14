// Tag-cluster membranes on the graph overlay (see ../tagClusters.ts for who
// clusters where). Every active tag gets a soft organic outline in its own
// colour — the same smooth-union marching-squares contour as the family loops
// (`loopOutline`), traced in WORLD space and cached per cluster until a member
// moves (re-tracing is time-budgeted per frame; stale shapes stand in), then
// projected through the camera, so pan / zoom / tilt cost only the projection.
//
// Motion: a newly clustered tag's membrane inks in — it swells out of its
// members with a soft overshoot, the rim draws itself round and the label pill
// rises into place above it. An un-clustered one evaporates: it breathes out a
// little and fades. Hovering a chip in the strip lifts its membrane and dims
// the rest. 水墨: the membrane is a layered ink wash with a dry-brush rim.
// Reduced motion: no swell, no rise, plain fades.
import { worldToScreen } from './coords.js'
import { loopOutline, pointInRings, ringArea } from '../familyLoops'

const INTRO_MS = 900
const OUTRO_MS = 520
const BUDGET_MS = 8
const INK = [31, 27, 22]

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3)
const easeOutBack = (p) => {
  const c1 = 1.45,
    c3 = c1 + 1
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
}
/**
 * One solid membrane per cluster: keep outer contours only. A ring nested in a
 * bigger kept ring is a hole (foreign people inside the cluster) and goes;
 * a free-standing ring smaller than `minIsland` (world units²) is a stray
 * island (one or two members stuck in another cluster's ground) and goes too —
 * unless it is all there is. The marching-squares tracer gives holes and
 * outlines the same winding, so nesting is decided by containment.
 */
export function solidRings(rings, minIsland) {
  if (rings.length < 2) return rings
  const by = rings.map((r) => ({ r, a: Math.abs(ringArea(r)) })).sort((p, q) => q.a - p.a)
  const kept = [by[0].r]
  for (let i = 1; i < by.length; i++) {
    const { r, a } = by[i]
    if (a < minIsland) continue
    let inside = false
    for (const k of kept)
      if (pointInRings([k], r[0], r[1])) {
        inside = true
        break
      }
    if (!inside) kept.push(r)
  }
  return kept
}

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a < 0 ? 0 : a > 1 ? 1 : a})`
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k))

export class TagClusterDrawer {
  constructor() {
    this.cache = new Map() // id → { sig, rings, cx, cy, box }
    this.born = new Map() // id → intro start (ms)
    this.gone = new Map() // id → { t0, entry, col, label } (evaporating)
    this.emph = new Map() // id → tweened 0..1 (0.5 = resting)
    this.prevNow = 0
    this.hits = []
  }

  /** The smallest drawn membrane under a screen point (its tag id), or null. */
  clusterAt(x, y) {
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
   * spec: { clusters: [{ id, label, color:[r,g,b], members:[personId] }],
   *         nodeById, radiusOf(n), hidden(n), baseRadius, light, ink, reduced,
   *         focusId, labelBg, labelFg, labelFont }
   * Returns true while anything still needs frames (intro, outro, re-trace).
   */
  draw(ctx, spec, t, w, h) {
    const now = performance.now()
    const dt = this.prevNow ? Math.min(100, now - this.prevNow) : 16
    this.prevNow = now
    const list = spec?.clusters || []
    const reduced = !!spec?.reduced
    let busy = false

    // clusters that left since last frame start evaporating
    const live = new Set(list.map((c) => c.id))
    for (const [id, entry] of this.cache) {
      if (live.has(id)) continue
      if (!reduced && this._last?.has(id)) {
        const prev = this._last.get(id)
        this.gone.set(id, { t0: now, entry, col: prev.color, label: prev.label })
      }
      this.cache.delete(id)
      this.born.delete(id)
      this.emph.delete(id)
    }
    for (const id of live) this.gone.delete(id) // re-clustered mid-outro
    this._last = new Map(list.map((c) => [c.id, c]))
    if (!list.length && !this.gone.size) {
      this.hits = []
      return false
    }

    // ── trace / reuse the world outlines ──
    const R0 = spec?.baseRadius || 18
    const pad = R0 * 1.05
    const t0 = performance.now()
    // start where the last frame's budget ran out, so no cluster starves
    const nList = list.length
    const start = nList ? (this.rr || 0) % nList : 0
    for (let li = 0; li < nList; li++) {
      const c = list[(start + li) % nList]
      // a big cluster on the move re-traces at most every ~n/3 ms (one trace
      // of 600 members costs several ms; the stale outline stands in)
      const prevEntry = this.cache.get(c.id)
      if (prevEntry && prevEntry.n > 150 && now - prevEntry.at < Math.min(320, prevEntry.n / 3)) {
        busy = true
        continue
      }
      const pts = []
      let sig = 0
      for (const id of c.members) {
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
      if (!pts.length) {
        this.cache.delete(c.id)
        continue
      }
      sig = (sig ^ Math.round(pad * 8)) | 0
      const old = this.cache.get(c.id)
      if (old && old.sig === sig) continue
      const spent = performance.now() - t0
      if ((old && spent > BUDGET_MS) || (!old && spent > BUDGET_MS * 2.5)) {
        busy = true
        this.rr = (start + li) % nList
        continue
      }
      // Dense clusters melt into one body: a softer union and thicker bridges
      // close the gaps between packed members, so the rim reads as one line.
      const dense = pts.length > 24
      const traced = loopOutline(pts, {
        pad,
        bridge: dense ? 0.85 : 0.62,
        smooth: pad * (dense ? 2.6 : 1.5),
        maxCells: pts.length > 300 ? 80 : 100
      })
      // an island smaller than ~4 member discs (and the strays it leaves) goes
      const disc = Math.PI * (R0 + pad) * (R0 + pad)
      const rings = solidRings(traced, pts.length >= 8 ? disc * 4 : 0)
      let cx = 0,
        cy = 0
      for (const p of pts) {
        cx += p.x
        cy += p.y
      }
      cx /= pts.length
      cy /= pts.length
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity
      for (const r of rings)
        for (let i = 0; i < r.length; i += 2) {
          if (r[i] < x0) x0 = r[i]
          if (r[i] > x1) x1 = r[i]
          if (r[i + 1] < y0) y0 = r[i + 1]
          if (r[i + 1] > y1) y1 = r[i + 1]
        }
      this.cache.set(c.id, {
        sig,
        rings,
        cx,
        cy,
        box: [x0, y0, x1, y1],
        n: pts.length,
        at: performance.now()
      })
    }

    // ── intro clocks (a whole type inks in as a quick wave) ──
    let order = 0
    for (const c of list) {
      if (!this.born.has(c.id)) this.born.set(c.id, now + (reduced ? 0 : Math.min(order, 24) * 70))
      order++
    }

    const focus = spec?.focusId || null
    const k = reduced ? 1 : 1 - Math.exp(-dt / 110)
    const hits = []
    const labels = []
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    // evaporating membranes (under the live ones)
    for (const [id, g] of this.gone) {
      const q = clamp01((now - g.t0) / OUTRO_MS)
      if (q >= 1) {
        this.gone.delete(id)
        continue
      }
      busy = true
      const e = easeOutCubic(q)
      this._membrane(ctx, spec, t, g.entry, g.col, {
        a: (1 - e) * 0.9,
        sc: 1 + 0.07 * e,
        reveal: 1,
        lift: 0,
        fillK: 1 - e,
        w,
        h
      })
    }

    for (const c of list) {
      const entry = this.cache.get(c.id)
      if (!entry) continue
      const p = reduced ? 1 : clamp01((now - this.born.get(c.id)) / INTRO_MS)
      if (p < 1) busy = true
      if (p <= 0) continue
      const target = focus ? (focus === c.id ? 1 : 0) : 0.5
      let e = this.emph.get(c.id) ?? 0.5
      e += (target - e) * k
      if (Math.abs(target - e) > 0.01) busy = true
      else e = target
      this.emph.set(c.id, e)
      const dim = e < 0.5 ? 0.35 + 0.65 * (e / 0.5) : 1
      const lift = e > 0.5 ? (e - 0.5) * 2 : 0
      const sc = reduced ? 1 : 0.72 + 0.28 * easeOutBack(clamp01(p * 1.1))
      const drawn = this._membrane(ctx, spec, t, entry, c.color, {
        a: dim,
        sc,
        reveal: easeOutCubic(clamp01(p * 1.2)),
        lift,
        fillK: easeOutCubic(p),
        w,
        h
      })
      if (!drawn) continue
      hits.push({ id: c.id, rings: drawn.rings, area: drawn.area, box: drawn.box })
      const la = clamp01((p - 0.3) / 0.5) * (0.55 + 0.45 * dim)
      if (la > 0)
        labels.push({
          text: c.label,
          col: c.color,
          a: la,
          x: drawn.topX,
          y: drawn.topY - (reduced ? 0 : (1 - easeOutCubic(clamp01((p - 0.3) / 0.5))) * -10),
          lift
        })
    }
    // labels on top of every membrane; skip ones that would collide
    const placed = []
    for (const L of labels) {
      const box = this._label(ctx, L, spec, placed)
      if (box) placed.push(box)
    }
    ctx.restore()
    this.hits = hits
    return busy
  }

  // Draws one membrane; returns its screen rings / box / label anchor, or null
  // when it is off screen.
  _membrane(ctx, spec, t, entry, col, o) {
    const a = worldToScreen(entry.box[0], entry.box[1], t),
      b = worldToScreen(entry.box[2], entry.box[3], t),
      a2 = worldToScreen(entry.box[0], entry.box[3], t),
      b2 = worldToScreen(entry.box[2], entry.box[1], t)
    const sx0 = Math.min(a.x, b.x, a2.x, b2.x),
      sx1 = Math.max(a.x, b.x, a2.x, b2.x),
      sy0 = Math.min(a.y, b.y, a2.y, b2.y),
      sy1 = Math.max(a.y, b.y, a2.y, b2.y)
    if (sx1 < -60 || sy1 < -60 || sx0 > o.w + 60 || sy0 > o.h + 60) return null
    const C = worldToScreen(entry.cx, entry.cy, t)
    const rings = []
    let topY = Infinity
    for (const r of entry.rings) {
      const out = []
      let lx = Infinity,
        ly = Infinity
      for (let i = 0; i < r.length; i += 2) {
        const s = worldToScreen(r[i], r[i + 1], t)
        const x = C.x + (s.x - C.x) * o.sc,
          y = C.y + (s.y - C.y) * o.sc
        if (Math.abs(x - lx) + Math.abs(y - ly) < 1.6) continue
        out.push(x, y)
        lx = x
        ly = y
        if (y < topY) topY = y
      }
      if (out.length >= 6) rings.push(out)
    }
    if (!rings.length) return null
    let area = 0
    for (const r of rings) area += Math.abs(ringArea(r))
    const path = new Path2D()
    for (const r of rings) smoothRing(path, r)
    const light = !!spec?.light
    const lift = o.lift
    if (spec?.ink) {
      // 水墨: a pigment wash bleeding outward in three soft layers + a dry rim
      const wash = mix(col, INK, 0.45)
      for (let pass = 2; pass >= 0; pass--) {
        const p2 = pass ? new Path2D() : path
        if (pass) for (const r of rings) smoothRing(p2, grow(r, pass * 3.5))
        ctx.fillStyle = rgba(wash, (pass ? 0.045 : 0.09) * o.a * o.fillK * (1 + lift))
        ctx.fill(p2, 'evenodd')
      }
      ctx.strokeStyle = rgba(mix(col, INK, 0.6), 0.55 * o.a)
      ctx.lineWidth = 1.2 + lift
      ctx.setLineDash([14, 3, 6, 2])
      reveal(ctx, o, path, rings)
      ctx.setLineDash([])
    } else {
      // a cell membrane: clear in the middle, denser toward the wall
      let ext = 0
      for (const r of rings)
        for (let i = 0; i < r.length; i += 2)
          ext = Math.max(ext, Math.hypot(r[i] - C.x, r[i + 1] - C.y))
      const g = ctx.createRadialGradient(C.x, C.y, ext * 0.1, C.x, C.y, Math.max(1, ext))
      const base = light ? 0.07 : 0.08
      g.addColorStop(0, rgba(col, base * 0.55 * o.a * o.fillK))
      g.addColorStop(0.75, rgba(col, base * 1.1 * o.a * o.fillK * (1 + lift)))
      g.addColorStop(1, rgba(col, base * 2.2 * o.a * o.fillK * (1 + lift)))
      ctx.fillStyle = g
      ctx.fill(path, 'evenodd')
      ctx.strokeStyle = rgba(col, (light ? 0.1 : 0.14) * (1 + lift) * o.a)
      ctx.lineWidth = 9 + 6 * lift
      reveal(ctx, o, path, rings)
      ctx.strokeStyle = rgba(light ? mix(col, [0, 0, 0], 0.18) : col, (0.8 + 0.2 * lift) * o.a)
      ctx.lineWidth = 1.6 + 1.1 * lift
      reveal(ctx, o, path, rings)
    }
    return { rings, area, box: [sx0, sy0, sx1, sy1], topX: C.x, topY }
  }

  _label(ctx, L, spec, placed) {
    ctx.save()
    ctx.font = spec?.labelFont || '700 11.5px system-ui, sans-serif'
    const tw = ctx.measureText(L.text).width
    const pw = tw + 26,
      ph = 22
    let x = Math.round(L.x - pw / 2)
    const y = Math.round(L.y - ph - 8)
    // never under the open strip: step out to its right edge
    const av = spec?.avoid
    if (av && x < av[2] + 6 && x + pw > av[0] - 6 && y < av[3] + 6 && y + ph > av[1] - 6)
      x = Math.round(av[2] + 10)
    const box = [x, y, x + pw, y + ph]
    if (L.lift < 0.5)
      for (const q of placed)
        if (box[0] < q[2] + 4 && box[2] > q[0] - 4 && box[1] < q[3] + 2 && box[3] > q[1] - 2) {
          ctx.restore()
          return null
        }
    ctx.globalAlpha = L.a
    ctx.beginPath()
    if (ctx.roundRect) ctx.roundRect(x, y, pw, ph, ph / 2)
    else ctx.rect(x, y, pw, ph)
    ctx.fillStyle = spec.labelBg
    ctx.shadowColor = 'rgba(0,0,0,0.18)'
    ctx.shadowBlur = 8
    ctx.shadowOffsetY = 2
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.lineWidth = 1.2 + L.lift
    ctx.strokeStyle = rgba(L.col, 0.85)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x + 11, y + ph / 2, 3.5, 0, Math.PI * 2)
    ctx.fillStyle = rgba(L.col, 1)
    ctx.fill()
    ctx.fillStyle = spec.labelFg
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(L.text, x + 19, y + ph / 2 + 0.5)
    ctx.restore()
    return box
  }
}

/** A closed curve through the midpoints of a flat ring (smooth corners). */
function smoothRing(path, r) {
  const n = r.length / 2
  const mx = (i) => (r[(i % n) * 2] + r[((i + 1) % n) * 2]) / 2
  const my = (i) => (r[(i % n) * 2 + 1] + r[((i + 1) % n) * 2 + 1]) / 2
  path.moveTo(mx(0), my(0))
  for (let i = 1; i <= n; i++)
    path.quadraticCurveTo(r[(i % n) * 2], r[(i % n) * 2 + 1], mx(i), my(i))
  path.closePath()
}

/** The ring pushed outward by d screen px (orientation-aware normals). */
function grow(r, d) {
  const n = r.length / 2
  const sign = ringArea(r) > 0 ? -1 : 1
  const out = new Array(r.length)
  for (let i = 0; i < n; i++) {
    const a = ((i - 1 + n) % n) * 2,
      b = ((i + 1) % n) * 2
    const dx = r[b] - r[a],
      dy = r[b + 1] - r[a + 1]
    const L = Math.hypot(dx, dy) || 1
    out[i * 2] = r[i * 2] + (-dy / L) * sign * d
    out[i * 2 + 1] = r[i * 2 + 1] + (dx / L) * sign * d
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

/** Stroke the rim, drawing itself round while `o.reveal` < 1. */
function reveal(ctx, o, path, rings) {
  if (o.reveal < 1) {
    const len = perimeter(rings)
    const prev = ctx.getLineDash()
    ctx.setLineDash([len * o.reveal, len + 10])
    ctx.stroke(path)
    ctx.setLineDash(prev)
    return
  }
  ctx.stroke(path)
}
