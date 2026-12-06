// Synthetic lower-face morph targets for the 3D human. MakeHuman ships only a
// handful of chin/jaw targets (chin width/height/projection/triangle/cleft,
// the jaw-angle drop `chin-bones`, prognathism and a tiny jaw-drop), so the
// controls a game creator has (jaw-angle width and position, jawline
// definition, a V-line taper, jowls, lower-face length, a square chin) are
// built here as smooth displacement fields over the REFERENCE mesh (hm08
// frame, decimetres; +y up, +z the face's front, +x the character's left) and
// stored as ordinary sparse targets (`x-…` names), so they blend, mirror,
// subdivide and calibrate like every other target. Pure and deterministic.
// The chin itself has its own set (pad fullness, the mentolabial crease, a
// round ↔ flat front, a round ↔ pointed profile, tilt), plus a lower-face
// size, the cheek hollow and the aegyo-sal roll under the lower lid — the
// controls MakeHuman lacks for the beauty-filtered East Asian look. The
// anatomy pass (catalog.ts ANATOMY_SHAPE) uses several of them on every face.
//
// Reference landmarks (anthropometry.ts): gnathion (0, 6.17, 1.30), pogonion
// (0, 6.30, 1.49), gonion (±0.48, 6.47, 0.68), subnasale (0, 6.77, 1.56). The
// mandible's lower border runs from the chin to the angle along
// y = 6.17 + 0.30 (|x| / 0.5)^2.2, z = 1.30 − 0.8 |x|^1.3 (fitted to the mesh).
// Teeth, tongue and eyeballs never deform: a field moves them rigidly by its
// value at the mouth (the lower-face length carries the mouth down)
// or leaves them alone.

import type { HumanTarget } from './humanAsset'

type Field = (x: number, y: number, z: number) => [number, number, number]

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Compact C² ellipsoid bump: 1 at the centre, 0 at the radii. */
function bump(dx: number, dy: number, dz: number, rx: number, ry: number, rz: number) {
  const q = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2
  return q < 1 ? (1 - q) ** 3 : 0
}

/** The mandible's lower border at |x| (y, z), from the chin to the angle. */
export function jawBorder(ax: number): [number, number] {
  const a = Math.min(0.6, Math.max(0, ax))
  return [6.17 + 0.3 * Math.pow(a / 0.5, 2.2), 1.3 - 0.8 * Math.pow(a, 1.3)]
}

/** The jaw angle's neighbourhood (the gonion and the ramus above it). */
function angleW(ax: number, y: number, z: number) {
  return bump(ax - 0.52, y - 6.55, z - 0.75, 0.3, 0.38, 0.4) * smooth(0.15, 0.4, ax)
}

/** Lips and the mouth's front: the jaw fields leave the mouth's shape alone. */
function mouthW(ax: number, y: number, z: number) {
  const q = Math.hypot(ax / 0.32, (y - 6.6) / 0.19, (z - 1.45) / 0.38)
  return 1 - smooth(0.8, 1.3, q)
}

const norm3 = (x: number, y: number, z: number): [number, number, number] => {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

/**
 * The fields, each at slider +1 (the paired `-decr`/`-in`/`-backward`
 * target is its negative). Amplitudes ≈ 2–3 SD of the real feature.
 */
export const JAW_FIELDS: Record<string, { field: Field; rigidMouth?: boolean }> = {
  // the gonial angle flares out / tucks in (bigonial width ± 14 mm)
  'x-jaw-angle-out': {
    field: (x, y, z) => {
      const w = angleW(Math.abs(x), y, z)
      return [Math.sign(x) * 0.07 * w, 0, 0]
    }
  },
  // the angle (and ramus) sits further forward / back
  'x-jaw-angle-forward': {
    field: (x, y, z) => [0, 0, 0.065 * angleW(Math.abs(x), y, z)]
  },
  // V-line: the lower jaw narrows from the angle toward the chin (the
  // Korean "V-line" contour) — more the further out it is — cheeks above,
  // the chin's centre and the mouth untouched
  'x-vline-incr': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const w =
        smooth(0.12, 0.4, ax) *
        smooth(5.95, 6.2, y) *
        (1 - smooth(6.45, 6.82, y)) *
        smooth(0.42, 0.8, z) *
        (1 - mouthW(ax * 0.85, y, z))
      return [-Math.sign(x) * 0.065 * w * Math.min(1, ax / 0.45), 0.01 * w, 0]
    }
  },
  // jowls / mandible fullness: soft tissue over the jaw body beside the chin
  'x-jowl-incr': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const w = bump(ax - 0.36, y - 6.36, z - 1.12, 0.2, 0.2, 0.28) * (1 - mouthW(ax, y, z))
      const n = norm3(Math.sign(x) * 0.8, -0.35, 0.45)
      return [n[0] * 0.045 * w, n[1] * 0.045 * w, n[2] * 0.045 * w]
    }
  },
  // jawline definition: the soft tissue under the mandible rises toward the
  // border's level (more the deeper below it, fading down the neck) — the
  // under-jaw plane flattens and the jaw–neck angle closes, a crisp edge from
  // chin to angle instead of a soft ramp into the neck
  'x-jawline-incr': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      if (ax > 0.75 || z < 0.3) return [0, 0, 0]
      const [yb] = jawBorder(ax)
      const below = yb - y
      if (below <= 0) return [0, 0, 0]
      const front = smooth(0.4, 0.7, z) * (1 - smooth(0.52, 0.68, ax))
      const w = smooth(0, 0.04, below) * (1 - smooth(0.26, 0.5, below)) * front
      const d = Math.min(below, 0.3)
      return [-x * 0.08 * d * w, 0.26 * d * w, -0.08 * d * w]
    }
  },
  // a broad, square chin (the slider's other end is MakeHuman's chin-triangle)
  'x-chin-square': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const w = bump(ax - 0.15, y - 6.22, z - 1.3, 0.14, 0.13, 0.24) * smooth(0.0, 0.08, ax)
      const flat = bump(ax, y - 6.15, z - 1.3, 0.09, 0.08, 0.2)
      return [Math.sign(x) * 0.035 * w, -0.022 * w + 0.008 * flat, 0.004 * w]
    }
  },
  // lower-face length: the lower third stretches down — the philtrum a
  // little, the mouth as a block (its shape kept), the chin below it most,
  // the jaw angle less — fading into the neck
  'x-lowerface-incr': {
    rigidMouth: true,
    field: (_x, y, z) => {
      const ramp = 0.35 * smooth(6.82, 6.72, y) + 0.65 * smooth(6.45, 6.2, y)
      const w = ramp * smooth(0.35, 0.85, z) * smooth(5.7, 6.1, y)
      return [0, -0.085 * w, 0]
    }
  },
  // ── the chin itself (soft tissue over the mentum) ──
  // chin pad: the mentalis fat over the chin swells along the surface normal
  // (radial from a point inside the chin); the mentolabial crease above it
  // and the under-chin stay put
  'x-chinpad-incr': {
    field: (x, y, z) => {
      const w = bump(x, y - 6.29, z - 1.46, 0.24, 0.15, 0.3)
      if (!w) return [0, 0, 0]
      const n = norm3(x * 1.3, (y - 6.33) * 0.8, z - 1.0)
      const a = 0.038 * w
      return [n[0] * a, n[1] * a, n[2] * a]
    }
  },
  // mentolabial crease: the groove between the lower lip and the chin
  // deepens (+) or fills out (−); a narrow horizontal band at sublabiale
  'x-sulcus-incr': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      // the crease follows the arch of the chin back toward the cheeks
      const w = bump(x, y - 6.425, z - (1.49 - 0.9 * ax * ax), 0.22, 0.072, 0.18)
      return [-Math.sign(x) * 0.007 * w * Math.min(1, ax / 0.15), 0.002 * w, -0.028 * w]
    }
  },
  // chin front, seen from ahead: flat / broad (+: the chin's sides come
  // forward and out, the centre settles) ↔ round (−)
  'x-chinfront-flat': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const wy = bump(0, y - 6.28, z - 1.44, 1, 0.14, 0.3)
      if (!wy) return [0, 0, 0]
      const lat = bump(ax - 0.16, 0, 0, 0.11, 1, 1)
      const cen = bump(ax, 0, 0, 0.08, 1, 1)
      return [Math.sign(x) * 0.012 * lat * wy, 0, (0.034 * lat - 0.008 * cen) * wy]
    }
  },
  // chin profile: a pointed chin (+: pogonion comes forward as a defined
  // point, the slopes above and below it recede) ↔ a rounded one (−)
  'x-chinpoint-incr': {
    field: (x, y, z) => {
      const near = bump(x, y - 6.3, z - 1.47, 0.15, 0.065, 0.25)
      const ring = bump(x, y - 6.3, z - 1.47, 0.2, 0.17, 0.3)
      return [0, 0, 0.032 * near - 0.014 * ring]
    }
  },
  // chin tilt: the chin pad turns about the crease — its lower edge swings
  // forward and up (+, a chin that juts) or back and under (−)
  'x-chintilt-forward': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const w =
        (1 - smooth(6.37, 6.47, y)) *
        (1 - smooth(0.14, 0.38, ax)) *
        smooth(0.75, 1.1, z) *
        smooth(5.95, 6.12, y)
      if (!w) return [0, 0, 0]
      const th = -0.11 * w
      const dy = y - 6.43
      const dz = z - 1.2
      const c = Math.cos(th)
      const s = Math.sin(th)
      return [0, c * dy - s * dz - dy, s * dy + c * dz - dz]
    }
  },
  // lower-face size: the face below the nose scales toward a point between
  // the cheeks — narrower cheeks and jaw, a shorter chin (the "small face"
  // of beauty filters), the mouth carried as a block; the cheekbones, ears
  // and neck stay
  'x-facesize-incr': {
    rigidMouth: true,
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const [yb] = jawBorder(ax)
      // below the jaw border only the under-chin follows (fading over 1.6 cm);
      // the sides of the neck stay put
      const below = Math.max(
        smooth(yb - 0.04, yb, y),
        smooth(yb - 0.16, yb - 0.01, y) * smooth(0.75, 1.0, z)
      )
      const w =
        (1 - smooth(6.95, 7.1, y)) * (1 - smooth(0.55, 0.82, ax)) * smooth(0.35, 0.7, z) * below
      if (!w) return [0, 0, 0]
      const k = 0.07 * w
      return [x * k, (y - 6.85) * k, (z - 1.0) * 0.3 * k]
    }
  },
  // cheek hollows: the soft hollow below the cheekbone, in front of the
  // masseter (+ hollow, a chiselled cheek; − full)
  'x-cheekhollow-incr': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      const w = bump(ax - 0.53, y - 6.72, z - 1.08, 0.18, 0.18, 0.25) * smooth(0.25, 0.4, ax)
      if (!w) return [0, 0, 0]
      const n = norm3(Math.sign(x), 0, 0.4)
      const a = -0.045 * w
      return [n[0] * a, n[1] * a, n[2] * a]
    }
  },
  // aegyo-sal (애교살, "eye smile"): the pretarsal roll of orbicularis just
  // under the lower lash line — a soft band ~3 mm tall, ~4 mm below the lid
  // margin, swelling forward. The margin itself (and so the lid fit and the
  // lashes) stays put; the conjunctiva behind the lid is gated out by depth.
  'x-aegyosal-incr': {
    field: (x, y, z) => {
      const ax = Math.abs(x)
      if (ax < 0.12 || ax > 0.5 || y < 7.1 || y > 7.32) return [0, 0, 0]
      const margin = 7.245 + 0.35 * (ax - 0.31) ** 2
      const surf = 1.4 - 2 * Math.max(0, ax - 0.3) ** 2
      const w =
        bump(ax - 0.31, y - (margin - 0.04), 0, 0.17, 0.032, 1) *
        smooth(surf - 0.035, surf - 0.008, z)
      if (!w) return [0, 0, 0]
      const n = norm3(Math.sign(x) * 0.25, -0.15, 1)
      const a = 0.017 * w
      return [n[0] * a, n[1] * a, n[2] * a]
    }
  }
}

/** Synthetic target name pairs → the field they negate (`-decr` = −`-incr`). */
const PAIRS: [string, string][] = [
  ['x-jaw-angle-in', 'x-jaw-angle-out'],
  ['x-jaw-angle-backward', 'x-jaw-angle-forward'],
  ['x-vline-decr', 'x-vline-incr'],
  ['x-jowl-decr', 'x-jowl-incr'],
  ['x-jawline-decr', 'x-jawline-incr'],
  ['x-lowerface-decr', 'x-lowerface-incr'],
  ['x-chinpad-decr', 'x-chinpad-incr'],
  ['x-sulcus-decr', 'x-sulcus-incr'],
  ['x-chinfront-round', 'x-chinfront-flat'],
  ['x-chinpoint-decr', 'x-chinpoint-incr'],
  ['x-chintilt-back', 'x-chintilt-forward'],
  ['x-facesize-decr', 'x-facesize-incr'],
  ['x-cheekhollow-decr', 'x-cheekhollow-incr'],
  ['x-aegyosal-decr', 'x-aegyosal-incr']
]

/** Mesh groups that never deform (moved rigidly or left alone). */
const RIGID_GROUPS = ['upper-teeth', 'lower-teeth', 'tongue', 'l-eye', 'r-eye']
/** The mouth's front (stomion) — where the teeth and tongue read a field. */
const MOUTH: [number, number, number] = [0, 6.6, 1.45]

/**
 * Build the synthetic targets for an asset: `base` positions (all vertices
 * incl. the virtual joint ones), and per rigid group its vertex ids.
 */
export function buildJawTargets(
  base: Float32Array,
  vertexCount: number,
  rigid: Record<string, ArrayLike<number>>
): HumanTarget[] {
  // vertex → rigid group index (−1 = deforms)
  const groupOf = new Int8Array(vertexCount).fill(-1)
  RIGID_GROUPS.forEach((g, gi) => {
    const ids = rigid[g]
    if (ids) for (let k = 0; k < ids.length; k++) groupOf[ids[k]] = gi
  })
  const out: HumanTarget[] = []
  const make = (name: string, def: (typeof JAW_FIELDS)[string], sign: number) => {
    // teeth + tongue ride the mouth as a block; the eyes never move
    const atMouth = def.rigidMouth ? def.field(MOUTH[0], MOUTH[1], MOUTH[2]) : null
    const rigidD = RIGID_GROUPS.map((g) =>
      atMouth && !g.endsWith('-eye') ? atMouth : ([0, 0, 0] as [number, number, number])
    )
    const ids: number[] = []
    const ds: number[] = []
    let max = 0
    for (let v = 0; v < vertexCount; v++) {
      const g = groupOf[v]
      const d = g >= 0 ? rigidD[g] : def.field(base[v * 3], base[v * 3 + 1], base[v * 3 + 2])
      const m = Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]))
      if (m < 2e-5) continue
      ids.push(v)
      ds.push(d[0] * sign, d[1] * sign, d[2] * sign)
      if (m > max) max = m
    }
    const scale = max / 32000 || 1
    const q = new Int16Array(ds.length)
    for (let i = 0; i < ds.length; i++) q[i] = Math.round(ds[i] / scale)
    out.push({ name, idx: Uint16Array.from(ids), d: q, scale })
  }
  for (const [name, def] of Object.entries(JAW_FIELDS)) make(name, def, 1)
  for (const [neg, pos] of PAIRS) make(neg, JAW_FIELDS[pos], -1)
  return out
}

/** The synthetic target names (for tests / the catalogue). */
export const JAW_TARGET_NAMES = [...Object.keys(JAW_FIELDS), ...PAIRS.map((p) => p[0])]
