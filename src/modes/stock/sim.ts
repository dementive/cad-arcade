// The rules of Bar Stock, without a picture: the machine, digging, fuel, money and the trips home.
import { must } from '../../core/must'
import { FINDS } from './finds'
import {
  BURN,
  burnDrill,
  burnLift,
  canDrill,
  climbOf,
  COOLANT,
  FEEL,
  G,
  GOODS,
  H,
  HARD,
  hardAt,
  HOT,
  ITEMS,
  type ItemKey,
  layerAt,
  type Levels,
  liftOf,
  NEW,
  OPEN,
  priceOf,
  PRIZE,
  R,
  RUBBLE,
  SHELL,
  step,
  STOCK,
  TAP,
  towFee,
  type UpKey,
  W,
} from './rules'
import { BOX, FIND, JAW, PAD, PAD_HALF, type Saved, type World } from './world'

export interface Input {
  x: number
  up: number
  down: boolean
  can?: boolean
  charge?: boolean
  g28?: boolean
}
export const REST: Input = { x: 0, up: 0, down: false }

export type SimEvent =
  | { type: 'bite' | 'through' | 'back'; x: number; y: number; dx: number; dy: number; kind: number }
  | { type: 'tile'; x: number; y: number; kind: number; flaked: Array<number> }
  | { type: 'clank'; what: 'part' | 'tap' | 'hard' | 'tough'; x: number; y: number; dx: number; dy: number }
  | { type: 'land'; speed: number; hurt: number }
  | { type: 'bump'; speed: number; x: number; y: number }
  | { type: 'got'; code: number; x: number; y: number; n: number }
  | { type: 'full'; x: number; y: number }
  | { type: 'box'; cash: number; x: number; y: number }
  | { type: 'burst'; x: number; y: number }
  | { type: 'hurt'; by: 'coolant' | 'hot' | 'rubble' | 'fall' | 'charge'; amount: number }
  | { type: 'shake' | 'rock' | 'crash'; x: number; y: number }
  | { type: 'warn'; need: number }
  | { type: 'dock'; sold: Array<{ code: number; n: number; cash: number }>; cash: number; fuel: number; repair: number }
  | { type: 'undock' }
  | { type: 'buy'; key: UpKey; level: number }
  | { type: 'item'; key: ItemKey }
  | { type: 'used'; key: ItemKey; x: number; y: number }
  | { type: 'boom'; x: number; y: number }
  | { type: 'dead'; why: 'fuel' | 'wreck' }
  | { type: 'towed'; fee: number; lost: number; why: 'fuel' | 'wreck'; gary: boolean }
  | { type: 'place'; index: number }
  /** Skin came off a part. `share` is how clean it is now. */
  | { type: 'bare'; copy: number; n: number; share: number; x: number; y: number }
  | { type: 'clean'; copy: number; cash: number }
  | { type: 'shelf'; copy: number }
  | { type: 'layer'; index: number }
  | { type: 'gary'; what: 'meet' | 'heavy' | 'far' | 'aboard' | 'home'; need?: number }

export interface Rock {
  x: number
  y: number
  vy: number
  wait: number
  live: boolean
}
export interface SaveGame {
  v: 1
  cash: number
  levels: Levels
  items: Record<ItemKey, number>
  world: Saved
  /** Finds brought home. */
  finds: Array<number>
  visited: Array<number>
  told: Array<string>
  trips: number
  towed: number
  time: number
  earned: number
  deepest: number
  gary: 'down' | 'home'
  /** Which parts are clean. */
  clean?: Array<number>
  /** Where the machine was, if it was not at the shop: safe to close at any moment. */
  at?:
    | { x: number; y: number; fuel: number; hull: number; hold: Array<number>; warned: boolean; aboard: boolean }
    | undefined
}

const START = { x: PAD + 0.5, y: -R }

/** The machine in the block. Steps of 1/120 s; draws nothing, hears nothing. */
export class Sim {
  x = START.x
  y = START.y
  vx = 0
  vy = 0
  grounded = true
  docked = false
  face = 1
  /** Which way the drill points. */
  aim: 'side' | 'down' = 'side'
  thrust = 0
  dig: {
    x: number
    y: number
    dx: number
    dy: number
    p: number
    time: number
    sx: number
    sy: number
    ex: number
    ey: number
    kind: number
    chained: boolean
    through: boolean
    bitten: boolean
    held: boolean
  } | null = null
  levels: Levels = { ...NEW }
  cash = 0
  items: Record<ItemKey, number> = { can: 0, charge: 0, g28: 0 }
  fuel = 0
  hull = 0
  hold: Array<number> = []
  weight = 0
  warned = false
  /** Counts down between giving up and the pad. */
  dead: { why: 'fuel' | 'wreck'; left: number } | null = null
  rocks: Array<Rock> = []
  charge: { x: number; y: number; vy: number; left: number } | null = null
  gary: 'down' | 'aboard' | 'home' = 'down'
  /** Seconds beside him before he gets in. */
  garyWait = 0
  finds: Array<number> = []
  visited: Array<number> = []
  told: Array<string> = []
  clean: Array<number> = []
  /** What is still falling off a part that has just come clean. */
  peel: Array<number> = []
  stats = { trips: 0, towed: 0, time: 0, earned: 0, deepest: 0 }
  trip = { time: 0, deepest: 0, dug: 0 }
  events: Array<SimEvent> = []
  private clankAt = 0
  private last = -1
  private ticks = 0
  private bore = 0

  readonly world: World
  constructor(world: World, save?: SaveGame | null) {
    this.world = world
    this.fuel = this.tank
    this.hull = this.armour
    if (save) {
      this.levels = { ...NEW, ...save.levels }
      this.cash = save.cash
      this.items = { ...this.items, ...save.items }
      this.finds = [...save.finds]
      this.visited = world.kept ? [...save.visited] : []
      this.told = [...save.told]
      this.stats = { trips: save.trips, towed: save.towed, time: save.time, earned: save.earned, deepest: save.deepest }
      this.gary = save.gary
      this.clean = world.kept ? [...(save.clean ?? [])] : []
      // The page was closed while the last of it was coming off.
      for (const c of this.clean) {
        this.peel.push(...world.rest(c))
      }
      this.fuel = this.tank
      this.hull = this.armour
      if (save.at && world.kept) {
        Object.assign(this, {
          x: save.at.x,
          y: save.at.y,
          fuel: save.at.fuel,
          hull: save.at.hull,
          hold: [...save.at.hold],
          warned: save.at.warned,
        })
        if (save.at.aboard) {
          this.gary = 'aboard'
        }
        this.weigh()
        this.trip.deepest = this.y
        this.trip.time = 1
      } else if (save.at && world.carried) {
        // The bar has changed round it. Where it stood if there is still room, or else home with everything on board.
        this.hold = [...save.at.hold]
        this.weigh()
        if (
          save.at.y > 1 &&
          world.open(Math.floor(save.at.x), Math.floor(save.at.y)) &&
          world.fits(save.at.x, save.at.y) &&
          world.wayHome(save.at.x, save.at.y)
        ) {
          Object.assign(this, { x: save.at.x, y: save.at.y, hull: save.at.hull })
        }
        this.last = layerAt(this.stats.deepest)
        return
      }
      this.last = layerAt(this.stats.deepest)
    } else {
      this.last = 0
    }
    this.docked = this.onPad()
  }

  save(): SaveGame {
    const { stats: s } = this
    return {
      v: 1,
      cash: this.cash,
      levels: this.levels,
      items: this.items,
      world: this.world.save(),
      finds: this.finds,
      visited: this.visited,
      told: this.told,
      clean: this.clean,
      trips: s.trips,
      towed: s.towed,
      time: Math.round(s.time),
      earned: s.earned,
      deepest: s.deepest,
      gary: this.gary === 'home' ? 'home' : 'down',
      // Once it is being towed, closing the page changes nothing.
      at: this.docked
        ? undefined
        : {
            x: this.dig?.sx ?? this.x,
            y: this.dig?.sy ?? this.y,
            fuel: this.dead ? 0.01 : this.fuel,
            hull: this.dead ? 0.01 : this.hull,
            hold: this.hold,
            warned: this.warned,
            aboard: this.gary === 'aboard',
          },
    }
  }

  get tank() {
    return step(this.levels, 'tank').v
  }
  get armour() {
    return step(this.levels, 'armour').v
  }
  get room() {
    return step(this.levels, 'hold').v
  }
  get jets() {
    return step(this.levels, 'jets').v
  }
  get light() {
    return step(this.levels, 'lights').v
  }
  get power() {
    return step(this.levels, 'drill').v
  }
  get load() {
    return this.weight / (this.room * GOODS_WEIGHT)
  }
  /** Goods in the hold. Finds go in the door pocket. */
  get stowed() {
    return this.hold.reduce((n, c) => n + (c < FIND ? 1 : 0), 0)
  }
  digTime(y: number, kind: number) {
    return Math.max(
      FEEL.digMin,
      (FEEL.dig * hardAt(y) * (kind === RUBBLE ? 0.45 : kind === HOT ? 0.8 : 1)) / this.power,
    )
  }

  onPad() {
    return Math.abs(this.x - PAD - 0.5) < PAD_HALF + 0.5 && this.y > -R - 0.06 && this.y < 0.1
  }

  /** Litres to get back to the pad through the tunnels there are, at a normal pace. Null if there is no way. */
  homeFuel(x = this.x, y = this.y, aboard = this.gary === 'aboard') {
    if (y < 0) {
      return (Math.abs(x - PAD - 0.5) / FEEL.airMax) * (BURN.idle + BURN.lift * 0.6 * this.jets)
    }
    const way = this.world.wayHome(x, y)
    if (!way) {
      return null
    }
    const up = climbOf(this.jets, this.load, aboard)
    const lift = burnLift(this.jets, aboard)
    const net = Math.max(1.5, liftOf(this.jets, this.load, aboard) - G)
    // Getting up to speed again after a corner takes the time it takes.
    const corner = Math.min(1.2, (up / net) * 0.32) * (lift + BURN.idle)
    return (
      (way.up / up) * (lift + BURN.idle) +
      (way.side / 5.6) * (BURN.idle + BURN.drive + lift * 0.45) +
      (way.down / 9) * BURN.idle +
      (1 + way.turns * 0.55) * corner
    )
  }

  private weigh() {
    this.weight = this.hold.reduce((sum, c) => sum + (c < FIND ? (GOODS[c - 1]?.weight ?? 1) : 0), 0)
  }

  step(dt: number, input: Input) {
    this.ticks++
    // Everything holds still while a part sheds the last of its stock.
    if (this.peel.length !== 0) {
      this.shed()
      return
    }
    this.stats.time += dt
    if (this.dead) {
      this.thrust = 0
      this.dig = null
      this.move(dt, REST)
      if ((this.dead.left -= dt) <= 0) {
        this.tow()
      }
      return
    }
    if (!this.docked) {
      this.trip.time += dt
    }
    if (input.can && this.items.can > 0 && this.fuel < this.tank - 0.5) {
      this.items.can--
      this.fuel = Math.min(this.tank, this.fuel + this.tank * 0.5)
      this.events.push({ type: 'used', key: 'can', x: this.x, y: this.y })
    }
    if (input.charge && this.items.charge > 0 && !this.charge && !this.docked) {
      this.items.charge--
      this.charge = { x: this.x, y: this.y, vy: 0, left: 1.7 }
      this.events.push({ type: 'used', key: 'charge', x: this.x, y: this.y })
    }
    if (input.g28 && this.items.g28 > 0 && !this.docked && this.gary !== 'aboard') {
      this.items.g28--
      this.events.push({ type: 'used', key: 'g28', x: this.x, y: this.y })
      Object.assign(this, { x: START.x, y: -3.5, vx: 0, vy: 0, dig: null })
    }

    let burn = this.docked ? 0 : BURN.idle
    const spool = 1 - Math.exp(-FEEL.spool * dt)
    this.thrust += ((this.dig ? 0 : input.up) - this.thrust) * spool
    if (this.dig) {
      burn += burnDrill(this.power)
      this.drill(dt, input)
    } else {
      if (input.up > 0.05) {
        burn += burnLift(this.jets, this.gary === 'aboard') * input.up
      } else if (this.grounded && Math.abs(input.x) > 0.1) {
        burn += BURN.drive
      }
      this.move(dt, input)
      this.start(input)
      this.knock(dt, input)
    }
    this.fuel = Math.max(0, this.fuel - burn * dt)
    this.fallRocks(dt)
    this.burnCharge(dt)

    if (this.ticks % 4 === 0) {
      this.pickUp()
      this.look()
      const pad = this.onPad() && !this.dig
      if (pad && !this.docked) {
        this.dock()
      } else if (
        this.docked &&
        !pad &&
        (this.y < -1 || Math.abs(this.x - PAD - 0.5) > PAD_HALF + 0.8 || this.y > 0.5)
      ) {
        this.docked = false
        this.trip = { time: 0, deepest: 0, dug: 0 }
        this.events.push({ type: 'undock' })
      }
      if (!this.docked && this.y > 1) {
        const need = this.homeFuel()
        if (need !== null) {
          if (!this.warned && this.fuel < need * 1.1 + 0.35 + this.tank * 0.012) {
            this.warned = true
            this.events.push({ type: 'warn', need })
          } else if (this.warned && this.fuel > need * 1.7 + this.tank * 0.12) {
            this.warned = false
          }
        }
      }
    }
    this.garyTime(dt)
    if (this.hull <= 0) {
      this.die('wreck')
    } else if (this.fuel <= 0 && !this.docked) {
      this.die('fuel')
    }
  }

  /** Free movement: weight, push, and walls that slide. */
  private move(dt: number, input: Input) {
    const { world } = this
    const aboard = this.gary === 'aboard'
    const slow = 1 / (1 + 0.22 * this.load + (aboard ? 0.4 : 0))
    if (Math.abs(input.x) > 0.1) {
      this.face = Math.sign(input.x)
    }
    const flying = !this.grounded || this.thrust > 0.3
    const top = (flying ? FEEL.airMax : FEEL.drive) * (0.9 + 0.1 * slow)
    if (Math.abs(input.x) > 0.1) {
      const want = input.x * top
      const turning = Math.sign(want) !== Math.sign(this.vx) && Math.abs(this.vx) > 0.3
      const a = (flying ? FEEL.air : turning ? FEEL.driveDown : FEEL.driveUp) * slow
      this.vx += Math.max(-a * dt, Math.min(a * dt, want - this.vx))
    } else if (flying) {
      this.vx *= Math.exp(-FEEL.airDrag * dt)
    } else {
      this.vx -= Math.sign(this.vx) * Math.min(Math.abs(this.vx), FEEL.driveDown * 0.8 * slow * dt)
    }

    const up = climbOf(this.jets, this.load, aboard)
    let ay = G - this.thrust * liftOf(this.jets, this.load, aboard)
    // Close to the top climbing speed the push fades, so it settles instead of stopping dead.
    if (this.vy < 0 && ay < 0) {
      ay *= Math.max(0, Math.min(1, (this.vy + up) / (up * 0.25)))
    }
    if (this.thrust > 0.5 && this.vy > 0) {
      ay -= 9
    }
    this.vy = Math.min(FEEL.fall, this.vy + ay * dt)
    if (this.vy < -up) {
      this.vy += Math.min((-up - this.vy) * 4 * dt, 1)
    }

    const tx = Math.floor(this.x)
    const ty = Math.floor(this.y)
    if (!this.grounded && this.y > 0.2) {
      if (Math.abs(input.x) < 0.2) {
        // In a shaft the walls keep it in the middle.
        if (!world.open(tx - 1, ty) && !world.open(tx + 1, ty) && world.open(tx, ty)) {
          this.vx += ((tx + 0.5 - this.x) * 34 - this.vx * 7) * dt
        }
      } else {
        // Reaching for a side tunnel: find its height.
        const s = Math.sign(input.x)
        let row = NaN
        for (const r of [ty, ty - 1, ty + 1]) {
          if (
            world.open(tx + s, r) &&
            (!world.open(tx + s, r - 1) || !world.open(tx + s, r + 1)) &&
            Math.abs(r + 0.5 - this.y) < 0.8 &&
            !(Math.abs(r + 0.5 - this.y) > Math.abs(row + 0.5 - this.y))
          ) {
            row = r
          }
        }
        if (!Number.isNaN(row) && world.dist(this.x + s * 0.3, this.y) < 0.4) {
          this.vy += Math.max(-24, Math.min(24, (row + 0.5 - this.y) * 60 - this.vy * 3)) * dt
        }
      }
    }
    // Held up by a lip or a corner while there is room just above or below it: over it goes.
    if (Math.abs(input.x) > 0.3 && Math.abs(this.vx) < 1.6 && this.y > 0) {
      const s = Math.sign(input.x)
      if (world.dist(this.x + s * 0.16, this.y) < R) {
        for (const o of [-0.08, 0.08, -0.16, 0.16, -0.24, 0.24, -0.32, 0.32]) {
          if (
            world.dist(this.x + s * 0.42, this.y + o) < R + 0.005 ||
            world.dist(this.x + s * 0.12, this.y + o) < R - 0.02
          ) {
            continue
          }
          this.vy += Math.max(-46, Math.min(30, o * 260 - this.vy * 12 - (o < 0 ? G : 0))) * dt
          break
        }
      }
    }
    // Going down past an edge it is sitting on.
    if (this.grounded && input.down && world.open(tx, ty + 1)) {
      this.vx += (tx + 0.5 - this.x) * 60 * dt
    }

    this.x += this.vx * dt
    this.y += this.vy * dt
    const was = this.grounded
    this.grounded = false
    for (let i = 0; i < 3; i++) {
      const d = world.dist(this.x, this.y)
      if (d > R + 0.03) {
        break
      }
      const e = 0.06
      let nx = world.dist(this.x + e, this.y) - world.dist(this.x - e, this.y)
      let ny = world.dist(this.x, this.y + e) - world.dist(this.x, this.y - e)
      const l = Math.hypot(nx, ny)
      if (l < 1e-5) {
        this.y -= 0.05
        continue
      }
      nx /= l
      ny /= l
      if (ny < -0.55) {
        this.grounded = true
      }
      if (d >= R) {
        break
      }
      this.x += nx * (R - d)
      this.y += ny * (R - d)
      const into = -(this.vx * nx + this.vy * ny)
      if (into > 0) {
        this.vx += nx * into
        this.vy += ny * into
        if (into > 1.6 && ny < -0.55 && !was) {
          const hurt = into > FEEL.hard ? (into - FEEL.hard) * FEEL.hurt : 0
          this.events.push({ type: 'land', speed: into, hurt })
          if (hurt !== 0) {
            this.hurt('fall', hurt)
          }
        } else if (into > 3.2) {
          this.events.push({ type: 'bump', speed: into, x: this.x - nx * R, y: this.y - ny * R })
        }
      }
    }
    this.x = Math.max(JAW + R, Math.min(W - JAW - R, this.x))
    if (this.y < -10) {
      this.y = -10
      this.vy = Math.max(0, this.vy)
    }
    this.clankAt -= dt
  }

  /** Puts the drill to a wall, if somebody is pushing one. */
  private start(input: Input, chained = false) {
    if (!this.grounded || input.up > 0.3) {
      return
    }
    const tx = Math.floor(this.x)
    const ty = Math.floor(this.y)
    let [dx, dy] = [0, 0]
    if (input.down) {
      dy = 1
    } else if (Math.abs(input.x) > 0.4) {
      dx = Math.sign(input.x)
    } else {
      return
    }
    let [x, y] = [tx + dx, ty + dy]
    let kind = this.world.at(x, y)
    this.aim = dy !== 0 ? 'down' : 'side'
    // Standing on the part itself it is off the grid: what is in the way is then perhaps the stock one row up, or one column over.
    if (!(canDrill(kind) && this.passes(x, y, dx, dy)) && this.world.dist(this.x + dx * 0.2, this.y + dy * 0.2) < R) {
      const side = this.x - tx < 0.5 ? -1 : 1
      const [i, j] = dx !== 0 ? [x, ty - 1] : [tx + side, y]
      if (j >= 0 && canDrill(this.world.at(i, j)) && this.world.open(i - dx, j - dy) && this.passes(i, j, dx, dy)) {
        x = i
        y = j
        kind = this.world.at(i, j)
      }
    }
    if (dx !== 0) {
      const edge = dx > 0 ? tx + 1 - this.x : this.x - tx
      if (edge > 0.5 && !chained) {
        return
      }
    }
    if (y < 0) {
      return
    }
    if (kind === OPEN) {
      // Leaning on the part itself, with nothing left on it to drill.
      if (
        this.clankAt <= 0 &&
        this.world.dist(this.x + dx * 0.5, this.y + dy * 0.5, this.world.part) < 0.15 &&
        this.world.dist(this.x + dx * 0.2, this.y + dy * 0.2) < R
      ) {
        this.clank('part', dx, dy)
      }
      return
    }
    if (!canDrill(kind) || !this.passes(x, y, dx, dy)) {
      if (this.clankAt <= 0) {
        this.clank(kind === TAP ? 'tap' : kind === HARD ? 'hard' : 'part', dx, dy)
      }
      return
    }
    if ((hardAt(y) * (kind === RUBBLE ? 0.3 : 1)) / this.power > FEEL.refuse) {
      if (this.clankAt <= 0) {
        this.clank('tough', dx, dy)
      }
      return
    }
    this.dig = {
      x,
      y,
      dx,
      dy,
      p: 0,
      time: this.digTime(y, kind),
      sx: this.x,
      sy: this.y,
      ex: x + 0.5,
      ey: this.world.seat(x, y),
      kind,
      chained,
      through: false,
      bitten: false,
      held: true,
    }
    this.vx = 0
    this.vy = 0
  }
  /** What only clings to the part comes off with a push, in flight too: from below, or from the side with no floor there. */
  private knock(dt: number, input: Input) {
    const { world } = this
    const [tx, ty] = [Math.floor(this.x), Math.floor(this.y)]
    let k = null
    if (!this.dig && this.y > 0) {
      const s = Math.sign(input.x)
      const tries: Array<[number, number, boolean]> = []
      if (input.up > 0.5) {
        for (const o of [0, this.x - tx < 0.5 ? -1 : 1]) {
          tries.push([tx + o, ty - 1, true])
        }
      }
      if (Math.abs(input.x) > 0.4 && !this.grounded) {
        for (const o of [0, this.y - ty < 0.5 ? -1 : 1]) {
          tries.push([tx + s, ty + o, false])
        }
      }
      for (const [x, y, up] of tries) {
        if (
          y < 0 ||
          !world.clings(x, y) ||
          world.dist(this.x + (up ? 0 : s * 0.12), this.y - (up ? 0.12 : 0)) > R ||
          hardAt(y) / this.power > FEEL.refuse
        ) {
          continue
        }
        k = { x, y, up }
        break
      }
    }
    if (!k) {
      this.push = null
      return
    }
    if (this.push?.x !== k.x || this.push.y !== k.y) {
      this.push = { ...k, left: 0.12 + this.digTime(k.y, STOCK) * 0.8 }
      this.events.push({
        type: 'bite',
        x: k.x,
        y: k.y,
        dx: k.up ? 0 : Math.sign(input.x),
        dy: k.up ? -1 : 0,
        kind: STOCK,
      })
    }
    if ((this.push.left -= dt) > 0) {
      return
    }
    this.push = null
    const t = k.x + k.y * W
    const ore = world.ore[t] ?? 0
    world.ore[t] = 0
    const gone = this.clearTile(k.x, k.y)
    this.events.push({ type: 'tile', x: k.x, y: k.y, kind: STOCK, flaked: gone })
    if (ore !== 0) {
      this.take(ore, k.x, k.y)
    }
  }
  private push: { x: number; y: number; up: boolean; left: number } | null = null
  /** Can it get into that tile without going through the part: from the tile beside it, or from just where it stands? */
  private passes(x: number, y: number, dx: number, dy: number) {
    const { world } = this
    if (
      world.gap(this.x - 0.5, Math.max(0, Math.floor(this.y)), x, y) ||
      (y - dy >= 0 && world.gap(x - dx, y - dy, x, y))
    ) {
      return true
    }
    const [ex, ey] = [x + 0.5 - this.x, world.seat(x, y) - this.y]
    for (const k of [0.2, 0.4, 0.6, 0.8, 1]) {
      if (
        world.dist(
          this.x + ex * (dx !== 0 ? k : Math.min(1, k * 1.6)),
          this.y + ey * (dy !== 0 ? k : Math.min(1, k * 2)),
          world.part,
        ) <
        R - 0.03
      ) {
        return false
      }
    }
    return true
  }
  private clank(what: 'part' | 'tap' | 'hard' | 'tough', dx: number, dy: number) {
    this.clankAt = 0.42
    this.events.push({ type: 'clank', what, x: this.x + dx * 0.5, y: this.y + dy * 0.45, dx, dy })
    this.vx -= dx * 2.2
    this.vy -= dy * 2
  }

  private drill(dt: number, input: Input) {
    const d = must(this.dig, 'dig')
    const held = d.dy !== 0 ? input.down : Math.sign(input.x) === d.dx && Math.abs(input.x) > 0.3
    d.held = held
    const beyond = this.world.open(d.x + d.dx, d.y + d.dy)
    if (!d.bitten) {
      d.bitten = true
      if (!d.chained) {
        this.events.push({ type: 'bite', x: d.x, y: d.y, dx: d.dx, dy: d.dy, kind: d.kind })
      }
    }
    if (!held && d.p < 0.55) {
      d.p -= dt * 5
      if (d.p <= 0) {
        this.dig = null
        this.events.push({ type: 'back', x: d.x, y: d.y, dx: d.dx, dy: d.dy, kind: d.kind })
        return
      }
    } else {
      // It has to bite first; the last bit gives way all at once.
      const pace = d.p < 0.14 && !d.chained ? 0.6 : beyond && d.p > 0.72 ? 1.9 : 1.08
      d.p = Math.min(1, d.p + (dt / d.time) * pace)
      if (d.kind === HOT) {
        this.hurt('hot', (13 / d.time) * dt, true)
      }
    }
    const k = d.p
    this.x = d.sx + (d.ex - d.sx) * (d.dx !== 0 ? k : 1 - (1 - Math.min(1, k * 1.6)) ** 2)
    this.y = d.sy + (d.ey - d.sy) * (d.dy !== 0 ? k : Math.min(1, k * 2))
    if (d.p < 1) {
      return
    }
    this.dig = null
    this.trip.dug++
    const ore = this.world.ore[d.x + d.y * W] ?? 0
    this.world.ore[d.x + d.y * W] = 0
    const gone = this.clearTile(d.x, d.y)
    this.events.push({ type: 'tile', x: d.x, y: d.y, kind: d.kind, flaked: gone.slice(1) })
    if (ore !== 0) {
      this.take(ore, d.x, d.y)
    }
    const v = Math.min(5.5, 0.75 / d.time)
    this.vx = d.dx * v
    this.vy = d.dy * v
    if (d.kind === COOLANT) {
      this.events.push({ type: 'burst', x: d.x + 0.5, y: d.y + 0.5 })
      this.vx = -d.dx * 8 + (Math.sin(this.ticks) > 0 ? 1.5 : -1.5)
      this.vy = -d.dy * 11 - 3
      this.grounded = false
      this.hurt('coolant', 11)
      return
    }
    if (beyond) {
      this.events.push({ type: 'through', x: d.x, y: d.y, dx: d.dx, dy: d.dy, kind: d.kind })
    }
    if (held && !beyond && (d.dy !== 0 || this.world.floor(d.x, d.y))) {
      this.grounded = true
      this.start(input, true)
    }
  }

  private clearTile(x: number, y: number) {
    const gone = this.world.clear(x, y)
    for (const t of gone) {
      this.settle(t % W, (t / W) | 0)
    }
    this.uncover(x, y)
    return gone
  }
  /** Adds up what has come off the parts, and lets go of the rest when it is enough. */
  private uncover(x: number, y: number) {
    const { world } = this
    if (world.bared.length === 0) {
      return
    }
    const copy = (world.skin[world.bared[0]!]! & 7) - 1
    const n = world.bared.length
    world.bared.length = 0
    if (this.clean.includes(copy)) {
      return
    }
    const share = world.share(copy)
    this.events.push({ type: 'bare', copy, n, share, x: x + 0.5, y: y + 0.5 })
    if (share < 1) {
      return
    }
    this.clean.push(copy)
    this.cash += PRIZE[copy]!
    this.stats.earned += PRIZE[copy]!
    this.peel = world
      .rest(copy)
      .sort((a, b) => Math.hypot((b % W) - x, ((b / W) | 0) - y) - Math.hypot((a % W) - x, ((a / W) | 0) - y))
    this.events.push({ type: 'clean', copy, cash: PRIZE[copy]! })
  }
  /** The last of the stock lets go, nearest first, in about two seconds however much it is. */
  private shed() {
    this.falling = Math.max(this.falling, this.peel.length)
    this.due += Math.max(0.35, this.falling / 220)
    for (; this.due >= 1 && this.peel.length !== 0; this.due--) {
      this.fall()
    }
    if (this.peel.length !== 0) {
      return
    }
    this.falling = this.due = 0
    this.events.push({ type: 'shelf', copy: this.clean[this.clean.length - 1]! })
  }
  private falling = 0
  private due = 0
  private fall() {
    const t = must(this.peel.pop())
    const { world } = this
    if (world.kind[t] === OPEN || world.kind[t] === HARD) {
      world.bare[t] = 1
      world.changed.push(t)
    } else {
      const ore = world.ore[t] ?? 0
      world.ore[t] = 0
      const gone = this.clearTile(t % W, (t / W) | 0)
      this.events.push({ type: 'tile', x: t % W, y: (t / W) | 0, kind: STOCK, flaked: gone })
      if (ore !== 0) {
        this.drop(ore, t % W, (t / W) | 0)
      }
    }
  }
  /** After a tile has gone: what was lying on it drops, and what was held up by it thinks about it. */
  private settle(x: number, y: number) {
    const { world } = this
    if (y > 0) {
      const above = x + (y - 1) * W
      const code = world.loot[above] ?? 0
      if (code !== 0) {
        world.loot[above] = 0
        this.drop(code, x, y)
      }
      if (world.at(x, y - 1) === RUBBLE) {
        this.loosen(x, y - 1)
      }
    }
  }
  private drop(code: number, x: number, y: number) {
    while (this.world.open(x, y + 1) && y < H - 3) {
      y++
    }
    for (const dx of [0, 1, -1, 2, -2, 3, -3]) {
      if (this.world.open(x + dx, y) && (this.world.loot[x + dx + y * W] ?? 0) === 0) {
        let j = y
        while (this.world.open(x + dx, j + 1) && j < H - 3) {
          j++
        }
        if ((this.world.loot[x + dx + j * W] ?? 0) !== 0) {
          continue
        }
        this.world.loot[x + dx + j * W] = code
        return
      }
    }
    this.world.loot[x + y * W] = code
  }
  private loosen(x: number, y: number) {
    if (this.rocks.some((r) => Math.floor(r.x) === x && Math.floor(r.y) === y && r.wait > 0)) {
      return
    }
    this.rocks.push({ x: x + 0.5, y: y + 0.5, vy: 0, wait: 0.85, live: true })
    this.events.push({ type: 'shake', x: x + 0.5, y: y + 0.5 })
  }
  private fallRocks(dt: number) {
    const { world } = this
    // Rubble in a roof lets go when somebody comes by underneath.
    if (this.ticks % 12 === 0) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = 1; dy < 9; dy++) {
          const [x, y] = [Math.floor(this.x) + dx, Math.floor(this.y) - dy]
          if (y < 0) {
            break
          }
          if (world.open(x, y)) {
            continue
          }
          if (world.at(x, y) === RUBBLE && world.open(x, y + 1)) {
            this.loosen(x, y)
          }
          break
        }
      }
    }
    for (const r of this.rocks) {
      if (!r.live) {
        continue
      }
      if (r.wait > 0) {
        if (world.at(Math.floor(r.x), Math.floor(r.y)) !== RUBBLE) {
          r.live = false
          continue
        }
        if ((r.wait -= dt) <= 0) {
          this.clearTile(Math.floor(r.x), Math.floor(r.y))
          this.events.push({ type: 'rock', x: r.x, y: r.y })
        }
        continue
      }
      r.vy = Math.min(16, r.vy + G * dt)
      r.y += r.vy * dt
      if (Math.abs(r.x - this.x) < 0.74 && Math.abs(r.y - this.y) < 0.72) {
        r.live = false
        this.events.push({ type: 'crash', x: r.x, y: r.y })
        this.hurt('rubble', 6 + r.vy * 1.3)
        this.vy += 4
      } else if (world.dist(r.x, r.y) < 0.34 && r.vy > 1) {
        r.live = false
        this.events.push({ type: 'crash', x: r.x, y: r.y })
      }
    }
    if (this.rocks.length !== 0 && !this.rocks.some((r) => r.live)) {
      this.rocks.length = 0
    }
  }

  private burnCharge(dt: number) {
    const c = this.charge
    if (!c) {
      return
    }
    if (this.world.dist(c.x, c.y) > 0.16) {
      c.vy = Math.min(12, c.vy + G * dt)
      c.y += c.vy * dt
    } else {
      c.vy = 0
    }
    if ((c.left -= dt) > 0) {
      return
    }
    this.charge = null
    this.events.push({ type: 'boom', x: c.x, y: c.y })
    const r = 2.35
    for (let y = Math.floor(c.y - r); y <= c.y + r; y++) {
      for (let x = Math.floor(c.x - r); x <= c.x + r; x++) {
        const k = this.world.at(x, y)
        if (y < 0 || k === OPEN || k === HARD || k === SHELL || Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) > r) {
          continue
        }
        const ore = this.world.ore[x + y * W] ?? 0
        this.world.ore[x + y * W] = 0
        this.clearTile(x, y)
        if (ore !== 0) {
          this.drop(ore, x, y)
        }
      }
    }
    const away = Math.hypot(this.x - c.x, this.y - c.y)
    if (away < r + 0.6) {
      this.dig = null
      this.hurt('charge', 26 * (1 - away / (r + 1.4)))
      this.vx += ((this.x - c.x) / (away + 0.2)) * 9
      this.vy += ((this.y - c.y) / (away + 0.2)) * 9 - 3
    }
  }

  private take(code: number, x: number, y: number) {
    if (code >= FIND || this.stowed < this.room) {
      this.hold.push(code)
      this.weigh()
      this.events.push({ type: 'got', code, x: x + 0.5, y: y + 0.5, n: this.stowed })
      if (code < FIND && this.stowed === this.room) {
        this.events.push({ type: 'full', x: x + 0.5, y: y + 0.5 })
      }
      return true
    }
    this.drop(code, x, y)
    return false
  }
  private pickUp() {
    const { loot } = this.world
    const [tx, ty] = [Math.floor(this.x), Math.floor(this.y + 0.1)]
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = 0; dy <= 1; dy++) {
        const [x, y] = [tx + dx, ty + dy]
        if (y < 0 || y >= H) {
          continue
        }
        const code = loot[x + y * W] ?? 0
        if (code === 0 || Math.hypot(x + 0.5 - this.x, y + 0.7 - this.y) > 0.82) {
          continue
        }
        if (code === BOX) {
          loot[x + y * W] = 0
          const best = GOODS.reduce((v, g) => (y + 20 > g.from ? Math.max(v, g.value) : v), 0)
          const cash = Math.round((best * 5) / 10) * 10
          this.cash += cash
          this.stats.earned += cash
          this.events.push({ type: 'box', cash, x: x + 0.5, y: y + 0.5 })
        } else if (code >= FIND || this.stowed < this.room) {
          loot[x + y * W] = 0
          this.take(code, x, y)
        }
      }
    }
  }
  /** What the lamp has shown. */
  private look() {
    this.trip.deepest = Math.max(this.trip.deepest, this.y)
    this.stats.deepest = Math.max(this.stats.deepest, this.y)
    const l = layerAt(Math.max(0, this.y))
    if (l > this.last) {
      this.last = l
      this.events.push({ type: 'layer', index: l })
    }
    const t = Math.floor(this.x) + Math.floor(this.y) * W
    if (this.y >= 0) {
      const p = this.world.placeOf[t] ?? 0
      if (p !== 0 && !this.visited.includes(p - 1)) {
        this.visited.push(p - 1)
        this.events.push({ type: 'place', index: p - 1 })
        this.world.enter(this.world.places[p - 1]!)
      }
      this.world.touch(Math.floor(this.x), Math.floor(this.y))
      this.uncover(Math.floor(this.x), Math.floor(this.y))
    }
    if (this.ticks % 16 !== 0) {
      return
    }
    const r = this.light + 0.8
    for (let y = Math.max(0, Math.floor(this.y - r)); y <= Math.min(H - 1, this.y + r); y++) {
      for (let x = Math.max(0, Math.floor(this.x - r)); x <= Math.min(W - 1, this.x + r); x++) {
        if (Math.hypot(x + 0.5 - this.x, y + 0.5 - this.y) < r) {
          this.world.seen[x + y * W] = 1
        }
      }
    }
  }

  hurt(by: 'coolant' | 'hot' | 'rubble' | 'fall' | 'charge', amount: number, quiet = false) {
    this.hull -= amount
    if (!quiet) {
      this.events.push({ type: 'hurt', by, amount })
    } else if ((this.bore += amount) > 4) {
      this.bore = 0
      this.events.push({ type: 'hurt', by, amount: 4 })
    }
  }

  private garyTime(dt: number) {
    if (this.gary !== 'down') {
      return
    }
    const { gary } = this.world
    if (Math.hypot(this.x - gary.x, this.y - gary.y) > 2.4 || !this.grounded) {
      this.garyWait = Math.max(0, this.garyWait - dt)
      return
    }
    if (this.garyWait === 0) {
      this.events.push({ type: 'gary', what: 'meet' })
    }
    const before = this.garyWait
    this.garyWait += dt
    const strong = liftOf(this.jets, this.load, true) > G + 1.6
    if (!strong) {
      if (before < 4 && this.garyWait >= 4) {
        this.events.push({ type: 'gary', what: 'heavy' })
      }
      return
    }
    if (this.garyWait > 9) {
      // He can do the sum in his head. No point in leaving with a tank that does not get there.
      const need = (this.homeFuel(this.x, this.y, true) ?? Infinity) * 1.06
      if (need > this.fuel) {
        if (before <= 9) {
          this.events.push({ type: 'gary', what: 'far', need })
        }
        return
      }
      this.gary = 'aboard'
      this.warned = false
      this.events.push({ type: 'gary', what: 'aboard' })
    }
  }

  private dock() {
    const by = new Map<number, { code: number; n: number; cash: number }>()
    for (const code of this.hold) {
      const value = code >= FIND ? FINDS[code - FIND]!.value : GOODS[code - 1]!.value
      const row = by.get(code) ?? { code, n: 0, cash: 0 }
      row.n++
      row.cash += value
      by.set(code, row)
      if (code >= FIND && !this.finds.includes(code - FIND)) {
        this.finds.push(code - FIND)
      }
    }
    const sold = [...by.values()].sort((a, b) => a.cash - b.cash)
    const cash = sold.reduce((n, s) => n + s.cash, 0)
    this.cash += cash
    this.stats.earned += cash
    this.hold = []
    this.weigh()
    const fuel = Math.min(this.cash, this.fuelPrice())
    this.cash -= fuel
    const repair = Math.min(this.cash, this.repairPrice())
    this.cash -= repair
    this.fuel = this.tank
    this.hull = this.armour
    this.docked = true
    this.warned = false
    this.charge = null
    if (this.trip.deepest > 0.5) {
      this.stats.trips++
    }
    this.events.push({ type: 'dock', sold, cash, fuel, repair })
    if (this.gary === 'aboard') {
      this.gary = 'home'
      this.events.push({ type: 'gary', what: 'home' })
    }
  }
  private get tier() {
    return Object.values(this.levels).reduce((a, b) => a + b, 0)
  }
  fuelPrice() {
    return Math.round((1 - this.fuel / this.tank) * 9 * 1.17 ** this.tier)
  }
  repairPrice() {
    return Math.round((1 - this.hull / this.armour) * 26 * 1.18 ** this.tier)
  }

  buy(key: UpKey) {
    const price = priceOf(this.levels, key)
    if (!this.docked || price === undefined || price > this.cash) {
      return false
    }
    this.cash -= price
    this.levels = { ...this.levels, [key]: this.levels[key] + 1 }
    this.fuel = this.tank
    this.hull = this.armour
    this.events.push({ type: 'buy', key, level: this.levels[key] })
    return true
  }
  buyItem(key: ItemKey) {
    const item = must(ITEMS.find((i) => i.key === key))
    const price = item.price(this.levels)
    if (!this.docked || price > this.cash || this.items[key] >= item.most) {
      return false
    }
    this.cash -= price
    this.items = { ...this.items, [key]: this.items[key] + 1 }
    this.events.push({ type: 'item', key })
    return true
  }

  /** Calls the winch, wherever it is. */
  giveUp() {
    if (this.docked || this.dead) {
      return
    }
    this.die('fuel').left = 0.9
  }

  private die(why: 'fuel' | 'wreck') {
    const dead = { why, left: 2 }
    this.dead = dead
    this.dig = null
    this.hull = Math.max(0, this.hull)
    this.events.push({ type: 'dead', why })
    return dead
  }
  private tow() {
    const { why } = must(this.dead, 'dead')
    const [x, y] = [Math.floor(this.x), Math.max(0, Math.floor(this.y))]
    let lost = 0
    // Goods are gone. One-off things stay where the machine stopped.
    for (const code of this.hold) {
      if (code < FIND) {
        lost += GOODS[code - 1]!.value
      } else if (this.y > 0 && this.world.open(x, y)) {
        this.drop(code, x, y)
      } else if (!this.finds.includes(code - FIND)) {
        this.finds.push(code - FIND)
      }
    }
    const fee = towFee(this.cash, this.levels)
    const gary = this.gary === 'aboard'
    this.cash -= fee
    this.stats.towed++
    this.stats.trips++
    this.hold = []
    this.weigh()
    this.trip.deepest = 0
    if (gary) {
      this.gary = 'down'
      this.garyWait = 0
    }
    Object.assign(this, {
      dead: null,
      x: START.x,
      y: START.y,
      vx: 0,
      vy: 0,
      fuel: this.tank,
      hull: this.armour,
      docked: true,
      warned: false,
      grounded: true,
      charge: null,
    })
    this.rocks.length = 0
    this.events.push({ type: 'towed', fee, lost, why, gary })
  }
}
/** Average weight of one thing, so a full hold is about 1. */
const GOODS_WEIGHT = 1.25
