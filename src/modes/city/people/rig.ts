import { or } from '../../../core/must'
import { armward, footing } from './body.ts'
import { step, type V3 } from './clay.ts'
import { APART, type Frame, joints, OUT } from './frame.ts'
import { EYE, headward, MOUTH } from './head.ts'

/*
 * Bones, how the skin hangs on them, and how a stance becomes one matrix for each. A stance is a list of numbers (see S), so that one can be mixed into another.
 */

export const BONES = 41
const [
  PELVIS,
  SPINE,
  CHEST,
  NECK,
  HEAD,
  JAW,
  EYES,
  LIDS,
  BROWS,
  CORNERS,
  CLAV,
  ARM,
  ELBOW,
  FORE,
  HAND,
  FINGERS,
  TIPS,
  THUMB,
  THIGH,
  KNEE,
  SHIN,
  FOOT,
  TOE,
  SWING,
] = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40]
export const BONE = { PELVIS, SPINE, CHEST, NECK, HEAD, HAND, FOOT, CLAV, ARM, FORE, LIDS }
const { sin, cos, sqrt, acos, abs, max, min } = Math

// ---------------------------------------------------------------- what hangs on what

export type Hang = 'body' | 'coat' | 'legs' | 'skirt' | 'shoe' | 'head' | 'hair' | 'skull' | 'eye' | 'lid' | 'brow'
/** The four bones a corner follows most, and by how much. */
export const binder = (f: Frame, how: Hang) => {
  const w = new Float64Array(BONES)
  const h = headward(f)
  const k = f.chest / 1.19
  const arms = [armward(f, 1), armward(f, -1)]
  const feet = [footing(f, 1), footing(f, -1)]
  const along = f.upper + f.fore
  const add = (b: number, v: number) => {
    w[b]! += v
  }
  const leg = (y: number, z: number, m: number, skirt: boolean, x: number) => {
    const wide = skirt ? 0.11 : 0.022
    const left = step(-wide, wide, y)
    for (const [i, q] of [
      [0, left],
      [1, 1 - left],
    ] as const) {
      if (q <= 0) {
        continue
      }
      const v = m * q
      const up = step(f.knee + 0.06 * k, f.knee - 0.005, z)
      const low = step(f.knee + 0.005, f.knee - 0.06 * k, z)
      if (skirt) {
        add(THIGH + i, v * (1 - 0.45 * up))
        add(SHIN + i, v * 0.45 * up)
        continue
      }
      add(THIGH + i, v * (1 - up))
      add(KNEE + i, v * (up - low))
      if (how === 'shoe') {
        const q2 = feet[i]!
        const on = step(f.ankle + 0.075 * k, f.ankle - 0.01, z)
        const l = ((x - q2.x) * cos(q2.a) + (y - q2.y) * sin(q2.a)) / f.foot
        const t = step(0.07, 0.112, l)
        add(SHIN + i, v * low * (1 - on))
        add(FOOT + i, v * low * on * (1 - t))
        add(TOE + i, v * low * on * t)
      } else {
        add(SHIN + i, v * low)
      }
    }
  }
  const body = (x: number, y: number, z: number, as: Hang = how) => {
    if (as === 'legs' || as === 'skirt' || as === 'shoe') {
      const line = f.hip + (abs(y) - f.hipY) * 0.35 - (x < 0 ? 0.02 : 0) * k
      const on =
        as === 'skirt' ? step(f.hip + 0.06 * k, f.hip - 0.16 * k, z) * 0.94 : step(line + 0.06 * k, line - 0.075 * k, z)
      const s = step(f.hip + 0.03 * k, f.waist + 0.02 * k, z)
      add(PELVIS, (1 - on) * (1 - s))
      add(SPINE, (1 - on) * s)
      if (on > 0) {
        leg(y, z, on, as === 'skirt', x)
      }
      return
    }
    const i = y > 0 ? 0 : 1
    const [a, b, d] = arms[i]!(x, y, z)
    const r = sqrt(b * b + d * d)
    const on = step(-0.05 * k, 0.075 * k, a) * (1 - step(0.09 * k, 0.13 * k, r))
    if (how === 'coat' && on <= 0 && z < f.hip + 0.06 * k) {
      body(x, y, z, 'skirt')
      return
    }
    if (on < 1) {
      const m = 1 - on
      const [t1, t2, t3, t4] = [
        step(f.hip + 0.03 * k, f.waist + 0.02 * k, z),
        step(f.waist - 0.01, f.chest - 0.005, z),
        step(f.neck - 0.012, f.neck + 0.05 * k, z) * (1 - step(0.07, 0.1, abs(y))),
        step(f.chin - 0.01, f.chin + 0.05, z),
      ]
      // Below the seat cloth goes with the legs a little.
      const g = step(f.hip - 0.01, f.hip - 0.13 * k, z) * 0.75
      add(PELVIS, m * (1 - t1) * (1 - g))
      add(SPINE, m * t1 * (1 - t2))
      if (g > 0) {
        const l = step(-0.07, 0.07, y)
        add(THIGH, m * (1 - t1) * g * l)
        add(THIGH + 1, m * (1 - t1) * g * (1 - l))
      }
      const c = m * t2 * (1 - t3)
      const v = step(0.03, 0.12 * k, abs(y)) * step(f.chest + 0.03 * k, f.shoulder, z) * 0.85
      add(CHEST, c * (1 - v))
      add(CLAV + i, c * v)
      add(NECK, m * t3 * (1 - t4))
      add(HEAD, m * t3 * t4)
    }
    if (on > 0) {
      const e = f.upper
      const [q1, q2, q3] = [
        step(e - 0.05 * k, e - 0.002, a),
        step(e + 0.002, e + 0.05 * k, a),
        step(along - 0.02, along + 0.018, a),
      ]
      add(ARM + i, on * (1 - q1))
      add(ELBOW + i, on * (q1 - q2))
      add(FORE + i, on * q2 * (1 - q3))
      if (q3 > 0) {
        const H = f.hand
        const u = (a - along) / H
        const c = b / H
        // The thumb is what is nearer to its own bones than to the first finger.
        const near = (p: [number, number], q: [number, number]) => {
          const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
          const t = max(0, min(1, ((u - p[0]) * dx + (c - p[1]) * dy) / (dx * dx + dy * dy)))
          return sqrt((u - p[0] - dx * t) ** 2 + (c - p[1] - dy * t) ** 2)
        }
        const th =
          u > 0.02
            ? step(0.0, 0.012, near([0.07, 0.024], [0.15, 0.029]) - near([0.03, 0.036], [0.09, 0.053])) *
              step(0.026, 0.05, u + (c - 0.03) * 0.7) *
              step(0.022, 0.034, c)
            : 0
        const [f1, f2] = [step(0.07, 0.09, u) * (1 - th), step(0.104, 0.122, u) * (1 - th)]
        add(THUMB + i, on * q3 * th)
        add(HAND + i, on * q3 * (1 - th - f1))
        add(FINGERS + i, on * q3 * (f1 - f2))
        add(TIPS + i, on * q3 * f2)
      }
    }
  }
  const head = (x: number, y: number, z: number) => {
    const [a, b, c] = [(x - h.o[0]) / h.s, abs(y - h.o[1]) / h.s, (z - h.o[2]) / h.s]
    const i = y > 0 ? 0 : 1
    if (how === 'skull') {
      add(HEAD, 1)
      return
    }
    if (how === 'eye') {
      add(EYES + i, 1)
      return
    }
    if (how === 'lid') {
      add(LIDS + i, 1)
      return
    }
    if (how === 'brow') {
      add(BROWS + i, 1)
      return
    }
    if (how === 'hair') {
      const t = step(0.07, -0.08, c) * 0.9
      add(HEAD, 1 - t)
      add(SWING, t)
      return
    }
    const up = step(-0.045, 0.05, c + a * 0.42)
    const low = step(-0.045, -0.1, c)
    add(CHEST, (1 - up) * low)
    add(NECK, (1 - up) * (1 - low))
    if (up <= 0) {
      return
    }
    const wide = 0.0026 + 0.03 * step(0.026, 0.058, b)
    let jaw = step(MOUTH[2] + wide * 0.6, MOUTH[2] - wide, c) * step(0.0, 0.075, a)
    if (a < 0.1) {
      jaw = max(jaw, step(MOUTH[2] + 0.001, MOUTH[2] - 0.003, c) * step(0.05, 0.075, a) * (b < 0.03 ? 1 : 0))
    }
    const near = Math.exp(-(((a - 0.1) ** 2 + (b - 0.032) ** 2 + (c - MOUTH[2]) ** 2) / 0.0005)) * 0.85
    const br = Math.exp(-(((b - 0.045) / 0.034) ** 2 + ((c - 0.176) / 0.018) ** 2)) * step(0.05, 0.09, a) * 0.6
    add(CORNERS + i, up * near)
    add(BROWS + i, up * (1 - near) * br)
    add(JAW, up * (1 - near) * (1 - br) * jaw)
    add(HEAD, up * (1 - near) * (1 - br) * (1 - jaw))
  }
  const onHead = ['head', 'hair', 'skull', 'eye', 'lid', 'brow'].includes(how)
  return (x: number, y: number, z: number, ids: Uint16Array | Uint8Array, ws: Float32Array, at: number) => {
    w.fill(0)
    ;(onHead ? head : body)(x, y, z)
    let sum = 0
    for (let q = 0; q < 4; q++) {
      let [b, v] = [0, 0]
      for (let i = 0; i < BONES; i++) {
        if (w[i]! > v) {
          v = w[i]!
          b = i
        }
      }
      ids[at + q] = b
      ws[at + q] = v
      sum += v
      w[b] = 0
    }
    for (let q = 0; q < 4; q++) {
      ws[at + q]! /= sum !== 0 ? sum : 1
    }
  }
}

// ---------------------------------------------------------------- how one stands

/** Where each number of a stance is. Angles in radians; `y`, `p`, `r` are turn, forward and to the side. Pairs are left, right. */
export const S = {
  px: 0,
  py: 1,
  pz: 2,
  pelvis: 3,
  spine: 6,
  chest: 9,
  neck: 12,
  head: 15,
  up: 18,
  fwd: 20,
  arm: 22,
  elbow: 30,
  twist: 32,
  bend: 34,
  side: 36,
  curl: 38,
  thumb: 40,
  foot: 42,
  knee: 54,
  root: 56,
  rootX: 57,
  rootZ: 58,
  smile: 60,
  open: 61,
  brow: 62,
  frown: 63,
  lid: 64,
  look: 65,
  gaze: 66,
  swing: 67,
  sway: 68,
  count: 69,
} as const
export type Stance = Float32Array
type M = [number, number, number, number, number, number, number, number, number]
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
  a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
  a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
  a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
  a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
  a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
  a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
]
const rx = (t: number): M => {
  const [s, c] = [sin(t), cos(t)]
  return [1, 0, 0, 0, c, -s, 0, s, c]
}
const ry = (t: number): M => {
  const [s, c] = [sin(t), cos(t)]
  return [c, 0, s, 0, 1, 0, -s, 0, c]
}
const rz = (t: number): M => {
  const [s, c] = [sin(t), cos(t)]
  return [c, -s, 0, s, c, 0, 0, 0, 1]
}
const flip = (a: M): M => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]
const on = (a: M, v: V3): V3 => [
  a[0] * v[0] + a[1] * v[1] + a[2] * v[2],
  a[3] * v[0] + a[4] * v[1] + a[5] * v[2],
  a[6] * v[0] + a[7] * v[1] + a[8] * v[2],
]
const ypr = (s: Stance, i: number): M => mul(mul(rz(s[i]!), ry(s[i + 1]!)), rx(s[i + 2]!))
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (v: V3): V3 => {
  const l = or(sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]), 1)
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cols = (a: V3, b: V3, c: V3): M => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]
const quat = (m: M): [number, number, number, number] => {
  const t = m[0] + m[4] + m[8]
  if (t > 0) {
    const s = sqrt(t + 1) * 2
    return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]
  }
  if (m[0] > m[4] && m[0] > m[8]) {
    const s = sqrt(1 + m[0] - m[4] - m[8]) * 2
    return [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]
  }
  if (m[4] > m[8]) {
    const s = sqrt(1 + m[4] - m[0] - m[8]) * 2
    return [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]
  }
  const s = sqrt(1 + m[8] - m[0] - m[4]) * 2
  return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]
}
const unquat = (x: number, y: number, z: number, w: number): M => {
  const l = or(sqrt(x * x + y * y + z * z + w * w), 1)
  x /= l
  y /= l
  z /= l
  w /= l
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - z * w),
    2 * (x * z + y * w),
    2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ]
}

export interface Build {
  /** How broad: 1 as made. */ wide: number
  belly: number
}
export class Rig {
  readonly j: [ReturnType<typeof joints>, ReturnType<typeof joints>]
  readonly h: ReturnType<typeof headward>
  readonly f: Frame
  constructor(f: Frame) {
    this.f = f
    this.j = [joints(f, 1), joints(f, -1)]
    this.h = headward(f)
  }
  /** Standing, arms down. */
  rest(): Stance {
    const s = new Float32Array(S.count)
    for (const i of [0, 1]) {
      s[S.arm + i * 4 + 3] = 1
      this.plant(s, i, 0, this.f.hipY * 1.05, 0)
    }
    return s
  }
  /** An arm by its angles: forward, out, turned in. */
  arm(s: Stance, i: number, ahead: number, out: number, turn = 0, elbow = 0.2) {
    const w = i !== 0 ? -1 : 1
    s.set(quat(mul(mul(ry(-ahead), rx(w * out)), rz(-w * turn))), S.arm + i * 4)
    s[S.elbow + i] = elbow
  }
  /** A foot on the ground: `y` out from the middle on its own side, `heel` how far the heel is up, `toe` how far the toes bend back. */
  plant(s: Stance, i: number, x: number, y: number, z: number, heel = 0, yaw = 0.12, toe = 0) {
    s.set([x, i !== 0 ? -y : y, z, heel, i !== 0 ? -yaw : yaw, toe], S.foot + i * 6)
  }
  private root: M = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  private R: Array<M> = []
  private P: Array<V3> = []
  private trunk(s: Stance, b: Build) {
    const { f, R, P } = this
    const k = f.chest / 1.19
    this.root = ry(s[S.root]!)
    const seat: V3 = [0, 0, f.hip + 0.03 * k]
    const o = on(this.root, [s[S.px]!, s[S.py]!, seat[2] + s[S.pz]!])
    P[PELVIS] = [o[0] + s[S.rootX]!, o[1], o[2] + s[S.rootZ]!]
    R[PELVIS] = mul(this.root, ypr(s, S.pelvis))
    this.child(SPINE, PELVIS, ypr(s, S.spine))
    this.child(CHEST, SPINE, ypr(s, S.chest))
    this.child(NECK, CHEST, ypr(s, S.neck))
    this.child(HEAD, NECK, ypr(s, S.head))
    for (const i of [0, 1]) {
      const w = i !== 0 ? -1 : 1
      this.child(CLAV + i, CHEST, mul(rx(w * s[S.up + i]!), rz(-w * s[S.fwd + i]!)))
      if (b.wide !== 1) {
        const o = w * (b.wide - 1) * f.shoulderY * 0.9
        const m = R[CHEST]!
        const p = P[CLAV + i]!
        P[CLAV + i] = [p[0] + m[1] * o, p[1] + m[4] * o, p[2] + m[7] * o]
      }
    }
  }
  /** Where each bone turns, as the body was made. */
  joint(b: number): V3 {
    const { f, h } = this
    const k = f.chest / 1.19
    if (b === PELVIS) {
      return [0, 0, f.hip + 0.03 * k]
    }
    if (b === SPINE) {
      return [-0.012, 0, f.hip + 0.1 * k]
    }
    if (b === CHEST) {
      return [-0.016, 0, f.waist + 0.055 * k]
    }
    if (b === NECK) {
      return [-0.018, 0, f.neck - 0.004]
    }
    if (b === HEAD) {
      return h.to([-0.014, 0, 0.058])
    }
    if (b === JAW) {
      return h.to([-0.004, 0, 0.078])
    }
    if (b === SWING) {
      return h.to([-0.03, 0, 0.11])
    }
    const i = b % 2
    const s = i !== 0 ? -1 : 1
    const j = this.j[i]!
    if (b < LIDS + 2) {
      return h.to([EYE[0], s * EYE[1], EYE[2]])
    }
    if (b < CORNERS) {
      return h.to([0.1, s * 0.05, 0.176])
    }
    if (b < CLAV) {
      return h.to([0.1, s * 0.032, MOUTH[2]])
    }
    if (b < ARM) {
      return [0.002, s * 0.022, f.shoulder + 0.004]
    }
    if (b < ELBOW) {
      return j.shoulder
    }
    if (b < HAND) {
      return j.elbow
    }
    const at = (a: number, x: number, o: number): V3 => [
      j.wrist[0] + x * f.hand,
      j.wrist[1] + (j.along[1] * a + j.back[1] * o) * f.hand,
      j.wrist[2] + (j.along[2] * a + j.back[2] * o) * f.hand,
    ]
    if (b < FINGERS) {
      return j.wrist
    }
    if (b < TIPS) {
      return at(0.078, 0, 0.001)
    }
    if (b < THUMB) {
      return at(0.11, 0, -0.007)
    }
    if (b < THIGH) {
      return at(0.028, 0.03, -0.01)
    }
    if (b < KNEE) {
      return j.hip
    }
    if (b < FOOT) {
      return j.knee
    }
    if (b < TOE) {
      return j.ankle
    }
    const q = footing(f, s)
    return q.at(0.09, 0, 0.018)
  }
  private readonly js: Array<V3> = []
  private jo(b: number) {
    return (this.js[b] ??= this.joint(b))
  }
  private child(b: number, from: number, r: M) {
    const [p, q] = [this.jo(b), this.jo(from)]
    const d = on(this.R[from]!, [p[0] - q[0], p[1] - q[1], p[2] - q[2]])
    const o = this.P[from]!
    this.P[b] = [o[0] + d[0], o[1] + d[1], o[2] + d[2]]
    this.R[b] = mul(this.R[from]!, r)
  }
  /** Brings a hand to a spot, as seen from the feet: `pole` is where the elbow points. After the trunk has been set. */
  reach(s: Stance, i: number, to: V3, pole: V3, b: Build = PLAIN) {
    this.trunk(s, b)
    const { f, R } = this
    const c = CLAV + i
    const [p, q] = [this.jo(ARM + i), this.jo(c)]
    const o = on(R[c]!, [p[0] - q[0], p[1] - q[1], p[2] - q[2]])
    const from: V3 = [this.P[c]![0] + o[0], this.P[c]![1] + o[1], this.P[c]![2] + o[2]]
    const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
    const [u, v] = [f.upper, f.fore]
    const l = min(u + v - 0.004, max(0.09, sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2)))
    const e = Math.PI - acos(max(-1, min(1, (u * u + v * v - l * l) / (2 * u * v))))
    const frame = (a: V3, w: V3) => {
      const x = unit(a)
      const g = w[0] * x[0] + w[1] * x[1] + w[2] * x[2]
      const y = unit([w[0] - x[0] * g, w[1] - x[1] * g, w[2] - x[2] * g])
      return cols(x, y, cross(x, y))
    }
    const m = mul(frame(d, pole), flip(frame([sin(e) * v, 0, -u - cos(e) * v], [0, 0, -1])))
    s.set(quat(mul(flip(R[c]!), m)), S.arm + i * 4)
    s[S.elbow + i] = e
  }
  /** One matrix for every bone, column by column. */
  pose(s: Stance, b: Build, out: Float32Array, at = 0) {
    const { f, R, P } = this
    this.trunk(s, b)
    const { h } = this
    // The mouth was made open: shut is a little up.
    this.child(JAW, HEAD, ry(-0.122 + s[S.open]! * 0.3))
    this.child(SWING, HEAD, mul(ry(s[S.swing]!), rx(s[S.sway]!)))
    const open = max(0, s[S.open]!)
    for (const i of [0, 1]) {
      const w = i !== 0 ? -1 : 1
      this.child(EYES + i, HEAD, mul(rz(s[S.look]!), ry(-s[S.gaze]!)))
      this.child(LIDS + i, HEAD, ry(s[S.lid]! * 1.16 - s[S.gaze]! * 0.35))
      this.child(BROWS + i, HEAD, rx(w * -s[S.frown]! * 0.42))
      this.child(CORNERS + i, HEAD, rz(0))
      const mv = (n: number, v: V3) => {
        const d = on(R[HEAD]!, [v[0] * h.s, v[1] * h.s, v[2] * h.s])
        P[n] = [P[n]![0] + d[0], P[n]![1] + d[1], P[n]![2] + d[2]]
      }
      mv(BROWS + i, [0, -w * 0.003 * max(0, s[S.frown]!), s[S.brow]! * 0.011 - 0.003 * max(0, s[S.frown]!)])
      const m = s[S.smile]!
      mv(CORNERS + i, [
        -0.0045 * max(0, m),
        w * (0.008 * m - 0.005 * open * (1 - max(0, m))),
        0.0165 * m - 0.004 * open + 0.004,
      ])
      this.child(
        ARM + i,
        CLAV + i,
        unquat(s[S.arm + i * 4]!, s[S.arm + i * 4 + 1]!, s[S.arm + i * 4 + 2]!, s[S.arm + i * 4 + 3]!),
      )
      // Down the arm in the frame of an arm that hangs.
      const tilt = rx(-w * OUT)
      const F = R[ARM + i]!
      const go = (n: number, from: number, F0: M) => {
        const [p, q] = [this.jo(n), this.jo(from)]
        const d = on(F0, on(tilt, [p[0] - q[0], p[1] - q[1], p[2] - q[2]]))
        const o = P[from]!
        P[n] = [o[0] + d[0], o[1] + d[1], o[2] + d[2]]
      }
      const el = s[S.elbow + i]!
      const tw = s[S.twist + i]! * w
      const [E, G] = [mul(F, mul(ry(-el * 0.5), rz(tw * 0.15))), mul(F, mul(ry(-el), rz(tw * 0.55)))]
      go(ELBOW + i, ARM + i, F)
      P[FORE + i] = P[ELBOW + i]!
      go(HAND + i, FORE + i, G)
      const H = mul(mul(F, ry(-el)), mul(rz(tw), mul(rx(-w * s[S.bend + i]!), ry(-s[S.side + i]!))))
      go(FINGERS + i, HAND + i, H)
      go(THUMB + i, HAND + i, H)
      const c = s[S.curl + i]!
      const N = mul(H, rx(-w * c * 0.95))
      go(TIPS + i, FINGERS + i, N)
      const set = (n: number, m2: M) => {
        R[n] = mul(m2, tilt)
      }
      set(ARM + i, F)
      set(ELBOW + i, E)
      set(FORE + i, G)
      set(HAND + i, H)
      set(FINGERS + i, N)
      set(TIPS + i, mul(N, rx(-w * c * 1.25)))
      set(THUMB + i, mul(H, mul(rx(-w * s[S.thumb + i]! * 0.7), ry(s[S.thumb + i]! * 0.45))))
      // Legs go from the hip to where the foot stands.
      this.child(THIGH + i, PELVIS, IDENTITY)
      const q = S.foot + i * 6
      const foot = mul(this.root, mul(rz(s[q + 4]!), ry(s[q + 3]!)))
      const g = on(this.root, [s[q]!, s[q + 1]!, s[q + 2]!])
      const lift = on(foot, [0, 0, f.ankle])
      const A: V3 = [g[0] + lift[0] + s[S.rootX]!, g[1] + lift[1], g[2] + lift[2] + s[S.rootZ]!]
      const hip = P[THIGH + i]!
      if (b.wide !== 1) {
        const o = w * (b.wide - 1) * f.hipY * 0.9
        const m = R[PELVIS]!
        hip[0] += m[1] * o
        hip[1] += m[4] * o
        hip[2] += m[7] * o
      }
      let d: V3 = [A[0] - hip[0], A[1] - hip[1], A[2] - hip[2]]
      const long = sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
      const [u, v] = [(f.hip - f.knee) / cos(APART), (f.knee - f.ankle) / cos(APART)]
      const l = min(u + v - 0.0015, max(0.12, long))
      d = unit(d)
      const a1 = acos(max(-1, min(1, (u * u + l * l - v * v) / (2 * u * l))))
      const way = s[q + 4]! * 0.7 + s[S.pelvis]! * 0.3 + w * s[S.knee + i]!
      let ahead = on(this.root, [cos(way), sin(way), 0])
      // With the leg up in front the knee points up.
      const up = on(this.root, [0, 0, 1])
      const t = max(0, d[0] * ahead[0] + d[1] * ahead[1] + d[2] * ahead[2])
      ahead = [ahead[0] + up[0] * t * 1.6, ahead[1] + up[1] * t * 1.6, ahead[2] + up[2] * t * 1.6]
      const y = unit(cross(ahead, d))
      const x = unit(cross(y, [-d[0], -d[1], -d[2]]))
      const dir: V3 = [
        d[0] * cos(a1) + x[0] * sin(a1),
        d[1] * cos(a1) + x[1] * sin(a1),
        d[2] * cos(a1) + x[2] * sin(a1),
      ]
      const K: V3 = [hip[0] + dir[0] * u, hip[1] + dir[1] * u, hip[2] + dir[2] * u]
      const low = unit([A[0] - K[0], A[1] - K[1], A[2] - K[2]])
      const up1: V3 = [-dir[0], -dir[1], -dir[2]]
      const up2: V3 = [-low[0], -low[1], -low[2]]
      const half = unit([up1[0] + up2[0], up1[1] + up2[1], up1[2] + up2[2]])
      const stand = rx(-w * APART)
      const as = (z: V3) => mul(cols(cross(y, z), y, z), stand)
      R[THIGH + i] = as(up1)
      R[KNEE + i] = as(half)
      R[SHIN + i] = as(up2)
      P[KNEE + i] = K
      P[SHIN + i] = K
      // The foot hangs on the ankle, wherever that got to.
      P[FOOT + i] = [K[0] + low[0] * v, K[1] + low[1] * v, K[2] + low[2] * v]
      const own = rz(-w * 0.13)
      R[FOOT + i] = mul(foot, own)
      this.child(TOE + i, FOOT + i, IDENTITY)
      R[TOE + i] = mul(mul(foot, ry(-s[q + 5]!)), own)
    }
    const fat = b.wide
    for (let n = 0; n < BONES; n++) {
      let m = R[n]!
      const p = this.jo(n)
      const o = P[n]!
      if (fat !== 1 || b.belly !== 0) {
        m = this.widen(m, n, fat, b.belly)
      }
      const q = at + n * 16
      out[q] = m[0]
      out[q + 1] = m[3]
      out[q + 2] = m[6]
      out[q + 3] = 0
      out[q + 4] = m[1]
      out[q + 5] = m[4]
      out[q + 6] = m[7]
      out[q + 7] = 0
      out[q + 8] = m[2]
      out[q + 9] = m[5]
      out[q + 10] = m[8]
      out[q + 11] = 0
      out[q + 12] = o[0] - (m[0] * p[0] + m[1] * p[1] + m[2] * p[2])
      out[q + 13] = o[1] - (m[3] * p[0] + m[4] * p[1] + m[5] * p[2])
      out[q + 14] = o[2] - (m[6] * p[0] + m[7] * p[1] + m[8] * p[2])
      out[q + 15] = 1
    }
  }
  /** Where a bone is now. */
  spot(b: number): V3 {
    return this.P[b]!
  }
  /** For something that goes with a hand (x ahead, -z along the fingers) or with the head: where it is, column by column. */
  hold(m: { elements: ArrayLike<number> & { [i: number]: number } }, b: number) {
    const w = b % 2 !== 0 ? -1 : 1
    const r = b >= HAND && b < HAND + 2 ? mul(this.R[b]!, rx(w * OUT)) : this.R[b]!
    const p = this.P[b]!
    const e = m.elements
    e[0] = r[0]
    e[1] = r[3]
    e[2] = r[6]
    e[4] = r[1]
    e[5] = r[4]
    e[6] = r[7]
    e[8] = r[2]
    e[9] = r[5]
    e[10] = r[8]
    e[12] = p[0]
    e[13] = p[1]
    e[14] = p[2]
    e[15] = 1
  }
  /** Broader across the bone, not along it. */
  private widen(m: M, n: number, fat: number, belly: number): M {
    if (n === HEAD || (n > HEAD && n < CLAV) || n === SWING || n >= FOOT) {
      return m
    }
    const g =
      n <= CHEST
        ? fat
        : n === NECK
          ? 0.6 + fat * 0.4
          : n < ARM
            ? 1
            : n < HAND
              ? 0.45 + fat * 0.55
              : n < THIGH
                ? 0.8 + fat * 0.2
                : 0.4 + fat * 0.6
    if (n <= CHEST || n === NECK) {
      const x = g * (1 + (n === SPINE ? belly : n === PELVIS ? belly * 0.35 : 0))
      const y = g * (1 + (n === SPINE ? belly * 0.5 : 0))
      return [m[0] * x, m[1] * y, m[2], m[3] * x, m[4] * y, m[5], m[6] * x, m[7] * y, m[8]]
    }
    const i = n % 2
    const u = n < THIGH ? this.j[i]!.along : this.j[i]!.down
    const e = 1 - g
    const S0: M = [
      g + e * u[0] * u[0],
      e * u[0] * u[1],
      e * u[0] * u[2],
      e * u[1] * u[0],
      g + e * u[1] * u[1],
      e * u[1] * u[2],
      e * u[2] * u[0],
      e * u[2] * u[1],
      g + e * u[2] * u[2],
    ]
    return mul(m, S0)
  }
}
const IDENTITY: M = [1, 0, 0, 0, 1, 0, 0, 0, 1]
export const PLAIN: Build = { wide: 1, belly: 0 }
/** From one stance to another. */
export const blend = (a: Stance, b: Stance, t: number, out: Stance) => {
  for (let i = 0; i < S.count; i++) {
    out[i] = a[i]! + (b[i]! - a[i]!) * t
  }
  for (const q of [S.arm, S.arm + 4]) {
    const d = a[q]! * b[q]! + a[q + 1]! * b[q + 1]! + a[q + 2]! * b[q + 2]! + a[q + 3]! * b[q + 3]!
    if (d < 0) {
      for (let i = 0; i < 4; i++) {
        out[q + i] = a[q + i]! - (b[q + i]! + a[q + i]!) * t
      }
    }
  }
  return out
}
