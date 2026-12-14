// Smart-tag rules in words — "Occupation is one of Smith, Miner and Born in
// the 1880s" — for chip tooltips, the Groups pill and the editor's summary.
// The rule math lives in src/shared/smartTags.ts; this only names things.
import { translate as tr } from '../../i18n'
import { defaultNameLabel, fieldLabel, optionLabel, relTypeLabel } from '../../lib/dataLabels'
import { isBuiltin, valueKindFor } from '../../../../shared/smartTags'

/** The i18n key stem of a built-in ('@aliveIn' → 'aliveIn'). */
export const builtinKey = (fieldId) => fieldId.slice(1)

/** The subject of a condition: a trait label or a built-in's name. */
export function subjectOf(c, ctx) {
  if (isBuiltin(c.fieldId)) return tr(`smartTags.builtin.${builtinKey(c.fieldId)}`)
  const def = ctx.defById.get(c.fieldId)
  return def ? fieldLabel(def) : tr('smartTags.missingTrait')
}

/** An op's words, with per-built-in phrasing where it reads better. */
export function opWords(fieldId, op) {
  if (isBuiltin(fieldId)) {
    const key = `smartTags.opFor.${builtinKey(fieldId)}.${op}`
    const s = tr(key)
    if (s !== key) return s
  }
  return tr(`smartTags.op.${op}`)
}

const num = (v) => (v == null || v === '' ? null : Number(v))

/** A condition's value in words ('' when the op takes none). */
export function valueWords(c, ctx) {
  const kind = valueKindFor(
    c.op,
    isBuiltin(c.fieldId) ? c.fieldId : ctx.defById.get(c.fieldId)?.type
  )
  const v = c.value
  if (kind === 'none') return ''
  if (kind === 'options') {
    const def = ctx.defById.get(c.fieldId)
    const opts = def?.config?.options || []
    return (Array.isArray(v) ? v : [])
      .map((id) => optionLabel(opts.find((o) => o.id === id)) || '?')
      .join(tr('smartTags.listSep'))
  }
  if (kind === 'key') {
    if (c.fieldId === '@tag') {
      const tag = ctx.tagById?.get(String(v))
      return tag ? defaultNameLabel(tag.label) : '?'
    }
    if (c.fieldId === '@relType') {
      const def = ctx.relTypeByKey?.get(String(v))
      return def ? relTypeLabel(def) : '?'
    }
    return String(v ?? '')
  }
  if (kind === 'range') {
    const { min, max } = v || {}
    const a = num(min)
    const b = num(max)
    const fmt = (n) => (c.fieldId === '@birthDecade' ? tr('smartTags.decade', { n }) : String(n))
    if (a != null && b != null) return tr('smartTags.rangeBoth', { a: fmt(a), b: fmt(b) })
    if (a != null) return tr('smartTags.rangeFrom', { a: fmt(a) })
    if (b != null) return tr('smartTags.rangeTo', { b: fmt(b) })
    return '?'
  }
  if (kind === 'number') {
    const n = num(v)
    if (n == null && c.fieldId === '@aliveIn' && ctx.asOf) return tr('smartTags.sliderYear')
    if (n == null) return '?'
    if (c.fieldId === '@birthDecade') return tr('smartTags.decade', { n: Math.floor(n / 10) * 10 })
    return String(n)
  }
  return `“${String(v ?? '')}”`
}

/** One condition as a phrase. */
export function conditionWords(c, ctx) {
  return [subjectOf(c, ctx), opWords(c.fieldId, c.op), valueWords(c, ctx)].filter(Boolean).join(' ')
}

/** A whole rule as one sentence (conditions joined by and / or). */
export function ruleInWords(rule, ctx) {
  const conds = rule?.conditions || []
  if (!conds.length) return tr('smartTags.noRule')
  const glue = ` ${tr(rule.match === 'any' ? 'smartTags.or' : 'smartTags.and')} `
  const cx = { ...ctx, asOf: !!rule.asOf }
  const words = conds.map((c) => conditionWords(c, cx)).join(glue)
  return rule.asOf ? tr('smartTags.followsSlider', { rule: words }) : words
}

/** The lookups ruleInWords needs, from the store. */
export function wordsCtx(store) {
  return {
    defById: store.fieldDefById,
    tagById: new Map(store.tags.map((t) => [t.id, t])),
    relTypeByKey: store.relTypeByKey
  }
}

/** "Smart tag: <rule in words>" — the chip tooltip. */
export function smartTagTitle(tag, store) {
  return tr('smartTags.chipTitle', { rule: ruleInWords(tag.rule, wordsCtx(store)) })
}

/** Is this tag's one post-save shimmer playing? (chips bind `smart-shimmer`) */
export function shimmering(store, tagId) {
  return store.tagShimmer?.id === tagId
}
