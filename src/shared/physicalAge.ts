// Physical age — how old a BODY is, which can differ from the calendar time
// since birth: a time traveller who left at 30 in 2020 and landed in 1850 is
// still 30; a sleeper in stasis for 50 years doesn't age; an undying stops at
// 25. Platform-free and pure (the anomalies sanitizer, the store's index and
// every age reader use it). Tests: tests/physicalAge.test.js.
//
// The model — a WORLDLINE. A life is walked in the order it is LIVED
// (personal time), as legs of calendar time cut by the time traveller's jumps:
//
//     born 1990 ──leg 0──▶ leaves 2020 ⇢ lands 1850 ──leg 1──▶ dies 1880
//
// Within a leg the body ages at a rate (1 = normally, 0 = frozen, 0.5 =
// slowed, 2 = quickened) given by calendar-dated AGING SPANS, and an optional
// `stopAt` caps the physical age (the undying). So physical age is a
// piecewise-linear function of calendar time per leg; across legs it is
// continuous in AGE and discontinuous in CALENDAR (the jump).
//
// Where the data comes from — derived from Anomalies (shared/anomalies.ts)
// wherever they already carry it, so nothing new is needed for the common
// cases:
//   time_traveler → its `jumps` are the legs (in the order they happened).
//   immortal      → stops aging at IMMORTAL_STOP_AT unless told otherwise.
//   stasis        → (the "Altered aging" kind) carries only spans.
// Explicit overrides live on the anomaly as the optional `aging` field
// ({ spans, stopAt }) — single-person kinds only (AGING_KINDS), sanitized by
// sanitizeAging, so they are undoable, exported and copied with the anomaly.
//
// Rules (edge cases):
//   - No birth → no worldline (no physical age).
//   - A jump with an unknown end, a zero-length jump, or one that departs
//     before the current leg began (impossible in personal time) is ignored.
//   - Death ends the LAST leg that contains it (a recorded jump happened, so a
//     death is placed as late in personal time as it fits). A death that fits
//     no leg — e.g. before the last jump lands — means lost in transit: the
//     life ends at the last departure (`lost`).
//   - Spans are calendar-dated: a year visited twice ages at the span's rate
//     both times. Overlapping spans are clipped (sorted by start; a later span
//     starts where the earlier one ends; anything after an open-ended span is
//     dropped). Rates are clamped to [0, AGING_RATE_MAX].
//   - Present twice in one year (a jump into one's own lifetime): the readout
//     is the self furthest along their own life (the latest leg).

import type { AgingSpan, Anomaly, AnomalyAging, DateValue } from './types'
import { sanitizeDate } from './chronicle'
import { toOrdinal } from './calendarMath'

// ── Constants ────────────────────────────────────────────────────────────────

/** Kinds whose single member can carry explicit aging (`Anomaly.aging`). */
export const AGING_KINDS: readonly string[] = ['time_traveler', 'revenant', 'immortal', 'stasis']
/** The undying stop aging here unless their anomaly says otherwise. */
export const IMMORTAL_STOP_AT = 25
export const AGING_RATE_MAX = 10
export const AGING_SPANS_MAX = 12
export const AGING_STOP_MAX = 100000
/** Rates the editor snaps to while dragging (also the offered presets). */
export const AGING_RATE_STOPS = [0, 0.1, 0.25, 0.5, 1, 2, 4] as const

export function agingApplies(kind: string | null | undefined): boolean {
  return AGING_KINDS.includes(String(kind || ''))
}

// ── Sanitizer (anomalies:save + project import go through it) ───────────────

const finite = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) ? n : null
}
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** A DateValue's position in (fractional) years. Tolerates calendars the
 *  ordinal math doesn't know (falls back to the plain year). */
export function dateYear(d: DateValue | null | undefined): number | null {
  if (!d) return null
  try {
    const o = toOrdinal(d)
    if (o != null) return o
  } catch {
    /* an unknown calendar: the plain year below */
  }
  return finite(d.year)
}

/** Clean a rate: a finite number in [0, AGING_RATE_MAX], 3 decimals; junk → 1. */
export function sanitizeRate(v: unknown): number {
  const n = finite(v)
  if (n == null) return 1
  return Math.round(clamp(n, 0, AGING_RATE_MAX) * 1000) / 1000
}

/**
 * Clean an `aging` payload. null / non-object → null (= the kind's default).
 * Spans: dates sanitized, a reversed span swapped, sorted by start, overlaps
 * clipped (a later span starts where the earlier ends; nothing survives after
 * an open-ended span), zero-length spans dropped, at most AGING_SPANS_MAX.
 * stopAt: a physical age ≥ 0 (1 decimal) or null (= never stops).
 */
export function sanitizeAging(v: unknown): AnomalyAging | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const raw: AgingSpan[] = []
  if (Array.isArray(o.spans)) {
    for (const s of o.spans) {
      if (!s || typeof s !== 'object') continue
      const r = s as Record<string, unknown>
      let from = sanitizeDate(r.from)
      let to = sanitizeDate(r.to)
      const yf = dateYear(from)
      const yt = dateYear(to)
      if (yf != null && yt != null && yt < yf) [from, to] = [to, from]
      raw.push({ from, to, rate: sanitizeRate(r.rate) })
      if (raw.length >= AGING_SPANS_MAX * 2) break
    }
  }
  const lo = (s: AgingSpan) => dateYear(s.from) ?? -Infinity
  const hi = (s: AgingSpan) => dateYear(s.to) ?? Infinity
  raw.sort((a, b) => lo(a) - lo(b))
  const spans: AgingSpan[] = []
  let edge = -Infinity
  let edgeDate: DateValue | null = null
  for (const s of raw) {
    if (edge === Infinity) break
    let start = lo(s)
    let from = s.from
    if (start < edge) {
      start = edge
      from = edgeDate
    }
    const end = hi(s)
    if (!(end > start)) continue
    spans.push({ from, to: s.to, rate: s.rate })
    edge = end
    edgeDate = s.to
    if (spans.length >= AGING_SPANS_MAX) break
  }
  const st = finite(o.stopAt)
  const stopAt = st == null ? null : Math.round(clamp(st, 0, AGING_STOP_MAX) * 10) / 10
  return { spans, stopAt }
}

/** The aging an anomaly applies: its own `aging`, else the kind's default
 *  (the undying stop at IMMORTAL_STOP_AT). Kinds outside AGING_KINDS: none. */
export function agingOf(a: Pick<Anomaly, 'kind'> & { aging?: AnomalyAging | null }): AnomalyAging {
  if (!agingApplies(a.kind)) return { spans: [], stopAt: null }
  if (a.aging) return a.aging
  return { spans: [], stopAt: a.kind === 'immortal' ? IMMORTAL_STOP_AT : null }
}

// ── The worldline ────────────────────────────────────────────────────────────

/** One linear piece: age = a0 + rate·(c − c0) for calendar c in [c0, c1]
 *  (c1 may be Infinity — a life with no recorded end). */
export interface AgePiece {
  c0: number
  c1: number
  a0: number
  rate: number
  /** Which leg (0 = from birth; +1 per jump taken). */
  leg: number
}

export interface AgeJump {
  /** Calendar year they left / landed. */
  from: number
  to: number
  /** Physical age while jumping (unchanged across it). */
  age: number
  /** Into the past. */
  back: boolean
  /** Never landed: the death fits no leg after it (died in transit). */
  lost: boolean
}

export interface Worldline {
  birth: number
  /** The recorded death (calendar), if any. */
  death: number | null
  /** In personal-time order. */
  pieces: AgePiece[]
  /** The jumps actually taken (personal-time order). */
  jumps: AgeJump[]
  /** Where the life ended (calendar, physical age); null = still going. */
  end: { c: number; a: number } | null
  /** Died in transit (see the rules). */
  lost: boolean
  /** Physical age ever differs from calendar time since birth. */
  altered: boolean
}

export interface WorldlineInput {
  birth: number | null
  death?: number | null
  jumps?: readonly { from: number | null; to: number | null }[]
  spans?: readonly { from: number | null; to: number | null; rate: number }[]
  stopAt?: number | null
}

/** Spans in numbers, sorted and clipped (same rules as sanitizeAging). */
function normalizeSpans(
  spans: WorldlineInput['spans']
): { from: number; to: number; rate: number }[] {
  const list = (spans || [])
    .map((s) => {
      let from = finite(s.from) ?? -Infinity
      let to = finite(s.to) ?? Infinity
      if (to < from) [from, to] = [to, from]
      return { from, to, rate: sanitizeRate(s.rate) }
    })
    .sort((a, b) => a.from - b.from)
  const out: { from: number; to: number; rate: number }[] = []
  let edge = -Infinity
  for (const s of list) {
    const from = Math.max(s.from, edge)
    if (!(s.to > from)) continue
    out.push({ from, to: s.to, rate: s.rate })
    edge = s.to
  }
  return out
}

/** Build a worldline; null without a birth. */
export function buildWorldline(input: WorldlineInput): Worldline | null {
  const b = finite(input.birth)
  if (b == null) return null
  const d = finite(input.death)
  const spans = normalizeSpans(input.spans)
  const stopRaw = finite(input.stopAt)
  const stop = stopRaw == null ? null : Math.max(0, stopRaw)

  // Legs, cut by the jumps actually possible in personal time.
  const legs: { c0: number; c1: number }[] = []
  const taken: { from: number; to: number }[] = []
  let cur = b
  for (const j of input.jumps || []) {
    const f = finite(j.from)
    const t = finite(j.to)
    if (f == null || t == null || f === t || f < cur) continue
    legs.push({ c0: cur, c1: f })
    taken.push({ from: f, to: t })
    cur = t
  }
  legs.push({ c0: cur, c1: Infinity })

  // Death: the last leg that contains it; none = lost in transit.
  let lost = false
  if (d != null) {
    let i = -1
    for (let k = legs.length - 1; k >= 0; k--) {
      if (d >= legs[k].c0 && d <= legs[k].c1) {
        i = k
        break
      }
    }
    if (i >= 0) {
      legs.length = i + 1
      legs[i].c1 = d
      taken.length = i
    } else if (legs.length > 1) {
      legs.pop() // never landed: the life ends at the last departure
      lost = true
    } else {
      legs[0].c1 = b // a death before the birth (bad data): collapse
    }
  }

  // Integrate the age along the legs.
  const rateAt = (c: number) => {
    for (const s of spans) if (c >= s.from && c < s.to) return s.rate
    return 1
  }
  const pieces: AgePiece[] = []
  const jumps: AgeJump[] = []
  let age = 0
  legs.forEach((leg, li) => {
    const cuts = [leg.c0]
    for (const s of spans) {
      if (s.from > leg.c0 && s.from < leg.c1) cuts.push(s.from)
      if (s.to > leg.c0 && s.to < leg.c1) cuts.push(s.to)
    }
    cuts.sort((x, y) => x - y)
    cuts.push(leg.c1)
    for (let k = 0; k + 1 < cuts.length; k++) {
      const c0 = cuts[k]
      const c1 = cuts[k + 1]
      if (c1 < c0 || (c1 === c0 && cuts.length > 2)) continue
      let rate = rateAt(Number.isFinite(c1) && c1 > c0 ? (c0 + c1) / 2 : c0)
      if (stop != null && age >= stop) rate = 0
      if (stop != null && rate > 0) {
        const cStop = c0 + (stop - age) / rate
        if (cStop < c1) {
          if (cStop > c0) pieces.push({ c0, c1: cStop, a0: age, rate, leg: li })
          pieces.push({ c0: cStop, c1, a0: stop, rate: 0, leg: li })
          age = stop
          continue
        }
      }
      pieces.push({ c0, c1, a0: age, rate, leg: li })
      if (Number.isFinite(c1)) age += rate * (c1 - c0)
    }
    const j = taken[li]
    if (j) {
      const isLost = lost && li === legs.length - 1
      jumps.push({ from: j.from, to: j.to, age, back: j.to < j.from, lost: isLost })
    }
  })

  let end: Worldline['end'] = null
  if (d != null) {
    const last = pieces[pieces.length - 1]
    end = last ? { c: last.c1, a: pieceAge(last, last.c1) } : { c: b, a: 0 }
  }
  const altered = jumps.length > 0 || pieces.some((p) => p.rate !== 1 && p.c1 > p.c0)
  return { birth: b, death: d, pieces, jumps, end, lost, altered }
}

/** A piece's age at calendar c (clamped into it). */
export function pieceAge(p: AgePiece, c: number): number {
  if (p.rate === 0) return p.a0
  const cc = Number.isFinite(p.c1) ? Math.min(p.c1, Math.max(p.c0, c)) : Math.max(p.c0, c)
  return p.a0 + p.rate * (cc - p.c0)
}

/** Every physical age the person has in calendar year `y` — one per leg they
 *  are present in (most people: zero or one). Personal-time order. */
export function physicalAgesAt(w: Worldline, y: number): number[] {
  const out: number[] = []
  let lastLeg = -1
  for (const p of w.pieces) {
    if (y < p.c0 || y > p.c1) continue
    const a = pieceAge(p, y)
    if (p.leg === lastLeg) out[out.length - 1] = a
    else out.push(a)
    lastLeg = p.leg
  }
  return out
}

/** Physical age in calendar year `y` while present (the latest self when
 *  present twice); null when they aren't there. */
export function physicalAgeAt(w: Worldline, y: number): number | null {
  const all = physicalAgesAt(w, y)
  return all.length ? all[all.length - 1] : null
}

/**
 * The age a reader shows for calendar year `y` (the physical twin of
 * calendar `ageOf`): present → that age; otherwise the age they had last
 * been seen at, by `y` (after death = age at death; skipped forward by a
 * jump = the age they left at); null before they ever appear.
 */
export function ageAt(w: Worldline, y: number): number | null {
  const here = physicalAgeAt(w, y)
  if (here != null) return here
  let best: number | null = null
  for (const p of w.pieces) {
    if (p.c1 <= y) {
      const a = pieceAge(p, p.c1)
      if (best == null || a > best) best = a
    }
  }
  return best
}

/** The first calendar year at which they reach physical age `age` (the
 *  inverse); null if they never do. */
export function calendarYearAtPhysicalAge(w: Worldline, age: number): number | null {
  for (const p of w.pieces) {
    const a1 = Number.isFinite(p.c1) ? pieceAge(p, p.c1) : p.rate > 0 ? Infinity : p.a0
    if (age < p.a0 - 1e-9 || age > a1 + 1e-9) continue
    if (p.rate === 0) return p.c0
    return p.c0 + (age - p.a0) / p.rate
  }
  return null
}

/** Age at death both ways: physical, and calendar (death − birth; negative
 *  when they died in a year before their birth). null while alive. */
export function ageAtDeath(w: Worldline): { physical: number; calendar: number } | null {
  if (!w.end || w.death == null) return null
  return { physical: w.end.a, calendar: w.death - w.birth }
}

/** Physical age at death of a plain (unaltered) life, both ways. */
export function calendarAge(birth: number | null, y: number | null): number | null {
  return birth == null || y == null ? null : y - birth
}

// ── Marks along a lifeline (the Timeline's physical-age ticks) ───────────────

export interface AgeMarks {
  /** A tick every `step` physical years: where (calendar) and which age. */
  ticks: { c: number; a: number; leg: number }[]
  /** Frozen stretches: calendar span at a fixed age. */
  flats: { c0: number; c1: number; a: number; leg: number }[]
  /** Slowed / quickened stretches (rate ≠ 0, ≠ 1). */
  bent: { c0: number; c1: number; rate: number; leg: number }[]
  jumps: AgeJump[]
}

/**
 * Ticks and markers along a worldline. Open-ended pieces are cut at
 * `until` (calendar). At most `max` ticks (a very fast clock never floods).
 */
export function ageMarks(w: Worldline, step = 10, until = Infinity, max = 400): AgeMarks {
  const out: AgeMarks = { ticks: [], flats: [], bent: [], jumps: w.jumps.slice() }
  const s = step > 0 ? step : 10
  for (const p of w.pieces) {
    const c1 = Math.min(p.c1, Math.max(p.c0, until))
    if (!(c1 > p.c0)) continue
    if (p.rate === 0) {
      out.flats.push({ c0: p.c0, c1, a: p.a0, leg: p.leg })
      continue
    }
    if (p.rate !== 1) out.bent.push({ c0: p.c0, c1, rate: p.rate, leg: p.leg })
    const a1 = pieceAge(p, c1)
    for (let k = Math.floor(p.a0 / s) + 1; k * s <= a1 + 1e-9; k++) {
      if (out.ticks.length >= max) return out
      const a = k * s
      out.ticks.push({ c: p.c0 + (a - p.a0) / p.rate, a, leg: p.leg })
    }
  }
  return out
}

/** The worldline as a polyline in (calendar, age) — one run per leg — for
 *  the aging graph. Open pieces end at `until`. */
export function worldlinePath(w: Worldline, until: number): { leg: number; pts: number[] }[] {
  const runs: { leg: number; pts: number[] }[] = []
  for (const p of w.pieces) {
    const c1 = Math.min(p.c1, Math.max(p.c0, until))
    let run = runs[runs.length - 1]
    if (!run || run.leg !== p.leg) {
      run = { leg: p.leg, pts: [p.c0, p.a0] }
      runs.push(run)
    }
    run.pts.push(c1, pieceAge(p, c1))
  }
  return runs
}

// ── From the anomalies ───────────────────────────────────────────────────────

type AnomalyLike = Pick<Anomaly, 'kind' | 'person_ids' | 'jumps'> & {
  aging?: AnomalyAging | null
}
interface PersonLike {
  birth?: DateValue | null
  death?: DateValue | null
}

/** Collect what bends one person's aging from their anomalies: the
 *  traveller's jumps (concatenated in list order), every applicable kind's
 *  spans, and the lowest stop age. */
export function agingInput(person: PersonLike, list: readonly AnomalyLike[]): WorldlineInput {
  const jumps: { from: number | null; to: number | null }[] = []
  const spans: { from: number | null; to: number | null; rate: number }[] = []
  let stopAt: number | null = null
  for (const a of list) {
    if (a.kind === 'time_traveler') {
      for (const j of a.jumps || []) jumps.push({ from: dateYear(j.from), to: dateYear(j.to) })
    }
    if (!agingApplies(a.kind)) continue
    const g = agingOf(a)
    for (const s of g.spans)
      spans.push({ from: dateYear(s.from), to: dateYear(s.to), rate: s.rate })
    if (g.stopAt != null) stopAt = stopAt == null ? g.stopAt : Math.min(stopAt, g.stopAt)
  }
  return {
    birth: dateYear(person.birth),
    death: dateYear(person.death),
    jumps,
    spans,
    stopAt
  }
}

/** One person's worldline from their anomalies; null when their aging is
 *  ordinary (no birth, or nothing bends it within their life). */
export function worldlineFor(person: PersonLike, list: readonly AnomalyLike[]): Worldline | null {
  if (!list.some((a) => a.kind === 'time_traveler' || agingApplies(a.kind))) return null
  const w = buildWorldline(agingInput(person, list))
  return w && w.altered ? w : null
}

/** personId → worldline, for everyone whose aging is bent. `get` resolves
 *  a person by id (persons not found are skipped). */
export function worldlineIndex(
  get: (id: string) => PersonLike | null | undefined,
  anomalies: readonly AnomalyLike[]
): Map<string, Worldline> {
  const byPerson = new Map<string, AnomalyLike[]>()
  for (const a of anomalies) {
    if (a.kind !== 'time_traveler' && !agingApplies(a.kind)) continue
    // single-member kinds: the first member is the one who ages differently
    const id = a.person_ids[0]
    if (!id) continue
    const arr = byPerson.get(id)
    if (arr) arr.push(a)
    else byPerson.set(id, [a])
  }
  const out = new Map<string, Worldline>()
  for (const [id, list] of byPerson) {
    const p = get(id)
    if (!p) continue
    const w = worldlineFor(p, list)
    if (w) out.set(id, w)
  }
  return out
}

// ── Rebirth ──────────────────────────────────────────────────────────────────

export interface RebirthLink {
  /** The reborn anomaly's id. */
  id: string
  /** 0-based position of this life. */
  index: number
  /** All lives in order. */
  lives: string[]
  prev: string | null
  next: string | null
}

/** The rebirth chains a person is part of (a soul's lives, in order). */
export function rebirthLinks(
  personId: string,
  anomalies: readonly Pick<Anomaly, 'id' | 'kind' | 'person_ids'>[]
): RebirthLink[] {
  const out: RebirthLink[] = []
  for (const a of anomalies) {
    if (a.kind !== 'reborn') continue
    const i = a.person_ids.indexOf(personId)
    if (i < 0) continue
    out.push({
      id: a.id,
      index: i,
      lives: a.person_ids.slice(),
      prev: i > 0 ? a.person_ids[i - 1] : null,
      next: i < a.person_ids.length - 1 ? a.person_ids[i + 1] : null
    })
  }
  return out
}
