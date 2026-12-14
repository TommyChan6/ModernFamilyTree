import { describe, it, expect } from 'vitest'
import {
  sideOfParent,
  sideLabel,
  parentSideColors,
  sideColor,
  parentSideStroke,
  parentOf,
  SIDE_FADE,
  DARK_MIN_L,
  LIGHT_MAX_L,
  sideEnds,
  sideForGround,
  sideLightness
} from '../src/renderer/src/components/graph/parentSides'
import {
  isPaternal,
  isMaternal,
  getLinkStroke
} from '../src/renderer/src/components/graph/linkHelpers.js'
import {
  pictureToScreen,
  pictureToWorld,
  worldToScreenM,
  apply3,
  cssMatrix3d,
  corners,
  worldToPicture,
  fitToBounds,
  resizeFromCorner,
  rotateTo,
  moveBy,
  snapToBounds,
  blendLook,
  downscaleSize,
  meshTriangles,
  triangleAffine,
  MIN_SIDE,
  FIT_PAD
} from '../src/renderer/src/components/graph/background/bgPlacement'
import { worldToScreen } from '../src/renderer/src/components/graph/webgl/coords.js'

const GS = {
  maleColor: '#3a7bd5',
  femaleColor: '#c95fa0',
  parentChildColor: '#8b6cc5',
  adoptedColor: '#2bb3a3',
  fatherColor: '',
  motherColor: '',
  parentSides: true,
  parentSideFade: true
}

describe('parent sides', () => {
  it('reads the side from gender_t, falling back to the legacy strings', () => {
    expect(sideOfParent({ gender_t: 0 })).toBe(0)
    expect(sideOfParent({ gender_t: 1 })).toBe(1)
    expect(sideOfParent({ gender_t: 0.3 })).toBe(0.3)
    expect(sideOfParent({ gender_t: 7 })).toBe(1) // clamped
    expect(sideOfParent({ gender: 'male' })).toBe(0)
    expect(sideOfParent({ gender: 'female' })).toBe(1)
    expect(sideOfParent({ gender: 'Other' })).toBe(null)
    expect(sideOfParent({ gender_t: null, gender: '' })).toBe(null)
    expect(sideOfParent(null)).toBe(null)
    expect(sideLabel(0.2)).toBe('father')
    expect(sideLabel(0.8)).toBe('mother')
    expect(sideLabel(0.5)).toBe(null)
    expect(sideLabel(null)).toBe(null)
  })

  it("'' follows the gender colours; a custom hex wins; garbage falls back", () => {
    expect(parentSideColors(GS)).toEqual({ father: '#3a7bd5', mother: '#c95fa0' })
    expect(parentSideColors({ ...GS, fatherColor: '#112233' }).father).toBe('#112233')
    expect(parentSideColors({ ...GS, motherColor: 'red' }).mother).toBe('#c95fa0')
  })

  it('mixes in-between genders along the side gradient', () => {
    const c = parentSideColors(GS)
    expect(sideColor(0, c)).toBe(c.father)
    expect(sideColor(1, c)).toBe(c.mother)
    const mid = sideColor(0.5, c)
    expect(mid).not.toBe(c.father)
    expect(mid).not.toBe(c.mother)
  })

  it('colours only vertical bonds whose parent has a gender, fading to the child', () => {
    const dad = { id: 'a', gender_t: 0 }
    const d = { type: 'parent_child', source: dad, person_a_id: 'a' }
    const s = parentSideStroke(d, 'vertical', parentOf(d), GS, GS.parentChildColor)
    expect(s.color).toBe('#3a7bd5')
    expect(s.side).toBe('father')
    expect(s.colorEnd).not.toBe(s.color) // fades toward the normal colour
    const noFade = parentSideStroke(d, 'vertical', dad, { ...GS, parentSideFade: false }, '#8b6cc5')
    expect(noFade.colorEnd).toBe(noFade.color)
    expect(parentSideStroke(d, 'horizontal', dad, GS, '#8b6cc5')).toBe(null)
    expect(parentSideStroke(d, 'vertical', { gender_t: null }, GS, '#8b6cc5')).toBe(null)
    // adoptive bonds are softened toward their own colour
    const ad = parentSideStroke({ ...d, type: 'adopted' }, 'vertical', dad, GS, GS.adoptedColor)
    expect(ad.color).not.toBe('#3a7bd5')
    expect(SIDE_FADE).toBeGreaterThan(0)
  })

  it('lifts side colours on dark grounds and keeps father / mother apart at the child end', () => {
    const dad = { id: 'a', gender_t: 0 }
    const mum = { id: 'b', gender_t: 1 }
    const d = (p) => ({ type: 'parent_child', source: p, person_a_id: p.id })
    for (const ground of ['dark', 'light']) {
      const f = parentSideStroke(d(dad), 'vertical', dad, GS, GS.parentChildColor, { ground })
      const m = parentSideStroke(d(mum), 'vertical', mum, GS, GS.parentChildColor, { ground })
      if (ground === 'dark') {
        expect(sideLightness(f.color)).toBeGreaterThanOrEqual(DARK_MIN_L - 0.01)
        expect(sideLightness(m.color)).toBeGreaterThanOrEqual(DARK_MIN_L - 0.01)
      } else {
        expect(sideLightness(f.color)).toBeLessThanOrEqual(LIGHT_MAX_L + 0.01)
        expect(sideLightness(m.color)).toBeLessThanOrEqual(LIGHT_MAX_L + 0.01)
      }
      // the child ends still differ clearly: blue-ish vs pink-ish
      const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
      const [fr, , fb] = rgb(f.colorEnd)
      const [mr, , mb] = rgb(m.colorEnd)
      expect(fb - fr).toBeGreaterThan(mb - mr + 40)
    }
    expect(SIDE_FADE).toBeLessThanOrEqual(0.4) // ≥ 60% of the side colour at the child
    expect(sideForGround('#3a7bd5', null)).toBe('#3a7bd5')
    expect(sideEnds('#3a7bd5', '#8b6cc5', false, 'dark').colorEnd).toBe(
      sideEnds('#3a7bd5', '#8b6cc5', false, 'dark').color
    )
  })

  it('parentOf prefers the resolved source node, else looks the id up', () => {
    const p = { id: 'x', gender_t: 1 }
    expect(parentOf({ type: 'parent_child', source: p })).toBe(p)
    expect(parentOf({ type: 'parent_child', source: 'x', person_a_id: 'x' }, () => p)).toBe(p)
    expect(parentOf({ type: 'parent_child', source: 'x' })).toBe(null)
  })

  it('the Lineage lens uses gender_t and the palette colours (no literals)', () => {
    const persons = [
      { id: 'm', gender: 'Custom', gender_t: 0.1 },
      { id: 'f', gender: '', gender_t: 0.9 },
      { id: 'u', gender: '' }
    ]
    const link = (a) => ({ type: 'parent_child', person_a_id: a, source: a })
    expect(isPaternal(link('m'), persons)).toBe(true)
    expect(isMaternal(link('f'), persons)).toBe(true)
    expect(isPaternal(link('u'), persons)).toBe(false)
    expect(isMaternal(link('u'), persons)).toBe(false)
    expect(getLinkStroke(link('m'), 'paternal', GS, persons)).toBe('#3a7bd5')
    expect(getLinkStroke(link('f'), 'maternal', { ...GS, motherColor: '#aa0000' }, persons)).toBe(
      '#aa0000'
    )
    expect(getLinkStroke(link('f'), 'paternal', GS, persons)).toBe(GS.parentChildColor)
  })
})

const close = (a, b, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps)

describe('background placement', () => {
  const P = { x: 100, y: -40, w: 800, h: 400, rot: 0.3 }

  it('maps picture corners onto the placement corners', () => {
    const m = pictureToWorld(P, 1600, 800)
    const cs = corners(P)
    const pts = [
      [0, 0],
      [1600, 0],
      [1600, 800],
      [0, 800]
    ].map(([x, y]) => apply3(m, x, y))
    pts.forEach((p, i) => {
      close(p.x, cs[i].x)
      close(p.y, cs[i].y)
    })
    const back = worldToPicture(P, cs[2].x, cs[2].y)
    close(back.x, 1)
    close(back.y, 1)
  })

  it('matches coords.worldToScreen exactly, flat, stretched and tilted', () => {
    const cams = [
      { x: 30, y: 20, k: 0.7 },
      { x: -10, y: 50, k: 1.3, sx: 1.4, sy: 0.8 },
      { x: 400, y: 300, k: 0.9, tl: 0.7, yw: 0.4, vw: 1280, vh: 800 }
    ]
    for (const t of cams) {
      const m = worldToScreenM(t)
      for (const [wx, wy] of [
        [0, 0],
        [120, -300],
        [-500, 260]
      ]) {
        const a = apply3(m, wx, wy)
        const b = worldToScreen(wx, wy, t)
        close(a.x, b.x, 1e-6)
        close(a.y, b.y, 1e-6)
      }
      // the full picture → screen chain agrees too
      const ms = pictureToScreen(P, 100, 50, t)
      const c = corners(P)[1]
      const s = apply3(ms, 100, 0)
      const ref = worldToScreen(c.x, c.y, t)
      close(s.x, ref.x, 1e-6)
      close(s.y, ref.y, 1e-6)
    }
  })

  it('writes a column-major matrix3d normalised to w = 1 at the origin', () => {
    const css = cssMatrix3d(worldToScreenM({ x: 5, y: 7, k: 2 }))
    expect(css).toBe('matrix3d(2,0,0,0,0,2,0,0,0,0,1,0,5,7,0,1)')
  })

  it('fit-to-tree covers the padded bounds at the picture aspect', () => {
    const b = { minX: -100, minY: -50, maxX: 300, maxY: 150 }
    const f = fitToBounds(2, b)
    expect(f.rot).toBe(0)
    close(f.w / f.h, 2)
    expect(f.x - f.w / 2).toBeLessThanOrEqual(b.minX - FIT_PAD + 1e-9)
    expect(f.x + f.w / 2).toBeGreaterThanOrEqual(b.maxX + FIT_PAD - 1e-9)
    expect(f.y - f.h / 2).toBeLessThanOrEqual(b.minY - FIT_PAD + 1e-9)
    expect(f.y + f.h / 2).toBeGreaterThanOrEqual(b.maxY + FIT_PAD - 1e-9)
    // a tall picture covers by height
    const tall = fitToBounds(0.5, b)
    close(tall.w / tall.h, 0.5)
    expect(tall.w).toBeGreaterThanOrEqual(b.maxX - b.minX + 2 * FIT_PAD - 1e-9)
    expect(fitToBounds(1.5, null).w).toBe(1600)
  })

  it('corner resize pins the opposite corner and keeps the aspect (Shift = free)', () => {
    const before = corners(P)
    const dragged = resizeFromCorner(P, 2, { x: before[2].x + 120, y: before[2].y + 10 })
    const after = corners(dragged)
    close(after[0].x, before[0].x, 1e-6)
    close(after[0].y, before[0].y, 1e-6)
    close(dragged.w / dragged.h, P.w / P.h, 1e-9)
    expect(dragged.w).toBeGreaterThan(P.w)
    const free = resizeFromCorner({ ...P, rot: 0 }, 1, { x: 1000, y: -1000 }, true)
    const pinned = corners({ ...P, rot: 0 })[3]
    const fc = corners(free)[3]
    close(fc.x, pinned.x)
    close(fc.y, pinned.y)
    expect(free.w / free.h).not.toBeCloseTo(2)
    // never collapses below the minimum
    const tiny = resizeFromCorner(P, 2, { x: before[0].x, y: before[0].y })
    expect(Math.min(tiny.w, tiny.h)).toBeGreaterThanOrEqual(MIN_SIDE - 1e-9)
  })

  it('rotates about the centre, snapping with a step', () => {
    const p0 = { x: 0, y: 0, w: 100, h: 100, rot: 0 }
    const r = rotateTo(p0, { x: 0, y: -50 }, { x: 50, y: 0 })
    close(r.rot, Math.PI / 2)
    const snapped = rotateTo(p0, { x: 0, y: -50 }, { x: 50, y: -46 }, Math.PI / 12)
    close(snapped.rot / (Math.PI / 12), Math.round(snapped.rot / (Math.PI / 12)))
    expect(moveBy(p0, 3, 4)).toMatchObject({ x: 3, y: 4 })
  })

  it('snaps a moved edge onto the tree bounds within tolerance only', () => {
    const b = { minX: 0, minY: 0, maxX: 100, maxY: 100 }
    const p = { x: 50 + 3, y: 300, w: 100 + 2 * FIT_PAD, h: 50, rot: 0 }
    const s = snapToBounds(p, b, 5)
    close(s.p.x, 50)
    expect(s.guides.x.length).toBe(1)
    expect(s.guides.y.length).toBe(0)
    expect(snapToBounds({ ...p, rot: 0.2 }, b, 5).p).toEqual({ ...p, rot: 0.2 })
    expect(snapToBounds(p, b, 1).p.x).toBe(p.x)
  })

  it('looks: multiply / soft-light pass through, tint follows the theme', () => {
    expect(blendLook('normal', 'dark')).toEqual({ mix: 'normal', filter: 'none' })
    expect(blendLook('multiply', 'light').mix).toBe('multiply')
    expect(blendLook('soft-light', 'ink').mix).toBe('soft-light')
    // over a near-black ground multiply / soft light would vanish: night equivalents
    expect(blendLook('multiply', 'dark').mix).toBe('luminosity')
    expect(blendLook('soft-light', 'dark').mix).toBe('screen')
    expect(blendLook('tint', 'dark').mix).toBe('screen') // inverted: light lines at night
    expect(blendLook('tint', 'dark').filter).toContain('invert')
    for (const th of ['light', 'ink', 'medieval'])
      expect(blendLook('tint', th).mix).toBe('multiply')
    expect(blendLook('bogus', 'light').mix).toBe('normal')
  })

  it('downscales to the cap, never up', () => {
    expect(downscaleSize(8000, 4000, 4096)).toEqual({ w: 4096, h: 2048 })
    expect(downscaleSize(300, 200, 4096)).toEqual({ w: 300, h: 200 })
    expect(downscaleSize(1, 90000, 4096)).toEqual({ w: 1, h: 4096 })
  })

  it('draws a homography as affine triangles that land on the projected corners', () => {
    const t = { x: 400, y: 300, k: 0.9, tl: 0.8, yw: 0, vw: 1280, vh: 800 }
    const m = pictureToScreen(P, 200, 100, t)
    const tris = meshTriangles(m, 200, 100, 8)
    expect(tris.length).toBe(8 * 8 * 2)
    for (const tr of tris.slice(0, 6)) {
      const A = triangleAffine(tr.src, tr.dst)
      for (let i = 0; i < 3; i++) {
        const s = tr.src[i]
        close(A[0] * s.x + A[2] * s.y + A[4], tr.dst[i].x, 1e-6)
        close(A[1] * s.x + A[3] * s.y + A[5], tr.dst[i].y, 1e-6)
      }
    }
    // flat = one exact cell
    expect(
      meshTriangles(pictureToScreen(P, 200, 100, { x: 0, y: 0, k: 1 }), 200, 100, 8).length
    ).toBe(2)
  })
})
