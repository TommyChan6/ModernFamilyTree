import * as d3 from 'd3'

// Guide overlays for Age and Generation modes. Previously drawn as SVG; now they push
// descriptors (in WORLD coords) into the WebGL renderer's 2D overlay, which draws them
// each frame. Positional animations (current-year slide, generation-row redistribute)
// still tween via d3.timer, mutating the descriptors + node positions and requesting a
// redraw. The pure row-math helpers (nearestGenRowY, getNewGenY, resolveGenTarget) are
// unchanged and have no rendering dependency.

function overlay(ctx) {
  return ctx.renderer && ctx.renderer.overlay
}
function redraw(ctx) {
  if (ctx.requestRedraw) ctx.requestRedraw()
}

// Tracked guide-fade / row-redistribute timers so switching mode/state cancels stale ones
// (otherwise two timers race on the same descriptors). Returns nothing; fn returns true when done.
function runGuideTimer(ctx, fn) {
  if (!ctx.guideTimers) ctx.guideTimers = []
  const t = d3.timer((el) => {
    if (fn(el)) {
      t.stop()
      const i = ctx.guideTimers.indexOf(t)
      if (i >= 0) ctx.guideTimers.splice(i, 1)
    }
  })
  ctx.guideTimers.push(t)
}
export function cancelGuideTimers(ctx) {
  if (ctx.guideTimers) {
    ctx.guideTimers.forEach((t) => t.stop())
    ctx.guideTimers = []
  }
  landGenRows(ctx)
  if (ctx.currentYearTimer) {
    ctx.currentYearTimer.stop()
    ctx.currentYearTimer = null
  }
}

// Guide horizontal extent (world x) based on node positions. Kept for callers/tests.
export function getGuideExtentX(ctx) {
  if (!ctx.nodesData.length) return { x1: 30, x2: 800 }
  const xs = ctx.nodesData.map((d) => d.x)
  return { x1: Math.min(...xs) - 120, x2: Math.max(...xs) + 120 }
}

// The overlay recomputes width from node positions each frame, so this is now a no-op
// kept only so existing call sites don't break.
export function updateGuideWidths() {}

// ── Current-year line (Age mode) ─────────────────────────────────────────────
export function drawCurrentYearLine(ctx, ageInfo, year, animate = true) {
  const ov = overlay(ctx)
  if (!ov) return
  if (year == null || !ageInfo) {
    removeCurrentYearLine(ctx)
    return
  }

  const { minYear, maxYear, padding, usableHeight } = ageInfo
  const y = padding + ((year - minYear) / (maxYear - minYear || 1)) * usableHeight
  const label = `Now · ${guideCal ? guideCal.label(year) : year}`

  if (ctx.currentYearTimer) {
    ctx.currentYearTimer.stop()
    ctx.currentYearTimer = null
  }

  if (!ov.currentYear) {
    const line = { y, label, opacity: 0 }
    ov.currentYear = line
    ctx.currentYearTimer = d3.timer((el) => {
      if (ov.currentYear !== line) {
        ctx.currentYearTimer?.stop()
        ctx.currentYearTimer = null
        return true
      } // superseded/removed
      line.opacity = Math.min(1, el / 400)
      redraw(ctx)
      if (line.opacity >= 1) {
        ctx.currentYearTimer = null
        return true
      }
      return false
    })
    return
  }

  const line = ov.currentYear
  line.label = label
  if (animate) {
    const startY = line.y
    ctx.currentYearTimer = d3.timer((el) => {
      if (ov.currentYear !== line) {
        ctx.currentYearTimer?.stop()
        ctx.currentYearTimer = null
        return true
      }
      const t = Math.min(1, d3.easeCubicInOut(el / 450))
      line.y = startY + (y - startY) * t
      redraw(ctx)
      if (t >= 1) {
        ctx.currentYearTimer = null
        return true
      }
      return false
    })
  } else {
    line.y = y
    redraw(ctx)
  }
}

export function removeCurrentYearLine(ctx) {
  if (ctx.currentYearTimer) {
    ctx.currentYearTimer.stop()
    ctx.currentYearTimer = null
  }
  const ov = overlay(ctx)
  if (ov) {
    ov.currentYear = null
    redraw(ctx)
  }
}

// ── Mode guide lines ─────────────────────────────────────────────────────────
export function removeGuides(ctx) {
  cancelGuideTimers(ctx)
  ctx.yearGuideCtx = null
  const ov = overlay(ctx)
  if (ov) {
    ov.guides = []
    redraw(ctx)
  }
}

// ── Adaptive year guides (Birth mode) ────────────────────────────────────────
// The year interval adapts to the vertical zoom: zooming in reveals finer
// subdivisions (10y → 5y → 2y → 1y…) once neighbouring lines would sit far
// enough apart on SCREEN, so the axis stays readable at every zoom level.
// Guides that were already visible keep their opacity; freshly revealed ones
// fade in. Multiples of the next coarser "nice" step draw as majors, the
// in-between subdivisions as dimmer minors.
const YEAR_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
const MIN_GUIDE_SPACING_PX = 44

// The project's display calendar (store.axisCalendar: { key, rev, ticks, label })
// or null = Gregorian years. With one set, the guides sit on that calendar's
// year multiples and read "1200 AF" — the layout itself never moves (births
// already sit on the shared ordinal axis).
let guideCal = null
/** Swap the labeller; true when it changed (callers then re-derive the guides). */
export function setGuideCalendar(ac) {
  const next = ac || null
  const same = (guideCal?.key ?? null) === (next?.key ?? null) && guideCal?.rev === next?.rev
  guideCal = next
  return !same
}

/** Smallest nice interval whose on-screen spacing clears MIN_GUIDE_SPACING_PX. */
export function pickYearInterval(info, transform) {
  const k = transform?.k ?? 1
  const sy = transform?.sy ?? 1
  const range = Math.max(1e-6, info.maxYear - info.minYear)
  const pxPerYear = (info.usableHeight / range) * k * sy
  for (const step of YEAR_STEPS) {
    if (step * pxPerYear >= MIN_GUIDE_SPACING_PX) return step
  }
  return YEAR_STEPS[YEAR_STEPS.length - 1]
}

export function drawYearGuides(ctx, minYear, maxYear, padding, usableHeight) {
  ctx.yearGuideCtx = { minYear, maxYear, padding, usableHeight, interval: 0 }
  updateAdaptiveYearGuides(ctx, true)
}

/** Re-derive the guide set for the current zoom; cheap no-op while the
 *  interval is unchanged, so it can run on every camera event. */
export function updateAdaptiveYearGuides(ctx, force = false) {
  const ov = overlay(ctx)
  const info = ctx.yearGuideCtx
  if (!ov || !info) return
  if (guideCal) {
    calendarGuides(ctx, ov, info, force)
    return
  }
  const interval = pickYearInterval(info, ctx.transform)
  if (!force && interval === info.interval) return
  info.interval = interval

  // The major cadence: ×5 for 1/2/10/20/…, ×4 for the 5-series (5→20, 50→200).
  const majorStep = interval * (/^5/.test(String(interval)) ? 4 : 5)
  const keep = new Map((ov.guides || []).map((g) => [g.label, g.opacity ?? 0]))
  const startYear = Math.floor(info.minYear / interval) * interval
  const endYear = Math.ceil(info.maxYear / interval) * interval
  const guides = []
  for (let year = startYear; year <= endYear; year += interval) {
    const yRatio = (year - info.minYear) / (info.maxYear - info.minYear || 1)
    guides.push({
      y: info.padding + yRatio * info.usableHeight,
      label: String(year),
      kind: 'year',
      minor: year % majorStep !== 0,
      opacity: force ? 0 : (keep.get(String(year)) ?? 0)
    })
  }
  ov.guides = guides
  fadeInGuides(ctx, guides)
}

/** The Birth axis in a custom display calendar: its own year multiples. */
function calendarGuides(ctx, ov, info, force) {
  const k = ctx.transform?.k ?? 1
  const sy = ctx.transform?.sy ?? 1
  const range = Math.max(1e-6, info.maxYear - info.minYear)
  const pxPerYear = (info.usableHeight / range) * k * sy
  const res = guideCal.ticks(info.minYear, info.maxYear, pxPerYear, MIN_GUIDE_SPACING_PX)
  const sig = `${guideCal.key}:${guideCal.rev}:${res.step}`
  if (!force && sig === info.interval) return
  info.interval = sig
  const keep = new Map((ov.guides || []).map((g) => [g.label, g.opacity ?? 0]))
  const major = res.step * (/^5/.test(String(res.step)) ? 4 : 5)
  ov.guides = res.ords.map((o, i) => ({
    y: info.padding + ((o - info.minYear) / range) * info.usableHeight,
    label: res.labels[i],
    kind: 'year',
    minor: Math.abs(Math.round(res.years[i])) % major !== 0,
    opacity: force ? 0 : (keep.get(res.labels[i]) ?? 0)
  }))
  fadeInGuides(ctx, ov.guides)
}

export function drawGenGuides(ctx, genInfo) {
  const ov = overlay(ctx)
  if (!ov) return
  const guides = genInfo.genLabels.map(({ label, y }) => ({ y, label, kind: 'gen', opacity: 0 }))
  ov.guides = guides
  fadeInGuides(ctx, guides)
}

function fadeInGuides(ctx, guides) {
  // Stop any in-flight guide fade first so two fades can't race on descriptors.
  if (ctx.guideTimers) {
    ctx.guideTimers.forEach((t) => t.stop())
    ctx.guideTimers = []
  }
  // Each guide rises from ITS OWN current opacity, so lines that were already
  // visible don't blink when the adaptive interval reveals new siblings.
  const starts = guides.map((g) => g.opacity ?? 0)
  runGuideTimer(ctx, (el) => {
    const t = Math.min(1, el / 450)
    guides.forEach((g, i) => {
      g.opacity = starts[i] + (1 - starts[i]) * t
    })
    redraw(ctx)
    return t >= 1
  })
}

// ── Generation row helpers (pure) ────────────────────────────────────────────
export function nearestGenRowY(y, ctx) {
  if (!ctx.genRowYValues.length) return y
  let best = ctx.genRowYValues[0],
    bestDist = Math.abs(y - best)
  for (let i = 1; i < ctx.genRowYValues.length; i++) {
    const dist = Math.abs(y - ctx.genRowYValues[i])
    if (dist < bestDist) {
      best = ctx.genRowYValues[i]
      bestDist = dist
    }
  }
  return best
}

export function getNewGenY(y, ctx) {
  if (!ctx.genRowYValues.length) return null
  const sorted = [...ctx.genRowYValues].sort((a, b) => a - b)
  const threshold = ctx.genRowSpacing * 0.45

  if (y < sorted[0] - threshold) return sorted[0] - ctx.genRowSpacing
  if (y > sorted[sorted.length - 1] + threshold)
    return sorted[sorted.length - 1] + ctx.genRowSpacing
  for (let i = 0; i < sorted.length - 1; i++) {
    const mid = (sorted[i] + sorted[i + 1]) / 2
    const halfGap = (sorted[i + 1] - sorted[i]) / 2
    if (y > sorted[i] + threshold && y < sorted[i + 1] - threshold && halfGap > 50) return mid
  }
  return null
}

// ── Generation "New Gen" drag preview ────────────────────────────────────────
export function updateGenPreview(y, ctx) {
  const ov = overlay(ctx)
  if (!ov) return
  const newY = getNewGenY(y, ctx)
  if (newY !== null) {
    ov.genPreview = { y: newY, label: 'New Gen', opacity: 1 }
  } else {
    ov.genPreview = null
  }
  redraw(ctx)
}

export function removeGenPreview(ctx) {
  const ov = overlay(ctx)
  if (ov) {
    ov.genPreview = null
    redraw(ctx)
  }
}

export function resolveGenTarget(y, ctx) {
  const newY = getNewGenY(y, ctx)
  if (newY !== null) {
    ctx.genRowYValues.push(newY)
    ctx.genRowYValues.sort((a, b) => a - b)
    return newY
  }
  return nearestGenRowY(y, ctx)
}

// Snap each node's y onto its generation row. `rows` are the saved row ys,
// `snap` the saved positions (id → {x,y}); nodes missing from `snap` (added
// since) keep their current spot. A healthy save has every node exactly on a
// row and comes back untouched. An inconsistent one — rows re-spaced while the
// people were saved mid-move (the old autosave race), or new people placed
// between rows — is repaired: when the saved heights still form one cluster
// per row they map onto the rows by rank (order is what the user arranged);
// otherwise each node takes its nearest row. Missing rows are derived from
// the saved heights. Pure: returns { targets, rows, healed }.
export function reconcileGenRows(nodes, snap, rows, tolerance = 15) {
  const pts = nodes.map((n) => {
    const p = snap?.[n.id]
    return { id: n.id, x: p ? p.x : n.x, y: p ? p.y : n.y, saved: !!p }
  })
  const clusters = []
  for (const y of pts
    .filter((p) => p.saved)
    .map((p) => p.y)
    .sort((a, b) => a - b)) {
    const last = clusters[clusters.length - 1]
    if (last && y - last.max <= tolerance) {
      last.max = y
      last.sum += y
      last.n++
    } else clusters.push({ min: y, max: y, sum: y, n: 1 })
  }
  const outRows = rows?.length ? [...rows].sort((a, b) => a - b) : clusters.map((c) => c.sum / c.n)
  const targets = {}
  if (!outRows.length) {
    for (const p of pts) targets[p.id] = { x: p.x, y: p.y }
    return { targets, rows: [], healed: false }
  }
  const onRow = (y) => outRows.some((r) => Math.abs(r - y) < 1)
  const nearest = (y) =>
    outRows.reduce((best, r) => (Math.abs(r - y) < Math.abs(best - y) ? r : best), outRows[0])
  const byRank = clusters.length === outRows.length
  const clusterOf = (y) => clusters.findIndex((c) => y >= c.min - 0.001 && y <= c.max + 0.001)
  let healed = false
  for (const p of pts) {
    let y = p.y
    if (!onRow(y)) {
      const ci = p.saved && byRank ? clusterOf(y) : -1
      y = ci >= 0 ? outRows[ci] : nearest(y)
      healed = true
    }
    targets[p.id] = { x: p.x, y }
  }
  return { targets, rows: outRows, healed }
}

// A row re-spacing in flight: jump straight to where it is heading.
function landGenRows(ctx) {
  const r = ctx.rowMotion
  if (!r) return
  ctx.rowMotion = null
  r.timer.stop()
  r.land()
}

export function cleanupEmptyGenRows(ctx, snapshotFn, tickedFn) {
  // A row glide still in flight has people between rows: land it first, or
  // rows that merely look empty mid-glide get deleted (two quick edits in a
  // row — e.g. the person form creating someone, then linking them — would
  // collapse the tree onto one row).
  landGenRows(ctx)
  const tolerance = 15
  ctx.genRowYValues = ctx.genRowYValues.filter((rowY) =>
    ctx.nodesData.some((n) => Math.abs(n.y - rowY) < tolerance)
  )
  redistributeGenRows(ctx, tickedFn)
  snapshotFn()
}

export function redistributeGenRows(ctx, tickedFn) {
  const ov = overlay(ctx)
  if (!ctx.genRowYValues.length || !ctx.containerRef || !ov) return
  const { height } = ctx.containerRef.getBoundingClientRect()
  const count = ctx.genRowYValues.length

  const oldSorted = [...ctx.genRowYValues].sort((a, b) => a - b)
  const totalSpan = (count - 1) * ctx.genRowSpacing
  const startY = (height - totalSpan) / 2
  const newYValues = oldSorted.map((_, i) => startY + i * ctx.genRowSpacing)

  const needsAnimation = oldSorted.some((oy, i) => Math.abs(oy - newYValues[i]) > 1)
  if (!needsAnimation) {
    ctx.genRowYValues = [...newYValues]
    ov.guides = newYValues.map((y, i) => ({ y, label: `Gen ${i + 1}`, kind: 'gen', opacity: 1 }))
    redraw(ctx)
    return
  }

  // Map each node to its target Y (closest old row -> matching new row).
  const nodeTargetY = {}
  ctx.nodesData.forEach((n) => {
    let closestOld = oldSorted[0],
      closestDist = Math.abs(n.y - closestOld)
    oldSorted.forEach((oy) => {
      const d = Math.abs(n.y - oy)
      if (d < closestDist) {
        closestOld = oy
        closestDist = d
      }
    })
    nodeTargetY[n.id] = newYValues[oldSorted.indexOf(closestOld)]
  })
  const nodeStartY = {}
  ctx.nodesData.forEach((n) => {
    nodeStartY[n.id] = n.y
  })

  ctx.genRowYValues = [...newYValues]

  // While the rows glide, `ctx.rowTargets` says where every node is heading,
  // so a snapshot taken mid-glide (the cleanup's own autosave, a mode switch,
  // app close) records the settled arrangement — never the in-between one.
  // The glide runs on its own timer: guide fades must not be able to kill it
  // half-way (cancelGuideTimers lands it instead).
  landGenRows(ctx)
  ctx.rowTargets = nodeTargetY
  const land = () => {
    ctx.nodesData.forEach((n) => {
      if (nodeTargetY[n.id] !== undefined) {
        n.y = nodeTargetY[n.id]
        n.fy = n.y
      }
    })
    ov.guides = newYValues.map((y, i) => ({ y, label: `Gen ${i + 1}`, kind: 'gen', opacity: 1 }))
    if (ctx.rowTargets === nodeTargetY) ctx.rowTargets = null
    tickedFn()
  }
  const duration = 350
  const ease = d3.easeCubicOut
  const timer = d3.timer((elapsed) => {
    const t = Math.min(1, ease(elapsed / duration))
    ctx.nodesData.forEach((n) => {
      const sy = nodeStartY[n.id],
        ey = nodeTargetY[n.id]
      if (sy === undefined || ey === undefined) return
      n.y = sy + (ey - sy) * t
      n.fy = n.y
    })
    ov.guides = oldSorted.map((oldY, i) => ({
      y: oldY + (newYValues[i] - oldY) * t,
      label: `Gen ${i + 1}`,
      kind: 'gen',
      opacity: 1
    }))
    tickedFn()
    if (t >= 1) {
      timer.stop()
      if (ctx.rowMotion?.timer === timer) ctx.rowMotion = null
      land()
    }
  })
  ctx.rowMotion = { timer, land }
}
