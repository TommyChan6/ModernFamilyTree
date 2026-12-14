import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import os from 'os'
import { randomUUID } from 'crypto'
import { yearDate } from '../src/shared/calendarMath'
import { channelHandlers } from '../src/shared/dbCore'

// Env for exercising the shared channel handlers directly
const handlerEnv = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {}
}

// ── Mock Electron's `app` module before importing db.js ─────────────────────
let tmpDir
vi.mock('electron', () => ({
  app: {
    getPath: (name) => {
      if (name === 'userData') return tmpDir
      return tmpDir
    }
  }
}))

let initDB, getDB
beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-test-'))
  vi.resetModules()
  const mod = await import('../src/main/db.js')
  initDB = mod.initDB
  getDB = mod.getDB
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Database initialization', () => {
  it('creates db directory and JSON file on first run', () => {
    initDB()
    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    expect(fs.existsSync(dbPath)).toBe(true)
    const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    expect(data).toHaveProperty('projects')
    expect(data).toHaveProperty('persons')
    expect(data).toHaveProperty('relationships')
    expect(data).toHaveProperty('tags')
    expect(data).toHaveProperty('entity_tags')
    expect(data).toHaveProperty('scenes')
    expect(data).toHaveProperty('scene_tags')
    expect(data).toHaveProperty('settings')
    expect(data).toHaveProperty('globalSettings')
    expect(data).toHaveProperty('sources') // sources.ts (citations)
    expect(data).toHaveProperty('media') // media.ts (audio / video / PDF attachments)
    expect(data).not.toHaveProperty('factions')
  })

  it('creates a default project on first run', () => {
    initDB()
    const { projects, activeProjectId } = getDB()
    const projectList = Object.values(projects)
    expect(projectList).toHaveLength(1)
    expect(projectList[0].name).toBe('Unnamed Project')
    expect(activeProjectId).toBe(projectList[0].id)
  })

  it('seeds 6 sample persons tagged with the default project', () => {
    initDB()
    const { persons, activeProjectId } = getDB()
    const projectPersons = Object.values(persons).filter((p) => p.project_id === activeProjectId)
    expect(projectPersons).toHaveLength(6)
  })

  it('seeds 8 relationships tagged with the default project', () => {
    initDB()
    const { relationships, activeProjectId } = getDB()
    const projectRels = Object.values(relationships).filter((r) => r.project_id === activeProjectId)
    expect(projectRels).toHaveLength(8)
  })

  it('does not re-seed when database already exists', () => {
    initDB()
    const { persons, activeProjectId } = getDB()
    const ids = Object.values(persons)
      .filter((p) => p.project_id === activeProjectId)
      .map((p) => p.id)
    expect(ids).toHaveLength(6)

    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const db2 = mod2.getDB()
      const ids2 = Object.values(db2.persons)
        .filter((p) => p.project_id === db2.activeProjectId)
        .map((p) => p.id)
      expect(ids2).toHaveLength(6)
      expect(ids2.sort()).toEqual(ids.sort())
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Multi-project support', () => {
  it('can create a second project', () => {
    initDB()
    const { projects, save, nowStr } = getDB()
    const id = 'project-2'
    projects[id] = { id, name: 'Second Project', created_at: nowStr(), updated_at: nowStr() }
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    expect(Object.keys(raw.projects)).toHaveLength(2)
    expect(raw.projects[id].name).toBe('Second Project')
  })

  it('persons are scoped to their project via project_id', () => {
    initDB()
    const { persons, projects, save, nowStr, activeProjectId } = getDB()

    // Create second project
    const project2Id = 'project-second'
    projects[project2Id] = {
      id: project2Id,
      name: 'Other Family',
      created_at: nowStr(),
      updated_at: nowStr()
    }

    // Add person to second project
    persons['p-other'] = {
      id: 'p-other',
      project_id: project2Id,
      name: 'Other Person',
      birth: yearDate(2000),
      death: null,
      gender: 'female',
      bio: '',
      occupation: '',
      location: '',
      created_at: nowStr(),
      updated_at: nowStr()
    }
    save()

    // Filter by project
    const p1Persons = Object.values(persons).filter((p) => p.project_id === activeProjectId)
    const p2Persons = Object.values(persons).filter((p) => p.project_id === project2Id)
    expect(p1Persons).toHaveLength(6) // seed data
    expect(p2Persons).toHaveLength(1)
    expect(p2Persons[0].name).toBe('Other Person')
  })

  it('settings are scoped per project', () => {
    initDB()
    const { settings, activeProjectId, save } = getDB()

    const project2Id = 'project-2'
    settings[`${activeProjectId}:graphState`] = '{"mode":"auto"}'
    settings[`${project2Id}:graphState`] = '{"mode":"generation"}'
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))

    // Each project has separate settings
    expect(raw.settings[`${activeProjectId}:graphState`]).toBe('{"mode":"auto"}')
    expect(raw.settings[`${project2Id}:graphState`]).toBe('{"mode":"generation"}')
  })

  it('global settings are separate from project settings', () => {
    initDB()
    const { globalSettings, save } = getDB()
    globalSettings.theme = 'light'
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    expect(raw.globalSettings.theme).toBe('light')
  })

  it('deleting a project removes its persons and relationships', () => {
    initDB()
    const { projects, persons, relationships, activeProjectId, save, nowStr } = getDB()

    // Create second project with data
    const project2Id = 'project-del'
    projects[project2Id] = {
      id: project2Id,
      name: 'Delete Me',
      created_at: nowStr(),
      updated_at: nowStr()
    }
    persons['dp1'] = {
      id: 'dp1',
      project_id: project2Id,
      name: 'Del Person',
      birth: yearDate(1990),
      death: null,
      gender: 'male',
      bio: '',
      occupation: '',
      location: '',
      created_at: nowStr(),
      updated_at: nowStr()
    }
    relationships['dr1'] = {
      id: 'dr1',
      project_id: project2Id,
      person_a_id: 'dp1',
      person_b_id: 'dp1',
      type: 'spouse',
      status: 'active',
      formed: null,
      created_at: nowStr()
    }
    save()

    expect(Object.values(persons).filter((p) => p.project_id === project2Id)).toHaveLength(1)

    // Delete project
    for (const [pid, p] of Object.entries(persons)) {
      if (p.project_id === project2Id) delete persons[pid]
    }
    for (const [rid, r] of Object.entries(relationships)) {
      if (r.project_id === project2Id) delete relationships[rid]
    }
    delete projects[project2Id]
    save()

    expect(Object.values(persons).filter((p) => p.project_id === project2Id)).toHaveLength(0)
    expect(Object.values(relationships).filter((r) => r.project_id === project2Id)).toHaveLength(0)
    expect(projects[project2Id]).toBeUndefined()
    // Original project untouched
    expect(Object.values(persons).filter((p) => p.project_id === activeProjectId)).toHaveLength(6)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Migration from tree vocabulary to project vocabulary', () => {
  it('migrates an old multi-tree database (trees/tree_id/activeTreeId) in place', () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    const oldDb = {
      trees: {
        t1: { id: 't1', name: 'Old Tree', created_at: '2024-01-01', updated_at: '2024-01-01' },
        t2: { id: 't2', name: 'Other Tree', created_at: '2024-01-02', updated_at: '2024-01-02' }
      },
      activeTreeId: 't2',
      persons: {
        p1: {
          id: 'p1',
          tree_id: 't1',
          name: 'Old Person',
          birth_year: 1980,
          death_year: null,
          gender: 'male',
          bio: '',
          occupation: '',
          location: '',
          created_at: '2024-01-01',
          updated_at: '2024-01-01'
        }
      },
      relationships: {
        r1: {
          id: 'r1',
          tree_id: 't1',
          person_a_id: 'p1',
          person_b_id: 'p1',
          type: 'spouse',
          status: 'active',
          formed_date: null,
          created_at: '2024-01-01'
        }
      },
      factions: {
        f1: {
          id: 'f1',
          tree_id: 't1',
          scenario_id: 's1',
          name: 'F',
          description: '',
          color: '#6c8ef5',
          icon: '⚑',
          member_ids: ['p1'],
          x: 0,
          y: 0,
          visible: true,
          created_at: '2024-01-01',
          updated_at: '2024-01-01'
        }
      },
      scenarios: {
        s1: {
          id: 's1',
          tree_id: 't1',
          name: 'S',
          created_at: '2024-01-01',
          updated_at: '2024-01-01'
        }
      },
      images: {},
      settings: { 't1:graphState': '{"currentMode":"auto"}' },
      globalSettings: { theme: 'dark' }
    }
    fs.writeFileSync(path.join(dbDir, 'familytree.json'), JSON.stringify(oldDb))

    initDB()
    const db = getDB()

    // Renamed collections and pointer
    expect(db.db.trees).toBeUndefined()
    expect(db.db.activeTreeId).toBeUndefined()
    expect(Object.keys(db.projects).sort()).toEqual(['t1', 't2'])
    expect(db.projects.t1.name).toBe('Old Tree')
    expect(db.activeProjectId).toBe('t2')

    // Rows renamed tree_id → project_id
    expect(db.persons.p1.project_id).toBe('t1')
    expect(db.persons.p1.tree_id).toBeUndefined()
    expect(db.relationships.r1.project_id).toBe('t1')

    // The old scenario became a groups scene with the same id
    expect(db.scenes.s1.project_id).toBe('t1')
    expect(db.scenes.s1.view).toBe('groups')
    expect(db.db.scenarios).toBeUndefined()

    // The faction dissolved into a tag + join + placement in that scene
    expect(db.db.factions).toBeUndefined()
    const tag = Object.values(db.tags).find((t) => t.label === 'F')
    expect(tag).toMatchObject({ project_id: 't1' })
    expect(
      Object.values(db.entityTags).some((j) => j.entity_id === 'p1' && j.tag_id === tag.id)
    ).toBe(true)
    expect(
      Object.values(db.sceneTags).some((st) => st.scene_id === 's1' && st.tag_id === tag.id)
    ).toBe(true)

    // Year numbers wrapped as DateValues
    expect(db.persons.p1.birth).toEqual(yearDate(1980))
    expect(db.persons.p1.death).toBeNull()
    expect(db.persons.p1.birth_year).toBeUndefined()
    expect(db.relationships.r1.formed).toBeNull()
    expect(db.relationships.r1.formed_date).toBeUndefined()

    // The graphState blob is converted to graph scenes and retired (this one
    // carried no saved states, so nothing to convert)
    expect(db.settings['t1:graphState']).toBeUndefined()

    // Persisted to disk in the new format
    const raw = JSON.parse(fs.readFileSync(path.join(dbDir, 'familytree.json'), 'utf8'))
    expect(raw.trees).toBeUndefined()
    expect(raw.projects.t1.name).toBe('Old Tree')
    expect(raw.activeProjectId).toBe('t2')
  })

  it('is idempotent — a second init changes nothing', () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        trees: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeTreeId: 't1',
        persons: {},
        relationships: {},
        factions: {},
        scenarios: {},
        images: {},
        settings: {},
        globalSettings: {}
      })
    )

    initDB()
    const first = JSON.parse(fs.readFileSync(path.join(dbDir, 'familytree.json'), 'utf8'))

    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const second = JSON.parse(fs.readFileSync(path.join(dbDir, 'familytree.json'), 'utf8'))
      expect(second).toEqual(first)
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Migration from year numbers to DateValues', () => {
  const writeOldDatesDb = () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {
          p1: {
            id: 'p1',
            project_id: 't1',
            name: 'Dated',
            birth_year: 1950,
            death_year: 2001,
            gender: 'male',
            bio: '',
            occupation: '',
            location: '',
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          },
          p2: {
            id: 'p2',
            project_id: 't1',
            name: 'Undated',
            birth_year: null,
            death_year: null,
            gender: 'female',
            bio: '',
            occupation: '',
            location: '',
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          }
        },
        relationships: {
          r1: {
            id: 'r1',
            project_id: 't1',
            person_a_id: 'p1',
            person_b_id: 'p2',
            type: 'spouse',
            status: 'active',
            formed_date: '1975',
            created_at: '2024-01-01'
          }
        },
        factions: {},
        scenarios: {},
        images: {},
        settings: {},
        globalSettings: {}
      })
    )
  }

  it('wraps bare year numbers (and numeric strings) as year-precision DateValues', () => {
    writeOldDatesDb()
    initDB()
    const { persons, relationships } = getDB()

    expect(persons.p1.birth).toEqual({
      year: 1950,
      month: null,
      day: null,
      precision: 'year',
      calendar: 'gregorian'
    })
    expect(persons.p1.death.year).toBe(2001)
    expect(persons.p1.birth_year).toBeUndefined()
    expect(persons.p1.death_year).toBeUndefined()

    // null stays null
    expect(persons.p2.birth).toBeNull()
    expect(persons.p2.death).toBeNull()

    // string year on a relationship becomes a numeric DateValue year
    expect(relationships.r1.formed.year).toBe(1975)
    expect(relationships.r1.formed_date).toBeUndefined()
  })

  it('round-trips: migrated DateValues persist to disk and reload unchanged', () => {
    writeOldDatesDb()
    initDB()
    const first = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
    expect(first.persons.p1.birth.year).toBe(1950)

    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const second = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
      expect(second).toEqual(first) // second init is a no-op
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Migration from single-container to multi-project', () => {
  it('migrates an old single-tree database on init', () => {
    // Create an old-format database (no container at all, no tree_id on persons)
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    const oldDb = {
      persons: {
        p1: {
          id: 'p1',
          name: 'Old Person',
          birth_year: 1980,
          death_year: null,
          gender: 'male',
          bio: '',
          occupation: '',
          location: '',
          created_at: '2024-01-01',
          updated_at: '2024-01-01'
        }
      },
      relationships: {
        r1: {
          id: 'r1',
          person_a_id: 'p1',
          person_b_id: 'p1',
          type: 'spouse',
          created_at: '2024-01-01'
        }
      },
      images: {},
      settings: { theme: 'dark', graphState: '{"mode":"auto"}' }
    }
    fs.writeFileSync(path.join(dbDir, 'familytree.json'), JSON.stringify(oldDb))

    initDB()
    const db = getDB()

    // Should have created a project
    const projectList = Object.values(db.projects)
    expect(projectList).toHaveLength(1)
    expect(projectList[0].name).toBe('Unnamed Project')
    expect(db.activeProjectId).toBe(projectList[0].id)

    // Person should have project_id
    expect(db.persons['p1'].project_id).toBe(projectList[0].id)
    expect(db.relationships['r1'].project_id).toBe(projectList[0].id)

    // Year numbers wrapped as DateValues
    expect(db.persons['p1'].birth).toEqual(yearDate(1980))
    expect(db.persons['p1'].birth_year).toBeUndefined()

    // Theme should be in globalSettings
    expect(db.globalSettings.theme).toBe('dark')

    // Project-scoped settings should be prefixed
    const projectId = projectList[0].id
    expect(db.settings[`${projectId}:graphState`]).toBe('{"mode":"auto"}')
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Person CRUD', () => {
  it('creates a person with project_id and persists to disk', () => {
    initDB()
    const { persons, activeProjectId, save, nowStr } = getDB()
    const id = 'test-person-1'
    persons[id] = {
      id,
      project_id: activeProjectId,
      name: 'Test Person',
      birth: yearDate(1990),
      death: null,
      gender: 'male',
      bio: 'A test person',
      occupation: 'Tester',
      location: 'Test City',
      created_at: nowStr(),
      updated_at: nowStr()
    }
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    expect(raw.persons[id]).toBeDefined()
    expect(raw.persons[id].name).toBe('Test Person')
    expect(raw.persons[id].project_id).toBe(activeProjectId)
  })

  it('deletes a person and cascades relationships', () => {
    initDB()
    const { persons, relationships, activeProjectId, save } = getDB()
    const personIds = Object.values(persons)
      .filter((p) => p.project_id === activeProjectId)
      .map((p) => p.id)
    const targetId = personIds[2]

    const relsBefore = Object.values(relationships).filter(
      (r) => r.person_a_id === targetId || r.person_b_id === targetId
    )
    expect(relsBefore.length).toBeGreaterThan(0)

    for (const [rid, rel] of Object.entries(relationships)) {
      if (rel.person_a_id === targetId || rel.person_b_id === targetId) delete relationships[rid]
    }
    delete persons[targetId]
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    expect(raw.persons[targetId]).toBeUndefined()
    const relsAfter = Object.values(raw.relationships).filter(
      (r) => r.person_a_id === targetId || r.person_b_id === targetId
    )
    expect(relsAfter).toHaveLength(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Graph state persistence (per-project)', () => {
  it('saves and restores graph state scoped to project', () => {
    initDB()
    const { persons, settings, activeProjectId, save } = getDB()
    const personIds = Object.values(persons)
      .filter((p) => p.project_id === activeProjectId)
      .map((p) => p.id)

    const graphState = {
      currentMode: 'generation',
      activeEmphasis: 'paternal',
      modeEmphasis: { custom: 'default', auto: 'default', age: 'default', generation: 'paternal' },
      modeStateNames: {
        custom: ['State 1'],
        auto: ['State 1'],
        age: ['State 1'],
        generation: ['State 1', 'State 2']
      },
      modeActiveStateIdx: { custom: 0, auto: 0, age: 0, generation: 0 },
      modeStateSnapshots: {
        custom: [Object.fromEntries(personIds.map((id, i) => [id, { x: 100 + i * 50, y: 200 }]))],
        auto: [Object.fromEntries(personIds.map((id, i) => [id, { x: 150 + i * 40, y: 300 }]))],
        age: [
          Object.fromEntries(personIds.map((id, i) => [id, { x: 120 + i * 60, y: 100 + i * 80 }]))
        ],
        generation: [
          {
            ...Object.fromEntries(
              personIds.map((id, i) => [
                id,
                { x: 100 + i * 70, y: [100, 100, 250, 250, 400, 400][i] }
              ])
            ),
            _genRowYValues: [100, 250, 400],
            _genRowSpacing: 150
          }
        ]
      },
      genRowSpacing: 150
    }

    // Save scoped to project
    settings[`${activeProjectId}:graphState`] = JSON.stringify(graphState)
    save()

    // Read back
    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    const restored = JSON.parse(raw.settings[`${activeProjectId}:graphState`])

    expect(restored.currentMode).toBe('generation')
    expect(restored.modeStateSnapshots.generation[0]._genRowYValues).toEqual([100, 250, 400])
    expect(restored.modeStateSnapshots.generation[0][personIds[0]]).toEqual({ x: 100, y: 100 })
  })

  it('different projects have independent graph states', () => {
    initDB()
    const { projects, settings, activeProjectId, save, nowStr } = getDB()

    const project2Id = 'project-2-gs'
    projects[project2Id] = {
      id: project2Id,
      name: 'Project 2',
      created_at: nowStr(),
      updated_at: nowStr()
    }

    settings[`${activeProjectId}:graphState`] = JSON.stringify({ currentMode: 'auto' })
    settings[`${project2Id}:graphState`] = JSON.stringify({ currentMode: 'generation' })
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))

    expect(JSON.parse(raw.settings[`${activeProjectId}:graphState`]).currentMode).toBe('auto')
    expect(JSON.parse(raw.settings[`${project2Id}:graphState`]).currentMode).toBe('generation')
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Scenes (groups)', () => {
  it('migrates scenarios into groups scenes with the same ids', () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {},
        relationships: {},
        images: {},
        settings: { 't1:activeScenarioId': 's2' },
        globalSettings: {},
        scenarios: {
          s1: {
            id: 's1',
            project_id: 't1',
            name: 'By family',
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          },
          s2: {
            id: 's2',
            project_id: 't1',
            name: 'Allegiance',
            created_at: '2024-01-02',
            updated_at: '2024-01-02'
          }
        },
        factions: {
          f1: {
            id: 'f1',
            project_id: 't1',
            scenario_id: 's1',
            name: 'F',
            description: '',
            color: '#6c8ef5',
            icon: '⚑',
            member_ids: [],
            x: 5,
            y: 6,
            visible: true,
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          }
        }
      })
    )

    initDB()
    const { db, scenes, sceneTags, tags } = getDB()

    expect(db.scenarios).toBeUndefined()
    expect(Object.keys(scenes).sort()).toEqual(['s1', 's2'])
    expect(scenes.s1).toMatchObject({ view: 'groups', name: 'By family', project_id: 't1' })
    expect(scenes.s2.name).toBe('Allegiance')
    // The faction dissolved into a placement inside the scene that kept the
    // scenario's id
    const tag = Object.values(tags).find((t) => t.label === 'F')
    expect(
      Object.values(sceneTags).some((st) => st.scene_id === 's1' && st.tag_id === tag.id)
    ).toBe(true)

    // Idempotent: a second init changes nothing on disk
    const first = JSON.parse(fs.readFileSync(path.join(dbDir, 'familytree.json'), 'utf8'))
    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const second = JSON.parse(fs.readFileSync(path.join(dbDir, 'familytree.json'), 'utf8'))
      expect(second).toEqual(first)
    })
  })

  it('adopts pre-scenario factions into a default groups scene per project', () => {
    // Database written before scenarios/scenes existed: factions with no scenario_id
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'A', created_at: '2024-01-01', updated_at: '2024-01-01' },
          t2: { id: 't2', name: 'B', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {},
        relationships: {},
        images: {},
        settings: {},
        globalSettings: {},
        factions: {
          f1: {
            id: 'f1',
            project_id: 't1',
            name: 'F1',
            member_ids: [],
            x: 0,
            y: 0,
            visible: true,
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          },
          f2: {
            id: 'f2',
            project_id: 't1',
            name: 'F2',
            member_ids: [],
            x: 0,
            y: 0,
            visible: true,
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          },
          f3: {
            id: 'f3',
            project_id: 't2',
            name: 'F3',
            member_ids: [],
            x: 0,
            y: 0,
            visible: true,
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          }
        }
      })
    )

    initDB()
    const { scenes, tags, sceneTags } = getDB()

    // One default groups scene per project that had factions
    const t1Scenes = Object.values(scenes).filter((s) => s.project_id === 't1')
    const t2Scenes = Object.values(scenes).filter((s) => s.project_id === 't2')
    expect(t1Scenes).toHaveLength(1)
    expect(t2Scenes).toHaveLength(1)
    expect(t1Scenes[0].name).toBe('Scenario 1')
    expect(t1Scenes[0].view).toBe('groups')

    // The adopted factions dissolved into tags placed in their project's scene
    const placedIn = (sceneId) =>
      Object.values(sceneTags)
        .filter((st) => st.scene_id === sceneId)
        .map((st) => Object.values(tags).find((t) => t.id === st.tag_id).label)
        .sort()
    expect(placedIn(t1Scenes[0].id)).toEqual(['F1', 'F2'])
    expect(placedIn(t2Scenes[0].id)).toEqual(['F3'])

    // Idempotent: a second init changes nothing on disk
    const first = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const second = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
      expect(second).toEqual(first)
    })
  })

  it('scenes:duplicate deep-copies config/positions and only that scene’s placements', () => {
    initDB()
    const { db } = getDB()
    const a = channelHandlers['scenes:create'](
      db,
      {
        view: 'groups',
        name: 'A',
        config: { zoom: 2 },
        positions: { p1: { x: 1, y: 2 } }
      },
      handlerEnv
    )
    const other = channelHandlers['scenes:create'](db, { view: 'groups', name: 'X' }, handlerEnv)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    channelHandlers['scene_tags:add'](
      db,
      { scene_id: a.id, tag_id: tag.id, x: 7, y: 8, visible: false },
      handlerEnv
    )
    channelHandlers['scene_tags:add'](db, { scene_id: other.id, tag_id: tag.id }, handlerEnv)

    const b = channelHandlers['scenes:duplicate'](db, { id: a.id }, handlerEnv)
    expect(b.scene.name).toBe('A copy')
    expect(b.scene.view).toBe('groups')
    expect(b.scene.config).toEqual({ zoom: 2 })
    expect(b.scene.positions).toEqual({ p1: { x: 1, y: 2 } })
    // Deep copies — mutating the duplicate must not touch the source
    b.scene.positions.p1.x = 99
    expect(db.scenes[a.id].positions.p1.x).toBe(1)

    expect(b.scene_tags).toHaveLength(1)
    expect(b.scene_tags[0]).toMatchObject({
      scene_id: b.scene.id,
      tag_id: tag.id,
      x: 7,
      y: 8,
      visible: false
    })
    expect(Object.keys(db.scene_tags)).toHaveLength(3)
    expect(Object.keys(db.tags)).toHaveLength(1) // no tag copies — identity is shared
  })

  it('scenes:save persists type/config/positions and survives reload', () => {
    initDB()
    const { db, save } = getDB()
    const scene = channelHandlers['scenes:create'](db, { view: 'graph', name: 'G' }, handlerEnv)
    channelHandlers['scenes:save'](
      db,
      {
        id: scene.id,
        type: 'generations',
        config: { genRowSpacing: 150 },
        positions: { p1: { x: 10, y: 20 } }
      },
      handlerEnv
    )
    save()

    const raw = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
    expect(raw.scenes[scene.id]).toMatchObject({
      type: 'generations',
      config: { genRowSpacing: 150 },
      positions: { p1: { x: 10, y: 20 } },
      name: 'G'
    })
  })

  it('a graph scene holds a per-type layouts map (one scene = all types)', () => {
    initDB()
    const { db } = getDB()
    // Fresh graph scenes are born with an (empty) layouts map.
    const scene = channelHandlers['scenes:create'](db, { view: 'graph', name: 'G' }, handlerEnv)
    expect(scene.layouts).toEqual({})

    const layouts = {
      free: { positions: { p1: { x: 1, y: 1 } }, config: {} },
      birth: { positions: { p1: { x: 5, y: 90 } }, config: {} }
    }
    channelHandlers['scenes:save'](db, { id: scene.id, type: 'birth', layouts }, handlerEnv)
    expect(db.scenes[scene.id].layouts).toEqual(layouts)

    // Duplicating deep-copies the whole layouts map.
    const dup = channelHandlers['scenes:duplicate'](db, { id: scene.id }, handlerEnv)
    expect(dup.scene.layouts).toEqual(layouts)
    dup.scene.layouts.free.positions.p1.x = 99
    expect(db.scenes[scene.id].layouts.free.positions.p1.x).toBe(1)
  })
})

describe('Migration: flat graph scene → per-type layouts', () => {
  it('wraps a legacy flat graph scene into layouts[type] and is idempotent', () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {},
        relationships: {},
        tags: {},
        entity_tags: {},
        scenes: {
          s1: {
            id: 's1',
            project_id: 't1',
            view: 'graph',
            name: 'Flat',
            type: 'birth',
            config: { emphasis: 'maternal' },
            positions: { p1: { x: 3, y: 7 } },
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          }
        },
        scene_tags: {},
        images: {},
        settings: {},
        globalSettings: {}
      })
    )
    initDB()
    const { scenes } = getDB()
    expect(scenes.s1.layouts).toEqual({
      birth: { positions: { p1: { x: 3, y: 7 } }, config: { emphasis: 'maternal' } }
    })

    const before = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const after = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
      expect(after.scenes.s1.layouts).toEqual(before.scenes.s1.layouts)
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Tags & the entity_tags join', () => {
  it('adds empty tags/entity_tags tables when loading an older database', () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {},
        relationships: {},
        factions: {},
        scenarios: {},
        images: {},
        settings: {},
        globalSettings: {}
      })
    )

    initDB()
    const { tags, entityTags } = getDB()
    expect(tags).toEqual({})
    expect(entityTags).toEqual({})
  })

  it('creates a tag scoped to the active project and persists it', () => {
    initDB()
    const { db, save, activeProjectId } = getDB()
    const tag = channelHandlers['tags:create'](
      db,
      { label: 'House Anderson', color: '#f5a623', icon: '🏰', type: 'family' },
      handlerEnv
    )
    save()

    const raw = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
    expect(raw.tags[tag.id].label).toBe('House Anderson')
    expect(raw.tags[tag.id].project_id).toBe(activeProjectId)
    expect(raw.tags[tag.id].source).toBe('manual')
    expect(raw.tags[tag.id].color).toBe('#f5a623')
  })

  it('joins an entity to a tag exactly once (duplicate add returns the same row)', () => {
    initDB()
    const { db } = getDB()
    const personId = Object.keys(db.persons)[0]
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)

    const row1 = channelHandlers['entity_tags:add'](
      db,
      { entity_id: personId, tag_id: tag.id },
      handlerEnv
    )
    const row2 = channelHandlers['entity_tags:add'](
      db,
      { entity_id: personId, tag_id: tag.id },
      handlerEnv
    )
    expect(row2.id).toBe(row1.id)
    expect(Object.keys(db.entity_tags)).toHaveLength(1)

    const rows = channelHandlers['entity_tags:getAll'](db)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ entity_id: personId, tag_id: tag.id })
  })

  it('persons:create with tag_ids tags the newcomer in the same undo step', () => {
    initDB()
    const { db } = getDB()
    const tag = channelHandlers['tags:create'](db, { label: 'Chicago' }, handlerEnv)
    db.tags.foreign = { ...tag, id: 'foreign', project_id: 'another-project' }
    const before = Object.keys(db.entity_tags).length

    const person = channelHandlers['persons:create'](
      db,
      { name: 'Nora', tag_ids: [tag.id, tag.id, 'missing', 'foreign'] },
      handlerEnv
    )
    expect(person.entity_tags).toHaveLength(1)
    expect(person.entity_tags[0]).toMatchObject({ entity_id: person.id, tag_id: tag.id })
    const rows = Object.values(db.entity_tags).filter((r) => r.entity_id === person.id)
    expect(rows.map((r) => r.tag_id)).toEqual([tag.id])
    expect(Object.keys(db.entity_tags)).toHaveLength(before + 1)

    channelHandlers['history:undo'](db, {}, handlerEnv)
    expect(db.persons[person.id]).toBeUndefined()
    expect(Object.values(db.entity_tags).some((r) => r.entity_id === person.id)).toBe(false)
    expect(Object.keys(db.entity_tags)).toHaveLength(before)

    // Without tag_ids the reply keeps its old shape.
    const plain = channelHandlers['persons:create'](db, { name: 'Plain' }, handlerEnv)
    expect(plain.entity_tags).toBeUndefined()
  })

  it('entity_tags:remove deletes the pair and leaves other joins alone', () => {
    initDB()
    const { db } = getDB()
    const [p1, p2] = Object.keys(db.persons)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p1, tag_id: tag.id }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p2, tag_id: tag.id }, handlerEnv)

    channelHandlers['entity_tags:remove'](db, { entity_id: p1, tag_id: tag.id })
    const rows = Object.values(db.entity_tags)
    expect(rows).toHaveLength(1)
    expect(rows[0].entity_id).toBe(p2)
  })

  it('deleting a person cascades its join rows; the tag and other members stay', () => {
    initDB()
    const { db } = getDB()
    const [p1, p2] = Object.keys(db.persons)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p1, tag_id: tag.id }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p2, tag_id: tag.id }, handlerEnv)

    channelHandlers['persons:delete'](db, { id: p1 }, handlerEnv)

    expect(db.persons[p1]).toBeUndefined()
    expect(db.tags[tag.id]).toBeDefined()
    const rows = Object.values(db.entity_tags)
    expect(rows).toHaveLength(1)
    expect(rows[0].entity_id).toBe(p2)
  })

  it('deleting a tag cascades its join rows; people are untouched', () => {
    initDB()
    const { db } = getDB()
    const personCount = Object.keys(db.persons).length
    const [p1, p2] = Object.keys(db.persons)
    const keep = channelHandlers['tags:create'](db, { label: 'Keep' }, handlerEnv)
    const drop = channelHandlers['tags:create'](db, { label: 'Drop' }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p1, tag_id: keep.id }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p1, tag_id: drop.id }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p2, tag_id: drop.id }, handlerEnv)

    channelHandlers['tags:delete'](db, { id: drop.id })

    expect(db.tags[drop.id]).toBeUndefined()
    expect(db.tags[keep.id]).toBeDefined()
    const rows = Object.values(db.entity_tags)
    expect(rows).toHaveLength(1)
    expect(rows[0].tag_id).toBe(keep.id)
    expect(Object.keys(db.persons)).toHaveLength(personCount)
  })

  it('deleting a project removes its tags and their join rows', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const personId = Object.keys(db.persons)[0]
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: personId, tag_id: tag.id }, handlerEnv)

    // A second project must survive the delete
    const other = channelHandlers['projects:create'](db, { name: 'Other' }, handlerEnv)
    channelHandlers['projects:delete'](db, { id: activeProjectId }, handlerEnv)

    expect(db.projects[other.id]).toBeDefined()
    expect(Object.keys(db.tags)).toHaveLength(0)
    expect(Object.keys(db.entity_tags)).toHaveLength(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Migration: factions → tags + entity_tags + scene_tags', () => {
  const faction = (id, sceneId, name, members, extra = {}) => ({
    id,
    project_id: 't1',
    scenario_id: sceneId,
    name,
    description: '',
    color: '#f5a623',
    icon: '🏰',
    member_ids: members,
    x: 10,
    y: 20,
    visible: true,
    created_at: `2024-01-0${id.slice(-1)}`,
    updated_at: '2024-01-01',
    ...extra
  })

  const writeOldFactionsDb = () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {
          p1: { id: 'p1', project_id: 't1', name: 'P1', gender: 'male', created_at: '2024-01-01' },
          p2: {
            id: 'p2',
            project_id: 't1',
            name: 'P2',
            gender: 'female',
            created_at: '2024-01-01'
          }
        },
        relationships: {},
        images: {},
        settings: {},
        globalSettings: {},
        scenarios: {
          s1: {
            id: 's1',
            project_id: 't1',
            name: 'By family',
            created_at: '2024-01-01',
            updated_at: '2024-01-01'
          },
          s2: {
            id: 's2',
            project_id: 't1',
            name: 'Allegiance',
            created_at: '2024-01-02',
            updated_at: '2024-01-02'
          }
        },
        factions: {
          // "Starks" exists in BOTH scenarios with overlapping members —
          // must collapse to ONE tag, one join row per person, two placements
          f1: faction('f1', 's1', 'Starks', ['p1', 'p2'], { x: 100, y: 110 }),
          f2: faction('f2', 's2', 'starks ', ['p1'], { x: 300, y: 310, visible: false }),
          f3: faction('f3', 's2', 'Lannisters', ['p2'], { color: '#6c8ef5', icon: '🦁' })
        }
      })
    )
  }

  it('collapses same-named factions to one tag; joins dedupe; placements copy x/y/visible', () => {
    writeOldFactionsDb()
    initDB()
    const { db } = getDB()

    // Tags: one per distinct name (2), colour/icon from the first occurrence
    const tagList = Object.values(db.tags)
    expect(tagList).toHaveLength(2)
    const starks = tagList.find((t) => t.label === 'Starks')
    const lannisters = tagList.find((t) => t.label === 'Lannisters')
    expect(starks).toMatchObject({ color: '#f5a623', icon: '🏰', source: 'manual' })
    expect(lannisters).toMatchObject({ color: '#6c8ef5', icon: '🦁' })

    // Join rows: distinct person↔tag pairs only (p1+p2→Starks, p2→Lannisters)
    const joins = Object.values(db.entity_tags)
    expect(joins).toHaveLength(3)
    const pairs = joins.map((j) => `${j.entity_id}~${db.tags[j.tag_id].label}`).sort()
    expect(pairs).toEqual(['p1~Starks', 'p2~Lannisters', 'p2~Starks'])

    // Placements: one per faction (3), carrying that faction's x/y/visible
    const placements = Object.values(db.scene_tags)
    expect(placements).toHaveLength(3)
    const starksS1 = placements.find((r) => r.scene_id === 's1' && r.tag_id === starks.id)
    const starksS2 = placements.find((r) => r.scene_id === 's2' && r.tag_id === starks.id)
    expect(starksS1).toMatchObject({ x: 100, y: 110, visible: true })
    expect(starksS2).toMatchObject({ x: 300, y: 310, visible: false })

    // The legacy factions collection is gone once converted
    expect(db.factions).toBeUndefined()
  })

  it('re-running the migration is a no-op', () => {
    writeOldFactionsDb()
    initDB()
    const first = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))

    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const second = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
      expect(second).toEqual(first)
    })
  })

  it('skips members that no longer exist and factions whose scene is gone', () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {},
        relationships: {},
        images: {},
        settings: {},
        globalSettings: {},
        scenarios: {},
        factions: {
          f1: faction('f1', 'missing-scene', 'Ghosts', ['gone-person'])
        }
      })
    )

    initDB()
    const { db } = getDB()
    expect(Object.values(db.tags)).toHaveLength(1) // the tag itself is still made
    expect(Object.values(db.entity_tags)).toHaveLength(0)
    expect(Object.values(db.scene_tags)).toHaveLength(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Migration: graphState setting → graph scenes', () => {
  const graphState = {
    currentMode: 'generation',
    activeEmphasis: 'paternal',
    userCurrentYear: 1999,
    modeEmphasis: { custom: 'neutral', auto: 'neutral', age: 'neutral', generation: 'paternal' },
    modeStateNames: {
      custom: ['Reunion'],
      auto: ['State 1'],
      age: ['State 1'],
      generation: ['State 1', 'Pedigree']
    },
    modeActiveStateIdx: { custom: 0, auto: 0, age: 0, generation: 1 },
    modeStateSnapshots: {
      custom: [{ p1: { x: 100, y: 200 }, p2: { x: 150, y: 200 } }],
      auto: [null],
      age: [{ p1: { x: 120, y: 100 }, p2: { x: 180, y: 400 } }],
      generation: [
        { p1: { x: 1, y: 2 }, _genRowYValues: [100, 250], _genRowSpacing: 150 },
        {
          p1: { x: 100, y: 100 },
          p2: { x: 170, y: 250 },
          _genRowYValues: [100, 250, 400],
          _genRowSpacing: 150
        }
      ]
    },
    genRowSpacing: 150
  }

  const writeDbWithGraphState = () => {
    const dbDir = path.join(tmpDir, 'db')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.writeFileSync(
      path.join(dbDir, 'familytree.json'),
      JSON.stringify({
        projects: {
          t1: { id: 't1', name: 'T', created_at: '2024-01-01', updated_at: '2024-01-01' }
        },
        activeProjectId: 't1',
        persons: {},
        relationships: {},
        tags: {},
        entity_tags: {},
        scenes: {},
        scene_tags: {},
        images: {},
        settings: { 't1:graphState': JSON.stringify(graphState) },
        globalSettings: {}
      })
    )
  }

  it('merges the per-mode states by index into unified layout scenes', () => {
    writeDbWithGraphState()
    initDB()
    const { scenes, settings } = getDB()

    const graphScenes = Object.values(scenes).filter((s) => s.view === 'graph')
    // State index 0 (all four modes) + state index 1 (generation only) = 2 scenes,
    // NOT one scene per (mode × index). One scene holds every layout type.
    expect(graphScenes).toHaveLength(2)

    // Index 0 — named from the first mode that had a name ('Reunion'), holding
    // every layout type the old blob had a snapshot for at that index.
    const reunion = graphScenes.find((s) => s.name === 'Reunion')
    expect(reunion.type).toBe('generations') // the previously-active mode
    expect(reunion.layouts.free.positions).toEqual({
      p1: { x: 100, y: 200 },
      p2: { x: 150, y: 200 }
    })
    expect(reunion.layouts.organic.positions).toEqual({}) // null snapshot → empty
    expect(reunion.layouts.birth.positions.p2).toEqual({ x: 180, y: 400 })
    expect(reunion.layouts.generations.positions).toEqual({ p1: { x: 1, y: 2 } })
    expect(reunion.layouts.generations.config).toEqual({
      genRowYValues: [100, 250],
      genRowSpacing: 150,
      emphasis: 'paternal'
    })
    // The active type's arrangement is mirrored into the flat fields
    expect(reunion.positions).toEqual({ p1: { x: 1, y: 2 } })

    // Index 1 — only generation had a state here, so only that layout exists.
    const pedigree = graphScenes.find((s) => s.name === 'Pedigree')
    expect(Object.keys(pedigree.layouts)).toEqual(['generations'])
    expect(pedigree.layouts.generations.positions).toEqual({
      p1: { x: 100, y: 100 },
      p2: { x: 170, y: 250 }
    })

    // The previously-active state index (generation, idx 1) is the active scene
    expect(settings['t1:activeSceneId:graph']).toBe(pedigree.id)
    // The current-year override moved to its own setting
    expect(settings['t1:userCurrentYear']).toBe(1999)
    // Scenes are the source of truth — the old blob is retired
    expect(settings['t1:graphState']).toBeUndefined()
  })

  it('re-running the migration is a no-op', () => {
    writeDbWithGraphState()
    initDB()
    const first = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))

    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const second = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
      expect(second).toEqual(first)
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('scene_tags (tag placements)', () => {
  it('adds a placement that round-trips to disk; duplicate add returns the same row', () => {
    initDB()
    const { db, save } = getDB()
    const scene = channelHandlers['scenes:create'](db, { view: 'groups', name: 'S' }, handlerEnv)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)

    const row1 = channelHandlers['scene_tags:add'](
      db,
      { scene_id: scene.id, tag_id: tag.id, x: 120, y: -40, visible: true },
      handlerEnv
    )
    const row2 = channelHandlers['scene_tags:add'](
      db,
      { scene_id: scene.id, tag_id: tag.id, x: 999, y: 999 },
      handlerEnv
    )
    expect(row2.id).toBe(row1.id)
    expect(Object.keys(db.scene_tags)).toHaveLength(1)
    save()

    const raw = JSON.parse(fs.readFileSync(path.join(tmpDir, 'db', 'familytree.json'), 'utf8'))
    expect(raw.scene_tags[row1.id]).toMatchObject({
      scene_id: scene.id,
      tag_id: tag.id,
      x: 120,
      y: -40,
      visible: true
    })
  })

  it('move / setVisible / remove update the placement', () => {
    initDB()
    const { db } = getDB()
    const scene = channelHandlers['scenes:create'](db, { view: 'groups', name: 'S' }, handlerEnv)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    const row = channelHandlers['scene_tags:add'](
      db,
      { scene_id: scene.id, tag_id: tag.id },
      handlerEnv
    )

    channelHandlers['scene_tags:move'](db, { id: row.id, x: 55, y: 66 }, handlerEnv)
    expect(db.scene_tags[row.id]).toMatchObject({ x: 55, y: 66 })

    channelHandlers['scene_tags:setVisible'](db, { id: row.id, visible: false }, handlerEnv)
    expect(db.scene_tags[row.id].visible).toBe(false)

    channelHandlers['scene_tags:remove'](db, { id: row.id })
    expect(db.scene_tags[row.id]).toBeUndefined()
  })

  it('is cascade-deleted with its scene', () => {
    initDB()
    const { db } = getDB()
    const a = channelHandlers['scenes:create'](db, { view: 'groups', name: 'A' }, handlerEnv)
    const b = channelHandlers['scenes:create'](db, { view: 'groups', name: 'B' }, handlerEnv)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    channelHandlers['scene_tags:add'](db, { scene_id: a.id, tag_id: tag.id }, handlerEnv)
    const keep = channelHandlers['scene_tags:add'](
      db,
      { scene_id: b.id, tag_id: tag.id },
      handlerEnv
    )

    channelHandlers['scenes:delete'](db, { id: a.id })

    expect(Object.values(db.scene_tags)).toHaveLength(1)
    expect(db.scene_tags[keep.id]).toBeDefined()
    expect(db.tags[tag.id]).toBeDefined() // the tag itself survives
  })

  it('is cascade-deleted with its tag', () => {
    initDB()
    const { db } = getDB()
    const scene = channelHandlers['scenes:create'](db, { view: 'groups', name: 'S' }, handlerEnv)
    const drop = channelHandlers['tags:create'](db, { label: 'Drop' }, handlerEnv)
    const keep = channelHandlers['tags:create'](db, { label: 'Keep' }, handlerEnv)
    channelHandlers['scene_tags:add'](db, { scene_id: scene.id, tag_id: drop.id }, handlerEnv)
    const kept = channelHandlers['scene_tags:add'](
      db,
      { scene_id: scene.id, tag_id: keep.id },
      handlerEnv
    )

    channelHandlers['tags:delete'](db, { id: drop.id })

    expect(Object.values(db.scene_tags)).toHaveLength(1)
    expect(db.scene_tags[kept.id]).toBeDefined()
    expect(db.scenes[scene.id]).toBeDefined() // the scene itself survives
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Checkpoint save / revert', () => {
  it('revert restores the checkpointed arrangement (positions, placements, deletions)', () => {
    initDB()
    const { db, save } = getDB()
    const scene = channelHandlers['scenes:create'](
      db,
      { view: 'graph', name: 'G', type: 'free', positions: { p1: { x: 1, y: 2 } } },
      handlerEnv
    )
    const groups = channelHandlers['scenes:create'](db, { view: 'groups', name: 'S' }, handlerEnv)
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    const placement = channelHandlers['scene_tags:add'](
      db,
      { scene_id: groups.id, tag_id: tag.id, x: 10, y: 20 },
      handlerEnv
    )
    channelHandlers['settings:set'](db, { key: 'userCurrentYear', value: 1990 }, handlerEnv)

    channelHandlers['checkpoint:save'](db, undefined, handlerEnv)
    save()

    // Diverge from the checkpoint: move things, delete a scene, add another
    channelHandlers['scenes:save'](
      db,
      { id: scene.id, positions: { p1: { x: 999, y: 999 } } },
      handlerEnv
    )
    channelHandlers['scene_tags:move'](db, { id: placement.id, x: 777, y: 777 }, handlerEnv)
    channelHandlers['scenes:delete'](db, { id: groups.id }, handlerEnv)
    channelHandlers['scenes:create'](db, { view: 'graph', name: 'After' }, handlerEnv)
    channelHandlers['settings:set'](db, { key: 'userCurrentYear', value: 2020 }, handlerEnv)

    const cp = channelHandlers['checkpoint:revert'](db, undefined, handlerEnv)

    // Positions restored, deleted scene + its placement back with original ids
    expect(db.scenes[scene.id].positions).toEqual({ p1: { x: 1, y: 2 } })
    expect(db.scenes[groups.id]).toBeDefined()
    expect(db.scene_tags[placement.id]).toMatchObject({ x: 10, y: 20 })
    // The scene created after the checkpoint is gone
    expect(Object.values(db.scenes).filter((s) => s.name === 'After')).toHaveLength(0)
    // The current-year override is restored
    expect(db.settings[`${db.activeProjectId}:userCurrentYear`]).toBe(1990)
    expect(cp.scenes[scene.id]).toBeDefined()
  })

  it('revert without a saved checkpoint throws (the shell reports failure)', () => {
    initDB()
    const { db } = getDB()
    expect(() => channelHandlers['checkpoint:revert'](db, undefined, handlerEnv)).toThrow(
      /No saved checkpoint/
    )
  })

  it('reverting never touches people, relationships or tag membership', () => {
    initDB()
    const { db } = getDB()
    const personCount = Object.keys(db.persons).length
    const tag = channelHandlers['tags:create'](db, { label: 'T' }, handlerEnv)
    const pid = Object.keys(db.persons)[0]
    channelHandlers['entity_tags:add'](db, { entity_id: pid, tag_id: tag.id }, handlerEnv)

    channelHandlers['checkpoint:save'](db, undefined, handlerEnv)
    channelHandlers['checkpoint:revert'](db, undefined, handlerEnv)

    expect(Object.keys(db.persons)).toHaveLength(personCount)
    expect(db.tags[tag.id]).toBeDefined()
    expect(Object.values(db.entity_tags)).toHaveLength(1)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Data integrity', () => {
  it('person fields are all preserved through save/load cycle', () => {
    initDB()
    const { persons, activeProjectId, save } = getDB()
    const id = 'integrity-test'
    persons[id] = {
      id,
      project_id: activeProjectId,
      name: 'Full Field Test',
      birth: yearDate(1985),
      death: yearDate(2050),
      gender: 'female',
      bio: 'Bio with special chars: "quotes", <tags>, & ampersand',
      occupation: 'Engineer & Designer',
      location: 'New York, NY',
      created_at: '2026-01-15 10:30:00',
      updated_at: '2026-03-31 12:00:00'
    }
    save()

    const dbPath = path.join(tmpDir, 'db', 'familytree.json')
    const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
    const p = raw.persons[id]
    expect(p.name).toBe('Full Field Test')
    expect(p.bio).toBe('Bio with special chars: "quotes", <tags>, & ampersand')
    expect(p.project_id).toBe(activeProjectId)
    // DateValues round-trip structurally intact
    expect(p.birth).toEqual({
      year: 1985,
      month: null,
      day: null,
      precision: 'year',
      calendar: 'gregorian'
    })
    expect(p.death.year).toBe(2050)
  })

  it('empty/null fields do not corrupt the database', () => {
    initDB()
    const { persons, activeProjectId, save, nowStr } = getDB()
    persons['null-test'] = {
      id: 'null-test',
      project_id: activeProjectId,
      name: '',
      birth: null,
      death: null,
      gender: 'unknown',
      bio: '',
      occupation: '',
      location: '',
      created_at: nowStr(),
      updated_at: nowStr()
    }
    save()
    expect(() => getDB()).not.toThrow()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Characters (experimental Character view)', () => {
  const makeDoc = (db, personId, extra = {}) =>
    channelHandlers['characters:save'](
      db,
      {
        person_id: personId,
        label: 'Look 1',
        style_id: 'cartoon',
        parts: { hair: { partId: 'hair-short', scale: 1 } },
        palette: { skin: '#f2c9a0' },
        morph: { height: 0, build: 0, headSize: 0 },
        ...extra
      },
      handlerEnv
    )

  it('characters:save creates a doc scoped to the active project', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const [personId] = Object.keys(db.persons)
    const doc = makeDoc(db, personId)
    expect(doc.id).toBeDefined()
    expect(doc.project_id).toBe(activeProjectId)
    expect(doc.person_id).toBe(personId)
    expect(doc.is_portrait).toBe(false)
    expect(doc.version).toBe(1)
    expect(channelHandlers['characters:getAll'](db)).toHaveLength(1)
  })

  it('characters:save sanitizes a 3D look (model3d) on create and patch', () => {
    initDB()
    const { db } = getDB()
    const [personId] = Object.keys(db.persons)
    const doc = makeDoc(db, personId, {
      style_id: 'human3d',
      model3d: {
        body: { gender: 7, age: 400 },
        shape: { 'nose-hump-decr-incr': 0.5, 'bad key!': 1, 'eye-scale-decr-incr@l': -3 },
        hair: { style: 'long', color: 'red' },
        evil: { script: '<x>' }
      }
    })
    expect(doc.style_id).toBe('human3d')
    expect(doc.model3d.body.gender).toBe(1)
    expect(doc.model3d.body.age).toBe(90)
    expect(doc.model3d.shape).toEqual({ 'nose-hump-decr-incr': 0.5, 'eye-scale-decr-incr@l': -1 })
    expect(doc.model3d.hair.style).toBe('long')
    expect(doc.model3d.hair.color).toMatch(/^#[0-9a-f]{6}$/) // invalid colour → default
    expect(doc.model3d.evil).toBeUndefined()
    // patch keeps the doc's other fields; null removes the 3D state
    const patched = channelHandlers['characters:save'](
      db,
      { id: doc.id, model3d: { ...doc.model3d, pose: 'wave' } },
      handlerEnv
    )
    expect(patched.model3d.pose).toBe('wave')
    expect(patched.parts.hair.partId).toBe('hair-short')
    const cleared = channelHandlers['characters:save'](
      db,
      { id: doc.id, model3d: null },
      handlerEnv
    )
    expect(cleared.model3d).toBeUndefined()
  })

  it('characters:save rejects an unknown person', () => {
    initDB()
    const { db } = getDB()
    expect(() => makeDoc(db, 'nope')).toThrow('Person not found')
  })

  it('characters:save with an id patches only the given fields', () => {
    initDB()
    const { db } = getDB()
    const [personId] = Object.keys(db.persons)
    const doc = makeDoc(db, personId)
    const updated = channelHandlers['characters:save'](
      db,
      { id: doc.id, label: 'Old Me', age_from: 60, age_to: '' },
      handlerEnv
    )
    expect(updated.label).toBe('Old Me')
    expect(updated.age_from).toBe(60)
    expect(updated.age_to).toBeNull()
    expect(updated.parts.hair.partId).toBe('hair-short') // untouched
    expect(updated.person_id).toBe(personId)
  })

  it('characters:save defaults and patches style, expression and backdrop', () => {
    initDB()
    const { db } = getDB()
    const [personId] = Object.keys(db.persons)
    const doc = makeDoc(db, personId)
    expect(doc.expression).toBe('neutral')
    expect(doc.backdrop).toBe('studio')
    const updated = channelHandlers['characters:save'](
      db,
      {
        id: doc.id,
        style_id: 'anime',
        expression: 'smug',
        backdrop: 'sakura',
        morph: { height: 0, build: 0, headSize: 0, age: -0.5 }
      },
      handlerEnv
    )
    expect(updated.style_id).toBe('anime')
    expect(updated.expression).toBe('smug')
    expect(updated.backdrop).toBe('sakura')
    expect(updated.morph.age).toBe(-0.5)
    expect(updated.label).toBe('Look 1') // untouched
  })

  it('characters:setPortrait is exclusive per person and can be cleared', () => {
    initDB()
    const { db } = getDB()
    const [p1, p2] = Object.keys(db.persons)
    const a = makeDoc(db, p1)
    const b = makeDoc(db, p1, { label: 'Look 2' })
    const other = makeDoc(db, p2)

    channelHandlers['characters:setPortrait'](db, { personId: p1, characterId: a.id }, handlerEnv)
    expect(db.characters[a.id].is_portrait).toBe(true)
    expect(db.characters[b.id].is_portrait).toBe(false)

    channelHandlers['characters:setPortrait'](db, { personId: p1, characterId: b.id }, handlerEnv)
    expect(db.characters[a.id].is_portrait).toBe(false)
    expect(db.characters[b.id].is_portrait).toBe(true)
    expect(db.characters[other.id].is_portrait).toBe(false) // other person untouched

    channelHandlers['characters:setPortrait'](db, { personId: p1, characterId: null }, handlerEnv)
    expect(db.characters[b.id].is_portrait).toBe(false)

    expect(() =>
      channelHandlers['characters:setPortrait'](
        db,
        { personId: p1, characterId: 'nope' },
        handlerEnv
      )
    ).toThrow('Character not found')
  })

  it('deleting a person cascades its character docs; others stay', () => {
    initDB()
    const { db } = getDB()
    const [p1, p2] = Object.keys(db.persons)
    makeDoc(db, p1)
    makeDoc(db, p1, { label: 'Look 2' })
    const keep = makeDoc(db, p2)

    channelHandlers['persons:delete'](db, { id: p1 }, handlerEnv)

    const remaining = Object.values(db.characters)
    expect(remaining).toHaveLength(1)
    expect(remaining[0].id).toBe(keep.id)
  })

  it('deleting a project cascades its character docs', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const [personId] = Object.keys(db.persons)
    makeDoc(db, personId)
    expect(Object.keys(db.characters)).toHaveLength(1)

    channelHandlers['projects:delete'](db, { id: activeProjectId }, handlerEnv)
    expect(Object.keys(db.characters)).toHaveLength(0)
  })

  it('characters:getAll only returns the active project’s docs', () => {
    initDB()
    const { db } = getDB()
    const [personId] = Object.keys(db.persons)
    makeDoc(db, personId)

    const other = channelHandlers['projects:create'](db, { name: 'Other' }, handlerEnv)
    channelHandlers['projects:setActive'](db, { id: other.id }, handlerEnv)
    expect(channelHandlers['characters:getAll'](db)).toHaveLength(0)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Maps (the Map view)', () => {
  const makeMap = (db, extra = {}) =>
    channelHandlers['maps:save'](
      db,
      {
        name: 'The Known World',
        style: 'fantasy',
        features: [
          { id: 'land1', kind: 'land', pts: [0, 0, 100, 0, 100, 100, 0, 100] },
          { id: 'city1', kind: 'place', icon: 'city', pts: [50, 50], name: 'Aldmar', from: 1200 }
        ],
        ...extra
      },
      handlerEnv
    )

  it('maps:save creates a doc scoped to the active project with sane defaults', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const m = makeMap(db)
    expect(m.project_id).toBe(activeProjectId)
    expect(m.style).toBe('fantasy')
    expect(m.base).toBe('sea')
    expect(m.width).toBe(2400)
    expect(m.features).toHaveLength(2)
    expect(m.tokens).toEqual([])
    expect(channelHandlers['maps:getAll'](db)).toHaveLength(1)
  })

  it('maps:save sanitizes features, tokens and settings', () => {
    initDB()
    const { db } = getDB()
    const [personId] = Object.keys(db.persons)
    const m = channelHandlers['maps:save'](
      db,
      {
        style: 'nonsense',
        base: 'land',
        width: 5,
        features: [
          { kind: 'dragon', pts: [1, 2] }, // unknown kind → dropped
          { kind: 'river', pts: [1] }, // not enough points → dropped
          { kind: 'road', pts: [0.123, 1.987, 5, 5, 9] }, // odd tail trimmed, coords rounded
          { kind: 'territory', pts: [0, 0, 1, 0, 1, 1], from: '1100', to: '' }
        ],
        tokens: [
          {
            person_id: personId,
            keys: [
              { t: 1210, x: 1, y: 1 },
              { t: 1200, x: 5, y: 5 },
              { t: 1210, x: 9, y: 9 }
            ]
          },
          { person_id: personId, keys: [{ t: 1, x: 0, y: 0 }] }, // duplicate person → dropped
          { person_id: 'x', keys: [] } // no keys → dropped
        ]
      },
      handlerEnv
    )
    expect(m.style).toBe('parchment')
    expect(m.base).toBe('land')
    expect(m.width).toBe(200) // clamped to the minimum
    expect(m.features.map((f) => f.kind)).toEqual(['road', 'territory'])
    expect(m.features[0].pts).toEqual([0.1, 2, 5, 5])
    expect(m.features[0].id).toBeTruthy()
    expect(m.features[1].from).toBe(1100)
    expect(m.features[1]).not.toHaveProperty('to')
    expect(m.tokens).toHaveLength(1)
    // keys sorted by year, one per year (later write wins)
    expect(m.tokens[0].keys).toEqual([
      { t: 1200, x: 5, y: 5 },
      { t: 1210, x: 9, y: 9 }
    ])
  })

  it('maps:save with an id patches only the given fields', () => {
    initDB()
    const { db } = getDB()
    const m = makeMap(db)
    const updated = channelHandlers['maps:save'](
      db,
      { id: m.id, view: { x: 10, y: 20, k: 2 }, year: 1234 },
      handlerEnv
    )
    expect(updated.id).toBe(m.id)
    expect(updated.name).toBe('The Known World')
    expect(updated.features).toHaveLength(2)
    expect(updated.view).toEqual({ x: 10, y: 20, k: 2 })
    expect(updated.year).toBe(1234)
    expect(Object.keys(db.maps)).toHaveLength(1)
  })

  it('maps are invisible (and unpatchable) from another project', () => {
    initDB()
    const { db } = getDB()
    const m = makeMap(db)
    const other = channelHandlers['projects:create'](db, { name: 'Other' }, handlerEnv)
    channelHandlers['projects:setActive'](db, { id: other.id }, handlerEnv)
    expect(channelHandlers['maps:getAll'](db)).toHaveLength(0)
    expect(() =>
      channelHandlers['maps:save'](db, { id: m.id, name: 'Hijack' }, handlerEnv)
    ).toThrow('Map not found')
    channelHandlers['maps:delete'](db, { id: m.id }, handlerEnv)
    expect(db.maps[m.id]).toBeTruthy()
  })

  it('maps:delete removes the doc; deleting the project cascades its maps', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const a = makeMap(db)
    makeMap(db, { name: 'Second' })
    channelHandlers['maps:delete'](db, { id: a.id }, handlerEnv)
    expect(Object.keys(db.maps)).toHaveLength(1)
    channelHandlers['projects:delete'](db, { id: activeProjectId }, handlerEnv)
    expect(Object.keys(db.maps)).toHaveLength(0)
  })

  it('deleting a person keeps their token (so undo restores them on the map)', () => {
    initDB()
    const { db } = getDB()
    const [personId] = Object.keys(db.persons)
    const m = makeMap(db, { tokens: [{ person_id: personId, keys: [{ t: 1200, x: 1, y: 1 }] }] })
    channelHandlers['persons:delete'](db, { id: personId }, handlerEnv)
    expect(db.maps[m.id].tokens).toHaveLength(1)
  })

  it('projects:duplicate copies maps with people and group links remapped', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const [p1, p2] = Object.keys(db.persons)
    const tag = channelHandlers['tags:create'](db, { label: 'North', color: '#123456' }, handlerEnv)
    makeMap(db, {
      features: [{ kind: 'territory', pts: [0, 0, 10, 0, 10, 10], tag_id: tag.id }],
      tokens: [
        { person_id: p1, keys: [{ t: 1200, x: 1, y: 1 }] },
        { person_id: p2, keys: [{ t: 1200, x: 2, y: 2 }] }
      ]
    })
    channelHandlers['persons:delete'](db, { id: p2 }, handlerEnv) // orphan token
    const copy = channelHandlers['projects:duplicate'](db, { id: activeProjectId }, handlerEnv)
    const copied = Object.values(db.maps).filter((m) => m.project_id === copy.id)
    expect(copied).toHaveLength(1)
    const cm = copied[0]
    expect(cm.tokens).toHaveLength(1) // the orphan isn't copied
    const newPerson = db.persons[cm.tokens[0].person_id]
    expect(newPerson.project_id).toBe(copy.id)
    const newTag = db.tags[cm.features[0].tag_id]
    expect(newTag.project_id).toBe(copy.id)
    expect(newTag.label).toBe('North')
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Projects page channels: projects:update + projects:duplicate', () => {
  it('projects:update patches card metadata and validates input', () => {
    initDB()
    const { db, activeProjectId } = getDB()

    const updated = channelHandlers['projects:update'](
      db,
      {
        id: activeProjectId,
        name: '  House Atreides  ',
        description: 'The desert bloodline',
        visibility: 'public',
        hue: 205.6,
        favorite: true
      },
      handlerEnv
    )
    expect(updated.name).toBe('House Atreides')
    expect(updated.description).toBe('The desert bloodline')
    expect(updated.visibility).toBe('public')
    expect(updated.hue).toBe(206)
    expect(updated.favorite).toBe(true)

    // Clearing works (empty description → null, hue null → derived)
    channelHandlers['projects:update'](
      db,
      { id: activeProjectId, description: '', hue: null },
      handlerEnv
    )
    expect(db.projects[activeProjectId].description).toBeNull()
    expect(db.projects[activeProjectId].hue).toBeNull()

    expect(() =>
      channelHandlers['projects:update'](db, { id: activeProjectId, name: '   ' }, handlerEnv)
    ).toThrow(/name/i)
    expect(() =>
      channelHandlers['projects:update'](
        db,
        { id: activeProjectId, visibility: 'friends' },
        handlerEnv
      )
    ).toThrow(/visibility/i)
    expect(() =>
      channelHandlers['projects:update'](db, { id: activeProjectId, hue: 400 }, handlerEnv)
    ).toThrow(/colour/i)
    expect(() => channelHandlers['projects:update'](db, { id: 'nope' }, handlerEnv)).toThrow(
      /not found/i
    )
  })

  it('projects:update bumps updated_at for edits but not for a favorite toggle', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const before = db.projects[activeProjectId].updated_at
    const laterEnv = { ...handlerEnv, nowStr: () => '2030-06-06 06:06:06' }

    channelHandlers['projects:update'](db, { id: activeProjectId, favorite: true }, laterEnv)
    expect(db.projects[activeProjectId].updated_at).toBe(before)

    channelHandlers['projects:update'](db, { id: activeProjectId, name: 'Renamed' }, laterEnv)
    expect(db.projects[activeProjectId].updated_at).toBe('2030-06-06 06:06:06')
  })

  it('projects:duplicate deep-copies rows onto fresh ids with references remapped', () => {
    initDB()
    const { db, activeProjectId } = getDB()

    // Dress the seed project up: a tag + membership, a custom relationship
    // type in use, a scene whose positions/styles are keyed by person ids,
    // and a project-scoped setting.
    const [p1, p2] = Object.keys(db.persons)
    const tag = channelHandlers['tags:create'](db, { label: 'Nobles' }, handlerEnv)
    channelHandlers['entity_tags:add'](db, { entity_id: p1, tag_id: tag.id }, handlerEnv)
    const custom = channelHandlers['relTypes:create'](db, { label: 'Sworn to' }, handlerEnv)
    const sworn = channelHandlers['relationships:create'](
      db,
      { person_a_id: p1, person_b_id: p2, type: custom.key },
      handlerEnv
    )
    const scene = channelHandlers['scenes:create'](
      db,
      {
        view: 'graph',
        name: 'Main',
        type: 'free',
        positions: { [p1]: { x: 1, y: 2 } },
        layouts: {
          free: { positions: { [p1]: { x: 1, y: 2 } }, config: {}, styles: { [p1]: { size: 2 } } },
          // Scene-wide maps the graph keeps beside the per-type arrangements
          styles: { [p2]: { color: '#ff0000' } },
          curves: { [sworn.id]: { a: [0.3, 0.2], b: [0.7, 0.2], s: p1 } }
        }
      },
      handlerEnv
    )
    channelHandlers['settings:set'](db, { key: 'noun', value: 'Character' }, handlerEnv)
    channelHandlers['settings:set'](db, { key: 'activeSceneId:graph', value: scene.id }, handlerEnv)
    channelHandlers['settings:set'](db, { key: 'checkpoint', value: '{"x":1}' }, handlerEnv)

    const srcCounts = {
      persons: Object.values(db.persons).filter((p) => p.project_id === activeProjectId).length,
      rels: Object.values(db.relationships).filter((r) => r.project_id === activeProjectId).length,
      defs: Object.values(db.field_defs).filter((d) => d.project_id === activeProjectId).length,
      values: Object.keys(db.field_values).length
    }

    const copy = channelHandlers['projects:duplicate'](db, { id: activeProjectId }, handlerEnv)
    expect(copy.id).not.toBe(activeProjectId)
    expect(copy.name).toMatch(/copy$/)

    const of = (table, pid) => Object.values(table).filter((r) => r.project_id === pid)
    expect(of(db.persons, copy.id)).toHaveLength(srcCounts.persons)
    expect(of(db.relationships, copy.id)).toHaveLength(srcCounts.rels)
    expect(of(db.field_defs, copy.id)).toHaveLength(srcCounts.defs)
    expect(Object.keys(db.field_values).length).toBe(srcCounts.values * 2)

    // Copied relationships point at copied people (never at the originals)
    const srcPersonIds = new Set(
      Object.values(db.persons)
        .filter((p) => p.project_id === activeProjectId)
        .map((p) => p.id)
    )
    for (const r of of(db.relationships, copy.id)) {
      expect(srcPersonIds.has(r.person_a_id)).toBe(false)
      expect(srcPersonIds.has(r.person_b_id)).toBe(false)
    }

    // The custom type got a new key, and the copied relationship uses it
    const copiedCustom = of(db.rel_type_defs, copy.id).find((d) => d.label === 'Sworn to')
    expect(copiedCustom).toBeDefined()
    expect(copiedCustom.key).not.toBe(custom.key)
    expect(of(db.relationships, copy.id).some((r) => r.type === copiedCustom.key)).toBe(true)

    // Tag membership follows the copied person + copied tag
    const copiedTag = of(db.tags, copy.id)[0]
    const joins = Object.values(db.entity_tags).filter((et) => et.tag_id === copiedTag.id)
    expect(joins).toHaveLength(1)
    expect(db.persons[joins[0].entity_id].project_id).toBe(copy.id)

    // Scene position/style keys were remapped onto the copied person ids
    const copiedScene = of(db.scenes, copy.id)[0]
    const posKeys = Object.keys(copiedScene.layouts.free.positions)
    expect(posKeys).toHaveLength(1)
    expect(db.persons[posKeys[0]].project_id).toBe(copy.id)
    expect(Object.keys(copiedScene.layouts.free.styles)[0]).toBe(posKeys[0])
    expect(copiedScene.layouts.free.positions[posKeys[0]]).toEqual({ x: 1, y: 2 })
    const [styleKey] = Object.keys(copiedScene.layouts.styles)
    expect(db.persons[styleKey].project_id).toBe(copy.id)
    expect(copiedScene.layouts.styles[styleKey]).toEqual({ color: '#ff0000' })
    // Bezier curves follow the copied relationship (and its shaping endpoint)
    const [curveKey] = Object.keys(copiedScene.layouts.curves)
    expect(db.relationships[curveKey].project_id).toBe(copy.id)
    expect(copiedScene.layouts.curves[curveKey].a).toEqual([0.3, 0.2])
    expect(copiedScene.layouts.curves[curveKey].s).toBe(db.relationships[curveKey].person_a_id)
    expect(copiedScene.layouts.curves).not.toHaveProperty(sworn.id)

    // Settings carried over (with scene ids remapped), except the checkpoint
    expect(db.settings[`${copy.id}:noun`]).toBe('Character')
    expect(db.settings[`${copy.id}:activeSceneId:graph`]).toBe(copiedScene.id)
    expect(db.settings[`${copy.id}:checkpoint`]).toBeUndefined()

    // The source project is untouched
    expect(of(db.persons, activeProjectId)).toHaveLength(srcCounts.persons)
    expect(db.settings[`${activeProjectId}:checkpoint`]).toBe('{"x":1}')
  })

  it('projects:duplicate never copies image rows (files belong to the source)', () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const [p1] = Object.keys(db.persons)
    channelHandlers['images:add'](
      db,
      { personId: p1, srcPath: '/img/a.png', isPrimary: true },
      handlerEnv
    )

    const copy = channelHandlers['projects:duplicate'](db, { id: activeProjectId }, handlerEnv)
    const copyImages = Object.values(db.images).filter((img) => img.project_id === copy.id)
    expect(copyImages).toHaveLength(0)
    expect(Object.values(db.images)).toHaveLength(1)
  })
})

describe('projects:fingerprints (the family fingerprint)', () => {
  it('returns structural features for each owned project only, read-only', async () => {
    initDB()
    const { db, activeProjectId } = getDB()
    const other = channelHandlers['projects:create'](db, { name: 'Other' }, handlerEnv)
    for (const p of Object.values(db.projects)) p.user_id = p.id === activeProjectId ? 'u1' : 'u2'

    const mine = channelHandlers['projects:fingerprints'](db, undefined, handlerEnv, {
      user: { id: 'u1' },
      token: 't'
    })
    expect(Object.keys(mine)).toEqual([activeProjectId])
    const seeded = Object.values(db.persons).filter((p) => p.project_id === activeProjectId)
    expect(mine[activeProjectId].people).toBe(seeded.length)
    expect(mine[activeProjectId].generations.length).toBeGreaterThan(1)
    expect(mine[activeProjectId].families).toBeGreaterThan(0)

    const theirs = channelHandlers['projects:fingerprints'](db, undefined, handlerEnv, {
      user: { id: 'u2' },
      token: 't2'
    })
    expect(Object.keys(theirs)).toEqual([other.id])
    expect(theirs[other.id].people).toBe(0)

    // Pre-auth (no ctx) sees every project, like projects:overview.
    const all = channelHandlers['projects:fingerprints'](db, undefined, handlerEnv)
    expect(Object.keys(all).sort()).toEqual([activeProjectId, other.id].sort())

    const { WRITE_CHANNELS, UNDOABLE_CHANNELS } = await import('../src/shared/dbCore')
    expect(WRITE_CHANNELS.has('projects:fingerprints')).toBe(false)
    expect([...UNDOABLE_CHANNELS].includes('projects:fingerprints')).toBe(false)
  })
})

describe('Media attachments table (shared/media.ts)', () => {
  it('adds an empty media table to an old file without touching other data', () => {
    fs.mkdirSync(path.join(tmpDir, 'db'), { recursive: true })
    initDB()
    const before = getDB().db
    delete before.media
    fs.writeFileSync(path.join(tmpDir, 'db', 'familytree.json'), JSON.stringify(before))
    vi.resetModules()
    return import('../src/main/db.js').then((mod2) => {
      mod2.initDB()
      const db2 = mod2.getDB().db
      expect(db2.media).toEqual({})
      expect(channelHandlers['media:getAll'](db2, {}, handlerEnv)).toEqual([])
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
describe('Trait timeframes (shared/timeframes.ts + timeframeOps.ts)', () => {
  it('a history persists, survives a reload and keeps old files working', async () => {
    initDB()
    const { db, save } = getDB()
    const pid = db.activeProjectId
    const person = Object.values(db.persons).find((p) => p.project_id === pid)
    const occ = Object.values(db.field_defs).find(
      (d) => d.project_id === pid && d.sys === 'occupation'
    )
    // an old file: every row timeless, one per (person, trait) — unchanged
    expect(Object.values(db.field_values).every((v) => v.timeframe == null)).toBe(true)
    channelHandlers['fields:updateDef'](db, { id: occ.id, has_timeframe: true }, handlerEnv)
    channelHandlers['fields:setHistory'](
      db,
      {
        personId: person.id,
        fieldId: occ.id,
        entries: [
          { value: 'Apprentice', timeframe: { from: yearDate(1880), to: yearDate(1886) } },
          { value: 'Smith', timeframe: { from: yearDate(1886), to: null } }
        ]
      },
      handlerEnv
    )
    save()
    vi.resetModules()
    const mod = await import('../src/main/db.js')
    mod.initDB()
    const again = mod.getDB().db
    const rows = Object.values(again.field_values).filter(
      (v) => v.person_id === person.id && v.field_id === occ.id
    )
    expect(rows.map((r) => r.value).sort()).toEqual(['Apprentice', 'Smith'])
    expect(again.persons[person.id].occupation).toBe('Smith')
    expect(again.field_defs[occ.id].has_timeframe).toBe(true)
  })
})
