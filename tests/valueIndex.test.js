import { describe, it, expect } from 'vitest'
import { createInitialDB, channelHandlers } from '../src/shared/dbCore'
import {
  buildValueIndex,
  upsertValue,
  removeValue,
  recomputeSnapshots,
  adoptLegacyPersonData
} from '../src/shared/fields'

// Deterministic env so two runs of the same writes produce identical DBs.
function makeEnv() {
  let n = 0
  return {
    uuid: () => `id-${++n}`,
    nowStr: () => '2026-01-01 00:00:00',
    storeImageFile: (p) => p,
    removeImageFile: () => {}
  }
}
const seeded = () => {
  const env = makeEnv()
  return { db: createInitialDB(env), env }
}

describe('ValueIndex (batch trait writes)', () => {
  it('upsert / remove / recompute give the same DB with and without an index', () => {
    const a = seeded()
    const b = seeded()
    expect(JSON.stringify(a.db)).toBe(JSON.stringify(b.db))
    const pid = Object.keys(a.db.persons)[0]
    const defs = Object.values(a.db.field_defs).filter(
      (d) => d.project_id === a.db.persons[pid].project_id
    )
    const nameDef = defs.find((d) => d.slot === 'name')
    const occ = defs.find((d) => d.sys === 'occupation')
    const run = ({ db, env }, index) => {
      upsertValue(db, env, pid, nameDef.id, { value: 'Ada Lovelace' }, index)
      upsertValue(db, env, pid, occ.id, { value: 'Analyst', display_in_graph: true }, index)
      removeValue(db, pid, occ.id, index)
      upsertValue(db, env, pid, occ.id, { value: 'Poet' }, index)
      adoptLegacyPersonData(db, env, db.persons[pid], { gender: 'other', bio: '' }, index)
      recomputeSnapshots(db, [pid], index)
    }
    run(a)
    run(b, buildValueIndex(b.db))
    expect(JSON.stringify(b.db)).toBe(JSON.stringify(a.db))
    expect(a.db.persons[pid].name).toBe('Ada Lovelace')
    expect(a.db.persons[pid].occupation).toBe('Poet')
  })

  it('removes every duplicate row and upserts the current one, like the scans', () => {
    const { db, env } = seeded()
    const pid = Object.keys(db.persons)[0]
    const def = Object.values(db.field_defs).find(
      (d) => d.project_id === db.persons[pid].project_id && d.sys === 'location'
    )
    db.field_values.dupA = {
      ...Object.values(db.field_values)[0],
      id: 'dupA',
      person_id: pid,
      field_id: def.id,
      value: 'A'
    }
    db.field_values.dupB = { ...db.field_values.dupA, id: 'dupB', value: 'B' }
    const first = Object.values(db.field_values).find(
      (v) => v.person_id === pid && v.field_id === def.id
    )
    const index = buildValueIndex(db)
    // the snapshot and the upsert both use the CURRENT row (timeframes.ts:
    // equal rows → the later one), so a write edits what the snapshot shows
    recomputeSnapshots(db, [pid], index)
    expect(db.persons[pid].location).toBe('B')
    const row = upsertValue(db, env, pid, def.id, { value: 'C' }, index)
    expect(row.id).toBe('dupB')
    expect(first.id).not.toBe('dupB')
    expect(removeValue(db, pid, def.id, index)).toBe(true)
    expect(db.field_values.dupA).toBeUndefined()
    expect(db.field_values.dupB).toBeUndefined()
    expect(removeValue(db, pid, def.id, index)).toBe(false)
  })

  it('imports a large legacy project file in linear time', () => {
    const { db, env } = seeded()
    const persons = []
    for (let i = 0; i < 1500; i++) {
      persons.push({
        id: 'p' + i,
        name: 'Person ' + i,
        gender: i % 2 ? 'female' : 'male',
        birth: {
          year: 1800 + (i % 200),
          month: null,
          day: null,
          precision: 'year',
          calendar: 'gregorian'
        },
        occupation: 'Smith',
        location: 'Oslo',
        bio: 'x'
      })
    }
    const file = {
      format: 'familytree-project',
      version: 1,
      project: { name: 'Big' },
      rows: { persons }
    }
    const t0 = Date.now()
    const project = channelHandlers['projects:import'](db, { file }, env, undefined)
    const ms = Date.now() - t0
    const vals = Object.values(db.field_values).filter(
      (v) => db.persons[v.person_id]?.project_id === project.id
    )
    expect(vals.length).toBe(1500 * 6) // name, gender, birth, occupation, location, bio
    expect(ms).toBeLessThan(3000) // was ~10 s before the index
  })
})
