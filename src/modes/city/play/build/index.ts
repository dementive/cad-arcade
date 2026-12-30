import { TOUCH } from '../../../../core/Touch'
import { isRecord } from '../../../../core/must'
/** The Build game: put houses, paths and walls down on the bare part and watch a town live in them. */

import { Group, Mesh } from 'three'
import { listLocal } from '../../../../core/names'
import type { Biome } from '../../biomes/biome'
import { Game, type Play, type Stage } from '../play'
import { Eye } from './eye'
import { first } from './first'
import { Chalk, Dust } from './fx'
import { Ground, Nature } from './ground'
import { Hands } from './hands'
import { isRound, isStrings, itemOf, wayOf } from './kept'
import { Life } from './life'
import type { Item, Way } from './item'
import { Clay, Mason } from './mason'
import { clock, M, matter, thump } from './matter'
import { KINDS } from './pieces'
import { sounds } from './sound'
import { type Look, lookFor } from './style'
import { type Mark, Town } from './town'
import { Display } from './hud'
import { Icons } from './icons'
import { type Aim, settle } from './place'
import {
  cardOf,
  deal,
  fitting,
  fresh,
  offerTwo,
  type Pack,
  PACKS,
  PASS,
  type Point,
  points,
  type Round,
  RULES,
  seek,
  total,
} from './rules'

interface Change {
  items: Array<[number, Item | null, Item | null]>
  ways: Array<[number, Way | null, Way | null]>
}

/** Build: a town of your own on the bare part. */
export class Build extends Game {
  readonly Hud = () => Display({ g: this })
  readonly land: Ground
  readonly nature: Nature
  readonly town: Town
  readonly eye: Eye
  readonly dust: Dust
  readonly chalk: Chalk
  readonly hands: Hands
  readonly icons: Icons
  readonly life: Life
  override clip = 0.3
  tool = 'house'
  /** Points count, and what stands stands. */
  scored = true
  private bye = () => this.save()
  seed = 0.37
  wide = 0.74
  wallHigh = 1.3
  /** What somebody has picked instead of what is usual there. */
  taste: Partial<Look> = {}
  private done: Array<Change> = []
  private undone: Array<Change> = []
  private was = { items: new Map<number, Item>(), ways: new Map<number, Way>() }
  private jolt = 0
  constructor(stage: Stage) {
    super(stage)
    const { world } = stage
    this.land = new Ground(world)
    this.nature = new Nature(world)
    this.town = new Town(world, this.land, this.nature, matter(world.u))
    this.eye = new Eye(stage.camera, this.land)
    this.town.onBuilt = (p) => this.tied(p)
    this.eye.solid = (x, y, z) =>
      this.eye.far < 26 &&
      (this.town.nature.leafy(x, y, z) ||
        this.town
          .near(x, y, 0.4)
          .some(
            (i) =>
              !KINDS[i.kind]!.thin &&
              z > i.z - 0.5 &&
              this.town.inside(x, y, 0.35)?.id === i.id &&
              z < this.town.topOf(i, x, y) + 0.4,
          ))
    this.dust = new Dust(world.motes)
    this.chalk = new Chalk(this.land)
    this.hands = new Hands(this)
    this.nature.onGone = (x, y, z, r) => {
      this.dust.leaves(x, y, z, Math.max(0.6, r))
      sounds.paper()
    }
    world.root.add(this.town.group)
    this.group.add(this.chalk.group)
    window.addEventListener('keydown', this.key)
    window.addEventListener('pagehide', this.bye)
    this.icons = new Icons(stage.gl, this.tell)
    this.life = new Life(this)
    world.root.add(this.life.group)
    this.fits = fitting(this.land, this.town)
    world.sound.calm = true
    this.scored = localStorage.getItem(this.slot('mode')) !== 'free'
    // It begins on a fair morning, in the sun, and comes down to it from above.
    world.hour = 9.4
    const s = first(this.land, this.nature, [9.4, 10.8, 12.2])
    world.hour = s.hour
    world.air.begin('clear')
    // All of it first. Then to the town that is there already, or to where one could begin.
    const town = this.load()
    if (town) this.eye.open(town.x, town.y, 34, s.yaw, 0.7)
    else this.begin(s)
    this.settleIn()
  }
  /** Half of the way in from all of it, with the good place in the near part of the picture. */
  begin(s = this.start()) {
    const all = this.eye.whole(s.yaw, 0.8)
    this.eye.open(
      s.x + (all.x - s.x) * 0.4,
      s.y + (all.y - s.y) * 0.4,
      Math.max(s.far, Math.min(120, all.far * 0.52)),
      s.yaw,
      0.8,
    )
  }
  /** A good place to begin: level, dry, sunny, and with something to look at. */
  private start() {
    const { hour } = this.stage.world
    return first(this.land, this.nature, hour > 8.8 && hour < 14 ? [hour] : [9.4, 10.8, 12.2])
  }
  /** The next dice. */
  next() {
    this.seed = (this.seed * 7.13 + 0.311) % 1
    return this.seed
  }
  lookOf(b: Biome): Look {
    return { ...lookFor(b, this.seed), ...this.taste }
  }

  // ---------------------------------------------------------------- the round
  round: Round = fresh(1)
  private fits: Array<Pack> = []
  private lastPacks: Array<string> = []
  best = 0
  /** Said once, when it is time. */
  readonly learned = new Set<string>((localStorage.getItem('build-learned') ?? '').split(',').filter(Boolean))
  learn(what: string) {
    if (this.learned.has(what)) return
    this.learned.add(what)
    localStorage.setItem('build-learned', [...this.learned].join(','))
    this.tell()
  }
  /** Turned off for a picture. */
  bare = false
  private held = ''
  /** Nothing but the town: for a picture. */
  photo(on: boolean) {
    if (on === this.bare) return
    this.bare = on
    if (on) {
      this.held = this.tool
      this.tool = ''
      this.hands.chosen = null
    } else this.tool = this.held
    document.documentElement.classList.toggle('build-photo', on)
    this.tell()
  }
  /** What it would bring here. */
  offer: Array<Point> = []
  worth = 0
  private asked = ''
  /** Points on their way to the bar. */
  readonly flying: Array<{ v: number; x: number; y: number; z: number; at: number; big?: boolean }> = []
  private before: Round | null = null
  ended = false

  /** Which of the two: a round for points, or as one likes. Each has its own town on this part. */
  mode(scored: boolean, copy = false) {
    if (scored === this.scored && !copy) return
    this.save()
    const town = this.town.state()
    this.scored = scored
    this.empty()
    if (copy) {
      this.town.restore(town)
      this.town.loading = false
    } else {
      const town = this.load()
      if (town) this.eye.set(town.x, town.y, 34, this.eye.yaw, 0.66, false, 2)
    }
    this.settleIn()
  }
  private settleIn() {
    this.done = []
    this.undone = []
    this.before = null
    this.was = { items: new Map(this.town.items), ways: new Map(this.town.ways) }
    this.hands.chosen = null
    this.tool = this.scored ? (this.round.deck.find((d) => d[1] > 0)?.[0] ?? '') : 'house'
    if (this.scored && !this.round.packs && !this.round.offer) this.next2()
    this.tell()
  }
  private empty() {
    for (const id of [...this.town.items.keys(), ...this.town.ways.keys()]) this.town.remove(id)
  }
  /** The town goes, the part is as it was. */
  again() {
    this.keepBest()
    this.empty()
    this.round = fresh(Math.floor(Math.random() * 1e9))
    this.lastPacks = []
    this.ended = false
    this.settleIn()
    this.save()
    sounds.pack()
  }
  /** The round is over, the town stays, and now everything is there. */
  keep() {
    this.keepBest()
    const s = this.town.state()
    this.round = fresh(Math.floor(Math.random() * 1e9))
    this.scored = true
    this.empty()
    this.save()
    this.scored = false
    this.town.restore(s)
    this.ended = false
    this.settleIn()
    this.save()
  }
  private keepBest() {
    if (this.round.score > this.best) {
      this.best = this.round.score
      localStorage.setItem(this.slot('best'), String(this.best))
    }
  }
  /** It has just passed: said until the next pack is taken. */
  cheer = false
  /** On to the next part of the shelf. */
  async onward() {
    this.save()
    const { files } = await listLocal()
    const now = new URLSearchParams(location.search).get('part')
    if (!files.length) return
    const next = files[(files.indexOf(now ?? '') + 1) % files.length]!
    const url = new URL(location.href)
    url.searchParams.set('part', next)
    url.searchParams.set('mode', 'city')
    url.searchParams.set('play', 'build')
    history.pushState(null, '', url)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }
  private next2() {
    const [offer, dice] = offerTwo(this.round, this.fits, this.lastPacks)
    const passes = !this.round.passed && this.round.packs >= PASS
    this.round = { ...this.round, offer, dice, passed: this.round.passed || passes }
    if (passes) {
      this.cheer = true
      window.setTimeout(() => sounds.goal(), 250)
      this.party()
      this.keepBest()
    }
    this.tell()
  }
  choose(id: string) {
    if (!this.round.offer?.includes(id)) return
    this.lastPacks = [id]
    this.before = null
    this.round = deal(this.round, id)
    this.cheer = false
    sounds.pack()
    this.tool = PACKS.find((p) => p.id === id)!.gives[0]![0]
    this.hands.floors = 0
    this.hands.chosen = null
    if (this.round.score >= this.round.goal) this.next2()
    this.learn('pack')
    this.save()
    this.tell()
  }
  /** Rockets over the roofs. */
  /** Something has come about between two neighbors: a little fuss, so that one sees it. */
  private ties = new Map<number, number>()
  private tied(p: { marks: Array<Mark>; item: Item | null }) {
    if (!p.item || this.hands.busy) return
    const l = p.marks.filter((m) => m.kind === 'bond')
    const was = this.ties.get(p.item.id) ?? 0
    this.ties.set(p.item.id, l.length)
    if (this.town.loading || l.length <= was || clock.value < 3) return
    const [x, y, z] = l[l.length - 1]!.at
    window.setTimeout(() => {
      this.dust.petals(x, y, z + 0.3, 14)
      this.dust.stars(x, y, z + 0.4, 9)
      for (const [n, q] of [7, 9, 11, 14].entries()) sounds.bell(q, n * 0.075, 0.045)
    }, 520)
  }
  /** The whole town, all of it out and glad, and paper over every roof. */
  private party() {
    window.setTimeout(() => {
      this.home()
      const l = [...this.town.items.values()].filter((i) => !KINDS[i.kind]!.thin).sort((a, b) => b.h - a.h)
      if (!l.length) return
      const [x, y] = [l.reduce((s, i) => s + i.x, 0) / l.length, l.reduce((s, i) => s + i.y, 0) / l.length]
      this.life.gladden(
        l.map((i) => i.id),
        NaN,
        NaN,
        40,
      )
      for (let n = 0; n < 3; n++)
        window.setTimeout(
          () => {
            thump(x, y, 0.9)
            sounds.cheer()
          },
          500 + n * 900,
        )
      for (const [n, i] of l.slice(0, 18).entries())
        window.setTimeout(
          () => {
            const z = this.town.topOf(i, i.x, i.y)
            this.dust.petals(i.x, i.y, (z > -Infinity ? z : i.z + 3) + 0.3, 22)
            if (n % 3 === 0) this.dust.stars(i.x, i.y, (z > -Infinity ? z : i.z + 3) + 1.4, 18)
          },
          300 + n * 140,
        )
    }, 700)
  }
  left(kind: string) {
    return this.round.deck.find((d) => d[0] === kind)?.[1] ?? 0
  }

  // ---------------------------------------------------------------- what the hands ask
  awake() {
    if (!this.woken) {
      this.woken = true
      this.tell()
    }
  }
  private woken = false
  mayLine(_kind: string) {
    return true
  }
  take(i: Item) {
    if (!this.scored) return true
    return this.left(cardOf(i.kind)) > 0
  }
  back1() {}
  refuse(i: Item) {
    return this.scored && this.left(cardOf(i.kind)) < 1 ? 'None left' : ''
  }
  /** Something hangs under the pointer: what would it bring? */
  ghosted(i: Item | null) {
    if (!this.scored || !i) {
      if (this.offer.length) {
        this.offer = []
        this.asked = ''
        this.worth = 0
      }
      return
    }
    this.weigh(i, this.hands.rest)
  }
  private weigh(i: Item, at: Aim | null) {
    const key = `${i.kind}${i.x.toFixed(1)},${i.y.toFixed(1)},${i.l.toFixed(1)},${this.town.version}`
    if (key === this.asked) return
    this.asked = key
    const seat = settle(this.town, i, false, at)
    this.offer = this.hands.why ? [] : points(this.town, i, seat, at)
    this.worth = total(this.offer)
  }
  flash(why: string, _i: Item) {
    this.say = why
    this.saidAt = clock.value
    this.tell()
    window.setTimeout(this.tell, 1500)
  }
  say = ''
  saidAt = -9
  placed(i: Item) {
    this.next()
    this.life.startle(i.x, i.y, Math.hypot(i.l, i.d) / 2)
    if (!this.scored) {
      thump(i.x, i.y, 0.42)
      this.eye.nod(i.x, i.y, 0.35)
      this.commit()
      this.save(true)
      this.learn('free')
      return
    }
    const { rest } = this.hands
    const at: Aim | null =
      KINDS[i.kind]!.on === 'cliff' ? { x: i.x, y: i.y, z: i.z + 0.4, item: null, cliff: rest?.cliff ?? null } : rest
    this.before = this.round
    this.asked = ''
    const list = points(this.town, i, settle(this.town, i, false, at), at)
    const sum = total(list)
    // They fly in one after another, each a note higher.
    const order = list
      .filter((p) => p.v)
      .sort((a, b) => Math.hypot(a.x - i.x, a.y - i.y) - Math.hypot(b.x - i.x, b.y - i.y))
    let n = 0
    for (const p of order) {
      const t = n * 0.055
      this.flying.push({ v: p.v, x: p.x, y: p.y, z: p.z, at: clock.value + t })
      if (p.v > 0) sounds.bell(Math.min(12, n), 0.08 + t, 0.05)
      else sounds.sour(0.08 + t)
      n++
    }
    this.flying.push({ v: sum, x: i.x, y: i.y, z: i.z + 2.4, at: clock.value + n * 0.055, big: true })
    // The better the place, the more the town makes of it.
    thump(i.x, i.y, Math.max(0.2, Math.min(1, 0.24 + sum * 0.055)))
    this.eye.nod(i.x, i.y, Math.min(1.3, 0.25 + Math.max(0, sum) * 0.07))
    this.life.gladden(
      list.filter((p) => p.v > 0 && p.from >= 0).map((p) => p.from),
      i.x,
      i.y,
    )
    if (sum > 0) sounds.sum(sum, 0.1 + n * 0.055)
    if (sum > 9) {
      this.dust.petals(i.x, i.y, i.z + 1.6, Math.min(46, 10 + sum * 1.6))
      sounds.cheer(0.25 + n * 0.055)
    }
    const deck = this.round.deck
      .map(([k, q]): [string, number] => [k, k === cardOf(i.kind) ? q - 1 : q])
      .filter((d) => d[1] > 0)
    this.round = {
      ...this.round,
      deck,
      score: Math.max(0, this.round.score + sum),
      linked: list.some((p) => p.why === 'path') ? [...this.round.linked, i.id] : this.round.linked,
    }
    this.commit()
    this.after(cardOf(i.kind))
    this.learn('place')
  }
  /** Is there a new pack, or is this the end? */
  private after(kind: string) {
    if (this.round.score >= this.round.goal && !this.round.offer) {
      this.next2()
      sounds.pack()
    }
    if (!this.left(kind)) {
      this.tool = this.round.deck[0]?.[0] ?? ''
      this.hands.floors = 0
      this.hands.spin = null
    }
    if (!this.round.offer) {
      const n = this.round.deck.reduce((s, d) => s + d[1], 0)
      if (!n || (n < 5 && !this.round.deck.some(([k]) => seek(this.town, k, 900, Math.random, false))))
        this.finish(n ? 'No room left for what is left' : '')
    }
    this.save(true)
    this.tell()
  }
  endedWhy = ''
  finish(why = '') {
    this.round = { ...this.round, over: true }
    this.endedWhy = why
    this.ended = true
    this.tool = ''
    const was = this.best
    this.keepBest()
    this.record = this.best > was
    window.setTimeout(() => {
      sounds.over()
      this.home()
    }, 900)
    this.tell()
  }
  record = false
  drawn(w: Way) {
    this.next()
    if (w.kind === 'path' && !this.scored) this.learn('path')
    if (this.scored && w.kind === 'path') {
      // Everybody likes to have a path to the door: once.
      const c = this.town.course(w.id)
      const by = new Set<number>()
      for (const s of c?.steps ?? [])
        for (const o of this.town.near(s.x, s.y, 1.9))
          if (this.town.links.get(o.id)?.doors.some((d) => d.way)) by.add(o.id)
      const ids = [...new Set([...[...(c?.ends ?? []), ...(c?.through ?? [])].map((e) => e.id), ...by])].filter(
        (id) => !this.round.linked.includes(id) && RULES[this.town.items.get(id)?.kind ?? ''],
      )
      for (const [n, id] of ids.entries()) {
        const i = this.town.items.get(id)!
        this.flying.push({ v: 1, x: i.x, y: i.y, z: i.z + 1.6, at: clock.value + n * 0.07 })
        sounds.bell(5 + n, 0.1 + n * 0.07, 0.06)
      }
      if (ids.length) {
        this.round = { ...this.round, linked: [...this.round.linked, ...ids], score: this.round.score + ids.length }
        this.learn('path')
      }
      if (this.round.score >= this.round.goal && !this.round.offer && !this.round.over) {
        this.next2()
        sounds.pack()
      }
    }
    this.commit()
    this.save(true)
  }
  shake(by: number) {
    this.jolt = Math.max(this.jolt, by)
  }
  putAway() {
    if (this.hands.chosen !== null) this.hands.chosen = null
    else this.tool = ''
    this.tell()
  }
  pick(tool: string) {
    this.taste = {}
    this.tool = this.tool === tool ? '' : tool
    this.hands.chosen = null
    this.hands.floors = 0
    this.hands.spin = this.hands.easy = null
    sounds.pick()
    this.tell()
  }
  /** Something about one that stands is changed: what it is of, what lies on it. */
  alter(id: number, look: Partial<Look>, more: Partial<Item> = {}) {
    const i = this.town.items.get(id)
    if (!i) return
    this.town.put({ ...i, ...more, look: { ...i.look, ...look } })
    sounds.knock(5)
    this.commit()
    this.save(true)
  }

  copy(i: Item) {
    this.taste = { ...i.look }
    this.tool = cardOf(i.kind)
    this.seed = i.seed
    this.hands.floors = i.h
    this.hands.spin = i.turn
    this.hands.chosen = null
    sounds.pick()
    this.tell()
  }
  away(id: number) {
    const i = this.town.items.get(id)
    if (!i) return
    this.dust.ring(i.x, i.y, i.z, i.l, i.d, i.turn, 1)
    this.town.remove(id)
    this.hands.chosen = this.hands.focus = null
    sounds.puff()
    this.commit()
    this.save(true)
    this.tell()
  }

  // ---------------------------------------------------------------- kept
  private slot(what: string) {
    return `build:${this.stage.world.part.name}:${what}`
  }
  private timer = 0
  /** Now, or in a moment, when several things happen at once. */
  save(soon = false) {
    window.clearTimeout(this.timer)
    if (soon) {
      this.timer = window.setTimeout(() => this.save(), 700)
      return
    }
    const r = (v: number) => Math.round(v * 1000) / 1000
    const s = this.town.state()
    const items = s.items.map((i) => [
      i.id,
      i.kind,
      r(i.x),
      r(i.y),
      r(i.z),
      r(i.turn),
      r(i.l),
      r(i.d),
      i.h,
      i.look,
      r(i.seed),
    ])
    const ways = s.ways.map((w) => [w.id, w.kind, w.pts.map(r), r(w.w), r(w.h), w.look, r(w.seed)])
    try {
      localStorage.setItem(
        this.slot(this.scored ? 'round' : 'free'),
        JSON.stringify({
          items,
          ways,
          round: this.scored ? this.round : undefined,
          seed: this.seed,
          last: this.lastPacks,
        }),
      )
      localStorage.setItem(this.slot('mode'), this.scored ? 'round' : 'free')
    } catch {
      /* The shelf is full: it goes on without. */
    }
  }
  /** What was there the last time. Says where, if there is anything. */
  private load(): { x: number; y: number } | null {
    this.round = fresh(Math.floor(Math.random() * 1e9))
    this.lastPacks = []
    this.ended = false
    this.best = Number(localStorage.getItem(this.slot('best'))) || 0
    try {
      const s: unknown = JSON.parse(localStorage.getItem(this.slot(this.scored ? 'round' : 'free')) ?? 'null')
      if (!isRecord(s) || !Array.isArray(s['items']) || !Array.isArray(s['ways'])) return null
      const items = s['items']
        .map(itemOf)
        .filter((i): i is Item => i !== undefined)
        .filter((i) => KINDS[i.kind])
      const ways = s['ways'].map(wayOf).filter((w): w is Way => w !== undefined)
      this.town.loading = true
      this.town.restore({ items, ways })
      if (typeof s['seed'] === 'number') this.seed = s['seed']
      if (this.scored && isRound(s['round'])) {
        this.round = s['round']
        this.lastPacks = isStrings(s['last']) ? s['last'] : []
        if (this.round.over) this.ended = true
      }
      if (items.length) {
        let [x, y] = [0, 0]
        for (const i of items) {
          x += i.x / items.length
          y += i.y / items.length
        }
        const near = items.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b))
        return near
      }
    } catch {
      /* Nothing one can read: a bare part. */
    }
    return null
  }
  /** Where the town is, seen whole. */
  home() {
    // The town, not the lone mill at the other end: what hangs together, from the thickest of it.
    const all = [...this.town.items.values()]
    let l: Array<Item> = []
    const open = new Set(all)
    for (const first of all) {
      if (!open.delete(first)) continue
      const some = [first]
      for (let n = 0; n < some.length; n++)
        for (const o of open)
          if (Math.hypot(o.x - some[n]!.x, o.y - some[n]!.y) < 16 && Math.abs(o.z - some[n]!.z) < 14) {
            open.delete(o)
            some.push(o)
          }
      if (some.length > l.length) l = some
    }
    if (!l.length) {
      const s = this.start()
      this.eye.set(s.x, s.y, s.far, s.yaw, s.tilt, false, 2)
      return
    }
    const b = [Infinity, Infinity, -Infinity, -Infinity]
    for (const i of l) {
      b[0] = Math.min(b[0]!, i.x)
      b[1] = Math.min(b[1]!, i.y)
      b[2] = Math.max(b[2]!, i.x)
      b[3] = Math.max(b[3]!, i.y)
    }
    this.eye.set(
      (b[0]! + b[2]!) / 2,
      (b[1]! + b[3]!) / 2,
      Math.max(16, Math.hypot(b[2]! - b[0]!, b[3]! - b[1]!) * 1.05 + 8),
      this.eye.yaw,
      0.6,
      false,
      2,
    )
  }

  // ---------------------------------------------------------------- back and forth
  /** What has changed since the last time is one step back. */
  commit() {
    const { town, was } = this
    const c: Change = { items: [], ways: [] }
    for (const [id, i] of town.items) if (was.items.get(id) !== i) c.items.push([id, was.items.get(id) ?? null, i])
    for (const [id, i] of was.items) if (!town.items.has(id)) c.items.push([id, i, null])
    for (const [id, i] of town.ways) if (was.ways.get(id) !== i) c.ways.push([id, was.ways.get(id) ?? null, i])
    for (const [id, i] of was.ways) if (!town.ways.has(id)) c.ways.push([id, i, null])
    this.was = { items: new Map(town.items), ways: new Map(town.ways) }
    if (!c.items.length && !c.ways.length) return
    this.done.push(c)
    if (this.done.length > 400) this.done.shift()
    this.undone = []
    this.tell()
  }
  private play(c: Change, back: boolean) {
    const { town } = this
    const k = back ? 1 : 2
    for (const l of [c.items, c.ways]) for (const e of l) if (!e[k]) town.remove(e[0])
    for (const e of c.items) {
      const i = e[k]
      if (i) town.put(i)
    }
    for (const e of c.ways) {
      const w = e[k]
      if (w) town.draw(w)
    }
    this.was = { items: new Map(town.items), ways: new Map(town.ways) }
    this.hands.chosen = null
    this.save(true)
    this.tell()
  }
  undo() {
    if (this.hands.busy) return
    if (this.scored) {
      // In a round only the very last one, and not twice.
      const last = this.done[this.done.length - 1]
      const line = last && !last.items.length
      if (line) {
        this.done.pop()
        this.play(last, true)
        sounds.puff()
        this.save(true)
        return
      }
      if (!this.before || !last || this.round.over) {
        sounds.no()
        this.flash('Only the last one can be taken back', null as never)
        return
      }
      this.round = this.before
      this.cheer = false
      this.before = null
      this.done.pop()
      this.play(last, true)
      this.tool = cardOf(last.items[0]![2]!.kind)
      sounds.puff()
      this.save(true)
      this.tell()
      return
    }
    this.undo1()
  }
  private undo1() {
    const c = this.done.pop()
    if (!c) {
      sounds.no()
      return
    }
    this.undone.push(c)
    this.play(c, true)
    sounds.puff()
  }
  redo() {
    if (this.hands.busy || this.scored) return
    const c = this.undone.pop()
    if (!c) {
      sounds.no()
      return
    }
    this.done.push(c)
    this.play(c, false)
    sounds.knock(4)
  }
  get canUndo() {
    return this.scored
      ? (this.before && !this.round.over) || !!(this.done.length && !this.done[this.done.length - 1]!.items.length)
      : this.done.length > 0
  }
  get canRedo() {
    return this.undone.length > 0
  }

  override get help(): Array<[string, string]> {
    if (TOUCH) {
      return [
        ['', 'Drag to aim a house above your finger, lift to build'],
        ['', 'Tap a house to change it'],
        ['', 'Two fingers move, zoom and turn the picture'],
        ['', 'Drag with the path, wall or fence to draw'],
      ]
    }
    return [
      ['Drag', 'Pull a house up from the ground'],
      ['↑ ↓', 'Floors, or the mouse wheel'],
      ['Q E', 'Turn the house you hold'],
      ['P', 'Draw a path'],
      ['X', 'Take away what you point at'],
      ['Z Y', 'Undo and redo'],
      ['C', 'The whole town'],
      ['H', 'Nothing but the town'],
      ...(this.scored ? [['1–9', 'Pick a card from the bar'] as [string, string]] : []),
    ]
  }
  override get pause() {
    return this.scored ? { restart: () => this.again() } : {}
  }
  private key = (e: KeyboardEvent) => {
    if (this.paused || (e.target as HTMLElement).tagName === 'INPUT') return
    const cmd = e.metaKey || e.ctrlKey
    if (cmd && e.code === 'KeyZ') {
      e.preventDefault()
      if (e.shiftKey) this.redo()
      else this.undo()
      return
    }
    if (cmd) return
    const { hands } = this
    const n = e.code.startsWith('Digit') ? Number(e.code.slice(5)) : 0
    if (n && this.scored && this.round.offer) {
      const o = this.round.offer[n - 1]
      if (o) this.choose(o)
    } else if (n && this.scored) {
      const d = this.round.deck[n - 1]
      if (d && this.tool !== d[0]) this.pick(d[0])
    } else if (e.code === 'KeyP') this.pick('path')
    else if (e.code === 'KeyH') {
      this.photo(!this.bare)
    } else if (e.code === 'KeyC') this.home()
    else if (e.code === 'Enter' && this.ended) this.again()
    else if (e.code === 'KeyZ' && !e.repeat) this.undo()
    else if (e.code === 'KeyY' && !e.repeat) this.redo()
    else if (e.code === 'KeyR') hands.rotate(((e.shiftKey ? -1 : 1) * Math.PI) / 12)
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') hands.taller(1)
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') hands.taller(-1)
    else if (hands.busy && (e.code === 'ArrowUp' || e.code === 'KeyW')) {
      hands.taller(1)
      e.preventDefault()
    } else if (hands.busy && (e.code === 'ArrowDown' || e.code === 'KeyS')) {
      hands.taller(-1)
      e.preventDefault()
    } else if (e.code === 'Backspace' || e.code === 'Delete' || e.code === 'KeyX') {
      const id = hands.chosen ?? hands.focus
      if (id !== null && !this.scored) this.away(id)
    }
  }
  override back() {
    if (this.bare) {
      this.photo(false)
      return true
    }
    if (this.hands.busy) {
      this.hands.drop(true)
      return true
    }
    if (this.hands.chosen !== null || this.tool) {
      this.hands.chosen = null
      this.tool = ''
      this.tell()
      return true
    }
    return false
  }
  /** Whatever is going to be seen for the first time later is drawn now, far too small to see: then the card has it ready. */
  private warm: Group | null = null
  private warmed = 0
  private prepare() {
    const { at } = this.eye
    if (!this.warm) {
      const clay = new Clay()
      new Mason(clay, new Map(), 0, -1).of(M.wood, '#ffffff').box(0, 0, 0, 1, 1, 1)
      this.warm = new Group()
      for (const m of [this.town.material, this.hands.pale, this.life.beamMat]) {
        const mesh = new Mesh(clay.geometry(), m)
        mesh.castShadow = m !== this.life.beamMat
        mesh.frustumCulled = false
        mesh.scale.setScalar(1e-4)
        this.warm.add(mesh)
      }
      this.group.add(this.warm)
    }
    this.warm.position.set(at.x, at.y, at.z + 1)
    this.life.early = [at.x, at.y, at.z + 1]
    if (++this.warmed > 24) {
      this.group.remove(this.warm)
      this.life.early = null
      for (const m of this.warm.children as Array<Mesh>) m.geometry.dispose()
    }
  }
  frame(dt: number) {
    clock.value += dt
    // The dark is for looking at the windows, not for building in: it is soon over.
    const { world } = this.stage
    if (world.playing && (world.hour > 22.2 || world.hour < 4.6)) world.hour += dt * 0.11
    if (this.warmed < 25) this.prepare()
    const { keys, camera } = this.stage
    const hold = this.hands.busy
    if (!hold && (keys.down('KeyQ') || keys.down('KeyE'))) this.learn('turn')
    // When all is done it goes round it once more, slowly, until somebody takes over.
    if (this.ended && this.eye.still && !this.hands.moving) this.eye.drift(dt * 0.07)
    // While one picks who comes first one sees all there is.
    if (this.scored && this.round.offer && !this.round.packs) this.eye.linger()
    this.eye.frame(
      dt,
      hold ? 0 : keys.x(),
      hold ? 0 : keys.y(),
      (keys.down('KeyQ') ? 1 : 0) - (keys.down('KeyE') ? 1 : 0),
      hold,
    )
    if (this.jolt > 0.001) {
      camera.position.z += Math.sin(clock.value * 60) * this.jolt
      this.jolt *= Math.exp(-dt * 16)
    }
    this.target.copy(this.eye.at)
    // What one puts down is sharp wherever it is; a picture may have its blur.
    this.blur = this.bare
    this.hands.frame(dt)
    this.town.frame(camera.position, this.hands.busy)
    this.life.frame(dt, this.hands.busy)
    this.icons.frame()
    if (this.scored && this.hands.growing) {
      const i = this.town.items.get(this.hands.growing)
      if (i) this.weigh(i, this.hands.rest)
    }
    const g = this.scored
      ? (this.hands.ghost ?? (this.hands.growing ? this.town.items.get(this.hands.growing) : null))
      : null
    void g
    this.onFrame?.()
  }
  /** The display keeps its marks on the picture. */
  onFrame?: (() => void) | undefined
  override end() {
    window.removeEventListener('keydown', this.key)
    window.removeEventListener('pagehide', this.bye)
    document.documentElement.classList.remove('build-photo')
    window.clearTimeout(this.timer)
    if (this.town.items.size || this.town.ways.size || this.round.packs) this.save()
    this.icons.end()
    this.life.dispose()
    this.hands.gone()
    this.hands.end()
    this.stage.world.root.remove(this.town.group)
    this.town.dispose()
  }
}
export const play: Play = { bare: true, start: (stage) => new Build(stage) }
