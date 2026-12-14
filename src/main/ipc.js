import { app, shell } from 'electron'
import path from 'path'
import fs from 'fs'
import { randomUUID } from 'crypto'
import { getDB } from './db.js'
import { channelHandlers, WRITE_CHANNELS, nowStr } from '../shared/dbCore'
import { PUBLIC_CHANNELS, resolveSession, unwrapRequest } from '../shared/auth'
import {
  storeMediaFile,
  removeMediaFile,
  mediaDialogFilters,
  describePick,
  mediaPath
} from './mediaFiles.js'

// The Electron shell around the shared data core (src/shared/dbCore.ts).
// Every shared channel gets the same treatment: run the handler against the
// raw DB, save after writes, and wrap the result in the { success, data | error }
// envelope — exceptions never cross the process boundary. Only the genuinely
// platform-bound channels (file dialog, file bytes) are implemented here.

/** Platform services injected into the shared handlers. */
const env = {
  uuid: randomUUID,
  nowStr,
  // Simulated checkout only in unpackaged (dev) runs or with BILLING_SANDBOX=1;
  // packaged builds refuse checkout until a real provider is wired
  // (docs/MONETIZATION.md). Read lazily — `app` isn't ready at import time.
  get billingSandbox() {
    return !app.isPackaged || process.env.BILLING_SANDBOX === '1'
  },
  // Persist an image into userData/images and return its stored path. Accepts
  // either a picked file's path (copied) or a data: URL (decoded and written —
  // how renderer-generated images like character portraits arrive).
  storeImageFile(srcPath) {
    if (srcPath.startsWith('data:')) {
      const m = /^data:image\/([a-z0-9+.-]+);base64,(.+)$/i.exec(srcPath)
      if (!m) throw new Error('Unsupported image data URL')
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1] === 'svg+xml' ? 'svg' : m[1]
      const destPath = path.join(app.getPath('userData'), 'images', `${randomUUID()}.${ext}`)
      fs.writeFileSync(destPath, Buffer.from(m[2], 'base64'))
      return destPath
    }
    const filename = randomUUID() + path.extname(srcPath)
    const destPath = path.join(app.getPath('userData'), 'images', filename)
    fs.copyFileSync(srcPath, destPath)
    return destPath
  },
  // A stored image as a data: URL (copying / exporting a scene background —
  // src/shared/sceneBackdrop.ts). Only files inside userData/images; null if gone.
  readImageFile(filePath) {
    try {
      const root = path.resolve(app.getPath('userData'), 'images')
      const abs = path.resolve(filePath)
      if (!abs.startsWith(root + path.sep)) return null
      const ext = path.extname(abs).slice(1).toLowerCase()
      const mime = ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext
      return `data:image/${mime};base64,${fs.readFileSync(abs).toString('base64')}`
    } catch (_) {
      return null
    }
  },
  // Media attachments (src/shared/media.ts): userData/media/<ref>.
  storeMediaFile,
  removeMediaFile,
  // Best-effort delete of a stored image file (already-gone files are fine).
  removeImageFile(filePath) {
    try {
      fs.unlinkSync(filePath)
    } catch (_) {
      /* ignore */
    }
  }
}

export function registerHandlers(ipcMain, _app, dialog) {
  // ── All shared channels (projects/persons/relationships/factions/scenarios/
  //    images metadata/settings/globalSettings) ───────────────────────────────
  for (const [channel, handler] of Object.entries(channelHandlers)) {
    ipcMain.handle(channel, async (_event, raw) => {
      try {
        const { db, save } = getDB()
        // Auth middleware, the same shape a hosted server would run: unwrap
        // the request envelope, resolve the bearer token to a user, and
        // reject non-public channels without a live session.
        const { token, data } = unwrapRequest(raw)
        const ctx = { user: resolveSession(db, token, nowStr()), token }
        if (!ctx.user && !PUBLIC_CHANNELS.has(channel)) {
          return { success: false, error: 'Not signed in' }
        }
        const result = await handler(db, data, env, ctx)
        if (WRITE_CHANNELS.has(channel)) save()
        return { success: true, data: result }
      } catch (err) {
        return { success: false, error: err.message }
      }
    })
  }

  // ── images:bytes ───────────────────────────────────────────────────────────
  // Returns the raw bytes of an image file. The renderer wraps these in a
  // (same-origin) Blob and downscales via createImageBitmap → a tiny cached
  // thumbnail, so card/list views never decode or GPU-upload the full-resolution
  // photo while scrolling. Done in the renderer because Electron's nativeImage
  // can't decode WebP (the app's photo format) — Chromium can decode everything.
  ipcMain.handle('images:bytes', async (_event, raw) => {
    try {
      const { filePath } = unwrapRequest(raw).data || {}
      if (!filePath || !fs.existsSync(filePath)) return { success: false, error: 'missing' }
      return { success: true, data: fs.readFileSync(filePath) } // Buffer → Uint8Array in renderer
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // ── media:openDialog — pick audio / video / PDF files (several at once) ────
  ipcMain.handle('media:openDialog', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile', 'multiSelections'],
        filters: mediaDialogFilters()
      })
      if (result.canceled || !result.filePaths.length) return { success: true, data: [] }
      const picks = await Promise.all(result.filePaths.map(describePick))
      return { success: true, data: picks.filter(Boolean) }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // ── media:openExternal — hand a stored attachment to the OS's default app
  //    (codecs Chromium can't play). Only refs inside userData/media.
  ipcMain.handle('media:openExternal', async (_event, raw) => {
    try {
      const { ref } = unwrapRequest(raw).data || {}
      const p = mediaPath(ref)
      if (!p || !fs.existsSync(p)) return { success: false, error: 'missing' }
      const err = await shell.openPath(p)
      return err ? { success: false, error: err } : { success: true, data: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  // ── images:openDialog ──────────────────────────────────────────────────────
  ipcMain.handle('images:openDialog', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'] }]
      })
      if (result.canceled || !result.filePaths.length) return { success: true, data: null }
      return { success: true, data: result.filePaths[0] }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })
}
