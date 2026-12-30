/** Everything that lives on the part, in one place: the town, its people and weather, picking and following, driven once a frame. Building it is in raising.ts and the disasters are in disasters.ts. */
import { must, or } from '../../../core/must'
import { paintOf } from '../biomes/kits/locals'
import {
  type BufferGeometry,
  type Mesh,
  type MeshStandardMaterial,
  Color,
  Group,
  InstancedMesh,
  type Object3D,
  PerspectiveCamera,
  type Ray,
  Scene,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { ParticlePool } from '../../../core/Particles'
import type { Part } from '../../../core/part'
import { raycast } from '../../../core/surface'
import { Ambience } from '../ui/audio'
import { hasGeometry } from './drawn'
import { building, gossip, person, vehicle } from '../ui/asking'
import type { Level, Spot } from '../plan/build'
import type { P2 } from '../streets/grid'
import type { Fleet } from '../render/fleet'
import type { GroundUniforms } from '../ground/ground'
import { HITS, makeUniforms } from '../render/shaders'
import { Lods } from '../render/lods'
import type { fallMesh } from '../water'
import { Sea } from '../water'
import type { Afloat } from './afloat'
import type { Being, Herd } from '../biomes/animals/mind'
import type { Wildlife } from './wildlife'
import type { Hangers, Machines, Trains, Actor } from './life'
import type { Live } from '../motes/live'
import type { Motes } from '../motes/motes'
import { atOnce, type Steps } from '../plan/pace'
import type { Plan } from '../plan/plan'
import { type Lens as Clear, perspective, spring } from '../ui/lens'
import { linked, reached } from '../../../core/chip'
import { spare } from '../../../core/spare'
import type { Look as Lens } from '../render/post'
import { type Track, trackOf } from '../ui/track'
import { Shades } from '../render/shadows'
import { Sky } from '../render/sky'
import { CLIMATE, hourFor, type Weather } from '../sky/weather'
import type { Streets } from '../sky/streets'
import type { Ways } from '../sky/ways'
import type { Traffic, Flyer } from '../sky/traffic'
import { type Living, type View as Look, Wheels } from './living'
import { aim, inSight } from './sight'
import type { Vehicle } from '../sim/cars'
import { isChurch } from '../sim/days'
import type { Spans } from '../bridges/run'
import type { High } from '../sim/high'
import type { Sim, Agent } from '../sim/sim'
import { TRAIN } from '../sim/transit'
import type { Signs } from '../ui/signs'
import type { Stories } from '../ui/stories'
import { FINDS } from '../ui/stories'
import { Forest } from '../trees/forest'
import type { Visit } from './visits'
import type { Shows } from '../shows'
import { bare, type Card, driver, landmark } from '../ui/words'
import { start, runDisasters } from './disasters'
import { disposeTree, pickOne } from './raising'

const p_ = new Vector3()
const v_ = new Vector3()

export type Disaster = 'mill' | 'flood' | 'banana' | 'ufo' | 'rocket' | 'fireworks' | 'mug' | 'probe'
export interface Followed {
  position: () => { p: Vector3; dir: Vector3 }
  distance: number
  /** Which way is up over there. */
  up?: Vector3 | undefined
  /** You could drive it yourself, from right where it is now. */
  wheel?: (() => Wheel) | undefined
  /** How far to swing out, so the city is in the picture behind. */
  outside?: number | undefined
  /** How high over it, for each unit away: 0.55 if nobody says. */
  rise?: number | undefined
  /** It landed, or flew away. */
  gone?: (() => boolean) | undefined
  /** On rails: where the camera goes is known beforehand. */
  track?: ((lens: Clear, zoom: number, eye: Vector3, target: Vector3, dt: number) => void) | undefined
}
export interface Picked {
  flies?: boolean | undefined
  card: Card
  at: Vector3
  follow?: Followed | undefined
  /** Only metal there. */
  bare?: boolean | undefined
  /** Something hidden that you just found. */
  find?: string | undefined
  /** Somebody on more legs than two, or on wings. */
  animal?: boolean | undefined
  /** Something you can take the wheel of. */
  wheel?: Wheel | undefined
}
export interface Wheel {
  kind: Vehicle['kind'] | 'boat' | 'train'
  p: Vector3
  h: number
  color?: string | undefined
  v?: Vehicle | undefined
  /** A local one, with a shape of its own. */ own?: { name: string; near: () => BufferGeometry } | undefined
}

/** A block in the way of the camera: its foot, its height, half its sides, which way it is turned. */
interface Solid {
  x: number
  y: number
  z: number
  h: number
  c: number
  s: number
  a: number
  b: number
}

/** Everything that lives on the part. Plain three.js, driven once a frame. */
/** A place's description without the size it is given at the end: ", 12 mm wide, 3 mm deep". */
const withoutSize = (what: string) => {
  for (let i = what.indexOf(', '); i >= 0; i = what.indexOf(', ', i + 1)) {
    const mm = what.indexOf('mm', i + 2)
    if (mm >= 0 && what.includes('deep', mm + 2)) {
      return what.slice(0, i)
    }
  }
  return what
}

/** Whatever has the same of these has the same shader. */
const shaderOf = (o: Mesh) =>
  `${[o.material]
    .flat()
    .map((m) => m.uuid)
    .join()} ${Number(o instanceof InstancedMesh)} ${Number(o instanceof InstancedMesh && o.instanceColor !== null)} ${Object.keys(o.geometry.attributes).join()}`

/** Shaders do not care where it looks from. */
const EYE = new PerspectiveCamera()

export class World {
  /** How many pixels high it is drawn; the canvas can be higher. */
  tall = 0
  root = new Group()
  u = makeUniforms()
  sky: Sky
  shades: Shades
  readonly sea = new Sea(this.u)
  readonly part: Part
  top: Level
  stories!: Stories
  lods = new Lods()
  forest = new Forest(this.u)
  found = new Set<string>()
  /** The town's clock. Set it and everybody is where they would be at that hour. */
  clock = 17.2
  private jump = 0
  /** Everybody on their way to where they are at the new hour. Until then they stay in the picture as they were. */
  private moving: Steps | null = null
  get hour() {
    return this.clock
  }
  set hour(h: number) {
    this.clock = ((h % 24) + 24) % 24
    this.jump = 0.22
  }
  private *move(): Steps {
    for (const t of this.towns) {
      yield* t.sim.wake(this.clock, 30)
    }
  }
  /** Whoever asks for people now gets them now. */
  private arrive() {
    if (this.moving) {
      atOnce(this.moving)
    }
    this.moving = null
  }
  playing = true
  /** Times as fast: more steps, never bigger ones. */
  speed = 1
  /** The weather, by place: `air.at(x, y)` says what it is like there. See sky/weather.ts. */
  get air() {
    return this.sky.weather
  }
  time = 0
  shake = 0
  stats: Record<string, unknown> = {}
  onNews: (text: string) => void = () => {}
  sound = new Ambience()
  trains: Trains | null = null
  hangers!: Hangers
  traffic!: Traffic
  streets!: Streets
  ways!: Ways
  /** The biggest town and everybody in it, and any others on this part. */
  sim!: Sim
  towns: Array<Living> = []
  /** What you are about to drive. */
  wheel: Wheel | null = null
  high!: High
  /** What opens, sways and turns on the bridges. */
  spans: Array<Spans> = []
  passing!: Wheels
  private late = 0
  alpha = 0
  /** What is standing on the city, and where to look at it. */
  visits: Partial<Record<'mug' | 'probe', { v: Visit; see: { target: Vector3; distance: number } }>> = {}
  /** Parades, parties, visitors: see shows/. */
  shows!: Shows
  actors: Array<Actor> = []
  readonly afloat: Array<Afloat> = []
  /** Which falls are ice. */
  frozen = new Map<Level, ReturnType<typeof fallMesh>['ice']>()
  readonly wilds: Array<Wildlife> = []
  signs!: Signs
  machines: Array<Machines> = []
  /** Everything small in the air, and who throws it there. */
  motes!: Motes
  live!: Live
  jets?: { mesh: InstancedMesh; light: { value: Color } } | undefined

  eye = new Vector3()
  bits = new ParticlePool(1400)
  glow!: GroundUniforms
  flood!: Mesh
  floodLevel = -999
  /** Every cell it gets to. */
  wet: Array<number> = []
  floodDeep = 4.4
  floodState: { t: number } | null = null
  duck!: Group
  mill: { g: Group; t: number; a: P2; b: P2 } | null = null
  /** Big things the street lamps should catch at night. */
  lit: Array<[MeshStandardMaterial, number]> = []
  banana: { model: Object3D | null; t: number; at: Vector3; slot: number; gone: boolean; turn: number } | null = null
  bananaModel: Object3D | null = null
  ufo: {
    g: Group
    /** How much of the beam is on. */
    on: { value: number }
    state: 'away' | 'come' | 'beam' | 'leave'
    t: number
    at: Vector3
    job: 'cow' | 'banana'
    cow: number
  } | null = null
  ufoClock = 55
  private slot = 0
  panic = 0
  private newsClock = 6
  private frame = 0
  readonly plan: Plan
  constructor(plan: Plan, hour = 17.2) {
    this.plan = plan
    this.clock = hour
    this.part = plan.part
    this.top = plan.levels[0]!
    this.sky = new Sky(this.u)
    this.sky.begin(this.top.biomes, this.part.min, this.part.max, plan.seed)
    this.shades = new Shades(this.u, this.part.center, this.part.size)
  }

  get population() {
    return this.towns.reduce((n, t) => n + t.sim.people.length, 0)
  }
  /** How cold it is there on an ordinary day. */
  climate(l: Level, x: number, y: number, z: number) {
    return CLIMATE[l.biomes.zones.length !== 0 ? l.biomes.at(x, y, z) : 'downtown'][0]
  }

  // -------------------------------------------------------------- disasters

  hit(x: number, y: number, z: number, r: number) {
    const i = this.slot
    this.slot = (this.slot + 1) % HITS
    this.u.uHit.value[i]!.set(x, y, z, 0)
    this.u.uHitR.value[i] = r
    this.live.mend(x, y, z, r)
    for (const v of this.high.cars.list) {
      if (v.state === 'lane' && Math.hypot(v.x - x, v.y - y) < r && Math.abs(v.z - z) < 8) {
        v.thrown = this.high.time + 3.4
      }
    }
    for (const t of this.towns) {
      const at = t.sim.trouble(x, y, z, r, 38)
      if (!at) {
        continue
      }
      t.site(at, 38)
      const road = t.sim.map.roads?.find((q) => q.id === t.sim.net.lanes[at.lane]!.lane.road)
      if (road && r > 2) {
        this.say(`${road.name} shut. Follow the detour; the detour also does not know.`)
      }
    }
    return i
  }
  debris(p: Vector3, n: number, speed: number, colors: Array<string>, size = 0.4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283
      const s = Math.random() * speed
      v_.set(Math.cos(a) * s, Math.sin(a) * s, (0.5 + Math.random()) * speed * 0.9)
      this.bits.emit(p, v_, colors[Math.floor(Math.random() * colors.length)]!, {
        life: 0.9 + Math.random() * 1.6,
        size: size * (0.4 + Math.random()),
        gravity: p_.set(0, 0, -34),
      })
    }
  }

  /** Weather to order, or null for whatever comes. The hour to go to if it cannot be seen at this one. */
  pickWeather(kind: Weather['picked']) {
    this.air.pick(kind)
    const at = kind && hourFor(kind, this.hour)
    if (at === null) {
      return null
    }
    return (this.hour = at)
  }
  /** The city noticed something you did. */
  react(what: string) {
    const text = this.stories.react(what, this.time)
    if (text) {
      this.say(text)
    }
  }
  tell(text: string) {
    this.say(text)
  }
  /** Real news stays up for a while; the ticker waits. */
  say(text: string) {
    this.newsClock = 11
    this.onNews(text)
  }

  /** Start something. Returns where to look, if anywhere. */
  cause(kind: Disaster) {
    const at = start(this, kind)
    if (at && kind !== 'rocket') {
      this.traffic.alarm(at.target.x, at.target.y, at.target.z - 3)
    }
    return at
  }

  bananaZ = 0
  bananas = 0
  millZ = 0
  fleets: Array<Fleet> = []
  later: Array<{ t: number; run: () => void }> = []

  // -------------------------------------------------------------- every frame

  update(delta: number, camera: Object3D, focus: Vector3, gl: WebGLRenderer, scene: Scene) {
    const dt = Math.min(delta, 0.05)
    this.time += dt
    const { u, time } = this
    u.uTime.value = time
    u.uGrow.value = Math.min(9, u.uGrow.value + dt * 1.05)
    u.uBusy.value = u.uGrow.value < 8.9 || u.uHit.value.some((h) => h.w >= 0) ? 1 : 0
    // The clock was moved: once it is let go of, everybody is put where they would be then.
    if (this.jump > 0) {
      this.jump -= dt
      if (this.jump <= 0) {
        this.moving = this.move()
        this.late = 0
      }
    } else if (this.moving) {
      // A little each frame: nobody notices a third of a second, everybody notices a frozen picture.
      const until = performance.now() + spare(6, 2)
      while (this.moving && performance.now() < until) {
        if (this.moving.next().done) {
          this.moving = null
        }
      }
    } else if (this.playing) {
      this.late += dt * this.speed
      for (let n = 0; this.late >= 0.1; n++) {
        this.late -= 0.1
        // Too much for this frame: lose the time rather than the frames.
        if (n > 3) {
          this.late = 0
          break
        }
        for (const t of this.towns) {
          t.sim.step(0.1)
        }
        this.high.step(0.1, this.inView)
      }
      this.clock = this.sim.hour
    }
    this.alpha = Math.min(1, this.late / 0.1)
    this.panic = Math.max(0, this.panic - dt * 0.12)
    u.uPanic.value += (Math.min(1, this.panic * 1.5) - u.uPanic.value) * Math.min(1, dt * 4)
    u.uWalk.value += dt * (1 + u.uPanic.value * 4.5)
    this.shake = Math.max(0, this.shake - dt * 2.4)
    this.sound.roarLevel = Math.max(0, this.sound.roarLevel - dt * 0.22)

    const distance = camera.position.distanceTo(focus)
    const span = this.part.size.length()
    const off = Math.min(1, Math.max(0, (camera.position.distanceTo(this.part.center) / span - 0.42) / 0.3))
    this.sky.far = off * off * (3 - 2 * off)
    this.sky.set(this.hour)
    this.sky.blow(gl, dt, this.playing ? dt * Math.min(4, this.speed) : 0, camera.position, focus)
    this.sky.updateEnv(gl, scene)
    this.motes.shine(dt)
    this.sea.update(gl, this.playing ? dt * Math.min(2, this.speed) : 0, camera.position, focus, this.air.mean.temp)
    u.uEye.value.copy(camera.position)
    this.eye.copy(camera.position)
    u.uPixel.value =
      (2 * Math.tan((perspective(camera).fov * Math.PI) / 360)) / (this.tall !== 0 ? this.tall : gl.domElement.height)
    scene.environmentIntensity = 0.3 + 0.45 * (1 - u.uNight.value)
    const night = u.uNight.value

    this.lods.update(camera.position, u.uNight.value)
    this.forest.update(perspective(camera))
    // The sharp shadows cover a ball that holds what the camera sees out to twice the focus; the wide ones, everything.
    this.frame++
    const reach = Math.max(9, distance * 2.1) * 0.68
    const close = 1 - Math.min(1, Math.max(0, (reach - 52) / 26))
    const mid = p_.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(reach).add(camera.position).clone()

    const look: Look = {
      camera,
      alpha: this.alpha,
      time,
      dt: this.playing ? dt * Math.min(3, this.speed) : 0,
      night,
      shade: close > 0.3,
      flood: this.floodLevel,
    }
    const h = this.hour
    const { part } = this.air
    // Rain, snow, sand, chips, or a wind that takes your hat: nobody stays in the park or on the beach.
    const foul = part.rain + part.snow * 0.6 + part.dust * 0.8 + part.chips * 0.6 + Math.max(0, part.wind - 0.7) > 0.16
    for (const t of this.towns) {
      t.sim.weather(foul)
      t.sim.cars.panic = u.uPanic.value
      if (!this.moving) {
        t.update(look)
      }
    }
    aim(camera)
    this.high.share = h < 5 ? 0.25 : h < 7 ? 0.25 + (h - 5) * 0.35 : h < 20 ? 0.95 : 0.95 - (h - 20) * 0.17
    this.passing.draw(this.high.cars, { ...look, flood: -999 })
    if (this.trains) {
      this.trains.alpha = this.alpha
    }
    for (const a of this.actors) {
      a.update(this.playing ? dt : 0, time, night)
    }
    this.traffic.update(this.playing ? dt : 0)
    this.streets.update(this.playing ? dt : 0, this.alpha, this.eye)
    this.ways.update(gl, this.playing ? dt : 0, this.air.part.snow)
    for (const f of this.fleets) {
      f.update(perspective(camera))
    }
    this.signs.update(camera.position, this.towns[0]!.wheels.painted, this.passing.painted)
    // Bells when a service starts, and at noon.
    const bell = this.sim.map.buildings.some(isChurch)
      ? h >= 12 && h < 12.1
        ? 12
        : this.sim.weekday() === 6 && h >= 9.85 && h < 10
          ? 10
          : 0
      : 0
    if (bell !== 0 && bell !== this.rang) {
      this.sound.bell()
    }
    this.rang = bell

    runDisasters(this, dt)
    const flame = this.machines[0]!.flame
    const pad = flame && this.top.islands.find((q) => q.kind === 2)
    if (flame && pad) {
      this.live.show.lift(flame, pad.z + 0.2, pad.x, pad.y)
    }
    this.bits.update(dt)
    this.live.update(this.playing ? dt : 0, this.eye, focus)
    if (this.lively) {
      this.shows.here.screen = { gl, scene, camera: perspective(camera) }
      this.shows.update(this.playing ? dt : 0, time, this.eye)
    }
    this.motes.update(dt)

    // Things lit by nothing in particular follow the ambient light.
    const amb = new Color().copy(u.uSunCol.value).multiplyScalar(0.36).add(u.uAmbUp.value)
    this.traffic.light(amb, distance)
    if (this.jets) {
      this.jets.light.value.copy(amb)
    }
    this.shades.update(gl, this.root, this.sky.dir, mid, reach, close, u.uBusy.value > 0, dt)

    this.newsClock -= dt
    if (this.newsClock < 0) {
      this.newsClock = 13
      const talk = Math.random() < 0.42 ? gossip(this.sim) : null
      this.onNews(talk !== null && talk !== '' ? talk : this.stories.headline())
    }
    this.sound.update(dt, Math.max(0, 1 - distance / 150), night, this.air.at(focus.x, focus.y))
  }

  lively = true
  private rang = 0
  private readonly inView = (v: Vehicle) => this.passing.shown.has(v.id) || this.frame === 0 || inSight(v.x, v.y, v.z)
  // -------------------------------------------------------------- clicking

  /** What is under the pointer. Anything solid has something to say; only the sky does not. */
  pick(ray: Ray): Picked | null {
    this.arrive()
    const hit = raycast(this.part, ray.origin.clone(), ray.direction.clone())
    const wall = hit ? hit.distance : Infinity
    const o = new Vector3()
    const d = new Vector3()
    const p = new Vector3()

    // Uninvited guests first: they are big and in the way.
    const guest = this.guest(ray, wall)
    if (guest) {
      return guest
    }

    // The nearest building, as a box in its own side's axes.
    let near: { d: number; spot: Spot; id: number } | null = null
    const boxed = (x: number, y: number, z0: number, r: number, h: number) => {
      let t0 = 0
      let t1 = wall + 0.8
      for (const [a, b, lo, hi] of [
        [o.x, d.x, x - r, x + r],
        [o.y, d.y, y - r, y + r],
        [o.z, d.z, z0 - 0.1, z0 + h],
      ] as const) {
        const u = (lo - a) / (b !== 0 ? b : 1e-9)
        const v = (hi - a) / (b !== 0 ? b : 1e-9)
        t0 = Math.max(t0, Math.min(u, v))
        t1 = Math.min(t1, Math.max(u, v))
      }
      return t0 < t1 ? t0 : -1
    }
    o.copy(ray.origin)
    d.copy(ray.direction)
    this.top.spots.forEach((s, j) => {
      const t = boxed(s.x, s.y, s.z, s.r, s.h)
      if (t >= 0 && (!near || t < near.d)) {
        near = { d: t, spot: s, id: j }
      }
    })
    const b = near as { d: number; spot: Spot; id: number } | null
    const limit = Math.min(wall, b?.d ?? Infinity) + 0.7

    // Hidden things, people and cars are small, so be generous with the ray.
    const picks: Array<() => Picked> = []
    let score = 1
    const small = (at: Vector3, size: number, make: () => Picked) => {
      const t = v_.subVectors(at, ray.origin).dot(ray.direction)
      if (t < 0 || t > limit) {
        return
      }
      const off = Math.sqrt(ray.distanceSqToPoint(at)) / (size + t * 0.004)
      if (off < score) {
        score = off
        picks[0] = make
      }
    }
    const findCard = (id: string, at: Vector3) => () => {
      const f = must(FINDS.find((q) => q.id === id))
      const fresh = !this.found.has(id)
      this.found.add(id)
      if (fresh) {
        this.sound.bell()
      }
      if (fresh) {
        this.stories.foundOne(id, this.found.size, this.finds.length)
      }
      // Gary keeps talking.
      const card: Card =
        id === 'gary' && !fresh
          ? this.stories.tell('gary')
          : {
              icon: f.icon,
              title: f.title,
              sub: fresh ? `${f.sub} · found ${this.found.size} of ${this.finds.length}` : f.sub,
              text: f.text,
            }
      return { card, at, find: id }
    }
    for (const f of this.finds) {
      small(f.at, 0.7, findCard(f.id, f.at))
    }
    const best = picks[0]
    if (best !== undefined) {
      return best()
    }
    for (const t of this.towns) {
      const { sim } = t
      if (limit < 420) {
        for (const w of sim.feet.list) {
          if (!w.gone && w.id >= 0) {
            const at = t.position(sim.people[w.id]!, this.alpha, new Vector3())
            small(at, 0.14, () => this.meet(sim.people[w.id]!, at, t))
          }
        }
      }
      for (const v of sim.cars.list) {
        if (v.state === 'off' || v.z < -900) {
          continue
        }
        const at = new Vector3(v.x, v.y, v.z + 0.18)
        small(at, v.kind === 'bus' ? 0.6 : 0.32, () => {
          const who = v.use === 'private' || v.kind === 'bike' ? sim.people[v.riders[0]!] : null
          const wheel = this.wheelOf(v, t)
          const m = who ? this.meet(who, at, t) : null
          if (m?.follow) {
            m.follow.wheel = () => this.wheelOf(v, t)
          }
          return m
            ? { ...m, wheel }
            : {
                card: { ...vehicle(sim, v), follow: v.state !== 'parked' },
                at,
                follow: this.followCar(v) ?? undefined,
                wheel,
              }
        })
      }
    }
    if (limit < 420) {
      for (const w of this.wilds) {
        for (const h of w.herds) {
          for (const b of h.all) {
            if (b.under < 0.9) {
              const at = new Vector3(b.x, b.y, b.z + h.f.tall / 2)
              small(at, Math.max(0.12, h.f.long * 0.42), () => this.greet(w, b, h))
            }
          }
        }
      }
    }
    if (limit < 420) {
      for (const a of this.afloat) {
        for (const q of a.rink.seen()) {
          small(q.at, q.size, () => q)
        }
      }
    }
    for (const v of this.high.cars.list) {
      if (v.state === 'lane') {
        const at = new Vector3(v.x, v.y, v.z + 0.15)
        small(at, 0.32, () => ({ card: driver(v.id + 5000, v.kind), at, follow: this.followCar(v) ?? undefined }))
      }
    }
    for (const q of this.hangers.shuttles) {
      small(q.p.clone(), 0.8, () => ({
        card: {
          icon: 'subway',
          title: q.name ? 'The Rim-to-Rim Express' : 'The Cross Hole Shuttle',
          sub: q.name ? `Over the ${q.name}, and back` : 'In one side, out the other',
          text: q.name ? 'Two stations, one bridge, no reason.' : 'Mind the gap. The gap is most of it.',
          follow: true,
        },
        at: q.p.clone(),
        follow: { distance: 9, outside: 0.8, position: () => ({ p: q.p, dir: q.d }) },
      }))
    }
    for (const [f, at, size] of this.traffic.seen()) {
      small(at, size, () => must(this.flying(f)))
    }
    if (this.trains) {
      small(this.trains.pos.clone(), 1, () => ({
        card: {
          icon: 'train',
          title: 'The Rim Express',
          sub:
            this.top.stations.length !== 0
              ? `Calling at ${this.top.stations
                  .map((q) => q.name)
                  .join(', ')
                  .replace(/, ([^,]*)$/, ' and $1')}`
              : 'Not stopping',
          text: 'One lap is 2.1 meters. A season ticket is 0.4 mm.',
          follow: true,
          live: () => this.aboard(),
        },
        at: p.copy(must(this.trains, 'trains').pos).clone(),
        wheel: { kind: 'train', p: must(this.trains, 'trains').pos.clone(), h: 0 },
        follow: this.followTrain() ?? undefined,
      }))
    }
    const last = picks[0]
    if (last !== undefined) {
      return last()
    }

    // A building, or failing that the one next to where you clicked.
    let id = b?.id ?? -1
    let spot = b?.spot ?? null
    let at = b ? ray.origin.clone().addScaledVector(ray.direction, b.d) : null
    if (!b && hit) {
      let close = 1.1 + wall * 0.006
      this.top.spots.forEach((s, j) => {
        const q = p.set(s.x, s.y, s.z).distanceTo(hit.point) - s.r
        if (q < close) {
          close = q
          spot = s
          id = j
        }
      })
      at = hit.point
    }
    if (!at) {
      return null
    }
    const times = this.stories.again(id >= 0 ? `s${id}` : 'bare')
    if (id >= 0 && times === 3) {
      this.react('poke')
    }
    if (spot) {
      const name = spot.name ?? 'Unnamed'
      const mark = spot.kind === 'landmark'
      if (mark && name === 'Big Bore') {
        this.sound.bell()
      }
      const house = this.houseOf(spot)
      return {
        card: {
          ...(house >= 0
            ? building(this.sim, house, this.stories, mark ? name : undefined, spot.kind === 'cliff')
            : landmark(name, times)),
          why: this.why(spot),
        },
        at,
      }
    }
    const mm = at.clone().sub(this.part.min).divideScalar(this.part.scale)
    return { card: bare(mm, times), at, bare: true }
  }

  private readonly houses = new Map<Spot, number>()
  /** Which entry of the street map's register a building on the ground is. */
  private houseOf(s: Spot) {
    let k = this.houses.get(s)
    if (k === undefined) {
      const [x, y] = s.door ?? [s.x, s.y]
      let far = s.r + 1
      k = -1
      for (const b of this.sim.map.buildings) {
        if (Math.abs(b.z - s.z) > 1.2) {
          continue
        }
        const d =
          b.name === s.name && s.door
            ? Math.hypot(b.door.x - x, b.door.y - y) * 0.2
            : Math.hypot(b.door.x - x, b.door.y - y) + (s.kind === 'landmark' ? 0 : 0.6)
        if (d < far) {
          far = d
          k = b.id
        }
      }
      this.houses.set(s, k)
    }
    return k
  }
  private aboard() {
    const r = this.sim.transit.rail
    const t = r?.trains[0]
    if (!r || !t) {
      return 'Passing through'
    }
    const next = r.stops.reduce(
      (a, q) => {
        const d = (q.s - t.s + TRAIN * 0.5 * this.sim.M + r.loop) % r.loop
        return d < a.d ? { d, q } : a
      },
      { d: Infinity, q: r.stops[0] },
    )
    return `${t.at >= 0 ? `At ${r.stops[t.at]!.stop.name}` : `Next stop ${next.q?.stop.name ?? 'nowhere'}`}. ${t.riders.length} on board`
  }
  /** Somebody with a name, a home, a job and an opinion. */
  meet(a: Agent, at: Vector3, town = this.towns[0]!): Picked {
    const home = town === this.towns[0] ? this.top.spots.find((s) => this.houseOf(s) === a.home) : undefined
    const place = this.top.places[home?.place ?? -1]
    return {
      card: {
        ...person(town.sim, a, this.stories, this.u.uPanic.value > 0.4),
        why: place
          ? `Address: ${withoutSize(place.what)}. ${pickOne(a.id, ['Calls it cozy.', 'Would not call it cozy.', 'It was on the drawing.', 'The rent is per micron.', 'Swears it is concentric.'])}`
          : undefined,
      },
      at,
      follow: this.followCitizen(a, town),
    }
  }
  /** Nothing built between here and there? */
  sees(p: Vector3, q: Vector3, spare = 0.15) {
    const all = (this.solid ??= this.solids())
    const [dx, dy, dz] = [q.x - p.x, q.y - p.y, q.z - p.z]
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3))
    const seen = new Set<Solid>()
    for (let i = 0; i <= steps; i++) {
      const [x, y] = [p.x + (dx * i) / steps, p.y + (dy * i) / steps]
      for (let u = -1; u <= 1; u++) {
        for (let v = -1; v <= 1; v++) {
          for (const b of all.get((Math.floor(x / 4) + u) * 10007 + Math.floor(y / 4) + v) ?? []) {
            if (seen.has(b)) {
              continue
            }
            seen.add(b)
            // Where the line goes in and comes out, in the block's own axes.
            let [t0, t1] = [0, 1]
            let within = true
            for (const [o, d, lo, hi] of [
              [(p.x - b.x) * b.c + (p.y - b.y) * b.s, dx * b.c + dy * b.s, -b.a - spare, b.a + spare],
              [(p.y - b.y) * b.c - (p.x - b.x) * b.s, dy * b.c - dx * b.s, -b.b - spare, b.b + spare],
              [p.z - b.z, dz, 0, b.h + spare],
            ] as const) {
              if (o < lo + spare || o > hi - spare) {
                within = false
              }
              if (Math.abs(d) < 1e-9) {
                if (o < lo || o > hi) {
                  t1 = -1
                }
                continue
              }
              t0 = Math.max(t0, Math.min((lo - o) / d, (hi - o) / d))
              t1 = Math.min(t1, Math.max((lo - o) / d, (hi - o) / d))
            }
            // Whoever stands at a wall, or in a doorway, is not hidden by it.
            if (!within && t0 < t1 && t1 > (spare + 0.2) / or(Math.hypot(dx, dy, dz), 1)) {
              return false
            }
          }
        }
      }
    }
    return !raycast(this.part, p.clone().setZ(p.z + 0.3), q.clone().sub(p).normalize(), p.distanceTo(q))
  }
  private solid: Map<number, Array<Solid>> | null = null
  /** Every house, silo and tree as a box on the ground, by place. Made when somebody is first followed. */
  private solids() {
    const all = new Map<number, Array<Solid>>()
    const known = new Set<string>()
    this.root.traverse((o) => {
      if (!(o instanceof InstancedMesh) || !/^[a-z]+[0-3]$/.test(o.name) || o.name.startsWith('pool')) {
        return
      }
      const thin = /^(leaf|oak|poplar|fir|palm|ball|cone)/.test(o.name)
        ? 0.36
        : /^(dome|cyl|tube|drum)/.test(o.name)
          ? 0.45
          : 0.5
      const m = o.instanceMatrix.array
      for (let i = 0; i < o.count * 16; i += 16) {
        const [w, d, h] = [Math.hypot(m[i]!, m[i + 1]!), Math.hypot(m[i + 4]!, m[i + 5]!), m[i + 10]!]
        if (h < 0.6 || Math.min(w, d) < 0.45) {
          continue
        }
        // The same thing is drawn from more than one tile.
        const id = `${m[i + 12]!.toFixed(2)},${m[i + 13]!.toFixed(2)},${m[i + 14]!.toFixed(2)},${h.toFixed(2)}`
        if (known.has(id)) {
          continue
        }
        known.add(id)
        const b: Solid = {
          x: m[i + 12]!,
          y: m[i + 13]!,
          z: m[i + 14]!,
          h,
          c: m[i]! / w,
          s: m[i + 1]! / w,
          a: w * thin,
          b: d * thin,
        }
        const r = Math.hypot(b.a, b.b)
        for (let x = Math.floor((b.x - r) / 4); x <= Math.floor((b.x + r) / 4); x++) {
          for (let y = Math.floor((b.y - r) / 4); y <= Math.floor((b.y + r) / 4); y++) {
            const k = x * 10007 + y
            const list = all.get(k)
            if (list) {
              list.push(b)
            } else {
              all.set(k, [b])
            }
          }
        }
      }
    })
    return all
  }
  followCitizen(a: Agent, town = this.towns[0]!): Followed {
    this.arrive()
    const q = new Vector3()
    const dir = new Vector3(1, 0, 0)
    return {
      distance: 4.4,
      position: () => {
        if (this.moving) {
          return { p: q, dir }
        }
        town.position(a, this.alpha, q)
        const h = town.heading(a)
        if (h !== null) {
          dir.lerp(v_.set(Math.cos(h), Math.sin(h), 0), 0.08).normalize()
        }
        return { p: q, dir }
      },
    }
  }
  /** Anybody who is out just now. */
  someone(): Picked | null {
    this.arrive()
    const { sim } = this
    const out = sim.feet.list.filter((w) => !w.gone && w.v > 0.1)
    const a =
      sim.people[
        (out.length !== 0
          ? out[Math.floor(Math.random() * out.length)]!
          : { id: Math.floor(Math.random() * sim.people.length) }
        ).id
      ]
    return a ? this.meet(a, this.towns[0]!.position(a, this.alpha, new Vector3())) : null
  }

  private greet(w: Wildlife, b: Being, h: Herd): Picked {
    return { card: w.card(b, h), at: new Vector3(b.x, b.y, b.z + h.f.tall / 2), follow: w.follow(b, h), animal: true }
  }
  /** Any animal that is up and about. */
  critter(): Picked | null {
    const all = this.wilds.flatMap((w) =>
      w.herds.filter((h) => h.kind.how !== 'still').flatMap((h) => h.all.map((b) => [w, b, h] as const)),
    )
    const up = all.filter(([, b]) => b.act !== 'sleep' && b.act !== 'hide' && b.held === 0)
    const list = up.length !== 0 ? up : all
    return list.length !== 0 ? this.greet(...list[Math.floor(Math.random() * list.length)]!) : null
  }

  /** What the part has to do with it. */
  private why(s: Spot) {
    const p = this.top.places[s.place ?? -1]
    return p ? `${p.what} → ${p.is}.` : undefined
  }

  /** Bananas, saucers, tools and other people's coffee. */
  private guest(ray: Ray, wall: number): Picked | null {
    const p = new Vector3()
    const ball = (c: Vector3, r: number) => {
      const t = p.subVectors(c, ray.origin).dot(ray.direction)
      return t > 0 && t - r < wall && ray.distanceSqToPoint(c) < r * r
    }
    const b = this.banana
    if (b && !b.gone && b.slot >= 0) {
      for (let k = -1; k <= 1; k += 0.25) {
        const c = new Vector3(b.at.x + Math.cos(b.turn) * 9.5 * k, b.at.y + Math.sin(b.turn) * 9.5 * k, b.at.z + 2)
        if (ball(c, 2.8)) {
          return {
            card: {
              icon: 'orange-slice',
              tone: 'gold',
              title: 'One banana',
              sub: 'Unit of length',
              text: 'The council would like to thank whoever this was. At last we know how big everything is.',
            },
            at: c,
          }
        }
      }
    }
    if (this.ufo && this.ufo.state !== 'away' && ball(this.ufo.g.position, 4.6)) {
      return {
        card: {
          icon: 'flying-saucer',
          title: 'Visitors',
          sub: 'From a machine shop far, far away',
          text: 'We come in peace. We need one cow. For the drawing.',
        },
        at: this.ufo.g.position.clone(),
      }
    }
    if (
      this.mill &&
      ball(
        p
          .copy(this.mill.g.position)
          .setZ(this.mill.g.position.z + 6)
          .clone(),
        7,
      )
    ) {
      return {
        card: {
          icon: 'spiral',
          tone: 'violet',
          title: 'T4, 10 mm end mill',
          sub: 'Just passing through',
          text: 'Nothing personal. You were in the stock.',
        },
        at: this.mill.g.position.clone(),
      }
    }
    if (
      this.duck.visible &&
      ball(
        p
          .copy(this.duck.position)
          .setZ(this.duck.position.z + 1.6)
          .clone(),
        2.2,
      )
    ) {
      return {
        card: {
          icon: 'bird',
          tone: 'green',
          title: 'The Duck',
          sub: 'Harbor master during floods',
          text: 'Quack. That is not a joke, it is a maritime signal.',
        },
        at: this.duck.position.clone(),
      }
    }
    return this.visits.mug?.v.pick(ray, wall) ?? this.visits.probe?.v.pick(ray, wall) ?? this.shows.pick(ray, wall)
  }

  finds: Array<{ id: string; at: Vector3 }> = []

  private wheelOf(v: Vehicle, t = this.towns.find((q) => q.sim.cars.list.includes(v)) ?? this.towns[0]!): Wheel {
    const own = t.wheels.ride(v)
    return {
      kind: v.kind,
      p: new Vector3(v.x, v.y, v.z),
      h: v.h,
      color: own ? paintOf(own, v.id) : t.wheels.color(v),
      v,
      own: own ?? undefined,
    }
  }
  followCar(c?: Vehicle): Followed | null {
    this.arrive()
    let all = this.sim.cars.list.filter((q) => q.state === 'lane' && q.kind !== 'bike')
    // Nobody on the road just now: one that stands still can be driven too.
    if (all.length === 0) {
      all = this.sim.cars.list.filter((q) => q.state === 'parked' && q.z > -900)
    }
    if (!c && all.length === 0) {
      return null
    }
    const car = c ?? all[Math.floor(Math.random() * all.length)]!
    const p = new Vector3()
    const dir = new Vector3()
    const o = { x: 0, y: 0, z: 0, h: 0, p: 0 }
    return {
      distance: 5,
      wheel: () => this.wheelOf(car),
      position: () => {
        if (!this.moving || p.lengthSq() === 0) {
          Wheels.at(car, this.alpha, o)
        }
        return { p: p.set(o.x, o.y, o.z + 0.3), dir: dir.set(Math.cos(o.h), Math.sin(o.h), 0) }
      },
    }
  }
  followTrain(): Followed | null {
    const t = this.trains
    let way: Track | null = null
    // It sets off with a jerk. Whoever watches it does not.
    const at = { x: t?.front ?? 0, v: 0 }
    return (
      t && {
        distance: 9.5,
        track: (lens, zoom, eye, target, dt) => {
          way ??= trackOf(lens.solid, this)
          const { len } = way
          const gap = ((((t.front - at.x) % len) + len * 1.5) % len) - len / 2
          if (dt === 0 || Math.abs(gap) > 25) {
            at.x = t.front
            at.v = 0
          } else {
            spring(at, at.x + gap, 5 * this.speed, dt)
          }
          // What it lags behind, going evenly.
          way.pose(at.x + (at.v * 0.4) / this.speed, zoom, eye, target)
        },
        wheel: () => ({ kind: 'train', p: t.pos.clone(), h: Math.atan2(t.dir.y, t.dir.x) }),
        position: () => ({ p: t.pos, dir: t.dir }),
      }
    )
  }
  /** One of those in the air now, another one each time. */
  flying(f: Flyer | null = this.traffic.someone()): Picked | null {
    if (!f) {
      return null
    }
    const follow = this.traffic.follow(f)
    return { flies: true, card: { ...f.card, follow: true }, at: follow.position().p.clone(), follow }
  }

  /** Shapes, shaders and shadows go to the graphics chip before the curtain goes up, a few at a time, so that none of it happens while you play. */
  /** The maps for the shadows, and the shaders that do not depend on what stands in the town: made while it goes up. */
  early(gl: WebGLRenderer, lens: Lens) {
    // Asked now, while the graphics chip has nothing to do: Firefox answers only when all it was told before is done.
    gl.capabilities.getMaxAnisotropy()
    this.shades.begin(gl)
    lens.compile()
    this.sky.volume.compile(gl)
    this.sea.compile(gl)
    this.sky.compile(gl, EYE)
  }
  /** Things are drawn here one by one before anybody sees them, under the lights of the town: other lights make other shaders. */
  private readonly stage = new Scene()
  /** Which shaders have been asked for, and which have drawn something. */
  private readonly asked = new Set<string>()
  private readonly used = new Set<string>()
  private light(gl: WebGLRenderer, scene: Scene) {
    this.sky.set(this.hour)
    this.sky.updateEnv(gl, scene)
    this.stage.matrixWorldAutoUpdate = false
    this.stage.environment = scene.environment
  }
  /** Asks for the shaders of all that stands by now and has none, so that the graphics chip works on them while the town goes up. */
  *shaders(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, lens: Lens, of: Object3D = this.root): Steps {
    const fresh: Array<Mesh> = []
    of.traverse((o) => {
      if (hasGeometry(o) && !this.asked.has(shaderOf(o))) {
        this.asked.add(shaderOf(o))
        fresh.push(o)
      }
    })
    if (fresh.length === 0) {
      return
    }
    this.light(gl, scene)
    for (const o of fresh) {
      gl.setRenderTarget(lens.first)
      this.stage.children = this.sky.lamps
      gl.compile(o, camera, this.stage)
      yield
    }
    yield linked(gl)
    for (const o of fresh) {
      this.used.add(shaderOf(o))
      this.draw(gl, camera, lens, [{ o, g: o.geometry }])
      yield reached(gl)
    }
  }
  /** The first thing a shader draws takes longest. One of a kind will do: all of its places go along with it. */
  private draw(gl: WebGLRenderer, camera: PerspectiveCamera, lens: Lens, lot: Array<{ o: Mesh; g: BufferGeometry }>) {
    const was = lot.map(({ o }) => ({
      visible: o.visible,
      frustumCulled: o.frustumCulled,
      geometry: o.geometry,
      children: o.children,
      count: o instanceof InstancedMesh ? o.count : 0,
    }))
    for (const { o, g } of lot) {
      Object.assign(o, { visible: true, frustumCulled: false, geometry: g, children: [] })
      if (o instanceof InstancedMesh) {
        o.count = Math.min(1, o.count)
      }
    }
    this.stage.children = [...this.sky.lamps, ...lot.map((q) => q.o)]
    gl.setRenderTarget(lens.first)
    gl.render(this.stage, camera)
    lot.forEach(({ o }, k) => {
      const { count, ...rest } = was[k]!
      Object.assign(o, rest)
      if (o instanceof InstancedMesh) {
        o.count = count
      }
    })
    this.stage.children = []
  }
  *warm(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, lens: Lens): Steps {
    yield 'Turning on the lights…'
    camera.updateMatrixWorld()
    scene.updateMatrixWorld(true)
    this.light(gl, scene)
    yield
    yield* this.forest.bake(gl)
    yield* this.sky.bake(gl)
    const steps = new Map(this.lods.list.map((l) => [l.mesh as Object3D, l.steps.map((s) => s.g)]))
    const all: Array<Mesh> = []
    this.root.traverse((o) => {
      if (hasGeometry(o)) {
        all.push(o)
      }
    })
    // All shaders at once, so that the graphics chip can work on several, and then wait: asking after one that is not ready stops everything.
    yield* this.shaders(gl, scene, camera, lens)
    for (const m of Array.from(this.shades.materials())) {
      gl.setRenderTarget(this.shades.first)
      gl.compile(m, camera, this.shades.scene)
      yield
    }
    yield linked(gl)
    yield
    // Every shape once, sixteen at a time, or one if its shader has not been used yet: that takes longest. One of a kind will do: all of its places go along with it.
    const { used } = this
    const jobs = all
      .flatMap((o) => (steps.get(o) ?? [o.geometry]).map((g, step) => ({ o, g, step })))
      .sort((p, q) => p.step - q.step)
    for (let i = 0; i < jobs.length;) {
      const { step } = jobs[i]!
      const lot: typeof jobs = []
      let fresh = false
      while (i < jobs.length && lot.length < 16 && jobs[i]!.step === step && !fresh) {
        fresh = !used.has(shaderOf(jobs[i]!.o))
        if (fresh && lot.length !== 0) {
          break
        }
        used.add(shaderOf(jobs[i]!.o))
        lot.push(jobs[i++]!)
      }
      this.draw(gl, camera, lens, lot)
      yield fresh ? reached(gl) : undefined
    }
    yield
    yield* this.sky.volume.warm(gl)
    yield* lens.warm()
    yield
    for (let i = 0; i < 400 && !this.shades.done; i++) {
      this.update(0, camera, p_.set(0, 0, -60).applyMatrix4(camera.matrixWorld).clone(), gl, scene)
      yield
    }
    yield
    // At its real size, so that the first picture has nothing left to make.
    const full = gl.getDrawingBufferSize(new Vector2())
    const k = this.tall !== 0 ? this.tall / full.y : 1
    lens.size(full.x * k, full.y * k, full.x, full.y)
    lens.render(scene, camera, 0)
    yield
  }
  dispose() {
    this.sound.stop()
    this.sky.dispose()
    this.sea.dispose()
    // A world that is thrown away mid-build has not got all of these yet.
    const built: Partial<Pick<World, 'traffic' | 'ways' | 'glow' | 'shows'>> = {
      traffic: this.traffic,
      ways: this.ways,
      glow: this.glow,
      shows: this.shows,
    }
    built.traffic?.dispose()
    built.ways?.dispose()
    this.shades.dispose()
    built.glow?.uGlow.value.dispose()
    built.glow?.uSoil.value.dispose()
    this.lods.dispose()
    this.forest.dispose()
    for (const q of Object.values(this.visits)) {
      q.v.end()
    }
    built.shows?.dispose()
    disposeTree(this.root, this.part.geometry)
    if (this.bananaModel) {
      disposeTree(this.bananaModel)
    }
  }
}
