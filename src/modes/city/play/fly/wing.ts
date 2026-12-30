import { must } from '../../../../core/must'
import { Group, type Mesh, Vector3 } from 'three'
import type { Air } from './air'
import { FLYERS } from './flyer'
import type { Ribbon } from './fx'
import type { Craft } from './hangar-parts'
import { PLANES, type PlaneId } from './hangar-planes'
import { clamp, type Engine, Fighter, mix, turnTo } from './wings'

/* One plane with somebody in it: you, the crew, rivals and pirates. All of them fly by the same rules; the others only have a mind of their own. */

export type Side = 'me' | 'pal' | 'foe' | 'rival'
export interface Kind {
  name: string
  engine: Engine
  hp: number
  guns: number
  sound: 'light' | 'heavy' | 'jet'
  size: number
  price: number
  note: string
  paint: [string, string]
}
/** Six of them, each with its own idea of flying. */
export const KINDS: Record<PlaneId, Kind> = {
  burr: {
    name: 'Burr',
    engine: { cruise: 15, top: 25, slow: 8.5, turn: 1.85, pull: 2.2 },
    hp: 100,
    guns: 1,
    sound: 'light',
    size: 1,
    price: 0,
    note: 'Came with the airship',
    paint: ['#e07a3f', '#f3e7cf'],
  },
  fillet: {
    name: 'Fillet',
    engine: { cruise: 15.5, top: 26, slow: 8, turn: 2.35, pull: 2.8 },
    hp: 90,
    guns: 1.1,
    sound: 'light',
    size: 1,
    price: 1600,
    note: 'Takes every corner',
    paint: ['#2f8f83', '#f3e7cf'],
  },
  chamfer: {
    name: 'Chamfer',
    engine: { cruise: 18.5, top: 32, slow: 10.5, turn: 1.8, pull: 3 },
    hp: 95,
    guns: 1.35,
    sound: 'light',
    size: 1,
    price: 3800,
    note: 'Cuts them off',
    paint: ['#c4362c', '#f6d9a8'],
  },
  endmill: {
    name: 'Endmill',
    engine: { cruise: 15.5, top: 26, slow: 9, turn: 1.65, pull: 2 },
    hp: 170,
    guns: 2.3,
    sound: 'heavy',
    size: 1.1,
    price: 6500,
    note: 'Four flutes, no manners',
    paint: ['#4d5a68', '#ffb52e'],
  },
  sink: {
    name: 'Countersink',
    engine: { cruise: 18, top: 31, slow: 9, turn: 2.2, pull: 3.2 },
    hp: 120,
    guns: 1.7,
    sound: 'heavy',
    size: 1,
    price: 0,
    note: 'Used to be theirs',
    paint: ['#3c3f4a', '#d8432f'],
  },
  rapid: {
    name: 'G00',
    engine: { cruise: 23, top: 46, slow: 11, turn: 2.05, pull: 3.6 },
    hp: 140,
    guns: 2.4,
    sound: 'jet',
    size: 1.05,
    price: 0,
    note: 'Rapid. Mind the clamps',
    paint: ['#d9dee3', '#ff7a1a'],
  },
}
/** What theirs draw behind them. */
const TRAIL: Record<PlaneId, string> = {
  burr: '#ff9a86',
  fillet: '#8ff0d8',
  chamfer: '#ffd37a',
  endmill: '#d3a0ff',
  sink: '#ff7d6a',
  rapid: '#ffffff',
}
/** Theirs are dark, and every kind has its own color: one learns who does what. */
export const THEIRS: Record<PlaneId, [string, string]> = {
  burr: ['#33363f', '#d8432f'],
  fillet: ['#214a45', '#6fe0c4'],
  chamfer: ['#4a2430', '#f0a63a'],
  endmill: ['#3a3150', '#b07be0'],
  sink: ['#3c3f4a', '#d8432f'],
  rapid: ['#22252c', '#ffffff'],
}
const crafts = new Map<string, Craft>()
/** `mine`: with you in it. Who flies the others goes by the kind of plane. */
export const craftOf = (id: PlaneId, a: string, b: string, mine = false) => {
  const who = mine ? 0 : 1 + (Object.keys(PLANES).indexOf(id) % (FLYERS.length - 1))
  const k = `${id}${a}${b}${who}`
  let c = crafts.get(k)
  if (!c) {
    crafts.set(k, (c = PLANES[id](a, b, who)))
  }
  return c
}

const v_ = new Vector3()
const w_ = new Vector3()
const s_ = new Vector3()

export type Mind =
  | { do: 'hunt'; who: () => Target | null }
  | { do: 'path'; path: Array<Vector3>; loop?: boolean; speed?: number; done?: () => void }
  | { do: 'orbit'; at: Vector3 | (() => Vector3); r: number; high?: number }
  | { do: 'flee'; from: Wing }
  | { do: 'none' }
export interface Target {
  p: Vector3
  vel?: Vector3 | undefined
  alive: boolean
  r?: number
}

export interface Skies {
  air: Air
  shoot: (w: Wing, dir: Vector3, foe: boolean, power: number) => void
  crash: (w: Wing, by: 'wall' | 'guns') => void
  /** Where this one should go so that somebody gets to see it, and how fast. */
  parade?: (w: Wing, out: Vector3) => number
}

let number = 0
export class Wing {
  readonly id = ++number
  readonly body: Fighter
  readonly group = new Group()
  readonly craft: Craft
  private readonly props: Array<Mesh> = []
  readonly vel = new Vector3()
  hp: number
  max: number
  alive = true
  name = ''
  mind: Mind = { do: 'none' }
  /** How well it flies and shoots, 0 to 1. */
  skill = 0.5
  /** Faster or slower than its kind: rivals that wait for you. */
  haste = 1
  /** An ace does tricks. */
  ace = false
  private tips: [Ribbon, Ribbon] | null = null
  private way: Array<Vector3> | null = null
  private i = 0
  private look = 0
  private burst = 0
  private rest = 1 + Math.random() * 2
  private off = 0
  private readonly away = new Vector3()
  private jink = Math.random() * 9
  private readonly stick = { x: 0, y: 0 }
  private smoke = 0
  private pace = 0
  /** Turned away from what it was after, because of a trick somebody pulled. */
  lost = 0
  gunAt = 0
  gunSide = 0
  spin = 0
  /** Burning and going down. */
  dying = 0
  hitAt = -9
  paid = false
  readonly sky: Skies
  readonly kind: PlaneId
  readonly side: Side
  readonly colors: [string, string]
  constructor(
    sky: Skies,
    kind: PlaneId,
    side: Side,
    colors = KINDS[kind].paint,
    hp = KINDS[kind].hp,
    scale = KINDS[kind].size,
  ) {
    this.sky = sky
    this.kind = kind
    this.side = side
    this.colors = colors
    const { air } = sky
    const k = KINDS[kind]
    this.craft = craftOf(kind, ...colors, side === 'me')
    this.body = new Fighter(air.solid, k.engine, 0.36)
    this.hp = this.max = hp
    this.group.add(air.mesh(this.craft.body))
    for (const at of this.craft.props?.at ?? []) {
      const m = air.mesh(must(this.craft.props, 'props').geo)
      m.position.set(...at)
      this.group.add(m)
      this.props.push(m)
    }
    this.group.scale.setScalar(scale)
    air.stuff.add(this.group)
    // Theirs hang in the air behind them: one sees where somebody went.
    const tip = () =>
      air.fx.ribbon(
        side === 'me'
          ? { wide: 0.03, life: 0.65, color: '#ffffff' }
          : side === 'foe'
            ? { wide: 0.055, life: 0.95, color: TRAIL[kind] }
            : { wide: 0.045, life: 0.8, color: '#cfe4ff' },
      )
    this.tips = [tip(), tip()]
  }
  get p() {
    return this.body.p
  }
  put(p: Vector3, yaw: number, pitch = 0) {
    this.body.put(p, yaw, pitch, this.body.engine.cruise)
    this.body.stunt = null
    this.alive = true
    this.dying = 0
    this.group.visible = true
    this.way = null
    for (const t of must(this.tips, 'tips')) {
      t.clear()
    }
    this.place(0)
  }
  /** Shows it where it is. */
  place(dt: number) {
    const {
      body: b,
      group: g,
      sky: { air },
    } = this
    g.position.copy(b.p)
    g.quaternion.copy(b.q)
    this.spin += dt * (30 + b.v * 1.2)
    this.props.forEach((m, i) => {
      m.rotation.x = this.spin * (i % 2 !== 0 ? -1 : 1)
    })
    const s = g.scale.x
    const strong =
      clamp((this.side === 'me' ? 0 : 0.6) + b.pullG * 1.2 + (b.boosting ? 0.35 : 0)) * (this.alive ? 0.75 : 0)
    this.tips?.forEach((r, i) =>
      r.add(
        v_
          .set(this.craft.tip[0] * s, this.craft.tip[1] * s * (i !== 0 ? -1 : 1), this.craft.tip[2] * s)
          .applyQuaternion(b.q)
          .add(b.p),
        air.fx.time,
        strong,
      ),
    )
    if (this.craft.jets && this.alive) {
      for (const j of this.craft.jets) {
        const hot = clamp((b.v - b.engine.cruise * 0.8) / (b.engine.top - b.engine.cruise))
        v_.set(j[0] * s - 0.1, j[1] * s, j[2] * s)
          .applyQuaternion(b.q)
          .add(b.p)
        w_.copy(b.fwd).multiplyScalar(b.v * 0.86)
        air.fx.glow(v_, w_, b.boosting ? '#7fb8ff' : '#ff9a4a', 0.2 + hot * 0.3, 0.07 + hot * 0.07, 2 + hot * 2)
      }
    }
    // Paint is one thing, smoke is another.
    if (this.alive && this.hp < this.max * 0.45 && (this.smoke -= dt) < 0) {
      this.smoke = 0.05 + 0.08 * (this.hp / this.max)
      air.fx.puff(
        b.p,
        { x: b.fwd.x * 3, y: b.fwd.y * 3, z: b.fwd.z * 3 + 0.6 },
        this.hp < this.max * 0.2 ? '#33302e' : '#8b8783',
        0.42,
        1.1,
        1.3,
        0.4,
      )
    }
  }
  /** Where to aim to hit something that moves. */
  lead(t: Target, speed: number, out: Vector3) {
    out.copy(t.p)
    if (t.vel) {
      out.addScaledVector(t.vel, Math.min(1.2, t.p.distanceTo(this.p) / speed))
    }
    return out
  }
  hurt(n: number, by: 'wall' | 'guns' = 'guns') {
    if (!this.alive) {
      return
    }
    this.hp -= n
    this.hitAt = this.sky.air.time
    if (this.hp <= 0) {
      this.sky.crash(this, by)
    }
  }

  // -------------------------------------------------------------- a mind of its own

  /** One frame of thinking and flying. */
  think(dt: number) {
    const {
      body: b,
      sky: { air },
    } = this
    if (this.dying > 0) {
      this.fall(dt)
      return
    }
    if (!this.alive) {
      return
    }
    this.lost = Math.max(0, this.lost - dt)
    this.rest -= dt
    this.jink += dt
    let to: Vector3 | null = null
    let shoot: Target | null = null
    b.boosting = false
    b.braking = false
    const m = this.mind
    if (m.do === 'hunt') {
      const t = m.who()
      const pace = this.side === 'foe' ? this.sky.parade?.(this, s_) : 0
      if (pace !== undefined && pace !== 0) {
        to = s_
        this.pace = pace
        this.off = 0
      } else if (!t?.alive) {
        to = this.around(air.chart.middle, 30, air.world.part.max.z + 14)
      } else {
        const d = t.p.distanceTo(b.p)
        if (this.off > 0) {
          this.off -= dt
          to = this.away
          if (this.away.distanceTo(b.p) < 5) {
            this.off = 0
          }
        } else if (this.lost > 0) {
          to = w_.copy(b.p).addScaledVector(b.fwd, 20)
        } else {
          to = this.lead(t, 52, w_)
          // Nobody shoots from the hip: a moment behind you first, then a burst, then a pause.
          if (d < 34 && b.fwd.dot(v_.subVectors(to, b.p).normalize()) > 0.975 && air.solid.sees(b.p, t.p, 0.3)) {
            shoot = t
          }
          b.boosting = d > 42 || (this.kind === 'chamfer' && d > 16)
          b.braking = d < 9 && t.vel !== undefined && this.kind !== 'chamfer'
          if (d < (this.kind === 'chamfer' ? 8 : 4.6) + (t.r ?? 0)) {
            this.breakOff(t.p)
          }
        }
      }
    } else if (m.do === 'path') {
      while (this.i < m.path.length && m.path[this.i]!.distanceTo(b.p) < 3.6) {
        this.i++
        if (this.i >= m.path.length) {
          if (m.loop) {
            this.i = 0
          } else {
            m.done?.()
            this.i = m.path.length - 1
            break
          }
        }
      }
      to = m.path[Math.min(this.i, m.path.length - 1)]!
      b.boosting = (m.speed ?? 0) > 1
    } else if (m.do === 'orbit') {
      const at = typeof m.at === 'function' ? m.at() : m.at
      to = this.around(at, m.r, at.z + (m.high ?? 0))
    } else if (m.do === 'flee') {
      if (!this.way || this.i >= this.way.length || this.way[this.i]!.distanceTo(b.p) < 4) {
        if (this.way && this.i < this.way.length - 1) {
          this.i++
        } else {
          const c = air.chart
          const a = Math.atan2(b.p.y - m.from.p.y, b.p.x - m.from.p.x) + (Math.random() - 0.5) * 2.4
          v_.set(
            c.middle.x + Math.cos(a) * c.wide * 0.55 * Math.random(),
            c.middle.y + Math.sin(a) * c.wide * 0.55 * Math.random(),
            air.world.part.max.z + 4 + Math.random() * 12,
          )
          this.way = c.way(b.p, c.freeAt(v_, 2, new Vector3()), 1.4) ?? [
            c.freeAt(b.p, 3, new Vector3()).setZ(b.p.z + 6),
          ]
          this.i = Math.min(1, this.way.length - 1)
        }
      }
      to = this.way[Math.min(this.i, this.way.length - 1)]!
      b.boosting = m.from.p.distanceTo(b.p) < 16
    }
    if (to) {
      // Something in between: the way round.
      if (m.do === 'hunt' || m.do === 'orbit') {
        this.look -= dt
        if (this.look < 0) {
          this.look = 0.7 + Math.random() * 0.5
          this.way = air.solid.sees(b.p, to, 0.3) ? null : air.chart.way(b.p, to, 1.3)
          this.i = 1
        }
        if (this.way && this.way.length > 2) {
          while (this.i < this.way.length - 1 && this.way[this.i]!.distanceTo(b.p) < 4) {
            this.i++
          }
          to = this.way[this.i]!
        }
      }
      v_.subVectors(to, b.p)
      const flat = Math.hypot(v_.x, v_.y)
      const turn = -turnTo(b.yaw, Math.atan2(v_.y, v_.x))
      const rise = Math.atan2(v_.z, flat) - b.pitch
      // Shot at, they dodge: a Fillet all the time, an Endmill hardly.
      const nervous =
        this.side === 'foe' && m.do !== 'path'
          ? (air.time - this.hitAt < 1.4 ? 0.3 + this.skill * 0.8 : this.kind === 'fillet' ? 0.3 : 0) *
            (this.kind === 'endmill' ? 0.3 : 1)
          : 0
      const swerve = Math.sin(this.jink * (this.kind === 'fillet' ? 3.4 : 4.6)) * nervous
      this.stick.x = clamp(turn * 2.1 + swerve, -1, 1)
      this.stick.y = clamp(rise * 2.2, -1, 1)
      if (Math.abs(turn) > 1.5 && flat < 24) {
        b.braking = true
      }
    } else {
      this.stick.x = this.stick.y = 0
    }
    // Aces have tricks of their own.
    if (this.ace && !b.stunt && this.rest < 0 && air.time - this.hitAt < 0.5 && b.ahead > 14) {
      this.rest = 3.4
      b.trick(Math.random() < 0.6 || b.p.z < air.world.part.max.z + 8 ? 'roll' : 'loop', Math.random() < 0.5 ? 1 : -1)
    }
    b.help = 1.35
    const k = b.engine
    const v = this.haste
    if (this.pace !== 0) {
      b.engine = {
        ...k,
        cruise: this.pace,
        top: this.pace,
        slow: Math.min(k.slow, this.pace * 0.7),
        pull: 2.6,
        turn: k.turn * 1.15,
      }
      b.boosting = b.braking = false
    } else if (v !== 1) {
      b.engine = { ...k, cruise: k.cruise * v, top: k.top * v }
    }
    this.pace = 0
    for (let t = dt; t > 1e-5; t -= 1 / 60) {
      const h = b.step(Math.min(t, 1 / 60), this.stick)
      if (!h) {
        continue
      }
      if (h.hard && this.side === 'foe' && !this.ace) {
        this.hurt(999, 'wall')
        break
      }
      if (h.hard) {
        b.put(
          air.chart.freeAt(v_.copy(b.p).add(w_.set(h.nx * 3, h.ny * 3, h.nz * 3 + 1.5)), 1.6, new Vector3()),
          Math.atan2(h.ny, h.nx !== 0 ? h.nx : 1e-3),
          0.2,
        )
        break
      }
    }
    b.engine = k
    this.vel.copy(b.fwd).multiplyScalar(b.v)
    // Bursts, with a while in between.
    if (shoot && this.rest < 0) {
      this.burst = (0.45 + this.skill * 0.5) * (this.kind === 'endmill' ? 1.7 : 1)
      this.rest = this.burst + 1.7 - this.skill * 0.8 + Math.random()
    }
    if (this.burst > 0) {
      this.burst -= dt
      const t = shoot ?? (m.do === 'hunt' ? m.who() : null)
      if (t && air.time > this.gunAt) {
        this.gunAt = air.time + 0.13
        this.lead(t, 52, v_).sub(b.p).normalize()
        if (v_.dot(b.fwd) > 0.93) {
          const wide = mix(0.075, 0.022, this.skill)
          v_.x += (Math.random() - 0.5) * wide * 2
          v_.y += (Math.random() - 0.5) * wide * 2
          v_.z += (Math.random() - 0.5) * wide * 2
          this.sky.shoot(this, v_.normalize(), this.side === 'foe', this.kind === 'endmill' ? 1.5 : 1)
        }
      }
    }
    this.place(dt)
  }
  private around(at: Vector3, r: number, z: number) {
    const { p } = this.body
    const a = Math.atan2(p.y - at.y, p.x - at.x) + 0.7
    return w_.set(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r, z)
  }
  /** Past it, and away for a moment, so that whoever was chased can do the chasing. */
  breakOff(from: Vector3) {
    const {
      body: b,
      sky: { air },
    } = this
    this.off = 1.5 + Math.random() * 1.2
    const a = b.yaw + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.7)
    air.chart.freeAt(
      this.away.set(
        b.p.x + Math.cos(a) * 28,
        b.p.y + Math.sin(a) * 28,
        Math.max(from.z, b.p.z) + 3 + Math.random() * 7,
      ),
      2,
      this.away,
    )
  }
  private fall(dt: number) {
    const {
      body: b,
      sky: { air },
    } = this
    this.dying -= dt
    b.pitch = Math.max(-1.1, b.pitch - dt * 0.9)
    b.bank += dt * 7
    b.yaw += dt * 0.6
    b.pose()
    b.p.addScaledVector(b.fwd, b.v * dt)
    this.place(dt)
    if (Math.random() < dt * 40) {
      air.fx.puff(b.p, { x: 0, y: 0, z: 1 }, '#2f2c2a', 0.7, 1.4, 1.5, 0.6)
    }
    if (Math.random() < dt * 40) {
      air.fx.glow(b.p, { x: b.fwd.x * 6, y: b.fwd.y * 6, z: b.fwd.z * 6 }, '#ff8a2a', 0.8, 0.25, 2.6)
    }
    if (this.dying <= 0 || !air.solid.free(b.p, 0.4, 0.16)) {
      this.dying = 0
      this.group.visible = false
      air.fx.boom(b.p, 1.5)
      air.tones.boom(clamp(1 - b.p.distanceTo(air.stage.camera.position) / 90) * 0.8)
    }
  }
  /** Towards what it does next: from the start of its path. */
  restart(i = 0) {
    this.i = i
    this.way = null
  }
  get at() {
    return this.i
  }
  end() {
    this.sky.air.stuff.remove(this.group)
    if (this.tips) {
      for (const t of this.tips) {
        t.off = true
      }
    }
    this.tips = null
    this.group.visible = false
    this.alive = false
    this.dying = 0
  }
}
