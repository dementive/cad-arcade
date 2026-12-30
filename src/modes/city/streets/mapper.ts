/*
 * From the plan of the streets to everything that moves on them: kerbs with round corners, lanes, turns, who waits for
 * whom, lights, pavements and crossings. The ground is drawn from the same numbers.
 */
import { must, or } from '../../../core/must'
import type { P2 } from './grid'
import { heightOn, lineSample } from './roads'
import type {
  Building,
  DriveLane,
  Junction,
  ParkingPlace,
  Path,
  Pt,
  StreetMap,
  TransitStop,
  WalkLink,
  WalkNode,
} from './streetmap'
import { type Arm, HEAD, lineOf, METRE, PAVED, ROAD, type SEdge, type SNode, type Streets, WIDTH } from './streetplan'
import { TAU } from '../sim/geom'
/** How round a kerb is at a corner: 5 m. */
const KERB = 1
/** From the straight end of the kerbs to the middle of the crossing, and from there to where cars wait. */
const CROSS = 0.38
export const CROSSING = 0.5
/** Middle of a crossing to the stop line. */
export const WAIT = 0.42
/** Middle of the road to the middle of its lane. */
const laneAt = (e: SEdge) => (WIDTH[e.cls].half + WIDTH[e.cls].median) / 2
const laneWide = (e: SEdge) => WIDTH[e.cls].half - WIDTH[e.cls].median

const pathOf = (pts: Array<Pt>): Path => {
  const at = [0]
  for (let i = 1; i < pts.length; i++) {
    at.push(
      at[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]),
    )
  }
  return { pts, at, length: at[at.length - 1]! }
}
/** Somewhere along a path, and which way it goes there. */
export const along = (p: Path, s: number) => {
  let lo = 0
  let hi = p.at.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (p.at[mid]! <= s) {
      lo = mid
    } else {
      hi = mid
    }
  }
  const [a, b] = [p.pts[lo]!, p.pts[hi]!]
  const l = p.at[hi]! - p.at[lo]! !== 0 ? p.at[hi]! - p.at[lo]! : 1e-6
  const t = Math.min(1, Math.max(0, (s - p.at[lo]!) / l))
  const flat = or(Math.hypot(b[0] - a[0], b[1] - a[1]), 1e-6)
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    z: a[2] + (b[2] - a[2]) * t,
    dx: (b[0] - a[0]) / flat,
    dy: (b[1] - a[1]) / flat,
  }
}
/** Nearest point of a path. */
export const nearest = (p: Path, x: number, y: number) => {
  let best = { s: 0, d: Infinity }
  for (let i = 1; i < p.pts.length; i++) {
    const [ax, ay] = p.pts[i - 1]!
    const [bx, by] = p.pts[i]!
    const l = or((bx - ax) ** 2 + (by - ay) ** 2, 1e-9)
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l))
    const d = Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y)
    if (d < best.d) {
      best = { s: p.at[i - 1]! + (p.at[i]! - p.at[i - 1]!) * t, d }
    }
  }
  return best
}

const O = { x: 0, y: 0, dx: 0, dy: 0 }
/** A point beside an edge: `s` from its start, `side` to the left of its own direction. */
export const beside = (e: SEdge, s: number, side: number): P2 => {
  lineSample(e.path, e.at, s, O)
  // Between two samples of a bend, turn as smoothly as the bend does.
  const [x, y] = [O.x, O.y]
  lineSample(e.path, e.at, Math.max(0, s - 0.3), O)
  let [dx, dy] = [O.dx, O.dy]
  lineSample(e.path, e.at, Math.min(e.len, s + 0.3), O)
  dx += O.dx
  dy += O.dy
  const l = or(Math.hypot(dx, dy), 1)
  return [x - (dy / l) * side, y + (dx / l) * side]
}
/** The same, but measured outwards from one of its nodes. */
export const armAt = (a: Arm, s: number, left: number): P2 =>
  a.out ? beside(a.e, s, left) : beside(a.e, a.e.len - s, -left)
export const armDir = (a: Arm, s: number): P2 => {
  lineSample(a.e.path, a.e.at, a.out ? s : a.e.len - s, O)
  return a.out ? [O.dx, O.dy] : [-O.dx, -O.dy]
}
const high = (e: SEdge, s: number) => heightOn(e.zs, e.at, s) + ROAD

/** From one point to another, leaving along `d` and arriving along `f`. */
export const curve = (a: P2, d: P2, b: P2, f: P2, step = 0.18, pull = 0): Array<P2> => {
  // Where the two lines meet, if they do: then the curve is a true corner.
  const den = d[0] * f[1] - d[1] * f[0]
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  let [h, k] = [l / 3, l / 3]
  if (Math.abs(den) > 0.12) {
    const [u, v] = [
      ((b[0] - a[0]) * f[1] - (b[1] - a[1]) * f[0]) / den,
      ((b[0] - a[0]) * d[1] - (b[1] - a[1]) * d[0]) / den,
    ]
    const turn = Math.acos(Math.max(-1, Math.min(1, d[0] * f[0] + d[1] * f[1])))
    const q = ((4 / 3) * Math.tan(turn / 4)) / Math.tan(turn / 2)
    if (u > 0 && v < 0) {
      ;[h, k] = [u * q, -v * q]
    }
  }
  if (pull !== 0) {
    ;[h, k] = [pull, pull]
  }
  const n = Math.max(3, Math.ceil(l / step))
  return Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = i / n
    const [w0, w1, w2, w3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
    return [
      w0 * a[0] + w1 * (a[0] + d[0] * h) + w2 * (b[0] - f[0] * k) + w3 * b[0],
      w0 * a[1] + w1 * (a[1] + d[1] * h) + w2 * (b[1] - f[1] * k) + w3 * b[1],
    ]
  })
}

/** Where two kerbs `h` and `g` from their middles meet, and how far back a corner of this radius starts, along each. */
const setback = (h: number, g: number, turn: number, radius: number): [number, number] => {
  if (turn > 2.7) {
    return [1.1, 1.1]
  }
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const back = radius * Math.tan((Math.PI - turn) / 2)
  return [(g + h * c) / s + back, (h + g * c) / s + back]
}
/** Outside of a roundabout's circle, its lane, and the green in the middle. */
export const CIRCLE = { kerb: 2.75, lane: 2.05, isle: 1.35 }

/** Something to walk along that can still be cut, and have doors opened onto it. */
export interface Rail {
  id: number
  a: number
  b: number
  path: Path
  width: number
  kind: WalkLink['kind']
  junction: number
  lanes: Array<number>
  more: Partial<WalkLink>
  cuts: Array<{ s: number; node: number }>
  pins: Array<{ s: number; set: (link: number, s: number) => void }>
  /** Drawn up, then not built. */
  dead?: boolean
}

export class Mapper {
  lanes: Array<DriveLane> = []
  junctions: Array<Junction> = []
  nodes: Array<WalkNode> = []
  rails: Array<Rail> = []
  buildings: Array<Building> = []
  parking: Array<ParkingPlace> = []
  stops: Array<TransitStop> = []
  trains: Array<{ loop: Array<Pt>; stops: Array<{ stop: number; s: number }> }> = []
  roads: NonNullable<StreetMap['roads']> = []
  /** Lanes of an edge: with it, and against it. */
  laneOf = new Map<SEdge, [number, number]>()
  /** Pavements of an edge: on its left, and on its right. */
  paveOf = new Map<SEdge, [Rail, Rail]>()
  junctionOf = new Map<number, number>()
  /** Where each street is crossed at each end, for the paint. */
  crossings: Array<{ e: SEdge; s: number; node: number; rail: Rail; kind: 'zebra' | 'signals' | 'plain' }> = []
  /** Where a drive crosses the pavement. */
  gaps: Array<{ e: SEdge; side: number; s: number; w: number }> = []
  /** The number the street map gives each street. */
  edgeId = new Map<SEdge, number>()
  readonly net: Streets
  constructor(net: Streets) {
    this.net = net
  }

  /** Nobody can get to this rail: it goes, and everything that hangs on it. */
  kill(from: Rail) {
    const todo = [from]
    from.dead = true
    for (let i_todo = 0; i_todo < todo.length; i_todo++) {
      const r = todo[i_todo]!
      const ends = new Set([r.a, r.b, ...r.cuts.map((c) => c.node)])
      for (const q of this.rails) {
        if (!q.dead && (ends.has(q.a) || ends.has(q.b) || q.cuts.some((c) => ends.has(c.node)))) {
          q.dead = true
          todo.push(q)
        }
      }
    }
  }
  /** A node was moved: whatever ends there follows. */
  fix(n: number) {
    const q = this.nodes[n]!
    for (const r of this.rails) {
      if (r.a === n || r.b === n) {
        const pts = [...r.path.pts]
        if (r.a === n) {
          pts[0] = [q.x, q.y, q.z]
        }
        if (r.b === n) {
          pts[pts.length - 1] = [q.x, q.y, q.z]
        }
        r.path = pathOf(pts)
      }
    }
  }
  /** Take back a node nothing was joined to. */
  drop(n: number) {
    if (n === this.nodes.length - 1) {
      this.nodes.pop()
    }
  }

  walkNode(x: number, y: number, z: number) {
    this.nodes.push({ id: this.nodes.length, x, y, z, links: [] })
    return this.nodes.length - 1
  }
  rail(a: number, b: number, pts: Array<Pt>, kind: WalkLink['kind'], width: number, more: Partial<WalkLink> = {}) {
    const [p, q] = [this.nodes[a]!, this.nodes[b]!]
    pts[0] = [p.x, p.y, p.z]
    pts[pts.length - 1] = [q.x, q.y, q.z]
    const r: Rail = {
      id: this.rails.length,
      a,
      b,
      path: pathOf(pts),
      width,
      kind,
      junction: -1,
      lanes: [],
      more,
      cuts: [],
      pins: [],
    }
    this.rails.push(r)
    return r
  }
  /** A new place to turn off, part of the way along. */
  cut(r: Rail, s: number) {
    if (s < 0.05) {
      return r.a
    }
    if (s > r.path.length - 0.05) {
      return r.b
    }
    const had = r.cuts.find((c) => Math.abs(c.s - s) < 0.05)
    if (had) {
      return had.node
    }
    const o = along(r.path, s)
    const node = this.walkNode(o.x, o.y, o.z)
    r.cuts.push({ s, node })
    return node
  }

  // -------------------------------------------------------------- streets

  /** Kerbs first: how far each corner reaches decides where everything else starts. */
  shape() {
    for (const n of this.net.nodes) {
      n.arms.sort((a, b) => a.angle - b.angle)
      const k = n.arms.length
      for (const a of n.arms) {
        a.t = 0
      }
      if (n.kind === 'mouth') {
        continue
      }
      if (n.kind === 'head') {
        n.arms[0]!.t = n.arms[0]!.e.cls === 'lane' ? 0.6 : HEAD + 0.55
        continue
      }
      if (n.kind === 'round') {
        for (const a of n.arms) {
          a.t = CIRCLE.kerb + 0.75
        }
        continue
      }
      n.arms.forEach((a, i) => {
        const b = n.arms[(i + 1) % k]!
        const turn = k === 1 ? TAU : (b.angle - a.angle + TAU) % TAU !== 0 ? (b.angle - a.angle + TAU) % TAU : TAU
        const [u, v] = setback(WIDTH[a.e.cls].half, WIDTH[b.e.cls].half, turn, a.e.cls === 'lane' ? 0.3 : KERB)
        a.t = Math.max(a.t, u)
        b.t = Math.max(b.t, v)
      })
    }
    for (const e of this.net.edges) {
      const [a, b] = this.ends(e)
      const [s0, s1] = [a.t + CROSS + 1.3, e.len - b.t - CROSS - 1.3]
      e.bays = WIDTH[e.cls].bay !== 0 && !e.tunnel && !e.bridge && s1 - s0 > 3.4 ? [s0, s1] : null
    }
  }
  ends(e: SEdge): [Arm, Arm] {
    return [
      must(this.net.nodes[e.a]!.arms.find((q) => q.e === e && q.out)),
      must(this.net.nodes[e.b]!.arms.find((q) => q.e === e && !q.out)),
    ]
  }
  /** From the middle to the kerb: wider where cars park. */
  kerb(e: SEdge, s: number) {
    const { half, bay } = WIDTH[e.cls]
    if (!e.bays) {
      return half
    }
    const t = Math.min(1, Math.max(0, Math.min(s - e.bays[0], e.bays[1] - s) / 0.45))
    return half + bay * t * t * (3 - 2 * t)
  }

  /** Lanes, turns, who yields, lights; then pavements and crossings. */
  drive() {
    const { net } = this
    this.shape()
    net.edges.forEach((e) => {
      const w = WIDTH[e.cls]
      this.roads.push({ id: e.id, name: e.name, kind: e.cls, tunnel: e.tunnel, bridge: !!e.bridge, z: e.zs[0]! })
      if (w.speed === 0) {
        return
      }
      const [a, b] = this.ends(e)
      const [s0, s1] = [a.t !== 0 ? a.t + 0.1 : 0, e.len - (b.t !== 0 ? b.t + 0.1 : 0)]
      const off = laneAt(e)
      const n = Math.max(2, Math.ceil((s1 - s0) / 0.5))
      const go: Array<Pt> = Array.from({ length: n + 1 }, (_, i) => {
        const s = s0 + ((s1 - s0) * i) / n
        return [...beside(e, s, -off), high(e, s)]
      })
      const back: Array<Pt> = Array.from({ length: n + 1 }, (_, i) => {
        const s = s1 - ((s1 - s0) * i) / n
        return [...beside(e, s, off), high(e, s)]
      })
      const lane = (pts: Array<Pt>, end: number) => {
        const path = pathOf(pts)
        const stops = net.nodes[end]!.kind === 'junction' || net.nodes[end]!.kind === 'round'
        this.lanes.push({
          id: this.lanes.length,
          path,
          kind: 'road',
          road: e.id,
          width: laneWide(e),
          speed: e.tunnel ? 3.2 : w.speed,
          next: [],
          prev: [],
          junction: -1,
          stopAt: Math.max(0.2, path.length - (stops ? CROSS + WAIT - 0.1 : 0)),
          conflicts: [],
          crossings: [],
        })
        return this.lanes.length - 1
      }
      this.laneOf.set(e, [lane(go, e.b), lane(back, e.a)])
    })
    for (const n of net.nodes) {
      this.junction(n)
    }
    this.foot()
    for (const j of this.junctions) {
      this.phases(j)
    }
  }
  /** The lane that arrives at a node on this arm, and the one that leaves. */
  arrive = (a: Arm) => must(this.laneOf.get(a.e))[a.out ? 1 : 0]
  leave = (a: Arm) => must(this.laneOf.get(a.e))[a.out ? 0 : 1]

  private link(from: number, to: number) {
    this.lanes[from]!.next.push(to)
    this.lanes[to]!.prev.push(from)
  }
  private turn(
    j: Junction,
    pts: Array<P2>,
    z: number,
    turn: DriveLane['turn'],
    width: number,
    from: number,
    to: number,
  ) {
    // As slow as the tightest bit of it asks for.
    let tight = Infinity
    for (let i = 2; i < pts.length - 2; i++) {
      const [a, b, c] = [pts[i - 2]!, pts[i]!, pts[i + 2]!]
      const [u, v] = [Math.atan2(b[1] - a[1], b[0] - a[0]), Math.atan2(c[1] - b[1], c[0] - b[0])]
      const g = Math.abs(((v - u + 9.42478) % TAU) - Math.PI)
      if (g > 0.01) {
        tight = Math.min(tight, Math.hypot(c[0] - a[0], c[1] - a[1]) / 2 / g)
      }
    }
    const fast = Math.min(...[from, to].filter((q) => q >= 0).map((q) => this.lanes[q]!.speed), 1.8)
    const lane: DriveLane = {
      id: this.lanes.length,
      path: pathOf(pts.map(([x, y]): Pt => [x, y, z + ROAD])),
      kind: 'turn',
      turn,
      road: from >= 0 ? this.lanes[from]!.road : -1,
      width,
      speed: Math.min(fast, Math.sqrt(0.45 * tight)),
      next: [],
      prev: [],
      junction: j.id,
      stopAt: 0,
      conflicts: [],
      crossings: [],
    }
    this.lanes.push(lane)
    j.turns.push(lane.id)
    if (from >= 0) {
      this.link(from, lane.id)
    }
    if (to >= 0) {
      this.link(lane.id, to)
    }
    return lane
  }

  private junction(n: SNode) {
    const arms = n.arms.filter((a) => WIDTH[a.e.cls].speed !== 0)
    if (arms.length === 0) {
      return
    }
    if (n.kind === 'mouth') {
      // The street and its tunnel are one lane after another.
      if (arms.length === 2) {
        this.link(this.arrive(arms[0]!), this.leave(arms[1]!))
        this.link(this.arrive(arms[1]!), this.leave(arms[0]!))
      }
      return
    }
    const major = (a: Arm) => a.e.cls === 'avenue' || a.e.cls === 'collector'
    const busy = arms.filter(major).length
    const j: Junction = { id: this.junctions.length, x: n.x, y: n.y, z: n.z, control: 'open', turns: [], phases: [] }
    this.junctions.push(j)
    this.junctionOf.set(n.id, j.id)
    for (const a of arms) {
      this.lanes[this.arrive(a)]!.junction = j.id
    }
    const end = (l: number, last: boolean) => {
      const p = this.lanes[l]!.path
      const [a, b] = last ? [p.pts[p.pts.length - 2]!, p.pts[p.pts.length - 1]!] : [p.pts[0]!, p.pts[1]!]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1])
      const at = last ? b : a
      return { p: [at[0], at[1]] satisfies P2, d: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] satisfies P2 }
    }
    if (n.kind === 'head') {
      // Round the turning circle.
      const a = arms[0]!
      const [i, o] = [end(this.arrive(a), true), end(this.leave(a), false)]
      const h = Math.atan2(i.d[1], i.d[0])
      const rad = HEAD - 0.42
      const on = (g: number): P2 => [n.x + Math.cos(h + g) * rad, n.y + Math.sin(h + g) * rad]
      const g0 = -2.25
      const loop: Array<P2> = []
      for (let k = 0; k <= 18; k++) {
        loop.push(on(g0 + (-2 * g0 * k) / 18))
      }
      const tan = (g: number): P2 => [-Math.sin(h + g), Math.cos(h + g)]
      this.turn(
        j,
        [...curve(i.p, i.d, loop[0]!, tan(g0)), ...loop.slice(1), ...curve(loop[18]!, tan(-g0), o.p, o.d).slice(1)],
        n.z,
        'back',
        laneWide(a.e),
        this.arrive(a),
        this.leave(a),
      )
      return
    }
    if (n.kind === 'round') {
      j.control = 'roundabout'
      // One lane round, in pieces from arm to arm, so cars follow each other on it.
      const [R, k] = [CIRCLE.lane, arms.length]
      const swing = 0.62
      const on = (g: number): P2 => [n.x + Math.cos(g) * R, n.y + Math.sin(g) * R]
      const tan = (g: number): P2 => [-Math.sin(g), Math.cos(g)]
      const piece = (g0: number, g1: number) => {
        const s = (g1 - g0 + TAU) % TAU !== 0 ? (g1 - g0 + TAU) % TAU : TAU
        const m = Math.max(3, Math.ceil((s * R) / 0.2))
        return Array.from({ length: m + 1 }, (_, i) => on(g0 + (s * i) / m))
      }
      const pass = arms.map((a) => this.turn(j, piece(a.angle - swing, a.angle + swing), n.z, 'straight', 0.8, -1, -1))
      const links = arms.map((a, i) =>
        this.turn(
          j,
          piece(a.angle + swing, arms[(i + 1) % k]!.angle - swing),
          n.z,
          'straight',
          0.8,
          pass[i]!.id,
          pass[(i + 1) % k]!.id,
        ),
      )
      arms.forEach((a, i) => {
        const [q, o] = [end(this.arrive(a), true), end(this.leave(a), false)]
        const enter = this.turn(
          j,
          curve(q.p, q.d, on(a.angle + swing), tan(a.angle + swing), 0.18, 0.95),
          n.z,
          'right',
          0.7,
          this.arrive(a),
          links[i]!.id,
        )
        this.turn(
          j,
          curve(on(a.angle - swing), tan(a.angle - swing), o.p, o.d, 0.18, 0.95),
          n.z,
          'right',
          0.7,
          links[(i + k - 1) % k]!.id,
          this.leave(a),
        )
        // Whoever is on the circle goes first.
        const [e, p] = [enter.path.length, pass[i]!.path.length]
        enter.conflicts.push({ lane: pass[i]!.id, s: e, otherS: p, yields: true })
        pass[i]!.conflicts.push({ lane: enter.id, s: p, otherS: e, yields: false })
      })
      return
    }
    // ---- an ordinary crossing
    const k = arms.length
    j.control = k > 2 && busy === k ? 'signals' : k > 2 && busy !== 0 ? 'give-way' : 'open'
    /** How much right somebody has to go first: the bigger road, then the straight one, then whoever turns least. */
    const through = (a: Arm) => arms.some((b) => b !== a && Math.abs(((b.angle - a.angle + TAU) % TAU) - Math.PI) < 0.6)
    const right = new Map<number, number>()
    for (const a of arms) {
      for (const b of arms) {
        if (a === b && k > 1) {
          continue
        }
        const [i, o] = [end(this.arrive(a), true), end(this.leave(b), false)]
        const turn = ((Math.atan2(o.d[1], o.d[0]) - Math.atan2(i.d[1], i.d[0]) + 9.42478) % TAU) - Math.PI
        const way = turn > 0.55 ? 'left' : turn < -0.55 ? 'right' : 'straight'
        const t = this.turn(
          j,
          curve(i.p, i.d, o.p, o.d),
          n.z,
          way,
          Math.min(laneWide(a.e), laneWide(b.e)),
          this.arrive(a),
          this.leave(b),
        )
        right.set(
          t.id,
          (a.e.cls === 'avenue' ? 40 : a.e.cls === 'collector' ? 30 : 0) +
            (through(a) ? 10 : 0) +
            (way === 'straight' ? 4 : way === 'right' ? 3 : 0) +
            (arms.indexOf(a) % 2 !== 0 ? 0.5 : 0) +
            arms.indexOf(a) * 0.01,
        )
      }
    }
    for (const p of j.turns) {
      for (const q of j.turns) {
        if (q <= p) {
          continue
        }
        const [a, b] = [this.lanes[p]!, this.lanes[q]!]
        // From the same lane: they follow each other, they do not meet.
        if (a.prev[0] === b.prev[0]) {
          continue
        }
        const hit = meet(a.path, b.path)
        if (!hit) {
          continue
        }
        const [rp, rq] = [right.get(p), right.get(q)]
        const yields = rp !== undefined && rq !== undefined && rp < rq
        a.conflicts.push({ lane: q, s: hit[0], otherS: hit[1], yields })
        b.conflicts.push({ lane: p, s: hit[1], otherS: hit[0], yields: !yields })
      }
    }
  }

  /** Pavements down both sides of every street, round every corner, and across every arm. */
  private foot() {
    const { net } = this
    const PZ = PAVED
    /** The two walk nodes on an arm, left and right of it looking out. */
    const pair = new Map<Arm, [number, number]>()
    const lane = (e: SEdge) => e.cls === 'lane'
    const mid = new Map<Arm, number>()
    const off = (e: SEdge) => lineOf(e.cls) - WIDTH[e.cls].pave / 2
    const out = (a: Arm) => (a.t !== 0 ? a.t + CROSS : 0)
    for (const n of net.nodes) {
      if (n.arms.every((a) => lane(a.e))) {
        const c = this.walkNode(n.x, n.y, n.z + PZ)
        for (const a of n.arms) {
          mid.set(a, c)
        }
        continue
      }
      for (const a of n.arms) {
        if (lane(a.e) || a.e.tunnel) {
          continue
        }
        const s = out(a)
        const w = off(a.e)
        const [l, r] = [armAt(a, s, w), armAt(a, s, -w)]
        pair.set(a, [this.walkNode(...l, n.z + PZ), this.walkNode(...r, n.z + PZ)])
      }
      const arms = n.arms.filter((a) => pair.has(a))
      const j = this.junctionOf.get(n.id) ?? -1
      const signals = j >= 0 && this.junctions[j]!.control === 'signals'
      arms.forEach((a, i) => {
        const b = arms[(i + 1) % arms.length]!
        const [p, q] = [must(pair.get(a))[0], must(pair.get(b))[1]]
        // Round the corner to the next street, or round the end of this one.
        if (n.kind !== 'mouth') {
          let pts: Array<P2>
          const [ad, bd] = [armDir(a, out(a)), armDir(b, out(b))]
          const [from, to] = [this.nodes[p]!, this.nodes[q]!]
          if (n.kind === 'head') {
            const rad = HEAD + 0.24
            const g0 = Math.atan2(-ad[1], -ad[0]) - 2.2
            const ring = Array.from({ length: 25 }, (_, k): P2 => [
              n.x + Math.cos(g0 + (4.4 * k) / 24) * rad,
              n.y + Math.sin(g0 + (4.4 * k) / 24) * rad,
            ])
            pts = [
              ...curve([from.x, from.y], [-ad[0], -ad[1]], ring[0]!, [-Math.sin(g0), Math.cos(g0)]),
              ...ring.slice(1),
              ...curve(ring[24]!, [-Math.sin(g0 + 4.4), Math.cos(g0 + 4.4)], [to.x, to.y], ad).slice(1),
            ]
          } else if (n.kind === 'round') {
            const rad = CIRCLE.kerb + 0.3
            const [g0, g1] = [a.angle + 0.72, b.angle - 0.72]
            const s = (g1 - g0 + TAU) % TAU
            const m = Math.max(3, Math.ceil((s * rad) / 0.3))
            const ring = Array.from({ length: m + 1 }, (_, k): P2 => [
              n.x + Math.cos(g0 + (s * k) / m) * rad,
              n.y + Math.sin(g0 + (s * k) / m) * rad,
            ])
            pts = [
              ...curve([from.x, from.y], [-ad[0], -ad[1]], ring[0]!, [-Math.sin(g0), Math.cos(g0)]),
              ...ring.slice(1),
              ...curve(ring[m]!, [-Math.sin(g1), Math.cos(g1)], [to.x, to.y], bd).slice(1),
            ]
          } else {
            pts = curve([from.x, from.y], [-ad[0], -ad[1]], [to.x, to.y], bd, 0.25)
          }
          this.rail(
            p,
            q,
            pts.map(([x, y]): Pt => [x, y, n.z + PZ]),
            'pavement',
            WIDTH[a.e.cls].pave,
          )
        }
        if (n.kind === 'head') {
          return
        }
        // Straight across.
        const [l, r] = must(pair.get(a))
        const [u, v] = [this.nodes[l]!, this.nodes[r]!]
        const c = this.rail(
          l,
          r,
          [
            [u.x, u.y, u.z],
            [n.kind === 'mouth' ? n.x : (u.x + v.x) / 2, n.kind === 'mouth' ? n.y : (u.y + v.y) / 2, n.z + ROAD],
            [v.x, v.y, v.z],
          ],
          'crossing',
          CROSSING,
          { marked: signals },
        )
        c.junction = signals ? j : -1
        const s = a.out ? out(a) : a.e.len - out(a)
        this.crossings.push({ e: a.e, s, node: n.id, rail: c, kind: signals ? 'signals' : 'plain' })
        const [go, back] = must(this.laneOf.get(a.e))
        c.lanes = [go, back]
        for (const id of c.lanes) {
          const hit = nearest(
            this.lanes[id]!.path,
            n.kind === 'mouth' ? n.x : (u.x + v.x) / 2,
            n.kind === 'mouth' ? n.y : (u.y + v.y) / 2,
          )
          this.lanes[id]!.crossings.push({
            walk: c.id,
            from: Math.max(0, hit.s - CROSSING / 2),
            to: Math.min(this.lanes[id]!.path.length, hit.s + CROSSING / 2),
          })
        }
      })
    }
    for (const e of net.edges) {
      if (e.tunnel) {
        continue
      }
      const [a, b] = this.ends(e)
      if (lane(e)) {
        const pts = e.path.map(([x, y], i): Pt => [x, y, e.zs[i]! + PZ])
        const r = this.rail(must(mid.get(a)), must(mid.get(b)), pts, 'path', WIDTH[e.cls].half * 1.7)
        this.paveOf.set(e, [r, r])
        continue
      }
      const w = off(e)
      const [s0, s1] = [out(a), e.len - out(b)]
      const n = Math.max(2, Math.ceil((s1 - s0) / 0.5))
      const side = (k: number): Array<Pt> =>
        Array.from({ length: n + 1 }, (_, i) => {
          const s = s0 + ((s1 - s0) * i) / n
          return [...beside(e, s, w * k), high(e, s) - ROAD + PZ]
        })
      const [al, ar] = must(pair.get(a))
      const [bl, br] = must(pair.get(b))
      const name = { street: e.name }
      this.paveOf.set(e, [
        this.rail(al, br, side(1), 'pavement', WIDTH[e.cls].pave, name),
        this.rail(ar, bl, side(-1), 'pavement', WIDTH[e.cls].pave, name),
      ])
    }
    // A footway through every tunnel: long, dry, and the only way if you missed the bus.
    for (const e of net.edges) {
      if (e.tunnel) {
        const ends = [e.a, e.b].map((n) => must(net.nodes[n]!.arms.find((q) => pair.has(q))))
        if (!ends[0] || !ends[1]) {
          continue
        }
        const [p, q] = [must(pair.get(ends[0]))[1], must(pair.get(ends[1]))[0]]
        const n = Math.ceil(e.len / 0.8)
        this.rail(
          p,
          q,
          Array.from({ length: n + 1 }, (_, i) => {
            const s = (e.len * i) / n
            return [...beside(e, s, -off(e) * Math.min(1, 1)), high(e, s) - ROAD + PZ]
          }),
          'path',
          0.4,
          { tunnel: true },
        )
      }
    }
  }

  /** Green for everything that does not meet: first the ones that go straight, then whoever is left. */
  private phases(j: Junction) {
    if (j.control !== 'signals') {
      return
    }
    const walks = this.crossings.filter((c) => c.kind === 'signals' && c.rail.junction === j.id).map((c) => c.rail)
    const over = (t: DriveLane, w: Rail) => [...t.prev, ...t.next].some((l) => w.lanes.includes(l))
    const turns = j.turns.map((t) => this.lanes[t]!)
    const clash = (a: DriveLane, b: DriveLane) => a.conflicts.some((c) => c.lane === b.id)
    const order = [...turns].sort((a, b) => rankOf(a) - rankOf(b))
    const waiting = new Set<DriveLane | Rail>([...order, ...walks])
    while (waiting.size !== 0) {
      const go: Array<DriveLane> = []
      const cross: Array<Rail> = []
      const fits = (q: DriveLane | Rail) =>
        'next' in q ? go.every((t) => !clash(t, q)) && cross.every((w) => !over(q, w)) : go.every((t) => !over(t, q))
      const add = (q: DriveLane | Rail) => {
        if (!fits(q)) {
          return
        }
        if ('next' in q) {
          go.push(q)
        } else {
          cross.push(q)
        }
        waiting.delete(q)
      }
      for (const q of Array.from(waiting)) {
        add(q)
      }
      for (const q of [...order, ...walks]) {
        if (!('next' in q ? go.includes(q) : cross.includes(q))) {
          add(q)
        }
      }
      j.phases.push({
        turns: go.map((t) => t.id),
        walks: cross.map((w) => w.id),
        seconds: go.some((t) => t.turn === 'straight') ? 14 : 8,
      })
    }
  }

  level = (j: number) => this.junctions[j]!.control

  /** Everything numbered, every cut made, every door on its link. */
  finish(): StreetMap {
    const walks: Array<WalkLink> = []
    const first = new Map<number, Array<number>>()
    for (const r of this.rails) {
      if (r.dead) {
        continue
      }
      const cuts = [{ s: 0, node: r.a }, ...r.cuts.sort((a, b) => a.s - b.s), { s: r.path.length, node: r.b }]
      const ids: Array<number> = []
      for (let i = 1; i < cuts.length; i++) {
        const [c, d] = [cuts[i - 1]!, cuts[i]!]
        const [p, q] = [this.nodes[c.node]!, this.nodes[d.node]!]
        const pts: Array<Pt> = [
          [p.x, p.y, p.z],
          ...r.path.pts.filter((_, k) => r.path.at[k]! > c.s + 0.03 && r.path.at[k]! < d.s - 0.03),
          [q.x, q.y, q.z],
        ]
        const id = walks.length
        walks.push({
          id,
          a: c.node,
          b: d.node,
          path: pathOf(pts),
          width: r.width,
          kind: r.kind,
          junction: r.junction,
          lanes: r.lanes,
          ...r.more,
        })
        p.links.push(id)
        q.links.push(id)
        ids.push(id)
        for (const pin of r.pins) {
          if (pin.s >= c.s && (pin.s < d.s || i === cuts.length - 1)) {
            pin.set(id, Math.min(walks[id]!.path.length, pin.s - c.s))
          }
        }
      }
      first.set(r.id, ids)
    }
    // Crossings are never cut, so their one link has their number.
    for (const l of this.lanes) {
      for (const c of l.crossings) {
        c.walk = must(first.get(c.walk))[0]!
      }
    }
    for (const j of this.junctions) {
      for (const p of j.phases) {
        p.walks = p.walks.map((w) => must(first.get(w))[0]!)
      }
    }
    // Nodes nobody uses are left out, and the rest counted again.
    const used = this.nodes.filter((n) => n.links.length !== 0)
    const id = new Map(used.map((n, i) => [n.id, i]))
    for (const w of walks) {
      ;[w.a, w.b] = [must(id.get(w.a)), must(id.get(w.b))]
    }
    used.forEach((n, i) => {
      n.id = i
    })
    return {
      metre: METRE,
      lanes: this.lanes,
      junctions: this.junctions,
      walkNodes: used,
      walks,
      buildings: this.buildings,
      parking: this.parking,
      stops: this.stops,
      roads: this.roads,
      rails: this.trains.map((t) => ({ path: pathOf(t.loop), loop: true, stops: t.stops })),
    }
  }
}
const rankOf = (t: DriveLane) => (t.turn === 'straight' ? 0 : t.turn === 'left' ? 1 : 2)

/** Where two turns first come within a car's width of each other: how far along each. */
const meet = (a: Path, b: Path): [number, number] | null => {
  const near = 0.4
  const pick = (p: Path, q: Path) => {
    for (let s = 0; s <= p.length + 0.05; s += 0.1) {
      const o = along(p, Math.min(s, p.length))
      if (nearest(q, o.x, o.y).d < near) {
        return Math.min(s, p.length)
      }
    }
    return -1
  }
  const s = pick(a, b)
  if (s < 0) {
    return null
  }
  const r = pick(b, a)
  return r < 0 ? null : [s, r]
}
