// Cross-fading node names for the as-of labels (trait timeframes): while the
// Time slider scrubs, a person whose shown trait changes ("Prince" → "King")
// fades the old label out as the new one fades in, instead of snapping.
//
// Only people that ever got an as-of label are tracked, so the common case
// (no temporal traits, or time travel off) costs one Map miss per label. The
// overlay asks `busy` after drawing — true keeps the renderer's frame loop
// alive until every fade has finished (idle = 0 frames again).

export const LABEL_FADE_MS = 260

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export class LabelFader {
  constructor() {
    this._rec = new Map() // id → { text, prev, t0 }
    this.busy = false
  }

  /** Call once per frame before the labels. */
  begin() {
    this.busy = false
    this._now = performance.now()
    this._instant = reducedMotion()
  }

  /** The label to draw: a string, or { text, prev, k } mid-fade (k 0 → 1).
   *  `base` = the snapshot label, `asOf` = the time-travel label or null. */
  resolve(id, base, asOf) {
    let rec = this._rec.get(id)
    if (!rec) {
      if (asOf == null || asOf === base) return asOf ?? base
      rec = { text: base, prev: null, t0: 0 }
      this._rec.set(id, rec)
    }
    const text = asOf ?? base
    if (rec.text !== text) {
      rec.prev = this._instant ? null : rec.text
      rec.text = text
      rec.t0 = this._now
    }
    if (rec.prev != null) {
      const k = (this._now - rec.t0) / LABEL_FADE_MS
      if (k < 1) {
        this.busy = true
        return { text, prev: rec.prev, k: k * k * (3 - 2 * k) }
      }
      rec.prev = null
    }
    if (asOf == null) this._rec.delete(id)
    return text
  }

  clear() {
    this._rec.clear()
  }
}

/** Mid-fade, where pass 0 (old text) / pass 1 (new text) is centred so the
 *  two share a LEFT edge that glides between their centred positions: the
 *  common "Name · " prefix stays still and only the changed words fade.
 *  Returns the x offset in label px (ctx.font must be the label font). */
export function fadeShift(ctx, lab, pass) {
  const wp = ctx.measureText(lab.prev).width
  const wn = ctx.measureText(lab.text).width
  const w = wp + (wn - wp) * lab.k
  return ((pass ? wn : wp) - w) / 2
}
