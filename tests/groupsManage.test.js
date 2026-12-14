import { describe, it, expect } from 'vitest'
import {
  TAG_COLORS,
  movedOrder,
  nextTagColor,
  tagFilterCounts,
  tagRows,
  traitRows,
  traitUsage
} from '../src/renderer/src/components/factions/manageModel'

const tag = (id, label, extra = {}) => ({ id, label, color: '#000', source: 'manual', ...extra })
const label = (t) => t.label

describe('tagRows', () => {
  const tags = [
    tag('b', 'Bards'),
    tag('a', 'ancients'),
    tag('d', 'Derived one', { source: 'derived' }),
    tag('c', 'Clan')
  ]
  const members = new Map([
    ['a', ['p1', 'p2']],
    ['b', ['p1']]
  ])
  const placed = new Set(['a', 'c'])

  it('sorts by name ignoring case, smart (derived) tags included', () => {
    expect(tagRows(tags, members, placed, label).map((r) => r.tag.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('reports member counts and placement', () => {
    const rows = tagRows(tags, members, placed, label)
    expect(rows.map((r) => [r.members, r.placed])).toEqual([
      [2, true],
      [1, false],
      [0, true],
      [0, false]
    ])
  })

  it('filters smart tags', () => {
    expect(tagRows(tags, members, placed, label, '', 'smart').map((r) => r.tag.id)).toEqual(['d'])
  })

  it('filters by search text and by chip', () => {
    expect(tagRows(tags, members, placed, label, '  ANC ').map((r) => r.tag.id)).toEqual(['a'])
    expect(tagRows(tags, members, placed, label, '', 'placed').map((r) => r.tag.id)).toEqual([
      'a',
      'c'
    ])
    expect(tagRows(tags, members, placed, label, '', 'unplaced').map((r) => r.tag.id)).toEqual([
      'b',
      'd'
    ])
    expect(tagRows(tags, members, placed, label, '', 'empty').map((r) => r.tag.id)).toEqual([
      'c',
      'd'
    ])
  })

  it('handles no tags at all', () => {
    expect(tagRows([], new Map(), new Set(), label)).toEqual([])
    expect(tagFilterCounts([], new Map(), new Set())).toEqual({
      all: 0,
      placed: 0,
      unplaced: 0,
      empty: 0,
      smart: 0
    })
  })

  it('counts every chip without applying the search', () => {
    expect(tagFilterCounts(tags, members, placed)).toEqual({
      all: 4,
      placed: 2,
      unplaced: 2,
      empty: 2,
      smart: 1
    })
  })
})

describe('traitUsage', () => {
  it('counts only real values', () => {
    const usage = traitUsage([
      { field_id: 'f1', value: 'x' },
      { field_id: 'f1', value: 0 },
      { field_id: 'f1', value: false },
      { field_id: 'f1', value: null },
      { field_id: 'f1', value: '  ' },
      { field_id: 'f1', value: [] },
      { field_id: 'f2', value: ['a'] },
      { field_id: 'f3' }
    ])
    expect(usage.get('f1')).toBe(3) // 'x', 0 and false are real values
    expect(usage.get('f2')).toBe(1)
    expect(usage.has('f3')).toBe(false)
  })
})

describe('traitRows + movedOrder', () => {
  const defs = [
    { id: 'c', label: 'Height', order: 2 },
    { id: 'a', label: 'Name', order: 0 },
    { id: 'b', label: 'Hair colour', order: 1 }
  ]

  it('lists in form order and filters by search', () => {
    expect(traitRows(defs, label).map((d) => d.id)).toEqual(['a', 'b', 'c'])
    expect(traitRows(defs, label, 'h').map((d) => d.id)).toEqual(['b', 'c'])
  })

  it('does not mutate the input', () => {
    const copy = defs.map((d) => d.id)
    traitRows(defs, label)
    expect(defs.map((d) => d.id)).toEqual(copy)
  })

  it('moves one step and refuses at the ends', () => {
    expect(movedOrder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(movedOrder(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(movedOrder(['a', 'b', 'c'], 'a', -1)).toBeNull()
    expect(movedOrder(['a', 'b', 'c'], 'c', 1)).toBeNull()
    expect(movedOrder(['a', 'b', 'c'], 'zzz', 1)).toBeNull()
  })
})

describe('nextTagColor', () => {
  it('picks the first palette hue not in use', () => {
    expect(nextTagColor([])).toBe(TAG_COLORS[0])
    expect(nextTagColor([{ color: TAG_COLORS[0].toUpperCase() }])).toBe(TAG_COLORS[1])
  })

  it('cycles once every hue is used', () => {
    const all = TAG_COLORS.map((color) => ({ color }))
    expect(nextTagColor(all)).toBe(TAG_COLORS[0])
  })
})
