import type { MediaKind } from '../../../../shared/types'
import { MEDIA_ACCEPT, mediaMimeOf, mediaRefFor } from '../../../../shared/media'

// The web build's media blob store (src/shared/media.ts): attachment bytes
// live in their OWN IndexedDB database, keyed by the stored ref — never in
// the main DB record (that one is rewritten whole on every save) and never as
// data URLs. Object URLs are created on demand, shared while in use and
// revoked when the last user lets go.
//
// Adding is two-step, like the desktop's path pick: a picked / dropped File is
// held in memory under a `pending:<uuid>` token (stageFile), and only once
// media:add has passed its quota checks does env.storeMediaFile move it into
// IndexedDB — a refused add leaves nothing behind.

const DB_NAME = 'familytree-media'
const STORE = 'blobs'

let handle: Promise<IDBDatabase> | null = null
function openDB(): Promise<IDBDatabase> {
  if (!handle) {
    handle = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => {
        const idb = req.result
        idb.onversionchange = () => {
          idb.close()
          handle = null
        }
        resolve(idb)
      }
      req.onerror = () => reject(req.error)
    })
    handle.catch(() => (handle = null))
  }
  return handle
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDB().then(
    (idb) =>
      new Promise<T>((resolve, reject) => {
        const tx = idb.transaction(STORE, mode)
        const req = fn(tx.objectStore(STORE))
        tx.oncomplete = () => resolve(req.result as T)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
  )
}

const getBlob = (ref: string) => run<Blob | undefined>('readonly', (s) => s.get(ref))
const putBlob = (ref: string, blob: Blob) => run<unknown>('readwrite', (s) => s.put(blob, ref))
const deleteBlob = (ref: string) => run<unknown>('readwrite', (s) => s.delete(ref))

// ── Pending (picked, not yet added) files ────────────────────────────────────
const pending = new Map<string, File>()

export interface MediaPick {
  src: string
  name: string
  size: number
  mime: string
}

/** Hold a File for a coming media:add; the pick carries the token. */
export function stageFile(file: File): MediaPick {
  const token = `pending:${crypto.randomUUID()}`
  pending.set(token, file)
  return { src: token, name: file.name, size: file.size, mime: file.type || '' }
}

/** media:openDialog on the web: a multi-file <input>. Resolves [] on cancel. */
export function pickMediaFiles(): Promise<MediaPick[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = MEDIA_ACCEPT
    input.onchange = () => resolve(Array.from(input.files || []).map(stageFile))
    input.addEventListener('cancel', () => resolve([]))
    input.click()
  })
}

// ── env hooks (local.ts) ─────────────────────────────────────────────────────
export async function storeMediaFile(
  src: string,
  opts: { name: string; kind: MediaKind; maxBytes: number }
): Promise<{ ref: string; size: number }> {
  const file = pending.get(src)
  if (!file) throw new Error('File not found')
  if (file.size > opts.maxBytes) throw new Error('File too large')
  const ref = mediaRefFor(crypto.randomUUID(), opts.name || file.name, opts.kind)
  try {
    await putBlob(ref, file)
  } catch {
    throw new Error('Could not store the file (the browser may be out of space)')
  }
  pending.delete(src)
  return { ref, size: file.size }
}

export function removeMediaFile(ref: string): void {
  const u = urls.get(ref)
  if (u) {
    URL.revokeObjectURL(u.url)
    urls.delete(ref)
  }
  deleteBlob(ref).catch(() => {})
}

// ── Object URLs, shared + refcounted ─────────────────────────────────────────
const urls = new Map<string, { url: string; users: number }>()
const loading = new Map<string, Promise<string | null>>()

// A dropped file may arrive with an empty type; the iframe PDF viewer and
// <video> sniff poorly without one, so re-type from the stored extension.
function typed(ref: string, blob: Blob): Blob {
  const mime = mediaMimeOf('', ref)
  return mime && blob.type !== mime ? blob.slice(0, blob.size, mime) : blob
}

export async function mediaObjectUrl(ref: string): Promise<string | null> {
  const have = urls.get(ref)
  if (have) {
    have.users++
    return have.url
  }
  let p = loading.get(ref)
  if (!p) {
    p = getBlob(ref)
      .then((blob) => (blob ? URL.createObjectURL(typed(ref, blob)) : null))
      .catch(() => null)
      .finally(() => loading.delete(ref))
    loading.set(ref, p)
  }
  const url = await p
  if (!url) return null
  const entry = urls.get(ref)
  if (entry) {
    // Two callers raced: keep the first URL, drop the duplicate.
    if (entry.url !== url) URL.revokeObjectURL(url)
    entry.users++
    return entry.url
  }
  urls.set(ref, { url, users: 1 })
  return url
}

export function releaseObjectUrl(ref: string): void {
  const u = urls.get(ref)
  if (!u) return
  if (--u.users <= 0) {
    URL.revokeObjectURL(u.url)
    urls.delete(ref)
  }
}
