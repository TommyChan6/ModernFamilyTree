// Smart (derived) tags — pure, platform-free. A tag with `source: 'derived'`
// carries a `rule` (a small set of conditions joined by all / any); its
// members are COMPUTED on read from the people's trait values, life dates and
// bonds, and never stored in `entity_tags`. The store evaluates every smart
// tag at once (`evaluateSmartTags`) and folds the result into its tagsOf /
// membersOf indexes, so every view that shows tags shows smart ones too.
//
// A condition names a trait (`fieldId` = a FieldDef id) or a built-in
// (`fieldId` starting with '@'): birth decade, alive in a year, generation,
// has a relationship of a type, member of another tag. Ops are per trait type
// (OPS_BY_KIND). Anything that no longer resolves — a deleted trait or
// option, an op that doesn't fit the trait's type after a type change —
// evaluates false and never throws; `conditionIssue` names the problem for
// the editor.

import type { DateValue, FieldType, Timeframe } from './types'
import { buildHistory, entryAt, hasValue, moreCurrent, type History } from './timeframes'

export type SmartMatch = 'all' | 'any'

export type SmartOp =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'any_of'
  | 'none_of'
  | 'is_true'
  | 'is_false'
  | 'range'
  | 'gt'
  | 'lt'
  | 'before'
  | 'after'
  | 'set'
  | 'unset'
  | 'is'
  | 'has'
  | 'has_not'
  | 'in'
  | 'not_in'

export interface SmartCondition {
  id: string
  /** A FieldDef id, or a built-in key from SMART_BUILTINS ('@…'). */
  fieldId: string
  op: SmartOp
  /** Shape per op: string (text ops, @relType, @tag), string[] (any_of /
   *  none_of), number (equals / gt / lt / before / after / is), or
   *  { min, max } (range; either end may be null). */
  value?: unknown
}

export interface SmartRule {
  match: SmartMatch
  conditions: SmartCondition[]
  /** "Follows the Time slider": while time travel is on, traits with
   *  timeframes read their value AS OF the scrubbed year and an alive-in
   *  condition with no year uses that year. Absent / false = now. */
  asOf?: boolean
}

export const SMART_BUILTINS = [
  '@birthDecade',
  '@aliveIn',
  '@generation',
  '@relType',
  '@tag'
] as const
export type SmartBuiltin = (typeof SMART_BUILTINS)[number]

export const MAX_CONDITIONS = 12
const MAX_TEXT = 200
const MAX_LIST = 64

export const isBuiltin = (fieldId: string): fieldId is SmartBuiltin =>
  (SMART_BUILTINS as readonly string[]).includes(fieldId)

/** Which ops each trait type / built-in offers, in menu order. */
export const OPS_BY_KIND: Record<string, SmartOp[]> = {
  text: ['contains', 'equals', 'not_contains', 'set', 'unset'],
  markdown: ['contains', 'not_contains', 'set', 'unset'],
  select: ['any_of', 'none_of', 'set', 'unset'],
  boolean: ['is_true', 'is_false', 'unset'],
  number: ['range', 'equals', 'gt', 'lt', 'set', 'unset'],
  slider: ['range', 'gt', 'lt', 'set', 'unset'],
  number_range: ['range', 'gt', 'lt', 'set', 'unset'],
  date: ['range', 'before', 'after', 'set', 'unset'],
  date_range: ['range', 'before', 'after', 'set', 'unset'],
  '@birthDecade': ['is', 'before', 'after'],
  '@aliveIn': ['is', 'range'],
  '@generation': ['is', 'range'],
  '@relType': ['has', 'has_not'],
  '@tag': ['in', 'not_in']
}
const FALLBACK_OPS: SmartOp[] = ['set', 'unset']

export function opsFor(kind: string): SmartOp[] {
  return OPS_BY_KIND[kind] ?? FALLBACK_OPS
}

/** What value input an op wants (the editor picks its widget from this). */
export type SmartValueKind = 'none' | 'text' | 'options' | 'number' | 'range' | 'key'
export function valueKindOf(op: SmartOp): SmartValueKind {
  switch (op) {
    case 'contains':
    case 'not_contains':
      return 'text'
    case 'any_of':
    case 'none_of':
      return 'options'
    case 'equals':
    case 'gt':
    case 'lt':
    case 'before':
    case 'after':
    case 'is':
      return 'number'
    case 'range':
      return 'range'
    case 'has':
    case 'has_not':
    case 'in':
    case 'not_in':
      return 'key'
    default:
      return 'none'
  }
}

/** valueKindOf for a condition on a trait / built-in of `kind`: `equals` on
 *  a text trait compares text, not a number. */
export function valueKindFor(op: SmartOp, kind: string | null | undefined): SmartValueKind {
  return op === 'equals' && (kind === 'text' || kind === 'markdown') ? 'text' : valueKindOf(op)
}

// ── Sanitizing ───────────────────────────────────────────────────────────────

interface DefLike {
  id: string
  type: FieldType | string
  config?: { options?: Array<{ id: string; label?: string }> } | null
  /** A trait with timeframes may hold several rows per person (timeframes.ts). */
  has_timeframe?: boolean
}

const numOrNull = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** The value an op stores, cleaned; `equals` on a text trait keeps a string. */
function cleanValue(op: SmartOp, raw: unknown, textual: boolean): unknown {
  const kind = valueKindOf(op)
  if (op === 'equals' && textual) return String(raw ?? '').slice(0, MAX_TEXT)
  switch (kind) {
    case 'text':
    case 'key':
      return String(raw ?? '').slice(0, MAX_TEXT)
    case 'options':
      return [
        ...new Set((Array.isArray(raw) ? raw : []).map((v) => String(v)).filter(Boolean))
      ].slice(0, MAX_LIST)
    case 'number':
      return numOrNull(raw)
    case 'range': {
      const o = (raw && typeof raw === 'object' ? raw : {}) as { min?: unknown; max?: unknown }
      let min = numOrNull(o.min)
      let max = numOrNull(o.max)
      if (min != null && max != null && min > max) [min, max] = [max, min]
      return { min, max }
    }
    default:
      return undefined
  }
}

/** The ops a condition may use given the project's defs (a deleted trait
 *  keeps whatever op it had — it evaluates false anyway). */
function kindOf(fieldId: string, defs: Map<string, DefLike> | null): string | null {
  if (isBuiltin(fieldId)) return fieldId
  const def = defs?.get(fieldId)
  return def ? String(def.type) : null
}

/**
 * Clean a raw rule from a payload or a file. Unknown ops fall back to the
 * kind's first op; conditions past MAX_CONDITIONS are dropped; ids are kept
 * (or minted with `makeId`). With `defs` given, an op that doesn't fit the
 * trait's type is replaced by the type's first op. Returns null for
 * non-objects (= "no rule").
 */
export function sanitizeRule(
  raw: unknown,
  defs?: Iterable<DefLike> | null,
  makeId: (i: number) => string = (i) => `c${i}`
): SmartRule | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as { match?: unknown; conditions?: unknown }
  const defMap = defs ? new Map([...defs].map((d) => [d.id, d])) : null
  const conditions: SmartCondition[] = []
  const seen = new Set<string>()
  for (const c of Array.isArray(o.conditions) ? o.conditions : []) {
    if (conditions.length >= MAX_CONDITIONS) break
    if (!c || typeof c !== 'object') continue
    const r = c as Record<string, unknown>
    const fieldId = String(r.fieldId ?? '').slice(0, 64)
    if (!fieldId) continue
    const kind = kindOf(fieldId, defMap)
    const allowed = kind ? opsFor(kind) : null
    let op = String(r.op ?? '') as SmartOp
    if (allowed && !allowed.includes(op)) op = allowed[0]
    if (!allowed && !ALL_OPS.has(op)) op = 'set'
    let id = typeof r.id === 'string' && r.id ? r.id.slice(0, 64) : ''
    if (!id || seen.has(id)) id = makeId(conditions.length)
    seen.add(id)
    const textual = kind === 'text' || kind === 'markdown'
    const cond: SmartCondition = { id, fieldId, op }
    const value = cleanValue(op, r.value, textual)
    if (value !== undefined) cond.value = value
    conditions.push(cond)
  }
  const rule: SmartRule = { match: o.match === 'any' ? 'any' : 'all', conditions }
  if ((o as { asOf?: unknown }).asOf === true) rule.asOf = true
  return rule
}
const ALL_OPS = new Set<string>(Object.values(OPS_BY_KIND).flat())

/** Every trait id a rule reads (for remapping and the "missing" check). */
export function ruleFieldIds(rule: SmartRule | null | undefined): string[] {
  return (rule?.conditions || []).map((c) => c.fieldId).filter((id) => !isBuiltin(id))
}

/**
 * Copy a rule into another project: trait ids through `defIds`, tag ids
 * (@tag) through `tagIds`, custom relationship-type keys through `typeKeys`.
 * Ids with no mapping are kept (they then read as "missing" — never crash).
 */
export function remapRule(
  rule: SmartRule | null | undefined,
  defIds: Map<string, string>,
  tagIds: Map<string, string>,
  typeKeys?: Map<string, string>
): SmartRule | null {
  if (!rule) return null
  return {
    match: rule.match,
    ...(rule.asOf ? { asOf: true } : {}),
    conditions: rule.conditions.map((c) => {
      if (c.fieldId === '@tag') return { ...c, value: tagIds.get(String(c.value)) ?? c.value }
      if (c.fieldId === '@relType')
        return { ...c, value: typeKeys?.get(String(c.value)) ?? c.value }
      if (isBuiltin(c.fieldId)) return { ...c }
      return { ...c, fieldId: defIds.get(c.fieldId) ?? c.fieldId }
    })
  }
}

// ── Evaluation ───────────────────────────────────────────────────────────────

export interface SmartPerson {
  id: string
  birth?: DateValue | null
  death?: DateValue | null
}
export interface SmartValue {
  person_id: string
  field_id: string
  value: unknown
  /** History rows of a trait with timeframes (several per person + trait). */
  id?: string
  timeframe?: Timeframe | null
  created_at?: string
}
export interface SmartRel {
  person_a_id: string
  person_b_id: string
  type: string
}
export interface SmartTagLike {
  id: string
  source?: string
  rule?: SmartRule | null
}
export interface SmartInput {
  persons: readonly SmartPerson[]
  defs: readonly DefLike[]
  values: readonly SmartValue[]
  relationships?: readonly SmartRel[]
  /** rel.type → symmetryRole ('vertical' parent→child, 'horizontal' couple). */
  relTypeRoles?: Map<string, string> | null
  /** The manual membership join. */
  entityTags?: readonly { entity_id: string; tag_id: string }[]
  tags: readonly SmartTagLike[]
  /** "Now" for alive-in with an unknown death (default: this year). */
  refYear?: number
  /** The Time slider's year (whole years) for rules that follow it; null =
   *  time travel off (those rules then read "now"). */
  asOfYear?: number | null
  /** A prebuilt history of one person's temporal trait (the renderer's
   *  useAsOf cache); without it the context builds its own, lazily. */
  historyOf?: (personId: string, fieldId: string) => History | null
}

/** Lazy indexes that don't depend on the as-of year — shared by every
 *  year's context (SmartContext.atYear) so a scrub rebuilds none of them. */
interface SmartCaches {
  byField: Map<string, Map<string, unknown>> | null
  rowsByField: Map<string, Map<string, SmartValue[]>> | null
  histories: Map<string, History | null>
  gens: Map<string, number> | null
  relTypesOf: Map<string, Set<string>> | null
  manual: Map<string, Set<string>> | null
}
const freshCaches = (): SmartCaches => ({
  byField: null,
  rowsByField: null,
  histories: new Map(),
  gens: null,
  relTypesOf: null,
  manual: null
})

/** Does this tag follow the Time slider? */
export const followsTime = (tag: SmartTagLike | null | undefined): boolean =>
  tag?.source === 'derived' && !!tag.rule?.asOf

/** A life with an unknown death counts as alive for at most this many years. */
export const SMART_MAX_AGE = 100

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function isSet(v: unknown): boolean {
  if (v == null) return false
  if (typeof v === 'string') return v.trim() !== ''
  if (Array.isArray(v)) return v.length > 0
  return true
}

const yearOf = (d: unknown): number | null => {
  const y = (d as DateValue | null)?.year
  return typeof y === 'number' && Number.isFinite(y) && y !== 0 ? y : null
}

/** [lo, hi] of an ordered value (numbers, ranges, dates by year), or null. */
export function intervalOf(type: string, v: unknown): [number, number] | null {
  if (v == null) return null
  switch (type) {
    case 'number':
    case 'slider': {
      const n = numOrNull(v)
      return n == null ? null : [n, n]
    }
    case 'number_range': {
      const o = v as { a?: unknown; b?: unknown }
      const a = numOrNull(o.a)
      const b = numOrNull(o.b)
      if (a == null && b == null) return null
      const lo = a ?? b!
      const hi = b ?? a!
      return lo <= hi ? [lo, hi] : [hi, lo]
    }
    case 'date':
    case 'custom_date': {
      const y = yearOf(v)
      return y == null ? null : [y, y]
    }
    case 'date_range':
    case 'custom_date_range': {
      const o = v as { from?: unknown; to?: unknown }
      const a = yearOf(o.from)
      const b = yearOf(o.to)
      if (a == null && b == null) return null
      const lo = a ?? b!
      const hi = b ?? a!
      return lo <= hi ? [lo, hi] : [hi, lo]
    }
    default:
      return null
  }
}

function inRange(iv: [number, number] | null, r: unknown): boolean {
  if (!iv) return false
  const { min, max } = (r || {}) as { min?: number | null; max?: number | null }
  if (min == null && max == null) return true
  if (min != null && iv[1] < min) return false
  if (max != null && iv[0] > max) return false
  return true
}

/** Generation depth per person (0 = founders): the longest parent→child
 *  chain above them; a parentless married-in partner adopts their partner's
 *  depth. Mirrors the Census rule (censusMath.ts). Cycles keep 0. */
export function generationDepths(
  personIds: readonly string[],
  relationships: readonly SmartRel[],
  roleOf: (type: string) => string | undefined
): Map<string, number> {
  const idx = new Map(personIds.map((id, i) => [id, i]))
  const n = personIds.length
  const parents: number[][] = Array.from({ length: n }, () => [])
  const children: number[][] = Array.from({ length: n }, () => [])
  const partners: number[][] = Array.from({ length: n }, () => [])
  for (const r of relationships) {
    const a = idx.get(r.person_a_id)
    const b = idx.get(r.person_b_id)
    if (a == null || b == null || a === b) continue
    const role = roleOf(r.type)
    if (role === 'vertical') {
      parents[b].push(a)
      children[a].push(b)
    } else if (role === 'horizontal') {
      partners[a].push(b)
      partners[b].push(a)
    }
  }
  const gen = new Int32Array(n)
  const indeg = new Int32Array(n)
  for (let i = 0; i < n; i++) indeg[i] = parents[i].length
  const order: number[] = []
  for (let i = 0; i < n; i++) if (indeg[i] === 0) order.push(i)
  for (let h = 0; h < order.length; h++) {
    for (const c of children[order[h]]) if (--indeg[c] === 0) order.push(c)
  }
  const relax = (): void => {
    for (const u of order) for (const c of children[u]) if (gen[u] + 1 > gen[c]) gen[c] = gen[u] + 1
  }
  relax()
  let moved = false
  for (let i = 0; i < n; i++) {
    if (parents[i].length || !partners[i].length) continue
    let g = gen[i]
    for (const p of partners[i]) if (parents[p].length && gen[p] > g) g = gen[p]
    if (g !== gen[i]) {
      gen[i] = g
      moved = true
    }
  }
  if (moved) relax()
  const out = new Map<string, number>()
  personIds.forEach((id, i) => out.set(id, gen[i]))
  return out
}

const defaultRole = (t: string): string =>
  t === 'parent_child' || t === 'adopted' ? 'vertical' : t === 'spouse' ? 'horizontal' : 'none'

/**
 * A reusable evaluation context over one snapshot of the data: indexes are
 * built lazily (generations only when a rule asks for them, and so on), so
 * evaluating many tags — or the editor's live preview, many times — stays
 * cheap. Not reactive: build a new one when the data changes.
 */
export class SmartContext {
  private readonly input: SmartInput
  private readonly defs: Map<string, DefLike>
  private readonly c: SmartCaches
  private readonly tagById: Map<string, SmartTagLike>
  private readonly tagMembers = new Map<string, Set<string>>()
  private readonly inProgress = new Set<string>()
  readonly refYear: number

  /** The Time slider's year for rules that follow it (null = now). */
  readonly asOfYear: number | null

  constructor(input: SmartInput, caches?: SmartCaches) {
    this.input = input
    this.c = caches ?? freshCaches()
    this.defs = new Map(input.defs.map((d) => [d.id, d]))
    this.tagById = new Map(input.tags.map((t) => [t.id, t]))
    this.refYear = input.refYear ?? new Date().getFullYear()
    this.asOfYear = input.asOfYear ?? null
  }

  /** The same data as of another year: shares every year-free index. */
  atYear(year: number | null): SmartContext {
    return new SmartContext({ ...this.input, asOfYear: year }, this.c)
  }

  /** Each person's CURRENT value per trait. A trait with timeframes may have
   *  several rows per person — the current entry wins (timeframes.ts), so a
   *  master smith who was once an apprentice is not an apprentice now. */
  private valuesFor(fieldId: string): Map<string, unknown> {
    if (!this.c.byField) {
      const best = new Map<string, Map<string, SmartValue>>()
      for (const v of this.input.values) {
        let m = best.get(v.field_id)
        if (!m) best.set(v.field_id, (m = new Map()))
        const prev = m.get(v.person_id)
        m.set(v.person_id, prev ? moreCurrent(timed(prev), timed(v)).row : v)
      }
      this.c.byField = new Map()
      for (const [fid, m] of best) {
        const out = new Map<string, unknown>()
        for (const [pid, row] of m) out.set(pid, hasValue(row) ? row.value : null)
        this.c.byField.set(fid, out)
      }
    }
    return this.c.byField.get(fieldId) ?? EMPTY
  }

  /** A temporal trait's value in force at `year` (null = a gap). */
  private valueAt(personId: string, fieldId: string, year: number): unknown {
    const key = personId + '\u0000' + fieldId
    let h = this.c.histories.get(key)
    if (h === undefined) {
      h = this.input.historyOf ? this.input.historyOf(personId, fieldId) : null
      if (!this.input.historyOf) {
        if (!this.c.rowsByField) {
          this.c.rowsByField = new Map()
          for (const v of this.input.values) {
            let m = this.c.rowsByField.get(v.field_id)
            if (!m) this.c.rowsByField.set(v.field_id, (m = new Map()))
            const list = m.get(v.person_id)
            if (list) list.push(v)
            else m.set(v.person_id, [v])
          }
        }
        const rows = this.c.rowsByField.get(fieldId)?.get(personId)
        h = rows?.length ? buildHistory(rows.map((r) => timed(r))) : null
      }
      this.c.histories.set(key, h)
    }
    if (!h) return null
    const e = entryAt(h, year)
    return e && hasValue(e) ? e.value : null
  }

  private generation(personId: string): number | null {
    if (!this.c.gens) {
      const roles = this.input.relTypeRoles
      this.c.gens = generationDepths(
        this.input.persons.map((p) => p.id),
        this.input.relationships || [],
        (t) => roles?.get(t) ?? defaultRole(t)
      )
    }
    return this.c.gens.get(personId) ?? null
  }

  private relTypes(personId: string): Set<string> {
    if (!this.c.relTypesOf) {
      this.c.relTypesOf = new Map()
      for (const r of this.input.relationships || []) {
        for (const id of [r.person_a_id, r.person_b_id]) {
          let s = this.c.relTypesOf.get(id)
          if (!s) this.c.relTypesOf.set(id, (s = new Set()))
          s.add(r.type)
        }
      }
    }
    return this.c.relTypesOf.get(personId) ?? EMPTY_SET
  }

  /** Members of any tag: manual rows for manual tags, the rule for smart
   *  ones (memoized; a cycle of smart tags referring to each other = empty). */
  membersOfTag(tagId: string): Set<string> {
    const tag = this.tagById.get(tagId)
    if (!tag) return EMPTY_SET
    if (tag.source !== 'derived') {
      if (!this.c.manual) {
        this.c.manual = new Map()
        for (const row of this.input.entityTags || []) {
          let s = this.c.manual.get(row.tag_id)
          if (!s) this.c.manual.set(row.tag_id, (s = new Set()))
          s.add(row.entity_id)
        }
      }
      return this.c.manual.get(tagId) ?? EMPTY_SET
    }
    const done = this.tagMembers.get(tagId)
    if (done) return done
    if (this.inProgress.has(tagId)) return EMPTY_SET
    this.inProgress.add(tagId)
    const out = new Set(this.members(tag.rule))
    this.inProgress.delete(tagId)
    this.tagMembers.set(tagId, out)
    return out
  }

  /** Does one person meet one condition? Never throws. `year` = the as-of
   *  year when the rule follows the Time slider (null = now). */
  test(c: SmartCondition, p: SmartPerson, year: number | null = null): boolean {
    switch (c.fieldId) {
      case '@birthDecade': {
        const y = yearOf(p.birth)
        const d = numOrNull(c.value)
        if (y == null || d == null) return false
        const dec = Math.floor(y / 10) * 10
        const at = Math.floor(d / 10) * 10
        return c.op === 'before' ? dec < at : c.op === 'after' ? dec > at : dec === at
      }
      case '@aliveIn': {
        const b = yearOf(p.birth)
        if (b == null) return false
        let d = yearOf(p.death)
        if (d == null) d = Math.min(b + SMART_MAX_AGE, Math.max(b, this.refYear))
        if (c.op === 'range') return inRange([b, d], c.value)
        // No year given: the Time slider's year when the rule follows it,
        // else this year ("alive now").
        const y = numOrNull(c.value) ?? (c.op === 'is' && year != null ? year : null)
        return y != null && b <= y && y <= d
      }
      case '@generation': {
        const g = this.generation(p.id)
        if (g == null) return false
        const shown = g + 1 // generations read 1-based in the UI
        if (c.op === 'range') return inRange([shown, shown], c.value)
        return shown === numOrNull(c.value)
      }
      case '@relType': {
        const has = this.relTypes(p.id).has(String(c.value ?? ''))
        return c.op === 'has_not' ? !has : has
      }
      case '@tag': {
        const tagId = String(c.value ?? '')
        if (!this.tagById.has(tagId)) return false
        const inIt = this.membersOfTag(tagId).has(p.id)
        return c.op === 'not_in' ? !inIt : inIt
      }
    }
    const def = this.defs.get(c.fieldId)
    if (!def) return false // a deleted trait matches nobody
    if (!opsFor(String(def.type)).includes(c.op)) return false // op left over from a type change
    const v =
      year != null && def.has_timeframe
        ? this.valueAt(p.id, def.id, year)
        : (this.valuesFor(def.id).get(p.id) ?? null)
    return testValue(def, c, v)
  }

  /** Everyone a rule selects, in `persons` order. Empty rule → nobody. */
  members(rule: SmartRule | null | undefined): string[] {
    const conds = rule?.conditions || []
    if (!conds.length) return []
    const any = rule!.match === 'any'
    // A rule that follows the slider reads the scrubbed year — or, with time
    // travel off, "now" (an alive-in with no year then means this year).
    const year = rule!.asOf ? (this.asOfYear ?? this.refYear) : null
    const temporalYear = rule!.asOf ? this.asOfYear : null
    const out: string[] = []
    for (const p of this.input.persons) {
      let ok = !any
      for (const c of conds) {
        const hit = this.test(c, p, c.fieldId === '@aliveIn' ? year : temporalYear)
        if (any && hit) {
          ok = true
          break
        }
        if (!any && !hit) {
          ok = false
          break
        }
      }
      if (ok) out.push(p.id)
    }
    return out
  }
}
const EMPTY = new Map<string, unknown>()
const EMPTY_SET: Set<string> = new Set()

/** A value row as a timeframes.ts entry (rows without history info are
 *  open-ended: the later one wins, as before). */
interface TimedRow {
  id: string
  value: unknown
  timeframe: Timeframe | null
  created_at?: string
  row: SmartValue
}
function timed(v: SmartValue): TimedRow {
  return {
    id: v.id ?? '',
    value: v.value,
    timeframe: v.timeframe ?? null,
    created_at: v.created_at,
    row: v
  }
}

/** One trait condition against one (raw) value. */
export function testValue(def: DefLike, c: SmartCondition, v: unknown): boolean {
  const type = String(def.type)
  switch (c.op) {
    case 'set':
      return isSet(v)
    case 'unset':
      return !isSet(v)
    case 'is_true':
      return v === true
    case 'is_false':
      return v === false
    case 'contains':
    case 'not_contains': {
      const needle = fold(String(c.value ?? ''))
      const hay = typeof v === 'string' ? fold(v) : ''
      const hit = needle !== '' && hay.includes(needle)
      if (c.op === 'contains') return hit
      // "doesn't contain" needs something to compare: an empty needle or a
      // non-text trait matches nobody rather than everybody.
      return needle !== '' && typeof v === 'string' && !hit
    }
    case 'any_of':
    case 'none_of': {
      const options = new Set((def.config?.options || []).map((o) => o.id))
      const picked = (Array.isArray(c.value) ? c.value : []).filter((id) => options.has(String(id)))
      if (!picked.length) return false // every picked option was deleted
      const hit = v != null && picked.includes(String(v))
      return c.op === 'any_of' ? hit : v != null && !hit
    }
    case 'equals': {
      if (type === 'text' || type === 'markdown') {
        const want = fold(String(c.value ?? ''))
        return want !== '' && typeof v === 'string' && fold(v) === want
      }
      const n = numOrNull(c.value)
      const iv = intervalOf(type, v)
      return n != null && !!iv && iv[0] === n && iv[1] === n
    }
    case 'range':
      return inRange(intervalOf(type, v), c.value)
    case 'gt':
    case 'after': {
      const n = numOrNull(c.value)
      const iv = intervalOf(type, v)
      return n != null && !!iv && iv[1] > n
    }
    case 'lt':
    case 'before': {
      const n = numOrNull(c.value)
      const iv = intervalOf(type, v)
      return n != null && !!iv && iv[0] < n
    }
    default:
      return false
  }
}

/** Every smart tag's members (tagId → person ids, in `persons` order).
 *  Manual tags are not in the result. */
export function evaluateSmartTags(input: SmartInput): Map<string, string[]> {
  const ctx = new SmartContext(input)
  const out = new Map<string, string[]>()
  for (const tag of input.tags) {
    if (tag.source !== 'derived') continue
    out.set(tag.id, [...ctx.membersOfTag(tag.id)])
  }
  return out
}

// ── Editor helpers ───────────────────────────────────────────────────────────

export type ConditionIssue =
  null | 'missingTrait' | 'missingOption' | 'missingTag' | 'badOp' | 'incomplete'

/** What, if anything, keeps a condition from working (for the editor row). */
export function conditionIssue(
  c: SmartCondition,
  defs: ReadonlyMap<string, DefLike>,
  tagIds?: ReadonlySet<string>,
  opts?: { asOf?: boolean }
): ConditionIssue {
  const kind = kindOf(c.fieldId, defs as Map<string, DefLike>)
  if (!kind) return 'missingTrait'
  if (!opsFor(kind).includes(c.op)) return 'badOp'
  const vk = valueKindFor(c.op, kind)
  if (vk === 'options') {
    const def = defs.get(c.fieldId)
    const opts = new Set((def?.config?.options || []).map((o) => o.id))
    const picked = Array.isArray(c.value) ? c.value : []
    if (!picked.length) return 'incomplete'
    if (picked.some((id) => !opts.has(String(id)))) return 'missingOption'
  }
  if (c.fieldId === '@tag' && tagIds && !tagIds.has(String(c.value ?? ''))) {
    return c.value ? 'missingTag' : 'incomplete'
  }
  if ((vk === 'text' || vk === 'key') && !String(c.value ?? '').trim()) return 'incomplete'
  // "Alive in" with no year follows the Time slider when the rule does
  if (vk === 'number' && numOrNull(c.value) == null) {
    return c.fieldId === '@aliveIn' && opts?.asOf ? null : 'incomplete'
  }
  if (vk === 'range') {
    const r = (c.value || {}) as { min?: unknown; max?: unknown }
    if (numOrNull(r.min) == null && numOrNull(r.max) == null) return 'incomplete'
  }
  return null
}

/** A fresh condition for a trait / built-in, with a sensible first value. */
export function newCondition(id: string, fieldId: string, def?: DefLike | null): SmartCondition {
  const kind = isBuiltin(fieldId) ? fieldId : String(def?.type ?? 'text')
  const op = opsFor(kind)[0]
  const c: SmartCondition = { id, fieldId, op }
  const vk = valueKindOf(op)
  if (vk === 'options') c.value = []
  else if (vk === 'range') c.value = { min: null, max: null }
  else if (vk === 'text' || vk === 'key') c.value = ''
  else if (vk === 'number') c.value = null
  return c
}

/** Switch a condition to another op, keeping the value when it still fits. */
export function withOp(c: SmartCondition, op: SmartOp, textual = false): SmartCondition {
  const before = valueKindOf(c.op)
  const after = valueKindOf(op)
  const next: SmartCondition = { id: c.id, fieldId: c.fieldId, op }
  if (before === after && !(op === 'equals' && textual !== (typeof c.value === 'string'))) {
    if (c.value !== undefined) next.value = c.value
    return next
  }
  const v = cleanValue(op, undefined, textual)
  if (v !== undefined) next.value = v
  return next
}

// ── Store glue ───────────────────────────────────────────────────────────────

export interface MembershipRow {
  id: string
  entity_id: string
  tag_id: string
  created_at?: string
  /** true on the synthetic rows of a smart tag. */
  derived?: boolean
}

/**
 * Fold manual join rows and computed smart-tag members into the lookups every
 * view reads: tagsOf (person → tags), membersOf (tag → people) and the merged
 * row list (for code that walks rows, e.g. aura resolution). Manual rows left
 * on a smart tag are ignored — its rule is the only truth.
 */
export function membershipIndex<T extends { id: string; source?: string }>(
  tags: readonly T[],
  entityTags: readonly MembershipRow[],
  smart: Map<string, string[]>
): { tagsOf: Map<string, T[]>; membersOf: Map<string, string[]>; rows: MembershipRow[] } {
  const tagById = new Map(tags.map((t) => [t.id, t]))
  const tagsOf = new Map<string, T[]>()
  const membersOf = new Map<string, string[]>()
  const rows: MembershipRow[] = []
  const add = (entityId: string, tag: T): void => {
    let a = tagsOf.get(entityId)
    if (!a) tagsOf.set(entityId, (a = []))
    a.push(tag)
    let b = membersOf.get(tag.id)
    if (!b) membersOf.set(tag.id, (b = []))
    b.push(entityId)
  }
  for (const row of entityTags) {
    const tag = tagById.get(row.tag_id)
    if (!tag || tag.source === 'derived') continue
    add(row.entity_id, tag)
    rows.push(row)
  }
  for (const [tagId, ids] of smart) {
    const tag = tagById.get(tagId)
    if (!tag) continue
    for (const id of ids) {
      add(id, tag)
      rows.push({ id: `smart:${tagId}:${id}`, entity_id: id, tag_id: tagId, derived: true })
    }
  }
  return { tagsOf, membersOf, rows }
}
