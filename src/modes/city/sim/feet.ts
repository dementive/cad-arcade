/** People on foot: pavements, crossings and keeping out of each other's way. */
import { must, or } from '../../../core/must.ts'
import type { Steps } from '../plan/pace.ts'
import type { Cars } from './cars.ts'
import { clamp, inside, type Point, point, wrap } from './geom.ts'
import type { Net, WalkX } from './net.ts'

type P3 = [number, number, number]
/** Along a walk link, or straight across a few steps of open ground. */
type Along = { link: number; from: number; to: number }
type Free = { link: -1; a: P3; b: P3 }
export type Seg = Along | Free
/** Open ground rather than a walk link. */
const free = (q: Seg): q is Free => q.link < 0

export interface Walker {
  id: number
  x: number
  y: number
  z: number
  h: number
  px: number
  py: number
  pz: number
  ph: number
  v: number
  pace: number
  segs: Array<Seg>
  i: number
  /** Along the link it is on, and which way: 1 with it, -1 against. */
  s: number
  way: number
  /** How far to the right of the middle this one likes to walk, 0 to 1. */
  side: number
  /** Distance walked, for the legs. */
  step: number
  /** What it is doing when it is not walking: a place to stand, and which way to face. */
  stand: { x: number; y: number; z: number; h: number; pose: Pose } | null
  /** Who sets the pace, and how far beside them. */
  lead: Walker | null
  beside: number
  waits: number
  /** Waiting to cross this link, or -1. */
  kerb: number
  stuck: number
  lift: number
  jog: boolean
  dog: boolean
  bike: boolean
  brolly: boolean
  /** In a hurry because something is on fire. */
  rush: number
  done: (() => void) | null
  gone: boolean
  ghost: number
  /** Close enough: the rest is a matter of finding a place to stand. */
  near: number
}
export type Pose = 'stand' | 'sit' | 'talk' | 'play' | 'queue' | 'watch'

const p_: Point = point()
const q_: Point = point()
const ON: ReadonlyArray<Walker> = []

/** Everybody out of doors on their own feet. */
export class Feet {
  net: Net
  cars: Cars
  M: number
  list: Array<Walker> = []
  private readonly crossing: Array<Array<Walker> | null>
  /** Pavements that run over a bit of road. */
  soft = new Map<number, Array<Walker>>()
  wait: Int16Array
  time = 0
  panic = 0
  /** How far up each lift is, 0 to 1. */
  lifts = new Map<number, (time: number) => number>()
  private readonly grid = new Map<number, Array<Walker>>()
  odd: Record<string, number> = {}
  constructor(net: Net, cars: Cars) {
    this.net = net
    this.cars = cars
    this.M = net.M
    this.crossing = net.walks.map((w) => (w.link.kind === 'crossing' ? [] : null))
    this.wait = new Int16Array(net.walks.length)
    for (const l of net.lanes) {
      for (const c of l.crossings) {
        if (c.soft) {
          this.soft.set(c.walk, [])
        }
      }
    }
    for (const w of net.walks) {
      if (w.link.kind === 'lift') {
        const run = Math.max(3, w.t.length / 0.9)
        const phase = (w.id * 3.7) % 20
        this.lifts.set(w.id, (t) => {
          const c = ((t + phase) / run) % 4
          const e = (k: number) => k * k * (3 - 2 * k)
          return c < 1 ? 0 : c < 2 ? e(c - 1) : c < 3 ? 1 : 1 - e(c - 3)
        })
      }
    }
    cars.people = {
      on: (w) => this.crossing[w] ?? this.soft.get(w) ?? ON,
      near: (x, y, z, r) => this.near(x, y, z, r),
      waiting: (w) => this.wait[w]!,
    }
  }
  add(id: number, x: number, y: number, z: number, pace: number, side: number): Walker {
    const w: Walker = {
      id,
      x,
      y,
      z,
      h: 0,
      px: x,
      py: y,
      pz: z,
      ph: 0,
      v: 0,
      pace,
      segs: [],
      i: 0,
      s: 0,
      way: 1,
      side,
      step: side * 9,
      stand: null,
      lead: null,
      beside: 0,
      waits: 0,
      kerb: -1,
      stuck: 0,
      lift: -1,
      jog: false,
      dog: false,
      bike: false,
      brolly: false,
      rush: 0,
      done: null,
      gone: false,
      ghost: 0,
      near: 0,
    }
    this.list.push(w)
    return w
  }
  /** Give it somewhere to walk. */
  go(w: Walker, segs: Array<Seg>, done: () => void, near = 0) {
    w.segs = segs.filter((q) => (free(q) ? Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > 0.02 : true))
    w.i = 0
    w.stand = null
    w.done = done
    w.kerb = -1
    w.lift = -1
    w.near = near
    if (w.segs.length === 0) {
      const f = w.done
      w.done = null
      f()
      return
    }
    this.enter(w)
    if (w.v < 0.01) {
      this.aim(w, 0.3)
      const a = Math.atan2(q_.y - w.y, q_.x - w.x)
      w.h = a
    }
  }
  private enter(w: Walker) {
    const q = w.segs[w.i]!
    if (free(q)) {
      w.s = 0
      w.way = 1
      return
    }
    w.way = q.to >= q.from ? 1 : -1
    w.s = q.from
  }
  length(q: Seg) {
    return free(q) ? Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) : Math.abs(q.to - q.from)
  }
  /** How far along its whole way it is. */
  gone(w: Walker) {
    let d = 0
    for (let k = 0; k < w.i; k++) {
      d += this.length(w.segs[k]!)
    }
    const q = w.segs[w.i]
    if (!q) {
      return d
    }
    return d + (free(q) ? w.s : Math.abs(w.s - q.from))
  }
  private near(x: number, y: number, z: number, r: number) {
    const c = 0.5
    const n = Math.ceil(r / c)
    const [i, j] = [Math.floor(x / c), Math.floor(y / c)]
    for (let a = -n; a <= n; a++) {
      for (let b = -n; b <= n; b++) {
        for (const w of this.grid.get((i + a) * 16384 + j + b) ?? ON) {
          if (Math.hypot(w.x - x, w.y - y) < r && Math.abs(w.z - z) < 0.4) {
            return true
          }
        }
      }
    }
    return false
  }
  /** Room for one more to step out of a door? */
  free(x: number, y: number, z: number) {
    return !this.near(x, y, z, 0.13)
  }

  private pointAt(q: Seg, s: number, o: Point) {
    if (!free(q)) {
      return this.net.walks[q.link]!.t.at(s, o)
    }
    const { a, b } = q
    const l = or(this.length(q), 1)
    const t = clamp(s / l, 0, 1)
    o.x = a[0] + (b[0] - a[0]) * t
    o.y = a[1] + (b[1] - a[1]) * t
    o.z = a[2] + (b[2] - a[2]) * t
    o.dx = (b[0] - a[0]) / l
    o.dy = (b[1] - a[1]) / l
    return o
  }
  private half(q: Seg) {
    return free(q) ? 0.02 : this.halves[q.link]!
  }
  /** How much of every pavement there is to walk on. Before anybody sets out. */
  *measure(): Steps {
    for (const w of this.net.walks) {
      yield
      this.halves[w.id] = this.tight(w)
    }
  }
  private halves: Array<number> = []
  /** How far to the right of its line the middle of the usable width is. */
  private readonly shift = new Map<number, number>()
  /** Half of the pavement, or less where a house stands on it. */
  private tight(w: WalkX) {
    const wide = Math.max(0.03, w.link.width / 2 - 0.3 * this.M)
    const [lo, hi] = [
      [Infinity, Infinity, Infinity],
      [-Infinity, -Infinity, -Infinity],
    ]
    for (let i = 0; i < w.t.n * 3; i++) {
      lo[i % 3] = Math.min(lo[i % 3]!, w.t.p[i]!)
      hi[i % 3] = Math.max(hi[i % 3]!, w.t.p[i]!)
    }
    const near = this.net.map.buildings.filter((b) => {
      if (b.z > hi[2]! + 1 || b.z + b.height < lo[2]!) {
        return false
      }
      const [xs, ys] = [b.footprint.map((q) => q[0]), b.footprint.map((q) => q[1])]
      return (
        Math.min(...xs) < hi[0]! + 1 &&
        Math.max(...xs) > lo[0]! - 1 &&
        Math.min(...ys) < hi[1]! + 1 &&
        Math.max(...ys) > lo[1]! - 1
      )
    })
    // A path beside a road keeps off it as well.
    const roads =
      w.link.kind === 'path'
        ? this.net.lanes.filter(
            (l) =>
              !l.turn &&
              l.t.p[2]! < hi[2]! + 1.5 &&
              l.t.p[2]! > lo[2]! - 1.5 &&
              Math.abs(l.t.p[0]! - lo[0]!) < l.t.length + hi[0]! - lo[0]! + 1,
          )
        : []
    const road = (x: number, y: number, z: number) =>
      roads.some((l) => {
        const q = l.t.nearest(x, y, z)
        return q.d < l.lane.width / 2 && q.s > 0.05 && q.s < l.t.length - 0.05
      })
    if ((near.length === 0 && roads.length === 0) || w.link.kind === 'crossing') {
      return wide
    }
    const p = point()
    const room = [wide, wide]
    for (let s = 0; s <= w.t.length + 1e-6; s += Math.min(0.15, Math.max(0.05, w.t.length / 2))) {
      w.t.at(s, p)
      for (const k of [0, 1]) {
        const side = k !== 0 ? 1 : -1
        while (
          room[k]! > -0.12 &&
          (near.some((b) =>
            inside(p.x - p.dy * side * (room[k]! + 0.12), p.y + p.dx * side * (room[k]! + 0.12), b.footprint),
          ) ||
            (roads.length > 0 &&
              road(p.x - p.dy * side * (room[k]! + 0.08), p.y + p.dx * side * (room[k]! + 0.08), p.z)))
        ) {
          room[k]! -= 0.02
        }
      }
    }
    // A house on one side only: down the middle of what is left.
    this.shift.set(w.id, (room[0]! - room[1]!) / 2)
    return Math.max(0.03, (room[0]! + room[1]!) / 2)
  }
  /** People standing in a row at a stop: everybody else walks round the other side. `edge` is 1 for the left of the link. */
  rows = new Map<number, { from: number; to: number; edge: number; deep: number }>()
  /** How far right of the middle it means to walk. */
  private lane(w: Walker, q: Seg, s = w.s, way = w.way) {
    if (free(q)) {
      return this.length(q) > 0.25 ? 0.07 * w.side + w.beside * 0.5 : 0
    }
    const h = this.half(q)
    let u = clamp(h * w.side + w.beside, -h, h)
    const row = this.rows.get(q.link)
    // `u` is to the right of the way they go.
    if (row && s > row.from - 0.5 && s < row.to + 0.5) {
      const left = -u * way * row.edge
      if (left > h - row.deep) {
        u = -(h - row.deep) * way * row.edge
      }
    }
    return u + (this.shift.get(q.link) ?? 0) * way
  }
  /** Where to head for: a little way on, round the corner if need be. Leaves it in `_q`. */
  private aim(w: Walker, reach: number, stopAt = Infinity) {
    let k = w.i
    let q = w.segs[k]!
    let way = w.way
    let end = free(q) ? this.length(q) : q.to
    let left = Math.abs(end - w.s)
    let s = w.s
    reach = Math.min(reach, stopAt)
    while (reach > left && k < w.segs.length - 1) {
      reach -= left
      q = w.segs[++k]!
      if (free(q)) {
        s = 0
        end = this.length(q)
        way = 1
      } else {
        s = q.from
        end = q.to
        way = end >= s ? 1 : -1
      }
      left = Math.abs(end - s)
    }
    this.pointAt(q, s + way * Math.min(reach, left), q_)
    const u = this.lane(w, q, s + way * Math.min(reach, left), way)
    q_.x += q_.dy * way * u
    q_.y -= q_.dx * way * u
  }
  private along(w: Walker) {
    // The nearest point on the link, looking only close by.
    const q = w.segs[w.i]!
    if (free(q)) {
      const { a, b } = q
      const l = or(this.length(q), 1)
      w.s = clamp(((w.x - a[0]) * (b[0] - a[0]) + (w.y - a[1]) * (b[1] - a[1])) / l, 0, l)
      return
    }
    const t = this.net.walks[q.link]!.t
    for (let n = 0; n < 2; n++) {
      t.at(w.s, p_)
      w.s += clamp((w.x - p_.x) * p_.dx + (w.y - p_.y) * p_.dy, -0.2, 0.2)
    }
    w.s = clamp(w.s, 0, t.length)
  }

  /** Is it safe to step off the kerb? */
  mayCross(w: Walker, link: number) {
    const { net, cars, M } = this
    const L = net.walks[link]!
    const pace = Math.max(w.pace, 1.2 * M)
    const q = w.segs[w.i + 1]!
    const from = free(q) ? Number.NaN : q.from
    if (L.signals && !cars.walkNow(link, L.link.junction, L.t.length / pace)) {
      return false
    }
    if (!L.signals && (cars.letThrough.get(link) ?? -1) > this.time) {
      return false
    }
    if (L.shut) {
      return false
    }
    for (const o of L.over) {
      const lane = net.lanes[o.lane]!
      const clear = (Math.abs(o.at - from) + 1.7 * M) / pace
      const list = cars.on[o.lane]!
      for (const v of list) {
        const rear = Math.min(v.s - v.len, v.keep)
        if (rear > o.to) {
          continue
        }
        if (v.s > o.from - 0.2 * M) {
          if (this.lingers(v, o.to - rear, Math.abs(o.at - from) / pace)) {
            return false
          }
          continue
        }
        if (!L.signals && !this.stops(v.v, o.from - v.s, clear)) {
          return false
        }
        break
      }
      // Gone round the corner in front, but the back of it is still coming over.
      const behind = (next: Array<number>, len: number, deep: number): boolean => {
        for (const n of next) {
          for (const v of cars.on[n]!) {
            const rear = len + Math.min(v.s - v.len, v.keep)
            if (!v.trail.includes(o.lane) || rear > o.to + 0.3 * M) {
              continue
            }
            if (this.lingers(v, o.to + 0.3 * M - rear, Math.abs(o.at - from) / pace)) {
              return true
            }
          }
          if (
            deep < 2 &&
            net.lanes[n]!.t.length < 12 * M &&
            behind(net.lanes[n]!.next, len + net.lanes[n]!.t.length, deep + 1)
          ) {
            return true
          }
        }
        return false
      }
      if (behind(lane.next, lane.t.length, 0)) {
        return false
      }
      if (o.from < 9 * M) {
        for (const p of lane.prev) {
          for (const v of cars.on[p]!) {
            if (v.route[0] !== o.lane) {
              continue
            }
            const d = net.lanes[p]!.t.length - v.s + o.from
            if (!this.stops(v.v, d, clear)) {
              return false
            }
          }
        }
      }
    }
    return true
  }
  /** With `left` to go, it is still over the crossing in `t` seconds, or it is about to stop there. */
  private lingers(v: Cars['list'][0], left: number, t: number) {
    const { M } = this
    return (
      v.v < 1 * M ||
      left / v.v > t - 0.3 ||
      (v.v < 3.5 * M && (v.why === 'somebody in the junction' || v.why === 'queue')) ||
      (v.a < 0 && (v.v * v.v) / (-2 * v.a) < left + 0.5 * M)
    )
  }
  /** Something is going past right in front of their nose. */
  private passing(w: Walker, dx: number, dy: number, list = this.cars.list) {
    const { M } = this
    const [x, y] = [w.x + dx * 0.16, w.y + dy * 0.16]
    for (const v of list) {
      if (
        (v.state !== 'lane' && v.state !== 'move') ||
        (v.v < 0.2 * M && w.ghost > 0) ||
        Math.abs(v.x - x) > 1.4 ||
        Math.abs(v.y - y) > 1.4 ||
        Math.abs(v.z - w.z) > 0.6
      ) {
        continue
      }
      const [c, n] = [Math.cos(v.h), Math.sin(v.h)]
      const hit = (px: number, py: number, wide: number, on: number) => {
        const [rx, ry] = [px - v.x, py - v.y]
        const u = rx * c + ry * n
        return u < v.len / 2 + on && u > -v.len / 2 - 0.02 && Math.abs(-rx * n + ry * c) < v.wid / 2 + wide
      }
      // Already in the way: get out of it instead.
      const big = v.len > 6 * M && list !== this.cars.list
      const on = hit(w.x, w.y, 0.02, big ? 0.1 : 0.4)
      if (on) {
        v.touch = this.time
      }
      if (hit(x, y, 0.05, big ? 0.5 : 0) && !on) {
        return true
      }
    }
    return false
  }
  private stops(v: number, d: number, clear: number) {
    const { M } = this
    if (v < 0.1 * M) {
      return d > 0.4 * M
    }
    return d / v > clear + 0.8 || (v * v) / (2 * Math.max(0.01, d - 1.2 * M)) < 1.9 * M
  }

  step(dt: number, time: number) {
    this.time = time
    const { net, M, grid } = this
    for (const l of grid.values()) {
      l.length = 0
    }
    for (const l of this.crossing) {
      if (l) {
        l.length = 0
      }
    }
    for (const l of this.soft.values()) {
      l.length = 0
    }
    this.wait.fill(0)
    // Backing in and out over the pavement, or going round where there is hardly room.
    const over = this.cars.list.filter(
      (v) =>
        (v.state === 'move' && !v.moves?.straight) ||
        (v.state === 'lane' && v.len > 6 * M && net.lanes[v.lane]!.lane.turn === 'back'),
    )
    for (const w of this.list) {
      w.px = w.x
      w.py = w.y
      w.pz = w.z
      w.ph = w.h
      const k = Math.floor(w.x / 0.5) * 16384 + Math.floor(w.y / 0.5)
      const l = grid.get(k)
      if (l) {
        l.push(w)
      } else {
        grid.set(k, [w])
      }
      if (w.stand || w.segs.length === 0) {
        continue
      }
      const q = w.segs[w.i]!
      if (!free(q) && this.crossing[q.link]) {
        this.crossing[q.link]!.push(w)
      }
      if (!free(q)) {
        this.soft.get(q.link)?.push(w)
      }
      if (w.kerb >= 0) {
        this.wait[w.kerb]!++
      }
    }
    for (const w of this.list) {
      if (w.stand) {
        this.still(w, dt)
        continue
      }
      if (w.segs.length === 0) {
        continue
      }
      const q = w.segs[w.i]!
      const kind = !free(q) ? net.walks[q.link]!.link.kind : 'free'
      if (!free(q) && kind === 'lift') {
        this.ride(w, q, time)
        continue
      }
      const end = free(q) ? this.length(q) : q.to
      const left = Math.max(0, (end - w.s) * w.way)
      const next = w.segs[w.i + 1]
      // Kerbs.
      let stop = Infinity
      const was = w.kerb
      w.kerb = -1
      if (next && !free(next) && kind !== 'crossing' && this.crossing[next.link] && left < 0.6) {
        const lead = w.lead?.segs[w.lead.i]
        const led = lead && lead.link === next.link && !this.net.walks[next.link]!.signals
        if (!(led && left < 0.4) && !this.mayCross(w, next.link)) {
          stop = Math.max(0, left - 0.12 - 0.12 * w.side)
          w.kerb = next.link
          if (was < 0) {
            w.waits = 0
          }
        }
      } else if (next && !free(next) && net.walks[next.link]!.link.kind === 'lift' && left < 0.4) {
        const up = next.to > next.from
        const at = must(this.lifts.get(next.link))(time)
        if (
          (up ? at > 0.01 : at < 0.99) ||
          this.list.filter((o) => o.lift >= 0 && o.segs[o.i]?.link === next.link).length >= 12
        ) {
          stop = Math.max(0, left - 0.1)
        }
      }
      // Or a bridge that is open.
      const gates = !free(q) ? net.walks[q.link]!.gates : undefined
      if (gates) {
        for (const g of gates) {
          if (g.gate.shut) {
            const d = w.way > 0 ? g.from - w.s : w.s - g.to
            if (d > -0.05 && d < 0.8) {
              stop = Math.min(stop, Math.max(0, d - 0.08 - 0.14 * Math.abs(w.side)))
            }
          }
        }
      }
      this.aim(w, 1.5 * M, stop + 0.02)
      let [dx, dy] = [q_.x - w.x, q_.y - w.y]
      const dist = Math.hypot(dx, dy)
      if (dist > 1e-5) {
        dx /= dist
        dy /= dist
      } else {
        dx = Math.cos(w.h)
        dy = Math.sin(w.h)
      }
      let pace = (w.pace * (1 + w.rush * 1.6)) / (kind === 'stairs' ? 1.7 : 1)
      if (kind === 'crossing') {
        pace *= 1.12
      }
      // Keep together.
      if (w.lead && !w.lead.gone && w.lead.segs.length !== 0) {
        pace = clamp(
          w.lead.pace * (kind === 'stairs' ? 0.6 : 1) + (this.gone(w.lead) - this.gone(w)) * 1.2,
          0,
          w.pace * 1.5,
        )
      }
      // Nobody waits for the others in the middle of the road.
      if (kind === 'crossing') {
        pace = Math.max(pace, w.pace * 0.9)
      }
      if (
        kind === 'crossing' || (!free(q) && this.soft.has(q.link))
          ? this.passing(w, dx, dy)
          : over.length !== 0 && this.passing(w, dx, dy, over)
      ) {
        pace = 0
        w.v = Math.min(w.v, 0.1)
      }
      if (stop < Infinity) {
        pace = Math.min(pace, stop * 2)
      }
      // Round other people. Whoever has got nowhere for a while squeezes past.
      if (w.stuck > 2.2 && w.ghost <= 0) {
        w.ghost = 1.6
      }
      w.ghost -= dt
      const squeeze = w.ghost > 0
      if (squeeze) {
        w.stuck = Math.max(0, w.stuck - 2 * dt)
      }
      let [ax, ay] = [0, 0]
      let slow = 1
      const [i, j] = [Math.floor(w.x / 0.5), Math.floor(w.y / 0.5)]
      if (!squeeze) {
        for (let a = -1; a <= 1; a++) {
          for (let b = -1; b <= 1; b++) {
            for (const o of grid.get((i + a) * 16384 + j + b) ?? ON) {
              if (o === w || Math.abs(o.z - w.z) > 0.3) {
                continue
              }
              const [rx, ry] = [o.x - w.x, o.y - w.y]
              const d = Math.hypot(rx, ry)
              if (d > 0.5 || d < 1e-6) {
                continue
              }
              const ahead = rx * dx + ry * dy
              const aside = rx * dy - ry * dx
              const ours = o.lead === w || w.lead === o || (w.lead && o.lead === w.lead)
              if (ahead > 0.03 && Math.abs(aside) < 0.12 && !ours) {
                const same = o.v > 0.03 && Math.cos(o.h) * dx + Math.sin(o.h) * dy > 0.3
                const k = (1 - d / 0.5) * (1 - Math.abs(aside) / 0.15)
                // Overtake on the left; otherwise each to their right.
                const way = Math.abs(aside) > 0.05 ? -Math.sign(aside) : same ? -1 : 1
                ax += dy * way * k * (same ? 1.1 : 1.7)
                ay -= dx * way * k * (same ? 1.1 : 1.7)
                if (d < 0.3 && ahead > 0.06 && Math.abs(aside) < 0.085) {
                  slow = Math.min(
                    slow,
                    same ? clamp((o.v + (d - 0.15) * 1.6) / Math.max(0.05, pace), 0.1, 1) : 0.45 + d,
                  )
                }
              }
              if (d < 0.17) {
                const k = (0.17 - d) * (ours ? 3 : 6)
                ax -= (rx / d) * k
                ay -= (ry / d) * k
              }
            }
          }
        }
      }
      dx += clamp(ax, -1.2, 1.2)
      dy += clamp(ay, -1.2, 1.2)
      pace *= slow
      const want = Math.atan2(dy, dx)
      const off = wrap(want - w.h)
      if (stop > 0.03 || Math.hypot(ax, ay) > 0.3 || !(next && !free(next))) {
        w.h = wrap(w.h + clamp(off, -5.5 * dt, 5.5 * dt))
      } else {
        // At the kerb: look across the street.
        const c = net.walks[must(next, 'next').link]!.t
        c.at(next.from, p_)
        const way = next.to > next.from ? 1 : -1
        w.h = wrap(w.h + clamp(wrap(Math.atan2(p_.dy * way, p_.dx * way) - w.h), -3 * dt, 3 * dt))
      }
      pace *= Math.max(0.12, Math.cos(clamp(off, -1.5, 1.5)))
      w.v += clamp(pace - w.v, -2.2 * dt, 1.1 * dt)
      const [wasX, wasY] = [w.x, w.y]
      const move = Math.min(w.v * dt, stop < Infinity ? Math.max(0, stop) : dist + 0.05)
      w.x += Math.cos(w.h) * move
      w.y += Math.sin(w.h) * move
      w.step += move
      if (stop < Infinity) {
        w.waits += dt
      }
      this.apart(w)
      this.along(w)
      // Never off the pavement.
      if (!free(q)) {
        this.pointAt(q, w.s, p_)
        const side = (w.x - p_.x) * p_.dy - (w.y - p_.y) * p_.dx - (this.shift.get(q.link) ?? 0)
        const h = this.half(q) + 0.05
        if (Math.abs(side) > h) {
          const k = Math.min((Math.abs(side) - h) * 0.5, 0.035) * Math.sign(side)
          w.x -= p_.dy * k
          w.y += p_.dx * k
        }
        w.z += clamp(p_.z - w.z, -1.5 * dt, 1.5 * dt)
        if (Math.abs(p_.z - w.z) > 0.5) {
          w.z = p_.z
        }
      } else {
        this.pointAt(q, w.s, p_)
        w.z += clamp(p_.z - w.z, -1.5 * dt, 1.5 * dt)
      }
      // Legs going, but getting nowhere: that is stuck as well.
      w.stuck =
        Math.min(w.v, Math.hypot(w.x - wasX, w.y - wasY) / dt) < 0.25 * w.pace && stop === Infinity
          ? w.stuck + dt
          : Math.max(0, w.stuck - dt)
      const rest = Math.max(0, (end - w.s) * w.way)
      if (
        stop > 0.05 &&
        ((w.near > 0 && !next && rest < w.near && (w.stuck > 0.4 || w.near > 1)) ||
          rest < (next ? 0.09 : 0.05) ||
          (next ? rest < 0.3 && stop === Infinity && (dist < 0.16 || w.stuck > 1.2) : rest < 0.25 && w.stuck > 0.5))
      ) {
        if (next) {
          w.i++
          this.enter(w)
          this.along(w)
        } else {
          w.segs = []
          const f = w.done
          w.done = null
          f?.()
        }
      }
    }
    if (this.list.some((w) => w.gone)) {
      this.list = this.list.filter((w) => !w.gone)
    }
  }
  /** Nobody stands inside anybody. */
  private apart(w: Walker) {
    if (w.ghost > 0) {
      return
    }
    const { grid } = this
    const [x0, y0] = [w.x, w.y]
    const [i, j] = [Math.floor(w.x / 0.5), Math.floor(w.y / 0.5)]
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const o of grid.get((i + a) * 16384 + j + b) ?? ON) {
          if (o === w || o.gone) {
            continue
          }
          const [rx, ry] = [w.x - o.x, w.y - o.y]
          const d = Math.hypot(rx, ry)
          if (d > 0.105 || Math.abs(o.z - w.z) > 0.3) {
            continue
          }
          const k = Math.min(0.02, (0.105 - d) * 0.6)
          if (d < 1e-4) {
            w.x += Math.cos(w.id * 2.4) * 0.02
            w.y += Math.sin(w.id * 2.4) * 0.02
            continue
          }
          w.x += (rx / d) * k
          w.y += (ry / d) * k
        }
      }
    }
    // A crowd pushes, but not like that.
    const d = Math.hypot(w.x - x0, w.y - y0)
    if (d > 0.035) {
      w.x = x0 + ((w.x - x0) / d) * 0.035
      w.y = y0 + ((w.y - y0) / d) * 0.035
    }
  }
  private still(w: Walker, dt: number) {
    const t = must(w.stand, 'stand')
    let [dx, dy] = [t.x - w.x, t.y - w.y]
    if (t.pose === 'queue') {
      // Along behind the others, and only then forward into the gap.
      const [c, n] = [Math.cos(t.h), Math.sin(t.h)]
      const along = -dx * n + dy * c
      const deep = dx * c + dy * n
      if (Math.abs(along) > 0.13) {
        const go = Math.sign(along) * Math.min(0.3, Math.abs(along))
        const back = clamp(deep - 0.2, -0.3, 0.3)
        dx = -n * go + c * back
        dy = c * go + n * back
      }
    }
    const d = Math.hypot(dx, dy)
    w.z += clamp(t.z - w.z, -1.5 * dt, 1.5 * dt)
    if (d > 0.03) {
      // A few steps to the spot.
      const want = Math.atan2(dy, dx)
      const off = wrap(want - w.h)
      w.h = wrap(w.h + clamp(off, -5 * dt, 5 * dt))
      w.v = Math.min(w.pace * 0.8, d * 2.5 + 0.03) * Math.max(0.1, Math.cos(clamp(off, -1.5, 1.5)))
      const m = Math.min(d, w.v * dt)
      w.x += Math.cos(w.h) * m
      w.y += Math.sin(w.h) * m
      w.step += m
      if (d < 0.06) {
        w.x += dx * 0.3
        w.y += dy * 0.3
      }
      return
    }
    w.v = 0
    w.h = wrap(w.h + clamp(wrap(t.h - w.h), -3 * dt, 3 * dt))
  }
  private ride(w: Walker, q: { link: number; from: number; to: number }, time: number) {
    const L = this.net.walks[q.link]!
    const at = must(this.lifts.get(q.link))(time)
    const up = q.to > q.from
    w.v = 0
    // It has just gone: the next one, then.
    const others = this.list.filter((o) => o !== w && o.segs[o.i]?.link === q.link)
    if (w.lift < 0 && ((up ? at : 1 - at) * L.t.length > 0.2 || others.filter((o) => o.lift >= 0).length >= 12)) {
      for (const o of others) {
        const d = Math.hypot(o.x - w.x, o.y - w.y)
        if (o.lift < 0 && Math.abs(o.z - w.z) < 0.3 && d < 0.12) {
          const a = d > 1e-4 ? Math.atan2(w.y - o.y, w.x - o.x) : w.id
          w.x += Math.cos(a) * 0.008
          w.y += Math.sin(a) * 0.008
        }
      }
      return
    }
    if (w.lift < 0) {
      const used = new Set(
        this.list.filter((o) => o !== w && o.lift >= 0 && o.segs[o.i]?.link === q.link).map((o) => o.lift),
      )
      w.lift = 0
      while (used.has(w.lift)) {
        w.lift++
      }
    }
    const f = clamp(at, 0, 1)
    L.t.at(f * L.t.length, p_)
    w.s = f * L.t.length
    // Everybody in a corner of their own, the full ones a bit closer.
    const n = w.lift
    w.x += clamp(p_.x + ((n % 3) - 1) * 0.12 - w.x, -0.05, 0.05)
    w.y += clamp(p_.y + ((Math.floor(n / 3) % 4) - 1.5) * 0.12 - w.y, -0.05, 0.05)
    w.z = p_.z
    if (up ? at > 0.995 : at < 0.005) {
      w.lift = -1
      w.i++
      if (w.i < w.segs.length) {
        this.enter(w)
      } else {
        w.segs = []
        const g = w.done
        w.done = null
        g?.()
      }
    }
  }
}
