// Auras UI catalogue — pure data + helpers (no Vue, no store, no i18n calls).
// Labels are i18n KEYS translated where they're rendered (auras.* in the
// locales). The ornament / line ids themselves come from src/shared/auras.ts.

import {
  AURA_CRESTS,
  AURA_ORNAMENTS,
  AURA_SIDES,
  AURA_UNDERLINES,
  auraIsEmpty,
  canScale,
  secondColor
} from '../../../../shared/auras'

const ORNAMENT_META = {
  none: { icon: 'ban', color: '#f5c542' },
  halo: { icon: 'sun', color: '#ffe9a3' },
  flame: { icon: 'flame', color: '#ff7a1a' },
  frost: { icon: 'snowflake', color: '#8fd8ff' },
  sparkle: { icon: 'sparkles', color: '#c9a7ff' },
  crown: { icon: 'crown', color: '#f5c542' },
  shadow: { icon: 'ghost', color: '#7a4fc0' },
  storm: { icon: 'cloud-lightning', color: '#4fe3ff' },
  bloom: { icon: 'flower-2', color: '#ff9ec7' },
  aura: { icon: 'circle-dashed', color: '#d4af37' },
  runes: { icon: 'hexagon', color: '#7fd1b9' },
  orbit: { icon: 'orbit', color: '#7aa2ff' },
  burst: { icon: 'star', color: '#ffb347' },
  pulse: { icon: 'radio', color: '#ff5d73' }
}

/** Every ornament in picker order: { id, icon, labelKey, hintKey, color }. */
export const ORNAMENTS = AURA_ORNAMENTS.map((id) => ({
  id,
  icon: ORNAMENT_META[id]?.icon || 'sparkles',
  color: ORNAMENT_META[id]?.color || '#f5c542',
  labelKey: `auras.ornaments.${id}.label`,
  hintKey: `auras.ornaments.${id}.hint`
}))

const BY_ID = new Map(ORNAMENTS.map((o) => [o.id, o]))
/** Ornament meta by id (unknown → 'none'). */
export function ornamentMeta(id) {
  return BY_ID.get(id) || BY_ID.get('none')
}

// ── Pieces: crest above, shapes on the sides, a line under the name ──────────
const CREST_ICONS = {
  none: 'ban',
  cross: 'cross',
  arrow: 'arrow-big-down',
  star: 'star',
  heart: 'heart',
  diamond: 'gem',
  crescent: 'moon',
  flame: 'flame',
  sword: 'sword',
  eye: 'eye'
}
const SIDES_ICONS = {
  none: 'ban',
  wings: 'feather',
  batwings: 'moon-star',
  horns: 'chevrons-up',
  laurel: 'sprout',
  blades: 'swords',
  spikes: 'triangle',
  ribbons: 'ribbon'
}
const UNDERLINE_ICONS = {
  none: 'ban',
  glow: 'zap',
  gradient: 'underline',
  wave: 'line-squiggle',
  double: 'equal',
  sparkle: 'sparkles',
  brush: 'brush',
  flourish: 'signature',
  rainbow: 'rainbow'
}
const pieceList = (ids, icons, group) =>
  ids.map((id) => ({
    id,
    icon: icons[id] || 'sparkles',
    labelKey: `auras.${group}.${id}.label`,
    hintKey: `auras.${group}.${id}.hint`
  }))
/** Crest choices: { id, icon, labelKey, hintKey }. */
export const CRESTS = pieceList(AURA_CRESTS, CREST_ICONS, 'crests')
/** Side-piece choices. */
export const SIDES = pieceList(AURA_SIDES, SIDES_ICONS, 'sides')
/** Name-underline choices. */
export const UNDERLINES = pieceList(AURA_UNDERLINES, UNDERLINE_ICONS, 'underlines')

/** The icon that best names a look: its ornament, else its crest, sides,
 *  underline, line effect — else a palette (a tint alone). */
export function lookIcon(aura) {
  if (!aura) return 'sparkles'
  if (aura.ornament && aura.ornament !== 'none') return ornamentMeta(aura.ornament).icon
  if (aura.crest && aura.crest !== 'none') return CREST_ICONS[aura.crest] || 'sparkles'
  if (aura.sides && aura.sides !== 'none') return SIDES_ICONS[aura.sides] || 'sparkles'
  if (aura.underline && aura.underline !== 'none')
    return UNDERLINE_ICONS[aura.underline] || 'underline'
  return aura.line && aura.line !== 'none' ? 'spline' : 'palette'
}

/** One-click looks: an ornament + line effect + colour (+ tint, + pieces). `words` are
 *  English keywords that suggest the preset for a new tag / trait. */
export const AURA_PRESETS = [
  {
    id: 'royal',
    icon: 'crown',
    aura: { ornament: 'crown', line: 'gilded', color: '#f5c542', tint: false },
    words: ['king', 'queen', 'royal', 'crown', 'noble', 'prince', 'princess', 'lord', 'lady']
  },
  {
    id: 'saint',
    icon: 'sun',
    aura: { ornament: 'halo', line: 'stars', color: '#ffe9a3', tint: false },
    words: ['saint', 'holy', 'priest', 'church', 'blessed', 'angel', 'faith', 'monk', 'nun']
  },
  {
    id: 'inferno',
    icon: 'flame',
    aura: { ornament: 'flame', line: 'ember', color: '#ff7a1a', tint: false },
    words: ['fire', 'flame', 'burn', 'dragon', 'inferno', 'ember', 'sun']
  },
  {
    id: 'frostborn',
    icon: 'snowflake',
    aura: { ornament: 'frost', line: 'aurora', color: '#8fd8ff', tint: false },
    words: ['ice', 'frost', 'snow', 'winter', 'north', 'cold', 'glacier']
  },
  {
    id: 'arcane',
    icon: 'wand-sparkles',
    aura: { ornament: 'sparkle', line: 'neon', color: '#a77bff', tint: false },
    words: ['magic', 'mage', 'wizard', 'witch', 'arcane', 'spell', 'sorcer', 'psychic']
  },
  {
    id: 'cursed',
    icon: 'ghost',
    aura: { ornament: 'shadow', line: 'storm', color: '#6b3fa0', tint: true },
    words: ['curse', 'dark', 'shadow', 'villain', 'evil', 'death', 'undead', 'ghost', 'exile']
  },
  {
    id: 'stormcaller',
    icon: 'cloud-lightning',
    aura: { ornament: 'storm', line: 'storm', color: '#4fe3ff', tint: false },
    words: ['storm', 'thunder', 'lightning', 'sky', 'wind', 'tempest']
  },
  {
    id: 'blossom',
    icon: 'flower-2',
    aura: { ornament: 'bloom', line: 'none', color: '#ff9ec7', tint: true },
    words: ['flower', 'bloom', 'spring', 'love', 'nature', 'garden', 'healer', 'druid']
  },
  {
    id: 'bloodline',
    icon: 'droplet',
    aura: { ornament: 'pulse', line: 'blood', color: '#d6283c', tint: false },
    words: ['blood', 'heir', 'line', 'vampire', 'founder', 'dynasty', 'clan']
  },
  // ── looks built from the pieces ──
  {
    id: 'seraph',
    icon: 'feather',
    aura: {
      ornament: 'halo',
      line: 'stars',
      color: '#ffe9a3',
      tint: false,
      sides: 'wings',
      underline: 'sparkle',
      color2: '#bfe3ff'
    },
    words: ['angel', 'seraph', 'heaven', 'divine', 'guardian', 'celestial']
  },
  {
    id: 'fiend',
    icon: 'skull',
    aura: {
      ornament: 'shadow',
      line: 'ember',
      color: '#c8283c',
      tint: false,
      sides: 'horns',
      underline: 'glow',
      color2: '#ff8a3d'
    },
    words: ['demon', 'devil', 'fiend', 'hell', 'infernal', 'imp']
  },
  {
    id: 'nightwing',
    icon: 'moon-star',
    aura: {
      ornament: 'none',
      line: 'storm',
      color: '#8a5cff',
      tint: true,
      sides: 'batwings',
      crest: 'crescent',
      underline: 'wave',
      color2: '#ff5d9e'
    },
    words: ['night', 'bat', 'moon', 'gothic', 'nocturne']
  },
  {
    id: 'champion',
    icon: 'trophy',
    aura: {
      ornament: 'burst',
      line: 'gilded',
      color: '#f5c542',
      tint: false,
      sides: 'laurel',
      crest: 'star',
      underline: 'flourish',
      color2: '#fff1b8'
    },
    words: ['champion', 'hero', 'victor', 'winner', 'olymp', 'legend', 'medal']
  },
  {
    id: 'knight',
    icon: 'swords',
    aura: {
      ornament: 'none',
      line: 'gilded',
      color: '#9fb4d8',
      tint: true,
      sides: 'blades',
      crest: 'sword',
      underline: 'double',
      color2: '#f5c542'
    },
    words: ['knight', 'warrior', 'soldier', 'sword', 'guard', 'paladin', 'samurai']
  },
  {
    id: 'sweetheart',
    icon: 'heart',
    aura: {
      ornament: 'bloom',
      line: 'none',
      color: '#ff5d8f',
      tint: false,
      crest: 'heart',
      sides: 'ribbons',
      underline: 'brush',
      color2: '#ffb3c8'
    },
    words: ['heart', 'sweet', 'romance', 'beloved', 'bride', 'groom']
  },
  {
    id: 'oracle',
    icon: 'eye',
    aura: {
      ornament: 'runes',
      line: 'aurora',
      color: '#5fe3c0',
      tint: false,
      crest: 'eye',
      underline: 'gradient',
      color2: '#8a7bff'
    },
    words: ['oracle', 'seer', 'prophet', 'vision', 'mystic', 'sage', 'shaman']
  },
  {
    id: 'questgiver',
    icon: 'arrow-big-down',
    aura: {
      ornament: 'pulse',
      line: 'none',
      color: '#ffcc33',
      tint: false,
      crest: 'arrow',
      underline: 'rainbow'
    },
    words: ['quest', 'important', 'protagonist', 'focus']
  }
].map((p) => ({ ...p, labelKey: `auras.presets.${p.id}` }))

/** The preset a new effect starts from: a keyword match on the source's
 *  label, else rotate through the presets (so each new effect differs). */
export function suggestPreset(label, index = 0) {
  const low = String(label || '').toLowerCase()
  if (low) {
    const hit = AURA_PRESETS.find((p) => p.words.some((w) => low.includes(w)))
    if (hit) return hit
  }
  const n = AURA_PRESETS.length
  return AURA_PRESETS[(((index | 0) % n) + n) % n]
}

/** The preset an aura currently is (exact look), or null. */
export function presetOf(aura) {
  if (!aura) return null
  const c = String(aura.color || '').toLowerCase()
  const same = (p, k) => (p.aura[k] || 'none') === (aura[k] || 'none')
  return (
    AURA_PRESETS.find(
      (p) =>
        p.aura.ornament === aura.ornament &&
        p.aura.line === aura.line &&
        p.aura.color === c &&
        p.aura.tint === !!aura.tint &&
        same(p, 'crest') &&
        same(p, 'sides') &&
        same(p, 'underline')
    ) || null
  )
}

/** The look a preset applies: every slot set (pieces it lacks = 'none'), so
 *  picking a preset replaces the whole look. A colour ramp keeps the rule's
 *  own second colour when the preset has none. */
export function presetLook(p, current) {
  const out = { crest: 'none', sides: 'none', underline: 'none', ...p.aura }
  if (!p.aura.color2 && current?.color2) out.color2 = current.color2
  return out
}

/** A plain-JSON copy of the look fields (no rule/condition fields). */
export function lookOf(aura) {
  const out = {
    ornament: aura?.ornament || 'none',
    color: aura?.color || '#f5c542',
    line: aura?.line || 'none',
    tint: !!aura?.tint
  }
  if (aura?.crest && aura.crest !== 'none') out.crest = aura.crest
  if (aura?.sides && aura.sides !== 'none') out.sides = aura.sides
  if (aura?.underline && aura.underline !== 'none') out.underline = aura.underline
  if (aura?.color2) out.color2 = aura.color2
  return out
}

/** True when an aura would draw nothing (the data layer treats it as none). */
export function isEmptyLook(aura) {
  return auraIsEmpty(aura)
}

/** Picking a new ornament: the colour follows the ornament's own default
 *  unless the user has picked a colour of their own. */
export function colorAfterOrnament(prevOrnament, nextOrnament, color) {
  const prevDefault = ornamentMeta(prevOrnament).color
  const custom = String(color || '').toLowerCase() !== prevDefault
  return custom ? color : ornamentMeta(nextOrnament).color
}

const DATE_TYPES = new Set(['date', 'date_range'])

/** Is a rule's condition complete enough to save? (An empty "is one of" or
 *  an unbounded range would quietly fall back to "has any value".) */
export function whenComplete(when) {
  if (!when) return true
  if (when.op === 'is') return Array.isArray(when.values) && when.values.length > 0
  if (when.op === 'range') return when.min != null || when.max != null
  return true
}

/** The default condition for a new rule on a trait: a select starts on its
 *  first option ("Element is Fire"), everything else on "has any value". */
export function defaultWhen(def) {
  const first = def?.type === 'select' ? def.config?.options?.[0]?.id : null
  if (first) return { op: 'is', values: [first], min: null, max: null }
  return { op: 'any', values: [], min: null, max: null }
}

// ── Smart starters for a trait's rules ───────────────────────────────────────
// Traits aren't all yes/no: a slider or a year has an ORDER, a select has
// OPTIONS. These build ready-made rule sets that use that shape. `makeId` mints
// rule ids (crypto.randomUUID in the app).

const DEFAULT_OPTION_COLOR = '#6c8ef5' // what the option editor seeds

/** A new rule for a trait: a fitting preset; ordered traits (numbers, ranges,
 *  dates) start scaled + colour-ramped, so the value shows at a glance. */
export function newRuleFor(def, label, index, makeId) {
  const p = suggestPreset(label, index)
  const rule = { id: makeId(), ...presetLook(p), when: defaultWhen(def), scale: false }
  if (canScale(def)) {
    rule.scale = true
    rule.ramp = true
    rule.color2 = p.aura.color2 || secondColor(p.aura)
  }
  return rule
}

/** "Glow with the value": one rule for everyone with a value — the glow
 *  swells and runs cool → hot along the trait's range. */
export function valueGlowRule(makeId) {
  return {
    id: makeId(),
    ornament: 'aura',
    color: '#4fa3ff',
    color2: '#ff4f6d',
    line: 'none',
    tint: false,
    crest: 'none',
    sides: 'none',
    underline: 'gradient',
    when: { op: 'any', values: [], min: null, max: null },
    scale: true,
    ramp: true
  }
}

const TIER_LOOKS = [
  // highest first: on a shared boundary the earlier (higher) tier wins
  {
    ornament: 'crown',
    color: '#f5c542',
    color2: '#fff1b8',
    line: 'gilded',
    tint: false,
    crest: 'none',
    sides: 'laurel',
    underline: 'flourish'
  },
  {
    ornament: 'sparkle',
    color: '#c9d3e6',
    color2: '#ffffff',
    line: 'none',
    tint: false,
    crest: 'diamond',
    sides: 'none',
    underline: 'sparkle'
  },
  {
    ornament: 'aura',
    color: '#cd7f32',
    color2: '#f2b27a',
    line: 'none',
    tint: false,
    crest: 'none',
    sides: 'none',
    underline: 'gradient'
  }
]

/** Round a tier boundary to something people would type. */
function niceStep(v, span) {
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(span, 1e-9))) - 2)
  // (a float step like 0.1 leaves 3.3000000000000003 — round the decimals off)
  const dec = Math.max(0, -Math.round(Math.log10(mag)))
  return Number((Math.round(v / mag) * mag).toFixed(dec))
}

/** Gold / silver / bronze tiers over the trait's range split in thirds —
 *  `span` = { lo, hi } (the trait's min/max, else what the data spans).
 *  Returns [] when there's no range to split. */
export function tierRules(def, span, makeId) {
  const lo = def?.config?.min ?? span?.lo
  const hi = def?.config?.max ?? span?.hi
  if (lo == null || hi == null || !(hi > lo) || !canScale(def)) return []
  const w = hi - lo
  const isYear = def.type === 'date' || def.type === 'date_range'
  const cut = (k) => (isYear ? Math.round(lo + (w * k) / 3) : niceStep(lo + (w * k) / 3, w))
  const a = cut(1)
  const b = cut(2)
  const bounds = [
    [b, null],
    [a, b],
    [null, a]
  ]
  return TIER_LOOKS.map((look, i) => ({
    id: makeId(),
    ...look,
    when: { op: 'range', values: [], min: bounds[i][0], max: bounds[i][1] },
    scale: false
  }))
}

/** One rule per select option (up to `max`): each option's own colour when
 *  it has one, a preset look picked from the option's name. */
export function optionRules(def, makeId, max = 24) {
  const opts = (def?.config?.options || []).slice(0, max)
  return opts.map((o, i) => {
    const p = suggestPreset(o.label, i)
    const own = o.color && String(o.color).toLowerCase() !== DEFAULT_OPTION_COLOR
    const look = presetLook(p)
    return {
      id: makeId(),
      ...look,
      color: own ? String(o.color).toLowerCase() : look.color,
      when: { op: 'is', values: [o.id], min: null, max: null },
      scale: false
    }
  })
}

/** A short, translatable summary of a rule's condition:
 *  { key, params, scaled } — render as t(key, params) (+ the scaled note).
 *  `optionName(opt)` names a select option (pass optionLabel from dataLabels). */
export function conditionSummary(rule, def, optionName = (o) => o.label) {
  const w = rule?.when || { op: 'any', values: [], min: null, max: null }
  const scaled = (!!rule?.scale || !!rule?.ramp) && !!def && canScale(def)
  if (def?.type === 'boolean') return { key: 'auras.when.sumChecked', params: {}, scaled }
  if (w.op === 'is' && w.values?.length) {
    if (def?.type === 'select') {
      const opts = def.config?.options || []
      const names = w.values
        .map((id) => opts.find((o) => o.id === id))
        .filter(Boolean)
        .map((o) => optionName(o))
      return { key: 'auras.when.sumIs', params: { v: names.join(', ') }, scaled }
    }
    return { key: 'auras.when.sumContains', params: { v: w.values.join(', ') }, scaled }
  }
  if (w.op === 'range' && (w.min != null || w.max != null)) {
    const years = DATE_TYPES.has(def?.type)
    const params = { min: w.min ?? '', max: w.max ?? '' }
    let key
    if (w.min != null && w.max != null) key = years ? 'sumYearBetween' : 'sumBetween'
    else if (w.min != null) key = years ? 'sumYearFrom' : 'sumAtLeast'
    else key = years ? 'sumYearUntil' : 'sumAtMost'
    return { key: 'auras.when.' + key, params, scaled }
  }
  return { key: 'auras.when.sumAny', params: {}, scaled }
}

/** Hex '#rrggbb' → [r, g, b] in 0..1 (bad input → warm gold). */
export function hexToRgb01(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  const n = parseInt(m ? m[1] : 'f5c542', 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
