// A person's resolved aura (src/shared/auras.ts ResolvedAura) → what the
// views hand their renderers. Shared by the Graph, the Timeline and the live
// preview so all three draw the same thing.
import {
  auraShaderId,
  crestShaderId,
  packAuraId,
  sidesShaderId
} from '../graph/webgl/NodeMaterial.js'

/** The node-shader part (ornament + crest + sides), or null when the node
 *  itself wears nothing. `key` changes whenever the look does (ignition). */
export function auraNodeVisual(au) {
  if (!au) return null
  const orn = auraShaderId(au.ornament)
  const crest = crestShaderId(au.crest)
  const sides = sidesShaderId(au.sides)
  if (!orn && !crest && !sides) return null
  const pieceColor = au.pieceColor || au.color
  return {
    id: packAuraId(orn, crest, sides),
    k: au.intensity ?? 1,
    color: au.color,
    pieceColor,
    pieceK: au.pieceK ?? 1,
    key: `${au.ornament}|${au.crest || 'none'}|${au.sides || 'none'}|${au.color}|${pieceColor}`
  }
}

/** The name underline: { style, c1, c2 } or null. */
export function auraUnderline(au) {
  if (!au || !au.underline || au.underline === 'none') return null
  return {
    style: au.underline,
    c1: au.underlineColor || au.color,
    c2: au.underlineColor2 || au.color
  }
}
