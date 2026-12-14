// Trait menu verbs that reshape a whole FieldDef — pure, platform-free:
//  • "Change type": the safe conversions between trait types (text ↔ select,
//    number ↔ slider ↔ number range, date ↔ date range, text → number where it
//    parses), planned up front so the UI can list every value that would be
//    lost or approximated BEFORE anything is written (`planTypeChange`), then
//    applied as one atomic write (`applyTypeChange`, the fields:changeType
//    channel — one undo step).
//  • "Default value": the value a new person starts with (`cleanDefault`,
//    `defaultsFor` — persons:create / createMany pre-fill it).

import type { DB, Env, FieldConfig, FieldDef, FieldType, SelectOption } from './types'
import {
  coerceValue,
  defsForProject,
  formatValue,
  recomputeSnapshots,
  sanitizeConfig,
  slotAccepts
} from './fields'
import { sanitizeTraitAuras } from './auras'
import { loreToText, textToLore, type LoreResolve } from './lore'

/** Which types each type may turn into (before the slot narrows it). */
export const TYPE_CONVERSIONS: Partial<Record<FieldType, FieldType[]>> = {
  text: ['select', 'number', 'markdown'],
  markdown: ['text'],
  select: ['text'],
  number: ['slider', 'number_range', 'text'],
  slider: ['number', 'number_range'],
  number_range: ['number', 'slider'],
  date: ['date_range'],
  date_range: ['date']
}

/** A select made from text keeps at most this many options; the rarest
 *  values past it don't convert (they're listed as lost). */
export const MAX_DERIVED_OPTIONS = 60

type DefShape = Pick<FieldDef, 'type' | 'config' | 'slot' | 'unit' | 'label'>

/** The types this def may change to (a slotted def stays within its slot). */
export function conversionTargets(def: Pick<FieldDef, 'type' | 'slot'>): FieldType[] {
  const list = TYPE_CONVERSIONS[def.type] || []
  return def.slot ? list.filter((t) => slotAccepts(def.slot!, t)) : [...list]
}

export function canConvert(def: Pick<FieldDef, 'type' | 'slot'>, to: FieldType): boolean {
  return conversionTargets(def).includes(to)
}

// ── per-value conversion ─────────────────────────────────────────────────────

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

const EXACT_NUMBER = /^[-+]?\d+(?:[.,]\d+)?$/
const LEADING_NUMBER = /^[-+]?\d+(?:[.,]\d+)?/

const fold = (s: string): string => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

function slugId(label: string, taken: Set<string>): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'opt'
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  taken.add(id)
  return id
}

function sameDate(a: unknown, b: unknown): boolean {
  const x = a as { year?: unknown; month?: unknown; day?: unknown } | null
  const y = b as { year?: unknown; month?: unknown; day?: unknown } | null
  return (
    !!x &&
    !!y &&
    x.year === y.year &&
    (x.month ?? null) === (y.month ?? null) &&
    (x.day ?? null) === (y.day ?? null)
  )
}

/** One converted value: `value` (null = lost) and whether it's exact. */
interface Converted {
  value: unknown
  exact: boolean
}

/**
 * Convert one already-coerced value of `from` into `to` (whose config is
 * `toConfig`). `optionOf` maps a text to its select option id (text → select).
 */
function convertOne(
  from: DefShape,
  to: FieldType,
  toConfig: FieldConfig,
  value: unknown,
  optionOf: (text: string) => string | null,
  resolve?: LoreResolve
): Converted {
  if (value == null) return { value: null, exact: true }
  const target = { type: to, config: toConfig } as FieldDef
  const done = (v: unknown, exact = true): Converted => {
    const c = coerceValue(target, v)
    return { value: c, exact: exact && c != null }
  }
  switch (`${from.type}>${to}`) {
    case 'text>select': {
      const id = optionOf(String(value))
      return id ? done(id) : { value: null, exact: false }
    }
    case 'select>text': {
      const opt = (from.config.options || []).find((o) => o.id === value)
      return opt ? done(opt.label) : { value: null, exact: false }
    }
    case 'text>number': {
      const s = String(value).trim().replace(/\s+/g, '')
      if (EXACT_NUMBER.test(s)) return done(Number(s.replace(',', '.')))
      const m = LEADING_NUMBER.exec(s)
      return m ? done(Number(m[0].replace(',', '.')), false) : { value: null, exact: false }
    }
    case 'number>text':
      return done(String(value))
    case 'text>markdown':
      return done(textToLore(value))
    case 'markdown>text': {
      // Links become their names, emphasis is dropped: exact only when the
      // page was plain text to begin with.
      const plain = loreToText(value, resolve)
      return done(plain, plain === String(value))
    }
    case 'number>number_range':
    case 'slider>number_range':
      return done({ a: value, b: value })
    case 'number>slider': {
      const n = num(value)!
      const c = coerceValue(target, n) as number | null
      return { value: c, exact: c === n }
    }
    case 'slider>number':
      return done(value)
    case 'number_range>number':
    case 'number_range>slider': {
      const { a, b } = value as { a: number | null; b: number | null }
      const mid = a != null && b != null ? (a + b) / 2 : (a ?? b)
      if (mid == null) return { value: null, exact: false }
      const c = coerceValue(target, mid) as number | null
      return { value: c, exact: (a == null || b == null || a === b) && c === mid }
    }
    case 'date>date_range':
      return done({ from: value, to: value })
    case 'date_range>date': {
      const { from: f, to: t } = value as { from: unknown; to: unknown }
      if (f && t && !sameDate(f, t)) {
        const fy = (f as { year: number }).year
        const ty = (t as { year: number }).year
        return done({ year: Math.round((fy + ty) / 2), precision: 'year' }, false)
      }
      return done(f ?? t)
    }
    default:
      return { value: null, exact: false }
  }
}

// ── the plan ─────────────────────────────────────────────────────────────────

export interface ValueRowLike {
  id: string
  person_id: string
  value: unknown
}

export interface LossyRow {
  personId: string
  personName: string
  /** The old value as shown. */
  from: string
  /** The new value as shown, or null when it can't convert (dropped). */
  to: string | null
}

export interface TypeChangePlan {
  from: FieldType
  to: FieldType
  /** The def's config after the change. */
  config: FieldConfig
  /** Values that convert exactly. */
  converted: number
  /** Values that are approximated (to = new text) or lost (to = null). */
  lossy: LossyRow[]
  /** row id → its new value (null = cleared). */
  values: Map<string, unknown>
  /** The converted default value (null = none / lost). */
  defaultValue: unknown
}

/** The new config for `to`, keeping what still means something. Text →
 *  select builds options from the values (most used first). */
function targetConfig(def: DefShape, to: FieldType, texts: string[]): FieldConfig {
  const c = def.config || {}
  const base: FieldConfig = {
    ...(c.min != null ? { min: c.min } : {}),
    ...(c.max != null ? { max: c.max } : {}),
    ...(c.step != null ? { step: c.step } : {}),
    ...(c.slotColor ? { slotColor: c.slotColor } : {})
  }
  if (to === 'select' && def.type === 'text') {
    const counts = new Map<string, { label: string; n: number; first: number }>()
    texts.forEach((raw, i) => {
      const label = raw.trim().replace(/\s+/g, ' ')
      if (!label) return
      const k = fold(label)
      const hit = counts.get(k)
      if (hit) hit.n++
      else counts.set(k, { label, n: 1, first: i })
    })
    const taken = new Set<string>()
    base.options = [...counts.values()]
      .sort((a, b) => b.n - a.n || a.first - b.first)
      .slice(0, MAX_DERIVED_OPTIONS)
      .map((o): SelectOption => ({ id: slugId(o.label, taken), label: o.label }))
  }
  if (to === 'text' && def.type === 'markdown') base.multiline = true
  if (to === 'slider' && (c.min == null || c.max == null)) {
    // A slider needs bounds: the data's span (rounded out), else 0–100.
    const nums = texts.map(Number).filter((n) => Number.isFinite(n))
    if (nums.length) {
      let lo = Math.floor(Math.min(...nums))
      let hi = Math.ceil(Math.max(...nums))
      if (hi <= lo) hi = lo + 1
      if (c.min != null) lo = Math.min(lo, c.min)
      if (c.max != null) hi = Math.max(hi, c.max)
      base.min = lo
      base.max = hi
    }
  }
  return sanitizeConfig(to, base)
}

/** Strings of every value, used to seed a select's options / a slider's span. */
function seedsOf(def: DefShape, to: FieldType, values: unknown[]): string[] {
  const out: string[] = []
  for (const v of values) {
    if (v == null) continue
    if (def.type === 'text') out.push(String(v))
    else if (to === 'slider') {
      if (typeof v === 'number') out.push(String(v))
      else if (typeof v === 'object') {
        const { a, b } = v as { a?: number | null; b?: number | null }
        const mid = a != null && b != null ? (a + b) / 2 : (a ?? b)
        if (mid != null) out.push(String(mid))
      }
    }
  }
  return out
}

/**
 * Plan changing `def` to `to` over its value rows (+ its default). Throws when
 * the conversion isn't allowed. `nameOf` gives the lossy rows a person name.
 */
export function planTypeChange(
  def: FieldDef,
  to: FieldType,
  rows: readonly ValueRowLike[],
  nameOf: (personId: string) => string,
  resolve?: LoreResolve
): TypeChangePlan {
  if (!canConvert(def, to)) {
    throw new Error(
      def.slot && (TYPE_CONVERSIONS[def.type] || []).includes(to)
        ? `The ${def.slot} slot can't hold that type`
        : 'That trait type change is not supported'
    )
  }
  const coerced = rows.map((r) => coerceValue(def, r.value))
  const withDefault =
    def.default_value != null ? [...coerced, coerceValue(def, def.default_value)] : coerced
  const config = targetConfig(def, to, seedsOf(def, to, withDefault))
  const optionByText = new Map((config.options || []).map((o) => [fold(o.label), o.id]))
  const optionOf = (text: string): string | null => optionByText.get(fold(text)) ?? null
  const target = { ...def, type: to, config } as FieldDef

  const values = new Map<string, unknown>()
  const lossy: LossyRow[] = []
  let converted = 0
  rows.forEach((r, i) => {
    const old = coerced[i]
    const res = convertOne(def, to, config, old, optionOf, resolve)
    values.set(r.id, res.value)
    if (old == null) return
    if (res.exact) converted++
    else
      lossy.push({
        personId: r.person_id,
        personName: nameOf(r.person_id),
        from: formatValue(def, old),
        to: res.value == null ? null : formatValue(target, res.value)
      })
  })
  const d = def.default_value != null ? coerceValue(def, def.default_value) : null
  const defaultValue = d == null ? null : convertOne(def, to, config, d, optionOf, resolve).value
  lossy.sort((a, b) => a.personName.localeCompare(b.personName))
  return { from: def.type, to, config, converted, lossy, values, defaultValue }
}

/** Names for a lore page's links (person / event / era) when it turns into text. */
export function loreResolver(db: DB): LoreResolve {
  return (kind, id) =>
    kind === 'person'
      ? db.persons[id]?.name
      : kind === 'event'
        ? db.events?.[id]?.title
        : db.eras?.[id]?.name
}

/** The plan as plain JSON (what the preview channel returns). */
export function planSummary(plan: TypeChangePlan): {
  from: FieldType
  to: FieldType
  converted: number
  lossy: LossyRow[]
  options: number
} {
  return {
    from: plan.from,
    to: plan.to,
    converted: plan.converted,
    lossy: plan.lossy,
    options: plan.config.options?.length ?? 0
  }
}

/** The value rows of one def in one project. */
export function rowsOfDef(db: DB, def: FieldDef): ValueRowLike[] {
  return Object.values(db.field_values || {}).filter(
    (v) => v.field_id === def.id && db.persons[v.person_id]?.project_id === def.project_id
  )
}

/** Apply a type change in place (the fields:changeType handler body). */
export function applyTypeChange(db: DB, env: Env, def: FieldDef, to: FieldType): TypeChangePlan {
  const plan = planTypeChange(
    def,
    to,
    rowsOfDef(db, def),
    (id) => db.persons[id]?.name || '',
    loreResolver(db)
  )
  const now = env.nowStr()
  def.type = to
  def.config = plan.config
  if (plan.defaultValue != null) def.default_value = plan.defaultValue
  else delete def.default_value
  for (const [rowId, value] of plan.values) {
    const row = db.field_values[rowId]
    if (!row) continue
    row.value = value
    row.updated_at = now
  }
  if (def.auras) {
    const auras = sanitizeTraitAuras(def.auras, def, () => env.uuid())
    if (auras.length) def.auras = auras
    else delete def.auras
  }
  def.updated_at = now
  recomputeSnapshots(
    db,
    Object.values(db.persons)
      .filter((p) => p.project_id === def.project_id)
      .map((p) => p.id)
  )
  return plan
}

// ── default values ───────────────────────────────────────────────────────────

/** A default value cleaned by the def's own coercion (null = none). */
export function cleanDefault(def: FieldDef, raw: unknown): unknown {
  if (raw == null) return null
  return coerceValue(def, raw)
}

/** Re-check a def's default after its config changed (a removed option, a
 *  narrower slider). Mutates the def. */
export function recheckDefault(def: FieldDef): void {
  if (def.default_value === undefined) return
  const v = cleanDefault(def, def.default_value)
  if (v == null) delete def.default_value
  else def.default_value = v
}

/** Legacy create-payload keys and the system trait each one fills. */
const LEGACY_KEYS = ['name', 'birth', 'death', 'gender', 'bio', 'occupation', 'location']

/**
 * The default values a new person should get: every def of the project with a
 * default that the payload leaves untouched (not in `values`, and no legacy
 * column key aimed at its system trait). Returns [{ field_id, value }].
 */
export function defaultsFor(
  db: DB,
  projectId: string,
  data: Record<string, unknown>
): Array<{ field_id: string; value: unknown }> {
  const mentioned = new Set<string>()
  if (Array.isArray(data.values)) {
    for (const v of data.values as Array<Record<string, unknown>>) {
      mentioned.add(String(v?.field_id ?? v?.fieldId ?? ''))
    }
  }
  const out: Array<{ field_id: string; value: unknown }> = []
  for (const def of defsForProject(db, projectId)) {
    if (def.default_value == null || mentioned.has(def.id)) continue
    if (def.sys && LEGACY_KEYS.includes(def.sys) && def.sys in data) continue
    const value = cleanDefault(def, def.default_value)
    if (value != null) out.push({ field_id: def.id, value: JSON.parse(JSON.stringify(value)) })
  }
  return out
}
