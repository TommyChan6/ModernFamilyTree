import { describe, it, expect } from 'vitest'
import {
  timelineKeyAction,
  lifeOrder,
  cycleLife,
  altLives,
  lifeSpanText,
  PAN_STEP,
  PAN_STEP_BIG
} from '../src/renderer/src/components/timeline/timelineKeyNav.ts'

describe('timelineKeyAction', () => {
  it('pans with arrows, bigger with Shift', () => {
    expect(timelineKeyAction({ key: 'ArrowLeft' }, true)).toEqual({
      type: 'pan',
      dx: PAN_STEP,
      dy: 0
    })
    expect(timelineKeyAction({ key: 'ArrowDown', shiftKey: true }, true)).toEqual({
      type: 'pan',
      dx: 0,
      dy: -PAN_STEP_BIG
    })
  })

  it('keeps arrows, Enter and Alt+Shift retime when single-key shortcuts are off', () => {
    expect(timelineKeyAction({ key: 'ArrowRight' }, false)?.type).toBe('pan')
    expect(timelineKeyAction({ key: 'Enter' }, false)).toEqual({ type: 'open' })
    expect(timelineKeyAction({ key: 'ArrowRight', altKey: true, shiftKey: true }, false)).toEqual({
      type: 'shift',
      years: 1
    })
  })

  it('gates bare character keys', () => {
    for (const key of ['+', '-', '0', '[', ']']) {
      expect(timelineKeyAction({ key }, true)).not.toBeNull()
      expect(timelineKeyAction({ key }, false)).toBeNull()
    }
    expect(timelineKeyAction({ key: '0' }, true)).toEqual({ type: 'fit' })
    expect(timelineKeyAction({ key: ']' }, true)).toEqual({ type: 'cycle', dir: 1 })
    expect(timelineKeyAction({ key: '[' }, true)).toEqual({ type: 'cycle', dir: -1 })
  })

  it('zooms in and out symmetrically', () => {
    const a = timelineKeyAction({ key: '+' }, true)
    const b = timelineKeyAction({ key: '-' }, true)
    expect(a.factor * b.factor).toBeCloseTo(1, 6)
  })

  it('maps Alt+Shift up/left to earlier and down/right to later, PgUp/PgDn by ten', () => {
    const f = (key) => timelineKeyAction({ key, altKey: true, shiftKey: true }, true)
    expect(f('ArrowUp')).toEqual({ type: 'shift', years: -1 })
    expect(f('ArrowLeft')).toEqual({ type: 'shift', years: -1 })
    expect(f('ArrowDown')).toEqual({ type: 'shift', years: 1 })
    expect(f('PageDown')).toEqual({ type: 'shift', years: 10 })
    expect(f('PageUp')).toEqual({ type: 'shift', years: -10 })
  })

  it('ignores Ctrl/Meta combos and bare Alt', () => {
    expect(timelineKeyAction({ key: 'ArrowLeft', ctrlKey: true }, true)).toBeNull()
    expect(timelineKeyAction({ key: '0', metaKey: true }, true)).toBeNull()
    expect(timelineKeyAction({ key: 'ArrowLeft', altKey: true }, true)).toBeNull()
  })
})

describe('life cycling', () => {
  const people = [
    { id: 'c', birthYear: 1950 },
    { id: 'a', birthYear: 1900 },
    { id: 'b', birthYear: 1900 }
  ]
  it('orders by birth, ties by input order', () => {
    expect(lifeOrder(people).map((p) => p.id)).toEqual(['a', 'b', 'c'])
  })
  it('wraps both ways and starts sensibly with no selection', () => {
    const o = lifeOrder(people)
    expect(cycleLife(o, null, 1)).toBe('a')
    expect(cycleLife(o, null, -1)).toBe('c')
    expect(cycleLife(o, 'c', 1)).toBe('a')
    expect(cycleLife(o, 'a', -1)).toBe('c')
    expect(cycleLife(o, 'a', 1)).toBe('b')
    expect(cycleLife(o, 'gone', 1)).toBe('a')
    expect(cycleLife([], 'a', 1)).toBeNull()
  })
})

describe('text alternative rows', () => {
  it('caps the list and reports the remainder', () => {
    const ppl = Array.from({ length: 5 }, (_, i) => ({
      id: 'p' + i,
      birthYear: 2000 - i,
      endYear: 2010
    }))
    const { rows, more } = altLives(
      ppl,
      (id) => id.toUpperCase(),
      () => false,
      3
    )
    expect(rows.map((r) => r.id)).toEqual(['p4', 'p3', 'p2'])
    expect(more).toBe(2)
  })
  it('formats spans, leaving living lives open-ended', () => {
    expect(lifeSpanText({ birthYear: 1820.4, endYear: 1890.9, living: false })).toBe('1820–1890')
    expect(lifeSpanText({ birthYear: 1950, endYear: 2026, living: true })).toBe('1950–')
  })
})
