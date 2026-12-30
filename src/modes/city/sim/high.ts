/** Motorway lanes from node to node, without junctions, in the form the simulation drives on. */
import { must, or } from '../../../core/must.ts'
import type { DriveLane, Junction, Path, Pt, StreetMap } from '../streets/streetmap.ts'
import { Cars, type Vehicle } from './cars.ts'
import { Dice, point } from './geom.ts'
import { Net } from './net.ts'

/** What the motorway builder leaves behind: lanes from node to node, without junctions. */
export interface Roads {
  nodes: Array<{
    x: number
    y: number
    z: number
    out: Array<{ id: number }>
    arms: Array<{ id: number }>
    degree: number
  }>
  lanes: Array<{
    id: number
    edge: { id: number; bridge: boolean }
    from: number
    to: number
    path: Array<[number, number]>
    zs: Array<number>
  }>
}
const pathOf = (pts: Array<Pt>): Path => {
  const at = [0]
  for (let i = 1; i < pts.length; i++) {
    at.push(
      at[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]),
    )
  }
  return { pts, at, length: at[at.length - 1]! }
}
const cut = (p: Path, from: number, to: number): Array<Pt> => {
  const on = (s: number): Pt => {
    const i = Math.max(
      1,
      p.at.findIndex((a) => a >= s - 1e-9),
    )
    const t = (s - p.at[i - 1]!) / (p.at[i]! - p.at[i - 1]! !== 0 ? p.at[i]! - p.at[i - 1]! : 1)
    const [a, b] = [p.pts[i - 1]!, p.pts[i]!]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  }
  return [on(from), ...p.pts.filter((_, i) => p.at[i]! > from + 0.05 && p.at[i]! < to - 0.05), on(to)]
}
/** Real turns where the motorway's roads meet, so that the same drivers can use it. */
const highMap = (net: Roads, metre: number, speed: number): StreetMap => {
  const lanes: Array<DriveLane> = []
  const junctions: Array<Junction> = []
  // A little to the right of where the lane is painted, so that two lorries pass in a bend.
  const paths = net.lanes.map((l) =>
    pathOf(
      l.path.map(([x, y], i): Pt => {
        const [a, b] = [l.path[Math.max(0, i - 1)]!, l.path[Math.min(l.path.length - 1, i + 1)]!]
        const d = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1)
        return [
          x + ((b[1] - a[1]) / d) * 0.3 * metre,
          y - ((b[0] - a[0]) / d) * 0.3 * metre,
          l.zs[Math.min(i, l.zs.length - 1)]!,
        ]
      }),
    ),
  )
  const size = (n: number) => (net.nodes[n]!.degree > 2 ? 1.7 : 0.35)
  // A short road between two junctions keeps a lane, with less room left at each end, so that whatever is beyond it can be reached.
  const room = (i: number, l: { from: number; to: number }) => {
    const need = size(l.from) + size(l.to) + 1
    return paths[i]!.length >= need ? 1 : Math.max(0, (paths[i]!.length - 0.5) / need)
  }
  const ok = net.lanes.map((l, i) => room(i, l) > 0.2 && net.nodes[l.from]!.degree > 1 && net.nodes[l.to]!.degree > 1)
  const id = new Map<number, number>()
  net.lanes.forEach((l, i) => {
    if (!ok[i]) {
      return
    }
    id.set(l.id, lanes.length)
    const path = pathOf(cut(paths[i]!, size(l.from) * room(i, l), paths[i]!.length - size(l.to) * room(i, l)))
    lanes.push({
      id: lanes.length,
      path,
      kind: 'road',
      road: l.edge.id,
      width: 0.55,
      speed,
      next: [],
      prev: [],
      junction: -1,
      stopAt: path.length,
      conflicts: [],
      crossings: [],
    })
  })
  net.nodes.forEach((n, k) => {
    const j: Junction = { id: junctions.length, x: n.x, y: n.y, z: n.z, control: 'give-way', turns: [], phases: [] }
    const made: Array<{ t: number; rank: number; from: number; to: number }> = []
    for (const a of n.arms) {
      for (const o of n.out) {
        const [A, B] = [net.lanes[a.id]!, net.lanes[o.id]!]
        if (A.edge === B.edge || !id.has(a.id) || !id.has(o.id)) {
          continue
        }
        const [f, t] = [lanes[must(id.get(a.id))]!, lanes[must(id.get(o.id))]!]
        const [p, q] = [f.path.pts, t.path.pts]
        const end = p[p.length - 1]!
        const before = p[Math.max(0, p.length - 3)]!
        const start = q[0]!
        const after = q[Math.min(q.length - 1, 2)]!
        const unit = (u: Pt, v: Pt) => {
          const d = or(Math.hypot(v[0] - u[0], v[1] - u[1]), 1)
          return [(v[0] - u[0]) / d, (v[1] - u[1]) / d]
        }
        const [d0, d1] = [unit(before, end), unit(start, after)]
        const far = Math.hypot(start[0] - end[0], start[1] - end[1])
        const turn = Math.atan2(d0[0]! * d1[1]! - d0[1]! * d1[0]!, d0[0]! * d1[0]! + d0[1]! * d1[1]!)
        if (Math.abs(turn) > 2.3) {
          continue
        }
        const [c0, c1] = [
          [end[0] + d0[0]! * far * 0.4, end[1] + d0[1]! * far * 0.4],
          [start[0] - d1[0]! * far * 0.4, start[1] - d1[1]! * far * 0.4],
        ]
        const m = Math.max(4, Math.ceil(far / 0.15))
        const pts = Array.from({ length: m + 1 }, (_, i): Pt => {
          const s = i / m
          const r = 1 - s
          const [w0, w1, w2, w3] = [r * r * r, 3 * r * r * s, 3 * r * s * s, s * s * s]
          return [
            w0 * end[0] + w1 * c0[0]! + w2 * c1[0]! + w3 * start[0],
            w0 * end[1] + w1 * c0[1]! + w2 * c1[1]! + w3 * start[1],
            end[2] + (start[2] - end[2]) * s,
          ]
        })
        const l: DriveLane = {
          id: lanes.length,
          path: pathOf(pts),
          kind: 'turn',
          turn: turn > 0.5 ? 'left' : turn < -0.5 ? 'right' : 'straight',
          road: f.road,
          width: 0.55,
          speed: Math.min(speed, Math.max(2, speed * (1 - Math.abs(turn) * 0.45))),
          next: [t.id],
          prev: [f.id],
          junction: j.id,
          stopAt: 0,
          conflicts: [],
          crossings: [],
        }
        lanes.push(l)
        f.next.push(l.id)
        t.prev.push(l.id)
        j.turns.push(l.id)
        made.push({
          t: l.id,
          rank:
            Math.abs(turn) * 2 +
            (A.edge.bridge ? 4 : 0) +
            (net.nodes[k]!.degree > 2 && Math.abs(turn) > 0.5 && turn > 0 ? 1 : 0),
          from: f.id,
          to: t.id,
        })
      }
    }
    if (made.length === 0) {
      return
    }
    for (const a of j.turns) {
      for (const p of lanes[a]!.prev) {
        lanes[p]!.junction = j.id
      }
    }
    for (const a of made) {
      for (const b of made) {
        if (a !== b && a.from !== b.from) {
          lanes[a.t]!.conflicts.push({
            lane: b.t,
            s: 0,
            otherS: 0,
            yields: a.rank > b.rank || (a.rank === b.rank && a.t > b.t),
          })
        }
      }
    }
    junctions.push(j)
  })
  return { metre, lanes, junctions, walkNodes: [], walks: [], buildings: [], parking: [], stops: [] }
}

/** Traffic that is only passing through: it stays on the motorway for ever and never has to be anywhere. */
export class High {
  net: Net
  cars: Cars
  time = 0
  /** How many of them are about, 0 to 1. Others wait until nobody is looking. */
  share = 1
  private readonly dice: Dice
  private slow = 0
  constructor(roads: Roads, metre: number, seed: number, most = 210) {
    this.net = new Net(highMap(roads, metre, 26 * metre))
    this.cars = new Cars(this.net, seed)
    this.dice = new Dice(seed ^ 0x77)
    const good = this.net.lanes.filter((l) => l.ok && !l.turn)
    const total = good.reduce((n, l) => n + l.t.length, 0)
    const n = Math.min(most, Math.floor(total / 12))
    const kinds: ReadonlyArray<Vehicle['kind']> = ['car', 'car', 'car', 'car', 'car', 'van', 'van', 'lorry', 'taxi']
    for (const l of good) {
      for (
        let s = 2.2, k = Math.round((n * l.t.length) / total);
        k > 0;
        k--, s += l.t.length / Math.max(1, Math.round((n * l.t.length) / total))
      ) {
        if (s > l.t.length - 1) {
          break
        }
        const v = this.cars.make(this.dice.pick(kinds), 'passing')
        v.temper = this.dice.range(0.8, 1.05)
        this.cars.drop(v, l.id, s)
        v.v = 3
        this.onward(v)
      }
    }
    for (let i = 0; i < 120 && this.cars.list.length !== 0; i++) {
      this.step(0.1)
    }
  }
  private onward(v: Vehicle) {
    const { lanes } = this.net
    while (v.route.length < 6) {
      const at = v.route.length !== 0 ? v.route[v.route.length - 1]! : v.lane
      const ways = lanes[at]!.next.filter((q) => lanes[q]!.ok && !lanes[q]!.shut)
      if (ways.length === 0) {
        return
      }
      const on = ways.find((q) => lanes[q]!.lane.turn === 'straight')
      v.route.push(on !== undefined && this.dice.chance(0.6) ? on : this.dice.pick(ways))
    }
  }
  /** `seen`: is this one in the picture? */
  step(dt: number, seen?: (v: Vehicle) => boolean) {
    this.time += dt
    this.cars.step(dt, this.time)
    for (const v of this.cars.list) {
      if (v.state === 'lane' && v.route.length < 4) {
        this.onward(v)
      }
    }
    this.slow -= dt
    if (this.slow > 0 || !seen) {
      return
    }
    this.slow = 0.4
    const { list } = this.cars
    const about = list.reduce((n, v) => n + (v.state === 'lane' ? 1 : 0), 0)
    const want = Math.round(list.length * this.share)
    if (about > want + 2) {
      const v = list.find((q) => q.state === 'lane' && q.leave.length === 0 && q.thrown < this.time && !seen(q))
      if (v) {
        this.cars.leaveAll(v)
        v.state = 'off'
        v.route = []
        v.z = -999
      }
    } else if (about < want - 2) {
      const v = must(list.find((q) => q.state === 'off'))
      const l = this.net.lanes[this.dice.int(0, this.net.lanes.length - 1)]!
      const s = l.t.length * 0.5
      if (l.turn || !l.ok || s < 2.5 || this.cars.on[l.id]!.some((u) => Math.abs(u.s - s) < 4)) {
        return
      }
      const o = point()
      l.t.at(s, o)
      if (seen({ ...v, x: o.x, y: o.y, z: o.z })) {
        return
      }
      this.cars.drop(v, l.id, s)
      v.v = 3
      this.onward(v)
    }
  }
}
