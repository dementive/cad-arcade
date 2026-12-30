// The skating physics: one `Sim` per skater, stepped at a fixed rate with the player's `Input`. Deterministic, so a recorded run replays exactly.

import { must, or } from '../../core/must'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { type Gap, type Park, type Rail, UP } from './park'
import { nearestRail, railPoint } from './rails'
import { seeded } from './random'
import {
  ACROSS,
  BODY,
  type BodyKind,
  dirOf,
  FINGER_TIME,
  FINGERFLIPS,
  FLIP_TIME,
  type FlipKind,
  FLIPS,
  GRABS,
  type GrabPose,
  GRINDS,
  LIPS,
  type LipPose,
  MANUALS,
  ODD_GRABS,
  SPECIAL_TIME,
  SPECIALS,
  type SpecialId,
  TIMES,
} from './tricks'
import type { Toys } from './toys'
import { compile, type Feel, M, PRESETS } from './tune'

const { clamp, lerp } = MathUtils

/** What the player is holding. One of these goes into every step. */
export interface Input {
  /** -1 left to 1 right, and -1 back to 1 forward. */
  x: number
  y: number
  /** Shoulder buttons: turns in the air whatever the direction does. */
  spin: number
  jump: boolean
  flip: boolean
  grab: boolean
  grind: boolean
  /** Held, as an alternative to a quick up-down. */
  manual: boolean
  revert: boolean
  /** Pop off the nose instead of the tail. */
  nollie: boolean
}

/** Bails by their reason, counted. */
const noWhys = (): Record<string, number> => ({})

export const noInput = (): Input => ({
  x: 0,
  y: 0,
  spin: 0,
  jump: false,
  flip: false,
  grab: false,
  grind: false,
  manual: false,
  revert: false,
  nollie: false,
})
export const BUTTONS = ['jump', 'flip', 'grab', 'grind', 'manual', 'revert', 'nollie'] as const
export type Button = (typeof BUTTONS)[number]

export type Mode = 'ride' | 'air' | 'grind' | 'bail'

interface Trick {
  name: string
  base: number
  /** What it adds to the multiplier. */
  mult: number
}

export type Event =
  | { type: 'pop'; power: number; nollie?: boolean }
  | { type: 'land'; impact: number; clean: boolean }
  | { type: 'bonk'; hard: number }
  | { type: 'plant'; perfect: boolean }
  | {
      type:
        | 'flip'
        | 'catch'
        | 'stumble'
        | 'push'
        | 'wall'
        | 'getup'
        | 'out'
        | 'secret'
        | 'special'
        | 'switch'
        | 'revert'
        | 'blast'
        | 'bounce'
        | 'shove'
    }
  | { type: 'act'; id: SpecialId }
  | { type: 'quality'; good: boolean }
  | { type: 'grind'; on: boolean }
  | { type: 'lip'; on: boolean }
  | { type: 'bail'; why: string }
  | { type: 'trick'; name: string }
  | { type: 'gap'; gap: Gap }
  | { type: 'chips'; at: Vector3 }
  | { type: 'bank'; points: number; mult: number; text: string; tricks: Array<string>; perfects: number }
  | { type: 'letter'; char: string; got: number }

type Spin = { r: number; p: number; y: number }
export interface Flip extends FlipKind {
  /** Turns so far, and the stretch being turned now. */
  at: Spin
  from: Spin
  to: Spin
  t: number
  duration: number
  count: number
  hand: boolean
  late: boolean
  /** When it was started, and the feet are back on it. */
  from0?: number
  caught?: boolean
}

/** What this run has added up to, for goals. */
const freshTally = () => ({
  combo: 0,
  grind: 0,
  manual: 0,
  air: 0,
  stall: 0,
  perfects: 0,
  reverts: 0,
  switches: 0,
  bodies: 0,
  jets: 0,
  bounces: 0,
  chips: 0,
  mill: 0,
  longest: 0,
  bails: 0,
  gaps: new Set<string>(),
  names: new Map<string, number>(),
  specials: new Set<string>(),
})
export type Tally = ReturnType<typeof freshTally>

/** Points that fill the special meter: ten or so plain tricks. */
export const METER = 9000

const q = new Quaternion()
const a = new Vector3()
const b = new Vector3()
const c = new Vector3()
const d = new Vector3()
const e = new Vector3()
const pv = new Vector3()
const pv2 = new Vector3()

export class Sim {
  mode: Mode = 'ride'
  /** Where the wheels touch, or would. */
  readonly p = new Vector3()
  readonly v = new Vector3()
  /** The board's up, and which way its nose points. */
  readonly up = new Vector3(0, 0, 1)
  readonly nose = new Vector3(1, 0, 0)
  readonly normal = new Vector3(0, 0, 1)
  time = 0
  modeTime = 0
  /** 0..1 while Space is held. */
  crouch = 0
  protected charge = -1
  input = noInput()
  protected last = noInput()
  /** The direction as a trick reads it: -1, 0 or 1 each way. */
  protected dx = 0
  protected dy = 0
  protected lastDy = 0
  /** The quick up-down: when each half was tapped, and when both had been. */
  protected tapped = { y: 0, at: -9 }
  protected ask = { at: -9, nose: false }
  /** In a manual nobody has to hold a button for. */
  protected latched = false
  protected early = { flip: -9, grab: -9, grind: -9, revert: -9 }
  /** How long forward and back have been held, and when forward was last tapped. */
  protected upFor = 0
  protected downFor = 0
  protected upAt = -9
  /** When the wheels were last on something flat. */
  protected flatAt = -9
  /** and where. */
  protected readonly flatP = new Vector3(1e9, 0, 0)

  // Rolling
  /** Steering right now, left positive. */
  turnRate = 0
  /** Which foot leads: 1 as usual, -1 switch. */
  lead: 1 | -1 = 1
  /** Seconds into a push, or -1 between them. */
  kick = -1
  protected kickWait = 0
  /** What speed bleeds down to. Landing tricks raises it for a while. */
  protected cap = 0
  protected boost = 0
  /** Nothing knocks you over just after getting up. */
  protected grace = 0

  // Air
  vert = false
  /** Horizontal, out of the wall we left. */
  readonly wall = new Vector3()
  lipZ = 0
  airTop = 0
  airFrom = 0
  spin = 0
  spinRate = 0
  toLand = 1
  readonly landNormal = new Vector3(0, 0, 1)
  protected predictIn = 0
  /** How high up that is. */
  landZ = 0
  /** Time left to ollie after rolling off something. */
  protected coyote = 0
  /** The steepest the ramp has been on this climb: when it starts to lie down again, that was the lip. */
  protected readonly climb = new Vector3(0, 0, 1)
  /** The ground's normal a stride back. */
  protected readonly settled = new Vector3(0, 0, 1)
  protected floating = 0
  protected spinHeld = 0
  protected spun = false
  /** Time left before another trick, after hitting a wall. */
  locked = 0
  nollie = false
  flip: Flip | null = null
  grab: { name: string; pose: GrabPose; t: number } | null = null
  protected grabsThisAir = 0
  /** The whole skater going over, on top of whatever the board does. */
  body: (BodyKind & { t: number; duration: number }) | null = null
  protected tip = { y: 0, at: -9 }
  /** The special being thrown right now. */
  act: { id: SpecialId; t: number; duration: number } | null = null
  /** Big nuts to dive through, for one of them. */
  rings: Array<{ p: Vector3; d: Vector3 }> = []
  /** Gravity right now: the tune's, and in `OldSim` lowered while hovering. */
  protected g = 0
  protected wallAt = -9
  /** Just wall-rode, so one does not count twice. */
  protected wallTime = 0
  wallriding = false
  /** Space was last pressed, and the head-on wall hit it may still be pressed for. */
  protected plantAt = -9
  /** The fastest level speed of the last moments, and when: climbing a step costs speed that the kick should not. */
  protected fast = { speed: 0, at: -9 }
  protected readonly plantHit = { at: -9, n: new Vector3(), v: new Vector3() }
  /** A foot on the wall, before the kick. */
  plant: { t: number; perfect: boolean; n: Vector3; v: Vector3 } | null = null
  /** When the last kick off a wall was. */
  plantDone = -9
  /** The board turning round after it. */
  protected turning: { from: Vector3; angle: number; t: number } | null = null

  // Balance, for grinds and manuals: past -1 or 1 you are down.
  rail: Rail | null = null
  railD = 0
  railS = 0
  grindStyle = 0
  /** Counts down after a hop from one style to the next. */
  hop = 0
  lip: { pose: LipPose; name: string; t: number } | null = null
  protected lastRail: Rail | null = null
  protected railCool = 0
  balance = 0
  protected balanceV = 0
  /** Seconds of balancing in this combo: it only gets harder. */
  tired = 0
  protected beat = 0
  /** The direction has been let go since getting on, so holding it now means balance. */
  protected freeSteer = false
  protected counted = true
  manual = false
  manualTime = 0
  manualLength = 0
  manualStyle = 0
  /** Counts down through a revert, and how long it keeps the combo open. */
  revert = 0
  link = 0
  /** Counts down while they fight a bad landing. */
  sketch = 0

  // Scoring
  score = 0
  tricks: Array<Trick> = []
  protected live: Trick | null = null
  protected bankIn = 0
  special = 0
  /** Seconds left to throw the special once the meter fills. */
  hot = 0
  best = 0
  bestText = ''
  letters: Array<boolean>
  secret = false
  tally = freshTally()
  perfects = 0
  events: Array<Event> = []
  stats = {
    grinds: 0,
    grindMm: 0,
    verts: 0,
    vertLanded: 0,
    bails: 0,
    landed: 0,
    outs: 0,
    stuck: 0,
    maxAir: 0,
    flips: 0,
    grabs: 0,
    manuals: 0,
    wallrides: 0,
    whys: noWhys(),
  }
  protected used = new Map<string, number>()
  protected gapsThisAir = new Set<Gap>()
  protected floorFrom = -1
  protected blown = -9
  protected blownAt = new Vector3()
  protected railFrom: Rail | null = null
  protected airTricks = 0
  protected railRun = 0

  /** Last good spot to put the skater back. */
  readonly safe = new Vector3()
  protected stillFor = 0
  protected stillAt = new Vector3()
  bailTime = 0
  bailWhy = ''
  frozen = false

  /** Chance, the same every time for the same seed. */
  random = Math.random
  /** The tuning, in play units. Replace its values at any time. */
  readonly k: Feel

  readonly park: Park
  readonly toys: Toys | undefined
  constructor(park: Park, toys?: Toys, k: Feel = compile(PRESETS['Arcade'])) {
    this.park = park
    this.toys = toys
    this.k = k
    this.letters = park.letters.map(() => false)
    this.reset()
  }

  reset(seed = 1) {
    this.random = seeded(seed)
    this.input = noInput()
    this.last = noInput()
    this.dx = this.dy = this.lastDy = 0
    this.early = { flip: -9, grab: -9, grind: -9, revert: -9 }
    this.tapped.at =
      this.ask.at =
      this.upAt =
      this.flatAt =
      this.wallAt =
      this.plantAt =
      this.plantHit.at =
      this.plantDone =
        -9
    this.plant = this.turning = null
    this.upFor = this.downFor = this.tired = this.beat = this.grace = 0
    this.lead = 1
    this.hop =
      this.revert =
      this.link =
      this.sketch =
      this.wallTime =
      this.railCool =
      this.bankIn =
      this.balance =
      this.balanceV =
        0
    this.lastRail = this.railFrom = null
    this.floorFrom = -1
    this.gapsThisAir.clear()
    this.events = []
    this.p.copy(this.park.spawn)
    this.place(this.park.spawn, this.park.spawnDirection)
    this.score = 0
    this.special = 0
    this.hot = 0
    this.best = 0
    this.bestText = ''
    this.tricks = []
    this.live = null
    this.letters.fill(false)
    this.secret = false
    this.used.clear()
    this.time = 0
    this.blown = -9
    this.perfects = 0
    this.tally = freshTally()
    this.toys?.reset()
  }

  /** Stand the skater up near `at`. */
  place(at: Vector3, nose: Vector3) {
    this.mode = 'ride'
    this.modeTime = 0
    this.p.copy(at)
    for (let i = 0; i < 12; i++) {
      this.park.field.normal(this.p, this.normal)
      this.p.addScaledVector(this.normal, -this.park.field.at(this.p))
    }
    this.up.copy(this.normal)
    this.nose.copy(nose)
    this.straighten()
    this.v.copy(this.nose).multiplyScalar(14)
    this.flip = null
    this.grab = null
    this.calm()
    this.rail = null
    this.manual = this.latched = false
    this.vert = false
    this.wallriding = false
    this.charge = -1
    this.crouch = 0
    this.spin = 0
    this.spinRate = 0
    this.turnRate = this.boost = this.coyote = this.floating = this.locked = this.kickWait = 0
    this.kick = -1
    this.cap = this.k.softCap
    this.stillFor = 0
    this.stillAt.copy(this.p)
  }

  /** Drop everything the air was doing. */
  protected calm() {
    this.body = null
    this.act = null
    this.lip = null
    this.rings = []
    this.tip.at = -9
    this.g = this.k.gravity
  }

  protected straighten() {
    this.nose.addScaledVector(this.up, -this.nose.dot(this.up))
    if (this.nose.lengthSq() < 1e-6) {
      this.nose.set(1, 0, 0).cross(this.up)
    }
    if (this.nose.lengthSq() < 1e-6) {
      this.nose.set(0, 1, 0).cross(this.up)
    }
    this.nose.normalize()
  }

  protected setMode(mode: Mode) {
    this.mode = mode
    this.modeTime = 0
  }

  // ---- Scoring

  /** How long a full meter lasts. */
  get hotFor() {
    return 12.5
  }
  /** `worth` is what it does for the multiplier: 0 for the little hops that hold a combo together. */
  protected add(name: string, base: number, worth = 1) {
    const times = this.used.get(name) ?? 0
    this.used.set(name, times + 1)
    const trick = {
      name,
      base: base * [1, 0.75, 0.5, 0.25, 0.1][Math.min(4, times)]! * (this.lead < 0 ? 1.2 : 1),
      mult: worth,
    }
    this.tricks.push(trick)
    if (worth !== 0) {
      this.airTricks++
    }
    this.events.push({ type: 'trick', name })
    this.bankIn = this.k.comboWait
    return trick
  }
  get comboBase() {
    return this.tricks.reduce((t, x) => t + x.base, 0)
  }
  get comboMult() {
    return Math.max(1, Math.round(this.tricks.reduce((t, x) => t + x.mult, 0) * 2) / 2)
  }
  /** The combo as words, without the filler. */
  get comboNames() {
    const real = this.tricks.filter((t) => t.mult > 0 || t.base > 200)
    return (real.length !== 0 ? real : this.tricks).map((t) => t.name)
  }
  protected bank() {
    if (this.tricks.length === 0) {
      return
    }
    const mult = this.comboMult
    const names = this.comboNames
    const points = Math.round((this.comboBase * mult * (1 + Math.min(0.5, this.perfects * 0.1))) / 10) * 10
    const text = names.join(' + ')
    this.score += points
    if (points > this.best) {
      this.best = points
      this.bestText = text
    }
    const before = this.special
    this.special = Math.min(1, this.special + points / METER)
    if (this.special >= 1) {
      if (before < 1) {
        this.events.push({ type: 'special' })
      }
      this.hot = before < 1 ? this.hotFor : Math.min(this.hotFor, this.hot + (points / 5 / METER) * this.hotFor)
    }
    this.events.push({
      type: 'bank',
      points,
      mult,
      text,
      tricks: this.tricks.map((t) => t.name),
      perfects: this.perfects,
    })
    const { tally } = this
    tally.combo = Math.max(tally.combo, points)
    tally.longest = Math.max(tally.longest, names.length)
    for (const t of this.tricks) {
      tally.names.set(t.name, (tally.names.get(t.name) ?? 0) + 1)
    }
    this.tricks = []
    this.live = null
    this.perfects = 0
    this.tired = 0
  }
  protected found(gap: Gap) {
    this.add(gap.name, gap.base)
    this.tally.gaps.add(gap.id)
    this.events.push({ type: 'gap', gap })
  }

  /** Spend half of what is left in the meter. */
  protected throwSpecial(id: SpecialId, duration: number) {
    const { name, base } = SPECIALS[id]
    this.act = { id, t: 0, duration }
    this.hot *= 0.5
    this.special = this.hot > 0 ? 1 : 0
    this.tally.specials.add(id)
    this.events.push({ type: 'act', id })
    return this.add(name, base, 2)
  }

  // ---- What the toys do to you

  blast() {
    this.launch(false)
    this.v.z = this.k.jetSpeed
    this.vert = false
    this.p.z += 0.3
    this.lipZ = this.airFrom = this.airTop = this.p.z
    this.add('Coolant Launch', 300)
    this.tally.jets++
    this.events.push({ type: 'blast' })
  }
  bounce() {
    this.launch(false)
    this.v.z = this.k.ballBounce
    this.add('Ball Bearing Bounce', 500)
    this.tally.bounces++
    this.events.push({ type: 'bounce' })
  }
  shove(away: Vector3) {
    this.v.addScaledVector(away, this.k.shove)
    if (this.mode === 'ride') {
      this.v.addScaledVector(this.normal, -this.v.dot(this.normal))
    }
    this.sketch = 0.6
    this.events.push({ type: 'shove' })
  }
  chips(at: Vector3) {
    this.score += 100
    this.tally.chips++
    this.events.push({ type: 'chips', at })
  }

  // ---- The step

  step(dt: number, input: Input) {
    this.last = this.input
    this.input = { ...input }
    this.time += dt
    this.readTaps()
    for (const key of ['flip', 'grab', 'grind'] as const) {
      if (this.pressed(key)) {
        this.early[key] = this.time
      }
    }
    if (this.pressed('revert') || (input.spin !== 0 && this.last.spin === 0)) {
      this.early.revert = this.time
    }
    if (this.pressed('jump')) {
      this.plantAt = this.time
      this.latePlant()
    }
    this.upFor = this.dy > 0 ? this.upFor + dt : 0
    this.downFor = this.dy < 0 ? this.downFor + dt : 0
    this.modeTime += dt
    const level = Math.hypot(this.v.x, this.v.y)
    if (level >= this.fast.speed || this.time - this.fast.at > 0.25) {
      this.fast = { speed: level, at: this.time }
    }
    for (const key of ['hop', 'revert', 'link', 'sketch', 'railCool', 'coyote', 'locked', 'grace'] as const) {
      this[key] = Math.max(0, this[key] - dt)
    }
    this.toys?.step(dt, this)
    if (this.act && (this.act.t += dt) > this.act.duration) {
      this.act = null
    }
    if (this.railCool === 0) {
      this.lastRail = null
    }
    if (this.mode === 'bail') {
      this.plant = this.turning = null
      this.stepBail(dt)
    } else if (this.plant) {
      this.stepPlant(dt)
    } else {
      if (this.mode === 'ride') {
        this.controlRide(dt)
      } else if (this.mode === 'air') {
        this.controlAir(dt)
      } else {
        this.stepGrind(dt)
      }
      const steps = Math.max(1, Math.ceil((this.v.length() * dt) / 0.45))
      for (let i = 0; i < steps; i++) {
        const h = dt / steps
        if (this.mode === 'ride') {
          this.moveRide(h)
        } else if (this.mode === 'air') {
          this.moveAir(h)
        }
      }
      if (this.v.lengthSq() > this.k.hardCap ** 2) {
        this.v.setLength(this.k.hardCap)
      }
    }
    if (this.turning) {
      this.turnRound(dt)
    }
    this.pickups()
    if (this.bankIn > 0 && this.mode === 'ride' && !this.manual && !this.wallriding && this.revert === 0) {
      this.bankIn -= dt
      if (this.bankIn <= 0) {
        this.bank()
      }
    }
    if (this.hot > 0) {
      this.hot -= dt
      if (this.hot <= 0) {
        this.special = 0
      }
    } else {
      this.special = Math.max(0, this.special - dt * 0.02)
    }
    this.watch(dt)
  }

  /** Up then down, or down then up, quickly: a manual, now or on landing. */
  protected readTaps() {
    const { input: i, k } = this
    const way = (x: number) => (Math.abs(x) >= k.trickZone ? Math.sign(x) : 0)
    this.lastDy = this.dy
    this.dx = way(i.x)
    this.dy = way(i.y)
    if (this.dy === 0 || this.dy === this.lastDy) {
      return
    }
    if (this.dy > 0) {
      this.upAt = this.time
    }
    if (this.tapped.y === -this.dy && this.time - this.tapped.at < k.manualTap) {
      this.ask = { at: this.time, nose: this.dy > 0 }
      this.tapped.at = this.tip.at = -9
    } else {
      this.tapped = { y: this.dy, at: this.time }
    }
  }
  /** Turning in the air, from the direction and the shoulder buttons. */
  protected get turn() {
    return clamp(this.input.x + this.input.spin, -1, 1)
  }

  /** Pressed just now, or a moment too early; using it up. */
  protected wants(key: 'flip' | 'grab') {
    if (this.time - this.early[key] > this.k.trickBuffer) {
      return false
    }
    this.early[key] = -9
    return true
  }
  protected pressed(key: Button) {
    return this.input[key] && !this.last[key]
  }

  // ---- Rolling

  protected controlRide(dt: number) {
    const { input: i, v, normal: n, k, dy } = this
    const flat = n.z > k.flat
    const hot = this.hot > 0

    // Steering: one rate, whatever the speed, and it costs nothing. Back held turns twice as tight, and that does cost.
    const tight = this.downFor > 0 && !this.manual && !this.wallriding
    const most = (tight ? k.turnTight : k.turn) * (this.manual ? k.manualSteer : 1)
    if (i.x !== 0 && !this.wallriding) {
      const want = -i.x * most
      if (this.turnRate * want < 0) {
        this.turnRate = 0
      }
      const step = (most / k.turnTime) * dt
      this.turnRate += clamp(want - this.turnRate, -step, step)
    } else {
      this.turnRate *= Math.exp(-dt * k.turnStop * (tight ? 2.4 : 1))
    }
    if (Math.abs(this.turnRate) > 1e-4) {
      q.setFromAxisAngle(n, this.turnRate * dt)
      v.applyQuaternion(q)
      this.nose.applyQuaternion(q)
    } else {
      this.turnRate = 0
    }

    // Gravity along the surface.
    a.copy(UP).addScaledVector(n, -n.z)
    v.addScaledVector(a, -(this.wallriding ? k.wallGravity : k.rollGravity) * dt)
    // Coming down a ramp the board finds its own way to the bottom.
    if (i.x === 0 && v.z < 0 && n.z < 0.94 && !this.wallriding) {
      b.copy(a).negate().normalize()
      const angle = Math.atan2(c.crossVectors(v, b).dot(n), v.dot(b))
      const most = k.slopeHelp * (1 - n.z) * (this.modeTime < 0.5 ? 3 : 1) * dt
      if (Math.abs(angle) < 1.6) {
        q.setFromAxisAngle(n, clamp(angle, -most, most))
        v.applyQuaternion(q)
        this.nose.applyQuaternion(q)
      }
    }

    // Pushing looks after itself. Crouching pushes smoother, further and uphill.
    const heading = Math.sign(v.dot(this.nose))
    const along: 1 | -1 = heading > 0 ? 1 : heading < 0 ? -1 : this.lead
    let speed = v.length()
    if (speed > 1.5 * M) {
      this.lead = along
    }
    const crouched = this.charge >= 0 && i.jump
    const braking = this.downFor > k.brakeAfter && !this.manual && !this.wallriding
    const lift = hot ? 1.4 * M : 0
    if (this.manual || this.wallriding || braking || this.revert > 0) {
      this.kick = -1
    } else if (crouched) {
      this.kick = -1
      if (speed < k.hustle + lift) {
        this.thrust(k.pushCrouch * dt, k.hustle + lift, along)
      }
    } else {
      const want = (this.upFor > 0.1 ? k.hustle : k.cruise) + lift
      this.kickWait -= dt
      const uphill = v.z > speed * 0.2
      if (this.kick < 0 && this.kickWait <= 0 && speed < want * 0.94 && flat && !uphill) {
        this.kick = 0
      }
      if (this.kick >= 0) {
        const was = this.kick
        this.kick += dt
        if (this.kick > k.pushFrom && this.kick < k.pushFrom + k.pushFor) {
          this.thrust(k.push * dt, want, along)
        }
        if (was <= k.pushFrom && this.kick > k.pushFrom) {
          this.events.push({ type: 'push' })
        }
        if (this.kick > k.pushEvery) {
          this.kick = -1
          // Nearly there: a rest between them.
          this.kickWait = speed < want * 0.6 ? 0 : k.pushEvery * 0.35
        }
      }
    }

    // Slowing: a little for rolling, more above what these wheels like, and the brake.
    this.cap = Math.max(k.softCap + lift, this.cap - k.capFall * dt)
    if (this.boost > 0) {
      const more = Math.min(this.boost, (k.boostMost / k.boostTime) * dt)
      this.boost -= more
      if (speed > 1) {
        v.setLength(speed + more)
      }
      this.cap = Math.max(this.cap, Math.min(k.hardCap, speed + more))
    }
    speed = v.length()
    if (!this.wallriding) {
      v.multiplyScalar(Math.exp(-dt * (speed > this.cap ? k.capBleed : k.drag)))
    }
    if (braking && n.z > 0.656) {
      if (i.x !== 0 && tight) {
        v.setLength(Math.max(0, speed - k.turnDrag * dt))
      } else {
        v.multiplyScalar(Math.exp(-dt * k.brake))
        if (v.length() < Math.max(k.brakeStop, 8.9 * M * (1 - n.z))) {
          v.set(0, 0, 0)
        }
      }
    }
    speed = v.length()

    // The board points the way it rolls, either end first.
    if (speed > 1) {
      a.copy(v).multiplyScalar(along / speed)
      this.nose.lerp(a, 1 - Math.exp(-dt * k.noseFollow))
    }
    this.up.lerp(n, 1 - Math.exp(-dt * k.boardFollow)).normalize()
    this.straighten()

    if (this.wallriding) {
      this.wallTime += dt
      if (this.live) {
        this.live.base += 320 * dt
      }
      this.bankIn = k.comboWait
      if (this.wallTime > k.wallrideTime) {
        this.launch(false)
        v.addScaledVector(n, 1.5 * M)
        return
      }
      if (n.z > 0.5) {
        this.wallriding = false
        this.live = null
      }
    }

    // Revert: slide it round as you come back into a ramp, and the combo lives on.
    if (this.link > k.revertAfter && this.time - this.early.revert < k.revertEarly) {
      this.early.revert = -9
      this.nose.negate()
      this.lead = this.lead === 1 ? -1 : 1
      this.revert = k.revertTime
      this.link = k.revertAfter
      this.bankIn = k.revertAfter
      v.multiplyScalar(k.revertKeep)
      this.add('Revert', 150)
      this.tally.reverts++
      this.events.push({ type: 'revert' })
    }
    const asked = this.time - this.ask.at < k.manualBuffer
    if (
      (asked ||
        (i.manual &&
          (this.pressed('manual') || this.modeTime < k.manualLand || (this.link > 0 && this.revert === 0)))) &&
      !this.manual &&
      !this.wallriding &&
      n.z > k.manualFlat &&
      speed > k.manualFrom
    ) {
      this.manual = true
      this.latched = asked
      this.manualStyle = (asked ? this.ask.nose : dy > 0) ? 1 : 0
      this.ask.at = -9
      this.link = 0
      this.manualTime = 0
      this.manualLength = 0
      this.steady(k.restNew)
      this.stats.manuals++
      this.live = this.add(MANUALS[this.manualStyle]!.name, 100)
    } else if (this.manual) {
      this.manualTime += dt
      this.manualLength += speed * dt
      if (this.live) {
        this.live.base += 200 * dt
      }
      this.bankIn = k.comboWait
      this.tally.manual = Math.max(this.tally.manual, this.manualLength)
      if (this.pressed('flip') || this.pressed('grab')) {
        // Shuffle into another one.
        this.early.flip = this.early.grab = -9
        this.manualStyle = hot ? 5 : (this.manualStyle + 1) % 5
        this.live = hot
          ? this.throwSpecial('facemill', SPECIAL_TIME.facemill)
          : this.add(MANUALS[this.manualStyle]!.name, MANUALS[this.manualStyle]!.base)
        this.balance *= k.switchCalm
        this.balanceV = 0
        this.hop = 0.24
        this.tally.switches++
        this.events.push({ type: 'switch' })
      }
      if (this.wobble(dt, k.manualHard, -i.y)) {
        // Slow enough, you can step off it.
        if (speed > k.slowForgives) {
          this.bail('Lost the balance')
          return
        }
        this.stumble()
        return
      }
      if (!(i.manual || this.latched) || n.z < 0.5 || speed < k.manualStop) {
        this.manual = this.latched = false
        this.live = null
      }
    }

    // A hand down for the coping, or for any edge on the way past.
    if (i.grind && this.railCool === 0 && (this.tryLip() || this.tryGrind())) {
      return
    }

    // Ollie: hold to load, let go to pop.
    if (this.pressed('jump')) {
      this.charge = 0
    }
    if (this.charge >= 0) {
      this.charge += dt
      this.crouch = Math.min(1, this.charge / k.chargeTime)
      if (!i.jump) {
        this.pop()
      }
    } else {
      this.crouch = Math.max(0, this.crouch - dt * k.crouchEase)
    }
  }

  /** Speed along the board, up to `most`. */
  protected thrust(more: number, most: number, along: number) {
    const { v } = this
    const speed = v.length()
    if (speed >= most) {
      return
    }
    if (speed < 0.5) {
      v.addScaledVector(this.nose, along * more)
    } else {
      v.setLength(Math.min(most, speed + more))
    }
  }

  protected pop() {
    const { normal: n, k, v } = this
    const load = clamp(this.charge / k.chargeTime, 0, 1)
    const wallie = this.wallriding
    const height =
      lerp(k.hopLow, k.hopHigh, wallie ? 1 : load) *
      (1 + k.hopFast * clamp(v.length() / k.hustle, 0, 1)) *
      (this.hot > 0 ? 1.1 : 1)
    // Just enough to get there, allowing for the snap that gravity has no part in.
    const { gravity: g, hopFloat: snap } = k
    const power = g * (Math.sqrt(snap * snap + (2 * height) / g) - snap)
    this.nollie = this.input.nollie || (this.upFor > 0 && this.time - this.upAt < 0.33)
    this.charge = -1
    this.coyote = 0
    this.crouch = load
    this.events.push({ type: 'pop', power: load, nollie: this.nollie })
    if (this.mode === 'air') {
      v.z = Math.max(0, v.z) + (this.vert ? this.lipPower(power) : power)
    } else {
      if (wallie) {
        v.addScaledVector(n, 3 * M).setZ(Math.max(0, v.z) + power + k.wallPop)
      } else {
        v.z += n.z < k.vertFrom && v.z > 0 ? this.lipPower(power) : power
      }
      this.launch(n.z < k.vertFrom && !wallie)
      this.p.addScaledVector(n, 0.05)
    }
    this.floating = snap
    this.predictIn = 0
    if (wallie) {
      this.add('Wallie', 300)
    } else {
      this.add(this.vert ? 'Lip Pop' : this.nollie ? 'Nollie' : 'Ollie', this.nollie ? 150 : 50, 0)
    }
  }

  /** What an ollie adds on the way up out of a ramp: most when slow, little when already flying. */
  protected lipPower(power: number) {
    const { k, v } = this
    return power * k.lipPop * Math.max(0, 1 - v.z ** 2 / (2 * k.gravity * k.airMost))
  }

  /** Leave the surface with the speed we have. Up something steep, that is straight up, to come straight back. */
  launch(steep: boolean) {
    const { normal: n, k, v } = this
    // Forward held since the flat is only going faster; pressed on the way up it means over the top.
    const over = steep && this.upFor > k.transferHold && this.upAt > this.flatAt
    this.setMode('air')
    this.manual = this.latched = false
    this.wallriding = false
    this.vert = steep && !over && n.z > -0.5
    if (steep && Math.hypot(n.x, n.y) > 0.1) {
      this.wall.set(n.x, n.y, 0).normalize()
      const speed = v.length()
      // Level, along the lip.
      a.crossVectors(UP, this.wall)
      const along = v.dot(a)
      const up = Math.sqrt(Math.max(0, speed * speed - along * along)) * or(Math.sign(v.z), 1)
      v.copy(a).multiplyScalar(along).setZ(up)
      if (over) {
        // Forward held: on to the deck, or across to the other side.
        v.addScaledVector(this.wall, -speed * k.transferOut)
        v.z *= k.transferUp
      }
    } else {
      this.vert = false
    }
    this.lipZ = this.landZ = this.vert ? this.lipTop() : this.p.z
    this.airFrom = this.airTop = this.lipZ
    this.climb.copy(UP)
    this.spin = 0
    this.spun = false
    // Already turning, or already holding a direction: the spin starts at once.
    this.spinRate = this.input.x !== 0 ? this.turnRate : 0
    this.spinHeld = this.input.x !== 0 ? 9 : 0
    this.turnRate = 0
    this.kick = -1
    this.predictIn = 0
    this.toLand = 1
    this.gapsThisAir.clear()
    this.calm()
    this.floating = this.coyote = 0
    this.comeFrom = this.drift = null
    this.grabsThisAir = 0
    this.airTricks = 0
    this.railFrom = null
    if (this.vert) {
      this.stats.verts++
    }
  }

  /** Does the ground turn away sharply just ahead? The grid rounds every edge off, and wheels would follow it down. */
  protected edgeAhead(speed: number) {
    const f = this.park.field
    const { p, v, normal: n, k } = this
    a.copy(p).addScaledVector(v, k.edgeLook / speed)
    if (f.at(a) < 0.03 * M) {
      return false
    }
    for (let i = 0; i < 2; i++) {
      f.normal(a, c, f.cell)
      a.addScaledVector(c, -f.at(a))
    }
    f.normal(a, c, f.cell)
    if (c.dot(v) <= 0 || Math.min(c.dot(n), c.dot(this.settled)) > k.edgeBend) {
      return false
    }
    // The way we were going before the edge began to round off.
    a.copy(v)
    if (this.settled.dot(v) <= 0 && n.dot(this.settled) < 0.999) {
      a.applyQuaternion(q.setFromUnitVectors(n, this.settled))
    }
    if (a.z < -0.3 * speed) {
      return false
    }
    v.copy(a)
    return true
  }

  /** The real edge of the ramp we are leaving: its deck, if there is one just behind it. */
  protected lipTop() {
    const f = this.park.field
    const { p, wall } = this
    const x = p.x - wall.x * 0.7 * M
    const y = p.y - wall.y * 0.7 * M
    for (let z = p.z + 1.2 * M; z > p.z;) {
      const d = f.xyz(x, y, z)
      if (d < 0.05) {
        return z === p.z + 1.2 * M ? p.z : z
      }
      z -= Math.max(0.05, d * 0.8)
    }
    return p.z
  }

  /** Where the ground is at this spot, looking from just above a kerb down to just below one. */
  protected ground(x: number, y: number, z: number) {
    const { kerb } = this.k
    const f = this.park.field
    let at = z + kerb * 1.1
    if (f.xyz(x, y, at) <= 0) {
      return null
    }
    while (at > z - kerb * 1.2) {
      const d = f.xyz(x, y, at)
      if (d < 0.02) {
        return at - d
      }
      at -= Math.max(0.03, d * 0.9)
    }
    return null
  }

  protected moveRide(h: number) {
    const { v, p, normal: n, park, k } = this
    const f = park.field
    const speed = v.length()
    if (speed < 1e-3) {
      return
    }
    if (n.z > 0.9) {
      this.flatAt = this.time
      this.flatP.copy(p)
      const on = park.floorAt(p)
      if (on >= 0) {
        this.floorFrom = on
      }
    }
    // Is there still ground where the wheels will be next?
    const next = speed * k.stickTime
    const look = Math.max(k.edgeLook, next)
    const drop = f.at(a.copy(p).addScaledVector(v, look / speed))
    // Just back in from a ramp air, fast: the grid rounds the lip off, and that is no reason to let go of the wall.
    const stick = this.modeTime < 0.2 && v.z < -0.3 * speed ? k.stickDrop * 4 : k.stickDrop
    if (this.wallriding) {
      if (drop > k.edgeDrop) {
        this.launch(false)
        this.coyote = k.lateOllie
        return
      }
    } else if (
      (drop > (next > k.edgeLook ? stick : k.edgeDrop) && (next > k.edgeLook || v.z > -0.3 * speed)) ||
      this.edgeAhead(speed)
    ) {
      const steep = n.z < k.vertFrom && v.z > k.lipSpeed
      const loaded = this.charge
      this.launch(steep)
      this.charge = loaded
      this.coyote = k.lateOllie
      if (steep) {
        this.add('Lip Launch', 60, 0)
      }
      return
    }

    const level = n.z > 0.95
    if (level) {
      // A step no higher than a kerb is not there; anything taller is a wall, and walls slide you along.
      const reach = 0.5 * M
      a.copy(p).addScaledVector(v, reach / speed)
      b.copy(a).setZ(p.z + k.kerb)
      if (f.at(b) < 0.08 && this.bump(b, speed)) {
        return
      }
      const far = this.ground(a.x, a.y, p.z)
      if (far !== null && Math.abs(far - p.z) > 0.03 * M && f.normal(c.set(a.x, a.y, far), c).z > 0.95) {
        p.addScaledVector(v, h)
        const here = this.ground(p.x, p.y, p.z)
        if (here !== null) {
          p.z = here
          n.copy(UP)
          v.setZ(0).setLength(speed)
          return
        }
      } else {
        p.addScaledVector(v, h)
      }
    } else {
      p.addScaledVector(v, h)
    }
    a.copy(n)
    pv.copy(v)
    for (let i = 0; i < 2; i++) {
      f.normal(b.copy(p).addScaledVector(n, 0.25), n, f.cell * 1.15)
      p.addScaledVector(n, -clamp(f.at(p), -0.6, 0.6))
    }
    // Rolled up a wall, head on, with Space: a foot on it instead. A ramp is long and curved; a wall is a step from the flat.
    if (
      n.z < 0.5 &&
      p.distanceTo(this.flatP) < M &&
      k.classic === 0 &&
      !this.wallriding &&
      Math.hypot(n.x, n.y) > 0.5 &&
      this.wallPlant(c.set(n.x, n.y, 0).normalize(), pv)
    ) {
      return
    }
    q.setFromUnitVectors(a, n)
    v.applyQuaternion(q)
    // Whatever the surface does, the speed stays.
    v.addScaledVector(n, -v.dot(n)).setLength(speed)
    this.nose.applyQuaternion(q)
    this.up.applyQuaternion(q)
    this.settled.lerp(n, 1 - Math.exp((-speed * h) / (0.4 * M))).normalize()
    if (v.z <= 0 || n.z > 0.9) {
      this.climb.copy(n)
    } else if (n.z < this.climb.z) {
      this.climb.copy(n)
    } else if (this.climb.z < k.vertFrom && n.z > this.climb.z + 0.05 && !this.wallriding) {
      // The top of the ramp. The grid rounds its edge off; we leave as if it had not.
      n.copy(this.climb)
      const loaded = this.charge
      this.launch(true)
      this.charge = loaded
      this.coyote = k.lateOllie
      if (this.vert) {
        this.add('Lip Launch', 60, 0)
      }
      return
    }
    if (n.z < -0.35) {
      this.launch(false)
      v.addScaledVector(n, 2 * M)
    }
  }

  /** Rolled into a wall: lose what went into it and run along it. True when it was one. */
  protected bump(at: Vector3, speed: number) {
    const { v, k, park } = this
    park.field.normal(at, c)
    if (c.z > 0.7) {
      return false
    }
    c.setZ(0).normalize()
    const into = -v.dot(c)
    if (into <= 0.02 * speed) {
      return false
    }
    a.crossVectors(UP, c)
    if (k.classic === 0 && this.wallPlant(c, v)) {
      return true
    }
    const headOn = into > speed * 0.7
    const side = or(
      Math.sign(
        or(headOn && this.input.x !== 0 ? 0 : v.dot(a), this.input.x * Math.sign(or(-a.dot(d.crossVectors(UP, v)), 1))),
      ),
      this.lead,
    )
    v.addScaledVector(c, into)
    if (headOn) {
      v.copy(a).multiplyScalar(side * Math.max(1.2 * M, v.length()))
      v.applyAxisAngle(UP, Math.sign(d.crossVectors(v, c).z) * k.wallTurn)
      if (into > 2.1 * M) {
        this.sketch = Math.max(this.sketch, 0.4)
        this.events.push({ type: 'bonk', hard: clamp(into / (12 * M), 0, 1) })
      }
    } else {
      v.addScaledVector(c, v.length() * 0.035)
      if (into > 4 * M) {
        this.events.push({ type: 'bonk', hard: clamp(into / (12 * M), 0, 1) * 0.6 })
      }
    }
    a.copy(v).normalize()
    this.nose.copy(a).multiplyScalar(this.lead)
    this.straighten()
    return false
  }

  // ---- In the air

  protected predict() {
    const f = this.park.field
    const { k, v, p } = this
    if (this.vert) {
      // Straight up and straight back.
      const [up, down] = [Math.max(0, v.z), Math.min(0, v.z)]
      const fall = this.pull(-1)
      const top = Math.max(0, p.z - this.lipZ + (up * up) / (2 * k.gravity))
      this.toLand = up / k.gravity + (down + Math.sqrt(down * down + 2 * fall * top)) / fall + this.floating
      this.landNormal.copy(this.wall)
      this.landZ = this.lipZ
      return
    }
    // Fly ahead to see where and when this lands.
    a.copy(p)
    b.copy(v)
    let t = this.floating
    a.addScaledVector(b, t)
    const h = 0.02
    while (t < 2.4) {
      b.z -= this.pull(b.z) * h
      a.addScaledVector(b, h)
      t += h
      if (f.at(a) < 0 && b.z < 0) {
        break
      }
    }
    this.toLand = t
    this.landZ = a.z
    f.normal(a, this.landNormal, 1.4)
    if (this.landNormal.z < 0.2) {
      this.landNormal.copy(UP)
    }
  }

  protected controlAir(dt: number) {
    const { input: i, v, k } = this
    if ((this.predictIn -= dt) <= 0) {
      this.predict()
      this.predictIn = 0.05
    }
    this.toLand = Math.max(0.005, this.toLand - dt)
    this.airTop = Math.max(this.airTop, this.p.z)

    // Off the edge a moment ago: it still counts.
    if (this.pressed('jump')) {
      this.charge = 0
    }
    if (this.charge >= 0) {
      this.charge += dt
      this.crouch = Math.min(1, this.charge / k.chargeTime)
      if (!i.jump) {
        if (this.coyote > 0) {
          this.pop()
        }
        this.charge = -1
      }
    } else {
      this.crouch = Math.max(0, this.crouch - dt * k.crouchEase)
    }

    // The path is set. Only the body turns: quickly, and it stops the moment you let go.
    const spin = i.spin !== 0 ? i.spin : i.x
    if (spin !== 0 && this.act?.id !== 'rpm') {
      if (this.spinRate * spin > 0) {
        this.spinRate = 0
      }
      this.spinHeld += dt
      if (i.spin !== 0 || this.spinHeld > k.spinDelay) {
        this.spun = true
        const step = (k.spinFlat / (i.spin !== 0 ? k.spinTimeShoulder : k.spinTime)) * dt
        this.spinRate += clamp(-spin * k.spinFlat - this.spinRate, -step, step)
      }
    } else {
      this.spinRate = 0
      this.spinHeld = 0
    }
    if (this.spinRate !== 0) {
      this.turnInAir(this.spinRate * dt)
    } else if (this.vert && !this.spun) {
      this.comeAbout(dt)
    }
    if (this.vert ? this.spun : !this.spun && !this.act) {
      this.settle(dt)
    }

    // The board levels, and meets whatever is coming.
    if (this.vert) {
      a.copy(this.wall)
    } else {
      a.copy(UP).lerp(this.landNormal, clamp(1 - this.toLand * 3.3, 0, 1))
    }
    b.copy(this.up)
      .lerp(a, 1 - Math.exp(-dt * (this.toLand < 0.25 ? k.airLeanLate : this.vert ? 9 : k.airLean)))
      .normalize()
    q.setFromUnitVectors(this.up, b)
    this.up.copy(b)
    this.nose.applyQuaternion(q)
    this.straighten()

    this.tricksInAir(dt)

    if (i.grind && this.railCool === 0 && this.floating === 0 && ((this.vert && this.tryLip()) || this.tryGrind())) {
      return
    }

    // Flying over something with a name is a gap.
    for (const gap of this.park.gaps) {
      if (!gap.over || this.gapsThisAir.has(gap)) {
        continue
      }
      const { center, radius } = gap.over
      if (Math.hypot(this.p.x - center.x, this.p.y - center.y) < radius && this.p.z > center.z + 0.6) {
        this.gapsThisAir.add(gap)
      }
    }
    if (this.act?.id === 'hover' && !this.vert) {
      a.crossVectors(v, UP)
      if (a.lengthSq() > 1) {
        v.addScaledVector(a.normalize(), i.x * k.hoverSteer * dt)
      }
    }
  }

  /** Nobody is spinning on the way out of a ramp: turn over, to be nose down by the time it matters. */
  protected comeAbout(dt: number) {
    const { nose, k } = this
    a.crossVectors(UP, this.wall)
    // Now, and mirrored in the top of the flight.
    const now = Math.atan2(nose.z, nose.dot(a))
    // Down the way we came up. Without time to turn over, tail first.
    if (this.comeFrom === null) {
      const nose = Math.atan2(-Math.abs(this.v.z) - 0.01, this.v.dot(a))
      const turn = Math.abs(Math.atan2(Math.sin(nose - now), Math.cos(nose - now)))
      this.comeFrom = turn < k.turnAround * (this.toLand - 0.04) ? nose : nose + Math.PI
    }
    const to = this.comeFrom
    let left = Math.atan2(Math.sin(to - now), Math.cos(to - now))
    // Straight up: over whichever shoulder leads.
    if (Math.abs(left) > 3) {
      left = Math.abs(left) * (this.v.dot(a) * this.lead < 0 ? 1 : -1)
    }
    if (Math.abs(left) < 0.01) {
      return
    }
    const rate = clamp(left / Math.max(0.06, this.toLand - 0.06), -k.turnAround, k.turnAround)
    // The board's up is the wall's normal here, so a turn about it is a turn in this plane.
    this.turnInAir(rate * dt)
  }
  protected comeFrom: number | null = null
  /** Turn of the board that is nobody's spin, in radians a second. */
  protected drift: number | null = null

  /**
   * Whole half turns should land straight. Out of a ramp the way down mirrors the way up, so the difference is shared
   * out over the flight. Anywhere else the board just finds the line again after a slide or a bump.
   */
  protected settle(dt: number) {
    const { nose, v, k } = this
    const half = (x: number) => x - Math.PI * Math.round(x / Math.PI)
    if (this.vert) {
      if (this.drift === null) {
        a.crossVectors(UP, this.wall)
        this.drift =
          half(Math.atan2(-Math.abs(v.z) - 0.01, v.dot(a)) - Math.atan2(nose.z, nose.dot(a))) /
          Math.max(0.15, this.toLand - 0.05)
        this.driftFor = Math.max(0.15, this.toLand - 0.05)
      }
      if ((this.driftFor -= dt) > 0) {
        nose.applyQuaternion(q.setFromAxisAngle(this.up, this.drift * dt))
      }
      return
    }
    a.copy(v).addScaledVector(this.up, -v.dot(this.up))
    if (a.length() < 1.5 * M) {
      return
    }
    const off = half(-Math.atan2(c.crossVectors(a, nose).dot(this.up), a.dot(nose)))
    nose.applyQuaternion(q.setFromAxisAngle(this.up, clamp(off, -k.spinFlat * dt, k.spinFlat * dt) * 0.9))
  }
  protected driftFor = 0

  protected tricksInAir(dt: number) {
    const { input: i, v, k, dx, dy } = this
    const dir = dirOf(dx, dy)
    const full = this.hot > 0
    const fits = (id: SpecialId) => full && this.toLand > SPECIAL_TIME[id] + 0.08
    const f = this.flip
    if (
      f &&
      !f.hand &&
      !this.act &&
      f.count < 2 &&
      this.pressed('flip') &&
      f.from0 !== undefined &&
      this.time - f.from0 < k.flipDouble &&
      this.toLand > (1 - f.t) * f.duration + k.flipDoubleTime + 0.03
    ) {
      // Twice, quickly: a double.
      this.early.flip = -9
      const done = f.t * f.duration
      f.count = 2
      f.to = { r: f.roll * 2, p: f.pitch * 2, y: f.yaw * 2 }
      f.duration += k.flipDoubleTime
      f.t = done / f.duration
      this.events.push({ type: 'flip' })
    } else if (this.grab && !this.act && this.pressed('flip') && this.toLand > k.fingerNeeds) {
      this.early.flip = -9
      this.grab = null
      this.live = null
      this.startFlip(FINGERFLIPS[dir], true, FINGER_TIME * k.flipPace)
    } else if (!f && !this.grab && !this.body && this.locked === 0 && this.toLand > k.flipNeeds && this.wants('flip')) {
      if (dx !== 0 && fits('rocket')) {
        this.throwSpecial('rocket', SPECIAL_TIME.rocket)
        v.z = Math.max(v.z, Math.min(Math.max(0, v.z) + k.rocketKick, 1.6 * k.rocketKick))
        this.predictIn = 0
      } else if (dy > 0 && fits('rpm')) {
        const time = SPECIAL_TIME.rpm
        this.throwSpecial('rpm', time)
        this.body = { name: '', base: 0, flip: 0, roll: 5, t: 0, duration: time }
      } else if (fits('five')) {
        this.throwSpecial('five', SPECIAL_TIME.five)
        this.startFlip({ name: '', base: 0, roll: 3, pitch: 1, yaw: 2 }, false, SPECIAL_TIME.five)
      } else {
        this.startFlip(FLIPS[dir], false, FLIP_TIME[dir] * k.flipPace)
      }
    }
    if (this.flip) {
      const f = this.flip
      f.t += dt / f.duration
      // Off the toe at once, round at an even pace, and slower into the feet.
      const u = Math.min(1, f.t / 0.9)
      const e = u * (1.35 - 0.35 * u * u)
      f.at.r = f.to.r * e
      f.at.p = f.to.p * e
      f.at.y = f.to.y * e
      if (f.t >= 0.9 && !f.caught) {
        f.caught = true
        this.events.push({ type: 'catch' })
      }
      if (f.t >= 1) {
        this.endFlip()
      }
    }
    if (
      (i.grab || this.time - this.early.grab < k.trickBuffer) &&
      this.early.grab > 0 &&
      !this.grab &&
      !this.flip &&
      !this.body &&
      this.locked === 0 &&
      this.toLand > k.grabNeeds &&
      this.modeTime > k.grabFrom
    ) {
      this.early.grab = -9
      this.stats.grabs++
      const special = !full ? null : dy < 0 ? 'hover' : dy > 0 ? 'thread' : 'home'
      if (special && fits(special)) {
        this.live = this.throwSpecial(special, SPECIAL_TIME[special])
        this.grab = { name: '', pose: ({ hover: 'hover', thread: 'dive', home: 'superman' } as const)[special], t: 0 }
        if (special === 'hover') {
          v.z = Math.max(v.z, k.hoverKick)
        }
        if (special === 'thread') {
          this.hang()
        }
      } else {
        const kind = (this.grabsThisAir++ !== 0 ? ODD_GRABS : GRABS)[dir]
        this.grab = { name: kind.name, pose: kind.pose, t: 0 }
        this.live = this.add(kind.name, kind.base)
      }
    }
    if (this.grab) {
      this.grab.t += dt
      if (this.live) {
        this.live.base += 380 * dt
      }
      const special = !this.grab.name
      if (special ? !this.act : !i.grab && this.grab.t > k.grabLeast) {
        this.grab = null
        this.live = null
        this.events.push({ type: 'catch' })
      }
    }

    // The whole skater going over is for a full meter: a tap forward or back with nothing else.
    if (dy !== 0 && dy !== this.lastDy && this.ask.at !== this.time && full) {
      this.tip = { y: dy, at: this.time }
    }
    if (this.flip || this.grab || i.flip || i.grab) {
      this.tip.at = -9
    } else if (
      this.time - this.tip.at > 0.11 &&
      this.time - this.tip.at < 0.4 &&
      !this.body &&
      !this.act &&
      this.toLand > k.bodyTime + 0.05
    ) {
      const kind = dx !== 0 ? (this.tip.y < 0 ? BODY.mc : BODY.rodeo) : this.tip.y < 0 ? BODY.back : BODY.front
      this.tip.at = -9
      this.hot *= 0.5
      this.body = { ...kind, t: 0, duration: k.bodyTime }
      this.events.push({ type: 'flip' })
    }
    if (this.body) {
      this.body.t += dt / this.body.duration
      if (this.body.t >= 1) {
        this.endBody()
      }
    }
  }

  protected startFlip(kind: FlipKind, hand: boolean, duration = 0.46) {
    const late = !hand && !this.act && this.modeTime > this.k.lateAfter && this.toLand < this.k.lateBefore
    this.flip = {
      ...kind,
      at: { r: 0, p: 0, y: 0 },
      from: { r: 0, p: 0, y: 0 },
      to: { r: kind.roll, p: kind.pitch, y: kind.yaw },
      t: 0,
      duration,
      count: 1,
      hand,
      late,
      from0: this.time,
    }
    this.stats.flips++
    this.events.push({ type: 'flip' })
  }
  protected endFlip() {
    const f = this.flip
    this.flip = null
    if (!f?.name) {
      return
    }
    this.add((f.late ? 'Late ' : '') + TIMES[f.count]! + f.name, f.base * f.count * (f.late ? 1.4 : 1))
  }
  protected endBody() {
    const b = this.body
    this.body = null
    if (!b?.name) {
      return
    }
    this.tally.bodies++
    // The name counts the turns it was mixed with.
    const turned = Math.round(Math.abs(this.spin) / Math.PI) * 180
    this.add(b.name === 'McTool' ? `McTool ${Math.max(360, turned + 180)}` : b.name, b.base)
  }
  /** Hang big nuts along the way down. */
  protected hang() {
    this.rings = []
    a.copy(this.p)
    b.copy(this.v)
    for (let t = 0; t < this.toLand - 0.15; t += 0.02) {
      b.z -= this.k.gravity * 0.02
      a.addScaledVector(b, 0.02)
      if (t > 0.12 && Math.floor(t / 0.24) > Math.floor((t - 0.02) / 0.24)) {
        this.rings.push({ p: a.clone().addScaledVector(this.up, 2.4), d: b.clone().normalize() })
      }
    }
  }

  protected turnInAir(angle: number) {
    this.nose.applyQuaternion(q.setFromAxisAngle(this.up, angle))
    this.spin += angle
  }

  /** Gravity, going up or down at `vz`. The hover board goes up like any other. It just does not fall so much as reconsider. */
  protected pull(vz: number) {
    return this.k.gravity * (vz < 0 && this.act?.id === 'hover' ? this.k.hoverGravity : 1)
  }

  protected moveAir(h: number) {
    if (this.plant) {
      return
    }
    const { v, p, park, k } = this
    const f = park.field
    if (this.floating > 0) {
      this.floating = Math.max(0, this.floating - h)
    } else {
      v.z -= (this.vert && p.z < this.lipZ ? Math.min(this.pull(v.z), k.rollGravity) : this.pull(v.z)) * h
    }
    p.addScaledVector(v, h)
    if (this.vert) {
      // On rails, more or less: a plane standing on the lip, which follows the lip if that bends.
      const z = Math.min(p.z, this.lipZ) - 0.4 * M
      const gap = f.xyz(p.x, p.y, z)
      if (Math.abs(gap) < M && f.at(p) > 0) {
        f.normal(a.set(p.x, p.y, z), b, 1).setZ(0)
        if (b.lengthSq() > 0.01) {
          c.crossVectors(UP, this.wall)
          const along = v.x * c.x + v.y * c.y
          this.wall.lerp(b.normalize(), 1 - Math.exp(-h * 24)).normalize()
          c.crossVectors(UP, this.wall)
          v.x = c.x * along
          v.y = c.y * along
        }
        p.addScaledVector(this.wall, clamp((k.hugGap - gap) * (1 - Math.exp(-h * k.hugPull)), -0.1 * M, 0.1 * M))
      }
      if (v.z < 0 && p.z < this.lipZ) {
        const d = f.at(p)
        if (d < 0.3 * M) {
          const n = f.normal(p, e, f.cell)
          // Not on the rounded top of it: under that.
          if (n.z > -0.3 && (n.z < k.vertFrom || p.z < this.lipZ - 0.5 * M)) {
            p.addScaledVector(n, -d + 0.01)
            this.touchdown(n, Math.max(0, -v.dot(n)))
            return
          }
        }
        // Past the end of the ramp: just falling now.
        if (p.z < this.lipZ - M) {
          this.vert = false
        }
      }
    }
    const d = f.at(p)
    if (d > 0) {
      if (
        d < k.wallReach &&
        k.classic === 0 &&
        !this.vert &&
        (this.input.grind || this.time - this.early.grind < k.trickBuffer)
      ) {
        this.nearWall(d)
      }
      return
    }
    if (this.vert && p.z > this.lipZ - 0.6 * M) {
      // Along the lip into something: out of it sideways, never on top of it.
      f.normal(p, b, f.cell).setZ(0)
      if (b.lengthSq() < 0.2) {
        b.copy(this.wall)
      }
      b.normalize()
      p.addScaledVector(b, Math.min(-d, 12 * h * M))
      if (d < -0.5 * M) {
        // Nowhere to go that way: over it, then.
        this.vert = false
        p.addScaledVector(f.normal(p, b, f.cell), -d)
      }
      v.addScaledVector(b, Math.max(0, -v.dot(b)))
      return
    }
    const n = f.normal(p, e, f.cell)
    const into = -v.dot(n)
    p.addScaledVector(n, -d + 0.01)
    if (into <= 0) {
      return
    }
    if (n.z < -0.25) {
      v.addScaledVector(n, into * k.headBounce)
      return
    }
    // Going up something in the plane of a ramp is not landing on it.
    if (this.vert && v.z > 0) {
      v.addScaledVector(n, into)
      return
    }
    this.touchdown(n, into)
  }

  /** In the air, grind held, close to a wall and going more along it than into it: it takes you. */
  protected nearWall(gap: number) {
    const { p, v, k } = this
    const n = this.park.field.normal(p, e, this.park.field.cell)
    if (n.z > 0.6 || n.z < -0.25 || this.time - this.wallAt <= k.wallAgain) {
      return
    }
    const level = Math.hypot(v.x, v.y)
    if (level < k.wallrideSpeed) {
      return
    }
    // Sine of the angle between the way we fly and the wall: negative is away from it.
    const into = -(v.x * n.x + v.y * n.y) / or(level * Math.hypot(n.x, n.y), 1)
    if (into < -0.35 || into > Math.sin(k.wallAngle)) {
      return
    }
    p.addScaledVector(n, -gap + 0.01)
    this.touchdown(n, Math.max(0, -v.dot(n)))
  }

  /**
   * Head on into a wall, `n` out of it and `vin` the way in. With Space just pressed, or soon to be, a foot goes on the wall.
   * Otherwise the hit is remembered for a moment, in case Space comes late.
   */
  protected wallPlant(n: Vector3, vin: Vector3) {
    const { k } = this
    if (
      this.plant ||
      this.wallriding ||
      this.vert ||
      this.body ||
      this.act ||
      (this.mode !== 'air' && this.mode !== 'ride')
    ) {
      return false
    }
    const level = Math.hypot(vin.x, vin.y)
    if (level < k.plantSpeed || -(vin.x * n.x + vin.y * n.y) < level * Math.cos(k.plantAngle)) {
      return false
    }
    // What it was a moment ago, if the wall's foot has already slowed us.
    if (level > 0 && this.fast.speed > level && this.time - this.fast.at < 0.25) {
      pv2.copy(vin).multiplyScalar(this.fast.speed / level)
      vin = pv2
    }
    if (this.time - this.plantAt > k.plantBefore) {
      this.plantHit.at = this.time
      this.plantHit.n.copy(n)
      this.plantHit.v.copy(vin)
      return false
    }
    this.startPlant(n, vin, this.time - this.plantAt <= k.plantPerfect)
    return true
  }

  /** Space, just after the wall. */
  protected latePlant() {
    const h = this.plantHit
    if (this.plant || this.mode === 'bail' || this.time - h.at > this.k.plantAfter) {
      return
    }
    const perfect = this.time - h.at <= this.k.plantPerfect
    h.at = -9
    this.startPlant(h.n, h.v, perfect)
  }

  protected startPlant(n: Vector3, vin: Vector3, perfect: boolean) {
    const { v, p, park } = this
    const out = new Vector3().copy(n)
    const was = new Vector3().copy(vin)
    this.plantAt = this.plantHit.at = -9
    if (this.mode !== 'air') {
      this.launch(false)
      // Rolled up to it: the last step to the wall.
      let g = 0
      while (g < 2.5 * M && park.field.xyz(p.x - out.x * g, p.y - out.y * g, p.z + 0.5) > 0.4) {
        g += 0.1
      }
      p.addScaledVector(out, -Math.max(0, g - 0.3))
    }
    this.charge = -1
    this.coyote = this.floating = 0
    this.predictIn = 0
    v.set(0, 0, 0)
    this.up.copy(UP)
    this.nose.copy(out).negate().multiplyScalar(this.lead)
    this.plant = { t: 0, perfect, n: out, v: was }
    if (perfect) {
      this.perfects++
    }
    this.add(perfect ? 'Perfect Wallplant' : 'Wallplant', perfect ? 650 : 400)
    this.events.push({ type: 'wall' })
  }

  /** Squashed on the wall; then off it, back the way we came, and up. */
  protected stepPlant(dt: number) {
    const pl = must(this.plant, 'plant')
    const { v, k } = this
    pl.t += dt
    this.bankIn = k.comboWait
    v.set(0, 0, 0)
    if (pl.t < k.plantTime) {
      return
    }
    const level = Math.hypot(pl.v.x, pl.v.y)
    const along = pl.v.x * pl.n.x + pl.v.y * pl.n.y
    // Mirrored in the wall, and pulled square to it: it is a kick, not a bounce.
    a.set(pl.v.x - 2 * along * pl.n.x, pl.v.y - 2 * along * pl.n.y, 0)
      .normalize()
      .lerp(pl.n, 0.5)
      .normalize()
    v.copy(a).multiplyScalar(Math.max(k.plantSpeed, level * k.plantKeep * (pl.perfect ? 1.1 : 1)))
    v.z = k.plantUp * (pl.perfect ? 1.2 : 1)
    this.p.addScaledVector(pl.n, 0.2)
    b.copy(pl.n).negate()
    this.turning = { from: b.clone(), angle: Math.atan2(b.x * a.y - b.y * a.x, b.x * a.x + b.y * a.y), t: 0 }
    this.airFrom = this.airTop = this.lipZ = this.landZ = this.p.z
    this.spin = this.spinRate = this.spinHeld = 0
    this.plantDone = this.time
    this.events.push({ type: 'plant', perfect: pl.perfect })
    this.plant = null
  }

  /** The board comes round to where it is going, over a moment. */
  protected turnRound(dt: number) {
    const t = must(this.turning, 'turning')
    t.t += dt
    const u = this.mode === 'air' ? Math.min(1, t.t / 0.26) : 1
    this.nose
      .copy(t.from)
      .applyAxisAngle(UP, t.angle * u * u * (3 - 2 * u))
      .multiplyScalar(this.lead)
    if (u >= 1) {
      this.turning = null
    }
  }

  /** Does the wall under us come out to meet us, or go straight down? */
  protected curvesOut() {
    const { p, park } = this
    return park.field.xyz(p.x, p.y, p.z - 1.2 * M) < -0.05 * M
  }

  /** Asked for, fast enough, and more along the wall than into it. */
  protected canWallride(n: Vector3) {
    const { v, k } = this
    const level = Math.hypot(v.x, v.y)
    const square = Math.abs(v.x * n.x + v.y * n.y) / or(level * Math.hypot(n.x, n.y), 1)
    const hand = this.input.grind || this.time - this.early.grind < k.trickBuffer
    return (
      hand &&
      square < Math.sin(k.wallAngle) &&
      level > k.wallrideSpeed &&
      this.time - this.wallAt > k.wallAgain &&
      !this.flip &&
      !this.grab &&
      !this.body
    )
  }

  /** Into a wall, wheels nowhere near it. It takes the speed that went into it and nothing else, or you ride it. */
  protected hitWall(n: Vector3, into: number) {
    const { v, k } = this
    const ride = this.canWallride(n)
    v.addScaledVector(n, into)
    if (ride) {
      this.wallAt = this.time
      this.early.grind = -9
      this.endAir()
      this.normal.copy(n)
      q.setFromUnitVectors(this.up, n)
      this.nose.applyQuaternion(q)
      this.up.copy(n)
      this.straighten()
      this.wallriding = true
      this.wallTime = 0
      this.stats.wallrides++
      this.setMode('ride')
      this.live = this.add('Wallride', 250)
      this.events.push({ type: 'wall' })
      if (this.input.jump) {
        this.charge = 0
      }
      return
    }
    v.addScaledVector(n, 0.02 * into)
    if (into > 2.5 * M) {
      this.locked = k.wallLock
      this.events.push({ type: 'bonk', hard: clamp(into / (12 * M), 0, 1) })
    }
    this.predictIn = 0
  }

  /** Half turns of this flight, counting a good part of the last one. */
  protected get halves() {
    const turned = Math.abs(this.spin)
    const whole = Math.floor(turned / Math.PI + 1e-3)
    const half = whole + (turned - whole * Math.PI > this.k.spinCounts ? 1 : 0)
    // Coming back down a ramp takes one anyway.
    return Math.max(0, half - (this.vert ? 1 : 0))
  }

  /** Name and count what the flight was, on landing or on a rail. */
  protected endAir() {
    const half = this.halves
    if (half >= 1) {
      // A spin makes everything done in it worth more.
      const more = [1, 1.5, 2, 3, 4, 5, 6][Math.min(6, half)]!
      if (this.airTricks !== 0) {
        for (const t of this.tricks.slice(-this.airTricks)) {
          t.base *= more
        }
      }
      this.add(
        `${half * 180} ${half > 2 ? 'Spindle Spin' : half > 1 ? 'Full Rev' : 'Index'}`,
        half * 150,
        this.airTricks !== 0 ? 0 : 1,
      )
    }
    for (const gap of this.gapsThisAir) {
      this.found(gap)
    }
    this.gapsThisAir.clear()
    this.calm()
    this.comeFrom = this.drift = null
    this.spin = this.spinRate = this.coyote = this.floating = 0
  }

  protected touchdown(n: Vector3, into: number) {
    const { v, k } = this
    const steep = n.z < 0.34
    // Head on into a wall with Space: a foot on it, whatever a rounded corner of the grid says about the slope.
    if (
      n.z < 0.5 &&
      !this.vert &&
      this.k.classic === 0 &&
      Math.hypot(n.x, n.y) > 0.5 &&
      !this.canWallride(n) &&
      this.wallPlant(b.set(n.x, n.y, 0).normalize(), v)
    ) {
      return
    }
    if (steep && !this.vert && !(v.z < 0 && this.curvesOut())) {
      this.hitWall(n, into)
      return
    }
    // The steep part of a transition is wall enough for somebody who asks.
    if (n.z < 0.6 && !this.vert && this.canWallride(n)) {
      this.hitWall(n, into)
      return
    }
    const was = v.length()
    // How far round the board is from the way we fly, seen from above it.
    a.copy(v).addScaledVector(this.up, -v.dot(this.up))
    const round = a.length() > 1.2 * M ? Math.atan2(c.crossVectors(a, this.nose).dot(this.up), a.dot(this.nose)) : null
    v.addScaledVector(n, into)
    // Back into a ramp the way you left it: all of the speed comes too.
    if (this.vert && v.length() > was * 0.5) {
      v.setLength(was)
    }
    this.normal.copy(n)
    this.settled.copy(n)
    q.setFromUnitVectors(this.up, n)
    this.nose.applyQuaternion(q)
    this.up.copy(n)
    this.straighten()
    if (round !== null && v.length() > 0.5) {
      this.nose.copy(v).normalize().applyQuaternion(q.setFromAxisAngle(n, round))
      this.straighten()
    }

    const speed = v.length()
    let line = v.dot(this.nose)
    let off = speed > M ? Math.acos(clamp(Math.abs(line) / speed, 0, 1)) : 0
    const safe = this.grace > 0
    // Not finished is a fall. Nearly finished is a fright.
    let rough = false
    if (off > k.bailAngle && !this.spun && !this.flip && !this.grab && !this.body) {
      // Nobody asked to be turned this far: a fright at most.
      line = Math.sign(line !== 0 ? line : 1) * speed
      this.nose.copy(v).multiplyScalar(1 / line)
      this.straighten()
      off = 0
      rough = true
    }
    const late = (done: number, enough: number, nearly: number) => {
      if (done >= enough) {
        return false
      }
      rough = true
      return done < nearly && !safe
    }
    const { flip, body, grab } = this
    if (flip && late(flip.t, k.flipDone, k.flipNearly)) {
      this.bail('Landed on the edge')
      return
    }
    if (body && late(body.t, k.bodyDone, k.bodyDone - 0.1)) {
      this.bail('Under-rotated')
      return
    }
    if (grab) {
      rough = true
      if (!safe && (this.input.grab || this.act) && !(this.act && this.act.duration - this.act.t < k.grabOut)) {
        this.bail('Held on too long')
        return
      }
      if (!safe && !this.act && k.grabLeast - grab.t > k.grabOut) {
        this.bail('Held on too long')
        return
      }
    }
    if (speed > k.slowForgives && off > k.bailAngle && !safe) {
      this.bail('Bad runout')
      return
    }
    if (flip) {
      this.endFlip()
    }
    if (body) {
      this.endBody()
    }
    const airTime = this.modeTime
    this.grab = null
    this.live = null

    // Only what goes the way the board points is kept.
    if (speed > 0.5) {
      v.copy(this.nose).multiplyScalar(line)
    }
    if (Math.abs(line) > 1.5 * M) {
      this.lead = line < 0 ? -1 : 1
    }
    const sketchy = rough || (off > k.sketchAngle && speed > k.slowForgives * 0.5)

    // Name what just happened.
    const did = this.airTricks > 0 || this.halves > 0
    const high = this.airTop - this.airFrom
    const { vert } = this
    this.stats.maxAir = Math.max(this.stats.maxAir, high)
    if (vert) {
      this.stats.vertLanded++
      this.tally.air = Math.max(this.tally.air, high)
      if (high > 4) {
        this.add(`${this.park.mm(high)} mm Air`, high * 45, 0)
      }
    } else if (this.airFrom - this.p.z > 5 * M) {
      this.add('Rapid Plunge', 600)
    } else if (this.p.z - this.airFrom > 0.8 * M && n.z > 0.7) {
      this.add('Step-Up', 300)
    }
    const { airTricks } = this
    this.endAir()
    if (n.z > 0.7 && airTime > 0.3 && this.floorFrom >= 0) {
      const to = this.park.floorAt(this.p)
      const gap =
        to >= 0 && to !== this.floorFrom
          ? this.park.gaps.find((g) => g.floors?.includes(to) && g.floors.includes(this.floorFrom))
          : undefined
      if (gap) {
        this.found(gap)
      }
    }
    // How was it?
    const mine = airTricks !== 0 ? this.tricks.slice(-airTricks) : []
    if (sketchy) {
      this.sketch = k.sketchTime
      v.multiplyScalar(rough ? k.stumbleKeep : 0.85)
      if (did) {
        for (const t of mine) {
          t.base *= k.sketchPay
        }
        this.events.push({ type: 'quality', good: false })
      }
    } else {
      if (did && airTime > k.cleanAir && off < k.cleanAngle && speed > 5 * M) {
        this.perfects++
        this.tally.perfects++
        this.events.push({ type: 'quality', good: true })
      }
      // Landing it clean is worth a push.
      this.boost = Math.min(k.boostMost, (mine.reduce((t, x) => t + x.base, 0) / 100) * k.boostPer)
    }
    this.link = vert ? k.revertWindow + k.revertAfter : 0
    this.stats.landed++
    this.events.push({ type: 'land', impact: clamp(into / (14 * M), 0, 1), clean: !sketchy })
    if (this.tricks.length !== 0) {
      this.bankIn = Math.max(k.comboWait, vert ? k.revertWindow + 0.05 : 0)
    }
    this.vert = false
    this.setMode('ride')
    this.crouch = 0
    this.charge = this.input.jump ? 0 : -1
    this.kickWait = 0.25
  }

  /** Off balance but on your feet: the combo is gone, the ride is not. */
  protected stumble() {
    this.manual = this.latched = false
    this.live = null
    this.tricks = []
    this.perfects = 0
    this.tired = 0
    this.sketch = this.k.sketchTime
    this.grace = Math.max(this.grace, 0.2)
    this.v.multiplyScalar(this.k.stumbleKeep)
    this.events.push({ type: 'stumble' })
  }

  // ---- Grinds

  /** A fresh start on the balance: easier for a new edge, harder for the same one again. */
  protected steady(rest: number) {
    this.tired = Math.max(0, this.tired - rest)
    this.balance = this.balanceV = 0
    this.freeSteer = false
  }

  protected tryGrind(reach = this.k.reach) {
    const { k, dx: x, dy: y, v } = this
    const airborne = this.mode === 'air'
    // On the way down a ramp the coping is behind you.
    if (this.vert && v.z < 0) {
      return false
    }
    d.copy(this.p).addScaledVector(airborne && !this.vert ? UP : this.up, k.reachOrigin)
    const hit = nearestRail(this.park, d, reach, v, this.lastRail, this.toys?.mill?.rail, 0.35)
    if (!hit) {
      return false
    }
    railPoint(hit.rail, hit.d, a, b)
    if (a.z > this.p.z + (airborne && !this.vert ? k.reachUp : k.reachOrigin)) {
      return false
    }
    // Room for the rider?
    if (this.park.field.xyz(a.x, a.y, a.z + 3) < 1) {
      return false
    }
    let s = v.dot(b)
    const side = Math.abs(this.nose.dot(b))
    // Which way along it? The way we go, else the way the player leans, else the way the board points.
    c.crossVectors(v, UP)
    const sign =
      Math.abs(s) > 0.2 * v.length() + 0.1
        ? Math.sign(s)
        : or(or(Math.sign(this.input.x * c.dot(b)), Math.sign(this.nose.dot(b))), 1)
    s = sign * Math.max(0, s * sign)
    // Caught upside down is a trick too.
    const { flip } = this
    const dark = flip !== null && flip.roll !== 0 && flip.t > 0.25 && flip.t <= 0.6
    if (flip && flip.t > 0.6) {
      this.endFlip()
    }
    if (this.body && this.body.t > 0.6) {
      this.endBody()
    }
    this.flip = null
    this.grab = null
    const from = airborne ? this.railFrom : null
    // Is the rail still ahead of us, or did we cross it first?
    const outside = c.subVectors(a, this.p).setZ(0).dot(v) < 0
    if (airborne) {
      this.endAir()
    }
    this.calm()
    const hopped =
      from &&
      this.park.gaps.find((g) => g.rails?.includes(from.id) && g.rails.includes(hit.rail.id) && from !== hit.rail)
    if (hopped) {
      this.found(hopped)
    }
    const same = this.railBefore === hit.rail && this.tricks.length > 0
    this.railBefore = this.rail = hit.rail
    this.railD = hit.d
    this.railS = s + sign * k.grindBoost
    this.railRun = 0
    this.cornerFrom.copy(b).multiplyScalar(sign)
    this.cap = Math.max(this.cap, Math.min(k.hardCap, Math.abs(this.railS)))
    this.manual = this.latched = false
    this.wallriding = false
    this.vert = false
    if (!this.input.jump) {
      this.charge = -1
    }
    this.grindStyle = dark
      ? 11
      : side < Math.cos(k.acrossFrom)
        ? y > 0
          ? 8
          : y < 0
            ? 9
            : x !== 0
              ? 10
              : outside
                ? 7
                : 1
        : x !== 0 && y !== 0
          ? y > 0
            ? 6
            : 5
          : y > 0
            ? 2
            : y < 0
              ? 3
              : x !== 0
                ? 4
                : 0
    this.live = null
    this.counted = false
    this.bankIn = k.comboWait
    this.steady(same ? -k.restSame : k.restNew)
    this.stats.grinds++
    this.setMode('grind')
    this.events.push({ type: 'grind', on: true })
    return true
  }
  protected railBefore: Rail | null = null
  protected readonly cornerFrom = new Vector3()

  /** Straight up to a lip with a hand down: stop on it and show off. */
  protected tryLip() {
    const { k, v, normal, p } = this
    if (this.mode === 'ride' && normal.z > 0.6) {
      return false
    }
    const speed = v.length()
    if (v.z <= 0 || speed > k.stallSpeed) {
      return false
    }
    const hit = nearestRail(this.park, p, k.stallReach, v, this.lastRail, undefined, 0)
    if (!hit) {
      return false
    }
    railPoint(hit.rail, hit.d, a, b)
    if (
      Math.abs(v.dot(b)) > speed * k.stallShare ||
      a.z < p.z - 0.6 * M ||
      a.z > p.z + 0.5 * M ||
      this.park.field.xyz(a.x, a.y, a.z + 3) < 1
    ) {
      return false
    }
    if (this.mode === 'air') {
      this.flip = this.grab = null
      this.endAir()
    } else {
      this.wall.set(normal.x, normal.y, 0).normalize()
    }
    this.early.grind = -9
    this.railBefore = this.rail = hit.rail
    this.railD = hit.d
    this.railS = 0
    this.manual = this.latched = this.wallriding = this.vert = false
    this.charge = -1
    const { dx: x, dy: y } = this
    const kind = LIPS[x < 0 ? 'l' : x > 0 ? 'r' : y > 0 ? 'u' : y < 0 ? 'd' : 'n']
    this.lip = { pose: kind.pose, name: kind.name, t: 0 }
    this.live = this.add(kind.name, kind.base)
    this.counted = true
    this.steady(k.restNew)
    this.setMode('grind')
    this.events.push({ type: 'lip', on: true })
    return true
  }

  protected stepLip(dt: number) {
    const { input: i, lip, k } = this
    must(lip, 'lip').t += dt
    railPoint(must(this.rail, 'rail'), this.railD, a)
    this.v.set(0, 0, 0)
    this.p.lerp(a, 1 - Math.exp(-dt * 16))
    this.up.lerp(c.copy(UP).addScaledVector(this.wall, 0.12).normalize(), 1 - Math.exp(-dt * 10)).normalize()
    // Board across the coping for the axle and hand stalls, hanging over it for the rest.
    c.copy(this.wall).multiplyScalar(or(Math.sign(this.nose.dot(this.wall)), -1))
    if (must(lip, 'lip').pose === 'axle') {
      c.crossVectors(UP, this.wall)
    }
    this.nose.lerp(c, 1 - Math.exp(-dt * 10))
    this.straighten()
    this.tally.stall = Math.max(this.tally.stall, must(lip, 'lip').t)
    if (this.live) {
      this.live.base += 300 * dt
    }
    this.bankIn = k.comboWait
    if (this.wobble(dt, k.stallHard, i.x)) {
      this.bail('Fell off the coping')
      return
    }
    if (this.pressed('jump')) {
      this.charge = 0
    }
    if (this.charge >= 0) {
      this.charge += dt
    }
    const popped = this.charge >= 0 && !i.jump
    if (!popped && (i.grind || i.jump || must(lip, 'lip').t < k.stallLeast) && must(lip, 'lip').t < k.stallMost) {
      return
    }
    // Back in, the way we came.
    this.lastRail = this.rail
    this.railCool = 0.5
    this.rail = null
    this.live = null
    this.events.push({ type: 'lip', on: false })
    this.normal.copy(this.wall)
    this.p.addScaledVector(this.wall, k.hugGap)
    this.upFor = 0
    if (popped) {
      this.v.set(0, 0, 0.01)
      this.pop()
    } else {
      this.v.set(0, 0, -k.stallDrop)
      this.launch(true)
      this.p.z -= 0.15 * M
    }
    // Nose down already.
    this.spun = true
    this.stats.verts--
  }

  /** The balance: a lean that feeds on itself, a nudge that starts it, and the player pushing back. True when it goes over. */
  protected wobble(dt: number, gain: number, steer: number) {
    const { k } = this
    this.tired += dt
    if (Math.abs(steer) < 0.2) {
      this.freeSteer = true
      steer = 0
    } else if (!this.freeSteer) {
      steer = 0
    }
    this.beat += dt
    if (this.beat >= 1 / 30) {
      this.beat -= 1 / 30
      if (steer === 0 && Math.abs(this.balanceV) < k.leanStill) {
        this.balanceV = (this.random() * 2 - 1) * k.leanKick
      }
    }
    this.balanceV += steer * k.leanSteer * dt
    // What the player did wears off; the wobble does not.
    if (steer !== 0 || Math.abs(this.balanceV) > k.leanKick) {
      this.balanceV *= Math.exp(-dt * k.leanFade)
    }
    this.balance += (this.balance * k.leanGrow + this.balanceV) * (k.hardStart + k.hardGrow * this.tired) * gain * dt
    return Math.abs(this.balance) > 1
  }

  protected stepGrind(dt: number) {
    if (this.lip) {
      this.stepLip(dt)
      return
    }
    const rail = must(this.rail, 'rail')
    const { input: i, k, dy } = this
    railPoint(rail, this.railD, a, b)
    // Nothing slows it but going uphill, and it never quite stops.
    this.railS -= b.z * k.gravity * dt
    const sign = or(Math.sign(this.railS), 1)
    if (Math.abs(b.z) < 0.1 && Math.abs(this.railS) < k.grindSlow) {
      this.railS = sign * Math.min(k.grindSlow, Math.abs(this.railS) + k.grindPull * dt)
    }
    this.railS = clamp(this.railS, -k.hardCap, k.hardCap)
    this.railD += this.railS * dt
    this.railRun += Math.abs(this.railS) * dt
    this.stats.grindMm += Math.abs(this.railS) * dt
    this.bankIn = k.comboWait
    if (!this.counted && this.modeTime > k.grindCounts) {
      this.counted = true
      this.live = this.add(GRINDS[this.grindStyle]!.name, GRINDS[this.grindStyle]!.base)
      if (rail === this.toys?.mill?.rail) {
        this.tally.mill++
        this.add('Riding the End Mill', 700)
      }
    }
    if (this.live) {
      this.live.base += 240 * dt
    }
    this.tally.grind = Math.max(this.tally.grind, this.railRun)
    if (this.hop < 0.05 && this.modeTime > 0.12 && (this.pressed('flip') || this.pressed('grab')) && !i.jump) {
      // Hop to another style without leaving the rail.
      const grab = this.pressed('grab')
      this.early.flip = this.early.grab = -9
      this.counted = true
      if (this.hot > 0) {
        this.grindStyle = 13
        this.live = this.throwSpecial('tooling', SPECIAL_TIME.tooling)
      } else {
        const tour = [1, 3, 8, 11, 2, 9, 5, 10, 6, 7, 4, 0]
        let next = grab
          ? 12
          : dy > 0
            ? ACROSS.has(this.grindStyle)
              ? 2
              : 8
            : dy < 0
              ? ACROSS.has(this.grindStyle)
                ? 3
                : 9
              : tour[(tour.indexOf(this.grindStyle) + 1) % tour.length]!
        if (next === this.grindStyle) {
          next = tour[(tour.indexOf(next) + 1) % tour.length]!
        }
        this.grindStyle = next
        this.live = this.add(GRINDS[next]!.name, GRINDS[next]!.base)
      }
      this.hop = 0.24
      this.balance *= k.switchCalm
      this.balanceV = 0
      this.tally.switches++
      this.events.push({ type: 'switch' })
    }
    const ended = !rail.closed && (this.railD <= 0 || this.railD >= rail.length)
    railPoint(rail, this.railD, a, b)
    const way = c.copy(b).multiplyScalar(or(Math.sign(this.railS), 1))
    const bent = way.dot(this.cornerFrom) < Math.cos(k.grindCorner)
    if (bent && !ended) {
      // Too sharp to follow: straight on, off the corner.
      this.v.copy(this.cornerFrom).multiplyScalar(Math.abs(this.railS))
      this.leaveRail(k.grindEnd)
      return
    }
    this.cornerFrom.copy(way)
    this.v.copy(b).multiplyScalar(this.railS)
    // Ease on to the rail instead of snapping.
    this.p.lerp(a, this.modeTime < k.railSnap ? 1 - Math.exp(-dt * k.railEase) : 1)
    this.normal.set(0, 0, 1)
    this.up.lerp(UP, 1 - Math.exp(-dt * 14)).normalize()
    // Nose along the rail, or across it for a slide.
    c.copy(b).multiplyScalar(or(Math.sign(this.nose.dot(b)), 1))
    if (ACROSS.has(this.grindStyle)) {
      c.crossVectors(UP, b)
      if (c.dot(this.nose) < 0) {
        c.negate()
      }
    } else if (this.grindStyle === 4 || this.grindStyle === 5) {
      c.applyAxisAngle(UP, 0.45)
    } else if (this.grindStyle === 6) {
      c.applyAxisAngle(UP, -0.35)
    }
    this.nose.lerp(c, 1 - Math.exp(-dt * 16))
    this.straighten()

    const speed = or(Math.abs(this.railS), 1)
    const blocked = this.park.field.xyz(a.x + (this.v.x / speed) * 2.2, a.y + (this.v.y / speed) * 2.2, a.z + 2.6) < 0.5
    if (this.wobble(dt, 1, i.x)) {
      this.leaveRail(0)
      this.bail('Chatter')
      return
    }
    if (this.pressed('jump')) {
      this.charge = 0
    }
    if (this.charge >= 0) {
      this.charge += dt
      this.crouch = Math.min(1, this.charge / k.chargeTime)
      if (!i.jump) {
        const load = this.charge
        this.leaveRail(0)
        this.charge = load
        this.v.z = 0
        this.pop()
        return
      }
    } else {
      this.crouch = Math.max(0, this.crouch - dt * k.crouchEase)
    }
    if (blocked) {
      this.leaveRail(k.grindBlocked)
      this.v.x *= 0.3
      this.v.y *= 0.3
    } else if (ended) {
      this.leaveRail(k.grindEnd)
    }
  }

  protected leaveRail(hop: number) {
    const rail = must(this.rail, 'rail')
    const { v, p, k } = this
    const loaded = this.charge
    if (rail === this.toys?.mill?.rail) {
      v.add(this.toys.mill.velocity)
    }
    // A held direction turns you off it; otherwise straight on.
    if (this.dx !== 0) {
      v.applyAxisAngle(UP, -this.dx * k.grindAside)
      p.addScaledVector(a.crossVectors(b.copy(v).setZ(0).normalize(), UP), this.dx * 0.12 * M)
    }
    p.z += 0.05 * M
    this.normal.copy(UP)
    const { bankIn } = this
    this.launch(false)
    v.z = Math.max(0, v.z) + hop
    this.lastRail = rail
    this.railCool = k.railAgain
    this.rail = null
    this.live = null
    this.toLand = 0.6
    this.bankIn = Math.max(bankIn, k.comboWait)
    this.railFrom = rail
    // Off the end: there is still a moment to pop.
    this.charge = loaded
    this.coyote = k.lateOllie
    this.events.push({ type: 'grind', on: false })
  }

  // ---- Falling over

  bail(why: string) {
    if (this.mode === 'bail') {
      return
    }
    if (this.rail) {
      this.events.push(this.lip ? { type: 'lip', on: false } : { type: 'grind', on: false })
    }
    this.stats.bails++
    this.tally.bails++
    this.perfects = 0
    this.calm()
    this.stats.whys[why] = (this.stats.whys[why] ?? 0) + 1
    this.bailWhy = why
    // What was in the lost combo may be done again as new.
    for (const { name } of this.tricks) {
      this.used.set(name, Math.max(0, (this.used.get(name) ?? 1) - 1))
    }
    this.tricks = []
    this.live = null
    this.special = this.hot = this.tired = 0
    this.rail = null
    this.flip = null
    this.grab = null
    this.manual = this.latched = false
    this.wallriding = false
    this.vert = false
    this.crouch = 0
    this.charge = this.kick = -1
    this.boost = this.turnRate = this.spinRate = 0
    this.comeFrom = this.drift = null
    this.bailTime = 0
    // The slide keeps three quarters of the speed, and most of the direction.
    this.v.multiplyScalar(0.75)
    this.v.z = Math.max(this.v.z, 1.2 * M)
    this.setMode('bail')
    this.events.push({ type: 'bail', why })
  }

  protected stepBail(dt: number) {
    // A sliding point: the ragdoll hangs on it, the camera follows it.
    const { v, p, park, k } = this
    this.bailTime += dt
    v.z -= k.gravity * dt
    const steps = Math.max(1, Math.ceil((v.length() * dt) / 0.6))
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(v, dt / steps)
      const d = park.field.at(p) - 0.5
      if (d < 0) {
        park.field.normal(p, c, 1)
        p.addScaledVector(c, -d)
        const into = v.dot(c)
        if (into < 0) {
          v.addScaledVector(c, -into * (into < -4 * M ? 1.25 : 1))
        }
        v.multiplyScalar(Math.exp((-dt / steps) * (k.bailSlide + 1.6)))
      }
    }
    const eager = this.bailTime > k.bailLeast && (this.pressed('jump') || this.pressed('grind') || this.pressed('flip'))
    if (this.bailTime > k.bailMost || eager) {
      this.getUp()
    }
  }

  protected getUp() {
    // On the nearest bit of open floor, facing the most open way, or the way we were going.
    let best = this.safe
    let near = this.safe.distanceTo(this.p) + 12
    for (const f of this.park.floor) {
      const d = f.distanceTo(this.p)
      if (d < near) {
        near = d
        best = f
      }
    }
    const { field } = this.park
    // Right here will do, if here is a floor.
    const here = this.ground(this.p.x, this.p.y, this.p.z - 0.4)
    if (
      here !== null &&
      this.park.floorAt(d.set(this.p.x, this.p.y, here)) >= 0 &&
      field.xyz(this.p.x, this.p.y, here + 4) > 2.5 &&
      field.normal(d, c).z > 0.95
    ) {
      best = d
    }
    let run = -1
    const going = Math.hypot(this.v.x, this.v.y) > 1 ? e.copy(this.v).setZ(0).normalize() : e.copy(this.nose)
    for (let i = 0; i < 16; i++) {
      a.set(Math.cos(i * 0.3927), Math.sin(i * 0.3927), 0)
      let r = 0
      while (r < 60 && field.xyz(best.x + a.x * r, best.y + a.y * r, best.z + 4) > 2) {
        r += 2
      }
      const s = r + a.dot(going) * 18
      if (s > run) {
        run = s
        b.copy(a)
      }
    }
    this.place(c.copy(best), b)
    this.v.setLength(3.5 * M)
    this.lead = 1
    this.grace = this.k.bailGrace
    this.events.push({ type: 'getup' })
  }

  // ---- Housekeeping

  protected pickups() {
    if (this.mode === 'bail') {
      return
    }
    a.copy(this.p).addScaledVector(this.up, 2.6)
    this.park.letters.forEach((l, i) => {
      if (this.letters[i] || l.position.distanceTo(a) > 4.6) {
        return
      }
      this.letters[i] = true
      const got = this.letters.filter(Boolean).length
      this.score += 500
      this.events.push({ type: 'letter', char: l.char, got })
      if (got === this.letters.length) {
        this.score += 5000
      }
    })
    if (!this.secret && this.park.secret.distanceTo(a) < 5) {
      this.secret = true
      this.score += 10000
      this.events.push({ type: 'secret' })
    }
  }

  /** The table ends somewhere. It does not let you go: you slide along the end of it. */
  protected fence() {
    const { p, v, park } = this
    const { origin: o, nx, ny, cell } = park.field
    const edge = 4
    for (const [axis, size] of [
      ['x', nx],
      ['y', ny],
    ] as const) {
      const lo = o[axis] + edge
      const hi = o[axis] + (size - 1) * cell - edge
      if (p[axis] > lo && p[axis] < hi) {
        continue
      }
      const out = p[axis] <= lo ? -1 : 1
      p[axis] = out < 0 ? lo : hi
      if (v[axis] * out <= 0) {
        continue
      }
      const speed = v.length()
      v[axis] = 0
      const other = axis === 'x' ? 'y' : 'x'
      if (this.mode === 'ride') {
        v[other] = or(Math.sign(v[other]), 1) * Math.max(Math.abs(v[other]), speed * 0.6)
      }
    }
  }

  protected watch(dt: number) {
    const { p, park } = this
    const floorLike =
      this.mode === 'ride' &&
      this.normal.z > 0.9 &&
      (park.floorAt(p) >= 0 || park.floor.some((f) => f.distanceToSquared(p) < 49))
    if (floorLike) {
      this.safe.copy(p)
    }
    if (park.arena && this.k.classic === 0 && this.mode !== 'bail') {
      this.fence()
    }
    // Off the edge of the world, or on the outside of a walled part.
    const outside =
      !park.field.contains(p, 1.5) ||
      p.z < park.groundZ + (park.arena ? -3 : 1.2) ||
      (park.enclosed &&
        this.mode !== 'air' &&
        this.mode !== 'grind' &&
        p.z < park.floorZ - 6 &&
        !park.floor.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 20)) ||
      !Number.isFinite(p.x + p.y + p.z + this.v.x + this.v.y + this.v.z)
    const { min, max } = park.bounds
    const inside = (q: Vector3) => q.x > min.x && q.x < max.x && q.y > min.y && q.y < max.y
    // Down a hole in the floor, or over a side that is not there: the coolant spits you back in, combo and all.
    const hole = inside(p)
    if (
      outside &&
      !park.arena &&
      (hole || this.k.classic === 0) &&
      this.mode !== 'bail' &&
      this.safe.lengthSq() !== 0
    ) {
      a.set(p.x, p.y, park.floorZ + 2)
      // Under an overhang there is no way up: come out where the ground was last good.
      if (!hole || park.field.at(a) < 1.2 || a.distanceTo(this.safe) > 45) {
        a.copy(this.safe).z += 2
      }
      // Twice in a row in one place and the way out leads straight back in: start somewhere else.
      const juggled = this.time - this.blown < 4 && this.blownAt.distanceTo(a) < 14
      this.blownAt.copy(a)
      this.blown = this.time
      if (juggled) {
        this.safe.copy(park.spawn)
        if (this.k.classic === 0) {
          a.copy(park.spawn).z += 2
        }
      }
      if ((!juggled || this.k.classic === 0) && park.field.at(a) > 0.8) {
        p.copy(a)
        this.launch(false)
        this.v.set(this.safe.x - p.x, this.safe.y - p.y, 45)
        this.lipZ = this.airFrom = this.airTop = p.z
        this.up.copy(UP)
        this.straighten()
        this.add('Blown Back Out', 250)
        this.events.push({ type: 'blast' })
        return
      }
    }
    if (outside) {
      // Tumbling down a hole is only the end of the tumble.
      if (this.mode !== 'bail') {
        this.stats.outs++
        this.events.push({ type: 'out' })
      }
      this.tricks = []
      this.p.copy(this.safe.lengthSq() !== 0 ? this.safe : park.spawn)
      this.getUp()
      return
    }
    // Wedged somewhere silly: try again from good ground.
    if (this.mode === 'bail' || this.frozen) {
      return
    }
    if (p.distanceTo(this.stillAt) > 3 || this.lip) {
      this.stillAt.copy(p)
      this.stillFor = 0
    } else if ((this.stillFor += dt) > (this.dy < 0 ? 12 : 2.5)) {
      this.stats.stuck++
      this.getUp()
    }
  }
}
