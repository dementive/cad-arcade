/* Helpers the errands in `errands-*.ts` share: flight paths, places to fly over, and small effects. */
import { must } from '../../../core/must'
import { Quaternion, Vector3 } from 'three'
import type { Level } from '../plan/build'
import type { P2 } from '../streets/grid'
import { type Course, type Ask, lie, type Lie, type Site, turned, smooth } from './routes'
import type { Draft, Skyway } from './traffic'

export const [a_, b_, l_] = [lie(), lie(), lie()]
const q_ = new Quaternion()
export const v_ = new Vector3()
export const FAR = 300
export const PI = Math.PI

/** Somewhere worth flying over. */
const sight = (w: Skyway): P2 => {
  const l = [...w.level.spots.filter((s) => s.kind === 'landmark'), ...w.sites.open]
  const s = l.length !== 0 ? w.any(l) : null
  return s ? [s.x, s.y] : [w.mid.x, w.mid.y]
}
/** Out of the distance, over a few places (or `see` sights on the way), and off into the distance. */
export function* across(
  w: Skyway,
  o: Omit<Ask, 'by' | 'top'> & {
    high: number
    via?: Array<[number, number, number?]>
    see?: number
    far?: number
    from?: number
    to?: number
  },
): Generator<unknown, Course | null, void> {
  const a = o.from ?? w.rng.next() * 6.28
  const b = o.to ?? a + PI + (w.rng.next() - 0.5) * 1.6
  const z = w.max.z + o.high + w.lift
  const [p, q] = [w.rim(a, o.far ?? FAR), w.rim(b, o.far ?? FAR)]
  let { via } = o
  if (!via) {
    // Different ones, in the order they come by.
    via = []
    for (let i = 0; i < 30 && via.length < (o.see ?? 2); i++) {
      const v = sight(w)
      if (via.every((e) => Math.hypot(e[0] - v[0], e[1] - v[1]) > Math.max(12, o.radius * 1.6))) {
        via.push(v)
      }
    }
    via.sort((e, f) => (e[0] - f[0]) * (q[0] - p[0]) + (e[1] - f[1]) * (q[1] - p[1]))
  }
  return yield* w.plot({ ...o, by: [[p[0], p[1], z + 8], ...via, [q[0], q[1], z + 12]] })
}
/** `gone` units further back on the same way, and off to a side. */
export const behind = (c: Course, t: number, gone: number, speed: number, side: number, out: Lie, up = 0) => {
  c.lieAt(Math.max(0, t - gone / speed), out)
  out.x -= Math.sin(out.yaw) * side
  out.y += Math.cos(out.yaw) * side
  out.z += up
  return out
}
interface Stop {
  x: number
  y: number
  z: number
  stay: number
}
/** From one place to the next, waiting at each. The first and the last may be far away. */
export function* hop(
  w: Skyway,
  stops: Array<Stop>,
  o: { speed: number; clear: number; wide: number; radius: number; climb?: number; ground?: [boolean, boolean] },
) {
  const legs: Array<{ from: number; to: number; c?: Course; at?: Lie; yaw?: number }> = []
  const at: Array<number> = []
  let t = 0
  for (let i = 0; i < stops.length; i++) {
    const [p, q] = [stops[i]!, stops[i + 1]]
    at.push(t)
    if (p.stay !== 0) {
      legs.push({ from: t, to: t + p.stay, at: { ...p, yaw: 0, pitch: 0, bank: 0 } })
      t += p.stay
    }
    if (!q) {
      break
    }
    // A bend in the middle: nobody flies like a ruler.
    const long = Math.hypot(q.x - p.x, q.y - p.y)
    const bow = (w.rng.next() - 0.5) * long * 0.3
    const m: [number, number, number?] = [
      (p.x + q.x) / 2 - ((q.y - p.y) / (long !== 0 ? long : 1)) * bow,
      (p.y + q.y) / 2 + ((q.x - p.x) / (long !== 0 ? long : 1)) * bow,
    ]
    const [slow0, slow1] = [p.stay > 0, q.stay > 0]
    const c: Course | null = yield* w.plot({
      by: [[p.x, p.y, p.z], m, [q.x, q.y, q.z]],
      radius: o.radius,
      wide: o.wide,
      clear: o.clear,
      climb: o.climb ?? 0.7,
      lean: 0.4,
      ground: [!!o.ground?.[0] && i === 0, !!o.ground?.[1] && i === stops.length - 2],
      speed: (k) => o.speed * Math.min(1, slow0 ? 0.05 + (k * long) / 14 : 1, slow1 ? 0.05 + ((1 - k) * long) / 14 : 1),
    })
    if (!c) {
      return null
    }
    legs.push({ from: t, to: t + c.time, c })
    t += c.time
  }
  const lead = (s: number, out: Lie) => {
    let i = legs.findIndex((l) => s < l.to)
    if (i < 0) {
      i = legs.length - 1
    }
    const l = legs[i]!
    if (l.c) {
      l.c.lieAt(s - l.from, out)
      return
    }
    // While it waits it turns to where it is going next.
    const [p, q] = [legs[i - 1]?.c, legs[i + 1]?.c]
    const k = smooth(l.from + 0.5, l.to - 0.5, s)
    const [ya, yb] = [
      p ? p.lieAt(p.time - 0.6, a_).yaw : must(q, 'q').lieAt(0.6, a_).yaw,
      q ? q.lieAt(0.6, b_).yaw : must(p, 'p').lieAt(must(p, 'p').time - 0.6, b_).yaw,
    ]
    const [za = 0, zb = 0] = [p ? p.lieAt(p.time, a_) : must(l.at, 'at'), q ? q.lieAt(0, b_) : must(l.at, 'at')].map(
      (v) => v.z,
    )
    const wave = Math.min(1, (s - l.from) * 2, (l.to - s) * 2)
    out.x = must(l.at, 'at').x + Math.sin(s * 0.9) * 0.1 * wave
    out.y = must(l.at, 'at').y + Math.cos(s * 0.7) * 0.1 * wave
    out.z = za + (zb - za) * k + Math.sin(s * 1.3) * 0.08 * wave
    out.yaw = ya + Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya)) * k
    out.pitch = Math.sin(s * 0.8) * 0.02
    out.bank = Math.sin(s * 1.1) * 0.025
  }
  return { lead, life: t, at }
}
/** Round and round over a place, then off. */
export function* round(
  w: Skyway,
  c: { x: number; y: number },
  r: number,
  turns: number,
  high: number,
  o: Omit<Ask, 'by' | 'top'>,
  turn: 1 | -1 = 1,
  far = FAR,
): Generator<unknown, Course | null, void> {
  const a0 = w.rng.next() * 6.28
  const by: Array<[number, number, number?]> = []
  const p = w.rim(a0 - turn * 0.9, far)
  by.push([p[0], p[1], high + 14])
  for (let i = 0; i <= turns * 6; i++) {
    const a = a0 + (turn * i * PI) / 3
    by.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, high])
  }
  const e = a0 + turn * turns * 2 * PI
  const q = w.rim(e + turn * 0.9, far)
  by.push([q[0], q[1], high + 14])
  return yield* w.plot({ ...o, by })
}
export const open = (w: Skyway, r: number, but?: (s: Site) => boolean) => {
  const l = w.sites.open.filter((s) => s.r >= r && !but?.(s))
  return l.length !== 0 ? w.any(l.slice(0, 9)) : null
}
export const near = (_w: Skyway, l: Array<Site>, p: { x: number; y: number }, least: number) =>
  [...l]
    .filter((s) => Math.hypot(s.x - p.x, s.y - p.y) > least)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
type Lane = { x: number; y: number; z: number; turn: number; half: number }
const lanesOf = new WeakMap<object, Array<Lane>>()
/** Whether a place is water, and how high it stands. */
export const water = (level: Level) => {
  const all = [...level.waters, ...level.moats, ...(level.lake ? [level.lake] : [])]
    .filter((w) => w.loops.length !== 0)
    .map(({ loops, z }) => {
      const p = loops.flat()
      return {
        loops,
        z,
        box: [
          Math.min(...p.map((q) => q[0])),
          Math.max(...p.map((q) => q[0])),
          Math.min(...p.map((q) => q[1])),
          Math.max(...p.map((q) => q[1])),
        ],
      }
    })
  const wet = (x: number, y: number): number | null => {
    for (const { loops, z, box } of all) {
      if (x < box[0]! || x > box[1]! || y < box[2]! || y > box[3]!) {
        continue
      }
      let odd = false
      for (const l of loops) {
        for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
          if (
            l[i]![1] > y !== l[j]![1] > y &&
            x < ((l[j]![0] - l[i]![0]) * (y - l[i]![1])) / (l[j]![1] - l[i]![1]) + l[i]![0]
          ) {
            odd = !odd
          }
        }
      }
      if (odd) {
        return z
      }
    }
    const p = level.land.ponds.find((q) => Math.hypot(q.x - x, q.y - y) < q.r * q.long)
    return p ? p.z : null
  }
  return { all, wet }
}
/** Straight stretches of open water with a way in at one end and out at the other. */
export function* lake(w: Skyway): Generator<unknown, Array<Lane>, void> {
  const known = lanesOf.get(w.level)
  if (known) {
    return known
  }
  const { all, wet } = water(w.level)
  const out: Array<Lane> = []
  const clear = (l: Lane) => {
    const [ux, uy] = [Math.cos(l.turn), Math.sin(l.turn)]
    for (let d = 3; d < 70; d += 1.5) {
      for (const e of [1, -1]) {
        for (const q of [-1.6, 0, 1.6]) {
          if (
            w.top(l.x + ux * d * e - uy * q, l.y + uy * d * e + ux * q) + 2.2 * smooth(0, 14, d - 2) >
            l.z + 0.4 + 0.6 * (d - 2)
          ) {
            return false
          }
        }
      }
    }
    return true
  }
  for (const p of w.level.land.ponds) {
    const l = { x: p.x, y: p.y, z: p.z, turn: p.turn, half: p.r * p.long }
    if (p.kind === 'lake' && l.half > 4.8 && clear(l)) {
      out.push(l)
    }
  }
  for (const {
    z,
    box: [x0 = 0, x1 = 0, y0 = 0, y1 = 0],
  } of all) {
    if ((x1 - x0) * (y1 - y0) < 90) {
      continue
    }
    for (let i = 0; i < 140; i++) {
      if (i % 3 === 2) {
        yield
      }
      const [x, y, turn] = [x0 + (x1 - x0) * w.rng.next(), y0 + (y1 - y0) * w.rng.next(), w.rng.next() * PI]
      const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
      const ok = (d: number) =>
        [-1.1, 0, 1.1].every((q) => {
          const [a, b] = [x + ux * d - uy * q, y + uy * d + ux * q]
          return wet(a, b) === z && w.top(a, b) < z + 0.5
        })
      let [a, b] = [0, 0]
      while (a < 30 && ok(-a)) {
        a++
      }
      while (b < 30 && ok(b)) {
        b++
      }
      const l = { x: x + (ux * (b - a)) / 2, y: y + (uy * (b - a)) / 2, z, turn, half: (a + b) / 2 - 1 }
      if (l.half > 4.8 && clear(l)) {
        out.push(l)
      }
    }
  }
  out.sort((a, b) => b.half - a.half)
  lanesOf.set(w.level, out.slice(0, 5))
  return out.slice(0, 5)
}
/** From `start` on, round and round over a place until it is low enough, and down on it. */
export function* glide(
  w: Skyway,
  start: Array<[number, number, number?]>,
  tos: Array<Site>,
  r: number,
  o: Omit<Ask, 'by' | 'top'>,
): Generator<unknown, Course | null, void> {
  const [x, y] = start[start.length - 1]!
  for (const to of tos.slice(0, 5)) {
    for (let turns = 0; turns < 6; turns++) {
      const a = Math.atan2(y - to.y, x - to.x)
      const by = [...start]
      for (let i = 0; i <= turns * 5; i++) {
        by.push([to.x + Math.cos(a + i * 1.2566) * r, to.y + Math.sin(a + i * 1.2566) * r])
      }
      by.push([to.x, to.y, to.z + 0.1])
      const c = yield* w.plot({ ...o, by, hug: true, ground: [true, true] })
      if (c) {
        return c
      }
    }
  }
  return null
}
/** One of them on one way. */
export const solo = (
  w: Skyway,
  c: Course,
  name: string,
  o: Omit<Draft, 'lead' | 'draw' | 'life'> & {
    also?: (t: number, dt: number, l: Lie, k: number) => void
    scale?: number
  },
): Draft => {
  const s = w.squad(name)
  const { also, scale = 1, ...rest } = o
  const lead = (t: number, out: Lie) => void c.lieAt(t, out)
  const l = lie()
  return {
    ...rest,
    life: c.time,
    lead,
    draw: (t, dt, k) => {
      lead(t, l)
      s.set(0, l, k * scale, t)
      if (dt > 0) {
        also?.(t, dt, l, k)
      }
    },
  }
}
/** Does something so many times a second, whatever the frames do. */
export const every = (rate: number, f: (n: number) => void) => {
  let left = 0
  let n = 0
  return (dt: number) => {
    left += dt * rate
    while (left >= 1) {
      left--
      f(n++)
    }
  }
}
/** Smoke left behind: one puff every step of the way, however long a frame takes, or it would be a string of beads. */
export const trail = (rate: number, puff: (t: number) => void) => {
  let n = 0
  return (t: number) => {
    for (n = Math.max(n, t * rate - 24); n < t * rate; n++) {
      puff(n / rate)
    }
  }
}
export const back = (l: Lie, x: number, y = 0, z = 0) => {
  v_.set(x, y, z).applyQuaternion(turned(l, q_))
  return v_.set(v_.x + l.x, v_.y + l.y, v_.z + l.z)
}
export const wind = (w: Skyway): P2 => [w.weather.gale.x, w.weather.gale.y]
