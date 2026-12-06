import { quadtree } from 'd3'
import { routePoints, LINK_SEGMENTS } from '../linkRouting.js'

// CPU picking. A d3.quadtree over node positions handles node hit-tests (rebuilt only when
// positions settle); links use analytic point-to-polyline distance. This avoids a GPU
// readPixels stall on every hover. The routed link polylines (+ their bounding boxes) are
// cached until the next invalidate, so hovering a still graph never re-routes every link
// per mousemove — each move tests a few thousand boxes and only the near curves' segments.
export class Picker {
  constructor() {
    this.tree = null
    this.dirty = true
    this._links = null // links array the cache was built for
    this._linkKey = ''
    this._linkDirty = true
    this._pts = null // Float64Array: (SEG+1) xy samples per link
    this._box = null // Float64Array: minX, minY, maxX, maxY per link
  }

  invalidate() {
    this.dirty = true
    this._linkDirty = true
  }

  _rebuildLinks(links, gs) {
    const n = links.length,
      P = LINK_SEGMENTS + 1
    if (!this._pts || this._pts.length < n * P * 2) {
      this._pts = new Float64Array(Math.ceil(n * 1.3 + 8) * P * 2)
      this._box = new Float64Array(Math.ceil(n * 1.3 + 8) * 4)
    }
    const pts = this._pts,
      box = this._box
    for (let j = 0; j < n; j++) {
      const { points } = routePoints(links[j], gs, LINK_SEGMENTS)
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity
      const o = j * P * 2
      for (let i = 0; i < P; i++) {
        const p = points[Math.min(i, points.length - 1)]
        pts[o + i * 2] = p.x
        pts[o + i * 2 + 1] = p.y
        if (p.x < x0) x0 = p.x
        if (p.x > x1) x1 = p.x
        if (p.y < y0) y0 = p.y
        if (p.y > y1) y1 = p.y
      }
      box[j * 4] = x0
      box[j * 4 + 1] = y0
      box[j * 4 + 2] = x1
      box[j * 4 + 3] = y1
    }
    this._links = links
    this._linkKey = `${gs.linkRoute}|${gs.lineCurvature}|${n}`
    this._linkDirty = false
  }

  _rebuild(nodes) {
    this.tree = quadtree()
      .x((d) => d.x)
      .y((d) => d.y)
      .addAll(nodes)
    this.dirty = false
  }

  // Nearest node within `radius` world units of (wx,wy), else null.
  pickNode(wx, wy, nodes, radius) {
    if (!nodes.length) return null
    if (this.dirty || !this.tree) this._rebuild(nodes)
    const found = this.tree.find(wx, wy, radius)
    return found || null
  }

  // Nearest link whose curve passes within `tol` world units of (wx,wy), else null.
  pickLink(wx, wy, links, gs, tol = 7) {
    if (!links.length) return null
    if (
      this._linkDirty ||
      this._links !== links ||
      this._linkKey !== `${gs.linkRoute}|${gs.lineCurvature}|${links.length}`
    )
      this._rebuildLinks(links, gs)
    const pts = this._pts,
      box = this._box,
      P = LINK_SEGMENTS + 1
    let best = null,
      bestD = tol
    for (let j = 0; j < links.length; j++) {
      const b = j * 4
      if (
        wx < box[b] - bestD ||
        wx > box[b + 2] + bestD ||
        wy < box[b + 1] - bestD ||
        wy > box[b + 3] + bestD
      )
        continue
      const o = j * P * 2
      for (let i = 0; i < P - 1; i++) {
        const k = o + i * 2
        const dist = segDistXY(wx, wy, pts[k], pts[k + 1], pts[k + 2], pts[k + 3])
        if (dist < bestD) {
          bestD = dist
          best = links[j]
        }
      }
    }
    return best
  }
}

function segDistXY(px, py, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay
  const len2 = dx * dx + dy * dy || 1
  let t = ((px - ax) * dx + (py - ay) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  const cx = ax + t * dx,
    cy = ay + t * dy
  return Math.hypot(px - cx, py - cy)
}
