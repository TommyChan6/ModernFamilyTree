// Teeth + tongue: physical materials that know they live inside a mouth.
// Light barely reaches past the lips, so both darken from the front teeth
// back toward the throat (the teeth's rest-pose depth range, refreshed with
// every shape) — the dark mouth interior that keeps a parted-lips face from
// showing a glowing white strip — and the enamel / tongue stay wet.

import * as THREE from 'three'

export type MouthPart = 'teeth' | 'tongue'

const LOOK: Record<MouthPart, THREE.MeshPhysicalMaterialParameters> = {
  // enamel: warm ivory, never paper white; wet glaze on top
  teeth: {
    color: 0xd9cfbd,
    roughness: 0.32,
    clearcoat: 0.55,
    clearcoatRoughness: 0.12,
    ior: 1.6,
    specularIntensity: 0.6
  },
  tongue: {
    color: 0x9e4c52,
    roughness: 0.5,
    clearcoat: 0.3,
    clearcoatRoughness: 0.2
  }
}

export function createMouthMaterial(part: MouthPart) {
  const uniforms = {
    /** Rest-pose (rig, dm) depth + height range of the teeth. */
    uMouthZ: { value: new THREE.Vector2(0.6, 1.3) },
    uMouthY: { value: new THREE.Vector2(6.4, 6.8) }
  }
  const mat = new THREE.MeshPhysicalMaterial(LOOK[part])
  mat.name = `human3d-${part}`
  const back = part === 'teeth' ? 0.1 : 0.05
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMouth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMouth = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vMouth;
uniform vec2 uMouthZ, uMouthY;
float mouthOcc = 1.0;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // 0 at the molars … 1 at the incisors' front face
  float front = smoothstep( uMouthZ.x, uMouthZ.y, vMouth.z );
  mouthOcc = mix( ${back.toFixed(2)}, 1.0, pow( front, 1.6 ) );
  // the lips shade the gum line and the roots
  float mid = 0.5 * ( uMouthY.x + uMouthY.y );
  float span = max( uMouthY.y - uMouthY.x, 1e-3 );
  mouthOcc *= mix( 0.55, 1.0, 1.0 - smoothstep( 0.18, 0.5, abs( vMouth.y - mid ) / span ) );
  diffuseColor.rgb *= mix( 0.35, 1.0, mouthOcc );
}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
// little of the room reaches inside the mouth
reflectedLight.indirectDiffuse *= mouthOcc * 0.7;
reflectedLight.indirectSpecular *= mouthOcc * 0.6;
reflectedLight.directDiffuse *= mix( 0.3, 1.0, mouthOcc );
reflectedLight.directSpecular *= mouthOcc;
#ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= mouthOcc * 0.6;
  clearcoatSpecularDirect *= mouthOcc;
#endif`
      )
  }
  mat.customProgramCacheKey = () => `human3d-mouth-${part}-v1`

  function setFrame(zMin: number, zMax: number, yMin: number, yMax: number) {
    if (!Number.isFinite(zMin) || !Number.isFinite(zMax)) return
    // the front quarter of the arch is the lit part
    uniforms.uMouthZ.value.set(zMin + (zMax - zMin) * 0.35, zMax)
    uniforms.uMouthY.value.set(yMin, yMax)
  }

  return { material: mat, uniforms, setFrame }
}
