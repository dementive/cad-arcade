import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Hit, Solid } from '../solid'

/*
 * How things fly. Both kinds forgive: walls are felt before they are touched and turn the nose a little, a wall met at a slant is slid along, and only head on is it over.
 * Heading, nose and lean are kept apart, so that nobody is ever upside down unless they asked for it.
 */
const Z = new Vector3(0, 0, 1)
const v_ = new Vector3()
const w_ = new Vector3()
const s_ = new Vector3()
const q_ = new Quaternion()
const m_ = new Matrix4()
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** The short way round from one heading to another. */
export const turnTo = (from: number, to: number) => {
  const d = (to - from) % (Math.PI * 2)
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d
}
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

export interface Stick {
  x: number
  y: number
}
/** What happened on the way. */
export interface Bump {
  /** It touched the ground and went on. */ skip?: boolean
  hard: boolean
  nx: number
  ny: number
  nz: number
  what: string
  speed: number
  head: number
}

/** What both kinds have. */
export class Body {
  readonly p = new Vector3()
  readonly q = new Quaternion()
  readonly fwd = new Vector3(1, 0, 0)
  readonly up = new Vector3(0, 0, 1)
  readonly right = new Vector3(0, -1, 0)
  yaw = 0
  pitch = 0
  bank = 0
  v = 0
  /** How fast it turns just now. */
  wy = 0
  wp = 0
  /** A knock that wears off. */
  readonly knock = new Vector3()
  /** How far off the nearest wall was, felt with a few whiskers, and how much room there is ahead. */
  close = 99
  ahead = 99
  readonly solid: Solid
  r: number
  readonly least: number
  constructor(solid: Solid, r: number, least = 0.16) {
    this.solid = solid
    this.r = r
    this.least = least
  }
  put(p: Vector3, yaw: number, pitch = 0, v = this.v) {
    this.p.copy(p)
    this.yaw = yaw
    this.pitch = pitch
    this.bank = this.wy = this.wp = 0
    this.v = v
    this.knock.set(0, 0, 0)
    this.pose()
  }
  /** Which way everything points, from heading, nose and lean. */
  pose() {
    const [cp, sp, cy, sy] = [Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw), Math.sin(this.yaw)]
    this.fwd.set(cy * cp, sy * cp, sp)
    this.right.set(sy, -cy, 0)
    this.up.crossVectors(this.right, this.fwd)
    this.up.applyAxisAngle(this.fwd, this.bank)
    this.right.crossVectors(this.fwd, this.up)
    this.turn()
  }
  /** The model points along x, its left wing along y. */
  protected turn() {
    this.q.setFromRotationMatrix(m_.makeBasis(this.fwd, w_.copy(this.right).negate(), this.up))
  }
  /** Reads heading and nose off the way it points. */
  read() {
    this.yaw = Math.atan2(this.fwd.y, this.fwd.x)
    this.pitch = Math.asin(clamp(this.fwd.z, -1, 1))
  }

  /** How many seconds ahead it looks. */
  protected eyes = 0.75
  private whisk = 0
  private readonly pull = { yaw: 0, pitch: 0 }
  /** Feels for walls and turns the nose away from them, as much as `help`. Pointing somewhere on purpose is stronger. */
  protected feel(dt: number, help: number, stick: Stick) {
    const { solid, fwd, right, p, least } = this
    // Every other step will do.
    this.whisk ^= 1
    if (this.whisk !== 0) {
      const reach = clamp(this.v * this.eyes, 3, 20)
      const o = w_.copy(p)
      const far = (a: number, b: number, l: number) => {
        v_.copy(fwd).addScaledVector(right, a).addScaledVector(Z, b).normalize()
        return solid.ray(o, v_, l, least)
      }
      const h = far(0, 0, reach)
      this.ahead = h ? h.d : 99
      let [yaw, pitch, close] = [0, 0, 99]
      if (h) {
        const c = (1 - h.d / reach) ** 1.4
        const [nr, nu] = [h.nx * right.x + h.ny * right.y, h.nz]
        yaw -= nr * c * 3
        pitch += nu * c * 3
        // Right at a wall: whichever side has more room.
        if (h.nx * fwd.x + h.ny * fwd.y + h.nz * fwd.z < -0.75) {
          const [a, b, u] = [
            far(-0.9, 0, reach)?.d ?? reach,
            far(0.9, 0, reach)?.d ?? reach,
            far(0, 0.8, reach)?.d ?? reach,
          ]
          if (u > Math.max(a, b) * 1.15) {
            pitch += c * 2.4
          } else {
            yaw += (a > b ? 1 : -1) * c * 2.6
          }
        }
      }
      for (const [a, b] of [
        [-0.55, 0],
        [0.55, 0],
        [0, 0.45],
        [0, -0.45],
      ] as const) {
        const l = reach * 0.42
        const d = far(a, b, l)?.d ?? 99
        if (d > l) {
          continue
        }
        close = Math.min(close, d * 0.5)
        const c = (1 - d / l) ** 1.5
        yaw += Math.sign(a) * (a !== 0 ? c * 1.3 : 0)
        pitch -= Math.sign(b) * (b !== 0 ? c * 1.1 : 0)
      }
      this.close = close
      this.pull.yaw = yaw
      this.pull.pitch = pitch
    }
    const [y, t] = [this.pull.yaw * help, this.pull.pitch * help]
    // Somebody who steers into it means it.
    this.yaw += y * dt * (stick.x * y > 0.3 ? 0.35 : 1)
    this.pitch += t * dt * (stick.y * -t > 0.3 ? 0.35 : 1)
  }
  /** Along `step`, sliding on what is in the way. */
  protected go(step: Vector3): Hit | null {
    return this.solid.move(this.p, step, this.r, this.least)
  }
  protected readonly bump: Bump = { hard: false, nx: 0, ny: 0, nz: 1, what: '', speed: 0, head: 0 }
}

// ---------------------------------------------------------------- with an engine

export interface Engine {
  cruise: number
  top: number
  slow: number
  /** How fast it turns, and how fast it gets going. */
  turn: number
  pull: number
}
export type Stunt = 'roll' | 'loop' | 'immelmann' | 'split'
const DUTY: Record<Stunt, number> = { roll: 0.62, loop: 1.35, immelmann: 1.05, split: 1.05 }

export class Fighter extends Body {
  boosting = false
  braking = false
  help = 1
  stunt: { kind: Stunt; t: number; side: number; from: number } | null = null
  /** How hard it is pulled just now: vapor at the tips. */
  pullG = 0
  /** The weather and other planes push it about. */
  readonly wind = new Vector3()
  protected override eyes = 0.95
  /** How much tighter than usual it turns. */
  grip = 1
  engine: Engine
  constructor(solid: Solid, engine: Engine, r = 0.36) {
    super(solid, r)
    this.engine = engine
    this.v = engine.cruise
  }
  /** Head on into something, and still flying: off it, somewhat surprised. */
  bounce(h: Bump) {
    const k = h.head * 1.7
    this.fwd.x += h.nx * k
    this.fwd.y += h.ny * k
    this.fwd.z += h.nz * k + 0.12
    this.fwd.normalize()
    this.read()
    this.pitch = clamp(this.pitch, -0.7, 0.9)
    this.knock.set(h.nx * 9, h.ny * 9, h.nz * 9 + 1.5)
    this.v *= 0.6
    this.wy = this.wp = 0
    this.pose()
  }
  /** Starts a trick if there is room for it. */
  trick(kind: Stunt, side = 1) {
    if (this.stunt) {
      return false
    }
    this.stunt = { kind, t: 0, side: side < 0 ? -1 : 1, from: this.bank }
    return true
  }
  /** One small step. Says what it ran into. */
  step(dt: number, stick: Stick): Bump | null {
    const { engine: e } = this
    const want = this.boosting ? e.top : this.braking ? e.slow : e.cruise
    this.v += (want - this.v) * ease(want > this.v ? e.pull : this.braking ? 2.2 : 1.1, dt) - this.fwd.z * 9 * dt
    this.v = clamp(this.v, e.slow * 0.75, e.top * 1.25)
    // A wall right ahead: off the gas by itself, and round.
    const wall = this.help > 0.5 && !this.stunt ? clamp(1.25 - this.ahead / (this.v * 0.55)) : 0
    this.v -= this.v * wall * 0.8 * dt
    const agile =
      e.turn *
      this.grip *
      (1 + wall * 0.4) *
      (this.braking ? 1.45 : 1) *
      mix(1.12, 0.72, clamp((this.v - e.slow) / (e.top - e.slow)))
    const s = this.stunt
    if (s) {
      s.t += dt / DUTY[s.kind]
      const k = clamp(s.t)
      const was = clamp(s.t - dt / DUTY[s.kind])
      const e2 = (t: number) => t * t * (3 - 2 * t)
      if (s.kind === 'roll') {
        this.bank = s.from * (1 - k) + s.side * Math.PI * 2 * e2(k)
        this.yaw -= stick.x * agile * 0.5 * dt
        this.pitch += stick.y * agile * 0.4 * dt
        this.pose()
        // And out of the way of whatever was coming.
        v_.set(Math.sin(this.yaw), -Math.cos(this.yaw), 0)
        this.knock.addScaledVector(v_, s.side * dt * 34 * Math.sin(k * Math.PI))
      } else {
        // An arc in the plane of the wings' up, and half a roll before or after it.
        const arc =
          s.kind === 'loop' ? [0, 1, Math.PI * 2] : s.kind === 'immelmann' ? [0, 0.74, Math.PI] : [0.26, 1, Math.PI]
        const part = (from: number, to: number) =>
          e2(clamp((k - from) / (to - from))) - e2(clamp((was - from) / (to - from)))
        const by = part(arc[0]!, arc[1]!) * arc[2]!
        if (by !== 0) {
          q_.setFromAxisAngle(this.right, by)
          this.fwd.applyQuaternion(q_).normalize()
          this.up.applyQuaternion(q_).normalize()
        }
        const over = s.kind === 'immelmann' ? part(0.7, 1) : s.kind === 'split' ? part(0, 0.3) : 0
        if (over !== 0) {
          this.up.applyAxisAngle(this.fwd, over * Math.PI * s.side)
        }
        this.right.crossVectors(this.fwd, this.up).normalize()
        this.turn()
        this.v = Math.max(this.v, e.cruise * 0.9)
      }
      this.pullG = mix(this.pullG, 1, ease(9, dt))
      if (k >= 1) {
        this.stunt = null
        if (s.kind !== 'roll') {
          this.read()
          this.bank = 0
        } else {
          this.bank = 0
        }
        this.wy = this.wp = 0
        this.pose()
      }
    } else {
      // The nose answers at once and settles softly.
      this.wy += (stick.x * agile - this.wy) * ease(8, dt)
      this.wp += (stick.y * agile * 0.86 - this.wp) * ease(8, dt)
      this.yaw -= this.wy * dt * (1 / Math.max(0.5, Math.cos(this.pitch)))
      this.pitch += this.wp * dt
      // Hands off, and it comes back level.
      this.pitch -= this.pitch * (1 - Math.min(1, Math.abs(stick.y) * 3)) * ease(0.7, dt)
      this.feel(dt, this.help, stick)
      this.pitch = clamp(this.pitch, -1.25, 1.2)
      this.bank += (clamp(this.wy / e.turn, -1.3, 1.3) * 1.12 - this.bank) * ease(6.5, dt)
      this.pullG = mix(
        this.pullG,
        clamp((Math.hypot(this.wy, this.wp) / e.turn) * 1.25 * (this.v / e.cruise) - 0.55),
        ease(5, dt),
      )
      this.pose()
    }
    this.knock.multiplyScalar(Math.exp(-3.4 * dt))
    const h = this.go(
      s_
        .copy(this.fwd)
        .multiplyScalar(this.v * dt)
        .addScaledVector(this.knock, dt)
        .addScaledVector(this.wind, dt),
    )
    if (!h) {
      return null
    }
    const head = -(this.fwd.x * h.nx + this.fwd.y * h.ny + this.fwd.z * h.nz)
    const b = this.bump
    Object.assign(b, {
      nx: h.nx,
      ny: h.ny,
      nz: h.nz,
      what: h.what,
      speed: this.v,
      head,
      hard: head > 0.72 && !this.stunt,
    })
    // Along the wall, and a little off it.
    if (!b.hard) {
      this.fwd.x += h.nx * (Math.max(0, head) + 0.12)
      this.fwd.y += h.ny * (Math.max(0, head) + 0.12)
      this.fwd.z += h.nz * (Math.max(0, head) + 0.12)
      this.fwd.normalize()
      if (this.stunt) {
        this.stunt = null
      }
      this.read()
      this.pitch = clamp(this.pitch, -1.2, 1.15)
      this.knock.x += h.nx * 2.4
      this.knock.y += h.ny * 2.4
      this.knock.z += h.nz * 2.4
      this.v *= 1 - Math.max(0, head) * 0.35
      this.pose()
    }
    return b
  }
}

// ---------------------------------------------------------------- folded out of paper

export interface Fold {
  /** How far it glides for every unit it comes down. */
  glide: number
  /** The speed it likes best. */
  speed: number
  turn: number
  /** How much of a dive comes back as height. */
  keep: number
  /** How well it bears bumps, 0 to 1. */
  tough: number
}
const G = 6.4

export class Paper extends Body {
  /** Air that goes up (or down) and to the side, where it is. */
  readonly air = new Vector3()
  help = 0.8
  /** 0: flies; up to 1: hardly any speed left, the nose comes down by itself. */
  stall = 0
  /** How wet it is, 0 to 1. */
  wet = 0
  /** It lies on something. */
  down = false
  crumpled = false
  phase = Math.random() * 100
  /** How often it may still touch down and go on. */
  skips = 0
  private slide = 0
  /** How low it skims, 0 to 1: close over the ground the air holds it up. */
  low = 0
  /** Extra push, from a rubber band or a breath of wind. */
  thrust = 0
  fold: Fold
  constructor(solid: Solid, fold: Fold) {
    super(solid, 0.24, 0.1)
    this.fold = fold
  }
  step(dt: number, stick: Stick): Bump | null {
    const { fold: f } = this
    this.phase += dt
    if (this.crumpled || this.down) {
      return this.fall(dt)
    }
    const v0 = f.speed * (1 + this.wet * 0.15)
    const share = this.v / v0
    // Too slow: the nose gets heavy, but it mushes down rather than falls.
    this.stall += (smooth(0.68, 0.42, share) - this.stall) * ease(5, dt)
    const trim = -Math.asin(clamp(1 / f.glide, 0, 0.5))
    const nose = stick.y > 0 ? trim + stick.y * mix(0.95, 0.35, this.stall) : trim + stick.y * 1.12
    const t = this.phase
    // Paper is never quite still.
    const flutter =
      (Math.sin(t * 7.3) * 0.5 + Math.sin(t * 11.9 + 1) * 0.35 + Math.sin(t * 3.1) * 0.6) *
      (0.018 + this.stall * 0.07 + clamp(this.air.length() / 12) * 0.05)
    this.wp += ((mix(nose, Math.min(nose, -0.42), this.stall * 0.9) - this.pitch) * 3.6 - this.wp) * ease(9, dt)
    this.pitch += (this.wp + flutter * 2.4) * dt
    const agile = f.turn * mix(0.55, 1, clamp(share * 0.9)) * mix(1, 0.8, clamp(share - 1.4))
    this.wy += (stick.x * agile - this.wy) * ease(6, dt)
    this.yaw -= this.wy * dt
    this.feel(dt, this.help, stick)
    this.pitch = clamp(this.pitch, -1.2, 1.05)
    this.bank += (clamp(this.wy / f.turn, -1, 1) * 0.92 + flutter * 3.2 - this.bank) * ease(7, dt)
    this.pose()
    // Where it goes is a little below where it points, the more the slower it is.
    const g = this.solid.ground(this.p.x, this.p.y, this.p.z, 2.6)
    this.low += ((g ? smooth(2.3, 0.5, this.p.z - g.z) : 0) - this.low) * ease(8, dt)
    const mush = 0.62 * clamp(1.02 - share) ** 1.3 * (1 - this.low * 0.45)
    const path = Math.max(-1.35, this.pitch - mush)
    const sin = Math.sin(path)
    const drag =
      (G / f.glide) * (1 - this.low * 0.4) * share * share * (1 + this.wet * 0.7) +
      Math.abs(this.wy) * 0.34 +
      this.stall * 0.3
    // Speed for height, and most of it back.
    this.v += (-G * sin * (sin > 0 ? 1 / f.keep : 1) - drag + this.thrust) * dt
    this.v = clamp(this.v, v0 * 0.3, v0 * 3.1)
    this.thrust *= Math.exp(-1.6 * dt)
    const [cp, sp] = [Math.cos(path), Math.sin(path)]
    this.knock.multiplyScalar(Math.exp(-2.6 * dt))
    const step = s_
      .set(
        Math.cos(this.yaw) * cp * this.v + this.air.x,
        Math.sin(this.yaw) * cp * this.v + this.air.y,
        sp * this.v + this.air.z - this.wet * 0.5,
      )
      .add(this.knock)
      .multiplyScalar(dt)
    const h = this.go(step)
    if (!h) {
      return null
    }
    const head = -(this.fwd.x * h.nx + this.fwd.y * h.ny + this.fwd.z * h.nz)
    const b = this.bump
    Object.assign(b, { nx: h.nx, ny: h.ny, nz: h.nz, what: h.what, speed: this.v, head, hard: false, skip: false })
    // Flat and fast: off the ground again, once or twice.
    if (h.nz > 0.6 && this.skips > 0 && head < 0.55 && this.v > v0 * 0.92) {
      this.skips--
      b.skip = true
      this.pitch = 0.3
      this.wp = 0
      this.v *= 0.86
      this.knock.set(h.nx * 2, h.ny * 2, 3.4)
      this.pose()
      return b
    }
    if (h.nz > 0.6 && (stick.y < 0.55 || this.stall > 0.3)) {
      // Something to lie on. Belly first is a landing, nose first is not.
      if (head > 0.8 - 0.1 * (1 - f.tough) && this.v > v0 * 1.5) {
        b.hard = true
        this.crumple(h)
      } else {
        this.down = true
        this.slide = this.v
      }
      return b
    }
    if (head > mix(0.7, 0.9, f.tough) && this.v > v0 * 0.7) {
      b.hard = true
      this.crumple(h)
      return b
    }
    const push = Math.max(0, head) + 0.16
    this.fwd.x += h.nx * push
    this.fwd.y += h.ny * push
    this.fwd.z += h.nz * push
    this.fwd.normalize()
    this.read()
    this.knock.x += h.nx * 1.6
    this.knock.y += h.ny * 1.6
    this.knock.z += h.nz * 1.6
    this.v *= 1 - Math.max(0, head) * 0.45
    this.pose()
    return b
  }
  private crumple(h: Hit) {
    this.crumpled = true
    this.knock.set(h.nx, h.ny, h.nz).multiplyScalar(1.6 + this.v * 0.12)
    this.v = 0
  }
  /** Over: it slides to a stop, or tumbles down. */
  private fall(dt: number): null {
    if (this.crumpled) {
      this.knock.z -= 7 * dt
      this.knock.multiplyScalar(Math.exp(-0.6 * dt))
      this.pitch += 5 * dt * Math.min(1, this.knock.length() * 0.3)
      this.bank += 7 * dt * Math.min(1, this.knock.length() * 0.3)
      this.pose()
      const h = this.go(s_.copy(this.knock).multiplyScalar(dt))
      if (h) {
        const k = this.knock
        const d = k.x * h.nx + k.y * h.ny + k.z * h.nz
        if (d < 0) {
          k.x -= h.nx * d * 1.3
          k.y -= h.ny * d * 1.3
          k.z -= h.nz * d * 1.3
          k.multiplyScalar(0.7)
        }
        if (h.nz > 0.5 && k.length() < 0.8) {
          k.set(0, 0, 0)
          this.down = true
        }
      }
      return null
    }
    this.slide *= Math.exp(-2.4 * dt)
    if (this.slide < 0.15) {
      this.slide = 0
    }
    this.v = this.slide
    this.pitch += (0.02 - this.pitch) * ease(8, dt)
    this.bank += (0.1 * Math.sign(this.bank !== 0 ? this.bank : 1) - this.bank) * ease(6, dt)
    this.pose()
    this.go(s_.set(Math.cos(this.yaw) * this.slide * dt, Math.sin(this.yaw) * this.slide * dt, -2.2 * dt))
    return null
  }
}
