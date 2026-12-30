import { Matrix4 } from 'three'
import { type Look, lookOf, type Moment, Pose, SPIN } from './crew'
import { BONES, solve } from './puppet'
import type { Unit } from './sim'
import { clamp, ease } from './maths'

/* One worker as it is drawn, with the pose it had a moment ago. */

const next = new Map<number, Pose>()

/** One worker as it is drawn: remembers how it stood a moment ago, so it moves instead of jumping. */
export class Doll {
  readonly look: Look
  readonly joints = Array.from({ length: BONES }, () => new Matrix4())
  private now: Float32Array
  private fresh = true
  private step = 0
  private go = 0
  private walked = 0
  /** Counts up from the blow, to time the follow-through. */
  private since = 9
  private blows = 0
  private stun = 0
  /** Arms up: a new age, or it is over and they are still here. */
  cheer = 0
  /** Lit up for a moment by a blow that counted. */
  flash = 0
  /** Where it is drawn: between the last step of the battle and the one before. */
  s = 0
  t = 0
  h = 0
  face = 0
  /** Made on the spot, not hired: pops up instead of walking out of the door. */
  readonly pops: boolean
  readonly u: Unit
  constructor(u: Unit, pops = false) {
    this.u = u
    this.pops = pops
    this.look = lookOf(u.k.id)
    this.now = new Float32Array(this.look.bones.length * 6)
    this.walked = u.walked
  }
  readonly moment: Moment = { time: 0, step: 0, go: 0, wind: 0, hit: 0, back: 0, stun: 0, down: 0, own: 0, fast: 1 }

  /** `f` runs from 0 at the step before to 1 at the last one. */
  place(f: number) {
    const { u } = this
    const { was } = u
    this.s = was.s + (u.s - was.s) * f
    this.t = was.t + (u.t - was.t) * f
    this.h = was.h + (u.h - was.h) * f
    this.face = was.face + (u.face - was.face) * f
  }
  /** `lag` is how long before the last step of the battle this picture is. */
  pose(root: Matrix4, time: number, dt: number, f = 1, lag = 0) {
    const { u, look, moment: m } = this
    const n = look.bones.length
    let p = next.get(n)
    if (!p) {
      next.set(n, (p = new Pose(n)))
    }
    p.clear()
    const walked = u.was.walked + (u.walked - u.was.walked) * f
    const moved = walked - this.walked
    this.walked = walked
    const pace = dt > 0 ? moved / dt : 0
    this.go += ((u.alive && u.stun <= 0 ? clamp(pace / (u.k.speed * 0.7)) : 0) - this.go) * Math.min(1, dt * 9)
    // Feet turn over with the ground they cover.
    this.step += (moved / (look.size * (u.k.role === 'heavy' ? 2.6 : 2.3))) * Math.PI * 0.5
    if (u.blows !== this.blows) {
      this.blows = u.blows
      this.since = 0
    } else {
      this.since += dt
    }
    m.time = time
    m.step = this.step
    m.go = this.go
    m.own = (u.id * 0.618034) % 1
    const wind = u.state === 'wind' ? clamp(1 - (u.timer + lag) / u.span) : 0
    m.wind = u.alive ? ease(clamp(wind * 1.25)) : 0
    // The blow is over in a tenth of a second and held a moment, so that it can be seen.
    const swing = 0.075
    const hold = swing + Math.min(0.17, u.k.rest * 0.28)
    const away = Math.min(0.42, u.k.rest * 0.62)
    m.hit =
      !u.alive || u.state === 'wind'
        ? 0
        : this.since < swing
          ? clamp(0.35 + this.since / swing)
          : this.since < hold
            ? 1
            : 1 - ease(clamp((this.since - hold) / away))
    m.back = !u.alive || u.state === 'wind' ? 0 : this.since < hold + away ? clamp((this.since - hold) / away) : 0
    this.stun += ((u.alive && u.stun > 0 ? Math.min(1, u.stun * 2) : 0) - this.stun) * Math.min(1, dt * 12)
    m.stun = this.stun > 0.02 ? this.stun : 0
    m.down = u.state === 'down' ? clamp(1 - (u.timer + lag) / u.span) + 0.001 : 0
    look.pose(p, u, m)
    if (this.cheer !== 0 && look.bones.length > 12) {
      p.turn(3, -0.5, -2.5).turn(5, 0.5, -2.5)
    }
    if (u.hurt > 0 && u.alive) {
      p.turn(0, 0, -0.35 * (u.hurt / 0.22) * (u.k.mass > 3 ? 0.35 : 1))
    }
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * (m.hit > 0.3 ? 55 : m.down > 0 ? 30 : 19))
    this.fresh = false
    for (let i = 0; i < p.a.length; i++) {
      this.now[i]! += (p.a[i]! - this.now[i]!) * k
    }
    for (const b of SPIN[u.k.id] ?? []) {
      for (let i = b * 3; i < b * 3 + 3; i++) {
        this.now[i] = p.a[i]!
      }
    }
    solve(look.bones, this.now, root, this.joints)
    return this.joints
  }
}
