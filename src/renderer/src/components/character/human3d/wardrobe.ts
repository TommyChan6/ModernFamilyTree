// Procedural clothing + accessories for the 3D human.
//
// Garments are SHELLS of the subdivided body, built in four steps:
//  1. COVERAGE in reference space (the unmorphed base mesh): smooth analytic
//     fields — necklines are ellipsoids round the neck base (+ a V wedge),
//     hems are planes in body coordinates, sleeves cut along the arm axis —
//     so every hem is the same clean curve on every body.
//  2. CUT: the body's quads are clipped along the coverage iso-line
//     (clothCut.ts), so edges are real geometry; a rolled rim gives every
//     hem, neckline and cuff its thickness. Distances to the edges and to the
//     seams (side, shoulder, armhole, inseam, yoke, pockets …) ride along as
//     shader attributes for hem bands, rib collars and stitching.
//  3. DRAPE on the morphed body (clothDrape.ts): skin + thickness, then per
//     body tube a convex-hull / hanging envelope so cloth bridges hollows
//     (crotch, cleavage, small of the back, behind the knee) and hangs from
//     the widest point, layered outside the garments beneath it.
//  4. FOLDS: compression rings where joints bend (elbow, knee, wrist, waist,
//     ankle break) and hanging folds where the cloth stands off the body,
//     displaced in geometry and continued finer in the fabric shader.
// Shells keep the body's skin weights, so they pose with it. Skirts, dresses
// and robes use MakeHuman's skirt helper through the same cut + rim + folds,
// and what hangs free below the hips swings on cloth bones (clothDynamics.ts):
// spring chains appended to a per-garment skeleton, stepped each frame by
// simulate() — they fling out when the figure is turned, sway on pose changes.
// Shoes are separate meshes on a last fitted to each foot (shoeMesh.ts),
// riding the foot bones; the body is lifted by the sole. Accessories are small
// procedural meshes fitted to landmarks and parented to bones.

import * as THREE from 'three'
import type { Human3DState } from '../../../../../shared/character3d'
import { DM, type HumanBody, type SurfacePart } from './HumanBody'
import {
  createFabricMaterial,
  FABRIC_DEPTH,
  type Fabric,
  type FabricMaterial
} from './fabricMaterial'
import { applyStencil, quadNormals } from './subdivision'
import {
  drapeTube,
  foldRidge,
  noise3,
  perpRef,
  radialEnvelope,
  tubeCoords,
  unit,
  type Tube,
  type V3
} from './clothDrape'
import {
  boundaryLoops,
  collarStrip,
  cutAttribute,
  cutQuads,
  dropIslands,
  isoDistance,
  meshGraph,
  propagate,
  rollRim,
  triNormals,
  type CutMesh,
  type Graph
} from './clothCut'
import { gridTris, knifePleat, sampleAttr, sampleTube, sashTies } from './skirtMesh'
import { POSE_BY_ID, poseOps, poseQuaternions } from './poses'
import { buildShoe, pushOutOfLast, type ShoeBuild, type ShoeKind, type ShoePart } from './shoeMesh'
import {
  ClothDynamics,
  buildClothRig,
  clothRestFrom,
  clothSpecFor,
  fitCapsule,
  type ClothCapsule,
  type ClothRig,
  type ClothTurn,
  type V3 as CV3
} from './clothDynamics'

// ── Catalogue ────────────────────────────────────────────────────────────────
export interface GarmentInfo {
  id: string
  label: string
}

export const TOPS: GarmentInfo[] = [
  { id: 'none', label: 'None' },
  { id: 'tank', label: 'Tank top' },
  { id: 'tee', label: 'T-shirt' },
  { id: 'longsleeve', label: 'Long sleeve' },
  { id: 'shirt', label: 'Button shirt' },
  { id: 'oversized', label: 'Oversized shirt' },
  { id: 'blouse', label: 'Blouse' },
  { id: 'sweater', label: 'Sweater' },
  { id: 'turtleneck', label: 'Turtleneck' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'cardigan', label: 'Cardigan' },
  { id: 'blazer', label: 'Blazer' },
  { id: 'coat', label: 'Coat' },
  { id: 'vneck', label: 'V-neck' },
  { id: 'crop', label: 'Crop top' },
  { id: 'dress', label: 'Dress' },
  { id: 'gown', label: 'Gown' },
  { id: 'qipao', label: 'Qipao' },
  { id: 'robe', label: 'Hanfu robe' },
  { id: 'ruqun', label: 'Hanfu ruqun' },
  { id: 'armor', label: 'Plate armour' }
]

export const BOTTOMS: GarmentInfo[] = [
  { id: 'none', label: 'Underwear' },
  { id: 'trousers', label: 'Trousers' },
  { id: 'wide-leg', label: 'Wide-leg trousers' },
  { id: 'jeans', label: 'Jeans' },
  { id: 'shorts', label: 'Shorts' },
  { id: 'leggings', label: 'Leggings' },
  { id: 'skirt', label: 'Skirt' },
  { id: 'pleated', label: 'Pleated skirt' },
  { id: 'a-line', label: 'A-line skirt' },
  { id: 'midi-skirt', label: 'Midi skirt' },
  { id: 'long-skirt', label: 'Long skirt' }
]

export const SHOES: GarmentInfo[] = [
  { id: 'none', label: 'Barefoot' },
  { id: 'sneakers', label: 'Sneakers' },
  { id: 'boots', label: 'Boots' },
  { id: 'loafers', label: 'Loafers' },
  { id: 'socks', label: 'Socks' }
]

export const ACCESSORIES: GarmentInfo[] = [
  { id: 'glasses', label: 'Glasses' },
  { id: 'sunglasses', label: 'Sunglasses' },
  { id: 'earrings', label: 'Earrings' },
  { id: 'necklace', label: 'Necklace' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'cap', label: 'Cap' },
  { id: 'crown', label: 'Crown' },
  { id: 'headband', label: 'Headband' },
  { id: 'watch', label: 'Watch' }
]

export const TOP_FABRIC: Record<string, Fabric> = {
  tank: 'cotton',
  tee: 'cotton',
  longsleeve: 'cotton',
  shirt: 'poplin',
  oversized: 'poplin',
  blouse: 'silk',
  sweater: 'knit',
  turtleneck: 'knit',
  hoodie: 'jersey',
  cardigan: 'knit',
  blazer: 'wool',
  coat: 'wool',
  vneck: 'cotton',
  crop: 'cotton',
  dress: 'silk',
  gown: 'silk',
  qipao: 'silk',
  robe: 'cotton',
  ruqun: 'silk',
  armor: 'metal'
}
export const BOTTOM_FABRIC: Record<string, Fabric> = {
  none: 'cotton',
  trousers: 'wool',
  'wide-leg': 'wool',
  jeans: 'denim',
  shorts: 'canvas',
  leggings: 'jersey',
  skirt: 'cotton',
  pleated: 'wool',
  'a-line': 'cotton',
  'midi-skirt': 'silk',
  'long-skirt': 'silk'
}

// Edge kinds (aCloth.x / 16) and seam kinds (aCloth.y / 16) — fabricMaterial.ts
export const EDGE = {
  hem: 0,
  neck: 1,
  collar: 2,
  cuff: 3,
  waist: 4,
  plain: 5,
  shirtCollar: 6
} as const
export const SEAM = { plain: 0, felled: 1, topstitch: 2, panel: 3 } as const

// ── Reference space ──────────────────────────────────────────────────────────
type GroupName = 'torso' | 'neck' | 'head' | 'arm' | 'hand' | 'leg' | 'foot'

interface Landmarks {
  neck: THREE.Vector3
  shoulderL: THREE.Vector3
  wristL: THREE.Vector3
  hipL: THREE.Vector3
  kneeL: THREE.Vector3
  ankleL: THREE.Vector3
  armpitY: number
  chestY: number
  waistY: number
  hipY: number
  crotchY: number
  kneeY: number
  ankleY: number
}

/** The unmorphed base mesh at fine level + body coordinates (built once). */
interface RefSpace {
  n: number
  P: Float32Array
  N: Float32Array
  quads: Uint32Array
  graph: Graph
  nbs: Int32Array[]
  g: Record<GroupName, Float32Array>
  /** Forearm share of the arm weights (lower-arm bones). */
  farm: Float32Array
  /** Skin weights diffused over the surface: cloth bends smoother than skin. */
  clothSkinIndex: Uint16Array
  clothSkinWeight: Float32Array
  armT: Float32Array
  legT: Float32Array
  /** Angle round the limb / torso axis (rad, 0 = front). */
  armAng: Float32Array
  legAng: Float32Array
  torsoAng: Float32Array
  /** Torso mid depth (z) at each vertex's height. */
  zMid: Float32Array
  armLen: number
  legLen: number
  L: Landmarks
}

const S = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function groupOf(name: string): GroupName {
  if (
    /^(head|jaw|eye|tongue|levator|oris|oculi|orbicularis|risorius|temporalis|special)/.test(name)
  )
    return 'head'
  if (name.startsWith('neck')) return 'neck'
  if (/^(wrist|metacarpal|finger)/.test(name)) return 'hand'
  if (/^(shoulder|upperarm|lowerarm)/.test(name)) return 'arm'
  if (/^(foot|toe)/.test(name)) return 'foot'
  if (/^(upperleg|lowerleg)/.test(name)) return 'leg'
  return 'torso'
}

function buildRefSpace(body: HumanBody, part: SurfacePart): RefSpace {
  const A = body.asset
  const n = part.sub.fineCount
  const P = applyStencil(part.sub.stencil, A.base, new Float32Array(n * 3))
  const N = quadNormals(part.sub.quads, P, new Float32Array(n * 3))
  const g = {} as Record<GroupName, Float32Array>
  for (const k of ['torso', 'neck', 'head', 'arm', 'hand', 'leg', 'foot'] as GroupName[])
    g[k] = new Float32Array(n)
  const groups = A.bones.map((b) => groupOf(b.name))
  const lower = A.bones.map((b) => b.name.startsWith('lowerarm'))
  const farm = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) {
      const w = part.fineSkinWeight[i * 4 + k]
      if (!w) continue
      const b = part.fineSkinIndex[i * 4 + k]
      g[groups[b]][i] += w
      if (lower[b]) farm[i] += w
    }
  }
  const J = (name: string) => {
    const b = A.bones.find((x) => x.name === name)
    return b
      ? new THREE.Vector3(A.base[b.head * 3], A.base[b.head * 3 + 1], A.base[b.head * 3 + 2])
      : new THREE.Vector3()
  }
  const neck = J('neck01')
  const shL = J('upperarm01.L')
  const wrL = J('wrist.L')
  const hipL = J('upperleg01.L')
  const knL = J('lowerleg01.L')
  const anL = J('foot.L')
  const quads = part.sub.quads
  const tris = new Uint32Array((quads.length / 4) * 6)
  for (let q = 0, t = 0; q < quads.length; q += 4) {
    tris[t++] = quads[q]
    tris[t++] = quads[q + 1]
    tris[t++] = quads[q + 2]
    tris[t++] = quads[q]
    tris[t++] = quads[q + 2]
    tris[t++] = quads[q + 3]
  }
  const graph = meshGraph(tris, P, n)
  // quad-edge neighbours (for relaxation)
  const sets: Set<number>[] = Array.from({ length: n }, () => new Set())
  for (let q = 0; q < quads.length; q += 4) {
    for (let k = 0; k < 4; k++) {
      const a = quads[q + k]
      const b = quads[q + ((k + 1) & 3)]
      sets[a].add(b)
      sets[b].add(a)
    }
  }
  const nbs = sets.map((s) => Int32Array.from(s))
  const keep = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (g.head[i] + g.hand[i] + g.foot[i] > 0.5) keep[i] = 1
  const cloth = smoothSkin(part.fineSkinIndex, part.fineSkinWeight, nbs, keep, 4)
  // torso mid depth per height (centre band front/back)
  const bins = new Map<number, [number, number]>()
  for (let i = 0; i < n; i++) {
    if (g.torso[i] + g.neck[i] < 0.5 || Math.abs(P[i * 3]) > 0.3) continue
    const k = Math.round(P[i * 3 + 1] * 5)
    const b = bins.get(k) || [Infinity, -Infinity]
    b[0] = Math.min(b[0], P[i * 3 + 2])
    b[1] = Math.max(b[1], P[i * 3 + 2])
    bins.set(k, b)
  }
  const midAt = (y: number) => {
    const k = Math.round(y * 5)
    for (let d = 0; d < 60; d++) {
      for (const kk of [k - d, k + d]) {
        const b = bins.get(kk)
        if (b) return (b[0] + b[1]) / 2
      }
    }
    return 0.3
  }
  const zMid = new Float32Array(n)
  const armT = new Float32Array(n)
  const legT = new Float32Array(n)
  const armAng = new Float32Array(n)
  const legAng = new Float32Array(n)
  const torsoAng = new Float32Array(n)
  const armAxis = wrL.clone().sub(shL)
  const legAxis = anL.clone().sub(hipL)
  const armLen = armAxis.length()
  const legLen = legAxis.length()
  const armDir = armAxis.clone().normalize()
  const legDir = legAxis.clone().normalize()
  const armRef = new THREE.Vector3(...perpRef(armDir.toArray() as V3, [0, 0, 1]))
  const legRef = new THREE.Vector3(...perpRef(legDir.toArray() as V3, [0, 0, 1]))
  const p = new THREE.Vector3()
  const q = new THREE.Vector3()
  const side = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
    const sx = p.x >= 0 ? 1 : -1
    zMid[i] = midAt(p.y)
    // mirror the right side onto the left frames
    const pm = q.set(Math.abs(p.x), p.y, p.z)
    const da = pm.clone().sub(shL)
    armT[i] = da.dot(armDir) / armLen
    da.addScaledVector(armDir, -da.dot(armDir))
    side.crossVectors(armDir, armRef)
    armAng[i] = Math.atan2(da.dot(side) * sx, da.dot(armRef))
    const dl = pm.clone().sub(hipL)
    legT[i] = dl.dot(legDir) / legLen
    dl.addScaledVector(legDir, -dl.dot(legDir))
    side.crossVectors(legDir, legRef)
    legAng[i] = Math.atan2(dl.dot(side) * sx, dl.dot(legRef))
    torsoAng[i] = Math.atan2(p.x, p.z - zMid[i])
  }
  // landmarks
  let crotchY = Infinity
  for (let i = 0; i < n; i++)
    if (Math.abs(P[i * 3]) < 0.1 && g.torso[i] > 0.3) crotchY = Math.min(crotchY, P[i * 3 + 1])
  let waistY = hipL.y + 2
  let narrow = Infinity
  for (let y = hipL.y + 1.2; y < shL.y - 1.8; y += 0.1) {
    let mx = 0
    for (let i = 0; i < n; i++) {
      if (Math.abs(P[i * 3 + 1] - y) > 0.05 || g.torso[i] < 0.5) continue
      mx = Math.max(mx, Math.abs(P[i * 3]))
    }
    if (mx > 0 && mx < narrow) {
      narrow = mx
      waistY = y
    }
  }
  return {
    n,
    P,
    N,
    quads,
    graph,
    nbs,
    g,
    farm,
    clothSkinIndex: cloth.index,
    clothSkinWeight: cloth.weight,
    armT,
    legT,
    armAng,
    legAng,
    torsoAng,
    zMid,
    armLen,
    legLen,
    L: {
      neck,
      shoulderL: shL,
      wristL: wrL,
      hipL,
      kneeL: knL,
      ankleL: anL,
      armpitY: shL.y - 0.62,
      chestY: shL.y - 1.5,
      waistY,
      hipY: hipL.y,
      crotchY,
      kneeY: knL.y,
      ankleY: anL.y
    }
  }
}

/**
 * Diffuse top-4 skin weights over the surface (`iters` passes of a half
 * neighbour average, top 4 kept): a shell standing off the skin then bends
 * round elbows and knees instead of folding through itself. `keep` vertices
 * (head, hands, feet) stay exact.
 */
function smoothSkin(
  idx: Uint16Array,
  wt: Float32Array,
  nbs: Int32Array[],
  keep: Uint8Array,
  iters: number
) {
  const n = nbs.length
  let ci = Uint16Array.from(idx)
  let cw = Float32Array.from(wt)
  const bones: number[] = []
  const ws: number[] = []
  const add = (b: number, w: number) => {
    for (let k = 0; k < bones.length; k++) {
      if (bones[k] === b) {
        ws[k] += w
        return
      }
    }
    bones.push(b)
    ws.push(w)
  }
  for (let it = 0; it < iters; it++) {
    const ni = new Uint16Array(n * 4)
    const nw = new Float32Array(n * 4)
    for (let v = 0; v < n; v++) {
      if (keep[v]) {
        ni.set(ci.subarray(v * 4, v * 4 + 4), v * 4)
        nw.set(cw.subarray(v * 4, v * 4 + 4), v * 4)
        continue
      }
      bones.length = 0
      ws.length = 0
      for (let k = 0; k < 4; k++) if (cw[v * 4 + k]) add(ci[v * 4 + k], cw[v * 4 + k] * 0.5)
      const l = nbs[v]
      const share = 0.5 / l.length
      for (let j = 0; j < l.length; j++) {
        const u = l[j]
        for (let k = 0; k < 4; k++) if (cw[u * 4 + k]) add(ci[u * 4 + k], cw[u * 4 + k] * share)
      }
      // top 4
      let tot = 0
      for (let k = 0; k < 4; k++) {
        let best = -1
        for (let m = 0; m < bones.length; m++)
          if (ws[m] > 0 && (best < 0 || ws[m] > ws[best])) best = m
        if (best < 0) break
        ni[v * 4 + k] = bones[best]
        nw[v * 4 + k] = ws[best]
        tot += ws[best]
        ws[best] = -1
      }
      for (let k = 0; k < 4; k++) nw[v * 4 + k] /= tot || 1
    }
    ci = ni
    cw = nw
  }
  return { index: ci, weight: cw }
}

// ── Coverage (reference space, per fine vertex, 0..1) ───────────────────────
type Cover = (r: RefSpace, i: number) => number

type NeckKind = 'crew' | 'scoop' | 'v' | 'turtle' | 'collar' | 'wide' | 'deepv' | 'jacket' | 'cross'

/**
 * Front openings below the neck ring: a V with its apex at (x0, neck.y −
 * depth) and its two edges climbing at kPos (toward +x, the wearer's left)
 * and kNeg — symmetric for a V-neck / cardigan / jacket; for the hanfu cross
 * collar (交领右衽) the wearer's LEFT lapel crosses over to the right: the
 * apex sits right of centre and the visible edge runs from the left neck
 * point down across the chest (a "y" seen from the front).
 */
const OPENINGS: Partial<
  Record<NeckKind, { x0: number; depth: number; kPos: number; kNeg: number }>
> = {
  v: { x0: 0, depth: 1.15, kPos: 0.55, kNeg: 0.55 },
  deepv: { x0: 0, depth: 2.7, kPos: 0.25, kNeg: 0.25 },
  jacket: { x0: 0, depth: 3.35, kPos: 0.21, kNeg: 0.21 },
  cross: { x0: -0.22, depth: 1.45, kPos: 0.5, kNeg: 0.17 }
}

/** Signed distance-ish to a V opening's edges (> 0 = covered side). */
function openingDist(o: NonNullable<(typeof OPENINGS)['v']>, x: number, y: number, ny: number) {
  const yV = ny - o.depth
  const k = x >= o.x0 ? o.kPos : o.kNeg
  return (Math.abs(x - o.x0) - k * (y - yV)) / Math.sqrt(1 + k * k)
}

/** Neckline coverage: outside an ellipsoid round the neck base (+ V wedge). */
function neckCover(r: RefSpace, i: number, kind: NeckKind, widen = 0) {
  const x = r.P[i * 3]
  const y = r.P[i * 3 + 1]
  const z = r.P[i * 3 + 2]
  const ny = r.L.neck.y
  if (kind === 'turtle') {
    // high round collar, a little lower under the chin
    const top = ny + 0.42 + 0.1 * S(0.25, -0.35, z - 0.2)
    return S(-0.12, 0.12, top - y) * (1 - S(0.5, 0.8, r.g.head[i]))
  }
  const V = { cy: -0.04, cz: 0.15, rx: 0.68, rf: 0.62, rb: 0.42, ry: 0.55 }
  const E = {
    crew: { cy: -0.04, cz: 0.15, rx: 0.7, rf: 0.64, rb: 0.44, ry: 0.55 },
    collar: { cy: 0.02, cz: 0.14, rx: 0.64, rf: 0.6, rb: 0.42, ry: 0.5 },
    v: V,
    deepv: V,
    jacket: { cy: 0.0, cz: 0.15, rx: 0.66, rf: 0.62, rb: 0.42, ry: 0.5 },
    cross: { cy: 0.04, cz: 0.12, rx: 0.62, rf: 0.6, rb: 0.42, ry: 0.5 },
    scoop: { cy: -0.1, cz: 0.22, rx: 0.98, rf: 0.92, rb: 0.5, ry: 1.05 },
    wide: { cy: -0.1, cz: 0.15, rx: 1.15, rf: 0.8, rb: 0.6, ry: 0.85 }
  }[kind]
  const dz = z - E.cz
  const dy = Math.min(0, y - (ny + E.cy))
  const g = widen
  const d = Math.sqrt(
    (x / (E.rx + g)) ** 2 + (dz / ((dz > 0 ? E.rf : E.rb) + g)) ** 2 + (dy / (E.ry + g)) ** 2
  )
  let c = S(-0.13, 0.13, (d - 1) * 0.65) * (1 - S(ny + E.cy + 0.1, ny + E.cy + 0.22, y))
  // collared / crew necklines run level round the back: over the nape's
  // groove the ellipsoid dipped 1.5 cm at the centre (a V under the collar
  // and a pinched crease down a hood)
  const level = kind === 'collar' ? 0.08 : kind === 'crew' ? 0.04 : null
  if (level !== null) c = Math.max(c, S(-0.12, -0.32, dz) * S(-0.05, 0.05, ny + level - y))
  const op = OPENINGS[kind]
  if (op) {
    // the V wedge at the front
    const wedge = openingDist(op, x, y, ny) - g
    c = Math.min(c, Math.max(S(-0.12, 0.12, wedge), 1 - S(0.15, 0.35, z - r.zMid[i])))
  }
  return c * (1 - S(0.4, 0.7, r.g.head[i]))
}

interface TopOpts {
  sleeve: number
  /** Hem height above the hip joint (dm, reference). */
  hem: number
  neck: NeckKind
  sleeveless?: boolean
  /** Shirt-tail: the hem dips front and back (dm). */
  tail?: number
}

function topCover(o: TopOpts): Cover {
  return (r, i) => {
    const x = r.P[i * 3]
    const y = r.P[i * 3 + 1]
    const z = r.P[i * 3 + 2]
    const L = r.L
    const tail = (o.tail || 0) * S(0.3, 1.0, Math.abs(z - r.zMid[i]) / (Math.abs(x) + 0.3))
    const hemY = L.hipY + o.hem - tail
    let c = S(hemY - 0.15, hemY + 0.15, y) * neckCover(r, i, o.neck)
    // never down the thigh
    c *= 1 - S(0.12, 0.2, r.legT[i]) * S(0.3, 0.6, r.g.leg[i] + r.g.foot[i])
    const armness = Math.min(1, r.g.arm[i] + r.g.hand[i])
    if (o.sleeveless) {
      // armhole: an ellipsoid round the shoulder joint, deep under the arm
      // (the strap keeps ~2.5 cm on top of the shoulder; the arm's own
      // weights only trim the arm itself — the clavicle counts as arm, and a
      // weight cut there waved the strap into a horn at the shoulder)
      const sx = Math.abs(x) - (L.shoulderL.x - 0.08)
      const sy = y - (L.shoulderL.y - 0.2)
      const sz = z - L.shoulderL.z
      const d = Math.sqrt((sx / 0.6) ** 2 + (sy / 0.86) ** 2 + (sz / 1.1) ** 2)
      c *= S(-0.12, 0.12, (d - 1) * 0.6)
      c *= 1 - S(0.6, 0.85, armness) * S(0.0, 0.06, r.armT[i])
    } else {
      const sl = 1 - S(o.sleeve - 0.035, o.sleeve + 0.035, r.armT[i])
      c *= 1 - armness + armness * sl
    }
    return c * (1 - S(0.3, 0.6, r.g.hand[i]))
  }
}

interface BottomOpts {
  /** Waistband height above the hip joint (dm, reference). */
  waist: number
  /** Leg length (0 = hip joint … 1 = ankle joint). */
  legEnd: number
  /** The back rides higher than the front (dm). */
  rise?: number
  /** Hems dip toward the heel (legT). */
  heelDrop?: number
}

function bottomCover(o: BottomOpts): Cover {
  return (r, i) => {
    const y = r.P[i * 3 + 1]
    const z = r.P[i * 3 + 2]
    const back = S(0.3, -0.5, z - r.zMid[i])
    const top = r.L.hipY + o.waist + (o.rise ?? 0.15) * back
    const below = S(-0.15, 0.15, top - y)
    const legness = Math.min(1, r.g.leg[i] + r.g.foot[i])
    const ang = r.legAng[i]
    const heel = (o.heelDrop ?? 0) * S(0.3, 1, -Math.cos(ang))
    const legCov = 1 - S(o.legEnd - 0.02, o.legEnd + 0.02, r.legT[i] - heel)
    const armness = Math.min(1, r.g.arm[i] + r.g.hand[i])
    return (
      below *
      (1 - legness + legness * legCov) *
      (1 - S(0.3, 0.6, armness)) *
      (1 - r.g.foot[i] * 0.999)
    )
  }
}

const briefsCover: Cover = (r, i) => {
  const y = r.P[i * 3 + 1]
  const z = r.P[i * 3 + 2]
  const top = r.L.hipY - 0.12 + 0.12 * S(0.3, -0.5, z - r.zMid[i])
  const below = S(-0.1, 0.1, top - y)
  const legness = Math.min(1, r.g.leg[i] + r.g.foot[i])
  // high-cut leg openings
  const open = 0.075 - Math.max(0, z - r.zMid[i]) * 0.03 + Math.max(0, r.zMid[i] - z) * 0.02
  const legCov = 1 - S(open - 0.015, open + 0.015, r.legT[i])
  return below * (1 - legness + legness * legCov) * (1 - S(0.3, 0.6, r.g.arm[i] + r.g.hand[i]))
}

/**
 * A plain bra: cups that rise over the breast, dip at the centre gore and
 * fall away to the underarm, a narrower band round the back, and ~2.5 cm
 * straps over the shoulders to the back band. (The old cut ran 1.2 cm straps
 * through the 'wide' neckline exclusion, which cut them off at the collar
 * line and left ragged stubs on top of a bandeau.)
 */
const braCover: Cover = (r, i) => {
  const x = r.P[i * 3]
  const y = r.P[i * 3 + 1]
  const z = r.P[i * 3 + 2]
  const L = r.L
  const ax = Math.abs(x)
  const front = S(-0.25, 0.25, z - r.zMid[i])
  const lo = L.chestY - 0.62
  const cupTop = L.chestY + 0.55 - 0.3 * (1 - S(0.12, 0.45, ax)) - 0.3 * S(0.95, 1.45, ax)
  const hi = lo + 0.42 + (cupTop - lo - 0.42) * front
  const band = S(lo - 0.08, lo + 0.08, y) * (1 - S(hi - 0.08, hi + 0.08, y))
  const armness = Math.min(1, r.g.arm[i] + r.g.hand[i])
  // (the straps are limited by position, not by the arm group — the
  // clavicle region counts as arm and would erase them over the shoulder —
  // and run right over the shoulder top: the neck joint sits at clavicle
  // height, so capping them there cut the front strap off)
  // (a falloff broader than the mesh spacing: a sharp one cut scalloped edges)
  const strap = (1 - S(0.04, 0.22, Math.abs(ax - 0.92))) * (1 - S(1.2, 1.35, ax))
  const strapZone = S(lo + 0.3, lo + 0.45, y) * (1 - S(0.3, 0.6, r.g.head[i]))
  return Math.max(band * (1 - S(0.25, 0.45, armness)), strap * strapZone)
}

function sockCover(top: number): Cover {
  return (r, i) => {
    const legness = r.g.leg[i]
    const f = r.g.foot[i]
    return Math.min(1, f * 1.5 + legness * S(top - 0.02, top + 0.02, r.legT[i]))
  }
}

// ── Garment specs ────────────────────────────────────────────────────────────
interface TubeDrape {
  slope: number
  hull: number
  slack: number
  /** Ease over the body (dm of radius; see clothDrape DrapeOptions.ease). */
  ease?: number
}

/**
 * Baked fold families (relative amplitudes, × the spec's `folds` in dm) —
 * the folds a garment artist sculpts / bakes from a Marvelous Designer sim:
 *  elbow  half-lock / zigzag compression in the crook of the elbow
 *  wrist  sleeve bunching stacked above a long cuff
 *  armpit diagonal drag folds fanning from the armpit across chest + back
 *  crotch drag folds fanning from the crotch down the inner thigh
 *  knee   compression behind the knee, soft rings in front
 *  ankle  the trouser break: stacked rings resting on the shoe
 *  blouse cloth bloused over a banded / tucked hem (rolls above it)
 *  hang   vertical drop folds wherever the cloth hangs off the body (slack)
 */
interface FoldAmp {
  elbow: number
  wrist: number
  armpit: number
  crotch: number
  knee: number
  ankle: number
  blouse: number
  hang: number
}
const FOLD0: FoldAmp = {
  elbow: 1,
  wrist: 1,
  armpit: 0.7,
  crotch: 0.75,
  knee: 0.8,
  ankle: 1.2,
  blouse: 0,
  hang: 1.4
}

/** Triangle wave in [−1, 1] (period 1). */
const tri = (x: number) => 4 * Math.abs(x - Math.floor(x + 0.5)) - 1

interface SeamDef {
  /** Zero level = the seam line (reference space). */
  field: (r: RefSpace, i: number) => number
  /** Seeds only where > 0.5. */
  mask: (r: RefSpace, i: number) => number
  kind: number
}

interface ShellSpec {
  id: string
  cover: Cover
  /** Offset from what's beneath (dm). */
  thickness: number
  fabric: Fabric
  colorKey: 'top' | 'bottom' | 'shoes' | 'under' | 'sock' | 'inner' | 'band'
  torso?: TubeDrape
  legs?: TubeDrape
  arms?: TubeDrape
  /** Geometric fold amplitude (dm). */
  folds: number
  /** Rolled edge radius (dm). */
  roll: number
  edgeKind: (r: RefSpace, i: number) => number
  seams: SeamDef[]
  /** Ribbed hems pull the cloth in near the edge (sweaters). */
  rib?: boolean
  /** Coverage relaxation passes (weight-driven edges need more). */
  coverSmooth?: number
  /**
   * Built on the neckline instead of a rolled edge: a folded shirt collar
   * (stand + fall laid onto the shoulders, pointed at the front), a soft
   * blouse collar, a mandarin band (qipao) or a hood. (Notched lapels are
   * their own ribbon mesh: buildLapels.)
   */
  collar?: CollarKind
  /** Baked fold families (relative; see FoldAmp). */
  fold?: Partial<FoldAmp>
  /** Long cuff band (dm): the sleeve hugs the wrist there, bunched above. */
  cuff?: number
  /** A placket strip down the centre front stands proud (dm). */
  placket?: number
  /**
   * Dropped shoulder (armT): the body's box carries on over the shoulder
   * onto the upper arm (oversized shirts, hoodies, hanfu's one-piece
   * sleeves) instead of the sleeve hugging the shoulder joint.
   */
  drop?: number
}

type CollarKind = 'shirt' | 'soft' | 'band' | 'hood'

// seam fields
const sideSeam: SeamDef = {
  field: (r, i) => r.P[i * 3 + 2] - r.zMid[i],
  mask: (r, i) =>
    (r.g.torso[i] + r.g.neck[i] > 0.5 && Math.abs(r.P[i * 3]) > 0.45 ? 1 : 0) *
    (r.g.arm[i] < 0.5 ? 1 : 0),
  kind: SEAM.plain
}
const armholeSeam: SeamDef = {
  // the sleeve joins just past the shoulder point: a ring across the arm
  field: (r, i) => r.armT[i] - 0.07,
  mask: (r, i) => (r.g.arm[i] > 0.4 ? 1 : 0),
  kind: SEAM.plain
}
const sleeveSeam: SeamDef = {
  // along the underside of the arm
  field: (r, i) => Math.sin(r.armAng[i] - Math.PI * 0.62),
  mask: (r, i) => (r.g.arm[i] > 0.5 && Math.cos(r.armAng[i] - Math.PI * 0.62) < -0.3 ? 1 : 0),
  kind: SEAM.plain
}
const outseam = (kind: number): SeamDef => ({
  field: (r, i) => Math.sin(r.legAng[i] + Math.PI / 2),
  mask: (r, i) => (r.g.leg[i] > 0.5 && Math.cos(r.legAng[i] + Math.PI / 2) > 0.3 ? 1 : 0),
  kind
})
const inseam = (kind: number): SeamDef => ({
  field: (r, i) => Math.sin(r.legAng[i] - Math.PI / 2),
  mask: (r, i) =>
    r.g.leg[i] > 0.5 && Math.cos(r.legAng[i] - Math.PI / 2) > 0.3 && r.legT[i] > 0.02 ? 1 : 0,
  kind
})
const centreBack = (kind: number): SeamDef => ({
  field: (r, i) => r.P[i * 3],
  mask: (r, i) => (r.P[i * 3 + 2] < r.zMid[i] - 0.2 && r.P[i * 3 + 1] > r.L.crotchY ? 1 : 0),
  kind
})
const backYoke: SeamDef = {
  // V-shaped yoke across the seat, under the waistband
  field: (r, i) =>
    r.P[i * 3 + 1] - (r.L.hipY + 1.0 - 0.28 * Math.min(1, Math.abs(r.P[i * 3]) / 1.3)),
  mask: (r, i) => (r.P[i * 3 + 2] < r.zMid[i] - 0.25 ? 1 : 0),
  kind: SEAM.felled
}
const backPockets: SeamDef = {
  // rounded pentagon patches on the seat
  field: (r, i) => {
    const x = Math.abs(r.P[i * 3]) - 0.62
    const y = r.P[i * 3 + 1] - (r.L.hipY + 0.2)
    const box = Math.max(Math.abs(x) - 0.42, Math.abs(y + 0.05) - 0.45)
    const point = y + 0.5 - 0.5 * (1 - Math.min(1, Math.abs(x) / 0.42)) * 0.35
    return Math.max(box, -point)
  },
  mask: (r, i) => (r.P[i * 3 + 2] < r.zMid[i] - 0.3 && r.g.arm[i] < 0.3 ? 1 : 0),
  kind: SEAM.topstitch
}
const frontPockets: SeamDef = {
  // scooped pocket openings from the waistband to the side seam
  field: (r, i) => {
    const x = Math.abs(r.P[i * 3])
    const y = r.P[i * 3 + 1]
    const cx = 1.45
    const cy = r.L.hipY + 1.2
    return Math.hypot((x - cx) / 0.62, (y - cy) / 0.85) - 1
  },
  mask: (r, i) => (r.P[i * 3 + 2] > r.zMid[i] + 0.2 && r.P[i * 3 + 1] > r.L.hipY - 0.1 ? 1 : 0),
  kind: SEAM.felled
}
const slantPockets: SeamDef = {
  // tailored slant pockets: a straight diagonal from the waistband to the side
  field: (r, i) => {
    const x = Math.abs(r.P[i * 3])
    const y = r.P[i * 3 + 1] - (r.L.hipY + 1.3)
    return (x - 1.05) * 0.85 + y * 0.53
  },
  mask: (r, i) =>
    r.P[i * 3 + 2] > r.zMid[i] + 0.25 &&
    r.P[i * 3 + 1] > r.L.hipY + 0.1 &&
    Math.abs(r.P[i * 3]) > 0.7
      ? 1
      : 0,
  kind: SEAM.plain
}
const fly: SeamDef = {
  // J-stitched fly
  field: (r, i) => {
    const x = r.P[i * 3]
    const y = r.P[i * 3 + 1] - (r.L.crotchY + 0.95)
    return y > 0 ? x - 0.32 : Math.hypot(x, y) - 0.32
  },
  mask: (r, i) =>
    r.P[i * 3 + 2] > r.zMid[i] + 0.3 && r.P[i * 3] > -0.05 && r.P[i * 3 + 1] > r.L.crotchY + 0.5
      ? 1
      : 0,
  kind: SEAM.topstitch
}
const placket: SeamDef = {
  field: (r, i) => Math.abs(r.P[i * 3]) - 0.17,
  mask: (r, i) => (r.P[i * 3 + 2] > r.zMid[i] + 0.3 ? 1 : 0),
  kind: SEAM.topstitch
}
const kangarooPocket: SeamDef = {
  // the hoodie's pouch: a trapezoid on the belly, slanted hand openings
  field: (r, i) => {
    const x = Math.abs(r.P[i * 3])
    const y = r.P[i * 3 + 1] - (r.L.hipY + 0.55)
    const top = y - 1.15
    const side = x - (1.05 - Math.max(0, y) * 0.35)
    return Math.max(top, side, -y - 0.05)
  },
  mask: (r, i) => (r.P[i * 3 + 2] > r.zMid[i] + 0.25 && r.g.arm[i] < 0.3 ? 1 : 0),
  kind: SEAM.topstitch
}
const darts: SeamDef = {
  // princess / bust darts: tailoring lines from the bust down to the waist
  field: (r, i) =>
    Math.abs(r.P[i * 3]) - (0.58 + 0.08 * Math.sin((r.P[i * 3 + 1] - r.L.waistY) * 0.9)),
  mask: (r, i) =>
    r.P[i * 3 + 2] > r.zMid[i] + 0.2 && r.P[i * 3 + 1] < r.L.chestY - 0.2 && r.g.arm[i] < 0.3
      ? 1
      : 0,
  kind: SEAM.panel
}

/** A dress bodice's darts stop short of its waist seam (they pinched the lapped hem into bows). */
const bodiceDarts: SeamDef = {
  ...darts,
  mask: (r, i) => (r.P[i * 3 + 1] > r.L.hipY + 1.5 ? darts.mask(r, i) : 0)
}

const topEdge = (r: RefSpace, i: number) => {
  if (r.g.arm[i] + r.g.hand[i] > 0.5 && r.armT[i] > 0.12) return EDGE.cuff
  if (r.P[i * 3 + 1] > r.L.armpitY) return EDGE.neck
  return EDGE.hem
}
const bottomEdge = (r: RefSpace, i: number) =>
  r.P[i * 3 + 1] > r.L.hipY + 0.2 && r.g.leg[i] < 0.7 ? EDGE.waist : EDGE.hem

const TOP_SEAMS = [sideSeam, armholeSeam, sleeveSeam]

/** The nipple on the reference mesh (|x|, y; dm). */
const NIPPLE = [0.814, 3.831] as const

/**
 * 0 on the bust apex → 1 a hand's width away (reference x, y and depth past
 * the torso's mid plane): baked folds fade over the bust — drag-fan crests and
 * drop folds running up onto the apex read as a nipple poking through.
 */
function bustClear(x: number, y: number, dz: number) {
  const dx = Math.abs(x) - NIPPLE[0]
  const dy = (y - NIPPLE[1]) * (y > NIPPLE[1] ? 1 : 0.7)
  return 1 - (1 - S(0.3, 0.75, Math.hypot(dx, dy))) * S(0.2, 0.6, dz)
}

/**
 * The torso drape's rounding (clothDrape roundAt): a cap over each bust apex.
 * The hull bridges the cleavage and the hanging envelope tents down from the
 * apex — both meet AT the apex, so a top came to a point there. Cloth spans
 * it as a dome: the envelope is dilated by a big ball (1–1.8 dm, more on a
 * fuller bust — a parabolic cap ≈ R·slope wide) that fades out a hand's width
 * from the apex.
 */
function bustCap(r: RefSpace, P: Float32Array, tube: Tube) {
  const L = r.L
  const apex: { t: number; ang: number; prom: number }[] = []
  for (const sx of [1, -1]) {
    let best = -1
    let bz = -Infinity
    let sternum = -Infinity
    for (let i = 0; i < r.n; i++) {
      const y = r.P[i * 3 + 1]
      if (y < L.chestY - 0.9 || y > L.chestY + 0.6 || r.g.torso[i] < 0.6) continue
      const ax = r.P[i * 3] * sx
      if (Math.abs(ax) < 0.12) sternum = Math.max(sternum, P[i * 3 + 2])
      if (ax < 0.3 || ax > 1.6) continue
      if (P[i * 3 + 2] > bz) {
        bz = P[i * 3 + 2]
        best = i
      }
    }
    if (best < 0) continue
    const c = tubeCoords(tube, P[best * 3], P[best * 3 + 1], P[best * 3 + 2])
    apex.push({ t: c.t, ang: c.ang, prom: bz - sternum })
  }
  return (t: number, ang: number) => {
    let rho = 0
    for (const a of apex) {
      // (the bust stands ~0.1 dm proud of the sternum on a flat chest)
      const R = 1.0 + 0.8 * S(0.05, 0.35, a.prom)
      let da = Math.abs(ang - a.ang)
      if (da > Math.PI) da = Math.PI * 2 - da
      const dt = t - a.t
      const dx = da * 1.5
      rho = Math.max(rho, R * Math.exp(-(dt * dt + dx * dx)))
    }
    return rho > 0.03 ? rho : 0
  }
}

function topSpec(id: string): ShellSpec | null {
  const f = TOP_FABRIC[id] || 'cotton'
  const base = {
    id,
    fabric: f,
    colorKey: 'top' as const,
    edgeKind: topEdge,
    seams: TOP_SEAMS,
    roll: 0.022
  }
  // EASE by fit (dm of radius over the body; a pattern's room, the way a
  // Marvelous Designer garment is cut larger than its avatar): fitted 0.03 –
  // 0.06, regular 0.1 – 0.14, relaxed 0.18 – 0.22, oversized 0.3+
  switch (id) {
    case 'tank':
      return {
        ...base,
        cover: topCover({ sleeve: 0, hem: 0.45, neck: 'scoop', sleeveless: true }),
        coverSmooth: 4,
        thickness: 0.03,
        torso: { slope: 0.3, hull: 0.85, slack: 0.3, ease: 0.03 },
        folds: 0.04,
        seams: [sideSeam]
      }
    case 'tee':
      return {
        ...base,
        cover: topCover({ sleeve: 0.3, hem: 0.3, neck: 'crew' }),
        thickness: 0.04,
        torso: { slope: 0.14, hull: 1, slack: 0.5, ease: 0.07 },
        arms: { slope: 0.25, hull: 1, slack: 0.4, ease: 0.1 },
        folds: 0.07
      }
    case 'vneck':
      return {
        ...base,
        cover: topCover({ sleeve: 0.28, hem: 0.3, neck: 'v' }),
        thickness: 0.035,
        torso: { slope: 0.2, hull: 1, slack: 0.45, ease: 0.06 },
        arms: { slope: 0.25, hull: 1, slack: 0.35, ease: 0.1 },
        folds: 0.06
      }
    case 'crop':
      return {
        ...base,
        cover: topCover({ sleeve: 0.26, hem: 2.0, neck: 'scoop' }),
        thickness: 0.03,
        torso: { slope: 0.35, hull: 0.9, slack: 0.25, ease: 0.03 },
        arms: { slope: 0.3, hull: 1, slack: 0.2, ease: 0.06 },
        folds: 0.04
      }
    case 'longsleeve':
      return {
        ...base,
        cover: topCover({ sleeve: 0.95, hem: 0.25, neck: 'crew' }),
        thickness: 0.04,
        torso: { slope: 0.18, hull: 1, slack: 0.5, ease: 0.07 },
        arms: { slope: 0.14, hull: 1, slack: 0.3, ease: 0.07 },
        folds: 0.07,
        fold: { wrist: 0.7, elbow: 0.6 }
      }
    case 'shirt':
    case 'oversized':
    case 'blouse': {
      const over = id === 'oversized'
      const blouse = id === 'blouse'
      return {
        ...base,
        cover: topCover({
          sleeve: blouse ? 0.97 : 0.95,
          hem: over ? -0.55 : blouse ? 0.25 : 0.0,
          neck: blouse ? 'crew' : 'collar',
          tail: over ? 0.5 : blouse ? 0.15 : 0.35
        }),
        drop: over ? 0.12 : 0,
        thickness: blouse ? 0.03 : 0.045,
        // regular ≈ 10 cm of ease round the chest; oversized ≈ 25 cm, the
        // shoulder seam dropped onto the upper arm and the body hanging
        // straight from the chest; a blouse soft and full in the sleeve
        // (oversized: the room hangs in long drops from the chest — 9 cm of
        // free slack + strong hang folds read as lumps all over)
        torso: over
          ? { slope: 0.04, hull: 1, slack: 0.55, ease: 0.08 }
          : blouse
            ? { slope: 0.1, hull: 1, slack: 0.6, ease: 0.07 }
            : { slope: 0.12, hull: 1, slack: 0.5, ease: 0.06 },
        arms: over
          ? { slope: 0, hull: 1, slack: 0.5, ease: 0.06 }
          : blouse
            ? { slope: 0.03, hull: 1, slack: 0.6, ease: 0.09 }
            : { slope: 0.12, hull: 1, slack: 0.35, ease: 0.05 },
        folds: over ? 0.09 : blouse ? 0.08 : 0.08,
        fold: over
          ? { wrist: 0.8, elbow: 0.6, armpit: 0.3, hang: 1.1, blouse: 0.3 }
          : blouse
            ? { wrist: 0.8, elbow: 0.5, armpit: 0.45, hang: 1.0 }
            : { wrist: 0.7, elbow: 0.6, armpit: 0.45 },
        seams: blouse ? TOP_SEAMS : [...TOP_SEAMS, placket],
        roll: 0.018,
        collar: blouse ? 'soft' : 'shirt',
        cuff: blouse ? 0.45 : 0.6,
        placket: blouse ? 0 : 0.012
      }
    }
    case 'sweater':
      return {
        ...base,
        cover: topCover({ sleeve: 0.95, hem: 0.15, neck: 'crew' }),
        thickness: 0.08,
        torso: { slope: 0.15, hull: 1, slack: 0.6, ease: 0.08 },
        arms: { slope: 0.14, hull: 1, slack: 0.3, ease: 0.05 },
        folds: 0.08,
        fold: { blouse: 0.6, wrist: 0.7, elbow: 0.6, hang: 0.7 },
        rib: true,
        roll: 0.04
      }
    case 'turtleneck':
      return {
        ...base,
        cover: topCover({ sleeve: 0.95, hem: 0.15, neck: 'turtle' }),
        thickness: 0.07,
        torso: { slope: 0.18, hull: 1, slack: 0.5, ease: 0.08 },
        arms: { slope: 0.15, hull: 1, slack: 0.35, ease: 0.08 },
        folds: 0.07,
        fold: { blouse: 0.5, wrist: 0.7, elbow: 0.6 },
        rib: true,
        roll: 0.045
      }
    case 'hoodie':
      return {
        ...base,
        cover: topCover({ sleeve: 0.95, hem: -0.1, neck: 'crew' }),
        drop: 0.18,
        thickness: 0.09,
        torso: { slope: 0, hull: 1, slack: 0.8, ease: 0.06 },
        arms: { slope: 0.05, hull: 1, slack: 0.4, ease: 0.04 },
        folds: 0.1,
        fold: { blouse: 0.7, wrist: 0.9, elbow: 0.6, armpit: 0.5, hang: 1.1 },
        seams: [...TOP_SEAMS, kangarooPocket],
        rib: true,
        roll: 0.045,
        collar: 'hood'
      }
    case 'cardigan':
      return {
        ...base,
        cover: topCover({ sleeve: 0.95, hem: 0.05, neck: 'deepv' }),
        thickness: 0.07,
        torso: { slope: 0.1, hull: 1, slack: 0.5, ease: 0.05 },
        arms: { slope: 0.12, hull: 1, slack: 0.3, ease: 0.03 },
        folds: 0.08,
        fold: { blouse: 0.4, wrist: 0.7, elbow: 0.6, hang: 1.0 },
        seams: [...TOP_SEAMS, placket],
        rib: true,
        roll: 0.04,
        placket: 0.015
      }
    case 'blazer':
    case 'coat': {
      const coat = id === 'coat'
      return {
        ...base,
        cover: topCover({ sleeve: 0.97, hem: coat ? 0.4 : -0.55, neck: 'jacket' }),
        thickness: coat ? 0.1 : 0.07,
        // tailored: structured shoulders (the hull bridges them square),
        // shaped to the waist, the body skimming the hips
        // (a pressed, interlined cloth: little drape, no blousing)
        torso: { slope: coat ? 0.1 : 0.18, hull: 1, slack: 0.4, ease: coat ? 0.07 : 0.03 },
        arms: { slope: 0.12, hull: 1, slack: 0.3, ease: coat ? 0.06 : 0.03 },
        folds: coat ? 0.05 : 0.035,
        fold: { wrist: 0.8, elbow: 0.8, armpit: 0.4, hang: 0.3, crotch: 0 },
        seams: [...TOP_SEAMS, darts],
        // (the lapels + collar are their own ribbon: buildLapels)
        roll: coat ? 0.035 : 0.028
      }
    }
    case 'dress':
    case 'gown':
      return {
        ...base,
        cover: topCover({
          sleeve: id === 'gown' ? 0 : 0.18,
          // (the bodice ends at the skirt's waist edge — hip + 1.23 — and
          // laps it by ~3 cm: layOverSkirt — the helper's morphs move its rim
          // a little; lower and it hangs over the skirt as a peplum)
          hem: 0.95,
          neck: 'scoop',
          sleeveless: id === 'gown'
        }),
        thickness: 0.035,
        // a fitted bodice: shaped in from the bust to the waist seam
        torso: { slope: 0.55, hull: 0.9, slack: 0.3, ease: 0.04 },
        arms: { slope: 0.25, hull: 1, slack: 0.3, ease: 0.08 },
        folds: 0.03,
        fold: { armpit: 0.5 },
        seams: [sideSeam, bodiceDarts]
      }
    case 'qipao':
      return {
        ...base,
        cover: topCover({ sleeve: 0.16, hem: 0.95, neck: 'collar' }),
        thickness: 0.03,
        torso: { slope: 0.6, hull: 0.85, slack: 0.25, ease: 0.03 },
        arms: { slope: 0.25, hull: 1, slack: 0.25, ease: 0.06 },
        folds: 0.025,
        fold: { armpit: 0.4 },
        seams: [sideSeam],
        collar: 'band',
        roll: 0.016
      }
    case 'robe':
    case 'ruqun': {
      return {
        ...base,
        cover: topCover({ sleeve: 0.62, hem: 0.9, neck: 'cross' }),
        coverSmooth: 2,
        // (no dropped shoulder: its box edge showed where the wide sleeve
        // grows out of the shoulder)
        drop: 0,
        thickness: 0.06,
        torso: { slope: 0.08, hull: 1, slack: 0.7, ease: 0.11 },
        arms: { slope: 0.05, hull: 1, slack: 0.5, ease: 0.12 },
        folds: 0.07,
        fold: { armpit: 0.5, elbow: 0.4, hang: 1.0 },
        seams: [sideSeam],
        roll: 0.035
      }
    }
    case 'armor':
      return {
        ...base,
        cover: topCover({ sleeve: 0.45, hem: 0.3, neck: 'crew' }),
        thickness: 0.14,
        torso: { slope: 0.05, hull: 1, slack: 0.8 },
        arms: { slope: 0.05, hull: 1, slack: 0.4 },
        folds: 0,
        roll: 0.06,
        seams: []
      }
    default:
      return null
  }
}

function bottomSpec(id: string): ShellSpec | null {
  const f = BOTTOM_FABRIC[id] || 'canvas'
  const base = {
    id,
    fabric: f,
    colorKey: 'bottom' as const,
    edgeKind: bottomEdge,
    roll: 0.024
  }
  switch (id) {
    case 'trousers':
      return {
        ...base,
        cover: bottomCover({ waist: 1.3, legEnd: 1.03, heelDrop: 0.03 }),
        thickness: 0.045,
        torso: { slope: 0.25, hull: 1, slack: 0.45, ease: 0.06 },
        legs: { slope: 0.06, hull: 1, slack: 0.6, ease: 0.08 },
        folds: 0.08,
        fold: { ankle: 1.3, knee: 0.9 },
        seams: [outseam(SEAM.plain), inseam(SEAM.plain), centreBack(SEAM.plain), slantPockets]
      }
    case 'wide-leg':
      return {
        ...base,
        cover: bottomCover({ waist: 1.7, legEnd: 1.05, heelDrop: 0.05 }),
        thickness: 0.04,
        // high-waisted, falling straight and wide from the seat to the floor
        torso: { slope: 0.2, hull: 1, slack: 0.6, ease: 0.07 },
        // (volume from the drape, not inflation: the seat's width carried
        // straight down, the slack in long drop folds)
        legs: { slope: 0, hull: 1, slack: 1.4, ease: 0.05 },
        folds: 0.11,
        fold: { ankle: 0.35, knee: 0.3, crotch: 0.7, hang: 1.8 },
        seams: [outseam(SEAM.plain), inseam(SEAM.plain), centreBack(SEAM.plain), slantPockets]
      }
    case 'jeans':
      return {
        ...base,
        cover: bottomCover({ waist: 1.05, legEnd: 1.0, heelDrop: 0.02 }),
        thickness: 0.045,
        torso: { slope: 0.3, hull: 1, slack: 0.32, ease: 0.03 },
        legs: { slope: 0.1, hull: 1, slack: 0.5, ease: 0.06 },
        folds: 0.07,
        fold: { ankle: 1.4, knee: 0.9, crotch: 0.9 },
        seams: [
          outseam(SEAM.felled),
          inseam(SEAM.felled),
          centreBack(SEAM.felled),
          backYoke,
          backPockets,
          frontPockets,
          fly
        ]
      }
    case 'shorts':
      return {
        ...base,
        cover: bottomCover({ waist: 1.1, legEnd: 0.3 }),
        thickness: 0.045,
        torso: { slope: 0.3, hull: 1, slack: 0.35, ease: 0.05 },
        legs: { slope: 0.0, hull: 1, slack: 0.6, ease: 0.16 },
        folds: 0.06,
        seams: [outseam(SEAM.plain), inseam(SEAM.plain), centreBack(SEAM.plain), slantPockets]
      }
    case 'leggings':
      return {
        ...base,
        cover: bottomCover({ waist: 1.6, legEnd: 0.97 }),
        thickness: 0.015,
        torso: { slope: 2, hull: 0.6, slack: 0.12 },
        folds: 0.012,
        seams: [inseam(SEAM.plain)],
        roll: 0.012
      }
    default:
      return null
  }
}

/** Tops with a button stance down the front (the fabric shader's buttons). */
const BUTTONED = new Set(['shirt', 'oversized', 'cardigan'])

/**
 * What an open top is worn over (its second colour): a fitted tee under a
 * blazer, a camisole under a cardigan, a fine turtleneck under a coat.
 */
/** Tops whose tails hang over the seat (buildShell's seat hull). */
const SEAT_HANG = new Set(['shirt', 'oversized', 'blouse'])

function innerSpec(top: string): ShellSpec | null {
  const src =
    top === 'blazer' ? 'tee' : top === 'cardigan' ? 'tank' : top === 'coat' ? 'turtleneck' : ''
  const s = src ? topSpec(src) : null
  if (!s) return null
  return {
    ...s,
    id: 'inner-' + src,
    colorKey: 'inner',
    // (snug: the outer layer has the room — but the tee under a blazer is
    // the one thing seen between the lapels: with half its ease and no hang
    // it read as a flat cream board, so it keeps some room to hang in soft
    // drop folds below the chest)
    torso: s.torso && {
      ...s.torso,
      ease: (s.torso.ease || 0) * (src === 'tee' ? 0.8 : 0.5),
      slope: src === 'tee' ? 0.08 : s.torso.slope
    },
    arms: s.arms && { ...s.arms, ease: (s.arms.ease || 0) * 0.5 },
    ...(src === 'tee' ? { folds: 0.09, fold: { ...s.fold, hang: 1.3, blouse: 0.3 } } : {}),
    fabric: src === 'turtleneck' ? 'knit' : 'jersey'
  }
}

/**
 * Contrast bands laid over the top: the hanfu's collar band (领缘) — a wide
 * strip round the back of the neck and down both lapels, the top lapel's
 * band carrying on past the crossing toward the right side (the "y") — and
 * the qipao's piping along its curved 大襟 opening to the right armpit.
 */
function bandSpec(top: string): ShellSpec | null {
  const base = {
    thickness: 0.03,
    fabric: (top === 'qipao' ? 'silk' : 'cotton') as Fabric,
    colorKey: 'band' as const,
    folds: 0,
    edgeKind: () => EDGE.plain,
    seams: UNDER_SEAMS,
    coverSmooth: 3
  }
  if ((top === 'robe' || top === 'ruqun') && !COLLAR_RIBBON) {
    const W = top === 'ruqun' ? 0.42 : 0.5
    const hem = top === 'ruqun' ? 0.9 : 0.5
    const o = OPENINGS.cross as NonNullable<(typeof OPENINGS)['cross']>
    const body = topCover({ sleeve: 0, hem, neck: 'cross', sleeveless: true })
    return {
      ...base,
      id: top + '-band',
      roll: 0.025,
      // EXPLICIT centre lines, not a coverage iso-line or a mesh distance
      // (both came out ragged): straight strips of width W along the lapel
      // edges — the wearer's LEFT lapel (右衽) from the left neck point across
      // the chest and on down to the sash under the right arm; the right
      // lapel from its neck point down to where it passes under; and the
      // ring round the back of the neck. Distances are linear in reference
      // space, so the cut edges are straight on every body.
      cover: (r, i) => {
        const x = r.P[i * 3]
        const y = r.P[i * 3 + 1]
        const z = r.P[i * 3 + 2]
        const ny = r.L.neck.y
        const yV = ny - o.depth
        const kp = o.kPos
        const kn = o.kNeg
        // (reaching a little past the edge line into the opening: it ends at
        // the robe's own cut edge — the shell's coverage below — not short of it)
        const band = (d: number) => S(-0.1, -0.07, d) * (1 - S(W - 0.015, W + 0.015, d))
        const front = S(-0.1, 0.15, z - r.zMid[i])
        // left lapel: covered side of its edge line, from the neck to the sash
        const dl = (x - o.x0 - kp * (y - yV)) / Math.sqrt(1 + kp * kp)
        const left = band(dl) * front * S(r.L.waistY - 0.6, r.L.waistY - 0.3, y)
        // right lapel: above the crossing only, where the left panel isn't
        const dr = (o.x0 - x - kn * (y - yV)) / Math.sqrt(1 + kn * kn)
        const right = band(dr) * front * S(yV - 0.05, yV + 0.05, y) * (1 - S(-0.02, 0.02, dl))
        // the ring round the back of the neck (the neckline widened by W)
        const ring =
          neckCover(r, i, 'cross') *
          (1 - neckCover(r, i, 'cross', W)) *
          S(ny - 0.9, ny - 0.5, y) *
          (1 - front * S(ny - 0.5, ny - 0.9, y))
        // the V's tip, where the shell's smoothed coverage closes the opening
        // a little early: band, not an island of robe between the lapels
        const tip =
          (1 - S(-0.03, 0.0, dl)) *
          (1 - S(-0.03, 0.0, dr)) *
          front *
          S(yV - 0.08, yV, y) *
          (1 - S(yV + 0.5, yV + 0.7, y))
        const c = Math.max(left, right, ring, tip)
        return c * S(0.2, 0.5, body(r, i)) * (1 - S(0.3, 0.6, r.g.arm[i]))
      }
    }
  }
  if (top === 'qipao' && !COLLAR_RIBBON) {
    // the 大襟: from the collar's centre front across and down to the
    // right armpit (−x), then down the right side seam
    // (now a ribbon: buildCollarBand)
    return {
      ...base,
      id: 'qipao-piping',
      thickness: 0.012,
      roll: 0.012,
      cover: (r, i) => {
        const x = r.P[i * 3]
        const y = r.P[i * 3 + 1]
        const z = r.P[i * 3 + 2]
        if (z < r.zMid[i] - 0.1 || x > 0.1) return 0
        const ny = r.L.neck.y - 0.35
        const ay = r.L.armpitY - 0.35
        // a quarter-ellipse from (0, ny) to (−1.35, ay)
        const ex = x / 1.35
        const ey = (y - ay) / (ny - ay)
        const d = (Math.hypot(ex, ey) - 1) * 0.9
        const side = y < ay ? Math.abs(Math.abs(x) - 1.38 + 0.0) : Infinity
        const dd = y >= ay ? Math.abs(d) : Math.min(Math.abs(d), side)
        return (
          (1 - S(0.035, 0.06, dd)) *
          S(-2.2, -1.6, y - r.L.hipY - 2.2) *
          S(0.3, 0.6, r.g.torso[i] + r.g.neck[i])
        )
      }
    }
  }
  return null
}

const UNDER_SEAMS: SeamDef[] = []

function shoeShell(id: string): ShellSpec | null {
  if (id === 'socks')
    return {
      id: 'socks',
      cover: sockCover(0.82),
      thickness: 0.015,
      fabric: 'knit',
      colorKey: 'shoes',
      folds: 0.01,
      roll: 0.015,
      edgeKind: () => EDGE.cuff,
      seams: [],
      rib: true
    }
  if (id === 'sneakers')
    return {
      id: 'ankle-socks',
      cover: sockCover(0.9),
      thickness: 0.015,
      fabric: 'knit',
      colorKey: 'sock',
      folds: 0.008,
      roll: 0.015,
      edgeKind: () => EDGE.cuff,
      seams: [],
      rib: true
    }
  if (id === 'boots')
    return {
      id: 'boot-shaft',
      cover: (r, i) => {
        const legness = r.g.leg[i]
        return legness * S(0.59, 0.63, r.legT[i]) * (1 - S(1.0, 1.04, r.legT[i]))
      },
      thickness: 0.06,
      fabric: 'leather',
      colorKey: 'shoes',
      legs: { slope: 0.04, hull: 1, slack: 0.35 },
      folds: 0.03,
      roll: 0.035,
      edgeKind: () => EDGE.collar,
      seams: [outseam(SEAM.topstitch)]
    }
  return null
}

const SHOE_KIND: Record<string, ShoeKind> = {
  sneakers: 'sneaker',
  loafers: 'loafer',
  boots: 'boot'
}

/**
 * Skirt-helper garments: how each skirt is shaped on the resampled helper
 * (skirtMesh.ts). Reference-space dm; `depth` = below the hip joints.
 */
interface SkirtStyle {
  /** Hem height (reference; −99 = to the floor). */
  cut: number
  /** Radius gained per dm of depth (A-line / circle flare; < 0 tapers). */
  flare: number
  /** 0..1: the flat helper rounded toward a circle (a real skirt's depth). */
  round: number
  /** Room over the hips / what's worn beneath (dm). */
  ease: number
  /** Pipe folds round the hem: count and depth (dm) at the hem. */
  count: number
  folds: number
  /** Knife pleats: count round, depth (dm); fading out by `pleatFade` dm of depth. */
  pleats?: number
  pleatDepth?: number
  pleatFade?: number
  /** Side slits up to this reference height (qipao). */
  slit?: number
  /** Open at the front below the waist (coat tails), half-angle at the hem (rad). */
  open?: number
  /** The skirt starts this far below the helper's top (dm; a dropped waist). */
  drop?: number
}
const SKIRTS: Record<string, SkirtStyle> = {
  // cotton mini: a little A-line
  skirt: { cut: -2.4, flare: 0.16, round: 0.4, ease: 0.05, count: 9, folds: 0.07 },
  // tennis skirt: 24 knife pleats, flipping out a little
  pleated: {
    cut: -2.15,
    flare: 0.2,
    round: 0.5,
    ease: 0.06,
    count: 0,
    folds: 0,
    pleats: 24,
    pleatDepth: 0.13,
    pleatFade: 99
  },
  // knee-length A-line: soft flare, a dozen rolling folds
  'a-line': { cut: -3.9, flare: 0.2, round: 0.5, ease: 0.05, count: 11, folds: 0.11 },
  // silk slip skirt: bias-cut, skims the hips, fluid folds below
  'midi-skirt': { cut: -4.6, flare: 0.1, round: 0.35, ease: 0.04, count: 12, folds: 0.08 },
  'long-skirt': { cut: -7.2, flare: 0.14, round: 0.45, ease: 0.06, count: 14, folds: 0.11 },
  dress: { cut: -3.7, flare: 0.22, round: 0.5, ease: 0.04, count: 12, folds: 0.11 },
  gown: { cut: -99, flare: 0.2, round: 0.55, ease: 0.06, count: 16, folds: 0.14 },
  // hanfu: the robe's skirts fall straight and full; the ruqun's long
  // pleated skirt (褶裙) — fine pleats gathered at the waist opening into
  // soft folds
  robe: { cut: -99, flare: 0.05, round: 0.5, ease: 0.1, count: 14, folds: 0.1 },
  ruqun: {
    cut: -99,
    flare: 0.13,
    round: 0.55,
    ease: 0.1,
    count: 18,
    folds: 0.1,
    pleats: 36,
    pleatDepth: 0.05,
    pleatFade: 3.5
  },
  // fitted to the knee, side slits up to above the knee
  qipao: { cut: -5.3, flare: -0.04, round: 0.2, ease: 0.02, count: 6, folds: 0.03, slit: -3.1 },
  // coat tails: knee length, open at the front
  coat: { cut: -4.3, flare: 0.08, round: 0.4, ease: 0.16, count: 10, folds: 0.07, open: 0.2 }
}
const SKIRT_CUT: Record<string, number> = Object.fromEntries(
  Object.entries(SKIRTS).map(([k, s]) => [k, s.cut])
)
/** The hanfu collar band is its own ribbon mesh (buildCollarBand), not a shell layer. */
const COLLAR_RIBBON = true

/** Hanfu wide sleeves (arm fractions / dm) and the sash tied over them. */
interface WideSleeve {
  /** Where the sleeve starts down the arm (armT). */
  start: number
  /**
   * Ease round the arm at the start and at the cuff (dm). The start is
   * INSIDE the robe's shell sleeve, so the wide sleeve grows out of the
   * shoulder with no lip.
   */
  ease0: number
  cuff: number
  /** The flat panel's depth past the arm at the cuff — the 袂 (dm). */
  pouch: number
  /** Past the wrist (× arm length), and the extra dip on the hang side. */
  length: number
  drop: number
  /** Pipe-fold depth down the sleeve (dm). */
  folds: number
  /** Sash height over the reference waist, its width and the ties (dm). */
  sashY: number
  sashW: number
  tieLen: number
}
const WIDE_SLEEVES: Record<string, WideSleeve> = {
  robe: {
    // (from mid upper arm, inside the robe's shell sleeve: started at the
    // shoulder its round section stood off the deltoid as a box corner)
    start: 0.3,
    ease0: 0.02,
    // (the ring round the arm stays close: the volume is the pouch's)
    cuff: 0.14,
    pouch: 2.6,
    length: 0.0,
    drop: 0.1,
    folds: 0.09,
    sashY: -0.25,
    sashW: 0.75,
    tieLen: 3.2
  },
  ruqun: {
    start: 0.3,
    ease0: 0.02,
    cuff: 0.12,
    pouch: 2.3,
    length: 0.0,
    drop: 0.08,
    folds: 0.08,
    sashY: 0.05,
    sashW: 0.65,
    tieLen: 3.6
  }
}

/** Belts tied over a top without wide sleeves (a trench coat's). */
const SASHES: Record<string, Pick<WideSleeve, 'sashY' | 'sashW' | 'tieLen'>> = {
  coat: { sashY: -0.1, sashW: 0.42, tieLen: 1.5 }
}

/**
 * Tailored tops: notched lapels + collar built as their own ribbon
 * (buildLapels) on the jacket neckline (OPENINGS.jacket), buttons at the
 * break. Reference dm, measured across the roll line.
 */
interface LapelSpec {
  /** Lapel width at its point. */
  width: number
  /** The collar's fall round the neck. */
  collar: number
  /** The leaf's lift off the shell (= its roll radius). */
  lift: number
  /** Buttons: x and height over the break (reference dm), radius. */
  buttons: [number, number][]
  buttonR: number
}
const LAPELS: Record<string, LapelSpec> = {
  // (lift: the leaf stands ~5 mm proud, so it casts an edge shadow)
  blazer: { width: 0.72, collar: 0.42, lift: 0.05, buttons: [[0, -0.07]], buttonR: 0.085 },
  // a trench's lapels are broader; its break hides under the belt, so the
  // buttons that show are the double-breasted pair above it
  coat: {
    width: 0.84,
    collar: 0.48,
    lift: 0.055,
    // (clear of the lapels' outer edges, ≈ 0.4 dm out at that height)
    buttons: [
      [0.74, 0.64],
      [-0.74, 0.64]
    ],
    buttonR: 0.1
  }
}

/** Tops whose skirts hang OVER the bottoms (the rest replace them). */
const KEEPS_BOTTOM = new Set(['coat'])
/** Shell layers that lie over a skirt's waist (innermost first); see layOverSkirt. */
const OVER_SKIRT: ReadonlySet<string> = new Set(['inner', 'top', 'band'])
/** The shell layers, innermost first (a skirt hangs outside them all). */
const SHELL_SLOTS = ['under', 'bra', 'bottom', 'inner', 'top']
/**
 * The modesty layers (briefs + bra). They are ALWAYS built, so every garment
 * above drapes the same whichever content mode the viewer picked; the
 * uncensored mode only hides them (Wardrobe.setUnderwearVisible), which makes
 * the toggle instant and lets a saved image put them back for one frame.
 */
export const UNDERWEAR_SLOTS: ReadonlySet<string> = new Set(['under', 'bra'])

/** Below this age (years) a character is always shown covered, in every mode. */
export const MIN_UNCENSORED_AGE = 18

/**
 * The content policy in one place: the underwear shows unless the viewer
 * chose the uncensored mode AND the character is an adult. Never relaxed for
 * a minor, whatever the setting says.
 */
export function underwearShown(censored: boolean, age: number): boolean {
  return censored || !(age >= MIN_UNCENSORED_AGE)
}

// ── Cached cut (per garment, reference space) ───────────────────────────────
interface Prepared {
  spec: ShellSpec
  cover: Float32Array
  cut: CutMesh
  loops: number[][]
  /** Per fine vertex. */
  edgeDist: Float32Array
  edgeKind: Uint8Array
  seamDist: Float32Array
  seamKind: Uint8Array
  /** Per cut vertex (static channels). */
  ref: Float32Array
  skinIndex: Uint16Array
  skinWeight: Float32Array
  clothXYZ: Float32Array
  kinds: Float32Array
  fold: Float32Array
  /** Fine-vertex fold coordinates. */
  ringCoord: Float32Array
  ringMask: Float32Array
  hangCoord: Float32Array
  /** Baked fold height per fine vertex (× spec.folds), without the hang folds. */
  foldBake: Float32Array
}

// ── The wardrobe ─────────────────────────────────────────────────────────────
interface Layer {
  key: string
  mesh: THREE.SkinnedMesh
  mat: FabricMaterial
}

/** A shell's link to the body surface it was draped on (see Wardrobe.follow). */
interface ShellFollow {
  /** Cut vertex k = mix(fine a[k], fine b[k], t[k]). */
  cut: { a: Uint32Array; b: Uint32Array; t: Float32Array }
  /** Rim / collar vertices: the cut vertex each one came from. */
  src: Uint32Array
  /** Shell positions as built. */
  base: Float32Array
  /** The body's fine positions it was built on. */
  rest: Float32Array
  /** The surface part it rides (default the body; skirts ride the helper). */
  part?: string
}

/** A skirt's cloth bones (see clothDynamics.ts). */
interface ClothState {
  rig: ClothRig
  dyn: ClothDynamics
  mesh: THREE.SkinnedMesh
  /** Body bones + cloth bones (the cloth bones start at `nb`). */
  skeleton: THREE.Skeleton
  bones: THREE.Bone[]
  nb: number
  /** The body bones the goals blend (rig.body order). */
  slotBones: THREE.Bone[]
  /** Their rig-space skin matrices this frame (3×4 row-major per slot). */
  mats: Float32Array
  /** Leg capsule radii (fitted per build; a live reshape moves only the ends). */
  radii: [number, number][]
  restNow: Float32Array
  /** The shell's body skin before the cloth bones took it (checks / debugging). */
  skin0: { index: Uint16Array; weight: Float32Array }
  /** Which limb capsules it collides with (default: all). */
  capParts?: ReadonlySet<string>
}

/**
 * The limbs a swinging skirt must not pass through, per side: capsules from
 * bone a's head to bone b's head (or tail: the fingertips), each end riding
 * its own bone; radii fitted to the vertices of `part`.
 */
const LIMB_CAPSULES: { a: string; b: string; tail?: boolean; part: 'leg' | 'forearm' | 'hand' }[] =
  [
    { a: 'upperleg01', b: 'lowerleg01', part: 'leg' },
    { a: 'lowerleg01', b: 'foot', part: 'leg' },
    // the hands rest on the thighs: the skirt swings round them, not through
    { a: 'lowerarm01', b: 'wrist', part: 'forearm' },
    { a: 'wrist', b: 'finger3-3', tail: true, part: 'hand' }
  ]

interface ShoeSet {
  key: string
  builds: ShoeBuild[]
  group: THREE.Object3D[]
  mats: FabricMaterial[]
}

export class Wardrobe {
  private body: HumanBody
  private layers = new Map<string, Layer>()
  private skirtMat: FabricMaterial | null = null
  private skirtMesh: THREE.SkinnedMesh | null = null
  private skirtKey = ''
  /** Cloth-bone rigs by owner: 'skirt', 'sleeve.L', 'sleeve.R'. */
  private cloths = new Map<string, ClothState>()
  /** Cloth-bone cost (ms: last rig build, smoothed simulate) and size. */
  readonly clothStats = { build: 0, sim: 0, chains: 0, joints: 0, bones: 0 }
  private accessories = new THREE.Group()
  private accKey = ''
  private state: Human3DState | null = null
  private keyOf = new Map<string, string>()
  private ref: RefSpace | null = null
  private prepared = new Map<string, Prepared>()
  private shoes: ShoeSet | null = null
  private lift = 0
  private metal = new THREE.MeshPhysicalMaterial({
    color: 0xc9a45c,
    metalness: 1,
    roughness: 0.25,
    clearcoat: 0.5
  })
  private lens = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.02,
    transparent: true,
    opacity: 0.12,
    clearcoat: 1,
    depthWrite: false
  })

  constructor(body: HumanBody) {
    this.body = body
    this.accessories.name = 'accessories'
  }

  setState(state: Human3DState) {
    this.state = state
    this.rebuild()
  }

  /** Whether the briefs + bra show (false = the viewer's uncensored mode). */
  private underwearShown = true

  /**
   * Show or hide the modesty layers without re-draping anything. The stage
   * owns the policy (never hidden on a minor; always shown in saved images).
   */
  setUnderwearVisible(on: boolean) {
    this.underwearShown = on
    for (const [slot, layer] of this.layers) if (UNDERWEAR_SLOTS.has(slot)) layer.mesh.visible = on
  }

  get underwearVisible() {
    return this.underwearShown
  }

  refit() {
    const it = this.refitSteps()
    while (!it.next().done);
  }

  /**
   * refit() a garment layer at a time (the stage runs it over a few frames
   * after a body edit, so releasing a slider doesn't freeze for the whole
   * re-drape). Same result as refit().
   */
  *refitSteps(): Generator<void, void, void> {
    this.keyOf.clear()
    this.accKey = ''
    this.skirtKey = ''
    this.sleeveKey = ''
    this.lapelKey = ''
    yield* this.rebuildSteps()
  }

  /**
   * Live reshape (expressions, slider drags): garments keep their last drape
   * but ride the skin — every shell vertex moves with the body vertices it
   * was cut from. (PERF: ~1 ms a garment; the settle's refit() re-drapes.)
   */
  follow() {
    const part = this.body.parts.get('body')
    if (!part) return
    // the reshape re-seated the rig on its new soles: stand on the shoes again
    this.body.rig.position.y = (-this.body.ground + this.lift) * DM
    const meshes = [...this.layers.values()].map((l) => l.mesh)
    if (this.skirtMesh) meshes.push(this.skirtMesh)
    meshes.push(...this.sleeveMeshes)
    // the ribbons laid on the top (lapels, buttons, the hanfu collar band)
    // ride the shell vertices they were projected onto
    for (const m of [this.lapelMesh, this.buttonMesh, this.collarMesh, this.sashMesh])
      if (m) meshes.push(m)
    for (const mesh of meshes) {
      const f = mesh.userData.follow as ShellFollow | undefined
      if (!f) continue
      const P = f.part ? this.body.parts.get(f.part)?.finePos : part.finePos
      if (!P || P.length !== f.rest.length) continue
      const attr = mesh.geometry.attributes.position as THREE.BufferAttribute
      const out = attr.array as Float32Array
      const { a, b, t } = f.cut
      const nk = a.length
      const R = f.rest
      for (let k = 0; k < nk; k++) {
        const ia = a[k] * 3
        const ib = b[k] * 3
        const w = t[k]
        for (let c = 0; c < 3; c++) {
          const d = (P[ia + c] - R[ia + c]) * (1 - w) + (P[ib + c] - R[ib + c]) * w
          out[k * 3 + c] = f.base[k * 3 + c] + d
        }
      }
      // rims + collars move with the cut vertex they grew from
      for (let j = 0; j < f.src.length; j++) {
        const s = f.src[j] * 3
        const o = (nk + j) * 3
        for (let c = 0; c < 3; c++) out[o + c] = f.base[o + c] + (out[s + c] - f.base[s + c])
      }
      attr.needsUpdate = true
    }
    // the cloth bones' rest joints + leg capsules ride along too
    for (const c of this.cloths.values()) {
      const pos = c.mesh.geometry.attributes.position.array as Float32Array
      c.dyn.setRest(
        clothRestFrom(c.rig, pos, c.restNow),
        this.limbCapsules(c.rig, c.radii, undefined, c.capParts)
      )
    }
  }

  /** One snapshot of the body's fine positions per shape version (shells share it). */
  private rest: { version: number; pos: Float32Array } | null = null
  private restFine(P: Float32Array) {
    if (!this.rest || this.rest.version !== this.body.version)
      this.rest = { version: this.body.version, pos: P.slice() }
    return this.rest.pos
  }

  /**
   * The torso the tops are laid on, per shape version: the skin's small
   * relief (nipples, collarbone ridges, rib and sternum dips) smoothed away —
   * cloth under tension spans it. Laplacian passes over the torso (+ half the
   * neck), fixed elsewhere; `b` = how far the real skin stands out of it
   * along its normal (> 0 on a nipple). Deterministic; ~10 ms.
   */
  private smooth: { version: number; P: Float32Array; N: Float32Array; b: Float32Array } | null =
    null
  private smoothBase(part: SurfacePart, r: RefSpace) {
    if (this.smooth && this.smooth.version === this.body.version) return this.smooth
    const P0 = part.finePos
    const n = r.n
    const mask = new Float32Array(n)
    for (let i = 0; i < n; i++)
      mask[i] = Math.min(1, r.g.torso[i] + 0.5 * r.g.neck[i]) * (1 - S(0.4, 0.8, r.g.head[i]))
    let S0 = Float32Array.from(P0)
    let S1 = new Float32Array(n * 3)
    for (let it = 0; it < 14; it++) {
      S1.set(S0)
      for (let i = 0; i < n; i++) {
        if (mask[i] <= 0) continue
        const l = r.nbs[i]
        let x = 0
        let y = 0
        let z = 0
        for (let j = 0; j < l.length; j++) {
          x += S0[l[j] * 3]
          y += S0[l[j] * 3 + 1]
          z += S0[l[j] * 3 + 2]
        }
        const k = 0.5 / l.length
        S1[i * 3] = S0[i * 3] * 0.5 + x * k
        S1[i * 3 + 1] = S0[i * 3 + 1] * 0.5 + y * k
        S1[i * 3 + 2] = S0[i * 3 + 2] * 0.5 + z * k
      }
      const t = S0
      S0 = S1
      S1 = t
    }
    const P = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i++) {
      const m = mask[(i / 3) | 0]
      P[i] = P0[i] + (S0[i] - P0[i]) * m
    }
    const N = quadNormals(r.quads, P, new Float32Array(n * 3))
    const b = new Float32Array(n)
    for (let i = 0; i < n; i++)
      b[i] =
        (P0[i * 3] - P[i * 3]) * N[i * 3] +
        (P0[i * 3 + 1] - P[i * 3 + 1]) * N[i * 3 + 1] +
        (P0[i * 3 + 2] - P[i * 3 + 2]) * N[i * 3 + 2]
    this.smooth = { version: this.body.version, P, N, b }
    return this.smooth
  }

  private refSpace(part: SurfacePart) {
    return (this.ref ||= buildRefSpace(this.body, part))
  }

  private rebuild() {
    const it = this.rebuildSteps()
    while (!it.next().done);
  }

  private *rebuildSteps(): Generator<void, void, void> {
    const st = this.state
    const part = this.body.parts.get('body')
    if (!st || !part) return
    const o = st.outfit
    const v = this.body.version
    const female = st.body.gender < 0.5
    // full-length tops (dresses, gowns, robes) replace trousers / shorts;
    // a coat's skirts hang over them
    const skirtTop = SKIRT_CUT[o.top] !== undefined && !KEEPS_BOTTOM.has(o.top)
    const skirtBottom = SKIRT_CUT[o.bottom] !== undefined

    // shoes first: they lift the body and keep trouser hems out
    this.updateShoes(st, part)
    yield

    const want: [string, ShellSpec | null][] = [
      [
        'under',
        o.bottom === 'none' || skirtBottom || skirtTop
          ? {
              id: 'briefs',
              cover: briefsCover,
              thickness: 0.012,
              fabric: 'jersey',
              colorKey: 'under',
              coverSmooth: 10,
              folds: 0,
              roll: 0.01,
              edgeKind: () => EDGE.plain,
              seams: UNDER_SEAMS
            }
          : null
      ],
      [
        'bra',
        female && (o.top === 'none' || o.top === 'tank' || o.top === 'crop')
          ? {
              id: 'bra',
              cover: braCover,
              thickness: 0.02,
              fabric: 'jersey',
              colorKey: 'under',
              coverSmooth: 5,
              torso: { slope: 2, hull: 0.5, slack: 0.15 },
              folds: 0,
              roll: 0.005,
              edgeKind: () => EDGE.plain,
              seams: UNDER_SEAMS
            }
          : null
      ],
      ['socks', shoeShell(o.shoes)],
      ['bottom', skirtTop && o.bottom !== 'leggings' ? null : bottomSpec(o.bottom)],
      // open jackets / cardigans / coats come with what's worn beneath
      ['inner', innerSpec(o.top)],
      ['top', topSpec(o.top)],
      // contrast bands laid on the top (the hanfu collar band, qipao piping)
      ['band', bandSpec(o.top)]
    ]
    const shoeKey = this.shoes?.key || ''
    // a layer is rebuilt when it, anything beneath it, or the shape changed
    let dirty = false
    const offsets = new Float32Array(part.sub.fineCount)
    const covered = new Float32Array(part.sub.fineCount)
    for (const [slot, spec] of want) {
      const k = `${spec?.id || '-'}|${v}|${shoeKey}`
      if (this.keyOf.get(slot) !== k) dirty = true
      if (dirty) {
        this.keyOf.set(slot, k)
        this.setLayer(slot, spec ? this.buildShell(part, spec, slot, offsets, covered) : null)
        if (spec) yield
      } else {
        const layer = this.layers.get(slot)
        if (layer) this.accumulateOffsets(layer, offsets, covered)
      }
      const layer = this.layers.get(slot)
      if (layer && spec) layer.mat.setLook(this.lookFor(spec, st))
    }
    this.updateSkirt(st)
    // (its own frame: the skirt alone is a few hundred ms of drape + rig)
    if (this.sleeveKey || WIDE_SLEEVES[o.top] || SASHES[o.top] || o.top === 'qipao') yield
    this.updateSleeves(st, part)
    if (this.lapelKey || LAPELS[o.top]) yield
    this.updateLapels(st, part)
    this.updateAccessories(st)
  }

  private lookFor(spec: ShellSpec, st: Human3DState) {
    const o = st.outfit
    switch (spec.colorKey) {
      case 'top':
        return {
          color: o.topColor,
          color2: o.topColor2,
          pattern: o.topPattern,
          fabric: spec.fabric,
          buttons: BUTTONED.has(spec.id) ? o.topColor2 : undefined
        }
      case 'inner':
        return { color: o.topColor2, color2: o.topColor, pattern: 'solid', fabric: spec.fabric }
      case 'band':
        return {
          color: spec.id === 'qipao-piping' ? o.topColor2 : shade(o.topColor2, -0.06),
          color2: o.topColor,
          pattern: 'solid',
          fabric: spec.fabric
        }
      case 'bottom':
        return {
          color: o.bottomColor,
          color2: shade(o.bottomColor, 0.25),
          pattern: 'solid',
          fabric: spec.fabric,
          jeans: spec.id === 'jeans'
        }
      case 'shoes':
        return {
          color: o.shoesColor,
          color2: spec.fabric === 'leather' ? '#2a211c' : '#f2efe8',
          pattern: 'solid',
          fabric: spec.fabric
        }
      case 'sock':
        return { color: '#ecebe6', color2: '#d8d6cf', pattern: 'solid', fabric: 'knit' as Fabric }
      default:
        return { color: '#e9e4dc', color2: '#d8d0c4', pattern: 'solid', fabric: 'jersey' as Fabric }
    }
  }

  private setLayer(slot: string, layer: Layer | null) {
    const old = this.layers.get(slot)
    if (old) {
      old.mesh.removeFromParent()
      old.mesh.geometry.dispose()
      // (PERF: disposing the material before its replacement has rendered
      // frees the shared fabric shader program, so every settle recompiled
      // it; let the new shell pick the program up first)
      const m = old.mat.material
      if (layer) setTimeout(() => m.dispose(), 1000)
      else m.dispose()
      this.layers.delete(slot)
    }
    if (layer) {
      if (UNDERWEAR_SLOTS.has(slot)) layer.mesh.visible = this.underwearShown
      this.layers.set(slot, layer)
    }
  }

  /** Re-read a kept layer's offsets so the layers above stack on it. */
  private accumulateOffsets(layer: Layer, offsets: Float32Array, covered: Float32Array) {
    const off = layer.mesh.userData.fineOffset as Float32Array | undefined
    const cov = layer.mesh.userData.fineCover as Float32Array | undefined
    if (!off || !cov) return
    for (let i = 0; i < off.length; i++) {
      if (cov[i] > 0.5) {
        offsets[i] = Math.max(offsets[i], off[i])
        covered[i] = 1
      }
    }
  }

  // ── Preparation (reference space, cached per garment) ──────────────────
  private prepare(part: SurfacePart, spec: ShellSpec): Prepared {
    const hit = this.prepared.get(spec.id)
    if (hit) return hit
    const r = this.refSpace(part)
    const n = r.n
    let cover = new Float32Array(n)
    for (let i = 0; i < n; i++) cover[i] = spec.cover(r, i)
    // a light relaxation keeps weight-driven terms from zig-zagging
    for (let it = 0; it < (spec.coverSmooth ?? 2); it++) {
      const next = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const l = r.nbs[i]
        let s = 0
        for (let j = 0; j < l.length; j++) s += cover[l[j]]
        next[i] = cover[i] * 0.6 + (s / l.length) * 0.4
      }
      cover = next
    }
    const cut = dropIslands(cutQuads(r.quads, cover, 0.5), 0.03)
    const loops = boundaryLoops(cut.index, cut.a.length)
    // distances (reference space) to the edge and to the seams
    const field = new Float32Array(n)
    for (let i = 0; i < n; i++) field[i] = cover[i] - 0.5
    const edgeDist = isoDistance(r.graph, field, 1.2)
    const edgeKind = new Uint8Array(n)
    for (let i = 0; i < n; i++) edgeKind[i] = spec.edgeKind(r, i)
    const seamDist = new Float32Array(n).fill(Infinity)
    const seamKind = new Uint8Array(n)
    for (const sd of spec.seams) {
      const f = new Float32Array(n)
      const m = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        if (cover[i] < 0.2) continue
        f[i] = sd.field(r, i)
        m[i] = sd.mask(r, i)
      }
      const d = isoDistance(r.graph, f, 0.4, undefined, m)
      for (let i = 0; i < n; i++) {
        if (d[i] < Math.abs(seamDist[i])) {
          seamDist[i] = f[i] < 0 ? -d[i] : d[i]
          seamKind[i] = sd.kind
        }
      }
    }
    // fold coordinates (fine): compression rings + hang direction
    const ringCoord = new Float32Array(n)
    const ringMask = new Float32Array(n)
    const hangCoord = new Float32Array(n)
    const foldBake = new Float32Array(n)
    const isTop = spec.colorKey === 'top' || spec.colorKey === 'inner'
    const isBottom = spec.colorKey === 'bottom'
    const longSleeve = isTop && spec.cover(r, this.wristProbe(r)) > 0.5
    const elbowCovered = isTop && spec.cover(r, this.armProbe(r, 0.56)) > 0.5
    const longLeg = isBottom && spec.cover(r, this.legProbe(r, 0.9)) > 0.5
    const kneeCovered = isBottom && spec.cover(r, this.legProbe(r, 0.52)) > 0.5
    const amp: FoldAmp = { ...FOLD0, ...(spec.fold || {}) }
    // the lowest covered torso height (a top's hem) for the blousing rolls
    let hemY = Infinity
    for (let i = 0; i < n; i++)
      if (cover[i] > 0.5 && r.g.torso[i] > 0.5 && Math.abs(r.P[i * 3]) < 0.6)
        hemY = Math.min(hemY, r.P[i * 3 + 1])
    const L = r.L
    // armpit fold source (just inboard of the shoulder joint, at the armpit)
    const apX = L.shoulderL.x - 0.32
    const apY = L.armpitY - 0.05
    const crX = 0.3
    const crY = L.crotchY + 0.12
    for (let i = 0; i < n; i++) {
      const arm = Math.min(1, r.g.arm[i] + r.g.hand[i])
      const leg = Math.min(1, r.g.leg[i] + r.g.foot[i])
      const torso = Math.max(0, 1 - arm - leg)
      const x = r.P[i * 3]
      const y = r.P[i * 3 + 1]
      const z = r.P[i * 3 + 2]
      ringCoord[i] =
        arm * r.armT[i] * r.armLen + leg * r.legT[i] * r.legLen - torso * y + (1 - torso) * 0
      hangCoord[i] =
        arm * r.armAng[i] * 0.45 + leg * r.legAng[i] * 0.65 + torso * r.torsoAng[i] * 1.15
      const nz = noise3(x * 1.7, y * 1.7, z * 1.7)
      const nz2 = noise3(x * 2.3 + 7, y * 0.8, z * 2.3)
      let m = 0
      let h = 0
      // ZIGZAG compression (half-lock folds): rings whose phase zig-zags round
      // the limb, so they interlock as diamonds instead of reading as hoops
      const zig = (coord: number, lam: number, ang: number, k: number) =>
        foldRidge(coord / lam + 0.24 * tri((ang * k) / (Math.PI * 2)) + 0.8 * nz)
      if (elbowCovered) {
        // the crook (front of the bent elbow) deep, a softer ring behind
        const e = Math.exp(-(((r.armT[i] - 0.53) / 0.1) ** 2))
        const crook = 0.35 + 0.65 * S(-0.3, 0.9, Math.cos(r.armAng[i]))
        const w = arm * e * crook
        m += w
        h += amp.elbow * w * zig(ringCoord[i], 0.3, r.armAng[i], 3) * (0.6 + 0.8 * nz2)
      }
      if (longSleeve) {
        // bunching stacked above the cuff
        const w = arm * S(0.72, 0.88, r.armT[i])
        m += w * 0.9
        h += amp.wrist * w * zig(ringCoord[i], 0.26, r.armAng[i], 4) * (0.7 + 0.6 * nz2)
      }
      if (isTop) {
        // under the arm: the sleeve gathers where it meets the body
        const w =
          arm *
          Math.exp(-(((r.armT[i] - 0.08) / 0.08) ** 2)) *
          S(0.2, -0.9, Math.cos(r.armAng[i] - Math.PI * 0.62))
        m += w * 0.5
        h += amp.armpit * w * zig(ringCoord[i], 0.24, r.armAng[i], 2) * 0.8
        // drag folds fanning from the armpit, down and in across chest + back
        const u = apX - Math.abs(x)
        const v = apY - y
        const d = Math.hypot(u, v)
        const th = Math.atan2(v, u)
        const face = S(0.25, 0.6, Math.abs(z - r.zMid[i]) / (Math.abs(x) + 0.3))
        const fan = S(0.1, 0.35, th) * (1 - S(1.25, 1.5, th))
        // (never over the bust: the fan's crests running up onto the apex
        // read as a nipple poking through every top)
        const wd =
          torso *
          face *
          fan *
          S(0.1, 0.4, d) *
          (1 - S(0.8, 1.9, d + 0.4 * nz)) *
          bustClear(x, y, z - r.zMid[i])
        h += amp.armpit * wd * foldRidge(th / 0.21 + 0.5 * nz2 + 0.15 * d) * (0.5 + 0.7 * nz)
        // blousing: soft rolls just above the hem
        if (amp.blouse && Number.isFinite(hemY)) {
          const wb = torso * Math.exp(-(((y - hemY - 0.42) / 0.3) ** 2))
          m += wb * 0.6
          h += amp.blouse * wb * foldRidge(y / 0.32 + 0.35 * tri(r.torsoAng[i] * 1.6) + nz)
        }
      }
      if (kneeCovered) {
        const k = Math.exp(-(((r.legT[i] - 0.5) / 0.09) ** 2))
        const back = 0.4 + 0.6 * S(0.2, -0.8, Math.cos(r.legAng[i]))
        m += leg * k * back
        h += amp.knee * leg * k * back * zig(ringCoord[i], 0.34, r.legAng[i], 3) * (0.6 + 0.8 * nz2)
      }
      if (isBottom) {
        if (longLeg) {
          // the break: stacked rings over the shoe, deeper at the front
          const w =
            leg * S(0.8, 0.95, r.legT[i]) * (0.55 + 0.45 * S(-0.3, 0.8, Math.cos(r.legAng[i])))
          m += w
          h += amp.ankle * w * zig(ringCoord[i], 0.34, r.legAng[i], 2) * (0.7 + 0.6 * nz2)
        }
        // drag folds fanning from the crotch down the inner thigh + to the hip
        const u = Math.abs(x) - crX
        const v = crY - y
        const d = Math.hypot(u, v)
        const th = Math.atan2(v, u)
        const fan = S(-0.2, 0.15, th) * (1 - S(1.2, 1.5, th))
        const face = S(0.2, 0.55, Math.abs(z - r.zMid[i]) / (Math.abs(x) + 0.4))
        const wd = face * fan * S(0.08, 0.3, d) * (1 - S(0.7, 1.7, d + 0.4 * nz))
        m += wd * 0.4
        h += amp.crotch * wd * foldRidge(th / 0.2 + 0.5 * nz2) * (0.5 + 0.7 * nz)
      }
      ringMask[i] = Math.min(1, m)
      foldBake[i] = h
    }
    // denim wear: faded thighs, knees and seat (jeans only)
    const wear = new Float32Array(n)
    if (spec.id === 'jeans') {
      for (let i = 0; i < n; i++) {
        const leg = Math.min(1, r.g.leg[i])
        const front = Math.cos(r.legAng[i])
        const t = r.legT[i]
        const thigh = S(0.04, 0.14, t) * (1 - S(0.3, 0.44, t)) * S(0.1, 0.9, front) * 0.32
        const knee = Math.exp(-(((t - 0.5) / 0.07) ** 2)) * S(-0.1, 0.8, front) * 0.28
        const z = r.P[i * 3 + 2] - r.zMid[i]
        const seat =
          (1 - leg) *
          S(-0.2, -0.8, z) *
          Math.exp(-(((r.P[i * 3 + 1] - r.L.hipY - 0.2) / 0.4) ** 2)) *
          0.22
        const nz = 0.75 + 0.5 * noise3(r.P[i * 3] * 2.1, r.P[i * 3 + 1] * 0.9, r.P[i * 3 + 2] * 2.1)
        wear[i] = Math.min(1, (leg * (thigh + knee) + seat) * nz)
      }
    }
    // per cut vertex
    const nk = cut.a.length
    const refPos = cutAttribute(cut, r.P, 3)
    const skinIndex = new Uint16Array(nk * 4)
    const skinWeight = new Float32Array(nk * 4)
    const acc = new Map<number, number>()
    for (let k = 0; k < nk; k++) {
      acc.clear()
      const t = cut.t[k]
      for (const [v, w] of [
        [cut.a[k], 1 - t],
        [cut.b[k], t]
      ]) {
        if (w <= 0) continue
        // a sleeve from the elbow down rides the arm's own weights: the
        // diffused cloth weights let the upper arm drag the forearm sleeve,
        // and straightening the rest pose's bent elbow (every pose but the
        // A-pose does) ballooned it into a lantern
        const ka = isTop
          ? 0.85 * S(0.3, 0.7, r.g.arm[v] + r.g.hand[v]) * S(0.25, 0.45, r.armT[v])
          : 0
        for (let j = 0; j < 4; j++) {
          const sw = r.clothSkinWeight[v * 4 + j] * (1 - ka)
          if (sw) {
            const b = r.clothSkinIndex[v * 4 + j]
            acc.set(b, (acc.get(b) || 0) + sw * w)
          }
          const bw = ka ? part.fineSkinWeight[v * 4 + j] * ka : 0
          if (bw) {
            const b = part.fineSkinIndex[v * 4 + j]
            acc.set(b, (acc.get(b) || 0) + bw * w)
          }
        }
      }
      const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4)
      const tot = top.reduce((s, [, w]) => s + w, 0) || 1
      top.forEach(([b, w], j) => {
        skinIndex[k * 4 + j] = b
        skinWeight[k * 4 + j] = w / tot
      })
    }
    const ed = cutAttribute(
      cut,
      edgeDist.map((d) => Math.min(15, d)),
      1
    )
    const sdd = cutAttribute(
      cut,
      seamDist.map((d) => Math.max(-15, Math.min(15, d))),
      1
    )
    const clothXYZ = new Float32Array(nk * 3)
    const kinds = new Float32Array(nk * 2)
    const fold = new Float32Array(nk * 4)
    for (let k = 0; k < nk; k++) {
      const a = cut.a[k]
      const b = cut.b[k]
      const t = cut.t[k]
      const near = t < 0.5 ? a : b
      const x = refPos[k * 3]
      const y = refPos[k * 3 + 1]
      const z = refPos[k * 3 + 2]
      // stitch coordinate: round the body near edges, along the seam near seams
      const edgeAlong = hangCoord[a] * (1 - t) + hangCoord[b] * t
      const seamAlong = y + Math.abs(x) + 0.37 * z
      const useEdge = ed[k] <= Math.abs(sdd[k])
      clothXYZ[k * 3] = Math.min(15, Math.max(0, ed[k]))
      clothXYZ[k * 3 + 1] = sdd[k]
      clothXYZ[k * 3 + 2] = useEdge ? edgeAlong : seamAlong
      kinds[k * 2] = edgeKind[near]
      kinds[k * 2 + 1] = seamKind[near]
      fold[k * 4] = ringCoord[a] * (1 - t) + ringCoord[b] * t
      fold[k * 4 + 1] = ringMask[a] * (1 - t) + ringMask[b] * t
      fold[k * 4 + 2] = hangCoord[a] * (1 - t) + hangCoord[b] * t
      fold[k * 4 + 3] = wear[a] * (1 - t) + wear[b] * t
    }
    const prep: Prepared = {
      spec,
      cover,
      cut,
      loops,
      edgeDist,
      edgeKind,
      seamDist,
      seamKind,
      ref: refPos,
      skinIndex,
      skinWeight,
      clothXYZ,
      kinds,
      fold,
      ringCoord,
      ringMask,
      hangCoord,
      foldBake
    }
    this.prepared.set(spec.id, prep)
    return prep
  }

  /** A fine vertex on the top of the left arm at armT ≈ t. */
  private armProbe(r: RefSpace, t: number) {
    let best = 0
    let bd = Infinity
    for (let i = 0; i < r.n; i++) {
      if (r.g.arm[i] < 0.6 || r.P[i * 3] <= 0) continue
      const d = Math.abs(r.armT[i] - t) + Math.abs(Math.sin(r.armAng[i])) * 0.02
      if (d < bd) {
        bd = d
        best = i
      }
    }
    return best
  }

  /** A fine vertex on the front of the left leg at legT ≈ t. */
  private legProbe(r: RefSpace, t: number) {
    let best = 0
    let bd = Infinity
    for (let i = 0; i < r.n; i++) {
      if (r.g.leg[i] < 0.6 || r.P[i * 3] <= 0) continue
      const d = Math.abs(r.legT[i] - t) + Math.abs(r.legAng[i]) * 0.02
      if (d < bd) {
        bd = d
        best = i
      }
    }
    return best
  }

  /** A fine vertex on the left wrist (to test sleeve length). */
  private wristProbe(r: RefSpace) {
    let best = 0
    let bd = Infinity
    const w = r.L.wristL
    for (let i = 0; i < r.n; i++) {
      const d = (r.P[i * 3] - w.x) ** 2 + (r.P[i * 3 + 1] - w.y) ** 2 + (r.P[i * 3 + 2] - w.z) ** 2
      if (d < bd && r.g.arm[i] > 0.5) {
        bd = d
        best = i
      }
    }
    // a little up the forearm from the wrist joint
    let i2 = best
    bd = Infinity
    for (let i = 0; i < r.n; i++) {
      if (r.g.arm[i] < 0.5) continue
      const d = Math.abs(r.armT[i] - 0.9) + Math.abs(r.armAng[i]) * 0.01
      if (d < bd) {
        bd = d
        i2 = i
      }
    }
    return i2
  }

  // ── Shell build (morphed shape) ─────────────────────────────────────────
  private buildShell(
    part: SurfacePart,
    spec: ShellSpec,
    slot: string,
    offsets: Float32Array,
    covered: Float32Array
  ): Layer {
    const r = this.refSpace(part)
    const prep = this.prepare(part, spec)
    const n = r.n
    // the skin the cloth is laid on: tops (+ the bra) lie on the SMOOTHED
    // torso — fabric spans nipples, collarbone ridges and rib dips instead of
    // printing them (smoothBase); offsets stay measured on the real skin
    const P0 = part.finePos
    const N0 = part.fineNrm
    // (not armour: rigid plates keep the drape's hard hull — the bust cap and
    // the push smoothing ballooned them)
    const sb =
      (spec.colorKey === 'top' ||
        spec.colorKey === 'inner' ||
        spec.colorKey === 'band' ||
        spec.id === 'bra') &&
      spec.fabric !== 'metal'
        ? this.smoothBase(part, r)
        : null
    const P = sb ? sb.P : P0
    const N = sb ? sb.N : N0
    const cover = prep.cover
    // covered vertices plus an apron past the hems: the cut edge then sees
    // neighbours treated like itself (no pull back onto the skin)
    const active = new Uint8Array(n)
    for (let i = 0; i < n; i++) if (cover[i] > 0.5 || prep.edgeDist[i] < 0.35) active[i] = 1
    // 1. skin + thickness, outside whatever is beneath
    const minOff = new Float32Array(n)
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      let off = spec.thickness
      // (b = how far the real skin stands out of the smoothed one here)
      const b = sb ? sb.b[i] : 0
      if (covered[i]) off = Math.max(off, offsets[i] + b + spec.thickness * 0.8 + 0.008)
      // never closer than ~1 mm to the real skin (a nipple stays under it)
      if (sb) off = Math.max(off, b + 0.012)
      minOff[i] = off
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[i * 3 + k] + N[i * 3 + k] * off
    }
    // a moulded cup spans the nipple: the clearance it needs spreads into a
    // smooth dome over the cup (soft dilation: never below what a vertex
    // needs) instead of printing a point through the fabric
    if (spec.id === 'bra' && sb) {
      let a = Float32Array.from(minOff)
      let t = new Float32Array(n)
      for (let it = 0; it < 12; it++) {
        for (let i = 0; i < n; i++) {
          const l = r.nbs[i]
          if (!active[i] || !l.length) {
            t[i] = a[i]
            continue
          }
          let s = 0
          for (let j = 0; j < l.length; j++) s += a[l[j]]
          t[i] = Math.max(minOff[i], 0.5 * a[i] + (0.5 * s) / l.length, a[i] * 0.985)
        }
        const sw = a
        a = t
        t = sw
      }
      for (let i = 0; i < n; i++) {
        if (a[i] === minOff[i]) continue
        minOff[i] = a[i]
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[i * 3 + k] + N[i * 3 + k] * a[i]
      }
    }
    // 2. drape per tube
    const disp = new Float32Array(n * 3)
    const slack = new Float32Array(n)
    const J = (name: string) => this.body.boneHead(name, new THREE.Vector3())
    const cuffW = spec.cuff || 0
    // a dropped shoulder: the body's box carries on over the upper arm
    const drop = spec.drop || 0
    const dropW = (i: number) =>
      drop ? Math.max(0, r.g.arm[i] - r.farm[i]) * (1 - S(drop * 0.35, drop, r.armT[i])) : 0
    const rib = (i: number) =>
      spec.rib
        ? S(0.05, 0.35, prep.edgeDist[i])
        : prep.edgeKind[i] === EDGE.waist
          ? S(0.1, 0.5, prep.edgeDist[i])
          : cuffW && prep.edgeKind[i] === EDGE.cuff
            ? S(cuffW * 0.9, cuffW + 0.45, prep.edgeDist[i])
            : 1
    // a cuff band stands a little off the wrist; a placket strip is two
    // layers proud of the shirt front
    if (cuffW || spec.placket) {
      for (let i = 0; i < n; i++) {
        let add = 0
        if (cuffW && prep.edgeKind[i] === EDGE.cuff)
          add += 0.05 * (1 - S(cuffW, cuffW + 0.08, prep.edgeDist[i]))
        if (spec.placket && r.P[i * 3 + 2] > r.zMid[i] + 0.3)
          add += spec.placket * (1 - S(0.15, 0.19, Math.abs(r.P[i * 3])))
        if (!add) continue
        minOff[i] += add
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += N[i * 3 + k] * add
      }
    }
    if (spec.torso) {
      let top = -Infinity
      let zc = 0
      let m = 0
      for (let i = 0; i < n; i++) {
        if (!active[i] || r.g.torso[i] < 0.5) continue
        top = Math.max(top, P[i * 3 + 1])
        zc += P[i * 3 + 2]
        m++
      }
      zc /= m || 1
      const w = new Float32Array(n)
      const seed = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        // (a long top hangs on over the hips: the thigh tops it covers ride
        // the body's envelope too, or its hem tucks back in under the seat)
        const legW = spec.colorKey === 'top' || spec.colorKey === 'inner' ? r.g.leg[i] : 0
        w[i] = (Math.max(0, r.g.torso[i] + r.g.neck[i] * 0.5) + dropW(i) + legW) * rib(i)
        seed[i] = r.P[i * 3 + 1] < r.L.armpitY + 0.1 || Math.abs(r.P[i * 3]) < 0.85 ? 1 : 0
      }
      const tube: Tube = { origin: [0, top + 0.1, zc], axis: [0, -1, 0], ref: [0, 0, 1] }
      // ease sits in the body, not on the shoulder line: a shirt hangs from
      // the shoulder points (ease on them read as football pads)
      const easeMap = new Float32Array(n)
      for (let i = 0; i < n; i++)
        easeMap[i] =
          0.2 +
          0.4 * S(r.L.shoulderL.y + 0.15, r.L.armpitY - 0.45, r.P[i * 3 + 1]) +
          0.4 * S(r.L.chestY, r.L.waistY, r.P[i * 3 + 1])
      drapeTube(
        pos,
        w,
        tube,
        {
          ...this.drapeOpts(spec.torso),
          seed,
          bins: 72,
          easeMap,
          roundAt: sb ? bustCap(r, P, tube) : undefined
        },
        disp,
        slack
      )
    }
    for (const sx of [1, -1]) {
      const sfx = sx > 0 ? '.L' : '.R'
      if (spec.legs) {
        const hip = J('upperleg01' + sfx)
        const ank = J('foot' + sfx)
        const axis = unit([ank.x - hip.x, ank.y - hip.y, ank.z - hip.z])
        const w = new Float32Array(n)
        for (let i = 0; i < n; i++) {
          if (!active[i] || r.P[i * 3] * sx <= 0) continue
          // (+ the foot share: the hem round the heel would snap back to the skin)
          w[i] = Math.min(1, r.g.leg[i] + r.g.foot[i]) * rib(i)
        }
        const tube: Tube = { origin: [hip.x, hip.y, hip.z], axis, ref: perpRef(axis, [0, 0, 1]) }
        drapeTube(pos, w, tube, this.drapeOpts(spec.legs), disp, slack)
      }
      if (spec.arms) {
        // upper arm and forearm are separate tubes: the rest pose bends the
        // elbow, and one straight axis would flare the sleeve into a bell
        const sh = J('upperarm01' + sfx)
        const el = J('lowerarm01' + sfx)
        const wr = J('wrist' + sfx)
        for (const fore of [false, true]) {
          const a0 = fore ? el : sh
          const a1 = fore ? wr : el
          const axis = unit([a1.x - a0.x, a1.y - a0.y, a1.z - a0.z])
          const w = new Float32Array(n)
          for (let i = 0; i < n; i++) {
            if (!active[i] || r.P[i * 3] * sx <= 0) continue
            const f = Math.min(r.farm[i], r.g.arm[i])
            w[i] = (fore ? f : r.g.arm[i] - f - dropW(i)) * rib(i)
          }
          const tube: Tube = { origin: [a0.x, a0.y, a0.z], axis, ref: perpRef(axis, [0, 0, 1]) }
          const opts: ReturnType<Wardrobe['drapeOpts']> & { easeMap?: Float32Array } =
            this.drapeOpts(spec.arms)
          // a sleeve is set in close over the shoulder cap; below it the room
          // is about even down the arm, a little less toward the cuff (room
          // that collected at the cuff made every long sleeve a lantern)
          const em = new Float32Array(n)
          for (let i = 0; i < n; i++)
            em[i] = sb
              ? (0.3 + 0.35 * S(0.05, 0.3, r.armT[i])) * (1 - 0.3 * S(0.6, 0.95, r.armT[i]))
              : 0.3 + 0.7 * S(0.12, 0.85, r.armT[i])
          opts.easeMap = em
          // the forearm hangs from the elbow: a little less slack
          if (fore) opts.maxSlack *= 0.75
          // a set-in sleeve TAPERS with the arm (bicep → cuff): carried down
          // at the spec's gentle slope, the elbow's girth stood off the
          // forearm and the cuff gathered it into a lantern ("marshmallow")
          // — and spans the elbow's hollow between bicep and forearm (`rise`
          // carries the forearm's girth up to it) instead of dipping into it
          // — and the rest pose's BENT elbow seeds neither tube: draped round
          // its corner, the sleeve kept that volume as a heel behind the elbow
          // once a pose straightened the arm (the shell is skinned, not
          // re-draped); bicep and forearm span the joint between them
          let seedArm: Float32Array | undefined
          if (sb && !WIDE_SLEEVES[spec.id]) {
            opts.slope = fore ? Math.max(opts.slope, 0.45) : Math.min(opts.slope, 0.14)
            opts.maxSlack = Math.min(opts.maxSlack, fore ? 0.16 : 0.24)
            seedArm = new Float32Array(n)
            for (let i = 0; i < n; i++)
              seedArm[i] = (fore ? r.armT[i] > 0.62 : r.armT[i] < 0.44) ? 1 : 0
          }
          drapeTube(
            pos,
            w,
            tube,
            seedArm ? { ...opts, rise: fore ? 0.03 : 0.15, seed: seedArm } : opts,
            disp,
            slack
          )
        }
      }
    }
    // the drape's push, smoothed over the surface: the envelope grid is 1 cm
    // rows, and on a slope (the bust, the shoulder blades, the deltoid) each
    // row's max stood a few mm proud of the next — contour-line terraces and
    // lumps down the sleeves (tops only; bottoms keep their own drape)
    if (sb) {
      const tmpD = new Float32Array(n * 3)
      const slk = new Float32Array(n)
      for (let it = 0; it < 12; it++) {
        tmpD.set(disp)
        slk.set(slack)
        for (let i = 0; i < n; i++) {
          if (!active[i]) continue
          const l = r.nbs[i]
          let x = 0
          let y = 0
          let z = 0
          let s = 0
          let c = 0
          for (let j = 0; j < l.length; j++) {
            const u = l[j]
            if (!active[u]) continue
            x += tmpD[u * 3]
            y += tmpD[u * 3 + 1]
            z += tmpD[u * 3 + 2]
            s += slk[u]
            c++
          }
          if (!c) continue
          let dx = tmpD[i * 3] * 0.5 + (x / c) * 0.5
          let dy = tmpD[i * 3 + 1] * 0.5 + (y / c) * 0.5
          let dz = tmpD[i * 3 + 2] * 0.5 + (z / c) * 0.5
          // (never shorter than its own push: a plain blur pulled the bridges
          // over the cleavage and the gluteal cleft back into the hollows)
          const own = Math.hypot(tmpD[i * 3], tmpD[i * 3 + 1], tmpD[i * 3 + 2])
          const now = Math.hypot(dx, dy, dz)
          if (now < own && now > 1e-9) {
            dx *= own / now
            dy *= own / now
            dz *= own / now
          }
          disp[i * 3] = dx
          disp[i * 3 + 1] = dy
          disp[i * 3 + 2] = dz
          slack[i] = Math.max(slk[i], slk[i] * 0.5 + (s / c) * 0.5)
        }
      }
    }
    for (let i = 0; i < n * 3; i++) pos[i] += disp[i]
    // shirt tails hang straight off the seat: one hull over both buttocks
    // bridges the cleft (the torso drape wrapped each cheek and drew the
    // cleft as a crease) and below their fullest point the cloth falls
    // instead of tucking back under each cheek
    if (SEAT_HANG.has(spec.id)) {
      let zc = 0
      let m = 0
      for (let i = 0; i < n; i++) {
        if (!active[i] || r.g.torso[i] < 0.5) continue
        zc += P[i * 3 + 2]
        m++
      }
      zc /= m || 1
      const w = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        const yr = r.P[i * 3 + 1]
        const band = 1 - S(r.L.waistY - 0.2, r.L.waistY + 0.25, yr)
        const dz = pos[i * 3 + 2] - zc
        const back = S(0.25, 0.6, -dz / (Math.hypot(pos[i * 3], dz) + 1e-6))
        const limb = 1 - S(0.3, 0.6, r.g.arm[i] + r.g.hand[i])
        // (a whisper of weight all round: the slice's hull needs samples
        // round the axis, or it can't form and nothing is bridged)
        w[i] = band * Math.max(0.002, back) * limb
      }
      const hip = J('upperleg01.L')
      const tube: Tube = { origin: [0, hip.y + 1.4, zc], axis: [0, -1, 0], ref: [0, 0, 1] }
      const d3 = new Float32Array(n * 3)
      drapeTube(
        pos,
        w,
        tube,
        { slope: 0.08, hull: 1, maxSlack: 0.4, bins: 72, binT: 0.08 },
        d3,
        slack
      )
      for (let i = 0; i < n * 3; i++) pos[i] += d3[i]
    }
    // the two legs never cross the midline
    if (spec.legs) {
      for (let i = 0; i < n; i++) {
        if (!active[i] || r.g.leg[i] < 0.3) continue
        const sx = r.P[i * 3] >= 0 ? 1 : -1
        if (pos[i * 3] * sx < 0.02) pos[i * 3] = 0.02 * sx
      }
    }
    // the crotch: one hull over the seat and both thighs bridges the gap
    // between the legs front and back, so the crotch seam hangs below the body
    if (spec.colorKey === 'bottom' && spec.legs) {
      let zc = 0
      let m = 0
      for (let i = 0; i < n; i++) {
        if (!active[i] || r.g.torso[i] < 0.5) continue
        zc += P[i * 3 + 2]
        m++
      }
      zc /= m || 1
      const w = new Float32Array(n)
      const cy = r.L.crotchY
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        const yr = r.P[i * 3 + 1]
        const band = S(cy - 0.75, cy - 0.15, yr) * (1 - S(r.L.hipY + 0.2, r.L.hipY + 0.7, yr))
        const near = 1 - S(0.8, 1.3, Math.abs(r.P[i * 3]))
        const dz = pos[i * 3 + 2] - zc
        const fb = S(0.45, 0.75, Math.abs(dz) / (Math.hypot(pos[i * 3], dz) + 1e-6))
        w[i] = band * near * fb
      }
      const hip = J('upperleg01.L')
      const tube: Tube = { origin: [0, hip.y + 0.7, zc], axis: [0, -1, 0], ref: [0, 0, 1] }
      const d2 = new Float32Array(n * 3)
      drapeTube(
        pos,
        w,
        tube,
        { slope: 0.3, hull: 1, maxSlack: 0.32, bins: 72, binT: 0.08 },
        d2,
        slack
      )
      for (let i = 0; i < n * 3; i++) pos[i] += d2[i]
    }
    // trouser hems rest on the shoes
    if (this.shoes && spec.colorKey === 'bottom') {
      for (let i = 0; i < n; i++) {
        if (!active[i] || r.legT[i] < 0.75) continue
        for (const b of this.shoes.builds) pushOutOfLast(b, pos, i * 3, 0.04)
      }
      // ... and the leg above eases out to the hem in a gentle cone (pushed
      // out on its own, the hem ring stood off a narrow ankle as a bag)
      if (spec.legs) {
        for (const sx of [1, -1]) {
          const sfx = sx > 0 ? '.L' : '.R'
          const hip = J('upperleg01' + sfx)
          const ank = J('foot' + sfx)
          // (up the leg: the hanging envelope then runs from the hem upward)
          const axis = unit([hip.x - ank.x, hip.y - ank.y, hip.z - ank.z])
          const w = new Float32Array(n)
          for (let i = 0; i < n; i++) {
            if (!active[i] || r.P[i * 3] * sx <= 0) continue
            w[i] = Math.min(1, r.g.leg[i] + r.g.foot[i]) * S(0.35, 0.6, r.legT[i])
          }
          const d4 = new Float32Array(n * 3)
          drapeTube(
            pos,
            w,
            { origin: [ank.x, ank.y, ank.z], axis, ref: perpRef(axis, [0, 0, 1]) },
            { slope: 0.09, hull: 0, maxSlack: 0.6, bins: 64, binT: 0.08 },
            d4
          )
          for (let i = 0; i < n * 3; i++) pos[i] += d4[i]
        }
      }
    }
    // 3. constrained relaxation: smooth, never inside skin + offset
    const tmp = new Float32Array(n * 3)
    const relax = (iters: number, wt: Float32Array | null) => {
      const list: number[] = []
      for (let i = 0; i < n; i++) if (active[i] && (!wt || wt[i] > 0)) list.push(i)
      for (let it = 0; it < iters; it++) {
        tmp.set(pos)
        for (const i of list) {
          const kw = wt ? wt[i] : 0.5
          const l = r.nbs[i]
          let sx = 0
          let sy = 0
          let sz = 0
          for (let j = 0; j < l.length; j++) {
            const v = l[j] * 3
            sx += tmp[v]
            sy += tmp[v + 1]
            sz += tmp[v + 2]
          }
          const k = 1 / l.length
          pos[i * 3] = tmp[i * 3] * (1 - kw) + sx * k * kw
          pos[i * 3 + 1] = tmp[i * 3 + 1] * (1 - kw) + sy * k * kw
          pos[i * 3 + 2] = tmp[i * 3 + 2] * (1 - kw) + sz * k * kw
          const dx = pos[i * 3] - P[i * 3]
          const dy = pos[i * 3 + 1] - P[i * 3 + 1]
          const dz = pos[i * 3 + 2] - P[i * 3 + 2]
          const along = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2]
          if (along < minOff[i]) {
            const push = minOff[i] - along
            pos[i * 3] += N[i * 3] * push
            pos[i * 3 + 1] += N[i * 3 + 1] * push
            pos[i * 3 + 2] += N[i * 3 + 2] * push
          }
        }
      }
    }
    // the seat: cloth bridged over the gluteal cleft lands its cleft
    // vertices all on the chord, their triangles collapsed and flipped — a
    // crease down the centre back and a knot ("tab") in the hem; an extra
    // Laplacian pass there spreads them back out along the bridge
    if (spec.colorKey === 'top' || spec.colorKey === 'inner') {
      const sw = new Float32Array(n)
      let any = false
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        const yr = r.P[i * 3 + 1]
        const zr = r.P[i * 3 + 2] - r.zMid[i]
        sw[i] =
          0.6 *
          (1 - S(0.12, 0.4, Math.abs(r.P[i * 3]))) *
          S(0.05, -0.2, zr) *
          S(r.L.crotchY - 0.4, r.L.crotchY, yr) *
          (1 - S(r.L.hipY + 0.6, r.L.hipY + 1.0, yr))
        if (sw[i] > 0) any = true
      }
      if (any) relax(10, sw)
    }
    relax(4, null)
    // the crotch: cloth spans it like a soap film instead of following the V
    if (spec.colorKey === 'bottom' || spec.id === 'briefs') {
      const cm = new Float32Array(n)
      const cy = r.L.crotchY + 0.2
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        const x = r.P[i * 3]
        const y = r.P[i * 3 + 1]
        const w = 0.85 * Math.exp(-((x / 0.75) ** 2)) * Math.exp(-(((y - cy) / 0.65) ** 2))
        cm[i] = w > 0.02 ? w : 0
      }
      relax(spec.id === 'leggings' || spec.id === 'briefs' ? 10 : 110, cm)
    }
    if (spec.id === 'socks' || spec.id === 'ankle-socks') {
      // the knit spans the toes: a hull per slice across the forefoot (the
      // toes are separate tubes on the mesh, so smoothing alone can't join them)
      for (const sx of [1, -1]) {
        const sfx = sx > 0 ? '.L' : '.R'
        // axis from mid-heel height through the toe joints (inside every slice)
        const ank = J('foot' + sfx)
        const toe = J('toe3-1' + sfx)
        const heel = new THREE.Vector3(ank.x, this.body.ground + 0.32, ank.z)
        // aim low through the toes: the axis must stay inside the toe slices
        const tip = new THREE.Vector3(toe.x, this.body.ground + 0.1, toe.z)
        const axis = unit([tip.x - heel.x, tip.y - heel.y, tip.z - heel.z])
        const w = new Float32Array(n)
        for (let i = 0; i < n; i++) {
          if (!active[i] || r.P[i * 3] * sx <= 0) continue
          w[i] = r.g.foot[i] * S(0.4, 0.9, r.P[i * 3 + 2])
        }
        const d3 = new Float32Array(n * 3)
        drapeTube(
          pos,
          w,
          { origin: [heel.x, heel.y, heel.z], axis, ref: perpRef(axis, [0, 1, 0]) },
          { slope: 4, hull: 1, maxSlack: 0.25, bins: 64, binT: 0.04 },
          d3
        )
        for (let i = 0; i < n * 3; i++) pos[i] += d3[i]
      }
      const tm = new Float32Array(n)
      for (let i = 0; i < n; i++)
        if (active[i]) tm[i] = 0.8 * r.g.foot[i] * S(0.7, 1.1, r.P[i * 3 + 2])
      relax(30, tm)
    }
    // 4. folds along the shell normal: the baked families (prepare) + drop
    // folds wherever the cloth hangs off the body (slack)
    const SN = quadNormals(r.quads, pos, new Float32Array(n * 3))
    const diffuse = (A: Float32Array, passes: number) => {
      const tmpN = new Float32Array(n * 3)
      for (let it = 0; it < passes; it++) {
        tmpN.set(A)
        for (let i = 0; i < n; i++) {
          if (!active[i]) continue
          const l = r.nbs[i]
          let x = tmpN[i * 3] * 2
          let y = tmpN[i * 3 + 1] * 2
          let z = tmpN[i * 3 + 2] * 2
          for (let j = 0; j < l.length; j++) {
            x += tmpN[l[j] * 3]
            y += tmpN[l[j] * 3 + 1]
            z += tmpN[l[j] * 3 + 2]
          }
          const k = 1 / (Math.hypot(x, y, z) || 1)
          A[i * 3] = x * k
          A[i * 3 + 1] = y * k
          A[i * 3 + 2] = z * k
        }
      }
      return A
    }
    // shading normals: the drape's normals diffused a few rings (vertex-scale
    // drape / constraint noise must not show as facets on light cloth); the
    // folds' own normal change is added back on top at full resolution
    const FN = diffuse(SN.slice(), 4)
    const hangAmp = spec.fold?.hang ?? FOLD0.hang
    if (spec.folds > 0) {
      const H = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        const rx = r.P[i * 3]
        const ry = r.P[i * 3 + 1]
        const rz = r.P[i * 3 + 2]
        const sl = Math.min(1, slack[i] / 0.25)
        // drop folds: long, vertically coherent (their phase wanders slowly
        // down the body), starting below the shoulders / chest where the
        // cloth leaves the body and hangs
        const torsoW = Math.max(0, 1 - r.g.arm[i] - r.g.leg[i])
        const fade =
          (1 - torsoW * (1 - S(r.L.chestY + 0.6, r.L.chestY - 0.4, ry))) *
          (sb ? 1 - torsoW * (1 - bustClear(rx, ry, rz - r.zMid[i])) : 1)
        const hang =
          sl *
          fade *
          foldRidge(prep.hangCoord[i] / 0.6 + 0.45 * noise3(rx * 0.5, ry * 0.28 + 3, rz * 0.5)) *
          (0.65 + 0.5 * noise3(rx * 0.8 + 2, ry * 0.3, rz * 0.8))
        // no folds right at a hem (the hem band is stiff)
        const calm = S(0.04, 0.25, prep.edgeDist[i])
        H[i] = spec.folds * (prep.foldBake[i] + hang * hangAmp) * calm
      }
      // (one light pass: the folds stay round-crested, not vertex-jagged)
      const H2 = H.slice()
      for (let i = 0; i < n; i++) {
        if (!active[i]) continue
        const l = r.nbs[i]
        let s = 0
        for (let j = 0; j < l.length; j++) s += H[l[j]]
        H2[i] = H[i] * 0.5 + (s / l.length) * 0.5
      }
      for (let i = 0; i < n; i++) {
        const h = H2[i]
        if (!h) continue
        pos[i * 3] += SN[i * 3] * h
        pos[i * 3 + 1] += SN[i * 3 + 1] * h
        pos[i * 3 + 2] += SN[i * 3 + 2] * h
        // a crease never sinks into the skin (or the layer beneath)
        const along =
          (pos[i * 3] - P[i * 3]) * N[i * 3] +
          (pos[i * 3 + 1] - P[i * 3 + 1]) * N[i * 3 + 1] +
          (pos[i * 3 + 2] - P[i * 3 + 2]) * N[i * 3 + 2]
        const floor = Math.max(minOff[i] * 0.75, sb ? sb.b[i] + 0.008 : 0)
        if (along < floor) {
          const push = floor - along
          for (let k = 0; k < 3; k++) pos[i * 3 + k] += N[i * 3 + k] * push
        }
      }
      const FN1 = diffuse(quadNormals(r.quads, pos, new Float32Array(n * 3)), 1)
      const SN1 = diffuse(SN.slice(), 1)
      for (let i = 0; i < n; i++) {
        if (!active[i] || !H2[i]) continue
        let x = FN[i * 3] + FN1[i * 3] - SN1[i * 3]
        let y = FN[i * 3 + 1] + FN1[i * 3 + 1] - SN1[i * 3 + 1]
        let z = FN[i * 3 + 2] + FN1[i * 3 + 2] - SN1[i * 3 + 2]
        const k = 1 / (Math.hypot(x, y, z) || 1)
        x *= k
        y *= k
        z *= k
        FN[i * 3] = x
        FN[i * 3 + 1] = y
        FN[i * 3 + 2] = z
      }
    }
    // offsets for the layers above (on the real skin)
    const fineOffset = new Float32Array(n)
    const fineCover = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      if (cover[i] <= 0.5) continue
      const along =
        (pos[i * 3] - P0[i * 3]) * N0[i * 3] +
        (pos[i * 3 + 1] - P0[i * 3 + 1]) * N0[i * 3 + 1] +
        (pos[i * 3 + 2] - P0[i * 3 + 2]) * N0[i * 3 + 2]
      fineOffset[i] = along
      fineCover[i] = 1
      offsets[i] = Math.max(offsets[i], along)
      covered[i] = 1
    }
    // 5. cut vertices + rolled rim
    const cut = prep.cut
    const nk = cut.a.length
    const cpos = cutAttribute(cut, pos, 3)
    const cslack = cutAttribute(cut, slack, 1)
    // shirts: a folded collar on the neckline instead of a rolled edge
    let neckLoop = -1
    // the collar leaf rides what it lies on: its skin blends from the
    // neckline's to the resting point's down the fall
    let collarSkin: {
      start: number
      rest: Int32Array
      m: number
      R: number
      /** A flat leaf's shell normal at each of its rows (6…). */
      pathN?: Float32Array | null
    } | null = null
    if (spec.collar) {
      let best = -Infinity
      prep.loops.forEach((lp, li) => {
        let ys = 0
        for (const v of lp) ys += prep.ref[v * 3 + 1]
        if (ys / lp.length > best) {
          best = ys / lp.length
          neckLoop = li
        }
      })
    }
    const rim = rollRim(
      cpos,
      cut.index,
      prep.loops.filter((_, li) => li !== neckLoop),
      spec.roll,
      3,
      spec.roll * 2.5
    )
    const extra = {
      pos: [rim.pos] as Float32Array[],
      src: Array.from(rim.src),
      edge: new Array(rim.src.length).fill(0) as number[],
      index: [rim.index] as Uint32Array[]
    }
    if (neckLoop >= 0 && spec.collar) {
      const lp = prep.loops[neckLoop]
      const co = this.collarOpts(
        spec.collar,
        lp,
        prep,
        cpos,
        cutAttribute(cut, FN, 3),
        spec.thickness,
        spec.id === 'oversized'
      )
      const col = collarStrip(cpos, cut.index, lp, co)
      const base0 = nk + extra.src.length
      collarSkin = {
        start: base0 - nk,
        rest: co.restOn,
        m: lp.length,
        R: col.rows,
        pathN: co.pathN
      }
      // collar triangles index [cut…, collar…]: shift the new ids past the rim
      const ci = Uint32Array.from(col.index, (id) => (id >= nk ? id + extra.src.length : id))
      extra.pos.push(col.pos)
      for (let k = 0; k < col.src.length; k++) {
        extra.src.push(col.src[k])
        extra.edge.push(col.edge[k])
      }
      extra.index.push(ci)
      void base0
    }
    const tot = nk + extra.src.length
    const fpos = new Float32Array(tot * 3)
    fpos.set(cpos)
    let off = nk * 3
    for (const a of extra.pos) {
      fpos.set(a, off)
      off += a.length
    }
    let ilen = cut.index.length
    for (const a of extra.index) ilen += a.length
    const index = new Uint32Array(ilen)
    index.set(cut.index)
    off = cut.index.length
    for (const a of extra.index) {
      index.set(a, off)
      off += a.length
    }
    const fref = new Float32Array(tot * 3)
    const fcloth = new Float32Array(tot * 4)
    const ffold = new Float32Array(tot * 4)
    const fsi = new Uint16Array(tot * 4)
    const fsw = new Float32Array(tot * 4)
    const fkind = new Float32Array(tot * 2)
    for (let k = 0; k < tot; k++) {
      const s = k < nk ? k : extra.src[k - nk]
      fkind[k * 2] = prep.kinds[s * 2]
      fkind[k * 2 + 1] = prep.kinds[s * 2 + 1]
      fref.set(prep.ref.subarray(s * 3, s * 3 + 3), k * 3)
      fsi.set(prep.skinIndex.subarray(s * 4, s * 4 + 4), k * 4)
      fsw.set(prep.skinWeight.subarray(s * 4, s * 4 + 4), k * 4)
      ffold.set(prep.fold.subarray(s * 4, s * 4 + 4), k * 4)
      fcloth[k * 4] = prep.clothXYZ[s * 3]
      fcloth[k * 4 + 1] = prep.clothXYZ[s * 3 + 1]
      fcloth[k * 4 + 2] = prep.clothXYZ[s * 3 + 2]
      fcloth[k * 4 + 3] = Math.min(1, cslack[s] / 0.3)
      // the roll sits at edge distance 0; the collar measures to its free edge
      if (k >= nk) {
        const e = extra.edge[k - nk]
        fcloth[k * 4] = e
        // every collar vertex is collar (its free edge included): an edge
        // row left at the neckline's kind interpolated 1 → 6 across the leaf
        // and drew hem bands, belt loops and lining-dark backs on it — the
        // "broken dark band" collars
        if (e > 0 || (collarSkin && k - nk >= collarSkin.start)) fkind[k * 2] = EDGE.shirtCollar
        if (collarSkin && k - nk >= collarSkin.start) {
          // (a collar / hood carries none of the neckline's seams, hang
          // folds or slack: copied per section they striped it lengthwise)
          fkind[k * 2 + 1] = 0
          ffold[k * 4 + 1] = 0
          fcloth[k * 4 + 3] = 0
          // (its weave runs along the profile too: a constant coordinate
          // down each section printed the knit as lengthwise streaks)
          ffold[k * 4] = e
        }
      }
    }
    if (collarSkin) {
      // the fall rows (6… of each loop vertex's collarStrip.rows)
      const R = collarSkin.R
      const BL = [0, 0, 0, 0.05, 0.1, 0.15]
      for (let r = 6; r < R; r++) BL.push(0.4 + (0.6 * (r - 6)) / Math.max(1, R - 7))
      for (let j = 0; j < collarSkin.m * R; j++) {
        const i = Math.floor(j / R)
        const t = BL[j % R]
        const tk = collarSkin.rest[i]
        if (!t || tk < 0) continue
        const k = nk + collarSkin.start + j
        blendSkin(fsi, fsw, k, prep.skinIndex, prep.skinWeight, tk, t)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    // smoothed shell normals on the cut surface; rims / collars keep their own
    const fnrm = triNormals(fpos, index, tot)
    const cn = cutAttribute(cut, FN, 3)
    for (let k = 0; k < nk; k++) {
      const x = cn[k * 3]
      const y = cn[k * 3 + 1]
      const z = cn[k * 3 + 2]
      const l = Math.hypot(x, y, z)
      if (l < 1e-6) continue
      fnrm[k * 3] = x / l
      fnrm[k * 3 + 1] = y / l
      fnrm[k * 3 + 2] = z / l
    }
    // a collar leaf / lapel lying on the cloth shades like the cloth beneath
    // it (its own triangle normals flipped about on the thin fold and read
    // as grey paper): the fall rows take the shell's normal at their rest.
    // (Not a hood: its bag is a puffed volume on the back, and only its own
    // normals show that — copied from the back it vanished into it.)
    if (collarSkin && spec.collar !== 'hood' && spec.collar !== 'shirt') {
      const R = collarSkin.R
      // (in the triangles' own orientation: the renderer flips a back face's
      // normal, so the side we see then faces out like the cloth). One vote
      // for the whole leaf — the strip's winding is consistent, and a
      // per-vertex sign flipped where the turnover meets the leaf (its own
      // normal ⟂ the cloth's), printing a dark wedge into it.
      let vote = 0
      for (let j = 0; j < collarSkin.m * R; j++) {
        const tk = collarSkin.rest[Math.floor(j / R)]
        if (tk < 0 || j % R < R - 2) continue
        const v = nk + collarSkin.start + j
        vote +=
          fnrm[v * 3] * cn[tk * 3] +
          fnrm[v * 3 + 1] * cn[tk * 3 + 1] +
          fnrm[v * 3 + 2] * cn[tk * 3 + 2]
      }
      const sgn = vote < 0 ? -1 : 1
      for (let j = 0; j < collarSkin.m * R; j++) {
        const tk = collarSkin.rest[Math.floor(j / R)]
        const row = j % R
        if (tk < 0 || row < 6) continue
        const v = nk + collarSkin.start + j
        // (a flat leaf: the cloth's normal under each row, not at its edge;
        // its curled free edge keeps its own, so the edge rounds into shade)
        const pn = collarSkin.pathN
        if (pn && row === R - 1) continue
        const q = (Math.floor(j / R) * (R - 6) + row - 6) * 3
        const x = pn ? pn[q] : cn[tk * 3]
        const y = pn ? pn[q + 1] : cn[tk * 3 + 1]
        const z = pn ? pn[q + 2] : cn[tk * 3 + 2]
        const l = (Math.hypot(x, y, z) || 1) * sgn
        fnrm[v * 3] = x / l
        fnrm[v * 3 + 1] = y / l
        fnrm[v * 3 + 2] = z / l
      }
    }
    // (a shirt collar keeps its own normals, smoothed along the neckline:
    // section-to-section wobble striped the leaf)
    if (collarSkin && (spec.collar === 'shirt' || spec.collar === 'hood')) {
      const M = collarSkin.m
      const R = collarSkin.R
      const c0 = nk + collarSkin.start
      for (let it = 0; it < (spec.collar === 'hood' ? 8 : 3); it++) {
        const prev = fnrm.slice(c0 * 3, (c0 + M * R) * 3)
        for (let i = 0; i < M; i++)
          for (let row = 0; row < R; row++) {
            const v = (c0 + i * R + row) * 3
            const a = (((i + M - 1) % M) * R + row) * 3
            const b = (((i + 1) % M) * R + row) * 3
            const o = (i * R + row) * 3
            const x = prev[a] + 2 * prev[o] + prev[b]
            const y = prev[a + 1] + 2 * prev[o + 1] + prev[b + 1]
            const z = prev[a + 2] + 2 * prev[o + 2] + prev[b + 2]
            const l = Math.hypot(x, y, z)
            if (l < 1e-6) continue
            fnrm[v] = x / l
            fnrm[v + 1] = y / l
            fnrm[v + 2] = z / l
          }
      }
    }
    g.setAttribute('normal', new THREE.BufferAttribute(fnrm, 3))
    g.setAttribute('aRef', new THREE.BufferAttribute(fref, 3))
    g.setAttribute('aCloth', new THREE.BufferAttribute(fcloth, 4))
    g.setAttribute('aFold', new THREE.BufferAttribute(ffold, 4))
    g.setAttribute('aKind', new THREE.BufferAttribute(fkind, 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fsi, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fsw, 4))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.computeBoundingSphere()
    const mat = createFabricMaterial()
    const mesh = new THREE.SkinnedMesh(g, mat.material)
    mesh.name = 'garment-' + slot
    mesh.castShadow = true
    mesh.customDepthMaterial = FABRIC_DEPTH
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.userData.specId = spec.id
    mesh.userData.fineOffset = fineOffset
    mesh.userData.fineCover = fineCover
    mesh.userData.finePos = pos
    // what follow() needs to carry the shell along a live reshape
    mesh.userData.follow = {
      cut,
      src: Uint32Array.from(extra.src),
      base: fpos.slice(),
      rest: this.restFine(P0)
    } satisfies ShellFollow
    this.body.rig.add(mesh)
    mesh.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    return { key: slot, mesh, mat }
  }

  /**
   * Collar construction along the neckline loop (collarStrip): the leaf of a
   * shirt collar turns over the stand and LIES on the shoulders, its points
   * spreading over the chest; a blouse collar is a low soft stand + a wide
   * flat fall; a mandarin band is the stand alone; a hood worn down.
   */
  private collarOpts(
    kind: CollarKind,
    lp: number[],
    prep: Prepared,
    cpos: Float32Array,
    cnrm: Float32Array,
    thick: number,
    open = false
  ): Parameters<typeof collarStrip>[3] & { restOn: Int32Array; pathN?: Float32Array | null } {
    const m = lp.length
    const rx = (i: number) => prep.ref[lp[i] * 3]
    const front = lp.map((v) => {
      const x = prep.ref[v * 3]
      const z = prep.ref[v * 3 + 2] - 0.15
      return Math.max(0, z / (Math.hypot(x, z) || 1))
    })
    let stand: (i: number) => number
    let fall: (i: number) => number
    let rest: (i: number) => number
    const spreadX: (i: number) => number = () => 0
    let gap: (i: number) => boolean
    let leafGap: ((i: number) => boolean) | undefined
    let radius = 0.03
    let upBlend = 0.6
    let bow = 0.01
    let hug = 0
    let bowK = 0.12
    let knee: number | ((i: number) => number) | undefined
    let tilt: ((i: number) => number) | null = null
    let fallRows: { t: number[]; lift: (t: number) => number } | undefined
    // a leaf laid flat on the cloth (walk mode): its rows' lift (× the
    // usual offset) at each fraction of the fall
    let flat: ((t: number) => number) | null = null
    let PATH: Float32Array | null = null
    let PATHN = new Float32Array(0)
    // arc distance round the neckline from the centre front (dm, reference)
    const au = new Float32Array(m).fill(Infinity)
    {
      let i0 = 0
      for (let i = 1; i < m; i++)
        if (front[i] - Math.abs(rx(i)) > front[i0] - Math.abs(rx(i0))) i0 = i
      const seg = (a: number, b: number) =>
        Math.hypot(
          prep.ref[lp[a] * 3] - prep.ref[lp[b] * 3],
          prep.ref[lp[a] * 3 + 1] - prep.ref[lp[b] * 3 + 1],
          prep.ref[lp[a] * 3 + 2] - prep.ref[lp[b] * 3 + 2]
        )
      au[i0] = 0
      for (const dir of [1, -1]) {
        let s = 0
        for (let k = 1; k < m; k++) {
          const a = (i0 + dir * (k - 1) + m * k) % m
          const b = (i0 + dir * k + m * k) % m
          s += seg(a, b)
          if (s < au[b]) au[b] = s
        }
      }
    }
    if (kind === 'band') {
      stand = (i) => 0.34 - 0.07 * front[i] ** 2
      fall = () => 0.03
      rest = () => -1
      gap = (i) => front[i] > 0.985 && Math.abs(rx(i)) < 0.05
      radius = 0.022
      upBlend = 0.75
    } else if (kind === 'hood') {
      // a hood worn down: the doubled cloth rises behind the neck, turns
      // over and lies on the upper back as a soft puffed bag; at the front
      // its opening edges come down to the neckline either side
      const back = lp.map((v) => {
        const x = prep.ref[v * 3]
        const z = prep.ref[v * 3 + 2] - 0.15
        return Math.max(0, -z / (Math.hypot(x, z) || 1))
      })
      // (a rounder roll — the doubled jersey — and a steadier fall at the
      // sides: a 0.12 stand under a 0.08 roll crumpled into a rope)
      // (the roll thins out toward the front, where its two ends come down
      // to the neckline either side of the centre)
      const fk = (i: number) => S(0.55, 0.985, front[i])
      stand = (i) => (0.17 + 0.3 * back[i] ** 1.3) * (1 - 0.55 * fk(i))
      // (a rounded U round the back, not a pointed shield)
      fall = (i) => 0.34 - 0.2 * fk(i) + 1.75 * S(0.42, 0.97, back[i]) ** 1.2 + stand(i)
      rest = (i) => fall(i) - stand(i)
      gap = (i) => front[i] > 0.985
      radius = 0.065
      upBlend = 0.55
      bow = 0.16
      // the bag: many rows, puffed out near the top and rounding back down
      // onto the back at its edge (3 rows drew a flat film over the back)
      fallRows = {
        t: [0.1, 0.22, 0.36, 0.5, 0.64, 0.77, 0.88, 0.95, 1],
        lift: (t) => Math.sin(Math.PI * t) ** 0.6
      }
    } else if (kind === 'soft') {
      // a Peter Pan collar: a low band, then a leaf ~6 cm wide lying flat on
      // the shoulders and chest (laid along the walk, its free edge curling
      // down onto the cloth), each half ending in a round curve either side
      // of the centre front
      const g0 = 0.05
      const RR = 0.5
      stand = () => 0.05
      fall = () => 0.6
      rest = (i) => {
        const w = 0.55 + 0.08 * front[i] ** 2
        const u = Math.min(1, Math.max(0, (g0 + RR - au[i]) / RR))
        return Math.max(0.03, w * Math.sqrt(1 - u * u))
      }
      tilt = () => 0
      gap = () => false
      leafGap = (i) => au[i] < g0
      radius = 0.02
      upBlend = 0.3
      bow = 0
      bowK = 0
      fallRows = { t: [0.15, 0.35, 0.55, 0.75, 0.9, 1], lift: () => 0 }
      flat = (t) => (t < 0.85 ? 1 : t < 1 ? 0.8 : 0.3)
    } else {
      // shirt: the band hugs the neck and closes at the collar button (its
      // ends rounded off); the leaf turns over it and comes down ~1.5 cm onto
      // the yoke round the back and sides, its free edge sweeping down into
      // the points, which lie on the chest 4–5 cm below the button and spread
      // apart (the leaves part ~1 cm either side of the button). An open
      // collar (oversized) parts the band too and spreads the points wider.
      const o = open
      const g0 = o ? 0.2 : 0.09
      const pt = (i: number) => S(0.7, g0, au[i]) // 1 at the leaf's front end
      stand = (i) => (0.26 - 0.05 * front[i] ** 2) * (1 - (o ? 0.3 : 0.22) * S(0.2, 0, au[i]))
      fall = () => 0.4
      rest = (i) => 0.14 + (o ? 0.46 : 0.4) * pt(i) ** 1.6
      tilt = (i) => (o ? 0.6 : 0.38) * pt(i) ** 2
      gap = o ? (i) => au[i] < 0.1 : () => false
      leafGap = (i) => au[i] < g0
      radius = 0.018
      upBlend = 0.45
      hug = 0.25
      bowK = 0.05
      bow = 0.004
      // (the points run straight from the turnover onto the chest)
      knee = (i) => 0.15 + 0.85 * pt(i) ** 2
    }
    // where each leaf's edge rests: `rest` (dm) from the neckline into the
    // cloth — stepped along the direction away from the edge (toward the
    // garment a little in), nudged out by the spread — snapped onto the shell
    const ed = prep.clothXYZ
    const nk = cpos.length / 3
    const cand: number[] = []
    const near: number[] = []
    for (let k = 0; k < nk; k++) {
      if (ed[k * 3] > 0.03) cand.push(k)
      if (ed[k * 3] > 0.1 && ed[k * 3] < 0.24) near.push(k)
    }
    const closest = (list: number[], x: number, y: number, z: number) => {
      let best = -1
      let bd = Infinity
      for (const k of list) {
        const dd = (cpos[k * 3] - x) ** 2 + (cpos[k * 3 + 1] - y) ** 2 + (cpos[k * 3 + 2] - z) ** 2
        if (dd < bd) {
          bd = dd
          best = k
        }
      }
      return best
    }
    const T = new Float32Array(m * 3)
    const has = new Uint8Array(m)
    const restOn = new Int32Array(m).fill(-1)
    if (tilt) {
      // walk over the shell's own triangles: each leaf section heads straight
      // out from the neckline (square to it in the surface, smoothed along the
      // loop so neighbouring sections fan and never cross), turned toward the
      // side by `tilt` (the points), re-projected every step — nearest-vertex
      // picks jittered the free edge into a saw of dark folds
      const loc = shellLocator(
        cpos,
        prep.cut.index,
        (k) => ed[k * 3] < 1.6,
        () => false
      )
      const at = (x: number, y: number, z: number) => {
        const h = loc(x, y, z, false)
        const q = [0, 0, 0]
        const n = [0, 0, 0]
        for (let a = 0; a < 3; a++)
          for (let c = 0; c < 3; c++) {
            q[c] += cpos[h.v[a] * 3 + c] * h.w[a]
            n[c] += cnrm[h.v[a] * 3 + c] * h.w[a]
          }
        const nl = Math.hypot(n[0], n[1], n[2]) || 1
        return { q, n: [n[0] / nl, n[1] / nl, n[2] / nl], k: h.k }
      }
      const D = new Float64Array(m * 3)
      const Tn = new Float64Array(m * 3)
      let lcx = 0
      let lcz = 0
      for (const v of lp) {
        lcx += cpos[v * 3] / m
        lcz += cpos[v * 3 + 2] / m
      }
      for (let i = 0; i < m; i++) {
        const a = lp[(i + m - 1) % m] * 3
        const b = lp[(i + 1) % m] * 3
        const v = lp[i] * 3
        const t = [cpos[b] - cpos[a], cpos[b + 1] - cpos[a + 1], cpos[b + 2] - cpos[a + 2]]
        const tl = Math.hypot(t[0], t[1], t[2]) || 1
        const n = [cnrm[v], cnrm[v + 1], cnrm[v + 2]]
        let o = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]]
        // (away from the opening: out from the neck and down)
        const rl = Math.hypot(cpos[v] - lcx, cpos[v + 2] - lcz) || 1
        if (o[0] * ((cpos[v] - lcx) / rl) + o[2] * ((cpos[v + 2] - lcz) / rl) - o[1] < 0)
          o = o.map((c) => -c)
        const ol = Math.hypot(o[0], o[1], o[2]) || 1
        for (let c = 0; c < 3; c++) {
          D[i * 3 + c] = o[c] / ol
          Tn[i * 3 + c] = t[c] / tl
        }
      }
      for (let it = 0; it < 48; it++) {
        const prev = D.slice()
        for (let i = 0; i < m; i++) {
          const a = ((i + m - 1) % m) * 3
          const b = ((i + 1) % m) * 3
          let l = 0
          for (let c = 0; c < 3; c++) {
            D[i * 3 + c] = prev[a + c] + 2 * prev[i * 3 + c] + prev[b + c]
            l += D[i * 3 + c] ** 2
          }
          l = Math.sqrt(l) || 1
          for (let c = 0; c < 3; c++) D[i * 3 + c] /= l
        }
      }
      const off = thick * 0.5 + 0.03
      if (flat) {
        PATH = new Float32Array(m * (fallRows as { t: number[] }).t.length * 3)
        PATHN = new Float32Array(PATH.length)
      }
      for (let i = 0; i < m; i++) {
        const d = rest(i)
        if (d <= 0) continue
        const v = lp[i] * 3
        // toward the side: the loop tangent pointing away from the centre front
        const sg = Tn[i * 3] * rx(i) >= 0 ? 1 : -1
        const tt = tilt(i)
        let dir = [0, 1, 2].map((c) => D[i * 3 + c] + Tn[i * 3 + c] * sg * tt)
        let h = {
          q: [cpos[v], cpos[v + 1], cpos[v + 2]],
          n: [cnrm[v], cnrm[v + 1], cnrm[v + 2]],
          k: lp[i]
        }
        // (a leaf laid flat records the walk at its rows: it follows the
        // shoulder's curve instead of cutting the chord under it)
        const FR = flat ? (fallRows as { t: number[] }).t : [1]
        let done = 0
        for (let r = 0; r < FR.length; r++) {
          const seg = d * FR[r] - done
          const steps = Math.max(flat ? 1 : 2, Math.ceil(seg / 0.05))
          for (let s = 0; s < steps; s++) {
            const dn = dir[0] * h.n[0] + dir[1] * h.n[1] + dir[2] * h.n[2]
            const g = dir.map((c, q) => c - dn * h.n[q])
            const gl = Math.hypot(g[0], g[1], g[2]) || 1
            const st = seg / steps
            const nh = at(
              h.q[0] + (g[0] / gl) * st,
              h.q[1] + (g[1] / gl) * st,
              h.q[2] + (g[2] / gl) * st
            )
            const mv = nh.q.map((c, q) => c - h.q[q])
            const ml = Math.hypot(mv[0], mv[1], mv[2])
            if (ml > st * 0.3) dir = mv.map((c) => c / ml)
            h = nh
          }
          done = d * FR[r]
          if (flat && PATH) {
            const lo = off * flat(FR[r])
            for (let c = 0; c < 3; c++) {
              PATH[(i * FR.length + r) * 3 + c] = h.q[c] + h.n[c] * lo
              PATHN[(i * FR.length + r) * 3 + c] = h.n[c]
            }
          }
        }
        restOn[i] = h.k
        for (let c = 0; c < 3; c++) T[i * 3 + c] = h.q[c] + h.n[c] * off
        has[i] = 1
      }
    }
    for (let i = 0; i < m && !tilt; i++) {
      const d = rest(i)
      if (d <= 0) continue
      const v = lp[i]
      const px = cpos[v * 3]
      const py = cpos[v * 3 + 1]
      const pz = cpos[v * 3 + 2]
      // (the mean direction to the garment points just in from the edge
      // round here — one nearest point jitters)
      let dx = 0
      let dy = 0
      let dz = 0
      for (const k of near) {
        const ex = cpos[k * 3] - px
        const ey = cpos[k * 3 + 1] - py
        const ez = cpos[k * 3 + 2] - pz
        const l2 = ex * ex + ey * ey + ez * ez
        if (l2 > 0.16) continue
        const w = 1 / (0.01 + l2)
        dx += ex * w
        dy += ey * w
        dz += ez * w
      }
      const dl = Math.hypot(dx, dy, dz)
      if (dl < 1e-9) continue
      dx /= dl
      dy /= dl
      dz /= dl
      const sx = rx(i) >= 0 ? 1 : -1
      const best = closest(cand, px + dx * d + sx * spreadX(i), py + dy * d, pz + dz * d)
      if (best < 0) continue
      restOn[i] = best
      const off = thick * 0.5 + 0.03
      for (let c = 0; c < 3; c++) T[i * 3 + c] = cpos[best * 3 + c] + cnrm[best * 3 + c] * off
      has[i] = 1
    }
    // smooth the resting line along the loop (nearest-vertex picks jitter)
    const tmp = new Float32Array(m * 3)
    for (let it = 0; it < 16; it++) {
      tmp.set(T)
      for (let i = 0; i < m; i++) {
        if (!has[i]) continue
        const a = (i + m - 1) % m
        const b = (i + 1) % m
        if (!has[a] || !has[b]) continue
        for (let c = 0; c < 3; c++)
          T[i * 3 + c] = (tmp[a * 3 + c] + 2 * tmp[i * 3 + c] + tmp[b * 3 + c]) / 4
      }
    }
    const P = PATH
    const nr = fallRows?.t.length || 0
    if (P) {
      const tp = new Float32Array(P.length)
      for (let it = 0; it < 8; it++) {
        tp.set(P)
        for (let i = 0; i < m; i++) {
          const a = (i + m - 1) % m
          const b = (i + 1) % m
          if (!has[i] || !has[a] || !has[b]) continue
          for (let q = 0; q < nr * 3; q++)
            P[i * nr * 3 + q] =
              (tp[a * nr * 3 + q] + 2 * tp[i * nr * 3 + q] + tp[b * nr * 3 + q]) / 4
        }
      }
    }
    return {
      stand,
      radius,
      fall,
      spread: () => bow,
      up: [0, 1, 0],
      upBlend,
      gap,
      leafGap,
      hug,
      bowK,
      knee,
      fallRows,
      path: P ? (i) => (has[i] ? P.subarray(i * nr * 3, (i + 1) * nr * 3) : null) : undefined,
      pathN: P ? PATHN : null,
      target: (i) => (has[i] ? [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]] : null),
      restOn
    }
  }

  private drapeOpts(t: TubeDrape) {
    return {
      slope: t.slope,
      hull: t.hull,
      maxSlack: t.slack,
      binT: 0.1,
      bins: 64,
      ease: t.ease ?? 0
    }
  }

  // ── Shoes ───────────────────────────────────────────────────────────────
  private updateShoes(st: Human3DState, part: SurfacePart) {
    const kind = SHOE_KIND[st.outfit.shoes]
    const key = kind ? `${kind}|${this.body.version}` : ''
    if (this.shoes?.key !== key) {
      this.disposeShoes(!!kind)
      if (kind) this.shoes = this.buildShoes(kind, part, key)
    }
    if (this.shoes) this.styleShoes(st)
    // stand on the soles
    this.lift = this.shoes ? Math.max(...this.shoes.builds.map((b) => b.lift)) : 0
    this.body.rig.position.y = (-this.body.ground + this.lift) * DM
  }

  private buildShoes(kind: ShoeKind, part: SurfacePart, key: string): ShoeSet {
    const r = this.refSpace(part)
    const P = part.finePos
    const builds: ShoeBuild[] = []
    const group: THREE.Object3D[] = []
    const mats: FabricMaterial[] = []
    for (const sx of [1, -1] as const) {
      const pts: number[] = []
      for (let i = 0; i < r.n; i++) {
        if (r.P[i * 3] * sx <= 0) continue
        if (r.g.foot[i] > 0.3 || (r.g.leg[i] > 0.3 && r.legT[i] > 0.8))
          pts.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
      }
      const b = buildShoe(Float32Array.from(pts), sx, kind)
      builds.push(b)
      const bone = this.body.boneByName.get(sx > 0 ? 'foot.L' : 'foot.R')
      if (!bone) continue
      const head = this.body.boneHead(sx > 0 ? 'foot.L' : 'foot.R', new THREE.Vector3())
      const root = new THREE.Group()
      root.name = 'shoe' + (sx > 0 ? '.L' : '.R')
      root.position.copy(head).multiplyScalar(-1)
      const add = (p: ShoePart | null, role: string) => {
        if (!p || !p.index.length) return
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(triNormals(p.pos, p.index), 3))
        g.setAttribute('aRef', new THREE.BufferAttribute(p.ref, 3))
        g.setAttribute('aCloth', new THREE.BufferAttribute(p.cloth, 4))
        g.setAttribute(
          'aFold',
          new THREE.BufferAttribute(new Float32Array((p.pos.length / 3) * 4), 4)
        )
        g.setAttribute('aKind', new THREE.BufferAttribute(p.kind, 2))
        g.setIndex(new THREE.BufferAttribute(p.index, 1))
        g.computeBoundingSphere()
        let material: THREE.Material
        if (role === 'eyelets') material = this.metal
        else {
          const m = createFabricMaterial()
          m.material.userData.role = role
          mats.push(m)
          material = m.material
        }
        const mesh = new THREE.Mesh(g, material)
        mesh.name = 'shoe-' + role
        if (material !== this.metal) mesh.customDepthMaterial = FABRIC_DEPTH
        mesh.castShadow = true
        mesh.receiveShadow = true
        root.add(mesh)
      }
      add(b.upper, 'upper')
      add(b.sole, 'sole')
      add(b.laces, 'laces')
      add(b.eyelets, 'eyelets')
      bone.add(root)
      group.push(root)
    }
    return { key, builds, group, mats }
  }

  private styleShoes(st: Human3DState) {
    if (!this.shoes) return
    const o = st.outfit
    const kind = SHOE_KIND[o.shoes]
    const upper = new THREE.Color(o.shoesColor)
    const light = upper.getHSL({ h: 0, s: 0, l: 0 }).l > 0.72
    for (const m of this.shoes.mats) {
      const role = m.material.userData.role
      if (role === 'upper')
        m.setLook({
          color: o.shoesColor,
          color2: shade(o.shoesColor, -0.18),
          pattern: 'solid',
          fabric: kind === 'sneaker' ? 'canvas' : 'leather',
          shoe: true
        })
      else if (role === 'sole')
        m.setLook({
          color:
            kind === 'sneaker'
              ? light
                ? '#f3f1ea'
                : '#ece8de'
              : kind === 'boot'
                ? '#262220'
                : '#3b2b20',
          color2: kind === 'sneaker' ? '#c9c4b8' : '#17130f',
          pattern: 'solid',
          fabric: kind === 'loafer' ? 'leather' : 'rubber'
        })
      else if (role === 'laces')
        m.setLook({
          color: light ? '#f4f2ec' : shade(o.shoesColor, 0.12),
          color2: '#ffffff',
          pattern: 'solid',
          fabric: 'cotton'
        })
    }
  }

  /** `replaced`: new shoes follow — keep the materials (and so their shader
   * programs) alive until those have rendered, or every refit recompiles. */
  private disposeShoes(replaced = false) {
    if (!this.shoes) return
    for (const g of this.shoes.group) {
      g.removeFromParent()
      g.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    }
    const mats = this.shoes.mats.map((m) => m.material)
    if (replaced) setTimeout(() => mats.forEach((m) => m.dispose()), 1000)
    else mats.forEach((m) => m.dispose())
    this.shoes = null
  }

  // ── Skirts / dresses / robes: MakeHuman's skirt helper, cut + rolled hem ─
  private updateSkirt(st: Human3DState) {
    const helper = this.body.meshes.get('skirt')
    const part = this.body.parts.get('skirt')
    if (!helper || !part) return
    helper.visible = false
    const o = st.outfit
    const isTop = SKIRTS[o.top] !== undefined
    const id = isTop ? o.top : SKIRTS[o.bottom] ? o.bottom : ''
    if (!id) {
      if (this.skirtMesh) {
        this.skirtMesh.removeFromParent()
        this.skirtMesh.geometry.dispose()
        this.skirtMesh = null
      }
      this.disposeCloth('skirt')
      this.body.trackSkirt = false
      this.skirtKey = ''
      this.layOverSkirt(null)
      return
    }
    const fabric = isTop ? TOP_FABRIC[o.top] || 'silk' : BOTTOM_FABRIC[o.bottom] || 'silk'
    const under = SHELL_SLOTS.map((k) => this.keyOf.get(k) || '').join('/')
    const key = `${id}|${this.body.version}|${fabric}|${under}`
    if (this.skirtKey !== key) {
      this.skirtKey = key
      if (this.skirtMesh) {
        this.skirtMesh.removeFromParent()
        this.skirtMesh.geometry.dispose()
      }
      this.disposeCloth('skirt')
      // what's worn over the waist hangs OVER the skirt (a tee over a skirt,
      // a dress bodice over its own skirt at the waist seam): the skirt is
      // laid on what's beneath, then those layers lifted over it. (Pushing
      // the skirt out over the top's hem made a hard shelf at the waist.)
      // A coat's tails stay outside the coat (tops' own look).
      const over = id === 'coat' ? null : OVER_SKIRT
      this.skirtMesh = this.buildSkirt(
        part,
        SKIRTS[id],
        fabric,
        this.obstacleGrid([], over || undefined),
        id
      )
      // (a one-piece garment's bodice laps its skirt at a waist seam; a
      // separate top drapes over the waistband)
      this.layOverSkirt(over && this.skirtMesh, isTop ? 0.25 : 0.5)
    }
    if (!this.skirtMat) return
    // the ruqun's skirt is the second colour (a contrasting 裙)
    const second = id === 'ruqun'
    this.skirtMat.setLook({
      color: isTop ? (second ? o.topColor2 : o.topColor) : o.bottomColor,
      color2: isTop ? (second ? o.topColor : o.topColor2) : shade(o.bottomColor, 0.25),
      pattern: isTop && !second ? o.topPattern : 'solid',
      fabric
    })
  }

  /**
   * Lift the layers worn over the waist (OVER_SKIRT) out over the skirt:
   * below the skirt's waist edge every vertex goes radially (round the body's
   * vertical axis) outside the skirt's surface + a gap per layer; above the
   * edge the edge's lift fades out over half a decimetre, so a tee drapes over
   * the waistband and a bodice laps the skirt at its waist seam instead of
   * the skirt standing out as a shelf. Always applied to the layer's own drape
   * (kept the first time), so a cached top never stacks lifts; null restores.
   * Arms are left alone (sleeves hang beside the skirt).
   */
  private layOverSkirt(skirt: THREE.SkinnedMesh | null, fade = 0.5) {
    const r = this.ref
    if (!r) return
    let grid: { at: (y: number, a: number) => number; zc: number; top: number } | null = null
    if (skirt) {
      const sp = skirt.geometry.attributes.position.array as Float32Array
      const nk = (skirt.userData.follow as ShellFollow).cut.a.length
      const rowH = 0.08
      const K = 72
      let zc = 0
      let top = -Infinity
      for (let i = 0; i < nk; i++) {
        zc += sp[i * 3 + 2]
        top = Math.max(top, sp[i * 3 + 1])
      }
      zc /= nk || 1
      const rows = new Map<number, Float32Array>()
      for (let i = 0; i < sp.length; i += 3) {
        const x = sp[i]
        const z = sp[i + 2] - zc
        const row = Math.round(sp[i + 1] / rowH)
        const bin = ((Math.round((Math.atan2(x, z) / (Math.PI * 2)) * K) % K) + K) % K
        let g = rows.get(row)
        if (!g) rows.set(row, (g = new Float32Array(K)))
        g[bin] = Math.max(g[bin], Math.hypot(x, z))
      }
      // each cell dilated by its neighbours, then read bilinearly: a
      // piecewise-constant max stepped the lifted cloth into creases
      const dil = new Map<number, Float32Array>()
      for (const row of rows.keys()) {
        const d = new Float32Array(K)
        for (let dr = -1; dr <= 1; dr++) {
          const g = rows.get(row + dr)
          if (!g) continue
          for (let b = 0; b < K; b++)
            for (let db = -1; db <= 1; db++) d[b] = Math.max(d[b], g[(b + db + K) % K])
        }
        dil.set(row, d)
      }
      grid = {
        zc,
        top,
        at(y, ang) {
          const fr = y / rowH
          const r0 = Math.floor(fr)
          const fb = ((((ang / (Math.PI * 2)) * K) % K) + K) % K
          const b0 = Math.floor(fb) % K
          const b1 = (b0 + 1) % K
          const tb = fb - Math.floor(fb)
          let m = 0
          let wsum = 0
          for (const [row, wr] of [
            [r0, 1 - (fr - r0)],
            [r0 + 1, fr - r0]
          ]) {
            const g = dil.get(row)
            if (!g || wr <= 0) continue
            m += (g[b0] * (1 - tb) + g[b1] * tb) * wr
            wsum += wr
          }
          return wsum > 0 ? m / wsum : 0
        }
      }
    }
    const EDGE_BINS = 72
    let gap = 0.035
    for (const slot of OVER_SKIRT) {
      const layer = this.layers.get(slot)
      if (!layer) continue
      const ud = layer.mesh.userData
      const f = ud.follow as ShellFollow | undefined
      const fine = ud.finePos as Float32Array | undefined
      if (!f || !fine) continue
      if (!ud.preSkirt) {
        if (!grid) continue
        ud.preSkirt = { base: f.base.slice(), fine: fine.slice() }
      }
      const pre = ud.preSkirt as { base: Float32Array; fine: Float32Array }
      f.base.set(pre.base)
      fine.set(pre.fine)
      const attr = layer.mesh.geometry.attributes.position as THREE.BufferAttribute
      const out = attr.array as Float32Array
      if (grid) {
        const g = grid
        const radial = (A: Float32Array, o: number) => {
          const x = A[o]
          const z = A[o + 2] - g.zc
          return { x, z, rad: Math.hypot(x, z), ang: Math.atan2(x, z) }
        }
        const binOf = (a: number) =>
          ((Math.round((a / (Math.PI * 2)) * EDGE_BINS) % EDGE_BINS) + EDGE_BINS) % EDGE_BINS
        // the lift needed at the waist edge, per angle (from the fine shell)
        const edge = new Float32Array(EDGE_BINS)
        const arm = (i: number) => r.g.arm[i] + r.g.hand[i] > 0.3
        for (let i = 0; i < fine.length / 3; i++) {
          const y = fine[i * 3 + 1]
          if (arm(i) || y > g.top || y < g.top - 0.25) continue
          const q = radial(fine, i * 3)
          const need = g.at(y, q.ang)
          if (need > 0) {
            const b = binOf(q.ang)
            edge[b] = Math.max(edge[b], need + gap - q.rad)
          }
        }
        for (let it = 0; it < 3; it++) {
          const t = edge.slice()
          for (let b = 0; b < EDGE_BINS; b++)
            edge[b] = Math.max(
              t[b],
              (t[(b + 1) % EDGE_BINS] + t[(b + EDGE_BINS - 1) % EDGE_BINS]) * 0.5
            )
        }
        const pushAt = (A: Float32Array, o: number) => {
          const y = A[o + 1]
          const q = radial(A, o)
          if (y > g.top) return edge[binOf(q.ang)] * S(g.top + fade, g.top, y)
          const need = g.at(y, q.ang)
          return need > 0 ? Math.max(0, need + gap - q.rad) : 0
        }
        const move = (A: Float32Array, o: number, push: number) => {
          const q = radial(A, o)
          if (push <= 0 || q.rad < 1e-6) return
          const k = (q.rad + push) / q.rad
          A[o] = q.x * k
          A[o + 2] = g.zc + q.z * k
        }
        for (let i = 0; i < fine.length / 3; i++)
          if (!arm(i)) move(fine, i * 3, pushAt(fine, i * 3))
        // cut vertices to the surface; rims / collars move rigidly with the
        // cut vertex they grew from (a hem roll keeps its shape)
        const nk = f.cut.a.length
        const tot = f.base.length / 3
        const push = new Float32Array(nk)
        for (let k = 0; k < nk; k++) if (!arm(f.cut.a[k])) push[k] = pushAt(pre.base, k * 3)
        // the lift smoothed over the shell (valleys filled, never lowered):
        // vertex by vertex it pressed the drape's folds into flat facets
        const prep = this.prepared.get(layer.mesh.userData.specId as string)
        if (prep) {
          const tri = prep.cut.index
          const sum = new Float32Array(nk)
          const cnt = new Float32Array(nk)
          for (let it = 0; it < 6; it++) {
            sum.fill(0)
            cnt.fill(0)
            for (let t = 0; t < tri.length; t += 3)
              for (let e = 0; e < 3; e++) {
                const a = tri[t + e]
                const b = tri[t + ((e + 1) % 3)]
                if (a >= nk || b >= nk) continue
                sum[a] += push[b]
                cnt[a]++
                sum[b] += push[a]
                cnt[b]++
              }
            for (let k = 0; k < nk; k++)
              if (cnt[k] && !arm(f.cut.a[k]))
                push[k] = Math.max(push[k], 0.5 * push[k] + (0.5 * sum[k]) / cnt[k])
          }
        }
        for (let k = 0; k < tot; k++) move(f.base, k * 3, push[k < nk ? k : f.src[k - nk]])
      }
      out.set(f.base)
      attr.needsUpdate = true
      layer.mesh.geometry.computeBoundingSphere()
      gap += 0.03
    }
  }

  /**
   * Outer radius of the shells already worn, in a polar grid round the body's
   * vertical axis (rows of 0.08 dm, 72 bins): a skirt is pushed outside it, so
   * tops tuck in and dress bodices sit inside the skirt.
   */
  private obstacleGrid(extra: Float32Array[] = [], skip?: ReadonlySet<string>) {
    const rowH = 0.08
    const K = 72
    let zc = 0
    let m = 0
    const shells: { pos: Float32Array; cov: Float32Array }[] = []
    for (const k of SHELL_SLOTS) {
      if (skip?.has(k)) continue
      const l = this.layers.get(k)
      const pos = l?.mesh.userData.finePos as Float32Array | undefined
      const cov = l?.mesh.userData.fineCover as Float32Array | undefined
      if (!pos || !cov) continue
      shells.push({ pos, cov })
      for (let i = 0; i < cov.length; i++) {
        if (!cov[i]) continue
        zc += pos[i * 3 + 2]
        m++
      }
    }
    zc /= m || 1
    const rows = new Map<number, Float32Array>()
    const r = this.ref
    for (const { pos, cov } of shells) {
      for (let i = 0; i < cov.length; i++) {
        // sleeves hang beside the skirt, not inside it
        if (!cov[i] || (r && r.g.arm[i] + r.g.hand[i] > 0.3)) continue
        const x = pos[i * 3]
        const z = pos[i * 3 + 2] - zc
        const row = Math.round(pos[i * 3 + 1] / rowH)
        const bin = ((Math.round((Math.atan2(x, z) / (Math.PI * 2)) * K) % K) + K) % K
        let g = rows.get(row)
        if (!g) rows.set(row, (g = new Float32Array(K)))
        const rad = Math.hypot(x, z)
        if (rad > g[bin]) g[bin] = rad
      }
    }
    // other garments already built (a skirt under a sleeve or sash)
    for (const pos of extra) {
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i]
        const z = pos[i + 2] - zc
        const row = Math.round(pos[i + 1] / rowH)
        const bin = ((Math.round((Math.atan2(x, z) / (Math.PI * 2)) * K) % K) + K) % K
        let g = rows.get(row)
        if (!g) rows.set(row, (g = new Float32Array(K)))
        const rad = Math.hypot(x, z)
        if (rad > g[bin]) g[bin] = rad
      }
    }
    return {
      zc,
      /** Required radius at (y, angle): the max over neighbouring cells. */
      at(y: number, ang: number) {
        const row = Math.round(y / rowH)
        const bin = Math.round((ang / (Math.PI * 2)) * K)
        let r = 0
        for (let dr = -1; dr <= 1; dr++) {
          const g = rows.get(row + dr)
          if (!g) continue
          for (let db = -1; db <= 1; db++) r = Math.max(r, g[(((bin + db) % K) + K) % K])
        }
        return r
      }
    }
  }

  /** The skirt helper's reference positions + triangles (built once). */
  private helperRef: {
    ref: Float32Array
    tris: Uint32Array
    top: number
    bottom: number
    zc: number
  } | null = null

  /**
   * A skirt on the resampled helper (skirtMesh.ts): rows from the waist to
   * the hem × columns round the body. Pushed outside what's worn (+ ease),
   * hung straight from the widest point, rounded out of the helper's flat
   * straddle, flared, then pipe-folded or knife-pleated; slits / an open
   * front are left out of the grid; the hem (and slit edges) roll.
   */
  private buildSkirt(
    part: SurfacePart,
    style: SkirtStyle,
    fabric: Fabric,
    obstacles: ReturnType<Wardrobe['obstacleGrid']>,
    id: string
  ) {
    const n = part.sub.fineCount
    if (!this.helperRef) {
      const ref = applyStencil(part.sub.stencil, this.body.asset.base, new Float32Array(n * 3))
      const q = part.sub.quads
      const tris = new Uint32Array((q.length / 4) * 6)
      for (let i = 0, t = 0; i < q.length; i += 4) {
        tris[t++] = q[i]
        tris[t++] = q[i + 1]
        tris[t++] = q[i + 2]
        tris[t++] = q[i]
        tris[t++] = q[i + 2]
        tris[t++] = q[i + 3]
      }
      let top = -Infinity
      let bottom = Infinity
      let zc = 0
      for (let i = 0; i < n; i++) {
        top = Math.max(top, ref[i * 3 + 1])
        bottom = Math.min(bottom, ref[i * 3 + 1])
        zc += ref[i * 3 + 2]
      }
      this.helperRef = { ref, tris, top, bottom, zc: zc / n }
    }
    const H = this.helperRef
    const A = this.body.asset
    const hipB = A.bones.find((b) => b.name === 'upperleg01.L')
    const hipY = hipB ? A.base[hipB.head * 3 + 1] : 0
    // rows from the waist (a hair under the helper's rim) to the hem
    const yTop = H.top - 0.12 - (style.drop || 0)
    const yHem = Math.max(style.cut, H.bottom + 0.04)
    const nRows = Math.max(4, Math.ceil((yTop - yHem) / 0.1) + 1)
    const dyRow = (yTop - yHem) / (nRows - 1)
    const ys = Float32Array.from({ length: nRows }, (_, j) => yTop - dyRow * j)
    const cols = style.pleats ? Math.max(144, style.pleats * 6) : 128
    const smp = sampleTube(H.tris, H.ref, ys, cols, 0, H.zc)
    const P = part.finePos
    const Pm = sampleAttr(smp, P, 3)
    const Rf = sampleAttr(smp, H.ref, 3)
    const nk = nRows * cols
    const len = Math.max(0.5, hipY - yHem)
    // 1. outside what's worn + ease, hanging from the widest point above
    const rad = new Float32Array(nk)
    const ang = new Float32Array(nk)
    const cz = obstacles.zc
    for (let i = 0; i < nk; i++) {
      const x = Pm[i * 3]
      const z = Pm[i * 3 + 2] - cz
      ang[i] = Math.atan2(x, z)
      const need = obstacles.at(Pm[i * 3 + 1], ang[i])
      // (the waistband is fitted; the ease opens up below the hips)
      const ease = 0.03 + (style.ease - 0.03) * S(hipY + 0.6, hipY - 0.4, Rf[i * 3 + 1])
      rad[i] = Math.max(Math.hypot(x, z) + 0.02, need > 0 ? need + ease : 0)
    }
    const rad0 = rad.slice()
    for (let k = 0; k < cols; k++) {
      for (let j = 1; j < nRows; j++) {
        const i = j * cols + k
        const p = i - cols
        const dy = Math.max(0, Pm[p * 3 + 1] - Pm[i * 3 + 1])
        // (above the hips the cloth follows the waist in; below it hangs)
        const slope = Rf[i * 3 + 1] < hipY ? 0.08 : 0.6
        rad[i] = Math.max(rad[i], rad[p] - slope * dy)
      }
    }
    // (smoothed round the rows and down the columns: the obstacle grid's
    // bins and a top's hem rim beneath would show through as scallops)
    // Over the hips the waistband is taut: it bridges a tucked-in top's hem
    // roll and the grid's lumps (it may press what's beneath by a few mm), so
    // the band is smooth and the hips follow the body; below the seat the
    // drape takes over.
    {
      const tmp = new Float32Array(nk)
      for (let it = 0; it < 10; it++) {
        tmp.set(rad)
        for (let j = 0; j < nRows; j++)
          for (let k = 0; k < cols; k++) {
            const i = j * cols + k
            const a = tmp[j * cols + ((k + cols - 1) % cols)]
            const b = tmp[j * cols + ((k + 1) % cols)]
            const u = j > 0 ? tmp[i - cols] : tmp[i]
            const d = j + 1 < nRows ? tmp[i + cols] : tmp[i]
            const u2 = j > 1 ? tmp[i - 2 * cols] : u
            const d2 = j + 2 < nRows ? tmp[i + 2 * cols] : d
            const avg = (a + b + u + d + (u2 + d2) * 0.5 + tmp[i] * 3) / 8
            const press = 0.035 * S(hipY - 0.8, hipY + 0.3, Rf[i * 3 + 1]) + 0.012
            rad[i] = Math.max(avg, rad0[i] - press)
          }
      }
    }
    // 2. round, flare, folds / pleats
    const pos = new Float32Array(nk * 3)
    for (let j = 0; j < nRows; j++) {
      let rowMax = 0
      for (let k = 0; k < cols; k++) rowMax = Math.max(rowMax, rad[j * cols + k])
      // rows hang LEVEL below the seat: the helper's morphs (leg length,
      // hips) drag its sides several cm below its front, and a hem cut at a
      // reference height came out pointed at both hips. The waist keeps the
      // helper's contour; from the seat down each row settles to its mean.
      let rowY = 0
      for (let k = 0; k < cols; k++) rowY += Pm[(j * cols + k) * 3 + 1]
      rowY /= cols
      const level = S(0.1, 1.4, hipY - ys[j])
      for (let k = 0; k < cols; k++) {
        const i = j * cols + k
        const depth = Math.max(0, hipY - Rf[i * 3 + 1])
        const dk = Math.min(1, depth / len)
        let r = rad[i]
        r += style.round * S(0, 1.6, depth) * Math.max(0, rowMax * 0.86 - r)
        const th = (k / cols) * Math.PI * 2
        // (the helper is already wide at the sides — an A-pose straddle —
        // so the flare goes mostly front and back)
        r += style.flare * depth * (0.45 + 0.55 * Math.abs(Math.cos(ang[i])))
        // pipe folds wander down the skirt (their phase drifts slowly)
        if (style.folds && style.count) {
          const wob = 0.35 * noise3(Math.cos(th) * 1.3, Rf[i * 3 + 1] * 0.22, Math.sin(th) * 1.3)
          const a = style.folds * S(0.2, 2.2, depth) * (0.55 + 0.45 * dk)
          const f = foldRidge((th / (Math.PI * 2)) * style.count + wob)
          r += a * (f + 0.3) * (0.75 + 0.5 * noise3(th * 2.1, depth * 0.4, 3))
        }
        if (style.pleats && style.pleatDepth) {
          const fade = 1 - S((style.pleatFade || 99) * 0.4, style.pleatFade || 99, depth)
          const open = S(-0.25, 0.7, depth)
          const pl = knifePleat((k / cols) * style.pleats)
          r += style.pleatDepth * pl * open * fade * (0.8 + 0.4 * dk)
        }
        let a = ang[i]
        // a coat's front edges (the opening below: the two cells either side
        // of the centre) are drawn together and the wearer's left laps over
        // the right — a straight closed front, not a dark gap
        if (style.open && Rf[i * 3 + 1] < hipY + 0.6) {
          const w = S(hipY + 0.6, hipY + 0.2, Rf[i * 3 + 1])
          const step = (Math.PI * 2) / cols
          if (k === 1) {
            a -= step * 0.92 * w
            r += 0.03 * w
          } else if (k === cols - 1) a += step * 0.92 * w
        }
        pos[i * 3] = Math.sin(a) * r
        pos[i * 3 + 1] = Pm[i * 3 + 1] + (rowY - Pm[i * 3 + 1]) * level
        pos[i * 3 + 2] = cz + Math.cos(a) * r
      }
    }
    // 3. openings: side slits (qipao), an open front (coat tails)
    const half = Math.PI / cols
    const opening = (j: number, k: number) => {
      const th = ((k + 0.5) / cols) * Math.PI * 2
      const y = ys[j + 1]
      if (style.slit !== undefined && y < style.slit) {
        for (const s of [Math.PI / 2, (Math.PI * 3) / 2])
          if (Math.abs(th - s) < half * 1.2) return true
      }
      if (style.open && y < hipY + 0.6) {
        // (one straight split down the centre: the old V widened cell by
        // cell into a staircase edge)
        const d = Math.min(th, Math.PI * 2 - th)
        if (d < half * 1.2) return true
      }
      return false
    }
    const index0 = gridTris(nRows, cols, opening)
    const inMesh = new Uint8Array(nk)
    for (let t = 0; t < index0.length; t++) inMesh[index0[t]] = 1
    const loops = boundaryLoops(index0, nk).filter((lp) => {
      let s = 0
      for (const v of lp) s += Rf[v * 3 + 1]
      return s / lp.length < yTop - 0.4
    })
    const rim = rollRim(pos, index0, loops, 0.03, 3, 0.08)
    const tot = nk + rim.src.length
    const fpos = new Float32Array(tot * 3)
    fpos.set(pos)
    fpos.set(rim.pos, nk * 3)
    const index = new Uint32Array(index0.length + rim.index.length)
    index.set(index0)
    index.set(rim.index, index0.length)
    // distance to the hem / slit / opening edges over the grid (chamfer)
    const edgeD = new Float32Array(nk).fill(15)
    for (const lp of loops) for (const v of lp) edgeD[v] = 0
    const arc = new Float32Array(nRows)
    for (let j = 0; j < nRows; j++) {
      let s = 0
      for (let k = 0; k < cols; k++)
        s += Math.hypot(Rf[(j * cols + k) * 3], Rf[(j * cols + k) * 3 + 2] - H.zc)
      arc[j] = ((Math.PI * 2) / cols) * (s / cols)
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let jj = 0; jj < nRows; jj++) {
        const j = pass === 1 ? nRows - 1 - jj : jj
        for (let kk = 0; kk < cols * 2; kk++) {
          const k = pass === 1 ? (cols * 2 - 1 - kk) % cols : kk % cols
          const i = j * cols + k
          if (!inMesh[i]) continue
          let d = edgeD[i]
          const qa = j * cols + ((k + 1) % cols)
          const qb = j * cols + ((k + cols - 1) % cols)
          if (inMesh[qa]) d = Math.min(d, edgeD[qa] + arc[j])
          if (inMesh[qb]) d = Math.min(d, edgeD[qb] + arc[j])
          if (j > 0 && inMesh[i - cols]) d = Math.min(d, edgeD[i - cols] + dyRow)
          if (j + 1 < nRows && inMesh[i + cols]) d = Math.min(d, edgeD[i + cols] + dyRow)
          edgeD[i] = d
        }
      }
    }
    const fref = new Float32Array(tot * 3)
    const fcloth = new Float32Array(tot * 4)
    const ffold = new Float32Array(tot * 4)
    const fkind = new Float32Array(tot * 2)
    const fsi = new Uint16Array(tot * 4)
    const fsw = new Float32Array(tot * 4)
    // skin: the helper's weights at each sample (top 4)
    const si0 = new Uint16Array(nk * 4)
    const sw0 = new Float32Array(nk * 4)
    const sk = new SkinAcc()
    for (let i = 0; i < nk; i++) {
      sk.clear()
      for (let q = 0; q < 3; q++) {
        const v = smp.ids[i * 3 + q]
        const wq = smp.w[i * 3 + q]
        if (!wq) continue
        for (let c = 0; c < 4; c++) {
          const sw = part.fineSkinWeight[v * 4 + c]
          if (sw) sk.add(part.fineSkinIndex[v * 4 + c], sw * wq)
        }
      }
      sk.top4(si0, sw0, i * 4)
    }
    for (let k = 0; k < tot; k++) {
      const s = k < nk ? k : rim.src[k - nk]
      fref.set(Rf.subarray(s * 3, s * 3 + 3), k * 3)
      fsi.set(si0.subarray(s * 4, s * 4 + 4), k * 4)
      fsw.set(sw0.subarray(s * 4, s * 4 + 4), k * 4)
      const y = Rf[s * 3 + 1]
      let th = ((s % cols) / cols) * Math.PI * 2
      if (th > Math.PI) th -= Math.PI * 2
      const dTop = yTop - y
      const dE = k >= nk ? 0 : edgeD[s]
      const nearTop = dTop < dE
      fcloth[k * 4] = Math.min(15, Math.max(0, nearTop ? dTop : dE))
      fcloth[k * 4 + 1] = 15
      fcloth[k * 4 + 2] = th * 1.5
      // (the shader's fine drop-fold ripples, ~23 round the skirt: at full
      // strength they striped silk skirts top to hem; the pipe folds are geometry)
      fcloth[k * 4 + 3] = 0.3 * S(0.3, 2.5, hipY - y)
      fkind[k * 2] = nearTop ? EDGE.plain : EDGE.hem
      ffold[k * 4] = -y
      ffold[k * 4 + 2] = th * 1.5
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(triNormals(fpos, index, tot), 3))
    g.setAttribute('aRef', new THREE.BufferAttribute(fref, 3))
    g.setAttribute('aCloth', new THREE.BufferAttribute(fcloth, 4))
    g.setAttribute('aFold', new THREE.BufferAttribute(ffold, 4))
    g.setAttribute('aKind', new THREE.BufferAttribute(fkind, 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fsi, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fsw, 4))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.computeBoundingSphere()
    this.skirtMat ||= createFabricMaterial()
    const mesh = new THREE.SkinnedMesh(g, this.skirtMat.material)
    // follow() carries it on the skirt helper (kept live while a skirt is
    // worn): each sample rides its two heaviest source vertices
    const fa = new Uint32Array(nk)
    const fb = new Uint32Array(nk)
    const ft = new Float32Array(nk)
    for (let i = 0; i < nk; i++) {
      let q0 = 0
      for (let q = 1; q < 3; q++) if (smp.w[i * 3 + q] > smp.w[i * 3 + q0]) q0 = q
      let q1 = (q0 + 1) % 3
      const q2 = (q0 + 2) % 3
      if (smp.w[i * 3 + q2] > smp.w[i * 3 + q1]) q1 = q2
      const w0 = smp.w[i * 3 + q0]
      const w1 = smp.w[i * 3 + q1]
      fa[i] = smp.ids[i * 3 + q0]
      fb[i] = smp.ids[i * 3 + q1]
      ft[i] = w1 / (w0 + w1 || 1)
    }
    mesh.userData.follow = {
      cut: { a: fa, b: fb, t: ft },
      src: Uint32Array.from(rim.src),
      base: fpos.slice(),
      rest: P.slice(),
      part: 'skirt'
    } satisfies ShellFollow
    this.body.trackSkirt = true
    mesh.name = 'garment-skirt'
    mesh.castShadow = true
    mesh.customDepthMaterial = FABRIC_DEPTH
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.body.rig.add(mesh)
    // what hangs free below the hips swings on cloth bones (else: body skin)
    if (
      !this.rigCloth('skirt', id, mesh, {
        pos: fpos,
        ref: fref,
        skinIndex: fsi,
        skinWeight: fsw,
        nk
      })
    )
      mesh.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    return mesh
  }

  // ── Cloth bones (clothDynamics.ts) ──────────────────────────────────────
  /**
   * Chains on the skirt's own rest geometry; the cloth bones appended to a
   * skeleton of the garment's own (the body's bones first, so the bound
   * vertices' indices just point past them); the bound vertices re-skinned
   * to them. False when the garment has nothing hanging free.
   */
  private rigCloth(
    owner: string,
    id: string,
    mesh: THREE.SkinnedMesh,
    g: {
      pos: Float32Array
      ref: Float32Array
      skinIndex: Uint16Array
      skinWeight: Float32Array
      nk: number
    },
    /**
     * A garment rigged off the vertical (a sleeve): its own chain frame —
     * `ref` is then a VIRTUAL tube (angle round the sleeve, depth along it),
     * rootY / hemY / axis in that frame — and each joint's rest plumb line.
     */
    frame?: {
      rootY: number
      hemY: number
      axis: [number, number]
      restDown: (rig: ClothRig) => Float32Array
    }
  ) {
    this.disposeCloth(owner)
    const spec = clothSpecFor(id)
    if (!spec) return false
    const t0 = performance.now()
    const A = this.body.asset
    const boneIdx = (name: string) => A.bones.findIndex((b) => b.name === name)
    const hip = A.bones[boneIdx('upperleg01.L')]
    if (!hip) return false
    const count = g.pos.length / 3
    // the hem (reference) and the axis the chains go round
    let hemY = Infinity
    let zc = 0
    for (let k = 0; k < g.nk; k++) {
      hemY = Math.min(hemY, g.ref[k * 3 + 1])
      zc += g.ref[k * 3 + 2]
    }
    zc /= g.nk || 1
    const extra: number[] = []
    for (const sfx of ['.L', '.R'])
      for (const k of LIMB_CAPSULES) extra.push(boneIdx(k.a + sfx), boneIdx(k.b + sfx))
    const rig = buildClothRig({
      pos: g.pos,
      ref: g.ref,
      skinIndex: g.skinIndex,
      skinWeight: g.skinWeight,
      count,
      anchorCount: g.nk,
      // the chains start a little below the hip joints, where the cloth
      // leaves the hips and starts to hang
      rootY: frame ? frame.rootY : A.base[hip.head * 3 + 1] - 0.2,
      hemY: frame ? frame.hemY : hemY,
      axis: frame ? frame.axis : [0, zc],
      chains: spec.chains,
      spacing: spec.spacing,
      extraBones: extra.filter((b) => b >= 0)
    })
    if (!rig) return false
    const radii: [number, number][] = []
    // (a sleeve wraps its own forearm and hand: only the legs stop its swing —
    // a bag flung round a capsule it hangs from would stay hooked on it)
    // (a skirt: the legs and forearms — the hand capsule, resting on the
    // thigh in most poses, flicked the hem out in a curl at each hand)
    const capParts = frame ? new Set(['leg']) : new Set(['leg', 'forearm'])
    const caps = this.limbCapsules(rig, null, radii, capParts)
    const dyn = new ClothDynamics(rig, {
      feel: spec.feel,
      colliders: caps,
      restDown: frame?.restDown(rig)
    })
    // the skeleton: the body's bones (their bind inverses copied each frame:
    // a reshape re-fits them), then the cloth bones — not in the scene graph,
    // simulate() writes their world matrices directly
    const nb = this.body.bones.length
    const bones = Array.from({ length: rig.bones }, (_, k) => {
      const b = new THREE.Bone()
      b.name = 'cloth' + k
      b.matrixAutoUpdate = false
      b.matrixWorldAutoUpdate = false
      return b
    })
    // (a cloth bone's inverse is the bind matrix's: simulate() then hands it
    // W · M, its rig-space skin matrix M carried into the world)
    const bindMatrix = this.body.meshes.get('body')?.bindMatrix || new THREE.Matrix4()
    const bindInv = bindMatrix.clone().invert()
    const skeleton = new THREE.Skeleton(
      [...this.body.bones, ...bones],
      [
        ...this.body.skeleton.boneInverses.map((m) => m.clone()),
        ...bones.map(() => bindInv.clone())
      ]
    )
    const si = (mesh.geometry.attributes.skinIndex as THREE.BufferAttribute).array as Uint16Array
    const sw = (mesh.geometry.attributes.skinWeight as THREE.BufferAttribute).array as Float32Array
    const skin0 = { index: si.slice(), weight: sw.slice() }
    for (let v = 0; v < count; v++) {
      if (!rig.bound[v]) continue
      for (let q = 0; q < 4; q++) {
        si[v * 4 + q] = nb + rig.bindIndex[v * 4 + q]
        sw[v * 4 + q] = rig.bindWeight[v * 4 + q]
      }
    }
    mesh.geometry.attributes.skinIndex.needsUpdate = true
    mesh.geometry.attributes.skinWeight.needsUpdate = true
    mesh.bind(skeleton, bindMatrix)
    const c: ClothState = {
      rig,
      dyn,
      mesh,
      skeleton,
      bones,
      nb,
      slotBones: Array.from(rig.body, (b) => this.body.bones[b]),
      mats: new Float32Array(rig.body.length * 12),
      radii,
      restNow: Float32Array.from(rig.rest),
      skin0,
      capParts
    }
    this.cloths.set(owner, c)
    // bones at their goals before the first frame
    this.slotMats(c)
    dyn.pose(c.mats)
    this.writeClothBones(c)
    const st = this.clothStats
    st.build = performance.now() - t0
    st.chains = st.joints = st.bones = 0
    for (const k of this.cloths.values()) {
      st.chains += k.rig.chains
      st.joints += k.rig.chains * k.rig.joints
      st.bones += k.rig.bones
    }
    return true
  }

  /**
   * The limb capsules (thigh, calf, forearm, hand per side) at today's rest
   * joints; radii fitted to the limbs' surface (or reused: a live reshape).
   */
  private limbCapsules(
    rig: ClothRig,
    radii: [number, number][] | null,
    outRadii?: [number, number][],
    parts?: ReadonlySet<string>
  ): ClothCapsule[] {
    const part = this.body.parts.get('body')
    if (!part) return []
    const A = this.body.asset
    const slots = Array.from(rig.body)
    const slot = (name: string) => slots.indexOf(A.bones.findIndex((b) => b.name === name))
    const r = radii ? null : this.refSpace(part)
    const P = part.finePos
    const caps: ClothCapsule[] = []
    // each limb's surface points per side, in one pass (PERF: the body has
    // tens of thousands of fine vertices)
    const pts: Record<string, number[]> = {}
    if (r) {
      for (const k of ['leg', 'forearm', 'hand']) for (const s of ['.L', '.R']) pts[k + s] = []
      for (let i = 0; i < r.n; i++) {
        const s = P[i * 3] > 0 ? '.L' : '.R'
        const k =
          r.g.leg[i] > 0.5
            ? 'leg'
            : r.g.hand[i] > 0.5
              ? 'hand'
              : r.g.arm[i] > 0.5 && r.farm[i] > 0.5
                ? 'forearm'
                : ''
        if (k) pts[k + s].push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
      }
    }
    for (const sx of [1, -1]) {
      const sfx = sx > 0 ? '.L' : '.R'
      for (const k of LIMB_CAPSULES) {
        if (parts && !parts.has(k.part)) continue
        const a = this.body.boneHead(k.a + sfx, new THREE.Vector3()).toArray() as CV3
        const b = (
          k.tail
            ? this.body.boneTail(k.b + sfx, new THREE.Vector3())
            : this.body.boneHead(k.b + sfx, new THREE.Vector3())
        ).toArray() as CV3
        const sa = slot(k.a + sfx)
        const sb = slot(k.b + sfx)
        if (sa < 0 || sb < 0) continue
        let rr: [number, number]
        if (radii) rr = radii[caps.length] || [0.4, 0.3]
        else {
          // (near the max: a limb isn't round, and the fit only limits a
          // swing — it can't push the rest drape)
          const f = fitCapsule(pts[k.part + sfx] || [], a, b, 0.98)
          rr = [f.ra, f.rb]
          outRadii?.push(rr)
        }
        // (a little standoff for the cloth; never more than the goal's own
        // clearance — clothDynamics fits that per joint)
        caps.push({ a, b, ra: rr[0], rb: rr[1], slotA: sa, slotB: sb, pad: 0.08 })
      }
    }
    return caps
  }

  private bm = new THREE.Matrix4()
  private wInv = new THREE.Matrix4()

  /** The slot bones' rig-space skin matrices (as the GPU skins the shell). */
  private slotMats(c: ClothState) {
    const mesh = c.mesh
    mesh.updateWorldMatrix(true, false)
    this.wInv.copy(mesh.matrixWorld).invert()
    const inv = this.body.skeleton.boneInverses
    const bm = this.bm
    const M = c.mats
    for (let s = 0; s < c.slotBones.length; s++) {
      const bone = c.slotBones[s]
      bone.updateWorldMatrix(true, false)
      bm.multiplyMatrices(bone.matrixWorld, inv[c.rig.body[s]])
      bm.premultiply(this.wInv).multiply(mesh.bindMatrix)
      const e = bm.elements
      const o = s * 12
      M[o] = e[0]
      M[o + 1] = e[4]
      M[o + 2] = e[8]
      M[o + 3] = e[12]
      M[o + 4] = e[1]
      M[o + 5] = e[5]
      M[o + 6] = e[9]
      M[o + 7] = e[13]
      M[o + 8] = e[2]
      M[o + 9] = e[6]
      M[o + 10] = e[10]
      M[o + 11] = e[14]
    }
  }

  /** The cloth bones' world matrices from the solver's rig-space skin matrices. */
  private writeClothBones(c: ClothState) {
    // the body's bind inverses (re-fitted on every reshape) for its bones
    const inv = this.body.skeleton.boneInverses
    const own = c.skeleton.boneInverses
    for (let i = 0; i < c.nb; i++) own[i].copy(inv[i])
    const W = c.mesh.matrixWorld
    const O = c.dyn.out
    const m = this.bm
    for (let k = 0; k < c.bones.length; k++) {
      const o = k * 12
      m.set(
        O[o],
        O[o + 1],
        O[o + 2],
        O[o + 3],
        O[o + 4],
        O[o + 5],
        O[o + 6],
        O[o + 7],
        O[o + 8],
        O[o + 9],
        O[o + 10],
        O[o + 11],
        0,
        0,
        0,
        1
      )
      // world = W · M (its bone inverse is bind⁻¹: the shader applies bind,
      // then W · M · bind⁻¹, then the attached-mode bindMatrixInverse W⁻¹,
      // then W again — so the vertex lands at W · M · v)
      c.bones[k].matrixWorld.multiplyMatrices(W, m)
    }
  }

  /**
   * Per frame, after the rig is posed (HumanStage.loop): step the cloth bones
   * against the body and the camera's turn (springFrame.ts), so skirts fling
   * out and trail when the figure is spun, sway on pose changes and settle.
   */
  simulate(dt: number, turn?: ClothTurn | null) {
    if (!this.cloths.size) return
    const t0 = performance.now()
    for (const c of this.cloths.values()) {
      this.slotMats(c)
      c.dyn.step(dt, c.mats, turn)
      this.writeClothBones(c)
    }
    this.clothStats.sim = this.clothStats.sim * 0.9 + (performance.now() - t0) * 0.1
  }

  /** Snap the cloth onto the pose (an instant pose change: no swing). */
  resetCloth() {
    for (const c of this.cloths.values()) c.dyn.reset()
  }

  /** The skirt's spring solver (debugging / screenshots), or null. */
  get clothDynamics() {
    return this.cloths.get('skirt')?.dyn ?? null
  }

  /** Every cloth-bone solver by owner (tests / debugging). */
  get clothRigs(): ReadonlyMap<string, { dyn: ClothDynamics; rig: ClothRig }> {
    return this.cloths
  }

  /** Drop one owner's rig (or all of them). */
  private disposeCloth(owner?: string) {
    for (const [k, c] of [...this.cloths]) {
      if (owner && k !== owner) continue
      c.skeleton.dispose()
      this.cloths.delete(k)
    }
    const st = this.clothStats
    st.chains = st.joints = st.bones = 0
    for (const c of this.cloths.values()) {
      st.chains += c.rig.chains
      st.joints += c.rig.chains * c.rig.joints
      st.bones += c.rig.bones
    }
    if (!this.cloths.size) st.sim = 0
  }

  // ── Hanfu wide sleeves + sash (built on the POSED arm) ─────────────────
  /**
   * Each bone's rig-space skin matrix (rest → posed) for a pose, by plain FK
   * on the rest joints (bones are world-aligned at rest; poses.ts gives the
   * local rotations) — what the stage will show once the pose has settled.
   */
  private poseMats(poseId: string) {
    const def = POSE_BY_ID.get(poseId) || POSE_BY_ID.get('relaxed')
    const A = this.body.asset
    const head = (i: number) => this.body.jointPos(A.bones[i].head, new THREE.Vector3())
    const dirs = new Map<string, THREE.Vector3>()
    A.bones.forEach((b, i) => {
      const d = this.body.jointPos(b.tail, new THREE.Vector3()).sub(head(i))
      if (d.lengthSq() > 1e-10) dirs.set(b.name, d.normalize())
    })
    const q = def ? poseQuaternions(poseOps(def), (n) => dirs.get(n) || null) : new Map()
    const W: THREE.Matrix4[] = []
    const S = new Map<string, THREE.Matrix4>()
    const R = new THREE.Matrix4()
    A.bones.forEach((b, i) => {
      const h = head(i)
      const t = b.parent >= 0 ? h.clone().sub(head(b.parent)) : h
      const local = new THREE.Matrix4().makeTranslation(t.x, t.y, t.z)
      const qb = q.get(b.name)
      if (qb) local.multiply(R.makeRotationFromQuaternion(qb))
      W[i] = b.parent >= 0 ? W[b.parent].clone().multiply(local) : local
      S.set(b.name, W[i].clone().multiply(new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)))
    })
    return S
  }

  private sleeveMat: FabricMaterial | null = null
  private sleeveMeshes: THREE.SkinnedMesh[] = []
  private sleeveKey = ''
  private sashMesh: THREE.SkinnedMesh | null = null
  private collarMesh: THREE.SkinnedMesh | null = null
  private collarMat: FabricMaterial | null = null

  /**
   * The 交领 collar band as its own ribbon (constant width W): centre lines
   * in REFERENCE space — the ring round the back of the neck, the right
   * (under) lapel down to where it passes under, and the wearer's LEFT lapel
   * (右衽) straight across the chest to the right side at the sash — each
   * sample projected onto the draped robe (an inverse-distance blend of the
   * nearest shell vertices by reference position) a couple of mm out, the
   * under lapel lower than the top one. The lapel lines ARE the robe's own
   * neckline edges (OPENINGS.cross): no gap, no island. Skinned like the
   * shell vertex beneath each sample.
   */
  private buildCollarBand(part: SurfacePart, top: string) {
    const layer = this.layers.get('top')
    const prep = this.prepared.get(top)
    if (!layer || !prep) return null
    const r = this.refSpace(part)
    const geo0 = layer.mesh.geometry
    const SP = geo0.attributes.position.array as Float32Array
    const SN = geo0.attributes.normal.array as Float32Array
    const SI = geo0.attributes.skinIndex.array as Uint16Array
    const SW = geo0.attributes.skinWeight.array as Float32Array
    const cut = prep.cut
    const R = prep.ref
    const o = OPENINGS.cross as NonNullable<(typeof OPENINGS)['cross']>
    const qipao = top === 'qipao'
    const W = qipao ? 0.08 : top === 'ruqun' ? 0.42 : 0.5
    const ny = r.L.neck.y
    const yV = ny - o.depth
    // (the top lapel's band runs on under the sash: its end never shows)
    const yEnd = r.L.hipY + 1.15
    // laid on the shell's own triangles (closest point, in reference space;
    // the front as an (x, y) height field): the old nearest-four-vertices
    // blend left the band's edges ragged, holed and standing off the chest
    const loc = shellLocator(
      R,
      cut.index,
      (k) => R[k * 3 + 1] > yEnd - 0.8 && r.g.hand[cut.a[k]] < 0.5,
      (k) => R[k * 3 + 2] > r.zMid[cut.a[k]] + 0.05
    )
    const strips: {
      pos: number[]
      ref: number[]
      nrm: number[]
      si: number[]
      sw: number[]
      /** The shell vertex each sample rides (follow()). */
      ks: number[]
      rows: number
      cols: number
    }[] = []
    const ACROSS = 5
    const strip = (
      N: number,
      at: (t: number, s: number) => [number, number, number],
      front: boolean,
      lift: number
    ) => {
      const pos: number[] = []
      const ref: number[] = []
      const nrm: number[] = []
      const si: number[] = []
      const sw: number[] = []
      const ks: number[] = []
      for (let j = 0; j <= N; j++)
        for (let a = 0; a < ACROSS; a++) {
          const q = at(j / N, a / (ACROSS - 1))
          const h = loc(q[0], q[1], q[2], front)
          const p = [0, 0, 0]
          const n = [0, 0, 0]
          const acc = new Map<number, number>()
          for (let c = 0; c < 3; c++) {
            const v = h.v[c]
            const w = h.w[c]
            for (let d = 0; d < 3; d++) {
              p[d] += SP[v * 3 + d] * w
              n[d] += SN[v * 3 + d] * w
            }
            for (let e = 0; e < 4; e++) {
              const sv = SW[v * 4 + e] * w
              if (sv > 0) acc.set(SI[v * 4 + e], (acc.get(SI[v * 4 + e]) || 0) + sv)
            }
          }
          const nl = Math.hypot(n[0], n[1], n[2]) || 1
          for (let d = 0; d < 3; d++) {
            n[d] /= nl
            pos.push(p[d] + n[d] * lift)
            nrm.push(n[d])
          }
          ref.push(q[0], q[1], q[2])
          ks.push(h.k)
          const best = [...acc].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4)
          const tot = best.reduce((x, [, w]) => x + w, 0) || 1
          for (let e = 0; e < 4; e++) {
            si.push(best[e] ? best[e][0] : 0)
            sw.push(best[e] ? best[e][1] / tot : 0)
          }
        }
      strips.push({ pos, ref, nrm, si, sw, ks, rows: N + 1, cols: ACROSS })
    }
    const yTop = ny + 0.02
    if (qipao) {
      // the qipao's piping along its 大襟: a quarter ellipse from the collar's
      // centre front across to the right armpit (a coverage band this thin
      // came out broken, with islands)
      const ey0 = ny - 0.35
      const ay = r.L.armpitY - 0.35
      strip(
        40,
        (t, s) => {
          const th = t * Math.PI * 0.45
          const x = -1.35 * Math.sin(th)
          const y = ay + (ey0 - ay) * Math.cos(th)
          const nx = x / 1.35 ** 2
          const nyy = (y - ay) / (ey0 - ay) ** 2
          const l = Math.hypot(nx, nyy) || 1
          const d = (s - 0.5) * W
          return [x + (nx / l) * d, y + (nyy / l) * d, 1]
        },
        true,
        0.014
      )
    } else {
      // the wearer's LEFT lapel: its edge x = x0 + kPos (y − yV), neck → under
      // the sash (crossing to the right side: the "y"), the band on the covered
      // (+x) side
      const kp = o.kPos
      const nP = Math.hypot(1, kp)
      strip(
        56,
        (t, s) => {
          const y = yTop + (yEnd - yTop) * t
          const x = o.x0 + kp * (y - yV)
          const d = -0.05 + (W + 0.05) * s
          return [x + d / nP, y - (d * kp) / nP, 1]
        },
        true,
        // (clear of the robe's rolled neckline edge beneath, which poked
        // through the band's inner edge as dark specks)
        0.045
      )
      // the RIGHT (under) lapel: x = x0 − kNeg (y − yV), neck → where it
      // passes under; the band on its covered (−x) side, a little lower
      const kn = o.kNeg
      const nN = Math.hypot(1, kn)
      strip(
        18,
        (t, s) => {
          const y = yTop + (yV - 0.12 - yTop) * t
          const x = o.x0 - kn * (y - yV)
          const d = -0.05 + (W + 0.05) * s
          return [x - d / nN, y - (d * kn) / nN, 1]
        },
        true,
        0.016
      )
      // the ring round the back of the neck: the robe's neckline ellipse, widened
      strip(
        36,
        (t, s) => {
          const th = Math.PI * 0.5 + Math.PI * t
          const g = -0.03 + (W + 0.03) * s
          return [Math.sin(th) * (0.62 + g), ny + 0.04 - g * 0.55, 0.12 + Math.cos(th) * (0.42 + g)]
        },
        false,
        0.03
      )
    }
    let nv = 0
    for (const st of strips) nv += st.rows * st.cols
    const pos = new Float32Array(nv * 3)
    const ref = new Float32Array(nv * 3)
    const nrm = new Float32Array(nv * 3)
    const si = new Uint16Array(nv * 4)
    const sw = new Float32Array(nv * 4)
    const cl = new Float32Array(nv * 4)
    const idx: number[] = []
    let base = 0
    for (const st of strips) {
      pos.set(st.pos, base * 3)
      ref.set(st.ref, base * 3)
      nrm.set(st.nrm, base * 3)
      si.set(st.si, base * 4)
      sw.set(st.sw, base * 4)
      // wound to face out of the shell (the under lapel runs the other way
      // round: seen from its back it shaded as dark lining)
      let facing = 0
      for (let j = 0; j + 1 < st.rows; j++)
        for (let a = 0; a + 1 < st.cols; a++) {
          const v = j * st.cols + a
          const P = st.pos
          const e1 = [0, 1, 2].map((c) => P[(v + st.cols) * 3 + c] - P[v * 3 + c])
          const e2 = [0, 1, 2].map((c) => P[(v + 1) * 3 + c] - P[v * 3 + c])
          const cx = e1[1] * e2[2] - e1[2] * e2[1]
          const cy = e1[2] * e2[0] - e1[0] * e2[2]
          const cz = e1[0] * e2[1] - e1[1] * e2[0]
          facing += cx * st.nrm[v * 3] + cy * st.nrm[v * 3 + 1] + cz * st.nrm[v * 3 + 2]
        }
      const flip = facing < 0
      for (let j = 0; j < st.rows; j++)
        for (let a = 0; a < st.cols; a++) {
          const v = base + j * st.cols + a
          const sa = a / (st.cols - 1)
          cl[v * 4] = Math.min(sa, 1 - sa) * W
          cl[v * 4 + 1] = 15
          cl[v * 4 + 2] = j * 0.1
          if (j + 1 < st.rows && a + 1 < st.cols) {
            const v2 = v + st.cols
            if (flip) idx.push(v, v + 1, v2, v + 1, v2 + 1, v2)
            else idx.push(v, v2, v + 1, v + 1, v2, v2 + 1)
          }
        }
      base += st.rows * st.cols
    }
    const index0 = Uint32Array.from(idx)
    const rim = rollRim(pos, index0, boundaryLoops(index0, nv), 0.014, 3, 0.03)
    const tot = nv + rim.src.length
    const fpos = new Float32Array(tot * 3)
    fpos.set(pos)
    fpos.set(rim.pos, nv * 3)
    const index = new Uint32Array(index0.length + rim.index.length)
    index.set(index0)
    index.set(rim.index, index0.length)
    const fref = new Float32Array(tot * 3)
    const fcl = new Float32Array(tot * 4)
    const fsi = new Uint16Array(tot * 4)
    const fsw = new Float32Array(tot * 4)
    const fkind = new Float32Array(tot * 2)
    for (let v = 0; v < tot; v++) {
      const s0 = v < nv ? v : rim.src[v - nv]
      fref.set(ref.subarray(s0 * 3, s0 * 3 + 3), v * 3)
      fcl.set(cl.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      if (v >= nv) fcl[v * 4] = 0
      fsi.set(si.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      fsw.set(sw.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      fkind[v * 2] = EDGE.plain
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    // the band shades like the cloth it lies on (its own thin-strip normals
    // read as paper); the rolled edges keep theirs
    const fnrm = triNormals(fpos, index, tot)
    fnrm.set(nrm)
    geo.setAttribute('normal', new THREE.BufferAttribute(fnrm, 3))
    geo.setAttribute('aRef', new THREE.BufferAttribute(fref, 3))
    geo.setAttribute('aCloth', new THREE.BufferAttribute(fcl, 4))
    geo.setAttribute('aFold', new THREE.BufferAttribute(new Float32Array(tot * 4), 4))
    geo.setAttribute('aKind', new THREE.BufferAttribute(fkind, 2))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fsi, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fsw, 4))
    geo.setIndex(new THREE.BufferAttribute(index, 1))
    geo.computeBoundingSphere()
    const mesh = new THREE.SkinnedMesh(geo, (this.collarMat as FabricMaterial).material)
    mesh.name = 'cloth-collar'
    mesh.castShadow = true
    mesh.customDepthMaterial = FABRIC_DEPTH
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    const sf = layer.mesh.userData.follow as ShellFollow | undefined
    if (sf)
      mesh.userData.follow = ribbonFollow(
        sf,
        strips.flatMap((st) => st.ks),
        rim.src,
        fpos
      )
    this.body.rig.add(mesh)
    mesh.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    return mesh
  }

  private lapelMesh: THREE.SkinnedMesh | null = null
  private lapelMat: FabricMaterial | null = null
  private buttonMesh: THREE.SkinnedMesh | null = null
  private buttonMat: THREE.MeshPhysicalMaterial | null = null
  private lapelKey = ''

  private disposeLapels() {
    for (const m of [this.lapelMesh, this.buttonMesh]) {
      if (!m) continue
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.lapelMesh = null
    this.buttonMesh = null
  }

  /** The tailored tops' lapels + collar ribbon and buttons (after the top layer). */
  private updateLapels(st: Human3DState, part: SurfacePart) {
    const o = st.outfit
    const lap = LAPELS[o.top]
    // (the top shell's own geometry: it is re-draped when a layer beneath
    // changes too, under the same layer key)
    const shell = this.layers.get('top')?.mesh.geometry.uuid
    const key = lap ? `${o.top}|${this.body.version}|${shell}` : ''
    if (key !== this.lapelKey) {
      this.lapelKey = key
      this.disposeLapels()
      if (lap) {
        this.lapelMat ||= createFabricMaterial()
        this.buttonMat ||= new THREE.MeshPhysicalMaterial({
          roughness: 0.3,
          clearcoat: 0.8,
          clearcoatRoughness: 0.18,
          sheen: 0
        })
        const built = this.buildLapels(part, o.top, lap)
        this.lapelMesh = built?.lapels || null
        this.buttonMesh = built?.buttons || null
      }
    }
    const spec = lap ? topSpec(o.top) : null
    if (spec) this.lapelMat?.setLook(this.lookFor(spec, st))
    // horn buttons in a deep tone of the cloth (navy → near black, camel → brown)
    if (lap) this.buttonMat?.color.set(o.topColor).lerp(new THREE.Color('#1e130c'), 0.74)
  }

  /**
   * The blazer's / coat's notched lapels and collar as their own ribbon
   * (cloth-lapels), built the way the hanfu collar band is: explicit lines in
   * REFERENCE space, every sample carried onto the draped top — here through
   * the shell's own triangles (piecewise-linear in reference space, so the
   * leaf lies parallel to the cloth with no blend bias at the cut edge) —
   * and lifted off it. The lapels' roll lines ARE the jacket's V edges
   * (OPENINGS.jacket) and the collar's is the shell's own neckline loop, so
   * no gap or island shows. Across the roll: a soft fold (tucked under at
   * the cut edge), then the flat leaf; each lapel tapers from its point to
   * nothing at the break; the lapel tops and the collar ends are cut on
   * slants a notch apart (the gorge). The leaf copies the shell's normal
   * (cream reads as the jacket's own tone, not grey paper); every vertex is
   * skinned like the cloth beneath it (its triangle's weights, blended) and
   * followed with it. Buttons at the break (blazer) / a double-breasted pair
   * over the belt (coat; its break hides under the belt).
   */
  private buildLapels(part: SurfacePart, top: string, spec: LapelSpec) {
    const layer = this.layers.get('top')
    const prep = this.prepared.get(top)
    const sf = layer?.mesh.userData.follow as ShellFollow | undefined
    if (!layer || !prep || !sf) return null
    const r = this.refSpace(part)
    const geo0 = layer.mesh.geometry
    const SP = geo0.attributes.position.array as Float32Array
    const SN = geo0.attributes.normal.array as Float32Array
    const SI = geo0.attributes.skinIndex.array as Uint16Array
    const SW = geo0.attributes.skinWeight.array as Float32Array
    const cut = prep.cut
    const nk = cut.a.length
    const R = prep.ref
    const op = OPENINGS.jacket as NonNullable<(typeof OPENINGS)['jacket']>
    const ny = r.L.neck.y
    const yV = ny - op.depth
    const kk = op.kPos
    const nP = Math.hypot(1, kk)

    // ── the shell's triangles round the neck + chest, gridded (reference) ──
    const G = 0.1
    const cell = (v: number) => Math.floor(v / G) + 512
    const use = new Uint8Array(nk)
    const front = new Uint8Array(nk)
    for (let k = 0; k < nk; k++) {
      const y = R[k * 3 + 1]
      const fa = cut.a[k]
      // (not by arm weight: the clavicle counts as arm and that holed the
      // shoulder top — walks snapped to the holes' edges)
      if (y < yV - 1.2 || y > ny + 0.8 || r.g.hand[fa] > 0.5) continue
      use[k] = 1
      if (R[k * 3 + 2] > r.zMid[fa] + 0.05) front[k] = 1
    }
    const grid3 = new Map<number, number[]>()
    const grid2 = new Map<number, number[]>()
    const add = (g: Map<number, number[]>, key: number, t: number) => {
      const l = g.get(key)
      if (l) l.push(t)
      else g.set(key, [t])
    }
    const tri = cut.index
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t]
      const b = tri[t + 1]
      const c = tri[t + 2]
      if (!use[a] || !use[b] || !use[c]) continue
      const lo = [0, 1, 2].map((q) => cell(Math.min(R[a * 3 + q], R[b * 3 + q], R[c * 3 + q])))
      const hi = [0, 1, 2].map((q) => cell(Math.max(R[a * 3 + q], R[b * 3 + q], R[c * 3 + q])))
      const flat = front[a] && front[b] && front[c]
      for (let ix = lo[0]; ix <= hi[0]; ix++)
        for (let iy = lo[1]; iy <= hi[1]; iy++) {
          if (flat) add(grid2, ix * 1024 + iy, t)
          for (let iz = lo[2]; iz <= hi[2]; iz++) add(grid3, (ix * 1024 + iy) * 1024 + iz, t)
        }
    }
    // the closest point of the front triangles in the (x, y) chart (lapels:
    // the chest is a height field there) or of the surface (collar): its
    // triangle + barycentrics (a query past a cut edge lands on the edge) and
    // the dominant corner (follow)
    interface Hit {
      p: [number, number, number]
      n: [number, number, number]
      ref: [number, number, number]
      k: number
      /** Triangle (index offset) + its barycentrics. */
      t: number
      w: [number, number, number]
    }
    const A3 = new Float64Array(9)
    const stamp = new Int32Array(tri.length / 3)
    let call = 0
    const locate = (qx: number, qy: number, qz: number, flat: boolean): Hit => {
      const cx = cell(qx)
      const cy = cell(qy)
      const cz = cell(qz)
      let bt = -1
      let bdist = Infinity
      const bb: [number, number, number] = [0, 0, 0]
      call++
      const tryTri = (t: number) => {
        if (stamp[t / 3] === call) return
        stamp[t / 3] = call
        for (let q = 0; q < 3; q++) {
          const v = tri[t + q]
          A3[q * 3] = R[v * 3]
          A3[q * 3 + 1] = R[v * 3 + 1]
          A3[q * 3 + 2] = flat ? 0 : R[v * 3 + 2]
        }
        const d = closestBary(A3, qx, qy, flat ? 0 : qz)
        if (d < bdist) {
          bdist = d
          bt = t
          bb[0] = CB[0]
          bb[1] = CB[1]
          bb[2] = CB[2]
        }
      }
      for (let rad = 1; rad <= 8; rad++) {
        for (let ix = cx - rad; ix <= cx + rad; ix++)
          for (let iy = cy - rad; iy <= cy + rad; iy++) {
            if (flat) {
              if (rad > 1 && Math.max(Math.abs(ix - cx), Math.abs(iy - cy)) < rad) continue
              for (const t of grid2.get(ix * 1024 + iy) || []) tryTri(t)
              continue
            }
            for (let iz = cz - rad; iz <= cz + rad; iz++) {
              const ring = Math.max(Math.abs(ix - cx), Math.abs(iy - cy), Math.abs(iz - cz))
              if (rad > 1 && ring < rad) continue
              for (const t of grid3.get((ix * 1024 + iy) * 1024 + iz) || []) tryTri(t)
            }
          }
        if (bt >= 0 && bdist <= (rad * G) ** 2) break
      }
      const p: [number, number, number] = [0, 0, 0]
      const n: [number, number, number] = [0, 0, 0]
      const ref: [number, number, number] = [0, 0, 0]
      if (bt < 0) return { p, n: [0, 0, 1], ref: [qx, qy, qz], k: 0, t: -1, w: bb }
      let km = 0
      for (let q = 0; q < 3; q++) {
        const v = tri[bt + q]
        const w = bb[q]
        if (w > bb[km]) km = q
        for (let c = 0; c < 3; c++) {
          p[c] += SP[v * 3 + c] * w
          n[c] += SN[v * 3 + c] * w
          ref[c] += R[v * 3 + c] * w
        }
      }
      const nl = Math.hypot(n[0], n[1], n[2]) || 1
      for (let c = 0; c < 3; c++) n[c] /= nl
      return { p, n, ref, k: tri[bt + km], t: bt, w: bb }
    }
    // skin at a hit: its corners' weights blended by the barycentrics (one
    // corner's set is piecewise constant — over the shoulder, where the
    // clavicle / shoulder / arm weights change fast, a posed arm stepped the
    // ribbon apart at every switch)
    const skinAt = (h: Hit, si: number[], sw: number[]) => {
      const acc = new Map<number, number>()
      if (h.t < 0) acc.set(SI[h.k * 4], 1)
      else
        for (let q = 0; q < 3; q++) {
          const v = tri[h.t + q]
          for (let c = 0; c < 4; c++) {
            const w = SW[v * 4 + c] * h.w[q]
            if (w > 0) acc.set(SI[v * 4 + c], (acc.get(SI[v * 4 + c]) || 0) + w)
          }
        }
      const top = [...acc].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4)
      const tot = top.reduce((x, [, w]) => x + w, 0) || 1
      for (let q = 0; q < 4; q++) {
        si.push(top[q] ? top[q][0] : 0)
        sw.push(top[q] ? top[q][1] / tot : 0)
      }
    }
    // the reference surface's normal at a hit (its corners' body normals)
    const refNormal = (h: Hit) => {
      const out = [0, 0, 0]
      if (h.t < 0) return [0, 0, 1]
      for (let q = 0; q < 3; q++) {
        const v = tri[h.t + q]
        const fa = cut.a[v] * 3
        const fb = cut.b[v] * 3
        const tt = cut.t[v]
        for (let c = 0; c < 3; c++) out[c] += (r.N[fa + c] * (1 - tt) + r.N[fb + c] * tt) * h.w[q]
      }
      const l = Math.hypot(out[0], out[1], out[2]) || 1
      return [out[0] / l, out[1] / l, out[2] / l]
    }
    /**
     * Walk `dist` over the reference surface from a hit, heading `dir` and
     * then straight on (each step laid into the local tangent plane and
     * re-snapped; the next heading is where the step went — a geodesic, so
     * neighbouring walks stay neighbours). A straight offset off the curved
     * shoulder dived under it and its closest point hopped between faces; a
     * fixed heading re-projected per step forked where the shoulder rounds
     * onto the chest. Returns the hit and the heading it arrived with.
     */
    const walk = (from: Hit, dir: number[], dist: number) => {
      let h = from
      let hd = dir
      let left = dist
      while (left > 1e-6) {
        const step = Math.min(0.04, left)
        const n = refNormal(h)
        const an = hd[0] * n[0] + hd[1] * n[1] + hd[2] * n[2]
        let dx = hd[0] - an * n[0]
        let dy = hd[1] - an * n[1]
        let dz = hd[2] - an * n[2]
        let l = Math.hypot(dx, dy, dz)
        if (l < 0.2) {
          dx = hd[0]
          dy = hd[1]
          dz = hd[2]
          l = Math.hypot(dx, dy, dz) || 1
        }
        const nh = locate(
          h.ref[0] + (dx / l) * step,
          h.ref[1] + (dy / l) * step,
          h.ref[2] + (dz / l) * step,
          false
        )
        const mx = nh.ref[0] - h.ref[0]
        const my = nh.ref[1] - h.ref[1]
        const mz = nh.ref[2] - h.ref[2]
        const ml = Math.hypot(mx, my, mz)
        if (ml > step * 0.25) hd = [mx / ml, my / ml, mz / ml]
        h = nh
        left -= step
      }
      return { h, dir: hd }
    }

    // ── strips: rows along the roll line, columns across it ─────────────────
    interface Strip {
      rows: number
      cols: number
      pos: number[]
      nrm: number[]
      ref: number[]
      ks: number[]
      si: number[]
      sw: number[]
    }
    const strips: Strip[] = []
    const newStrip = (rows: number, cols: number): Strip => ({
      rows,
      cols,
      pos: [],
      nrm: [],
      ref: [],
      ks: [],
      si: [],
      sw: []
    })
    const L = spec.lift
    const rho = L
    // the fold across the roll: from tucked under the cut edge, round the
    // edge (facing the opening), up to the leaf (angles of a circle of radius
    // rho whose top is the leaf)
    const ROLL = [1.5, 1.25, 1.0, 0.75].map((a) => a * Math.PI)
    /** One cross-section: the fold from the roll-line sample, then the leaf. */
    const section = (
      st: Strip,
      roll: Hit,
      leaf: Hit[],
      bRef: [number, number, number],
      fold: number
    ) => {
      // the in-surface direction from the cut edge into the leaf (rest space)
      const n = roll.n
      const d = bRef[0] * n[0] + bRef[1] * n[1] + bRef[2] * n[2]
      const b = [bRef[0] - d * n[0], bRef[1] - d * n[1], bRef[2] - d * n[2]]
      const bl = Math.hypot(b[0], b[1], b[2]) || 1
      for (let c = 0; c < 3; c++) b[c] /= bl
      const rr = rho * fold
      for (const a of ROLL) {
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        for (let c = 0; c < 3; c++) {
          st.pos.push(roll.p[c] + b[c] * rr * ca + n[c] * (L - rr + rr * sa))
          st.nrm.push(b[c] * ca + n[c] * sa)
        }
        st.ref.push(...roll.ref)
        st.ks.push(roll.k)
        skinAt(roll, st.si, st.sw)
      }
      for (const h of leaf) {
        for (let c = 0; c < 3; c++) st.pos.push(h.p[c] + h.n[c] * L)
        st.nrm.push(...h.n)
        st.ref.push(...h.ref)
        st.ks.push(h.k)
        skinAt(h, st.si, st.sw)
      }
    }

    // notch geometry (roll-line coordinates: y along the V edge, d across)
    const W = spec.width
    const Wc = spec.collar
    const dN = W * 0.44 // the notch: where the gorge seam ends
    const yN = ny - 0.86 // roll-line height of the notch
    const yG = yN + 0.055 // the gorge meets the roll line (rising toward the neck)
    const yPt = yN + 0.156 // the lapel point (a touch above the notch)
    const yB = yV + 0.02 // the break: no lapel left
    const lapelTop = (d: number) =>
      d <= dN ? yG + (yN - yG) * (d / dN) : yN + (yPt - yN) * ((d - dN) / (W - dN))
    const GAP = 0.05
    const HC = 0.2 // the collar's end climbs this much from the notch to its point
    const collarStart = (d: number) =>
      d <= dN ? lapelTop(d) + GAP : yN + GAP + HC * Math.min(1, (d - dN) / (Wc - dN))
    // the V edge (sx = side) and the outward direction across it
    const vx = (y: number) => kk * (y - yV)
    const lapelW = (y: number) => {
      const t = Math.min(1, Math.max(0, (y - yB) / (yN - yB)))
      return W * t * (1.25 - 0.25 * t)
    }
    for (const sx of [1, -1]) {
      const SIG = [0, 0.05, 0.13, 0.23, 0.33, dN / W, 0.55, 0.68, 0.8, 0.9, 1]
      const ROWS = 40
      const st = newStrip(ROWS + 1, ROLL.length + SIG.length)
      const bRef: [number, number, number] = [sx / nP, -kk / nP, 0]
      for (let j = 0; j <= ROWS; j++) {
        const t = j / ROWS
        const leaf: Hit[] = []
        let roll: Hit | null = null
        for (const s of SIG) {
          const yTop = lapelTop(s * W)
          // (each column's own top: the slanted cut; w(y) = W from the notch up)
          const y = yB + (yTop - yB) * t
          const dd = s * lapelW(y)
          const h = locate(sx * (vx(y) + dd / nP), y - (dd * kk) / nP, 0, true)
          leaf.push(h)
          if (s === 0) roll = h
        }
        // the fold shrinks into the break (the two lapels meet there)
        const yR = yB + (yG - yB) * t
        section(st, roll as Hit, leaf, bRef, S(yB, yB + 0.35, yR))
      }
      strips.push(st)
    }

    // ── the collar: its roll line climbs the V edges from the notch, then
    // follows the shell's own neckline loop round the back of the neck ──────
    let lp: number[] = []
    {
      let best = -Infinity
      for (const l of prep.loops) {
        let ys = 0
        for (const v of l) ys += R[v * 3 + 1]
        if (ys / l.length > best) {
          best = ys / l.length
          lp = l
        }
      }
    }
    const yJ = ny - 0.3 // where the V edge hands over to the loop
    const ring: number[][] = []
    {
      // (from the V's tip the run above the corner is one piece: the back)
      let i0 = 0
      for (let i = 1; i < lp.length; i++) if (R[lp[i] * 3 + 1] < R[lp[i0] * 3 + 1]) i0 = i
      for (let s = 0; s < lp.length; s++) {
        const v = lp[(i0 + s) % lp.length]
        if (R[v * 3 + 1] > yJ + 0.09) ring.push([R[v * 3], R[v * 3 + 1], R[v * 3 + 2]])
      }
      if (ring.length && ring[0][0] < 0) ring.reverse()
    }
    const yS = yN
    const vPts = (sx: number) => {
      const out: number[][] = []
      for (let y = yS; y <= yJ + 1e-6; y += 0.025) {
        const x = sx * vx(y)
        out.push([x, y, locate(x, y, 0, true).ref[2]])
      }
      return out
    }
    const raw = [...vPts(1), ...ring, ...vPts(-1).reverse()]
    // resample by arc length, then smooth the corners (the V ↔ loop joins)
    const STEP = 0.02
    let C: number[][] = [raw[0]]
    {
      let carry = 0
      for (let i = 1; i < raw.length; i++) {
        const a = raw[i - 1]
        const b = raw[i]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
        let s = STEP - carry
        while (s <= l) {
          const t = s / l
          C.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
          s += STEP
        }
        carry = l - (s - STEP)
      }
      C.push(raw[raw.length - 1])
    }
    const smooth = (P: number[][], passes: number) => {
      let Q = P
      for (let it = 0; it < passes; it++) {
        const nx = Q.map((p) => p.slice())
        for (let i = 1; i + 1 < Q.length; i++)
          for (let c = 0; c < 3; c++) nx[i][c] = (Q[i - 1][c] + 2 * Q[i][c] + Q[i + 1][c]) / 4
        Q = nx
      }
      return Q
    }
    // (the roll line follows the loop; the headings across it a much
    // smoother copy — the V ↔ ellipse corner leaves a small tooth in the cut)
    const Cs = smooth(C, 60)
    C = smooth(C, 14)
    const nC = C.length
    const arc = new Float64Array(nC)
    for (let i = 1; i < nC; i++)
      arc[i] =
        arc[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1], C[i][2] - C[i - 1][2])
    // across: square to the roll line in the surface, away from the opening
    // (tangent × normal; the normal taken a little out on the cloth — on the
    // neck/shoulder crease the neckline lies on it swings — and the heading
    // smoothed along the line; the fall's 4 cm lever amplifies any wobble)
    const Ac: number[][] = []
    for (let i = 0; i < nC; i++) {
      const p = C[i]
      const sx = p[0] >= 0 ? 1 : -1
      const rl = Math.hypot(p[0], p[2] - 0.15) || 1
      const ringA = [p[0] / rl, -0.55, (p[2] - 0.15) / rl]
      // a rough outward guess: square to the V on the chest, out + down round
      // the neck (the V part is the run below the hand-over height)
      const k = S(yJ - 0.12, yJ + 0.1, p[1])
      const g = [0, 1, 2].map((c) => [sx / nP, -kk / nP, 0][c] * (1 - k) + ringA[c] * k)
      const h1 = walk(locate(p[0], p[1], p[2], false), g, 0.1).h
      const N = refNormal(h1)
      const a = Cs[Math.max(0, i - 2)]
      const b = Cs[Math.min(nC - 1, i + 2)]
      const T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]]
      const sg = v[0] * g[0] + v[1] * g[1] + v[2] * g[2] < 0 ? -1 : 1
      const l = (Math.hypot(v[0], v[1], v[2]) || 1) * sg
      Ac.push([v[0] / l, v[1] / l, v[2] / l])
    }
    for (let it = 0; it < 24; it++) {
      const nx = Ac.map((p) => p.slice())
      for (let i = 1; i + 1 < nC; i++)
        for (let c = 0; c < 3; c++) nx[i][c] = (Ac[i - 1][c] + 2 * Ac[i][c] + Ac[i + 1][c]) / 4
      for (let i = 0; i < nC; i++) {
        const l = Math.hypot(nx[i][0], nx[i][1], nx[i][2]) || 1
        for (let c = 0; c < 3; c++) Ac[i][c] = nx[i][c] / l
      }
    }
    const at = (s: number, list: number[][]) => {
      let i = 0
      let hi = nC - 1
      while (hi - i > 1) {
        const mid = (i + hi) >> 1
        if (arc[mid] <= s) i = mid
        else hi = mid
      }
      const t = Math.min(1, Math.max(0, (s - arc[i]) / (arc[hi] - arc[i] || 1)))
      return [0, 1, 2].map((c) => list[i][c] + (list[hi][c] - list[i][c]) * t)
    }
    // arc position of a roll-line height on the left (from the start) and
    // right (from the end) V edges
    const arcAtY = (y: number, right: boolean) => {
      for (let i = 1; i < nC; i++) {
        const a = right ? C[nC - i] : C[i - 1]
        const b = right ? C[nC - 1 - i] : C[i]
        if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) {
          const t = (y - a[1]) / (b[1] - a[1])
          const s0 = right ? arc[nC - i] : arc[i - 1]
          const s1 = right ? arc[nC - 1 - i] : arc[i]
          return s0 + (s1 - s0) * t
        }
      }
      return right ? arc[nC - 1] : 0
    }
    {
      const sJ0 = arcAtY(yJ, false)
      const sJ1 = arcAtY(yJ, true)
      const DC = [0, 0.04, 0.1, 0.17, 0.24, dN]
      for (let q = 1; q <= 3; q++) DC.push(dN + ((Wc - dN) * q) / 3)
      const NF = 12
      const NR = 76
      const st = newStrip(2 * NF + NR + 1, ROLL.length + DC.length)
      const sOf = (j: number, d: number) => {
        if (j <= NF) {
          const s0 = arcAtY(collarStart(d), false)
          return s0 + (sJ0 - s0) * (j / NF)
        }
        if (j <= NF + NR) return sJ0 + (sJ1 - sJ0) * ((j - NF) / NR)
        const s1 = arcAtY(collarStart(d), true)
        return sJ1 + (s1 - sJ1) * ((j - NF - NR) / NF)
      }
      for (let j = 0; j < st.rows; j++) {
        const leaf: Hit[] = []
        // (round the back every column starts from the same point: walk on
        // from the last one)
        let prev: { h: Hit; dir: number[] } | null = null
        let prevD = 0
        const shared = j > NF && j < NF + NR
        for (const d of DC) {
          const s = sOf(j, d)
          let w: { h: Hit; dir: number[] }
          if (shared && prev) w = walk(prev.h, prev.dir, d - prevD)
          else {
            const p = at(s, C)
            w = walk(locate(p[0], p[1], p[2], false), at(s, Ac), d)
          }
          leaf.push(w.h)
          prev = w
          prevD = d
        }
        const a0 = at(sOf(j, 0), Ac) as [number, number, number]
        section(st, leaf[0], leaf, a0, 1)
      }
      strips.push(st)
    }

    // ── assemble ─────────────────────────────────────────────────────────────
    let nv = 0
    for (const st of strips) nv += st.rows * st.cols
    const pos = new Float32Array(nv * 3)
    const nrm = new Float32Array(nv * 3)
    const ref = new Float32Array(nv * 3)
    const vsi = new Uint16Array(nv * 4)
    const vsw = new Float32Array(nv * 4)
    const ks: number[] = []
    const idx: number[] = []
    let base = 0
    for (const st of strips) {
      pos.set(st.pos, base * 3)
      nrm.set(st.nrm, base * 3)
      ref.set(st.ref, base * 3)
      vsi.set(st.si, base * 4)
      vsw.set(st.sw, base * 4)
      ks.push(...st.ks)
      // wind every strip so its front face looks out of the body (the fabric
      // shader darkens back faces as lining)
      const jm = Math.floor(st.rows / 2)
      const am = st.cols - 3
      const v0 = base + jm * st.cols + am
      const e1 = [0, 1, 2].map((c) => pos[(v0 + st.cols) * 3 + c] - pos[v0 * 3 + c])
      const e2 = [0, 1, 2].map((c) => pos[(v0 + 1) * 3 + c] - pos[v0 * 3 + c])
      const cr = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0]
      ]
      const flip = cr[0] * nrm[v0 * 3] + cr[1] * nrm[v0 * 3 + 1] + cr[2] * nrm[v0 * 3 + 2] < 0
      for (let j = 0; j + 1 < st.rows; j++)
        for (let a = 0; a + 1 < st.cols; a++) {
          const v = base + j * st.cols + a
          const v2 = v + st.cols
          if (flip) idx.push(v, v + 1, v2, v + 1, v2 + 1, v2)
          else idx.push(v, v2, v + 1, v + 1, v2, v2 + 1)
        }
      base += st.rows * st.cols
    }
    const index0 = Uint32Array.from(idx)
    const rim = rollRim(pos, index0, boundaryLoops(index0, nv), L * 0.5, 3, L * 0.6)
    const tot = nv + rim.src.length
    const fpos = new Float32Array(tot * 3)
    fpos.set(pos)
    fpos.set(rim.pos, nv * 3)
    const index = new Uint32Array(index0.length + rim.index.length)
    index.set(index0)
    index.set(rim.index, index0.length)
    // normals: the leaf + fold keep theirs; the rolled rims their own
    const fnrm = triNormals(fpos, index, tot)
    fnrm.set(nrm)
    const fref = new Float32Array(tot * 3)
    const fcl = new Float32Array(tot * 4)
    const fsi = new Uint16Array(tot * 4)
    const fsw = new Float32Array(tot * 4)
    const fkind = new Float32Array(tot * 2)
    // distance to the leaf's free edge (not the roll line it grows from):
    // the fabric shader topstitches the lapels + collar 6 mm in from it, so
    // the notched outline reads from the front (it was the jacket's own
    // tone and normal — only the roll seam showed)
    const edgeD = new Float32Array(nv).fill(Infinity)
    {
      let b0 = 0
      const onRoll = new Uint8Array(nv)
      for (const st of strips) {
        for (let j = 0; j < st.rows; j++) onRoll[b0 + j * st.cols] = 1
        b0 += st.rows * st.cols
      }
      for (const lpB of boundaryLoops(index0, nv)) for (const v of lpB) if (!onRoll[v]) edgeD[v] = 0
      propagate(meshGraph(index0, pos, nv), edgeD, 1)
    }
    for (let v = 0; v < tot; v++) {
      const s0 = v < nv ? v : rim.src[v - nv]
      fref.set(ref.subarray(s0 * 3, s0 * 3 + 3), v * 3)
      fcl[v * 4] = v < nv ? Math.min(15, edgeD[v]) : 0
      fcl[v * 4 + 1] = 15
      fsi.set(vsi.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      fsw.set(vsw.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      fkind[v * 2] = EDGE.shirtCollar
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(fnrm, 3))
    geo.setAttribute('aRef', new THREE.BufferAttribute(fref, 3))
    geo.setAttribute('aCloth', new THREE.BufferAttribute(fcl, 4))
    geo.setAttribute('aFold', new THREE.BufferAttribute(new Float32Array(tot * 4), 4))
    geo.setAttribute('aKind', new THREE.BufferAttribute(fkind, 2))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fsi, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fsw, 4))
    geo.setIndex(new THREE.BufferAttribute(index, 1))
    geo.computeBoundingSphere()
    const lapels = new THREE.SkinnedMesh(geo, (this.lapelMat as FabricMaterial).material)
    lapels.name = 'cloth-lapels'
    lapels.castShadow = true
    lapels.customDepthMaterial = FABRIC_DEPTH
    lapels.receiveShadow = true
    lapels.frustumCulled = false
    lapels.userData.follow = ribbonFollow(sf, ks, rim.src, fpos)
    this.body.rig.add(lapels)
    lapels.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)

    // ── buttons: flattened horn domes on the cloth, skinned like it ─────────
    let buttons: THREE.SkinnedMesh | null = null
    if (spec.buttons.length) {
      const tmpl = new THREE.SphereGeometry(1, 20, 10)
      const tp = tmpl.attributes.position.array as Float32Array
      const ti = tmpl.index ? Array.from(tmpl.index.array) : []
      const nt = tp.length / 3
      const nb = spec.buttons.length
      const bpos = new Float32Array(nb * nt * 3)
      const bnrm = new Float32Array(nb * nt * 3)
      const bsi = new Uint16Array(nb * nt * 4)
      const bsw = new Float32Array(nb * nt * 4)
      const bks: number[] = []
      const bidx: number[] = []
      const rb = spec.buttonR
      const hb = rb * 0.32 // half its thickness: a dished horn button
      spec.buttons.forEach(([bx, by], q) => {
        const h = locate(bx, yV + by, 0, true)
        const n = new THREE.Vector3(...h.n)
        // (u, n, w) right-handed like the template's (x, y, z): faces stay out
        const u = new THREE.Vector3(0, 1, 0).cross(n).normalize()
        const w = u.clone().cross(n)
        const c = new THREE.Vector3(...h.p).addScaledVector(n, hb * 0.7 + 0.006)
        const hsi: number[] = []
        const hsw: number[] = []
        skinAt(h, hsi, hsw)
        for (let i = 0; i < nt; i++) {
          // sphere y-up → the button's axis along the cloth normal
          const sx = tp[i * 3]
          const sy = tp[i * 3 + 1]
          const sz = tp[i * 3 + 2]
          // a flatter back, a gently domed face with a shallow dish
          const up = sy > 0 ? sy * (1 - 0.35 * (1 - sy * sy)) : sy * 0.6
          const v = q * nt + i
          const P = c
            .clone()
            .addScaledVector(u, sx * rb)
            .addScaledVector(w, sz * rb)
            .addScaledVector(n, up * hb)
          bpos.set([P.x, P.y, P.z], v * 3)
          const N = u
            .clone()
            .multiplyScalar(sx / rb)
            .addScaledVector(w, sz / rb)
            .addScaledVector(n, sy / hb)
            .normalize()
          bnrm.set([N.x, N.y, N.z], v * 3)
          bsi.set(hsi, v * 4)
          bsw.set(hsw, v * 4)
          bks.push(h.k)
        }
        for (const id of ti) bidx.push(id + q * nt)
      })
      tmpl.dispose()
      const bg = new THREE.BufferGeometry()
      bg.setAttribute('position', new THREE.BufferAttribute(bpos, 3))
      bg.setAttribute('normal', new THREE.BufferAttribute(bnrm, 3))
      bg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bsi, 4))
      bg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bsw, 4))
      bg.setIndex(bidx)
      bg.computeBoundingSphere()
      buttons = new THREE.SkinnedMesh(bg, this.buttonMat as THREE.MeshPhysicalMaterial)
      buttons.name = 'cloth-buttons'
      buttons.castShadow = true
      buttons.receiveShadow = true
      buttons.frustumCulled = false
      buttons.userData.follow = ribbonFollow(sf, bks, [], bpos)
      this.body.rig.add(buttons)
      buttons.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    }
    return { lapels, buttons }
  }
  private sashMat: FabricMaterial | null = null

  private disposeSleeves() {
    for (const m of this.sleeveMeshes) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.sleeveMeshes = []
    this.disposeCloth('sleeve.L')
    this.disposeCloth('sleeve.R')
    if (this.collarMesh) {
      this.collarMesh.removeFromParent()
      this.collarMesh.geometry.dispose()
      this.collarMesh = null
    }
    if (this.sashMesh) {
      this.sashMesh.removeFromParent()
      this.sashMesh.geometry.dispose()
      this.sashMesh = null
    }
  }

  private updateSleeves(st: Human3DState, part: SurfacePart) {
    const o = st.outfit
    const ws = WIDE_SLEEVES[o.top]
    const belt = SASHES[o.top]
    // (the qipao's piping is a ribbon laid like the hanfu collar band)
    const piping = o.top === 'qipao'
    if (!ws && !belt && !piping) {
      if (this.sleeveKey) this.disposeSleeves()
      this.sleeveKey = ''
      return
    }
    const key = `${o.top}|${this.body.version}|${st.pose}|${this.skirtKey}|${this.keyOf.get('top')}`
    if (key !== this.sleeveKey) {
      this.sleeveKey = key
      this.disposeSleeves()
      const S = this.poseMats(st.pose)
      // the sleeves are shaped in the pose: what they must clear is the
      // skirt AS POSED (in the rest straddle it's far wider at the sides,
      // and pushing a hanging pouch out of that flared it into a bell)
      const extra: Float32Array[] = []
      if (this.skirtMesh) {
        const rest = this.skirtMesh.geometry.attributes.position.array as Float32Array
        const sk = this.cloths.get('skirt')?.skin0
        const si = sk?.index || (this.skirtMesh.geometry.attributes.skinIndex.array as Uint16Array)
        const sw =
          sk?.weight || (this.skirtMesh.geometry.attributes.skinWeight.array as Float32Array)
        extra.push(
          posedPoints(
            rest,
            si,
            sw,
            this.body.asset.bones.map((b) => S.get(b.name))
          )
        )
      }
      const obstacles = this.obstacleGrid(extra)
      if (ws) {
        this.sleeveMat ||= createFabricMaterial()
        for (const sx of [1, -1] as const) this.buildWideSleeve(part, ws, sx, S, obstacles, o.top)
      }
      if (ws || piping) {
        this.collarMat ||= createFabricMaterial()
        this.collarMesh = this.buildCollarBand(part, o.top)
      }
      if (belt || ws) {
        this.sashMat ||= createFabricMaterial()
        this.sashMesh = this.buildSash(part, belt || ws, obstacles)
      }
    }
    const fabric = TOP_FABRIC[o.top] || 'silk'
    this.sleeveMat?.setLook({
      color: o.topColor,
      color2: o.topColor2,
      pattern: o.topPattern,
      fabric
    })
    this.collarMat?.setLook({
      color: piping ? o.topColor2 : shade(o.topColor2, -0.06),
      color2: o.topColor,
      pattern: 'solid',
      fabric: piping ? 'silk' : 'cotton'
    })
    // the robe's sash in its band colour; the ruqun's a deeper tone of its
    // skirt; a coat's belt its own cloth
    const sash = o.top === 'ruqun' ? shade(o.topColor2, -0.3) : belt ? o.topColor : o.topColor2
    this.sashMat?.setLook({
      color: sash,
      color2: o.topColor,
      pattern: 'solid',
      fabric: belt ? fabric : 'silk'
    })
  }

  /**
   * A wide hanging sleeve (垂胡袖) on one arm, shaped in the POSE it will be
   * seen in: ring sections round the posed arm from the upper arm past the
   * wrist, widening to the cuff, resting on the top of the arm and bellying
   * toward where the cloth hangs (world down, else back-and-out when the arm
   * hangs plumb), its hem dipping on that side; pipe folds down its length;
   * pushed clear of the robe and skirts. Carried back to rest space through
   * the inverse of each row's skin, then rigged on cloth bones from the elbow
   * to the hem (chains round the sleeve in a VIRTUAL tube frame) with that
   * pose's plumb line, so it swings, flings and re-hangs when the pose moves.
   */
  private buildWideSleeve(
    part: SurfacePart,
    ws: WideSleeve,
    sx: 1 | -1,
    PM: Map<string, THREE.Matrix4>,
    obstacles: ReturnType<Wardrobe['obstacleGrid']>,
    id: string
  ) {
    const r = this.refSpace(part)
    const sfx = sx > 0 ? '.L' : '.R'
    const bh = (n: string) => this.body.boneHead(n + sfx, new THREE.Vector3())
    const Sh = bh('upperarm01')
    const El = bh('lowerarm01')
    const Wr = bh('wrist')
    const mat = (n: string) => PM.get(n + sfx) || new THREE.Matrix4()
    const ShP = Sh.clone().applyMatrix4(mat('upperarm01'))
    const ElP = El.clone().applyMatrix4(mat('lowerarm01'))
    const WrP = Wr.clone().applyMatrix4(mat('wrist'))
    const armLen = Sh.distanceTo(El) + El.distanceTo(Wr)
    const aE = Sh.distanceTo(El) / armLen
    // the arm's radius along its length (rest): a high percentile per bin
    const NB = 24
    const bins: number[][] = Array.from({ length: NB }, () => [])
    const P = part.finePos
    const ax = new THREE.Vector3()
    const p = new THREE.Vector3()
    const q0 = new THREE.Vector3()
    // this arm's vertices (PERF: every pass below scans only these)
    const armV: number[] = []
    for (let i = 0; i < r.n; i++)
      if (r.g.arm[i] + r.g.hand[i] >= 0.5 && P[i * 3] * sx > 0) armV.push(i)
    for (const i of armV) {
      const t = r.armT[i]
      // (the arm alone: the hand's spread fingers in the last bin made the
      // ring round the wrist a bell — the trumpet cuff)
      if (t < 0 || t > 1 || r.g.hand[i] > 0.5) continue
      p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
      const a0 = t < aE ? Sh : El
      const a1 = t < aE ? El : Wr
      ax.subVectors(a1, a0)
      const u = Math.min(1, Math.max(0, q0.subVectors(p, a0).dot(ax) / ax.lengthSq()))
      const d = p.distanceTo(q0.copy(a0).addScaledVector(ax, u))
      bins[Math.min(NB - 1, Math.floor((Math.min(t, 1) / 1) * (NB - 1)))].push(d)
    }
    const rArmBin = bins.map((b) => {
      if (!b.length) return NaN
      b.sort((x, y) => x - y)
      return b[Math.floor(b.length * 0.85)]
    })
    for (let k = 0; k < NB; k++)
      if (!Number.isFinite(rArmBin[k])) rArmBin[k] = rArmBin[Math.max(0, k - 1)] || 0.45
    const rArm = (a: number) => {
      const f = Math.min(NB - 1, Math.max(0, Math.min(a, 1) * (NB - 1)))
      const k = Math.floor(f)
      const v = rArmBin[k] * (1 - (f - k)) + rArmBin[Math.min(NB - 1, k + 1)] * (f - k)
      return v
    }
    // body skin along the arm (cloth weights averaged per armT bin)
    const wBins: Map<number, number>[] = Array.from({ length: NB }, () => new Map())
    for (const i of armV) {
      if (r.g.arm[i] < 0.5 || r.armT[i] < 0) continue
      const k = Math.min(NB - 1, Math.floor(Math.min(r.armT[i], 0.97) * (NB - 1)))
      for (let q = 0; q < 4; q++) {
        const w = r.clothSkinWeight[i * 4 + q]
        if (!w) continue
        const b = r.clothSkinIndex[i * 4 + q]
        wBins[k].set(b, (wBins[k].get(b) || 0) + w)
      }
    }
    const binSkin = wBins.map((m) => {
      const top = [...m].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4)
      const tot = top.reduce((s, [, w]) => s + w, 0) || 1
      return top.map(([b, w]) => [b, w / tot] as [number, number])
    })
    for (let k = 1; k < NB; k++) if (!binSkin[k].length) binSkin[k] = binSkin[k - 1]
    const skinAt = (a: number) =>
      binSkin[Math.min(NB - 1, Math.floor(Math.min(Math.max(a, 0), 0.94) * (NB - 1)))]
    // posed axis
    const down = new THREE.Vector3(0, -1, 0)
    const dU = ElP.clone().sub(ShP).normalize()
    const dL = WrP.clone().sub(ElP).normalize()
    const dX = dL.clone().lerp(down, 0.45).normalize()
    const axisAt = (a: number, out: THREE.Vector3) => {
      if (a <= aE) return out.copy(ShP).lerp(ElP, a / aE)
      if (a <= 1) return out.copy(ElP).lerp(WrP, (a - aE) / (1 - aE))
      return out.copy(WrP).addScaledVector(dX, (a - 1) * armLen)
    }
    const dirAt = (a: number, out: THREE.Vector3) => {
      out.copy(dU).lerp(dL, S(aE - 0.1, aE + 0.1, a))
      out.lerp(dX, S(0.92, 1.08, a))
      return out.normalize()
    }
    // (the arm plumb, the 袂 falls behind it, a little out)
    const backOut = new THREE.Vector3(0.3 * sx, 0, -0.95).normalize()
    const a0 = ws.start
    const COLS = 72
    const ROWS = 30
    const aEnd = (phi: number) => 1 + ws.length + ws.drop * Math.max(0, Math.cos(phi)) ** 1.5
    const nk = ROWS * COLS
    const pos = new Float32Array(nk * 3)
    const rowA = new Float32Array(nk)
    const X = new THREE.Vector3()
    const d = new THREE.Vector3()
    const e1 = new THREE.Vector3()
    const e2 = new THREE.Vector3()
    const tmp = new THREE.Vector3()
    for (let k = 0; k < COLS; k++) {
      const phi = (k / COLS) * Math.PI * 2
      const end = aEnd(phi)
      const c = Math.cos(phi)
      const s = Math.sin(phi)
      for (let j = 0; j < ROWS; j++) {
        const u = j / (ROWS - 1)
        const a = a0 + (end - a0) * u
        const i = j * COLS + k
        rowA[i] = a
        axisAt(a, X)
        dirAt(a, d)
        // the sleeve is a FLAT panel folded over the arm: its two layers hang
        // from the arm toward e1 — down across the arm, or (the arm plumb)
        // back and out — and close in a narrow fold at the panel's depth
        const pd = tmp.copy(down).addScaledVector(d, -d.dot(down))
        const hang = pd.length()
        // (only a clearly inclined forearm hangs its pouch across itself; a
        // near-plumb one — the relaxed arm — trails it straight behind, out of
        // the hips' way: across-the-arm there was "in", and the push off the
        // skirts flared it sideways into a bell)
        const across = S(0.45, 0.8, hang)
        e1.copy(backOut).addScaledVector(d, -d.dot(backOut)).normalize()
        e1.multiplyScalar(1 - across)
        if (hang > 1e-6) e1.addScaledVector(pd, across / hang)
        e1.normalize()
        e2.crossVectors(d, e1)
        const ra = rArm(a)
        // (widening steadily from the robe sleeve: a smoothstep held it narrow
        // to the forearm, then flared it into a bell at the wrist)
        const g = Math.min(1, Math.max(0, (a - a0) / (1 - a0)))
        const rr = ra + ws.ease0 + (ws.cuff - ws.ease0) * g
        // the 袂: the lower half HANGS PLUMB from the forearm (gravity wins,
        // whatever the arm does) — its drop below the arm grows from the
        // elbow to the wrist and eases a little toward the cuff (the rounded
        // belly), so the cuff opening is a vertical oval falling straight
        // down. (Never shrink it fast toward the end: with the forearm
        // plumb the sheet would fold back over itself.)
        // the 袂: the lower half HANGS from the forearm (gravity wins, whatever
        // the arm does) — its drop below the arm grows from the elbow to the
        // wrist, so with the arm plumb the bag hangs on below the hand, a
        // little behind it. (Never shrink it toward the end: with the forearm
        // plumb the sheet would fold back over itself.)
        // (a full curve, deepest toward the wrist: the 胡's dewlap, not a
        // straight diagonal from the elbow)
        const belly = Math.sqrt(S(a0 + 0.02, 0.97, a))
        const D = ws.pouch * belly
        let along: number
        let lat: number
        let sag = 0
        // with the arm hanging, the sleeve is a long flat drape beside the
        // body: its width ACROSS the arm narrows toward the cuff (an open
        // A-pose arm keeps the round bell)
        const latK = 1 - 0.55 * (1 - across) * S(aE - 0.1, 1.0, a)
        if (c <= 0) {
          // (never narrower than the arm itself: the forearm showed through
          // slits down both sides)
          along = rr * c
          lat = s * Math.max(rr * latK, rArm(a) + 0.05)
        } else {
          // round the arm's underside, then down; the two layers close toward
          // the bottom fold (a flat bag, not a tube)
          // (its front-bottom corner rounded off, gently enough that a plumb
          // forearm's rows never fold back over each other)
          const deep = D * c ** 1.6 * (1 - 0.35 * S(end - 0.3, end, a) * c * c)
          along = rr * c + deep * 0.12 * (1 - across)
          sag = deep
          lat = s * Math.max(rr * latK, rArm(a) + 0.05) * (1 - 0.85 * c ** 1.2 * S(0, 0.5, D))
          // the end seam below the cuff opening: the two layers meet (sewn
          // shut), so the end is a soft seam, not an open trumpet or a slab
          lat *= 1 - S(0.08, 0.4, c) * S(end - 0.1, end, a)
          // ... but where the layers close in, never INTO the arm (the
          // forearm showed through as slits down its sides)
          const minR = rArm(a) + 0.05
          const dist = Math.hypot(along, lat)
          if (dist < minR && dist > 1e-6) {
            along *= minR / dist
            lat *= minR / dist
          }
        }
        void hang
        // pipe folds down the sleeve, along the section's outward normal
        const wob = 0.3 * noise3(c * 1.4, a * 2.5, s * 1.4 + sx * 3)
        // (calmed at the cuff: pushed out there they flared it into a bell)
        const fr =
          ws.folds *
          g *
          (foldRidge((phi / (Math.PI * 2)) * 8 + wob) + 0.3) *
          (1 - 0.7 * S(0.85, end, a))
        for (let q = 0; q < 3; q++) {
          const e1q = q === 0 ? e1.x : q === 1 ? e1.y : e1.z
          const e2q = q === 0 ? e2.x : q === 1 ? e2.y : e2.z
          const xq = q === 0 ? X.x : q === 1 ? X.y : X.z
          const dq = q === 1 ? -1 : 0
          pos[i * 3 + q] = xq + e1q * (along + fr * c) - e2q * (lat + fr * s * latK) + dq * sag
        }
      }
    }
    // clear of the robe and its skirts (radially round the body's axis)
    for (let i = 0; i < nk; i++) {
      const y = pos[i * 3 + 1]
      const x = pos[i * 3]
      const z = pos[i * 3 + 2] - obstacles.zc
      const rr = Math.hypot(x, z)
      const need = obstacles.at(y, Math.atan2(x, z))
      if (need > 0 && rr < need + 0.04 && rr > 1e-6) {
        const kk = (need + 0.04) / rr
        pos[i * 3] = x * kk
        pos[i * 3 + 2] = obstacles.zc + z * kk
      }
    }
    // smooth the push (a pass round each ring and along the sleeve)
    {
      const t2 = pos.slice()
      for (let j = 1; j < ROWS - 1; j++)
        for (let k = 0; k < COLS; k++) {
          const i = j * COLS + k
          for (let q = 0; q < 3; q++) {
            const v =
              t2[(j * COLS + ((k + 1) % COLS)) * 3 + q] +
              t2[(j * COLS + ((k + COLS - 1) % COLS)) * 3 + q] +
              t2[(i - COLS) * 3 + q] +
              t2[(i + COLS) * 3 + q]
            pos[i * 3 + q] = t2[i * 3 + q] * 0.5 + v * 0.125
          }
        }
    }
    // back to rest space: each row's skin, inverted
    const si0 = new Uint16Array(nk * 4)
    const sw0 = new Float32Array(nk * 4)
    const M = new THREE.Matrix4()
    const Mi = new THREE.Matrix4()
    const names = this.body.asset.bones.map((b) => b.name)
    const restPos = new Float32Array(nk * 3)
    for (let i = 0; i < nk; i++) {
      const sk = skinAt(rowA[i])
      M.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
      sk.forEach(([b, w], q) => {
        si0[i * 4 + q] = b
        sw0[i * 4 + q] = w
        const sb = PM.get(names[b])
        const e = (sb || new THREE.Matrix4()).elements
        for (let c = 0; c < 16; c++) M.elements[c] += e[c] * w
      })
      Mi.copy(M).invert()
      p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(Mi)
      restPos[i * 3] = p.x
      restPos[i * 3 + 1] = p.y
      restPos[i * 3 + 2] = p.z
    }
    // the bag's bottom is sewn shut (垂胡袖: only the cuff round the hand is
    // open) — an open end showed the dark lining as a hole down the side
    const capTris: number[] = []
    {
      const at = (k: number) => (ROWS - 1) * COLS + ((k + COLS) % COLS)
      const kMax = Math.floor((Math.acos(0.3) / (Math.PI * 2)) * COLS)
      capTris.push(at(0), at(1), at(-1))
      for (let k = 1; k < kMax; k++)
        capTris.push(at(k), at(k + 1), at(-k), at(-k), at(k + 1), at(-k - 1))
      // facing on along the sleeve (out of the bag)
      const [a, b, c] = capTris
      const e1 = [0, 1, 2].map((q) => restPos[b * 3 + q] - restPos[a * 3 + q])
      const e2 = [0, 1, 2].map((q) => restPos[c * 3 + q] - restPos[a * 3 + q])
      const nx = e1[1] * e2[2] - e1[2] * e2[1]
      const ny = e1[2] * e2[0] - e1[0] * e2[2]
      const nz = e1[0] * e2[1] - e1[1] * e2[0]
      const m = (ROWS - 2) * COLS
      const ox = restPos[a * 3] - restPos[m * 3]
      const oy = restPos[a * 3 + 1] - restPos[m * 3 + 1]
      const oz = restPos[a * 3 + 2] - restPos[m * 3 + 2]
      if (nx * ox + ny * oy + nz * oz < 0)
        for (let t = 0; t < capTris.length; t += 3) {
          const tmpV = capTris[t + 1]
          capTris[t + 1] = capTris[t + 2]
          capTris[t + 2] = tmpV
        }
    }
    const grid0 = gridTris(ROWS, COLS)
    const index0 = new Uint32Array(grid0.length + capTris.length)
    index0.set(grid0)
    index0.set(capTris, grid0.length)
    // (only the hem rolls: the sleeve's start lies inside the robe's own
    // sleeve — a rolled lip there read as a stepped box edge on the upper arm)
    const loops = boundaryLoops(index0, nk).filter((lp) => {
      let s = 0
      for (const v of lp) s += rowA[v]
      return s / lp.length > a0 + 0.2
    })
    const rim = rollRim(restPos, index0, loops, 0.022, 3, 0.05)
    const tot = nk + rim.src.length
    const fpos = new Float32Array(tot * 3)
    fpos.set(restPos)
    fpos.set(rim.pos, nk * 3)
    const index = new Uint32Array(index0.length + rim.index.length)
    index.set(index0)
    index.set(rim.index, index0.length)
    const fref = new Float32Array(tot * 3)
    const vref = new Float32Array(tot * 3)
    const fcloth = new Float32Array(tot * 4)
    const ffold = new Float32Array(tot * 4)
    const fkind = new Float32Array(tot * 2)
    const fsi = new Uint16Array(tot * 4)
    const fsw = new Float32Array(tot * 4)
    for (let v = 0; v < tot; v++) {
      const s0 = v < nk ? v : rim.src[v - nk]
      const j = Math.floor(s0 / COLS)
      const k = s0 % COLS
      const phi = (k / COLS) * Math.PI * 2
      const a = rowA[s0]
      fref.set(restPos.subarray(s0 * 3, s0 * 3 + 3), v * 3)
      fsi.set(si0.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      fsw.set(sw0.subarray(s0 * 4, s0 * 4 + 4), v * 4)
      // the virtual tube the cloth bones are laid out in
      vref[v * 3] = Math.sin(phi)
      vref[v * 3 + 1] = -a * armLen
      vref[v * 3 + 2] = Math.cos(phi)
      const toHem = (aEnd(phi) - a) * armLen
      const toTop = (a - a0) * armLen
      const top = toTop < toHem
      fcloth[v * 4] = v >= nk ? 0 : Math.min(15, top ? toTop : toHem)
      fcloth[v * 4 + 1] = 15
      fcloth[v * 4 + 2] = phi * 1.6
      fcloth[v * 4 + 3] = 0.8
      fkind[v * 2] = top ? EDGE.plain : EDGE.cuff
      ffold[v * 4] = a * armLen
      ffold[v * 4 + 1] = 0.25 * S(aE - 0.15, aE, a) * (1 - S(aE + 0.05, aE + 0.25, a))
      ffold[v * 4 + 2] = phi * 1.6
      void j
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(triNormals(fpos, index, tot), 3))
    geo.setAttribute('aRef', new THREE.BufferAttribute(fref, 3))
    geo.setAttribute('aCloth', new THREE.BufferAttribute(fcloth, 4))
    geo.setAttribute('aFold', new THREE.BufferAttribute(ffold, 4))
    geo.setAttribute('aKind', new THREE.BufferAttribute(fkind, 2))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fsi, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fsw, 4))
    geo.setIndex(new THREE.BufferAttribute(index, 1))
    geo.computeBoundingSphere()
    const mesh = new THREE.SkinnedMesh(geo, (this.sleeveMat as FabricMaterial).material)
    mesh.name = 'cloth-sleeve' + sfx
    mesh.castShadow = true
    mesh.customDepthMaterial = FABRIC_DEPTH
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    // follow(): each row rides the arm vertex nearest its axis point
    const ridesOn = new Uint32Array(nk)
    {
      const rowV: number[] = []
      for (let j = 0; j < ROWS; j++) {
        const a = Math.min(1, rowA[j * COLS])
        const at = a <= aE ? Sh.clone().lerp(El, a / aE) : El.clone().lerp(Wr, (a - aE) / (1 - aE))
        let best = 0
        let bd = Infinity
        for (const i of armV) {
          const dd =
            (P[i * 3] - at.x) ** 2 + (P[i * 3 + 1] - at.y) ** 2 + (P[i * 3 + 2] - at.z) ** 2
          if (dd < bd) {
            bd = dd
            best = i
          }
        }
        rowV.push(best)
      }
      for (let i = 0; i < nk; i++) ridesOn[i] = rowV[Math.floor(i / COLS)]
    }
    mesh.userData.follow = {
      cut: { a: ridesOn, b: ridesOn, t: new Float32Array(nk) },
      src: Uint32Array.from(rim.src),
      base: fpos.slice(),
      rest: this.restFine(P)
    } satisfies ShellFollow
    this.body.rig.add(mesh)
    this.sleeveMeshes.push(mesh)
    // cloth bones from just above the elbow to the hem, in the virtual tube
    let hemV = Infinity
    for (let i = 0; i < nk; i++) hemV = Math.min(hemV, vref[i * 3 + 1])
    const restDown = (rig: ClothRig) => {
      const J = rig.chains * rig.joints
      const NS = rig.body.length
      const out = new Float32Array(J * 3)
      const slotM = Array.from(rig.body, (b) => PM.get(names[b]) || new THREE.Matrix4())
      for (let jj = 0; jj < J; jj++) {
        const G = new Array(16).fill(0)
        for (let s = 0; s < NS; s++) {
          const w = rig.jointGoal[jj * NS + s]
          if (!w) continue
          const e = slotM[s].elements
          for (let c = 0; c < 16; c++) G[c] += e[c] * w
        }
        // rest plumb = Gᵀ · (0, −1, 0) (the rotation's inverse)
        const vx = -G[1]
        const vy = -G[5]
        const vz = -G[9]
        const l = Math.hypot(vx, vy, vz) || 1
        out[jj * 3] = vx / l
        out[jj * 3 + 1] = vy / l
        out[jj * 3 + 2] = vz / l
      }
      return out
    }
    const ok = this.rigCloth(
      'sleeve' + sfx,
      'sleeve',
      mesh,
      { pos: fpos, ref: vref, skinIndex: fsi, skinWeight: fsw, nk },
      { rootY: -(aE - 0.04) * armLen, hemY: hemV, axis: [0, 0], restDown }
    )
    if (!ok) mesh.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    void id
  }

  /**
   * The sash (腰带) tied round the robe at the waist: a band laid round the
   * outside of everything worn there (robe, its skirts), a knot at the right
   * front with two ties hanging from it.
   */
  private buildSash(
    part: SurfacePart,
    ws: Pick<WideSleeve, 'sashY' | 'sashW' | 'tieLen'>,
    obstacles: ReturnType<Wardrobe['obstacleGrid']>
  ) {
    const r = this.refSpace(part)
    const P = part.finePos
    // the waist in the morphed body: torso vertices near the reference waist
    let wy = 0
    let m = 0
    for (let i = 0; i < r.n; i++) {
      if (r.g.torso[i] < 0.8 || Math.abs(r.P[i * 3 + 1] - (r.L.waistY + ws.sashY)) > 0.06) continue
      wy += P[i * 3 + 1]
      m++
    }
    wy /= m || 1
    // over the skirts' top edge (the sash hides the seam)
    const sk = this.skirtMesh?.geometry.attributes.position.array as Float32Array | undefined
    if (sk) {
      let top = -Infinity
      for (let i = 1; i < sk.length; i += 3) top = Math.max(top, sk[i])
      if (Number.isFinite(top)) wy = top - ws.sashW * 0.3
    }
    const ROWS = 7
    const COLS = 120
    const H = ws.sashW
    const nk = ROWS * COLS
    const pos = new Float32Array(nk * 3)
    const need = new Float32Array(nk)
    for (let j = 0; j < ROWS; j++)
      for (let k = 0; k < COLS; k++) {
        const th = (k / COLS) * Math.PI * 2
        const y = wy + H / 2 - (H * j) / (ROWS - 1)
        need[j * COLS + k] = obstacles.at(y, th)
      }
    // a band is taut: the rows share one smooth outline (max over its height)
    const outline = new Float32Array(COLS)
    for (let k = 0; k < COLS; k++) {
      let mx = 0
      for (let j = 0; j < ROWS; j++) mx = Math.max(mx, need[j * COLS + k])
      outline[k] = mx
    }
    for (let it = 0; it < 4; it++) {
      const t = outline.slice()
      for (let k = 0; k < COLS; k++)
        outline[k] = Math.max(
          t[k] * 0.4 + (t[(k + 1) % COLS] + t[(k + COLS - 1) % COLS]) * 0.3,
          t[k] - 0.01
        )
    }
    for (let j = 0; j < ROWS; j++)
      for (let k = 0; k < COLS; k++) {
        const th = (k / COLS) * Math.PI * 2
        const i = j * COLS + k
        // (bowed a little: the edges roll in toward the body)
        const e = (j / (ROWS - 1)) * 2 - 1
        const rr = outline[k] + 0.06 - 0.025 * e * e
        pos[i * 3] = Math.sin(th) * rr
        pos[i * 3 + 1] = wy + H / 2 - (H * j) / (ROWS - 1)
        pos[i * 3 + 2] = obstacles.zc + Math.cos(th) * rr
      }
    const index0 = gridTris(ROWS, COLS)
    const loops = boundaryLoops(index0, nk)
    const rim = rollRim(pos, index0, loops, 0.02, 3, 0.05)
    // the knot + two ties at the wearer's right front
    const tieTh = -0.45
    const ties = sashTies(
      [
        Math.sin(tieTh) *
          (outline[Math.round(((tieTh + Math.PI * 2) / (Math.PI * 2)) * COLS) % COLS] + 0.08),
        wy,
        obstacles.zc +
          Math.cos(tieTh) *
            (outline[Math.round(((tieTh + Math.PI * 2) / (Math.PI * 2)) * COLS) % COLS] + 0.08)
      ],
      tieTh,
      ws.tieLen,
      H * 0.55
    )
    const tot = nk + rim.src.length + ties.pos.length / 3
    const fpos = new Float32Array(tot * 3)
    fpos.set(pos)
    fpos.set(rim.pos, nk * 3)
    fpos.set(ties.pos, (nk + rim.src.length) * 3)
    const tieBase = nk + rim.src.length
    const index = new Uint32Array(index0.length + rim.index.length + ties.index.length)
    index.set(index0)
    index.set(rim.index, index0.length)
    index.set(
      Uint32Array.from(ties.index, (v) => v + tieBase),
      index0.length + rim.index.length
    )
    // skin: the nearest torso vertex of each column at the waist
    const colSkin: { i: Uint16Array; w: Float32Array }[] = []
    const colBest = new Uint32Array(COLS)
    for (let k = 0; k < COLS; k++) {
      const th = (k / COLS) * Math.PI * 2
      let best = 0
      let bd = Infinity
      for (let i = 0; i < r.n; i++) {
        if (r.g.torso[i] < 0.6 || Math.abs(P[i * 3 + 1] - wy) > 0.25) continue
        let da = Math.atan2(P[i * 3], P[i * 3 + 2] - obstacles.zc) - th
        da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2
        const dd = da * da + (P[i * 3 + 1] - wy) ** 2 * 0.1
        if (dd < bd) {
          bd = dd
          best = i
        }
      }
      colBest[k] = best
      colSkin.push({
        i: r.clothSkinIndex.slice(best * 4, best * 4 + 4),
        w: r.clothSkinWeight.slice(best * 4, best * 4 + 4)
      })
    }
    const tieCol = Math.round(((tieTh + Math.PI * 2) / (Math.PI * 2)) * COLS) % COLS
    const fref = new Float32Array(tot * 3)
    const fcloth = new Float32Array(tot * 4)
    const ffold = new Float32Array(tot * 4)
    const fkind = new Float32Array(tot * 2)
    const fsi = new Uint16Array(tot * 4)
    const fsw = new Float32Array(tot * 4)
    for (let v = 0; v < tot; v++) {
      const s0 = v < nk ? v : v < tieBase ? rim.src[v - nk] : -1
      const k = s0 >= 0 ? s0 % COLS : tieCol
      const j = s0 >= 0 ? Math.floor(s0 / COLS) : 0
      fref.set(fpos.subarray(v * 3, v * 3 + 3), v * 3)
      fsi.set(colSkin[k].i, v * 4)
      fsw.set(colSkin[k].w, v * 4)
      const e = Math.min(j, ROWS - 1 - j) * (H / (ROWS - 1))
      fcloth[v * 4] = s0 >= 0 && v < nk ? e : v < tieBase ? 0 : 15
      fcloth[v * 4 + 1] = 15
      fcloth[v * 4 + 2] = (k / COLS) * Math.PI * 2 * 1.8
      fkind[v * 2] = EDGE.plain
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(fpos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(triNormals(fpos, index, tot), 3))
    geo.setAttribute('aRef', new THREE.BufferAttribute(fref, 3))
    geo.setAttribute('aCloth', new THREE.BufferAttribute(fcloth, 4))
    geo.setAttribute('aFold', new THREE.BufferAttribute(ffold, 4))
    geo.setAttribute('aKind', new THREE.BufferAttribute(fkind, 2))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(fsi, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(fsw, 4))
    geo.setIndex(new THREE.BufferAttribute(index, 1))
    geo.computeBoundingSphere()
    const mesh = new THREE.SkinnedMesh(geo, (this.sashMat as FabricMaterial).material)
    // follow(): each column rides the waist vertex it was skinned from; the
    // rim and the knot + ties ride their column (else a slider drag left the
    // sash floating at the old waist)
    const fa = Uint32Array.from({ length: nk }, (_, i) => colBest[i % COLS])
    mesh.userData.follow = {
      cut: { a: fa, b: fa, t: new Float32Array(nk) },
      src: Uint32Array.from({ length: tot - nk }, (_, j) =>
        nk + j < tieBase ? rim.src[j] : tieCol
      ),
      base: fpos.slice(),
      rest: this.restFine(P)
    } satisfies ShellFollow
    mesh.name = 'cloth-sash'
    mesh.castShadow = true
    mesh.customDepthMaterial = FABRIC_DEPTH
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.body.rig.add(mesh)
    mesh.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    return mesh
  }

  // ── Accessories ─────────────────────────────────────────────────────────
  private updateAccessories(st: Human3DState) {
    const key = JSON.stringify([
      st.outfit.accessories,
      st.outfit.metal,
      this.body.version,
      st.hair.style
    ])
    this.metal.color.set(st.outfit.metal)
    if (key === this.accKey) return
    this.accKey = key
    for (const ch of [...this.accessories.children]) {
      ch.removeFromParent()
      ;(ch as THREE.Mesh).geometry?.dispose()
    }
    const head = this.body.boneByName.get('head')
    if (!head) return
    if (this.accessories.parent !== head) head.add(this.accessories)
    const H = this.body.boneHead('head', new THREE.Vector3())
    const local = (v: THREE.Vector3) => v.clone().sub(H)
    const set = new Set(st.outfit.accessories)
    const eyes = this.body.eyes
    if (set.has('glasses') || set.has('sunglasses'))
      this.accessories.add(this.glasses(local, eyes, set.has('sunglasses')))
    if (set.has('earrings')) {
      for (const sx of [1, -1]) {
        const lobe = this.cagePoint([0.8 * sx, 6.98, 0.38]).add(
          new THREE.Vector3(0.035 * sx, -0.06, 0.02)
        )
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 10, 40), this.metal)
        ring.position.copy(local(lobe))
        ring.rotation.y = Math.PI / 2
        this.accessories.add(ring)
      }
    }
    for (const hat of ['beanie', 'cap', 'crown', 'headband'] as const) {
      if (set.has(hat)) this.accessories.add(this.headwear(hat, local, st))
    }
    // neck / wrist pieces ride other bones
    for (const node of this.extraNodes) {
      node.removeFromParent()
      node.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    }
    this.extraNodes = []
    if (set.has('necklace')) {
      const neck = this.body.boneByName.get('neck01')
      if (neck) {
        const chain = new THREE.Mesh(this.necklaceGeometry(), this.metal)
        chain.position.set(0, -0.12, 0.08)
        chain.name = 'acc-necklace'
        neck.add(chain)
        this.extraNodes.push(chain)
      }
    }
    if (set.has('watch')) {
      const wrist = this.body.boneByName.get('wrist.L')
      const part = this.body.parts.get('body')
      if (wrist && part) {
        // fit the band to the wrist's cross-section a little up the forearm
        const r = this.refSpace(part)
        const P = part.finePos
        const wh = this.body.boneHead('wrist.L', new THREE.Vector3())
        const el = this.body.boneHead('lowerarm01.L', new THREE.Vector3())
        const dir = wh.clone().sub(el).normalize()
        const at = wh.clone().addScaledVector(dir, -0.32)
        const e1 = new THREE.Vector3(0, 1, 0).addScaledVector(dir, -dir.y).normalize()
        const e2 = new THREE.Vector3().crossVectors(dir, e1)
        const c = new THREE.Vector3()
        const pts: THREE.Vector3[] = []
        const v = new THREE.Vector3()
        for (let i = 0; i < r.n; i++) {
          if (P[i * 3] <= 0 || r.g.arm[i] + r.g.hand[i] < 0.3) continue
          v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
          if (Math.abs(v.clone().sub(at).dot(dir)) > 0.06) continue
          pts.push(v.clone())
          c.add(v)
        }
        if (pts.length > 8) {
          c.multiplyScalar(1 / pts.length)
          let r1 = 0
          let r2 = 0
          for (const p of pts) {
            const d = p.clone().sub(c)
            r1 = Math.max(r1, Math.abs(d.dot(e1)))
            r2 = Math.max(r2, Math.abs(d.dot(e2)))
          }
          const w = new THREE.Group()
          const strap = new THREE.MeshPhysicalMaterial({
            color: 0x241a14,
            roughness: 0.55,
            clearcoat: 0.3,
            clearcoatRoughness: 0.4
          })
          const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 10, 64), strap)
          band.geometry.scale(r2 + 0.035, r1 + 0.035, 1)
          // flatten the strap's section into a ribbon
          band.geometry.scale(1, 1, 3.2)
          const basis = new THREE.Matrix4().makeBasis(e2, e1, dir)
          band.quaternion.setFromRotationMatrix(basis)
          const caseMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.17, 0.18, 0.07, 40),
            this.metal
          )
          const glass = new THREE.Mesh(
            new THREE.CylinderGeometry(0.15, 0.15, 0.012, 40),
            new THREE.MeshPhysicalMaterial({
              color: 0x14181d,
              roughness: 0.05,
              clearcoat: 1,
              metalness: 0.2
            })
          )
          // the case sits on the back of the wrist, its axis along e1
          const qc = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e1)
          caseMesh.quaternion.copy(qc)
          glass.quaternion.copy(qc)
          caseMesh.position.copy(e1).multiplyScalar(r1 + 0.07)
          glass.position.copy(e1).multiplyScalar(r1 + 0.108)
          w.add(band, caseMesh, glass)
          w.position.copy(c).sub(wh)
          w.name = 'acc-watch'
          for (const m of [band, caseMesh, glass]) m.castShadow = true
          wrist.add(w)
          this.extraNodes.push(w)
        }
      }
    }
  }

  private extraNodes: THREE.Object3D[] = []

  /** Cage point near a reference position (follows morphs). */
  private cagePoint(ref: [number, number, number]) {
    const v = this.body.nearestVertex(ref)
    const c = this.body.cage
    const b = this.body.asset.base
    return new THREE.Vector3(
      c[v * 3] + ref[0] - b[v * 3],
      c[v * 3 + 1] + ref[1] - b[v * 3 + 1],
      c[v * 3 + 2] + ref[2] - b[v * 3 + 2]
    )
  }

  private glasses(
    local: (v: THREE.Vector3) => THREE.Vector3,
    eyes: HumanBody['eyes'],
    sun: boolean
  ) {
    const g = new THREE.Group()
    g.name = 'acc-glasses'
    const frame = sun
      ? new THREE.MeshPhysicalMaterial({ color: 0x111114, roughness: 0.3, clearcoat: 1 })
      : this.metal
    const lensMat = sun
      ? new THREE.MeshPhysicalMaterial({
          color: 0x0b0d10,
          roughness: 0.05,
          metalness: 0.3,
          clearcoat: 1,
          transparent: true,
          opacity: 0.88
        })
      : this.lens
    const rimW = 0.27
    const rimH = 0.2
    for (const side of ['l', 'r'] as const) {
      const e = eyes[side].center
      const c = local(new THREE.Vector3(e.x * 1.05, e.y - 0.01, e.z + eyes[side].radius * 1.55))
      // superellipse rim as a tube
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2
        const cx = Math.cos(a)
        const sy = Math.sin(a)
        const px = Math.sign(cx) * Math.pow(Math.abs(cx), 0.6) * rimW
        const py =
          Math.sign(sy) * Math.pow(Math.abs(sy), 0.7) * rimH - (sy < 0 ? Math.abs(cx) * 0.03 : 0)
        pts.push(new THREE.Vector3(c.x + px, c.y + py, c.z - Math.abs(px) * 0.25))
      }
      const curve = new THREE.CatmullRomCurve3(pts, true)
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, sun ? 0.022 : 0.014, 8, true), frame))
      const lensShape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x - c.x, p.y - c.y)))
      const lens = new THREE.Mesh(new THREE.ShapeGeometry(lensShape, 24), lensMat)
      lens.position.copy(c).add(new THREE.Vector3(0, 0, -0.02))
      g.add(lens)
      // temple arm back to the ear
      const sx = side === 'l' ? 1 : -1
      const hinge = new THREE.Vector3(c.x + rimW * sx, c.y + rimH * 0.4, c.z - rimW * 0.25)
      const ear = local(this.cagePoint([0.74 * sx, 7.28, 0.42]))
      const temple = new THREE.CatmullRomCurve3([
        hinge,
        new THREE.Vector3(hinge.x + 0.05 * sx, hinge.y, (hinge.z + ear.z) / 2),
        ear,
        ear.clone().add(new THREE.Vector3(0, -0.12, -0.1))
      ])
      g.add(new THREE.Mesh(new THREE.TubeGeometry(temple, 32, 0.012, 6, false), frame))
    }
    const l = local(eyes.l.center)
    const r = local(eyes.r.center)
    const z = Math.max(l.z, r.z) + eyes.l.radius * 1.55
    // the bridge arches over the nose, clear of it, between the inner rims
    const bridge = new THREE.CatmullRomCurve3([
      new THREE.Vector3(l.x * 1.05 - rimW * 0.97, l.y + 0.05, z - rimW * 0.24),
      new THREE.Vector3(0, l.y + 0.1, z + 0.1),
      new THREE.Vector3(r.x * 1.05 + rimW * 0.97, r.y + 0.05, z - rimW * 0.24)
    ])
    g.add(new THREE.Mesh(new THREE.TubeGeometry(bridge, 20, 0.014, 6, false), frame))
    return g
  }

  /**
   * Hats on a radial envelope of the actual head (skull + face above the
   * jaw, padded for the hair): a beanie with a rolled rib cuff down over the
   * ear tops, a six-panel cap with a curved visor, a crown and a headband
   * that sit on the skull of any head shape instead of floating.
   */
  private headwear(
    kind: 'beanie' | 'cap' | 'crown' | 'headband',
    local: (v: THREE.Vector3) => THREE.Vector3,
    st: Human3DState
  ) {
    const part = this.body.parts.get('body') as SurfacePart
    const r = this.refSpace(part)
    const g = new THREE.Group()
    g.name = 'acc-' + kind
    const P = part.finePos
    const eyeY = this.body.eyes.l.center.y
    const pts: number[] = []
    let minZ = Infinity
    let maxZ = -Infinity
    for (let i = 0; i < r.n; i++) {
      if (r.g.head[i] < 0.5 || P[i * 3 + 1] < eyeY - 0.5) continue
      pts.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
      minZ = Math.min(minZ, P[i * 3 + 2])
      maxZ = Math.max(maxZ, P[i * 3 + 2])
    }
    const C: V3 = [0, eyeY + 0.2, (minZ + maxZ) / 2 - 0.05]
    const env = radialEnvelope(pts, C, 28, 64, Math.PI * 0.8)
    const pad =
      st.hair.style === 'bald' || st.hair.style === 'buzz'
        ? 0.03
        : st.hair.style === 'afro'
          ? 0.45
          : 0.09 + st.hair.volume * 0.1
    const browY = eyeY + 0.3
    const o = st.outfit
    const fabric = createFabricMaterial()
    const dir = (phi: number, th: number): V3 => [
      Math.sin(phi) * Math.sin(th),
      Math.cos(phi),
      Math.sin(phi) * Math.cos(th)
    ]
    /** Lat-long dome on the envelope, cut at rimY(θ), rim rolled. */
    const dome = (padK: number, rimY: (th: number) => number, roll: number, edge: number) => {
      const LAT = 30
      const LON = 72
      const phiMax = Math.PI * 0.8
      const pos = new Float32Array((LAT + 1) * LON * 3)
      const field = new Float32Array((LAT + 1) * LON)
      for (let a = 0; a <= LAT; a++) {
        for (let b = 0; b < LON; b++) {
          const phi = (a / LAT) * phiMax
          const th = (b / LON) * Math.PI * 2
          const d = dir(phi, th)
          const rad = env.at(d[0], d[1], d[2]) + pad * padK
          const k = a * LON + b
          for (let c = 0; c < 3; c++) pos[k * 3 + c] = C[c] + d[c] * rad
          field[k] = 0.5 + 5 * (pos[k * 3 + 1] - rimY(th))
        }
      }
      const quads: number[] = []
      for (let a = 0; a < LAT; a++)
        for (let b = 0; b < LON; b++) {
          const b1 = (b + 1) % LON
          quads.push(a * LON + b, (a + 1) * LON + b, (a + 1) * LON + b1, a * LON + b1)
        }
      const cut = dropIslands(cutQuads(quads, field, 0.5), 0.2)
      const cpos = cutAttribute(cut, pos, 3)
      // the rim is the lowest loop (degenerate pole triangles may leave a speck)
      const meanY = (lp: number[]) => lp.reduce((t, v) => t + cpos[v * 3 + 1], 0) / lp.length
      const loops = boundaryLoops(cut.index, cut.a.length)
        .filter((lp) => lp.length > 8)
        .sort((x, y) => meanY(x) - meanY(y))
        .slice(0, 1)
      const rim = rollRim(cpos, cut.index, loops, roll, 4, roll * 2.5)
      const nk = cut.a.length
      const all = new Float32Array(cpos.length + rim.pos.length)
      all.set(cpos)
      all.set(rim.pos, cpos.length)
      const index = new Uint32Array(cut.index.length + rim.index.length)
      index.set(cut.index)
      index.set(rim.index, cut.index.length)
      const n = all.length / 3
      const cloth = new Float32Array(n * 4)
      const kinds = new Float32Array(n * 2)
      for (let k = 0; k < n; k++) {
        const s = k < nk ? k : rim.src[k - nk]
        const x = cpos[s * 3]
        const y = cpos[s * 3 + 1]
        const z = cpos[s * 3 + 2] - C[2]
        const th = Math.atan2(x, z)
        // six panels meet at the crown
        const pth = Math.round(th / (Math.PI / 3)) * (Math.PI / 3)
        const rr = Math.hypot(x, z)
        cloth[k * 4] = k < nk ? Math.max(0, y - rimY(th)) : 0
        cloth[k * 4 + 1] = kind === 'cap' ? (th - pth) * rr : 15
        cloth[k * 4 + 2] = k < nk && cloth[k * 4] > 0.25 ? y * 1.3 : th * rr
        kinds[k * 2] = edge
        kinds[k * 2 + 1] = SEAM.topstitch
      }
      return { pos: all, index, cloth, kinds, loops, cpos, nk }
    }
    const toMesh = (
      d: { pos: Float32Array; index: Uint32Array; cloth: Float32Array; kinds: Float32Array },
      mat: THREE.Material
    ) => {
      const geo = new THREE.BufferGeometry()
      const n = d.pos.length / 3
      const lp = new Float32Array(n * 3)
      const H = local(new THREE.Vector3(0, 0, 0))
      for (let k = 0; k < n; k++) {
        lp[k * 3] = d.pos[k * 3] + H.x
        lp[k * 3 + 1] = d.pos[k * 3 + 1] + H.y
        lp[k * 3 + 2] = d.pos[k * 3 + 2] + H.z
      }
      geo.setAttribute('position', new THREE.BufferAttribute(lp, 3))
      geo.setAttribute('normal', new THREE.BufferAttribute(triNormals(lp, d.index), 3))
      geo.setAttribute('aRef', new THREE.BufferAttribute(Float32Array.from(d.pos), 3))
      geo.setAttribute('aCloth', new THREE.BufferAttribute(d.cloth, 4))
      geo.setAttribute('aFold', new THREE.BufferAttribute(new Float32Array(n * 4), 4))
      geo.setAttribute('aKind', new THREE.BufferAttribute(d.kinds, 2))
      geo.setIndex(new THREE.BufferAttribute(d.index, 1))
      geo.computeBoundingSphere()
      const m = new THREE.Mesh(geo, mat)
      m.castShadow = true
      m.customDepthMaterial = FABRIC_DEPTH
      m.receiveShadow = true
      return m
    }
    const blend = (th: number, front: number, side: number, back: number) => {
      const c = Math.cos(th)
      return c > 0 ? side + (front - side) * c : side + (back - side) * -c
    }
    if (kind === 'beanie') {
      fabric.setLook({ color: o.topColor2, color2: o.topColor, pattern: 'solid', fabric: 'knit' })
      const d = dome(
        1.25,
        (th) => blend(th, browY + 0.12, eyeY + 0.12, eyeY - 0.2),
        0.07,
        EDGE.cuff
      )
      g.add(toMesh(d, fabric.material))
    } else if (kind === 'cap') {
      fabric.setLook({
        color: o.topColor2,
        color2: o.topColor,
        pattern: 'solid',
        fabric: 'canvas'
      })
      const rimY = (th: number) => blend(th, browY + 0.08, eyeY + 0.42, eyeY + 0.18)
      const d = dome(1.1, rimY, 0.025, EDGE.hem)
      g.add(toMesh(d, fabric.material))
      // the visor: from the front of the rim, curved down at the sides
      const front = d.loops[0]
        ? d.loops[0]
            .map((v) => ({ v, th: Math.atan2(d.cpos[v * 3], d.cpos[v * 3 + 2] - C[2]) }))
            .filter((q) => Math.abs(q.th) < 1.2)
            .sort((a, b) => a.th - b.th)
        : []
      if (front.length > 3) {
        const ACROSS = 6
        const vp: number[] = []
        const vi: number[] = []
        for (const q of front) {
          const x = d.cpos[q.v * 3]
          const y = d.cpos[q.v * 3 + 1]
          const z = d.cpos[q.v * 3 + 2]
          const hx = x
          const hz = z - C[2]
          const hl = Math.hypot(hx, hz) || 1
          const L = 0.72 * Math.pow(Math.max(0, Math.cos((q.th / 1.2) * (Math.PI / 2))), 0.55)
          for (let t = 0; t <= ACROSS; t++) {
            const u = t / ACROSS
            const droop = 0.05 * u + 0.12 * u * (q.th / 1.2) ** 2
            vp.push(x + (hx / hl) * L * u, y - droop, z + (hz / hl) * L * u)
          }
        }
        for (let i = 0; i < front.length - 1; i++)
          for (let t = 0; t < ACROSS; t++) {
            const a = i * (ACROSS + 1) + t
            const b = a + ACROSS + 1
            vi.push(a, a + 1, b + 1, a, b + 1, b)
          }
        const bp = Float32Array.from(vp)
        const bi = Uint32Array.from(vi)
        const bl = boundaryLoops(bi, bp.length / 3)
        const brim = rollRim(bp, bi, bl, 0.022, 4, 0.03)
        const bn = bp.length / 3
        const allP = new Float32Array(bp.length + brim.pos.length)
        allP.set(bp)
        allP.set(brim.pos, bp.length)
        const allI = new Uint32Array(bi.length + brim.index.length)
        allI.set(bi)
        allI.set(brim.index, bi.length)
        const n = allP.length / 3
        const cloth = new Float32Array(n * 4)
        const kinds = new Float32Array(n * 2)
        for (let k = 0; k < n; k++) {
          const s = k < bn ? k : brim.src[k - bn]
          const t = (s % (ACROSS + 1)) / ACROSS
          cloth[k * 4] = k < bn ? (1 - t) * 0.7 : 0
          cloth[k * 4 + 1] = 15
          cloth[k * 4 + 2] = allP[k * 3] * 1.4
          kinds[k * 2] = EDGE.collar
        }
        g.add(toMesh({ pos: allP, index: allI, cloth, kinds }, fabric.material))
      }
      // top button
      const top = env.at(0, 1, 0) + pad * 1.1
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 8), fabric.material)
      clothAttrs(btn.geometry, 0)
      btn.position.copy(local(new THREE.Vector3(C[0], C[1] + top, C[2])))
      g.add(btn)
    } else if (kind === 'crown') {
      const y0 = browY + 0.28
      const R0 = (a: number) => {
        const d = dir(Math.acos(Math.max(-1, Math.min(1, (y0 - C[1]) / 0.95))), a)
        const rr = env.at(d[0], d[1], d[2]) + pad * 0.6
        return rr * Math.sin(Math.acos(Math.max(-1, Math.min(1, (y0 - C[1]) / rr))))
      }
      // a crown is a rigid hoop: smooth the head's radius heavily round it
      const RS = Array.from({ length: 36 }, (_, k) => R0((k / 36) * Math.PI * 2))
      const R = (a: number) => {
        let s = 0
        for (let k = -6; k <= 6; k++) {
          const idx = Math.round((a / (Math.PI * 2)) * 36) + k
          s += RS[((idx % 36) + 36) % 36]
        }
        return s / 13
      }
      // a gold hoop as a grid over (angle, height): smooth round the head,
      // fleur points rising out of the band, with real thickness
      const spikes = 10
      const Hh = 0.5
      const NA = 240
      const NH = 6
      const topAt = (a: number) => {
        const u = (a / (Math.PI * 2)) * spikes
        const i = Math.floor(u)
        const tri = 1 - Math.abs(u - i - 0.5) * 2
        return Hh * (0.42 + (i % 2 ? 0.33 : 0.58) * Math.pow(tri, 1.6))
      }
      const cp: number[] = []
      const ci: number[] = []
      const ring = (k: number, j: number, side: number) => (side * (NH + 1) + j) * NA + (k % NA)
      for (const side of [0, 1]) {
        for (let j = 0; j <= NH; j++) {
          for (let k = 0; k < NA; k++) {
            const a = (k / NA) * Math.PI * 2
            const rr = R(a) + (side ? 0.0 : 0.035)
            cp.push(Math.sin(a) * rr, (topAt(a) * j) / NH, Math.cos(a) * rr + C[2])
          }
        }
      }
      for (let k = 0; k < NA; k++) {
        for (let j = 0; j < NH; j++) {
          // outer faces out, inner faces in
          const o00 = ring(k, j, 0)
          const o10 = ring(k + 1, j, 0)
          const o01 = ring(k, j + 1, 0)
          const o11 = ring(k + 1, j + 1, 0)
          ci.push(o00, o10, o11, o00, o11, o01)
          const i00 = ring(k, j, 1)
          const i10 = ring(k + 1, j, 1)
          const i01 = ring(k, j + 1, 1)
          const i11 = ring(k + 1, j + 1, 1)
          ci.push(i00, i11, i10, i00, i01, i11)
        }
        // top and bottom lips
        const ot = ring(k, NH, 0)
        const ot1 = ring(k + 1, NH, 0)
        const it = ring(k, NH, 1)
        const it1 = ring(k + 1, NH, 1)
        ci.push(ot, ot1, it1, ot, it1, it)
        const ob = ring(k, 0, 0)
        const ob1 = ring(k + 1, 0, 0)
        const ib = ring(k, 0, 1)
        const ib1 = ring(k + 1, 0, 1)
        ci.push(ob, ib1, ob1, ob, ib, ib1)
      }
      const flatTess = new THREE.BufferGeometry()
      flatTess.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3))
      flatTess.setIndex(ci)
      flatTess.computeVertexNormals()
      const crown = new THREE.Mesh(flatTess, this.metal)
      crown.position.copy(local(new THREE.Vector3(0, y0, 0)))
      crown.castShadow = true
      g.add(crown)
      for (let i = 0; i < spikes; i += 2) {
        const a = ((i + 0.5) / spikes) * Math.PI * 2
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.05),
          new THREE.MeshPhysicalMaterial({
            color: i % 4 ? 0x2a6bd8 : 0xd8283a,
            roughness: 0.05,
            transmission: 0.2,
            clearcoat: 1
          })
        )
        const rr = R(a) + 0.07
        gem.position.copy(
          local(new THREE.Vector3(Math.sin(a) * rr, y0 + 0.16, Math.cos(a) * rr + C[2]))
        )
        g.add(gem)
      }
    } else {
      fabric.setLook({ color: o.topColor2, color2: o.topColor, pattern: 'solid', fabric: 'knit' })
      // a soft band at the hairline, riding higher at the back
      const ring: THREE.Vector3[] = []
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2
        const yb = browY + 0.14 + 0.36 * (1 - Math.cos(a)) * 0.5
        const d0 = dir(Math.acos(Math.max(-1, Math.min(1, (yb - C[1]) / 0.95))), a)
        const rr = env.at(d0[0], d0[1], d0[2]) + pad * 0.45 + 0.02
        const ph = Math.acos(Math.max(-1, Math.min(1, (yb - C[1]) / rr)))
        ring.push(
          local(
            new THREE.Vector3(
              Math.sin(a) * rr * Math.sin(ph),
              yb,
              Math.cos(a) * rr * Math.sin(ph) + C[2]
            )
          )
        )
      }
      const tube = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(ring, true),
        144,
        0.055,
        10,
        true
      )
      clothAttrs(tube, 0)
      const band = new THREE.Mesh(tube, fabric.material)
      band.castShadow = true
      g.add(band)
    }
    return g
  }

  private necklaceGeometry() {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 80; i++) {
      const a = (i / 80) * Math.PI * 2
      const drop = Math.max(0, Math.cos(a)) ** 3 * 0.35
      pts.push(
        new THREE.Vector3(
          Math.sin(a) * 0.62,
          -drop - 0.1 * Math.max(0, Math.cos(a)),
          Math.cos(a) * 0.55
        )
      )
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.012, 6, true)
  }

  dispose() {
    for (const slot of [...this.layers.keys()]) this.setLayer(slot, null)
    this.disposeShoes()
    this.skirtMesh?.removeFromParent()
    this.skirtMesh?.geometry.dispose()
    this.disposeCloth()
    this.disposeSleeves()
    this.disposeLapels()
    this.skirtMat?.material.dispose()
    this.sleeveMat?.material.dispose()
    this.sashMat?.material.dispose()
    this.collarMat?.material.dispose()
    this.lapelMat?.material.dispose()
    this.buttonMat?.dispose()
    this.accessories.removeFromParent()
    for (const n of this.extraNodes) n.removeFromParent()
    this.metal.dispose()
    this.lens.dispose()
    this.body.rig.position.y = -this.body.ground * DM
  }
}

/** Fabric-shader attributes for simple procedural meshes (hats, bands). */
function clothAttrs(geo: THREE.BufferGeometry, fold: number) {
  const n = geo.attributes.position.count
  geo.setAttribute('aRef', geo.attributes.position.clone())
  const cloth = new Float32Array(n * 4)
  const f = new Float32Array(n * 4)
  const kind = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    cloth[i * 4] = 15
    cloth[i * 4 + 1] = 15
    cloth[i * 4 + 3] = fold
    kind[i * 2] = EDGE.plain
  }
  geo.setAttribute('aCloth', new THREE.BufferAttribute(cloth, 4))
  geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 2))
  geo.setAttribute('aFold', new THREE.BufferAttribute(f, 4))
}

/** Rest points through their linear-blend skin (rig-space skin matrices per bone). */
function posedPoints(
  rest: Float32Array,
  si: ArrayLike<number>,
  sw: ArrayLike<number>,
  mats: (THREE.Matrix4 | undefined)[]
) {
  const out = new Float32Array(rest.length)
  for (let v = 0; v < rest.length / 3; v++) {
    const x = rest[v * 3]
    const y = rest[v * 3 + 1]
    const z = rest[v * 3 + 2]
    let tw = 0
    for (let q = 0; q < 4; q++) {
      const w = sw[v * 4 + q]
      const m = mats[si[v * 4 + q]]
      if (!w || !m) continue
      const e = m.elements
      out[v * 3] += (e[0] * x + e[4] * y + e[8] * z + e[12]) * w
      out[v * 3 + 1] += (e[1] * x + e[5] * y + e[9] * z + e[13]) * w
      out[v * 3 + 2] += (e[2] * x + e[6] * y + e[10] * z + e[14]) * w
      tw += w
    }
    if (tw < 1e-6) out.set(rest.subarray(v * 3, v * 3 + 3), v * 3)
    else if (Math.abs(tw - 1) > 1e-6) for (let c = 0; c < 3; c++) out[v * 3 + c] /= tw
  }
  return out
}

/** Skin-weight accumulator: add (bone, weight) pairs, read the top 4 (PERF: no Map/sort). */
class SkinAcc {
  private b = new Int32Array(24)
  private w = new Float64Array(24)
  private n = 0
  clear() {
    this.n = 0
  }
  add(bone: number, w: number) {
    for (let k = 0; k < this.n; k++)
      if (this.b[k] === bone) {
        this.w[k] += w
        return
      }
    if (this.n < 24) {
      this.b[this.n] = bone
      this.w[this.n++] = w
    }
  }
  /** Top 4 by weight (ties: lower bone first), normalised, into out at o. */
  top4(outI: Uint16Array, outW: Float32Array, o: number) {
    let tot = 0
    const used = [-1, -1, -1, -1]
    for (let q = 0; q < 4; q++) {
      let best = -1
      for (let k = 0; k < this.n; k++) {
        if (used.includes(k) || this.w[k] <= 0) continue
        if (
          best < 0 ||
          this.w[k] > this.w[best] ||
          (this.w[k] === this.w[best] && this.b[k] < this.b[best])
        )
          best = k
      }
      used[q] = best
      if (best >= 0) tot += this.w[best]
    }
    for (let q = 0; q < 4; q++) {
      const k = used[q]
      outI[o + q] = k >= 0 ? this.b[k] : 0
      outW[o + q] = k >= 0 ? this.w[k] / (tot || 1) : 0
    }
  }
}

/** Vertex k's top-4 skin ← mix(its own, source vertex s's, t), top 4 kept. */
function blendSkin(
  si: Uint16Array,
  sw: Float32Array,
  k: number,
  srcI: Uint16Array,
  srcW: Float32Array,
  s: number,
  t: number
) {
  const acc = new Map<number, number>()
  for (let q = 0; q < 4; q++) {
    if (sw[k * 4 + q])
      acc.set(si[k * 4 + q], (acc.get(si[k * 4 + q]) || 0) + sw[k * 4 + q] * (1 - t))
    if (srcW[s * 4 + q])
      acc.set(srcI[s * 4 + q], (acc.get(srcI[s * 4 + q]) || 0) + srcW[s * 4 + q] * t)
  }
  const top = [...acc].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4)
  const tot = top.reduce((x, [, w]) => x + w, 0) || 1
  for (let q = 0; q < 4; q++) {
    si[k * 4 + q] = top[q] ? top[q][0] : 0
    sw[k * 4 + q] = top[q] ? top[q][1] / tot : 0
  }
}

/**
 * follow() data for a mesh laid on a shell: main vertex i rides the body
 * vertices of the shell's cut vertex ks[i], rim vertex j its source src[j].
 */
function ribbonFollow(
  shell: ShellFollow,
  ks: ArrayLike<number>,
  src: ArrayLike<number>,
  base: Float32Array
): ShellFollow {
  const n = ks.length
  const a = new Uint32Array(n)
  const b = new Uint32Array(n)
  const t = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    a[i] = shell.cut.a[ks[i]]
    b[i] = shell.cut.b[ks[i]]
    t[i] = shell.cut.t[ks[i]]
  }
  return { cut: { a, b, t }, src: Uint32Array.from(src), base: base.slice(), rest: shell.rest }
}

/**
 * Closest point on a shell's triangles (reference positions `R`, triangles
 * `tri` over the vertices `use` accepts), through a 0.1 dm cell grid: in 3D,
 * or `flat` over the `front` triangles in the (x, y) chart (the chest as a
 * height field — a 3D query there slid sideways off the bust). Returns the
 * triangle's corners + barycentrics and the dominant corner.
 */
function shellLocator(
  R: ArrayLike<number>,
  tri: ArrayLike<number>,
  use: (k: number) => boolean,
  front: (k: number) => boolean
) {
  const G = 0.1
  const cell = (v: number) => Math.floor(v / G) + 512
  const grid3 = new Map<number, number[]>()
  const grid2 = new Map<number, number[]>()
  const add = (g: Map<number, number[]>, key: number, t: number) => {
    const l = g.get(key)
    if (l) l.push(t)
    else g.set(key, [t])
  }
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t]
    const b = tri[t + 1]
    const c = tri[t + 2]
    if (!use(a) || !use(b) || !use(c)) continue
    const lo = [0, 1, 2].map((q) => cell(Math.min(R[a * 3 + q], R[b * 3 + q], R[c * 3 + q])))
    const hi = [0, 1, 2].map((q) => cell(Math.max(R[a * 3 + q], R[b * 3 + q], R[c * 3 + q])))
    const flat = front(a) && front(b) && front(c)
    for (let ix = lo[0]; ix <= hi[0]; ix++)
      for (let iy = lo[1]; iy <= hi[1]; iy++) {
        if (flat) add(grid2, ix * 1024 + iy, t)
        for (let iz = lo[2]; iz <= hi[2]; iz++) add(grid3, (ix * 1024 + iy) * 1024 + iz, t)
      }
  }
  const T = new Float64Array(9)
  const stamp = new Int32Array(Math.ceil(tri.length / 3))
  let call = 0
  return (qx: number, qy: number, qz: number, flat: boolean) => {
    const cx = cell(qx)
    const cy = cell(qy)
    const cz = cell(qz)
    let bt = -1
    let bd = Infinity
    const bw = [1, 0, 0]
    call++
    const tryTri = (t: number) => {
      if (stamp[t / 3] === call) return
      stamp[t / 3] = call
      for (let q = 0; q < 3; q++) {
        const v = tri[t + q]
        T[q * 3] = R[v * 3]
        T[q * 3 + 1] = R[v * 3 + 1]
        T[q * 3 + 2] = flat ? 0 : R[v * 3 + 2]
      }
      const d = closestBary(T, qx, qy, flat ? 0 : qz)
      if (d < bd) {
        bd = d
        bt = t
        bw[0] = CB[0]
        bw[1] = CB[1]
        bw[2] = CB[2]
      }
    }
    for (let rad = 1; rad <= 10; rad++) {
      for (let ix = cx - rad; ix <= cx + rad; ix++)
        for (let iy = cy - rad; iy <= cy + rad; iy++) {
          if (flat) {
            if (rad > 1 && Math.max(Math.abs(ix - cx), Math.abs(iy - cy)) < rad) continue
            for (const t of grid2.get(ix * 1024 + iy) || []) tryTri(t)
            continue
          }
          for (let iz = cz - rad; iz <= cz + rad; iz++) {
            if (rad > 1 && Math.max(Math.abs(ix - cx), Math.abs(iy - cy), Math.abs(iz - cz)) < rad)
              continue
            for (const t of grid3.get((ix * 1024 + iy) * 1024 + iz) || []) tryTri(t)
          }
        }
      if (bt >= 0 && bd <= (rad * G) ** 2) break
    }
    if (bt < 0) return { v: [0, 0, 0], w: [1, 0, 0], k: 0 }
    const v = [tri[bt], tri[bt + 1], tri[bt + 2]]
    const km = bw[0] >= bw[1] && bw[0] >= bw[2] ? 0 : bw[1] >= bw[2] ? 1 : 2
    return { v, w: bw.slice(), k: v[km] }
  }
}

/** closestBary's barycentrics (of corners 0, 1, 2). */
const CB = new Float64Array(3)
/**
 * Closest point of a triangle (corners packed in T) to p (Ericson, Real-Time
 * Collision Detection §5.1.5): its barycentrics → CB; returns the squared
 * distance.
 */
function closestBary(T: Float64Array, px: number, py: number, pz: number) {
  const ax = T[0]
  const ay = T[1]
  const az = T[2]
  const abx = T[3] - ax
  const aby = T[4] - ay
  const abz = T[5] - az
  const acx = T[6] - ax
  const acy = T[7] - ay
  const acz = T[8] - az
  const apx = px - ax
  const apy = py - ay
  const apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  let v = 0
  let w = 0
  if (d1 > 0 || d2 > 0) {
    const bpx = px - T[3]
    const bpy = py - T[4]
    const bpz = pz - T[5]
    const d3 = abx * bpx + aby * bpy + abz * bpz
    const d4 = acx * bpx + acy * bpy + acz * bpz
    const cpx = px - T[6]
    const cpy = py - T[7]
    const cpz = pz - T[8]
    const d5 = abx * cpx + aby * cpy + abz * cpz
    const d6 = acx * cpx + acy * cpy + acz * cpz
    const vc = d1 * d4 - d3 * d2
    const vb = d5 * d2 - d1 * d6
    const va = d3 * d6 - d5 * d4
    if (d3 >= 0 && d4 <= d3) v = 1
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3)
    else if (d6 >= 0 && d5 <= d6) w = 1
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6)
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      w = (d4 - d3) / (d4 - d3 + (d5 - d6))
      v = 1 - w
    } else if (va + vb + vc > 1e-20) {
      const den = 1 / (va + vb + vc)
      v = vb * den
      w = vc * den
    }
  }
  CB[0] = 1 - v - w
  CB[1] = v
  CB[2] = w
  const qx = ax + abx * v + acx * w - px
  const qy = ay + aby * v + acy * w - py
  const qz = az + abz * v + acz * w - pz
  return qx * qx + qy * qy + qz * qz
}

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex)
  return '#' + c.lerp(new THREE.Color(k > 0 ? '#ffffff' : '#000000'), Math.abs(k)).getHexString()
}

void TOPS
