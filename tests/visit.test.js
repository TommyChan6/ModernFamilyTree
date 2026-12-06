import { describe, it, expect, afterEach } from 'vitest'
import {
  beginVisit,
  endVisit,
  visitActive,
  visitInvoke,
  visitOwnsImage,
  visitAllows,
  routesToVisit,
  isReadOnlyError
} from '../src/renderer/src/api/visit'
import { PROFILES, PROJECTS } from '../src/renderer/src/components/browse/browseData'
import { can, canExplore, toProjectFile } from '../src/renderer/src/components/browse/browseModel'

const NOW = '2026-11-16 12:00:00'
const byId = (id) => PROJECTS.find((p) => p.id === id)
const fileOf = (id) => JSON.parse(JSON.stringify(toProjectFile(byId(id), PROFILES[0], NOW)))

afterEach(() => endVisit())

describe('Open tree permission (canExplore)', () => {
  it('is on unless the owner switched it off', () => {
    expect(canExplore({ access: 'glasshouse' })).toBe(true)
    expect(canExplore({ access: 'glasshouse', explore: true })).toBe(true)
    expect(canExplore({ access: 'glasshouse', explore: false })).toBe(false)
  })

  it('is implied by every mode that allows downloading', () => {
    for (const access of ['seedbank', 'graft', 'grove']) {
      expect(can(access, 'export')).toBe(true)
      expect(canExplore({ access, explore: false })).toBe(true)
    }
  })

  it('the mock community has both kinds of tree', () => {
    expect(PROJECTS.some((p) => canExplore(p))).toBe(true)
    expect(PROJECTS.some((p) => !canExplore(p))).toBe(true)
  })
})

describe('channel routing', () => {
  it('keeps the account, billing, device settings and own projects on the real backend', () => {
    for (const ch of ['auth:session', 'billing:status', 'globalSettings:set', 'projects:getAll']) {
      expect(routesToVisit(ch)).toBe(false)
    }
    for (const ch of ['persons:getAll', 'scenes:save', 'images:bytes', 'settings:getAll']) {
      expect(routesToVisit(ch)).toBe(true)
    }
  })

  it('allows reads and arrangement writes, refuses data edits', () => {
    for (const ch of [
      'persons:getAll',
      'fields:list',
      'images:getByPerson',
      'history:status',
      'scenes:save',
      'scene_tags:move',
      'settings:set'
    ]) {
      expect(visitAllows(ch)).toBe(true)
    }
    for (const ch of [
      'persons:create',
      'persons:update',
      'persons:delete',
      'fields:setValuesBatch',
      'relationships:create',
      'tags:create',
      'entity_tags:add',
      'images:add',
      'images:openDialog',
      'maps:save',
      'eras:save',
      'checkpoint:save',
      'history:undo'
    ]) {
      expect(visitAllows(ch)).toBe(false)
    }
  })
})

describe('a visit', () => {
  it('serves the shared tree from its own in-memory copy', async () => {
    const bp = byId('uchiha')
    const res = await beginVisit(fileOf('uchiha'))
    expect(res.success).toBe(true)
    expect(visitActive()).toBe(true)
    const persons = await visitInvoke('persons:getAll')
    expect(persons.success).toBe(true)
    expect(persons.data.map((p) => p.name).sort()).toEqual(bp.people.map((p) => p[1]).sort())
    const rels = await visitInvoke('relationships:getAll')
    expect(rels.data.length).toBeGreaterThan(0)
    // Traits and relationship types are seeded like any imported project.
    const fields = await visitInvoke('fields:list')
    expect(fields.data.defs.some((d) => d.slot === 'name')).toBe(true)
    const relTypes = await visitInvoke('relTypes:getAll')
    expect(relTypes.data.some((d) => d.key === 'parent_child')).toBe(true)
  })

  it('refuses every edit to the tree and leaves it unchanged', async () => {
    await beginVisit(fileOf('uchiha'))
    const before = (await visitInvoke('persons:getAll')).data
    const target = before[0]
    const attempts = [
      ['persons:create', { name: 'Intruder' }],
      ['persons:update', { id: target.id, name: 'Renamed' }],
      ['persons:delete', { id: target.id }],
      ['persons:deleteMany', { ids: [target.id] }]
    ]
    for (const [ch, data] of attempts) {
      const res = await visitInvoke(ch, data)
      expect(res.success).toBe(false)
      expect(isReadOnlyError(res.error)).toBe(true)
    }
    const after = (await visitInvoke('persons:getAll')).data
    expect(after).toEqual(before)
  })

  it('lets the viewer rearrange their own view (kept in the visit only)', async () => {
    await beginVisit(fileOf('uchiha'))
    const scenes = (await visitInvoke('scenes:getAll', { view: 'graph' })).data
    expect(scenes.length).toBe(1)
    const saved = await visitInvoke('scenes:save', { id: scenes[0].id, type: 'organic' })
    expect(saved.success).toBe(true)
    const set = await visitInvoke('settings:set', { key: 'graph_nodeSize', value: '12' })
    expect(set.success).toBe(true)
    expect((await visitInvoke('settings:getAll')).data.graph_nodeSize).toBe('12')
    // A new visit starts from the owner's tree again.
    await beginVisit(fileOf('uchiha'))
    expect((await visitInvoke('settings:getAll')).data.graph_nodeSize).toBeUndefined()
  })

  it('carries portraits as the people’s primary images', async () => {
    const bp = byId('tang')
    const idx = bp.people.findIndex((p) => p[0] === 'shimin')
    expect(idx).toBeGreaterThanOrEqual(0)
    const url = 'https://example.test/shimin.webp'
    await beginVisit(fileOf('tang'), { portraits: [[idx, url]] })
    const persons = (await visitInvoke('persons:getAll')).data
    const shimin = persons.find((p) => p.name === bp.people[idx][1])
    expect(shimin.primary_image).toBe(url)
    expect(visitOwnsImage(url)).toBe(true)
    expect(visitOwnsImage('/somewhere/else.webp')).toBe(false)
  })

  it('ends cleanly', async () => {
    await beginVisit(fileOf('uchiha'))
    endVisit()
    expect(visitActive()).toBe(false)
    expect((await visitInvoke('persons:getAll')).success).toBe(false)
  })
})
