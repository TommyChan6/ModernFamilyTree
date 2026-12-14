// The renderer's physical-age registry. The store publishes ONE computed map
// (personId → Worldline, only for people whose aging is bent — see
// shared/physicalAge.ts); every age reader asks here. Reading `worldlineOf`
// inside a computed / render tracks the published computed, so readers
// refresh when an anomaly or a birth/death changes. Empty until published
// (pure tests of peopleLayout etc. see ordinary ages).

import type { Ref } from 'vue'
import { ageAt, type Worldline } from '../../../shared/physicalAge'

let source: Readonly<Ref<Map<string, Worldline>>> | null = null

/** Called once by the store with its `worldlines` computed. */
export function publishWorldlines(ref: Readonly<Ref<Map<string, Worldline>>>): void {
  source = ref
}

/** The person's worldline when their aging is bent, else null. */
export function worldlineOf(id: string | null | undefined): Worldline | null {
  if (!source || !id) return null
  return source.value.get(id) || null
}

/** Every bent worldline (for views that draw them all). */
export function allWorldlines(): Map<string, Worldline> {
  return source ? source.value : new Map()
}

/**
 * The physical age (whole years) to show for `id` in calendar year `refYear`
 * — or `undefined` when their aging is ordinary (the caller falls back to
 * its calendar math). null = no age (before they ever appear).
 */
export function physicalAgeFor(
  id: string | null | undefined,
  refYear: number
): number | null | undefined {
  const w = worldlineOf(id)
  if (!w) return undefined
  const a = ageAt(w, refYear)
  return a == null ? null : Math.floor(a + 1e-9)
}
