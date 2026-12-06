import { describe, it, expect } from 'vitest'
import { jsonEqual, reconcileRows } from '../src/renderer/src/store/reconcile'

describe('jsonEqual', () => {
  it('compares plain JSON structurally', () => {
    expect(jsonEqual({ a: 1, b: [1, { c: 'x' }] }, { b: [1, { c: 'x' }], a: 1 })).toBe(true)
    expect(jsonEqual({ a: 1 }, { a: 2 })).toBe(false)
    expect(jsonEqual([1, 2], [1, 2, 3])).toBe(false)
    expect(jsonEqual({ a: null }, { a: null })).toBe(true)
    expect(jsonEqual({ a: null }, {})).toBe(false)
    expect(jsonEqual([], {})).toBe(false)
    expect(jsonEqual('1', 1)).toBe(false)
  })

  it('treats an undefined key like a missing one (JSON drops it)', () => {
    expect(jsonEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(jsonEqual({ a: 1 }, { a: 1, b: undefined })).toBe(true)
    expect(jsonEqual({ a: 1 }, { a: 1, b: 0 })).toBe(false)
  })
})

describe('reconcileRows', () => {
  const rows = () => [
    { id: 'a', name: 'Ada', birth: { year: 1900 } },
    { id: 'b', name: 'Bo', birth: null }
  ]

  it('returns the previous array when nothing changed', () => {
    const prev = rows()
    expect(reconcileRows(prev, rows())).toBe(prev)
    expect(reconcileRows([], [])).toEqual([])
  })

  it('keeps unchanged row objects and takes changed ones', () => {
    const prev = rows()
    const next = rows()
    next[1].name = 'Bob'
    const out = reconcileRows(prev, next)
    expect(out).not.toBe(prev)
    expect(out[0]).toBe(prev[0])
    expect(out[1]).toBe(next[1])
    expect(out.map((r) => r.name)).toEqual(['Ada', 'Bob'])
  })

  it('follows the new order, additions and removals', () => {
    const prev = rows()
    const next = [rows()[1], { id: 'c', name: 'Cai' }]
    const out = reconcileRows(prev, next)
    expect(out.map((r) => r.id)).toEqual(['b', 'c'])
    expect(out[0]).toBe(prev[1])
    expect(out[1]).toBe(next[1])
  })

  it('handles rows without ids', () => {
    const prev = [{ x: 1 }]
    expect(reconcileRows(prev, [{ x: 1 }])).toBe(prev)
    const next = [{ x: 2 }]
    expect(reconcileRows(prev, next)[0]).toBe(next[0])
  })
})
