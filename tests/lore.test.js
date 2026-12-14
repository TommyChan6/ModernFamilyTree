import { describe, it, expect } from 'vitest'
import {
  LORE_MAX,
  buildBacklinks,
  buildLoreLookup,
  cleanLoreSource,
  dropLoreLinks,
  fromFriendlySource,
  friendlyLinkMarkup,
  toFriendlySource,
  linkMarkup,
  loreExcerpt,
  loreLinks,
  loreToPlain,
  loreToText,
  loreWordCount,
  mentionContext,
  parseInline,
  parseLore,
  remapLoreIds,
  remapProjectLore,
  renameLinksInDb,
  renameLoreLinks,
  resolveRef,
  safeUrl,
  sanitizeLore,
  scanLoreLinks,
  textToLore
} from '../src/shared/lore.ts'
import { coerceValue, formatValue, recomputeSnapshots } from '../src/shared/fields.ts'

const md = (src) => parseLore(src).blocks

describe('lore: blocks', () => {
  it('parses headings, paragraphs, rules and quotes', () => {
    const b = md('# Title\n\nFirst line\nsecond line\n\n---\n\n> quoted\n> more\n\n#### deep')
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'hr', 'quote', 'h'])
    expect(b[0]).toEqual({ t: 'h', level: 1, c: [{ t: 'text', v: 'Title' }] })
    // single newlines are line breaks (plain-text bios read the same)
    expect(b[1].c).toEqual([
      { t: 'text', v: 'First line' },
      { t: 'br' },
      { t: 'text', v: 'second line' }
    ])
    expect(b[3].c[0].t).toBe('p')
    expect(b[4].level).toBe(3) // #### clamps to three levels
  })

  it('parses bullet and ordered lists, nested by indent', () => {
    const b = md('- one\n- two\n  - two a\n  - two b\n- three\n\n3. c\n4. d')
    expect(b).toHaveLength(2)
    const [ul, ol] = b
    expect(ul).toMatchObject({ t: 'list', ordered: false })
    expect(ul.items).toHaveLength(3)
    expect(ul.items[1][1]).toMatchObject({ t: 'list', ordered: false })
    expect(ul.items[1][1].items).toHaveLength(2)
    expect(ol).toMatchObject({ t: 'list', ordered: true, start: 3 })
    expect(ol.items).toHaveLength(2)
  })

  it('keeps "1990. The flood" mid-paragraph as prose', () => {
    const b = md('They left in spring.\n1990. The flood came.')
    expect(b).toHaveLength(1)
    expect(b[0].t).toBe('p')
  })

  it('caps nesting depth instead of recursing forever', () => {
    const deep = '>'.repeat(200) + ' hi'
    const b = md(deep)
    let depth = 0
    let cur = b[0]
    while (cur && cur.t === 'quote') {
      depth++
      cur = cur.c[0]
    }
    expect(depth).toBeLessThanOrEqual(4)
  })
})

describe('lore: inline', () => {
  it('parses emphasis, code and strikes', () => {
    expect(parseInline('a **b** *c* ~~d~~ `e*f`')).toEqual([
      { t: 'text', v: 'a ' },
      { t: 'strong', c: [{ t: 'text', v: 'b' }] },
      { t: 'text', v: ' ' },
      { t: 'em', c: [{ t: 'text', v: 'c' }] },
      { t: 'text', v: ' ' },
      { t: 'del', c: [{ t: 'text', v: 'd' }] },
      { t: 'text', v: ' ' },
      { t: 'code', v: 'e*f' }
    ])
  })

  it('nests emphasis and handles ***both***', () => {
    expect(parseInline('*a **b** c*')[0]).toMatchObject({ t: 'em' })
    expect(parseInline('***x***')).toEqual([
      { t: 'strong', c: [{ t: 'em', c: [{ t: 'text', v: 'x' }] }] }
    ])
  })

  it('leaves snake_case, lone stars and escapes alone', () => {
    expect(parseInline('snake_case_name')).toEqual([{ t: 'text', v: 'snake_case_name' }])
    expect(parseInline('2 * 3 = 6')).toEqual([{ t: 'text', v: '2 * 3 = 6' }])
    expect(parseInline('\\*not\\*')).toEqual([{ t: 'text', v: '*not*' }])
  })

  it('parses internal links in every form', () => {
    const refs = parseInline(
      '[[person:abc-1|Erik]] met [[event:ev_2]] in [[era:e3|the Age]] with [[Astrid Berg]] and [[Bo|him]]'
    )
      .filter((n) => n.t === 'ref')
      .map(({ kind, id, label }) => [kind, id, label])
    expect(refs).toEqual([
      ['person', 'abc-1', 'Erik'],
      ['event', 'ev_2', ''],
      ['era', 'e3', 'the Age'],
      ['name', 'Astrid Berg', ''],
      ['name', 'Bo', 'him']
    ])
  })

  it('keeps unclosed or empty [[ as text', () => {
    expect(parseInline('a [[ b')).toEqual([{ t: 'text', v: 'a [[ b' }])
    expect(parseInline('[[]]')).toEqual([{ t: 'text', v: '[[]]' }])
  })

  it('links http(s) only; other schemes keep their text', () => {
    expect(parseInline('[site](https://example.org/a?b=1)')).toEqual([
      { t: 'link', href: 'https://example.org/a?b=1', c: [{ t: 'text', v: 'site' }] }
    ])
    expect(parseInline('[click](javascript:alert(1))')).toEqual([{ t: 'text', v: 'click' }])
    expect(parseInline('[x](data:text/html,hi)')).toEqual([{ t: 'text', v: 'x' }])
    expect(parseInline('[x](JAVASCRIPT:alert)')).toEqual([{ t: 'text', v: 'x' }])
    const bare = parseInline('see https://kith.example/tree. Then')
    expect(bare[1]).toEqual({
      t: 'link',
      href: 'https://kith.example/tree',
      c: [{ t: 'text', v: 'kith.example/tree' }]
    })
    expect(safeUrl(' https://a.b ')).toBe('https://a.b')
    expect(safeUrl('ftp://a.b')).toBe(null)
    expect(safeUrl('https://a b')).toBe(null)
  })

  it('stays linear on pathological input', () => {
    const t0 = performance.now()
    parseLore('*a '.repeat(20000))
    parseLore('**'.repeat(30000))
    parseLore('[a'.repeat(20000))
    parseLore('`'.repeat(30000))
    parseLore('- '.repeat(20000))
    expect(performance.now() - t0).toBeLessThan(1500)
  })
})

describe('lore: sanitizing', () => {
  it('strips HTML, scripts and control characters', () => {
    const s = cleanLoreSource(
      'Hi <script>alert(1)</script><b>bold</b> <img src=x onerror=y> a < b <3\r\nok\u0000'
    )
    expect(s).toBe('Hi bold  a < b <3\nok')
    expect(cleanLoreSource('<style>body{}</style>x<!-- c -->y')).toBe('xy')
  })

  it('caps the size and blanks to null', () => {
    expect(sanitizeLore('x'.repeat(LORE_MAX + 50))).toHaveLength(LORE_MAX)
    expect(sanitizeLore('  \n ')).toBe(null)
    expect(sanitizeLore(null)).toBe(null)
    expect(sanitizeLore('keep\n')).toBe('keep')
  })

  it('never produces raw HTML tokens', () => {
    const doc = parseLore('<div onclick="x">**hi**</div>')
    expect(JSON.stringify(doc)).not.toMatch(/<div|onclick/)
  })
})

describe('lore: links, plain text, excerpts', () => {
  const src =
    '# Saga\n\n[[person:p1|Erik]] sailed **west** with [[Astrid]].\n\n- [[event:ev1]]\n- [[era:er1|the Age]]\n\n[[person:p1|again]]'

  it('collects links from a parsed doc and from the raw source alike', () => {
    const a = loreLinks(parseLore(src)).map((r) => `${r.kind}:${r.id}`)
    expect(a).toEqual(['person:p1', 'name:Astrid', 'event:ev1', 'era:er1'])
    expect(scanLoreLinks(src).map((r) => `${r.kind}:${r.id}`)).toEqual(a)
    expect(scanLoreLinks(null)).toEqual([])
  })

  it('renders plain text and excerpts', () => {
    const resolve = (kind, id) => (kind === 'event' && id === 'ev1' ? 'Great Flood' : null)
    expect(loreToPlain(src, resolve)).toBe(
      'Saga\n\nErik sailed west with Astrid.\n\n• Great Flood\n\n• the Age\n\nagain'
    )
    expect(loreExcerpt(src, 200, resolve)).toBe(
      'Erik sailed west with Astrid. • Great Flood • the Age again'
    )
    expect(loreExcerpt('# Only a heading')).toBe('Only a heading')
    const long = loreExcerpt('word '.repeat(100), 30)
    expect(long.endsWith('…')).toBe(true)
    expect(long.length).toBeLessThanOrEqual(31)
  })

  it('finds the context of a mention', () => {
    const page =
      '# H\n\nIn the spring of that year the whole family packed up and [[person:p1|Erik]] led them over the mountains to the coast.'
    const ctx = mentionContext(page, (r) => r.kind === 'person' && r.id === 'p1', null, 30)
    expect(ctx.hit).toBe('Erik')
    expect(ctx.before.startsWith('…')).toBe(true)
    expect(ctx.before.endsWith('up and ')).toBe(true)
    expect(ctx.after).toBe(' led them over the mountains…')
    expect(mentionContext(page, (r) => r.id === 'zz')).toBe(null)
    expect(mentionContext('[[Astrid]]', (r) => r.kind === 'name')).toEqual({
      before: '',
      hit: 'Astrid',
      after: ''
    })
  })

  it('counts words, Latin and CJK', () => {
    expect(loreWordCount('**Two** words [[person:x|Erik Berg]]')).toBe(4)
    expect(loreWordCount('千丝万缕')).toBe(4)
  })

  it('builds link markup with clean labels', () => {
    expect(linkMarkup('person', 'p1', 'Erik [the] | Red\n')).toBe('[[person:p1|Erik the Red]]')
    expect(linkMarkup('era', 'e1')).toBe('[[era:e1]]')
  })
})

describe('lore: resolving and backlinks', () => {
  const lookup = buildLoreLookup({
    persons: [
      { id: 'p1', name: 'Erik Berg' },
      { id: 'p2', name: 'Astrid Berg' },
      { id: 'p3', name: 'Erik Lund' }
    ],
    events: [{ id: 'ev1', title: 'Great Flood' }],
    eras: [{ id: 'er1', name: 'Viking Age' }]
  })

  it('resolves ids, full names, unique first names; dead links are null', () => {
    expect(resolveRef({ kind: 'person', id: 'p1' }, lookup)).toEqual({ kind: 'person', id: 'p1' })
    expect(resolveRef({ kind: 'person', id: 'gone' }, lookup)).toBe(null)
    expect(resolveRef({ kind: 'name', id: 'astrid berg' }, lookup)).toEqual({
      kind: 'person',
      id: 'p2'
    })
    expect(resolveRef({ kind: 'name', id: 'Astrid' }, lookup)).toEqual({ kind: 'person', id: 'p2' })
    expect(resolveRef({ kind: 'name', id: 'Erik' }, lookup)).toBe(null) // ambiguous
    expect(resolveRef({ kind: 'name', id: 'Great Flood' }, lookup)).toEqual({
      kind: 'event',
      id: 'ev1'
    })
    expect(resolveRef({ kind: 'name', id: 'viking age' }, lookup)).toEqual({
      kind: 'era',
      id: 'er1'
    })
  })

  it('indexes who mentions whom, skipping self-mentions and non-lore traits', () => {
    const map = buildBacklinks({
      values: [
        {
          person_id: 'p1',
          field_id: 'lore',
          value: '[[person:p2]] and [[Astrid Berg]] and [[person:p1]]'
        },
        { person_id: 'p3', field_id: 'lore', value: 'Saw [[Great Flood]] with [[person:p2|her]]' },
        { person_id: 'p3', field_id: 'bio', value: '[[person:p1]]' }
      ],
      isLore: (id) => id === 'lore',
      events: [{ id: 'ev1', description: 'Drowned [[person:p1|Erik]]' }],
      eras: [{ id: 'er1', description: '' }],
      lookup
    })
    expect(map.get('person:p2')).toEqual([
      { from: 'person', id: 'p1', fieldId: 'lore' },
      { from: 'person', id: 'p3', fieldId: 'lore' }
    ])
    expect(map.get('person:p1')).toEqual([{ from: 'event', id: 'ev1' }])
    expect(map.get('event:ev1')).toEqual([{ from: 'person', id: 'p3', fieldId: 'lore' }])
  })
})

describe('lore: rewriting', () => {
  it('renames id links carrying the old name and the [[Name]] form', () => {
    const src =
      '[[person:p1|Erik]] / [[person:p1|the old man]] / [[Erik]] / [[erik|him]] / [[person:p2|Erik]]'
    expect(renameLoreLinks(src, 'p1', 'Erik', 'Eirik')).toBe(
      '[[person:p1|Eirik]] / [[person:p1|the old man]] / [[Eirik]] / [[Eirik|him]] / [[person:p2|Erik]]'
    )
    // someone else is still called Erik: the friendly form stays theirs
    expect(renameLoreLinks('[[Erik]]', 'p1', 'Erik', 'Eirik', true)).toBe('[[Erik]]')
    expect(renameLoreLinks(src, 'p1', 'Erik', 'Erik')).toBe(src)
  })

  it('remaps ids and leaves unknown ones alone', () => {
    const src = '[[person:a|A]] [[event:e]] [[era:r|R]] [[person:zz]] [[Name]]'
    const out = remapLoreIds(src, {
      person: new Map([['a', 'A2']]),
      event: new Map([['e', 'E2']]),
      era: new Map([['r', 'R2']])
    })
    expect(out).toBe('[[person:A2|A]] [[event:E2]] [[era:R2|R]] [[person:zz]] [[Name]]')
  })

  it('drops links to one target, keeping the label', () => {
    expect(dropLoreLinks('x [[person:a|Ann]] y [[person:a]] z', 'person', 'a', 'gone')).toBe(
      'x Ann y gone z'
    )
  })

  it('converts text ↔ markdown', () => {
    expect(textToLore('Line one\nLine two')).toBe('Line one\nLine two')
    expect(loreToText('**Bold** [[person:a|Ann]]')).toBe('Bold Ann')
    expect(loreToText('   ')).toBe(null)
  })
})

describe('lore: the markdown trait type', () => {
  const def = { id: 'd', type: 'markdown', label: 'Lore', config: {}, unit: '' }

  it('coerces and formats', () => {
    expect(coerceValue(def, '<script>x</script>**hi**')).toBe('**hi**')
    expect(coerceValue(def, '')).toBe(null)
    expect(formatValue(def, '# T\n\nA **long** tale of [[person:x|Erik]].')).toBe(
      'A long tale of Erik.'
    )
  })

  function makeDb() {
    const now = 't'
    const mkDef = (id, sys, type, slot = null) => ({
      id,
      project_id: 'P',
      label: id,
      type,
      config: {},
      locked: true,
      order: 0,
      has_timeframe: false,
      slot,
      slot_order: 0,
      icon: '',
      unit: '',
      sys,
      created_at: now,
      updated_at: now
    })
    const val = (id, person_id, field_id, value) => ({
      id,
      person_id,
      field_id,
      value,
      display_in_graph: false,
      timeframe: null,
      created_at: now,
      updated_at: now
    })
    return {
      persons: {
        a: { id: 'a', project_id: 'P', name: 'Erik' },
        b: { id: 'b', project_id: 'P', name: 'Astrid' }
      },
      field_defs: {
        name: mkDef('name', 'name', 'text', 'name'),
        bio: mkDef('bio', 'bio', 'markdown'),
        lore: mkDef('lore', '', 'markdown')
      },
      field_values: {
        v1: val('v1', 'a', 'name', 'Erik'),
        v2: val('v2', 'b', 'name', 'Astrid'),
        v3: val('v3', 'b', 'bio', 'Wed [[person:a|Erik]] — **twice**.'),
        v4: val('v4', 'b', 'lore', 'See [[Erik]] and [[person:a|my love]]')
      },
      events: {},
      eras: {}
    }
  }

  it('snapshots a markdown bio as plain text', () => {
    const db = makeDb()
    recomputeSnapshots(db, ['b'])
    expect(db.persons.b.bio).toBe('Wed Erik — twice.')
  })

  it('a rename rewrites the links that carry the old name, and re-snapshots', () => {
    const db = makeDb()
    db.field_values.v1.value = 'Eirik'
    recomputeSnapshots(db, ['a'])
    expect(db.persons.a.name).toBe('Eirik')
    expect(db.field_values.v3.value).toBe('Wed [[person:a|Eirik]] — **twice**.')
    expect(db.field_values.v4.value).toBe('See [[Eirik]] and [[person:a|my love]]')
    expect(db.persons.b.bio).toBe('Wed Eirik — twice.')
  })

  it('renameLinksInDb leaves other projects alone', () => {
    const db = makeDb()
    db.field_defs.bio.project_id = 'Q'
    db.persons.a.name = 'Eirik'
    const touched = renameLinksInDb(db, [{ person: db.persons.a, from: 'Erik', to: 'Eirik' }])
    expect(touched).toEqual(['b'])
    expect(db.field_values.v3.value).toContain('|Erik]]')
  })

  it('remapProjectLore rewrites trait values and chronicle descriptions', () => {
    const db = makeDb()
    db.events = { e1: { id: 'e1', project_id: 'P', description: 'with [[person:a]]' } }
    remapProjectLore(db, 'P', { person: new Map([['a', 'A2']]) })
    expect(db.field_values.v3.value).toContain('[[person:A2|Erik]]')
    expect(db.events.e1.description).toBe('with [[person:A2]]')
  })
})

describe('friendly editor source', () => {
  const lookup = buildLoreLookup({
    persons: [
      { id: 'a', name: 'Dorothy Anderson' },
      { id: 'b', name: 'Dorothy Anderson' },
      { id: 'c', name: 'Sarah Anderson' }
    ],
    events: [{ id: 'e1', title: 'The Harbour Fire' }],
    eras: [{ id: 'r1', name: 'The Long Winter' }]
  })

  it('shows names instead of ids and round-trips to the same ids', () => {
    const src =
      'In [[era:r1]], [[person:c|Sarah Anderson]] saw [[event:e1|The Harbour Fire]]. Again: [[person:c|Sarah Anderson]].'
    const { text, map } = toFriendlySource(src, lookup)
    expect(text).toBe(
      'In [[The Long Winter]], [[Sarah Anderson]] saw [[The Harbour Fire]]. Again: [[Sarah Anderson]].'
    )
    expect(text).not.toMatch(/person:|event:|era:/)
    expect(fromFriendlySource(text, map)).toBe(src)
    // an edited label keeps the id
    const edited = text.replace('[[Sarah Anderson]] saw', '[[Sarah Anderson|Sally]] saw')
    expect(fromFriendlySource(edited, map)).toContain('[[person:c|Sally]] saw')
  })

  it('two people with the same name keep their id form', () => {
    const src =
      '[[person:a|Dorothy Anderson]] met [[person:b|Dorothy Anderson]] and [[person:c|Sarah Anderson]]'
    const { text, map } = toFriendlySource(src, lookup)
    expect(text).toBe(
      '[[person:a|Dorothy Anderson]] met [[person:b|Dorothy Anderson]] and [[Sarah Anderson]]'
    )
    expect(fromFriendlySource(text, map)).toBe(src)
    // a pick of the second Dorothy while the first owns the key → id form
    const m2 = new Map()
    expect(friendlyLinkMarkup(m2, 'person', 'a', 'Dorothy Anderson')).toBe('[[Dorothy Anderson]]')
    expect(friendlyLinkMarkup(m2, 'person', 'a', 'Dorothy Anderson')).toBe('[[Dorothy Anderson]]')
    expect(friendlyLinkMarkup(m2, 'person', 'b', 'Dorothy Anderson')).toBe(
      '[[person:b|Dorothy Anderson]]'
    )
    expect(fromFriendlySource('[[Dorothy Anderson]]', m2)).toBe('[[person:a|Dorothy Anderson]]')
  })

  it('a renamed person keeps their id even when someone else now has the old name', () => {
    // a was "Eirik" when the link was written; a is now "Erik" and b took "Eirik"
    const lk = buildLoreLookup({
      persons: [
        { id: 'a', name: 'Erik' },
        { id: 'b', name: 'Eirik' }
      ]
    })
    const { text, map } = toFriendlySource('Ask [[person:a|Eirik]].', lk)
    expect(text).toBe('Ask [[Eirik]].')
    expect(fromFriendlySource(text, map)).toBe('Ask [[person:a|Eirik]].')
  })

  it('leaves by-name links, unknown keys and clashing keys alone', () => {
    const src =
      '[[Sarah Anderson]] and [[person:c|Sarah Anderson]] and [[person:gone]] and [[Nobody]]'
    const { text, map } = toFriendlySource(src, lookup)
    expect(text).toBe(src)
    expect(fromFriendlySource(text, map)).toBe(src)
    expect(fromFriendlySource('[[Someone new]]', map)).toBe('[[Someone new]]')
  })
})
