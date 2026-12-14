import { describe, it, expect, beforeEach } from 'vitest'
import { randomUUID } from 'crypto'
import { channelHandlers, createInitialDB } from '../src/shared/dbCore'
import { PLAN_LIMITS } from '../src/shared/auth'
import {
  MEDIA_FILE_MAX,
  PEAK_BARS,
  applyMediaPatch,
  computePeaks,
  extOf,
  formatBytes,
  formatDuration,
  isMediaRef,
  mediaIndex,
  mediaKindOf,
  mediaMimeOf,
  mediaQuotaError,
  mediaRefFor,
  parseRange,
  pdfPageCount,
  resamplePeaks,
  sanitizeMediaRecord,
  sanitizePeaks,
  sanitizePoster,
  seekBy,
  titleFromName
} from '../src/shared/media'
import {
  placeholderPeaks,
  seedOf,
  waveformShape
} from '../src/renderer/src/components/media/waveform'

// A fake file store standing in for userData/media (desktop) / the media
// IndexedDB store (web): picks are `pick:<name>:<size>` strings.
let files
let removed
const env = {
  uuid: () => randomUUID(),
  nowStr: () => '2026-01-01 00:00:00',
  storeImageFile: (p) => p,
  removeImageFile: () => {},
  async storeMediaFile(src, { name, kind, maxBytes }) {
    const size = Number(src.split(':')[2] || 0)
    if (size > maxBytes) throw new Error('File too large')
    const ref = mediaRefFor(randomUUID(), name, kind)
    files.add(ref)
    return { ref, size }
  },
  removeMediaFile(ref) {
    removed.push(ref)
    files.delete(ref)
  }
}
const invoke = (db, channel, data, ctx) => channelHandlers[channel](db, data, env, ctx)

let db
beforeEach(() => {
  files = new Set()
  removed = []
  db = createInitialDB(env)
})
const people = () => Object.values(db.persons).filter((p) => p.project_id === db.activeProjectId)
const add = (personId, name = 'Grandma speaking.mp3', size = 1000, extra = {}) =>
  invoke(db, 'media:add', { personId, src: `pick:${name}:${size}`, name, size, mime: '', ...extra })

describe('media kinds, refs and sanitizers (pure)', () => {
  it('tells audio, video and PDF apart by mime then extension', () => {
    expect(mediaKindOf('audio/mpeg', 'x.bin')).toBe('audio')
    expect(mediaKindOf('', 'letter.PDF')).toBe('pdf')
    expect(mediaKindOf('', 'wedding.mov')).toBe('video')
    expect(mediaKindOf('audio/webm', 'voice.webm')).toBe('audio')
    expect(mediaKindOf('', 'voice.webm')).toBe('video')
    expect(mediaKindOf('image/png', 'a.png')).toBeNull()
    expect(mediaKindOf('', 'notes.txt')).toBeNull()
    expect(mediaMimeOf('', 'a.m4a')).toBe('audio/mp4')
    expect(mediaMimeOf('application/octet-stream', 'b.pdf')).toBe('application/pdf')
    expect(extOf('C:\\x\\Song.FLAC')).toBe('flac')
  })

  it('only accepts well-formed stored refs (no paths, no traversal)', () => {
    const ref = mediaRefFor('0f8fad5b-d9cb-469f-a165-70867728950e', 'a.mp3', 'audio')
    expect(isMediaRef(ref)).toBe(true)
    expect(isMediaRef('../secret.mp3')).toBe(false)
    expect(isMediaRef('C:/Users/x.mp3')).toBe(false)
    expect(isMediaRef('0f8fad5b-d9cb-469f-a165-70867728950e.mp3/../../x')).toBe(false)
    // An unknown extension falls back to the kind's default.
    expect(mediaRefFor('0f8fad5b-d9cb-469f-a165-70867728950e', 'clip.xyz', 'video')).toMatch(
      /\.mp4$/
    )
  })

  it('makes titles from file names', () => {
    expect(titleFromName('C:\\scans\\letter_to_anna.pdf')).toBe('letter to anna')
    expect(titleFromName('wedding 1962.mp4')).toBe('wedding 1962')
  })

  it('sanitizes peaks, posters and patches', () => {
    expect(sanitizePeaks([150, -3, '40', 'x'])).toEqual([100, 0, 40, 0])
    expect(sanitizePeaks(new Array(500).fill(5))).toHaveLength(PEAK_BARS)
    expect(sanitizePeaks([])).toBeNull()
    expect(sanitizePoster('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA')
    expect(sanitizePoster('javascript:alert(1)')).toBeNull()
    expect(sanitizePoster('data:image/jpeg;base64,' + 'A'.repeat(70000))).toBeNull()
    const rec = { title: 'x', name: 'n.mp3', note: '', date: null, event_id: null, person_id: 'a' }
    applyMediaPatch(
      rec,
      { title: '   ', note: 'n'.repeat(5000), date: 1962, person_id: 'b' },
      {
        person: (id) => id === 'b'
      }
    )
    expect(rec.title).toBe('n')
    expect(rec.note).toHaveLength(4000)
    expect(rec.date.year).toBe(1962)
    expect(rec.person_id).toBe('b')
  })

  it('rebuilds a full record from untrusted rows (import)', () => {
    const rec = sanitizeMediaRecord(
      { person_id: 'p', name: 'a.wav', mime: 'audio/wav', file: '../../etc/passwd', size: -5 },
      'id1',
      'proj',
      'now'
    )
    expect(rec.kind).toBe('audio')
    expect(rec.file).toBe('') // a bad ref never survives
    expect(rec.size).toBe(0)
    expect(sanitizeMediaRecord({ person_id: 'p', name: 'a.txt' }, 'i', 'p', 'n')).toBeNull()
    expect(sanitizeMediaRecord({ name: 'a.mp3' }, 'i', 'p', 'n')).toBeNull()
  })

  it('orders attachments dated-first, oldest first', () => {
    const m = (id, year, created) => ({
      id,
      person_id: 'p',
      date:
        year == null
          ? null
          : { year, month: null, day: null, precision: 'year', calendar: 'gregorian' },
      created_at: created
    })
    const idx = mediaIndex([m('c', null, '1'), m('b', 1990, '3'), m('a', 1950, '9')])
    expect(idx.get('p').map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('media player helpers (pure)', () => {
  it('buckets PCM into normalized peaks', () => {
    const ch = new Float32Array(1000)
    for (let i = 500; i < 600; i++) ch[i] = i === 550 ? 0.8 : 0.2
    const peaks = computePeaks([ch], 10)
    expect(peaks).toHaveLength(10)
    expect(Math.max(...peaks)).toBe(100)
    expect(peaks[0]).toBe(0)
    expect(peaks[5]).toBe(100)
    expect(computePeaks([], 10)).toEqual([])
  })

  it('resamples peaks for drawing', () => {
    expect(resamplePeaks([0, 100], 3)).toEqual([0, 50, 100])
    expect(resamplePeaks(null, 4)).toEqual([0, 0, 0, 0])
  })

  it('counts PDF pages', () => {
    expect(pdfPageCount('<< /Type /Pages /Kids [3 0 R] /Count 7 >>')).toBe(7)
    expect(pdfPageCount('<< /Count 3 /Type /Pages >>')).toBe(3)
    expect(pdfPageCount('<</Type/Page>> <</Type /Page /Parent 2 0 R>> <</Type/Pages>>')).toBe(2)
    expect(pdfPageCount('garbage')).toBeNull()
  })

  it('parses HTTP ranges for streaming', () => {
    expect(parseRange(null, 100)).toBeNull()
    expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 })
    expect(parseRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 })
    expect(parseRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=200-', 100)).toBe('invalid')
    expect(parseRange('bytes=5-2', 100)).toBe('invalid')
    expect(parseRange('items=0-1', 100)).toBeNull()
    expect(parseRange('bytes=0-1,5-6', 100)).toBeNull()
  })

  it('formats times, sizes and seeks', () => {
    expect(formatDuration(7)).toBe('0:07')
    expect(formatDuration(187.9)).toBe('3:07')
    expect(formatDuration(3723)).toBe('1:02:03')
    expect(formatDuration(null)).toBe('0:00')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(12.4 * 1024 * 1024)).toBe('12.4 MB')
    expect(formatBytes(MEDIA_FILE_MAX)).toBe('200 MB')
    expect(seekBy(3, 60, -1)).toBe(0)
    expect(seekBy(58, 60, 1)).toBe(60)
    expect(seekBy(10, 60, 1, true)).toBe(25)
  })

  it('draws a stable, bounded waveform contour', () => {
    const pts = waveformShape([0, 50, 100], 200, 40, { n: 9, seed: 3 })
    expect(pts).toHaveLength(9)
    expect(pts[0].x).toBe(0)
    expect(pts[8].x).toBe(200)
    for (const p of pts) {
      expect(p.top).toBeLessThan(p.bottom)
      expect(p.top).toBeGreaterThan(-2)
      expect(p.bottom).toBeLessThan(42)
    }
    expect(waveformShape([10, 20], 100, 30, { seed: 5 })).toEqual(
      waveformShape([10, 20], 100, 30, { seed: 5 })
    )
    expect(placeholderPeaks(seedOf('abc'))).toEqual(placeholderPeaks(seedOf('abc')))
    expect(Math.min(...placeholderPeaks(7))).toBeGreaterThanOrEqual(0)
  })
})

describe('media channels', () => {
  it('attaches, lists, edits, probes and deletes', async () => {
    const [p] = people()
    const rec = await add(p.id, 'Grandma 1962.mp3', 4096)
    expect(rec).toMatchObject({ kind: 'audio', title: 'Grandma 1962', size: 4096, person_id: p.id })
    expect(isMediaRef(rec.file)).toBe(true)
    expect(files.has(rec.file)).toBe(true)
    expect(invoke(db, 'media:getAll')).toHaveLength(1)
    expect(invoke(db, 'media:getByPerson', { personId: p.id })).toHaveLength(1)

    const upd = invoke(db, 'media:update', {
      id: rec.id,
      title: 'Her voice',
      date: 1962,
      kind: 'pdf'
    })
    expect(upd.title).toBe('Her voice')
    expect(upd.date.year).toBe(1962)
    expect(upd.kind).toBe('audio') // never editable

    const probed = invoke(db, 'media:probe', {
      id: rec.id,
      duration: 61.5,
      peaks: [1, 2, 3],
      poster: 'data:image/jpeg;base64,AA'
    })
    expect(probed.duration).toBe(61.5)
    expect(probed.peaks).toEqual([1, 2, 3])
    expect(probed.poster).toBeNull() // posters are for films only

    invoke(db, 'media:delete', { id: rec.id })
    expect(invoke(db, 'media:getAll')).toHaveLength(0)
  })

  it('refuses unsupported files, strangers and oversize files', async () => {
    const [p] = people()
    await expect(add(p.id, 'notes.txt')).rejects.toThrow(/Unsupported/)
    await expect(add('nobody', 'a.mp3')).rejects.toThrow(/Person not found/)
    await expect(add(p.id, 'huge.mp4', MEDIA_FILE_MAX + 1)).rejects.toThrow(/too large/)
    expect(files.size).toBe(0)
    expect(() => invoke(db, 'media:update', { id: 'nope', title: 'x' })).toThrow(/not found/)
  })

  it('enforces the plan quota (count and bytes)', async () => {
    const [p] = people()
    const user = { id: 'u1', plan: 'free' }
    db.projects[db.activeProjectId].user_id = user.id
    const ctx = { user, token: 't' }
    const limits = PLAN_LIMITS.free
    expect(
      mediaQuotaError({ media: 0, maxMedia: 2, mediaBytes: 0, maxMediaBytes: 10 }, 11)
    ).toMatch(/plan limit reached/i)
    expect(mediaQuotaError({ media: 2, maxMedia: 2, mediaBytes: 0, maxMediaBytes: 10 }, 1)).toMatch(
      /plan limit reached/i
    )
    expect(
      mediaQuotaError({ media: 0, maxMedia: 2, mediaBytes: 0, maxMediaBytes: 10 }, 5)
    ).toBeNull()
    // Bytes: one file just under the cap fits, the next one doesn't.
    const big = MEDIA_FILE_MAX
    const rest = limits.maxMediaBytes - big + 1
    await invoke(
      db,
      'media:add',
      { personId: p.id, src: `pick:a.mp4:${big}`, name: 'a.mp4', size: big },
      ctx
    )
    await expect(
      invoke(
        db,
        'media:add',
        { personId: p.id, src: `pick:b.mp4:${rest}`, name: 'b.mp4', size: rest },
        ctx
      )
    ).rejects.toThrow(/plan limit reached/i)
    const usage = invoke(db, 'auth:usage', {}, ctx)
    expect(usage.media).toBe(1)
    expect(usage.maxMedia).toBe(limits.maxMedia)
  })

  it('undoes a delete with its file intact, and deletes the file once history lets go', async () => {
    const [p] = people()
    const rec = await add(p.id)
    invoke(db, 'media:delete', { id: rec.id })
    expect(removed).toEqual([]) // deferred: undo still needs it
    invoke(db, 'history:undo')
    expect(invoke(db, 'media:getAll').map((m) => m.id)).toEqual([rec.id])
    expect(files.has(rec.file)).toBe(true)
    invoke(db, 'history:redo')
    expect(invoke(db, 'media:getAll')).toHaveLength(0)
    // A fresh edit forks history: the redo-able state is gone, so is the file.
    invoke(db, 'persons:update', { id: p.id, bio: 'changed' })
    // …but the delete itself is still undoable until it falls off the stack.
    invoke(db, 'history:undo')
    invoke(db, 'history:undo')
    expect(invoke(db, 'media:getAll')).toHaveLength(1)
  })

  it('cascades on person delete and project delete', async () => {
    const [a, b] = people()
    const ra = await add(a.id, 'a.mp3')
    await add(b.id, 'b.pdf')
    invoke(db, 'persons:delete', { id: a.id })
    expect(invoke(db, 'media:getAll').map((m) => m.person_id)).toEqual([b.id])
    invoke(db, 'history:undo')
    expect(invoke(db, 'media:getAll')).toHaveLength(2)
    expect(files.has(ra.file)).toBe(true)

    const pid = db.activeProjectId
    const other = invoke(db, 'projects:create', { name: 'Other' })
    invoke(db, 'projects:delete', { id: pid })
    expect(Object.values(db.media).filter((m) => m.project_id === pid)).toHaveLength(0)
    expect(removed.length).toBeGreaterThanOrEqual(2)
    expect(other.id).toBeTruthy()
  })

  it('duplicates share files, and a file outlives one copy', async () => {
    const [p] = people()
    const rec = await add(p.id, 'film.mp4')
    const pid = db.activeProjectId
    const copy = invoke(db, 'projects:duplicate', { id: pid })
    const copied = Object.values(db.media).filter((m) => m.project_id === copy.id)
    expect(copied).toHaveLength(1)
    expect(copied[0].file).toBe(rec.file)
    expect(copied[0].person_id).not.toBe(p.id)
    invoke(db, 'projects:delete', { id: copy.id })
    expect(removed).not.toContain(rec.file) // the original still uses it
    invoke(db, 'projects:delete', { id: pid })
    expect(removed).toContain(rec.file)
  })

  it('unlinks attachments from a deleted story event', async () => {
    const [p] = people()
    const ev = invoke(db, 'events:save', { title: 'Wedding', person_ids: [p.id] })
    const evId = ev.id || ev.event?.id
    const rec = await add(p.id, 'w.mp4', 10, { event_id: evId })
    expect(rec.event_id).toBe(evId)
    invoke(db, 'events:delete', { id: evId })
    expect(invoke(db, 'media:getAll')[0].event_id).toBeNull()
  })
})
