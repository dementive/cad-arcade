import {
  LEFTOVER,
  AIR,
  THROUGH,
  type AlienId,
  type ArmId,
  armorOf,
  BEAT,
  bonus,
  CASH,
  KINDS,
  type Kind,
  LIVES,
  type Stat,
  STATS,
  type Tier,
  tough,
  WAVES,
  waveOf,
} from './tables'

/** What the game needs to know about the road; a Route has it, and so has a dump of one. */
export interface Ground {
  count: number
  length: number
}
/** A place for a weapon, as far as the rules care. */
export interface Stand {
  high: number
  dist: ArrayLike<number>
  air: ArrayLike<number>
}
const STEP = 0.25
/** Two weapons need this much from foot to foot, in u. */
export const SPACE = 1.3
export const DT = 1 / 60

export type Aim = 'first' | 'strong' | 'crowd' | 'last'
export const AIMS: Array<Aim> = ['first', 'strong', 'crowd', 'last']
export type Perk = 'layaway' | 'warranty' | 'interest' | 'timeshare' | 'tuesday' | 'blocks' | 'both' | 'tray'

export interface Alien {
  id: number
  kind: AlienId
  k: Kind
  /** Along the road, in u; `side` across it. */
  s: number
  side: number
  hp: number
  max: number
  armor: number
  /** Seconds since it came. */
  age: number
  speed: number
  /** Seconds it is still away, out of time; and where it comes back. */
  gone: number
  slow: number
  slowT: number
  /** U still to be carried back by a wave, and how tired waves are of it. */
  push: number
  tide: number
  /** Held at `knot` for so long. */
  hold: number
  knot: number
  free: number
  monthed: boolean
  /** Over the road, out of reach of most. A Mothership comes down when it is half broken. */
  fly: boolean
  /** Seconds a cloaked one can still be seen. */
  shown: number
  /** Just hit, 1 to 0, and by what. */
  hurt: number
  by: ArmId | null
  dead: boolean
  /** The wave it belongs to, when that is not the one that is on. */
  n?: number
  /** Bosses do something now and then. */
  act: number
  walked: number
}

export interface Arm {
  id: ArmId
  site: Stand
  tier: Tier
  cool: number
  aim: Aim
  spent: number
  kills: number
  dealt: number
  /** Knocked out by a tripod for so long. */
  jam: number
  /** A gauge block under it. */
  raised: boolean
  /** The other final form as well, for those with the card; and its own clock. */
  twin: Tier | null
  cool2: number
  /** Last thing it did, for drawing. */
  fired: number
  at: number
  made: number
  key: number
}

export interface Swell {
  from: number
  s: number
  push: number
  dmg: number
  arm: Arm
  left: number
  big: number
  hit: Set<number>
}
export interface Dot {
  s: number
  t: number
  hold: number
  area: number
  dmg: number
  arm: Arm
  eat: boolean
  key: number
}

export type Event =
  | { type: 'lob'; arm: Arm; tier: Tier; s: number; side: number; time: number }
  | {
      type: 'burst'
      arm: Arm
      tier: Tier
      s: number
      side: number
      area: number
      hit: Array<Alien>
      one?: Alien | undefined
    }
  | { type: 'swell'; arm: Arm; swell: Swell }
  | { type: 'project'; arm: Arm; targets: Array<{ a: Alien; from: number }>; away: boolean }
  | { type: 'dot'; arm: Arm; dot: Dot }
  | { type: 'eat'; arm: Arm; a: Alien; dot: Dot }
  | { type: 'collapse'; arm: Arm; dot: Dot }
  | { type: 'sing'; arm: Arm; solo: boolean }
  | { type: 'hop'; arm: Arm; tier: Tier; from: Alien | null; to: Alien; n: number; solo: boolean }
  | { type: 'fold'; arm: Arm; tier: Tier; a: Alien; time: number }
  | { type: 'prick'; arm: Arm; a: Alien }
  | { type: 'die'; a: Alien; by: Arm | null }
  | { type: 'split'; a: Alien }
  | { type: 'leak'; a: Alien; cost: number }
  | { type: 'land'; a: Alien }
  | { type: 'wave'; n: number; early: number }
  | { type: 'clear'; n: number; cash: number; interest: number }
  | { type: 'stomp'; a: Alien; arms: Array<Arm> }
  | { type: 'drop'; a: Alien; baby: Alien }
  | { type: 'shed'; a: Alien }
  | { type: 'over'; won: boolean }
  | { type: 'build'; arm: Arm }
  | { type: 'upgrade'; arm: Arm }
  | { type: 'sell'; arm: Arm; cash: number }
  | { type: 'gift'; arm: ArmId }
  | { type: 'yesterday' }

let ids = 1

export class Sim {
  time = 0
  cash = CASH
  lives = LIVES
  wave = 0
  aliens: Array<Alien> = []
  arms: Array<Arm> = []
  swells: Array<Swell> = []
  dots: Array<Dot> = []
  events: Array<Event> = []
  state: 'play' | 'won' | 'lost' = 'play'
  endless = false
  kills = 0
  leaked = 0
  earned = 0
  /** Free things: the layaway one and presents. */
  free = 0
  gifts: Array<ArmId> = []
  blocks = 0
  yesterdays = 0
  private readonly queue: Array<{ at: number; kind: AlienId; n: number }> = []
  /** Waves still being fought, with how many of each are left. */
  open = new Map<number, number>()
  private later: Array<{ at: number; go: () => void }> = []
  private readonly crowd: Float32Array
  /** A cheap random that is the same each time for the same choices. */
  private seed: number

  /** How strong they are, by how hard the part is; see tune.ts. */
  kind: number
  /** A long road is walked faster, so that a game takes about as long on every part. */
  private readonly pace: number
  readonly ground: Ground
  readonly perks: ReadonlySet<Perk>
  constructor(ground: Ground, perks: ReadonlySet<Perk> = new Set(), seed = 1, kind = 1) {
    this.ground = ground
    this.perks = perks
    this.kind = kind
    this.pace = Math.min(1.5, Math.max(1, ground.length / 78))
    this.crowd = new Float32Array(Math.ceil(ground.length) + 3)
    this.seed = seed
    if (perks.has('layaway')) {
      this.free = 1
    }
    if (perks.has('blocks')) {
      this.blocks = 3
    }
    if (perks.has('tuesday')) {
      this.yesterdays = 1
    }
  }

  rnd() {
    this.seed = (this.seed * 48271) % 2147483647
    return this.seed / 2147483647
  }

  stat = (arm: Arm): Stat => STATS[arm.id][arm.tier]!
  rangeOf = (id: ArmId, tier: Tier, site: Stand, raised = false) =>
    STATS[id][tier]!.range * (1 + 0.35 * site.high) * (raised ? 1.3 : 1)
  range = (arm: Arm) => this.rangeOf(arm.id, arm.tier, arm.site, arm.raised)

  priceOf(id: ArmId) {
    return this.free > 0 || this.gifts.includes(id) ? 0 : STATS[id][0]!.cost
  }
  build(id: ArmId, site: Stand): Arm | null {
    if (this.state !== 'play' && !this.endless) {
      return null
    }
    const price = this.priceOf(id)
    if (this.cash < price) {
      return null
    }
    const gift = this.gifts.indexOf(id)
    if (gift >= 0) {
      this.gifts.splice(gift, 1)
    } else if (this.free > 0) {
      this.free--
    }
    this.cash -= price
    const arm: Arm = {
      id,
      site,
      tier: 0,
      cool: 0.4,
      aim: id === 'regret' || id === 'shy' ? 'crowd' : id === 'needle' ? 'strong' : 'first',
      spent: price,
      kills: 0,
      dealt: 0,
      jam: 0,
      raised: false,
      twin: null,
      cool2: 0,
      fired: -9,
      at: 0,
      made: this.time,
      key: ids++,
    }
    this.arms.push(arm)
    this.events.push({ type: 'build', arm })
    return arm
  }
  /** What the next step costs; `tier` 4 or 5 picks the final form. */
  nextOf(arm: Arm): Array<Tier> {
    if (arm.tier === 0) {
      return [1]
    }
    if (arm.tier === 1) {
      return [2]
    }
    if (arm.tier === 2) {
      return [3]
    }
    if (arm.tier === 3) {
      return [4, 5]
    }
    return (arm.twin ?? 0) === 0 && this.bothLeft ? [arm.tier === 4 ? 5 : 4] : []
  }
  upgrade(arm: Arm, to = this.nextOf(arm)[0]) {
    if (to === undefined || !this.nextOf(arm).includes(to)) {
      return false
    }
    const price = STATS[arm.id][to]!.cost
    if (this.cash < price) {
      return false
    }
    this.cash -= price
    arm.spent += price
    if (arm.tier > 3) {
      arm.twin = to
    } else {
      arm.tier = to
    }
    arm.made = this.time
    this.events.push({ type: 'upgrade', arm })
    return true
  }
  /** With the right card one weapon may be both things at once. */
  get bothLeft() {
    return this.perks.has('both') && !this.arms.some((a) => a.twin !== null && a.twin !== 0)
  }
  raise(arm: Arm) {
    if (this.blocks === 0 || arm.raised) {
      return false
    }
    this.blocks--
    arm.raised = true
    return true
  }
  refund = (arm: Arm) => Math.round(arm.spent * (this.perks.has('warranty') && !this.busy ? 1 : 0.7))
  sell(arm: Arm) {
    const cash = this.refund(arm)
    this.cash += cash
    this.arms = this.arms.filter((a) => a !== arm)
    if (arm.raised) {
      this.blocks++
    }
    this.dots = this.dots.filter((d) => d.arm !== arm)
    this.events.push({ type: 'sell', arm, cash })
  }

  get busy() {
    return this.queue.length > 0 || this.aliens.length > 0
  }
  /** The next may be called once this one has all landed. */
  get canCall() {
    return this.state === 'play' && this.queue.length === 0 && (this.endless || this.wave < WAVES)
  }
  /** For calling the next before this one is done with. */
  get early() {
    if (this.aliens.length === 0 || this.wave === 0) {
      return 0
    }
    const left = Math.min(1, this.aliens.reduce((sum, a) => sum + a.hp / a.max, 0) / 14)
    return Math.round((20 + this.wave * 6) * (0.35 + 0.65 * left) * (this.perks.has('timeshare') ? 2 : 1))
  }
  call() {
    if (!this.canCall) {
      return false
    }
    const early = this.early
    this.cash += early
    this.earned += early
    this.wave++
    let many = 0
    for (const g of waveOf(this.wave)) {
      for (let i = 0; i < g.count; i++) {
        this.queue.push({ at: this.time + 0.6 + g.at + i * g.gap, kind: g.kind, n: this.wave })
        many++
      }
    }
    this.queue.sort((a, b) => a.at - b.at)
    this.open.set(this.wave, many)
    this.events.push({ type: 'wave', n: this.wave, early })
    return true
  }
  /** Everybody is back where they were ten seconds ago. Once. */
  yesterday() {
    if (this.yesterdays === 0 || this.aliens.length === 0) {
      return false
    }
    this.yesterdays--
    for (const a of this.aliens) {
      a.s = Math.max(0, a.s - (a.k.boss ? 9 : 15))
    }
    this.events.push({ type: 'yesterday' })
    return true
  }

  spawn(kind: AlienId, n: number, s = 0, side = 0): Alien {
    const k = KINDS[kind]
    const hp = k.hp * tough(n, this.kind) * (k.boss ? (n > WAVES ? 0.7 : n > 10 ? 0.5 : 0.34) : 1)
    const a: Alien = {
      id: ids++,
      kind,
      k,
      s,
      side: side !== 0 ? side : k.boss ? 0 : (this.rnd() - 0.5) * 2 * Math.max(0.05, 0.5 - k.size * 0.55),
      hp,
      max: hp,
      armor: k.armor * armorOf(n),
      age: 0,
      speed: k.speed * this.pace * (0.94 + this.rnd() * 0.12),
      gone: 0,
      slow: 1,
      slowT: 0,
      push: 0,
      tide: 0,
      hold: 0,
      knot: 0,
      free: 0,
      monthed: false,
      fly: !!k.fly,
      shown: 0,
      hurt: 0,
      by: null,
      dead: false,
      act: 6,
      walked: 0,
    }
    a.n = n
    this.aliens.push(a)
    return a
  }

  private hurt(a: Alien, dmg: number, arm: Arm, pierce = false) {
    if (a.dead) {
      return
    }
    const real = pierce ? dmg : Math.max(dmg * 0.18, dmg - a.armor * (THROUGH[arm.id] ?? 1))
    const took = Math.min(a.hp, real)
    a.hp -= real
    a.hurt = 1
    a.by = arm.id
    a.shown = Math.max(a.shown, 1.2)
    arm.dealt += took
    if (a.kind === 'mother' && a.hp < a.max * 0.5 && a.fly) {
      a.fly = false
      this.events.push({ type: 'shed', a })
    }
    if (a.hp <= 0) {
      this.kill(a, arm)
    }
  }
  private kill(a: Alien, arm: Arm | null) {
    a.dead = true
    this.kills++
    if (arm) {
      arm.kills++
    }
    this.cash += a.k.cash
    this.earned += a.k.cash
    this.events.push({ type: 'die', a, by: arm })
    if (a.kind === 'blob') {
      this.events.push({ type: 'split', a })
      const n = a.n ?? this.wave
      for (let i = 0; i < 3; i++) {
        this.spawn('bit', n, Math.max(0, a.s + (i - 1) * 0.35), (i - 1) * 0.28 + 0.01)
      }
      this.open.set(n, (this.open.get(n) ?? 0) + 3)
    }
    this.left(a)
  }
  private left(a: Alien) {
    const n = a.n ?? this.wave
    this.open.set(n, (this.open.get(n) ?? 1) - 1)
  }
  private at(arm: Arm, a: Alien) {
    const { site } = arm
    const i = Math.min(this.ground.count - 1, Math.max(0, Math.round(a.s / STEP)))
    return (a.fly ? site.air : site.dist)[i]!
  }
  private readonly air = (arm: Arm) => (arm.id === 'regret' && arm.tier === 5 ? 1 : AIR[arm.id])
  canHit(arm: Arm, a: Alien) {
    return !a.dead && a.gone <= 0 && a.s > 0.4 && (a.kind !== 'cloak' || a.shown > 0) && (!a.fly || this.air(arm) > 0)
  }
  private targets(arm: Arm, many = 1, ok: (a: Alien) => boolean = () => true): Array<Alien> {
    const R = arm.id === 'needle' && arm.tier === 4 ? Infinity : this.range(arm)
    const near: Array<{ a: Alien; v: number }> = []
    let one: Alien | null = null
    let best = -Infinity
    for (const a of this.aliens) {
      if (this.at(arm, a) > R || !this.canHit(arm, a) || !ok(a)) {
        continue
      }
      const v =
        arm.aim === 'first'
          ? a.s
          : arm.aim === 'last'
            ? -a.s
            : arm.aim === 'strong'
              ? a.hp + a.armor * 20 + a.s * 0.01
              : this.crowd[Math.floor(a.s)]! * 10 + this.crowd[Math.floor(a.s) + 1]! * 4 + a.s * 0.02
      if (many > 1) {
        near.push({ a, v })
      } else if (v > best) {
        ;[best, one] = [v, a]
      }
    }
    if (many === 1) {
      return one ? [one] : []
    }
    near.sort((x, y) => y.v - x.v)
    return near.slice(0, many).map((x) => x.a)
  }

  private shoot(arm: Arm) {
    const { tier } = arm
    const st = this.stat(arm)
    const air = (a: Alien) => (a.fly ? this.air(arm) : 1)
    if (arm.id === 'regret') {
      const [a] = this.targets(arm)
      if (!a) {
        return false
      }
      const time = 0.42
      const s = a.s + (a.hold > 0 ? 0 : a.speed * (a.slowT > 0 ? a.slow : 1) * time)
      this.events.push({ type: 'lob', arm, tier, s, side: a.side, time })
      this.later.push({
        at: this.time + time,
        go: () => {
          if (tier === 5) {
            const one = a.dead || a.gone > 0 ? undefined : a
            this.events.push({
              type: 'burst',
              arm,
              tier,
              s: one?.s ?? s,
              side: a.side,
              area: 0,
              hit: one ? [one] : [],
              one,
            })
            // Everything it ever did: the further it came, the worse.
            if (one) {
              this.hurt(one, st.dmg * (0.7 + one.walked / 60), arm, true)
            }
            return
          }
          const hit: Array<Alien> = []
          let best = 1e9
          let main: Alien | undefined
          for (const b of this.aliens) {
            if (b.dead || b.fly || b.gone > 0) {
              continue
            }
            const d = Math.hypot(b.s - s, b.side - a.side)
            if (d > (st.area ?? NaN) + b.k.size * 0.5) {
              continue
            }
            hit.push(b)
            if (d < best) {
              ;[best, main] = [d, b]
            }
          }
          this.events.push({ type: 'burst', arm, tier, s, side: a.side, area: st.area ?? NaN, hit, one: main })
          for (const b of hit) {
            this.hurt(b, b === main ? st.dmg : (st.splash ?? NaN), arm)
          }
          // The howitzer: those it hits are hit again, a moment later.
          if (tier === 4 && hit.length > 2) {
            this.later.push({
              at: this.time + 0.45,
              go: () => {
                for (const b of hit) {
                  if (!b.dead) {
                    this.hurt(b, (st.splash ?? NaN) * 0.5, arm)
                  }
                }
              },
            })
          }
        },
      })
      return true
    }
    if (arm.id === 'tide') {
      if (st.aura) {
        return this.aura(arm, st)
      }
      const got = this.targets(arm, 99)
      if (got.length === 0 || (tier === 4 && got.length < 3 && !got.some((a) => a.k.boss) && this.queue.length > 0)) {
        return false
      }
      const front = Math.max(...got.map((a) => a.s))
      const swell: Swell = {
        from: front + 0.7,
        s: front + 0.7,
        push: st.push ?? NaN,
        dmg: st.dmg,
        arm,
        left: (st.push ?? NaN) + this.range(arm) * 1.5,
        big: tier === 4 ? 1.6 : 0.75 + tier * 0.12,
        hit: new Set(),
      }
      this.swells.push(swell)
      this.events.push({ type: 'swell', arm, swell })
      return true
    }
    if (arm.id === 'tuesday') {
      if (st.aura) {
        return this.aura(arm, st)
      }
      const month = tier === 4
      const got = this.targets(arm, st.many, (a) => (month && !a.monthed) || (a.slowT <= 0.25 && a.hold <= 0))
      if (got.length === 0) {
        return false
      }
      const targets = got.map((a) => ({ a, from: a.s }))
      this.events.push({ type: 'project', arm, targets, away: month })
      for (const a of got) {
        a.gone = (st.hold ?? NaN) * (a.k.boss ? 0.5 : 1)
        a.slow = a.k.boss ? 1 - (1 - (st.slow ?? NaN)) * 0.55 : (st.slow ?? NaN)
        a.slowT = (st.slowFor ?? NaN) + a.gone
        if (month && !a.monthed) {
          a.monthed = true
          a.s = Math.max(0.5, a.s - (st.push ?? NaN) * (a.k.boss ? 0.35 : 1))
        }
        this.hurt(a, st.dmg, arm, true)
      }
      return true
    }
    if (arm.id === 'shy') {
      const got = this.targets(arm, 99, (a) => a.free <= 0)
      if (got.length === 0) {
        return false
      }
      const middle = [
        got[0]!,
        ...((st.many ?? NaN) > 1
          ? [got.find((a) => Math.abs(a.s - got[0]!.s) > (st.area ?? NaN) * 1.2) ?? got[0]!]
          : []),
      ]
      middle.forEach((a, i) => {
        const dot: Dot = {
          s: a.s + 0.5 + (i !== 0 && a === got[0] ? 1.5 : 0),
          t: 0,
          hold: st.hold ?? NaN,
          area: st.area ?? NaN,
          dmg: st.dmg,
          arm,
          eat: tier === 5,
          key: ids++,
        }
        this.dots.push(dot)
        this.events.push({ type: 'dot', arm, dot })
      })
      return true
    }
    if (arm.id === 'choir') {
      const solo = tier === 5
      const [a] = this.targets(arm)
      if (!a) {
        return false
      }
      this.events.push({ type: 'sing', arm, solo })
      if (solo) {
        this.events.push({ type: 'hop', arm, tier, from: null, to: a, n: 0, solo })
        this.later.push({ at: this.time + 0.1, go: () => this.hurt(a, st.dmg * air(a), arm, true) })
        return true
      }
      const met = new Set<number>()
      const walk = (from: Alien | null, to: Alien, n: number) => {
        met.add(to.id)
        this.events.push({ type: 'hop', arm, tier, from, to, n, solo })
        this.hurt(to, st.dmg * air(to) * (tier === 4 ? 0.97 : 0.88) ** n, arm)
        if (n + 1 >= (st.many ?? NaN)) {
          return
        }
        this.later.push({
          at: this.time + (tier === 4 ? 0.035 : 0.07),
          go: () => {
            let next: Alien | null = null
            let best = st.area ?? NaN
            for (const b of this.aliens) {
              if (b.dead || b.gone > 0 || met.has(b.id)) {
                continue
              }
              const d = Math.hypot(b.s - to.s, b.side - to.side)
              if (d < best) {
                ;[best, next] = [d, b]
              }
            }
            if (next) {
              walk(to, next, n + 1)
            }
            // Nobody left to sing to: the last one gets the rest, more quietly.
            else if (!to.dead) {
              this.hurt(to, st.dmg * air(to) * LEFTOVER * Math.min(6, (st.many ?? NaN) - n - 1), arm)
            }
          },
        })
      }
      walk(null, a, 0)
      return true
    }
    const [a] = this.targets(arm)
    if (!a) {
      return false
    }
    const sewing = tier === 5
    const time = sewing ? 0.09 : 0.26
    this.events.push({ type: 'fold', arm, tier, a, time })
    this.later.push({
      at: this.time + time,
      go: () => {
        if (a.dead) {
          return
        }
        this.events.push({ type: 'prick', arm, a })
        this.hurt(a, st.dmg * air(a) * (sewing && a.fly ? 1.4 : 1), arm, st.pierce)
      },
    })
    return true
  }
  /** Works on everything near, all the time. */
  private aura(arm: Arm, st: Stat) {
    const R = this.range(arm)
    let any = false
    for (const a of this.aliens) {
      if (a.dead || (a.fly && this.air(arm) === 0) || this.at(arm, a) > R) {
        continue
      }
      any = true
      a.slow = Math.min(a.slowT > 0 ? a.slow : 1, a.k.boss ? 1 - (1 - (st.slow ?? NaN)) * 0.6 : (st.slow ?? NaN))
      a.slowT = Math.max(a.slowT, st.slowFor ?? NaN)
      this.hurt(a, st.dmg, arm, arm.id === 'tide')
    }
    return any
  }

  step() {
    if (this.state !== 'play') {
      return
    }
    const dt = DT
    this.time += dt
    while (this.queue.length !== 0 && this.queue[0]!.at <= this.time) {
      const q = this.queue.shift()
      if (!q) {
        break
      }
      this.events.push({ type: 'land', a: this.spawn(q.kind, q.n) })
    }
    if (this.later.length !== 0) {
      const due = this.later.filter((l) => l.at <= this.time)
      if (due.length !== 0) {
        this.later = this.later.filter((l) => l.at > this.time)
        for (const l of due) {
          l.go()
        }
      }
    }
    const { crowd } = this
    crowd.fill(0)
    let cloaks = false
    for (const a of this.aliens) {
      if (a.kind === 'cloak') {
        cloaks = true
      }
      if (!a.dead && !a.fly && a.gone <= 0) {
        crowd[Math.min(crowd.length - 1, Math.floor(a.s))]!++
      }
    }

    // Dots gather.
    for (const d of this.dots) {
      d.t += dt
      for (const a of this.aliens) {
        if (a.dead || a.gone > 0 || a.fly) {
          continue
        }
        const far = Math.abs(a.s - d.s)
        if (far > d.area) {
          continue
        }
        a.shown = Math.max(a.shown, 0.5)
        if (a.free <= 0 || a.hold > 0) {
          if (!a.k.boss) {
            a.hold = Math.max(a.hold, 0.1)
            a.knot = d.s
            a.free = 5
          }
          a.push = 0
        }
        if (!d.eat) {
          this.hurt(a, d.dmg * dt * (a.k.boss ? 1.6 : 1), d.arm, true)
        }
      }
      if (d.t >= d.hold) {
        if (d.eat) {
          let room = 7
          for (const a of this.aliens) {
            if (a.dead || a.gone > 0 || a.fly || Math.abs(a.s - d.s) > d.area) {
              continue
            }
            if (!a.k.boss && room > 0 && a.max < 2600) {
              room--
              this.events.push({ type: 'eat', arm: d.arm, a, dot: d })
              d.arm.dealt += a.hp
              a.hp = 0
              this.kill(a, d.arm)
            } else {
              this.hurt(a, d.dmg, d.arm, true)
            }
          }
        }
        this.events.push({ type: 'collapse', arm: d.arm, dot: d })
      }
    }
    if (this.dots.length !== 0) {
      this.dots = this.dots.filter((d) => d.t < d.hold)
    }
    // Those standing near a singularity show up.
    if (cloaks) {
      for (const arm of this.arms) {
        if (arm.id !== 'shy' || arm.jam > 0) {
          continue
        }
        const R = this.range(arm) * 1.25
        for (const a of this.aliens) {
          if (a.kind === 'cloak' && this.at(arm, a) < R) {
            a.shown = Math.max(a.shown, 0.4)
          }
        }
      }
    }
    // Waves run back down the road and take everybody along for a while.
    for (const w of this.swells) {
      const ds = 7.5 * dt
      w.s -= ds
      w.left -= ds
      for (const a of this.aliens) {
        if (a.dead || a.fly || a.gone > 0 || w.hit.has(a.id) || a.s < w.s - 0.2 || a.s > w.s + ds + 0.5) {
          continue
        }
        w.hit.add(a.id)
        a.push = (w.push * (a.k.boss ? 0.3 : 1)) / (1 + a.tide * 0.55)
        a.tide = Math.min(4, a.tide + 1)
        this.hurt(a, w.dmg, w.arm)
      }
    }
    if (this.swells.length !== 0) {
      this.swells = this.swells.filter((w) => w.left > 0 && w.s > -1)
    }

    const end = this.ground.length
    for (const a of this.aliens) {
      if (a.dead) {
        continue
      }
      a.age += dt
      a.hurt = Math.max(0, a.hurt - dt * 5)
      a.shown = Math.max(0, a.shown - dt)
      a.free = Math.max(0, a.free - dt)
      a.tide = Math.max(0, a.tide - dt * 0.045)
      if (a.slowT > 0) {
        a.slowT -= dt
      }
      if (a.gone > 0) {
        a.gone -= dt
        continue
      }
      if (a.hold > 0) {
        a.hold -= dt
        const spot = a.knot + (((a.id * 0.618) % 1) - 0.5) * 0.7
        a.s += (spot - a.s) * Math.min(1, dt * 4)
        continue
      }
      if (a.push > 0) {
        const back = Math.min(a.push, 7.5 * dt)
        a.push -= back
        a.s = Math.max(0.3, a.s - back)
        continue
      }
      // Tiptoe: a few quick steps, then a look round.
      const gait = a.kind === 'cloak' ? ((a.age * 0.9 + a.id * 0.37) % 1 < 0.68 ? 1.45 : 0.05) : 1
      if (gait < 0.1) {
        a.shown = Math.max(a.shown, 0.12)
      }
      const go = a.speed * gait * (a.slowT > 0 ? a.slow : 1) * dt
      a.s += go
      a.walked += go
      if (a.k.boss) {
        a.act -= dt
        if (a.act <= 0) {
          if (a.kind === 'tripod') {
            a.act = 7
            // One foot down hard: whatever stands close needs a moment.
            const arms = this.arms.filter(
              (arm) => arm.site.dist[Math.min(this.ground.count - 1, Math.round(a.s / STEP))]! < 2.6,
            )
            for (const arm of arms) {
              arm.jam = 2.6
            }
            this.events.push({ type: 'stomp', a, arms })
          } else {
            a.act = 2.6
            const n = a.n ?? this.wave
            const baby = this.spawn(this.rnd() < 0.7 ? 'grey' : 'marine', n, a.s, (this.rnd() - 0.5) * 0.5 + 0.01)
            this.open.set(n, (this.open.get(n) ?? 0) + 1)
            this.events.push({ type: 'drop', a, baby })
          }
        }
      }
      if (a.s >= end) {
        a.dead = true
        this.leaked++
        // The first Tripod is a warning.
        const cost = a.k.boss && this.wave <= 10 ? 4 : a.k.leak
        this.lives = Math.max(0, this.lives - cost)
        this.events.push({ type: 'leak', a, cost })
        this.left(a)
        if (this.lives <= 0) {
          this.state = 'lost'
          this.events.push({ type: 'over', won: false })
          return
        }
      }
    }
    const beat = Math.floor(this.time / BEAT) !== Math.floor((this.time - dt) / BEAT)
    for (const arm of this.arms) {
      if (arm.jam > 0) {
        arm.jam -= dt
        continue
      }
      if (arm.twin !== null && arm.twin !== 0 && (arm.cool2 -= dt) <= 0 && (arm.id !== 'choir' || beat)) {
        const own = arm.tier
        arm.tier = arm.twin
        arm.cool2 = this.shoot(arm) ? this.stat(arm).reload : 0.1
        arm.tier = own
      }
      arm.cool -= dt
      if (arm.cool > 0 || (arm.id === 'choir' && !beat)) {
        continue
      }
      if (this.shoot(arm)) {
        arm.cool = this.stat(arm).reload * (arm.id === 'choir' ? 0.95 : 1)
        arm.fired = this.time
      } else {
        arm.cool = 0.1
      }
    }
    for (let i = this.aliens.length - 1; i >= 0; i--) {
      if (this.aliens[i]!.dead) {
        this.aliens.splice(i, 1)
      }
    }
    for (const [n, many] of this.open) {
      if (many > 0) {
        continue
      }
      this.open.delete(n)
      const interest = this.perks.has('interest') ? Math.min(400, Math.round(this.cash * 0.06)) : 0
      const cash = bonus(n)
      this.cash += cash + interest
      this.earned += cash + interest
      this.events.push({ type: 'clear', n, cash, interest })
      if (this.perks.has('tray') && [4, 12, 20].includes(n)) {
        const arm = (['needle', 'shy', 'choir'] as const)[[4, 12, 20].indexOf(n)]!
        this.gifts.push(arm)
        this.events.push({ type: 'gift', arm })
      }
      if (n === WAVES && !this.endless && this.open.size === 0) {
        this.state = 'won'
        this.events.push({ type: 'over', won: true })
      }
    }
  }
  /** After winning: more of the same. */
  goOn() {
    this.endless = true
    this.state = 'play'
  }
}
