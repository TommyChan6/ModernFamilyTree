// Census ages in PHYSICAL years (shared/physicalAge.ts) — a pure correction
// laid over censusMath's calendar readings, so the swept index stays as it
// is. Who is alive keeps the census rules (calendar birth → end); only the
// AGES of people whose body keeps its own clock change. When none of them is
// alive in the year the reading is returned untouched (O(altered)); when one
// is, mean/median/oldest are recomputed over the living (O(alive)) and the
// pyramid moves just those people between bands. Tests: physicalAge.test.js.

import type { AgePyramid, CensusIndex, CensusSnapshot } from './censusMath'

/** id → physical age (whole or fractional years) in the year, or null when
 *  the person has no physical age then (keeps the calendar age). */
export type PhysicalAgeFn = (id: string, year: number) => number | null

const slots = new WeakMap<CensusIndex, Map<string, number>>()
function slotOf(index: CensusIndex): Map<string, number> {
  let m = slots.get(index)
  if (!m) {
    m = new Map(index.ids.map((id, i) => [id, i]))
    slots.set(index, m)
  }
  return m
}

/** The altered people alive in Y (census rules): index slot → physical age. */
function alteredAlive(
  index: CensusIndex,
  Y: number,
  altered: Iterable<string>,
  ageOf: PhysicalAgeFn
): Map<number, number> {
  const out = new Map<number, number>()
  const slot = slotOf(index)
  for (const id of altered) {
    const i = slot.get(id)
    if (i == null) continue
    if (index.birthYearOf[i] > Y || index.endYearOf[i] < Y) continue
    const a = ageOf(id, Y)
    if (a != null) out.set(i, Math.max(0, Math.floor(a + 1e-9)))
  }
  return out
}

/** A census reading with physical ages (mean, median, oldest). */
export function physicalSnapshot(
  index: CensusIndex,
  snap: CensusSnapshot,
  altered: Iterable<string>,
  ageOf: PhysicalAgeFn
): CensusSnapshot {
  if (!snap.alive) return snap
  const Y = snap.year
  const alt = alteredAlive(index, Y, altered, ageOf)
  if (!alt.size) return snap
  const ages: number[] = []
  let sum = 0
  let oldest = -1
  let oldestAge = -Infinity
  for (let i = 0; i < index.ids.length; i++) {
    const b = index.birthYearOf[i]
    if (b > Y) break // ids are in birth order
    if (index.endYearOf[i] < Y) continue
    const a = alt.get(i) ?? Y - b
    ages.push(a)
    sum += a
    if (a > oldestAge) {
      oldestAge = a
      oldest = i
    }
  }
  if (!ages.length) return snap
  ages.sort((x, y) => x - y)
  const n = ages.length
  const median = n % 2 ? ages[(n - 1) / 2] : (ages[n / 2 - 1] + ages[n / 2]) / 2
  return {
    ...snap,
    meanAge: sum / n,
    medianAge: median,
    oldestId: oldest >= 0 ? index.ids[oldest] : snap.oldestId,
    oldestAge: oldest >= 0 ? oldestAge : snap.oldestAge
  }
}

/** The age pyramid with the altered living moved to their physical band. */
export function physicalPyramid(
  index: CensusIndex,
  pyr: AgePyramid,
  altered: Iterable<string>,
  ageOf: PhysicalAgeFn
): AgePyramid {
  const Y = pyr.year
  const alt = alteredAlive(index, Y, altered, ageOf)
  if (!alt.size || !pyr.bands.length) return pyr
  const bands = pyr.bands.map((b) => ({ ...b }))
  const size = bands.length > 1 ? bands[1].from - bands[0].from : 10
  const bandOf = (age: number) => bands[Math.min(bands.length - 1, Math.floor(age / size))]
  const key = (g: number): 'male' | 'female' | 'other' =>
    g === 0 ? 'male' : g === 1 ? 'female' : 'other'
  for (const [i, phys] of alt) {
    const k = key(index.genderOf[i])
    const from = bandOf(Y - index.birthYearOf[i])
    const to = bandOf(phys)
    if (from === to) continue
    from[k] = Math.max(0, from[k] - 1)
    to[k]++
  }
  let max = 0
  for (const b of bands) max = Math.max(max, b.male, b.female, b.other)
  return { year: Y, bands, max }
}
