import { type PerspectiveCamera, Vector3 } from 'three'
import { spring, swing } from '../../ui/lens'
import type { Track } from '../../ui/track'
import type { Solid } from '../solid'

/* The camera behind a vehicle: it keeps out of the walls. A train has one of its own, along the rails: see track.ts. */

/** What is thinner than this goes by before the lens and moves nothing: posts, wires, young trees. */
const THIN = 0.3

/** What a metre is out here. */
export const M = 0.2

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const a_ = new Vector3()
const b_ = new Vector3()
const c_ = new Vector3()

export class Eye {
  yaw = 0
  pitch = 0.3
  far = 1.95
  /** How far it is just now: something may be in the way. */
  private near = { x: 1.95, v: 0 }
  private readonly spin = { x: 0, v: 0 }
  /** What the hand adds to where a train is seen from. */
  private add = { turn: 0, tip: 0 }
  /** Who is parked or drives around here: x, y, z. */
  others: Array<number> = []
  private readonly at = new Vector3()
  private free = 0
  readonly look = new Vector3()
  fov = 52
  /** Swings behind by itself. */
  lazy = 1.6
  readonly camera: PerspectiveCamera
  readonly solid: Solid
  constructor(camera: PerspectiveCamera, solid: Solid) {
    this.camera = camera
    this.solid = solid
  }
  drag(dx: number, dy: number) {
    this.yaw -= dx * 0.0052
    this.pitch = clamp(this.pitch + dy * 0.004, -0.25, 1.25)
    this.free = 1.6
    this.spin.v = 0
    this.add.turn -= dx * 0.0052
    this.add.tip = clamp(this.add.tip + dy * 0.004, -1, 1)
  }
  zoom(k: number) {
    this.far = clamp(this.far * k, 0.9, 7)
  }
  snap(p: Vector3, h: number) {
    this.yaw = h
    this.look.copy(p)
    this.near = { x: this.far, v: 0 }
    this.spin.v = 0
    this.add = { turn: 0, tip: 0 }
    this.free = 0
    this.at.copy(p)
    this.now = 0
    this.first = true
  }
  /** How far one sees that way, up to `far`. */
  private sight(o: Vector3, to: Vector3, far: number) {
    return this.solid.ray(o, to, far, 0.03)?.d ?? far
  }
  /** Behind `p`, which heads for `h` at `v`. */
  follow(dt: number, p: Vector3, h: number, v: number, lift: number, far = this.far, stiff = 1) {
    this.free -= dt
    if (this.free < 0 && v > 0.1) {
      const back = Math.abs(turn(h - this.yaw)) > 2.5 ? 0.25 : 1
      this.spin.x = this.yaw
      swing(this.spin, h, this.lazy * 1.5 * stiff * back * Math.sqrt(Math.min(1, v)), dt)
      this.yaw = this.spin.x
      this.pitch += (0.27 - this.pitch) * (1 - Math.exp(-dt * 0.5))
    } else {
      this.spin.v = 0
    }
    a_.set(p.x, p.y, p.z + lift)
    // Along a wall it looks over the other shoulder, or the wall is half the picture.
    this.side += (this.room(a_, far) - this.side) * (1 - Math.exp(-dt * 2.2))
    a_.x += Math.sin(this.yaw) * this.side
    a_.y -= Math.cos(this.yaw) * this.side
    // Up and down more softly than along.
    this.look.x += (a_.x - this.look.x) * (1 - Math.exp(-dt * 22))
    this.look.y += (a_.y - this.look.y) * (1 - Math.exp(-dt * 22))
    this.look.z += (a_.z - this.look.z) * (1 - Math.exp(-dt * 9))
    if (this.look.distanceTo(a_) > 2.5) {
      this.look.copy(a_)
    }
    const { camera, solid } = this
    // The clearest of a few heights: over the hedge before into the wall. Looked for a few times a second, and not left again for a trifle.
    if ((this.wait -= dt) < 0) {
      this.wait = 0.12
      let score = 0
      let best = 0
      this.clearLeaves()
      const was = this.now
      // Under a tree it rather goes lower than into the leaves.
      for (const up of [0, -0.17, -0.3, 0.28, 0.6, 0.95]) {
        const q = this.pitch + up
        if (up < 0 && (!this.leafy || q < -0.05)) {
          continue
        }
        const d = this.reach(q, far)
        // To stand in a tree is worth little, however far back.
        const k = (this.buried ? d * 0.4 : d) * (up === was ? 1.2 : 1)
        if (up === 0 || k > score * 1.35 + 0.1) {
          score = k
          best = up
        }
        if (up === was ? k > far * 0.8 : k > far * 0.95) {
          best = up
          break
        }
      }
      this.held = best === was ? 0 : this.held + 1
      if (this.held > 1 || this.first) {
        this.now = best
        this.held = 0
      }
    }
    const pitch = this.pitch + this.now
    if (this.first) {
      this.tilt.x = pitch
      this.tilt.v = 0
    }
    spring(this.tilt, pitch, 7, dt)
    // It draws in before the corner is there: what lies to either side counts too, the less the further round.
    let low = this.reach(this.tilt.x, far)
    const bare = low
    const yaw = this.yaw
    for (const a of [0.16, 0.34]) {
      for (const k of [-1, 1]) {
        this.yaw = yaw + a * k
        low = Math.min(low, this.reach(this.tilt.x, far) * (1 + a * 1.5))
      }
    }
    this.yaw = yaw
    if (this.first) {
      this.near = { x: low, v: 0 }
    }
    spring(this.near, low, low < this.near.x ? 16 : 3.2, dt)
    this.dir(this.tilt.x)
    if (this.near.x > bare) {
      this.near.x = bare
      this.near.v = 0
    }
    this.near.x = Math.max(0.24, this.near.x)
    this.first = false
    camera.position.copy(this.look).addScaledVector(b_, this.near.x)
    solid.push(camera.position, 0.11, 0.12)
    camera.fov += (this.fov - camera.fov) * (1 - Math.exp(-dt * 6))
    camera.up.set(0, 0, 1)
    camera.lookAt(this.look)
    camera.updateProjectionMatrix()
  }
  private side = 0
  private walls = [1, 1]
  private turn = 0
  /** How far to stand to the right (or, below zero, to the left) of whoever is followed. One side is looked at each time. */
  private room(p: Vector3, far: number) {
    if (far > 3) {
      return 0
    }
    const i = (this.turn = 1 - this.turn)
    const k = i !== 0 ? 1 : -1
    c_.set(Math.sin(this.yaw) * k, -Math.cos(this.yaw) * k, 0)
    this.walls[i] = this.sight(p, c_, 0.8)
    return clamp((this.walls[1]! - this.walls[0]!) * 0.45, -0.3, 0.3)
  }
  private readonly tilt = { x: 0.3, v: 0 }
  /** The height chosen, and for how long another one has been better. */
  private now = 0
  private held = 0
  private wait = 0
  private first = true
  private readonly n = new Vector3()
  /** Behind a train, whose front is at `s`. All of it is known beforehand, but for what the hand adds. */
  ride(dt: number, track: Track, s: number, zoom: number, fast: number) {
    const { camera, add, n } = this
    this.free -= dt
    if (this.free < 0) {
      const k = Math.exp(-dt * 1.1 * Math.min(1, fast * 2))
      add.turn = turn(add.turn) * k
      add.tip *= k
    }
    track.pose(s, zoom, camera.position, this.look, add.turn, add.tip)
    // Only by hand can it come to stand behind a wall.
    n.subVectors(camera.position, this.look)
    const far = n.length()
    const own = Math.abs(add.turn) + Math.abs(add.tip) + Math.abs(zoom - 1)
    const low =
      own > 0.03
        ? Math.min(
            1,
            Math.max(
              0.12,
              ((this.solid.ray(this.look, n.divideScalar(far), far + 0.3, 0.5)?.d ?? far + 0.3) - 0.3) / far,
            ),
          )
        : 1
    if (this.first) {
      this.near = { x: 1, v: 0 }
    }
    this.first = false
    spring(this.near, low, low < this.near.x ? 12 : 2.5, dt)
    camera.position.sub(this.look).multiplyScalar(this.near.x).add(this.look)
    camera.fov += (44 + fast * 4 - camera.fov) * (1 - Math.exp(-dt * 1.5))
    camera.up.set(0, 0, 1)
    camera.lookAt(this.look)
    camera.updateProjectionMatrix()
  }
  private leafy = false
  private clearLeaves() {
    this.leafy = false
  }
  /** Leaves right behind whoever is looked at. */
  private buried = false
  private dir(pitch: number) {
    b_.set(-Math.cos(this.yaw) * Math.cos(pitch), -Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch))
  }
  /** How far back there is room, looking down at `pitch`. */
  private reach(pitch: number, far: number) {
    this.dir(pitch)
    let h = this.solid.ray(this.look, b_, far + 0.15, THIN, true)
    this.leafy = h?.what === 'leaves' || this.leafy
    // In the middle of a bush there is nothing to be done.
    this.buried = h?.what === 'leaves' && h.d < 0.75
    if (this.buried) {
      h = this.solid.ray(this.look, b_, far + 0.15, THIN)
    }
    let d = h ? Math.max(0.28, h.d - 0.14) : far
    // Nobody's roof right before the lens.
    const { others: o, look } = this
    for (let i = 0; i < o.length; i += 3) {
      const [x, y, z] = [o[i]! - look.x, o[i + 1]! - look.y, o[i + 2]! + 0.15 - look.z]
      const t = x * b_.x + y * b_.y + z * b_.z
      if (t > far * 0.4 && t < d + 0.5 && x * x + y * y + z * z - t * t < 0.2) {
        d = Math.max(far * 0.4, Math.min(d, t - 0.55))
      }
    }
    return d
  }
  get close() {
    return this.near.x
  }
}
