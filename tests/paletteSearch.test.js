import { describe, it, expect } from 'vitest'
import { fold, scoreText, rankPeople, rankCommands } from '../src/renderer/src/lib/paletteSearch'

describe('palette search', () => {
  it('folds case and diacritics, leaves CJK alone', () => {
    expect(fold('José ÅSE')).toBe('jose ase')
    expect(fold('王小明')).toBe('王小明')
  })

  it('scores exact > prefix > word prefix > substring > subsequence', () => {
    const q = 'ann'
    expect(scoreText('Ann', q)).toBe(100)
    expect(scoreText('Anna Berg', q)).toBe(80)
    expect(scoreText('Mary Ann Lee', q)).toBe(60)
    expect(scoreText('Joanna', q)).toBe(40)
    expect(scoreText('John Smith', 'jsm')).toBe(15)
    expect(scoreText('Bo', q)).toBe(-1)
    expect(scoreText('', q)).toBe(-1)
    // a single stray letter is not a subsequence hit
    expect(scoreText('Bo', 'x')).toBe(-1)
  })

  it('ranks people by name, then secondary fields, keeping input order on ties', () => {
    const people = [
      { id: '1', name: 'Joanna Lund', occupation: 'Smith' },
      { id: '2', name: 'Anna Berg' },
      { id: '3', name: 'Bo Ng', location: 'Annapolis' },
      { id: '4', name: 'Ann' },
      { id: '5', name: 'Mary Ann' }
    ]
    expect(rankPeople(people, 'ann').map((p) => p.id)).toEqual(['4', '2', '5', '1', '3'])
    expect(rankPeople(people, '').map((p) => p.id)).toEqual(['1', '2', '3', '4', '5'])
    expect(rankPeople(people, '', 2)).toHaveLength(2)
    expect(rankPeople(people, 'zzz')).toEqual([])
  })

  it('ranks commands by label, then keywords', () => {
    const cmds = [
      { id: 'graph', label: 'Go to Graph' },
      { id: 'dark', label: 'Dark mode', keywords: ['theme'] },
      { id: 'style', label: 'Open the Style Studio' }
    ]
    expect(rankCommands(cmds, 'dark').map((c) => c.id)).toEqual(['dark'])
    expect(rankCommands(cmds, 'theme').map((c) => c.id)).toEqual(['dark'])
    expect(rankCommands(cmds, 'st').map((c) => c.id)).toEqual(['style'])
    expect(rankCommands(cmds, '', 2).map((c) => c.id)).toEqual(['graph', 'dark'])
    // one letter = word starts only ("a" is inside "Dark" and "Graph", but starts neither)
    expect(rankCommands(cmds, 'a')).toEqual([])
    expect(rankCommands(cmds, 'd').map((c) => c.id)).toEqual(['dark'])
  })
})
