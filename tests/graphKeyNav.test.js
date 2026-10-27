import { describe, it, expect } from 'vitest'
import {
  readingOrder,
  cycleId,
  nearestInDirection,
  dirOfKey,
  panDelta,
  nudgeDelta,
  revealDelta
} from '../src/renderer/src/components/graph/graphKeyNav'
import { buildAltRows, lifeSpan } from '../src/renderer/src/components/graph/graphAlt'

const N = (id, x, y) => ({ id, x, y })
const nodes = [N('c', 200, 10), N('a', 0, 0), N('b', 100, 5), N('d', 0, 130), N('e', 90, 140)]

describe('graph keyboard navigation', () => {
  it('orders nodes by rows then x, deterministically', () => {
    expect(readingOrder(nodes)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(readingOrder([...nodes].reverse())).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('breaks exact ties by id', () => {
    expect(readingOrder([N('z', 5, 5), N('m', 5, 5)])).toEqual(['m', 'z'])
  })

  it('cycles forward and back with wrap-around', () => {
    const o = ['a', 'b', 'c']
    expect(cycleId(o, 'a', 1)).toBe('b')
    expect(cycleId(o, 'c', 1)).toBe('a')
    expect(cycleId(o, 'a', -1)).toBe('c')
    expect(cycleId(o, null, 1)).toBe('a')
    expect(cycleId(o, null, -1)).toBe('c')
    expect(cycleId(o, 'gone', 1)).toBe('a')
    expect(cycleId([], 'a', 1)).toBeNull()
  })

  it('finds the nearest node in a direction', () => {
    expect(nearestInDirection(nodes, 'a', 'right')).toBe('b')
    expect(nearestInDirection(nodes, 'a', 'down')).toBe('d')
    expect(nearestInDirection(nodes, 'a', 'left')).toBeNull()
    expect(nearestInDirection(nodes, 'a', 'up')).toBeNull()
    expect(nearestInDirection(nodes, 'e', 'up')).toBe('b')
    expect(nearestInDirection(nodes, 'missing', 'up')).toBeNull()
  })

  it('prefers a node straight ahead over a nearer one off to the side', () => {
    const g = [N('o', 0, 0), N('side', 40, 40), N('ahead', 100, 0)]
    expect(nearestInDirection(g, 'o', 'right')).toBe('ahead')
  })

  it('maps arrow keys to directions and steps', () => {
    expect(dirOfKey('ArrowUp')).toBe('up')
    expect(dirOfKey('a')).toBeNull()
    expect(panDelta('right')).toEqual({ dx: -60, dy: -0 })
    expect(panDelta('down', true).dy).toBe(-240)
    expect(nudgeDelta('left')).toEqual({ dx: -10, dy: 0 })
    expect(nudgeDelta('up', true)).toEqual({ dx: 0, dy: -40 })
  })

  it('reveals only off-screen points', () => {
    expect(revealDelta(300, 200, 800, 600)).toBeNull()
    expect(revealDelta(-20, 200, 800, 600)).toEqual({ dx: 420, dy: 100 })
    expect(revealDelta(300, 700, 800, 600)).toEqual({ dx: 100, dy: -400 })
  })
})

describe('canvas text alternative', () => {
  const persons = [
    { id: 'p2', name: 'Bea', birth: { year: 1950 }, death: null },
    { id: 'p1', name: 'Al', birth: { year: 1920 }, death: { year: 1990 } },
    { id: 'p3', name: 'Cy', birth: null, death: null }
  ]
  const index = {
    parents: new Map([['p2', [{ id: 'p1' }]]]),
    children: new Map([['p1', [{ id: 'p2' }, { id: 'p2' }]]]),
    spouses: new Map()
  }
  const nameOf = (id) => persons.find((p) => p.id === id)?.name || '?'

  it('formats life spans', () => {
    expect(lifeSpan({ birth: { year: 1920 }, death: { year: 1990 } })).toBe('1920–1990')
    expect(lifeSpan({ birth: { year: 1920 }, death: null })).toBe('b. 1920')
    expect(lifeSpan({ birth: null, death: { year: 1990 } })).toBe('d. 1990')
    expect(lifeSpan({ birth: null, death: null })).toBe('')
  })

  it('lists oldest first with relatives and caps the length', () => {
    const { rows, total } = buildAltRows(persons, index, nameOf, 2)
    expect(total).toBe(3)
    expect(rows.map((r) => r.name)).toEqual(['Al', 'Bea'])
    expect(rows[0].childCount).toBe(1)
    expect(rows[1].parents).toEqual(['Al'])
  })
})
