import { must } from '../../../core/must'
import { Group, type Material, type Mesh, Vector3 } from 'three'
import type { IconName } from '../../../core/icons'
import type { Level } from '../plan/build'
import { Flight, type Pose } from '../world/flight'
import { type P2, Rng } from '../streets/grid'
import type { Uniforms } from '../render/kit'
import { personGeometry, planeGeometry } from '../render/models'
import type { Steps } from '../plan/pace'
import type { Card } from '../ui/words'
import { CRAFT, isCraft, Squad } from './craft'
import type { Model } from './craft-parts'
import { water } from './errand-tools'
import { type Errand, ERRANDS } from './errands'
import { beam, Cloth, Ropes, rugGeometry } from './rig'
import { type Ask, BEAT, Course, lie, type Lie, Sites, type Top, smooth } from './routes'
import { Smoke } from './smoke'
import { type Air, blankAir, type Weather } from './weather'

/*
 * Who flies when. There are never two of a kind up at once, and whoever has been does not come back for a good while. Before
 * anybody takes off, the whole of their way is held against everybody else's: if two would meet, one goes higher, or later.
 */
export interface Flyer {
  id: string
  card: Card
  /** Seconds in the air. */
  life: number
  /** Room it needs round it. */
  r: number
  /** Where the first of them is, `t` seconds after it set out. */
  lead: (t: number, out: Lie, i?: number) => void
  /** How many of them others have to look out for. */
  count?: number
  /** Puts it all in its place. `k` is how big it is: it comes out of the distance and goes back there. */
  draw: (t: number, dt: number, k: number, sky: Skyway) => void
  distance: number
  outside?: number
  size?: number
  /** Can be told to come down early, when the weather turns: seconds it takes. */
  down?: number
  /** Said when it sets out. */
  news?: string
  born: number
  squads: Array<Squad>
  over?: () => void
}
export type Draft = Omit<Flyer, 'born' | 'squads' | 'id'>
export interface Skyway {
  u: Uniforms
  top: Top
  min: Vector3
  max: Vector3
  mid: Vector3
  long: number
  level: Level
  sites: Sites
  smoke: Smoke
  ropes: Ropes
  rays: Ropes
  cloth: Cloth
  flag: Cloth
  rug: Mesh
  lamp: ReturnType<typeof beam>
  rng: Rng
  weather: Weather
  hour: () => number
  /** Somewhere something went wrong, lately. */
  trouble: { x: number; y: number; z: number } | null
  /** Highest thing the airliners need. */
  busy: number
  /** Whether the water there is ice. */
  iced: (x: number, y: number, z: number) => boolean
  /** Try after try, each one is asked to go so much higher. */
  lift: number
  squad: (name: string, n?: number, colors?: Array<string>) => Squad
  /** Round about: `out` units outside of the part's edge, in that direction. */
  rim: (angle: number, out: number) => P2
  any: <T>(l: ReadonlyArray<T>) => T
  /** The same for a list that may be empty. */
  some: <T>(l: ReadonlyArray<T>) => T | undefined
  plot: (q: Omit<Ask, 'top'>) => Generator<unknown, Course | null, void>
}

/** Seconds after which something may be seen again. Nobody remembers a biplane from ten minutes ago. */
const REST = 420
const LINES: Array<{ icon: IconName; title: string; sub: string; color: string }> = [
  { icon: 'airplane-tilt', title: 'Datum Air 205', sub: 'Two engines, one reference', color: '#c8412d' },
  { icon: 'airplane-tilt', title: 'Micron Airways 3', sub: 'Small seats. Very accurate ones', color: '#2f6e7e' },
  { icon: 'airplane-tilt', title: 'Air Burr 88', sub: 'A little rough round the edges', color: '#e3a93c' },
  { icon: 'airplane-tilt', title: 'Fly Fillet', sub: 'No sharp turns', color: '#7a4f9e' },
  { icon: 'airplane-tilt', title: 'Swarfair', sub: 'Everything is extra. The wings were extra', color: '#e8622c' },
]
/** What else uses the runway. */
const FLEETS: Array<{ model: string; card: Omit<Card, 'text'>; text: Array<string>; colors: Array<string> }> = [
  {
    model: 'jumbo',
    card: { icon: 'airplane-takeoff', title: 'Transcontourial 1', sub: 'Two decks, four engines' },
    text: ['First class is upstairs. So is the coolant tank.', 'Cruises at 0.4 mm above everything.'],
    colors: ['#23405c', '#b3261e'],
  },
  {
    model: 'commuter',
    card: { icon: 'airplane', title: 'Peck Cycle Regional', sub: 'Up, down, up, down' },
    text: ['Eleven stops on a flight of two. Clears the chips at each one.'],
    colors: ['#3f8f5a', '#d4457a'],
  },
  {
    model: 'freighter',
    card: { icon: 'package', title: 'Heavy Stock Cargo', sub: 'Billets, bar ends, one cow' },
    text: ['Maximum takeoff weight: yes.', 'Everything on board is 6061 except the pilot.'],
    colors: ['#f0d35a', '#e2553a'],
  },
  {
    model: 'jetlet',
    card: { icon: 'airplane', title: 'Private jet', sub: 'The consultant is on board' },
    text: ['Flying in to say what the operator said on Monday.'],
    colors: ['#2b2f36', '#8a6420'],
  },
  {
    model: 'propliner',
    card: { icon: 'airplane-takeoff', title: 'The Old Constellation', sub: 'In service since Rev A' },
    text: ['Four engines. The captain knows each of them by its noise.', 'Smells of leather and way oil.'],
    colors: ['#c8412d', '#23405c'],
  },
  {
    model: 'dart',
    card: { icon: 'airplane-landing', title: 'Rapid 0', sub: 'G00, with passengers' },
    text: ['Gets there before the paperwork.', 'No feed rate. Only rapid.'],
    colors: ['#23405c', '#c8412d'],
  },
  {
    model: 'bush',
    card: { icon: 'airplane', title: 'Bush plane', sub: 'Lands on anything over 40 mm' },
    text: ['Bringing the mail, two chickens and a 10 mm socket. The wrong one.'],
    colors: ['#e2553a', '#3f7d8f', '#7fb84a'],
  },
]
const SHUT = [
  'Airport closed. Planes wait, pilots eat all the sandwiches',
  'All flights delayed until the sky is back in tolerance',
  'Runway shut. Departure board now says “no”',
]

export class Traffic {
  group = new Group()
  up: Array<Flyer> = []
  now = 0
  readonly way: Skyway
  onSay: (text: string) => void = () => {}
  private readonly last = new Map<string, number>()
  private wait = 3
  private job: { e: Errand; go: Generator<unknown, Draft | null, void>; tries: number } | null = null
  private readonly asked: Array<string> = []
  private readonly squads = new Map<string, Squad>()
  private using: Array<Squad> = []
  private line: { course: Course; when: number; from: number } | null = null
  private fleet = 0
  private colorIndex = 0
  private nextFlight = 4
  private shut = false
  private readonly l = lie()
  private readonly l2 = lie()
  readonly material: Material
  readonly min: Vector3
  readonly max: Vector3
  readonly top: Top
  constructor(
    level: Level,
    material: Material,
    u: Uniforms,
    min: Vector3,
    max: Vector3,
    top: Top,
    weather: Weather,
    hour: () => number,
    seed: number,
  ) {
    this.material = material
    this.min = min
    this.max = max
    this.top = top
    const size = max.clone().sub(min)
    const mid = min.clone().add(max).multiplyScalar(0.5)
    const smoke = new Smoke(u)
    const [ropes, rays] = [new Ropes(material, u, 60), new Ropes(material, u, 6, 2.6)]
    // One for the biplane, a bigger one for the airship.
    const [cloth, flag] = [new Cloth(u, 24, 2.1), new Cloth(u, 36, 3.1, 56)]
    const rug = rugGeometry()
    const lamp = beam()
    rug.visible = false
    this.group.add(smoke.mesh, ropes.mesh, rays.mesh, cloth.mesh, flag.mesh, rug, lamp)
    const rng = new Rng(seed)
    this.way = {
      u,
      top,
      min,
      max: max.clone(),
      mid,
      long: Math.max(size.x, size.y),
      level,
      sites: new Sites(min, max, top),
      smoke,
      ropes,
      rays,
      cloth,
      flag,
      rug,
      lamp,
      rng,
      weather,
      hour,
      iced: () => false,
      trouble: null,
      busy: max.z,
      lift: 0,
      squad: (name, n = 1, colors) => this.squad(name, n, colors),
      rim: (a, out) => {
        const [c, s] = [Math.cos(a), Math.sin(a)]
        const k = Math.min(size.x / 2 / Math.max(1e-3, Math.abs(c)), size.y / 2 / Math.max(1e-3, Math.abs(s))) + out
        return [mid.x + c * k, mid.y + s * k]
      },
      any: (l) => l[Math.floor(rng.next() * l.length) % l.length]!,
      some: (l) => l[Math.floor(rng.next() * l.length) % l.length],
      plot: (q) => Course.plot({ ...q, top }),
    }
  }

  private squad(name: string, n: number, colors?: Array<string>) {
    // Two flights with the same model need one each, or they would take turns being there.
    const busy = (s?: Squad) => !!s && (this.using.includes(s) || this.up.some((f) => f.squads.includes(s)))
    let key = `${name}${n}`
    while (busy(this.squads.get(key))) {
      key += '+'
    }
    let s = this.squads.get(key)
    if (!s) {
      const model: Model =
        name === 'airliner'
          ? { body: planeGeometry(), size: 2 }
          : name === 'person'
            ? { body: personGeometry(), size: 0.36 }
            : must(isCraft(name) ? CRAFT[name] : undefined, `craft ${name}`)()
      s = new Squad(model, n, this.material, colors)
      this.squads.set(key, s)
    } else {
      colors?.forEach((c, i) => must(s, 's').paint(i, c))
    }
    this.using.push(s)
    return s
  }

  /** Looks for places to go, and works out the way in and out of the airport. */
  *open(): Steps {
    yield* this.way.sites.find()
    // Nobody flies a kite standing in a lake.
    const { wet } = water(this.way.level)
    const { sites, max, level } = this.way
    // And not in the room that is kept free round the big wheel either: there must be ground.
    const ground = (s: { x: number; y: number; z: number }, r: number) =>
      (
        [
          [0, 0],
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r],
        ] as const
      ).every(([a, b]) => Math.abs(level.field.heightAt(s.x + a, s.y + b) - s.z) < 0.8)
    sites.open = sites.open.filter((s) => wet(s.x, s.y) === null && ground(s, Math.min(3, s.r * 0.6)))
    sites.cliffs = sites.cliffs.filter((s) => ground(s, 0))
    // Some towers are higher than the part.
    max.z = Math.max(max.z, sites.peak)
    this.way.busy = max.z
    const strip = this.way.level.runway
    if (strip) {
      const f = new Flight(strip, this.top, this.max.z + 9)
      yield
      if (f.way.length !== 0) {
        this.line = this.approach(f)
      }
      this.way.busy = f.way.reduce((z, p) => Math.max(z, p.z), max.z)
    }
    // One of everything that is drawn in a way of its own, so its program is there before it is.
    this.squad('biplane', 1)
    this.group.add(must(this.squads.get('biplane1')).group)
    yield
    // Somebody is always up already when you come.
    const { way: w } = this
    for (let i = 0; i < 3; i++) {
      const e = this.choose(w.hour(), w.weather.at(w.mid.x, w.mid.y, this.air))
      if (!e) {
        break
      }
      // A dragon is not the first thing you see.
      if (e.weight < 0.4) {
        continue
      }
      this.using = []
      const go = e.plan(w)
      let r = go.next()
      while (!r.done) {
        yield
        r = go.next()
      }
      if (!r.value) {
        this.last.set(e.id, this.now - REST * 0.7)
        continue
      }
      // Near the city, and with most of it still to come.
      let near = 0
      while (near < r.value.life * 0.6) {
        r.value.lead(near, this.l)
        if (Math.hypot(this.l.x - w.mid.x, this.l.y - w.mid.y) < w.long * 0.5 + 70 - i * 25) {
          break
        }
        near += 0.5
      }
      if (this.free(r.value, this.now - near)) {
        this.launch(e.id, r.value, this.using).born -= near
      }
      yield
    }
    if (this.line) {
      this.land()
      const f = this.up[this.up.length - 1]
      if (f?.id.startsWith('runway')) {
        f.born -= Math.max(0, this.line.when - 12)
      }
    }
  }

  /** From far away onto the runway, along it, off again and away. Nobody goes round in circles all day. */
  private approach(f: Flight): Traffic['line'] {
    const p: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, up: 0 }
    const level = (from: number, to: number) => {
      for (let t = from; from < to ? t < to : t > to; t += from < to ? 0.2 : -0.2) {
        f.at(t, p)
        if (Math.abs(p.bank) < 0.02) {
          return t
        }
      }
      return null
    }
    const way = (t: number, out: 1 | -1) => {
      f.at(t, p)
      const start = { ...p }
      for (const slope of [0.07, 0.15, 0.26, 0.4]) {
        for (const bend of [0, 1 / 90, -1 / 90, 1 / 50, -1 / 50, 1 / 32, -1 / 32]) {
          const list: Array<Lie> = []
          let { x, y, yaw } = start
          let z = start.z
          let ok = true
          const step = 21 * BEAT
          for (let s = 0; s < 520 && ok; s += step) {
            const k = smooth(0, 30, s) * (s < 170 ? 1 : 1 - smooth(170, 210, s))
            yaw += bend * k * step * out
            x += Math.cos(yaw) * step * out
            y += Math.sin(yaw) * step * out
            z += slope * smooth(0, 24, s) * step
            for (const [u, v] of [
              [0, 0],
              [2, 2],
              [-2, 2],
              [2, -2],
              [-2, -2],
            ] as const) {
              if (this.top(x + u, y + v) + 2.4 > z) {
                ok = false
              }
            }
            list.push({
              x,
              y,
              z,
              yaw,
              pitch: Math.atan(slope) * smooth(0, 24, s) * out * 0.9 + 0.03,
              bank: -bend * 28 * k,
            })
            if (Math.hypot(x - this.way.mid.x, y - this.way.mid.y) > this.way.long * 0.5 + 330) {
              break
            }
          }
          if (ok) {
            return list
          }
        }
      }
      return null
    }
    const T = f.time
    // The middle of the way downwind is straight and level: leave there, and join there.
    for (const [a, b] of [
      [0.42, 0.55],
      [0.3, 0.7],
      [0.5, 0.5],
      [0.25, 0.8],
    ] as const) {
      const [t1, t0] = [level(T * a, T * 0.75), level(-T * (1 - b), -T * 0.8)]
      if (t1 === null || t0 === null) {
        continue
      }
      const [out, back] = [way(t1, 1), way(t0, -1)]
      if (!out || !back) {
        continue
      }
      const list = [...back.reverse()]
      for (let t = t0; t < t1; t += BEAT) {
        f.at(t, p)
        list.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, bank: p.bank })
      }
      list.push(...out)
      return { course: Course.of(list), when: back.length * BEAT - t0, from: 0 }
    }
    return null
  }

  /** Where something went wrong: some come at once, others come to film them. */
  alarm(x: number, y: number, z: number) {
    const w = this.way
    if (w.trouble && Math.hypot(w.trouble.x - x, w.trouble.y - y) < 12) {
      return
    }
    w.trouble = { x, y, z }
    this.calm = this.now + 80
    for (const id of ['police', 'news', 'bomber']) {
      if (!this.up.some((f) => f.id === id) && this.now - (this.last.get(id) ?? -99) > 45 && !this.asked.includes(id)) {
        this.asked.push(id)
      }
    }
    this.wait = Math.min(this.wait, 1)
  }
  private calm = 0

  /** Would these two ever get too close? */
  private free(d: Draft, born: number) {
    const [a, b] = [this.l, this.l2]
    for (const f of this.up) {
      const room = d.r + f.r + 1.5
      const [from, to] = [Math.max(born, this.now), Math.min(born + d.life, f.born + f.life)]
      // As far apart as they are, so long nothing can happen: that is when to look again.
      let near: number
      for (let t = from; t < to; t += Math.max(0.12, near / 75)) {
        near = Infinity
        for (let i = 0; i < (d.count ?? 1); i++) {
          d.lead(t - born, a, i)
          for (let j = 0; j < (f.count ?? 1); j++) {
            f.lead(t - f.born, b, j)
            near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - room)
            if (near < 0) {
              return false
            }
          }
        }
      }
    }
    return true
  }
  private launch(id: string, d: Draft, squads: Array<Squad>) {
    const f: Flyer = { ...d, id, born: this.now, squads }
    for (const s of squads) {
      this.group.add(s.group)
      s.group.visible = true
    }
    this.up.push(f)
    this.last.set(id, this.now)
    if (d.news) {
      this.onSay(d.news)
    }
    return f
  }

  /** What may fly now, and how much it wants to. */
  private eager(e: Errand, air: Air, h: number) {
    if (this.up.some((f) => f.id === e.id)) {
      return 0
    }
    const since = this.now - (this.last.get(e.id) ?? -1e9)
    if (since < (e.rest ?? REST)) {
      return 0
    }
    const [a, b] = e.hours
    if (a < b ? h < a || h > b : h < a && h > b) {
      return 0
    }
    if (
      e.storm
        ? air.storm < 0.5
        : air.storm > 0.35 ||
          air.wind > (e.wind ?? 0.62) ||
          air.rain > (e.rain ?? 0.35) ||
          air.snow > (e.snow ?? 0.5) ||
          air.fog > 0.75 ||
          air.dust > 0.4
    ) {
      return 0
    }
    if (e.months && !e.months.includes(new Date().getMonth() + 1)) {
      return 0
    }
    return e.weight * (since > 1e8 ? 3 : 1)
  }
  /** How many there should be at this hour. */
  private want(h: number, air: Air) {
    const day = h < 4.5 ? 1.6 : h < 6 ? 3 : h < 9 ? 5.5 : h < 17 ? 6.5 : h < 20 ? 7 : h < 23.5 ? 4.5 : 2
    return day * (1 - 0.7 * Math.max(air.storm, smooth(0.6, 0.9, air.wind), smooth(0.4, 0.8, air.dust)))
  }

  private choose(h: number, air: Air) {
    const l = ERRANDS.map((q) => [q, this.eager(q, air, h)] as const).filter(([, k]) => k > 0)
    let k = this.way.rng.next() * l.reduce((n, [, q]) => n + q, 0)
    return l.find(([, q]) => (k -= q) < 0)?.[0]
  }

  /** One in particular, now. Null if this part has no place for it. */
  call(id: string): Flyer | null {
    const here = this.up.find((f) => f.id === id)
    if (here) {
      return here
    }
    if (id.startsWith('runway')) {
      this.land(true, id.split(':')[1])
      return this.up.find((f) => f.id.startsWith('runway')) ?? null
    }
    const e = ERRANDS.find((q) => q.id === id)
    if (!e) {
      return null
    }
    for (let i = 0; i < 8; i++) {
      this.way.lift = i * 7
      this.using = []
      const go = e.plan(this.way)
      let r = go.next()
      while (!r.done) {
        r = go.next()
      }
      if (r.value && this.free(r.value, this.now)) {
        return this.launch(id, r.value, this.using)
      }
    }
    return null
  }

  private land(force = false, model?: string) {
    const { line } = this
    if (!line) {
      return
    }
    const n = this.fleet
    // An airliner every other time, and somebody else in between.
    const other = FLEETS[(n >> 1) % FLEETS.length]
    const pick = model ? (FLEETS.find((f) => f.model === model) ?? null) : n % 2 !== 0 ? other : null
    const airline = LINES[(n >> 1) % LINES.length]!
    const color = pick ? pick.colors[this.colorIndex % pick.colors.length]! : airline.color
    this.using = []
    const id = `runway:${pick?.model ?? airline.title}`
    const life = line.course.time
    const lead = (t: number, out: Lie) => void line.course.lieAt(t, out)
    const card: Card = pick
      ? { ...pick.card, text: this.way.any(pick.text) }
      : {
          ...airline,
          text: this.way.any([
            'Seat backs upright, parts deburred.',
            'Now boarding all groups. There is one group.',
            'Your luggage is within 0.5 mm of you.',
            'In the unlikely event of a landing on water, that is coolant.',
          ]),
        }
    const squad = this.squad(pick?.model ?? 'airliner', 1, [color])
    const d: Draft = {
      card,
      life,
      r: 2.6,
      lead,
      distance: 13,
      outside: 1.6,
      size: 1.6,
      draw: (t, _dt, k) => {
        lead(t, this.l)
        squad.set(0, this.l, k, t)
      },
    }
    if (!force && !this.free(d, this.now)) {
      return false
    }
    this.fleet++
    this.colorIndex++
    this.launch(id, d, this.using)
    return true
  }

  update(dt: number) {
    const { way: w } = this
    this.now += dt
    const h = w.hour()
    const air = w.weather.at(w.mid.x, w.mid.y, this.air)
    if (dt > 0) {
      this.direct(dt, h, air)
    }
    for (const f of this.up) {
      const t = this.now - f.born
      const k = Math.min(smooth(0, 1.6, t), smooth(0, 1.4, f.life - t))
      f.draw(Math.min(t, f.life - 0.01), dt, k, w)
      // Whoever cannot stand this weather comes down.
      const down = f.down ?? 0
      if (
        down !== 0 &&
        f.life - t > down + 1 &&
        (air.storm > 0.4 || air.wind > 0.7 || air.rain > 0.4 || air.dust > 0.4)
      ) {
        f.life = t + down
      }
    }
    const gone = this.up.filter((f) => this.now - f.born >= f.life)
    if (gone.length !== 0) {
      this.up = this.up.filter((f) => !gone.includes(f))
      for (const f of gone) {
        f.over?.()
        for (const s of f.squads) {
          if (!this.up.some((q) => q.squads.includes(s))) {
            s.group.visible = false
          }
        }
      }
    }
    w.ropes.draw()
    w.rays.draw()
  }
  private readonly air: Air = blankAir()
  light(c: Parameters<Smoke['update']>[0], away: number) {
    this.way.smoke.update(c, away)
  }

  private direct(dt: number, h: number, air: Air) {
    const { way: w } = this
    if (w.trouble && this.now > this.calm) {
      w.trouble = null
    }
    // ---- the airport
    const bad =
      air.storm > 0.45 || air.wind > 0.78 || air.fog > 0.72 || air.dust > 0.35 || (air.snow > 0.7 && air.wind > 0.5)
    if (this.line && bad !== this.shut) {
      this.shut = bad
      if (bad) {
        this.onSay(w.any(SHUT))
      }
    }
    this.nextFlight -= dt
    if (this.nextFlight < 0 && this.line) {
      if (bad) {
        this.nextFlight = 6
      } else {
        this.nextFlight = this.land() ? (h < 5 || h > 23 ? 70 : 26) + w.rng.next() * 18 : 4
      }
    }
    // ---- everybody else, a little work at a time
    if (this.job) {
      const until = performance.now() + 1.2
      while (this.job && performance.now() < until) {
        const r = this.job.go.next()
        if (!r.done) {
          continue
        }
        const { e, tries }: { e: Errand; tries: number } = this.job
        const d = r.value
        if (d && this.free(d, this.now)) {
          this.launch(e.id, d, this.using)
          this.job = null
          this.wait = 3 + w.rng.next() * 5
        } else if (tries < 5) {
          w.lift = (tries + 1) * 7
          this.using = []
          this.job = { e, go: e.plan(w), tries: tries + 1 }
        } else {
          this.last.set(e.id, this.now - REST * 0.7)
          this.job = null
          this.wait = 1.5
        }
      }
      return
    }
    this.wait -= dt
    if (this.wait > 0) {
      return
    }
    this.wait = 1.5
    let e: Errand | undefined
    if (this.asked.length !== 0) {
      const id = this.asked.shift()
      e = ERRANDS.find((q) => q.id === id)
    } else {
      // Whoever is on the way out does not count any more.
      if (
        this.up.length > 11 ||
        this.up.filter((f) => !f.id.startsWith('runway') && this.now - f.born < f.life - 22).length >= this.want(h, air)
      ) {
        return
      }
      e = this.choose(h, air)
    }
    if (!e || this.up.some((f) => f.id === e.id)) {
      return
    }
    w.lift = 0
    this.using = []
    this.job = { e, go: e.plan(w), tries: 0 }
  }

  /** Where one of them is, for a camera or a finger. */
  at(f: Flyer, out: Vector3) {
    f.lead(Math.min(this.now - f.born, f.life), this.l)
    return out.set(this.l.x, this.l.y, this.l.z)
  }
  follow(f: Flyer) {
    const [p, dir] = [new Vector3(), new Vector3(1, 0, 0)]
    const l = lie()
    return {
      distance: f.distance,
      outside: f.outside ?? 1.2,
      // Down, or on its way into the distance: nothing to see there.
      gone: () => {
        const t = this.now - f.born
        if (!this.up.includes(f)) {
          return true
        }
        f.lead(Math.min(t, f.life), l)
        const { mid, long } = this.way
        const [x, y] = [l.x - mid.x, l.y - mid.y]
        return Math.hypot(x, y) > long * 0.5 + 120 && x * Math.cos(l.yaw) + y * Math.sin(l.yaw) > 0
      },
      position: () => {
        f.lead(Math.min(this.now - f.born, f.life), l)
        dir
          .set(Math.cos(l.yaw) * Math.cos(l.pitch), Math.sin(l.yaw) * Math.cos(l.pitch), Math.sin(l.pitch) * 0.6)
          .normalize()
        return { p: p.set(l.x, l.y, l.z), dir }
      },
    }
  }
  /** Everything a finger can point at. */
  *seen(): Generator<[Flyer, Vector3, number]> {
    for (const f of this.up) {
      for (let i = 0; i < (f.count ?? 1); i++) {
        f.lead(Math.min(this.now - f.born, f.life), this.l, i)
        yield [f, new Vector3(this.l.x, this.l.y, this.l.z), f.size ?? Math.min(2.4, f.r * 0.6)]
      }
    }
  }
  private shown: Flyer | null = null
  /** One of those that are up and near, another one than last time. */
  someone(): Flyer | null {
    const { mid, long } = this.way
    // Near the city now, and not on the way out of the picture.
    const by = (f: Flyer, t: number) => {
      f.lead(Math.min(t, f.life), this.l)
      return Math.hypot(this.l.x - mid.x, this.l.y - mid.y)
    }
    const near = this.up.filter((f) => {
      const t = this.now - f.born
      return t > 1 && f.life - t > 20 && by(f, t) < long * 0.5 + 150 && by(f, t + 14) < long * 0.5 + 110
    })
    const list = near.filter((f) => f !== this.shown)
    const l = list.length !== 0 ? list : near
    return (this.shown = l.length !== 0 ? l[Math.floor(Math.random() * l.length)]! : null)
  }
  dispose() {
    for (const s of this.squads.values()) {
      s.dispose()
    }
  }
}
