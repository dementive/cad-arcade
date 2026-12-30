import { must } from '../../../../core/must'
import type { Mesh } from 'three'
import { Group, Quaternion, Vector3 } from 'three'
import type { Air } from './air'
import * as H from './hangar'
import { type Fat, Hulk, type Slab } from './hulk'
import type { Target } from './wing'
import { clamp, turnTo } from './wings'

/* Airships: yours, the slow friendly ones, and theirs with guns and engines to be taken off one by one. */
const v_ = new Vector3()
const w_ = new Vector3()
const q_ = new Quaternion()
const Z = new Vector3(0, 0, 1)

export interface Bit extends Target {
  kind: 'gun' | 'engine'
  local: Vector3
  p: Vector3
  vel: Vector3
  r: number
  hp: number
  max: number
  mesh: Group
  alive: boolean
  ship: Airship
  rest: number
  burst: number
  hitAt: number
}
export type Fire = (from: Vector3, dir: Vector3, speed: number, ship: Airship) => void

const body = (big: H.Big): [Array<Slab>, Array<Fat>] => {
  // The friendly ones: a bag and what hangs below.
  if (big.long > 14) {
    return [
      [
        [0, 0, -2.48, 3.5, 1.5, 0.07],
        [0, 0, -0.08, 3.5, 1.55, 0.08],
        [0, 1.5, -2.1, 3.5, 0.06, 0.28],
        [0, -1.5, -2.1, 3.5, 0.06, 0.28],
        [0, 1.5, -0.37, 3.5, 0.06, 0.25],
        [0, -1.5, -0.37, 3.5, 0.06, 0.25],
        [2.3, 0, 0.37, 1.1, 0.85, 0.37],
        [-2.2, 0, 0.3, 0.8, 0.7, 0.3],
      ],
      [[-5, 0, 2.6, 5, 0, 2.6, 2.4]],
    ]
  }
  return [[[0, 0, -0.7, 2.3, 0.85, 0.75]], [[-3.6, 0, 2, 3.6, 0, 2, 1.9]]]
}

export class Airship {
  readonly group = new Group()
  readonly p = new Vector3()
  readonly vel = new Vector3()
  yaw = 0
  readonly hulk: Hulk
  readonly bits: Array<Bit> = []
  hp = 100
  max = 100
  alive = true
  readonly r: number
  private readonly props: Array<Group | Mesh> = []
  private readonly doors: Array<Mesh> = []
  private readonly doorHulk: Hulk | null = null
  open = false
  /** Going down, seconds. */
  sinking = 0
  name = ''
  private time = Math.random() * 50
  /** Where it goes. */
  path: Array<Vector3> | null = null
  private i = 0
  speed = 0
  readonly hangar: { half: number; high: number; from: number; to: number; z: number } | null = null
  hitAt = -9
  readonly air: Air
  readonly big: H.Big & Partial<ReturnType<typeof H.warship>>
  readonly foe: boolean
  constructor(air: Air, big: H.Big & Partial<ReturnType<typeof H.warship>>, foe: boolean) {
    this.air = air
    this.big = big
    this.foe = foe
    this.r = big.r
    this.group.add(air.mesh(big.body))
    if (big.hangar) {
      const g = (this.hangar = big.hangar)
      const [l, w, h] = [g.to, g.half, g.high]
      const fats: Array<Fat> = []
      const r = big.long * 0.115
      const top = h + 0.3
      for (let k = 0; k < (must(big.guns, 'guns').length > 6 ? 3 : 1); k++) {
        const m = big.long * (1 - k * 0.17) * 0.36
        const z = top + 0.5 + r + k * r * 1.62
        fats.push([-m, 0, z, m, 0, z, r * (1 - k * 0.1) * 0.95])
      }
      this.hulk = new Hulk(
        [
          [0, 0, -h - 0.1, l, w + 0.25, 0.1],
          [0, 0, h + 0.12, l, w + 0.25, 0.13],
          [0, w + 0.12, -h * 0.64, l, 0.12, h * 0.36],
          [0, -w - 0.12, -h * 0.64, l, 0.12, h * 0.36],
          [0, w + 0.12, h * 0.7, l, 0.12, h * 0.3],
          [0, -w - 0.12, h * 0.7, l, 0.12, h * 0.3],
        ],
        fats,
      )
      this.doorHulk = new Hulk([
        [l, 0, 0, 0.12, w, h],
        [-l, 0, 0, 0.12, w, h],
      ])
      for (const s of [1, -1]) {
        const d = air.mesh(H.door(w, h))
        d.position.x = s * l
        this.group.add(d)
        this.doors.push(d)
      }
      air.solid.more.add(this.doorHulk)
      const put = (kind: 'gun' | 'engine', at: [number, number, number], hp: number) => {
        const mesh = new Group()
        mesh.position.set(...at)
        if (kind === 'gun') {
          mesh.add(air.mesh(H.turret()))
        } else {
          mesh.add(air.mesh(H.nacelle()))
          const s = air.mesh(H.bigScrew())
          s.position.x = -1.05
          s.scale.setScalar(1.15)
          mesh.add(s)
          this.props.push(s)
        }
        this.group.add(mesh)
        this.bits.push({
          kind,
          local: new Vector3(...at),
          p: new Vector3(),
          vel: this.vel,
          r: kind === 'gun' ? 1.05 : 1.4,
          hp,
          max: hp,
          mesh,
          alive: true,
          ship: this,
          rest: 1.5 + Math.random() * 3,
          burst: 0,
          hitAt: -9,
        })
      }
      for (const g of must(big.guns, 'guns')) {
        put('gun', g, 22)
      }
      for (const e of must(big.engines, 'engines')) {
        put('engine', e, 38)
      }
    } else {
      this.hulk = new Hulk(...body(big))
      for (const at of big.props?.at ?? []) {
        const m = air.mesh(must(big.props, 'props').geo)
        m.position.set(...at)
        this.group.add(m)
        this.props.push(m)
      }
    }
    air.stuff.add(this.group)
    air.solid.more.add(this.hulk)
  }
  put(p: Vector3, yaw: number) {
    this.p.copy(p)
    this.yaw = yaw
    this.i = 0
    this.set()
  }
  private set() {
    this.group.position.copy(this.p)
    this.group.quaternion.setFromAxisAngle(Z, this.yaw)
    if (this.sinking !== 0) {
      this.group.quaternion.multiply(
        q_.setFromAxisAngle(v_.set(0.3, 1, 0).normalize(), Math.min(0.5, this.sinking * 0.05)),
      )
    }
    for (const h of [this.hulk, this.doorHulk]) {
      if (h) {
        h.p.copy(this.group.position)
        h.q.copy(this.group.quaternion)
      }
    }
    for (const b of this.bits) {
      b.p.copy(b.local).applyQuaternion(this.group.quaternion).add(this.group.position)
    }
  }
  left(kind: 'gun' | 'engine') {
    return this.bits.filter((b) => b.alive && b.kind === kind)
  }
  /** Which end of the tunnel is nearer, and a point well in front of it. */
  mouth(from: Vector3, out = 0) {
    const g = must(this.hangar, 'hangar')
    const a = this.hulk.outside(v_.set(g.to + out, 0, 0), new Vector3())
    const b = this.hulk.outside(v_.set(g.from - out, 0, 0), new Vector3())
    return a.distanceTo(from) < b.distanceTo(from) ? a : b
  }
  /** Is this in the tunnel? */
  through(p: Vector3) {
    const g = this.hangar
    if (!g) {
      return false
    }
    this.hulk.inside(p, v_)
    return Math.abs(v_.x) < g.to * 0.55 && Math.abs(v_.y) < g.half + 0.2 && Math.abs(v_.z) < g.high + 0.2
  }
  openUp() {
    if (this.open || !this.doorHulk) {
      return
    }
    this.open = true
    this.air.solid.more.delete(this.doorHulk)
    for (const d of this.doors) {
      d.visible = false
      this.group.localToWorld(v_.copy(d.position))
      this.air.fx.boom(v_, 2.2)
    }
    this.air.tones.boom(0.9)
  }
  /** How long its guns take to think, times this. */
  calm = 1
  /** `who`: what its guns look at. */
  update(dt: number, who: Target | null, fire: Fire) {
    this.time += dt
    if (this.path && this.sinking === 0) {
      const to = this.path[this.i]!
      v_.subVectors(to, this.p)
      if (v_.length() < 3 && this.i < this.path.length - 1) {
        this.i++
      }
      const turn = turnTo(this.yaw, Math.atan2(v_.y, v_.x))
      this.yaw += clamp(turn, -1, 1) * dt * 0.3
      const slow = this.i === this.path.length - 1 ? clamp(v_.length() / 8) : 1
      this.vel
        .set(Math.cos(this.yaw), Math.sin(this.yaw), clamp(v_.z / Math.max(4, Math.hypot(v_.x, v_.y)), -0.4, 0.4))
        .multiplyScalar(this.speed * slow)
      this.p.addScaledVector(this.vel, dt)
    } else {
      this.vel.set(0, 0, this.sinking !== 0 ? 0 : Math.sin(this.time * 0.5) * 0.12)
    }
    if (this.sinking !== 0) {
      this.sinking += dt
      this.p.z -= dt * Math.min(9, this.sinking * 1.4)
    } else if (!this.path) {
      this.p.addScaledVector(this.vel, dt)
    }
    this.set()
    for (const [i, s] of this.props.entries()) {
      s.rotation.x += dt * (6 + i * 0.2) * (this.sinking !== 0 ? 0.3 : 1)
    }
    for (const b of this.bits) {
      if (!b.alive) {
        if (Math.random() < dt * 7) {
          this.air.fx.puff(b.p, { x: this.vel.x, y: this.vel.y, z: 1.4 }, '#3a3633', 0.8, 1.8, 1.8, 0.8)
        }
        continue
      }
      if (b.kind !== 'gun' || !who || !who.alive || this.sinking !== 0) {
        continue
      }
      // The barrel follows, a little late.
      w_.copy(who.p)
      const d = b.p.distanceTo(who.p)
      if (who.vel) {
        w_.addScaledVector(who.vel, Math.min(1.3, d / 38) * 0.85)
      }
      v_.copy(w_).sub(b.p).normalize()
      const local = v_.clone().applyQuaternion(q_.copy(this.group.quaternion).conjugate())
      q_.setFromUnitVectors(X, local)
      b.mesh.quaternion.slerp(q_, Math.min(1, dt * 3.4))
      b.rest -= dt
      if (d > 52 || b.rest > 0) {
        continue
      }
      const at = w_
        .set(1.1, 0, 0.05)
        .applyQuaternion(b.mesh.quaternion)
        .applyQuaternion(this.group.quaternion)
        .add(b.p)
        .clone()
      if (b.burst === 0) {
        if (!this.air.solid.sees(at, who.p, 0.3)) {
          b.rest = 0.4
          continue
        }
        b.burst = 3
      }
      b.burst--
      b.rest = b.burst !== 0 ? 0.16 : (2 + Math.random() * 1.6) * this.calm
      fire(
        at,
        v_.set(1, 0, 0).applyQuaternion(b.mesh.quaternion).applyQuaternion(this.group.quaternion).clone(),
        36,
        this,
      )
    }
  }
  /** One gun or engine less. */
  lose(b: Bit) {
    b.alive = false
    b.mesh.visible = b.kind === 'engine'
    this.air.fx.boom(b.p, b.kind === 'engine' ? 2.6 : 1.8)
    this.air.tones.boom(0.8)
  }
  end() {
    this.alive = false
    this.air.stuff.remove(this.group)
    this.air.solid.more.delete(this.hulk)
    if (this.doorHulk) {
      this.air.solid.more.delete(this.doorHulk)
    }
  }
}
const X = new Vector3(1, 0, 0)
