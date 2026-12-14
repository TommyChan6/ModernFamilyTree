import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, createInitialDB } from '../src/shared/dbCore'
import {
  canNest,
  cleanFolderColor,
  cleanFolderName,
  depthOf,
  FOLDER_DEPTH_MAX,
  placeFolder,
  repairFolders,
  treeOrder
} from '../src/shared/folders'
import {
  buildRosterRows,
  folderDropPlan,
  folderDropZone,
  graphHiddenIds,
  peopleToFile,
  personDropFolder,
  UNFILED_KEY
} from '../src/renderer/src/components/roster/rosterTree'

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
const folders = () => invoke(db, 'folders:getAll')
const byName = (name) => folders().find((f) => f.name === name)
const make = (name, extra = {}) => invoke(db, 'folders:create', { name, ...extra }).id

/** A bare folder row for the pure helpers. */
const row = (id, parent_id = null, sort = 0, person_ids = []) => ({
  id,
  project_id: 'p',
  name: id,
  parent_id,
  color: '',
  sort,
  person_ids,
  created_at: '2026-01-01 00:00:00',
  updated_at: '2026-01-01 00:00:00'
})

describe('folder rules (pure)', () => {
  it('cleans names and colours', () => {
    expect(cleanFolderName('  House   Stark \n')).toBe('House Stark')
    expect(cleanFolderName('x'.repeat(200))).toHaveLength(60)
    expect(cleanFolderName(42)).toBe('')
    expect(cleanFolderColor('#ABCDEF')).toBe('#abcdef')
    expect(cleanFolderColor('red')).toBe('')
  })

  it('refuses to nest a folder in itself, its subtree, or too deep', () => {
    const list = [row('a'), row('b', 'a'), row('c', 'b'), row('d')]
    expect(canNest(list, 'a', 'c')).toBe(false)
    expect(canNest(list, 'a', 'a')).toBe(false)
    expect(canNest(list, 'd', 'c')).toBe(true)
    expect(canNest(list, 'c', null)).toBe(true)
    // A chain FOLDER_DEPTH_MAX deep can't take one more level.
    const chain = [row('l0')]
    for (let i = 1; i < FOLDER_DEPTH_MAX; i++) chain.push(row('l' + i, 'l' + (i - 1)))
    chain.push(row('x'))
    expect(depthOf(chain, 'l' + (FOLDER_DEPTH_MAX - 1))).toBe(FOLDER_DEPTH_MAX)
    expect(canNest(chain, 'x', 'l' + (FOLDER_DEPTH_MAX - 1))).toBe(false)
    expect(canNest(chain, 'x', 'l' + (FOLDER_DEPTH_MAX - 2))).toBe(true)
  })

  it('places folders and keeps sibling order dense', () => {
    const list = [row('a', null, 0), row('b', null, 1), row('c', null, 2)]
    placeFolder(list, 'c', null, 'a')
    expect(treeOrder(list).map((f) => f.id)).toEqual(['c', 'a', 'b'])
    expect(list.map((f) => f.sort)).toEqual([1, 2, 0])
    placeFolder(list, 'a', 'b')
    expect(treeOrder(list).map((f) => f.id)).toEqual(['c', 'b', 'a'])
    expect(list.find((f) => f.id === 'a').parent_id).toBe('b')
    expect(() => placeFolder(list, 'b', 'a')).toThrow()
  })

  it('repairs a broken folder set: cycles, dangling parents, doubles, ghosts', () => {
    const list = [
      row('a', 'b', 0, ['p1', 'p2']),
      row('b', 'a', 0, ['p2', 'ghost']),
      row('c', 'nowhere', 5, ['p3', 'p3']),
      { ...row('d'), name: '   ', color: 'blue' }
    ]
    repairFolders(list, (id) => id !== 'ghost')
    for (const f of list) {
      // every folder reaches the top
      const seen = new Set()
      let cur = f
      while (cur && cur.parent_id) {
        expect(seen.has(cur.id)).toBe(false)
        seen.add(cur.id)
        cur = list.find((x) => x.id === cur.parent_id)
      }
    }
    expect(list.find((f) => f.id === 'c').parent_id).toBeNull()
    const all = list.flatMap((f) => f.person_ids)
    expect(all.sort()).toEqual(['p1', 'p2', 'p3'])
    expect(list.find((f) => f.id === 'd')).toMatchObject({ name: 'Folder', color: '' })
  })
})

describe('folders channels', () => {
  it('creates folders (optionally filing people in the same step)', () => {
    const [a, b] = people()
    const res = invoke(db, 'folders:create', {
      name: '  Nobles ',
      color: '#F06292',
      person_ids: [a.id, b.id, a.id, 'ghost']
    })
    const f = res.folders.find((x) => x.id === res.id)
    expect(f).toMatchObject({ name: 'Nobles', color: '#f06292', parent_id: null, sort: 0 })
    expect(f.person_ids).toEqual([a.id, b.id])
    expect(make('')).toBeTruthy()
    expect(folders().map((x) => x.name)).toContain('New folder')
  })

  it('files each person in ONE folder', () => {
    const [a, b] = people()
    const x = make('X', { person_ids: [a.id, b.id] })
    const y = make('Y')
    invoke(db, 'folders:assign', { person_ids: [a.id], folder_id: y })
    expect(db.folders[x].person_ids).toEqual([b.id])
    expect(db.folders[y].person_ids).toEqual([a.id])
    invoke(db, 'folders:assign', { person_ids: [a.id, b.id], folder_id: null })
    expect(db.folders[x].person_ids).toEqual([])
    expect(db.folders[y].person_ids).toEqual([])
  })

  it('nests, reorders and refuses cycles', () => {
    const a = make('A')
    const b = make('B')
    const c = make('C', { parent_id: a })
    expect(db.folders[c].parent_id).toBe(a)
    invoke(db, 'folders:move', { id: b, parent_id: null, before_id: a })
    expect(treeOrder(folders()).map((f) => f.name)).toEqual(['B', 'A', 'C'])
    expect(() => invoke(db, 'folders:move', { id: a, parent_id: c })).toThrow(/itself/)
    invoke(db, 'folders:move', { id: a, parent_id: b })
    expect(depthOf(folders(), c)).toBe(3)
  })

  it('deleting a folder moves its people and subfolders up — no one is deleted', () => {
    const [a, b, c] = people()
    const top = make('Top', { person_ids: [a.id] })
    const mid = make('Mid', { parent_id: top, person_ids: [b.id] })
    const low = make('Low', { parent_id: mid, person_ids: [c.id] })
    const n = people().length
    invoke(db, 'folders:delete', { id: mid })
    expect(db.folders[mid]).toBeUndefined()
    expect(db.folders[low].parent_id).toBe(top)
    expect(db.folders[top].person_ids).toEqual([a.id, b.id])
    invoke(db, 'folders:delete', { id: top })
    expect(db.folders[low].parent_id).toBeNull()
    expect(people()).toHaveLength(n)
  })

  it('every write is one undo step', () => {
    const [a] = people()
    const f = make('Undoable')
    invoke(db, 'folders:assign', { person_ids: [a.id], folder_id: f })
    invoke(db, 'history:undo')
    expect(db.folders[f].person_ids).toEqual([])
    invoke(db, 'history:undo')
    expect(db.folders[f]).toBeUndefined()
    invoke(db, 'history:redo')
    invoke(db, 'history:redo')
    expect(db.folders[f].person_ids).toEqual([a.id])
  })

  it('a deleted person leaves their folder — undo files them back', () => {
    const [a, b] = people()
    const f = make('F', { person_ids: [a.id, b.id] })
    invoke(db, 'persons:delete', { id: a.id })
    expect(db.folders[f].person_ids).toEqual([b.id])
    invoke(db, 'history:undo')
    expect(db.folders[f].person_ids).toEqual([a.id, b.id])
  })

  it('persons:create can file the new person in a folder', () => {
    const f = make('Newcomers')
    const p = invoke(db, 'persons:create', { name: 'Ada', folder_id: f })
    expect(db.folders[f].person_ids).toEqual([p.id])
    // …as one undo step with the create itself.
    invoke(db, 'history:undo')
    expect(db.persons[p.id]).toBeUndefined()
    expect(db.folders[f].person_ids).toEqual([])
  })

  it('is scoped to the active project', () => {
    const f = make('Mine')
    const other = invoke(db, 'projects:create', { name: 'Other' })
    invoke(db, 'projects:setActive', { id: other.id })
    expect(folders()).toHaveLength(0)
    expect(() => invoke(db, 'folders:update', { id: f, name: 'Theirs' })).toThrow()
    expect(() => invoke(db, 'folders:create', { name: 'x', parent_id: f })).toThrow()
  })
})

describe('project copies carry folders', () => {
  it('export → import remaps folders, parents and members', () => {
    const [a, b] = people()
    const top = make('Houses', { color: '#6c8ef5' })
    make('Stark', { parent_id: top, person_ids: [a.id] })
    make('Lannister', { parent_id: top, person_ids: [b.id] })
    const file = invoke(db, 'projects:export', { id: db.activeProjectId })
    expect(file.rows.folders).toHaveLength(3)
    const imported = invoke(db, 'projects:import', { file })
    invoke(db, 'projects:setActive', { id: imported.id })
    const list = folders()
    expect(treeOrder(list).map((f) => f.name)).toEqual(['Houses', 'Stark', 'Lannister'])
    const houses = byName('Houses')
    expect(houses.id).not.toBe(top)
    expect(houses.color).toBe('#6c8ef5')
    expect(byName('Stark').parent_id).toBe(houses.id)
    const stark = byName('Stark').person_ids
    expect(stark).toHaveLength(1)
    expect(stark[0]).not.toBe(a.id)
    expect(db.persons[stark[0]].project_id).toBe(imported.id)
  })

  it('imports a hand-edited file without breaking the rules', () => {
    const [a] = people()
    const file = invoke(db, 'projects:export', { id: db.activeProjectId })
    file.rows.folders = [
      { id: 'x', name: 'Loop A', parent_id: 'y', person_ids: [a.id, 'nobody'] },
      { id: 'y', name: 'Loop B', parent_id: 'x', person_ids: [a.id] },
      { name: 'no id' }
    ]
    const imported = invoke(db, 'projects:import', { file })
    invoke(db, 'projects:setActive', { id: imported.id })
    const list = folders()
    expect(list).toHaveLength(2)
    expect(list.some((f) => f.parent_id === null)).toBe(true)
    expect(list.flatMap((f) => f.person_ids)).toHaveLength(1)
  })

  it('duplicating copies folders; deleting a project removes them', () => {
    make('Kept')
    const pid = db.activeProjectId
    const dup = invoke(db, 'projects:duplicate', { id: pid })
    expect(Object.values(db.folders).filter((f) => f.project_id === dup.id)).toHaveLength(1)
    invoke(db, 'projects:delete', { id: pid })
    expect(Object.values(db.folders).filter((f) => f.project_id === pid)).toHaveLength(0)
  })
})

describe('roster rows', () => {
  const P = (id, name = id) => ({ id, name })
  const persons = [P('p1', 'Arya'), P('p2', 'Bran'), P('p3', 'Cersei'), P('p4', 'Davos')]

  it('is the plain list when there are no folders', () => {
    const rows = buildRosterRows({ folders: [], persons, collapsed: new Set() })
    expect(rows.map((r) => r.kind)).toEqual(['person', 'person', 'person', 'person'])
    expect(rows.every((r) => r.depth === 0)).toBe(true)
  })

  it('lists folders (subfolders first, then people) and then Unfiled', () => {
    const list = [
      row('stark', null, 0, ['p1']),
      row('kids', 'stark', 0, ['p2']),
      row('empty', null, 1)
    ]
    const rows = buildRosterRows({ folders: list, persons, collapsed: new Set() })
    expect(rows.map((r) => r.key)).toEqual([
      'f:stark',
      'f:kids',
      'p:p2',
      'p:p1',
      'f:empty',
      'h:empty',
      UNFILED_KEY,
      'p:p3',
      'p:p4'
    ])
    expect(rows[0]).toMatchObject({ count: 2, depth: 0, open: true })
    expect(rows[2]).toMatchObject({ depth: 2, folderId: 'kids' })
    expect(rows.find((r) => r.key === UNFILED_KEY).count).toBe(2)
  })

  it('collapsed folders hide what they hold but still count it', () => {
    const list = [row('stark', null, 0, ['p1']), row('kids', 'stark', 0, ['p2'])]
    const rows = buildRosterRows({
      folders: list,
      persons,
      collapsed: new Set(['stark', UNFILED_KEY])
    })
    expect(rows.map((r) => r.key)).toEqual(['f:stark', UNFILED_KEY])
    expect(rows[0]).toMatchObject({ open: false, count: 2 })
    expect(rows[1]).toMatchObject({ open: false, count: 2 })
  })

  it('searching opens folders with hits; a matching folder shows everything', () => {
    const list = [
      row('stark', null, 0, ['p1', 'p2']),
      row('lannister', null, 1, ['p3']),
      row('empty', null, 2)
    ]
    const q = 'arya'
    const rows = buildRosterRows({
      folders: list,
      persons,
      collapsed: new Set(['stark']),
      match: (p) => p.name.toLowerCase().includes(q),
      matchFolder: (f) => f.name.includes(q)
    })
    expect(rows.map((r) => r.key)).toEqual(['f:stark', 'p:p1'])
    const byFolder = buildRosterRows({
      folders: list,
      persons,
      collapsed: new Set(),
      match: () => false,
      matchFolder: (f) => f.name === 'lannister'
    })
    expect(byFolder.map((r) => r.key)).toEqual(['f:lannister', 'p:p3'])
  })

  it('works out drop targets for people and folders', () => {
    const list = [row('a', null, 0, ['p1']), row('b', null, 1), row('c', 'a', 0)]
    const rows = buildRosterRows({ folders: list, persons, collapsed: new Set() })
    const at = (key) => rows.find((r) => r.key === key)
    expect(personDropFolder(at('f:b'))).toBe('b')
    expect(personDropFolder(at('p:p1'))).toBe('a')
    expect(personDropFolder(at(UNFILED_KEY))).toBeNull()
    expect(peopleToFile(['p1', 'p3'], 'a', new Map([['p1', 'a']]))).toEqual(['p3'])

    expect(folderDropZone(2, 36)).toBe('before')
    expect(folderDropZone(18, 36)).toBe('into')
    expect(folderDropZone(34, 36)).toBe('after')

    expect(folderDropPlan(list, 'b', at('f:a'), 'into')).toEqual({ parentId: 'a', beforeId: null })
    expect(folderDropPlan(list, 'b', at('f:a'), 'before')).toEqual({
      parentId: null,
      beforeId: 'a'
    })
    // b already sits right after a: a no-op.
    expect(folderDropPlan(list, 'b', at('f:a'), 'after')).toBeNull()
    // Into its own subtree: refused.
    expect(folderDropPlan(list, 'a', at('f:c'), 'into')).toBeNull()
    // A folder dropped on a person joins that person's folder; on Unfiled, the top level.
    expect(folderDropPlan(list, 'b', at('p:p1'), 'into')).toEqual({ parentId: 'a', beforeId: null })
    expect(folderDropPlan(list, 'c', at(UNFILED_KEY), 'into')).toEqual({
      parentId: null,
      beforeId: null
    })
  })
})

describe('on the graph now', () => {
  const Y = (year) => ({ year, month: null, day: null, precision: 'year', calendar: 'gregorian' })
  const persons = [
    { id: 'old', name: 'Old', birth: Y(1900) },
    { id: 'mid', name: 'Mid', birth: Y(1950) },
    { id: 'kid', name: 'Kid', birth: Y(2000) },
    { id: 'undated', name: 'Undated', birth: null }
  ]

  it('nobody is off the graph while time travel is off', () => {
    expect(graphHiddenIds(persons, Infinity, -Infinity).size).toBe(0)
  })

  it('time travel takes off the unborn and anyone before the window', () => {
    expect([...graphHiddenIds(persons, 1960, -Infinity)]).toEqual(['kid'])
    expect([...graphHiddenIds(persons, 1960, 1920)].sort()).toEqual(['kid', 'old'])
  })

  it('a standing filter drops people but keeps folders as they are', () => {
    const list = [row('fam', null, 0, ['old', 'kid'])]
    const hidden = graphHiddenIds(persons, 1960, -Infinity)
    const rows = buildRosterRows({
      folders: list,
      persons,
      collapsed: new Set(['fam']),
      keep: (p) => !hidden.has(p.id)
    })
    // Still collapsed (a filter isn't a search) and counting only the kept.
    expect(rows.map((r) => r.key)).toEqual(['f:fam', UNFILED_KEY, 'p:mid', 'p:undated'])
    expect(rows[0]).toMatchObject({ open: false, count: 1 })
    // A folder emptied by the filter is not "empty" — no drop hint.
    const onlyHidden = buildRosterRows({
      folders: [row('k', null, 0, ['kid'])],
      persons,
      collapsed: new Set(),
      keep: (p) => !hidden.has(p.id)
    })
    expect(onlyHidden.some((r) => r.kind === 'hint')).toBe(false)
  })
})
