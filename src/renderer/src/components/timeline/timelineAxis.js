// The Timeline's year axis in the project's DISPLAY calendar (shared/
// calendars.ts via store.axisCalendar). The layout never changes — every date
// already sits on the shared ordinal axis — so switching calendars only
// re-labels: the old ticks fade out while the new ones fade in.
//
// `r._axisCal` is the labeller the store hands over ({ key, rev, ticks(o0, o1,
// px, minPx), label(o) }) or null for plain Gregorian years (the renderer's
// original tick code, untouched).

const FADE_MS = 520

/** Swap the axis labeller; a real change cross-fades the gutter + grid. */
export function setAxisCalendar(r, next) {
  const cur = r._axisCal ?? null
  const nxt = next ?? null
  r._axisCal = nxt
  if ((cur?.key ?? null) === (nxt?.key ?? null) && (cur?.rev ?? null) === (nxt?.rev ?? null)) {
    r._axisInit = true
    r._uiDirty = true
    r.requestRedraw()
    return
  }
  r._axisPrev = cur
  r._axisFadeT0 = performance.now()
  r._axisFadeK = r._reduced || r._axisInit !== true ? 1 : 0
  r._axisInit = true
  r._geomDirty = true
  r.requestRedraw()
}

/** Per-frame: advance the cross-fade. True while it still needs frames. */
export function stepAxisFade(r, ts) {
  if (!(r._axisFadeK < 1)) return false
  r._axisFadeK = Math.min(1, Math.max(0, (ts - r._axisFadeT0) / FADE_MS))
  r._geomDirty = true
  return r._axisFadeK < 1
}

/** Ticks for a labeller over the visible board. */
export function calTickInfo(r, ac) {
  const fb = r.flatBounds()
  const o0 = r.yearAt(fb.y0)
  const o1 = r.yearAt(fb.y1)
  const res = ac.ticks(Math.min(o0, o1), Math.max(o0, o1), r.camera2.px, 46)
  const ticks = res.ords
  const steps = ticks.map((o, i) => (i + 1 < ticks.length ? ticks[i + 1] - o : res.step))
  return {
    step: res.step,
    first: ticks[0],
    last: ticks[ticks.length - 1],
    ticks,
    steps,
    warped: true, // bands run tick → next tick (calendar years aren't uniform)
    labels: res.labels,
    parity: res.parity,
    majors: res.years.map((y, i) => res.parity[i] === 0)
  }
}

/** The tick layers to draw: one normally, two (with alphas) mid cross-fade. */
export function axisLayers(r) {
  const k = r._axisFadeK ?? 1
  if (k >= 1) return [{ info: r._tickInfo(), alpha: 1 }]
  const e = 1 - Math.pow(1 - k, 3)
  const prev = r._axisPrev ? calTickInfo(r, r._axisPrev) : r._gregTickInfo()
  return [
    { info: prev, alpha: 1 - e },
    { info: r._tickInfo(), alpha: e }
  ]
}

/** A tick's label (Gregorian: the number itself). */
export function tickLabel(info, t) {
  return info.labels ? info.labels[t] : String(info.ticks[t])
}

/** A year label for an axis point (chips: now / time travel / pointer). */
export function axisYearText(r, o, gregText) {
  return r._axisCal ? r._axisCal.label(o) : gregText
}

/** fillText that shrinks its font until the label fits `maxW` px. */
export function fitText(ctx, text, x, y, maxW, px, weight, family) {
  let size = px
  ctx.font = `${weight} ${size}px ${family}`
  while (size > 7 && ctx.measureText(text).width > maxW) {
    size -= 0.5
    ctx.font = `${weight} ${size}px ${family}`
  }
  ctx.fillText(text, x, y)
}
