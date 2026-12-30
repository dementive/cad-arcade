import { type PerspectiveCamera, Vector3 } from 'three'
import type { Solid } from '../solid'
import type { Body } from './wings'
import { clamp, ease, mix } from './wings'

/*
 * The camera behind a plane. It would like to be straight behind and a little above. Where that is inside a wall it falls back on the way the plane has just come:
 * there was room for a plane, so there is room to look from. It leans a little with the turn, opens up with speed, and looks where the nose is going.
 */
const a_ = new Vector3()
const b_ = new Vector3()
const d_ = new Vector3()
const u_ = new Vector3()
const look_ = new Vector3()
const TRAIL = 90

export interface Lens {
  back: number
  high: number
  ahead: number
  fov: number
  /** How much wider at full speed. */ rush: number
  lean: number
  /** How tightly it follows. */ tight: number
}

export class Chase {
  readonly eye = new Vector3()
  readonly look = new Vector3()
  private fov = 60
  private readonly way = new Float32Array(TRAIL * 3)
  private n = 0
  private i = 0
  private back = 1
  private bank = 0
  private readonly dir = new Vector3(1, 0, 0)
  /** Shaking, 0 to 1; it dies away. */
  shake = 0
  private time = 0
  /** Turned round by hand or for a look at something. */
  swing = 0
  private hidden = 0
  /** Something it glances at while it follows: whoever is being chased is in the picture sooner. */
  glance: Vector3 | null = null
  private readonly side = new Vector3()
  private much = 0
  /** Over the top the camera keeps looking this way. */
  hold: Vector3 | null = null
  get heading() {
    return this.dir
  }
  readonly camera: PerspectiveCamera
  readonly solid: Solid
  constructor(camera: PerspectiveCamera, solid: Solid) {
    this.camera = camera
    this.solid = solid
  }
  /** Straight there, without a flight across the city. */
  cut(b: Body, lens: Lens) {
    this.n = this.i = 0
    this.dir.copy(b.fwd)
    this.eye.copy(b.p).addScaledVector(b.fwd, -lens.back)
    this.eye.z += lens.high
    this.solid.push(this.eye, 0.25, 0.1)
    this.look.copy(b.p).addScaledVector(b.fwd, lens.ahead)
    this.fov = lens.fov
    this.back = 1
    this.bank = this.shake = this.much = 0
    this.show(0)
  }
  private spot(k: number, out: Vector3) {
    const j = (((this.i - k) % TRAIL) + TRAIL) % TRAIL
    return out.fromArray(this.way, j * 3)
  }
  /** `speed`: 0 at its slowest, 1 flat out. */
  update(dt: number, b: Body, lens: Lens, speed: number) {
    this.time += dt
    // Where it has been, every fifth of a unit.
    if (this.n === 0 || this.spot(1, a_).distanceTo(b.p) > lens.back / 24) {
      b.p.toArray(this.way, this.i * 3)
      this.i = (this.i + 1) % TRAIL
      this.n = Math.min(TRAIL, this.n + 1)
    }
    // The way it looks lags a little: you see the plane turn before the world does.
    let to = this.hold ?? b.fwd
    if (this.glance && !this.hold) {
      this.side.subVectors(this.glance, b.p).normalize()
    }
    const c = this.side.dot(b.fwd)
    this.much +=
      ((this.glance && !this.hold && c > -0.55 ? clamp((c + 0.55) * 2) * 0.24 : 0) - this.much) * ease(2.6, dt)
    if (this.much > 0.002) {
      to = look_.copy(to).lerp(this.side, this.much).normalize()
    }
    this.dir.lerp(to, ease(lens.tight, dt)).normalize()
    d_.copy(this.dir)
    if (this.swing !== 0) {
      d_.applyAxisAngle(u_.set(0, 0, 1), this.swing)
    }
    const long = lens.back * (1 + 0.16 * speed)
    const want = a_.copy(b.p).addScaledVector(d_, -long)
    want.z += lens.high
    // Is that a place to look from?
    b_.subVectors(want, b.p)
    const far = b_.length()
    b_.divideScalar(far)
    const h = this.solid.ray(b.p, b_, far + 0.35, 0.12)
    const room = h ? clamp((h.d - 0.35) / far, 0.12, 1) : 1
    this.back += (room - this.back) * ease(room < this.back ? 18 : 2.2, dt)
    want.copy(b.p).addScaledVector(b_, far * this.back)
    if (this.back < 0.75 && this.n > 12) {
      // The way it came, as far back as is wanted, if one can see the plane from there.
      let [k, d] = [1, 0]
      const last = u_.copy(b.p)
      for (; k < this.n - 1 && d < long * 0.9; k++) {
        const q = this.spot(k, b_)
        d += q.distanceTo(last)
        last.copy(q)
      }
      last.z += Math.min(0.35, lens.high * 0.4)
      if (this.solid.sees(b.p, last, 0.12)) {
        want.lerp(last, clamp((0.75 - this.back) * 2.5))
      }
    }
    this.eye.lerp(want, ease(room < 0.9 ? 16 : 11, dt))
    // Never in anything, whatever happened above.
    this.solid.push(this.eye, 0.2, 0.12)
    const s = this.solid.sees(b.p, this.eye, 0.12)
    this.hidden = s ? 0 : this.hidden + dt
    if (this.hidden > 0.12) {
      this.eye.lerp(want, 0.6)
    }
    this.look.copy(b.p).addScaledVector(to, lens.ahead)
    this.look.z += lens.high * 0.45
    // However it turns and tumbles: the plane stays in the picture.
    a_.subVectors(b.p, this.eye)
    d_.subVectors(this.look, this.eye)
    const [near, off] = [a_.length(), d_.length()]
    const angle = a_.angleTo(d_)
    const most = ((this.camera.fov * Math.PI) / 360) * 0.68
    if (angle > most && near > 0.01) {
      d_.divideScalar(off)
        .lerp(a_.divideScalar(near), clamp((angle - most) / angle))
        .normalize()
      this.look.copy(this.eye).addScaledVector(d_, off)
    }
    this.bank += ((this.hold ? 0 : clamp(b.bank, -1.3, 1.3)) * lens.lean - this.bank) * ease(5, dt)
    this.fov += (lens.fov + lens.rush * speed - this.fov) * ease(3.2, dt)
    this.shake = Math.max(0, this.shake - dt * 1.9)
    this.show(dt)
  }
  /** Puts the camera there. */
  show(_dt: number) {
    const c = this.camera
    c.position.copy(this.eye)
    const k = this.shake ** 2
    if (k > 0.0005) {
      const t = this.time
      c.position.x += Math.sin(t * 61) * k * 0.16
      c.position.y += Math.sin(t * 53 + 1) * k * 0.16
      c.position.z += Math.sin(t * 71 + 2) * k * 0.16
    }
    // Leaning: up is not quite up.
    d_.subVectors(this.look, this.eye).normalize()
    b_.crossVectors(d_, u_.set(0, 0, 1)).normalize()
    c.up
      .set(0, 0, 1)
      .addScaledVector(b_, Math.tan(clamp(-this.bank, -0.6, 0.6)) * -1)
      .normalize()
    c.lookAt(this.look)
    const fov = this.fov + mix(0, 2, k)
    if (Math.abs(c.fov - fov) > 0.02) {
      c.fov = fov
      c.updateProjectionMatrix()
    }
    c.updateMatrixWorld()
  }
}
