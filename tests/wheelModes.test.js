// The action wheel's pure core + the timeline / groups catalogs
// (src/renderer/src/components/wheel/*). The graph catalog's behaviour is
// pinned here too through its re-exported geometry.
import { describe, it, expect } from 'vitest'
import {
  WHEEL_SLOT_COUNT,
  WHEEL_DIRECTIONS,
  wheelSettingKey,
  parseWheelSlots,
  normalizeSlots,
  assignSlot,
  railModes,
  wheelOpenKey,
  clampWheelCenter,
  sectorFromPoint,
  sectorAngle,
  sectorCentroid,
  sectorPath
} from '../src/renderer/src/components/wheel/wheelCore'
import {
  DEFAULT_TIMELINE_SLOTS,
  TIMELINE_TOOL_IDS,
  TIMELINE_WHEEL_KINDS,
  isTimelineTool,
  resolveTimelineSlot,
  resolveTimelineSlots
} from '../src/renderer/src/components/wheel/timelineWheel'
import {
  DEFAULT_GROUPS_SLOTS,
  GROUPS_WHEEL_KINDS,
  GROUPS_WHEEL_TARGET,
  resolveGroupsSlot,
  resolveGroupsSlots,
  groupToLeave
} from '../src/renderer/src/components/wheel/groupsWheel'
import { TIMELINE_TOOLS } from '../src/renderer/src/components/timeline/timelineEdit.js'
import * as graphWheel from '../src/renderer/src/components/graph/wheelModes.js'
import { hasIcon } from '../src/renderer/src/components/ui/icons.js'
import { translate } from '../src/renderer/src/i18n'

const fakeT = (key, params) => (params ? `${key}|${JSON.stringify(params)}` : key)
const tlEnv = (extra = {}) => ({ t: fakeT, tools: TIMELINE_TOOLS, ...extra })
const grEnv = (extra = {}) => ({ t: fakeT, noun: 'person', ...extra })

describe('wheel core', () => {
  it('has eight directions, north first, clockwise', () => {
    expect(WHEEL_SLOT_COUNT).toBe(8)
    expect(WHEEL_DIRECTIONS).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
  })

  it('keeps the graph on the legacy settings key', () => {
    expect(wheelSettingKey('graph')).toBe('wheelSlots')
    expect(wheelSettingKey('timeline')).toBe('wheelSlots:timeline')
    expect(wheelSettingKey('groups')).toBe('wheelSlots:groups')
  })

  it('parses saved layouts, garbage → null', () => {
    expect(parseWheelSlots(null)).toBeNull()
    expect(parseWheelSlots('')).toBeNull()
    expect(parseWheelSlots('{not json')).toBeNull()
    expect(parseWheelSlots('{"a":1}')).toBeNull()
    expect(parseWheelSlots('[null,{"kind":"add"}]')).toEqual([null, { kind: 'add' }])
  })

  it('normalizes to 8 well-formed slots, else the defaults (fresh copies)', () => {
    const defs = DEFAULT_TIMELINE_SLOTS
    const out = normalizeSlots(null, defs)
    expect(out).toEqual(defs)
    expect(out).not.toBe(defs)
    out[0].kind = 'mutated'
    expect(defs[0].kind).toBe('add')
    expect(normalizeSlots([{ kind: 'add' }], defs)).toEqual(defs) // wrong length
    expect(normalizeSlots([...Array(7).fill(null), 5], defs)).toEqual(defs) // bad slot
    const good = [{ kind: 'trace' }, ...Array(7).fill(null)]
    expect(normalizeSlots(good, defs)).toEqual(good)
  })

  it('assigns one direction without touching the stored array', () => {
    const stored = null
    const next = assignSlot(stored, DEFAULT_GROUPS_SLOTS, 7, { kind: 'edit' })
    expect(next[7]).toEqual({ kind: 'edit' })
    expect(next.slice(0, 7)).toEqual(DEFAULT_GROUPS_SLOTS.slice(0, 7))
    expect(DEFAULT_GROUPS_SLOTS[7]).toBeNull()
    expect(assignSlot(next, DEFAULT_GROUPS_SLOTS, 0, null)[0]).toBeNull()
    expect(assignSlot(next, DEFAULT_GROUPS_SLOTS, 99, { kind: 'x' })).toEqual(next)
  })

  it('rail modes drop empties and duplicates, keeping order', () => {
    const slots = [
      { id: 'add' },
      { id: 'empty', empty: true },
      { id: 'link' },
      { id: 'add' },
      null,
      { id: 'delete' }
    ]
    expect(railModes(slots).map((s) => s.id)).toEqual(['add', 'link', 'delete'])
  })

  it('opens on W (single-key, no modifiers) and Tab (pointer focus only)', () => {
    const ok = { singleKeyOk: true, pointerFocus: true, recentTabTap: false }
    expect(wheelOpenKey({ key: 'w' }, ok)).toBe('w')
    expect(wheelOpenKey({ key: 'W' }, ok)).toBe('w')
    expect(wheelOpenKey({ key: 'w', shiftKey: true }, ok)).toBeNull()
    expect(wheelOpenKey({ key: 'w', ctrlKey: true }, ok)).toBeNull()
    expect(wheelOpenKey({ key: 'w' }, { ...ok, singleKeyOk: false })).toBeNull()
    expect(wheelOpenKey({ key: 'Tab' }, ok)).toBe('tab')
    expect(wheelOpenKey({ key: 'Tab', shiftKey: true }, ok)).toBeNull()
    expect(wheelOpenKey({ key: 'Tab' }, { ...ok, pointerFocus: false })).toBeNull()
    expect(wheelOpenKey({ key: 'Tab' }, { ...ok, recentTabTap: true })).toBeNull()
    // Tab ignores the single-key switch (it isn't a character key)
    expect(wheelOpenKey({ key: 'Tab' }, { ...ok, singleKeyOk: false })).toBe('tab')
    expect(wheelOpenKey({ key: 'q' }, ok)).toBeNull()
  })

  it('clamps the wheel centre inside the view', () => {
    expect(clampWheelCenter(400, 400, 1000, 800)).toEqual({ x: 400, y: 400 })
    expect(clampWheelCenter(5, 5, 1000, 800)).toEqual({ x: 150, y: 168 })
    expect(clampWheelCenter(995, 795, 1000, 800)).toEqual({ x: 850, y: 632 })
    expect(clampWheelCenter(null, null, 1000, 800)).toEqual({ x: 500, y: 400 })
    // a view smaller than the wheel: pinned to the margins, never negative
    expect(clampWheelCenter(10, 10, 200, 200)).toEqual({ x: 150, y: 168 })
  })

  it('maps pointer offsets to sectors (dead zone in the middle)', () => {
    expect(sectorFromPoint(0, 0)).toBeNull()
    expect(sectorFromPoint(0, -100)).toBe(0) // N
    expect(sectorFromPoint(100, 0)).toBe(2) // E
    expect(sectorFromPoint(0, 100)).toBe(4) // S
    expect(sectorFromPoint(-100, 0)).toBe(6) // W
    expect(sectorFromPoint(-70, -70)).toBe(7) // NW
    for (let i = 0; i < 8; i++) {
      const c = sectorCentroid(i, 80)
      expect(sectorFromPoint(c.x, c.y)).toBe(i)
    }
    expect(sectorAngle(0)).toBeCloseTo(-Math.PI / 2)
    expect(sectorPath(0, 42, 116)).toMatch(/^M .+ Z$/)
  })

  it('the graph catalog re-exports the shared geometry', () => {
    expect(graphWheel.sectorFromPoint).toBe(sectorFromPoint)
    expect(graphWheel.WHEEL_SLOT_COUNT).toBe(8)
    expect(graphWheel.DEFAULT_WHEEL_SLOTS).toHaveLength(8)
  })
})

describe('timeline wheel catalog', () => {
  it('covers every rail tool plus the wheel-only verbs', () => {
    expect([...TIMELINE_TOOL_IDS]).toEqual(TIMELINE_TOOLS.map((t) => t.id))
    for (const k of ['trace', 'kinship', 'timeDrag', 'select']) {
      expect(TIMELINE_WHEEL_KINDS).toContain(k)
    }
    expect(DEFAULT_TIMELINE_SLOTS).toHaveLength(8)
    for (const s of DEFAULT_TIMELINE_SLOTS) {
      expect(TIMELINE_WHEEL_KINDS).toContain(s.kind)
    }
  })

  it('tool slots mirror the rail (same id, icon, colour, key)', () => {
    for (const tool of TIMELINE_TOOLS) {
      const r = resolveTimelineSlot({ kind: tool.id }, tlEnv())
      expect(r.id).toBe(tool.id)
      expect(r.tool).toBe(tool.id)
      expect(r.icon).toBe(tool.icon)
      expect(r.color).toBe(tool.color)
      expect(r.key).toBe(tool.key)
      expect(r.label).toBe(tool.labelKey)
      expect(r.action).toBeFalsy()
      expect(r.edits).toBe(true)
      expect(isTimelineTool(tool.id)).toBe(true)
    }
    expect(isTimelineTool('trace')).toBe(false)
    expect(isTimelineTool(null)).toBe(false)
  })

  it('trace is a mode; kinship / time drag / select are one-shots', () => {
    expect(resolveTimelineSlot({ kind: 'trace' }, tlEnv()).action).toBe(false)
    for (const k of ['kinship', 'timeDrag', 'select']) {
      expect(resolveTimelineSlot({ kind: k }, tlEnv()).action).toBe(true)
    }
  })

  it('toggles read "on" from the live state', () => {
    const env = tlEnv({ on: { timeDrag: true, kinship: false } })
    expect(resolveTimelineSlot({ kind: 'timeDrag' }, env).on).toBe(true)
    expect(resolveTimelineSlot({ kind: 'kinship' }, env).on).toBe(false)
  })

  it('a visited tree disables the editing slots only', () => {
    const env = tlEnv({ readOnly: true })
    expect(resolveTimelineSlot({ kind: 'add' }, env).disabled).toBe(true)
    expect(resolveTimelineSlot({ kind: 'timeDrag' }, env).disabled).toBe(true)
    expect(resolveTimelineSlot({ kind: 'trace' }, env).disabled).toBeFalsy()
    expect(resolveTimelineSlot({ kind: 'kinship' }, env).disabled).toBeFalsy()
  })

  it('unknown / null slots resolve empty; bad layouts fall back to defaults', () => {
    expect(resolveTimelineSlot(null, tlEnv()).empty).toBe(true)
    expect(resolveTimelineSlot({ kind: 'paint' }, tlEnv()).empty).toBe(true)
    const r = resolveTimelineSlots('nope', tlEnv())
    expect(r.map((s) => s.id)).toEqual(DEFAULT_TIMELINE_SLOTS.map((s) => s.kind))
  })
})

describe('groups wheel catalog', () => {
  const tagById = new Map([
    ['t1', { id: 't1', label: 'House Stark', color: '#8a93a6', icon: 'shield' }],
    ['t2', { id: 't2', label: 'Guild', color: '', icon: 'not-an-icon' }]
  ])

  it('every kind has a target and a real icon; defaults are valid', () => {
    for (const k of GROUPS_WHEEL_KINDS) {
      expect(GROUPS_WHEEL_TARGET[k]).toBeTruthy()
      const slot = k === 'join' ? { kind: k, tagId: 't1' } : { kind: k }
      const r = resolveGroupsSlot(slot, grEnv({ tagById }))
      expect(r.empty).toBeFalsy()
      expect(hasIcon(r.icon)).toBe(true)
      expect(r.edits).toBe(true)
    }
    expect(DEFAULT_GROUPS_SLOTS).toHaveLength(8)
    expect(DEFAULT_GROUPS_SLOTS[4]).toEqual({ kind: 'delete' }) // destructive points down
  })

  it('paint carries its colour in the id', () => {
    const r = resolveGroupsSlot({ kind: 'paint', color: '#4caf72' }, grEnv())
    expect(r.id).toBe('paint:#4caf72')
    expect(r.color).toBe('#4caf72')
    expect(resolveGroupsSlot({ kind: 'paint' }, grEnv()).color).toBe('#f5a623')
  })

  it('join names its group and drops out when the tag is gone', () => {
    const env = grEnv({ tagById, hasIcon, tagLabel: (l) => `<${l}>` })
    const r = resolveGroupsSlot({ kind: 'join', tagId: 't1' }, env)
    expect(r.id).toBe('join:t1')
    expect(r.label).toBe('<House Stark>')
    expect(r.icon).toBe('shield')
    expect(r.color).toBe('#8a93a6')
    const r2 = resolveGroupsSlot({ kind: 'join', tagId: 't2' }, env)
    expect(r2.icon).toBe('tag') // a stored icon that doesn't resolve → the kind's icon
    expect(r2.color).toBe('#26c6da')
    expect(resolveGroupsSlot({ kind: 'join', tagId: 'gone' }, env).empty).toBe(true)
  })

  it('a visited tree disables every groups mode', () => {
    for (const s of resolveGroupsSlots(null, grEnv({ readOnly: true }))) {
      if (!s.empty) expect(s.disabled).toBe(true)
    }
  })

  it('remove picks the group under the cursor, else the only one', () => {
    expect(groupToLeave(['a', 'b'], 'b')).toBe('b')
    expect(groupToLeave(['a', 'b'], 'c')).toBeNull()
    expect(groupToLeave(['a', 'b'], null)).toBeNull()
    expect(groupToLeave(['a'], null)).toBe('a')
    expect(groupToLeave(['a'], 'zzz')).toBe('a')
    expect(groupToLeave([], 'a')).toBeNull()
  })
})

describe('wheel strings', () => {
  it('every catalog label and hint has an English string', () => {
    const missing = []
    const check = (key) => {
      if (translate(key) === key) missing.push(key)
    }
    for (const k of ['trace', 'kinship', 'timeDrag', 'select']) {
      check(`viewWheel.timeline.${k}.label`)
      check(`viewWheel.timeline.${k}.hint`)
    }
    for (const k of GROUPS_WHEEL_KINDS) {
      check(`viewWheel.groups.${k}.label`)
      check(`viewWheel.groups.${k}.hint`)
    }
    for (const t of TIMELINE_TOOLS) {
      check(t.labelKey)
      check(t.hintKey)
    }
    expect(missing).toEqual([])
  })
})
