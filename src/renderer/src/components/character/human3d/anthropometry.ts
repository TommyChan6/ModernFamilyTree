// Anthropometry for the 3D human: standard craniofacial + body landmarks
// located on the MORPHED cage, measurements in millimetres, and published
// population norms to judge them against — so "does this face look like a
// plausible person?" is a number a test can pin, not a matter of taste.
//
// Landmarks are defined on the reference (base) mesh, in decimetres, the way
// HumanBody.nearestVertex anchors things: a reference point → the nearest
// body vertex, or → a small candidate set from which the landmark is the
// vertex furthest along a direction on the morphed shape (the nose tip is
// "the most forward point of the nose" whatever the sliders do). They only
// depend on vertex POSITIONS of the base mesh, so a rebuilt human3d.bin that
// keeps the hm08 topology keeps every landmark.
//
// The eye opening is measured the way a viewer sees it: the subdivided lids
// are rasterized from the front and compared with the visible eyeball sphere
// (HumanStage draws it at 0.985 × the helper radius), giving the upper / lower
// lid margins relative to the pupil (MRD1 / MRD2) and the visible width.
//
// Pure: no THREE / DOM. Tests: tests/faceProportions.test.js

import type { HumanAsset } from './humanAsset'
import { applyStencil, catmullClark, type Subdivided } from './subdivision'

export type V3 = [number, number, number]

/** Landmark on the base mesh (character's left side for mirrored ones). */
export interface LandmarkDef {
  id: string
  /** Reference point (dm, base mesh). */
  ref: V3
  /** 0 / unset → the nearest body vertex. > 0 → the candidates within this
   *  radius; on a morphed shape the landmark is the one furthest along `dir`. */
  radius?: number
  dir?: V3
  /** Candidates only on the midline (|x| ≤ 0.03 dm). */
  midline?: boolean
  /** Also resolve the right-side twin (x mirrored) as `${id}.r`; the left is `${id}.l`. */
  mirror?: boolean
  /** A skeleton joint instead of a skin vertex: the bone whose HEAD it is. */
  joint?: string
  /** For a joint: use the bone's tail instead. */
  tail?: boolean
}

const M = 0.03 // midline tolerance (dm)

/**
 * Soft-tissue landmarks (Farkas 1994 definitions). Reference points were
 * picked on MakeHuman's hm08 base mesh by geometric search (profile extremes
 * on the midline, the vertex a corner target moves most, silhouette maxima).
 */
export const LANDMARKS: LandmarkDef[] = [
  // ── Midline profile ──
  { id: 'v', ref: [0, 8.48, 0.6], radius: 0.35, dir: [0, 1, 0], midline: true }, // vertex
  { id: 'tr', ref: [0, 7.94, 1.44], midline: true }, // trichion (hairline of the scalp mask)
  { id: 'g', ref: [0, 7.52, 1.53], radius: 0.15, dir: [0, 0, 1], midline: true }, // glabella
  { id: 'n', ref: [0, 7.32, 1.506], radius: 0.1, dir: [0, 0, -1], midline: true }, // nasion
  { id: 'prn', ref: [0, 6.91, 1.68], radius: 0.15, dir: [0, 0, 1], midline: true }, // pronasale
  { id: 'c', ref: [0, 6.83, 1.6], midline: true }, // columella (mid underside)
  // subnasale: the deepest point of the columella–lip angle (ties go to the upper one)
  { id: 'sn', ref: [0, 6.772, 1.559], radius: 0.035, dir: [0, 0.25, -1], midline: true },
  // labrale superius / inferius: the vermilion borders = the edges of the
  // painted lip region (lips mask ≥ 0.5) on the midline
  { id: 'ls', ref: [0, 6.6712, 1.6012], midline: true },
  // the most protrusive points of the lips (for Ricketts' E-line)
  { id: 'lsA', ref: [0, 6.67, 1.6], radius: 0.06, dir: [0, 0, 1], midline: true },
  { id: 'liA', ref: [0, 6.55, 1.565], radius: 0.06, dir: [0, 0, 1], midline: true },
  { id: 'stoU', ref: [0, 6.608, 1.553], midline: true }, // lower edge of the upper lip
  { id: 'stoL', ref: [0, 6.601, 1.54], midline: true }, // upper edge of the lower lip
  { id: 'li', ref: [0, 6.4885, 1.5565], midline: true },
  { id: 'sl', ref: [0, 6.43, 1.491], radius: 0.05, dir: [0, 0, -1], midline: true }, // sublabiale
  // pogonion (the radius stops short of the mentolabial sulcus' vertices)
  { id: 'pg', ref: [0, 6.3, 1.49], radius: 0.08, dir: [0, 0, 1], midline: true },
  // gnathion: the lowest chin point, nudged forward so a soft submental sag
  // doesn't pull it back under the jaw
  { id: 'gn', ref: [0, 6.17, 1.3], radius: 0.15, dir: [0, -1, 0.5], midline: true },
  // cervical point: the deepest (highest, furthest back) point of the angle
  // between the under-chin and the front of the neck; and the neck's front
  // ≈ 4 cm below it (the cervicomental angle's two arms)
  { id: 'cer', ref: [0, 6.07, 0.76], radius: 0.15, dir: [0, 0.7071, -0.7071], midline: true },
  { id: 'ncl', ref: [0, 5.64, 0.7], midline: true },
  { id: 'op', ref: [0, 7.5, -0.39], radius: 0.4, dir: [0, 0, -1], midline: true }, // opisthocranion
  // ── Paired ──
  { id: 'en', ref: [0.1817, 7.2799, 1.3835], mirror: true }, // endocanthion
  { id: 'ex', ref: [0.4394, 7.2874, 1.358], mirror: true }, // exocanthion
  { id: 'al', ref: [0.176, 6.87, 1.47], radius: 0.04, dir: [1, 0, 0], mirror: true }, // alare
  { id: 'ch', ref: [0.2714, 6.5934, 1.4105], mirror: true }, // cheilion
  { id: 'zy', ref: [0.7, 7.15, 0.8], radius: 0.13, dir: [1, 0, 0], mirror: true }, // zygion
  { id: 'go', ref: [0.48, 6.47, 0.68], radius: 0.1, dir: [1, 0, 0], mirror: true }, // gonion
  { id: 'eu', ref: [0.74, 7.65, 0.4], radius: 0.2, dir: [1, 0, 0], mirror: true }, // eurion
  // ── Body ──
  { id: 'top', ref: [0, 8.48, 0.6], radius: 0.6, dir: [0, 1, 0] }, // highest point
  { id: 'sole', ref: [1.5, -8.1, 0.6], radius: 1.4, dir: [0, -1, 0] }, // lowest point
  { id: 'acr', ref: [1.88, 5.64, 0.0], mirror: true }, // acromion (skin over its tip)
  // suprasternale (jugular notch): where the front of the neck turns onto the
  // sternum — the deepest, lowest point of that concavity on the midline
  { id: 'sst', ref: [0, 5.5, 0.75], radius: 0.25, dir: [0, -0.5, -1], midline: true },
  // thelion (nipple / bust point): the most forward point of the breast
  { id: 'thel', ref: [0.7733, 3.7958, 1.5928], radius: 0.25, dir: [0, 0, 1], mirror: true },
  { id: 'hip', ref: [1.7, 0.25, 0.1], radius: 0.55, dir: [1, 0, 0], mirror: true }, // trochanteric breadth
  { id: 'fingertip', ref: [4.784, 1.303, 3.015], radius: 0.3, dir: [0.15, -0.6, 0.5] }, // middle fingertip
  { id: 'toe', ref: [1.9, -7.95, 1.85], radius: 0.6, dir: [0, 0, 1] }, // tip of the longest toe
  { id: 'heel', ref: [2.15, -7.9, -0.45], radius: 0.4, dir: [0, 0, -1] }, // back of the heel
  // joints (virtual vertices — the rig's own centres)
  { id: 'jShoulder', ref: [0, 0, 0], joint: 'upperarm01.L' },
  { id: 'jElbow', ref: [0, 0, 0], joint: 'lowerarm01.L' },
  { id: 'jWrist', ref: [0, 0, 0], joint: 'wrist.L' },
  { id: 'jHip', ref: [0, 0, 0], joint: 'upperleg01.L' },
  { id: 'jKnee', ref: [0, 0, 0], joint: 'lowerleg01.L' },
  { id: 'jAnkle', ref: [0, 0, 0], joint: 'foot.L' }
]

/** Resolved landmark: candidate vertices + the direction that picks one. */
export interface ResolvedLandmark {
  key: string
  candidates: Uint32Array
  dir: V3 | null
}

export interface ResolvedLandmarks {
  byKey: Map<string, ResolvedLandmark>
}

const resolveCache = new WeakMap<HumanAsset, ResolvedLandmarks>()

function bodyVerts(a: HumanAsset): Uint32Array {
  return Uint32Array.from(new Set(a.groups.body.quads))
}

/** Resolve every landmark on this asset (cached). */
export function resolveLandmarks(a: HumanAsset): ResolvedLandmarks {
  const hit = resolveCache.get(a)
  if (hit) return hit
  const B = a.base
  const body = bodyVerts(a)
  const byKey = new Map<string, ResolvedLandmark>()
  for (const def of LANDMARKS) {
    for (const side of def.mirror ? ([1, -1] as const) : ([1] as const)) {
      const key = def.mirror ? `${def.id}.${side > 0 ? 'l' : 'r'}` : def.id
      if (def.joint) {
        const bone = a.bones.find((b) => b.name === def.joint)
        if (!bone) continue
        byKey.set(key, {
          key,
          candidates: Uint32Array.of(def.tail ? bone.tail : bone.head),
          dir: null
        })
        continue
      }
      const ref: V3 = [def.ref[0] * side, def.ref[1], def.ref[2]]
      const dir: V3 | null = def.dir ? [def.dir[0] * side, def.dir[1], def.dir[2]] : null
      const r2 = (def.radius || 0) ** 2
      const near: number[] = []
      let best = -1
      let bd = Infinity
      for (const v of body) {
        const x = B[v * 3]
        if (def.midline && Math.abs(x) > M) continue
        // keep each mirrored landmark on its own side
        if (def.mirror && (side > 0 ? x < 0 : x > 0)) continue
        const d = (x - ref[0]) ** 2 + (B[v * 3 + 1] - ref[1]) ** 2 + (B[v * 3 + 2] - ref[2]) ** 2
        if (d < bd) {
          bd = d
          best = v
        }
        if (r2 > 0 && d <= r2) near.push(v)
      }
      const candidates = r2 > 0 && near.length ? Uint32Array.from(near) : Uint32Array.of(best)
      byKey.set(key, { key, candidates, dir: candidates.length > 1 ? dir : null })
    }
  }
  const out = { byKey }
  resolveCache.set(a, out)
  return out
}

/** Landmark positions (dm) on a morphed cage. */
export function landmarkPositions(
  res: ResolvedLandmarks,
  cage: ArrayLike<number>
): Map<string, V3> {
  const out = new Map<string, V3>()
  for (const lm of res.byKey.values()) {
    let best = lm.candidates[0]
    if (lm.dir) {
      let bs = -Infinity
      const [dx, dy, dz] = lm.dir
      for (const v of lm.candidates) {
        const s = cage[v * 3] * dx + cage[v * 3 + 1] * dy + cage[v * 3 + 2] * dz
        if (s > bs) {
          bs = s
          best = v
        }
      }
    }
    out.set(lm.key, [cage[best * 3], cage[best * 3 + 1], cage[best * 3 + 2]])
  }
  // stomion: where the lips meet
  const u = out.get('stoU')
  const l = out.get('stoL')
  if (u && l) out.set('sto', [(u[0] + l[0]) / 2, (u[1] + l[1]) / 2, (u[2] + l[2]) / 2])
  return out
}

// ── Eye opening ──────────────────────────────────────────────────────────────

/** Visible eyeball scale HumanStage uses (the helper sphere hugs the lids). */
export const EYEBALL_SCALE = 0.985

export interface EyeAperture {
  /** Eyeball centre (dm) and visible radius (mm). */
  center: V3
  radiusMm: number
  /** Upper / lower lid margin above / below the pupil centre, front view (mm). */
  mrd1: number
  mrd2: number
  /** Palpebral fissure height through the pupil (mm) = mrd1 + mrd2. */
  height: number
  /** Visible eyeball width from the front (mm, the caruncle excluded). */
  width: number
}

interface EyePatch {
  sub: Subdivided
}
const patchCache = new WeakMap<HumanAsset, Map<string, EyePatch>>()

/** A local Catmull–Clark patch of the body around one eye (cached). */
function eyePatch(a: HumanAsset, side: 'l' | 'r'): EyePatch {
  let m = patchCache.get(a)
  if (!m) patchCache.set(a, (m = new Map()))
  const hit = m.get(side)
  if (hit) return hit
  const c = groupCentroid(a, a.base, `${side}-eye`)
  const q = a.groups.body.quads
  const qu = a.groups.body.quadUV
  const keepQ: number[] = []
  const keepUV: number[] = []
  const B = a.base
  const R = 0.55
  for (let f = 0; f < q.length; f += 4) {
    let near = false
    for (let k = 0; k < 4 && !near; k++) {
      const v = q[f + k]
      near =
        (B[v * 3] - c[0]) ** 2 + (B[v * 3 + 1] - c[1]) ** 2 + (B[v * 3 + 2] - c[2]) ** 2 < R * R
    }
    if (!near) continue
    for (let k = 0; k < 4; k++) {
      keepQ.push(q[f + k])
      keepUV.push(qu[f + k])
    }
  }
  const patch = { sub: catmullClark(keepQ, keepUV, a.uv) }
  m.set(side, patch)
  return patch
}

function groupCentroid(a: HumanAsset, pos: ArrayLike<number>, group: string): V3 {
  const g = a.groups[group]
  const ids = new Set(g ? g.quads : [])
  const c: V3 = [0, 0, 0]
  for (const i of ids) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k]
  const n = ids.size || 1
  return [c[0] / n, c[1] / n, c[2] / n]
}

/**
 * The eye opening seen from straight ahead (orthographic, −z), measured on
 * the subdivided lids against the visible eyeball sphere. `res` = raster
 * step in dm (0.002 = 0.2 mm).
 */
export function eyeAperture(
  a: HumanAsset,
  cage: ArrayLike<number>,
  side: 'l' | 'r' = 'l',
  res = 0.002
): EyeAperture {
  const g = a.groups[`${side}-eye`]
  const ids = new Set(g ? g.quads : [])
  const c = groupCentroid(a, cage, `${side}-eye`)
  let r = 0
  for (const i of ids)
    r += Math.hypot(cage[i * 3] - c[0], cage[i * 3 + 1] - c[1], cage[i * 3 + 2] - c[2])
  r = (r / (ids.size || 1)) * EYEBALL_SCALE
  const { sub } = eyePatch(a, side)
  const fine = applyStencil(sub.stencil, cage, new Float32Array(sub.fineCount * 3))
  const half = r * 2
  const x0 = c[0] - half
  const y0 = c[1] - r * 1.5
  const W = Math.round((half * 2) / res)
  const H = Math.round((r * 3) / res)
  const zb = new Float32Array(W * H).fill(-1e9)
  const q = sub.quads
  const tri = (i0: number, i1: number, i2: number) => {
    const ax = fine[i0 * 3]
    const ay = fine[i0 * 3 + 1]
    const az = fine[i0 * 3 + 2]
    const bx = fine[i1 * 3]
    const by = fine[i1 * 3 + 1]
    const bz = fine[i1 * 3 + 2]
    const cx = fine[i2 * 3]
    const cy = fine[i2 * 3 + 1]
    const cz = fine[i2 * 3 + 2]
    const minx = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / res))
    const maxx = Math.min(W - 1, Math.ceil((Math.max(ax, bx, cx) - x0) / res))
    const miny = Math.max(0, Math.floor((Math.min(ay, by, cy) - y0) / res))
    const maxy = Math.min(H - 1, Math.ceil((Math.max(ay, by, cy) - y0) / res))
    if (minx > maxx || miny > maxy) return
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(den) < 1e-14) return
    for (let py = miny; py <= maxy; py++) {
      const Y = y0 + py * res
      for (let px = minx; px <= maxx; px++) {
        const X = x0 + px * res
        const w0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den
        if (w0 < 0) continue
        const w1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den
        if (w1 < 0 || w0 + w1 > 1) continue
        const z = w0 * az + w1 * bz + (1 - w0 - w1) * cz
        const o = py * W + px
        if (z > zb[o]) zb[o] = z
      }
    }
  }
  for (let f = 0; f < q.length; f += 4) {
    tri(q[f], q[f + 1], q[f + 2])
    tri(q[f], q[f + 2], q[f + 3])
  }
  const open = (px: number, py: number) => {
    const dx = x0 + px * res - c[0]
    const dy = y0 + py * res - c[1]
    const s = r * r - dx * dx - dy * dy
    return s > 0 && c[2] + Math.sqrt(s) > zb[py * W + px]
  }
  // through the pupil: the open run that contains (or is nearest) the centre
  const pc = Math.round((c[0] - x0) / res)
  const cy0 = Math.round((c[1] - y0) / res)
  let top = -1
  let bot = -1
  for (let d = 0; d < H && top < 0; d++) {
    for (const py of [cy0 + d, cy0 - d]) {
      if (py < 0 || py >= H || !open(pc, py)) continue
      top = bot = py
      break
    }
  }
  if (top >= 0) {
    while (top + 1 < H && open(pc, top + 1)) top++
    while (bot - 1 >= 0 && open(pc, bot - 1)) bot--
  }
  let minX = Infinity
  let maxX = -Infinity
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++)
      if (open(px, py)) {
        minX = Math.min(minX, px)
        maxX = Math.max(maxX, px)
      }
  const mm = 100
  const mrd1 = top >= 0 ? (y0 + (top + 0.5) * res - c[1]) * mm : 0
  const mrd2 = bot >= 0 ? (c[1] - (y0 + (bot - 0.5) * res)) * mm : 0
  return {
    center: c,
    radiusMm: r * mm,
    mrd1,
    mrd2,
    height: top >= 0 ? mrd1 + mrd2 : 0,
    width: maxX >= minX ? (maxX - minX + 1) * res * mm : 0
  }
}

// ── Measurements ─────────────────────────────────────────────────────────────

const dist = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])

/** Angle at `b` (degrees) between b→a and b→c, in the sagittal (y, z) plane. */
function sagittalAngle(a: V3, b: V3, c: V3) {
  const u = [a[1] - b[1], a[2] - b[2]]
  const w = [c[1] - b[1], c[2] - b[2]]
  const cos = (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(w[0], w[1]))
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
}

/** Signed distance (mm) of `p` from the line a→b in the sagittal plane; + = in front. */
function aheadOfLine(p: V3, a: V3, b: V3) {
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const len = Math.hypot(dy, dz) || 1
  // normal pointing forward (+z) for a line running down the face
  let ny = -dz / len
  let nz = dy / len
  if (nz < 0) {
    ny = -ny
    nz = -nz
  }
  return ((p[1] - a[1]) * ny + (p[2] - a[2]) * nz) * 100
}

/** Every measurement for a morphed cage (mm, degrees, or ratios). */
export function measureShape(
  a: HumanAsset,
  cage: ArrayLike<number>,
  opts: { eyes?: boolean } = {}
): Record<string, number> {
  const P = landmarkPositions(resolveLandmarks(a), cage)
  const p = (k: string) => P.get(k) as V3
  const mm = (k1: string, k2: string) => dist(p(k1), p(k2)) * 100
  const stature = (p('top')[1] - p('sole')[1]) * 100
  const out: Record<string, number> = {
    // face widths
    'en-en': mm('en.l', 'en.r'),
    'ex-ex': mm('ex.l', 'ex.r'),
    'en-ex': (mm('en.l', 'ex.l') + mm('en.r', 'ex.r')) / 2,
    'al-al': mm('al.l', 'al.r'),
    'ch-ch': mm('ch.l', 'ch.r'),
    'zy-zy': mm('zy.l', 'zy.r'),
    'go-go': mm('go.l', 'go.r'),
    'eu-eu': mm('eu.l', 'eu.r'),
    'g-op': mm('g', 'op'),
    // face heights (midline profile)
    'v-gn': (p('v')[1] - p('gn')[1]) * 100,
    'tr-n': mm('tr', 'n'),
    'tr-g': mm('tr', 'g'),
    'n-sn': mm('n', 'sn'),
    'sn-gn': mm('sn', 'gn'),
    'n-gn': mm('n', 'gn'),
    'sn-sto': mm('sn', 'sto'),
    'sto-gn': mm('sto', 'gn'),
    'sn-ls': mm('sn', 'ls'),
    'ls-sto': mm('ls', 'sto'),
    'sto-li': mm('sto', 'li'),
    'sn-prn': mm('sn', 'prn'),
    // profile angles (degrees; the nasolabial / nasofrontal angles hinge on a
    // single columella / nasion vertex, so they are reported, not judged)
    nasolabial: sagittalAngle(p('c'), p('sn'), p('ls')),
    nasofrontal: sagittalAngle(p('g'), p('n'), p('prn')),
    convexity: sagittalAngle(p('g'), p('sn'), p('pg')),
    // Ricketts' esthetic line (nose tip → chin): lips sit behind it in profile
    eLineUpper: aheadOfLine(p('lsA'), p('prn'), p('pg')),
    eLineLower: aheadOfLine(p('liA'), p('prn'), p('pg')),
    // how far the mouth corners sit back from the upper lip's front (the lips
    // wrap round the dental arch; corners tuck into the cheek)
    cornerDepth: (p('lsA')[2] - (p('ch.l')[2] + p('ch.r')[2]) / 2) * 100,
    // the upper lip sits further behind the E-line than the lower (a pouting
    // upper lip that juts past the lower one reads as a muzzle)
    lipStep: aheadOfLine(p('liA'), p('prn'), p('pg')) - aheadOfLine(p('lsA'), p('prn'), p('pg')),
    // upper red lip as a share of both (≈ 0.45–0.5 measured, ≈ 0.4 the ideal)
    upperLipShare: dist(p('ls'), p('sto')) / (dist(p('ls'), p('sto')) + dist(p('sto'), p('li'))),
    // the chin: the mentolabial sulcus depth behind the lower-lip → chin
    // tangent (3.5 ± 2 mm, Lew 1992) and its angle (≈ 120–135°), how far the
    // soft-tissue chin sits behind the lower lip (+ = ahead), the lower third's
    // split (sto–gn ≈ 2.0–2.2 × sn–sto, Farkas) and the cervicomental angle
    // (≈ 105–125°; 116.6 ± 9.9 in Japanese adults)
    mentolabialDepth: -aheadOfLine(p('sl'), p('liA'), p('pg')),
    mentolabialAngle: sagittalAngle(p('liA'), p('sl'), p('pg')),
    chinProjection: (p('pg')[2] - p('liA')[2]) * 100,
    lowerFaceRatio: dist(p('sto'), p('gn')) / dist(p('sn'), p('sto')),
    cervicomental: sagittalAngle(p('gn'), p('cer'), p('ncl')),
    // body (mm) + proportions of stature
    stature,
    biacromial: mm('acr.l', 'acr.r'),
    hipBreadth: mm('hip.l', 'hip.r'),
    handLength: mm('jWrist', 'fingertip'),
    footLength: (p('toe')[2] - p('heel')[2]) * 100,
    upperArm: mm('jShoulder', 'jElbow'),
    forearm: mm('jElbow', 'jWrist'),
    thigh: mm('jHip', 'jKnee'),
    shank: mm('jKnee', 'jAnkle')
  }
  // eye level: the canon puts the eyes half-way down the head
  const eyeY = (p('en.l')[1] + p('ex.l')[1]) / 2
  out.eyeLevel = (p('v')[1] - eyeY) / (p('v')[1] - p('gn')[1])
  out.headRatio = out['v-gn'] / stature
  // fingertip to fingertip with the arms out: shoulder joints + two arms
  out.armSpan =
    Math.abs(p('jShoulder')[0]) * 200 + 2 * (out.upperArm + out.forearm + out.handLength)
  out.brachial = out.forearm / out.upperArm
  for (const k of [
    'biacromial',
    'hipBreadth',
    'handLength',
    'footLength',
    'upperArm',
    'forearm',
    'armSpan',
    'thigh',
    'shank'
  ])
    out[k + '/H'] = out[k] / stature
  Object.assign(out, measureBuild(a, cage, P, stature))
  if (opts.eyes !== false) {
    const l = eyeAperture(a, cage, 'l')
    const r = eyeAperture(a, cage, 'r')
    out.mrd1 = (l.mrd1 + r.mrd1) / 2
    out.mrd2 = (l.mrd2 + r.mrd2) / 2
    out.pfh = (l.height + r.height) / 2
    out.eyeWidth = (l.width + r.width) / 2
    out.eyeRadius = (l.radiusMm + r.radiusMm) / 2
  }
  return out
}

// ── Build: girths + leg length ───────────────────────────────────────────────
//
// Tape-measure girths as ratios of stature, taken the way ANSUR II measures
// them: the convex hull of a cross-section (a tape bridges hollows). Limb
// sections are cut perpendicular to the bone; the arm / neck / leg are told
// apart by each vertex's dominant skin bone, so a section never picks up the
// torso beside it (the rest pose holds the arms out, the legs apart).

const domCache = new WeakMap<HumanAsset, { dom: Int16Array; verts: Uint32Array }>()

function dominantBones(a: HumanAsset) {
  const hit = domCache.get(a)
  if (hit) return hit
  const dom = new Int16Array(a.meshVertexCount).fill(-1)
  for (let v = 0; v < a.meshVertexCount; v++) {
    let bw = -1
    for (let k = 0; k < 4; k++) {
      const w = a.skinWeight[v * 4 + k]
      if (w > bw) {
        bw = w
        dom[v] = a.skinIndex[v * 4 + k]
      }
    }
  }
  const verts = bodyVerts(a).filter((v) => v < a.meshVertexCount)
  const out = { dom, verts }
  domCache.set(a, out)
  return out
}

/** Perimeter of the convex hull of 2D points (monotone chain). */
export function hullPerimeter(pts: [number, number][]): number {
  if (pts.length < 3) return 0
  const s = pts.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const cr = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => {
    const h: [number, number][] = []
    for (const p of list) {
      while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop()
      h.push(p)
    }
    h.pop()
    return h
  }
  const h = half(s).concat(half(s.slice().reverse()))
  let sum = 0
  for (let i = 0; i < h.length; i++) {
    const p = h[i]
    const q = h[(i + 1) % h.length]
    sum += Math.hypot(p[0] - q[0], p[1] - q[1])
  }
  return sum
}

/** Girths (/H) and crotch height (/H) on a morphed cage. */
export function measureBuild(
  a: HumanAsset,
  cage: ArrayLike<number>,
  P: Map<string, V3>,
  stature: number
): Record<string, number> {
  const { dom, verts } = dominantBones(a)
  const names = a.bones.map((b) => b.name)
  const bone = (v: number) => names[dom[v]] || ''
  const joint = (name: string, tail = false): V3 => {
    const b = a.bones.find((x) => x.name === name)
    const i = b ? (tail ? b.tail : b.head) : 0
    return [cage[i * 3], cage[i * 3 + 1], cage[i * 3 + 2]]
  }
  const H = stature / 100 // dm
  const sole = (P.get('sole') as V3)[1]
  const isArm = (v: number) => /arm|hand|finger|wrist|metacarpal|shoulder/.test(bone(v))
  const isLeg = (v: number) => /leg|foot|toe/.test(bone(v))
  // horizontal section (x, z) at height y
  const slice = (y: number, tol: number, keep: (v: number) => boolean) => {
    const pts: [number, number][] = []
    for (const v of verts) {
      if (Math.abs(cage[v * 3 + 1] - y) > tol || !keep(v)) continue
      pts.push([cage[v * 3], cage[v * 3 + 2]])
    }
    return pts
  }
  const g = (pts: [number, number][]) => hullPerimeter(pts) / H
  // a section perpendicular to the segment A→B at fraction t
  const limb = (A: V3, B: V3, t: number, tol: number, re: RegExp) => {
    const ax: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
    const L = Math.hypot(ax[0], ax[1], ax[2]) || 1
    const u: V3 = [ax[0] / L, ax[1] / L, ax[2] / L]
    const c: V3 = [A[0] + ax[0] * t, A[1] + ax[1] * t, A[2] + ax[2] * t]
    const n1 = Math.hypot(u[1], u[0]) || 1
    const e1: V3 = [u[1] / n1, -u[0] / n1, 0]
    const e2: V3 = [
      u[1] * e1[2] - u[2] * e1[1],
      u[2] * e1[0] - u[0] * e1[2],
      u[0] * e1[1] - u[1] * e1[0]
    ]
    const pts: [number, number][] = []
    for (const v of verts) {
      if (cage[v * 3] <= 0 || !re.test(bone(v))) continue
      const d = [cage[v * 3] - c[0], cage[v * 3 + 1] - c[1], cage[v * 3 + 2] - c[2]]
      if (Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) > tol) continue
      const q: [number, number] = [
        d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2],
        d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2]
      ]
      if (Math.hypot(q[0], q[1]) < 0.9) pts.push(q)
    }
    return g(pts)
  }
  const hip = joint('upperleg01.L')
  const knee = joint('lowerleg01.L')
  const ankle = joint('foot.L')
  const sh = joint('upperarm01.L')
  const el = joint('lowerarm01.L')
  const wr = joint('wrist.L')
  const clav = joint('clavicle.L')
  const gn = (P.get('gn') as V3)[1]
  // crotch: the lowest midline point of the trunk
  let crotch = hip[1]
  for (const v of verts) {
    if (Math.abs(cage[v * 3]) > 0.04) continue
    const y = cage[v * 3 + 1]
    if (y > hip[1] - 2.5 && y < hip[1] + 0.5) crotch = Math.min(crotch, y)
  }
  // neck: the narrowest section between the collarbones and the chin — a
  // full ring only (just under the jaw the front skin follows the head bone,
  // and a back-only arc read as a pencil neck whenever the head shrank)
  const ring = (pts: [number, number][]) => {
    let cx = 0
    let cz = 0
    for (const [x, z] of pts) {
      cx += x / pts.length
      cz += z / pts.length
    }
    const ang = pts.map(([x, z]) => Math.atan2(z - cz, x - cx)).sort((p, q) => p - q)
    let gap = ang[0] + 2 * Math.PI - ang[ang.length - 1]
    for (let i = 1; i < ang.length; i++) gap = Math.max(gap, ang[i] - ang[i - 1])
    return gap < 1.75 // < 100°: an arc round less than ~3/4 of the neck isn't a ring
  }
  // (a 1.6 cm band per section: the neck's edge loops are ~1 cm apart, and a
  // thin slice caught a whole loop or a few stray vertices by turns — ±15 %)
  let neck = Infinity
  for (let y = clav[1]; y < gn; y += 0.04) {
    const pts = slice(y, 0.08, (v) => bone(v).startsWith('neck'))
    if (pts.length > 16 && ring(pts)) neck = Math.min(neck, g(pts))
  }
  let forearm = 0
  for (let t = 0.1; t < 0.5; t += 0.05)
    forearm = Math.max(forearm, limb(el, wr, t, 0.12, /^lowerarm0[12]\.L$/))
  const leftLeg = (v: number) => cage[v * 3] > 0.05 && !isArm(v)
  let calf = 0
  for (let y = ankle[1] + 0.4; y < knee[1] - 0.3; y += 0.05) {
    const pts = slice(y, 0.08, leftLeg)
    if (pts.length >= 8) calf = Math.max(calf, g(pts))
  }
  // buttocks: at their greatest protrusion (where the tape goes)
  let buttock = 0
  let buttockPts: [number, number][] = []
  for (let r = 0.46; r <= 0.56; r += 0.01) {
    const pts = slice(sole + r * H, 0.05, (v) => !isArm(v))
    const gg = g(pts)
    if (gg > buttock) {
      buttock = gg
      buttockPts = pts
    }
  }
  const trunk = (v: number) => !isArm(v) && !isLeg(v)
  const extent = (pts: [number, number][], axis: 0 | 1) => {
    let lo = Infinity
    let hi = -Infinity
    for (const p of pts) {
      lo = Math.min(lo, p[axis])
      hi = Math.max(hi, p[axis])
    }
    return pts.length ? (hi - lo) / H : NaN
  }
  // chest: ANSUR's tape / calipers go round at the bust point (women) or the
  // nipples (men) — the most forward point of the upper trunk
  const thL = P.get('thel.l')
  const thR = P.get('thel.r')
  const chestY = thL && thR ? (thL[1] + thR[1]) / 2 : sole + 0.72 * H
  const chestPts = slice(chestY, 0.06, trunk)
  const waistPts = slice(sole + 0.6025 * H, 0.06, trunk)
  // breadth / depth from a 2 cm band (one 1.2 cm slice can fall between two
  // edge loops at the flank and lose 3 cm of breadth)
  const waistBand = slice(sole + 0.6025 * H, 0.1, trunk)
  // ankle: the narrowest section above the ankle bones
  let ankleG = Infinity
  for (let y = ankle[1] + 0.25; y < ankle[1] + 1.5; y += 0.05) {
    const pts = slice(y, 0.1, leftLeg)
    if (pts.length >= 16 && ring(pts)) ankleG = Math.min(ankleG, g(pts))
  }
  const sst = P.get('sst')
  const acrL = P.get('acr.l')
  const acrR = P.get('acr.r')
  const top = P.get('top')
  // the natural waist: the narrowest trunk section between the hips and the
  // ribs (ANSUR's waist is a fixed 0.60 H; body styles move the real waist)
  let waistMin = Infinity
  for (let r = 0.55; r <= 0.7; r += 0.0075) {
    const pts = slice(sole + r * H, 0.06, (v) => !isArm(v) && !isLeg(v))
    if (pts.length >= 16 && ring(pts)) waistMin = Math.min(waistMin, g(pts))
  }
  return {
    'crotch/H': (crotch - sole) / H,
    'waistMinG/H': Number.isFinite(waistMin) ? waistMin : NaN,
    'neckG/H': Number.isFinite(neck) ? neck : NaN,
    'upperArmG/H': limb(sh, el, 0.55, 0.12, /^upperarm0[12]\.L$/),
    'forearmG/H': forearm,
    'wristG/H': limb(el, wr, 0.92, 0.08, /^(lowerarm02|wrist)\.L$/),
    'thighG/H': g(slice(crotch - 0.15, 0.05, leftLeg)),
    'calfG/H': calf,
    'waistG/H': g(waistPts),
    'buttockG/H': buttock,
    'chestG/H': g(chestPts),
    'chestDepth/H': extent(chestPts, 1),
    'chestBreadth/H': extent(chestPts, 0),
    'chestHeight/H': (chestY - sole) / H,
    'waistDepth/H': extent(waistBand, 1),
    'waistBreadth/H': extent(waistBand, 0),
    'buttockDepth/H': extent(buttockPts, 1),
    'ankleG/H': Number.isFinite(ankleG) ? ankleG : NaN,
    // head + neck: the vertex down to the jugular notch (a long neck reads
    // as a giraffe, a short one as hunched)
    'neckLen/H': sst && top ? (top[1] - sst[1]) / H : NaN,
    // shoulder slope: notch height minus acromion height (ANSUR: the
    // acromion sits level with or a few mm ABOVE the notch; sloping
    // shoulders drop it below)
    'shSlope/H': sst && acrL && acrR ? (sst[1] - (acrL[1] + acrR[1]) / 2) / H : NaN
  }
}

// ── Norms ────────────────────────────────────────────────────────────────────

export type Population = 'caucasian' | 'african' | 'asian'

/** [female mean, female SD, male mean, male SD]. */
export type SexNorm = [number, number, number, number]

export interface NormDef {
  label: string
  unit: 'mm' | 'deg' | 'ratio'
  /** Young-adult (≈18–30 y) values per population; missing ones fall back to the mean of the others. */
  pop: Partial<Record<Population, SexNorm>>
  /** Only judged for adults (18–65); children/elders have their own proportions. */
  adult?: boolean
  /** A girth that follows the build: only judged near average weight + muscle. */
  build?: boolean
  source: string
}

// Sources
// [F]  Farkas LG et al. North American White (NAW, 18–25 y) and African-American
//      (AA) norms, as tabulated against Kenyan data in Virdi SS, Wertheim D,
//      Naini FB, "Normative anthropometry and proportions of the Kenyan-African
//      face and comparative anthropometry in relation to African Americans and
//      North American Whites", Maxillofac Plast Reconstr Surg 2019;41:9
//      (PMC6384287), Tables 2, 3, 6.
// [M]  Othman SA et al., "Anthropometric Study of Three-Dimensional Facial
//      Morphology in Malay Adults", PLoS One 2016;11:e0164180 (PMC5051712) —
//      the East/South-East-Asian reference.
// [Fh] Farkas 1994 head width, quoted in Bogotá student norms (encolombia).
// [W]  Wen YF et al., "Inter-Ethnic/Racial Facial Variations: A Systematic
//      Review and Bayesian Meta-Analysis of Photogrammetric Studies", PLoS One
//      2015;10:e0134525 (PMC4527668) — profile angles.
// [P]  Kumar et al., "Normal periocular anthropometric measurements in an
//      Australian population", 2023 (PMC10371930): 20–39 y MRD1 3.65 ± 0.76,
//      MRD2 5.63 ± 0.80, PFH 9.29 ± 1.1; Caucasian/East-Asian/African alike.
// [A]  ANSUR II (Gordon et al. 2014, NATICK/TR-15/007) medians/SDs via the
//      NCSU Ergonomics Center summary tables, as ratios of stature.
// [D]  Drillis & Contini segment lengths as fractions of stature H, via
//      Winter, Biomechanics and Motor Control of Human Movement, Fig. 4.1.
// [R]  Ricketts RM, "Esthetics, environment, and the law of lip relation",
//      Am J Orthod 1968;54:272–289 (E-line); Sushner NI, Am J Orthod 1977;
//      Lew KK et al., J Oral Maxillofac Surg 1992 (approximate non-white means).
// [S]  Quanjer PH et al., "All-age relationship between arm span and height
//      in different ethnic groups", Eur Respir J 2014;44:905–912.
// [B]  Auerbach BM, Ruff CB, "Stature estimation formulae for indigenous North
//      American populations" / limb proportion data (brachial index), 2010.
// [A2] ANSUR II individual records (Gordon et al. 2014; public working
//      databases, 4082 men / 1986 women), subjects ≤ 35 y: mean ± SD of each
//      dimension / that subject's stature. Biceps and forearm are measured
//      FLEXED there; relaxed limbs (as the model stands) are taken ≈ 15 / 25
//      mm (upper arm, women / men) and 8 / 10 mm (forearm) smaller, matching
//      NHANES mid-upper-arm circumference for 20–29 y (≈ 29 / 33 cm).
export const NORMS: Record<string, NormDef> = {
  'en-en': {
    label: 'Intercanthal width',
    unit: 'mm',
    pop: {
      caucasian: [31.8, 2.3, 33.3, 2.7],
      african: [34.4, 2.5, 35.8, 2.8],
      asian: [35.0, 2.5, 35.7, 2.8]
    },
    adult: true,
    source: '[F] [M]'
  },
  'en-ex': {
    label: 'Eye fissure length',
    unit: 'mm',
    pop: {
      caucasian: [30.7, 1.2, 31.3, 1.3],
      african: [32.2, 2.0, 32.9, 1.7],
      asian: [29.4, 1.8, 31.1, 2.1]
    },
    adult: true,
    source: '[F] [M]'
  },
  'ex-ex': {
    label: 'Biocular width',
    unit: 'mm',
    pop: {
      caucasian: [87.8, 3.2, 91.2, 3.0],
      african: [92.9, 5.3, 96.8, 4.5],
      asian: [92.1, 3.2, 96.2, 4.6]
    },
    adult: true,
    source: '[F] [M]'
  },
  'al-al': {
    label: 'Nose width',
    unit: 'mm',
    pop: {
      caucasian: [31.4, 2.0, 34.9, 2.1],
      african: [40.1, 3.2, 44.1, 3.4],
      asian: [36.7, 2.4, 39.6, 2.3]
    },
    adult: true,
    source: '[F] [M]'
  },
  'ch-ch': {
    label: 'Mouth width',
    unit: 'mm',
    pop: {
      caucasian: [50.2, 3.5, 54.5, 3.0],
      african: [53.6, 4.0, 54.6, 4.1],
      asian: [48.0, 2.6, 50.8, 3.8]
    },
    adult: true,
    source: '[F] [M]'
  },
  'zy-zy': {
    label: 'Face width',
    unit: 'mm',
    pop: {
      caucasian: [130.0, 4.5, 139.1, 4.8],
      african: [130.5, 4.5, 138.7, 5.0]
    },
    adult: true,
    source: '[F]'
  },
  'go-go': {
    label: 'Jaw width',
    unit: 'mm',
    pop: {
      caucasian: [94.5, 4.5, 105.6, 5.9],
      african: [96.7, 4.5, 104.2, 5.9]
    },
    adult: true,
    source: '[F]'
  },
  'eu-eu': {
    label: 'Head width',
    unit: 'mm',
    pop: { caucasian: [144.4, 4.6, 151.1, 5.8] },
    adult: true,
    source: '[Fh]'
  },
  'tr-n': {
    label: 'Forehead height',
    unit: 'mm',
    pop: { caucasian: [63.0, 6.0, 67.1, 7.5], african: [67.1, 5.9, 72.0, 7.7] },
    adult: true,
    source: '[F]'
  },
  'n-sn': {
    label: 'Nose height',
    unit: 'mm',
    pop: {
      caucasian: [50.6, 3.1, 54.8, 3.3],
      african: [48.8, 3.7, 51.9, 3.0],
      asian: [49.2, 3.5, 54.1, 3.6]
    },
    adult: true,
    source: '[F] [M]'
  },
  'sn-gn': {
    label: 'Lower face height',
    unit: 'mm',
    pop: {
      caucasian: [64.3, 4.0, 72.6, 4.5],
      african: [71.5, 5.2, 78.9, 6.7],
      asian: [64.7, 4.2, 68.7, 4.6]
    },
    adult: true,
    source: '[F] [M]'
  },
  'sn-sto': {
    label: 'Upper lip height',
    unit: 'mm',
    pop: {
      caucasian: [20.1, 2.0, 22.3, 2.1],
      african: [24.5, 3.0, 26.1, 2.5],
      asian: [21.3, 1.8, 22.8, 2.1]
    },
    adult: true,
    source: '[F] [M]'
  },
  'ls-sto': {
    label: 'Upper red lip',
    unit: 'mm',
    pop: {
      caucasian: [8.7, 1.5, 7.8, 1.5],
      african: [13.3, 1.5, 13.6, 1.5],
      asian: [10.3, 1.6, 10.3, 1.9]
    },
    adult: true,
    source: '[F] [M]'
  },
  'sto-li': {
    label: 'Lower red lip',
    unit: 'mm',
    pop: {
      caucasian: [9.4, 1.6, 9.3, 1.6],
      african: [13.2, 1.5, 13.8, 1.5],
      asian: [9.8, 1.7, 10.2, 2.0]
    },
    adult: true,
    source: '[F] [M]'
  },
  convexity: {
    label: 'Facial convexity (g-sn-pg)',
    unit: 'deg',
    pop: {
      caucasian: [168, 5, 167.8, 5],
      african: [168.5, 5, 168.5, 5],
      asian: [169.5, 4.6, 166.9, 5.2]
    },
    adult: true,
    source: '[W] [M]'
  },
  eLineUpper: {
    label: 'Upper lip to E-line',
    unit: 'mm',
    // Ricketts 1968 (white adults: −4 ± 2); Black and East-Asian profiles
    // carry the lips further forward (approximate, after Sushner 1977 and
    // Lew et al. 1992)
    pop: { caucasian: [-4, 2, -4, 2], african: [1, 2.5, 1, 2.5], asian: [-1, 2, -1.5, 2] },
    adult: true,
    source: '[R]'
  },
  eLineLower: {
    label: 'Lower lip to E-line',
    unit: 'mm',
    pop: { caucasian: [-2, 2, -2, 2], african: [3, 2.5, 3, 2.5], asian: [0.5, 2, 0, 2] },
    adult: true,
    source: '[R]'
  },
  lipStep: {
    label: 'Lower lip ahead of upper (E-line)',
    unit: 'mm',
    // from the E-line means above: Ricketts −4 / −2 mm, African ≈ +1 / +3
    pop: { caucasian: [2, 1.5, 2, 1.5], african: [2, 1.8, 2, 1.8], asian: [1.5, 1.5, 1.5, 1.5] },
    adult: true,
    source: '[R]'
  },
  mrd1: {
    label: 'Upper lid above pupil (MRD1)',
    unit: 'mm',
    pop: { caucasian: [3.65, 0.76, 3.65, 0.76] },
    adult: true,
    source: '[P]'
  },
  mrd2: {
    label: 'Lower lid below pupil (MRD2)',
    unit: 'mm',
    pop: { caucasian: [5.4, 0.8, 5.6, 0.8] },
    adult: true,
    source: '[P]'
  },
  'biacromial/H': {
    label: 'Shoulder width / height',
    unit: 'ratio',
    pop: { caucasian: [365 / 1626, 0.011, 415 / 1755, 0.011] },
    adult: true,
    source: '[A]'
  },
  'hipBreadth/H': {
    label: 'Hip width / height',
    unit: 'ratio',
    pop: { caucasian: [353 / 1626, 0.016, 344 / 1755, 0.014] },
    adult: true,
    source: '[A]'
  },
  'handLength/H': {
    label: 'Hand length / height',
    unit: 'ratio',
    pop: { caucasian: [180 / 1626, 0.006, 193 / 1755, 0.006] },
    source: '[A] [D]'
  },
  'footLength/H': {
    label: 'Foot length / height',
    unit: 'ratio',
    pop: { caucasian: [244 / 1626, 0.007, 271 / 1755, 0.007] },
    source: '[A] [D]'
  },
  'armSpan/H': {
    label: 'Arm span / height',
    unit: 'ratio',
    // span ≈ height (the Vitruvian square); men a little longer, African
    // ancestry longer still (Quanjer PH et al., ERJ 2014 arm span / height)
    pop: { caucasian: [1.01, 0.025, 1.04, 0.025], african: [1.04, 0.025, 1.07, 0.025] },
    adult: true,
    source: '[S]'
  },
  brachial: {
    label: 'Forearm / upper arm',
    unit: 'ratio',
    // brachial index (radius / humerus) ≈ 0.74–0.80 (Auerbach & Ruff 2010);
    // between JOINT CENTRES the humeral head (~23 mm) and trochlea come off
    // the upper arm, so elbow→wrist / shoulder→elbow ≈ 0.84–0.88 (Winter's
    // 0.146 H / (0.186 H − the ≈ 0.02 H acromion-to-joint drop) ≈ 0.88)
    pop: { caucasian: [0.85, 0.04, 0.85, 0.04], african: [0.88, 0.04, 0.88, 0.04] },
    source: '[B]'
  },
  'thigh/H': {
    label: 'Thigh / height',
    unit: 'ratio',
    pop: { caucasian: [0.245, 0.012, 0.245, 0.012] },
    source: '[D]'
  },
  'shank/H': {
    label: 'Shank / height',
    unit: 'ratio',
    pop: { caucasian: [0.246, 0.012, 0.246, 0.012] },
    source: '[D]'
  },
  headRatio: {
    label: 'Head height / stature',
    unit: 'ratio',
    // [D]: vertex–chin = 0.130 H; total head height ≈ 13 % of stature (≈ 7.5 heads)
    pop: { caucasian: [0.133, 0.006, 0.13, 0.006] },
    adult: true,
    source: '[D]'
  },
  'crotch/H': {
    label: 'Crotch height / height',
    unit: 'ratio',
    pop: { caucasian: [0.4807, 0.0149, 0.482, 0.0141] },
    adult: true,
    source: '[A2]'
  },
  'neckG/H': {
    label: 'Neck girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.2012, 0.0113, 0.2244, 0.0148] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'upperArmG/H': {
    label: 'Upper arm girth (relaxed) / height',
    unit: 'ratio',
    pop: { caucasian: [0.1764, 0.0177, 0.1882, 0.0199] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'forearmG/H': {
    label: 'Forearm girth (relaxed) / height',
    unit: 'ratio',
    pop: { caucasian: [0.1566, 0.0106, 0.1697, 0.0122] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'wristG/H': {
    label: 'Wrist girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.0949, 0.0042, 0.0997, 0.0046] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'thighG/H': {
    label: 'Thigh girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.376, 0.0322, 0.3548, 0.034] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'calfG/H': {
    label: 'Calf girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.2287, 0.0165, 0.2225, 0.0169] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'waistG/H': {
    label: 'Waist girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.5208, 0.0578, 0.5241, 0.0616] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'buttockG/H': {
    label: 'Buttock girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.6231, 0.0425, 0.5773, 0.0429] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'chestG/H': {
    label: 'Chest girth (bust / nipple level) / height',
    unit: 'ratio',
    pop: { caucasian: [0.5746, 0.0475, 0.5949, 0.0481] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'chestDepth/H': {
    label: 'Chest depth / height',
    unit: 'ratio',
    pop: { caucasian: [0.1498, 0.0159, 0.1422, 0.0145] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'waistDepth/H': {
    label: 'Waist depth (omphalion) / height',
    unit: 'ratio',
    pop: { caucasian: [0.1283, 0.0181, 0.1313, 0.0185] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'waistBreadth/H': {
    label: 'Waist breadth (omphalion) / height',
    unit: 'ratio',
    pop: { caucasian: [0.1819, 0.019, 0.1834, 0.0195] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'buttockDepth/H': {
    label: 'Buttock depth / height',
    unit: 'ratio',
    pop: { caucasian: [0.1414, 0.0137, 0.1384, 0.015] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'ankleG/H': {
    label: 'Ankle girth / height',
    unit: 'ratio',
    pop: { caucasian: [0.1328, 0.0088, 0.1308, 0.0081] },
    adult: true,
    build: true,
    source: '[A2]'
  },
  'neckLen/H': {
    label: 'Vertex to jugular notch / height',
    unit: 'ratio',
    pop: { caucasian: [0.184, 0.007, 0.1818, 0.0069] },
    adult: true,
    source: '[A2]'
  },
  'shSlope/H': {
    label: 'Jugular notch above the acromion / height',
    unit: 'ratio',
    pop: { caucasian: [-0.0032, 0.0078, -0.0009, 0.008] },
    adult: true,
    source: '[A2]'
  },
  eyeLevel: {
    label: 'Eyes below the crown / head height',
    unit: 'ratio',
    // the canon: eyes half-way down the head (real adults ≈ 0.46–0.50)
    pop: { caucasian: [0.48, 0.02, 0.48, 0.02] },
    adult: true,
    source: 'neoclassical canon'
  }
}

export interface BodyLike {
  gender: number
  age: number
  african: number
  asian: number
  caucasian: number
  /** 0..1 macros (default 0.5): girth norms only apply near the average build. */
  weight?: number
  muscle?: number
}

/** Expected mean + SD for a measurement, blended over sex and ancestry. */
export function normFor(key: string, body: BodyLike): { mean: number; sd: number } | null {
  const def = NORMS[key]
  if (!def) return null
  const g = Math.max(0, Math.min(1, body.gender))
  const pops = Object.entries(def.pop) as [Population, SexNorm][]
  const sexed = new Map<Population, [number, number]>()
  for (const [k, [fm, fs, mm, ms]] of pops) sexed.set(k, [fm + (mm - fm) * g, fs + (ms - fs) * g])
  const fill = (): [number, number] => {
    let m = 0
    let s = 0
    for (const v of sexed.values()) {
      m += v[0]
      s += v[1]
    }
    return [m / sexed.size, s / sexed.size]
  }
  const raw: Record<Population, number> = {
    african: Math.max(0, body.african),
    asian: Math.max(0, body.asian),
    caucasian: Math.max(0, body.caucasian)
  }
  const sum = raw.african + raw.asian + raw.caucasian || 1
  let mean = 0
  for (const k of ['african', 'asian', 'caucasian'] as Population[])
    mean += (raw[k] / sum) * (sexed.get(k) || fill())[0]
  // mixture SD: within-group spread + between-group spread
  let v = 0
  for (const k of ['african', 'asian', 'caucasian'] as Population[]) {
    const [m, s] = sexed.get(k) || fill()
    v += (raw[k] / sum) * (s * s + (m - mean) ** 2)
  }
  return { mean, sd: Math.sqrt(v) }
}

export interface Judged {
  key: string
  label: string
  value: number
  mean: number
  sd: number
  z: number
}

/** Every measurement that has a norm for this body, with its z-score. */
export function judge(measures: Record<string, number>, body: BodyLike): Judged[] {
  const out: Judged[] = []
  const adult = body.age >= 18 && body.age <= 65
  const average =
    Math.abs((body.weight ?? 0.5) - 0.5) <= 0.15 && Math.abs((body.muscle ?? 0.5) - 0.5) <= 0.2
  for (const [key, def] of Object.entries(NORMS)) {
    if (def.adult && !adult) continue
    if (def.build && !average) continue
    const value = measures[key]
    if (!Number.isFinite(value)) continue
    const n = normFor(key, body)
    if (!n) continue
    out.push({ key, label: def.label, value, mean: n.mean, sd: n.sd, z: (value - n.mean) / n.sd })
  }
  return out
}
