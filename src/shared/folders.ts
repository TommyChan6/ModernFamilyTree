// Directory folders: a project's people organised into a tree of folders,
// shown by the right dock's Directory roster (RightSidebar.vue).
//
// The rules (pinned by tests/folders.test.js):
//   - A folder lives in one project and may sit inside another folder
//     (`parent_id`), at most FOLDER_DEPTH_MAX levels deep. No cycles.
//   - A person is in at most ONE folder — like a file. People in none are
//     "unfiled". Filing someone takes them out of wherever they were.
//   - Deleting a folder never deletes people: its people and subfolders move
//     up into its parent (or to the top level / unfiled).
//   - Siblings keep a dense `sort` (0..n-1), renumbered on every move.
//
// Pure helpers over plain rows — no DB, no env — so dbCore's folders:*
// channels, the project-file import and the renderer share one rulebook.
import type { Folder } from './types'

export const FOLDER_NAME_MAX = 60
/** Deepest nesting allowed (a top-level folder is depth 1). */
export const FOLDER_DEPTH_MAX = 8

const HEX = /^#[0-9a-f]{6}$/i

/** Collapse whitespace, trim, cap the length ('' when nothing is left). */
export function cleanFolderName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''
  return s.slice(0, FOLDER_NAME_MAX).trim()
}

/** A #rrggbb colour (lower-cased), or '' for "the theme's". */
export function cleanFolderColor(v: unknown): string {
  const s = typeof v === 'string' ? v.trim() : ''
  return HEX.test(s) ? s.toLowerCase() : ''
}

/** Sibling order: `sort`, then creation time, then id (always total). */
export function compareFolders(a: Folder, b: Folder): number {
  if (a.sort !== b.sort) return a.sort - b.sort
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** parent id (null = top level) → its child folders, in sibling order. */
export function childrenIndex(list: readonly Folder[]): Map<string | null, Folder[]> {
  const ids = new Set(list.map((f) => f.id))
  const out = new Map<string | null, Folder[]>()
  for (const f of list) {
    // A dangling parent reads as top level (repairFolders fixes it for good).
    const key = f.parent_id && ids.has(f.parent_id) ? f.parent_id : null
    const arr = out.get(key)
    if (arr) arr.push(f)
    else out.set(key, [f])
  }
  for (const arr of out.values()) arr.sort(compareFolders)
  return out
}

/** `id` and every folder below it. */
export function subtreeIds(list: readonly Folder[], id: string): Set<string> {
  const kids = childrenIndex(list)
  const out = new Set<string>()
  const stack = [id]
  while (stack.length) {
    const cur = stack.pop() as string
    if (out.has(cur)) continue
    out.add(cur)
    for (const c of kids.get(cur) || []) stack.push(c.id)
  }
  return out
}

/** Depth of a folder (top level = 1; null = 0). A cycle stops the walk. */
export function depthOf(list: readonly Folder[], id: string | null): number {
  const byId = new Map(list.map((f) => [f.id, f]))
  let d = 0
  const seen = new Set<string>()
  let cur = id ? byId.get(id) : undefined
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    d++
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
  }
  return d
}

/** Levels in the subtree rooted at `id` (a folder with no subfolders = 1). */
export function heightOf(list: readonly Folder[], id: string): number {
  const kids = childrenIndex(list)
  const walk = (fid: string, seen: Set<string>): number => {
    if (seen.has(fid)) return 0
    seen.add(fid)
    let h = 0
    for (const c of kids.get(fid) || []) h = Math.max(h, walk(c.id, seen))
    return h + 1
  }
  return walk(id, new Set())
}

/** May folder `id` move under `parentId` (null = top level)? Not into itself
 *  or its own subtree, and not so deep that its subtree passes the cap. */
export function canNest(list: readonly Folder[], id: string, parentId: string | null): boolean {
  if (parentId === null) return true
  if (!list.some((f) => f.id === parentId)) return false
  if (subtreeIds(list, id).has(parentId)) return false
  return depthOf(list, parentId) + heightOf(list, id) <= FOLDER_DEPTH_MAX
}

/** Give siblings a dense 0..n-1 `sort` in the order given (mutates). */
export function renumber(siblings: readonly Folder[]): void {
  siblings.forEach((f, i) => {
    f.sort = i
  })
}

/** Which folder each person is filed in (person id → folder id). */
export function folderIndex(list: readonly Folder[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const f of list) for (const pid of f.person_ids) if (!out.has(pid)) out.set(pid, f.id)
  return out
}

/** Take these people out of every folder in `list` (mutates; returns the
 *  folders that changed). */
export function unfile(list: readonly Folder[], personIds: Iterable<string>): Folder[] {
  const gone = new Set(personIds)
  const changed: Folder[] = []
  for (const f of list) {
    if (!f.person_ids.some((p) => gone.has(p))) continue
    f.person_ids = f.person_ids.filter((p) => !gone.has(p))
    changed.push(f)
  }
  return changed
}

/**
 * Put folder `id` under `parentId`, before sibling `beforeId` (or last when
 * it's absent / not a sibling there), renumbering both sibling runs. Mutates
 * the rows; throws on a move that would nest it in itself or too deep.
 */
export function placeFolder(
  list: readonly Folder[],
  id: string,
  parentId: string | null,
  beforeId: string | null = null
): void {
  const f = list.find((x) => x.id === id)
  if (!f) throw new Error('Folder not found')
  if (!canNest(list, id, parentId)) {
    throw new Error(
      parentId && subtreeIds(list, id).has(parentId)
        ? 'A folder cannot go inside itself'
        : 'Folders nest at most ' + FOLDER_DEPTH_MAX + ' levels deep'
    )
  }
  const oldParent = f.parent_id
  f.parent_id = parentId
  const kids = childrenIndex(list.filter((x) => x.id !== id))
  const run = kids.get(parentId) || []
  const at = beforeId ? run.findIndex((x) => x.id === beforeId) : -1
  run.splice(at === -1 ? run.length : at, 0, f)
  renumber(run)
  if (oldParent !== parentId) renumber(kids.get(oldParent) || [])
}

/**
 * Make a folder set (one project's, e.g. from a project file) obey the rules,
 * in place: names/colours cleaned, unknown or cyclic parents → top level,
 * nesting past the cap flattened onto the deepest allowed ancestor, people
 * that don't exist dropped, a person filed twice kept in the first folder
 * (tree order), siblings renumbered.
 */
export function repairFolders(list: Folder[], personExists: (id: string) => boolean): void {
  const byId = new Map(list.map((f) => [f.id, f]))
  for (const f of list) {
    f.name = cleanFolderName(f.name) || 'Folder'
    f.color = cleanFolderColor(f.color)
    f.sort = Number.isFinite(f.sort) ? Number(f.sort) : 0
    if (f.parent_id === f.id || (f.parent_id && !byId.has(f.parent_id))) f.parent_id = null
    if (typeof f.parent_id !== 'string') f.parent_id = null
  }
  // Break cycles: walking up from any folder must reach the top.
  for (const f of list) {
    const seen = new Set<string>([f.id])
    let cur = f.parent_id ? byId.get(f.parent_id) : undefined
    while (cur) {
      if (seen.has(cur.id)) {
        f.parent_id = null
        break
      }
      seen.add(cur.id)
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
    }
  }
  // Too deep: hang the folder on its deepest ancestor that still has room.
  const chainOf = (f: Folder): Folder[] => {
    const out: Folder[] = []
    let cur = f.parent_id ? byId.get(f.parent_id) : undefined
    while (cur) {
      out.unshift(cur)
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
    }
    return out
  }
  for (const f of list) {
    const chain = chainOf(f)
    if (chain.length >= FOLDER_DEPTH_MAX) f.parent_id = chain[FOLDER_DEPTH_MAX - 2]?.id ?? null
  }
  // One folder per person, first in tree order wins.
  const kids = childrenIndex(list)
  const claimed = new Set<string>()
  const visit = (parent: string | null) => {
    const run = kids.get(parent) || []
    renumber(run)
    for (const f of run) {
      const raw = Array.isArray(f.person_ids) ? f.person_ids : []
      f.person_ids = raw.filter(
        (p) => typeof p === 'string' && personExists(p) && !claimed.has(p) && !!claimed.add(p)
      )
      visit(f.id)
    }
  }
  visit(null)
}

/** Tree order (depth-first, siblings in order) — the roster's reading order. */
export function treeOrder(list: readonly Folder[]): Folder[] {
  const kids = childrenIndex(list)
  const out: Folder[] = []
  const seen = new Set<string>()
  const walk = (parent: string | null) => {
    for (const f of kids.get(parent) || []) {
      if (seen.has(f.id)) continue
      seen.add(f.id)
      out.push(f)
      walk(f.id)
    }
  }
  walk(null)
  return out
}
