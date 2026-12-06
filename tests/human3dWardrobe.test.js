// Pure garment math for the 3D character's wardrobe: drape envelopes,
// iso-line cutting + rims + distances, and the fitted shoe last.
import { describe, it, expect } from 'vitest'
import {
  polarHull,
  hangingEnvelope,
  drapeTube,
  tubeCoords,
  perpRef,
  foldRidge,
  noise3,
  radialEnvelope,
  roundGrid
} from '../src/renderer/src/components/character/human3d/clothDrape'
import {
  cutQuads,
  cutAttribute,
  boundaryLoops,
  meshGraph,
  isoDistance,
  dropIslands,
  rollRim,
  collarStrip,
  triNormals
} from '../src/renderer/src/components/character/human3d/clothCut'
import {
  buildShoe,
  footFrame,
  pushOutOfLast,
  toFoot
} from '../src/renderer/src/components/character/human3d/shoeMesh'

/** A W×H grid of quads in the xy-plane (z = 0), unit spacing. */
function grid(W, H) {
  const pos = []
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) pos.push(i, j, 0)
  const quads = []
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = j * (W + 1) + i
      quads.push(a, a + 1, a + W + 2, a + W + 1)
    }
  return { pos: Float32Array.from(pos), quads: Uint32Array.from(quads) }
}

const quadTris = (q) => {
  const t = []
  for (let i = 0; i < q.length; i += 4) t.push(q[i], q[i + 1], q[i + 2], q[i], q[i + 2], q[i + 3])
  return Uint32Array.from(t)
}

describe('clothDrape', () => {
  it('polarHull fills a notch and keeps a convex profile', () => {
    const K = 32
    const circle = Array.from({ length: K }, () => 1)
    const h = polarHull(circle)
    for (let k = 0; k < K; k++) expect(h[k]).toBeGreaterThan(0.98)
    const notched = circle.slice()
    notched[5] = 0.5
    const hn = polarHull(notched)
    expect(hn[5]).toBeGreaterThan(0.95)
    // missing samples are bridged too
    notched[9] = NaN
    expect(polarHull(notched)[9]).toBeGreaterThan(0.95)
  })

  it('hangingEnvelope only tapers by the allowed drop', () => {
    const e = hangingEnvelope(Float64Array.from([1, NaN, 0.5, 0.9, 0.2]), 0.1)
    expect(Array.from(e).map((v) => +v.toFixed(3))).toEqual([1, 0.9, 0.8, 0.9, 0.8])
  })

  it('tubeCoords measures radius and angle round the axis', () => {
    const tube = { origin: [0, 0, 0], axis: [0, -1, 0], ref: [0, 0, 1] }
    const c = tubeCoords(tube, 0, -2, 1)
    expect(c.t).toBeCloseTo(2)
    expect(c.rad).toBeCloseTo(1)
    expect(c.ang).toBeCloseTo(0)
    expect(perpRef([0, 1, 0], [0.3, 0.5, 1])[1]).toBeCloseTo(0)
  })

  it('drapeTube bridges a groove, never pushes inward, respects max slack', () => {
    // a vertical cylinder of radius 1 with a groove (radius 0.6) round y = -1
    const pos = []
    const rads = []
    for (let j = 0; j <= 30; j++) {
      const y = -j * 0.1
      const r = Math.abs(y + 1) < 0.15 ? 0.6 : 1
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r)
        rads.push(r)
      }
    }
    const P = Float32Array.from(pos)
    const n = P.length / 3
    const w = new Float32Array(n).fill(1)
    const out = new Float32Array(n * 3)
    const slack = new Float32Array(n)
    const tube = { origin: [0, 0.1, 0], axis: [0, -1, 0], ref: [0, 0, 1] }
    drapeTube(P, w, tube, { slope: 0.2, hull: 1, maxSlack: 0.3, bins: 48 }, out, slack)
    let grooveMax = 0
    for (let i = 0; i < n; i++) {
      // radial push only (never inward)
      const x = P[i * 3]
      const z = P[i * 3 + 2]
      const dot = out[i * 3] * x + out[i * 3 + 2] * z
      expect(dot).toBeGreaterThanOrEqual(-1e-6)
      expect(slack[i]).toBeLessThanOrEqual(0.3 + 1e-5)
      if (rads[i] < 1) grooveMax = Math.max(grooveMax, slack[i])
    }
    expect(grooveMax).toBeGreaterThan(0.25)
  })

  it('roundGrid caps a cone tip and leaves flat cloth alone', () => {
    const rows = 21
    const K = 64
    const g = new Float64Array(rows * K)
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < K; k++) {
        const kk = Math.min(k, K - k)
        const d = Math.hypot((r - 10) * 0.1, kk * ((2 * Math.PI) / K))
        g[r * K + k] = 1 + Math.max(0, 0.1 - d * 0.5)
      }
    const before = Float64Array.from(g)
    roundGrid(g, rows, K, 0.1, () => 0.5)
    // never lowers a cell; the tip stays; its flanks rise into a cap
    for (let i = 0; i < g.length; i++) expect(g[i]).toBeGreaterThanOrEqual(before[i] - 1e-12)
    expect(g[10 * K]).toBeCloseTo(1.1, 6)
    expect(g[9 * K] - before[9 * K]).toBeGreaterThan(0.02)
    // far from the bump the surface is untouched
    expect(g[0 * K + 32]).toBeCloseTo(1, 6)
  })

  it('drapeTube rise spans a dip from the bulge below it (a sleeve over the elbow)', () => {
    // radius profile down a tube: bicep 1, elbow dip 0.7, forearm bulge 0.9
    const prof = (y) => (y > -1 ? 1 : y > -1.6 ? 0.7 : 0.9)
    const pos = []
    for (let j = 0; j <= 30; j++) {
      const y = -j * 0.1
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2
        pos.push(Math.sin(a) * prof(y), y, Math.cos(a) * prof(y))
      }
    }
    const P = Float32Array.from(pos)
    const n = P.length / 3
    const w = new Float32Array(n).fill(1)
    const tube = { origin: [0, 0.1, 0], axis: [0, -1, 0], ref: [0, 0, 1] }
    const dip = (opts) => {
      const out = new Float32Array(n * 3)
      const slack = new Float32Array(n)
      drapeTube(P, w, tube, { hull: 1, maxSlack: 0.5, bins: 48, ...opts }, out, slack)
      // the push at the bottom of the dip (y = -1.5)
      return slack[15 * 48]
    }
    // steep taper alone: the cloth drops into the dip; carried up from the
    // forearm it stays near the forearm's girth
    expect(dip({ slope: 1 })).toBeLessThan(0.08)
    expect(dip({ slope: 1, rise: 0.1 })).toBeGreaterThan(0.12)
  })

  it('fold helpers are bounded and deterministic', () => {
    for (let x = -2; x < 2; x += 0.037) {
      expect(foldRidge(x)).toBeGreaterThanOrEqual(-0.5 - 1e-9)
      expect(foldRidge(x)).toBeLessThanOrEqual(0.5 + 1e-9)
      const v = noise3(x, x * 1.3, -x)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      expect(noise3(x, x * 1.3, -x)).toBe(v)
    }
  })
})

describe('radialEnvelope', () => {
  it('recovers the radius of a sphere in every direction, gaps filled', () => {
    const pts = []
    for (let i = 0; i < 4000; i++) {
      const u = (i * 0.618034) % 1
      const v = (i * 0.754877) % 1
      const phi = Math.acos(1 - 2 * u)
      const th = v * Math.PI * 2
      if (phi > 2.2) continue
      pts.push(
        2 + Math.sin(phi) * Math.sin(th) * 1.5,
        1 + Math.cos(phi) * 1.5,
        Math.sin(phi) * Math.cos(th) * 1.5
      )
    }
    const env = radialEnvelope(pts, [2, 1, 0], 20, 40, Math.PI * 0.7)
    for (const d of [
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 1],
      [-0.6, 0.8, 0]
    ]) {
      expect(env.at(d[0], d[1], d[2])).toBeGreaterThan(1.4)
      expect(env.at(d[0], d[1], d[2])).toBeLessThan(1.6)
    }
  })
})

describe('clothCut', () => {
  it('cuts a grid along the iso-line with shared crossing vertices', () => {
    const g = grid(6, 4)
    const field = new Float32Array(g.pos.length / 3)
    for (let i = 0; i < field.length; i++) field[i] = g.pos[i * 3] / 4 // 0.5 at x = 2
    const cut = cutQuads(g.quads, field, 0.5)
    const f = cutAttribute(cut, field, 1)
    const xs = cutAttribute(cut, g.pos, 3)
    for (let k = 0; k < f.length; k++) expect(f[k]).toBeGreaterThanOrEqual(0.5 - 1e-3)
    // the cut edge lies exactly at x = 2
    let onEdge = 0
    for (let k = 0; k < cut.a.length; k++) if (Math.abs(xs[k * 3] - 2) < 1e-6) onEdge++
    expect(onEdge).toBeGreaterThanOrEqual(5)
    const loops = boundaryLoops(cut.index, cut.a.length)
    expect(loops.length).toBe(1)
  })

  it('distances to the edge grow away from it', () => {
    const g = grid(10, 3)
    const n = g.pos.length / 3
    const field = new Float32Array(n)
    for (let i = 0; i < n; i++) field[i] = g.pos[i * 3] - 2.5
    const graph = meshGraph(quadTris(g.quads), g.pos, n)
    const d = isoDistance(graph, field, 100)
    expect(d[0]).toBeCloseTo(2.5, 1)
    expect(d[5]).toBeCloseTo(2.5, 1)
    expect(d[2]).toBeCloseTo(0.5, 1)
    // masked seeds: nothing seeds, nothing reached
    const none = isoDistance(graph, field, 100, undefined, new Float32Array(n))
    expect(Number.isFinite(none[0])).toBe(false)
  })

  it('drops small islands', () => {
    const g = grid(8, 1)
    const field = new Float32Array(g.pos.length / 3)
    // a big piece (x <= 5) and a one-quad island at x 7..8
    for (let i = 0; i < field.length; i++) {
      const x = g.pos[i * 3]
      field[i] = x <= 5 || x >= 7 ? 1 : 0
    }
    const cut = cutQuads(g.quads, field, 0.5)
    const kept = dropIslands(cut, 0.4)
    expect(kept.index.length).toBeLessThan(cut.index.length)
    const xs = cutAttribute(kept, g.pos, 3)
    for (let i = 0; i < kept.index.length; i++) expect(xs[kept.index[i] * 3]).toBeLessThan(6)
  })

  it('rolls a consistent rim along the boundary', () => {
    const g = grid(4, 4)
    const tris = quadTris(g.quads)
    const loops = boundaryLoops(tris, g.pos.length / 3)
    const rim = rollRim(g.pos, tris, loops, 0.1, 3, 0.2)
    expect(rim.src.length).toBe(loops[0].length * 4)
    // the roll curls under the sheet (−z for a +z-facing sheet)
    let minZ = 0
    for (let i = 2; i < rim.pos.length; i += 3) minZ = Math.min(minZ, rim.pos[i])
    expect(minZ).toBeCloseTo(-0.2, 3)
    // shell + rim normals stay coherent: no vertex normal cancels out
    const all = new Float32Array(g.pos.length + rim.pos.length)
    all.set(g.pos)
    all.set(rim.pos, g.pos.length)
    const idx = new Uint32Array(tris.length + rim.index.length)
    idx.set(tris)
    idx.set(rim.index, tris.length)
    const nrm = triNormals(all, idx)
    for (const v of loops[0]) expect(nrm[v * 3 + 2]).toBeGreaterThan(0.2)
  })
})

describe('collarStrip', () => {
  it('folds a band along a loop and leaves the gap open', () => {
    const g = grid(8, 2)
    const tris = quadTris(g.quads)
    const loop = boundaryLoops(tris, g.pos.length / 3)[0]
    const col = collarStrip(g.pos, tris, loop, {
      stand: 0.3,
      radius: 0.03,
      fall: () => 0.4,
      spread: () => 0.05,
      gap: (i) => i < 2
    })
    expect(col.src.length).toBe(loop.length * 9)
    // one quad (two triangles per ring) skipped between the two gap vertices
    expect(col.index.length).toBe((loop.length - 1) * 9 * 6)
    // the fall comes back down outside the stand: the free edge sits off the sheet
    for (let k = 8; k < col.edge.length; k += 9) {
      expect(col.edge[k]).toBe(0)
      expect(col.pos[k * 3 + 2]).toBeGreaterThan(0.05)
    }
  })

  it('closes the band while the leaves part (leafGap) and takes extra fall rows', () => {
    const g = grid(8, 2)
    const tris = quadTris(g.quads)
    const loop = boundaryLoops(tris, g.pos.length / 3)[0]
    const t = [0.2, 0.4, 0.6, 0.8, 0.95, 1]
    const col = collarStrip(g.pos, tris, loop, {
      stand: 0.3,
      radius: 0.03,
      fall: () => 0.4,
      spread: () => 0.05,
      gap: () => false,
      leafGap: (i) => i < 2,
      target: (i) => [g.pos[loop[i] * 3], g.pos[loop[i] * 3 + 1] - 0.3, 0.05],
      fallRows: { t, lift: (s) => Math.sin(Math.PI * s) }
    })
    expect(col.rows).toBe(6 + t.length)
    expect(col.src.length).toBe(loop.length * col.rows)
    // every ring is drawn for the stand (2 rows); the leaf skips one quad
    const quads = col.index.length / 6
    expect(quads).toBe(loop.length * col.rows - (col.rows - 2))
    // the last row of each section is its free edge, resting on the target
    for (let i = 0; i < loop.length; i++) {
      const k = i * col.rows + col.rows - 1
      expect(col.edge[k]).toBe(0)
      expect(col.pos[k * 3 + 2]).toBeCloseTo(0.05, 5)
    }
  })
})

describe('shoeMesh', () => {
  /** A rough foot: heel → toes along +z, 2.5 dm long, on the ground at y = 0. */
  function footPoints(side) {
    const pts = []
    for (let s = 0; s <= 1; s += 0.02) {
      const w =
        0.32 + 0.18 * Math.sin(Math.min(1, s / 0.7) * Math.PI * 0.5) - 0.25 * Math.max(0, s - 0.85)
      const top = 0.75 - 0.5 * s
      for (let t = 0; t <= 1; t += 0.1) {
        const a = t * Math.PI
        pts.push(side * (1.6 + Math.cos(a) * w), Math.sin(a) * top, -0.4 + s * 2.5)
      }
    }
    // the ankle rising out of the heel
    for (let y = 0.4; y < 1.6; y += 0.1)
      for (let a = 0; a < Math.PI * 2; a += 0.4)
        pts.push(side * (1.6 + Math.cos(a) * 0.32), y, 0.1 + Math.sin(a) * 0.3)
    return Float32Array.from(pts)
  }

  it('finds the foot frame', () => {
    const f = footFrame(footPoints(1), 1)
    expect(f.length).toBeCloseTo(2.5, 1)
    expect(f.u[2]).toBeGreaterThan(0.99)
    expect(f.v[0]).toBeGreaterThan(0.99)
    expect(footFrame(footPoints(-1), -1).v[0]).toBeLessThan(-0.99)
  })

  for (const kind of ['sneaker', 'loafer', 'boot']) {
    it(`builds a closed, enclosing ${kind} on both feet`, () => {
      for (const side of [1, -1]) {
        const pts = footPoints(side)
        const b = buildShoe(pts, side, kind)
        expect(b.lift).toBeGreaterThan(0.05)
        for (const part of [b.upper, b.sole, b.laces, b.eyelets]) {
          if (!part) continue
          const n = part.pos.length / 3
          for (let i = 0; i < part.pos.length; i++) expect(Number.isFinite(part.pos[i])).toBe(true)
          for (let i = 0; i < part.index.length; i++) expect(part.index[i]).toBeLessThan(n)
          expect(part.kind.length).toBe(n * 2)
          expect(part.cloth.length).toBe(n * 4)
        }
        // the sole reaches down by its thickness
        let minY = Infinity
        for (let i = 1; i < b.sole.pos.length; i += 3) minY = Math.min(minY, b.sole.pos[i])
        expect(minY).toBeCloseTo(-b.lift, 2)
        // every foot point below the collar sits inside the last
        let inside = 0
        let total = 0
        for (let i = 0; i < pts.length; i += 3) {
          const q = toFoot(b.frame, pts[i], pts[i + 1], pts[i + 2])
          if (q.h > 0.45 || q.s < 0.02 || q.s > 0.98) continue
          total++
          const p = [pts[i], pts[i + 1], pts[i + 2]]
          if (pushOutOfLast(b, p, 0, 0)) inside++
        }
        expect(inside / total).toBeGreaterThan(0.97)
        // the upper has an opening for the leg
        expect(boundaryLoops(b.upper.index, b.upper.pos.length / 3).length).toBeGreaterThan(0)
      }
    })
  }

  it('pushOutOfLast moves a point onto the last surface', () => {
    const b = buildShoe(footPoints(1), 1, 'sneaker')
    const f = b.frame
    // a point on the centre line, inside the toe box
    const p = [
      f.origin[0] + f.u[0] * f.length * 0.7,
      f.origin[1] + 0.2,
      f.origin[2] + f.u[2] * f.length * 0.7
    ]
    expect(pushOutOfLast(b, p, 0, 0.01)).toBe(true)
    expect(pushOutOfLast(b, p, 0, 0.005)).toBe(false)
  })
})

describe('clothCut.propagate', () => {
  it('reaches every vertex of a long chain stored in a Float32Array', () => {
    // a path of irregular float steps: a float64 key rounded down when stored
    // in the Float32Array used to read as stale, so expansion stopped short
    const n = 400
    const pos = []
    let x = 0
    for (let i = 0; i < n; i++) {
      pos.push(x, 0, 0)
      x += 0.0137 + 0.0071 * Math.sin(i * 1.7)
    }
    const tris = []
    for (let i = 0; i + 2 < n; i++) tris.push(i, i + 1, i + 2)
    const g = meshGraph(Uint32Array.from(tris), Float32Array.from(pos), n)
    const field = new Float32Array(n)
    for (let i = 0; i < n; i++) field[i] = pos[i * 3] - 0.0005
    const d = isoDistance(g, field, 100)
    for (let i = 0; i < n; i++) expect(Number.isFinite(d[i])).toBe(true)
    expect(d[n - 1]).toBeCloseTo(pos[(n - 1) * 3], 2)
  })
})

describe('skirtMesh', () => {
  it('resamples a tube onto a polar grid, on its surface, weights summing to 1', async () => {
    const { sampleTube, sampleAttr, knifePleat, gridTris } =
      await import('../src/renderer/src/components/character/human3d/skirtMesh')
    // an elliptic tube (rx 2, rz 1.2) from y 0 to −5, as a quad grid → tris
    const R = 24
    const C = 40
    const pos = []
    for (let j = 0; j <= R; j++)
      for (let k = 0; k < C; k++) {
        const a = (k / C) * Math.PI * 2
        pos.push(Math.sin(a) * 2, -j * (5 / R), Math.cos(a) * 1.2)
      }
    const tris = []
    for (let j = 0; j < R; j++)
      for (let k = 0; k < C; k++) {
        const a = j * C + k
        const b = j * C + ((k + 1) % C)
        tris.push(a, a + C, b, b, a + C, b + C)
      }
    const ys = Float32Array.from({ length: 11 }, (_, j) => -0.2 - j * 0.45)
    const s = sampleTube(Uint32Array.from(tris), Float32Array.from(pos), ys, 64, 0, 0)
    const P = sampleAttr(s, Float32Array.from(pos), 3)
    for (let i = 0; i < s.rows * s.cols; i++) {
      const w = s.w[i * 3] + s.w[i * 3 + 1] + s.w[i * 3 + 2]
      expect(w).toBeCloseTo(1, 5)
      // on the ellipse (the faceted tube: within a few %)
      const e = Math.hypot(P[i * 3] / 2, P[i * 3 + 2] / 1.2)
      expect(Math.abs(e - 1)).toBeLessThan(0.02)
      expect(P[i * 3 + 1]).toBeCloseTo(ys[Math.floor(i / 64)], 4)
    }
    // the knife-pleat profile is bounded and periodic
    for (let u = -2; u < 2; u += 0.013) {
      expect(Math.abs(knifePleat(u))).toBeLessThanOrEqual(0.5 + 1e-9)
      expect(knifePleat(u + 1)).toBeCloseTo(knifePleat(u), 9)
    }
    // ring grid: outward-facing triangles (normal · radial > 0)
    const g = gridTris(s.rows, s.cols)
    let out = 0
    for (let t = 0; t < g.length; t += 3) {
      const [a, b, c] = [g[t], g[t + 1], g[t + 2]].map((v) => [
        P[v * 3],
        P[v * 3 + 1],
        P[v * 3 + 2]
      ])
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const nx = u[1] * v[2] - u[2] * v[1]
      const nz = u[0] * v[1] - u[1] * v[0]
      if (nx * a[0] + nz * a[2] > 0) out++
    }
    expect(out).toBe(g.length / 3)
  })
})

// ── The wardrobe on the real body (every garment, both sexes) ───────────────
describe('Wardrobe on the real human', () => {
  let ctx = null
  const setup = async () => {
    if (ctx) return ctx
    const THREE = await import('three')
    const { readFileSync } = await import('fs')
    const { gunzipSync } = await import('zlib')
    const H = '../src/renderer/src/components/character/human3d/'
    const { parseHumanAsset } = await import(H + 'humanAsset')
    const { HumanBody } = await import(H + 'HumanBody')
    const W = await import(H + 'wardrobe')
    const { shapeTargetWeights } = await import(H + 'catalog')
    const { defaultModel3D } = await import('../src/shared/character3d')
    const raw = gunzipSync(
      readFileSync('src/renderer/src/components/character/human3d/assets/human3d.bin')
    )
    const asset = parseHumanAsset(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
    const bodies = {}
    for (const who of ['f', 'm']) {
      const body = new HumanBody(asset, { default: new THREE.MeshBasicMaterial() })
      const st = defaultModel3D()
      Object.assign(st.body, who === 'f' ? { gender: 0.03, age: 24 } : { gender: 0.97, age: 27 })
      body.setShape(shapeTargetWeights(st))
      bodies[who] = { body, st }
    }
    ctx = { THREE, W, bodies, defaultModel3D }
    return ctx
  }
  const dress = (c, who, top, bottom, pose = 'relaxed') => {
    const { body, st } = c.bodies[who]
    const s = JSON.parse(JSON.stringify(st))
    s.outfit.top = top
    s.outfit.bottom = bottom
    s.outfit.shoes = 'loafers'
    s.pose = pose
    const w = new c.W.Wardrobe(body)
    w.setState(s)
    return { w, body, s }
  }
  const meshes = (body) => body.rig.children.filter((o) => /^(garment|cloth)-/.test(o.name))
  const snapshot = (body) =>
    meshes(body)
      .map((m) => [m.name, Array.from(m.geometry.attributes.position.array)])
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))

  it('lists every new garment with a fabric', async () => {
    const { W } = await setup()
    const tops = W.TOPS.map((g) => g.id)
    const bottoms = W.BOTTOMS.map((g) => g.id)
    for (const id of [
      'oversized',
      'blouse',
      'hoodie',
      'cardigan',
      'blazer',
      'coat',
      'qipao',
      'ruqun'
    ])
      expect(tops).toContain(id)
    for (const id of ['wide-leg', 'pleated', 'a-line']) expect(bottoms).toContain(id)
    for (const id of tops.filter((t) => t !== 'none')) expect(W.TOP_FABRIC[id]).toBeTruthy()
    for (const id of bottoms.filter((t) => t !== 'none')) expect(W.BOTTOM_FABRIC[id]).toBeTruthy()
  }, 120000)

  // what each garment must build (mesh names) and rig (cloth-bone owners)
  const CASES = [
    ['f', 'shirt', 'jeans', ['garment-top', 'garment-bottom'], []],
    ['m', 'oversized', 'wide-leg', ['garment-top', 'garment-bottom'], []],
    ['f', 'blouse', 'a-line', ['garment-top', 'garment-skirt'], ['skirt']],
    ['m', 'hoodie', 'jeans', ['garment-top', 'garment-bottom'], []],
    ['f', 'cardigan', 'pleated', ['garment-inner', 'garment-top', 'garment-skirt'], ['skirt']],
    [
      'f',
      'blazer',
      'wide-leg',
      ['garment-inner', 'garment-top', 'cloth-lapels', 'cloth-buttons', 'garment-bottom'],
      []
    ],
    [
      'm',
      'coat',
      'trousers',
      [
        'garment-inner',
        'garment-top',
        'cloth-lapels',
        'cloth-buttons',
        'garment-bottom',
        'garment-skirt'
      ],
      ['skirt']
    ],
    ['f', 'qipao', 'none', ['garment-top', 'cloth-collar', 'garment-skirt'], ['skirt']],
    ['f', 'dress', 'none', ['garment-top', 'garment-skirt'], ['skirt']],
    [
      'm',
      'robe',
      'none',
      [
        'garment-top',
        'cloth-collar',
        'garment-skirt',
        'cloth-sleeve.L',
        'cloth-sleeve.R',
        'cloth-sash'
      ],
      ['skirt', 'sleeve.L', 'sleeve.R']
    ],
    [
      'f',
      'ruqun',
      'none',
      [
        'garment-top',
        'cloth-collar',
        'garment-skirt',
        'cloth-sleeve.L',
        'cloth-sleeve.R',
        'cloth-sash'
      ],
      ['skirt', 'sleeve.L', 'sleeve.R']
    ]
  ]
  for (const [who, top, bottom, names, rigs] of CASES) {
    it(`builds ${top} + ${bottom} (${who}): meshes, cloth bones, outside the body, deterministic`, async () => {
      const c = await setup()
      const { w, body } = dress(c, who, top, bottom)
      const got = meshes(body).map((m) => m.name)
      for (const n of names) expect(got).toContain(n)
      expect([...w.clothRigs.keys()].sort()).toEqual([...rigs].sort())
      // every shell vertex stands outside the skin it was cut from
      const part = body.parts.get('body')
      const P = part.finePos
      const N = part.fineNrm
      let worst = Infinity
      for (const m of meshes(body)) {
        const f = m.userData.follow
        if (!f || f.part || !m.name.startsWith('garment-')) continue
        const pos = m.geometry.attributes.position.array
        const { a, b, t } = f.cut
        for (let k = 0; k < a.length; k++) {
          let along = 0
          for (let q = 0; q < 3; q++) {
            const sp = P[a[k] * 3 + q] * (1 - t[k]) + P[b[k] * 3 + q] * t[k]
            const sn = N[a[k] * 3 + q] * (1 - t[k]) + N[b[k] * 3 + q] * t[k]
            along += (pos[k * 3 + q] - sp) * sn
          }
          worst = Math.min(worst, along)
        }
      }
      expect(worst).toBeGreaterThan(-0.005)
      // finite geometry
      for (const m of meshes(body)) {
        const pos = m.geometry.attributes.position.array
        for (let i = 0; i < pos.length; i += 97) expect(Number.isFinite(pos[i])).toBe(true)
      }
      const first = snapshot(body)
      // a second wardrobe builds the very same geometry; the frame-sliced
      // refit equals the synchronous build
      w.dispose()
      const again = dress(c, who, top, bottom)
      const it2 = again.w.refitSteps()
      while (!it2.next().done);
      expect(snapshot(body)).toEqual(first)
      again.w.dispose()
    }, 180000)
  }

  it('hangs skirt hems level and lays the top over the skirt waist', async () => {
    const c = await setup()
    for (const [who, top, bottom] of [
      ['f', 'tee', 'a-line'],
      ['m', 'tee', 'midi-skirt'],
      ['f', 'dress', 'none']
    ]) {
      const { w, body } = dress(c, who, top, bottom)
      const sk = body.rig.children.find((o) => o.name === 'garment-skirt')
      const sp = sk.geometry.attributes.position.array
      const nk = sk.userData.follow.cut.a.length
      const cols = 128
      // the hem row (the grid's last): level within 5 mm all round (the
      // helper's morphs dragged its sides 4–6 cm below the front: points)
      let lo = Infinity
      let hi = -Infinity
      for (let k = nk - cols; k < nk; k++) {
        lo = Math.min(lo, sp[k * 3 + 1])
        hi = Math.max(hi, sp[k * 3 + 1])
      }
      expect(hi - lo).toBeLessThan(0.05)
      // below the skirt's waist edge the top lies OUTSIDE the skirt (no shelf)
      let zc = 0
      let topY = -Infinity
      for (let k = 0; k < nk; k++) {
        zc += sp[k * 3 + 2]
        topY = Math.max(topY, sp[k * 3 + 1])
      }
      zc /= nk
      const K = 36
      const cell = new Map()
      const key = (x, y, z) =>
        Math.round(y / 0.1) * 64 +
        (((Math.round((Math.atan2(x, z - zc) / (Math.PI * 2)) * K) % K) + K) % K)
      for (let k = 0; k < sp.length; k += 3) {
        const kk = key(sp[k], sp[k + 1], sp[k + 2])
        cell.set(kk, Math.max(cell.get(kk) || 0, Math.hypot(sp[k], sp[k + 2] - zc)))
      }
      const tm = body.rig.children.find((o) => o.name === 'garment-top')
      expect(tm.userData.preSkirt).toBeTruthy()
      const tp = tm.geometry.attributes.position.array
      let n = 0
      let inside = 0
      for (let k = 0; k < tm.userData.follow.cut.a.length; k++) {
        const x = tp[k * 3]
        const y = tp[k * 3 + 1]
        const z = tp[k * 3 + 2]
        const rad = Math.hypot(x, z - zc)
        const need = cell.get(key(x, y, z))
        if (y > topY - 0.15 || rad > 3 || !need) continue
        n++
        if (rad < need - 0.01) inside++
      }
      expect(n).toBeGreaterThan(50)
      expect(inside / n).toBeLessThan(0.03)
      w.dispose()
    }
  }, 180000)

  it('lays the lapels + collar on the jacket and carries them through a live reshape', async () => {
    const c = await setup()
    const { shapeTargetWeights } =
      await import('../src/renderer/src/components/character/human3d/catalog')
    const { w, body, s } = dress(c, 'm', 'blazer', 'trousers')
    const find = (n) => body.rig.children.find((o) => o.name === n)
    const lap = find('cloth-lapels')
    const top = find('garment-top')
    const btn = find('cloth-buttons')
    expect(lap && top && btn).toBeTruthy()
    const lp = lap.geometry.attributes.position.array
    const tp = top.geometry.attributes.position.array
    const ln = lap.geometry.attributes.normal.array
    const tn = top.geometry.attributes.normal.array
    const nearest = (P, x, y, z, n = P.length / 3) => {
      let best = 0
      let bd = Infinity
      for (let j = 0; j < n; j++) {
        const d = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2
        if (d < bd) {
          bd = d
          best = j
        }
      }
      return [best, Math.sqrt(bd)]
    }
    // every leaf vertex lies just off the cloth beneath it and shades like it
    // (its normal = the shell's: no grey-paper facets)
    const nTop = top.userData.follow.cut.a.length
    const nLeaf = lap.userData.follow.cut.a.length
    let far = 0
    let turned = 0
    const picks = []
    for (let i = 0; i < nLeaf; i += 37) picks.push(i)
    for (const i of picks) {
      const [j, d] = nearest(tp, lp[i * 3], lp[i * 3 + 1], lp[i * 3 + 2], nTop)
      far = Math.max(far, d)
      const dot =
        ln[i * 3] * tn[j * 3] + ln[i * 3 + 1] * tn[j * 3 + 1] + ln[i * 3 + 2] * tn[j * 3 + 2]
      if (dot < 0.5) turned++
    }
    expect(far).toBeLessThan(0.12)
    // (only the fold's few columns face away from the cloth's normal)
    expect(turned / picks.length).toBeLessThan(0.35)
    // a live reshape (slider drag): the ribbons ride the shell vertices
    // they were laid on — they move as the cloth beneath them does
    const before = {
      lap: lp.slice(),
      top: tp.slice(),
      btn: btn.geometry.attributes.position.array.slice()
    }
    const heavy = JSON.parse(JSON.stringify(s))
    heavy.body.weight = 0.95
    heavy.body.muscle = 0.8
    body.setShape(shapeTargetWeights(heavy), { fast: true })
    w.follow()
    let moved = 0
    let off = 0
    for (const i of picks) {
      const [j] = nearest(
        before.top,
        before.lap[i * 3],
        before.lap[i * 3 + 1],
        before.lap[i * 3 + 2],
        nTop
      )
      let dl = 0
      let dd = 0
      for (let q = 0; q < 3; q++) {
        const ml = lp[i * 3 + q] - before.lap[i * 3 + q]
        const mt = tp[j * 3 + q] - before.top[j * 3 + q]
        dl += ml * ml
        dd += (ml - mt) ** 2
      }
      moved = Math.max(moved, Math.sqrt(dl))
      off = Math.max(off, Math.sqrt(dd))
    }
    const bp = btn.geometry.attributes.position.array
    let bm = 0
    for (let i = 0; i < bp.length; i++) bm = Math.max(bm, Math.abs(bp[i] - before.btn[i]))
    // (a ribbon left behind would be off by the whole move, ~0.35)
    expect(moved).toBeGreaterThan(0.05)
    expect(off).toBeLessThan(0.05)
    expect(bm).toBeGreaterThan(0.02)
    // back to the shared body shape for the other tests
    body.setShape(shapeTargetWeights(s))
    w.dispose()
  }, 180000)

  it('tops: no folds over the bust apex, slim sleeves, a blazer that stops above the crotch', async () => {
    const c = await setup()
    // (the reference nipple; the fold families used to run crests up onto it)
    const NIP = [0.814, 3.831]
    for (const top of ['tee', 'shirt', 'sweater', 'dress']) {
      const { w } = dress(c, 'f', top, top === 'dress' ? 'none' : 'trousers')
      const r = w.ref
      const prep = w.prepared.get(top)
      let worst = 0
      for (let i = 0; i < r.n; i++) {
        if (r.P[i * 3 + 2] < r.zMid[i] + 0.2) continue
        const d = Math.hypot(Math.abs(r.P[i * 3]) - NIP[0], r.P[i * 3 + 1] - NIP[1])
        if (d < 0.25) worst = Math.max(worst, Math.abs(prep.foldBake[i]))
      }
      expect(worst).toBeLessThan(0.03)
      w.dispose()
    }
    // a long sleeve stands ≲ 1 cm off the forearm (it ballooned to 2+)
    {
      const { w, body } = dress(c, 'f', 'longsleeve', 'trousers')
      const r = w.ref
      const part = body.parts.get('body')
      const P = part.finePos
      const N = part.fineNrm
      const prep = w.prepared.get('longsleeve')
      const F = meshes(body).find((m) => m.name === 'garment-top').userData.finePos
      let sum = 0
      let cnt = 0
      for (let i = 0; i < r.n; i++) {
        if (r.g.arm[i] < 0.7 || prep.cover[i] < 0.5 || r.armT[i] < 0.6 || r.armT[i] > 0.85) continue
        let a = 0
        for (let q = 0; q < 3; q++) a += (F[i * 3 + q] - P[i * 3 + q]) * N[i * 3 + q]
        sum += a
        cnt++
      }
      expect(cnt).toBeGreaterThan(50)
      expect(sum / cnt).toBeLessThan(0.11)
      w.dispose()
    }
    // the blazer is a jacket, not a leotard: nothing of it below the crotch
    {
      const { w, body } = dress(c, 'm', 'blazer', 'trousers')
      const ref = meshes(body).find((m) => m.name === 'garment-top').geometry.attributes.aRef
      let lo = Infinity
      for (let k = 0; k < ref.count; k++) lo = Math.min(lo, ref.getY(k))
      expect(lo).toBeGreaterThan(w.ref.L.crotchY + 0.1)
      w.dispose()
    }
  }, 240000)

  it('drapes the hanfu sleeves for the pose they hang in (rebuilt on a pose change)', async () => {
    const c = await setup()
    const a = dress(c, 'm', 'robe', 'none', 'relaxed')
    const relaxed = snapshot(a.body).find((x) => x[0] === 'cloth-sleeve.L')[1]
    a.w.dispose()
    const b = dress(c, 'm', 'robe', 'none', 'apose')
    const apose = snapshot(b.body).find((x) => x[0] === 'cloth-sleeve.L')[1]
    b.w.dispose()
    expect(apose.length).toBe(relaxed.length)
    let diff = 0
    for (let i = 0; i < apose.length; i++) diff = Math.max(diff, Math.abs(apose[i] - relaxed[i]))
    expect(diff).toBeGreaterThan(0.3)
  }, 180000)
})

describe('content mode (censored / uncensored)', () => {
  it('only ever uncovers adults, and only when the viewer chose it', async () => {
    const W = await import('../src/renderer/src/components/character/human3d/wardrobe')
    expect(W.MIN_UNCENSORED_AGE).toBe(18)
    // censored (the default) always keeps the underwear on
    for (const age of [11, 16, 18, 30, 90]) expect(W.underwearShown(true, age)).toBe(true)
    // uncensored: adults only — a minor stays covered whatever the setting
    expect(W.underwearShown(false, 18)).toBe(false)
    expect(W.underwearShown(false, 45)).toBe(false)
    for (const age of [11, 15, 17, 17.99, NaN, undefined])
      expect(W.underwearShown(false, age), String(age)).toBe(true)
    expect([...W.UNDERWEAR_SLOTS].sort()).toEqual(['bra', 'under'])
  })
})
