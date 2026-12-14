import { app, BrowserWindow, ipcMain, protocol, dialog, net, shell } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url'
import { initDB } from './db.js'
import { registerHandlers } from './ipc.js'
import { serveMedia } from './mediaFiles.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Register appimg scheme as privileged BEFORE app ready
protocol.registerSchemesAsPrivileged([
  { scheme: 'appimg', privileges: { secure: true, standard: true, bypassCSP: true } },
  // Media attachments (mediaFiles.js): streamed with Range support so video seeks.
  {
    scheme: 'appmedia',
    privileges: {
      secure: true,
      standard: true,
      bypassCSP: true,
      supportFetchAPI: true,
      stream: true
    }
  }
])

let mainWindow = null

/** http(s) and mailto: the only schemes handed to the OS. */
function isExternalUrl(url) {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(url).protocol)
  } catch {
    return false
  }
}

/** Same page as the app: same origin for the dev server, the same file for a
 *  packaged build (a dropped file is file:// too, but a different path). */
function isAppUrl(url, current) {
  try {
    const next = new URL(url)
    const here = new URL(current)
    if (next.protocol === 'file:') {
      return here.protocol === 'file:' && next.pathname === here.pathname
    }
    return next.origin === here.origin
  } catch {
    return false
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    show: false,
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // Chromium's built-in PDF viewer (media attachments open PDFs in it).
      plugins: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // External links (lore pages, sources, house ads, the contact mailto) open in
  // the user's browser / mail app — never in a new Electron window that would
  // carry the preload bridge. Anything else asking for a window is refused.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url)) shell.openExternal(url).catch(() => {})
    return { action: 'deny' }
  })
  // And the app window itself never navigates off the app (a clicked link
  // without target, a dropped file or URL): external ones go to the browser.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url, mainWindow.webContents.getURL())) return
    event.preventDefault()
    if (isExternalUrl(url)) shell.openExternal(url).catch(() => {})
  })

  // The default menu's Zoom In accelerator is "Ctrl+Plus", which on most
  // keyboards requires Shift (Ctrl+Shift+=) — so plain Ctrl+= does nothing
  // while Ctrl+- works. Bind Ctrl+= / Ctrl+numpad+ ourselves.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.shift) return
    if (input.key === '=' || input.key === '+') {
      event.preventDefault()
      const wc = mainWindow.webContents
      wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 5))
    }
  })

  // Close confirmation when the working copy differs from the saved checkpoint.
  // Everything autosaves; Save commits a checkpoint, Discard reverts to it.
  let forceClose = false
  mainWindow.on('close', async (e) => {
    if (forceClose) return
    e.preventDefault()
    const dirty = await mainWindow.webContents
      .executeJavaScript('window.__hasUnsavedChanges ? window.__hasUnsavedChanges() : false')
      .catch(() => false)

    if (dirty) {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        buttons: ['Save & Close', 'Discard & Close', 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        title: 'Unsaved Changes',
        message: 'You have changes since your last saved checkpoint.',
        detail: 'Save commits a new checkpoint; Discard reverts to the last one.'
      })
      if (response === 0) {
        await mainWindow.webContents
          .executeJavaScript(
            'window.__saveCheckpoint ? window.__saveCheckpoint() : Promise.resolve()'
          )
          .catch(() => {})
        forceClose = true
        mainWindow.close()
      } else if (response === 1) {
        await mainWindow.webContents
          .executeJavaScript(
            'window.__discardChanges ? window.__discardChanges() : Promise.resolve()'
          )
          .catch(() => {})
        forceClose = true
        mainWindow.close()
      }
      // response === 2: Cancel, do nothing
    } else {
      forceClose = true
      mainWindow.close()
    }
  })

  if (process.env.NODE_ENV === 'development' && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  // Handle appimg:// protocol — serves image files from absolute paths
  // URL format: appimg://img/C%3A/Users/tommy/.../uuid.jpg
  protocol.handle('appimg', async (req) => {
    const urlObj = new URL(req.url)
    // pathname is like /C%3A/Users/tommy/.../uuid.jpg — decode it
    const filePath = decodeURIComponent(urlObj.pathname).replace(/^\//, '')
    return net.fetch('file:///' + filePath.replace(/\\/g, '/'))
  })

  // appmedia://media/<ref> — attachments in userData/media (src/main/mediaFiles.js)
  protocol.handle('appmedia', serveMedia)

  initDB()
  registerHandlers(ipcMain, app, dialog)
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
