import { ball, bone, Clay, egg, type Field, half, mix, type V3 } from './clay.ts'
import { type Frame, joints } from './frame.ts'

/* The body itself: trunk, arms, hands and legs. What people have on is made out of the same shapes, a little larger. */

const { sin, cos, abs } = Math
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

export const trunk = (f: Frame) => {
  const [rx, ry] = f.rib
  const [bx, by] = f.belly
  const [sx, sy] = f.seat
  const k = f.chest / 1.19
  const c = new Clay()
    .add(egg([-0.004, 0, f.chest], [rx, ry, 0.165 * k]))
    .add(egg([0.004, 0, f.waist], [bx, by, 0.13 * k]), 0.07 * k)
    .add(egg([-0.006, 0, f.hip + 0.035 * k], [sx * 0.94, sy, 0.1 * k]), 0.07 * k)
    .both(
      (s) =>
        bone(
          [-0.012, s * 0.04, f.shoulder + 0.012],
          [-0.006, s * (f.shoulderY - 0.012), f.shoulder - 0.004],
          0.056 * f.arm,
          0.05 * f.arm,
        ),
      0.05 * k,
    )
    .both(
      (s) =>
        bone(
          [-0.024, s * 0.012, f.neck + 0.03 * k],
          [-0.018, s * f.shoulderY * 0.6, f.shoulder + 0.026 * k],
          0.026 * f.arm,
          0.022 * f.arm,
        ),
      0.045 * k,
    )
    .both((s) => ball([-0.05 * k, s * 0.055 * k, f.hip + 0.006], 0.07 * k * (f.sort === 'she' ? 1.06 : 0.96)), 0.05 * k)
  if (f.sort === 'he') {
    c.both((s) => egg([0.052, s * 0.062, f.chest + 0.052], [0.05, 0.072, 0.056]), 0.05)
  }
  if (f.sort === 'she') {
    c.both((s) => egg([0.054, s * 0.053, f.chest + 0.014], [0.052, 0.054, 0.056]), 0.035)
  }
  return c
}
export const throat = (f: Frame) => {
  const k = f.chest / 1.19
  const r = f.sort === 'he' ? 0.052 : f.sort === 'she' ? 0.041 : 0.036
  return bone([-0.018 * k, 0, f.neck - 0.03 * k], [0.002, 0, f.chin + 0.06 * f.head], r * 1.06, r)
}

/** From the shoulder to the wrist. */
export const arm = (f: Frame, s: number) => {
  const j = joints(f, s)
  const q = f.arm
  return new Clay()
    .add(bone(j.shoulder, j.elbow, 0.051 * q, 0.037 * q))
    .add(egg(add(between(j.shoulder, j.elbow, 0.5), [0.008, 0, 0]), [0.041 * q, 0.044 * q, 0.07 * q]), 0.03)
    .add(bone(j.elbow, j.wrist, 0.0365 * q, 0.0255 * q), 0.03)
    .add(ball(add(between(j.elbow, j.wrist, 0.26), j.back, 0.003), 0.038 * q), 0.05)
}
/** Along the arm from the shoulder, across to the front, out of the back of the hand. */
export const armward = (f: Frame, s: number, from: 'shoulder' | 'wrist' = 'shoulder') => {
  const j = joints(f, s)
  const o = j[from]
  const { along: u, back: b } = j
  return (x: number, y: number, z: number): V3 => {
    const [px, py, pz] = [x - o[0], y - o[1], z - o[2]]
    return [py * u[1] + pz * u[2], px, py * b[1] + pz * b[2]]
  }
}

/** A hand, palm towards the leg, thumb to the front, a little bent as at rest. */
export const hand = (f: Frame, s: number) => {
  const j = joints(f, s)
  const h = f.hand
  const at = (a: number, x: number, o: number): V3 =>
    add(add(add(j.wrist, j.along, a * h), j.back, o * h), [x * h, 0, 0])
  const c = new Clay()
  c.add(bone(at(-0.05, 0, 0), at(0.02, 0, 0), 0.0262 * f.arm, 0.024 * h), 0)
  // The palm, wide at the knuckles.
  for (const [x, o] of [
    [0.022, 0],
    [0.004, 0.003],
    [-0.018, 0.001],
  ] as const) {
    c.add(bone(at(0.016, x * 0.75, o), at(0.074, x * 1.12, o), 0.0165 * h, 0.0148 * h), 0.02)
  }
  c.add(egg(at(0.034, 0.024, -0.008), [0.02 * h, 0.02 * h, 0.024 * h]), 0.02)
  const fingers = [
    [0.0282, 0.061, 0.0112],
    [0.0096, 0.069, 0.0116],
    [-0.0092, 0.064, 0.0112],
    [-0.0272, 0.05, 0.0102],
  ] as const
  fingers.forEach(([x, l, r], i) => {
    const [a0, o0] = [0.078 - abs(i - 1.2) * 0.003, 0.002]
    const b1 = 0.2 + i * 0.05
    const b2 = b1 + 0.34
    const p1: [number, number] = [a0 + cos(b1) * l * 0.5, o0 - sin(b1) * l * 0.5]
    const p2: [number, number] = [p1[0] + cos(b2) * l * 0.5, p1[1] - sin(b2) * l * 0.5]
    c.add(bone(at(a0, x, o0), at(p1[0], x * 1.02, p1[1]), r * h, r * h * 0.97), i !== 0 ? 0.007 : 0.012)
    c.add(bone(at(p1[0], x * 1.02, p1[1]), at(p2[0], x * 0.98, p2[1]), r * h * 0.97, r * h * 0.92), 0.006)
  })
  c.add(bone(at(0.026, 0.03, -0.01), at(0.058, 0.05, -0.02), 0.0155 * h, 0.0132 * h), 0.016)
  c.add(bone(at(0.058, 0.05, -0.02), at(0.086, 0.05, -0.027), 0.013 * h, 0.0112 * h), 0.006)
  return c
}

export const leg = (f: Frame, s: number) => {
  const j = joints(f, s)
  const q = f.leg
  const kneel = 0.0525 * q
  return new Clay()
    .add(bone(add(j.hip, j.down, 0.02), j.knee, 0.086 * q, kneel))
    .add(egg(add(between(j.hip, j.knee, 0.34), [0.012, 0, 0]), [0.082 * q, 0.082 * q, 0.13 * q]), 0.05)
    .add(bone(j.knee, j.ankle, 0.049 * q, 0.0325 * q), 0.03)
    .add(egg(add(between(j.knee, j.ankle, 0.3), [-0.015, 0, 0]), [0.046 * q, 0.048 * q, 0.1 * q]), 0.04)
}
/** Toes a little out. The middle of the sole under the ankle, and which way it points. */
export const footing = (f: Frame, s: number) => {
  const j = joints(f, s)
  const a = s * 0.13
  return {
    x: j.ankle[0],
    y: j.ankle[1],
    a,
    at: (l: number, w: number, z: number): V3 => [
      j.ankle[0] + (cos(a) * l - sin(a) * w) * f.foot,
      j.ankle[1] + (sin(a) * l + cos(a) * w) * f.foot,
      z * f.foot,
    ],
  }
}

/** Somebody without a shoe is rare. */
export const foot = (f: Frame, s: number) => {
  const { at } = footing(f, s)
  const j = joints(f, s)
  return new Clay()
    .add(bone(add(j.ankle, [0, 0, 0.08]), j.ankle, 0.034 * f.leg, 0.031 * f.leg))
    .add(ball(at(-0.03, 0, 0.036), 0.036 * f.foot), 0.03)
    .add(bone(at(0, 0, 0.055), at(0.1, 0, 0.026), 0.033 * f.foot, 0.026 * f.foot), 0.03)
    .add(egg(at(0.1, s * 0.004, 0.02), [0.05 * f.foot, 0.042 * f.foot, 0.022 * f.foot]), 0.03)
    .add(ball(at(0.148, s * -0.014, 0.017), 0.0165 * f.foot), 0.014)
    .add(ball(at(0.14, s * 0.014, 0.014), 0.014 * f.foot), 0.012)
    .keep(half([0, 0, 0.002], [0, 0, -1]), 0.008)
}

/** Goes in from the front at a height: where the surface is. */
export const front = (d: Field, y: number, z: number, from = 0.4, way = -1) => {
  let x = from
  for (let i = 0; i < 60; i++) {
    const e = d(x, y, z)
    if (e < 0.0004) {
      break
    }
    x += way * e * 0.9
  }
  return x
}
