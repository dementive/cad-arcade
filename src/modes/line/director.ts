import { or } from '../../core/must'
import { type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { ease } from './kit'
import type { Route } from './route'
import { vantage } from './view'

/* Moves the camera between the maps of a part. */

const Z = new Vector3(0, 0, 1)
interface Polar {
  a: number
  e: number
  r: number
}
/** How a map lies in the room. */
const tiltOf = (up: Vector3) => new Quaternion().setFromUnitVectors(Z, up)

/** Moves the camera when asked, slowly in and slowly out, and never otherwise. To a map on another side the whole room turns with it. */
export class Director {
  view = 0
  private trip: { t: number; time: number; from: Polar; to: Polar; c0: Vector3; c1: Vector3; q0: Quaternion } | null =
    null
  private readonly tilt: Quaternion
  /** `turn` puts the room round the part another way. */
  readonly route: Route
  readonly room: { tilt: Quaternion; turn: (q: Quaternion) => void }
  constructor(route: Route, room: { tilt: Quaternion; turn: (q: Quaternion) => void }) {
    this.route = route
    this.room = room
    this.tilt = tiltOf(route.up)
  }
  get moving() {
    return !!this.trip
  }
  private get level() {
    return this.room.tilt.angleTo(this.tilt) < 1e-3
  }
  /** Somebody else has the camera; but the room is never left half turned. */
  stop() {
    if (this.level) {
      this.trip = null
    }
  }
  private polar(v: Vector3, q: Quaternion): Polar {
    const w = v.clone().applyQuaternion(q.clone().invert())
    return { a: Math.atan2(w.y, w.x), e: Math.asin(Math.min(1, Math.max(-1, w.z / or(w.length(), 1)))), r: w.length() }
  }
  go(camera: PerspectiveCamera, target: Vector3, eye: Vector3, aim: Vector3, time = 1.1) {
    const q0 = this.room.tilt.clone()
    const from = this.polar(camera.position.clone().sub(target), q0)
    const to = this.polar(eye.clone().sub(aim), this.tilt)
    // The short way round.
    while (to.a - from.a > Math.PI) {
      to.a -= Math.PI * 2
    }
    while (to.a - from.a < -Math.PI) {
      to.a += Math.PI * 2
    }
    this.trip = {
      t: 0,
      time: this.level ? time : Math.max(time, 1.7),
      from,
      to,
      c0: target.clone(),
      c1: aim.clone(),
      q0,
    }
  }
  /** At once. */
  cut(camera: PerspectiveCamera, target: Vector3) {
    const v = vantage(this.route, this.route.views[0].dir, camera.fov, camera.aspect)
    this.room.turn(this.tilt)
    camera.up.copy(this.route.up)
    camera.position.copy(v.eye)
    target.copy(v.target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
  home(camera: PerspectiveCamera, target: Vector3, view = this.view, time = 1.1) {
    this.view = view
    const v = vantage(this.route, this.route.views[view]!.dir, camera.fov, camera.aspect)
    this.go(camera, target, v.eye, v.target, time)
  }
  /** The other side: whichever of the two is further from here. */
  flip(camera: PerspectiveCamera, target: Vector3) {
    const now = camera.position.clone().sub(target).normalize()
    const [a = 0, b = 0] = this.route.views.map((v) => v.dir.dot(now))
    this.home(camera, target, a > b ? 1 : 0)
  }
  /** Close to a place on the road. */
  visit(camera: PerspectiveCamera, target: Vector3, p: Vector3, n: Vector3) {
    const { up } = this.route
    const now = camera.position.clone().sub(target).normalize()
    const dir = n.clone().addScaledVector(now, 0.45).addScaledVector(up, 0.3)
    if (Math.abs(dir.clone().normalize().dot(up)) > 0.96) {
      dir.addScaledVector(now.clone().addScaledVector(up, -now.dot(up)).normalize(), 0.5)
    }
    const whole = vantage(this.route, dir, camera.fov, camera.aspect)
    const r = Math.min(
      whole.eye.distanceTo(whole.target) * 0.62,
      Math.max(this.route.u * 26, whole.eye.distanceTo(whole.target) * 0.4),
    )
    dir.normalize()
    // The cards cover the bottom of the screen, so the place sits a little above the middle.
    const c = up
      .clone()
      .addScaledVector(dir, -dir.dot(up))
      .normalize()
      .multiplyScalar(-0.09 * r)
      .add(p)
    this.go(camera, target, c.clone().addScaledVector(dir, r), c)
  }
  update(dt: number, camera: PerspectiveCamera, target: Vector3) {
    const f = this.trip
    if (!f) {
      return
    }
    f.t = Math.min(1, f.t + dt / f.time)
    const k = ease(f.t)
    const a = f.from.a + (f.to.a - f.from.a) * k
    const e = f.from.e + (f.to.e - f.from.e) * k
    // A little further off on the way, so nothing rushes past.
    const r =
      (f.from.r + (f.to.r - f.from.r) * k) *
      (1 + 0.1 * Math.sin(k * Math.PI) * Math.min(1, Math.abs(f.to.a - f.from.a)))
    if (!this.level || f.t >= 1) {
      this.room.turn(f.t >= 1 ? this.tilt : f.q0.clone().slerp(this.tilt, k))
      camera.up.copy(Z).applyQuaternion(this.room.tilt)
    }
    target.lerpVectors(f.c0, f.c1, k)
    camera.position
      .set(Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e))
      .applyQuaternion(this.room.tilt)
      .multiplyScalar(r)
      .add(target)
    if (f.t >= 1) {
      this.trip = null
    }
  }
}
