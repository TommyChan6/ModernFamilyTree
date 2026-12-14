// Anomalies — special statuses that bend the ordinary rules of a life: one
// soul in two bodies, a time traveller, a soul living in someone else's body,
// a chain of rebirths, alternate selves, the returned dead, the undying.
// Platform-free (the anomalies:* channels in dbCore.ts AND the views use it):
// the kind catalog, the sanitizer every write goes through, and small pure
// queries (who is anomalous, in what role). Drawing lives in the renderer
// (components/anomalies/). Tests: tests/anomalies.test.js.

import type { Anomaly, AnomalyJump, DateValue } from './types'
import { sanitizeDate } from './chronicle'
import { toOrdinal } from './calendarMath'
import { agingApplies, sanitizeAging } from './physicalAge'

// ── Catalog ───────────────────────────────────────────────────────────────────

/**
 * Each kind: an icon (components/ui/icons.js name), its default colour, how
 * many people it binds (min..max), whether their ORDER means something, the
 * role every member plays (a role key per position; the last one repeats),
 * and which dates it takes — 'jumps' (departure → arrival pairs), 'span'
 * (when … until) or none.
 */
export const ANOMALY_KINDS = [
  {
    id: 'twin_soul',
    icon: 'infinity',
    color: '#5ec8ff',
    min: 2,
    max: 6,
    ordered: false,
    roles: ['body'],
    dates: 'none'
  },
  {
    id: 'time_traveler',
    icon: 'hourglass',
    color: '#f5b544',
    min: 1,
    max: 1,
    ordered: false,
    roles: ['traveler'],
    dates: 'jumps'
  },
  {
    id: 'possession',
    icon: 'ghost',
    color: '#b48cff',
    min: 2,
    max: 2,
    ordered: true,
    roles: ['soul', 'vessel'],
    dates: 'span'
  },
  {
    id: 'reborn',
    icon: 'flame',
    color: '#ff7a45',
    min: 2,
    max: 12,
    ordered: true,
    roles: ['life'],
    dates: 'none'
  },
  {
    id: 'parallel',
    icon: 'flip-horizontal',
    color: '#3fe0c5',
    min: 2,
    max: 6,
    ordered: false,
    roles: ['version'],
    dates: 'none'
  },
  {
    id: 'revenant',
    icon: 'skull',
    color: '#8fe36b',
    min: 1,
    max: 1,
    ordered: false,
    roles: ['revenant'],
    dates: 'span'
  },
  {
    id: 'immortal',
    icon: 'orbit',
    color: '#e8c35a',
    min: 1,
    max: 1,
    ordered: false,
    roles: ['immortal'],
    dates: 'none'
  },
  {
    // Altered aging: frozen in stasis, slowed, quickened or stopped at an age
    // (the spans live in `aging` — shared/physicalAge.ts).
    id: 'stasis',
    icon: 'snowflake',
    color: '#7fb8e8',
    min: 1,
    max: 1,
    ordered: false,
    roles: ['sleeper'],
    dates: 'none'
  }
] as const

export type AnomalyKindId = (typeof ANOMALY_KINDS)[number]['id']
export type AnomalyKind = (typeof ANOMALY_KINDS)[number]
export type AnomalyRole =
  'body' | 'traveler' | 'soul' | 'vessel' | 'life' | 'version' | 'revenant' | 'immortal' | 'sleeper'

const KIND_BY_ID = new Map<string, AnomalyKind>(ANOMALY_KINDS.map((k) => [k.id, k]))
export const ANOMALY_KIND_IDS: readonly AnomalyKindId[] = ANOMALY_KINDS.map((k) => k.id)

/** The kind's catalog entry (unknown ids → twin_soul, never undefined). */
export function anomalyKind(id: string | null | undefined): AnomalyKind {
  return KIND_BY_ID.get(String(id || '')) || ANOMALY_KINDS[0]
}
export function isAnomalyKind(id: unknown): id is AnomalyKindId {
  return KIND_BY_ID.has(String(id))
}

/** Swatches offered in the editor (each reads on light and dark grounds). */
export const ANOMALY_COLORS = [
  '#5ec8ff',
  '#f5b544',
  '#b48cff',
  '#ff7a45',
  '#3fe0c5',
  '#8fe36b',
  '#e8c35a',
  '#ff5c8a',
  '#6c8ef5',
  '#c0c6d8'
]

export const ANOMALY_NAME_MAX = 80
export const ANOMALY_NOTE_MAX = 2000
export const ANOMALY_JUMPS_MAX = 12

// ── Sanitizer (every anomalies:* write passes through it) ─────────────────────

const HEX = /^#[0-9a-f]{6}$/i
const str = (v: unknown, max: number) =>
  String(v ?? '')
    .trim()
    .slice(0, max)

export function blankAnomaly(id: string, projectId: string, now: string): Anomaly {
  return {
    id,
    project_id: projectId,
    kind: 'twin_soul',
    name: '',
    person_ids: [],
    color: '',
    jumps: [],
    when: null,
    until: null,
    aging: null,
    note: '',
    created_at: now,
    updated_at: now
  }
}

/** A list of departure → arrival pairs from a form; a pair with neither date
 *  is dropped. A jump may run BACKWARDS (to the past) — never reordered. */
export function sanitizeJumps(v: unknown): AnomalyJump[] {
  if (!Array.isArray(v)) return []
  const out: AnomalyJump[] = []
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue
    const o = raw as Record<string, unknown>
    const from = sanitizeDate(o.from)
    const to = sanitizeDate(o.to)
    if (!from && !to) continue
    out.push({ from, to })
    if (out.length >= ANOMALY_JUMPS_MAX) break
  }
  return out
}

/**
 * Apply a (partial) payload onto a record, sanitizing every field.
 * `personExists` filters members down to real people of the project; the
 * member list is cut to the kind's maximum. Fields a kind doesn't use are
 * cleared, so a changed kind never keeps stale dates around.
 */
export function applyAnomalyPatch(
  a: Anomaly,
  data: Record<string, unknown>,
  personExists: (id: string) => boolean
): Anomaly {
  if ('kind' in data && isAnomalyKind(data.kind)) a.kind = data.kind
  const kind = anomalyKind(a.kind)
  if ('name' in data) a.name = str(data.name, ANOMALY_NAME_MAX)
  if ('color' in data) a.color = HEX.test(String(data.color)) ? String(data.color) : ''
  if ('note' in data) a.note = str(data.note, ANOMALY_NOTE_MAX)
  if ('person_ids' in data) {
    const list = Array.isArray(data.person_ids) ? data.person_ids : []
    a.person_ids = [...new Set(list.map(String))].filter(personExists)
  }
  a.person_ids = a.person_ids.slice(0, kind.max)
  if ('jumps' in data) a.jumps = sanitizeJumps(data.jumps)
  if ('when' in data) a.when = sanitizeDate(data.when)
  if ('until' in data) a.until = sanitizeDate(data.until)
  // A span runs forward (a reversed one is a typo, not intent).
  const ow = toOrdinal(a.when)
  const ou = toOrdinal(a.until)
  if (ow != null && ou != null && ou < ow) [a.when, a.until] = [a.until, a.when]
  if (kind.dates !== 'jumps') a.jumps = []
  if (kind.dates !== 'span') {
    a.when = null
    a.until = null
  }
  // Physical-age overrides: single-person kinds only (physicalAge.ts).
  if ('aging' in data) a.aging = sanitizeAging(data.aging)
  if (!agingApplies(a.kind)) a.aging = null
  return a
}

/** Why an anomaly can't be saved as it stands ('' = it can). */
export function anomalyProblem(a: Pick<Anomaly, 'kind' | 'person_ids'>): '' | 'too_few' {
  return a.person_ids.length < anomalyKind(a.kind).min ? 'too_few' : ''
}

// ── Queries ───────────────────────────────────────────────────────────────────

/** The role a member plays, by its position in the list. */
export function anomalyRole(a: Pick<Anomaly, 'kind'>, index: number): AnomalyRole {
  const roles = anomalyKind(a.kind).roles as readonly AnomalyRole[]
  return roles[Math.min(index, roles.length - 1)]
}

/** personId → the anomalies they belong to (in list order). */
export function anomalyIndex(list: readonly Anomaly[]): Map<string, Anomaly[]> {
  const out = new Map<string, Anomaly[]>()
  for (const a of list) {
    for (const id of a.person_ids) {
      const arr = out.get(id)
      if (arr) {
        if (!arr.includes(a)) arr.push(a)
      } else out.set(id, [a])
    }
  }
  return out
}

/** The display colour: the anomaly's own, else its kind's. */
export function anomalyColor(a: Pick<Anomaly, 'kind' | 'color'>): string {
  return a.color && HEX.test(a.color) ? a.color : anomalyKind(a.kind).color
}

/**
 * Remove people from every anomaly (a person was deleted). Anomalies left
 * with fewer members than their kind needs are returned in `dropped` — the
 * caller deletes them (a twin soul with one body left is no longer one).
 */
export function dropMembers(
  list: Anomaly[],
  personIds: Iterable<string>
): { changed: Anomaly[]; dropped: Anomaly[] } {
  const gone = new Set(personIds)
  const changed: Anomaly[] = []
  const dropped: Anomaly[] = []
  for (const a of list) {
    if (!a.person_ids.some((id) => gone.has(id))) continue
    a.person_ids = a.person_ids.filter((id) => !gone.has(id))
    if (anomalyProblem(a)) dropped.push(a)
    else changed.push(a)
  }
  return { changed, dropped }
}

/** Stable order for lists: by kind (catalog order), then name, then creation. */
export function compareAnomalies(a: Anomaly, b: Anomaly): number {
  const ka = ANOMALY_KIND_IDS.indexOf(a.kind as AnomalyKindId)
  const kb = ANOMALY_KIND_IDS.indexOf(b.kind as AnomalyKindId)
  if (ka !== kb) return ka - kb
  if (a.name !== b.name) return a.name < b.name ? -1 : 1
  return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1
}

/** A year (number) from a DateValue, or null. */
export const yearOf = (d: DateValue | null | undefined): number | null =>
  d && Number.isFinite(d.year as number) ? (d.year as number) : null

/**
 * The time traveller's path through the years as display segments: where
 * each jump leaves and where it lands (years; null = unknown). Jumps with
 * neither end known are skipped. `back` = it travels into the past.
 */
export function jumpSegments(
  a: Pick<Anomaly, 'jumps'>
): { from: number | null; to: number | null; back: boolean }[] {
  return a.jumps
    .map((j) => {
      const from = yearOf(j.from)
      const to = yearOf(j.to)
      return { from, to, back: from != null && to != null && to < from }
    })
    .filter((s) => s.from != null || s.to != null)
}
