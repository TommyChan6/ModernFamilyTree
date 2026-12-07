import { describe, it, expect } from 'vitest'
import {
  DOC_CHAPTERS,
  DOC_TOPICS,
  VIEW_TOPIC,
  topicById,
  splitTopicRef,
  neighbours,
  parseInline,
  plainText,
  linkTargets,
  searchDocs,
  excerptAround
} from '../src/renderer/src/components/docs/docsCatalog'
import { hasIcon } from '../src/renderer/src/components/ui/icons.js'
import en from '../src/renderer/src/i18n/locales/en.js'
import zhHans from '../src/renderer/src/i18n/locales/zh-Hans.js'
import zhHant from '../src/renderer/src/i18n/locales/zh-Hant.js'
import nb from '../src/renderer/src/i18n/locales/nb.js'

const LOCALES = { en, 'zh-Hans': zhHans, 'zh-Hant': zhHant, nb }

/** Every docs string of a topic (for link checks). */
function stringsOf(loc, id) {
  const tp = loc.docs.topics[id]
  const out = [tp.title, tp.summary]
  for (const s of Object.values(tp.sections)) {
    out.push(s.title, ...(s.body || []), ...(s.steps || []), ...(s.tips || []))
    for (const row of s.keys || []) out.push(...row)
  }
  return out
}

describe('docs catalog', () => {
  it('has unique topic ids in known chapters with known icons', () => {
    const ids = DOC_TOPICS.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    const chapters = new Set(DOC_CHAPTERS.map((c) => c.id))
    for (const t of DOC_TOPICS) {
      expect(chapters.has(t.chapter), t.id).toBe(true)
      expect(hasIcon(t.icon), `${t.id} icon ${t.icon}`).toBe(true)
      expect(t.sections.length, t.id).toBeGreaterThan(0)
    }
    for (const c of DOC_CHAPTERS) expect(hasIcon(c.icon), c.id).toBe(true)
  })

  it('every related ref and view topic resolves', () => {
    for (const t of DOC_TOPICS) {
      for (const r of t.related || []) expect(splitTopicRef(r).topic, `${t.id} → ${r}`).toBeTruthy()
      for (const r of t.related || []) {
        const [, sec] = r.split('#')
        if (sec) expect(splitTopicRef(r).section, `${t.id} → ${r}`).toBe(sec)
      }
    }
    for (const id of Object.values(VIEW_TOPIC)) expect(topicById(id)).toBeTruthy()
  })

  for (const [code, loc] of Object.entries(LOCALES)) {
    it(`${code}: every topic and section has text, every [[link]] resolves`, () => {
      for (const c of DOC_CHAPTERS) {
        expect(typeof loc.docs.chapters[c.id]?.title).toBe('string')
      }
      for (const t of DOC_TOPICS) {
        const tp = loc.docs.topics[t.id]
        expect(tp, t.id).toBeTruthy()
        expect(typeof tp.title).toBe('string')
        expect(typeof tp.summary).toBe('string')
        expect(Object.keys(tp.sections).sort()).toEqual([...t.sections].sort())
        for (const sid of t.sections) {
          const s = tp.sections[sid]
          expect(typeof s.title, `${t.id}.${sid}`).toBe('string')
          const n =
            (s.body?.length || 0) +
            (s.steps?.length || 0) +
            (s.keys?.length || 0) +
            (s.tips?.length || 0)
          expect(n, `${t.id}.${sid} is empty`).toBeGreaterThan(0)
          for (const row of s.keys || []) expect(row.length, `${t.id}.${sid} keys`).toBe(2)
        }
        for (const str of stringsOf(loc, t.id)) {
          for (const to of linkTargets(str)) {
            const { topic, section } = splitTopicRef(to)
            expect(topic, `${code} ${t.id}: [[${to}]]`).toBeTruthy()
            if (to.includes('#')) expect(section, `${code} ${t.id}: [[${to}]]`).toBeTruthy()
          }
          // Markup must be balanced: no stray ** or ` left after parsing.
          expect(plainText(str).includes('**'), `${code} ${t.id}: ${str}`).toBe(false)
        }
      }
    })
  }
})

describe('helpers', () => {
  it('splitTopicRef', () => {
    expect(splitTopicRef('graph#layouts')).toEqual({ topic: 'graph', section: 'layouts' })
    expect(splitTopicRef('graph#nope')).toEqual({ topic: 'graph', section: null })
    expect(splitTopicRef('nope')).toEqual({ topic: null, section: null })
  })
  it('neighbours follow chapter order', () => {
    const first = DOC_TOPICS[0].id
    expect(neighbours(first).prev).toBe(null)
    expect(neighbours(first).next?.id).toBe(DOC_TOPICS[1].id)
  })
  it('parseInline splits bold, key caps and links', () => {
    expect(
      parseInline('Press `Ctrl+K` to **search**, see [[shortcuts|keys]] or [[graph]].')
    ).toEqual([
      { t: 'text', v: 'Press ' },
      { t: 'kbd', v: 'Ctrl+K' },
      { t: 'text', v: ' to ' },
      { t: 'b', v: 'search' },
      { t: 'text', v: ', see ' },
      { t: 'link', v: 'keys', to: 'shortcuts' },
      { t: 'text', v: ' or ' },
      { t: 'link', v: '', to: 'graph' },
      { t: 'text', v: '.' }
    ])
    expect(plainText('a **b** `c` [[graph#layouts|d]]')).toBe('a b c d')
  })
  it('searchDocs ranks title hits first and needs every word', () => {
    const textOf = (id) => {
      const tp = en.docs.topics[id]
      return {
        title: tp.title,
        summary: tp.summary,
        sections: Object.entries(tp.sections).map(([sid, s]) => ({
          id: sid,
          title: s.title,
          text: [...(s.body || []), ...(s.steps || []), ...(s.tips || [])].map(plainText).join(' ')
        }))
      }
    }
    const hits = searchDocs('timeline', textOf)
    expect(hits[0].topic).toBe('timeline')
    const rename = searchDocs('rename project', textOf)
    expect(rename[0].topic).toBe('projects')
    expect(rename[0].section).toBe('rename')
    expect(searchDocs('zzzqqq', textOf)).toEqual([])
    expect(searchDocs('   ', textOf)).toEqual([])
  })
  it('excerptAround trims long text around the match', () => {
    const long = 'x'.repeat(300) + ' needle ' + 'y'.repeat(300)
    const ex = excerptAround(long, 'needle')
    expect(ex).toContain('needle')
    expect(ex.length).toBeLessThan(150)
    expect(ex.startsWith('…')).toBe(true)
  })
})
