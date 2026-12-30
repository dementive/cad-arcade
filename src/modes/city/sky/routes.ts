import { must } from '../../../core/must'
import { Quaternion, Vector3 } from 'three'
import type { P2 } from '../streets/grid'
import type { Steps } from '../plan/pace'

/*
 * Ways through the air. A way is worked out from end to end before anybody flies it: smooth enough to turn in, high enough over
 * everything below, not steeper than the craft can climb. Where one is then only depends on the time, so two ways can be
 * held against each other beforehand and nobody ever meets.
 */
export type Top = (x: number, y: number) => number
interface Spot3 {
  x: number
  y: number
  z: number
}
/** Where something is and how it lies: heading, nose up, right wing down. */
export interface Lie {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  bank: number
}
export const lie = (): Lie => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0 })

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const q_ = new Quaternion()
export const turned = (l: Lie, out: Quaternion) =>
  out.setFromAxisAngle(Z, l.yaw).multiply(q_.setFromAxisAngle(Y, -l.pitch)).multiply(q_.setFromAxisAngle(X, l.bank))

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const STEP = 1
/** Seconds between two entries of a finished way. */
const BEAT = 0.2

export interface Ask {
  /** Where to go, in plan. The third number is a height to be at there, if it matters. */
  by: Array<[number, number, number?]>
  /** Units a second, all the way or by how far along one is (0 to 1), and where. */
  speed: number | ((k: number, x: number, y: number) => number)
  /** Tightest turn. */
  radius: number
  /** Half the room it takes to the sides, and how much air there should be under it. */
  wide: number
  clear: number
  /** Up or down so much for each unit forward, at most. */
  climb: number
  top: Top
  /** Stays as low as it may, down into the pockets and up over the walls. Else it keeps its height. */
  hug?: boolean
  /** Goes down to the ground at the ends: `[start, end]`. The last units before it need no air underneath. */
  ground?: [boolean, boolean]
  /** Or touches down on the way: within `r` of a place, at that height. */
  touch?: { x: number; y: number; z: number; r: number }
  /** How far it leans into a turn, at most. */
  lean?: number
  /** Loops and rolls on the way, by how far along (0 to 1). */
  stunts?: Array<{ at: number; kind: 'loop' | 'roll'; r?: number }>
}

export class Course {
  /** x, y, z, yaw, pitch, bank for every beat. */
  d = new Float32Array(0)
  time = 0
  /** How far it is from touching down where it should, in height. Zero is good. */
  off = 0
  private n = 0

  /** Null if it cannot be flown. */
  static *plot(q: Ask): Generator<unknown, Course | null, void> {
    const { top } = q
    // ---- in plan: points a step apart on a curve through all of them
    const pts = q.by.map((p) => [p[0], p[1]] satisfies P2)
    const zs = q.by.map((p) => p[2])
    const plan: Array<P2> = []
    const high: Array<number> = []
    const at = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))]!
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      const long = Math.hypot(c[0] - b[0], c[1] - b[1])
      const n = Math.max(1, Math.round(long / STEP))
      const [u0, u1] = [
        Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])),
        Math.max(1, Math.hypot(d[0] - c[0], d[1] - c[1])),
      ]
      const k = Math.min(1, u0 / long, u1 / long) * 0.5 + 0.5
      const m = (e: number) => [((c[e]! - a[e]!) / 2) * k, ((d[e]! - b[e]!) / 2) * k]
      const [mx, my] = [m(0), m(1)]
      for (let j = 0; j < n; j++) {
        const t = j / n
        const [t2, t3] = [t * t, t * t * t]
        const [h0, h1, h2, h3] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2]
        plan.push([
          h0 * b[0] + h1 * mx[0]! + h2 * c[0] + h3 * mx[1]!,
          h0 * b[1] + h1 * my[0]! + h2 * c[1] + h3 * my[1]!,
        ])
        const [za, zb] = [zs[i], zs[i + 1]]
        high.push(za === undefined || zb === undefined ? NaN : za + (zb - za) * smooth(0, 1, t))
      }
    }
    plan.push(pts[pts.length - 1]!)
    high.push(zs[zs.length - 1] ?? NaN)
    if (plan.length < 6) {
      return null
    }
    yield
    // Somebody flies along it, always toward a point some way ahead. They can only turn so tightly, and only lean into it so quickly.
    const line: Array<P2> = []
    const want: Array<number> = []
    const R = q.radius
    const ahead = Math.min(R * 1.25, 26)
    const last2 = plan.length - 1
    let [x, y] = plan[0]!
    let yaw = Math.atan2(plan[3]![1] - y, plan[3]![0] - x)
    let [bend, to, near] = [0, 0, 0]
    for (let i = 0; i < last2 * 2 + 200; i++) {
      line.push([x, y])
      want.push(high[near]!)
      const [sx, sy] = [-Math.sin(yaw), Math.cos(yaw)]
      // The next point it can still get to: not one inside of its own tightest turn.
      const shut = (p: P2) =>
        Math.hypot(p[0] - x, p[1] - y) < ahead ||
        Math.min(Math.hypot(p[0] - x - sx * R, p[1] - y - sy * R), Math.hypot(p[0] - x + sx * R, p[1] - y + sy * R)) <
          R * 0.96
      while (to < last2 && shut(plan[to]!)) {
        to++
      }
      let best = 1e9
      for (let j = near; j <= to; j++) {
        const d = (plan[j]![0] - x) ** 2 + (plan[j]![1] - y) ** 2
        if (d < best) {
          best = d
          near = j
        }
      }
      const [dx, dy] = [plan[to]![0] - x, plan[to]![1] - y]
      const far = Math.hypot(dx, dy)
      if (to === last2 && (far < 1 || (far < ahead * 1.3 && dx * Math.cos(yaw) + dy * Math.sin(yaw) < 0))) {
        break
      }
      const off = Math.atan2(dy * Math.cos(yaw) - dx * Math.sin(yaw), dx * Math.cos(yaw) + dy * Math.sin(yaw))
      const aim =
        Math.abs(off) > 1.5
          ? Math.sign(off) / R
          : Math.max(-1 / R, Math.min(1 / R, (2 * Math.sin(off)) / Math.max(far, 2)))
      const quick = 1 / R / Math.min(9, 1.5 + R * 0.35)
      bend += Math.max(-quick, Math.min(quick, aim - bend))
      yaw += bend * STEP
      x += Math.cos(yaw) * STEP
      y += Math.sin(yaw) * STEP
      if (i % 120 === 119) {
        yield
      }
    }
    const n = line.length
    if (n < 6) {
      return null
    }
    // The last bit exactly to where it was to go.
    const [ex, ey] = [plan[last2]![0] - line[n - 1]![0], plan[last2]![1] - line[n - 1]![1]]
    const tail = Math.min(n - 1, 30)
    if (q.ground?.[1]) {
      for (let i = n - tail; i < n; i++) {
        const k = smooth(0, 1, (i - n + tail + 1) / tail)
        line[i] = [line[i]![0] + ex * k, line[i]![1] + ey * k]
      }
    }
    want[n - 1] = high[last2]!
    const wrap = (i: number) => Math.min(n - 1, Math.max(0, i))
    // ---- how high: over whatever is there, no steeper than it can climb
    const long = [0]
    for (let i = 1; i < n; i++) {
      long.push(long[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]))
    }
    const all = long[long.length - 1]!
    const w = q.wide
    /** How far from its landing place. */
    const by = (i: number) => (q.touch ? Math.hypot(line[i]![0] - q.touch.x, line[i]![1] - q.touch.y) - q.touch.r : 99)
    const floor = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      if (i % 90 === 89) {
        yield
      }
      const [x, y] = line[i]!
      let z = -Infinity
      for (const u of [-w, 0, w]) {
        for (const v of [-w, 0, w]) {
          z = Math.max(z, top(x + u, y + v))
        }
      }
      let air = q.clear
      if (q.ground?.[0]) {
        air *= smooth(1, 16, long[i]!)
      }
      if (q.ground?.[1]) {
        air *= smooth(1, 16, all - long[i]!)
      }
      if (q.touch) {
        air *= smooth(0, 14, by(i))
      }
      floor[i] = z + air
    }
    const soft = q.touch ? 2 : 5
    const low = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let z = -Infinity
      for (let k = -soft; k <= soft; k++) {
        z = Math.max(z, floor[wrap(i + k)]!)
      }
      low[i] = z
    }
    // On the ground it is as high as the ground is.
    const down = (i: number) =>
      (q.ground?.[0] === true && long[i]! < 2) || (q.ground?.[1] === true && all - long[i]! < 2) || by(i) <= 0
    let z = new Float32Array(n)
    let last = want.find((v) => !Number.isNaN(v)) ?? Math.max(...low)
    for (let i = 0; i < n; i++) {
      if (!Number.isNaN(want[i])) {
        last = want[i]!
      }
      z[i] =
        by(i) <= 0
          ? must(q.touch, 'touch').z
          : down(i)
            ? !Number.isNaN(want[i])
              ? want[i]!
              : floor[i]!
            : Math.max(low[i]!, q.hug && Number.isNaN(want[i]) ? -Infinity : last)
    }
    const goal = z.slice()
    const limit = q.climb * STEP
    for (let i = 1; i < n; i++) {
      z[i] = Math.max(z[i]!, z[i - 1]! - limit)
    }
    for (let i = n - 2; i >= 0; i--) {
      z[i] = Math.max(z[i]!, z[i + 1]! - limit)
    }
    // Too steep a way down: it would be over its landing place, not on it.
    let off = 0
    for (let i = 0; i < n; i++) {
      if (down(i)) {
        off = Math.max(off, z[i]! - goal[i]!, floor[i]! - goal[i]! - 0.5)
      }
    }
    if (off > 0.6) {
      return null
    }
    const even = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const r = Math.min(soft, i, n - 1 - i)
      let s = 0
      for (let k = -r; k <= r; k++) {
        s += z[wrap(i + k)]!
      }
      even[i] = down(i) ? z[i]! : s / (2 * r + 1)
    }
    z = even
    yield
    // ---- when: a beat at a time
    const c = new Course()
    const pace = (k: number, p: P2) => Math.max(0.4, typeof q.speed === 'number' ? q.speed : q.speed(k, p[0], p[1]))
    const out: Array<number> = []
    let s = 0
    let i = 0
    while (s < all && out.length < 6 * 9000) {
      while (i < long.length - 2 && long[i + 1]! < s) {
        i++
      }
      const t = (s - long[i]!) / Math.max(1e-6, long[i + 1]! - long[i]!)
      const [a, b] = [line[i]!, line[wrap(i + 1)]!]
      out.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z[i]! + (z[wrap(i + 1)]! - z[i]!) * t, 0, 0, 0)
      s += pace(s / all, a) * BEAT
    }
    const m = out.length / 6
    if (m < 8) {
      return null
    }
    const g = (j: number, e: number) => out[Math.min(m - 1, Math.max(0, j)) * 6 + e]!
    const lean = q.lean ?? 0.85
    const bank = new Float32Array(m)
    for (let j = 0; j < m; j++) {
      const [dx, dy, dz] = [g(j + 1, 0) - g(j - 1, 0), g(j + 1, 1) - g(j - 1, 1), g(j + 1, 2) - g(j - 1, 2)]
      const flat = Math.hypot(dx, dy)
      out[j * 6 + 3] = Math.atan2(dy, dx)
      out[j * 6 + 4] = Math.atan2(dz, Math.max(flat, 0.02)) * 0.9
      const [ax, ay, bx, by] = [
        g(j, 0) - g(j - 3, 0),
        g(j, 1) - g(j - 3, 1),
        g(j + 3, 0) - g(j, 0),
        g(j + 3, 1) - g(j, 1),
      ]
      const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) / (3 * BEAT)
      const v = flat / (2 * BEAT)
      bank[j] = -lean * Math.tanh((v * turn) / 9 / lean)
    }
    // It rolls into a turn a little before it, and out of it again, never at once.
    for (let j = 0; j < m; j++) {
      let [sum, k] = [0, 0]
      for (let e = -3; e <= 4; e++) {
        const q2 = Math.min(m - 1, Math.max(0, j + e))
        sum += bank[q2]!
        k++
      }
      out[j * 6 + 5] = sum / k
    }
    let d = out
    for (const stunt of [...(q.stunts ?? [])].sort((a, b) => b.at - a.at)) {
      const j = Math.floor(stunt.at * m)
      const o = j * 6
      if (stunt.kind === 'roll') {
        const len = 9
        for (let e = 0; e <= len && j + e < m; e++) {
          d[(j + e) * 6 + 5]! += 6.2832 * smooth(0, 1, e / len)
        }
        for (let e = j + len + 1; e < m; e++) {
          d[e * 6 + 5]! += 6.2832
        }
        continue
      }
      // A loop: straight up, over the top and back to where it began.
      const r = stunt.r ?? 9
      const [x, y, h, yaw] = [d[o]!, d[o + 1]!, d[o + 2]!, d[o + 3]!]
      const v = pace(stunt.at, [x, y])
      const len = Math.round((6.2832 * r) / v / BEAT)
      const extra: Array<number> = []
      for (let e = 1; e < len; e++) {
        const a = (e / len) * 6.2832
        extra.push(
          x + Math.cos(yaw) * Math.sin(a) * r,
          y + Math.sin(yaw) * Math.sin(a) * r,
          h + r * (1 - Math.cos(a)),
          yaw,
          a,
          0,
        )
      }
      d = [...d.slice(0, o + 6), ...extra, ...d.slice(o + 6)]
    }
    c.d = Float32Array.from(d)
    c.n = c.d.length / 6
    c.time = c.n * BEAT
    c.off = off
    return c
  }

  lieAt(t: number, out: Lie): Lie {
    const { d, n } = this
    const s = t / BEAT
    const i = Math.floor(s)
    const f = s - i
    const p = (k: number) => Math.min(n - 1, Math.max(0, k)) * 6
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
    const h = (k: number) => {
      const [y0, y1, y2, y3] = [d[a + k]!, d[b + k]!, d[c + k]!, d[e + k]!]
      return y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)))
    }
    out.x = h(0)
    out.y = h(1)
    out.z = h(2)
    out.yaw = d[b + 3]! + Math.atan2(Math.sin(d[c + 3]! - d[b + 3]!), Math.cos(d[c + 3]! - d[b + 3]!)) * f
    out.pitch = d[b + 4]! + Math.atan2(Math.sin(d[c + 4]! - d[b + 4]!), Math.cos(d[c + 4]! - d[b + 4]!)) * f
    out.bank = d[b + 5]! + (d[c + 5]! - d[b + 5]!) * f
    return out
  }

  /** One made of poses somebody else worked out, `every` so many seconds apart. */
  static of(list: Array<Lie>): Course {
    const c = new Course()
    c.d = Float32Array.from(list.flatMap((p) => [p.x, p.y, p.z, p.yaw, p.pitch, p.bank]))
    c.n = list.length
    c.time = c.n * BEAT
    return c
  }
}
export { BEAT }

// ---------------------------------------------------------------- places worth flying to

/** An open level place, a drop, or a height, found by looking at how high everything is. */
export interface Site extends Spot3 {
  r: number
  /** At a drop: which way it goes down, and how far. */ dx?: number
  dy?: number
  drop?: number
}

export class Sites {
  open: Array<Site> = []
  cliffs: Array<Site> = []
  /** The highest thing there is. */
  peak = -Infinity
  readonly min: Vector3
  readonly max: Vector3
  readonly top: Top
  constructor(min: Vector3, max: Vector3, top: Top) {
    this.min = min
    this.max = max
    this.top = top
  }
  *find(): Steps {
    const { min, max, top } = this
    const step = Math.max(2, Math.sqrt(((max.x - min.x) * (max.y - min.y)) / 5200))
    const open: Array<Site> = []
    const cliffs: Array<Site> = []
    let k = 0
    for (let y = min.y + 1; y < max.y; y += step) {
      for (let x = min.x + 1; x < max.x; x += step) {
        if (k++ % 160 === 159) {
          yield
        }
        const z = top(x, y)
        if (!(z > -Infinity)) {
          continue
        }
        // As far as it stays level.
        let r = 0
        ring: for (const q of [1.5, 3, 4.5, 6, 8, 10]) {
          for (let a = 0; a < 8; a++) {
            const v = top(x + Math.cos(a * 0.785) * q, y + Math.sin(a * 0.785) * q)
            if (!(Math.abs(v - z) < 0.5)) {
              break ring
            }
          }
          r = q
        }
        if (r >= 1.5) {
          open.push({ x, y, z, r })
        }
        for (let a = 0; a < 8; a++) {
          const [dx, dy] = [Math.cos(a * 0.785), Math.sin(a * 0.785)]
          const [near, far, out] = [
            top(x + dx * 3, y + dy * 3),
            top(x + dx * 7, y + dy * 7),
            top(x + dx * 13, y + dy * 13),
          ]
          const low = Math.max(near, far, out)
          const drop = z - Math.max(low, min.z)
          if (drop > 8 && Math.abs(top(x - dx * 1.5, y - dy * 1.5) - z) < 0.6) {
            cliffs.push({ x, y, z, r: 1, dx, dy, drop })
          }
        }
      }
    }
    for (let y = min.y; y <= max.y; y += 1) {
      if (k++ % 8 === 7) {
        yield
      }
      for (let x = min.x; x <= max.x; x += 1) {
        this.peak = Math.max(this.peak, top(x, y))
      }
    }
    yield
    // The best ones, but not all in one corner.
    const pick = (l: Array<Site>, by: (s: Site) => number, apart: number, most: number) => {
      const out: Array<Site> = []
      for (const s of l.sort((a, b) => by(b) - by(a))) {
        if (out.length >= most) {
          break
        }
        if (out.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > apart)) {
          out.push(s)
        }
      }
      return out
    }
    this.open = pick(open, (s) => s.r, 12, 40)
    this.cliffs = pick(cliffs, (s) => Math.min(40, must(s.drop, 'drop')), 14, 20)
  }
}
