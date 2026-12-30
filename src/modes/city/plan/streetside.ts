/** What stands beside a street: kerb lanes, drives, yards, car parks, bus stops, a race track and rows of lamps and trees. */
import { must } from '../../../core/must'
import { ASPHALT, type Mayor, quad } from './build'
import type { P2 } from '../streets/grid'
import * as G from '../ground/gardens'
import { lamp } from '../render/kit'
import { beside, nearest, type Rail } from '../streets/mapper'
import { lineSample } from '../streets/roads'
import { lineOf, PAVED, ROAD, type SEdge, WIDTH } from '../streets/streetplan'
import * as S from '../places/structures'
import type { Block } from './planner'
import type { Region } from '../streets/regions'

export const LANDMARKS = ['Bearing Bowl', 'Bearing Fair', 'Spindle Aerospace', 'Temple of Datum A', 'Coolant Springs']
/** The lane whose kerb is on this side of a street, and where along it a point is. */
const kerbLane = (m: Mayor, e: SEdge, side: number, x: number, y: number) => {
  const pair = m.map.laneOf.get(e)
  if (!pair) {
    return null
  }
  const lane = pair[side > 0 ? 1 : 0]
  return { lane, s: nearest(m.map.lanes[lane]!.path, x, y).s }
}
/** Where a drive crosses the pavement: the kerb is dropped, nobody parks, and the paving changes. */
const apron = (m: Mayor, e: SEdge, side: number, p: P2, turn: number, w: number, color: string) => {
  const s = nearest({ pts: e.path.map(([x, y]) => [x, y, 0]), at: e.at, length: e.len }, ...p).s
  m.map.gaps.push({ e, side, s, w: w + 0.1 })
  const [k0, k1] = [m.map.kerb(e, s), lineOf(e.cls)]
  const [x, y] = beside(e, s, side * ((k0 + k1) / 2))
  m.level.kit
    .at(x, y, m.map.net.nodes[e.a]!.z + PAVED + 0.001, turn, 0.5)
    .put('box', 0, 0, 0, w, k1 - k0 + 0.02, 0.004, color)
}
/** What a detached house has round it: a drive with a car, a hedge, and something out the back. */
export const yard = (
  m: Mayor,
  b: Block,
  home: number,
  x: number,
  y: number,
  turn: number,
  w: number,
  d: number,
  front: number,
  e: SEdge,
  side: number,
  rail: Rail,
  claim: (x: number, y: number, a: number, w: number, d: number, need?: number) => boolean,
  z: number,
) => {
  const { level, rng, map, f } = m
  const k = level.kit
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const at = (u: number, v: number): P2 => [x + u * c - v * s, y + u * s + v * c]
  const own = (p: P2) => m.label[f.at(...p)] === b.id
  // The drive runs from the kerb past the side of the house.
  const len = front + d * 0.45
  const u = w / 2 + 0.36
  const mid = at(u, -d / 2 - front + len / 2)
  if (claim(...mid, turn, 0.52, len - 0.02, 0)) {
    k.at(...mid, z + 0.016, turn, 0.5).put('box', 0, 0, 0, 0.5, len, 0.008, '#8e8a82')
    const p = at(u, -d / 2 - front + 0.62)
    const kerb = kerbLane(m, e, side, ...p)
    apron(m, e, side, p, turn, 0.5, '#aaa396')
    if (kerb) {
      const step = at(u - 0.3, -d / 2 - front + 0.2)
      const q = {
        id: map.parking.length,
        x: p[0],
        y: p[1],
        z: z + 0.024,
        heading: turn + Math.PI / 2,
        lane: kerb.lane,
        s: kerb.s,
        link: -1,
        linkS: 0,
        building: home,
      }
      map.parking.push(q)
      rail.pins.push({
        s: nearest(rail.path, ...step).s,
        set: (link, t) => {
          q.link = link
          q.linkS = t
        },
      })
    }
  }
  const hedge = at(-w * 0.28, -d / 2 - front + 0.08)
  k.at(...hedge, z, turn, 0.5).put('box', 0, 0, 0, w * 0.5, 0.09, 0.17, '#5c7d3c')
  const back = at(0, d / 2 + 0.9)
  const q = rng.next()
  if (!own(back)) {
    return
  }
  if (q < 0.12 && claim(...back, turn, 1.2, 0.7)) {
    k.at(...back, z, turn, rng.next())
      .put('box', 0, 0, 0, 1.2, 0.7, 0.03, '#e9e0cd')
      .put('box', 0, 0, 0.03, 0.96, 0.5, 0.01, '#4fb8cf', [1.2, 0.05, 0.1, 0.1])
  } else if (q < 0.3) {
    const p = at(-w * 0.3, d / 2 + 0.8)
    if (claim(...p, turn, 0.56, 0.44)) {
      k.at(...p, z, turn, rng.next())
        .put('box', 0, 0, 0, 0.5, 0.4, 0.4, '#8a6f4e')
        .put('roof', 0, 0, 0.4, 0.56, 0.46, 0.14, '#59646d')
    }
  } else if (q < 0.75 && claim(...back, turn, 0.3, 0.3)) {
    m.nursery.tree(...back, z, rng.range(0.7, 1.1), rng.chance(0.2))
  }
  // The fence to the neighbour.
  const far = at(-w / 2 - 0.12, d / 2 + 0.7)
  if (own(far) && claim(...far, turn, 0.05, 1.5, 0)) {
    k.at(...far, z, turn, 0.5).put('box', 0, 0, 0, 0.03, 1.5, 0.3, '#8f7a58')
  }
}
/** Off-street parking: bays both sides of an aisle that opens onto the street. */
export const carParks = (m: Mayor, r: Region, blocks: Array<Block>, z: number) => {
  const { level, rng, map, f } = m
  const k = level.kit
  let made = 0
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  const line: Array<number> = [0.05, 0, 0.7, 0]
  for (const b of [...blocks].sort((p, q) => q.value - p.value)) {
    // Out in the country nobody lays asphalt for that.
    if (
      !b.town ||
      !['downtown', 'midrise', 'industry', 'houses', 'landmark', 'school', 'circuit'].includes(b.use) ||
      made > 8 ||
      (b.use === 'houses' && !rng.chance(0.12))
    ) {
      continue
    }
    let done = false
    for (const q of b.fronts) {
      if (done || q.e.cls === 'lane') {
        break
      }
      const deep = 4.6
      const wide = 3.5
      for (let s = q.s0 + wide / 2; s < q.s1 - wide / 2 && !done; s += 0.4) {
        const [x, y] = beside(q.e, s, q.side * (lineOf(q.e.cls) + deep / 2 + 0.04))
        lineSample(q.e.path, q.e.at, s, o)
        const a = Math.atan2(o.dy, o.dx) + (q.side > 0 ? 0 : Math.PI)
        const p = f.plateaus[f.plateauAt(x, y)]
        if (!p || level.biomes.at(x, y, r.z) !== 'downtown' || !m.claim(x, y, a, wide, deep, p, 0)) {
          continue
        }
        done = true
        made++
        const [c, t] = [Math.cos(a), Math.sin(a)]
        const at = (u: number, v: number): P2 => [x + u * c - v * t, y + u * t + v * c]
        level.plates.add([quad(x, y, a, wide, deep)], z + 0.02, ASPHALT, 0, 0)
        // Over the pavement: level with it, in the road's colour, as wide as the aisle.
        k.at(x, y, z + 0.032, a, 0.5)
        const bays = 7
        const w = (deep - 0.3) / bays
        for (let i = 0; i <= bays; i++) {
          for (const h of [-1, 1]) {
            k.put('box', h * (wide / 2 - 0.5), -deep / 2 + 0.15 + i * w, 0, 1, 0.025, 0.004, '#e4e0d2', line)
          }
        }
        k.put('box', 0, deep / 2 - 0.05, 0, wide, 0.09, 0.16, '#58733a')
        for (const h of [-1, 1]) {
          k.put('box', h * (wide / 2 - 0.03), 0, 0, 0.05, deep, 0.16, '#58733a')
        }
        k.put('box', wide / 2 - 0.12, -deep / 2 + 0.06, 0, 0.05, 0.05, 0.44, '#27474e').put(
          'box',
          wide / 2 - 0.12,
          -deep / 2 + 0.06,
          0.4,
          0.24,
          0.03,
          0.24,
          '#2f5f96',
          lamp(1.2, 0.04),
        )
        const kerb = kerbLane(m, q.e, q.side, x, y)
        apron(m, q.e, q.side, at(0, -deep / 2 + 0.3), a, 1.3, '#6b6865')
        const walk = nearest(q.rail.path, ...at(1.1, -deep / 2)).s
        if (kerb) {
          for (let i = 0; i < bays; i++) {
            for (const h of [-1, 1]) {
              const [px, py] = at(h * (wide / 2 - 0.56), -deep / 2 + 0.15 + (i + 0.5) * w)
              const place = {
                id: map.parking.length,
                x: px,
                y: py,
                z: z + 0.02,
                heading: a + (h > 0 ? 0 : Math.PI),
                lane: kerb.lane,
                s: kerb.s,
                link: -1,
                linkS: 0,
                building: -1,
              }
              map.parking.push(place)
              q.rail.pins.push({
                s: walk,
                set: (link, v) => {
                  place.link = link
                  place.linkS = v
                },
              })
            }
          }
        }
      }
    }
  }
}
/** Shelters on the bigger streets, on their own bit of ground behind the pavement. */
export const busStops = (m: Mayor, r: Region, mine: Array<SEdge>, blocks: Array<Block>, ids: Map<SEdge, number>) => {
  const { level, map } = m
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  let n = 0
  const list = mine
    .filter((e) => e.cls !== 'lane' && e.len > 9 && !e.bridge)
    .sort((a, b) =>
      WIDTH[b.cls].half - WIDTH[a.cls].half !== 0 ? WIDTH[b.cls].half - WIDTH[a.cls].half : b.len - a.len,
    )
  for (const e of list) {
    for (const side of [1, -1]) {
      if (n >= (r.area > 9000 ? 18 : 10)) {
        return
      }
      for (const q of blocks.flatMap((b) => b.fronts).filter((q) => q.e === e && q.side === side)) {
        let done = false
        for (const t of [0.5, 0.35, 0.65]) {
          const s = q.s0 + (q.s1 - q.s0) * t
          const [x, y] = beside(e, s, side * (lineOf(e.cls) + 0.24))
          if (
            done ||
            level.stops.some(
              (v) => Math.hypot(v.x - x, v.y - y) < (v.side === side ? 13 : 5) && Math.abs(v.z - r.z) < 1,
            )
          ) {
            continue
          }
          lineSample(e.path, e.at, s, o)
          const a = Math.atan2(o.dy, o.dx) + (side > 0 ? 0 : Math.PI)
          const p = m.f.plateaus[m.f.plateauAt(x, y)]
          if (!p || !m.claim(x, y, a, 1.6, 0.44, p, 0)) {
            continue
          }
          done = true
          n++
          const z = r.z + PAVED
          S.busStop(level.kit, x, y, z, a)
          const rail = must(map.paveOf.get(e))[side > 0 ? 0 : 1]
          const kerb = must(kerbLane(m, e, side, x, y))
          const walk = nearest(rail.path, x, y)
          const stop = {
            id: map.stops.length,
            kind: 'bus' as const,
            name: e.name,
            link: -1,
            linkS: 0,
            lane: kerb.lane,
            s: kerb.s,
          }
          map.stops.push(stop)
          rail.pins.push({
            s: walk.s,
            set: (link, v) => {
              stop.link = link
              stop.linkS = v
            },
          })
          const [px, py] = beside(e, s, side * (lineOf(e.cls) - 0.2))
          // A stop counts its sides the other way round from a street.
          level.stops.push({
            x: px,
            y: py,
            z,
            edge: must(ids.get(e)),
            s,
            side: -side,
            name: e.name,
            shelter: [x, y, a],
          })
        }
      }
    }
  }
}
/** A race track: asphalt, kerbs, a start with a gantry over it, stands, lights. */
export const raceway = (m: Mayor, loop: Array<P2>, z: number) => {
  const { f, level, rng } = m
  const k = level.kit
  const n = loop.length
  level.plates.strip(loop, z + 0.03, 0.86, 0, '#d9d0bd', true)
  level.plates.strip(loop, z + 0.045, 0.76, 0, ASPHALT, true)
  for (const [x, y] of loop) {
    for (let u = -5; u <= 5; u++) {
      for (let v = -5; v <= 5; v++) {
        if (u * u + v * v < 26) {
          const q = f.at(x + u * 0.2, y + v * 0.2)
          if (q >= 0) {
            m.occ[q] = 1
          }
        }
      }
    }
  }
  const at = (i: number) => {
    const [a, b] = [loop[(i + n) % n]!, loop[(i + 1 + n) % n]!]
    return { x: a[0], y: a[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]), l: Math.hypot(b[0] - a[0], b[1] - a[1]) }
  }
  for (let i = 0; i < n; i++) {
    const p = at(i)
    const bend = Math.abs(Math.sin(at(i + 6).a - at(i - 6).a))
    if (bend > 0.05) {
      for (const s of [-1, 1]) {
        k.at(p.x - Math.sin(p.a) * s * 0.8, p.y + Math.cos(p.a) * s * 0.8, z + 0.03, p.a, 0.5).put(
          'box',
          p.l / 2,
          0,
          0,
          p.l,
          0.12,
          0.035,
          i % 2 !== 0 ? '#a83f33' : '#e8e2d4',
        )
      }
    }
    if (i % 18 === 0) {
      k.at(p.x + Math.sin(p.a) * 1.05, p.y - Math.cos(p.a) * 1.05, z, p.a + Math.PI / 2, 0.5)
        .put('cyl', 0, 0, 0, 0.04, 0.04, 1.5, '#8d9396')
        .put('box', 0.12, 0, 1.46, 0.24, 0.2, 0.06, '#fff2d8', lamp(6, 0.03))
      level.glows.push({ x: p.x, y: p.y, z: z + 0.2, a: 1.15 })
    }
    if (bend > 0.12 && i % 3 === 0) {
      k.at(p.x + Math.sin(p.a) * 1.08, p.y - Math.cos(p.a) * 1.08, z, p.a, 0.5).put(
        'cyl',
        0,
        0,
        0,
        0.17,
        0.17,
        0.2,
        i % 2 !== 0 ? '#22272c' : '#d9d6cd',
      )
    }
  }
  // Start and finish.
  const s = at(0)
  k.at(s.x, s.y, z + 0.046, s.a, 0.5)
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 2; j++) {
      k.put('box', j * 0.12, (i - 5.5) * 0.125, 0, 0.12, 0.125, 0.004, (i + j) % 2 !== 0 ? '#f4f1e8' : '#22272c')
    }
  }
  for (const u of [-0.95, 0.95]) {
    k.put('box', 0, u, 0, 0.09, 0.09, 1.1, '#3a4046')
  }
  k.put('box', 0, 0, 1.0, 0.1, 1.98, 0.28, '#27474e').put(
    'box',
    -0.06,
    0,
    1.06,
    0.02,
    1.7,
    0.16,
    '#f3e6c4',
    lamp(1.6, 0.05),
  )
  for (let i = 0; i < 5; i++) {
    k.put('ball', -0.07, (i - 2) * 0.16, 0.97, 0.08, 0.08, 0.08, '#ff3b30', lamp(5, 0.3))
  }
  for (let i = 0; i < 8; i++) {
    const u = at(-Math.round((0.5 + i * 0.42) / (s.l !== 0 ? s.l : 0.4)))
    const v = i % 2 !== 0 ? 0.3 : -0.3
    k.at(u.x - Math.sin(u.a) * v, u.y + Math.cos(u.a) * v, z + 0.046, u.a, 0.5).put(
      'box',
      0,
      0,
      0.001,
      0.02,
      0.34,
      0.004,
      '#f4f1e8',
    )
  }
  // Stands both sides, as many as the ground takes.
  for (let i = -30; i <= 30; i += 5) {
    for (const side of [-1, 1]) {
      const p = at(i)
      const [x, y] = [p.x - Math.sin(p.a) * side * 1.85, p.y + Math.cos(p.a) * side * 1.85]
      const c = f.plateaus[f.plateauAt(x, y)]
      if (!c || !m.claim(x, y, p.a, 1.9, 1.2, c, 0.2)) {
        continue
      }
      k.at(x, y, z, p.a + (side > 0 ? 0 : Math.PI), rng.next())
      G.grandstand(k, 1.9, 1.2, rng)
    }
  }
}
/** Lamps and trees in a row by the kerb, clear of where people walk, and the kerb parking between them. */
export const sidewalks = (m: Mayor, r: Region, edges: Array<SEdge>) => {
  const { level, rng, map } = m
  const every = r.area > 9000 ? 4 : 3
  const o = { x: 0, y: 0, dx: 0, dy: 0 }
  const top = r.z + PAVED
  const shops = map.buildings.filter((b) => b.use !== 'home' && Math.abs(b.z - r.z) < 1).map((b) => b.door)
  for (const e of edges) {
    if (e.bridge && e.len < 9) {
      continue
    }
    const [a, b] = map.ends(e)
    const lane = e.cls === 'lane'
    const [s0, s1] = [Math.max(1.2, a.t + 0.9), e.len - Math.max(1.2, b.t + 0.9)]
    for (const side of [1, -1]) {
      const drives = map.gaps.filter((g) => g.e === e && g.side === side)
      const blocked = (s: number, w: number) => drives.some((g) => Math.abs(g.s - s) < g.w / 2 + w / 2)
      const n = Math.max(1, Math.round((s1 - s0) / 1.15))
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n
        if (s1 - s0 < 0.4 || blocked(s, 0.2) || (e.bridge && s > e.bridge[0] - 0.3 && s < e.bridge[1] + 0.3)) {
          continue
        }
        // Without a row of parked cars between them the traffic goes right along the kerb: lanterns and bushes keep their leaves out of it.
        const light = (i + (side > 0 ? 0 : 2)) % every === 0
        const kerb = map.kerb(e, s)
        const off = lane ? WIDTH.lane.half - 0.06 : kerb + (kerb > WIDTH[e.cls].half + 0.1 ? 0.08 : light ? 0.2 : 0.3)
        const [x, y] = beside(e, s, side * off)
        lineSample(e.path, e.at, s, o)
        const turn = Math.atan2(side * -o.dx, side * o.dy) + Math.PI
        if (level.stops.some((q) => Math.hypot(q.x - x, q.y - y) < 1)) {
          continue
        }
        if (light) {
          if (!lane || side > 0) {
            m.lampAt(x, y, top, turn + Math.PI)
          }
        }
        // Never in front of a shop.
        else if (
          !lane &&
          !shops.some(
            (q) => Math.abs((q.x - x) * o.dx + (q.y - y) * o.dy) < 0.75 && Math.hypot(q.x - x, q.y - y) < 2.2,
          ) &&
          (e.cls === 'street' ? i % 4 === 1 && rng.chance(0.6) : i % 2 === 1)
        ) {
          if (level.biomes.at(x, y, r.z) === 'downtown' || rng.chance(0.4)) {
            m.nursery.street(x, y, top, e.cls === 'avenue' ? rng.range(1.05, 1.25) : 0.95)
          }
        }
        // Somebody walking along the street.
        if (rng.chance(e.cls === 'avenue' ? 0.8 : 0.4)) {
          const s2 = Math.min(s1, s + rng.range(1.2, 5))
          const w = side * (lineOf(e.cls) - 0.2)
          const [p, q, v] = [beside(e, s, w), beside(e, s2, w), beside(e, (s + s2) / 2, w)]
          if (!lane && Math.hypot(v[0] - (p[0] + q[0]) / 2, v[1] - (p[1] + q[1]) / 2) < 0.08 && !e.bridge) {
            level.walks.push({
              a: [p[0], p[1], top],
              b: [q[0], q[1], top],
              speed: rng.range(0.25, 0.55),
              phase: rng.next(),
            })
          }
        }
      }
      if (!e.bays) {
        continue
      }
      // Kerb parking, a car length and a bit each, never across somebody's drive.
      const w = WIDTH[e.cls]
      const len = 1.16
      const [b0, b1] = [e.bays[0] + 0.42, e.bays[1] - 0.42]
      const count = Math.floor((b1 - b0) / len)
      const rail = must(map.paveOf.get(e))[side > 0 ? 0 : 1]
      for (let i = 0; i < count; i++) {
        const s = (b0 + b1) / 2 + (i - (count - 1) / 2) * len
        if (blocked(s, 0.92)) {
          continue
        }
        // Nobody parks on a bend.
        lineSample(e.path, e.at, Math.max(0, s - 0.7), o)
        const was = Math.atan2(o.dy, o.dx)
        lineSample(e.path, e.at, Math.min(e.len, s + 0.7), o)
        if (Math.cos(Math.atan2(o.dy, o.dx) - was) < 0.985) {
          continue
        }
        const [x, y] = beside(e, s, side * (w.half + w.bay / 2))
        lineSample(e.path, e.at, s, o)
        const kerb = must(kerbLane(m, e, side, x, y))
        const q = {
          id: map.parking.length,
          x,
          y,
          z: r.z + ROAD,
          heading: Math.atan2(-side * o.dy, -side * o.dx),
          lane: kerb.lane,
          s: kerb.s,
          link: -1,
          linkS: 0,
          building: -1,
        }
        map.parking.push(q)
        rail.pins.push({
          s: nearest(rail.path, x, y).s,
          set: (link, t) => {
            q.link = link
            q.linkS = t
          },
        })
        if (e.cls !== 'street') {
          const [px, py] = beside(e, s + len / 2, side * (w.half + w.bay / 2))
          level.kit
            .at(px, py, r.z + ROAD + 0.003, Math.atan2(o.dy, o.dx), 0.5)
            .put('box', 0, 0, 0, 0.025, w.bay * 0.9, 0.004, '#e4e0d2', [0.03, 0, 0.7, 0])
        }
      }
    }
  }
}
