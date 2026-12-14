// Trait change ticks on the Timeline (pure; drawn by TimelineTraitTicks.js).
// A person's temporal traits (shared/timeframes.ts) that are flagged
// "show in graph" mark each point where their value changes along the
// lifeline: "1968 · Blacksmith". Built once per data change; the renderer
// clips them to the drawn life and culls them to the viewport.

import { changePoints, type History, type TimedEntry } from '../../../../shared/timeframes'

export interface TraitTick {
  /** the ordinal (year) where the new value starts */
  year: number
  fieldId: string
  /** the value from here on, as words ('' = a gap: nothing recorded) */
  text: string
  /** the value before ('' = nothing recorded) */
  prevText: string
  /** a gap starts here (the old value ended, no new one) */
  gap: boolean
}

export interface TraitTickSource<T extends TimedEntry = TimedEntry> {
  fieldId: string
  history: History<T>
}

/**
 * Every change point of a person's displayed temporal traits, chronological.
 * Pieces whose words don't change (two periods with the same value) are not
 * a change. A first value that starts mid-life is one (nothing → Apprentice);
 * one held since before birth is clipped away by the renderer (`ticksInLife`).
 */
export function traitTicksFor<T extends TimedEntry>(
  sources: readonly TraitTickSource<T>[],
  text: (fieldId: string, value: unknown) => string
): TraitTick[] {
  const out: TraitTick[] = []
  for (const { fieldId, history } of sources) {
    let prev = history.win[0] ? text(fieldId, history.win[0].value) : ''
    for (const { at, entry } of changePoints(history)) {
      const now = entry ? text(fieldId, entry.value) : ''
      if (now === prev) continue
      out.push({ year: at, fieldId, text: now, prevText: prev, gap: now === '' })
      prev = now
    }
  }
  out.sort((a, b) => a.year - b.year || (a.fieldId < b.fieldId ? -1 : 1))
  return out
}

/** The ticks a life shows: after its first year, up to its end. */
export function ticksInLife(ticks: readonly TraitTick[], birth: number, end: number): TraitTick[] {
  return ticks.filter((t) => t.year > birth && t.year <= end)
}

/** Whole year of a tick (display). */
export const tickYear = (t: TraitTick): number => Math.floor(t.year + 1e-6)
