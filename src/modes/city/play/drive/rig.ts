/** The vehicle itself: its body, wheels and the way it reads the ground, ramps and walls under it. */

import { must } from '../../../../core/must'
import { beamGeometry, beamMaterial } from '../../render/kit'
import type { Look } from '../../people/look'
import type { World } from '../../world/world'
import type { What } from '../solid'
import { drop } from './bits'
import type { Drive, Go } from './drive'
import { M, clamp } from './eye'
import { type Model, type Spec, type Kind, type Own, SPECS, manner, model } from './rides'
import { sfx } from './sfx'
import { isInstanced } from '../typed'
import {
  type BufferGeometry,
  type InstancedMesh,
  Vector3,
  Mesh,
  type MeshBasicMaterial,
  Matrix4,
  Quaternion,
  type Object3D,
} from 'three'

/** The instanced mesh of that name in the model. */
const instanced = (group: Object3D, name: string): InstancedMesh => {
  const o = group.getObjectByName(name)
  return must(isInstanced(o) ? o : undefined, name)
}
const a_ = new Vector3()
const b_ = new Vector3()
const m_ = new Matrix4()
const q_ = new Quaternion()
const s_ = new Vector3(1, 1, 1)
const Z = new Vector3(0, 0, 1)

export interface Floor {
  z: number
  what: What | 'ramp' | 'box'
  wall: boolean
  nz: number
}
export interface Ramp {
  x: number
  y: number
  z: number
  h: number
  l: number
  w: number
  t: number
}
export type Block = { x: number; y: number; z: number; h: number; l: number; w: number; t: number }
export type SimCar = World['sim']['cars']['list'][number]
const GRAVITY = 5.2

/** The way of the rails. */
export class Rail {
  at: Array<number> = [0]
  len = 0
  readonly p: Array<[number, number]>
  readonly z: number
  constructor(p: Array<[number, number]>, z: number) {
    this.p = p
    this.z = z
    for (let i = 1; i <= p.length; i++) {
      const [a, b] = [p[i - 1]!, p[i % p.length]!]
      this.len += Math.hypot(b[0] - a[0], b[1] - a[1])
      this.at.push(this.len)
    }
  }
  spot(s: number, o: Vector3) {
    s = ((s % this.len) + this.len) % this.len
    let [a, b] = [0, this.at.length - 1]
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (this.at[m]! <= s) {
        a = m
      } else {
        b = m
      }
    }
    const [p, q] = [this.p[a]!, this.p[(a + 1) % this.p.length]!]
    const k = (s - this.at[a]!) / (this.at[a + 1]! - this.at[a]! !== 0 ? this.at[a + 1]! - this.at[a]! : 1)
    return o.set(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, this.z)
  }
  nearest(x: number, y: number) {
    let [d, s] = [Infinity, 0]
    for (let i = 0; i < this.p.length; i++) {
      const e = Math.hypot(this.p[i]![0] - x, this.p[i]![1] - y)
      if (e < d) {
        d = e
        s = this.at[i]!
      }
    }
    return s
  }
}

/** How long one dig takes. */
const DIG = 1.25
export class Rig {
  readonly p = new Vector3()
  h = 0
  v = new Vector3()
  air = 0
  pitch = 0
  roll = 0
  /** Sideways, for the ears and the tires. */
  slip = 0
  f = 0
  on: Floor['what'] = 'street'
  wet = 0
  spun = 0
  private yr = 0
  private bounce = 0
  private bv = 0
  private lean = 0
  private safe: Array<{ p: Vector3; h: number }> = []
  private jam = 0
  private readonly mark = new Vector3()
  private tried = 0
  private side = 0
  private keep = 0
  readonly m: Model
  readonly spec: Spec
  readonly balls: Array<number> = []
  readonly r: number
  /** For one that is driven by somebody else: how much of what is in the papers it gives. */
  force = 1
  s = 0
  private readonly step1: number = 1.9
  private readonly beam: Mesh<BufferGeometry, MeshBasicMaterial> | null = null
  /** Seconds into a dig. */
  dig = 0
  get name() {
    return this.own?.name ?? this.spec.name
  }
  /** How far it leans over, for one with three wheels. */
  get tips() {
    return Math.abs(this.lean)
  }
  readonly kind: Kind
  readonly d: Drive
  readonly own: Own | undefined
  constructor(kind: Kind, look: Look, d: Drive, color?: string, own?: Own) {
    this.kind = kind
    this.d = d
    this.own = own
    this.spec = own ? { ...SPECS[kind], ...manner(own).spec } : SPECS[kind]
    this.m = model(kind, look, d.world, color, own)
    if (kind !== 'train') {
      this.m.group.scale.setScalar(M)
    } else {
      const w = instanced(this.m.group, 'wagons')
      w.geometry.computeBoundingBox()
      const b = must(w.geometry.boundingBox, 'boundingBox')
      this.step1 = (b.max.x - b.min.x) * 1.04
    }
    this.m.group.rotation.order = 'ZYX'
    const l = this.spec.len * M
    this.r = ((this.spec.wid * M) / 2) * 0.94
    const reach = Math.max(0, l / 2 - this.r)
    const n = Math.max(1, Math.ceil((reach * 2) / (this.r * 1.7)) + (reach > 0.02 ? 1 : 0))
    for (let i = 0; i < n; i++) {
      this.balls.push(n === 1 ? 0 : -reach + (2 * reach * i) / (n - 1))
    }
    if (!['bike', 'heli', 'train', 'boat'].includes(kind)) {
      this.beam = new Mesh(beamGeometry(2.4, 1.2), beamMaterial())
      this.beam.renderOrder = 4
      this.beam.scale.setScalar(1 / M)
      this.beam.position.set(this.spec.len / 2, 0, 0.12)
      this.m.group.add(this.beam)
    }
  }
  get speed() {
    return Math.hypot(this.v.x, this.v.y)
  }
  /** Has it stood, floated or hovered here? */
  put(p: Vector3, h: number) {
    this.p.copy(p)
    this.h = h
    this.v.set(0, 0, 0)
    this.air = 0
    this.yr = 0
    this.wet = 0
    this.safe = [{ p: p.clone(), h }]
    if (this.kind === 'train') {
      this.s = must(this.d.rail, 'rail').nearest(p.x, p.y)
    }
    this.show(0.016, { x: 0, y: 0, hand: false, hop: false, boost: false, up: 0 })
  }
  step(dt: number, go: Go) {
    if (this.kind === 'digger') {
      // It digs or it drives.
      if (this.dig !== 0 || (go.hand && this.speed < 0.7 && this.air < 0.07 && this.on !== 'water')) {
        const was = this.dig
        this.dig += dt
        this.v.multiplyScalar(Math.exp(-dt * 9))
        go = { ...go, x: 0, y: 0 }
        this.d.digs(this, was)
        if (this.dig > DIG) {
          this.dig = 0
        }
      }
      // Still rolling: first it stops.
      else if (go.hand && this.air < 0.07) {
        this.v.multiplyScalar(Math.exp(-dt * 7))
        go = { ...go, y: 0 }
      }
      go = { ...go, hand: false }
    }
    if (this.kind === 'train') {
      this.ride(dt, go)
      return
    }
    if (this.kind === 'heli') {
      const n = Math.max(1, Math.ceil((this.v.length() * dt) / 0.12))
      for (let i = 0; i < n; i++) {
        this.fly(dt / n, go)
      }
    } else {
      const n = Math.max(1, Math.ceil((this.speed * dt) / 0.09))
      for (let i = 0; i < n; i++) {
        this.roll1(dt / n, go, i === 0)
      }
    }
    this.show(dt, go)
  }
  private roll1(dt: number, go: Go, first: boolean) {
    const { spec, v, p, d, kind } = this
    const [c, s] = [Math.cos(this.h), Math.sin(this.h)]
    let f = v.x * c + v.y * s
    let w = -v.x * s + v.y * c
    const down = this.air < 0.07
    const boat = kind === 'boat'
    const soft = !['street', 'paving', 'metal', 'deck', 'bridge', 'ramp', 'box', 'roof', 'house', 'built'].includes(
      this.on,
    )
    const top0 = spec.top * this.force
    let top = top0 * (boat ? (this.on === 'water' ? 1 : spec.rough) : soft ? spec.rough : kind === 'snow' ? 0.72 : 1)
    if (go.boost && d.fuel > 0 && go.y > 0) {
      top *= 1.42
    }
    if (down) {
      if (go.y > 0) {
        f +=
          (f < 0
            ? spec.acc * 2.2
            : spec.acc *
              (this === d.rig ? 1 : 1.7) *
              (go.boost && d.fuel > 0 ? 1.9 : 1) *
              Math.max(0, 1 - Math.max(0, f) / top)) *
          go.y *
          dt
      } else if (go.y < 0) {
        f = f > 0.12 ? Math.max(0, f - spec.acc * 1.9 * dt) : Math.max(-top * 0.36, f - spec.acc * 0.75 * dt)
      } else {
        f *= Math.exp(-dt * (boat ? 0.5 : 0.42))
      }
      if (Math.abs(f) > top) {
        f += (Math.sign(f) * top - f) * (1 - Math.exp(-dt * 1.7))
      }
      if (go.hand) {
        f *= Math.exp(-dt * 0.5)
      }
      const loose = go.hand || (Math.abs(w) > 0.85 && Math.abs(go.x) > 0.3)
      const grip =
        (loose ? spec.slide * (go.hand ? 1 : 1.7) : spec.grip) * (soft && kind !== 'snow' && !boat ? 0.72 : 1)
      const lost = w * (1 - Math.exp(-grip * dt))
      w -= lost
      // What a slide takes off sideways comes back forward: a drift does not cost everything.
      f += Math.abs(lost) * 0.42 * Math.sign(f !== 0 ? f : 1)
      const k = Math.abs(f) / top0
      const want =
        -go.x *
        spec.turn *
        (kind === 'digger' ? 1 : clamp(k / 0.22, 0, 1)) *
        (1 - 0.4 * Math.min(1, k)) *
        (kind === 'digger' && f > -0.3 ? 1 : Math.sign(f !== 0 ? f : 1)) *
        (go.hand ? 1.5 : 1)
      this.yr += (want - this.yr) * (1 - Math.exp(-dt * (go.hand ? 6 : 10)))
      const hop = spec.hop ?? 0
      if (go.hop && first && hop !== 0) {
        v.z = Math.max(hop, v.z + hop * 0.75)
        this.air = 0.1
        p.z += 0.01
        sfx.jump()
        this.spun = 0
      }
    } else {
      const flick = kind === 'bike' ? 6.4 : 2.2
      this.yr += (-go.x * flick - this.yr) * (1 - Math.exp(-dt * 5))
      this.spun += this.yr * dt
    }
    this.f = f
    this.slip = w
    v.x = f * c - w * s
    v.y = f * s + w * c
    // In the air it turns without going elsewhere.
    this.h += this.yr * dt
    // Against a post it turns on the spot, or finds its own way around.
    this.jam = down && Math.abs(go.y) > 0.3 && Math.abs(f) < 0.4 ? this.jam + dt : Math.max(0, this.jam - dt * 2)
    if (this.jam > 0.3) {
      const dir = Math.sign(go.y)
      if (go.x !== 0) {
        this.h -= go.x * dir * 1.6 * dt
      }
      if (this.side === 0) {
        const nose = (dir > 0 ? this.balls[this.balls.length - 1]! : this.balls[0]!) + dir * (this.r + 0.14)
        const open = (k: number) =>
          d.solid.free(a_.set(p.x + c * nose - s * k, p.y + s * nose + c * k, p.z + 0.2), 0.13, 0.03)
        this.side = [1, -1].sort(() => Math.random() - 0.5).find((k) => open(k * 0.42) && open(k * 0.3)) ?? 0
      }
      if (this.side !== 0 && go.x === 0) {
        p.x -= s * this.side * 0.9 * dt
        p.y += c * this.side * 0.9 * dt
        this.h += this.side * dir * 0.5 * dt
      }
    } else if (this.jam <= 0) {
      this.side = 0
    }
    // Gets nowhere: first the other side, then somebody lifts it onto the road.
    if (Math.abs(go.y) < 0.3 || !down || p.distanceTo(this.mark) > 0.4) {
      this.mark.copy(p)
      this.tried = 0
    }
    const was = this.tried
    this.tried += dt
    if (was < 1.3 && this.tried >= 1.3) {
      this.side = -this.side
    }
    if (this.tried > 2.6) {
      this.tried = 0
      this.rescue('stuck')
      return
    }
    const [ox, oy, oz] = [p.x, p.y, p.z]
    p.x += v.x * dt
    p.y += v.y * dt
    this.walls(kind === 'bike' ? 0.09 : 0.1)
    d.bumps(this)
    // The ground under the middle, the nose and the tail.
    const [c2, s2] = [Math.cos(this.h), Math.sin(this.h)]
    const l = spec.len * M * 0.36
    const high = kind === 'digger' ? 0.3 : kind === 'snow' ? 0.17 : kind === 'bike' ? 0.09 : 0.115
    let g = d.floor(p.x, p.y, p.z)
    const [zm, what, wall] = [g.z, g.what, g.wall]
    g = d.floor(p.x + c2 * l, p.y + s2 * l, p.z)
    const [zf, wf] = [g.z, g.wall]
    g = d.floor(p.x - c2 * l, p.y - s2 * l, p.z)
    const zb = g.z
    if (
      down &&
      (wall || wf || zm - p.z > high || (zf - p.z > high * 1.7 && f > 0) || (zb - p.z > high * 1.7 && f < 0))
    ) {
      p.set(ox, oy, oz)
      const hit = Math.abs(f)
      v.x *= -0.3
      v.y *= -0.3
      if (hit > 0.7) {
        d.hit(this, hit)
      }
      return
    }
    const deep = zm < -1e8
    if (down && !deep && zm > p.z + v.z * dt - GRAVITY * dt * dt - 0.028) {
      const rise = (zm - p.z) / dt
      p.z += (zm - p.z) * (1 - Math.exp(-dt * 40))
      v.z = clamp(v.z + (clamp(rise, -5, 5) - v.z) * (1 - Math.exp(-dt * 26)), -5, 5)
      this.air = 0
      this.on = what
    } else {
      if (this.air < 0.07) {
        this.air = 0.07
        this.spun = 0
      }
      this.air += dt
      v.z -= GRAVITY * dt
      p.z += v.z * dt
      if (!deep && p.z <= zm) {
        const fast = -v.z
        p.z = zm
        this.on = what
        this.bv -= Math.min(2.6, fast * 0.55)
        if (what === 'water' && !boat) {
          sfx.splash()
          d.fx.spray(p.x, p.y, p.z, v.x * 0.3, v.y * 0.3, 22)
        } else if (fast > 0.8) {
          sfx.land(fast)
          d.fx.dust(p.x, p.y, p.z, 6, soft ? '#b9a27a' : '#d8d0bf', 1.2)
        }
        d.landed(this, this.air, this.spun)
        this.air = 0
        v.z = 0
      }
    }
    // Water is for boats.
    if (this.on === 'water' && !boat && this.air < 0.07) {
      this.wet += dt
      v.multiplyScalar(Math.exp(-dt * 2.4))
      if (this.wet > 1.3) {
        this.rescue('wet')
      }
    } else {
      this.wet = 0
    }
    if (p.z < d.world.part.min.z - 12 || this.air > 5.5) {
      this.rescue('gone')
    }
    // Nose and tail.
    const near = (z: number) => (Math.abs(z - zm) < 0.5 ? z : zm)
    const tp = this.air < 0.07 ? Math.atan2(near(zf) - near(zb), l * 2) : clamp(v.z * 0.1, -0.5, 0.4)
    this.pitch += (tp - this.pitch) * (1 - Math.exp(-dt * (this.air < 0.07 ? 16 : 3)))
    if (first && this.air < 0.07) {
      const q = spec.wid * M * 0.42
      const zl = near(d.floor(p.x - s2 * q, p.y + c2 * q, p.z).z)
      const zr = near(d.floor(p.x + s2 * q, p.y - c2 * q, p.z).z)
      this.roll += (Math.atan2(zl - zr, q * 2) - this.roll) * (1 - Math.exp(-dt * 12))
    } else if (this.air > 0.1) {
      this.roll *= Math.exp(-dt * 2)
    }
    // Where to go back to.
    this.keep -= dt
    if (
      this.keep < 0 &&
      this.air < 0.01 &&
      (boat ? this.on === 'water' : this.on !== 'water') &&
      Math.abs(zf - zb) < 0.12 &&
      !(this.safe.length !== 0 && this.safe[this.safe.length - 1]!.p.distanceTo(p) < 0.5)
    ) {
      this.keep = 0.35
      this.safe.push({ p: p.clone(), h: this.h })
      if (this.safe.length > 8) {
        this.safe.shift()
      }
    }
  }
  /** Out of the walls, and off them. */
  private walls(up: number) {
    const { p, v, d } = this
    for (const o of this.balls) {
      const [c, s] = [Math.cos(this.h), Math.sin(this.h)]
      a_.set(p.x + c * o, p.y + s * o, p.z + up + this.r)
      const [x, y] = [a_.x, a_.y]
      d.solid.push(a_, this.r, 0.035)
      d.boxed(a_, this.r)
      let [dx, dy] = [a_.x - x, a_.y - y]
      const l = Math.hypot(dx, dy)
      if (l < 1e-4) {
        continue
      }
      p.x += dx
      p.y += dy
      dx /= l
      dy /= l
      const into = v.x * dx + v.y * dy
      if (into < 0) {
        v.x -= dx * into * 1.3
        v.y -= dy * into * 1.3
        this.yr += clamp((c * dy - s * dx) * o * -into * 16, -2.2, 2.2)
        if (-into > 0.9) {
          d.hit(this, -into, x - dx * this.r, y - dy * this.r)
        } else if (-into > 0.15 && Math.random() < 0.3) {
          d.fx.sparks(x - dx * this.r, y - dy * this.r, p.z + 0.08, 1)
        }
      }
    }
  }
  private fly(dt: number, go: Go) {
    const { v, p, d, spec } = this
    const [c, s] = [Math.cos(this.h), Math.sin(this.h)]
    let f = v.x * c + v.y * s
    let w = -v.x * s + v.y * c
    const g = d.floor(p.x, p.y, p.z)
    const low = p.z < g.z + 0.02
    f +=
      (go.y > 0
        ? go.y * spec.acc * (1 - f / (spec.top * (go.boost && d.fuel > 0 ? 1.4 : 1)))
        : go.y < 0
          ? f > 0
            ? -spec.acc * 1.4
            : -spec.acc * 0.6 * (1 + f / (spec.top * 0.4))
          : -f * 0.9) *
      dt *
      (low ? 0.35 : 1)
    w *= Math.exp(-spec.grip * dt)
    this.yr += (-go.x * spec.turn - this.yr) * (1 - Math.exp(-dt * 5))
    this.h += this.yr * dt * (low ? 0.4 : 1)
    this.f = f
    this.slip = w
    v.x = f * c - w * s
    v.y = f * s + w * c
    if (low) {
      v.x *= Math.exp(-dt * 2.5)
      v.y *= Math.exp(-dt * 2.5)
    }
    v.z += (go.up * 3.6 - v.z) * (1 - Math.exp(-dt * 3.2))
    const top = d.world.part.max.z + 46
    if (p.z > top && v.z > 0) {
      v.z = 0
    }
    p.addScaledVector(v, dt)
    for (const o of this.balls) {
      const [c1, s1] = [Math.cos(this.h), Math.sin(this.h)]
      a_.set(p.x + c1 * o, p.y + s1 * o, p.z + 0.3)
      b_.copy(a_)
      d.solid.push(a_, 0.27, 0.05)
      b_.subVectors(a_, b_)
      const l = b_.length()
      if (l > 1e-4) {
        p.add(b_)
        b_.divideScalar(l)
        const into = v.dot(b_)
        if (into < 0) {
          v.addScaledVector(b_, -into * 1.35)
          if (-into > 1.2 && b_.z < 0.7) {
            d.hit(this, -into)
          }
        }
      }
    }
    if (g.z > -1e8 && p.z < g.z) {
      p.z = g.z
      if (v.z < 0) {
        v.z = 0
      }
      if (g.what === 'water') {
        p.z += 0.02
      }
    }
    if (p.z < d.world.part.min.z - 14) {
      v.z = 3
    }
    this.air = low ? 0 : 1
    this.on = g.what
    this.pitch +=
      (clamp((-f / spec.top) * 0.3 + (go.y < 0 ? 0.12 : 0), -0.4, 0.3) - this.pitch) * (1 - Math.exp(-dt * 4))
    this.roll +=
      (clamp(this.yr * 0.16 * (0.4 + Math.abs(f) / spec.top), -0.5, 0.5) * -1 - this.roll) * (1 - Math.exp(-dt * 4))
  }
  private ride(dt: number, go: Go) {
    const { spec, d } = this
    const rail = must(d.rail, 'rail')
    if (go.y > 0) {
      this.f += spec.acc * (1 - this.f / (spec.top * (go.boost && d.fuel > 0 ? 1.3 : 1))) * dt
    } else if (go.y < 0 || go.hand) {
      this.f = Math.max(go.hand ? 0 : -2, this.f - spec.acc * (go.hand ? 2.6 : 1.7) * dt)
    } else {
      this.f *= Math.exp(-dt * 0.1)
    }
    // Nobody passes on one rail.
    const others = d.world.sim.transit.rail
    if (others) {
      for (const t of others.trains) {
        const gap = (((t.s - 9 * this.step1 - 1.5 - this.s) % rail.len) + rail.len) % rail.len
        if (gap < 26 && this.f > 0) {
          this.f = Math.min(this.f, Math.max(0, gap * 0.8))
        }
      }
    }
    this.s = (this.s + this.f * dt + rail.len) % rail.len
    const w = instanced(this.m.group, 'wagons')
    const n = instanced(this.m.group, 'nose')
    for (let i = 0; i < w.count; i++) {
      rail.spot(this.s - i * this.step1, a_)
      rail.spot(this.s - (i + 0.9) * this.step1, b_)
      const h = Math.atan2(a_.y - b_.y, a_.x - b_.x)
      a_.add(b_).multiplyScalar(0.5)
      a_.z = rail.z + 0.12
      m_.compose(a_, q_.setFromAxisAngle(Z, h), s_)
      w.setMatrixAt(i, m_)
      if (i === 0) {
        this.p.copy(a_)
        this.h = h
        n.setMatrixAt(0, m_.compose(b_.set(0.84, 0, 0).applyMatrix4(m_), q_, s_))
      }
    }
    w.instanceMatrix.needsUpdate = n.instanceMatrix.needsUpdate = true
    this.v.set(Math.cos(this.h) * this.f, Math.sin(this.h) * this.f, 0)
    this.on = 'bridge'
    d.motor?.set(Math.abs(this.f) / spec.top, go.y > 0 ? 1 : 0, false)
  }
  /** Back where it last stood well. */
  rescue(why: 'wet' | 'gone' | 'stuck') {
    const { good, run, way } = this.d
    const up =
      this === this.d.rig && run && !run.over && good && !way?.line && Math.abs(good.p.z - this.p.z) > 0.8
        ? { p: good.p.clone(), h: good.h }
        : null
    const q = up ??
      (why === 'stuck' && this.kind !== 'boat' && this.kind !== 'heli' ? this.d.free(this) : null) ??
      this.safe[Math.max(0, this.safe.length - 4)] ?? { p: this.p.clone(), h: this.h }
    this.safe = [q]
    this.p.copy(q.p)
    this.p.z += 0.12
    this.h = q.h
    this.v.set(0, 0, 0)
    this.air = 0
    this.wet = 0
    this.yr = 0
    this.pitch = this.roll = 0
    if (this === this.d.rig) {
      this.d.back(why)
    }
  }
  private show(dt: number, go: Go) {
    const { m, spec, kind } = this
    // Its wagons stand where they stand.
    if (kind === 'train') {
      return
    }
    const g = m.group
    g.position.copy(this.p)
    this.bv += (-this.bounce * 260 - this.bv * 17) * dt
    this.bounce = clamp(this.bounce + this.bv * dt * 6, -0.24, 0.24)
    const boat = kind === 'boat'
    if (boat && this.on === 'water') {
      g.position.z += Math.sin(this.d.time * 2.2) * 0.012 - 0.01
    }
    if (this.wet !== 0) {
      g.position.z -= Math.min(0.12, this.wet * 0.1)
    }
    const plane = boat && this.on === 'water' ? clamp(this.f / spec.top, 0, 1) * 0.12 : 0
    g.rotation.set(-this.roll * -1, -this.pitch - plane, this.h)
    const k =
      kind === 'bike' ? 0.2 : kind === 'snow' || boat ? 0.09 : kind === 'tuk' ? -0.075 : kind === 'digger' ? 0 : -0.045
    this.lean +=
      (this.yr * Math.min(3, Math.abs(this.f)) * k * (kind === 'heli' ? 0 : 1) - this.lean) * (1 - Math.exp(-dt * 8))
    // Three wheels go up with the rest of it.
    if (kind === 'tuk') {
      const a = clamp(-this.lean, -0.44, 0.44)
      g.rotation.x += a
      g.position.z += Math.abs(Math.sin(a)) * spec.wid * M * 0.42
    } else {
      m.body.rotation.x = clamp(-this.lean, -0.65, 0.65)
    }
    m.body.rotation.y =
      kind === 'heli'
        ? 0
        : clamp((go.y > 0 ? -0.022 : go.y < 0 && this.f > 0.3 ? 0.035 : 0) * ((spec.hop ?? 0) !== 0 ? 0 : 1), -0.1, 0.1)
    m.body.position.z = this.bounce
    // One cylinder.
    if (kind === 'tuk') {
      m.body.position.z += Math.sin(this.d.time * 52) * 0.012
    }
    if (kind === 'digger') {
      const q = this.dig / DIG
      const down =
        this.dig !== 0
          ? Math.sin(Math.min(1, q * 1.9) * Math.PI * 0.5) * (q < 0.55 ? 1 : Math.max(0, 1 - (q - 0.55) / 0.35))
          : 0
      const curl = this.dig !== 0 ? clamp((q - 0.4) / 0.2, 0, 1) * clamp((1 - q) / 0.15, 0, 1) : 0
      const arm = (n: string) => must(m.body.getObjectByName(n), n)
      const [a1, a2, a3] = [arm('boom'), arm('stick'), arm('bucket')]
      const e = 1 - Math.exp(-dt * 14)
      a1.rotation.y += (-0.12 + down * 0.62 - a1.rotation.y) * e
      a2.rotation.y += (0.62 - down * 0.72 + curl * 0.5 - a2.rotation.y) * e
      a3.rotation.y += (0.5 - down * 0.75 + curl * 1.3 - a3.rotation.y) * e
      m.body.position.z += Math.sin(this.d.time * 40) * 0.006 * (0.4 + Math.min(1, Math.abs(this.f)))
    }
    for (const w of m.rolls) {
      w.o.rotation.y += (this.f * dt) / (w.r * M)
      if (w.front) {
        must(w.o.parent, 'parent').rotation.z +=
          (-go.x * 0.42 - must(w.o.parent, 'parent').rotation.z) * (1 - Math.exp(-dt * 12))
      }
    }
    for (const w of m.spins) {
      if (kind === 'heli' && w.v === 24) {
        w.o.rotation.z += dt * w.v
      } else {
        w.o.rotation.y += dt * w.v
      }
    }
    if (m.stop) {
      m.stop.visible = (go.y < 0 && this.f > 0.1) || go.hand
    }
    if (m.doll) {
      m.doll.speed = 0
      m.doll.pose = kind === 'boat' || kind === 'digger' || kind === 'tuk' ? 'sit' : 'ride'
      m.doll.step(dt)
    }
    if (kind === 'ambulance') {
      for (const i of [0, 1]) {
        const o = m.body.getObjectByName(`flash${i}`)
        if (o) {
          o.visible = (this.d.time * 2.6) % 1 < 0.5 === (i === 0)
        }
      }
    }
    if (this.beam) {
      const n = this.d.world.u.uNight.value
      this.beam.visible = n > 0.1 && this.air < 0.3
      this.beam.material.color.setScalar(n * 1.2)
    }
  }
  end() {
    this.m.group.removeFromParent()
    if (this.beam) {
      this.beam.material.dispose()
    }
    this.m.end()
    drop(this.m.group)
  }
}
