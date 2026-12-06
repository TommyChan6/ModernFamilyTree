import { describe, it, expect } from 'vitest'
import {
  LOADER_MOTIONS,
  LOADER_SETTINGS,
  pickLoaderMotion,
  nextTipIndex,
  weaveLayout,
  weaveFrame,
  weaveStill,
  WEAVE_CYCLE,
  WEAVE_TIMING
} from '../src/renderer/src/components/loader/loaderMotions'
import { ICON_STYLES, DEFAULT_ICON_STYLE, isIconStyle } from '../src/renderer/src/lib/iconStyles'
import en from '../src/renderer/src/i18n/locales/en.js'

describe('loader choice', () => {
  it('plays the chosen motion, the weave for anything unknown', () => {
    for (const m of LOADER_MOTIONS) expect(pickLoaderMotion(m, 7)).toBe(m)
    expect(pickLoaderMotion('nonsense')).toBe('weave')
    expect(pickLoaderMotion('')).toBe('weave')
  })
  it('rotate walks every motion once per lap, then starts over', () => {
    const lap = LOADER_MOTIONS.map((_, i) => pickLoaderMotion('rotate', i))
    expect(new Set(lap).size).toBe(LOADER_MOTIONS.length)
    expect(pickLoaderMotion('rotate', LOADER_MOTIONS.length)).toBe(lap[0])
    expect(pickLoaderMotion('rotate', -1)).toBe(lap[lap.length - 1])
    expect(pickLoaderMotion('rotate', NaN)).toBe(lap[0])
  })
  it('offers every motion plus rotate in the Style Studio, each labelled', () => {
    expect(LOADER_SETTINGS).toEqual([...LOADER_MOTIONS, 'rotate'])
    for (const id of LOADER_SETTINGS) expect(en.styleStudio.loading.motions[id]).toBeTruthy()
  })
})

describe('loading tips', () => {
  it('never repeats the previous tip when there is a choice', () => {
    const seq = [0, 0.2, 0.5, 0.99]
    for (const r of seq) {
      for (let prev = 0; prev < 5; prev++) expect(nextTipIndex(5, prev, () => r)).not.toBe(prev)
    }
    expect(nextTipIndex(1, 0)).toBe(0)
    expect(nextTipIndex(0, -1)).toBe(0)
  })
  it('has tips in English, each a single sentence-ish line', () => {
    const list = en.loadingTips.list
    expect(list.length).toBeGreaterThanOrEqual(12)
    for (const tip of list) {
      expect(tip.length).toBeLessThan(120)
      expect(tip).toMatch(/[.:!?]$/)
    }
  })
})

describe('the weave', () => {
  const L = weaveLayout()

  it('alternates over and under along a row and between neighbouring rows', () => {
    for (const row of L.rows) {
      for (let i = 1; i < row.over.length; i++) expect(row.over[i]).toBe(!row.over[i - 1])
    }
    for (let r = 1; r < L.rows.length; r++) {
      L.rows[r].over.forEach((o, i) => expect(o).toBe(!L.rows[r - 1].over[i]))
    }
  })

  it('cuts the weft exactly where it passes under a warp', () => {
    for (const row of L.rows) {
      const unders = row.over.filter((o) => !o).length
      expect(row.segments.length).toBe(unders + 1)
      L.warps.forEach((x, i) => {
        const hit = row.segments.some((s) => s.x0 < x && x < s.x1)
        expect(hit).toBe(row.over[i]) // visible over the warp only when it goes OVER
      })
    }
  })

  it('shuttles back and forth, rising row by row, ending where knot B waits', () => {
    L.rows.forEach((row, r) => {
      expect(row.dir).toBe(r % 2 === 0 ? 1 : -1)
      if (r) {
        expect(row.y).toBeLessThan(L.rows[r - 1].y)
        expect(row.from).toBe(L.rows[r - 1].to) // picks up where the last row left
      }
    })
    const last = L.rows[L.rows.length - 1]
    expect(Math.sign(L.knotB.x - last.to)).toBe(last.to === L.left ? -1 : 1)
    expect(L.knotA.y).toBe(L.rows[0].y)
  })

  it('weaves the rows in order, the shuttle always on the row being woven', () => {
    let prev = -1
    for (let t = 0; t < WEAVE_CYCLE - WEAVE_TIMING.fade; t += 0.05) {
      const f = weaveFrame(t, L)
      const done = f.rows.reduce((a, p) => a + p, 0)
      expect(done).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = done
      // a later row never starts before an earlier one finishes
      for (let r = 1; r < f.rows.length; r++) if (f.rows[r] > 0) expect(f.rows[r - 1]).toBe(1)
      if (f.shuttle.on) {
        const active = f.rows.findIndex((p) => p > 0 && p < 1)
        expect(active).toBeGreaterThanOrEqual(0)
        expect(f.shuttle.x).toBeGreaterThanOrEqual(L.left)
        expect(f.shuttle.x).toBeLessThanOrEqual(L.right)
        expect(f.shuttle.dir).toBe(L.rows[active].dir)
      }
    }
  })

  it('starts empty, ends with the finished cloth tied to both people, then fades and loops', () => {
    const start = weaveFrame(0, L)
    expect(start.rows.every((p) => p === 0)).toBe(true)
    expect(start.knotB).toBe(0)
    const still = weaveStill(L)
    expect(still.rows.every((p) => p === 1)).toBe(true)
    expect(still.lift.every((v) => Math.abs(v) < 1e-9)).toBe(true)
    expect(still.loops.every((v) => v === 1)).toBe(true)
    expect(still.tail).toBe(1)
    expect(still.knotA).toBeCloseTo(1)
    expect(still.knotB).toBe(1)
    expect(still.alpha).toBe(1)
    expect(still.shuttle.on).toBe(false)
    expect(weaveFrame(WEAVE_CYCLE - 0.01, L).alpha).toBeLessThan(0.1)
    expect(weaveFrame(WEAVE_CYCLE + 0.4, L)).toEqual(weaveFrame(0.4, L))
  })
})

describe('icon families', () => {
  it('defaults to the ink brush and labels every family', () => {
    expect(DEFAULT_ICON_STYLE).toBe('brush')
    expect(isIconStyle('neon')).toBe(true)
    expect(isIconStyle('emoji')).toBe(false)
    for (const id of ICON_STYLES) expect(en.styleStudio.icons.styles[id]).toBeTruthy()
  })
})
