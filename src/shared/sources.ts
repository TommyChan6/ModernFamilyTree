// Sources & citations + confidence — where a fact came from and how sure we are.
//
// A Source is a project-scoped record (a census sheet, a church register, a
// letter, an interview, a website, a canon text…). Trait values (FieldValue)
// and relationships cite sources by id (`source_ids`) and may state a
// `confidence` 0..1 (null = unstated, read as certain).
//
// The rules (pinned by tests/sources.test.js):
//   - Every write goes through applySourcePatch (fields cleaned and capped,
//     kind / reliability from the catalogs, http(s) URLs only).
//   - `source_ids` keep only ids of sources in the same project, deduped, in
//     order, at most MAX_CITATIONS. A missing field = no citations.
//   - `confidence` is clamped to 0..1; anything at or above CERTAIN_AT is
//     stored as null — "certain" and "unstated" read the same everywhere.
//   - Deleting a source removes it from every citation (`uncite`), in the
//     same write (one undo step).
//
// Pure helpers over plain rows — no DB, no env — shared by dbCore's sources:*
// channels, the project-file import and the renderer (chips, lens, footers).
import type { FieldValue, Relationship, Source } from './types'

/** Kinds of source (ids are stored; labels are translated at render time
 *  under `sources.kind.<id>`; icons are app icon names). */
export const SOURCE_KINDS = [
  { id: 'document', icon: 'file-text' },
  { id: 'census', icon: 'clipboard-list' },
  { id: 'church', icon: 'church' },
  { id: 'civil', icon: 'landmark' },
  { id: 'letter', icon: 'mail' },
  { id: 'interview', icon: 'mic' },
  { id: 'website', icon: 'globe' },
  { id: 'book', icon: 'book-open' },
  { id: 'photo', icon: 'image' },
  { id: 'oral', icon: 'message-circle' },
  { id: 'canon', icon: 'scroll-text' },
  { id: 'other', icon: 'quote' }
] as const
export type SourceKind = (typeof SOURCE_KINDS)[number]['id']
const KIND_IDS = new Set<string>(SOURCE_KINDS.map((k) => k.id))

/** Primary = made at the time by a witness; secondary = later account;
 *  derivative = a copy / index / transcription. '' = not assessed. */
export const SOURCE_RELIABILITY = ['primary', 'secondary', 'derivative'] as const
export type SourceReliability = (typeof SOURCE_RELIABILITY)[number] | ''

export const SOURCE_TITLE_MAX = 200
export const SOURCE_FIELD_MAX = 160
export const SOURCE_NOTE_MAX = 4000
export const SOURCE_URL_MAX = 2000
/** Citations one value / relationship may carry. */
export const MAX_CITATIONS = 24

// ── Confidence ───────────────────────────────────────────────────────────────

/** At or above this a confidence is "certain" (stored as null). */
export const CERTAIN_AT = 0.9

/** The four steps the UI speaks in, strongest first. `value` is what picking
 *  the step stores (certain = null); `min` is where the step starts. Labels
 *  under `sources.conf.<id>`. */
export const CONFIDENCE_STEPS = [
  { id: 'certain', value: null, min: CERTAIN_AT, level: 0 },
  { id: 'probable', value: 0.75, min: 0.625, level: 1 },
  { id: 'possible', value: 0.5, min: 0.375, level: 2 },
  { id: 'speculative', value: 0.25, min: -Infinity, level: 3 }
] as const
export type ConfidenceStep = (typeof CONFIDENCE_STEPS)[number]['id']

/** Clamp to 0..1; null for unstated (null / '' / garbage) and for certain. */
export function clampConfidence(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  const c = Math.min(1, Math.max(0, n))
  return c >= CERTAIN_AT ? null : Math.round(c * 1000) / 1000
}

/** Confidence as a number (unstated = 1). */
export function confidenceOf(c: number | null | undefined): number {
  return c == null || !Number.isFinite(c) ? 1 : Math.min(1, Math.max(0, c))
}

/** Which of the four steps a confidence falls in. */
export function confidenceStep(c: number | null | undefined): ConfidenceStep {
  const v = confidenceOf(c)
  for (const s of CONFIDENCE_STEPS) if (v >= s.min) return s.id
  return 'speculative'
}

/** 0 = certain … 3 = speculative. */
export function confidenceLevel(c: number | null | undefined): number {
  const id = confidenceStep(c)
  return CONFIDENCE_STEPS.find((s) => s.id === id)?.level ?? 0
}

/** Is this stated as less than certain? */
export function isUncertain(c: number | null | undefined): boolean {
  return confidenceOf(c) < CERTAIN_AT
}

/** The weakest (lowest) of several confidences; null when all are certain. */
export function weakest(list: Iterable<number | null | undefined>): number | null {
  let out = 1
  for (const c of list) out = Math.min(out, confidenceOf(c))
  return out >= CERTAIN_AT ? null : out
}

// ── Source rows ──────────────────────────────────────────────────────────────

/** Drop control characters (tab / newline / CR stay — notes are multi-line). */
const stripControls = (s: string): string => {
  let out = ''
  for (const ch of s) {
    const c = ch.charCodeAt(0)
    if (c >= 32 || c === 9 || c === 10 || c === 13) out += ch
  }
  return out
}
const clip = (v: unknown, max: number): string =>
  stripControls(typeof v === 'string' ? v : v == null ? '' : String(v))
    .trim()
    .slice(0, max)
    .trim()

/** One line: whitespace collapsed. */
const line = (v: unknown, max: number): string =>
  clip(v, max * 2)
    .replace(/\s+/g, ' ')
    .slice(0, max)
    .trim()

export function cleanSourceKind(v: unknown): SourceKind {
  return (typeof v === 'string' && KIND_IDS.has(v) ? v : 'document') as SourceKind
}

export function cleanReliability(v: unknown): SourceReliability {
  return typeof v === 'string' && (SOURCE_RELIABILITY as readonly string[]).includes(v)
    ? (v as SourceReliability)
    : ''
}

/** An http(s) URL (a bare "www.…" gets https://), else ''. Never javascript:,
 *  data: or file: — the URL is opened from the library. */
export function cleanSourceUrl(v: unknown): string {
  let s = line(v, SOURCE_URL_MAX)
  if (!s) return ''
  if (/^www\./i.test(s)) s = 'https://' + s
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    return u.href.slice(0, SOURCE_URL_MAX)
  } catch {
    return ''
  }
}

/** A fresh, empty source (the sanitizer fills it in). */
export function blankSource(id: string, projectId: string, now: string): Source {
  return {
    id,
    project_id: projectId,
    title: '',
    kind: 'document',
    author: '',
    date: '',
    url: '',
    repository: '',
    note: '',
    reliability: '',
    created_at: now,
    updated_at: now
  }
}

/** Apply a patch to a source in place (only keys present are touched) and
 *  return it. A source always keeps a title ('Untitled source'). */
export function applySourcePatch(src: Source, patch: Record<string, unknown>): Source {
  if ('title' in patch) src.title = line(patch.title, SOURCE_TITLE_MAX)
  if ('kind' in patch) src.kind = cleanSourceKind(patch.kind)
  if ('author' in patch) src.author = line(patch.author, SOURCE_FIELD_MAX)
  if ('date' in patch) src.date = line(patch.date, 60)
  if ('url' in patch) src.url = cleanSourceUrl(patch.url)
  if ('repository' in patch) src.repository = line(patch.repository, SOURCE_FIELD_MAX)
  if ('note' in patch) src.note = clip(patch.note, SOURCE_NOTE_MAX)
  if ('reliability' in patch) src.reliability = cleanReliability(patch.reliability)
  src.kind = cleanSourceKind(src.kind)
  src.reliability = cleanReliability(src.reliability)
  if (!src.title) src.title = 'Untitled source'
  return src
}

/** Library order: newest first, then title. */
export function compareSources(a: Source, b: Source): number {
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1
  return a.title < b.title ? -1 : a.title > b.title ? 1 : a.id < b.id ? -1 : 1
}

// ── Citations ────────────────────────────────────────────────────────────────

/** A clean citation list: strings that `exists` accepts, deduped, in order,
 *  at most MAX_CITATIONS. */
export function sanitizeSourceIds(v: unknown, exists: (id: string) => boolean): string[] {
  if (!Array.isArray(v)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of v) {
    if (typeof id !== 'string' || seen.has(id) || !exists(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= MAX_CITATIONS) break
  }
  return out
}

type Citable = { source_ids?: string[]; confidence?: number | null }

/** Apply `{ source_ids?, confidence? }` from a patch onto a value / relation
 *  row in place. Keys absent from the patch are left alone. */
export function applyCitationPatch(
  row: Citable,
  patch: Record<string, unknown> | null | undefined,
  exists: (id: string) => boolean
): void {
  if (!patch || typeof patch !== 'object') return
  if ('source_ids' in patch) row.source_ids = sanitizeSourceIds(patch.source_ids, exists)
  if ('confidence' in patch) row.confidence = clampConfidence(patch.confidence)
}

/** Citation ids of a row (legacy rows have none). */
export const citesOf = (row: Citable | null | undefined): string[] =>
  Array.isArray(row?.source_ids) ? (row as { source_ids: string[] }).source_ids : []

/** Take source ids out of every row's citations (mutates; returns the rows
 *  that changed). */
export function uncite<T extends Citable>(rows: Iterable<T>, ids: Iterable<string>): T[] {
  const gone = new Set(ids)
  const changed: T[] = []
  for (const r of rows) {
    const list = citesOf(r)
    if (!list.some((id) => gone.has(id))) continue
    r.source_ids = list.filter((id) => !gone.has(id))
    changed.push(r)
  }
  return changed
}

/** Remap citations through an id map (copy / import); unknown ids drop. */
export function remapSourceIds(ids: unknown, map: Map<string, string>): string[] {
  return sanitizeSourceIds(
    (Array.isArray(ids) ? ids : []).map((id) => (typeof id === 'string' ? map.get(id) : null)),
    () => true
  )
}

/** source id → how many values + relationships cite it. */
export function citationCounts(
  values: Iterable<Citable>,
  relationships: Iterable<Citable>
): Map<string, number> {
  const out = new Map<string, number>()
  const add = (row: Citable) => {
    for (const id of citesOf(row)) out.set(id, (out.get(id) || 0) + 1)
  }
  for (const v of values) add(v)
  for (const r of relationships) add(r)
  return out
}

/**
 * A person's footnotes: every source cited by their values (in the given
 * trait order) and then by their relationships, numbered 1..n in order of
 * first appearance — the profile's "Sources" footer and its [n] chips.
 */
export function personFootnotes(
  values: readonly Pick<FieldValue, 'field_id' | 'source_ids'>[],
  relationships: readonly Pick<Relationship, 'source_ids'>[],
  fieldOrder: (fieldId: string) => number = () => 0
): Map<string, number> {
  const out = new Map<string, number>()
  const sorted = values.slice().sort((a, b) => fieldOrder(a.field_id) - fieldOrder(b.field_id))
  for (const row of [...sorted, ...relationships]) {
    for (const id of citesOf(row)) if (!out.has(id)) out.set(id, out.size + 1)
  }
  return out
}

// ── Library search ───────────────────────────────────────────────────────────

/** Lower-case, accents folded (é → e), whitespace collapsed. */
export function foldText(s: string): string {
  return (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Sources matching every word of `query` in title / author / repository /
 *  date / note / url; title hits first. An empty query returns the list. */
export function searchSources<T extends Source>(list: readonly T[], query: string): T[] {
  const words = foldText(query).split(' ').filter(Boolean)
  if (!words.length) return list.slice()
  const scored: { s: T; score: number; i: number }[] = []
  list.forEach((s, i) => {
    const title = foldText(s.title)
    const rest = foldText([s.author, s.repository, s.date, s.note, s.url].join(' '))
    let score = 0
    for (const w of words) {
      if (title.startsWith(w)) score += 3
      else if (title.includes(w)) score += 2
      else if (rest.includes(w)) score += 1
      else return
    }
    scored.push({ s, score, i })
  })
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.s)
}

/** "Author, Title (date)" — a plain one-line citation (i18n-free). */
export function citationLine(s: Pick<Source, 'title' | 'author' | 'date' | 'repository'>): string {
  const head = [s.author, s.title].filter(Boolean).join(', ')
  const tail = [s.date, s.repository].filter(Boolean).join('; ')
  return tail ? `${head} (${tail})` : head
}
