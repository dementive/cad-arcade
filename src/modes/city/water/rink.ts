import { must, or } from '../../../core/must'
import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three'
import { can, orb, pipe } from '../biomes/kits/rolling'
import type { P2, Rng } from '../streets/grid'
import { paint, type Uniforms } from '../render/kit'
import { box, merge, slab } from '../render/models'
import type { Card } from '../ui/words'
import type { Followed } from '../world/world'
import { BEARS, type Icy } from './frost'

/* Who comes out once the ice bears: skaters, somebody with a rod and a hole, and the machine that makes it smooth again. */

const TAU = Math.PI * 2
const Z = new Vector3(0, 0, 1)
const m_ = new Matrix4()
const q_ = new Quaternion()
const p_ = new Vector3()
const s_ = new Vector3()
const WHITE = '#ffffff'
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** The hole is at the front, one step away. */
const fisherGeometry = () => {
  const can = (x: number, y: number, z: number, r: number, h: number, color: string, n = 9) =>
    paint(new CylinderGeometry(r, r * 0.9, h, n).rotateX(Math.PI / 2).translate(x, y, z + h / 2), color)
  const rod = new CylinderGeometry(0.003, 0.006, 0.34, 4)
    .rotateZ(-1.05)
    .rotateX(Math.PI / 2)
    .translate(0.21, 0, 0.205)
  return merge([
    can(-0.01, 0, 0, 0.05, 0.085, '#8a6238', 8),
    paint(rod, '#5a4028'),
    box(0.356, 0, 0.0, 0.002, 0.002, 0.289, '#e9e9e4'),
    can(0.4, 0, -0.001, 0.105, 0.006, '#e8f2f5', 14),
    can(0.4, 0, 0, 0.08, 0.007, '#0a2630', 14),
    paint(new IcosahedronGeometry(0.014, 0).translate(0.356, 0, 0.012), '#e2402e'),
    can(0.1, 0.2, 0, 0.05, 0.09, '#5b86b0'),
    ...[0, 1, 2].map((i) =>
      paint(
        new IcosahedronGeometry(0.03, 0)
          .scale(1.8, 0.5, 0.4)
          .rotateZ(0.5 + i * 0.5)
          .translate(0.2 + i * 0.05, 0.22 - i * 0.06, 0.012),
        i % 2 !== 0 ? '#9fb4bc' : '#c9d4d8',
      ),
    ),
    // What the hole was made with.
    paint(
      new CylinderGeometry(0.012, 0.012, 0.3, 6).rotateX(Math.PI / 2 - 0.12).translate(0.22, -0.2, 0.15),
      '#c9803a',
    ),
    can(0.22, -0.18, 0, 0.035, 0.12, '#9aa4ac', 6),
    box(0.22, -0.218, 0.29, 0.12, 0.014, 0.014, '#33383e'),
  ])
}
const DARK = '#33383e'
const STEEL = '#9aa4ac'
/** Where its driver sits: high up at the back, so as to see over the box. */
const SEAT = { x: -0.135, z: 0.232 }
/** A slab with its edges taken off. Even this one. */
const eased = (x: number, y: number, z: number, l: number, w: number, h: number, c: string, e = 0.012) => [
  slab(x, y, z, l - e * 2, w - e * 2, l, w, e, c),
  box(x, y, z + e, l, w, h - e * 2, c),
  slab(x, y, z + h - e, l, w, l - e * 2, w - e * 2, e, c),
]
const smootherGeometry = () =>
  merge([
    // The frame, and a skirt with a stripe.
    ...eased(0, 0, 0.055, 0.6, 0.31, 0.1, WHITE),
    box(0, 0, 0.098, 0.604, 0.314, 0.022, '#d8432e'),
    box(0, 0, 0.04, 0.5, 0.2, 0.03, DARK),
    // The box for the snow, its front leaning, its lid with a rim and two hinges.
    slab(0.125, 0, 0.155, 0.34, 0.3, 0.3, 0.286, 0.125, WHITE, 0, -0.01),
    ...eased(0.115, 0, 0.28, 0.312, 0.296, 0.022, '#f4f6f7', 0.007),
    ...[-1, 1].flatMap((s) => [
      box(0.115, s * 0.1, 0.302, 0.29, 0.012, 0.007, STEEL),
      can(-0.045, s * 0.1, 0.3, 0.009, 0.036, 'y', DARK, 8),
    ]),
    ...[-1, 1].flatMap((s) => [
      box(0.12, s * 0.148, 0.19, 0.2, 0.006, 0.05, '#2f6fb0'),
      box(0.12, s * 0.1495, 0.208, 0.15, 0.006, 0.014, WHITE),
    ]),
    // Lamps in rings, a grille between them.
    ...[-1, 1].flatMap((s) => [
      can(0.3, s * 0.105, 0.125, 0.027, 0.012, 'x', STEEL, 14),
      can(0.304, s * 0.105, 0.125, 0.02, 0.012, 'x', '#fff3c0', 14, 1.4),
    ]),
    ...[0, 1, 2].map((i) => box(0.301, 0, 0.108 + i * 0.014, 0.008, 0.1, 0.006, DARK)),
    // The seat, the wheel in front of it, a lever to each thing it does.
    ...eased(SEAT.x - 0.005, 0, 0.155, 0.13, 0.13, 0.075, DARK),
    slab(SEAT.x - 0.078, 0, 0.2, 0.026, 0.13, 0.018, 0.11, 0.14, DARK, 0, -0.018),
    pipe(-0.05, 0, 0.16, -0.035, 0, 0.3, DARK, 0.007),
    paint(new TorusGeometry(0.034, 0.006, 6, 18).rotateY(-0.5).translate(-0.04, 0, 0.305), '#17181b'),
    ...[0, 1, 2].flatMap((i) => [
      pipe(-0.09 + i * 0.022, -0.105, 0.15, -0.096 + i * 0.022, -0.107, 0.235, STEEL, 0.004),
      orb(-0.096 + i * 0.022, -0.107, 0.239, 0.017, 0.017, 0.017, ['#d8432e', '#e8b02c', '#2f6fb0'][i]!),
    ]),
    // Its rail at the back, and the tank with hot water.
    ...[-1, 1].map((s) => pipe(-0.235, s * 0.12, 0.155, -0.235, s * 0.12, 0.27, STEEL, 0.006)),
    pipe(-0.235, -0.12, 0.27, -0.235, 0.12, 0.27, STEEL, 0.006),
    can(-0.262, 0, 0.182, 0.03, 0.22, 'y', STEEL, 14),
    // What does the work: a sled with a blade, two arms that carry it, the brush, the towel behind.
    ...eased(-0.385, 0, 0.012, 0.11, 0.38, 0.05, STEEL, 0.008),
    ...[-1, 1].flatMap((s) => [
      pipe(-0.29, s * 0.11, 0.1, -0.385, s * 0.13, 0.062, DARK, 0.01),
      ...eased(-0.385, s * 0.192, 0.004, 0.12, 0.01, 0.062, '#d8432e', 0.003),
    ]),
    slab(-0.452, 0, 0, 0.03, 0.36, 0.022, 0.36, 0.03, '#5b86b0'),
    can(-0.345, 0, 0.075, 0.017, 0.3, 'y', '#e8b02c', 10),
    // The brush for along the boards.
    can(0.17, -0.185, 0.004, 0.045, 0.03, 'z', '#e8b02c', 14),
    can(0.17, -0.185, 0.034, 0.018, 0.02, 'z', DARK, 10),
    pipe(0.17, -0.185, 0.05, 0.1, -0.15, 0.075, DARK, 0.007),
    // Studs in its tires, or it would skate as well.
    ...[-0.19, 0.19].flatMap((x) =>
      [-1, 1].flatMap((s) => [
        can(x, s * 0.15, 0.06, 0.06, 0.048, 'y', '#17181b', 20),
        can(x, s * 0.176, 0.06, 0.034, 0.006, 'y', '#c9d0d4', 14),
        can(x, s * 0.18, 0.06, 0.012, 0.006, 'y', DARK, 8),
        ...Array.from({ length: 12 }, (_, i) =>
          box(0, 0, 0, 0.006, 0.012, 0.006, '#c9d0d4').translate(
            x + Math.cos((i / 12) * TAU) * 0.06,
            s * (i % 2 !== 0 ? 0.14 : 0.16),
            0.06 + Math.sin((i / 12) * TAU) * 0.06 - 0.003,
          ),
        ),
      ]),
    ),
  ])

const SKATES = [
  'G2, G3, G2, G3. Never once touched the wall.',
  'Climb skating only. Better finish.',
  'Runs dry. The coolant is what you stand on.',
  'Edges sharpened this morning. By lunch: touched off again.',
  'Holds a radius all day. Cannot hold a conversation.',
  'Practicing a figure 8. So far it is a slot.',
  'Nice arc. No tool marks, one elbow mark.',
  'Feed rate: brisk. Stopping distance: the other bank.',
]
const FELL = [
  'Lost position. Homing all axes.',
  'Unplanned contact with the workpiece.',
  'Crash. No damage to the spindle.',
]
const FISHES = [
  'Drilled, not milled. Pecked it, half an inch at a time.',
  'One hole, through all. The fish asked for a chamfer.',
  'Caught nothing since the first op. The hole is the product.',
  'True position of the hole: wherever it was warm.',
  'Brought a tap as well. You never know.',
]
const SMOOTHS = [
  'Face mill with a seat. 60% stepover, mirror finish.',
  'Takes off ten thou, puts back eleven.',
  'Everybody gets off when it comes on. Best part of the day.',
  'Surface finish: you can see the inspector in it.',
]

export interface Ice {
  z: number
  most: number
  area: number
  x: number
  y: number
  room: (x: number, y: number) => number
  spot: (least: number, up?: number) => P2 | null
  icy?: Icy | undefined
  boats: ReadonlyArray<{ x: number; y: number }>
}
export interface Skater {
  on: Ice
  hue: string
  id: number
  x: number
  y: number
  a: number
  v: number
  w: number
  size: number
  tall: number
  phase: number
  seed: number
  pace: number
  way: number
  ring: number
  act: 'skate' | 'spin' | 'down' | 'off'
  t: number
}
export interface Fixture {
  on: Ice
  x: number
  y: number
  a: number
  size: number
  r: number
  seed: number
}

const JACKETS = ['#c8342e', '#2f6fb0', '#e8a02c', '#3f8f5a', '#8a4fa0', '#e86a8a', '#1f8f8a', '#f0ece2', '#33415c']
const MOST = 72

export class Rink {
  group = new Group()
  readonly skaters: Array<Skater> = []
  readonly fishers: Array<Fixture> = []
  readonly smoothers: Array<Fixture> = []
  /** Where on it one sits. */
  readonly seat = SEAT
  private readonly rods?: InstancedMesh
  private readonly machines?: InstancedMesh
  private readonly ready: Array<Ice>
  private readonly next = new Map<Ice, number>()
  private clock = 0
  private readonly u: Uniforms
  private readonly rng: Rng
  constructor(ices: Array<Ice>, material: Material, u: Uniforms, rng: Rng) {
    this.u = u
    this.rng = rng
    // The biggest first: there are only so many skates.
    this.ready = ices.filter((q) => q.icy?.freezes && q.most > 0.9).sort((a, b) => b.most - a.most)
    const make = (g: BufferGeometry, m: Material, n: number, name: string) => {
      const mesh = new InstancedMesh(g, m, n)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = mesh.visible = false
      mesh.name = name
      for (let i = 0; i < n; i++) {
        mesh.setColorAt(i, new Color(JACKETS[i % JACKETS.length]))
      }
      this.group.add(mesh)
      return mesh
    }
    for (const on of this.ready) {
      const clear = (p: P2, r: number) =>
        [...this.fishers, ...this.smoothers].every((q) => Math.hypot(q.x - p[0], q.y - p[1]) > r + q.r)
      if (this.fishers.length < 8) {
        const p = on.spot(0.62, 1.1)
        // Facing open ice: the hole is out there.
        const out = (a: number) => (p ? on.room(p[0] + Math.cos(a) * 0.45, p[1] + Math.sin(a) * 0.45) : 0)
        const a = Array.from({ length: 8 }, (_, i) => (i / 8) * TAU + rng.range(-0.3, 0.3)).filter((q) => out(q) > 0.45)
        if (p && a.length !== 0 && clear(p, 0.4)) {
          this.fishers.push({ on, x: p[0], y: p[1], a: rng.pick(a), size: 0, r: 0.42, seed: rng.next() })
        }
      }
      if (this.smoothers.length < 3 && on.most > 2.4) {
        const p = on.spot(1.2)
        if (p) {
          this.smoothers.push({ on, x: p[0], y: p[1], a: rng.range(0, TAU), size: 0, r: 0.45, seed: rng.next() })
        }
      }
    }
    if (this.fishers.length !== 0) {
      this.rods = make(fisherGeometry(), material, this.fishers.length, 'ice-fishers')
    }
    if (this.smoothers.length !== 0) {
      this.machines = make(smootherGeometry(), material, this.smoothers.length, 'ice-smoothers')
      this.smoothers.forEach((_, i) => must(this.machines, 'machines').setColorAt(i, new Color('#f4f2ea')))
    }
  }
  private bears(o: Ice) {
    return !!o.icy && o.icy.ice > BEARS && o.icy.broken < 0.2
  }
  update(dt: number, night: number) {
    if (this.ready.length === 0 || dt === 0) {
      return
    }
    const { rng } = this
    const first = this.clock === 0
    this.clock += dt
    const wild = this.u.uGale.value.z > 0.8
    let left = MOST
    for (const on of this.ready) {
      const n =
        !this.bears(on) || wild
          ? 0
          : Math.min(left, 18, Math.round((1.5 + Math.min(on.area, 170) / 9) * (night > 0.6 ? 0.55 : 1)))
      left -= n
      const here = this.skaters.filter((q) => q.on === on)
      const wait = (this.next.get(on) ?? 0) - dt
      this.next.set(on, wait)
      if (here.length < n && (first || wait < 0) && this.skaters.length < MOST) {
        for (let i = here.length; i < (first ? n : here.length + 1); i++) {
          this.come(on, first)
        }
        this.next.set(on, rng.range(0.5, 2.6))
      }
      // The last to come is the first to go.
      if (here.length > n) {
        for (const q of here.slice(n)) {
          if (q.act !== 'off') {
            q.act = 'off'
            q.t = 6
          }
        }
      }
    }
    for (const q of this.skaters) {
      this.skate(q, dt)
    }
    for (let i = this.skaters.length - 1; i >= 0; i--) {
      if (this.skaters[i]!.act === 'off' && this.skaters[i]!.size <= 0) {
        this.skaters.splice(i, 1)
      }
    }
    this.stand(this.fishers, this.rods, dt, first)
    for (const q of this.smoothers) {
      if (q.size > 0.9) {
        this.smooth(q, dt)
      }
    }
    this.stand(this.smoothers, this.machines, dt, first)
  }
  private stand(all: Array<Fixture>, mesh: InstancedMesh | undefined, dt: number, first: boolean) {
    if (!mesh) {
      return
    }
    all.forEach((q, i) => {
      const there = this.bears(q.on) && must(q.on.icy, 'icy').ice > 0.9 ? 1 : 0
      q.size = first ? there : clamp(q.size + (there !== 0 ? 1 : -1) * dt * 1.6, 0, 1)
      mesh.setMatrixAt(
        i,
        m_.compose(p_.set(q.x, q.y, q.on.z + 0.004), q_.setFromAxisAngle(Z, q.a), s_.setScalar(q.size)),
      )
    })
    mesh.visible = all.some((q) => q.size > 0)
    mesh.instanceMatrix.needsUpdate = true
  }
  private come(on: Ice, first: boolean) {
    const { rng } = this
    let p: P2 | null = null
    for (let k = 0; k < 30 && !p; k++) {
      const q = first ? on.spot(0.3) : on.spot(0.1, 0.3)
      if (
        q &&
        Math.hypot(q[0] - on.x, q[1] - on.y) < on.most + 6 &&
        this.skaters.every((o) => Math.hypot(o.x - q[0], o.y - q[1]) > 0.3)
      ) {
        p = q
      }
    }
    if (!p) {
      return
    }
    const young = rng.chance(0.28)
    this.skaters.push({
      on,
      hue: rng.pick(JACKETS),
      id: rng.int(0, 4000),
      x: p[0],
      y: p[1],
      a: Math.atan2(on.y - p[1], on.x - p[0]) + rng.range(-0.8, 0.8),
      v: 0,
      w: 0,
      size: first ? 1 : 0,
      tall: young ? rng.range(0.66, 0.8) : rng.range(0.95, 1.06),
      phase: rng.range(0, TAU),
      seed: rng.next(),
      pace: rng.range(0.34, 0.72),
      way: rng.chance(0.86) ? 1 : -1,
      ring: Math.min(6, on.most * rng.range(0.25, 0.8)),
      act: 'skate',
      t: rng.range(6, 40),
    })
  }
  /** Round the middle, most of them, each at a distance of its own; clear of the bank and of each other. */
  private skate(q: Skater, dt: number) {
    const { rng } = this
    const { on } = q
    q.t -= dt
    const gone = q.act === 'off'
    if (gone && (q.t < 0 || on.room(q.x, q.y) < 0.22 || must(on.icy, 'icy').ice < 0.6)) {
      q.size = Math.max(0, q.size - dt * 2.5)
    } else if (!gone) {
      q.size = Math.min(1, q.size + dt * 2.5)
    }
    if (q.act === 'down') {
      q.v *= Math.exp(-dt * 0.9)
      q.w *= Math.exp(-dt * 0.8)
      if (q.t < 0) {
        q.act = 'skate'
        q.t = rng.range(10, 40)
      }
    } else if (q.act === 'spin') {
      q.v *= Math.exp(-dt * 2.6)
      q.w += ((q.t > 0.7 ? 10 : 0.5) * q.way - q.w) * Math.min(1, dt * 2.2)
      if (q.t < 0) {
        q.act = 'skate'
        q.t = rng.range(12, 50)
      }
    } else {
      const [dx, dy] = [q.x - on.x, q.y - on.y]
      const r = or(Math.hypot(dx, dy), 0.01)
      const drift = Math.sin(q.seed * 90 + this.clock * 0.35) * 0.5 + Math.sin(q.seed * 300 + this.clock * 0.9) * 0.22
      let a = gone
        ? Math.atan2(dy, dx)
        : Math.atan2(dy, dx) + q.way * (Math.PI / 2 + clamp((r - q.ring) * 1.1, -0.9, 0.9)) + drift
      let slow = 1
      const reach = 0.3 + q.v * 0.7
      const room = (g: number) => on.room(q.x + Math.cos(g) * reach, q.y + Math.sin(g) * reach)
      let hard = 1.5
      if (!gone && room(q.a) < 0.3) {
        a = q.a + (room(q.a + 0.7) > room(q.a - 0.7) ? 1.4 : -1.4)
        hard = 2.8
        slow = 0.55
      }
      // Out of each other's way, and round whatever is frozen in.
      const shun = (x: number, y: number, keep: number) => {
        const [ex, ey] = [x - q.x, y - q.y]
        const d = Math.hypot(ex, ey)
        if (d > keep + 0.35 || d < 0.001) {
          return
        }
        const side = wrap(Math.atan2(ey, ex) - q.a)
        if (Math.abs(side) > 1.5) {
          return
        }
        a = q.a + (side > 0 ? -1.2 : 1.2)
        hard = 2.6
        slow = Math.min(slow, d < keep ? 0.35 : 0.8)
      }
      for (const o of this.skaters) {
        if (o !== q && o.on === on) {
          shun(o.x, o.y, 0.16)
        }
      }
      for (const o of on.boats) {
        shun(o.x, o.y, 0.5)
      }
      for (const o of this.fishers) {
        if (o.on === on && o.size !== 0) {
          shun(o.x + Math.cos(o.a) * 0.2, o.y + Math.sin(o.a) * 0.2, 0.42)
        }
      }
      for (const o of this.smoothers) {
        if (o.on === on && o.size !== 0) {
          shun(o.x, o.y, 0.5)
        }
      }
      q.w += (clamp(wrap(a - q.a) * 1.7, -hard, hard) - q.w) * Math.min(1, dt * 4)
      const want = q.pace * slow * (1 - 0.3 * Math.min(1, Math.abs(q.w) / 2.5))
      q.v += (want - q.v) * Math.min(1, dt * (want > q.v ? 0.7 : 1.6))
      if (q.t < 0 && !gone) {
        if (rng.chance(0.3)) {
          q.act = 'down'
          q.t = 3
          q.w *= 2
        } else if (rng.chance(0.6) && on.room(q.x, q.y) > 0.5) {
          q.act = 'spin'
          q.t = 3
        } else {
          q.t = rng.range(8, 30)
        }
      }
    }
    q.a += q.w * dt
    q.phase += dt * (1.6 + q.v * 5)
    const [x, y] = [q.x + Math.cos(q.a) * q.v * dt, q.y + Math.sin(q.a) * q.v * dt]
    if (on.room(x, y) > Math.min(0.13, on.room(q.x, q.y))) {
      q.x = x
      q.y = y
    } else {
      q.v *= 0.8
      q.w += q.way * dt * 6
    }
  }
  /** Round and round, a little further in every time. */
  private smooth(q: Fixture, dt: number) {
    const { on } = q
    const [dx, dy] = [q.x - on.x, q.y - on.y]
    const r = or(Math.hypot(dx, dy), 0.01)
    const most = Math.min(on.most - 0.75, 6)
    const ring = 0.7 + (most - 0.7) * (0.5 + 0.5 * Math.cos(this.clock * 0.02 + q.seed * 6))
    let a = Math.atan2(dy, dx) + Math.PI / 2 + clamp((r - ring) * 1.2, -0.9, 0.9)
    const reach = 0.7
    const room = (g: number) => on.room(q.x + Math.cos(g) * reach, q.y + Math.sin(g) * reach)
    let v = 0.26
    if (room(q.a) < 0.5) {
      a = q.a + (room(q.a + 0.8) > room(q.a - 0.8) ? 1.2 : -1.2)
      v = 0.14
    }
    for (const o of [...on.boats, ...this.fishers.filter((f) => f.on === on)]) {
      const side = wrap(Math.atan2(o.y - q.y, o.x - q.x) - q.a)
      if (Math.hypot(o.x - q.x, o.y - q.y) < 1.15 && Math.abs(side) < 1.4) {
        a = q.a + (side > 0 ? -1.1 : 1.1)
        v = 0.16
      }
    }
    q.a += clamp(wrap(a - q.a) * 1.4, -0.9, 0.9) * dt
    const [x, y] = [q.x + Math.cos(q.a) * v * dt, q.y + Math.sin(q.a) * v * dt]
    if (on.room(x, y) > Math.min(0.35, on.room(q.x, q.y))) {
      q.x = x
      q.y = y
    } else {
      q.a += dt * 0.6
    }
  }
  /** Whom one can click on. */
  *seen(): Generator<{ at: Vector3; size: number; card: Card; follow: Followed }> {
    const say = (seed: number, all: Array<string>) =>
      all[Math.floor((seed * 97 + performance.now() / 9000) % all.length)]!
    const isSkater = (q: { x: number; y: number; a: number; on: Ice }): q is Skater => 'size' in q
    const along = (q: { x: number; y: number; a: number; on: Ice }, distance: number): Followed => {
      const [p, dir] = [new Vector3(), new Vector3(Math.cos(q.a), Math.sin(q.a), 0)]
      return {
        distance,
        position: () => {
          dir.lerp(s_.set(Math.cos(q.a), Math.sin(q.a), 0), 0.03).normalize()
          return { p: p.set(q.x, q.y, q.on.z + 0.2), dir }
        },
        gone: () => isSkater(q) && q.size === 0,
      }
    }
    const at = (q: { x: number; y: number; on: Ice }) => new Vector3(q.x, q.y, q.on.z + 0.18)
    for (const q of this.skaters) {
      yield {
        at: at(q),
        size: 0.15,
        follow: along(q, 2.6),
        card: {
          icon: 'snowflake',
          title: q.tall < 0.9 ? 'Small skater' : 'Skater',
          sub: 'Runs on two thin edges',
          text: q.act === 'down' ? say(q.seed, FELL) : say(q.seed, SKATES),
          follow: true,
          live: () =>
            q.act === 'down'
              ? 'Sitting down, not on purpose'
              : q.act === 'spin'
                ? 'Spindle on'
                : q.act === 'off'
                  ? 'Going home'
                  : 'Skating',
        },
      }
    }
    for (const q of this.fishers) {
      if (q.size !== 0) {
        yield {
          at: at(q),
          size: 0.24,
          follow: along(q, 2.4),
          card: {
            icon: 'fish',
            tone: 'sky',
            title: 'Ice fisher',
            sub: 'One hole, through all',
            text: say(q.seed, FISHES),
            follow: true,
            live: () => 'Waiting for a bite',
          },
        }
      }
    }
    for (const q of this.smoothers) {
      if (q.size !== 0) {
        yield {
          at: at(q),
          size: 0.34,
          follow: along(q, 3.2),
          card: {
            icon: 'cube',
            tone: 'sky',
            title: 'Ice resurfacer',
            sub: 'Finishing pass',
            text: say(q.seed, SMOOTHS),
            follow: true,
            live: () => 'On the finishing pass',
          },
        }
      }
    }
  }
}
