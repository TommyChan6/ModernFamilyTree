import { describe, it, expect } from 'vitest'
import { closeKin } from '../src/renderer/src/lib/closeKin'

const roles = new Map([
  ['parent_child', 'vertical'],
  ['adopted', 'vertical'],
  ['spouse', 'horizontal'],
  ['friends', 'none']
])
const rel = (a, b, type) => ({ person_a_id: a, person_b_id: b, type })

describe('closeKin', () => {
  const rels = [
    rel('mom', 'me', 'parent_child'),
    rel('dad', 'me', 'parent_child'),
    rel('mom', 'sis', 'parent_child'),
    rel('dad', 'bro', 'adopted'),
    rel('mom', 'dad', 'spouse'),
    rel('me', 'wife', 'spouse'),
    rel('me', 'kid', 'parent_child'),
    rel('me', 'pal', 'friends'),
    rel('pal', 'me', 'custom-unknown')
  ]

  it('groups parents, partners, children and derived siblings by role', () => {
    const k = closeKin('me', rels, roles)
    expect(k.parents).toEqual(['mom', 'dad'])
    expect(k.partners).toEqual(['wife'])
    expect(k.children).toEqual(['kid'])
    expect(k.siblings).toEqual(['sis', 'bro'])
    expect(k.others).toBe(2)
  })

  it('never lists the person or anyone twice', () => {
    const k = closeKin('me', [...rels, rel('mom', 'me', 'adopted')], roles)
    expect(k.parents).toEqual(['mom', 'dad'])
    expect(k.siblings).not.toContain('me')
  })

  it('is empty for nobody', () => {
    expect(closeKin(null, rels, roles)).toEqual({
      parents: [],
      partners: [],
      children: [],
      siblings: [],
      others: 0
    })
  })
})
