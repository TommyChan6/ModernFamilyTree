import { describe, it, expect } from 'vitest'
import {
  normalizeEntries,
  placeMenu,
  placeSubmenu,
  stepIndex,
  typeAheadIndex,
  openContextMenu,
  closeContextMenu,
  menuState
} from '../src/renderer/src/lib/contextMenu'

const item = (label, extra = {}) => ({ label, ...extra })
const SEP = { separator: true }

describe('normalizeEntries', () => {
  it('drops falsy entries', () => {
    expect(normalizeEntries([item('a'), false, null, undefined, 0, '', item('b')])).toEqual([
      item('a'),
      item('b')
    ])
  })
  it('never starts, ends or doubles up on a separator', () => {
    const out = normalizeEntries([SEP, item('a'), SEP, false, SEP, item('b'), SEP])
    expect(out).toEqual([item('a'), SEP, item('b')])
  })
  it('drops a heading with no item after it', () => {
    const out = normalizeEntries([item('a'), { heading: 'H' }, SEP, item('b'), { heading: 'T' }])
    expect(out).toEqual([item('a'), SEP, item('b')])
  })
  it('keeps a heading followed by an item', () => {
    const out = normalizeEntries([{ heading: 'H' }, item('a')])
    expect(out).toEqual([{ heading: 'H' }, item('a')])
  })
  it('cleans submenus and drops empty ones', () => {
    const out = normalizeEntries([
      item('a', { items: [false, SEP, item('x'), SEP] }),
      item('b', { items: [false, SEP] })
    ])
    expect(out).toEqual([item('a', { items: [item('x')] })])
  })
})

describe('placeMenu', () => {
  it('opens down-right of the pointer when it fits', () => {
    expect(placeMenu(100, 100, 200, 300, 1000, 800)).toMatchObject({
      left: 102,
      top: 102,
      flipX: false,
      flipY: false
    })
  })
  it('flips to the left / above near the right / bottom edge', () => {
    const p = placeMenu(950, 700, 200, 300, 1000, 800)
    expect(p.flipX).toBe(true)
    expect(p.flipY).toBe(true)
    expect(p.left).toBe(950 - 200 - 2)
    expect(p.top).toBe(700 - 300 - 2)
  })
  it('always stays inside the viewport margin', () => {
    const p = placeMenu(5, 5, 400, 900, 500, 600)
    expect(p.left).toBeGreaterThanOrEqual(8)
    expect(p.top).toBeGreaterThanOrEqual(8)
    expect(p.left + 400).toBeLessThanOrEqual(500 - 8 + 400) // clamped at the margin
  })
})

describe('placeSubmenu', () => {
  const row = { left: 300, right: 500, top: 200 }
  it('opens to the right of its row, aligned with it', () => {
    const p = placeSubmenu(row, 180, 120, 1200, 800)
    expect(p.flipX).toBe(false)
    expect(p.left).toBe(496)
    expect(p.top).toBe(194)
  })
  it('opens to the left when the right side lacks room', () => {
    const p = placeSubmenu({ left: 900, right: 1100, top: 200 }, 180, 120, 1200, 800)
    expect(p.flipX).toBe(true)
    expect(p.left).toBe(900 - 180 + 4)
  })
  it('is pushed up from the bottom edge', () => {
    const p = placeSubmenu({ left: 300, right: 500, top: 760 }, 180, 200, 1200, 800)
    expect(p.top + 200).toBeLessThanOrEqual(792)
  })
})

describe('keyboard helpers', () => {
  it('stepIndex skips disabled rows and wraps', () => {
    const en = [true, false, true, false]
    expect(stepIndex(en, 0, 1)).toBe(2)
    expect(stepIndex(en, 2, 1)).toBe(0)
    expect(stepIndex(en, 0, -1)).toBe(2)
    expect(stepIndex(en, -1, 1)).toBe(0)
    expect(stepIndex([false, false], 0, 1)).toBe(-1)
  })
  it('typeAheadIndex finds the next label by prefix, accent-blind', () => {
    const labels = ['Edit', 'Délete', null, 'Duplicate']
    expect(typeAheadIndex(labels, -1, 'd')).toBe(1)
    expect(typeAheadIndex(labels, 1, 'd')).toBe(3)
    expect(typeAheadIndex(labels, 3, 'de')).toBe(1)
    expect(typeAheadIndex(labels, 0, 'z')).toBe(-1)
  })
})

describe('openContextMenu', () => {
  it('opens at the event point, prevents the native menu and bumps the key', () => {
    let prevented = false
    const key = menuState.key
    const ok = openContextMenu(
      { clientX: 40, clientY: 60, preventDefault: () => (prevented = true) },
      [item('a'), false],
      { title: 'T' }
    )
    expect(ok).toBe(true)
    expect(prevented).toBe(true)
    expect(menuState).toMatchObject({ open: true, x: 40, y: 60, header: { title: 'T' } })
    expect(menuState.key).toBe(key + 1)
    closeContextMenu()
    expect(menuState.open).toBe(false)
  })
  it('leaves the event alone when nothing is left to show', () => {
    let prevented = false
    const ok = openContextMenu(
      { clientX: 0, clientY: 0, preventDefault: () => (prevented = true) },
      [false, { separator: true }]
    )
    expect(ok).toBe(false)
    expect(prevented).toBe(false)
  })
})
