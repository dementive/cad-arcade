import { must, or } from '../../core/must'
import { face, fileOf, GOING, hidden, INSIDE, makeWay, pickFight, settle, steer, steppedOn, whereToFall } from './crowd'
import {
  AGES,
  beats,
  CHARGE,
  CLAIM,
  CREWS,
  EDGE,
  type Kind,
  kind,
  powerOf,
  type SpecialId,
  type Upgrades,
} from './roster'
import { reachOf, SELL, SLOT_AT, SLOTS, type Turret, type TurretId, turret, turretsOf } from './turrets'

/*
 * The whole battle without a picture: steps of 1/30 s, no three, no page. `s` runs along the lane from shop 0 to
 * shop 1, `t` across it, `h` is height above the floor. The scene only draws what is in here.
 */

export const STEP = 1 / 30
export const CROWD = 24
/** After this the walls start to give, so nobody is here all night. */
export const LATE = 360

export interface Lane {
  L: number
  /** Half the width people can walk on. */
  half: (s: number) => number
}

export type Order = 'attack' | 'hold' | 'back'
export type State = 'walk' | 'wind' | 'rest' | 'down' | 'gone'

let ids = 0
export class Unit {
  readonly id = ++ids
  state: State = 'walk'
  timer = 0
  /** Length of the state, to know how far through it is. */
  span = 1
  /** Being knocked about. The feet have nothing to do with it. */
  vs = 0
  vt = 0
  h = 0
  vh = 0
  /** How fast the feet carry it, and where it wants to get to at what pace. */
  gs = 0
  gt = 0
  goS = 0
  goT = 0
  pace = 0
  /** The column it walks in: its own idea of the way there, kept for a while once made up. */
  lane: number
  keep = 0
  /** How long somebody has been in the way, and who wants past this one. */
  stuck = 0
  /** Has a target but no room to get at it: stands a row back. */
  waits = false
  asked = 0
  askT = 0
  askR = 0
  /** Where it means to stand to hit its target, from the middle of the target. */
  spot: { s: number; t: number } | null = null
  /** Eased push from whoever stands too close. */
  es = 0
  et = 0
  /** How many of the other side have their eye on this one, and which of them this one is for its own target. */
  eyed = 0
  turnOf = 0
  walked = 0
  face: number
  /** Which way it turns while it falls over, so as not to land on anybody. */
  lie = 0
  /** As it was a step ago. The picture is drawn somewhere between then and now. */
  readonly was = { s: 0, t: 0, h: 0, face: 0, walked: 0 }
  hp: number
  max: number
  dmg: number
  target: Unit | null = null
  atShop = false
  look = 0
  blows = 0
  streak = 0
  hurt = 0
  stun = 0
  tough = 0
  slow = 0
  touched = false
  again: boolean
  senior = 0
  build = 12
  born = 0
  /** Where it stands when told to hold. */
  post: { p: number; t: number } | null = null
  home: number
  lean = 0
  second = 0
  readonly team: 0 | 1
  readonly k: Kind
  s: number
  t: number
  readonly twist: boolean
  constructor(team: 0 | 1, k: Kind, s: number, t: number, twist: boolean) {
    this.team = team
    this.k = k
    this.s = s
    this.t = t
    this.twist = twist
    this.face = team !== 0 ? Math.PI : 0
    this.hp = this.max = k.hp
    this.dmg = k.dmg
    this.home = this.lane = this.goT = t
    this.goS = s
    this.keepOld()
    this.again = twist && k.id === 'apprentice'
    if (k.fly) {
      this.h = 0
    }
  }
  get alive() {
    return this.state !== 'down' && this.state !== 'gone'
  }
  keepOld() {
    const { was } = this
    was.s = this.s
    was.t = this.t
    was.h = this.h
    was.face = this.face
    was.walked = this.walked
  }
}

export interface Shot {
  id: number
  team: 0 | 1
  from: { s: number; t: number; h: number }
  to: { s: number; t: number; h: number }
  target: Unit | null
  shooter: Unit | null
  kind: Kind['id'] | TurretId
  /** From which slot of the shop, if no worker threw it. */
  slot: number
  at: number
  time: number
  lob: number
  dmg: number
  splash: number
  shove: number
  bounce: number
  pierce: boolean
}
export interface Puddle {
  s: number
  t: number
  r: number
  left: number
  team: 0 | 1
}
export interface Act {
  id: SpecialId | 'vise'
  slot?: number
  power?: number
  team: 0 | 1
  age: number
  time: number
  s: number
  t: number
  done: Set<number>
  next: number
}

export type Event =
  | { is: 'hire'; u: Unit }
  | { is: 'swing'; u: Unit }
  | { is: 'contact'; u: Unit; s: number; t: number; big: number }
  | { is: 'hurt'; u: Unit; dmg: number; edge: boolean; dir: number; by: Kind['id'] | 'thing' }
  | { is: 'down'; u: Unit; dir: number; by: Unit | null }
  | { is: 'again'; u: Unit }
  | { is: 'shoot'; shot: Shot }
  | { is: 'land'; shot: Shot; s: number; t: number }
  | { is: 'wall'; team: 0 | 1; dmg: number; s: number; t: number; heavy: boolean }
  | { is: 'age'; team: 0 | 1; age: number }
  | { is: 'special'; team: 0 | 1; id: SpecialId; s: number }
  | { is: 'tap'; s: number; t: number }
  | { is: 'vise'; team: 0 | 1; s: number; t: number }
  | { is: 'crash'; s: number; t: number }
  | { is: 'air'; team: 0 | 1; slot: number }
  | { is: 'zap'; team: 0 | 1; slot: number; id: TurretId; s: number; t: number; h: number }
  | { is: 'slot'; team: 0 | 1; slot: number }
  | { is: 'turret'; team: 0 | 1; slot: number; id: TurretId | null }
  | { is: 'order'; team: 0 | 1; order: Order }
  | { is: 'lookout'; team: 0 | 1 | -1 }
  | { is: 'late' }
  | { is: 'claim'; team: 0 | 1; money: number }
  | { is: 'over'; winner: 0 | 1 }

/** Something bought into a slot of the shop. */
export interface Gun {
  k: Turret
  cool: number
  /** Whom it is looking at, for the picture. */
  target: Unit | null
  /** Seconds since it last went off. */
  since: number
  shots: number
  born: number
}

export interface Side {
  money: number
  xp: number
  age: number
  walls: number
  wallsMax: number
  order: Order
  /** Where the line is held, measured from the own shop. */
  hold: number
  cool: [number, number, number]
  charge: number
  /** Slots that are paid for, in order, and what is in each. */
  slots: Array<Gun | null>
  up: Upgrades
  simul: number
  dark: number
  hired: number
  spent: number
  kills: number
  lost: number
  dealt: number
  /** Damage by kind of worker, for the checks and the result. */
  work: Partial<Record<Kind['id'], number>>
  peak: number
  /** Thirds of the shop the insurance has already paid for. */
  claims: number
}

const side = (up: Upgrades): Side => {
  const walls = AGES[0]!.walls * (1 + up.walls * 0.1)
  return {
    money: 100 + up.start * 25,
    xp: 0,
    age: 0,
    walls,
    wallsMax: walls,
    order: 'attack',
    hold: 40,
    cool: [0, 0, 0],
    charge: 0.35,
    slots: [],
    up,
    simul: 0,
    dark: 0,
    hired: 0,
    spent: 0,
    kills: 0,
    lost: 0,
    dealt: 0,
    work: {},
    peak: 0,
    claims: 0,
  }
}

/** The gate of each shop: nobody walks past it. */

/** Read afresh: whatever hit it may have killed it. */
const alive = (u: Unit) => u.alive

export class Sim {
  time = 0
  over: 0 | 1 | null = null
  units: Array<Unit> = []
  shots: Array<Shot> = []
  puddles: Array<Puddle> = []
  acts: Array<Act> = []
  events: Array<Event> = []
  sides: [Side, Side]
  lookout: 0 | 1 | -1 = -1
  private lookFor = 0
  private late = false
  private full = 0
  private seed: number
  private shotIds = 0
  private tidy = 0
  /** Room for the pushes of a step. */
  scratch = new Float32Array(256)
  /** How far the foremost fighter with a hand weapon has got, per side: throwers stay behind that. */
  lead: [number, number] = [0, 0]

  readonly lane: Lane
  constructor(lane: Lane, ups: [Upgrades, Upgrades], seed = 1) {
    this.lane = lane
    this.sides = [side(ups[0]), side(ups[1])]
    this.seed = (seed * 48271 + 11) % 2147483647 !== 0 ? (seed * 48271 + 11) % 2147483647 : 1
  }
  rnd() {
    this.seed = (this.seed * 48271) % 2147483647
    return this.seed / 2147483647
  }

  /** Distance from the own shop. */
  prog(team: 0 | 1, s: number) {
    return team !== 0 ? this.lane.L - s : s
  }
  at(team: 0 | 1, p: number) {
    return team !== 0 ? this.lane.L - p : p
  }
  of(team: 0 | 1) {
    return this.units.filter((u) => u.team === team && u.alive)
  }
  count(team: 0 | 1) {
    let n = 0
    for (const u of this.units) {
      if (u.team === team && u.alive) {
        n++
      }
    }
    return n
  }
  /** How far a side's foremost fighter has got; 0 with nobody out. */
  front(team: 0 | 1) {
    let best = 0
    for (const u of this.units) {
      if (u.team === team && u.alive && !u.k.fly) {
        best = Math.max(best, this.prog(team, u.s))
      }
    }
    return best
  }

  // What a shop can do. The rivals go through the same doors.

  why(team: 0 | 1, slot: number): 'ok' | 'money' | 'cool' | 'full' | 'over' {
    const x = this.sides[team]
    const k = CREWS[x.age]![slot]!
    if (this.over !== null) {
      return 'over'
    }
    if (x.cool[slot]! > 0) {
      return 'cool'
    }
    if (x.money < k.cost) {
      return 'money'
    }
    if (this.count(team) >= CROWD) {
      return 'full'
    }
    return 'ok'
  }
  hire(team: 0 | 1, slot: number) {
    if (this.why(team, slot) !== 'ok') {
      return false
    }
    const x = this.sides[team]
    const k = CREWS[x.age]![slot]!
    x.money -= k.cost
    x.spent += k.cost
    x.cool[slot] = k.cool
    this.spawn(team, k, INSIDE)
    return true
  }
  private spawn(team: 0 | 1, k: Kind, p: number, t?: number) {
    const x = this.sides[team]
    x.hired++
    // Everybody has a side of the road they would rather walk on, spread as evenly as numbers get.
    const w = Math.max(1, this.lane.half(this.at(team, 20)) - k.r - 0.5)
    const home =
      (k.shot ?? 0) !== 0 && !k.fly
        ? fileOf(this.lane.half(this.at(team, 20)), k.r, this.file(team))
        : (((x.hired * 0.618034) % 1) * 2 - 1) * w * (k.fly ? 0.9 : k.role === 'heavy' ? 0.25 : 0.55)
    const u = new Unit(team, k, this.at(team, p), t ?? home * 0.2, x.up.twists.includes(k.id))
    u.home = u.lane = u.goT = t ?? home
    u.born = this.time
    u.look = this.rnd() * 0.2
    this.units.push(u)
    x.peak = Math.max(x.peak, this.count(team))
    this.events.push({ is: 'hire', u })
    this.tidy = 0
    return u
  }
  /** For measuring: both shops full, all the time, with every turret they can have, and nobody wins. */
  muster(n: number) {
    this.full = n
    for (const team of [0, 1] as const) {
      const x = this.sides[team]
      x.walls = x.wallsMax = 1e9
      x.slots = turretsOf[x.age]!.map((k) => ({ k, cool: 1, target: null, since: 9, shots: 0, born: 0 }))
      for (let i = 0; i < n; i++) {
        this.spawn(team, CREWS[x.age]![i % 3]!, 12 + (this.lane.L / 2 - 18) * (i / n))
      }
    }
  }
  /** The file at the side of the road with the fewest throwers in it. */
  private file(team: 0 | 1) {
    const n = [0, 0, 0.5, 0.5]
    for (const u of this.units) {
      if (u.team === team && u.alive && (u.k.shot ?? 0) !== 0 && !u.k.fly) {
        n[(Math.abs(u.home) < 9 ? 2 : 0) + (u.home > 0 ? 1 : 0)]!++
      }
    }
    return n.indexOf(Math.min(...n))
  }
  /** What the next age costs. Once the other shop has it, there is one second-hand. */
  toll(team: 0 | 1) {
    const x = this.sides[team]
    const next = AGES[x.age + 1]
    return next ? Math.round((next.cost * (this.sides[team !== 0 ? 0 : 1].age > x.age ? 0.6 : 1)) / 10) * 10 : 0
  }
  canAge(team: 0 | 1): 'ok' | 'money' | 'xp' | 'last' {
    const x = this.sides[team]
    const next = AGES[x.age + 1]
    return !next ? 'last' : x.xp < next.xp ? 'xp' : x.money < this.toll(team) ? 'money' : 'ok'
  }
  age(team: 0 | 1) {
    if (this.canAge(team) !== 'ok' || this.over !== null) {
      return false
    }
    const x = this.sides[team]
    const cost = this.toll(team)
    x.age++
    const a = AGES[x.age]!
    x.money -= cost
    x.spent += cost
    const share = x.walls / x.wallsMax
    x.wallsMax = a.walls * (1 + x.up.walls * 0.1)
    x.walls = x.wallsMax * Math.min(1, share + 0.12)
    x.cool = [0, 0, 0]
    // Whoever is still out there has seniority now: patched up and a quarter better.
    for (const u of this.of(team)) {
      u.senior++
      u.max *= 1.25
      u.dmg *= 1.25
      u.hp = u.max
    }
    this.events.push({ is: 'age', team, age: x.age })
    return true
  }
  /** What the next slot costs, or nothing when there are no more. */
  slotCost(team: 0 | 1) {
    return SLOTS[this.sides[team].slots.length]
  }
  canSlot(team: 0 | 1) {
    const cost = this.slotCost(team)
    return this.over === null && cost !== undefined && this.sides[team].money >= cost
  }
  buySlot(team: 0 | 1) {
    if (!this.canSlot(team)) {
      return false
    }
    const x = this.sides[team]
    const cost = must(this.slotCost(team))
    x.money -= cost
    x.spent += cost
    x.slots.push(null)
    this.events.push({ is: 'slot', team, slot: x.slots.length - 1 })
    return true
  }
  /** What a turret costs in a slot, less what the one that is in it still fetches. */
  gunCost(team: 0 | 1, slot: number, id: TurretId) {
    const now = this.sides[team].slots[slot]
    return Math.max(0, turret[id].cost - (now ? this.worth(now) : 0))
  }
  worth(g: Gun) {
    return Math.round((g.k.cost * SELL) / 5) * 5
  }
  canGun(team: 0 | 1, slot: number, id: TurretId) {
    const x = this.sides[team]
    const now = x.slots[slot]
    return (
      this.over === null &&
      now !== undefined &&
      now?.k.id !== id &&
      turret[id].age === x.age &&
      x.money >= this.gunCost(team, slot, id)
    )
  }
  buyGun(team: 0 | 1, slot: number, id: TurretId) {
    if (!this.canGun(team, slot, id)) {
      return false
    }
    const x = this.sides[team]
    const cost = this.gunCost(team, slot, id)
    x.money -= cost
    x.spent += cost
    x.slots[slot] = { k: turret[id], cool: 1.4, target: null, since: 9, shots: 0, born: this.time }
    this.events.push({ is: 'turret', team, slot, id })
    return true
  }
  sellGun(team: 0 | 1, slot: number) {
    const x = this.sides[team]
    const now = x.slots[slot]
    if (!now || this.over !== null) {
      return false
    }
    x.money += this.worth(now)
    x.slots[slot] = null
    this.events.push({ is: 'turret', team, slot, id: null })
    return true
  }
  order(team: 0 | 1, order: Order) {
    const x = this.sides[team]
    if (order === 'hold') {
      const mine = this.of(team)
        .filter((u) => !u.k.fly)
        .map((u) => this.prog(team, u.s))
        .sort((a, b) => b - a)
      const theirs = this.lane.L - this.front(team !== 0 ? 0 : 1)
      // Where the third man is, not the hero out in front; never so far out that it is an attack.
      x.hold = Math.max(34, Math.min(this.lane.L - 46, (mine[Math.min(2, mine.length - 1)] ?? 40) + 2, theirs - 8))
    }
    x.order = order
    this.tidy = 0
    this.events.push({ is: 'order', team, order })
  }
  special(team: 0 | 1) {
    const x = this.sides[team]
    if (x.charge < 1 || this.over !== null) {
      return false
    }
    x.charge = 0
    const { id } = AGES[x.age]!.special
    const foes = this.of(team !== 0 ? 0 : 1)
    const act: Act = { id, team, age: x.age, time: 0, s: this.at(team, 0), t: 0, done: new Set(), next: 0 }
    if (id === 'taps') {
      const near = foes.reduce((m, u) => Math.min(m, this.prog(team, u.s)), this.lane.L - 24)
      act.s = this.at(team, near + 9)
    } else if (id === 'rapid') {
      act.s = this.crowd(foes, 17) ?? this.at(team, this.lane.L * 0.7)
    } else if (id === 'simul') {
      x.simul = 9
    } else if (id === 'dark') {
      x.dark = 9
    }
    this.acts.push(act)
    this.events.push({ is: 'special', team, id, s: act.s })
    return true
  }
  /** Where along the lane most of them are. */
  private crowd(list: Array<Unit>, reach: number) {
    let best: number | null = null
    let most = 0
    for (const u of list) {
      const n = list.reduce((sum, v) => sum + (Math.abs(v.s - u.s) < reach ? v.k.cost : 0), 0)
      if (n > most) {
        most = n
        best = u.s
      }
    }
    return best
  }

  // Blows.

  hit(
    v: Unit,
    dmg: number,
    by: Unit | null,
    o: {
      shove?: number | undefined
      dir?: number | undefined
      thrown?: boolean | undefined
      name?: Kind['id'] | 'thing' | undefined
      team?: 0 | 1 | undefined
      gun?: boolean | undefined
    } = {},
  ) {
    if (!v.alive) {
      return
    }
    let edge = false
    if (by) {
      if (beats(by.k.role, v.k.role)) {
        dmg *= EDGE
        edge = true
      }
      if (by.k.robot && this.sides[by.team].dark > 0) {
        dmg *= 1.35
      }
      if (by.twist) {
        if (by.k.id === 'oldhand' && by.blows === 1) {
          dmg *= 3
        }
        if (by.k.id === 'probe' && !v.touched) {
          dmg *= 3
        }
      }
    }
    if (v.twist) {
      if (v.k.id === 'kneemill' && v.hp < v.max / 2) {
        dmg *= 0.5
      }
      if (v.k.id === 'vmc' && o.thrown) {
        dmg /= 3
      }
    }
    v.touched = true
    const dir = o.dir ?? (by ? or(Math.sign(v.s - by.s), 1) : 1)
    const share = Math.min(1, dmg / v.max)
    // A tap on the shoulder moves nobody; a hammer does.
    const push = ((o.shove ?? by?.k.shove ?? 0) * 1.35 + 44 * Math.max(0, share - 0.1)) / v.k.mass ** 0.75
    if (push > 2) {
      v.vs += dir * push
      if (push > 11) {
        v.vt += (this.rnd() - 0.5) * push * 0.4
      }
    }
    if (push > 11 && !v.k.fly) {
      v.vh = Math.max(v.vh, Math.min(26, push * 0.55))
    }
    if (push > 15 && v.tough <= 0 && v.k.mass < 3) {
      v.stun = Math.max(v.stun, Math.min(0.6, push * 0.014))
      v.tough = 1.6
      v.streak = 0
      if (v.state === 'wind') {
        v.state = 'walk'
        v.timer = 0
      }
    }
    const taken = Math.min(v.hp, dmg)
    v.hp -= dmg
    v.hurt = 0.22
    const team = by?.team ?? o.team
    if (team !== undefined && team !== v.team) {
      const x = this.sides[team]
      x.dealt += taken
      if (by) {
        x.work[by.k.id] = (x.work[by.k.id] ?? 0) + taken
      }
      const worth = (taken / v.max) * v.k.cost
      x.charge = Math.min(1, x.charge + worth / (900 * [1, 1.5, 2.2, 3.2, 4.6][x.age]!))
    }
    this.events.push({ is: 'hurt', u: v, dmg, edge, dir, by: by?.k.id ?? o.name ?? 'thing' })
    if (v.hp <= 0) {
      this.fall(v, by, dir, team, o.gun)
    }
  }
  private fall(v: Unit, by: Unit | null, dir: number, team?: 0 | 1, gun = false) {
    if (v.again) {
      // Goes down, gets up. Still not being paid enough.
      v.again = false
      v.hp = v.max * 0.6
      v.stun = 1.5
      v.tough = 3
      v.vs += dir * 14
      this.events.push({ is: 'again', u: v })
      return
    }
    v.state = 'down'
    v.timer = v.span = 2.1
    v.lie = whereToFall(this, v)
    v.vs += dir * (16 / v.k.mass ** 0.6)
    v.vh = v.k.fly ? 4 : 20 / v.k.mass ** 0.5
    const lost = this.sides[v.team]
    lost.lost++
    lost.xp += v.k.cost * 0.32
    if (team !== undefined && team !== v.team) {
      const x = this.sides[team]
      x.kills++
      // Whoever is stopped at the door by a machine is worth a little less: hiding at home does not pay.
      x.money += v.k.cost * (gun ? 0.32 : 0.4)
      x.xp += v.k.cost * (gun ? 0.45 : 0.6)
    }
    if (v.twist && v.k.id === 'drone') {
      this.burst(v.team, v.s, v.t, 6, v.dmg * 2.2, null, { thrown: true, name: 'drone' })
    }
    this.events.push({ is: 'down', u: v, dir, by })
  }
  /** Damage to everybody of the other side round a point, less at the rim. */
  private burst(
    team: 0 | 1,
    s: number,
    t: number,
    r: number,
    dmg: number,
    by: Unit | null,
    o: {
      shove?: number | undefined
      thrown?: boolean | undefined
      name?: Kind['id'] | 'thing' | undefined
      skip?: Unit | undefined
      dir?: number | undefined
      gun?: boolean | undefined
    } = {},
  ) {
    let n = 0
    for (const v of this.units) {
      if (v.team === team || !v.alive || v === o.skip) {
        continue
      }
      const d = Math.hypot(v.s - s, v.t - t) - v.k.r
      if (d > r) {
        continue
      }
      if (v.k.fly && !o.thrown && by?.k.role === 'heavy') {
        continue
      }
      this.hit(v, dmg * (1 - (0.45 * Math.max(0, d)) / r), by, {
        ...o,
        team,
        dir: o.dir ?? or(Math.sign(v.s - s), team !== 0 ? -1 : 1),
      })
      n++
    }
    return n
  }
  wall(team: 0 | 1, dmg: number, by: Unit | null, s: number, t: number) {
    const x = this.sides[team]
    if (this.over !== null) {
      return
    }
    if (this.time > LATE) {
      dmg *= 1 + (this.time - LATE) / 32
    }
    x.walls = Math.max(0, x.walls - dmg)
    const foe = this.sides[team !== 0 ? 0 : 1]
    foe.xp += (dmg / x.wallsMax) * 120
    foe.dealt += dmg
    if (by) {
      foe.work[by.k.id] = (foe.work[by.k.id] ?? 0) + dmg
    }
    this.events.push({ is: 'wall', team, dmg, s, t, heavy: !!by && by.k.role === 'heavy' })
    // The alarm goes, the roof vent blows everybody back, and the insurance pays. Twice; then the policy is void.
    if (x.walls > 0 && x.claims < 2 && x.walls < x.wallsMax * (1 - (x.claims + 1) / 3)) {
      x.claims++
      const money = CLAIM * CREWS[x.age]![0].cost
      x.money += money
      this.events.push({ is: 'claim', team, money })
      for (const u of this.of(team !== 0 ? 0 : 1)) {
        if (this.prog(team, u.s) < 50) {
          u.tough = 0
          this.hit(u, 22 * powerOf(x.age), null, { shove: 95, dir: team !== 0 ? -1 : 1, thrown: true, team })
          u.stun = Math.max(u.stun, 1.1)
        }
      }
    }
    if (x.walls <= 0) {
      this.over = team !== 0 ? 0 : 1
      this.events.push({ is: 'over', winner: this.over })
    }
  }

  private strike(u: Unit) {
    const d = u.team !== 0 ? -1 : 1
    u.blows++
    const { k } = u
    const v = u.target?.alive ? u.target : null
    const speed = k.shot ?? 0
    if (speed !== 0) {
      if (!v && !u.atShop) {
        return
      }
      const from = { s: u.s + d * k.r, t: u.t, h: k.fly ? 9 : 5 }
      const to = v
        ? { s: v.s, t: v.t, h: v.k.fly ? 9 : v.k.r * 1.1 }
        : { s: this.at(u.team, this.lane.L), t: u.t * 0.6, h: 6 }
      const time = Math.max(0.08, Math.hypot(to.s - from.s, to.t - from.t) / speed)
      const shot: Shot = {
        id: ++this.shotIds,
        team: u.team,
        from,
        to,
        target: v,
        shooter: u,
        slot: -1,
        kind: k.id,
        at: 0,
        time,
        lob: k.lob ? Math.max(3, time * 14) : k.id === 'punch' ? 2.5 : 0,
        dmg: u.dmg,
        splash: k.splash ?? 0,
        shove: k.shove ?? 0,
        bounce: u.twist && k.id === 'punch' ? 1 : 0,
        pierce: u.twist && k.id === 'coolant',
      }
      this.shots.push(shot)
      this.events.push({ is: 'shoot', shot })
      return
    }
    let { dmg } = u
    const spin = u.twist && k.id === 'handwheel' && u.blows % 4 === 0
    const [s, t] = k.round || spin ? [u.s, u.t] : v ? [v.s, v.t] : [u.s + d * k.reach, u.t]
    if (
      k.id === 'cobot' &&
      u.twist &&
      this.units.some(
        (o) => o !== u && o.team === u.team && o.alive && o.k.id === 'cobot' && Math.hypot(o.s - u.s, o.t - u.t) < 7,
      )
    ) {
      dmg *= 1.5
    }
    this.events.push({ is: 'contact', u, s, t, big: k.role === 'heavy' || k.id === 'programmer' ? 1 : 0 })
    if (u.atShop && !v) {
      this.wall(u.team !== 0 ? 0 : 1, dmg * (k.role === 'heavy' ? 1.5 : 1), u, this.at(u.team, this.lane.L), u.t)
      return
    }
    if (k.round && u.twist) {
      for (const o of this.units) {
        if (o.team !== u.team && o.alive && !o.k.fly && Math.hypot(o.s - u.s, o.t - u.t) < 22) {
          const m = or(Math.hypot(u.s - o.s, u.t - o.t), 1)
          o.vs += (((u.s - o.s) / m) * 46) / o.k.mass ** 0.6
          o.vt += (((u.t - o.t) / m) * 46) / o.k.mass ** 0.6
        }
      }
    }
    if ((k.splash ?? 0) !== 0 || spin) {
      this.burst(u.team, s, t, spin ? 8 : must(k.splash, 'splash'), dmg, u)
    } else if (v) {
      this.hit(v, dmg, u)
      u.streak++
    }
  }

  private seek(u: Unit) {
    // Out of the door first.
    if (hidden(this, u)) {
      u.target = u.spot = null
      return
    }
    const dark = this.sides[u.team !== 0 ? 0 : 1].dark > 0
    const waiting = this.sides[u.team].dark > 0 && !u.k.robot
    // In the dark you find people by walking into them.
    if ((u.k.shot ?? 0) === 0) {
      pickFight(this, u, dark || waiting ? 5.5 : 26)
      return
    }
    const sight = dark || waiting ? 5.5 : u.k.reach * this.longer(u) + 3
    let best: Unit | null = null
    let near = Infinity
    for (const v of this.units) {
      if (v.team === u.team || !v.alive || hidden(this, v)) {
        continue
      }
      const d = Math.hypot(v.s - u.s, (v.t - u.t) * 1.25) - v.k.r
      if (d > sight) {
        continue
      }
      // Whoever you have the better of is a reason to stay.
      const score = d * (beats(u.k.role, v.k.role) ? 0.8 : 1) + (v === u.target ? -2.5 : 0)
      if (score < near) {
        near = score
        best = v
      }
    }
    u.target = best
  }
  /** Whoever holds the middle throws further. */
  private longer(u: Unit) {
    return (u.k.shot ?? 0) !== 0 && this.lookout === u.team ? 1.18 : 1
  }

  /**
   * Places for a side that is standing. Hand weapons in rows across the road, whoever is in front already stays in
   * front and the next row steps up when somebody falls; throwers in files at the sides, so that the middle is free.
   */
  private ranks(team: 0 | 1) {
    const x = this.sides[team]
    const list = this.of(team)
    if (x.order === 'attack') {
      for (const u of list) {
        u.post = null
      }
      return
    }
    const put = (u: Unit, p: number, t: number) => {
      // A hand's breadth is not worth moving for.
      if (!u.post || Math.hypot(u.post.p - p, u.post.t - t) > 1) {
        u.post = { p, t }
      }
    }
    const key = (u: Unit) => (u.post ? u.post.p : Math.min(this.prog(team, u.s), 200) - 300)
    const first = (a: Unit, b: Unit) => or(key(b) - key(a), a.id - b.id)
    const hands = list.filter((u) => (u.k.shot ?? 0) === 0).sort(first)
    const throwers = list.filter((u) => (u.k.shot ?? 0) !== 0 && !u.k.fly).sort(first)
    const drones = list.filter((u) => u.k.fly)
    const front = x.order === 'hold' ? x.hold : 27 + Math.max(0, list.length - 10) * 1.3
    let p = front
    // Two rows from side to side, then the hand weapons in the middle with throwers left and right of them.
    for (let row = 0; hands.length !== 0; row++) {
      const here = Math.max(9, p)
      const half = this.lane.half(this.at(team, here)) - 0.4
      const w = (row > 1 ? half - 4.4 : half) * 2
      const men: Array<Unit> = []
      let used = 0
      let deep = 0
      while (hands.length !== 0 && (men.length === 0 || used + hands[0]!.k.r * 2 + 0.7 <= w)) {
        used += hands[0]!.k.r * 2 + 0.7
        deep = Math.max(deep, hands[0]!.k.r * 2 + 1.2)
        men.push(must(hands.shift()))
      }
      const gap = Math.max(0, Math.min(2.6, (w - used) / men.length))
      let t = -(used + gap * men.length) / 2
      // In the order they are standing in already, so that nobody has to cross over.
      men.sort((a, b) => a.t - b.t)
      for (const u of men) {
        const wide = u.k.r * 2 + 0.7 + gap
        put(u, here, t + wide / 2)
        t += wide
      }
      p -= deep
    }
    const half = this.lane.half(this.at(team, 20))
    const file = [0, 0, 0, 0]
    const from = front - (list.length - throwers.length > 4 ? 13 : 7)
    for (const u of throwers) {
      // Its own file if it has one, else the shortest; the inner ones only once the outer ones are long.
      const long = (n: number) => file[n]! + (n > 1 ? 4 : 0)
      const best = [0, 1, 2, 3].reduce((a, n) => (long(n) < long(a) ? n : a), 0)
      const mine = u.post
        ? file.findIndex((_, n) => Math.abs(fileOf(half, u.k.r, n) - must(u.post, 'post').t) < 1.2)
        : -1
      const n = mine >= 0 && long(mine) <= long(best) + 1 ? mine : best
      put(u, Math.max(9, from - file[n]! * (u.k.r * 2 + 0.9) - (n > 1 ? 16 : 0)), fileOf(half, u.k.r, n))
      file[n]!++
    }
    drones.forEach((u, n) => put(u, Math.max(9, front - 9 - Math.floor(n / 4) * 6), ((n % 4) - 1.5) * 6))
  }

  private think(u: Unit, dt: number) {
    const x = this.sides[u.team]
    const d = u.team !== 0 ? -1 : 1
    const L = this.lane.L
    const front = u.team !== 0 ? Math.PI : 0
    u.hurt = Math.max(0, u.hurt - dt)
    u.tough = Math.max(0, u.tough - dt)
    u.slow = Math.max(0, u.slow - dt)
    u.pace = 0
    const p = this.prog(u.team, u.s)
    if (u.k.fly) {
      u.h += ((p < 5 ? 3 : Math.sin(this.time * 2.2 + u.id) * 0.5 + 8.5) - u.h) * Math.min(1, dt * 4)
    }
    if (u.stun > 0) {
      u.stun -= dt
      return
    }
    if (u.second > 0) {
      u.second -= dt
      if (u.second <= 0) {
        this.strike(u)
      }
    }
    if (u.twist && u.k.id === 'cell') {
      u.build -= dt
      if (u.build <= 0) {
        u.build = 12
        this.make(u)
      }
    }
    const fast = (u.twist && u.k.id === 'button' ? 1 + Math.min(1, u.streak * 0.12) : 1) * (u.slow > 0 ? 0.6 : 1)
    const waiting = x.dark > 0 && !u.k.robot
    const blind = this.sides[u.team !== 0 ? 0 : 1].dark > 0
    const speed = u.k.speed * (u.slow > 0 ? 0.45 : 1) * (blind ? 0.3 : waiting ? 0 : 1)
    const at = () =>
      u.target?.alive ? face(u, Math.atan2(u.target.t - u.t, u.target.s - u.s), dt, 12) : face(u, front, dt)
    if (u.state === 'wind') {
      at()
      u.timer -= dt * fast
      if (u.timer <= 0) {
        this.strike(u)
        if (u.twist && u.k.id === 'programmer') {
          u.second = 0.55
        }
        u.state = 'rest'
        u.timer = u.span = u.k.rest
      }
      return
    }
    if (u.state === 'rest') {
      u.timer -= dt * fast
      // Throwers use the time to get to a better place, or to let somebody by.
      if ((u.k.shot ?? 0) !== 0 && !u.post && (this.shuffle(u) || makeWay(this, u, true))) {
        u.pace = speed * 0.8
      }
      if (Math.hypot(u.gs, u.gt) > 2.5) {
        face(u, Math.atan2(u.gt, u.gs), dt, 6)
      } else {
        at()
      }
      if (u.timer <= 0) {
        u.state = 'walk'
        u.look = 0
      }
      return
    }
    u.look -= dt
    if (u.look <= 0 || (u.target && !u.target.alive)) {
      u.look = 0.2
      this.seek(u)
    }
    const home = x.order === 'back'
    const v = u.target
    // A shop has a coffee machine.
    if (home && p < 46) {
      u.hp = Math.min(u.max, u.hp + u.max * 0.045 * dt)
    }
    // Told to come home: only fight there, or when somebody is in the way.
    const leash = x.order === 'attack' ? Infinity : (u.k.shot ?? 0) !== 0 ? 0 : 20
    const busy =
      v &&
      !(home && p > 48 && Math.hypot(v.s - u.s, v.t - u.t) > 8) &&
      !(u.post && (u.k.shot ?? 0) === 0 && Math.abs(this.prog(u.team, v.s) - u.post.p) > leash + u.k.reach)
    u.atShop = u.waits = false
    const door =
      !blind && p > 1 && L - p <= ((u.k.shot ?? 0) !== 0 ? Math.min(u.k.reach, 26) : u.k.reach) && x.order === 'attack'
    // Three throwers are enough for one of them.
    const plenty = !!v && !((u.k.shot ?? 0) === 0) && u.turnOf > 2
    // Nobody queues for one defender with a whole shop standing there to be hit.
    const queue = door && v && ((u.k.shot ?? 0) !== 0 ? plenty : Math.hypot(v.s - u.s, v.t - u.t) - v.k.r > u.k.reach)
    if (queue) {
      u.target = null
    }
    let going = false
    if (v && busy && !queue) {
      const dist = Math.hypot(v.s - u.s, v.t - u.t)
      const spare = plenty && x.order === 'attack' && v.k.role !== 'heavy' && dist > 13 && p < this.lead[u.team] - 9
      if (!spare && dist - v.k.r <= u.k.reach * this.longer(u)) {
        u.state = 'wind'
        u.timer = u.span = u.k.wind
        u.spot = null
        at()
        this.events.push({ is: 'swing', u })
        return
      }
      if ((u.k.shot ?? 0) !== 0) {
        if (x.order === 'attack') {
          u.goS = spare ? this.at(u.team, Math.min(L, this.lead[u.team] - 8)) : v.s - d * u.k.reach * 0.85
          u.goT = u.home
          going = true
        }
      } else if (u.spot) {
        u.goS = v.s + u.spot.s
        u.goT = v.t + u.spot.t
        going = true
      } else if (!(x.order === 'attack' && L - p < 44)) {
        // No room round it: a row back, ready to step in. Not all on one line, they are not soldiers.
        const s = v.s - d * ((u.k.reach + v.k.r) * 0.88 + u.k.r * 2 + 0.6 + (u.id % 4) * 0.7)
        u.goS = (s - u.s) * d > -3 ? ((s - u.s) * d < 0 ? u.s : s) : s
        u.goT = u.t
        going = u.waits = true
        makeWay(this, u, false)
      }
    }
    if (!going) {
      if (u.post) {
        u.goS = this.at(u.team, u.post.p)
        u.goT = u.post.t
      } else {
        if (door) {
          u.atShop = true
          u.state = 'wind'
          u.timer = u.span = u.k.wind
          face(u, front, dt)
          this.events.push({ is: 'swing', u })
          return
        }
        u.goS = this.at(u.team, L - ((u.k.shot ?? 0) !== 0 ? Math.min(u.k.reach, 26) : u.k.reach) * 0.85)
        u.goT = u.home
        if (blind) {
          makeWay(this, u, false)
        }
      }
    }
    u.pace = speed * (home && !going ? 1.25 : 1)
    if (Math.hypot(u.gs, u.gt) > Math.max(2, speed * 0.2)) {
      face(u, Math.atan2(u.gt, u.gs), dt)
    } else if (going) {
      at()
    } else {
      face(u, front, dt, 5)
    }
  }
  /** Not everybody throws from the same line: some like to be closer, so there is room for a second row. */
  private shuffle(u: Unit) {
    const v = u.target
    if (!v?.alive || u.k.fly || this.sides[u.team].order !== 'attack') {
      return false
    }
    const like = (0.7 + 0.26 * ((u.id * 0.618034) % 1)) * u.k.reach
    const gap = Math.abs(v.s - u.s)
    const on = gap > like + 1.5 && this.prog(u.team, u.s) < this.lead[u.team] - 9
    // Back into its file, so that the middle is free for whoever has to get to the front.
    if (!on && Math.abs(u.home - u.t) < 1) {
      return false
    }
    u.goS = on ? v.s - (u.team !== 0 ? -1 : 1) * like : u.s
    u.goT = u.home
    return true
  }
  /** The Cell has built a Cobot. It waits for a place to put it down. */
  private make(u: Unit) {
    if (this.count(u.team) >= CROWD) {
      return
    }
    const r = kind.cobot.r + 0.3
    const d = u.team !== 0 ? -1 : 1
    for (const [s, t] of [
      [-8, 0],
      [-3, 8],
      [-3, -8],
      [-9, 6],
      [-9, -6],
      [2, 8.5],
      [2, -8.5],
      [-14, 0],
    ] as const) {
      const [cs, ct] = [u.s + d * s, u.t + t]
      const cp = this.prog(u.team, cs)
      if (
        cp < 9 ||
        Math.abs(ct) > this.lane.half(cs) - r ||
        this.units.some((o) => o.alive && !o.k.fly && Math.hypot(o.s - cs, o.t - ct) < o.k.r + r)
      ) {
        continue
      }
      this.spawn(u.team, kind.cobot, cp, ct)
      return
    }
    u.build = 0.5
  }

  private fly(dt: number) {
    const keep: Array<Shot> = []
    for (const m of this.shots) {
      m.at += dt / m.time
      if (m.target?.alive) {
        Object.assign(m.to, { s: m.target.s, t: m.target.t, h: m.target.k.fly ? m.target.h : m.target.k.r * 1.1 })
      }
      if (m.at < 1) {
        keep.push(m)
        continue
      }
      this.events.push({ is: 'land', shot: m, s: m.to.s, t: m.to.t })
      const dir = or(Math.sign(m.to.s - m.from.s), 1)
      const by = m.shooter
      if (!m.target) {
        if (by) {
          this.wall(m.team !== 0 ? 0 : 1, m.dmg * 0.7, by, m.to.s, m.to.t)
        }
        continue
      }
      const o = {
        thrown: true,
        shove: m.shove,
        dir,
        name: by?.k.id ?? ('thing' as const),
        team: m.team,
        gun: m.slot >= 0,
      }
      if (m.kind === 'grease' && m.target.alive) {
        m.target.slow = Math.max(m.target.slow, 0.9)
      }
      if (m.splash !== 0) {
        this.burst(m.team, m.to.s, m.to.t, m.splash, m.dmg, by, o)
      } else if (m.target.alive) {
        const v = m.target
        this.hit(v, m.dmg, by, o)
        if (m.kind === 'oilcan') {
          v.slow = Math.max(v.slow, 1.3)
          if (by?.twist && !v.k.fly) {
            this.puddles.push({ s: v.s, t: v.t, r: 5, left: 6, team: m.team })
          }
        }
        if (m.pierce) {
          this.units
            .filter(
              (o2) =>
                o2.team !== m.team &&
                o2.alive &&
                o2 !== v &&
                (o2.s - v.s) * dir > -1 &&
                (o2.s - v.s) * dir < 15 &&
                Math.abs(o2.t - v.t) < 5,
            )
            .slice(0, 2)
            .forEach((o2) => this.hit(o2, m.dmg, by, o))
        }
        if (m.bounce !== 0) {
          const next = this.units
            .filter((o2) => o2.team !== m.team && o2.alive && o2 !== v && Math.hypot(o2.s - v.s, o2.t - v.t) < 16)
            .sort((a, b) => Math.hypot(a.s - v.s, a.t - v.t) - Math.hypot(b.s - v.s, b.t - v.t))[0]
          if (next) {
            const from = { ...m.to }
            const to = { s: next.s, t: next.t, h: next.k.r }
            keep.push({
              ...m,
              id: ++this.shotIds,
              from,
              to,
              target: next,
              at: 0,
              time: Math.max(0.08, Math.hypot(to.s - from.s, to.t - from.t) / 70),
              dmg: m.dmg * 0.7,
              bounce: 0,
              lob: 2,
            })
          }
        }
      }
    }
    this.shots = keep
    this.puddles = this.puddles.filter((q) => (q.left -= dt) > 0).slice(-14)
    for (const q of this.puddles) {
      for (const u of this.units) {
        if (u.team !== q.team && u.alive && !u.k.fly && Math.hypot(u.s - q.s, u.t - q.t) < q.r) {
          u.slow = Math.max(u.slow, 0.3)
        }
      }
    }
  }

  /** Where the crossing spindle is after `time` seconds: a facing pass, in from the side, step over, back. */
  static rapid(act: Pick<Act, 's' | 'team'>, time: number, half: number) {
    const passes = 5
    const each = 0.42
    const n = Math.floor(time / each)
    const f = time / each - n
    const w = half + 14
    const d = act.team !== 0 ? -1 : 1
    return {
      s: act.s + d * (n - (passes - 1) / 2) * 8.5,
      t: (n % 2 !== 0 ? 1 - 2 * f : 2 * f - 1) * w,
      on: n < passes,
      pass: n,
    }
  }
  static readonly KEY = 105

  private run(dt: number) {
    for (const a of this.acts) {
      a.time += dt
      const power = powerOf(a.age)
      const foe = a.team !== 0 ? 0 : 1
      if (a.id === 'taps') {
        while (a.next < 26 && a.time > 0.45 + a.next * 0.085) {
          a.next++
          const s = a.s + (this.rnd() + this.rnd() - 1) * 19
          const w = this.lane.half(s)
          // Some of them are aimed, or as near as a broken tap gets.
          const near = this.units.filter((u) => u.team === foe && u.alive && Math.abs(u.s - a.s) < 19)
          const v = near.length !== 0 && a.next % 2 !== 0 ? near[Math.floor(this.rnd() * near.length)] : null
          const [ps, pt] = v ? [v.s + this.rnd() * 3 - 1.5, v.t + this.rnd() * 3 - 1.5] : [s, (this.rnd() * 2 - 1) * w]
          this.events.push({ is: 'tap', s: ps, t: pt })
          this.burst(a.team, ps, pt, 4.2, 30 * power, null, { thrown: true, shove: 3 })
        }
      } else if (a.id === 'key') {
        const p = (a.time - 0.5) * Sim.KEY
        a.s = this.at(a.team, p)
        if (p > 0) {
          for (const v of this.units) {
            if (v.team === foe && v.alive && !a.done.has(v.id) && this.prog(a.team, v.s) < p + 3) {
              a.done.add(v.id)
              v.tough = 0
              this.hit(v, 48 * power, null, { shove: 34, dir: a.team !== 0 ? -1 : 1, thrown: true, team: a.team })
              if (alive(v) && !v.k.fly) {
                v.stun = Math.max(v.stun, v.k.mass > 3 ? 0.8 : 1.5)
              }
            }
          }
        }
        if (p > this.lane.L && a.next === 0) {
          a.next = 1
          this.wall(foe, 130 * power, null, this.at(a.team, this.lane.L), 0)
        }
      } else if (a.id === 'rapid') {
        const at = Sim.rapid(a, a.time - 0.6, this.lane.half(a.s))
        if (a.time > 0.6 && at.on) {
          for (const v of this.units) {
            if (
              v.team === foe &&
              v.alive &&
              !a.done.has(v.id * 8 + at.pass) &&
              Math.hypot(v.s - at.s, v.t - at.t) < 7 + v.k.r
            ) {
              a.done.add(v.id * 8 + at.pass)
              this.hit(v, 62 * power, null, { shove: 14, dir: a.team !== 0 ? -1 : 1, thrown: true, team: a.team })
            }
          }
        }
      } else if (a.id === 'vise' && a.time > 0.75 && a.next === 0) {
        a.next = 1
        this.events.push({ is: 'crash', s: a.s, t: a.t })
        this.burst(a.team, a.s, a.t, turret.hoist.splash, a.power ?? 0, null, { shove: turret.hoist.shove, gun: true })
      }
    }
    this.acts = this.acts.filter(
      (a) => a.time < { taps: 3.4, key: 0.6 + this.lane.L / Sim.KEY, rapid: 3, simul: 9, dark: 9, vise: 2 }[a.id],
    )
  }

  /** Turrets look, turn, and go off. */
  private guns(dt: number) {
    const { L } = this.lane
    for (const team of [0, 1] as const) {
      const x = this.sides[team]
      const foe = team !== 0 ? 0 : 1
      // In the dark they see no further than the lamp over the door, unless they are robots.
      const dark = this.sides[foe].dark > 0
      x.slots.forEach((g, slot) => {
        if (!g) {
          return
        }
        g.cool -= dt
        g.since += dt
        const { k } = g
        const reach = dark && k.age < 4 ? 14 : reachOf(k, L)
        const inReach = (u: Unit) =>
          u.alive &&
          (!u.k.fly || k.job !== 'splash' || k.id === 'edm') &&
          this.prog(team, u.s) < reach &&
          !hidden(this, u)
        const was = g.target
        if (!was || !inReach(was) || g.cool <= 0) {
          let best: Unit | null = null
          let most = -Infinity
          for (const u of this.units) {
            if (u.team === team || !inReach(u)) {
              continue
            }
            const p = this.prog(team, u.s)
            let score = -p
            // The far one picks the dearest, the crowd one the thickest of it, the quick one whoever is closest.
            if (k.job === 'long') {
              score = u.k.cost * (u.k.role === 'cheap' ? 0.6 : 1) - p * 0.15 + (u === was ? 8 : 0)
            } else if (k.job === 'splash') {
              score = -p * 0.02
              for (const o of this.units) {
                if (o.team === foe && o.alive && Math.hypot(o.s - u.s, o.t - u.t) < Math.min(9, k.splash)) {
                  score += o.k.cost / 20
                }
              }
            }
            if (score > most) {
              most = score
              best = u
            }
          }
          // Takes a moment to come round to somebody new.
          if (best && best !== was && g.cool < 0.22) {
            g.cool = Math.max(g.cool, 0.22)
          }
          g.target = best
        }
        const v = g.target
        if (!v || g.cool > 0) {
          return
        }
        g.cool = k.every
        g.since = 0
        g.shots++
        this.fire(team, slot, k, v)
      })
    }
  }
  private fire(team: 0 | 1, slot: number, k: Turret, v: Unit) {
    const d = team !== 0 ? -1 : 1
    const o = { shove: k.shove, dir: d, thrown: true, team, gun: true }
    if (k.id === 'air') {
      this.events.push({ is: 'air', team, slot })
      for (const u of this.units) {
        if (u.team !== team && u.alive && this.prog(team, u.s) < k.reach) {
          u.tough = 0
          this.hit(u, k.dmg, null, o)
        }
      }
      return
    }
    if (k.id === 'hoist') {
      this.acts.push({
        id: 'vise',
        team,
        slot,
        power: k.dmg,
        age: k.age,
        time: 0,
        s: v.s,
        t: v.t,
        done: new Set(),
        next: 0,
      })
      this.events.push({ is: 'vise', team, s: v.s, t: v.t })
      return
    }
    const h = v.k.fly ? v.h : v.k.r * 1.3
    if (k.speed === 0) {
      this.events.push({ is: 'zap', team, slot, id: k.id, s: v.s, t: v.t, h })
      const { s, t } = v
      if (k.splash !== 0) {
        this.burst(team, s, t, k.splash, k.dmg, null, o)
      } else {
        this.hit(v, k.dmg * (k.id === 'waterjet' && v.k.role === 'heavy' ? 1.5 : 1), null, o)
      }
      if (k.pierce) {
        this.units
          .filter(
            (u) =>
              u.team !== team &&
              u.alive &&
              u !== v &&
              (u.s - s) * d > -9 &&
              (u.s - s) * d < 16 &&
              Math.abs(u.t - t) < 3.4 + u.k.r * 0.4,
          )
          .forEach((u) => this.hit(u, k.dmg * 0.7, null, o))
      }
      return
    }
    const { s, t, h: high } = must(SLOT_AT[slot], 'slot')
    const from = { s: this.at(team, s), t, h: high }
    const aim = [v]
    if (k.id === 'pallet') {
      for (const u of this.units) {
        if (
          aim.length < 3 &&
          u !== v &&
          u.team !== team &&
          u.alive &&
          !u.k.fly &&
          Math.hypot(u.s - v.s, u.t - v.t) < 16
        ) {
          aim.push(u)
        }
      }
    }
    if (k.id === 'pallet') {
      while (aim.length < 3) {
        aim.push(v)
      }
    }
    aim.forEach((u, i) => {
      const to = { s: u.s, t: u.t, h: u.k.fly ? u.h : u.k.r * 1.1 }
      const time = Math.hypot(to.s - from.s, to.t - from.t) / k.speed + i * 0.14
      const shot: Shot = {
        id: ++this.shotIds,
        team,
        from,
        to,
        target: u,
        shooter: null,
        slot,
        kind: k.id,
        at: 0,
        time,
        lob: k.job === 'splash' ? 7 + time * 9 : 0,
        dmg: k.dmg,
        splash: k.splash,
        shove: k.shove,
        bounce: 0,
        pierce: !!k.pierce,
      }
      this.shots.push(shot)
      this.events.push({ is: 'shoot', shot })
    })
  }

  step(dt = STEP) {
    this.time += dt
    this.lead[0] = this.lead[1] = 0
    for (const u of this.units) {
      u.keepOld()
      u.eyed = 0
      if (u.alive && (u.k.shot ?? 0) === 0) {
        this.lead[u.team] = Math.max(this.lead[u.team], this.prog(u.team, u.s))
      }
    }
    for (const u of this.units) {
      if (u.alive && (u.k.shot ?? 0) !== 0 && u.target) {
        u.turnOf = u.target.eyed++
      }
    }
    if (this.over === null) {
      for (const x of this.sides) {
        x.money += AGES[x.age]!.income * (1 + x.up.income * 0.04) * dt
        x.xp += (1 + x.age * 0.9) * dt
        x.charge = Math.min(1, x.charge + dt / CHARGE)
        x.cool = [Math.max(0, x.cool[0] - dt), Math.max(0, x.cool[1] - dt), Math.max(0, x.cool[2] - dt)]
        x.simul = Math.max(0, x.simul - dt)
        x.dark = Math.max(0, x.dark - dt)
      }
      if (this.full !== 0) {
        for (const team of [0, 1] as const) {
          if (this.count(team) < this.full) {
            this.spawn(team, CREWS[this.sides[team].age]![Math.floor(this.rnd() * 3)]!, INSIDE)
          }
        }
      }
      if (!this.late && this.time > LATE) {
        this.late = true
        this.events.push({ is: 'late' })
      }
      // Nobody gets to stand about all night: the shop that does not hold the middle starts to come apart.
      if (this.time > LATE + 45) {
        for (const team of [0, 1] as const) {
          if (this.lookout !== team && this.over === null) {
            const x = this.sides[team]
            x.walls = Math.max(
              0,
              x.walls - x.wallsMax * dt * 0.0003 * (this.time - LATE - 45) * (this.lookout === -1 ? 0.5 : 1),
            )
            if (x.walls <= 0) {
              this.over = team !== 0 ? 0 : 1
              this.events.push({ is: 'over', winner: this.over })
            }
          }
        }
      }
    }
    if ((this.tidy -= dt) <= 0) {
      this.tidy = 0.5
      this.ranks(0)
      this.ranks(1)
      this.watch()
    }
    // Odd steps the other way round, so nobody always goes first.
    const list = Math.round(this.time / dt) % 2 !== 0 ? this.units : [...this.units].reverse()
    for (const u of list) {
      if (u.state === 'down') {
        u.hurt = Math.max(0, u.hurt - dt)
        u.timer -= dt
        face(u, u.lie, dt, 12)
        if (u.timer > GOING && u.timer < u.span - 0.45 && steppedOn(this, u)) {
          u.timer = GOING
        }
        if (u.timer <= 0) {
          u.state = 'gone'
        }
        continue
      }
      // The losers down tools where they are.
      const k = this.sides[u.team].simul > 0 ? 2 : 1
      if (this.over !== null && u.team !== this.over) {
        u.pace = 0
      } else {
        this.think(u, dt * k)
      }
      if (u.alive) {
        steer(this, u, dt, k)
      }
    }
    settle(this, dt)
    this.fly(dt)
    this.run(dt)
    if (this.over === null) {
      this.guns(dt)
    }
    if (this.units.some((u) => u.state === 'gone')) {
      this.units = this.units.filter((u) => u.state !== 'gone')
    }
  }
  /** The middle of the lane is worth having: whoever holds it throws further. */
  private watch() {
    const mid = this.lane.L / 2
    const has = ([0, 1] as const).map((team) =>
      this.units.some((u) => u.team === team && u.alive && this.prog(team, u.s) > mid - 4),
    )
    const now = has[0] === has[1] ? -1 : has[0] ? 0 : 1
    this.lookFor = now === -1 || now === this.lookout ? 0 : this.lookFor + 0.5
    if (this.lookFor >= 1.5 && now !== -1) {
      this.lookout = now
      this.lookFor = 0
      this.events.push({ is: 'lookout', team: now })
    }
  }
}
