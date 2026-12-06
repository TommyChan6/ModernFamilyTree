// Fast person search + ordering helpers shared by the Directory toolbar and the
// PersonPicker. Pure (no Vue / store), so it is unit-tested directly.
//
// Why: `a.localeCompare(b, undefined, opts)` builds a fresh collator on EVERY
// call — sorting 2–3k names that way costs 100+ ms per keystroke. One shared
// Intl.Collator compares the same strings ~20× faster, and folding the name to
// lower case once per person (not once per comparison) keeps filters cheap.

/** Locale-aware, case/accent-insensitive name order (numbers compare as numbers). */
export const nameCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

export interface Named {
  id: string
  name?: string | null
}

export interface SearchRow<P extends Named> {
  p: P
  /** lower-cased name */
  n: string
}

/** One lower-cased row per person — build it once per data change, not per keystroke. */
export function buildSearchIndex<P extends Named>(persons: readonly P[]): SearchRow<P>[] {
  const out: SearchRow<P>[] = new Array(persons.length)
  for (let i = 0; i < persons.length; i++) {
    const p = persons[i]
    out[i] = { p, n: (p.name || '').toLowerCase() }
  }
  return out
}

/**
 * The best `k` people for a picker query: prefix matches first, then other
 * substring matches, each alphabetical. Empty query = the first `k` A–Z.
 * O(n·k) with a tiny k instead of sorting every hit.
 */
export function topMatches<P extends Named>(
  index: readonly SearchRow<P>[],
  query: string,
  k: number,
  exclude?: ReadonlySet<string>
): P[] {
  const q = (query || '').trim().toLowerCase()
  const best: { r: SearchRow<P>; rank: number }[] = []
  const worse = (a: { r: SearchRow<P>; rank: number }, b: { r: SearchRow<P>; rank: number }) =>
    a.rank - b.rank || nameCollator.compare(a.r.n, b.r.n)
  for (const r of index) {
    if (exclude && exclude.has(r.p.id)) continue
    let rank = 0
    if (q) {
      const at = r.n.indexOf(q)
      if (at < 0) continue
      rank = at === 0 ? 0 : 1
    }
    const cand = { r, rank }
    if (best.length === k && worse(cand, best[k - 1]) >= 0) continue
    // insertion into the short sorted list
    let i = best.length < k ? best.length : k - 1
    if (best.length < k) best.push(cand)
    else best[i] = cand
    while (i > 0 && worse(best[i], best[i - 1]) < 0) {
      const tmp = best[i]
      best[i] = best[i - 1]
      best[i - 1] = tmp
      i--
    }
  }
  return best.map((b) => b.r.p)
}
