/** How a person sets off: which way to go to the next place in their plan (walk, drive, cycle, bus, train or taxi), who goes along, and the route. */
import { must } from '../../../core/must.ts'
import { FLEX, type Item } from './days.ts'
import type { Seg } from './feet.ts'
import { freeTaxi, order } from './taxis.ts'
import { clamp, type Point, point } from './geom.ts'
// oxlint-disable-next-line import/no-cycle -- the Sim and its plans and trips are one machine, split over files for reading
import type { Sim, Loc, Mode, Option, Leg, Trip, Agent } from './sim.ts'
import { HOUR } from './sim.ts'

const p_: Point = point()

export const choose = (sim: Sim, a: Agent, from: Loc, item: Item, party: Array<Agent>): Option => {
  const to = sim.place(a, item)
  const toB = item.at
  const kids = party.length > 0
  const car = sim.carFor(a)
  const mine = !!car && sim.holder.get(car.id) === a.id
  let drive = false
  if (car) {
    const P = sim.map.parking[car.place]!
    drive = sim.afoot(from, { link: P.link, s: P.linkS, x: P.x, y: P.y, z: P.z }) < 30
  }
  const list = sim.ways(
    from,
    a.at,
    to.loc,
    toB,
    {
      ...sim.who(a),
      pace: Math.min(a.pace, ...party.map((p) => p.pace)),
      car: drive && toB >= 0 && (a.at >= 0 || mine),
      place: car?.place,
      bike: a.cycles && !kids && a.at >= 0 && !mine,
      taxi: a.age > 17 && !mine && !!freeTaxi(sim, from),
    },
    false,
  )
  if (list.length === 0) {
    return { mode: 'walk', secs: 1e9, feel: 0 }
  }
  const dr = list.find((o) => o.mode === 'drive')
  // Whoever took the car brings it home.
  if (mine && toB === a.home) {
    return dr ?? { mode: 'drive', secs: 60, feel: 0 }
  }
  if (dr && toB !== a.home && sim.freeNear(toB, must(car, 'car')) < 0) {
    list.splice(list.indexOf(dr), 1)
  }
  if (mine && dr && list.includes(dr)) {
    const w = must(list.find((o) => o.mode === 'walk'))
    return w.secs < 50 ? w : dr
  }
  // Running late counts for more than comfort.
  if (!FLEX.has(item.what)) {
    for (const o of list) {
      o.feel += Math.max(0, (sim.now - item.from) * HOUR + o.secs) * 1.5
    }
  }
  const best = list.reduce((p, q) => (q.feel < p.feel ? q : p))
  if (best.mode === 'taxi' && !order(sim, a, a.at, toB)) {
    return list.filter((q) => q !== best).reduce((p, q) => (q.feel < p.feel ? q : p))
  }
  return best
}

export const seatOf = (sim: Sim, a: Agent, item: Item) => {
  const key = `${item.spot}.${a.id}`
  let n = sim.seats.get(key)
  if (n === undefined) {
    const used = new Set<number>()
    for (const [k, v] of sim.seats) {
      if (k.startsWith(`${item.spot}.`)) {
        used.add(v)
      }
    }
    n = 0
    while (used.has(n)) {
      n++
    }
    sim.seats.set(key, n)
    sim.taken[item.spot]!++
  }
  return n
}

export const freeSeat = (sim: Sim, a: Agent, item: Item) => {
  if (item.spot >= 0 && sim.seats.delete(`${item.spot}.${a.id}`)) {
    sim.taken[item.spot]!--
  }
}

/** Off to the next thing on the list, with whoever comes along. */
export const depart = (sim: Sim, a: Agent): boolean => {
  const was = a.now
  // The dog is at home, and so are the running shoes.
  if ((a.plan[a.k]!.what === 'dog' || a.plan[a.k]!.what === 'jog') && a.at !== a.home && a.at >= 0) {
    a.plan.splice(a.k, 0, {
      from: sim.now,
      to: a.plan[a.k]!.from,
      what: 'home',
      at: a.home,
      spot: -1,
      with: [],
      led: -1,
      leave: sim.now,
    })
  }
  const item = a.plan[a.k]!
  const party = item.with
    .map((i) => sim.people[i]!)
    .filter(
      (p) =>
        !p.trip &&
        !p.door &&
        p.at === a.at &&
        a.at >= 0 &&
        p.plan[p.k + 1]?.led === a.id &&
        p.plan[p.k + 1]!.at === item.at,
    )
  if (a.at >= 0 && item.at === a.at && item.spot < 0 && item.what !== 'dog' && item.what !== 'jog') {
    change(sim, a, item)
    for (const p of party) {
      p.k++
      change(sim, p, p.plan[p.k]!)
    }
    return false
  }
  const from = sim.here(a)
  const loop = item.what === 'dog' || item.what === 'jog'
  const o = loop ? { mode: 'walk' as Mode, secs: 60, feel: 0 } : choose(sim, a, from, item, party)
  // They can see when the bus is due, and it is warmer indoors.
  const inn = item as Item & { held?: boolean | undefined }
  if (o.mode === 'bus' && (o.wait ?? 0) > 24 && a.at >= 0 && !inn.held) {
    inn.held = true
    item.leave = sim.now + ((o.wait ?? 0) - 13) / HOUR
    return true
  }
  const start = (q: Agent, leader: Agent | null, k: number) => {
    const it = q === a ? item : q.plan[q.k]!
    const to = sim.place(q, it)
    const trip: Trip = {
      item: it,
      to: it.at,
      end: to.loc,
      legs: [],
      mode: leader && o.mode === 'drive' ? 'lift' : o.mode,
      began: sim.now,
      from: q.at,
      due: it.from,
      since: sim.time,
      loop,
      guess: o.raw ?? o.secs,
    }
    freeSeat(sim, q, was)
    const goal = { ...to.loc }
    const L = trip.legs
    if (loop) {
      const far = stroll(sim, q, from, it.what === 'jog' ? 34 : 13)
      if (far) {
        L.push({ kind: 'walk', to: far, way: it.what === 'jog' ? 'jog' : 'dog' })
      }
      L.push({ kind: 'walk', to: goal, way: it.what === 'jog' ? 'jog' : 'dog' })
    } else if (o.mode === 'drive') {
      const v = sim.cars.list[sim.houses[a.house]!.car]!
      const P = sim.map.parking[v.place]!
      const h = sim.houses[a.house]!
      let place = it.at === a.home ? h.place : sim.freeNear(it.at, v)
      if (!leader) {
        if (place < 0) {
          place = h.place
        }
        if (place >= 0) {
          sim.cars.parked[place] = v.id
        }
        sim.holder.set(v.id, a.id)
      } else {
        place = must(
          must(a.trip, 'trip').legs.find((l): l is Extract<Leg, { kind: 'car' }> => l.kind === 'car'),
          'car leg',
        ).place
      }
      const dr = sim.carDoor(v, k)
      L.push(
        {
          kind: 'walk',
          to: { link: P.link, s: sim.net.walks[P.link]!.t.nearest(dr.x, dr.y).s, x: dr.x, y: dr.y, z: P.z },
          way: 'tocar',
        },
        { kind: 'car', v, drives: !leader, place, party: party.map((p) => p.id) },
        { kind: 'walk', to: goal, way: 'walk' },
      )
    } else if (o.mode === 'bus' || o.mode === 'train') {
      const s = sim.map.stops[must(o.from, 'from')]!
      sim.net.walks[s.link]!.t.at(s.linkS, p_)
      const slot = sim.transit.slot(
        must(o.from, 'from'),
        s.kind === 'train'
          ? sim.transit.spotOn(must(o.from, 'from'), q)
          : sim.transit.queue[must(o.from, 'from')]!.length,
      )
      L.push(
        { kind: 'walk', to: slot, way: o.mode === 'bus' ? 'tostop' : 'tostation' },
        { kind: o.mode, from: must(o.from, 'from'), to: must(o.to, 'to'), line: must(o.line, 'line') },
        { kind: 'walk', to: goal, way: 'walk' },
      )
    } else if (o.mode === 'cycle') {
      const [p1, p2] = [must(sim.kerbOf(a.at)), must(sim.kerbOf(it.at))]
      L.push(
        { kind: 'walk', to: p1.at, way: 'walk' },
        { kind: 'bike', lane: p1.lane, s: p1.s, toLane: p2.lane, toS: p2.s },
        { kind: 'walk', to: goal, way: 'walk' },
      )
    } else if (o.mode === 'taxi') {
      L.push(
        { kind: 'walk', to: stood(sim, must(sim.kerbOf(a.at)).at, q.id), way: 'walk' },
        { kind: 'taxi', at: must(sim.kerbOf(a.at)).at },
        { kind: 'walk', to: goal, way: 'walk' },
      )
    } else {
      L.push({ kind: 'walk', to: goal, way: 'walk' })
    }
    q.trip = trip
    const go = (d?: Loc) => {
      q.door = false
      if (q.at >= 0 && d) {
        const b = q.at
        sim.quit(q)
        q.loc = sim.doorLoc(q.at)
        q.at = -1
        sim.out(q, d.x, d.y, d.z, sim.facing(b))
      }
      q.now = it
      const w = must(q.w, 'w')
      w.dog = it.what === 'dog'
      w.jog = it.what === 'jog'
      w.bike = o.mode === 'cycle'
      if (leader?.w) {
        w.lead = leader.w
        w.beside = (k % 2 !== 0 ? 1 : -1) * 0.13 * (1 + (k >> 1) * 0.6)
        w.side = leader.side
      }
      const key = `${Math.floor(sim.hour)}.${loop ? it.what : trip.mode}`
      sim.log.trips.set(key, (sim.log.trips.get(key) ?? 0) + 1)
      sim.next(q, true)
    }
    if (q.at >= 0) {
      q.door = true
      sim.doors.push({ a: q, go })
    } else {
      go()
    }
  }
  start(a, null, 0)
  party.forEach((p, i) => {
    p.k++
    start(p, a, i + 1)
  })
  return false
}

/** About there, but not on anybody's toes. */
export const stood = (sim: Sim, l: Loc, id: number): Loc => {
  const w = sim.net.walks[l.link]!.t
  const s = clamp(l.s + ((id % 7) - 3) * 0.17, 0.05, w.length - 0.05)
  w.at(s, p_)
  return { link: l.link, s, x: p_.x, y: p_.y, z: p_.z }
}

/** Somewhere to walk to and back from. */
export const stroll = (sim: Sim, _a: Agent, from: Loc, far: number): Loc | null => {
  const t = sim.tree(from)
  let [best, top] = [-1, Infinity]
  for (let i = 0; i < 30; i++) {
    const n = sim.dice.int(0, sim.map.walkNodes.length - 1)
    const d = Math.abs(t.dist[n]! - far) + (Math.abs(sim.map.walkNodes[n]!.z - from.z) > 1 ? 30 : 0)
    if (d < top) {
      top = d
      best = n
    }
  }
  if (best < 0 || top > far) {
    return null
  }
  const w =
    sim.net.walks[
      sim.net.at[best]!.find(
        (l) => sim.net.walks[l]!.link.kind !== 'crossing' && sim.net.walks[l]!.link.kind !== 'lift',
      ) ?? sim.net.at[best]![0]!
    ]!
  const n = sim.map.walkNodes[best]!
  return { link: w.id, s: w.link.a === n.id ? 0.1 : w.t.length - 0.1, x: n.x, y: n.y, z: n.z }
}

export const change = (sim: Sim, a: Agent, item: Item) => {
  if (a.at >= 0 && a.now.what !== 'sleep') {
    sim.awake[a.at]!--
  }
  a.now = item
  if (a.at >= 0 && item.what !== 'sleep') {
    sim.awake[a.at]!++
  }
}

/** Walk along pavements from where they stand to somewhere. */
export const route = (sim: Sim, a: Agent, to: Loc): Array<Seg> | null => {
  const w = must(a.w, 'w')
  const l = sim.linkAt(a)
  if (l.link < 0) {
    return null
  }
  const way = sim.net.way(l.link, l.s, sim.tree(to))
  if (!way) {
    return null
  }
  sim.net.walks[l.link]!.t.at(l.s, p_)
  const out: Array<Seg> = []
  if (Math.hypot(p_.x - w.x, p_.y - w.y) > sim.net.walks[l.link]!.link.width / 2 + 0.02) {
    out.push({ link: -1, a: [w.x, w.y, w.z], b: [p_.x, p_.y, p_.z] })
  }
  for (const q of way) {
    if (Math.abs(q.to - q.from) > 1e-3) {
      out.push(q)
    }
  }
  sim.net.walks[to.link]!.t.at(to.s, p_)
  if (Math.hypot(p_.x - to.x, p_.y - to.y) > 0.03) {
    out.push({ link: -1, a: [p_.x, p_.y, p_.z], b: [to.x, to.y, to.z] })
  }
  return out
}
