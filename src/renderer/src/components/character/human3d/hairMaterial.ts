// Strand material for hair, brows, lashes and beards — instanced ribbons.
//
// Memory layout (a long hairstyle is ~16k clumps × 28 points): the strand
// POINTS live once in a float texture (xyz + "outerness"); the geometry is a
// single ribbon template (point index + side per vertex) drawn once per
// strand instance; per-strand data (width, randoms, lid/eye, root skin
// weights) are instance attributes. Tangents come from neighbouring points in
// the shader. ~10× smaller than expanding every ribbon on the CPU — never
// expand ribbons on the CPU.
//
// Scalp hair and beards are CLUMPS: one ribbon a few millimetres wide carries
// a procedural row of hairs across its width (each with its own thickness,
// brightness and length, so clump tips feather out), tapering as the hairs
// converge toward the tip. Brows, lashes and stubble are single hairs.
// Ribbons face the camera, biased toward lying on the hair mass so strands
// seen end-on keep their width; below a pixel they stay one pixel wide and
// fade by their true coverage instead.
//
// Transparency is two-part: the crisp hair pattern goes through
// alpha-to-coverage (anti-aliased hair edges under MSAA), the fractional
// DENSITY (sub-pixel strands, far-away clumps, feathered tips) through a
// per-strand stochastic discard — A2C reuses one sample mask per alpha
// value, so stacked half-covered layers would never build up, while
// decorrelated discards accumulate like real layers of hair. Without MSAA
// (the 'fast' quality) the pattern is dithered too.
//
// Shading is Marschner-style: longitudinal Gaussian lobes around the half
// angle — R (a white, tight highlight shifted toward the root), TRT (a
// broader, hair-coloured one shifted toward the tip, with glints) and TT
// (light through the hair when it is behind) — on a Kajiya diffuse wrapped
// around the hair MASS, with strong fake volumetric self-shadowing (roots and
// inner layers darker) and per-hair colour variation. The shadow pass casts
// translucent, feathered strand shadows.
// Lashes rotate with blinks about the eye centres.

import * as THREE from 'three'
import { hairAtlas } from './hairCardAtlas'

/** Shared vertex logic: fetch point + tangent, lash blink, skinning. */
const STRAND_VERTEX = /* glsl */ `
uniform sampler2D uPoints;
uniform int uPerRow;
uniform int uP;
uniform float uBlinkL, uBlinkR;
uniform vec3 uEyeL, uEyeR;
// scalp hair: blend roots (head) toward neck / chest by height
uniform float uScalpBlend;
uniform float uHeadY, uNeckY;
uniform vec3 uBlendBones;
// head centre (rig space): the hair MASS normal is radial from it on the
// head and cylindrical (from a vertical axis through it) below it
uniform vec3 uHeadC;
// hair pitch across a clump (dm): hairs per ribbon = width / pitch
uniform float uHairPitch;
attribute vec2 aK;      // point index (fractional between points: subdivided), ribbon side (−1 / +1)
attribute vec4 aStrand; // width (dm), rand, clump rand, kind
attribute vec2 aLid;    // lid (+1 upper / −1 lower / 0), eye (0 left / 1 right)
// Per-point shading frame (hairVolume.ts), same texel layout as uPoints:
// uFrame = smooth hair-MASS normal (xyz, rest rig space) + AO on the card's
// −side edge (w); uFlow = the locally averaged flow tangent (xyz) + AO on its
// +side edge (w). Sets without a frame (uHasFrame 0) fall back to the radial
// mass normal + own tangent.
uniform sampler2D uFrame;
uniform sampler2D uFlow;
uniform float uHasFrame;

/** Texel of point k of this instance's strand (uPoints / uFrame / uFlow / bind layout). */
ivec2 strandTexel( int k ) {
  int s = gl_InstanceID;
  return ivec2( ( s - ( s / uPerRow ) * uPerRow ) * uP + k, s / uPerRow );
}

vec4 strandPoint( int k ) {
  return texelFetch( uPoints, strandTexel( k ), 0 );
}

// ── Hair bones (hairRig.ts + hairDynamics.ts) ────────────────────────────────
// Called AFTER the body skinning with the point's REST data (rig space, before
// any skinning); replaces the skinned result by the bone-driven one, by the
// point's bind weight (0 = rides the body skinning as before).
// The bones are spring chains (hairDynamics.ts): per SEGMENT a rig-space 3×4
// taking the posed (skinned) segment onto the simulated one — identity at
// rest, so a bound point at rest is exactly its skinned self. uHairBind, in
// the uPoints layout: chain coordinate A, B (floor = global segment, fract =
// blend toward the next one), weight of A, bind weight.
uniform sampler2D uHairBind;
uniform sampler2D uHairBones;
uniform float uHairBonesOn;
// segments per texture row: hairDynamics SEGS_PER_ROW (3 texels each)
mat4 hairSeg( int i ) {
  ivec2 c = ivec2( ( i - ( i / 128 ) * 128 ) * 3, i / 128 );
  vec4 a = texelFetch( uHairBones, c, 0 );
  vec4 b = texelFetch( uHairBones, c + ivec2( 1, 0 ), 0 );
  vec4 d = texelFetch( uHairBones, c + ivec2( 2, 0 ), 0 );
  return mat4( a.x, b.x, d.x, 0.0, a.y, b.y, d.y, 0.0, a.z, b.z, d.z, 0.0, a.w, b.w, d.w, 1.0 );
}
mat4 hairChain( float c ) {
  float i = floor( c );
  float f = c - i;
  mat4 m = hairSeg( int( i ) );
  if ( f > 1e-4 ) m = m * ( 1.0 - f ) + hairSeg( int( i ) + 1 ) * f;
  return m;
}
void hairBones( int k, vec3 rPos, vec3 rTan, vec3 rNrm, vec3 rFlow, inout vec3 pos, inout vec3 tan, inout vec3 nrm, inout vec3 flow ) {
  if ( uHairBonesOn < 0.5 ) return;
  vec4 b = texelFetch( uHairBind, strandTexel( k ), 0 );
  if ( b.w <= 0.0 ) return;
  mat4 m = hairChain( b.x );
  if ( b.z < 0.9999 ) m = m * b.z + hairChain( b.y ) * ( 1.0 - b.z );
  pos = mix( pos, ( m * vec4( pos, 1.0 ) ).xyz, b.w );
  mat3 l = mat3( m );
  tan = normalize( mix( tan, l * tan, b.w ) );
  nrm = normalize( mix( nrm, l * nrm, b.w ) );
  flow = normalize( mix( flow, l * flow, b.w ) );
}
// ── end hair bones ───────────────────────────────────────────────────────────

vec3 lidRotate( vec3 p, vec3 c, float ang ) {
  vec3 d = p - c;
  float s = sin( ang ), co = cos( ang );
  return c + vec3( d.x, d.y * co - d.z * s, d.y * s + d.z * co );
}

// outputs: pos (bone space→rig space, skinned), tan, mass normal, flow
// tangent, t, outer, arc length (dm) from the root, ao (volume occlusion), and
// the REST position (rig space, unskinned: the hair volume's lookup space)
// the REST-space mass normal of the current vertex (set by strandSetup)
vec3 gRestNrm = vec3( 0.0, 1.0, 0.0 );
void strandSetup( out vec3 pos, out vec3 tan, out vec3 nrm, out vec3 flow, out float t, out float outer, out float arc, out float ao, out vec3 rest ) {
  // aK.x = the point index, FRACTIONAL where the template subdivides a card
  // between its points: a Catmull-Rom spline through them (a card bending over
  // the crown is a smooth curve, not a polyline with a kink every 1.5 cm)
  float x = aK.x;
  int k = clamp( int( floor( x + 1e-4 ) ), 0, max( uP - 2, 0 ) );
  float f = clamp( x - float( k ), 0.0, 1.0 );
  int k1 = min( k + 1, uP - 1 );
  vec4 p0 = strandPoint( max( k - 1, 0 ) );
  vec4 p1 = strandPoint( k );
  vec4 p2 = strandPoint( k1 );
  vec4 p3 = strandPoint( min( k + 2, uP - 1 ) );
  float f2 = f * f;
  float f3 = f2 * f;
  vec3 c1 = p2.xyz - p0.xyz;
  vec3 c2 = 2.0 * p0.xyz - 5.0 * p1.xyz + 4.0 * p2.xyz - p3.xyz;
  vec3 c3 = -p0.xyz + 3.0 * p1.xyz - 3.0 * p2.xyz + p3.xyz;
  pos = p1.xyz + 0.5 * ( c1 * f + c2 * f2 + c3 * f3 );
  rest = pos;
  outer = mix( p1.w, p2.w, f );
  tan = normalize( 0.5 * ( c1 + 2.0 * c2 * f + 3.0 * c3 * f2 ) + 1e-7 );
  nrm = normalize( pos - vec3( uHeadC.x, min( pos.y, uHeadC.y ), uHeadC.z ) + vec3( 0.0, 0.0, 1e-5 ) );
  flow = tan;
  ao = 1.0;
  if ( uHasFrame > 0.5 ) {
    vec4 fr = mix( texelFetch( uFrame, strandTexel( k ), 0 ), texelFetch( uFrame, strandTexel( k1 ), 0 ), f );
    vec4 fl = mix( texelFetch( uFlow, strandTexel( k ), 0 ), texelFetch( uFlow, strandTexel( k1 ), 0 ), f );
    nrm = normalize( fr.xyz + 1e-6 );
    // AO along the card's two long edges (−side in the frame, +side in the flow)
    ao = mix( fr.w, fl.w, clamp( aK.y * 0.5 + 0.5, 0.0, 1.0 ) );
    flow = normalize( fl.xyz + 1e-6 );
  }
  vec3 rTan = tan;
  vec3 rNrm = nrm;
  vec3 rFlow = flow;
  gRestNrm = nrm;
  t = x / float( max( uP - 1, 1 ) );
  // points are evenly spaced by arc length (resampled)
  arc = length( strandPoint( 1 ).xyz - strandPoint( 0 ).xyz ) * x;
  if ( aLid.x != 0.0 ) {
    float blink = aLid.y < 0.5 ? uBlinkL : uBlinkR;
    vec3 c = aLid.y < 0.5 ? uEyeL : uEyeR;
    float ang = aLid.x > 0.0 ? blink * 0.95 : -blink * 0.12;
    pos = lidRotate( pos, c, ang );
    tan = lidRotate( tan + c, c, ang ) - c;
  }
  #ifdef USE_SKINNING
    vec4 sIdx = skinIndex;
    vec4 sW = skinWeight;
    if ( uScalpBlend > 0.5 && pos.y < uHeadY + 0.2 ) {
      float wHead = clamp( ( pos.y - uNeckY ) / ( uHeadY + 0.2 - uNeckY ), 0.0, 1.0 );
      float wChest = clamp( ( uNeckY - pos.y ) / 1.2, 0.0, 1.0 );
      sIdx = vec4( uBlendBones, 0.0 );
      sW = vec4( wHead, max( 0.0, 1.0 - wHead - wChest ), wChest, 0.0 );
    }
    mat4 boneMatX = getBoneMatrix( sIdx.x );
    mat4 boneMatY = getBoneMatrix( sIdx.y );
    mat4 boneMatZ = getBoneMatrix( sIdx.z );
    mat4 boneMatW = getBoneMatrix( sIdx.w );
    vec4 sv = bindMatrix * vec4( pos, 1.0 );
    vec4 sk = boneMatX * sv * sW.x + boneMatY * sv * sW.y + boneMatZ * sv * sW.z + boneMatW * sv * sW.w;
    pos = ( bindMatrixInverse * sk ).xyz;
    mat4 sm = sW.x * boneMatX + sW.y * boneMatY + sW.z * boneMatZ + sW.w * boneMatW;
    sm = bindMatrixInverse * sm * bindMatrix;
    tan = normalize( ( sm * vec4( tan, 0.0 ) ).xyz );
    nrm = normalize( ( sm * vec4( nrm, 0.0 ) ).xyz );
    flow = normalize( ( sm * vec4( flow, 0.0 ) ).xyz );
  #endif
  // the bones bind per POINT: between two points, blend both points' results
  // (the nearest point's alone would kink the card where it switches)
  if ( f < 1e-4 || k1 == k ) {
    hairBones( k, rest, rTan, rNrm, rFlow, pos, tan, nrm, flow );
  } else {
    vec3 pB = pos, tB = tan, nB = nrm, fB = flow;
    hairBones( k, rest, rTan, rNrm, rFlow, pos, tan, nrm, flow );
    hairBones( k1, rest, rTan, rNrm, rFlow, pB, tB, nB, fB );
    pos = mix( pos, pB, f );
    tan = normalize( mix( tan, tB, f ) + 1e-7 );
    nrm = normalize( mix( nrm, nB, f ) + 1e-7 );
    flow = normalize( mix( flow, fB, f ) + 1e-7 );
  }
}

float strandTaper( float t, float kind, float hairs ) {
  // single hairs (brows, lashes, stubble) taper to a fine point
  if ( hairs < 1.5 ) return 1.0 - t * 0.86;
  // clumps: the hairs converge toward the tip
  return 1.0 - pow( t, 1.3 ) * 0.62;
}

// ribbon side: camera-facing, biased toward lying on the hair mass (a strand
// seen end-on keeps its width instead of twisting to a line)
vec3 ribbonSide( vec3 wTan, vec3 toCam, vec3 mass ) {
  return normalize( cross( wTan, normalize( toCam + mass * 0.35 ) ) + 1e-6 );
}

// hair CARD side (kind 4): the card lies ON the hair mass like a game hair
// card — layered sheets, not billboards (a wide camera-facing strip swims as
// the view turns) — tilted a little toward the viewer so cards seen at a
// grazing angle along the silhouette keep some width
vec3 cardSide( vec3 wTan, vec3 toCam, vec3 mass ) {
  return normalize( cross( wTan, normalize( mass + toCam * 0.3 ) ) + 1e-6 );
}
// (fringe PIECES, kind 4.5 / 4.75, narrow toward their pointed tips)
float cardTaper( float t, float kind ) { return kind > 4.375 ? 1.0 - pow( t, 1.5 ) * 0.55 : 1.0 - t * t * 0.3; }
`

const vertexShader = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
${STRAND_VERTEX}
uniform float uPxScale;
uniform vec3 uKeyDir;
// The hair VOLUME (hairVolume.ts): density of the whole groom + the head and
// torso as solid, rest rig space, as a 3D texture. Marched toward each light
// per vertex: deep-opacity self-shadowing that a patch of hair shares.
uniform sampler3D uVol;
uniform vec3 uVolMin;      // rig-space centre of cell (0, 0, 0)
uniform vec3 uVolInvDims;  // 1 / cells per axis
uniform float uVolInvCell; // 1 / cell size (dm)
uniform float uHasVol;
// light directions in REST rig space (toward the light; the head's rotation undone)
uniform vec3 uKeyRest, uFillRest, uRimRest, uRim2Rest;
varying vec3 vTan;
varying vec3 vFlow;
varying float vAO;
// transmittance toward the key, fill and the two rim lights through the hair volume
varying vec4 vVis;
varying vec3 vWorld;
varying float vT;
varying float vRand;
varying float vOuter;
varying float vClump;
varying float vCoverage;
varying float vSide;
varying float vHairs;
varying float vArc;
varying float vKind;
varying float vPx;
varying vec3 vMass;

float volDensity( vec3 p ) {
  return texture( uVol, ( ( p - uVolMin ) * uVolInvCell + 0.5 ) * uVolInvDims ).r;
}
// optical depth → transmittance toward L (rest space), dense near the point
// and out to ~12 cm (hairVolume.ts SHADOW_STEPS)
float volTransmit( vec3 p, vec3 L ) {
  const float ST[9] = float[9]( 0.06, 0.1, 0.15, 0.22, 0.32, 0.45, 0.62, 0.85, 1.15 );
  float tau = 0.0;
  float prev = 0.03;
  for ( int i = 0; i < 9; i ++ ) {
    tau += volDensity( p + L * ST[ i ] ) * ( ST[ i ] - prev );
    prev = ST[ i ];
  }
  return exp( -tau );
}

void main() {
  vec3 pos; vec3 tan; vec3 nrm; vec3 flow; float t; float outer; float arc; float ao; vec3 rest;
  strandSetup( pos, tan, nrm, flow, t, outer, arc, ao, rest );
  vec4 world = modelMatrix * vec4( pos, 1.0 );
  vec3 wTan = normalize( mat3( modelMatrix ) * tan );
  vMass = normalize( mat3( modelMatrix ) * nrm );
  vFlow = normalize( mat3( modelMatrix ) * flow );
  vAO = ao;
  vVis = vec4( 1.0 );
  if ( uHasVol > 0.5 ) {
    // marched from a point lifted out along the mass normal: the density is
    // blurred over ~2 cm, so from the hair's own surface a GRAZING light ray
    // (a rim from behind, the key over the crown) runs through the smear of
    // the very layer it should light — the outer hair went black under rim
    // light. Lifted, the outside sees the light, the inside stays under the
    // mass (a deep-opacity map's "depth from the first hair the light meets")
    vec3 vp = rest + gRestNrm * 0.12;
    vVis = vec4(
      volTransmit( vp, uKeyRest ),
      volTransmit( vp, uFillRest ),
      volTransmit( vp, uRimRest ),
      volTransmit( vp, uRim2Rest )
    );
  }
  vec3 toCam = normalize( cameraPosition - world.xyz );
  bool card = aStrand.w > 3.5;
  vec3 sideDir = card ? cardSide( wTan, toCam, vMass ) : ribbonSide( wTan, toCam, vMass );
  float scale = length( modelMatrix[ 0 ].xyz );
  float hairs = card ? 64.0 : max( 1.0, floor( aStrand.x / uHairPitch + 0.5 ) );
  float w = aStrand.x * ( card ? cardTaper( t, aStrand.w ) : strandTaper( t, aStrand.w, hairs ) ) * scale;
  // never thinner than a pixel (sub-pixel ribbons shimmer and break up);
  // the lost coverage comes back as a density instead
  vec4 viewPos = viewMatrix * world;
  float px = -viewPos.z * uPxScale;
  float wd = max( w, px );
  vCoverage = clamp( w / wd, 0.0, 1.0 );
  vPx = wd / max( px, 1e-9 );
  world.xyz += sideDir * aK.y * wd * 0.5;
  vTan = wTan;
  vWorld = world.xyz;
  vT = t;
  vRand = aStrand.y;
  vOuter = outer;
  vClump = aStrand.z;
  vSide = aK.y;
  vHairs = hairs;
  vArc = arc;
  vKind = aStrand.w;
  gl_Position = projectionMatrix * viewMatrix * world;
  vec4 worldPosition = world;
  vec3 transformedNormal = normalize( ( viewMatrix * vec4( toCam, 0.0 ) ).xyz );
  #include <shadowmap_vertex>
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    // strands have no surface normal: the light's normal bias (meant for skin)
    // would offset every lookup into thin air. Offset toward the light instead:
    // by a few millimetres for facial hair, by the depth of the local hair
    // layers (~2 cm) for volume-lit scalp hair — hair-on-hair shade comes from
    // the volume (smooth, shared by a patch); the map adds the head's and
    // body's shadows. Card-by-card map self-shadowing is what made neighbouring
    // locks land at wildly different brightness.
    float shOff = uHasVol > 0.5 ? 0.02 : 0.004;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
      vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * ( world + vec4( normalize( uKeyDir ) * shOff + toCam * 0.0015, 0.0 ) );
    }
    #pragma unroll_loop_end
  #endif
}
`

/** Shared fragment helpers: hashes + the clump's hair pattern. */
const STRAND_PATTERN = /* glsl */ `
float sh1( float x ) { return fract( sin( x * 91.7 ) * 43758.5453 ); }
// interleaved gradient noise: a blue-ish per-pixel threshold
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }

// The hairs across a clump. Returns the crisp coverage (anti-aliased hair
// edges); density = how much of the ribbon is hair where the hairs are too
// fine to resolve (or feather out); thr = this hair's own density threshold
// (constant along it, so hairs drop out as whole streaks — feathered tips and
// sparse edges, never pixel noise); shade = per-hair brightness (a tiny
// cylinder: lit core, darker flanks); hid = a per-hair random.
float clumpHairs( float side, float hairs, float t, float arc, float rnd, out float density, out float thr, out float shade, out float hid, out float farOut ) {
  density = 1.0;
  farOut = 0.0;
  if ( hairs < 1.5 ) {
    // a single hair IS the ribbon: MSAA anti-aliases its edges
    float s = abs( side );
    shade = 0.8 + 0.2 * sqrt( max( 0.0, 1.0 - s * s ) );
    hid = rnd;
    thr = fract( rnd * 7.13 + 0.31 );
    return 1.0;
  }
  float x = ( side * 0.5 + 0.5 ) * hairs;
  float id = floor( x );
  float f = fract( x ) - 0.5;
  float h1 = sh1( id * 7.31 + rnd * 113.0 );
  float h2 = sh1( id * 3.17 + rnd * 71.0 + 5.0 );
  hid = h1;
  thr = sh1( id * 13.7 + rnd * 91.3 + 2.0 );
  // each hair starts (within the first few mm) and ends at its own length:
  // clump roots and tips feather instead of cutting square
  float h3 = sh1( id * 5.71 + rnd * 29.0 + 9.0 );
  // (over the last ~8 cm of a long strand, the last 45% of a short one: a
  // long lock must not thin out halfway down and end in a dark ragged clump)
  float len = t > 0.01 ? arc / t : 1.0;
  float hEnd = 1.03 - h2 * min( 0.48, 0.8 / max( len, 0.01 ) );
  float tip = 1.0 - smoothstep( hEnd - min( 0.22, 0.35 / max( len, 0.01 ) ), hEnd, t );
  float hw = mix( 0.2, 0.42, h1 ) * mix( 0.4, 1.0, tip );
  float aa = fwidth( x ) * 0.7 + 1e-4;
  float c = 1.0 - smoothstep( hw - aa, hw + aa, abs( f ) );
  float s = clamp( abs( f ) / max( hw, 1e-3 ), 0.0, 1.0 );
  shade = mix( 0.72, 1.0, sqrt( 1.0 - s * s ) ) * mix( 0.86, 1.12, h2 );
  // too fine to resolve: the hairs fuse into their average coverage, but
  // the ribbon keeps three sub-strands of its own brightness (streaks a
  // card texture would carry)
  float far = smoothstep( 0.3, 0.9, aa );
  farOut = far;
  c = mix( c, 1.0, far );
  density = mix( 1.0, min( 1.0, 2.0 * hw + 0.15 ), far ) * smoothstep( 0.0, 0.2, tip );
  // (staggered over up to 6 mm — less on short strands; arc / t = length)
  float s0 = h3 * min( 0.06, 0.25 * len );
  density *= smoothstep( s0, s0 + 0.012, arc );
  float band = floor( ( side * 0.5 + 0.5 ) * 2.999 );
  shade = mix( shade, mix( 0.86, 1.08, sh1( band * 5.13 + rnd * 37.0 ) ), far );
  // the clump's outer hairs stray: thinner edges
  density *= 1.0 - smoothstep( 0.7, 1.0, abs( side ) ) * 0.45;
  return c;
}

// A hair CARD: one lock variant of the atlas (hairCardAtlas.ts) across the
// card, root → tip along it. Magnified, the hair edges are sharpened for
// alpha-to-coverage (crisp hairs, not a blur); minified, the mip's average
// coverage stands in (density, like real hair seen from afar).
uniform sampler2D uCardTex;
uniform float uCardVar;
uniform float uCardV;
float cardSample( float side, float t, float rnd, out float shade, out float hid, out float far, out float lay ) {
  float v = floor( rnd * uCardVar );
  float u = ( v + clamp( side * 0.5 + 0.5, 0.004, 0.996 ) ) / uCardVar;
  vec2 uv = vec2( u, clamp( t * uCardV, 0.0, 0.999 ) );
  vec4 tx = texture2D( uCardTex, uv );
  shade = mix( 0.62, 1.1, tx.r );
  hid = tx.g;
  lay = tx.b;
  vec2 tsz = vec2( textureSize( uCardTex, 0 ) );
  // texels per pixel, across AND along (a short card squeezes the whole lock
  // into a few pixels of length: sharpening that minified texture is noise —
  // the anisotropic filter covers ~4× along it)
  float tpp = max( max( fwidth( uv.x * tsz.x ), fwidth( uv.y * tsz.y ) * 0.25 ), 1e-4 );
  far = smoothstep( 1.2, 3.5, tpp );
  float sharp = clamp( ( tx.a - 0.38 ) / max( fwidth( tx.a ), 1e-3 ) + 0.5, 0.0, 1.0 );
  return mix( sharp, min( 1.0, tx.a * 1.5 ), far );
}
`

const fragmentShader = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uRoot, uTip, uHighlight, uGreyColor;
uniform float uHighlightAmt, uGrey, uGloss, uTipFade, uDarkRoots;
uniform vec3 uKeyDir, uKeyColor, uRimDir, uRimColor, uRim2Dir, uRim2Color, uFillDir, uFillColor, uSky, uGround;
uniform float uAmbient;
// the scene's softbox environment (PMREM) — the light skin and cloth get as
// image-based lighting; hair takes its diffuse share around the mass normal
// and a sheen from the softboxes its highlight cone sweeps
uniform sampler2D uEnvMap;
uniform float uEnvK;
#include <cube_uv_reflection_fragment>
// how much the hair-MASS normal drives shading (1 = scalp hair; beards and
// brows mostly follow their own strand, or they go black under the chin)
uniform float uMass;
// 1 = no MSAA behind us: dither the hair pattern too
uniform float uDither;
// strand-to-strand / lock-to-lock brightness variation (1 = long hair)
uniform float uStreak;
// how much the rim / back lights catch it (brows, lashes and stubble are
// matte, dark and lie in the skin's shade: no glints)
uniform float uRimK;
// white (R) highlight strength: fine facial hair barely shows one — at a
// distance a sheen on sub-pixel brow hairs reads as a pale grey smudge
uniform float uSpecK;
uniform float uHasVol;
// how far highlights follow the averaged flow (1) instead of the card's own
// tangent (0): a band across the hairstyle, not a highlight per card
uniform float uFlowK;
varying vec3 vTan;
varying vec3 vFlow;
varying float vAO;
varying vec4 vVis;
varying vec3 vWorld;
varying float vT;
varying float vRand;
varying float vOuter;
varying float vClump;
varying float vCoverage;
varying float vSide;
varying float vHairs;
varying float vArc;
varying float vKind;
varying float vPx;
varying vec3 vMass;
${STRAND_PATTERN}

float gauss( float x, float w ) { return exp( -0.5 * x * x / ( w * w ) ); }
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }

// One light on a strand (Marschner-style longitudinal lobes around the half
// angle on a Kajiya base). M is the hair-MASS normal: it gives the hairstyle a
// lit side and a shadow side (a strand alone is lit alike from every side).
// shiftR = this hair's own cuticle tilt (highlights wander hair to hair).
vec3 strandLight( vec3 T, vec3 M, vec3 V, vec3 L, vec3 col, float gloss, float occl, float shiftR, float glint ) {
  float sinI = clamp( dot( T, L ), -1.0, 1.0 );
  float sinR = clamp( dot( T, V ), -1.0, 1.0 );
  float cosI = sqrt( 1.0 - sinI * sinI );
  float thH = 0.5 * ( asin( sinI ) + asin( sinR ) );
  vec3 Lp = L - T * sinI;
  vec3 Vp = V - T * sinR;
  float cosPhi = dot( Lp, Vp ) * inversesqrt( max( dot( Lp, Lp ) * dot( Vp, Vp ), 1e-6 ) );
  // the hair mass's terminator, softened by multiple scattering — far more in
  // light (white, blonde) hair, which is translucent: light wraps deep into it
  float ml = dot( M, L );
  float light = smoothstep( 0.06, 0.38, lum( col ) );
  float side = smoothstep( -0.4 - 0.2 * light, 0.65, ml );
  // (the multiple-scattered body colour; 0.8: a swatch colour reads as the
  // hair's mid-tone once the highlights are added)
  vec3 diff = col * cosI * side * 0.8;
  float bR = mix( 0.15, 0.06, gloss );
  float aR = -0.07 + shiftR;
  // R: the white surface reflection, toward the root; strongest seen from the light's side
  float R = gauss( thH - aR, bR ) * ( 0.35 + 0.65 * sqrt( max( 0.0, 0.5 + 0.5 * cosPhi ) ) ) * side;
  // TRT: through, off the back wall, out again — the hair's colour, toward the tip
  float TRT = gauss( thH + 0.1 + shiftR * 0.5, bR * 2.2 ) * ( 0.55 + 0.45 * glint ) * side;
  // TT: straight through — only when the light is behind the strand
  float TT = gauss( thH + 0.035, bR * 0.8 + 0.06 ) * pow( clamp( -cosPhi, 0.0, 1.0 ), 3.0 ) * ( 1.0 - side * 0.6 );
  // magnitudes relative to a white Lambertian surface: R peaks at ~0.05–0.2
  // (a few % Fresnel, concentrated in a narrow lobe), TRT carries the
  // hair's own colour (strong on blondes, faint on black hair)
  vec3 tint = sqrt( min( col / max( lum( col ), 0.02 ), vec3( 3.0 ) ) );
  vec3 spec = vec3( 1.0, 0.99, 0.97 ) * R * mix( 0.05, 0.24, gloss ) * ( 0.65 + 0.7 * glint ) * uSpecK
            + col * tint * TRT * mix( 0.12, 0.4, gloss )
            + col * tint * TT * ( 0.8 + 1.0 * light );
  return diff * occl + spec * mix( occl, 1.0, 0.35 );
}

// ── Volume-lit scalp hair ────────────────────────────────────────────────────
// The game-hair model: a patch of hair is lit as ONE surface — diffuse wraps
// around the smooth hair-MASS normal of the volume (hairVolume.ts), the
// shadowing is the volume's deep opacity toward each light (shared by every
// card in a patch), and the highlights ride the locally averaged FLOW tangent,
// so they run as continuous bands across the hairstyle. Variation lives at
// hair scale (the card texture's per-hair id / shade), only faintly per card.

// one light: diffuse around the mass + Marschner-style lobes (R white toward
// the root, TRT hair-coloured toward the tip, TT through back-lit hair).
// vis = this light's transmittance through the volume (× the shadow map).
// the specular share at this fragment (volumeLit: roots at the scalp barely shine)
float gSpec = 1.0;
vec3 massLight( vec3 T, vec3 M, vec3 V, vec3 L, vec3 col, float gloss, float vis, float shift, float glint, float lightC ) {
  float sinI = clamp( dot( T, L ), -1.0, 1.0 );
  float sinR = clamp( dot( T, V ), -1.0, 1.0 );
  float thH = 0.5 * ( asin( sinI ) + asin( sinR ) );
  vec3 Lp = L - T * sinI;
  vec3 Vp = V - T * sinR;
  float cosPhi = dot( Lp, Vp ) * inversesqrt( max( dot( Lp, Lp ) * dot( Vp, Vp ), 1e-6 ) );
  // diffuse: wrapped around the mass — light (white, blonde) hair is
  // translucent and scatters far deeper past the terminator
  float ml = dot( M, L );
  float wrap = mix( 0.4, 0.8, lightC );
  float dm = clamp( ( ml + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 );
  float kay = sqrt( max( 0.0, 1.0 - sinI * sinI ) );
  // light scattered through hair comes out more saturated: toward the
  // terminator the body colour deepens (what keeps hair from looking grey)
  // (a gentle power: a saturated swatch — auburn, copper — must not go scarlet)
  vec3 sat = col * mix( vec3( 1.0 ), pow( min( col / max( lum( col ), 0.02 ), vec3( 3.0 ) ), vec3( 0.3 ) ), 1.0 - dm );
  vec3 diff = sat * dm * mix( 1.0, kay, 0.25 ) * 0.85;
  // speculars live on the mass's lit side
  float side = smoothstep( -0.25, 0.45, ml );
  float bR = mix( 0.15, 0.055, gloss );
  float R = gauss( thH - ( -0.065 + shift ), bR ) * ( 0.4 + 0.6 * sqrt( max( 0.0, 0.5 + 0.5 * cosPhi ) ) ) * side;
  float TRT = gauss( thH - ( 0.095 + shift * 0.6 ), bR * 2.1 ) * ( 0.55 + 0.45 * glint ) * side;
  float TT = gauss( thH - 0.035, bR * 0.8 + 0.06 ) * pow( clamp( -cosPhi, 0.0, 1.0 ), 3.0 ) * ( 1.0 - side * 0.5 );
  vec3 tint = pow( min( col / max( lum( col ), 0.02 ), vec3( 3.0 ) ), vec3( 0.3 ) );
  vec3 spec = vec3( 1.0, 0.99, 0.97 ) * R * mix( 0.06, 0.3, gloss ) * ( 0.75 + 0.5 * glint ) * uSpecK
            + col * tint * TRT * mix( 0.14, 0.42, gloss )
            + col * tint * TT * ( 0.9 + 1.2 * lightC );
  return ( diff + spec * gSpec ) * vis;
}

// normalize, falling back where an interpolated direction passes through
// zero (opposite vectors at a triangle's vertices) — never a NaN pixel
vec3 safeNorm( vec3 v, vec3 fb ) {
  float l = dot( v, v );
  return l > 1e-10 ? v * inversesqrt( l ) : fb;
}

vec3 volumeLit( vec3 col, bool card, float shade, float hid, float far, float cardLay, float lightC ) {
  // variation: per HAIR / wisp (texture scale, reads as hair), barely per
  // card (a card is a lock among its neighbours — a per-card tint is exactly
  // what reads as patches of differently coloured hair)
  float hv = card ? hid : sh1( hid * 7.7 + 1.3 );
  col *= 1.0 + ( hv - 0.5 ) * ( 0.2 + 0.12 * lightC ) * uStreak;
  col *= 1.0 + ( vRand - 0.5 ) * 0.03 * uStreak + ( vClump - 0.5 ) * 0.04 * uStreak;
  // the card texture's baked lock shading: hairs at the back of the lock and
  // in the gaps between its wisps sit in its shade (light hair: less)
  // (cardSample maps the texture's R to 0.62..1.1; undo that: 0 = deep in
  // the lock … 1 = a lit front hair)
  float bake = card ? clamp( ( shade - 0.62 ) / 0.48, 0.0, 1.0 ) : 0.85;
  // occlusion, all scales: the cards lying above (volume AO: 1 on the outer
  // surface, dark under other locks, beside the cheek and neck) × the lock's
  // own depth. Deep hair is DARK and, for light hair, more saturated (light
  // that reaches it has been filtered through many fibres)
  float aoV = clamp( vAO, 0.0, 1.0 );
  float lockAO = card ? mix( 0.62 + 0.18 * lightC, 1.0, cardLay ) : 1.0;
  float deep = clamp( 1.0 - aoV * mix( 0.55, 1.0, bake ), 0.0, 1.0 );
  vec3 tintD = pow( min( col / max( lum( col ), 0.02 ), vec3( 2.5 ) ), vec3( 0.35 ) );
  col *= mix( vec3( 1.0 ), tintD, deep * ( 0.2 + 0.25 * lightC ) );
  col *= mix( 0.42 + 0.22 * lightC, 1.1, bake );
  // roots: a gentle shade over the first centimetres (the volume AO does the rest)
  if ( vHairs > 1.5 ) col *= mix( 1.0, 0.72, uDarkRoots * ( 1.0 - smoothstep( 0.0, 0.35, vArc ) ) );

  vec3 V = normalize( cameraPosition - vWorld );
  vec3 T = safeNorm( vTan, vec3( 0.0, -1.0, 0.0 ) );
  vec3 F = safeNorm( vFlow, T );
  // the shading tangent: mostly the hairstyle's flow, a little of the card's
  // own direction (waves still glint), never per-card noise
  vec3 Ts = safeNorm( mix( T, F, uFlowK ), T );
  vec3 M = safeNorm( vMass, V );
  // occlusion (deep hair is dark, the outer layer isn't) and the per-light
  // deep-opacity transmittance; light hair lets more light through
  // (multiple scattering: higher floors)
  // (MSAA evaluates edge samples outside the triangle, extrapolating the
  // varyings: a visibility near 0 dips below it, and pow() of a negative is
  // NaN — the black specks the post chain's sanitize pass printed)
  float ao = mix( 0.07 + 0.2 * lightC, 1.0, aoV ) * lockAO;
  vec4 vis = pow( clamp( vVis, 0.0, 1.0 ), vec4( mix( 1.0, 0.6, lightC ) ) );
  vis = mix( vec4( 0.06 + 0.16 * lightC ), vec4( 1.0 ), vis );
  // light from every direction is cut by the locks above, not only the sky's
  float aoD = mix( 0.3 + 0.25 * lightC, 1.0, aoV ) * lockAO;
  float shadow = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    shadow = mix( 0.25, 1.0, getShadowMask() );
  #endif
  // the highlight shift: per hair (the cuticle tilt varies hair to hair) +
  // a hint per lock; minified, the hairs average out (no sparkle)
  // curls (low uFlowK): every few mm of a curl faces a new way, so a card's
  // highlight would light the whole card width at once — a cream BLOCK per
  // curl. Real curls are less glossy and glint hair by hair: spread the
  // per-wisp shift and soften the sheen
  float curlK = smoothstep( 0.15, 0.75, uFlowK );
  float shift = ( hid - 0.5 ) * mix( 0.1, 0.05, far ) * mix( 2.6, 1.0, curlK ) + ( vClump - 0.5 ) * 0.025;
  float glint = mix( hv, 0.5, far * 0.4 );
  // roots barely shine: the first centimetres leave the scalp at a steep,
  // card-by-card angle (a combed-up nape or hairline lit up as a row of white
  // strips) and sit in the shade of the hair over them
  gSpec = smoothstep( 0.04, 0.25, vArc );
  // a card running ACROSS the local flow (where locks converge: the nape of an
  // up-do, a knot's base) would catch a highlight of its own — a white block
  // among its neighbours; a stray lock's sheen is broken up in real hair
  gSpec *= mix( 0.3, 1.0, smoothstep( 0.55, 0.92, abs( dot( T, F ) ) ) );
  gSpec *= mix( 0.4, 1.0, curlK );
  // only the FRONT hairs of a lock catch the sheen (the texture's baked
  // shade): hairs seen deeper in the lock sit in its shade — on black hair a
  // sheen on every hair is a grey wash, not glossy black with bright glints
  gSpec *= mix( 0.25, 1.0, bake );
  // dark hair: the white sheen against a near-black body reads as a grey film
  // over a flat sheet of hair (a fringe facing the light) — keep it a gloss
  gSpec *= mix( 0.55, 1.0, lightC );
  vec3 lit = vec3( 0.0 );
  lit += uKeyColor * massLight( Ts, M, V, normalize( uKeyDir ), col, uGloss, vis.x * shadow * aoD, shift, glint, lightC );
  lit += uFillColor * massLight( Ts, M, V, normalize( uFillDir ), col, uGloss * 0.7, vis.y * aoD, shift, glint, lightC );
  // the rims: back lights catch the outer layer (they graze it — less AO)
  float aoR = mix( 0.5, 1.0, aoV );
  lit += uRimColor * uRimK * massLight( Ts, M, V, normalize( uRimDir ), col, uGloss, vis.z * aoR, shift, glint, lightC );
  lit += uRim2Color * uRimK * massLight( Ts, M, V, normalize( uRim2Dir ), col, uGloss, vis.w * aoR, shift, glint, lightC );
  {
    // silhouette glow: the back-lit rim of the mass, where the hair is thin
    // enough (low optical depth toward the rim light) to glow
    float edge = pow( max( 0.0, 1.0 - abs( dot( M, V ) ) ), 3.0 );
    float b1 = smoothstep( -0.2, 0.6, dot( -V, normalize( uRimDir ) ) );
    float b2 = smoothstep( -0.2, 0.6, dot( -V, normalize( uRim2Dir ) ) );
    lit += uRimK * col * edge * 0.55 * ( uRimColor * b1 * vis.z + uRim2Color * b2 * vis.w );
  }
  // indirect: the hemisphere bounce (as skin gets it) + the environment
  vec3 irr = mix( uGround, uSky, M.y * 0.5 + 0.5 ) * uAmbient * RECIPROCAL_PI;
  vec3 envSpec = vec3( 0.0 );
  #ifdef ENVMAP_TYPE_CUBE_UV
    // diffuse: the environment's radiance averaged around the mass normal
    vec3 wM = M;
    irr += textureCubeUV( uEnvMap, wM, 1.0 ).rgb * uEnvK;
    // sheen: hair reflects along a CONE around its tangent; the cone's
    // direction toward the outside of the mass (the softboxes it sees),
    // tilted toward the root by the cuticle scales (the R shift). The cone
    // follows the hairstyle's FLOW (a card's own slant would make each card
    // mirror a different patch of the room — patches of sheen)
    vec3 Te = safeNorm( mix( T, F, mix( uFlowK, 1.0, 0.8 ) ), T );
    vec3 Mp = safeNorm( M - Te * dot( M, Te ), M );
    float sinR = clamp( dot( V, Te ), -1.0, 1.0 );
    float a = asin( sinR ) - 2.0 * ( -0.065 + shift );
    vec3 Lg = safeNorm( -Te * sin( a ) + Mp * cos( a ), M );
    // (sharp: the softboxes mirror as bands; a broad lookup greys dark hair)
    float rough = mix( 0.42, 0.2, uGloss );
    vec3 envR = textureCubeUV( uEnvMap, Lg, rough ).rgb * uEnvK;
    // the coloured second lobe (TRT): broader, shifted toward the tip
    float a2 = asin( sinR ) - 2.0 * ( 0.095 + shift * 0.6 );
    vec3 Lt = safeNorm( -Te * sin( a2 ) + Mp * cos( a2 ), M );
    vec3 envT = textureCubeUV( uEnvMap, Lt, min( 1.0, rough * 1.8 ) ).rgb * uEnvK;
    vec3 tint = pow( min( col / max( lum( col ), 0.02 ), vec3( 3.0 ) ), vec3( 0.3 ) );
    envSpec = envR * mix( 0.04, 0.15, uGloss ) * ( 0.7 + 0.6 * glint ) * uSpecK
            + envT * col * tint * mix( 0.25, 0.5, uGloss );
  #endif
  // (hair is a volume: light bounces between fibres before it leaves —
  // brighter than a lambert surface of the same colour, deeper for light hair)
  lit += col * irr * ao * mix( 1.15, 1.6, lightC );
  lit += envSpec * gSpec * aoD * mix( 0.6, 1.0, aoV );
  return lit;
}

void main() {
  float density; float thr; float shade; float hid; float far;
  float cardLay = 1.0;
  bool card = vKind > 3.5;
  float cov;
  if ( card ) {
    cov = cardSample( vSide, vT, vRand, shade, hid, far, cardLay );
    density = 1.0;
    thr = 0.0;
    // minified, the hairs average out: per-hair highlight shifts and
    // brightness would alias into sparkle (short cuts' tightly curved cards).
    // Volume-lit hair keeps the texture's mip-filtered WISP id and shade (the
    // atlas is built so they survive minification) — collapsing them to a
    // per-card constant is what turned locks into flat blocks
    if ( uHasVol < 0.5 ) {
      hid = mix( hid, vRand, far );
      shade = mix( shade, 0.95, far * 0.6 );
    }
    // feathered card ends: each hair stops at its own point over the last
    // stretch (a short card shows only the dense part of a lock, which would
    // otherwise end square — a block, not hair)
    // Minified, the per-hair id is a mip AVERAGE that jumps pixel to pixel:
    // a per-hair end from it turned the last third of every card into
    // salt-and-pepper (the bob's tips read as white static against a light
    // backdrop). There the ends go by WISP band across the card instead —
    // each band its own length and pointed (V-shaped: its middle hairs
    // longest), a soft fade — a piecey end, never a flat-cut block
    float bandX = vSide * 2.5 + 2.5;
    float band = floor( bandX );
    float hRnd = mix( fract( hid * 7.31 + vRand * 3.1 ), fract( band * 0.618 + vRand * 3.1 ), far );
    float hEnd = 0.82 + 0.18 * hRnd - 0.14 * far * abs( fract( bandX ) - 0.5 );
    cov *= 1.0 - smoothstep( hEnd - mix( 0.2, 0.12, far ), hEnd, vT );
    // (minified, the lock's long edges are soft — more toward its end, where
    // the outer hairs end first — so a card's side never reads as a polygon
    // edge: layered cards made staircases of hard-edged blocks)
    cov *= 1.0 - far * mix( 0.35, 0.7, smoothstep( 0.55, 1.0, vT ) ) * smoothstep( 0.55, 1.0, abs( vSide ) );
    // feathered roots: each hair starts at its own point over the first few
    // millimetres (dm) — a row of cards all starting on a straight edge
    // read as shingles along a visible hairline (the nape of an up-do, the
    // forehead of a combed-back style); by band when minified, as above
    // (kind 4.25 / 4.75 = a FIRM root inside a parted style's hair: no
    // hairline to soften, and up to 8 mm of fade either side of a parting
    // read as a centimetre of bare scalp — those barely feather)
    // (decoded with a margin: the interpolated varying arrives as 3.99999…)
    float firm = step( 0.375, fract( ( vKind - 3.9375 ) * 2.0 ) );
    float hStart = mix( 0.05, 0.008, firm ) * mix( fract( hid * 5.17 + vRand * 1.93 ), fract( band * 0.381 + vRand * 1.93 ), far );
    cov *= smoothstep( hStart, hStart + mix( 0.03, 0.012, firm ), vArc );
    if ( vKind > 4.375 ) {
      // a fringe PIECE (bangs): soft long edges all along (a card cut at
      // the brows otherwise reads as a flat-sided block) and a long root
      // fade, so pieces emerge from under the hair instead of starting on
      // a hard horizontal line where the top hair doesn't cover them
      cov *= 1.0 - smoothstep( 0.45, 1.0, abs( vSide ) ) * 0.8;
      cov *= smoothstep( hStart, hStart + 0.1, vArc );
    }
  } else cov = clumpHairs( vSide, vHairs, vT, vArc, vRand, density, thr, shade, hid, far );
  float tipA = 1.0 - smoothstep( 1.0 - uTipFade, 1.0, vT );
  density *= tipA;
  // sub-pixel width: a clump thins out hair by hair; lashes and the scalp's
  // baby hairs (few, rarely overlapping) fade by alpha-to-coverage; brows and
  // stubble (many, stacked) split it: fainter AND sparser, whole hairs at a
  // time (a per-pixel dither would break every hair into dots)
  if ( vHairs > 1.5 ) density *= vCoverage;
  // baby hairs: fine and faint (fainter still when white: they're translucent)
  else if ( vKind < 0.5 ) cov *= vCoverage * 0.7 * ( 1.0 - 0.5 * smoothstep( 0.06, 0.38, lum( uRoot ) ) );
  else if ( vKind < 2.5 && vKind > 1.5 ) {
    // lashes: tips fade with their true coverage, but the root half keeps
    // most of its alpha — at a distance the overlapping roots read as the
    // soft dark line of the lash row instead of vanishing (wide, startled eyes)
    cov *= mix( vCoverage, 1.0, ( 1.0 - smoothstep( 0.1, 0.6, vT ) ) * 0.9 );
  }
  else {
    cov *= mix( vCoverage, 1.0, 0.55 );
    density *= sqrt( vCoverage );
  }
  // a ribbon only a pixel or two wide can't show its hairs: a per-hair
  // dropout would break it into dots, so it thins out strand by strand
  if ( vHairs > 1.5 ) thr = mix( fract( vRand * 7.13 + 0.31 ), thr, smoothstep( 1.5, 3.5, vPx ) );
  if ( density < thr * 0.97 + 0.02 ) discard;
  float alpha = cov;
  if ( uDither > 0.5 ) {
    if ( cov < ign( gl_FragCoord.xy ) ) discard;
    alpha = 1.0;
  } else if ( cov < 0.02 ) discard;

  vec3 col = mix( uRoot, uTip, smoothstep( 0.15, 1.0, vT ) );
  if ( vClump < uHighlightAmt ) col = mix( col, uHighlight, smoothstep( 0.0, 0.4, vT ) * 0.85 );
  // salt & pepper: whole grey hairs among the pigmented ones (each its own
  // silver-to-ivory white); where the hairs are too fine to resolve, their
  // average — never a per-pixel salt speckle
  if ( uGrey > 0.0 ) {
    // (greyer and darker locks side by side: streaks of salt, not an even mix)
    float gLock = clamp( uGrey * ( 0.55 + 0.9 * vClump ), 0.0, 1.0 );
    float isGrey = step( fract( vRand * 3.7 + hid * 0.61 ), gLock );
    float gh = sh1( hid * 9.1 + vRand * 3.3 );
    vec3 gcol = uGreyColor * mix( vec3( 1.03, 0.99, 0.9 ), vec3( 0.95, 0.98, 1.03 ), gh ) * ( 0.88 + 0.24 * sh1( hid * 4.7 + 1.3 ) );
    // white hairs in a dark mass are translucent and sit in its shade: they
    // lift it to salt & pepper, not to an even mid-grey
    gcol *= mix( 0.6, 1.0, smoothstep( 0.06, 0.38, lum( uRoot ) ) );
    col = mix( col, gcol, mix( isGrey, gLock, far ) * 0.92 );
  }
  float lightC = smoothstep( 0.06, 0.38, lum( uRoot ) );
  vec3 lit = vec3( 0.0 );
  if ( uHasVol > 0.5 ) {
    lit = volumeLit( col, card, shade, hid, far, cardLay, lightC );
  } else {
    // strand-to-strand + lock-to-lock + hair-to-hair variation (no two alike:
    // real hair is strongly streaked, bright strands beside dark ones)
    // (short cuts read as a fine, even texture: uStreak tones it down)
    // Light hair (white, platinum, blonde) shows its structure only through
    // contrast — hair against hair, lock against lock — so it gets more of it
    float sv = sh1( vRand * 57.3 );
    col *= mix( 1.0, mix( 0.76 - 0.12 * lightC, 1.12, sv * sv * ( 3.0 - 2.0 * sv ) ), uStreak );
    col *= mix( 1.0, 0.91 - 0.1 * lightC + vClump * ( 0.18 + 0.2 * lightC ), uStreak );
    col *= 0.95 + ( shade - 0.95 ) * ( 1.0 + 1.3 * lightC );
    // roots: the first centimetres sit in the shade of the hair above them
    // (not the fine single hairs: baby hairs at the hairline are fair, not dark)
    if ( vHairs > 1.5 ) col *= mix( 1.0, 0.55, uDarkRoots * ( 1.0 - smoothstep( 0.0, 0.3, vArc ) ) );
  
    vec3 T = normalize( vTan );
    vec3 V = normalize( cameraPosition - vWorld );
    vec3 N = normalize( V - T * dot( V, T ) + 1e-5 );
    // volumetric self-shadowing: strands deep in the mass are much darker than
    // the outer layer — this is what gives a hairstyle its depth
    float depth = smoothstep( 0.0, 1.0, vOuter );
    // (the thin, separated ends of long hair let light through: lighter)
    float occl = mix( mix( 0.6, 0.3, uMass ) * ( 1.0 - 0.35 * lightC ), 1.0, max( depth, smoothstep( 0.55, 1.0, vT ) * 0.55 ) );
    // within a card: the hairs at the back of the lock sit in its shade
    if ( card ) occl *= mix( 0.72 + 0.15 * lightC, 1.0, cardLay );
  
    float shadow = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      shadow = mix( 0.12, 1.0, getShadowMask() );
    #endif
    vec3 M = normalize( mix( N, normalize( vMass ), uMass ) );
    float shiftR = ( hid - 0.5 ) * 0.07 + ( vRand - 0.5 ) * 0.1 + ( vClump - 0.5 ) * 0.06;
    // glints: per strand (and smoothly along it, over a few centimetres) the
    // cuticle catches more or less light — never in steps, which read as dashes
    float along = 0.5 + 0.25 * sin( vArc * 9.0 + vRand * 40.0 ) + 0.25 * sin( vArc * 23.0 + hid * 31.0 );
    float glint = mix( sh1( vRand * 113.0 + hid * 17.0 ), along, 0.35 );
    lit += uKeyColor * strandLight( T, M, V, normalize( uKeyDir ), col, uGloss, occl, shiftR, glint ) * shadow;
    lit += uFillColor * strandLight( T, M, V, normalize( uFillDir ), col, uGloss * 0.7, occl, shiftR, glint );
    lit += uRimColor * uRimK * strandLight( T, M, V, normalize( uRimDir ), col, uGloss, mix( 0.4, 1.0, depth ), shiftR, glint );
    {
      // silhouette glow: back-lit edges of the hair mass
      vec3 L = normalize( uRimDir );
      float edge = pow( max( 0.0, 1.0 - abs( dot( M, V ) ) ), 3.0 );
      float behind = smoothstep( -0.2, 0.6, dot( -V, L ) );
      lit += uRimColor * uRimK * col * edge * behind * 0.6 * mix( 0.3, 1.0, depth );
    }
    vec3 amb = mix( uGround, uSky, M.y * 0.5 + 0.5 ) * uAmbient;
    lit += col * amb * mix( occl, occl * occl, uMass ) * 1.1;
  
  }
  gl_FragColor = vec4( lit, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const depthVertex = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
${STRAND_VERTEX}
varying vec2 vHighPrecisionZW;
varying float vT;
varying float vRand;
varying float vSide;
varying float vHairs;
varying float vKind;
void main() {
  if ( aLid.x != 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; } // lashes cast no shadow
  vec3 pos; vec3 tan; vec3 nrm; vec3 flow; float t; float outer; float arc; float ao; vec3 rest;
  strandSetup( pos, tan, nrm, flow, t, outer, arc, ao, rest );
  vec4 world = modelMatrix * vec4( pos, 1.0 );
  vec3 wTan = normalize( mat3( modelMatrix ) * tan );
  vec3 toCam = normalize( cameraPosition - world.xyz );
  vec3 wN = normalize( mat3( modelMatrix ) * nrm );
  bool card = aStrand.w > 3.5;
  vec3 sideDir = card ? cardSide( wTan, toCam, wN ) : ribbonSide( wTan, toCam, wN );
  float scale = length( modelMatrix[ 0 ].xyz );
  float hairs = card ? 64.0 : max( 1.0, floor( aStrand.x / uHairPitch + 0.5 ) );
  // a little wider than drawn: single hairs are finer than a shadow texel
  float w = card
    ? aStrand.x * cardTaper( t, aStrand.w ) * scale
    : aStrand.x * strandTaper( t, aStrand.w, hairs ) * scale * ( hairs < 1.5 ? 2.0 : 1.15 );
  world.xyz += sideDir * aK.y * w * 0.5;
  vT = t;
  vRand = aStrand.y;
  vSide = aK.y;
  vHairs = hairs;
  vKind = aStrand.w;
  gl_Position = projectionMatrix * viewMatrix * world;
  vHighPrecisionZW = gl_Position.zw;
}
`
const depthFragment = /* glsl */ `
#include <common>
#include <packing>
uniform float uTipFade, uShadowDensity;
uniform sampler2D uCardTex;
uniform float uCardVar;
uniform float uCardV;
varying vec2 vHighPrecisionZW;
varying float vT;
varying float vRand;
varying float vSide;
varying float vHairs;
varying float vKind;
float sh1( float x ) { return fract( sin( x * 91.7 ) * 43758.5453 ); }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  if ( vKind > 3.5 ) {
    // a card casts its lock's coverage (stochastically: soft partial shade)
    // — one coin toss per wisp-sized CELL of the card (~1 mm across, a few
    // cm along), not per shadow texel: per-texel noise, read by the 17 sparse
    // PCF taps on a ~0.3 mm close-up texel, printed an orange speckle on the
    // skin beside long hair; streaks average smoothly and read as hair shade
    float v = floor( vRand * uCardVar );
    float across = clamp( vSide * 0.5 + 0.5, 0.004, 0.996 );
    vec2 uv = vec2( ( v + across ) / uCardVar, clamp( vT * uCardV, 0.0, 0.999 ) );
    float cell = floor( across * 9.0 );
    float seg = floor( vT * 16.0 + sh1( cell + vRand * 7.0 ) * 3.0 );
    if ( texture2D( uCardTex, uv ).a * uShadowDensity < sh1( cell * 7.31 + seg * 1.97 + vRand * 113.0 ) ) discard;
    gl_FragColor = packDepthToRGBA( 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5 );
    return;
  }
  // translucent, feathered strand shadows: a stochastic share of the
  // ribbon casts (the PCF filter turns it into a soft partial shade)
  float d = uShadowDensity * ( 1.0 - smoothstep( 1.0 - max( uTipFade, 0.25 ), 1.0, vT ) );
  d *= 1.0 - smoothstep( 0.6, 1.0, abs( vSide ) ) * 0.5;
  float id = floor( ( vSide * 0.5 + 0.5 ) * vHairs );
  float thr = vHairs < 1.5 ? fract( ign( gl_FragCoord.xy ) + vRand * 7.13 ) : sh1( id * 13.7 + vRand * 91.3 + 2.0 );
  if ( d < thr ) discard;
  float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
  gl_FragColor = packDepthToRGBA( fragCoordZ );
}
`

function strandUniforms() {
  return {
    uPoints: { value: null as THREE.Texture | null },
    uPerRow: { value: 1 },
    uP: { value: 2 },
    uBlinkL: { value: 0 },
    uBlinkR: { value: 0 },
    uEyeL: { value: new THREE.Vector3() },
    uEyeR: { value: new THREE.Vector3() },
    uScalpBlend: { value: 0 },
    uHeadY: { value: 7 },
    uNeckY: { value: 6 },
    uBlendBones: { value: new THREE.Vector3() },
    uHeadC: { value: new THREE.Vector3(0, 7.5, 0) },
    /** dm between hairs across a clump (≥ the ribbon width = single hairs). */
    uHairPitch: { value: 1 },
    /** Hair-card atlas (hairCardAtlas.ts) + its lock-variant count. */
    uCardTex: { value: null as THREE.Texture | null },
    uCardVar: { value: 8 },
    uCardV: { value: 1 },
    /** Per-point shading frame (hairVolume.ts) — see STRAND_VERTEX. */
    uFrame: { value: null as THREE.Texture | null },
    uFlow: { value: null as THREE.Texture | null },
    uHasFrame: { value: 0 },
    ...hairBoneUniforms()
  }
}

/** Hair-bone uniforms (hairBones() in STRAND_VERTEX; filled by HairSystem). */
function hairBoneUniforms() {
  return {
    uHairBind: { value: null as THREE.Texture | null },
    uHairBones: { value: null as THREE.Texture | null },
    uHairBonesOn: { value: 0 }
  }
}

let cardTexture: THREE.DataTexture | null = null

/** The hair-card atlas as one shared, mipmapped GPU texture (built once). */
function hairCardTexture() {
  if (cardTexture) return cardTexture
  const a = hairAtlas()
  const t = new THREE.DataTexture(a.data, a.width, a.height, THREE.RGBAFormat)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.anisotropy = 8
  t.needsUpdate = true
  cardTexture = t
  return t
}

export function createHairMaterial() {
  const shared = strandUniforms()
  shared.uCardTex.value = hairCardTexture()
  shared.uCardVar.value = hairAtlas().variants
  const visual = {
    uRoot: { value: new THREE.Color('#3b2a1e') },
    uTip: { value: new THREE.Color('#3b2a1e') },
    uHighlight: { value: new THREE.Color('#c79a5b') },
    uGreyColor: { value: new THREE.Color('#d9d6d0') },
    uHighlightAmt: { value: 0 },
    uGrey: { value: 0 },
    uGloss: { value: 0.5 },
    uTipFade: { value: 0.18 },
    uDarkRoots: { value: 0.5 },
    uKeyDir: { value: new THREE.Vector3(0.5, 0.6, 0.6) },
    uKeyColor: { value: new THREE.Color(3, 3, 3) },
    uRimDir: { value: new THREE.Vector3(-0.5, 0.4, -0.7) },
    uRimColor: { value: new THREE.Color(1, 1, 1) },
    uRim2Dir: { value: new THREE.Vector3(0.5, 0.4, -0.7) },
    uRim2Color: { value: new THREE.Color(0, 0, 0) },
    uFillDir: { value: new THREE.Vector3(0.6, 0.2, 0.7) },
    uFillColor: { value: new THREE.Color(0.3, 0.3, 0.3) },
    uSky: { value: new THREE.Color('#9aa6bd') },
    uGround: { value: new THREE.Color('#2a2420') },
    uAmbient: { value: 0.35 },
    uMass: { value: 1 },
    uPxScale: { value: 0.001 },
    uDither: { value: 0 },
    uStreak: { value: 1 },
    uRimK: { value: 1 },
    uSpecK: { value: 1 },
    // the hair volume (hairVolume.ts) — scalp hair only
    uHasVol: { value: 0 },
    uVol: { value: null as THREE.Data3DTexture | null },
    uVolMin: { value: new THREE.Vector3() },
    uVolInvDims: { value: new THREE.Vector3(1, 1, 1) },
    uVolInvCell: { value: 10 },
    uKeyRest: { value: new THREE.Vector3(0, 0.6, 0.8) },
    uFillRest: { value: new THREE.Vector3(0.6, 0.2, 0.7) },
    uRimRest: { value: new THREE.Vector3(-0.5, 0.4, -0.7) },
    uRim2Rest: { value: new THREE.Vector3(0.5, 0.4, -0.7) },
    uFlowK: { value: 0.7 },
    // the scene environment (HairSystem.setEnvironment sets the CUBEUV defines)
    uEnvMap: { value: null as THREE.Texture | null },
    uEnvK: { value: 0 }
  }
  const uniforms = Object.assign(
    THREE.UniformsUtils.clone(THREE.UniformsLib.lights) as Record<string, THREE.IUniform>,
    visual,
    shared
  ) as typeof visual & typeof shared & Record<string, THREE.IUniform>
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    lights: true,
    side: THREE.DoubleSide,
    alphaToCoverage: true,
    transparent: false
  })
  material.name = 'human3d-hair'
  // The depth material shares the strand uniform OBJECTS so both stay in sync
  const depthMaterial = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uTipFade: visual.uTipFade,
      uShadowDensity: { value: 0.75 }
    },
    vertexShader: depthVertex,
    fragmentShader: depthFragment,
    side: THREE.DoubleSide
  })
  return { material, depthMaterial, uniforms }
}

export type HairMaterial = ReturnType<typeof createHairMaterial>

/** Max texture width used for the strand point texture. */
export const POINT_TEX_WIDTH = 4096
