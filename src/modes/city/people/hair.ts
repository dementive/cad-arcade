import { or } from '../../../core/must'
import { bone, Clay, egg, ball, mix, step, strap, type V3 } from './clay.ts'

/*
 * Hair, in the head's own measure: a cap down to the hairline, and locks combed over it, each a flat curved strand of clay. `flow` is which way it runs, for the light on it.
 */

export interface Hair {
  clay: Clay
  flow: Array<[V3, V3]>
  from: V3
  to: V3
}
const C: V3 = [-0.016, 0, 0.187]
const R: V3 = [0.132, 0.119, 0.121]
const { sin, cos, PI, sqrt, max, min, abs } = Math
/** A chance of its own for every lock, the same each time. */
const dice = (seed: number) => {
  let s = (seed * 16807 + 11) % 2147483647
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const onSkull = (az: number, el: number, lift = 0): V3 => [
  C[0] + (R[0] + lift) * cos(el) * cos(az),
  C[1] + (R[1] + lift) * cos(el) * sin(az),
  C[2] + (R[2] + lift) * sin(el),
]
const unit = (v: V3): V3 => {
  const l = or(sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]), 1)
  return [v[0] / l, v[1] / l, v[2] / l]
}
const normal = (p: V3): V3 => unit([(p[0] - C[0]) / R[0] ** 2, (p[1] - C[1]) / R[1] ** 2, (p[2] - C[2]) / R[2] ** 2])
/** Onto the skull, `lift` above it. Below its middle the sides hang straight down instead of going in under it. */
const down = (p: V3, lift: number, hang: boolean): V3 => {
  const q: V3 = [p[0] - C[0], p[1] - C[1], hang && p[2] < C[2] ? 0 : p[2] - C[2]]
  const k = or(sqrt((q[0] / R[0]) ** 2 + (q[1] / R[1]) ** 2 + (q[2] / R[2]) ** 2), 1)
  const n = normal([C[0] + q[0], C[1] + q[1], C[2] + q[2]])
  return [
    C[0] + q[0] / k + n[0] * lift,
    C[1] + q[1] / k + n[1] * lift,
    hang && p[2] < C[2] ? p[2] : C[2] + q[2] / k + n[2] * lift,
  ]
}
/** How low hair grows at an angle from the front. */
const line = (az: number, high = 0) => {
  const a = abs(az)
  return a < 0.55
    ? mix(0.248 + high, 0.236 + high, step(0, 0.55, a))
    : a < 1.25
      ? mix(0.236 + high, 0.15, step(0.55, 1.15, a))
      : a < 1.62
        ? mix(0.15, 0.135, step(1.25, 1.62, a))
        : mix(0.1, 0.03, step(1.62, 2.5, a))
}

/** How many locks are made as one, for whoever is seen from further off. */
let share = 1
class Comb {
  clay = new Clay()
  flow: Array<[V3, V3]> = []
  r: () => number
  constructor(seed: number) {
    this.r = dice(seed)
  }
  /** The hair close to the skin. `burn` 0: shaved round the ears. */
  cap(thick: number, high = 0, low = 0) {
    this.clay
      .add(egg(C, [R[0] + thick, R[1] + thick, R[2] + thick]))
      .add(egg([-0.03, 0, 0.12], [0.098 + thick, 0.1 + thick, 0.09]), 0.04)
    this.clay.keep((x, y, z) => (line(Math.atan2(y, x + 0.01), high) + low - z) * 0.8, 0.008)
    // Clear of the ears.
    for (const s of [1, -1]) {
      this.clay.cut(egg([-0.012, s * 0.13, 0.112], [0.036, 0.04, 0.042]), 0.008)
    }
    return this
  }
  /** One lock through some points: `w` half as wide as it is in the middle, `flat` how thick against that. */
  lock(p: Array<V3>, w: number, flat = 0.55, k = 0.006, tip = 0.22, root = 0.6) {
    if (share > 1) {
      w *= share ** 0.42
      if (p.length > 3) {
        p = p.filter((_, i) => i % 2 === 0 || i === p.length - 1)
      }
    }
    const n = p.length - 1
    const at = (t: number) => w * (t < 0.45 ? mix(root, 1, step(0, 0.45, t)) : mix(1, tip, ((t - 0.45) / 0.55) ** 1.6))
    for (let i = 0; i < n; i++) {
      const m: V3 = [(p[i]![0] + p[i + 1]![0]) / 2, (p[i]![1] + p[i + 1]![1]) / 2, (p[i]![2] + p[i + 1]![2]) / 2]
      const o = m[2] < C[2] ? unit([m[0] - C[0], m[1] - C[1], 0]) : normal(m)
      this.clay.add(
        flat >= 1
          ? bone(p[i]!, p[i + 1]!, at(i / n), at((i + 1) / n))
          : strap(p[i]!, p[i + 1]!, at(i / n), at((i + 1) / n), o, flat),
        i !== 0 ? 0.004 : k,
      )
      this.flow.push([p[i]!, p[i + 1]!])
    }
    return this
  }
  /** Combs from a root on: `way` says where to, step by step. */
  grow(root: V3, way: (p: V3, t: number) => V3, n: number, long: number, lift: (t: number) => number, hang = false) {
    const l = [down(root, lift(0), false)]
    for (let i = 1; i <= n; i++) {
      const q = l[i - 1]!
      const d = unit(way(q, i / n))
      l.push(down([q[0] + (d[0] * long) / n, q[1] + (d[1] * long) / n, q[2] + (d[2] * long) / n], lift(i / n), hang))
    }
    return l
  }
  /** Spots all over the scalp, even but not in rows. */
  roots(n: number, inside: (az: number, el: number, p: V3) => boolean) {
    const l: Array<{ az: number; el: number; p: V3 }> = []
    n = Math.ceil(n / share)
    for (let i = 0; i < n * 4 && l.length < n; i++) {
      const el = Math.asin(1 - ((i + 0.5) / (n * 2)) * 1.05)
      const az = ((i * 2.39996 + PI) % (2 * PI)) - PI
      const p = onSkull(az, el)
      if (p[2] > line(az) && inside(az, el, p)) {
        l.push({ az, el, p })
      }
    }
    return l
  }
  done(from: V3 = [-0.24, -0.2, 0], to: V3 = [0.2, 0.2, 0.42]): Hair {
    return { clay: this.clay, flow: this.flow, from, to }
  }
}

const away = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const CROWN: V3 = [-0.085, 0.022, 0.29]
type Cut = (seed: number) => Hair | null
const short: Cut = (seed) => {
  const c = new Comb(seed).cap(0.007)
  for (const { p, el, az } of c.roots(70, () => true)) {
    const top = step(0.5, 1.1, el)
    const front = step(0.02, 0.1, p[0]) * top
    c.lock(
      c.grow(
        p,
        (q) => {
          const d = away(q, CROWN)
          return [d[0], d[1] + (c.r() - 0.5) * 0.05 + front * 0.09, d[2] - 0.05 * (1 - top)]
        },
        4,
        mix(0.045, 0.085, top),
        (t) => 0.007 + (0.006 + 0.014 * top + 0.012 * front) * sin(t * 2.4) * (abs(az) > 2.4 ? 0.7 : 1),
      ),
      mix(0.011, 0.0155, top),
    )
  }
  return c.done()
}
const parted: Cut = (seed) => {
  const c = new Comb(seed).cap(0.007)
  const side = 0.052
  for (const { p, el } of c.roots(74, () => true)) {
    const top = step(0.45, 1.0, el)
    const w = p[1] > side ? 1 : -1
    c.lock(
      c.grow(
        [p[0], mix(p[1], side + w * 0.008, top * 0.75), p[2]],
        (q) => [-0.35 + 0.4 * step(0.06, 0.11, q[0]) + c.r() * 0.12, w * 1, -0.05 - 0.9 * (1 - top)],
        5,
        mix(0.05, w > 0 ? 0.09 : 0.155, top),
        (t) => 0.008 + top * (w < 0 ? 0.021 : 0.01) * sin(min(1, t * 1.25) * PI * 0.82),
      ),
      mix(0.011, 0.0165, top),
    )
  }
  return c.done()
}
const bob: Cut = (seed) => {
  const c = new Comb(seed).cap(0.01)
  for (let i = 0; i < 50; i++) {
    const a = -PI + (i / 50) * 2 * PI + 0.02
    if (abs(a) < 0.66) {
      continue
    }
    const back = step(1.2, 2.6, abs(a))
    const p = onSkull(a * 0.9, 1.05 - (i % 2) * 0.22)
    c.lock(
      c.grow(
        p,
        (q) =>
          q[2] > 0.2
            ? [cos(a) * 0.8, sin(a), -0.55]
            : [(q[2] < 0.05 ? 0.35 : 0) * (back < 0.5 ? 1 : 0), -sin(a) * (q[2] < 0.055 ? 0.55 : 0), -1],
        7,
        mix(0.24, 0.255, back),
        (t) => 0.014 + 0.012 * sin(t * PI * 0.9) + (i % 2) * 0.004,
        true,
      ),
      0.024,
      0.55,
      0.01,
      0.6,
    )
  }
  // The fringe, over to one side.
  for (let i = 0; i < 9; i++) {
    const a = 0.55 - i * 0.145
    c.lock(
      c.grow(
        onSkull(a + 0.2, 1.12),
        (_q, t) => [1, -0.45 - t * 0.5, -0.3 - t],
        4,
        0.105 + 0.012 * sin(i),
        (t) => 0.012 + 0.012 * sin(t * PI),
      ),
      0.0165,
      0.55,
    )
  }
  return c.done([-0.24, -0.2, -0.06])
}
/** Pulled back tight to one spot. */
const back = (seed: number, to: V3, loose = 0) => {
  const c = new Comb(seed).cap(0.008)
  for (const { p } of c.roots(56, () => true)) {
    const l = max(0.05, min(0.2, sqrt((p[0] - to[0]) ** 2 + (p[1] - to[1]) ** 2 + (p[2] - to[2]) ** 2) * 0.95))
    c.lock(
      c.grow(
        p,
        (q) => away(to, q),
        5,
        l,
        (t) => 0.009 + 0.006 * sin(t * PI),
      ),
      0.0135,
      0.5,
      0.006,
      0.6,
    )
  }
  for (const s of [1, -1]) {
    if (loose !== 0) {
      c.lock(
        (
          [
            [0.082, s * 0.074, 0.232],
            [0.102, s * 0.094, 0.2],
            [0.1, s * 0.108, 0.15],
            [0.092, s * 0.106, 0.1],
          ] satisfies Array<V3>
        ).slice(0, 3 + loose),
        0.0085,
        0.6,
        0.004,
        0.15,
        0.5,
      )
    }
  }
  return c
}
const wound = (c: Comb, at: V3, r: number, turns = 3) => {
  c.clay.add(ball(at, r * 0.8), 0.012)
  for (let i = 0; i < turns; i++) {
    const l: Array<V3> = []
    const q = i * 1.15
    for (let k = 0; k <= 9; k++) {
      const a = (k / 9) * PI * 1.75 + q * 2
      const [u, v] = [cos(a) * r, sin(a) * r]
      l.push([at[0] + v * sin(q) * 0.7 - 0.004, at[1] + u, at[2] + v * cos(q)])
    }
    c.lock(l, r * 0.4, 1, 0.004, 0.5, 0.6)
  }
  return c
}
const bun: Cut = (seed) => wound(back(seed, [-0.11, 0, 0.29], 1), [-0.118, 0, 0.318], 0.046).done()
const tail: Cut = (seed) => {
  const c = back(seed, [-0.142, 0, 0.245], 1)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 2 * PI
    const [y, q] = [cos(a) * 0.026, sin(a) * 0.02]
    c.lock(
      [
        [-0.148, y * 0.4, 0.25 + q * 0.4],
        [-0.182, y, 0.253 + q],
        [-0.206, y * 1.3, 0.215 + q * 0.6],
        [-0.208 + q * 0.5, y * 1.35, 0.15],
        [-0.198 + q * 0.6, y * 1.15, 0.085],
        [-0.182 + q * 0.4, y * 0.5 + 0.004, 0.02 + c.r() * 0.02],
      ],
      0.0165,
      0.75,
      0.005,
      0.12,
    )
  }
  return c.done([-0.25, -0.2, -0.02])
}
const long: Cut = (seed) => {
  const c = new Comb(seed).cap(0.01)
  for (let i = 0; i < 52; i++) {
    const a = -PI + (i / 52) * 2 * PI + 0.02
    if (abs(a) < 0.5) {
      continue
    }
    const side = abs(a) < 1.5
    c.lock(
      c.grow(
        onSkull(a * 0.92, 1.18 - (i % 3) * 0.16),
        (q, t) =>
          q[2] > 0.2
            ? [cos(a) * 0.75 - 0.15, sin(a), -0.5]
            : [side ? 0.02 + 0.3 * sin(t * 9 + i) * 0.4 : -0.05, sin(t * 8 + i * 1.7) * 0.22, -1],
        9,
        0.375 + c.r() * 0.016 + 0.012 * sin(a * 3),
        (t) => 0.013 + 0.02 * sin(min(1, t * 1.3) * PI * 0.8) - 0.012 * step(0.8, 1, t) + (i % 2) * 0.004,
        true,
      ),
      0.0245,
      0.55,
      0.012,
      0.72,
    )
  }
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      c.lock(
        c.grow(
          onSkull(s * 0.16, 1.02 - i * 0.05),
          (_, t) => [0.7 - t * 1.4, s * 1, -0.35 - t * 0.9],
          5,
          0.13 + i * 0.012,
          (t) => 0.012 + 0.012 * sin(t * PI),
          true,
        ),
        0.0155,
        0.55,
      )
    }
  }
  return c.done([-0.24, -0.22, -0.16])
}
const curls =
  (size: number, n: number, out: number): Cut =>
  (seed) => {
    const c = new Comb(seed).cap(0.012)
    for (const { p, el } of c.roots(n, () => true)) {
      const o = normal(p)
      const u = unit([-o[1], o[0], 0.2])
      const v: V3 = [o[1] * u[2] - o[2] * u[1], o[2] * u[0] - o[0] * u[2], o[0] * u[1] - o[1] * u[0]]
      const g = size * (0.8 + c.r() * 0.5)
      const s = c.r() * 6.28
      const h = out * (0.75 + 0.5 * step(0.2, 1.2, el))
      const l: Array<V3> = []
      for (let k = 0; k <= 7; k++) {
        const a = s + k * 0.95
        const q = 0.006 + h * (k / 7) ** 0.8
        const w = g * (1 - 0.35 * (k / 7))
        l.push([
          p[0] + o[0] * q + (u[0] * cos(a) + v[0] * sin(a)) * w,
          p[1] + o[1] * q + (u[1] * cos(a) + v[1] * sin(a)) * w,
          p[2] + o[2] * q + (u[2] * cos(a) + v[2] * sin(a)) * w,
        ])
      }
      c.lock(l, g * 0.62, 1, 0.007, 0.5, 0.8)
    }
    return c.done([-0.26, -0.25, 0], [0.22, 0.25, 0.46])
  }
const quiff: Cut = (seed) => {
  const c = new Comb(seed).cap(0.0045)
  // A wave from the brow up and over to the back.
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 9; i++) {
      const y = (i - 4) * 0.0205 + (j % 2) * 0.008
      const x = 0.088 - j * 0.045 - abs(y) * 0.35
      const up = (0.052 - j * 0.011) * (1 - (y / 0.13) ** 2)
      const q = c.r() * 0.006
      const l = 0.085 - j * 0.004
      c.lock(
        [0, 0.25, 0.55, 0.8, 1].map((t): V3 => {
          const p = down(
            [x - l * t, y * (1 - 0.18 * t) + 0.012 * sin(t * PI), 0.3],
            0.006 + (up + q) * sin(min(1, 0.22 + t * 0.95) * PI * 0.93),
            false,
          )
          return p
        }),
        0.0175,
        0.8,
        0.012,
        0.3,
        0.9,
      )
    }
  }
  return c.done()
}
const spikes: Cut = (seed) => {
  const c = new Comb(seed).cap(0.008)
  for (const { p, el } of c.roots(40, (_, e) => e > 0.25)) {
    const o = normal(p)
    const top = step(0.4, 1.2, el)
    const h = 0.026 + 0.026 * top
    const w: V3 = [0.55 + c.r() * 0.5, (c.r() - 0.5) * 1.1, 0.1 - 0.4 * (1 - top)]
    c.lock(
      [0, 0.35, 0.7, 1].map((t): V3 => [
        p[0] + (o[0] + w[0] * t * 1.1) * h * t,
        p[1] + (o[1] + w[1] * t) * h * t,
        p[2] + (o[2] + w[2] * t) * h * t + 0.002,
      ]),
      0.0215,
      0.7,
      0.012,
      0.1,
      1,
    )
  }
  return c.done()
}
/** What is left when the top has gone. */
const wreath: Cut = (seed) => {
  const c = new Comb(seed)
  c.cap(0.007)
  c.clay.cut(egg([0.02, 0, 0.3], [0.17, 0.1, 0.1]), 0.012)
  for (const { p, az } of c.roots(60, (a, e) => abs(a) > 1.25 && e < 0.5)) {
    c.lock(
      c.grow(
        p,
        () => [-0.5, Math.sign(az) * 0.25, -0.75],
        3,
        0.045,
        (t) => 0.008 + 0.012 * sin(t * 2.6),
      ),
      0.0125,
    )
  }
  return c.done()
}
const buzz: Cut = (seed) => new Comb(seed).cap(0.0035).done()
const slick: Cut = (seed) => {
  const c = new Comb(seed).cap(0.007, 0.012)
  for (const { p } of c.roots(66, () => true)) {
    c.lock(
      c.grow(
        p,
        (q) => [-1, q[1] * 1.5, -0.15 - 1.1 * step(-0.05, -0.14, q[0])],
        5,
        0.1,
        (t) => 0.008 + 0.007 * sin(t * PI),
      ),
      0.0135,
      0.5,
    )
  }
  return c.done()
}
const braids: Cut = (seed) => {
  const c = new Comb(seed).cap(0.007)
  for (const { p } of c.roots(56, () => true)) {
    const s = p[1] > 0 ? 1 : -1
    const to: V3 = [-0.06, s * 0.118, 0.1]
    c.lock(
      c.grow(
        p,
        (q) => away(to, q),
        5,
        max(0.05, min(0.17, sqrt((p[0] - to[0]) ** 2 + (p[1] - to[1]) ** 2 + (p[2] - to[2]) ** 2) * 0.9)),
        (t) => 0.008 + 0.006 * sin(t * PI),
      ),
      0.0135,
      0.5,
    )
  }
  for (const s of [1, -1]) {
    for (let i = 0; i < 8; i++) {
      const z = 0.088 - i * 0.024
      const q = i % 2 !== 0 ? 1 : -1
      const r = 0.0175 * (1 - i * 0.045)
      const x = -0.045 + i * 0.006
      const y = s * (0.128 + 0.012 * sin(i * 0.4))
      c.lock(
        [
          [x + q * 0.012, y, z + 0.014],
          [x, y + s * 0.007, z],
          [x - q * 0.01, y, z - 0.014],
        ],
        r,
        0.85,
        0.004,
        0.75,
        0.8,
      )
    }
  }
  return c.done([-0.24, -0.2, -0.14])
}
const dreads: Cut = (seed) => {
  const c = new Comb(seed).cap(0.009)
  for (let i = 0; i < 34; i++) {
    const a = -PI + (i / 34) * 2 * PI
    if (abs(a) < 0.55) {
      continue
    }
    const p = onSkull(a * 0.9, 1.15 - (i % 3) * 0.24)
    c.lock(
      c.grow(
        p,
        (q, t) => (q[2] > 0.21 ? [cos(a) * 0.7 - 0.1, sin(a), -0.5] : [0, sin(t * 12 + i) * 0.12, -1]),
        7,
        0.2 + c.r() * 0.08,
        (t) => 0.018 + 0.012 * sin(t * PI * 0.8) + (i % 3) * 0.005,
        true,
      ),
      0.0125,
      1,
      0.003,
      0.7,
      0.9,
    )
  }
  return c.done([-0.24, -0.2, -0.05])
}
const pixie: Cut = (seed) => {
  const c = new Comb(seed).cap(0.008)
  for (const { p, el } of c.roots(72, () => true)) {
    const top = step(0.5, 1.1, el)
    const f = step(-0.02, 0.09, p[0]) * top
    c.lock(
      c.grow(
        p,
        (q) => {
          const d = away(q, CROWN)
          return [d[0] + 0.02, d[1] - f * 0.14 + (c.r() - 0.5) * 0.04, d[2] - 0.02 - f * 0.05]
        },
        5,
        mix(0.055, 0.11, top),
        (t) => 0.008 + (0.007 + 0.01 * top) * sin(t * PI * 0.85),
      ),
      mix(0.012, 0.0165, top),
    )
  }
  return c.done()
}
/** By number, as in `Look.cut`. */
const ALL: Array<Cut | null> = [
  null,
  short,
  parted,
  bob,
  bun,
  long,
  curls(0.017, 84, 0.022),
  spikes,
  wreath,
  tail,
  curls(0.0135, 200, 0.046),
  quiff,
  braids,
  pixie,
  dreads,
  slick,
  buzz,
]
export const CUTS: Array<((seed: number, rough?: number) => Hair | null) | null> = ALL.map(
  (f) =>
    f &&
    ((seed, rough = 0) => {
      share = [1, 1.9, 3.4][rough]!
      const h = f(seed)
      share = 1
      return h
    }),
)

export type Whiskers = 'beard' | 'stache' | 'stubble' | 'goatee' | 'full'
export const whiskers = (kind: Whiskers, jaw: number): Hair | null => {
  if (kind === 'stubble') {
    return null
  }
  const c = new Comb(5)
  const x = (y: number) => 0.1165 - 9.5 * y * y
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      c.lock(
        [
          [x(0.004) + 0.002, s * 0.003, 0.0705 + i * 0.0025],
          [x(0.016) + 0.004, s * 0.016, 0.069 - i * 0.002],
          [x(0.03) + 0.002, s * 0.03, 0.0615 - i * 0.004],
          [x(0.04), s * (0.039 + i * 0.002), kind === 'stache' ? 0.054 : 0.046],
        ],
        0.0078,
        0.75,
        0.004,
        kind === 'stache' ? 0.35 : 0.5,
      )
    }
  }

  if (kind === 'stache') {
    return c.done([0.04, -0.08, 0], [0.16, 0.08, 0.12])
  }
  const full = kind === 'full'
  const g = kind === 'goatee'
  // On the jaw: a pad, and locks down from the cheeks to the chin.
  c.clay.add(egg([0.076, 0, 0.012], [0.043, 0.045, 0.03]), 0.012)
  if (!g) {
    for (const s of [1, -1]) {
      c.clay
        .add(bone([0.004, s * 0.088 * jaw, 0.1], [0.012, s * 0.08 * jaw, 0.055], 0.012, 0.02), 0.02)
        .add(bone([0.012, s * 0.08 * jaw, 0.055], [0.072, s * 0.032 * jaw, 0.012], 0.02, 0.03), 0.02)
    }
  }
  const n = g ? 9 : 30
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1
    const a = t * (g ? 0.62 : 1.45)
    const e = abs(a)
    const y = sin(a) * 0.092 * jaw
    const p: V3 = [
      mix(0.112, 0.006, step(0, 1.45, e) ** 1.2),
      y,
      e < 0.42 ? 0.033 : mix(0.046, 0.105, step(0.42, 1.4, e)),
    ]
    const l = (full ? 0.1 : 0.05) * (1 - (0.45 * e) / 1.45)
    c.lock(
      [
        p,
        [p[0] + 0.006, p[1] * 1.03, p[2] - l * 0.35],
        [p[0] + 0.002 - 0.01 * full_(full), p[1] * 0.97, p[2] - l * 0.7],
        [p[0] - 0.012, p[1] * 0.82, p[2] - l],
      ],
      0.0135,
      0.7,
      0.007,
      0.2,
      0.7,
    )
  }
  // The lips stay free.
  c.clay.cut(egg([0.125, 0, 0.05], [0.03, 0.031, 0.0155]), 0.004)
  return c.done([-0.04, -0.13, -0.1], [0.17, 0.13, 0.14])
}
const full_ = (b: boolean) => (b ? 1 : 0)
export const brow = (s: number, she: number, heavy: number, at: (y: number, z: number) => number): Hair => {
  const c = new Comb(3)
  const w = (she !== 0 ? 0.0042 : 0.0062) * heavy
  const l = (
    [
      [0.0195, 0.1825],
      [0.03, 0.1875],
      [0.044, 0.1905],
      [0.059, 0.1885],
      [0.073, 0.1805],
    ] as const
  ).map(([y, z]): V3 => [at(s * y, z) + 0.0012, s * y, z])
  c.lock(l, w, 0.75, 0.004, 0.4, 0.75)
  return c.done([0.04, s > 0 ? 0 : -0.1, 0.15], [0.15, s > 0 ? 0.1 : 0, 0.21])
}
