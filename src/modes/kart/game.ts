// The rules of a race, without a picture: karts, driving, items, hazards and the computer drivers.
import { or } from '../../core/must'
import { Vector3 } from 'three'
import { seeded } from '../../core/random'
import { AIR, at, clamp, index, mod, type Path } from './path'
import {
  type CLASSES,
  type Box,
  type Controls,
  type GameEvent,
  type ItemId,
  type Kart,
  type Mover,
  RACERS,
  type Thing,
} from './state'
import type { Spot, Track } from './track'

/** How close two karts can get. Everything is in mm and seconds. */
const BUMP = 2.1
const GRAVITY = 110

const a_ = new Vector3()
const b_ = new Vector3()
const t_ = new Vector3()
const s_ = new Vector3()
const n_ = new Vector3()
const FALL = 0.45
const CARRY = 0.85

export class Game {
  time = 0
  /** Counts up through the 3-2-1; the race runs from 0 on. */
  clock = -4
  phase: 'grid' | 'race' | 'done' = 'grid'
  karts: Array<Kart> = []
  player: Kart
  things: Array<Thing> = []
  boxes: Array<Box> = []
  movers: Array<Mover> = []
  events: Array<GameEvent> = []
  auto = false
  stats = { falls: 0, walls: 0, hits: 0, shortcuts: 0, leads: 0, rough: 0, signs: 0, drift3: 0 }
  private leader = -1
  private readonly random: () => number
  private nextId = 1
  private readonly line: Array<Float32Array>
  private gasAt = 99
  private wasDrift = false
  private lastLevel = 0
  private lastSign = ''

  readonly track: Track
  readonly level: (typeof CLASSES)[number]
  constructor(track: Track, player: string, level: (typeof CLASSES)[number], seed = 1) {
    this.track = track
    this.level = level
    this.random = seeded(seed * 31 + 7)
    // Racing line: lean into the bends that are coming.
    this.line = track.paths.map((p) => {
      const get = (i: number) => (p.closed ? mod(i, p.n) : clamp(i, 0, p.n - 1))
      const raw = Float32Array.from({ length: p.n }, (_, i) => {
        let sum = 0
        for (let k = -4; k <= 14; k++) {
          sum += p.bend[get(i + k)]!
        }
        return clamp((sum / 19) * 28, -1, 1) * Math.max(0, p.half[i]! - 1.3) * 0.7
      })
      return raw.map((_, i) => {
        let sum = 0
        for (let k = -9; k <= 9; k++) {
          sum += raw[get(i + k)]!
        }
        return sum / 19
      })
    })
    const me = RACERS.find((r) => r.id === player) ?? RACERS[0]!
    const field = [...RACERS.filter((r) => r !== me).sort(() => this.random() - 0.5), me]
    this.karts = field.map((racer, i) => {
      const s = -(4.5 + i * 3.3)
      return {
        index: i,
        racer,
        human: racer === me,
        path: 0,
        s: mod(s, track.length),
        t: (i % 2 !== 0 ? 1 : -1) * 1.7,
        a: 0,
        alt: 0,
        altV: 0,
        speed: 0,
        pos: new Vector3(),
        normal: new Vector3(),
        forward: new Vector3(),
        up: new Vector3(),
        progress: s,
        lap: 0,
        place: i + 1,
        rough: false,
        flying: false,
        steer: 0,
        drift: 0,
        charge: 0,
        level: 0,
        boost: 0,
        boostPower: 1,
        spin: 0,
        safe: 0,
        slick: 0,
        stun: 0,
        chips: 0,
        gold: 0,
        trick: 0,
        tricked: false,
        tow: 0,
        item: null,
        uses: 0,
        roulette: 0,
        knock: 0,
        squash: 1,
        squashV: 0,
        yaw: 0,
        roll: 0,
        twirl: 0,
        lapStart: 0,
        laps: [],
        finished: 0,
        skill: level.skill + (this.random() - 0.5) * 0.05 - i * 0.004,
        lane: (this.random() - 0.5) * 3.4,
        think: 2 + this.random() * 4,
        wheel: 0,
        falling: -1,
        carried: 0,
        sink: 0,
        fromPos: new Vector3(),
        mind: this.random(),
      }
    })
    this.player = this.karts[this.karts.length - 1]!
    for (const k of this.karts) {
      this.pose(k)
      k.up.copy(k.normal)
    }
    this.boxes = track.boxes.map((b) => {
      const box: Box = { ...b, pos: new Vector3(), up: new Vector3(), forward: new Vector3(), gone: 0 }
      at(track.paths[b.path]!, b.s, b.t, box.pos, box.up, box.forward)
      return box
    })
    this.movers = track.hazards.map((h, i) => {
      const half = track.paths[h.path]!.half[index(track.paths[h.path]!, h.s0)]!
      return {
        ...h,
        s: h.kind === 'jet' ? (h.s0 + h.s1) / 2 : h.s0,
        t: 0,
        r: h.kind === 'mill' ? clamp(half * 0.45, 1.3, 2.6) : 1.6,
        on: true,
        way: 1,
        phase: i * 1.3,
      }
    })
  }

  private emit(event: GameEvent) {
    this.events.push(event)
  }
  private pathOf(k: { path: number }): Path {
    return this.track.paths[k.path]!
  }

  /** Karts from first to last. */
  get ranking() {
    return [...this.karts].sort((a, b) => a.place - b.place)
  }

  /** The place on the main road that counts as level with this one. */
  mainS(path: number, s: number) {
    if (path === 0) {
      return s
    }
    const f = this.track.forks[path - 1]!
    return mod(f.s0 + clamp(s / f.path.length, 0, 1) * mod(f.s1 - f.s0, this.track.length), this.track.length)
  }
  /** How far `b` is ahead of `a`, mm of main road. */
  ahead(a: Spot, b: Spot) {
    const n = this.track.length
    if (a.path === b.path && a.path !== 0) {
      return b.s - a.s
    }
    return mod(this.mainS(b.path, b.s) - this.mainS(a.path, a.s) + n / 2, n) - n / 2
  }

  step(dt: number, controls: Controls) {
    this.time += dt
    const before = this.clock
    this.clock += dt
    if (this.phase === 'grid') {
      for (const n of [3, 2, 1]) {
        if (before < -n && this.clock >= -n) {
          this.emit({ type: 'count', n })
        }
      }
      this.gasAt = controls.gas > 0 ? Math.min(this.gasAt, this.clock) : 99
      if (this.clock >= 0) {
        this.phase = 'race'
        this.emit({ type: 'count', n: 0 })
        for (const k of this.karts) {
          if (!k.human && this.random() < 0.35) {
            this.boost(k, 0.6, 1.3)
          }
        }
        // Gas pressed as the 1 goes: rocket start. Held from too early: a puff of smoke.
        if (this.auto || (this.gasAt > -1.25 && this.gasAt < -0.35)) {
          this.boost(this.player, 1.1, 1.45)
          this.emit({ type: 'rocket', kart: this.player })
        } else if (this.gasAt < -1.9) {
          this.player.stun = 0.9
          this.emit({ type: 'stall', kart: this.player })
        }
      }
    }
    const running = this.phase !== 'grid'
    this.moveHazards(dt)
    for (const k of this.karts) {
      this.timers(k, dt)
      if (k.falling >= 0 || k.carried > 0) {
        this.recover(k, dt)
      } else if (k.human) {
        this.drive(k, dt, k.finished !== 0 || this.auto ? this.autopilot(k) : controls, running)
      } else {
        this.pilot(k, dt, running)
      }
      this.touch(k)
      this.count(k)
    }
    this.bumps(dt)
    this.fly(dt)
    for (const box of this.boxes) {
      box.gone = Math.max(0, box.gone - dt)
    }
    const order = [...this.karts].sort((a, b) =>
      a.finished !== 0 && b.finished !== 0
        ? a.finished - b.finished
        : a.finished !== 0
          ? -1
          : b.finished !== 0
            ? 1
            : b.progress - a.progress,
    )
    order.forEach((k, i) => (k.place = i + 1))
    if (this.phase === 'race' && order[0]!.index !== this.leader) {
      if (this.leader >= 0) {
        this.stats.leads++
      }
      this.leader = order[0]!.index
    }
    if (this.phase === 'race' && this.player.finished !== 0) {
      this.phase = 'done'
    }
  }

  private timers(k: Kart, dt: number) {
    for (const key of ['boost', 'safe', 'slick', 'stun', 'chips', 'gold', 'trick'] as const) {
      k[key] = Math.max(0, k[key] - dt)
    }
    if (k.spin > 0) {
      k.spin = Math.max(0, k.spin - dt)
      k.twirl += dt * (4 + k.spin * 13)
      if (k.spin === 0) {
        k.twirl = 0
        k.safe = 1.6
      }
    }
    if (k.roulette > 0) {
      k.roulette -= dt
      if (k.roulette <= 0) {
        k.item = this.draw(k)
        k.uses = k.item === 'feed3' ? 3 : 1
        this.emit({ type: 'gotItem', kart: k })
      }
    }
    // A spring for hops and hits.
    k.squashV += ((1 - k.squash) * 420 - k.squashV * 17) * dt
    k.squash = clamp(k.squash + k.squashV * dt, 0.45, 1.5)
    k.wheel += (k.speed * dt) / 0.4
  }

  boost(k: Kart, seconds: number, power: number) {
    k.boostPower = Math.max(k.boost > 0 ? k.boostPower : 1, power)
    k.boost = Math.max(k.boost, seconds)
    k.squashV -= 4
  }

  hurt(k: Kart, seconds = 1) {
    if (k.gold > 0 || k.safe > 0 || k.spin > 0 || k.carried > 0 || k.falling >= 0) {
      return false
    }
    k.spin = seconds
    k.drift = 0
    k.charge = 0
    k.boost = 0
    if (!k.flying) {
      k.altV = 16
      k.alt = Math.max(k.alt, 0.01)
    }
    k.squashV -= 9
    if (k.human) {
      this.stats.hits++
    }
    this.emit({ type: 'hit', kart: k })
    return true
  }

  private topSpeed(k: Kart) {
    const p = this.pathOf(k)
    let top = this.level.speed * (1 - 0.05 * p.T[index(p, k.s)]!.z)
    if (k.gold > 0) {
      top *= 1.16
    }
    if (k.chips > 0 && !k.human) {
      top *= 0.78
    }
    if (k.slick > 0) {
      top *= 0.8
    }
    if (k.tow > 0.5) {
      top *= 1.07
    }
    if (k.boost > 0) {
      top *= k.boostPower
    }
    if (k.rough && k.boost <= 0 && k.gold <= 0) {
      top *= 0.66
    }
    return top
  }

  /** Where the kart is in space. */
  private pose(k: Kart) {
    const p = this.pathOf(k)
    at(p, k.s, k.t, k.pos, k.normal, t_, s_)
    k.forward.copy(t_).multiplyScalar(Math.cos(k.a)).addScaledVector(s_, Math.sin(k.a)).normalize()
    if (k.sink !== 0) {
      k.pos.addScaledVector(k.normal, -k.sink)
    }
  }

  /** Along and across the road for one step, with edges, walls, gaps and forks. `slide` is extra sideways speed. */
  private advance(k: Kart, dt: number, slide: number) {
    const p = this.pathOf(k)
    const i = index(p, k.s)
    const before = this.mainS(k.path, k.s)
    const move = (k.speed * Math.cos(k.a) * dt) / clamp(1 - p.bend[i]! * k.t, 0.55, 1.6)
    k.s += move
    if (p.closed) {
      k.s = mod(k.s, p.length)
    }
    k.t += (k.speed * Math.sin(k.a) + slide + k.knock) * dt
    k.knock *= Math.exp(-dt * 5)

    // Off the ground?
    const j = index(p, k.s)
    const air = p.kind[j] === AIR
    if (air && !k.flying) {
      k.flying = true
      k.altV = clamp(k.altV, 0, 5)
      if (k.speed > 25) {
        this.emit({ type: 'leap', kart: k })
        k.trick = 0.7
        k.tricked = true
      }
    }
    if (air) {
      let span = 1
      for (let d = 1; p.kind[index(p, k.s + d)] === AIR && d < 200; d++) {
        span++
      }
      for (let d = 1; p.kind[index(p, k.s - d)] === AIR && d < 200; d++) {
        span++
      }
      // Flown as drawn at three quarters of full speed; faster goes higher, slower drops short.
      const v0 = this.level.speed * 0.74
      const g = 7 / (span / v0) ** 2
      k.altV += g * (clamp((k.speed / v0) ** 2, 0, 1.8) - 1) * dt
      k.alt += k.altV * dt
      // Hit in mid air, it may never get across.
      if (k.alt < -9) {
        this.fall(k)
      }
    } else if (k.flying && k.alt < -1) {
      this.fall(k)
    } else {
      k.flying = false
      if (k.alt > 0 || k.altV > 0) {
        k.altV -= GRAVITY * dt
        k.alt += k.altV * dt
      }
      if (k.alt <= 0) {
        if (k.altV < -6 || k.tricked) {
          k.squashV -= clamp(-k.altV * 0.3, 3, 10)
          if (k.tricked && k.spin <= 0) {
            this.boost(k, 0.6, 1.28)
            this.emit({ type: 'trickLand', kart: k })
          } else {
            this.emit({ type: 'land', kart: k })
          }
          k.tricked = false
        }
        k.alt = 0
        k.altV = 0
      }
    }

    this.fork(k)

    // The sides.
    const q = this.pathOf(k)
    const m = index(q, k.s)
    const side = k.t < 0 ? 0 : 1
    const sign = side !== 0 ? 1 : -1
    const over = Math.abs(k.t) - q.edge[side][m]!
    k.rough = !k.flying && k.alt < 0.3 && Math.abs(k.t) > q.half[m]! + 0.4
    if (over > 0 && !k.flying) {
      if ((q.drop[side][m] ?? 0) !== 0 && k.human) {
        if (over > 0.7) {
          this.fall(k)
        }
      } else {
        // Slide along it.
        const into = Math.sin(k.a) * sign
        k.t -= sign * Math.min(over, Math.max(0.02, over * 0.5 + 6 * dt))
        if (over > 2.5) {
          k.t = sign * q.edge[side][m]!
        }
        if (into > 0.03) {
          const hard = into * k.speed
          k.a -= sign * Math.min(Math.abs(k.a), into * 0.9 + 0.02)
          k.speed *= 1 - Math.min(0.2, into * 0.3)
          if (hard > 9 && k.knock * -sign < 4) {
            k.knock = -sign * Math.min(9, hard * 0.3)
            k.squashV -= 3
            if (k.human) {
              this.stats.walls++
            }
            this.emit({ type: 'wall', kart: k })
          }
        }
      }
    }
    k.progress +=
      mod(this.mainS(k.path, k.s) - before + this.track.length / 2, this.track.length) - this.track.length / 2
    this.pose(k)
  }

  /** Changes road where two overlap: whichever has the kart nearer its middle. */
  private fork(k: Kart) {
    const { track } = this
    const reach = 34
    if (k.path === 0) {
      for (const f of track.forks) {
        const into = mod(k.s - f.s0 + track.length / 2, track.length) - track.length / 2
        if (into < 0.5 || into > reach) {
          continue
        }
        const near = this.project(f.path, k, 0, into + 8)
        if (
          near &&
          Math.abs(near.t) / near.half < (Math.abs(k.t) / this.pathOf(k).half[index(this.pathOf(k), k.s)]!) * 0.85
        ) {
          this.hop(k, f.path, near)
          if (k.human) {
            this.stats.shortcuts++
          }
          this.emit({ type: 'shortcut', kart: k })
        }
      }
      return
    }
    const f = track.forks[k.path - 1]!
    const p = f.path
    if (k.s > reach && k.s < p.length - reach) {
      return
    }
    const guess = k.s < p.length / 2 ? f.s0 + k.s : f.s1 - (p.length - k.s)
    const near = this.project(track.main, k, guess - 12, guess + 12)
    if (!near) {
      return
    }
    if (k.s > p.length - 1.2 || Math.abs(near.t) / near.half < (Math.abs(k.t) / p.half[index(p, k.s)]!) * 0.85) {
      this.hop(k, track.main, near)
    }
  }

  private project(p: Path, k: Kart, from: number, to: number) {
    at(this.pathOf(k), k.s, k.t, a_, n_)
    let best = -1
    let least = 30
    for (let s = from; s <= to; s += p.ds) {
      if (!p.closed && (s < 0 || s > p.length)) {
        continue
      }
      const i = index(p, s)
      const d = p.C[i]!.distanceToSquared(a_)
      if (d < least && p.N[i]!.dot(n_) > 0.5) {
        least = d
        best = i
      }
    }
    if (best < 0) {
      return null
    }
    b_.subVectors(a_, p.C[best]!)
    return { s: best * p.ds + b_.dot(p.T[best]!), t: b_.dot(p.S[best]!), half: p.half[best]!, i: best }
  }
  private hop(k: Kart, p: Path, near: { s: number; t: number; i: number }) {
    k.path = p.id
    k.s = p.closed ? mod(near.s, p.length) : clamp(near.s, 0, p.length)
    k.t = near.t
    k.a = clamp(Math.atan2(k.forward.dot(p.S[near.i]!), k.forward.dot(p.T[near.i]!)), -1.1, 1.1)
  }

  private fall(k: Kart) {
    if (k.falling >= 0 || k.carried > 0) {
      return
    }
    k.falling = 0
    k.drift = 0
    k.boost = 0
    k.charge = 0
    k.tricked = false
    if (k.human) {
      this.stats.falls++
    }
    this.emit({ type: 'fall', kart: k })
  }
  /** The R key. */
  rescue(k: Kart) {
    if (k.falling < 0 && k.carried <= 0) {
      this.lift(k)
    }
  }
  private lift(k: Kart) {
    k.falling = -1
    k.carried = CARRY
    k.fromPos.copy(k.pos).addScaledVector(k.normal, k.alt)
    // Never put down in a gap: on to the far side of it.
    const p = this.pathOf(k)
    const before = this.mainS(k.path, k.s)
    for (let d = 0; d < 200 && (p.kind[index(p, k.s)] === AIR || p.kind[index(p, k.s + 3)] === AIR); d++) {
      k.s += p.ds
    }
    if (p.closed) {
      k.s = mod(k.s, p.length)
    }
    k.progress +=
      mod(this.mainS(k.path, k.s) - before + this.track.length / 2, this.track.length) - this.track.length / 2
    k.t = 0
    k.a = 0
    k.sink = 0
    k.alt = k.altV = 0
    k.flying = false
    k.speed = 0
    this.emit({ type: 'carry', kart: k })
  }
  /** Over the edge: a short drop, then a magnet brings it back. */
  private recover(k: Kart, dt: number) {
    if (k.falling >= 0) {
      k.falling += dt
      k.t += Math.sign(k.t) * 5 * dt
      k.sink += (6 + k.falling * 60) * dt
      k.twirl += dt * 6
      const p = this.pathOf(k)
      k.s = p.closed ? mod(k.s + k.speed * 0.4 * dt, p.length) : clamp(k.s + k.speed * 0.4 * dt, 0, p.length)
      this.pose(k)
      this.ease(k, dt)
      if (k.falling > FALL) {
        this.lift(k)
      }
      return
    }
    k.carried = Math.max(0, k.carried - dt)
    const f = 1 - k.carried / CARRY
    this.pose(k)
    a_.copy(k.pos)
    k.pos.copy(k.fromPos).lerp(a_, f * f * (3 - 2 * f))
    k.alt = Math.sin(Math.PI * f) * 5 + (f > 0.6 ? 0 : 0)
    this.ease(k, dt)
    k.twirl = 0
    if (k.carried === 0) {
      k.alt = 0
      k.safe = 1.2
      k.speed = this.level.speed * 0.35
      k.squashV -= 8
    }
  }

  /** The player, steered. */
  private drive(k: Kart, dt: number, input: Controls, running: boolean) {
    const p = this.pathOf(k)
    const i = index(p, k.s)
    const stopped = k.spin > 0 || k.stun > 0
    const grounded = k.alt <= 0 && !k.flying
    const gas = running && !stopped ? input.gas : 0
    const want = running && !stopped ? clamp(input.steer, -1, 1) * (k.slick > 0 ? 0.25 : 1) : 0
    k.steer +=
      (want - k.steer) * (1 - Math.exp(-dt * (Math.abs(want) < Math.abs(k.steer) || want * k.steer < 0 ? 16 : 7)))

    const top = this.topSpeed(k)
    if (k.spin > 0) {
      k.speed *= Math.exp(-dt * 2.6)
    } else if (k.stun > 0 && !k.flying) {
      k.speed *= Math.exp(-dt * 7)
    } else if (k.flying) {
      k.speed *= Math.exp(-dt * 0.05)
    } else if (k.boost > 0) {
      k.speed += (top - k.speed) * (1 - Math.exp(-dt * 7))
    } else if (gas > 0) {
      if (k.speed < top) {
        k.speed = Math.min(top, k.speed + (14 + 66 * (1 - k.speed / top)) * dt)
      } else {
        k.speed += (top - k.speed) * (1 - Math.exp(-dt * (k.rough ? 5 : 1.6)))
      }
    } else if (gas < 0) {
      k.speed = k.speed > 1 ? k.speed - 95 * dt : Math.max(-12, k.speed - 30 * dt)
    } else {
      k.speed *= Math.exp(-dt * 1.1)
    }
    if (!running) {
      k.speed = 0
    }

    // Hop, drift, mini-turbo.
    const press = input.drift && !this.wasDrift
    this.wasDrift = input.drift
    if (press && running && !stopped && grounded) {
      let crest = false
      for (let d = -1; d <= 7; d++) {
        if (p.pitch[index(p, k.s + d)]! < -0.07) {
          crest = true
        }
      }
      k.altV = crest ? 26 : 15
      k.alt = 0.01
      k.squashV += 5
      if (crest && k.speed > 24) {
        k.trick = 0.6
        k.tricked = true
        this.emit({ type: 'trick', kart: k })
      } else {
        this.emit({ type: 'hop', kart: k })
      }
    }
    if (input.drift && k.drift === 0 && grounded && !press && k.speed > 22 && Math.abs(want) > 0.3 && !stopped) {
      k.drift = Math.sign(want)
      k.charge = 0
      this.lastLevel = 0
      this.emit({ type: 'driftStart', kart: k })
    }
    if (k.drift !== 0 && (!input.drift || k.speed < 15 || stopped)) {
      if (k.level > 0 && !stopped) {
        this.boost(k, [0, 0.5, 0.9, 1.45][k.level]!, [0, 1.26, 1.33, 1.42][k.level]!)
        this.emit({ type: 'miniturbo', kart: k, level: k.level })
        if (k.level === 3) {
          this.stats.drift3++
        }
      }
      k.drift = 0
      k.charge = 0
    }
    const inward = k.drift * k.steer
    // It charges in a bend, not by wiggling along a straight.
    if (k.drift !== 0) {
      k.charge += dt * (0.35 + 0.35 * Math.max(0, inward) + clamp(k.drift * p.bend[i]! * 12, 0, 0.6))
    }
    k.level = k.drift !== 0 ? (k.charge > 1 ? 3 : k.charge > 0.6 ? 2 : k.charge > 0.32 ? 1 : 0) : 0
    if (k.level > this.lastLevel) {
      this.emit({ type: 'driftLevel', kart: k, level: k.level })
    }
    this.lastLevel = k.level

    // Steering. The road does part of every bend itself; how much depends on the class.
    const grip = Math.min(1, Math.abs(k.speed) / 14) * (k.speed < 0 ? -1 : 1) * (k.flying ? 0.35 : 1)
    const felt = p.bend[i]! * k.speed * Math.cos(k.a) * (k.flying ? 0 : 1 - this.level.assist)
    // A key held down is a gentle turn on a straight and enough of one for any bend.
    const rate = k.drift !== 0 ? k.drift * (2 + 2.6 * inward) : k.steer * (2.3 + Math.max(0, Math.sign(k.steer) * felt))
    k.a += (rate * grip - felt) * dt
    if (!stopped) {
      // Hands off, it settles along the road; near a drop the easy classes nudge it back.
      if (k.drift === 0) {
        k.a *= Math.exp(
          -dt *
            (4.2 * (1 - Math.min(1, Math.abs(k.steer) * 1.4)) + (k.flying ? 2 : 0.6 + 2.2 * Math.abs(k.a))) *
            Math.abs(grip),
        )
      }
      const side = k.t < 0 ? 0 : 1
      const room = p.edge[side][i]! - Math.abs(k.t)
      if ((p.drop[side][i] ?? 0) !== 0 && room < 1.2 && Math.sin(k.a) * (side !== 0 ? 1 : -1) > 0) {
        k.a *= Math.exp(-dt * (1.2 - room) * 14 * this.level.assist)
      }
      // The easiest class also holds the kart back from the brink itself.
      if (
        this.level.assist > 0.6 &&
        (p.drop[side][i] ?? 0) !== 0 &&
        room < 1.1 &&
        grounded &&
        k.knock * (side !== 0 ? 1 : -1) < 2
      ) {
        k.t -= (side !== 0 ? 1 : -1) * Math.min(1.1, 1.1 - room) * k.speed * 0.45 * dt
      }
    }
    k.a = clamp(k.a, -1.15, 1.15)
    this.draft(k, dt)
    this.advance(k, dt, k.drift !== 0 ? -k.drift * k.speed * 0.1 : 0)
    this.ease(k, dt)

    const lean = k.drift !== 0 ? k.drift * (0.42 + 0.2 * inward) : k.steer * 0.12
    k.yaw += (lean - k.yaw) * (1 - Math.exp(-dt * 9))
    k.roll +=
      ((k.drift !== 0 ? -k.drift * 0.1 : k.steer * 0.1 * Math.min(1, k.speed / 30)) - k.roll) * (1 - Math.exp(-dt * 10))
    if (input.item && running && !stopped) {
      this.spendItem(k, input.back)
    }
    if (k.rough) {
      this.stats.rough += dt
    }

    // Which place is this?
    const sign = this.pathOf(k).signs.findLast((x) => x.s <= k.s + 6)
    if (running && sign && sign.name !== this.lastSign && k.speed > 5) {
      this.lastSign = sign.name
      this.stats.signs++
      this.emit({ type: 'sign', kart: k, name: sign.name, note: sign.note })
    }
  }

  /** Close behind another kart it goes a little faster. */
  private draft(k: Kart, dt: number) {
    const lead = this.karts.some((o) => {
      if (o === k || o.path !== k.path) {
        return false
      }
      const d = this.ahead(k, o)
      return d > 2 && d < 17 && Math.abs(o.t - k.t) < 1.4
    })
    k.tow = clamp(k.tow + (lead && k.speed > 25 ? dt : -dt * 2), 0, 1.2)
  }

  private ease(k: Kart, dt: number) {
    k.up.lerp(k.normal, 1 - Math.exp(-dt * 18))
    if (k.up.lengthSq() < 1e-3) {
      k.up.copy(k.normal)
    }
    k.up.normalize()
  }

  /** Where across the road it is best to be a little further on. */
  private aim(k: Kart, look: number, keen: number) {
    const p = this.pathOf(k)
    const { track } = this
    const i = index(p, k.s + look)
    let goal = this.line[k.path]![i]! + k.lane * keen
    const near = (x: Spot) => {
      if (x.path !== k.path) {
        return -1
      }
      return p.closed ? mod(x.s - k.s, p.length) : x.s - k.s
    }
    if (!k.item && k.roulette <= 0) {
      let least = 34
      for (const b of this.boxes) {
        const d = near(b)
        if (d < 0 || b.gone !== 0 || d > least || Math.abs(b.t - k.t) > 2.8) {
          continue
        }
        least = d
        goal = b.t
      }
    }
    track.pads.forEach((b, n) => {
      const d = near(b)
      if (d >= 0 && d < 26 && (k.human || (k.index + n) % 3 !== 0)) {
        goal = b.t
      }
    })
    // Which way at the fork.
    track.forks.forEach((f, n) => {
      if (k.path !== 0) {
        return
      }
      const d = mod(f.s0 + 26 - k.s, track.length)
      if (d > 46) {
        return
      }
      const takes = (k.mind * 7.13 + n * 0.37 + k.lap * 0.29) % 1 < f.taken
      const h = p.half[i]!
      if (takes) {
        goal = f.side * (d < 26 ? h + 3 : h - 1.2)
      } else if (goal * f.side > 0.4) {
        goal = -0.6 * f.side
      }
    })
    for (const x of this.things) {
      const d = near(x)
      if (
        x.kind !== 'nut' &&
        d > 0 &&
        d < 18 &&
        Math.abs(x.t - goal) < 1.9 &&
        (k.human || (x.id + k.index) % 4 !== 0)
      ) {
        goal = x.t + (x.t > 0 ? -2.3 : 2.3)
      }
    }
    for (const m of this.movers) {
      const d = near(m)
      if (d < 0 || d > 30 || m.kind === 'jet') {
        continue
      }
      const eta = d / Math.max(15, k.speed)
      const then = m.kind === 'mill' ? this.millAt(m, eta) : m.t
      const clear = m.r + 1.5
      if (Math.abs(goal - then) < clear) {
        goal = then + (then > 0 ? -clear : clear)
      }
    }
    return goal
  }

  /** Drives the player's kart through the same controls a person has. */
  private autopilot(k: Kart): Controls {
    const p = this.pathOf(k)
    const look = 6 + Math.abs(k.speed) * 0.16
    const ahead = index(p, k.s + look)
    const h = p.half[ahead]!
    const goal = this.aim(k, look, 0.2)
    const entering = Math.abs(goal) > h
    const lane = entering ? goal : clamp(goal, -h + 1.1, h - 1.1)
    let bend = 0
    for (let d = 1; d <= 14; d++) {
      bend += p.bend[index(p, k.s + d)]! / 14
    }
    const wantA = clamp(Math.atan2(lane - k.t, look), -0.7, 0.7)
    const need = (wantA - k.a) * 7 + p.bend[index(p, k.s + 1)]! * k.speed * (1 - this.level.assist)
    const drift =
      k.drift !== 0
        ? k.drift * bend > 0.004 && k.drift * k.a > -0.5
        : Math.abs(bend) > 0.045 && k.speed > 30 && need * bend > 0 && k.alt <= 0 && Math.abs(need) > 1.2
    const steer = k.drift !== 0 ? k.drift * clamp((need * k.drift - 2) / 2.6, -1, 1) : clamp(need / 2.6, -1, 1)
    k.think -= 1 / 60
    const item = !!k.item && k.think < 0
    if (item) {
      k.think = 1.5 + this.random() * 3
    }
    return { gas: 1, steer, drift, item, back: false }
  }

  private pilot(k: Kart, dt: number, running: boolean) {
    const p = this.pathOf(k)
    let bend = 0
    for (let d = 0; d < 12; d++) {
      bend += p.bend[index(p, k.s + d)]! / 12
    }
    // Speed, with a rubber band to the player.
    let top = this.topSpeed(k) * k.skill
    const gap = k.progress - this.player.progress
    if (k.finished === 0 && this.player.finished === 0) {
      top *=
        gap > 0
          ? 1 - Math.min(this.level.band, Math.max(0, gap - 14) / 620)
          : 1 + Math.min(0.12, Math.max(0, -gap - 30) / 800)
    }
    if (k.boost <= 0) {
      top *= 1 - clamp((Math.abs(bend) - 0.035) * 1.6, 0, 0.1)
    }
    if (!running) {
      k.speed = 0
    } else if (k.spin > 0) {
      k.speed *= Math.exp(-dt * 2.6)
    } else if (k.stun > 0 && !k.flying) {
      k.speed *= Math.exp(-dt * 7)
    } else if (k.flying) {
      k.speed = Math.max(k.speed, this.level.speed * 0.72)
    } else {
      k.speed += (top - k.speed) * (1 - Math.exp(-dt * (k.boost > 0 ? 7 : k.speed > top ? 1.6 : 1.7)))
    }
    // Nobody rolls into a gap too slowly to cross it.
    if (k.spin <= 0 && k.stun <= 0 && (p.kind[index(p, k.s + 5)] === AIR || p.kind[index(p, k.s + 13)] === AIR)) {
      k.speed = Math.max(k.speed, Math.min(k.speed + 90 * dt, this.level.speed * 0.8))
    }

    const look = 9
    const h = p.half[index(p, k.s + look)]!
    let goal = this.aim(k, look, Math.max(0.25, 1 - Math.abs(bend) * 18))
    const entering = Math.abs(goal) > h
    for (const o of this.karts) {
      if (o === k || o.path !== k.path) {
        continue
      }
      const d = this.ahead(k, o)
      if (d > 0 && d < 7 && Math.abs(o.t - k.t) < 1.9 && o.speed < k.speed + 2) {
        goal += (k.t >= o.t ? 1 : -1) * 1.7
      }
    }
    if (!entering) {
      goal = clamp(goal, -h + 1, h - 1)
    }
    const across =
      running && k.spin <= 0 && k.stun <= 0 ? clamp((goal - k.t) * 3, -11, 11) * Math.min(1, k.speed / 25) : 0
    k.steer += (across / 11 - k.steer) * (1 - Math.exp(-dt * 7))
    k.a = clamp(Math.atan2(k.steer * 11, Math.max(20, k.speed)), -0.6, 0.6)
    this.draft(k, dt)
    // They never fall off by themselves.
    this.advance(k, dt, 0)
    if (
      k.alt <= 0 &&
      !k.flying &&
      running &&
      k.speed > 32 &&
      p.pitch[index(p, k.s + 3)]! < -0.09 &&
      (Math.floor(k.progress / 40) + k.index) % 3 === 0
    ) {
      k.altV = 20
      k.alt = 0.01
      k.trick = 0.5
      k.tricked = true
    }
    this.ease(k, dt)

    const sharp = Math.abs(bend) > 0.04 && k.speed > 30 && k.spin <= 0 && !k.flying
    if (sharp && k.drift === 0) {
      k.charge = 0
    }
    k.drift = sharp ? Math.sign(bend) : 0
    if (k.drift !== 0) {
      k.charge += dt
    } else {
      if (k.charge > 0.6) {
        this.boost(k, 0.35, 1.15)
      }
      k.charge = 0
    }
    k.level = k.drift !== 0 ? (k.charge > 1.3 ? 2 : k.charge > 0.5 ? 1 : 0) : 0
    k.yaw += (k.drift * 0.45 + k.steer * 0.1 - k.yaw) * (1 - Math.exp(-dt * 8))
    k.roll += (k.steer * 0.1 - k.roll) * (1 - Math.exp(-dt * 8))
    k.think -= dt
    if (k.item && running && k.think < 0 && k.finished === 0 && k.spin <= 0) {
      k.think = 1.5 + this.random() * 4
      const close = this.karts.some((o) => {
        const d = this.ahead(o, k)
        return o !== k && d > 0 && d < 28
      })
      if ((k.item !== 'banana' && k.item !== 'coolant') || close) {
        this.spendItem(k, false)
      }
    }
  }

  /** Across the road and back, with a rest at each side. */
  millAt(m: Mover, later = 0) {
    const p = this.track.paths[m.path]!
    const reach = p.half[index(p, m.s0)]! + m.r * 0.6
    return clamp(Math.sin((this.time + later) * 1.15 + m.phase) * 1.5, -1, 1) * reach
  }

  private moveHazards(dt: number) {
    for (const m of this.movers) {
      if (m.kind === 'mill') {
        m.t = this.millAt(m)
      } else if (m.kind === 'jet') {
        m.on = mod(this.time + m.phase, 3.2) < 1.9
      } else {
        const v = m.speed ?? 20
        m.s += v * m.way * dt
        if (m.s > m.s1 || m.s < m.s0 || (m.s1 > this.track.length && m.path === 0 && m.s >= this.track.length)) {
          m.s = clamp(m.s, m.s0, m.s1)
          m.way = m.s >= m.s1 - 0.01 ? -Math.sign(v) : Math.sign(v)
        }
      }
    }
  }

  /** Whatever the kart is touching: boxes, pads, things on the road, hazards. */
  private touch(k: Kart) {
    if (k.carried > 0 || k.falling >= 0) {
      return
    }
    const near = (x: Spot, along: number, across: number) =>
      x.path === k.path && Math.abs(this.ahead(k, x)) < along && Math.abs(x.t - k.t) < across
    for (const box of this.boxes) {
      if (box.gone !== 0 || !near(box, 1.4, 1.5)) {
        continue
      }
      box.gone = 2.2
      this.emit({ type: 'box', kart: k, box })
      if (!k.item && k.roulette <= 0 && k.finished === 0) {
        k.roulette = k.human ? 1.3 : 1.1
        this.emit({ type: 'roulette', kart: k })
      }
    }
    if (k.alt < 1) {
      for (const pad of this.track.pads) {
        if (near({ ...pad, s: pad.s + 2.5 }, 3.4, 1.9) && (k.boost < 0.5 || k.boostPower < 1.3)) {
          this.boost(k, 0.85, 1.4)
          this.emit({ type: 'pad', kart: k })
        }
      }
    }
    for (const m of this.movers) {
      if (m.path !== k.path) {
        continue
      }
      if (m.kind === 'jet') {
        if (m.on && k.alt < 2 && k.gold <= 0 && mod(k.s - m.s0, this.track.length) < m.s1 - m.s0) {
          if (Math.abs(k.knock) < 4) {
            this.emit({ type: 'jet', kart: k })
          }
          k.knock = clamp(k.knock + (m.push ?? 1) * 0.9, -11, 11)
        }
      } else if (k.alt < 2.2 && near(m, m.r + 1, m.r + 0.75) && k.safe <= 0) {
        if (m.kind === 'ball') {
          m.way *= -1
        }
        this.emit({ type: 'clack', kart: k })
        if (this.hurt(k, m.kind === 'ball' ? 0.75 : 0.95)) {
          k.knock = Math.sign(k.t - m.t !== 0 ? k.t - m.t : 1) * 9
        }
      }
    }
    // A copy: the loop takes things out of the list.
    for (const thing of this.things.slice()) {
      if ((thing.age < 0.35 && thing.owner === k.index) || thing.alt > 1.2) {
        continue
      }
      if (thing.kind === 'coolant') {
        if (k.alt < 0.5 && k.slick <= 0 && k.gold <= 0 && near(thing, 2.4, 2.2) && k.spin <= 0) {
          k.slick = 2
          k.knock = (this.random() < 0.5 ? -1 : 1) * 8
          this.emit({ type: 'slip', kart: k })
        }
      } else if (k.alt < 1.8 && near(thing, 1.6, 1.6)) {
        this.things.splice(this.things.indexOf(thing), 1)
        this.emit({ type: 'pop', thing })
        this.hurt(k, thing.kind === 'nut' ? 1.15 : 0.95)
      }
    }
  }

  private count(k: Kart) {
    if (k.finished !== 0) {
      return
    }
    const lap = Math.floor(k.progress / this.track.length)
    if (lap > k.lap && lap > 0) {
      const now = this.clock
      k.laps.push(now - k.lapStart)
      k.lapStart = now
      k.lap = lap
      k.mind = this.random()
      if (lap >= this.track.laps) {
        k.finished = now
        this.emit({ type: 'finish', kart: k })
      } else {
        this.emit({ type: 'lap', kart: k })
      }
    }
  }

  private draw(k: Kart): ItemId {
    const back = (k.place - 1) / (this.karts.length - 1)
    const table: Array<[ItemId, number]> = [
      ['banana', 5 - 4 * back],
      ['coolant', 3.5 - 2.5 * back],
      ['nut', k.place === 1 ? 0 : 2.4],
      ['feed', 1.5 + 2 * back],
      ['feed3', 2.6 * back],
      ['chips', k.place < 3 ? 0 : 0.7],
      ['coating', back > 0.45 ? 2.2 * back : 0],
      ['estop', back > 0.7 ? 0.9 : 0],
    ]
    const total = table.reduce((sum, [, w]) => sum + Math.max(0, w), 0)
    let r = this.random() * total
    for (const [id, w] of table) {
      if ((r -= Math.max(0, w)) <= 0) {
        return id
      }
    }
    return 'banana'
  }

  spendItem(k: Kart, back: boolean) {
    const item = k.item
    if (!item || k.finished !== 0) {
      return
    }
    k.uses--
    if (k.uses <= 0) {
      k.item = null
    }
    this.emit({ type: 'use', kart: k, item })
    const p = this.pathOf(k)
    const add = (kind: Thing['kind'], along: number, life: number, target = -1) => {
      const h = p.half[index(p, k.s)]! - 0.9
      const s = k.s + along
      const thing: Thing = {
        id: this.nextId++,
        kind,
        path: k.path,
        s: p.closed ? mod(s, p.length) : clamp(s, 0, p.length),
        t: clamp(k.t, -h, h),
        pos: new Vector3(),
        up: new Vector3(),
        forward: new Vector3(),
        owner: k.index,
        target,
        age: 0,
        life,
        alt: kind === 'nut' ? 0 : 1.4,
      }
      if (kind !== 'nut' && p.kind[index(p, thing.s)] === AIR) {
        return
      }
      at(p, thing.s, thing.t, thing.pos, thing.up, thing.forward)
      this.things.push(thing)
      if (this.things.length > 22) {
        this.things.shift()
      }
    }
    if (item === 'banana') {
      add('banana', -3.6, 45)
    }
    if (item === 'coolant') {
      add('coolant', -4.2, 22)
    }
    if (item === 'nut') {
      const ahead = this.karts.filter((o) => o.place < k.place && o.finished === 0).sort((a, b) => b.place - a.place)[0]
      add('nut', back ? -4 : 4, 9, ahead?.index ?? -1)
    }
    if (item === 'feed' || item === 'feed3') {
      this.boost(k, 1.15, 1.45)
    }
    if (item === 'chips') {
      for (const o of this.karts) {
        if (o !== k && o.progress > k.progress && o.finished === 0 && o.gold <= 0) {
          o.chips = 4.2
        }
      }
    }
    if (item === 'coating') {
      k.gold = 6
      k.spin = k.slick = k.stun = k.chips = 0
      k.twirl = 0
      this.emit({ type: 'coating', kart: k })
    }
    if (item === 'estop') {
      for (const o of this.karts) {
        if (o === k || o.gold > 0 || o.finished !== 0 || o.progress < k.progress) {
          continue
        }
        o.stun = 1.5
        o.boost = 0
        o.drift = 0
        o.squashV -= 6
      }
    }
  }

  private fly(dt: number) {
    const { track } = this
    // A copy: the loop takes things out of the list.
    for (const thing of this.things.slice()) {
      thing.age += dt
      thing.alt = Math.max(0, thing.alt - dt * 7)
      if (thing.kind === 'nut') {
        const target = this.karts[thing.target]
        const before = thing.s
        thing.s += this.level.speed * 1.7 * dt
        if (thing.path !== 0) {
          const f = track.forks[thing.path - 1]!
          if (thing.s > f.path.length) {
            thing.s = f.s1
            thing.path = 0
          }
        } else {
          for (const f of track.forks) {
            if (target?.path === f.path.id && before <= f.s0 && thing.s > f.s0) {
              thing.path = f.path.id
              thing.s = 0
            }
          }
          thing.s = mod(thing.s, track.length)
        }
        const p = track.paths[thing.path]!
        if (target && target.path === thing.path) {
          const d = this.ahead(thing, target)
          thing.t += clamp((target.t - thing.t) * (d > 0 && d < 50 ? 5 : 1), -17, 17) * dt
        }
        const h = p.half[index(p, thing.s)]! - 0.8
        thing.t = clamp(thing.t, -h, h)
        at(p, thing.s, thing.t, thing.pos, thing.up, thing.forward)
      }
      if (thing.age > thing.life) {
        this.things.splice(this.things.indexOf(thing), 1)
        this.emit({ type: 'pop', thing })
      }
    }
  }

  private bumps(dt: number) {
    for (let a = 0; a < this.karts.length; a++) {
      for (let b = a + 1; b < this.karts.length; b++) {
        const p = this.karts[a]!
        const q = this.karts[b]!
        if (p.carried > 0 || q.carried > 0 || p.falling >= 0 || q.falling >= 0 || Math.abs(p.alt - q.alt) > 1.7) {
          continue
        }
        a_.subVectors(q.pos, p.pos)
        const d = a_.length()
        if (d > BUMP || d < 1e-4) {
          continue
        }
        const path = this.pathOf(p)
        const i = index(path, p.s)
        const side = or(a_.dot(path.S[i]!), 0.01)
        const along = a_.dot(path.T[i]!)
        const sign = Math.sign(side)
        const force = (16 * (BUMP - d)) / BUMP + 3
        if (p.gold > 0 && q.gold <= 0 && this.hurt(q)) {
          this.emit({ type: 'coatingBump', kart: q })
        }
        if (q.gold > 0 && p.gold <= 0 && this.hurt(p)) {
          this.emit({ type: 'coatingBump', kart: p })
        }
        const hard = Math.abs(p.knock) + Math.abs(q.knock)
        p.knock = clamp(p.knock - sign * force * dt * 24, -13, 13)
        q.knock = clamp(q.knock + sign * force * dt * 24, -13, 13)
        if (Math.abs(along) > Math.abs(side)) {
          const [back, front] = along > 0 ? [p, q] : [q, p]
          const dv = Math.max(0, back.speed - front.speed)
          back.speed -= dv * 0.5 * Math.min(1, dt * 14)
          front.speed += dv * 0.4 * Math.min(1, dt * 14)
        }
        if (hard < 2.5) {
          this.emit({ type: 'bump', kart: p, other: q, force })
        }
      }
    }
  }
}
