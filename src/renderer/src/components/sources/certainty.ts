// How uncertainty LOOKS — pure helpers shared by the graph (links, Certainty
// lens), the Timeline (feathered lifeline ends, dotted ropes / branches) and
// the profile. No DOM, no store, no i18n (pinned by tests/sources.test.js).
//
//   certain      solid, full strength (nothing changes)
//   probable     fine dotted line, a touch fainter
//   possible     wider-spaced dots, fainter
//   speculative  sparse stipple, faint
//
// "Ended" bonds stay DASHED; uncertain ones are DOTTED — the two never read
// the same.
import { confidenceLevel, confidenceOf, isUncertain } from '../../../../shared/sources'

export interface LinkCertainty {
  /** 1 probable … 3 speculative. */
  level: number
  /** Multiplier on the line's opacity. */
  opacity: number
  /** Bead spacing multiplier (1 = the dotted body's own spacing). */
  spacing: number
}

/** Bead spacing by level: sparser as the bond gets shakier. */
export function dotSpacing(level: number): number {
  return level <= 1 ? 1 : level === 2 ? 1.5 : 2.2
}

/** The look of an uncertain bond, or null for a certain / unstated one. */
export function linkCertainty(confidence: number | null | undefined): LinkCertainty | null {
  if (!isUncertain(confidence)) return null
  const level = confidenceLevel(confidence)
  const c = confidenceOf(confidence)
  return { level, opacity: 0.45 + 0.5 * c, spacing: dotSpacing(level) }
}

/** Timeline dash for an uncertain rope / branch at line width `w`: short
 *  dashes read as dots on a thin ribbon. [dashLen, dashGap]. */
export function ribbonDots(level: number, w = 2): [number, number] {
  const d = Math.max(1.2, w * 0.7)
  return [d, d * (1.6 + 0.9 * level)]
}

export interface NodeCertainty {
  birth: number | null
  death: number | null
  name: number | null
  /** The shakiest of ALL the person's values (null = all certain). */
  weakest: number | null
}

/** A person's certainty from their trait values: the birth / death / name
 *  slot values by field id, plus the weakest value overall. */
export function nodeCertainty(
  values: readonly { field_id: string; confidence?: number | null }[],
  slots: { birth?: string | null; death?: string | null; name?: string | null }
): NodeCertainty {
  const out: NodeCertainty = { birth: null, death: null, name: null, weakest: null }
  let low = 1
  for (const v of values) {
    const c = v.confidence
    if (!isUncertain(c)) continue
    const n = confidenceOf(c)
    if (n < low) low = n
    if (v.field_id === slots.birth) out.birth = n
    else if (v.field_id === slots.death) out.death = n
    else if (v.field_id === slots.name) out.name = n
  }
  out.weakest = low < 1 ? low : null
  return out
}

/** Feather levels (0 none … 3 long) for a lifeline's birth / death ends. */
export function lifeFeather(c: NodeCertainty | null | undefined): { start: number; end: number } {
  if (!c) return { start: 0, end: 0 }
  return { start: confidenceLevel(c.birth), end: confidenceLevel(c.death) }
}

/** Pack the feather levels into one small int (start + 4·end) — rides inside
 *  an EXISTING per-instance attribute (LifelineLayer's iLook.x). */
export const packFeather = (f: { start: number; end: number }): number =>
  (f.start & 3) + 4 * (f.end & 3)

/**
 * Hop distance from `from` over every bond (BFS), capped at `cap` — the
 * Certainty lens ripples outward in these ranks. People not reached are absent.
 */
export function rippleRanks(
  from: string,
  links: readonly { person_a_id: string; person_b_id: string }[],
  cap = 10
): Map<string, number> {
  const adj = new Map<string, string[]>()
  const add = (a: string, b: string) => {
    const l = adj.get(a)
    if (l) l.push(b)
    else adj.set(a, [b])
  }
  for (const l of links) {
    add(l.person_a_id, l.person_b_id)
    add(l.person_b_id, l.person_a_id)
  }
  const out = new Map<string, number>([[from, 0]])
  let frontier = [from]
  for (let d = 1; d <= cap && frontier.length; d++) {
    const next: string[] = []
    for (const id of frontier) {
      for (const nb of adj.get(id) || []) {
        if (out.has(nb)) continue
        out.set(nb, d)
        next.push(nb)
      }
    }
    frontier = next
  }
  return out
}

/** The lens's four step colours (certain → speculative), per ground. Muted so
 *  the wash reads as information, not decoration. */
const LENS = {
  dark: ['#7fd1b9', '#e3c46b', '#e8955a', '#d96a8a'],
  light: ['#1f8a6d', '#a77d12', '#b85a1c', '#b23a62']
}
export function certaintyColor(level: number, light: boolean): string {
  const pal = light ? LENS.light : LENS.dark
  return pal[Math.max(0, Math.min(3, level | 0))]
}
