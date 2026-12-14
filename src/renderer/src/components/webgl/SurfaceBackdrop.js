// The material a graph / timeline is drawn ON — paper, stone, clay, wood…
// (lib/surfaces). Shared by GraphCanvas (via WebGLGraphRenderer) and the
// TimelineView: a stack of plain DOM layers behind the transparent canvases.
//
//   base   the surface's flat tone (shown at once, and under a faint grain)
//   tile   the painted tile, opacity = grain; OVERSIZED and slid by a
//          compositor-only transform (pan × depth mod one tile, gentle zoom
//          scale) — exactly like scrolling background-position, but never a
//          repaint (same trick as graph/InkBackdrop.js)
//   light  a still raking-light gradient + vignette, fixed to the view
//   frame  the surface's carved / bound border via CSS border-image (round),
//          fixed to the view, BEHIND the drawing
//
// Carving: the drawing canvases (`carve` elements) get a pair of zero-blur
// drop-shadows in the surface's relief colours, so lines and nodes read as
// cut into the material. Idle cost is zero: nothing animates, the camera only
// writes a transform when it changed, and a hidden view writes nothing.
// Switching surface cross-fades: the new sheet fades in over the old once its
// tile is painted (painted once per surface/variant/size, in a worker).

import { THEME_SURFACE } from '../../lib/surfaces/index'
import {
  FRAME_IMAGE,
  LAYER_PAD,
  SURFACE_TILE_CSS,
  ZOOM_MIN,
  frameBorderCss,
  reliefFilter,
  resolveSurface,
  surfaceTileSize,
  surfaceTransformCss,
  unit
} from '../../lib/surfaces/backdropMath'
import { surfaceFrameUrl, surfaceTileUrl } from '../../lib/surfaces/tiles'

const FADE_MS = 520

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function layer(parent, css) {
  const d = document.createElement('div')
  d.style.cssText = 'position:absolute;pointer-events:none;' + css
  parent.appendChild(d)
  return d
}

// The raking light: the material is lit from the upper left, like its tile.
const LIGHT = {
  light:
    'radial-gradient(130% 95% at 12% -8%, rgba(255,250,236,0.16), rgba(255,250,236,0) 58%),' +
    'radial-gradient(150% 130% at 50% 45%, rgba(0,0,0,0) 58%, rgba(40,28,12,0.16))',
  dark:
    'radial-gradient(130% 95% at 12% -8%, rgba(255,255,255,0.05), rgba(255,255,255,0) 58%),' +
    'radial-gradient(150% 130% at 50% 45%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.38))'
}

export class SurfaceBackdrop {
  /**
   * @param {HTMLElement} host  an absolutely positioned, inset-0 element under the canvases
   * @param {{ carve?: HTMLElement[] }} [opts]  elements that take the carved-in filter
   */
  constructor(host, { carve = [] } = {}) {
    this.host = host
    this.carve = carve
    host.style.overflow = 'hidden'
    host.style.pointerEvents = 'none'
    // The frame's width follows the view's smaller side (cqmin) on tiny windows.
    host.style.containerType = 'size'
    this.sheets = [] // newest last: { key, el, tile, frame, ready }
    this.key = ''
    this.state = { grain: 1, frame: true, relief: 0, carve: true, def: null, variant: 'light' }
    this.t = { x: 0, y: 0, k: 1 }
    this.depth = 1
    this.hidden = false
    this._token = 0
    this._xf = ''
    this._filter = ''
    this.dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 3)
  }

  /** Is a surface showing (or fading in)? The theme backdrops step aside. */
  get active() {
    return !!this.state.def
  }

  /**
   * @param {{ backdrop?: string, isLight: boolean, grain?: number, relief?: number,
   *           frame?: boolean, carve?: boolean }} o  carve=false (performance mode)
   *           keeps the drawing flat.
   */
  set(o) {
    const r = resolveSurface(o.backdrop || THEME_SURFACE, !!o.isLight)
    const s = this.state
    s.grain = unit(o.grain, 1)
    s.relief = unit(o.relief, 0)
    s.frame = o.frame !== false
    s.carve = o.carve !== false
    s.def = r ? r.def : null
    s.variant = r ? r.variant : s.variant
    const key = r ? `${r.def.id}|${r.variant}` : ''
    if (key !== this.key) {
      this.key = key
      if (r) this._newSheet(r.def, r.variant)
      else this._clear()
    }
    const cur = this.sheets[this.sheets.length - 1]
    if (cur && cur.key === key) this._style(cur)
    this._applyFilter()
  }

  _newSheet(def, variant) {
    const token = ++this._token
    const tone = def.tones[variant]
    const fade = reducedMotion() ? 'none' : `opacity ${FADE_MS}ms ease`
    const el = layer(this.host, `inset:0;opacity:0;transition:${fade};`)
    // base tone first: a sheet never shows as a hole while its tile paints
    layer(el, `inset:0;background-color:${tone.base};`)
    const tile = layer(
      el,
      `left:-${LAYER_PAD}px;top:-${LAYER_PAD}px;` +
        `width:calc(100% / ${ZOOM_MIN} + ${2 * LAYER_PAD}px);height:calc(100% / ${ZOOM_MIN} + ${2 * LAYER_PAD}px);` +
        `background-repeat:repeat;background-size:${SURFACE_TILE_CSS}px ${SURFACE_TILE_CSS}px;` +
        `transform-origin:0 0;will-change:transform;opacity:0;transition:${reducedMotion() ? 'none' : 'opacity 360ms ease'};`
    )
    layer(el, `inset:0;background:${LIGHT[variant]};`)
    const B = def.frame ? frameBorderCss(def.frame.slice) : 0
    const frame = def.frame
      ? layer(
          el,
          `inset:0;box-sizing:border-box;border-style:solid;border-color:transparent;` +
            `border-width:min(${B}px, 7cqmin);border-image-slice:${(def.frame.slice * 100).toFixed(2)}%;` +
            `border-image-repeat:round;opacity:0;transition:${fade};`
        )
      : null
    const sheet = { key: `${def.id}|${variant}`, def, el, tile, frame, ready: false, frameUrl: '' }
    this.sheets.push(sheet)
    this._xf = '' // the new tile layer needs the camera transform
    this._place()
    const show = () => {
      if (token !== this._token || sheet.ready) return
      sheet.ready = true
      el.style.opacity = '1'
      // Once the newcomer covers the view, the older sheets go.
      const older = this.sheets.filter((x) => x !== sheet)
      this.sheets = [sheet]
      const drop = () => older.forEach((x) => x.el.remove())
      if (reducedMotion() || !older.length) drop()
      else setTimeout(drop, FADE_MS + 40)
    }
    surfaceTileUrl(def.id, variant, surfaceTileSize(this.dpr)).then((url) => {
      if (token !== this._token) return
      if (url) {
        tile.style.backgroundImage = `url("${url}")`
        sheet.tileReady = true
        this._style(sheet)
      }
      show()
    })
    // A slow paint must not leave the old surface (or none) up for long: the
    // tone appears after a beat and the grain fades in when it is ready.
    setTimeout(show, this.sheets.length > 1 ? 900 : 120)
    if (def.frame)
      surfaceFrameUrl(def.id, variant, FRAME_IMAGE).then((url) => {
        if (token !== this._token || !url || !frame) return
        sheet.frameUrl = url
        frame.style.borderImageSource = `url("${url}")`
        this._style(sheet)
      })
  }

  // Per-sheet slider state: grain → tile opacity, frame switch → frame opacity.
  _style(sheet) {
    const s = this.state
    if (sheet.tileReady) sheet.tile.style.opacity = String(s.grain)
    if (sheet.frame) sheet.frame.style.opacity = s.frame && sheet.frameUrl ? '1' : '0'
  }

  _clear() {
    this._token++
    const old = this.sheets
    this.sheets = []
    for (const x of old) {
      x.el.style.opacity = '0'
      if (reducedMotion()) x.el.remove()
      else setTimeout(() => x.el.remove(), FADE_MS + 40)
    }
  }

  _applyFilter() {
    const s = this.state
    const f =
      s.def && s.carve && s.relief > 0 ? reliefFilter(s.def.tones[s.variant].relief, s.relief) : ''
    const v = f === 'none' ? '' : f
    if (v === this._filter) return
    this._filter = v
    for (const el of this.carve) if (el) el.style.filter = v
  }

  /** Camera pan/zoom `{ x, y, k }`; `depth` 0..1 = how much the surface
   *  follows the pan (1 = it is the board; less under a perspective tilt). */
  setCamera(t, depth = 1) {
    this.t = t || this.t
    this.depth = depth
    if (!this.hidden) this._place()
  }

  _place() {
    if (!this.sheets.length) return
    const xf = surfaceTransformCss(this.t, this.depth)
    if (xf === this._xf) return
    this._xf = xf
    for (const s of this.sheets) s.tile.style.transform = xf
  }

  /** The view is mounted but not on screen: write nothing until it is back. */
  setHidden(h) {
    this.hidden = !!h
    if (!this.hidden) {
      this._xf = ''
      this._place()
    }
  }

  dispose() {
    this._token++
    for (const el of this.carve) if (el) el.style.filter = ''
    this.sheets = []
    this.host.replaceChildren()
  }
}
