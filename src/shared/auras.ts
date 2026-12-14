// Auras — special effects attached to a tag or a trait.
//
// A Tag carries at most one `aura`; a FieldDef carries a list of rules
// (`auras`), each with a condition on the trait's value ("Element is Fire",
// "Magic ≥ 60", "born 1800–1899"). Everyone who carries the tag or matches a
// rule wears the effect in the Graph and the Timeline. This module is pure:
// sanitizing (every write + every read of untrusted data), matching, and the
// per-person resolution the views draw from. No store, no DOM, no i18n.
//
// One effect is made of independent SLOTS — an ornament around the node, a
// crest floating above it, shapes on its sides, a line under the name, a line
// effect on lifelines/bonds and a tint — and each person's slots are resolved
// separately (the highest-priority source that sets a slot wins it), so a
// tag's crown, a trait's wings and another trait's underline all combine.
//
// Numbers, sliders, ranges and dates are not just "has it / hasn't": a rule
// may SCALE (strength follows the value) and RAMP (colour follows the value,
// `color` at the low end → `color2` at the high end). The ends come from the
// rule's own range, else the trait's min/max, else the values actually in the
// project — so "Magic: any value, ramp blue → red" just works.

import type {
  Aura,
  AuraCrest,
  AuraOrnament,
  AuraSides,
  AuraUnderline,
  AuraWhen,
  DateValue,
  EntityTag,
  FieldDef,
  FieldValue,
  Tag,
  TraitAura
} from './types'

/** Ornament ids, in picker order. 'none' = no ornament (line/tint only). */
export const AURA_ORNAMENTS: readonly AuraOrnament[] = [
  'none',
  'halo',
  'flame',
  'frost',
  'sparkle',
  'crown',
  'shadow',
  'storm',
  'bloom',
  'aura',
  'runes',
  'orbit',
  'burst',
  'pulse'
]

/** Crest ids (a shape floating above the node), in picker order. */
export const AURA_CRESTS: readonly AuraCrest[] = [
  'none',
  'cross',
  'arrow',
  'star',
  'heart',
  'diamond',
  'crescent',
  'flame',
  'sword',
  'eye'
]

/** Side-piece ids (shapes sticking out of the node's sides), in picker order. */
export const AURA_SIDES: readonly AuraSides[] = [
  'none',
  'wings',
  'batwings',
  'horns',
  'laurel',
  'blades',
  'spikes',
  'ribbons'
]

/** Name-underline ids, in picker order. */
export const AURA_UNDERLINES: readonly AuraUnderline[] = [
  'none',
  'glow',
  'gradient',
  'wave',
  'double',
  'sparkle',
  'brush',
  'flourish',
  'rainbow'
]

/** Line-effect ids (must match LINE_FX in graph/webgl/lineFx.js — tested). */
export const AURA_LINES: readonly string[] = [
  'none',
  'blood',
  'river',
  'neon',
  'helix',
  'ember',
  'aurora',
  'storm',
  'stars',
  'gilded',
  'starline'
]

/** Most rules one trait may carry (one per select option is the common case). */
export const MAX_TRAIT_AURAS = 24
const MAX_WHEN_VALUES = 32
const FALLBACK_COLOR = '#f5c542'

const HEX = /^#[0-9a-f]{6}$/i

function obj(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
}
function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
function pick<T extends string>(list: readonly T[], v: unknown): T {
  return list.includes(v as T) ? (v as T) : list[0]
}

/** A clean Aura, or null when it would draw nothing (that's "no aura").
 *  The optional pieces (crest / sides / underline / color2) are only present
 *  when set, so an old-style effect round-trips unchanged. */
export function sanitizeAura(raw: unknown): Aura | null {
  if (!raw || typeof raw !== 'object') return null
  const o = obj(raw)
  const ornament = pick(AURA_ORNAMENTS, o.ornament)
  const line = AURA_LINES.includes(String(o.line)) ? String(o.line) : 'none'
  const tint = !!o.tint
  const crest = pick(AURA_CRESTS, o.crest)
  const sides = pick(AURA_SIDES, o.sides)
  const underline = pick(AURA_UNDERLINES, o.underline)
  if (
    ornament === 'none' &&
    line === 'none' &&
    !tint &&
    crest === 'none' &&
    sides === 'none' &&
    underline === 'none'
  )
    return null
  const color = HEX.test(String(o.color)) ? String(o.color).toLowerCase() : FALLBACK_COLOR
  const out: Aura = { ornament, color, line, tint }
  if (crest !== 'none') out.crest = crest
  if (sides !== 'none') out.sides = sides
  if (underline !== 'none') out.underline = underline
  if (HEX.test(String(o.color2))) out.color2 = String(o.color2).toLowerCase()
  return out
}

/** True when a (sanitized or raw) aura draws nothing. */
export function auraIsEmpty(a: Partial<Aura> | null | undefined): boolean {
  return (
    !a ||
    ((a.ornament || 'none') === 'none' &&
      (a.line || 'none') === 'none' &&
      !a.tint &&
      (a.crest || 'none') === 'none' &&
      (a.sides || 'none') === 'none' &&
      (a.underline || 'none') === 'none')
  )
}

/** The condition ops a trait type supports (first = default). */
export function whenOpsFor(def: Pick<FieldDef, 'type'>): AuraWhen['op'][] {
  switch (def.type) {
    case 'select':
    case 'text':
      return ['any', 'is']
    case 'number':
    case 'slider':
    case 'number_range':
    case 'date':
    case 'date_range':
    case 'custom_date':
    case 'custom_date_range':
      return ['any', 'range']
    default:
      return ['any'] // boolean (= true)
  }
}

/** Traits with an ORDER (numbers, ranges, dates): their value can drive a
 *  rule's strength (`scale`) and colour (`ramp`). */
export function canScale(def: Pick<FieldDef, 'type'>): boolean {
  return (
    def.type === 'number' ||
    def.type === 'slider' ||
    def.type === 'number_range' ||
    def.type === 'date' ||
    def.type === 'date_range' ||
    def.type === 'custom_date' ||
    def.type === 'custom_date_range'
  )
}
/** Same set as canScale — named for the colour ramp. */
export const canRamp = canScale

export function sanitizeWhen(raw: unknown, def: Pick<FieldDef, 'type' | 'config'>): AuraWhen {
  const o = obj(raw)
  const ops = whenOpsFor(def)
  let op = ops.includes(o.op as AuraWhen['op']) ? (o.op as AuraWhen['op']) : 'any'
  let values: string[] = []
  let min: number | null = null
  let max: number | null = null
  if (op === 'is') {
    const list = Array.isArray(o.values) ? o.values : []
    if (def.type === 'select') {
      const ids = new Set((def.config?.options || []).map((x) => x.id))
      values = [...new Set(list.map(String))].filter((v) => ids.has(v))
    } else {
      values = [...new Set(list.map((v) => String(v).trim()).filter(Boolean))]
    }
    values = values.slice(0, MAX_WHEN_VALUES)
    if (!values.length) op = 'any' // an empty "is one of" can never match
  } else if (op === 'range') {
    min = numOrNull(o.min)
    max = numOrNull(o.max)
    if (min != null && max != null && min > max) [min, max] = [max, min]
    if (min == null && max == null) op = 'any'
  }
  return { op, values, min, max }
}

/** Clean a trait's rule list against its def (dangling option ids drop out). */
export function sanitizeTraitAuras(
  raw: unknown,
  def: Pick<FieldDef, 'type' | 'config'>,
  makeId: (i: number) => string = (i) => `aura-${i}`
): TraitAura[] {
  if (!Array.isArray(raw)) return []
  const out: TraitAura[] = []
  const seen = new Set<string>()
  for (const r of raw) {
    if (out.length >= MAX_TRAIT_AURAS) break
    const aura = sanitizeAura(r)
    if (!aura) continue
    const o = obj(r)
    let id = typeof o.id === 'string' && o.id ? o.id.slice(0, 64) : ''
    if (!id || seen.has(id)) id = makeId(out.length)
    seen.add(id)
    const rule: TraitAura = {
      id,
      ...aura,
      when: sanitizeWhen(o.when, def),
      scale: canScale(def) && !!o.scale
    }
    if (canRamp(def) && o.ramp) rule.ramp = true
    out.push(rule)
  }
  return out
}

// ── Matching ─────────────────────────────────────────────────────────────────

function yearOf(v: unknown): number | null {
  const y = (v as DateValue | null)?.year
  return typeof y === 'number' && Number.isFinite(y) ? y : null
}

/** The comparable number of a value (numbers, ranges' midpoint, a date's year). */
export function numericOf(def: Pick<FieldDef, 'type'>, value: unknown): number | null {
  switch (def.type) {
    case 'number':
    case 'slider':
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    case 'number_range': {
      const { a, b } = obj(value)
      const na = numOrNull(a)
      const nb = numOrNull(b)
      if (na == null && nb == null) return null
      return na == null ? nb : nb == null ? na : (na + nb) / 2
    }
    case 'date':
    case 'custom_date': // years in the value's own calendar
      return yearOf(value)
    case 'date_range':
    case 'custom_date_range': {
      const { from, to } = obj(value)
      const ya = yearOf(from)
      const yb = yearOf(to)
      return ya ?? yb
    }
    default:
      return null
  }
}

function hasValue(def: Pick<FieldDef, 'type'>, value: unknown): boolean {
  if (value == null) return false
  switch (def.type) {
    case 'boolean':
      return value === true
    case 'text':
      return String(value).trim() !== ''
    case 'select':
      return value !== ''
    case 'number_range':
      return numericOf(def, value) != null // { a: null, b: null } is empty
    default:
      return true
  }
}

/** The values a trait actually spans in the data (the last-resort ends of a
 *  scale / ramp). */
export interface ValueSpan {
  lo: number
  hi: number
}

/** Where a value sits along a rule's span, 0 (low end) … 1 (high end), or
 *  null when it has no position (unbounded, not ordered, or no value). The
 *  span: the rule's own range → the trait's min/max → `observed`. */
export function valuePosition(
  rule: Pick<TraitAura, 'when'>,
  def: Pick<FieldDef, 'type' | 'config'>,
  value: unknown,
  observed?: ValueSpan | null
): number | null {
  const n = numericOf(def, value)
  if (n == null) return null
  const w = rule.when
  const lo = w.min ?? def.config?.min ?? observed?.lo ?? null
  const hi = w.max ?? def.config?.max ?? observed?.hi ?? null
  if (lo == null || hi == null || hi <= lo) return null
  return Math.min(1, Math.max(0, (n - lo) / (hi - lo)))
}

/** How strongly a rule applies to one value: 0 = not at all, else (0, 1].
 *  Only scaled numeric rules return less than 1. */
export function matchStrength(
  rule: Pick<TraitAura, 'when' | 'scale'>,
  def: Pick<FieldDef, 'type' | 'config'>,
  value: unknown,
  observed?: ValueSpan | null
): number {
  if (!hasValue(def, value)) return 0
  const w = rule.when
  if (w.op === 'is') {
    if (def.type === 'select') return w.values.includes(String(value)) ? 1 : 0
    const hay = String(value).toLowerCase()
    return w.values.some((v) => hay.includes(v.toLowerCase())) ? 1 : 0
  }
  const n = numericOf(def, value)
  if (w.op === 'range') {
    if (n == null) return 0
    if (w.min != null && n < w.min) return 0
    if (w.max != null && n > w.max) return 0
  }
  if (!rule.scale || n == null) return 1
  // Strength follows the value across the rule's range (or the trait's own,
  // or what the data spans).
  const t = valuePosition(rule, def, value, observed)
  if (t == null) return 1
  return 0.3 + 0.7 * t
}

// ── Colour ───────────────────────────────────────────────────────────────────
// Ramps mix in OKLab, so blue → red passes through a clean violet instead of
// a muddy grey, and the brightness steps evenly.

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(HEX.test(hex) ? hex.slice(1) : FALLBACK_COLOR.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const toSrgb = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055

function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map(toLin)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}
function fromOklab([L, A, B]: [number, number, number]): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ]
  return (
    '#' +
    rgb
      .map((c) =>
        Math.round(Math.min(1, Math.max(0, toSrgb(c))) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}

/** Mix two '#rrggbb' colours in OKLab: t = 0 → a, 1 → b. */
export function mixColor(a: string, b: string, t: number): string {
  const k = Math.min(1, Math.max(0, t))
  if (k <= 0) return a.toLowerCase()
  if (k >= 1) return b.toLowerCase()
  const p = toOklab(a)
  const q = toOklab(b)
  return fromOklab([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k])
}

/** The second colour of an aura: its own `color2`, else a lighter, slightly
 *  hue-turned partner of `color` (so a gradient always has two ends). */
export function secondColor(a: Pick<Aura, 'color' | 'color2'>): string {
  if (a.color2 && HEX.test(a.color2)) return a.color2.toLowerCase()
  const [L, A, B] = toOklab(a.color)
  const turn = 0.6 // radians of hue turn
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  return fromOklab([Math.min(0.95, L + 0.16), (A * c - B * s) * 1.05, (A * s + B * c) * 1.05])
}

// ── Resolution ───────────────────────────────────────────────────────────────

export interface AuraSource {
  kind: 'tag' | 'trait'
  /** Tag id, or the trait's def id. */
  id: string
  /** The trait rule's id (traits only). */
  ruleId?: string
}

/** What one person wears. Each slot comes from the highest-priority source
 *  that sets it, so a tag's crown and a trait's flaming lifeline combine. */
export interface ResolvedAura {
  ornament: AuraOrnament
  /** The ornament's colour. */
  color: string
  /** Ornament strength (0, 1]. */
  intensity: number
  line: string
  /** Tint colour, or null. */
  tint: string | null
  /** The crest above the node. */
  crest: AuraCrest
  /** The pieces on the node's sides. */
  sides: AuraSides
  /** Colour of the crest (or, without one, of the sides). */
  pieceColor: string
  /** Size of the crest / sides (0, 1] (scaled rules shrink them). */
  pieceK: number
  /** The line under the name, and its two colours. */
  underline: AuraUnderline
  underlineColor: string
  underlineColor2: string
  /** Every source that matched, in priority order. */
  sources: AuraSource[]
}

export interface AuraInput {
  tags: Tag[]
  entityTags: EntityTag[]
  /** Project defs; resolution follows their `order`. */
  defs: FieldDef[]
  values: FieldValue[]
  /** Restrict to these people (e.g. the project's); omit = everyone found. */
  personIds?: Iterable<string>
}

export interface AuraResolution {
  byPerson: Map<string, ResolvedAura>
  /** Bearers per source: 'tag:<id>' / 'trait:<defId>:<ruleId>'. */
  counts: Map<string, number>
}

export function sourceKey(s: AuraSource): string {
  return s.kind === 'tag' ? `tag:${s.id}` : `trait:${s.id}:${s.ruleId}`
}

interface Hit {
  tier: number
  rank: number
  aura: Aura
  /** The colours this bearer wears (ramped rules: per value). */
  color: string
  color2: string
  strength: number
  source: AuraSource
}

/** Who wears what. Priority: specific trait rules ("is" / "range") first, then
 *  tags, then broad trait rules ("has any value"); ties follow trait order /
 *  tag order. Every input is re-sanitized, so imported data can't misbehave. */
export function resolveAuras(input: AuraInput): AuraResolution {
  const only = input.personIds ? new Set(input.personIds) : null
  const hits = new Map<string, Hit[]>()
  const counts = new Map<string, number>()
  const add = (pid: string, hit: Hit) => {
    if (only && !only.has(pid)) return
    let list = hits.get(pid)
    if (!list) hits.set(pid, (list = []))
    list.push(hit)
    const k = sourceKey(hit.source)
    counts.set(k, (counts.get(k) || 0) + 1)
  }

  // Tags → their members.
  const tagRank = new Map<string, number>()
  const tagAura = new Map<string, Aura>()
  input.tags.forEach((t, i) => {
    const a = sanitizeAura(t.aura)
    if (!a) return
    tagAura.set(t.id, a)
    tagRank.set(t.id, i)
  })
  if (tagAura.size) {
    const dup = new Set<string>()
    for (const row of input.entityTags) {
      const a = tagAura.get(row.tag_id)
      if (!a) continue
      const k = row.tag_id + '|' + row.entity_id
      if (dup.has(k)) continue
      dup.add(k)
      add(row.entity_id, {
        tier: 1,
        rank: tagRank.get(row.tag_id) as number,
        aura: a,
        color: a.color,
        color2: secondColor(a),
        strength: 1,
        source: { kind: 'tag', id: row.tag_id }
      })
    }
  }

  // Traits → people whose value matches a rule.
  const defs = [...input.defs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const ruled = new Map<
    string,
    { def: FieldDef; rules: TraitAura[]; rank: number; span: ValueSpan | null }
  >()
  defs.forEach((def, i) => {
    const rules = sanitizeTraitAuras(def.auras, def)
    if (rules.length) ruled.set(def.id, { def, rules, rank: i, span: null })
  })
  if (ruled.size) {
    // What each ordered trait spans in the data (only needed when a rule
    // scales or ramps without bounds of its own).
    for (const v of input.values) {
      const r = ruled.get(v.field_id)
      if (!r || !canScale(r.def) || !r.rules.some((x) => x.scale || x.ramp)) continue
      if (only && !only.has(v.person_id)) continue
      const n = numericOf(r.def, v.value)
      if (n == null) continue
      if (!r.span) r.span = { lo: n, hi: n }
      else {
        if (n < r.span.lo) r.span.lo = n
        if (n > r.span.hi) r.span.hi = n
      }
    }
    for (const v of input.values) {
      const r = ruled.get(v.field_id)
      if (!r) continue
      r.rules.forEach((rule, j) => {
        const strength = matchStrength(rule, r.def, v.value, r.span)
        if (!strength) return
        const c2 = secondColor(rule)
        let color = rule.color
        let color2 = c2
        if (rule.ramp) {
          const tpos = valuePosition(rule, r.def, v.value, r.span)
          if (tpos != null) {
            color = mixColor(rule.color, c2, tpos)
            // The underline's far end: a brighter partner of the ramped colour.
            color2 = mixColor(color, '#ffffff', 0.4)
          }
        }
        add(v.person_id, {
          tier: rule.when.op === 'any' ? 2 : 0,
          rank: r.rank * (MAX_TRAIT_AURAS + 1) + j,
          aura: rule,
          color,
          color2,
          strength,
          source: { kind: 'trait', id: r.def.id, ruleId: rule.id }
        })
      })
    }
  }

  const byPerson = new Map<string, ResolvedAura>()
  for (const [pid, list] of hits) {
    list.sort((a, b) => a.tier - b.tier || a.rank - b.rank)
    const orn = list.find((h) => h.aura.ornament !== 'none')
    const line = list.find((h) => h.aura.line !== 'none')
    const tint = list.find((h) => h.aura.tint)
    const crest = list.find((h) => (h.aura.crest || 'none') !== 'none')
    const sides = list.find((h) => (h.aura.sides || 'none') !== 'none')
    const under = list.find((h) => (h.aura.underline || 'none') !== 'none')
    const piece = crest || sides
    const anyColor = (orn || piece || tint || under || list[0]).color
    byPerson.set(pid, {
      ornament: orn ? orn.aura.ornament : 'none',
      color: orn ? orn.color : (tint?.color ?? anyColor),
      intensity: orn ? orn.strength : 1,
      line: line ? line.aura.line : 'none',
      tint: tint ? tint.color : null,
      crest: crest ? (crest.aura.crest as AuraCrest) : 'none',
      sides: sides ? (sides.aura.sides as AuraSides) : 'none',
      pieceColor: piece ? piece.color : anyColor,
      pieceK: piece ? piece.strength : 1,
      underline: under ? (under.aura.underline as AuraUnderline) : 'none',
      underlineColor: under ? under.color : anyColor,
      underlineColor2: under ? under.color2 : anyColor,
      sources: list.map((h) => h.source)
    })
  }
  return { byPerson, counts }
}

/** Does a resolved aura put anything on the node itself (ornament, crest or
 *  sides — what the node shader draws)? */
export function auraOnNode(a: ResolvedAura | null | undefined): boolean {
  return !!a && (a.ornament !== 'none' || a.crest !== 'none' || a.sides !== 'none')
}

/** The line effect a bond between two people wears: only when both carry the
 *  same one (a flaming bloodline runs between two flame-bearers). */
export function auraLineBetween(
  a: Pick<ResolvedAura, 'line'> | null | undefined,
  b: Pick<ResolvedAura, 'line'> | null | undefined
): string | null {
  if (!a || !b || a.line === 'none' || a.line !== b.line) return null
  return a.line
}
