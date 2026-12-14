// The graph's background picture as ONE compositor layer (a DOM <img> under the
// transparent WebGL canvas, above the theme backdrops / Surface): pan, zoom,
// stretch and the perspective tilt only rewrite its CSS matrix3d — the exact
// picture → screen homography from bgPlacement.ts — so the GPU moves a texture
// and nothing re-rasterises. Opacity, blend (mix-blend-mode against the ground
// below) and the "tint to theme" filter sit on the same element.
//
// The renderer owns it (constructor `bgImageEl`), feeds it the camera like the
// other backdrops, and hides it with the view. A newly chosen picture DEVELOPS
// in like a photograph: it surfaces from a pale, washed-out print, settles a
// few percent in scale and a dark vignette lifts off it (reduced motion: a
// plain fade).

import { blendLook, cssMatrix3d, pictureToScreen } from './bgPlacement'

const DEVELOP_MS = 1900

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export class BackgroundImageLayer {
  constructor(host) {
    this.host = host
    this.frame = document.createElement('div')
    this.img = document.createElement('img')
    this.veil = document.createElement('div')
    const fs = this.frame.style
    fs.position = 'absolute'
    fs.left = '0'
    fs.top = '0'
    fs.transformOrigin = '0 0'
    fs.willChange = 'transform'
    fs.pointerEvents = 'none'
    fs.display = 'none'
    fs.backfaceVisibility = 'hidden'
    const is = this.img.style
    is.display = 'block'
    is.width = '100%'
    is.height = '100%'
    is.userSelect = 'none'
    is.transformOrigin = '50% 50%'
    this.img.alt = ''
    this.img.draggable = false
    this.img.decoding = 'async'
    const vs = this.veil.style
    vs.position = 'absolute'
    vs.inset = '0'
    vs.opacity = '0'
    vs.pointerEvents = 'none'
    vs.background =
      'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 38%, rgba(12,8,4,0.55) 78%, rgba(8,5,2,0.86) 100%)'
    this.frame.append(this.img, this.veil)
    host.append(this.frame)

    this.url = null
    this.iw = 0
    this.ih = 0
    this.placement = null // { x, y, w, h, rot } (world)
    this.opacity = 1
    this.blend = 'normal'
    this.theme = 'dark'
    this.t = { x: 0, y: 0, k: 1 }
    this.vw = 1
    this.vh = 1
    this.hidden = false
    this._stale = true
    this._anims = []
    /** (iw, ih) when a picture finished loading; (url) when it failed. */
    this.onLoad = null
    this.onError = null
    /** Camera changed (place mode follows it). */
    this.onCamera = null
  }

  /** A picture is on show (loaded and placed). */
  get active() {
    return !!(this.url && this.iw && this.placement)
  }

  /** The loaded <img> (exports draw from it), or null. */
  get image() {
    return this.iw ? this.img : null
  }

  /**
   * url: the picture (null = none) · placement: world { x, y, w, h, rot } ·
   * opacity 0..1 · blend: normal | multiply | soft-light | tint · theme: the app theme.
   */
  set({ url, placement, opacity = 1, blend = 'normal', theme = this.theme }) {
    if (url !== this.url) {
      this.url = url || null
      this.iw = this.ih = 0
      this._cancelDevelop()
      if (this.url) {
        const img = this.img
        if (/^https?:/i.test(this.url)) img.crossOrigin = 'anonymous'
        else img.removeAttribute('crossorigin')
        const want = this.url
        img.onload = () => {
          if (want !== this.url) return
          this.iw = img.naturalWidth || 1
          this.ih = img.naturalHeight || 1
          this.frame.style.width = this.iw + 'px'
          this.frame.style.height = this.ih + 'px'
          this._stale = true
          this._apply()
          this.onLoad?.(this.iw, this.ih)
        }
        img.onerror = () => {
          if (want !== this.url) return
          this._apply()
          this.onError?.(want)
        }
        img.src = this.url
      } else {
        this.img.removeAttribute('src')
      }
    }
    this.placement = placement || null
    this.opacity = Math.max(0, Math.min(1, opacity))
    if (blend !== this.blend || theme !== this.theme) {
      this.blend = blend
      this.theme = theme
      const look = blendLook(blend, theme)
      this.frame.style.mixBlendMode = look.mix
      this.frame.style.filter = look.filter === 'none' ? '' : look.filter
    }
    this._stale = true
    this._apply()
  }

  setCamera(t, vw, vh) {
    this.t = t
    if (vw > 0) this.vw = vw
    if (vh > 0) this.vh = vh
    this._stale = true
    if (!this.hidden) this._apply()
    this.onCamera?.()
  }

  setViewport(vw, vh) {
    if (vw === this.vw && vh === this.vh) return
    this.vw = vw
    this.vh = vh
    this._stale = true
    if (!this.hidden) this._apply()
    this.onCamera?.()
  }

  /** Hidden view: no transform writes; the first call back shows it current. */
  setHidden(h) {
    this.hidden = !!h
    if (!this.hidden) this._apply()
  }

  /** The camera the layer last drew with (incl. viewport size for the tilt). */
  camera() {
    return { ...this.t, vw: this.vw, vh: this.vh }
  }

  _apply() {
    const fs = this.frame.style
    if (!this.active) {
      if (fs.display !== 'none') fs.display = 'none'
      return
    }
    if (this.hidden || !this._stale) return
    this._stale = false
    if (fs.display !== 'block') fs.display = 'block'
    fs.opacity = String(this.opacity)
    fs.transform = cssMatrix3d(pictureToScreen(this.placement, this.iw, this.ih, this.camera()))
  }

  _cancelDevelop() {
    for (const a of this._anims) a.cancel()
    this._anims = []
  }

  /** The signature entrance: the picture develops like a photograph. */
  develop() {
    this._cancelDevelop()
    const run = () => {
      if (!this.active || !this.img.animate) return
      if (reducedMotion()) {
        this._anims = [this.frame.animate([{ opacity: 0 }, { opacity: this.opacity }], 320)]
        return
      }
      const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
      this._anims = [
        this.frame.animate([{ opacity: 0 }, { opacity: this.opacity }], {
          duration: DEVELOP_MS * 0.55,
          easing: 'ease-out'
        }),
        this.img.animate(
          [
            { transform: 'scale(1.045)', filter: 'brightness(1.75) contrast(0.5) saturate(0.15)' },
            {
              transform: 'scale(1.012)',
              filter: 'brightness(1.18) contrast(0.86) saturate(0.6)',
              offset: 0.45
            },
            { transform: 'scale(1)', filter: 'brightness(1) contrast(1) saturate(1)' }
          ],
          { duration: DEVELOP_MS, easing: ease }
        ),
        this.veil.animate([{ opacity: 1 }, { opacity: 0.55, offset: 0.35 }, { opacity: 0 }], {
          duration: DEVELOP_MS * 1.15,
          easing: ease
        })
      ]
    }
    if (this.active) run()
    else {
      // Not loaded yet: develop the moment it is.
      const prev = this.onLoad
      this.onLoad = (w, h) => {
        this.onLoad = prev
        prev?.(w, h)
        run()
      }
    }
  }

  dispose() {
    this._cancelDevelop()
    this.img.onload = this.img.onerror = null
    this.frame.remove()
  }
}
