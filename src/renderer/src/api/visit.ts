import type { ApiResult, DB, Env, Project } from '../../../shared/types'
import { channelHandlers, EMPTY_DB, nowStr } from '../../../shared/dbCore'

// Read-only VISITS: someone else's shared tree opened in the real views.
//
// While a visit is active the api seam (index.ts) routes every project-scoped
// channel here instead of to the real backend. The visited project lives in a
// throwaway in-memory DB that runs the same shared core (`channelHandlers`),
// so every view reads it exactly as it reads the viewer's own projects —
// nothing about the views has to know they're visiting.
//
// The rules:
//   - Reads are served from the visit DB.
//   - DATA writes (people, traits, bonds, tags, images, maps, chronicle,
//     checkpoints…) are refused with READ_ONLY_ERROR — the viewer can't edit
//     the tree.
//   - ARRANGEMENT writes (scenes, group placements, per-project view settings)
//     apply to the visit DB only, so the viewer can switch layouts, drag
//     people around and restyle their view. They vanish when the visit ends;
//     nothing ever reaches the owner's data or the viewer's own projects.
//   - Account, billing, device settings and the viewer's project list keep
//     going to the real backend.
//
// When the hosted backend lands, beginVisit takes the shared project's rows
// from the server (RLS: public + access allows it) instead of a project file;
// the routing and the read-only rule stay as they are.

/** The error a refused write carries (matched by `isReadOnlyError`). */
export const READ_ONLY_ERROR = 'Read-only: you are visiting someone else’s tree'
export const isReadOnlyError = (msg: unknown): boolean =>
  typeof msg === 'string' && msg.startsWith('Read-only:')

/** Domains that always stay with the real backend (the viewer's account). */
const PASSTHROUGH_DOMAINS = new Set(['auth', 'billing', 'globalSettings', 'projects'])

/** Writes a visitor may make — they only rearrange their own view of the tree. */
const ARRANGEMENT_WRITES = new Set([
  'scenes:create',
  'scenes:rename',
  'scenes:duplicate',
  'scenes:save',
  'scenes:delete',
  'scene_tags:add',
  'scene_tags:addMany',
  'scene_tags:move',
  'scene_tags:setVisible',
  'scene_tags:remove',
  'settings:set'
])

/** Reads (and the arrangement writes above) are fine; everything else that
 *  could change the tree is refused. Exported for the tests. */
export function visitAllows(channel: string): boolean {
  if (ARRANGEMENT_WRITES.has(channel)) return true
  const action = channel.split(':')[1] || ''
  return /^(get|list)/.test(action) || channel === 'history:status' || channel === 'images:bytes'
}

/** Should this channel be answered by the visit (vs the real backend)? */
export function routesToVisit(channel: string): boolean {
  return !PASSTHROUGH_DOMAINS.has(channel.split(':')[0])
}

interface Visit {
  db: DB
  project: Project
  /** Image refs that belong to the visit (served as-is by getImageUrl). */
  imageRefs: Set<string>
}
let visit: Visit | null = null

const env: Env = {
  uuid: () => crypto.randomUUID(),
  nowStr,
  storeImageFile: (src) => src,
  removeImageFile: () => {},
  billingSandbox: false
}

export interface VisitOptions {
  /** Portrait URLs by person INDEX in the file's `rows.persons`. */
  portraits?: Array<[number, string]>
}

/** Open a project file as a read-only visit. Replaces any visit in progress. */
export async function beginVisit(file: unknown, opts: VisitOptions = {}): Promise<ApiResult> {
  try {
    const db = EMPTY_DB()
    // The same import the Project menu runs (sanitizers, default traits and
    // relationship types included) — just into a DB nobody persists.
    const project = (await channelHandlers['projects:import'](
      db,
      { file },
      env,
      undefined
    )) as Project
    db.activeProjectId = project.id
    const imageRefs = new Set<string>()
    if (opts.portraits?.length) {
      // copyProjectInto keeps the file's person order, so index i of the
      // file is the i-th person of the (otherwise empty) visit DB.
      const fileRows = ((file as { rows?: { persons?: Array<{ name?: string }> } }).rows?.persons ||
        []) as Array<{ name?: string }>
      const people = Object.values(db.persons)
      const now = nowStr()
      for (const [i, url] of opts.portraits) {
        const person = people[i]
        if (!person || !url || person.name !== fileRows[i]?.name) continue
        const id = env.uuid()
        db.images[id] = {
          id,
          project_id: project.id,
          person_id: person.id,
          file_path: url,
          is_primary: true,
          role: 'portrait',
          source: '',
          created_at: now
        }
        imageRefs.add(url)
      }
    }
    visit = { db, project, imageRefs }
    return { success: true, data: structuredClone(project) }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function endVisit(): void {
  visit = null
}

export function visitActive(): boolean {
  return visit !== null
}

/** The visited project row (a copy), or null. */
export function visitProject(): Project | null {
  return visit ? structuredClone(visit.project) : null
}

export function visitOwnsImage(ref: string | null | undefined): boolean {
  return !!(visit && ref && visit.imageRefs.has(ref))
}

/** Answer one channel against the visit DB. Call only while visitActive(). */
export async function visitInvoke(channel: string, data: unknown): Promise<ApiResult> {
  if (!visit) return { success: false, error: 'No visit in progress' }
  if (!visitAllows(channel)) return { success: false, error: READ_ONLY_ERROR }
  try {
    if (channel === 'images:bytes') {
      const { filePath } = (data || {}) as { filePath?: string }
      if (!filePath) return { success: false, error: 'missing' }
      const res = await fetch(filePath)
      return { success: true, data: new Uint8Array(await res.arrayBuffer()) }
    }
    const handler = channelHandlers[channel]
    if (!handler) return { success: false, error: `Unknown channel: ${channel}` }
    const result = await handler(visit.db, data, env, undefined)
    return { success: true, data: result === undefined ? result : structuredClone(result) }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}
