/** Draws the people and vehicles of the simulated town, close ones in detail and far ones as simple shapes. */
import { must, or } from '../../../core/must'
import {
  type BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { beamGeometry, boxes, type Idler, paint } from '../render/kit'
import { beamMaterial, moverMaterial, setHome, type Uniforms } from '../render/shaders'
import { nearness, thereness } from '../render/lods'
import {
  ambulanceGeometry,
  bikeGeometry,
  brollyGeometry,
  busGeometry,
  carGeometry,
  dogGeometry,
  farBus,
  farCar,
  farLorry,
  farVan,
  hatchGeometry,
  lorryGeometry,
  taxiGeometry,
  vanGeometry,
} from '../render/models'
import type { Move } from '../people/bake'
import type { Afloat } from './afloat'
import type { Fixture, Rink, Skater } from '../water/rink'
import { bather, byTag, type Dressee, roleOf, skater } from '../people/casts'
import { Crowd, Someone } from '../people/crowd'
import type { Palette } from '../people/figure'
import { callUp } from '../people/next'
import type { World } from '../biomes/map'
import type { Ride } from '../biomes/kits'
import { type Outfit, outfitAt, paintOf, rideAt } from '../biomes/kits/locals'
import type { Painted } from '../ui/signs'
import { coat } from '../sky/coats'
import { aim, reaches } from './sight'
import type { Air } from '../sky/weather'
import type { Cars, Vehicle } from '../sim/cars'
import type { Walker } from '../sim/feet'
import { hash, type Point, point, wrap } from '../sim/geom'
import type { Agent, Sim } from '../sim/sim'

const m_ = new Matrix4()
const q_ = new Quaternion()
const q2_ = new Quaternion()
const p_ = new Vector3()
const s_ = new Vector3(1, 1, 1)
const c_ = new Color()
const o_: Point = point()
const Z = new Vector3(0, 0, 1)
const Y = new Vector3(0, 1, 0)
const X = new Vector3(1, 0, 0)
const ONE = new Vector3(1, 1, 1)

const PAINTS = [
  '#a83a30',
  '#e4e1d9',
  '#2b3a48',
  '#46708c',
  '#cfcabd',
  '#5b6770',
  '#8f979c',
  '#31333a',
  '#e4e1d9',
  '#b9bdbf',
  '#6d3740',
  '#c98f3f',
  '#3f6d5a',
  '#7d8a94',
]
const LIVERY = ['#b93c2c', '#2f6e7e', '#3f7d5a', '#c98a2a', '#5a4a8a']
const BROLLIES = ['#23262b', '#23262b', '#7d2f2a', '#2f4d6d', '#c9973f', '#4a6a4a', '#e4ddce', '#b5503f']
const COATS = ['#7a5a3c', '#2b2622', '#c9b48c', '#e4ddce', '#8d6a45', '#55504a']

export interface View {
  camera: Object3D
  /** How far between the last step and this one, 0 to 1. */
  alpha: number
  time: number
  dt: number
  night: number
  shade: boolean
  flood: number
}

/** From how far the simple shape will do: about when a car is thirty pixels long. */
const SWAP_CAR = 30
/** The pictures of one kind of thing: near ones in detail, the rest plain, and nothing for what is behind you. */
class Lot {
  near: InstancedMesh
  far: InstancedMesh
  extra: Array<InstancedBufferAttribute> = []
  fade: Array<InstancedBufferAttribute> = []
  i = 0
  j = 0
  readonly name: string
  readonly swap: number
  private most: number
  constructor(
    near: BufferGeometry,
    far: BufferGeometry,
    material: Material,
    name: string,
    swap: number,
    group: Group,
    most = 64,
  ) {
    this.name = name
    this.swap = swap
    this.most = most
    this.near = this.make(near, material, group, 0)
    this.far = this.make(far, material, group, 1)
  }
  private make(g: BufferGeometry, material: Material, group: Group, k: number) {
    const a = new InstancedBufferAttribute(new Float32Array(this.most * 4), 4)
    g.setAttribute(this.name, a)
    this.extra[k] = a
    g.setAttribute('aFade', (this.fade[k] = new InstancedBufferAttribute(new Float32Array(this.most), 1)))
    const m = new InstancedMesh(g, material, this.most)
    m.instanceColor = new InstancedBufferAttribute(new Float32Array(this.most * 3), 3)
    m.frustumCulled = false
    m.receiveShadow = true
    group.add(m)
    return m
  }
  private grow() {
    this.most *= 2
    ;[this.near, this.far].forEach((m, k) => {
      const wider = (a: InstancedBufferAttribute, n: number) => {
        const b = new InstancedBufferAttribute(new Float32Array(this.most * n), n)
        b.array.set(a.array)
        return b
      }
      m.instanceMatrix = wider(m.instanceMatrix, 16)
      m.instanceColor = wider(must(m.instanceColor, 'instanceColor'), 3)
      this.extra[k] = wider(this.extra[k]!, 4)
      m.geometry.setAttribute(this.name, this.extra[k])
      m.geometry.setAttribute('aFade', (this.fade[k] = wider(this.fade[k]!, 1)))
    })
  }
  /** `there`: how much of it is still there, where it is too far off to be seen soon. */
  put(d: number, m: Matrix4, c: Color, x: number, y: number, z: number, w: number, there = 1) {
    // While one shape hands over to the other both are drawn, each with holes where the other is.
    const close = nearness(d, this.swap)
    if (there <= 0) {
      return
    }
    if (close > 0) {
      this.one(true, m, c, x, y, z, w, close < 1 ? close : there < 1 ? there : 0)
    }
    if (close < 1) {
      this.one(false, m, c, x, y, z, w, close > 0 ? close - 1 : there < 1 ? there : 0)
    }
  }
  private one(near: boolean, m: Matrix4, c: Color, x: number, y: number, z: number, w: number, fade: number) {
    if ((near ? this.i : this.j) >= this.most) {
      this.grow()
    }
    const to = near ? this.near : this.far
    const k = near ? this.i++ : this.j++
    m.toArray(to.instanceMatrix.array, k * 16)
    c.toArray(must(to.instanceColor, 'instanceColor').array, k * 3)
    this.extra[near ? 0 : 1]!.setXYZW(k, x, y, z, w)
    this.fade[near ? 0 : 1]!.setX(k, fade)
  }
  done(shade: boolean) {
    for (const [k, m, n] of [
      [0, this.near, this.i],
      [1, this.far, this.j],
    ] as const) {
      m.count = n
      m.visible = n > 0
      m.castShadow = shade
      if (n !== 0) {
        m.instanceMatrix.needsUpdate =
          must(m.instanceColor, 'instanceColor').needsUpdate =
          this.extra[k]!.needsUpdate =
          this.fade[k]!.needsUpdate =
            true
      }
    }
    this.i = this.j = 0
  }
}

/** Is it in the picture, and how far off? Things close behind you still throw a shadow. */
const seen = (v: View, x: number, y: number, z: number, r: number, close: number) => {
  const c = v.camera.position
  const d = Math.hypot(x - c.x, y - c.y, z - c.z)
  if (d < close) {
    return d
  }
  return reaches(x, y, z, r) ? d : -1
}

/** Draws whatever some `Cars` are doing. */
export class Wheels {
  group = new Group()
  private readonly lots: Record<string, Lot>
  private readonly beams = beamMaterial()
  private readonly beam: InstancedMesh
  private readonly flights = new Map<number, { t: number; up: number; turns: number }>()
  /** Vans and buses near by, for the names on their sides. */
  painted: Array<Painted> = []
  private readonly spare: Array<Painted> = []
  shown = new Set<number>()
  /** What each of them looks like, when it is not one of the city's own: settled the first time it is seen. */
  private readonly own = new Map<number, Ride | null>()
  ride(v: Vehicle) {
    let r = this.own.get(v.id)
    if (r === undefined) {
      this.own.set(v.id, (r = this.world ? rideAt(this.world, v) : null))
    }
    return r
  }
  private readonly material: Material
  private readonly lift: number
  private readonly world: World | undefined
  constructor(material: Material, lift: number, world?: World) {
    this.material = material
    this.lift = lift
    this.world = world
    const { group } = this
    const lot = (a: BufferGeometry, b: BufferGeometry, n = 64) => new Lot(a, b, material, 'aLamp', SWAP_CAR, group, n)
    this.lots = {
      car: lot(carGeometry(), farCar()),
      hatch: lot(hatchGeometry(), farCar()),
      taxi: lot(taxiGeometry(), farCar('#e8b02a'), 16),
      van: lot(vanGeometry(), farVan(), 16),
      lorry: lot(lorryGeometry(), farLorry(), 8),
      ambulance: lot(ambulanceGeometry(), farVan(), 4),
      bus: lot(busGeometry(), farBus(), 16),
      bike: lot(bikeGeometry(), bikeGeometry(), 16),
    }
    this.beam = new InstancedMesh(beamGeometry(2.6, 1.3), this.beams, 260)
    this.beam.setColorAt(0, c_.setScalar(1))
    this.beam.frustumCulled = false
    this.beam.renderOrder = 4
    group.add(this.beam)
  }
  color(v: Vehicle) {
    return v.kind === 'bus'
      ? LIVERY[or(Number(v.use.slice(3)) % LIVERY.length, 0)]!
      : v.kind === 'van' && hash(v.id, 3) < 0.6
        ? '#e4e1d9'
        : v.kind === 'ambulance'
          ? '#f0ede4'
          : PAINTS[Math.floor(hash(v.id, 11) * PAINTS.length)]!
  }
  /** Where one is in this very frame. */
  static at(v: Vehicle, alpha: number, o: { x: number; y: number; z: number; h: number; p: number }) {
    o.x = v.px + (v.x - v.px) * alpha
    o.y = v.py + (v.y - v.py) * alpha
    o.z = v.pz + (v.z - v.pz) * alpha
    o.h = v.ph + wrap(v.h - v.ph) * alpha
    o.p = v.pp + (v.pitch - v.pp) * alpha
    return o
  }
  draw(
    cars: Cars,
    view: View,
    each?: (v: Vehicle, o: { x: number; y: number; z: number; h: number; p: number }, d: number) => void,
  ) {
    const { time, dt, night, flood, alpha } = view
    let beams = 0
    this.painted.length = 0
    this.shown.clear()
    const flash = (id: number) => ((time * 1.5 + id * 0.37) % 1 < 0.55 ? 1 : 0)
    for (const v of cars.list) {
      if (v.state === 'off' || v.z < -900 || v.taken) {
        continue
      }
      Wheels.at(v, alpha, here)
      const thrown = v.thrown > cars.time
      const d = seen(view, here.x, here.y, here.z, 1.2, 24)
      if (d < 0 && !thrown) {
        continue
      }
      this.shown.add(v.id)
      const road = here.z + this.lift
      let z = road
      q_.setFromAxisAngle(Z, here.h)
      if (Math.abs(here.p) > 0.004) {
        q_.multiply(q2_.setFromAxisAngle(Y, -here.p))
      }
      if (thrown) {
        // Up, round and round, and down again on its wheels.
        let f = this.flights.get(v.id)
        if (!f) {
          this.flights.set(v.id, (f = { t: 0, up: 3 + Math.random() * 6, turns: Math.random() < 0.5 ? 1 : 2 }))
        }
        f.t = Math.min(1, f.t + dt / 2.6)
        z += 4 * f.t * (1 - f.t) * f.up
        q_.multiply(
          q2_.setFromAxisAngle(v.id % 2 !== 0 ? X : Y, f.t * f.turns * Math.PI * 2 * (v.id % 3 !== 0 ? 1 : -1)),
        )
      } else {
        if (this.flights.size !== 0) {
          this.flights.delete(v.id)
        }
        if (flood > road - 0.1) {
          z = flood + 0.02 + Math.sin(time * 2 + v.id) * 0.05
          q_.multiply(q2_.setFromAxisAngle(X, Math.sin(time * 1.4 + v.id * 2) * 0.2))
        }
      }
      m_.compose(p_.set(here.x, here.y, z), q_, ONE)
      const off = v.state === 'parked' || (v.kind === 'bike' && v.riders.length === 0)
      const waits = v.state === 'lane' && v.hold > cars.time && v.kind !== 'bus'
      const on = flash(v.id)
      const left = !off && (v.blink > 0 || v.state === 'wait' || waits) ? on : 0
      const right = !off && (v.blink < 0 || waits) ? on : 0
      const brake = off ? -1 : v.a < -0.5 * cars.M || v.v < 0.02 || (v.state === 'move' && v.mv < 0) ? 1 : 0
      const blue = v.siren ? (Math.floor(time * 5) % 2 !== 0 ? 1 : -1) : 0
      const kind = v.kind === 'car' && v.id % 3 === 0 ? 'hatch' : v.kind
      const own = this.ride(v)
      const lot = own
        ? (this.lots[own.name] ??= new Lot(own.near(), own.far(), this.material, 'aLamp', SWAP_CAR, this.group, 8))
        : this.lots[kind]!
      lot.put(d < 0 ? 99 : d, m_, c_.set(own ? paintOf(own, v.id) : this.color(v)), left, right, brake, blue)
      if (night > 0.02 && !off && !thrown && v.kind !== 'bike' && d < 110 && beams < 260) {
        this.beam.setColorAt(beams, c_.setScalar(thereness(d, 110)))
        this.beam.setMatrixAt(beams++, m_.multiply(m2_.makeTranslation(v.len / 2, 0, 0)))
      }
      if (!own && (v.kind === 'van' || v.kind === 'bus') && d < 68 && !thrown) {
        const n = this.painted.length
        const s = (this.spare[n] ??= { id: 0, kind: '', x: 0, y: 0, z: 0, heading: 0, pitch: 0 })
        Object.assign(s, { id: v.id, kind: v.kind, x: here.x, y: here.y, z, heading: here.h, pitch: here.p })
        this.painted.push(s)
      }
      each?.(v, here, d)
    }
    for (const l of Object.values(this.lots)) {
      l.done(view.shade)
    }
    this.beams.color.setScalar(night * 0.55)
    this.beam.count = beams
    this.beam.visible = beams > 0
    if (beams !== 0) {
      this.beam.instanceMatrix.needsUpdate = must(this.beam.instanceColor, 'instanceColor').needsUpdate = true
    }
  }
}
const m2_ = new Matrix4()
const here = { x: 0, y: 0, z: 0, h: 0, p: 0 }

/** One town's simulation, drawn. It only ever reads where everything is. */
/** Somebody who has been posted: where they are, what they do, and for walkers how far and how fast. */
export interface Posted {
  who: Someone
  x: number
  y: number
  z: number
  h: number
  does: Move
  /** Goes home at night: how late, 0 to 1. */ day?: number | undefined
  step?: number | undefined
  v?: number | undefined
  walk?: Move | undefined
}
export class Living {
  group = new Group()
  wheels: Wheels
  private readonly folk: Crowd
  private readonly dogs: Lot
  private readonly brollies: InstancedMesh
  private leaving: Array<{ w: Walker; h: number; t: number }> = []
  private readonly born = new Map<Walker, number>()
  /** Who has just jumped out of the way of something, and how far. */
  readonly aside = new Map<Walker, { x: number; y: number; z: number }>()
  private turn = 0
  private bulbs: InstancedMesh | null = null
  private readonly heads: Array<{ lane: number }> = []
  private green: InstancedMesh | null = null
  private readonly crossings: Array<{ walk: number; junction: number }> = []
  private balls: { mesh: InstancedMesh; at: Array<number> } | null = null
  private lamp = 0
  private readonly residents: Int32Array
  private readonly sites: Array<{ g: Group; crew: Array<Someone>; until: number; x: number; y: number; z: number }> = []
  private readonly walker: Material
  readonly sim: Sim
  readonly u: Uniforms
  private readonly mover: Material
  private readonly lit: boolean
  private readonly world: World | undefined
  constructor(sim: Sim, u: Uniforms, mover: Material, vehicles: Material, lit = true, world?: World) {
    this.sim = sim
    this.u = u
    this.mover = mover
    this.lit = lit
    this.world = world
    const { group } = this
    this.wheels = new Wheels(vehicles, 0.03, world)
    const walker = (this.walker = moverMaterial(u, { gait: true }))
    this.folk = new Crowd(u, group)
    this.dogs = new Lot(dogGeometry(), dogGeometry(), walker, 'aGait', Infinity, group, 16)
    this.brollies = new InstancedMesh(brollyGeometry(), mover, 700)
    this.brollies.geometry.setAttribute('aFade', new InstancedBufferAttribute(new Float32Array(700), 1))
    this.brollies.frustumCulled = false
    this.brollies.castShadow = true
    for (let i = 0; i < 700; i++) {
      this.brollies.setColorAt(i, c_.set(BROLLIES[i % BROLLIES.length]!))
    }
    group.add(this.wheels.group, this.brollies)
    this.residents = new Int32Array(sim.map.buildings.length)
    for (const a of sim.people) {
      this.residents[a.home]!++
    }
    this.lights()
    this.furniture()
  }

  // -------------------------------------------------------------- what stands still

  /** Signals where cars stop, facing them, and a little man at each end of the crossings. */
  private lights() {
    const { sim } = this
    const { net } = sim
    const poles: Array<Matrix4> = []
    const bulbs: Array<Matrix4> = []
    for (const l of net.lanes) {
      if (l.turn || l.junction?.control !== 'signals') {
        continue
      }
      l.t.at(l.stopAt, o_)
      const w = net.nearWalk(
        o_.x + o_.dy * l.lane.width,
        o_.y - o_.dx * l.lane.width,
        o_.z,
        (q) => q.link.kind === 'pavement' || q.link.kind === 'path',
      )
      const off =
        w.id >= 0 && w.d < 1.5
          ? Math.max(l.lane.width / 2 + 0.06, Math.abs(l.lane.width - w.d) - net.walks[w.id]!.link.width / 2 + 0.05)
          : l.lane.width / 2 + 0.1
      const m = new Matrix4().compose(
        new Vector3(o_.x + o_.dy * off, o_.y - o_.dx * off, o_.z),
        new Quaternion().setFromAxisAngle(Z, Math.atan2(o_.dy, o_.dx)),
        ONE,
      )
      poles.push(m)
      this.heads.push({ lane: l.id })
      for (const z of [0.79, 0.72, 0.65]) {
        bulbs.push(m.clone().multiply(new Matrix4().makeTranslation(-0.055, 0, z)))
      }
    }
    const men: Array<Matrix4> = []
    for (const w of net.walks) {
      if (!w.signals) {
        continue
      }
      for (const end of [0, 1]) {
        w.t.at(end !== 0 ? w.t.length : 0, o_)
        const s = end !== 0 ? 1 : -1
        const m = new Matrix4().compose(
          new Vector3(
            o_.x + o_.dx * 0.04 * s - o_.dy * (w.link.width / 2 + 0.02) * s,
            o_.y + o_.dy * 0.04 * s + o_.dx * (w.link.width / 2 + 0.02) * s,
            o_.z,
          ),
          new Quaternion().setFromAxisAngle(Z, Math.atan2(o_.dy, o_.dx) + (end !== 0 ? 0 : Math.PI)),
          ONE,
        )
        men.push(m)
        this.crossings.push({ walk: w.id, junction: w.link.junction })
      }
    }
    if (poles.length === 0) {
      return
    }
    const pole = boxes([
      [0, 0, 0, 0.032, 0.032, 0.62, '#2b2e35'],
      [0, 0, 0.6, 0.085, 0.09, 0.25, '#1b1d20'],
      [-0.05, 0, 0.6, 0.012, 0.13, 0.27, '#101214'],
    ])
    const post = boxes([
      [0, 0, 0, 0.026, 0.026, 0.42, '#2b2e35'],
      [0, 0, 0.36, 0.05, 0.06, 0.11, '#1b1d20'],
    ])
    const many = (g: BufferGeometry, m: Material, list: Array<Matrix4>) => {
      const q = new InstancedMesh(g, m, list.length)
      list.forEach((t, i) => q.setMatrixAt(i, t))
      q.computeBoundingSphere()
      this.group.add(q)
      return q
    }
    many(pole, this.mover, poles).castShadow = true
    if (men.length !== 0) {
      many(post, this.mover, men).castShadow = true
    }
    this.bulbs = many(new SphereGeometry(0.026, 8, 6).scale(0.6, 1, 1), new MeshBasicMaterial(), bulbs)
    bulbs.forEach((_, i) => must(this.bulbs, 'bulbs').setColorAt(i, c_.set('#200')))
    if (men.length !== 0) {
      this.green = many(boxes([[-0.028, 0, 0.385, 0.008, 0.032, 0.055, '#fff']]), new MeshBasicMaterial(), men)
      men.forEach((_, i) => must(this.green, 'green').setColorAt(i, c_.set('#200')))
    }
  }
  /** Benches and a ball, where the builders put none. */
  private furniture() {
    const { sim } = this
    const play = sim.spots.filter((s) => s.kind === 'play')
    if (play.length !== 0) {
      const mesh = new InstancedMesh(paint(new SphereGeometry(0.03, 10, 8), '#f0ede4'), this.mover, play.length)
      mesh.frustumCulled = false
      mesh.castShadow = true
      this.group.add(mesh)
      this.balls = { mesh, at: play.map((s) => s.id) }
    }
    if ((sim.map.spots?.length ?? 0) !== 0) {
      return
    }
    const list = sim.spots.filter((s) => s.kind === 'bench')
    if (list.length === 0) {
      return
    }
    const wood = '#8a5f3a'
    const m = new InstancedMesh(
      boxes([
        [0.05, 0, 0.066, 0.1, 0.27, 0.014, wood],
        [-0.012, 0, 0.1, 0.014, 0.27, 0.032, wood],
        [-0.02, 0, 0.145, 0.014, 0.27, 0.032, wood],
        [0.04, 0.11, 0, 0.09, 0.016, 0.068, '#2b2e35'],
        [0.04, -0.11, 0, 0.09, 0.016, 0.068, '#2b2e35'],
        [-0.012, 0.11, 0.06, 0.012, 0.014, 0.12, '#2b2e35'],
        [-0.012, -0.11, 0.06, 0.012, 0.014, 0.12, '#2b2e35'],
      ]),
      this.mover,
      list.length,
    )
    list.forEach((s, i) => m.setMatrixAt(i, m_.compose(p_.set(s.x, s.y, s.z), q_.setFromAxisAngle(Z, s.heading), ONE)))
    m.castShadow = m.receiveShadow = true
    m.computeBoundingSphere()
    this.group.add(m)
  }

  // -------------------------------------------------------------- every frame

  update(view: View) {
    let up: Object3D | null = this.group
    while (up) {
      if (!up.visible) {
        return
      }
      up = up.parent
    }
    aim(view.camera)
    const { sim } = this
    this.folk.begin(view.time, view.camera)
    if (this.turn === 240) {
      Crowd.ahead()
    }
    if (this.turn === 260) {
      callUp(1, 1.3)
    }
    this.wheels.draw(sim.cars, view, (v, o, d) => {
      if (v.kind !== 'bike' || v.riders.length === 0 || this.wheels.ride(v)) {
        return
      }
      const a = sim.people[v.riders[0]!]!
      const who = this.role(a, v, 'ride')
      who.turn('cycle', this.pedal(v, view.dt))
      this.folk.put(who, o.x, o.y, o.z + 0.03, o.h, d < 0 ? 99 : d)
    })
    this.people(view)
    this.play(view)
    this.lamp -= view.dt
    if (this.lamp < 0) {
      this.lamp = 0.12
      this.signals(view)
    }
    this.windows()
  }
  private readonly crank = new Map<number, number>()
  private pedal(v: Vehicle, dt: number) {
    const p = ((this.crank.get(v.id) ?? 0) + v.v * dt * 0.9) % 1000
    this.crank.set(v.id, p)
    return p
  }
  /** What people from other parts of the part have on, and their hats: one picture for every kind of hat. */
  private readonly worn = new Map<number, Outfit | null>()
  private readonly hats = new Map<string, { mesh: InstancedMesh; n: number }>()
  private outfit(a: Agent) {
    let o = this.worn.get(a.id)
    if (o === undefined) {
      const b = this.sim.map.buildings[a.home]
      this.worn.set(a.id, (o = this.world && b ? outfitAt(this.world, a.id, ...b.footprint[0]!, b.z) : null))
    }
    return o
  }
  /** What the weather is like somewhere: they dress for it before they leave the house. */
  air: ((x: number, y: number) => Air) | null = null
  private readonly dressed = new WeakMap<Walker | Vehicle, Outfit | null>()
  private wear(a: Agent, w: Walker | Vehicle) {
    const own = this.outfit(a)
    let o = this.dressed.get(w)
    if (o === undefined) {
      this.dressed.set(w, (o = this.air ? coat(this.air(w.x, w.y), a.id, own, 'brolly' in w) : null))
    }
    return o ?? own
  }
  private hat(o: Outfit) {
    let h = this.hats.get(must(o.hat, 'hat').name)
    if (!h) {
      const mesh = new InstancedMesh(must(o.hat, 'hat').model(), this.mover, 400)
      mesh.setColorAt(0, c_.set('#fff'))
      mesh.geometry.setAttribute('aFade', new InstancedBufferAttribute(new Float32Array(400), 1))
      mesh.frustumCulled = false
      mesh.castShadow = true
      this.group.add(mesh)
      this.hats.set(must(o.hat, 'hat').name, (h = { mesh, n: 0 }))
    }
    return h
  }
  private readonly cast = new WeakMap<Walker | Vehicle, Someone & { bare?: boolean | undefined }>()
  private role(a: Agent, w: Walker | Vehicle, how: 'walk' | 'ride' | 'jog') {
    let o = this.cast.get(w)
    if (!o) {
      this.wear(a, w)
      const r = roleOf(a, this.outfit(a), this.dressed.get(w) ?? null, how)
      this.cast.set(w, (o = Object.assign(Someone.of(a.id, r, size(a)), { bare: r.bare })))
    }
    return o
  }
  private people(view: View) {
    const { sim, folk } = this
    const { alpha, time, dt, flood } = view
    let brollies = 0
    const clock = sim.now % 24
    const sea = flood - 0.2
    for (const l of sim.left) {
      this.leaving.push({ ...l, t: 0 })
    }
    sim.left.length = 0
    this.turn++
    const one = (w: Walker, x: number, y: number, z: number, h: number, v: number, step: number) => {
      const d = seen(view, x, y, z + 0.2, 0.3, 9)
      if (d < 0 || d > 190) {
        return
      }
      const a = sim.people[w.id]!
      const k = size(a)
      if (z < sea) {
        z = sea + Math.sin(time * 2 + w.id) * 0.03
      }
      const sit = w.stand?.pose === 'sit' && v < 0.02 && Math.hypot(w.stand.x - w.x, w.stand.y - w.y) < 0.05
      const who = this.role(a, w, w.jog ? 'jog' : 'walk')
      const look = hash(a.id, 21)
      const does = w.stand?.pose
      const still: Move = sit
        ? 'sit'
        : w.brolly
          ? 'shelter'
          : does === 'talk'
            ? 'talk'
            : does === 'play'
              ? look < 0.6
                ? 'ball'
                : 'cheer'
              : does === 'watch'
                ? look < 0.4
                  ? 'think'
                  : 'wait'
                : (does === 'queue' || does === 'stand') && look < 0.35
                  ? 'phone'
                  : look < 0.6
                    ? 'stand'
                    : 'wait'
      who.go(
        dt,
        time,
        step,
        v,
        h,
        still,
        w.bike
          ? 'push'
          : w.jog || w.rush > 0
            ? 'run'
            : w.brolly
              ? 'brolly'
              : a.age > 66
                ? 'old'
                : a.age < 15 || look > 0.7
                  ? 'brisk'
                  : 'walk',
      )
      // On the seat, not in it: x = 0 is its back.
      if (sit) {
        x += Math.cos(h) * 0.024
        y += Math.sin(h) * 0.024
        z += Math.max(-0.02, 0.084 - 0.4 * who.high * (who.sort === 'kid' ? 0.64 : 1))
      }
      folk.put(who, x, y, z, h, d, thereness(d, 190))
      if (d > 105) {
        return
      }
      const last = thereness(d, 105) % 1
      const wear = who.bare ? this.wear(a, w) : null
      if (wear?.hat) {
        const q = this.hat(wear)
        if (q.n < 400) {
          q.mesh.geometry.getAttribute('aFade').setX(q.n, last)
          q.mesh.setMatrixAt(q.n, Crowd.hat(who, x, y, z, h, m_))
          q.mesh.setColorAt(q.n++, c_.set(wear.color))
        }
      }
      const [c, s] = [Math.cos(h), Math.sin(h)]
      if (w.brolly && brollies < 700) {
        this.brollies.geometry.getAttribute('aFade').setX(brollies, last)
      }
      if (w.brolly && brollies < 700) {
        Crowd.grip(who, x, y, z, h, p_)
        p_.z -= 0.215 * k
        this.brollies.setMatrixAt(brollies++, m_.compose(p_, q_.setFromAxisAngle(Z, h), s_.setScalar(k)))
      }
      if (w.dog) {
        const pull = Math.sin(time * 0.7 + w.id) * 0.04
        q_.setFromAxisAngle(Z, h)
        m_.compose(
          p_.set(x + c * (0.13 + pull) - s * 0.1, y + s * (0.13 + pull) + c * 0.1, z),
          q_,
          s_.setScalar(0.3 + 0.12 * look),
        )
        this.dogs.put(
          d,
          m_,
          c_.set(COATS[w.id % COATS.length]!),
          step * 42,
          v < 0.01 ? 0 : 1.1,
          0,
          -1,
          last !== 0 ? last : 1,
        )
      }
      if (w.bike) {
        m_.compose(
          p_.set(x + c * 0.01 + s * 0.075, y + s * 0.01 - c * 0.075, z),
          q_.setFromAxisAngle(Z, h),
          s_.setScalar(1),
        )
        this.pushed.push({ m: m_.clone(), d })
      }
    }
    for (const w of sim.feet.list) {
      // Below zero is somebody who is drawn elsewhere: whoever plays.
      if (w.gone || w.id < 0) {
        continue
      }
      const o = this.aside.get(w)
      let x = w.px + (w.x - w.px) * alpha + (o?.x ?? 0)
      let y = w.py + (w.y - w.py) * alpha + (o?.y ?? 0)
      const h = w.ph + wrap(w.h - w.ph) * alpha
      const step = w.step - Math.hypot(w.x - x, w.y - y)
      // Out of a door, not out of thin air.
      const b = this.born.get(w)
      const age = b === undefined ? 0 : b < 0 ? 1 : b + dt * 2.2
      if (b === undefined || b >= 0) {
        this.born.set(w, age >= 1 ? -1 : age)
      }
      if (age < 1) {
        x -= Math.cos(w.ph) * (1 - age) * 0.2
        y -= Math.sin(w.ph) * (1 - age) * 0.2
      }
      one(w, x, y, w.pz + (w.z - w.pz) * alpha + (o?.z ?? 0), h, w.v, step)
    }
    for (const l of this.leaving) {
      l.t += dt * 2.4
      const [w, k] = [l.w, l.t * 0.26]
      one(w, w.x + Math.cos(l.h) * k, w.y + Math.sin(l.h) * k, w.z, l.h, 0.2, w.step + k)
    }
    this.leaving = this.leaving.filter((l) => l.t < 1)
    if (this.turn % 300 === 0) {
      const on = new Set(sim.feet.list)
      for (const w of this.born.keys()) {
        if (!on.has(w)) {
          this.born.delete(w)
        }
      }
    }
    for (const s of this.sites) {
      if (s.g.visible) {
        this.mend(s, view)
      }
    }
    for (const r of this.rinks) {
      for (const q of r.skaters) {
        const d = seen(view, q.x, q.y, q.on.z + 0.2, 0.3, 9)
        if (d < 0 || d > 150 || q.size === 0) {
          continue
        }
        let who = this.skaters.get(q)
        if (!who) {
          this.skaters.set(q, (who = Someone.of(q.id, skater(q.id, q.hue, q.tall < 0.85), q.tall)))
        }
        who.busy(dt, time, q.act === 'down' ? 'fell' : q.act === 'spin' ? 'twirl' : 'glide')
        folk.put(who, q.x, q.y, q.on.z + 0.004, q.a, d, Math.min(q.size, thereness(d, 150)))
      }
      for (const [i, q] of r.fishers.entries()) {
        const d = seen(view, q.x, q.y, q.on.z + 0.2, 0.3, 9)
        if (d < 0 || d > 150 || q.size === 0) {
          continue
        }
        let who = this.skaters.get(q)
        if (!who) {
          const id = 15000 + i * 3 + Math.floor(q.seed * 900) * 31
          this.skaters.set(q, (who = Someone.of(id, skater(id, ['#3f6a5a', '#7d4a4a', '#33415a'][i % 3]!, false), 1)))
        }
        who.busy(dt, time, 'sit')
        folk.put(
          who,
          q.x + Math.cos(q.a) * 0.014,
          q.y + Math.sin(q.a) * 0.014,
          q.on.z + 0.004,
          q.a,
          d,
          Math.min(q.size, thereness(d, 150)),
        )
      }
      for (const [i, q] of r.smoothers.entries()) {
        const d = seen(view, q.x, q.y, q.on.z + 0.3, 0.3, 9)
        if (d < 0 || d > 150 || q.size < 0.98) {
          continue
        }
        let who = this.skaters.get(q)
        if (!who) {
          const id = 16000 + i * 3 + Math.floor(q.seed * 900) * 31
          this.skaters.set(q, (who = Someone.of(id, skater(id, '#2f6fb0', false), 1)))
        }
        who.busy(dt, time, 'sit')
        folk.put(
          who,
          q.x + Math.cos(q.a) * r.seat.x,
          q.y + Math.sin(q.a) * r.seat.x,
          q.on.z + r.seat.z - 0.16 * who.high,
          q.a,
          d,
          thereness(d, 150),
        )
      }
    }
    for (const { who, at } of this.wet) {
      const d = seen(view, at.x, at.y, at.z, 0.3, 9)
      if (d < 0 || d > 120 || at.there < 0.02) {
        continue
      }
      who.busy(dt, time, at.does)
      const [f, down] = at.does === 'swim' ? [-0.16, 0.1] : [0.034, 0.05]
      folk.put(
        who,
        at.x + Math.cos(at.a) * f,
        at.y + Math.sin(at.a) * f,
        at.z - down,
        at.a,
        d,
        Math.min(at.there, thereness(d, 120)),
      )
    }
    for (const q of this.posted) {
      const d = seen(view, q.x, q.y, q.z + 0.2, 0.3, 9)
      if (
        d < 0 ||
        d > 140 ||
        (q.day !== undefined && q.day !== 0 && (clock < 8.5 + q.day || clock > 20 + q.day * 2.5))
      ) {
        continue
      }
      q.who.go(dt, time, q.step ?? 0, q.v ?? 0, q.h, q.does, q.walk ?? 'walk')
      folk.put(q.who, q.x, q.y, q.z, q.h, d, thereness(d, 140))
    }
    this.dogs.done(view.shade)
    folk.done(view.shade)
    this.brollies.count = brollies
    this.brollies.visible = brollies > 0
    if (brollies !== 0) {
      this.brollies.instanceMatrix.needsUpdate = this.brollies.geometry.getAttribute('aFade').needsUpdate = true
    }
    for (const q of this.hats.values()) {
      q.mesh.count = q.n
      q.mesh.visible = q.n > 0
      if (q.n !== 0) {
        q.mesh.instanceMatrix.needsUpdate =
          must(q.mesh.instanceColor, 'instanceColor').needsUpdate =
          q.mesh.geometry.getAttribute('aFade').needsUpdate =
            true
      }
      q.n = 0
    }
    this.push(view)
  }
  /** Bicycles being pushed to or from the kerb. */
  private readonly pushed: Array<{ m: Matrix4; d: number }> = []
  private pushing: Lot | null = null
  private push(view: View) {
    if (this.pushed.length === 0 && !this.pushing) {
      return
    }
    this.pushing ??= new Lot(bikeGeometry(), bikeGeometry(), this.walker, 'aGait', Infinity, this.group, 16)
    for (const [i, { m, d }] of this.pushed.entries()) {
      this.pushing.put(d, m, c_.set(PAINTS[(i * 2) % PAINTS.length]!), 0, 0, 0, -1)
    }
    this.pushed.length = 0
    this.pushing.done(view.shade)
  }
  /** The ball goes round whoever is playing. */
  private play(view: View) {
    const b = this.balls
    if (!b) {
      return
    }
    let n = 0
    for (const id of b.at) {
      const s = this.sim.spots[id]!
      const k = this.sim.taken[id]
      if ((k ?? 0) === 0) {
        continue
      }
      const r = 1.7 * this.sim.M
      const t = view.time * 0.8 + id
      const [i, f] = [Math.floor(t), t % 1]
      const [a0, a1] = [
        ((i % Math.max(2, s.seats)) / Math.max(2, s.seats)) * 6.283 + id,
        (((i + 1) % Math.max(2, s.seats)) / Math.max(2, s.seats)) * 6.283 + id,
      ]
      const q = r * 0.82
      b.mesh.setMatrixAt(
        n++,
        m_.compose(
          p_.set(
            s.x + (Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * q,
            s.y + (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * q,
            s.z + 0.04 + Math.sin(f * Math.PI) * 0.22,
          ),
          q_.setFromAxisAngle(X, view.time * 3),
          ONE,
        ),
      )
    }
    b.mesh.count = n
    b.mesh.visible = n > 0
    if (n !== 0) {
      b.mesh.instanceMatrix.needsUpdate = true
    }
  }
  private signals(view: View) {
    const { bulbs, green, sim } = this
    if (
      !bulbs ||
      view.camera.position.distanceTo(must(bulbs.boundingSphere, 'boundingSphere').center) >
        must(bulbs.boundingSphere, 'boundingSphere').radius + 150
    ) {
      return
    }
    const glow = 1 + view.night * 1.4
    this.heads.forEach((h, i) => {
      const l = sim.net.lanes[h.lane]!
      const c = Math.min(...l.next.map((t) => sim.cars.light(t)))
      must(bulbs.instanceColor, 'instanceColor').setXYZ(
        i * 3,
        c === 2 ? 1.6 * glow : 0.05,
        c === 2 ? 0.05 : 0.005,
        0.005,
      )
      must(bulbs.instanceColor, 'instanceColor').setXYZ(
        i * 3 + 1,
        c === 1 ? 1.5 * glow : 0.05,
        c === 1 ? 0.7 * glow : 0.025,
        0.005,
      )
      must(bulbs.instanceColor, 'instanceColor').setXYZ(
        i * 3 + 2,
        0.005,
        c === 0 ? 1.4 * glow : 0.045,
        c === 0 ? 0.45 * glow : 0.015,
      )
    })
    must(bulbs.instanceColor, 'instanceColor').needsUpdate = true
    if (!green) {
      return
    }
    this.crossings.forEach((c, i) => {
      const go = sim.cars.walkLight(c.walk, c.junction)
      must(green.instanceColor, 'instanceColor').setXYZ(
        i,
        go !== 0 ? 0.02 : 1.3 * glow,
        go !== 0 ? 1.2 * glow : 0.04,
        go !== 0 ? 0.35 * glow : 0.02,
      )
    })
    must(green.instanceColor, 'instanceColor').needsUpdate = true
  }
  private slice = 0
  /** Lamps on where somebody is in and awake. A few buildings a frame. */
  private windows() {
    // Only the biggest town has its houses in the register of lamps.
    if (!this.lit) {
      return
    }
    const { sim } = this
    const n = sim.map.buildings.length
    for (let k = 0; k < 6 && k < n; k++) {
      const i = this.slice++ % n
      const b = sim.map.buildings[i]!
      const q =
        b.use === 'home'
          ? sim.awake[i]! / Math.max(1, this.residents[i]!)
          : (sim.inside[i] ?? 0) !== 0
            ? 0.35 + 0.65 * Math.min(1, sim.inside[i]! / Math.max(4, b.room * 0.5))
            : 0.03
      setHome(this.u, i, q)
    }
  }

  // -------------------------------------------------------------- trouble

  /** Barriers, a hole, a digger and five in orange around it, for as long as the street is shut. */
  site(at: { lane: number; s: number }, seconds: number) {
    const { sim } = this
    const l = sim.net.lanes[at.lane]!
    l.t.at(Math.min(l.t.length - 0.4, Math.max(0.4, at.s)), o_)
    const [x, y] = [o_.x - o_.dy * l.lane.width * 0.5, o_.y + o_.dx * l.lane.width * 0.5]
    if (this.sites.some((s) => s.g.visible && Math.hypot(s.x - x, s.y - y) < 6)) {
      return
    }
    let s = this.sites.find((q) => !q.g.visible)
    if (!s) {
      const list: Parameters<typeof boxes>[0] = []
      for (const k of [-1, 1]) {
        for (let i = -2; i <= 2; i++) {
          list.push([k * 2.1, i * 0.24, 0.2, 0.05, 0.24, 0.16, i % 2 !== 0 ? '#f4f0e6' : '#d8432f'])
        }
        list.push(
          [k * 2.1, 0.5, 0, 0.05, 0.05, 0.36, '#4d545e'],
          [k * 2.1, -0.5, 0, 0.05, 0.05, 0.36, '#4d545e'],
          [k * 2.1, 0.5, 0.38, 0.09, 0.09, 0.09, '#ffb02e', 2.4],
          [k * 2.1, -0.5, 0.38, 0.09, 0.09, 0.09, '#ffb02e', 2.4],
        )
        for (let i = 0; i < 4; i++) {
          list.push(
            [k * (1.6 - i * 0.32), 0.62, 0, 0.12, 0.12, 0.05, '#2b2e35'],
            [k * (1.6 - i * 0.32), 0.62, 0.05, 0.07, 0.07, 0.17, '#ff7a1a'],
          )
        }
      }
      // The hole, the heap and the digger. One of them is necessary.
      list.push(
        [0, 0, 0, 1.5, 0.7, 0.02, '#2a2622'],
        [0.7, -0.35, 0, 0.6, 0.5, 0.2, '#8a7256'],
        [0.75, -0.3, 0.18, 0.34, 0.3, 0.12, '#9b8262'],
      )
      list.push(
        [-1, 0.1, 0.05, 0.6, 0.42, 0.14, '#2b2e35'],
        [-1, 0.1, 0.19, 0.5, 0.4, 0.2, '#f0b429'],
        [-1.05, 0.1, 0.39, 0.26, 0.3, 0.2, '#3a4552'],
        [-0.6, 0.1, 0.4, 0.5, 0.08, 0.09, '#f0b429'],
        [-0.36, 0.1, 0.14, 0.08, 0.08, 0.3, '#f0b429'],
        [-0.32, 0.1, 0.04, 0.18, 0.2, 0.14, '#5b6770'],
      )
      const g = new Group()
      const m = new Mesh(boxes(list), this.mover)
      m.castShadow = true
      const crew = [0, 1, 2, 3, 4].map((q) => {
        const l = byTag(q % 4 === 3 ? 'site she' : 'site he')
        const id = 9000 + this.sites.length * 10 + q
        const a: Dressee = {
          id,
          age: 30 + q * 6,
          role: 'worker',
          title: 'engineer',
          now: { what: 'work' },
          trip: null,
        }
        const r = roleOf(a, null, null, 'site')
        return new Someone(
          id,
          l[0]!,
          { ...r.ink, hat: q === 4 ? '#f4f0e6' : '#f0c030', over: '#ff7a1a' },
          0.96 + 0.08 * hash(id, 41),
        )
      })
      g.add(m)
      this.group.add(g)
      s = { g, crew, until: 0, x, y, z: o_.z }
      this.sites.push(s)
    }
    Object.assign(s, { x, y, z: o_.z, until: sim.time + seconds })
    s.g.position.set(x, y, o_.z + 0.03)
    s.g.rotation.z = Math.atan2(o_.dy, o_.dx)
    s.g.visible = true
  }
  /** Everybody who has been posted, in the order they were. */
  posted: Array<Posted> = []
  private readonly rinks: Array<Rink> = []
  private readonly skaters = new WeakMap<Skater | Fixture, Someone>()
  /** Whoever is on the ice. */
  freeze(r: Rink) {
    this.rinks.push(r)
  }
  private readonly wet: Array<{ who: Someone; at: Afloat['bathers'][0] }> = []
  /** Whoever is in the water. */
  bathe(list: Afloat['bathers']) {
    for (const at of list) {
      const id = 14000 + this.wet.length * 7
      this.wet.push({ at, who: Someone.of(id, bather(id, at.hue), 1) })
    }
  }
  /** Whoever belongs to a place: on the stands, at a stall, round a fire. */
  invite(list: Array<Idler>) {
    for (const q of list) {
      const id = 12000 + this.posted.length
      const a: Dressee = {
        id,
        age: 20 + hash(id, 43) * 40,
        role: 'worker',
        title: '',
        now: { what: 'home' },
        trip: null,
      }
      // Where it snows they have a coat on.
      const own = this.world ? outfitAt(this.world, id, q.x, q.y, q.z) : null
      const r = roleOf(a, /Bobble|Fur/.test(own?.hat?.name ?? '') ? own : null, null, 'walk')
      const who = new Someone(
        id,
        q.legs ? byTag('he')[0]! : r.cast,
        { ...r.ink, top: q.shirt, ...(q.legs && { legs: q.legs }), ...(q.skin && { skin: q.skin }) },
        q.size * (0.95 + 0.1 * hash(id, 41)),
      )
      const luck = hash(id, 47)
      const does: Move =
        q.does === 'sit'
          ? luck < 0.2
            ? 'fan'
            : 'sit'
          : q.does === 'cheer'
            ? luck < 0.3
              ? 'wave'
              : 'cheer'
            : luck < 0.35
              ? 'talk'
              : luck < 0.7
                ? 'stand'
                : 'wait'
      const [f = 0, down = 0] = q.does === 'sit' ? [0.024, 0.4 * who.high] : [0, 0]
      this.posted.push({
        who,
        x: q.x + Math.cos(q.h) * f,
        y: q.y + Math.sin(q.h) * f,
        z: q.z - down,
        h: q.h,
        does,
        day: q.day ? 0.01 + luck : undefined,
      })
    }
  }
  /** Somebody who is always in the same place, and always busy with the same thing. */
  private guests = 30000
  /** More people for a while: what they do is one of `Move`. What comes back sends them home again. `who`: a tag of casts.ts ('he', 'she', 'kid'), else anybody. */
  gather(
    list: Array<{
      x: number
      y: number
      z: number
      h: number
      does: Move
      who?: string | undefined
      ink?: Partial<Palette> | undefined
    }>,
  ) {
    return this.march(list).home
  }
  /** `gather` for people who go somewhere: gives back the people themselves. Move `x`, `y`, `z`, `h` every frame and say `v` (how fast, units a second) and `step` (how far they have walked in all), and their feet keep time. `cast` picks a look from casts.ts, `tall` is their size. */
  march(
    list: Array<{
      x: number
      y: number
      z: number
      h: number
      does: Move
      who?: string | undefined
      ink?: Partial<Palette> | undefined
      cast?: number | undefined
      tall?: number | undefined
    }>,
  ) {
    const mine: Array<Posted> = list.map((q) => {
      const id = this.guests++
      const a: Dressee = {
        id,
        age: 20 + hash(id, 43) * 40,
        role: 'worker',
        title: '',
        now: { what: 'home' },
        trip: null,
      }
      const own = this.world ? outfitAt(this.world, id, q.x, q.y, q.z) : null
      const r = roleOf(a, /Bobble|Fur/.test(own?.hat?.name ?? '') ? own : null, null, 'walk')
      return {
        who: new Someone(id, q.cast ?? (q.who ? byTag(q.who)[0]! : r.cast), { ...r.ink, ...q.ink }, q.tall ?? 1),
        x: q.x,
        y: q.y,
        z: q.z,
        h: q.h,
        does: q.does,
      }
    })
    this.posted.push(...mine)
    return {
      list: mine,
      home: () => {
        const gone = new Set<unknown>(mine)
        this.posted = this.posted.filter((q) => !gone.has(q))
      },
    }
  }
  post(tag: string, id: number, ink: Partial<Palette>, does: Move, x: number, y: number, z: number, h: number) {
    const a: Dressee = { id, age: 52, role: 'worker', title: 'engineer', now: { what: 'work' }, trip: null }
    this.posted.push({
      who: new Someone(id, byTag(tag)[0]!, { ...roleOf(a, null, null, 'site').ink, ...ink }, 1),
      x,
      y,
      z,
      h,
      does,
    })
  }
  private mend(s: Living['sites'][0], view: View) {
    if (s.until < this.sim.time) {
      s.g.visible = false
      return
    }
    const a = s.g.rotation.z
    const [c, n] = [Math.cos(a), Math.sin(a)]
    // One digs, two talk, one has a call to make, one is in charge.
    const spots: Array<[number, number, number, Move]> = [
      [-0.55, -0.42, 1.4, 'dig'],
      [0.1, 0.48, -1.6, 'talk'],
      [0.35, 0.46, -2.6, 'talk'],
      [0.2, -0.62, 1.7, 'phone'],
      [1.3, 0.1, 3.1, 'think'],
    ]
    spots.forEach(([x, y, h, does], i) => {
      const at = p_.set(s.x + x * c - y * n, s.y + x * n + y * c, s.g.position.z)
      const d = seen(view, at.x, at.y, at.z + 0.2, 0.3, 9)
      if (d < 0 || d > 140) {
        return
      }
      s.crew[i]!.go(view.dt, view.time, 0, 0, a + h, does, 'walk')
      this.folk.put(s.crew[i]!, at.x, at.y, at.z, a + h, d, thereness(d, 140))
    })
  }

  // -------------------------------------------------------------- finding them

  /** Where somebody is in this frame, waist high. */
  position(a: Agent, alpha: number, out: Vector3) {
    if (a.w && !a.w.gone) {
      const w = a.w
      return out.set(w.px + (w.x - w.px) * alpha, w.py + (w.y - w.py) * alpha, w.pz + (w.z - w.pz) * alpha + 0.2)
    }
    if (a.on && a.on.kind !== 'train') {
      Wheels.at(a.on.v, alpha, here)
      return out.set(here.x, here.y, here.z + 0.25)
    }
    this.sim.position(a, out)
    out.z += 0.35
    return out
  }
  /** Which way they look, or nothing to go by. */
  heading(a: Agent) {
    if (a.w) {
      return a.w.h
    }
    if (a.on && a.on.kind !== 'train') {
      return a.on.v.h
    }
    return a.at >= 0 ? this.sim.facing(a.at) + Math.PI : null
  }
  dispose() {
    this.walker.dispose()
    this.folk.dispose()
  }
}
/** Children are smaller, and nobody is quite the same height. */
const size = (a: Agent) => (a.age < 17 ? 0.6 + 0.36 * (a.age / 17) : 0.94 + 0.12 * hash(a.id, 41))
