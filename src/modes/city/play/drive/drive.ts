import { isMesh } from '../../../../core/surface'
import { must, or } from '../../../../core/must'
import { once } from '../../ui/horns'
import type { Look } from '../../people/look'
import type { Walker } from '../../sim/feet'
import type { Net } from '../../sim/net'
import type { World } from '../../world/world'
import type { Solid } from '../solid'
import { Bag, drop } from './bits'
import { Engine } from './engine'
import { clamp, M } from './eye'
import type { Bubbles } from './fx'
import { Fx, Beacon, Trail } from './fx'
import { honk } from './horn'
import { type Kind, type Own, manner } from './rides'
import { Rig, Rail, type Ramp, type Block, type SimCar, type Floor } from './rig'
import { Roads } from './roads'
import { puff, sfx } from './sfx'
import { Vector3, Matrix4, Group as G3, type Group, InstancedMesh } from 'three'
import { placeOn, findSpots, layOut } from './spots'

/*
 * Driving. Arcade: a push goes where you point, a slide pays, a wall is a bounce, and whoever falls off the part is back on it a moment later. Everybody else brakes,
 * honks or jumps out of the way. Knows nothing of the rest of the game.
 */

export interface Go {
  x: number
  y: number
  hand: boolean
  hop: boolean
  boost: boolean
  up: number
}

const a_ = new Vector3()
const b_ = new Vector3()
const m_ = new Matrix4()

export interface Pop {
  text: string
  pts: number
  n: number
}
/** A round with parcels: from light to light, against the clock. */
export class Run {
  i = 0
  t = 0
  over = false
  far = 0
  readonly stops: Array<Vector3>
  readonly par: number
  readonly what: string
  readonly stand: boolean
  constructor(stops: Array<Vector3>, par: number, what: string, stand = false) {
    this.stops = stops
    this.par = par
    this.what = what
    this.stand = stand
  }
  /** 0 to 1: on par is 0.72. */
  get score() {
    return clamp(1.18 - (this.t / this.par) * 0.46, 0.12, 1) * (this.i / this.stops.length)
  }
}

/** The one at the wheel, the road, and everybody on it. */
export class Drive {
  readonly root = new G3()
  readonly fx: Fx
  readonly beacon = new Beacon()
  readonly arrow: Group
  /** Marks on the road to the next light, or to wherever `lead` says. */
  readonly trail = new Trail(30, 0.95, 2)
  lead: Vector3 | null = null
  way: { to: Vector3; line: Array<Vector3> | null; i: number; t: number } | null = null
  private readonly roads = new Map<Net, Roads>()
  rig: Rig | null = null
  rail: Rail | null = null
  ramps: Array<Ramp> = []
  blocks: Array<Block> = []
  motor: Engine | null = null
  time = 0
  /** For the rapid: slides, jumps and close shaves fill it. */
  fuel = 0.5
  /** What the last seconds were worth, and how often in a row. */
  chain = { pts: 0, mult: 0, t: 0 }
  score = 0
  pops: Array<Pop> = []
  private pn = 0
  slide = 0
  private quiet = 0
  private readonly shaved = new Map<SimCar, number>()
  private readonly honked = new Map<SimCar, number>()
  private readonly jumps = new Map<
    Walker,
    { t: number; x: number; y: number; k: number; town: World['towns'][number] }
  >()
  scared = 0
  /** How often Inspection was left standing. */
  lost = 0
  run: Run | null = null
  /** Who is behind you, for the display. */
  after: { far: number; lost: number; got: number } | null = null
  onRun: (r: Run) => void = () => {}
  onStop: (r: Run) => void = () => {}
  onScare: () => void = () => {}
  onHit: (v: number) => void = () => {}
  onBack: (why: 'wet' | 'gone' | 'stuck') => void = () => {}
  private readonly f: Floor = { z: 0, what: 'street', wall: false }
  readonly world: World
  readonly solid: Solid
  readonly says: Bubbles
  constructor(world: World, solid: Solid, says: Bubbles) {
    this.world = world
    this.solid = solid
    this.says = says
    this.fx = new Fx(world.motes)
    if (world.top.rail && world.trains) {
      this.rail = new Rail(world.top.rail, world.top.railZ)
    }
    const b = new Bag()
    b.box(-0.05, 0, 0, 0.24, 0.09, 0.03, '#ffb84d', 'glow', { r: 0.01 }).cut(
      [
        [0.05, -0.12],
        [0.24, 0],
        [0.05, 0.12],
      ],
      0,
      0.03,
      '#ffb84d',
      'glow',
    )
    this.arrow = b.done(false, 1)
    this.arrow.visible = false
    this.root.add(this.fx.group, this.beacon.group, this.arrow, this.trail.group)
  }
  /** What you would stand on, with our own things on top of the city's. */
  floor(x: number, y: number, z: number, max = 90): Floor {
    const g = this.solid.ground(x, y, z, max)
    const { f } = this
    if (g) {
      f.z = g.z
      f.what = g.what
    } else {
      f.z = -1e9
      f.what = 'country'
    }
    f.wall = false
    for (const q of this.ramps) {
      const [dx, dy] = [x - q.x, y - q.y]
      if (dx * dx + dy * dy > 4 || Math.abs(z - q.z) > 2.5) {
        continue
      }
      const [c, s] = [Math.cos(q.h), Math.sin(q.h)]
      const [u, w] = [dx * c + dy * s, -dx * s + dy * c]
      if (Math.abs(u) > q.l / 2 || Math.abs(w) > q.w / 2) {
        continue
      }
      const k = u / q.l + 0.5
      const top = q.z + q.t * (0.35 * k + 0.65 * k * k)
      if (top > z + 0.3) {
        f.wall = true
      } else if (top > f.z) {
        f.z = top
        f.what = 'ramp'
      }
    }
    for (const q of this.blocks) {
      const [dx, dy] = [x - q.x, y - q.y]
      if (dx * dx + dy * dy > 1.5) {
        continue
      }
      const [c, s] = [Math.cos(q.h), Math.sin(q.h)]
      if (
        Math.abs(dx * c + dy * s) < q.l &&
        Math.abs(-dx * s + dy * c) < q.w &&
        q.z + q.t < z + 0.3 &&
        q.z + q.t > f.z
      ) {
        f.z = q.z + q.t
        f.what = 'box'
      }
    }
    return f
  }
  /** Out of the containers. */
  boxed(b: Vector3, r: number) {
    for (const q of this.blocks) {
      const [dx, dy] = [b.x - q.x, b.y - q.y]
      if (dx * dx + dy * dy > 3 || b.z - r > q.z + q.t || b.z < q.z - 0.2) {
        continue
      }
      const [c, s] = [Math.cos(q.h), Math.sin(q.h)]
      const [u, w] = [dx * c + dy * s, -dx * s + dy * c]
      const [pu, pw] = [q.l + r - Math.abs(u), q.w + r - Math.abs(w)]
      if (pu <= 0 || pw <= 0) {
        continue
      }
      const [nu, nw] = pu < pw ? [u + Math.sign(u !== 0 ? u : 1) * pu, w] : [u, w + Math.sign(w !== 0 ? w : 1) * pw]
      b.x = q.x + nu * c - nw * s
      b.y = q.y + nu * s + nw * c
    }
  }
  take(kind: Kind, look: Look, p: Vector3, h: number, color?: string, own?: Own) {
    this.drop()
    const r = (this.rig = new Rig(kind, look, this, color, own))
    this.root.add(r.m.group)
    r.put(p, h)
    // Hooves, paws and pedals: all one hears is the wheels.
    this.motor = new Engine(kind !== 'bike' && manner(own).quiet ? 'cart' : kind)
    this.chain = { pts: 0, mult: 0, t: 0 }
    if (
      kind === 'car' ||
      kind === 'van' ||
      kind === 'sport' ||
      kind === 'bus' ||
      kind === 'taxi' ||
      kind === 'lorry' ||
      kind === 'ambulance' ||
      kind === 'tuk' ||
      kind === 'digger'
    ) {
      puff(260, 0.5, 0.2, 'lowpass', 90)
      setTimeout(() => puff(180, 0.35, 0.22, 'lowpass', 120), 180)
    }
    return r
  }
  drop() {
    this.rig?.end()
    this.rig = null
    this.motor?.stop()
    this.motor = null
    this.stopRun()
    for (const t of this.world.towns) {
      t.sim.cars.guests = []
    }
  }
  stopRun() {
    this.run = null
    this.beacon.put(null)
    this.arrow.visible = false
  }
  start(r: Run) {
    this.good = null
    this.run = r
    this.beacon.put(r.stops[0]!)
  }

  /** The road closest to here, in whichever town it is. */
  lane(p: Vector3) {
    let best: { p: Vector3; h: number; d: number } | null = null
    for (const {
      sim: { net },
    } of this.world.towns) {
      const l = net.nearLane(p.x, p.y, p.z, (q) => !q.turn && q.ok && !net.dark(q))
      if (l.id < 0) {
        continue
      }
      const { t } = must(net.lanes[l.id], 'lane')
      const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
      t.at(l.s, o)
      // A little further along, if a tree stands where the camera would be.
      const trees = this.world.forest.feet.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < 30 && q.h > 0.5)
      const shut = () =>
        trees.some((q) => {
          const back = Math.min(3.5, Math.max(0, (o.x - q.x) * o.dx + (o.y - q.y) * o.dy))
          return Math.hypot(o.x - o.dx * back - q.x, o.y - o.dy * back - q.y) < q.r + 0.25
        })
      for (let i = 0; i < 18 && shut(); i++) {
        t.at(Math.min(t.length - 0.5, Math.max(0.5, l.s + (i % 2 !== 0 ? -1 : 1) * (1 + (i >> 1)) * 1.5)), o)
      }
      const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z)
      if (!best || d < best.d) {
        best = { p: new Vector3(o.x, o.y, o.z), h: Math.atan2(o.dy, o.dx), d }
      }
    }
    return best
  }
  /** Whether there is a place for one of these near `p`, and where. */
  place(kind: Kind, p: Vector3): { p: Vector3; h: number } | null {
    return placeOn(this, kind, p)
  }
  /** The way with the most room in front, along the road if there is one. */
  face(p: Vector3) {
    const road = this.along(p, 0)
    let [top, best] = [-1, road]
    for (let i = 0; i < 16; i++) {
      const h = road + (i * Math.PI) / 8
      const hit = this.solid.ray(a_.set(p.x, p.y, p.z + 0.2), b_.set(Math.cos(h), Math.sin(h), 0), 9, 0.12)
      // Not off the edge either.
      let far = hit ? hit.d : 9
      for (let d = 1; d < far; d += 1) {
        const g = this.solid.ground(p.x + Math.cos(h) * d, p.y + Math.sin(h) * d, p.z + 0.6, 1.6)
        if (!g || g.what === 'water') {
          far = d
          break
        }
      }
      const k = far + (i % 8 !== 0 ? 0 : 1.5)
      if (k > top) {
        top = k
        best = h
      }
    }
    return best
  }
  /** On a road, along the road: whichever way is nearer to where one looks. */
  along(p: Vector3, h: number) {
    const { net } = this.near(p).sim
    const q = net.nearLane(p.x, p.y, p.z, (l) => !l.turn && l.ok && !net.dark(l))
    if (q.id < 0 || q.d > 1.5) {
      return h
    }
    const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
    net.lanes[q.id]!.t.at(q.s, o)
    const a = Math.atan2(o.dy, o.dx)
    return Math.cos(a - h) >= 0 ? a : a + Math.PI
  }
  near(p: Vector3) {
    let [d, b] = [Infinity, must(this.world.towns[0], 'town')]
    for (const t of this.world.towns) {
      const m = t.sim.net.nearWalk(p.x, p.y, p.z)
      if (m.id < 0) {
        continue
      }
      const o = t.sim.net.walks[m.id]!.t.at(m.s, { x: 0, y: 0, z: 0, dx: 1, dy: 0 })
      const e = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z)
      if (e < d) {
        d = e
        b = t
      }
    }
    return b
  }

  /** Places to bring something to, `from` to `to` away: by the road, on the water, on roofs, at stations, as it suits. */
  spots(kind: Kind, mid: Vector3, n: number, from: number, to: number, seed = Math.random() * 1e6): Array<Vector3> {
    return findSpots(this, kind, mid, n, from, to, seed)
  }

  /** Wooden wedges where there is a run up and somewhere to come down. */
  build(mids: Array<Vector3>, n = 9) {
    return layOut(this, mids, n)
  }

  // -------------------------------------------------------------- everybody else
  /** Cars are hard, but nobody minds for long. */
  bumps(r: Rig) {
    const { p, v } = r
    const reach = r.balls[r.balls.length - 1]! + r.r
    for (const t of this.world.towns) {
      for (const o of t.sim.cars.list) {
        if (o.state === 'off' || o.z < -900 || Math.abs(o.z - p.z) > 0.4 || o.taken) {
          continue
        }
        const gap = Math.hypot(o.x - p.x, o.y - p.y)
        if (gap > reach + o.len / 2 + 0.25) {
          continue
        }
        const [oc, os] = [Math.cos(o.h), Math.sin(o.h)]
        const [c, s] = [Math.cos(r.h), Math.sin(r.h)]
        let close = Infinity
        for (const b of r.balls) {
          const [x, y] = [p.x + c * b, p.y + s * b]
          const [dx, dy] = [x - o.x, y - o.y]
          const u = clamp(dx * oc + dy * os, -o.len / 2 + o.wid / 2, o.len / 2 - o.wid / 2)
          let [ex, ey] = [dx - oc * u, dy - os * u]
          const d = or(Math.hypot(ex, ey), 1e-3)
          const over = r.r + o.wid / 2 - d
          close = Math.min(close, -over)
          if (over <= 0) {
            continue
          }
          ex /= d
          ey /= d
          p.x += ex * over
          p.y += ey * over
          const into = (v.x - oc * o.v) * ex + (v.y - os * o.v) * ey
          if (into < 0) {
            v.x -= ex * into * 1.35
            v.y -= ey * into * 1.35
            if (-into > 0.5) {
              this.hit(r, -into * 0.8, x - ex * r.r, y - ey * r.r)
              this.honk(o, true)
              if (o.state === 'lane') {
                o.v = Math.max(0, o.v * 0.4)
              }
            }
          }
        }
        if (
          r === this.rig &&
          close < 0.17 &&
          close > 0 &&
          r.speed > 2.6 &&
          o.state === 'lane' &&
          !((this.shaved.get(o) ?? -9) > this.time - 4)
        ) {
          this.shaved.set(o, this.time)
          this.trick(`Clearance ${(close * 5000).toFixed(0)} mm`, 60)
          puff(700, 0.22, 0.18, 'bandpass', 2400)
        }
      }
    }
  }
  private honk(o: SimCar, now = false) {
    if ((this.honked.get(o) ?? -9) > this.time - (now ? 1.2 : 4)) {
      return
    }
    this.honked.set(o, this.time)
    honk(o)
    if (Math.random() < 0.35) {
      this.says.say(HONKS[Math.floor(Math.random() * HONKS.length)]!, () => c_.set(o.x, o.y, o.z).clone(), 2.2, {
        up: 0.42,
      })
    }
  }
  /** People see it coming. */
  private scare(dt: number) {
    const r = must(this.rig, 'rig')
    const [c, s] = [Math.cos(r.h), Math.sin(r.h)]
    const [vx, vy] = [r.v.x, r.v.y]
    const v = Math.hypot(vx, vy)
    const [dx, dy] = v > 0.3 ? [vx / v, vy / v] : [c, s]
    const half = (r.spec.wid * M) / 2
    const long = (r.spec.len * M) / 2
    if (r.kind !== 'train' && !(r.kind === 'heli' && r.air !== 0)) {
      for (const t of this.world.towns) {
        for (const w of t.sim.feet.list) {
          if (w.gone || w.id < 0 || Math.abs(w.z - r.p.z) > 0.5 || this.jumps.has(w)) {
            continue
          }
          const [ax, ay] = [w.x - r.p.x, w.y - r.p.y]
          const along = ax * dx + ay * dy
          const across = -ax * dy + ay * dx
          if (along < -long || along > long + 0.2 + v * 0.42 || Math.abs(across) > half + 0.13) {
            continue
          }
          const away = Math.sign(across !== 0 ? across : 1)
          const k = half + 0.24 - Math.abs(across)
          this.jumps.set(w, { t: 0, x: -dy * away, y: dx * away, k, town: t })
          if (v > 1) {
            this.scared++
            this.onScare()
            if (this.quiet <= 0) {
              this.quiet = 0.7
              void once('gasp', { vol: 0.22, rate: 0.95 + Math.random() * 0.3, at: w })
              this.says.say(
                YELPS[Math.floor(Math.random() * YELPS.length)]!,
                () => {
                  const o = t.aside.get(w)
                  return w.gone ? null : c_.set(w.x + (o?.x ?? 0), w.y + (o?.y ?? 0), w.z).clone()
                },
                1.8,
              )
            }
          }
        }
      }
    }
    this.quiet -= dt
  }
  /** The way by road, looked up again when one has gone another. */
  private guide(dt: number, to: Vector3 | null) {
    const r = must(this.rig, 'rig')
    if (!to || r.kind === 'boat' || r.kind === 'heli' || r.kind === 'train') {
      if (this.way) {
        this.way = null
        this.trail.set(null)
      }
      return
    }
    const w = this.way
    const fresh = !w || w.to !== to
    if (!fresh && (w.t -= dt) > 0) {
      return
    }
    let line = w?.line ?? null
    let i = w?.i ?? 0
    let low = Infinity
    if (!fresh && line) {
      for (let k = Math.max(0, i - 6); k < Math.min(line.length, i + 40); k++) {
        const d = Math.hypot(line[k]!.x - r.p.x, line[k]!.y - r.p.y)
        if (d < low) {
          low = d
          i = k
        }
      }
    }
    if (fresh || !line || low > 1.7) {
      line = this.roadsAt(r.p).line(r.p, to)
      i = 0
    }
    this.way = { to, line, i, t: line ? 0.22 : 1.2 }
    // On the way: here one could go on from. Fallen off it, with no way up: back to there, in a moment.
    const on = line?.[i]
    if (on && Math.hypot(on.x - r.p.x, on.y - r.p.y) < 1 && Math.abs(on.z - r.p.z) < 0.4) {
      this.good = { p: on.clone(), h: this.along(on, r.h) }
      this.fallen = 0
    } else if (this.run && !this.run.over && !line && this.good && this.good.p.z - r.p.z > 0.8) {
      if ((this.fallen += 1.2) > 2.5) {
        this.fallen = 0
        r.rescue('stuck')
      }
    } else {
      this.fallen = 0
    }
    this.trail.set(line && r.p.distanceTo(to) > 1.5 ? line.slice(i) : null)
  }
  /** Where it last was on its way, and how long it has been down from there. */
  good: { p: Vector3; h: number } | null = null
  private fallen = 0
  /** How far it is for something with wheels, or as good as: a road with a detour in it counts for more. */
  far(kind: Kind, a: Vector3, b: Vector3) {
    const d = a.distanceTo(b)
    if (kind === 'boat' || kind === 'heli' || kind === 'train') {
      return d
    }
    const l = this.roadsAt(a).line(a, b)
    let n = 0
    if (l) {
      for (let i = 1; i < l.length; i++) {
        n += l[i]!.distanceTo(l[i - 1]!)
      }
    }
    return Math.max(d, n * 0.72)
  }
  roadsAt(p: Vector3) {
    const { net } = this.near(p).sim
    let q = this.roads.get(net)
    if (!q) {
      this.roads.set(net, (q = new Roads(net, this.solid)))
    }
    return q
  }
  /** Room for a car here, and nobody in it. */
  clear(x: number, y: number, z: number) {
    return (
      this.solid.free(a_.set(x, y, z + 0.28), 0.2, 0.03) &&
      this.world.towns.every((t) =>
        t.sim.cars.list.every(
          (o) => o.state === 'off' || o.taken === true || Math.hypot(o.x - x, o.y - y) > 0.9 || Math.abs(o.z - z) > 0.4,
        ),
      )
    )
  }
  /** The nearest place on a road with room for it, but not where it stands. */
  free(r: Rig): { p: Vector3; h: number } | null {
    const { net } = this.near(r.p).sim
    const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
    let [low, best]: [number, Vector3 | null] = [9, null]
    for (const l of net.lanes) {
      if (!l.ok || net.dark(l)) {
        continue
      }
      const q = l.t.nearest(r.p.x, r.p.y, r.p.z)
      if (q.d > low) {
        continue
      }
      for (const e of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
        if (q.s + e < 0 || q.s + e > l.t.length) {
          continue
        }
        l.t.at(q.s + e, o)
        const d = Math.hypot(o.x - r.p.x, o.y - r.p.y, o.z - r.p.z)
        if (d < 0.7 || d > low || !this.clear(o.x, o.y, o.z)) {
          continue
        }
        low = d
        best = new Vector3(o.x, o.y, o.z)
      }
    }
    return best && { p: best, h: this.along(best, r.h) }
  }
  /** Where the road is that far on. */
  private ahead(far: number): Vector3 | null {
    const w = this.way
    return w?.line ? w.line[Math.min(w.line.length - 1, w.i + Math.round(far / 0.4))]! : null
  }
  private calm(dt: number) {
    for (const [w, j] of this.jumps) {
      j.t += dt
      const near = this.rig && Math.hypot(w.x - this.rig.p.x, w.y - this.rig.p.y) < (this.rig.spec.len * M) / 2 + 0.5
      if (j.t > 0.9 && near) {
        j.t = 0.9
      }
      const k = j.t < 0.3 ? 1 - (1 - j.t / 0.3) ** 2 : j.t < 1.1 ? 1 : Math.max(0, 1 - (j.t - 1.1) / 0.7)
      const z = j.t < 0.3 ? Math.sin((j.t / 0.3) * Math.PI) * 0.15 : 0
      if (j.t > 1.8 || w.gone) {
        this.jumps.delete(w)
        j.town.aside.delete(w)
        continue
      }
      j.town.aside.set(w, { x: j.x * j.k * k, y: j.y * j.k * k, z })
    }
  }

  // -------------------------------------------------------------- what counts
  /** The same kind of trick again within one chain pays less each time. */
  private repeats: Record<string, number> = {}
  trick(text: string, base: number, chained = true) {
    const c = this.chain
    if (!chained) {
      this.score += base
      this.fuel = Math.min(1, this.fuel + base / 480)
      this.pops.push({ text, pts: base, n: this.pn++ })
      if (this.pops.length > 4) {
        this.pops.shift()
      }
      sfx.perfect(1)
      return
    }
    if (c.pts === 0) {
      this.repeats = {}
    }
    const kind = text.split(' ')[0]!
    const pts = Math.round(base * 0.7 ** (this.repeats[kind] ?? 0))
    this.repeats[kind] = (this.repeats[kind] ?? 0) + 1
    c.pts += pts
    c.mult = Math.min(6, c.mult + 1)
    c.t = 2.4
    this.fuel = Math.min(1, this.fuel + pts / 480)
    this.pops.push({ text, pts, n: this.pn++ })
    if (this.pops.length > 4) {
      this.pops.shift()
    }
    sfx.perfect(c.mult)
  }
  private bank() {
    const c = this.chain
    if (c.pts !== 0) {
      this.score += c.pts * c.mult
      if (c.mult > 2) {
        sfx.coin(Math.min(4, c.mult - 1))
      }
    }
    this.chain = { pts: 0, mult: 0, t: 0 }
  }
  hit(
    r: Rig,
    v: number,
    x = r.p.x + Math.cos(r.h) * r.spec.len * M * 0.5,
    y = r.p.y + Math.sin(r.h) * r.spec.len * M * 0.5,
  ) {
    if (r !== this.rig) {
      this.fx.sparks(x, y, r.p.z + 0.12, 3)
      return
    }
    if (this.hurt > this.time - 0.18) {
      return
    }
    this.hurt = this.time
    if (v > 2.4) {
      sfx.crunch()
    } else {
      sfx.thud(Math.min(1, v / 2))
    }
    this.fx.sparks(x, y, r.p.z + 0.12, Math.min(14, Math.round(v * 4)))
    this.shake = Math.min(1, v / 5)
    if (v > 1.6 && this.chain.pts !== 0) {
      this.pops.push({ text: 'Scrapped', pts: -this.chain.pts * this.chain.mult, n: this.pn++ })
      this.chain = { pts: 0, mult: 0, t: 0 }
    }
    this.onHit(v)
  }
  private holes: InstancedMesh | null = null
  private readonly dug: Array<Vector3> = []
  /** What was worth the trouble. */
  finds = 0
  get holed() {
    return this.dug.length
  }
  /** Down goes the bucket; and up comes what somebody has been looking for. */
  digs(r: Rig, was: number) {
    const [c, s] = [Math.cos(r.h), Math.sin(r.h)]
    const far = r.spec.len * M * 0.5 + 0.12
    const [x, y] = [r.p.x + c * far + s * 0.07, r.p.y + s * far - c * 0.07]
    const at = (t: number) => was < t && r.dig >= t
    const g = this.floor(x, y, r.p.z + 0.2)
    const soft = ['grass', 'soil', 'country', 'leaves'].includes(g.what)
    if (at(0.01)) {
      sfx.tick(0.5)
    }
    if (at(0.42)) {
      sfx.thud(1)
      this.shake = 0.35
      if (!soft) {
        this.fx.sparks(x, y, g.z + 0.03, 8)
      }
    }
    if (r.dig > 0.42 && r.dig < 0.85 && Math.random() < 0.7) {
      this.fx.dust(x, y, g.z + 0.03, 2, soft ? '#7a5c3c' : '#a9a49a', 1.5)
    }
    if (!at(0.86)) {
      return
    }
    if (g.z < -1e8 || Math.abs(g.z - r.p.z) > 0.6) {
      this.trick('Nothing there. Not even ground', 5, false)
      return
    }
    if (this.dug.some((q) => q.distanceToSquared(c_.set(x, y, g.z)) < 0.16)) {
      sfx.no()
      this.pops.push({ text: 'You took that already', pts: 0, n: this.pn++ })
      return
    }
    if (!this.holes) {
      const b = new Bag().tin(0, 0, 0.001, 0.15, 0.008, '#2a221b', 'matte', { n: 18 })
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7
        b.ball(
          Math.cos(a) * 0.15,
          Math.sin(a) * 0.15,
          0.006,
          0.035 + (i % 3) * 0.012,
          i % 2 !== 0 ? '#6e5338' : '#5a4430',
          'matte',
          { sz: 0.6 },
        )
      }
      const hole = b.done(false, 1).children[0]
      const m = must(hole !== undefined && isMesh(hole) ? hole : undefined, 'holes mesh')
      this.holes = new InstancedMesh(m.geometry, m.material, 40)
      this.holes.frustumCulled = false
      this.holes.receiveShadow = true
      this.holes.count = 0
      this.root.add(this.holes)
    }
    const n = this.dug.length % 40
    this.dug.push(new Vector3(x, y, g.z))
    this.holes.setMatrixAt(n, m_.makeRotationZ(x * 7).setPosition(x, y, g.z))
    this.holes.count = Math.min(40, this.dug.length)
    this.holes.instanceMatrix.needsUpdate = true
    // The first is always something; and there is only one of the famous one in ten.
    const k = Math.random()
    const [text, pts, wet] =
      this.dug.length % 9 === 5
        ? FINDS[0]!
        : k < 0.12 && !soft
          ? FINDS[1]!
          : FINDS[2 + Math.floor(Math.random() * (FINDS.length - 2))]!
    if (wet) {
      sfx.splash()
      for (let i = 0; i < 26; i++) {
        this.fx.spray(x, y, g.z + 0.05, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 1)
      }
    }
    if (pts >= 60) {
      this.finds++
    }
    if (pts >= 100) {
      this.fx.burst(x, y, g.z + 0.3, 22)
    }
    this.trick(text, pts, false)
  }
  private hurt = -1
  shake = 0
  landed(r: Rig, air: number, spun: number) {
    if (r !== this.rig || (r.on === 'water' && r.kind !== 'boat')) {
      return
    }
    const half = Math.round(Math.abs(spun) / Math.PI)
    if (half !== 0 && (r.spec.hop ?? 0) !== 0) {
      this.trick(`Indexed ${half * 180}°`, half * 90)
    }
    if (air > ((r.spec.hop ?? 0) !== 0 ? 0.78 : 0.42)) {
      this.trick(`Air ${air.toFixed(1)} s`, Math.round(air * 130))
    }
  }
  back(why: 'wet' | 'gone' | 'stuck') {
    this.chain = { pts: 0, mult: 0, t: 0 }
    sfx.whoosh()
    this.onBack(why)
  }

  step(dt: number, go: Go) {
    this.time += dt
    const r = this.rig
    this.shake *= Math.exp(-dt * 7)
    if (r) {
      if (go.boost && go.y > 0 && this.fuel > 0) {
        this.fuel = Math.max(0, this.fuel - dt * 0.3)
        if (r.air < 0.1 && Math.random() < 0.6) {
          this.fx.sparks(
            r.p.x - Math.cos(r.h) * r.spec.len * 0.1,
            r.p.y - Math.sin(r.h) * r.spec.len * 0.1,
            r.p.z + 0.06,
            1,
          )
        }
      } else {
        this.fuel = Math.min(1, this.fuel + dt * 0.02)
      }
      r.step(dt, go)
      if (!Number.isFinite(r.p.x + r.p.y + r.p.z + r.v.x + r.v.y + r.h)) {
        r.h = 0
        r.rescue('stuck')
      }
      const v = r.speed
      if (r.kind !== 'train') {
        this.motor?.set(Math.min(1.2, v / r.spec.top), go.y > 0 ? 1 : 0, r.air > 0.12 && r.kind !== 'heli')
      }
      const [c, s] = [Math.cos(r.h), Math.sin(r.h)]
      const [bx, by] = [r.p.x - c * r.spec.len * M * 0.4, r.p.y - s * r.spec.len * M * 0.4]
      const soft = ['grass', 'soil', 'country', 'leaves'].includes(r.on)
      // Slides.
      if (r.air < 0.07 && r.kind !== 'heli' && r.kind !== 'train' && Math.abs(r.slip) > 0.75 && v > 1.4) {
        this.slide += dt
        this.chain.t = Math.max(this.chain.t, this.chain.pts !== 0 ? 1 : 0)
        const q = r.spec.wid * M * 0.38
        if (r.on === 'water') {
          this.fx.spray(bx, by, r.p.z, -s * -r.slip * 0.4, c * -r.slip * 0.4, 2)
        } else {
          if (!soft) {
            for (const k of [-1, 1]) {
              this.fx.mark(
                bx - s * q * k,
                by + c * q * k,
                r.p.z,
                Math.atan2(r.v.y, r.v.x),
                Math.max(0.05, v * dt * 1.25),
                0.036,
              )
            }
          }
          if (soft) {
            if (Math.random() < 0.5) {
              this.fx.dust(bx, by, r.p.z, 1, '#a98f62', 0.8)
            }
          } else if (Math.random() < 0.6) {
            this.fx.tire(bx, by, r.p.z, r.v.x, r.v.y)
          }
          if (Math.random() < 0.16) {
            puff(1500 + Math.random() * 500, 0.12, soft ? 0.02 : 0.045, 'bandpass', 1300, 0, 6)
          }
        }
      } else if (this.slide > 0) {
        if (this.slide > 0.55) {
          this.trick(`Drift ${this.slide.toFixed(1)} s`, Math.round(this.slide * 80))
        }
        this.slide = 0
      }
      if (r.on === 'water' && r.kind === 'boat' && v > 0.8) {
        this.fx.spray(bx, by, r.p.z, -c * v * 0.15, -s * v * 0.15, v > 3 ? 2 : 1)
        if (Math.random() < 0.4) {
          this.fx.spray(
            r.p.x + c * 0.3,
            r.p.y + s * 0.3,
            r.p.z,
            -s * 0.8 * (Math.random() < 0.5 ? 1 : -1),
            c * 0.8 * (Math.random() < 0.5 ? 1 : -1),
            1,
          )
        }
      }
      if (r.kind === 'boat' && r.on !== 'water' && v > 0.3 && Math.random() < 0.4) {
        this.fx.sparks(bx, by, r.p.z + 0.03, 2)
      }
      if (r.kind === 'snow' && v > 1 && r.air < 0.07 && Math.random() < 0.7) {
        if (soft) {
          this.fx.dust(bx, by, r.p.z, 1, '#efeae0', 0.9)
        } else {
          this.fx.sparks(r.p.x + c * 0.22, r.p.y + s * 0.22, r.p.z + 0.02, 1)
        }
      }
      if (soft && v > 1.5 && r.air < 0.07 && r.kind !== 'heli' && Math.random() < 0.3) {
        this.fx.dust(bx, by, r.p.z, 1, '#b9a27a')
      }
      this.scare(dt)
      // They see you, and brake; and say so when it takes too long.
      const guest = { x: r.p.x, y: r.p.y, z: r.p.z, h: r.h, v: r.f, len: r.spec.len * M, wid: r.spec.wid * M }
      const low = r.kind !== 'heli' && r.kind !== 'train' && r.kind !== 'boat'
      for (const t of this.world.towns) {
        t.sim.cars.guests = low ? [guest] : []
        if (low) {
          for (const o of t.sim.cars.list) {
            if (
              o.why === 'a guest' &&
              o.state === 'lane' &&
              (o.still > 1.2 || (o.a < -0.5 && o.v > 0.8)) &&
              Math.hypot(o.x - r.p.x, o.y - r.p.y) < 3
            ) {
              this.honk(o)
            }
          }
        }
      }
      const u = this.run
      this.guide(dt, u && !u.over ? u.stops[u.i]! : this.lead)
      if (u && !u.over) {
        u.t += dt
        const at = u.stops[u.i]!
        u.far = Math.hypot(at.x - r.p.x, at.y - r.p.y)
        const got = u.stand
          ? u.far < 2.6 && Math.abs(r.f) < 0.25
          : u.far < 0.62 + r.spec.len * M * 0.4 && Math.abs(at.z - r.p.z) < (r.kind === 'heli' ? 1.1 : 1.6)
        if (got) {
          this.fx.burst(at.x, at.y, at.z + 0.3)
          void once('bell', { vol: 0.32 })
          u.i++
          this.onStop(u)
          if (u.i >= u.stops.length) {
            u.over = true
            this.beacon.put(null)
            this.arrow.visible = false
            this.onRun(u)
          } else {
            this.beacon.put(u.stops[u.i]!)
          }
        }
        if (!u.over) {
          const to = u.stops[u.i]!
          this.arrow.visible = u.far > 2
          const up =
            r.kind === 'train' ? 1.6 : r.kind === 'bus' || r.kind === 'lorry' ? 0.95 : r.kind === 'heli' ? 1.05 : 0.72
          this.arrow.position.set(r.p.x, r.p.y, r.p.z + up + Math.sin(this.time * 5) * 0.02)
          const on = this.ahead(4.5 + v * 0.5) ?? to
          this.arrow.rotation.z = Math.atan2(on.y - r.p.y, on.x - r.p.x)
        }
      }
      if (this.chain.pts !== 0) {
        this.chain.t -= dt
        if (this.chain.t <= 0) {
          this.bank()
        }
      }
    } else if (this.way) {
      this.way = null
      this.trail.set(null)
    }
    this.calm(dt)
    this.trail.step(dt)
  }
  end() {
    this.drop()
    for (const [w, j] of this.jumps) {
      j.town.aside.delete(w)
    }
    this.fx.end()
    this.beacon.end()
    this.trail.end()
    drop(this.root)
    this.root.removeFromParent()
  }
}
const c_ = new Vector3()
/** What lies under a town of machinists. The first is the one everybody is looking for. */
const FINDS: Array<[text: string, pts: number, wet?: boolean]> = [
  ['The 10 mm socket!', 250],
  ['A pipe. It was in use', 100, true],
  ['Half an end mill', 30],
  ['Somebody’s calipers', 75],
  ['A drawing, revision A', 60],
  ['A shim. Load-bearing, probably', 40],
  ['Very old chips', 20],
  ['A lamp. Still on', 45],
  ['The set screw!', 65],
  ['An apprentice’s first part', 55],
  ['More ground', 10],
  ['A lunch box. Do not open', 35],
  ['A left-handed tap', 50],
  ['Datum B', 80],
]
const YELPS = [
  'Oi!',
  'Mind the datum!',
  'I had right of way!',
  'Rapids!',
  'Too fast! Too deep!',
  'My sandwich!',
  'E-stop! E-STOP!',
  'Not again',
  'Feed hold!',
  'I am a pedestrian!',
  'Is that thing deburred?',
  'Whoa',
  'Collision detected!',
  'There is a limit!',
  'Nice car. Bad driver',
  'I am telling Walt',
  'New pants. Great',
  'Look ahead! LOOK AHEAD!',
]
const HONKS = [
  'Any day now',
  'It does not get greener',
  'Move your part',
  'Cycle start, please',
  'Some of us have shifts',
  'Is this a dwell?',
  'G4 P9999?',
  'Hello? Hello',
  'That is a road. For roads',
]
