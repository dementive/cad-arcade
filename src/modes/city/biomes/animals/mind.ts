import { entriesOf, must, or } from '../../../../core/must'
import type { Rng } from '../../streets/grid'
import { type Cast, type Frame, type Pose, still } from './cast'
import { type Habit, HABITS, type Job } from './habits'
import type { Act, Kind } from './kind'
import type { Perch, Trunk, Yard } from './terrain'

/*
 * What animals do. Most of a group is still most of the time: everybody has something to do where it stands, for as long as such
 * things take, and now and then the first of them goes somewhere else and the rest come along, one after the other.
 * A way is planned once, as a smooth curve that keeps clear of everything, and then walked: faster on the straight, slower in the bends.
 */

/** The weather where they are, each from 0 to 1. */
export interface Felt {
  rain: number
  snow: number
  storm: number
  heat: number
}
/** What goes on around them. */
export interface Around {
  time: number
  night: number
  felt: Felt
  eye: { x: number; y: number; z: number }
  people: ReadonlyArray<{ x: number; y: number; z: number; gone?: boolean }>
  boats: ReadonlyArray<{ x: number; y: number; z: number; half: number }>
  /** The highest thing at a place, whatever it is. */
  top: (x: number, y: number) => number
  splash: (x: number, y: number, z: number, big: number) => void
  /** One of them left in a hurry. */
  feathers?: (x: number, y: number, z: number) => void
  /** The town's traffic, for those who stand in its way. */
  cars?: {
    net: { lanes: Array<{ herd?: { from: number; to: number } | null }> }
    list: ReadonlyArray<{ x: number; y: number }>
  }
}

const TAU = Math.PI * 2
const wrap = (a: number) => {
  a = (a + Math.PI) % TAU
  return (a < 0 ? a + TAU : a) - Math.PI
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const STEPS = 26

/** A way from one place to another: x, y, z and how far along, for some places on it. */
export interface Way {
  p: Float32Array
  n: number
  long: number
  air: boolean
  /** A jump, and how high. */ leap: number
  slow: number
  run: boolean
  /** Tail first. */ back?: boolean
  /** Over ice, carefully. */ icy?: boolean
}

export interface Being {
  size: number
  coat: readonly [number, number, number]
  /** Whose child it is. */
  of: Being | null
  x: number
  y: number
  z: number
  /** Which way it looks, how fast it goes and how fast it turns. */
  a: number
  v: number
  w: number
  phase: number
  act: Act
  /** Seconds left of that. */
  t: number
  way: Way | null
  s: number
  i: number
  /** What it does once it gets there, and seconds until it sets off. */
  later: Act | null
  wait: number
  /** Turning on the spot, toward this. */
  turn: number | null
  /** 1: go, 0: somebody is in front. */
  free: number
  stuck: number
  goal: Pose
  mid: Pose
  pose: Pose
  /** How fast it changes from one pose to the next. */
  ease: number
  look: { x: number; y: number; z: number } | null
  seed: number
  air: boolean
  perch: Perch | null
  /** Seconds in the air since it took off. */
  aloft: number
  /** Taken up by somebody: how high. */
  held: number
  dive: number
  /** How far it is down its hole, 0 to 1. */
  under: number
  /** On somebody's back. */
  on: Being | null
  /** Something it is in the middle of, for its habit. */
  job: Job | null
}

/** Where a group lives: ground or water of its own, trees to sit in, or air to fly in. */
export interface Nest {
  kind: Kind
  n: number
  x: number
  y: number
  z: number
  yard?: Yard | undefined
  perches?: Array<Perch> | undefined
  air?: { r: number; low: number; high: number }
  /** Below the part: nothing to fly over. */ cave?: boolean
  /** Kept by the farm. */ farm?: boolean
  /** Goes with that one. */ after?: Herd
  /** And the other way round. */ pal?: Herd
  /** Where they hide. */ den?: Herd
  /** Somebody sees to it that nobody stays behind. */ led?: boolean
  trunks?: Array<Trunk> | undefined
  /** Which way a shed looks, and how far from its middle one stands at the door. */ a?: number
  door?: number
  /** A road they could cross. */ road?: Road
}
/** A piece of road next to a pasture: a yard with the road in it, where they stand, and which lanes have to wait. */
interface Road {
  yard: Yard
  home?: Yard | undefined
  x: number
  y: number
  /** Where they gather before they cross. */ side: { x: number; y: number }
  lanes: Array<{ id: number; from: number; to: number }>
}

/** How long somebody does something, in seconds. */
const LONG: Record<Act, [number, number]> = {
  stand: [2.5, 7],
  look: [3, 8],
  eat: [7, 18],
  drink: [5, 9],
  sit: [12, 34],
  lie: [25, 70],
  sleep: [50, 140],
  tall: [4, 11],
  wash: [5, 12],
  call: [2, 4],
  go: [1, 1],
  play: [1, 1],
  hunt: [1, 1],
  hide: [20, 60],
  climb: [20, 40],
  wallow: [25, 60],
  rummage: [9, 20],
}

/** Its way as it is now: a plain read, since a call such as `plan` may have set it after an earlier check. */
const wayOf = (b: Being): Way | null => b.way
const at_ = { x: 0, y: 0, z: 0, hx: 1, hy: 0, hz: 0 }
const along = (w: Way, s: number, b: { i: number }) => {
  const { p, n } = w
  let i = b.i
  while (i < n - 2 && p[i * 4 + 7]! < s) {
    i++
  }
  b.i = i
  const o = i * 4
  const d = p[o + 7]! - p[o + 3]! !== 0 ? p[o + 7]! - p[o + 3]! : 1
  const t = clamp((s - p[o + 3]!) / d, 0, 1)
  at_.x = p[o]! + (p[o + 4]! - p[o]!) * t
  at_.y = p[o + 1]! + (p[o + 5]! - p[o + 1]!) * t
  at_.z = p[o + 2]! + (p[o + 6]! - p[o + 2]!) * t
  // The heading between two corners, so that nobody turns in jerks.
  const [a, c] = [Math.max(0, i - 1) * 4, Math.min(n - 1, i + 2) * 4]
  const [ux, uy, vx, vy] = [p[o + 4]! - p[a]!, p[o + 5]! - p[a + 1]!, p[c]! - p[o]!, p[c + 1]! - p[o + 1]!]
  at_.hx = ux + (vx - ux) * t
  at_.hy = uy + (vy - uy) * t
  at_.hz = (p[o + 6]! - p[o + 2]!) / d
}

export class Herd {
  readonly all: Array<Being> = []
  readonly kind: Kind
  readonly f: Frame
  /** Where they are just now, and how far they are spread. */
  x: number
  y: number
  z: number
  r = 1
  /** Seconds until they go somewhere, look about for trouble, and forget about it. */
  trip: number
  private watch = 0
  calm = 0
  private air = 0
  /** Time that has not been lived yet, for those nobody sees. */
  late = 0
  readonly wings: boolean
  readonly swims: boolean
  /** How much of its water is ice, 0 to 1. */
  iced = 0
  /** How deep its yard goes into the water while there is no ice. */
  deep?: number
  readonly habit?: Habit | undefined
  job: Job | null = null
  readonly nest: Nest
  readonly rng: Rng
  constructor(nest: Nest, f: Frame, rng: Rng) {
    this.nest = nest
    this.rng = rng
    const { kind, n, yard, perches } = nest
    this.kind = kind
    this.habit = kind.habit && HABITS[kind.habit]
    this.f = f
    this.x = nest.x
    this.y = nest.y
    this.z = nest.z
    this.wings = f.wings && kind.how === 'fly'
    this.swims = kind.how === 'swim' || kind.how === 'dive'
    this.trip = rng.range(4, 30)
    this.air = kind.home === 'sky' ? rng.range(20, 60) : 0
    const young = n > 1 ? Math.min(kind.young ?? 0, n - 1) : 0
    for (let i = 0; i < n; i++) {
      const child = i >= n - young
      const of = child ? this.all[Math.min(i - (n - young), this.all.length - 1) % Math.max(1, n - young)]! : null
      const coat = rng.pick(kind.coats ?? ['#ffffff'])
      const lin = (k: number) => Math.pow(parseInt(coat.slice(k, k + 2), 16) / 255, 2.2)
      const c: [number, number, number] = [lin(1), lin(3), lin(5)]
      const b: Being = {
        size: f.size * (child ? rng.range(0.52, 0.64) : rng.range(0.93, 1.07)),
        coat: of ? of.coat : c,
        of,
        x: nest.x,
        y: nest.y,
        z: nest.z,
        a: rng.range(0, TAU),
        v: 0,
        w: 0,
        phase: rng.next(),
        act: 'stand',
        t: rng.range(0, 6),
        way: null,
        s: 0,
        i: 0,
        later: null,
        wait: 0,
        turn: null,
        free: 1,
        stuck: 0,
        goal: still(),
        mid: still(),
        pose: still(),
        ease: 0.2,
        look: null,
        seed: rng.range(0, 100),
        air: false,
        perch: null,
        aloft: 0,
        held: 0,
        dive: 0,
        under: 0,
        on: null,
        job: null,
      }
      if ((perches?.length ?? 0) !== 0 && (kind.home === 'tree' || !yard)) {
        const p = this.free(b)
        if (p) {
          this.sit(b, p)
        } else if (!nest.air) {
          continue
        }
      } else if (yard) {
        const at =
          kind.how === 'still' && n === 1
            ? ([nest.x, nest.y] as const)
            : this.slot(of ?? { x: nest.x, y: nest.y }, of ? 1 : 2.2 + n * 0.5)
        if (!at) {
          continue
        }
        ;[b.x, b.y] = at
        b.z = yard.z(b.x, b.y)
      }
      if (nest.a !== undefined) {
        b.a = nest.a
      }
      if (nest.air && kind.home === 'sky') {
        b.air = true
        const [a, r] = [rng.range(0, TAU), nest.air.r * 0.6]
        b.x = nest.x + Math.cos(a) * r
        b.y = nest.y + Math.sin(a) * r
        b.z = rng.range(nest.air.low, nest.air.high)
        b.a = a + 1.57
        b.v = kind.run * 0.7
      }
      this.all.push(b)
      if (!b.air) {
        this.start(b, this.idle(b))
        b.t *= rng.next()
        Object.assign(b.mid, b.goal)
        Object.assign(b.pose, b.goal)
      }
    }
  }

  // ---------------------------------------------------------------- where to

  /** A place for one of them: near another place, and not where somebody already is or is going. */
  /** Where it is going to be. */
  bound(o: Being): [number, number] {
    return o.way ? [o.way.p[o.way.n * 4 - 4]!, o.way.p[o.way.n * 4 - 3]!] : [o.x, o.y]
  }
  slot(near: { x: number; y: number }, far: number): [number, number] | null {
    const {
      kind,
      f,
      rng,
      nest: { yard },
    } = this
    if (!yard) {
      return null
    }
    const gap = Math.max(0.16, f.long * (kind.apart ?? 1.35))
    const { after } = this.nest
    for (let k = 0; k < 14; k++) {
      const at = yard.spot(rng, near, far + k * 0.14)
      if (
        at &&
        !after?.all.some((o) => Math.hypot(o.x - at[0], o.y - at[1]) < after.f.long * 0.55 + f.long * 0.5) &&
        !this.all.some((o) => {
          const [x, y] = this.bound(o)
          return Math.hypot(x - at[0], y - at[1]) < gap * ((o.size + f.size) / 2 / f.size)
        })
      ) {
        return at
      }
    }
    return null
  }
  free(b: Being, far = Infinity): Perch | null {
    const {
      rng,
      nest: { perches },
    } = this
    const l = must(perches, 'perches').filter(
      (p) => !p.taken && p !== b.perch && Math.hypot(p.x - b.x, p.y - b.y) < far,
    )
    return l.length !== 0 ? rng.pick(l) : null
  }
  sit(b: Being, p: Perch) {
    if (b.perch) {
      b.perch.taken = false
    }
    b.perch = p
    p.taken = true
    b.x = p.x
    b.y = p.y
    b.z = p.z
  }

  /** Somewhere to go that lies more or less ahead: nobody turns round without a reason. On the water also away from the bank. */
  ahead(b: Being, far: number, least: number): [number, number] | null {
    const {
      rng,
      swims,
      nest: { yard },
    } = this
    let [best, low]: [[number, number] | null, number] = [null, Infinity]
    for (let k = 0; k < 9; k++) {
      const at = must(yard, 'yard').spot(rng, b, far, least)
      if (!at) {
        continue
      }
      const v =
        Math.abs(wrap(Math.atan2(at[1] - b.y, at[0] - b.x) - b.a)) +
        rng.next() * 0.6 -
        (swims ? Math.min(1.2, must(yard, 'yard').clear(...at)) : 0)
      if (v < low) {
        low = v
        best = at
      }
    }
    return best
  }
  /** A smooth way there over the ground, or none. It starts the way it is looking, unless that will not do. */
  plan(b: Being, x: number, y: number, o: { slow?: number; run?: boolean; end?: number; leap?: number } = {}): boolean {
    const { yard } = this.nest
    const { rng, f } = this
    if (!yard) {
      return false
    }
    const d = Math.hypot(x - b.x, y - b.y)
    if (d < 0.02) {
      return false
    }
    const straight = Math.atan2(y - b.y, x - b.x)
    const off = wrap(straight - b.a)
    const long = f.long * (b.size / f.size)
    const body = Math.min(0.24, long * 0.3)
    const { swims, kind } = this
    for (let k = 0; k < 6; k++) {
      // First the way it stands; if there is no room for that, it turns round before it goes. Whoever swims goes in a wide curve, or not at all.
      const pivot = swims
        ? false
        : kind.glides
          ? k > 4
          : k > 2 || Math.abs(off) > 2.4 || (Math.abs(off) > 1 && d < long * 1.6)
      const tight = swims ? (k < 3 ? 1.5 : 0.9) * long + 0.04 : 0.45 * long + 0.03
      if (swims && Math.abs(off) > 1.75) {
        return false
      }
      const a0 = pivot ? straight + rng.range(-0.35, 0.35) : b.a
      // One bend, the same all the way: it ends as far to the other side as it began.
      const a1 = o.end ?? straight + clamp(wrap(straight - a0), -1.75, 1.75) + rng.range(-0.12, 0.12) * k
      const reach = d * (0.34 + Math.min(1.75, Math.abs(wrap(straight - a0))) ** 2 * 0.11)
      const [ax, ay] = [b.x + Math.cos(a0) * reach, b.y + Math.sin(a0) * reach]
      const [bx, by] = [x - Math.cos(a1) * reach, y - Math.sin(a1) * reach]
      // Not with its bill against the bank at the end of it.
      if (swims && k < 4 && !yard.on(x + Math.cos(a1) * long * 1.4, y + Math.sin(a1) * long * 1.4)) {
        continue
      }
      const w = this.lay(
        (t) => {
          const [u, v, q, e] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
          return [b.x * u + ax * v + bx * q + x * e, b.y * u + ay * v + by * q + y * e, 0]
        },
        clamp(Math.ceil(d / 0.12), 8, STEPS),
      )
      if (!this.passes(w, body, tight)) {
        continue
      }
      this.set(b, w, o)
      // Whatever it was on its way to do, that is another way.
      b.later = null
      b.turn = pivot && Math.abs(wrap(a0 - b.a)) > 0.12 ? a0 : null
      return true
    }
    return false
  }
  /** How high it is there. A toe over the rim is not at the bottom of the wall. */
  high(b: Being, x: number, y: number) {
    const yard = must(this.nest.yard, 'yard')
    const z = yard.z(x, y)
    return !Number.isNaN(z) && (Math.abs(z - b.z) < 0.6 || yard.on(x, y)) ? z : b.z
  }
  lay(at: (t: number) => [number, number, number], n: number, air = false): Way {
    const p = new Float32Array(n * 4)
    let s = 0
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at(i / (n - 1))
      if (i !== 0) {
        s += Math.hypot(x - p[i * 4 - 4]!, y - p[i * 4 - 3]!, air ? z - p[i * 4 - 2]! : 0)
      }
      p[i * 4] = x
      p[i * 4 + 1] = y
      p[i * 4 + 2] = z
      p[i * 4 + 3] = s
    }
    return { p, n, long: s, air, leap: 0, slow: 1, run: false }
  }
  /** Room for the body everywhere, and no bend sharper than it can make. */
  passes(w: Way, body: number, tight: number) {
    const { p, n } = w
    const yard = must(this.nest.yard, 'yard')
    let was = NaN
    for (let i = 0; i < n; i++) {
      if (i > 1 && yard.clear(p[i * 4]!, p[i * 4 + 1]!) < body) {
        return false
      }
      if (i === 0) {
        continue
      }
      const ds = p[i * 4 + 3]! - p[i * 4 - 1]!
      const a = Math.atan2(p[i * 4 + 1]! - p[i * 4 - 3]!, p[i * 4]! - p[i * 4 - 4]!)
      if (!Number.isNaN(was) && Math.abs(wrap(a - was)) > ds / tight + 0.06) {
        return false
      }
      was = a
    }
    return true
  }
  set(b: Being, w: Way, o: { slow?: number; run?: boolean; leap?: number } = {}) {
    w.slow = o.slow ?? 1
    w.run = !!o.run
    w.leap = o.leap ?? 0
    b.way = w
    b.wait = 0
    b.s = 0
    b.i = 0
    b.turn = null
    b.stuck = 0
    b.free = 1
  }
  /** Through the air, from wherever it is and whichever way it goes, over everything on the way. */
  fly(b: Being, x: number, y: number, z: number, around: Around, end?: [number, number], low = 0.4) {
    const d = or(Math.hypot(x - b.x, y - b.y), 0.1)
    const [c, s] = [Math.cos(b.a), Math.sin(b.a)]
    const q = b.air ? Math.min(d, 6) * 1.05 : d * 0.35
    const e = Math.hypot(d, z - b.z)
    const [ex, ey] = end ?? [(x - b.x) / d, (y - b.y) / d]
    const [x0, y0, z0] = [b.x, b.y, b.z]
    const n = clamp(Math.ceil(e / 0.4), 10, STEPS)
    const spline = (t: number): [number, number] => {
      const [h0, h1, h2, h3] = [
        2 * t ** 3 - 3 * t * t + 1,
        t ** 3 - 2 * t * t + t,
        -2 * t ** 3 + 3 * t * t,
        t ** 3 - t * t,
      ]
      return [x0 * h0 + c * q * h1 + x * h2 + ex * q * h3, y0 * h0 + s * q * h1 + y * h2 + ey * q * h3]
    }
    // Over the roofs: as high as it takes in the middle, less toward both ends.
    let arch = b.air ? 0 : Math.min(1.4, d * 0.12)
    if (low > 0) {
      for (let i = 1; i < n - 1; i++) {
        const t = i / (n - 1)
        if (t < 0.16 || t > 0.84) {
          continue
        }
        const [u, v] = spline(t)
        const over = around.top(u, v) + low - (z0 + (z - z0) * t)
        arch = Math.max(arch, over / (4 * t * (1 - t)))
      }
    }
    arch = Math.min(arch, 14)
    this.set(
      b,
      this.lay(
        (t) => {
          const [u, v] = spline(t)
          const k = b.air ? t : t * t * (3 - 2 * t)
          return [u, v, z0 + (z - z0) * k + arch * 4 * t * (1 - t)]
        },
        n,
        true,
      ),
      { run: true },
    )
    if (b.perch) {
      b.perch.taken = false
      b.perch = null
    }
    b.later = null
    b.on = null
  }

  // ---------------------------------------------------------------- what next

  wakes(night: number) {
    const w = this.kind.awake ?? 'day'
    return w === 'always' || (w === 'day' ? night < 0.62 : night > 0.35)
  }
  now: Around | null = null
  /** How much the weather keeps it from its business, 0 to 1. Water does not mind rain, nor the mountains snow. */
  foul() {
    const { rain, storm, snow } = this.now?.felt ?? { rain: 0, storm: 0, snow: 0 }
    const { home, biome, hardy } = this.kind
    return hardy || home === 'water' || home === 'shore'
      ? storm
      : Math.max(storm, rain * 0.7, biome === 'tundra' || biome === 'alps' ? 0 : snow * 0.6)
  }
  /** And how much it would rather not take a step: heat counts too. */
  lazy() {
    return Math.max(this.foul(), this.kind.home === 'water' ? 0 : (this.now?.felt.heat ?? 0) * 0.6)
  }
  /** Something to do where it is. */
  idle(b: Being): Act {
    const { kind, rng, now } = this
    if (now && !this.wakes(now.night)) {
      return b.act === 'lie' || b.act === 'sleep' || b.perch ? 'sleep' : rng.chance(0.3) ? 'stand' : 'lie'
    }
    const heat = now?.felt.heat ?? 0
    const likes = entriesOf(kind.likes)
    const bad = this.foul()
    let sum = 0
    const w = likes.map(([a, v]) => {
      if (b.act === a && a !== 'eat') {
        v *= 0.25
      }
      if (a === 'lie' || a === 'sleep') {
        v *= 1 + heat * 2 + bad * 1.5
      }
      if (a === 'eat' || a === 'play' || a === 'hunt') {
        v *= 1 - bad * 0.8 - heat * 0.4
      }
      if (b.of && a === 'play') {
        v *= 3
      }
      return (sum += Math.max(0, v))
    })
    if (b.of && (kind.likes.play ?? 0) === 0 && rng.chance(0.14) && this.nest.yard) {
      return 'play'
    }
    const r = rng.next() * sum
    return likes[w.findIndex((v) => v >= r)]?.[0] ?? 'stand'
  }
  /** The first one may be built differently. */
  shape(b: Being) {
    return (b === this.all[0] || this.all.length === 0) && this.f.first ? this.f.first : this.f
  }
  start(b: Being, act: Act) {
    const { rng, kind } = this
    const f = this.shape(b)
    const g = b.goal
    b.act = act
    b.look = null
    b.t = rng.range(...LONG[act])
    b.ease =
      act === 'lie' || act === 'sit' || act === 'sleep' || b.pose.drop > 0.02 ? 0.42 : act === 'look' ? 0.16 : 0.24
    Object.assign(g, ZERO)
    if (f.wings) {
      g.fold = 1
    }
    const n = rng.range(-1, 1)
    if (act === 'stand') {
      g.neck = n * 0.07
      g.yaw = rng.range(-0.25, 0.25)
      g.tail = n * 0.2
    } else if (act === 'look') {
      g.neck = -0.07
      g.yaw = rng.range(0.35, 1) * Math.sign(n)
      g.nod = rng.range(-0.05, 0.12)
    } else if (act === 'eat' || act === 'drink') {
      g.neck = f.eat.neck
      g.nod = f.eat.nod
      g.up = f.eat.up
      g.yaw = n * 0.25
    } else if (act === 'sit') {
      g.up = f.sit.up
      g.drop = f.sit.drop
      g.neck = f.sit.up * 0.6
      g.nod = f.sit.up * 0.4
      g.yaw = n * 0.5
      g.tail = n * 0.6
    } else if (act === 'lie' || act === 'wallow') {
      g.drop = f.lie
      g.yaw = n * 0.5
      g.tail = n * 0.5
    } else if (act === 'sleep') {
      // Birds put their head on their back, the others on the ground.
      g.drop = b.perch || f.wings ? f.lie * 0.6 : f.lie
      if (f.wings) {
        g.yaw = 2.2 * Math.sign(n)
        g.neck = -0.1
        g.nod = 0.25
      } else {
        g.neck = f.eat.neck * 0.8
        g.yaw = 0.95 * Math.sign(n)
        g.nod = f.eat.nod * 0.6
        g.tail = Math.sign(n) * 1.1
      }
    } else if (act === 'tall') {
      g.up = 1.2
      g.drop = f.bones.hip * 0.35
      g.arms = 1
      g.neck = 0.85
      g.nod = 0.3
      g.yaw = n * 0.7
    } else if (act === 'wash') {
      g.neck = f.wings ? 0.3 : f.eat.neck * 0.45
      g.yaw = 1.1 * Math.sign(n)
      g.nod = 0.35
      if (!f.wings && f.sit.up > 0) {
        g.up = f.sit.up
        g.drop = f.sit.drop
      }
    } else if (act === 'call') {
      g.neck = -0.28
      g.nod = -0.3
    } else if (act === 'rummage') {
      g.up = 1.05
      g.drop = f.bones.hip * 0.25
      g.arms = 0.7
      g.neck = 1.5
      g.nod = 0.25
      g.tail = n * 0.5
    }
    if (act === 'tall' && f.bones.fore - f.bones.hind < 0.01) {
      g.up = 0
      g.arms = 0
      g.drop = 0
      g.neck = -0.1
      g.nod = 0
      b.act = 'look'
    }
    if (kind.how === 'slither' || f.bones.hip === 0) {
      g.up = 0
      g.drop = 0
    }
    if (act === 'play' || act === 'hunt') {
      this.lively(b, act)
    }
  }
  /** Chasing somebody, or something small in the grass. */
  lively(b: Being, act: Act) {
    const {
      rng,
      nest: { yard },
      kind,
    } = this
    if (!yard) {
      this.start(b, 'look')
      return
    }
    if (act === 'play') {
      const o = this.all.find(
        (q) =>
          q !== b && !q.way && !q.air && q.act !== 'sleep' && q.act !== 'lie' && Math.hypot(q.x - b.x, q.y - b.y) < 4,
      )
      const at =
        this.all.filter((q) => q.way).length < this.all.length * 0.4
          ? this.ahead(b, Math.min(kind.room * 0.7, 4.5), 1)
          : null
      if (at && this.plan(b, ...at, { run: true, slow: 0.62 })) {
        b.later = rng.chance(0.55) ? 'play' : 'look'
        if (o && (o.of || rng.chance(0.4))) {
          const to = this.slot({ x: at[0], y: at[1] }, 0.8)
          if (to && this.plan(o, ...to, { run: true, slow: 0.6 })) {
            o.wait = rng.range(0.3, 0.8)
            o.later = 'look'
          }
        }
        return
      }
      this.start(b, 'look')
      return
    }
    // Slowly, slowly, and then all at once.
    const at = this.ahead(b, 2.6, 0.7)
    if (at && this.plan(b, ...at, { slow: 0.55 })) {
      b.later = 'hunt'
      b.goal.drop = this.f.bones.hip * 0.2
      b.goal.neck = 0.35
      b.goal.nod = -0.2
    } else {
      this.start(b, 'look')
    }
  }
  /** The jump at the end of it. */
  pounce(b: Being) {
    const [c, s, d] = [Math.cos(b.a), Math.sin(b.a), this.f.long * 1.5]
    const yard = must(this.nest.yard, 'yard')
    if (
      this.f.bones.fore - this.f.bones.hind > 0.01 &&
      yard.on(b.x + c * d, b.y + s * d) &&
      yard.on(b.x + c * d * 0.5, b.y + s * d * 0.5)
    ) {
      this.set(
        b,
        this.lay((t) => [b.x + c * d * t, b.y + s * d * t, 0], 8),
        { run: true, slow: 0.8, leap: this.f.long * 0.5 },
      )
      b.later = 'eat'
    } else {
      this.start(b, 'eat')
    }
  }

  /** They go somewhere else together. */
  go(around: Around) {
    const {
      rng,
      kind,
      nest: { yard, perches },
    } = this
    const up = this.all.filter((b) => !b.of && b.act !== 'hide' && !b.job && !b.on)
    if (kind.home === 'tree' && (perches?.length ?? 0) !== 0) {
      // From tree to tree, one at a time.
      const b = rng.pick(this.all)
      if (b.way) {
        return
      }
      const jumps = !this.wings
      const p = this.free(b, jumps ? 3.4 : 14)
      if (!p) {
        return
      }
      if (jumps && Math.abs(p.z - b.z) > 1.6) {
        return
      }
      p.taken = true
      this.fly(b, p.x, p.y, p.z, around, undefined, jumps ? 0 : 0.35)
      b.perch = p
      b.later = 'look'
      return
    }
    if (!yard) {
      return
    }
    const lead = up[0]
    if (!lead || lead.way || lead.air) {
      return
    }
    // A few steps on most times, as far as it takes about ten seconds, and now and then a real walk.
    const far = clamp(kind.walk * rng.range(8, 16) * (rng.chance(0.15) ? 2.5 : 1), this.f.long * 3, kind.room * 1.5)
    let to: [number, number] | null = null
    const flies = this.wings && far > 1 && rng.chance(kind.biome === 'jungle' || kind.home === 'street' ? 0.6 : 0.3)
    if (flies || kind.id === 'butterfly') {
      to = yard.spot(rng, lead, kind.room * 1.5, 2)
      if (to) {
        this.scatter(to, around, true)
      }
      return
    }
    for (let k = 0; k < 6 && !wayOf(lead); k++) {
      to = this.ahead(lead, far, far * 0.45)
      if (to) {
        this.plan(lead, ...to)
      }
    }
    // Nose to the bank: round it goes, slowly.
    const w = wayOf(lead)
    if (this.swims && !w) {
      lead.turn ??= wrap(Math.atan2(this.nest.y - lead.y, this.nest.x - lead.x))
      return
    }
    if (!to || !w) {
      return
    }
    lead.later = null
    lead.wait = 0
    const gap = this.f.long * 1.25
    const off = (b: Being) => Math.hypot(b.x - lead.x, b.y - lead.y)
    // The nearest notices first. Some have better things to do, mostly those who lie; whoever is too far behind does come.
    const rest = up.filter((b) => b !== lead && !b.way).sort((a, b) => off(a) - off(b))
    const lost = Math.max(2.4, this.f.long * 5)
    const stays = new Set(
      rest
        .filter((b) => off(b) < lost)
        .map((b) => ({ b, v: rng.next() + (b.act === 'lie' || b.act === 'sleep' ? -0.6 : 0) }))
        .sort((a, b) => a.v - b.v)
        .slice(
          0,
          up.length > 2
            ? this.nest.led
              ? 0
              : rng.int(1, Math.max(1, Math.round(up.length * 0.45)))
            : rng.chance(0.4)
              ? 1
              : 0,
        )
        .map((q) => q.b),
    )
    let wait = rng.range(1, 2.6)
    let row = 0
    for (const b of rest) {
      if (stays.has(b)) {
        continue
      }
      if (!(kind.line && this.behind(b, w, gap * (row + 1)))) {
        const at = this.slot({ x: to[0], y: to[1] }, 1 + this.all.length * 0.35 * Math.max(0.6, this.f.long * 2))
        if (!at || !this.plan(b, ...at)) {
          continue
        }
      }
      row++
      b.wait = wait
      b.later = null
      wait += rng.range(0.9, 2.6)
    }
    for (const b of this.all) {
      if (b.of && !b.way && !b.job && b.act !== 'hide' && b.of.way) {
        const o = b.of
        if (!(kind.line && this.behind(b, must(o.way, 'way'), gap * (row + 1)))) {
          const at = this.slot(
            {
              x: must(o.way, 'way').p[must(o.way, 'way').n * 4 - 4]!,
              y: must(o.way, 'way').p[must(o.way, 'way').n * 4 - 3]!,
            },
            0.9,
          )
          if (!at || !this.plan(b, ...at)) {
            continue
          }
        }
        row++
        b.wait = o.wait + rng.range(0.8, 2.4)
        b.later = null
      }
    }
  }
  /** In somebody's steps, and stopping short of it by `back`. */
  behind(b: Being, w: Way, back: number) {
    const end = w.long - back
    const gap = this.f.long * 1.25
    if (end < gap) {
      return false
    }
    const from = Math.min(w.long * 0.45, 0.6 + gap * 0.6)
    const probe = { i: 0 }
    along(w, from, probe)
    if (!this.plan(b, at_.x, at_.y, { end: Math.atan2(at_.hy, at_.hx) })) {
      return false
    }
    const [first, turn] = [must(b.way, 'way'), b.turn]
    const total = first.long + (end - from)
    const own = { i: 0 }
    const long = this.f.long * (b.size / this.f.size)
    const whole = this.lay((t) => {
      const s = t * total
      if (s < first.long) {
        along(first, s, own)
        return [at_.x, at_.y, 0]
      }
      along(w, from + s - first.long, probe.i > w.n - 2 ? ((probe.i = 0), probe) : probe)
      return [at_.x, at_.y, 0]
    }, STEPS * 2)
    if (!this.passes(whole, Math.min(0.24, long * 0.3), (this.swims ? 0.9 : 0.45) * long + 0.03)) {
      b.way = null
      b.turn = null
      return false
    }
    this.set(b, whole)
    b.turn = turn
    return true
  }
  /** Off through the air, and down again somewhere else. */
  scatter(to: [number, number], around: Around, calm: boolean, high = 0) {
    const { rng } = this
    let wait = 0
    this.all.forEach((b, i) => {
      if (b.way?.air || (calm && i !== 0 && this.all.length > 2 && rng.chance(0.3))) {
        return
      }
      const at = this.slot({ x: to[0], y: to[1] }, 1.2 + this.all.length * 0.2)
      if (!at) {
        return
      }
      this.fly(b, at[0], at[1], must(this.nest.yard, 'yard').z(...at), around, undefined, 0.35 + high + (i % 3) * 0.14)
      // At their leisure one after the other; in a fright nearly all at once.
      b.wait = calm ? wait : rng.range(0, 0.5)
      if (!calm) {
        around.feathers?.(b.x, b.y, b.z)
      }
      wait += rng.range(0.4, 1.5)
      b.later = 'look'
    })
  }
  flee(from: { x: number; y: number; z: number }, around: Around) {
    const { yard } = this.nest
    const { rng } = this
    this.calm = rng.range(16, 30)
    this.trip = Math.max(this.trip, rng.range(12, 30))
    if (!yard || this.habit?.flee?.(this, from, around)) {
      return
    }
    let [best, far]: [[number, number] | null, number] = [null, -1]
    for (let k = 0; k < 14; k++) {
      const q = yard.spot(rng)
      if (!q) {
        break
      }
      const d = Math.hypot(q[0] - from.x, q[1] - from.y) - Math.max(0, Math.hypot(q[0] - this.x, q[1] - this.y) - 7) * 2
      if (d > far) {
        far = d
        best = q
      }
    }
    if (!best) {
      return
    }
    if (this.wings) {
      this.scatter(best, around, false, 0.6)
      return
    }
    const off = (b: Being) => Math.hypot(b.x - from.x, b.y - from.y)
    const near = Math.min(...this.all.map(off))
    for (const b of this.all) {
      if (b.held !== 0 || b.act === 'hide' || b.job) {
        continue
      }
      // Whoever is close runs, the next ones see it run, and those at the far end may only look up.
      const late = off(b) - near
      if (late > 1.2 && rng.chance(0.45)) {
        if (!b.way) {
          this.start(b, 'look')
          b.look = from
        }
        continue
      }
      if (this.home(b, true)) {
        b.wait = late * 0.35 + rng.range(0, 0.3)
        continue
      }
      const at = this.slot({ x: best[0], y: best[1] }, 1.4 + this.all.length * 0.3)
      if (at && this.plan(b, ...at, { run: true, slow: rng.range(0.8, 1) })) {
        b.wait = late * 0.35 + rng.range(0, 0.3)
        b.later = 'look'
      }
    }
  }
  /** Down the nearest hole, if they have one. */
  home(b: Being, run: boolean) {
    if (this.habit?.home) {
      return this.habit.home(this, b, run)
    }
    let [best, far]: [Being | null, number] = [null, Infinity]
    for (const q of this.nest.den?.all ?? []) {
      const d = Math.hypot(q.x - b.x, q.y - b.y)
      if (d < far) {
        far = d
        best = q
      }
    }
    if (!best) {
      return false
    }
    if (far < 0.03) {
      this.start(b, 'hide')
      return true
    }
    if (!this.plan(b, best.x, best.y, { run })) {
      return false
    }
    b.wait = this.rng.range(0, run ? 0.4 : 3)
    b.later = 'hide'
    return true
  }
  /** Round and round up there, or down for a rest. */
  soar(b: Being, around: Around) {
    const {
      kind,
      rng,
      nest: { air, perches, yard },
    } = this
    if (!air) {
      return
    }
    const rests = (perches?.length ?? 0) !== 0 || yard !== undefined
    // Nobody stays up there in weather like this who has somewhere to sit.
    const tired = this.air <= 0 || !this.wakes(around.night) || this.foul() > 0.55
    if (tired && rests && kind.id !== 'jelly') {
      const p = (perches?.length ?? 0) !== 0 ? this.free(b) : null
      if (p) {
        p.taken = true
        this.fly(b, p.x, p.y, p.z, around, undefined, 0.3)
        b.perch = p
        b.later = kind.den === 'crown' ? 'hide' : 'look'
        return
      }
      const at = yard ? this.slot({ x: this.nest.x, y: this.nest.y }, 3) : null
      if (at) {
        this.fly(b, at[0], at[1], must(yard, 'yard').z(...at), around, undefined, 0.3)
        b.later = 'look'
        return
      }
    }
    const first = this.all[0]!
    const flock = kind.many[1] > 3 && b !== first
    let x: number
    let y: number
    let z: number
    let end: [number, number] | undefined
    if (flock && first.way?.air) {
      // Wherever the first one is going, a little to the side.
      const { p, n } = first.way
      ;[x, y, z] = [p[n * 4 - 4]!, p[n * 4 - 3]!, p[n * 4 - 2]!]
      const [dx, dy] = [p[n * 4 - 4]! - p[n * 4 - 8]!, p[n * 4 - 3]! - p[n * 4 - 7]!]
      const q = or(Math.hypot(dx, dy), 1)
      end = [dx / q, dy / q]
      const i = this.all.indexOf(b)
      const [back, side] = [0.35 + Math.ceil(i / 2) * 0.42, (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * 0.4]
      x += -end[0] * back - end[1] * side + rng.range(-0.2, 0.2)
      y += -end[1] * back + end[0] * side + rng.range(-0.2, 0.2)
      z += rng.range(-0.25, 0.25)
    } else {
      const turn = kind.many[1] > 3 ? rng.range(0.7, 2) : 1
      const way = (this.nest.x * 7) % 2 > 1 || kind.many[1] > 3 ? 1 : -1
      const a = Math.atan2(b.y - this.nest.y, b.x - this.nest.x) + way * turn
      const r = air.r * (kind.many[1] > 3 ? rng.range(0.45, 1) : 0.72 + 0.28 * Math.sin(b.seed + around.time * 0.03))
      ;[x, y] = [this.nest.x + Math.cos(a) * r, this.nest.y + Math.sin(a) * r]
      end = [-Math.sin(a) * way, Math.cos(a) * way]
      z = clamp(b.z + rng.range(-1, 1) * (air.high - air.low) * 0.4, air.low, air.high)
    }
    this.fly(b, x, y, z, around, end, this.nest.cave ? 0 : 0.8)
  }

  // ---------------------------------------------------------------- time

  live(dt: number, around: Around) {
    const { rng, kind, all, f } = this
    if (!this.now && !this.wakes(around.night)) {
      for (const b of all) {
        if (this.nest.den || (kind.den === 'crown' && b.perch)) {
          const q = this.nest.den && rng.pick(this.nest.den.all)
          if (q) {
            b.x = q.x
            b.y = q.y
            b.z = q.z
          }
          b.way = null
          this.start(b, 'hide')
          b.under = 1
        } else if (!b.air) {
          b.way = null
          this.start(b, b.perch ? 'sleep' : 'lie')
          Object.assign(b.mid, b.goal)
          Object.assign(b.pose, b.goal)
        }
      }
    }
    if (!this.now) {
      this.habit?.begin?.(this)
    }
    this.now = around
    this.calm -= dt
    this.trip -= dt
    this.watch -= dt
    const awake = this.wakes(around.night)
    if (kind.home === 'sky') {
      this.air -= dt
      if (this.air < -45 && awake) {
        this.air = rng.range(30, 80)
      }
    }
    if (this.watch < 0) {
      this.watch = rng.range(0.35, 0.6)
      this.notice(around)
    }
    if (this.trip < 0) {
      const [a, b] = kind.trips ?? [30, 75]
      this.trip = rng.range(a, b)
      if (awake && !rng.chance(this.lazy()) && !this.habit?.go?.(this, around) && !(this.swims && this.iced > 0.3)) {
        this.go(around)
      }
    }
    if (this.nest.after && !this.habit) {
      this.chase(this.nest.after)
    }
    this.habit?.live?.(this, dt, around)
    let [x, y, z, n] = [0, 0, 0, 0]
    for (const b of all) {
      this.step(b, dt, around)
      x += b.x
      y += b.y
      z += b.z
      n++
    }
    if (n !== 0) {
      this.x = x / n
      this.y = y / n
      this.z = z / n
      this.r = f.long
      for (const b of all) {
        this.r = Math.max(this.r, Math.hypot(b.x - this.x, b.y - this.y) + f.long)
      }
    }
  }
  /** Whoever goes along with them for a while is one of them. */
  trust() {
    this.calm = Math.max(this.calm, 3)
  }
  /** Who comes near: they look up first, and only then run. */
  notice(around: Around) {
    const { kind, rng } = this
    const shy = kind.shy ?? 0
    const { eye } = around
    let [near, d] = [eye, Math.hypot(eye.x - this.x, eye.y - this.y, eye.z - this.z) - this.r * 0.5]
    if (shy !== 0 && d > 0.5) {
      for (const q of around.people) {
        if (q.gone || Math.abs(q.x - this.x) > 6 || Math.abs(q.y - this.y) > 6 || Math.abs(q.z - this.z) > 2) {
          continue
        }
        // People are nothing new. They have to come closer than a camera.
        for (const b of this.all) {
          const e = Math.hypot(q.x - b.x, q.y - b.y) * 2.4
          if (e < d) {
            d = e
            near = q
          }
        }
      }
    }
    // Out of the way of a boat, whoever is in it, and no farther than that.
    if (this.swims) {
      for (const q of around.boats) {
        if (Math.abs(q.z - this.z) < 1) {
          for (const b of this.all) {
            if (b.way?.run || Math.hypot(b.x - q.x, b.y - q.y) > q.half + this.f.long * 0.6 + 0.3) {
              continue
            }
            for (let k = 0; k < 5; k++) {
              const at = this.ahead(b, q.half + 1.8, 0.7)
              if (
                at &&
                Math.hypot(at[0] - q.x, at[1] - q.y) > q.half + 0.6 &&
                this.plan(b, ...at, { run: true, slow: 0.5 })
              ) {
                b.wait = 0
                b.later = 'look'
                break
              }
            }
          }
        }
      }
    }
    if (shy !== 0 && d < shy * 0.55 && this.calm < 0 && this.wakes(around.night)) {
      this.flee(near, around)
      return
    }
    if (d < Math.max(2.2, shy * 1.5)) {
      for (const b of this.all) {
        if (!b.way && !b.look && (b.act === 'stand' || b.act === 'look' || b.act === 'eat') && rng.chance(0.12)) {
          this.start(b, 'look')
          b.look = near
        }
      }
    }
  }
  /** The coyote and its tumbleweed. */
  chase(o: Herd) {
    const [b, q] = [this.all[0], o.all[0]]
    if (!b || !q?.way || b.way?.run) {
      return
    }
    const end = { x: q.way.p[q.way.n * 4 - 4]!, y: q.way.p[q.way.n * 4 - 3]! }
    const at = must(this.nest.yard, 'yard').spot(this.rng, end, 1.3, 0.5)
    if (at && this.plan(b, ...at, { run: true, slow: 0.72 })) {
      b.wait = 0.5
      b.later = 'sit'
    }
  }
  step(b: Being, dt: number, around: Around) {
    const { kind, rng, f } = this
    if (kind.how === 'still') {
      return
    }
    if (b.held !== 0) {
      b.way = null
      b.v = 0
      this.ease(b, dt)
      return
    }
    if (this.habit?.step?.(this, b, dt, around)) {
      return
    }
    if (this.swims && this.iced > 0.3 && this.freeze(b, dt)) {
      return
    }
    // Up and down its hole: a quick look first, and gone in no time.
    const down = b.act === 'hide' && !b.way ? 1 : 0
    if (b.under !== down) {
      b.under = clamp(b.under + (down !== 0 ? 2.6 : -1.1) * dt, 0, 1)
      if (down === 0) {
        this.ease(b, dt)
        return
      }
    }
    if (b.wait > 0 && b.way) {
      b.wait -= dt
      this.ease(b, dt)
      return
    }
    const long = f.long * (b.size / f.size)
    // Slowly round, for whoever swam up against the bank.
    if (this.swims && !b.way && b.turn !== null) {
      const left = wrap(b.turn - b.a)
      b.w += (clamp(left, -0.4, 0.4) - b.w) * Math.min(1, dt * 1.5)
      b.a += b.w * dt
      if (Math.abs(left) < 0.3) {
        b.turn = null
      }
    }
    if (b.way && b.turn !== null) {
      // On the spot, with small steps, no faster than a body like this can.
      const left = wrap(b.turn - b.a)
      const most = clamp(0.42 / long, 0.55, 2.4) * (kind.glides ? 0.12 : 1)
      const w = Math.sign(left) * Math.min(most, Math.abs(left) * 2.2 + 0.12)
      b.w += (w - b.w) * Math.min(1, dt * 7)
      b.a += b.w * dt
      b.phase += dt * clamp(0.5 / long, 0.7, 2.6)
      if (Math.abs(left) < 0.05) {
        b.turn = null
      }
      b.v *= Math.max(0, 1 - dt * 6)
      this.stand(b)
      this.ease(b, dt)
      return
    }
    const w = b.way
    // Whoever lies has to get up first.
    if (w && !w.air && b.v < 0.01 && b.later !== 'hunt' && f.bones.hip !== 0 && b.pose.drop > f.bones.hip * 0.16) {
      this.stand(b, true)
      this.ease(b, dt)
      return
    }
    if (w) {
      if (w.air) {
        b.air = true
      }
      const runs = w.run
      const most = (runs ? kind.run : kind.walk) * w.slow * (b.of ? 0.92 : 1) * (0.75 + 0.25 * (b.size / f.size))
      const left = w.long - b.s
      if (!w.air) {
        // Room in front? Whoever is behind waits.
        if (((b.seed * 7 + around.time * 4) | 0) !== ((b.seed * 7 + (around.time - dt) * 4) | 0)) {
          const [c, s] = [Math.cos(b.a), Math.sin(b.a)]
          b.free = 1
          for (const o of this.all) {
            if (o === b || o.under > 0.5) {
              continue
            }
            const [dx, dy] = [o.x - b.x, o.y - b.y]
            const [on, off] = [dx * c + dy * s, Math.abs(dy * c - dx * s)]
            const gap = (f.long * (o.size + b.size)) / f.size / 2
            if (
              on > 0 &&
              on < gap * 1.15 &&
              off < gap * 0.42 &&
              !(o.way && o.v > b.v + 0.02 && Math.cos(o.a - b.a) > 0.5)
            ) {
              b.free = 0
            }
          }
        }
        b.stuck = b.free !== 0 ? 0 : b.stuck + dt
        if (b.stuck > 2.2) {
          b.way = null
          this.start(b, 'look')
          this.ease(b, dt)
          return
        }
      }
      const soft = this.swims && !w.air ? Math.max(0.04, most * 0.5) : Math.max(0.12, most * (runs ? 1.6 : 1.3))
      const end =
        b.air && !b.later
          ? most
          : Math.sqrt((w.air ? 0.2 : 0.0016) + 2 * soft * Math.max(0, left)) * (w.leap !== 0 ? 9 : 1)
      const want = Math.min(most * (w.air || b.free !== 0 ? 1 : 0), end)
      b.v += clamp(want - b.v, -soft * 2.2 * dt, (w.air ? soft * 1.4 : soft) * dt)
      if (w.leap !== 0) {
        b.v = Math.max(b.v, most * 0.8)
      }
      if (w.air) {
        b.v = Math.max(b.v, kind.run * 0.3)
      }
      b.s += b.v * dt
      along(w, b.s, b)
      const a = Math.atan2(at_.hy, at_.hx) + (w.back ? Math.PI : 0)
      const turn = wrap(a - b.a)
      // The nose follows the way, softly.
      const da = clamp(turn * Math.min(1, dt * 9), -6 * dt, 6 * dt)
      b.a += da
      if (dt > 0) {
        b.w += (da / dt - b.w) * Math.min(1, dt * 8)
      }
      b.x = at_.x
      b.y = at_.y
      if (w.air) {
        this.wing(b, dt, w, around)
      } else {
        // Up a curb or a bank it takes a moment.
        const rise = (0.4 + b.v * 2) * dt
        b.z += clamp(this.high(b, b.x, b.y) - b.z, -rise, rise)
        if (this.swims) {
          this.swim(b, dt, w, around)
        }
      }
      // How far one step goes follows from how fast it is.
      const pace = b.v / (kind.walk !== 0 ? kind.walk : 1)
      const size = b.size / f.size
      const stride = kind.stride * size * (pace < 1 ? 0.45 + 0.55 * pace : Math.min(2.4, 1 + (pace - 1) * 0.42))
      if (!w.air) {
        b.phase += ((w.back ? -1 : 1) * b.v * dt) / Math.max(0.01, stride)
      }
      if (b.s >= w.long - 0.004 || (!w.air && w.leap === 0 && left < 0.02 && b.v < 0.05)) {
        this.arrive(b, around)
      } else if (!w.air) {
        this.stand(b)
      }
    } else {
      b.v *= Math.max(0, 1 - dt * 5)
      b.w *= Math.max(0, 1 - dt * 5)
      b.t -= dt
      if (this.swims) {
        this.swim(b, dt, null, around)
      }
      if (b.air) {
        this.soar(b, around)
      } else if (b.t < 0) {
        this.next(b, around)
      } else if (b.act === 'look' && !b.look && rng.next() < dt * 0.45) {
        b.goal.yaw = rng.range(-1, 1)
      } else if (b.act === 'eat' && rng.next() < dt * 0.3) {
        b.goal.yaw = rng.range(-0.35, 0.35)
      }
    }
    this.ease(b, dt)
  }
  arrive(b: Being, around: Around) {
    const w = must(b.way, 'way')
    const later = b.later
    b.way = null
    b.later = null
    if (w.air) {
      if (!later) {
        this.soar(b, around)
        return
      }
      b.air = false
      b.v = 0
      if (b.perch) {
        b.x = b.perch.x
        b.y = b.perch.y
        b.z = b.perch.z
      }
      b.aloft = 0
    }
    if (later === 'hunt') {
      this.pounce(b)
      return
    }
    this.start(b, later ?? this.idle(b))
  }
  next(b: Being, around: Around) {
    const {
      rng,
      kind,
      f,
      nest: { yard },
    } = this
    if (this.habit?.next?.(this, b, around)) {
      return
    }
    if (kind.home === 'sky' && this.air > 0 && this.wakes(around.night) && this.foul() < 0.5 && !b.air) {
      b.wait = 0
      this.soar(b, around)
      return
    }
    if (b.act === 'hide') {
      if (this.wakes(around.night)) {
        this.start(b, rng.chance(0.7) ? 'tall' : 'look')
      } else {
        b.t = rng.range(8, 30)
      }
      return
    }
    if (this.nest.den && !this.wakes(around.night) && this.home(b, false)) {
      return
    }
    // A dolphin never just hangs there.
    if (kind.how === 'dive' && yard) {
      for (let k = 0; k < 6; k++) {
        const at = this.ahead(b, kind.room, 2.5)
        if (
          at &&
          !this.all.some((o) => {
            const [x, y] = this.bound(o)
            return o !== b && Math.hypot(x - at[0], y - at[1]) < f.long * 1.6
          }) &&
          this.plan(b, ...at)
        ) {
          return
        }
      }
    }
    // Whoever grazes takes a few steps now and then, nose down.
    if (
      yard &&
      !b.perch &&
      b.act === 'eat' &&
      rng.chance(0.6 * (1 - this.lazy())) &&
      this.all.filter((o) => o.way).length <= this.all.length * 0.34
    ) {
      const d = f.long * rng.range(0.7, 1.9)
      const a = b.a + rng.range(-0.7, 0.7)
      const [x, y] = [b.x + Math.cos(a) * d, b.y + Math.sin(a) * d]
      if (
        yard.on(x, y) &&
        !this.all.some((o) => {
          const [u, v] = this.bound(o)
          return o !== b && Math.min(Math.hypot(o.x - x, o.y - y), Math.hypot(u - x, v - y)) < f.long * 1.2
        }) &&
        this.plan(b, x, y, { slow: 0.5 })
      ) {
        b.later = 'eat'
        b.goal.neck = f.eat.neck * 0.8
        b.goal.nod = f.eat.nod * 0.7
        b.goal.up = 0
        return
      }
    }
    // A child that has strayed goes back.
    if (yard && b.of && Math.hypot(b.x - b.of.x, b.y - b.of.y) > 1.6 && !b.of.way) {
      const at = this.slot(b.of, 0.9)
      if (at && this.plan(b, ...at)) {
        return
      }
    }
    this.start(b, this.idle(b))
  }
  /** The way the body is held while it walks or swims. */
  stand(b: Being, rise = false) {
    const g = b.goal
    if (rise) {
      Object.assign(g, ZERO)
      g.fold = this.f.wings ? 1 : 0
      b.ease = 0.22
      return
    }
    if (b.later === 'eat' && (b.way?.leap ?? 0) === 0) {
      return
    }
    if (b.later === 'hunt') {
      return
    }
    const how = this.kind.how
    g.up = 0
    g.drop = 0
    g.arms = 0
    g.neck = b.way?.run ? 0.12 : 0
    g.nod = 0
    g.yaw = clamp(b.w * 0.35, -0.5, 0.5)
    g.tail = clamp(-b.w * 0.3, -0.5, 0.5)
    g.fold = this.f.wings ? 1 : 0
    b.ease = how === 'hop' ? 0.12 : 0.2
  }
  /**
   * The water is turning into ice. Whoever has legs comes up onto it with the first sheet, stands there and waddles about once it bears;
   * everybody else is below it and out of sight until it is gone. True: it does nothing else.
   */
  freeze(b: Being, dt: number) {
    const { rng, f, kind, iced } = this
    const stands = f.wings || kind.habit === 'dive'
    b.turn = null
    if (!stands) {
      b.way = null
      b.v = 0
      b.dive = 4.7
      b.z = this.nest.z - 0.2
      b.under = 1
      return true
    }
    b.under = Math.max(0, b.under - dt)
    if (b.way && !b.way.icy) {
      if (iced < 0.8) {
        b.way = null
      } else {
        b.way.icy = true
        b.way.slow *= 0.45
        b.way.run = false
      }
    }
    if (b.way) {
      return false
    }
    b.v *= Math.max(0, 1 - dt * 3)
    b.w = 0
    b.t -= dt
    if (b.t < 0) {
      const at = iced > 0.8 && rng.chance(0.2) ? must(this.nest.yard, 'yard').spot(rng, b, 1.2, 0.3) : null
      if (at && this.plan(b, ...at, { slow: 0.45 })) {
        must(wayOf(b), 'way').icy = true
        b.later = 'look'
        return true
      }
      this.start(b, rng.pick(['look', 'stand', 'sit', 'wash']))
    }
    this.ease(b, dt)
    return true
  }
  swim(b: Being, dt: number, w: Way | null, around: Around) {
    if (this.kind.how !== 'dive') {
      if (!w) {
        b.phase += dt * 0.35
      }
      return
    }
    // Up and down through the surface; whoever shows off goes high.
    const was = b.z
    const level = this.nest.z
    b.dive += (b.v * dt * TAU) / 1.9
    const high = Math.sin(b.seed + Math.floor(b.dive / TAU) * 2.4) > 0.35 ? 0.4 : 0.085
    const up = Math.sin(b.dive)
    b.z = level - 0.06 + (up > 0 ? high * up : 0.12 * up)
    b.goal.up = Math.atan2(Math.cos(b.dive) * (up > 0 ? high : 0.12) * TAU, 1.9)
    b.ease = 0.05
    if (high > 0.2 && (was - level) * (b.z - level) < 0) {
      around.splash(b.x, b.y, level, 0.6)
    }
    if (!w && dt > 0) {
      b.goal.up = 0
    }
  }
  wing(b: Being, dt: number, w: Way, around: Around) {
    const { kind } = this
    const g = b.goal
    b.z = at_.z
    b.aloft += dt
    const t = b.s / w.long
    const jumps = !this.f.wings
    const lands = !!b.later
    const climb = at_.hz
    g.up = clamp(jumps ? Math.atan(climb) * 0.8 : climb * 0.5 + (lands && t > 0.86 ? 0.55 : 0), -0.7, 0.9)
    g.drop = 0
    g.arms = 0
    g.nod = 0
    g.yaw = 0
    g.tail = 0
    g.neck = 0
    g.roll = jumps ? 0 : clamp(-b.w * 0.42, -0.75, 0.75)
    g.tuck = lands && t > 0.84 ? 0.2 : 0.8
    g.fold = 0
    b.ease = 0.07
    if (kind.id === 'jelly') {
      g.up = 0
      g.roll = 0
      g.wave = 1
      b.phase += dt * 0.5
      return
    }
    if (jumps) {
      return
    }
    // Whoever stands upright lies down on the air, and looks ahead all the same.
    const flat = Math.max(0, (this.f.bones.lean ?? 0) - 0.3) * 0.75 * (lands && t > 0.86 ? 0.4 : 1)
    g.up -= flat
    g.neck = -flat * 0.4
    g.nod = -flat * 0.5
    // Hard work on the way up and at both ends; for the rest big wings are held still.
    const wide = must(this.f.near.boundingBox, 'boundingBox').max.x + 0.2
    const flap =
      kind.id === 'butterfly'
        ? 1.1
        : (lands && (t > 0.8 || t < 0.25)) || climb > 0.14
          ? 0.75
          : kind.many[1] <= 3 && kind.home === 'sky'
            ? Math.max(0, Math.sin(b.seed + around.time * 0.4) - 0.8) * 3
            : 0.3 + 0.32 * Math.max(0, Math.sin(b.seed + around.time * 0.9))
    g.wave = flap
    g.hang = flap < 0.2 ? 0.13 : 0.06
    b.phase += dt * clamp(1.2 / wide, 1.7, 6) * (kind.id === 'butterfly' ? 0.9 : 0.75 + flap * 0.4)
    if (kind.id === 'butterfly') {
      b.z += Math.sin(b.seed + around.time * 5) * 0.05
    }
  }
  ease(b: Being, dt: number) {
    const k = 1 - Math.exp(-dt / b.ease)
    const { goal: g, mid: m, pose: p } = b
    if (b.look && b.act === 'look') {
      const a = wrap(Math.atan2(b.look.y - b.y, b.look.x - b.x) - b.a)
      g.yaw = clamp(a, -1.25, 1.25)
    }
    if (!b.air) {
      g.roll = 0
      g.tuck = 0
      g.wave = 0
      g.hang = 0
    }
    m.up += (g.up - m.up) * k
    p.up += (m.up - p.up) * k
    m.drop += (g.drop - m.drop) * k
    p.drop += (m.drop - p.drop) * k
    m.arms += (g.arms - m.arms) * k
    p.arms += (m.arms - p.arms) * k
    m.neck += (g.neck - m.neck) * k
    p.neck += (m.neck - p.neck) * k
    m.yaw += (g.yaw - m.yaw) * k
    p.yaw += (m.yaw - p.yaw) * k
    m.nod += (g.nod - m.nod) * k
    p.nod += (m.nod - p.nod) * k
    m.wave += (g.wave - m.wave) * k
    p.wave += (m.wave - p.wave) * k
    m.tail += (g.tail - m.tail) * k
    p.tail += (m.tail - p.tail) * k
    m.fold += (g.fold - m.fold) * k
    p.fold += (m.fold - p.fold) * k
    m.hang += (g.hang - m.hang) * k
    p.hang += (m.hang - p.hang) * k
    m.roll += (g.roll - m.roll) * k
    p.roll += (m.roll - p.roll) * k
    m.tuck += (g.tuck - m.tuck) * k
    p.tuck += (m.tuck - p.tuck) * k
  }

  // ---------------------------------------------------------------- how it looks

  draw(cast: Cast, b: Being, near: number, time: number, there = 1) {
    const {
      kind,
      nest: { yard },
    } = this
    const f = this.shape(b)
    const p = b.pose
    Object.assign(o_, p)
    const s = b.size
    const rel = s / f.size
    const pace = b.v / (kind.walk !== 0 ? kind.walk : 1)
    const moving = !b.air && (b.way || b.v > 0.01) ? clamp(pace * 2.2, 0, 1) : 0
    const stride = kind.stride * rel * (pace < 1 ? 0.45 + 0.55 * pace : Math.min(2.4, 1 + (pace - 1) * 0.42))
    const run =
      kind.how === 'hop' ? 0 : clamp((b.v - kind.walk * 1.35) / Math.max(0.05, kind.run * 0.6 - kind.walk * 1.35), 0, 1)
    const beat = TAU * b.phase
    const t = time + b.seed
    const { hip } = f.bones
    let [zf, zh] = [b.z, b.z]
    let hop = 0
    if (b.air) {
      hop = 0
    } else if (this.swims) {
      // On the ice it stands, and before that it is in it up to here.
      const wet = 1 - clamp((this.iced - 0.3) / 0.4, 0, 1)
      hop =
        kind.how === 'dive'
          ? 0
          : (-(f.wings ? f.bones.belly + 0.36 * (f.bones.neck[1] - f.bones.belly) : 0.012) +
              Math.sin(t * 1.3) * 0.004) *
              wet +
            (f.wings ? 0 : 0.03 * (1 - wet))
      o_.tuck = f.wings ? 0.3 * wet : 0
      o_.wave =
        kind.id === 'dolphin'
          ? 0.35 + 0.5 * clamp(pace, 0, 1)
          : f.wings
            ? 0
            : (0.35 + 0.65 * clamp(pace, 0, 1.3)) * (0.15 + 0.85 * wet)
      o_.roll += Math.sin(t * 0.9) * 0.03 * wet + (f.wings ? Math.sin(beat) * 0.1 * moving * (1 - wet) : 0)
    } else {
      if (yard && hip > 0 && p.wall === 0 && !b.on) {
        const [c, q] = [Math.cos(b.a) * s, Math.sin(b.a) * s]
        if (f.bones.fore > f.bones.hind) {
          zf = this.high(b, b.x + c * f.bones.fore, b.y + q * f.bones.fore)
          zh = this.high(b, b.x + c * f.bones.hind, b.y + q * f.bones.hind)
        }
      }
      const how = kind.how ?? 'walk'
      if (how === 'waddle') {
        o_.roll += Math.sin(beat) * 0.1 * moving
      }
      if (how === 'hop') {
        hop = hip * 0.55 * Math.max(0, Math.sin(beat + 0.6)) * moving
        o_.up += Math.cos(beat + 0.6) * 0.16 * moving
      }
      if (how === 'crawl' || how === 'slither') {
        o_.wave = moving
      }
      if (run > 0) {
        hop += hip * 0.2 * run * (0.5 + 0.5 * Math.sin(beat * 1 + 1))
        o_.up += Math.sin(beat + 2.2) * 0.075 * run
      }
      const jump = b.way
      if (jump && jump.leap !== 0) {
        const u = clamp(b.s / jump.long, 0, 1)
        hop += (jump.leap * 4 * u * (1 - u)) / s
        o_.up += (0.5 - u) * 1.5
        o_.tuck = 0.45 * Math.sin(u * 3.14)
      }
      if (how === 'roll') {
        o_.up = -b.s / (hip * s) - b.seed
        hop = Math.abs(Math.sin(b.s * 3 + b.seed)) * 0.25 * moving
      }
      // Heads go with the steps, birds' the most.
      o_.neck += Math.sin(beat * 2) * (f.wings ? 0.13 : 0.028) * moving * (1 - run)
      if (b.act === 'eat' && !b.way) {
        o_.nod += Math.max(0, Math.sin(t * 0.8)) * Math.sin(t * (f.wings ? 9 : 5.5)) * (f.wings ? 0.24 : 0.07)
      }
      if (b.act === 'wash') {
        o_.nod += Math.sin(t * 6) * 0.11
        o_.neck += Math.sin(t * 3) * 0.05
      }
      if (b.act === 'call') {
        o_.nod += Math.sin(t * 8) * 0.05
      }
      if (b.act === 'tall' && o_.up > 0.6) {
        o_.nod += Math.sin(t * 1.1) * 0.1
      }
      // They breathe, and shoo flies.
      o_.drop += Math.sin(t * (b.act === 'sleep' ? 1.1 : 1.9)) * hip * 0.008
      o_.tail += Math.sin(t * 1.4) * 0.12 + (Math.sin(t * 0.37) > 0.5 ? Math.sin(t * 5.2) * 0.32 : 0)
      if (run > 0) {
        o_.fold += f.wings ? 0 : 0.35 * run
      }
    }
    o_.hop = hop + b.held / s - (b.under * f.tall * 1.1) / f.size
    o_.bend = !b.air && b.v > 0.02 ? clamp(b.w / b.v, -1.4, 1.4) * 0.75 : clamp(b.w * 0.5, -0.5, 0.5)
    const f_ = b.v / Math.max(0.01, stride)
    const g: [number, number, number, number] = b.air
      ? [b.phase, 0, 0, 0]
      : b.turn !== null && b.way && b.wait <= 0
        ? [b.phase, 0, b.w / clamp(0.5 / (f.long * rel), 0.7, 2.6), 0]
        : [b.phase, b.v > 0.004 ? stride * moving : 0, f_ > 0.05 ? clamp(b.w / f_, -1.2, 1.2) * moving : 0, run]
    // The water carries them about a little.
    const [dx, dy] =
      this.swims && !b.air && this.iced < 0.3
        ? [Math.sin(t * 0.21) * 0.16 * f.long, Math.sin(t * 0.17 + 2) * 0.16 * f.long]
        : [0, 0]
    this.habit?.draw?.(this, b, o_, t)
    cast.put(f, near, b.x + dx, b.y + dy, b.a + b.held * 2, zf, zh, s, b.coat, g, o_, 0, there)
  }
}
const o_ = still()
const ZERO = still()
