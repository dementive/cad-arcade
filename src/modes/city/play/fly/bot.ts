import { must } from '../../../../core/must'
import { Vector3 } from 'three'
import type { Paperplane } from './paper'
import type { Pirates } from './pirates'
import { SHOP } from './paper'
import { clamp, turnTo } from './wings'

/* Hands for testing: they steer like somebody would, with the stick only, and buy what they can. Never loaded in play; scripts/fly-play.mjs brings them. */
const v_ = new Vector3()
const DOWN = new Vector3(0, 0, -1)
/** Stick towards a point. */
export const towards = (b: { p: Vector3; yaw: number; pitch: number }, to: Vector3, gain = 1.9) => {
  v_.subVectors(to, b.p)
  return {
    x: clamp(-turnTo(b.yaw, Math.atan2(v_.y, v_.x)) * gain, -1, 1),
    rise: Math.atan2(v_.z, Math.hypot(v_.x, v_.y)),
  }
}

/** How far along a way to look, seen from here. */
export const along = (way: Array<Vector3>, p: Vector3, i: number, ahead: number) => {
  while (i < way.length - 1 && way[i]!.distanceTo(p) < ahead) {
    i++
  }
  // Past it already: the next one, no turning back.
  for (let k = Math.min(way.length - 1, i + 6); k > i; k--) {
    if (way[k]!.distanceTo(p) < way[i]!.distanceTo(p)) {
      i = k
      break
    }
  }
  return i
}

const press = (code: string) => new KeyboardEvent('keydown', { code })

export class PaperBot {
  private way: Array<Vector3> | null = null
  private i = 0
  private next = 0
  private climbing = false
  private lift: Paperplane['lifts'][number] | null = null
  log: Array<{
    throws: number
    cash: number
    sheets: number
    secs: number
    far: number
    total: number
    land: string
    gaps: number
    nuts: number
    mult: number
    orders: number
  }> = []
  secs = 0
  private held = 0
  private failed = 0
  private pick: number | undefined
  private after: Vector3 | null = null
  private up = 0
  private tour: { path: Array<Vector3> } | null = null
  private readonly been = new Set<unknown>()
  private leg = 0
  /** `skill` 0 to 1: how well it reads the air. */
  readonly g: Paperplane
  readonly skill: number
  constructor(g: Paperplane, skill = 0.8) {
    this.g = g
    this.skill = skill
  }
  /** What it is after: the nearest lost sheet, or the window. */
  goal() {
    const { g } = this
    // Every other throw it goes for the narrow places and what lies in them.
    if (this.log.length % 2 === 1 && g.air.chart.gaps.length !== 0 && !(g.window && !g.kept.done)) {
      const { p } = g.plane
      const t = this.tour
      if (t && g.state === 'fly') {
        const end = t.path[t.path.length - 1]!
        if (this.leg === 0 && p.distanceTo(t.path[0]!) < 2.6) {
          this.leg = 1
          this.next = 0
        }
        if (this.leg === 1 && p.distanceTo(end) < 2.6) {
          this.been.add(t)
          this.tour = null
        } else {
          return this.leg !== 0 ? end : t.path[0]
        }
      }
      if (g.state === 'aim') {
        this.been.clear()
      }
      const can = g.air.chart.gaps
        .filter((q) => q.r > 0.7 && !this.been.has(q))
        .map((q) => ({ q, d: Math.hypot(q.at.x - p.x, q.at.y - p.y), low: p.z - q.at.z }))
        .filter((o) => o.low > o.d / (g.plane.fold.glide * 0.6) + 0.5)
        .sort((a, b) => a.d - b.d)
      const n = can[g.state === 'aim' ? Math.floor(this.log.length / 2) % Math.max(1, Math.min(5, can.length)) : 0]?.q
      if (n) {
        this.leg = 0
        const turned = n.path[0]!.distanceTo(p) > n.path[n.path.length - 1]!.distanceTo(p)
        this.tour = { path: turned ? [...n.path].reverse() : n.path }
        this.been.add(n)
        return this.tour.path[0]
      }
    }
    if (g.window && !g.kept.done) {
      return g.window.at.clone().add(new Vector3(Math.cos(g.window.yaw) * 0.2, Math.sin(g.window.yaw) * 0.2, 0))
    }
    const near = g.lost
      .filter((l) => !l.got && l.set <= g.stage)
      .sort((a, b) => a.at.distanceTo(g.plane.p) - b.at.distanceTo(g.plane.p))
    // What did not work twice is left for later.
    const best =
      near[
        g.state === 'aim' || this.pick === undefined
          ? (this.pick = near.length !== 0 ? Math.floor(this.failed / 2) % near.length : 0)
          : 0
      ]?.at ?? null
    if (g.state === 'aim') {
      this.after = best
    }
    if (g.state === 'fly' && this.after && near.some((l) => l.at === this.after)) {
      return this.after
    }
    return best
  }
  step(dt: number) {
    const { g } = this
    const { air, plane } = g
    const keys = air.stage.keys
    this.secs += dt
    air.pilot.bot = { x: 0, y: 0 }
    if (g.state === 'aim') {
      this.way = null
      this.climbing = false
      this.lift = null
      let to = this.goal()
      // From the roof that is nearest to it, as anybody would.
      if (to && this.held === 0) {
        const at = to
        const best = [...g.open].sort((a, b) => g.places[a]!.at.distanceTo(at) - g.places[b]!.at.distanceTo(at))[0]
        const go = g.window && !g.kept.done ? 0 : best
        if (go !== undefined && go !== g.kept.from) {
          g.kept.from = go
          g.ready()
          to = at
        }
      }
      if (to) {
        g.aimYaw = Math.atan2(to.y - plane.p.y, to.x - plane.p.x) + Math.sin(this.log.length * 2.3) * 0.25
      }
      this.held += dt
      if (this.held < 0.8) {
        keys.onDown(press('Space'))
      } else {
        keys.onUp(press('Space'))
        this.held = 0
      }
      return
    }
    if (g.state === 'done' || g.state === 'won') {
      const { kept, flight: f } = g
      if (this.log.length === 0 || this.log[this.log.length - 1]!.throws !== kept.throws) {
        this.failed =
          this.log.length !== 0 && this.log[this.log.length - 1]!.sheets === kept.sheets.length ? this.failed + 1 : 0
        this.log.push({
          throws: kept.throws,
          cash: kept.cash,
          sheets: kept.sheets.length,
          secs: Math.round(this.secs),
          far: Math.round(f.far),
          total: g.total,
          land: f.land,
          gaps: f.gaps,
          nuts: f.nuts,
          mult: f.mult,
          orders: kept.filled,
        })
        for (;;) {
          const l = SHOP.filter((s) => s.steps[kept[s.id]]).sort(
            (a, b) => a.steps[kept[a.id]]![1] - b.steps[kept[b.id]]![1],
          )[0]
          if (!l || kept.cash < l.steps[kept[l.id]]![1] || !g.buy(l.id)) {
            break
          }
        }
      }
      this.held += dt
      if (this.held > (g.state === 'won' ? 5 : 3)) {
        this.held = 0
        keys.onDown(press('Enter'))
        keys.onUp(press('Enter'))
      }
      return
    }
    if (g.state !== 'fly') {
      return
    }
    const to = this.goal()
    const { p } = plane
    const glide = plane.fold.glide * 0.62
    const need = to ? to.z + Math.hypot(to.x - p.x, to.y - p.y) / glide + 1 : 0
    // Too low for it: up in the nearest warm air first.
    if (to && this.skill > 0 && (this.climbing ? p.z < need + 5 : p.z < need - 1)) {
      if (!this.climbing || !this.lift) {
        this.climbing = true
        this.up = 0
        const can = g.lifts.filter(
          (l) =>
            (l.used ?? 0) < 6 && p.z > l.z + 1 + Math.hypot(l.x - p.x, l.y - p.y) / glide && l.z + l.high > p.z + 3,
        )
        this.lift = can.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? null
        this.way = null
      }
      const l = this.lift
      if (l && p.z < l.z + l.high - 4 && (l.used ?? 0) < 11 && (this.up += dt) < 26) {
        const d = Math.hypot(l.x - p.x, l.y - p.y)
        if (d < l.r * 1.6) {
          const s = towards(plane, new Vector3(l.x, l.y, p.z))
          air.pilot.bot = { x: d > l.r * 0.6 ? s.x : 0.9, y: 0.12 }
          return
        }
        const s = towards(plane, new Vector3(l.x, l.y, Math.max(l.z + 2, p.z - 1)))
        air.pilot.bot = { x: s.x, y: clamp((s.rise + 0.1) * 1.2, -1, 0.15) }
        return
      }
      this.climbing = false
      this.lift = null
    } else {
      this.climbing = false
    }
    if (!to) {
      air.pilot.bot = { x: Math.sin(this.secs * 0.3) * 0.4, y: 0 }
      return
    }
    if ((this.next -= dt) < 0 || !this.way) {
      this.next = 1.5
      this.way = air.chart.way(p, to, 0.9) ?? [p.clone(), to]
      this.i = 1
    }
    this.i = along(this.way, p, this.i, 2.4)
    const s = towards(plane, this.way[this.i]!, 2.2)
    // Close to the ground nobody dives, unless it is right there.
    const low = air.solid.ray(p, DOWN, 3, 0.16)
    if (low && p.distanceTo(to) > 5) {
      s.rise = Math.max(s.rise, low.d < 1.4 ? 0.1 : -0.12)
    }
    air.pilot.bot = {
      x: s.x,
      y: clamp(s.rise > -0.05 ? (s.rise + 0.1) * 1.4 : (s.rise + 0.1) / 1.1, -1, plane.v > 7.5 ? 1 : 0.3),
    }
  }
}

/** A pirate of average talent: goes where the mark is, shoots what is marked, and boosts when nothing is in the way. */
export class PirateBot {
  log: Array<string> = []
  secs = 0
  jobs = 0
  private job: string | null = null
  private since = 0
  private downs = 0
  private cash = 0
  private way: Array<Vector3> | null = null
  private i = 0
  private next = 0
  private readonly goal = new Vector3()
  private tries = 0
  private off = 0
  private readonly seen = new Map<string, number>()
  private lastTitle = ''
  private nearest = 1e9
  private readonly around = new Vector3()
  private circling = 0
  readonly g: Pirates
  readonly skill: number
  constructor(g: Pirates, skill = 0.7) {
    this.g = g
    this.skill = skill
  }
  over(most: number) {
    return this.jobs >= most || this.g.kept.won || this.tries > 5
  }
  more() {
    const { g } = this
    return {
      zones: g.zones.length,
      flown: g.kept.zones.length,
      natural: g.zones.filter((z) => z.gap).length,
      pops: g.kept.pops,
      cash: g.kept.cash,
      earned: g.kept.earned,
      min: Math.round(this.secs / 60),
      downs: g.kept.downs,
      own: g.kept.own.length,
      won: g.kept.won,
      doing: g.job?.id,
      title: this.lastTitle,
    }
  }
  /** What somebody would do with the money: a plane when there is enough for one, else the cheapest. */
  private spend() {
    const { g } = this
    for (const id of ['fillet', 'chamfer', 'endmill'] as const) {
      if (!g.kept.own.includes(id) && g.kept.cash > 1.02 * { fillet: 1600, chamfer: 3800, endmill: 6500 }[id]) {
        g.buyPlane(id)
        break
      }
    }
    for (const id of ['carbide', 'primer', 'coolant'] as const) {
      g.buyTune(id)
    }
  }
  step(dt: number) {
    const { g } = this
    const { air } = g
    this.secs += dt
    const me = g.me.body
    air.pilot.bot = { x: 0, y: 0 }
    g.trigger = g.hurry = g.slow = false
    if (g.hang) {
      this.spend()
      g.launch()
      return
    }
    const id = g.job?.id ?? null
    if (id) {
      this.lastTitle = g.title
    }
    if (id !== this.job) {
      if (this.job) {
        const won = !((g.kept.done[this.job] ?? 0) === 0) && (this.seen.get(this.job) ?? 0) < g.kept.done[this.job]!
        this.log.push(
          `${this.job.padEnd(8)} ${won ? 'won ' : 'LOST'} in ${(this.secs - this.since).toFixed(0)} s, down ${g.kept.downs - this.downs}, cash ${this.cash} to ${g.kept.cash}${won ? '' : ` (${this.lastTitle})`}`,
        )
        if (won) {
          this.jobs++
          this.tries = 0
          this.seen.set(this.job, g.kept.done[this.job]!)
        } else {
          this.tries++
        }
        if (won && this.jobs % 2 === 0) {
          this.job = id
          g.dock()
          return
        }
      }
      this.job = id
      this.since = this.secs
      this.downs = g.kept.downs
      this.cash = g.kept.cash
      this.way = null
    }
    if (id && this.secs - this.since > 420) {
      this.since = this.secs
      g.finish(false)
      this.log.push(
        `${id} STUCK (${g.title}) me ${me.p
          .toArray()
          .map((v) => v.toFixed(0))
          .join()} aim ${g.aimed
          .toArray()
          .map((v) => v.toFixed(0))
          .join()}`,
      )
      this.tries += 6
      return
    }
    if (g.down > 0) {
      return
    }
    if (g.seat) {
      const a = g.aim
      if (!a) {
        return
      }
      const at = g.seat.ship.hulk.outside(g.seat.at, new Vector3())
      v_.subVectors(g.aimed, at)
      const x = -turnTo(g.seat.yaw, Math.atan2(v_.y, v_.x))
      const y = Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - g.seat.pitch
      air.pilot.bot = { x: clamp(x * 3, -1, 1) * this.skill, y: clamp(y * 3, -1, 1) * this.skill }
      g.trigger = Math.hypot(x, y) < 0.22
      return
    }
    if (g.title === 'One stunt' && !me.stunt) {
      g.trick(1, 0)
      return
    }
    const a = g.aim
    const kind = a?.kind ?? 'fly'
    const to = a
      ? this.goal.copy(g.aimed)
      : g.offers[0]
        ? this.goal.copy(g.offers[0].at)
        : this.goal.copy(g.home.p).setZ(g.home.p.z + 14)
    const d = to.distanceTo(me.p)
    let aim = to
    if (kind === 'shoot') {
      const t = [
        ...g.others.map((w) => ({ p: w.p, vel: w.vel })),
        ...g.drones.map((q) => ({ p: q.p, vel: q.vel })),
      ].find((w) => w.p.distanceTo(to) < 0.1)
      if (t?.vel) {
        to.addScaledVector(t.vel, d / 95)
      }
      if (this.off > 0) {
        this.off -= dt
        aim = u_
          .copy(me.p)
          .addScaledVector(me.fwd, 20)
          .setZ(Math.max(me.p.z, to.z) + 6)
      } else {
        if (d < (t ? 5 : 10)) {
          this.off = 1.1
        }
        const e = Math.acos(clamp(v_.subVectors(to, me.p).normalize().dot(me.fwd), -1, 1))
        g.trigger = e < 0.2 && d < 55
        if (e < 0.6 && d < 40 && this.skill > 0.4) {
          g.fire()
        }
        g.hurry = d > 34 && g.gas > 0.3
        g.slow = d < 16 && e > 0.5
      }
    } else {
      g.hurry = d > 26 && g.gas > 0.35 && me.ahead > 20
    }
    if (kind === 'near') {
      g.hurry = d > 13 && g.gas > 0.1
    }
    // Somebody behind who shoots: roll.
    if (this.skill > 0.5 && !me.stunt && air.time - g.me.hitAt < 0.15 && me.ahead > 15 && Math.random() < dt * 6) {
      g.trick(Math.random() - 0.5, 0)
    }
    if ((this.next -= dt) < 0 || !this.way || (kind === 'fly' && this.way[this.way.length - 1]!.distanceTo(aim) > 2)) {
      this.next = 0.8
      this.way =
        air.solid.sees(me.p, aim, 0.3) && kind !== 'fly'
          ? [me.p.clone(), aim.clone()]
          : (air.chart.way(me.p, aim, 1.1) ?? [me.p.clone(), aim.clone()])
      this.i = 1
    }
    this.i = along(this.way, me.p, this.i, 4.5)
    const last = this.i >= this.way.length - 1
    const s = towards(me, last ? aim : this.way[this.i]!, 2.2)
    const turn = -s.x
    // Too close and beside it: once round.
    if (kind === 'fly' && Math.abs(turn) > 0.7 && d < 14) {
      g.slow = true
    }
    // Round and round it: straight on for a moment, then again.
    if (kind === 'fly') {
      if (d < this.nearest - 0.5 || to.distanceTo(this.around) > 1) {
        this.nearest = d
        this.around.copy(to)
        this.circling = 0
      } else if (d < 26 && (this.circling += dt) > 3.5) {
        if (this.circling > 4.8) {
          this.circling = 0
          this.nearest = 1e9
        }
        air.pilot.bot = { x: 0, y: clamp((0.1 - me.pitch) * 2, -1, 1) }
        return
      }
    }
    air.pilot.bot = { x: s.x, y: clamp((s.rise - me.pitch) * 2.4, -1, 1) }
  }
}
const u_ = new Vector3()

/** Somebody who never flew before: late by a quarter of a second, overdoes it, looks at the scenery, and points at things because they are pretty. */
export class Novice {
  secs = 0
  bumps = 0
  private readonly late: Array<{ x: number; y: number }> = []
  private readonly to = new Vector3()
  private left = 0
  private idle = 0
  private n = 5
  readonly g: Pirates | Paperplane
  constructor(g: Pirates | Paperplane) {
    this.g = g
  }
  private dice() {
    this.n = (this.n * 16807) % 2147483647
    return this.n / 2147483647
  }
  step(dt: number) {
    const { g } = this
    const { air } = g
    const b = 'plane' in g ? g.plane : g.me.body
    this.secs += dt
    const { min, max } = air.world.part
    if ((this.left -= dt) < 0 || this.to.distanceTo(b.p) < 6) {
      this.left = 3 + this.dice() * 6
      this.idle = this.dice() < 0.25 ? 1.5 : 0
      const x = min.x + (max.x - min.x) * this.dice()
      const y = min.y + (max.y - min.y) * this.dice()
      const h = air.solid.ray(v_.set(x, y, max.z + 60), DOWN, 400, 0.2)
      this.to.set(x, y, (h?.z ?? max.z) + 2 + this.dice() * 9)
    }
    this.idle -= dt
    const s = towards(b, this.to, 3)
    const want =
      this.idle > 0
        ? { x: 0, y: 0 }
        : { x: clamp(s.x * 1.3, -1, 1), y: clamp((s.rise - ('plane' in g ? -0.1 : b.pitch)) * 2.6, -1, 1) }
    this.late.push(want)
    const now = this.late.length > 15 ? must(this.late.shift()) : { x: 0, y: 0 }
    air.pilot.bot = {
      x: clamp(now.x + Math.sin(this.secs * 3.7) * 0.18, -1, 1),
      y: clamp(now.y + Math.sin(this.secs * 2.9 + 1) * 0.15, -1, 1),
    }
  }
}

/** Somebody who knows only what is on the picture: points at the mark, or follows the arrow at the rim, a third of a second late and a bit too far. */
export class Rookie {
  secs = 0
  private readonly late: Array<{ x: number; y: number; fire: boolean }> = []
  /** Seconds in the air with somebody to fight, and seconds of those in which nobody was to be seen. */
  fight = 0
  blind = 0
  longest = 0
  private run = 0
  firstHit = -1
  firstKill = -1
  private pops = 0
  private mx = 0
  private my = 0
  readonly g: Pirates
  readonly delay: number
  constructor(g: Pirates, delay = 0.32) {
    this.g = g
    this.delay = delay
  }
  step(dt: number) {
    const { g } = this
    const { air } = g
    this.secs += dt
    const b = g.me.body
    const foes = g.others.filter((w) => w.side === 'foe' && w.alive)
    if (foes.length !== 0 && g.down <= 0) {
      this.fight += dt
      const seen = foes.some((w) => {
        v_.copy(w.p).project(air.stage.camera)
        return (
          Math.abs(v_.x) < 0.95 &&
          Math.abs(v_.y) < 0.92 &&
          v_.z < 1 &&
          w.p.distanceTo(b.p) < 90 &&
          air.solid.sees(air.stage.camera.position, w.p, 0.3)
        )
      })
      this.run = seen ? 0 : this.run + dt
      if (!seen) {
        this.blind += dt
      }
      this.longest = Math.max(this.longest, this.run)
    }
    if (this.firstHit < 0 && g.hits > 0) {
      this.firstHit = this.secs
    }
    const dead = g.others.filter((w) => w.side === 'foe' && !w.alive).length
    if (this.firstKill < 0 && dead > this.pops) {
      this.firstKill = this.secs
    }
    this.pops = dead
    const { marks } = air.board
    const m = marks.get('aim') ?? [...marks.entries()].find(([k]) => k[0] === 'j')?.[1]
    const [w, h] = [window.innerWidth, window.innerHeight]
    const full = Math.min(w, h) * 0.4
    let [x, y, fire] = [0, 0, false]
    if (m) {
      x = ((m.x - w / 2) / full) * 1.15
      y = (-(m.y - h / 2) / full) * 1.15
      const s = v_.copy(b.p).addScaledVector(b.fwd, 30).project(air.stage.camera)
      fire =
        !m.out &&
        g.aim?.kind === 'shoot' &&
        Math.hypot(m.x - ((s.x + 1) / 2) * w, m.y - ((1 - s.y) / 2) * h) < full * 0.28
    }
    // One sees it coming and lets go in time.
    if (m) {
      const k = (clamp(1 - Math.abs(m.x - this.mx) / 200) * 0.34) / dt
      const [dx, dy] = [((m.x - this.mx) / full) * k, (-(m.y - this.my) / full) * k]
      this.mx = m.x
      this.my = m.y
      if (!m.out) {
        x += dx
        y += dy
      }
    }
    if (b.ahead < b.v * 0.5) {
      y = 0.6
      x += x < 0 ? -0.5 : 0.5
    }
    this.late.push({ x, y, fire })
    const now = this.late.length > this.delay / dt ? must(this.late.shift()) : { x: 0, y: 0, fire: false }
    const l = Math.max(1, Math.hypot(now.x, now.y))
    air.pilot.bot = Object.assign(
      { x: now.x / l + Math.sin(this.secs * 3.1) * 0.06, y: now.y / l + Math.sin(this.secs * 2.3 + 1) * 0.06 },
      { soft: true },
    )
    g.trigger = now.fire
    // Straight ahead and nothing in the way: one holds Shift.
    g.hurry = g.aim?.kind === 'fly' && Math.hypot(now.x, now.y) < 0.35 && g.gas > 0.25 && b.ahead > 18
  }
}
