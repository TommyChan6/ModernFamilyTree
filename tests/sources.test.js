import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, createInitialDB } from '../src/shared/dbCore'
import {
  applyCitationPatch,
  applySourcePatch,
  blankSource,
  citationCounts,
  citationLine,
  clampConfidence,
  cleanSourceUrl,
  confidenceLevel,
  confidenceStep,
  CONFIDENCE_STEPS,
  isUncertain,
  MAX_CITATIONS,
  personFootnotes,
  remapSourceIds,
  sanitizeSourceIds,
  searchSources,
  SOURCE_KINDS,
  uncite,
  weakest
} from '../src/shared/sources'
import {
  certaintyColor,
  dotSpacing,
  lifeFeather,
  linkCertainty,
  nodeCertainty,
  rippleRanks
} from '../src/renderer/src/components/sources/certainty'

const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {}
}
const invoke = (db, channel, data) => channelHandlers[channel](db, data, env)

let db
beforeEach(() => {
  db = createInitialDB(env)
})
const people = () => Object.values(db.persons).filter((p) => p.project_id === db.activeProjectId)
const rels = () => invoke(db, 'relationships:getAll')
const nameDef = () =>
  Object.values(db.field_defs).find((d) => d.project_id === db.activeProjectId && d.sys === 'name')
const save = (data) => invoke(db, 'sources:save', data)

describe('confidence (pure)', () => {
  it('clamps, and stores certain as null', () => {
    expect(clampConfidence(null)).toBe(null)
    expect(clampConfidence('')).toBe(null)
    expect(clampConfidence('abc')).toBe(null)
    expect(clampConfidence(1)).toBe(null)
    expect(clampConfidence(0.95)).toBe(null)
    expect(clampConfidence(0.5)).toBe(0.5)
    expect(clampConfidence(-3)).toBe(0)
    expect(clampConfidence('0.25')).toBe(0.25)
  })

  it('names the four steps and their levels', () => {
    expect(confidenceStep(null)).toBe('certain')
    expect(confidenceStep(0.75)).toBe('probable')
    expect(confidenceStep(0.5)).toBe('possible')
    expect(confidenceStep(0.1)).toBe('speculative')
    expect(confidenceLevel(undefined)).toBe(0)
    expect(confidenceLevel(0.25)).toBe(3)
    // Every step's stored value reads back as that step.
    for (const s of CONFIDENCE_STEPS) expect(confidenceStep(s.value)).toBe(s.id)
    expect(isUncertain(null)).toBe(false)
    expect(isUncertain(0.75)).toBe(true)
    expect(weakest([null, 0.75, 0.5])).toBe(0.5)
    expect(weakest([null, undefined])).toBe(null)
  })
})

describe('sources (pure)', () => {
  it('sanitizes a source patch', () => {
    const s = applySourcePatch(blankSource('s1', 'p', 'now'), {
      title: '  1851   census \n of Leeds ',
      kind: 'nonsense',
      author: 'x'.repeat(500),
      url: 'javascript:alert(1)',
      reliability: 'tertiary',
      note: 'line one\nline two'
    })
    expect(s.title).toBe('1851 census of Leeds')
    expect(s.kind).toBe('document')
    expect(s.author).toHaveLength(160)
    expect(s.url).toBe('')
    expect(s.reliability).toBe('')
    expect(s.note).toBe('line one\nline two')
    expect(applySourcePatch(blankSource('s2', 'p', 'now'), {}).title).toBe('Untitled source')
  })

  it('only keeps http(s) URLs', () => {
    expect(cleanSourceUrl('www.example.org/a')).toBe('https://www.example.org/a')
    expect(cleanSourceUrl('http://x.org')).toBe('http://x.org/')
    expect(cleanSourceUrl('data:text/html,hi')).toBe('')
    expect(cleanSourceUrl('file:///c:/x')).toBe('')
    expect(cleanSourceUrl('not a url')).toBe('')
  })

  it('every kind has an icon', () => {
    for (const k of SOURCE_KINDS) expect(k.icon).toMatch(/^[a-z0-9-]+$/)
  })

  it('cleans citation lists: known ids, deduped, capped', () => {
    const ok = (id) => id.startsWith('s')
    expect(sanitizeSourceIds(['s1', 's1', 'x', 3, 's2'], ok)).toEqual(['s1', 's2'])
    expect(sanitizeSourceIds('s1', ok)).toEqual([])
    const many = Array.from({ length: 80 }, (_, i) => 's' + i)
    expect(sanitizeSourceIds(many, ok)).toHaveLength(MAX_CITATIONS)
  })

  it('applies citation patches only for keys present', () => {
    const row = { source_ids: ['a'], confidence: 0.5 }
    applyCitationPatch(row, { value: 1 }, () => true)
    expect(row).toEqual({ source_ids: ['a'], confidence: 0.5 })
    applyCitationPatch(row, { confidence: 1 }, () => true)
    expect(row.confidence).toBe(null)
    applyCitationPatch(row, { source_ids: ['b', 'zz'] }, (id) => id === 'b')
    expect(row.source_ids).toEqual(['b'])
  })

  it('uncites, remaps, counts and numbers footnotes', () => {
    const values = [
      { field_id: 'f2', source_ids: ['b', 'a'] },
      { field_id: 'f1', source_ids: ['c'] },
      { field_id: 'f3' } // legacy row: no citations
    ]
    const relationships = [{ source_ids: ['a', 'd'] }]
    expect([...citationCounts(values, relationships)]).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 1],
      ['d', 1]
    ])
    const order = { f1: 0, f2: 1, f3: 2 }
    expect([...personFootnotes(values, relationships, (f) => order[f])]).toEqual([
      ['c', 1],
      ['b', 2],
      ['a', 3],
      ['d', 4]
    ])
    const changed = uncite([...values, ...relationships], ['a'])
    expect(changed).toHaveLength(2)
    expect(values[0].source_ids).toEqual(['b'])
    expect(relationships[0].source_ids).toEqual(['d'])
    expect(remapSourceIds(['b', 'x', 'b'], new Map([['b', 'B']]))).toEqual(['B'])
  })

  it('searches title first, accent-folded, all words', () => {
    const mk = (id, title, author = '') => ({ ...blankSource(id, 'p', id), title, author })
    const list = [
      mk('1', 'Parish register', 'Rev. Héloïse'),
      mk('2', 'Heloise letters'),
      mk('3', 'Census')
    ]
    expect(searchSources(list, 'heloise').map((s) => s.id)).toEqual(['2', '1'])
    expect(searchSources(list, 'heloise parish').map((s) => s.id)).toEqual(['1'])
    expect(searchSources(list, '').map((s) => s.id)).toEqual(['1', '2', '3'])
    expect(citationLine({ title: 'T', author: 'A', date: '1851', repository: 'R' })).toBe(
      'A, T (1851; R)'
    )
  })
})

describe('sources:* channels', () => {
  it('creates, updates and lists project sources', () => {
    const { id, sources } = save({ title: 'Baptism register', kind: 'church' })
    expect(sources.map((s) => s.id)).toContain(id)
    save({ id, author: 'St Mary' })
    const s = invoke(db, 'sources:getAll').find((x) => x.id === id)
    expect(s).toMatchObject({ title: 'Baptism register', kind: 'church', author: 'St Mary' })
    expect(() => save({ id: 'nope', title: 'x' })).toThrow('Source not found')
  })

  it('values and relationships cite sources and state confidence', () => {
    const { id } = save({ title: 'Census 1851', kind: 'census' })
    const p = people()[0]
    const def = nameDef()
    invoke(db, 'fields:setValue', {
      personId: p.id,
      fieldId: def.id,
      source_ids: [id, 'unknown'],
      confidence: 0.5
    })
    const v = Object.values(db.field_values).find(
      (x) => x.person_id === p.id && x.field_id === def.id
    )
    expect(v.source_ids).toEqual([id])
    expect(v.confidence).toBe(0.5)
    // A later value edit leaves the citation alone.
    invoke(db, 'fields:setValue', { personId: p.id, fieldId: def.id, value: 'Renamed' })
    expect(v.source_ids).toEqual([id])

    const r = rels()[0]
    invoke(db, 'relationships:update', { id: r.id, source_ids: [id], confidence: 0.25 })
    expect(db.relationships[r.id]).toMatchObject({ source_ids: [id], confidence: 0.25 })
    const created = invoke(db, 'relationships:create', {
      person_a_id: people()[0].id,
      person_b_id: people()[1].id,
      type: 'friends',
      source_ids: [id],
      confidence: 0.75
    })
    expect(created).toMatchObject({ source_ids: [id], confidence: 0.75 })
  })

  it('refuses another project’s source as a citation', () => {
    const { id } = save({ title: 'Mine' })
    const other = invoke(db, 'projects:create', { name: 'Other' })
    invoke(db, 'projects:setActive', { id: other.id })
    const r = invoke(db, 'relationships:create', {
      person_a_id: 'x',
      person_b_id: 'y',
      type: 'friends',
      source_ids: [id]
    })
    expect(r.source_ids).toEqual([])
    expect(invoke(db, 'sources:getAll')).toEqual([])
  })

  it('deleting a source uncites it everywhere in one undo step', () => {
    const { id } = save({ title: 'Family bible' })
    const def = nameDef()
    // A source cited 500 times (values) + every relationship.
    const ps = people()
    for (let i = 0; i < 500; i++) {
      invoke(db, 'persons:create', { name: 'P' + i })
    }
    const all = people()
    invoke(db, 'fields:setValuesBatch', {
      updates: all.map((p) => ({
        personId: p.id,
        values: [{ field_id: def.id, source_ids: [id], confidence: 0.75 }]
      }))
    })
    for (const r of rels()) invoke(db, 'relationships:update', { id: r.id, source_ids: [id] })
    const counts = citationCounts(Object.values(db.field_values), rels())
    expect(counts.get(id)).toBe(all.length + rels().length)
    expect(all.length).toBe(ps.length + 500)

    const res = invoke(db, 'sources:delete', { id })
    expect(res.values).toHaveLength(all.length)
    expect(res.relationships).toHaveLength(rels().length)
    expect(citationCounts(Object.values(db.field_values), rels()).get(id)).toBeUndefined()
    // Confidence stays (only the citation went).
    expect(res.values[0].confidence).toBe(0.75)

    invoke(db, 'history:undo')
    expect(invoke(db, 'sources:getAll').map((s) => s.id)).toContain(id)
    expect(citationCounts(Object.values(db.field_values), rels()).get(id)).toBe(
      all.length + rels().length
    )
  })

  it('a source save is undoable', () => {
    const { id } = save({ title: 'Letter' })
    invoke(db, 'history:undo')
    expect(invoke(db, 'sources:getAll').find((s) => s.id === id)).toBeUndefined()
    invoke(db, 'history:redo')
    expect(invoke(db, 'sources:getAll').find((s) => s.id === id)).toBeTruthy()
  })

  it('travels with export / import / duplicate, citations remapped', () => {
    const { id } = save({ title: 'Oral history', kind: 'oral', reliability: 'secondary' })
    const r = rels()[0]
    invoke(db, 'relationships:update', { id: r.id, source_ids: [id], confidence: 0.5 })
    const p = people()[0]
    invoke(db, 'fields:setValue', { personId: p.id, fieldId: nameDef().id, source_ids: [id] })
    const file = invoke(db, 'projects:export', {})
    expect(file.rows.sources).toHaveLength(1)
    // A hand-edited file: a junk source and a dangling citation.
    file.rows.sources.push({ id: 'junk', title: '', kind: 'bogus', url: 'javascript:x' })
    file.rows.relationships.find((x) => x.id === r.id).source_ids.push('ghost')
    const project = invoke(db, 'projects:import', { file })
    invoke(db, 'projects:setActive', { id: project.id })
    const srcs = invoke(db, 'sources:getAll')
    expect(srcs).toHaveLength(2)
    const oral = srcs.find((s) => s.kind === 'oral')
    expect(oral.id).not.toBe(id)
    expect(srcs.find((s) => s.kind === 'document')).toMatchObject({
      title: 'Untitled source',
      url: ''
    })
    const cited = rels().filter((x) => x.source_ids?.length)
    expect(cited).toHaveLength(1)
    expect(cited[0].source_ids).toEqual([oral.id])
    expect(cited[0].confidence).toBe(0.5)
    const vals = Object.values(db.field_values).filter((v) => v.source_ids?.length)
    expect(vals.some((v) => v.source_ids[0] === oral.id)).toBe(true)
    // Deleting the imported project takes its sources with it.
    invoke(db, 'projects:delete', { id: project.id })
    expect(Object.values(db.sources).some((s) => s.project_id === project.id)).toBe(false)
  })

  it('old files without sources still import', () => {
    const file = invoke(db, 'projects:export', {})
    delete file.rows.sources
    const project = invoke(db, 'projects:import', { file })
    invoke(db, 'projects:setActive', { id: project.id })
    expect(invoke(db, 'sources:getAll')).toEqual([])
  })
})

describe('certainty visuals (pure)', () => {
  it('maps confidence to link looks: certain stays solid', () => {
    expect(linkCertainty(null)).toBe(null)
    const p = linkCertainty(0.75)
    const s = linkCertainty(0.25)
    expect(p.level).toBe(1)
    expect(s.level).toBe(3)
    expect(s.opacity).toBeLessThan(p.opacity)
    expect(dotSpacing(3)).toBeGreaterThan(dotSpacing(1))
  })

  it('reads a person’s certainty from their slot values', () => {
    const values = [
      { field_id: 'birth', confidence: 0.5 },
      { field_id: 'name', confidence: null },
      { field_id: 'bio', confidence: 0.1 }
    ]
    const slots = { birth: 'birth', death: 'death', name: 'name' }
    const c = nodeCertainty(values, slots)
    expect(c.birth).toBe(0.5)
    expect(c.death).toBe(null)
    expect(c.weakest).toBe(0.1)
    expect(lifeFeather(c)).toEqual({ start: 2, end: 0 })
  })

  it('ripples outward by hops from the selected person', () => {
    const links = [
      { person_a_id: 'a', person_b_id: 'b' },
      { person_a_id: 'b', person_b_id: 'c' },
      { person_a_id: 'x', person_b_id: 'y' }
    ]
    const r = rippleRanks('a', links, 10)
    expect(r.get('a')).toBe(0)
    expect(r.get('c')).toBe(2)
    expect(r.get('x')).toBe(undefined)
  })

  it('has a colour per step for both grounds', () => {
    for (const lvl of [0, 1, 2, 3]) {
      expect(certaintyColor(lvl, false)).toMatch(/^#[0-9a-f]{6}$/)
      expect(certaintyColor(lvl, true)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
