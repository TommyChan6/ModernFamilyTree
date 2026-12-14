import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, createInitialDB } from '../src/shared/dbCore'
import {
  BACKDROP_SOURCE,
  backgroundHeight,
  sanitizeSceneBackground
} from '../src/shared/sceneBackdrop'

// The graph's background picture (graph/background/): a scene's
// layouts.background placement + an ImageRecord with source 'backdrop'.

const PNG_A = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'
const PNG_B = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNg'

const removed = []
const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p, // the web shell keeps data URLs inline
  removeImageFile: (p) => removed.push(p)
}
const invoke = (db, channel, data, ctx) => channelHandlers[channel](db, data, env, ctx)
const viaDisk = (v) => JSON.parse(JSON.stringify(v))
const graphScene = (db, pid) =>
  Object.values(db.scenes).find((s) => s.project_id === pid && s.view === 'graph') ||
  invoke(db, 'scenes:create', { view: 'graph', name: 'Scene 1', type: 'organic', layouts: {} })
const backdropsOf = (db, pid) =>
  Object.values(db.images).filter((i) => i.project_id === pid && i.source === BACKDROP_SOURCE)

let db
let pid
beforeEach(() => {
  removed.length = 0
  db = createInitialDB(env)
  pid = db.activeProjectId
})

/** Choose a picture for the project's graph scene (what the UI does). */
function choose(dataUrl = PNG_A) {
  const rec = invoke(db, 'images:addBackdrop', { dataUrl })
  const scene = graphScene(db, pid)
  scene.layouts = {
    ...(scene.layouts || {}),
    background: { imageId: rec.id, x: 10, y: 20, w: 900, stretch: 1, rot: 0.2, opacity: 0.7 }
  }
  return { rec, scene }
}

describe('sanitizeSceneBackground', () => {
  it('needs a picture id and fills safe defaults', () => {
    expect(sanitizeSceneBackground(null)).toBeNull()
    expect(sanitizeSceneBackground({ x: 1 })).toBeNull()
    const bg = sanitizeSceneBackground({ imageId: 'p', blend: 'overlay', opacity: 4, stretch: 0 })
    expect(bg).toMatchObject({ imageId: 'p', x: 0, y: 0, w: 1600, blend: 'normal', opacity: 1 })
    expect(bg.stretch).toBe(1)
    expect(bg.locked).toBe(false)
  })

  it('clamps stretch, wraps rotation and keeps the height on the picture aspect', () => {
    const bg = sanitizeSceneBackground({ imageId: 'p', w: 800, stretch: 99, rot: 7 })
    expect(bg.stretch).toBe(20)
    expect(bg.rot).toBeCloseTo(7 - 2 * Math.PI, 9)
    expect(backgroundHeight({ w: 800, stretch: 1 }, 2)).toBe(400)
    expect(backgroundHeight({ w: 800, stretch: 1.5 }, 2)).toBe(600)
  })
})

describe('images:addBackdrop', () => {
  it('stores a project picture that is no person photo', () => {
    const { rec } = choose()
    expect(db.images[rec.id]).toMatchObject({ source: BACKDROP_SOURCE, person_id: '' })
    expect(invoke(db, 'images:getBackdrops')).toEqual([{ id: rec.id, file_path: PNG_A }])
  })

  it('refuses anything that is not an image data URL', () => {
    expect(() => invoke(db, 'images:addBackdrop', { dataUrl: 'file:///etc/passwd' })).toThrow()
    expect(backdropsOf(db, pid)).toHaveLength(0)
  })

  it('replaces in place (same id) and undo brings the old picture back', () => {
    const { rec } = choose(PNG_A)
    const again = invoke(db, 'images:addBackdrop', { dataUrl: PNG_B, replaceId: rec.id })
    expect(again.id).toBe(rec.id)
    expect(db.images[rec.id].file_path).toBe(PNG_B)
    expect(removed).not.toContain(PNG_A) // deferred: the undo stack still needs it
    invoke(db, 'history:undo')
    expect(db.images[rec.id].file_path).toBe(PNG_A)
  })

  it('undo of a fresh pick removes the record (the placement then shows nothing)', () => {
    choose()
    invoke(db, 'history:undo')
    expect(backdropsOf(db, pid)).toHaveLength(0)
  })
})

describe('carrying pictures with projects', () => {
  it('projects:duplicate copies the picture and points the copy at it', () => {
    const { rec } = choose()
    const copy = invoke(db, 'projects:duplicate', { id: pid })
    const pics = backdropsOf(db, copy.id)
    expect(pics).toHaveLength(1)
    expect(pics[0].id).not.toBe(rec.id)
    expect(pics[0].file_path).toBe(PNG_A)
    const bg = graphScene(db, copy.id).layouts.background
    expect(bg.imageId).toBe(pics[0].id)
    expect(bg).toMatchObject({ x: 10, y: 20, w: 900, opacity: 0.7 })
  })

  it('a project file carries the picture through export → import', () => {
    const { rec } = choose()
    const file = viaDisk(invoke(db, 'projects:export', {}))
    expect(file.backdrops[rec.id]).toBe(PNG_A)
    const created = invoke(db, 'projects:import', { file })
    const pics = backdropsOf(db, created.id)
    expect(pics).toHaveLength(1)
    expect(graphScene(db, created.id).layouts.background.imageId).toBe(pics[0].id)
  })

  it('a file without the picture imports the scene without a background', () => {
    choose()
    const file = viaDisk(invoke(db, 'projects:export', {}))
    delete file.backdrops
    const created = invoke(db, 'projects:import', { file })
    expect(graphScene(db, created.id).layouts.background).toBeUndefined()
    expect(backdropsOf(db, created.id)).toHaveLength(0)
  })
})

describe('scenes:delete', () => {
  it('drops a picture no remaining scene shows, keeps a shared one', () => {
    const { rec, scene } = choose()
    const dup = invoke(db, 'scenes:duplicate', { id: scene.id }).scene
    invoke(db, 'scenes:delete', { id: scene.id })
    expect(db.images[rec.id]).toBeTruthy() // the duplicate still shows it
    invoke(db, 'scenes:delete', { id: dup.id })
    expect(db.images[rec.id]).toBeUndefined()
    expect(removed).toContain(PNG_A)
  })
})
