// Line looks — how a relationship's line is drawn, in three parts: its START
// (the end at person A), its main LINE (the body) and its END (at person B).
// Pure data + math, no Three/Vue/store dependency.
//
// "Line type" (graphSettings.linkRoute: organic / straight / elbow / bezier …)
// says which PATH a line takes; a line look says how that path is PAINTED.
// Looks live in graphSettings.lineLooks (per project):
//
//   { '*': { start, body, end },          // every relationship
//     [relTypeKey]: { start?, body?, end? } }   // overrides for one type
//
// A missing part inherits ('*' → the built-in natural look). 'auto' is the
// app's natural look: the type's own dash pattern for the body, an arrow at the
// end of directed types (parent → child, likes, mentor …), nothing at the start.
//
// Every part is drawn by the link shader (webgl/LinkMaterial.js) inside the one
// ribbon, in the line's own colour and opacity, so the ends and the line always
// read as one stroke. The numeric `n` ids below are the shader's ids — keep the
// two in sync. Cap geometry (`capGeom`) is mirrored in the shader's capShape().

export type LineBodyId =
  'auto' | 'solid' | 'dashed' | 'dotted' | 'double' | 'glow' | 'taper' | 'fade' | 'brush' | 'arrows'
export type LineCapId =
  'auto' | 'none' | 'arrow' | 'chevron' | 'dart' | 'dot' | 'circle' | 'diamond' | 'bar' | 'fade'

export interface LineLook {
  start?: LineCapId
  body?: LineBodyId
  end?: LineCapId
  /** Run the main line's style the other way (end → start): a taper bold at the
   *  end, a fade dissolving toward the start, brush pressed at the end, arrows
   *  pointing back at the start. Ends are unaffected. */
  reverse?: boolean
}
export type LineLooks = Record<string, LineLook>

/** The key of the look every relationship starts from. */
export const ALL_LINES = '*'

/** Main-line styles in Style-panel order. `n` = shader body id (auto resolves
 *  to solid ± the type's dashes before it reaches the shader). */
export const LINE_BODIES: { id: LineBodyId; n: number }[] = [
  { id: 'auto', n: 1 },
  { id: 'solid', n: 1 },
  { id: 'dashed', n: 1 },
  { id: 'dotted', n: 2 },
  { id: 'double', n: 3 },
  { id: 'glow', n: 4 },
  { id: 'taper', n: 5 },
  { id: 'fade', n: 6 },
  { id: 'brush', n: 7 },
  { id: 'arrows', n: 8 }
]
/** Line-end styles (the same set for the start and the end). `n` = shader cap id. */
export const LINE_CAPS: { id: LineCapId; n: number }[] = [
  { id: 'auto', n: -1 },
  { id: 'none', n: 0 },
  { id: 'arrow', n: 1 },
  { id: 'chevron', n: 2 },
  { id: 'dart', n: 3 },
  { id: 'dot', n: 4 },
  { id: 'circle', n: 5 },
  { id: 'diamond', n: 6 },
  { id: 'bar', n: 7 },
  { id: 'fade', n: 8 }
]
export const BODY_SHADER_ID: Record<string, number> = Object.fromEntries(
  LINE_BODIES.map((b) => [b.id, b.n])
)
export const CAP_SHADER_ID: Record<string, number> = Object.fromEntries(
  LINE_CAPS.map((c) => [c.id, c.n])
)
const BODY_IDS = new Set<string>(LINE_BODIES.map((b) => b.id))
const CAP_IDS = new Set<string>(LINE_CAPS.map((c) => c.id))
export type LinePart = 'start' | 'body' | 'end'
export type LineLookField = LinePart | 'reverse'

/** Main-line styles that run one way, so Reverse changes them. */
export const DIRECTIONAL_BODIES = new Set<LineBodyId>(['taper', 'fade', 'brush', 'arrows'])

/** The built-in look (what an untouched project shows). */
export const NATURAL_LOOK: Required<LineLook> = {
  start: 'none',
  body: 'auto',
  end: 'auto',
  reverse: false
}

const hasParts = (l: LineLook) => !!(l.start || l.body || l.end || l.reverse !== undefined)

/** Keep only well-formed entries (settings come back from storage as JSON). */
export function sanitizeLineLooks(raw: unknown): LineLooks {
  const out: LineLooks = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || key.length > 120 || !val || typeof val !== 'object') continue
    const v = val as Record<string, unknown>
    const look: LineLook = {}
    if (typeof v.start === 'string' && CAP_IDS.has(v.start)) look.start = v.start as LineCapId
    if (typeof v.body === 'string' && BODY_IDS.has(v.body)) look.body = v.body as LineBodyId
    if (typeof v.end === 'string' && CAP_IDS.has(v.end)) look.end = v.end as LineCapId
    if (typeof v.reverse === 'boolean') look.reverse = v.reverse
    if (hasParts(look)) out[key] = look
  }
  return out
}

/** The look a relationship type is drawn with: its own parts over the '*' look
 *  over the natural one. Unresolved ('auto') parts stay 'auto' here — see
 *  resolveCap / the caller's dash rules. */
export function lookFor(looks: LineLooks | null | undefined, typeKey: string): Required<LineLook> {
  const all = looks?.[ALL_LINES] || {}
  const own = (typeKey && looks?.[typeKey]) || {}
  return {
    start: own.start || all.start || NATURAL_LOOK.start,
    body: own.body || all.body || NATURAL_LOOK.body,
    end: own.end || all.end || NATURAL_LOOK.end,
    reverse: own.reverse ?? all.reverse ?? NATURAL_LOOK.reverse
  }
}

/** A look with one part changed. `value` null = inherit (the part is removed;
 *  an empty look is removed entirely). Returns a NEW looks object. */
export function setLookPart(
  looks: LineLooks | null | undefined,
  key: string,
  part: LineLookField,
  value: string | boolean | null
): LineLooks {
  const next: LineLooks = { ...sanitizeLineLooks(looks) }
  const look: LineLook = { ...(next[key] || {}) }
  if (value == null) delete look[part]
  else (look as Record<string, string | boolean>)[part] = value
  if (hasParts(look)) next[key] = look
  else delete next[key]
  return next
}

/** 'auto' caps: an arrow at the end of a directed line, nothing elsewhere. */
export function resolveCap(cap: LineCapId, atEnd: boolean, directed: boolean): LineCapId {
  if (cap !== 'auto') return cap
  return atEnd && directed ? 'arrow' : 'none'
}

/** Cap geometry in world units for base size `size` (the arrow size the line
 *  would have had, tweened — 0 hides the cap) on a line of half-width `lw`.
 *  len  = how far the cap reaches back from the line's end point,
 *  half = its widest half-width (for the ribbon padding),
 *  bodyEnd = where the main line stops (distance back from the end point) so
 *            it never pokes out of the cap. Mirrored by capShape() in GLSL. */
export function capGeom(
  cap: LineCapId,
  size: number,
  lw: number
): { len: number; half: number; bodyEnd: number } {
  if (!(size > 0.05)) return { len: 0, half: 0, bodyEnd: 0 }
  // Line-width floors keep caps readable on thick lines; they scale with the
  // size's tween too, so a cap a lens hides (size → 0) shrinks away smoothly.
  const f = lw * Math.min(1, size / 9)
  switch (cap) {
    case 'arrow':
    case 'dart': {
      const len = Math.max(size * 1.1, f * 8)
      const half = Math.max(len * (cap === 'dart' ? 0.55 : 0.5), f * 2.3)
      return { len, half, bodyEnd: len * Math.min(1, lw / half) }
    }
    case 'chevron': {
      const len = Math.max(size, f * 7)
      return { len, half: len * 0.6 + lw, bodyEnd: 0 }
    }
    case 'dot': {
      const r = Math.max(size * 0.42, f * 2.2)
      return { len: r * 2, half: r, bodyEnd: r }
    }
    case 'circle': {
      const r = Math.max(size * 0.48, f * 2.6)
      const t = Math.max(lw * 0.9, 0.9)
      return { len: r * 2, half: r, bodyEnd: Math.max(0, r * 2 - t * 0.5) }
    }
    case 'diamond': {
      const r = Math.max(size * 0.55, f * 2.6)
      return { len: r * 2, half: r * 0.7, bodyEnd: r }
    }
    case 'bar': {
      const len = Math.max(lw * 1.6, 1.6) * Math.min(1, size / 9)
      return { len, half: Math.max(size * 0.55, f * 3), bodyEnd: len * 0.5 }
    }
    case 'fade': {
      const len = Math.max(size * 3.4, 30) * Math.min(1, size / 9)
      return { len, half: lw, bodyEnd: 0 }
    }
    default:
      return { len: 0, half: 0, bodyEnd: 0 }
  }
}

/** Arrow-chain dart length for a line of half-width `lw` (shader: same formula). */
export function chainDart(lw: number): { len: number; half: number } {
  const len = Math.max(8.5, lw * 6.4)
  return { len, half: len * 0.55 }
}

/** How far a body reaches from the spine (world units), as a multiple-free
 *  extent for the ribbon padding. `fxPad` = a line effect's own headroom. */
export function bodyExtent(body: LineBodyId, lw: number, brushHeadroom = 1.6): number {
  switch (body) {
    case 'dotted':
      return lw * 1.15
    case 'double': {
      const rail = Math.max(lw * 0.45, 0.6)
      return rail * 2 + Math.max(lw * 0.6, 0.9)
    }
    case 'glow':
      return lw + Math.max(lw * 1.6, 1.2) * 3.5
    case 'taper':
      return lw * 1.35
    case 'brush':
      return lw * brushHeadroom
    case 'arrows':
      return chainDart(lw).half
    default:
      return lw
  }
}

/** Dash pattern (world units) for an explicit 'dashed' body. */
export function dashFor(lw: number): [number, number] {
  return [Math.max(7, lw * 5), Math.max(5, lw * 3.5)]
}
