// Lore pages — the `markdown` trait type's pure core. No store, DOM or
// platform dependency (like fields.ts / chronicle.ts), shared by the channel
// handlers (coerce, snapshots, rename + id remapping) and the renderer
// (components/lore/: the editor, the reader, backlinks).
//
// A SAFE Markdown subset → a small token tree that Vue components render as
// elements — never HTML. Supported: # headings (three levels), paragraphs
// (single newlines are line breaks, so converted plain-text bios read the
// same), **bold**, *italic*, ~~struck~~, `code`, - / 1. lists (nested by
// indent), > quotes, --- rules, [text](https://…) external links (http/https
// only; anything else keeps its text and loses the link) and bare https URLs,
// plus INTERNAL links:
//   [[person:<id>|text]]  [[event:<id>|text]]  [[era:<id>|text]]
//   [[Name]] / [[Name|text]]  — the friendly form, resolved by name at read time.
// Raw HTML is stripped on store (sanitizeLore) and again on parse.
//
// Links picked in the editor store ids, so they survive renames; their label
// is the name at pick time, which `renameLoreLinks` keeps in step when the
// person is renamed (fields.ts recomputeSnapshots). Copies/imports remap the
// ids (`remapLoreIds`, dbCore copyProjectInto). Links to deleted things are
// left in the text and read as dead links (undo brings them back to life).

import type { DB, Person } from './types'

export const LORE_MAX = 100_000
/** Nesting cap for quotes / lists, and for inline emphasis. */
const MAX_DEPTH = 4
const MAX_INLINE_DEPTH = 6
const MAX_REF = 300

export type LoreRefKind = 'person' | 'event' | 'era'

export type LoreInline =
  | { t: 'text'; v: string }
  | { t: 'br' }
  | { t: 'strong' | 'em' | 'del'; c: LoreInline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: LoreInline[] }
  /** kind 'name' = the friendly [[Name]] form; `id` is then the name. */
  | { t: 'ref'; kind: LoreRefKind | 'name'; id: string; label: string }

export type LoreBlock =
  | { t: 'h'; level: 1 | 2 | 3; c: LoreInline[] }
  | { t: 'p'; c: LoreInline[] }
  | { t: 'list'; ordered: boolean; start: number; items: LoreBlock[][] }
  | { t: 'quote'; c: LoreBlock[] }
  | { t: 'hr' }

export interface LoreDoc {
  blocks: LoreBlock[]
}

export type LoreRef = Extract<LoreInline, { t: 'ref' }>

// ── Sanitizing ───────────────────────────────────────────────────────────────

// Whole dangerous elements (content included), then any other tag. "a < b"
// and "<3" survive: a tag needs a letter right after the "<" and a closing ">".
const RE_DANGER = /<(script|style|iframe|object|embed|template|noscript)\b[\s\S]*?(<\/\1\s*>|$)/gi
const RE_TAG = /<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^<>]*)?\/?>/g
const RE_COMMENT = /<!--[\s\S]*?(-->|$)/g
// eslint-disable-next-line no-control-regex
const RE_CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g

/** Normalize raw lore source: newlines, tabs, control chars, HTML stripped,
 *  capped at LORE_MAX. Never throws. */
export function cleanLoreSource(raw: unknown): string {
  if (raw == null) return ''
  let s = String(raw)
  if (s.length > LORE_MAX * 2) s = s.slice(0, LORE_MAX * 2)
  s = s.replace(/\r\n?/g, '\n').replace(RE_CTRL, '')
  if (s.includes('<')) s = s.replace(RE_COMMENT, '').replace(RE_DANGER, '').replace(RE_TAG, '')
  if (s.length > LORE_MAX) s = s.slice(0, LORE_MAX)
  return s
}

/** The stored value of a markdown trait: cleaned source, trailing whitespace
 *  trimmed; blank → null (the universal "not set"). */
export function sanitizeLore(raw: unknown): string | null {
  const s = cleanLoreSource(raw).replace(/\s+$/, '')
  return s.trim() === '' ? null : s
}

/** An external link target, or null when it isn't a plain http(s) URL. */
export function safeUrl(raw: string): string | null {
  const url = String(raw || '').trim()
  if (!/^https?:\/\/[^\s<>"'`]+$/i.test(url)) return null
  return url
}

// ── Internal link syntax ─────────────────────────────────────────────────────

const RE_REF_TARGET = /^(person|event|era):([A-Za-z0-9_-]{1,80})$/
const RE_REF_ANY = /\[\[([^[\]\n]{1,300})\]\]/g

/** Parse the inside of a [[…]] link, or null when it isn't one. */
export function parseRef(inner: string): LoreRef | null {
  if (!inner || inner.length > MAX_REF) return null
  const bar = inner.indexOf('|')
  const target = (bar < 0 ? inner : inner.slice(0, bar)).trim()
  const label = bar < 0 ? '' : inner.slice(bar + 1).trim()
  const m = RE_REF_TARGET.exec(target)
  if (m) return { t: 'ref', kind: m[1] as LoreRefKind, id: m[2], label }
  if (!target || target.length > 120) return null
  return { t: 'ref', kind: 'name', id: target, label }
}

/** Text safe to put inside a [[…|label]] (no brackets, bars or newlines). */
export function cleanLinkLabel(label: string): string {
  return String(label || '')
    .replace(/[[\]|\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

/** The markup for an internal link, as the editor's autocomplete inserts it. */
export function linkMarkup(kind: LoreRefKind, id: string, label = ''): string {
  const l = cleanLinkLabel(label)
  return `[[${kind}:${id}${l ? '|' + l : ''}]]`
}

// ── Block parser ─────────────────────────────────────────────────────────────

const RE_HEAD = /^ {0,3}(#{1,6})[ ]+(.*?)(?:[ ]+#+)?[ ]*$/
const RE_HR = /^ {0,3}([-*_])(?:[ ]*\1){2,}[ ]*$/
const RE_QUOTE = /^ {0,3}>[ ]?(.*)$/
const RE_ITEM = /^( *)([-*+]|(\d{1,9})[.)])(?: +(.*)|$)/

const indentOf = (line: string): number => line.length - line.trimStart().length

function isBlockStart(line: string): boolean {
  return RE_HEAD.test(line) || RE_HR.test(line) || RE_QUOTE.test(line) || RE_ITEM.test(line)
}

/** Parse lore source into blocks. Linear in the source length. */
export function parseLore(src: unknown): LoreDoc {
  const text = cleanLoreSource(src).replace(/\t/g, '    ')
  return { blocks: parseBlocks(text.split('\n'), 0) }
}

function parseBlocks(lines: string[], depth: number): LoreBlock[] {
  const out: LoreBlock[] = []
  let para: string[] = []
  const flush = (): void => {
    if (para.length) out.push({ t: 'p', c: parseInline(para.join('\n')) })
    para = []
  }
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      flush()
      i++
      continue
    }
    let m: RegExpExecArray | null
    if ((m = RE_HEAD.exec(line))) {
      flush()
      out.push({ t: 'h', level: Math.min(3, m[1].length) as 1 | 2 | 3, c: parseInline(m[2]) })
      i++
      continue
    }
    if (RE_HR.test(line)) {
      flush()
      out.push({ t: 'hr' })
      i++
      continue
    }
    if (RE_QUOTE.test(line)) {
      flush()
      const inner: string[] = []
      while (i < lines.length && (m = RE_QUOTE.exec(lines[i]))) {
        inner.push(m[1])
        i++
      }
      out.push(
        depth >= MAX_DEPTH
          ? { t: 'p', c: parseInline(inner.join('\n')) }
          : { t: 'quote', c: parseBlocks(inner, depth + 1) }
      )
      continue
    }
    m = RE_ITEM.exec(line)
    // A list may interrupt a paragraph only when it's a bullet or starts at 1
    // (so "1990. The flood…" mid-paragraph stays prose).
    if (m && (!para.length || !m[3] || m[3] === '1') && (m[4] ?? '').trim() !== '') {
      flush()
      if (depth >= MAX_DEPTH) {
        para.push(line)
        i++
        continue
      }
      i = parseList(lines, i, depth, out)
      continue
    }
    para.push(line)
    i++
  }
  flush()
  return out
}

function parseList(lines: string[], start: number, depth: number, out: LoreBlock[]): number {
  const first = RE_ITEM.exec(lines[start]) as RegExpExecArray
  const indent = first[1].length
  const ordered = first[3] != null
  const list: LoreBlock & { t: 'list' } = {
    t: 'list',
    ordered,
    start: ordered ? Math.min(Number(first[3]), 999_999_999) : 1,
    items: []
  }
  let cur: string[] | null = null
  let contentIndent = 0
  const sameKind = (m: RegExpExecArray | null): boolean =>
    !!m && m[1].length <= indent + 1 && (m[3] != null) === ordered
  let i = start
  while (i < lines.length) {
    const line = lines[i]
    const m = RE_ITEM.exec(line)
    if (m && m[1].length <= indent + 1) {
      if (!sameKind(m)) break
      if (cur) list.items.push(parseBlocks(cur, depth + 1))
      cur = [m[4] ?? '']
      contentIndent = m[1].length + m[2].length + 1
      i++
      continue
    }
    if (!line.trim()) {
      // A blank line keeps the list going only if the next text is a sibling
      // item or indented under the current one.
      let j = i + 1
      while (j < lines.length && !lines[j].trim()) j++
      if (j < lines.length) {
        const next = lines[j]
        if (sameKind(RE_ITEM.exec(next)) || indentOf(next) > indent) {
          cur?.push('')
          i++
          continue
        }
      }
      break
    }
    if (indentOf(line) > indent) {
      const cut = Math.min(contentIndent, indentOf(line))
      cur?.push(line.slice(cut))
      i++
      continue
    }
    // Lazy continuation: unindented prose right under an item belongs to it.
    if (cur && cur[cur.length - 1] !== '' && !isBlockStart(line)) {
      cur.push(line)
      i++
      continue
    }
    break
  }
  if (cur) list.items.push(parseBlocks(cur, depth + 1))
  out.push(list)
  return i
}

// ── Inline parser ────────────────────────────────────────────────────────────

const PUNCT = '\\`*_{}[]()#+-.!|~>'
const isSpace = (c: string | undefined): boolean => c == null || /\s/.test(c)
const isWord = (c: string | undefined): boolean => c != null && /[\p{L}\p{N}]/u.test(c)

/** The ")" closing a link target (balanced inner parentheses), or -1. Gives
 *  up at a newline or after 2 000 chars. */
function closingParen(s: string, from: number): number {
  let depth = 0
  const stop = Math.min(s.length, from + 2000)
  for (let j = from; j < stop; j++) {
    const c = s[j]
    if (c === '\n') return -1
    if (c === '(') depth++
    else if (c === ')') {
      if (depth === 0) return j
      depth--
    }
  }
  return -1
}

/** Parse inline markup (one paragraph / heading / item line). */
export function parseInline(s: string, depth = 0): LoreInline[] {
  if (depth > MAX_INLINE_DEPTH) return s ? [{ t: 'text', v: s }] : []
  const out: LoreInline[] = []
  let buf = ''
  const pushText = (): void => {
    if (buf) out.push({ t: 'text', v: buf })
    buf = ''
  }
  // Smallest start index from which a search for a closer has already failed
  // — later searches from there or beyond fail too, so pathological input
  // ("* * * * …") stays linear instead of rescanning to the end per opener.
  const miss = new Map<string, number>()
  const findClose = (d: string, from: number, ok: (j: number) => boolean): number => {
    const known = miss.get(d)
    if (known !== undefined && from >= known) return -1
    let j = s.indexOf(d, from)
    while (j !== -1 && !ok(j)) j = s.indexOf(d, j + 1)
    if (j === -1) miss.set(d, Math.min(from, known ?? Infinity))
    return j
  }

  let i = 0
  while (i < s.length) {
    const ch = s[i]

    if (ch === '\\' && i + 1 < s.length && PUNCT.includes(s[i + 1])) {
      buf += s[i + 1]
      i += 2
      continue
    }
    if (ch === '\n') {
      pushText()
      out.push({ t: 'br' })
      i++
      continue
    }
    if (ch === '`') {
      let n = 1
      while (s[i + n] === '`') n++
      const ticks = '`'.repeat(n)
      const end = findClose(ticks, i + n, (j) => s[j + n] !== '`' && s[j - 1] !== '`')
      if (end > i + n - 1) {
        pushText()
        let code = s.slice(i + n, end).replace(/\n/g, ' ')
        if (code.length > 2 && code[0] === ' ' && code[code.length - 1] === ' ') {
          code = code.slice(1, -1)
        }
        out.push({ t: 'code', v: code })
        i = end + n
        continue
      }
      buf += ticks
      i += n
      continue
    }
    if (ch === '[' && s[i + 1] === '[') {
      const end = s.indexOf(']]', i + 2)
      if (end !== -1 && end - i - 2 <= MAX_REF) {
        const inner = s.slice(i + 2, end)
        const ref = inner.includes('\n') || inner.includes('[') ? null : parseRef(inner)
        if (ref) {
          pushText()
          out.push(ref)
          i = end + 2
          continue
        }
      }
      buf += '[['
      i += 2
      continue
    }
    if (ch === '[') {
      const close = findClose(']', i + 1, (j) => s[j - 1] !== '\\' && s[j + 1] === '(')
      const paren = close === -1 ? -1 : closingParen(s, close + 2)
      const label = close === -1 ? '' : s.slice(i + 1, close)
      if (close !== -1 && paren !== -1 && !label.includes('\n') && !label.includes('[')) {
        const target = s.slice(close + 2, paren)
        if (!target.includes('\n')) {
          pushText()
          const href = safeUrl(target)
          const kids = parseInline(label, depth + 1)
          if (href) out.push({ t: 'link', href, c: kids.length ? kids : [{ t: 'text', v: href }] })
          else out.push(...kids) // unsafe target (javascript:, data:, …): text only
          i = paren + 1
          continue
        }
      }
      buf += ch
      i++
      continue
    }
    if (ch === '*' || ch === '_' || ch === '~') {
      let run = 1
      while (s[i + run] === ch && run < 3) run++
      const next = s[i + run]
      const prev = s[i - 1]
      const opens = !isSpace(next) && (ch !== '_' || !isWord(prev)) && (ch !== '~' || run >= 2)
      if (opens) {
        const size = ch === '~' ? 2 : run
        const d = ch.repeat(size)
        const okClose = (j: number): boolean =>
          j > i + size &&
          !isSpace(s[j - 1]) &&
          (ch !== '_' || !isWord(s[j + size])) &&
          (size !== 1 || (s[j + 1] !== ch && s[j - 1] !== ch))
        const end = findClose(d, i + size, okClose)
        if (end !== -1) {
          pushText()
          const kids = parseInline(s.slice(i + size, end), depth + 1)
          if (ch === '~') out.push({ t: 'del', c: kids })
          else if (size === 3) out.push({ t: 'strong', c: [{ t: 'em', c: kids }] })
          else out.push({ t: size === 2 ? 'strong' : 'em', c: kids })
          i = end + size
          continue
        }
      }
      buf += ch.repeat(run)
      i += run
      continue
    }
    if (
      ch === 'h' &&
      (i === 0 || /[\s(]/.test(s[i - 1])) &&
      /^https?:\/\//i.test(s.slice(i, i + 8))
    ) {
      let j = i
      while (j < s.length && !/[\s<>"'`]/.test(s[j])) j++
      while (j > i && /[.,;:!?)\]]/.test(s[j - 1])) j--
      const href = safeUrl(s.slice(i, j))
      if (href && j - i > 8) {
        pushText()
        out.push({ t: 'link', href, c: [{ t: 'text', v: href.replace(/^https?:\/\//i, '') }] })
        i = j
        continue
      }
    }
    buf += ch
    i++
  }
  pushText()
  return out
}

// ── Walking the tree ─────────────────────────────────────────────────────────

function walkInline(nodes: LoreInline[], fn: (n: LoreInline) => void): void {
  for (const n of nodes) {
    fn(n)
    if ('c' in n) walkInline(n.c, fn)
  }
}

function walkBlocks(blocks: LoreBlock[], fn: (n: LoreInline) => void): void {
  for (const b of blocks) {
    if (b.t === 'h' || b.t === 'p') walkInline(b.c, fn)
    else if (b.t === 'quote') walkBlocks(b.c, fn)
    else if (b.t === 'list') for (const item of b.items) walkBlocks(item, fn)
  }
}

const refKey = (r: { kind: string; id: string }): string =>
  r.kind + ':' + (r.kind === 'name' ? r.id.toLowerCase() : r.id)

/** Every internal link in a parsed page, deduplicated, in reading order. */
export function loreLinks(doc: LoreDoc): LoreRef[] {
  const seen = new Set<string>()
  const out: LoreRef[] = []
  walkBlocks(doc.blocks, (n) => {
    if (n.t !== 'ref') return
    const k = refKey(n)
    if (seen.has(k)) return
    seen.add(k)
    out.push(n)
  })
  return out
}

/** The fast path for backlink indexes: a regex scan of the raw source (no
 *  full parse; a [[…]] inside a code span counts too). */
export function scanLoreLinks(src: unknown): LoreRef[] {
  const s = typeof src === 'string' ? src : ''
  if (!s.includes('[[')) return []
  const seen = new Set<string>()
  const out: LoreRef[] = []
  for (const m of s.matchAll(RE_REF_ANY)) {
    const ref = parseRef(m[1])
    if (!ref) continue
    const k = refKey(ref)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(ref)
  }
  return out
}

// ── Plain text ───────────────────────────────────────────────────────────────

/** Name for a link without a label (and for the [[Name]] form). */
export type LoreResolve = (kind: LoreRefKind, id: string) => string | null | undefined

function inlinePlain(nodes: LoreInline[], resolve?: LoreResolve): string {
  let s = ''
  for (const n of nodes) {
    if (n.t === 'text' || n.t === 'code') s += n.v
    else if (n.t === 'br') s += '\n'
    else if (n.t === 'ref') {
      s += n.label || (n.kind === 'name' ? n.id : (resolve?.(n.kind, n.id) ?? '')) || ''
    } else s += inlinePlain(n.c, resolve)
  }
  return s
}

function blocksPlain(
  blocks: LoreBlock[],
  resolve: LoreResolve | undefined,
  headings: boolean
): string[] {
  const out: string[] = []
  for (const b of blocks) {
    if (b.t === 'h') {
      if (headings) out.push(inlinePlain(b.c, resolve))
    } else if (b.t === 'p') out.push(inlinePlain(b.c, resolve))
    else if (b.t === 'quote') out.push(...blocksPlain(b.c, resolve, headings))
    else if (b.t === 'list') {
      b.items.forEach((item, k) => {
        const lead = b.ordered ? `${b.start + k}. ` : '• '
        out.push(lead + blocksPlain(item, resolve, headings).join(' '))
      })
    }
  }
  return out.filter((x) => x.trim() !== '')
}

/** The whole page as plain text (paragraphs separated by a blank line) —
 *  what the legacy `bio` snapshot column and the scroll profile read. */
export function loreToPlain(src: unknown, resolve?: LoreResolve): string {
  if (src == null || src === '') return ''
  return blocksPlain(parseLore(src).blocks, resolve, true).join('\n\n')
}

/** A one-line excerpt for chips, Sheet cells and graph labels: prose first
 *  (headings only when there is nothing else), whitespace collapsed, cut on
 *  a word boundary with an ellipsis. Parses only the head of a long page. */
export function loreExcerpt(src: unknown, max = 160, resolve?: LoreResolve): string {
  if (src == null || src === '') return ''
  let s = String(src)
  const budget = max * 4 + 2000
  if (s.length > budget) {
    const cut = s.lastIndexOf('\n', budget)
    s = s.slice(0, cut > 0 ? cut : budget)
  }
  const { blocks } = parseLore(s)
  let parts = blocksPlain(blocks, resolve, false)
  if (!parts.length) parts = blocksPlain(blocks, resolve, true)
  const flat = parts.join(' ').replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const head = flat.slice(0, max)
  const sp = head.lastIndexOf(' ')
  return (sp > max * 0.6 ? head.slice(0, sp) : head).replace(/[\s.,;:!?-]+$/, '') + '…'
}

/** Where a page mentions something, for "Mentioned in…" rows: the plain text
 *  around the first link that `isHit` accepts, split so the UI can stress the
 *  link's own text. null when the page doesn't link there. */
export function mentionContext(
  src: unknown,
  isHit: (ref: LoreRef) => boolean,
  resolve?: LoreResolve,
  radius = 70
): { before: string; hit: string; after: string } | null {
  if (typeof src !== 'string' || !src.includes('[[')) return null
  let found: { before: string; hit: string; after: string } | null = null
  const visit = (nodes: LoreInline[]): void => {
    // flatten this paragraph to text, remembering where the hit sits
    let text = ''
    let at = -1
    let hit = ''
    const flat = (list: LoreInline[]): void => {
      for (const n of list) {
        if (n.t === 'ref') {
          const shown = n.label || (n.kind === 'name' ? n.id : (resolve?.(n.kind, n.id) ?? ''))
          if (at < 0 && isHit(n)) {
            at = text.length
            hit = shown
          }
          text += shown
        } else if (n.t === 'text' || n.t === 'code') text += n.v
        else if (n.t === 'br') text += ' '
        else flat(n.c)
      }
    }
    flat(nodes)
    if (at < 0) return
    let before = text.slice(0, at)
    let after = text.slice(at + hit.length)
    if (before.length > radius) {
      const cut = before.slice(before.length - radius)
      const sp = cut.indexOf(' ')
      before = '…' + (sp >= 0 && sp < radius / 2 ? cut.slice(sp + 1) : cut)
    }
    if (after.length > radius) {
      const cut = after.slice(0, radius)
      const sp = cut.lastIndexOf(' ')
      after = (sp > radius / 2 ? cut.slice(0, sp) : cut) + '…'
    }
    found = { before, hit, after }
  }
  const walk = (blocks: LoreBlock[]): void => {
    for (const b of blocks) {
      if (found) return
      if (b.t === 'h' || b.t === 'p') visit(b.c)
      else if (b.t === 'quote') walk(b.c)
      else if (b.t === 'list') for (const item of b.items) walk(item)
    }
  }
  walk(parseLore(src).blocks)
  return found
}

/** Words in a page (for the editor's status line). */
export function loreWordCount(src: unknown): number {
  const s = typeof src === 'string' ? src : ''
  const plain = s.replace(RE_REF_ANY, (_m, inner: string) => {
    const r = parseRef(inner)
    return r ? r.label || 'x' : ''
  })
  const latin = plain.match(/[\p{L}\p{N}'’-]+/gu) || []
  const cjk = plain.match(/[㐀-鿿豈-﫿]/g) || []
  // Each CJK character is a word; a Latin run containing CJK is split by it.
  return latin.filter((w) => !/[㐀-鿿豈-﫿]/.test(w)).length + cjk.length
}

// ── Rewriting links (rename, copy, delete) ───────────────────────────────────

function rewriteRefs(src: string, fn: (ref: LoreRef, all: string) => string): string {
  if (!src.includes('[[')) return src
  return src.replace(RE_REF_ANY, (all, inner: string) => {
    const ref = parseRef(inner)
    return ref ? fn(ref, all) : all
  })
}

/**
 * Keep a renamed person's links reading right: an id link whose label was the
 * old name takes the new one, and the friendly [[Old name]] form points at the
 * new name (unless `nameStillTaken` — someone else still answers to it).
 * Returns the same string when nothing changed.
 */
export function renameLoreLinks(
  src: string,
  personId: string,
  oldName: string,
  newName: string,
  nameStillTaken = false
): string {
  const from = oldName.trim()
  const to = cleanLinkLabel(newName)
  if (!from || !to || from === to) return src
  const lower = from.toLowerCase()
  return rewriteRefs(src, (ref, all) => {
    if (ref.kind === 'person' && ref.id === personId && ref.label === from) {
      return linkMarkup('person', personId, to)
    }
    if (ref.kind === 'name' && !nameStillTaken && ref.id.toLowerCase() === lower) {
      return `[[${to}${ref.label ? '|' + ref.label : ''}]]`
    }
    return all
  })
}

export interface LoreIdMaps {
  person?: Map<string, string>
  event?: Map<string, string>
  era?: Map<string, string>
}

/** Rewrite id links onto fresh ids (project copy / import). Ids missing from
 *  the maps are left alone (they read as dead links). */
export function remapLoreIds(src: string, maps: LoreIdMaps): string {
  return rewriteRefs(src, (ref, all) => {
    if (ref.kind === 'name') return all
    const next = maps[ref.kind]?.get(ref.id)
    if (!next) return all
    return `[[${ref.kind}:${next}${ref.label ? '|' + ref.label : ''}]]`
  })
}

/** Unlink one target: its links become their plain label (or `fallback`). */
export function dropLoreLinks(src: string, kind: LoreRefKind, id: string, fallback = ''): string {
  return rewriteRefs(src, (ref, all) =>
    ref.kind === kind && ref.id === id ? ref.label || fallback : all
  )
}

// ── The editor's friendly source ─────────────────────────────────────────────
//
// Stored links carry ids ([[person:4c6e…|Dorothy Anderson]]), which wreck the
// writing surface. While a page is being edited it reads [[Dorothy Anderson]]
// instead; a per-session map (built from the opened page plus autocomplete
// picks) turns each friendly key back into its id on save. A key that would be
// ambiguous keeps its id form, so no link is ever silently re-pointed.

export interface FriendlyEntry {
  kind: LoreRefKind
  id: string
  /** The opened link had no label ([[event:id]]): written back bare when the
   *  friendly text is unchanged. */
  bare?: boolean
  /** The key exactly as shown (case kept). */
  shown: string
}
export type FriendlyMap = Map<string, FriendlyEntry>

/** The map key of a friendly link target: trimmed, spaces collapsed, lower case. */
export function friendlyKey(s: string): string {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Text a link shows in the editor: its label, else the target's current name. */
function friendlyText(ref: LoreRef, lookup?: LoreLookup | null): string {
  if (ref.label) return cleanLinkLabel(ref.label)
  if (!lookup || ref.kind === 'name') return ''
  const hit = lookup[ref.kind].get(ref.id) as
    { name?: string | null; title?: string | null } | undefined
  return cleanLinkLabel((hit && (hit.name || hit.title)) || '')
}

/**
 * Stored page → what the editor shows. Id links become [[Label]] unless their
 * label is shared with another target (or with a by-name link) in the page,
 * looks like an id link itself, or can't be named (an unlabeled dead link).
 */
export function toFriendlySource(
  src: unknown,
  lookup?: LoreLookup | null
): { text: string; map: FriendlyMap } {
  const s = src == null ? '' : String(src)
  const map: FriendlyMap = new Map()
  if (!s.includes('[[')) return { text: s, map }
  // Pass 1: which targets answer to each key.
  const targets = new Map<string, Set<string>>()
  const claim = (key: string, who: string): void => {
    if (!key) return
    const set = targets.get(key) || new Set<string>()
    set.add(who)
    targets.set(key, set)
  }
  rewriteRefs(s, (ref, all) => {
    if (ref.kind === 'name') claim(friendlyKey(ref.id), 'name')
    else claim(friendlyKey(friendlyText(ref, lookup)), ref.kind + ':' + ref.id)
    return all
  })
  // Pass 2: rewrite the unambiguous ones.
  const text = rewriteRefs(s, (ref, all) => {
    if (ref.kind === 'name') return all
    const shown = friendlyText(ref, lookup)
    const key = friendlyKey(shown)
    if (!key || RE_REF_TARGET.test(shown) || targets.get(key)?.size !== 1) return all
    if (!map.has(key)) map.set(key, { kind: ref.kind, id: ref.id, bare: !ref.label, shown })
    return `[[${shown}]]`
  })
  return { text, map }
}

/**
 * Editor text → stored page. A friendly [[Key]] / [[Key|label]] whose key is in
 * the session map becomes its id link; anything else (a by-name link the writer
 * typed, an id link left as is) passes through untouched.
 */
export function fromFriendlySource(text: unknown, map: FriendlyMap): string {
  const s = text == null ? '' : String(text)
  if (!map.size || !s.includes('[[')) return s
  return rewriteRefs(s, (ref, all) => {
    if (ref.kind !== 'name') return all
    const hit = map.get(friendlyKey(ref.id))
    if (!hit) return all
    if (hit.bare && !ref.label && ref.id.trim() === hit.shown) return `[[${hit.kind}:${hit.id}]]`
    return linkMarkup(hit.kind, hit.id, ref.label || ref.id)
  })
}

/**
 * Markup for a link picked in the editor: the friendly [[Label]] (remembered in
 * the session map), or the id form when that label already means someone else.
 */
export function friendlyLinkMarkup(
  map: FriendlyMap,
  kind: LoreRefKind,
  id: string,
  label: string
): string {
  const shown = cleanLinkLabel(label)
  const key = friendlyKey(shown)
  if (!key || RE_REF_TARGET.test(shown)) return linkMarkup(kind, id, shown)
  const had = map.get(key)
  if (had && (had.kind !== kind || had.id !== id)) return linkMarkup(kind, id, shown)
  if (!had) map.set(key, { kind, id, shown })
  return `[[${shown}]]`
}

// ── Resolving links against a project ────────────────────────────────────────

export interface LoreLookupInput {
  persons: ReadonlyArray<{ id: string; name?: string | null }>
  events?: ReadonlyArray<{ id: string; title?: string | null }>
  eras?: ReadonlyArray<{ id: string; name?: string | null }>
}

export interface LoreTarget {
  kind: LoreRefKind
  id: string
}

export interface LoreLookup {
  person: Map<string, { id: string; name?: string | null }>
  event: Map<string, { id: string; title?: string | null }>
  era: Map<string, { id: string; name?: string | null }>
  /** lower-cased full name / title → target (people win over events, events over eras). */
  byName: Map<string, LoreTarget>
  /** lower-cased first name → person id, or null when several share it. */
  byFirst: Map<string, string | null>
}

export function buildLoreLookup(input: LoreLookupInput): LoreLookup {
  const lookup: LoreLookup = {
    person: new Map(),
    event: new Map(),
    era: new Map(),
    byName: new Map(),
    byFirst: new Map()
  }
  const named = (key: string | null | undefined, target: LoreTarget): void => {
    const k = (key || '').trim().toLowerCase()
    if (k && !lookup.byName.has(k)) lookup.byName.set(k, target)
  }
  for (const p of input.persons) {
    lookup.person.set(p.id, p)
    named(p.name, { kind: 'person', id: p.id })
    const first = (p.name || '').trim().split(/\s+/)[0]?.toLowerCase()
    if (first) lookup.byFirst.set(first, lookup.byFirst.has(first) ? null : p.id)
  }
  for (const e of input.events || []) {
    lookup.event.set(e.id, e)
    named(e.title, { kind: 'event', id: e.id })
  }
  for (const e of input.eras || []) {
    lookup.era.set(e.id, e)
    named(e.name, { kind: 'era', id: e.id })
  }
  return lookup
}

/** What a link points at, or null for a dead link (deleted / unknown name). */
export function resolveRef(
  ref: { kind: LoreRefKind | 'name'; id: string },
  lookup: LoreLookup
): LoreTarget | null {
  if (ref.kind === 'name') {
    const k = ref.id.trim().toLowerCase()
    const hit = lookup.byName.get(k)
    if (hit) return hit
    const first = lookup.byFirst.get(k)
    return first ? { kind: 'person', id: first } : null
  }
  return lookup[ref.kind].has(ref.id) ? { kind: ref.kind, id: ref.id } : null
}

// ── Backlinks ────────────────────────────────────────────────────────────────

export interface LoreSource {
  /** Where the mention lives: a person's lore trait, or an event / era description. */
  from: LoreRefKind
  id: string
  /** The markdown trait it's in (from = 'person'). */
  fieldId?: string
}

/**
 * Who mentions whom: target key ('person:<id>' / 'event:<id>' / 'era:<id>') →
 * the pages that link there, deduplicated, in input order. Scans raw sources
 * (`scanLoreLinks`), so a big project costs one regex pass per page.
 */
export function buildBacklinks(input: {
  values: ReadonlyArray<{ person_id: string; field_id: string; value: unknown }>
  isLore: (fieldId: string) => boolean
  events?: ReadonlyArray<{ id: string; description?: string | null }>
  eras?: ReadonlyArray<{ id: string; description?: string | null }>
  lookup: LoreLookup
}): Map<string, LoreSource[]> {
  const out = new Map<string, LoreSource[]>()
  const seen = new Set<string>()
  const add = (src: string, from: LoreSource): void => {
    for (const ref of scanLoreLinks(src)) {
      const target = resolveRef(ref, input.lookup)
      if (!target) continue
      if (target.kind === from.from && target.id === from.id) continue // self-mention
      const key = target.kind + ':' + target.id
      const dedupe = key + '<' + from.from + ':' + from.id
      if (seen.has(dedupe)) continue
      seen.add(dedupe)
      const list = out.get(key)
      if (list) list.push(from)
      else out.set(key, [from])
    }
  }
  for (const v of input.values) {
    if (typeof v.value !== 'string' || !input.isLore(v.field_id)) continue
    add(v.value, { from: 'person', id: v.person_id, fieldId: v.field_id })
  }
  for (const e of input.events || []) {
    if (e.description) add(e.description, { from: 'event', id: e.id })
  }
  for (const e of input.eras || []) {
    if (e.description) add(e.description, { from: 'era', id: e.id })
  }
  return out
}

// ── DB passes (mutate in place, like dbCore handlers) ────────────────────────

type LoreDB = Pick<DB, 'field_defs' | 'field_values' | 'persons'>

/** Markdown trait ids, optionally of one project. */
function loreDefIds(db: LoreDB, projectId?: string): Set<string> {
  const ids = new Set<string>()
  for (const d of Object.values(db.field_defs || {})) {
    if (d.type === 'markdown' && (!projectId || d.project_id === projectId)) ids.add(d.id)
  }
  return ids
}

/**
 * After people were renamed (fields.ts recomputeSnapshots), rewrite every
 * lore page of their project so links carrying the old name follow
 * (`renameLoreLinks`). Returns the ids of people whose pages changed.
 */
export function renameLinksInDb(
  db: LoreDB,
  renames: ReadonlyArray<{ person: Pick<Person, 'id' | 'project_id'>; from: string; to: string }>
): string[] {
  const touched = new Set<string>()
  const byProject = new Map<string, (typeof renames)[number][]>()
  for (const r of renames) {
    const list = byProject.get(r.person.project_id)
    if (list) list.push(r)
    else byProject.set(r.person.project_id, [r])
  }
  for (const [projectId, list] of byProject) {
    const defIds = loreDefIds(db, projectId)
    if (!defIds.size) continue
    // Is the old name still worn by someone (else [[Old name]] follows too)?
    const names = new Map<string, number>()
    for (const p of Object.values(db.persons)) {
      if (p.project_id !== projectId) continue
      const k = (p.name || '').trim().toLowerCase()
      if (k) names.set(k, (names.get(k) || 0) + 1)
    }
    for (const row of Object.values(db.field_values || {})) {
      if (!defIds.has(row.field_id) || typeof row.value !== 'string' || !row.value.includes('[['))
        continue
      let next = row.value as string
      for (const r of list) {
        const taken = names.has(r.from.trim().toLowerCase())
        next = renameLoreLinks(next, r.person.id, r.from, r.to, taken)
      }
      if (next !== row.value) {
        row.value = next
        touched.add(row.person_id)
      }
    }
  }
  return [...touched]
}

/** Remap id links in one project's lore pages (copyProjectInto, after every
 *  table has its fresh ids). Event / era descriptions are remapped too. */
export function remapProjectLore(
  db: LoreDB & Partial<Pick<DB, 'events' | 'eras'>>,
  projectId: string,
  maps: LoreIdMaps
): void {
  const defIds = loreDefIds(db, projectId)
  if (defIds.size) {
    for (const row of Object.values(db.field_values || {})) {
      if (defIds.has(row.field_id) && typeof row.value === 'string') {
        row.value = remapLoreIds(row.value, maps)
      }
    }
  }
  for (const table of [db.events, db.eras]) {
    for (const rec of Object.values(table || {})) {
      if (rec.project_id === projectId && rec.description) {
        rec.description = remapLoreIds(rec.description, maps)
      }
    }
  }
}

// ── Type conversion (the trait menu's "Change type") ─────────────────────────

/** text → markdown is lossless: the string is kept as-is (single newlines
 *  already read as line breaks). */
export function textToLore(value: unknown): string | null {
  return sanitizeLore(value)
}

/** markdown → text keeps the reading, not the markup: links become their
 *  names, emphasis is dropped. */
export function loreToText(value: unknown, resolve?: LoreResolve): string | null {
  const s = loreToPlain(value, resolve)
  return s.trim() ? s : null
}
