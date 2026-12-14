// The graph's background picture — GraphCanvas glue (one instance, set up by
// GraphCanvas): resolves the active scene's placement (layouts.background) +
// the picture (store.backdropImages) onto the renderer's BackgroundImageLayer,
// and owns every edit — choose / replace / remove (data steps: one undo each),
// placement (arrangement steps on the journal, view 'graph-bg'), drop-a-file,
// place mode — plus the export painter.
//
// The Style Studio panel (style/BackgroundImagePanel.vue) and the on-canvas
// placer (BackgroundPlacer.vue) read and drive it through the reactive
// `graphBackground` below (null actions while no graph is mounted).

import { reactive } from 'vue'
import { api } from '../../../api'
import { translate as t } from '../../../i18n'
import { toast } from '../../../lib/dialogs.js'
import {
  BACKDROP_BLENDS,
  backgroundHeight,
  sanitizeSceneBackground
} from '../../../../../shared/sceneBackdrop'
import {
  blendLook,
  fitToBounds,
  meshTriangles,
  pictureToScreen,
  triangleAffine
} from './bgPlacement'
import { isImageFile, prepareBackdropImage } from './bgImageFile.js'

/** Shared state (panel + placer + GraphCanvas). */
export const graphBackground = reactive({
  mounted: false,
  sceneId: null,
  /** The active scene's sanitized placement (null = none). */
  bg: null,
  /** 'none' | 'loading' | 'ready' | 'missing' (stored, but it won't load) */
  status: 'none',
  /** Natural size of the loaded picture (aspect for the height). */
  iw: 0,
  ih: 0,
  url: null,
  busy: false,
  placing: false,
  /** A dropped file waiting for "Use as background": { x, y, w, h, file, name }. */
  drop: null,
  /** A file is being dragged over the canvas. */
  dragHint: false,
  /** Bumped on camera moves while placing (the placer re-projects). */
  camTick: 0,
  /** Snap guides fired by the current placer gesture: { x: [], y: [] } (world). */
  guides: null,
  actions: null
})

const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))

/** The drawable { x, y, w, h, rot } of a placement for a picture of iw × ih. */
export function placementOf(bg, iw, ih) {
  if (!bg) return null
  const aspect = iw > 0 && ih > 0 ? iw / ih : 1
  return { x: bg.x, y: bg.y, w: bg.w, h: backgroundHeight(bg, aspect), rot: bg.rot }
}

/**
 * opts: { store, layoutsOf(sceneId), activeSceneId (ref), schedulePersist(id),
 *         switchScene(id), getBounds() → world bounds | null, getLayer() → layer }
 */
export function useGraphBackground(opts) {
  const { store, layoutsOf, activeSceneId, schedulePersist, switchScene, getBounds } = opts
  const S = graphBackground
  let layer = null
  let developNext = false
  let coalesce = null // { key, before, timer } — one undo step per slider gesture

  // ── Resolve the active scene onto the layer ─────────────────────────────
  function rawBag(sceneId = activeSceneId.value) {
    return layoutsOf(sceneId)
  }
  function recordOf(id) {
    return store.backdropImages.find((r) => r.id === id) || null
  }
  function urlOf(rec) {
    if (!rec?.file_path) return null
    return rec.file_path.startsWith('data:') ? rec.file_path : api.getImageUrl(rec.file_path)
  }
  function themeId() {
    const th = store.theme
    return th === 'light' || th === 'ink' || th === 'medieval' ? th : 'dark'
  }

  function sync() {
    const sceneId = activeSceneId.value
    S.sceneId = sceneId
    const bg = sanitizeSceneBackground(rawBag(sceneId)?.background)
    const rec = bg ? recordOf(bg.imageId) : null
    // A placement whose picture is gone (removed, or its add undone) shows nothing.
    S.bg = rec ? bg : null
    const url = rec ? urlOf(rec) : null
    if (url !== S.url) {
      S.url = url
      S.iw = S.ih = 0
      S.status = url ? 'loading' : 'none'
    }
    if (!layer) return
    layer.set({
      url,
      placement: S.bg && S.iw ? placementOf(S.bg, S.iw, S.ih) : null,
      opacity: S.bg?.opacity ?? 1,
      blend: S.bg?.blend || 'normal',
      theme: themeId()
    })
    if (!S.bg && S.placing) S.placing = false
  }

  function attach(l) {
    layer = l
    if (!layer) return
    layer.onLoad = (w, h) => {
      S.iw = w
      S.ih = h
      S.status = 'ready'
      sync()
      if (developNext) {
        developNext = false
        layer.develop()
      }
    }
    layer.onError = () => {
      S.status = 'missing'
    }
    layer.onCamera = () => {
      if (S.placing) S.camTick++
    }
    sync()
  }

  // ── Edits ─────────────────────────────────────────────────────────────────
  function guardEdit() {
    if (store.readOnly) return false
    return !!activeSceneId.value
  }

  /** Write the active scene's background record; `record` = one undo step. */
  function writeBg(next, { record = true, label = 'background' } = {}) {
    const sceneId = activeSceneId.value
    const bag = rawBag(sceneId)
    if (!bag) return
    const before = clone(bag.background) || null
    if (record) store.recordLayoutStep({ view: 'graph-bg', sceneId, background: before }, label)
    if (next) bag.background = clone(next)
    else delete bag.background
    schedulePersist(sceneId)
    sync()
  }

  /** Patch the placement (place-mode gestures, panel controls). `coalesce`
   *  folds a slider's run of changes into one undo step. */
  function setBg(patch, { record = true, coalesceKey = null } = {}) {
    if (!guardEdit() || !S.bg) return
    const bag = rawBag()
    const cur = sanitizeSceneBackground(bag?.background)
    if (!cur) return
    const next = { ...cur, ...patch }
    if (coalesceKey) {
      if (!coalesce || coalesce.key !== coalesceKey) {
        flushCoalesce()
        coalesce = { key: coalesceKey, before: clone(bag.background), sceneId: S.sceneId }
      }
      clearTimeout(coalesce.timer)
      coalesce.timer = setTimeout(flushCoalesce, 600)
      writeBg(next, { record: false })
      return
    }
    writeBg(next, { record })
  }
  function flushCoalesce() {
    const c = coalesce
    coalesce = null
    if (!c) return
    clearTimeout(c.timer)
    store.recordLayoutStep(
      { view: 'graph-bg', sceneId: c.sceneId, background: c.before },
      'background'
    )
  }

  /** Another graph scene shows the same picture (a duplicated scene). */
  function sharedElsewhere(imageId) {
    return store.graphScenes.some(
      (s) => s.id !== activeSceneId.value && layoutsOf(s.id)?.background?.imageId === imageId
    )
  }

  /** Pick / replace the picture from a File. One undo step. */
  async function choose(file) {
    if (!guardEdit()) return false
    if (!isImageFile(file)) {
      toast(t('graphLooks.bg.notImage'), { tone: 'warning' })
      return false
    }
    S.busy = true
    try {
      let prepared
      try {
        prepared = await prepareBackdropImage(file)
      } catch {
        toast(t('graphLooks.bg.decodeFailed'), { tone: 'warning' })
        return false
      }
      const sceneId = activeSceneId.value
      const bag = rawBag(sceneId)
      const cur = sanitizeSceneBackground(bag?.background)
      const curRec = cur ? recordOf(cur.imageId) : null
      // Swap the picture in place unless another scene shares it.
      const replaceId = curRec && !sharedElsewhere(curRec.id) ? curRec.id : null
      const res = await store.addBackdropImage(prepared.dataUrl, replaceId)
      if (!res.success) {
        if (!res.error?.includes('limit')) toast(t('graphLooks.bg.saveFailed'), { tone: 'warning' })
        return false
      }
      const aspect = prepared.width / prepared.height
      if (activeSceneId.value !== sceneId) return true // switched meanwhile: it waits there
      // A fresh picture lands fitted to the tree; a replacement keeps its spot
      // (its height follows the new picture's own aspect).
      const base = cur && curRec ? cur : null
      const fit = fitToBounds(aspect, getBounds())
      const next = base
        ? { ...base, imageId: res.data.id }
        : {
            imageId: res.data.id,
            x: fit.x,
            y: fit.y,
            w: fit.w,
            stretch: 1,
            rot: 0,
            opacity: 0.85,
            blend: themeId() === 'dark' ? 'normal' : 'multiply',
            locked: false
          }
      // The data step is the undo for a pick: the placement rides along
      // silently (with its picture gone it simply shows nothing).
      developNext = true
      writeBg(next, { record: false })
      return true
    } finally {
      S.busy = false
    }
  }

  /** Take the picture away. One undo step. */
  async function remove() {
    if (!guardEdit() || !S.bg) return
    S.placing = false
    const id = S.bg.imageId
    if (sharedElsewhere(id)) {
      writeBg(null) // the picture stays for the other scene; this one lets go
      return
    }
    // The placement stays put (pointing at nothing) so an undo brings the
    // picture back exactly where it was.
    await store.deleteBackdropImage(id)
    sync()
  }

  function fit() {
    if (!guardEdit() || !S.bg || S.bg.locked) return
    const aspect = S.iw && S.ih ? S.iw / S.ih : 1
    const f = fitToBounds(aspect, getBounds())
    setBg({ x: f.x, y: f.y, w: f.w, stretch: 1, rot: 0 })
  }

  function setOpacity(v) {
    setBg({ opacity: Math.max(0, Math.min(1, v)) }, { coalesceKey: 'opacity' })
  }
  function setBlend(b) {
    if (BACKDROP_BLENDS.includes(b)) setBg({ blend: b })
  }
  function setLocked(v) {
    if (v) S.placing = false
    setBg({ locked: !!v })
  }
  function startPlace() {
    if (!guardEdit() || !S.bg || S.bg.locked || S.status !== 'ready') return
    if (store.activeView !== 'graph') store.activeView = 'graph'
    store.settingsOpen = false // the studio would cover the canvas
    S.placing = true
    S.camTick++
  }
  function endPlace() {
    S.placing = false
    S.guides = null
  }

  // ── Drag a file onto the canvas → "Use as background" ────────────────────
  function hasFiles(e) {
    return [...(e.dataTransfer?.types || [])].includes('Files')
  }
  /** dragover: true when it's a file drag (handled here). */
  function onDragOver(e) {
    if (!hasFiles(e) || store.readOnly) return false
    e.dataTransfer.dropEffect = 'copy'
    S.dragHint = true
    return true
  }
  function onDragLeave(e) {
    // Only when the pointer really left the canvas area (not a child).
    if (!e.currentTarget?.contains?.(e.relatedTarget)) S.dragHint = false
  }
  /** drop: true when handled (a file drop). `at` = area-relative point. */
  function onDrop(e, at) {
    if (!hasFiles(e)) return false
    S.dragHint = false
    if (store.readOnly) return true
    const file = [...(e.dataTransfer.files || [])].find(isImageFile)
    if (!file) {
      toast(t('graphLooks.bg.notImage'), { tone: 'warning' })
      return true
    }
    S.drop = { x: at.x, y: at.y, w: at.w, h: at.h, file, name: file.name || '' }
    return true
  }
  async function acceptDrop() {
    const d = S.drop
    S.drop = null
    if (d) await choose(d.file)
  }
  function cancelDrop() {
    S.drop = null
  }

  // ── Undo / redo of placement steps (journal view 'graph-bg') ─────────────
  function restoreStep(state) {
    if (!state || !store.scenes.some((s) => s.id === state.sceneId)) return null
    const bag = rawBag(state.sceneId)
    if (!bag) return null
    if (store.activeView !== 'graph') store.activeView = 'graph'
    const inverse = { view: 'graph-bg', sceneId: state.sceneId, background: clone(bag.background) }
    if (state.background) bag.background = clone(state.background)
    else delete bag.background
    schedulePersist(state.sceneId)
    if (state.sceneId !== activeSceneId.value) switchScene(state.sceneId)
    else sync()
    return inverse
  }

  // ── Export: the picture as the capture's underlay ────────────────────────
  /**
   * Paint the picture for a capture of width × height at camera `t` (same as
   * the renderer's exportFrame). Returns { canvas, blend } or null.
   */
  function paintExport(width, height, t) {
    const img = layer?.image
    if (!img || !S.bg) return null
    const p = placementOf(S.bg, S.iw, S.ih)
    const m = pictureToScreen(p, S.iw, S.ih, { ...t, vw: width, vh: height })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const g = canvas.getContext('2d')
    if (!g) return null
    const look = blendLook(S.bg.blend, themeId())
    g.globalAlpha = S.bg.opacity
    if (look.filter !== 'none') g.filter = look.filter
    g.imageSmoothingQuality = 'high'
    const tris = meshTriangles(m, S.iw, S.ih, 28)
    for (const tr of tris) {
      const A = triangleAffine(tr.src, tr.dst)
      if (!A) continue
      g.save()
      g.beginPath()
      // A hair of overdraw hides the seams between neighbouring triangles.
      const cx = (tr.dst[0].x + tr.dst[1].x + tr.dst[2].x) / 3
      const cy = (tr.dst[0].y + tr.dst[1].y + tr.dst[2].y) / 3
      tr.dst.forEach((q, i) => {
        const dx = q.x - cx,
          dy = q.y - cy
        const l = Math.hypot(dx, dy) || 1
        const x = q.x + (dx / l) * 0.6,
          y = q.y + (dy / l) * 0.6
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      })
      g.closePath()
      g.clip()
      g.setTransform(A[0], A[1], A[2], A[3], A[4], A[5])
      g.drawImage(img, 0, 0)
      g.restore()
    }
    return { canvas, blend: look.mix }
  }

  const actions = {
    choose,
    remove,
    fit,
    setOpacity,
    setBlend,
    setLocked,
    startPlace,
    endPlace,
    setBg,
    acceptDrop,
    cancelDrop
  }

  function mount() {
    S.mounted = true
    S.actions = actions
  }
  function unmount() {
    flushCoalesce()
    S.mounted = false
    S.actions = null
    S.placing = false
    S.drop = null
    S.dragHint = false
    layer = null
  }

  return {
    state: S,
    attach,
    sync,
    mount,
    unmount,
    restoreStep,
    onDragOver,
    onDragLeave,
    onDrop,
    paintExport,
    flushCoalesce
  }
}
