import { spare } from '../../../../core/spare'
import { keysOf, must, or } from '../../../../core/must'
import { Icon } from '../../../../core/icons'
import { type Sub, Herd, type Air } from './air'
import { planePicture } from './art'
import { how, money } from './board'
import { type ThumbButton, Thumbs } from '../../../../core/Touch'
import { bountyOf, freshBounty } from './bounty'
import type { Gap } from './chart'
import { Crowd } from './crowd'
import { CREW } from './flyer'
import { DUST } from './fx'
import * as H from './hangar'
import type { PlaneId } from './hangar-planes'
import { Hulk } from './hulk'
import { type Job, JOBS } from './jobs'
import { type Script, YARD } from './jobs-kit'
import { needle } from './needle'
import {
  type Kept,
  type Toy,
  type Drone,
  type Friend,
  type Crate,
  type Zone,
  type Hoop,
  type Aim,
  type Bullet,
  type Rocket,
  FRESH,
  hasJob,
  isDrone,
  isFriend,
  isToy,
  LENS,
  SPECIALS,
  LAST,
  type Special,
  type Tune,
  TUNES,
  OUCH,
  SHELL,
  THEIRS,
  MINE,
  medal,
  MEDALS,
  kmh,
  ORANGE,
  TEAL,
  HOT,
  PALE,
  RINGS,
} from './pirates-kept'
import * as P from './props'
import { load, store } from './save'
import { Airship, type Bit } from './ships'
import { Squeeze, fit } from './squeeze'
import { type Skies, Wing, type Target, KINDS, craftOf, THEIRS as PAINT, type Side } from './wing'
import { mix, clamp, turnTo, type Stick, type Bump, smooth } from './wings'
import type { FC } from 'react'
import { Vector3, Quaternion, Color } from 'three'
import { drawHud } from './pirates-hud'

/*
 * Air pirates. A crew that deburrs the sky, from an airship moored over the part. Jobs hang in the air as rings: fly into one and it starts.
 * Everything narrow on the part is a danger zone, and pays the first time.
 */
const v_ = new Vector3()
const w_ = new Vector3()
const u_ = new Vector3()
const q_ = new Quaternion()
const X = new Vector3(1, 0, 0)
const DOWN = new Vector3(0, 0, -1)
const Z = new Vector3(0, 0, 1)

/** Whether a target is a gun or an engine of an airship. */
const isBit = (t: Target): t is Bit => 'ship' in t

// oxlint-disable-next-line react/prefer-function-component -- a game that owns live state; only its HUD is a component
export class Pirates implements Sub, Skies {
  readonly kept: Kept
  me: Wing
  others: Array<Wing> = []
  ships: Array<Airship> = []
  toys: Array<Toy> = []
  drones: Array<Drone> = []
  friends: Array<Friend> = []
  crates: Array<Crate> = []
  zones: Array<Zone> = []
  /** The rings of a course, and which one is next. */
  hoops: Array<Hoop> = []
  next = 0
  home!: Airship
  job: Job | null = null
  private run: Script | null = null
  private tried: Job | null = null
  private readonly losses = new Map<string, number>()
  /** Who lost a job gets hit less hard the next time. */
  get mercy() {
    return (
      (this.job && !this.job.bounty && (this.kept.done[this.job.id] ?? 0) === 0 ? 0.72 : 1) *
      0.8 ** Math.min(4, this.losses.get(this.job?.id ?? '') ?? 0)
    )
  }
  aim: Aim | null = null
  /** What it says at the top. */
  title = ''
  clock: number | null = null
  gas = 1
  specialAt = 0
  /** Seconds until you fly again. */
  down = 0
  private safe = 0
  private scrapeAt = 0
  hang = true
  ready = false
  /** Never been here: no shop, no choice, straight into the air. */
  first = false
  /** You sit at a gun, not in a plane. */
  seat: { ship: Airship; at: Vector3; yaw: number; pitch: number } | null = null
  private bullets: Array<Bullet> = []
  private rockets: Array<Rocket> = []
  private readonly herds: Record<
    'toy' | 'drone' | 'ring' | 'crate' | 'rocket' | 'magnet' | 'balloon' | 'nut' | 'chute',
    Herd
  >
  private beams: P.Columns | null = null
  private readonly squeeze: Squeeze
  offers: Array<{ job: Job; at: Vector3 }> = []
  private hintFor = 0
  private readonly setup: Iterator<unknown>
  private chain = 0
  private chainFor = 0
  private launching = 0
  /** Tricks done, for whoever counts. */
  tricks = 0
  hits = 0
  /** On a rope below: where the magnet is. */
  hook: { p: Vector3; v: Vector3; on: Crate | null } | null = null
  marked: Target | null = null
  private readonly held = new Vector3()
  spots: Array<P.Site> = []
  private camera = 0
  readonly air: Air
  constructor(air: Air) {
    this.air = air
    const { world, solid } = air
    this.kept = load('pirates', world.part.name, structuredClone(FRESH))
    this.first = (this.kept.done.shake ?? 0) === 0
    this.squeeze = new Squeeze(solid, 5)
    const most = { toy: 90, drone: 24, ring: 60, crate: 12, rocket: 24, magnet: 1, balloon: 40, nut: 12, chute: 12 }
    const geo = {
      toy: H.toy(),
      drone: H.drone(),
      ring: H.ring(1),
      crate: H.crate(),
      rocket: H.rocket(),
      magnet: H.magnet(),
      balloon: H.balloon(),
      nut: P.bigNut(1),
      chute: P.chute(),
    }
    const herd = (k: keyof typeof most) =>
      new Herd(geo[k], air.material, most[k], k === 'toy' || k === 'ring' || k === 'balloon')
    this.herds = {
      toy: herd('toy'),
      drone: herd('drone'),
      ring: herd('ring'),
      crate: herd('crate'),
      rocket: herd('rocket'),
      magnet: herd('magnet'),
      balloon: herd('balloon'),
      nut: herd('nut'),
      chute: herd('chute'),
    }
    for (const h of Object.values(this.herds)) {
      air.stuff.add(h.mesh)
    }
    air.stuff.add(air.fx.shots.mesh)
    air.crowd = new Crowd(world, air.fx, air.tones, true)
    this.me = new Wing(this, this.kept.plane, 'me')
    this.setup = this.build()[Symbol.iterator]() as Iterator<unknown>
  }

  // -------------------------------------------------------------- the sky of this part

  private *build() {
    const { air } = this
    const { chart, world, solid } = air
    const { part } = world
    yield* P.survey(world, solid, this.spots)
    // The big ships are built while nobody looks, and whoever flies is dressed.
    for (const b of [...YARD, ...CREW]) {
      yield
      b()
    }
    for (const id of keysOf(KINDS)) {
      yield
      craftOf(id, ...PAINT[id])
      yield
      craftOf(id, ...KINDS[id].paint)
    }
    // Home hangs over the edge of the middle, above everything.
    const top = this.spots.reduce((m, s) => Math.max(m, s.z), part.max.z)
    this.home = new Airship(air, H.goodEnough(), false)
    const side = Math.min(part.size.x, part.size.y) * 0.22
    this.home.put(new Vector3(part.center.x - part.size.x * 0.2, part.center.y - side, top + 11), 0.35)
    this.ships.push(this.home)
    this.dock()
    this.ready = true
    air.game.tell()
    air.eager = true
    while (!chart.ready) {
      yield
    }
    this.scatter()
    // The very first time nobody wants a shop: out of the door, and the rings are there.
    if (this.first && this.hang) {
      this.launch()
      this.start(JOBS[0]!)
    }
    const charting = { waiting: true }
    void air.charted.then(() => {
      charting.waiting = false
    })
    while (charting.waiting) {
      yield
    }
    yield* this.zone()
    this.offer()
    air.game.tell()
  }
  /** Burrs of rubber, all over: small change for whoever has guns. */
  private scatter() {
    const { chart, world } = this.air
    const { part } = world
    let seed = or((world.plan.seed >>> 0) % 2147483647, 7)
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const colors = ['#e4572e', '#2e9fd0', '#f6ae2d', '#8fbf3c', '#c86ad0']
    for (let i = 0; i < 500 && this.toys.length < 34; i++) {
      const p = new Vector3(
        mix(part.min.x, part.max.x, dice()),
        mix(part.min.y, part.max.y, dice()),
        mix(part.min.z, part.max.z + 16, dice()),
      )
      const room = chart.room(p)
      if (room < 1.4 || room > 6.5 || this.toys.some((t) => t.p.distanceTo(p) < 15)) {
        continue
      }
      this.toys.push({
        p,
        at: p.clone(),
        alive: true,
        r: 0.9,
        color: new Color(colors[i % 5]),
        pay: 15,
        job: false,
        bob: dice() * 9,
        back: 0,
      })
    }
  }
  /** Ten narrow places. Where the part has too few, nuts of the right size are hung up. */
  private *zone() {
    const { chart, solid, world } = this.air
    const { part } = world
    const kinds = new Map<string, number>()
    const good = chart.gaps
      .filter((g) => g.r > 0.86 && g.path.length > 14 && g.at.z > part.min.z - 1)
      .sort((a, b) => b.score - a.score)
    const take = (g: Gap) =>
      this.zones.push({
        name: g.name,
        size: g.size,
        at: g.path[g.mid]!,
        dir: g.dir,
        r: Math.max(1.15, g.r),
        path: g.path,
        mid: g.mid,
        pay: Math.round((90 + 60 * g.score + (g.r < 1.3 ? 60 : 0)) / 10) * 10,
        gap: g,
        last: -99,
      })
    for (const round of [2, 4]) {
      for (const g of good) {
        if (this.zones.length >= 9) {
          break
        }
        const n = kinds.get(g.kind) ?? 0
        if (n >= round || this.zones.some((z) => z.gap === g || z.at.distanceTo(g.at) < 16)) {
          continue
        }
        kinds.set(g.kind, n + 1)
        take(g)
      }
    }
    yield
    // Hung up: where there is room on both sides, low over something worth looking at.
    const names = [
      'The M12',
      'The M16',
      'Lock Nut',
      'The Jam Nut',
      'Hex Appeal',
      'The Coupling',
      'Nyloc',
      'Left-hand Thread',
      'The Spare',
      'Torque Test',
    ]
    const spots = [...this.spots].filter((s) => s.flat)
    for (let i = 0; i < 900 && this.zones.length < 11 && spots.length !== 0; i++) {
      if (i % 12 === 0) {
        yield
      }
      const s = spots[(i * 7919 + 13) % spots.length]!
      const r = 1.75 + ((i * 31) % 5) * 0.12
      const at = new Vector3(s.x, s.y, s.z + 4.4 + ((i * 17) % 4))
      if (
        this.zones.some((z) => z.at.distanceTo(at) < Math.min(34, part.size.x * 0.2)) ||
        at.distanceTo(this.home.p) < 16 ||
        !solid.free(at, r * 2, 0.2)
      ) {
        continue
      }
      const a = ((i * 37) % 12) * 0.26
      const dir = new Vector3(Math.cos(a), Math.sin(a), 0)
      const [from, to] = [at.clone().addScaledVector(dir, -15), at.clone().addScaledVector(dir, 15)]
      if (!chart.open(from, to, 1.1)) {
        continue
      }
      const path = Array.from({ length: 43 }, (_, k) => from.clone().lerp(to, k / 42))
      const hulk = new Hulk([
        [0, 0, r * 1.36, 0.75, r * 1.5, r * 0.36],
        [0, 0, -r * 1.36, 0.75, r * 1.5, r * 0.36],
        [0, r * 1.36, 0, 0.75, r * 0.36, r],
        [0, -r * 1.36, 0, 0.75, r * 0.36, r],
      ])
      hulk.p.copy(at)
      hulk.q.setFromAxisAngle(Z, a)
      solid.more.add(hulk)
      const size = ((r * 2) / part.scale).toFixed(1)
      const name = names[this.nuts.length % names.length]!
      this.nuts.push({ p: at, a, r })
      this.zones.push({
        name,
        size: `Ø${size}`,
        at,
        dir,
        r,
        path,
        mid: 21,
        pay: 140 + Math.round((2.3 - r) * 100),
        last: -99,
      })
    }
  }
  nuts: Array<{ p: Vector3; a: number; r: number }> = []

  // -------------------------------------------------------------- jobs

  /** How handy something is: near, and better in front than behind. */
  handy(at: Vector3) {
    const { p, fwd } = this.me.body
    const d = v_.subVectors(at, p).length()
    return d * (1.7 - v_.dot(fwd) / (d !== 0 ? d : 1))
  }
  /** A place right in front, turned in towards the part where its edge is near. */
  ahead(d: number, side = 0, up = 0) {
    const {
      chart,
      world: { part },
    } = this.air
    const { p, yaw, pitch } = this.me.body
    const [x, y] = [p.x + Math.cos(yaw) * d, p.y + Math.sin(yaw) * d]
    const out = clamp((Math.max(part.min.x - x, x - part.max.x, part.min.y - y, y - part.max.y) + 8) / 16)
    const a0 = yaw + clamp(turnTo(yaw, Math.atan2(part.center.y - p.y, part.center.x - p.x)), -0.8, 0.8) * out
    const at = new Vector3()
    let first: Vector3 | null = null
    // Where it can be seen from here, and flown to.
    for (const [turn, rise] of [
      [0, 0],
      [0.3, 0],
      [-0.3, 0],
      [0, 0.3],
      [0.6, 0.1],
      [-0.6, 0.1],
      [0, 0.6],
      [1, 0.3],
      [-1, 0.3],
    ] as const) {
      const a = a0 + turn
      at.set(
        p.x + Math.cos(a) * d - Math.sin(a) * side,
        p.y + Math.sin(a) * d + Math.cos(a) * side,
        clamp(p.z + Math.sin(pitch * 0.5 + rise) * d + up, part.min.z + 2, part.max.z + 34),
      )
      chart.freeAt(at, 3, at)
      if (this.air.solid.sees(p, at, 0.3)) {
        return at
      }
      first ??= at.clone()
    }
    return must(first, 'first')
  }
  /** What is to be had now, hung up as rings of light. */
  offer() {
    const { kept, air } = this
    this.offers = []
    const { chart, world } = air
    const open = JOBS.filter(
      (j) => (kept.done[j.id] ?? 0) === 0 && j.needs.every((n) => (kept.done[n] ?? 0) !== 0),
    ).slice(0, 3)
    if (this.known && this.zones.length !== 0) {
      this.stock()
      open.push(...kept.board.map((b) => bountyOf(this, b)).slice(0, open.length !== 0 ? 1 : 3))
    }
    open.forEach((job, i) => {
      const a = [0.5, 2.6, 4.5, 5.6][i]! + Math.max(JOBS.indexOf(job), job.bounty ? job.bounty.seed % 7 : 0) * 0.9
      const c = world.part.center
      const p = v_.set(
        c.x + Math.cos(a) * world.part.size.x * 0.3,
        c.y + Math.sin(a) * world.part.size.y * 0.3,
        this.home.p.z - 1 - i * 2,
      )
      // The first one never has to be looked for.
      if (i === 0 && (this.hang || job.id === 'shake')) {
        this.home.hulk.outside(v_.set(30, 5, -3), w_)
        p.copy(w_)
      }
      this.offers.push({
        job,
        at: i === 0 && !this.hang && this.down <= 0 ? this.ahead(54, 0, 1) : chart.freeAt(p, 4, new Vector3()),
      })
    })
    if (this.beams) {
      air.stuff.remove(this.beams.mesh)
      this.beams.end()
    }
    this.beams = new P.Columns(
      world.u,
      this.offers.map((o) => ({ x: o.at.x, y: o.at.y, z: o.at.z - 26, r: 1.3, high: 66 })),
      [2.4, 1.1, 0.3],
    )
    air.stuff.add(this.beams.mesh)
  }
  start(job: Job) {
    const { air } = this
    this.clean()
    this.job = this.tried = job
    this.hang = false
    this.lastLine = null
    this.run = job.run(this)
    if (this.beams) {
      this.beams.mesh.visible = false
    }
    air.board.hint('')
    air.board.pop(job.title, '', 'big')
    air.tones.fanfare()
    air.game.tell()
  }
  /** Everything a job put up is taken down. */
  clean() {
    const { air } = this
    for (const w of this.others) {
      w.end()
    }
    this.others = []
    for (const s of this.ships) {
      if (s !== this.home) {
        s.end()
      }
    }
    this.ships = [this.home]
    this.toys = this.toys.filter((t) => !t.job)
    this.drones = []
    this.friends = []
    this.crates = []
    this.hoops = []
    this.bullets.length = this.rockets.length = 0
    this.hook = null
    this.aim = null
    this.title = ''
    this.clock = null
    this.marked = null
    this.job = null
    this.run = null
    if (this.seat) {
      this.seat = null
      this.me.group.visible = true
      const f = this.home.hulk.outside(v_.set(16, 0, 0), new Vector3())
      this.me.put(f, this.home.yaw)
      air.chase.cut(this.me.body, LENS)
    }
    air.board.quiet()
    this.home.hp = this.home.max
    this.through = null
    if (this.gunner) {
      this.gunner.visible = false
    }
  }
  finish(won: boolean) {
    const { air, kept } = this
    const job = must(this.job, 'job')
    const first = (kept.done[job.id] ?? 0) === 0
    this.clean()
    const line = this.lastLine
    this.lastLine = null
    if (line && this.air.time - line.at < 2) {
      this.air.board.say(line.who, line.text)
    }
    if (job.bounty) {
      this.settleUp(job, won)
      return
    }
    if (won) {
      const pay = Math.round(job.pay * (first ? 1 : 0.4))
      kept.cash += pay
      kept.earned += pay
      kept.done[job.id] = (kept.done[job.id] ?? 0) + 1
      air.board.pop(`${job.title}: done`, money(pay), 'big good')
      air.board.bump('tr')
      air.tones.fanfare(true)
      if (first && job.news) {
        air.news(job.news)
      }
      if (first) {
        job.after?.(this)
      }
      this.tried = null
      this.losses.delete(job.id)
    } else {
      this.losses.set(job.id, (this.losses.get(job.id) ?? 0) + 1)
      air.board.pop(this.why || 'Scrapped', '', 'big bad')
      air.board.hint(how('[R] tries again', 'Tap Again to try again'))
      this.hintFor = 9
      air.tones.sad()
    }
    this.why = ''
    if (this.me.kind !== kept.plane) {
      this.swap(kept.plane)
    }
    this.offer()
    this.save()
    air.game.tell()
  }
  /** What hangs on the board pays more every time it is done, and wants more. */
  private settleUp(job: Job, won: boolean) {
    const { air, kept } = this
    const b = must(job.bounty, 'bounty')
    if (won) {
      const own = b.plane === kept.plane
      const pay = Math.round((job.pay * (own ? 1.5 : 1)) / 10) * 10
      kept.cash += pay
      kept.earned += pay
      kept.heat++
      kept.paid++
      kept.board = kept.board.filter((q) => q.seed !== b.seed)
      this.stock()
      this.tried = null
      air.board.pop(`${job.title}: done`, `${money(pay)}${own ? `, in the ${KINDS[b.plane].name}` : ''}`, 'big good')
      air.board.bump('tr')
      air.tones.fanfare(true)
      if (kept.paid % 5 === 0) {
        air.news(
          [
            `${kept.paid} bounties paid. Bounty office asks for a bigger drawer`,
            `Sky so smooth that birds complain`,
            `Wanted posters printed on both sides now`,
          ][(kept.paid / 5 - 1) % 3]!,
        )
      }
    } else {
      kept.heat = Math.max(0, kept.heat - 1)
      air.board.pop(this.why || 'Scrapped', '', 'big bad')
      air.board.hint(how('[R] tries again', 'Tap Again to try again'))
      this.hintFor = 9
      air.tones.sad()
    }
    this.why = ''
    if (this.me.kind !== kept.plane) {
      this.swap(kept.plane)
    }
    this.offer()
    this.save()
    air.game.tell()
  }
  /** Three of them hang there at any time. */
  stock() {
    const { kept } = this
    while (kept.board.length < 3) {
      kept.board.push(freshBounty(kept, this.zones))
    }
  }
  /** The board opens once people have heard of you. */
  get known() {
    return Object.keys(this.kept.done).length >= 3
  }
  /** Why it went wrong. */
  why = ''
  save() {
    store('pirates', this.air.world.part.name, this.kept)
  }
  /** The radio talks between jobs only. What was said as one ended is kept for just after it. */
  private lastLine: { who: string; text: string; at: number } | null = null
  /** What the money was when it was last shown, and since when. */
  cashShown = -1
  cashAt = -1e9
  say(who: string, text: string) {
    if (this.job) {
      this.lastLine = { who, text, at: this.air.time }
    } else {
      this.air.board.say(who, text)
    }
  }
  hint(html: string, secs = 5) {
    this.air.board.hint(html)
    this.hintFor = secs
  }

  // -------------------------------------------------------------- what jobs put up

  foe(
    kind: PlaneId,
    at: Vector3,
    yaw: number,
    o: {
      side?: Side
      hp?: number
      skill?: number
      ace?: boolean
      name?: string
      colors?: [string, string]
      mind?: Wing['mind']
      size?: number
    } = {},
  ) {
    const w = new Wing(
      this,
      kind,
      o.side ?? 'foe',
      o.colors ?? PAINT[kind],
      (o.hp ?? 18) * (o.ace ? 1 : kind === 'endmill' ? 2 : kind === 'fillet' ? 0.8 : 1),
      o.size ?? KINDS[kind].size * 1.36,
    )
    w.skill = o.skill ?? 0.35
    w.ace = !!o.ace
    w.name = o.name ?? ''
    if (kind === 'endmill' && !o.ace) {
      w.haste = 0.85
    }
    w.mind = o.mind ?? { do: 'hunt', who: () => this.prey }
    w.put(this.air.chart.freeAt(at, 2, new Vector3()), yaw)
    this.others.push(w)
    return w
  }
  /** Some of them, from far off, towards a place. */
  wave(
    n: number,
    to: Vector3,
    o: Parameters<Pirates['foe']>[3] & { kinds?: Array<PlaneId>; far?: number; angle?: number } = {},
  ) {
    const a = o.angle ?? Math.random() * 6.28
    const far = o.far ?? 52
    return Array.from({ length: n }, (_, i) => {
      const b = a + (i - n / 2) * 0.16
      return this.foe(
        (o.kinds ?? ['burr'])[i % (o.kinds?.length ?? 1)]!,
        new Vector3(to.x + Math.cos(b) * far, to.y + Math.sin(b) * far, to.z + 5 + i * 2),
        b + Math.PI,
        o,
      )
    })
  }
  /** The same, but they come from where you look, and cross in front of you. */
  greet(n: number, o: Parameters<Pirates['foe']>[3] & { kinds?: Array<PlaneId> } = {}) {
    const b = this.me.body
    const side = Math.random() < 0.5 ? 1 : -1
    return Array.from({ length: n }, (_, i) => {
      const a = b.yaw + side * (0.34 + i * 0.12)
      const far = 46 + i * 6
      return this.foe(
        (o.kinds ?? ['burr'])[i % (o.kinds?.length ?? 1)]!,
        new Vector3(
          b.p.x + Math.cos(a) * far,
          b.p.y + Math.sin(a) * far,
          Math.max(b.p.z, this.air.world.part.max.z + 4) + 2 + i * 2,
        ),
        b.yaw - side * 2.1,
        o,
      )
    })
  }
  drone(at: Vector3, aim: () => Target | null, speed = 7, hurts = 9) {
    const d: Drone = {
      p: at.clone(),
      v: new Vector3(),
      vel: new Vector3(),
      alive: true,
      r: 0.7,
      hp: 3,
      aim,
      speed,
      hurts,
      spin: Math.random() * 6,
    }
    d.vel = d.v
    this.drones.push(d)
    return d
  }
  toy(at: Vector3, color = '#e4572e', pay = 25) {
    const t: Toy = {
      p: at.clone(),
      at: at.clone(),
      alive: true,
      r: 0.95,
      color: new Color(color),
      pay,
      job: true,
      bob: Math.random() * 9,
      back: 0,
    }
    this.toys.push(t)
    return t
  }
  /** What pirates shoot at when nobody tells them otherwise. */
  get prey(): Target | null {
    return this.down > 0 || this.safe > 1 || this.seat ? null : this.meAsTarget
  }
  readonly meAsTarget: Target = { p: new Vector3(), vel: new Vector3(), alive: true, r: 0.5 };
  /** A round trip through the narrow places and over the roofs: rings to fly, and the line through them. */
  *course(
    n: number,
    o: { from?: Vector3; zones?: boolean; close?: boolean; seed?: number; apart?: number } = {},
  ): Generator<void, { hoops: Array<Hoop>; line: Array<Vector3>; long: number }> {
    const { chart, world } = this.air
    const c = chart.middle
    const { size, max } = world.part
    const start = o.from ?? this.me.p.clone()
    const a0 = Math.atan2(start.y - c.y, start.x - c.x)
    const turn = (p: Vector3) => {
      const a = Math.atan2(p.y - c.y, p.x - c.x) - a0
      return ((a % 6.2832) + 6.2832) % 6.2832
    }
    // Stations round the middle: narrow places where there are some, open sky in between.
    const pool =
      o.zones === false
        ? []
        : this.zones.filter((z) => z.r > 1.1 && z.at.z > world.part.min.z + 1).sort((a, b) => turn(a.at) - turn(b.at))
    const stations: Array<Array<Vector3>> = []
    const k = Math.max(3, Math.round(n / 3))
    for (let i = 0; i < k; i++) {
      const a = a0 + ((i + 0.7) / k) * 6.2832
      const near = pool.filter((z) => Math.abs(turn(z.at) - ((i + 0.7) / k) * 6.2832) < 3.14 / k)
      const z = near[(o.seed ?? 0) % Math.max(1, near.length)]
      if (z) {
        // The way through that does not turn back.
        const p = [z.path[4]!, z.path[z.mid]!, z.path[z.path.length - 5]!]
        const along = new Vector3(-Math.sin(a), Math.cos(a), 0)
        stations.push(p[2]!.clone().sub(p[0]!).dot(along) < 0 ? [p[2]!, p[1]!, p[0]!] : p)
      } else {
        // Low over the roofs, where there is something to see and to hit; a high one now and then.
        const [x, y] = [
          c.x + Math.cos(a) * size.x * (0.3 + (0.12 * ((i * 3) % 4)) / 3),
          c.y + Math.sin(a) * size.y * (0.3 + (0.12 * ((i * 3) % 4)) / 3),
        ]
        const g = this.air.solid.ray(v_.set(x, y, max.z + 60), w_.set(0, 0, -1), 500, 0.3)
        stations.push([
          chart.freeAt(
            v_.set(x, y, (g ? g.z : max.z) + (i % 4 === 3 ? 11 : 3.6 + ((i * 5 + (o.seed ?? 0)) % 3))),
            2.6,
            new Vector3(),
          ),
        ])
      }
    }
    if (o.close) {
      stations.push([start.clone()])
    }
    const line: Array<Vector3> = [start.clone()]
    const must: Array<Vector3> = []
    // A station nobody can get to is left out: no ring behind a wall.
    for (const s of stations) {
      yield
      const leg: Array<Vector3> = []
      let at: Vector3 | null = line[line.length - 1] ?? null
      for (const p of s) {
        const way: Array<Vector3> | null = at && (chart.way(at, p, 1.4) ?? chart.way(at, p, 0.95))
        if (way) {
          leg.push(...way.slice(1).map((q) => q.clone()))
        }
        at = way ? p : null
        if (!at) {
          break
        }
      }
      if (!at) {
        continue
      }
      yield
      line.push(...leg)
      must.push(s.length === 1 ? s[0]! : s[1]!)
    }
    let long = 0
    for (let i = 1; i < line.length; i++) {
      long += line[i]!.distanceTo(line[i - 1]!)
    }
    // Rings at the stations, and between them where it is far.
    const hoops: Array<Hoop> = []
    const apart = Math.max(o.apart ?? 17, long / (n * 1.1))
    let since = -6
    for (let i = 1; i < line.length; i++) {
      if (i % 12 === 0) {
        yield
      }
      const [a, b] = [line[i - 1]!, line[i]!]
      const l = a.distanceTo(b)
      const dir = b.clone().sub(a).normalize()
      for (let t = 0; t < l; t += 1) {
        since += 1
        const p = a.clone().addScaledVector(dir, t)
        if (since >= apart && !must.some((m) => m.distanceTo(p) < apart * 0.55)) {
          since = 0
          hoops.push({ p, dir: dir.clone(), r: this.hoopSize(p) })
        }
      }
      if (must.includes(b) || must.some((m) => m.distanceTo(b) < 0.1)) {
        const next = line[i + 1]
        const d = next ? next.clone().sub(a).normalize() : dir
        since = 0
        hoops.push({ p: b.clone(), dir: d, r: this.hoopSize(b) })
      }
    }
    // Somebody flies it once in thought, without touching the brake: a ring that takes too tight a turn is not hung.
    const at = start.clone()
    const way = new Vector3()
    if (hoops[0]) {
      way.subVectors(hoops[0].p, at).normalize()
    }
    const good: Array<Hoop> = []
    for (const h of hoops) {
      let [least, dir] = [1e9, way.clone()]
      const [p, d] = [at.clone(), way.clone()]
      const flown: Array<[Vector3, Vector3]> = []
      for (let t = 0; t < 7; t += 0.05) {
        w_.subVectors(h.p, p)
        const l = w_.length()
        if (l < least) {
          least = l
          dir = d.clone()
          if (l < h.r * 0.6) {
            break
          }
        } else if (l > least + 9) {
          break
        }
        w_.divideScalar(l !== 0 ? l : 1)
        const angle = Math.acos(clamp(d.dot(w_), -1, 1))
        if (angle > 1e-3) {
          d.lerp(w_, Math.min(1, (0.05 * 1.45) / angle)).normalize()
        }
        p.addScaledVector(d, 0.05 * 18)
        flown.push([p.clone(), d.clone()])
      }
      if (least > h.r * 0.8 || (good.length !== 0 && h.p.distanceTo(at) < 9)) {
        continue
      }
      // And it faces whoever comes.
      if (Math.abs(dir.dot(h.dir)) < 0.75) {
        h.dir.lerp(dir, 0.6).normalize()
      }
      // Far off, or round a corner: rings on the way there, so that the next one is always to be seen.
      const turned = good.length !== 0 && Math.acos(clamp(w_.subVectors(h.p, at).normalize().dot(way), -1, 1)) > 0.95
      if (flown.length * 0.9 > (turned ? 30 : 52)) {
        const n = Math.max(1, Math.round((flown.length * 0.9) / 27) - 1)
        for (let i = 1; i <= n; i++) {
          const [q, to] = flown[Math.round((flown.length * i) / (n + 1))]!
          if (!this.air.solid.free(q, 1.8, 0.16)) {
            const w = chart.freeAt(q, 1.9, new Vector3())
            if (w.distanceTo(q) > 9) {
              continue
            }
            q.copy(w)
          }
          good.push({ p: q, dir: to, r: this.hoopSize(q) })
        }
      }
      good.push(h)
      at.copy(h.p)
      way.copy(dir)
    }
    return { hoops: good, line, long }
  }
  private hoopSize(p: Vector3) {
    return clamp((this.air.solid.near(p, 3, 0.16)?.d ?? 3) * 0.98, 1.1, 2.5)
  }
  private byRing: { h: Hoop | null; d: number } = { h: null, d: 1e9 }
  private close_ = 0
  /** Through the next ring? */
  ringed(b = this.me.body.p) {
    let h = this.hoops[this.next]
    if (!h) {
      return false
    }
    if (this.byRing.h !== h) {
      this.byRing = { h, d: 1e9 }
    }
    const { byRing } = this
    // One further on counts as well: nobody goes back for a ring.
    let on = -1
    for (let i = Math.min(this.hoops.length - 1, this.next + 1); i >= this.next && on < 0; i--) {
      const q = this.hoops[i]!
      v_.subVectors(b, q.p)
      if (v_.length() <= q.r * 1.15 + 1 && Math.abs(v_.dot(q.dir)) <= 1.9) {
        on = i
      }
    }
    if (on < 0) {
      // Past it by a wing's width or two: signed off as well.
      const d = v_.subVectors(b, h.p).length()
      byRing.d = Math.min(byRing.d, d)
      if (!(byRing.d < h.r * 1.7 + 2.4 && d > byRing.d + 1 && v_.dot(this.me.body.fwd) > 0)) {
        return false
      }
      on = this.next
      if (this.close_++ < 3) {
        this.air.board.pop('Close enough', this.close_ === 1 ? 'It is only a ring' : '')
      }
    }
    this.next = on
    h = this.hoops[on]!
    this.air.tones.star(Math.min(15, this.next))
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.28
      u_.crossVectors(h.dir, Z).normalize()
      w_.crossVectors(u_, h.dir)
      this.air.fx.spark(
        v_
          .copy(h.p)
          .addScaledVector(u_, Math.cos(a) * h.r)
          .addScaledVector(w_, Math.sin(a) * h.r),
        { x: h.dir.x * 6, y: h.dir.y * 6, z: h.dir.z * 6 },
        '#ffb45a',
        0.06,
        0.45,
        0.06,
        0,
      )
    }
    this.next++
    return true
  }

  // -------------------------------------------------------------- shooting

  shoot(w: Wing, dir: Vector3, foe: boolean, power: number) {
    const { air } = this
    const s = w.group.scale.x
    const g = w.craft.guns[w.gunSide++ % w.craft.guns.length]!
    const p = new Vector3(g[0] * s, g[1] * s, g[2] * s).applyQuaternion(w.body.q).add(w.p)
    const v = 78
    this.bullets.push({
      p,
      v: dir
        .clone()
        .multiplyScalar(foe ? 52 : v)
        .addScaledVector(w.vel, foe ? 0 : 0.6),
      life: foe ? 1.05 : 0.95,
      foe,
      dmg: power,
      shell: false,
      by: w,
    })
    air.fx.glow(p, { x: w.vel.x, y: w.vel.y, z: w.vel.z }, '#ffcf7a', 0.5, 0.05, 3)
    if (w === this.me) {
      air.tones.gun(KINDS[w.kind].sound === 'heavy')
    } else if (w.p.distanceTo(air.stage.camera.position) < 40) {
      air.tones.tick(0.5)
    }
  }
  private shell(from: Vector3, dir: Vector3, speed: number, ship: Airship) {
    this.bullets.push({
      p: from.clone(),
      v: dir.multiplyScalar(speed),
      life: 1.7,
      foe: true,
      dmg: 1.6,
      shell: true,
      by: ship,
    })
    this.air.fx.glow(from, { x: 0, y: 0, z: 0 }, '#ff9a4a', 1, 0.08, 3)
    if (from.distanceTo(this.air.stage.camera.position) < 60) {
      this.air.tones.gun(true)
    }
  }
  /** Everything of theirs that can be hit. */
  private *prizes(): Generator<Target> {
    for (const w of this.others) {
      if (w.alive && w.side === 'foe') {
        yield w
      }
    }
    for (const d of this.drones) {
      if (d.alive) {
        yield d
      }
    }
    for (const s of this.ships) {
      if (s.foe && s.alive && s.sinking === 0) {
        for (const b of s.bits) {
          if (b.alive) {
            yield b
          }
        }
      }
    }
    for (const t of this.toys) {
      if (t.alive) {
        yield t
      }
    }
  }
  /** What the sight is on: the one closest to straight ahead. */
  private sight(p: Vector3, fwd: Vector3, speed: number, far: number, wide: number) {
    let [best, score] = [null as Target | null, wide]
    for (const t of this.prizes()) {
      const d = t.p.distanceTo(p)
      if (d > far || d < 1) {
        continue
      }
      v_.copy(t.p)
      if (t.vel) {
        v_.addScaledVector(t.vel, d / speed)
      }
      const off = Math.acos(clamp(v_.sub(p).normalize().dot(fwd), -1, 1)) + (hasJob(t) && !t.job ? 0.03 : 0)
      const reach = Math.atan2(t.r ?? 0.7, d)
      if (off - reach < score) {
        score = off - reach
        best = t
      }
    }
    return best
  }
  private guns(p: Vector3, fwd: Vector3) {
    const { air, me, kept } = this
    const t = this.sight(p, fwd, 95, 62, 0.19)
    this.marked = t
    const on = air.stage.keys.down('Space') || air.pilot.held || this.trigger
    if (!on || air.time < me.gunAt) {
      return
    }
    me.gunAt = air.time + (this.seat ? 0.075 : 0.1)
    const dir = u_.copy(fwd)
    if (t) {
      const d = t.p.distanceTo(p)
      w_.copy(t.p)
      if (t.vel) {
        w_.addScaledVector(t.vel, d / 95)
      }
      w_.sub(p).normalize()
      const off = Math.acos(clamp(w_.dot(fwd), -1, 1))
      dir.lerp(w_, clamp(1.35 - off / 0.17)).normalize()
    }
    dir.x += (Math.random() - 0.5) * 0.012
    dir.y += (Math.random() - 0.5) * 0.012
    dir.z += (Math.random() - 0.5) * 0.012
    dir.normalize()
    const power = 1.5 * KINDS[me.kind].guns * (1 + 0.28 * kept.tune.carbide)
    if (this.seat) {
      const b = w_
        .crossVectors(fwd, Z)
        .normalize()
        .multiplyScalar(me.gunSide++ % 2 !== 0 ? 0.28 : -0.28)
        .add(p)
        .addScaledVector(fwd, 1.2)
      this.bullets.push({
        p: b.clone(),
        v: dir.clone().multiplyScalar(95),
        life: 0.95,
        foe: false,
        dmg: 2.6,
        shell: false,
        by: null,
      })
      air.fx.glow(b, { x: 0, y: 0, z: 0 }, '#ffcf7a', 0.6, 0.05, 3)
      air.tones.gun(true)
    } else {
      this.shoot(me, dir, false, power)
    }
  }
  /** For a bot. */
  trigger = false
  fire() {
    const { air, me, kept } = this
    if (air.time < this.specialAt || this.down > 0 || this.seat) {
      return false
    }
    const s = kept.special
    const foes = [...this.prizes()]
      .filter((t) => !(isToy(t) && !t.job))
      .filter((t) => t.p.distanceTo(me.p) < 60 && v_.subVectors(t.p, me.p).normalize().dot(me.body.fwd) > 0.3)
      .sort((a, b) => a.p.distanceTo(me.p) - b.p.distanceTo(me.p))
    this.specialAt = air.time + SPECIALS[s].wait
    if (s === 'rockets') {
      air.tones.rocket()
      for (let i = 0; i < 3; i++) {
        this.rockets.push({
          p: me.p.clone().addScaledVector(me.body.right, (i - 1) * 0.5),
          v: me.vel
            .clone()
            .addScaledVector(me.body.right, (i - 1) * 9)
            .addScaledVector(me.body.up, i === 1 ? 5 : -2),
          to: foes[i % Math.max(1, foes.length)] ?? null,
          life: 2.6,
          foe: false,
          dmg: 15 * (1 + 0.28 * kept.tune.carbide),
        })
      }
    } else if (s === 'coil') {
      air.tones.zap()
      let from = me.p.clone()
      for (const t of foes.filter((q) => q.p.distanceTo(me.p) < 26).slice(0, 4)) {
        this.arc(from, t.p)
        this.damage(t, 20 * (1 + 0.28 * kept.tune.carbide))
        if (t instanceof Wing) {
          t.lost = 3
        }
        from = t.p.clone()
      }
      if (foes.length === 0) {
        this.arc(me.p, v_.copy(me.p).addScaledVector(me.body.fwd, 9).clone())
      }
    } else {
      air.tones.boom(0.4)
      for (let i = 0; i < 22; i++) {
        v_.copy(me.body.fwd)
          .add(w_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.34))
          .normalize()
        this.bullets.push({
          p: me.p.clone().addScaledVector(me.body.fwd, 1),
          v: v_.clone().multiplyScalar(52 + Math.random() * 20),
          life: 0.62,
          foe: false,
          dmg: 3.2 * (1 + 0.28 * kept.tune.carbide),
          shell: false,
          by: me,
        })
        air.fx.leaf(me.p, { x: v_.x * 26, y: v_.y * 26, z: v_.z * 26 }, '#d8dee4', 0.16, 0.9, 3)
      }
      // And whatever was on its way here gets tangled up in it.
      this.bullets = this.bullets.filter((b) => !b.foe || b.p.distanceTo(me.p) > 18)
      this.rockets = this.rockets.filter((b) => !b.foe || b.p.distanceTo(me.p) > 24)
    }
    return true
  }
  private arc(a: Vector3, b: Vector3) {
    const n = 9
    const p = a.clone()
    for (let i = 1; i <= n; i++) {
      const q = w_
        .copy(a)
        .lerp(b, i / n)
        .add(u_.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(i < n ? 1.5 : 0))
        .clone()
      this.air.fx.spark(p, { x: (q.x - p.x) * 1, y: q.y - p.y, z: q.z - p.z }, '#9fd4ff', 0.16, 0.22, 1, 0, 6)
      p.copy(q)
      this.air.fx.glow(p, { x: 0, y: 0, z: 0 }, '#7fc0ff', 0.8, 0.2, 2.5)
    }
  }
  /** Something of theirs was hit. */
  private damage(t: Target, n: number) {
    const { air } = this
    this.hits++
    if (!('bob' in t)) {
      this.sight_('hit')
    }
    if (t instanceof Wing) {
      if (Math.random() < 0.5) {
        this.pieces(t, 2)
      }
      t.hurt(n)
      return
    }
    if (isBit(t)) {
      const b = t
      b.hp -= n
      b.hitAt = air.time
      if (b.hp <= 0 && b.alive) {
        b.ship.lose(b)
        this.reward(b.kind === 'engine' ? 60 : 40, b.p)
        this.gas = Math.min(1, this.gas + 0.12)
      }
      return
    }
    if (isDrone(t)) {
      const d = t
      d.hp -= n
      if (d.hp <= 0) {
        d.alive = false
        air.fx.boom(d.p, 1)
        air.tones.boom(0.4)
        this.reward(15, d.p)
      }
      return
    }
    if (!isToy(t)) {
      return
    }
    const y = t
    y.alive = false
    y.back = 60
    air.tones.snap()
    this.kept.pops++
    for (let i = 0; i < 10; i++) {
      air.fx.leaf(
        y.p,
        { x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 6 },
        y.color,
        0.2,
        0.9,
        5,
      )
    }
    this.reward(y.pay, y.p)
    this.gas = Math.min(1, this.gas + 0.05)
  }
  reward(n: number, p?: Vector3) {
    this.kept.cash += n
    this.kept.earned += n
    this.air.tones.coin()
    this.air.board.bump('tr')
    if (p) {
      for (let i = 0; i < 4; i++) {
        this.air.fx.spark(
          p,
          { x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 6, z: 2 + Math.random() * 3 },
          '#ffd257',
          0.05,
          0.6,
          0.05,
          9,
        )
      }
    }
  }
  crash(w: Wing, by: 'wall' | 'guns') {
    const { air } = this
    if (w === this.me) {
      this.fallen()
      return
    }
    if (!w.alive) {
      return
    }
    w.alive = false
    w.hp = 0
    const near = clamp(1 - w.p.distanceTo(air.stage.camera.position) / 90)
    if (near > 0.2) {
      air.linger(0.12, 0.45)
      this.sight_('kill')
    }
    this.pieces(w, 16)
    if (by === 'wall') {
      w.group.visible = false
      air.fx.boom(w.p, 1.7)
      air.tones.boom(near)
    } else {
      w.dying = 1.3 + Math.random() * 0.9
      air.fx.boom(w.p, 1.1)
      air.tones.boom(near * 0.7)
    }
    if (w.side === 'foe') {
      this.reward(30 + Math.round(w.max), w.p)
      this.gas = Math.min(1, this.gas + 0.25)
      // The pilot is fine. The pilot is always fine.
      this.bail(w)
      if (!w.ace && Math.random() < 0.4) {
        this.say(...LAST[Math.floor(Math.random() * LAST.length)]!)
      }
      if (by === 'wall' && w.p.distanceTo(this.me.p) < 60) {
        air.board.pop('Into the wall', 'It was on the drawing', 'good')
      }
    }
  }
  /** Bits of paint and wing. */
  private pieces(w: Wing, n: number) {
    const [a, b] = w.colors
    for (let i = 0; i < n; i++) {
      this.air.fx.bit(
        w.p,
        {
          x: w.vel.x * 0.5 + (Math.random() - 0.5) * 9,
          y: w.vel.y * 0.5 + (Math.random() - 0.5) * 9,
          z: w.vel.z * 0.5 + (Math.random() - 0.3) * 8,
        },
        i % 3 !== 0 ? a : b,
        0.12 + Math.random() * 0.2,
        1.5,
        7,
      )
    }
  }
  chutes: Array<{ p: Vector3; v: Vector3; t: number }> = []
  /** Out they jump. */
  private bail(w: Wing) {
    if (this.chutes.length > 9) {
      this.chutes.shift()
    }
    this.chutes.push({ p: w.p.clone().add(v_.set(0, 0, 0.6)), v: w.vel.clone().multiplyScalar(0.25).setZ(4), t: 0 })
  }
  private sightFor = 0
  /** The sight jumps when something was hit, and more so when that was the end of it. */
  private sight_(what: 'hit' | 'kill') {
    const s = this.air.board.sight
    if (what === 'hit' && this.air.time < this.sightFor) {
      return
    }
    this.sightFor = this.air.time + (what === 'kill' ? 0.4 : 0.12)
    s.dataset.hit = ''
    // Takes a measure, so that the dataset is new again.
    s.getBoundingClientRect()
    s.dataset.hit = what
  }
  private fallen() {
    const { air, me, kept } = this
    if (this.down > 0) {
      return
    }
    this.down = 1.35
    this.pieces(me, 26)
    this.bail(me)
    kept.downs++
    me.alive = false
    me.group.visible = false
    air.fx.boom(me.p, 2.2)
    air.tones.boom(1)
    air.chase.shake = 1
    if (this.hook?.on) {
      this.hook.on.on = false
      this.hook.on = null
    }
    air.board.pop(
      ['Scrapped', 'Out of tolerance', 'Rework', 'That was a wall', 'Dimension not to scale'][kept.downs % 5]!,
      '',
      'bad',
    )
  }
  private hard: Hoop | null = null
  private falls = 0
  private readonly lastFall = { at: new Vector3(1e6, 0, 0), time: -99 }
  private again() {
    const { air, me } = this
    // Three times down at one ring, and it is let go.
    if (this.hoops[this.next]) {
      const h = this.hoops[this.next]!
      if (h !== this.hard) {
        this.hard = h
        this.falls = 0
      }
      if (++this.falls > 2) {
        this.next++
        air.board.pop('Ring waived', 'Signed: engineering', 'good')
      }
    }
    // In a race from the ring before; else a little back and up.
    const [last, next] = [this.hoops[this.next - 1], this.hoops[this.next]]
    if (last && next) {
      v_.copy(last.p).lerp(next.p, 0.12)
    } else {
      // Twice down in the same hole: up into the open sky above it.
      const stuck = air.time - this.lastFall.time < 16 && this.lastFall.at.distanceTo(me.p) < 30
      this.lastFall.time = air.time
      this.lastFall.at.copy(me.p)
      if (stuck) {
        v_.copy(me.p).setZ(air.world.part.max.z + 14)
      } else {
        v_.copy(me.p).add(w_.set(me.body.fwd.x * -9, me.body.fwd.y * -9, 7))
      }
    }
    // Best of all lined up with the ring, straight back from it as far as there is room.
    const run = next ? Math.min(15, (air.solid.ray(next.p, w_.copy(next.dir).negate(), 17, 0.6)?.d ?? 17) - 1.6) : 0
    const lined = run > 5.5
    if (lined && next) {
      v_.copy(next.p).addScaledVector(next.dir, -run)
    }
    const p = lined ? v_.clone() : air.chart.freeAt(v_, last && next ? 2.2 : 3.2, new Vector3())
    // Facing somewhere with room.
    let [yaw, far] = [me.body.yaw, -1]
    const want = this.aim ? Math.atan2(this.aimed.y - p.y, this.aimed.x - p.x) : me.body.yaw
    // Towards what it is after, if there is room for a breath; else wherever there is.
    const enough = this.aim ? Math.min(12, this.aimed.distanceTo(p) * 0.8) : 40
    for (let i = 0; i < 12 && far < enough; i++) {
      const a = want + (i % 2 !== 0 ? 1 : -1) * Math.ceil(i / 2) * 0.5
      const d = air.solid.ray(p, w_.set(Math.cos(a), Math.sin(a), 0), 40, 0.16)?.d ?? 40
      if (d - i * 2 > far) {
        far = d - i * 2
        yaw = a
      }
    }
    me.hp = me.max = this.health
    me.put(
      p,
      yaw,
      next && last ? clamp(Math.atan2(next.p.z - p.z, Math.hypot(next.p.x - p.x, next.p.y - p.y)), -0.7, 0.7) : 0.1,
    )
    if (lined && next) {
      me.put(p, Math.atan2(next.dir.y, next.dir.x), clamp(Math.asin(clamp(next.dir.z, -1, 1)), -1, 1))
    }
    this.safe = 2.4
    air.pilot.settle()
    air.chase.cut(me.body, LENS)
  }
  private get health() {
    return KINDS[this.me.kind].hp * (1 + 0.25 * this.kept.tune.primer)
  }
  get aimed(): Vector3 {
    const a = this.aim
    return !a ? this.home.p : typeof a.p === 'function' ? a.p() : a.p
  }

  // -------------------------------------------------------------- home

  /** Back on deck. */
  dock() {
    const { air, me } = this
    // Old presses are not for here: who fired a moment ago does not want to take off.
    air.stage.keys.clear()
    this.hang = true
    air.eager = true
    this.down = 0
    me.hp = me.max = this.health
    me.body.engine = KINDS[me.kind].engine
    this.home.hulk.outside(v_.set(-1.6, 0, -2.05), w_)
    me.put(w_.clone(), this.home.yaw)
    me.body.v = 0
    me.place(0)
    this.gas = 1
    this.camera = 0
    this.save()
    air.game.tell()
  }
  launch() {
    const { air, me } = this
    air.stage.keys.clear()
    this.hang = false
    air.raise(0)
    this.launching = 0.9
    this.gas = 1
    this.home.hulk.outside(v_.set(-1.6, 0, -1.5), w_)
    me.put(w_.clone(), this.home.yaw)
    me.body.v = 9
    air.pilot.settle()
    air.eager = false
    air.tones.boost()
    air.chase.cut(me.body, LENS)
    if ((this.kept.done.shake ?? 0) === 0 && !this.first) {
      this.hint('Into the ring', 6)
    }
    this.first = false
    air.game.tell()
  }
  sit(id: PlaneId) {
    if (!this.kept.own.includes(id)) {
      return false
    }
    this.kept.plane = id
    this.me.end()
    this.me = new Wing(this, id, 'me')
    if (this.hang) {
      this.dock()
    }
    return true
  }
  /** Into another one, in the air. Yours to keep only when the job is done. */
  swap(id: PlaneId) {
    const { me } = this
    const { p, yaw, pitch, v } = me.body
    const at = p.clone()
    me.end()
    this.me = new Wing(this, id, 'me')
    this.me.put(at, yaw, pitch)
    this.me.body.v = v
    this.me.hp = this.me.max = this.health
    this.safe = 2
  }
  buyPlane(id: PlaneId) {
    const { kept, air } = this
    if (kept.own.includes(id)) {
      this.sit(id)
      air.tones.click()
      air.game.tell()
      return
    }
    const { price } = KINDS[id]
    if (price === 0 || kept.cash < price) {
      air.tones.no()
      return
    }
    kept.cash -= price
    kept.own.push(id)
    air.tones.fanfare()
    this.sit(id)
    air.game.tell()
  }
  buySpecial(id: Special) {
    const { kept, air } = this
    if (!kept.specials.includes(id)) {
      if (kept.cash < SPECIALS[id].price) {
        air.tones.no()
        return
      }
      kept.cash -= SPECIALS[id].price
      kept.specials.push(id)
      air.tones.coin()
    } else {
      air.tones.click()
    }
    kept.special = id
    this.save()
    air.game.tell()
  }
  buyTune(id: Tune) {
    const { kept, air } = this
    const price = TUNES[id].price[kept.tune[id]] ?? 0
    if (price === 0 || kept.cash < price) {
      air.tones.no()
      return
    }
    kept.cash -= price
    kept.tune[id]++
    air.tones.coin()
    air.tones.snap()
    this.me.hp = this.me.max = this.health
    this.save()
    air.game.tell()
  }

  // -------------------------------------------------------------- every frame

  private built = false
  frame(real: number) {
    const { air, me, kept } = this
    const { keys } = air.stage
    if (!this.built) {
      for (const t = performance.now(); performance.now() - t < (this.ready ? spare(4) : 14);) {
        if (this.setup.next().done) {
          this.built = true
          break
        }
      }
    }
    if (!this.ready) {
      air.game.target.copy(air.world.part.center)
      return
    }
    const dt = air.pass(real)
    air.pilot.update(real)
    if (keys.hit('KeyI')) {
      air.pilot.turnOver()
      air.board.pop(air.pilot.flip ? 'Up is down' : 'Up is up')
    }
    if (keys.hit('KeyL')) {
      air.pilot.lock()
    }
    air.pilot.hide(!this.hang)
    if (this.hang) {
      this.inHangar(real)
      this.ambient(dt)
      this.scene(dt)
      this.hud()
      return
    }
    kept.secs += dt
    if (keys.hit('KeyH') && !this.job) {
      this.dock()
      air.tones.click()
      return
    }
    if (keys.hit('KeyR')) {
      if (this.job) {
        const j = this.job
        this.clean()
        this.start(j)
      } else if (this.tried) {
        this.start(this.tried)
      }
    }
    if (this.hintFor > 0 && (this.hintFor -= real) <= 0) {
      air.board.hint('')
    }
    if ((this.chainFor -= dt) < 0) {
      this.chain = 0
    }

    if (this.seat) {
      this.inSeat(dt, real)
    } else if (this.down > 0) {
      this.down -= real
      air.chase.show(real)
      if (this.down <= 0) {
        this.again()
        if (!this.job) {
          this.offer()
        }
      }
    } else {
      this.fly(dt, real)
    }
    this.meAsTarget.p.copy(me.p)
    must(this.meAsTarget.vel, 'vel').copy(me.vel)

    this.watch(dt)
    for (const w of this.others) {
      w.think(dt)
    }
    const eye = this.seat ? null : this.prey
    for (const s of this.ships) {
      s.update(dt, s.foe ? eye : null, (a, b, c, d) => this.shell(a, b, c, d))
      if (s.sinking > 7) {
        s.group.visible = false
      }
    }
    this.fliers(dt)
    this.ambient(dt)
    if (this.run) {
      this.dt = dt
      if (this.clock !== null) {
        this.clock -= dt
      }
      const r = this.run.next()
      if (r.done) {
        this.finish(r.value)
      }
    } else if (this.down <= 0) {
      for (const o of this.offers) {
        if (o.at.distanceTo(me.p) < 5) {
          this.start(o.job)
          break
        }
      }
      // Home through the back door.
      if (this.launching <= 0) {
        this.home.hulk.inside(me.p, v_)
        if (Math.abs(v_.x) < 2.6 && Math.abs(v_.y) < 1.45 && v_.z < -0.1 && v_.z > -2.45) {
          air.tones.clank()
          this.dock()
          return
        }
      }
    }
    this.launching -= dt
    this.pass(dt)
    this.scene(dt)
    this.hud()
    if (this.seat) {
      return
    }
    air.game.target.copy(me.p)
    air.game.pin = me.p
    air.game.reach = 1.7
  }
  /** Of the frame, for jobs. */
  dt = 0
  private readonly stick: Stick = { x: 0, y: 0 }
  private fly(dt: number, real: number) {
    const { air, me } = this
    const { keys } = air.stage
    const b = me.body
    this.safe = Math.max(0, this.safe - dt)
    me.group.visible = this.safe <= 0 || Math.floor(this.safe * 9) % 2 === 0
    // Boost costs coolant.
    const want = keys.down('ShiftLeft', 'ShiftRight') || this.hurry
    if (want && !b.boosting && this.gas > 0.12) {
      air.tones.boost()
      b.boosting = true
    } else if (!want || this.gas <= 0) {
      b.boosting = false
    }
    this.gas = clamp(this.gas + dt * (b.boosting ? -0.24 / (1 + 0.3 * this.kept.tune.coolant) : 0.045), 0, 1)
    b.braking = keys.down('KeyX') || this.slow
    if (keys.hit('KeyQ')) {
      this.trick(air.pilot.x, air.pilot.y)
    }
    if (keys.hit('KeyE')) {
      if (this.fire()) {
        this.hintFor = Math.min(this.hintFor, 0.1)
      } else {
        air.tones.no()
      }
    }
    air.pilot.click()
    this.stick.x = air.pilot.x
    this.stick.y = air.pilot.y
    if (this.launching > 0) {
      b.help = 0
      b.v = Math.max(b.v, 9 + (0.9 - this.launching) * 12)
      this.stick.x *= 0.1
      this.stick.y *= 0.1
    } else {
      b.help = 1
    }
    if (air.pilot.bot === null || air.pilot.bot.soft === true) {
      this.lean()
    }
    if (this.hook?.on) {
      b.v = Math.min(b.v, b.engine.cruise * 0.92)
    }
    // Beyond the edge of the drawing there is nothing: round we go.
    const { chart, world } = air
    const { min, max } = world.part
    const out = Math.max(min.x - b.p.x, b.p.x - max.x, min.y - b.p.y, b.p.y - max.y) - 30
    if (out > 0 || b.p.z > world.part.max.z + 62) {
      const s = clamp(out / 14, 0, 1)
      const a = Math.atan2(chart.middle.y - b.p.y, chart.middle.x - b.p.x)
      const t = Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw))
      this.stick.x = mix(this.stick.x, clamp(-t * 1.5, -1, 1), s)
      if (b.p.z > world.part.max.z + 62) {
        this.stick.y = -0.5
      }
      if (out > 0 && air.time - this.warned > 8) {
        this.warned = air.time
        this.say('Dot', 'Nothing out there. Not even on the drawing.')
      }
    }
    if (b.p.z < world.part.min.z - 16) {
      this.stick.y = Math.max(this.stick.y, 0.8)
    }
    for (let t = dt; t > 1e-5; t -= 1 / 120) {
      const h = b.step(Math.min(t, 1 / 120), this.stick)
      if (!h) {
        continue
      }
      if (h.hard && this.safe <= 0) {
        if (this.smack(h)) {
          return
        }
        continue
      }
      if (h.hard) {
        b.put(
          chart.freeAt(v_.copy(b.p).add(w_.set(h.nx * 4, h.ny * 4, h.nz * 4 + 1)), 2, new Vector3()),
          Math.atan2(h.ny, h.nx !== 0 ? h.nx : 1e-3),
          0.2,
        )
        continue
      }
      for (let i = 0; i < 3; i++) {
        air.fx.spark(
          v_.set(b.p.x - h.nx * 0.35, b.p.y - h.ny * 0.35, b.p.z - h.nz * 0.35),
          {
            x: b.fwd.x * b.v * 0.6 + (Math.random() - 0.5) * 7 + h.nx * 3,
            y: b.fwd.y * b.v * 0.6 + (Math.random() - 0.5) * 7 + h.ny * 3,
            z: b.fwd.z * b.v * 0.6 + Math.random() * 5,
          },
          '#ffb45a',
          0.05,
          0.5,
          0.05,
          11,
        )
      }
      if (air.time > this.scrapeAt) {
        this.scrapeAt = air.time + 0.11
        air.tones.scrape(1)
        air.chase.shake = Math.min(1, air.chase.shake + 0.35)
        if (this.safe <= 0) {
          me.hp -= 2.2
          me.hitAt = air.time
          if (me.hp <= 0) {
            this.fallen()
            return
          }
        }
      }
    }
    // Paint dries by itself, if you leave it alone.
    if (air.time - me.hitAt > 5) {
      me.hp = Math.min(me.max, me.hp + dt * 9)
    }
    me.vel.copy(b.fwd).multiplyScalar(b.v)
    me.place(dt)
    this.guns(me.p, b.fwd)
    air.crowd.update(dt, me.p, b.v, b.close)
    const speed = clamp((b.v - b.engine.slow) / (b.engine.top - b.engine.slow), 0, 1.3)
    const tight = clamp(1 - b.close / 2.2)
    air.tones.engine(speed, Math.abs(this.stick.x), KINDS[me.kind].sound)
    air.tones.air(b.v / 24, tight)
    if (tight > 0.35) {
      air.chase.shake = Math.max(air.chase.shake, tight * 0.32 * speed + 0.1)
      // Close along something fills the tank, and it shows.
      this.gas = Math.min(1, this.gas + dt * 0.35 * tight)
      if (Math.random() < real * 34 * tight) {
        const h = air.solid.near(b.p, 2.4, 0.16)
        if (h) {
          air.fx.leaf(
            v_.set(h.x, h.y, h.z),
            {
              x: b.fwd.x * b.v * 0.4 + h.nx * 2 + (Math.random() - 0.5) * 3,
              y: b.fwd.y * b.v * 0.4 + h.ny * 2 + (Math.random() - 0.5) * 3,
              z: h.nz * 2 + Math.random() * 2,
            },
            DUST[h.what] ?? '#d8d0bf',
            0.07 + Math.random() * 0.07,
            0.9,
            2.5,
          )
        }
      }
      if (tight > 0.5 && this.tightFor <= 0) {
        air.tones.whizz(0.5 + speed * 0.4)
      }
      this.tightFor = 0.7
    } else {
      this.tightFor -= dt
    }
    if (b.boosting) {
      air.chase.shake = Math.max(air.chase.shake, 0.22)
      if (Math.random() < dt * 30 && !me.craft.jets) {
        air.fx.puff(
          v_.copy(b.p).addScaledVector(b.fwd, -0.6),
          { x: b.fwd.x * b.v * 0.3, y: b.fwd.y * b.v * 0.3, z: b.fwd.z * b.v * 0.3 },
          '#cfd6da',
          0.3,
          0.6,
          1.6,
          0,
        )
      }
    }
    // Over the top you see the plane do it, not the world.
    const turn = b.stunt && b.stunt.kind !== 'roll'
    if (turn) {
      if (this.camera === 0) {
        this.held.copy(air.chase.heading)
      }
      this.camera = 1
    } else {
      this.camera = 0
    }
    air.chase.hold = turn ? this.held : null
    air.chase.glance = this.quarry && this.quarry.alive && this.launching === 0 ? this.quarry.p : null
    air.chase.update(real, b, LENS, Math.max(0, speed) * (KINDS[me.kind].sound === 'jet' ? 1.35 : 1))
    this.rope(dt)
  }
  /** Straight into something. That costs a good deal of paint, and the plane comes off it; only the third time in a row is it over. */
  private smack(h: Bump) {
    const { air, me } = this
    const b = me.body
    me.hp -= me.max * (b.boosting ? 0.42 : 0.3)
    me.hitAt = air.time
    air.chase.shake = 1
    air.tones.clank(1)
    air.tones.boom(0.45)
    v_.set(b.p.x - h.nx * 0.3, b.p.y - h.ny * 0.3, b.p.z - h.nz * 0.3)
    air.fx.glow(v_, { x: 0, y: 0, z: 0 }, '#ffd9a0', 3, 0.16, 3)
    for (let i = 0; i < 26; i++) {
      air.fx.spark(
        v_,
        {
          x: h.nx * 7 + (Math.random() - 0.5) * 14,
          y: h.ny * 7 + (Math.random() - 0.5) * 14,
          z: h.nz * 7 + (Math.random() - 0.3) * 12,
        },
        '#ffb45a',
        0.06,
        0.8,
        0.05,
        11,
      )
    }
    this.pieces(me, 7)
    if (me.hp <= 0) {
      this.fallen()
      return true
    }
    b.bounce(h)
    this.safe = 0.35
    air.board.pop(OUCH[this.ouch++ % OUCH.length]!, '', 'bad')
    return false
  }
  private ouch = Math.floor(Math.random() * 6)
  /** Who is being chased: the one that is easiest to get at. */
  quarry: Target | null = null
  /** Seconds that nobody of theirs was to be seen, and the one that was asked to do something about it. */
  private blind = 0
  private star: Wing | null = null
  private starFor = 0
  private watch(dt: number) {
    const { me, air } = this
    const b = me.body
    this.quarry = null
    const unfound = () => this.quarry === null
    if (this.down > 0 || this.seat) {
      return
    }
    let score = 1e9
    let seen = false
    let near: Wing | null = null
    let far = 1e9
    const angle = (p: Vector3) => Math.acos(clamp(v_.subVectors(p, b.p).normalize().dot(b.fwd), -1, 1))
    const look = (t: Target) => {
      const d = t.p.distanceTo(b.p)
      if (d > 85) {
        return
      }
      const s = angle(t.p) * 26 + d * 0.5
      if (s < score) {
        score = s
        this.quarry = t
      }
    }
    for (const w of this.others) {
      if (w.alive && w.side === 'foe') {
        look(w)
        const d = w.p.distanceTo(b.p)
        if (d < far) {
          far = d
          near = w
        }
        if (d < 62 && angle(w.p) < 0.62 && air.solid.sees(b.p, w.p, 0.3)) {
          seen = true
        }
      }
    }
    for (const d of this.drones) {
      if (d.alive) {
        look(d)
      }
    }
    if (this.aim?.kind === 'shoot' && unfound()) {
      this.quarry =
        this.toys.find((t) => t.alive && t.p.distanceTo(this.aimed) < 0.1) ??
        this.ships.flatMap((q) => q.bits).find((q) => q.alive && q.p.distanceTo(this.aimed) < 0.1) ??
        null
    }
    this.blind = seen || !near ? 0 : this.blind + dt
    if (this.star && (!this.star.alive || (this.starFor -= dt) < 0)) {
      this.star = null
    }
    if (!this.star && near && this.blind > (near.ace ? 1.6 : 0.7) && near.mind.do === 'hunt') {
      this.star = near
      this.starFor = 8
      near.lost = 0
    }
    if (this.blind > 2.5 && this.kept.turned < 3 && this.hintFor <= 0 && this.told < 3 && this.air.time > this.toldAt) {
      this.told++
      this.toldAt = this.air.time + 25
      this.hint(how('[Q] turns round', 'Stunt turns round'), 4)
    }
  }
  private against = 0
  private told = 0
  private toldAt = 0
  /** Nobody pays to chase what they cannot see: one of theirs crosses in front of you, and lets itself be hunted for a while. */
  parade(w: Wing, out: Vector3) {
    if (w !== this.star) {
      return 0
    }
    const b = this.me.body
    v_.subVectors(w.p, b.p)
    const along = v_.dot(b.fwd)
    const side = v_.dot(b.right)
    const d = v_.length()
    // Somebody is already on the way round to it: it flies straight on, not too fast, until it is in front of them.
    if (along < d * 0.6 && Math.abs(b.wy) > 0.5 && Math.sign(b.wy) === Math.sign(side) && d < 60) {
      out.copy(w.p).add(w_.set(w.body.fwd.x, w.body.fwd.y, 0).normalize().multiplyScalar(20))
      if (this.air.chart.room(out) < 2) {
        this.air.chart.freeAt(out, 2.4, out)
      }
      out.z += clamp(b.p.z - w.p.z, -6, 6)
      return Math.max(8, b.v * 0.6)
    }
    const on = Math.max(22, along + 14)
    // Out over nothing it bends back towards the part, and whoever is after it with it.
    const { part } = this.air.world
    const [ax, ay] = [b.p.x + Math.cos(b.yaw) * on, b.p.y + Math.sin(b.yaw) * on]
    const lost = clamp((Math.max(part.min.x - ax, ax - part.max.x, part.min.y - ay, ay - part.max.y) + 6) / 14)
    const a = b.yaw + clamp(turnTo(b.yaw, Math.atan2(part.center.y - b.p.y, part.center.x - b.p.x)), -0.7, 0.7) * lost
    const flat = w_.set(Math.cos(a), Math.sin(a), 0)
    out
      .copy(b.p)
      .addScaledVector(flat, on)
      .addScaledVector(b.right, Math.sin(this.air.time * 1.1 + w.id) * 7 + clamp(side, -6, 6) * 0.5)
    out.z = b.p.z + b.fwd.z * on * 0.6 + 1.5 + Math.sin(this.air.time * 0.8 + w.id) * 2.5
    // Down over the roofs, where there is something to fly round: that is where it is fun.
    const roof = this.air.solid.ray(u_.set(out.x, out.y, this.air.world.part.max.z + 60), DOWN, 400, 0.3)
    if (roof && !w.ace) {
      out.z += clamp(roof.z + 5 - out.z, -7, 5)
    }
    if (this.air.chart.room(out) < 2) {
      this.air.chart.freeAt(out, 2.4, out)
    }
    // Up beside you and past, then no faster than you can follow.
    return along < 11
      ? Math.max(b.v * 1.55, 17)
      : along > 30
        ? b.v * 0.66
        : b.v * mix(1.02, 0.8, clamp((along - 11) / 17))
  }
  /** A little help from the plane: it leans towards who is being chased, unless somebody wants to go elsewhere. */
  private lean() {
    const t = this.quarry
    const b = this.me.body
    b.grip = 1
    if (b.stunt || this.launching > 0) {
      return
    }
    // Round and round something that is inside the turning circle: nobody likes that. It turns as tight as it takes.
    if (this.aim && this.aim.kind !== 'shoot') {
      const d = v_.subVectors(this.aimed, b.p).length()
      const e = Math.acos(clamp(v_.dot(b.fwd) / (d !== 0 ? d : 1), -1, 1))
      if (d < 34 && e > 0.5) {
        b.grip = 1 + 0.75 * clamp((e - 0.5) * 2) * clamp((34 - d) / 14)
      }
    }
    // Through the gap first, if that is where it goes.
    const sure =
      this.aim?.kind === 'fly' ? (this.zones.find((z) => z.at.distanceToSquared(this.aimed) < 300) ?? null) : null
    const f = needle(this.zones, b.p, b.fwd, 2.2 + b.v * 0.3, v_, sure)
    if (f > 0.05) {
      v_.sub(b.p)
      const x = clamp(-turnTo(b.yaw, Math.atan2(v_.y, v_.x)) * 3.2, -1, 1)
      const y = clamp((Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - b.pitch) * 3.2, -1, 1)
      const s = this.stick
      const k = f * (sure ? 0.8 : 0.6) * (Math.hypot(s.x, s.y) > 0.5 && s.x * x + s.y * y < -0.1 ? 0.15 : 1)
      s.x = mix(s.x, x, k)
      s.y = mix(s.y, y, k)
      // On the line the walls do not push.
      b.help = 1 - k * 0.8
      if (k > 0.3) {
        return
      }
    }
    const goal = this.aim
      ? this.aim.kind === 'fly'
        ? this.aimed
        : null
      : this.job
        ? null
        : this.offers.find((o) => v_.subVectors(o.at, b.p).length() < 70 && v_.normalize().dot(b.fwd) > 0.75)?.at
    if (goal && b.ahead > 7) {
      v_.subVectors(goal, b.p)
      const d = v_.length()
      const e = Math.acos(clamp(v_.dot(b.fwd) / (d !== 0 ? d : 1), -1, 1))
      const x = clamp(-turnTo(b.yaw, Math.atan2(v_.y, v_.x)) * 2.6, -1, 1)
      const y = clamp((Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - b.pitch) * 2.8, -1, 1)
      const s = this.stick
      const k =
        0.55 *
        (1 - smooth(0.8, 1.6, e)) *
        clamp((60 - d) / 20) *
        (Math.hypot(s.x, s.y) > 0.5 && s.x * x + s.y * y < -0.1 ? 0.15 : 1)
      s.x = mix(s.x, x, k)
      s.y = mix(s.y, y, k)
      if (k > 0.1) {
        return
      }
    }
    if (!t || b.ahead < 7) {
      return
    }
    const d = t.p.distanceTo(b.p)
    v_.copy(t.p)
    if (t.vel) {
      v_.addScaledVector(t.vel, Math.min(0.5, d / 95))
    }
    v_.sub(b.p)
    const e = Math.acos(clamp(w_.copy(v_).normalize().dot(b.fwd), -1, 1))
    let k = 0.72 * (1 - smooth(0.85, 1.8, e)) * clamp((75 - d) / 25)
    if (k < 0.01) {
      return
    }
    const x = clamp(-turnTo(b.yaw, Math.atan2(v_.y, v_.x)) * 2.4, -1, 1)
    const y = clamp((Math.atan2(v_.z, Math.hypot(v_.x, v_.y)) - b.pitch) * 2.6, -1, 1)
    const s = this.stick
    // Pointed firmly somewhere else: then that is where it goes.
    // But only if they keep at it: a hand that went too far and comes back does not mean it.
    this.against = s.x * x + s.y * y < -0.12 ? this.against + this.dt : Math.max(0, this.against - this.dt * 2)
    if (this.against > 0.55) {
      k *= 0.12
    }
    s.x = mix(s.x, x, k)
    s.y = mix(s.y, y, k)
  }
  private warned = -99
  private tightFor = 0
  hurry = false
  slow = false
  trick(x: number, y: number) {
    const { air, me } = this
    const b = me.body
    const q = this.quarry
    const behind = !!q && v_.subVectors(q.p, b.p).normalize().dot(b.fwd) < -0.1
    // Behind you, and nothing over you: half a loop, and there they are.
    const back =
      behind && Math.abs(y) < 0.75 && !air.solid.ray(b.p, v_.set(b.fwd.x * 0.3, b.fwd.y * 0.3, 1).normalize(), 17, 0.16)
    if (back) {
      this.kept.turned++
    }
    const kind = back
      ? 'immelmann'
      : Math.abs(x) > Math.abs(y) || (Math.abs(x) < 0.3 && Math.abs(y) < 0.3)
        ? 'roll'
        : y > 0
          ? air.stage.keys.down('ShiftLeft', 'ShiftRight') || y > 0.75
            ? 'immelmann'
            : 'loop'
          : 'split'
    if (kind === 'split' && (air.solid.ray(b.p, v_.set(0, 0, -1), 16, 0.16) || b.p.z < air.world.part.min.z)) {
      air.board.pop('Too low for that')
      return false
    }
    if (!b.trick(kind, x !== 0 ? x : 1)) {
      return false
    }
    air.tones.whizz(1.3)
    this.tricks++
    this.gas = Math.min(1, this.gas + 0.14)
    // Whoever sat behind you now sits somewhere else.
    for (const w of this.others) {
      if (w.side === 'foe' && w.alive && w.p.distanceTo(b.p) < 26) {
        w.lost = w.ace ? 1.2 : 2.4
        w.breakOff(b.p)
      }
    }
    for (const r of this.rockets) {
      if (r.foe) {
        r.to = null
      }
    }
    return true
  }
  /** The magnet on its rope. */
  private rope(dt: number) {
    const h = this.hook
    if (!h) {
      return
    }
    const { me, air } = this
    const from = v_.copy(me.p).addScaledVector(me.body.up, -0.3)
    const long = 2.3
    h.v.z -= 14 * dt
    h.v.multiplyScalar(Math.exp(-1.1 * dt))
    h.p.addScaledVector(h.v, dt)
    w_.subVectors(h.p, from)
    const l = w_.length()
    if (l > long) {
      w_.multiplyScalar(long / l)
      h.p.copy(from).add(w_)
      const d = w_.normalize().dot(h.v) - w_.dot(me.vel)
      if (d > 0) {
        h.v.addScaledVector(w_, -d)
      }
      h.v.lerp(me.vel, Math.min(1, dt * 6))
    }
    air.solid.push(h.p, 0.25, 0.16)
    if (h.on) {
      h.on.p.copy(h.p)
      h.on.p.z -= 0.45
      h.on.v.copy(h.v)
    } else {
      for (const c of this.crates) {
        if (!c.on && !c.done && c.p.distanceTo(h.p) < 2.1) {
          h.on = c
          c.on = true
          air.tones.magnet(true)
          air.tones.clank()
          air.fx.glow(h.p, { x: 0, y: 0, z: 0 }, '#9fd4ff', 2, 0.3, 3)
          break
        }
      }
    }
  }
  private inSeat(dt: number, real: number) {
    const { air } = this
    const s = must(this.seat, 'seat')
    const { pilot } = air
    // The pointer is where it shoots; the keys turn it.
    // Forward and to both sides; behind it is the airship.
    s.yaw = s.ship.yaw + clamp(turnTo(s.ship.yaw, s.yaw - pilot.x * 2 * dt), -1.75, 1.75)
    s.pitch = clamp(s.pitch + pilot.y * 1.5 * dt, -0.7, 0.9)
    const at = s.ship.hulk.outside(s.at, v_).clone()
    const fwd = new Vector3(Math.cos(s.yaw) * Math.cos(s.pitch), Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch))
    pilot.click()
    this.guns(at, fwd)
    const c = air.stage.camera
    c.up.set(0, 0, 1)
    c.position.copy(at).addScaledVector(fwd, -1.5)
    c.position.z += 0.62
    const k = air.chase.shake ** 2 * 0.1
    air.chase.shake = Math.max(0, air.chase.shake - real * 2)
    c.position.x += Math.sin(air.time * 61) * k
    c.position.z += Math.sin(air.time * 53) * k
    c.lookAt(w_.copy(at).addScaledVector(fwd, 20))
    if (Math.abs(c.fov - 62) > 0.1) {
      c.fov = 62
      c.updateProjectionMatrix()
    }
    c.updateMatrixWorld()
    this.gunner?.position.copy(at)
    this.gunner?.quaternion.setFromUnitVectors(X, fwd)
    air.tones.engine(0, 0, 'heavy', 0.3)
    air.tones.air(0.2, 0)
    air.game.target.copy(at).addScaledVector(fwd, 24)
    air.game.pin = this.gunnerAt.copy(at).addScaledVector(fwd, 34)
    air.game.reach = 1.6
  }
  gunnerAt = new Vector3()
  gunner: ReturnType<Air['mesh']> | null = null
  /** Puts you behind a gun. */
  man(ship: Airship, at: Vector3) {
    const { air, me } = this
    this.seat = { ship, at, yaw: ship.yaw, pitch: 0 }
    me.group.visible = false
    this.gunner ??= air.mesh(H.nest())
    air.stuff.add(this.gunner)
    this.gunner.visible = true
  }
  private inHangar(real: number) {
    const { air, me } = this
    const { keys } = air.stage
    this.camera += real
    const c = air.stage.camera
    this.home.hulk.outside(
      v_.set(1.35 + Math.sin(this.camera * 0.22) * 0.3, 0.95 + Math.cos(this.camera * 0.17) * 0.25, -1.25),
      w_,
    )
    c.up.set(0, 0, 1)
    c.position.lerp(w_, this.camera < 0.05 ? 1 : 0.2)
    this.home.hulk.outside(v_.set(-1.6, 0, -1.95), w_)
    c.lookAt(w_)
    c.fov = 46
    air.raise(0.27)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    this.home.update(real, null, () => {})
    this.home.hulk.outside(v_.set(-1.6, 0, -2.05), w_)
    me.body.p.copy(w_)
    me.place(real * 0.3)
    air.tones.engine(0, 0, KINDS[me.kind].sound, 0.35)
    air.tones.air(0.12, 0)
    air.pilot.click()
    air.game.target.copy(me.p)
    air.game.pin = null
    if (!this.first && (keys.hit('Space') || keys.hit('Enter'))) {
      this.launch()
    }
  }

  // -------------------------------------------------------------- what flies by itself

  private near(a: Vector3, b: Vector3, p: Vector3, r: number) {
    v_.subVectors(b, a)
    const l = v_.lengthSq()
    const t = l !== 0 ? clamp(w_.subVectors(p, a).dot(v_) / l) : 0
    return w_.copy(a).addScaledVector(v_, t).distanceTo(p) < r
  }
  private fliers(dt: number) {
    const { air, me } = this
    const { fx } = air
    const from = new Vector3()
    fx.shots.begin()
    for (const b of this.bullets) {
      from.copy(b.p)
      b.p.addScaledVector(b.v, dt)
      b.life -= dt
      const step = b.v.length() * dt
      const wall = air.solid.ray(from, u_.copy(b.v).normalize(), step, 0.2)
      if (wall) {
        b.p.set(wall.x, wall.y, wall.z)
      }
      if (b.foe) {
        if (!this.seat && this.down <= 0 && this.safe <= 0 && this.near(from, b.p, me.p, me.body.stunt ? 0.35 : 0.62)) {
          b.life = 0
          me.hp -= b.dmg * (b.shell ? 5.5 : 4)
          me.hitAt = air.time
          air.tones.clank(0.8)
          air.chase.shake = Math.min(1, air.chase.shake + 0.4)
          fx.boom(b.p, 0.35)
          if (me.hp <= 0) {
            this.fallen()
          }
          continue
        }
        for (const f of this.friends) {
          if (f.alive && this.near(from, b.p, f.p, f.r ?? 1)) {
            b.life = 0
            f.hurt(b.dmg * this.mercy)
            fx.boom(b.p, 0.35)
            break
          }
        }
      } else {
        let hit: Target | null = null
        for (const t of this.prizes()) {
          if (this.near(from, b.p, t.p, (t.r ?? 0.7) + 0.35)) {
            hit = t
            break
          }
        }
        if (hit) {
          b.life = 0
          for (let i = 0; i < 4; i++) {
            fx.spark(
              b.p,
              { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 9, z: (Math.random() - 0.5) * 9 },
              '#ffd08a',
              0.05,
              0.3,
              0.05,
              6,
            )
          }
          if (!('bob' in hit)) {
            air.tones.tick(0.7)
          }
          this.damage(hit, b.dmg)
          continue
        }
      }
      if (wall) {
        b.life = 0
        for (let i = 0; i < 3; i++) {
          fx.spark(
            b.p,
            {
              x: wall.nx * 4 + (Math.random() - 0.5) * 6,
              y: wall.ny * 4 + (Math.random() - 0.5) * 6,
              z: wall.nz * 4 + (Math.random() - 0.5) * 6,
            },
            '#ffb45a',
            0.04,
            0.3,
            0.05,
            10,
          )
        }
        if (!(b.by instanceof Airship)) {
          fx.puff(b.p, { x: wall.nx, y: wall.ny, z: wall.nz }, '#9a938c', 0.25, 0.5, 1.4)
        }
        continue
      }
      if (b.foe && !this.seat && this.down <= 0 && b.p.distanceTo(me.p) < 2.6 && b.by2 !== true) {
        b.by2 = true
        air.tones.whizz(0.6)
      }
      if (b.life > 0) {
        fx.shots.put(
          b.p,
          u_.copy(b.v).multiplyScalar(b.shell ? 0.05 : 0.034),
          b.shell ? 0.3 : 0.12,
          b.foe ? (b.shell ? SHELL : THEIRS) : MINE,
        )
      }
    }
    fx.shots.end()
    if (this.bullets.length !== 0) {
      this.bullets = this.bullets.filter((b) => b.life > 0)
    }
    for (const r of this.rockets) {
      r.life -= dt
      if (r.to?.alive === true) {
        v_.subVectors(r.to.p, r.p)
        const d = v_.length()
        v_.multiplyScalar((r.foe ? 26 : 46) / (d !== 0 ? d : 1))
        r.v.lerp(v_, Math.min(1, dt * (r.foe ? 1.6 : 4.2 + (2.6 - r.life) * 3)))
        if (d < 1.2 + (r.to.r ?? 0.5)) {
          r.life = 0
          fx.boom(r.p, 1.1)
          air.tones.boom(0.5)
          if (r.foe) {
            if (r.to === this.meAsTarget) {
              me.hp -= 22
              me.hitAt = air.time
              if (me.hp <= 0) {
                this.fallen()
              }
            }
          } else {
            this.damage(r.to, r.dmg)
          }
        }
      } else {
        r.v.multiplyScalar(1 + dt * 0.4)
      }
      r.p.addScaledVector(r.v, dt)
      if (air.solid.near(r.p, 0.2, 0.2)) {
        r.life = 0
        fx.boom(r.p, 0.9)
      }
      fx.puff(r.p, { x: 0, y: 0, z: 0 }, '#e8e4dc', 0.22, 0.8, 1.6, 0.2)
      fx.glow(r.p, { x: r.v.x, y: r.v.y, z: r.v.z }, '#ffb04a', 0.5, 0.05, 3)
    }
    if (this.rockets.length !== 0) {
      this.rockets = this.rockets.filter((r) => r.life > 0)
    }
    for (const d of this.drones) {
      if (!d.alive) {
        continue
      }
      const t = d.aim()
      d.spin += dt * 3
      if (t) {
        v_.subVectors(t.p, d.p)
        const l = v_.length()
        v_.multiplyScalar(d.speed / (l !== 0 ? l : 1))
        d.v.lerp(v_, Math.min(1, dt * 1.6))
        if (l < (t.r ?? 1) + 0.9) {
          d.alive = false
          fx.boom(d.p, 1.3)
          air.tones.boom(0.6)
          if (t === this.meAsTarget) {
            me.hp -= 16
            me.hitAt = air.time
            air.chase.shake = 1
            if (me.hp <= 0) {
              this.fallen()
            }
          } else {
            if (isFriend(t)) {
              t.hurt(d.hurts)
            }
          }
        }
      }
      const h = air.solid.near(d.p, 2, 0.3)
      if (h) {
        d.v.add(v_.set(h.nx, h.ny, h.nz).multiplyScalar(dt * 30 * (2 - h.d)))
      }
      d.p.addScaledVector(d.v, dt)
      if (!this.seat && this.down <= 0 && this.safe <= 0 && d.alive && d.p.distanceTo(me.p) < 1.1) {
        d.alive = false
        fx.boom(d.p, 1.2)
        air.tones.boom(0.7)
        me.hp -= 14
        me.hitAt = air.time
        if (me.hp <= 0) {
          this.fallen()
        }
      }
    }
  }
  /** The narrow places, and everything else one can slip through. */
  private pass(dt: number) {
    const { air, me, kept } = this
    if (this.down > 0 || this.seat) {
      return
    }
    for (const z of this.zones) {
      if (air.time - z.last < 6 || z.at.distanceTo(me.p) > z.r + 0.75) {
        continue
      }
      z.last = air.time
      this.through?.(z)
      this.gas = Math.min(1, this.gas + 0.4)
      const v = me.body.v
      const [had, has] = [medal(kept.best[z.name] ?? 0), medal(v)]
      kept.best[z.name] = Math.max(kept.best[z.name] ?? 0, v)
      let more = 0
      for (let i = had; i < has; i++) {
        more += MEDALS[i]!.pay
      }
      if (kept.zones.includes(z.name)) {
        this.reward(20 + more)
        if (has > had) {
          air.board.pop(z.name, `${MEDALS[has - 1]!.name}: ${kmh(v)}. ${money(20 + more)}`, 'big good')
          air.tones.fanfare(has > 2)
          air.linger(0.3, 0.4)
          this.snap(z.name)
          this.save()
        } else {
          air.board.pop(z.name, kmh(v))
          air.tones.slip(0.5)
        }
        continue
      }
      kept.zones.push(z.name)
      this.reward(z.pay + more)
      air.board.pop(
        z.name,
        `${z.size}. ${has !== 0 ? `${MEDALS[has - 1]!.name}, ` : ''}${money(z.pay + more)}`,
        'big good',
      )
      air.tones.slip(1)
      air.tones.snap()
      air.linger(0.45, 0.35)
      this.snap(z.name)
      if (kept.zones.length === 1) {
        air.news('Pilot flies through it. "It said THRU on the drawing"')
      }
      if (kept.zones.length === this.zones.length) {
        air.news(`Every gap in town flown through. Inspectors now count ${this.zones.length} fewer worries`)
        this.reward(2500)
        air.board.pop('Every danger zone', money(2500), 'big good')
        air.tones.fanfare(true)
      }
      this.save()
    }
    const s = this.squeeze.update(dt, me.body)
    // The own hangar does not count.
    if (s && me.p.distanceTo(this.home.hulk.outside(v_.set(0, 0, 0), w_)) > 16) {
      const [name, k] = fit(s.w / 5)
      this.chain++
      this.chainFor = 6
      this.gas = Math.min(1, this.gas + 0.05 * k)
      if (k > 1) {
        this.reward(k * 2 * this.chain)
        air.board.pop(name, this.chain > 1 ? `×${this.chain}` : '')
        air.tones.slip(k / 6)
      }
    }
  }
  /** A job wants to know. */
  through: ((z: Zone) => void) | null = null
  /** A picture for the scrapbook: of the very moment, as it is on the screen. */
  private snap(name: string) {
    const { el } = this.air.stage
    requestAnimationFrame(() => {
      try {
        const c = Object.assign(document.createElement('canvas'), { width: 216, height: 135 })
        must(c.getContext('2d')).drawImage(el, 0, 0, 216, 135)
        this.kept.shots[name] = c.toDataURL('image/jpeg', 0.6)
        this.save()
      } catch {
        /* no picture then */
      }
    })
    const f = document.createElement('div')
    f.className = 'fly-flash'
    this.air.board.root.append(f)
    setTimeout(() => f.remove(), 500)
  }
  private ambient(dt: number) {
    for (const c of this.chutes) {
      c.t += dt
      c.v.x *= Math.exp(-1.4 * dt)
      c.v.y *= Math.exp(-1.4 * dt)
      c.v.z += ((c.t < 0.4 ? c.v.z : -1.5) - c.v.z) * Math.min(1, dt * 2.6)
      c.p.addScaledVector(c.v, dt)
    }
    if (this.chutes.length !== 0) {
      this.chutes = this.chutes.filter(
        (c) => c.t < 16 && (c.t < 1 || !this.air.solid.near(v_.copy(c.p).setZ(c.p.z - 0.9), 0.35, 0.3)),
      )
    }
    for (const t of this.toys) {
      if (!t.alive && !t.job && (t.back -= dt) < 0) {
        t.alive = true
      }
      t.p.copy(t.at)
      t.p.z += Math.sin(this.air.time * 0.9 + t.bob) * 0.25
    }
  }

  // -------------------------------------------------------------- to be seen

  private scene(dt: number) {
    const { herds: h, air } = this
    const { time } = air
    const turn = (dir: Vector3) => q_.setFromUnitVectors(X, dir)
    h.toy.begin()
    for (const t of this.toys) {
      if (t.alive) {
        h.toy.put(t.p, q_.setFromAxisAngle(Z, t.bob + time * 0.3), 1, t.color)
      }
    }
    h.toy.end()
    h.drone.begin()
    for (const d of this.drones) {
      if (d.alive) {
        h.drone.put(d.p, q_.setFromUnitVectors(X, d.v.lengthSq() > 0.1 ? v_.copy(d.v).normalize() : X), 1.15)
      }
    }
    h.drone.end()
    h.chute.begin()
    for (const c of this.chutes) {
      h.chute.put(
        c.p,
        q_.setFromAxisAngle(v_.set(Math.cos(c.t * 0.7), Math.sin(c.t * 0.7), 0), Math.sin(c.t * 2.1) * 0.24),
        clamp(c.t * 2.6 - 0.2, 0.1, 1) * 1.1,
      )
    }
    h.chute.end()
    h.crate.begin()
    for (const c of this.crates) {
      if (!c.done) {
        h.crate.put(c.p, q_.identity(), 1.25)
        if (!c.on && Math.random() < dt * 4) {
          air.fx.glow(v_.copy(c.p).setZ(c.p.z + 0.6), { x: 0, y: 0, z: 2.6 }, '#ffb04a', 0.5, 1, 1.6)
        }
      }
    }
    h.crate.end()
    h.magnet.begin()
    if (this.hook && this.down <= 0) {
      h.magnet.put(this.hook.p, q_.identity(), 1.2)
      const n = 5
      for (let i = 0; i < n; i++) {
        air.fx.glow(
          v_.copy(this.me.p).lerp(this.hook.p, (i + 0.5) / n),
          { x: this.me.vel.x, y: this.me.vel.y, z: this.me.vel.z },
          '#8d949a',
          0.1,
          0.03,
          1,
        )
      }
    }
    h.magnet.end()
    h.rocket.begin()
    for (const r of this.rockets) {
      h.rocket.put(r.p, turn(v_.copy(r.v).normalize()), 1.3)
    }
    h.rocket.end()
    h.nut.begin()
    h.balloon.begin()
    for (const n of this.nuts) {
      const s = Math.sin(time * 0.7 + n.p.x) * 0.04
      h.nut.put(n.p, q_.setFromAxisAngle(Z, n.a), w_.set(1, n.r, n.r))
      for (const k of [-1, 1]) {
        h.balloon.put(
          v_.set(
            n.p.x - Math.sin(n.a) * k * n.r * 1.2,
            n.p.y + Math.cos(n.a) * k * n.r * 1.2,
            n.p.z + n.r * 1.62 + 1.1 + s,
          ),
          q_.setFromAxisAngle(Z, n.a),
          1.05,
          k > 0 ? ORANGE : TEAL,
        )
      }
    }
    for (const b of this.balloons) {
      h.balloon.put(b.p, q_.setFromAxisAngle(Z, time * 0.05), b.size, b.color)
    }
    h.balloon.end()
    h.nut.end()
    h.ring.begin()
    this.hoops.forEach((r, i) => {
      if (i < this.next || i > this.next + 3) {
        return
      }
      const k = i === this.next ? 1 + Math.sin(time * 6) * 0.03 : 0.94
      h.ring.put(r.p, turn(r.dir), w_.set(1.3, r.r * k, r.r * k), i === this.next ? HOT : PALE)
    })
    if (!this.job && !this.hang) {
      for (const o of this.offers) {
        h.ring.put(o.at, q_.setFromAxisAngle(Z, time * 0.9), w_.set(1.4, 2.5, 2.5), HOT)
      }
    }
    if (this.hoops.length === 0) {
      for (const z of this.zones) {
        if (!z.gap || z.at.distanceTo(this.me.p) > 90) {
          continue
        }
        const old = this.kept.zones.includes(z.name)
        h.ring.put(
          z.at,
          turn(z.dir),
          w_.set(0.7, z.r * 0.98, z.r * 0.98),
          old ? RINGS[medal(this.kept.best[z.name] ?? 0)] : HOT,
        )
      }
    }
    h.ring.end()
  }
  /** Hot air, for whoever wants to be saved from raiders. */
  balloons: Array<{ p: Vector3; size: number; color: Color }> = []
  private hud() {
    drawHud(this)
  }
  Hud: FC = () => {
    // 'use no memo': reads the live game while drawing.
    'use no memo'
    this.air.game.use()
    const { kept } = this
    if (!this.ready) {
      return (
        <>
          <div ref={this.air.board.mount} />
          <div className="fly-wait">Casting off</div>
        </>
      )
    }
    // On a phone, while flying: the guns, a boost, a stunt, the special and the way out or home.
    const hands: Array<ThumbButton> = this.hang
      ? []
      : this.seat
        ? [
            { code: 'Space', icon: 'crosshair', label: 'Guns', big: true },
            { code: 'KeyR', icon: 'arrow-counter-clockwise', label: 'Again' },
          ]
        : [
            { code: 'Space', icon: 'crosshair', label: 'Guns', big: true },
            { code: 'ShiftLeft', icon: 'rocket', label: 'Boost' },
            { code: 'KeyQ', icon: 'arrows-clockwise', label: 'Stunt' },
            { code: 'KeyE', icon: SPECIALS[kept.special].icon, tone: SPECIALS[kept.special].tone, label: 'Special' },
            this.job
              ? { code: 'KeyR', icon: 'arrow-counter-clockwise', label: 'Again' }
              : { code: 'KeyH', icon: 'house-simple', label: 'Home' },
          ]
    return (
      <>
        <div ref={this.air.board.mount} />
        {hands.length > 0 && <Thumbs buttons={hands} />}
        {this.hang && this.first && <div className="fly-wait">Casting off</div>}
        {this.hang && !this.first && (
          <div className="play-card fly-book">
            <div className="fly-planes">
              {keysOf(KINDS)
                .filter((id) => KINDS[id].price !== 0 || kept.own.includes(id))
                .map((id) => {
                  const k = KINDS[id]
                  const own = kept.own.includes(id)
                  const bar = (v: number) => (
                    <s>
                      <em style={{ width: `${Math.round(clamp(v) * 100)}%` }} />
                    </s>
                  )
                  return (
                    <button
                      type="button"
                      key={id}
                      data-on={kept.plane === id}
                      disabled={!own && kept.cash < k.price}
                      onClick={() => this.buyPlane(id)}
                    >
                      <img src={planePicture(this.air.stage.gl, id, ...KINDS[id].paint)} alt="" draggable={false} />
                      <b>{k.name}</b>
                      <i>{k.note}</i>
                      <dl>
                        <dt>Speed</dt>
                        {bar((k.engine.top - 18) / 28)}
                        <dt>Turn</dt>
                        {bar((k.engine.turn - 1.3) / 1.1)}
                        <dt>Guns</dt>
                        {bar(k.guns / 2.5)}
                        <dt>Paint</dt>
                        {bar(k.hp / 170)}
                      </dl>
                      <u>{kept.plane === id ? 'Ready' : own ? 'Take it' : money(k.price)}</u>
                    </button>
                  )
                })}
            </div>
            <div className="fly-gear">
              {keysOf(SPECIALS).map((id) => {
                const s = SPECIALS[id]
                const own = kept.specials.includes(id)
                return (
                  <button
                    type="button"
                    key={id}
                    data-on={kept.special === id}
                    disabled={!own && kept.cash < s.price}
                    onClick={() => this.buySpecial(id)}
                  >
                    <Icon n={s.icon} tone={s.tone} size={26} />
                    <b>{s.name}</b>
                    <i>{s.note}</i>
                    <u>{kept.special === id ? 'On' : own ? 'Load' : money(s.price)}</u>
                  </button>
                )
              })}
              {keysOf(TUNES).map((id) => {
                const t = TUNES[id]
                const n = kept.tune[id]
                const price = t.price[n] ?? 0
                return (
                  <button
                    type="button"
                    key={id}
                    disabled={price === 0 || kept.cash < price}
                    onClick={() => this.buyTune(id)}
                  >
                    <Icon n={t.icon} tone={t.tone} size={26} />
                    <s>
                      {t.price.map((_, i) => (
                        <em key={i} data-on={i < n} />
                      ))}
                    </s>
                    <b>{t.name}</b>
                    <i>{t.note}</i>
                    <u>{price !== 0 ? money(price) : 'Done'}</u>
                  </button>
                )
              })}
            </div>
            {this.zones.length > 0 && (
              <div className="fly-shots">
                {this.zones.map((z) => (
                  <figure
                    key={z.name}
                    title={`${z.size}${(kept.best[z.name] ?? 0) !== 0 ? `, ${kmh(kept.best[z.name]!)}` : ''}`}
                    data-medal={medal(kept.best[z.name] ?? 0)}
                  >
                    {kept.shots[z.name] ? (
                      <img src={kept.shots[z.name]} alt="" />
                    ) : (
                      <div>
                        <Icon n="camera" tone="#3a4675" move="none" size={26} />
                      </div>
                    )}
                    <figcaption>{kept.zones.includes(z.name) ? z.name : z.size}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {this.known && kept.board.length > 0 && (
              <div className="fly-wanted">
                {kept.board.map((b) => {
                  const j = bountyOf(this, b)
                  const own = b.plane === kept.plane
                  return (
                    <button
                      type="button"
                      key={b.seed}
                      onClick={() => {
                        this.launch()
                        this.start(j)
                      }}
                    >
                      <Icon n={j.icon} {...(j.tone !== undefined ? { tone: j.tone } : {})} size={30} />
                      <b>{j.title}</b>
                      <i>{j.note}</i>
                      <u>{money(own ? Math.round(j.pay * 0.15) * 10 : j.pay)}</u>
                      <em data-on={own}>
                        {own ? `×1.5, ${KINDS[b.plane].name}` : `×1.5 in the ${KINDS[b.plane].name}`}
                      </em>
                    </button>
                  )
                })}
              </div>
            )}
            <footer>
              <h2>{money(kept.cash)}</h2>
              <p>
                {Object.keys(kept.done).length} of {JOBS.length} jobs, {kept.zones.length} of{' '}
                {this.zones.length !== 0 ? this.zones.length : 11} danger zones
              </p>
              {Object.keys(kept.done).length > 0 && (
                <div className="fly-again">
                  {JOBS.filter((j) => (kept.done[j.id] ?? 0) !== 0).map((j) => (
                    <button
                      type="button"
                      key={j.id}
                      title={`${j.title} again`}
                      onClick={() => {
                        this.launch()
                        this.start(j)
                      }}
                    >
                      <Icon n={j.icon} {...(j.tone !== undefined ? { tone: j.tone } : {})} size={24} />
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className="fly-go" onClick={() => this.launch()}>
                Take off<kbd>Space</kbd>
              </button>
            </footer>
          </div>
        )}
      </>
    )
  }
  end() {
    this.save()
    this.clean()
    this.beams?.end()
    for (const h of Object.values(this.herds)) {
      h.dispose()
    }
  }
}
