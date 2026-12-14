import { describe, it, expect } from 'vitest'
import {
  SmartContext,
  conditionIssue,
  evaluateSmartTags,
  generationDepths,
  membershipIndex,
  newCondition,
  opsFor,
  remapRule,
  sanitizeRule,
  testValue,
  withOp
} from '../src/shared/smartTags'

const y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })

const defs = [
  { id: 'job', type: 'text', config: {} },
  {
    id: 'house',
    type: 'select',
    config: {
      options: [
        { id: 'stark', label: 'Stark' },
        { id: 'tully', label: 'Tully' }
      ]
    }
  },
  { id: 'knight', type: 'boolean', config: {} },
  { id: 'height', type: 'number', config: {} },
  { id: 'wealth', type: 'number_range', config: {} },
  { id: 'wed', type: 'date', config: {} },
  { id: 'reign', type: 'date_range', config: {} }
]

const persons = [
  { id: 'a', birth: y(1880), death: y(1950) },
  { id: 'b', birth: y(1885), death: null },
  { id: 'c', birth: y(1910), death: y(1990) },
  { id: 'd', birth: null, death: null }
]

const values = [
  { person_id: 'a', field_id: 'job', value: 'Blacksmith' },
  { person_id: 'b', field_id: 'job', value: 'Miner' },
  { person_id: 'c', field_id: 'job', value: 'Smith' },
  { person_id: 'a', field_id: 'house', value: 'stark' },
  { person_id: 'b', field_id: 'house', value: 'tully' },
  { person_id: 'a', field_id: 'knight', value: true },
  { person_id: 'b', field_id: 'knight', value: false },
  { person_id: 'a', field_id: 'height', value: 180 },
  { person_id: 'b', field_id: 'height', value: 165 },
  { person_id: 'a', field_id: 'wealth', value: { a: 10, b: 20 } },
  { person_id: 'a', field_id: 'wed', value: y(1905) },
  { person_id: 'b', field_id: 'reign', value: { from: y(1920), to: y(1930) } }
]

const relationships = [
  { person_a_id: 'a', person_b_id: 'c', type: 'parent_child' },
  { person_a_id: 'a', person_b_id: 'b', type: 'spouse' },
  { person_a_id: 'c', person_b_id: 'd', type: 'rival' }
]

const input = (tags, extra = {}) => ({
  persons,
  defs,
  values,
  relationships,
  entityTags: [{ entity_id: 'd', tag_id: 'manual' }],
  tags: [{ id: 'manual', source: 'manual' }, ...tags],
  refYear: 2026,
  ...extra
})

const rule = (conditions, match = 'all') => ({ match, conditions })
const c = (fieldId, op, value, id = fieldId + op) => ({ id, fieldId, op, value })
const membersOf = (r, extra) =>
  evaluateSmartTags(input([{ id: 's', source: 'derived', rule: r }], extra)).get('s')

describe('smart tags — trait conditions', () => {
  it('text contains / equals / not contains, case- and accent-insensitive', () => {
    expect(membersOf(rule([c('job', 'contains', 'SMITH')]))).toEqual(['a', 'c'])
    expect(membersOf(rule([c('job', 'equals', ' smith ')]))).toEqual(['c'])
    expect(membersOf(rule([c('job', 'not_contains', 'smith')]))).toEqual(['b'])
    const accented = [{ person_id: 'a', field_id: 'job', value: 'Forgeron Élu' }]
    expect(membersOf(rule([c('job', 'contains', 'elu')]), { values: accented })).toEqual(['a'])
  })

  it('select any of / none of; set / unset', () => {
    expect(membersOf(rule([c('house', 'any_of', ['stark', 'tully'])]))).toEqual(['a', 'b'])
    expect(membersOf(rule([c('house', 'none_of', ['stark'])]))).toEqual(['b'])
    expect(membersOf(rule([c('house', 'set')]))).toEqual(['a', 'b'])
    expect(membersOf(rule([c('house', 'unset')]))).toEqual(['c', 'd'])
  })

  it('booleans: yes / no / unset', () => {
    expect(membersOf(rule([c('knight', 'is_true')]))).toEqual(['a'])
    expect(membersOf(rule([c('knight', 'is_false')]))).toEqual(['b'])
    expect(membersOf(rule([c('knight', 'unset')]))).toEqual(['c', 'd'])
  })

  it('numbers and ranges: range, equals, greater / less than', () => {
    expect(membersOf(rule([c('height', 'range', { min: 170, max: null })]))).toEqual(['a'])
    expect(membersOf(rule([c('height', 'equals', 165)]))).toEqual(['b'])
    expect(membersOf(rule([c('height', 'lt', 170)]))).toEqual(['b'])
    // a range value overlaps the asked range
    expect(membersOf(rule([c('wealth', 'range', { min: 15, max: 30 })]))).toEqual(['a'])
    expect(membersOf(rule([c('wealth', 'gt', 19)]))).toEqual(['a'])
  })

  it('dates by year: before / after / range, date ranges by overlap', () => {
    expect(membersOf(rule([c('wed', 'after', 1900)]))).toEqual(['a'])
    expect(membersOf(rule([c('wed', 'before', 1905)]))).toEqual([])
    expect(membersOf(rule([c('reign', 'range', { min: 1925, max: 1926 })]))).toEqual(['b'])
    expect(membersOf(rule([c('reign', 'before', 1921)]))).toEqual(['b'])
  })

  it('all vs any', () => {
    const conds = [c('job', 'contains', 'smith'), c('knight', 'is_true')]
    expect(membersOf(rule(conds, 'all'))).toEqual(['a'])
    expect(membersOf(rule(conds, 'any'))).toEqual(['a', 'c'])
  })
})

describe('smart tags — built-ins', () => {
  it('birth decade is / before / after', () => {
    expect(membersOf(rule([c('@birthDecade', 'is', 1880)]))).toEqual(['a', 'b'])
    expect(membersOf(rule([c('@birthDecade', 'is', 1887)]))).toEqual(['a', 'b'])
    expect(membersOf(rule([c('@birthDecade', 'after', 1880)]))).toEqual(['c'])
    expect(membersOf(rule([c('@birthDecade', 'before', 1890)]))).toEqual(['a', 'b'])
  })

  it('alive in a year (unknown death = at most 100 years, never past now)', () => {
    expect(membersOf(rule([c('@aliveIn', 'is', 1960)]))).toEqual(['b', 'c'])
    expect(membersOf(rule([c('@aliveIn', 'is', 1990)]))).toEqual(['c'])
    expect(membersOf(rule([c('@aliveIn', 'range', { min: 1951, max: 1960 })]))).toEqual(['b', 'c'])
  })

  it('generation (1-based; married-in partners share their partner’s row)', () => {
    const gens = generationDepths(['a', 'b', 'c', 'd'], relationships, (t) =>
      t === 'parent_child' ? 'vertical' : t === 'spouse' ? 'horizontal' : 'none'
    )
    expect([...gens.values()]).toEqual([0, 0, 1, 0])
    expect(membersOf(rule([c('@generation', 'is', 2)]))).toEqual(['c'])
    expect(membersOf(rule([c('@generation', 'range', { min: 1, max: 1 })]))).toEqual([
      'a',
      'b',
      'd'
    ])
  })

  it('has a relationship of a type', () => {
    expect(membersOf(rule([c('@relType', 'has', 'rival')]))).toEqual(['c', 'd'])
    expect(membersOf(rule([c('@relType', 'has_not', 'spouse')]))).toEqual(['c', 'd'])
  })

  it('member of another tag, manual or smart; cycles read as empty', () => {
    expect(membersOf(rule([c('@tag', 'in', 'manual')]))).toEqual(['d'])
    expect(membersOf(rule([c('@tag', 'not_in', 'manual')]))).toEqual(['a', 'b', 'c'])
    const res = evaluateSmartTags(
      input([
        { id: 's1', source: 'derived', rule: rule([c('job', 'contains', 'smith')]) },
        {
          id: 's2',
          source: 'derived',
          rule: rule([c('@tag', 'in', 's1'), c('@birthDecade', 'is', 1910)])
        },
        { id: 'x', source: 'derived', rule: rule([c('@tag', 'in', 'y')]) },
        { id: 'y', source: 'derived', rule: rule([c('@tag', 'in', 'x')]) }
      ])
    )
    expect(res.get('s2')).toEqual(['c'])
    expect(res.get('x')).toEqual([])
    expect(res.get('y')).toEqual([])
    expect(res.has('manual')).toBe(false)
  })
})

describe('smart tags — robustness', () => {
  it('an empty rule has no members; a missing rule too', () => {
    expect(membersOf(rule([]))).toEqual([])
    expect(membersOf(null)).toEqual([])
    expect(membersOf(rule([], 'any'))).toEqual([])
  })

  it('a deleted trait or option evaluates false and never throws', () => {
    expect(membersOf(rule([c('gone', 'unset')]))).toEqual([])
    expect(membersOf(rule([c('house', 'any_of', ['lannister'])]))).toEqual([])
    expect(membersOf(rule([c('house', 'none_of', ['lannister'])]))).toEqual([])
    // A deleted tag
    expect(membersOf(rule([c('@tag', 'not_in', 'nope')]))).toEqual([])
    // An op that no longer fits the type (after a type change)
    expect(membersOf(rule([c('house', 'contains', 'st')]))).toEqual([])
  })

  it('reports why a condition is broken', () => {
    const map = new Map(defs.map((d) => [d.id, d]))
    expect(conditionIssue(c('gone', 'set'), map)).toBe('missingTrait')
    expect(conditionIssue(c('house', 'any_of', ['zz']), map)).toBe('missingOption')
    expect(conditionIssue(c('house', 'any_of', []), map)).toBe('incomplete')
    expect(conditionIssue(c('house', 'contains', 'x'), map)).toBe('badOp')
    expect(conditionIssue(c('@tag', 'in', 'q'), map, new Set(['manual']))).toBe('missingTag')
    expect(conditionIssue(c('height', 'range', { min: null, max: null }), map)).toBe('incomplete')
    expect(conditionIssue(c('job', 'contains', 'smith'), map)).toBe(null)
  })

  it('is fast enough for 5 000 people', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({
      id: 'p' + i,
      birth: y(1800 + (i % 200))
    }))
    const vals = many.map((p, i) => ({
      person_id: p.id,
      field_id: 'job',
      value: i % 3 ? 'Smith' : 'Miner'
    }))
    const rels = many.slice(1).map((p, i) => ({
      person_a_id: many[i].id,
      person_b_id: p.id,
      type: i % 2 ? 'parent_child' : 'spouse'
    }))
    const tags = Array.from({ length: 8 }, (_, i) => ({
      id: 't' + i,
      source: 'derived',
      rule: rule(
        [
          c('job', 'contains', 'smi'),
          c('@generation', 'range', { min: 1, max: 50 }),
          c('@aliveIn', 'is', 1900 + i)
        ],
        'all'
      )
    }))
    // warm the JIT once (a cold first call measures the machine, not the code)
    evaluateSmartTags({ persons: many, defs, values: vals, relationships: rels, tags })
    const t0 = performance.now()
    const res = evaluateSmartTags({ persons: many, defs, values: vals, relationships: rels, tags })
    const ms = performance.now() - t0
    expect(res.size).toBe(8)
    expect(ms).toBeLessThan(250)
  })

  it('a context answers repeated previews from the same indexes', () => {
    const ctx = new SmartContext(input([]))
    expect(ctx.members(rule([c('job', 'contains', 'smith')]))).toEqual(['a', 'c'])
    expect(ctx.members(rule([c('job', 'contains', 'miner')]))).toEqual(['b'])
  })
})

describe('smart tags — sanitizing, remapping, store glue', () => {
  it('sanitizes rules: match, ops per type, values, caps, ids', () => {
    const r = sanitizeRule(
      {
        match: 'whatever',
        conditions: [
          { fieldId: 'house', op: 'contains', value: 'x' },
          { id: 'k', fieldId: 'height', op: 'range', value: { min: '9', max: 3 } },
          { fieldId: '', op: 'set' },
          'junk',
          { fieldId: '@birthDecade', op: 'is', value: '1880' }
        ]
      },
      defs,
      (i) => 'id' + i
    )
    expect(r.match).toBe('all')
    expect(r.conditions).toEqual([
      { id: 'id0', fieldId: 'house', op: 'any_of', value: [] },
      { id: 'k', fieldId: 'height', op: 'range', value: { min: 3, max: 9 } },
      { id: 'id2', fieldId: '@birthDecade', op: 'is', value: 1880 }
    ])
    expect(sanitizeRule(null)).toBe(null)
    const big = sanitizeRule({
      conditions: Array.from({ length: 40 }, () => ({ fieldId: 'job', op: 'set' }))
    })
    expect(big.conditions.length).toBe(12)
  })

  it('remaps trait, tag and custom relationship-type ids', () => {
    const r = remapRule(
      rule([
        c('job', 'set'),
        c('@tag', 'in', 'old'),
        c('@relType', 'has', 'ctype'),
        c('@aliveIn', 'is', 1900)
      ]),
      new Map([['job', 'job2']]),
      new Map([['old', 'new']]),
      new Map([['ctype', 'ctype2']])
    )
    expect(r.conditions.map((x) => [x.fieldId, x.value])).toEqual([
      ['job2', undefined],
      ['@tag', 'new'],
      ['@relType', 'ctype2'],
      ['@aliveIn', 1900]
    ])
  })

  it('offers ops per type and fresh conditions with a fitting value', () => {
    expect(opsFor('select')[0]).toBe('any_of')
    expect(opsFor('custom_date')).toEqual(['set', 'unset'])
    expect(newCondition('x', 'house', defs[1])).toEqual({
      id: 'x',
      fieldId: 'house',
      op: 'any_of',
      value: []
    })
    expect(newCondition('x', '@aliveIn')).toEqual({
      id: 'x',
      fieldId: '@aliveIn',
      op: 'is',
      value: null
    })
    const r = withOp({ id: 'x', fieldId: 'height', op: 'gt', value: 5 }, 'lt')
    expect(r.value).toBe(5)
    expect(withOp(r, 'range').value).toEqual({ min: null, max: null })
  })

  it('testValue: not_contains needs text to compare', () => {
    expect(testValue(defs[0], c('job', 'not_contains', 'x'), null)).toBe(false)
    expect(testValue(defs[0], c('job', 'not_contains', ''), 'abc')).toBe(false)
  })

  it('folds manual rows and smart members into one index, ignoring manual rows on smart tags', () => {
    const tags = [
      { id: 'm', source: 'manual' },
      { id: 's', source: 'derived' }
    ]
    const idx = membershipIndex(
      tags,
      [
        { id: 'r1', entity_id: 'a', tag_id: 'm' },
        { id: 'r2', entity_id: 'b', tag_id: 's' },
        { id: 'r3', entity_id: 'c', tag_id: 'gone' }
      ],
      new Map([['s', ['a', 'c']]])
    )
    expect(idx.membersOf.get('m')).toEqual(['a'])
    expect(idx.membersOf.get('s')).toEqual(['a', 'c'])
    expect(idx.tagsOf.get('a').map((t) => t.id)).toEqual(['m', 's'])
    expect(idx.rows.filter((r) => r.derived).length).toBe(2)
    expect(idx.rows.length).toBe(3)
  })
})

describe('smart tags — traits with timeframes', () => {
  // A temporal trait: several rows per person + trait (timeframes.ts).
  const tdefs = [{ id: 'job', type: 'text', config: {}, has_timeframe: true }]
  const tf = (a, b) => ({ from: a == null ? null : y(a), to: b == null ? null : y(b) })
  const tpersons = [
    { id: 'smith', birth: y(1850), death: y(1920) },
    { id: 'kid', birth: y(1895), death: null }
  ]
  const tvalues = [
    // the master smith was an apprentice once
    {
      id: 'v1',
      person_id: 'smith',
      field_id: 'job',
      value: 'Apprentice',
      timeframe: tf(1864, 1870)
    },
    {
      id: 'v2',
      person_id: 'smith',
      field_id: 'job',
      value: 'Master smith',
      timeframe: tf(1870, null)
    },
    { id: 'v3', person_id: 'kid', field_id: 'job', value: 'Apprentice', timeframe: tf(1909, null) }
  ]
  const rule = (extra = {}) => ({
    match: 'all',
    conditions: [{ id: 'c1', fieldId: 'job', op: 'equals', value: 'Apprentice' }],
    ...extra
  })
  const ctxOf = (year = null) =>
    new SmartContext({ persons: tpersons, defs: tdefs, values: tvalues, tags: [], asOfYear: year })

  it('reads the CURRENT entry only, never a past one', () => {
    expect(ctxOf().members(rule())).toEqual(['kid'])
    // order of rows must not matter
    const rev = new SmartContext({
      persons: tpersons,
      defs: tdefs,
      values: [...tvalues].reverse(),
      tags: []
    })
    expect(rev.members(rule())).toEqual(['kid'])
  })

  it('a rule that follows the Time slider reads the value as of the year', () => {
    expect(ctxOf(1866).members(rule({ asOf: true }))).toEqual(['smith'])
    expect(ctxOf(1912).members(rule({ asOf: true }))).toEqual(['kid'])
    // a rule that doesn't follow it ignores the slider
    expect(ctxOf(1866).members(rule())).toEqual(['kid'])
    // time travel off → now
    expect(ctxOf(null).members(rule({ asOf: true }))).toEqual(['kid'])
  })

  it('alive-in with no year uses the scrubbed year (and "now" with time travel off)', () => {
    const alive = {
      match: 'all',
      asOf: true,
      conditions: [{ id: 'c1', fieldId: '@aliveIn', op: 'is', value: null }]
    }
    const base = new SmartContext({
      persons: tpersons,
      defs: tdefs,
      values: tvalues,
      tags: [],
      refYear: 1960
    })
    expect(base.atYear(1860).members(alive)).toEqual(['smith'])
    expect(base.atYear(1900).members(alive)).toEqual(['smith', 'kid'])
    expect(base.atYear(null).members(alive)).toEqual(['kid'])
    // without asOf an empty year is incomplete → nobody
    expect(base.atYear(1900).members({ ...alive, asOf: undefined })).toEqual([])
    expect(conditionIssue(alive.conditions[0], new Map(), undefined, { asOf: true })).toBe(null)
    expect(conditionIssue(alive.conditions[0], new Map())).toBe('incomplete')
    // equals on a text trait compares text (not "incomplete" for a word)
    const jobs = new Map([['job', { id: 'job', type: 'text', config: {} }]])
    expect(conditionIssue({ id: 'x', fieldId: 'job', op: 'equals', value: 'Student' }, jobs)).toBe(
      null
    )
  })

  it('keeps asOf through sanitize and remap', () => {
    expect(sanitizeRule(rule({ asOf: true })).asOf).toBe(true)
    expect(sanitizeRule(rule({ asOf: 'yes' })).asOf).toBeUndefined()
    expect(remapRule(rule({ asOf: true }), new Map(), new Map()).asOf).toBe(true)
  })

  it('scrubbing 5k people stays cheap (year contexts share their indexes)', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({
      id: 'p' + i,
      birth: y(1800 + (i % 150))
    }))
    const vals = many.flatMap((p, i) => [
      {
        id: 'a' + i,
        person_id: p.id,
        field_id: 'job',
        value: 'Apprentice',
        timeframe: tf(p.birth.year + 14, p.birth.year + 20)
      },
      {
        id: 'b' + i,
        person_id: p.id,
        field_id: 'job',
        value: 'Smith',
        timeframe: tf(p.birth.year + 20, null)
      }
    ])
    const base = new SmartContext({ persons: many, defs: tdefs, values: vals, tags: [] })
    base.atYear(1850).members(rule({ asOf: true })) // warm the shared histories
    const t0 = performance.now()
    let n = 0
    for (let yr = 1850; yr < 1860; yr++) n += base.atYear(yr).members(rule({ asOf: true })).length
    const per = (performance.now() - t0) / 10
    expect(n).toBeGreaterThan(0)
    expect(per).toBeLessThan(16)
  })
})
