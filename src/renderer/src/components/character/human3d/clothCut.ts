// Garment cutting (pure — no THREE): the body's quad mesh is clipped along the
// 0.5 iso-line of a per-vertex coverage field, so hems, necklines and cuffs
// are exact geometric edges (no alpha clip, no zig-zag) that a rolled rim can
// follow; plus geodesic-ish distances over the cut mesh (to the edges, to
// seam iso-lines) that the fabric shader uses for hem bands and stitching.
//
// Tests: tests/human3dWardrobe.test.js

export interface CutMesh {
  /** Output vertex k = mix(source a[k], source b[k], t[k]). */
  a: Uint32Array
  b: Uint32Array
  t: Float32Array
  /** Triangles over output vertices. */
  index: Uint32Array
}

/**
 * Clip a quad mesh (4 source ids per quad) to the region where `field` ≥ iso.
 * Winding is preserved; crossing vertices are shared between neighbours.
 */
export function cutQuads(quads: ArrayLike<number>, field: ArrayLike<number>, iso = 0.5): CutMesh {
  const A: number[] = []
  const B: number[] = []
  const Tt: number[] = []
  const vid = new Map<number, number>()
  const eid = new Map<string, number>()
  // values exactly at the iso would make zero-area slivers
  const f = (i: number) => {
    const v = field[i]
    return Math.abs(v - iso) < 1e-4 ? iso + 1e-4 : v
  }
  const keep = (i: number) => {
    let k = vid.get(i)
    if (k === undefined) {
      k = A.length
      vid.set(i, k)
      A.push(i)
      B.push(i)
      Tt.push(0)
    }
    return k
  }
  const cross = (i: number, j: number) => {
    // i inside, j outside
    const key = i < j ? i + ':' + j : j + ':' + i
    let k = eid.get(key)
    if (k === undefined) {
      k = A.length
      eid.set(key, k)
      const fi = f(i)
      const fj = f(j)
      A.push(i)
      B.push(j)
      Tt.push(Math.min(1, Math.max(0, (fi - iso) / (fi - fj))))
    }
    return k
  }
  const out: number[] = []
  const tri = (p: number, q: number, r: number) => {
    const ins = [f(p) >= iso, f(q) >= iso, f(r) >= iso]
    const cnt = +ins[0] + +ins[1] + +ins[2]
    if (cnt === 0) return
    const v = [p, q, r]
    if (cnt === 3) {
      out.push(keep(p), keep(q), keep(r))
      return
    }
    // rotate so the odd one out sits at index 0
    let s = 0
    for (let k = 0; k < 3; k++) if (ins[k] === (cnt === 1)) s = k
    const a = v[s]
    const b = v[(s + 1) % 3]
    const c = v[(s + 2) % 3]
    if (cnt === 1) {
      // a inside
      out.push(keep(a), cross(a, b), cross(a, c))
    } else {
      // a outside, b c inside
      const ab = cross(b, a)
      const ac = cross(c, a)
      out.push(ab, keep(b), keep(c), ab, keep(c), ac)
    }
  }
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q]
    const b = quads[q + 1]
    const c = quads[q + 2]
    const d = quads[q + 3]
    // split along the diagonal whose ends agree best (fewer slivers)
    if (Math.abs(f(a) - f(c)) <= Math.abs(f(b) - f(d))) {
      tri(a, b, c)
      tri(a, c, d)
    } else {
      tri(a, b, d)
      tri(b, c, d)
    }
  }
  return {
    a: Uint32Array.from(A),
    b: Uint32Array.from(B),
    t: Float32Array.from(Tt),
    index: Uint32Array.from(out)
  }
}

/** Interpolate a per-source attribute (dim components) onto the cut mesh. */
export function cutAttribute(
  cut: CutMesh,
  src: ArrayLike<number>,
  dim: number,
  out = new Float32Array(cut.a.length * dim)
) {
  for (let k = 0; k < cut.a.length; k++) {
    const a = cut.a[k] * dim
    const b = cut.b[k] * dim
    const t = cut.t[k]
    for (let c = 0; c < dim; c++) out[k * dim + c] = src[a + c] * (1 - t) + src[b + c] * t
  }
  return out
}

/** Ordered boundary loops (output vertex ids) of a triangle mesh. */
export function boundaryLoops(index: ArrayLike<number>, nVerts: number): number[][] {
  const count = new Map<number, number>()
  const key = (u: number, v: number) => (u < v ? u * nVerts + v : v * nVerts + u)
  for (let i = 0; i < index.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const k = key(index[i + e], index[i + ((e + 1) % 3)])
      count.set(k, (count.get(k) || 0) + 1)
    }
  }
  const next = new Map<number, number[]>()
  for (let i = 0; i < index.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const u = index[i + e]
      const v = index[i + ((e + 1) % 3)]
      if (count.get(key(u, v)) !== 1) continue
      let l = next.get(u)
      if (!l) next.set(u, (l = []))
      l.push(v)
    }
  }
  const loops: number[][] = []
  for (const start of next.keys()) {
    let l = next.get(start)
    while (l && l.length) {
      const loop = [start]
      let cur = l.pop() as number
      let guard = 0
      while (cur !== start && guard++ < 1e6) {
        loop.push(cur)
        const nl = next.get(cur)
        if (!nl || !nl.length) break
        cur = nl.pop() as number
      }
      if (loop.length >= 3) loops.push(loop)
      l = next.get(start)
    }
  }
  return loops
}

/** Edge list with lengths (undirected, CSR) for distance propagation. */
export interface Graph {
  start: Uint32Array
  nbr: Uint32Array
  len: Float32Array
}

export function meshGraph(index: ArrayLike<number>, pos: ArrayLike<number>, nVerts: number): Graph {
  const sets: Map<number, number>[] = Array.from({ length: nVerts }, () => new Map())
  for (let i = 0; i < index.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const u = index[i + e]
      const v = index[i + ((e + 1) % 3)]
      if (sets[u].has(v)) continue
      const l = Math.hypot(
        pos[u * 3] - pos[v * 3],
        pos[u * 3 + 1] - pos[v * 3 + 1],
        pos[u * 3 + 2] - pos[v * 3 + 2]
      )
      sets[u].set(v, l)
      sets[v].set(u, l)
    }
  }
  const start = new Uint32Array(nVerts + 1)
  let m = 0
  for (let i = 0; i < nVerts; i++) {
    start[i] = m
    m += sets[i].size
  }
  start[nVerts] = m
  const nbr = new Uint32Array(m)
  const len = new Float32Array(m)
  let k = 0
  for (const s of sets) {
    for (const [v, l] of s) {
      nbr[k] = v
      len[k++] = l
    }
  }
  return { start, nbr, len }
}

/**
 * Multi-source Dijkstra. `dist` holds the seeds (finite) and Infinity
 * elsewhere; it is relaxed in place up to `maxDist`. `label` (optional)
 * carries each seed's label to the vertices it reaches first.
 */
export function propagate(g: Graph, dist: Float32Array, maxDist: number, label?: Int32Array) {
  const n = dist.length
  // binary heap of (d, v)
  const hv: number[] = []
  const hd: number[] = []
  const push = (v: number, d: number) => {
    let i = hv.length
    hv.push(v)
    hd.push(d)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (hd[p] <= d) break
      hv[i] = hv[p]
      hd[i] = hd[p]
      i = p
    }
    hv[i] = v
    hd[i] = d
  }
  const pop = () => {
    const v = hv[0]
    const lv = hv.pop() as number
    const ld = hd.pop() as number
    if (hv.length) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= hv.length) break
        if (c + 1 < hv.length && hd[c + 1] < hd[c]) c++
        if (hd[c] >= ld) break
        hv[i] = hv[c]
        hd[i] = hd[c]
        i = c
      }
      hv[i] = lv
      hd[i] = ld
    }
    return v
  }
  for (let i = 0; i < n; i++) if (Number.isFinite(dist[i])) push(i, dist[i])
  const done = new Uint8Array(n)
  while (hv.length) {
    const d0 = hd[0]
    const v = pop()
    if (done[v] || d0 > dist[v]) continue
    done[v] = 1
    for (let k = g.start[v]; k < g.start[v + 1]; k++) {
      const u = g.nbr[k]
      const d = d0 + g.len[k]
      if (d < dist[u] && d <= maxDist) {
        dist[u] = d
        if (label) label[u] = label[v]
        // (push the value AS STORED: `dist` may be a Float32Array, and a
        // float64 key rounded down on store read as stale on pop — half the
        // vertices were never expanded and distances stopped short)
        push(u, dist[u])
      }
    }
  }
}

/**
 * Distance to the zero level of a scalar field (e.g. a seam line), seeded on
 * every edge the field changes sign across (only where `mask` > 0.5 at both
 * ends, if given). Infinity beyond maxDist.
 */
export function isoDistance(
  g: Graph,
  field: ArrayLike<number>,
  maxDist: number,
  dist = new Float32Array(field.length).fill(Infinity),
  mask?: ArrayLike<number>
) {
  for (let v = 0; v < field.length; v++) {
    const fv = field[v]
    if (mask && mask[v] <= 0.5) continue
    for (let k = g.start[v]; k < g.start[v + 1]; k++) {
      const u = g.nbr[k]
      const fu = field[u]
      if (fv < 0 === fu < 0) continue
      if (mask && mask[u] <= 0.5) continue
      const s = Math.abs(fv) / (Math.abs(fv) + Math.abs(fu) || 1)
      const d = s * g.len[k]
      if (d < dist[v]) dist[v] = d
    }
  }
  propagate(g, dist, maxDist)
  return dist
}

/** Area-weighted vertex normals of a triangle mesh. */
export function triNormals(pos: ArrayLike<number>, index: ArrayLike<number>, n = pos.length / 3) {
  const out = new Float32Array(n * 3)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3
    const b = index[i + 1] * 3
    const c = index[i + 2] * 3
    const ux = pos[b] - pos[a]
    const uy = pos[b + 1] - pos[a + 1]
    const uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a]
    const vy = pos[c + 1] - pos[a + 1]
    const vz = pos[c + 2] - pos[a + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    for (const k of [a, b, c]) {
      out[k] += nx
      out[k + 1] += ny
      out[k + 2] += nz
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1
    out[i] /= l
    out[i + 1] /= l
    out[i + 2] /= l
  }
  return out
}

/**
 * A rolled edge along boundary loops: each loop vertex sweeps a half circle
 * of `radius` outward and under the cloth (a turned hem / padded collar), then
 * runs `inset` back underneath — the edge reads as having thickness. New
 * vertices are returned with the source loop vertex each one came from;
 * triangles index the combined [original…, new…] vertex list and share the
 * loop vertices, so normals stay smooth across the fold. `scale` (optional,
 * per source vertex) scales the radius.
 */
export function rollRim(
  pos: ArrayLike<number>,
  index: ArrayLike<number>,
  loops: number[][],
  radius: number,
  segs: number,
  inset: number,
  scale?: ArrayLike<number>
) {
  const nOld = pos.length / 3
  const nrm = triNormals(pos, index, nOld)
  const out: number[] = []
  const src: number[] = []
  const phase: number[] = []
  const tri: number[] = []
  const rings = segs + (inset > 0 ? 1 : 0)
  for (const loop of loops) {
    const m = loop.length
    const base = nOld + src.length
    // frames smoothed along the loop: cut slivers make raw normals jitter
    const fr = loopFrames(pos, nrm, loop, 3)
    for (let i = 0; i < m; i++) {
      const v = loop[i]
      const nx = fr.N[i * 3]
      const ny = fr.N[i * 3 + 1]
      const nz = fr.N[i * 3 + 2]
      // outward, in the surface: T × n
      const bx = fr.B[i * 3]
      const by = fr.B[i * 3 + 1]
      const bz = fr.B[i * 3 + 2]
      const r = radius * (scale ? scale[v] : 1)
      const px = pos[v * 3]
      const py = pos[v * 3 + 1]
      const pz = pos[v * 3 + 2]
      for (let k = 1; k <= rings; k++) {
        let ox: number
        let oy: number
        let oz: number
        if (k <= segs) {
          const th = (Math.PI * k) / segs
          const c = Math.cos(th) - 1
          const s = Math.sin(th)
          ox = px + r * (c * nx + s * bx)
          oy = py + r * (c * ny + s * by)
          oz = pz + r * (c * nz + s * bz)
        } else {
          ox = px - 2 * r * nx - inset * bx
          oy = py - 2 * r * ny - inset * by
          oz = pz - 2 * r * nz - inset * bz
        }
        out.push(ox, oy, oz)
        src.push(v)
        phase.push(k / rings)
      }
    }
    const id = (i: number, k: number) => (k === 0 ? loop[i % m] : base + (i % m) * rings + (k - 1))
    for (let i = 0; i < m; i++) {
      for (let k = 1; k <= rings; k++) {
        const ua = id(i, k - 1)
        const va = id(i + 1, k - 1)
        const ub = id(i, k)
        const vb = id(i + 1, k)
        tri.push(va, ua, ub, va, ub, vb)
      }
    }
  }
  return {
    pos: Float32Array.from(out),
    src: Uint32Array.from(src),
    phase: Float32Array.from(phase),
    index: Uint32Array.from(tri)
  }
}

/**
 * Drop small disconnected pieces of a cut (stray islands where a coverage
 * field grazes 0.5): keeps components with at least `minShare` of the
 * triangles.
 */
export function dropIslands(cut: CutMesh, minShare = 0.02): CutMesh {
  const n = cut.a.length
  const parent = new Int32Array(n)
  for (let i = 0; i < n; i++) parent[i] = i
  const find = (x: number) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const idx = cut.index
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(idx[i])
    const b = find(idx[i + 1])
    const c = find(idx[i + 2])
    parent[b] = a
    parent[find(c)] = a
  }
  const count = new Map<number, number>()
  for (let i = 0; i < idx.length; i += 3) {
    const r = find(idx[i])
    count.set(r, (count.get(r) || 0) + 1)
  }
  const total = idx.length / 3
  const keep: number[] = []
  for (let i = 0; i < idx.length; i += 3) {
    if ((count.get(find(idx[i])) || 0) >= total * minShare)
      keep.push(idx[i], idx[i + 1], idx[i + 2])
  }
  return { a: cut.a, b: cut.b, t: cut.t, index: Uint32Array.from(keep) }
}

/** Unit outward-in-surface directions (b) and normals (n) along a loop, smoothed. */
function loopFrames(pos: ArrayLike<number>, nrm: Float32Array, loop: number[], passes: number) {
  const m = loop.length
  const N = new Float32Array(m * 3)
  const B = new Float32Array(m * 3)
  for (let i = 0; i < m; i++) {
    const v = loop[i]
    const p = loop[(i + m - 1) % m]
    const q = loop[(i + 1) % m]
    const tx = pos[q * 3] - pos[p * 3]
    const ty = pos[q * 3 + 1] - pos[p * 3 + 1]
    const tz = pos[q * 3 + 2] - pos[p * 3 + 2]
    const nx = nrm[v * 3]
    const ny = nrm[v * 3 + 1]
    const nz = nrm[v * 3 + 2]
    N[i * 3] = nx
    N[i * 3 + 1] = ny
    N[i * 3 + 2] = nz
    B[i * 3] = ty * nz - tz * ny
    B[i * 3 + 1] = tz * nx - tx * nz
    B[i * 3 + 2] = tx * ny - ty * nx
  }
  const tmp = new Float32Array(m * 3)
  for (const A of [N, B]) {
    for (let it = 0; it < passes; it++) {
      tmp.set(A)
      for (let i = 0; i < m; i++) {
        const a = ((i + m - 1) % m) * 3
        const c = ((i + 1) % m) * 3
        for (let k = 0; k < 3; k++)
          A[i * 3 + k] = (tmp[a + k] + 2 * tmp[i * 3 + k] + tmp[c + k]) / 4
      }
    }
    for (let i = 0; i < m; i++) {
      const l = Math.hypot(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]) || 1
      A[i * 3] /= l
      A[i * 3 + 1] /= l
      A[i * 3 + 2] /= l
    }
  }
  // b ⟂ n
  for (let i = 0; i < m; i++) {
    const d = B[i * 3] * N[i * 3] + B[i * 3 + 1] * N[i * 3 + 1] + B[i * 3 + 2] * N[i * 3 + 2]
    for (let k = 0; k < 3; k++) B[i * 3 + k] -= d * N[i * 3 + k]
    const l = Math.hypot(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]) || 1
    for (let k = 0; k < 3; k++) B[i * 3 + k] /= l
  }
  return { N, B }
}

/**
 * A folded shirt collar along a neckline loop: a band stands up from the
 * edge (along the outward in-surface direction b), turns over a small
 * radius and falls back down outside the stand. `fall(i)` / `spread(i)` give
 * the fall length and outward flare per loop vertex (long + flared = collar
 * points); quads between two `gap(i)` vertices are left out (the front
 * opening). Returns new vertices (each with its source loop vertex and the
 * distance along the profile to the collar's free edge) and triangles over
 * [original…, new…] ids, sharing the loop vertices.
 */
export function collarStrip(
  pos: ArrayLike<number>,
  index: ArrayLike<number>,
  loop: number[],
  opts: {
    /** Stand height (dm), constant or per loop vertex. */
    stand: number | ((i: number) => number)
    radius: number
    fall: (i: number) => number
    spread: (i: number) => number
    gap: (i: number) => boolean
    /** Lean the stand toward this direction (a collar hugs the neck). */
    up?: [number, number, number]
    upBlend?: number
    /**
     * Where the fall's free edge comes to rest (a point just off the garment
     * surface), per loop vertex — the leaf then LIES on the shoulders /
     * chest from the turnover down to it (shirt collars, lapels), bowed out
     * a little, instead of hanging parallel to the stand. null = the
     * parallel fall.
     */
    target?: (i: number) => [number, number, number] | null
    /**
     * The leaf's own front opening (quads from the turnover on): a shirt's
     * band closes at the collar button while its leaves part a little
     * either side of it. Default = `gap`.
     */
    leafGap?: (i: number) => boolean
    /** Lean the stand in toward the loop's centre (a band hugs the neck). */
    hug?: number
    /** How far a target-mode fall bows out (× its length). */
    bowK?: number
    /**
     * Target mode: the leaf first comes down hugging the stand to this
     * fraction of its height (the knee), then runs out to the target — a
     * leaf straight from the turnover to a target out on the shoulder left an
     * open wedge between it and the stand that read dark from the front.
     */
    knee?: number | ((i: number) => number)
    /**
     * Target mode without a knee: where the fall's rows sit along it (0..1,
     * ending at 1) and how far each is lifted off the straight line, as a
     * fraction of the bow — a puffed hood bag wants many rows and a rounded
     * profile that comes back down onto the cloth at its edge.
     */
    fallRows?: { t: number[]; lift: (t: number) => number }
    /**
     * Target mode: the fall's rows laid explicitly (xyz per fallRows.t entry,
     * the last = the target) — a flat collar following the shoulder.
     */
    path?: (i: number) => ArrayLike<number> | null
  }
) {
  const nOld = pos.length / 3
  const nrm = triNormals(pos, index, nOld)
  const { N, B } = loopFrames(pos, nrm, loop, 4)
  if (opts.up && opts.upBlend) {
    const k = opts.upBlend
    for (let i = 0; i < loop.length; i++) {
      for (let c = 0; c < 3; c++) B[i * 3 + c] = B[i * 3 + c] * (1 - k) + opts.up[c] * k
      const bl = Math.hypot(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]) || 1
      for (let c = 0; c < 3; c++) B[i * 3 + c] /= bl
      // n ⟂ the new b, still facing out
      const d = N[i * 3] * B[i * 3] + N[i * 3 + 1] * B[i * 3 + 1] + N[i * 3 + 2] * B[i * 3 + 2]
      for (let c = 0; c < 3; c++) N[i * 3 + c] -= d * B[i * 3 + c]
      const nl = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1
      for (let c = 0; c < 3; c++) N[i * 3 + c] /= nl
    }
  }
  const m = loop.length
  if (opts.hug) {
    let cx = 0
    let cz = 0
    for (const v of loop) {
      cx += pos[v * 3] / m
      cz += pos[v * 3 + 2] / m
    }
    for (let i = 0; i < m; i++) {
      const ix = cx - pos[loop[i] * 3]
      const iz = cz - pos[loop[i] * 3 + 2]
      const il = Math.hypot(ix, iz) || 1
      B[i * 3] += (ix / il) * opts.hug
      B[i * 3 + 2] += (iz / il) * opts.hug
      const bl = Math.hypot(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]) || 1
      for (let c = 0; c < 3; c++) B[i * 3 + c] /= bl
      const d = N[i * 3] * B[i * 3] + N[i * 3 + 1] * B[i * 3 + 1] + N[i * 3 + 2] * B[i * 3 + 2]
      for (let c = 0; c < 3; c++) N[i * 3 + c] -= d * B[i * 3 + c]
      const nl = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1
      for (let c = 0; c < 3; c++) N[i * 3 + c] /= nl
    }
  }
  const out: number[] = []
  const src: number[] = []
  const edge: number[] = []
  const tri: number[] = []
  const FT = opts.fallRows?.t || [0.3, 0.65, 1]
  const R = 6 + (opts.knee !== undefined ? 3 : FT.length)
  for (let i = 0; i < m; i++) {
    const v = loop[i]
    const px = pos[v * 3]
    const py = pos[v * 3 + 1]
    const pz = pos[v * 3 + 2]
    const n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]
    const b = [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]]
    const hs = typeof opts.stand === 'number' ? opts.stand : opts.stand(i)
    const r = opts.radius
    const tg = opts.target?.(i)
    const kn = typeof opts.knee === 'function' ? opts.knee(i) : opts.knee
    // the turnover's outer face, and the knee below it outside the stand
    const O = [
      px + b[0] * hs + n[0] * 2 * r,
      py + b[1] * hs + n[1] * 2 * r,
      pz + b[2] * hs + n[2] * 2 * r
    ]
    const K =
      kn === undefined
        ? O
        : [
            px + b[0] * hs * kn + n[0] * 2 * r,
            py + b[1] * hs * kn + n[1] * 2 * r,
            pz + b[2] * hs * kn + n[2] * 2 * r
          ]
    const lOK = Math.hypot(K[0] - O[0], K[1] - O[1], K[2] - O[2])
    // (a leaf laid onto a target measures its real length to the free edge)
    const fl = tg ? lOK + Math.hypot(tg[0] - K[0], tg[1] - K[1], tg[2] - K[2]) : opts.fall(i)
    const sp = opts.spread(i)
    const P = (bb: number, nn: number, e: number) => {
      out.push(px + b[0] * bb + n[0] * nn, py + b[1] * bb + n[1] * nn, pz + b[2] * bb + n[2] * nn)
      src.push(v)
      edge.push(e)
    }
    P(hs * 0.5, -0.004, fl + hs)
    P(hs, -0.004, fl + r * 2)
    for (const a of [Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI]) {
      P(hs + r * Math.sin(a), r - r * Math.cos(a), fl + r * (1 - a / Math.PI))
    }
    const pth = tg ? opts.path?.(i) : null
    if (pth) {
      // the explicit rows, measured back from the free edge
      const nr = pth.length / 3
      const seg = [Math.hypot(pth[0] - O[0], pth[1] - O[1], pth[2] - O[2])]
      for (let r = 1; r < nr; r++)
        seg.push(
          Math.hypot(
            pth[r * 3] - pth[r * 3 - 3],
            pth[r * 3 + 1] - pth[r * 3 - 2],
            pth[r * 3 + 2] - pth[r * 3 - 1]
          )
        )
      let left = seg.slice(1).reduce((a, x) => a + x, 0)
      for (let r = 0; r < nr; r++) {
        out.push(pth[r * 3], pth[r * 3 + 1], pth[r * 3 + 2])
        src.push(v)
        edge.push(left)
        left -= seg[r + 1] || 0
      }
    } else if (tg && kn !== undefined) {
      // down the stand to the knee, then out to the resting edge (bowed)
      out.push(K[0], K[1], K[2])
      src.push(v)
      edge.push(fl - lOK)
      const dx = tg[0] - K[0]
      const dy = tg[1] - K[1]
      const dz = tg[2] - K[2]
      const L = Math.hypot(dx, dy, dz)
      for (const t of [0.5, 1]) {
        const bow = Math.sin(Math.PI * t) * ((opts.bowK ?? 0.12) * L + sp)
        out.push(K[0] + dx * t + n[0] * bow, K[1] + dy * t + n[1] * bow, K[2] + dz * t + n[2] * bow)
        src.push(v)
        edge.push((1 - t) * L)
      }
    } else if (tg) {
      // from the turnover's outer face down to the resting edge, bowed out
      const dx = tg[0] - O[0]
      const dy = tg[1] - O[1]
      const dz = tg[2] - O[2]
      const L = Math.hypot(dx, dy, dz)
      const lift = opts.fallRows?.lift || ((t: number) => Math.sin(Math.PI * t))
      for (const t of FT) {
        const bow = lift(t) * ((opts.bowK ?? 0.12) * L + sp)
        out.push(O[0] + dx * t + n[0] * bow, O[1] + dy * t + n[1] * bow, O[2] + dz * t + n[2] * bow)
        src.push(v)
        edge.push((1 - t) * fl)
      }
    } else for (const t of FT) P(hs - t * fl, 2 * r + 0.006 + sp * t * t, (1 - t) * fl)
  }
  const id = (i: number, k: number) => (k === 0 ? loop[i % m] : nOld + (i % m) * R + (k - 1))
  const leafGap = opts.leafGap || opts.gap
  for (let i = 0; i < m; i++) {
    const open = opts.gap(i) && opts.gap((i + 1) % m)
    const leafOpen = leafGap(i) && leafGap((i + 1) % m)
    for (let k = 1; k <= R; k++) {
      // (rows 1–2 are the stand, 3… the turnover + leaf)
      if (k <= 2 ? open : leafOpen) continue
      const ua = id(i, k - 1)
      const va = id(i + 1, k - 1)
      const ub = id(i, k)
      const vb = id(i + 1, k)
      tri.push(va, ua, ub, va, ub, vb)
    }
  }
  return {
    /** Vertices per loop vertex (stand 2 + turnover 4 + the fall's rows). */
    rows: R,
    pos: Float32Array.from(out),
    src: Uint32Array.from(src),
    edge: Float32Array.from(edge),
    index: Uint32Array.from(tri)
  }
}
