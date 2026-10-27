// Pure keyboard model for the Map canvas (WCAG 2.1.1 / 2.5.7): which item a
// keyboard "select next" lands on, how an arrow pans the view, and how the
// text alternative groups the map. No Vue, no canvas.

import type { Camera } from './mapMath'
import { MAP_LAYERS, layerOf } from './mapKinds'

export interface MapItemRef {
  type: 'feature' | 'token'
  id: string
}

/** The alternative's section for a feature kind: its Layers-menu layer, with
 *  land and water (never a layer) listed under terrain. */
export function groupOf(kind: string): string {
  return layerOf(kind)?.id ?? 'terrain'
}

/** Section order of the alternative (and of keyboard cycling): the sheet's
 *  layers bottom → top, then people. */
export const GROUP_ORDER: string[] = [...MAP_LAYERS.map((l) => l.id), 'people']

interface FeatureLike {
  id: string
  kind: string
  name?: string
}
interface TokenLike {
  id: string
  name?: string
}

/** Every selectable thing in a stable order: layer sections, then by name. */
export function mapItems(
  features: readonly FeatureLike[],
  tokens: readonly TokenLike[]
): MapItemRef[] {
  const rank = (f: FeatureLike) => GROUP_ORDER.indexOf(groupOf(f.kind))
  const fs = features
    .map((f, i) => ({ f, i }))
    .sort(
      (a, b) => rank(a.f) - rank(b.f) || (a.f.name || '').localeCompare(b.f.name || '') || a.i - b.i
    )
    .map((x) => ({ type: 'feature' as const, id: x.f.id }))
  const ts = tokens
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (a.t.name || '').localeCompare(b.t.name || '') || a.i - b.i)
    .map((x) => ({ type: 'token' as const, id: x.t.id }))
  return [...fs, ...ts]
}

/** The item after/before `current` (wraps). No current → first / last. */
export function cycleItem(
  items: readonly MapItemRef[],
  current: MapItemRef | null,
  dir: 1 | -1
): MapItemRef | null {
  const n = items.length
  if (!n) return null
  const i = current ? items.findIndex((x) => x.type === current.type && x.id === current.id) : -1
  if (i < 0) return items[dir === 1 ? 0 : n - 1]
  return items[(i + dir + n) % n]
}

/** Screen pixels the view travels per arrow press (Shift = a screenful-ish). */
export const MAP_PAN_STEP = 80
export const MAP_PAN_STEP_BIG = 320

/**
 * Pan `cam` by an arrow key: ArrowLeft reveals what is to the left, so the map
 * slides right. Null for any other key.
 */
export function panByKey(cam: Camera, key: string, shift: boolean): Camera | null {
  const s = shift ? MAP_PAN_STEP_BIG : MAP_PAN_STEP
  switch (key) {
    case 'ArrowLeft':
      return { ...cam, x: cam.x + s }
    case 'ArrowRight':
      return { ...cam, x: cam.x - s }
    case 'ArrowUp':
      return { ...cam, y: cam.y + s }
    case 'ArrowDown':
      return { ...cam, y: cam.y - s }
    default:
      return null
  }
}

export interface AltEntry extends MapItemRef {
  name: string
  kind: string
  when: string
}
export interface AltSection {
  id: string
  entries: AltEntry[]
}

/** Entries bucketed into sections (empty ones dropped), capped overall. */
export function altSections(
  entries: readonly (AltEntry & { group: string })[],
  cap = 300
): { sections: AltSection[]; more: number } {
  const order = new Map(GROUP_ORDER.map((g, i) => [g, i]))
  const byGroup = new Map<string, AltEntry[]>()
  let used = 0
  for (const e of entries) {
    if (used >= cap) break
    const list = byGroup.get(e.group) ?? []
    list.push(e)
    byGroup.set(e.group, list)
    used++
  }
  const sections = [...byGroup.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([id, list]) => ({ id, entries: list }))
  return { sections, more: Math.max(0, entries.length - used) }
}
