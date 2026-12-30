import { spare } from '../../../../core/spare'
import { must, or } from '../../../../core/must'
import { Icon } from '../../../../core/icons'
import type { Feature } from '../../plan/features'
import { relight } from '../../render/shade'
import { type Sub, Herd, type Air } from './air'
import { how, money } from './board'
import { type ThumbButton, Thumbs } from '../../../../core/Touch'

import { Crowd } from './crowd'

import { Hulk } from './hulk'

import {
  type Kept,
  type Lift,
  type Target,
  type Lost,
  type Blower,
  type Flight,
  flightOf,
  FRESH,
  SHEETS,
  SETS,
  type Order,
  LENS,
  SHOP,
  X,
  Z,
  FLAGS,
  CRUMPLED,
  type Track,
} from './paper-kit'
import { layLand, layFirstThrow, hideSheets, scatterPickups, fillOrders } from './paper-level'
import * as P from './props'
import { load, store } from './save'
import { Folded, SHAPES, paper, drawing } from './sheet'
import { Squeeze } from './squeeze'
import { Paper, type Fold, clamp, turnTo, mix } from './wings'
import type { FC } from 'react'
import {
  Vector3,
  Quaternion,
  Mesh,
  Group,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  MeshStandardMaterial,
} from 'three'
import { drawHud, drawDots } from './paper-hud'
import { flyStep, flyAlongSurface, leanIn } from './paper-flight'
export { SHOP } from './paper-kit'

/*
 * Paper plane. A shop drawing of this part, folded, and thrown from the highest roof. Everything lost of the drawing lies about on the part itself:
 * find all of it, and hand it in at the window.
 */
const v_ = new Vector3()
const w_ = new Vector3()
const q_ = new Quaternion()

const u_ = new Vector3()
const r_ = new Quaternion()
const STILL = { x: 0, y: 0 }

// oxlint-disable-next-line react/prefer-function-component -- a game that owns live state; only its HUD is a component
export class Paperplane implements Sub {
  readonly plane: Paper
  readonly model: Folded
  state: 'load' | 'aim' | 'fly' | 'done' | 'won' = 'load'
  readonly kept: Kept
  lifts: Array<Lift> = []
  targets: Array<Target> = []
  lost: Array<Lost> = []
  places: Array<{ at: Vector3; name: string; yaw: number }> = []
  nuts: Array<{ p: Vector3; got: number; gold?: boolean; home?: Vector3 | undefined }> = []
  blowers: Array<Blower> = []
  private readonly blowHerd: Herd
  flags: Array<{ mesh: Mesh; at: Vector3; far: number; from: number }> = []
  private readonly ghost: Paper
  arc: Array<Vector3> = []
  arcAt = ''
  private readonly nutHerd: Herd
  drums: Herd
  bulls: Herd
  columns: P.Columns | null = null
  squeeze: Squeeze
  flight: Flight = flightOf()
  /** Aiming. */
  charge = 0
  power = 0
  aimYaw = 0
  aimPitch = 0
  chain = 0
  chainFor = 0
  bursts = 0
  /** How high above the ground, looked up every tenth of a second. */
  alt = 0
  altFor = 0
  over = 0
  private crush = 0
  lifting: Lift | null = null
  warm = 0
  moored: Herd | null = null
  ropes: Array<{ mesh: Mesh; of: number }> = []
  private readonly vapor: Array<ReturnType<Air['fx']['ribbon']>>
  hintAt = 0
  private tally: Array<[string, string, number]> = []
  window: { at: Vector3; yaw: number; group: Group; hulk: Hulk } | null = null
  /** What a bot would like to know. */
  sites: Array<P.Site> = []
  private setup: Iterator<unknown>
  readonly air: Air
  constructor(air: Air) {
    this.air = air
    const { world, solid } = air
    this.kept = load('paper', world.part.name, structuredClone(FRESH))
    this.plane = new Paper(solid, this.fold())
    this.model = new Folded(world)
    this.ghost = new Paper(solid, this.plane.fold)
    this.dress()
    this.squeeze = new Squeeze(solid, 4.8)
    this.nutHerd = new Herd(P.nut(), air.material, 460)
    this.blowHerd = new Herd(P.blower(), air.material, 16)
    this.drums = new Herd(P.drum(), air.material, 24)
    this.bulls = new Herd(P.bull(1.6), air.material, 12)
    air.stuff.add(this.model.group, this.blowHerd.mesh, this.nutHerd.mesh, this.drums.mesh, this.bulls.mesh)
    this.model.group.visible = false
    this.vapor = [0, 1].map(() => air.fx.ribbon({ wide: 0.018, life: 0.8, color: '#ffffff' }))
    air.crowd = new Crowd(world, air.fx, air.tones, false)
    this.setup = this.build()[Symbol.iterator]() as Iterator<unknown>
  }
  private fold(): Fold {
    const k = this.kept
    return {
      glide: [6.4, 7.8, 9.4, 11.2, 13][k.fold]! + [0, 0.4, 1.2, 2][k.stock]!,
      speed: 6.4 + [0, 0.2, 0.2, 0.3][k.stock]!,
      turn: 1.75 + k.trim * 0.24,
      keep: 0.72 + k.clip * 0.065,
      tough: 0.25 + k.stock * 0.22,
    }
  }
  private dress() {
    this.plane.fold = this.ghost.fold = this.fold()
    this.arcAt = ''
    this.model.fold(Math.min(SHAPES.length - 1, this.kept.fold), this.kept.stock, this.kept.clip > 0)
  }

  // -------------------------------------------------------------- the lie of the land

  private *build() {
    return yield* layLand(this)
  }
  /** Where a throw goes that nobody steers. */
  glide(from: Vector3, yaw: number, pitch: number, v: number, secs: number, step = 1 / 15) {
    const g = this.ghost
    // Read anew every time: the steps change it.
    const ended = () => g.down || g.crumpled
    g.fold = this.plane.fold
    g.crumpled = g.down = false
    g.stall = g.wet = g.thrust = g.low = g.phase = 0
    g.skips = 0
    g.air.set(0, 0, 0)
    g.put(from, yaw, pitch, v)
    g.knock.copy(g.fwd).multiplyScalar(1.5)
    const out: Array<Vector3> = []
    for (let t = 0; t < secs; t += step) {
      g.step(step, STILL)
      if (ended()) {
        break
      }
      out.push(g.p.clone())
    }
    return out
  }
  /** Does somebody who comes through that ring and touches nothing get through what is behind it? If not, no ring. */
  goes(b: Blower) {
    const g = this.ghost
    // Read anew every time: the steps change it.
    const ended = () => g.down || g.crumpled
    g.fold = this.plane.fold
    g.crumpled = g.down = false
    g.stall = g.wet = g.thrust = g.low = g.phase = g.skips = 0
    g.air.set(0, 0, 0)
    g.put(b.p, Math.atan2(b.dir.y, b.dir.x), Math.asin(clamp(b.dir.z, -1, 1)), g.fold.speed * 1.2 + 4)
    g.thrust = 3
    let after = -1
    for (let t = 0; t < 3.5; t += 1 / 40) {
      v_.subVectors(b.to, g.p)
      if (t < 1 && v_.dot(g.fwd) > 0) {
        g.yaw += turnTo(g.yaw, Math.atan2(v_.y, v_.x)) * 0.23
        g.pitch += (Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - g.pitch) * 0.23
      }
      g.step(1 / 40, STILL)
      if (ended()) {
        return false
      }
      if (after < 0 && v_.length() < 1.7) {
        after = 0
      }
      if (after >= 0 && (after += 1 / 40) > 0.5) {
        return true
      }
    }
    return false
  }
  /** Where the first trail ends, and which way it was going. */
  tail: { at: Vector3; yaw: number } | null = null
  first: Vector3 | null = null
  /** The very first throw: a trail of nuts right where it goes by itself, over something worth seeing, and a sheet at the end of it. */
  public *easy() {
    return yield* layFirstThrow(this)
  }
  /** That many nuts lie on the first way. */
  trail = 0
  private sheetLook: { geo: PlaneGeometry; m: ReturnType<typeof paper> } | null = null
  /** Hangs one up. */
  show(at: Vector3, text: string, feature?: Feature) {
    const i = this.lost.length
    if (i >= SHEETS) {
      return
    }
    if (!this.sheetLook) {
      const texture = new CanvasTexture(drawing(this.air.world, 1, 512, 362))
      texture.colorSpace = SRGBColorSpace
      const m = paper(this.air.world.u, texture)
      m.emissive.set('#8fc4ff')
      m.emissiveIntensity = 0.35
      m.emissiveMap = texture
      this.sheetLook = { geo: new PlaneGeometry(1.15, 0.82).rotateX(Math.PI / 2), m }
    }
    const mesh = new Mesh(this.sheetLook.geo, this.sheetLook.m)
    mesh.position.copy(at)
    mesh.castShadow = true
    const got = this.kept.sheets.includes(i)
    this.air.stuff.add(mesh)
    this.lost.push({ at, text, feature, mesh, got, set: i < SETS[0]! ? 0 : i < SETS[0]! + SETS[1]! ? 1 : 2 })
    mesh.visible = !got && this.lost[i]!.set <= this.stage
  }
  /** The sheets of the drawing, each at something that is on it: first the views, then the sections, and the details last, where it is tight. */
  public *hide() {
    return yield* hideSheets(this)
  }
  private get rev() {
    return this.kept.rev !== 0 ? `Rev ${'ABCDEFGHJK'[this.kept.rev % 10]!}. ` : ''
  }
  /** Approved, with remarks: the drawing goes out again, and the wind has it again. */
  private *again() {
    const { air, kept } = this
    kept.rev++
    kept.done = false
    kept.sheets = []
    for (const l of this.lost) {
      air.stuff.remove(l.mesh)
    }
    this.lost = []
    this.first = null
    if (this.window) {
      air.stuff.remove(this.window.group)
      air.solid.more.delete(this.window.hulk)
      this.window = null
    }
    air.board.pop(`Rev ${'ABCDEFGHJK'[kept.rev % 10]!}`, 'The inspector had remarks', 'big sheet')
    air.news('Approved drawing revised one minute later. "Only small changes"')
    yield* this.hide()
    this.save()
    air.game.tell()
  }
  /** Which of the three sets is out there. */
  get stage() {
    const n = this.kept.sheets.length
    return n < SETS[0]! ? 0 : n < SETS[0]! + SETS[1]! ? 1 : 2
  }
  /** Throws since the last find. After some the wind is kind and brings a sheet over from farther off. */
  dry = 0
  private readonly beyond = new Vector3()
  /** Three throws and nothing found: the wind has pity and brings one of them over. */
  private pity() {
    if (this.dry < 3 || !this.air.chart.ready || (this.window && !this.kept.done)) {
      return
    }
    const from = this.places[this.kept.from]!.at
    const l = this.lost.filter((q) => this.isOut(q)).sort((a, b) => a.at.distanceTo(from) - b.at.distanceTo(from))[0]
    if (!l) {
      return
    }
    const way = this.air.chart.way(from, l.at, 1)
    if (!way) {
      return
    }
    // Half of the way that is left, and never higher than a throw gets.
    let long = 0
    for (let i = 1; i < way.length; i++) {
      long += way[i]!.distanceTo(way[i - 1]!)
    }
    let left = Math.max(20, long * 0.55)
    if (left > long - 2) {
      return
    }
    for (let i = 1; i < way.length; i++) {
      const d = way[i]!.distanceTo(way[i - 1]!)
      if (left > d) {
        left -= d
        continue
      }
      const at = way[i - 1]!.clone().lerp(way[i]!, left / d)
      at.z = Math.min(at.z, from.z - Math.hypot(at.x - from.x, at.y - from.y) / (this.plane.fold.glide * 1.3))
      const g = this.air.solid.ground(at.x, at.y, at.z + 0.5, 30)
      if (g && at.z < g.z + 2) {
        at.z = g.z + 2
      }
      if (!this.air.solid.free(at, 0.7, 0.16)) {
        this.air.chart.freeAt(at, 1.2, at)
      }
      l.at.copy(at)
      l.mesh.position.copy(at)
      this.air.board.pop('The wind has moved a sheet')
      return
    }
  }
  isOut(l: Lost) {
    return !l.got && l.set <= this.stage
  }
  /** Small change along the good ways: through the gaps, up the warm air, and from the roof to all of them. */
  public *scatter() {
    return yield* scatterPickups(this)
  }

  // -------------------------------------------------------------- orders

  private is(state: Paperplane['state']) {
    return this.state === state
  }
  fill() {
    fillOrders(this)
  }
  private progress(o: Order, f: Flight) {
    switch (o.what) {
      case 'far':
        return f.far
      case 'long':
        return f.time
      case 'gap':
        return o.id !== undefined && f.through.has(o.id) ? 1 : 0
      case 'land':
        return f.target && this.targets.indexOf(f.target) === o.id ? 1 : 0
      case 'nuts':
      case 'brush':
      case 'blown':
      case 'gaps':
      case 'tight':
      case 'lifts':
      case 'mult':
      case 'climb':
      case 'skim':
      case 'fast':
        return f[o.what]
    }
  }
  check() {
    const { kept: k, flight: f } = this
    for (const o of k.orders.filter((q) => !(this.progress(q, f) < q.n))) {
      k.orders.splice(k.orders.indexOf(o), 1)
      k.filled++
      f.bonus += o.pay
      this.air.board.pop(o.text, `Order filled, ${money(o.pay)}`, 'good')
      this.air.tones.fanfare()
    }
  }

  // -------------------------------------------------------------- a throw

  /** The nearest way to look without a mast or a wall right in front. */
  clear(at: Vector3, yaw: number) {
    for (let i = 0; i < 14; i++) {
      const a = yaw + (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * 0.22
      // Ahead for the throw, and behind for the eye.
      if (
        [-0.09, 0, 0.09].every(
          (d) =>
            !this.air.solid.ray(at, v_.set(Math.cos(a + d), Math.sin(a + d), -0.05).normalize(), 16, 0.35) &&
            !this.air.solid.ray(
              at,
              v_.set(-Math.cos(a + d * 2), -Math.sin(a + d * 2), 0.2).normalize(),
              LENS.back + 1.2,
              0.3,
            ),
        )
      ) {
        return a
      }
    }
    return yaw
  }
  /** After the stamp. */
  private onward() {
    if (this.setupDone) {
      this.setup = this.again()[Symbol.iterator]() as Iterator<unknown>
      this.setupDone = false
    }
    this.ready()
    this.save()
  }
  ready() {
    const { air, plane, model, kept } = this
    const p = this.places[kept.from]!
    this.state = 'aim'
    this.flight = flightOf(kept.fold > 3 ? 1.5 : 1)
    this.charge = this.power = this.over = this.crush = 0
    this.bursts = kept.band
    plane.skips = 2
    this.brush = this.brushFor = 0
    for (const b of this.blowers) {
      b.done = false
    }
    this.ridge = this.under = 0
    air.eager = true
    this.chain = 0
    this.warm = 0
    this.lifting = null
    for (const l of this.lifts) {
      if ((l.used ?? 0) !== 0) {
        l.used = 0
        this.columns?.thin(this.columns.list.indexOf(l), 1)
      }
    }
    this.squeeze.reset()
    this.trod.clear()
    this.owed = 0
    for (const n of this.nuts) {
      n.got = -1
      if (n.home) {
        n.p.copy(n.home)
        n.home = undefined
      }
    }
    plane.crumpled = plane.down = false
    plane.wet = plane.stall = plane.thrust = 0
    plane.air.set(0, 0, 0)
    if (this.kept.throws === 0) {
      this.aimYaw = p.yaw
    }
    this.aimPitch = 0.02
    if (this.window && !kept.done) {
      this.aimYaw = Math.atan2(this.window.at.y - p.at.y, this.window.at.x - p.at.x)
    }
    plane.put(p.at, this.aimYaw, 0.05, 0)
    model.crush(0)
    model.group.visible = true
    for (const v of this.vapor) {
      v.clear()
    }
    if (kept.done || kept.sheets.length < SHEETS || !this.window) {
      this.aimYaw = this.aimYaw !== 0 ? this.aimYaw : p.yaw
    }
    this.pity()
    air.chase.cut(plane, LENS)
    air.board.hint(kept.throws < 3 ? how('[Space] hold, let go to throw', 'Hold Throw, let go to throw') : '')
    this.hintAt = 0
    air.game.tell()
  }
  private go(power: number) {
    const { air, plane, kept } = this
    const sweet = power > 0.86
    const v = (7.6 + kept.arm * 1.7) * mix(0.72, 1, power) * (sweet ? 1.12 : 1)
    this.state = 'fly'
    air.eager = false
    air.pilot.settle()
    kept.throws++
    this.dry++
    plane.put(plane.p, this.aimYaw, this.aimPitch, v)
    plane.knock.copy(plane.fwd).multiplyScalar(1.5)
    this.flight.low = plane.p.z
    air.tones.throwIt(power)
    if (sweet) {
      air.board.pop('Clean throw')
    }
    air.board.hint(
      kept.throws === 1
        ? how('Mouse or [←↑↓→] steer. Down is speed', 'Drag to steer. Down is speed')
        : kept.throws === 2 && kept.band === 0
          ? how('[R] throws again', 'Tap Again to throw again')
          : kept.band > 0
            ? how('[Space] a burst of speed', 'Tap Burst for a burst of speed')
            : '',
    )
    this.hintAt = kept.throws < 3 ? 5 : 0
    air.game.tell()
  }
  gain(n: number) {
    this.flight.pay += n
  }
  frame(real: number) {
    const { air, plane, model, kept } = this
    const { keys } = air.stage
    const { world } = air
    if (this.state === 'load' || !this.setupDone) {
      for (const t = performance.now(); performance.now() - t < (this.state === 'load' ? 14 : spare(4));) {
        if (this.setup.next().done) {
          this.setupDone = true
          break
        }
      }
    }
    if (this.state === 'load') {
      air.game.target.copy(world.part.center)
      return
    }
    const dt = air.pass(real)
    air.pilot.update(real)
    const s = air.pilot
    if (keys.hit('KeyI')) {
      s.turnOver()
      air.board.pop(s.flip ? 'Up is down' : 'Up is up')
    }
    if (keys.hit('KeyL')) {
      s.lock()
    }
    s.hide(this.state === 'aim' || this.state === 'fly')
    const space = keys.down('Space') || (s.held && this.state !== 'done')
    const tap = keys.hit('Space') || s.click()
    if (this.state === 'aim') {
      // The hand turns the view as far as it moves, and there it stays; at the rim it goes on turning.
      if (s.typed || s.bot) {
        this.aimYaw -= s.x * 1.5 * dt
        this.aimPitch = clamp(this.aimPitch + s.y * 0.9 * dt, -0.6, 0.55)
      } else {
        this.aimYaw -= s.dx * 0.0026 + s.rim * 1.3 * dt
        this.aimPitch = clamp(this.aimPitch - s.dy * 0.0018 * (s.flip ? -1 : 1), -0.6, 0.55)
      }
      const n = this.open.length
      if (n > 1) {
        const step = keys.hit('KeyE') ? 1 : keys.hit('KeyQ') ? -1 : 0
        if (step !== 0) {
          kept.from = this.open[(this.open.indexOf(kept.from) + step + n) % n]!
          this.aimYaw = this.places[kept.from]!.yaw
          this.ready()
          air.tones.click()
        }
      }
      if (space) {
        this.charge += dt / 0.85
        this.power = 1 - Math.abs(1 - (this.charge % 2))
        if (Math.floor(this.charge * 14) !== Math.floor((this.charge - dt / 0.85) * 14)) {
          air.tones.charge(this.power)
        }
      } else if (this.charge > 0) {
        this.go(Math.max(0.15, this.power))
      }
      if (this.is('aim')) {
        const p = this.places[kept.from]!.at
        plane.p.copy(p).addScaledVector(plane.fwd, -this.power * 0.5)
        plane.p.z += Math.sin(air.time * 2) * 0.05
        plane.yaw = this.aimYaw
        plane.pitch = this.aimPitch
        plane.bank = 0
        plane.pose()
      }
    } else if (this.state === 'fly') {
      this.air_(dt, tap, real)
    } else if (this.state === 'done') {
      if (this.over < 9) {
        this.over += real
      }
      if (tap || keys.hit('Enter') || keys.hit('KeyR')) {
        this.ready()
        this.save()
      }
      SHOP.forEach((l, i) => {
        if (keys.hit(`Digit${i + 1}`)) {
          this.buy(l.id)
        }
      })
      const n = this.open.length
      if (n > 1) {
        const step = keys.hit('KeyE') ? 1 : keys.hit('KeyQ') ? -1 : 0
        if (step !== 0) {
          this.moveTo(step)
        }
      }
    } else {
      // Won.
      this.over += real
      if (this.over > 3 && (tap || keys.hit('Enter'))) {
        this.onward()
      }
    }
    if (this.is('fly') && keys.hit('KeyR')) {
      this.finish()
    }
    s.dx = s.dy = 0

    // What is seen of it.
    model.group.position.copy(plane.p)
    model.group.quaternion.copy(plane.q)
    if (plane.crumpled) {
      this.crush = Math.min(1, this.crush + dt * 9)
      model.crush(this.crush)
    } else {
      model.bend(plane.v / 14 + Math.abs(plane.wp) * 0.2, plane.stall + 0.2 + this.warm * 0.6, air.time)
    }
    const speed = plane.v / plane.fold.speed
    const fast = clamp((plane.v - 9.5) / 8) * (this.state === 'fly' && !plane.crumpled ? 1 : 0)
    this.vapor.forEach((r, i) =>
      r.add(
        v_
          .copy(plane.p)
          .addScaledVector(plane.right, (i !== 0 ? 1 : -1) * model.span)
          .addScaledVector(plane.fwd, -0.3),
        air.fx.time,
        fast * 0.7,
      ),
    )
    air.tones.air(
      this.state === 'fly' ? plane.v / 14 : 0,
      clamp(1 - plane.close / 1.4) * (this.state === 'fly' ? 1 : 0),
      true,
    )
    // Nobody aims past a rope.
    for (const r of this.ropes) {
      r.mesh.visible = this.state !== 'aim' || r.of !== this.kept.from
    }
    if (this.state === 'done' || this.state === 'won') {
      air.chase.swing += real * 0.16
    } else {
      air.chase.swing *= Math.exp(-real * 5)
    }
    // What tumbles is watched, not followed.
    if (plane.crumpled || plane.down) {
      air.chase.hold ??= air.chase.heading
        .clone()
        .setZ(air.chase.heading.z * 0.4 - 0.12)
        .normalize()
    } else {
      air.chase.hold = null
    }
    air.chase.update(real, plane, LENS, clamp(speed - 1, 0, 1.3))
    // The end is seen from outside, through the window.
    if (this.state === 'won' && this.window) {
      const c = air.stage.camera
      const { at, yaw } = this.window
      const a = yaw + 0.3 + Math.sin(this.over * 0.25) * 0.22
      c.up.set(0, 0, 1)
      v_.set(at.x + Math.cos(a) * 9.5, at.y + Math.sin(a) * 9.5, at.z + 1.4)
      const h = air.solid.ray(at, w_.subVectors(v_, at).normalize(), 9.5, 0.16)
      if (h) {
        v_.copy(at).addScaledVector(w_, Math.max(4, h.d - 0.4))
      }
      c.position.copy(v_)
      c.lookAt(at)
      if (c.fov !== 50) {
        c.fov = 50
        c.updateProjectionMatrix()
      }
      c.updateMatrixWorld()
    }
    air.raise(this.state === 'done' ? 0.24 : this.state === 'won' ? 0.2 : 0, real)
    air.game.target.copy(plane.p)
    // Before the throw one looks at the city, not at the paper.
    if (this.state === 'aim') {
      air.game.target.addScaledVector(plane.fwd, 26)
    }
    // What the pin is on is sharp: the city while one looks for a way, the paper once it flies.
    // On the ground and at the window it looks far off: a close focus breaks the clouds behind into squares.
    air.game.pin =
      this.state === 'aim'
        ? air.game.target
        : this.state === 'done' || this.state === 'won'
          ? this.beyond.copy(air.stage.camera.position).addScaledVector(air.stage.camera.getWorldDirection(w_), 220)
          : plane.p
    air.game.reach = 0.8
    this.scene(dt)
    this.hud(real)
  }
  private setupDone = false
  trod = new Set<number>()
  owed = 0
  stick = { x: 0, y: 0 }
  /** The paper knows a little where one wants to go: towards the next nut of a row, or a sheet that is nearly straight ahead. Whoever steers elsewhere goes elsewhere. */
  lean() {
    leanIn(this)
  }
  /** The nearest of the part from above, how far off that is. */
  home = new Vector3()
  homeAt = 0
  off = 0
  brush = 0
  brushFor = 0
  brushAt = 0
  ridge = 0
  under = 0
  blowFor = 0
  blowTo = new Vector3()
  near = 9
  private air_(dt: number, tap: boolean, real: number) {
    flyStep(this, dt, tap, real)
  }
  /** Close along something: the closer, the finer the finish. It pays, and it feeds the multiplier. */
  along(dt: number, moved: number, real: number) {
    flyAlongSurface(this, dt, moved, real)
  }
  brushed = 'metal'
  unlock(i: number) {
    const { kept, air } = this
    if (i < 0 || kept.open.includes(i)) {
      return false
    }
    kept.open.push(i)
    air.board.pop(this.places[i]!.name, 'Now you can throw from here', 'big')
    air.tones.fanfare(true)
    return true
  }
  found(i: number) {
    const { air, kept, flight: f } = this
    const l = this.lost[i]!
    const was = this.stage
    l.got = true
    this.dry = 0
    l.mesh.visible = false
    kept.sheets.push(i)
    f.sheets++
    const pay = Math.round((90 + kept.sheets.length * 24) * (1 + kept.rev * 0.6))
    f.bonus += pay
    air.board.pop(
      `${this.rev}Sheet ${kept.sheets.length} of ${Math.max(this.lost.length, this.setupDone ? 0 : SHEETS)}`,
      l.text,
      'big sheet',
    )
    air.tones.fanfare(kept.sheets.length === this.lost.length)
    air.linger(0.5, 0.45)
    for (let k = 0; k < 18; k++) {
      air.fx.leaf(
        l.at,
        { x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 6, z: Math.random() * 5 },
        '#cfe6ff',
        0.14,
        1.4,
        2,
      )
    }
    if (kept.sheets.length === 1) {
      air.news('Page of a shop drawing seen flying over town. It was on the drawing')
    }
    if (this.stage > was) {
      for (const q of this.lost) {
        q.mesh.visible = this.isOut(q)
      }
      f.bonus += this.stage * 400
      // And one more place to throw from: the one with most of what is left around it.
      const left = this.lost.filter((q) => this.isOut(q))
      const far = (n: number) => left.reduce((a, q) => a + Math.min(80, q.at.distanceTo(this.places[n]!.at)), 0)
      const next = this.places
        .map((_, n) => n)
        .filter((n) => !kept.open.includes(n))
        .sort((a, b) => far(a) - far(b))[0]
      if (next !== undefined) {
        this.unlock(next)
      }
      air.board.pop(
        this.stage === 1 ? 'All views found' : 'All sections found',
        this.stage === 1 ? 'The sections blew a little further' : 'The details are where it is tight',
        'big sheet',
      )
      air.news(
        this.stage === 1
          ? 'Half the drawing is back. Nobody has asked for the other half'
          : 'Drawing nearly complete. Inspector seen looking for a stamp',
      )
    }
    if (this.setupDone && kept.sheets.length >= this.lost.length) {
      air.news('Drawing complete! The inspector has opened the window')
      this.raise()
    }
    this.save()
  }
  /** The window opens: where drawings are handed in. */
  raise() {
    if (this.window) {
      return
    }
    const { air } = this
    const from = this.places[0]!.at
    const { chart, solid, world } = air
    // Somewhere wide open, far enough from the first roof to be a throw, with a way in.
    const list = this.sites
      .filter((s) => s.flat && s.what !== 'water' && s.z < from.z - 3 && Math.hypot(s.x - from.x, s.y - from.y) > 34)
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
    // One good glide away: what is too flat comes last.
    const flat = (s: P.Site) => (from.z - s.z - 2.5) * 6 < Math.hypot(s.x - from.x, s.y - from.y)
    // And a proper throw, not a hop: the last one is to be remembered.
    const off = (s: P.Site) => Math.abs(Math.hypot(s.x - from.x, s.y - from.y) - 75)
    // Not in the road: the cars know nothing of inspectors.
    const road = (s: P.Site) => (/street|road|rail/.test(s.what) ? 1 : 0)
    list.sort((a, b) => or(+flat(a) - +flat(b), or(road(a) - road(b), flat(a) ? 0 : off(a) - off(b))))
    // It faces the first roof, so that is where the last throw begins.
    if (!this.kept.done) {
      this.kept.from = 0
    }
    let [best, yaw] = [list[0] ?? this.sites[0]!, 0]
    for (const s of list) {
      const a = Math.atan2(from.y - s.y, from.x - s.x)
      v_.set(s.x, s.y, s.z + 2.6)
      const front = w_.set(s.x + Math.cos(a) * 12, s.y + Math.sin(a) * 12, s.z + 6)
      if (
        !solid.free(v_, 2.2, 0.2) ||
        !chart.open(v_.clone().add({ x: Math.cos(a) * 2, y: Math.sin(a) * 2, z: 0 }), front.clone(), 1)
      ) {
        continue
      }
      best = s
      yaw = a
      break
    }
    const group = new Group()
    group.position.set(best.x, best.y, best.z)
    group.rotation.z = yaw
    group.add(air.mesh(P.window_()))
    const m = new MeshStandardMaterial({ map: P.board('INSPECTION · DRAWINGS HERE', 640, 72), roughness: 0.8 })
    m.onBeforeCompile = (s) => relight(s, world.u)
    const sign = new Mesh(P.flatBoard(3.5, 0.42), m)
    sign.position.set(0.2, 0, 3.87)
    group.add(sign)
    air.stuff.add(group)
    const hulk = new Hulk([
      [-0.9, 0, 0.67, 1, 2.5, 0.67],
      [-0.9, 0, 3.95, 1.1, 2.6, 0.5],
      [-0.9, 2, 2.4, 1, 0.5, 1.05],
      [-0.9, -2, 2.4, 1, 0.5, 1.05],
      [-1.85, 0, 2.4, 0.05, 1.5, 1.05],
    ])
    hulk.p.copy(group.position)
    hulk.q.setFromAxisAngle(Z, yaw)
    solid.more.add(hulk)
    this.window = {
      at: new Vector3(best.x + Math.cos(yaw) * 0.1, best.y + Math.sin(yaw) * 0.1, best.z + 2.45),
      yaw,
      group,
      hulk,
    }
    this.lifts = this.lifts.filter((l) => Math.hypot(l.x - best.x, l.y - best.y) > 7)
  }
  deliver() {
    const { air, kept, flight: f, plane } = this
    this.state = 'won'
    this.over = 0
    kept.done = true
    f.bonus += 5000
    plane.down = true
    plane.v = 0
    f.land = 'window'
    air.linger(1.2, 0.3)
    air.tones.stamp()
    setTimeout(() => air.tones.fanfare(true), 500)
    air.tones.cheer(1)
    air.news('APPROVED. First drawing in the history of the city to arrive on time')
    for (let i = 0; i < 90; i++) {
      air.fx.leaf(
        v_
          .copy(must(this.window, 'window').at)
          .add(w_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random()).multiplyScalar(4)),
        { x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 8, z: 2 + Math.random() * 6 },
        ['#ffb52e', '#e8622c', '#6fb7ff', '#ffffff'][i % 4]!,
        0.17,
        4.5,
        1.2,
      )
    }
    this.pay()
  }
  finish() {
    const { air, plane, flight: f, kept } = this
    if (this.state !== 'fly') {
      return
    }
    // Keys pressed in the air buy nothing on the ground.
    air.stage.keys.clear()
    this.state = 'done'
    this.over = 0
    air.slow = 1
    const { p } = plane
    const on = f.land || (plane.crumpled ? 'crumpled' : (air.solid.ground(p.x, p.y, p.z + 0.2, 2)?.what ?? 'air'))
    f.land = on
    if (!plane.crumpled && on !== 'gone') {
      for (const t of this.targets) {
        const d = Math.hypot(t.at.x - p.x, t.at.y - p.y)
        if (d < t.r + 0.3 && Math.abs(t.at.z - p.z) < 1.2) {
          f.target = t
          f.bull = d < 0.5
          if (t.from >= 0 && !kept.open.includes(t.from)) {
            this.unlock(t.from)
          } else {
            air.tones.fanfare()
          }
        } else if (t.from >= 0 && !kept.open.includes(t.from) && p.distanceTo(this.places[t.from]!.at) < 3.4) {
          this.unlock(t.from)
        }
      }
    }
    if (plane.crumpled) {
      air.tones.sad()
    }
    const flag = kept.flags[kept.from]
    if (f.far > Math.max(40, flag?.far ?? 0)) {
      // Lost in the clouds or not: the flag stands on the part.
      const g = on === 'gone' ? null : air.solid.ground(p.x, p.y, p.z + 0.4, 5)
      kept.flags[kept.from] = { x: p.x, y: p.y, z: on === 'water' ? p.z : (g?.z ?? p.z), far: Math.round(f.far) }
      this.plant()
    }
    this.check()
    for (const o of kept.orders) {
      o.age = (o.age ?? 0) + 1
    }
    this.pay()
    this.fill()
    this.save()
  }
  /** One flag for each roof, where its best throw came down: white, bronze, silver, gold. */
  plant() {
    const { air, kept } = this
    for (const q of this.flags) {
      air.stuff.remove(q.mesh)
      q.mesh.geometry.dispose()
    }
    this.flags = Object.entries(kept.flags).map(([from, q]) => {
      const mesh = air.mesh(P.flag(must(FLAGS.filter(([far]) => q.far >= far).at(-1))[1]))
      mesh.position.set(q.x, q.y, q.z)
      air.stuff.add(mesh)
      return { mesh, at: new Vector3(q.x, q.y, q.z + 1.9), far: q.far, from: +from }
    })
  }
  private pay() {
    const { flight: f, kept, air } = this
    const LAND: Record<string, [string, number]> = {
      roof: ['On a roof', 30],
      water: ['In the water', 5],
      deck: ['On a bridge', 45],
      grass: ['On the grass', 20],
      country: ['In a field', 20],
      soil: ['In the dirt', 15],
      paving: ['On the sidewalk', 25],
      street: ['In traffic', 35],
      metal: ['On bare metal', 25],
      crumpled: [CRUMPLED[kept.throws % CRUMPLED.length]!, 0],
      gone: ['Out of tolerance', 0],
      air: ['Somewhere', 5],
      window: ['Approved', 500],
      leaves: ['In a tree', 15],
      trunk: ['In a tree', 15],
    }
    const [where, land] = f.target
      ? [f.bull ? `${f.target.name}, dead center` : f.target.name, f.target.pay * (f.bull ? 2 : 1)]
      : (LAND[f.land] ?? ['Down', 10])
    const base = f.pay + land
    const total = Math.round(base * f.mult + f.bonus)
    this.tally = [
      [`${Math.round(f.far)} m`, f.far > kept.best ? 'Longest so far' : `${Math.round(f.time)} seconds`, 0],
      [where, '', land],
      [`${f.nuts} nuts, ${f.gaps} ${f.gaps === 1 ? 'gap' : 'gaps'}`, `×${f.mult}`, 0],
      ...(f.bonus !== 0
        ? [
            [
              f.sheets !== 0 ? `${f.sheets} ${f.sheets > 1 ? 'sheets' : 'sheet'} and orders` : 'Orders',
              '',
              f.bonus,
            ] satisfies [string, string, number],
          ]
        : []),
    ]
    this.total = total
    kept.cash += total
    kept.earned += total
    kept.air += f.time
    if (f.far > kept.best) {
      kept.best = Math.round(f.far)
    }
    kept.bestPay = Math.max(kept.bestPay, total)
    air.tones.coin()
    if (kept.throws === 6) {
      air.news(`${air.crowd.hats} hats lost in the street. Owners were looking up`)
    }
    if (f.far > 600 && kept.seen < 1) {
      kept.seen = 1
      air.news('Paper plane overtakes the bus. The bus was on time')
    }
    air.board.hint('')
    air.game.tell()
  }
  total = 0
  get open() {
    return this.places.map((_, i) => i).filter((i) => this.kept.open.includes(i))
  }
  moveTo(step: number) {
    const o = this.open
    this.kept.from = o[(o.indexOf(this.kept.from) + step + o.length) % o.length]!
    this.aimYaw = this.places[this.kept.from]!.yaw
    this.air.tones.click()
    this.save()
    this.air.game.tell()
  }
  buy(id: Track) {
    const { kept, air } = this
    const l = must(SHOP.find((s) => s.id === id))
    const step = l.steps[kept[id]]
    if (!step || kept.cash < step[1]) {
      air.tones.no()
      return false
    }
    kept.cash -= step[1]
    kept[id]++
    air.tones.coin()
    air.tones.snap()
    this.dress()
    this.save()
    air.game.tell()
    return true
  }
  save() {
    store('paper', this.air.world.part.name, this.kept)
  }

  // -------------------------------------------------------------- to be seen

  private scene(dt: number) {
    const { air } = this
    const { time } = air
    const eye = air.stage.camera.position
    this.nutHerd.begin()
    q_.setFromAxisAngle(Z, time * 2.2)
    for (const n of this.nuts) {
      if (n.got >= 0) {
        continue
      }
      const d = n.p.distanceTo(eye)
      if (d > 110) {
        continue
      }
      this.nutHerd.put(n.p, q_, (1 + clamp((d - 14) / 70) * 1.5) * (n.gold ? 2 : 1))
    }
    this.nutHerd.end()
    this.blowHerd.begin()
    for (const b of this.blowers) {
      const d = b.p.distanceTo(eye)
      if (d > 150) {
        continue
      }
      this.blowHerd.put(b.p, r_.setFromUnitVectors(X, b.dir), u_.set(1.1, b.r, b.r))
      if (d < 75 && Math.random() < dt * (b.done ? 6 : 26)) {
        const a = Math.random() * 6.28
        u_.crossVectors(b.dir, Math.abs(b.dir.z) > 0.9 ? X : Z).normalize()
        w_.crossVectors(u_, b.dir)
        const k = b.r * Math.sqrt(Math.random()) * 0.9
        air.fx.spark(
          v_
            .copy(b.p)
            .addScaledVector(u_, Math.cos(a) * k)
            .addScaledVector(w_, Math.sin(a) * k),
          { x: b.dir.x * 11, y: b.dir.y * 11, z: b.dir.z * 11 },
          '#dff0ff',
          0.03,
          0.75,
          0.12,
          0,
          1.4,
        )
      }
    }
    this.blowHerd.end()
    for (const q of this.flags) {
      q.mesh.scale.setScalar(1.2 + clamp((q.at.distanceTo(eye) - 12) / 90) * 4)
    }
    if (this.state === 'aim') {
      this.dots()
    }
    for (const l of this.lost) {
      if (this.isOut(l)) {
        l.mesh.rotation.set(0.15 * Math.sin(time * 1.3 + l.at.x), 0, time * 0.9 + l.at.y)
        l.mesh.scale.setScalar((l.at === this.first ? 1.7 : 1.25) + clamp((l.at.distanceTo(eye) - 12) / 60) * 1.6)
        if (Math.random() < dt * 5) {
          air.fx.glow(
            v_.copy(l.at).add(w_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)),
            { x: 0, y: 0, z: 0.7 },
            '#8fc4ff',
            0.35,
            1,
            1.4,
          )
        }
      }
    }
    for (const l of this.lifts) {
      if (l.kind === 'Bonfire' && Math.abs(l.x - eye.x) + Math.abs(l.y - eye.y) < 60) {
        if (Math.random() < dt * 9) {
          air.fx.glow(
            v_.set(l.x, l.y, l.z + 0.8),
            { x: (Math.random() - 0.5) * 0.5, y: (Math.random() - 0.5) * 0.5, z: 1.6 },
            '#ff7a22',
            0.5,
            0.5,
            2.4,
          )
        }
        if (Math.random() < dt * 3) {
          air.fx.spark(
            v_.set(l.x, l.y, l.z + 0.8),
            { x: Math.random() - 0.5, y: Math.random() - 0.5, z: 3 + Math.random() * 2 },
            '#ffb45a',
            0.03,
            1.4,
            0.04,
            -1,
          )
        }
      }
    }
  }
  /** Before the throw: where it would go, as far as one can tell. */
  private dots() {
    drawDots(this)
  }
  private hud(dt: number) {
    drawHud(this, dt)
  }
  Hud: FC = () => {
    // 'use no memo': reads the live game while drawing.
    'use no memo'
    this.air.game.use()
    const { kept } = this
    // On a phone: one big button for the throw, then the places to throw from.
    const hands: Array<ThumbButton> =
      this.state === 'aim'
        ? [
            { code: 'Space', icon: 'paper-plane-tilt', label: 'Throw', big: true },
            ...(this.open.length > 1
              ? ([
                  { code: 'KeyE', icon: 'caret-right', label: 'Next' },
                  { code: 'KeyQ', icon: 'caret-left', label: 'Back' },
                ] as const)
              : []),
          ]
        : this.state === 'fly'
          ? [
              ...(kept.band > 0 ? ([{ code: 'Space', icon: 'lightning', label: 'Burst', big: true }] as const) : []),
              { code: 'KeyR', icon: 'arrow-counter-clockwise', label: 'Again' },
            ]
          : []
    return (
      <>
        <div ref={this.air.board.mount} />
        {hands.length > 0 && <Thumbs buttons={hands} />}
        {this.state === 'load' && <div className="fly-wait">Folding</div>}
        {(this.state === 'done' || this.state === 'won') && (
          <div className={`play-card fly-tally${this.state === 'won' ? ' won' : ''}`}>
            {this.state === 'won' && <div className="fly-stamp">APPROVED</div>}
            <div className="fly-sum">
              {this.tally.map(([a, b, n], i) => (
                <p key={i} style={{ animationDelay: `${i * 0.09}s` }}>
                  <b>{a}</b>
                  <i>{b}</i>
                  <u>{n !== 0 ? money(n) : ''}</u>
                </p>
              ))}
              <h2>{money(this.total)}</h2>
              <p className="fly-have">
                <b>{money(kept.cash)}</b>
                <i>
                  {this.rev}
                  {kept.sheets.length} of {this.lost.length !== 0 ? this.lost.length : SHEETS} sheets
                </i>
              </p>
              {this.open.length > 1 && (
                <p className="fly-from">
                  <button type="button" aria-label="The place before" onClick={() => this.moveTo(-1)}>
                    <Icon n="caret-left" tone="white" size={20} />
                  </button>
                  <span>{this.places[kept.from]!.name}</span>
                  <button type="button" aria-label="The next place" onClick={() => this.moveTo(1)}>
                    <Icon n="caret-right" tone="white" size={20} />
                  </button>
                </p>
              )}
              <button
                type="button"
                className="fly-go"
                onClick={() => {
                  if (this.state === 'won') {
                    this.onward()
                  } else {
                    this.ready()
                    this.save()
                  }
                }}
              >
                {this.state === 'won' ? `Rev ${'ABCDEFGHJK'[(kept.rev + 1) % 10]!}` : 'Throw'}
                <kbd>Space</kbd>
              </button>
            </div>
            <div className="fly-shop">
              {SHOP.map((l, i) => {
                const step = l.steps[kept[l.id]]
                return (
                  <button
                    type="button"
                    key={l.id}
                    disabled={!step || kept.cash < step[1]}
                    onClick={() => this.buy(l.id)}
                  >
                    <kbd>{i + 1}</kbd>
                    <Icon
                      n={l.icon}
                      tone={(['steel', 'sky', 'orange', 'rose', 'steel', 'green', 'gold'] as const)[i]}
                      size={28}
                    />
                    <b>{l.name}</b>
                    <i>{step ? step[0] : 'All of it'}</i>
                    <s>
                      {l.steps.map((_, k) => (
                        <em key={k} data-on={k < kept[l.id]} />
                      ))}
                    </s>
                    <u>{step ? money(step[1]) : ''}</u>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </>
    )
  }
  end() {
    this.save()
    this.model.end()
    this.columns?.end()
    this.moored?.dispose()
    this.nutHerd.dispose()
    this.blowHerd.dispose()
    this.drums.dispose()
    this.bulls.dispose()
  }
}
