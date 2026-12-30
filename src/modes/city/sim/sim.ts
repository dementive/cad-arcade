/** One second of moving about is one minute on the clock: a day is 24 minutes. See README. */
import { must, or } from '../../../core/must.ts'
import { atOnce, type Steps } from '../plan/pace.ts'
import type { Spot, StreetMap } from '../streets/streetmap.ts'
import { Cars, type Vehicle } from './cars.ts'
import {
  FLEX,
  type House,
  isStadium,
  type Item,
  type Loc,
  opening,
  type Person,
  provide,
  signpost,
  settle,
  type What,
} from './days.ts'
import { Feet, type Pose, type Walker } from './feet.ts'
import { clamp, Dice, hash, type Point, point } from './geom.ts'
import { Net, type Tree } from './net.ts'
import { clock, doing, due, short, travelling, type Way } from './say.ts'
import { type Train, Transit } from './transit.ts'
// oxlint-disable-next-line import/no-cycle -- the Sim and its plans and trips are one machine, split over files for reading
import { planDay } from './plans.ts'
import { parkingNear, findSpots, garage } from './parking.ts'
// oxlint-disable-next-line import/no-cycle -- the Sim and its plans and trips are one machine, split over files for reading
import { seatOf, freeSeat, depart, change, route } from './trips.ts'
import { errands, round } from './rounds.ts'
import { freeTaxi, callTaxi, ride } from './taxis.ts'
export const HOUR = 60

/** Somewhere to stand, and where that joins the pavements. */
export type { Loc }
export type Mode = 'walk' | 'drive' | 'lift' | 'cycle' | 'bus' | 'train' | 'taxi'
export interface Option {
  mode: Mode
  secs: number
  /** On empty streets. */ raw?: number | undefined
  feel: number
  /** Set by a timetable, so no guessing about the traffic. */ timed?: boolean | undefined
  line?: number | undefined
  from?: number | undefined
  to?: number | undefined
  place?: number | undefined
  /** Until it comes, once at the stop. */ wait?: number | undefined
  /** Of the time, what is there only to be sure. */ pad?: number | undefined
}
export type Leg =
  | { kind: 'walk'; to: Loc; way: Way }
  | { kind: 'car'; v: Vehicle; drives: boolean; place: number; party: Array<number> }
  | { kind: 'taxi'; at: Loc }
  | { kind: 'bike'; lane: number; s: number; toLane: number; toS: number }
  | { kind: 'bus' | 'train'; from: number; to: number; line: number }
export interface Trip {
  item: Item
  to: number
  end: Loc
  legs: Array<Leg>
  mode: Mode
  began: number
  from: number
  due: number
  since: number
  loop: boolean
  /** Seconds it should take, as far as they know. */ guess: number
}
type On = { kind: 'bus'; v: Vehicle; line: number } | { kind: 'train'; t: Train } | { kind: 'car'; v: Vehicle } | null
export interface Agent extends Person {
  /** Which building they are in, or -1. */
  at: number
  /** What they are at just now: an item of the plan. */
  now: Item
  trip: Trip | null
  w: Walker | null
  on: On
  /** Out of doors, and where. */
  loc: Loc | null
  /** Waiting for the doorway to clear. */
  door: boolean
  homeAt: number
}
export interface Ride {
  v: Vehicle
  a: Agent
  state: 'come' | 'here' | 'go' | 'back'
  t: number
  pick: { lane: number; s: number }
  drop: { lane: number; s: number }
  place: number
}
export interface Round {
  v: Vehicle
  calls: Array<{ lane: number; s: number }>
  i: number
  t: number
  home: number
  hold: number
  kind: 'van' | 'lorry' | 'ambulance'
  from: number
  day: number
}
export interface Event {
  at: number
  what: 'match' | 'concert'
  from: number
  to: number
  day: number
}

const p_: Point = point()
/** Counts of what went oddly, by what it was. */
const noOdd = (): Record<string, number> => ({})
const NONE: Item = { from: 0, to: 0, what: 'home', at: -1, spot: -1, with: [], led: -1, leave: 0 }

/** At home, and then at home: that is one line of a plan. */
const once = <T extends { to: number; text: string; state: string }>(l: Array<T>): Array<T> =>
  l.reduce<Array<T>>((r, q) => {
    const p = r[r.length - 1]
    if (p && p.text === q.text) {
      r[r.length - 1] = { ...p, to: q.to, state: p.state === 'done' ? q.state : p.state }
    } else {
      r.push(q)
    }
    return r
  }, [])

/** The whole town, one tenth of a second at a time. Nothing in here knows how it is drawn. */
export class Sim {
  map: StreetMap
  M: number
  net!: Net
  cars!: Cars
  feet!: Feet
  transit!: Transit
  dice: Dice
  people: Array<Agent> = []
  houses: Array<House> = []
  /** Seconds since the start, for everything that moves. */
  time = 0
  /** Clock hours since the first midnight. */
  now = 0
  /** Day 0 is this day of the week, Monday 0. */
  dow = 4
  rain = false
  panic = 0
  /** Who is in each building, and how many of them are awake. */
  inside!: Int32Array
  awake!: Int32Array
  spots!: Array<Spot>
  taken!: Array<number>
  events: Array<Event> = []
  owner!: Int32Array
  holder = new Map<number, number>()
  doors: Array<{ a: Agent; go: (at: Loc) => void }> = []
  private boarding: Array<{ a: Agent; x: number; y: number; t: number; into: object | null; after: () => void }> = []
  taxis: Array<Vehicle> = []
  rides: Array<Ride> = []
  /** Waiting for room to set off by bicycle. */
  private readonly kerbside = new Map<Agent, { until: number; next: number }>()
  ranks = new Map<number, number>()
  rounds: Array<Round> = []
  private readonly bikes: Array<Vehicle> = []
  private slice = 0
  near: Array<Array<{ place: number; walk: number }>> = []
  private kerbs: Array<{ lane: number; s: number; at: Loc } | null | undefined> = []
  private shuts: Array<{ lanes: Array<number>; walks: Array<number>; until: number }> = []
  /** For the checks and the table: what happened. */
  log = {
    trips: new Map<string, number>(),
    late: new Array<{
      id: number
      day: number
      late: number
      what: What
      mode: Mode
      guess: number
      took: number
      meant: number
    }>(),
    odd: noOdd(),
  }
  private readonly seed: number
  private readonly how: {
    most?: number | undefined
    hour?: number | undefined
    dow?: number | undefined
    warm?: number | undefined
    later?: boolean | undefined
  }
  /** `later`: moved into with `settle`, a few at a time. */
  constructor(
    map: StreetMap,
    seed: number,
    how: {
      most?: number | undefined
      hour?: number | undefined
      dow?: number | undefined
      warm?: number | undefined
      later?: boolean | undefined
    } = {},
  ) {
    this.seed = seed
    this.how = how
    this.map = map
    this.M = map.metre
    this.dice = new Dice(seed)
    this.dow = how.dow ?? 4
    // Rush hours, before anybody has been out: these come from the town in `town.ts` after a few days.
    const busy = (base: number, peak: number) =>
      Float32Array.from(
        { length: 24 },
        (_, h) =>
          base +
          (peak - base) *
            ([0, 0, 0, 0, 0, 0.2, 0.7, 1, 1, 0.5, 0.1, 0, 0.1, 0.1, 0, 0.3, 0.5, 0.9, 1, 0.6, 0.3, 0.1, 0, 0][h] ?? 0),
      )
    this.habit = {
      walk: busy(1, 1.15),
      drive: busy(1.1, 1.9),
      lift: busy(1.1, 1.9),
      cycle: busy(1.05, 1.6),
      taxi: busy(1.2, 1.9),
      bus: busy(1.1, 1.6),
      train: busy(1, 1.1),
    }
    if (!how.later) {
      atOnce(this.settle())
    }
  }
  /** Everything there is, and everybody where they are at this hour. */
  *settle(): Steps {
    const { map, seed, how: options } = this
    yield* provide(map)
    yield
    yield* signpost(map)
    yield
    this.net = new Net(map, true)
    yield* this.net.lay()
    // Nothing opens onto a street past the end of it.
    const fit = (link: number, at: number) => clamp(at, 0.01, (this.net.walks[link]?.t.length ?? 1) - 0.01)
    for (const b of map.buildings) {
      b.door.s = fit(b.door.link, b.door.s)
    }
    for (const p of map.parking) {
      p.linkS = fit(p.link, p.linkS)
    }
    for (const q of map.stops) {
      q.linkS = fit(q.link, q.linkS)
    }
    this.cars = new Cars(this.net, seed)
    yield
    this.feet = new Feet(this.net, this.cars)
    yield* this.feet.measure()
    this.cars.elsewhere = (v) => this.elsewhere(v)
    // Nobody let them out: on foot, then.
    this.cars.gaveUp = (v) => {
      const a = this.people[v.owner]
      const [x, y, z, h] = [v.x, v.y, v.z, v.h]
      v.state = 'off'
      this.cars.leaveAll(v)
      this.dropLane(v)
      v.riders = []
      this.odd('left the bicycle')
      if (!a?.trip) {
        return
      }
      this.boarding = this.boarding.filter((b) => b.a !== a)
      if (!a.w) {
        a.on = null
        this.out(a, x, y, z, h)
      }
      this.instead(a)
    }
    this.inside = new Int32Array(map.buildings.length)
    this.awake = new Int32Array(map.buildings.length)
    this.owner = new Int32Array(map.parking.length).fill(-1)
    yield
    this.spots = map.spots && map.spots.length !== 0 ? map.spots : findSpots(this)
    this.taken = this.spots.map(() => 0)
    this.transit = new Transit(this)
    this.near = map.buildings.map(() => [])
    yield
    yield* parkingNear(this)
    const town = yield* settle(
      map,
      this.dice,
      (a, b, car) => this.reach(a, b, car),
      (a, b) => this.rides_(a, b),
      options.most ?? 3000,
    )
    yield
    this.houses = town.houses
    this.people = town.people.map((p) => ({
      ...p,
      pace: p.pace * this.M,
      at: p.home,
      now: NONE,
      trip: null,
      w: null,
      on: null,
      loc: null,
      door: false,
      homeAt: 0,
    }))
    yield
    yield* garage(this)
    yield
    yield* this.wake(options.hour ?? 17.2, options.warm ?? 50)
  }
  odd(what: string) {
    this.log.odd[what] = (this.log.odd[what] ?? 0) + 1
  }
  get hour() {
    return ((this.now % 24) + 24) % 24
  }
  get day() {
    return Math.floor(this.now / 24)
  }
  /** 0 is Monday. */
  weekday(day = this.day) {
    return (((day + this.dow) % 7) + 7) % 7
  }
  name(b: number) {
    return this.map.buildings[b]?.name ?? 'somewhere'
  }

  // -------------------------------------------------------------- places

  doorLoc(b: number): Loc {
    const d = this.map.buildings[b]!.door
    return { link: d.link, s: d.s, x: d.x, y: d.y, z: d.z }
  }
  private readonly faces: Array<number> = []
  /** Which way one looks when stepping out of a door. */
  facing(b: number) {
    return (this.faces[b] ??= (() => {
      const { footprint, door } = this.map.buildings[b]!
      let [best, h] = [Infinity, 0]
      footprint.forEach(([ax, ay], i) => {
        const [bx, by] = footprint[(i + 1) % footprint.length]!
        const long = or(Math.hypot(bx - ax, by - ay), 1)
        const t = clamp(((door.x - ax) * (bx - ax) + (door.y - ay) * (by - ay)) / (long * long), 0, 1)
        const d = Math.hypot(ax + (bx - ax) * t - door.x, ay + (by - ay) * t - door.y)
        // Anticlockwise: out is to the right.
        if (d < best - 1e-6) {
          best = d
          h = Math.atan2(-(bx - ax), by - ay)
        }
      })
      return h
    })())
  }
  /** How many can go through the door beside one another, to either side of the middle. */
  private wide(b: number) {
    const { room, use } = this.map.buildings[b]!
    return use === 'home' ? 0 : room > 160 ? 4 : room > 50 ? 2 : room > 20 ? 1 : 0
  }
  /** A free bit of doorstep, or null. Big places have wide doors. */
  private sill(b: number): Loc | null {
    const d = this.doorLoc(b)
    const wide = this.wide(b)
    if (this.feet.free(d.x, d.y, d.z)) {
      return d
    }
    if (wide === 0) {
      return null
    }
    const h = this.facing(b)
    for (let k = 1; k <= wide; k++) {
      for (const side of [-1, 1]) {
        const [x, y] = [d.x - Math.sin(h) * k * side * 0.15, d.y + Math.cos(h) * k * side * 0.15]
        if (this.feet.free(x, y, d.z)) {
          return { ...d, x, y }
        }
      }
    }
    return null
  }
  tree(l: Loc): Tree {
    return this.net.tree(l.link, l.s)
  }
  afoot(a: Loc, b: Loc) {
    return this.net.far(a.link, a.s, this.tree(b)) + Math.hypot(0.2, 0)
  }
  good = new Set<number>()
  seat(s: Spot, n: number): Loc & { h: number; pose: Pose } {
    const { M } = this
    if (s.kind === 'bench') {
      const u = (n - (s.seats - 1) / 2) * 0.62 * M
      return {
        link: s.link,
        s: s.linkS,
        x: s.x - Math.sin(s.heading) * u,
        y: s.y + Math.cos(s.heading) * u,
        z: s.z,
        h: s.heading,
        pose: 'sit',
      }
    }
    const a = (n / Math.max(2, s.seats)) * Math.PI * 2 + s.id
    const r = (s.kind === 'play' ? 1.7 : s.kind === 'table' ? 0.62 : 0.5) * M
    return {
      link: s.link,
      s: s.linkS,
      x: s.x + Math.cos(a) * r,
      y: s.y + Math.sin(a) * r,
      z: s.z,
      h: a + Math.PI,
      pose: s.kind === 'play' ? 'play' : s.kind === 'table' ? 'sit' : 'talk',
    }
  }
  /** Where a taxi or a bicycle can pull up for a door. */
  kerbOf(b: number) {
    const old = this.kerbs[b]
    if (old !== undefined) {
      return old
    }
    const { net, cars, map, M } = this
    const d = map.buildings[b]!.door
    let best: { lane: number; s: number; at: Loc } | null = null
    const near = net.lanes
      .filter((l) => !l.turn && l.ok)
      .map((l) => {
        const p = l.t.p
        const m = (l.t.n >> 1) * 3
        return Math.hypot(p[m]! - d.x, p[m + 1]! - d.y) > l.t.length / 2 + 14 * M
          ? null
          : { l, ...l.t.nearest(d.x, d.y, d.z) }
      })
      .filter((q) => q && q.d < 14 * M)
      .sort((a, q) => must(a, 'a').d - must(q, 'q').d)
    for (const q of near) {
      const s = cars.kerb(must(q, 'q').l.id, must(q, 'q').s)
      if (s < 0) {
        continue
      }
      must(q, 'q').l.t.at(s - 2.4 * M, p_)
      const w = net.nearWalk(
        p_.x + p_.dy * 0.6,
        p_.y - p_.dx * 0.6,
        p_.z,
        (o) => ['pavement', 'square', 'path', 'platform'].includes(o.link.kind) && net.inTown(o.id),
      )
      if (w.id < 0 || w.d > 1.6) {
        continue
      }
      const W = net.walks[w.id]!.t.at(w.s, point())
      best = { lane: must(q, 'q').l.id, s, at: { link: w.id, s: w.s, x: W.x, y: W.y, z: W.z } }
      break
    }
    this.kerbs[b] = best
    return best
  }

  // -------------------------------------------------------------- ways to get there

  private readonly reachList = new Map<number, number>()
  /** Hours from door to door for somebody ordinary with a car. */
  reach(a: number, b: number, car = true) {
    if (a === b) {
      return 0
    }
    const k = (a * 4096 + b) * 2 + (car ? 1 : 0)
    let v = this.reachList.get(k)
    if (v === undefined) {
      v =
        Math.min(
          ...this.ways(
            this.doorLoc(a),
            a,
            this.doorLoc(b),
            b,
            { pace: 1.75 * this.M, car: car && this.near[a]!.length > 0, bike: false, taxi: false, id: 0, age: 30 },
            true,
            14,
          ).map((o) => o.secs),
          Infinity,
        ) / HOUR
      this.reachList.set(k, v)
    }
    return v
  }
  /** Would somebody without a car go by bus or train? */
  private rides_(a: number, b: number) {
    const l = this.ways(
      this.doorLoc(a),
      a,
      this.doorLoc(b),
      b,
      { pace: 1.75 * this.M, car: false, bike: false, taxi: false, id: 0, age: 30 },
      true,
      8,
    )
    if (l.length === 0) {
      return ''
    }
    return l.reduce((p, q) => (q.feel < p.feel ? q : p)).mode
  }
  private readonly days_ = new Map<number, Array<number>>()
  /** Cafes, shops and friends worth a train ride from here. */
  outings(home: number) {
    const old = this.days_.get(home)
    if (old) {
      return old
    }
    const out: Array<number> = []
    if ((this.transit.rail?.stops.length ?? 0) > 1 && this.net.inTown(this.map.buildings[home]!.door.link)) {
      const list = this.map.buildings.filter(
        (b) =>
          (b.use === 'cafe' || b.use === 'shop' || (b.use === 'home' && b.id % 3 === 0)) &&
          this.net.inTown(b.door.link),
      )
      for (let k = 0; k < Math.min(60, list.length) && out.length < 6; k++) {
        const b = list[Math.floor(hash(home, k + 7) * list.length)]!
        if (!out.includes(b.id) && this.rides_(home, b.id) === 'train') {
          out.push(b.id)
        }
      }
    }
    this.days_.set(home, out)
    return out
  }
  /** How far each stop is from somewhere on foot. */
  private readonly stopsNear = new Map<string, Array<{ stop: number; d: number }>>()
  private toStops(l: Loc) {
    const key = `${l.link}:${Math.round(l.s * 2)}`
    let r = this.stopsNear.get(key)
    if (!r) {
      const { net, map } = this
      r = []
      const t = this.tree(l)
      for (const s of map.stops) {
        const d = net.inTown(s.link) ? net.far(s.link, s.linkS, t) : Infinity
        if (d < (s.kind === 'train' ? 70 : 34)) {
          r.push({ stop: s.id, d })
        }
      }
      r.sort((p, q) => p.d - q.d)
      r = [
        ...r.filter((q) => map.stops[q.stop]!.kind === 'bus').slice(0, 5),
        ...r.filter((q) => map.stops[q.stop]!.kind === 'train').slice(0, 2),
      ]
      this.stopsNear.set(key, r)
    }
    return r
  }
  /** How much longer than on empty streets it has been taking, by hour and means: everybody knows this from doing it every day. */
  habit: Record<Mode, Float32Array>
  private usual(mode: Mode, hour: number) {
    return this.habit[mode][Math.floor(((hour % 24) + 24) % 24)]!
  }
  private learn(t: Trip) {
    if (t.guess < 5 || t.guess > 1e6) {
      return
    }
    const h = this.habit[t.mode]
    const k = Math.floor(this.hour)
    const r = clamp(((this.now - t.began) * HOUR) / t.guess, 0.7, 4)
    // Remembers the bad days better than the good ones.
    h[k]! += (r - h[k]!) * (r > h[k]! ? 0.1 : 0.03)
  }
  ways(
    from: Loc,
    fromB: number,
    to: Loc,
    toB: number,
    who: {
      pace: number
      car: boolean
      bike: boolean
      taxi: boolean
      id: number
      age: number
      place?: number | undefined
    },
    plan: boolean,
    hour = this.hour,
    by = 0,
  ): Array<Option> {
    const list = this.options(from, fromB, to, toB, who, plan, by)
    for (const o of list) {
      o.raw = o.secs
      if (o.timed) {
        continue
      }
      const more = o.secs * (this.usual(o.mode, hour) - 1)
      o.secs += more
      o.feel += more
    }
    return list
  }
  private options(
    from: Loc,
    fromB: number,
    to: Loc,
    toB: number,
    who: {
      pace: number
      car: boolean
      bike: boolean
      taxi: boolean
      id: number
      age: number
      place?: number | undefined
    },
    plan: boolean,
    by = 0,
  ): Array<Option> {
    const { net, transit, M } = this
    const out: Array<Option> = []
    const d = this.afoot(from, to)
    if (!Number.isFinite(d)) {
      return out
    }
    const own = (m: number) => (hash(who.id, m) - 0.5) * 16
    const walk = d / who.pace
    out.push({
      mode: 'walk',
      secs: walk + 2,
      feel: walk * (this.rain ? 1.5 : 1) + Math.max(0, walk - 30) * 2.2 + own(1),
    })
    if (walk < 14) {
      return out
    }
    const rise = Math.abs(from.z - to.z)
    if (who.car && toB >= 0) {
      // From where the car stands, and to a place that is likely to be free.
      const stood = who.place ?? -1
      const some = (b: number) => {
        const l = this.near[b]
        return l?.[Math.min(l.length - 1, plan ? 5 : 0)]
      }
      const kept = stood >= 0 ? this.map.parking[stood] : null
      const p = kept ? { place: stood, walk: this.net.far(kept.link, kept.linkS, this.tree(from)) } : some(fromB)
      const free = plan || !kept ? -1 : this.freeNear(toB, this.cars.list[this.cars.parked[stood]!])
      if (p) {
        const P = this.map.parking[p.place]!
        // The place that gets them there soonest: across the street may be the long way round.
        const list =
          plan || !kept
            ? this.near[toB]!.filter((l) => l.place !== p.place)
                .slice(plan ? 2 : 0, 12)
                .filter((_, i) => !plan || i % 3 === 0)
            : this.near[toB]!.filter((l) => l.place === free || this.open(l.place, this.cars.parked[stood]!)).slice(
                0,
                8,
              )
        let [best, q] = [Infinity, null as { place: number; walk: number } | null]
        for (const l of list.length !== 0 ? list : this.near[toB]!.slice(0, 1)) {
          const Q = this.map.parking[l.place]!
          const t = net.between(P.lane, P.s, Q.lane, Q.s) * 1.15 + l.walk / who.pace
          if (t < best) {
            best = t
            q = l
          }
        }
        const secs = best + p.walk / who.pace + 24
        if (q && Number.isFinite(secs)) {
          out.push({ mode: 'drive', secs, feel: secs - 4 + own(2), place: q.place })
        }
      }
    }
    if ((who.bike || who.taxi) && fromB >= 0 && toB >= 0) {
      const [a, b] = [this.kerbOf(fromB), this.kerbOf(toB)]
      if (a && b) {
        const t = net.between(a.lane, a.s, b.lane, b.s)
        // And the walk to where one can get on, and from where one gets off.
        const foot =
          (net.far(a.at.link, a.at.s, this.tree(from)) + net.far(b.at.link, b.at.s, this.tree(to))) / who.pace
        if (t > 0 && Number.isFinite(t) && foot < 90) {
          if (who.bike && rise < 4) {
            out.push({
              mode: 'cycle',
              secs: t * 1.75 + 14 + foot,
              feel: t * 1.75 * (this.rain ? 2 : 1) + 12 + foot + own(3),
            })
          }
          const cab = who.taxi ? freeTaxi(this, from) : null
          const come = cab !== null && cab.lane >= 0 ? net.between(cab.lane, cab.s, a.lane, a.s) * 1.3 + 14 : 34
          if (who.taxi && come < 200) {
            out.push({
              mode: 'taxi',
              secs: t * 1.3 + 18 + come + foot,
              feel: t * 1.3 + 18 + come + foot + (who.age > 72 || this.rain ? 12 : 34) + own(4),
            })
          }
        }
      }
    }
    const [A, B] = [this.toStops(from), this.toStops(to)]
    for (const a of A) {
      for (const b of B) {
        if (a.stop === b.stop) {
          continue
        }
        const [s, e] = [this.map.stops[a.stop]!, this.map.stops[b.stop]!]
        if (s.kind !== e.kind) {
          continue
        }
        const foot = (a.d + b.d) / who.pace
        if (s.kind === 'train') {
          const r = transit.rail
          if (!r) {
            continue
          }
          const [i, j] = [r.stops.findIndex((q) => q.stop.id === s.id), r.stops.findIndex((q) => q.stop.id === e.id)]
          if (i < 0 || j < 0) {
            continue
          }
          const ride = ((r.stops[j]!.s - r.stops[i]!.s + r.loop) % r.loop) / (28 * M) + 16
          const wait = (r.lap / r.trains.length) * (by !== 0 ? 1.15 : plan ? 0.65 : 0.5)
          const secs = foot + wait + ride + 4
          const pad = by !== 0 ? (r.lap / r.trains.length) * 0.65 : 0
          out.push({ mode: 'train', secs, pad, feel: secs - pad - 40 + own(5), from: s.id, to: e.id, line: -1 })
        } else {
          for (const line of transit.lines) {
            const [i, j] = [line.stops.indexOf(s), line.stops.indexOf(e)]
            if (i < 0 || j < 0) {
              continue
            }
            if (by !== 0) {
              // Which bus to catch, to be there by then: on the platform a little before it, and a little slack at the other end.
              const secs =
                transit.before(line, i, j, by * HOUR - b.d / who.pace - 8 - transit.tardy(line)) +
                (a.d + b.d) / who.pace +
                8 +
                7 +
                transit.tardy(line)
              out.push({
                mode: 'bus',
                secs,
                timed: true,
                feel: foot + transit.ride(line, i, j) + 20 + own(6),
                from: s.id,
                to: e.id,
                line: line.id,
              })
              continue
            }
            const wait = plan ? (line.loop / line.buses.length) * 0.6 : transit.wait(line, i, a.d / who.pace)
            const secs = foot + wait + transit.ride(line, i, j) + 5
            out.push({
              mode: 'bus',
              secs,
              wait,
              feel: secs - 10 - (plan ? wait * 0.35 : 0) + own(6),
              from: s.id,
              to: e.id,
              line: line.id,
            })
          }
        }
      }
    }
    // Nobody spends all evening on a train to get somewhere they could have walked to.
    const legs = out.find((o) => o.mode === 'walk')
    if (legs) {
      return out.filter((o) => (o.mode !== 'bus' && o.mode !== 'train') || o.secs - (o.pad ?? 0) < legs.secs * 1.5 + 25)
    }
    return out
  }
  goalAt(place: number, v: Vehicle) {
    const p = this.map.parking[place]!
    const m = this.cars.swing(p, v)
    return m && { lane: p.lane, s: m.s, kind: 'place' as const, place }
  }
  /** A free place near a door. */
  freeNear(b: number, v: Vehicle | undefined, not = -1) {
    if (v === undefined) {
      return -1
    }
    for (const q of this.near[b]!) {
      if (
        q.place !== not &&
        this.cars.parked[q.place]! < 0 &&
        (this.owner[q.place]! < 0 || this.owner[q.place] === v.owner) &&
        this.cars.swing(this.map.parking[q.place]!, v)
      ) {
        return q.place
      }
    }
    return -1
  }
  private open(place: number, v: number) {
    return (
      this.cars.parked[place]! < 0 &&
      (this.owner[place]! < 0 || (v >= 0 && this.owner[place] === this.cars.list[v]!.owner))
    )
  }
  carDoor(v: Vehicle, n: number) {
    const { M } = this
    let side = n % 2 !== 0 ? 1 : -1
    if (v.place >= 0) {
      const p = this.map.parking[v.place]!
      this.net.walks[p.link]!.t.at(p.linkS, p_)
      const cross = Math.cos(v.h) * (p_.y - v.y) - Math.sin(v.h) * (p_.x - v.x)
      if (Math.abs(cross) > v.wid * 0.7) {
        side = Math.sign(cross)
      }
    } else {
      side = -1
    }
    const off = v.wid / 2 + 0.3 * M
    const along = (0.5 - (n >> 1) * 0.9) * M
    return {
      x: v.x + Math.cos(v.h) * along - Math.sin(v.h) * off * side,
      y: v.y + Math.sin(v.h) * along + Math.cos(v.h) * off * side,
      z: v.z,
      h: v.h + (side * Math.PI) / 2,
    }
  }

  // -------------------------------------------------------------- in and out

  /** Walk up to a door of something and get in. */
  /** How many are on the step of this bus or train. */
  steps(into: object) {
    let n = 0
    for (const b of this.boarding) {
      if (b.into === into) {
        n++
      }
    }
    return n
  }
  board(a: Agent, x: number, y: number, z: number, then: () => void, into: object | null = null) {
    if (!a.w) {
      then()
      return
    }
    a.w.segs = []
    a.w.stand = { x, y, z, h: Math.atan2(y - a.w.y, x - a.w.x), pose: 'stand' }
    this.boarding.push({ a, x, y, t: 0, into, after: then })
  }
  /** Get out of something, and carry on. */
  alight(a: Agent, x: number, y: number, z: number, h: number) {
    a.on = null
    this.out(a, x, y, z, h)
    this.next(a)
  }
  out(a: Agent, x: number, y: number, z: number, h: number) {
    const w = this.feet.add(a.id, x, y, z, a.pace, a.side)
    w.h = w.ph = h
    a.w = w
    return w
  }
  /** Those who just went in somewhere, and which way: whoever draws them lets them take the last step. */
  left: Array<{ w: Walker; h: number }> = []
  gone(a: Agent, h = a.w?.h ?? 0) {
    if (a.w) {
      if (this.left.length > 80) {
        this.left.length = 0
      }
      this.left.push({ w: a.w, h })
      a.w.gone = true
      a.w.segs = []
      a.w.stand = null
      a.w = null
    }
  }
  private enter(a: Agent, b: number) {
    this.gone(a, this.facing(b) + Math.PI)
    a.at = b
    a.loc = null
    a.on = null
    a.door = false
    this.inside[b]!++
    if (a.now.what !== 'sleep') {
      this.awake[b]!++
    }
    if (b === a.home) {
      a.homeAt = this.now
    }
  }
  quit(a: Agent) {
    if (a.at < 0) {
      return
    }
    this.inside[a.at]!--
    if (a.now.what !== 'sleep') {
      this.awake[a.at]!--
    }
  }
  here(a: Agent): Loc {
    return a.at >= 0
      ? this.doorLoc(a.at)
      : a.w
        ? { ...this.linkAt(a), x: a.w.x, y: a.w.y, z: a.w.z }
        : (a.loc ?? this.doorLoc(a.home))
  }
  linkAt(a: Agent) {
    const w = must(a.w, 'w')
    const q = w.segs[w.i]
    if (q && q.link >= 0 && this.net.walks[q.link]!.link.kind !== 'crossing') {
      return { link: q.link, s: w.s }
    }
    if (a.loc && Math.hypot(a.loc.x - w.x, a.loc.y - w.y) < 1) {
      return { link: a.loc.link, s: a.loc.s }
    }
    const n = this.net.nearWalk(
      w.x,
      w.y,
      w.z,
      (o) => o.link.kind !== 'crossing' && o.link.kind !== 'lift' && this.net.inTown(o.id),
    )
    return { link: n.id, s: n.s }
  }

  // -------------------------------------------------------------- setting off

  /** Everything needed to know how to travel. */
  who(a: Agent) {
    return { pace: a.pace, car: false, bike: a.cycles, taxi: a.age > 17, id: a.id, age: a.age }
  }
  carFor(a: Agent) {
    const h = this.houses[a.house]!
    if (h.car < 0 || !a.drives) {
      return null
    }
    const v = this.cars.list[h.car]!
    const holder = this.holder.get(v.id) ?? -1
    if (v.state !== 'parked' || (holder >= 0 && holder !== a.id)) {
      return null
    }
    return v
  }
  /** Where an item of the plan is. */
  place(a: Agent, item: Item): { loc: Loc; pose?: { h: number; pose: Pose } } {
    const own = item.loc
    if (own) {
      return { loc: own, pose: { h: own.h, pose: 'watch' } }
    }
    if (item.spot >= 0) {
      const s = this.seat(this.spots[item.spot]!, Math.max(0, seatOf(this, a, item)))
      return { loc: s, pose: { h: s.h, pose: s.pose } }
    }
    const b = item.at >= 0 ? item.at : a.home
    const d = this.doorLoc(b)
    const wide = this.wide(b)
    if (wide !== 0) {
      const h = this.facing(b)
      this.net.walks[d.link]!.t.at(d.s, p_)
      let u = ((a.id % (wide * 2 + 1)) - wide) * 0.15
      d.x -= Math.sin(h) * u
      d.y += Math.cos(h) * u
      u *= or(Math.sign(-Math.sin(h) * p_.dx + Math.cos(h) * p_.dy), 1)
      d.s = clamp(d.s + u, 0.02, this.net.walks[d.link]!.t.length - 0.02)
    }
    return { loc: d }
  }
  seats = new Map<string, number>()
  /** The next leg of the journey, or the end of it. */
  next(a: Agent, first = false) {
    const t = a.trip
    if (!t) {
      return
    }
    if (!first) {
      t.legs.shift()
    }
    t.since = this.time
    const leg = t.legs[0]
    if (!leg) {
      this.arrive(a)
      return
    }
    if (leg.kind === 'walk') {
      const segs = route(this, a, leg.to)
      if (!segs) {
        this.odd('no way on foot')
        must(a.w, 'w').x = leg.to.x
        must(a.w, 'w').y = leg.to.y
        must(a.w, 'w').z = leg.to.z
        this.next(a)
        return
      }
      const w = must(a.w, 'w')
      if (must(a.trip, 'trip').item.what === 'jog') {
        w.pace = a.pace * 1.75
      }
      this.feet.go(
        w,
        segs,
        () => {
          a.loc = leg.to
          this.next(a)
        },
        leg.way === 'tostop' ? 1 : leg.way === 'tostation' ? 0.6 : 0,
      )
      return
    }
    const w = must(a.w, 'w')
    w.lead = null
    w.beside = 0
    w.stand = { x: w.x, y: w.y, z: w.z, h: w.h, pose: 'stand' }
    if (leg.kind === 'car') {
      const d = this.carDoor(leg.v, leg.drives ? 0 : 1 + leg.v.riders.length)
      this.board(a, d.x, d.y, d.z, () => {
        this.gone(a)
        a.on = { kind: 'car', v: leg.v }
        leg.v.riders.push(a.id)
        this.tryDrive(leg.v)
      })
    } else if (leg.kind === 'bus' || leg.kind === 'train') {
      w.stand.pose = 'queue'
      this.transit.join(a, leg.from, leg.to)
    } else if (leg.kind === 'bike') {
      const v = this.bikes.find((b) => b.state === 'off') ?? this.cars.make('bike', 'bike')
      if (!this.bikes.includes(v)) {
        this.bikes.push(v)
      }
      v.owner = a.id
      const L = this.net.lanes[leg.lane]!
      // Behind anybody else who is about to set off from here, and outside the parked cars.
      let at = leg.s - 2.4 * this.M
      L.t.at(at, p_)
      const busy = () =>
        this.cars.busyAt(p_.x, p_.y, 9 * this.M) ||
        this.cars.on[leg.lane]!.some(
          (u) => u.kind !== 'car' && u.kind !== 'bike' && u.s > at - 14 * this.M && u.s < at + 13 * this.M,
        ) ||
        this.bikes.some(
          (u) =>
            u !== v && (u.state === 'wait' || u.state === 'move') && Math.hypot(u.x - p_.x, u.y - p_.y) < 7.5 * this.M,
        )
      for (let i = 0; i < 2 && at > 4.6 * this.M && busy(); i++) {
        at -= 2.4 * this.M
        L.t.at(at, p_)
      }
      // No room: wait on the pavement for a moment, bicycle in hand, and look again.
      if (busy()) {
        if (!this.kerbside.has(a)) {
          this.kerbside.set(a, { until: this.time + 30, next: 0 })
        }
        const k = must(this.kerbside.get(a))
        if (this.time > k.until) {
          this.kerbside.delete(a)
          this.instead(a)
          return
        }
        k.next = this.time + 1.5
        w.segs = []
        w.stand = { x: w.x, y: w.y, z: w.z, h: w.h, pose: 'stand' }
        return
      }
      this.kerbside.delete(a)
      const near = L.t.nearest(w.x, w.y)
      L.t.at(at, p_)
      const lat = this.cars.beside(leg.lane, at - 1.2 * this.M, at + 5 * this.M)
        ? 1.42 * this.M
        : Math.min(near.d * 0.92, 6 * this.M)
      const [x, y] = [p_.x + p_.dy * lat, p_.y - p_.dx * lat]
      const ok = this.cars.launch(
        v,
        leg.lane,
        at,
        x,
        y,
        p_.z,
        { lane: leg.toLane, s: leg.toS, kind: 'kerb', place: -1 },
        () => {
          const z = v.z
          v.state = 'off'
          this.cars.leaveAll(v)
          this.dropLane(v)
          v.riders = []
          a.on = null
          const h = v.h
          this.out(a, v.x + Math.sin(h) * 0.05, v.y - Math.cos(h) * 0.05, z, h - Math.PI / 2).bike = true
          this.next(a)
        },
      )
      if (!ok) {
        this.odd('nowhere to ride')
        this.instead(a)
        return
      }
      // It stands at the kerb until they are on it.
      this.board(a, x, y, p_.z, () => {
        this.gone(a)
        a.on = { kind: 'car', v }
        v.riders = [a.id]
      })
    } else {
      callTaxi(this, a)
    }
  }
  private dropLane(v: Vehicle) {
    v.lane = -1
    v.goal = null
    v.route = []
    v.z = -999
  }
  /** That did not work: walk, or whatever else there is. */
  instead(a: Agent) {
    const t = must(a.trip, 'trip')
    t.mode = 'walk'
    t.legs = [{ kind: 'walk', to: t.end, way: 'walk' }]
    this.next(a, true)
  }
  private tryDrive(v: Vehicle) {
    const driver = v.riders
      .map((i) => this.people[i]!)
      .find((p) => {
        const l = p.trip?.legs[0]
        return l?.kind === 'car' && l.drives
      })
    if (!driver) {
      return
    }
    const leg = must(driver.trip, 'trip').legs[0]
    if (leg?.kind !== 'car') {
      return
    }
    if (
      leg.party.some((i) => {
        const p = this.people[i]!
        const l = p.trip?.legs.find((q) => q.kind === 'car')
        return l?.kind === 'car' && l.v === v && !v.riders.includes(i)
      })
    ) {
      return
    }
    const goal = leg.place >= 0 ? this.goalAt(leg.place, v) : null
    if (goal && leg.place !== v.place && this.cars.send(v, goal, () => this.parkedUp(v))) {
      return
    }
    if (leg.place !== v.place) {
      this.odd('no way by car')
    }
    if (leg.place >= 0 && leg.place !== v.place && this.cars.parked[leg.place] === v.id) {
      this.cars.parked[leg.place] = -1
    }
    this.holder.delete(v.id)
    const all = v.riders.splice(0).map((i) => this.people[i]!)
    all.forEach((p, i) => {
      const d = this.carDoor(v, i)
      p.on = null
      this.out(p, d.x, d.y, d.z, d.h)
      this.instead(p)
    })
  }
  private parkedUp(v: Vehicle) {
    const h = this.houses[v.owner]!
    if (v.place === h.place) {
      this.holder.delete(v.id)
    }
    v.riders.splice(0).forEach((i, n) => {
      const p = this.people[i]!
      const d = this.carDoor(v, n)
      this.alight(p, d.x, d.y, d.z, d.h)
    })
  }
  /** The place was taken after all, or there was no room to swing. */
  private elsewhere(v: Vehicle) {
    const g = v.goal
    if (g?.kind !== 'place') {
      return
    }
    const h = v.use === 'private' ? this.houses[v.owner] : null
    const driver = v.riders.length !== 0 ? this.people[v.riders[0]!] : null
    let place = g.place
    if (h && driver?.trip && driver.trip.to >= 0 && g.place !== h.place && v.tries < 4) {
      const q = this.freeNear(driver.trip.to, v, g.place)
      if (q >= 0) {
        place = q
      }
    }
    // Twice was enough: the nearest one that is really free.
    if (place === g.place && v.tries >= 2) {
      const here = v.lane >= 0 ? v.lane : g.lane
      const near = [...this.good]
        .filter((p) => p !== g.place && this.map.parking[p]!.building < 0 && this.open(p, v.id))
        .map((p) => ({ p, d: this.net.between(here, v.s, this.map.parking[p]!.lane, this.map.parking[p]!.s) }))
        .filter((q) => Number.isFinite(q.d))
        .sort((p, q) => p.d - q.d)
      const o = near.find((q) => q.d > 6 && this.cars.swing(this.map.parking[q.p]!, v) !== null)
      if (o) {
        place = o.p
      }
    }
    const goal = this.goalAt(place, v)
    const tries = v.tries + 1
    if (goal && this.cars.send(v, goal, v.arrived)) {
      if (place !== g.place) {
        if (this.cars.parked[g.place] === v.id) {
          this.cars.parked[g.place] = -1
        }
        this.cars.parked[place] = v.id
      }
      v.tries = tries
      // Round the block, when it is the same one again.
      this.odd('drove round again')
    }
  }

  /** There. */
  private arrive(a: Agent) {
    const t = must(a.trip, 'trip')
    a.trip = null
    const it = t.item
    if (!t.loop) {
      this.learn(t)
    }
    if (!FLEX.has(it.what)) {
      const late = (this.now - it.from) * 60
      this.log.late.push({
        id: a.id,
        day: this.day,
        late,
        what: it.what,
        mode: t.mode,
        guess: t.guess,
        took: (this.now - t.began) * 60,
        meant: (t.began - it.leave) * 60,
      })
      a.slack = clamp(a.slack + (late > 0 ? late / 60 : -0.01), 0, 1.6)
    }
    if (it.spot >= 0 || it.loc !== undefined) {
      const p = this.place(a, it)
      a.loc = p.loc
      must(a.w, 'w').stand = {
        x: p.loc.x,
        y: p.loc.y,
        z: p.loc.z,
        h: must(p.pose, 'pose').h,
        pose: must(p.pose, 'pose').pose,
      }
      must(a.w, 'w').lead = null
      return
    }
    this.enter(a, t.to >= 0 ? t.to : a.home)
    // Back with the dog: from now on they are simply at home.
    if (t.loop) {
      const next = a.plan[a.k + 1]
      const rest: Item = {
        from: this.now,
        to: next?.from ?? it.to,
        what: 'home',
        at: a.home,
        spot: -1,
        with: [],
        led: -1,
        leave: this.now,
      }
      it.to = this.now
      a.plan.splice(a.k + 1, 0, rest)
      a.k++
      change(this, a, rest)
    }
  }

  // -------------------------------------------------------------- the day ahead

  private byUse(use: string) {
    return this.map.buildings.filter((b) => b.use === use && this.net.inTown(b.door.link))
  }
  /** A place of some kind, not too far from here, open then. */
  private views: Array<{ name: string; loc: Loc; x: number; y: number }> | null = null
  /** Where there is something to see from the pavement: what the town is proud of, and its arcades. */
  seen() {
    if (this.views) {
      return this.views
    }
    const { map, net } = this
    const out: NonNullable<Sim['views']> = []
    const walks = (l: { link: { kind: string; hung?: boolean | undefined } }) =>
      l.link.kind === 'pavement' || l.link.kind === 'path'
    for (const q of map.sights ?? []) {
      if (/school|farm|phase|dept|atelier|museum/i.test(q.name) || map.buildings.some((b) => b.name === q.name)) {
        continue
      }
      const w = net.nearWalk(q.x, q.y, q.z, walks)
      if (w.id < 0 || !net.inTown(w.id) || w.d > q.r + 2.2) {
        continue
      }
      net.walks[w.id]!.t.at(w.s, p_)
      if (q.z - p_.z > -1.2 && q.z - p_.z < (/gallery/i.test(q.name) ? 7 : 1.2)) {
        out.push({ name: q.name, loc: { link: w.id, s: w.s, x: p_.x, y: p_.y, z: p_.z }, x: q.x, y: q.y })
      }
    }
    // One for each arcade, half way along it.
    const rows = new Map<string, Array<StreetMap['buildings'][number]>>()
    for (const b of map.buildings) {
      if (/arcade$/i.test(b.name)) {
        const k = `${b.name.replace(/^\d+ /, '')}.${b.footprint.length !== 0 ? Math.round(b.z) : 0}.${Math.round(b.door.y / 12)}.${Math.round(b.door.x / 40)}`
        rows.set(k, [...(rows.get(k) ?? []), b])
      }
    }
    for (const [k, l] of rows) {
      const b = l[l.length >> 1]!
      if (net.inTown(b.door.link)) {
        const loc = this.doorLoc(b.id)
        net.walks[loc.link]!.t.at(loc.s, p_)
        out.push({ name: k.split('.')[0]!, loc: { ...loc, x: p_.x, y: p_.y, z: p_.z }, x: b.door.x, y: b.door.y })
      }
    }
    return (this.views = out)
  }
  pick(use: Array<string>, from: number, at: number, most: number, ok: (b: number) => boolean = () => true): number {
    const list = (this.uses[use.join()] ??= use.flatMap((u) => this.byUse(u)).map((b) => b.id))
    let [best, top] = [-1, Infinity]
    const dow = this.weekday(Math.floor(at / 24))
    for (let i = 0; i < 9 && list.length !== 0; i++) {
      const b = this.dice.pick(list)
      if (!ok(b) || b === from) {
        continue
      }
      const o = opening(this.map.buildings[b]!, dow)
      if (!o || at % 24 < o.from || at % 24 > o.to - 0.6) {
        continue
      }
      const d = this.reach(from, b)
      if (d > most) {
        continue
      }
      const v = d + this.dice.range(0, most * 0.6) + Math.max(0, this.inside[b]! - this.map.buildings[b]!.room) * 0.05
      if (v < top) {
        top = v
        best = b
      }
    }
    return best
  }
  private readonly uses: Record<string, Array<number>> = {}

  /** What happens in town on a day. */
  bill(day: number) {
    if (this.events.some((e) => e.day === day)) {
      return
    }
    const dow = this.weekday(day)
    const big = this.map.buildings
      .filter((b) => b.use === 'fun' && this.net.inTown(b.door.link))
      .sort((a, b) => (isStadium(b) ? 1e4 : 0) + b.room - (isStadium(a) ? 1e4 : 0) - a.room)[0]
    if (!big) {
      return
    }
    const h = day * 24
    if (dow === 5) {
      this.events.push({ at: big.id, what: 'match', from: h + 15, to: h + 16.8, day })
    }
    if (dow === 1 || dow === 4) {
      this.events.push({ at: big.id, what: 'concert', from: h + 19.5, to: h + 21.5, day })
    }
  }
  /** Hours door to door for this person. */
  trip(a: Agent, from: number, to: number, with_: Array<number> = [], hour = 14, by = 0) {
    if (from === to || to < 0 || from < 0) {
      return 0
    }
    const h = this.houses[a.house]!
    const car =
      h.car >= 0 &&
      a.drives &&
      (a.at === a.home || this.holder.get(h.car) === a.id || this.holder.get(h.car) === undefined)
    const pace = Math.min(a.pace, ...with_.map((i) => this.people[i]!.pace))
    const list = this.ways(
      this.doorLoc(from),
      from,
      this.doorLoc(to),
      to,
      {
        ...this.who(a),
        pace,
        car,
        place: from === a.home ? h.place : undefined,
        bike: a.cycles && with_.length === 0,
        taxi: false,
      },
      true,
      hour,
      by,
    )
    if (list.length === 0) {
      return 3
    }
    const b = list.reduce((p, q) => (q.feel < p.feel ? q : p))
    // Somebody else may have the car.
    const second = car ? list.filter((q) => q.mode !== 'drive').reduce((p, q) => (q.feel < p.feel ? q : p), b) : b
    const shared = car && h.people.filter((p) => this.people[p]!.drives && this.people[p]!.job >= 0).length > 1
    return (shared ? Math.max(b.secs, Math.min(second.secs, b.secs + 40)) : b.secs) / HOUR
  }

  // -------------------------------------------------------------- time

  /** Everybody where they ought to be at some hour of today: at the start, or when somebody drags the sun about. */
  jump(hour: number, warm = 45) {
    atOnce(this.wake(hour, warm))
  }
  /** The same, a few people at a time. */
  *wake(hour: number, warm = 45): Steps {
    const day = this.day
    let h = hour - warm / HOUR
    if (h < 3) {
      h = Math.max(h, 0)
    }
    this.now = day * 24 + h
    const { cars, transit } = this
    for (const a of this.people) {
      this.gone(a)
      a.trip = null
      a.on = null
      a.at = -1
      a.loc = null
      a.door = false
    }
    this.feet.list = []
    this.left = []
    this.doors = []
    this.boarding = []
    this.kerbside.clear()
    this.rides = []
    this.holder.clear()
    this.seats.clear()
    this.taken.fill(0)
    this.inside.fill(0)
    this.awake.fill(0)
    for (const v of cars.list) {
      cars.leaveAll(v)
      v.state = 'off'
      v.lane = -1
      v.goal = null
      v.riders = []
      v.hold = 0
      v.arrived = null
      v.keep = Infinity
      v.z = -999
      v.moves = null
      v.siren = false
    }
    cars.gapFor.clear()
    cars.parked.fill(-1)
    for (const q of cars.active) {
      q.length = 0
    }
    for (const q of cars.on) {
      q.length = 0
    }
    for (const [v, p] of this.ranks) {
      cars.put(cars.list[v]!, p)
    }
    for (const h2 of this.houses) {
      if (h2.car >= 0) {
        cars.put(cars.list[h2.car]!, h2.place)
      }
    }
    const today = this.hour < 3 ? day - 1 : day
    for (const a of this.people) {
      a.at = a.home
      yield
      if (a.day !== today || a.plan.length === 0) {
        planDay(this, a, today)
      }
      a.k = Math.max(
        0,
        a.plan.findIndex((q) => q.to > this.now),
      )
      // Whoever would be well on their way by now has got there; the others set off.
      const nx = a.plan[a.k + 1]
      if (nx && this.now > nx.leave + 0.3 * Math.max(0, nx.from - nx.leave)) {
        a.k++
      }
      let it = a.plan[a.k]!
      if (it.at < 0 || it.what === 'dog' || it.what === 'jog') {
        it = { ...it, what: 'home', at: a.home, spot: -1 }
      }
      a.now = it
      a.at = -1
      this.enter(a, it.at)
      a.homeAt = this.now
      // Whoever would have driven has the car with them.
      const house = this.houses[a.house]!
      if (it.at !== a.home && house.car >= 0 && a.drives && !this.holder.has(house.car) && it.what === 'work') {
        const list = this.ways(
          this.doorLoc(a.home),
          a.home,
          this.doorLoc(it.at),
          it.at,
          { ...this.who(a), car: true, taxi: false },
          true,
        )
        const v = cars.list[house.car]!
        if (list.length !== 0 && list.reduce((p, q) => (q.feel < p.feel ? q : p)).mode === 'drive') {
          const p = this.freeNear(it.at, v)
          if (p >= 0) {
            cars.put(v, p)
            this.holder.set(v.id, a.id)
          }
        }
      }
    }
    for (const r of this.rounds) {
      r.calls = []
      r.day = this.hour > r.from ? this.day : this.day - 1
    }
    transit.start()
    for (let i = 0; i < warm * 10; i++) {
      yield
      this.step(0.1)
    }
  }

  step(dt: number) {
    this.time += dt
    this.now += dt / HOUR
    this.cars.step(dt, this.time)
    this.feet.step(dt, this.time)
    this.transit.step(dt)
    ride(this, dt)
    errands(this, dt)
    // Into vehicles.
    for (let i = this.boarding.length - 1; i >= 0; i--) {
      const b = this.boarding[i]!
      b.t += dt
      if (!b.a.w) {
        this.boarding.splice(i, 1)
        continue
      }
      if (Math.hypot(b.a.w.x - b.x, b.a.w.y - b.y) < 0.07 || b.t > 12) {
        if (b.t > 12) {
          this.odd('slow to board')
        }
        this.boarding.splice(i, 1)
        this.gone(b.a)
        b.after()
      }
    }
    for (const [a, k] of this.kerbside) {
      if (a.trip?.legs[0]?.kind !== 'bike' || !a.w) {
        this.kerbside.delete(a)
      } else if (this.time > k.next) {
        this.next(a, true)
      }
    }
    // Out of doors, one at a time.
    if (this.doors.length !== 0) {
      const busy = new Set<number>()
      this.doors = this.doors.filter((d) => {
        const b = d.a.at
        if (b < 0) {
          return false
        }
        if (busy.has(b)) {
          return true
        }
        const q = this.sill(b)
        if (!q) {
          busy.add(b)
          return true
        }
        d.go(q)
        return false
      })
    }
    // Everybody looks at the clock once a second.
    const n = this.people.length
    const some = Math.ceil(n * dt)
    for (let i = 0; i < some && n !== 0; i++) {
      this.look(this.people[this.slice++ % n]!)
    }
    if (this.shuts.length !== 0 && this.shuts.some((s) => s.until < this.time)) {
      for (const s of this.shuts.filter((q) => q.until < this.time)) {
        for (const l of s.lanes) {
          this.net.lanes[l]!.shut = false
        }
        for (const w of s.walks) {
          this.net.walks[w]!.shut = false
        }
      }
      this.shuts = this.shuts.filter((q) => q.until >= this.time)
      this.net.shutChanged()
      this.cars.detour()
    }
  }
  private look(a: Agent) {
    if (a.trip || a.door) {
      // With one foot on the bus nobody changes their mind.
      if (this.boarding.some((b) => b.a === a)) {
        return
      }
      if (a.trip && this.time - a.trip.since > Math.max(420, a.trip.guess * 1.8)) {
        this.odd('gave up')
        this.odd(`gave up: ${a.trip.legs[0]?.kind ?? 'nothing'}`)
        a.trip.since = this.time
      }
      const leg = a.trip?.legs[0]
      const waited = this.time - (a.trip?.since ?? 0)
      if (
        leg?.kind === 'bus' &&
        a.w &&
        waited > 60 &&
        this.net.far(must(a.trip, 'trip').end.link, must(a.trip, 'trip').end.s, this.tree(this.here(a))) / a.pace <
          (waited > 200 ? 1e4 : 70)
      ) {
        this.transit.leave(a)
        this.instead(a)
      }
      return
    }
    const day = this.hour < 3 ? this.day - 1 : this.day
    if (a.day < day && this.hour - 3 > hash(a.id, 7) * 0.25) {
      const was = a.now
      planDay(this, a, day)
      a.k = 0
      const it = a.plan[0]!
      if (it.at === a.at) {
        change(this, a, it)
      } else if (a.at >= 0 || a.loc) {
        a.k = 0
        a.now = was
        depart(this, a)
      }
      return
    }
    const next = a.plan[a.k + 1]
    if (!next) {
      return
    }
    let n = next
    const wet = this.rain && a.now.spot >= 0
    if (this.now < n.leave && !wet) {
      return
    }
    if (n.led >= 0) {
      const p = this.people[n.led]!
      const coming = p.plan.find((q) => q.at === n.at && q.with.includes(a.id))
      if (coming && this.now < Math.max(coming.leave, n.from) + 1.1 && p.now !== coming) {
        return
      }
    }
    const before = a.k
    a.k++
    while (a.plan[a.k + 1] && this.now > a.plan[a.k]!.to - 0.05 && this.now >= a.plan[a.k + 1]!.leave) {
      a.k++
    }
    n = a.plan[a.k]!
    if (this.rain && n.spot >= 0) {
      freeSeat(this, a, a.now)
      if (a.at === a.home) {
        return
      }
      a.plan[a.k] = n = { ...n, what: 'home', at: a.home, spot: -1 }
    }
    if (n.spot >= 0 && this.taken[n.spot]! >= this.spots[n.spot]!.seats) {
      const o = this.spots.find(
        (s) =>
          s.kind === this.spots[n.spot]!.kind &&
          this.taken[s.id]! < s.seats &&
          Math.hypot(s.x - this.spots[n.spot]!.x, s.y - this.spots[n.spot]!.y) < 14,
      )
      if (o) {
        n.spot = o.id
      } else {
        if (a.at === a.home) {
          return
        }
        a.plan[a.k] = n = { ...n, what: 'home', at: a.home, spot: -1 }
      }
    }
    if (depart(this, a)) {
      a.k = before
    }
  }
  /** Somebody needs help here. */
  emergency(b: number) {
    const r = this.rounds.find((q) => q.kind === 'ambulance' && q.v.state === 'parked')
    const k = this.kerbOf(b)
    if (!r || !k) {
      return
    }
    r.v.siren = true
    round(this, r, [k])
  }

  // -------------------------------------------------------------- trouble

  /** Something fell on the town. Streets shut, those inside run, the neighbours come and look. Returns the street it hit. */
  trouble(x: number, y: number, z: number, r: number, seconds: number) {
    const { net, cars } = this
    const lanes = net.lanes
      .filter((l) => !l.turn && !l.shut)
      .map((l) => ({ l, ...l.t.nearest(x, y, z) }))
      .filter((q) => q.d < r * 0.8)
      .sort((a, b) => a.d - b.d)
      .slice(0, 8)
    const walks = net.walks
      .filter((w) => w.link.kind !== 'lift' && !w.shut && w.t.nearest(x, y, z).d < r * 0.5)
      .map((w) => w.id)
    for (const q of lanes) {
      q.l.shut = true
    }
    for (const w of walks) {
      net.walks[w]!.shut = true
    }
    this.shuts.push({ lanes: lanes.map((q) => q.l.id), walks, until: this.time + seconds })
    net.shutChanged()
    cars.detour()
    for (const v of cars.list) {
      if (
        (v.state === 'lane' || v.state === 'parked') &&
        v.z > -99 &&
        Math.hypot(v.x - x, v.y - y) < r &&
        Math.abs(v.z - z) < 3
      ) {
        v.thrown = this.time + 3.4
      }
    }
    for (const w of this.feet.list) {
      if (Math.hypot(w.x - x, w.y - y) < r * 2 && Math.abs(w.z - z) < 3) {
        w.rush = 1
      }
    }
    // Neighbours.
    let n = 0
    for (const a of this.people) {
      if (n > 40) {
        break
      }
      if (a.at < 0 || a.trip || a.door || a.now.what === 'sleep' || a.age < 10) {
        continue
      }
      const d = this.map.buildings[a.at]!.door
      const far = Math.hypot(d.x - x, d.y - y)
      if (far > r + 16 || far < r * 0.6 || Math.abs(d.z - z) > 2 || hash(a.id, Math.floor(this.time)) < 0.5) {
        continue
      }
      const want = r * 0.6 + 1.5 + (a.id % 5) * 0.25
      const an = Math.atan2(d.y - y, d.x - x) + ((a.id % 9) - 4) * 0.09
      const w = net.nearWalk(
        x + Math.cos(an) * want,
        y + Math.sin(an) * want,
        z,
        (q) => !q.shut && net.inTown(q.id) && ['pavement', 'path', 'square'].includes(q.link.kind),
      )
      if (w.id < 0 || w.d > 3) {
        continue
      }
      net.walks[w.id]!.t.at(w.s, p_)
      const u = ((a.id % 7) / 6 - 0.5) * (net.walks[w.id]!.link.width - 0.16)
      const loc = {
        link: w.id,
        s: w.s,
        x: p_.x - p_.dy * u,
        y: p_.y + p_.dx * u,
        z: p_.z,
        h: Math.atan2(y - p_.y, x - p_.x),
      }
      if (net.far(w.id, w.s, this.tree(this.doorLoc(a.at))) > 30) {
        continue
      }
      const until = this.now + (30 + (a.id % 17)) / HOUR
      a.plan.splice(
        a.k + 1,
        0,
        { from: this.now, to: until, what: 'watch', at: -1, spot: -1, with: [], led: -1, leave: this.now, loc },
        { ...a.now, from: until, leave: until, with: [], led: -1 },
      )
      n++
    }
    const home = this.map.buildings
      .filter((b) => Math.abs(b.door.z - z) < 2)
      .sort((a, b) => Math.hypot(a.door.x - x, a.door.y - y) - Math.hypot(b.door.x - x, b.door.y - y))
      .find((b) => Math.hypot(b.door.x - x, b.door.y - y) > r)
    if (home) {
      this.emergency(home.id)
    }
    return lanes[0] ? { lane: lanes[0].l.id, s: lanes[0].s, lanes: lanes.map((q) => q.l.id) } : null
  }
  /** Too foul to sit outside. Who has an umbrella up is seen to where they walk, in sky/streets.ts. */
  weather(rain: boolean) {
    this.rain = rain
  }

  // -------------------------------------------------------------- asking them

  position(a: Agent, o: { x: number; y: number; z: number }) {
    if (a.at >= 0) {
      const d = this.map.buildings[a.at]!.door
      o.x = d.x
      o.y = d.y
      o.z = d.z
      return o
    }
    if (a.w) {
      o.x = a.w.x
      o.y = a.w.y
      o.z = a.w.z
      return o
    }
    if (a.on?.kind === 'train') {
      must(this.transit.rail, 'rail').t.at(a.on.t.s - 9, p_)
      o.x = p_.x
      o.y = p_.y
      o.z = p_.z
      return o
    }
    if (a.on) {
      o.x = a.on.v.x
      o.y = a.on.v.y
      o.z = a.on.v.z
    }
    return o
  }
  private where(a: Agent, i: Item) {
    return i.at === a.home ? 'home' : i.at >= 0 ? this.name(i.at) : (i.sight ?? 'the park')
  }
  private toward(a: Agent, t: Trip) {
    return t.item.what === 'watch'
      ? 'to see what happened'
      : t.item.sight
        ? `to ${t.item.sight}`
        : t.item.spot >= 0
          ? 'to the park'
          : t.to === a.home || t.to < 0
            ? 'home'
            : `to ${this.name(t.to)}`
  }
  /** What they are doing this very moment, from what they are really doing. */
  way(a: Agent): Way | null {
    const t = a.trip
    if (!t) {
      return null
    }
    if (a.door) {
      return 'door'
    }
    const leg = t.legs[0]
    if (a.on) {
      return a.on.kind === 'bus'
        ? 'bus'
        : a.on.kind === 'train'
          ? 'train'
          : a.on.v.kind === 'bike'
            ? 'cycle'
            : a.on.v.kind === 'taxi'
              ? 'taxi'
              : leg?.kind === 'car' && leg.drives
                ? 'drive'
                : 'lift'
    }
    if (leg?.kind === 'bus') {
      return 'waitbus'
    }
    if (leg?.kind === 'train') {
      return 'waittrain'
    }
    if (leg?.kind === 'taxi') {
      return 'waittaxi'
    }
    if (leg?.kind === 'car') {
      return 'tocar'
    }
    if (leg?.kind === 'bike') {
      return 'cycle'
    }
    if (a.w?.lift !== undefined && a.w.lift >= 0) {
      return 'inlift'
    }
    if (a.w && a.w.kerb >= 0 && a.w.v < 0.05) {
      return 'kerb'
    }
    return leg?.kind === 'walk' ? leg.way : 'walk'
  }
  tell(a: Agent) {
    const t = a.trip
    const w = this.way(a)
    const leg = t?.legs.find(
      (l): l is Extract<Leg, { kind: 'bus' | 'train' }> => l.kind === 'bus' || l.kind === 'train',
    )
    const extra = leg ? `, off at ${this.map.stops[leg.to]!.name}` : ''
    const now =
      t && w
        ? travelling(w, this.toward(a, t), extra)
        : doing(a.now.what, a.now.at === a.home ? 'home' : (a.now.sight ?? this.name(a.now.at)))
    const from = t ? (t.from === a.home ? 'home' : t.from >= 0 ? this.name(t.from) : 'the park') : null
    return {
      now,
      from,
      to: t ? (t.item.what === 'watch' ? 'the trouble' : this.where(a, t.item)) : null,
      why: t ? due(t.item) : null,
      left: t ? clock(t.began) : null,
      plan: once(
        a.plan.map((i, k) => ({
          from: i.from,
          to: i.to,
          kind: i.what as string,
          at: clock(i.from),
          text: short(i.what, this.where(a, i)),
          state:
            k < a.k ? ('done' as const) : k === a.k ? (t ? ('going' as const) : ('now' as const)) : ('later' as const),
        })),
      ),
    }
  }
}
