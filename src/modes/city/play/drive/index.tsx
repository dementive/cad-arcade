import { lull } from '../../../../core/spare'
import { quietly } from '../../plan/pace'
import { isMesh } from '../../../../core/surface'
import { must } from '../../../../core/must'
import { type FC, useEffect, useRef, useState } from 'react'
import { Messages } from '../../ui/talk'
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { type Play, Game, type Stage } from '../play'
import { solidOf, type Solid } from '../solid'
import { Bag, drop as dropAll, outdoors } from './bits'
import { Icon } from '../../../../core/icons'
import { Sideways, type ThumbButton, Thumbs, TOUCH } from '../../../../core/Touch'
import { Dock, DockButton, Gap, Tile, Tray } from '../../ui/dock'
import { Cockpit } from './cockpit'
import { develop, pictures } from './garage'
import { Chase } from './chase'
import { Dares } from './dares'
import { Drive, Run } from './drive'
import { Bubbles } from './fx'
import { anybody, type Look } from '../../people/look'
import { Eye } from './eye'
import { layTrack, trackOf } from '../../ui/track'
import { type Kind, kindOf, type Own, SPECS } from './rides'
import { hear } from '../../ui/horns'
import { Thumb } from './horn'
import { sfx } from './sfx'
import './drive.css'

/* Any vehicle, no life attached. From the card of one in the city, or by itself. */

const ALL: Array<Kind> = [
  'car',
  'sport',
  'bus',
  'bike',
  'van',
  'taxi',
  'tuk',
  'lorry',
  'ambulance',
  'digger',
  'snow',
  'boat',
  'heli',
  'train',
]
const WAY = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }
const KEY = 'city-drive'
const DRIVE = TOUCH ? 'Drag to drive' : '[W] [A] [S] [D] to drive'
const RAPID = TOUCH ? 'Hold Boost for rapid' : '[Shift] rapid'
const HORN = TOUCH ? 'Tap Horn' : '[H] horn'
const STUCK = TOUCH ? 'Tap Reset if you are stuck' : '[R] if you are stuck'
interface Best {
  /** The quickest way around, in seconds, on each part. */ lap: Record<string, number>
  score: number
  run: Partial<Record<Kind, number>>
  nuts: Record<string, Array<number>>
  drove: Array<Kind>
  orders: number
}
const load = (): Best => {
  const n: Best = { lap: {}, score: 0, run: {}, nuts: {}, drove: [], orders: 0 }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return typeof saved === 'object' && saved !== null ? { ...n, ...saved } : n
  } catch {
    return n
  }
}

/** Golden nuts, here and there. */
export class Nuts {
  readonly group = new Group()
  list: Array<{ p: Vector3; i: number }> = []
  total = 0
  private readonly meshes: Array<InstancedMesh> = []
  constructor(d: Drive, mid: Vector3, had: Array<number>, n = 24) {
    const l = d.spots('car', mid, n, 6, 24, 4711)
    this.total = l.length
    l.forEach((p, i) => {
      if (!had.includes(i)) {
        this.list.push({ p, i })
      }
    })
    const six = (r: number): Array<[number, number]> =>
      Array.from({ length: 6 }, (_, k) => [Math.cos((k * Math.PI) / 3) * r, Math.sin((k * Math.PI) / 3) * r])
    const one = new Bag()
      .cut(six(0.13), -0.045, 0.09, '#ffc23c', 'metal', { rx: Math.PI / 2, bevel: 0.012, y: 0.045 })
      .tin(0, 0, -0.049, 0.066, 0.098, '#3a2a10', 'matte', { rx: Math.PI / 2, n: 20 })
      .done(true, 1)
    for (const o of one.children.filter(isMesh)) {
      const m = new InstancedMesh(o.geometry, o.material, Math.max(1, l.length))
      m.frustumCulled = false
      m.castShadow = m.receiveShadow = true
      this.meshes.push(m)
      this.group.add(m)
    }
  }
  step(t: number, at: Vector3, r: number): number {
    let got = -1
    let n = 0
    for (const q of this.list) {
      const far = Math.hypot(q.p.x - at.x, q.p.y - at.y)
      if (far < r && Math.abs(q.p.z - at.z) < 0.9) {
        this.list = this.list.filter((e) => e !== q)
        got = q.i
        continue
      }
      if (far > 45) {
        continue
      }
      m_.makeRotationZ(t * 2.2 + q.i).setPosition(q.p.x, q.p.y, q.p.z + 0.26 + Math.sin(t * 2.6 + q.i) * 0.02)
      for (const m of this.meshes) {
        m.setMatrixAt(n, m_)
      }
      n++
    }
    for (const m of this.meshes) {
      m.count = n
      m.instanceMatrix.needsUpdate = true
    }
    return got
  }
}
const m_ = new Matrix4()

/** Where the speech bubbles go, and a new look at them twice a second. */
const useBubbles = (says: Bubbles) => {
  'use no memo' // hands its element to the live game
  const ref = useRef<HTMLDivElement>(null)
  const [, set] = useState(0)
  useEffect(() => {
    says.el = ref.current
    const t = setInterval(() => set((n) => n + 1), 500)
    return () => {
      clearInterval(t)
      says.el = null
    }
  }, [says])
  return ref
}

// oxlint-disable-next-line react/prefer-function-component -- a game that owns live state; only its HUD is a component
class Free extends Game {
  drive: Drive
  eye: Eye
  says: Bubbles
  best = load()
  nuts: Nuts
  private readonly dared: Dares | undefined
  private get dares(): Dares {
    return must(this.dared, 'dares')
  }
  part: string
  kind: Kind = 'car'
  can: Array<Kind>
  look: Look
  /** Seconds at the wheel, and when the next key has been shown. */
  private drove = 0
  private tipAt = 0
  private stuck = 0
  /** The full bar of vehicles and runs: open when the car stands still, folded when it goes. */
  bar = false
  private still = 0
  done: { text: string; sub: string } | null = null
  private readonly taken: { taken?: boolean | undefined } | null = null
  private readonly off: Array<() => void> = []
  chase: Chase | null = null
  private wide = 1
  private aside = 0
  /** How much the town has had of you, and how long since the last time. */
  private rude = 0
  /** What was done last that the town minded. */
  private fault = ''
  private calm = 20
  private freeze = 0
  /** Until it looks again who else is here. */
  private ask = 0
  readonly solid: Solid
  constructor(stage: Stage, drive: Drive, mid: Vector3, says: Bubbles) {
    super(stage)
    const { solid } = drive
    this.solid = solid
    this.says = says
    const { world, camera, el } = stage
    outdoors(world.u)
    this.look = anybody(Math.floor(Math.random() * 900))
    this.drive = drive
    world.root.add(this.drive.root)
    this.eye = new Eye(camera, solid)
    this.part = `${world.part.size.x.toFixed(1)}-${world.part.size.y.toFixed(1)}-${world.part.size.z.toFixed(1)}`
    const from = world.wheel
    this.nuts = new Nuts(this.drive, mid, this.best.nuts[this.part] ?? [])
    this.drive.root.add(this.nuts.group)
    this.can = ALL.filter((k) => k !== 'train' || this.drive.rail !== null).filter(
      (k) => k !== 'boat' || this.drive.place('boat', mid) !== null,
    )
    void develop(stage.gl, world, this.can, this.tell, () => this.over)
    this.drive.onBack = (why) =>
      this.say(
        {
          wet: 'Fell in the water. Back on the road',
          gone: 'Fell off the edge. Back on the road',
          stuck: 'Back to the last good position',
        }[why],
      )
    this.drive.onRun = (r) => {
      if (r.what === 'lap') {
        const was = this.best.lap[this.part]
        const had = was ?? 0
        const first = had === 0 || r.t < had
        if (first) {
          this.best.lap[this.part] = Math.round(r.t * 10) / 10
        }
        this.drive.score += Math.round(r.score * Math.max(1500, r.par * 15))
        this.done = {
          text: first && had !== 0 ? 'Track record' : `${r.t.toFixed(1)} s around`,
          sub: first
            ? had !== 0
              ? `${r.t.toFixed(1)} s. It was ${had}`
              : 'The first one is always a record'
            : `The record is ${had} s`,
        }
        if (first) {
          sfx.win()
        } else {
          sfx.up()
        }
        this.save()
        this.tell()
        setTimeout(() => {
          this.done = null
          this.tell()
        }, 3400)
        return
      }
      const s = Math.round(r.score * 1000)
      const was = this.best.run[this.kind] ?? 0
      this.best.run[this.kind] = Math.max(was, s)
      this.drive.score += s
      this.done = {
        text: r.t < r.par * 0.7 ? 'Rapid move' : r.t < r.par ? 'In tolerance' : 'Delivered. Eventually',
        sub: `${r.t.toFixed(1)} s · +${s}${s > was ? ' · your best' : ''}`,
      }
      if (s > was) {
        sfx.win()
      } else {
        sfx.up()
      }
      this.save()
      this.tell()
      setTimeout(() => {
        this.done = null
        this.tell()
      }, 3400)
    }
    const kind = from ? kindOf(from.kind, from.own) : 'car'
    const ok = this.can.includes(kind)
    this.get(
      ok ? kind : 'car',
      mid,
      from && ok ? { p: from.p, h: from.h, color: from.color, own: from.own } : undefined,
    )
    if (from?.v) {
      this.taken = from.v
      from.v.taken = true
    }
    // Nowhere to stand here: then on any road there is, and without roads in the air.
    if (!this.seated()) {
      for (const { sim: q } of world.towns) {
        const l = q.net.lanes.find((o) => !o.turn && o.t.length > 1.5 && !q.net.dark(o))
        if (!l) {
          continue
        }
        const o = l.t.at(l.t.length / 2, { x: 0, y: 0, z: 0, dx: 1, dy: 0 })
        this.get('car', new Vector3(o.x, o.y, o.z))
        if (this.seated()) {
          break
        }
      }
    }
    if (!this.seated()) {
      this.get('heli', mid)
    }
    this.dared = new Dares(this.drive, this.best.orders)
    this.talk.say(this.dares.text.title)
    this.drive.onHit = (v) => {
      if (v > 0.6) {
        this.dares.hit()
      }
      if (v > 1.4) {
        this.rude += 0.8
        this.fault = 'Something was hit'
      }
    }
    this.drive.onScare = () => {
      this.rude += 1
      this.fault = 'People jumped'
    }
    let held: { x: number; y: number } | null = null
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(k, f, { passive: false })
      this.off.push(() => el.removeEventListener(k, f))
    }
    on('pointerdown', (e) => {
      held = { x: e.clientX, y: e.clientY }
      el.setPointerCapture(e.pointerId)
    })
    on('pointermove', (e) => {
      if (!held) {
        return
      }
      this.eye.drag(e.clientX - held.x, e.clientY - held.y)
      held = { x: e.clientX, y: e.clientY }
    })
    on('pointerup', () => {
      held = null
    })
    on('wheel', (e) => {
      e.preventDefault()
      this.zoom = Math.min(2.6, Math.max(0.6, this.zoom * Math.exp(e.deltaY * 0.0012)))
    })
  }
  zoom = 1
  /** All vehicles, to choose from. */
  garage = false
  private readonly thumb = new Thumb()
  private get roads() {
    return !['heli', 'boat', 'train'].includes(this.kind)
  }
  say(t: string) {
    this.talk.say(t)
  }
  save() {
    this.best.score = Math.max(this.best.score, this.drive.score)
    try {
      localStorage.setItem(KEY, JSON.stringify(this.best))
    } catch {
      /* Private window. */
    }
  }
  /** Whether the vehicle has been put on the road. */
  private seated() {
    return this.drive.rig !== null
  }
  get(kind: Kind, near: Vector3, at?: { p: Vector3; h: number; color?: string | undefined; own?: Own | undefined }) {
    const p = at && kind !== 'train' ? at : this.drive.place(kind, near)
    if (!p) {
      sfx.no()
      return
    }
    this.kind = kind
    const r = this.drive.take(kind, this.look, p.p, p.h, at?.color, at?.own)
    if (!this.best.drove.includes(kind)) {
      this.best.drove.push(kind)
    }
    this.eye.snap(r.p, r.h)
    this.dared?.suit()
    this.eye.pitch = 0.3
    this.drove = this.tipAt = 0
    this.tell()
  }
  next(n: number) {
    const i = this.can.indexOf(this.kind)
    this.get(this.can[(i + n + this.can.length) % this.can.length]!, must(this.drive.rig, 'rig').p)
    sfx.click()
  }
  /** Once around the town, as near to the edge as there are roads. */
  lap() {
    const d = this.drive
    if (d.run) {
      d.stopRun()
      this.tell()
      return
    }
    const r = must(d.rig, 'rig')
    const { net } = d.near(r.p).sim
    const o = { x: 0, y: 0, z: 0, dx: 1, dy: 0 }
    const all: Array<Vector3> = []
    for (const l of net.lanes) {
      if (!l.turn && !net.dark(l)) {
        for (let s = 0.8; s < l.t.length - 0.6; s += 1.6) {
          l.t.at(s, o)
          all.push(new Vector3(o.x, o.y, o.z))
        }
      }
    }
    const mid = all.reduce((m, p) => m.add(p), new Vector3()).divideScalar(all.length !== 0 ? all.length : 1)
    const N = 12
    const rim: Array<{ p: Vector3; k: number } | null> = Array.from({ length: N }, () => null)
    for (const p of all) {
      const k = Math.hypot(p.x - mid.x, p.y - mid.y)
      const i = Math.floor(((Math.atan2(p.y - mid.y, p.x - mid.x) / (Math.PI * 2) + 1) % 1) * N)
      if (k > (rim[i]?.k ?? 3) && d.clear(p.x, p.y, p.z)) {
        rim[i] = { p, k }
      }
    }
    // The way one is looking anyway.
    const side = (r.p.x - mid.x) * Math.sin(r.h) - (r.p.y - mid.y) * Math.cos(r.h) >= 0 ? 1 : -1
    const from = Math.floor(((Math.atan2(r.p.y - mid.y, r.p.x - mid.x) / (Math.PI * 2) + 1) % 1) * N)
    const stops: Array<Vector3> = []
    let far = 0
    for (let q = 1; q <= N; q++) {
      const p = rim[(from + side * q + N * 2) % N]?.p
      const was = stops.at(-1) ?? r.p
      if (!p || p.distanceTo(was) < 5) {
        continue
      }
      const way = d.far(this.kind, was, p)
      if (!d.roadsAt(was).line(was, p) || way > p.distanceTo(was) * 2.6 + 6) {
        continue
      }
      stops.push(p)
      far += way
    }
    if (stops.length < 4) {
      this.say('No lap possible here')
      return
    }
    d.start(new Run(stops, 4 + (far * 1.5) / (r.spec.top * 0.66), 'lap'))
    sfx.good()
    this.tell()
  }
  parcels() {
    const d = this.drive
    if (d.run) {
      d.stopRun()
      this.tell()
      return
    }
    const r = must(d.rig, 'rig')
    const n = this.kind === 'train' ? 3 : 5
    const l = d.spots(this.kind, r.p, n, this.kind === 'heli' ? 14 : 9, this.kind === 'heli' ? 34 : 24)
    if (l.length < 2) {
      this.say('No parcels around here')
      return
    }
    let far = 0
    l.forEach((p, i) => {
      far += d.far(this.kind, i !== 0 ? l[i - 1]! : r.p, p)
    })
    d.start(
      new Run(
        l,
        5 +
          (far * (this.kind === 'heli' || this.kind === 'boat' ? 1.25 : this.kind === 'train' ? 2.6 : 1.55)) /
            (r.spec.top * 0.62),
        'parcels',
        this.kind === 'train',
      ),
    )
    sfx.good()
    this.tell()
  }
  /** The words for this ride's keys, one at a time, as it comes to them. */
  private get slide() {
    return this.kind === 'heli'
      ? TOUCH
        ? 'Up and Down climb and sink'
        : '[Space] up, [C] down'
      : this.kind === 'train'
        ? TOUCH
          ? 'Brake slows the train'
          : '[Space] brake'
        : (SPECS[this.kind].hop ?? 0) !== 0
          ? TOUCH
            ? 'Hold Jump, then let go'
            : '[Space] jump'
          : this.kind === 'digger'
            ? TOUCH
              ? 'Tap Dig'
              : '[Space] dig'
            : TOUCH
              ? 'Hold Handbrake to slide'
              : '[Space] slide'
  }
  private tips(dt: number, driving: boolean, stuck: boolean) {
    const { keys } = this.stage
    const { talk } = this
    if (driving) {
      talk.done(DRIVE)
    }
    if (keys.down('Space')) {
      talk.done(this.slide)
    }
    if (keys.down('ShiftLeft', 'ShiftRight')) {
      talk.done(RAPID)
    }
    if (keys.down('KeyH')) {
      talk.done(HORN)
    }
    if (keys.down('KeyR')) {
      talk.done(STUCK)
    }
    this.stuck = stuck ? this.stuck + dt : 0
    // Eight seconds is as long as one stays: the next comes after.
    if (this.drove < this.tipAt) {
      return
    }
    const list: Array<[number, string]> = [
      [0, DRIVE],
      [10, this.slide],
      [19, RAPID],
      [28, HORN],
    ]
    const next = list.find(([at]) => at >= this.tipAt && at <= this.drove)
    if (next) {
      talk.ask(next[1])
      this.tipAt = next[0] + 9
    }
    if (this.stuck > 2.5) {
      talk.ask(STUCK)
    }
  }
  frame(dt: number) {
    const { keys, camera, el, world } = this.stage
    const d = this.drive
    const r = must(d.rig, 'rig')
    const heli = this.kind === 'heli'
    const go = {
      x: keys.x(),
      y: keys.y(),
      hand: !heli && keys.down('Space'),
      hop: keys.hit('Space'),
      boost: keys.down('ShiftLeft', 'ShiftRight'),
      up: heli ? (keys.down('Space') ? 1 : 0) - (keys.down('KeyC', 'ControlLeft') ? 1 : 0) : 0,
    }
    if ((r.spec.hop ?? 0) !== 0) {
      go.hand = keys.down('Space') && r.air < 0.05 && Math.abs(go.x) > 0
    }
    const driving = go.y !== 0 || go.x !== 0
    if (driving) {
      this.drove += dt
    }
    this.tips(dt, driving, go.y > 0 && r.speed < 0.3)
    // The bar of vehicles: open while the car stands, gone as soon as it goes.
    if (driving) {
      this.still = 0
      if (this.bar) {
        this.bar = this.garage = false
        this.tell()
      }
    } else if (r.speed < 0.1 && !this.bar && !TOUCH && (this.still += dt) > 3) {
      this.bar = true
      this.tell()
    } else if (r.speed >= 0.1) {
      this.still = 0
    }
    if ((this.freeze -= dt) > 0) {
      go.x = go.y = 0
      go.hand = !heli
      go.boost = false
    }
    d.step(dt, go)
    if (keys.hit('KeyQ')) {
      this.next(-1)
    }
    if (keys.hit('KeyE')) {
      this.next(1)
    }
    if (keys.hit('KeyP')) {
      this.parcels()
    }
    if (keys.hit('KeyL') && this.roads) {
      this.lap()
    }
    if (keys.hit('KeyR')) {
      r.rescue('stuck')
    }
    hear(camera)
    this.thumb.step(dt, keys.hit('KeyH') || keys.down('KeyH'), this.kind, r)
    if (keys.hit('KeyN')) {
      this.dares.next()
      sfx.click()
      this.tell()
    }
    const won = this.dares.step(dt)
    if (won) {
      this.best.orders = this.dares.count
      this.save()
      sfx.win()
      d.fx.burst(r.p.x, r.p.y, r.p.z + 0.5, 26)
      this.done = won
      this.tell()
      setTimeout(() => {
        if (this.done === won) {
          this.done = null
          this.tell()
        }
      }, 2600)
    }
    this.law(dt)
    const i = this.nuts.step(d.time, r.p, 0.42 + r.spec.len * 0.05)
    if (i >= 0) {
      ;(this.best.nuts[this.part] ??= []).push(i)
      d.trick('Golden nut', 100)
      this.dares.found()
      sfx.coin(3)
      d.fx.burst(r.p.x, r.p.y, r.p.z + 0.4, 18)
      this.save()
      if (this.nuts.list.length === 0) {
        sfx.win()
        this.say('Every golden nut found')
      }
      this.tell()
    }
    const v = r.speed
    this.eye.fov = 52 + Math.min(16, (v / r.spec.top) * 11 + (go.boost && d.fuel > 0 && go.y > 0 ? 5 : 0))
    this.eye.lazy = heli ? 2.6 : 3.4
    if ((this.ask -= dt) < 0) {
      this.ask = 0.15
      const l: Array<number> = []
      for (const t of world.towns) {
        for (const c of t.sim.cars.list) {
          if (
            c.state !== 'off' &&
            !c.taken &&
            Math.abs(c.x - r.p.x) < 6 &&
            Math.abs(c.y - r.p.y) < 6 &&
            Math.abs(c.z - r.p.z) < 2
          ) {
            l.push(c.x, c.y, c.z)
          }
        }
      }
      this.eye.others = l
    }
    // Room for who is behind you.
    this.wide += ((this.chase ? 1.45 : 1) - this.wide) * (1 - Math.exp(-dt * 2.2))
    const [fx, fy] = v > 1 && r.f > 0 ? [r.v.x, r.v.y] : [Math.cos(r.h), Math.sin(r.h)]
    // From behind one would not see what it digs.
    this.aside += ((r.dig !== 0 ? 1 : 0) - this.aside) * (1 - Math.exp(-dt * (r.dig !== 0 ? 6 : 1.1)))
    if (this.kind === 'train') {
      this.eye.ride(dt, trackOf(this.solid, world), r.s, this.zoom, Math.min(1.2, v / r.spec.top))
    } else {
      this.eye.follow(
        dt,
        r.p,
        Math.atan2(fy + Math.sin(r.h) * v * 0.5, fx + Math.cos(r.h) * v * 0.5) + this.aside * 1.05,
        Math.max(this.aside > 0.1 ? 1 : 0.3, v),
        r.spec.lift,
        r.spec.far * this.zoom * this.wide,
      )
    }
    if (d.shake > 0.02) {
      camera.position.x += (Math.random() - 0.5) * d.shake * 0.06
      camera.position.z += (Math.random() - 0.5) * d.shake * 0.06
    }
    d.beacon.step(dt, camera.position)
    this.target.copy(r.p)
    this.pin = r.p
    this.reach = Math.max(0.8, r.spec.len * 0.16)
    this.says.step(dt, camera, el.clientWidth, el.clientHeight)
  }
  /** Enough is enough, says somebody with a telephone. */
  private law(dt: number) {
    const d = this.drive
    this.rude = Math.max(0, this.rude - dt * 0.11)
    this.calm -= dt
    const land = !['heli', 'boat', 'train'].includes(this.kind)
    if (
      !this.chase &&
      land &&
      !d.run &&
      ((this.rude > 5 && this.calm < 0) || (this.dares.now.id === 'lose' && this.calm < 16))
    ) {
      if (Chase.can(d)) {
        this.chase = new Chase(d)
        this.rude = 0
        this.say(
          this.dares.now.id === 'lose'
            ? 'Inspection is after you. You asked'
            : `Inspection is after you. ${this.fault}`,
        )
      } else {
        this.calm = 17
      }
    }
    const c = this.chase
    if (!c) {
      return
    }
    if (!land) {
      c.over = 'lost'
    }
    c.step(dt)
    d.after = c.over ? null : c
    if (!c.over) {
      return
    }
    if (c.over === 'lost') {
      d.lost++
      d.score += 500
      if (this.dares.now.id !== 'lose') {
        this.done = { text: 'Lost them', sub: `${LOST[Math.floor(Math.random() * LOST.length)]!} · +500` }
        sfx.win()
      }
    } else {
      this.freeze = 1.6
      d.chain = { pts: 0, mult: 0, t: 0 }
      this.done = { text: 'Held for measuring', sub: HELD[Math.floor(Math.random() * HELD.length)]! }
      sfx.bad()
    }
    const { done } = this
    if (done) {
      setTimeout(() => {
        if (this.done === done) {
          this.done = null
          this.tell()
        }
      }, 3000)
    }
    c.end()
    this.chase = null
    this.calm = 22
    this.rude = 0
    this.tell()
  }
  /** On a phone: the one for this ride's Space, then boost, horn and the way out of a ditch. */
  private get hands(): Array<ThumbButton> {
    const k = this.kind
    const heli = k === 'heli'
    const space: ThumbButton = heli
      ? { code: 'Space', icon: 'arrow-fat-up', label: 'Up', big: true }
      : k === 'train'
        ? { code: 'Space', icon: 'stop', label: 'Brake', big: true }
        : (SPECS[k].hop ?? 0) !== 0
          ? { code: 'Space', icon: 'arrow-line-up', label: 'Jump', big: true }
          : k === 'digger'
            ? { code: 'Space', icon: 'crane', label: 'Dig', big: true }
            : { code: 'Space', icon: 'hand-palm', label: 'Handbrake', big: true }
    return [
      space,
      ...(heli ? [{ code: 'KeyC', icon: 'arrow-fat-line-down', label: 'Down' } satisfies ThumbButton] : []),
      { code: 'ShiftLeft', icon: 'rocket', label: 'Boost' },
      { code: 'KeyH', icon: 'bell', label: 'Horn' },
      { code: 'KeyR', icon: 'arrow-counter-clockwise', label: 'Reset' },
    ]
  }
  Hud: FC = () => {
    // 'use no memo': reads the live game while drawing.
    'use no memo'
    this.use()
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- the HUD is a component kept as a field of the game
    const ref = useBubbles(this.says)
    const s = SPECS[this.kind]
    const running = !!this.drive.run
    const lap = this.best.lap[this.part] ?? 0
    const got = this.nuts.total - this.nuts.list.length
    const photo = (k: Kind, w: number) => {
      const u = pictures.get(k)
      return u ? (
        <img src={u} alt="" width={w} height={Math.round(w * 0.611)} draggable={false} />
      ) : (
        <span style={{ width: w, height: Math.round(w * 0.611) }} />
      )
    }
    return (
      <div className="drive">
        <div className="drive-says" ref={ref} />
        <Sideways />
        <Cockpit drive={this.drive} best={this.best.score} />
        {!this.bar && <Thumbs way={WAY} buttons={this.hands} />}
        <Messages talk={this.talk} game="city-drive" />
        {this.bar && this.garage && (
          <Tray name="Garage" wide={Math.min(7, Math.ceil(this.can.length / 2))}>
            {this.can.map((k) => (
              <Tile
                key={k}
                icon={photo(k, 84)}
                label={SPECS[k].name}
                on={k === this.kind}
                onClick={() => {
                  this.garage = false
                  // A phone drives on at once: the thumb controls are not there while the bar is.
                  this.bar = this.bar && !TOUCH
                  this.get(k, must(this.drive.rig, 'rig').p)
                  sfx.click()
                }}
              />
            ))}
          </Tray>
        )}
        {(TOUCH || (!this.bar && !running)) && (
          <button
            type="button"
            className="ride-pill"
            aria-label="Vehicles and runs"
            title="Vehicles and runs"
            data-open={this.bar}
            onClick={() => {
              this.bar = !this.bar
              this.garage = false
              sfx.click()
              this.tell()
            }}
          >
            {photo(this.kind, 44)}
            <kbd>Q</kbd>
            <kbd>E</kbd>
          </button>
        )}
        {this.bar && (
          <Dock label="Vehicles">
            <button
              type="button"
              className="step"
              aria-label="The one before (Q)"
              title="The one before (Q)"
              onClick={() => this.next(-1)}
            >
              <Icon n="caret-left" tone="white" size={22} />
              <kbd>Q</kbd>
            </button>
            <button
              type="button"
              className="dock-ride"
              aria-expanded={this.garage}
              title="All vehicles"
              onClick={() => {
                this.garage = !this.garage
                sfx.click()
                this.tell()
              }}
            >
              {photo(this.kind, 66)}
              <b>{this.drive.rig?.name ?? s.name}</b>
            </button>
            <button
              type="button"
              className="step"
              aria-label="The next one (E)"
              title="The next one (E)"
              onClick={() => this.next(1)}
            >
              <Icon n="caret-right" tone="white" size={22} />
              <kbd>E</kbd>
            </button>
            <Gap />
            <DockButton
              icon={
                <Icon
                  n={running ? 'x-circle' : this.kind === 'train' ? 'clock' : 'package'}
                  tone={running ? 'rose' : 'gold'}
                  size={28}
                />
              }
              label={running ? 'Give up' : this.kind === 'train' ? 'Timetable' : 'Parcels'}
              hot="P"
              onClick={() => {
                this.parcels()
                this.bar = this.bar && !TOUCH
              }}
            />
            {!running && this.roads && (
              <DockButton
                icon={<Icon n="flag-checkered" tone="sky" size={28} />}
                label="Lap"
                hot="L"
                title={lap !== 0 ? `The record is ${lap} s` : 'Once around'}
                onClick={() => {
                  this.lap()
                  this.bar = this.bar && !TOUCH
                }}
              />
            )}
            {TOUCH && (
              <DockButton
                icon={<Icon n="target" tone="orange" size={28} />}
                label="Dare"
                onClick={() => {
                  this.dares.next()
                  sfx.click()
                  this.tell()
                }}
              />
            )}
            <span className="dock-b" title="Golden nuts found on this part">
              <Icon n="nut" tone="gold" size={28} />
              <b>
                {got}/{this.nuts.total}
              </b>
            </span>
          </Dock>
        )}
        {this.done && (
          <div className="drive-big" key={this.done.sub}>
            <b>{this.done.text}</b>
            <span>{this.done.sub}</span>
          </div>
        )}
      </div>
    )
  }
  override back() {
    if (!this.garage) {
      return false
    }
    this.garage = false
    this.tell()
    return true
  }
  override get help(): Array<[string, string]> {
    // A phone has the buttons, with their names on them.
    if (TOUCH) {
      return []
    }
    const k = this.kind
    return [
      ['W A S D', 'Drive'],
      [
        'Space',
        k === 'heli'
          ? 'Up'
          : k === 'train'
            ? 'Brake'
            : (SPECS[k].hop ?? 0) !== 0
              ? 'Jump'
              : k === 'digger'
                ? 'Dig'
                : 'Slide',
      ],
      ...(k === 'heli' ? [['C', 'Down'] satisfies [string, string]] : []),
      ['Shift', 'Rapid'],
      ['H', 'Horn'],
      ['R', 'Back to the last good spot'],
      ['Q E', 'Another vehicle'],
      ['P', 'Parcels'],
      ...(this.roads ? [['L', 'Once around the town'] satisfies [string, string]] : []),
      ['N', 'Another dare'],
    ]
  }
  override get pause() {
    const { title, how } = this.dares.text
    return {
      note: `Dare: ${title}${how ? `, ${how}` : ''}`,
      other: {
        label: 'Another dare',
        run: () => {
          this.dares.next()
          sfx.click()
          this.tell()
        },
      },
    }
  }
  private over = false
  override end() {
    this.over = true
    this.chase?.end()
    this.thumb.stop()
    this.save()
    for (const f of this.off) {
      f()
    }
    if (this.taken) {
      this.taken.taken = false
    }
    this.stage.world.wheel = null
    this.says.clear()
    dropAll(this.nuts.group)
    this.drive.end()
  }
}
const LOST = [
  'They are asking a tree',
  'They had soup waiting',
  'It was a small car with a large heart',
  'They wrote down the wrong street',
]
const HELD = [
  '0.02 too fast. A warning, laminated',
  'They measured the car. Then you. Then lunch',
  'You are free to go. Slowly',
  'They kept the pen',
]
/** Where it begins. */
const middle = (drive: Drive) => {
  const { world } = drive
  const sim = [...world.towns].sort((a, b) => b.sim.map.buildings.length - a.sim.map.buildings.length)[0]!.sim
  const mid = new Vector3()
  // In front of a shop, one with a road to it.
  const doors = sim.map.buildings.filter((q) => ['shop', 'cafe', 'office', 'civic'].includes(q.use))
  let near = Infinity
  for (const b of doors.length !== 0 ? doors.slice(0, 60) : sim.map.buildings.slice(0, 60)) {
    const q = new Vector3(b.door.x, b.door.y, b.door.z)
    const d = drive.lane(q)?.d ?? 1e6
    if (d < near) {
      near = d
      mid.copy(q)
    }
    if (d < 6) {
      break
    }
  }
  if (near === Infinity) {
    mid.copy(world.part.center).setZ(world.part.max.z)
  }
  if (world.wheel) {
    mid.copy(world.wheel.p)
  }
  return mid
}
export const play: Play = {
  start: async (stage) => {
    const solid = await solidOf(stage.world)
    void layTrack(solid, stage.world)
    // What takes long comes first, a little at a time, while the city goes on.
    const says = new Bubbles()
    const drive = new Drive(stage.world, solid, says)
    const mid = middle(drive)
    await quietly(
      drive.build([mid], 12),
      () => false,
      () => true,
    )
    await lull(8)
    return new Free(stage, drive, mid, says)
  },
}
