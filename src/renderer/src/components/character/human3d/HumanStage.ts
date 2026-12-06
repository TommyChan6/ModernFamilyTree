// The 3D character stage: renderer + post (GTAO, tone mapping), studio
// lights/backdrop/podium, an orbit camera that glides to whatever is being
// edited, and the human (body + skin + eyes + hair + clothing) kept in sync
// with a Human3DState. Idle life — breathing, blinks, saccades, a gaze that
// follows the camera — runs off one clock; the loop sleeps when nothing moves
// and the tab is hidden.
//
// The Vue editor (Character3DEditor.vue) talks to this class only through
// `apply(state)`, `focus(region)`, `pick(x, y)` and `snapshot()`.

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import type { Human3DState } from '../../../../../shared/character3d'
import { loadHumanAsset, type HumanAsset } from './humanAsset'
import { HumanBody, DM } from './HumanBody'
import { createSkinMaterial, type SkinMaterial } from './skinMaterial'
import { EyePair } from './humanEyes'
import { irisScale, shapeTargetWeights } from './catalog'
import { expressionWeights, poseOps, poseQuaternions, POSE_BY_ID } from './poses'
import {
  LIGHT_BY_ID,
  LIGHT_PRESETS,
  GradeShader,
  SanitizeShader,
  buildEnvScene,
  createBackdrop,
  createFloor,
  createMotes,
  createPodium,
  lightDir,
  type LightPreset
} from './studio'
import { HairSystem } from './hairSystem'
import { Wardrobe, underwearShown } from './wardrobe'
import { REGIONS, type Region } from './regions'
import { resolveHandles, vertexNormal, type HandlePoint } from './sculptHandles'
import { fitLidCurves, irisAngleFor, resolveSkinBase } from './skinMaps'
import { createMouthMaterial } from './mouthMaterial'
import { advanceTurn, cameraAzimuth, createTurn, type Turn } from './springFrame'

/** A grab handle on screen (CSS px relative to the canvas). */
export interface HandleScreen {
  key: string
  x: number
  y: number
  /** 0..1: how squarely the surface faces the camera (0 = turned away). */
  facing: number
}

export type Quality = 'high' | 'balanced' | 'fast'

/** Render layer for strand meshes (excluded from the AO pre-pass). */
export const HAIR_LAYER = 1

const tmpV = new THREE.Vector3()
const tmpV2 = new THREE.Vector3()
const tmpQ = new THREE.Quaternion()

function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/** Shallow JSON key for change detection. */
const keyOf = (v: unknown) => JSON.stringify(v)

export class HumanStage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.02, 80)
  private aoCamera = new THREE.PerspectiveCamera(26, 1, 0.02, 80)
  readonly controls: OrbitControls
  private composer: EffectComposer
  private gtao: GTAOPass
  private sanitize: ShaderPass
  private bloom: UnrealBloomPass
  private grade: ShaderPass
  private host: HTMLElement
  private ro: ResizeObserver
  private raf = 0
  private clock = new THREE.Clock()
  private disposed = false
  private quality: Quality = 'high'

  asset: HumanAsset | null = null
  body: HumanBody | null = null
  skin: SkinMaterial
  eyes = new EyePair()
  hair: HairSystem | null = null
  wardrobe: Wardrobe | null = null
  // teeth + tongue sit inside the mouth: both darken toward the back
  private teeth = createMouthMaterial('teeth')
  private tongue = createMouthMaterial('tongue')
  private teethMat = this.teeth.material
  private tongueMat = this.tongue.material

  // Lights
  private key = new THREE.DirectionalLight(0xffffff, 3)
  private fill = new THREE.DirectionalLight(0xffffff, 1)
  private rimA = new THREE.DirectionalLight(0xffffff, 2)
  private rimB = new THREE.DirectionalLight(0xffffff, 1.5)
  private hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.4)
  private backdrop = createBackdrop()
  private floor = createFloor()
  private motes = createMotes()
  private podium = createPodium()
  private preset: LightPreset = LIGHT_PRESETS[0]
  private pmrem: THREE.PMREMGenerator
  private envCache = new Map<string, THREE.Texture>()

  // State tracking
  state: Human3DState | null = null
  private keys: Record<string, string> = {}
  private shapeDirty = false
  private shapeFast = false
  private fullShapeTimer = 0
  private exprFrom = new Map<string, number>()
  private exprTo = new Map<string, number>()
  private exprCur = new Map<string, number>()
  private exprT = 1
  private poseFrom = new Map<string, THREE.Quaternion>()
  private poseTo = new Map<string, THREE.Quaternion>()
  private poseT = 1
  private restDirs = new Map<string, THREE.Vector3>()

  // Life
  private blinkAt = 1.5
  private blinkT = -1
  private saccade = new THREE.Vector2()
  private saccadeAt = 0.8
  /** Upper-lid drop (blink-morph weight) that follows a downward gaze. */
  private lidFollow = 0
  private gaze = new THREE.Vector3(0, 1.6, 3)
  private pointer = new THREE.Vector2(0, 0)
  private pointerActive = false
  lookAtCamera = true
  turntable = false
  hovered: Region | null = null
  /** The viewer's content mode: true (default) keeps the underwear on. */
  private censored = true

  // Camera tween
  private camFrom = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  private camTo = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  private camT = 1

  /**
   * The TURN contract (springFrame.ts): the orbit camera's yaw, advanced once
   * a frame in loop() after controls.update() and before the spring solvers
   * (hair bones, cloth) — they simulate in its `spin` frame, so turning the
   * figure flings hair and skirts. `turnJump` marks a programmatic camera set.
   */
  readonly turn: Turn = createTurn()
  private turnJump = true
  private turnAxisVersion = -1

  onReady: (() => void) | null = null
  onError: ((e: unknown) => void) | null = null

  constructor(host: HTMLElement, opts: { quality?: Quality } = {}) {
    this.host = host
    this.quality = opts.quality || 'high'
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    })
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.quality === 'fast' ? 1 : 2)
    )
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    // Khronos PBR Neutral: linear and hue-true up to the highlights, which
    // roll off toward white — skin keeps its real colour and dark cloth its
    // folds. (ACES crushed a 0.02 black to 0.006 — dark fabric went flat
    // black — and skewed bright skin pasty/orange; AgX greyed skin.) The
    // filmic contrast, shadow desaturation and tints live in the grade
    // (studio.ts GradeShader), per light preset.
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 1
    this.renderer.shadowMap.enabled = true
    // PCF with a wide kernel: soft penumbrae, so strand shadows read as hair
    // shade rather than crisp lines (PCFSoft ignores the radius)
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    host.appendChild(this.renderer.domElement)

    this.pmrem = new THREE.PMREMGenerator(this.renderer)

    this.scene.add(
      this.backdrop.mesh,
      this.floor.mesh,
      this.motes.points,
      this.podium.group,
      this.hemi
    )
    for (const l of [this.key, this.fill, this.rimA, this.rimB]) {
      this.scene.add(l, l.target)
      l.target.position.set(0, 1, 0)
    }
    this.key.castShadow = true
    const sm = this.quality === 'fast' ? 1024 : 2048
    this.key.shadow.mapSize.set(sm, sm)
    const sc = this.key.shadow.camera
    sc.left = -1.1
    sc.right = 1.1
    sc.top = 1.2
    sc.bottom = -1.2
    sc.near = 0.5
    sc.far = 8
    this.key.shadow.bias = -0.0004
    this.key.shadow.normalBias = 0.02
    this.key.shadow.radius = 5
    this.key.shadow.blurSamples = 16
    this.rimA.castShadow = false

    this.skin = createSkinMaterial()

    // Post: MSAA scene target → GTAO → tone map/output
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    const rt = new THREE.WebGLRenderTarget(size.x || 1, size.y || 1, {
      type: THREE.HalfFloatType,
      samples: this.quality === 'fast' ? 0 : 4
    })
    this.composer = new EffectComposer(this.renderer, rt)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    // AO sees everything but the strand layer (ribbons have no normals to give it)
    this.aoCamera.layers.set(0)
    this.camera.layers.enable(HAIR_LAYER)
    this.gtao = new GTAOPass(this.scene, this.aoCamera, size.x || 1, size.y || 1)
    this.gtao.updateGtaoMaterial({
      radius: 0.12,
      distanceExponent: 1.4,
      thickness: 0.6,
      scale: 1.0,
      samples: 16
    })
    this.gtao.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 4,
      rings: 2,
      samples: 16
    })
    this.gtao.blendIntensity = 0.75
    // warm occlusion: light that reaches a crease has bounced off skin (and
    // warm cloth) on the way, so it comes back reddish — a neutral grey AO
    // left grey smudges beside the nose and in the lip corners of light skin
    this.gtao.blendMaterial.fragmentShader = this.gtao.blendMaterial.fragmentShader.replace(
      'gl_FragColor = vec4(mix(vec3(1.), texel.rgb, intensity), texel.a);',
      'gl_FragColor = vec4(pow(mix(vec3(1.), texel.rgb, intensity), vec3(0.72, 0.96, 1.06)), texel.a);'
    )
    this.gtao.blendMaterial.needsUpdate = true
    this.gtao.enabled = this.quality !== 'fast'
    this.composer.addPass(this.gtao)
    this.sanitize = new ShaderPass(SanitizeShader)
    this.sanitize.enabled = this.gtao.enabled
    this.composer.addPass(this.sanitize)
    // bloom on the HDR buffer: only speculars, catchlights and rims glow
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x || 1, size.y || 1), 0.2, 0.6, 0.9)
    this.bloom.enabled = this.quality !== 'fast'
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.grade = new ShaderPass(GradeShader)
    this.composer.addPass(this.grade)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.minDistance = 0.22
    this.controls.maxDistance = 7
    this.controls.maxPolarAngle = Math.PI * 0.62
    this.controls.zoomSpeed = 0.8
    this.controls.rotateSpeed = 0.7
    this.controls.screenSpacePanning = true
    this.controls.addEventListener('start', () => (this.camT = 1))
    this.camera.position.set(0, 1.0, 5.4)
    this.controls.target.set(0, 0.95, 0)

    this.applyPreset(this.preset, true)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.resize()
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeave)
    document.addEventListener('visibilitychange', this.onVisibility)
    window.addEventListener('pointerdown', this.onPointerDown, true)
    window.addEventListener('pointerup', this.onPointerUp, true)
    window.addEventListener('pointercancel', this.onPointerUp, true)
    window.addEventListener('blur', this.onPointerUp)

    loadHumanAsset()
      .then((asset) => {
        if (this.disposed) return
        this.asset = asset
        this.buildHuman(asset)
        this.onReady?.()
      })
      .catch((e) => this.onError?.(e))
    this.loop()
  }

  // ── Setup ──────────────────────────────────────────────────────────────────
  private buildHuman(asset: HumanAsset) {
    const body = new HumanBody(asset, {
      body: this.skin.material,
      'upper-teeth': this.teethMat,
      'lower-teeth': this.teethMat,
      tongue: this.tongueMat,
      default: this.skin.material
    })
    for (const key of ['upper-teeth', 'lower-teeth', 'tongue']) {
      const m = body.meshes.get(key)
      if (m) m.castShadow = false
    }
    this.body = body
    this.scene.add(body.root)
    body.root.position.y = this.podium.top
    const head = body.boneByName.get('head')
    if (head) head.add(this.eyes.left, this.eyes.right)
    this.setupEyeFrames(asset, body)
    this.hair = new HairSystem(body)
    this.wardrobe = new Wardrobe(body)
    this.handlePoints = resolveHandles(asset).map((p) => ({
      ...p,
      normal: new THREE.Vector3(...vertexNormal(asset, p.vertex))
    }))
    if (this.state) this.apply(this.state, true)
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const pr = this.renderer.getPixelRatio()
    // MSAA: hair cards are alpha-to-coverage, so the sample count IS the
    // number of coverage steps along card edges and feathered tips (8× = soft
    // hair edges, 4× = visible steps). 8× only while the buffer is small
    // enough (a HiDPI full-screen 8× half-float target runs to ~400 MB)
    const samples =
      this.quality === 'fast' ? 0 : this.quality === 'high' && w * h * pr * pr <= 2.4e6 ? 8 : 4
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (t.samples === samples) continue
      t.samples = samples
      t.dispose()
    }
    this.composer.setSize(w, h)
    this.composer.setPixelRatio(pr)
    this.gtao.setSize(w * pr, h * pr)
    this.grade.uniforms.uAspect.value = w / h
    this.motes.uniforms.uPx.value = h * pr
    this.wake()
  }

  setQuality(q: Quality) {
    this.quality = q
    this.gtao.enabled = q !== 'fast'
    this.sanitize.enabled = q !== 'fast'
    this.bloom.enabled = q !== 'fast'
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'fast' ? 1 : 2))
    this.hair?.setDensityScale(q === 'high' ? 1 : q === 'balanced' ? 0.65 : 0.4)
    this.resize()
  }

  // ── State → scene ─────────────────────────────────────────────────────────
  /** Sync everything that changed since the last call (cheap when nothing did). */
  apply(state: Human3DState, force = false) {
    this.state = state
    const body = this.body
    if (!body) return
    // (a forced sync loads a look: a camera set with it is a cut, not a turn)
    if (force) this.turnJump = true
    const changed = (k: string, v: unknown) => {
      const s = keyOf(v)
      if (!force && this.keys[k] === s) return false
      this.keys[k] = s
      return true
    }
    if (changed('shape', [state.body, state.shape])) {
      this.shapeDirty = true
      this.shapeFast = !force
      this.settleWaiting = false
      // a settle in flight was for the previous shape
      this.settleJob = null
      // (a forced sync builds the full shape right below — no second settle)
      if (force) clearTimeout(this.fullShapeTimer)
      else this.scheduleSettle(220)
    }
    if (changed('expression', state.expression)) {
      this.exprFrom = new Map(this.exprCur)
      this.exprTo = expressionWeights(state.expression)
      this.exprT = force ? 1 : 0
      if (force) this.exprCur = new Map(this.exprTo)
      this.shapeDirty = true
    }
    // First sync: build the shape now so hair/clothing grow on a real surface
    if (force && this.shapeDirty) {
      this.shapeDirty = false
      this.shapeFast = false
      this.settledShape = null
      this.rebuildShape(false)
    }
    if (
      changed('skin', [
        state.skin,
        state.makeup,
        state.brows,
        state.beard,
        state.hair.color,
        state.hair.style,
        state.body.age,
        state.body.gender,
        state.body.ideal
      ])
    ) {
      this.updateSkin(state)
    }
    if (changed('eyes', state.eyes)) {
      const e = state.eyes
      const seed = 1 + Math.round((e.pattern * 997 + e.scleraRed * 131) * 7)
      const left = {
        iris: e.iris,
        irisOuter: e.irisOuter,
        pattern: e.pattern,
        scleraRed: e.scleraRed,
        seed
      }
      const right = { ...left, iris: e.irisRight || e.iris, seed: seed + 17 }
      this.eyes.setLook(left, right, e.pupil)
    }
    if (changed('pose', state.pose) && this.restDirs.size) {
      this.startPose(state.pose, force)
      // (a snapped pose: the hair bones snap with it instead of swinging in)
      if (force) this.hair?.resetBones()
    }
    if (changed('light', state.light))
      this.applyPreset(LIGHT_BY_ID.get(state.light) || LIGHT_PRESETS[0], force)
    // (HAIR agent: clothes first — long hair drapes over the garments built
    // for this state, and regrows when the top changes)
    // (the pose too: hanfu wide sleeves are draped for the pose they hang in)
    if (this.wardrobe && changed('outfit', [state.outfit, state.body.gender, state.pose])) {
      this.wardrobe.setState(state)
      // mid-settle: start it over on the new outfit (the hair drapes over it)
      if (this.settleJob) this.settleJob = this.settleSteps()
    }
    // (every sync: an age edit can cross 18, and new layers arrive above)
    this.syncModesty()
    if (
      this.hair &&
      changed('hair', [
        state.hair,
        state.brows,
        state.beard,
        state.eyes.lashLength,
        state.eyes.lashDensity,
        state.makeup.mascara,
        state.body.age,
        state.outfit.top
      ])
    ) {
      this.hair.setState(state)
    }
    this.wake()
  }

  /**
   * The full rebuild (garment drape + hair regrowth, ~0.5–1 s of main thread)
   * runs once the shape has rested `ms` — and never while a pointer button is
   * held (a slider / grab-handle drag that pauses), only after its release.
   */
  private pointerHeld = false
  private settleWaiting = false
  /** keys.shape of the last FULL settle (garments + scalp grown for it). */
  private settledShape: string | null = null
  private scheduleSettle(ms: number) {
    clearTimeout(this.fullShapeTimer)
    this.fullShapeTimer = window.setTimeout(() => {
      if (this.pointerHeld) {
        this.settleWaiting = true
        return
      }
      this.shapeDirty = true
      this.shapeFast = false
      this.wake()
    }, ms)
  }
  private onPointerDown = () => {
    this.pointerHeld = true
  }
  private onPointerUp = () => {
    this.pointerHeld = false
    if (!this.settleWaiting) return
    this.settleWaiting = false
    // a beat after release, so going straight on to the next slider doesn't
    // pay for a settle in between
    this.scheduleSettle(250)
  }

  private updateSkin(state: Human3DState) {
    const ageF = Math.max(0, Math.min(1, (state.body.age - 35) / 50))
    // idealize also retouches: finer pores, softer under-eye shadows
    const ideal = state.body.ideal ?? 0
    this.skin.setParams({
      ...state.skin,
      ...state.makeup,
      years: state.body.age,
      male: state.body.gender,
      // the skin base's photos ('auto' follows the heritage blend)
      base: resolveSkinBase(state.skin.base, state.body).id,
      oldness: Math.max(0, Math.min(1, (state.body.age - 38) / 37)),
      // the photos' shaved scalp suits buzz cuts and bald men; under hair or
      // on a bald woman it would read as stubble
      shavedScalp:
        state.hair.style === 'buzz'
          ? 0.7
          : state.hair.style === 'bald'
            ? Math.max(0, Math.min(1, (state.body.gender - 0.4) * 2.5)) * 0.8
            : 0,
      detail: state.skin.detail * (1 - ideal * 0.4),
      circles: state.skin.circles * (1 - ideal * 0.5),
      age: ageF,
      stubbleColor: state.beard.color,
      beardShade:
        state.beard.style === 'none' || state.beard.style === 'stubble'
          ? 0
          : 0.5 + state.beard.density * 0.5,
      scalpColor: state.hair.color,
      browColor: state.brows.color,
      // (a woman's groomed brow is mostly powder under the hairs — the strands
      // alone read as pencil scratches)
      browPaint:
        state.brows.style === 'none'
          ? 0
          : 0.28 + state.brows.density * 0.35 + 0.15 * (1 - Math.min(1, state.body.gender * 2)),
      browStyle: state.brows.style,
      browThickness: state.brows.thickness,
      browArch: state.brows.arch
    })
    // Painted stubble zones from the beard style
    const st = state.beard
    const zones = BEARD_STUBBLE[st.style] || {}
    const base = st.stubble
    const z: Record<string, number> = {}
    for (const k of ['beard', 'mustache', 'goatee', 'sideburn', 'neck']) {
      z[k] = Math.min(
        1,
        (zones[k] || 0) * (0.35 + st.density * 0.5) + base * (k === 'neck' ? 0.6 : 1)
      )
    }
    const hairStyle = state.hair.style
    const scalp =
      hairStyle === 'buzz'
        ? 0.95
        : hairStyle === 'bald'
          ? 0
          : SHORT_SCALP.has(hairStyle)
            ? 0.85
            : 0.9
    this.body?.setShadowHair(z, scalp)
  }

  /** A settle in flight: garment layers, then the hair (see rebuildShape). */
  private settleJob: Generator<void, void, void> | null = null

  private *settleSteps(): Generator<void, void, void> {
    if (this.wardrobe) yield* this.wardrobe.refitSteps()
    yield
    this.hair?.refit({ lazy: true })
  }

  /** Run the settle job (and the hair's scalp job) for up to `budgetMs`. */
  private stepSettle(budgetMs: number) {
    const end = performance.now() + budgetMs
    let moved = false
    while (this.settleJob && performance.now() < end) {
      moved = true
      if (this.settleJob.next().done) this.settleJob = null
    }
    const left = end - performance.now()
    if (!this.settleJob && left > 1 && this.hair?.step(left)) moved = true
    if (moved) this.wake()
  }

  /** Finish any settle work now (stills). */
  private flushSettle() {
    while (this.settleJob && !this.settleJob.next().done);
    this.settleJob = null
    this.hair?.flush()
  }

  /** `lazy`: a settle after a user edit — garments + scalp over a few frames. */
  private rebuildShape(lazy = true) {
    const body = this.body
    const state = this.state
    if (!body || !state) return
    const w = shapeTargetWeights(state, this.exprCur)
    body.setShape(w, { fast: this.shapeFast })
    if (!this.shapeFast) {
      this.computeRestDirs()
      this.placeEyes()
      // (PERF) only the expression moved since the last full settle: the body
      // under the clothes and the scalp is as it was — those ride the skin,
      // only the face hair regrows (a full settle is ~0.5–1 s)
      if (this.settledShape !== null && this.settledShape === this.keys.shape) {
        this.wardrobe?.follow()
        this.hair?.follow()
        this.hair?.refitFace()
      } else {
        // (HAIR agent: clothes before hair — the hair drapes over them)
        this.settleJob = null
        if (lazy) {
          // after a user edit: re-drape a garment layer per frame, then regrow
          // the scalp in slices — no single long freeze on releasing a slider
          // (the tracked garments + hair stand in meantime; same final result)
          this.wardrobe?.follow()
          this.hair?.follow()
          this.settleJob = this.settleSteps()
        } else {
          this.wardrobe?.refit()
          this.hair?.refit()
        }
        this.settledShape = this.keys.shape ?? null
      }
      if (this.state) this.startPose(this.state.pose, true)
    } else {
      this.settleJob = null
      this.placeEyes()
      this.hair?.follow()
      this.wardrobe?.follow()
    }
  }

  private computeRestDirs() {
    const body = this.body
    if (!body) return
    this.restDirs.clear()
    for (const b of body.asset.bones) {
      const h = body.jointPos(b.head, new THREE.Vector3())
      const t = body.jointPos(b.tail, new THREE.Vector3())
      const d = t.sub(h)
      if (d.lengthSq() > 1e-10) this.restDirs.set(b.name, d.normalize())
    }
  }

  private placeEyes() {
    const body = this.body
    if (!body) return
    const headPos = body.boneHead('head', tmpV2)
    for (const side of ['l', 'r'] as const) {
      const mesh = side === 'l' ? this.eyes.left : this.eyes.right
      const e = body.eyes[side]
      mesh.position.copy(e.center).sub(headPos)
      // the helper sphere hugs the lids; the visible eyeball sits a hair inside
      mesh.scale.setScalar(e.radius * 0.985)
    }
    // a real-size iris on whatever ball the shape gives (radius dm → mm);
    // the game styles draw it larger (catalog irisScale)
    const ball = ((body.eyes.l.radius + body.eyes.r.radius) / 2) * 0.985 * 100
    const k = this.state ? irisScale(this.state.body) : 1
    this.eyes.setIrisAngle(irisAngleFor(ball / k))
    this.fitLids()
    this.fitMouth()
  }

  /** Reference-space eye frames + the skin vertices around each eye. */
  private lidVerts: { l: Uint32Array; r: Uint32Array } | null = null

  private setupEyeFrames(asset: HumanAsset, body: HumanBody) {
    const frame = (key: string) => {
      const g = asset.groups[key]
      if (!g) return null
      const ids = [...new Set(g.quads)]
      const c = new THREE.Vector3()
      const p = new THREE.Vector3()
      for (const i of ids) c.add(p.fromArray(asset.base, i * 3))
      c.multiplyScalar(1 / ids.length)
      let r = 0
      for (const i of ids) r += p.fromArray(asset.base, i * 3).distanceTo(c)
      return new THREE.Vector4(c.x, c.y, c.z, r / ids.length)
    }
    const l = frame('l-eye')
    const r = frame('r-eye')
    const part = body.parts.get('body')
    const refAttr = part?.geometry.attributes.aRef as THREE.BufferAttribute | undefined
    if (!l || !r || !refAttr) return
    const ref = refAttr.array as Float32Array
    const near = (e: THREE.Vector4) => {
      const out: number[] = []
      for (let i = 0; i < refAttr.count; i++) {
        const dx = ref[i * 3] - e.x
        const dy = ref[i * 3 + 1] - e.y
        const dz = ref[i * 3 + 2] - e.z
        if (dx * dx + dy * dy + dz * dz < (1.7 * e.w) ** 2) out.push(i)
      }
      return Uint32Array.from(out)
    }
    this.lidVerts = { l: near(l), r: near(r) }
    // the base mesh's aperture (left eye frame) drives the skin's wet margins
    const idx = this.lidVerts.l
    const pts = new Float32Array(idx.length * 3)
    idx.forEach((i, k) => {
      pts[k * 3] = (ref[i * 3] - l.x) / l.w
      pts[k * 3 + 1] = (ref[i * 3 + 1] - l.y) / l.w
      pts[k * 3 + 2] = (ref[i * 3 + 2] - l.z) / l.w
    })
    const lids = fitLidCurves(pts, idx.length)
    this.skin.setEyeFrame(l, r, lids.upper, lids.lower)
  }

  /** Fit each eye's lid aperture to the current shape (eye shader occlusion). */
  private fitLids() {
    const body = this.body
    const part = body?.parts.get('body')
    if (!body || !part || !this.lidVerts) return
    const pos = part.geometry.attributes.position.array as Float32Array
    for (const side of ['l', 'r'] as const) {
      const e = body.eyes[side]
      const idx = this.lidVerts[side]
      const pts = new Float32Array(idx.length * 3)
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k]
        pts[k * 3] = (pos[i * 3] - e.center.x) / e.radius
        pts[k * 3 + 1] = (pos[i * 3 + 1] - e.center.y) / e.radius
        pts[k * 3 + 2] = (pos[i * 3 + 2] - e.center.z) / e.radius
      }
      this.eyes.setLids(side, fitLidCurves(pts, idx.length))
    }
  }

  /** The teeth's front/back depth, so the mouth darkens toward the throat. */
  private fitMouth() {
    const part = this.body?.parts.get('upper-teeth')
    if (!part) return
    let zMin = Infinity
    let zMax = -Infinity
    let yMin = Infinity
    let yMax = -Infinity
    const p = part.finePos
    for (let i = 0; i < p.length; i += 3) {
      zMin = Math.min(zMin, p[i + 2])
      zMax = Math.max(zMax, p[i + 2])
      yMin = Math.min(yMin, p[i + 1])
      yMax = Math.max(yMax, p[i + 1])
    }
    const low = this.body?.parts.get('lower-teeth')?.finePos
    if (low) for (let i = 1; i < low.length; i += 3) yMin = Math.min(yMin, low[i])
    for (const m of [this.teeth, this.tongue]) m.setFrame(zMin, zMax, yMin, yMax)
  }

  private startPose(id: string, instant: boolean) {
    const def = POSE_BY_ID.get(id) || POSE_BY_ID.get('relaxed')
    if (!def || !this.body) return
    const target = poseQuaternions(poseOps(def), (name) => this.restDirs.get(name) || null)
    this.poseFrom = new Map()
    for (const b of this.body.bones)
      this.poseFrom.set(b.name, this.poseCurrent.get(b.name)?.clone() || new THREE.Quaternion())
    this.poseTo = target
    this.poseT = instant ? 1 : 0
    if (instant) this.poseCurrent = new Map([...target].map(([k, q]) => [k, q.clone()]))
  }

  private poseCurrent = new Map<string, THREE.Quaternion>()

  // ── Lighting ──────────────────────────────────────────────────────────────
  private presetFrom: LightPreset | null = null
  private presetT = 1

  /** The preset's softbox environment (PMREM, cached per preset). */
  private envFor(p: LightPreset) {
    let tex = this.envCache.get(p.id)
    if (!tex) {
      const scene = buildEnvScene(p)
      tex = this.pmrem.fromScene(scene, 0.02).texture
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      })
      this.envCache.set(p.id, tex)
    }
    return tex
  }

  private applyPreset(p: LightPreset, instant = false) {
    this.scene.environment = this.envFor(p)
    this.presetFrom = instant ? null : this.preset
    this.preset = p
    this.presetT = instant ? 1 : 0
    if (instant) this.setPresetMix(p, null, 1)
  }

  private setPresetMix(to: LightPreset, from: LightPreset | null, t: number) {
    const mixC = (a: string, b: string, out: THREE.Color) => out.set(a).lerp(new THREE.Color(b), t)
    const mixN = (a: number, b: number) => a + (b - a) * t
    const f = from || to
    const setL = (
      light: THREE.DirectionalLight,
      a: LightPreset['key'],
      b: LightPreset['key'],
      dist = 6
    ) => {
      mixC(a.color, b.color, light.color)
      light.intensity = mixN(a.intensity, b.intensity)
      const d1 = lightDir(a.az, a.el, tmpV)
      const d2 = lightDir(b.az, b.el, tmpV2)
      d1.lerp(d2, t).normalize()
      light.position
        .copy(d1)
        .multiplyScalar(dist)
        .add(new THREE.Vector3(0, 1.1, 0))
    }
    setL(this.key, f.key, to.key)
    // the key's target follows the camera (frameShadow): keep its direction exact
    this.keyDir.copy(lightDir(f.key.az, f.key.el, tmpV))
    this.keyDir.lerp(lightDir(to.key.az, to.key.el, tmpV2), t).normalize()
    this.key.position.copy(this.key.target.position).addScaledVector(this.keyDir, 6)
    this.eyes.setKeyDir(this.keyDir)
    setL(this.fill, f.fill, to.fill)
    setL(this.rimA, f.rimA, to.rimA)
    setL(this.rimB, f.rimB, to.rimB)
    mixC(f.ambient[0], to.ambient[0], this.hemi.color)
    mixC(f.ambient[1], to.ambient[1], this.hemi.groundColor)
    this.hemi.intensity = mixN(f.ambient[2], to.ambient[2])
    mixC(f.bg[0], to.bg[0], this.backdrop.uniforms.uTop.value)
    mixC(f.bg[1], to.bg[1], this.backdrop.uniforms.uMid.value)
    mixC(f.bg[2], to.bg[2], this.backdrop.uniforms.uLow.value)
    mixC(f.halo[0], to.halo[0], this.backdrop.uniforms.uHalo.value)
    this.backdrop.uniforms.uHaloAmt.value = mixN(f.halo[1], to.halo[1])
    mixC(f.floor[0], to.floor[0], this.floor.uniforms.uBase.value)
    mixC(f.floor[1], to.floor[1], this.floor.uniforms.uPool.value)
    this.floor.uniforms.uEdge.value.copy(this.backdrop.uniforms.uLow.value)
    this.scene.environmentIntensity = mixN(f.envIntensity, to.envIntensity)
    this.renderer.toneMappingExposure = mixN(f.exposure, to.exposure)
    mixC(f.glow, to.glow, this.podium.ringMat.color)
    mixC(f.podium, to.podium, this.podium.bodyMat.color)
    this.bloom.strength = mixN(f.bloom, to.bloom)
    this.bloom.threshold = mixN(f.bloomThreshold ?? 0.9, to.bloomThreshold ?? 0.9)
    mixC(f.motes[0], to.motes[0], this.motes.uniforms.uColor.value)
    this.motes.uniforms.uOpacity.value = mixN(f.motes[1], to.motes[1])
    this.motes.points.visible = this.motes.uniforms.uOpacity.value > 0.001
    const g = this.grade.uniforms
    g.uContrast.value = mixN(f.grade.contrast, to.grade.contrast)
    g.uSat.value = mixN(f.grade.sat, to.grade.sat)
    g.uShadowSat.value = mixN(f.grade.shadowSat ?? 0, to.grade.shadowSat ?? 0)
    g.uFringe.value = mixN(f.grade.fringe ?? 0.0025, to.grade.fringe ?? 0.0025)
    g.uVignette.value = mixN(f.grade.vignette, to.grade.vignette)
    mixC(f.grade.lift, to.grade.lift, g.uLift.value)
    mixC(f.grade.gain, to.grade.gain, g.uGain.value)
    this.hair?.setLights(this.key, this.rimA, this.hemi, this.fill, this.rimB)
    this.hair?.setEnvironment(this.scene.environment, this.scene.environmentIntensity)
  }

  // ── Content mode ──────────────────────────────────────────────────────────
  /**
   * The viewer's censored (default) / uncensored mode. Uncensored hides the
   * underwear on ADULT characters only (wardrobe.ts underwearShown); it is a
   * per-viewer display setting, never part of the saved look.
   */
  setCensored(on: boolean) {
    this.censored = !!on
    this.syncModesty()
  }

  private syncModesty() {
    const w = this.wardrobe
    if (!w) return
    const show = underwearShown(this.censored, this.state?.body.age ?? 0)
    if (w.underwearVisible !== show) {
      w.setUnderwearVisible(show)
      this.wake()
    }
  }

  // ── Camera ────────────────────────────────────────────────────────────────
  /** Glide the camera to a named region (see regions.ts) or 'full'. */
  focus(regionId: string, instant = false) {
    const body = this.body
    let target: THREE.Vector3
    let dist: number
    let az = 0
    let el = 4
    if (!body || regionId === 'full') {
      const h = body ? body.heightMeters() : 1.7
      // a hair lower than centre: the figure sits high, clear of the dock
      target = new THREE.Vector3(0, this.podium.top + h * 0.5, 0)
      dist = Math.max(3.1, h * 2.6)
      el = 3
    } else {
      const r = REGIONS.find((x) => x.id === regionId) || REGIONS[0]
      target = this.regionWorld(r, new THREE.Vector3())
      dist = r.dist
      az = r.az || 0
      el = r.el ?? 4
    }
    const a = THREE.MathUtils.degToRad(az)
    const e = THREE.MathUtils.degToRad(el)
    const pos = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
      .multiplyScalar(dist)
      .add(target)
    if (instant) {
      this.camera.position.copy(pos)
      this.controls.target.copy(target)
      this.camT = 1
      // (a cut, not a turn: the spring solvers re-anchor)
      this.turnJump = true
    } else {
      this.camFrom.pos.copy(this.camera.position)
      this.camFrom.target.copy(this.controls.target)
      this.camTo.pos.copy(pos)
      this.camTo.target.copy(target)
      this.camT = 0
    }
    this.wake()
  }

  /** World position of a region's anchor (follows pose + shape). */
  regionWorld(r: Region, out: THREE.Vector3) {
    const body = this.body
    if (!body) return out.set(0, 1.5, 0)
    body.anchorWorld(r.anchor, out)
    if (r.offset) out.add(tmpV.set(r.offset[0], r.offset[1], r.offset[2]))
    return out
  }

  /** The region under a canvas point (analytic sphere test), or null. */
  pick(clientX: number, clientY: number): Region | null {
    const body = this.body
    if (!body) return null
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    )
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    let best: Region | null = null
    let bestT = Infinity
    const c = new THREE.Vector3()
    for (const r of REGIONS) {
      if (!r.pickRadius) continue
      this.regionWorld(r, c)
      const sphere = new THREE.Sphere(c, r.pickRadius)
      const hit = ray.ray.intersectSphere(sphere, tmpV)
      if (!hit) continue
      // prefer the smallest region along the ray (eyes over head)
      const t = hit.distanceTo(ray.ray.origin) + r.pickRadius * 2
      if (t < bestT) {
        bestT = t
        best = r
      }
    }
    return best
  }

  // ── Grab handles (direct sculpting, see sculptHandles.ts) ─────────────────
  /** Every resolved grab point + its rest-pose surface normal. */
  handlePoints: (HandlePoint & { normal: THREE.Vector3 })[] = []

  /** World position of a grab point (follows shape, pose and idle motion). */
  handleWorld(p: HandlePoint, out = new THREE.Vector3()) {
    if (!this.body) return out.set(0, 0, 0)
    return this.body.vertexWorld(p.vertex, p.bone, out)
  }

  /** Screen positions of one zone's handles, with a facing factor. */
  projectHandles(zone: 'face' | 'body'): HandleScreen[] {
    const body = this.body
    if (!body) return []
    const rect = this.renderer.domElement.getBoundingClientRect()
    const out: HandleScreen[] = []
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    const q = new THREE.Quaternion()
    for (const h of this.handlePoints) {
      if (h.handle.zone !== zone) continue
      this.handleWorld(h, p)
      const bone = body.boneByName.get(h.bone)
      n.copy(h.normal)
      if (bone) n.applyQuaternion(bone.getWorldQuaternion(q))
      const toCam = tmpV.copy(this.camera.position).sub(p).normalize()
      // silhouette points (the nose tip seen in profile) must stay grabbable —
      // that's exactly where depth gets sculpted — so only points clearly on
      // the far side fade out
      const facing = THREE.MathUtils.clamp((n.dot(toCam) + 0.45) / 0.45, 0, 1)
      p.project(this.camera)
      if (p.z > 1) continue
      out.push({
        key: h.key,
        x: (p.x * 0.5 + 0.5) * rect.width,
        y: (-p.y * 0.5 + 0.5) * rect.height,
        facing
      })
    }
    return out
  }

  /**
   * A screen drag (CSS px) at a world point → the same motion in the
   * character's frame, in decimetres (x = character-left, y = up, z = forward).
   */
  dragToLocal(world: THREE.Vector3, dxPx: number, dyPx: number, out = new THREE.Vector3()) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const dist = this.camera.position.distanceTo(world)
    const perPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / rect.height
    this.camera.updateMatrixWorld()
    const right = tmpV.setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = tmpV2.setFromMatrixColumn(this.camera.matrixWorld, 1)
    out
      .copy(right)
      .multiplyScalar(dxPx * perPx)
      .addScaledVector(up, -dyPx * perPx)
    return out.divideScalar(DM)
  }

  /** How well a character-frame axis can be dragged from this view (0..1). */
  axisReach(axis: ArrayLike<number>) {
    this.camera.updateMatrixWorld()
    const a = new THREE.Vector3(axis[0], axis[1], axis[2])
    const right = tmpV.setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = tmpV2.setFromMatrixColumn(this.camera.matrixWorld, 1)
    return Math.max(Math.abs(a.dot(right)), Math.abs(a.dot(up)))
  }

  /** Glow a region on the skin (null = none). */
  setHighlight(r: Region | null) {
    this.hovered = r
    const u = this.skin.uniforms
    if (r?.ref) {
      u.uHighlightCenter.value.set(r.ref[0], r.ref[1], r.ref[2])
      u.uHighlightRadius.value = r.refRadius || 0.3
    }
    this.highlightTarget = r?.ref ? 1 : 0
    this.wake()
  }
  private highlightTarget = 0

  // ── Loop ──────────────────────────────────────────────────────────────────
  private idleFrames = 0
  private wake() {
    this.idleFrames = 0
  }

  private onVisibility = () => {
    if (!document.hidden) this.clock.getDelta()
  }

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    )
    this.pointerActive = true
  }

  private onPointerLeave = () => {
    this.pointerActive = false
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    if (document.hidden) return
    const dt = Math.min(0.05, this.clock.getDelta())
    // (a focus glide in flight: its turn is felt, but calmly)
    const glide = this.camT < 1
    this.tick(dt)
    // a settle's garments + scalp regrow, a slice per frame (≈ 60 fps holds)
    this.stepSettle(8)
    this.controls.update()
    this.updateTurn(dt, glide)
    // hair bones: spring chains swing after the posed head / chest (and fling
    // in the turn frame when the user spins the figure)
    this.hair?.simulate(dt, this.turn)
    // cloth bones: skirts swing after the posed legs (and fling likewise)
    this.wardrobe?.simulate(dt, this.turn)
    this.hair?.update(this.camera, this.renderer.domElement.height)
    this.motes.uniforms.uTime.value = this.clock.elapsedTime
    this.grade.uniforms.uTime.value = this.clock.elapsedTime
    this.syncAoCamera()
    this.frameShadow()
    this.composer.render(dt)
  }

  /** The TURN contract: advance `turn` to the camera's azimuth this frame. */
  private updateTurn(dt: number, glide: boolean) {
    const body = this.body
    // the spin axis: the body's centre line (between the rest root and neck)
    if (body && body.version !== this.turnAxisVersion) {
      this.turnAxisVersion = body.version
      const a = body.boneHead('root', tmpV)
      const ax = a.x
      const az = a.z
      const b = body.boneHead('neck02', tmpV)
      this.turn.axis[0] = (ax + b.x) / 2
      this.turn.axis[1] = (az + b.z) / 2
    }
    const p = this.camera.position
    const t = this.controls.target
    advanceTurn(this.turn, cameraAzimuth(p.x, p.z, t.x, t.z), dt, {
      jump: this.turnJump,
      calm: glide
    })
    this.turnJump = false
  }

  /** Direction toward the key light (world). */
  private keyDir = new THREE.Vector3(0, 0.5, 1).normalize()
  private shadowR = 0

  /**
   * Fit the key light's shadow frustum to what the camera sees: the whole
   * figure in a full view, just the head in a close-up — so a face shot gets
   * crisp, soft-edged contact shadows (hair → forehead, nose → cheek,
   * chin → neck) from the same 2048² map. The light keeps its direction.
   */
  private frameShadow(t: THREE.Vector3 = this.controls.target) {
    const dist = this.camera.position.distanceTo(t)
    const half =
      dist *
      Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) *
      Math.max(1, this.camera.aspect)
    // quantised so zooming doesn't make the shadow texels swim
    const r = Math.round(THREE.MathUtils.clamp(half * 1.4, 0.3, 1.25) * 20) / 20
    const key = this.key
    key.target.position.copy(t)
    key.position.copy(t).addScaledVector(this.keyDir, 6)
    if (r === this.shadowR) return
    this.shadowR = r
    const sc = key.shadow.camera
    sc.left = -r
    sc.right = r
    sc.top = r * 1.1
    sc.bottom = -r * 1.1
    sc.near = 6 - Math.max(2, r * 2.5)
    sc.far = 6 + Math.max(2.5, r * 3)
    sc.updateProjectionMatrix()
    const texel = (2 * r) / key.shadow.mapSize.x
    // ≈ 6–7 mm penumbra (a big softbox) whatever the framing: at 3–4 mm the
    // nose cast a hard grey wedge over the cheek in 3/4 views
    key.shadow.radius = THREE.MathUtils.clamp(0.0058 / texel, 2.5, 14)
    // a hair-thin offset in a close-up (nose, lid and hairline contact
    // shadows), ≈ 6 mm in the full view — below ≈ 3 mm the floor's contact
    // shadow drops out, above ≈ 1 cm hair stops shading the forehead
    key.shadow.normalBias = THREE.MathUtils.lerp(
      texel * 2.2,
      0.006,
      THREE.MathUtils.smoothstep(r, 0.7, 1.2)
    )
    key.shadow.bias = -0.00015
    // ambient occlusion at the same scale: eye sockets, nostrils and lip
    // corners in a close-up, folds and limbs in a full view (no halos)
    this.gtao.updateGtaoMaterial({ radius: THREE.MathUtils.clamp(r * 0.11, 0.035, 0.12) })
  }

  private tick(dt: number) {
    const t = this.clock.elapsedTime
    // camera glide
    if (this.camT < 1) {
      this.camT = Math.min(1, this.camT + dt / 0.75)
      const k = easeInOut(this.camT)
      this.camera.position.lerpVectors(this.camFrom.pos, this.camTo.pos, k)
      this.controls.target.lerpVectors(this.camFrom.target, this.camTo.target, k)
    }
    this.controls.autoRotate = this.turntable
    this.controls.autoRotateSpeed = 1.2
    // light preset crossfade (+ candle flicker)
    if (this.presetT < 1) {
      this.presetT = Math.min(1, this.presetT + dt / 0.6)
      this.setPresetMix(this.preset, this.presetFrom, easeInOut(this.presetT))
    }
    if (this.preset.flicker) {
      const f =
        1 + Math.sin(t * 13.1) * 0.04 + Math.sin(t * 7.3 + 1) * 0.05 + Math.sin(t * 23.7) * 0.02
      this.key.intensity = this.preset.key.intensity * f
    }
    // highlight fade
    const u = this.skin.uniforms.uHighlight
    u.value += (this.highlightTarget - u.value) * Math.min(1, dt * 10)
    if (Math.abs(u.value) < 0.002) u.value = 0

    if (!this.body) return
    // expression tween → reshape
    if (this.exprT < 1) {
      this.exprT = Math.min(1, this.exprT + dt / 0.28)
      const k = easeInOut(this.exprT)
      const cur = new Map<string, number>()
      for (const name of new Set([...this.exprFrom.keys(), ...this.exprTo.keys()])) {
        const v = (this.exprFrom.get(name) || 0) * (1 - k) + (this.exprTo.get(name) || 0) * k
        if (v > 1e-4) cur.set(name, v)
      }
      this.exprCur = cur
      this.shapeDirty = true
      this.shapeFast = this.exprT < 1
    }
    if (this.shapeDirty) {
      this.shapeDirty = false
      this.rebuildShape()
    }
    this.animateRig(t, dt)
  }

  private animateRig(t: number, dt: number) {
    const body = this.body as HumanBody
    // pose blend
    if (this.poseT < 1) this.poseT = Math.min(1, this.poseT + dt / 0.6)
    const k = easeInOut(this.poseT)
    for (const bone of body.bones) {
      const from = this.poseFrom.get(bone.name)
      const to = this.poseTo.get(bone.name)
      if (!from && !to) {
        bone.quaternion.identity()
        continue
      }
      bone.quaternion.copy(from || tmpQ.identity())
      if (k > 0) bone.quaternion.slerp(to || tmpQ.identity(), k)
      if (this.poseT >= 1) this.poseCurrent.set(bone.name, bone.quaternion.clone())
    }
    if (this.poseT < 1) {
      for (const bone of body.bones) this.poseCurrent.set(bone.name, bone.quaternion.clone())
    }
    // breathing: chest + shoulders, ~14 breaths/min
    const br = Math.sin(t * 1.45)
    this.addRot('spine03', 'x', -0.6 * br)
    this.addRot('spine04', 'x', -0.5 * br)
    this.addRot('clavicle.L', 'z', 0.5 * br)
    this.addRot('clavicle.R', 'z', -0.5 * br)
    // weight drift
    this.addRot('root', 'z', Math.sin(t * 0.37) * 0.35)
    this.addRot('spine02', 'z', -Math.sin(t * 0.37) * 0.3)
    // gaze: follow the camera (or cursor), with saccades
    if (t > this.saccadeAt) {
      this.saccade.set((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.04)
      this.saccadeAt = t + 0.6 + Math.random() * 2.2
    }
    const head = body.boneByName.get('head')
    if (head) {
      const goal = tmpV.copy(this.camera.position)
      if (this.pointerActive) {
        const p = new THREE.Vector3(this.pointer.x, this.pointer.y, 0.5).unproject(this.camera)
        goal.lerp(p, 0.35)
      }
      this.gaze.lerp(goal, Math.min(1, dt * 3))
      if (this.lookAtCamera) {
        head.updateWorldMatrix(true, false)
        // aim the head from between the eyes, not from the head joint ~1 dm
        // below them: from there a camera at eye level reads as "above", the
        // head tipped back and the eyes rolled down in their sockets (iris
        // low, a band of sclera over it — a startled stare)
        const hp = this.eyes.left
          .getWorldPosition(tmpV2)
          .add(this.eyes.right.getWorldPosition(new THREE.Vector3()))
          .multiplyScalar(0.5)
        const dir = this.gaze.clone().sub(hp).normalize()
        const yaw = THREE.MathUtils.clamp(Math.atan2(dir.x, dir.z), -0.6, 0.6)
        const pitch = THREE.MathUtils.clamp(-Math.asin(dir.y), -0.35, 0.35)
        this.addRot('neck02', 'y', THREE.MathUtils.radToDeg(yaw) * 0.25)
        this.addRot('head', 'y', THREE.MathUtils.radToDeg(yaw) * 0.35)
        this.addRot('head', 'x', THREE.MathUtils.radToDeg(pitch) * 0.35)
      }
      this.addRot('head', 'z', Math.sin(t * 0.53) * 0.8)
      this.addRot('head', 'x', Math.sin(t * 0.71 + 1) * 0.6)
      // eyes aim at the gaze point
      head.updateWorldMatrix(true, true)
      const aim = this.gaze.clone()
      aim.x += this.saccade.x
      aim.y += this.saccade.y
      let down = 0
      for (const eye of [this.eyes.left, this.eyes.right]) {
        eye.rotation.set(0, 0, 0)
        eye.updateWorldMatrix(true, false)
        const ep = eye.getWorldPosition(new THREE.Vector3())
        const local = head.worldToLocal(aim.clone()).sub(head.worldToLocal(ep.clone()))
        const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.45, 0.45)
        const pitch = THREE.MathUtils.clamp(
          -Math.atan2(local.y, Math.hypot(local.x, local.z)),
          -0.3,
          0.3
        )
        eye.rotation.set(this.lookAtCamera ? pitch : 0, this.lookAtCamera ? yaw : 0, 0, 'YXZ')
        if (this.lookAtCamera) down = Math.max(down, pitch)
      }
      this.eyes.syncRotation()
      // the upper lid follows a downward gaze (as real lids do: ≈ 2.5 mm for
      // 10°), so looking down never bares sclera above the iris
      this.lidFollow = THREE.MathUtils.clamp((down - 0.02) * 1.2, 0, 0.3)
    }
    // blinks (GPU morph) — lashes follow via the hair system
    if (t > this.blinkAt && this.blinkT < 0) this.blinkT = 0
    let blink = 0
    if (this.blinkT >= 0) {
      this.blinkT += dt
      const d = 0.16
      blink =
        this.blinkT < d / 2
          ? this.blinkT / (d / 2)
          : Math.max(0, 1 - (this.blinkT - d / 2) / (d * 0.9))
      if (this.blinkT > d * 1.5) {
        this.blinkT = -1
        this.blinkAt = t + 1.8 + Math.random() * 4.5 + (Math.random() < 0.15 ? -1.5 : 0)
      }
    }
    // an expression that already closes an eye shouldn't double-close it
    const closedL = this.exprCur.get('expr/eye-left-closure') || 0
    const closedR = this.exprCur.get('expr/eye-right-closure') || 0
    const lid = this.lidFollow
    const bl = (blink + lid * (1 - blink)) * (1 - closedL)
    const brr = (blink + lid * (1 - blink)) * (1 - closedR)
    body.setBlink(bl, brr)
    this.hair?.setBlink(bl, brr)
  }

  private syncAoCamera() {
    const a = this.aoCamera
    const c = this.camera
    a.position.copy(c.position)
    a.quaternion.copy(c.quaternion)
    a.fov = c.fov
    a.aspect = c.aspect
    a.near = c.near
    a.far = c.far
    a.updateProjectionMatrix()
    a.updateMatrixWorld()
  }

  private addRot(bone: string, axis: 'x' | 'y' | 'z', deg: number) {
    const b = this.body?.boneByName.get(bone)
    if (!b) return
    tmpV.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0)
    tmpQ.setFromAxisAngle(tmpV, THREE.MathUtils.degToRad(deg))
    b.quaternion.multiply(tmpQ)
  }

  // ── Output ────────────────────────────────────────────────────────────────
  /**
   * Render a still (PNG/WebP data URL). `framing` 'portrait' crops head and
   * shoulders, 'full' the whole figure; `transparent` drops the backdrop;
   * `censor` keeps the underwear on whatever the viewer's mode (images that
   * get stored or shared — thumbnails, portraits — always pass it).
   */
  snapshot(
    opts: {
      size?: number
      framing?: 'portrait' | 'full' | 'current'
      transparent?: boolean
      type?: string
      censor?: boolean
    } = {}
  ) {
    const covered = this.wardrobe?.underwearVisible ?? true
    if (opts.censor && !covered) this.wardrobe?.setUnderwearVisible(true)
    try {
      return this.renderStill(opts)
    } finally {
      if (opts.censor && !covered) this.wardrobe?.setUnderwearVisible(false)
    }
  }

  private renderStill(opts: {
    size?: number
    framing?: 'portrait' | 'full' | 'current'
    transparent?: boolean
    type?: string
  }) {
    const size = opts.size || 512
    const framing = opts.framing || 'portrait'
    // a still shows the finished garments + hair, not the tracked stand-ins
    this.flushSettle()
    const savedPos = this.camera.position.clone()
    const savedTarget = this.controls.target.clone()
    const savedAspect = this.camera.aspect
    const shotTarget = savedTarget.clone()
    if (framing !== 'current') {
      if (framing === 'portrait') {
        const r = REGIONS.find((x) => x.id === 'portrait') as Region
        const target = this.regionWorld(r, shotTarget)
        this.camera.position.copy(target).add(new THREE.Vector3(0.08, 0.05, r.dist))
        this.camera.lookAt(target)
      } else {
        const h = this.body?.heightMeters() || 1.7
        const target = shotTarget.set(0, this.podium.top + h * 0.52, 0)
        this.camera.position.copy(target).add(new THREE.Vector3(0, 0.1, h * 2.5))
        this.camera.lookAt(target)
      }
    }
    this.camera.aspect = 1
    this.camera.updateProjectionMatrix()
    // shadows framed for the still, not for whatever the live view shows
    this.frameShadow(shotTarget)
    // Float target: the composer's buffers inherit its type, and float pixels
    // are readable everywhere WebGL2 runs (half-float readback isn't)
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, samples: 4 })
    const comp = new EffectComposer(this.renderer, rt)
    comp.renderToScreen = false
    const hide = [this.backdrop.mesh, this.floor.mesh, this.motes.points, this.podium.group]
    const wasVisible = hide.map((o) => o.visible)
    if (opts.transparent) for (const o of hide) o.visible = false
    const rp = new RenderPass(this.scene, this.camera)
    if (opts.transparent) {
      rp.clearColor = new THREE.Color(0, 0, 0)
      rp.clearAlpha = 0
    }
    comp.addPass(rp)
    let bloom: UnrealBloomPass | null = null
    let grade: ShaderPass | null = null
    if (!opts.transparent && this.bloom.enabled) {
      bloom = new UnrealBloomPass(
        new THREE.Vector2(size, size),
        this.bloom.strength,
        0.6,
        this.bloom.threshold
      )
      comp.addPass(bloom)
    }
    comp.addPass(new OutputPass())
    if (!opts.transparent) {
      // the same grade as the live view, minus the animated grain + fringing
      grade = new ShaderPass(GradeShader)
      for (const k of ['uContrast', 'uSat', 'uShadowSat', 'uVignette', 'uLift', 'uGain'] as const) {
        const v = this.grade.uniforms[k].value
        grade.uniforms[k].value = v instanceof THREE.Color ? v.clone() : v
      }
      grade.uniforms.uGrain.value = 0
      grade.uniforms.uFringe.value = 0
      comp.addPass(grade)
    }
    comp.setPixelRatio(1)
    comp.setSize(size, size)
    comp.render()
    const floats = new Float32Array(size * size * 4)
    // The OutputPass wrote into comp.readBuffer (renderToScreen false) — already
    // tone mapped + sRGB encoded, so 0..1
    this.renderer.readRenderTargetPixels(comp.readBuffer, 0, 0, size, size, floats)
    const pixels = new Uint8ClampedArray(floats.length)
    for (let i = 0; i < floats.length; i++) pixels[i] = floats[i] * 255 + 0.5
    const cv = document.createElement('canvas')
    cv.width = cv.height = size
    const g = cv.getContext('2d') as CanvasRenderingContext2D
    const img = g.createImageData(size, size)
    for (let y = 0; y < size; y++) {
      img.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4)
    }
    if (!opts.transparent) for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
    g.putImageData(img, 0, 0)
    bloom?.dispose()
    grade?.dispose()
    comp.dispose()
    rt.dispose()
    hide.forEach((o, i) => (o.visible = wasVisible[i]))
    this.camera.aspect = savedAspect
    this.camera.updateProjectionMatrix()
    this.camera.position.copy(savedPos)
    this.controls.target.copy(savedTarget)
    this.camera.lookAt(savedTarget)
    return cv.toDataURL(opts.type || 'image/png', 0.92)
  }

  dispose() {
    this.disposed = true
    this.settleJob = null
    cancelAnimationFrame(this.raf)
    clearTimeout(this.fullShapeTimer)
    this.ro.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    window.removeEventListener('pointerdown', this.onPointerDown, true)
    window.removeEventListener('pointerup', this.onPointerUp, true)
    window.removeEventListener('pointercancel', this.onPointerUp, true)
    window.removeEventListener('blur', this.onPointerUp)
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeave)
    this.controls.dispose()
    this.hair?.dispose()
    this.wardrobe?.dispose()
    this.body?.dispose()
    this.eyes.dispose()
    this.skin.dispose()
    this.teethMat.dispose()
    this.tongueMat.dispose()
    for (const t of this.envCache.values()) t.dispose()
    this.pmrem.dispose()
    this.bloom.dispose()
    this.sanitize.dispose()
    this.grade.dispose()
    this.composer.dispose()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.geometry) m.geometry.dispose()
    })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}

/** Which beard zones a style paints as shaved shadow (strands come on top). */
const BEARD_STUBBLE: Record<string, Partial<Record<string, number>>> = {
  none: {},
  stubble: { beard: 0.9, mustache: 0.95, goatee: 0.95, sideburn: 0.8, neck: 0.45 },
  'short-beard': { beard: 1, mustache: 1, goatee: 1, sideburn: 1, neck: 0.6 },
  'full-beard': { beard: 1, mustache: 1, goatee: 1, sideburn: 1, neck: 0.8 },
  goatee: { mustache: 0.9, goatee: 1 },
  mustache: { mustache: 1 },
  chevron: { mustache: 1, beard: 0.3 },
  handlebar: { mustache: 1 },
  'chin-strap': { beard: 0.8, sideburn: 1, goatee: 1 },
  'van-dyke': { mustache: 1, goatee: 1 },
  mutton: { sideburn: 1, beard: 0.6 }
}

const SHORT_SCALP = new Set(['crew', 'undercut', 'fade', 'mohawk', 'slick-back', 'pompadour'])

export { DM }
