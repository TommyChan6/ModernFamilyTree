// Pure text-alternative model for the canvas views (WCAG 1.1.1): a capped list of
// people with their life span and key relatives, read from the kinship index.
// Shared by the graph, the 3D view and the Groups view.

export interface AltPerson {
  id: string
  name?: string | null
  birth?: { year?: number | null } | null
  death?: { year?: number | null } | null
}

/** The slice of KinIndex the alternative reads. */
export interface AltIndex {
  parents: Map<string, { id: string }[]>
  children: Map<string, { id: string }[]>
  spouses: Map<string, { id: string }[]>
}

export interface AltRow {
  id: string
  name: string
  /** "1920–1990", "b. 1920", "d. 1990" or '' */
  years: string
  parents: string[]
  spouses: string[]
  childCount: number
}

export const ALT_LIMIT = 200

/** "1920–1990" / "b. 1920" / "d. 1990" / '' — whole years, undated gives ''. */
export function lifeSpan(
  p: Pick<AltPerson, 'birth' | 'death'>,
  labels: { born: string; died: string } = { born: 'b.', died: 'd.' }
): string {
  const b = p.birth?.year ?? null
  const d = p.death?.year ?? null
  if (b != null && d != null) return `${b}–${d}`
  if (b != null) return `${labels.born} ${b}`
  if (d != null) return `${labels.died} ${d}`
  return ''
}

function sortKey(p: AltPerson): number {
  const y = p.birth?.year
  return typeof y === 'number' && Number.isFinite(y) ? y : Infinity
}

/**
 * Up to `limit` people (oldest first, undated last, then by name) with names of
 * their parents and partners and a child count. `total` is the full headcount so
 * the caller can say "showing 200 of 1,204".
 */
export function buildAltRows(
  persons: AltPerson[],
  index: AltIndex | null,
  nameOf: (id: string) => string,
  limit = ALT_LIMIT,
  labels?: { born: string; died: string }
): { rows: AltRow[]; total: number } {
  const total = persons.length
  const sorted = persons
    .slice()
    .sort(
      (a, b) =>
        sortKey(a) - sortKey(b) ||
        String(a.name ?? '').localeCompare(String(b.name ?? '')) ||
        (a.id < b.id ? -1 : 1)
    )
    .slice(0, Math.max(0, limit))
  const names = (list: { id: string }[] | undefined): string[] =>
    [...new Set((list ?? []).map((l) => l.id))].map(nameOf)
  const rows = sorted.map((p) => ({
    id: p.id,
    name: nameOf(p.id),
    years: lifeSpan(p, labels),
    parents: names(index?.parents.get(p.id)),
    spouses: names(index?.spouses.get(p.id)),
    childCount: new Set((index?.children.get(p.id) ?? []).map((c) => c.id)).size
  }))
  return { rows, total }
}
