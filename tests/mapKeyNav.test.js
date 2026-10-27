import { describe, it, expect } from 'vitest'
import {
  groupOf,
  mapItems,
  cycleItem,
  panByKey,
  altSections,
  MAP_PAN_STEP,
  MAP_PAN_STEP_BIG,
  GROUP_ORDER
} from '../src/renderer/src/components/map/mapKeyNav.ts'

describe('map keyboard model', () => {
  it('files land and water under terrain, others under their layer', () => {
    expect(groupOf('land')).toBe('terrain')
    expect(groupOf('water')).toBe('terrain')
    expect(groupOf('forest')).toBe('terrain')
    expect(groupOf('territory')).toBe('realms')
    expect(groupOf('road')).toBe('routes')
    expect(groupOf('place')).toBe('places')
    expect(groupOf('zone')).toBe('events')
    expect(groupOf('label')).toBe('text')
  })

  it('orders items by layer, then name, with people last', () => {
    const items = mapItems(
      [
        { id: 'p2', kind: 'place', name: 'Zed' },
        { id: 'r1', kind: 'road', name: 'King road' },
        { id: 'p1', kind: 'place', name: 'Alder' },
        { id: 'l1', kind: 'land', name: '' }
      ],
      [{ id: 't1', name: 'Anna' }]
    )
    expect(items.map((x) => x.id)).toEqual(['l1', 'r1', 'p1', 'p2', 't1'])
    expect(items.at(-1).type).toBe('token')
    expect(GROUP_ORDER.at(-1)).toBe('people')
  })

  it('cycles with wrap and starts at the ends with no selection', () => {
    const items = [
      { type: 'feature', id: 'a' },
      { type: 'feature', id: 'b' },
      { type: 'token', id: 'a' }
    ]
    expect(cycleItem(items, null, 1).id).toBe('a')
    expect(cycleItem(items, null, -1)).toEqual({ type: 'token', id: 'a' })
    expect(cycleItem(items, { type: 'feature', id: 'b' }, 1)).toEqual({ type: 'token', id: 'a' })
    // same id, different type is a different item
    expect(cycleItem(items, { type: 'token', id: 'a' }, 1)).toEqual({ type: 'feature', id: 'a' })
    expect(cycleItem([], null, 1)).toBeNull()
  })

  it('pans the camera opposite to the arrow, bigger with Shift', () => {
    const cam = { x: 0, y: 0, k: 2 }
    expect(panByKey(cam, 'ArrowLeft', false)).toEqual({ x: MAP_PAN_STEP, y: 0, k: 2 })
    expect(panByKey(cam, 'ArrowDown', true)).toEqual({ x: 0, y: -MAP_PAN_STEP_BIG, k: 2 })
    expect(panByKey(cam, 'a', false)).toBeNull()
  })

  it('buckets the alternative and reports what the cap cut off', () => {
    const e = (id, group) => ({ type: 'feature', id, name: id, kind: 'x', when: '', group })
    const { sections, more } = altSections(
      [e('1', 'places'), e('2', 'terrain'), e('3', 'places'), e('4', 'people')],
      3
    )
    expect(sections.map((s) => s.id)).toEqual(['terrain', 'places'])
    expect(sections[1].entries.map((x) => x.id)).toEqual(['1', '3'])
    expect(more).toBe(1)
  })
})
