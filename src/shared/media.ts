// Media attachments — a person's voice recordings, film clips and scanned
// letters / certificates (audio, video, PDF). Platform-free: the media:*
// channels (merged into dbCore's channelHandlers), the sanitizers every write
// goes through, quotas, cascades, project copy/import, and the small pure
// helpers the renderer's players use (waveform peaks, PDF page count, time
// formatting). Tests: tests/media.test.js.
//
// The FILE lives outside the DB: a record holds only `file`, a stored ref
// `<uuid>.<ext>`. The shells resolve it — desktop: userData/media/<ref>,
// served by the privileged `appmedia://` protocol (Range-capable, so video
// seeks); web: a Blob in the separate `familytree-media` IndexedDB store,
// keyed by the ref (never inside the main DB record, never a data URL).
// Several records may share one ref (a duplicated project shares its files),
// so a file is removed only once NO record references it (`releaseMediaFile`);
// under history the removal is deferred like image files (history.ts), so
// undoing a delete brings the attachment back with its file.

import type { AuthCtx, DB, DateValue, Env, MediaKind, MediaRecord, User } from './types'
import { sanitizeDate } from './chronicle'
import { toOrdinal } from './calendarMath'
import { limitsFor } from './auth'

// ── Catalog ───────────────────────────────────────────────────────────────────

export const MEDIA_KINDS: MediaKind[] = ['audio', 'video', 'pdf']

/** Accepted file extensions → kind + canonical mime. (`webm` is video unless
 *  the picker reports an audio/* mime.) */
export const MEDIA_TYPES: Record<string, { kind: MediaKind; mime: string }> = {
  mp3: { kind: 'audio', mime: 'audio/mpeg' },
  m4a: { kind: 'audio', mime: 'audio/mp4' },
  aac: { kind: 'audio', mime: 'audio/aac' },
  wav: { kind: 'audio', mime: 'audio/wav' },
  ogg: { kind: 'audio', mime: 'audio/ogg' },
  oga: { kind: 'audio', mime: 'audio/ogg' },
  opus: { kind: 'audio', mime: 'audio/ogg' },
  flac: { kind: 'audio', mime: 'audio/flac' },
  weba: { kind: 'audio', mime: 'audio/webm' },
  mp4: { kind: 'video', mime: 'video/mp4' },
  m4v: { kind: 'video', mime: 'video/mp4' },
  mov: { kind: 'video', mime: 'video/quicktime' },
  webm: { kind: 'video', mime: 'video/webm' },
  ogv: { kind: 'video', mime: 'video/ogg' },
  pdf: { kind: 'pdf', mime: 'application/pdf' }
}

/** Extensions per kind, for file-picker filters. */
export const MEDIA_EXTENSIONS: Record<MediaKind, string[]> = {
  audio: Object.keys(MEDIA_TYPES).filter((e) => MEDIA_TYPES[e].kind === 'audio'),
  video: Object.keys(MEDIA_TYPES).filter((e) => MEDIA_TYPES[e].kind === 'video'),
  pdf: ['pdf']
}

/** The web picker's `accept` string. */
export const MEDIA_ACCEPT = [
  'audio/*',
  'video/*',
  'application/pdf',
  ...Object.keys(MEDIA_TYPES).map((e) => '.' + e)
].join(',')

/** Hard cap per file, whatever the plan (a 50 MB film is fine; a 4 GB one is
 *  not something the app should be holding). */
export const MEDIA_FILE_MAX = 200 * 1024 * 1024

/** Waveform resolution stored on audio records. */
export const PEAK_BARS = 96

/** A stored poster frame (video) is a small inline JPEG, capped here. */
export const POSTER_MAX_CHARS = 60_000

const UUID_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,5}$/

/** Is this a well-formed stored file ref (`<uuid>.<ext>`)? Anything else —
 *  a path, a URL, `..` — is refused by both shells. */
export function isMediaRef(ref: unknown): ref is string {
  return typeof ref === 'string' && UUID_REF.test(ref)
}

/** Lower-case extension of a file name ('' when none). */
export function extOf(name: unknown): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(String(name ?? '').trim())
  return m ? m[1].toLowerCase() : ''
}

/** What kind of attachment a file is, by mime first then extension; null =
 *  not something we keep. */
export function mediaKindOf(mime: unknown, name: unknown): MediaKind | null {
  const m = String(mime ?? '').toLowerCase()
  if (m === 'application/pdf') return 'pdf'
  if (m.startsWith('audio/')) return 'audio'
  if (m.startsWith('video/')) return 'video'
  return MEDIA_TYPES[extOf(name)]?.kind ?? null
}

/** Canonical mime for a file (the reported one when it agrees with the kind). */
export function mediaMimeOf(mime: unknown, name: unknown): string {
  const kind = mediaKindOf(mime, name)
  const m = String(mime ?? '').toLowerCase()
  if (kind === 'pdf') return 'application/pdf'
  if (kind && m.startsWith(kind + '/') && /^[a-z]+\/[a-z0-9.+-]+$/.test(m)) return m
  return MEDIA_TYPES[extOf(name)]?.mime ?? (kind === 'audio' ? 'audio/mpeg' : 'video/mp4')
}

/** The stored ref for a fresh file. */
export function mediaRefFor(uuid: string, name: unknown, kind: MediaKind): string {
  const ext = extOf(name)
  return `${uuid}.${MEDIA_TYPES[ext] ? ext : kind === 'pdf' ? 'pdf' : kind === 'audio' ? 'mp3' : 'mp4'}`
}

// ── Sanitizers ───────────────────────────────────────────────────────────────

const str = (v: unknown, max: number): string =>
  String(v ?? '')
    .replace(/\s+$/u, '')
    .slice(0, max)

/** A title from a file name: no extension, separators to spaces. */
export function titleFromName(name: unknown): string {
  const base = String(name ?? '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[_]+/g, ' ')
    .trim()
  return base.slice(0, 120)
}

/** Waveform peaks: ≤ PEAK_BARS integers 0..100. */
export function sanitizePeaks(v: unknown): number[] | null {
  if (!Array.isArray(v) || !v.length) return null
  const out = v.slice(0, PEAK_BARS).map((x) => {
    const n = Number(x)
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0
  })
  return out
}

/** A small inline poster frame (jpeg/png/webp data URL) or null. */
export function sanitizePoster(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > POSTER_MAX_CHARS) return null
  return /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(v) ? v : null
}

const posNum = (v: unknown, max: number): number | null => {
  const n = Number(v)
  return v != null && v !== '' && Number.isFinite(n) && n >= 0 ? Math.min(n, max) : null
}

/** Apply a user edit (title, note, date, linked event, owner). `exists`
 *  checks person / event ids against the project. */
export function applyMediaPatch(
  rec: MediaRecord,
  data: Record<string, unknown>,
  exists: { person?: (id: string) => boolean; event?: (id: string) => boolean } = {}
): MediaRecord {
  if ('title' in data) rec.title = str(data.title, 200).trim() || titleFromName(rec.name) || ''
  if ('note' in data) rec.note = str(data.note, 4000)
  if ('date' in data) rec.date = sanitizeDate(data.date)
  if ('event_id' in data) {
    const id = typeof data.event_id === 'string' ? data.event_id : null
    rec.event_id = id && (!exists.event || exists.event(id)) ? id : null
  }
  if ('person_id' in data && typeof data.person_id === 'string') {
    if (!exists.person || exists.person(data.person_id)) rec.person_id = data.person_id
  }
  return rec
}

/** Apply what the renderer measured (never user-editable): duration, page
 *  count, waveform peaks, poster frame, picture size. */
export function applyMediaProbe(rec: MediaRecord, data: Record<string, unknown>): MediaRecord {
  if ('duration' in data) rec.duration = posNum(data.duration, 1e6)
  if ('pages' in data) {
    const p = posNum(data.pages, 100000)
    rec.pages = p == null ? null : Math.round(p) || null
  }
  if ('peaks' in data && rec.kind === 'audio') rec.peaks = sanitizePeaks(data.peaks)
  if ('poster' in data && rec.kind === 'video') rec.poster = sanitizePoster(data.poster)
  if ('width' in data) rec.width = posNum(data.width, 100000)
  if ('height' in data) rec.height = posNum(data.height, 100000)
  return rec
}

/** A complete, valid record from untrusted input (project-file import), or
 *  null when it can't be one. The file ref survives only when well-formed. */
export function sanitizeMediaRecord(
  raw: unknown,
  id: string,
  projectId: string,
  now: string
): MediaRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const kind = MEDIA_KINDS.includes(r.kind as MediaKind)
    ? (r.kind as MediaKind)
    : mediaKindOf(r.mime, r.name)
  if (!kind || typeof r.person_id !== 'string') return null
  const rec: MediaRecord = {
    id,
    project_id: projectId,
    person_id: r.person_id,
    event_id: null,
    kind,
    title: '',
    note: '',
    name: str(r.name, 200),
    mime: mediaMimeOf(r.mime, r.name || `x.${kind === 'pdf' ? 'pdf' : ''}`),
    size: posNum(r.size, 1e12) ?? 0,
    file: isMediaRef(r.file) ? r.file : '',
    duration: null,
    pages: null,
    width: null,
    height: null,
    peaks: null,
    poster: null,
    date: null,
    created_at: typeof r.created_at === 'string' ? r.created_at : now,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : now
  }
  applyMediaPatch(rec, { title: r.title, note: r.note, date: r.date, event_id: r.event_id })
  applyMediaProbe(rec, r)
  return rec
}

// ── Queries ──────────────────────────────────────────────────────────────────

const dateKey = (d: DateValue | null): number => {
  if (!d || d.year == null) return Infinity
  const o = toOrdinal(d)
  return o == null ? Infinity : o
}

/** Stable display order: dated first (oldest → newest), then by when added. */
export function compareMedia(a: MediaRecord, b: MediaRecord): number {
  const da = dateKey(a.date)
  const dbk = dateKey(b.date)
  if (da !== dbk) return da < dbk ? -1 : 1
  return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1
}

/** person id → their attachments (display order). */
export function mediaIndex(rows: MediaRecord[]): Map<string, MediaRecord[]> {
  const out = new Map<string, MediaRecord[]>()
  for (const m of [...rows].sort(compareMedia)) {
    const list = out.get(m.person_id)
    if (list) list.push(m)
    else out.set(m.person_id, [m])
  }
  return out
}

function tableOf(db: DB): Record<string, MediaRecord> {
  if (!db.media) db.media = {}
  return db.media
}

/** The active project's attachments, in display order. */
export function projectMedia(db: DB): MediaRecord[] {
  return Object.values(db.media || {})
    .filter((m) => m.project_id === db.activeProjectId)
    .sort(compareMedia)
}

/** Is any record (any project) still pointing at this stored file? */
export function mediaRefInUse(db: DB, ref: string): boolean {
  for (const m of Object.values(db.media || {})) if (m.file === ref) return true
  return false
}

/** Ask the shell to delete a stored file once no record references it (under
 *  history the removal is deferred until no snapshot needs it either). */
export function releaseMediaFile(db: DB, env: Env, ref: string): void {
  if (ref && !mediaRefInUse(db, ref)) env.removeMediaFile?.(ref)
}

// ── Usage / quotas ───────────────────────────────────────────────────────────

export interface MediaUsage {
  media: number
  maxMedia: number
  mediaBytes: number
  maxMediaBytes: number
}

/** Count + bytes of the attachments in the user's projects vs their plan. */
export function mediaUsageOf(db: DB, user: User): MediaUsage {
  const owned = new Set(
    Object.values(db.projects)
      .filter((p) => p.user_id === user.id)
      .map((p) => p.id)
  )
  let count = 0
  let bytes = 0
  for (const m of Object.values(db.media || {})) {
    if (!owned.has(m.project_id)) continue
    count++
    bytes += m.size || 0
  }
  const limits = limitsFor(user)
  return {
    media: count,
    maxMedia: limits.maxMedia,
    mediaBytes: bytes,
    maxMediaBytes: limits.maxMediaBytes
  }
}

/** The refusal for adding a file of `size` bytes, or null when it fits. The
 *  wording matches the api seam's plan-limit detector ("plan limit reached"). */
export function mediaQuotaError(usage: MediaUsage, size: number): string | null {
  if (size > MEDIA_FILE_MAX) return `File too large: the limit is ${formatBytes(MEDIA_FILE_MAX)}`
  if (usage.media >= usage.maxMedia) {
    return `Plan limit reached: ${usage.maxMedia} media files`
  }
  if (usage.mediaBytes + size > usage.maxMediaBytes) {
    return `Plan limit reached: ${formatBytes(usage.maxMediaBytes)} of media`
  }
  return null
}

// ── Cascades / copies (called from dbCore, one line each) ────────────────────

/** Person delete: their attachments go too (files released). */
export function dropPersonMedia(db: DB, env: Env, personId: string): void {
  const table = tableOf(db)
  const refs: string[] = []
  for (const [id, m] of Object.entries(table)) {
    if (m.person_id === personId) {
      refs.push(m.file)
      delete table[id]
    }
  }
  for (const r of refs) releaseMediaFile(db, env, r)
}

/** Story-event delete: attachments stay, just unlinked. */
export function unlinkEventMedia(db: DB, eventId: string): void {
  for (const m of Object.values(db.media || {})) if (m.event_id === eventId) m.event_id = null
}

/** Project delete: every attachment of the project (files released). */
export function dropProjectMedia(db: DB, env: Env, projectId: string): void {
  const table = tableOf(db)
  const refs: string[] = []
  for (const [id, m] of Object.entries(table)) {
    if (m.project_id === projectId) {
      refs.push(m.file)
      delete table[id]
    }
  }
  for (const r of refs) releaseMediaFile(db, env, r)
}

/** Duplicate / import: copy the rows with remapped ids. The files are SHARED
 *  (same ref) — refcounting keeps them alive until the last copy lets go. */
export function copyProjectMedia(
  src: DB,
  srcId: string,
  dst: DB,
  pid: string,
  uuid: () => string,
  personIds: Map<string, string>,
  eventIds: Map<string, string>
): void {
  for (const m of Object.values(src.media || {})) {
    if (m.project_id !== srcId) continue
    const person = personIds.get(m.person_id)
    if (!person) continue
    const id = uuid()
    tableOf(dst)[id] = {
      ...(JSON.parse(JSON.stringify(m)) as MediaRecord),
      id,
      project_id: pid,
      person_id: person,
      event_id: (m.event_id && eventIds.get(m.event_id)) || null
    }
  }
}

/** Import: re-sanitize the file's raw rows in place (dropping bad ones). */
export function sanitizeImportedMedia(src: DB, srcId: string, now: string): void {
  const table = tableOf(src)
  for (const [id, raw] of Object.entries(table)) {
    const rec = sanitizeMediaRecord(raw, id, srcId, now)
    if (!rec || !src.persons[rec.person_id]) delete table[id]
    else {
      if (rec.event_id && !src.events?.[rec.event_id]) rec.event_id = null
      table[id] = rec
    }
  }
}

// ── Channels ─────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (db: DB, data: any, env: Env, ctx?: AuthCtx) => unknown

function personInProject(db: DB, id: unknown): boolean {
  return typeof id === 'string' && db.persons[id]?.project_id === db.activeProjectId
}

function mediaInProject(db: DB, id: unknown): MediaRecord {
  const m = typeof id === 'string' ? db.media?.[id] : null
  if (!m || m.project_id !== db.activeProjectId) throw new Error('Attachment not found')
  return m
}

export const mediaHandlers: Record<string, Handler> = {
  'media:getAll'(db) {
    return projectMedia(db)
  },

  'media:getByPerson'(db, data) {
    return projectMedia(db).filter((m) => m.person_id === data?.personId)
  },

  // Attach a picked file: { personId, src, name, mime, size, title?, note?,
  // date?, event_id? }. `src` is what the shell's media:openDialog handed
  // back (desktop: the picked path; web: a pending-file token) — the shell's
  // env.storeMediaFile turns it into a stored ref.
  async 'media:add'(db, data, env, ctx) {
    const pid = db.activeProjectId
    if (!pid || !db.projects[pid]) throw new Error('Project not found')
    if (!personInProject(db, data?.personId)) throw new Error('Person not found')
    const kind = mediaKindOf(data?.mime, data?.name)
    if (!kind) throw new Error('Unsupported file type')
    const size = posNum(data?.size, 1e13) ?? 0
    if (size > MEDIA_FILE_MAX) {
      throw new Error(`File too large: the limit is ${formatBytes(MEDIA_FILE_MAX)}`)
    }
    if (ctx?.user) {
      const refusal = mediaQuotaError(mediaUsageOf(db, ctx.user), size)
      if (refusal) throw new Error(refusal)
    }
    if (!env.storeMediaFile) throw new Error('Media storage is not available here')
    const stored = await env.storeMediaFile(String(data?.src ?? ''), {
      name: String(data?.name ?? ''),
      kind,
      maxBytes: MEDIA_FILE_MAX
    })
    const now = env.nowStr()
    const id = env.uuid()
    const rec: MediaRecord = {
      id,
      project_id: pid,
      person_id: data.personId,
      event_id: null,
      kind,
      title: '',
      note: '',
      name: str(data?.name, 200),
      mime: mediaMimeOf(data?.mime, data?.name),
      size: stored.size,
      file: stored.ref,
      duration: null,
      pages: null,
      width: null,
      height: null,
      peaks: null,
      poster: null,
      date: null,
      created_at: now,
      updated_at: now
    }
    applyMediaPatch(
      rec,
      {
        title: data?.title ?? titleFromName(data?.name),
        note: data?.note ?? '',
        date: data?.date ?? null,
        event_id: data?.event_id ?? null
      },
      { event: (e) => db.events?.[e]?.project_id === pid }
    )
    tableOf(db)[id] = rec
    return rec
  },

  // A user edit (one undo step): title, note, date, linked event, owner.
  'media:update'(db, data, env) {
    const m = mediaInProject(db, data?.id)
    const pid = db.activeProjectId
    applyMediaPatch(m, data || {}, {
      person: (p) => personInProject(db, p),
      event: (e) => db.events?.[e]?.project_id === pid
    })
    m.updated_at = env.nowStr()
    return m
  },

  // What the renderer measured once (duration, pages, peaks, poster) — a
  // cache, not an edit, so NOT an undo step.
  'media:probe'(db, data) {
    const m = mediaInProject(db, data?.id)
    applyMediaProbe(m, data || {})
    return m
  },

  'media:delete'(db, data, env) {
    const m = mediaInProject(db, data?.id)
    delete tableOf(db)[m.id]
    releaseMediaFile(db, env, m.file)
    return { id: m.id }
  }
}

/** The media channels that write (the shells persist after them). */
export const MEDIA_WRITE_CHANNELS = ['media:add', 'media:update', 'media:probe', 'media:delete']

// ── Pure helpers for the players ─────────────────────────────────────────────

/** Bucket decoded PCM into `bars` peak heights 0..100 (max |sample| per
 *  bucket across channels, gently compressed so quiet speech still shows). */
export function computePeaks(channels: ArrayLike<number>[], bars = PEAK_BARS): number[] {
  const len = channels.reduce((m, c) => Math.max(m, c.length), 0)
  if (!len || bars < 1) return []
  const raw = new Array(bars).fill(0)
  for (let b = 0; b < bars; b++) {
    const s = Math.floor((b * len) / bars)
    const e = Math.max(s + 1, Math.floor(((b + 1) * len) / bars))
    // Sample at most ~2000 points per bucket — enough for a peak, cheap on hours.
    const step = Math.max(1, Math.floor((e - s) / 2000))
    let peak = 0
    for (const ch of channels) {
      for (let i = s; i < e && i < ch.length; i += step) {
        const v = Math.abs(ch[i])
        if (v > peak) peak = v
      }
    }
    raw[b] = peak
  }
  const max = Math.max(...raw)
  if (!(max > 0)) return raw.map(() => 0)
  return raw.map((v) => Math.round(Math.pow(v / max, 0.7) * 100))
}

/** Resample stored peaks to `n` bars for drawing (linear). */
export function resamplePeaks(peaks: number[] | null, n: number): number[] {
  if (!peaks?.length || n < 1) return new Array(Math.max(0, n)).fill(0)
  if (peaks.length === n) return peaks.slice()
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const x = (i / Math.max(1, n - 1)) * (peaks.length - 1)
    const a = Math.floor(x)
    const b = Math.min(peaks.length - 1, a + 1)
    out.push(peaks[a] + (peaks[b] - peaks[a]) * (x - a))
  }
  return out
}

/** Page count of a PDF from its raw text (latin1): the root /Pages /Count
 *  when present (largest wins — nested page trees), else counted /Page
 *  objects; null when neither is found (object streams hide both). */
export function pdfPageCount(text: string): number | null {
  let best = 0
  const countRe = /\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g
  for (let m = countRe.exec(text); m; m = countRe.exec(text)) {
    best = Math.max(best, Number(m[1] ?? m[2]) || 0)
  }
  if (best > 0) return best
  const pages = text.match(/\/Type\s*\/Page(?![a-zA-Z])/g)
  return pages?.length || null
}

/** "0:07", "3:07", "1:02:03" (seconds, floored). */
export function formatDuration(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

/** "820 KB", "12.4 MB", "1.2 GB". */
export function formatBytes(n: number | null | undefined): string {
  const v = Number(n) || 0
  if (v < 1024) return `${v} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let x = v / 1024
  let u = 0
  while (x >= 1024 && u < units.length - 1) {
    x /= 1024
    u++
  }
  return `${x >= 100 || u === 0 ? Math.round(x) : x.toFixed(1)} ${units[u]}`
}

/** An HTTP `Range` header against a file of `size` bytes (the desktop
 *  appmedia:// protocol; video seeking needs it): null = no/ignorable header
 *  (serve all), 'invalid' = unsatisfiable (416), else the inclusive span.
 *  Only single ranges — multipart ranges are served whole. */
export function parseRange(
  header: string | null | undefined,
  size: number
): { start: number; end: number } | 'invalid' | null {
  if (!header) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (!m[1] && !m[2])) return null
  if (size <= 0) return 'invalid'
  let start: number
  let end: number
  if (!m[1]) {
    // Suffix: the last N bytes.
    const n = Number(m[2])
    if (!n) return 'invalid'
    start = Math.max(0, size - n)
    end = size - 1
  } else {
    start = Number(m[1])
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  }
  if (start >= size || end < start) return 'invalid'
  return { start, end }
}

/** Keyboard seek: ←/→ move 5 s (Shift = 15 s), clamped to the clip. */
export function seekBy(current: number, duration: number, dir: -1 | 1, big = false): number {
  const d = Number.isFinite(duration) && duration > 0 ? duration : Infinity
  return Math.max(0, Math.min(d, current + dir * (big ? 15 : 5)))
}
