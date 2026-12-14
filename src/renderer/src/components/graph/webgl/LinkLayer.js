import * as THREE from 'three'
import { createLinkMaterial, BRUSH_HEADROOM } from './LinkMaterial.js'
import { routePoints, LINK_SEGMENTS, linkSegments } from '../linkRouting.js'
import { trimEnds, resampleRange } from '../linkEnds.js'
import { capGeom, bodyExtent, BODY_SHADER_ID, CAP_SHADER_ID } from '../lineLooks'

// Tessellation segments of an ordinary link (enough for the rounded trident/elbow
// fillets). A hand-shaped link (break points, linkPath.ts) gets more — the layout
// below is VARIABLE per link: link j owns vertices [off[j], off[j + 1]), i.e.
// (seg[j] + 1) × 2 ribbon verts, and seg[j] × 6 indices.
const SEG = LINK_SEGMENTS
const VPL = (SEG + 1) * 2 // vertices of an ordinary link (ribbon: 2 per sample point)
const IPL = SEG * 6 // indices of an ordinary link

// World-unit breathing room between a styled line end and its node's rim.
const END_GAP = 1.5
const NO_CAP = { len: 0, half: 0, bodyEnd: 0 }

// Every link is ONE ribbon: its start, its main line and its end (lineLooks.ts) are
// all cut out of it by the fragment shader, so the ends share the line's colour and
// opacity and bend with the curve.
export class LinkLayer {
  constructor() {
    this.capV = 0 // allocated vertices
    this.capI = 0 // allocated indices
    this.count = 0
    // Variable layout (see SEG above): per-link segment count + vertex offset.
    this._seg = new Int32Array(0)
    this._off = new Int32Array(1)
    // Set when the layout changed (a link gained / lost break points): every
    // vertex moved, so the caller must rewrite ALL styles (takeRelaid), and the
    // geometry too if the change was noticed by updateStyles (needsGeometry).
    this.relaid = false
    this.needsGeometry = false
    this.material = createLinkMaterial()
    this.mesh = new THREE.Mesh()
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this._a = {}
    // 水墨 brush mode (set by the renderer): every line is a brush stroke, laid out
    // wider than the visible stroke so the fragment shader can taper / swell it.
    this.brush = false
    // Per-link scratch (allocation-free per frame), one set per segment count:
    // the routed samples in draw space, the same curve cut at the node rims, and
    // the routed samples themselves.
    this._scr = new Map()
    this._allocate(16 * VPL, 16 * IPL) // geometry/attributes always exist (empty tree, first frame)
  }

  get object3d() {
    return this.mesh
  }

  _scratch(seg) {
    let s = this._scr.get(seg)
    if (!s) {
      const mk = () => Array.from({ length: seg + 1 }, () => ({ x: 0, y: 0 }))
      s = { sp: mk(), rp: mk(), rt: mk() }
      this._scr.set(seg, s)
    }
    return s
  }

  _allocate(capV, capI) {
    this.mesh.geometry?.dispose()
    const g = new THREE.BufferGeometry()
    const mk = (name, size, Arr = Float32Array) => {
      const arr = new Arr(capV * size)
      const a = new THREE.BufferAttribute(arr, size)
      a.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute(name, a)
      this._a[name] = a
      return arr
    }
    this.position = mk('position', 3)
    this.color = mk('aColor', 3)
    this.arc = mk('aArc', 1)
    this.dash = mk('aDash', 2)
    this.opacity = mk('aOpacity', 1)
    this.flow = mk('aFlow', 1)
    this.len = mk('aLen', 1)
    this.meta = mk('aMeta', 2)
    this.fx = mk('aFx', 3) // (effect id, core fraction, padded half-width)
    // Line look (lineLooks.ts): each end = (cap id, length, half-width, where the
    // main line stops); the body = (body id, line half-width, 1 = style reversed).
    this.capS = mk('aCapS', 4)
    this.capE = mk('aCapE', 4)
    this.body = mk('aBody', 3)
    // Static across-ribbon coordinate: even verts are the left rim (+1), odd the right
    // (-1). Every link starts on an even vertex, so this holds for any layout.
    const side = mk('aSide', 1)
    for (let v = 0; v < capV; v++) side[v] = v & 1 ? -1 : 1
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(capI), 1))
    this.mesh.geometry = g
    this.mesh.material = this.material
    this.geometry = g
    this.geometry.setDrawRange(0, 0)
    this.capV = capV
    this.capI = capI
  }

  // Lay the links out (offsets + index buffer), growing the buffers if needed.
  _layout(links) {
    const n = links.length
    if (this._seg.length < n) {
      this._seg = new Int32Array(Math.ceil(n * 1.3) + 8)
      this._off = new Int32Array(this._seg.length + 1)
    }
    let v = 0,
      ni = 0
    for (let j = 0; j < n; j++) {
      const seg = linkSegments(links[j])
      this._seg[j] = seg
      this._off[j] = v
      v += (seg + 1) * 2
      ni += seg * 6
    }
    this._off[n] = v
    if (v > this.capV || ni > this.capI)
      this._allocate(
        Math.max(Math.ceil(v * 1.3), 16 * VPL),
        Math.max(Math.ceil(ni * 1.3), 16 * IPL)
      )
    const index = this.geometry.index.array
    let o = 0
    for (let j = 0; j < n; j++) {
      const base = this._off[j]
      for (let s = 0, S = this._seg[j]; s < S; s++, o += 6) {
        const a = base + s * 2
        index[o] = a
        index[o + 1] = a + 1
        index[o + 2] = a + 2
        index[o + 3] = a + 2
        index[o + 4] = a + 1
        index[o + 5] = a + 3
      }
    }
    this.geometry.index.needsUpdate = true
    this.geometry.setDrawRange(0, ni)
    this.count = n
    this.relaid = true
  }

  // Does the uploaded layout still match these links (same count, same segments)?
  _stale(links) {
    if (links.length !== this.count) return true
    const seg = this._seg
    for (let j = 0; j < links.length; j++) if (linkSegments(links[j]) !== seg[j]) return true
    return false
  }

  /** The layout changed since the last call: the caller rewrites every style. */
  takeRelaid() {
    const r = this.relaid
    this.relaid = false
    return r
  }

  setLinks(links) {
    this._layout(links)
  }

  // Per-frame: recompute ribbon vertex positions + arc length from current node positions.
  // `visual(d)` returns { width, body?, startCap?, endCap?, capSize?, sourceR?, targetR?,
  // fx?, fxPad? } (already tweened; body/caps are lineLooks ids, resolved — no 'auto').
  // `sx`/`sy` are the view stretch (default 1): the centreline is stretched with the
  // layout while the ribbon half-width stays uniform, so strokes never fatten by angle.
  //
  // A styled end is cut at its node's rim (linkEnds.js), so the cap sits where the
  // curve leaves the node; a plain end keeps running to the node's centre underneath.
  //
  // `only` (optional): indices of the links to rewrite — the rest keep what is
  // uploaded, and only their vertex ranges go to the GPU (a hovered bond swelling
  // must not re-tessellate thousands of others).
  updateGeometry(links, gs, visual, sx = 1, sy = 1, only = null) {
    if (!this._a.position || !links.length) return // nothing allocated / no links yet
    // A link gained / lost break points since the layout was built: re-lay
    // everything (the caller rewrites all styles — takeRelaid).
    if (this._stale(links)) {
      this._layout(links)
      only = null
    }
    this.needsGeometry = false
    const nodeR = gs.nodeRadius || 22
    const count = only ? only.length : links.length
    for (let q = 0; q < count; q++) {
      const j = only ? only[q] : q
      const d = links[j]
      const vis = visual(d, j)
      const SEG = this._seg[j]
      const scr = this._scratch(SEG)
      const sp = scr.sp
      const { points } = routePoints(d, gs, SEG, scr.rt)
      for (let i = 0; i <= SEG; i++) {
        sp[i].x = points[i].x * sx
        sp[i].y = points[i].y * sy
      }
      const lw = vis.width / 2
      const body = this.brush ? 'brush' : vis.body || 'solid'
      let sCap = vis.startCap || 'none',
        eCap = vis.endCap || 'none'
      let gS = sCap === 'none' ? NO_CAP : capGeom(sCap, vis.capSize || 0, lw)
      let gE = eCap === 'none' ? NO_CAP : capGeom(eCap, vis.capSize || 0, lw)
      let pts = sp
      if (gS.len > 0 || gE.len > 0) {
        const r0 = gS.len > 0 ? (vis.sourceR > 0 ? vis.sourceR : nodeR) + END_GAP : 0
        const r1 = gE.len > 0 ? (vis.targetR > 0 ? vis.targetR : nodeR) + END_GAP : 0
        const span = trimEnds(sp, r0, r1)
        if (span && span.len > gS.len + gE.len + 2) {
          pts = resampleRange(sp, span.s0, span.s1, scr.rp)
        } else {
          // No room between the two rims for the ends: a plain line.
          sCap = eCap = 'none'
          gS = gE = NO_CAP
        }
      }
      if (gS.len <= 0) sCap = 'none'
      if (gE.len <= 0) eCap = 'none'

      // Headroom around the visible line: the widest of the body (glow, double rails,
      // brush swell, a line effect's sparks) and the two ends, plus an AA rim.
      const extent = vis.fx ? lw * (vis.fxPad || 1) : bodyExtent(body, lw, BRUSH_HEADROOM)
      const halfW = Math.max(extent, gS.half, gE.half, lw) * 1.08 + 0.75
      const base = this._off[j]
      const nv = (SEG + 1) * 2
      let acc = 0
      for (let i = 0; i <= SEG; i++) {
        const px = pts[i].x,
          py = pts[i].y
        const prev = pts[Math.max(0, i - 1)],
          next = pts[Math.min(SEG, i + 1)]
        let tx = next.x - prev.x,
          ty = next.y - prev.y
        const tl = Math.hypot(tx, ty) || 1
        tx /= tl
        ty /= tl
        const nx = -ty,
          ny = tx
        if (i > 0) acc += Math.hypot(px - pts[i - 1].x, py - pts[i - 1].y)
        const li = (base + i * 2) * 3,
          ri = (base + i * 2 + 1) * 3
        this.position[li] = px + nx * halfW
        this.position[li + 1] = py + ny * halfW
        this.position[li + 2] = 0
        this.position[ri] = px - nx * halfW
        this.position[ri + 1] = py - ny * halfW
        this.position[ri + 2] = 0
        this.arc[base + i * 2] = acc
        this.arc[base + i * 2 + 1] = acc
      }
      const sId = CAP_SHADER_ID[sCap] || 0,
        eId = CAP_SHADER_ID[eCap] || 0
      const bId = BODY_SHADER_ID[body] || 1
      const rev = vis.bodyReverse ? 1 : 0
      for (let v = 0; v < nv; v++) {
        const vi = base + v
        this.len[vi] = acc
        this.fx[vi * 3 + 2] = halfW
        const c = vi * 4
        this.capS[c] = sId
        this.capS[c + 1] = gS.len
        this.capS[c + 2] = gS.half
        this.capS[c + 3] = gS.bodyEnd
        this.capE[c] = eId
        this.capE[c + 1] = gE.len
        this.capE[c + 2] = gE.half
        this.capE[c + 3] = gE.bodyEnd
        this.body[vi * 3] = bId
        this.body[vi * 3 + 1] = lw
        this.body[vi * 3 + 2] = rev
      }
    }
    this._flag(['position', 'aArc', 'aLen', 'aFx', 'aCapS', 'aCapE', 'aBody'], only)
  }

  /** Called once per live frame before any update (scopes _flag's bookkeeping). */
  beginFrame() {
    this._fno = (this._fno || 0) + 1
  }

  // Mark attributes for upload: whole buffers, or just the vertex ranges of
  // the links in `only`. aFx is written by both updates, so a buffer already
  // flagged whole this frame stays whole (three clears the ranges on upload).
  _flag(names, only) {
    // Many scattered ranges cost more to merge + upload than one whole buffer.
    if (only && only.length > this.count / 4) only = null
    for (const k of names) {
      const a = this._a[k]
      if (!only) {
        a.clearUpdateRanges()
        a._wholeFrame = this._fno
      } else if (a._wholeFrame !== this._fno) {
        const off = this._off
        for (const j of only)
          a.addUpdateRange(off[j] * a.itemSize, (off[j + 1] - off[j]) * a.itemSize)
      }
      a.needsUpdate = true
    }
  }

  // On style change: per-link colour / opacity / dash pattern (same value on all its verts).
  // `visual(d)` returns { color:[r,g,b], colorEnd?:[r,g,b], opacity, dashLen, dashGap, flow?, fadeTo?,
  // born?, seed? } — born/seed drive the brush write-on + per-stroke texture.
  // (already tweened). `fadeTo` (0..1) ramps opacity along the curve toward the target —
  // the "longing gradient" on one-way likes; `flow` drifts the dashes (see LinkMaterial).
  updateStyles(links, visual, only = null) {
    if (!this._a.aColor || !links.length) return
    if (this._stale(links)) {
      // Shapes changed without a geometry pass first: re-lay, and ask for one.
      this._layout(links)
      this.needsGeometry = true
      only = null
    }
    const count = only ? only.length : links.length
    for (let q = 0; q < count; q++) {
      const j = only ? only[q] : q
      const d = links[j]
      const vis = visual(d, j)
      const col = vis.color
      // Optional child-end colour: the parent-side gradient (parentSides.ts)
      // runs from the line colour at the source to this at the target.
      const ce = vis.colorEnd || col
      const grad = ce[0] !== col[0] || ce[1] !== col[1] || ce[2] !== col[2]
      const op = vis.opacity
      const dl = vis.dashLen || 0,
        gl = vis.dashGap || 0
      const flow = vis.flow || 0
      const fadeTo = vis.fadeTo == null ? 1 : vis.fadeTo
      // Brush write-on birth time (uTime clock; very negative = already written) + seed.
      const born = vis.born == null ? -1e4 : vis.born
      const seed = vis.seed || 0
      const fxId = vis.fx || 0
      const fxCore = 1 / (vis.fxPad || 1)
      const SEG = this._seg[j] // this link's own sample count (break points add more)
      const base = this._off[j]
      const nv = (SEG + 1) * 2
      for (let v = 0; v < nv; v++) {
        const vi = base + v
        // v>>1 = curve sample index (two ribbon verts per sample, source→target).
        const t = v >> 1
        if (grad) {
          const k = t / SEG
          this.color[vi * 3] = col[0] + (ce[0] - col[0]) * k
          this.color[vi * 3 + 1] = col[1] + (ce[1] - col[1]) * k
          this.color[vi * 3 + 2] = col[2] + (ce[2] - col[2]) * k
        } else {
          this.color[vi * 3] = col[0]
          this.color[vi * 3 + 1] = col[1]
          this.color[vi * 3 + 2] = col[2]
        }
        this.opacity[vi] = fadeTo === 1 ? op : op * (1 - (1 - fadeTo) * (t / SEG))
        this.dash[vi * 2] = dl
        this.dash[vi * 2 + 1] = gl
        this.flow[vi] = flow
        this.meta[vi * 2] = born
        this.meta[vi * 2 + 1] = seed
        this.fx[vi * 3] = fxId
        this.fx[vi * 3 + 1] = fxCore
      }
    }
    this._flag(['aColor', 'aOpacity', 'aDash', 'aFlow', 'aMeta', 'aFx'], only)
  }

  dispose() {
    this.geometry?.dispose()
    this.material?.dispose()
  }
}
