import { describe, expect, it } from 'vitest'
import {
  closeGaps,
  dropTarget,
  homeOf,
  laneOf,
  laneSpan,
  laneWidthFor,
  planDrop,
  returnHome,
  sanitizeLanes,
  seatFresh,
  snapAll
} from '../src/renderer/src/components/graph/graphLanes'

const W = 100
const CLEAR = 60

describe('graph lanes: config + geometry', () => {
  it('sanitizes the stored config', () => {
    expect(sanitizeLanes(null)).toBe(null)
    expect(sanitizeLanes(true)).toBe(null)
    expect(sanitizeLanes({})).toEqual({ width: 'normal' })
    expect(sanitizeLanes({ width: 'wide' })).toEqual({ width: 'wide' })
    expect(sanitizeLanes({ width: 'huge' })).toEqual({ width: 'normal' })
  })
  it('scales the lane width with the node size and preset', () => {
    expect(laneWidthFor(22)).toBe(100)
    expect(laneWidthFor(10)).toBe(100) // never narrower than the base
    expect(laneWidthFor(44)).toBe(200)
    expect(laneWidthFor(22, 'wide')).toBeCloseTo(145)
    expect(laneWidthFor(22, 'narrow')).toBeCloseTo(72)
  })
  it('rounds x to the nearest lane', () => {
    expect(laneOf(149, W)).toBe(1)
    expect(laneOf(151, W)).toBe(2)
    expect(laneOf(-60, W)).toBe(-1)
  })
})

describe('graph lanes: drop target', () => {
  it('left half pushes right, right half pushes left', () => {
    expect(dropTarget(180, W)).toEqual({ lane: 2, dir: 1 })
    expect(dropTarget(220, W)).toEqual({ lane: 2, dir: -1 })
  })
  it('holds the lane a little past the border (no flicker)', () => {
    const prev = { lane: 2, dir: -1 }
    expect(dropTarget(254, W, prev).lane).toBe(2)
    expect(dropTarget(262, W, prev).lane).toBe(3)
  })
  it('keeps the direction inside the dead zone round the centre', () => {
    expect(dropTarget(205, W, { lane: 2, dir: 1 }).dir).toBe(1)
    expect(dropTarget(195, W, { lane: 2, dir: -1 }).dir).toBe(-1)
  })
})

describe('graph lanes: snapping', () => {
  it('leaves a healthy board unchanged', () => {
    const items = [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 100, y: 0 },
      { id: 'c', x: 100, y: 200 } // same lane, far below: shares it
    ]
    const s = snapAll(items, W, CLEAR)
    expect([...s]).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 1]
    ])
  })
  it('keeps left-to-right order when two want one cell', () => {
    const s = snapAll(
      [
        { id: 'a', x: 90, y: 0 },
        { id: 'b', x: 110, y: 10 },
        { id: 'c', x: 205, y: 0 }
      ],
      W,
      CLEAR
    )
    expect(s.get('a')).toBe(1)
    expect(s.get('b')).toBe(2)
    expect(s.get('c')).toBe(3) // pushed on by b
  })
  it('seats newcomers in free cells without moving anyone', () => {
    const items = [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 100, y: 0 },
      { id: 'n', x: 95, y: 5 }
    ]
    const s = seatFresh(items, new Set(['n']), W, CLEAR)
    expect([...s]).toEqual([['n', 2]])
  })
})

describe('graph lanes: dropping', () => {
  const row = (ids, y = 0) => ids.map((id, i) => ({ id, lane: i, y }))

  it('pushes the occupant aside and stops at the first gap', () => {
    // a b c _ d  — drop X on b's lane, pushing right
    const others = [...row(['a', 'b', 'c']), { id: 'd', lane: 4, y: 0 }]
    const out = planDrop(others, new Map([['X', { lane: 1, y: 0 }]]), 1, CLEAR)
    expect(out.get('X')).toBe(1)
    expect(out.get('b')).toBe(2)
    expect(out.get('c')).toBe(3)
    expect(out.has('d')).toBe(false) // the gap absorbed the ripple
    expect(out.has('a')).toBe(false)
  })
  it('pushes the other way from the right half', () => {
    const out = planDrop(row(['a', 'b']), new Map([['X', { lane: 1, y: 0 }]]), -1, CLEAR)
    expect(out.get('b')).toBe(0)
    expect(out.get('a')).toBe(-1)
  })
  it('only displaces people whose height overlaps', () => {
    const others = [
      { id: 'top', lane: 1, y: 0 },
      { id: 'low', lane: 1, y: 300 }
    ]
    const out = planDrop(others, new Map([['X', { lane: 1, y: 10 }]]), 1, CLEAR)
    expect(out.get('top')).toBe(2)
    expect(out.has('low')).toBe(false)
  })
  it('a dropped block is never landed on', () => {
    // a block of two lands on lanes 1-2; b (lane 1) slides past both
    const others = row(['a', 'b'])
    const moving = new Map([
      ['X', { lane: 1, y: 0 }],
      ['Y', { lane: 2, y: 0 }]
    ])
    const out = planDrop(others, moving, 1, CLEAR)
    expect(out.get('b')).toBe(3)
    expect(out.has('a')).toBe(false)
  })
  it('dropping back home changes nothing', () => {
    const out = planDrop(
      row(['a', 'c']).map((o, i) => ({ ...o, lane: i * 2 })),
      new Map([['b', { lane: 1, y: 0 }]]),
      1,
      CLEAR
    )
    expect([...out]).toEqual([['b', 1]])
  })
  it('insert opens a whole lane, whatever the height', () => {
    const others = [
      { id: 'a', lane: 0, y: 0 },
      { id: 'b', lane: 1, y: 0 },
      { id: 'c', lane: 2, y: 500 }
    ]
    const out = planDrop(others, new Map([['X', { lane: 1, y: 0 }]]), 1, CLEAR, 'insert')
    expect(out.get('b')).toBe(2)
    expect(out.get('c')).toBe(3)
    expect(out.has('a')).toBe(false)
  })
})

describe('graph lanes: tidying', () => {
  it('closes empty lanes keeping order and the leftmost lane', () => {
    const lanes = new Map([
      ['a', 2],
      ['b', 5],
      ['c', 5],
      ['d', 9]
    ])
    const out = closeGaps(lanes)
    expect(out.has('a')).toBe(false)
    expect(out.get('b')).toBe(3)
    expect(out.get('c')).toBe(3)
    expect(out.get('d')).toBe(4)
  })
  it('reports the lane span', () => {
    expect(laneSpan([3, -1, 2])).toEqual([-1, 3])
    expect(laneSpan([])).toBe(null)
  })
})

describe('graph lanes: going home when lanes turn off', () => {
  const before = [
    { id: 'a', x: 12.34, y: 50 },
    { id: 'b', x: 230, y: 75.06 }
  ]
  it('remembers positions, rounded, and keeps them through the config', () => {
    const home = homeOf(before)
    expect(home).toEqual({ a: [12.3, 50], b: [230, 75.1] })
    expect(sanitizeLanes({ width: 'wide', home })).toEqual({ width: 'wide', home })
    // junk entries are dropped; an empty home is no home
    expect(sanitizeLanes({ home: { a: [1, 'x'], b: 'no' } })).toEqual({ width: 'normal' })
    expect(sanitizeLanes({ home: { a: [1, 2], b: [NaN, 0] } }).home).toEqual({ a: [1, 2] })
  })
  it('sends everyone who was there back, leaves newcomers and those already home', () => {
    const home = homeOf(before)
    const now = [
      { id: 'a', x: 0, y: 90 },
      { id: 'b', x: 230, y: 75.1 },
      { id: 'new', x: 400, y: 10 }
    ]
    const moved = returnHome(now, home)
    expect([...moved.keys()]).toEqual(['a'])
    expect(moved.get('a')).toEqual({ x: 12.3, y: 50 })
  })
  it('can restore only the columns (heights stay)', () => {
    const moved = returnHome([{ id: 'a', x: 0, y: 90 }], homeOf(before), true)
    expect(moved.get('a')).toEqual({ x: 12.3, y: 90 })
  })
  it('does nothing without a remembered picture', () => {
    expect(returnHome(before, null).size).toBe(0)
  })
})
