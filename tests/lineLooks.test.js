import { describe, it, expect } from 'vitest'
import {
  ALL_LINES,
  LINE_BODIES,
  LINE_CAPS,
  NATURAL_LOOK,
  DIRECTIONAL_BODIES,
  sanitizeLineLooks,
  lookFor,
  setLookPart,
  resolveCap,
  capGeom,
  bodyExtent,
  dashFor
} from '../src/renderer/src/components/graph/lineLooks'

describe('line look catalog', () => {
  it('has unique ids and the shader ids the link shader expects', () => {
    const bodies = LINE_BODIES.map((b) => b.id)
    const caps = LINE_CAPS.map((c) => c.id)
    expect(new Set(bodies).size).toBe(bodies.length)
    expect(new Set(caps).size).toBe(caps.length)
    // LinkMaterial.js: bodyShape() / capShape() branch on these numbers.
    const bodyN = Object.fromEntries(LINE_BODIES.map((b) => [b.id, b.n]))
    expect(bodyN).toMatchObject({ solid: 1, dotted: 2, double: 3, glow: 4, taper: 5 })
    expect(bodyN).toMatchObject({ fade: 6, brush: 7, arrows: 8 })
    const capN = Object.fromEntries(LINE_CAPS.map((c) => [c.id, c.n]))
    expect(capN).toMatchObject({ none: 0, arrow: 1, chevron: 2, dart: 3, dot: 4 })
    expect(capN).toMatchObject({ circle: 5, diamond: 6, bar: 7, fade: 8 })
  })
})

describe('resolving a relationship type’s look', () => {
  it('is natural when nothing is set', () => {
    expect(lookFor({}, 'spouse')).toEqual(NATURAL_LOOK)
    expect(lookFor(null, 'spouse')).toEqual(NATURAL_LOOK)
  })

  it('layers the type over All relationships over natural', () => {
    const looks = {
      [ALL_LINES]: { body: 'glow', end: 'dot' },
      spouse: { body: 'double' }
    }
    expect(lookFor(looks, 'spouse')).toEqual({
      start: 'none',
      body: 'double',
      end: 'dot',
      reverse: false
    })
    expect(lookFor(looks, 'friends')).toEqual({
      start: 'none',
      body: 'glow',
      end: 'dot',
      reverse: false
    })
  })

  it('inherits Reverse, and a type can switch it back off', () => {
    const looks = { [ALL_LINES]: { body: 'taper', reverse: true }, spouse: { reverse: false } }
    expect(lookFor(looks, 'friends').reverse).toBe(true)
    expect(lookFor(looks, 'spouse').reverse).toBe(false)
    expect(lookFor({}, 'spouse').reverse).toBe(false)
  })

  it('knows which main lines run one way', () => {
    for (const id of ['taper', 'fade', 'brush', 'arrows'])
      expect(DIRECTIONAL_BODIES.has(id)).toBe(true)
    for (const id of ['auto', 'solid', 'dashed', 'dotted', 'double', 'glow'])
      expect(DIRECTIONAL_BODIES.has(id)).toBe(false)
  })

  it('puts natural arrows only on the end of one-way lines', () => {
    expect(resolveCap('auto', true, true)).toBe('arrow')
    expect(resolveCap('auto', true, false)).toBe('none')
    expect(resolveCap('auto', false, true)).toBe('none')
    expect(resolveCap('dot', false, false)).toBe('dot')
  })
})

describe('editing looks', () => {
  it('sets and clears one part without touching the rest', () => {
    let looks = setLookPart({}, 'spouse', 'end', 'diamond')
    looks = setLookPart(looks, 'spouse', 'body', 'dotted')
    expect(looks).toEqual({ spouse: { end: 'diamond', body: 'dotted' } })
    looks = setLookPart(looks, 'spouse', 'end', null)
    expect(looks).toEqual({ spouse: { body: 'dotted' } })
    // an emptied look disappears (the type follows All relationships again)
    expect(setLookPart(looks, 'spouse', 'body', null)).toEqual({})
  })

  it('stores Reverse as its own field (false is a real override)', () => {
    let looks = setLookPart({}, 'spouse', 'reverse', false)
    expect(looks).toEqual({ spouse: { reverse: false } })
    looks = setLookPart(looks, 'spouse', 'reverse', true)
    expect(looks).toEqual({ spouse: { reverse: true } })
    expect(setLookPart(looks, 'spouse', 'reverse', null)).toEqual({})
  })

  it('never mutates its input', () => {
    const before = { spouse: { body: 'glow' } }
    const frozen = JSON.stringify(before)
    setLookPart(before, 'spouse', 'body', 'brush')
    expect(JSON.stringify(before)).toBe(frozen)
  })

  it('sanitizes stored looks', () => {
    expect(sanitizeLineLooks(null)).toEqual({})
    expect(sanitizeLineLooks([1, 2])).toEqual({})
    expect(
      sanitizeLineLooks({
        spouse: { body: 'double', end: 'laser', start: 3, reverse: 'yes' },
        likes: { reverse: true },
        junk: 'x',
        empty: { body: 'nope' },
        '*': { start: 'bar' }
      })
    ).toEqual({ spouse: { body: 'double' }, likes: { reverse: true }, '*': { start: 'bar' } })
  })
})

describe('cap geometry', () => {
  const caps = LINE_CAPS.map((c) => c.id).filter((id) => id !== 'auto' && id !== 'none')

  it('hides every cap at size 0 and shrinks it smoothly', () => {
    for (const id of caps) {
      expect(capGeom(id, 0, 1).len).toBe(0)
      const small = capGeom(id, 2, 4),
        full = capGeom(id, 9, 4)
      expect(small.len).toBeLessThan(full.len)
    }
    expect(capGeom('none', 9, 1).len).toBe(0)
  })

  it('stops the line inside the cap, never past its far side', () => {
    for (const id of caps)
      for (const lw of [0.5, 1, 2.5]) {
        const g = capGeom(id, 9, lw)
        expect(g.bodyEnd).toBeGreaterThanOrEqual(0)
        expect(g.bodyEnd).toBeLessThanOrEqual(g.len + 1e-9)
      }
  })

  it('makes arrows broader than the line they finish', () => {
    for (const id of ['arrow', 'dart'])
      for (const lw of [0.5, 1, 2.5]) {
        const g = capGeom(id, 9, lw)
        expect(g.half).toBeGreaterThan(lw)
        // where the line stops, the arrow is exactly as wide as the line
        expect((g.half * g.bodyEnd) / g.len).toBeCloseTo(Math.min(lw, g.half), 9)
      }
  })

  it('pads the ribbon for wide bodies', () => {
    expect(bodyExtent('solid', 1)).toBe(1)
    expect(bodyExtent('glow', 1)).toBeGreaterThan(3)
    expect(bodyExtent('double', 1)).toBeGreaterThan(1)
    expect(bodyExtent('brush', 1, 1.6)).toBeCloseTo(1.6)
    const [dash, gap] = dashFor(1)
    expect(dash).toBeGreaterThan(0)
    expect(gap).toBeGreaterThan(0)
  })
})
