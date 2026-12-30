import { type PerspectiveCamera, Vector3 } from 'three'
import { spring } from '../../ui/lens'
import type { Ground } from './ground'

/*
 * The camera: round a point on the ground in the middle of the picture. What the hand holds stays under it, what the pointer is on stays there while one goes nearer, and
 * nothing moves by itself except to keep the lens out of a hill. Turning is always about what is in the middle just now.
 */

/** As flat and as steep as one can look, and as near as one can go. */
const [FLAT, STEEP, NEAR] = [0.35, 1.31, 5]
const KEYS = ['x', 'y', 'z', 'yaw', 'tilt', 'far'] as const
type Pose = Record<(typeof KEYS)[number], number>
const _v = new Vector3()
const _o = new Vector3()
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

export class Eye {
  readonly at = new Vector3()
  yaw = 0
  tilt = 0.72
  far = 30
  private want: Pose = { x: 0, y: 0, z: 0, yaw: 0, tilt: 0.72, far: 30 }
  /** On its way to somewhere: until a hand takes over. How fast each of it goes. */
  private fly = false
  private v: Pose = { x: 0, y: 0, z: 0, yaw: 0, tilt: 0, far: 0 }
  /** Where to after the opening, and when. */
  private then: { pose: Pose; in: number } | null = null
  /** The whole part, and where one has to be for it. */
  private readonly all: { x: number; y: number; z: number; far: number }
  readonly camera: PerspectiveCamera
  readonly land: Ground
  constructor(camera: PerspectiveCamera, land: Ground) {
    this.camera = camera
    this.land = land
    this.all = this.whole(0.6, 0.85)
  }

  /** From how far off all one can build on is in the picture, with room for the cards along the bottom. */
  whole(yaw: number, tilt: number) {
    const { land } = this
    const { min, max } = land
    const l: Array<Vector3> = []
    for (let i = 0; i <= 24; i++)
      for (let j = 0; j <= 24; j++) {
        const [x, y] = [min.x + (i / 24) * (max.x - min.x), min.y + (j / 24) * (max.y - min.y)]
        const z = land.at(x, y)
        if (z > -Infinity) l.push(new Vector3(x, y, z + 1.5))
      }
    const at = new Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, max.z)
    if (!l.length) return { x: at.x, y: at.y, z: at.z, far: 90 }
    const [ct, st, cy, sy] = [Math.cos(tilt), Math.sin(tilt), Math.cos(yaw), Math.sin(yaw)]
    // Towards the eye, to the right, and up.
    const [b, r, u] = [new Vector3(sy * ct, -cy * ct, st), new Vector3(cy, sy, 0), new Vector3(-sy * st, cy * st, ct)]
    const ty = Math.tan((this.camera.fov * Math.PI) / 360)
    const tx = ty * Math.min(2.2, this.camera.aspect)
    let far = 60
    for (let n = 0; n < 6; n++) {
      far = 0
      for (const p of l) {
        _v.subVectors(p, at)
        far = Math.max(far, Math.abs(_v.dot(r)) / (tx * 0.9) + _v.dot(b), Math.abs(_v.dot(u)) / (ty * 0.78) + _v.dot(b))
      }
      let [x0, x1, y0, y1] = [9, -9, 9, -9]
      for (const p of l) {
        _v.subVectors(p, at)
        const d = far - _v.dot(b)
        const [x, y] = [_v.dot(r) / d, _v.dot(u) / d]
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      // A little above the middle: along the bottom are the cards.
      at.addScaledVector(r, ((x0 + x1) / 2) * far).addScaledVector(
        new Vector3(-sy, cy, 0),
        (((y0 + y1) / 2 - ty * 0.07) * far) / Math.max(0.3, st),
      )
    }
    return { x: at.x, y: at.y, z: at.z, far: clamp(far, 24, 330) }
  }

  set(x: number, y: number, far: number, yaw: number, tilt: number, at = false, slow = 0) {
    this.then = null
    this.go({ x, y, z: this.floor(x, y, far), far, tilt: clamp(tilt, FLAT, STEEP), yaw }, at || !slow)
  }
  private go(p: Pose, now: boolean) {
    const { want } = this
    Object.assign(want, p, { yaw: this.yaw + Math.atan2(Math.sin(p.yaw - this.yaw), Math.cos(p.yaw - this.yaw)) })
    this.fly = !now
    for (const k of KEYS) this.v[k] = 0
    this.coast.set(0, 0)
    this.whirl.set(0, 0)
    if (now) {
      this.at.set(want.x, want.y, want.z)
      this.yaw = want.yaw
      this.tilt = want.tilt
      this.far = want.far
      this.calm = true
    }
  }
  /** All of it first, for as long as it takes to see where one is, and then down to where one might begin. */
  open(x: number, y: number, far: number, yaw: number, tilt: number) {
    // From the side that fills the picture best, not too far round from where it ends.
    const [from, w] = [-0.45, 0.45, -0.9, 0.9, -1.35, 1.35]
      .map((a) => {
        const q = [yaw + a, 0.82] as const
        return [q, this.whole(...q), Math.abs(a)] as const
      })
      .reduce((a, b) => (b[1].far * (1 + b[2] * 0.2) < a[1].far * (1 + a[2] * 0.2) ? b : a))
    Object.assign(this.all, w)
    this.go({ ...w, yaw: from[0], tilt: from[1] }, true)
    this.then = { in: 1.9, pose: { x, y, z: this.floor(x, y, far), far, yaw, tilt } }
  }
  /** Not down yet: there is something else to be decided first. */
  linger() {
    if (this.then) this.then.in = Math.max(this.then.in, 0.25)
  }
  /** Over a gap or a slot it stays as high as what lies round it: only what is wide enough to look into is gone down to. */
  private floor(x: number, y: number, far = this.want.far) {
    const h = this.land.over(x, y)
    const r = clamp(far * 0.3, 2, 14)
    const ring: Array<number> = []
    for (let q = 0; q < 16; q++) {
      const e = this.land.over(x + Math.cos(q * 0.3927) * r, y + Math.sin(q * 0.3927) * r)
      if (e > -Infinity) ring.push(e)
    }
    ring.sort((a, b) => b - a)
    const around = ring.length >= 6 ? ring[Math.floor(ring.length / 3)]! : -Infinity
    if (h > -Infinity) return around > h + 2.5 ? around : h
    return around > -Infinity ? around : (ring[0] ?? this.want.z)
  }

  // ---------------------------------------------------------------- what the hand does
  /** A hand is on it: whatever it was up to by itself is over. */
  private mine() {
    if (this.fly || this.then) {
      Object.assign(this.want, {
        x: this.at.x,
        y: this.at.y,
        z: this.at.z,
        yaw: this.yaw,
        tilt: this.tilt,
        far: this.far,
      })
      this.fly = false
      this.then = null
    }
  }
  /** Turning goes about what is in the middle of the picture, wherever one has got to. The picture stays as it is. */
  private anchor() {
    const w = this.want
    const [sx, sy, c, s] = [Math.sin(this.yaw), -Math.cos(this.yaw), Math.cos(this.tilt), Math.sin(this.tilt)]
    const { at, far, land } = this
    const step = Math.max(0.2, far / 160)
    for (let d = step * 2; d < far * 1.9; d += step) {
      const [x, y, z] = [at.x + sx * c * (far - d), at.y + sy * c * (far - d), at.z + s * (far - d)]
      if (land.over(x, y) < z) continue
      if (d < Math.max(NEAR, far * 0.4)) return
      this.at.set(x, y, z)
      this.far = d
      Object.assign(w, { x, y, z, far: d, yaw: this.yaw, tilt: this.tilt })
      return
    }
  }
  /** What is left of a throw. */
  private coast = new (class {
    x = 0
    y = 0
    set(x: number, y: number) {
      this.x = x
      this.y = y
    }
  })()
  private whirl = new (class {
    x = 0
    y = 0
    set(x: number, y: number) {
      this.x = x
      this.y = y
    }
  })()
  private hand: 'none' | 'pull' | 'turn' = 'none'
  private last = { x: 0, y: 0, yaw: 0, tilt: 0 }
  private grip: Vector3 | null = null
  /** Takes hold of the ground at a place in the picture (-1 to 1). */
  grab(u: number, v: number, on: { x: number; y: number; z: number } | null) {
    this.mine()
    this.anchor()
    this.hand = 'pull'
    this.coast.set(0, 0)
    this.grip = on ? new Vector3(on.x, on.y, on.z) : null
    const p = this.meet(u, v, this.grip?.z ?? this.want.z)
    // At the horizon there is nothing to hold.
    if (!p) this.grip = null
    else this.grip ??= p.clone()
    this.last = { x: this.want.x, y: this.want.y, yaw: this.want.yaw, tilt: this.want.tilt }
  }
  /** What was taken hold of is here now. False when it cannot be told where that is. */
  haul(u: number, v: number) {
    const p = this.grip && this.meet(u, v, this.grip.z)
    if (!p) return false
    this.shift(this.grip!.x - p.x, this.grip!.y - p.y)
    return true
  }
  /** Begins to turn it. */
  hold() {
    this.mine()
    this.anchor()
    this.hand = 'turn'
    this.whirl.set(0, 0)
    this.last = { x: this.want.x, y: this.want.y, yaw: this.want.yaw, tilt: this.want.tilt }
  }
  /** Lets go: a throw runs out quickly. */
  free() {
    this.hand = 'none'
    this.grip = null
  }
  /** Where the line through a place in the picture meets a level, once all has come to rest. */
  private meet(u: number, v: number, z: number) {
    const w = this.want
    const [c, s, cy, sy] = [Math.cos(w.tilt), Math.sin(w.tilt), Math.cos(w.yaw), Math.sin(w.yaw)]
    const t = Math.tan((this.camera.fov * Math.PI) / 360)
    const [r, q] = [u * t * this.camera.aspect, v * t]
    // Ahead, to the right, up.
    _v.set(-sy * c + cy * r - sy * s * q, cy * c + sy * r + cy * s * q, -s + c * q)
    _o.set(w.x + sy * c * w.far, w.y - cy * c * w.far, w.z + 0.5 + s * w.far)
    const d = (z - _o.z) / _v.z
    return d > 0 && d < w.far * 6 ? _o.addScaledVector(_v, d) : null
  }
  private shift(x: number, y: number) {
    const { min, max } = this.land
    const w = this.want
    w.x = clamp(w.x + x, min.x - 6, max.x + 6)
    w.y = clamp(w.y + y, min.y - 6, max.y + 6)
  }
  drift(by: number) {
    this.want.yaw += by
    this.yaw += by
  }
  turn(dx: number, dy: number) {
    this.mine()
    this.want.yaw -= dx
    this.want.tilt = clamp(this.want.tilt + dy, FLAT, STEEP)
  }
  /** In parts of the picture's height, where there is no ground to hold on to. */
  pan(dx: number, dy: number) {
    this.mine()
    const k = this.want.far * 2 * Math.tan((this.camera.fov * Math.PI) / 360)
    const [c, s] = [Math.cos(this.want.yaw), Math.sin(this.want.yaw)]
    const deep = dy / Math.max(0.35, Math.sin(this.want.tilt))
    this.shift((-dx * c + deep * -s) * k, (-dx * s + deep * c) * k)
  }
  /** Closer to what the pointer is on, which stays where it is in the picture; or away from it. */
  zoom(by: number, to?: { x: number; y: number; z: number }) {
    this.mine()
    const w = this.want
    const was = w.far
    w.far = clamp(was * Math.exp(by), NEAR, Math.max(60, this.all.far * 1.15))
    const k = w.far / was
    const p = to && Math.hypot(to.x - w.x, to.y - w.y) < was * 3 ? to : w
    const { min, max } = this.land
    w.x = clamp(p.x + (w.x - p.x) * k, min.x - 6, max.x + 6)
    w.y = clamp(p.y + (w.y - p.y) * k, min.y - 6, max.y + 6)
    // Where it looks is half a step above the ground.
    if (to && p === to) w.z = clamp(p.z + (w.z + 0.5 - p.z) * k - 0.5, min.z, max.z + 2)
    // Far enough off, all of it comes to the middle.
    if (k > 1) {
      const q = clamp((w.far / this.all.far - 0.5) * 2, 0, 1) * Math.min(1, by * 1.6)
      w.x += (this.all.x - w.x) * q
      w.y += (this.all.y - w.y) * q
      w.z += (this.all.z - w.z) * q
    }
  }

  // ---------------------------------------------------------------- picture by picture
  private look = 0
  private out = 1
  /** Is this place inside something that was built? */
  solid?: (x: number, y: number, z: number) => boolean
  /** How steep it has to be, just now, for the lens to be out in the open. */
  private least = 0
  /** Set down there this very moment. */
  private calm = false
  private steep() {
    const { x, y, z, yaw, tilt, far } = this.want
    const [sx, sy] = [Math.sin(yaw), -Math.cos(yaw)]
    const step = Math.max(0.25, far / 90)
    const blocked = (t: number) => {
      const [c, q] = [Math.cos(t), Math.sin(t)]
      for (let d = Math.max(step, far * 0.12); d < far * 1.03; d += step)
        if (
          this.land.over(x + sx * c * d, y + sy * c * d) >
          z + 0.5 + q * d - (d > far * 0.75 ? Math.min(1.4, far * 0.09) : -0.1)
        )
          return true
      return false
    }
    for (let t = tilt; t < STEEP; t += 0.05) if (!blocked(t)) return t
    // Down in a hole there is no such way: then at least the lens is above ground.
    return tilt
  }
  private held = false
  /** A nod toward what was just put down, and back. */
  private dip = 0
  private dipping = 0
  private lean = new Vector3()
  nod(x: number, y: number, much: number) {
    this.dipping += much * 0.6
    this.lean.set(x - this.at.x, y - this.at.y, 0).multiplyScalar(Math.min(1, much * 2))
  }
  /** `held`: something is in hand, so the ground under it keeps still. */
  frame(dt: number, x: number, y: number, spin: number, held = false) {
    const w = this.want
    if (this.then && (this.then.in -= dt) < 0) {
      const { pose } = this.then
      this.then = null
      this.go(pose, false)
    } else if (this.then) this.drift(dt * 0.035)
    if (held && !this.held) {
      this.mine()
      Object.assign(w, { x: this.at.x, y: this.at.y, z: this.at.z, yaw: this.yaw, tilt: this.tilt, far: this.far })
      this.coast.set(0, 0)
      this.whirl.set(0, 0)
    }
    this.held = held
    if (x || y) {
      this.mine()
      const v = Math.min(0.05, dt) * (this.far * 0.75 + 3)
      const [c, s] = [Math.cos(w.yaw), Math.sin(w.yaw)]
      this.shift((x * c - y * s) * v, (x * s + y * c) * v)
      // On foot it goes up and down with the country, but not over every step.
      w.z += (this.floor(w.x, w.y) - w.z) * (1 - Math.exp(-dt * 1.6))
    }
    if (spin) {
      if (!this.spun) this.anchor()
      this.turn(spin * dt * 1.7, 0)
    }
    this.spun = !!spin
    // A throw goes on for a moment.
    if (dt > 0) {
      const { last } = this
      if (this.hand === 'pull') {
        const k = 0.4
        this.coast.set(
          this.coast.x + ((w.x - last.x) / dt - this.coast.x) * k,
          this.coast.y + ((w.y - last.y) / dt - this.coast.y) * k,
        )
      } else if (Math.abs(this.coast.x) + Math.abs(this.coast.y) > 0.01) {
        this.shift(this.coast.x * dt, this.coast.y * dt)
        const k = Math.exp(-dt * 9)
        this.coast.set(this.coast.x * k, this.coast.y * k)
      }
      if (this.hand === 'turn') {
        const k = 0.4
        this.whirl.set(
          this.whirl.x + ((w.yaw - last.yaw) / dt - this.whirl.x) * k,
          this.whirl.y + ((w.tilt - last.tilt) / dt - this.whirl.y) * k,
        )
      } else if (Math.abs(this.whirl.x) + Math.abs(this.whirl.y) > 0.001) {
        w.yaw += this.whirl.x * dt
        w.tilt = clamp(w.tilt + this.whirl.y * dt, FLAT, STEEP)
        const k = Math.exp(-dt * 9)
        this.whirl.set(this.whirl.x * k, this.whirl.y * k)
      }
      this.last = { x: w.x, y: w.y, yaw: w.yaw, tilt: w.tilt }
    }
    // Not into a hill, and not behind one: a little steeper, and it stays that way.
    if (!held && (this.look -= dt) < 0) {
      this.look = 0.08
      this.least = this.steep()
    }
    if (!held && this.least > w.tilt) w.tilt += (this.least - w.tilt) * (this.calm ? 1 : 1 - Math.exp(-dt * 7))
    if (this.calm) this.tilt = w.tilt
    this.calm = false
    const now: Pose = { x: this.at.x, y: this.at.y, z: this.at.z, yaw: this.yaw, tilt: this.tilt, far: this.far }
    if (this.fly) {
      const s = { x: 0, v: 0 }
      for (const k of KEYS) {
        s.x = now[k]
        s.v = this.v[k]
        spring(s, w[k], 1.9, dt)
        now[k] = s.x
        this.v[k] = s.v
      }
    } else {
      // Under the hand at once, and soft when it lets go.
      const k = 1 - Math.exp(-dt * (this.hand === 'none' ? 15 : 34))
      for (const q of KEYS) now[q] += (w[q] - now[q]) * k
    }
    this.at.set(now.x, now.y, now.z)
    this.yaw = now.yaw
    this.tilt = now.tilt
    this.far = now.far
    const { camera } = this
    this.dipping += (-this.dip * 150 - this.dipping * 15) * Math.min(dt, 0.03)
    this.dip += this.dipping * Math.min(dt, 0.03)
    const at =
      this.dip * this.dip > 1e-9 ? _v.copy(this.at).addScaledVector(this.lean, Math.max(0, this.dip) * 1.2) : this.at
    const far = this.far * (1 - this.dip)
    const [ct, st] = [Math.cos(this.tilt), Math.sin(this.tilt)]
    camera.position.set(
      at.x + Math.sin(this.yaw) * ct * far,
      at.y - Math.cos(this.yaw) * ct * far,
      at.z + st * far + 0.5,
    )
    // And never inside a house.
    if (this.solid) {
      // Nor with its nose on a roof.
      const shut = (d: number) => {
        const [x, y, z] = [
          at.x + (camera.position.x - at.x) * d,
          at.y + (camera.position.y - at.y) * d,
          at.z + (camera.position.z - at.z) * d,
        ]
        return this.solid!(x, y, z) || this.solid!(x, y, z - 0.9)
      }
      // What is right before its nose counts as well: it goes in front of that.
      let d = 1
      const step = Math.min(0.08, 0.3 / far)
      for (let e = 1; e > 0.25; e -= step) if ((d - e) * far <= 2.6 && shut(e)) d = Math.max(0.2, e - step)
      this.out += (d - this.out) * (d < this.out ? 1 - Math.exp(-dt * 16) : held ? 0 : 1 - Math.exp(-dt * 5))
      camera.position.sub(at).multiplyScalar(this.out).add(at)
    }
    const low = this.land.over(camera.position.x, camera.position.y) + 0.7
    if (camera.position.z < low) camera.position.z = low
    camera.up.set(0, 0, 1)
    camera.lookAt(at.x, at.y, at.z + 0.5)
    camera.updateMatrixWorld()
  }
  private spun = false
  /** Its own pace, for the marks on the screen. */
  get still() {
    const w = this.want
    return (
      !this.then &&
      Math.abs(w.far - this.far) < this.far * 0.004 &&
      Math.abs(w.yaw - this.yaw) < 0.002 &&
      Math.hypot(w.x - this.at.x, w.y - this.at.y) < this.far * 0.002
    )
  }
}
