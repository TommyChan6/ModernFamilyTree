// The Documentation page's table of contents — pure data + helpers, no i18n,
// no store (tests/docsCatalog.test.js).
//
// Text lives in the locales under `docs.topics.<id>`:
//   { title, summary, sections: { <sectionId>: { title, body?, steps?, tips?, keys? } } }
// body / steps / tips are string arrays; keys is an array of [keys, what].
// Strings may carry a tiny inline markup (parseInline):
//   **bold**   `Ctrl+K` (a key cap)   [[topic]] / [[topic#section|link text]]
//
// A topic may name a "Try it" target: a view to switch to, or an app action
// the page knows how to run (DocsPage.vue `TRY_ACTIONS`).

export type DocTry = { view: string } | { action: string }

export interface DocTopic {
  id: string
  chapter: string
  /** A UiIcon name. */
  icon: string
  /** Section ids in reading order (each needs docs.topics.<id>.sections.<sid>). */
  sections: string[]
  related?: string[]
  try?: DocTry
  /** Needs Advanced mode / Labs to be visible in the app. */
  advanced?: boolean
}

export interface DocChapter {
  id: string
  icon: string
}

export const DOC_CHAPTERS: DocChapter[] = [
  { id: 'start', icon: 'compass' },
  { id: 'views', icon: 'layout-dashboard' },
  { id: 'insight', icon: 'telescope' },
  { id: 'custom', icon: 'paintbrush' },
  { id: 'account', icon: 'user-round' }
]

export const DOC_TOPICS: DocTopic[] = [
  // ── Getting started ──────────────────────────────────────────────────────
  {
    id: 'welcome',
    chapter: 'start',
    icon: 'compass',
    sections: ['tour', 'modes', 'help'],
    related: ['projects', 'people', 'shortcuts']
  },
  {
    id: 'projects',
    chapter: 'start',
    icon: 'folder-tree',
    sections: ['create', 'rename', 'files', 'present'],
    related: ['undo', 'export', 'fingerprint'],
    try: { action: 'projectsPage' }
  },
  {
    id: 'people',
    chapter: 'start',
    icon: 'user-round',
    sections: ['add', 'form', 'profile', 'folders', 'delete'],
    related: ['relationships', 'traits', 'tags'],
    try: { action: 'newPerson' }
  },
  {
    id: 'media',
    chapter: 'start',
    icon: 'paperclip',
    sections: ['attach', 'play', 'manage', 'storage'],
    related: ['people', 'chronicle', 'account']
  },
  {
    id: 'lore',
    chapter: 'start',
    icon: 'book-open',
    sections: ['write', 'links', 'read'],
    related: ['people', 'traits', 'chronicle']
  },
  {
    id: 'relationships',
    chapter: 'start',
    icon: 'relationships',
    sections: ['link', 'view', 'ended', 'siblings'],
    related: ['rel-types', 'dynamics', 'kinship'],
    try: { view: 'relationships' }
  },
  {
    id: 'undo',
    chapter: 'start',
    icon: 'undo-2',
    sections: ['undo', 'arrange', 'save'],
    related: ['projects', 'shortcuts']
  },
  {
    id: 'shortcuts',
    chapter: 'start',
    icon: 'keyboard',
    sections: ['menus', 'palette', 'global', 'graph', 'timeline'],
    related: ['settings', 'graph-edit'],
    try: { action: 'palette' }
  },

  // ── The views ────────────────────────────────────────────────────────────
  {
    id: 'graph',
    chapter: 'views',
    icon: 'graph',
    sections: ['navigate', 'select', 'layouts', 'fan', 'refresh', 'tilt', 'lanes'],
    related: ['graph-edit', 'scenes', 'style-studio'],
    try: { view: 'graph' }
  },
  {
    id: 'graph-edit',
    chapter: 'views',
    icon: 'wand-sparkles',
    sections: ['wheel', 'marquee', 'pin', 'shape'],
    related: ['graph', 'relationships', 'shortcuts'],
    try: { view: 'graph' }
  },
  {
    id: 'scenes',
    chapter: 'views',
    icon: 'layers',
    sections: ['what', 'manage'],
    related: ['graph', 'groups', 'timeline']
  },
  {
    id: 'timeline',
    chapter: 'views',
    icon: 'timeline',
    sections: ['read', 'modes', 'edit', 'wheel', 'camera'],
    related: ['time-travel', 'chronicle', 'scenes'],
    try: { view: 'timeline' }
  },
  {
    id: 'groups',
    chapter: 'views',
    icon: 'groups',
    sections: ['what', 'zones', 'manage', 'wheel'],
    related: ['tags', 'scenes', 'auras'],
    try: { view: 'groups' }
  },
  {
    id: 'directory',
    chapter: 'views',
    icon: 'directory',
    sections: ['browse', 'filter', 'mediums'],
    related: ['sheet', 'people', 'traits'],
    try: { view: 'directory' }
  },
  {
    id: 'sheet',
    chapter: 'views',
    icon: 'sheet',
    sections: ['edit', 'paste', 'columns'],
    related: ['directory', 'traits'],
    try: { view: 'directory' }
  },
  {
    id: 'map',
    chapter: 'views',
    icon: 'map',
    sections: ['make', 'people', 'time', 'tools'],
    related: ['chronicle', 'time-travel'],
    try: { view: 'map' }
  },
  {
    id: 'character',
    chapter: 'views',
    icon: 'character',
    sections: ['create', 'styles'],
    related: ['settings', 'people'],
    try: { view: 'character' },
    advanced: true
  },

  // ── Understanding your family ────────────────────────────────────────────
  {
    id: 'kinship',
    chapter: 'insight',
    icon: 'kinship',
    sections: ['lens', 'walk', 'names', 'dna'],
    related: ['trace', 'relationships'],
    try: { view: 'graph' }
  },
  {
    id: 'trace',
    chapter: 'insight',
    icon: 'route',
    sections: ['how', 'picker', 'read'],
    related: ['kinship', 'graph'],
    try: { view: 'graph' }
  },
  {
    id: 'time-travel',
    chapter: 'insight',
    icon: 'hourglass',
    sections: ['slider', 'census'],
    related: ['timeline', 'chronicle', 'projects#present']
  },
  {
    id: 'chronicle',
    chapter: 'insight',
    icon: 'chronicle',
    sections: ['eras', 'events', 'where'],
    related: ['timeline', 'map', 'time-travel']
  },
  {
    id: 'calendars',
    chapter: 'insight',
    icon: 'calendar-days',
    sections: ['create', 'eras', 'dates', 'display', 'delete'],
    related: ['chronicle', 'timeline', 'time-travel']
  },
  {
    id: 'dynamics',
    chapter: 'insight',
    icon: 'thermometer',
    sections: ['feeling', 'lens'],
    related: ['rel-types', 'relationships']
  },
  {
    id: 'sources',
    chapter: 'insight',
    icon: 'library',
    sections: ['cite', 'confidence', 'library', 'lens', 'timeline'],
    related: ['traits', 'relationships', 'timeline'],
    try: { view: 'graph' }
  },
  {
    id: 'loops',
    chapter: 'insight',
    icon: 'orbit',
    sections: ['what', 'look'],
    related: ['graph', 'kinship']
  },
  {
    id: 'anomalies',
    chapter: 'insight',
    icon: 'infinity',
    sections: ['what', 'kinds', 'create', 'graph', 'timeline', 'age'],
    related: ['graph', 'timeline', 'loops'],
    try: { view: 'graph' }
  },
  {
    id: 'tag-clusters',
    chapter: 'insight',
    icon: 'magnet',
    sections: ['strip', 'layouts'],
    related: ['tags', 'groups', 'physics'],
    try: { view: 'graph' }
  },
  {
    id: 'fingerprint',
    chapter: 'insight',
    icon: 'fingerprint',
    sections: ['what', 'read'],
    related: ['projects'],
    try: { action: 'fingerprint' }
  },

  // ── Make it yours ────────────────────────────────────────────────────────
  {
    id: 'traits',
    chapter: 'custom',
    icon: 'list-checks',
    sections: ['what', 'kinds', 'slots', 'types', 'timeframes', 'reshape'],
    related: ['people', 'sheet', 'auras']
  },
  {
    id: 'tags',
    chapter: 'custom',
    icon: 'tags',
    sections: ['what', 'types', 'filter', 'smart'],
    related: ['groups', 'auras', 'directory']
  },
  {
    id: 'rel-types',
    chapter: 'custom',
    icon: 'git-fork',
    sections: ['registry', 'weight', 'roles'],
    related: ['relationships', 'dynamics'],
    try: { view: 'relationships' }
  },
  {
    id: 'style-studio',
    chapter: 'custom',
    icon: 'style',
    sections: ['layers', 'chapters', 'surfaces', 'picture', 'sides', 'breath', 'search'],
    related: ['themes', 'auras', 'graph'],
    try: { action: 'styleStudio' }
  },
  {
    id: 'physics',
    chapter: 'custom',
    icon: 'atom',
    sections: ['forces', 'help'],
    related: ['style-studio', 'graph', 'tag-clusters'],
    try: { action: 'styleStudio' }
  },
  {
    id: 'auras',
    chapter: 'custom',
    icon: 'sparkles',
    sections: ['what', 'rules', 'pieces'],
    related: ['tags', 'traits', 'style-studio']
  },
  {
    id: 'themes',
    chapter: 'custom',
    icon: 'sun-moon',
    sections: ['themes', 'accent', 'icons'],
    related: ['style-studio', 'settings']
  },
  {
    id: 'name-gen',
    chapter: 'custom',
    icon: 'dices',
    sections: ['how', 'sources'],
    related: ['people']
  },

  // ── Sharing & account ────────────────────────────────────────────────────
  {
    id: 'browse',
    chapter: 'account',
    icon: 'browse',
    sections: ['explore', 'access', 'visit'],
    related: ['projects', 'export'],
    try: { action: 'browse' }
  },
  {
    id: 'export',
    chapter: 'account',
    icon: 'file-down',
    sections: ['image', 'file'],
    related: ['projects', 'browse']
  },
  {
    id: 'account',
    chapter: 'account',
    icon: 'user-cog',
    sections: ['profile', 'plans'],
    related: ['settings', 'projects'],
    try: { action: 'userPage' }
  },
  {
    id: 'settings',
    chapter: 'account',
    icon: 'settings',
    sections: ['general', 'language', 'access'],
    related: ['themes', 'shortcuts'],
    try: { action: 'settings' }
  }
]

const BY_ID = new Map(DOC_TOPICS.map((t) => [t.id, t]))

export function topicById(id: string): DocTopic | null {
  return BY_ID.get(id) || null
}

export function topicsOf(chapter: string): DocTopic[] {
  return DOC_TOPICS.filter((t) => t.chapter === chapter)
}

/** 'graph#layouts' → { topic: 'graph', section: 'layouts' }; unknown → null topic. */
export function splitTopicRef(ref: string): { topic: string | null; section: string | null } {
  const [id, sec] = String(ref || '').split('#')
  const t = BY_ID.get(id)
  if (!t) return { topic: null, section: null }
  return { topic: t.id, section: sec && t.sections.includes(sec) ? sec : null }
}

/** Reading order neighbours (chapter order, then topic order). */
export function neighbours(id: string): { prev: DocTopic | null; next: DocTopic | null } {
  const order = DOC_CHAPTERS.flatMap((c) => topicsOf(c.id))
  const i = order.findIndex((t) => t.id === id)
  if (i < 0) return { prev: null, next: null }
  return { prev: order[i - 1] || null, next: order[i + 1] || null }
}

/** The docs topic that explains a workspace view. */
export const VIEW_TOPIC: Record<string, string> = {
  graph: 'graph',
  directory: 'directory',
  relationships: 'relationships',
  timeline: 'timeline',
  groups: 'groups',
  map: 'map',
  character: 'character'
}

// ── Inline markup ────────────────────────────────────────────────────────────

export type InlineToken =
  | { t: 'text'; v: string }
  | { t: 'b'; v: string }
  | { t: 'kbd'; v: string }
  | { t: 'link'; v: string; to: string }

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[\[([a-z0-9#-]+)(?:\|([^\]]+))?\]\]/g

/** Split a docs string into text / bold / key-cap / topic-link tokens. A link
 *  without its own text gets '' as `v` (the page fills in the topic title). */
export function parseInline(src: string): InlineToken[] {
  const out: InlineToken[] = []
  const s = String(src ?? '')
  let last = 0
  for (const m of s.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push({ t: 'text', v: s.slice(last, at) })
    if (m[1] != null) out.push({ t: 'b', v: m[1] })
    else if (m[2] != null) out.push({ t: 'kbd', v: m[2] })
    else out.push({ t: 'link', v: m[4] ?? '', to: m[3] })
    last = at + m[0].length
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) })
  return out
}

/** The plain reading text of a docs string (markup removed). */
export function plainText(src: string, linkTitle?: (to: string) => string): string {
  return parseInline(src)
    .map((tk) =>
      tk.t === 'link' ? tk.v || (typeof linkTitle === 'function' ? linkTitle(tk.to) : tk.to) : tk.v
    )
    .join('')
}

/** Every [[link]] target in a docs string. */
export function linkTargets(src: string): string[] {
  return parseInline(src)
    .filter((tk): tk is Extract<InlineToken, { t: 'link' }> => tk.t === 'link')
    .map((tk) => tk.to)
}

// ── Search ───────────────────────────────────────────────────────────────────

export interface DocText {
  title: string
  summary: string
  /** One entry per section: its title + all its readable text. */
  sections: { id: string; title: string; text: string }[]
}

export interface DocHit {
  topic: string
  /** The section the best match is in (null = title/summary). */
  section: string | null
  score: number
  /** A short excerpt around the match (plain text). */
  excerpt: string
}

export function foldText(s: string): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/**
 * Rank topics for a query. Every query word must appear somewhere in the
 * topic; title hits weigh most, then section titles, summary, then body text.
 * CJK queries match as substrings (no word splitting needed).
 */
export function searchDocs(
  query: string,
  textOf: (id: string) => DocText,
  { limit = 20 } = {}
): DocHit[] {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits: DocHit[] = []
  for (const topic of DOC_TOPICS) {
    const tx = textOf(topic.id)
    const title = foldText(tx.title)
    const summary = foldText(tx.summary)
    const secs = tx.sections.map((s) => ({ ...s, ft: foldText(s.title), fx: foldText(s.text) }))
    let score = 0
    let best: { id: string | null; w: number; text: string } = {
      id: null,
      w: 0,
      text: tx.summary
    }
    let all = true
    for (const w of words) {
      let found = false
      if (title.includes(w)) {
        score += title.startsWith(w) ? 14 : 10
        found = true
      }
      if (summary.includes(w)) {
        score += 4
        found = true
      }
      for (const s of secs) {
        let sw = 0
        if (s.ft.includes(w)) sw += 6
        if (s.fx.includes(w)) sw += 1 + Math.min(2, s.fx.split(w).length - 2)
        if (sw) {
          found = true
          score += sw
          if (sw > best.w) best = { id: s.id, w: sw, text: s.text }
        }
      }
      if (!found) {
        all = false
        break
      }
    }
    if (!all || !score) continue
    hits.push({
      topic: topic.id,
      section: best.id,
      score,
      excerpt: excerptAround(best.text, words[0])
    })
  }
  hits.sort((a, b) => b.score - a.score || a.topic.localeCompare(b.topic))
  return hits.slice(0, limit)
}

/** ~140 characters of `text` around the first occurrence of `word`. */
export function excerptAround(text: string, word: string, span = 140): string {
  const plain = String(text ?? '')
  if (plain.length <= span) return plain
  const at = foldText(plain).indexOf(foldText(word))
  if (at < 0) return plain.slice(0, span).trimEnd() + '…'
  const start = Math.max(0, at - Math.floor(span / 3))
  const end = Math.min(plain.length, start + span)
  return (start > 0 ? '…' : '') + plain.slice(start, end).trim() + (end < plain.length ? '…' : '')
}
