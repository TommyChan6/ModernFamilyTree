// The surface registry — every material a graph / timeline can be drawn on.
// Order = the order of the Style Studio picker.
import type { SurfaceDef, SurfaceVariant } from './core'
import { paper } from './paper'
import { papyrus } from './papyrus'
import { silk } from './silk'
import { bamboo } from './bamboo'
import { stone } from './stone'
import { marble } from './marble'
import { slate } from './slate'
import { bronze } from './bronze'
import { clay } from './clay'
import { wood } from './wood'

export type { SurfaceDef, SurfaceVariant, SurfaceTone, SurfaceFrame } from './core'

export const SURFACES: SurfaceDef[] = [
  paper,
  papyrus,
  silk,
  bamboo,
  stone,
  marble,
  slate,
  bronze,
  clay,
  wood
]

/** The setting value that keeps the app theme's own backdrop. */
export const THEME_SURFACE = 'theme'

export const SURFACE_IDS = SURFACES.map((s) => s.id)

export function surfaceById(id: string | null | undefined): SurfaceDef | null {
  return SURFACES.find((s) => s.id === id) || null
}

/** Light grounds (light / ink / medieval) take the light variant. */
export function surfaceVariant(isLight: boolean): SurfaceVariant {
  return isLight ? 'light' : 'dark'
}
