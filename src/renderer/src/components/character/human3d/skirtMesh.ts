// Skirts as a resampled tube (pure — no THREE).
//
// MakeHuman's skirt helper is the base every skirt hangs from (it rides the
// pelvis + leg bones), but its own mesh is coarse (≈ 70 vertices round) and
// flat (an A-pose straddle makes it twice as wide as deep). Game skirts are
// modelled as a clean ring grid with real flare, pipe folds or knife pleats
// baked in; so we RESAMPLE the helper onto a polar grid (rows × columns
// round the body axis, any resolution) — each grid point remembers the
// helper triangle it came from (3 vertices + barycentric weights), so it
// carries the helper's morphs and skin weights — and shape the skirt there:
// round it out, flare it, fold or pleat it, cut slits or an open front.
//
// Tests: tests/human3dWardrobe.test.js

export interface TubeSample {
  rows: number
  cols: number
  /** Reference height per row. */
  y: Float32Array
  /** Per grid point (rows × cols, row-major): 3 source vertex ids + weights. */
  ids: Uint32Array
  w: Float32Array
}

/**
 * Sample a tube-like triangle mesh (reference positions `ref`, triangles
 * `tris`) on rows of constant height × columns of constant angle round the
 * vertical axis through (ax, az): each grid point is the OUTERMOST crossing
 * of the horizontal ray from the axis with the mesh. Gaps (a ray that misses)
 * copy the nearest hit in the row. Deterministic.
 */
export function sampleTube(
  tris: ArrayLike<number>,
  ref: ArrayLike<number>,
  y: ArrayLike<number>,
  cols: number,
  ax: number,
  az: number
): TubeSample {
  const rows = y.length
  const ids = new Uint32Array(rows * cols * 3)
  const w = new Float32Array(rows * cols * 3)
  const nt = tris.length / 3
  // triangles by height band (PERF: each row scans only its candidates)
  let y0 = Infinity
  let y1 = -Infinity
  for (let j = 0; j < rows; j++) {
    y0 = Math.min(y0, y[j])
    y1 = Math.max(y1, y[j])
  }
  const B = 64
  const bh = (y1 - y0) / B || 1
  const bands: number[][] = Array.from({ length: B + 1 }, () => [])
  for (let t = 0; t < nt; t++) {
    let lo = Infinity
    let hi = -Infinity
    for (let k = 0; k < 3; k++) {
      const v = ref[tris[t * 3 + k] * 3 + 1]
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    if (hi < y0 || lo > y1) continue
    const b0 = Math.max(0, Math.floor((lo - y0) / bh))
    const b1 = Math.min(B, Math.floor((hi - y0) / bh))
    for (let b = b0; b <= b1; b++) bands[b].push(t)
  }
  // a row's cross-section: segments, each end a mix of a triangle edge
  const segA: number[] = [] // x, z, then (tri, edge, s) for both ends
  const hitT = new Float64Array(cols)
  const hitS = new Int32Array(cols)
  const hitU = new Float64Array(cols)
  for (let j = 0; j < rows; j++) {
    const yy = y[j]
    const band = bands[Math.min(B, Math.max(0, Math.floor((yy - y0) / bh)))]
    segA.length = 0
    for (const t of band) {
      const a = tris[t * 3]
      const b = tris[t * 3 + 1]
      const c = tris[t * 3 + 2]
      const vs = [a, b, c]
      const ends: number[] = []
      for (let e = 0; e < 3 && ends.length < 8; e++) {
        const p = vs[e]
        const q = vs[(e + 1) % 3]
        const py = ref[p * 3 + 1]
        const qy = ref[q * 3 + 1]
        if (py < yy === qy < yy) continue
        const s = (yy - py) / (qy - py || 1e-12)
        ends.push(
          ref[p * 3] + (ref[q * 3] - ref[p * 3]) * s,
          ref[p * 3 + 2] + (ref[q * 3 + 2] - ref[p * 3 + 2]) * s,
          e,
          s
        )
      }
      if (ends.length !== 8) continue
      segA.push(t, ...ends)
    }
    const nseg = segA.length / 9
    hitT.fill(-1)
    for (let k = 0; k < cols; k++) {
      const th = (k / cols) * Math.PI * 2
      const dx = Math.sin(th)
      const dz = Math.cos(th)
      for (let s = 0; s < nseg; s++) {
        const o = s * 9
        const px = segA[o + 1] - ax
        const pz = segA[o + 2] - az
        const qx = segA[o + 5] - ax
        const qz = segA[o + 6] - az
        // ray τ·d = p + u (q − p)
        const ex = qx - px
        const ez = qz - pz
        const den = dx * ez - dz * ex
        if (Math.abs(den) < 1e-12) continue
        const tau = (px * ez - pz * ex) / den
        const u = (px * dz - pz * dx) / den
        if (tau <= 0 || u < -1e-6 || u > 1 + 1e-6) continue
        if (tau > hitT[k]) {
          hitT[k] = tau
          hitS[k] = s
          hitU[k] = Math.min(1, Math.max(0, u))
        }
      }
    }
    // barycentric weights of each hit over its triangle
    for (let k = 0; k < cols; k++) {
      let kk = k
      if (hitT[k] < 0) {
        // nearest hit in the row
        for (let d = 1; d < cols; d++) {
          if (hitT[(k + d) % cols] >= 0) {
            kk = (k + d) % cols
            break
          }
          if (hitT[(k - d + cols) % cols] >= 0) {
            kk = (k - d + cols) % cols
            break
          }
        }
        if (hitT[kk] < 0) continue
      }
      const o = hitS[kk] * 9
      const t = segA[o]
      const vs = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]]
      const bw = [0, 0, 0]
      const u = hitU[kk]
      for (const [end, f] of [
        [0, 1 - u],
        [1, u]
      ] as const) {
        const e = segA[o + 3 + end * 4]
        const s = segA[o + 4 + end * 4]
        bw[e] += f * (1 - s)
        bw[(e + 1) % 3] += f * s
      }
      const g = (j * cols + k) * 3
      for (let q = 0; q < 3; q++) {
        ids[g + q] = vs[q]
        w[g + q] = bw[q]
      }
    }
  }
  return { rows, cols, y: Float32Array.from(y), ids, w }
}

/** Interpolate a per-source attribute (dim components) onto the samples. */
export function sampleAttr(s: TubeSample, src: ArrayLike<number>, dim: number) {
  const n = s.rows * s.cols
  const out = new Float32Array(n * dim)
  for (let i = 0; i < n; i++) {
    for (let q = 0; q < 3; q++) {
      const v = s.ids[i * 3 + q] * dim
      const wq = s.w[i * 3 + q]
      if (!wq) continue
      for (let c = 0; c < dim; c++) out[i * dim + c] += src[v + c] * wq
    }
  }
  return out
}

/**
 * Knife pleats round a skirt: the radial profile over the pleat coordinate
 * u (period 1) — the face of each pleat runs out to the fold, then the cloth
 * turns sharply under and back: a sawtooth with a rounded crest, in
 * [−0.5, 0.5].
 */
export function knifePleat(u: number) {
  const f = u - Math.floor(u)
  // rise over 85% of the period, a quick turn-under over the rest
  const rise = 0.85
  const v = f < rise ? f / rise : 1 - (f - rise) / (1 - rise)
  // soften the crest (cloth bends, it doesn't crease to a knife edge)
  const s = v * v * (3 - 2 * v)
  return 0.35 * v + 0.65 * s - 0.5
}

/** Triangles of a rows × cols ring grid (closed round), skipping cut quads. */
export function gridTris(rows: number, cols: number, skip?: (j: number, k: number) => boolean) {
  const out: number[] = []
  for (let j = 0; j < rows - 1; j++) {
    for (let k = 0; k < cols; k++) {
      if (skip?.(j, k)) continue
      const a = j * cols + k
      const b = j * cols + ((k + 1) % cols)
      const c = (j + 1) * cols + ((k + 1) % cols)
      const d = (j + 1) * cols + k
      // (outward-facing for a ring ordered by increasing angle about +y
      // with rows going down)
      out.push(a, d, b, b, d, c)
    }
  }
  return Uint32Array.from(out)
}

/**
 * A sash's knot and the two ties hanging from it, as one small mesh (rig
 * space): a squashed roll for the knot at `at`, angle `th` round the body
 * (0 = front), and two ribbons `w` wide falling `len` dm, splayed a little,
 * the second shorter, each standing off the skirt as it falls.
 */
export function sashTies(at: [number, number, number], th: number, len: number, w: number) {
  const pos: number[] = []
  const index: number[] = []
  const nx = Math.sin(th)
  const nz = Math.cos(th)
  const tx = Math.cos(th)
  const tz = -Math.sin(th)
  // the knot: a short roll along the band
  const K = 12
  const kr = w * 0.42
  const kl = w * 0.9
  for (let a = 0; a < 3; a++) {
    const u = (a / 2 - 0.5) * kl
    for (let k = 0; k < K; k++) {
      const ph = (k / K) * Math.PI * 2
      const c = Math.cos(ph) * kr * 0.7
      const s = Math.sin(ph) * kr
      pos.push(
        at[0] + tx * u + nx * (c + kr * 0.6),
        at[1] + s,
        at[2] + tz * u + nz * (c + kr * 0.6)
      )
    }
  }
  for (let a = 0; a < 2; a++)
    for (let k = 0; k < K; k++) {
      const i0 = a * K + k
      const i1 = a * K + ((k + 1) % K)
      index.push(i0, i0 + K, i1, i1, i0 + K, i1 + K)
    }
  const ribbon = (ox: number, splay: number, L: number) => {
    const base = pos.length / 3
    const R = 16
    for (let j = 0; j < R; j++) {
      const t = j / (R - 1)
      const lat = ox + splay * t
      const out = kr * 1.1 + 0.15 * t * t
      const twist = 0.25 * Math.sin(t * 3.1 + ox * 4)
      for (const e of [-0.5, 0.5]) {
        const ee = e * w * (1 - 0.15 * t)
        pos.push(
          at[0] + tx * (lat + ee) + nx * (out + ee * twist),
          at[1] - kr * 0.3 - t * L,
          at[2] + tz * (lat + ee) + nz * (out + ee * twist)
        )
      }
    }
    for (let j = 0; j < R - 1; j++) {
      const a = base + j * 2
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  ribbon(-w * 0.35, -w * 0.5, len)
  ribbon(w * 0.35, w * 0.6, len * 0.82)
  return { pos: Float32Array.from(pos), index: Uint32Array.from(index) }
}
