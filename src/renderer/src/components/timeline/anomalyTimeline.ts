// Anomalies on the Timeline — the pure plan. Turns the project's anomalies
// (shared/anomalies.ts) plus the laid-out lives (years only) into drawing
// primitives in (person, year) space; TimelineAnomalies.js places them on the
// stage through the coordinate pipeline (sy / lane x / rivers paths) and
// animates them. No canvas, no Vue, no store (tests/anomalyTimeline.test.js).
//
//   time_traveler → a WORMHOLE per jump: a portal on the lifeline at the
//                   departure year, another at the arrival year, a tunnel
//                   arcing between them (flowing up-time for jumps back).
//   reborn        → a PASSAGE from each life's end to the next life's birth
//                   (the soul passing on) + a NUMERAL at each life's start.
//   possession    → a TETHER from the soul to the vessel at `when`, then a
//                   ghost lifeline beside the vessel until `until` (or its end).
//   twin_soul     → a BRAID between two bodies over the years both live
//                   (a LINK across the gap when their lives never overlap).
//   parallel      → a mirror SEAM between two selves over their overlap
//                   (a LINK otherwise).
//   revenant      → a GHOST: a flare where they came back and, once dead, a
//                   ghost lifeline past death (to `until`, else a fade).
//   immortal      → a GILDED sheen down the life and a TAIL that never ends.

import type { Anomaly } from '../../../../shared/types'
import { anomalyColor, anomalyKind, jumpSegments, yearOf } from '../../../../shared/anomalies'

/** A laid-out life (timelineLayout.js people rows carry these). */
export interface LifeSpan {
  id: string
  birthYear: number
  endYear: number
  dead?: boolean
}

export type TlPrim =
  | { t: 'wormhole'; pid: string; from: number | null; to: number | null; back: boolean; i: number }
  | { t: 'passage'; a: string; b: string; fromYear: number; toYear: number; n: number }
  | { t: 'numeral'; pid: string; n: number }
  | {
      t: 'tether'
      soul: string
      vessel: string
      soulYear: number
      year: number
      until: number | null
      ghostTo: number
    }
  | { t: 'braid'; a: string; b: string; y0: number; y1: number }
  | { t: 'seam'; a: string; b: string; y0: number; y1: number }
  | { t: 'link'; a: string; b: string; fromYear: number; toYear: number }
  | { t: 'ghost'; pid: string; flare: number; from: number; to: number }
  | { t: 'gilded'; pid: string; from: number; to: number; tail: number }

export interface TlPlan {
  id: string
  kind: string
  color: string
  /** Everyone the plan draws on (for culling and fades). */
  people: string[]
  prims: TlPrim[]
}

/** How long a revenant's ghost lingers past death with no `until`: a quarter
 *  of the life, at least 10 years, at most 40. */
export function ghostLinger(life: LifeSpan): number {
  const span = Math.max(0, life.endYear - life.birthYear)
  return Math.min(40, Math.max(10, span * 0.25))
}

/** The undying's tail past the end of the drawn life (years). */
export const IMMORTAL_TAIL = 30

/** Years two lives share, or null when they never overlap. */
export function overlapYears(a: LifeSpan, b: LifeSpan): [number, number] | null {
  const y0 = Math.max(a.birthYear, b.birthYear)
  const y1 = Math.min(a.endYear, b.endYear)
  return y1 > y0 ? [y0, y1] : null
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** Consecutive pairs of the members that are on the timeline, in list order. */
function pairsOf(ids: string[]): [string, string][] {
  const out: [string, string][] = []
  for (let i = 1; i < ids.length; i++) out.push([ids[i - 1], ids[i]])
  return out
}

/** A pair of lives as a braid / seam over their overlap, or a link across the
 *  gap between the earlier one's end and the later one's birth. */
function pairPrim(t: 'braid' | 'seam', a: LifeSpan, b: LifeSpan): TlPrim {
  const ov = overlapYears(a, b)
  if (ov) return { t, a: a.id, b: b.id, y0: ov[0], y1: ov[1] }
  const [first, second] = a.birthYear <= b.birthYear ? [a, b] : [b, a]
  return {
    t: 'link',
    a: first.id,
    b: second.id,
    fromYear: first.endYear,
    toYear: second.birthYear
  }
}

/**
 * Plan every anomaly over the laid-out lives. Members that aren't on the
 * timeline (no birth date) are skipped; an anomaly with nothing left to draw
 * is left out.
 */
export function planAnomalies(
  list: readonly Anomaly[],
  lives: ReadonlyMap<string, LifeSpan>
): TlPlan[] {
  const out: TlPlan[] = []
  for (const a of list) {
    const kind = anomalyKind(a.kind)
    const on = a.person_ids.filter((id) => lives.has(id))
    const L = (id: string) => lives.get(id) as LifeSpan
    const prims: TlPrim[] = []
    switch (kind.id) {
      case 'time_traveler': {
        const pid = on[0]
        if (!pid) break
        jumpSegments(a).forEach((s, i) => {
          prims.push({ t: 'wormhole', pid, from: s.from, to: s.to, back: s.back, i })
        })
        break
      }
      case 'reborn': {
        // Numerals count the lives in the anomaly's order (a life missing
        // from the timeline keeps its number for the others).
        a.person_ids.forEach((id, i) => {
          if (lives.has(id)) prims.push({ t: 'numeral', pid: id, n: i + 1 })
        })
        for (let i = 1; i < a.person_ids.length; i++) {
          const pa = a.person_ids[i - 1],
            pb = a.person_ids[i]
          if (!lives.has(pa) || !lives.has(pb)) continue
          prims.push({
            t: 'passage',
            a: pa,
            b: pb,
            fromYear: L(pa).endYear,
            toYear: L(pb).birthYear,
            n: i + 1
          })
        }
        break
      }
      case 'possession': {
        const [soulId, vesselId] = a.person_ids
        if (!lives.has(soulId) || !lives.has(vesselId)) break
        const soul = L(soulId),
          vessel = L(vesselId)
        // Unknown `when`: from the moment both exist (the later birth).
        const w = yearOf(a.when) ?? Math.max(soul.birthYear, vessel.birthYear)
        const year = clamp(w, vessel.birthYear, vessel.endYear)
        const until = yearOf(a.until)
        const ghostTo =
          until != null ? clamp(until, year, vessel.endYear) : Math.max(year, vessel.endYear)
        prims.push({
          t: 'tether',
          soul: soulId,
          vessel: vesselId,
          // The soul leaves its own lifeline at that year — or at its end if
          // it died before (a ghost taking a body).
          soulYear: clamp(w, soul.birthYear, soul.endYear),
          year,
          until: until != null ? ghostTo : null,
          ghostTo
        })
        break
      }
      case 'twin_soul':
      case 'parallel': {
        const t = kind.id === 'twin_soul' ? 'braid' : 'seam'
        for (const [x, y] of pairsOf(on)) prims.push(pairPrim(t, L(x), L(y)))
        break
      }
      case 'revenant': {
        const pid = on[0]
        if (!pid) break
        const life = L(pid)
        const back = yearOf(a.when)
        // Died (or its end is in the past): the ghost runs on past death.
        const end = life.endYear
        const flare = back != null ? back : end
        if (life.dead) {
          const until = yearOf(a.until)
          const to = until != null && until > end ? until : end + ghostLinger(life)
          prims.push({ t: 'ghost', pid, flare: Math.max(flare, life.birthYear), from: end, to })
        } else {
          prims.push({
            t: 'ghost',
            pid,
            flare: clamp(flare, life.birthYear, end),
            from: end,
            to: end
          })
        }
        break
      }
      case 'immortal': {
        const pid = on[0]
        if (!pid) break
        const life = L(pid)
        prims.push({
          t: 'gilded',
          pid,
          from: life.birthYear,
          to: life.endYear,
          tail: life.endYear + IMMORTAL_TAIL
        })
        break
      }
    }
    if (!prims.length) continue
    out.push({ id: a.id, kind: kind.id, color: anomalyColor(a), people: on, prims })
  }
  return out
}

/** The years a primitive spans (for culling against the visible years). */
export function primYears(p: TlPrim): [number, number] {
  switch (p.t) {
    case 'wormhole': {
      const ys = [p.from, p.to].filter((v): v is number => v != null)
      return [Math.min(...ys), Math.max(...ys)]
    }
    case 'passage':
    case 'link':
      return [Math.min(p.fromYear, p.toYear), Math.max(p.fromYear, p.toYear)]
    case 'numeral':
      return [-Infinity, Infinity] // drawn at the pin — culled there
    case 'tether':
      return [Math.min(p.soulYear, p.year), Math.max(p.ghostTo, p.year)]
    case 'braid':
    case 'seam':
      return [p.y0, p.y1]
    case 'ghost':
      return [Math.min(p.flare, p.from), Math.max(p.flare, p.to)]
    case 'gilded':
      return [p.from, p.tail]
  }
}

// ── Screen-space shape helpers (flat px; pure) ───────────────────────────────

/** How far a wormhole's tunnel bows out from the lifeline (flat px): grows
 *  with the jump's length, alternates sides per jump, never tiny or huge. */
export function wormholeBulge(dy: number, i: number): number {
  const b = clamp(Math.abs(dy) * 0.32, 34, 210)
  return i % 2 ? -b : b
}

/** Point on the cubic (p0, p1, p2, p3) at t. */
export function cubicAt(
  t: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
): { x: number; y: number } {
  const u = 1 - t
  const a = u * u * u,
    b = 3 * u * u * t,
    c = 3 * u * t * t,
    d = t * t * t
  return { x: a * x0 + b * x1 + c * x2 + d * x3, y: a * y0 + b * y1 + c * y2 + d * y3 }
}

/** Sample a cubic into a flat [x, y, …] polyline of `n` + 1 points. */
export function sampleCubic(
  n: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
): number[] {
  const out: number[] = []
  for (let i = 0; i <= n; i++) {
    const p = cubicAt(i / n, x0, y0, x1, y1, x2, y2, x3, y3)
    out.push(p.x, p.y)
  }
  return out
}

/** Offset every point of a polyline sideways (along its normal) by
 *  f(u, i) px — the helix strands of a tunnel, the wobble of a wisp. */
export function offsetPoly(poly: number[], f: (u: number, i: number) => number): number[] {
  const n = poly.length / 2
  const out = new Array<number>(poly.length)
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1)
    let dx = poly[b * 2] - poly[a * 2],
      dy = poly[b * 2 + 1] - poly[a * 2 + 1]
    const d = Math.hypot(dx, dy) || 1
    dx /= d
    dy /= d
    const o = f(n > 1 ? i / (n - 1) : 0, i)
    out[i * 2] = poly[i * 2] - dy * o
    out[i * 2 + 1] = poly[i * 2 + 1] + dx * o
  }
  return out
}

/** The seam's crackle seed: steps ~8×/s in full motion, frozen when calm or
 *  still (so a calm seam is a fixed jagged line, not a flicker). */
export function crackleSeed(t: number, moving: boolean): number {
  return moving ? Math.floor(t * 8) : 0
}

/** Twin braid: where strand k (0 | 1) sits between the two lives at a
 *  fraction u down their shared years — 0 = on life a, 1 = on life b. */
export function braidMix(u: number, k: number, turns: number, phase: number): number {
  return 0.5 + 0.5 * Math.sin((u * turns + phase) * Math.PI * 2 + k * Math.PI)
}
