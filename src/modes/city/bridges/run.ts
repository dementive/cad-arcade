/* Everything about bridges that moves while the town runs: the ones that open, the boats they open for, those that sway, and a needle. */
import { must } from '../../../core/must'
import { Group, type InstancedMesh, Matrix4, Vector3 } from 'three'
import { lamp, type Materials, PLANKS } from '../render/kit'
import type { Cars } from '../sim/cars'
import type { Feet } from '../sim/feet'
import type { Gate, Net } from '../sim/net'
import { type Point, point } from '../sim/geom'
import { moved } from './make'
import { flat, meshOf, Model, type V2, type V3 } from './model'
import { BRIGHT, PAINT } from './shapes'
import type { Bridge } from './span'

interface Folk {
  net: Net
  cars: Cars
  feet: Feet
}
const smooth = (t: number) => {
  const v = Math.min(1, Math.max(0, t))
  return v * v * (3 - 2 * v)
}

/** A boat with a mast that is too tall. That is the whole point of it. */
const sloop = (hull: string, sail: string) => {
  const m = new Model()
  const side = (t: number) => 0.2 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)) ** 0.7
  const n = 12
  const at = (i: number) => -0.62 + (1.3 * i) / n
  const ring = (i: number): Array<V3> => {
    const [x, w] = [at(i), Math.max(0.012, side(1 - i / n))]
    const up = 0.16 + 0.07 * (i / n) ** 2
    return [
      [x, -w, up],
      [x, -w * 0.62, -0.08],
      [x, w * 0.62, -0.08],
      [x, w, up],
    ]
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring(i), ring(i + 1)]
    m.quad(a[1]!, b[1]!, b[0]!, a[0]!, hull, PAINT).quad(b[2]!, a[2]!, a[3]!, b[3]!, hull, PAINT)
    const [p, q] = [
      a.map(([x, y, z]): V3 => [x, y * 0.94, z - 0.02]),
      b.map(([x, y, z]): V3 => [x, y * 0.94, z - 0.02]),
    ]
    m.quad(p[0]!, q[0]!, q[3]!, p[3]!, '#b08d5e', PLANKS)
  }
  const s = ring(0)
  m.quad(s[3]!, s[2]!, s[1]!, s[0]!, hull, PAINT)
  m.box(-0.2, 0.22, -0.1, 0.1, 0.14, 0.26, '#f2ede0', PAINT).box(
    -0.16,
    0.18,
    -0.103,
    0.103,
    0.19,
    0.23,
    '#ffe0a6',
    lamp(3, 0.1),
  )
  m.cone([0.12, 0, 0.1], [0.1, 0, 2.05], 0.022, 0.012, '#d9d5cb', BRIGHT, 6).rod(
    [0.1, 0, 0.42],
    [-0.58, 0, 0.4],
    0.014,
    '#d9d5cb',
    BRIGHT,
    5,
  )
  const leaf = (o: Array<V2>, c: string) => m.slab(o, -0.006, 0.006, c)
  leaf(
    [
      [0.085, 0.45],
      [0.085, 1.95],
      [-0.2, 1.1],
      [-0.55, 0.44],
    ],
    sail,
  )
  leaf(
    [
      [0.15, 1.75],
      [0.62, 0.3],
      [0.17, 0.36],
    ],
    '#f4efe2',
  )
  m.bulb(0.1, 0, 2.09, 0.03, '#ffd48a', 8, 0.2).sweep(
    [
      [0.1, 0, 2],
      [-0.06, 0, 1.99],
    ],
    flat(0.005, 0.08),
    '#d8402c',
  )
  // Whoever steers, and somebody who only came along.
  for (const [x, c] of [
    [-0.46, '#2f5f7a'],
    [-0.3, '#d99a34'],
  ] as const) {
    m.cone([x, 0.05, 0.12], [x, 0.05, 0.31], 0.045, 0.035, c, undefined, 7).ball(
      x,
      0.05,
      0.345,
      0.036,
      '#d9a27c',
      undefined,
      6,
    )
  }
  return m
}
const SAILS: Array<[string, string]> = [
  ['#2f5f7a', '#c8503c'],
  ['#f1ece0', '#e9e2cf'],
  ['#7a3b30', '#e0b04a'],
  ['#3f6b52', '#f1ece0'],
]

interface Leaf {
  mesh: InstancedMesh
  bridge: Bridge
  i: number
}
/** A bridge that opens: what it is doing, and for whom. */
interface Opening {
  b: Bridge
  gate: Gate
  leaves: Array<Leaf>
  bars: Array<Leaf>
  state: 'shut' | 'clearing' | 'up' | 'open' | 'down'
  t: number
  next: number
  boat: InstancedMesh
  from: number
  to: number
  at: number
  side: number
  lane: number
  water: number
  inverse: Matrix4
  how: number
}

/** Everything about bridges that moves: the ones that open and the boats they open for, those that sway, and a needle. */
export class Spans {
  group = new Group()
  /** Water that has to stay free for the tall ones. */
  lanes: Array<{ x: number; y: number; z: number }> = []
  openings: Array<Opening> = []
  private readonly swaying: Array<Leaf> = []
  private readonly needles: Array<Leaf & { v: number; to: number; t: number; inverse: Matrix4 }> = []
  private readonly folk: Array<Folk> = []
  /** A sound or a word when one begins to open. */
  onOpen: (b: Bridge) => void = () => {}
  readonly eye: Vector3
  constructor(bridges: Array<Bridge>, moving: Array<Array<InstancedMesh>>, materials: Materials, eye: Vector3) {
    this.eye = eye
    bridges.forEach((b, k) => {
      const leaves = b.moving.map((_, i): Leaf => ({ mesh: moving[k]![i]!, bridge: b, i }))
      const how = (l: Leaf) => b.moving[l.i]!.moves[0]!.how
      this.swaying.push(...leaves.filter((l) => how(l) === 'sway'))
      const inverse = b.place.clone().invert()
      this.needles.push(
        ...leaves.filter((l) => how(l) === 'needle').map((l) => ({ ...l, v: 0.1, to: 0.1, t: 0, inverse })),
      )
      if (!b.gap || !b.sail) {
        return
      }
      const [hull, sail] = SAILS[this.openings.length % SAILS.length]!
      const at = new Matrix4()
      const boat = meshOf(sloop(hull, sail), materials, [at], [b.a[0], b.a[1], b.a[2] - 1], 'boat')
      boat.castShadow = true
      this.group.add(boat)
      const { from, to, lane, water } = b.sail
      const o: Opening = {
        b,
        gate: { shut: false },
        leaves: leaves.filter((l) => ['tip', 'turn', 'slide'].includes(how(l))),
        bars: leaves.filter((l) => how(l) === 'gate'),
        state: 'shut',
        t: 0,
        next: 14 + ((b.id * 17) % 40),
        boat,
        from,
        to,
        at: from,
        side: 1,
        lane,
        water,
        inverse,
        how: 0,
      }
      this.openings.push(o)
      const v = new Vector3()
      for (let y = from; y <= to; y += 0.7) {
        v.set(lane, y, water).applyMatrix4(b.place)
        this.lanes.push({ x: v.x, y: v.y, z: v.z })
      }
      this.moor(o, 0)
    })
  }
  /** Tells whoever drives and walks here where to wait. */
  meet(folk: Folk) {
    this.folk.push(folk)
    const p: Point = point()
    const v = new Vector3()
    for (const o of this.openings) {
      const [a, b] = must(o.b.gap, 'gap')
      const inside = (s: number, t: { at: (s: number, o: Point) => unknown }) => {
        t.at(s, p)
        v.set(p.x, p.y, p.z).applyMatrix4(o.inverse)
        return v.x > a && v.x < b && Math.abs(v.y) < o.b.half + 0.2 && Math.abs(v.z) < 1.5
      }
      for (const l of [...folk.net.lanes, ...folk.net.walks]) {
        let [from, to] = [Infinity, -Infinity]
        for (let s = 0; s <= l.t.length; s += 0.12) {
          if (inside(s, l.t)) {
            from = Math.min(from, s)
            to = Math.max(to, s)
          }
        }
        if (to > from) {
          ;(l.gates ??= []).push({ from, to, gate: o.gate })
        }
      }
    }
  }
  /** Is anybody on it, or under the bars? */
  private busy(o: Opening) {
    const [a, b] = must(o.b.gap, 'gap')
    const v = new Vector3()
    const on = (q: { x: number; y: number; z: number }, pad: number) => {
      v.set(q.x, q.y, q.z).applyMatrix4(o.inverse)
      return v.x > a - pad && v.x < b + pad && Math.abs(v.y) < o.b.half + 0.2 && Math.abs(v.z) < 1.5
    }
    return this.folk.some(
      (f) =>
        f.cars.list.some((c) => c.state !== 'parked' && on(c, c.len * 0.3 - 0.3)) ||
        f.feet.list.some((w) => on(w, -0.12)),
    )
  }
  private moor(o: Opening, time: number) {
    const v = v_.set(o.lane, o.at, o.water + 0.012 * Math.sin(time * 1.4 + o.b.id))
    o.boat.setMatrixAt(
      0,
      m_
        .copy(o.b.place)
        .multiply(n_.makeTranslation(v.x, v.y, v.z))
        .multiply(n_.makeRotationZ(o.how + (o.side > 0 ? Math.PI / 2 : -Math.PI / 2)))
        .multiply(n_.makeRotationX(0.03 * Math.sin(time * 0.9 + o.b.id))),
    )
    o.boat.instanceMatrix.needsUpdate = true
    must(o.boat.boundingSphere, 'boundingSphere')
      .center.set(o.lane, o.at, o.water + 0.8)
      .applyMatrix4(o.b.place)
  }
  private set(l: Leaf, t: number) {
    const { moves } = l.bridge.moving[l.i]!
    moves.forEach((q, i) => l.mesh.setMatrixAt(i, moved(l.bridge.place, q, t, m_)))
    l.mesh.instanceMatrix.needsUpdate = true
  }
  /** Opens now, or as soon as everybody is off it. */
  ring(o: Opening) {
    if (o.state === 'shut') {
      o.next = 0
    }
  }

  update(dt: number, time: number) {
    if (dt === 0) {
      return
    }
    for (const l of this.swaying) {
      const { a, b, long } = l.bridge
      if (Math.hypot((a[0] + b[0]) / 2 - this.eye.x, (a[1] + b[1]) / 2 - this.eye.y, a[2] - this.eye.z) > 70 + long) {
        continue
      }
      this.set(l, Math.sin(time * 1.25 + l.bridge.id) * 0.7 + Math.sin(time * 2.1 + 1) * 0.3)
    }
    for (const n of this.needles) {
      n.t -= dt
      if (n.t < 0) {
        // It shows what the bridge is carrying: a person is one line, a car is five.
        n.t = 0.5
        const v = v_
        const on = (q: { x: number; y: number; z: number }) => {
          v.set(q.x, q.y, q.z).applyMatrix4(n.inverse)
          return v.x > 0 && v.x < n.bridge.long && Math.abs(v.y) < n.bridge.half && Math.abs(v.z) < 1.5
        }
        n.to =
          0.06 +
          this.folk.reduce(
            (s, f) =>
              s +
              f.cars.list.reduce((q, c) => q + (on(c) ? 0.6 * c.len : 0), 0) +
              f.feet.list.reduce((q, w) => q + (on(w) ? 0.12 : 0), 0),
            0,
          )
      }
      const was = n.v
      n.v += (n.to + 0.015 * Math.sin(time * 9) - n.v) * Math.min(1, dt * 3)
      if (Math.abs(n.v - was) > 1e-4) {
        this.set(n, n.v)
      }
    }
    for (const o of this.openings) {
      this.open(o, dt, time)
    }
  }
  private open(o: Opening, dt: number, time: number) {
    o.t += dt
    const go = (state: Opening['state']) => {
      o.state = state
      o.t = 0
    }
    if (o.state === 'shut') {
      o.next -= dt
      if (o.next < 0) {
        o.gate.shut = true
        go('clearing')
        this.onOpen(o.b)
      }
    } else if (o.state === 'clearing') {
      // The bars come down when the last one is through. If somebody dawdles, the boat waits.
      const clear = o.t > 1.2 && !this.busy(o)
      if (!clear && o.t > 1.2) {
        if (o.t > 40) {
          o.gate.shut = false
          o.next = 20
          go('shut')
        }
      } else if (o.t > 1.2) {
        go('up')
      }
    } else if (o.state === 'up') {
      const t = Math.min(1, o.t / 1.6)
      for (const l of o.bars) {
        this.set(l, smooth(t))
      }
      if (o.t > 1.6) {
        for (const l of o.leaves) {
          this.set(l, smooth((o.t - 1.6) / 5))
        }
      }
      if (o.t > 6.8) {
        go('open')
      }
    } else if (o.state === 'open') {
      const goal = o.side > 0 ? o.to : o.from
      const left = Math.abs(goal - o.at)
      const v = Math.min(0.95, 0.15 + o.t * 0.4, 0.12 + left * 0.8)
      o.at += Math.sign(goal - o.at) * Math.min(left, v * dt)
      const past = o.at * o.side > o.b.half + 0.75
      if (past && left < 0.05) {
        go('down')
      } else if (past && o.t > 60) {
        go('down')
      }
    } else {
      for (const l of o.leaves) {
        this.set(l, 1 - smooth(o.t / 5))
      }
      if (o.t > 5) {
        for (const l of o.bars) {
          this.set(l, 1 - smooth((o.t - 5) / 1.4))
        }
      }
      // She turns round where she lies, for the way back.
      o.how = Math.PI * smooth((o.t - 1) / 5)
      if (o.t > 6.5) {
        o.gate.shut = false
        o.side = -o.side
        o.how = 0
        o.next = 34 + ((time * 7 + o.b.id * 13) % 30)
        go('shut')
      }
    }
    this.moor(o, time)
  }
}
const [m_, n_, v_] = [new Matrix4(), new Matrix4(), new Vector3()]
