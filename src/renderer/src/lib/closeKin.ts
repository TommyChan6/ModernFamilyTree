// A person's direct ties, grouped for the Inspector's "Family" strip
// (RightDock.vue). Pure: roles come from the relationship-type registry
// (`symmetryRole` per type key — never type literals), so custom types slot in.
//   vertical   a → b = parent → child
//   horizontal a ↔ b = partners
//   none       anything else (friends, rivals, …) — counted, not listed
// Siblings are derived (people sharing a parent), as everywhere else.

export interface RelLike {
  person_a_id: string
  person_b_id: string
  type: string
  ended?: unknown
}

export interface CloseKin {
  parents: string[]
  partners: string[]
  children: string[]
  siblings: string[]
  /** Ties outside the family structure (affinity / social types). */
  others: number
}

export function closeKin(
  personId: string | null | undefined,
  relationships: readonly RelLike[],
  roles: ReadonlyMap<string, string | null | undefined>
): CloseKin {
  const out: CloseKin = { parents: [], partners: [], children: [], siblings: [], others: 0 }
  if (!personId) return out
  const seen = new Set<string>([personId])
  const push = (list: string[], id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    list.push(id)
  }
  for (const r of relationships) {
    const a = r.person_a_id === personId
    const b = r.person_b_id === personId
    if (!a && !b) continue
    const other = a ? r.person_b_id : r.person_a_id
    const role = roles.get(r.type)
    if (role === 'vertical') push(a ? out.children : out.parents, other)
    else if (role === 'horizontal') push(out.partners, other)
    else out.others++
  }
  if (out.parents.length) {
    const parents = new Set(out.parents)
    for (const r of relationships) {
      if (roles.get(r.type) !== 'vertical' || !parents.has(r.person_a_id)) continue
      push(out.siblings, r.person_b_id)
    }
  }
  return out
}
