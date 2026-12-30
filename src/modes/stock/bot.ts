// A bot that plays Bar Stock through the same controls as the player.
import { must } from '../../core/must'
import {
  canDrill,
  climbOf,
  COOLANT,
  FEEL,
  G,
  GOODS,
  H,
  HOT,
  hardAt,
  ITEMS,
  liftOf,
  OPEN,
  priceOf,
  RUBBLE,
  SHELL,
  UPGRADES,
  type UpKey,
  W,
} from './rules'
import { seeded } from '../../core/random'
import { type Input, REST, type Sim } from './sim'
import { FIND, JAW, PAD } from './world'

/** What the best metal at that depth fetches. */
const topValue = (want: number, y: number) =>
  GOODS[
    Math.max(
      0,
      GOODS.findLastIndex((g) => g.from < Math.max(want, y) - 6),
    )
  ]!.value
const DIRS = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
] as const

/** Plays like somebody who has got the hang of it, through the same controls. For the checks, and for the picture behind the title. */
export class Bot {
  path: Array<number> = []
  private goal: 'dig' | 'home' | 'gary' = 'dig'
  private wait = 0
  private readonly rnd: () => number
  private stuck = 0
  /** Seconds off its own path, and what it tries then: a bit this way or that, drill going. */
  private lost = 0
  private wander: { left: number; x: number; down: boolean } | null = null
  private still = { dug: 0, x: 0, y: 0, time: 0 }
  /** Nothing left to dig: see scripts/stock-check.mjs. */
  done = false
  private straight = false
  private best = Infinity
  /** What did not work before, in seconds of extra cost. */
  readonly avoid: Map<number, number>
  private readonly cost = new Float32Array(W * H)
  private readonly from = new Int32Array(W * H)
  private tries = 0
  log = {
    replans: 0,
    stuck: 0,
    spareAtHome: new Array<number>(),
    buys: new Array<{ trip: number; time: number; key: string; level: number }>(),
    blocked: 0,
  }

  readonly sim: Sim
  readonly o: {
    shop?: boolean
    careless?: number
    toBottom?: boolean
    clean?: number
    avoid?: Map<number, number>
  }
  constructor(
    sim: Sim,
    seed = 1,
    o: {
      shop?: boolean
      careless?: number
      toBottom?: boolean
      clean?: number
      avoid?: Map<number, number>
    } = {},
  ) {
    this.sim = sim
    this.o = o
    this.rnd = seeded(seed)
    this.avoid = o.avoid ?? new Map<number, number>()
  }

  /** Seconds to get to every tile from here, without drilling up. */
  private plan(sx: number, sy: number, limit = 60) {
    const { world, power } = this.sim
    const { cost, from } = this
    cost.fill(Infinity)
    from.fill(-1)
    const buckets: Array<Array<number>> = []
    const push = (t: number, c: number) => (buckets[Math.floor(c * 8)] ??= []).push(t)
    const s = sx + Math.max(0, sy) * W
    if (sy < 0) {
      for (let x = JAW; x < W - JAW; x++) {
        if (world.kind[x] === OPEN || canDrill(world.kind[x]!)) {
          cost[x] = Math.abs(x - sx) * 0.16 + (world.kind[x] === OPEN ? 0.2 : this.time(x, 0))
          push(x, cost[x]!)
        }
      }
    } else if (world.fits(sx + 0.5, sy + 0.5)) {
      cost[s] = 0
      push(s, 0)
    }
    // Squeezed in beside the part, off the grid: start from the tiles round about.
    else {
      for (let j = sy - 1; j <= sy + 1; j++) {
        for (let i = sx - 1; i <= sx + 1; i++) {
          if (j >= 0 && world.open(i, j) && world.fits(i + 0.5, j + 0.5)) {
            cost[i + j * W] = 0.3
            push(i + j * W, 0.3)
          }
        }
      }
    }
    for (let b = 0; b < buckets.length; b++) {
      const list = buckets[b]
      if (!list) {
        continue
      }
      for (let q = 0; q < list.length; q++) {
        const t = list[q]!
        if (Math.floor(cost[t]! * 8) < b) {
          continue
        }
        const [x, y] = [t % W, (t / W) | 0]
        const floor = world.floor(x, y)
        for (const [dx, dy] of DIRS) {
          const [i, j] = [x + dx, y + dy]
          if (j < 0 || i < JAW || i >= W - JAW || j >= H - 2) {
            continue
          }
          const k = world.kind[i + j * W]!
          let c = cost[t]!
          if (k === OPEN) {
            if (!world.gap(x, y, i, j)) {
              continue
            }
            c += this.straight && this.goal === 'gary' ? (dy > 0 ? 0.1 : 2) : dy < 0 ? 0.16 : dy > 0 ? 0.1 : 0.19
          } else {
            const loose = this.o.clean !== undefined && world.clings(i, j)
            if (
              !canDrill(k) ||
              (!loose && (dy < 0 || (dy === 0 && !floor))) ||
              !world.gap(x, y, i, j) ||
              hardAt(j) / power > FEEL.refuse
            ) {
              continue
            }
            c += this.time(j, k) + (this.straight && dy === 0 ? 2 : 0) + (this.avoid.get(i + j * W) ?? 0)
          }
          if (c < cost[i + j * W]! - 1e-4 && c < limit) {
            cost[i + j * W] = c
            from[i + j * W] = t
            push(i + j * W, c)
          }
        }
      }
    }
  }
  private time(y: number, k: number) {
    return this.sim.digTime(y, k) + (k === HOT ? 5 : k === COOLANT ? 5 : k === RUBBLE ? 0.3 : 0)
  }
  private trace(t: number) {
    const path = []
    for (; t >= 0; t = this.from[t]!) {
      path.push(t)
    }
    return path.reverse()
  }

  /** The row it is in. On the part itself, half a tile off the grid, that is the one it can drill along: the one above. */
  private row() {
    const { sim } = this
    const [x, y] = [Math.floor(sim.x), Math.floor(sim.y)]
    return y > 0 &&
      sim.y - y < 0.5 + (sim.grounded ? 0.5 : 0) &&
      sim.world.open(x, y) &&
      !sim.world.fits(x + 0.5, y + 0.5) &&
      sim.world.open(x, y - 1)
      ? y - 1
      : y
  }
  /** How deep it pays to work with this machine. */
  depth() {
    const { sim } = this
    let y = 6
    for (; y < H - 14; y++) {
      const up = climbOf(sim.jets, 0.8)
      const fuel = (y / up) * (0.46 * sim.jets + 0.09) * 1.5
      if (hardAt(y) / sim.power > 1.9 || fuel > sim.tank * 0.36) {
        break
      }
    }
    return y
  }

  private choose(wide = false): void {
    const { sim } = this
    const [x, y] = [Math.floor(sim.x), this.row()]
    this.stuck = 0
    this.best = Infinity
    if (!wide) {
      this.log.replans++
    }
    if (this.goal === 'home') {
      const way = sim.world.wayHome(sim.x, sim.y)
      this.path = way ? way.path : []
      return
    }
    this.plan(x, y, this.goal === 'gary' || this.o.clean !== undefined ? 200 : wide ? 70 : 9)
    const { world } = sim
    if (this.o.clean !== undefined) {
      // Only here to take the stock off one part: the nearest piece of it, higher ones first, so that there is still a floor to work from.
      let [to, least] = [-1, Infinity]
      for (let t = 0; t < W * H; t++) {
        if (this.cost[t] === Infinity || t === x + y * W) {
          continue
        }
        // Drilled away itself, or brushed off in passing.
        let left = world.skin[t] === this.o.clean + 1 && (world.bare[t] ?? 0) === 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const n = t + dx + dy * W
            left ||=
              n >= 0 &&
              world.skin[n] === this.o.clean + 1 &&
              (world.bare[n] ?? 0) === 0 &&
              (world.kind[n] === OPEN || world.kind[n] === SHELL)
          }
        }
        const c = this.cost[t]! + ((t / W) | 0) * 0.5
        if (left && c < least) {
          least = c
          to = t
        }
      }
      if (to < 0) {
        // Nothing from just here. A wriggle, and another look; after a good many of those there is nothing.
        this.path = []
        if (++this.tries > 14) {
          this.done = true
        } else {
          this.wander = { left: 0.5 + this.rnd(), x: this.rnd() > 0.5 ? 1 : -1, down: this.rnd() > 0.6 }
        }
        return
      }
      this.tries = 0
      this.path = this.trace(to)
      return
    }
    const want = this.o.toBottom ? H - 5 : this.depth()
    const spare = sim.fuel - (sim.homeFuel() ?? 0)
    let best = -1
    let score = 0
    const fits = sim.stowed < sim.room
    if (this.goal === 'gary') {
      best = world.gary.x - 0.5 + (H - 3) * W
    } else {
      const top = topValue(want, sim.y)
      for (let t = 0; t < W * H; t++) {
        if ((world.seen[t] ?? 0) === 0 || this.cost[t] === Infinity) {
          continue
        }
        const ore = world.ore[t] ?? 0
        const code = ore !== 0 ? ore : (world.loot[t] ?? 0)
        if (code === 0 || (!fits && code < FIND)) {
          continue
        }
        const value = code >= FIND ? top : code === 19 ? top * 5 : GOODS[code - 1]!.value
        if (value < top * 0.12) {
          continue
        }
        const s = value / (this.cost[t]! + 0.6) / (1 + Math.max(0, want * 0.6 - ((t / W) | 0)) * 0.08)
        if (this.cost[t]! * 0.5 < spare && s > score && (!this.o.toBottom || this.cost[t]! < 1.2)) {
          score = s
          best = t
        }
      }
      // Nothing worth it in sight: on down, or along when it is deep enough.
      if (best < 0 || (score < top * 0.12 && y < want)) {
        // The easiest way to somewhere a good bit lower, however far round it is; or anywhere new at this depth.
        let low = Infinity
        const [y0, y1] = y < want - 3 ? [y + 4, Math.min(want + 2, y + 9)] : [want - 12, want + 3]
        for (let t = Math.max(0, y0) * W; t < Math.min(H, y1 + 1) * W; t++) {
          if (this.cost[t] === Infinity || this.cost[t]! < 0.4 || world.kind[t] === OPEN) {
            continue
          }
          const c = this.cost[t]! * (0.8 + this.rnd() * 0.5) + (y < want - 3 ? 0 : (world.seen[t] ?? 0) !== 0 ? 3 : 0)
          if (c < low) {
            low = c
            best = t
          }
        }
      }
    }
    // Nothing here pays, and there is no way down near by: look further round, past the part.
    if (
      !wide &&
      (best < 0 ||
        this.cost[best] === Infinity ||
        (this.goal === 'dig' && score < topValue(want, sim.y) * 0.12 && y < want - 3 && ((best / W) | 0) < y + 4))
    ) {
      this.choose(true)
      return
    }
    if (best < 0 || this.cost[best] === Infinity) {
      // Boxed in: the lowest place that can be reached, or home.
      let low = -1
      for (let t = 0; t < W * H; t++) {
        if (this.cost[t]! < Infinity && this.cost[t]! > 0 && (low < 0 || t > low + W) && ((t / W) | 0) <= want + 4) {
          low = t
        }
      }
      best = low
      // Nobody goes home with a full tank and an empty hold. On a bit, and another look.
      const off = this.rnd() < 0.3 || best < 0
      if (off && sim.fuel > sim.tank * 0.6 && this.tries++ < 6) {
        this.path = []
        this.wander = {
          left: 1.5 + this.rnd() * 1.5,
          x: sim.x < W / 2 === this.rnd() < 0.7 ? 1 : -1,
          down: this.rnd() > 0.7,
        }
        return
      }
      if (off) {
        this.goal = 'home'
        this.log.blocked++
        this.choose(true)
        return
      }
    }
    this.path = this.trace(best)
  }

  shop() {
    const { sim } = this
    if (this.o.shop === false) {
      return
    }
    // Whatever is cheapest, but the drill and the tank first when they cost about the same.
    for (;;) {
      const next = UPGRADES.map((u) => ({ key: u.key, price: priceOf(sim.levels, u.key) ?? Infinity }))
        .map((u) => ({
          ...u,
          want:
            u.price *
            (
              { drill: 0.8, tank: 0.85, hold: 0.95, jets: 0.95, armour: 1.05, lights: 1 } satisfies Record<
                UpKey,
                number
              >
            )[u.key],
        }))
        .sort((a, b) => a.want - b.want)[0]!
      if (!Number.isFinite(next.price) || !sim.buy(next.key)) {
        break
      }
      this.log.buys.push({ trip: sim.stats.trips, time: sim.stats.time, key: next.key, level: sim.levels[next.key] })
    }
    const can = ITEMS[0]!
    if (Object.values(sim.levels).every((l) => l >= 5) && sim.items.can < 1 && sim.cash > can.price(sim.levels)) {
      sim.buyItem('can')
    }
  }

  act(dt: number): Input {
    const { sim } = this
    const { world } = sim
    if (sim.dead) {
      return REST
    }
    if (sim.docked) {
      if (this.goal === 'home') {
        this.goal = 'dig'
        this.tries = 0
        this.path = []
        this.shop()
        // Everybody stands about in the shop for a moment.
        this.wait = 3
      }
      if ((this.wait -= dt) > 0) {
        return REST
      }
      const done =
        Object.values(sim.levels).every((l) => l >= 5) ||
        (sim.levels.jets >= 4 && sim.levels.tank >= 5 && sim.levels.drill >= 5)
      if (this.goal === 'dig' && done && sim.gary === 'down' && this.o.clean === undefined) {
        this.goal = 'gary'
      }
    }
    if (this.goal !== 'home') {
      const careless = this.o.careless ?? 0
      if (
        (sim.warned && sim.fuel < (sim.homeFuel() ?? 0) * (1.35 - careless)) ||
        (sim.stowed >= sim.room && !this.o.toBottom && this.goal !== 'gary') ||
        sim.hull < sim.armour * 0.32 ||
        sim.gary === 'aboard'
      ) {
        this.goal = 'home'
        this.path = []
      }
    }
    if (this.goal === 'gary' && sim.garyWait > 0) {
      if (sim.garyWait < 10) {
        return REST
      }
      // Too far round for one tank with him on board: home, and a straighter hole next time.
      this.straight = true
      this.goal = 'home'
      this.path = []
    }
    if (sim.dig) {
      // Lets go when the next tile is not straight on, so that it does not run past.
      const d = sim.dig
      const k = this.path.indexOf(d.x + d.y * W)
      const on = this.goal !== 'home' && k >= 0 && this.path[k + 1] === d.x + d.dx + (d.y + d.dy) * W
      return d.p < 0.6 || on ? { x: d.dx, up: 0, down: d.dy > 0 } : REST
    }
    // Nothing drilled and no ground covered: on, the way it was going, and look again from there.
    if (this.still.dug !== sim.trip.dug || Math.hypot(sim.x - this.still.x, sim.y - this.still.y) > 2.5) {
      this.still = { dug: sim.trip.dug, x: sim.x, y: sim.y, time: 0 }
    } else if (!this.wander && this.goal === 'dig' && this.o.clean === undefined && (this.still.time += dt) > 4) {
      this.still.time = 0
      const on = this.path.length !== 0 ? Math.sign((must(this.path.at(-1)) % W) + 0.5 - sim.x) : 0
      this.wander = {
        left: 1.5 + this.rnd() * 1.5,
        x: this.rnd() < 0.75 && on !== 0 ? on : this.rnd() > 0.5 ? 1 : -1,
        down: this.rnd() > 0.75,
      }
    } else if (!this.wander && this.o.clean !== undefined && (this.still.time += dt) > 4) {
      // It cannot be got at from here: another way in.
      this.still.time = 0
      const t = this.path.find((n) => world.kind[n] !== OPEN)
      if (t !== undefined) {
        this.avoid.set(t, (this.avoid.get(t) ?? 0) + 40)
      }
      this.path = []
    }
    if (this.wander) {
      const { x, down } = this.wander
      if ((this.wander.left -= dt) < 0) {
        this.wander = null
        this.path = []
      }
      return down ? { x: 0, up: 0, down } : { x, up: 0, down: false }
    }
    const x = Math.floor(sim.x)
    const y = this.row()
    if (y < 0 && this.goal !== 'home') {
      // On top of the block: over to where the way down starts.
      if (this.path.length === 0 || this.path[0]! >= W) {
        this.choose()
      }
      // The last one along the top edge, if the way starts by running along it.
      const nx = this.path[Math.max(0, this.path.findIndex((t) => t >= W) - 1)]
      if (nx === undefined) {
        return REST
      }
      this.stuck = 0
      this.best = Infinity
      const off = nx + 0.5 - sim.x
      if (Math.abs(off) > 0.25) {
        // Over the holes that are already there, not into them.
        let holes = false
        for (let i = Math.min(x, nx) - 1; i <= Math.max(x, nx) + 1; i++) {
          holes ||= world.open(i, 0)
        }
        return { x: Math.max(-1, Math.min(1, off * 1.4 - sim.vx * 0.15)), up: holes ? this.hover(-1) : 0, down: false }
      }
      return { x: 0, up: 0, down: true }
    }
    // The way home is kept with a row for the sky.
    const at = (t: number) => (this.goal === 'home' ? [t % W, ((t / W) | 0) - 1] : [t % W, (t / W) | 0])
    const find = () =>
      this.path.findIndex((t) => {
        const [a, b] = at(t)
        return a === x && b === Math.max(y, this.goal === 'home' ? -1 : 0)
      })
    let i = find()
    if (this.path.length === 0 || i < 0 || i === this.path.length - 1) {
      if (this.goal === 'home' && y < 0) {
        return this.landOnPad()
      }
      if (i >= 0 || this.path.length === 0 || (this.stuck += dt) > 1.2) {
        this.choose()
      }
      i = find()
      if (i < 0) {
        if ((this.lost += dt) > 3.5) {
          this.lost = 0
          this.wander = { left: 0.8 + this.rnd() * 1.2, x: this.rnd() > 0.5 ? 1 : -1, down: this.rnd() > 0.7 }
        }
        if (this.path.length === 0) {
          return this.goal === 'home' ? this.landOnPad() : REST
        }
        const ways = this.path.filter((t) => {
          const [p = 0, q = 0] = at(t)
          return q < 0 || world.open(p, q)
        })
        const near = (ways.length !== 0 ? ways : this.path).reduce((a, t) => {
          const [p = 0, q = 0] = at(t)
          const [r = 0, s = 0] = at(a)
          return Math.hypot(p + 0.5 - sim.x, q + 0.5 - sim.y) < Math.hypot(r + 0.5 - sim.x, s + 0.5 - sim.y) ? t : a
        })
        const [p = 0, q = 0] = at(near)
        return {
          x: Math.max(-1, Math.min(1, (p + 0.5 - sim.x) * 2.5 - sim.vx * 0.3)),
          up: this.hover(q + 0.5),
          down: false,
        }
      }
    }
    this.lost = Math.max(0, this.lost - dt * 0.3)
    // Not getting anywhere?
    if (this.path.length - i < this.best) {
      this.best = this.path.length - i
      this.stuck = 0
    } else if ((this.stuck += dt) > 5) {
      this.log.stuck++
      const n = this.path[i + 1]
      if (n !== undefined && this.goal !== 'home') {
        this.avoid.set(n, (this.avoid.get(n) ?? 0) + 8)
      }
      this.path = []
      return { x: this.rnd() > 0.5 ? 1 : -1, up: 0.8, down: false }
    }
    const [nx = 0, ny = 0] = at(this.path[i + 1]!)
    const solid = this.goal !== 'home' && ny >= 0 && !world.open(nx, ny)
    if (solid) {
      if (ny < y) {
        return {
          x:
            Math.max(-1, Math.min(1, (x + 0.5 - sim.x) * 3 - sim.vx * 0.4)) * (Math.abs(sim.x - x - 0.5) > 0.1 ? 1 : 0),
          up: 1,
          down: false,
        }
      }
      if (nx !== x && !world.floor(x, y)) {
        return { x: nx - x, up: this.hover(y + 0.55), down: false }
      }
      if (ny > y) {
        return Math.abs(sim.x - x - 0.5) > 0.4
          ? { ...REST, x: Math.sign(x + 0.5 - sim.x) * 0.6 }
          : { x: 0, up: 0, down: true }
      }
      return sim.grounded || world.open(x, y + 1)
        ? { x: nx - x, up: 0, down: false }
        : { x: (nx - x) * 0.3, up: 0, down: false }
    }
    // Along an open run to its end.
    const [dx, dy] = [nx - x, ny - y]
    let run = 1
    while (this.path[i + run + 1] !== undefined) {
      const [a = 0, b = 0] = at(this.path[i + run]!)
      const [c = 0, d = 0] = at(this.path[i + run + 1]!)
      if (c - a !== dx || d - b !== dy || (this.goal !== 'home' && d >= 0 && !world.open(c, d))) {
        break
      }
      run++
    }
    if (dx !== 0) {
      const goalX = x + dx * run + 0.5
      const needHover =
        [0, 1].some((k) => world.open(x + dx * k, y + 1)) &&
        !(run === 1 && this.path[i + 2] !== undefined && at(this.path[i + 2]!)[1]! > y)
      const off = goalX - sim.x
      return {
        x: Math.max(-1, Math.min(1, off * 1.6 - sim.vx * 0.08)),
        up: needHover && y >= 0 ? this.hover(y + 0.58) : 0,
        down: false,
      }
    }
    const centre = Math.max(-1, Math.min(1, (x + 0.5 - sim.x) * 3 - sim.vx * 0.4))
    if (dy < 0) {
      const goalY = y - run + 0.45
      const after = this.path[i + run + 1]
      const free = after === undefined || run > 1
      const speed = Math.sqrt(Math.max(0, 2 * G * 0.6 * (sim.y - goalY - 0.3))) + (free ? 0.4 : 0.2)
      return { x: Math.abs(centre) < 0.25 ? 0 : centre, up: sim.vy > -speed ? 1 : 0, down: false }
    }
    let floor = y
    while (world.open(x, floor + 1)) {
      floor++
    }
    const net = Math.max(2, liftOf(sim.jets, sim.load, sim.gary === 'aboard') + 9 - G)
    const stop = Math.min(floor + 0.6, y + run + 0.6)
    // Soft on a floor, and nearly still where it has to turn off in mid-air.
    const safe =
      floor > y + run
        ? Math.sqrt(2 * net * 0.4 * Math.max(0, stop - sim.y - 0.5)) + 0.7
        : Math.sqrt(8 ** 2 + 2 * net * 0.75 * Math.max(0, stop - sim.y - 0.6))
    return { x: Math.abs(centre) < 0.25 ? 0 : centre, up: sim.vy > safe ? 1 : 0, down: sim.grounded }
  }
  private hover(goal: number) {
    const { sim } = this
    return sim.vy > (goal - sim.y) * 5 ? 1 : 0
  }
  private landOnPad(): Input {
    const { sim } = this
    const off = PAD + 0.5 - sim.x
    const near = Math.abs(off) < 2.4
    return {
      x: Math.max(-1, Math.min(1, off * 0.9 - sim.vx * 0.12)),
      up: near ? (sim.vy > 4 ? 1 : 0) : this.hover(-0.9),
      down: false,
    }
  }
}
