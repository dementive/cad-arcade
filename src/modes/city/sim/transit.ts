/** Buses and trains: lines, timetables, stops and the riders who wait for them. */
import { must, or } from '../../../core/must.ts'
import type { TransitStop } from '../streets/streetmap.ts'
import type { Vehicle } from './cars.ts'
import { type Point, point, Track } from './geom.ts'
import type { Agent, Sim } from './sim.ts'

interface Bus {
  v: Vehicle
  k: number
  g: number
  at: boolean
  t: number
  next: number
  late: number
  riders: Array<{ a: Agent; to: number }>
}
export interface Line {
  id: number
  name: string
  stops: Array<TransitStop>
  s: Array<number>
  off: Array<number>
  loop: number
  buses: Array<Bus>
  late: Array<number>
  asked?: number | undefined
  tardy?: number | undefined
}
export interface Train {
  s: number
  ps: number
  v: number
  at: number
  wait: number
  riders: Array<{ a: Agent; to: number }>
  color: number
}
export interface Rail {
  t: Track
  loop: number
  stops: Array<{ stop: TransitStop; s: number }>
  trains: Array<Train>
  lap: number
}

const p_: Point = point()
/** Front of the train to the middle of it, and how long it is, in metres. */
export const TRAIN = 90
const ROOM = 44
/** Metres a second, between stations. */
const FAST = 34

/** Buses to a timetable and trains round the line. They only leave when everybody is on, or it is time. */
export class Transit {
  sim: Sim
  lines: Array<Line> = []
  rail: Rail | null = null
  queue: Array<Array<{ a: Agent; to: number; slot: number }>>
  constructor(sim: Sim, buses = true) {
    this.sim = sim
    this.queue = sim.map.stops.map(() => [])
    if (buses) {
      this.plan()
    }
    const r = sim.map.rails?.[0]
    if (r && r.path.length > 20) {
      const t = new Track(r.path)
      const stops = r.stops.flatMap((q) => {
        const stop = sim.map.stops[q.stop]
        return stop && sim.net.inTown(stop.link) ? [{ stop, s: q.s }] : []
      })
      const M = sim.M
      const lap = t.length / (FAST * M) + stops.length * 14
      const n = Math.max(1, Math.min(4, Math.floor(t.length / (9 * TRAIN * M))))
      const trains = Array.from({ length: n }, (_, i) => ({
        s: (t.length * (i + 0.25)) / n,
        ps: 0,
        v: 0,
        at: -1,
        wait: 0,
        riders: [],
        color: i,
      }))
      this.rail = { t, loop: t.length, stops, lap, trains }
      for (const q of trains) {
        q.ps = q.s
      }
    }
  }
  /** Rounds that call at every stop, short enough to be of use. */
  private plan() {
    const { sim } = this
    const { net, map, dice, M } = sim
    const all = map.stops.filter(
      (s) => s.kind === 'bus' && net.lanes[s.lane]?.ok && !net.lanes[s.lane]!.turn && net.inTown(s.link),
    )
    if (all.length < 3) {
      return
    }
    const groups: Array<Array<TransitStop>> = []
    const n = Math.max(1, Math.round(all.length / 9))
    const seeds = [all[0]!]
    while (seeds.length < n) {
      seeds.push(
        all.reduce((a, b) => {
          const d = (q: TransitStop) => Math.min(...seeds.map((w) => this.gap(w, q)))
          return d(b) > d(a) ? b : a
        }),
      )
    }
    for (let i = 0; i < n; i++) {
      groups.push([])
    }
    const room = Math.ceil(all.length / n)
    const pairs = all.flatMap((s) => seeds.map((q, i) => ({ s, i, d: this.gap(q, s) }))).sort((a, b) => a.d - b.d)
    const placed = new Set<TransitStop>()
    for (const { s, i } of pairs) {
      if (!placed.has(s) && groups[i]!.length < room) {
        placed.add(s)
        groups[i]!.push(s)
      }
    }
    // Lines that meet somewhere: each takes the nearest stop of the next one along too.
    if (n > 1) {
      groups.forEach((g, i) => {
        const o = groups[(i + 1) % n]!
        const near = o
          .filter((s) => !g.includes(s))
          .sort((a, b) => Math.min(...g.map((q) => this.gap(q, a))) - Math.min(...g.map((q) => this.gap(q, b))))[0]
        if (near) {
          g.push(near)
        }
      })
    }
    for (const g of groups) {
      if (g.length < 3) {
        continue
      }
      const at = g.map((q) => {
        const l = net.lanes[q.lane]!
        return Math.min(Math.max(q.s, 9.6 * M + 0.1), l.stopAt - 0.3 * M)
      })
      const table = (long: boolean) =>
        g.map((_, i) => g.map((__, j) => (i === j ? 1e6 : net.between(g[i]!.lane, at[i]!, g[j]!.lane, at[j]!, long))))
      const [cost, least] = [table(true), table(false)]
      // The way it will take, without the malus for each turning circle on it.
      const real = cost.map((r, i) =>
        r.map((c, j) => {
          const more = c - least[i]![j]!
          const t = more > 119 ? c - 120 * Math.floor((more + 1) / 120) : c
          return t > 0.5 ? t : t < -1 || !Number.isFinite(t) ? 500 : 0.5
        }),
      )
      for (const r of cost) {
        r.forEach((c, i) => {
          if (!(c > 0.5)) {
            r[i] = c < -1 || !Number.isFinite(c) ? 500 : 0.5
          }
        })
      }
      let order = g.map((_, i) => i)
      const len = (o: Array<number>) => o.reduce((d, a, i) => d + cost[a]![o[(i + 1) % o.length]!]!, 0)
      let best = len(order)
      for (let k = 0; k < 9000; k++) {
        const o = [...order]
        const i = dice.int(0, o.length - 1)
        if (k % 3 !== 0) {
          const [q = 0] = o.splice(i, 1)
          o.splice(dice.int(0, o.length), 0, q)
        } else {
          const j = dice.int(0, o.length - 1)
          const [a, b] = i < j ? [i, j] : [j, i]
          const cut = o.splice(a, dice.int(1, Math.max(1, b - a)))
          o.splice(dice.int(0, o.length), 0, ...cut)
        }
        const l = len(o)
        if (l <= best) {
          best = l
          order = o
        }
      }
      // No stop where a bus cannot turn round, if the line can do without.
      while (order.length > 4) {
        const save = order.map((_, i) => best - len(order.filter((__, k) => k !== i)))
        const most = Math.max(...save)
        if (most < 110) {
          break
        }
        order = order.filter((_, i) => i !== save.indexOf(most))
        best = len(order)
      }
      // A stop out on its own, half an hour from anywhere, is no use to anybody.
      if (best > 480 * g.length) {
        sim.odd('a bus line nobody could drive')
        continue
      }
      const off = [0]
      order.forEach((a, i) => off.push(off[i]! + real[a]![order[(i + 1) % order.length]!]! * 1.2 + 6 + 11))
      const loop = must(off.pop())
      const line: Line = {
        id: this.lines.length,
        name: `${this.lines.length + 1}`,
        stops: order.map((i) => g[i]!),
        s: order.map((i) => at[i]!),
        off,
        loop,
        buses: [],
        late: [],
      }
      const many = Math.max(1, Math.min(8, Math.round(loop / 48), order.length - 1))
      for (let k = 0; k < many; k++) {
        const v = sim.cars.make('bus', `bus${line.id}`)
        line.buses.push({ v, k, g: 0, at: true, t: 0, next: 0, late: 0, riders: [] })
      }
      this.lines.push(line)
    }
    this.start()
  }
  private gap(a: TransitStop, b: TransitStop) {
    const { net } = this.sim
    net.walks[a.link]!.t.at(a.linkS, p_)
    const [x, y] = [p_.x, p_.y]
    net.walks[b.link]!.t.at(b.linkS, p_)
    return Math.hypot(p_.x - x, p_.y - y)
  }
  /** The clock the timetable hangs under, in seconds. */
  get clock() {
    return this.sim.now * 60
  }
  /** When bus k is due at the g-th call of its life. */
  due(line: Line, k: number, g: number) {
    const n = line.stops.length
    return line.off[g % n]! + line.loop * Math.floor(g / n) - (k * line.loop) / line.buses.length
  }
  /** Every bus at the stop where the timetable wants it now. */
  start() {
    for (const line of this.lines) {
      for (const b of line.buses) {
        b.riders = []
        b.v.riders = []
        b.late = 0
        this.place(line, b)
      }
    }
    this.queue.forEach((q) => (q.length = 0))
    if (this.rail) {
      for (const t of this.rail.trains) {
        t.riders = []
        t.at = -1
        t.wait = 0
      }
    }
  }
  /** At the stop where the timetable wants it, if there is room; otherwise it joins in later. */
  private place(line: Line, b: Bus) {
    const { sim } = this
    let g =
      Math.max(0, Math.floor((this.clock + (b.k * line.loop) / line.buses.length) / line.loop - 1)) * line.stops.length
    while (this.due(line, b.k, g) < this.clock) {
      g++
    }
    const n = line.stops.length
    const { lane } = line.stops[g % n]!
    const at = line.s[g % n]!
    sim.cars.leaveAll(b.v)
    b.at = false
    b.v.state = 'off'
    b.v.z = -999
    b.late = 0
    const wait = this.due(line, b.k, g) - this.clock
    if (wait > 12 && g > 0 && this.underway(line, b, g, wait)) {
      return
    }
    // No room on the road just now: again in a moment, not half an hour at the stop.
    if (wait > 35) {
      return
    }
    // Not two at one stop, and nobody close behind.
    if (sim.cars.on[lane]!.some((u) => u.s > at - 5 && u.s - u.len < at + 0.5)) {
      return
    }
    b.g = g
    sim.cars.drop(b.v, lane, at)
    b.v.hold = Infinity
    b.at = true
    b.t = 3
  }
  /** Between two stops, as far along as it would be by now. */
  private underway(line: Line, b: Bus, g: number, wait: number) {
    const { cars, net } = this.sim
    const n = line.stops.length
    const [p, q] = [(g - 1) % n, g % n]
    const { v } = b
    const [from, to] = [line.stops[p]!.lane, line.stops[q]!.lane]
    const goal = { lane: to, s: line.s[q]!, kind: 'kerb' as const, place: -1 }
    const off = () => {
      cars.leaveAll(v)
      v.state = 'off'
      v.z = -999
      v.hold = 0
      v.goal = null
      v.route = []
      return false
    }
    cars.drop(v, from, line.s[p]!)
    if (!cars.send(v, goal, () => {})) {
      return off()
    }
    const way = [from, ...v.route]
    off()
    if (from === to && line.s[q]! > line.s[p]!) {
      return false
    }
    const len = (i: number) =>
      (i === way.length - 1 ? line.s[q]! : net.lanes[way[i]!]!.t.length) - (i === 0 ? line.s[p]! : 0)
    const all = way.reduce((d, _, i) => d + len(i), 0)
    // A little ahead of an even pace: early is easier to put right than late.
    let left = all * Math.min(1, wait / Math.max(1, this.due(line, b.k, g) - this.due(line, b.k, g - 1))) * 0.95
    for (let i = way.length - 1; i >= 0; left -= len(i), i--) {
      if (left > len(i)) {
        continue
      }
      const l = net.lanes[way[i]!]!
      const s = (i === way.length - 1 ? line.s[q]! : l.t.length) - Math.max(0, left)
      if (
        l.turn ||
        s < v.len + 0.3 ||
        s > l.stopAt - 0.4 ||
        l.crossings.some((c) => s > c.from - 0.3 && s - v.len < c.to + 0.3) ||
        cars.on[l.id]!.some((u) => u.s > s - v.len - 4 && u.s - u.len < s + 2)
      ) {
        left = len(i) + 0.4
        if (i === 0) {
          return false
        }
        continue
      }
      b.g = g
      cars.drop(v, l.id, s)
      if (
        !cars.send(v, goal, () => {
          v.hold = Infinity
          b.at = true
          b.t = 0
          b.next = 0.6
        })
      ) {
        return off()
      }
      v.hold = 0
      return true
    }
    return false
  }
  /** Seconds until the next bus calls, for somebody who gets there in `later` seconds. */
  wait(line: Line, i: number, later: number) {
    let best = Infinity
    const t = this.clock + later
    for (const b of line.buses) {
      // They have the app: it knows how late each bus is running.
      const first = this.due(line, b.k, i) + Math.max(0, b.late)
      const m = Math.ceil((t - first) / line.loop)
      best = Math.min(best, first + m * line.loop - t)
    }
    return best
  }
  /** How long before `by` the last bus from i that is at j in time leaves. */
  before(line: Line, i: number, j: number, by: number) {
    const ride = this.ride(line, i, j)
    let best = Infinity
    for (const b of line.buses) {
      const first = this.due(line, b.k, i)
      const m = Math.floor((by - ride - first) / line.loop)
      best = Math.min(best, by - (first + m * line.loop))
    }
    return best
  }
  /** How late this line tends to be, as everybody who takes it knows. */
  tardy(line: Line) {
    if (this.time_ - (line.asked ?? -99) > 60) {
      line.asked = this.time_
      const l = line.late.slice(-120).sort((a, b) => a - b)
      line.tardy = l.length > 10 ? Math.min(45, Math.max(0, l[Math.floor(l.length * 0.88)]!)) : 22
    }
    return line.tardy ?? 22
  }
  private get time_() {
    return this.sim.time
  }
  ride(line: Line, i: number, j: number) {
    const n = line.stops.length
    return i === j ? line.loop : ((line.off[j]! - line.off[i]! + line.loop) % line.loop) + 1 + n * 0
  }

  /** Which spot on a platform is theirs: nobody else's as long as they wait. */
  spotOn(stop: number, a: Agent) {
    let n = a.id % 41
    const used = new Set<number>()
    for (const [id, k] of (this.spots[stop] ??= new Map())) {
      const o = this.sim.people[id]!
      if (id === a.id) {
        return k
      }
      if (o.trip?.legs.some((l) => l.kind === 'train' && l.from === stop)) {
        used.add(k)
      } else {
        this.spots[stop].delete(id)
      }
    }
    while (used.has(n)) {
      n++
    }
    this.spots[stop].set(a.id, n)
    return n
  }
  private readonly spots: Array<Map<number, number>> = []
  /** Where the n-th in the queue stands. */
  private readonly slots: Array<Array<{ s: number; deep: number }>> = []
  slot(stop: number, n: number) {
    const { net, map, M } = this.sim
    const s = map.stops[stop]!
    const w = net.walks[s.link]!
    w.t.at(s.linkS, p_)
    if (s.kind === 'train') {
      // All along the platform, back from the edge.
      const half = Math.min(w.t.length / 2 - 0.2, TRAIN * 0.42 * M)
      const u = ((n * 0.618) % 1) * 2 - 1
      const mid = Math.min(Math.max(s.linkS, half + 0.1), w.t.length - half - 0.1)
      const at = mid + u * half
      w.t.at(at, p_)
      const rail = must(this.rail, 'rail').t.nearest(p_.x, p_.y)
      const [tx, ty] = [p_.x, p_.y]
      must(this.rail, 'rail').t.at(rail.s, p_)
      const d = or(Math.hypot(p_.x - tx, p_.y - ty), 1)
      const [ox, oy] = [(tx - p_.x) / d, (ty - p_.y) / d]
      const back = (((n * 7) % 5) / 5) * Math.max(0, w.link.width / 2 - 0.12)
      return { x: tx + ox * back, y: ty + oy * back, z: w.t.at(at, p_).z, h: Math.atan2(-oy, -ox), link: s.link, s: at }
    }
    const lane = net.lanes[s.lane]!
    const q = lane.t.nearest(p_.x, p_.y)
    lane.t.at(q.s, p_)
    const [lx, ly, lx1, ly1] = [p_.x, p_.y, p_.dx, p_.dy]
    // Against the traffic, one behind the other, two abreast when it gets long.
    w.t.at(s.linkS, p_)
    const dir = p_.dx * lx1 + p_.dy * ly1 > 0 ? -1 : 1
    // Places to stand, the best first: along the kerb behind the sign, then beside it and in a second row.
    const list = (this.slots[stop] ??= (() => {
      const l: Array<{ s: number; deep: number; cost: number }> = []
      const rows = Math.max(1, Math.floor((w.link.width - 0.16) / 0.15) + 1)
      for (let k = 0; k < 40; k++) {
        for (const way of [dir, -dir]) {
          const at = s.linkS + way * (k * 0.17 + (way === dir ? 0 : 0.17))
          if (at > 0.06 && at < w.t.length - 0.06) {
            for (let r = 0; r < rows; r++) {
              l.push({ s: at, deep: r * 0.15, cost: k * 0.17 + (way === dir ? 0 : 0.9) + r * 1.6 })
            }
          }
        }
      }
      return l.sort((p, q) => p.cost - q.cost)
    })())
    const { s: at, deep } = list[n % Math.max(1, list.length)] ?? { s: s.linkS, deep: 0 }
    w.t.at(at, p_)
    const [ox, oy] = [lx - p_.x, ly - p_.y]
    const side = or(Math.sign(ox * -p_.dy + oy * p_.dx), 1)
    const off = w.link.width / 2 - 0.09 - deep
    return {
      x: p_.x - p_.dy * side * off,
      y: p_.y + p_.dx * side * off,
      z: p_.z,
      h: Math.atan2(-ly1, -lx1) + side * 0,
      link: s.link,
      s: at,
    }
  }
  join(a: Agent, stop: number, to: number) {
    const q = this.queue[stop]!
    // Everybody keeps the spot they took.
    let slot = 0
    while (q.some((r) => r.slot === slot)) {
      slot++
    }
    q.push({ a, to, slot })
    this.shuffle(stop)
  }
  leave(a: Agent) {
    this.queue.forEach((q, i) => {
      const k = q.findIndex((r) => r.a === a)
      if (k >= 0) {
        q.splice(k, 1)
        this.shuffle(i)
      }
    })
  }
  private shuffle(stop: number) {
    const { sim } = this
    const s = sim.map.stops[stop]!
    if (s.kind !== 'train') {
      const n = this.queue[stop]!.filter((r) => r.a.w).length
      if (n === 0) {
        sim.feet.rows.delete(s.link)
      } else {
        const [p, q] = [this.slot(stop, 0), this.slot(stop, Math.min(11, n - 1))]
        const w = sim.net.walks[s.link]!
        w.t.at(p.s, p_)
        sim.feet.rows.set(s.link, {
          from: Math.min(p.s, q.s),
          to: Math.max(p.s, q.s),
          edge: or(Math.sign((p.x - p_.x) * -p_.dy + (p.y - p_.y) * p_.dx), 1),
          deep: Math.min(w.link.width * 0.6, 0.16 * (1 + Math.floor((n - 1) / 12))),
        })
      }
    }
    this.queue[stop]!.forEach((r) => {
      if (!r.a.w) {
        return
      }
      const p = this.slot(stop, this.sim.map.stops[stop]!.kind === 'train' ? this.spotOn(stop, r.a) : r.slot)
      r.a.w.stand = { x: p.x, y: p.y, z: p.z, h: p.h, pose: 'queue' }
    })
  }
  private blocks(v: Vehicle) {
    const l = this.sim.cars.on[v.lane]!
    const u = l[l.indexOf(v) + 1]
    if (u && u.v < 0.2 * this.sim.M && v.s - v.len - u.s < 4 * this.sim.M) {
      return true
    }
    // Or at the junction behind, where there is no room to come through.
    return this.sim.cars.list.some((o) => o.state === 'lane' && o.still > 3 && o.route[1] === v.lane)
  }
  /** The doors of a bus: front to get on, back to get off. */
  private door(v: Vehicle, front: boolean) {
    const M = this.sim.M
    const along = (front ? 3.6 : -0.6) * M
    const off = v.wid / 2 + 0.25 * M
    return {
      x: v.x + Math.cos(v.h) * along + Math.sin(v.h) * off,
      y: v.y + Math.sin(v.h) * along - Math.cos(v.h) * off,
      z: v.z,
    }
  }
  step(dt: number) {
    const { sim } = this
    const { cars } = sim
    for (const line of this.lines) {
      for (const b of line.buses) {
        const n = line.stops.length
        if (b.v.state === 'off') {
          b.t -= dt
          if (b.t <= 0) {
            b.t = 2
            this.place(line, b)
          }
        }
        if (!b.at) {
          continue
        }
        b.t += dt
        b.next -= dt
        if (b.next > 0) {
          continue
        }
        const here = b.g % n
        const stop = line.stops[here]!.id
        const off = b.riders.findIndex((r) => r.to === stop)
        if (off >= 0) {
          const { a } = b.riders.splice(off, 1)[0]!
          b.v.riders = b.riders.map((r) => r.a.id)
          const d = this.door(b.v, false)
          sim.alight(a, d.x, d.y, d.z, b.v.h - Math.PI / 2)
          b.next = 0.4
          continue
        }
        const q = this.queue[stop]!
        const i = q.findIndex((r) => line.stops.some((s) => s.id === r.to) && r.a.w !== null)
        if (i >= 0 && b.riders.length + sim.steps(b) < ROOM && b.t < 16) {
          const r = q.splice(i, 1)[0]!
          this.shuffle(stop)
          const d = this.door(b.v, true)
          sim.board(
            r.a,
            d.x,
            d.y,
            d.z,
            () => {
              b.riders.push(r)
              b.v.riders.push(r.a.id)
              r.a.on = { kind: 'bus', v: b.v, line: line.id }
            },
            b,
          )
          b.next = 0.5
          continue
        }
        if (sim.steps(b) > 0 || b.t < 2.5) {
          continue
        }
        // Early: wait for the timetable, but not with a queue of cars behind.
        const early = this.due(line, b.k, b.g) - this.clock
        if (early > 0 && !(early < 20 && b.t > 7 && this.blocks(b.v))) {
          continue
        }
        b.late = this.clock - this.due(line, b.k, b.g)
        // Early, because somebody wanted to get by: take it slowly from here.
        b.v.temper = b.late < -20 ? 0.7 : b.late < -8 ? 0.85 : 1
        line.late.push(this.clock - this.due(line, b.k, b.g))
        if (line.late.length > 600) {
          line.late.shift()
        }
        const to = (b.g + 1) % n
        if (
          cars.send(b.v, { lane: line.stops[to]!.lane, s: line.s[to]!, kind: 'kerb', place: -1 }, () => {
            b.v.hold = Infinity
            b.at = true
            b.t = 0
            b.next = 0.6
          })
        ) {
          b.at = false
          b.v.hold = 0
          b.g++
        } else {
          b.next = 2
        }
      }
    }
    const r = this.rail
    if (!r) {
      return
    }
    const M = sim.M
    const half = (TRAIN / 2) * M
    for (const t of r.trains) {
      t.ps = t.s
      let [near, which] = [Infinity, -1]
      r.stops.forEach((q, i) => {
        const d = (((q.s + half - t.s) % r.loop) + r.loop) % r.loop
        if (d < near) {
          near = d
          which = i
        }
      })
      if (t.at >= 0) {
        t.wait += dt
        t.v = 0
        const st = r.stops[t.at]!.stop
        const door = (a: Agent, on = false) => {
          const w = sim.net.walks[st.link]!
          const p = this.slot(st.id, on ? this.spotOn(st.id, a) : a.id % 41)
          const q = r.t.nearest(p.x, p.y)
          r.t.at(q.s, p_)
          const d = or(Math.hypot(p.x - p_.x, p.y - p_.y), 1)
          const k = Math.min(0.36, d) / d
          return { x: p_.x + (p.x - p_.x) * k, y: p_.y + (p.y - p_.y) * k, z: w.t.at(p.s, p_).z, h: p.h + Math.PI }
        }
        for (let i = t.riders.length - 1; i >= 0; i--) {
          if (t.riders[i]!.to === st.id && t.wait > 0.5 + ((t.riders[i]!.a.id * 7) % 10) * 0.25) {
            const { a } = t.riders.splice(i, 1)[0]!
            const d = door(a)
            sim.alight(a, d.x, d.y, d.z, d.h)
          }
        }
        const q = this.queue[st.id]!
        if (t.wait > 3) {
          for (let i = q.length - 1; i >= 0; i--) {
            const e = q[i]!
            if (!e.a.w || t.wait > 14) {
              continue
            }
            q.splice(i, 1)
            const d = door(e.a, true)
            sim.board(
              e.a,
              d.x,
              d.y,
              d.z,
              () => {
                t.riders.push(e)
                e.a.on = { kind: 'train', t }
              },
              t,
            )
          }
        }
        if (t.wait > 8 && sim.steps(t) === 0 && !t.riders.some((q2) => q2.to === st.id)) {
          t.at = -1
          t.wait = 0
          t.s += 0.02
        }
        continue
      }
      // Not into the back of the one in front.
      let clear = Infinity
      for (const o of r.trains) {
        if (o !== t) {
          clear = Math.min(clear, ((((o.s - t.s) % r.loop) + r.loop) % r.loop) - TRAIN * M - 8)
        }
      }
      const stopIn = Math.min(near > 0.001 ? near : Infinity, Math.max(0, clear))
      const want = Math.min(FAST * M, Math.sqrt(2 * 1.3 * M * Math.max(0, stopIn)))
      t.v += Math.max(-1.9 * M * dt, Math.min(1.3 * M * dt, want - t.v))
      if (near < 0.06 || (near < 0.3 && t.v < 0.12)) {
        t.s = (t.s + near) % r.loop
        t.v = 0
        t.at = which
        t.wait = 0
      } else {
        t.s = (t.s + Math.max(0.02, t.v) * dt) % r.loop
      }
    }
  }
}
