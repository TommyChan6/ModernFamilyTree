import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import {
  AURA_CRESTS,
  AURA_LINES,
  AURA_ORNAMENTS,
  AURA_SIDES,
  auraIsEmpty,
  auraLineBetween,
  auraOnNode,
  matchStrength,
  mixColor,
  resolveAuras,
  sanitizeAura,
  sanitizeTraitAuras,
  sanitizeWhen,
  secondColor,
  valuePosition,
  whenOpsFor
} from '../src/shared/auras'
import { channelHandlers, EMPTY_DB, seedSampleData } from '../src/shared/dbCore'
import { LINE_FX } from '../src/renderer/src/components/graph/webgl/lineFx.js'
import {
  AURA_CREST_IDS,
  AURA_SHADER_IDS,
  AURA_SIDES_IDS,
  packAuraId
} from '../src/renderer/src/components/graph/webgl/NodeMaterial.js'
import { packAuraK, packRGB } from '../src/renderer/src/components/graph/webgl/NodeLayer.js'
import {
  AURA_PRESETS,
  newRuleFor,
  optionRules,
  presetLook,
  presetOf,
  tierRules,
  valueGlowRule
} from '../src/renderer/src/components/auras/auraCatalog.js'

const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {}
}

const sel = (over = {}) => ({
  id: 'el',
  type: 'select',
  order: 0,
  config: {
    options: [
      { id: 'fire', label: 'Fire' },
      { id: 'water', label: 'Water' }
    ]
  },
  ...over
})
const num = (over = {}) => ({
  id: 'mag',
  type: 'slider',
  order: 1,
  config: { min: 0, max: 100 },
  ...over
})
const val = (person_id, field_id, value) => ({ id: randomUUID(), person_id, field_id, value })
const flame = { ornament: 'flame', color: '#ff7a1a', line: 'ember', tint: false }

describe('auras — catalogs', () => {
  it('the line ids match the renderer line-effect catalog', () => {
    expect([...AURA_LINES].sort()).toEqual(LINE_FX.map((f) => f.id).sort())
  })
  it('every ornament has a shader id (none = 0, the rest unique)', () => {
    expect(AURA_SHADER_IDS.none).toBe(0)
    const ids = AURA_ORNAMENTS.filter((o) => o !== 'none').map((o) => AURA_SHADER_IDS[o])
    expect(ids.every((n) => n > 0)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('packs the aura colour into one float-exact integer (no extra attribute)', () => {
    // The node shader is at the 16 vertex-attribute limit, so the colour rides
    // in iAura.w; the shader unpacks it with floor/mod — mirror that here.
    const unpack = (w) => [Math.floor(w / 65536), Math.floor(w / 256) % 256, w % 256]
    expect(unpack(packRGB([1, 0.5, 0]))).toEqual([255, 128, 0])
    expect(packRGB([1, 1, 1])).toBeLessThan(2 ** 24) // exact in float32
    expect(Math.fround(packRGB([0.2, 0.4, 0.6]))).toBe(packRGB([0.2, 0.4, 0.6]))
    expect(packRGB(null)).toBe(0xffffff)
  })
})

describe('auras — sanitizing', () => {
  it('cleans an aura and drops one that would draw nothing', () => {
    expect(sanitizeAura({ ornament: 'crown', color: '#ABCDEF', line: 'gilded', tint: 1 })).toEqual({
      ornament: 'crown',
      color: '#abcdef',
      line: 'gilded',
      tint: true
    })
    expect(sanitizeAura({ ornament: 'none', line: 'none', tint: false })).toBeNull()
    expect(sanitizeAura({ ornament: 'nope', line: 'lava', tint: false })).toBeNull()
    expect(sanitizeAura(null)).toBeNull()
    expect(sanitizeAura({ ornament: 'halo', color: 'red' }).color).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('offers the right condition ops per trait type', () => {
    expect(whenOpsFor({ type: 'boolean' })).toEqual(['any'])
    expect(whenOpsFor({ type: 'select' })).toEqual(['any', 'is'])
    expect(whenOpsFor({ type: 'slider' })).toEqual(['any', 'range'])
    expect(whenOpsFor({ type: 'date' })).toEqual(['any', 'range'])
  })

  it('validates conditions against the def', () => {
    // dangling option ids drop; an empty "is one of" falls back to any
    expect(sanitizeWhen({ op: 'is', values: ['fire', 'ghost'] }, sel()).values).toEqual(['fire'])
    expect(sanitizeWhen({ op: 'is', values: ['ghost'] }, sel()).op).toBe('any')
    // a range op on a select is not allowed
    expect(sanitizeWhen({ op: 'range', min: 1 }, sel()).op).toBe('any')
    // reversed bounds are swapped; a boundless range is just "any"
    expect(sanitizeWhen({ op: 'range', min: 80, max: 20 }, num())).toMatchObject({
      min: 20,
      max: 80
    })
    expect(sanitizeWhen({ op: 'range' }, num()).op).toBe('any')
  })

  it('cleans a rule list: ids kept unique, scale only on numbers, nothing-rules dropped', () => {
    const rules = sanitizeTraitAuras(
      [
        { id: 'a', ...flame, when: { op: 'is', values: ['fire'] }, scale: true },
        { id: 'a', ...flame, when: { op: 'any' } },
        { ornament: 'none', line: 'none', tint: false, when: { op: 'any' } },
        'junk'
      ],
      sel(),
      (i) => 'gen-' + i
    )
    expect(rules).toHaveLength(2)
    expect(rules[0]).toMatchObject({ id: 'a', scale: false })
    expect(rules[1].id).toBe('gen-1')
    expect(sanitizeTraitAuras('nope', sel())).toEqual([])
  })
})

describe('auras — matching', () => {
  it('select / boolean / text', () => {
    const r = { when: { op: 'is', values: ['fire'], min: null, max: null }, scale: false }
    expect(matchStrength(r, sel(), 'fire')).toBe(1)
    expect(matchStrength(r, sel(), 'water')).toBe(0)
    const any = { when: { op: 'any', values: [], min: null, max: null }, scale: false }
    expect(matchStrength(any, { type: 'boolean', config: {} }, true)).toBe(1)
    expect(matchStrength(any, { type: 'boolean', config: {} }, false)).toBe(0)
    expect(matchStrength(any, { type: 'text', config: {} }, '   ')).toBe(0)
    const smith = { when: { op: 'is', values: ['Smith'], min: null, max: null }, scale: false }
    expect(matchStrength(smith, { type: 'text', config: {} }, 'Blacksmith')).toBe(1)
  })

  it('numeric ranges, scaled strength, unknowns', () => {
    const r = { when: { op: 'range', values: [], min: 50, max: null }, scale: true }
    expect(matchStrength(r, num(), 40)).toBe(0)
    expect(matchStrength(r, num(), 50)).toBeCloseTo(0.3)
    expect(matchStrength(r, num(), 100)).toBeCloseTo(1)
    expect(matchStrength(r, num(), null)).toBe(0) // unknown is not a match
    // no bounds anywhere → full strength
    const free = { when: { op: 'any', values: [], min: null, max: null }, scale: true }
    expect(matchStrength(free, { type: 'number', config: {} }, 7)).toBe(1)
  })

  it('dates compare by year', () => {
    const d = { type: 'date', config: {} }
    const r = { when: { op: 'range', values: [], min: 1800, max: 1899 }, scale: false }
    expect(matchStrength(r, d, { year: 1850, month: null, day: null })).toBe(1)
    expect(matchStrength(r, d, { year: 1900, month: null, day: null })).toBe(0)
  })
})

describe('auras — resolution', () => {
  const tags = [
    {
      id: 't1',
      label: 'Royals',
      aura: { ornament: 'crown', color: '#e8b931', line: 'gilded', tint: false }
    },
    { id: 't2', label: 'Plain' }
  ]
  const entityTags = [
    { id: 'e1', entity_id: 'p1', tag_id: 't1' },
    { id: 'e2', entity_id: 'p2', tag_id: 't1' },
    { id: 'e3', entity_id: 'p3', tag_id: 't2' }
  ]

  it('members of a tag wear its aura; counts per source', () => {
    const { byPerson, counts } = resolveAuras({ tags, entityTags, defs: [], values: [] })
    expect(byPerson.get('p1')).toMatchObject({ ornament: 'crown', line: 'gilded', intensity: 1 })
    expect(byPerson.has('p3')).toBe(false)
    expect(counts.get('tag:t1')).toBe(2)
  })

  it('specific trait rules beat tags; slots combine across sources', () => {
    const defs = [
      sel({
        auras: [
          {
            id: 'r1',
            ornament: 'flame',
            color: '#ff7a1a',
            line: 'none',
            tint: false,
            when: { op: 'is', values: ['fire'] }
          }
        ]
      })
    ]
    const values = [val('p1', 'el', 'fire')]
    const { byPerson } = resolveAuras({ tags, entityTags, defs, values })
    const p1 = byPerson.get('p1')
    expect(p1.ornament).toBe('flame') // the rule wins the ornament…
    expect(p1.line).toBe('gilded') // …the tag still gives its line
    expect(p1.sources.map((s) => s.kind)).toEqual(['trait', 'tag'])
  })

  it('broad "any value" rules rank below tags', () => {
    const defs = [
      sel({
        auras: [
          {
            id: 'r',
            ornament: 'frost',
            color: '#9fdcff',
            line: 'none',
            tint: false,
            when: { op: 'any' }
          }
        ]
      })
    ]
    const { byPerson } = resolveAuras({
      tags,
      entityTags,
      defs,
      values: [val('p1', 'el', 'water')]
    })
    expect(byPerson.get('p1').ornament).toBe('crown')
  })

  it('respects personIds and ignores garbage auras', () => {
    const bad = [{ id: 't9', aura: { ornament: 'lava' } }]
    const rows = [{ id: 'x', entity_id: 'p1', tag_id: 't9' }]
    expect(resolveAuras({ tags: bad, entityTags: rows, defs: [], values: [] }).byPerson.size).toBe(
      0
    )
    const { byPerson } = resolveAuras({ tags, entityTags, defs: [], values: [], personIds: ['p2'] })
    expect([...byPerson.keys()]).toEqual(['p2'])
  })

  it('a bond wears a line only when both ends share it', () => {
    expect(auraLineBetween({ line: 'ember' }, { line: 'ember' })).toBe('ember')
    expect(auraLineBetween({ line: 'ember' }, { line: 'river' })).toBeNull()
    expect(auraLineBetween({ line: 'ember' }, null)).toBeNull()
    expect(auraLineBetween({ line: 'none' }, { line: 'none' })).toBeNull()
  })
})

describe('auras — channels', () => {
  let db
  beforeEach(() => {
    db = EMPTY_DB()
    const pid = randomUUID()
    db.projects[pid] = { id: pid, name: 'T', created_at: env.nowStr(), updated_at: env.nowStr() }
    db.activeProjectId = pid
    seedSampleData(db, pid, env)
  })

  it('tags carry a sanitized aura; null removes it; one undo step', async () => {
    const tag = await channelHandlers['tags:create'](db, { label: 'Mages' }, env)
    expect(tag.aura).toBeUndefined()
    const up = await channelHandlers['tags:update'](
      db,
      { id: tag.id, aura: { ornament: 'sparkle', color: '#B07CFF', line: 'neon', tint: true } },
      env
    )
    expect(up.aura).toEqual({ ornament: 'sparkle', color: '#b07cff', line: 'neon', tint: true })
    await channelHandlers['history:undo'](db, {}, env)
    expect(db.tags[tag.id].aura).toBeUndefined()
    await channelHandlers['history:redo'](db, {}, env)
    expect(db.tags[tag.id].aura.ornament).toBe('sparkle')
    const off = await channelHandlers['tags:update'](db, { id: tag.id, aura: null }, env)
    expect(off.aura).toBeUndefined()
  })

  it('trait rules are sanitized and re-checked when options change', async () => {
    const { def } = await channelHandlers['fields:createDef'](
      db,
      { type: 'select', label: 'Element', config: sel().config },
      env
    )
    const up = await channelHandlers['fields:updateDef'](
      db,
      {
        id: def.id,
        auras: [
          { ...flame, when: { op: 'is', values: ['fire'] } },
          {
            ornament: 'frost',
            color: '#9fdcff',
            line: 'none',
            tint: false,
            when: { op: 'is', values: ['water'] }
          }
        ]
      },
      env
    )
    expect(up.auras).toHaveLength(2)
    expect(up.auras[0].id).toBeTruthy()
    // remove the Water option: its rule degrades to "has any value"
    const cut = await channelHandlers['fields:updateDef'](
      db,
      { id: def.id, config: { options: [{ id: 'fire', label: 'Fire' }] } },
      env
    )
    expect(cut.auras[1].when.op).toBe('any')
    const none = await channelHandlers['fields:updateDef'](db, { id: def.id, auras: [] }, env)
    expect(none.auras).toBeUndefined()
  })

  it('project copies keep auras', async () => {
    const tag = await channelHandlers['tags:create'](
      db,
      { label: 'Royals', aura: { ...flame } },
      env
    )
    expect(tag.aura.ornament).toBe('flame')
    const file = await channelHandlers['projects:export'](db, { id: db.activeProjectId }, env)
    const json = JSON.stringify(file)
    expect(json).toContain('"ornament":"flame"')
  })
})

// ── Pieces (crest / sides / underline), second colour, value ramps ──────────

describe('auras — pieces', () => {
  it('sanitizes pieces and a second colour; a piece alone is an effect', () => {
    const a = sanitizeAura({
      ornament: 'none',
      line: 'none',
      tint: false,
      crest: 'heart',
      sides: 'lava-wings',
      underline: 'wave',
      color: '#FF0000',
      color2: '#00FF00'
    })
    expect(a).toEqual({
      ornament: 'none',
      color: '#ff0000',
      line: 'none',
      tint: false,
      crest: 'heart',
      underline: 'wave',
      color2: '#00ff00'
    })
    expect(sanitizeAura({ ornament: 'none', sides: 'wings' })).toMatchObject({ sides: 'wings' })
    expect(sanitizeAura({ ornament: 'none', crest: 'nope', underline: 'x' })).toBeNull()
    expect(auraIsEmpty({ ornament: 'none', underline: 'glow' })).toBe(false)
    expect(auraIsEmpty({ ornament: 'none', line: 'none' })).toBe(true)
  })

  it('every crest / side piece has a unique shader id that fits its 4 bits', () => {
    for (const [list, ids] of [
      [AURA_CRESTS, AURA_CREST_IDS],
      [AURA_SIDES, AURA_SIDES_IDS]
    ]) {
      expect(ids.none).toBe(0)
      const nums = list.filter((x) => x !== 'none').map((x) => ids[x])
      expect(nums.every((n) => n > 0 && n < 16)).toBe(true)
      expect(new Set(nums).size).toBe(nums.length)
    }
    expect(AURA_ORNAMENTS.every((o) => (AURA_SHADER_IDS[o] ?? -1) < 32)).toBe(true)
  })

  it('packs ornament + crest + sides into one float-exact id (shader decode mirrored)', () => {
    const x = packAuraId(14, 9, 7)
    expect(Math.fround(x)).toBe(x)
    expect([x % 32, Math.floor(x / 32) % 16, Math.floor(x / 512)]).toEqual([14, 9, 7])
    expect(packAuraId(3)).toBe(3) // an ornament alone keeps its old id
  })

  it('packs strengths + the piece colour into iAura.y (23 bits)', () => {
    const y = packAuraK(1, 0.4, [1, 0.5, 0])
    expect(Math.fround(y)).toBe(y)
    expect(y).toBeLessThan(2 ** 24)
    expect(y % 16).toBe(15)
    expect(Math.floor(y / 16) % 16).toBe(6)
    const pc = Math.floor(y / 256)
    expect([Math.floor(pc / 1024), Math.floor(pc / 32) % 32, pc % 32]).toEqual([31, 16, 0])
  })

  it('pieces resolve slot by slot across sources', () => {
    const tags = [
      { id: 't1', aura: { ornament: 'none', color: '#e8b931', line: 'none', crest: 'star' } }
    ]
    const entityTags = [{ id: 'e1', entity_id: 'p1', tag_id: 't1' }]
    const defs = [
      sel({
        auras: [
          {
            id: 'r',
            ornament: 'none',
            color: '#3366ff',
            line: 'none',
            sides: 'wings',
            underline: 'glow',
            color2: '#ff00aa',
            when: { op: 'is', values: ['fire'] }
          }
        ]
      })
    ]
    const { byPerson } = resolveAuras({ tags, entityTags, defs, values: [val('p1', 'el', 'fire')] })
    const p1 = byPerson.get('p1')
    expect(p1).toMatchObject({
      ornament: 'none',
      crest: 'star',
      sides: 'wings',
      underline: 'glow',
      underlineColor: '#3366ff',
      underlineColor2: '#ff00aa'
    })
    expect(p1.pieceColor).toBe('#e8b931') // the crest's source colours the pieces
    expect(auraOnNode(p1)).toBe(true)
    expect(auraOnNode({ ornament: 'none', crest: 'none', sides: 'none' })).toBe(false)
  })
})

describe('auras — value ramps and scales', () => {
  it('ramp / scale only stick on ordered traits (numbers, ranges, dates)', () => {
    const rule = { ...flame, when: { op: 'any' }, scale: true, ramp: true }
    expect(sanitizeTraitAuras([rule], sel())[0]).toMatchObject({ scale: false })
    expect(sanitizeTraitAuras([rule], sel())[0].ramp).toBeUndefined()
    expect(sanitizeTraitAuras([rule], num())[0]).toMatchObject({ scale: true, ramp: true })
    expect(sanitizeTraitAuras([rule], { type: 'date', config: {} })[0].ramp).toBe(true)
  })

  it('valuePosition: the rule range, then the trait range, then the data', () => {
    const any = { when: { op: 'any', values: [], min: null, max: null } }
    expect(valuePosition(any, num(), 25)).toBeCloseTo(0.25)
    const r = { when: { op: 'range', values: [], min: 50, max: 70 } }
    expect(valuePosition(r, num(), 60)).toBeCloseTo(0.5)
    const free = { type: 'number', config: {} }
    expect(valuePosition(any, free, 7)).toBeNull()
    expect(valuePosition(any, free, 7, { lo: 5, hi: 9 })).toBeCloseTo(0.5)
  })

  it('a ramped rule colours each bearer by their value; scale uses the data span', () => {
    const defs = [
      {
        id: 'pow',
        type: 'number',
        order: 0,
        config: {},
        auras: [
          {
            id: 'r',
            ornament: 'aura',
            color: '#0000ff',
            color2: '#ff0000',
            line: 'none',
            when: { op: 'any' },
            scale: true,
            ramp: true
          }
        ]
      }
    ]
    const values = [val('lo', 'pow', 10), val('mid', 'pow', 20), val('hi', 'pow', 30)]
    const { byPerson } = resolveAuras({ tags: [], entityTags: [], defs, values })
    expect(byPerson.get('lo').color).toBe('#0000ff')
    expect(byPerson.get('hi').color).toBe('#ff0000')
    const mid = byPerson.get('mid').color
    expect(mid).not.toBe('#0000ff')
    expect(mid).not.toBe('#ff0000')
    expect(byPerson.get('lo').intensity).toBeCloseTo(0.3)
    expect(byPerson.get('hi').intensity).toBeCloseTo(1)
  })

  it('mixColor / secondColor', () => {
    expect(mixColor('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixColor('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixColor('#ff0000', '#0000ff', 0.5)).toMatch(/^#[0-9a-f]{6}$/)
    expect(secondColor({ color: '#123456', color2: '#ABCDEF' })).toBe('#abcdef')
    const partner = secondColor({ color: '#3366ff' })
    expect(partner).toMatch(/^#[0-9a-f]{6}$/)
    expect(partner).not.toBe('#3366ff')
  })
})

describe('auras — smart starters (catalog)', () => {
  let n = 0
  const id = () => 'id' + n++

  it('tiers split the trait range in thirds, highest first', () => {
    const rules = tierRules(num(), null, id)
    expect(rules.map((r) => [r.when.min, r.when.max])).toEqual([
      [67, null],
      [33, 67],
      [null, 33]
    ])
    expect(rules[0].ornament).toBe('crown')
    // dates fall back to what the data spans, in whole years
    const years = tierRules({ type: 'date', config: {} }, { lo: 1800, hi: 1950 }, id)
    expect(years[1].when).toMatchObject({ min: 1850, max: 1900 })
    expect(tierRules(sel(), { lo: 0, hi: 1 }, id)).toEqual([])
    // and every tier survives sanitizing as a real range rule
    expect(sanitizeTraitAuras(rules, num()).map((r) => r.when.op)).toEqual([
      'range',
      'range',
      'range'
    ])
  })

  it('one rule per select option, in the option colour when it has its own', () => {
    const def = sel({
      config: {
        options: [
          { id: 'fire', label: 'Fire', color: '#ff3300' },
          { id: 'ice', label: 'Ice', color: '#6c8ef5' }
        ]
      }
    })
    const rules = optionRules(def, id)
    expect(rules.map((r) => r.when.values)).toEqual([['fire'], ['ice']])
    expect(rules[0].color).toBe('#ff3300')
    expect(rules[1].color).not.toBe('#6c8ef5') // the editor's default blue → a preset colour
    expect(rules[1].ornament).toBe('frost') // "Ice" suggests Frostborn
  })

  it('a new rule on an ordered trait starts scaled and ramped', () => {
    const r = newRuleFor(num(), 'Magic', 0, id)
    expect(r).toMatchObject({ scale: true, ramp: true })
    expect(r.color2).toMatch(/^#[0-9a-f]{6}$/)
    expect(newRuleFor(sel(), 'Element', 0, id)).toMatchObject({ scale: false })
    expect(valueGlowRule(id)).toMatchObject({ scale: true, ramp: true, when: { op: 'any' } })
  })

  it('presets with pieces round-trip through presetOf', () => {
    for (const p of AURA_PRESETS) expect(presetOf(presetLook(p))?.id).toBe(p.id)
  })
})
