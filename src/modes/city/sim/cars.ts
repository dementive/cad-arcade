/** Every vehicle in the town: how it follows the one in front, gives way at junctions, changes lane, parks and sets off. */
import { must, or } from '../../../core/must.ts'
import type { Steps } from '../plan/pace.ts'
import type { ParkingPlace } from '../streets/streetmap.ts'
import { clamp, Dice, overlaps, type Point, point, wrap } from './geom.ts'
import type { LaneX, Net } from './net.ts'
import { type Footprint, work } from './bays.ts'
import { phaseTime, changeLights } from './signals.ts'

export type Kind = 'car' | 'taxi' | 'van' | 'bus' | 'bike' | 'lorry' | 'ambulance'
/** Metres: length, width, between the axles, and from the back axle to the back bumper. */
export const SIZE: Record<Kind, [number, number, number, number]> = {
  car: [4.4, 1.9, 2.6, 0.9],
  taxi: [4.4, 1.9, 2.6, 0.9],
  van: [5.5, 2.05, 3.2, 1.1],
  bus: [9.6, 2.2, 5.4, 2.2],
  bike: [1.8, 0.5, 1.05, 0.35],
  lorry: [7, 2.2, 3.9, 1.5],
  ambulance: [5.5, 2.05, 3.2, 1.1],
}
/** Metres a second squared: pulling away, comfortable braking, and the most the brakes will do. */
const GO = 1.9
const SLOW = 2
const HARD = 7.5

/** Backing out, swinging in: poses of the back axle, with the gear for each. */
export interface Moves {
  n: number
  ds: number
  pts: Float32Array
  gear: Int8Array
  /** Front bumper on the lane when it starts or ends. */ s: number
  /** The stretch of lane it needs. */ low: number
  high: number
  /** The first pose at which nothing sticks out into the lane any more. */ free: number
  straight: boolean
}

export interface Goal {
  lane: number
  s: number
  kind: 'kerb' | 'place'
  place: number
}
export interface Vehicle {
  id: number
  kind: Kind
  len: number
  wid: number
  base: number
  back: number
  /** Parked; waiting to pull out; in a manoeuvre; on a lane; or not in the world. */
  state: 'parked' | 'wait' | 'move' | 'lane' | 'off'
  lane: number
  /** The front bumper. */
  s: number
  v: number
  a: number
  trail: Array<number>
  route: Array<number>
  goal: Goal | null
  place: number
  moves: Moves | null
  in: boolean
  at: number
  mv: number
  /** Turns it may take now, with its number in the order. */
  leave: Array<{ turn: number; junction: number; seq: number }>
  x: number
  y: number
  z: number
  h: number
  pitch: number
  px: number
  py: number
  pz: number
  ph: number
  pp: number
  blink: -1 | 0 | 1
  /** How long it has stood, and what for. */
  still: number
  why: string
  /** Standing at the kerb with the door open until this time. */
  hold: number
  /** When there was last somebody on foot right up against it. */
  touch: number
  temper: number
  arrived: ((v: Vehicle) => void) | null
  /** Whose, or what for. */
  use: string
  owner: number
  riders: Array<number>
  siren: boolean
  /** Somebody else has the wheel: it goes on by itself, unseen. */
  taken?: boolean | undefined
  thrown: number
  tries: number
  /** Keeps those behind out of the space it is about to back into. */
  keep: number
  /** The lane it is waiting to join. */
  from: number
  /** How far to the right of the middle of the lane it keeps: bicycles do. */
  lat: number
  /** The back axle, which follows where the front one goes. */
  rear: { x: number; y: number } | null
  /** How far it was from where a manoeuvre begins. */
  slip: { x: number; y: number; h: number } | null
}

interface Lights {
  phase: number
  t: number
  stage: 0 | 1 | 2
  /** When each phase last had its turn. */ last: Array<number>
}
export interface People {
  on: (walk: number) => ReadonlyArray<{ s: number; way: number }>
  near: (x: number, y: number, z: number, r: number) => boolean
  waiting: (walk: number) => number
}

const p_: Point = point()
const q_: Point = point()

/** Everything on wheels. */
export class Cars {
  net: Net
  M: number
  dice: Dice
  list: Array<Vehicle> = []
  on: Array<Array<Vehicle>>
  active: Array<Array<{ v: Vehicle; turn: number; seq: number }>>
  lights: Array<Lights | null>
  /** Somebody who has waited long enough: others let them go first. */
  courtesy: Array<{ v: Vehicle; until: number } | null>
  /** Somebody pulling out: the next one along leaves a gap. */
  gapFor: Map<number, { v: Vehicle; low: number; until: number }> = new Map()
  /** Who stands in or has booked each parking place. */
  parked: Array<number>
  people: People = { on: () => [], near: () => false, waiting: () => 0 }
  /** What is on the road and not in the plan: whoever plays, on foot or on wheels. */
  guests: Array<{ x: number; y: number; z: number; h: number; v: number; len: number; wid: number }> = []
  /** The same, kept apart from `guests` (which a game replaces): a parade, a crowd on the road. Cars wait behind it. */
  crowds: Array<Cars['guests'][number]> = []
  /** Nobody on foot steps out before this: a car has waited long enough. */
  letThrough = new Map<number, number>()
  time = 0
  panic = 0
  private seq = 0
  /** Things that should never happen. */
  odd: Record<string, number> = {}
  constructor(net: Net, seed: number) {
    this.net = net
    this.M = net.M
    this.dice = new Dice(seed ^ 0x1234)
    this.on = net.lanes.map(() => [])
    this.active = net.map.junctions.map(() => [])
    this.courtesy = net.map.junctions.map(() => null)
    this.lights = net.map.junctions.map((j) =>
      j.control === 'signals' && j.phases.length !== 0
        ? { phase: j.id % j.phases.length, t: 0, stage: 0 as const, last: j.phases.map(() => 0) }
        : null,
    )
    this.parked = net.map.parking.map(() => -1)
    // Crossings where only cars that turn come through: those wait for people anyway, so people may go too.
    this.beside_ = net.map.junctions.map((j) =>
      j.phases.map((p) =>
        net.walks
          .filter(
            (w) =>
              w.signals &&
              w.link.junction === j.id &&
              (p.walks.includes(w.id) ||
                (p.turns.length !== 0 &&
                  w.over.length !== 0 &&
                  p.turns.every((t) => {
                    const T = net.lanes[t]!
                    return !w.over.some(
                      (o) =>
                        o.lane === t ||
                        T.prev.includes(o.lane) ||
                        (T.next.includes(o.lane) && T.lane.turn === 'straight'),
                    )
                  }))),
          )
          .map((w) => w.id),
      ),
    )
  }
  /** Crossings that may be used in each phase of each junction. */
  beside_: Array<Array<Array<number>>>
  note(what: string) {
    this.odd[what] = (this.odd[what] ?? 0) + 1
  }

  make(kind: Kind, use: string, owner = -1): Vehicle {
    const { M } = this
    const [len, wid, base, back] = [SIZE[kind][0] * M, SIZE[kind][1] * M, SIZE[kind][2] * M, SIZE[kind][3] * M]
    const v: Vehicle = {
      id: this.list.length,
      kind,
      len,
      wid,
      base,
      back,
      state: 'off',
      lane: -1,
      s: 0,
      v: 0,
      a: 0,
      trail: [],
      route: [],
      goal: null,
      place: -1,
      moves: null,
      in: false,
      at: 0,
      mv: 0,
      leave: [],
      x: 0,
      y: 0,
      z: -999,
      h: 0,
      pitch: 0,
      px: 0,
      py: 0,
      pz: -999,
      ph: 0,
      pp: 0,
      blink: 0,
      still: 0,
      why: '',
      hold: 0,
      touch: -9,
      temper: this.dice.range(0.9, 1.06),
      arrived: null,
      use,
      owner,
      riders: [],
      siren: false,
      thrown: 0,
      tries: 0,
      keep: Infinity,
      from: -1,
      lat: 0,
      rear: null,
      slip: null,
    }
    this.list.push(v)
    return v
  }

  // -------------------------------------------------------------- parking places

  private readonly swings = new Map<string, Moves | null>()
  /** The way out of a place into its lane, for a vehicle this long. Null when it cannot be done. */
  swing(p: ParkingPlace, v: Footprint, key = `${p.id}.${v.kind}`): Moves | null {
    const old = this.swings.get(key)
    if (old !== undefined) {
      return old
    }
    const m = work(this, p, v)
    if (p.id >= 0) {
      this.swings.set(key, m)
    }
    return m
  }
  /** Stand it in a place, just like that. */
  put(v: Vehicle, place: number) {
    const p = this.net.map.parking[place]!
    this.leaveAll(v)
    v.state = 'parked'
    v.place = place
    v.lane = -1
    v.v = v.a = 0
    v.route = []
    v.goal = null
    v.moves = null
    v.keep = Infinity
    this.parked[place] = v.id
    v.x = v.px = p.x
    v.y = v.py = p.y
    v.z = v.pz = p.z
    v.h = v.ph = p.heading
    v.pitch = v.pp = 0
  }
  /** Take it off the road altogether: only when the clock jumps. */
  leaveAll(v: Vehicle) {
    this.mounting.delete(v)
    if (v.lane >= 0) {
      const l = this.on[v.lane]!
      const i = l.indexOf(v)
      if (i >= 0) {
        l.splice(i, 1)
      }
    }
    for (const a of this.active) {
      const i = a.findIndex((q) => q.v === v)
      if (i >= 0) {
        a.splice(i, 1)
        this.leaveAll(v)
        return
      }
    }
    for (const [k, g] of this.gapFor) {
      if (g.v === v) {
        this.gapFor.delete(k)
      }
    }
    this.courtesy.forEach((c, i) => {
      if (c?.v === v) {
        this.courtesy[i] = null
      }
    })
    v.leave = []
    v.trail = []
    if (v.place >= 0 && this.parked[v.place] === v.id) {
      this.parked[v.place] = -1
    }
    v.place = -1
    if (v.goal?.kind === 'place' && this.parked[v.goal.place] === v.id) {
      this.parked[v.goal.place] = -1
    }
  }
  /** Parking places that a bus would scrape on its way round a corner: nobody parks there. */
  *swept(): Steps<Set<number>> {
    const { net, M } = this
    const out = new Set<number>()
    const v = this.make('bus', 'probe')
    this.list.pop()
    const near = (l: LaneX) =>
      net.map.parking.filter(
        (p) => Math.abs(p.z - l.t.p[2]!) < 1 && Math.hypot(p.x - l.t.p[0]!, p.y - l.t.p[1]!) < l.t.length + 22 * M,
      )
    const go = (
      lane: number,
      trail: Array<number>,
      route: Array<number>,
      from: number,
      to: number,
      list: ReturnType<typeof near>,
    ) => {
      v.lane = lane
      v.trail = trail
      v.route = route
      for (v.s = from; v.s < to; v.s += 0.08) {
        this.pose(v)
        for (const p of list) {
          if (
            !out.has(p.id) &&
            overlaps(v.x, v.y, v.h, v.len / 2 + 0.03, v.wid / 2 + 0.03, p.x, p.y, p.heading, 2.2 * M, 0.95 * M) > 0
          ) {
            out.add(p.id)
          }
        }
      }
    }
    for (const T of net.lanes) {
      yield
      const list = near(T)
      if (list.length === 0) {
        continue
      }
      v.rear = null
      if (!T.turn) {
        go(T.id, [], [], v.len, T.t.length, list)
        continue
      }
      for (const a of T.prev) {
        for (const b of T.next) {
          const A = net.lanes[a]!
          v.rear = null
          go(a, [], [T.id, b], Math.max(v.len, A.t.length - 6 * M), A.t.length, list)
          go(T.id, [a], [b], 0, T.t.length, list)
          go(b, [a, T.id], [], 0, Math.min(net.lanes[b]!.t.length, v.len * 2.4), list)
        }
      }
    }
    return out
  }
  /** Straight onto a lane, for buses at the start of time. */
  drop(v: Vehicle, lane: number, s: number) {
    v.state = 'lane'
    v.rear = null
    v.lane = lane
    v.s = s
    v.v = 0
    const l = this.on[lane]!
    const i = l.findIndex((o) => o.s < s)
    if (i < 0) {
      l.push(v)
    } else {
      l.splice(i, 0, v)
    }
    this.pose(v)
    v.px = v.x
    v.py = v.y
    v.pz = v.z
    v.ph = v.h
    v.pp = v.pitch
  }
  /** Is this bit of a lane free of parked cars at the kerb, and of crossings and queues? The nearest such place. */
  kerb(lane: number, s: number, reach = 14): number {
    const { net, M } = this
    const l = net.lanes[lane]
    if (!l || l.turn) {
      return -1
    }
    const bad = this.bays(lane)
    const [lo, hi] = [(l.t.length > 28 * M ? 12 : 6) * M, l.stopAt - 5 * M]
    for (let k = 0; k <= reach * 2; k++) {
      const q = s + (k % 2 !== 0 ? 1 : -1) * Math.ceil(k / 2) * 0.5 * M * 2
      if (q < lo || q > hi) {
        continue
      }
      if (l.crossings.some((c) => q > c.from - 1.5 * M && q - 5 * M < c.to)) {
        continue
      }
      if (!bad.some((b) => Math.abs(b - q) < 2.9 * M)) {
        return q
      }
    }
    return -1
  }
  private bayList: Array<Array<number>> | null = null
  private bays(lane: number) {
    if (!this.bayList) {
      this.bayList = this.net.lanes.map(() => [])
      for (const p of this.net.map.parking) {
        this.bayList[p.lane]?.push(this.net.lanes[p.lane]!.t.nearest(p.x, p.y).s)
      }
    }
    return this.bayList[lane]!
  }

  /** Is a marked place beside this stretch of lane? */
  beside(lane: number, low: number, high: number) {
    return this.bays(lane).some((b) => b + 2.4 * this.M > low && b - 2.4 * this.M < high)
  }

  // -------------------------------------------------------------- going somewhere

  load = (lane: number) => {
    const l = this.net.lanes[lane]!
    const n = this.on[lane]!.length
    if (n === 0) {
      return 0
    }
    const full = (n * 6.5 * this.M) / l.t.length
    return 2.4 * full * full + 0.4 * full
  }
  private replan(v: Vehicle) {
    const g = v.goal
    if (!g) {
      return false
    }
    const way = this.net.route(
      v.lane,
      v.s + (v.state === 'lane' ? (v.v * v.v) / (2 * SLOW * 0.8 * this.M) : 0),
      g.lane,
      g.s,
      v.id,
      this.load,
      v.kind === 'bus',
    )
    if (!way) {
      return false
    }
    // Once it may cross, it has to go that way.
    const mine = v.leave.filter((q) => q.turn !== v.lane && !v.trail.includes(q.turn))
    if (mine.length !== 0 && !mine.every((q) => way.includes(q.turn))) {
      return true
    }
    v.route = way
    return true
  }
  /** Set off from a parking place or from where it stands. False when there is no way there. */
  send(v: Vehicle, goal: Goal, arrived: ((v: Vehicle) => void) | null): boolean {
    const { net } = this
    if (v.state === 'parked') {
      const p = net.map.parking[v.place]!
      // A street that is shut keeps its parked cars where they are.
      if (net.lanes[p.lane]!.shut) {
        return false
      }
      const m = this.swing(p, v)
      if (!m) {
        return false
      }
      const was = [v.lane, v.s]
      v.lane = p.lane
      v.s = m.s
      v.goal = goal
      if (!this.replan(v)) {
        v.lane = was[0]!
        v.s = was[1]!
        v.goal = null
        return false
      }
      v.lane = -1
      v.from = p.lane
      v.moves = m
      v.in = false
      v.at = 0
      v.state = 'wait'
      v.still = 0
    } else if (v.state === 'lane') {
      const old = v.goal
      v.goal = goal
      if (!this.replan(v)) {
        v.goal = old
        return false
      }
    } else {
      return false
    }
    v.arrived = arrived
    v.tries = 0
    return true
  }
  /** Out from the kerb, where there is no place marked: a bicycle. */
  launch(
    v: Vehicle,
    lane: number,
    s: number,
    x: number,
    y: number,
    z: number,
    goal: Goal,
    arrived: (v: Vehicle) => void,
  ): boolean {
    const { net } = this
    net.lanes[lane]!.t.at(s, p_)
    const m = work(
      this,
      { id: -1, x, y, z, heading: Math.atan2(p_.dy, p_.dx), lane, s, link: -1, linkS: 0, building: -1 },
      v,
    )
    if (!m) {
      return false
    }
    v.lane = lane
    v.s = m.s
    v.state = 'wait'
    v.goal = goal
    if (!this.replan(v)) {
      v.state = 'off'
      v.goal = null
      v.lane = -1
      return false
    }
    v.lane = -1
    v.from = lane
    v.moves = m
    v.in = false
    v.at = 0
    v.still = 0
    this.mounting.add(v)
    v.arrived = arrived
    v.tries = 0
    v.x = v.px = x
    v.y = v.py = y
    v.z = v.pz = z
    v.h = v.ph = Math.atan2(p_.dy, p_.dx)
    return true
  }
  /** Streets were shut or opened. */
  detour() {
    for (const v of this.list) {
      if (v.state === 'lane' && v.goal) {
        this.replan(v)
      }
    }
  }

  // -------------------------------------------------------------- lights

  /** 0 go, 1 amber, 2 stop. */
  light(turn: number): 0 | 1 | 2 {
    const l = this.net.lanes[turn]!
    const st = l.junction && this.lights[l.lane.junction]
    if (!st) {
      return 0
    }
    if (!must(l.junction, 'junction').phases.some((p) => p.turns.includes(turn))) {
      return 0
    }
    return must(l.junction, 'junction').phases[st.phase]!.turns.includes(turn) ? st.stage : 2
  }
  /** Seconds left to walk, or 0. */
  walkLight(walk: number, junction: number) {
    const st = this.lights[junction]
    if (!st) {
      return Infinity
    }
    return st.stage === 0 && this.beside_[junction]![st.phase]!.includes(walk)
      ? phaseTime(this, junction, st.phase) - st.t
      : 0
  }
  /** Time to get across, or at least the green man has only just come on. */
  walkNow(walk: number, junction: number, need: number) {
    const st = this.lights[junction]
    const left = this.walkLight(walk, junction)
    return left > 0 && (left > need || (st !== null && st !== undefined && st.t < 2.5))
  }

  // -------------------------------------------------------------- crossing a junction

  /** The front bumper as a distance along some lane it is on, has been on, or will be. */
  coord(v: Vehicle, lane: number): number {
    const { lanes } = this.net
    if (v.lane === lane) {
      return v.s
    }
    let d = v.s
    for (let k = v.trail.length - 1; k >= 0; k--) {
      d += lanes[v.trail[k]!]!.t.length
      if (v.trail[k] === lane) {
        return d
      }
    }
    if (v.lane < 0) {
      return -Infinity
    }
    d = v.s - lanes[v.lane]!.t.length
    for (const r of v.route) {
      if (r === lane) {
        return d
      }
      d -= lanes[r]!.t.length
    }
    return -Infinity
  }
  private tail(v: Vehicle) {
    return Math.min(v.s - v.len, v.keep)
  }
  /** Space on a lane after a junction, not counting those already on their way to it. */
  private room(l: LaneX, me: Vehicle) {
    const { M } = this
    let start = 0
    for (const c of l.crossings) {
      if (c.from < 2.5 * M && !c.soft) {
        start = c.to + 0.3 * M
      }
    }
    const list = this.on[l.id]!
    const last = list[list.length - 1]
    let end = l.stopAt + 0.3 * M
    if (last) {
      end = Math.min(end, this.tail(last) + (last.v > 1.5 * M ? last.v * 1.2 : 0))
    }
    for (const t of l.prev) {
      const j = this.net.lanes[t]!.lane.junction
      if (j < 0) {
        continue
      }
      for (const a of this.active[j]!) {
        if (a.v !== me && a.turn === t && a.v.lane !== l.id && !a.v.trail.includes(a.turn)) {
          end -= a.v.len + 1.6 * M
        }
      }
    }
    return end - start
  }
  /** May it go, now? Every turn from here to the next lane with room for it, or null. */
  /** Why the last one was told to wait. */
  said = ''
  private ask(v: Vehicle, i: number, dist: number, deep = 0, ring = false): Array<number> | null {
    const { net, M } = this
    const turn = v.route[i]!
    const T = net.lanes[turn]!
    // The road goes on without a junction, into a tunnel: nobody to ask, there only has to be room.
    if (!T.turn) {
      return this.room(T, v) >= v.len + 0.8 * M ? [] : null
    }
    const j = T.lane.junction
    const long = v.len > 6 * M ? 1 : 0
    const st = this.lights[j]
    if (st && !v.siren) {
      const c = this.light(turn)
      if (c === 2) {
        this.said = 'red'
        return null
      }
      if (c === 1 && (v.v * v.v) / (2 * Math.max(0.02, dist)) < 3 * M) {
        return null
      }
    }
    const pace = Math.max(v.v, 1.6 * M)
    const mine = (at: number) => (dist + at) / pace
    const zones = (z: LaneX, o: Vehicle) => z.zones[long !== 0 || o.len > 6 * M ? 1 : 0]
    for (const a of this.active[j]!) {
      if (a.v === v) {
        continue
      }
      for (const z of zones(T, a.v)) {
        if (z.other !== a.turn) {
          continue
        }
        const c = this.coord(a.v, a.turn)
        if (c - a.v.len > z.b1 + 0.02) {
          continue
        }
        if (z.along) {
          if (c >= z.b0 || (a.v.v > 1 * M && (z.b0 - c) / a.v.v < mine(z.a0) - 0.3)) {
            continue
          }
          this.said = `merge ${a.v.id}`
          return null
        }
        if (a.v.v < 0.6 * M || z.a0 < 0.15 || (z.b1 + a.v.len - c) / a.v.v > mine(z.a0) - 0.25) {
          this.said = `cross ${a.v.id}`
          return null
        }
      }
    }
    // Give way.
    const nice = this.courtesy[j]
    if (nice && nice.v !== v && nice.until > this.time && zones(T, nice.v).some((z) => z.other === nice.v.route[0])) {
      this.said = `courtesy ${nice.v.id}`
      return null
    }
    if (!ring && (!st || !v.siren) && nice?.v !== v) {
      for (const o of T.yields) {
        if (!T.zones[0].some((z) => z.other === o) || (st && this.light(o) !== 0)) {
          continue
        }
        for (const p of net.lanes[o]!.prev) {
          const L = net.lanes[p]!
          for (const u of this.on[p]!) {
            if (u === v || u.route[0] !== o) {
              continue
            }
            const far = L.stopAt - u.s
            if (far < -0.5 * M) {
              continue
            }
            if (u.v < 0.5 * M && (u.still > 2 || far > 4 * M)) {
              break
            }
            if (far / Math.max(u.v, 1.5 * M) < 2.6 + T.t.length / (4.5 * M)) {
              this.said = `priority ${u.id}`
              return null
            }
            break
          }
        }
      }
    }
    const next = v.route[i + 1]
    if (next === undefined) {
      return [turn]
    }
    const L = net.lanes[next]!
    // Round a roundabout: all the way to the way out, or not at all.
    if (L.turn) {
      const more = this.ask(v, i + 1, dist + T.t.length, deep, true)
      return more && [turn, ...more]
    }
    const need = v.len + 0.8 * M
    if (this.room(L, v) >= need) {
      return [turn]
    }
    // Too short to stand on: then only right through.
    const cap = L.stopAt - (L.crossings.find((c) => c.from < 2.5 * M && !c.soft)?.to ?? 0)
    if (cap < need + 0.4 * M && deep < 3 && v.route[i + 2] !== undefined && this.on[next]!.length === 0) {
      const more = this.ask(v, i + 2, dist + T.t.length + L.t.length, deep + 1)
      return more && [turn, ...more]
    }
    this.said = `no room ${next}`
    return null
  }

  // -------------------------------------------------------------- one driver, one moment

  private wall(v: Vehicle, gap: number, acc: number) {
    const { M } = this
    if (gap < 0.12 * M) {
      return -Math.min(HARD * M, v.v / 0.1)
    }
    const need = (v.v * v.v) / (2 * (gap - 0.08 * M))
    const b = SLOW * 0.75 * M
    if (need > b) {
      return Math.min(acc, -need)
    }
    return Math.min(acc, GO * M * (1 - (need / b) ** 2) - need * (need / b))
  }
  private behind(v: Vehicle, gap: number, vl: number, acc: number) {
    const { M } = this
    const T = v.kind === 'bike' ? 0.8 : 1.05
    const s0 = (v.kind === 'bike' ? 0.8 : 1.3) * M
    const star = s0 + Math.max(0, v.v * T + (v.v * (v.v - vl)) / (2 * Math.sqrt(GO * SLOW) * M))
    return Math.min(acc, GO * M * (1 - (star / Math.max(gap, 0.02 * M)) ** 2))
  }

  private think(v: Vehicle, idx: number) {
    const { net, M } = this
    const { lanes } = net
    let cur = lanes[v.lane]!
    const long = v.len > 6 * M
    const own = (v.kind === 'bike' ? 5 : v.kind === 'lorry' ? 10 : 99) * M
    const top = (1 + this.panic * 0.5) * v.temper * (long ? 0.86 : v.kind === 'bike' ? 0.94 : 1)
    let v0 = Math.min(own, cur.env[Math.min(cur.t.n, Math.round(v.s / cur.t.ds))]! * top)
    let acc = Infinity
    v.why = ''
    const stop = (gap: number, why: string) => {
      const a = this.wall(v, gap, Infinity)
      if (a < acc) {
        acc = a
        if (gap < 6 * M) {
          v.why = why
        }
      }
    }
    const follow = (gap: number, vl: number, why: string) => {
      const a = this.behind(v, gap, vl, Infinity)
      if (a < acc) {
        acc = a
        if (gap < 4 * M) {
          v.why = why
        }
      }
    }
    const H = (v.v * v.v) / (2 * 1.2 * M) + v.v * 1.6 + 5 * M
    // Somebody is squeezing past: let them first.
    if (v.v < 0.6 * M && v.touch > this.time - 0.25) {
      v.why = 'people crossing'
      v.a = Math.max(-HARD * M, -v.v / 0.1)
      return
    }
    if (v.hold > this.time) {
      v.why = 'kerb'
      v.a = Math.max(-HARD * M, -v.v / 0.1)
      return
    }
    let off = -v.s
    let i = -1
    let blink: -1 | 0 | 1 = 0
    for (;;) {
      if (i >= 0) {
        v0 = Math.min(v0, Math.sqrt((cur.env[0]! * top) ** 2 + 2 * SLOW * 0.8 * M * Math.max(0, off)))
      }
      // The one in front.
      const list = this.on[cur.id]!
      const lead = i < 0 ? list[idx - 1] : list[list.length - 1]
      if (lead && lead !== v) {
        follow(
          off + this.tail(lead),
          lead.state === 'lane' ? lead.v : 0,
          lead.goal?.kind === 'kerb' && lead.hold > this.time ? 'behind a stop' : lead.why || 'queue',
        )
      }
      // Something wide does not squeeze past somebody getting on a bicycle.
      if (v.kind !== 'car' && v.kind !== 'bike') {
        for (const u of this.mounting) {
          if (u.from === cur.id && u.state === 'wait') {
            const d = off + must(u.moves, 'moves').low - 1.2 * M
            if (d > -0.6 * M && (v.v * v.v) / (2 * Math.max(0.01, d)) < HARD * M) {
              stop(Math.max(0, d), 'queue')
            }
          }
        }
      }
      const gap = this.gapFor.get(cur.id)
      if (gap && gap.v !== v) {
        const d = off + gap.low - 0.4 * M
        if (gap.until < this.time) {
          this.gapFor.delete(cur.id)
        } else if (d > 0 && (v.v * v.v) / (2 * d) < SLOW * M) {
          stop(d, 'letting somebody out')
        }
      }
      if (cur.herd) {
        const d = off + cur.herd.from - 0.7 * M
        if (d > -0.5 * M) {
          stop(d, 'sheep on the road')
        }
      }
      // People.
      for (const c of cur.crossings) {
        const d = off + c.from - 0.7 * M
        if (d < -0.5 * M) {
          continue
        }
        if (d > H) {
          break
        }
        let busy = false
        // Once standing, nobody pulls away in front of somebody who is still on their way over.
        const far = (v.v < 0.8 * M ? 13 : 6) * M
        for (const w of this.people.on(c.walk)) {
          if (
            c.soft
              ? Math.abs(w.s - c.at) < 4.5 * M
              : w.way > 0
                ? w.s < c.at + 1.9 * M && w.s > c.at - far
                : w.s > c.at - 1.9 * M && w.s < c.at + far
          ) {
            busy = true
            break
          }
        }
        // After a while somebody on the kerb waves the car through.
        if (busy && !c.soft && v.still > 6 && (this.letThrough.get(c.walk) ?? -9) < this.time - 6) {
          this.letThrough.set(c.walk, this.time + 9)
        }
        if (busy && (v.v * v.v) / (2 * Math.max(0.01, d)) < HARD * M) {
          stop(Math.max(0, d), 'people crossing')
        } else if (d > 0 && !cur.turn && !c.soft && c.from > 2.5 * M) {
          // Do not stop on top of it.
          const next = i < 0 ? list[idx - 1] : list[list.length - 1]
          if (
            next &&
            next.s > c.from &&
            next.v < 1.5 * M &&
            this.tail(next) - c.to < v.len + 0.8 * M &&
            c.to < cur.stopAt
          ) {
            stop(d, 'keeping the crossing clear')
          }
        }
      }
      // A bridge that is open, or about to be.
      if (cur.gates) {
        for (const g of cur.gates) {
          if (g.gate.shut) {
            const d = off + g.from - 0.8 * M
            if (d > -0.7 * M && d < H && (v.v * v.v) / (2 * Math.max(0.01, d)) < HARD * M) {
              stop(Math.max(0, d), 'bridge open')
            }
          }
        }
      }
      // Somebody who has turned off but whose back is still here.
      for (const n of cur.next) {
        for (const u of this.on[n]!) {
          const r = Math.min(u.s - u.len, u.keep)
          if (r < 0) {
            follow(off + cur.t.length + r, u.v, 'queue')
          }
        }
      }
      const g = v.goal
      const last = i >= v.route.length - 1
      if (g && last && g.lane === cur.id && off + g.s > -0.3 * M) {
        stop(Math.max(0, off + g.s) + 0.1 * M, 'arriving')
        if (off + g.s < 14 * M) {
          blink = -1
        }
        break
      }
      const nx = v.route[i + 1]
      if (nx === undefined) {
        stop(off + cur.stopAt, 'lost')
        break
      }
      const N = lanes[nx]!
      if (N.turn && !cur.turn) {
        const d = off + cur.stopAt
        if (d < 22 * M && blink === 0) {
          blink = N.lane.turn === 'left' ? 1 : N.lane.turn === 'right' ? -1 : 0
        }
        let free = v.leave.some((q) => q.turn === nx)
        // Somebody pulled out in between: they go first. Or it took so long that the light has changed.
        if (
          free &&
          i < 0 &&
          ((lead && !lead.leave.some((q) => q.junction === N.lane.junction)) || (!v.siren && this.light(nx) === 2)) &&
          d > 0 &&
          (v.v * v.v) / (2 * d) < 4 * M
        ) {
          for (let k = v.leave.length - 1; k >= 0; k--) {
            if (v.route.includes(v.leave[k]!.turn)) {
              this.drop1(v, k)
            }
          }
          free = false
        }
        if (
          !free &&
          d < v.v * 1.6 + (v.v * v.v) / (2 * SLOW * 0.75 * M) + 0.6 * M &&
          !N.shut &&
          (i < 0 ? !lead || lead.leave.some((q) => q.junction === N.lane.junction) : !lead)
        ) {
          this.said = ''
          const ok = this.ask(v, i + 1, Math.max(0, off + cur.t.length))
          if (ok) {
            for (const t of ok) {
              const j = lanes[t]!.lane.junction
              const q = { turn: t, junction: j, seq: ++this.seq }
              v.leave.push(q)
              this.active[j]!.push({ v, turn: t, seq: q.seq })
              if (this.courtesy[j]?.v === v) {
                this.courtesy[j] = null
              }
            }
            free = true
          }
        }
        if (!free) {
          const cross = !this.said.startsWith('no room')
          const why = this.lights[N.lane.junction] ? 'red light' : 'giving way'
          stop(d > -0.02 ? d : Math.max(0.001, off + cur.t.length - 0.1 * M), N.shut ? 'road closed' : why)
          if (
            v.v < 0.3 * M &&
            d < 1.5 * M &&
            cross &&
            (this.lights[N.lane.junction] ? v.still > 5 && this.light(nx) === 0 : v.still > 9)
          ) {
            const c = this.courtesy[N.lane.junction]
            if (!c || c.until < this.time) {
              this.courtesy[N.lane.junction] = { v, until: this.time + 6 }
            }
          }
          break
        }
      }
      off += cur.t.length
      i++
      cur = N
      if (cur.turn) {
        const mine = v.leave.find((q) => q.turn === nx)
        if (mine) {
          this.share(v, cur, off, mine.seq, long, stop, follow)
        }
      }
      if (off > H) {
        break
      }
    }
    // The turn it is on already.
    const here = lanes[v.lane]!
    for (let k = 0; k < 2; k++) {
      for (const g of k !== 0 ? this.crowds : this.guests) {
        const [dx, dy, c, s] = [g.x - v.x, g.y - v.y, Math.cos(v.h), Math.sin(v.h)]
        const ahead = dx * c + dy * s
        if (
          ahead > 0 &&
          ahead < 16 * M &&
          Math.abs(g.z - v.z) < 0.4 &&
          Math.abs(dy * c - dx * s) < (v.wid + g.wid) / 2 + 0.35 * M
        ) {
          follow(
            Math.max(0.01, ahead - (v.len + g.len) / 2 - 0.5 * M),
            Math.max(0, g.v * Math.cos(g.h - v.h)),
            'a guest',
          )
        }
      }
    }
    // In a turning circle the nose of a bus comes over the pavement: only when nobody is there.
    if (long && here.lane.turn === 'back') {
      for (const d of [0.4, 1.6, 3]) {
        const [u, q] = [v.len / 2 + d * M * 0.6, v.wid / 2 - 0.2 * M]
        if (
          [q, -q].some((e) =>
            this.people.near(
              v.x + Math.cos(v.h) * u + Math.sin(v.h) * e,
              v.y + Math.sin(v.h) * u - Math.cos(v.h) * e,
              v.z,
              1.1 * M,
            ),
          )
        ) {
          stop(Math.max(0.01, (d - 0.4) * 0.6 * M), 'people on the sidewalk')
          break
        }
      }
    }
    if (here.turn) {
      const mine = v.leave.find((q) => q.turn === v.lane)
      if (mine) {
        this.share(v, here, -v.s, mine.seq, long, stop, follow)
      }
      if (blink === 0) {
        blink = here.lane.turn === 'left' ? 1 : here.lane.turn === 'right' ? -1 : 0
      }
    }
    if (here.turn && here.junction?.control === 'roundabout') {
      blink = off < 4 * M || here.t.length - v.s < 7 * M ? -1 : 0
    }
    v.blink = blink
    const free = v.v > v0 ? Math.max(-SLOW * 1.4 * M, (v0 - v.v) / 0.3) : GO * M * (1 - (v.v / Math.max(0.01, v0)) ** 4)
    v.a = clamp(Math.min(acc, free), -HARD * M, GO * M)
  }
  /** Keep behind, or out of the way of, whoever was let into the junction first. */
  private share(
    v: Vehicle,
    T: LaneX,
    off: number,
    seq: number,
    long: boolean,
    stop: (gap: number, why: string) => void,
    follow: (gap: number, vl: number, why: string) => void,
  ) {
    // From here to the line before the junction.
    const at = v.lane === T.id ? -1 : v.route.indexOf(T.id)
    const before = at < 0 ? null : this.net.lanes[at !== 0 ? v.route[at - 1]! : v.lane]
    const line = before ? off - (before.t.length - before.stopAt) : 0
    for (const a of this.active[T.lane.junction]!) {
      if (a.v === v || a.seq > seq) {
        continue
      }
      const u = a.v
      for (const z of T.zones[long || u.len > 6 * this.M ? 1 : 0]) {
        if (z.other !== a.turn) {
          continue
        }
        const c = this.coord(u, a.turn)
        const r = c - u.len
        if (r > z.b1 + 0.02) {
          continue
        }
        const d = off + z.a0
        if (z.along && c >= z.b0) {
          follow(off + Math.max(r + z.shift, z.a0), u.v, 'queue')
        } else if (z.a0 < 0.15 && v.lane !== T.id) {
          stop(Math.max(0, line), 'somebody in the junction')
        } else if (d > -0.3 * this.M) {
          stop(Math.max(0, d - 0.3 * this.M), 'somebody in the junction')
        }
      }
    }
  }

  // -------------------------------------------------------------- pulling out and in

  private clear(v: Vehicle, m: Moves, lane: number) {
    const { net, M } = this
    const need = (u: Vehicle, d: number) =>
      d < 0.15 * M || (u.v > 0.05 * M && d < (u.v * u.v) / (2 * SLOW * 0.7 * M) + u.v * 1.3 + 0.6 * M)
    for (const u of this.on[lane]!) {
      const r = this.tail(u)
      if (r > m.high + 0.6 * M) {
        continue
      }
      if (u.s > m.low - 0.1 * M) {
        return false
      }
      if (need(u, m.low - u.s)) {
        return false
      }
      if (
        u.goal?.lane === lane &&
        u.goal.s > m.low - 2 * M &&
        u.goal.s - u.len < m.high &&
        u.route.length === 0 &&
        m.low - u.s < 14 * M
      ) {
        return false
      }
    }
    // Turned off, with its back still here.
    const L = net.lanes[lane]!
    for (const n of L.next) {
      for (const u of this.on[n]!) {
        if (L.t.length + this.tail(u) < m.high + 0.6 * M && u.trail.includes(lane)) {
          return false
        }
      }
    }
    const back = (l: number, d: number, deep: number): boolean => {
      for (const p of net.lanes[l]!.prev) {
        const len = net.lanes[p]!.t.length
        for (const u of this.on[p]!) {
          if (u.route[0] === l && need(u, d + len - u.s)) {
            return false
          }
        }
        if (d + len < 14 * M && deep < 3 && !back(p, d + len, deep + 1)) {
          return false
        }
      }
      return true
    }
    if (m.low < 14 * M && !back(lane, m.low, 0)) {
      return false
    }
    // Nor over a crossing with somebody on it.
    for (const c of L.crossings) {
      if (c.to > m.low && c.from < m.high + 2.5 * M && this.people.on(c.walk).length !== 0) {
        return false
      }
    }
    // Not in front of people on the pavement.
    if (
      !m.straight &&
      this.people.near(
        v.x - Math.cos(v.h) * v.len * 0.9 * m.gear[1]! * -1,
        v.y - Math.sin(v.h) * v.len * 0.9 * m.gear[1]! * -1,
        v.z,
        1.8 * M,
      )
    ) {
      return false
    }
    return true
  }
  private insert(v: Vehicle, lane: number) {
    const l = this.on[lane]!
    const i = l.findIndex((o) => o.s < v.s)
    if (i < 0) {
      l.push(v)
    } else {
      l.splice(i, 0, v)
    }
  }
  private manoeuvre(v: Vehicle, dt: number) {
    const { M, net } = this
    const m = must(v.moves, 'moves')
    const total = m.n
    // Slow to the next change of gear.
    const k = v.in ? total - v.at : v.at
    let left = v.in ? k : total - k
    const i0 = clamp(Math.round(k), 0, total)
    const g = m.gear[clamp(v.in ? i0 : i0 + 1, 1, total)]!
    for (let i = i0; v.in ? i >= 1 : i <= total; i += v.in ? -1 : 1) {
      if (i >= 1 && m.gear[i] !== g) {
        left = Math.abs(i - k)
        break
      }
    }
    const dist = Math.max(0, left * m.ds)
    const fast = (v.kind === 'bike' ? 2.4 : 1.9) * M
    let blocked = false
    if (!m.straight) {
      // Over the pavement: wait for whoever is walking there.
      const way = (v.in ? -g : g) * (v.len / 2 + 0.7 * M)
      blocked = this.people.near(v.x + Math.cos(v.h) * way, v.y + Math.sin(v.h) * way, v.z, 1.1 * M)
      // Nor swing a corner into anybody.
      if (v.mv < 2.5 * M) {
        for (const [u, q] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const) {
          const [a, b] = [(u * v.len) / 2 - u * 0.2 * M, (q * v.wid) / 2]
          blocked ||= this.people.near(
            v.x + Math.cos(v.h) * a - Math.sin(v.h) * b,
            v.y + Math.sin(v.h) * a + Math.cos(v.h) * b,
            v.z,
            (v.mv > 0.6 * M ? 0.85 : 0.4) * M,
          )
        }
      }
      // Nor into the side of a bus that comes past.
      for (const u of this.list) {
        if (
          u !== v &&
          u.state === 'lane' &&
          u.len > 6 * M &&
          u.v > 0.2 * M &&
          Math.abs(u.x - v.x) < 2.6 &&
          Math.abs(u.y - v.y) < 2.6 &&
          Math.abs(u.z - v.z) < 0.6 &&
          overlaps(
            v.x,
            v.y,
            v.h,
            v.len / 2 + 0.3 * M,
            v.wid / 2 + 0.25 * M,
            u.x,
            u.y,
            u.h,
            u.len / 2 + 0.4 * M,
            u.wid / 2 + 0.1 * M,
          ) > 0
        ) {
          blocked = true
        }
      }
      // Whoever stands there and talks has to be passed some time.
      if (v.still > 8) {
        blocked = false
      }
    }
    // Coming out just before a crossing, with somebody on it.
    if (!v.in && v.lane >= 0) {
      for (const c of net.lanes[v.lane]!.crossings) {
        if (!c.soft && c.to > v.s - 0.5 * M && c.from < v.s + 2.2 * M && this.people.on(c.walk).length !== 0) {
          blocked = true
        }
      }
    }
    const last = left === (v.in ? k : total - k)
    const target = blocked ? 0 : Math.min(fast, Math.sqrt(2 * 1.4 * M * dist) + (last && !v.in ? fast : 0.05 * M))
    v.mv += clamp(target - v.mv, -4 * M * dt, 1.6 * M * dt)
    v.at = Math.min(total, v.at + (Math.max(0, v.mv) * dt) / m.ds)
    v.still = v.mv < 0.05 * M ? v.still + dt : 0
    v.why = blocked ? 'people on the sidewalk' : ''
    this.axle(v)
    if (v.kind === 'bike') {
      // A bicycle needs a little room to turn as well.
      const mid = v.len / 2 - v.back
      const [x, y] = [v.x - Math.cos(v.h) * mid, v.y - Math.sin(v.h) * mid]
      const most = (v.mv * dt) / (0.8 * M)
      v.h = wrap(v.ph + clamp(wrap(v.h - v.ph), -most, most))
      v.x = x + Math.cos(v.h) * mid
      v.y = y + Math.sin(v.h) * mid
    }
    v.a = 0
    v.v = v.mv
    if (v.in && v.lane >= 0 && total - v.at < m.free) {
      const l = this.on[v.lane]!
      l.splice(l.indexOf(v), 1)
      v.lane = -1
      v.keep = Infinity
    }
    if (v.at < total) {
      return
    }
    v.moves = null
    if (v.in) {
      const g2 = must(v.goal, 'goal')
      if (v.lane >= 0) {
        const l = this.on[v.lane]!
        l.splice(l.indexOf(v), 1)
        v.lane = -1
      }
      v.keep = Infinity
      v.goal = null
      v.state = 'parked'
      v.place = g2.place
      v.v = v.mv = 0
      v.blink = 0
      v.trail = []
      const done = v.arrived
      v.arrived = null
      done?.(v)
    } else {
      v.state = 'lane'
      v.v = v.mv
      v.keep = Infinity
      const mid = v.len / 2 - v.back
      v.lat = 0
      v.rear = { x: v.x - Math.cos(v.h) * mid, y: v.y - Math.sin(v.h) * mid }
      if (this.gapFor.get(v.lane)?.v === v) {
        this.gapFor.delete(v.lane)
      }
    }
  }
  /** Where the body is, from the back axle. */
  private axle(v: Vehicle) {
    const m = must(v.moves, 'moves')
    const f = clamp(v.in ? m.n - v.at : v.at, 0, m.n)
    const i = Math.min(m.n - 1, Math.floor(f))
    const t = f - i
    const p = m.pts
    const [x, y] = [p[i * 3]! + (p[i * 3 + 3]! - p[i * 3]!) * t, p[i * 3 + 1]! + (p[i * 3 + 4]! - p[i * 3 + 1]!) * t]
    v.h = p[i * 3 + 2]! + wrap(p[i * 3 + 5]! - p[i * 3 + 2]!) * t
    const mid = v.len / 2 - v.back
    v.x = x + Math.cos(v.h) * mid
    v.y = y + Math.sin(v.h) * mid
    if (v.in && v.slip) {
      const k = Math.max(0, 1 - (v.at * m.ds) / (2 * this.M))
      if (k === 0) {
        v.slip = null
      } else {
        v.x += v.slip.x * k
        v.y += v.slip.y * k
        v.h += v.slip.h * k
      }
    }
  }
  /** The front axle is steered along the lane, a little wide in the bends, and the back one rolls after it. */
  pose(v: Vehicle) {
    const { lanes } = this.net
    const at = (back: number, o: Point) => {
      let s = v.s - back
      let l = v.lane
      for (let k = v.trail.length - 1; s < 0 && k >= 0; k--) {
        l = v.trail[k]!
        s += lanes[l]!.t.length
      }
      for (let k = 0; s > lanes[l]!.t.length && k < v.route.length && l === (k !== 0 ? v.route[k - 1] : v.lane); k++) {
        s -= lanes[l]!.t.length
        l = v.route[k]!
      }
      lanes[l]!.t.at(s, o)
    }
    const front = v.len - v.back - v.base
    at(front + v.base, p_)
    const [bx, by, bz] = [p_.x, p_.y, p_.z]
    v.rear ??= { x: bx, y: by }
    // How sharp the bend is about here, and so how far to swing out for the back to make it.
    at(front + v.base * 0.75, p_)
    at(front - v.base * 0.75, q_)
    const bend = Math.atan2(p_.dx * q_.dy - p_.dy * q_.dx, p_.dx * q_.dx + p_.dy * q_.dy) / (v.base * 1.5)
    const most = (v.len > 6 * this.M ? 0.85 : 0.5) * this.M
    const out = clamp(
      bend *
        v.base *
        v.base *
        (v.len <= 6 * this.M || (!lanes[v.lane]!.turn && v.leave.length === 0) ? 0.25 : bend > 0 ? 0.36 : 0.14),
      -most,
      most,
    )
    at(front, q_)
    if (v.kind === 'bike') {
      const want =
        lanes[v.lane]!.turn || v.blink > 0 || v.goal?.kind === 'place'
          ? 0
          : clamp(
              (lanes[v.lane]!.lane.width !== 0 ? lanes[v.lane]!.lane.width : 3 * this.M) / 2 - 0.75 * this.M,
              0,
              0.75 * this.M,
            )
      v.lat += clamp(want - v.lat, -0.006 * v.v, 0.006 * v.v)
    }
    if (v.len > 6 * this.M) {
      // Tight round a turning circle: the front swings out over the pavement otherwise.
      const back =
        lanes[v.lane]!.lane.turn === 'back' ||
        (lanes[v.route[0]!]?.lane.turn === 'back' && lanes[v.lane]!.t.length - v.s < 8 * this.M)
      const want = back ? -0.5 * this.M : lanes[v.lane]!.turn || v.leave.length !== 0 ? 0 : 0.28 * this.M
      v.lat += clamp(want - v.lat, -0.012 * v.v, 0.012 * v.v)
    }
    const [fx, fy] = [q_.x + q_.dy * (out + v.lat), q_.y - q_.dx * (out + v.lat)]
    let [dx, dy] = [fx - v.rear.x, fy - v.rear.y]
    const d = or(Math.hypot(dx, dy), 1)
    dx /= d
    dy /= d
    v.rear.x = fx - dx * v.base
    v.rear.y = fy - dy * v.base
    v.h = Math.atan2(dy, dx)
    const mid = v.len / 2 - v.back
    v.x = v.rear.x + dx * mid
    v.y = v.rear.y + dy * mid
    v.z = bz + ((q_.z - bz) * mid) / v.base
    v.pitch = Math.atan2(q_.z - bz, v.base)
  }

  // -------------------------------------------------------------- everybody

  step(dt: number, time: number) {
    this.time = time
    const { net, M } = this
    const { lanes } = net
    changeLights(this, dt)
    for (const list of this.on) {
      for (let i = 0; i < list.length; i++) {
        if (list[i]!.state === 'lane' && list[i]!.thrown <= time) {
          this.think(list[i]!, i)
        }
      }
    }
    for (const v of this.list) {
      if (v.state === 'off' || v.state === 'parked') {
        continue
      }
      v.px = v.x
      v.py = v.y
      v.pz = v.z
      v.ph = v.h
      v.pp = v.pitch
      if (v.thrown > time) {
        v.v = 0
        v.still = 0
        continue
      }
      if (v.state === 'wait') {
        const m = must(v.moves, 'moves')
        const lane = v.from
        v.still += dt
        v.why = 'pulling out'
        v.blink = 1
        // Not without the rider.
        if (v.kind === 'bike' && v.riders.length === 0) {
          v.still = 0
          v.tries += dt
          if (v.tries > 14) {
            this.mounting.delete(v)
            this.gaveUp(v)
          }
          continue
        }
        if (v.place < 0 && v.still > 14) {
          this.mounting.delete(v)
          this.gaveUp(v)
          continue
        }
        if (v.still < 0.8 || lane < 0 || this.swinging(v)) {
          continue
        }
        const hold = this.gapFor.get(lane)
        if (hold && hold.v !== v && hold.until > time) {
          continue
        }
        if (hold && hold.until <= time) {
          this.gapFor.delete(lane)
        }
        if (this.clear(v, m, lane)) {
          if (v.place >= 0) {
            this.parked[v.place] = -1
            v.place = -1
          }
          v.state = 'move'
          v.tries = 0
          this.mounting.delete(v)
          this.movers.push(v)
          v.lane = lane
          v.trail = []
          v.s = m.s
          v.keep = m.low
          v.mv = 0
          v.still = 0
          this.insert(v, lane)
        } else if (
          v.still > 7 &&
          !hold &&
          v.still % 24 < 12 &&
          !this.on[lane]!.some((u) => this.tail(u) < m.high && u.s > m.low - 0.1 * M)
        ) {
          this.gapFor.set(lane, { v, low: m.low, until: time + 8 })
        }
        continue
      }
      if (v.state === 'move') {
        this.manoeuvre(v, dt)
        continue
      }
      const was = v.v
      v.v = Math.max(0, v.v + v.a * dt)
      v.s += ((was + v.v) / 2) * dt
      v.still = v.v < 0.05 * M ? v.still + dt : 0
      // On to the next lane.
      while (v.s >= lanes[v.lane]!.t.length) {
        const next = v.route[0]
        if (next === undefined) {
          this.note('ran out of road')
          v.s = lanes[v.lane]!.t.length - 1e-3
          v.v = 0
          break
        }
        v.route.shift()
        const l = this.on[v.lane]!
        const i = l.indexOf(v)
        l.splice(i, 1)
        if (i > 0) {
          this.note('cut in line')
        }
        v.s -= lanes[v.lane]!.t.length
        v.trail.push(v.lane)
        // Only what its body is still on: round a small block it would meet itself.
        for (let k = v.trail.length - 1, d = v.s; k >= 0; k--) {
          d += lanes[v.trail[k]!]!.t.length
          if (d > v.len + 0.4) {
            v.trail.splice(0, k)
            break
          }
        }
        v.lane = next
        this.on[next]!.push(v)
      }
      // Out of the junction, back bumper and all.
      for (let k = v.leave.length - 1; k >= 0; k--) {
        const q = v.leave[k]!
        if (this.coord(v, q.turn) - v.len <= lanes[q.turn]!.t.length) {
          // The lights changed before it got there.
          if (
            this.lights[q.junction] &&
            !v.siren &&
            this.light(q.turn) !== 0 &&
            v.lane !== q.turn &&
            !v.trail.includes(q.turn) &&
            v.leave.length === 1
          ) {
            const d = lanes[v.lane]!.stopAt - v.s
            if (d > 0 && (v.v * v.v) / (2 * d) < (this.light(q.turn) === 2 ? 4 : 3) * M) {
              this.drop1(v, k)
            }
          }
          continue
        }
        this.drop1(v, k)
      }
      this.pose(v)
      this.arriving(v, time)
    }
  }
  private drop1(v: Vehicle, k: number) {
    const q = v.leave[k]!
    const a = this.active[q.junction]!
    a.splice(
      a.findIndex((o) => o.v === v && o.turn === q.turn),
      1,
    )
    v.leave.splice(k, 1)
  }

  private arriving(v: Vehicle, time: number) {
    const g = v.goal
    if (!g) {
      return
    }
    const { M, net } = this
    if (
      v.still > 14 &&
      Math.floor(v.still * 10) % 60 === 0 &&
      v.leave.length === 0 &&
      (v.why === 'red light' || v.why === 'road closed' || v.why === 'queue' || v.why === 'giving way')
    ) {
      this.replan(v)
    }
    if (g.lane !== v.lane || v.route.length !== 0) {
      return
    }
    const d = g.s - v.s
    if (g.kind === 'kerb') {
      if (d < 0.25 * M && v.v < 0.1 * M && v.hold <= time) {
        v.goal = null
        const done = v.arrived
        v.arrived = null
        done?.(v)
      }
      return
    }
    const p = net.map.parking[g.place]!
    const m = must(this.swing(p, v))
    if (d < 22 * M && m.straight) {
      v.keep = Math.min(v.s - v.len, Math.max(m.low - 0.2 * M, v.s - v.len - 7 * M))
    }
    if (d > 0.25 * M || v.v > 0.1 * M) {
      return
    }
    // Room to back into?
    const l = this.on[v.lane]!
    const next = l[l.indexOf(v) + 1]
    if (m.straight && next && next.s > m.low - 0.1 * M) {
      v.keep = v.s - v.len
      if (v.still > 1) {
        v.why = 'no room to park'
        this.elsewhere(v)
      }
      return
    }
    if (this.swinging(v)) {
      return
    }
    v.state = 'move'
    this.movers.push(v)
    v.in = true
    v.moves = m
    v.at = 0
    v.mv = 0
    v.keep = m.low
    const [x, y, h] = [v.x, v.y, v.h]
    v.slip = null
    this.axle(v)
    v.slip = { x: x - v.x, y: y - v.y, h: wrap(h - v.h) }
    v.x = x
    v.y = y
    v.h = h
  }
  private movers: Array<Vehicle> = []
  /** Bicycles at the kerb. */
  private readonly mounting = new Set<Vehicle>()
  /** They got off again. */
  gaveUp: (v: Vehicle) => void = () => {}
  /** Is anybody backing or swinging in or out near here? */
  busyAt(x: number, y: number, r: number) {
    return this.list.some((u) => u.state === 'move' && Math.hypot(u.x - x, u.y - y) < r)
  }
  /** Somebody else is swinging about just here. */
  private swinging(v: Vehicle) {
    this.movers = this.movers.filter((u) => u.state === 'move')
    // Somebody getting on a bicycle just here.
    for (const u of this.mounting) {
      if (
        u !== v &&
        u.state === 'wait' &&
        (v.kind !== 'bike' || u.still > v.still) &&
        Math.abs(u.z - v.z) < 1 &&
        Math.hypot(u.x - v.x, u.y - v.y) < (v.kind === 'bike' ? 2.4 : v.len / this.M + 2) * this.M
      ) {
        return true
      }
    }
    return this.movers.some((u) => u !== v && Math.abs(u.z - v.z) < 1 && Math.hypot(u.x - v.x, u.y - v.y) < 11 * this.M)
  }
  /** Another place nearby will do as well, or the same one after a lap. */
  elsewhere: (v: Vehicle) => void = () => {}

  /** Two vehicles in the same place at once? For the checks. */
  clashes(slack = 0.02): Array<[Vehicle, Vehicle, number]> {
    const out: Array<[Vehicle, Vehicle, number]> = []
    const cell = 2
    const grid = new Map<number, Array<Vehicle>>()
    for (const v of this.list) {
      if (v.state === 'off') {
        continue
      }
      const k = Math.floor(v.x / cell) * 8192 + Math.floor(v.y / cell)
      for (const dx of [-1, 0, 1]) {
        for (const dy of [-1, 0, 1]) {
          for (const u of grid.get(k + dx * 8192 + dy) ?? []) {
            if (Math.abs(u.z - v.z) > 0.5 || (u.state === 'parked' && v.state === 'parked')) {
              continue
            }
            const deep = overlaps(
              v.x,
              v.y,
              v.h,
              v.len / 2 - slack,
              v.wid / 2 - slack,
              u.x,
              u.y,
              u.h,
              u.len / 2 - slack,
              u.wid / 2 - slack,
            )
            if (deep > 0) {
              out.push([v, u, deep])
            }
          }
        }
      }
      const l = grid.get(k)
      if (l) {
        l.push(v)
      } else {
        grid.set(k, [v])
      }
    }
    return out
  }
}
