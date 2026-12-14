// A graph scene's background image (a hand-drawn map, a floor plan, a school
// map…) laid under the tree. Pure, platform-free: used by dbCore (channels,
// project copy / export / import) and by the renderer (placement sanitizing).
//
// Storage: the picture is an ordinary ImageRecord with no person and
// `source: 'backdrop'` — so it rides the existing image pipeline (desktop: a
// file under userData/images served via appimg://; web: an inline data URL),
// the undo history (images are snapshotted; file deletion is deferred + GC'd)
// and project deletes. The PLACEMENT lives in the graph scene's layouts bag as
// `layouts.background` (arrangement, autosaved with the scene, undone through
// the journal) and points at the record by `imageId`.
//
// Project copies (duplicate / import) copy the picture too — a copy must never
// share (and so be able to delete) the original's file — and project files
// carry the pictures inline as data URLs in `backdrops`.

import type { DB, Env, ImageRecord, Scene } from './types'

/** ImageRecord.source marking a scene background (vs '' photos / 'character'). */
export const BACKDROP_SOURCE = 'backdrop'
/** Blend options: how the picture sits on the theme / surface below it. */
export const BACKDROP_BLENDS = ['normal', 'multiply', 'soft-light', 'tint'] as const
export type BackdropBlend = (typeof BACKDROP_BLENDS)[number]
/** Longest side the renderer downscales a picked picture to (px). */
export const BACKDROP_MAX_SIDE = 4096
/** Data URLs above this many characters are refused (≈ 36 MB of bytes). */
export const BACKDROP_MAX_CHARS = 48_000_000

/** layouts.background — the placement of a scene's picture, in WORLD units
 *  (the graph's y-down space): centre, width, rotation (radians). The height
 *  follows the PICTURE's own aspect × `stretch` (1 = undistorted), so swapping
 *  the picture (or undoing a swap) never squashes it. */
export interface SceneBackground {
  imageId: string
  x: number
  y: number
  w: number
  stretch: number
  rot: number
  opacity: number
  blend: BackdropBlend
  locked: boolean
}

const IMAGE_DATA_URL = /^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp|svg\+xml);base64,/i

export function isImageDataUrl(v: unknown): v is string {
  return typeof v === 'string' && IMAGE_DATA_URL.test(v) && v.length <= BACKDROP_MAX_CHARS
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** World height of a placement for a picture of aspect w / h. */
export function backgroundHeight(
  bg: Pick<SceneBackground, 'w' | 'stretch'>,
  aspect: number
): number {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1
  return (bg.w / a) * bg.stretch
}

/** A placement record made safe to draw (or null when it names no picture). */
export function sanitizeSceneBackground(raw: unknown): SceneBackground | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.imageId !== 'string' || !r.imageId) return null
  const w = Math.abs(num(r.w, 0))
  const stretch = Math.abs(num(r.stretch, 1))
  const blend = (BACKDROP_BLENDS as readonly string[]).includes(r.blend as string)
    ? (r.blend as BackdropBlend)
    : 'normal'
  let rot = num(r.rot, 0) % (2 * Math.PI)
  if (rot > Math.PI) rot -= 2 * Math.PI
  if (rot < -Math.PI) rot += 2 * Math.PI
  return {
    imageId: r.imageId,
    x: num(r.x, 0),
    y: num(r.y, 0),
    w: w > 1e-3 ? Math.min(w, 1e7) : 1600,
    stretch: Math.min(20, Math.max(0.05, stretch || 1)),
    rot,
    opacity: Math.min(1, Math.max(0, num(r.opacity, 0.85))),
    blend,
    locked: r.locked === true
  }
}

/** The background record in a scene's layouts bag (raw, unsanitized). */
function bagOf(scene: Scene): Record<string, unknown> | null {
  const bag = scene.layouts as Record<string, unknown> | undefined
  const bg = bag?.background
  return bg && typeof bg === 'object' ? (bg as Record<string, unknown>) : null
}

/** The project's background pictures (ImageRecords with source 'backdrop'). */
export function backdropRecords(db: DB, pid: string): ImageRecord[] {
  return Object.values(db.images).filter(
    (img) => img.project_id === pid && img.source === BACKDROP_SOURCE
  )
}

/** Image ids the given scenes' backgrounds point at. */
export function sceneBackdropIds(scenes: Scene[]): string[] {
  const out = new Set<string>()
  for (const s of scenes) {
    const id = bagOf(s)?.imageId
    if (typeof id === 'string' && id) out.add(id)
  }
  return [...out]
}

/** After a scene is deleted: drop the project's pictures no scene shows any
 *  more (they would only count against the photo quota). */
export function dropOrphanBackdrops(db: DB, pid: string, env: Env): void {
  const scenes = Object.values(db.scenes).filter((s) => s.project_id === pid)
  const used = new Set(sceneBackdropIds(scenes))
  for (const img of backdropRecords(db, pid)) {
    if (used.has(img.id)) continue
    delete db.images[img.id]
    env.removeImageFile(img.file_path)
  }
}

/** A new backdrop ImageRecord (the bytes already stored via env.storeImageFile). */
export function newBackdropRecord(env: Env, pid: string, filePath: string): ImageRecord {
  return {
    id: env.uuid(),
    project_id: pid,
    person_id: '',
    file_path: filePath,
    is_primary: false,
    role: '',
    source: BACKDROP_SOURCE,
    created_at: env.nowStr()
  }
}

/** The picture's bytes as a data URL (web stores them inline; desktop reads
 *  the file through env.readImageFile), or null when unavailable. */
export function backdropDataUrl(img: ImageRecord | undefined, env: Env): string | null {
  if (!img?.file_path) return null
  if (isImageDataUrl(img.file_path)) return img.file_path
  try {
    const data = env.readImageFile?.(img.file_path) ?? null
    return isImageDataUrl(data) ? data : null
  } catch {
    return null
  }
}

/**
 * Copy the pictures behind the copied scenes' backgrounds into `dst` (fresh
 * files, fresh records) and point the scenes at them. `scenes` are the NEW
 * scene rows (already in dst); `pid` the new project. A picture that can't be
 * read leaves its scene without a background rather than a dangling id.
 */
export function carryBackdrops(src: DB, dst: DB, scenes: Scene[], pid: string, env: Env): void {
  const copied = new Map<string, string | null>()
  for (const scene of scenes) {
    const bg = bagOf(scene)
    const oldId = bg && typeof bg.imageId === 'string' ? bg.imageId : null
    if (!bg || !oldId) continue
    if (!copied.has(oldId)) {
      const data = backdropDataUrl(src.images[oldId], env)
      let newId: string | null = null
      if (data) {
        try {
          const rec = newBackdropRecord(env, pid, env.storeImageFile(data))
          dst.images[rec.id] = rec
          newId = rec.id
        } catch {
          newId = null
        }
      }
      copied.set(oldId, newId)
    }
    const newId = copied.get(oldId)
    const layouts = scene.layouts as Record<string, unknown>
    if (newId) layouts.background = { ...bg, imageId: newId }
    else delete layouts.background
  }
}

/** The pictures a project file carries: { [imageId]: data URL }. */
export function exportBackdrops(db: DB, scenes: Scene[], env: Env): Record<string, string> {
  const out: Record<string, string> = {}
  for (const id of sceneBackdropIds(scenes)) {
    const data = backdropDataUrl(db.images[id], env)
    if (data) out[id] = data
  }
  return out
}

/** Seed an import's scratch DB with a project file's pictures (by their old
 *  ids, so carryBackdrops finds them like any source image). */
export function importBackdrops(src: DB, srcId: string, raw: unknown, now: string): void {
  if (!raw || typeof raw !== 'object') return
  for (const [id, data] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || !isImageDataUrl(data)) continue
    src.images[id] = {
      id,
      project_id: srcId,
      person_id: '',
      file_path: data,
      is_primary: false,
      role: '',
      source: BACKDROP_SOURCE,
      created_at: now
    }
  }
}
