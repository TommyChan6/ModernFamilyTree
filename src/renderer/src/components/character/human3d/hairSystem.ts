// Hair, brows, lashes and beard for the 3D human: samples roots on the
// subdivided body (by region mask), grows strands with hairStyles.ts, and
// builds skinned ribbon meshes (hairMaterial.ts) on the body's skeleton —
// roots ride their skin, long lengths blend toward the neck/chest so hair
// drapes instead of swinging rigidly with the head.
//
// Scalp hair regenerates when the shape settles (refit) or the hair state
// changes; brows / lashes / beard are cheap and also follow live expression
// changes (follow).
//
// Scalp ribbons are CLUMPS of hairs (hairMaterial draws the hairs across
// each), gathered into ~1 cm locks (clumpStrands) that share colour and curl;
// along the hairline's soft mask edge the clumps thin and baby hairs grow.
// Short cuts collide with the head alone (ears out, no torso/neck proxies);
// facial hair keeps to its own skin plane instead of the coarse radial hull.
// The brow's painted underlay is drawn by the skin shader in the brow's own
// shape (skinMaterial.ts browPaintAt).

import * as THREE from 'three'
import type { Human3DState } from '../../../../../shared/character3d'
import type { HumanBody, SurfacePart } from './HumanBody'
import { createHairMaterial, POINT_TEX_WIDTH, type HairMaterial } from './hairMaterial'
import {
  buildHull,
  cellKey,
  clumpStrands,
  collide,
  curlStrand,
  hullRadius,
  liftAbove,
  resample,
  rng,
  smoothStrand,
  volumeDepth,
  type Collider,
  type Collision,
  type Hull,
  type RootSample,
  type V3
} from './hairGroom'
import {
  BEARD_ZONES,
  HAIR_STYLE_BY_ID,
  babyHair,
  beardStrand,
  browAccept,
  browCoords,
  browField,
  browStrand,
  curlParams,
  hairAlbedo,
  hairlineEdge,
  lashStrand,
  partingStrand,
  PARTED,
  toParting,
  scalpStrand,
  styleFringe,
  styleOrnaments,
  type HeadFrame
} from './hairStyles'
import { HairOrnaments } from './hairOrnaments'
import { buildHairRig, type HairRig } from './hairRig'
import { HairDynamics, hairFeel, SLOT, SLOTS, type HairCollider } from './hairDynamics'
import { turnFrame, type Turn } from './springFrame'
import { hairVolumeSteps, type HairVolume } from './hairVolume'

interface StrandBatch {
  /** Resampled points, `points` per strand. */
  pts: Float32Array
  count: number
  points: number
  width: Float32Array
  rand: Float32Array
  clump: Float32Array
  /** Per point outerness 0..1 (volumetric shading). */
  outer: Float32Array | null
  lid: Int8Array | null
  eye: Uint8Array | null
  /** Per strand root skin weights (4 + 4). */
  rootIdx: Uint16Array
  rootW: Float32Array
  /** Per strand: the fine body vertex its root rides (−1 = none). */
  anchor?: Int32Array
  /** Per strand card flags: 1 = a fringe piece (kind +0.5), 2 = a firm root (+0.25). */
  piece?: Uint8Array
  /**
   * Scalp hair: the groom's volume (hairVolume.ts) and, per point, its
   * shading frame — mass normal + AO, and the averaged flow tangent (xyzw each).
   */
  vol?: HairVolume | null
  frame?: Float32Array | null
  flow?: Float32Array | null
}

/** What follow() needs to carry a grown set along with a live reshape. */
interface StrandTrack {
  count: number
  points: number
  anchor: Int32Array
  /** Anchor positions when grown (xyz per strand). */
  rest: Float32Array
  /** Lashes: which eye (0 l, 1 r) + both eye centres when grown. */
  eye: Uint8Array | null
  eyeRest: Float32Array
  /** The points as grown (xyz, `points` per strand — the batch's pts). */
  base: Float32Array
}

type SetName = 'scalp' | 'brows' | 'lashes' | 'beard'

/** Cut-short styles: tapered around the ears, so the ears stay out of the hull. */
const SHORT_CUTS = new Set([
  'buzz',
  'crew',
  'side-part',
  'two-block',
  'slick-back',
  'pompadour',
  'undercut',
  'messy',
  'mohawk',
  'pixie',
  'curly-short'
])

/** Hair pitch across a scalp clump (dm): ribbon width / pitch = hairs drawn. */
const HAIR_PITCH = 0.0026
/** Beard hairs are coarser and sparser. */
const BEARD_PITCH = 0.0034
/**
 * Scalp hair is drawn as hair CARDS (hairCardAtlas.ts): guides × CARD_COUNT
 * of the style's clump count, each CARD_WIDEN× a clump's width (≈ 1.5–2 cm
 * for long hair). Same coverage, a tenth of the strands to grow and draw.
 */
const CARD_COUNT = 0.14
const CARD_WIDEN = 7
/** Scalp strands at least this wide (dm) are cards; finer = single baby hairs. */
const CARD_MIN_WIDTH = 0.01
/** Rows per point interval of a falling style's scalp card (GPU Catmull-Rom). */
const CARD_SUBDIV = 3
/**
 * How far out (× the shoulder joint's offset) worn garments count as a
 * shoulder for long hair to rest on, and the shoulder ellipsoids' half-width
 * (dm). Wider made long hair tent out past the arms: a cape, which reads as
 * enormous shoulders.
 */
const SHOULDER_CAP = 1.15
const SHOULDER_RX = 0.38

export class HairSystem {
  private body: HumanBody
  private sets = new Map<
    SetName,
    { mesh: THREE.SkinnedMesh; mat: HairMaterial; track?: StrandTrack | null }
  >()
  private state: Human3DState | null = null
  private densityScale = 1
  /** The scalp style's ornaments (hairOrnaments.ts). */
  private ornaments = new HairOrnaments()
  private lights: {
    key: THREE.DirectionalLight
    rim: THREE.DirectionalLight
    hemi: THREE.HemisphereLight
    fill: THREE.DirectionalLight | null
    rim2: THREE.DirectionalLight | null
  } | null = null
  /** The scene's PMREM environment + intensity (image-based light, as skin gets). */
  private env: { tex: THREE.Texture | null; k: number } = { tex: null, k: 0 }
  private keys: Partial<Record<SetName, string>> = {}
  /** Head centre (rig space) — the hair shader's mass-normal origin. */
  private headC: V3 = [0, 7.5, 0]
  /**
   * The head frame + collision the current scalp was grown against (rest rig
   * space) — the hair bones' colliders and bind weights read them.
   */
  private scalpFrame: HeadFrame | null = null
  private scalpHull: Collision | null = null

  constructor(body: HumanBody) {
    this.body = body
  }

  setDensityScale(k: number) {
    this.densityScale = k
    this.keys = {}
    if (this.state) this.setState(this.state)
  }

  setLights(
    key: THREE.DirectionalLight,
    rim: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    fill: THREE.DirectionalLight | null = null,
    rim2: THREE.DirectionalLight | null = null
  ) {
    this.lights = { key, rim, hemi, fill, rim2 }
    for (const s of this.sets.values()) this.applyLights(s.mat)
  }

  /** The scene environment (a PMREM CubeUV texture) the hair takes its image-based light from. */
  setEnvironment(tex: THREE.Texture | null, intensity: number) {
    this.env.tex = tex && tex.mapping === THREE.CubeUVReflectionMapping ? tex : null
    this.env.k = intensity
    for (const s of this.sets.values()) this.applyLights(s.mat)
  }

  private applyLights(m: HairMaterial) {
    const l = this.lights
    if (!l) return
    const u = m.uniforms
    u.uKeyDir.value.copy(l.key.position).sub(l.key.target.position).normalize()
    u.uKeyColor.value.copy(l.key.color).multiplyScalar(l.key.intensity * 0.32)
    u.uRimDir.value.copy(l.rim.position).sub(l.rim.target.position).normalize()
    u.uRimColor.value.copy(l.rim.color).multiplyScalar(l.rim.intensity * 0.3)
    if (l.fill) {
      u.uFillDir.value.copy(l.fill.position).sub(l.fill.target.position).normalize()
      u.uFillColor.value.copy(l.fill.color).multiplyScalar(l.fill.intensity * 0.32)
    } else u.uFillColor.value.setScalar(0)
    if (l.rim2) {
      u.uRim2Dir.value.copy(l.rim2.position).sub(l.rim2.target.position).normalize()
      u.uRim2Color.value.copy(l.rim2.color).multiplyScalar(l.rim2.intensity * 0.3)
    } else u.uRim2Color.value.setScalar(0)
    u.uSky.value.copy(l.hemi.color)
    u.uGround.value.copy(l.hemi.groundColor)
    u.uAmbient.value = l.hemi.intensity
    // image-based light: the CubeUV sampler needs the PMREM's size as defines
    // (three sets them for its own materials; a recompile only when it changes)
    const tex = this.env.tex
    const h = (tex?.image as { height?: number } | undefined)?.height || 0
    const mat = m.material
    const defs = (mat.defines ||= {}) as Record<string, string | number>
    const was = defs.CUBEUV_TEXEL_HEIGHT
    if (tex && h) {
      const maxMip = Math.log2(h) - 2
      const tH = 1 / h
      if (was !== tH) {
        defs.ENVMAP_TYPE_CUBE_UV = ''
        defs.CUBEUV_TEXEL_HEIGHT = tH
        defs.CUBEUV_TEXEL_WIDTH = 1 / (3 * Math.max(Math.pow(2, maxMip), 7 * 16))
        defs.CUBEUV_MAX_MIP = maxMip.toFixed(1)
        mat.needsUpdate = true
      }
      u.uEnvMap.value = tex
      u.uEnvK.value = this.env.k
    } else {
      if (was !== undefined) {
        delete defs.ENVMAP_TYPE_CUBE_UV
        delete defs.CUBEUV_TEXEL_HEIGHT
        delete defs.CUBEUV_TEXEL_WIDTH
        delete defs.CUBEUV_MAX_MIP
        mat.needsUpdate = true
      }
      u.uEnvMap.value = null
      u.uEnvK.value = 0
    }
  }

  /** Per-frame: keep light uniforms + pixel scale in sync. */
  update(camera: THREE.PerspectiveCamera, viewportH: number) {
    const px = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, viewportH)
    for (const s of this.sets.values()) {
      s.mat.uniforms.uPxScale.value = px
      this.applyLights(s.mat)
    }
    const scalp = this.sets.get('scalp')
    if (scalp && scalp.mat.uniforms.uHasVol.value > 0.5) this.restLights(scalp.mat)
  }

  /**
   * The hair volume lives in REST rig space: hand the shader each light's
   * direction with the rig's and the head's current rotation undone (the
   * volume rides the head; the lower hair's own swing is a few degrees).
   */
  private restLights(m: HairMaterial) {
    const body = this.body
    const mesh = body.meshes.get('body')
    const head = body.boneByName.get('head')
    const hi = head ? body.bones.indexOf(head) : -1
    if (!mesh || !head || hi < 0 || !this.lights) return
    head.updateWorldMatrix(true, false)
    // rig-space skin matrix of the head: bind⁻¹ · bone · boneInverse · bind
    REST_M.copy(mesh.bindMatrixInverse)
      .multiply(head.matrixWorld)
      .multiply(body.skeleton.boneInverses[hi])
      .multiply(mesh.bindMatrix)
    REST_Q.setFromRotationMatrix(RIG_M.extractRotation(REST_M)).invert()
    body.rig.updateWorldMatrix(true, false)
    RIG_Q.setFromRotationMatrix(RIG_M.extractRotation(body.rig.matrixWorld)).invert()
    const u = m.uniforms
    const l = this.lights
    const dir = (light: THREE.DirectionalLight, out: THREE.Vector3) =>
      out
        .copy(light.position)
        .sub(light.target.position)
        .normalize()
        .applyQuaternion(RIG_Q)
        .applyQuaternion(REST_Q)
        .normalize()
    dir(l.key, u.uKeyRest.value)
    dir(l.rim, u.uRimRest.value)
    if (l.fill) dir(l.fill, u.uFillRest.value)
    if (l.rim2) dir(l.rim2, u.uRim2Rest.value)
  }

  setState(state: Human3DState) {
    this.state = state
    this.rebuild(false)
  }

  /**
   * Shape settled: everything regrows on the new surface. `lazy` (a settle
   * after a user edit) grows the scalp — the bulk of the work, ~0.3–0.7 s —
   * a few ms per frame via step(), while the tracked scalp (follow()) stays
   * on screen; the result is identical to a synchronous regrow.
   */
  refit(opts: { lazy?: boolean } = {}) {
    this.keys = {}
    this.lazyScalp = !!opts.lazy
    this.rebuild(false)
    this.lazyScalp = false
  }

  private lazyScalp = false
  private scalpJob: {
    it: Generator<void, StrandBatch | null, void>
    st: Human3DState
  } | null = null

  /** Advance a pending scalp regrow for up to `budgetMs`; true when it landed. */
  step(budgetMs: number): boolean {
    const job = this.scalpJob
    if (!job) return false
    const end = performance.now() + budgetMs
    for (;;) {
      const r = job.it.next()
      if (r.done) {
        this.scalpJob = null
        // (the latest state: a colour picked meanwhile doesn't regrow, but must show)
        const st = this.state || job.st
        this.setBatch('scalp', r.value, st)
        this.applyColors(st)
        return true
      }
      if (performance.now() >= end) return false
    }
  }

  /** Finish a pending scalp regrow now (stills, before disposal). */
  flush() {
    while (this.scalpJob && !this.step(1e9));
  }

  /** Drop a pending regrow (its surface moved on); the next settle redoes it. */
  private cancelScalpJob() {
    if (!this.scalpJob) return
    this.scalpJob = null
    delete this.keys.scalp
  }

  /**
   * Only the FACE moved (an expression settled): brows, lashes and beard
   * regrow; the scalp keeps riding the skin (follow()).
   */
  refitFace() {
    delete this.keys.brows
    delete this.keys.lashes
    delete this.keys.beard
    this.rebuild(true)
    // the tracked scalp stands for this shape version (or a colour pick
    // would regrow it)
    if (this.state && this.keys.scalp) this.keys.scalp = this.scalpKey(this.state)
  }

  /**
   * Live reshape (slider drags, expression tweens): nothing regrows — every
   * strand rides its root's skin vertex (lashes: their eye), translated in
   * the point texture. (PERF: regrowing brows/lashes/beard here cost 30–90 ms
   * a frame; this is ~1–3 ms. The settle's refit() regrows everything.)
   */
  follow() {
    const part = this.body.parts.get('body')
    if (!part) return
    // a regrow in flight was sampled on the previous surface
    this.cancelScalpJob()
    const fp = part.finePos
    const eyes = this.body.eyes
    for (const [name, set] of this.sets) {
      const tr = set.track
      const tex = set.mat.uniforms.uPoints.value as THREE.DataTexture | null
      if (!tr || !tex) continue
      const data = tex.image.data as unknown as Float32Array
      const P = tr.points
      const el = eyes.l.center
      const er = eyes.r.center
      for (let s = 0; s < tr.count; s++) {
        const a = tr.anchor[s]
        let dx = 0
        let dy = 0
        let dz = 0
        if (a >= 0) {
          dx = fp[a * 3] - tr.rest[s * 3]
          dy = fp[a * 3 + 1] - tr.rest[s * 3 + 1]
          dz = fp[a * 3 + 2] - tr.rest[s * 3 + 2]
        } else if (tr.eye) {
          const e = tr.eye[s] ? er : el
          const o = tr.eye[s] ? 3 : 0
          dx = e.x - tr.eyeRest[o]
          dy = e.y - tr.eyeRest[o + 1]
          dz = e.z - tr.eyeRest[o + 2]
        }
        // strands lie contiguously in the texture: strand s, point k → texel
        // s·P + k (rgba), and in the grown points at (s·P + k)·3
        for (let k = 0, o = s * P * 4, q = s * P * 3; k < P; k++, o += 4, q += 3) {
          data[o] = tr.base[q] + dx
          data[o + 1] = tr.base[q + 1] + dy
          data[o + 2] = tr.base[q + 2] + dz
        }
      }
      tex.needsUpdate = true
      if (name === 'lashes') {
        set.mat.uniforms.uEyeL.value.copy(el)
        set.mat.uniforms.uEyeR.value.copy(er)
      }
    }
    this.followBones()
  }

  setBlink(l: number, r: number) {
    const s = this.sets.get('lashes')
    if (!s) return
    s.mat.uniforms.uBlinkL.value = l
    s.mat.uniforms.uBlinkR.value = r
  }

  /** Everything the scalp's growth depends on. */
  private scalpKey(st: Human3DState) {
    // (PERF: colours only shade — applyColors — so picking a hair colour
    // no longer regrows the whole scalp)
    const { color: _c, tip: _t, highlight: _h, grey: _g, gloss: _s, ...shape } = st.hair
    void [_c, _t, _h, _g, _s]
    // (the top worn matters: long hair drapes over it — see buildCollision)
    return JSON.stringify([
      shape,
      this.densityScale,
      this.body.version,
      SHORT_CUTS.has(st.hair.style) ? '' : st.outfit.top
    ])
  }

  private rebuild(faceOnly: boolean) {
    const st = this.state
    const part = this.body.parts.get('body')
    if (!st || !part) return
    const frame = this.headFrame(part)
    this.headC = frame.c
    let hull: Collision | null = null
    // short cuts are tapered around the ears: leave the ears out of the hull
    // (in it, they flare every strand above them outward)
    const short = SHORT_CUTS.has(st.hair.style)
    const getHull = () => (hull ||= this.buildCollision(part, frame, !short))
    // (the top worn matters: long hair drapes over it — see buildCollision)
    const scalpKey = this.scalpKey(st)
    if (!faceOnly && this.keys.scalp !== scalpKey) {
      this.scalpJob = null
      this.keys.scalp = scalpKey
      // short cuts never reach the shoulders: the head alone (the torso hull
      // and neck proxy, padded for clothing, would shelve the nape hair out)
      const h = getHull()
      const scalpHull = short ? { ...h, torso: null, parts: [] } : h
      this.scalpFrame = frame
      this.scalpHull = scalpHull
      const it = this.growScalp(part, frame, scalpHull)
      if (this.lazyScalp && this.sets.has('scalp')) this.scalpJob = { it, st }
      else {
        let r = it.next()
        while (!r.done) r = it.next()
        this.setBatch('scalp', r.value, st)
      }
    }
    const browKey = JSON.stringify([st.brows, this.body.version])
    if (this.keys.brows !== browKey) {
      this.keys.brows = browKey
      this.setBatch('brows', this.growBrows(part), st)
    }
    const lashKey = JSON.stringify([
      st.eyes.lashLength,
      st.eyes.lashDensity,
      st.makeup.mascara,
      this.body.version
    ])
    if (this.keys.lashes !== lashKey) {
      this.keys.lashes = lashKey
      this.setBatch('lashes', this.growLashes(part), st)
    }
    const beardKey = JSON.stringify([
      st.beard.style,
      st.beard.length,
      st.beard.density,
      this.densityScale,
      this.body.version
    ])
    if (this.keys.beard !== beardKey) {
      this.keys.beard = beardKey
      // beards sit on the skin: no clothing clearance (it flares neck hair out)
      // (no beard → no hull: building it is ~10 ms)
      this.setBatch(
        'beard',
        BEARD_ZONES[st.beard.style]
          ? this.growBeard(part, frame, { ...getHull(), torsoPad: 0.02 })
          : null,
        st
      )
    }
    this.applyColors(st)
  }

  // ── Landmarks ─────────────────────────────────────────────────────────────
  private headFrame(part: SurfacePart): HeadFrame {
    const body = this.body
    const P = part.finePos
    const scalp = part.fineMasks.scalp
    let minY = Infinity
    let maxY = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    let maxX = 0
    for (let i = 0; i < scalp.length; i++) {
      if (scalp[i] < 0.5) continue
      const x = P[i * 3]
      const y = P[i * 3 + 1]
      const z = P[i * 3 + 2]
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
      if (Math.abs(x) > maxX) maxX = Math.abs(x)
    }
    const eyeY = (body.eyes.l.center.y + body.eyes.r.center.y) / 2
    const cy = (maxY + eyeY) / 2
    const cage = body.cage
    const vy = (ref: [number, number, number]) => cage[body.nearestVertex(ref) * 3 + 1]
    const shJ = body.boneHead('upperarm01.L', new THREE.Vector3())
    const shoulderY = shJ.y
    // the left ear: centroid of the translucent (thin) skin beside the head
    const thin = part.fineMasks.thin
    const ear: V3 = [0, 0, 0]
    let en = 0
    if (thin) {
      for (let i = 0; i < thin.length; i++) {
        const y = P[i * 3 + 1]
        if (thin[i] < 0.5 || P[i * 3] < 0.45 || y < eyeY - 0.8 || y > eyeY + 0.6) continue
        ear[0] += P[i * 3]
        ear[1] += y
        ear[2] += P[i * 3 + 2]
        en++
      }
    }
    return {
      ear: en ? [ear[0] / en, ear[1] / en, ear[2] / en] : undefined,
      c: [0, cy, (minZ + maxZ) / 2 + 0.05],
      rx: maxX,
      ry: maxY - cy,
      rz: (maxZ - minZ) / 2,
      eyeY,
      browY: eyeY + 0.18,
      chinY: vy([0, 6.07, 1.25]),
      mouthY: vy([0, 6.61, 1.55]),
      shoulderY,
      shoulderX: Math.abs(shJ.x),
      shoulderZ: shJ.z,
      chestY: shoulderY - 1.5,
      earX: Math.abs(body.boneHead('head', new THREE.Vector3()).x) + 0.8
    }
  }

  /** The head hull (head vertices only) + capsule/ellipsoid body proxies. */
  private buildCollision(part: SurfacePart, f: HeadFrame, ears = true): Collision {
    const P = part.finePos
    const body = this.body
    // the ears stick out of the skull: hair lies OVER them (pulled 2.5% toward
    // the head centre, so it doesn't flare out to their tips; any more and the
    // rims poke through long hair) — leaving them out entirely lets the ear
    // tips poke through long hair as dark blots
    const thin = part.fineMasks.thin
    const HP = P.slice()
    if (thin) {
      for (let i = 0; i < thin.length; i++) {
        if (thin[i] <= 0.25) continue
        for (let c = 0; c < 3; c++) HP[i * 3 + c] = f.c[c] + (P[i * 3 + c] - f.c[c]) * 0.975
      }
    }
    const hull = buildHull(
      f.c,
      HP,
      1.6,
      96,
      64,
      (i) => P[i * 3 + 1] > f.chinY - 0.12 && (ears || !thin || thin[i] <= 0.25)
    )
    const J = (name: string) => {
      const v = body.boneHead(name, new THREE.Vector3())
      return [v.x, v.y, v.z] as V3
    }
    const parts: Collider[] = []
    const neckA = J('neck01')
    const headJ = J('head')
    // neck radius: median horizontal distance of skin around mid-neck — BELOW
    // the jaw (halfway up to the head joint is above the chin: the slice took
    // in the jaw and trapezius, a radius ~1.8× the neck's, and the cylinder
    // stood 3–6 cm out behind the nape, shoving every nape strand back)
    const midY = Math.min((neckA[1] + headJ[1]) / 2, f.chinY - 0.12)
    const ds: number[] = []
    for (let i = 0; i < P.length; i += 3) {
      if (Math.abs(P[i + 1] - midY) < 0.08 && Math.abs(P[i]) < 0.6)
        ds.push(Math.hypot(P[i] - neckA[0], P[i + 2] - (neckA[2] + headJ[2]) / 2))
    }
    ds.sort((a, b) => a - b)
    parts.push({
      kind: 'capsule',
      a: neckA,
      b: [headJ[0], headJ[1] - 0.15, headJ[2]],
      r: (ds[Math.floor(ds.length * 0.6)] || 0.5) * 0.98
    })
    // torso: a radial hull around the chest (hair rests on shoulders, chest,
    // back) built from the trunk's vertices, arms excluded
    const shoulder = J('upperarm01.L')
    const hipY = J('upperleg01.L')[1]
    const xLim = Math.abs(shoulder[0]) * 1.05
    let z0 = Infinity
    let z1 = -Infinity
    for (let i = 0; i < P.length; i += 3) {
      const y = P[i + 1]
      if (y < hipY || y > neckA[1] || Math.abs(P[i]) > xLim) continue
      z0 = Math.min(z0, P[i + 2])
      z1 = Math.max(z1, P[i + 2])
    }
    const tc: V3 = [0, hipY + (neckA[1] - hipY) * 0.62, (z0 + z1) / 2]
    // the trunk's skin + the CLOTHES actually worn (Wardrobe garment shells,
    // in the same rest rig space, collars and turtlenecks included): hair
    // drapes over a draped shirt or sweater standing centimetres off the body
    const pts: number[] = []
    for (let i = 0; i < P.length; i += 3) {
      const y = P[i + 1]
      if (y > hipY - 0.6 && y < neckA[1] + 0.35 && Math.abs(P[i]) < xLim)
        pts.push(P[i], y, P[i + 2])
    }
    let clothed = false
    for (const o of body.rig.children) {
      const m = o as THREE.Mesh
      if (!m.isMesh || !m.visible || !m.name.startsWith('garment-')) continue
      const pa = m.geometry.getAttribute('position') as THREE.BufferAttribute | undefined
      if (!pa) continue
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i)
        const x = Math.abs(pa.getX(i))
        // the trunk, plus the fabric over the shoulder caps (hair resting on
        // a sweater's shoulders must not sink into it) — never the arms
        const cap = y > shoulder[1] - 0.25 && x < Math.abs(shoulder[0]) * SHOULDER_CAP
        if (y > hipY - 0.6 && y < headJ[1] && (x < xLim || cap)) {
          pts.push(pa.getX(i), y, pa.getZ(i))
          clothed = true
        }
      }
    }
    // (blurred a little more than the head: hair rounds over a collar's edge
    // instead of creasing along it)
    const torso = buildHull(tc, Float32Array.from(pts), 6, 96, 64, undefined, clothed ? 3 : 1)
    for (const s of ['L', 'R']) {
      const sh = J('upperarm01.' + s)
      // (no arm colliders: hair is groomed in the A-pose and the arms then
      // lower — colliding with where they WERE would flare the hair out)
      parts.push({
        kind: 'ellipsoid',
        c: [sh[0] * 0.85, sh[1] + 0.05, sh[2]],
        r: [SHOULDER_RX, 0.48, 0.54]
      })
    }
    // hair rests ON the fabric (the hull already holds the garments): just
    // clear its weave + the hull's blur, or strands dip under and the hair
    // reads as torn patches on the shoulders
    return { hull, torso, torsoPad: clothed ? 0.04 : 0.03, parts }
  }

  // ── Root sampling ─────────────────────────────────────────────────────────
  /**
   * Area × mask weighted samples on the fine quads. `accept` may veto a
   * candidate (brow shapes). Deterministic for a given seed.
   */
  private sampleRoots(
    part: SurfacePart,
    mask: (fine: number) => number,
    count: number,
    seed: number,
    meta?: (fine: number[], w: number[]) => { u: number; v: number; tag: number }
  ): RootSample[] & { weights?: never } {
    const q = part.sub.quads
    const P = part.finePos
    const N = part.fineNrm
    const nq = q.length / 4
    const cand: number[] = []
    const cdf: number[] = []
    let total = 0
    for (let i = 0; i < nq; i++) {
      const m = Math.max(mask(q[i * 4]), mask(q[i * 4 + 1]), mask(q[i * 4 + 2]), mask(q[i * 4 + 3]))
      if (m < 0.02) continue
      const a = q[i * 4] * 3
      const c = q[i * 4 + 2] * 3
      const b = q[i * 4 + 1] * 3
      const d = q[i * 4 + 3] * 3
      const area =
        0.5 *
        Math.hypot(
          (P[c + 1] - P[a + 1]) * (P[d + 2] - P[b + 2]) -
            (P[c + 2] - P[a + 2]) * (P[d + 1] - P[b + 1]),
          (P[c + 2] - P[a + 2]) * (P[d] - P[b]) - (P[c] - P[a]) * (P[d + 2] - P[b + 2]),
          (P[c] - P[a]) * (P[d + 1] - P[b + 1]) - (P[c + 1] - P[a + 1]) * (P[d] - P[b])
        )
      total += area * m
      cand.push(i)
      cdf.push(total)
    }
    const out: RootSample[] = []
    if (!cand.length) return out
    const R = rng(seed)
    let guard = count * 6
    while (out.length < count && guard-- > 0) {
      const x = R() * total
      let lo = 0
      let hi = cdf.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (cdf[mid] < x) lo = mid + 1
        else hi = mid
      }
      const qi = cand[lo]
      const s = R()
      const t = R()
      const ids = [q[qi * 4], q[qi * 4 + 1], q[qi * 4 + 2], q[qi * 4 + 3]]
      const w = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t]
      let m = 0
      for (let k = 0; k < 4; k++) m += mask(ids[k]) * w[k]
      if (R() > m) continue
      const p: V3 = [0, 0, 0]
      const n: V3 = [0, 0, 0]
      for (let k = 0; k < 4; k++) {
        for (let c = 0; c < 3; c++) {
          p[c] += P[ids[k] * 3 + c] * w[k]
          n[c] += N[ids[k] * 3 + c] * w[k]
        }
      }
      const nl = Math.hypot(...n) || 1
      const extra = meta ? meta(ids, w) : { u: 0, v: 0, tag: 0 }
      const root = { p, n: [n[0] / nl, n[1] / nl, n[2] / nl] as V3, ...extra } as RootSample & {
        fine: number
      }
      // nearest corner carries the skin weights
      let best = 0
      for (let k = 1; k < 4; k++) if (w[k] > w[best]) best = k
      root.fine = ids[best]
      out.push(root)
    }
    return out
  }

  // ── Growers ───────────────────────────────────────────────────────────────
  /** Scalp growth as a generator (yields every few dozen roots — see step()). */
  private *growScalp(
    part: SurfacePart,
    f: HeadFrame,
    hull: Collision
  ): Generator<void, StrandBatch | null, void> {
    const st = this.state as Human3DState
    const style = HAIR_STYLE_BY_ID.get(st.hair.style)
    if (!style || !style.count) return null
    // CARDS: each guide is a textured lock ~CARD_WIDEN× a clump's width, so
    // a tenth as many are grown (and drawn) — the game-hair way
    // (short cuts: narrower, more numerous cards — a wide card on a 3 cm
    // strand is a scale, not a lock)
    const shortCut = style.points <= 14
    const widen = shortCut ? CARD_WIDEN * 0.6 : CARD_WIDEN
    // (a short cut is ONE layer of hair over the skin: denser, or the scalp
    // shows between the cards' hairs as light speckles)
    const count = Math.round(
      style.count *
        ((CARD_COUNT * CARD_WIDEN) / widen) *
        (shortCut ? 1.6 : 1) *
        (0.35 + st.hair.density * 0.85) *
        this.densityScale
    )
    const scalp = part.fineMasks.scalp
    // u = the scalp mask at the root: < 1 along the hairline's soft edge
    const roots = this.sampleRoots(
      part,
      (i) => scalp[i],
      Math.round(count * 1.15),
      7919,
      (ids, w) => {
        let m = 0
        for (let k = 0; k < 4; k++) m += scalp[ids[k]] * w[k]
        return { u: m, v: 0, tag: 0 }
      }
    )
    const R = rng(1337)
    const RB = rng(2024)
    const cp = curlParams(styleCurl(style.id, st.hair.curl), st.hair.frizz)
    const paths: number[][] = []
    const used: RootSample[] = []
    // Without a fringe, no strand may hang across the eyes / face: hairline
    // strands that fail to sweep aside otherwise slash across the forehead
    // (a style with a fringe of its own — the two-block — has one)
    const faceX = f.earX * 0.55
    const templeX = f.earX * 0.8
    const fringed = styleFringe(style.id, st.hair.fringe) !== 'none'
    const crossesFace = (p: number[]) => {
      if (fringed) return false
      for (let k = 3; k < p.length; k += 3) {
        const y = p[k + 1]
        const ax = Math.abs(p[k])
        // (the lower forehead counts too: a hairline strand dropping across it
        // reads as a scratch on the skin; so does a temple strand slanting
        // down across the side of the forehead toward the brow tail)
        if (y < f.browY + 0.28 && y > f.chinY && ax < faceX && p[k + 2] > f.c[2] + 0.3) return true
        if (
          y < f.browY + 0.4 &&
          y > f.eyeY &&
          y < p[1] - 0.08 &&
          ax < Math.abs(p[0]) - 0.05 &&
          ax < templeX &&
          p[k + 2] > f.c[2] + 0.55
        )
          return true
        // (a lock from the front of the parting slanting down across the brow
        // tail and the outer corner of the eye, above where fallingStrand's
        // face clamp starts)
        if (
          y < f.browY + 0.1 &&
          y > f.eyeY - 0.15 &&
          ax < f.rx * 0.74 &&
          p[k + 2] > f.c[2] + f.rz * 0.45
        )
          return true
      }
      return false
    }
    const parted = PARTED.has(style.id)
    const babies: number[][] = []
    const babyRoots: RootSample[] = []
    let tried = 0
    for (const root of roots) {
      if (paths.length >= count) break
      if (++tried % 48 === 0) yield
      if (parted) toParting(root, f, st.hair.part)
      const clump = clumpRand(root.p, 0.11)
      let path = scalpStrand(style.id, root, f, st.hair, hull, R, clump)
      // (at the front of the parting: comb it back rather than lose it)
      if (path && path.length >= 6 && crossesFace(path))
        path = partingStrand(style.id, root, f, st.hair, hull, R)
      if (!path || path.length < 6 || crossesFace(path)) continue
      // the hairline's soft edge: finer clumps (fewer hairs) + a fringe of
      // short, fine baby hairs — never a hard line of thick locks
      const edge = hairlineEdge(root.u)
      // (inside a parted style's hair a card starts firm: see hairMaterial)
      if (parted && edge < 0.05) root.firmRoot = true
      // (cards rooted at the front of the parting are wider: they cover the
      // scalp either side of it, so the parting reads as a thin line)
      const partD = Math.abs(root.p[0] - f.c[0] - st.hair.part * f.rx * 0.38)
      const atPart =
        root.p[2] > f.c[2] && root.p[1] > f.browY + 0.3 ? 1 - Math.min(1, partD / 0.25) : 0
      ;(root as RootSample & { wk?: number }).wk =
        (1 - edge * 0.7) * widen * (root.cardK ?? 1) * (1 + 0.7 * atPart)
      paths.push(path)
      used.push(root)
      // (one or two per edge root: a hairline is a fuzz of fine hairs)
      for (let k = 0; k < 2; k++) {
        if (edge > 0.1 && style.id !== 'buzz' && RB() < edge * 0.85) {
          const baby = babyHair(root, path, RB)
          if (baby) {
            babies.push(baby)
            babyRoots.push({ ...root, wk: 0.06 } as RootSample)
          }
        }
      }
    }
    // baby hairs ride in the same batch (single hairs: width < one pitch)
    for (let i = 0; i < babies.length; i++) {
      paths.push(babies[i])
      used.push(babyRoots[i])
    }
    yield
    return yield* this.toBatchSteps(
      part,
      paths,
      used,
      style.points,
      style.width,
      (b, i, o) => {
        const clump = b.clump[i]
        curlStrand(b.pts, o, b.points, {
          ...cp,
          // even straight hair has a slight per-clump wave + flyaways
          wave: Math.max(cp.wave, 0.012),
          // (a card is a lock: frizz lives in its texture — jittering the
          // guide kinks and twists the whole centimetre-wide card into a worm)
          frizz: Math.max(cp.frizz * 0.25, 0.002),
          phase: clump * 7.3 + b.rand[i] * 0.35,
          jitter: R,
          from: 0.08
        })
      },
      f,
      { hull, margin: 0.016 },
      style.id === 'buzz' || style.id === 'crew'
        ? null
        : // (cards are locks already: only a hint of gathering, or they stack)
          { strength: 0.1 + cp.curl * 1.2 + st.hair.frizz * 0.05, vary: 0.2 }
    )
  }

  /**
   * Brow coordinates per fine (welded) vertex, computed from
   * the reference positions (`browField`) — the baked browU/browV masks are
   * band-premultiplied, so their subdivided edges held garbage u/v.
   */
  private browFields = new WeakMap<
    SurfacePart,
    { fine: ReturnType<typeof browField>; ref: Float32Array }
  >()
  private browFieldOf(part: SurfacePart) {
    let f = this.browFields.get(part)
    if (f) return f
    const attr = part.geometry.attributes.aRef as THREE.BufferAttribute | undefined
    if (!attr) return null
    const ref = attr.array as Float32Array
    const n = attr.count
    const fineRef = new Float32Array(part.sub.fineCount * 3)
    const toFine = part.topo.toFine
    for (let i = 0; i < n; i++) {
      const j = toFine[i] * 3
      fineRef[j] = ref[i * 3]
      fineRef[j + 1] = ref[i * 3 + 1]
      fineRef[j + 2] = ref[i * 3 + 2]
    }
    f = { fine: browField(fineRef, part.sub.fineCount), ref: fineRef }
    this.browFields.set(part, f)
    return f
  }

  private growBrows(part: SurfacePart): StrandBatch | null {
    const st = this.state as Human3DState
    if (st.brows.style === 'none') return null
    const field = this.browFieldOf(part)
    if (!field) return null
    const env = field.fine.w
    const ref = field.ref
    const R = rng(4242)
    const b = st.brows
    const male = Math.min(1, Math.max(0, st.body.gender))
    // many FINE hairs (~300/cm², like a real brow): a few thick ones read as
    // scratches, not a brow
    const count = Math.round(3200 * (0.4 + b.density * 0.9) * (b.style === 'bushy' ? 1.3 : 1))
    const roots = this.sampleRoots(
      part,
      (i) => env[i],
      count * 3,
      271,
      (ids, w) => {
        let x = 0
        let y = 0
        let z = 0
        for (let k = 0; k < 4; k++) {
          x += ref[ids[k] * 3] * w[k]
          y += ref[ids[k] * 3 + 1] * w[k]
          z += ref[ids[k] * 3 + 2] * w[k]
        }
        const c = browCoords(x, y, z)
        return { u: c.u, v: c.v, tag: 0 }
      }
    )
    const paths: number[][] = []
    const used: RootSample[] = []
    for (const r of roots) {
      if (paths.length >= count) break
      if (!browAccept(b.style, b.thickness, b.arch, r.u, r.v, R, male)) continue
      paths.push(browStrand(b.style, r, R, b.thickness, b.arch, male))
      used.push(r)
    }
    return this.toBatch(part, paths, used, 5, 0.0015, null, null)
  }

  /**
   * Lash lines from MakeHuman's eyelash helper strips (part of the cage, so
   * they follow every morph): per angular bin along the lid, the vertex
   * nearest the eye is the root and the farthest gives the lash direction.
   */
  private lashArcs(side: 'l' | 'r', upper: boolean) {
    const group = this.body.asset.groups[`${side}-eyelashes-${upper ? 2 : 1}`]
    if (!group) return null
    const cage = this.body.cage
    const e = this.body.eyes[side].center
    const vs = [...new Set(group.quads)]
    const xs = vs.map((v) => Math.abs(cage[v * 3]))
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    const BINS = 14
    const roots: (V3 | null)[] = Array(BINS).fill(null)
    const tips: (V3 | null)[] = Array(BINS).fill(null)
    const rd = Array(BINS).fill(Infinity)
    const td = Array(BINS).fill(-Infinity)
    vs.forEach((v, i) => {
      const b = Math.min(BINS - 1, Math.floor(((xs[i] - x0) / Math.max(1e-6, x1 - x0)) * BINS))
      const p: V3 = [cage[v * 3], cage[v * 3 + 1], cage[v * 3 + 2]]
      const d = Math.hypot(p[0] - e.x, p[1] - e.y, p[2] - e.z)
      if (d < rd[b]) {
        rd[b] = d
        roots[b] = p
      }
      if (d > td[b]) {
        td[b] = d
        tips[b] = p
      }
    })
    const r = roots
      .map((p, i) => (p && tips[i] ? { p, t: tips[i] as V3 } : null))
      .filter(Boolean) as { p: V3; t: V3 }[]
    return r.length >= 3 ? r : null
  }

  private growLashes(part: SurfacePart): StrandBatch | null {
    const st = this.state as Human3DState
    const R = rng(99)
    const paths: number[][] = []
    const used: (RootSample & { fine: number })[] = []
    const lids: number[] = []
    const eyes: number[] = []
    const groups: number[] = []
    const mascara = st.makeup.mascara
    const length = st.eyes.lashLength + mascara * 0.35
    const density = st.eyes.lashDensity + mascara * 0.3
    for (const side of ['l', 'r'] as const) {
      const e = this.body.eyes[side].center
      const eyeC: V3 = [e.x, e.y, e.z]
      for (const upper of [true, false]) {
        const arc = this.lashArcs(side, upper)
        if (!arc) continue
        // upper ~100 per lid; lower few and sparse (they read as a soft
        // line, never as spider legs)
        const count = Math.round((upper ? 110 : 40) * (0.4 + density * 0.9))
        for (let k = 0; k < count; k++) {
          const u = Math.min(0.999, (k + R() * 0.9) / count)
          if (!upper && (u < 0.18 || u > 0.92)) continue
          const f = u * (arc.length - 1)
          const j = Math.min(arc.length - 2, Math.floor(f))
          const t = f - j
          const lerp = (a: V3, b: V3): V3 => [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t
          ]
          const p = lerp(arc[j].p, arc[j + 1].p)
          const tip = lerp(arc[j].t, arc[j + 1].t)
          const dir = [tip[0] - p[0], tip[1] - p[1], tip[2] - p[2]]
          const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1
          const root = {
            p,
            n: [dir[0] / dl, dir[1] / dl, dir[2] / dl] as V3,
            u,
            v: 0,
            tag: 0,
            fine: -1
          }
          paths.push(lashStrand(root, eyeC, upper, length, R))
          used.push(root)
          lids.push(upper ? 1 : -1)
          eyes.push(side === 'l' ? 0 : 1)
          // neighbouring lashes cling together in little clumps of 2–4
          groups.push(
            (side === 'l' ? 0 : 5000) + (upper ? 0 : 2500) + Math.floor(k / (2 + (k % 3)))
          )
        }
      }
    }
    const b = this.toBatch(part, paths, used, 6, 0.0021 + mascara * 0.0012, null, null)
    if (!b) return null
    clumpStrands(b.pts, b.points, groups, () => 0.35 + mascara * 0.35, 0.35)
    for (let i = 0; i < b.count; i++) if (lids[i] < 0) b.width[i] *= 0.6
    b.lid = Int8Array.from(lids)
    b.eye = Uint8Array.from(eyes)
    // lids ride the head bone
    const head = this.body.bones.findIndex((x) => x.name === 'head')
    for (let i = 0; i < b.count; i++) {
      b.rootIdx.set([head, 0, 0, 0], i * 4)
      b.rootW.set([1, 0, 0, 0], i * 4)
    }
    return b
  }

  private growBeard(part: SurfacePart, f: HeadFrame, hull: Collision): StrandBatch | null {
    const st = this.state as Human3DState
    const spec = BEARD_ZONES[st.beard.style]
    if (!spec) return null
    const zones = ['beard', 'mustache', 'goatee', 'sideburn', 'neck'] as const
    const masks = zones.map((z) => part.fineMasks[z])
    const weights = zones.map((z) => spec.zones[z] || 0)
    const mask = (i: number) => {
      let m = 0
      for (let k = 0; k < zones.length; k++) m = Math.max(m, masks[k][i] * weights[k])
      return m
    }
    const count = Math.round(spec.count * (0.35 + st.beard.density * 0.9) * this.densityScale)
    const roots = this.sampleRoots(part, mask, count, 5150, (ids, w) => {
      // tag = dominant zone (mustache / goatee / sideburn / neck beat cheeks)
      let tag = 0
      let best = 0
      for (let k = 1; k < zones.length; k++) {
        let m = 0
        for (let c = 0; c < 4; c++) m += masks[k][ids[c]] * w[c]
        m *= weights[k] || 0
        if (m > best + 0.15) {
          best = m
          tag = k
        }
      }
      return { u: 0, v: 0, tag }
    })
    const R = rng(777)
    const paths = roots.map((r) => beardStrand(st.beard.style, r, f, st.beard.length, hull, R))
    const pts = spec.length > 0.15 ? 10 : spec.length > 0.04 ? 6 : 3
    const cp = curlParams(Math.min(0.55, 0.25 + st.hair.curl * 0.3), 0.35)
    const b = this.toBatch(
      part,
      paths,
      roots,
      pts,
      // stubble = single hairs; beards = small clumps (2–3 coarse hairs)
      spec.length < 0.03 ? 0.0016 : spec.length <= 0.13 ? 0.0058 : 0.0092,
      spec.length > 0.15
        ? (b, i, o) => {
            curlStrand(b.pts, o, b.points, {
              ...cp,
              curl: cp.curl * 0.4,
              period: 0.3,
              phase: b.clump[i] * 5,
              jitter: R,
              from: 0.2
            })
          }
        : null,
      null,
      { hull, margin: 0.005, local: true }
    )
    if (b) {
      // a beard is a mat: the roots sit deep in it (dark), the tips on its
      // surface — the inner volume that keeps a white beard from looking chalky
      b.outer = new Float32Array(b.count * b.points)
      for (let i = 0; i < b.count; i++)
        for (let k = 0; k < b.points; k++)
          b.outer[i * b.points + k] = Math.min(
            1,
            0.3 + 0.6 * Math.pow(k / Math.max(1, b.points - 1), 0.7) + (b.rand[i] - 0.5) * 0.3
          )
    }
    return b
  }

  // ── Geometry ──────────────────────────────────────────────────────────────
  /** toBatchSteps run to completion (brows, lashes, beard: small sets). */
  private toBatch(...args: Parameters<HairSystem['toBatchSteps']>): StrandBatch | null {
    const it = this.toBatchSteps(...args)
    let r = it.next()
    while (!r.done) r = it.next()
    return r.value
  }

  /** Paths → a strand batch, yielding between groups of strands (step()). */
  private *toBatchSteps(
    part: SurfacePart,
    paths: number[][],
    roots: RootSample[],
    points: number,
    width: number,
    post: ((b: StrandBatch, i: number, o: number) => void) | null,
    f: HeadFrame | null,
    /**
     * Re-project every point out of the body after resampling + curling.
     * `local`: facial hair — keep above the root's own skin plane, and use the
     * (coarse, inflated) head hull only once a strand is well clear of it.
     */
    clear: { hull: Collision; margin: number; local?: boolean } | null = null,
    /**
     * Gather strands into locks (0..1 pull toward the lock's mean path). Locks
     * = strands rooted in the same ~1 cm cell that head the same way.
     */
    locks: { strength: number; vary: number } | null = null
  ): Generator<void, StrandBatch | null, void> {
    const count = paths.length
    if (!count) return null
    const R = rng(31337)
    const b: StrandBatch = {
      pts: new Float32Array(count * points * 3),
      count,
      points,
      width: new Float32Array(count),
      rand: new Float32Array(count),
      clump: new Float32Array(count),
      outer: f ? new Float32Array(count * points) : null,
      lid: null,
      eye: null,
      rootIdx: new Uint16Array(count * 4),
      rootW: new Float32Array(count * 4),
      anchor: new Int32Array(count),
      piece: new Uint8Array(count)
    }
    for (let i = 0; i < count; i++) {
      if (i % 512 === 511) yield
      ;(b.piece as Uint8Array)[i] = (roots[i].piece ? 1 : 0) | (roots[i].firmRoot ? 2 : 0)
      resample(paths[i], points, b.pts, i * points * 3)
      b.width[i] = width * (0.75 + R() * 0.5) * ((roots[i] as RootSample & { wk?: number }).wk ?? 1)
      b.rand[i] = R()
      b.clump[i] = clumpRand(roots[i].p, 0.11)
      const rootFine = (roots[i] as RootSample & { fine?: number }).fine ?? -1
      ;(b.anchor as Int32Array)[i] = rootFine >= 0 ? rootFine : -1
      const fine = Math.max(0, (roots[i] as RootSample & { fine?: number }).fine ?? 0)
      for (let k = 0; k < 4; k++) {
        b.rootIdx[i * 4 + k] = part.fineSkinIndex[fine * 4 + k]
        b.rootW[i * 4 + k] = part.fineSkinWeight[fine * 4 + k]
      }
    }
    if (locks && points > 4) {
      // lock = root cell (~1.1 cm) + where the strand is headed (cell of its
      // 40% point): strands either side of a parting never share a lock
      const groups = new Uint32Array(count)
      const km = Math.round((points - 1) * 0.4)
      for (let i = 0; i < count; i++) {
        const o = i * points * 3
        const m = o + km * 3
        const g = cellKey(
          Math.floor(b.pts[o] / 0.11),
          Math.floor(b.pts[o + 1] / 0.11),
          Math.floor(b.pts[o + 2] / 0.11),
          cellKey(
            Math.floor(b.pts[m] / 0.45),
            Math.floor(b.pts[m + 1] / 0.45),
            Math.floor(b.pts[m + 2] / 0.45)
          )
        )
        // single (baby) hairs stay out of the locks
        groups[i] = b.width[i] < width * 0.2 ? 0x7fffffff - i : g
        if (groups[i] !== g) continue
        // a lock shares its colour + curl phase
        b.clump[i] = (g % 100003) / 100003
      }
      clumpStrands(
        b.pts,
        points,
        groups,
        (g) => locks.strength + ((g % 997) / 997 - 0.5) * locks.vary
      )
    }
    // long strands: relax the kinks collisions leave (the bend off the skull,
    // over a collar) — the clearance pass below keeps them out of the body
    // (not a braid: its weave IS the kinks)
    yield
    if (points >= 18 && this.state?.hair.style !== 'braid')
      for (let i = 0; i < count; i++) {
        if (i % 256 === 255) yield
        smoothStrand(b.pts, i * points * 3, points, 2)
      }
    for (let i = 0; i < count; i++) {
      if (i % 48 === 47) yield
      post?.(b, i, i * points * 3)
      if (clear) {
        // Resampling cuts chords across the curved skull and the curl/frizz
        // pass jiggles points with no collision — either one sinks segments
        // into the scalp, where only dashes of each strand peek out. Push
        // every point (roots excepted, ramping in) back above the skin.
        const o = i * points * 3
        const r = roots[i]
        for (let k = 1; k < points; k++) {
          const m = clear.margin * Math.min(1, 0.35 + k * 0.35)
          if (!clear.local) {
            collide(clear.hull, b.pts, o + k * 3, m)
            continue
          }
          liftAbove(b.pts, o + k * 3, r.p, r.n, m)
          const a = o + k * 3
          const far = Math.hypot(b.pts[a] - r.p[0], b.pts[a + 1] - r.p[1], b.pts[a + 2] - r.p[2])
          if (far > 0.3) collide(clear.hull, b.pts, a, m)
        }
      }
    }
    yield
    if (f && b.outer) {
      // outerness: depth within the hair volume (0 at the scalp / innermost
      // layer … 1 on the visible surface), smooth by construction, plus a
      // little per-strand scatter
      volumeDepth(b.pts, f.c, b.outer)
      for (let i = 0; i < count; i++) {
        const j = (b.rand[i] - 0.5) * 0.16
        for (let k = 0; k < points; k++) {
          const q = i * points + k
          b.outer[q] = Math.min(1, Math.max(0, b.outer[q] * 0.92 + 0.06 + j))
        }
      }
      // the hair VOLUME: the whole groom (+ head / neck / torso as solid)
      // voxelized → per-point mass normal, flow and AO, and a 3D density the
      // shader marches toward each light — a patch of hair shades as one
      if (clear && !clear.local) {
        const r = yield* hairVolumeSteps(b.pts, count, points, {
          width: b.width,
          solid: solidOf(clear.hull),
          center: f.c
        })
        b.vol = r.vol
        b.frame = r.frames.frame
        b.flow = r.frames.flow
      }
    }
    return b
  }

  private setBatch(name: SetName, batch: StrandBatch | null, st: Human3DState) {
    // the style's ties / ribbons / crown / pins come and go with its scalp
    if (name === 'scalp') {
      const f = this.scalpFrame
      const H = this.scalpHull
      this.ornaments.set(
        batch && f && H ? styleOrnaments(st.hair.style, f, st.hair, H) : null,
        this.body
      )
    }
    const old = this.sets.get(name)
    if (old) {
      old.mesh.removeFromParent()
      old.mesh.geometry.dispose()
      old.mat.uniforms.uPoints.value?.dispose()
      old.mat.uniforms.uFrame.value?.dispose()
      old.mat.uniforms.uFlow.value?.dispose()
      old.mat.uniforms.uVol.value?.dispose()
    }
    if (!batch) {
      if (old) {
        old.mat.material.dispose()
        old.mat.depthMaterial.dispose()
      }
      this.sets.delete(name)
      if (name === 'scalp') this.onScalpBatch(null, null)
      return
    }
    const mat = old?.mat || createHairMaterial()
    const geo = this.buildGeometry(batch, name, mat)
    const mesh = new THREE.SkinnedMesh(geo, mat.material)
    mesh.customDepthMaterial = mat.depthMaterial
    // alpha-to-coverage needs MSAA: without it ('fast'), dither the hair pattern
    mesh.onBeforeRender = (renderer) => {
      const rt = renderer.getRenderTarget()
      mat.uniforms.uDither.value = rt && rt.samples > 0 ? 0 : 1
    }
    mesh.castShadow = name === 'scalp' || name === 'beard'
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.name = 'hair-' + name
    mesh.layers.set(1) // HumanStage HAIR_LAYER: drawn, but not in the AO pre-pass
    this.body.rig.add(mesh)
    mesh.bind(this.body.skeleton, this.body.meshes.get('body')?.bindMatrix)
    if (name === 'lashes') {
      mat.uniforms.uEyeL.value.copy(this.body.eyes.l.center)
      mat.uniforms.uEyeR.value.copy(this.body.eyes.r.center)
    }
    this.sets.set(name, { mesh, mat, track: this.trackOf(batch) })
    this.applyLights(mat)
    if (name === 'scalp') this.onScalpBatch(batch, mat)
    void st
  }

  /** Remember where a set's roots sat when grown (for follow()). */
  private trackOf(b: StrandBatch): StrandTrack | null {
    const part = this.body.parts.get('body')
    if (!part || !b.anchor) return null
    const rest = new Float32Array(b.count * 3)
    for (let s = 0; s < b.count; s++) {
      const a = b.anchor[s]
      if (a < 0) continue
      rest[s * 3] = part.finePos[a * 3]
      rest[s * 3 + 1] = part.finePos[a * 3 + 1]
      rest[s * 3 + 2] = part.finePos[a * 3 + 2]
    }
    const { l, r } = this.body.eyes
    return {
      count: b.count,
      points: b.points,
      anchor: b.anchor,
      rest,
      eye: b.eye,
      eyeRest: Float32Array.of(
        l.center.x,
        l.center.y,
        l.center.z,
        r.center.x,
        r.center.y,
        r.center.z
      ),
      base: b.pts
    }
  }

  /**
   * Instanced ribbons: one template ribbon (P points × 2 sides), one instance
   * per strand; points in a float texture, per-strand data as instance
   * attributes (see hairMaterial.ts).
   */
  private buildGeometry(b: StrandBatch, name: SetName, mat: HairMaterial) {
    const P = b.points
    const perRow = Math.max(1, Math.floor(POINT_TEX_WIDTH / P))
    const rows = Math.ceil(b.count / perRow)
    const tex = new Float32Array(perRow * P * rows * 4)
    for (let s = 0; s < b.count; s++) {
      const row = Math.floor(s / perRow)
      const col = (s % perRow) * P
      for (let k = 0; k < P; k++) {
        const o = (row * perRow * P + col + k) * 4
        const src = (s * P + k) * 3
        tex[o] = b.pts[src]
        tex[o + 1] = b.pts[src + 1]
        tex[o + 2] = b.pts[src + 2]
        tex[o + 3] = b.outer ? b.outer[s * P + k] : 0.75
      }
    }
    const dt = new THREE.DataTexture(tex, perRow * P, rows, THREE.RGBAFormat, THREE.FloatType)
    dt.minFilter = THREE.NearestFilter
    dt.magFilter = THREE.NearestFilter
    dt.needsUpdate = true
    const u = mat.uniforms
    u.uPoints.value = dt
    u.uPerRow.value = perRow
    u.uP.value = P
    // the per-point shading frame (same texel layout as the points)
    const pointTex = (src: Float32Array) => {
      const d = new Float32Array(perRow * P * rows * 4)
      for (let s = 0; s < b.count; s++) {
        const o = (Math.floor(s / perRow) * perRow * P + (s % perRow) * P) * 4
        d.set(src.subarray(s * P * 4, (s + 1) * P * 4), o)
      }
      const t = new THREE.DataTexture(d, perRow * P, rows, THREE.RGBAFormat, THREE.FloatType)
      t.minFilter = THREE.NearestFilter
      t.magFilter = THREE.NearestFilter
      t.needsUpdate = true
      return t
    }
    u.uFrame.value = b.frame ? pointTex(b.frame) : null
    u.uFlow.value = b.flow ? pointTex(b.flow) : null
    u.uHasFrame.value = b.frame && b.flow ? 1 : 0
    // ...and the volume itself, as a 3D texture (half floats: linear
    // filtering on every WebGL2 device)
    const v = b.vol
    if (v) {
      const half = new Uint16Array(v.dens.length)
      for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(v.dens[i])
      const t3 = new THREE.Data3DTexture(half, v.nx, v.ny, v.nz)
      t3.format = THREE.RedFormat
      t3.type = THREE.HalfFloatType
      t3.minFilter = THREE.LinearFilter
      t3.magFilter = THREE.LinearFilter
      t3.wrapS = t3.wrapT = t3.wrapR = THREE.ClampToEdgeWrapping
      t3.unpackAlignment = 1
      t3.needsUpdate = true
      u.uVol.value = t3
      u.uVolMin.value.set(v.min[0], v.min[1], v.min[2])
      u.uVolInvDims.value.set(1 / v.nx, 1 / v.ny, 1 / v.nz)
      u.uVolInvCell.value = 1 / v.cell
      u.uHasVol.value = 1
    } else {
      u.uVol.value = null
      u.uHasVol.value = 0
    }
    const body = this.body
    const bi = (n: string) =>
      Math.max(
        0,
        body.bones.findIndex((x) => x.name === n)
      )
    u.uScalpBlend.value = name === 'scalp' ? 1 : 0
    // short cuts show the dense upper part of each lock (their cards are a
    // few cm: a full lock tapers each one to a spike)
    const style = this.state ? HAIR_STYLE_BY_ID.get(this.state.hair.style) : null
    u.uCardV.value =
      name === 'scalp' && style && style.points <= 14 && style.id !== 'two-block' ? 0.55 : 1
    // scalp hair + beards are clumps of hairs; brows and lashes single hairs
    u.uHairPitch.value = name === 'scalp' ? HAIR_PITCH : name === 'beard' ? BEARD_PITCH : 1
    u.uHeadY.value = body.boneHead('head', new THREE.Vector3()).y
    u.uNeckY.value = body.boneHead('neck01', new THREE.Vector3()).y
    u.uBlendBones.value.set(bi('head'), bi('neck02'), bi('spine01'))

    // Template ribbon. Scalp cards of falling styles are SUBDIVIDED between
    // their points (the shader runs a Catmull-Rom spline through them): a card
    // over the crown or round a shoulder curves instead of kinking every point
    // — the silhouette's polygon corners. (Short cuts, brows, lashes, beards:
    // short strands, many instances — one row per point.)
    const sub = name === 'scalp' && style && style.points > 14 ? CARD_SUBDIV : 1
    const segRows = (P - 1) * sub + 1
    const aK = new Float32Array(segRows * 2 * 2)
    for (let r = 0; r < segRows; r++) {
      const x = r / sub
      aK.set([x, -1, x, 1], r * 4)
    }
    const index: number[] = []
    for (let r = 0; r < segRows - 1; r++) {
      const a = r * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const g = new THREE.InstancedBufferGeometry()
    g.instanceCount = b.count
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segRows * 2 * 3), 3))
    g.setAttribute('aK', new THREE.BufferAttribute(aK, 2))
    g.setIndex(index)
    // Per strand
    const kind = name === 'scalp' ? 0 : name === 'brows' ? 1 : name === 'lashes' ? 2 : 3
    const strand = new Float32Array(b.count * 4)
    const lid = new Float32Array(b.count * 2)
    for (let s = 0; s < b.count; s++) {
      // scalp: textured cards (4); the hairline's fine baby hairs stay single (0)
      const k =
        kind === 0 && b.width[s] > CARD_MIN_WIDTH
          ? 4 + ((b.piece?.[s] ?? 0) & 1) * 0.5 + ((b.piece?.[s] ?? 0) & 2) * 0.125
          : kind
      strand.set([b.width[s], b.rand[s], b.clump[s], k], s * 4)
      lid.set([b.lid ? b.lid[s] : 0, b.eye ? b.eye[s] : 0], s * 2)
    }
    g.setAttribute('aStrand', new THREE.InstancedBufferAttribute(strand, 4))
    g.setAttribute('aLid', new THREE.InstancedBufferAttribute(lid, 2))
    g.setAttribute('skinIndex', new THREE.InstancedBufferAttribute(Float32Array.from(b.rootIdx), 4))
    g.setAttribute('skinWeight', new THREE.InstancedBufferAttribute(b.rootW, 4))
    return g
  }

  private applyColors(st: Human3DState) {
    const grey = Math.max(st.hair.grey, Math.min(1, Math.max(0, (st.body.age - 45) / 40)) * 0.6)
    const set = (
      name: SetName,
      root: string,
      tip: string,
      opts: {
        gloss?: number
        tipFade?: number
        dark?: number
        highlight?: string
        hAmt?: number
        grey?: number
        /** Hair-mass shading amount (see hairMaterial uMass). */
        mass?: number
        /** Strand-to-strand brightness variation (see hairMaterial uStreak). */
        streak?: number
        /** Rim / back-light response (see hairMaterial uRimK). */
        rim?: number
        /** White highlight strength (see hairMaterial uSpecK). */
        spec?: number
        /** How far highlights follow the averaged flow (see hairMaterial uFlowK). */
        flow?: number
      }
    ) => {
      const s = this.sets.get(name)
      if (!s) return
      const u = s.mat.uniforms
      u.uHeadC.value.set(this.headC[0], this.headC[1], this.headC[2])
      setAlbedo(u.uRoot.value, root)
      setAlbedo(u.uTip.value, tip || root)
      if (opts.highlight) setAlbedo(u.uHighlight.value, opts.highlight)
      setAlbedo(u.uGreyColor.value, GREY_HAIR)
      u.uHighlightAmt.value = opts.hAmt ?? 0
      u.uGloss.value = opts.gloss ?? 0.5
      u.uTipFade.value = opts.tipFade ?? 0.2
      u.uDarkRoots.value = opts.dark ?? 0.4
      u.uGrey.value = opts.grey ?? 0
      u.uMass.value = opts.mass ?? 0
      u.uStreak.value = opts.streak ?? 0.5
      u.uRimK.value = opts.rim ?? 1
      u.uSpecK.value = opts.spec ?? 1
      u.uFlowK.value = opts.flow ?? 0.7
    }
    // fine hairs packed densely read darker than their own colour (light is
    // trapped between them): brows, lashes and stubble are absorbing + matte
    const deepen = (hex: string, k: number) =>
      '#' + new THREE.Color(hex).lerp(new THREE.Color('#000000'), k).getHexString()
    const h = st.hair
    set('scalp', h.color, h.tip || h.color, {
      gloss: h.gloss,
      highlight: h.highlight || h.color,
      hAmt: h.highlight ? 0.22 : 0,
      grey,
      tipFade: h.style === 'buzz' ? 0.5 : 0.22,
      dark: 0.45,
      mass: 1,
      // (light short hair needs its lock structure, or it reads as plaster)
      streak: SHORT_CUTS.has(h.style) ? 0.45 + 0.35 * lightness(h.color) : 1,
      // straight hair's highlights run as one band along the hairstyle's
      // flow; coils have no shared flow — their glints are their own
      flow: 0.75 - 0.6 * Math.min(1, Math.max(0, (styleCurl(h.style, h.curl) - 0.3) / 0.5))
    })
    const brow = deepen(st.brows.color, 0.3)
    set('brows', brow, brow, {
      gloss: 0.1,
      tipFade: 0.45,
      dark: 0.1,
      grey: grey * 0.7,
      mass: 0.45,
      rim: 0.2,
      spec: 0.2
    })
    // lashes are darker than the brows (and near-black with mascara)
    const lash = new THREE.Color(st.brows.color).lerp(
      new THREE.Color('#050505'),
      0.72 + st.makeup.mascara * 0.28
    )
    set('lashes', '#' + lash.getHexString(), '#' + lash.getHexString(), {
      gloss: 0.12 + st.makeup.mascara * 0.45,
      tipFade: 0.35,
      dark: 0,
      rim: 0.3,
      spec: 0.5
    })
    // stubble: dark, matte specks in the skin's shade — never glinting salt
    const stubble = st.beard.style === 'stubble'
    const beard = stubble ? deepen(st.beard.color, 0.45) : st.beard.color
    set('beard', beard, beard, {
      gloss: stubble ? 0.03 : 0.3,
      tipFade: 0.35,
      dark: 0.3,
      grey,
      mass: stubble ? 0.6 : 0.25,
      rim: stubble ? 0.08 : 0.6,
      spec: stubble ? 0.1 : 0.7
    })
  }

  dispose() {
    this.scalpJob = null
    for (const s of this.sets.values()) {
      s.mesh.removeFromParent()
      s.mesh.geometry.dispose()
      s.mat.uniforms.uPoints.value?.dispose()
      s.mat.uniforms.uFrame.value?.dispose()
      s.mat.uniforms.uFlow.value?.dispose()
      s.mat.uniforms.uVol.value?.dispose()
      s.mat.material.dispose()
      s.mat.depthMaterial.dispose()
    }
    this.sets.clear()
    this.onScalpBatch(null, null)
    this.ornaments.dispose()
  }

  // ── Hair bones (hairRig.ts + hairDynamics.ts) ──────────────────────────────
  /**
   * A new scalp batch is on screen (or none: batch null): build its bone
   * chains + per-point binding, upload them to `mat`, reset the simulation.
   */
  private onScalpBatch(batch: StrandBatch | null, mat: HairMaterial | null) {
    this.disposeBones()
    const st = this.state
    const H = this.scalpHull
    const mesh = this.sets.get('scalp')?.mesh
    if (!batch || !mat || !H || !st || !mesh) return
    const t0 = performance.now()
    const rig = buildHairRig({
      pts: batch.pts,
      count: batch.count,
      points: batch.points,
      width: batch.width,
      minWidth: CARD_MIN_WIDTH,
      head: H.hull,
      // (fringes / bangs over the face get light chains of their own)
      face: this.scalpFrame
    })
    this.boneStats.chains = rig.chains
    this.boneStats.joints = rig.joints
    if (!rig.chains) {
      this.boneStats.build = performance.now() - t0
      return
    }
    const u = mat.uniforms
    const dyn = new HairDynamics(rig, {
      feel: hairFeel(st.hair.style, st.hair.curl),
      colliders: this.boneColliders(H),
      headY: u.uHeadY.value,
      neckY: u.uNeckY.value
    })
    // the binding in the point texture's layout (strand s, point k → texel
    // s·P + k of a perRow·P-wide texture: the same linear order as rig.bind)
    const P = batch.points
    const perRow = u.uPerRow.value
    const rows = Math.ceil(batch.count / perRow)
    const data = new Float32Array(perRow * P * rows * 4)
    data.set(rig.bind)
    const bindTex = new THREE.DataTexture(data, perRow * P, rows, THREE.RGBAFormat, THREE.FloatType)
    const boneTex = new THREE.DataTexture(
      dyn.transforms,
      dyn.texWidth,
      dyn.texHeight,
      THREE.RGBAFormat,
      THREE.FloatType
    )
    for (const t of [bindTex, boneTex]) {
      t.minFilter = THREE.NearestFilter
      t.magFilter = THREE.NearestFilter
      t.needsUpdate = true
    }
    u.uHairBind.value = bindTex
    u.uHairBones.value = boneTex
    u.uHairBonesOn.value = 1
    const names = ['head', 'neck02', 'spine01', 'clavicle.L', 'clavicle.R']
    const bones = this.body.bones
    this.bones = {
      rig,
      dyn,
      mat,
      mesh,
      bindTex,
      boneTex,
      slots: names.map((n) => this.body.boneByName.get(n) || null),
      slotIdx: names.map((n) => bones.findIndex((b) => b.name === n)),
      mats: new Float32Array(SLOTS * 12),
      restNow: Float32Array.from(rig.rest),
      shift: [0, 0, 0]
    }
    this.boneStats.build = performance.now() - t0
  }

  private bones: {
    rig: HairRig
    dyn: HairDynamics
    mat: HairMaterial
    mesh: THREE.SkinnedMesh
    bindTex: THREE.DataTexture
    boneTex: THREE.DataTexture
    /** The bones the goal blend + colliders ride (SLOT order). */
    slots: (THREE.Bone | null)[]
    slotIdx: number[]
    /** Their rig-space skin matrices this frame (3×4 row-major per slot). */
    mats: Float32Array
    /** Rest joints carried along by a live reshape, and the colliders' shift. */
    restNow: Float32Array
    shift: V3
  } | null = null

  /** Hair-bone cost (ms: last rig build, smoothed simulate) and size. */
  readonly boneStats = { build: 0, sim: 0, chains: 0, joints: 0 }

  /** The rest shapes the scalp was grown against, ridden by their bones. */
  private boneColliders(H: Collision): HairCollider[] {
    const out: HairCollider[] = [{ kind: 'hull', slot: SLOT.head, hull: H.hull, pad: 0.03 }]
    if (H.torso)
      out.push({ kind: 'hull', slot: SLOT.chest, hull: H.torso, pad: (H.torsoPad || 0) + 0.01 })
    for (const k of H.parts) {
      if (k.kind === 'capsule')
        out.push({ kind: 'cylinder', slot: SLOT.neck, a: k.a, b: k.b, r: k.r, pad: 0.03 })
      else
        out.push({
          kind: 'ellipsoid',
          slot: k.c[0] >= 0 ? SLOT.shoulderL : SLOT.shoulderR,
          c: k.c,
          r: k.r,
          pad: 0.03
        })
    }
    return out
  }

  private disposeBones() {
    const b = this.bones
    this.boneStats.sim = 0
    if (!b) return
    b.bindTex.dispose()
    b.boneTex.dispose()
    const u = b.mat.uniforms
    u.uHairBind.value = null
    u.uHairBones.value = null
    u.uHairBonesOn.value = 0
    this.bones = null
  }

  /** Live reshape: carry the chains' rest joints along with their roots' skin. */
  private followBones() {
    const b = this.bones
    const tr = this.sets.get('scalp')?.track
    const part = this.body.parts.get('body')
    if (!b || !tr || !part) return
    const fp = part.finePos
    const { rig } = b
    let gx = 0
    let gy = 0
    let gz = 0
    let gn = 0
    for (let c = 0; c < rig.chains; c++) {
      let dx = 0
      let dy = 0
      let dz = 0
      let n = 0
      for (let m = rig.memberStart[c]; m < rig.memberStart[c + 1]; m++) {
        const s = rig.members[m]
        const a = tr.anchor[s]
        if (a < 0) continue
        dx += fp[a * 3] - tr.rest[s * 3]
        dy += fp[a * 3 + 1] - tr.rest[s * 3 + 1]
        dz += fp[a * 3 + 2] - tr.rest[s * 3 + 2]
        n++
      }
      if (n) {
        dx /= n
        dy /= n
        dz /= n
      }
      gx += dx
      gy += dy
      gz += dz
      gn++
      for (let i = 0; i < rig.len[c]; i++) {
        const j = (rig.start[c] + i) * 3
        b.restNow[j] = rig.rest[j] + dx
        b.restNow[j + 1] = rig.rest[j + 1] + dy
        b.restNow[j + 2] = rig.rest[j + 2] + dz
      }
    }
    // (the colliders, roughly: by the chains' mean shift — their clearances
    // are re-fitted to the moved joints, so nothing at rest is pushed)
    const sh: V3 = gn ? [gx / gn, gy / gn, gz / gn] : [0, 0, 0]
    b.dyn.setRest(b.restNow, [sh[0] - b.shift[0], sh[1] - b.shift[1], sh[2] - b.shift[2]])
    b.shift = sh
  }

  /** Snap the hair bones onto the pose (an instant pose change: no swing). */
  resetBones() {
    this.bones?.dyn.reset()
  }

  private bm = new THREE.Matrix4()
  private bmInv = new THREE.Matrix4()

  /** The slot bones' rig-space skin matrices (as the hair shader skins). */
  private boneMats(b: NonNullable<HairSystem['bones']>) {
    const rig = this.body.rig
    rig.updateWorldMatrix(true, false)
    // the hair mesh's bindMatrixInverse at render (attached bind mode)
    const bmInv = this.bmInv.copy(rig.matrixWorld).multiply(b.mesh.matrix).invert()
    const bm = this.bm
    const inv = this.body.skeleton.boneInverses
    for (let s = 0; s < SLOTS; s++) {
      const bone = b.slots[s]
      const o = s * 12
      if (!bone || b.slotIdx[s] < 0) {
        b.mats.fill(0, o, o + 12)
        b.mats[o] = b.mats[o + 5] = b.mats[o + 10] = 1
        continue
      }
      bone.updateWorldMatrix(true, false)
      bm.multiplyMatrices(bone.matrixWorld, inv[b.slotIdx[s]])
      bm.premultiply(bmInv).multiply(b.mesh.bindMatrix)
      const e = bm.elements
      b.mats[o] = e[0]
      b.mats[o + 1] = e[4]
      b.mats[o + 2] = e[8]
      b.mats[o + 3] = e[12]
      b.mats[o + 4] = e[1]
      b.mats[o + 5] = e[5]
      b.mats[o + 6] = e[9]
      b.mats[o + 7] = e[13]
      b.mats[o + 8] = e[2]
      b.mats[o + 9] = e[6]
      b.mats[o + 10] = e[10]
      b.mats[o + 11] = e[14]
    }
  }

  /** The turn frame (springFrame.ts) this frame's step runs in. */
  private turnF = new Float32Array(12)

  /**
   * Per frame, after the rig is posed (HumanStage.loop): step the hair bones'
   * spring simulation by `dt` seconds and upload the joint transforms. `turn`:
   * the stage's camera turn — the chains integrate in its yaw frame, so
   * spinning the figure flings them (springFrame.ts).
   */
  simulate(dt: number, turn?: Turn | null) {
    const b = this.bones
    if (!b) return
    const t0 = performance.now()
    this.boneMats(b)
    const F = turn ? turnFrame(turn.spin, turn.axis, this.turnF) : null
    if (b.dyn.step(dt, b.mats, F)) b.boneTex.needsUpdate = true
    this.boneStats.sim = this.boneStats.sim * 0.9 + (performance.now() - t0) * 0.1
  }
  // ── end hair bones ─────────────────────────────────────────────────────────
}

/** A per-clump random in 0..1 from a root position (cells of `cell` dm). */
function clumpRand(p: V3, cell: number) {
  const x = Math.floor(p[0] / cell)
  const y = Math.floor(p[1] / cell)
  const z = Math.floor(p[2] / cell)
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Body occupancy (0..1) for the hair volume: inside the head hull, the torso
 * hull or a body proxy (neck, shoulders), with a ~1 cm soft edge. The hair
 * under the outer layers then shades away from the head instead of toward it,
 * and the head / body cast their shade into the volume.
 */
function solidOf(col: Collision) {
  const soft = 0.05
  const hulls = [col.hull, col.torso].filter(Boolean) as Hull[]
  const maxR = hulls.map((h) => {
    let m = 0
    for (let i = 0; i < h.r.length; i++) if (h.r[i] > m) m = h.r[i]
    return m
  })
  return (x: number, y: number, z: number) => {
    let o = 0
    for (let i = 0; i < hulls.length; i++) {
      const h = hulls[i]
      const dx = x - h.c[0]
      const dy = y - h.c[1]
      const dz = z - h.c[2]
      const d = Math.hypot(dx, dy, dz)
      if (d > maxR[i] + soft) continue
      if (d < 1e-6) return 1
      const r = hullRadius(h, dx / d, dy / d, dz / d)
      if (r <= 0) continue
      o = Math.max(o, Math.min(1, Math.max(0, (r - d) / (2 * soft) + 0.5)))
      if (o >= 1) return 1
    }
    for (const k of col.parts) {
      let e: number
      if (k.kind === 'ellipsoid') {
        e =
          (1 - Math.hypot((x - k.c[0]) / k.r[0], (y - k.c[1]) / k.r[1], (z - k.c[2]) / k.r[2])) *
          Math.min(k.r[0], k.r[1], k.r[2])
      } else {
        const abx = k.b[0] - k.a[0]
        const aby = k.b[1] - k.a[1]
        const abz = k.b[2] - k.a[2]
        const t = Math.min(
          1,
          Math.max(
            0,
            ((x - k.a[0]) * abx + (y - k.a[1]) * aby + (z - k.a[2]) * abz) /
              (abx * abx + aby * aby + abz * abz || 1)
          )
        )
        e = k.r - Math.hypot(x - k.a[0] - abx * t, y - k.a[1] - aby * t, z - k.a[2] - abz * t)
      }
      o = Math.max(o, Math.min(1, Math.max(0, e / (2 * soft) + 0.5)))
    }
    return o
  }
}

const REST_M = new THREE.Matrix4()
const RIG_M = new THREE.Matrix4()
const REST_Q = new THREE.Quaternion()
const RIG_Q = new THREE.Quaternion()

/** The curl a style actually grows with (growScalp's per-style minimums). */
function styleCurl(style: string, curl: number) {
  if (style === 'afro') return Math.max(curl, 0.92)
  if (style === 'curly-short' || style === 'curly-long') return Math.max(curl, 0.75)
  if (style === 'long-wavy') return Math.max(curl, 0.36)
  return curl
}

/** Grey / white hair's own colour (salt & pepper mixes it in per hair). */
const GREY_HAIR = '#d9d6d0'

/** Set a hair colour uniform to the swatch's rendered albedo (light hair compressed). */
function setAlbedo(c: THREE.Color, hex: string) {
  c.set(hex)
  const [r, g, b] = hairAlbedo([c.r, c.g, c.b])
  c.setRGB(r, g, b)
}

/** 0 for dark / mid hair … 1 for white (by the swatch's linear luminance). */
function lightness(hex: string) {
  const c = new THREE.Color(hex)
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  return Math.min(1, Math.max(0, (l - 0.15) / 0.4))
}
