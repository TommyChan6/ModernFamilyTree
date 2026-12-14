import { describe, it, expect } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, EMPTY_DB, seedSampleData } from '../src/shared/dbCore'
import {
  canConvert,
  conversionTargets,
  defaultsFor,
  planTypeChange
} from '../src/shared/traitConvert'
import { dateFromValue, formatValue } from '../src/shared/fields'

const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {}
}

function makeDB() {
  const db = EMPTY_DB()
  const projectId = randomUUID()
  db.projects[projectId] = { id: projectId, name: 'T', created_at: '', updated_at: '' }
  db.activeProjectId = projectId
  seedSampleData(db, projectId, env)
  return db
}

const call = (db, ch, data) => channelHandlers[ch](db, data, env)
const def = (over = {}) => ({
  id: 'f1',
  project_id: 'p',
  label: 'Trait',
  type: 'text',
  config: {},
  locked: true,
  order: 0,
  has_timeframe: false,
  slot: null,
  slot_order: 0,
  icon: '',
  unit: '',
  sys: '',
  created_at: '',
  updated_at: '',
  ...over
})
const rows = (...vals) => vals.map((value, i) => ({ id: 'r' + i, person_id: 'p' + i, value }))
const nameOf = (id) => 'Person ' + id.slice(1)
const y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })

describe('Change type — lore pages', () => {
  it('text → lore page keeps every value exactly', () => {
    const plan = planTypeChange(
      def(),
      'markdown',
      rows('Born in Bergen.\nLeft at 16.', null),
      nameOf
    )
    expect(plan.converted).toBe(1)
    expect(plan.lossy).toEqual([])
    expect(plan.values.get('r0')).toBe('Born in Bergen.\nLeft at 16.')
  })
  it('lore page → text reads links as names and lists the pages that lose markup', () => {
    const d = def({ type: 'markdown' })
    const plan = planTypeChange(
      d,
      'text',
      rows('Plain words', 'Met **[[person:p9|Ada]]** in *1890*'),
      nameOf
    )
    expect(plan.config.multiline).toBe(true)
    expect(plan.values.get('r0')).toBe('Plain words')
    expect(plan.converted).toBe(1)
    expect(plan.lossy).toHaveLength(1)
    expect(plan.values.get('r1')).toBe('Met Ada in 1890')
  })
})

describe('Change type — targets', () => {
  it('lists the safe conversions, narrowed by the slot', () => {
    expect(conversionTargets(def({ type: 'text' }))).toEqual(['select', 'number', 'markdown'])
    expect(conversionTargets(def({ type: 'markdown' }))).toEqual(['text'])
    expect(conversionTargets(def({ type: 'number' }))).toEqual(['slider', 'number_range', 'text'])
    expect(conversionTargets(def({ type: 'date' }))).toEqual(['date_range'])
    // The name slot only holds text; the birth slot no slider / text.
    expect(conversionTargets(def({ type: 'text', slot: 'name' }))).toEqual([])
    expect(conversionTargets(def({ type: 'number', slot: 'birth' }))).toEqual(['number_range'])
    expect(conversionTargets(def({ type: 'select', slot: 'gender' }))).toEqual([])
    expect(canConvert(def({ type: 'boolean' }), 'text')).toBe(false)
  })

  it('refuses an unsupported change', () => {
    expect(() => planTypeChange(def({ type: 'boolean' }), 'text', [], nameOf)).toThrow()
    expect(() => planTypeChange(def({ type: 'text', slot: 'name' }), 'select', [], nameOf)).toThrow(
      /slot/
    )
  })
})

describe('Change type — plans', () => {
  it('text → select builds options from the values, most used first, case-merged', () => {
    const plan = planTypeChange(def(), 'select', rows('Smith', 'miner', 'smith ', null), nameOf)
    expect(plan.config.options.map((o) => o.label)).toEqual(['Smith', 'miner'])
    expect(plan.converted).toBe(3)
    expect(plan.lossy).toEqual([])
    expect(plan.values.get('r2')).toBe(plan.config.options[0].id)
    expect(plan.values.get('r3')).toBe(null)
  })

  it('select → text keeps the option label', () => {
    const d = def({ type: 'select', config: { options: [{ id: 'm', label: 'Male' }] } })
    const plan = planTypeChange(d, 'text', rows('m', 'gone'), nameOf)
    expect(plan.values.get('r0')).toBe('Male')
    // 'gone' was never a valid option — coerced to null first, so nothing lost
    expect(plan.converted).toBe(1)
    expect(plan.lossy).toEqual([])
  })

  it('text → number: exact, approximate and unparseable', () => {
    const plan = planTypeChange(def(), 'number', rows('180', '1,5', '175 cm', 'tall'), nameOf)
    expect([...plan.values.values()]).toEqual([180, 1.5, 175, null])
    expect(plan.converted).toBe(2)
    expect(plan.lossy).toEqual([
      { personId: 'p2', personName: 'Person 2', from: '175 cm', to: '175' },
      { personId: 'p3', personName: 'Person 3', from: 'tall', to: null }
    ])
  })

  it('number → slider takes the data span when it has no bounds', () => {
    const plan = planTypeChange(def({ type: 'number' }), 'slider', rows(3.2, 9), nameOf)
    expect(plan.config.min).toBe(3)
    expect(plan.config.max).toBe(9)
    expect(plan.lossy).toEqual([])
  })

  it('number → slider clamps into existing bounds (approximate)', () => {
    const d = def({ type: 'number', config: { min: 0, max: 10 } })
    const plan = planTypeChange(d, 'slider', rows(5, 50), nameOf)
    expect(plan.values.get('r1')).toBe(10)
    expect(plan.lossy).toEqual([{ personId: 'p1', personName: 'Person 1', from: '50', to: '10' }])
  })

  it('number ↔ number range, ranges take the midpoint (approximate when wide)', () => {
    const up = planTypeChange(def({ type: 'number' }), 'number_range', rows(4), nameOf)
    expect(up.values.get('r0')).toEqual({ a: 4, b: 4 })
    const down = planTypeChange(
      def({ type: 'number_range' }),
      'number',
      rows({ a: 4, b: 4 }, { a: 2, b: 6 }, { a: null, b: 7 }),
      nameOf
    )
    expect([...down.values.values()]).toEqual([4, 4, 7])
    expect(down.converted).toBe(2)
    expect(down.lossy.map((r) => [r.from, r.to])).toEqual([['2–6', '4']])
  })

  it('date ↔ date range: an exact range reads as one date, a wide one as its middle year', () => {
    const up = planTypeChange(def({ type: 'date' }), 'date_range', rows(y(1900)), nameOf)
    const v = up.values.get('r0')
    expect(v.from.year).toBe(1900)
    expect(v.to.year).toBe(1900)
    const rangeDef = def({ type: 'date_range' })
    expect(formatValue(rangeDef, v)).toBe('1900')
    expect(dateFromValue(rangeDef, v).year).toBe(1900)
    const down = planTypeChange(
      rangeDef,
      'date',
      rows({ from: y(1900), to: y(1900) }, { from: y(1900), to: y(1910) }),
      nameOf
    )
    expect(down.values.get('r0').year).toBe(1900)
    expect(down.values.get('r1').year).toBe(1905)
    expect(down.lossy.length).toBe(1)
  })

  it('converts the default value too', () => {
    const plan = planTypeChange(def({ default_value: 'Smith' }), 'select', rows('Miner'), nameOf)
    expect(plan.config.options.map((o) => o.label)).toEqual(['Miner', 'Smith'])
    expect(plan.defaultValue).toBe(plan.config.options[1].id)
  })
})

describe('Change type — the channels', () => {
  it('previews without writing, commits as one undo step', () => {
    const db = makeDB()
    const occ = Object.values(db.field_defs).find(
      (d) => d.project_id === db.activeProjectId && d.sys === 'occupation'
    )
    const before = JSON.stringify(db.field_values)
    const preview = call(db, 'fields:getTypeChangePlan', { fieldId: occ.id, to: 'select' })
    expect(preview.to).toBe('select')
    expect(preview.options).toBeGreaterThan(0)
    expect(JSON.stringify(db.field_values)).toBe(before)

    const status0 = call(db, 'history:status')
    const res = call(db, 'fields:changeType', { fieldId: occ.id, to: 'select' })
    expect(res.def.type).toBe('select')
    const occValues = Object.values(db.field_values).filter((v) => v.field_id === occ.id)
    const ids = new Set(res.def.config.options.map((o) => o.id))
    expect(occValues.every((v) => v.value == null || ids.has(v.value))).toBe(true)
    // the legacy column snapshot still reads the label
    const someone = occValues.find((v) => v.value)
    const opt = res.def.config.options.find((o) => o.id === someone.value)
    expect(db.persons[someone.person_id].occupation).toBe(opt.label)

    expect(call(db, 'history:status').canUndo).toBe(true)
    expect(status0.undoChannel).not.toBe('fields:changeType')
    call(db, 'history:undo')
    expect(db.field_defs[occ.id].type).toBe('text')
    expect(JSON.stringify(db.field_values)).toBe(before)
  })

  it('refuses a slotted def leaving its slot’s types (and changes nothing)', () => {
    const db = makeDB()
    const name = Object.values(db.field_defs).find(
      (d) => d.project_id === db.activeProjectId && d.slot === 'name'
    )
    expect(() => call(db, 'fields:changeType', { fieldId: name.id, to: 'select' })).toThrow()
    expect(db.field_defs[name.id].type).toBe('text')
  })
})

describe('Default value', () => {
  it('is coerced by the def and re-checked when the options change', () => {
    const db = makeDB()
    const gender = Object.values(db.field_defs).find(
      (d) => d.project_id === db.activeProjectId && d.slot === 'gender'
    )
    call(db, 'fields:updateDef', { id: gender.id, default_value: 'female' })
    expect(db.field_defs[gender.id].default_value).toBe('female')
    call(db, 'fields:updateDef', { id: gender.id, default_value: 'nonsense' })
    expect(db.field_defs[gender.id].default_value).toBeUndefined()
    call(db, 'fields:updateDef', { id: gender.id, default_value: 'female' })
    call(db, 'fields:updateDef', {
      id: gender.id,
      config: { options: [{ id: 'male', label: 'Male' }] }
    })
    expect(db.field_defs[gender.id].default_value).toBeUndefined()
  })

  it('persons:create / createMany pre-fill defaults the payload leaves unset', () => {
    const db = makeDB()
    const pid = db.activeProjectId
    const occ = Object.values(db.field_defs).find(
      (d) => d.project_id === pid && d.sys === 'occupation'
    )
    const loc = Object.values(db.field_defs).find(
      (d) => d.project_id === pid && d.sys === 'location'
    )
    call(db, 'fields:updateDef', { id: occ.id, default_value: 'Farmer' })
    call(db, 'fields:updateDef', { id: loc.id, default_value: 'Oslo' })

    const a = call(db, 'persons:create', { name: 'A' })
    expect(a.occupation).toBe('Farmer')
    expect(a.location).toBe('Oslo')
    // an explicit value (even via the legacy column) wins
    const b = call(db, 'persons:create', {
      occupation: 'Smith',
      values: [{ field_id: loc.id, value: 'Bergen' }]
    })
    expect(b.occupation).toBe('Smith')
    expect(b.location).toBe('Bergen')
    // an explicit null keeps it empty
    const c = call(db, 'persons:create', { values: [{ field_id: occ.id, value: null }] })
    expect(c.occupation).toBe('')

    const many = call(db, 'persons:createMany', { rows: [{ name: 'X' }, { name: 'Y' }] })
    expect(many.persons.map((p) => p.occupation)).toEqual(['Farmer', 'Farmer'])
    expect(defaultsFor(db, pid, { name: 'Z' }).length).toBe(2)
  })

  it('is carried by project copies', () => {
    const db = makeDB()
    const pid = db.activeProjectId
    const occ = Object.values(db.field_defs).find(
      (d) => d.project_id === pid && d.sys === 'occupation'
    )
    call(db, 'fields:updateDef', { id: occ.id, default_value: 'Farmer' })
    const copy = call(db, 'projects:duplicate', { id: pid })
    const copied = Object.values(db.field_defs).find(
      (d) => d.project_id === copy.id && d.sys === 'occupation'
    )
    expect(copied.default_value).toBe('Farmer')
  })
})

describe('Name slot order', () => {
  it('reorders the name slot in one write', () => {
    const db = makeDB()
    const pid = db.activeProjectId
    const first = call(db, 'fields:createDef', { label: 'Given', type: 'text', locked: true })
    call(db, 'fields:setSlot', { fieldId: first.def.id, slot: 'name' })
    const names = Object.values(db.field_defs)
      .filter((d) => d.project_id === pid && d.slot === 'name')
      .sort((a, b) => a.slot_order - b.slot_order)
    const reversed = names.map((d) => d.id).reverse()
    call(db, 'fields:reorderSlot', { orderedIds: reversed })
    const after = Object.values(db.field_defs)
      .filter((d) => d.project_id === pid && d.slot === 'name')
      .sort((a, b) => a.slot_order - b.slot_order)
      .map((d) => d.id)
    expect(after).toEqual(reversed)
  })
})

describe('Smart tags — channels', () => {
  it('a rule makes a smart tag, drops hand-picked rows, refuses manual edits, and copies', () => {
    const db = makeDB()
    const pid = db.activeProjectId
    const occ = Object.values(db.field_defs).find(
      (d) => d.project_id === pid && d.sys === 'occupation'
    )
    const person = Object.values(db.persons).find((p) => p.project_id === pid)
    const tag = call(db, 'tags:create', { label: 'T' })
    call(db, 'entity_tags:add', { entity_id: person.id, tag_id: tag.id })
    const upd = call(db, 'tags:update', {
      id: tag.id,
      rule: { match: 'any', conditions: [{ fieldId: occ.id, op: 'contains', value: 'x' }] }
    })
    expect(upd.source).toBe('derived')
    expect(upd.rule.conditions[0].fieldId).toBe(occ.id)
    expect(Object.values(db.entity_tags).some((r) => r.tag_id === tag.id)).toBe(false)
    expect(() => call(db, 'entity_tags:add', { entity_id: person.id, tag_id: tag.id })).toThrow(
      /Smart tag/
    )
    // persons:create skips a smart tag in tag_ids
    const p = call(db, 'persons:create', { name: 'N', tag_ids: [tag.id] })
    expect(p.entity_tags).toEqual([])

    const copy = call(db, 'projects:duplicate', { id: pid })
    const copiedTag = Object.values(db.tags).find(
      (t) => t.project_id === copy.id && t.label === 'T'
    )
    const copiedOcc = Object.values(db.field_defs).find(
      (d) => d.project_id === copy.id && d.sys === 'occupation'
    )
    expect(copiedTag.source).toBe('derived')
    expect(copiedTag.rule.match).toBe('any')
    expect(copiedTag.rule.conditions[0].fieldId).toBe(copiedOcc.id)

    const back = call(db, 'tags:update', { id: tag.id, rule: null })
    expect(back.source).toBe('manual')
    expect(back.rule).toBeUndefined()
  })
})
