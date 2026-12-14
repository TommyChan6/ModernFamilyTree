import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, EMPTY_DB, seedSampleData } from '../src/shared/dbCore'
import { cleanTypeLabel, MAX_TYPE_LABEL } from '../src/shared/fields'
import { typeChoices, tagsForTypes } from '../src/renderer/src/components/factions/sceneSeed'
import {
  knownTypes,
  tagRows,
  tagTypeChips,
  traitRows,
  traitTypeChips,
  typeChips
} from '../src/renderer/src/components/factions/manageModel'
import {
  activeCount,
  applyTraitFilters,
  emptyFilter,
  filterableDefs,
  isActive,
  matchesValue,
  numberExtent,
  optionCounts,
  pickerGroups
} from '../src/renderer/src/components/people/traitFilters'

const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {}
}
const call = (db, channel, data) => channelHandlers[channel](db, data, env)

describe('cleanTypeLabel', () => {
  it('trims, collapses whitespace and caps the length', () => {
    expect(cleanTypeLabel('  Family   Ties ')).toBe('Family Ties')
    expect(cleanTypeLabel(null)).toBe('')
    expect(cleanTypeLabel(undefined)).toBe('')
    expect(cleanTypeLabel(42)).toBe('42')
    expect(cleanTypeLabel('x'.repeat(200))).toHaveLength(MAX_TYPE_LABEL)
  })
})

describe('types — channels', () => {
  let db
  beforeEach(() => {
    db = EMPTY_DB()
    const pid = randomUUID()
    db.projects[pid] = { id: pid, name: 'T', created_at: env.nowStr(), updated_at: env.nowStr() }
    db.activeProjectId = pid
    seedSampleData(db, pid, env)
  })

  it('tags store a cleaned type on create and update', async () => {
    const tag = await call(db, 'tags:create', { label: 'Starks', type: '  House ' })
    expect(tag.type).toBe('House')
    const up = await call(db, 'tags:update', { id: tag.id, type: '  Allegiance  ' })
    expect(up.type).toBe('Allegiance')
    const none = await call(db, 'tags:update', { id: tag.id, type: '   ' })
    expect(none.type).toBe('')
  })

  it('traits take a category on create; update sets it, and empty clears it (one undo step)', async () => {
    const { def } = await call(db, 'fields:createDef', {
      type: 'text',
      label: 'Hair',
      category: ' Appearance '
    })
    expect(def.category).toBe('Appearance')
    const plain = await call(db, 'fields:createDef', { type: 'text', label: 'Pet' })
    expect(plain.def.category).toBeUndefined()

    await call(db, 'fields:updateDef', { id: def.id, category: 'Looks' })
    expect(db.field_defs[def.id].category).toBe('Looks')
    await call(db, 'history:undo', {})
    expect(db.field_defs[def.id].category).toBe('Appearance')
    await call(db, 'fields:updateDef', { id: def.id, category: '' })
    expect('category' in db.field_defs[def.id]).toBe(false)
  })

  it('a category survives duplicating the project', async () => {
    const { def } = await call(db, 'fields:createDef', {
      type: 'text',
      label: 'Hair',
      category: 'Appearance'
    })
    const copy = await call(db, 'projects:duplicate', { id: db.activeProjectId, name: 'Copy' })
    const copied = Object.values(db.field_defs).find(
      (d) => d.project_id === (copy.id || copy.project?.id) && d.label === def.label
    )
    expect(copied?.category).toBe('Appearance')
  })

  it('scene_tags:addMany places every tag atomically, is idempotent, and is one undo step', async () => {
    const scene = await call(db, 'scenes:create', { view: 'groups', name: 'S' })
    const a = await call(db, 'tags:create', { label: 'A' })
    const b = await call(db, 'tags:create', { label: 'B' })
    const rows = await call(db, 'scene_tags:addMany', {
      scene_id: scene.id,
      items: [
        { tag_id: a.id, x: 1, y: 2 },
        { tag_id: b.id, x: 3, y: 4 }
      ]
    })
    expect(rows.map((r) => [r.tag_id, r.x, r.y])).toEqual([
      [a.id, 1, 2],
      [b.id, 3, 4]
    ])
    const again = await call(db, 'scene_tags:addMany', {
      scene_id: scene.id,
      items: [{ tag_id: a.id, x: 99, y: 99 }]
    })
    expect(again[0].id).toBe(rows[0].id)
    expect(again[0].x).toBe(1)
    expect(Object.values(db.scene_tags).filter((r) => r.scene_id === scene.id)).toHaveLength(2)

    // one undo reverts the first batch's placements together (the second call was a no-op write)
    await call(db, 'history:undo', {}) // the idempotent repeat
    await call(db, 'history:undo', {}) // the real batch
    expect(Object.values(db.scene_tags).filter((r) => r.scene_id === scene.id)).toHaveLength(0)
  })

  it('scene_tags:addMany writes nothing when any tag is unknown', async () => {
    const scene = await call(db, 'scenes:create', { view: 'groups', name: 'S' })
    const a = await call(db, 'tags:create', { label: 'A' })
    expect(() =>
      call(db, 'scene_tags:addMany', {
        scene_id: scene.id,
        items: [{ tag_id: a.id }, { tag_id: 'nope' }]
      })
    ).toThrow()
    expect(Object.values(db.scene_tags).filter((r) => r.scene_id === scene.id)).toHaveLength(0)
  })

  it('scene_tags:addMany rejects an unknown scene', async () => {
    expect(() => call(db, 'scene_tags:addMany', { scene_id: 'nope', items: [] })).toThrow()
  })
})

const tag = (id, label, type = '', extra = {}) => ({ id, label, type, color: '#000', ...extra })

describe('sceneSeed', () => {
  const tags = [
    tag('1', 'Starks', 'House'),
    tag('2', 'Lannisters', 'House'),
    tag('3', 'Night’s Watch', 'Order'),
    tag('4', 'Wanderers'),
    tag('5', 'Computed', 'House', { source: 'derived' })
  ]

  it('lists types by size then name, untyped last, smart tags included', () => {
    expect(typeChoices(tags)).toEqual([
      { type: 'House', count: 3 },
      { type: 'Order', count: 1 },
      { type: '', count: 1 }
    ])
  })

  it('has no choices for no tags, and no untyped chip when all are typed', () => {
    expect(typeChoices([])).toEqual([])
    expect(typeChoices([tag('1', 'A', 'X')]).map((c) => c.type)).toEqual(['X'])
  })

  it('pulls in the selected types, grouped by type then name, untyped last', () => {
    const picked = tagsForTypes(tags, new Set(['', 'House', 'Order']))
    expect(picked.map((t) => t.label)).toEqual([
      'Computed',
      'Lannisters',
      'Starks',
      'Night’s Watch',
      'Wanderers'
    ])
  })

  it('selects nothing when nothing is selected; smart tags are placeable too', () => {
    expect(tagsForTypes(tags, new Set())).toEqual([])
    expect(tagsForTypes(tags, new Set(['House'])).map((t) => t.id)).toEqual(['5', '2', '1'])
  })
})

describe('manage model — types', () => {
  const tags = [
    tag('a', 'Alpha', 'House'),
    tag('b', 'Beta', 'Order'),
    tag('c', 'Gamma'),
    tag('d', 'Delta', 'house')
  ]
  const none = new Map()
  const label = (t) => t.label

  it('filters tags by exact type, untyped, or any', () => {
    const ids = (f) => tagRows(tags, none, new Set(), label, '', 'all', f).map((r) => r.tag.id)
    expect(ids(null)).toEqual(['a', 'b', 'd', 'c'])
    expect(ids('House')).toEqual(['a'])
    expect(ids('')).toEqual(['c'])
  })

  it('search matches a tag’s type as well as its name', () => {
    const ids = tagRows(tags, none, new Set(), label, 'order').map((r) => r.tag.id)
    expect(ids).toEqual(['b'])
  })

  it('builds type chips only once types are in use', () => {
    expect(tagTypeChips([tag('x', 'X')])).toEqual([])
    expect(tagTypeChips(tags).map((c) => c.type)).toEqual(['House', 'house', 'Order', ''])
    expect(typeChips([' A ', 'A', ''])).toEqual([
      { type: 'A', count: 2 },
      { type: '', count: 1 }
    ])
  })

  it('suggests each existing type once, alphabetically', () => {
    expect(knownTypes(['b', ' a ', 'b', ''])).toEqual(['a', 'b'])
  })

  it('filters and chips traits by category', () => {
    const defs = [
      { id: '1', label: 'Hair', order: 0, category: 'Looks' },
      { id: '2', label: 'Pet', order: 1 },
      { id: '3', label: 'Eyes', order: 2, category: 'Looks' }
    ]
    expect(traitRows(defs, label, '', 'Looks').map((d) => d.id)).toEqual(['1', '3'])
    expect(traitRows(defs, label, '', '').map((d) => d.id)).toEqual(['2'])
    expect(traitRows(defs, label, 'looks').map((d) => d.id)).toEqual(['1', '3'])
    expect(traitTypeChips(defs)).toEqual([
      { type: 'Looks', count: 2 },
      { type: '', count: 1 }
    ])
  })
})

describe('traitFilters', () => {
  const defs = [
    {
      id: 'role',
      label: 'Role',
      type: 'select',
      order: 1,
      category: 'Story',
      config: {
        options: [
          { id: 'k', label: 'Knight' },
          { id: 'm', label: 'Mage' }
        ]
      }
    },
    { id: 'alive', label: 'Brave', type: 'boolean', order: 2 },
    { id: 'age', label: 'Height', type: 'number', order: 3, category: 'Looks' },
    { id: 'bio', label: 'Bio', type: 'text', order: 0 },
    { id: 'born', label: 'Born', type: 'date', order: 4 }
  ]
  const persons = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }]
  const valuesOf = new Map([
    [
      'p1',
      new Map([
        ['role', { value: 'k' }],
        ['alive', { value: true }],
        ['age', { value: 180 }],
        ['bio', { value: 'Loves Dragons' }]
      ])
    ],
    [
      'p2',
      new Map([
        ['role', { value: 'm' }],
        ['alive', { value: false }],
        ['age', { value: 0 }]
      ])
    ],
    ['p3', new Map([['role', { value: 'k' }]])]
    // p4 has no values at all
  ])
  const ids = (filters) => applyTraitFilters(persons, filters, valuesOf).map((p) => p.id)

  it('offers only filterable kinds, in form order (dates are the Life facet’s job)', () => {
    expect(filterableDefs(defs).map((d) => d.id)).toEqual(['bio', 'role', 'alive', 'age'])
    expect(emptyFilter(defs[4])).toBeNull()
  })

  it('an untouched filter narrows nothing', () => {
    const f = emptyFilter(defs[0])
    expect(isActive(f)).toBe(false)
    expect(ids([f])).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(activeCount([f, emptyFilter(defs[1])])).toBe(1) // a boolean is always a question
  })

  it('select matches any chosen option and drops people with no value', () => {
    expect(ids([{ fieldId: 'role', kind: 'select', ids: ['k'] }])).toEqual(['p1', 'p3'])
    expect(ids([{ fieldId: 'role', kind: 'select', ids: ['k', 'm'] }])).toEqual(['p1', 'p2', 'p3'])
  })

  it('boolean distinguishes false from unset', () => {
    expect(ids([{ fieldId: 'alive', kind: 'boolean', want: false }])).toEqual(['p2'])
    expect(ids([{ fieldId: 'alive', kind: 'boolean', want: true }])).toEqual(['p1'])
  })

  it('number ranges are inclusive, accept one side, and treat 0 as a real value', () => {
    expect(ids([{ fieldId: 'age', kind: 'number', min: 0, max: 0 }])).toEqual(['p2'])
    expect(ids([{ fieldId: 'age', kind: 'number', min: 100, max: null }])).toEqual(['p1'])
    expect(ids([{ fieldId: 'age', kind: 'number', min: null, max: 180 }])).toEqual(['p1', 'p2'])
  })

  it('text is a case-insensitive contains', () => {
    expect(ids([{ fieldId: 'bio', kind: 'text', q: '  dragon ' }])).toEqual(['p1'])
  })

  it('filters AND together', () => {
    expect(
      ids([
        { fieldId: 'role', kind: 'select', ids: ['k'] },
        { fieldId: 'alive', kind: 'boolean', want: true }
      ])
    ).toEqual(['p1'])
  })

  it('matchesValue rejects non-numeric junk and null', () => {
    const f = { fieldId: 'age', kind: 'number', min: 1, max: null }
    expect(matchesValue(f, 'abc')).toBe(false)
    expect(matchesValue(f, null)).toBe(false)
  })

  it('counts option holders and finds a number extent', () => {
    expect([...optionCounts('role', persons, valuesOf)]).toEqual([
      ['k', 2],
      ['m', 1]
    ])
    expect(numberExtent('age', persons, valuesOf)).toEqual({ min: 0, max: 180 })
    expect(numberExtent('nothing', persons, valuesOf)).toBeNull()
  })

  it('groups the picker by type (alphabetical, untyped last) and hides traits already in use', () => {
    const groups = pickerGroups(defs, new Set())
    expect(groups.map((g) => [g.category, g.defs.map((d) => d.id)])).toEqual([
      ['Looks', ['age']],
      ['Story', ['role']],
      ['', ['bio', 'alive']]
    ])
    expect(
      pickerGroups(defs, new Set(['age', 'role'])).map((g) => g.defs.map((d) => d.id))
    ).toEqual([['bio', 'alive']])
  })
})
