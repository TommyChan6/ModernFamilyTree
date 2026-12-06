// The 3D character's performance rewrites must not change a single bit of
// output: each optimised routine is checked against a verbatim copy of the
// implementation it replaced (hair curl, volume depth, quad normals), and the
// sparse normal recompute (blink morphs) against a full recompute.
import { describe, it, expect } from 'vitest'
import {
  curlStrand,
  rng,
  volumeDepth
} from '../src/renderer/src/components/character/human3d/hairGroom'
import {
  applyStencil,
  catmullClark,
  normalSupport,
  quadNormals,
  quadNormalsSparse
} from '../src/renderer/src/components/character/human3d/subdivision'

// ── Reference implementations (as they were before the perf pass) ──────────
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]

function curlStrandRef(out, o, n, opts) {
  if (opts.curl <= 0 && opts.wave <= 0 && opts.frizz <= 0) return
  const from = opts.from ?? 0.12
  let len = 0
  for (let i = 1; i < n; i++) {
    const a = o + i * 3
    len += Math.hypot(out[a] - out[a - 3], out[a + 1] - out[a - 2], out[a + 2] - out[a - 1])
  }
  const base = Float32Array.from(out.subarray(o, o + n * 3))
  let side = [1, 0, 0]
  for (let i = 1; i < n; i++) {
    const a = o + i * 3
    const t = i / (n - 1)
    const tan = norm([
      base[i * 3] - base[i * 3 - 3],
      base[i * 3 + 1] - base[i * 3 - 2],
      base[i * 3 + 2] - base[i * 3 - 1]
    ])
    let b = cross(tan, side)
    if (Math.hypot(...b) < 1e-4) b = cross(tan, [0, 1, 0])
    b = norm(b)
    side = norm(cross(b, tan))
    const ramp = Math.min(1, Math.max(0, (t - from) / 0.2))
    const s = (t * len) / opts.period + opts.phase
    const ang = s * Math.PI * 2
    const cr = opts.curl * ramp
    const wv = opts.wave * ramp
    const fz = opts.frizz * ramp * t
    for (let c = 0; c < 3; c++) {
      out[a + c] =
        base[i * 3 + c] +
        (Math.cos(ang) * side[c] + Math.sin(ang) * b[c]) * cr +
        Math.sin(ang * 0.5) * side[c] * wv +
        (opts.jitter() - 0.5) * fz
    }
  }
}

function volumeDepthRef(pts, c, out, nAz = 72, nEl = 48, thin = 0.02) {
  const n = pts.length / 3
  const lo = new Float32Array(nAz * nEl).fill(Infinity)
  const hi = new Float32Array(nAz * nEl).fill(-Infinity)
  const rr = new Float32Array(n)
  const fa = new Float32Array(n)
  const fe = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const dx = pts[i * 3] - c[0]
    const dy = pts[i * 3 + 1] - c[1]
    const dz = pts[i * 3 + 2] - c[2]
    const r = Math.hypot(dx, dy, dz) || 1e-6
    rr[i] = r
    fa[i] = ((Math.atan2(dx, dz) + Math.PI) / (2 * Math.PI)) * nAz - 0.5
    fe[i] = ((Math.asin(Math.max(-1, Math.min(1, dy / r))) + Math.PI / 2) / Math.PI) * nEl - 0.5
    const a = ((Math.round(fa[i]) % nAz) + nAz) % nAz
    const e = Math.max(0, Math.min(nEl - 1, Math.round(fe[i])))
    const k = e * nAz + a
    if (r < lo[k]) lo[k] = r
    if (r > hi[k]) hi[k] = r
  }
  for (let pass = 0; pass < 3; pass++) {
    const l2 = lo.slice()
    const h2 = hi.slice()
    for (let e = 0; e < nEl; e++) {
      for (let a = 0; a < nAz; a++) {
        let sl = 0
        let sh = 0
        let w = 0
        for (let de = -1; de <= 1; de++) {
          const ee = e + de
          if (ee < 0 || ee >= nEl) continue
          for (let da = -1; da <= 1; da++) {
            const k = ee * nAz + ((a + da + nAz) % nAz)
            if (!isFinite(lo[k])) continue
            sl += lo[k]
            sh += hi[k]
            w++
          }
        }
        if (w) {
          l2[e * nAz + a] = sl / w
          h2[e * nAz + a] = sh / w
        }
      }
    }
    lo.set(l2)
    hi.set(h2)
  }
  const at = (m, a, e) => m[Math.max(0, Math.min(nEl - 1, e)) * nAz + (((a % nAz) + nAz) % nAz)]
  for (let i = 0; i < n; i++) {
    const a0 = Math.floor(fa[i])
    const e0 = Math.floor(fe[i])
    const ta = fa[i] - a0
    const te = fe[i] - e0
    let l = 0
    let h = 0
    let w = 0
    for (const [da, de, ww] of [
      [0, 0, (1 - ta) * (1 - te)],
      [1, 0, ta * (1 - te)],
      [0, 1, (1 - ta) * te],
      [1, 1, ta * te]
    ]) {
      const lv = at(lo, a0 + da, e0 + de)
      if (!isFinite(lv)) continue
      l += lv * ww
      h += at(hi, a0 + da, e0 + de) * ww
      w += ww
    }
    if (!w) {
      out[i] = 1
      continue
    }
    l /= w
    h /= w
    const span = h - l
    out[i] = span < thin ? 1 : Math.min(1, Math.max(0, (rr[i] - l) / span))
  }
}

function quadNormalsRef(quads, pos, out) {
  out.fill(0)
  const nq = quads.length / 4
  for (let q = 0; q < nq; q++) {
    const a = quads[q * 4] * 3
    const b = quads[q * 4 + 1] * 3
    const c = quads[q * 4 + 2] * 3
    const d = quads[q * 4 + 3] * 3
    const ux = pos[c] - pos[a]
    const uy = pos[c + 1] - pos[a + 1]
    const uz = pos[c + 2] - pos[a + 2]
    const vx = pos[d] - pos[b]
    const vy = pos[d + 1] - pos[b + 1]
    const vz = pos[d + 2] - pos[b + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    for (const i of [a, b, c, d]) {
      out[i] += nx
      out[i + 1] += ny
      out[i + 2] += nz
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

// ── Fixtures ───────────────────────────────────────────────────────────────
/** Hanging strands off a head-sized sphere, a little wiggly (some straight). */
function strands(count, points, seed) {
  const R = rng(seed)
  const pts = new Float32Array(count * points * 3)
  for (let s = 0; s < count; s++) {
    const az = R() * Math.PI * 2
    const el = R() * 1.2
    let x = Math.sin(az) * Math.cos(el) * 0.9
    let y = 7.5 + Math.sin(el) * 0.9
    let z = Math.cos(az) * Math.cos(el) * 0.9
    const straight = s % 7 === 0
    for (let k = 0; k < points; k++) {
      const o = (s * points + k) * 3
      pts[o] = x
      pts[o + 1] = y
      pts[o + 2] = z
      // straight down (degenerate frame: tan ∥ the fallback axis) or wavy
      x += straight ? 0 : (R() - 0.5) * 0.05
      y -= 0.08
      z += straight ? 0 : (R() - 0.5) * 0.05
    }
  }
  return pts
}

/** A bumpy n×n quad grid (closed rows aren't needed for the stencil). */
function grid(n) {
  const quads = []
  const quadUV = []
  const uv = []
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) uv.push(i / n, j / n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i
      const q = [a, a + 1, a + n + 2, a + n + 1]
      quads.push(...q)
      quadUV.push(...q)
    }
  const base = new Float32Array((n + 1) * (n + 1) * 3)
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const v = (j * (n + 1) + i) * 3
      base[v] = i * 0.1
      base[v + 1] = Math.sin(i * 0.7) * Math.cos(j * 0.4) * 0.05
      base[v + 2] = j * 0.1
    }
  return { quads, quadUV, uv, base, verts: (n + 1) * (n + 1) }
}

describe('human3d perf rewrites are bit-identical', () => {
  it('curlStrand matches the original (curl, wave, frizz, degenerate frames)', () => {
    for (const [curl, wave, frizz] of [
      [0.08, 0, 0],
      [0, 0.05, 0.02],
      [0.12, 0.03, 0.1],
      [0, 0, 0]
    ]) {
      const P = 24
      const a = strands(60, P, 11)
      const b = a.slice()
      const ja = rng(5)
      const jb = rng(5)
      for (let s = 0; s < 60; s++) {
        const opts = { curl, wave, frizz, period: 0.6, phase: s * 0.37, from: 0.1 }
        curlStrand(a, s * P * 3, P, { ...opts, jitter: ja })
        curlStrandRef(b, s * P * 3, P, { ...opts, jitter: jb })
      }
      expect(Array.from(a)).toEqual(Array.from(b))
    }
  })

  it('curlStrand works on strands longer than its scratch buffer', () => {
    const P = 80
    const a = strands(3, P, 3)
    const b = a.slice()
    const opts = { curl: 0.1, wave: 0.02, frizz: 0.05, period: 0.5, phase: 0.2 }
    for (let s = 0; s < 3; s++) {
      curlStrand(a, s * P * 3, P, { ...opts, jitter: rng(9 + s) })
      curlStrandRef(b, s * P * 3, P, { ...opts, jitter: rng(9 + s) })
    }
    expect(Array.from(a)).toEqual(Array.from(b))
  })

  it('volumeDepth matches the original', () => {
    const pts = strands(400, 20, 77)
    const a = new Float32Array(pts.length / 3)
    const b = new Float32Array(pts.length / 3)
    volumeDepth(pts, [0, 7.5, 0], a)
    volumeDepthRef(pts, [0, 7.5, 0], b)
    expect(Array.from(a)).toEqual(Array.from(b))
    // sparse coverage (empty bins on the far side) and a custom grid
    const few = strands(12, 6, 4)
    const c = new Float32Array(few.length / 3)
    const d = new Float32Array(few.length / 3)
    volumeDepth(few, [0, 7.5, 0], c, 40, 20, 0.05)
    volumeDepthRef(few, [0, 7.5, 0], d, 40, 20, 0.05)
    expect(Array.from(c)).toEqual(Array.from(d))
  })

  it('applyStencil (xyz fast path) matches the generic loop', () => {
    const g = grid(10)
    const sub = catmullClark(g.quads, g.quadUV, g.uv)
    const st = sub.stencil
    const fast = applyStencil(st, g.base, new Float32Array(sub.fineCount * 3))
    const ref = new Float32Array(sub.fineCount * 3)
    for (let r = 0; r < st.start.length - 1; r++) {
      let x = 0
      let y = 0
      let z = 0
      for (let k = st.start[r]; k < st.start[r + 1]; k++) {
        const s = st.src[k] * 3
        x += g.base[s] * st.w[k]
        y += g.base[s + 1] * st.w[k]
        z += g.base[s + 2] * st.w[k]
      }
      ref[r * 3] = x
      ref[r * 3 + 1] = y
      ref[r * 3 + 2] = z
    }
    expect(Array.from(fast)).toEqual(Array.from(ref))
  })

  it('quadNormals matches the original', () => {
    const g = grid(12)
    const sub = catmullClark(g.quads, g.quadUV, g.uv)
    const fine = applyStencil(sub.stencil, g.base, new Float32Array(sub.fineCount * 3))
    const a = quadNormals(sub.quads, fine, new Float32Array(fine.length))
    const b = quadNormalsRef(sub.quads, fine, new Float32Array(fine.length))
    expect(Array.from(a)).toEqual(Array.from(b))
  })

  it('quadNormalsSparse equals a full recompute on the support, and nothing else moves', () => {
    const g = grid(16)
    const sub = catmullClark(g.quads, g.quadUV, g.uv)
    const nf = sub.fineCount
    const fine = applyStencil(sub.stencil, g.base, new Float32Array(nf * 3))
    const rest = quadNormals(sub.quads, fine, new Float32Array(nf * 3))
    // a sparse "blink": two cage vertices dip
    const delta = new Float32Array(g.verts * 3)
    delta[(5 * 17 + 6) * 3 + 1] = -0.03
    delta[(5 * 17 + 7) * 3 + 1] = -0.02
    const fineDelta = applyStencil(sub.stencil, delta, new Float32Array(nf * 3))
    const moved = new Uint8Array(nf)
    for (let v = 0; v < nf; v++)
      moved[v] = fineDelta[v * 3] || fineDelta[v * 3 + 1] || fineDelta[v * 3 + 2] ? 1 : 0
    const support = normalSupport(sub.quads, moved)
    expect(support.verts.length).toBeGreaterThan(0)
    expect(support.verts.length).toBeLessThan(nf / 2)
    const shifted = fine.slice()
    for (let i = 0; i < shifted.length; i++) shifted[i] += fineDelta[i]
    const full = quadNormals(sub.quads, shifted, new Float32Array(nf * 3))
    const sparse = quadNormalsSparse(sub.quads, shifted, new Float32Array(nf * 3), support)
    const inSupport = new Uint8Array(nf)
    for (const v of support.verts) inSupport[v] = 1
    for (let v = 0; v < nf; v++) {
      for (let c = 0; c < 3; c++) {
        if (inSupport[v]) expect(sparse[v * 3 + c]).toBe(full[v * 3 + c])
        // outside the support the shape's normals are untouched
        else expect(full[v * 3 + c]).toBe(rest[v * 3 + c])
      }
    }
    // every moved vertex is in the support
    for (let v = 0; v < nf; v++) if (moved[v]) expect(inSupport[v]).toBe(1)
  })
})
