/*
 * Where a camera can be, and how it gets there. Everything goes by the tree of all that is solid (play/solid.ts): a place to stand has room for the lens and sees what
 * it came for, and a flight from one to the other keeps clear of the part, the streets and the houses all the way, or it is no flight but a blink.
 */
import { type Object3D, PerspectiveCamera, Vector3 } from 'three'
import { raycast } from '../../../core/surface'
import type { Solid } from '../play/solid'
import type { World } from '../world/world'
import { clamp } from '../sim/geom'
/** The short way round. */
/** The camera of the city, which is always a perspective one. */
export const perspective = (camera: Object3D): PerspectiveCamera => {
  if (camera instanceof PerspectiveCamera) {
    return camera
  }
  throw new Error('The city needs a perspective camera')
}
export const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Lamp posts and wires are nothing to a lens. */
export const THIN = 0.25
/** How much room the lens wants all round, looking at something that far off. */
export const room = (far: number) => clamp(far * 0.03, 0.4, 2)

/** Something on a spring that never swings over: `x` goes to `to`, and `v` is how fast it is. `w`: how stiff, one over seconds. */
export const spring = (s: { x: number; v: number }, to: number, w: number, dt: number) => {
  const y = s.x - to
  const k = (s.v + w * y) * dt
  const e = Math.exp(-w * dt)
  s.x = to + (y + k) * e
  s.v = (s.v - w * k) * e
}
/** The same, all the way round. */
export const swing = (s: { x: number; v: number }, to: number, w: number, dt: number) =>
  spring(s, s.x + turned(to - s.x), w, dt)

/** Slow at both ends, with no kick at either, and one even pace in between: that way it never has to hurry. */
const RAMP = 0.34
const PACE = 1 / (1 - RAMP)
const soft = (t: number): number =>
  t > 0.5 ? 1 - soft(1 - t) : t < RAMP ? PACE * RAMP * ((t / RAMP) ** 3 - (t / RAMP) ** 4 / 2) : PACE * (t - RAMP / 2)
/** When it has got so far. */
const when = (e: number) => {
  let [a, b] = [0, 1]
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2
    if (soft(m) < e) {
      a = m
    } else {
      b = m
    }
  }
  return (a + b) / 2
}
/** What is left of a speed it had, as a way, at a part of the time. */
const lead = (s: number) => s * (1 - s) ** 3
/** How fast it goes when it has got so far. */
const pace = (e: number) => {
  if (e > 0.5) {
    e = 1 - e
  }
  if (e >= (PACE * RAMP) / 2) {
    return PACE
  }
  let [a, b] = [0, RAMP]
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2
    if (soft(m) < e) {
      a = m
    } else {
      b = m
    }
  }
  const x = (a + b) / 2 / RAMP
  return PACE * x * x * (3 - 2 * x)
}

export interface Flight {
  time: number
  /** Where it is, `e` of the way there. */
  at: (e: number, eye: Vector3, target: Vector3) => void
  /** No way there: it shuts its eye for a moment. */
  blink?: boolean | undefined
  /** There is room for the way the camera was going already. */
  kept?: boolean | undefined
}

const [a_, b_, c_, d_] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
const UPS = [new Vector3(0.31, 0.52, 0.795), new Vector3(-0.72, 0.21, 0.66), new Vector3(0.4, -0.83, -0.38)].map((v) =>
  v.normalize(),
)

/** The other places to stand, the nearest to the one that was asked for first: how far round, how much higher, how much closer, and what that costs. */
const AROUND = (() => {
  const all: Array<{ round: number; up: number; far: number; cost: number }> = []
  for (let k = 0; k < 24; k++) {
    for (const up of [0, 0.18, 0.36, 0.6, 0.85, -0.16]) {
      for (const far of [1, 0.78, 1.2, 0.55]) {
        const round = (k % 2 !== 0 ? 1 : -1) * Math.ceil(k / 2) * 0.262
        all.push({ round, up, far, cost: Math.abs(round) * 0.1 + Math.abs(up) * 0.3 + Math.abs(Math.log(far)) * 0.5 })
      }
    }
  }
  return all.sort((a, b) => a.cost - b.cost)
})()

export class Lens {
  readonly world: World
  readonly solid: Solid
  constructor(world: World, solid: Solid) {
    this.world = world
    this.solid = solid
  }

  /** In the metal? By which side of the first face one sees, three ways. */
  buried(p: Vector3) {
    const { part } = this.world
    if (
      p.z > part.max.z ||
      p.z < part.min.z ||
      p.x < part.min.x ||
      p.x > part.max.x ||
      p.y < part.min.y ||
      p.y > part.max.y
    ) {
      return false
    }
    let n = 0
    for (const d of UPS) {
      const h = raycast(part, p, d)
      if (h && h.normal.dot(d) > 0) {
        n++
      }
    }
    return n > 1
  }
  /** Room for the lens here? */
  free(p: Vector3, r: number) {
    return this.solid.free(p, r, THIN) && !this.buried(p)
  }
  /** How far the nearest thing is, up to `max`. Below zero in the middle of it. */
  gap(p: Vector3, max: number) {
    const h = this.solid.near(p, max, 0.1)
    return h ? h.d : max
  }

  /** How much of it one sees from there, 0 to 1. Its middle counts for half. */
  view(eye: Vector3, target: Vector3) {
    const far = eye.distanceTo(target)
    const [dx, dy] = [(eye.y - target.y) / far, (target.x - eye.x) / far]
    const wide = Math.min(6, far * 0.11)
    let seen = 0
    for (const [side, up, much] of [
      [0, 0, 0.5],
      [1, 0, 0.14],
      [-1, 0, 0.14],
      [0, -0.7, 0.12],
      [0, 0.8, 0.1],
    ] as const) {
      a_.set(target.x + dx * side * wide, target.y + dy * side * wide, target.z + up * wide).sub(eye)
      const l = a_.length()
      const h = this.solid.ray(eye, a_.divideScalar(l), l - Math.min(1.2, l * 0.15), 0.3, true)
      // Leaves are not a wall. Right before the lens they are as bad.
      seen += !h ? much : h.what === 'leaves' ? much * (h.d < l * 0.3 ? 0.1 : 0.55) : h.d / l > 0.8 ? much * 0.3 : 0
    }
    return seen
  }

  /**
   * An open place to look at `target` from: `eye` itself when that is one, or else the one most like it. `keen`: how much it matters from which side.
   * `shun`: a side to stay away from, because something comes that way.
   */
  stand(target: Vector3, eye: Vector3, keen = 1, shun?: number): Vector3 {
    const o = b_.subVectors(eye, target)
    const [far, yaw] = [Math.max(0.5, o.length()), Math.atan2(o.y, o.x)]
    const lift = Math.asin(clamp(o.z / far, -1, 1))
    let best = -Infinity
    const at = eye.clone()
    const p = new Vector3()
    for (const q of AROUND) {
      const cost = q.cost - (1 - keen) * Math.abs(q.round) * 0.1
      if (1 - q.cost < best) {
        break
      }
      const up = lift < -0.1 ? lift - q.up : lift + q.up
      if (Math.abs(up) > 1.45 && q.up !== 0) {
        continue
      }
      const [a, d] = [yaw + q.round, far * q.far]
      p.set(
        target.x + Math.cos(a) * Math.cos(up) * d,
        target.y + Math.sin(a) * Math.cos(up) * d,
        target.z + Math.sin(up) * d,
      )
      if (q.round === 0 && q.up === 0 && q.far === 1) {
        p.copy(eye)
      }
      if (!this.free(p, room(d))) {
        continue
      }
      const s = this.view(p, target) - cost - (shun === undefined ? 0 : Math.max(0, Math.cos(a - shun)) ** 4 * 0.5)
      if (s > best) {
        best = s
        at.copy(p)
      }
      if (s > 0.98) {
        break
      }
    }
    return at
  }

  /** What is in the middle of the picture, no further off than `far`. */
  seen(eye: Vector3, dir: Vector3, far: number) {
    return this.solid.ray(eye, dir, far, 0.3)?.d ?? far
  }

  /** From where it was to where it wants to be: along what is in the way, never into it. */
  slide(was: Vector3, eye: Vector3, r: number) {
    c_.subVectors(eye, was)
    // Much too far for one picture: somebody has set it down there.
    if (c_.length() > 120) {
      if (this.free(eye, r)) {
        return
      }
      eye.copy(was)
      return
    }
    d_.copy(was)
    this.solid.move(d_, c_, r, THIN)
    if (this.buried(d_)) {
      d_.copy(was)
    }
    if (d_.distanceToSquared(eye) > 1e-8) {
      eye.copy(d_)
    }
  }

  /** The nearest few points outside of everything that one gets to straight from here; rather backwards than forwards. */
  private exits(from: Vector3, back: Vector3, big: number) {
    const { min, max } = this.world.part
    const all: Array<{ p: Vector3; cost: number }> = []
    const d = new Vector3()
    const b = back.clone().normalize()
    for (let i = 0; i < 90; i++) {
      const z = 1 - (2 * (i + 0.5)) / 90
      const a = i * 2.39996
      d.set(Math.cos(a) * Math.sqrt(1 - z * z), Math.sin(a) * Math.sqrt(1 - z * z), z)
      // Where it leaves the box round it all.
      let l = Infinity
      for (const [k, lo, hi] of [
        ['x', min.x - 8, max.x + 8],
        ['y', min.y - 8, max.y + 8],
        ['z', min.z - 8, max.z + 20],
      ] as const) {
        if (Math.abs(d[k]) > 1e-3) {
          l = Math.min(l, ((d[k] > 0 ? hi : lo) - from[k]) / d[k])
        }
      }
      if (!(l > 0)) {
        l = 0
      }
      if (l !== 0 && this.solid.ray(from, d, l, THIN)) {
        continue
      }
      const p = from.clone().addScaledVector(d, l + big * 0.06)
      all.push({ p, cost: l / big + (1 - d.dot(b)) * 0.25 })
    }
    return all
      .sort((q, r) => q.cost - r.cost)
      .filter((q, i, l) => !l.slice(0, i).some((r) => r.p.distanceTo(q.p) < big * 0.12))
      .slice(0, 4)
      .map((q) => q.p)
  }

  /** The way there. The calmest of many that touch nothing. `time`: no quicker than this. */
  route(eye0: Vector3, target0: Vector3, eye1: Vector3, target1: Vector3, time = 1.2, most = 2.4, v?: Vector3): Flight {
    // Going somewhere already: out of that, if there is room, and else from a standstill.
    if (v && v.length() > 1) {
      const f = this.find(eye0, target0, eye1, target1, time, most, v)
      if (!f.blink) {
        return f
      }
    }
    return this.find(eye0, target0, eye1, target1, time, most)
  }
  private find(
    eye0: Vector3,
    target0: Vector3,
    eye1: Vector3,
    target1: Vector3,
    time: number,
    most: number,
    v?: Vector3,
  ): Flight {
    const [E0, T0, E1, T1] = [eye0.clone(), target0.clone(), eye1.clone(), target1.clone()]
    const { min, max, center, size } = this.world.part
    const [o0, o1] = [E0.clone().sub(T0), E1.clone().sub(T1)]
    const [d0, d1] = [Math.max(0.3, o0.length()), Math.max(0.3, o1.length())]
    const [y0, y1] = [Math.atan2(o0.y, o0.x), Math.atan2(o1.y, o1.x)]
    const [p0, p1] = [Math.asin(clamp(o0.z / d0, -1, 1)), Math.asin(clamp(o1.z / d1, -1, 1))]
    const long = E0.distanceTo(E1)
    const big = size.length()
    const gaps = [this.gap(E0, 3), this.gap(E1, 3)]
    /** Round what is looked at, which moves over meanwhile. `lift`: how much of what is left to straight down it rises halfway; `back`: how much further off it goes. */
    const round = (dy: number, lift: number, back: number) => (e: number, eye: Vector3, target: Vector3) => {
      const hump = Math.sin(e * Math.PI)
      const d = Math.exp(Math.log(d0) + Math.log(d1 / d0) * e) * (1 + back * hump)
      const base = p0 + (p1 - p0) * e
      const p = base + Math.max(0, 1.38 - Math.max(p0, p1)) * lift * hump
      const y = y0 + dy * e
      target.lerpVectors(T0, T1, e)
      eye.set(
        target.x + Math.cos(y) * Math.cos(p) * d,
        target.y + Math.sin(y) * Math.cos(p) * d,
        target.z + Math.sin(p) * d,
      )
    }
    /** Along a curve pulled towards two points. */
    const curve = (a: Vector3, b: Vector3) => (e: number, eye: Vector3, target: Vector3) => {
      const f = 1 - e
      eye
        .set(0, 0, 0)
        .addScaledVector(E0, f * f * f)
        .addScaledVector(a, 3 * f * f * e)
        .addScaledVector(b, 3 * f * e * e)
        .addScaledVector(E1, e * e * e)
      target.lerpVectors(T0, T1, e)
    }
    const dy = turned(y1 - y0)
    const other = dy - Math.sign(dy !== 0 ? dy : 1) * Math.PI * 2
    let best: { way: Flight['at']; cost: number; time: number; need: number } | null = null
    const look = (way: Flight['at'], extra: number) => {
      if (best && best.cost < extra) {
        return
      }
      const N = 40
      const [p, t, was, dir, old] = [new Vector3(), new Vector3(), E0.clone(), new Vector3(), new Vector3()]
      let [len, blind, gone] = [0, 0, 0]
      const steps: Array<[number, number]> = []
      for (let i = 0; i <= N; i++) {
        way(i / N, p, t)
        if (v) {
          p.addScaledVector(v, 2 * lead(when(i / N)))
        }
        dir.subVectors(t, p)
        const far = Math.max(0.2, dir.length())
        dir.divideScalar(far)
        if (i !== 0) {
          const s = p.distanceTo(was)
          len += s
          const a = old.angleTo(dir)
          gone += a
          steps.push([a, s / Math.max(8, far)])
        }
        // A little less room is enough close to where it starts and ends.
        const need = Math.min(
          room(far),
          Math.max(0.12, gaps[0]! * 0.9) + len * 0.4,
          Math.max(0.12, gaps[1]! * 0.9) + p.distanceTo(E1) * 0.4,
        )
        if (i !== 0 && i < N && !this.solid.free(p, need, THIN)) {
          return
        }
        if (i !== 0) {
          a_.subVectors(p, was)
          const s = a_.length()
          if (s > 1e-4 && this.solid.ray(was, a_.divideScalar(s), s, THIN)) {
            return
          }
        }
        if (i > N * 0.3 && i % 3 === 0) {
          a_.subVectors(T1, p)
          const l = a_.length()
          if (this.solid.ray(p, a_.divideScalar(l), l * 0.9, 0.3)) {
            blind++
          }
        }
        old.copy(dir)
        was.copy(p)
      }
      // How long it needs so that nothing is whipped across the picture.
      let need = 0
      for (const [i, [a, s]] of steps.entries()) {
        const v = pace((i + 0.5) / N) * N
        need = Math.max(need, (a * v) / 1.5, (s * v) / 4.5)
      }
      const cost =
        extra +
        Math.max(0, need - most) * 1.1 +
        need * 0.12 +
        (blind / 9) * 0.7 +
        (len / Math.max(long, 4)) * 0.06 +
        gone * 0.08
      if (!best || cost < best.cost) {
        best = { way, cost, need, time: clamp(need, time, Math.max(time, most)) }
      }
    }
    const done = () => best && best.cost < 0.75
    for (const [lift, back] of [
      [0, 0],
      [0.3, 0],
      [0.55, 0],
      [0.3, 0.35],
      [0.8, 0],
      [0.8, 0.4],
      [0, 0.6],
      [1, 1],
    ] as const) {
      look(round(dy, lift, back), lift * 0.12 + back * 0.12)
      if (done()) {
        break
      }
      look(round(other, lift, back), 0.1 + lift * 0.12 + back * 0.12)
    }
    if (!done()) {
      const top = max.z + 14
      const up = new Vector3(0, 0, 1)
      // Up and over.
      for (const k of [0.12, 0.3, 0.6]) {
        look(
          curve(
            E0.clone()
              .lerp(E1, 0.2)
              .addScaledVector(up, long * k + 2),
            E0.clone()
              .lerp(E1, 0.8)
              .addScaledVector(up, long * k + 2),
          ),
          0.1 + k * 0.2,
        )
      }
      for (const k of [1.15, 1.7]) {
        look(
          curve(
            E0.clone().setZ(Math.max(E0.z, E0.z + (top - E0.z) * k)),
            E1.clone().setZ(Math.max(E1.z, E1.z + (top - E1.z) * k)),
          ),
          0.35,
        )
      }
      // Back out the way it looks in, and in again.
      for (const k of [0.2, 0.45, 0.9, 1.6]) {
        for (const q of [0.2, 0.45, 0.9, 1.6]) {
          look(
            curve(E0.clone().addScaledVector(o0, (big * k) / d0), E1.clone().addScaledVector(o1, (big * q) / d1)),
            0.2 + (k + q) * 0.12,
          )
        }
      }
      // Out in the open first, whichever way that is, and round the outside.
      const outs = [this.exits(E0, o0, big), this.exits(E1, o1, big)]
      const high = max.z + big * 0.1 + 6
      /** Out from under it, or from over it: past the side that is nearest. */
      const beside = (p: Vector3, all: boolean) => {
        const l = [p.x - min.x, max.x - p.x, p.y - min.y, max.y - p.y]
        const k = l.indexOf(Math.min(...l))
        if (l[k]! < -4 || (!all && p.z > max.z)) {
          return null
        }
        const m = big * 0.09 + 5
        return new Vector3(
          k === 0 ? min.x - m : k === 1 ? max.x + m : p.x,
          k === 2 ? min.y - m : k === 3 ? max.y + m : p.y,
          p.z,
        )
      }
      for (const a of outs[0]!) {
        for (const b of outs[1]!) {
          const [oa, ob] = [beside(a, false), beside(b, false)]
          // Over the top of it.
          const over = [E0, E0, E0, a]
          if (oa) {
            over.push(oa)
          }
          if (a.z < max.z) {
            over.push((oa ?? a).clone().setZ(high))
          }
          if (b.z < max.z) {
            over.push((ob ?? b).clone().setZ(high))
          }
          if (ob) {
            over.push(ob)
          }
          look(thread([...over, b, E1, E1, E1], T0, T1), 0.4)
          // Or round it.
          const [p, q] = [beside(a, true) ?? a, beside(b, true) ?? b]
          const [ya, yb] = [Math.atan2(p.y - center.y, p.x - center.x), Math.atan2(q.y - center.y, q.x - center.x)]
          const [ra, rb] = [Math.hypot(p.x - center.x, p.y - center.y), Math.hypot(q.x - center.x, q.y - center.y)]
          const go = turned(yb - ya)
          for (const g of Math.abs(go) > 1.6 ? [go, go - Math.sign(go) * Math.PI * 2] : [go]) {
            const n = Math.max(0, Math.round(Math.abs(g) / 0.9) - 1)
            const l = [E0, E0, E0, a]
            if (p !== a) {
              l.push(p)
            }
            for (let i = 1; i <= n; i++) {
              const t = i / (n + 1)
              const [y, r] = [ya + g * t, Math.max(ra + (rb - ra) * t, big * 0.62)]
              l.push(new Vector3(center.x + Math.cos(y) * r, center.y + Math.sin(y) * r, p.z + (q.z - p.z) * t))
            }
            if (q !== b) {
              l.push(q)
            }
            l.push(b, E1, E1, E1)
            look(thread(l, T0, T1), 0.45)
          }
        }
      }
    }
    const way = best as { way: Flight['at']; cost: number; time: number; need: number } | null
    // One that would have to rush is worse than none.
    if (way && way.need < most * 1.45) {
      return { time: way.time, at: way.way, kept: !!v }
    }
    // There and back through the dark, with a little way on at either end.
    return {
      time: 0.75,
      blink: true,
      at: (e, eye, target) => {
        const [E, T] = e < 0.5 ? [E0, T0] : [E1, T1]
        target.copy(T)
        eye.copy(E)
      },
    }
  }
}

/** Along a string of points, close by each of them and with no corner anywhere, looking from the one target to the other. */
const thread = (l: Array<Vector3>, T0: Vector3, T1: Vector3): Flight['at'] => {
  // As even as the points are far apart.
  const n = l.length - 3
  const at = (u: number, out: Vector3) => {
    const i = Math.min(n - 1, Math.floor(u))
    const t = u - i
    const f = 1 - t
    return out
      .set(0, 0, 0)
      .addScaledVector(l[i]!, (f * f * f) / 6)
      .addScaledVector(l[i + 1]!, (3 * t * t * t - 6 * t * t + 4) / 6)
      .addScaledVector(l[i + 2]!, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6)
      .addScaledVector(l[i + 3]!, (t * t * t) / 6)
  }
  const [N, len, p, q] = [n * 12, [0], new Vector3(), new Vector3()]
  at(0, q)
  for (let i = 1; i <= N; i++) {
    at((i / N) * n, p)
    len.push(len[i - 1]! + p.distanceTo(q))
    q.copy(p)
  }
  return (e, eye, target) => {
    const s = e * len[N]!
    let [a, b] = [0, N]
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (len[m]! <= s) {
        a = m
      } else {
        b = m
      }
    }
    at(((a + (s - len[a]!) / (len[b]! - len[a]! !== 0 ? len[b]! - len[a]! : 1)) / N) * n, eye)
    target.lerpVectors(T0, T1, e)
  }
}

/** A flight under way: it takes up the speed the camera had, and gets there even when "there" has moved on. */
export class Fly {
  t = 0
  /** How dark it is just now, for a blink. */
  dark = 0
  readonly flight: Flight
  readonly eye: Vector3
  readonly target: Vector3
  private readonly v: Vector3
  private readonly w: Vector3
  constructor(flight: Flight, eye: Vector3, target: Vector3, v = new Vector3(), w = new Vector3()) {
    this.flight = flight
    this.eye = eye
    this.target = target
    this.v = v
    this.w = w
  }
  /** True when it is there. `now`: where the end is by now. */
  step(dt: number, eye: Vector3, target: Vector3, now?: { eye: Vector3; target: Vector3 }) {
    const { time, blink, at } = this.flight
    this.t = Math.min(time, this.t + dt)
    const s = this.t / time
    const e = blink ? s : soft(s)
    at(e, eye, target)
    // What it had of a drift runs out.
    if (this.flight.kept) {
      eye.addScaledVector(this.v, time * lead(s))
      target.addScaledVector(this.w, time * lead(s))
    }
    if (now) {
      const k = blink ? (e < 0.5 ? 0 : 1) : e
      eye.addScaledVector(now.eye, k).addScaledVector(this.eye, -k)
      target.addScaledVector(now.target, k).addScaledVector(this.target, -k)
    }
    this.dark = blink ? clamp(1.25 - Math.abs(s - 0.5) * 2.5, 0, 1) : 0
    return s >= 1
  }
}
