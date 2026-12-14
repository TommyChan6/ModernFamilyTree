// The Fan layout's guides, drawn on the overlay canvas under the names: a
// museum genealogy plate — thin concentric arcs per generation, radial wedge
// dividers, the father's and mother's halves tinted in their own palette
// colours, generation names set along the arc, empty slots where the record
// runs out (a "+" invites adding a parent), pedigree-collapse echoes, the
// hub's gilded double ring and the gallery's faint orbits. Geometry comes
// from graph/fanLayout.ts; everything is projected point by point through
// worldToScreen, so the perspective tilt (and any view stretch) turns the
// arcs into the right ellipses for free.
//
// On entry the plate draws itself on in step with the nodes: each ring's
// arcs open from the axis outward as that generation's people sweep out
// (`intro` mirrors useFanMode's stagger). `draw()` returns true while that
// is still running, so the renderer keeps its frame loop alive — and only
// then (idle = 0 frames).

import { worldToScreen, tiltParams } from './coords.js'
import { drawIcon } from '../../../lib/canvasIcon.js'
import { INK_FONTS } from '../../../lib/inkArt'
import { translate } from '../../../i18n'
import { generationLabel, arcLabelSpot } from '../fanLayout'

const TAU = Math.PI * 2

/** '#rrggbb' | 'rgb(a)(…)' → [r, g, b] (null when unreadable). */
function parseRgb(c) {
  if (!c) return null
  const s = String(c).trim()
  let m = /^#([0-9a-f]{6})$/i.exec(s)
  if (m) {
    const v = parseInt(m[1], 16)
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  }
  m = /^#([0-9a-f]{3})$/i.exec(s)
  if (m) return m[1].split('').map((h) => parseInt(h + h, 16))
  m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s)
  if (m) return [+m[1], +m[2], +m[3]]
  m = /^\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*$/.exec(s)
  if (m) return [+m[1], +m[2], +m[3]]
  return null
}
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a))})`
const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

/** A generation's caption in the active language. */
export function fanRingLabel(gen, desc) {
  const { key, n } = generationLabel(gen, desc)
  return translate(`graph.fan.gen.${key}`, { n })
}

export class FanGuidesDrawer {
  constructor() {
    this._palKey = ''
    this._pal = null
    this._obs = null
    this._spots = new Map()
  }

  // Colours from the theme's tokens (read once per theme / accent change).
  _palette(look) {
    const key = `${look.theme}|${look.ink}|${look.light}|${look.accent}`
    if (key === this._palKey && this._pal) return this._pal
    let cs = null
    try {
      cs = getComputedStyle(document.documentElement)
    } catch {
      /* tests: no DOM */
    }
    const v = (name) => (cs ? cs.getPropertyValue(name).trim() : '')
    const moon = look.ink === 'moon'
    const ink = !!look.ink
    const medieval = look.theme === 'medieval'
    const line =
      (moon && [228, 220, 203]) ||
      parseRgb(v('--t1')) ||
      (look.light ? [43, 18, 16] : [248, 234, 220])
    const text = (moon && [200, 190, 170]) || parseRgb(v('--t3')) || line
    const accent = parseRgb(look.accent) || parseRgb(v('--accent-rgb')) || [168, 50, 33]
    const gold = medieval
      ? parseRgb(v('--med-gold')) || [176, 141, 58]
      : ink
        ? moon
          ? [212, 96, 79]
          : [179, 53, 42]
        : accent
    const second = parseRgb(v('--brand-2')) || accent
    this._pal = {
      line,
      text,
      gold,
      second,
      // how strong the guides read on this ground
      lineA: ink ? 0.3 : medieval ? 0.34 : look.light ? 0.2 : 0.17,
      tintA: ink ? 0.06 : look.light ? 0.075 : 0.09,
      font: ink
        ? `14px ${INK_FONTS.kai}`
        : medieval
          ? `600 11px "Codex Caps", "Cinzel", serif`
          : `650 10px system-ui, sans-serif`,
      upper: !ink,
      track: ink ? 1.5 : 1.8,
      ink,
      medieval,
      halo: ink
        ? moon
          ? 'rgba(15,17,23,0.8)'
          : 'rgba(240,232,214,0.92)'
        : look.light
          ? 'rgba(255,255,255,0.85)'
          : 'rgba(10,12,18,0.7)'
    }
    this._palKey = key
    return this._pal
  }

  /**
   * fan: { x, y (the hub, world), res (FanResult), intro, look, colorOf(id),
   *        nameOf(id), hover (slot | null), readOnly, hubRadius (world),
   *        reduced }
   * Returns true while the draw-on is still animating.
   */
  draw(g, fan, t, W, H) {
    if (!fan?.res) return false
    const res = fan.res
    const pal = this._palette(fan.look)
    const now = performance.now()
    const tilted = !!tiltParams(t)
    const cx = fan.x,
      cy = fan.y
    const P = (a, r) => worldToScreen(cx + Math.cos(a) * r, cy + Math.sin(a) * r, t)
    const k = t.k || 1

    // ── draw-on progress per generation (mirrors useFanMode's stagger) ──────
    const intro = fan.intro
    let busy = false
    const sweepOf = (rank) => {
      if (!intro || fan.reduced) return 1
      const delay =
        intro.hi > intro.lo ? ((rank - intro.lo) / (intro.hi - intro.lo)) * intro.stagger : 0
      const local = (now - intro.start - delay) / intro.duration
      if (local < 1.05) busy = true
      const u = (local - intro.split * 0.55) / (1 - intro.split * 0.55)
      return easeOut(u)
    }

    // Screen-space circle point count for an arc of `da` radians at radius r.
    const segs = (r, da) => Math.max(6, Math.min(160, Math.ceil((r * k * Math.abs(da)) / 7)))
    const arcPath = (r, a0, a1, move = true) => {
      const n = segs(r, a1 - a0)
      for (let i = 0; i <= n; i++) {
        const p = P(a0 + ((a1 - a0) * i) / n, r)
        if (i === 0 && move) g.moveTo(p.x, p.y)
        else g.lineTo(p.x, p.y)
      }
    }
    // Is a world radius band around the hub anywhere near the viewport?
    const hub = worldToScreen(cx, cy, t)
    const visibleBand = (r) => {
      if (tilted) return true
      const R = r * k * Math.max(t.sx ?? 1, t.sy ?? 1)
      const dx = Math.max(0, Math.abs(hub.x - W / 2) - W / 2)
      const dy = Math.max(0, Math.abs(hub.y - H / 2) - H / 2)
      const near = Math.hypot(dx, dy)
      const far = Math.hypot(Math.abs(hub.x - W / 2) + W / 2, Math.abs(hub.y - H / 2) + H / 2)
      return R + 40 >= near && R - 40 <= far
    }

    g.save()
    g.lineCap = 'round'
    g.lineJoin = 'round'

    const sides = [
      { desc: false, axis: res.axis, span: res.span },
      res.descendants && res.descSpan > 0
        ? { desc: true, axis: res.descAxis, span: res.descSpan }
        : null
    ].filter(Boolean)
    const ringsOf = (desc) => res.rings.filter((r) => r.desc === desc)

    // ── 1. tints: each parent's whole sector washed in their own colour ─────
    for (const side of sides) {
      const rings = ringsOf(side.desc)
      if (!rings.length) continue
      const rIn = rings[0].r0
      const rOut = rings[rings.length - 1].r1
      for (const s of res.slots) {
        if (s.gen !== 1 || s.desc !== side.desc || !s.id) continue
        const u = sweepOf(1)
        if (u <= 0) continue
        const col = parseRgb(fan.colorOf(s.id)) || pal.gold
        const mid = side.axis
        // the wedge opens from the axis with the sweep
        const a0 = mid + (s.a0 - mid) * u
        const a1 = mid + (s.a1 - mid) * u
        g.beginPath()
        arcPath(rIn, a0, a1)
        arcPath(rOut, a1, a0, false)
        g.closePath()
        if (!tilted) {
          const grad = g.createRadialGradient(hub.x, hub.y, rIn * k, hub.x, hub.y, rOut * k)
          grad.addColorStop(0, rgba(col, pal.tintA * (side.desc ? 0.7 : 1.15)))
          grad.addColorStop(1, rgba(col, pal.tintA * 0.25))
          g.fillStyle = grad
        } else g.fillStyle = rgba(col, pal.tintA * 0.7)
        g.fill()
      }
    }

    // ── 2. concentric arcs + radial dividers, ring by ring ──────────────────
    for (const side of sides) {
      const rings = ringsOf(side.desc)
      rings.forEach((ring, i) => {
        if (!visibleBand(ring.r1)) return
        const u = sweepOf(ring.gen)
        if (u <= 0) return
        const half = (side.span / 2) * u
        const last = i === rings.length - 1
        // the band's inner edge (and the outer edge on the last ring)
        g.strokeStyle = rgba(pal.line, pal.lineA * (i === 0 ? 1.25 : 1))
        g.lineWidth = pal.ink ? 1.3 : 1
        g.beginPath()
        arcPath(ring.r0, side.axis - half, side.axis + half)
        if (last) arcPath(ring.r1, side.axis - half, side.axis + half)
        g.stroke()
        if (pal.ink) {
          // 水墨: a second, drier pass slightly inside — the brush's 飞白.
          g.strokeStyle = rgba(pal.line, pal.lineA * 0.35)
          g.lineWidth = 2.6
          g.beginPath()
          arcPath(ring.r0 - 2.5 / k, side.axis - half * 0.96, side.axis + half * 0.9)
          g.stroke()
        }
        // dividers: one per slot boundary on this ring (dense rings thin out)
        const slots = res.slots.filter((s) => s.gen === ring.gen && s.desc === side.desc)
        const minPx = 2.5
        g.strokeStyle = rgba(pal.line, pal.lineA * 0.75)
        g.lineWidth = 1
        g.beginPath()
        const edges = new Set()
        for (const s of slots) {
          edges.add(s.a0)
          edges.add(s.a1)
        }
        let prevA = -Infinity
        const sorted = [...edges].sort((a, b) => a - b)
        for (const a of sorted) {
          if ((a - prevA) * ring.r1 * k < minPx && a !== sorted[sorted.length - 1]) continue
          prevA = a
          const aa = side.axis + (a - side.axis) * u
          const p0 = P(aa, ring.r0)
          const p1 = P(aa, ring.r1)
          g.moveTo(p0.x, p0.y)
          g.lineTo(p1.x, p1.y)
        }
        g.stroke()
        // adoptive slots: a dashed thread along the inner edge, second colour
        g.setLineDash([3, 4])
        g.strokeStyle = rgba(pal.second, 0.7)
        g.lineWidth = 1.6
        for (const s of slots) {
          if (!s.adoptive) continue
          const a0 = side.axis + (s.a0 - side.axis) * u
          const a1 = side.axis + (s.a1 - side.axis) * u
          const pad = (a1 - a0) * 0.12
          g.beginPath()
          arcPath(ring.r0 + 5 / k, a0 + pad, a1 - pad)
          g.stroke()
        }
        g.setLineDash([])
      })
    }

    // ── 3. empty slots + pedigree-collapse echoes ───────────────────────────
    const markR = (fan.hubRadius || 22) * 0.62
    const hover = fan.hover
    for (const side of sides) {
      for (const ring of ringsOf(side.desc)) {
        const u = sweepOf(ring.gen)
        if (u < 0.6) continue
        const alpha = (u - 0.6) / 0.4
        const slots = res.slots.filter((s) => s.gen === ring.gen && s.desc === side.desc && !s.id)
        if (!slots.length) continue
        // skip markers once they'd overlap on screen
        const px = markR * k * 2
        let lastA = -Infinity
        for (const s of slots) {
          const mid = (s.a0 + s.a1) / 2
          if ((mid - lastA) * ring.r * k < px * 0.9) continue
          lastA = mid
          const c = P(mid, ring.r)
          if (c.x < -40 || c.y < -40 || c.x > W + 40 || c.y > H + 40) continue
          const sc = (c.s ?? 1) * k
          const rr = markR * sc
          const hot = hover && hover === s
          g.globalAlpha = alpha * (hot ? 1 : 0.85)
          g.beginPath()
          g.arc(c.x, c.y, rr, 0, TAU)
          if (s.ghostOf) {
            g.setLineDash([2, 3])
            g.strokeStyle = rgba(pal.gold, 0.8)
            g.lineWidth = 1.3
            g.stroke()
            g.setLineDash([])
            if (rr > 5)
              drawIcon(g, 'repeat', c.x, c.y, Math.min(16, rr * 1.1), {
                color: rgba(pal.gold, 0.9),
                lineWidth: 2
              })
          } else {
            g.setLineDash([3, 3])
            g.fillStyle = hot ? rgba(pal.gold, 0.16) : 'rgba(0,0,0,0)'
            if (hot) g.fill()
            g.strokeStyle = rgba(hot ? pal.gold : pal.line, hot ? 0.9 : pal.lineA * 1.6)
            g.lineWidth = hot ? 1.6 : 1.1
            g.stroke()
            g.setLineDash([])
            if (rr > 6 && (hot || !fan.readOnly)) {
              drawIcon(
                g,
                fan.readOnly ? 'circle-help' : 'plus',
                c.x,
                c.y,
                Math.min(14, rr * 0.95),
                {
                  color: rgba(hot ? pal.gold : pal.line, hot ? 1 : pal.lineA * 2.2),
                  lineWidth: 2
                }
              )
            }
          }
        }
        g.globalAlpha = 1
      }
    }
    // An echo's thread back to where the person really stands (on hover).
    if (hover?.ghostOf && fan.posOf) {
      const real = fan.posOf(hover.ghostOf)
      const ring = res.rings.find((r) => r.gen === hover.gen && r.desc === hover.desc)
      if (real && ring) {
        const mid = (hover.a0 + hover.a1) / 2
        const a = P(mid, ring.r)
        const b = worldToScreen(real.x, real.y, t)
        const c = worldToScreen(cx + (real.x - cx) * 0.4, cy + (real.y - cy) * 0.4, t)
        g.setLineDash([2, 4])
        g.strokeStyle = rgba(pal.gold, 0.85)
        g.lineWidth = 1.4
        g.beginPath()
        g.moveTo(a.x, a.y)
        g.quadraticCurveTo(c.x, c.y, b.x, b.y)
        g.stroke()
        g.setLineDash([])
      }
    }

    // The hovered slot says what a click does ("Add a parent for Ada").
    if (hover && fan.hoverText) {
      const ring = res.rings.find((r) => r.gen === hover.gen && r.desc === hover.desc)
      if (ring) {
        const c = P((hover.a0 + hover.a1) / 2, ring.r)
        const rr = markR * (c.s ?? 1) * k
        g.font = pal.ink ? `13px ${INK_FONTS.kai}` : `600 11.5px system-ui, sans-serif`
        const w = g.measureText(fan.hoverText).width + 18
        const x = Math.min(Math.max(c.x - w / 2, 6), W - w - 6)
        const y = c.y - rr - 30
        g.beginPath()
        if (g.roundRect) g.roundRect(x, y, w, 22, 11)
        else g.rect(x, y, w, 22)
        g.fillStyle = pal.halo
        g.fill()
        g.strokeStyle = rgba(pal.gold, 0.6)
        g.lineWidth = 1
        g.stroke()
        g.fillStyle = rgba(pal.line, 0.95)
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(fan.hoverText, x + w / 2, y + 11.5)
      }
    }

    // ── 4. generation names along the arc, never over anyone's name ────────
    // Each caption takes the largest stretch of its circle free of node discs
    // and their name boxes (arcLabelSpot): first along the band's outer edge,
    // then its inner edge, then just outside the side's last ring.
    g.font = pal.font
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    const boxes = this._obstacles(fan)
    const fontPx = parseFloat(/([\d.]+)px/.exec(pal.font)?.[1]) || 11
    const thick = (fontPx * 1.6) / k
    for (const side of sides) {
      const rings = ringsOf(side.desc)
      if (!rings.length) continue
      const lo = side.axis - side.span / 2
      const hi = side.axis + side.span / 2
      const start = side.desc ? hi : lo
      const sideOuter = rings[rings.length - 1].r1
      rings.forEach((ring, i) => {
        const u = sweepOf(ring.gen)
        if (u < 0.5) return
        const slotsN = res.slots.filter((s) => s.gen === ring.gen && s.desc === side.desc).length
        const caption = fanRingLabel(ring.gen, side.desc)
        const label = `${pal.upper ? caption.toUpperCase() : caption} · ${ring.count}/${slotsN}`
        const primary = i < rings.length - 1 ? ring.r1 : ring.r1 - (ring.r1 - ring.r) * 0.35
        if (primary * k < 40) return
        const textW = (g.measureText(label).width + pal.track * label.length + 28) / k
        const key = `${side.desc ? 'd' : 'a'}${ring.gen}|${label}|${Math.round(Math.log(k) * 40)}|${boxes.sig}`
        let spot = this._spots.get(key)
        if (!spot) {
          spot = { r: sideOuter + thick * 0.9, a: null }
          for (const r of [primary, ring.r0 + thick * 0.6, sideOuter + thick * 0.9]) {
            const hit = arcLabelSpot(boxes.list, cx, cy, r, lo, hi, textW, thick)
            if (hit) {
              spot = { r, a: hit.a }
              break
            }
          }
          if (this._spots.size > 400) this._spots.clear()
          this._spots.set(key, spot)
        }
        const alpha = ((u - 0.5) / 0.5) * 0.9
        if (spot.a == null) {
          // nowhere free: run it from the fan's end, just outside the rings
          this._arcText(g, label, P, spot.r, start, side.desc ? -1 : 1, k, pal, alpha, W, H)
        } else {
          this._arcText(g, label, P, spot.r, spot.a, 1, k, pal, alpha, W, H, true)
        }
      })
    }

    // ── 5. the gallery: faint orbits + its caption ──────────────────────────
    if (res.gallery && res.others.length) {
      const u = sweepOf(intro ? intro.hi : 0)
      if (u > 0) {
        g.setLineDash([1.5, 7])
        g.strokeStyle = rgba(pal.line, pal.lineA * 0.55 * u)
        g.lineWidth = 1
        // only the occupied stretch of each orbit (they pack from the top)
        const rs = res.gallery.rings
        const sp = res.gallery.spans || []
        const last = rs.length - 1
        rs.forEach((r, i) => {
          if (rs.length > 6 && i !== 0 && i !== last) return
          if (!visibleBand(r)) return
          const h = sp[i] ?? Math.PI
          g.beginPath()
          arcPath(r, res.axis - h, res.axis + h)
          g.stroke()
        })
        g.setLineDash([])
        // the caption rides above the outermost orbit, at the top
        const text = translate('graph.fan.gallery', { n: res.others.length })
        const cap = pal.upper ? text.toUpperCase() : text
        this._arcText(
          g,
          cap,
          P,
          res.gallery.r1 + (fan.galleryRadius || 14) * 1.6 + 10 / k,
          res.axis,
          1,
          k,
          pal,
          0.75 * u,
          W,
          H,
          true
        )
      }
    }

    // ── 6. the hub: a gilded double ring around whoever holds the fan ───────
    const hr = (fan.hubRadius || 22) * (fan.hubScale || 1)
    const hs = (hub.s ?? 1) * k
    g.strokeStyle = rgba(pal.gold, 0.9)
    g.lineWidth = 1.8
    g.beginPath()
    g.arc(hub.x, hub.y - (fan.hubLift || 0) * hs, hr * 1.22 * hs, 0, TAU)
    g.stroke()
    g.strokeStyle = rgba(pal.gold, 0.4)
    g.lineWidth = 1
    g.beginPath()
    g.arc(hub.x, hub.y - (fan.hubLift || 0) * hs, hr * 1.42 * hs, 0, TAU)
    g.stroke()

    g.restore()
    return busy
  }

  /**
   * Set `text` along the circle of world radius r round the hub. `dir` = +1
   * runs the caption from angle `a0` toward increasing angles, −1 toward
   * decreasing ones (`centered` centres it on a0). Letters are placed one by
   * one at their projected spot, turned to the projected tangent, so the
   * caption curves with the arc — tilted or not — and it always reads left to
   * right / bottom to top, never upside down.
   */
  /** Node discs + name boxes of everyone in the fan (world units), cached
   *  while nobody moves; `sig` changes when anyone does. */
  _obstacles(fan) {
    const res = fan.res
    const R = fan.hubRadius || 22
    let sig = 0
    const ids = Object.keys(res.genOf)
    const pts = []
    // While the fan unfolds, judge by where everyone is going, not where
    // they are mid-flight (the captions would chase them).
    const hubT = fan.intro ? res.targets[fan.hubId] : null
    for (const id of ids) {
      const tg = hubT && res.targets[id]
      const n = tg ? { x: tg.x - hubT.x + fan.x, y: tg.y - hubT.y + fan.y } : fan.posOf(id)
      if (!n) continue
      pts.push([id, n.x, n.y])
      sig = (sig * 31 + Math.round(n.x * 2) * 7 + Math.round(n.y * 2)) % 2147483647
    }
    const fs = (fan.labelSize || 11) * (fan.look?.ink ? 1.3 : 1)
    sig = `${sig}:${fs}:${fan.showLabels ? 1 : 0}`
    if (this._obs && this._obs.res === res && this._obs.sig === sig) return this._obs
    const list = []
    for (const [id, x, y] of pts) {
      const rr = R * (id === fan.hubId ? (fan.hubScale || 1) * 1.45 : 1.12)
      list.push({ minX: x - rr, minY: y - rr, maxX: x + rr, maxY: y + rr })
      if (!fan.showLabels) continue
      const name = fan.nameOf ? fan.nameOf(id) || '' : ''
      const w = Math.max(R * 2, name.length * fs * 0.56 + 6)
      const top = y + rr - 2
      list.push({ minX: x - w / 2, minY: top, maxX: x + w / 2, maxY: top + 13 + fs * 1.3 })
    }
    if (!this._obs || this._obs.res !== res) this._spots = new Map()
    this._obs = { res, sig, list }
    return this._obs
  }

  _arcText(g, text, P, r, a0, dir, k, pal, alpha, W, H, centered = false) {
    if (alpha <= 0 || r <= 0) return
    const chars = [...text]
    const widths = chars.map((ch) => g.measureText(ch).width + pal.track)
    const total = widths.reduce((s, w) => s + w, 0)
    const toRad = 1 / (r * k)
    const pad = 14 * toRad
    let lo, hi
    if (centered) {
      lo = a0 - (total * toRad) / 2
      hi = a0 + (total * toRad) / 2
    } else if (dir > 0) {
      lo = a0 + pad
      hi = lo + total * toRad
    } else {
      hi = a0 - pad
      lo = hi - total * toRad
    }
    const eps = 0.002
    const pm = P((lo + hi) / 2, r)
    const pq = P((lo + hi) / 2 + eps, r)
    const rot0 = Math.atan2(pq.y - pm.y, pq.x - pm.x)
    const forward = rot0 >= -Math.PI / 2 - 0.05 && rot0 <= Math.PI / 2 + 0.05
    const step = forward ? 1 : -1
    let a = forward ? lo : hi
    g.save()
    g.globalAlpha = Math.min(1, alpha)
    g.lineWidth = 3
    g.strokeStyle = pal.halo
    g.fillStyle = rgba(pal.text, 0.95)
    const base = g.getTransform()
    for (let i = 0; i < chars.length; i++) {
      const w = widths[i] * toRad
      const mid = a + (step * w) / 2
      a += step * w
      const p = P(mid, r)
      if (p.x < -30 || p.y < -30 || p.x > W + 30 || p.y > H + 30) continue
      const q = P(mid + step * eps, r)
      g.setTransform(base)
      g.translate(p.x, p.y)
      g.rotate(Math.atan2(q.y - p.y, q.x - p.x))
      g.strokeText(chars[i], 0, 0)
      g.fillText(chars[i], 0, 0)
    }
    g.restore()
  }
}
