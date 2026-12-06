// The TURN frame: what the spring solvers (hair bones, cloth) integrate in, so
// that ORBITING the camera around the figure feels like spinning a real person
// on the spot — the hair and the skirt fling out and trail behind the turn.
//
// Nothing in the world moves when the user drags the orbit camera; the solvers
// fake the physics by simulating in the camera's yaw frame: the world turned
// by −spin about the body's vertical centre line (`axis`), where the figure IS
// turning. Each step a solver maps its goals (and its colliders) world → frame
// with `turnFrame(spin, axis)`, integrates there (inertia, drag, springs,
// constraints) and maps the result back with `turnFrameInverse`. Lag behind
// the turn and centrifugal flare then come out of the inertia for free, scaled
// by how fast the user turns. Gravity is invariant under a yaw and a constant
// spin is just another inertial frame, so the rest pose stays a fixed point:
// nothing moves while nothing moves.
//
// The axis is the body's centre line (the vertical through the midpoint of the
// rest `root` and `neck02` joints), NOT the camera target: panning or focusing
// a hand must not swing the figure around a point beside it.
//
// HumanStage owns ONE `Turn` (`stage.turn`) and advances it once a frame with
// `advanceTurn` (after OrbitControls.update(), before the solvers). `spin` is
// already re-anchored across jumps (programmatic camera sets, a focus glide's
// excess): solvers just use it and never see a jump as motion.
//
// Pure: no THREE. Rig space (decimetres, y up); 3×4 matrices row-major.
// Tests: tests/human3dHairBones.test.js ("turning the figure").

export interface Turn {
  /** Unwrapped camera azimuth about the target (rad): atan2(cam.x − t.x, cam.z − t.z). */
  yaw: number
  /** Smoothed FELT angular velocity (rad/s; the figure appears to turn at −rate). */
  rate: number
  /** This frame's camera change was (wholly or partly) not felt — `spin` already skips it. */
  jump: boolean
  /** The FELT yaw (rad): `yaw` with every jump taken out. Continuous — the solvers' frame angle. */
  spin: number
  /** The spin axis: the body's vertical centre line, rig-space (x, z) in dm. */
  axis: [number, number]
}

export const TURN = {
  /** A one-frame azimuth change above this (rad) can't come from a drag (OrbitControls damps them). */
  jumpDelta: 0.5,
  /** The felt rate's cap (rad/s): a violent flick spins the figure at most ~1.5 turns/s. */
  maxRate: 3 * Math.PI,
  /** ...and while the camera glides to a region (focus tween): calm. */
  calmRate: 1.2,
  /** `rate` smoothing time constant (s). */
  rateTau: 0.08
}

export function createTurn(): Turn {
  return { yaw: 0, rate: 0, jump: true, spin: 0, axis: [0, 0] }
}

/** The orbit camera's azimuth about its target (rad), OrbitControls' theta. */
export function cameraAzimuth(cx: number, cz: number, tx: number, tz: number) {
  return Math.atan2(cx - tx, cz - tz)
}

const wrapPi = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI

/**
 * Advance `t` (in place) to this frame's camera `azimuth`. `jump`: the camera
 * was set programmatically (nothing is felt, the frame re-anchors). `calm`: a
 * focus glide (felt, but capped at `TURN.calmRate`). Any part of the change
 * beyond the cap is not felt either.
 */
export function advanceTurn(
  t: Turn,
  azimuth: number,
  dt: number,
  o: { jump?: boolean; calm?: boolean } = {}
): Turn {
  const d = wrapPi(azimuth - t.yaw)
  t.yaw += d
  let felt = 0
  if (!o.jump && dt > 1e-4 && Math.abs(d) <= TURN.jumpDelta) {
    const cap = (o.calm ? TURN.calmRate : TURN.maxRate) * dt
    felt = Math.max(-cap, Math.min(cap, d))
  }
  t.jump = !!o.jump || Math.abs(d - felt) > 1e-9
  t.spin += felt
  if (dt > 1e-4) {
    const k = 1 - Math.exp(-dt / TURN.rateTau)
    t.rate += (felt / dt - t.rate) * k
    if (Math.abs(t.rate) < 1e-6) t.rate = 0
  }
  return t
}

/**
 * World → turn frame, as a 3×4: a rotation by −spin about the vertical line
 * through `axis` (x, z). (Applied to the camera position it lands the camera
 * at azimuth 0: the frame is the camera's, the figure turns in it.)
 */
export function turnFrame(
  spin: number,
  axis: readonly [number, number],
  out = new Float32Array(12)
): Float32Array {
  const c = Math.cos(spin)
  const s = Math.sin(spin)
  const [ax, az] = axis
  // x' = c·x − s·z, z' = s·x + c·z (about the axis)
  out[0] = c
  out[1] = 0
  out[2] = -s
  out[3] = ax - (c * ax - s * az)
  out[4] = 0
  out[5] = 1
  out[6] = 0
  out[7] = 0
  out[8] = s
  out[9] = 0
  out[10] = c
  out[11] = az - (s * ax + c * az)
  return out
}

/** Turn frame → world (the inverse of `turnFrame`). */
export function turnFrameInverse(
  spin: number,
  axis: readonly [number, number],
  out = new Float32Array(12)
): Float32Array {
  return turnFrame(-spin, axis, out)
}

/** dst[i] = F · src[i] for `n` 3×4 row-major matrices (dst may not alias src). */
export function frameMats(
  F: ArrayLike<number>,
  src: ArrayLike<number>,
  dst: Float32Array,
  n: number
) {
  for (let m = 0; m < n; m++) {
    const o = m * 12
    for (let r = 0; r < 3; r++) {
      const f0 = F[r * 4]
      const f1 = F[r * 4 + 1]
      const f2 = F[r * 4 + 2]
      for (let c = 0; c < 4; c++)
        dst[o + r * 4 + c] =
          f0 * src[o + c] + f1 * src[o + 4 + c] + f2 * src[o + 8 + c] + (c === 3 ? F[r * 4 + 3] : 0)
    }
  }
  return dst
}

/** dst = F · src for `n` xyz points (in place allowed). */
export function framePoints(
  F: ArrayLike<number>,
  src: ArrayLike<number>,
  dst: Float32Array,
  n = Math.floor(src.length / 3)
) {
  for (let i = 0; i < n * 3; i += 3) {
    const x = src[i]
    const y = src[i + 1]
    const z = src[i + 2]
    dst[i] = F[0] * x + F[1] * y + F[2] * z + F[3]
    dst[i + 1] = F[4] * x + F[5] * y + F[6] * z + F[7]
    dst[i + 2] = F[8] * x + F[9] * y + F[10] * z + F[11]
  }
  return dst
}
