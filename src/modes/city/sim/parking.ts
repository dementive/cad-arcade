/** Where things stand in the town: parking places near each door, benches along squares and paths, and the cars that wait at each household and each depot. */
import { must } from '../../../core/must.ts'
import type { Steps } from '../plan/pace.ts'
import type { Spot, StreetMap } from '../streets/streetmap.ts'
import type { Footprint } from './bays.ts'
import { SIZE, type Vehicle } from './cars.ts'
import { isHospital } from './days.ts'
import { clamp, hash, inside, overlaps, type Point, point } from './geom.ts'
import type { Sim } from './sim.ts'

const p_: Point = point()

/** The nearest few parking places to each door. */
export function* parkingNear(sim: Sim): Steps {
  const { map, net, cars } = sim
  const probe = { ...cars.make('car', 'probe'), kind: 'car' as const }
  cars.list.pop()
  const swept = yield* cars.swept()
  // Nor may anybody leave a car at a bus stop.
  const stop = (p: { lane: number; x: number; y: number }) =>
    map.stops.some((q) => {
      if (q.kind !== 'bus' || q.lane !== p.lane) {
        return false
      }
      const at = net.lanes[p.lane]!.t.nearest(p.x, p.y).s
      return at > q.s - 12.5 * sim.M && at < q.s + 3 * sim.M
    })
  const good: typeof map.parking = []
  for (const p of map.parking) {
    yield
    if (!stop(p) && !swept.has(p.id) && net.lanes[p.lane]?.ok && net.inTown(p.link) && cars.swing(p, probe)) {
      good.push(p)
    }
  }
  // On the inside of a bend the places are painted into each other: one of the two stays empty.
  const kept: typeof good = []
  for (const p of good) {
    if (
      !kept.some(
        (q) =>
          Math.abs(q.z - p.z) < 1 &&
          Math.hypot(q.x - p.x, q.y - p.y) < 1.4 &&
          overlaps(p.x, p.y, p.heading, 2.25 * sim.M, 0.98 * sim.M, q.x, q.y, q.heading, 2.25 * sim.M, 0.98 * sim.M) >
            0,
      )
    ) {
      kept.push(p)
    }
  }
  good.splice(0, good.length, ...kept)
  sim.good = new Set(good.map((p) => p.id))
  for (const b of map.buildings) {
    yield
    if (!net.inTown(b.door.link)) {
      continue
    }
    const list = good
      .filter(
        (p) =>
          (p.building < 0 || p.building === b.id) &&
          Math.abs(p.z - b.door.z) < 2 &&
          Math.hypot(p.x - b.door.x, p.y - b.door.y) < 18,
      )
      .sort((p, q) => Math.hypot(p.x - b.door.x, p.y - b.door.y) - Math.hypot(q.x - b.door.x, q.y - b.door.y))
      .slice(0, 24)
    const t = net.tree(b.door.link, b.door.s)
    sim.near[b.id] = list
      .map((p) => ({ place: p.id, walk: net.far(p.link, p.linkS, t) }))
      .filter((q) => q.walk < 24)
      .sort((p, q) => p.walk - q.walk)
  }
}

/** Benches along the squares and paths, where nobody drew any. */
export const findSpots = (sim: Sim): Array<Spot> => {
  const { map, net, M } = sim
  const out: Array<Spot> = []
  const clear = (x: number, y: number, z: number, r: number) =>
    !(
      [
        [0, 0],
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ] as const
    ).some(([a, c]) => map.buildings.some((b) => Math.abs(b.z - z) < 1 && inside(x + a, y + c, b.footprint))) &&
    !net.lanes.some((l) => {
      const p = l.t.p
      if (Math.hypot(p[0]! - x, p[1]! - y) > l.t.length + 1 || Math.abs(p[2]! - z) > 1) {
        return false
      }
      return l.t.nearest(x, y).d < 2.4 * M
    })
  for (const w of net.walks) {
    const k = w.link.kind
    if ((k !== 'square' && k !== 'path') || !net.inTown(w.id) || w.t.length < 1.2) {
      continue
    }
    const n = Math.floor(w.t.length / 1.5)
    for (let i = 0; i < n && out.length < 160; i++) {
      const s = ((i + 0.5) / n) * w.t.length
      w.t.at(s, p_)
      const side = i % 2 !== 0 ? 1 : -1
      const kind = (['bench', 'talk', 'bench', 'play'] as const)[(i + w.id) % 4]!
      const off = side * (w.link.width / 2 + (kind === 'play' ? 0.7 : kind === 'talk' ? 0.02 : 0.05))
      const [x, y] = [p_.x - p_.dy * off, p_.y + p_.dx * off]
      if (!clear(x, y, p_.z, kind === 'play' ? 0.42 : 0.2)) {
        continue
      }
      const spot: Spot = {
        id: out.length,
        kind,
        x,
        y,
        z: p_.z,
        heading: Math.atan2(p_.dx * -side, -p_.dy * -side),
        link: w.id,
        linkS: s,
        building: -1,
        seats: kind === 'bench' ? 2 : 3,
      }
      if (Array.from({ length: spot.seats }, (_, n) => sim.seat(spot, n)).every((q) => clear(q.x, q.y, q.z, 0.1))) {
        out.push(spot)
      }
    }
  }
  return out
}

export function* garage(sim: Sim): Steps {
  const { map, dice, cars, near } = sim
  // Drives and bays by the door for those who live there. The rest are for everybody.
  const some = new Set<number>()
  const pub = map.parking.filter((p) => sim.good.has(p.id) && p.building < 0).length
  let left = Math.floor(pub * 0.42)
  let done = 0
  const want = sim.houses
    .filter(
      (h) =>
        h.people.some((p) => sim.people[p]!.drives) &&
        dice.chance(h.kind === 'students' ? 0.15 : h.kind === 'retired' ? 0.5 : 0.8),
    )
    .sort((a, b) => hash(a.id, 5) - hash(b.id, 5))
  // First who lives by the street. What is free then goes to the villages, who walk a bit further.
  for (const far of [12, 24]) {
    for (const h of want) {
      if (++done % 10 === 0) {
        yield
      }
      if (h.car >= 0) {
        continue
      }
      const p = near[h.home]!.find(
        (q) => !some.has(q.place) && (map.parking[q.place]!.building === h.home || (left > 0 && q.walk < far)),
      )
      if (!p) {
        continue
      }
      if (map.parking[p.place]!.building < 0) {
        left--
      }
      some.add(p.place)
      sim.owner[p.place] = h.id
      const v = cars.make('car', 'private', h.id)
      h.car = v.id
      h.place = p.place
    }
  }
  const base = function* (k: 'van' | 'taxi' | 'lorry' | 'ambulance', from: Array<number>): Steps<Vehicle | null> {
    const probe: Footprint = {
      len: SIZE[k][0] * sim.M,
      wid: SIZE[k][1] * sim.M,
      base: SIZE[k][2] * sim.M,
      back: SIZE[k][3] * sim.M,
      kind: k,
    }
    const list = [...from.flatMap((b) => near[b]!.map((q) => q.place)), ...map.parking.map((p) => p.id)]
    let tried = 0
    for (const p of list) {
      const P = map.parking[p]!
      if (++tried % 40 === 0) {
        yield
      }
      if (some.has(p) || P.building >= 0 || !sim.good.has(p) || !cars.swing(P, probe)) {
        continue
      }
      // A long one needs the space of two.
      const next = map.parking.filter(
        (q) =>
          q.id !== p &&
          Math.hypot(q.x - P.x, q.y - P.y) < (probe.len + 5.4 * sim.M) / 2 + 0.9 * sim.M &&
          Math.abs(q.z - P.z) < 0.5,
      )
      if (next.some((q) => some.has(q.id))) {
        continue
      }
      for (const q of next) {
        some.add(q.id)
        sim.owner[q.id] = 1e6
      }
      some.add(p)
      sim.owner[p] = 1e6
      const v = cars.make(k, k)
      sim.ranks.set(v.id, p)
      return v
    }
    return null
  }
  const of = (f: (b: StreetMap['buildings'][0]) => boolean) => map.buildings.filter(f).map((b) => b.id)
  const n = sim.people.length
  for (let i = 0; i < clamp(Math.round(n / 260), 1, 9); i++) {
    yield
    const v = yield* base(
      'taxi',
      dice.chance(0.6)
        ? of((b) => b.use === 'station' || b.use === 'fun').concat(of((b) => b.use === 'office'))
        : of((b) => b.use === 'shop' || b.use === 'cafe'),
    )
    if (v) {
      sim.taxis.push(v)
    }
  }
  const works = of((b) => b.use === 'factory').concat(of((b) => b.use === 'shop'))
  for (let i = 0; i < clamp(Math.round(n / 240), 2, 9); i++) {
    yield
    const v = yield* base('van', works)
    if (v) {
      sim.rounds.push({
        v,
        calls: [],
        i: 0,
        t: 0,
        home: must(sim.ranks.get(v.id)),
        hold: 9,
        kind: 'van',
        from: 5.5 + i * 0.6,
        day: -1,
      })
    }
  }
  for (let i = 0; i < clamp(Math.round(n / 1500), 1, 2); i++) {
    yield
    const v = yield* base('lorry', works)
    if (v) {
      sim.rounds.push({
        v,
        calls: [],
        i: 0,
        t: 0,
        home: must(sim.ranks.get(v.id)),
        hold: 4,
        kind: 'lorry',
        from: 5 + i * 0.4,
        day: -1,
      })
    }
  }
  const hosp = of(isHospital)
  if (hosp.length !== 0) {
    const v = yield* base('ambulance', hosp)
    if (v) {
      sim.rounds.push({
        v,
        calls: [],
        i: 0,
        t: 0,
        home: must(sim.ranks.get(v.id)),
        hold: 10,
        kind: 'ambulance',
        from: 99,
        day: -1,
      })
    }
  }
}
