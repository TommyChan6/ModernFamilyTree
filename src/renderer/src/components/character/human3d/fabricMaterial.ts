// Fabric shader for the procedural garments and shoes: a MeshPhysicalMaterial
// extended in place (keeps lights, shadows, environment, tone mapping).
//
// Shading follows how games light cloth (Filament / UE "Cloth" model, the
// Uncharted 4 and Last of Us fabric shaders):
//   - a Charlie "fuzz" sheen whose colour is ≈ sqrt(albedo) (Filament), so
//     even black cotton shows its form as a soft grey rim at grazing angles
//   - a weak, fibre-scattered GGX specular (most of a cloth's specular is
//     scattered by loose fibres; F90 is cut so cotton gets no plastic rim);
//     silk and satin instead get an ANISOTROPIC lobe stretched round the body
//     (threads hang vertically → broad, soft sheen bands down every fold)
//     tinted by the fibre colour
//   - wrapped diffuse past the terminator (light carried through the fibres)
//   - velvet pile: dimmer face-on, bright toward the silhouette
//   - a procedural weave "detail normal map" per fabric in garment space
//     (stockinette V's, 3/1 twill, slubby plain weave, pebble grain…) that
//     fades into roughness + colour once it is sub-pixel (no moiré)
//   - colour variation at three scales: dye mottle (cm), yarn heather /
//     denim slub streaks (mm) and per-stitch shade, plus a plausible albedo
//     range (≈ 3 % black … 80 % white) so dark cloth keeps detail and white
//     cloth keeps its folds
//
// Geometry carries these attributes (see wardrobe.ts / shoeMesh.ts):
//   aRef   vec3  stable pattern coords (the unmorphed base mesh, dm) — prints,
//                weaves and pocket placements stay put through morphs + poses
//   aCloth vec4  x = distance to the garment edge (dm)
//                y = signed distance to the nearest seam (dm)
//                z = stitch coordinate along that edge / seam (dm)
//                w = slack (how far the cloth stands off the body, 0..1)
//                    — for shoe soles: position on the sole profile
//   aFold  vec4  x = ring coordinate along the limb (dm), y = ring-fold mask,
//                z = coordinate round the body (dm), w = wear (denim fades)
//                (x/z double as the garment's weave coordinates)
//   aKind  vec2|vec4  x = edge kind (hem, neck, collar, cuff, waist, plain),
//                y = seam kind (plain, felled, topstitch, panel),
//                z = optional signed geometric fold height (dm; − = valley)
//                — an itemSize-2 buffer reads z = 0 (no fold cavity)
// From these the shader draws: hem bands (turned hems with twin-needle
// stitching, rib collars and cuffs, waistbands with belt loops), seams
// (pressed groove + stitch rows, flat-felled double rows in contrast thread),
// fine compression wrinkles and hanging folds continuing the geometric ones,
// fold cavities, denim wear (faded thighs, knees and seat, abraded seams),
// shirt buttons, shoe sole foxing + tread, and a darker lining on the inside.

import * as THREE from 'three'

export const FABRICS = [
  'cotton',
  'jersey',
  'poplin',
  'denim',
  'wool',
  'knit',
  'silk',
  'leather',
  'metal',
  'canvas',
  'rubber',
  'satin',
  'velvet',
  'linen'
] as const
export type Fabric = (typeof FABRICS)[number]

export const PATTERNS = [
  'solid',
  'stripes',
  'pinstripe',
  'plaid',
  'dots',
  'gradient',
  'camo'
] as const

export interface FabricLook {
  color: string
  color2: string
  pattern: string
  fabric: Fabric
  /** Shirt buttons down the placket in this colour. */
  buttons?: string
  /** Jeans details: contrast thread, rivets, whiskers, fades. */
  jeans?: boolean
  /** Shoe upper (panel stitching, lining). */
  shoe?: boolean
}

/** Weave ids (uWeave) — the shader's switch. */
export const WEAVE = {
  jersey: 1,
  twill: 2,
  knit: 3,
  smooth: 4,
  pebble: 5,
  plates: 6,
  poplin: 7,
  woolTwill: 8,
  canvas: 9,
  sole: 10,
  linen: 11,
  pile: 12
} as const

export interface FabricParams {
  /** GGX roughness (along the threads for anisotropic fabrics). */
  rough: number
  /** Specular strength (× F0 0.04): fibres scatter most of a cloth's specular away. */
  spec: number
  /** Grazing (F90) reflectance: < 1 keeps cotton from growing a plastic rim. */
  f90: number
  /** 0 = white highlight, 1 = highlight in the fibre colour (silk, satin). */
  specTint: number
  /** Charlie fuzz sheen strength (its colour is ≈ sqrt(albedo)) + roughness. */
  sheen: number
  sheenRough: number
  /** Diffuse wrap past the terminator (light carried through the fibres). */
  wrap: number
  /** Velvet pile: dimmer face-on, bright toward the silhouette. */
  velvet: number
  metal: number
  clear: number
  clearRough: number
  /** Anisotropic stretch 0..1 (silk/satin: round the body; metal: brushed). */
  aniso: number
  /** The anisotropic tangent runs vertically (brushed plates) instead of round. */
  anisoUp?: boolean
  weave: number
  /** Weave repeats per dm (stitches / threads). */
  scale: number
  /** Weave relief amplitude (m). */
  relief: number
  /** Roughness the weave adds once it is sub-pixel (its relief averages into the lobe). */
  weaveRough: number
  /** Yarn-scale colour variation (heather, slubs, per-stitch shade). */
  heather: number
  /** Centimetre-scale dye mottle. */
  mottle: number
  /** Fine wrinkle relief scale. */
  folds: number
  /** Small sharp creases (wovens: poplin, linen, cotton; 0 = knits). */
  crumple: number
  /**
   * Environment (softbox) reflection strength: < 1 keeps a silk's broad,
   * soft sheen from turning into mirror-like sheets of the studio panels.
   */
  envSpec: number
  /**
   * How much a DARK dye tames the highlight (0..1): on black silk the
   * highlight/diffuse contrast is what reads as vinyl or leather.
   */
  darkSoften: number
  /** Thread: 0 = tone-on-tone, 1 = contrast gold. */
  thread: number
}

const P = (p: Partial<FabricParams> & Pick<FabricParams, 'weave' | 'scale'>): FabricParams => ({
  rough: 0.85,
  spec: 0.5,
  f90: 0.5,
  specTint: 0,
  sheen: 0.5,
  sheenRough: 0.5,
  wrap: 0.2,
  velvet: 0,
  metal: 0,
  clear: 0,
  clearRough: 0.35,
  aniso: 0,
  relief: 0.0001,
  weaveRough: 0.06,
  heather: 0.05,
  mottle: 0.03,
  folds: 1,
  crumple: 0.3,
  envSpec: 1,
  darkSoften: 0,
  thread: 0,
  ...p
})

export const FABRIC_PARAMS: Record<Fabric, FabricParams> = {
  // combed cotton jersey (tees): matte, soft fuzz, faint heather
  cotton: P({
    crumple: 0.35,
    rough: 0.82,
    spec: 0.45,
    sheen: 0.6,
    sheenRough: 0.5,
    wrap: 0.25,
    weave: WEAVE.jersey,
    scale: 105,
    relief: 0.00012,
    heather: 0.05
  }),
  // performance / viscose jersey (leggings, fitted tops): a touch smoother
  jersey: P({
    crumple: 0.15,
    rough: 0.7,
    spec: 0.55,
    sheen: 0.5,
    sheenRough: 0.42,
    wrap: 0.25,
    weave: WEAVE.jersey,
    scale: 130,
    relief: 0.0001,
    heather: 0.03
  }),
  // shirting poplin: crisp, smooth, a faint sheen on the folds
  poplin: P({
    crumple: 1.0,
    rough: 0.55,
    spec: 0.8,
    f90: 0.6,
    sheen: 0.35,
    sheenRough: 0.4,
    wrap: 0.15,
    weave: WEAVE.poplin,
    scale: 380,
    relief: 0.00003,
    weaveRough: 0.08,
    heather: 0.015,
    mottle: 0.015
  }),
  // ring-spun denim: indigo warp over a pale weft, slub streaks, fades
  denim: P({
    crumple: 0.5,
    rough: 0.88,
    spec: 0.4,
    sheen: 0.35,
    sheenRough: 0.6,
    wrap: 0.15,
    weave: WEAVE.twill,
    scale: 210,
    relief: 0.00014,
    heather: 0.12,
    mottle: 0.05,
    thread: 1
  }),
  // worsted suiting / flannel: soft fuzzy sheen, heathered fibres
  wool: P({
    crumple: 0.15,
    rough: 0.86,
    spec: 0.35,
    f90: 0.4,
    sheen: 0.75,
    sheenRough: 0.45,
    wrap: 0.3,
    weave: WEAVE.woolTwill,
    scale: 240,
    relief: 0.00005,
    heather: 0.07,
    mottle: 0.025
  }),
  // chunky stockinette (sweaters, cardigans): visible V stitches, lots of fuzz
  knit: P({
    crumple: 0,
    rough: 0.95,
    spec: 0.25,
    f90: 0.3,
    sheen: 0.95,
    sheenRough: 0.4,
    wrap: 0.45,
    weave: WEAVE.knit,
    scale: 17,
    relief: 0.0009,
    weaveRough: 0.0,
    heather: 0.09,
    mottle: 0.03
  }),
  // silk charmeuse / crepe de chine: soft lustre in broad bands, no glare
  silk: P({
    crumple: 0.06,
    // (0.44 broke the key's lobe into mottled "stains" over a skirt's gentle lumps)
    rough: 0.58,
    spec: 1.4,
    f90: 0.7,
    specTint: 0.6,
    sheen: 0.5,
    sheenRough: 0.42,
    wrap: 0.25,
    aniso: 0.55,
    envSpec: 0.65,
    darkSoften: 0.35,
    weave: WEAVE.smooth,
    scale: 650,
    relief: 0.00001,
    weaveRough: 0.04,
    heather: 0.01,
    mottle: 0.015
  }),
  // duchess satin: higher gloss, still stretched along the weave
  satin: P({
    crumple: 0.04,
    rough: 0.27,
    spec: 2.4,
    envSpec: 0.9,
    darkSoften: 0.2,
    f90: 1,
    specTint: 0.6,
    sheen: 0.2,
    sheenRough: 0.3,
    wrap: 0.2,
    aniso: 0.8,
    weave: WEAVE.smooth,
    scale: 800,
    relief: 0.000008,
    weaveRough: 0.03,
    heather: 0.008,
    mottle: 0.01
  }),
  // velvet: deep face-on, a bright pile sheen toward the silhouette
  velvet: P({
    crumple: 0,
    rough: 0.9,
    spec: 0.15,
    f90: 0.2,
    sheen: 1.15,
    sheenRough: 0.32,
    wrap: 0.35,
    velvet: 1,
    weave: WEAVE.pile,
    scale: 320,
    relief: 0.00002,
    heather: 0.02,
    mottle: 0.06
  }),
  // linen: slubby plain weave, matte, crisp
  linen: P({
    crumple: 1.2,
    rough: 0.9,
    spec: 0.35,
    f90: 0.4,
    sheen: 0.4,
    sheenRough: 0.55,
    wrap: 0.2,
    weave: WEAVE.linen,
    scale: 135,
    relief: 0.00016,
    heather: 0.1,
    mottle: 0.05
  }),
  leather: P({
    crumple: 0.12,
    rough: 0.5,
    spec: 0.9,
    f90: 1,
    sheen: 0.06,
    sheenRough: 0.5,
    wrap: 0.05,
    clear: 0.25,
    clearRough: 0.45,
    weave: WEAVE.pebble,
    scale: 60,
    relief: 0.00012,
    weaveRough: 0.08,
    heather: 0.04,
    mottle: 0.05,
    folds: 0.4
  }),
  metal: P({
    crumple: 0,
    rough: 0.32,
    spec: 1,
    f90: 1,
    sheen: 0,
    wrap: 0,
    metal: 0.95,
    clear: 0.15,
    aniso: 0.35,
    anisoUp: true,
    weave: WEAVE.plates,
    scale: 1.6,
    relief: 0.0006,
    weaveRough: 0,
    heather: 0,
    mottle: 0.04,
    folds: 0
  }),
  // heavy cotton canvas / drill: firm plain weave
  canvas: P({
    crumple: 0.6,
    rough: 0.9,
    spec: 0.35,
    f90: 0.4,
    sheen: 0.35,
    sheenRough: 0.55,
    wrap: 0.15,
    weave: WEAVE.canvas,
    scale: 120,
    relief: 0.00012,
    heather: 0.06,
    mottle: 0.04
  }),
  rubber: P({
    crumple: 0,
    rough: 0.62,
    spec: 0.6,
    f90: 0.8,
    sheen: 0.12,
    wrap: 0.05,
    clear: 0.05,
    weave: WEAVE.sole,
    scale: 40,
    relief: 0,
    weaveRough: 0,
    heather: 0,
    mottle: 0.02,
    folds: 0
  })
}

/**
 * The shadow-map depth material for garment meshes (Object3D.customDepthMaterial):
 * the stock RGBA-packed depth, pushed a little away from the light by a
 * polygon offset (slope-scaled + constant), so a double-sided shell doesn't
 * shadow itself in triangle acne while its hems still cast on the body cm
 * behind. Skinning is picked up per object, like the stock depth material.
 */
export const FABRIC_DEPTH = new THREE.MeshDepthMaterial({
  depthPacking: THREE.RGBADepthPacking,
  polygonOffset: true,
  polygonOffsetFactor: 2,
  polygonOffsetUnits: 4
})

export function createFabricMaterial() {
  const uniforms = {
    uColor2: { value: new THREE.Color('#e8e2d6') },
    uThread: { value: new THREE.Color('#e8e2d6') },
    uButton: { value: new THREE.Color('#f2efe8') },
    uPattern: { value: 0 },
    uWeave: { value: 1 },
    uWeaveScale: { value: 105 },
    uRelief: { value: 0.0001 },
    uWeaveRough: { value: 0.06 },
    uHeather: { value: 0.05 },
    uMottle: { value: 0.03 },
    uFolds: { value: 1 },
    uCrumple: { value: 0 },
    uJeans: { value: 0 },
    uButtons: { value: 0 },
    uShoe: { value: 0 },
    uRib: { value: 1 },
    uSpec: { value: 0.5 },
    uF90: { value: 0.5 },
    uSpecTint: { value: 0 },
    uFuzz: { value: 0.5 },
    uWrap: { value: 0.2 },
    uVelvet: { value: 0 },
    uMetal: { value: 0 },
    uAnisoUp: { value: 0 },
    uEnvSpec: { value: 1 },
    uDarkSoften: { value: 0 }
  }
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x3d4a5c,
    roughness: 0.85,
    sheen: 0.55,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(1, 1, 1),
    side: THREE.DoubleSide,
    // both faces cast: an open single-layer skirt / sleeve shows its FRONT
    // to the key light, so casting from back faces only (the old acne fix)
    // dropped every hem's shadow but a thin zig-zag from the rolled rim.
    // The acne a double-sided shell would give itself is kept out by the
    // garments' depth material (FABRIC_DEPTH: depth pushed away from the
    // light by a polygon offset) — wardrobe.ts hangs it on every garment.
    shadowSide: THREE.DoubleSide
  })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aRef;
attribute vec4 aCloth;
attribute vec4 aFold;
attribute vec4 aKind;
varying vec3 vRef;
varying vec4 vCloth;
varying vec4 vFold;
varying vec4 vKind;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRef = aRef; vCloth = aCloth; vFold = aFold; vKind = aKind;`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FABRIC_COMMON}`)
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>\n${CLOTH_DIRECT}`
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FABRIC_COLOR}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${FABRIC_NORMAL}`
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>\n${FABRIC_BRDF}`
      )
  }
  mat.customProgramCacheKey = () => 'human3d-fabric-v6'

  function setLook(look: FabricLook) {
    const p = FABRIC_PARAMS[look.fabric] || FABRIC_PARAMS.cotton
    mat.color.set(look.color)
    // armour plate reads as steel tinted by the chosen colour
    if (look.fabric === 'metal') mat.color.lerp(new THREE.Color('#a9adb3'), 0.6)
    uniforms.uColor2.value.set(look.color2)
    uniforms.uPattern.value = Math.max(0, (PATTERNS as readonly string[]).indexOf(look.pattern))
    uniforms.uWeave.value = p.weave
    uniforms.uWeaveScale.value = p.scale
    uniforms.uRelief.value = p.relief
    uniforms.uWeaveRough.value = p.weaveRough
    uniforms.uHeather.value = p.heather
    uniforms.uMottle.value = p.mottle
    uniforms.uFolds.value = p.folds
    uniforms.uCrumple.value = p.crumple
    uniforms.uJeans.value = look.jeans ? 1 : 0
    uniforms.uShoe.value = look.shoe ? 1 : 0
    // rib-knit neck bands and cuffs belong to knits and jersey, not wovens
    uniforms.uRib.value = ['cotton', 'jersey', 'knit'].includes(look.fabric) ? 1 : 0
    uniforms.uButtons.value = look.buttons ? 1 : 0
    if (look.buttons) uniforms.uButton.value.set(look.buttons)
    // thread: contrast gold on denim, else a shade darker than the cloth
    const base = new THREE.Color(look.color)
    if (p.thread) uniforms.uThread.value.set('#c99a52')
    else uniforms.uThread.value.copy(base).multiplyScalar(0.8)
    uniforms.uSpec.value = p.spec
    uniforms.uF90.value = p.f90
    uniforms.uSpecTint.value = p.specTint
    uniforms.uFuzz.value = p.sheen
    uniforms.uWrap.value = p.wrap
    uniforms.uVelvet.value = p.velvet
    uniforms.uMetal.value = p.metal > 0.5 ? 1 : 0
    uniforms.uAnisoUp.value = p.anisoUp ? 1 : 0
    uniforms.uEnvSpec.value = p.envSpec
    uniforms.uDarkSoften.value = p.darkSoften
    mat.roughness = p.rough
    mat.metalness = p.metal
    // the sheen layer's colour is set per pixel (≈ sqrt(albedo)); this only
    // switches the lobe on (and sets its roughness)
    mat.sheen = p.sheen > 0 ? 1 : 0
    mat.sheenRoughness = p.sheenRough
    mat.sheenColor.setRGB(1, 1, 1)
    mat.clearcoat = p.clear
    mat.clearcoatRoughness = p.clearRough
    mat.anisotropy = p.aniso
  }

  return { material: mat, uniforms, setLook }
}

export type FabricMaterial = ReturnType<typeof createFabricMaterial>

// ── GLSL ─────────────────────────────────────────────────────────────────────

/** Declarations + helpers (after three's <common>). */
const FABRIC_COMMON = /* glsl */ `
varying vec3 vRef;
varying vec4 vCloth;
varying vec4 vFold;
varying vec4 vKind;
uniform vec3 uColor2, uThread, uButton;
uniform float uPattern, uWeave, uWeaveScale, uRelief, uWeaveRough, uHeather, uMottle, uFolds, uCrumple;
uniform float uJeans, uButtons, uShoe, uRib;
uniform float uSpec, uF90, uSpecTint, uFuzz, uWrap, uVelvet, uMetal, uAnisoUp, uEnvSpec, uDarkSoften;
float fh( vec3 p ) { p = fract( p * vec3( 443.897, 441.423, 437.195 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
float fh2( vec2 p ) { return fh( vec3( p, 17.31 ) ); }
float fn( vec3 p ) {
  vec3 i = floor( p ); vec3 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( fh( i ), fh( i + vec3( 1, 0, 0 ) ), f.x ), mix( fh( i + vec3( 0, 1, 0 ) ), fh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( fh( i + vec3( 0, 0, 1 ) ), fh( i + vec3( 1, 0, 1 ) ), f.x ), mix( fh( i + vec3( 0, 1, 1 ) ), fh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float fbm( vec3 p ) { return fn( p ) * 0.55 + fn( p * 2.1 ) * 0.3 + fn( p * 4.3 ) * 0.15; }
// anti-aliased line at distance d (dm) of half-width w
// (sub-pixel lines fade instead of sparkling)
float aline( float d, float w ) { float fw = max( fwidth( d ), 1e-5 ); return ( 1.0 - smoothstep( w - fw, w + fw, abs( d ) ) ) * min( 1.0, w / fw ); }
// stitch dashes along a coordinate: dash period (dm)
float dashes( float a, float period ) {
  float fw = fwidth( a ) / period;
  float s = smoothstep( 0.32 - fw, 0.32 + fw, abs( fract( a / period ) - 0.5 ) );
  return mix( 1.0 - s, 0.62, smoothstep( 0.25, 0.6, fw ) );
}
struct Cloth { float eKind; float eD; float sKind; float sD; };
Cloth decode() {
  Cloth c;
  c.eKind = floor( vKind.x + 0.5 ); c.eD = vCloth.x;
  c.sKind = floor( vKind.y + 0.5 ); c.sD = abs( vCloth.y );
  return c;
}
float hemWidth( float k ) { return k < 0.5 ? 0.17 : k < 1.5 ? 0.15 : k < 2.5 ? 0.07 : k < 3.5 ? 0.16 : k < 4.5 ? 0.36 : k < 5.5 ? 0.08 : 0.06; }
bool isWeave( float k ) { return abs( uWeave - k ) < 0.5; }

// Garment coordinates (dm): round the body × down the body / limb, from the
// fold attributes (cylindrical, like a pattern piece); garments that don't
// write them fall back to the reference position.
vec2 clothUV() {
  vec2 uv = vec2( vFold.z, vFold.x );
  if ( abs( uv.x ) + abs( uv.y ) < 1e-5 ) uv = vec2( ( vRef.x + vRef.z ) * 0.71, -vRef.y );
  return uv;
}
// weave level of detail: 1 while a repeat spans ≳ 7 px, 0 once it is ≲ 2 px
float weaveLod( vec2 st ) {
  vec2 fw = fwidth( st );
  return 1.0 - smoothstep( 0.15, 0.45, max( fw.x, fw.y ) );
}
// how faithful the garment coordinates are here: their area per pixel over
// the surface's (reference space). ≈ 1 where they unroll the cloth evenly;
// near 0 where a coordinate stalls (limb ↔ torso blends) or explodes (the
// wrap seam) — a periodic weave there would draw rings and glyphs, so it fades
float uvFaithful( vec2 uv ) {
  vec2 ux = dFdx( uv );
  vec2 uy = dFdy( uv );
  float a = abs( ux.x * uy.y - ux.y * uy.x );
  float b = length( cross( dFdx( vRef ), dFdy( vRef ) ) );
  float k = a / max( b, 1e-12 );
  return smoothstep( 0.25, 0.55, k ) * ( 1.0 - smoothstep( 2.0, 3.2, k ) );
}

// ── Weaves (st = repeat units: x round the body, y down) ───────────────────
// Each returns a relief height 0..1 and writes a yarn shade (≈ 1) to wShade.
float wShade;
// stockinette: columns of V's, each leg a tilted rounded loop. Smooth
// (cosine) profiles that degrade in two steps: the V's fade first (10 → 4 px
// a stitch), the legs then read as vertical wales (rib lines) from 4 to 2 px
// a leg — a knit seen across the room still shows its columns, never moiré.
float knitV( vec2 st ) {
  vec2 fw = fwidth( st );
  float lodV = 1.0 - smoothstep( 0.1, 0.25, max( fw.x, fw.y ) );
  float lodC = 1.0 - smoothstep( 0.25, 0.45, fw.x * 2.0 );
  float u = st.x * 2.0;
  float side = mod( floor( u ), 2.0 ) * 2.0 - 1.0;   // −1 left leg, +1 right leg
  float fu = fract( u );
  float env = sin( fu * 3.1415927 );                 // 0 at the leg's borders
  float fv = fract( st.y ) - 0.5;
  // the top of each leg leans outward: a V pointing down
  float x = fu - 0.5 - side * fv * 0.5;
  float across = cos( clamp( x * 2.0, -1.0, 1.0 ) * 1.5707963 );
  float along = 0.6 + 0.4 * cos( fv * 6.2831853 );
  float v = across * along * env;
  float h = mix( env * 0.8, v, lodV ) * lodC;
  float id = fh2( floor( st ) + vec2( side * 0.25, 0.0 ) );
  wShade = mix( 1.0, mix( 0.84, 1.0, h ) * ( 1.0 + ( id - 0.5 ) * 0.06 * lodV ), lodC );
  return h;
}
// 3/1 right-hand twill (denim): warp floats over three wefts, steps one per row
float twill( vec2 st ) {
  vec2 f = fract( st );
  float t = fract( ( floor( st.x ) - floor( st.y ) ) * 0.25 + f.y * 0.25 );
  float up = smoothstep( 0.0, 0.1, t ) * ( 1.0 - smoothstep( 0.66, 0.76, t ) );
  float warpR = sin( f.x * 3.1415927 );
  float weftR = sin( f.y * 3.1415927 );
  float h = mix( weftR * 0.45, 0.55 + 0.45 * warpR, up );
  wShade = up; // 1 = indigo warp, 0 = pale weft
  return h;
}
// plain weave with optional slubs (thick-thin yarns): canvas, linen, poplin
float plain( vec2 st, float slub ) {
  vec2 f = fract( st );
  vec2 c = floor( st );
  float over = mod( c.x + c.y, 2.0 );
  // yarn thickness varies along each thread (slubs)
  float tw = 1.0 + slub * ( fn( vec3( c.x * 1.0, st.y * 0.09, 3.1 ) ) - 0.5 ) * 1.6;
  float tf = 1.0 + slub * ( fn( vec3( st.x * 0.09, c.y * 1.0, 7.7 ) ) - 0.5 ) * 1.6;
  float warp = sin( f.x * 3.1415927 ) * tw * mix( 0.55, 1.0, sin( f.y * 3.1415927 ) );
  float weft = sin( f.y * 3.1415927 ) * tf * mix( 0.55, 1.0, sin( f.x * 3.1415927 ) );
  float h = mix( weft, warp, over );
  wShade = 1.0 + ( mix( tf, tw, over ) - 1.0 ) * 0.6;
  return h * 0.5;
}
// pebble grain (leather): cells with creases between them
float pebble( vec2 st ) {
  vec2 c = floor( st );
  vec2 f = fract( st );
  float d1 = 8.0;
  float d2 = 8.0;
  for ( int j = -1; j <= 1; j++ )
    for ( int i = -1; i <= 1; i++ ) {
      vec2 g = vec2( float( i ), float( j ) );
      vec2 o = vec2( fh2( c + g ), fh2( c + g + 31.7 ) ) * 0.8 + 0.1;
      float d = length( g + o - f );
      if ( d < d1 ) { d2 = d1; d1 = d; } else if ( d < d2 ) d2 = d;
    }
  float crease = smoothstep( 0.0, 0.22, d2 - d1 );
  wShade = mix( 0.82, 1.0, crease );
  return crease * ( 1.0 - d1 * 0.35 );
}
float weaveHeight( vec2 st ) {
  wShade = 1.0;
  if ( isWeave( 1.0 ) ) return knitV( st * vec2( 1.0, 1.35 ) );    // jersey (fine)
  if ( isWeave( 2.0 ) ) return twill( st );
  if ( isWeave( 3.0 ) ) return knitV( st * vec2( 1.0, 1.4 ) );     // chunky knit
  if ( isWeave( 4.0 ) ) { float n = fn( vec3( st * vec2( 0.4, 0.05 ), 1.0 ) ); wShade = 1.0; return n * 0.3; } // silk / satin
  if ( isWeave( 5.0 ) ) return pebble( st );
  if ( isWeave( 7.0 ) ) return plain( st * vec2( 1.0, 0.55 ), 0.15 ); // poplin: fine crosswise rib
  if ( isWeave( 8.0 ) ) { float t = 0.5 + 0.5 * cos( ( st.x + st.y ) * 1.5707963 ); wShade = 1.0; return t * 0.6 + fn( vec3( st * 0.7, 2.0 ) ) * 0.4; } // 2/2 wool twill
  if ( isWeave( 9.0 ) ) return plain( st, 0.35 );                  // canvas
  if ( isWeave( 11.0 ) ) return plain( st, 1.0 );                  // linen: slubby
  if ( isWeave( 12.0 ) ) { wShade = 1.0; return fn( vec3( st, 4.0 ) ); } // velvet pile
  return 0.5;
}

// globals shared between the colour, normal and BRDF stages
float fbLod;
float fbCavity;
vec2 fbUV;

// relief (metres): weave + fine wrinkles + bands + seams
float fabricHeight( vec3 r ) {
  Cloth cl = decode();
  float h = 0.0;
  if ( isWeave( 6.0 ) ) {
    // armour plates: lames stacked down the body
    vec3 q = r * uWeaveScale;
    h += ( 1.0 - smoothstep( 0.42, 0.48, abs( fract( q.y ) - 0.5 ) ) ) * uRelief;
  } else if ( fbLod > 0.0 && uRelief > 0.0 ) {
    h += weaveHeight( fbUV * uWeaveScale ) * uRelief * fbLod;
  }
  // fine wrinkles continuing the geometric folds
  float ringM = vFold.y;
  // (smooth cosine profiles: a creased profile reads as topographic contour
  // lines on light cloth; each fades out before it would alias)
  float wl1 = 1.0 - smoothstep( 0.15, 0.4, fwidth( vFold.x ) / 0.22 );
  float wl2 = 1.0 - smoothstep( 0.15, 0.4, fwidth( vFold.z ) / 0.4 );
  h += ringM * 0.5 * cos( ( vFold.x / 0.22 + fn( r * 2.5 ) * 0.9 + 0.3 * sin( vFold.z * 4.0 ) ) * 6.2831853 ) * 0.0003 * uFolds * wl1;
  h += vCloth.w * 0.5 * cos( ( vFold.z / 0.4 + fn( r * vec3( 2.0, 0.6, 2.0 ) ) * 1.2 ) * 6.2831853 ) * 0.00015 * uFolds * wl2;
  h += ( fbm( r * vec3( 1.2, 3.0, 1.2 ) ) - 0.5 ) * 0.0005 * uFolds;
  // crumple: the small sharp creases wovens collect (ridged noise, hanging
  // mostly down the body); faded before the crease lines would alias
  if ( uCrumple > 0.0 ) {
    vec3 cq = r * vec3( 3.2, 1.4, 3.2 );
    float cl1 = 1.0 - smoothstep( 0.04, 0.12, length( fwidth( cq ) ) );
    if ( cl1 > 0.0 ) {
      float n1 = 1.0 - abs( fn( cq ) * 2.0 - 1.0 );
      float n2 = 1.0 - abs( fn( cq * 2.3 + 5.0 ) * 2.0 - 1.0 );
      h += ( n1 * n1 * 0.7 + n2 * n2 * 0.3 - 0.35 ) * 0.0015 * uCrumple * cl1;
    }
  }
  // hem bands: the turned-up hem stands proud, a crease where it ends
  float hw = hemWidth( cl.eKind );
  if ( cl.eKind < 4.5 && cl.eKind != 2.0 ) {
    h += ( 1.0 - smoothstep( hw - 0.02, hw + 0.01, cl.eD ) ) * 0.00025;
    h -= aline( cl.eD - hw, 0.008 ) * 0.0003;
    if ( cl.eKind == 1.0 || ( cl.eKind == 3.0 && isWeave( 3.0 ) ) )
      h += ( 1.0 - smoothstep( hw - 0.01, hw, cl.eD ) ) * abs( sin( vCloth.z * 6.2831853 / 0.028 ) ) * 0.00018
         * uRib * ( 1.0 - smoothstep( 0.12, 0.3, fwidth( vCloth.z ) / 0.028 ) ); // ribs (knits only, faded before they alias)
  } else if ( cl.eKind == 4.0 ) {
    h += ( 1.0 - smoothstep( hw - 0.01, hw + 0.01, cl.eD ) ) * 0.0004;
    h -= aline( cl.eD - hw, 0.008 ) * 0.0004;
    // belt loops
    float lp = abs( fract( vCloth.z / 1.05 + 0.27 ) - 0.5 ) * 1.05;
    h += ( 1.0 - smoothstep( 0.04, 0.05, lp ) ) * ( 1.0 - smoothstep( hw + 0.02, hw + 0.05, cl.eD ) ) * 0.0007;
  }
  // seams: pressed groove with puckered stitch rows either side
  if ( cl.sD < 0.12 ) {
    h -= aline( cl.sD, 0.008 ) * 0.0003;
    h += ( 1.0 - smoothstep( 0.0, 0.06, cl.sD ) ) * 0.0001;
  }
  // buttons
  if ( uButtons > 0.5 ) {
    float by = fract( ( r.y - 1.2 ) / 0.82 + 0.5 ) - 0.5;
    float bd = length( vec2( r.x, by * 0.82 ) );
    float front = smoothstep( 0.35, 0.6, r.z );
    h += front * ( 1.0 - smoothstep( 0.04, 0.052, bd ) ) * ( 0.0011 - bd * bd * 0.15 );
  }
  return h;
}
vec3 fabricBump( vec3 surf_pos, vec3 surf_norm, float h, float faceDir ) {
  vec2 dHdxy = vec2( dFdx( h ), dFdy( h ) );
  vec3 vSigmaX = dFdx( surf_pos.xyz );
  vec3 vSigmaY = dFdy( surf_pos.xyz );
  vec3 R1 = cross( vSigmaY, surf_norm );
  vec3 R2 = cross( surf_norm, vSigmaX );
  float fDet = dot( vSigmaX, R1 ) * faceDir;
  vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
  return normalize( abs( fDet ) * surf_norm - vGrad );
}
`

/**
 * Cloth direct lighting: three's physical lobes plus wrapped diffuse — the
 * light fibres carry past the terminator, coloured by the fibre.
 */
const CLOTH_DIRECT = /* glsl */ `
void RE_Direct_Cloth( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  if ( uWrap > 0.0 ) {
    float nl = dot( geometryNormal, directLight.direction );
    float extra = max( saturate( ( nl + uWrap ) / ( 1.0 + uWrap ) ) - saturate( nl ), 0.0 );
    vec3 tint = material.diffuseColor / max( max3( material.diffuseColor ), 1e-3 );
    reflectedLight.directDiffuse += extra * directLight.color * BRDF_Lambert( material.diffuseColor ) * mix( vec3( 1.0 ), tint, 0.5 );
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cloth
// the studio's softboxes reflected by the cloth (uEnvSpec < 1: silk keeps a
// soft sheen instead of mirror-like sheets of the panels)
void RE_IndirectSpecular_Cloth( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_IndirectSpecular_Physical( radiance * uEnvSpec, irradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#undef RE_IndirectSpecular
#define RE_IndirectSpecular RE_IndirectSpecular_Cloth
`

/** Albedo: prints, colour response, weave colour, details, lining, cavities. */
const FABRIC_COLOR = /* glsl */ `
fbUV = clothUV();
fbLod = weaveLod( fbUV * uWeaveScale ) * uvFaithful( fbUV );
fbCavity = 1.0;
{
  Cloth cl = decode();
  vec3 r = vRef;
  vec3 c1 = diffuseColor.rgb;
  vec3 c = c1;
  if ( uPattern > 0.5 && uPattern < 1.5 ) {          // stripes
    c = mix( c1, uColor2, step( 0.5, fract( r.y * 3.2 ) ) );
  } else if ( uPattern < 2.5 && uPattern > 1.5 ) {   // pinstripe
    c = mix( c1, uColor2, aline( ( fract( r.y * 0.0 + ( r.x + r.z ) * 3.0 ) - 0.5 ) / 3.0, 0.004 ) );
  } else if ( uPattern > 2.5 && uPattern < 3.5 ) {   // plaid
    float a = step( 0.62, fract( r.x * 2.4 + r.z * 2.4 ) );
    float b = step( 0.62, fract( r.y * 2.4 ) );
    float t = step( 0.92, fract( r.x * 7.2 + r.z * 7.2 ) ) + step( 0.92, fract( r.y * 7.2 ) );
    c = mix( c1, uColor2, ( a + b ) * 0.35 );
    c = mix( c, vec3( 0.95 ), min( t, 1.0 ) * 0.25 );
  } else if ( uPattern > 3.5 && uPattern < 4.5 ) {   // dots
    vec3 g = fract( r * 5.0 ) - 0.5;
    c = mix( c1, uColor2, 1.0 - smoothstep( 0.17, 0.2, length( g ) ) );
  } else if ( uPattern > 4.5 && uPattern < 5.5 ) {   // gradient (top → bottom)
    c = mix( uColor2, c1, smoothstep( -2.0, 5.0, r.y ) );
  } else if ( uPattern > 5.5 ) {                      // camo
    float n = fbm( r * 1.2 );
    float m = fbm( r * 2.3 + 7.0 );
    c = n < 0.42 ? c1 : n < 0.55 ? uColor2 : mix( c1, uColor2, 0.5 ) * 0.7;
    c = m > 0.62 ? c * 0.55 : c;
  }
  // colour response: dyed cloth sits between ≈ 3 % (black) and ≈ 80 %
  // (white) albedo — a literal #000 / #fff shell has no shading to show its
  // folds. Darks lift along their own hue; whites ease down.
  if ( uMetal < 0.5 ) {
    float mx = max3( c );
    vec3 hue = mx > 1e-4 ? c / mx : vec3( 1.0 );
    c += 0.03 * hue * ( 1.0 - smoothstep( 0.0, 0.09, mx ) );
    c *= 1.0 - 0.1 * smoothstep( 0.55, 0.95, mx );
  }
  vec2 st = fbUV * uWeaveScale;
  // yarn colour at the weave scale (needs the weave visible; else its mean)
  if ( isWeave( 2.0 ) ) {
    // denim: indigo warp ridges, the pale weft peeks between them (the
    // picked colour is their average, which is all that's left from afar)
    if ( fbLod > 0.0 ) {
      weaveHeight( st );
      vec3 warp = c * 0.86;
      vec3 weft = mix( c, vec3( 0.8, 0.82, 0.86 ), 0.4 );
      c += ( mix( weft, warp, wShade ) - mix( weft, warp, 0.75 ) ) * fbLod;
    }
  } else if ( fbLod > 0.0 && ! isWeave( 6.0 ) && ! isWeave( 10.0 ) ) {
    weaveHeight( st );
    c *= mix( 1.0, wShade, fbLod );
  }
  // yarn heather: per-yarn / per-fibre shade, at a scale that reads further
  // away than the weave (fades before it would shimmer)
  {
    vec2 hs = fbUV * vec2( 60.0, 4.0 );          // ≈ 1.5 mm × 2.5 cm streaks
    float hl = 1.0 - smoothstep( 0.25, 0.7, max( fwidth( hs.x ), fwidth( hs.y ) * 15.0 ) );
    float streak = fn( vec3( hs, 5.0 ) ) - 0.5;
    vec2 hs2 = fbUV * vec2( 190.0, 14.0 );       // finer fibres
    float hl2 = 1.0 - smoothstep( 0.25, 0.7, max( fwidth( hs2.x ), fwidth( hs2.y ) * 13.0 ) );
    float streak2 = fn( vec3( hs2, 9.0 ) ) - 0.5;
    float hv = ( streak * hl + streak2 * 0.6 * hl2 ) * uHeather * 2.0;
    // denim slubs are ring-spun indigo: lighter streaks lift toward the core
    if ( isWeave( 2.0 ) ) c *= 1.0 + hv * 1.4;
    else c *= 1.0 + hv;
  }
  // dye mottle (cm scale, always visible)
  c *= 1.0 + ( fbm( r * vec3( 1.6, 0.9, 1.6 ) ) - 0.5 ) * 2.0 * uMottle;
  // denim wear: fades lift the indigo, they don't grey it
  if ( isWeave( 2.0 ) ) {
    float slub = fn( vec3( fbUV * vec2( 45.0, 2.5 ), 2.0 ) );
    float wear = clamp( vFold.w, 0.0, 1.0 ) * ( 0.55 + 0.45 * slub );
    vec3 faded = c * 1.9 + vec3( 0.05, 0.07, 0.12 );
    c = mix( c, faded, wear );
  }
  if ( isWeave( 8.0 ) ) c *= 0.95 + 0.1 * fn( r * 160.0 ) * fbLod;  // wool heather
  // hem bands
  float hw = hemWidth( cl.eKind );
  float thread = 0.0;
  if ( cl.eKind < 4.5 && cl.eKind != 2.0 ) {
    c *= 1.0 - aline( cl.eD - hw, 0.006 ) * 0.3;                // fold shadow line
    c *= 1.0 - aline( cl.eD, 0.012 ) * 0.12;                     // worn edge
    float rows = aline( cl.eD - ( hw - 0.022 ), 0.004 );
    if ( cl.eKind != 5.0 ) rows += aline( cl.eD - ( hw - 0.055 ), 0.004 ) * step( 0.5, cl.eKind + 0.6 );
    thread = max( thread, min( rows, 1.0 ) * dashes( vCloth.z, 0.032 ) );
  } else if ( cl.eKind == 4.0 ) {
    c *= 1.0 - aline( cl.eD - hw, 0.007 ) * 0.35;
    float rows = aline( cl.eD - 0.03, 0.004 ) + aline( cl.eD - ( hw - 0.03 ), 0.004 );
    thread = max( thread, min( rows, 1.0 ) * dashes( vCloth.z, 0.034 ) );
    // waistband button + rivets (front centre)
    float bd = length( vec2( r.x - 0.04, cl.eD - hw * 0.5 ) );
    float front = smoothstep( 0.4, 0.7, r.z );
    if ( uJeans > 0.5 && front * ( 1.0 - smoothstep( 0.065, 0.075, bd ) ) > 0.5 ) c = mix( uThread, vec3( 0.75, 0.62, 0.36 ), 0.6 ) * ( 0.75 + 0.5 * fn( r * 300.0 ) );
  } else if ( cl.eKind == 2.0 || cl.eKind == 6.0 ) {
    float rows = aline( cl.eD - 0.06, 0.004 );
    thread = max( thread, rows * dashes( vCloth.z, 0.03 ) );
  }
  // seams
  if ( cl.sD < 0.15 ) {
    c *= 1.0 - aline( cl.sD, 0.006 ) * 0.22;
    float rows = cl.sKind < 0.5 ? aline( cl.sD - 0.022, 0.0035 )
               : cl.sKind < 1.5 ? aline( vCloth.y - 0.025, 0.004 ) + aline( vCloth.y - 0.065, 0.004 )
               : cl.sKind < 2.5 ? aline( cl.sD - 0.03, 0.004 )
               : aline( cl.sD - 0.035, 0.004 );
    thread = max( thread, min( rows, 1.0 ) * dashes( vCloth.z, 0.03 ) );
    if ( uJeans > 0.5 && cl.sKind < 1.5 ) c = mix( c, c * 1.5 + vec3( 0.02, 0.03, 0.05 ), ( 1.0 - smoothstep( 0.0, 0.06, cl.sD ) ) * 0.35 ); // abraded seam ridge
  }
  if ( uJeans > 0.5 ) c = mix( c, c * 1.6 + vec3( 0.02, 0.03, 0.05 ), ( 1.0 - smoothstep( 0.0, 0.04, cl.eD ) ) * 0.4 ); // hem roping
  c = mix( c, uThread, thread * ( uJeans > 0.5 ? 0.85 : 0.5 ) );
  // buttons + their placket
  if ( uButtons > 0.5 ) {
    float by = fract( ( r.y - 1.2 ) / 0.82 + 0.5 ) - 0.5;
    vec2 bp = vec2( r.x, by * 0.82 );
    float bd = length( bp );
    float front = smoothstep( 0.35, 0.6, r.z );
    float btn = front * ( 1.0 - smoothstep( 0.044, 0.05, bd ) );
    float holes = ( 1.0 - smoothstep( 0.006, 0.009, length( bp - vec2( 0.013, 0.0 ) ) ) ) + ( 1.0 - smoothstep( 0.006, 0.009, length( bp + vec2( 0.013, 0.0 ) ) ) );
    c = mix( c, uButton * ( 0.92 - holes * 0.5 ), btn );
    c *= 1.0 - front * aline( bd - 0.05, 0.004 ) * 0.4;
  }
  // shoe soles: foxing stripe, toe bumper, tread
  if ( isWeave( 10.0 ) ) {
    float prof = vCloth.w;
    float sideWall = smoothstep( 0.12, 0.2, prof ) * ( 1.0 - smoothstep( 0.8, 0.9, prof ) );
    float stripe = aline( r.z - 0.11, 0.025 ) * sideWall;
    c = mix( c, uColor2, stripe * 0.85 );
    c *= 1.0 - aline( fract( r.z / 0.055 ) - 0.5, 0.06 ) * 0.08 * sideWall;
    float tread = step( 0.9, prof );
    c = mix( c, c * ( 0.7 + 0.3 * step( 0.5, fract( r.x * 9.0 + 0.5 * step( 0.5, fract( r.y * 9.0 ) ) ) ) ), tread );
    c = mix( c, vec3( 0.12, 0.11, 0.1 ), ( 1.0 - smoothstep( 0.04, 0.1, prof ) ) ); // insole
  }
  // perforated toe cap (shoe uppers flag it in vCloth.w)
  if ( uShoe > 0.5 && vCloth.w > 0.5 ) {
    vec2 pp = vec2( r.x, r.y ) / 0.065;
    pp.x += 0.5 * step( 0.5, fract( pp.y * 0.5 ) );
    float hole = 1.0 - smoothstep( 0.1, 0.17, length( fract( pp ) - 0.5 ) );
    c *= 1.0 - hole * 0.55 * smoothstep( 0.6, 0.9, vCloth.w );
  }
  // the inside of the cloth: lining / reverse side
  // (a folded shirt collar shows its outer face on both sides of the fold)
  if ( ! gl_FrontFacing && cl.eKind != 6.0 ) c *= uShoe > 0.5 ? 0.25 : 0.62;
  // cavities: the geometric fold valleys (aKind.z, dm) and the compression
  // rings catch less light; a ridge a touch more
  float fold = vKind.z;
  fbCavity = ( 1.0 - 0.28 * smoothstep( 0.0, 0.06, -fold ) ) * ( 1.0 + 0.05 * smoothstep( 0.0, 0.06, fold ) );
  fbCavity *= 0.94 + 0.06 * smoothstep( 0.2, 0.8, fbm( r * vec3( 1.2, 3.0, 1.2 ) ) );
  fbCavity *= 1.0 - vFold.y * 0.06;
  c *= fbCavity;
  diffuseColor.rgb = c;
}
`

/** Weave + wrinkle relief → normal; the anisotropic frame. */
const FABRIC_NORMAL = /* glsl */ `
normal = fabricBump( -vViewPosition, normal, fabricHeight( vRef ), faceDirection );
#ifdef USE_ANISOTROPY
{
  // silk/satin threads hang with the body's vertical: the lobe stretches
  // ROUND the body (broad sheen bands down each fold, not a leather glare);
  // brushed plates stretch the other way
  vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  vec3 around = cross( upV, normal );
  vec3 T = uAnisoUp > 0.5 ? upV - normal * dot( normal, upV ) : around;
  T = normalize( T + vec3( 1e-5 ) );
  tbn = mat3( T, cross( normal, T ), normal );
}
#endif
`

/** Per-pixel cloth BRDF inputs (after three filled `material`). */
const FABRIC_BRDF = /* glsl */ `
{
  vec3 base = diffuseColor.rgb;
  float nv = saturate( dot( normal, normalize( vViewPosition ) ) );
  if ( uMetal < 0.5 ) {
    // fibre-scattered specular; silk / satin highlights take the fibre colour
    vec3 tint = base / max( max3( base ), 1e-3 );
    // a dark dye tames the highlight: that contrast is what reads as vinyl
    float dye = mix( 1.0 - uDarkSoften, 1.0, smoothstep( 0.015, 0.25, dot( base, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
    material.specularColor = vec3( 0.04 * uSpec * dye ) * mix( vec3( 1.0 ), tint, uSpecTint ) * mix( 0.6, 1.0, fbCavity );
    material.specularF90 = uF90 * dye;
  }
  // a sub-pixel weave still roughens the lobe it averages into
  material.roughness = clamp( material.roughness + uWeaveRough * ( 1.0 - fbLod ), 0.0525, 1.0 );
  #ifdef USE_ANISOTROPY
  material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
  #endif
  #ifdef USE_SHEEN
  // fuzz: loose fibres scatter ≈ sqrt(albedo) (Filament's cloth sheen), so
  // black cotton keeps a grey rim and white cotton a soft bright edge
  vec3 fuzz = sqrt( max( base, vec3( 0.0 ) ) );
  material.sheenColor = mix( vec3( dot( fuzz, vec3( 0.3333 ) ) ), fuzz, 0.75 ) * uFuzz * fbCavity;
  #endif
  // velvet pile: face-on you look down the pile into shadow
  material.diffuseColor *= mix( 1.0, 0.45 + 0.9 * pow( 1.0 - nv, 2.0 ), uVelvet );
}
`
