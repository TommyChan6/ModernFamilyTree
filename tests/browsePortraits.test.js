import { describe, it, expect } from 'vitest'
import { PROJECTS } from '../src/renderer/src/components/browse/browseData'
import { PORTRAITS, portraitOf } from '../src/renderer/src/components/browse/browsePortraits'

describe('browse portraits', () => {
  it('only point at projects and people that exist', () => {
    for (const [projectId, byPerson] of Object.entries(PORTRAITS)) {
      const project = PROJECTS.find((p) => p.id === projectId)
      expect(project, projectId).toBeTruthy()
      const ids = new Set(project.people.map((p) => p[0]))
      for (const personId of Object.keys(byPerson)) {
        expect(ids.has(personId), `${projectId}/${personId}`).toBe(true)
      }
    }
  })

  it('covers both dynasties and returns null for everyone else', () => {
    expect(portraitOf('tang', 'shimin')).toBeTruthy()
    expect(portraitOf('sui', 'yangguang')).toBeTruthy()
    expect(portraitOf('tang', 'jiancheng')).toBeNull()
    expect(portraitOf('ming', 'di')).toBeNull()
  })
})
