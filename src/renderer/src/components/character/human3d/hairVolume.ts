// The hair VOLUME: what makes a hairstyle light as one mass instead of a pile
// of separately lit cards. Game hair (Frostbite / TressFX / UE groom cards)
// shades from a voxelized density of the whole groom, not from each card's own
// geometry — so a patch of hair shares its normal, its occlusion and its
// shadow, and only the texture adds per-hair detail.
//
// The groomed strands (rest rig space, decimetres) are splatted into a density
// grid (optical depth per dm: how much light a ray loses crossing the hair),
// the head / torso are added as solid, and the grid is blurred. From it, per
// strand point:
//   • a smooth hair-MASS normal  = −∇density (away from the hair + body mass;
//     a thin falling sheet gets a normal on each face, a ponytail a radial one)
//   • a FLOW tangent = the locally averaged strand direction (highlights run as
//     one band across the hairstyle instead of scattering card by card)
//   • ambient OCCLUSION = the cards (and body) actually lying above the point
//     — a fine, unblurred card-occupancy grid marched out along the normal
// The grid itself goes to the GPU as a 3D texture: the vertex shader marches
// it toward each light (deep-opacity self-shadowing — hair under hair, hair
// behind the head).
//
// Pure: no THREE. Deterministic (a regrow must stay bit-identical — see
// HumanStage.settleJob). Tests: tests/human3dHairVolume.test.js

export type V3 = [number, number, number]

export interface HairVolume {
  /** Rig-space corner of cell (0, 0, 0)'s CENTRE (dm). */
  min: V3
  /** Cell size (dm). */
  cell: number
  nx: number
  ny: number
  nz: number
  /** Optical density per dm (hair + solid body), blurred: x fastest, then y, then z. */
  dens: Float32Array
}

export interface VolumeOptions {
  /** Cell size (dm). Grown automatically past `maxCells`. */
  cell?: number
  /** Padding around the hair's bounds (dm). */
  pad?: number
  maxCells?: number
  /** Per strand width (dm): a card's coverage. Defaults to 0.02. */
  width?: ArrayLike<number>
  /** Average opacity of a card's area (its texture's mean coverage). */
  alpha?: number
  /** Body occupancy 0..1 at a rig-space point (the head, neck, torso). */
  solid?: (x: number, y: number, z: number) => number
  /** Optical density of the solid body (per dm). */
  solidDensity?: number
  /** Box-blur passes per axis for the shadow density (2 ≈ a Gaussian of σ ≈ 1.15 cells). */
  blur?: number
  /** Light a hair layer lets through relative to its coverage (forward scattering). */
  opacity?: number
  /** Card-occlusion grid cell (dm) and its cell cap. */
  aoCell?: number
  aoMaxCells?: number
  /** Optical depth of one fully covered card layer for the occlusion (× its coverage). */
  aoDensity?: number
  /** Optical density of the body for the occlusion (per dm of skin in front of a point). */
  bodyAO?: number
  /**
   * The head centre: where the density field is flat (inside an even, thick
   * mass) the normal falls back to pointing away from it (radially on the
   * head, horizontally below it).
   */
  center?: V3
}

/** Trilinear splat of `w` at grid coordinates (gx, gy, gz) (cell centres at integers). */
function splat(
  a: Float32Array,
  nx: number,
  ny: number,
  nz: number,
  gx: number,
  gy: number,
  gz: number,
  w: number
) {
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  const z0 = Math.floor(gz)
  const fx = gx - x0
  const fy = gy - y0
  const fz = gz - z0
  for (let c = 0; c < 8; c++) {
    const x = x0 + (c & 1)
    const y = y0 + ((c >> 1) & 1)
    const z = z0 + ((c >> 2) & 1)
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue
    const k = (c & 1 ? fx : 1 - fx) * ((c >> 1) & 1 ? fy : 1 - fy) * ((c >> 2) & 1 ? fz : 1 - fz)
    a[(z * ny + y) * nx + x] += w * k
  }
}

/** One box-blur pass (radius 1) along each axis, in place (scratch reused). */
function boxBlur3(a: Float32Array, nx: number, ny: number, nz: number, tmp: Float32Array) {
  const third = 1 / 3
  // x
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      const o = (z * ny + y) * nx
      for (let x = 0; x < nx; x++) {
        const l = a[o + (x > 0 ? x - 1 : x)]
        const r = a[o + (x < nx - 1 ? x + 1 : x)]
        tmp[o + x] = (l + a[o + x] + r) * third
      }
    }
  // y
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      const o = (z * ny + y) * nx
      const dn = y > 0 ? -nx : 0
      const up = y < ny - 1 ? nx : 0
      for (let x = 0; x < nx; x++)
        a[o + x] = (tmp[o + x + dn] + tmp[o + x] + tmp[o + x + up]) * third
    }
  // z
  const plane = nx * ny
  for (let z = 0; z < nz; z++) {
    const bk = z > 0 ? -plane : 0
    const fw = z < nz - 1 ? plane : 0
    const o = z * plane
    for (let i = 0; i < plane; i++) tmp[o + i] = (a[o + i + bk] + a[o + i] + a[o + i + fw]) * third
  }
  a.set(tmp)
}

/** Trilinear sample of a grid at a rig-space point (0 outside). */
export function sampleGrid(
  v: { min: V3; cell: number; nx: number; ny: number; nz: number },
  a: Float32Array,
  x: number,
  y: number,
  z: number
): number {
  const gx = (x - v.min[0]) / v.cell
  const gy = (y - v.min[1]) / v.cell
  const gz = (z - v.min[2]) / v.cell
  const { nx, ny, nz } = v
  if (gx < 0 || gy < 0 || gz < 0 || gx > nx - 1 || gy > ny - 1 || gz > nz - 1) return 0
  const x0 = Math.min(nx - 2, Math.floor(gx))
  const y0 = Math.min(ny - 2, Math.floor(gy))
  const z0 = Math.min(nz - 2, Math.floor(gz))
  const fx = gx - x0
  const fy = gy - y0
  const fz = gz - z0
  const o = (z0 * ny + y0) * nx + x0
  const p = nx * ny
  const c00 = a[o] * (1 - fx) + a[o + 1] * fx
  const c10 = a[o + nx] * (1 - fx) + a[o + nx + 1] * fx
  const c01 = a[o + p] * (1 - fx) + a[o + p + 1] * fx
  const c11 = a[o + p + nx] * (1 - fx) + a[o + p + nx + 1] * fx
  return (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz
}

/** Grid layout for a set of strand points (bounds + padding, capped cell count). */
function layout(pts: Float32Array, cell: number, pad: number, maxCells: number) {
  let x0 = Infinity
  let y0 = Infinity
  let z0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  let z1 = -Infinity
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i]
    const y = pts[i + 1]
    const z = pts[i + 2]
    if (x < x0) x0 = x
    if (y < y0) y0 = y
    if (z < z0) z0 = z
    if (x > x1) x1 = x
    if (y > y1) y1 = y
    if (z > z1) z1 = z
  }
  x0 -= pad
  y0 -= pad
  z0 -= pad
  x1 += pad
  y1 += pad
  z1 += pad
  let c = cell
  for (;;) {
    const nx = Math.max(2, Math.ceil((x1 - x0) / c) + 1)
    const ny = Math.max(2, Math.ceil((y1 - y0) / c) + 1)
    const nz = Math.max(2, Math.ceil((z1 - z0) / c) + 1)
    if (nx * ny * nz <= maxCells) return { min: [x0, y0, z0] as V3, cell: c, nx, ny, nz }
    c *= 1.15
  }
}

/**
 * Per-point frame: normal (xyz) + AO along the card's −side edge (w), and flow
 * tangent (xyz) + AO along its +side edge (w) (side = own tangent × normal,
 * the shader's card side).
 */
export interface HairFrames {
  frame: Float32Array
  flow: Float32Array
}

/**
 * Build the volume + per-point frames as a generator (yields between chunks
 * so a lazy regrow can spread it over frames; the result is identical to a
 * synchronous run). `count` strands of `points` points each, packed in `pts`.
 */
export function* hairVolumeSteps(
  pts: Float32Array,
  count: number,
  points: number,
  opts: VolumeOptions = {}
): Generator<void, { vol: HairVolume; frames: HairFrames }, void> {
  const L = layout(pts, opts.cell ?? 0.1, opts.pad ?? 0.5, opts.maxCells ?? 260000)
  const { nx, ny, nz, cell } = L
  const N = nx * ny * nz
  const dens = new Float32Array(N)
  // flow: tangents splatted (3 channels)
  const fx = new Float32Array(N)
  const fy = new Float32Array(N)
  const fz = new Float32Array(N)
  const alpha = opts.alpha ?? 0.7
  const inv3 = 1 / (cell * cell * cell)
  const half = cell * 0.5
  for (let s = 0; s < count; s++) {
    if (s % 256 === 255) yield
    const w = (opts.width ? opts.width[s] : 0.02) * alpha
    const o = s * points * 3
    for (let k = 0; k < points - 1; k++) {
      const a = o + k * 3
      const dx = pts[a + 3] - pts[a]
      const dy = pts[a + 4] - pts[a + 1]
      const dz = pts[a + 5] - pts[a + 2]
      const len = Math.hypot(dx, dy, dz)
      if (len < 1e-6) continue
      const n = Math.max(1, Math.ceil(len / half))
      const ds = len / n
      // optical density per dm: covered area (w · ds) over a cell's volume
      const wd = w * ds * inv3
      const tx = (dx / len) * wd
      const ty = (dy / len) * wd
      const tz = (dz / len) * wd
      for (let j = 0; j < n; j++) {
        const f = (j + 0.5) / n
        const gx = (pts[a] + dx * f - L.min[0]) / cell
        const gy = (pts[a + 1] + dy * f - L.min[1]) / cell
        const gz = (pts[a + 2] + dz * f - L.min[2]) / cell
        splat(dens, nx, ny, nz, gx, gy, gz, wd)
        splat(fx, nx, ny, nz, gx, gy, gz, tx)
        splat(fy, nx, ny, nz, gx, gy, gz, ty)
        splat(fz, nx, ny, nz, gx, gy, gz, tz)
      }
    }
  }
  yield
  // the body as solid: hair under the outer layer then shades away from the
  // head instead of toward it, and the head shadows the hair behind it
  const body = new Float32Array(N)
  if (opts.solid) {
    const sd = opts.solidDensity ?? 40
    for (let z = 0; z < nz; z++) {
      if (z % 8 === 7) yield
      const wz = L.min[2] + z * cell
      for (let y = 0; y < ny; y++) {
        const wy = L.min[1] + y * cell
        const o = (z * ny + y) * nx
        for (let x = 0; x < nx; x++) {
          const occ = opts.solid(L.min[0] + x * cell, wy, wz)
          if (occ > 0) {
            dens[o + x] += occ * sd
            body[o + x] = occ
          }
        }
      }
    }
  }
  const tmp = new Float32Array(N)
  boxBlur3(body, nx, ny, nz, tmp)
  const passes = opts.blur ?? 2
  for (let p = 0; p < passes; p++) {
    boxBlur3(dens, nx, ny, nz, tmp)
    yield
  }
  // the normal field: a wider blur (the hairstyle's shape, not its cards)
  const shape = dens.slice()
  for (let p = 0; p < 4; p++) {
    boxBlur3(shape, nx, ny, nz, tmp)
    yield
  }
  for (const a of [fx, fy, fz]) {
    for (let p = 0; p < passes + 2; p++) boxBlur3(a, nx, ny, nz, tmp)
    yield
  }
  // fibres scatter light forward: a lock passes far more than its coverage
  // suggests (the shadow / AO density; the normal field above is unscaled)
  const opacity = opts.opacity ?? 0.22
  for (let i = 0; i < N; i++) dens[i] *= opacity
  const vol: HairVolume = { ...L, dens }
  const P = count * points
  const frame = new Float32Array(P * 4)
  const flow = new Float32Array(P * 4)
  // gradients + flow per point, then robust scales for the fallbacks
  const gmag = new Float32Array(P)
  const fmag = new Float32Array(P)
  const h = cell
  for (let i = 0; i < P; i++) {
    if (i % 2048 === 2047) yield
    const x = pts[i * 3]
    const y = pts[i * 3 + 1]
    const z = pts[i * 3 + 2]
    const gx = sampleGrid(L, shape, x + h, y, z) - sampleGrid(L, shape, x - h, y, z)
    const gy = sampleGrid(L, shape, x, y + h, z) - sampleGrid(L, shape, x, y - h, z)
    const gz = sampleGrid(L, shape, x, y, z + h) - sampleGrid(L, shape, x, y, z - h)
    // outward = down the density gradient
    frame[i * 4] = -gx
    frame[i * 4 + 1] = -gy
    frame[i * 4 + 2] = -gz
    gmag[i] = Math.hypot(gx, gy, gz)
    const a = sampleGrid(L, fx, x, y, z)
    const b = sampleGrid(L, fy, x, y, z)
    const c = sampleGrid(L, fz, x, y, z)
    flow[i * 4] = a
    flow[i * 4 + 1] = b
    flow[i * 4 + 2] = c
    fmag[i] = Math.hypot(a, b, c)
  }
  yield
  const cen: V3 = opts.center ?? [
    L.min[0] + ((nx - 1) * cell) / 2,
    L.min[1] + (ny - 1) * cell,
    L.min[2] + ((nz - 1) * cell) / 2
  ]
  const gRef = median(gmag) * 0.3 + 1e-6
  const fRef = median(fmag) * 0.25 + 1e-6
  for (let s = 0; s < count; s++) {
    if (s % 256 === 255) yield
    for (let k = 0; k < points; k++) {
      const i = s * points + k
      const o = i * 3
      // own tangent (central difference along the strand)
      const ka = Math.max(0, k - 1)
      const kb = Math.min(points - 1, k + 1)
      const pa = (s * points + ka) * 3
      const pb = (s * points + kb) * 3
      let tx = pts[pb] - pts[pa]
      let ty = pts[pb + 1] - pts[pa + 1]
      let tz = pts[pb + 2] - pts[pa + 2]
      const tl = Math.hypot(tx, ty, tz) || 1
      tx /= tl
      ty /= tl
      tz /= tl
      // where the field is weak (a parting, crossing flows, a lone strand) the
      // strand's own direction takes over smoothly
      const fw = Math.max(0, 1 - fmag[i] / fRef)
      // (oriented like the strand itself: where the field runs against it — a
      // lock folding back over a shoulder — neighbouring points would hold
      // opposite flows, and the GPU interpolates through a zero vector)
      const sgn = flow[i * 4] * tx + flow[i * 4 + 1] * ty + flow[i * 4 + 2] * tz < 0 ? -1 : 1
      let ax = flow[i * 4] * sgn + tx * fRef * fw
      let ay = flow[i * 4 + 1] * sgn + ty * fRef * fw
      let az = flow[i * 4 + 2] * sgn + tz * fRef * fw
      const al = Math.hypot(ax, ay, az) || 1
      ax /= al
      ay /= al
      az /= al
      flow[i * 4] = ax
      flow[i * 4 + 1] = ay
      flow[i * 4 + 2] = az
      flow[i * 4 + 3] = 1
      // the normal: the density gradient, falling back to the radial
      // direction where the field is flat (the middle of a thick, even mass).
      // Never made perpendicular to the flow: an afro's strands grow ALONG
      // the mass normal, and removing that part leaves only noise
      let nx2 = frame[i * 4]
      let ny2 = frame[i * 4 + 1]
      let nz2 = frame[i * 4 + 2]
      const gw = Math.max(0, 1 - gmag[i] / gRef)
      if (gw > 0) {
        const rx = pts[o] - cen[0]
        const ry = Math.max(0, pts[o + 1] - cen[1])
        const rz = pts[o + 2] - cen[2]
        const rl = Math.hypot(rx, ry, rz) || 1
        nx2 += (rx / rl) * gRef * gw
        ny2 += (ry / rl) * gRef * gw
        nz2 += (rz / rl) * gRef * gw
      }
      const nl = Math.hypot(nx2, ny2, nz2)
      if (nl < 1e-9) {
        nx2 = 0
        ny2 = 0
        nz2 = 1
      } else {
        nx2 /= nl
        ny2 /= nl
        nz2 /= nl
      }
      frame[i * 4] = nx2
      frame[i * 4 + 1] = ny2
      frame[i * 4 + 2] = nz2
    }
  }
  yield
  // Occlusion from the CARDS actually lying above each point (a fine,
  // unblurred occupancy grid) — not from the blurred density, which measured
  // how THICK the mass is around a point: every outer card then got its own
  // grey (a patchwork of ~4 cm locks, each a different shade). Cards on the
  // surface see open sky (1); a card under another, or deep in the mass, sits
  // in its shade; the body (head, neck, back) occludes what faces it.
  const occ = yield* cardOccupancy(pts, count, points, frame, opts)
  const aoK = opts.aoDensity ?? 1.6
  const bodyK = opts.bodyAO ?? 9
  // occlusion out along direction d from a point (the cone's rays)
  const occRay = (x: number, y: number, z: number, d0: number, d1: number, d2: number) => {
    let tau = 0
    let prev = AO_START
    for (const st of AO_STEPS) {
      tau += sampleGrid(occ, occ.a, x + d0 * st, y + d1 * st, z + d2 * st) * (st - prev)
      prev = st
    }
    return Math.exp(-tau * aoK)
  }
  for (let s = 0; s < count; s++) {
    if (s % 64 === 63) yield
    const w = opts.width ? opts.width[s] : 0.02
    for (let k = 0; k < points; k++) {
      const i = s * points + k
      const o = i * 3
      const px = pts[o]
      const py = pts[o + 1]
      const pz = pts[o + 2]
      const n0 = frame[i * 4]
      const n1 = frame[i * 4 + 1]
      const n2 = frame[i * 4 + 2]
      // the card's own side (the shader's: own tangent × mass normal)
      const pa = (s * points + Math.max(0, k - 1)) * 3
      const pb = (s * points + Math.min(points - 1, k + 1)) * 3
      const t0 = pts[pb] - pts[pa]
      const t1 = pts[pb + 1] - pts[pa + 1]
      const t2 = pts[pb + 2] - pts[pa + 2]
      let s0 = t1 * n2 - t2 * n1
      let s1 = t2 * n0 - t0 * n2
      let s2 = t0 * n1 - t1 * n0
      const sl = Math.hypot(s0, s1, s2)
      if (sl < 1e-9) {
        s0 = 0
        s1 = 0
        s2 = 0
      } else {
        s0 /= sl
        s1 /= sl
        s2 /= sl
      }
      // AO at either side of the card (its two long edges): a card half
      // covered by a neighbour darkens on that half only — one value along
      // the centre, smeared over the whole 2 cm card, turned the uncovered
      // half into a dark blot wherever a lock above ended
      const tt = k / Math.max(1, points - 1)
      const e = 0.35 * w * (1 - 0.3 * tt * tt)
      for (let side = 0; side < 2; side++) {
        const sg = side === 0 ? -1 : 1
        const x = px + s0 * e * sg
        const y = py + s1 * e * sg
        const z = pz + s2 * e * sg
        // two rays: the normal and tilted outward over this edge (a cone)
        let d0 = n0 + s0 * 0.5 * sg
        let d1 = n1 + s1 * 0.5 * sg
        let d2 = n2 + s2 * 0.5 * sg
        const dl = Math.hypot(d0, d1, d2) || 1
        d0 /= dl
        d1 /= dl
        d2 /= dl
        const ao = occRay(x, y, z, n0, n1, n2) * 0.6 + occRay(x, y, z, d0, d1, d2) * 0.4
        if (side === 0) frame[i * 4 + 3] = ao
        else flow[i * 4 + 3] = ao
      }
      // the body facing the point (the inner face of a curtain beside the
      // cheek, hair tucked against the neck)
      let tb = 0
      let prev = MARCH_START
      for (const st of BODY_STEPS) {
        tb += sampleGrid(L, body, px + n0 * st, py + n1 * st, pz + n2 * st) * (st - prev)
        prev = st
      }
      const kb = Math.exp(-tb * bodyK)
      frame[i * 4 + 3] *= kb
      flow[i * 4 + 3] *= kb
    }
  }
  return { vol, frames: { frame, flow } }
}

/**
 * The cards as an occupancy grid (fine cells, no blur): each strand segment
 * is splatted as its card — `width` across, lying on the mass (⟂ normal and
 * flow) — with its mean coverage, as optical density per dm (a ray crossing
 * one fully covered card layer gathers ≈ `alpha`).
 */
function* cardOccupancy(
  pts: Float32Array,
  count: number,
  points: number,
  frame: Float32Array,
  opts: VolumeOptions
): Generator<
  void,
  { min: V3; cell: number; nx: number; ny: number; nz: number; a: Float32Array },
  void
> {
  const L = layout(pts, opts.aoCell ?? 0.05, 0.45, opts.aoMaxCells ?? 900000)
  const { nx, ny, nz, cell } = L
  const a = new Float32Array(nx * ny * nz)
  const alpha = opts.alpha ?? 0.7
  const inv3 = 1 / (cell * cell * cell)
  const half = cell * 0.7
  for (let s = 0; s < count; s++) {
    if (s % 128 === 127) yield
    const w = opts.width ? opts.width[s] : 0.02
    // across the card: enough samples that no cell between them is skipped
    const nAcross = Math.max(1, Math.ceil(w / half))
    const o = s * points
    for (let k = 0; k < points - 1; k++) {
      const pa = (o + k) * 3
      const dx = pts[pa + 3] - pts[pa]
      const dy = pts[pa + 4] - pts[pa + 1]
      const dz = pts[pa + 5] - pts[pa + 2]
      const len = Math.hypot(dx, dy, dz)
      if (len < 1e-6) continue
      // the side direction at this point (frame normal × flow)
      const q = (o + k) * 4
      const n0 = frame[q]
      const n1 = frame[q + 1]
      const n2 = frame[q + 2]
      let s0 = n1 * (dz / len) - n2 * (dy / len)
      let s1 = n2 * (dx / len) - n0 * (dz / len)
      let s2 = n0 * (dy / len) - n1 * (dx / len)
      const sl = Math.hypot(s0, s1, s2)
      if (sl < 1e-6) {
        s0 = 1
        s1 = 0
        s2 = 0
      } else {
        s0 /= sl
        s1 /= sl
        s2 /= sl
      }
      const nAlong = Math.max(1, Math.ceil(len / half))
      const wd = alpha * (w / nAcross) * (len / nAlong) * inv3
      for (let j = 0; j < nAlong; j++) {
        const f = (j + 0.5) / nAlong
        const cx = pts[pa] + dx * f
        const cy = pts[pa + 1] + dy * f
        const cz = pts[pa + 2] + dz * f
        for (let m = 0; m < nAcross; m++) {
          // (a card thins toward its feathered edges)
          const u = (m + 0.5) / nAcross - 0.5
          const e = u * w
          const wgt = wd * (1.1 - 1.2 * u * u)
          splat(
            a,
            nx,
            ny,
            nz,
            (cx + s0 * e - L.min[0]) / cell,
            (cy + s1 * e - L.min[1]) / cell,
            (cz + s2 * e - L.min[2]) / cell,
            wgt
          )
        }
      }
    }
  }
  return { ...L, a }
}

/**
 * Marches start this far out (dm): past the point's own card and layer, which
 * the blur smears around it (the deep-opacity bias), or every hair would sit
 * in its own shade.
 */
export const MARCH_START = 0.03
/**
 * The card-occlusion march (dm): it starts past the point's own card (its
 * splat spreads one 0.5 mm… 5 mm cell) and looks out ~3.6 cm.
 */
const AO_START = 0.06
const AO_STEPS = [0.08, 0.1, 0.13, 0.17, 0.22, 0.28, 0.36]
/** The body-occlusion march (dm): skin within ~3 cm in front of a point darkens it. */
const BODY_STEPS = [0.05, 0.1, 0.16, 0.24, 0.35]

/** hairVolumeSteps run to completion. */
export function hairVolume(pts: Float32Array, count: number, points: number, opts?: VolumeOptions) {
  const it = hairVolumeSteps(pts, count, points, opts)
  let r = it.next()
  while (!r.done) r = it.next()
  return r.value
}

function median(a: Float32Array) {
  if (!a.length) return 0
  // (a sampled median: plenty for a scale, and O(n) on 50k+ points)
  const step = Math.max(1, Math.floor(a.length / 4096))
  const s: number[] = []
  for (let i = 0; i < a.length; i += step) s.push(a[i])
  s.sort((x, y) => x - y)
  return s[s.length >> 1]
}

/**
 * Transmittance from a point toward a direction through the volume — the
 * CPU twin of the vertex shader's march (tests + diagnostics). `steps` are
 * distances (dm).
 */
export function transmittance(vol: HairVolume, p: V3, dir: V3, steps = SHADOW_STEPS): number {
  let tau = 0
  let prev = MARCH_START
  for (const s of steps) {
    tau +=
      sampleGrid(vol, vol.dens, p[0] + dir[0] * s, p[1] + dir[1] * s, p[2] + dir[2] * s) *
      (s - prev)
    prev = s
  }
  return Math.exp(-tau)
}

/** The shader's march toward a light (dm): dense near the point, out to ~12 cm. */
export const SHADOW_STEPS = [0.06, 0.1, 0.15, 0.22, 0.32, 0.45, 0.62, 0.85, 1.15]
