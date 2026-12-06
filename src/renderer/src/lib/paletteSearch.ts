// Pure ranking for the command palette (CommandPalette.vue): people and
// commands matched against one query. No store / DOM / i18n — labels arrive
// already translated.
//
// Score ladder (higher = better): exact 100 · prefix 80 · word prefix 60 ·
// substring 40 · in-order initials / subsequence 15. -1 = no match.

/** Lowercase and strip diacritics so "jose" finds "José" and "o" finds "Ø"‑less
 *  names the same in every locale. CJK passes through unchanged. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

const WORD_BREAK = /[\s\-_'’.,()/·]+/

export function scoreText(text: string | null | undefined, q: string): number {
  if (!text || !q) return -1
  const t = fold(text)
  if (t === q) return 100
  if (t.startsWith(q)) return 80
  const i = t.indexOf(q)
  if (i > 0) {
    const prev = t[i - 1]
    return WORD_BREAK.test(prev) ? 60 : 40
  }
  // Subsequence ("jsm" → "John Smith"), only for queries of 2+ chars, and only
  // when the characters stay reasonably close together.
  if (q.length < 2) return -1
  let at = -1
  let span = 0
  for (const ch of q) {
    const next = t.indexOf(ch, at + 1)
    if (next < 0) return -1
    if (at >= 0) span += next - at - 1
    at = next
  }
  return span <= q.length * 4 ? 15 : -1
}

export interface PersonLike {
  id: string
  name?: string | null
  occupation?: string | null
  location?: string | null
}

/**
 * People matching `query`, best first (name hits outrank occupation/location
 * hits; ties keep the input order). Empty query → the first `limit` people.
 */
export function rankPeople<T extends PersonLike>(
  persons: readonly T[],
  query: string,
  limit = 50
): T[] {
  const q = fold(query.trim())
  if (!q) return persons.slice(0, limit)
  const hits: { p: T; s: number; i: number }[] = []
  for (let i = 0; i < persons.length; i++) {
    const p = persons[i]
    let s = scoreText(p.name, q)
    if (s < 0) {
      // Secondary fields count only as plain substring hits.
      const o = p.occupation ? fold(p.occupation).includes(q) : false
      const l = !o && p.location ? fold(p.location).includes(q) : false
      if (o || l) s = 20
    }
    if (s >= 0) hits.push({ p, s, i })
  }
  hits.sort((a, b) => b.s - a.s || a.i - b.i)
  return hits.slice(0, limit).map((h) => h.p)
}

export interface CommandLike {
  id: string
  label: string
  /** Extra words the command answers to (already translated). */
  keywords?: string[]
}

/** Commands matching `query`, best first. Empty query → all, in catalog order. */
export function rankCommands<T extends CommandLike>(
  cmds: readonly T[],
  query: string,
  limit = 8
): T[] {
  const q = fold(query.trim())
  if (!q) return cmds.slice(0, limit)
  // One letter only finds commands by a word's first letter ("d" → Dark
  // mode), not every label that happens to contain it.
  const min = q.length === 1 ? 55 : 0
  const hits: { c: T; s: number; i: number }[] = []
  cmds.forEach((c, i) => {
    let s = scoreText(c.label, q)
    for (const k of c.keywords || []) s = Math.max(s, scoreText(k, q) - 5)
    if (s >= min) hits.push({ c, s, i })
  })
  hits.sort((a, b) => b.s - a.s || a.i - b.i)
  return hits.slice(0, limit).map((h) => h.c)
}
