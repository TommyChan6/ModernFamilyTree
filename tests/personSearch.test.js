import { describe, it, expect } from 'vitest'
import {
  nameCollator,
  buildSearchIndex,
  topMatches
} from '../src/renderer/src/components/people/personSearch'

const people = [
  { id: '1', name: 'Anna Berg' },
  { id: '2', name: 'Johanna Lind' },
  { id: '3', name: 'anders Moe' },
  { id: '4', name: 'Bob' },
  { id: '5', name: '' },
  { id: '6', name: 'Ånnie' },
  { id: '7', name: 'Hannah' }
]
const index = buildSearchIndex(people)
const ids = (list) => list.map((p) => p.id)

describe('personSearch', () => {
  it('indexes lower-cased names', () => {
    expect(index.map((r) => r.n)).toEqual([
      'anna berg',
      'johanna lind',
      'anders moe',
      'bob',
      '',
      'ånnie',
      'hannah'
    ])
  })

  it('puts prefix matches before other substring matches, each A–Z', () => {
    expect(ids(topMatches(index, 'an', 10))).toEqual(['3', '1', '7', '2'])
  })

  it('ignores case and surrounding space in the query', () => {
    expect(ids(topMatches(index, '  ANNA ', 10))).toEqual(['1', '7', '2'])
  })

  it('keeps only the best k', () => {
    expect(ids(topMatches(index, 'an', 2))).toEqual(['3', '1'])
  })

  it('an empty query lists everyone A–Z (case-insensitive), capped at k', () => {
    expect(ids(topMatches(index, '', 3))).toEqual(['5', '3', '1'])
  })

  it('skips excluded ids', () => {
    expect(ids(topMatches(index, 'an', 10, new Set(['3', '7'])))).toEqual(['1', '2'])
  })

  it('matches a full sort of the same hits', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({
      id: String(i),
      name: ['Ann', 'Joann', 'Bo', 'Dan'][i % 4] + ' ' + ((i * 7919) % 1000)
    }))
    const idx = buildSearchIndex(many)
    const q = 'an'
    const full = many
      .filter((p) => p.name.toLowerCase().includes(q))
      .sort(
        (a, b) =>
          (a.name.toLowerCase().startsWith(q) ? 0 : 1) -
            (b.name.toLowerCase().startsWith(q) ? 0 : 1) || nameCollator.compare(a.name, b.name)
      )
      .slice(0, 8)
    expect(ids(topMatches(idx, q, 8))).toEqual(ids(full))
  })

  it('the collator sorts numbers numerically and ignores case', () => {
    expect(['b10', 'B2', 'a'].sort(nameCollator.compare)).toEqual(['a', 'B2', 'b10'])
  })
})
