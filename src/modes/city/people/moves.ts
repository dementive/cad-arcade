import { mix, step, type V3 } from './clay.ts'
import { type Build, type Rig, S, type Stance } from './rig.ts'

/* How people stand, walk, sit and carry on. Everything is a function of time or of the way gone, so a pose never runs away. */

export type Pose =
  | 'stand'
  | 'sit'
  | 'talk'
  | 'lean'
  | 'cheer'
  | 'wave'
  | 'type'
  | 'sleep'
  | 'box'
  | 'hit'
  | 'ko'
  | 'ride'
  | 'sweep'
  | 'lift'
  | 'throw'
  | 'drink'
  | 'fall'
  | 'swim'
  | 'arms'
  | 'think'
  | 'serve'
  | 'point'
  | 'hips'
  | 'skate'
  | 'phone'
  | 'drive'
  | 'row'
  | 'brolly'
  | 'push'
  | 'rack'
  | 'snow'
  | 'cycle'
/** What makes one walk unlike another: all 0 to 1. */
export interface Way {
  old: number
  kid: number
  she: number
  /** How much of a hurry, or of a good day. */ lively: number
  /** For chance. */ id: number
}
const WAY: Way = { old: 0, kid: 0, she: 0, lively: 0.5, id: 0.37 }
const { sin, cos, abs, max, min, PI, sqrt } = Math
const TAU = PI * 2
/** Goes up and down slowly without ever repeating soon: -1 to 1. */
const drift = (t: number, a: number) => sin(t * 0.61 + a * 9.1) * 0.6 + sin(t * 0.37 + a * 23.7) * 0.4
/** Stays, changes over, stays: where the weight is. */
const shift = (t: number, a: number) => {
  const v = sin(t * (0.42 + a * 0.12) + a * 40) + 0.35 * sin(t * 0.97 + a * 17)
  return max(-1, min(1, v * 2.4))
}
const add = (s: Stance, i: number, ...v: Array<number>) =>
  v.forEach((q, k) => {
    s[i + k]! += q
  })

/** How far one goes in two steps, at a speed, both in meters. */
export const strideOf = (rig: Rig, v: number, w: Way = WAY) => {
  const l = rig.f.hip / 0.86
  const u = v / sqrt(l)
  return 2 * l * (1 - 0.22 * w.old) * (u < 2 ? 0.27 + 0.235 * u : 0.74 + 0.26 * (u - 2))
}
/** Walking or running: `at` is how far through two steps, 0 to 1, the left heel coming down at 0. */
export const gait = (rig: Rig, s: Stance, at: number, v: number, w: Way = WAY) => {
  const { f } = rig
  const k = f.hip / 0.86
  const run = step(2.0, 2.9, v / sqrt(k))
  const duty = mix(0.625, 0.36, run)
  const long = strideOf(rig, v, w)
  const a = (long * duty) / 2
  const go = min(1, v / 1.1)
  const swing = TAU * at
  let room = 10
  for (const i of [0, 1]) {
    const p = (at + i * 0.5) % 1
    let x: number
    let heel: number
    let z = 0
    let toe = 0
    const m = f.foot
    if (p < duty) {
      const u = p / duty
      x = a - 2 * a * u
      const down = -mix(0.34, 0.1, run) * go * (1 - step(0, 0.17, u))
      const up = mix(0.72, 0.95, run) * go * step(0.55, 1, u) ** 1.4
      heel = down + up
      if (down < 0) {
        x += 0.055 * m * (1 - cos(down))
        z = 0.055 * m * sin(-down)
      }
      if (up > 0) {
        toe = up
        x += 0.09 * m * (1 - cos(up))
        z = 0.09 * m * sin(up)
      }
    } else {
      const u = (p - duty) / (1 - duty)
      const g = -long * (1 - duty)
      const [u2, u3] = [u * u, u * u * u]
      const x0 = -a + 0.09 * m * (1 - cos(mix(0.72, 0.95, run) * go))
      x = (2 * u3 - 3 * u2 + 1) * x0 + (u3 - 2 * u2 + u) * g * 0.7 + (3 * u2 - 2 * u3) * a + (u3 - u2) * g * 0.7
      const off = mix(0.72, 0.95, run) * go
      heel = mix(off + run * 0.55 * sin(min(1, u * 1.7) * PI), -mix(0.34, 0.1, run) * go, step(0.08, 0.92, u))
      toe = off * (1 - step(0, 0.3, u))
      z =
        0.09 * m * sin(off) * (1 - step(0, 0.55, u)) +
        mix(0.036, 0.27, run) * k * go * sin(PI * u ** mix(1, 0.8, run)) +
        0.055 * m * sin(0.34 * go) * step(0.6, 1, u) * (1 - run)
    }
    rig.plant(
      s,
      i,
      x,
      mix(f.hipY * 0.72, f.hipY * 0.36, max(run * 0.7, w.she * 0.7)),
      z,
      heel,
      0.1 + w.old * 0.12 - w.she * 0.05,
      toe,
    )
    s[S.knee + i] = 0.02
    // How high the seat may be for this foot to stay where it is.
    const lx = x + sin(heel) * f.ankle
    const lz = z + cos(heel) * f.ankle
    const l = f.hip - f.ankle - 0.004
    room = min(room, lz + sqrt(max(0.05, l * l - lx * lx * 0.93)) - f.hip)
  }
  const mid = cos(2 * (swing - PI * duty))
  s[S.pz] =
    min(-0.012 * k + (mix(0.014, -0.034, run) * mid - run * 0.012) * k * go * (1 + w.kid * 0.5), room) - w.old * 0.02
  s[S.py] = 0.02 * k * sin(swing) * (1 - run * 0.6)
  const sway = 1 + w.she * 0.55 + w.lively * 0.25 - w.old * 0.3
  const turn = -0.1 * go * (1 + run * 0.5) * cos(swing)
  s[S.pelvis] = turn
  s[S.pelvis + 1] = 0.03 + run * 0.08
  s[S.pelvis + 2] = -0.045 * sway * sin(swing) * go
  s[S.spine + 1] = 0.015 + run * 0.07 + w.old * 0.13
  s[S.spine + 2] = 0.025 * sway * sin(swing)
  s[S.chest] = -turn * 1.95
  s[S.chest + 1] = -0.015 + run * 0.05 + w.old * 0.12
  s[S.chest + 2] = 0.026 * sway * sin(swing)
  s[S.neck] = turn * 0.5
  s[S.neck + 1] = w.old * 0.02 - run * 0.06
  s[S.head] = turn * 0.45
  s[S.head + 1] = -0.02 - run * 0.07 - w.old * 0.2 + 0.018 * sin(2 * swing - 0.8) * go
  const big = mix(0.36, 0.72, run) * (0.7 + w.lively * 0.5 + w.kid * 0.25) * (1 - w.old * 0.45) * go
  for (const i of [0, 1]) {
    const q = i !== 0 ? -1 : 1
    // Arms go against the legs and come a little late; the forearm later still.
    const c = -q * cos(swing - 0.28)
    const late = -q * cos(swing - 0.75)
    rig.arm(
      s,
      i,
      0.03 + big * c * (c > 0 ? 0.9 : 1),
      0.1 + w.she * 0.02 + run * 0.1,
      0.12 + run * 0.35 + max(0, c) * 0.2,
      0.16 + w.old * 0.2 + run * 1.35 + go * mix(0.2, 0.3, run) * (0.5 + 0.5 * late) * (1 - w.old * 0.5),
    )
    s[S.curl + i] = mix(0.32, 0.95, run)
    s[S.thumb + i] = 0.3 + run * 0.4
    s[S.bend + i] = -0.05 - 0.12 * late * go
    s[S.up + i] = run * 0.06 + 0.015 * c
    s[S.fwd + i] = 0.05 * c * go
  }
  s[S.smile] = 0.5 + w.lively * 0.4
  s[S.brow] = 0.1
  s[S.swing] = -0.08 - run * 0.35 + (0.05 + run * 0.14) * sin(2 * swing - 1.4)
  s[S.sway] = 0.08 * sin(swing - 0.6)
}

/** Standing about: breath, weight on one leg and then on the other. */
const idle = (rig: Rig, s: Stance, t: number, w: Way) => {
  const { f } = rig
  const k = f.hip / 0.86
  const breath = sin(t * (1.55 + w.kid * 0.5) + w.id * 6)
  const on = shift(t, w.id) * (1 - w.old * 0.4)
  const wide = f.hipY * (w.she !== 0 ? 1.0 : 1.22)
  // The leg without the weight comes forward a little and bends.
  const l = max(0, -on)
  const r = max(0, on)
  rig.plant(s, 0, 0.012 + 0.055 * l * k, wide + 0.012 * l, 0, 0, 0.16 + 0.12 * l)
  rig.plant(s, 1, -0.004 + 0.055 * r * k, wide + 0.012 * r, 0, 0, 0.16 + 0.12 * r)
  s[S.py] = 0.032 * on * k
  s[S.pz] = -0.011 * k - 0.01 * abs(on) * k - w.old * 0.02
  s[S.pelvis] = 0.05 * on
  s[S.pelvis + 2] = 0.055 * on * (1 + w.she * 0.5)
  s[S.spine + 2] = -0.05 * on * (1 + w.she * 0.5)
  s[S.chest + 2] = -0.03 * on
  s[S.spine + 1] = -0.01 + w.old * 0.12
  s[S.chest + 1] = 0.012 * breath + w.old * 0.13 - 0.02
  s[S.chest] = -0.04 * on
  s[S.neck + 1] = 0.02 - w.old * 0.03
  s[S.head + 1] = -0.02 - w.old * 0.2 - 0.008 * breath + 0.03 * drift(t, w.id + 0.3)
  s[S.head] = 0.1 * drift(t * 0.8, w.id)
  s[S.head + 2] = 0.03 * on + 0.03 * drift(t, w.id + 0.7)
  for (const i of [0, 1]) {
    const q = i !== 0 ? -on : on
    rig.arm(
      s,
      i,
      0.05 + 0.025 * breath + 0.03 * q,
      0.105 + 0.03 * max(0, q) + w.kid * 0.04,
      0.22,
      0.2 + 0.07 * max(0, -q) + w.old * 0.15,
    )
    s[S.up + i] = 0.012 * breath
    s[S.curl + i] = 0.34 + 0.06 * drift(t, i + w.id)
    s[S.thumb + i] = 0.3
    s[S.bend + i] = 0.04
    s[S.knee + i] = 0.06 + 0.1 * max(0, -q)
  }
  s[S.smile] = 0.7 + 0.3 * w.lively
  s[S.brow] = 0.12 + 0.08 * drift(t * 1.3, w.id)
  s[S.look] = 0.22 * drift(t * 1.7, w.id + 0.5) * step(0.3, 0.6, abs(drift(t * 0.9, w.id)))
  s[S.swing] = 0.02 * breath
  s[S.sway] = 0.03 * on
}

export interface Told {
  t: number
  way: Way
  build: Build
  /** How long this pose has been on. */ since: number
  /** Talking now. */ says: boolean
  /** How far wheels have gone, in meters. */ rolled: number
}
/** What a pose looks like at a time. */
export const pose = (rig: Rig, s: Stance, what: Pose, o: Told) => {
  const { f } = rig
  const { t, way: w, build: b } = o
  // Everything was measured on a grown man: smaller people, smaller spots.
  const K = f.chest / 1.19
  const at = (x: number, y: number, z: number): V3 => [x * K, y * K, z * K]
  const hands = (l: V3, r: V3, pl: V3 = [-0.4, 1, -0.75], pr: V3 = [pl[0], -pl[1], pl[2]]) => {
    rig.reach(s, 0, l, pl, b)
    rig.reach(s, 1, r, pr, b)
  }
  const grip = (c: number, th = c) => {
    s[S.curl] = s[S.curl + 1] = c
    s[S.thumb] = s[S.thumb + 1] = th
  }
  const seat = (z: number, x = 0) => {
    s[S.pz] = z * 1 - f.hip
    s[S.px] = x
    s[S.py] = 0
    s[S.pelvis] = s[S.pelvis + 2] = s[S.spine + 2] = s[S.chest + 2] = s[S.chest] = 0
  }
  idle(rig, s, t, w)
  const breath = sin(t * 1.6 + w.id * 6)
  switch (what) {
    case 'stand':
      break
    case 'hips': {
      s[S.chest + 1]! -= 0.05
      hands(at(0.02 + s[S.px]!, 0.17 * b.wide, 0.98), at(0.02, -0.17 * b.wide, 0.98), [-0.5, 1, 0.1])
      s[S.bend] = s[S.bend + 1] = -0.5
      s[S.twist] = s[S.twist + 1] = -0.9
      grip(0.35, 0.1)
      s[S.smile] = 0.7
      break
    }
    case 'sit':
    case 'drive': {
      seat(0.47 * K, -0.02)
      s[S.pelvis + 1] = -0.1
      s[S.spine + 1] = 0.07 + w.old * 0.1
      s[S.chest + 1] = 0.04 + 0.012 * breath
      s[S.head] = 0.16 * drift(t * 0.7, w.id)
      const [a, c] = [0.02 * drift(t, w.id), 0.02 * drift(t, w.id + 0.4)]
      rig.plant(s, 0, 0.4 * K + a, 0.1 * K, 0, 0, 0.12)
      rig.plant(s, 1, 0.42 * K + c, 0.1 * K, 0, 0, 0.12)
      s[S.knee] = s[S.knee + 1] = w.she !== 0 ? 0 : 0.12
      if (what === 'drive') {
        hands(at(0.4, 0.16, 0.86), at(0.4, -0.16, 0.86), [-0.2, 1, -1.4])
      } else {
        hands(at(0.3, 0.115, 0.605), at(0.27, -0.125, 0.605), [-0.8, 1, -0.2])
      }
      s[S.twist] = s[S.twist + 1] = 1.1
      grip(what === 'drive' ? 1.1 : 0.3)
      break
    }
    case 'type': {
      seat(0.47 * K, -0.02)
      s[S.pelvis + 1] = -0.02
      s[S.spine + 1] = 0.1
      s[S.chest + 1] = 0.1
      s[S.head + 1] = 0.02
      s[S.head] = 0.05 * drift(t, w.id)
      rig.plant(s, 0, 0.32 * K, 0.1 * K, 0)
      rig.plant(s, 1, 0.24 * K, 0.11 * K, 0.03, 0.5, 0.1, 0.5)
      const tap = (q: number) => max(0, sin(t * 17 + q) * sin(t * 5.3 + q * 2)) * 0.012
      hands(
        at(0.45, 0.11 + 0.02 * sin(t * 3.1), 0.775 + tap(0)),
        at(0.45, -0.11 + 0.02 * sin(t * 2.7), 0.775 + tap(2)),
        [-0.5, 1, -0.9],
      )
      s[S.twist] = s[S.twist + 1] = 1.35
      s[S.bend] = s[S.bend + 1] = -0.12
      s[S.curl] = 0.45 + 0.2 * sin(t * 19)
      s[S.curl + 1] = 0.45 + 0.2 * sin(t * 23)
      s[S.gaze] = -0.12
      s[S.smile] = 0.1
      break
    }
    case 'talk': {
      // One hand says it, now and then both.
      const q = 0.5 + 0.5 * sin(t * 0.9 + w.id * 5)
      const [u, v] = [sin(t * 2.9), sin(t * 4.1 + 1)]
      hands(
        at(0.24 + 0.04 * q * v, 0.17 + 0.05 * q, 0.98 + 0.1 * q * (0.5 + 0.5 * u)),
        at(0.3 + 0.05 * u, -0.2 - 0.06 * v, 1.12 + 0.07 * v),
        [-0.35, 0.9, -1.1],
      )
      s[S.twist] = -0.35 * q
      s[S.twist + 1] = -0.5 - 0.35 * u
      s[S.bend + 1] = -0.25 + 0.3 * v
      s[S.curl] = 0.35
      s[S.curl + 1] = 0.22 + 0.15 * u
      s[S.thumb] = s[S.thumb + 1] = 0
      add(s, S.head, 0.05 * u, 0.035 * sin(t * 2.3), 0.045 * sin(t * 1.4))
      s[S.chest]! += 0.06 * sin(t * 1.5)
      s[S.brow] = 0.35 * max(0, sin(t * 1.9))
      s[S.smile] = 0.45
      break
    }
    case 'lean': {
      s[S.pelvis + 1] = 0.16
      s[S.spine + 1] = 0.12
      s[S.chest + 1] = 0.08
      s[S.px] = -0.03
      s[S.head + 1] = -0.24
      s[S.up] = s[S.up + 1] = 0.12
      rig.plant(s, 0, -0.06, f.hipY * 1.2, 0)
      rig.plant(s, 1, -0.24 * K, f.hipY * 1.05, 0.042, 0.55, 0.1, 0.55)
      s[S.pz] = -0.035
      hands(at(0.5, 0.2, 0.965), at(0.5, -0.2, 0.965), [-0.6, 0.9, 0.1])
      s[S.twist] = s[S.twist + 1] = 1.3
      s[S.bend] = s[S.bend + 1] = -0.85
      grip(0.15, 0)
      break
    }
    case 'skate': {
      const q = drift(t * 2.2, w.id)
      s[S.pz] = -0.13 * K + 0.012 * sin(t * 3)
      s[S.pelvis] = 0.35
      s[S.pelvis + 1] = 0.22
      s[S.spine + 1] = 0.12
      s[S.chest] = 0.25
      s[S.chest + 1] = 0.06
      s[S.neck] = 0.35
      s[S.head] = 0.4
      s[S.head + 1] = -0.2
      s[S.pelvis + 2] = 0
      s[S.py] = 0
      s[S.spine + 2] = 0.06 * q
      s[S.chest + 2] = 0
      rig.plant(s, 0, 0, 0.2 * K, 0, 0, 0.35)
      rig.plant(s, 1, 0, 0.18 * K, 0, 0, 0.1)
      s[S.knee] = s[S.knee + 1] = 0.25
      rig.arm(s, 0, 0.5 + 0.08 * q, 0.75, 0.2, 0.5)
      rig.arm(s, 1, -0.15, 0.7 - 0.1 * q, 0.1, 0.6)
      grip(0.3, 0.1)
      s[S.smile] = 0.7
      break
    }
    case 'cheer': {
      const q = abs(sin(t * 6.2))
      const u = sin(t * 12.4)
      s[S.pz] = 0.1 * q * K - 0.035
      s[S.py] = 0
      s[S.pelvis + 2] = 0
      s[S.spine + 2] = 0
      s[S.spine + 1] = -0.08
      s[S.chest + 1] = -0.12
      s[S.head + 1] = -0.16
      const z = max(0, 0.1 * q * K - 0.02)
      rig.plant(s, 0, 0, f.hipY * 1.4, z, 0.5 * step(0, 0.05, z))
      rig.plant(s, 1, 0, f.hipY * 1.4, z, 0.5 * step(0, 0.05, z))
      rig.arm(s, 0, 2.75 + 0.1 * u, 0.42, 0.1, 0.4 - 0.15 * u)
      rig.arm(s, 1, 2.8 - 0.1 * u, 0.42, 0.1, 0.4 + 0.15 * u)
      s[S.up] = s[S.up + 1] = 0.3
      grip(1.1, 0.9)
      s[S.smile] = 1
      s[S.open] = 0.75
      s[S.brow] = 0.9
      break
    }
    case 'wave': {
      const u = sin(t * 8.5)
      rig.arm(s, 1, 2.25, 0.62 + 0.06 * u, 0.25, 0.95 + 0.28 * u)
      s[S.twist + 1] = -1.15
      s[S.side + 1] = 0.2 * u
      s[S.curl + 1] = 0.02
      s[S.thumb + 1] = -0.3
      s[S.up + 1] = 0.16
      s[S.chest + 2]! -= 0.03
      s[S.head + 2] = -0.08
      s[S.smile] = 0.95
      s[S.open] = 0.18
      s[S.brow] = 0.6
      break
    }
    case 'sleep': {
      s[S.root] = -PI / 2
      s[S.rootX] = 0.86
      s[S.rootZ] = 0.15
      for (const i of [S.py, S.pelvis, S.pelvis + 2, S.spine + 2, S.chest, S.chest + 2]) {
        s[i] = 0
      }
      s[S.pz] = -0.012
      s[S.chest + 1] = 0.025 * sin(t * 1.1)
      s[S.head] = 0.5
      s[S.head + 1] = 0.12
      rig.plant(s, 0, 0, 0.09, 0, 0.35, 0.35)
      rig.plant(s, 1, 0.12, 0.13, 0.08, 0.3, 0.5)
      s[S.knee + 1] = 0.6
      // One hand on the belly, the other beside: said as if standing up.
      const flat = (x: number, y: number, z: number): V3 => [0.86 - z, y, 0.15 + x]
      hands(flat(0.17, -0.02, f.waist + 0.07), flat(0.02, -0.3, f.hip + 0.03), [0.2, 1, -0.4])
      grip(0.3)
      s[S.lid] = 1
      s[S.smile] = 0.2
      s[S.brow] = 0.2
      break
    }
    case 'box':
    case 'hit':
    case 'throw': {
      const u = sin(t * 5)
      const h = what === 'hit' ? 1 : 0
      const c = what === 'throw' ? 1 : 0
      s[S.pz] = -0.075 * K + 0.014 * u
      s[S.py] = 0.012 * sin(t * 2.5)
      s[S.px] = 0.1 * h - 0.05 * c
      s[S.pelvis] = -0.45 + 0.75 * h - 0.25 * c
      s[S.pelvis + 1] = 0.06
      s[S.pelvis + 2] = 0
      s[S.spine] = 0.18 * h
      s[S.spine + 1] = 0.12 + 0.05 * h
      s[S.spine + 2] = 0.03 * u
      s[S.chest] = -0.1 + 0.4 * h - 0.2 * c
      s[S.chest + 1] = 0.1
      s[S.neck] = 0.25 - 0.45 * h + 0.2 * c
      s[S.head] = 0.28 - 0.5 * h + 0.2 * c
      s[S.head + 1] = 0.06
      s[S.head + 2] = 0
      rig.plant(s, 0, 0.2 * K, 0.13 * K, 0, 0, 0.02)
      rig.plant(s, 1, -0.17 * K, 0.16 * K, 0.03, 0.4, 0.5, 0.4)
      s[S.knee] = 0.05
      s[S.knee + 1] = 0.1
      s[S.up] = s[S.up + 1] = 0.14
      if (h !== 0) {
        hands(at(0.24, 0.1, 1.38), at(0.72, 0.04, 1.4), [0.2, 0.6, -1], [-0.3, -1, 0.1])
      } else {
        hands(
          at(0.36, 0.09 + 0.012 * u, 1.37 + 0.02 * u),
          c !== 0 ? at(0.02, -0.26, 1.33) : at(0.21, -0.08, 1.33 - 0.02 * u),
          [0.1, 0.7, -1],
          c !== 0 ? [-1, -0.8, 0.1] : [0, -0.7, -1],
        )
      }
      grip(1.35, 1)
      s[S.twist] = 0.5
      s[S.twist + 1] = h !== 0 ? 1.4 : 0.5
      s[S.smile] = -0.25
      s[S.frown] = 0.9
      s[S.brow] = -0.3
      s[S.open] = h !== 0 ? 0.35 : 0
      break
    }
    case 'ko': {
      s[S.root] = -1.5
      s[S.rootX] = 0.5
      s[S.rootZ] = 0.15
      for (const i of [S.py, S.pelvis, S.pelvis + 2, S.spine + 2, S.chest, S.chest + 2]) {
        s[i] = 0
      }
      rig.plant(s, 0, 0, 0.2, 0.02, 0.3, 0.6)
      rig.plant(s, 1, 0.16, 0.16, 0.2, 0, 0.4)
      s[S.knee + 1] = 0.3
      rig.arm(s, 0, 2.2, 0.95, 0, 0.5)
      rig.arm(s, 1, 0.5, 1.25, -0.4, 0.6)
      grip(0.4)
      s[S.head] = 0.35
      s[S.lid] = 1
      s[S.open] = 0.5
      s[S.smile] = -0.2
      s[S.chest + 1] = 0.02 * sin(t * 2)
      break
    }
    case 'ride':
    case 'snow': {
      const snow = what === 'snow'
      seat(snow ? 0.8 : 0.985, snow ? 0 : -0.02)
      s[S.pelvis + 1] = 0.3
      s[S.spine + 1] = 0.16
      s[S.chest + 1] = 0.12
      s[S.neck + 1] = -0.1
      s[S.head + 1] = -0.32
      const a = o.rolled * 1.5
      for (const i of [0, 1]) {
        if (snow) {
          rig.plant(s, i, 0.3, 0.27, 0.12, 0, 0.1)
        } else {
          const q = a + i * PI
          rig.plant(
            s,
            i,
            0.18 + 0.02 + 0.155 * cos(q),
            0.095,
            0.29 - 0.155 * sin(q) - 0.02,
            0.22 + 0.2 * sin(q + 0.6),
            0.02,
          )
        }
      }
      if (!snow) {
        s[S.pelvis + 2] = 0.04 * sin(a)
        s[S.py] = 0.008 * sin(a)
      }
      const [x, y, z] = snow ? [0.66, 0.31, 0.94] : [0.55, 0.225, 1.02]
      hands([x, y, z], [x, -y, z], [-0.3, 1, -0.5])
      s[S.twist] = s[S.twist + 1] = 1.35
      s[S.bend] = s[S.bend + 1] = -0.25
      grip(1.2, 0.8)
      s[S.smile] = 0.6
      break
    }
    // The bicycles of the city are small, and x = 0 is their middle.
    case 'cycle': {
      seat(0.87, -0.2)
      s[S.pelvis + 1] = 0.3
      s[S.spine + 1] = 0.17
      s[S.chest + 1] = 0.12
      s[S.neck + 1] = -0.1
      s[S.head + 1] = -0.32
      for (const i of [0, 1]) {
        const q = o.rolled + i * PI
        rig.plant(s, i, -0.06 + 0.14 * cos(q), 0.09, 0.22 - 0.14 * sin(q), 0.2 + 0.2 * sin(q + 0.6), 0.02)
      }
      s[S.pelvis + 2] = 0.04 * sin(o.rolled)
      hands([0.36, 0.25, 0.92], [0.36, -0.25, 0.92], [-0.3, 1, -0.5])
      s[S.twist] = s[S.twist + 1] = 1.35
      s[S.bend] = s[S.bend + 1] = -0.25
      grip(1.2, 0.8)
      s[S.smile] = 0.6
      break
    }
    case 'sweep': {
      const u = sin(t * 3.4)
      const q = cos(t * 3.4)
      s[S.pelvis] = 0.12 * u
      s[S.pelvis + 1] = 0.1
      s[S.spine + 1] = 0.16
      s[S.chest] = 0.24 * u
      s[S.chest + 1] = 0.12
      s[S.head] = -0.2 * u
      s[S.head + 1] = 0.3
      s[S.pz] = -0.03
      s[S.py] = 0.03 * u
      rig.plant(s, 0, 0.12, f.hipY * 1.3, 0, 0, 0.1)
      rig.plant(s, 1, -0.12, f.hipY * 1.3, 0, 0, 0.35)
      hands(at(0.36, 0.06 + 0.12 * u, 0.86 + 0.02 * q), at(0.27, -0.02 - 0.03 * u, 1.18), [-0.3, 1, -0.8])
      s[S.twist] = 0.7
      s[S.twist + 1] = 0.9
      grip(1.15, 0.8)
      s[S.gaze] = -0.3
      break
    }
    case 'lift':
    case 'rack': {
      const up = what === 'lift'
      s[S.py] = 0
      s[S.pelvis + 2] = 0
      s[S.spine + 2] = 0
      s[S.chest + 2] = 0
      s[S.pelvis] = 0
      s[S.chest] = 0
      s[S.pz] = up ? -0.01 : -0.05
      s[S.spine + 1] = -0.05
      s[S.chest + 1] = -0.07
      rig.plant(s, 0, 0, 0.17 * K, 0, 0, 0.25)
      rig.plant(s, 1, 0, 0.17 * K, 0, 0, 0.25)
      s[S.up] = s[S.up + 1] = up ? 0.42 : 0.1
      if (up) {
        hands([0.1, 0.34, 1.955], [0.1, -0.34, 1.955], [0.1, 1, -0.4])
      } else {
        hands([0.2, 0.3, 1.37], [0.2, -0.3, 1.37], [0.5, 0.5, -1])
      }
      s[S.twist] = s[S.twist + 1] = up ? 1.5 : 1.7
      s[S.bend] = s[S.bend + 1] = up ? -0.3 : -0.9
      grip(1.2, 0.9)
      s[S.frown] = 0.8
      s[S.smile] = up ? 0.3 : -0.3
      s[S.open] = up ? 0.3 : 0.05
      s[S.head + 1] = up ? -0.1 : 0
      break
    }
    case 'drink': {
      const u = step(0.05, 0.75, sin(t * 0.85 + w.id * 3))
      hands(
        at(0.06, 0.24, 0.86),
        [mix(0.3 * K, 0.215 * K, u), mix(-0.13, -0.035, u) * K, mix(1.04 * K, f.chin + 0.015, u)],
        [-0.5, 1, -0.6],
        [-0.1, -1, -0.7],
      )
      s[S.twist + 1] = 0.15
      s[S.bend + 1] = 0.1 - 0.2 * u
      s[S.curl + 1] = 0.95
      s[S.thumb + 1] = 0.7
      s[S.head + 1] = -0.02 - 0.2 * u
      s[S.head] = 0.15 * (1 - u) * drift(t, w.id)
      s[S.lid] = 0.4 * u
      break
    }
    case 'fall': {
      const [u, v] = [sin(t * 13), cos(t * 11)]
      s[S.pz] = 0
      s[S.pelvis + 1] = 0.25
      s[S.chest + 1] = -0.2
      s[S.head + 1] = 0.1
      rig.plant(s, 0, 0.12 + 0.2 * u, 0.15, 0.16 + 0.06 * v, 0.4)
      rig.plant(s, 1, 0.05 - 0.22 * u, 0.15, 0.2 - 0.06 * v, 0.6)
      rig.arm(s, 0, 1.9 + 0.5 * u, 1.0, 0, 0.5)
      rig.arm(s, 1, 1.9 - 0.5 * u, 1.0, 0, 0.5)
      grip(0, -0.3)
      s[S.open] = 1
      s[S.brow] = 1
      s[S.smile] = -0.4
      s[S.swing] = 0.8
      break
    }
    case 'swim': {
      const a = t * 4.2
      s[S.root] = 1.18
      for (const i of [S.py, S.pelvis + 2, S.spine + 2, S.chest + 2]) {
        s[i] = 0
      }
      s[S.pelvis] = 0
      s[S.chest] = 0.35 * sin(a)
      s[S.spine + 1] = -0.08
      s[S.chest + 1] = -0.12
      s[S.neck + 1] = -0.4
      s[S.head + 1] = -0.55
      s[S.head] = -0.2 * sin(a)
      for (const i of [0, 1]) {
        const q = a + i * PI
        const kick = sin(t * 12.6 + i * PI)
        rig.plant(s, i, 0.1 * kick - 0.02, 0.075, 0.03, 1.05)
        rig.arm(s, i, 1.6 + 1.45 * cos(q), 0.25 + 0.3 * max(0, sin(q)), 0.2, 0.35 + 0.75 * max(0, sin(q)))
      }
      grip(0.05, 0.5)
      s[S.open] = 0.25
      s[S.brow] = 0.3
      break
    }
    case 'arms': {
      const q = 0.015 * breath
      s[S.chest + 1]! -= 0.05
      s[S.up] = s[S.up + 1] = 0.05
      hands(at(0.19 + q, -0.1, 1.115 + q), at(0.215 + q, 0.105, 1.14 + q), [0.25, 1, -0.62])
      s[S.twist] = 0.75
      s[S.twist + 1] = 0.35
      s[S.bend] = 0.25
      s[S.bend + 1] = 0.2
      grip(0.35, 0.1)
      s[S.smile] = 0.35
      s[S.head + 2]! += 0.04
      break
    }
    case 'think': {
      s[S.head + 1] = 0.05
      s[S.head + 2] = 0.09
      s[S.head] = 0.08 * drift(t, w.id)
      hands(at(0.2, -0.09, 1.1), [0.155 * K, -0.028 * K, f.chin - 0.075 * K], [0.1, 1, -0.5], [0.35, -0.5, -1])
      s[S.twist] = 0.9
      s[S.bend] = 0.2
      s[S.twist + 1] = 0.55
      s[S.bend + 1] = 0.35
      s[S.curl] = 0.5
      s[S.curl + 1] = 1.05
      s[S.thumb + 1] = -0.3
      s[S.gaze] = 0.35
      s[S.look] = -0.3
      s[S.smile] = 0.05
      s[S.brow] = 0.5
      s[S.frown] = 0.2
      break
    }
    case 'serve': {
      const [u, v] = [sin(t * 2.3), sin(t * 2.3 + 1.7)]
      s[S.spine + 1] = 0.08
      s[S.chest + 1] = 0.06
      s[S.chest] = 0.16 * sin(t * 0.8)
      s[S.head + 1] = 0.2
      s[S.head] = 0.1 * sin(t * 0.8)
      hands(
        at(0.38 + 0.05 * u, 0.15 - 0.03 * v, 1.0 + 0.02 * v),
        at(0.38 + 0.05 * v, -0.13 + 0.05 * u, 1.0 + 0.03 * u),
        [-0.4, 1, -0.8],
      )
      s[S.twist] = 0.9 + 0.2 * u
      s[S.twist + 1] = 0.9 + 0.2 * v
      grip(0.7, 0.5)
      s[S.gaze] = -0.25
      break
    }
    case 'point': {
      hands(at(0.02, 0.27, 0.8), at(0.6, -0.16, 1.32 + 0.01 * breath), [-0.5, 1, -0.6], [-0.2, -1, -0.5])
      s[S.twist + 1] = 0.9
      s[S.curl + 1] = 0.12
      s[S.thumb + 1] = 0.8
      s[S.up + 1] = 0.08
      s[S.chest]! += 0.14
      s[S.smile] = 0.55
      s[S.brow] = 0.4
      break
    }
    case 'phone': {
      hands(at(0.04, 0.26, 0.82), at(0.27, -0.06, 1.15), [-0.5, 1, -0.6], [-0.1, -1, -0.9])
      s[S.twist + 1] = -0.6
      s[S.curl + 1] = 0.75
      s[S.head + 1] = 0.26
      s[S.head] = -0.08
      s[S.gaze] = -0.35
      break
    }
    case 'brolly': {
      hands(at(0.03, 0.26, 0.82), at(0.17, -0.12, 1.12), [-0.5, 1, -0.6], [-0.4, -1, -1])
      s[S.twist + 1] = 0.2
      s[S.curl + 1] = 1.2
      s[S.thumb + 1] = 0.9
      break
    }
    // One hand on the bar and one on the saddle of a bicycle to the right.
    case 'push': {
      s[S.spine + 1]! += 0.05
      hands([0.44, -0.1, 0.9], [-0.03, -0.36, 0.83], [-0.3, 1, -0.5], [-0.9, -0.7, 0.1])
      s[S.twist] = 1.2
      s[S.twist + 1] = 0.5
      grip(1.1, 0.5)
      s[S.chest]! -= 0.12
      break
    }
    case 'row': {
      const u = sin(t * 2.2)
      seat(0.3 * K)
      s[S.pelvis + 1] = 0.1 + 0.3 * u
      s[S.spine + 1] = 0.1
      rig.plant(s, 0, 0.5 * K, 0.1, 0.02)
      rig.plant(s, 1, 0.5 * K, 0.1, 0.02)
      hands(at(0.35 + 0.18 * u, 0.2, 0.72), at(0.35 + 0.18 * u, -0.2, 0.72), [-0.4, 1, -0.5])
      grip(1.2)
      s[S.twist] = s[S.twist + 1] = 1.4
      break
    }
  }
  if (o.says) {
    s[S.open] = max(0, 0.34 + 0.3 * sin(t * 15.5) + 0.26 * sin(t * 9.3 + 1)) * (0.8 + 0.2 * sin(t * 2.1))
    s[S.smile] = mix(s[S.smile]!, 0.35 + 0.25 * sin(t * 6.1), 0.7)
    add(s, S.head + 1, 0.028 * sin(t * 6.8))
    s[S.brow]! += 0.2 * max(0, sin(t * 3.1))
  }
}
