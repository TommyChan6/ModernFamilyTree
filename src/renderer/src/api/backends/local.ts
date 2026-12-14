import type { ApiBackend } from '../types'
import type { DB, Env } from '../../../../shared/types'
import {
  channelHandlers,
  WRITE_CHANNELS,
  createInitialDB,
  EMPTY_DB,
  migrateTreesToProjects,
  migrateYearsToDateValues,
  migrateScenariosToScenes,
  migrateFactionsToTags,
  migrateGraphStateToScenes,
  migrateSceneLayouts,
  migrateFieldSystem,
  migrateRelationshipTypes,
  nowStr
} from '../../../../shared/dbCore'
import { PUBLIC_CHANNELS, resolveSession, unwrapRequest } from '../../../../shared/auth'
import {
  mediaObjectUrl,
  pickMediaFiles,
  releaseObjectUrl,
  removeMediaFile,
  stageFile,
  storeMediaFile
} from './mediaStore'

// Browser-local backend: the same shared data core the Electron main process
// runs (src/shared/dbCore.ts), persisted to IndexedDB instead of a file on
// disk. This is what `npm run dev:web` uses, so the app runs end-to-end in a
// plain browser — no server, no account, no cost — and behaves identically to
// the desktop app by construction. The hosted deployment later adds an HTTP/
// Supabase backend beside this one; this local store then doubles as the
// offline/demo mode.
//
// Photos are stored as data: URLs inside the DB record itself (no separate
// file store), so getImageUrl is a passthrough and cascade deletes need no
// file cleanup.

// ── IndexedDB persistence (single key-value record holding the whole DB) ────
const IDB_NAME = 'familytree'
const IDB_STORE = 'kv'
const IDB_KEY = 'db'

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbGet(key: string): Promise<unknown> {
  const idb = await openIDB()
  try {
    return await new Promise((resolve, reject) => {
      const req = idb.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    idb.close()
  }
}

// ── The in-memory DB, loaded once and written back after every mutation ─────
const env: Env = {
  uuid: () => crypto.randomUUID(),
  nowStr,
  storeImageFile: (srcPath) => srcPath, // already a data: URL — store as-is
  removeImageFile: () => {}, // nothing external to delete
  // Media attachments: Blobs in their own IndexedDB store (mediaStore.ts).
  storeMediaFile,
  removeMediaFile,
  // Simulated checkout in dev (`npm run dev:web`) or when explicitly opted in;
  // a production build refuses checkout until a real provider is wired
  // (docs/MONETIZATION.md).
  billingSandbox: import.meta.env.DEV || import.meta.env.VITE_BILLING_SANDBOX === '1'
}

let dbPromise: Promise<DB> | null = null
function getLocalDB(): Promise<DB> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const stored = (await idbGet(IDB_KEY).catch(() => null)) as DB | null
      // Merge over the empty shape so tables added later always exist
      if (stored) {
        const merged = { ...EMPTY_DB(), ...stored }
        // One-time migrations for stores written before the overhaul:
        // tree → project rename, bare years → DateValues, scenarios → scenes,
        // factions → tags + joins + placements
        const renamed = migrateTreesToProjects(merged)
        const datesWrapped = migrateYearsToDateValues(merged)
        const scenesMade = migrateScenariosToScenes(merged)
        const factionsDissolved = migrateFactionsToTags(merged, env)
        const graphScenesMade = migrateGraphStateToScenes(merged, env)
        const sceneLayoutsMade = migrateSceneLayouts(merged)
        const fieldsAdopted = migrateFieldSystem(merged, env)
        const relTypesSeeded = migrateRelationshipTypes(merged, env)
        if (
          renamed ||
          datesWrapped ||
          scenesMade ||
          factionsDissolved ||
          graphScenesMade ||
          sceneLayoutsMade ||
          fieldsAdopted ||
          relTypesSeeded
        ) {
          void persist(merged)
        }
        return merged
      }
      const db = createInitialDB(env)
      void persist(db)
      return db
    })()
  }
  return dbPromise
}

// Writes are COALESCED: the whole DB is one record, and serializing it is the
// expensive part (at a few thousand people + inline photos, tens of ms of main
// thread per write — and it used to happen twice per write: a structuredClone
// snapshot, then IndexedDB's own clone). A burst of writes (a graph drag's
// autosave, a Sheet paste, typing in a form) now lands as ONE put a moment
// after the burst settles. `put()` clones synchronously when called, so the
// record is the state at flush time and no extra snapshot is needed. Pending
// state is flushed right away when the page is hidden or unloads.
const PERSIST_DELAY = 250 // ms of quiet before writing
const PERSIST_MAX_WAIT = 1500 // never hold a dirty DB longer than this
let pendingDb: DB | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null
let firstPendingAt = 0
let writeChain: Promise<void> = Promise.resolve()
let idbHandle: Promise<IDBDatabase> | null = null

function getIDB(): Promise<IDBDatabase> {
  if (!idbHandle) {
    idbHandle = openIDB().then((idb) => {
      // Another tab upgrading the store closes us; reopen on the next write.
      idb.onversionchange = () => {
        idb.close()
        idbHandle = null
      }
      return idb
    })
    idbHandle.catch(() => (idbHandle = null))
  }
  return idbHandle
}

function writeNow(db: DB): Promise<void> {
  writeChain = writeChain
    .then(() => getIDB())
    .then(
      (idb) =>
        new Promise<void>((resolve, reject) => {
          const tx = idb.transaction(IDB_STORE, 'readwrite')
          tx.objectStore(IDB_STORE).put(db, IDB_KEY) // cloned here, synchronously
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
          tx.onabort = () => reject(tx.error)
        })
    )
    .catch((err) => {
      idbHandle = null
      console.error('Local DB persist failed:', err)
    })
  return writeChain
}

function flushPersist(): Promise<void> {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = null
  const db = pendingDb
  pendingDb = null
  return db ? writeNow(db) : writeChain
}

// While the page is hidden or unloading, writes go straight through: the
// store flushes its own coalesced setting writes from pagehide /
// visibilitychange too, and those reach this backend a few microtasks AFTER
// the event (api.invoke is async) — whichever listener runs first, a timer
// set then might never fire.
let writeThrough = false

function persist(db: DB): void {
  if (writeThrough) {
    pendingDb = db
    void flushPersist()
    return
  }
  const now = Date.now()
  if (!pendingDb) firstPendingAt = now
  pendingDb = db
  if (persistTimer) clearTimeout(persistTimer)
  const wait = Math.max(0, Math.min(PERSIST_DELAY, firstPendingAt + PERSIST_MAX_WAIT - now))
  persistTimer = setTimeout(flushPersist, wait)
}

if (typeof window !== 'undefined') {
  const hide = () => {
    writeThrough = true
    if (pendingDb) void flushPersist()
  }
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', () => (writeThrough = false))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hide()
    else writeThrough = false
  })
}

/** Write any pending local changes now (tests, explicit saves). */
export function flushLocalDB(): Promise<void> {
  return flushPersist()
}

// ── Platform channels (the desktop uses a native dialog / fs for these) ─────
// Exported so the Supabase backend reuses the same picker for images:openDialog.
export function pickImageAsDataUrl(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/jpeg,image/png,image/gif,image/webp'
    input.onchange = () => {
      const file = input.files && input.files[0]
      if (!file) return resolve(null)
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    }
    input.addEventListener('cancel', () => resolve(null))
    input.click()
  })
}

async function imageBytes(filePath: string): Promise<Uint8Array> {
  const res = await fetch(filePath) // data: URLs are fetchable
  return new Uint8Array(await res.arrayBuffer())
}

// ── The backend ──────────────────────────────────────────────────────────────
export const localBackend: ApiBackend = {
  async invoke(channel, raw) {
    try {
      const { token, data } = unwrapRequest(raw)
      if (channel === 'images:openDialog') {
        return { success: true, data: await pickImageAsDataUrl() }
      }
      if (channel === 'media:openDialog') {
        return { success: true, data: await pickMediaFiles() }
      }
      if (channel === 'images:bytes') {
        const { filePath } = (data || {}) as { filePath?: string }
        if (!filePath) return { success: false, error: 'missing' }
        return { success: true, data: await imageBytes(filePath) }
      }
      const handler = channelHandlers[channel]
      if (!handler) return { success: false, error: `Unknown channel: ${channel}` }
      const db = await getLocalDB()
      // The same auth middleware the Electron shell (and later the server)
      // runs: token → user, and non-public channels require a live session.
      const ctx = { user: resolveSession(db, token, nowStr()), token }
      if (!ctx.user && !PUBLIC_CHANNELS.has(channel)) {
        return { success: false, error: 'Not signed in' }
      }
      const result = await handler(db, data, env, ctx)
      if (WRITE_CHANNELS.has(channel)) void persist(db)
      // Hand back a COPY, as Electron's IPC does: handlers return live DB rows,
      // and an update that mutates a row in place would otherwise return the
      // very object the store already holds — `arr[i] = res.data` is then a
      // no-op to Vue and computeds over it (auras, tag chips) go stale.
      return { success: true, data: result === undefined ? result : structuredClone(result) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  },
  getImageUrl: (ref) => ref || null,
  getMediaUrl: (ref) => mediaObjectUrl(ref),
  releaseMediaUrl: (ref) => releaseObjectUrl(ref),
  stageMediaFile: (file) => stageFile(file)
}
