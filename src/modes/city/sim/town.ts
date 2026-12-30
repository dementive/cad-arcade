/**
 * A small town drawn by hand to the letter of `StreetMap`: an avenue with lights, give-ways, a roundabout, a dead end,
 * a bridge, a railway, and nearly two hundred buildings. The simulation is tried out here before it meets a real part.
 */
import { must } from '../../../core/must.ts'
import type {
  Building,
  DriveLane,
  Junction,
  ParkingPlace,
  Pt,
  StreetMap,
  TransitStop,
  Use,
  WalkLink,
  WalkNode,
} from '../streets/streetmap.ts'
import { Dice, pathOf } from './geom.ts'
const M = 0.2
/** Middle of a lane from the middle of the road, of a parked car, and of the pavement; and half a pavement. */
const LANE = 0.32
const BAY = 0.84
const PAVE = 1.34
const WIDE = 0.5
const BOX = 1.0
const RING = 2.8

type XY = [number, number]
interface Node {
  id: number
  x: number
  y: number
  control: Junction['control']
  arms: Array<{ edge: Edge; out: XY }>
  big: boolean
}
interface Edge {
  id: number
  a: Node
  b: Node
  rank: number
  d: XY
  n: XY
  len: number
  bridge: boolean
  blind: boolean
}

const bend = (p0: XY, d0: XY, p1: XY, d1: XY, n = 14): Array<XY> => {
  const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
  const dot = d0[0] * d1[0] + d0[1] * d1[1]
  const k = l * (dot > 0.9 ? 0.34 : 0.39)
  const out: Array<XY> = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    out.push([
      a * p0[0] + b * (p0[0] + d0[0] * k) + c * (p1[0] - d1[0] * k) + d * p1[0],
      a * p0[1] + b * (p0[1] + d0[1] * k) + c * (p1[1] - d1[1] * k) + d * p1[1],
    ])
  }
  return out
}

export const testTown = (seed = 7): StreetMap => {
  const dice = new Dice(seed)
  const nodes: Array<Node> = []
  const edges: Array<Edge> = []
  const [NX, NY, DX, DY] = [5, 4, 21, 15]
  const node = (x: number, y: number) => {
    const n: Node = { id: nodes.length, x, y, control: 'give-way', arms: [], big: false }
    nodes.push(n)
    return n
  }
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      node(i * DX, j * DY)
    }
  }
  const at = (i: number, j: number) => nodes[j * NX + i]!
  const edge = (a: Node, b: Node, rank = 1, bridge = false, blind = false) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const d: XY = [(b.x - a.x) / len, (b.y - a.y) / len]
    const e: Edge = { id: edges.length, a, b, rank, d, n: [d[1], -d[0]], len, bridge, blind }
    edges.push(e)
    a.arms.push({ edge: e, out: d })
    b.arms.push({ edge: e, out: [-d[0], -d[1]] })
    return e
  }
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      if (i < NX - 1) {
        edge(at(i, j), at(i + 1, j), j === 1 ? 2 : 1)
      }
      if (j < NY - 1) {
        edge(at(i, j), at(i, j + 1), i === 2 ? 2 : 1, i === 1 && j === 2)
      }
    }
  }
  const end = node(4 * DX + 15, 2 * DY)
  edge(at(4, 2), end, 0, false, true)
  for (const i of [1, 2, 3]) {
    at(i, 1).control = 'signals'
  }
  at(2, 2).control = 'roundabout'
  at(2, 2).big = true
  for (const n of nodes) {
    if (n.arms.length < 3) {
      n.control = 'open'
    }
  }

  const map: StreetMap = {
    metre: M,
    lanes: [],
    junctions: [],
    walkNodes: [],
    walks: [],
    buildings: [],
    parking: [],
    stops: [],
    rails: [],
    spots: [],
  }
  const lane = (
    pts: Array<Pt>,
    kind: DriveLane['kind'],
    road: number,
    speed: number,
    junction: number,
    turn?: DriveLane['turn'],
  ) => {
    const path = pathOf(pts)
    const l: DriveLane = {
      id: map.lanes.length,
      path,
      kind,
      road,
      width: 0.6,
      speed,
      next: [],
      prev: [],
      junction,
      stopAt: path.length,
      conflicts: [],
      crossings: [],
      turn,
    }
    map.lanes.push(l)
    return l
  }
  const join = (a: DriveLane, b: DriveLane) => {
    a.next.push(b.id)
    b.prev.push(a.id)
  }
  const cut = (n: Node) => (n.big ? RING + 0.3 : BOX)
  const speed = [1.7, 2.1, 2.7]
  /** The hump of the bridge. */
  const zOn = (e: Edge, s: number) =>
    e.bridge && s > 3 && s < e.len - 3 ? 0.6 * Math.sin((Math.PI * (s - 3)) / (e.len - 6)) ** 2 : 0

  // ---- lanes along the streets
  const into = new Map<string, DriveLane>()
  const from = new Map<string, DriveLane>()
  for (const e of edges) {
    for (const way of [1, -1]) {
      const [n0, n1] = way > 0 ? [e.a, e.b] : [e.b, e.a]
      const d: XY = [e.d[0] * way, e.d[1] * way]
      const r: XY = [d[1], -d[0]]
      const [s0, s1] = [cut(n0), e.len - (e.blind && n1 === end ? 2.3 : cut(n1))]
      const start = e.blind && n0 === end ? 2.3 : s0
      const pts: Array<Pt> = []
      const steps = Math.ceil((s1 - start) / 0.5)
      for (let i = 0; i <= steps; i++) {
        const s = start + ((s1 - start) * i) / steps
        pts.push([n0.x + d[0] * s + r[0] * LANE, n0.y + d[1] * s + r[1] * LANE, zOn(e, way > 0 ? s : e.len - s)])
      }
      const l = lane(pts, 'road', e.id, speed[e.rank]!, n1.id)
      into.set(`${n1.id}.${e.id}`, l)
      from.set(`${n0.id}.${e.id}`, l)
    }
  }
  // ---- turns
  const head = (l: DriveLane, last: boolean): [XY, XY] => {
    const p = l.path.pts
    const a = p[last ? p.length - 2 : 0]!
    const b = p[last ? p.length - 1 : 1]!
    const k = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [last ? [b[0], b[1]] : [a[0], a[1]], [(b[0] - a[0]) / k, (b[1] - a[1]) / k]]
  }
  for (const n of nodes) {
    const j: Junction = { id: n.id, x: n.x, y: n.y, z: 0, control: n.control, turns: [], phases: [] }
    map.junctions.push(j)
    for (const a of n.arms) {
      for (const b of n.arms) {
        if (a === b && n !== end) {
          continue
        }
        const [i, o] = [must(into.get(`${n.id}.${a.edge.id}`)), must(from.get(`${n.id}.${b.edge.id}`))]
        const [p0, d0] = head(i, true)
        const [p1, d1] = head(o, false)
        const cross = d0[0] * d1[1] - d0[1] * d1[0]
        const turn = a === b ? 'back' : Math.abs(cross) < 0.4 ? 'straight' : cross > 0 ? 'left' : 'right'
        let pts: Array<XY>
        if (n.big) {
          // Anticlockwise round the island.
          const R = 1.75
          const a0 = Math.atan2(p0[1] - n.y, p0[0] - n.x) + 0.62
          let a1 = Math.atan2(p1[1] - n.y, p1[0] - n.x) - 0.62
          while (a1 < a0 - 0.2) {
            a1 += Math.PI * 2
          }
          a1 = Math.max(a1, a0 + 0.02)
          const ring = (q: number): XY => [n.x + Math.cos(q) * R, n.y + Math.sin(q) * R]
          const way = (q: number): XY => [-Math.sin(q), Math.cos(q)]
          pts = [...bend(p0, d0, ring(a0), way(a0), 10)]
          const k = Math.max(1, Math.ceil((a1 - a0) / 0.12))
          for (let q = 1; q <= k; q++) {
            pts.push(ring(a0 + ((a1 - a0) * q) / k))
          }
          pts.push(...bend(ring(a1), way(a1), p1, d1, 10).slice(1))
        } else if (turn === 'back') {
          // Round the end of a dead end.
          const c: XY = [p0[0] + d0[0] * 1.5 - d0[1] * LANE, p0[1] + d0[1] * 1.5 + d0[0] * LANE]
          const base = Math.atan2(-d0[1], -d0[0])
          pts = [
            ...bend(
              p0,
              d0,
              [c[0] + Math.cos(base + 0.95) * 0.95, c[1] + Math.sin(base + 0.95) * 0.95],
              [-Math.sin(base + 0.95), Math.cos(base + 0.95)],
              8,
            ),
          ]
          for (let q = 1; q <= 36; q++) {
            const w = base + 0.95 + ((Math.PI * 2 - 1.9) * q) / 36
            pts.push([c[0] + Math.cos(w) * 0.95, c[1] + Math.sin(w) * 0.95])
          }
          const w = base - 0.95
          pts.push(
            ...bend(
              [c[0] + Math.cos(w) * 0.95, c[1] + Math.sin(w) * 0.95],
              [-Math.sin(w), Math.cos(w)],
              p1,
              d1,
              8,
            ).slice(1),
          )
        } else {
          pts = bend(p0, d0, p1, d1)
        }
        const l = lane(
          pts.map((p): Pt => [p[0], p[1], 0]),
          'turn',
          -1,
          turn === 'straight' ? speed[Math.min(a.edge.rank, b.edge.rank)]! : 1.2,
          n.id,
          turn,
        )
        join(i, l)
        join(l, o)
        j.turns.push(l.id)
      }
    }
    // Who gives way to whom.
    const rankOf = (l: number) => edges[map.lanes[map.lanes[l]!.prev[0]!]!.road]!.rank
    for (const p of j.turns) {
      for (const q of j.turns) {
        if (p === q || map.lanes[p]!.prev[0] === map.lanes[q]!.prev[0]) {
          continue
        }
        const [A, B] = [map.lanes[p]!, map.lanes[q]!]
        let best = Infinity
        let [s, t] = [0, 0]
        A.path.pts.forEach((u, i) =>
          B.path.pts.forEach((v, k) => {
            const d = Math.hypot(u[0] - v[0], u[1] - v[1])
            if (d < best) {
              best = d
              s = A.path.at[i]!
              t = B.path.at[k]!
            }
          }),
        )
        if (best > 0.4) {
          continue
        }
        const [, da] = head(map.lanes[A.prev[0]!]!, true)
        const [, db] = head(map.lanes[B.prev[0]!]!, true)
        const facing = da[0] * db[0] + da[1] * db[1] < -0.7
        const right = da[0] * db[1] - da[1] * db[0] > 0.5
        const yields = n.big
          ? s < t
          : rankOf(p) !== rankOf(q)
            ? rankOf(p) < rankOf(q)
            : facing
              ? A.turn === 'left' && B.turn !== 'left'
              : right
        A.conflicts.push({ lane: q, s, otherS: t, yields })
      }
    }
  }

  // ---- pavements: two corners in every quarter of a crossing
  const walkNode = (x: number, y: number, z = 0) => {
    const n: WalkNode = { id: map.walkNodes.length, x, y, z, links: [] }
    map.walkNodes.push(n)
    return n
  }
  const walk = (
    a: WalkNode,
    b: WalkNode,
    kind: WalkLink['kind'],
    width: number,
    mid: Array<Pt> = [],
    junction = -1,
  ) => {
    const l: WalkLink = {
      id: map.walks.length,
      a: a.id,
      b: b.id,
      path: pathOf([[a.x, a.y, a.z], ...mid, [b.x, b.y, b.z]]),
      width,
      kind,
      junction,
      lanes: [],
    }
    map.walks.push(l)
    a.links.push(l.id)
    b.links.push(l.id)
    return l
  }
  /** The end of the pavement to the left or right of an arm, looking out from the node. */
  const kerb = new Map<string, WalkNode>()
  const key = (n: Node, o: XY, side: number) => `${n.id}.${Math.round(o[0])}.${Math.round(o[1])}.${side}`
  const four: Array<XY> = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]
  for (const n of nodes) {
    if (n === end) {
      continue
    }
    const far = n.big ? 3.3 : PAVE
    for (let q = 0; q < 4; q++) {
      const [o, p] = [four[q]!, four[(q + 1) % 4]!]
      const c: Array<WalkNode> = []
      if (n.big) {
        c.push(
          walkNode(n.x + o[0] * far + p[0] * PAVE, n.y + o[1] * far + p[1] * PAVE),
          walkNode(n.x + p[0] * far + o[0] * PAVE, n.y + p[1] * far + o[1] * PAVE),
        )
        const r = 3.35
        const [a0, a1] = [Math.atan2(PAVE, far), Math.atan2(far, PAVE)]
        const base = Math.atan2(o[1], o[0])
        const mid: Array<Pt> = []
        for (let k = 1; k < 8; k++) {
          const w = base + a0 + ((a1 - a0) * k) / 8
          mid.push([n.x + Math.cos(w) * r, n.y + Math.sin(w) * r, 0])
        }
        walk(c[0]!, c[1]!, 'pavement', WIDE, mid)
      } else {
        const w = walkNode(n.x + (o[0] + p[0]) * PAVE, n.y + (o[1] + p[1]) * PAVE)
        c.push(w, w)
      }
      kerb.set(key(n, o, 1), c[0]!)
      kerb.set(key(n, p, -1), c[1]!)
    }
    for (const o of four) {
      const arm = n.arms.find((a) => Math.round(a.out[0]) === o[0] && Math.round(a.out[1]) === o[1])
      const [l, r] = [must(kerb.get(key(n, o, 1))), must(kerb.get(key(n, o, -1)))]
      if (!arm) {
        if (l !== r) {
          walk(l, r, 'pavement', WIDE)
        }
        continue
      }
      const w = walk(l, r, 'crossing', 0.44, [], n.control === 'signals' ? n.id : -1)
      const [i, u] = [must(into.get(`${n.id}.${arm.edge.id}`)), must(from.get(`${n.id}.${arm.edge.id}`))]
      const [near, wide] = [far - cut(n) - 0.23, far - cut(n) + 0.23]
      i.crossings.push({ walk: w.id, from: i.path.length - wide, to: i.path.length - near })
      i.stopAt = i.path.length - wide - 0.16
      u.crossings.push({ walk: w.id, from: near, to: wide })
      w.lanes.push(i.id, u.id)
    }
  }
  /** The pavement on one side of a street: side +1 is to the left looking from a to b. */
  const sides = new Map<string, WalkLink>()
  for (const e of edges) {
    for (const s of [1, -1]) {
      if (e.blind) {
        continue
      }
      const [p, q] = [must(kerb.get(key(e.a, e.d, s))), must(kerb.get(key(e.b, [-e.d[0], -e.d[1]], -s)))]
      const mid: Array<Pt> = []
      if (e.bridge) {
        for (let k = 1; k < 24; k++) {
          const w = (e.len * k) / 24
          if (w < 1.9 || w > e.len - 1.9) {
            continue
          }
          mid.push([e.a.x + e.d[0] * w - e.n[0] * s * PAVE, e.a.y + e.d[1] * w - e.n[1] * s * PAVE, zOn(e, w)])
        }
      }
      sides.set(`${e.id}.${s}`, walk(p, q, e.bridge ? 'bridge' : 'pavement', WIDE, mid))
    }
    if (e.blind) {
      // Round the end and back.
      const [p, q] = [must(kerb.get(key(e.a, e.d, 1))), must(kerb.get(key(e.a, e.d, -1)))]
      const [m1, m2] = [walkNode(e.b.x - 2.6, e.b.y + PAVE), walkNode(e.b.x - 2.6, e.b.y - PAVE)]
      sides.set(`${e.id}.1`, walk(p, m1, 'pavement', WIDE))
      sides.set(`${e.id}.-1`, walk(q, m2, 'pavement', WIDE))
      const mid: Array<Pt> = []
      const c: XY = [e.b.x - 0.8, e.b.y]
      for (let k = 0; k <= 14; k++) {
        const w = 2.25 - (4.5 * k) / 14
        mid.push([c[0] + Math.cos(w) * 1.72, c[1] + Math.sin(w) * 1.72, 0])
      }
      walk(m1, m2, 'pavement', WIDE, mid)
    }
  }

  // ---- lights: straight on and right together, lefts on their own, and one phase for everybody on foot
  for (const n of nodes) {
    if (n.control === 'signals') {
      const j = map.junctions[n.id]!
      const along = (t: number, flat: boolean) => {
        const [, d] = head(map.lanes[map.lanes[t]!.prev[0]!]!, true)
        return Math.abs(d[0]) > 0.7 === flat
      }
      for (const flat of [true, false]) {
        for (const left of [false, true]) {
          const turns = j.turns.filter((t) => along(t, flat) && (map.lanes[t]!.turn === 'left') === left)
          if (turns.length !== 0) {
            j.phases.push({ turns, walks: [], seconds: left ? 4 : flat ? 9 : 7 })
          }
        }
      }
      j.phases.push({
        turns: [],
        walks: map.walks.filter((w) => w.kind === 'crossing' && w.junction === n.id).map((w) => w.id),
        seconds: 5,
      })
    }
  }

  // ---- houses, bays and drives along every side of every street
  const wide: Partial<Record<Use, number>> = {
    home: 2,
    shop: 2,
    cafe: 1.8,
    office: 3,
    school: 4.6,
    factory: 4.8,
    civic: 4,
    fun: 5,
    farm: 3,
    station: 3,
  }
  const taken: Array<Array<XY>> = []
  const clash = (p: Array<XY>) => {
    const [x0, x1, y0, y1] = [
      Math.min(...p.map((q) => q[0])),
      Math.max(...p.map((q) => q[0])),
      Math.min(...p.map((q) => q[1])),
      Math.max(...p.map((q) => q[1])),
    ]
    return taken.some(
      (t) =>
        Math.min(...t.map((q) => q[0])) < x1 + 0.15 &&
        Math.max(...t.map((q) => q[0])) > x0 - 0.15 &&
        Math.min(...t.map((q) => q[1])) < y1 + 0.15 &&
        Math.max(...t.map((q) => q[1])) > y0 - 0.15,
    )
  }
  const add = (
    use: Use,
    name: string,
    room: number,
    c: XY,
    dir: XY,
    back: XY,
    w: number,
    d: number,
    link: WalkLink,
    s: number,
    h: number,
  ) => {
    const p = (
      [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 1],
      ] satisfies Array<XY>
    ).map(([a, b]): XY => [
      c[0] + dir[0] * a * (w / 2) + back[0] * b * d,
      c[1] + dir[1] * a * (w / 2) + back[1] * b * d,
    ])
    const area = p.reduce((q, a, i) => {
      const b = p[(i + 1) % 4]!
      return q + a[0] * b[1] - a[1] * b[0]
    }, 0)
    if (area < 0) {
      p.reverse()
    }
    if (clash(p) || onStreet(p)) {
      return null
    }
    taken.push(p)
    const b: Building = {
      id: map.buildings.length,
      use,
      name,
      footprint: p,
      z: 0,
      height: h,
      room,
      door: { x: c[0], y: c[1], z: 0, link: link.id, s },
    }
    map.buildings.push(b)
    return b
  }
  const lines = [
    ...map.lanes.map((l) => ({ pts: l.path.pts, r: 0.35 })),
    ...map.walks.map((w) => ({ pts: w.path.pts, r: w.width / 2 + 0.02 })),
  ]
  const onStreet = (p: Array<XY>) => {
    const [x0, x1, y0, y1] = [
      Math.min(...p.map((q) => q[0])),
      Math.max(...p.map((q) => q[0])),
      Math.min(...p.map((q) => q[1])),
      Math.max(...p.map((q) => q[1])),
    ]
    return lines.some(({ pts, r }) =>
      pts.some((a, i) => {
        const b = pts[Math.min(i + 1, pts.length - 1)]!
        const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3))
        for (let q = 0; q <= k; q++) {
          const [x, y] = [a[0] + ((b[0] - a[0]) * q) / k, a[1] + ((b[1] - a[1]) * q) / k]
          if (x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r) {
            return true
          }
        }
        return false
      }),
    )
  }
  const drives = (e: Edge) => e.blind || (e.rank === 1 && e.d[0] === 1 && (e.a.y === 0 || e.a.y === 3 * DY))
  const special: Array<[Use, string, number]> = [
    ['school', 'Hill Street School', 260],
    ['civic', 'General Hospital', 60],
    ['fun', 'Town Stadium', 420],
    ['civic', 'Town Hall', 50],
    ['civic', 'St Ann Church', 10],
    ['fun', 'Regal Cinema', 80],
    ['factory', 'Bracket Works', 90],
    ['factory', 'Gear Works', 90],
    ['shop', 'Morning Bakery', 6],
    ['fun', 'Sports Club', 40],
    ['school', 'Bridge Road School', 170],
  ]
  const sideList: Array<{ e: Edge; s: number }> = []
  for (const e of edges) {
    for (const s of [1, -1]) {
      sideList.push({ e, s })
    }
  }
  // The big ones first, each on its own street.
  const spots: Array<{ use: Use; name: string; room: number; e: number; s: number; u: number }> = special.map(
    ([use, name, room], i) => ({
      use,
      name,
      room,
      e: [3, 9, 27, 14, 20, 11, 24, 26, 12, 17, 23][i]! % edges.length,
      s: i % 2 !== 0 ? 1 : -1,
      u: 0.5,
    }),
  )
  const place = (
    e: Edge,
    s: number,
    u: number,
    use: Use,
    name: string,
    room: number,
    w: number,
    d: number,
    h: number,
  ) => {
    const link = must(sides.get(`${e.id}.${s}`))
    if (e.bridge) {
      return null
    }
    const back: XY = [-e.n[0] * s, -e.n[1] * s]
    const setback = PAVE + WIDE / 2 + (drives(e) ? 1.25 : 0.12)
    const c: XY = [e.a.x + e.d[0] * u + back[0] * setback, e.a.y + e.d[1] * u + back[1] * setback]
    const first = map.walkNodes[link.a]!
    const s0 = Math.abs((c[0] - first.x) * e.d[0] + (c[1] - first.y) * e.d[1])
    return add(use, name, room, c, e.d, back, w, d, link, s0, h)
  }
  for (const q of spots) {
    const e = edges[q.e]!
    for (const u of [0.5, 0.35, 0.65]) {
      if (
        place(e, q.s, e.len * u, q.use, q.name, q.room, wide[q.use]!, q.use === 'fun' && q.room > 200 ? 4.4 : 3, 1.6)
      ) {
        break
      }
    }
  }
  let n = 0
  for (const { e, s } of sideList) {
    const mid = (e.a.x + e.b.x) / 2
    const centre = Math.abs(mid - 2 * DX) < DX * 1.2 && Math.abs((e.a.y + e.b.y) / 2 - DY) < DY * 0.9
    for (let u = 2.2; u < e.len - (e.blind ? 3.2 : 1.6);) {
      const use: Use = centre
        ? dice.pick<Use>(['shop', 'shop', 'cafe', 'office', 'office', 'home'])
        : e.rank === 2
          ? dice.pick<Use>(['shop', 'office', 'home', 'home', 'cafe'])
          : dice.chance(0.05)
            ? 'shop'
            : 'home'
      const w = wide[use]! * dice.range(0.9, 1.15)
      const tall = centre || e.rank === 2
      const room =
        use === 'home'
          ? tall
            ? dice.int(10, 20)
            : drives(e)
              ? dice.int(2, 5)
              : dice.int(5, 14)
          : use === 'office'
            ? dice.int(14, 34)
            : use === 'shop'
              ? dice.int(8, 14)
              : dice.int(10, 18)
      if (
        place(
          e,
          s,
          u + w / 2,
          use,
          `${use === 'home' ? 'House' : use === 'shop' ? 'Shop' : use === 'cafe' ? 'Café' : 'Office'} ${++n}`,
          room,
          w,
          dice.range(1.9, 2.3),
          tall ? 2.4 : 1.4,
        )
      ) {
        u += w + 0.2
      } else {
        u += 0.5
      }
    }
    if (e.bridge) {
      continue
    }
    // Somewhere to leave the car.
    const [l, link] = [
      s > 0 ? must(from.get(`${e.b.id}.${e.id}`)) : must(from.get(`${e.a.id}.${e.id}`)),
      must(sides.get(`${e.id}.${s}`)),
    ]
    const back: XY = [-e.n[0] * s, -e.n[1] * s]
    const dir: XY = s > 0 ? [-e.d[0], -e.d[1]] : e.d
    const head2 = Math.atan2(dir[1], dir[0])
    const here = (x: number, y: number) => {
      const a = l.path.pts[0]!
      const w = map.walkNodes[link.a]!
      return { s: (x - a[0]) * dir[0] + (y - a[1]) * dir[1], linkS: Math.abs((x - w.x) * e.d[0] + (y - w.y) * e.d[1]) }
    }
    if (drives(e)) {
      for (const b of map.buildings.filter((q) => q.door.link === link.id && q.use === 'home')) {
        const w = Math.hypot(b.footprint[1]![0] - b.footprint[0]![0], b.footprint[1]![1] - b.footprint[0]![1])
        const [x, y] = [
          b.door.x - e.d[0] * Math.min(0.65, w / 2) - back[0] * 0.62,
          b.door.y - e.d[1] * Math.min(0.65, w / 2) - back[1] * 0.62,
        ]
        const p: ParkingPlace = {
          id: map.parking.length,
          x,
          y,
          z: 0,
          heading: Math.atan2(back[1], back[0]),
          lane: l.id,
          ...here(x, y),
          link: link.id,
          building: b.id,
        }
        if (p.s > 2.4 && p.s < l.path.length - 3) {
          map.parking.push(p)
        }
      }
    } else if (e.rank < 2) {
      for (let u = 4.2; u < e.len - 4; u += 1.32) {
        const [x, y] = [e.a.x + e.d[0] * u + back[0] * BAY, e.a.y + e.d[1] * u + back[1] * BAY]
        map.parking.push({
          id: map.parking.length,
          x,
          y,
          z: 0,
          heading: head2,
          lane: l.id,
          ...here(x, y),
          link: link.id,
          building: -1,
        })
      }
    }
  }

  // ---- buses round the middle, and the train round everything
  const stop = (e: Edge, s: number, name: string) => {
    const link = must(sides.get(`${e.id}.${s}`))
    const l = s > 0 ? must(from.get(`${e.b.id}.${e.id}`)) : must(from.get(`${e.a.id}.${e.id}`))
    const at2 = l.path.length * 0.62
    const p = l.path.pts.reduce(
      (a, _q, i) => (Math.abs(l.path.at[i]! - at2) < Math.abs(l.path.at[a]! - at2) ? i : a),
      0,
    )
    const w = map.walkNodes[link.a]!
    const [x, y] = l.path.pts[p]!
    const t: TransitStop = {
      id: map.stops.length,
      kind: 'bus',
      name,
      link: link.id,
      linkS: Math.abs((x - w.x) * e.d[0] + (y - w.y) * e.d[1]),
      lane: l.id,
      s: at2,
    }
    map.stops.push(t)
  }
  for (const [i, e] of edges.filter((q) => q.rank === 2).entries()) {
    for (const s of [1, -1]) {
      stop(e, s, `Avenue ${i}${s > 0 ? 'A' : 'B'}`)
    }
  }
  for (const e of [
    must(edges.find((q) => q.a === at(0, 0) && q.b === at(0, 1))),
    must(edges.find((q) => q.a === at(4, 1) && q.b === at(4, 2))),
  ]) {
    for (const s of [1, -1]) {
      stop(e, s, `Side ${e.id}${s > 0 ? 'A' : 'B'}`)
    }
  }
  const [X0, X1, Y0, Y1, R] = [-9, 4 * DX + 22, -9, 3 * DY + 9, 7]
  const loop: Array<Pt> = []
  for (const [cx, cy, a0] of [
    [X1 - R, Y0 + R, -Math.PI / 2],
    [X1 - R, Y1 - R, 0],
    [X0 + R, Y1 - R, Math.PI / 2],
    [X0 + R, Y0 + R, Math.PI],
  ] as const) {
    for (let k = 0; k <= 12; k++) {
      const a = a0 + (k / 12) * (Math.PI / 2)
      loop.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0])
    }
  }
  loop.push(loop[0]!)
  const rail = pathOf(loop)
  const rails = { path: rail, loop: true, stops: new Array<{ stop: number; s: number }>() }
  for (const [name, x, y, from2] of [
    ['South Halt', 1.5 * DX, Y0 + 0.75, at(1, 0)],
    ['North Halt', 2.5 * DX, Y1 - 0.75, at(3, 3)],
  ] satisfies Array<[string, number, number, Node]>) {
    const [a, b] = [walkNode(x - 6, y), walkNode(x + 6, y)]
    const p = walk(a, b, 'platform', 0.7)
    const up = y < 0 ? 1 : -1
    for (const [w, o] of [
      [a, [-1, 0]],
      [b, [1, 0]],
    ] satisfies Array<[WalkNode, XY]>) {
      const corner = kerb.get(key(from2, [0, -up], o[0] > 0 === up > 0 ? 1 : -1)) ?? [...kerb.values()][0]!
      const my = y + up * 1.2
      // Round the houses, with elbow room.
      const free = (x: number) => !taken.some((t) => crosses([x, corner.y], [x, my], t))
      const x =
        [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3, -3, 3.6, -3.6].map((d) => corner.x + d).find(free) ??
        corner.x
      const mid = walkNode(x, my)
      if (Math.abs(x - corner.x) > 0.1) {
        const side = walkNode(x, corner.y)
        walk(corner, side, 'path', 0.4)
        walk(side, mid, 'path', 0.5)
      } else {
        walk(corner, mid, 'path', 0.5)
      }
      walk(mid, w, 'stairs', 0.5)
    }
    let best = Infinity
    let s = 0
    rail.pts.forEach((q, i) => {
      if (i === 0) {
        return
      }
      const r = rail.pts[i - 1]!
      for (let k = 0; k <= 60; k++) {
        const [u, v] = [r[0] + ((q[0] - r[0]) * k) / 60, r[1] + ((q[1] - r[1]) * k) / 60]
        const d = Math.hypot(u - x, v - y)
        if (d < best) {
          best = d
          s = rail.at[i - 1]! + ((rail.at[i]! - rail.at[i - 1]!) * k) / 60
        }
      }
    })
    const t: TransitStop = { id: map.stops.length, kind: 'train', name, link: p.id, linkS: 6, lane: -1, s: 0 }
    map.stops.push(t)
    rails.stops.push({ stop: t.id, s })
  }
  must(map.rails, 'rails').push(rails)

  // ---- a park in the middle of one block, with paths across it
  const [px, py] = [2.5 * DX, 0.5 * DY]
  const corners = [at(2, 0), at(3, 0), at(3, 1), at(2, 1)].map((q, i) => must(kerb.get(key(q, four[i]!, 1))))
  const mids = corners.map((c) => walkNode(px + (c.x - px) * 0.42, py + (c.y - py) * 0.42))
  corners.forEach((c, i) => {
    if (!taken.some((t) => crosses([c.x, c.y], [mids[i]!.x, mids[i]!.y], t))) {
      walk(c, mids[i]!, 'path', 0.5)
    }
    walk(mids[i]!, mids[(i + 1) % 4]!, 'square', 1)
  })
  return map
}
const crosses = (a: XY, b: XY, poly: Array<XY>) => {
  const [x0, x1, y0, y1] = [
    Math.min(...poly.map((q) => q[0])) - 0.3,
    Math.max(...poly.map((q) => q[0])) + 0.3,
    Math.min(...poly.map((q) => q[1])) - 0.3,
    Math.max(...poly.map((q) => q[1])) + 0.3,
  ]
  for (let i = 0; i <= 60; i++) {
    const [x, y] = [a[0] + ((b[0] - a[0]) * i) / 60, a[1] + ((b[1] - a[1]) * i) / 60]
    if (x > x0 && x < x1 && y > y0 && y < y1) {
      return true
    }
  }
  return false
}
