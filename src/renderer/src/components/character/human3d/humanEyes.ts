// Procedural eyes: a unit eyeball whose front pole bulges into a corneal
// dome, textured with a painted iris + sclera (canvas, regenerated when the
// eye colour changes). The shader does what makes game eyes read as alive:
//
//  * true refraction — the view ray bends at the cornea (IOR 1.336) and lands
//    on the flat iris plane at the base of the dome, so the iris sits INSIDE
//    the eye and shifts as you orbit, while the wet cornea carries the
//    softbox catchlights;
//  * a light caustic — the cornea focuses the key light onto the far side of
//    the iris, which glows;
//  * eye occlusion — the lids are fitted as two parabolas (skinMaps
//    fitLidCurves, refreshed with every shape): the ball darkens in a soft
//    band under the upper lid, toward the corners and a little above the
//    lower lid (the AAA "eye occlusion" pass, done in place);
//  * a tear meniscus — a bright wet line riding the lower lid;
//  * a sclera that is never paper-white (ivory, faint veins toward the
//    corners), a dark limbal ring and a pupil that dilates in the shader.

import * as THREE from 'three'
import { CORNEA_DOME, DEFAULT_LIDS, corneaCentre, irisAngleFor, type LidCurves } from './skinMaps'

/**
 * Default iris angular radius on the eyeball: an 11.8 mm iris on MakeHuman's
 * ≈ 14.7 mm ball. The live value follows the shape (EyePair.setIrisAngle).
 */
const IRIS_ANGLE = irisAngleFor(14.7)
const DOME = CORNEA_DOME
const irisUV = (angle: number) => Math.sin(angle) * 0.5 // planar-uv radius of the limbus

export interface EyeLook {
  iris: string
  irisOuter: string
  pattern: number
  scleraRed: number
  seed: number
}

function rand(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

function mixHex(a: THREE.Color, b: THREE.Color, t: number) {
  return a.clone().lerp(b, t)
}

const css = (c: THREE.Color, a = 1) =>
  `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`

/** Paint the planar eye texture (sclera + iris; the pupil is the shader's). */
export function paintEyeCanvas(
  look: EyeLook,
  size = 1024,
  irisAngle = IRIS_ANGLE
): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const g = cv.getContext('2d') as CanvasRenderingContext2D
  const R = rand(look.seed)
  const c = size / 2
  const irisR = irisUV(irisAngle) * size
  // The canvas works in sRGB; colours are given as sRGB hex
  const inner = new THREE.Color(look.iris)
  const outer = new THREE.Color(look.irisOuter)
  const toS = (col: THREE.Color) => col.clone()

  // ── Sclera: warm ivory, a cooler tint near the limbus, pinker in the
  // corners (left/right of the texture) where the conjunctiva thickens
  const scl = g.createRadialGradient(c, c, irisR, c, c, c)
  scl.addColorStop(0, '#e4dfd8')
  scl.addColorStop(0.45, '#ddd4ca')
  scl.addColorStop(1, `rgb(${212}, ${178 - look.scleraRed * 40}, ${170 - look.scleraRed * 50})`)
  g.fillStyle = scl
  g.fillRect(0, 0, size, size)
  for (const side of [-1, 1]) {
    const corner = g.createRadialGradient(
      c + side * c * 0.95,
      c,
      0,
      c + side * c * 0.95,
      c,
      c * 0.7
    )
    corner.addColorStop(0, `rgba(215, 160, 150, ${0.22 + look.scleraRed * 0.3})`)
    corner.addColorStop(1, 'rgba(205, 140, 130, 0)')
    g.fillStyle = corner
    g.fillRect(0, 0, size, size)
  }
  // Veins: wandering, branching threads from the corners inward
  const veins = 22 + Math.round(look.scleraRed * 40)
  for (let i = 0; i < veins; i++) {
    const side = R() < 0.5 ? -1 : 1
    let a = (side > 0 ? 0 : Math.PI) + (R() - 0.5) * 1.6
    let r = c * (0.95 + R() * 0.05)
    let x = c + Math.cos(a) * r
    let y = c + Math.sin(a) * r
    const w0 = 0.5 + R() * 1.6
    const steps = 10 + R() * 16
    for (let s = 0; s < steps && r > irisR * 1.3; s++) {
      a += (R() - 0.5) * 0.18
      r -= c * 0.022 * (0.6 + R())
      const nx = c + Math.cos(a) * r
      const ny = c + Math.sin(a) * r
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(nx, ny)
      g.strokeStyle = `rgba(165, 38, 42, ${(0.06 + look.scleraRed * 0.28) * (1 - s / steps)})`
      g.lineWidth = w0 * (1 - (s / steps) * 0.7)
      g.stroke()
      x = nx
      y = ny
    }
  }
  // Soft shadow ring outside the limbus (the limbus is a gradual transition)
  const lim = g.createRadialGradient(c, c, irisR * 0.98, c, c, irisR * 1.22)
  lim.addColorStop(0, 'rgba(70,58,54,0.4)')
  lim.addColorStop(1, 'rgba(70,58,54,0)')
  g.fillStyle = lim
  g.beginPath()
  g.arc(c, c, irisR * 1.25, 0, Math.PI * 2)
  g.fill()

  // ── Iris base ──
  const light = mixHex(toS(inner), new THREE.Color('#e8c87a'), 0.35)
  const base = g.createRadialGradient(c, c, 0, c, c, irisR)
  base.addColorStop(0, css(light))
  base.addColorStop(0.32, css(light))
  base.addColorStop(0.42, css(toS(inner)))
  base.addColorStop(0.8, css(mixHex(toS(inner), toS(outer), 0.5)))
  base.addColorStop(1, css(toS(outer)))
  g.fillStyle = base
  g.beginPath()
  g.arc(c, c, irisR, 0, Math.PI * 2)
  g.fill()

  // ── Stroma fibres: thousands of wavy radial threads ──
  g.save()
  g.beginPath()
  g.arc(c, c, irisR, 0, Math.PI * 2)
  g.clip()
  const fibres = Math.round(900 + look.pattern * 1400)
  for (let i = 0; i < fibres; i++) {
    const a = R() * Math.PI * 2
    const r0 = irisR * (0.12 + R() * 0.25)
    const r1 = irisR * (0.6 + R() * 0.42)
    const wob = (R() - 0.5) * 0.08
    const bright = R()
    const col =
      bright > 0.55
        ? mixHex(toS(inner), new THREE.Color('#fff4d8'), 0.25 + R() * 0.35)
        : mixHex(toS(inner), new THREE.Color('#000000'), 0.25 + R() * 0.4)
    g.strokeStyle = css(col, (0.08 + R() * 0.22) * (0.5 + look.pattern))
    g.lineWidth = 0.5 + R() * 1.6
    g.beginPath()
    for (let s = 0; s <= 8; s++) {
      const t = s / 8
      const rr = r0 + (r1 - r0) * t
      const aa = a + Math.sin(t * Math.PI * 2 + i) * wob
      const x = c + Math.cos(aa) * rr
      const y = c + Math.sin(aa) * rr
      if (s === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
  }
  // Collarette: a bright, jagged ring a third of the way out
  g.strokeStyle = css(mixHex(light, new THREE.Color('#ffffff'), 0.2), 0.35 * (0.4 + look.pattern))
  g.lineWidth = irisR * 0.035
  g.beginPath()
  for (let s = 0; s <= 120; s++) {
    const a = (s / 120) * Math.PI * 2
    const rr = irisR * (0.36 + Math.sin(a * 13 + look.seed) * 0.025 + (R() - 0.5) * 0.02)
    const x = c + Math.cos(a) * rr
    const y = c + Math.sin(a) * rr
    if (s === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.stroke()
  // Crypts: small dark lacunae
  const crypts = Math.round(18 + look.pattern * 40)
  for (let i = 0; i < crypts; i++) {
    const a = R() * Math.PI * 2
    const rr = irisR * (0.4 + R() * 0.45)
    g.fillStyle = css(mixHex(toS(outer), new THREE.Color('#000000'), 0.5), 0.12 + R() * 0.25)
    g.beginPath()
    g.ellipse(
      c + Math.cos(a) * rr,
      c + Math.sin(a) * rr,
      irisR * (0.015 + R() * 0.04),
      irisR * (0.01 + R() * 0.02),
      a,
      0,
      Math.PI * 2
    )
    g.fill()
  }
  // Limbal ring: a dark, soft-edged band (younger eyes have a bolder one)
  const ring = g.createRadialGradient(c, c, irisR * 0.8, c, c, irisR * 1.02)
  ring.addColorStop(0, 'rgba(0,0,0,0)')
  ring.addColorStop(0.6, css(mixHex(toS(outer), new THREE.Color('#000000'), 0.55), 0.6))
  ring.addColorStop(0.9, css(mixHex(toS(outer), new THREE.Color('#000000'), 0.75), 0.9))
  ring.addColorStop(1, css(mixHex(toS(outer), new THREE.Color('#000000'), 0.7), 0.5))
  g.fillStyle = ring
  g.fillRect(c - irisR * 1.1, c - irisR * 1.1, irisR * 2.2, irisR * 2.2)
  // Pupil edge darkening (the pupil itself is the shader's)
  const pe = g.createRadialGradient(c, c, 0, c, c, irisR * 0.5)
  pe.addColorStop(0, 'rgba(10,8,6,0.9)')
  pe.addColorStop(0.35, 'rgba(10,8,6,0.4)')
  pe.addColorStop(1, 'rgba(10,8,6,0)')
  g.fillStyle = pe
  g.fillRect(c - irisR, c - irisR, irisR * 2, irisR * 2)
  g.restore()
  return cv
}

/** Unit eyeball geometry: planar front uv, corneal dome bulge. */
export function eyeballGeometry(irisAngle = IRIS_ANGLE): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 96, 64)
  // SphereGeometry's pole is +y; rotate so the front pole faces +z
  geo.rotateX(Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const cosIris = Math.cos(irisAngle)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    let z = pos.getZ(i)
    // planar projection (front hemisphere); the back hemisphere maps to the rim
    const rxy = Math.hypot(x, y) || 1e-6
    const k = z >= 0 ? 0.5 : (0.5 * 1) / rxy
    uv.setXY(i, 0.5 + x * k, 0.5 + y * k)
    if (z > cosIris) {
      // corneal dome: smooth bump that peaks at the pole
      const t = (z - cosIris) / (1 - cosIris)
      const bulge = DOME * Math.sin((t * Math.PI) / 2) ** 1.5
      z += bulge
      pos.setZ(i, z)
    }
  }
  geo.computeVertexNormals()
  return geo
}

export function createEyeMaterial(texture: THREE.Texture) {
  const uniforms = {
    uPupil: { value: 0.4 },
    uIrisUV: { value: irisUV(IRIS_ANGLE) },
    uCosIris: { value: Math.cos(IRIS_ANGLE) },
    uCorneaC: { value: corneaCentre(IRIS_ANGLE) },
    /** The eye's rotation in the head frame (gaze), for the lid terms. */
    uEyeRot: { value: new THREE.Matrix3() },
    uLidUp: { value: new THREE.Vector3(...DEFAULT_LIDS.upper) },
    uLidLo: { value: new THREE.Vector3(...DEFAULT_LIDS.lower) },
    /** World direction toward the key light (iris caustic). */
    uKeyDir: { value: new THREE.Vector3(0, 0.5, 1).normalize() }
  }
  const mat = new THREE.MeshPhysicalMaterial({
    map: texture,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    specularIntensity: 0.5,
    ior: 1.376,
    envMapIntensity: 1.25
  })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform mat3 uEyeRot;
uniform vec3 uKeyDir;
varying vec3 vEyeLocal;
varying vec3 vEyeCam;
varying vec3 vHead;
varying vec3 vKeyLocal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vEyeLocal = position;
vEyeCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;
vHead = uEyeRot * position;
vKeyLocal = normalize( inverse( mat3( modelMatrix ) ) * uKeyDir );`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vEyeLocal;
varying vec3 vEyeCam;
varying vec3 vHead;
varying vec3 vKeyLocal;
uniform float uPupil, uIrisUV, uCosIris, uCorneaC;
uniform vec3 uLidUp, uLidLo;
vec3 eyeIrisGlow = vec3( 0.0 );
float eyeOcc = 1.0;
float eyeMeniscus = 0.0;
float eyeFar = 0.0;`
      )
      .replace(
        '#include <map_fragment>',
        `{
  vec3 P = vEyeLocal;
  vec2 uvE = vMapUv;
  float dome = smoothstep( uCosIris - 0.015, uCosIris + 0.02, P.z );
  if ( dome > 0.0 ) {
    // refraction at the cornea, then on to the iris plane
    vec3 V = normalize( P - vEyeCam );
    vec3 Nc = normalize( P - vec3( 0.0, 0.0, uCorneaC ) );
    vec3 T = refract( V, Nc, 1.0 / 1.336 );
    float t = ( uCosIris - 0.012 - P.z ) / min( T.z, -0.08 );
    vec3 hit = P + T * max( t, 0.0 );
    uvE = mix( uvE, 0.5 + hit.xy * 0.5, dome );
  }
  vec4 texel = texture2D( map, uvE );
  vec2 ic = uvE - 0.5;
  float r = length( ic ) / uIrisUV;
  float pupil = 0.18 + uPupil * 0.32;
  float pm = 1.0 - smoothstep( pupil - 0.02, pupil + 0.015, r );
  texel.rgb = mix( texel.rgb, vec3( 0.004 ), pm );
  float iris = 1.0 - smoothstep( 0.94, 1.03, r );
  // caustic: the cornea focuses the key light onto the far side of the iris
  vec2 kd = vKeyLocal.xy / max( length( vKeyLocal.xy ), 1e-4 );
  float caus = smoothstep( -0.1, 0.9, dot( ic / max( length( ic ), 1e-4 ), -kd ) ) * smoothstep( 0.3, 0.75, r ) * iris * ( 1.0 - pm ) * saturate( vKeyLocal.z * 1.5 );
  texel.rgb *= 1.0 + caus * 1.2;
  // eye occlusion from the fitted lids (head frame, eye radii)
  vec3 H = vHead;
  float up = uLidUp.x + ( uLidUp.y + uLidUp.z * H.x ) * H.x;
  float lo = uLidLo.x + ( uLidLo.y + uLidLo.z * H.x ) * H.x;
  float gap = up - lo;
  float occU = 1.0 - 0.5 * smoothstep( up - 0.22, up + 0.02, H.y );
  float occL = 1.0 - 0.22 * smoothstep( lo + 0.14, lo - 0.02, H.y );
  float occC = mix( 0.6, 1.0, smoothstep( 0.04, 0.4, gap ) );
  float front = mix( 0.6, 1.0, smoothstep( 0.2, 0.85, H.z ) );
  eyeOcc = occU * occL * occC * front;
  // at a distance the lid, lash line and socket shade blend into the few
  // pixels the eye covers: the white reads light grey, not a bright stare
  eyeFar = smoothstep( 0.05, 0.3, length( fwidth( vEyeLocal ) ) );
  eyeOcc *= mix( 1.0, 0.55, eyeFar * ( 1.0 - iris * 0.6 ) );
  // tear meniscus: a thin wet strip riding the lower lid
  eyeMeniscus = smoothstep( lo - 0.005, lo + 0.01, H.y ) * ( 1.0 - smoothstep( lo + 0.015, lo + 0.035, H.y ) ) * smoothstep( 0.05, 0.2, gap ) * 0.7;
  // the iris sits behind the lens and keeps some richness in the lid shadow
  texel.rgb *= mix( mix( 0.4, 1.0, eyeOcc ), mix( 0.65, 1.0, eyeOcc ), iris );
  diffuseColor *= texel;
  eyeIrisGlow = texel.rgb * iris * ( 1.0 - pm );
}`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
// the meniscus is a concave lens of tears facing up and out: it catches the
// overhead softbox as a bright line
normal = normalize( normal + vec3( 0.0, 0.9, 0.25 ) * eyeMeniscus );`
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
#ifdef USE_CLEARCOAT
  clearcoatNormal = normalize( clearcoatNormal + vec3( 0.0, 0.9, 0.25 ) * eyeMeniscus );
#endif`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
// light caught and scattered inside the iris (the "alive" glow of game eyes)
totalEmissiveRadiance += eyeIrisGlow * 0.08;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
// the iris (under the cornea) reads glossier than the sclera's tear film
roughnessFactor = mix( roughnessFactor, 0.12, smoothstep( uCosIris - 0.05, uCosIris + 0.02, vEyeLocal.z ) );`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
// the socket and lids hide the room from the shaded part of the ball
reflectedLight.indirectDiffuse *= eyeOcc;
reflectedLight.indirectSpecular *= mix( 0.2, 1.0, eyeOcc ) + eyeMeniscus * 1.2;
reflectedLight.directSpecular *= ( mix( 0.25, 1.0, eyeOcc ) + eyeMeniscus ) * mix( 1.0, 0.35, eyeFar );
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= mix( 0.2, 1.0, eyeOcc ) + eyeMeniscus * 1.4;
  clearcoatSpecularDirect *= mix( 0.3, 1.0, eyeOcc ) + eyeMeniscus * 1.5;
#endif`
      )
  }
  mat.customProgramCacheKey = () => 'human3d-eye-v3'
  return { material: mat, uniforms }
}

export class EyePair {
  private irisAngle = IRIS_ANGLE
  geometry = eyeballGeometry(this.irisAngle)
  readonly left: THREE.Mesh
  readonly right: THREE.Mesh
  private readonly mats: ReturnType<typeof createEyeMaterial>[]
  private readonly textures: THREE.CanvasTexture[]
  private lastKey = ['', '']
  private looks: [EyeLook, EyeLook] | null = null

  constructor() {
    this.textures = [0, 1].map(() => {
      const t = new THREE.CanvasTexture(document.createElement('canvas'))
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      return t
    })
    this.mats = this.textures.map((t) => createEyeMaterial(t))
    this.left = new THREE.Mesh(this.geometry, this.mats[0].material)
    this.right = new THREE.Mesh(this.geometry, this.mats[1].material)
    for (const m of [this.left, this.right]) {
      m.castShadow = false
      m.receiveShadow = true
      m.name = 'eye'
    }
  }

  /** Repaint (only when a look actually changes). */
  setLook(left: EyeLook, right: EyeLook, pupil: number) {
    this.looks = [left, right]
    ;[left, right].forEach((look, i) => {
      const key = JSON.stringify(look) + this.irisAngle
      if (key !== this.lastKey[i]) {
        this.lastKey[i] = key
        this.textures[i].image = paintEyeCanvas(look, 1024, this.irisAngle)
        this.textures[i].needsUpdate = true
      }
      this.mats[i].uniforms.uPupil.value = pupil
    })
  }

  /**
   * The iris's angular radius for the current eyeball (irisAngleFor): a real
   * 11.8 mm iris whatever the ball size. The dome, limbus, refraction and
   * lid occlusion all follow; repaints only when the (quantised) angle moves.
   */
  setIrisAngle(angle: number) {
    if (Math.abs(angle - this.irisAngle) < 1e-4) return
    this.irisAngle = angle
    const old = this.geometry
    this.geometry = eyeballGeometry(angle)
    this.left.geometry = this.geometry
    this.right.geometry = this.geometry
    old.dispose()
    for (const m of this.mats) {
      m.uniforms.uIrisUV.value = Math.sin(angle) * 0.5
      m.uniforms.uCosIris.value = Math.cos(angle)
      m.uniforms.uCorneaC.value = corneaCentre(angle)
    }
    if (this.looks) {
      const pupil = this.mats[0].uniforms.uPupil.value
      this.setLook(this.looks[0], this.looks[1], pupil)
    }
  }

  setPupil(p: number) {
    for (const m of this.mats) m.uniforms.uPupil.value = p
  }

  /** The lid aperture of one eye (its own frame, eye radii). */
  setLids(side: 'l' | 'r', lids: LidCurves) {
    const u = this.mats[side === 'l' ? 0 : 1].uniforms
    u.uLidUp.value.set(...lids.upper)
    u.uLidLo.value.set(...lids.lower)
  }

  /** After the gaze moved the eyes: their rotation in the head frame. */
  syncRotation() {
    this.mats[0].uniforms.uEyeRot.value.setFromMatrix4(
      tmpM.makeRotationFromQuaternion(this.left.quaternion)
    )
    this.mats[1].uniforms.uEyeRot.value.setFromMatrix4(
      tmpM.makeRotationFromQuaternion(this.right.quaternion)
    )
  }

  /** World direction toward the key light. */
  setKeyDir(dir: THREE.Vector3) {
    for (const m of this.mats) m.uniforms.uKeyDir.value.copy(dir)
  }

  dispose() {
    this.geometry.dispose()
    for (const t of this.textures) t.dispose()
    for (const m of this.mats) m.material.dispose()
  }
}

const tmpM = new THREE.Matrix4()
