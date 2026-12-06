// The skin shader: a MeshPhysicalMaterial extended in place (onBeforeCompile)
// so it keeps three's lights, shadows, environment and tone mapping, plus:
//
//  * pre-integrated subsurface scattering (Penner): every direct light goes
//    through a LUT of the skin diffusion profile indexed by N·L and the
//    surface curvature (from screen derivatives), per colour channel, with
//    per-channel normals (red sees the smooth surface, blue the pores) — the
//    soft red-tinged terminator of real skin with no extra pass; shadow
//    penumbrae bleed red the same way, and thin parts (ears, nostrils,
//    fingers) glow when back-lit;
//  * dual-lobe specular at skin's real F0 (≈ 0.028): a broad GGX lobe plus a
//    sharper clearcoat "oil" lobe, roughness by region (oily T-zone, nose and
//    chin, matte cheeks, wet lips + lid margins) with specular anti-aliasing;
//  * micro-relief from a generated tiling pore / furrow DERIVATIVE map
//    (skinMaps.ts), triplanar in REFERENCE space (the unmorphed base-mesh
//    position, attribute aRef) so it stays glued to the skin through every
//    morph and pose and mip-filters without shimmering; its cavity channel
//    darkens the diffuse and occludes the specular in pores;
//  * a vellus "peach fuzz" sheen at grazing angles on the face;
//  * procedural detail in reference space too — freckles, moles, stubble and
//    age lines (a derivative bump);
//  * makeup layers (lipstick + gloss, eyeshadow, liner, blush) on the region
//    masks baked by scripts/human3d/masks.py;
//  * a PHOTO albedo: MakeHuman's CC0 skin textures (young/old × female/male,
//    assets/skin/) divided by their own mean colour give a detail ratio —
//    blotches, veins, redness, real lips, knuckles — recoloured by the chosen
//    tone, so every skin tone works from four light-skinned photos.

import * as THREE from 'three'
import {
  buildPoreMap,
  buildSkinLut,
  LUT_MAX_CURVATURE,
  PORE_SLOPE_MAX,
  malePhotoWeight,
  poreScaleFor,
  resolveSkinBase,
  skinTypeLook,
  type SkinBaseDef,
  type SkinPhotoId,
  tameSkinTone,
  undertoneTint
} from './skinMaps'
import { browPaintUniforms } from './hairStyles'

// Generated once per session, shared by every skin material
const LUT_SIZE = 64
let lutData: Uint16Array<ArrayBuffer> | null = null
let poreData: ReturnType<typeof buildPoreMap> | null = null
function skinLutTexture() {
  if (!lutData) {
    const f = buildSkinLut(LUT_SIZE)
    lutData = new Uint16Array(f.length)
    for (let i = 0; i < f.length; i++) lutData[i] = THREE.DataUtils.toHalfFloat(f[i])
  }
  const t = new THREE.DataTexture(
    lutData,
    LUT_SIZE,
    LUT_SIZE,
    THREE.RGBAFormat,
    THREE.HalfFloatType
  )
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}
function poreTexture() {
  if (!poreData) poreData = buildPoreMap(512, 11, 24)
  const t = new THREE.DataTexture(
    poreData.data as Uint8Array<ArrayBuffer>,
    poreData.size,
    poreData.size
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return { tex: t, tileMm: poreData.tileMm }
}

export interface SkinParams {
  tone: string
  flush: number
  freckles: number
  moles: number
  circles: number
  sheen: number
  detail: number
  sss: number
  wrinkles: number
  /** 0..1 age factor (from the age macro) — age spots + deeper lines. */
  age: number
  lipColor: string
  lips: number
  gloss: number
  shadowColor: string
  shadow: number
  liner: number
  blushColor: string
  blush: number
  stubbleColor: string
  /** 0..1 dense shade under a strand beard (0 for stubble / none). */
  beardShade: number
  scalpColor: string
  browColor: string
  /** Painted brow underlay strength (strands draw the rest). */
  browPaint: number
  /** The brow's shape (hairStyles.ts `browShape`) — the underlay is painted in it. */
  browStyle?: string
  browThickness?: number
  browArch?: number
  /** Gender 0 female … 1 male (the male photo shows only from ~0.35 up: malePhotoWeight). */
  male: number
  /** Skin base id (skinMaps.ts SKIN_BASES), already resolved from 'auto' by the caller (else classic). */
  base?: string
  /** 0 young … 1 old photo blend. */
  oldness: number
  /** 0..1: keep the photo's shaved-scalp shading (buzz cuts, bald men). */
  shavedScalp: number
  /** Age in years (vellus fuzz fades with it). */
  years?: number
  /** Skin type id (skinMaps.ts SKIN_TYPES) — drives the hidden tan / weathering looks. */
  type?: string
  /** Beauty filter 0..1: softens photo detail, pores and blotches. */
  smooth?: number
  /** Tone unification 0..1. */
  evenness?: number
  /** 0 cool pink … 0.5 neutral … 1 warm golden / olive. */
  undertone?: number
  /** Highlighter on the high points 0..1. */
  glow?: number
  /** 0 fine … 1 large pores. */
  poreSize?: number
  /** Nose tip / nostril rims / ears redness 0..1. */
  redness?: number
}

const linear = (hex: string) => new THREE.Color(hex)

// MakeHuman's CC0 skins (see assets/CREDITS.md), WebP; mean = the linear
// average colour of each photo's torso (printed by skin_textures.py when they
// were converted), so texel / mean is a detail ratio around 1.
const photo = (file: string, mean: [number, number, number]) => ({
  url: new URL(`./assets/skin/${file}.webp`, import.meta.url).href,
  mean
})
const SKIN_PHOTOS: Record<SkinPhotoId, { url: string; mean: [number, number, number] }> = {
  'young-f': photo('young-f', [0.6862, 0.4372, 0.2946]),
  'young-m': photo('young-m', [0.8054, 0.4753, 0.3115]),
  'old-f': photo('old-f', [0.7336, 0.512, 0.3826]),
  'old-m': photo('old-m', [0.7998, 0.5089, 0.3204]),
  'asian-f': photo('asian-f', [0.7244, 0.4568, 0.2896]),
  'asian-m': photo('asian-m', [0.6829, 0.4473, 0.3156]),
  'african-f': photo('african-f', [0.1579, 0.0542, 0.0262]),
  'african-m': photo('african-m', [0.1067, 0.0423, 0.0209])
}

export function createSkinMaterial() {
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  blank.needsUpdate = true
  const pores = poreTexture()
  const photoUniform = () => ({ value: blank as THREE.Texture })
  const meanUniform = (id: SkinPhotoId) => ({ value: new THREE.Vector3(...SKIN_PHOTOS[id].mean) })
  const uniforms = {
    uSkinYF: photoUniform(),
    uSkinYM: photoUniform(),
    uSkinOF: photoUniform(),
    uSkinOM: photoUniform(),
    // YF / YM = the skin base's female / male photo (re-pointed per base),
    // OF / OM = the aged pair (all bases)
    uMeanYF: meanUniform('young-f'),
    uMeanYM: meanUniform('young-m'),
    uMeanOF: meanUniform('old-f'),
    uMeanOM: meanUniform('old-m'),
    uSkinMix: { value: new THREE.Vector4(0, 0, 0, 0) },
    // the base's look: x = beard zone without photo detail, y = beauty lift,
    // z = photo colour kept, w = gender
    uBaseFx: { value: new THREE.Vector4(0, 0, 1, 0) },
    uTone: { value: linear('#c7a48d') },
    uFlush: { value: 0.35 },
    uFreckles: { value: 0 },
    uMoles: { value: 0.15 },
    uCircles: { value: 0.2 },
    uDetail: { value: 0.6 },
    uSss: { value: 0.6 },
    uWrinkles: { value: 0 },
    uAge: { value: 0 },
    uLipColor: { value: linear('#b0474f') },
    uLips: { value: 0 },
    uGloss: { value: 0.2 },
    uShadowColor: { value: linear('#7a5a8c') },
    uShadow: { value: 0 },
    uLiner: { value: 0 },
    uBlushColor: { value: linear('#e07a7a') },
    uBlush: { value: 0 },
    uStubbleColor: { value: linear('#2a1e15') },
    uBeardShade: { value: 0 },
    uScalpColor: { value: linear('#3b2a1e') },
    uBrowColor: { value: linear('#2f2219') },
    uBrowPaint: { value: 0.5 },
    // brow shape for the per-fragment underlay (browPaintUniforms)
    uBrowA: { value: new THREE.Vector4(0.03, 0.033, 0.95, 0.3) },
    uBrowB: { value: new THREE.Vector4(0.88, 0, 0, 0) },
    uHighlight: { value: 0 }, // editor: glow the hovered region
    uHighlightCenter: { value: new THREE.Vector3() },
    uHighlightRadius: { value: 0.3 },
    // pre-integrated scattering LUT + the pore derivative map
    uSkinLut: { value: skinLutTexture() as THREE.Texture },
    uPores: { value: pores.tex as THREE.Texture },
    // reference units (dm) → pore tiles
    uPoreScale: { value: 100 / pores.tileMm },
    // eye centres + radii in reference space (lid margins, caruncle)
    uEyeL: { value: new THREE.Vector4(0.308, 7.284, 1.0, 0.15) },
    uEyeR: { value: new THREE.Vector4(-0.308, 7.284, 1.0, 0.15) },
    uLidUp: { value: new THREE.Vector3(0.3, 0, -0.42) },
    uLidLo: { value: new THREE.Vector3(-0.33, 0, 0.32) },
    uYouth: { value: 0.5 },
    // skin type + tweaks: x smooth, y evenness, z glow, w redness
    uLook: { value: new THREE.Vector4(0.25, 0.45, 0.15, 0.3) },
    // hidden type looks: x sun-kissed tan, y weathering
    uTypeFx: { value: new THREE.Vector2(0, 0) },
    uUndertone: { value: new THREE.Vector3(1, 1, 1) }
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.3,
    // F0 = ((ior − 1) / (ior + 1))² ≈ 0.028 — skin's measured reflectance
    ior: 1.4,
    specularIntensity: 1,
    // vellus "peach fuzz": a soft grazing sheen (strength set per region)
    sheen: 1,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(1, 1, 1)
  })
  mat.name = 'human3d-skin'

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
attribute vec4 aMaskA; // flush, eyeUpper, eyeLower, thin
attribute vec4 aMaskB; // stubble, scalpShade, lips, brow
attribute vec4 aMaskC; // forehead, crow's feet, nasolabial, scalp (raw)
attribute vec3 aRef;   // unmorphed base position (dm)
varying vec2 vSkinUv;
varying vec4 vMaskA;
varying vec4 vMaskB;
varying vec4 vMaskC;
varying vec3 vRef;`
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
vMaskA = aMaskA; vMaskB = aMaskB; vMaskC = aMaskC; vRef = aRef; vSkinUv = uv;`
      )

    const lightsChunk = THREE.ShaderChunk.lights_physical_pars_fragment
      // speculars + sheen see the (separately kept) shadow term
      .replace(
        'vec3 irradiance = dotNL * directLight.color;',
        'vec3 irradiance = dotNL * directLight.color * skinShadow;'
      )
      .replace(
        'vec3 ccIrradiance = dotNLcc * directLight.color;',
        'vec3 ccIrradiance = dotNLcc * directLight.color * skinShadow;'
      )
      .replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
        /* glsl */ `{
    // Pre-integrated subsurface scattering: the diffusion LUT replaces
    // Lambert per channel (red reads the smoothest normal and scatters
    // furthest past the terminator); the shadow penumbra bleeds red too.
    vec3 sss = skinLutLight( directLight.direction );
    // (gently: the PCF penumbra is several mm wide, real skin's red fringe
    // only ~1–2 mm — a strong bleed lit whole nose shadows orange and turned
    // dotted hair shadow into orange speckle)
    vec3 sh = pow( vec3( skinShadow ), vec3( 0.84, 0.97, 1.0 ) );
    reflectedLight.directDiffuse += directLight.color * sss * sh * BRDF_Lambert( material.diffuseColor );
    // Back-lit thin parts (ears, nostrils, fingers) glow blood-red; no shadow
    // test — the part itself is what shadows it
    vec3 bl = normalize( directLight.direction + skinMacroN * 0.3 );
    // (nostril wings are a few mm of tissue: a faint glow, unlike the ears)
    float tr = pow( saturate( dot( geometryViewDir, -bl ) ), 3.0 ) * smoothstep( 0.25, 0.8, vMaskA.w ) * ( 0.3 + uSss * 0.7 ) * ( 1.0 - 0.8 * skinNose );
    // (a soft rose glow — at full strength rim lights turned the ears orange)
    reflectedLight.directDiffuse += directLight.color * tr * vec3( 1.0, 0.3, 0.2 ) * material.diffuseColor * 0.42;
  }`
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec4 vMaskA;
varying vec4 vMaskB;
varying vec4 vMaskC;
varying vec3 vRef;
varying vec2 vSkinUv;
uniform sampler2D uSkinYF, uSkinYM, uSkinOF, uSkinOM;
uniform vec3 uMeanYF, uMeanYM, uMeanOF, uMeanOM;
// uSkinMix: x = male weight, y = old weight, z = photos loaded (0/1), w = keep the photo's shaved scalp
uniform vec4 uSkinMix;
uniform vec4 uBaseFx; // x = clean beard zone, y = beauty lift, z = photo colour kept, w = gender
uniform vec3 uTone;
uniform float uFlush, uFreckles, uMoles, uCircles, uDetail, uSss, uWrinkles, uAge;
uniform vec3 uLipColor; uniform float uLips, uGloss;
uniform vec3 uShadowColor; uniform float uShadow, uLiner;
uniform vec3 uBlushColor; uniform float uBlush;
uniform vec3 uStubbleColor, uBrowColor, uScalpColor; uniform float uBrowPaint, uBeardShade;
uniform vec4 uBrowA, uBrowB; // brow shape: [rise, body half, head, taper], [reach, male drop]
uniform float uHighlight, uHighlightRadius; uniform vec3 uHighlightCenter;
uniform sampler2D uSkinLut, uPores;
uniform float uPoreScale, uYouth;
uniform vec4 uEyeL, uEyeR;
uniform vec3 uLidUp, uLidLo;
uniform vec4 uLook;      // x smooth, y evenness, z glow, w nose / ear redness
uniform vec2 uTypeFx;    // x sun-kissed tan, y weathering
uniform vec3 uUndertone; // unit-luminance tint (skinMaps.ts undertoneTint)
// Facial zones in reference space (base-mesh frame, dm): soft blobs for the
// designed colour (the photos are flattened — scripts/human3d/skin_textures.py)
float zoneBlob( vec3 r, vec3 c, vec3 rad ) {
  vec3 d = ( r - c ) / rad;
  return 1.0 - smoothstep( 0.35, 1.0, length( d ) );
}
// the high points a highlighter goes on: cheekbones, nose bridge + tip,
// cupid's bow, chin, brow bone
float glowZone( vec3 r ) {
  vec3 m = vec3( abs( r.x ), r.yz );
  float g = zoneBlob( m, vec3( 0.43, 7.05, 1.12 ), vec3( 0.24, 0.14, 0.32 ) );
  g = max( g, zoneBlob( m, vec3( 0.0, 7.18, 1.55 ), vec3( 0.06, 0.26, 0.3 ) ) * 0.9 );
  g = max( g, zoneBlob( m, vec3( 0.0, 6.73, 1.47 ), vec3( 0.09, 0.05, 0.2 ) ) * 0.8 );
  g = max( g, zoneBlob( m, vec3( 0.0, 6.2, 1.3 ), vec3( 0.12, 0.1, 0.3 ) ) * 0.7 );
  g = max( g, zoneBlob( m, vec3( 0.3, 7.55, 1.18 ), vec3( 0.18, 0.06, 0.25 ) ) * 0.45 );
  return g * smoothstep( 0.8, 1.05, r.z );
}
// nose tip + nostril wings, and the ears
float noseZone( vec3 r ) {
  vec3 m = vec3( abs( r.x ), r.yz );
  return max( zoneBlob( m, vec3( 0.0, 6.95, 1.62 ), vec3( 0.13, 0.13, 0.22 ) ),
              zoneBlob( m, vec3( 0.16, 6.88, 1.42 ), vec3( 0.12, 0.11, 0.24 ) ) );
}
float earZone( vec3 r ) {
  return smoothstep( 0.6, 0.72, abs( r.x ) ) * smoothstep( 6.75, 6.95, r.y ) * ( 1.0 - smoothstep( 7.65, 7.85, r.y ) )
    * smoothstep( -0.6, -0.3, r.z ) * ( 1.0 - smoothstep( 0.35, 0.6, r.z ) );
}
// where the sun lands: nose bridge, cheek tops, forehead, the tops of the shoulders
float sunZone( vec3 r ) {
  vec3 m = vec3( abs( r.x ), r.yz );
  float s = zoneBlob( m, vec3( 0.0, 7.1, 1.5 ), vec3( 0.16, 0.35, 0.35 ) );
  s = max( s, zoneBlob( m, vec3( 0.38, 7.08, 1.12 ), vec3( 0.26, 0.14, 0.35 ) ) * 0.9 );
  s = max( s, zoneBlob( m, vec3( 0.0, 7.85, 1.05 ), vec3( 0.5, 0.3, 0.4 ) ) * 0.6 );
  s *= smoothstep( 0.75, 1.05, r.z );
  s = max( s, zoneBlob( m, vec3( 1.1, 5.55, -0.05 ), vec3( 0.55, 0.3, 0.6 ) ) * 0.55 );
  return s;
}
// where a beard (or its shaved shadow) grows: upper lip, chin, jaw, cheeks
// below the cheekbone, the throat — generous, soft-edged
float beardZone( vec3 r ) {
  float ax = abs( r.x );
  float z = smoothstep( 5.45, 5.75, r.y ) * ( 1.0 - smoothstep( 6.85, 7.0, r.y ) ) * smoothstep( -0.35, 0.05, r.z );
  // cheeks: only below the cheekbone; the sideburn up to the ear
  z *= 1.0 - smoothstep( 0.62, 0.8, ax ) * smoothstep( 6.95, 7.2, r.y );
  return z;
}
// per-fragment skin state shared by the injected blocks + the light loop
vec3 skinMacroN = vec3( 0.0, 0.0, 1.0 ); // view normal before micro-relief
vec3 skinNr = vec3( 0.0, 0.0, 1.0 );     // red / green diffuse normals
vec3 skinNg = vec3( 0.0, 0.0, 1.0 );
vec3 skinNb = vec3( 0.0, 0.0, 1.0 );     // blue = the full micro-relief normal
float skinCurv = 0.0;    // LUT row: sqrt( curvature / max )
float skinShadow = 1.0;  // current directional light's shadow term
float skinCavity = 1.0;  // pore / furrow occlusion (1 = open skin)
float skinOil = 0.0;     // T-zone oiliness 0..1
float skinWet = 0.0;     // lid margins / caruncle (wet mucosa)
float skinFuzz = 0.0;    // vellus hair coverage
float skinGlow = 0.0;    // highlighter strength here (glow slider × zone)
float skinNose = 0.0;    // nose tip + nostril wings (less translucent than ears)
// The photo detail ratio (texel / its mean), blended by sex + age, at the
// texture's own filtering (fine) or a fixed blur (mip level lod)
vec3 photoFine() {
  vec3 young = texture2D( uSkinYF, vSkinUv ).rgb / uMeanYF;
  if ( uSkinMix.x > 0.001 ) young = mix( young, texture2D( uSkinYM, vSkinUv ).rgb / uMeanYM, uSkinMix.x );
  if ( uSkinMix.y < 0.001 ) return young;
  vec3 old = mix( texture2D( uSkinOF, vSkinUv ).rgb / uMeanOF, texture2D( uSkinOM, vSkinUv ).rgb / uMeanOM, uSkinMix.x );
  return mix( young, old, uSkinMix.y );
}
vec3 photoBlur( float lod ) {
  vec3 young = textureLod( uSkinYF, vSkinUv, lod ).rgb / uMeanYF;
  if ( uSkinMix.x > 0.001 ) young = mix( young, textureLod( uSkinYM, vSkinUv, lod ).rgb / uMeanYM, uSkinMix.x );
  if ( uSkinMix.y < 0.001 ) return young;
  vec3 old = mix( textureLod( uSkinOF, vSkinUv, lod ).rgb / uMeanOF, textureLod( uSkinOM, vSkinUv, lod ).rgb / uMeanOM, uSkinMix.x );
  return mix( young, old, uSkinMix.y );
}
vec3 skinLutLight( vec3 L ) {
  const float S = ${((LUT_SIZE - 1) / LUT_SIZE).toFixed(6)};
  const float O = ${(0.5 / LUT_SIZE).toFixed(6)};
  float v = skinCurv * S + O;
  return vec3(
    texture2D( uSkinLut, vec2( ( dot( skinNr, L ) * 0.5 + 0.5 ) * S + O, v ) ).r,
    texture2D( uSkinLut, vec2( ( dot( skinNg, L ) * 0.5 + 0.5 ) * S + O, v ) ).g,
    texture2D( uSkinLut, vec2( ( dot( skinNb, L ) * 0.5 + 0.5 ) * S + O, v ) ).b
  );
}

// The brow underlay, evaluated per fragment from the reference position —
// the twin of hairStyles.ts browShape + browPaint (a per-vertex paint had
// only a few dozen vertices inside a brow and drew triangular smudges).
float browRiseF( float t ) {
  t = clamp( t, 0.0, 1.0 );
  return t <= 0.6 ? sin( t / 0.6 * 1.5707963 ) : 1.0 - pow( ( t - 0.6 ) / 0.4, 1.5 ) * ( 0.05 / 0.06 );
}
float browPaintAt( vec3 r ) {
  if ( uBrowA.y <= 0.0 ) return 0.0;
  float t = ( abs( r.x ) - 0.15 ) / 0.44;
  if ( t < -0.05 || t > uBrowB.x || r.z < 0.85 ) return 0.0;
  float u = max( t, 0.0 );
  float rise = browRiseF( u );
  float v = r.y - ( 7.455 + 0.06 * rise );
  float c = ( uBrowA.x - 0.06 ) * rise - uBrowB.y;
  float along = u / uBrowB.x;
  float hh = uBrowA.y;
  hh *= uBrowA.z + ( 1.0 - uBrowA.z ) * smoothstep( 0.0, 0.3, along );
  hh *= 0.6 + 0.4 * smoothstep( 0.0, 0.09, along );
  hh *= 1.0 - smoothstep( 0.42, 1.0, along ) * ( 1.0 - uBrowA.w );
  hh *= 1.0 - smoothstep( 0.88, 1.0, along ) * 0.5;
  float dv = abs( v - c ) / hh;
  float up = step( c, v );
  float edge = 1.0 - smoothstep( mix( 0.4, 0.55, up ), mix( 1.05, 0.95, up ), dv );
  return edge * ( 0.55 + 0.45 * smoothstep( 0.0, 0.3, along ) ) * ( 1.0 - 0.35 * smoothstep( 0.75, 1.0, along ) )
    * smoothstep( -0.05, 0.0, t ) * smoothstep( 0.85, 1.15, r.z );
}
float h3( vec3 p ) { p = fract( p * vec3( 443.897, 441.423, 437.195 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 h33( vec3 p ) {
  p = vec3( dot( p, vec3( 127.1, 311.7, 74.7 ) ), dot( p, vec3( 269.5, 183.3, 246.1 ) ), dot( p, vec3( 113.5, 271.9, 124.6 ) ) );
  return fract( sin( p ) * 43758.5453123 );
}
float vnoise( vec3 p ) {
  vec3 i = floor( p ); vec3 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
// Worley: x = distance to the nearest feature, y = that cell's random id
vec2 cells( vec3 p ) {
  vec3 i = floor( p ); vec3 f = fract( p ); float best = 8.0; float id = 0.0;
  for ( int z = -1; z <= 1; z++ ) for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) {
    vec3 g = vec3( x, y, z ); vec3 o = h33( i + g ); vec3 r = g + o - f; float d = dot( r, r );
    if ( d < best ) { best = d; id = h3( i + g + 7.31 ); }
  }
  return vec2( sqrt( best ), id );
}
// Skin relief height in metres (lip lines + age lines), in reference space;
// pores come from the derivative map (poreSlope)
float skinHeight( vec3 r ) {
  float h = 0.0;
  // the vertical furrows of the lips, faded out where they'd alias
  float lod = 1.0 - smoothstep( 0.3, 0.9, length( fwidth( r ) ) * 90.0 );
  if ( vMaskB.z > 0.05 && lod > 0.0 ) {
    float lx = r.x * 95.0 + vnoise( r * vec3( 8.0, 30.0, 8.0 ) ) * 2.5;
    h -= pow( 1.0 - abs( sin( lx ) ), 5.0 ) * 0.000035 * smoothstep( 0.1, 0.8, vMaskB.z ) * lod;
  }
  float lines = uWrinkles + uAge * 0.6;
  if ( lines > 0.001 ) {
    float fh = vMaskC.x * lines;
    if ( fh > 0.0 ) {
      float wob = vnoise( r * vec3( 6.0, 2.0, 6.0 ) ) * 1.6;
      h -= pow( 1.0 - abs( sin( r.y * 58.0 + wob ) ), 6.0 ) * fh * 0.00035;
    }
    float cf = vMaskC.y * lines;
    if ( cf > 0.0 ) {
      vec2 d = vec2( abs( r.x ) - 0.56, r.y - 7.28 );
      float ang = atan( d.y, d.x );
      h -= pow( 1.0 - abs( sin( ang * 9.0 + vnoise( r * 30.0 ) * 1.5 ) ), 5.0 ) * cf * 0.0003;
    }
    h -= vMaskC.z * lines * 0.0012;
  }
  return h;
}
// Pores + furrows: the tiling derivative map sampled triplanar in reference
// space. Each plane's texel slope (dh/ds) becomes a screen-space height
// derivative by the chain rule (ds/dx from the reference coordinates), so the
// relief needs no tangents and mip-filters to a flat, slightly rougher skin
// (explicit gradients: the samples sit in branches). Returns dH/dx, dH/dy in
// metres; the cavity goes to skinCavity.
vec2 poreSlope( vec3 r ) {
  vec3 nr = normalize( cross( dFdx( r ), dFdy( r ) ) );
  vec3 w = pow( abs( nr ), vec3( 3.0 ) );
  w /= dot( w, vec3( 1.0 ) );
  vec3 p = r * uPoreScale;
  vec3 px = dFdx( p );
  vec3 py = dFdy( p );
  // metres of surface per tile unit
  float tileM = 0.1 / uPoreScale;
  vec2 d = vec2( 0.0 );
  float cav = 0.0;
  const float K = ${(2 * PORE_SLOPE_MAX).toFixed(3)};
  if ( w.x > 0.02 ) {
    vec4 t = textureGrad( uPores, p.yz, px.yz, py.yz );
    vec2 s = ( t.rg - 0.5 ) * K;
    d += w.x * vec2( dot( s, px.yz ), dot( s, py.yz ) );
    cav += w.x * t.b;
  }
  if ( w.y > 0.02 ) {
    vec4 t = textureGrad( uPores, p.zx + 0.37, px.zx, py.zx );
    vec2 s = ( t.rg - 0.5 ) * K;
    d += w.y * vec2( dot( s, px.zx ), dot( s, py.zx ) );
    cav += w.y * t.b;
  }
  if ( w.z > 0.02 ) {
    vec4 t = textureGrad( uPores, p.xy + 0.71, px.xy, py.xy );
    vec2 s = ( t.rg - 0.5 ) * K;
    d += w.z * vec2( dot( s, px.xy ), dot( s, py.xy ) );
    cav += w.z * t.b;
  }
  skinCavity = cav / max( w.x * step( 0.02, w.x ) + w.y * step( 0.02, w.y ) + w.z * step( 0.02, w.z ), 1e-3 );
  return d * tileM;
}
vec3 bumpFromSlope( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir ) {
  vec3 vSigmaX = dFdx( surf_pos.xyz );
  vec3 vSigmaY = dFdy( surf_pos.xyz );
  vec3 R1 = cross( vSigmaY, surf_norm );
  vec3 R2 = cross( surf_norm, vSigmaX );
  float fDet = dot( vSigmaX, R1 ) * faceDir;
  vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
  return normalize( abs( fDet ) * surf_norm - vGrad );
}
vec3 bumpNormal( vec3 surf_pos, vec3 surf_norm, float h, float strength, float faceDir ) {
  vec2 dHdxy = vec2( dFdx( h ), dFdy( h ) ) * strength;
  vec3 vSigmaX = dFdx( surf_pos.xyz );
  vec3 vSigmaY = dFdy( surf_pos.xyz );
  vec3 vN = surf_norm;
  vec3 R1 = cross( vSigmaY, vN );
  vec3 R2 = cross( vN, vSigmaX );
  float fDet = dot( vSigmaX, R1 ) * faceDir;
  vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
  return normalize( abs( fDet ) * surf_norm - vGrad );
}`
      )
      .replace('#include <lights_physical_pars_fragment>', lightsChunk)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
{
  vec3 r = vRef;
  // (uTone is already tamed to a plausible skin saturation: tameSkinTone;
  // the undertone tint shifts its hue at equal luminance)
  vec3 skin = uTone * uUndertone;
  float photo = uSkinMix.z;
  float smoothK = uLook.x;
  float lipM0 = smoothstep( 0.0, 0.7, vMaskB.z );
  if ( photo > 0.5 ) {
    // The photo detail ratio in three bands, split by mip level: fine (pores,
    // fine veins, lip lines) | blotches | the broad base. The photos are
    // already flattened (baked light + beard shadow removed by
    // scripts/human3d/skin_textures.py); the sliders work on what's left.
    vec2 tx = vSkinUv * 2048.0;
    float lod0 = log2( max( max( length( dFdx( tx ) ), length( dFdy( tx ) ) ), 1e-3 ) );
    vec3 fine = photoFine();
    vec3 blur = photoBlur( max( lod0 + 1.5, 3.2 ) );
    vec3 base = photoBlur( max( lod0 + 4.0, 6.0 ) );
    vec3 detail = clamp( fine / max( blur, vec3( 0.02 ) ), 0.25, 3.0 );
    vec3 mid = clamp( blur / max( base, vec3( 0.02 ) ), 0.25, 3.0 );
    // the clean base: NO photo detail where a beard grows (lips keep theirs) —
    // procedural pores only, so no shaved shade on any gender
    float cleanZ = uBaseFx.x * beardZone( r ) * ( 1.0 - lipM0 );
    // …and the rest of the face airbrushed: most of the photo's blotches and
    // fine detail go (the lid margins keep theirs), so it reads flawless
    float airbrush = uBaseFx.x * smoothstep( 0.55, 0.95, r.z ) * smoothstep( 5.9, 6.2, r.y ) * ( 1.0 - lipM0 ) * ( 1.0 - 0.8 * max( vMaskA.y, vMaskA.z ) );
    // EVERY base, any gender: no photo blotches in the beard zone and only a
    // trace of its fine stipple — that mottle is what reads as a shaved chin.
    // (Stubble, when a look wants it, is drawn procedurally from vMaskB.x.)
    // Zoomed in, any DARK fine speck there reads as a follicle — so all of the
    // darkening detail goes and only a trace of the bright stays. It stops at
    // the vermilion border (vMaskB.z ≈ 0.3), not at lipM0's soft outer edge,
    // or the band of skin just above the upper lip keeps its specks.
    float shaveZ = beardZone( r ) * ( 1.0 - smoothstep( 0.24, 0.42, vMaskB.z ) );
    detail = mix( detail, mix( max( detail, vec3( 1.0 ) ), vec3( 1.0 ), 0.7 ), shaveZ );
    detail = mix( detail, vec3( 1.0 ), max( cleanZ, airbrush * 0.75 ) );
    // the lips' own dark specks read as stubble poking through the lip (the
    // lip lines stay: the procedural furrows in skinHeight draw them)
    detail = mix( detail, max( detail, vec3( 1.0 ) ), lipM0 * 0.7 );
    mid = mix( mid, vec3( 1.0 ), max( max( cleanZ, airbrush * 0.85 ), shaveZ ) );
    // beauty filter softens the fine detail; weathering deepens it
    detail = pow( detail, vec3( ( 1.0 - 0.85 * smoothK ) * ( 1.0 + 0.35 * uTypeFx.y ) ) );
    // evenness: blotches lose their colour first, then their contrast —
    // never the lips, nor deep features (nostrils, lash line: much darker
    // than their surroundings)
    float midL = dot( mid, vec3( 0.2126, 0.7152, 0.0722 ) );
    float even = uLook.y * ( 1.0 - lipM0 ) * smoothstep( 0.5, 0.75, midL );
    mid = mix( mid, vec3( midL ), even * 0.85 );
    mid = pow( mid, vec3( ( 1.0 - 0.7 * even ) * ( 1.0 + 0.8 * uTypeFx.y ) ) );
    vec3 ratio = base * mid * detail;
    float ratioL = dot( ratio, vec3( 0.2126, 0.7152, 0.0722 ) );
    // (a damped base keeps only a little of each texel's hue swing: a dark photo's
    // blue-heavy lips ratio ~2× in blue)
    if ( uBaseFx.z < 0.999 ) ratio = ratioL * mix( vec3( 1.0 ), clamp( ratio / max( ratioL, 1e-3 ), 0.8, 1.25 ), uBaseFx.z );
    // deeper tones show less of a light photo's blotchiness
    float toneL = dot( uTone, vec3( 0.2126, 0.7152, 0.0722 ) );
    // …and a light tone shows little of a DARK photo's (a damped base): its
    // relative detail is far stronger and turned a light face ashen
    ratio = mix( ratio, vec3( 1.0 ), smoothstep( 0.08, 0.3, toneL ) * ( 1.0 - uBaseFx.z ) * 1.2 );
    ratio = mix( vec3( 1.0 ), ratio, mix( 0.6, 1.0, smoothstep( 0.02, 0.25, toneL ) ) );
    // the photos carry a shaved scalp: neutralise it unless the look wants it
    ratio = mix( ratio, vec3( 0.97 ), smoothstep( 0.15, 0.6, vMaskC.w ) * ( 1.0 - uSkinMix.w ) );
    skin *= clamp( ratio, 0.0, 2.2 );
  } else {
    // procedural fallback while the photos load
    skin *= 0.96 + 0.06 * vnoise( r * 9.0 ) + 0.03 * vnoise( r * 37.0 );
  }
  // Designed colour zones (the flattened photos carry none): rosy cheeks
  // (flush), nose tip + nostril wings and ears (redness)
  {
    float nz = noseZone( r );
    float ez = earZone( r );
    skinNose = nz;
    float cheek = vMaskA.x * ( 1.0 - nz ) * ( 1.0 - ez );
    skin = mix( skin, skin * vec3( 1.03, 0.85, 0.87 ), clamp( cheek * uFlush * 0.6, 0.0, 1.0 ) );
    // (pink, not orange; on men the nose's own scatter already reads ruddy)
    skin = mix( skin, skin * vec3( 1.03, 0.86, 0.9 ), clamp( max( nz * mix( 0.65, 0.3, smoothstep( 0.4, 0.9, uBaseFx.w ) ), ez * 0.75 ) * uLook.w * 0.65, 0.0, 1.0 ) );
  }
  // sun-kissed: a golden tan where the sun lands, a touch of sun-redness on the nose
  if ( uTypeFx.x > 0.001 ) {
    float s = sunZone( r );
    skin = mix( skin, skin * vec3( 0.98, 0.84, 0.72 ), clamp( s * uTypeFx.x * 0.55, 0.0, 1.0 ) );
    skin = mix( skin, skin * vec3( 1.03, 0.86, 0.84 ), clamp( s * s * uTypeFx.x * 0.3, 0.0, 1.0 ) );
  }
  // weathered: uneven pigment at a few centimetres, a little ruddy
  if ( uTypeFx.y > 0.001 ) {
    float n = vnoise( r * 5.0 ) * 0.6 + vnoise( r * 16.0 ) * 0.4;
    skin *= mix( vec3( 1.0 ), mix( vec3( 1.05, 1.0, 0.97 ), vec3( 0.9, 0.85, 0.83 ), n ), uTypeFx.y * 0.75 );
  }
  // the base's beauty colour (K-beauty / C-drama retouched skin): the apples
  // of the cheeks, the nose tip and the chin faintly rosy, a clean luminous
  // lift — on the face only, so the body keeps the tone as picked
  float bty = uBaseFx.y;
  if ( bty > 0.001 ) {
    // a healthy peach grade over the whole skin (hue + a touch more chroma,
    // same luminance): pale tones stop reading white-grey under a neutral key
    float sl = dot( skin, vec3( 0.2126, 0.7152, 0.0722 ) );
    vec3 peach = skin * vec3( 1.045, 0.985, 0.93 );
    peach *= sl / max( dot( peach, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 );
    peach = max( vec3( sl ) + ( peach - sl ) * 1.15, vec3( 0.0 ) );
    skin = mix( skin, peach, bty * 0.85 );
    // soft gradient rosiness: the apples of the cheeks (wide, fading to the
    // ears), the nose tip, the chin and a whisper under the eyes
    vec3 m = vec3( abs( r.x ), r.yz );
    float front = smoothstep( 0.75, 1.05, r.z ) * ( 1.0 - lipM0 );
    float apple = zoneBlob( m, vec3( 0.44, 6.98, 1.1 ), vec3( 0.3, 0.24, 0.36 ) );
    float tip = zoneBlob( m, vec3( 0.0, 6.97, 1.6 ), vec3( 0.09, 0.09, 0.16 ) );
    float chinB = zoneBlob( m, vec3( 0.0, 6.22, 1.3 ), vec3( 0.14, 0.09, 0.25 ) );
    float aegyo = zoneBlob( m, vec3( 0.31, 7.17, 1.05 ), vec3( 0.16, 0.06, 0.25 ) );
    // (a man gets about half: rosy apples read as blush on him; and no
    // nose-tip rose at all — on top of the nose's scatter it read orange-red)
    float maleK = smoothstep( 0.4, 0.9, uBaseFx.w );
    float rose = clamp( apple + chinB * 0.35 + aegyo * 0.35, 0.0, 1.0 ) * front * ( 1.0 - 0.55 * maleK );
    skin = mix( skin, skin * vec3( 1.05, 0.79, 0.83 ), clamp( rose * bty * ( 0.35 + 0.75 * uFlush ), 0.0, 0.75 ) );
    // a faint, pink (not orange) nose tip on women
    skin = mix( skin, skin * vec3( 1.02, 0.86, 0.92 ), tip * front * bty * 0.3 * ( 1.0 - maleK ) );
  }
  // highlighter: a faint luminous lift (the speculars do the rest); a beauty
  // base always carries some — the translucent glow of retouched skin
  skinGlow = glowZone( r ) * max( uLook.z, 0.45 * bty );
  skin *= 1.0 + skinGlow * ( 0.08 + 0.06 * bty );
  // under-eye shadows (+ lid shading)
  skin = mix( skin, skin * vec3( 0.8, 0.75, 0.82 ), vMaskA.z * uCircles * 0.6 );
  skin = mix( skin, skin * vec3( 0.9, 0.84, 0.84 ), vMaskA.y * mix( 0.35, 0.12, photo ) );
  // natural lips (the photo already has real ones: just a touch of rose)
  // bare lips: the skin's own hue, a little darker and redder — the light
  // photo's pink lips are calmed first so they don't read peach on any tone —
  // with a soft vermilion border (a darker edge, a paler roll just outside)
  {
    float lipM = smoothstep( 0.0, 0.7, vMaskB.z );
    float lipL = dot( skin, vec3( 0.2126, 0.7152, 0.0722 ) );
    skin = mix( skin, mix( vec3( lipL ) * vec3( 1.05, 0.98, 0.96 ), skin, 0.55 ), lipM * photo * 0.6 );
    // (beauty bases: a fresher rosy lip, the MLBB pink of a retouched portrait)
    vec3 lipNat = skin * mix( vec3( 0.86, 0.67, 0.67 ), vec3( 0.93, 0.6, 0.65 ), uBaseFx.y * 0.8 );
    // (a base whose photo colour is damped — a dark photo on a light tone —
    // leans on the designed lip colour: its own lips read lavender-grey)
    skin = mix( skin, lipNat, lipM * mix( 0.85, 0.4, photo * smoothstep( 0.5, 1.0, uBaseFx.z ) ) );
    float border = 1.0 - smoothstep( 0.0, 0.12, abs( vMaskB.z - 0.3 ) );
    float inside = smoothstep( 0.22, 0.38, vMaskB.z );
    skin *= 1.0 - 0.08 * border * inside + 0.05 * border * ( 1.0 - inside );
  }
  // Zones in reference space (base-mesh frame, dm): the oily T-zone (centre
  // forehead, nose, chin) vs matte cheeks; where vellus fuzz grows
  {
    float ax = abs( r.x );
    float face = smoothstep( 0.85, 1.15, r.z ) * smoothstep( 5.95, 6.15, r.y ) * ( 1.0 - smoothstep( 7.95, 8.15, r.y ) );
    float nose = ( 1.0 - smoothstep( 0.1, 0.24, ax ) ) * smoothstep( 6.78, 6.9, r.y ) * ( 1.0 - smoothstep( 7.3, 7.45, r.y ) ) * smoothstep( 1.22, 1.42, r.z );
    float chin = ( 1.0 - smoothstep( 0.18, 0.32, ax ) ) * smoothstep( 6.05, 6.15, r.y ) * ( 1.0 - smoothstep( 6.38, 6.48, r.y ) ) * smoothstep( 1.0, 1.2, r.z );
    float brow = ( 1.0 - smoothstep( 0.28, 0.5, ax ) ) * smoothstep( 7.48, 7.6, r.y ) * ( 1.0 - smoothstep( 7.95, 8.1, r.y ) ) * smoothstep( 1.0, 1.2, r.z );
    skinOil = clamp( max( max( nose, brow * 0.85 ), chin * 0.6 ), 0.0, 1.0 ) * ( 1.0 - vMaskB.z );
    skinFuzz = face * ( 1.0 - nose * 0.7 ) * ( 1.0 - smoothstep( 0.1, 0.5, vMaskB.z ) ) * ( 1.0 - vMaskB.w );
    // inside the mouth: the inner lip surfaces face each other (their
    // reference normal has little forward component) and get little light —
    // a dark, wet slit instead of a lit strip between the lips
    vec3 nr = normalize( cross( dFdx( r ), dFdy( r ) ) );
    float slit = ( 1.0 - smoothstep( 0.24, 0.34, ax ) ) * ( 1.0 - smoothstep( 0.1, 0.17, abs( r.y - 6.615 ) ) ) * smoothstep( 1.1, 1.3, r.z );
    float inner = slit * ( 1.0 - smoothstep( 0.12, 0.5, nr.z ) );
    skin = mix( skin, skin * vec3( 0.42, 0.24, 0.24 ), inner * 0.85 );
    skinWet = max( skinWet, inner * 0.3 );
  }
  // Wet lid margins (the waterline of the lower lid, the rim of the upper)
  // and the pink caruncle in the inner corner, found from the lid aperture
  // curves of the base mesh (left eye's frame; the right eye is mirrored)
  {
    vec3 dl = ( r - uEyeL.xyz ) / uEyeL.w;
    vec3 dr = ( r - uEyeR.xyz ) / uEyeR.w;
    dr.x = -dr.x;
    vec3 de = dot( dl, dl ) < dot( dr, dr ) ? dl : dr;
    float x = de.x;
    float up = uLidUp.x + ( uLidUp.y + uLidUp.z * x ) * x;
    float lo = uLidLo.x + ( uLidLo.y + uLidLo.z * x ) * x;
    float open = smoothstep( 0.0, 0.08, up - lo );
    float near = ( 1.0 - smoothstep( 1.1, 1.22, length( de ) ) ) * smoothstep( 0.05, 0.3, de.z );
    float lower = smoothstep( lo - 0.15, lo - 0.08, de.y ) * ( 1.0 - smoothstep( lo - 0.01, lo + 0.03, de.y ) );
    float upper = smoothstep( up - 0.03, up + 0.01, de.y ) * ( 1.0 - smoothstep( up + 0.05, up + 0.1, de.y ) );
    float margin = near * max( lower, upper * 0.6 ) * open;
    // inner corner: where the lids meet on the nasal side (x < 0 here)
    float caruncle = near * smoothstep( 0.62, 0.86, -x ) * ( 1.0 - smoothstep( 0.12, 0.3, abs( de.y - ( up + lo ) * 0.5 ) ) );
    skinWet = clamp( max( margin, caruncle ), 0.0, 1.0 );
    vec3 mucosa = skin * vec3( 0.97, 0.78, 0.76 ) + vec3( 0.02, 0.01, 0.01 );
    skin = mix( skin, mucosa, clamp( lower * near * open * 0.12 + caruncle * 0.4, 0.0, 1.0 ) );
  }
  // freckles (cheeks + nose, a little everywhere on the face)
  // two sizes of soft spots (~1–3 mm), clustered where the sun lands —
  // cheeks, the nose bridge — fewer elsewhere, each its own strength
  if ( uFreckles > 0.001 ) {
    float zone = clamp( max( vMaskA.x * 1.3, sunZone( r ) ) + 0.12, 0.0, 1.0 );
    float dens = uFreckles * zone;
    vec2 c1 = cells( r * 34.0 );
    vec2 c2 = cells( r * 72.0 + 3.1 );
    float s1 = ( 1.0 - smoothstep( 0.12, 0.4, c1.x ) ) * step( 1.0 - dens * 0.7, c1.y ) * ( 0.5 + 0.5 * fract( c1.y * 17.3 ) );
    float s2 = ( 1.0 - smoothstep( 0.1, 0.34, c2.x ) ) * step( 1.0 - dens * 0.65, c2.y ) * ( 0.45 + 0.55 * fract( c2.y * 23.1 ) );
    skin = mix( skin, skin * vec3( 0.68, 0.5, 0.38 ), max( s1, s2 * 0.85 ) * 0.85 );
  }
  // moles + age spots
  {
    vec2 c = cells( r * 3.2 );
    float m = ( 1.0 - smoothstep( 0.02, 0.045, c.x ) ) * step( 1.0 - uMoles * 0.25, c.y );
    skin = mix( skin, skin * vec3( 0.42, 0.3, 0.25 ), m );
    if ( uAge > 0.25 ) {
      vec2 a = cells( r * 9.0 );
      float s = ( 1.0 - smoothstep( 0.05, 0.22, a.x ) ) * step( 1.0 - ( uAge - 0.25 ) * 0.5, a.y );
      skin = mix( skin, skin * vec3( 0.8, 0.68, 0.56 ), s * 0.6 );
    }
  }
  // stubble / shaved shadow: dense dark dots + a bluish-grey cast; the scalp
  // under hair (or a buzz cut) gets the same treatment in the hair colour
  if ( vMaskB.x > 0.001 ) {
    vec2 c = cells( r * 160.0 );
    float dots = 1.0 - smoothstep( 0.18, 0.42, c.x );
    float cover = clamp( vMaskB.x, 0.0, 1.0 );
    // an even bluish-grey shadow over the whole zone (hair cut at the skin
    // shows through it), then darker follicle dots — on any skin tone
    // (white / grey hair adds no colour of its own — only the shade it casts;
    // painting its swatch onto the skin reads as a chalky mat)
    float hairDark = 1.0 - smoothstep( 0.05, 0.3, dot( uStubbleColor, vec3( 0.2126, 0.7152, 0.0722 ) ) );
    vec3 shade = mix( skin * vec3( 0.62, 0.64, 0.72 ), uStubbleColor * 0.5, 0.3 * hairDark );
    skin = mix( skin, shade, cover * 0.85 );
    skin = mix( skin, min( uStubbleColor * 0.6, skin * 0.55 ), dots * cover * 0.55 );
    // under a full beard the skin sits in the hair's shade: a dense wash, so
    // strands read as a beard instead of needles on bare skin
    // (a white beard: a soft grey haze of hair between the strands, not chalk)
    vec3 wash = mix( mix( skin * 0.62, uStubbleColor * 0.42, 0.45 ), uStubbleColor * 0.8 + skin * 0.12, hairDark );
    skin = mix( skin, wash, smoothstep( 0.2, 0.8, cover ) * uBeardShade * 0.75 );
  }
  if ( vMaskB.y > 0.001 ) {
    // under hair the scalp reads as a soft, even wash of the (shaded) hair
    // colour; the follicle dots only show faintly, so partings look clean
    // (streaked along the hair's fall, so gaps between strands read as more
    // hair rather than skin or stubble)
    // (the wash is the hair colour IN SHADOW — the scalp sits under the hair's
    // inner layers — so any gap reads as deeper hair, never as a bald patch)
    float streak = vnoise( vec3( r.x * 90.0, r.y * 6.0, r.z * 90.0 ) );
    float cover = clamp( vMaskB.y, 0.0, 1.0 );
    vec3 under = uScalpColor * ( 0.32 + 0.2 * streak );
    // (under white / grey / blonde hair: skin in shade, half washed with the
    // hair's colour — between hair cards a bare skin tone opens partings into
    // centimetre-wide stripes of scalp)
    under = mix( under, mix( skin * ( 0.55 + 0.15 * streak ), uScalpColor * ( 0.5 + 0.15 * streak ), 0.55 ), smoothstep( 0.1, 0.35, dot( uScalpColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
    // (HAIR agent: under dark hair the wash is opaque — the 5% of skin left
    // in it lit a black-haired parting as a brown strip, ~10× the hair)
    skin = mix( skin, under, smoothstep( 0.0, 0.4, cover ) * mix( 1.0, 0.95, smoothstep( 0.1, 0.35, dot( uScalpColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ) ) );
  }
  // painted brow underlay: a soft-edged powder fill under the strands
  // (a real brow is a dense soft mass — the strands alone read as scratches),
  // darker than the brow swatch (packed hairs trap light) and darker than the
  // skin on any tone
  vec3 browFill = mix( uBrowColor * 0.75, skin * 0.42, 0.3 );
  // (white / grey brows: shade only, never a pale smudge)
  browFill = mix( browFill, skin * 0.72, smoothstep( 0.1, 0.35, dot( uBrowColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
  skin = mix( skin, browFill, smoothstep( 0.05, 0.8, browPaintAt( vRef ) ) * min( 1.0, uBrowPaint * 1.6 ) );
  // makeup
  skin = mix( skin, uLipColor, vMaskB.z * uLips );
  float lid = vMaskA.y * smoothstep( 0.0, 1.0, vMaskA.y );
  skin = mix( skin, uShadowColor, lid * uShadow * 0.85 );
  skin = mix( skin, vec3( 0.02 ), pow( vMaskA.y, 4.0 ) * uLiner * 0.9 + pow( vMaskA.z, 5.0 ) * uLiner * 0.5 );
  skin = mix( skin, uBlushColor, smoothstep( 0.2, 1.0, vMaskA.x ) * uBlush * 0.5 );
  diffuseColor.rgb = skin;
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
// regional roughness: oily T-zone, matte cheeks, smooth lips, wet margins,
// a duller stubble shadow
roughnessFactor = roughnessFactor - skinOil * 0.06 + vMaskA.x * ( 1.0 - skinOil ) * 0.04 - vMaskB.z * ( 0.05 + smoothstep( 0.15, 0.9, uGloss ) * 0.32 ) + vMaskB.x * 0.08 + vMaskB.y * 0.45; // HAIR agent: scalp under hair is matte
// highlighter: smoother (brighter, tighter) skin on the high points; weathered skin is drier
roughnessFactor += uTypeFx.y * 0.05 - skinGlow * 0.3;
// deep tones: satin, not wet — the same specular reads far stronger against a
// dark diffuse (an oily forehead / nose / cheeks)
float skinDeep = 1.0 - smoothstep( 0.05, 0.25, dot( uTone, vec3( 0.2126, 0.7152, 0.0722 ) ) );
roughnessFactor += skinDeep * ( 0.1 + 0.06 * skinOil );
roughnessFactor = clamp( mix( roughnessFactor, 0.2, skinWet * 0.6 ), 0.1, 1.0 );`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
{
  skinMacroN = normal;
  // surface curvature (1/m) from screen derivatives of the smooth normal →
  // the LUT row; the SSS slider scales the scattering distance
  vec3 dnx = dFdx( normal );
  vec3 dny = dFdy( normal );
  vec3 dpx = dFdx( vViewPosition );
  vec3 dpy = dFdy( vViewPosition );
  float curv = sqrt( ( dot( dnx, dnx ) + dot( dny, dny ) ) / max( dot( dpx, dpx ) + dot( dpy, dpy ), 1e-14 ) );
  curv *= 0.001 * mix( 0.4, 1.8, uSss ) * ( 1.0 + 0.4 * uBaseFx.y );
  // (the alar creases and nostril rims are folds, not a small convex ball:
  // their screen-space curvature overstated the scattering into an orange
  // glow — the nose keeps a softer row)
  curv *= 1.0 - 0.45 * skinNose;
  skinCurv = sqrt( clamp( curv / ${LUT_MAX_CURVATURE.toFixed(3)}, 0.0, 1.0 ) );
  // micro-relief: pores + furrows (fewer on lips, deeper on nose and cheeks,
  // finer on the lids), plus lip lines and age lines
  float pd = ( 0.25 + 1.1 * uDetail ) * ( 0.75 + 0.45 * vMaskA.x + 0.3 * skinOil ) * ( 1.0 - 0.75 * smoothstep( 0.1, 0.6, vMaskB.z ) ) * ( 1.0 - 0.45 * max( vMaskA.y, vMaskA.z ) );
  // the beauty filter fills pores in; weathering opens them
  pd *= ( 1.0 - 0.6 * uLook.x ) * ( 1.0 + 0.3 * uTypeFx.y ) * ( 1.0 - 0.45 * uBaseFx.x );
  vec2 dh = poreSlope( vRef ) * pd;
  float h = skinHeight( vRef );
  dh += vec2( dFdx( h ), dFdy( h ) );
  normal = bumpFromSlope( -vViewPosition, normal, dh, faceDirection );
  skinNb = normal;
  skinNg = normalize( mix( skinMacroN, normal, 0.55 ) );
  skinNr = normalize( mix( skinMacroN, normal, 0.15 ) );
  // specular anti-aliasing: widen the lobe by the normal's screen variance
  vec3 ndx = dFdx( normal );
  vec3 ndy = dFdy( normal );
  float kernel = min( 0.5 * ( dot( ndx, ndx ) + dot( ndy, ndy ) ), 0.18 );
  roughnessFactor = sqrt( clamp( roughnessFactor * roughnessFactor + kernel, 0.0, 1.0 ) );
}`
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        // the oil lobe rides the same pores
        `#include <clearcoat_normal_fragment_maps>
#ifdef USE_CLEARCOAT
  clearcoatNormal = normal;
#endif`
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `#include <lights_physical_fragment>
// pores + furrows hold a little shade and occlude the speculars — but in the
// beard zone and on the lips a field of dark pore dots IS stubble, so there
// the pores show in the speculars (relief) and barely in the colour
float poreCalm = clamp( beardZone( vRef ) + smoothstep( 0.1, 0.5, vMaskB.z ), 0.0, 1.0 );
material.diffuseColor *= mix( 1.0, skinCavity, 0.3 * ( 1.0 - 0.8 * poreCalm ) );
material.specularColor *= mix( 1.0, skinCavity, 0.8 );
material.specularColor *= 1.0 - 0.3 * skinDeep;
material.specularColor *= 1.0 - 0.85 * vMaskB.y; // HAIR agent: the scalp under hair has no skin gloss
#ifdef USE_CLEARCOAT
  // the second, sharper "oil" lobe: T-zone, glossed lips, wet margins
  material.clearcoat = clamp( material.clearcoat * ( 0.5 + 0.6 * skinOil ) + vMaskB.z * smoothstep( 0.2, 0.9, uGloss ) * 0.85 + skinWet * 0.25, 0.0, 1.0 ) * mix( 0.6, 1.0, skinCavity );
  material.clearcoatRoughness = mix( mix( material.clearcoatRoughness, 0.08, vMaskB.z * smoothstep( 0.2, 0.9, uGloss ) ), 0.12, skinWet );
  // the "glass skin" glow: a soft, broad dewy lobe on the high points
  material.clearcoat = clamp( material.clearcoat + skinGlow * 0.55 * ( 1.0 - vMaskB.z ), 0.0, 1.0 );
  material.clearcoatRoughness = mix( material.clearcoatRoughness, 0.22, clamp( skinGlow * 1.4, 0.0, 1.0 ) * ( 1.0 - vMaskB.z ) );
  material.clearcoat *= 1.0 - vMaskB.y; // HAIR agent
  material.clearcoat *= 1.0 - 0.6 * skinDeep * ( 1.0 - vMaskB.z ); // deep tones: no oily film (lips keep their gloss)
#endif
#ifdef USE_SHEEN
  // vellus "peach fuzz": a pale grazing sheen on the face, fainter with age
  material.sheenColor = mix( diffuseColor.rgb, vec3( 1.0 ), 0.6 ) * skinFuzz * mix( 0.05, 0.2, uYouth );
#endif`
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
// ambient light scatters through skin too: it comes back a little warmer
// (red survives the trip), and pores hide some of the room's reflection
// (a little more for the beauty bases: shade on light skin stays rosy, never grey)
reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), mix( vec3( 1.1, 0.96, 0.92 ), vec3( 1.15, 0.95, 0.88 ), uBaseFx.y ), uSss );
// …and the lower face's shade side most of all: a cool grey shade there (the
// room light under the jaw / beside the mouth) reads as a shaved beard
reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), vec3( 1.07, 0.98, 0.94 ), beardZone( vRef ) * uSss );
reflectedLight.indirectSpecular *= mix( 1.0, skinCavity, 0.6 ) * ( 1.0 - 0.3 * skinDeep );
// the highlighter catches the room too: a luminous sheen from any angle
reflectedLight.indirectSpecular *= 1.0 + skinGlow * 1.6;`
      )
      .replace(
        '#include <lights_fragment_begin>',
        // keep each directional light's shadow apart (skinShadow) so the
        // diffuse penumbra can bleed red while speculars use it plainly
        THREE.ShaderChunk.lights_fragment_begin
          .replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            'getDirectionalLightInfo( directionalLight, directLight ); skinShadow = 1.0;'
          )
          .replace(
            'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
            'skinShadow = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]'
          )
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
if ( uHighlight > 0.0 ) {
  float d = distance( vRef, uHighlightCenter ) / uHighlightRadius;
  float ring = smoothstep( 1.0, 0.7, d ) * ( 0.35 + 0.65 * smoothstep( 0.55, 0.95, d ) );
  totalEmissiveRadiance += vec3( 0.25, 0.45, 1.0 ) * ring * uHighlight * 0.18;
}`
      )
  }
  // Every instance shares one program
  mat.customProgramCacheKey = () => 'human3d-skin-v6'

  // ── Photo albedo: only the chosen base's photos load (its female photo, and
  // its male one once a look is male enough to show it); the aged pair only
  // once a look actually ages. A base switch keeps showing the old photos
  // until the new ones are in, then frees the ones no base needs any more.
  const cache = new Map<SkinPhotoId, THREE.Texture>()
  const loading = new Set<SkinPhotoId>()
  let wantBase: SkinBaseDef = resolveSkinBase('classic')
  let shownBase: SkinBaseDef | null = null
  let gender = 0.5
  let wantOld = 0
  let disposed = false
  const needs = (b: SkinBaseDef): SkinPhotoId[] => {
    const ids: SkinPhotoId[] = [b.female]
    if (b.male && malePhotoWeight(b, gender) > 0) ids.push(b.male)
    return ids
  }
  const syncMix = () => {
    const m = uniforms.uSkinMix.value
    if (needs(wantBase).every((id) => cache.has(id))) {
      const f = cache.get(wantBase.female) as THREE.Texture
      const male = wantBase.male ? cache.get(wantBase.male) : undefined
      const mid = male && wantBase.male ? wantBase.male : wantBase.female
      uniforms.uSkinYF.value = f
      uniforms.uMeanYF.value.fromArray(SKIN_PHOTOS[wantBase.female].mean)
      uniforms.uSkinYM.value = male || f
      uniforms.uMeanYM.value.fromArray(SKIN_PHOTOS[mid].mean)
      shownBase = wantBase
      // free the photos of other bases
      const keep = new Set<SkinPhotoId>(['old-f', 'old-m', wantBase.female])
      if (wantBase.male) keep.add(wantBase.male)
      for (const [id, tex] of cache) {
        if (keep.has(id)) continue
        tex.dispose()
        cache.delete(id)
      }
    }
    const b = shownBase
    m.z = b ? 1 : 0
    // (a male photo still loading shows as none)
    m.x = b && b.male && cache.has(b.male) ? malePhotoWeight(b, gender) : 0
    m.y = cache.has('old-f') && cache.has('old-m') ? wantOld : 0
    uniforms.uBaseFx.value.set(b ? b.clean : 0, b ? b.beauty : 0, b ? b.chroma : 1, gender)
  }
  const load = (id: SkinPhotoId) => {
    if (cache.has(id) || loading.has(id) || typeof document === 'undefined') return
    loading.add(id)
    new THREE.TextureLoader().load(SKIN_PHOTOS[id].url, (tex) => {
      loading.delete(id)
      if (disposed) return tex.dispose()
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      cache.set(id, tex)
      syncMix()
    })
  }

  function setParams(p: SkinParams) {
    gender = Number.isFinite(p.male) ? Math.max(0, Math.min(1, p.male)) : 0.5
    wantBase = resolveSkinBase(!p.base || p.base === 'auto' ? 'classic' : p.base)
    uniforms.uSkinMix.value.w = p.shavedScalp
    wantOld = Math.max(0, Math.min(1, p.oldness))
    for (const id of needs(wantBase)) load(id)
    if (wantOld > 0) {
      load('old-f')
      load('old-m')
    }
    syncMix()
    const c = new THREE.Color(p.tone)
    const t = tameSkinTone([c.r, c.g, c.b])
    uniforms.uTone.value.setRGB(t[0], t[1], t[2])
    uniforms.uFlush.value = p.flush
    uniforms.uFreckles.value = p.freckles
    uniforms.uMoles.value = p.moles
    uniforms.uCircles.value = p.circles
    uniforms.uDetail.value = p.detail
    uniforms.uSss.value = p.sss
    uniforms.uWrinkles.value = p.wrinkles
    uniforms.uAge.value = p.age
    uniforms.uLipColor.value.set(p.lipColor)
    uniforms.uLips.value = p.lips
    uniforms.uGloss.value = p.gloss
    uniforms.uShadowColor.value.set(p.shadowColor)
    uniforms.uShadow.value = p.shadow
    uniforms.uLiner.value = p.liner
    uniforms.uBlushColor.value.set(p.blushColor)
    uniforms.uBlush.value = p.blush
    uniforms.uStubbleColor.value.set(p.stubbleColor)
    uniforms.uBeardShade.value = p.beardShade
    uniforms.uScalpColor.value.set(p.scalpColor)
    uniforms.uBrowColor.value.set(p.browColor)
    uniforms.uBrowPaint.value = p.browPaint
    const bs = p.browStyle
      ? browPaintUniforms(p.browStyle, p.browThickness ?? 0.5, p.browArch ?? 0.4, p.male)
      : null
    if (bs) {
      uniforms.uBrowA.value.fromArray(bs.a)
      uniforms.uBrowB.value.fromArray(bs.b)
    } else uniforms.uBrowA.value.y = p.browStyle === undefined ? 0.033 : 0
    // skin is NOT plastic: one soft broad lobe, plus a faint, sharper "oil"
    // lobe (the shader strengthens it on the T-zone, lips and lid margins);
    // matte (powdered) … dewy
    // (a beauty base is a little dewier: soft broad highlights on the high
    // points are what make retouched skin read luminous instead of waxy)
    const bty = resolveSkinBase(p.base || 'classic').beauty
    mat.clearcoat = 0.02 + p.sheen * 0.2
    mat.clearcoatRoughness = 0.46 - p.sheen * 0.14
    mat.roughness = 0.63 - p.sheen * 0.22 - bty * 0.04
    // skin type + tweaks
    const n01 = (v: number | undefined, d: number) =>
      Number.isFinite(v) ? Math.max(0, Math.min(1, v as number)) : d
    const look = skinTypeLook(p.type)
    uniforms.uLook.value.set(
      n01(p.smooth, 0.25),
      n01(p.evenness, 0.45),
      n01(p.glow, 0.15),
      n01(p.redness, 0.3)
    )
    uniforms.uTypeFx.value.set(look.tan, look.weather)
    const ut = undertoneTint(n01(p.undertone, 0.5))
    uniforms.uUndertone.value.set(ut[0], ut[1], ut[2])
    uniforms.uPoreScale.value = (100 / pores.tileMm) * poreScaleFor(n01(p.poreSize, 0.5))
    // vellus fuzz is a young face's thing
    const years = p.years ?? 30
    uniforms.uYouth.value = Math.max(0, Math.min(1, (62 - years) / 44))
  }

  /** Eye centres + radii and the lid aperture curves, in reference space. */
  function setEyeFrame(
    l: THREE.Vector4,
    r: THREE.Vector4,
    upper: ArrayLike<number>,
    lower: ArrayLike<number>
  ) {
    uniforms.uEyeL.value.copy(l)
    uniforms.uEyeR.value.copy(r)
    uniforms.uLidUp.value.set(upper[0], upper[1], upper[2])
    uniforms.uLidLo.value.set(lower[0], lower[1], lower[2])
  }

  function dispose() {
    mat.dispose()
    blank.dispose()
    uniforms.uSkinLut.value.dispose()
    uniforms.uPores.value.dispose()
    disposed = true
    for (const t of cache.values()) t.dispose()
    cache.clear()
  }

  return { material: mat, uniforms, setParams, setEyeFrame, dispose }
}

export type SkinMaterial = ReturnType<typeof createSkinMaterial>
