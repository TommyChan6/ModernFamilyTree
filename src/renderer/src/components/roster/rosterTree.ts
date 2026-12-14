// The Directory roster's folder tree, flattened into the rows the virtual list
// draws (RightSidebar.vue), plus the drop math for dragging people and folders
// around it. Pure — no Vue, no store, no i18n (tests/rosterTree.test.js).
//
// Reading order: a folder, then (if open) its subfolders, then its people; the
// top-level folders, then an "Unfiled" pseudo-folder holding everyone in no
// folder. With no folders at all the roster is the plain list it always was.
// While searching every folder that holds a hit is shown open; a folder whose
// NAME matches shows everything in it.
import type { DateValue, Folder } from '../../../../shared/types'
import { canNest, childrenIndex, folderIndex } from '../../../../shared/folders'
import { toOrdinal } from '../../../../shared/calendarMath'

export interface PersonLike {
  id: string
}

export interface FolderRow {
  kind: 'folder'
  key: string
  id: string
  folder: Folder
  depth: number
  /** People in its subtree (only the hits while searching). */
  count: number
  open: boolean
  /** Holds neither people nor subfolders. */
  empty: boolean
}
export interface UnfiledRow {
  kind: 'unfiled'
  key: string
  depth: 0
  count: number
  open: boolean
}
export interface PersonRow<P> {
  kind: 'person'
  key: string
  id: string
  p: P
  depth: number
  /** The folder they sit in (null = unfiled). */
  folderId: string | null
}
/** "Empty — drop someone here" under an open, empty folder (a drop target). */
export interface HintRow {
  kind: 'hint'
  key: string
  depth: number
  folderId: string
}
export type RosterRow<P> = FolderRow | UnfiledRow | PersonRow<P> | HintRow

/** The pseudo-folder's key (also its collapse key). */
export const UNFILED_KEY = 'unfiled'
export const folderKey = (id: string): string => 'f:' + id

export interface RosterTreeInput<P> {
  folders: readonly Folder[]
  /** Everyone, in roster order (folders keep that order too). */
  persons: readonly P[]
  /** Collapsed folder ids (and UNFILED_KEY). */
  collapsed: ReadonlySet<string>
  /** Search: which people are hits (null = not searching). */
  match?: ((p: P) => boolean) | null
  /** Search: which folders match by name (a match shows all it holds). */
  matchFolder?: ((f: Folder) => boolean) | null
  /** A standing filter (e.g. "on the graph now"): people failing it are never
   *  listed or counted, but — unlike a search — folders keep their open state. */
  keep?: ((p: P) => boolean) | null
}

export function buildRosterRows<P extends PersonLike>(input: RosterTreeInput<P>): RosterRow<P>[] {
  const { folders, collapsed } = input
  const match = input.match || null
  const matchFolder = input.matchFolder || null
  const searching = !!(match || matchFolder)
  const hit = (p: P) => !match || match(p)
  const persons = input.keep ? input.persons.filter(input.keep) : input.persons
  const personRow = (p: P, depth: number, folderId: string | null): PersonRow<P> => ({
    kind: 'person',
    key: 'p:' + p.id,
    id: p.id,
    p,
    depth,
    folderId
  })

  if (!folders.length) {
    const out: RosterRow<P>[] = []
    for (const p of persons) if (hit(p)) out.push(personRow(p, 0, null))
    return out
  }

  // Bucket people by folder, in roster order.
  const filedIn = folderIndex(folders)
  const known = new Set(folders.map((f) => f.id))
  const byFolder = new Map<string, P[]>()
  const unfiled: P[] = []
  for (const p of persons) {
    const fid = filedIn.get(p.id)
    if (fid && known.has(fid)) {
      const arr = byFolder.get(fid)
      if (arr) arr.push(p)
      else byFolder.set(fid, [p])
    } else unfiled.push(p)
  }

  const kids = childrenIndex(folders)
  const seen = new Set<string>()
  const emit = (f: Folder, depth: number, forced: boolean) => {
    if (seen.has(f.id)) return null
    seen.add(f.id)
    const all = forced || (searching && !!matchFolder?.(f))
    const people = byFolder.get(f.id) || []
    const shown = searching && !all ? people.filter(hit) : people
    const sub: RosterRow<P>[] = []
    let count = shown.length
    const children = kids.get(f.id) || []
    for (const c of children) {
      const r = emit(c, depth + 1, all)
      if (!r) continue
      count += r.count
      sub.push(...r.rows)
    }
    if (searching && !all && !count && !sub.length) return null
    const open = searching || !collapsed.has(f.id)
    const head: FolderRow = {
      kind: 'folder',
      key: folderKey(f.id),
      id: f.id,
      folder: f,
      depth,
      count,
      open,
      // Truly empty (not just filtered out) — only then the "drop here" hint.
      empty: !f.person_ids.length && !children.length
    }
    const rows: RosterRow<P>[] = [head]
    if (open) {
      rows.push(...sub)
      for (const p of shown) rows.push(personRow(p, depth + 1, f.id))
      if (head.empty)
        rows.push({ kind: 'hint', key: 'h:' + f.id, depth: depth + 1, folderId: f.id })
    }
    return { rows, count }
  }

  const out: RosterRow<P>[] = []
  for (const f of kids.get(null) || []) {
    const r = emit(f, 0, false)
    if (r) out.push(...r.rows)
  }
  const loose = searching ? unfiled.filter(hit) : unfiled
  // The Unfiled header stays as a drop target even when it's empty — unless
  // a search left nothing in it.
  if (!searching || loose.length) {
    const open = searching || !collapsed.has(UNFILED_KEY)
    out.push({ kind: 'unfiled', key: UNFILED_KEY, depth: 0, count: loose.length, open })
    if (open) for (const p of loose) out.push(personRow(p, 1, null))
  }
  return out
}

// ── Drag & drop ──────────────────────────────────────────────────────────────

export type DropZone = 'before' | 'into' | 'after'

/** Where a dragged FOLDER lands on a folder row, from the pointer's offset
 *  inside it: the top and bottom bands reorder, the middle nests. */
export function folderDropZone(offsetY: number, height: number): DropZone {
  const f = height > 0 ? offsetY / height : 0.5
  return f < 0.28 ? 'before' : f > 0.72 ? 'after' : 'into'
}

/** Which folder dragged PEOPLE land in when dropped on `row` (null = unfiled). */
export function personDropFolder<P>(row: RosterRow<P>): string | null {
  if (row.kind === 'folder') return row.id
  if (row.kind === 'person' || row.kind === 'hint') return row.folderId
  return null
}

export interface FolderMovePlan {
  parentId: string | null
  beforeId: string | null
}

/**
 * Where dropping folder `dragId` on `row` (in `zone`) puts it, as a
 * folders:move — or null when the drop is invalid (into itself / its own
 * subtree / too deep) or would change nothing.
 */
export function folderDropPlan<P>(
  folders: readonly Folder[],
  dragId: string,
  row: RosterRow<P>,
  zone: DropZone
): FolderMovePlan | null {
  const kids = childrenIndex(folders)
  const parentOf = (id: string): string | null => {
    for (const [parent, list] of kids) if (list.some((f) => f.id === id)) return parent
    return null
  }
  let plan: FolderMovePlan
  if (row.kind === 'folder') {
    if (row.id === dragId) return null
    if (zone === 'into') plan = { parentId: row.id, beforeId: null }
    else {
      const parentId = parentOf(row.id)
      const run = (kids.get(parentId) || []).filter((f) => f.id !== dragId)
      const at = run.findIndex((f) => f.id === row.id)
      const beforeId = zone === 'before' ? row.id : (run[at + 1]?.id ?? null)
      plan = { parentId, beforeId }
    }
  } else if (row.kind === 'person' || row.kind === 'hint') {
    plan = { parentId: row.folderId, beforeId: null }
  } else plan = { parentId: null, beforeId: null }

  if (!canNest(folders, dragId, plan.parentId)) return null
  // A no-op: same parent and the same place among its siblings.
  const current = parentOf(dragId)
  if (current === plan.parentId) {
    const run = (kids.get(current) || []).map((f) => f.id)
    const without = run.filter((id) => id !== dragId)
    const at = plan.beforeId ? without.indexOf(plan.beforeId) : -1
    without.splice(at === -1 ? without.length : at, 0, dragId)
    if (without.every((id, i) => id === run[i])) return null
  }
  return plan
}

/** People ids that dropping into `folderId` would actually move. */
export function peopleToFile(
  ids: readonly string[],
  folderId: string | null,
  filedIn: ReadonlyMap<string, string>
): string[] {
  return ids.filter((id) => (filedIn.get(id) ?? null) !== folderId)
}

// ── "On the graph now" ───────────────────────────────────────────────────────

/**
 * Who the graph is NOT showing right now. Every person is a node on every
 * graph scene; only Time Travel takes people off it — anyone born after the
 * scrubbed year, or before the window's start nub (GraphCanvas nodeTimeHidden:
 * the same rule over the same ordinals). The bounds are ±Infinity while Time
 * Travel is off, so then nobody is hidden. People with no birth date always
 * show.
 */
export function graphHiddenIds(
  persons: readonly { id: string; birth?: DateValue | null }[],
  gateYear: number,
  gateStartYear: number
): Set<string> {
  const out = new Set<string>()
  if (gateYear === Infinity && gateStartYear === -Infinity) return out
  for (const p of persons) {
    const t = toOrdinal(p.birth ?? null)
    if (t != null && (t > gateYear || t < gateStartYear)) out.add(p.id)
  }
  return out
}

export type GraphFilter = 'all' | 'placed' | 'unplaced'
export const GRAPH_FILTERS: readonly GraphFilter[] = ['all', 'placed', 'unplaced']
