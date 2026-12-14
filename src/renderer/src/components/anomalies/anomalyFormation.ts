// "Gather": where an anomaly's people go when the user draws them together on
// the graph — each kind has a formation that says what it is before a single
// effect is drawn (GraphCanvas glides them there as one undoable arrangement
// step). Pure (tests/anomalies.test.js).
//
//   twin_soul  bodies side by side, close enough for the membrane to fuse
//              (3+ on a small ring)
//   possession the soul hovers just above its vessel (the vessel stays put)
//   reborn     the lives on a rising arch, left to right in order
//   parallel   the selves mirrored about a vertical axis (3+ = a kaleidoscope)
//   one-person kinds have nothing to gather.
// keepY (the Birth layout, where y IS the birth year) moves people sideways only.

export interface FormationPoint {
  id: string
  x: number
  y: number
}

export interface FormationOptions {
  /** Node radius in world units. */
  radius: number
  /** Keep every y (Birth layout). */
  keepY?: boolean
}

export function anomalyFormation(
  kind: string,
  members: readonly FormationPoint[],
  opts: FormationOptions
): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>()
  const n = members.length
  if (n < 2) return out
  const r = Math.max(4, opts.radius)
  const cx = members.reduce((s, p) => s + p.x, 0) / n
  const cy = members.reduce((s, p) => s + p.y, 0) / n
  const put = (p: FormationPoint, x: number, y: number) =>
    out.set(p.id, { x, y: opts.keepY ? p.y : y })

  if (kind === 'possession') {
    // members = [soul, vessel]: the soul comes to hover over its vessel.
    const [soul, vessel] = members
    put(vessel, vessel.x, vessel.y)
    put(soul, vessel.x + (opts.keepY ? r * 2.6 : 0), vessel.y - r * 3.4)
    return out
  }

  if (kind === 'reborn') {
    // A rising arch in life order (the middle lives highest).
    const step = r * 3.6
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1)
      put(members[i], cx + (i - (n - 1) / 2) * step, cy - Math.sin(t * Math.PI) * r * 2.6)
    }
    return out
  }

  const gap = kind === 'twin_soul' ? r * 3.1 : r * 4.2
  if (n === 2 || opts.keepY) {
    // A row about the centre: twins close (the membrane fuses), selves wider.
    // Order the row by current x so nobody crosses over.
    const row = [...members].sort((a, b) => a.x - b.x || (a.id < b.id ? -1 : 1))
    row.forEach((p, i) => put(p, cx + (i - (n - 1) / 2) * gap, cy))
    return out
  }
  // 3+ on a ring whose neighbours sit `gap` apart, starting at the top and
  // keeping each person's current bearing order (minimal crossing).
  const ring = gap / (2 * Math.sin(Math.PI / n))
  const byAngle = [...members].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  )
  byAngle.forEach((p, i) => {
    const ang = -Math.PI / 2 + (i / n) * Math.PI * 2
    put(p, cx + Math.cos(ang) * ring, cy + Math.sin(ang) * ring)
  })
  return out
}

/** Does gathering this anomaly do anything (two or more people)? */
export function canGather(kind: string, memberCount: number): boolean {
  void kind
  return memberCount >= 2
}
