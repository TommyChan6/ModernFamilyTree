import { describe, it, expect } from 'vitest'
import {
  hairVolume,
  hairVolumeSteps,
  sampleGrid,
  transmittance
} from '../src/renderer/src/components/character/human3d/hairVolume'

// Strands (decimetres) packed as the hair system packs them: `points` per strand.
function pack(strands) {
  const points = strands[0].length / 3
  const pts = new Float32Array(strands.length * points * 3)
  strands.forEach((s, i) => pts.set(s, i * points * 3))
  return { pts, count: strands.length, points }
}

// A layer of straight strands hanging down (−y) in the plane z = z0.
function sheet(z0, n = 40, points = 12, len = 1.2) {
  const out = []
  for (let i = 0; i < n; i++) {
    const x = -0.6 + (1.2 * i) / (n - 1)
    const s = []
    for (let k = 0; k < points; k++) s.push(x, -(len * k) / (points - 1), z0)
    out.push(s)
  }
  return out
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('Hair volume', () => {
  // two layers of hair over a body (solid half-space z < −0.06)
  const body = (x, y, z) => (z < -0.06 ? 1 : 0)
  const strands = [...sheet(0.0), ...sheet(0.05)]
  const { pts, count, points } = pack(strands)
  const width = new Float32Array(count).fill(0.15)
  const r = hairVolume(pts, count, points, { width, solid: body, center: [0, 0.5, -1] })
  const at = (strand, k) => (strand * points + k) * 4
  const mid = Math.floor(points / 2)

  it('shades a patch as one surface: normals point out of the hair + body mass', () => {
    // every point of both layers faces +z (away from the body), smoothly
    for (const s of [5, 20, 45, 60]) {
      const o = at(s, mid)
      const n = [r.frames.frame[o], r.frames.frame[o + 1], r.frames.frame[o + 2]]
      expect(dot(n, [0, 0, 1])).toBeGreaterThan(0.8)
    }
    // neighbouring strands in a layer share their frame (no per-card jumps)
    const a = at(18, mid)
    const b = at(19, mid)
    const na = [r.frames.frame[a], r.frames.frame[a + 1], r.frames.frame[a + 2]]
    const nb = [r.frames.frame[b], r.frames.frame[b + 1], r.frames.frame[b + 2]]
    expect(dot(na, nb)).toBeGreaterThan(0.98)
  })

  it('darkens the inner layer (AO) and lights the outer one', () => {
    const inner = r.frames.frame[at(20, mid) + 3]
    const outer = r.frames.frame[at(60, mid) + 3]
    expect(outer).toBeGreaterThan(0.6)
    expect(inner).toBeLessThan(outer * 0.85)
  })

  it('averages the flow along the strands', () => {
    const o = at(30, mid)
    const f = [r.frames.flow[o], r.frames.flow[o + 1], r.frames.flow[o + 2]]
    expect(dot(f, [0, -1, 0])).toBeGreaterThan(0.95)
  })

  it('casts deep-opacity shadow: through the hair and the body, not out of it', () => {
    const p = [0, -0.6, 0.05]
    const out = transmittance(r.vol, p, [0, 0, 1])
    const through = transmittance(r.vol, [0, -0.6, 0], [0, 0, 1])
    const body = transmittance(r.vol, p, [0, 0, -1])
    expect(out).toBeGreaterThan(0.5)
    // the inner layer sits in the outer one's shade
    expect(through).toBeLessThan(out)
    // the body is opaque
    expect(body).toBeLessThan(0.05)
  })

  it('points an afro-like mass outward (strands growing ALONG the normal)', () => {
    // radial strands from a unit sphere: the flow is the normal itself
    const radial = []
    for (let i = 0; i < 300; i++) {
      const u = (i * 0.618034) % 1
      const v = ((i * 0.7548776) % 1) * 1.6 - 0.8
      const s = Math.sqrt(1 - v * v)
      const d = [Math.cos(u * Math.PI * 2) * s, v, Math.sin(u * Math.PI * 2) * s]
      const st = []
      for (let k = 0; k < 8; k++) {
        const rr = 1 + (0.6 * k) / 7
        st.push(d[0] * rr, d[1] * rr, d[2] * rr)
      }
      radial.push(st)
    }
    const p = pack(radial)
    const head = (x, y, z) => (Math.hypot(x, y, z) < 0.98 ? 1 : 0)
    const a = hairVolume(p.pts, p.count, p.points, { solid: head, center: [0, 0, 0] })
    let good = 0
    for (let i = 0; i < p.count; i++) {
      const o = (i * p.points + 6) * 3
      const q = [p.pts[o], p.pts[o + 1], p.pts[o + 2]]
      const l = Math.hypot(...q)
      const f = (i * p.points + 6) * 4
      const n = [a.frames.frame[f], a.frames.frame[f + 1], a.frames.frame[f + 2]]
      if (dot(n, [q[0] / l, q[1] / l, q[2] / l]) > 0.6) good++
    }
    expect(good / p.count).toBeGreaterThan(0.85)
  })

  it('is deterministic, and the sliced build equals the synchronous one', () => {
    const again = hairVolume(pts, count, points, { width, solid: body, center: [0, 0.5, -1] })
    expect(again.frames.frame).toEqual(r.frames.frame)
    expect(again.vol.dens).toEqual(r.vol.dens)
    const it2 = hairVolumeSteps(pts, count, points, { width, solid: body, center: [0, 0.5, -1] })
    let step = it2.next()
    let yields = 0
    while (!step.done) {
      yields++
      step = it2.next()
    }
    expect(yields).toBeGreaterThan(3)
    expect(step.value.frames.flow).toEqual(r.frames.flow)
  })

  it('lights the outer layer of a thick mass evenly and darkens what lies under it', () => {
    // four staggered layers of cards over the body: the outermost one must not
    // vary card to card (the patchwork a blurred density gave), the innermost
    // sits in the shade of three layers
    const layers = [0, 0.04, 0.08, 0.12]
    const st = []
    layers.forEach((z, l) =>
      st.push(...sheet(z, 30).map((s) => s.map((v, i) => (i % 3 === 0 ? v + l * 0.013 : v))))
    )
    const p = pack(st)
    const wd = new Float32Array(p.count).fill(0.15)
    const v = hairVolume(p.pts, p.count, p.points, { width: wd, solid: body, center: [0, 0.5, -1] })
    const aoOf = (strand, k) => {
      const o = (strand * p.points + k) * 4
      return (v.frames.frame[o + 3] + v.frames.flow[o + 3]) / 2
    }
    const outer = []
    const inner = []
    for (let s = 5; s < 25; s++)
      for (const k of [3, 6, 9]) {
        outer.push(aoOf(90 + s, k))
        inner.push(aoOf(s, k))
      }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
    const sd = (a) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)))
    expect(mean(outer)).toBeGreaterThan(0.85)
    expect(sd(outer)).toBeLessThan(0.06)
    expect(mean(inner)).toBeLessThan(0.35)
  })

  it('darkens only the edge of a card that a neighbour covers', () => {
    // a lower card (2 cm wide) with an upper one over its +x half
    const lower = sheet(0, 1)[0].map((v, i) => (i % 3 === 0 ? 0 : v))
    const upper = lower.map((v, i) => (i % 3 === 0 ? 0.11 : i % 3 === 2 ? 0.09 : v))
    const p = pack([lower, upper])
    const wd = new Float32Array([0.2, 0.2])
    const v = hairVolume(p.pts, p.count, p.points, { width: wd, solid: body, center: [0, 0.5, -1] })
    const o = (0 * p.points + 6) * 4
    // side = own tangent (−y) × normal (+z) = −x: the covered +x edge is the
    // −side (frame.w), the open −x edge the +side (flow.w)
    const covered = v.frames.frame[o + 3]
    const open = v.frames.flow[o + 3]
    expect(open).toBeGreaterThan(0.75)
    expect(covered).toBeLessThan(open * 0.75)
  })

  it('samples the grid trilinearly and returns 0 outside it', () => {
    const v = r.vol
    expect(sampleGrid(v, v.dens, 1e3, 0, 0)).toBe(0)
    const c = [v.min[0] + v.cell * 3.5, v.min[1] + v.cell * 4, v.min[2] + v.cell * 5]
    const i0 = (5 * v.ny + 4) * v.nx + 3
    const want = (v.dens[i0] + v.dens[i0 + 1]) / 2
    expect(sampleGrid(v, v.dens, c[0], c[1], c[2])).toBeCloseTo(want, 5)
  })
})
