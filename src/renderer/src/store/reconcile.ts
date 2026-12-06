// Row reconciliation for the store's reload paths (undo/redo, trait refresh).
//
// Every api result is a fresh structuredClone, so assigning a re-fetched slice
// wholesale hands every watcher a brand-new array of brand-new objects — the
// graph, timeline, groups and directory all rebuild, even for a slice the edit
// never touched (an undone rename re-sent all 3 000 relationships and every
// tag). `reconcileRows` keeps what didn't change:
//   - identical content  → the OLD array is returned (callers skip the assign,
//     so nothing downstream even wakes up);
//   - changed content    → a new array, but rows that are deep-equal to the old
//     row with the same id keep the old object (identity-keyed caches survive).
// Pure and JSON-shaped (rows are plain data), so a structural compare is exact.

type Row = { id?: unknown } & Record<string, unknown>

/** Deep equality for plain JSON data (objects, arrays, primitives). */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    // NaN never occurs in JSON rows; treat it like any other primitive
    return false
  }
  const aArr = Array.isArray(a)
  if (aArr !== Array.isArray(b)) return false
  if (aArr) {
    const x = a as unknown[]
    const y = b as unknown[]
    if (x.length !== y.length) return false
    for (let i = 0; i < x.length; i++) if (!jsonEqual(x[i], y[i])) return false
    return true
  }
  // Objects: a key holding `undefined` counts as absent (JSON drops it).
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  let n = 0
  for (const k of Object.keys(x)) {
    if (x[k] === undefined) continue
    n++
    if (!jsonEqual(x[k], y[k])) return false
  }
  let m = 0
  for (const k of Object.keys(y)) if (y[k] !== undefined) m++
  return n === m
}

/**
 * Merge a re-fetched row list into the current one.
 * Returns `prev` itself when nothing changed (same rows, same order), else a
 * new array whose unchanged rows (matched by `id`) are the previous objects.
 */
export function reconcileRows<T extends Row>(prev: readonly T[], next: readonly T[]): T[] {
  if (prev === next) return prev as T[]
  // Fast path: same length, same order, every row equal → keep prev.
  if (prev.length === next.length) {
    let same = true
    for (let i = 0; i < prev.length; i++) {
      if (!jsonEqual(prev[i], next[i])) {
        same = false
        break
      }
    }
    if (same) return prev as T[]
  }
  const byId = new Map<unknown, T>()
  for (const row of prev) if (row && row.id != null) byId.set(row.id, row)
  const out = new Array<T>(next.length)
  for (let i = 0; i < next.length; i++) {
    const row = next[i]
    const old = row && row.id != null ? byId.get(row.id) : undefined
    out[i] = old && jsonEqual(old, row) ? old : row
  }
  return out
}
