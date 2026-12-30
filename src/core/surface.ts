// Queries on the part's surface (nearest point, ray hits) and a walker that rolls along it.
import { must } from './must'
import { DoubleSide, type Intersection, Mesh, type Object3D, Quaternion, Ray, Vector3 } from 'three'
import type { Part } from './part'

const q_ = new Quaternion()
const v_ = new Vector3()
const prev_ = new Vector3()

/** A mesh, typed with the geometry any mesh has: `instanceof Mesh` alone leaves the geometry `any`. */
export const isMesh = (o: Object3D): o is Mesh => o instanceof Mesh

export interface SurfacePoint {
  point: Vector3
  distance: number
  triangle: number
}

/** The nearest point of the part to `p`, from either side. */
export const closest = (part: Part, p: Vector3): SurfacePoint => {
  const hit = must(part.bvh.closestPointToPoint(p))
  return { point: hit.point.clone(), distance: hit.distance, triangle: hit.faceIndex }
}

/** The library's types leave out that nothing may be hit. */
const first = (part: Pick<Part, 'bvh'>, ray: Ray, far: number): Intersection | null =>
  part.bvh.raycastFirst(ray, DoubleSide, 0, far)

/** First hit of a ray, or null. `normal` faces out of the solid. */
export const raycast = (part: Pick<Part, 'bvh'>, origin: Vector3, direction: Vector3, far = Infinity) => {
  const hit = first(part, new Ray(origin, direction), far)
  return hit
    ? {
        point: hit.point,
        distance: hit.distance,
        triangle: must(hit.faceIndex, 'faceIndex'),
        normal: must(hit.face, 'face').normal,
      }
    : null
}

/**
 * Something that sticks to the part and can go anywhere on it.
 *
 * It is a ball of radius `radius` whose centre rides the part's offset surface: move the centre,
 * find the nearest surface point, push the centre back out to `radius`. That one rule rolls it
 * around convex edges, up walls at concave corners, and over any hole narrower than the ball.
 * `alt` lifts it off for jumps; gravity always pulls toward the nearest surface.
 */
export class SurfaceWalker {
  readonly center = new Vector3()
  /** Where it touches the part (or what is under it while in the air). */
  readonly contact = new Vector3()
  /** The exact up, which snaps at edges. Steer and move with this. */
  readonly normal = new Vector3(0, 0, 1)
  /** `normal` eased over time. Draw and aim cameras with this. */
  readonly up = new Vector3(0, 0, 1)
  /** Unit heading, always tangent to `normal`. */
  readonly forward = new Vector3(1, 0, 0)
  alt = 0
  altVelocity = 0
  triangle = 0

  readonly part: Part
  readonly radius: number
  readonly gravity: number
  readonly smoothing: number
  constructor(
    part: Part,
    radius: number,
    gravity = 120,
    /** How fast `up` catches `normal`, per second. */
    smoothing = 10,
  ) {
    this.part = part
    this.radius = radius
    this.gravity = gravity
    this.smoothing = smoothing
  }

  get grounded() {
    return this.alt <= 0
  }

  /** Drop it on the surface nearest to `from`, which must be outside the part. */
  place(from: Vector3, forward: Vector3) {
    this.center.copy(from)
    this.alt = 0
    this.altVelocity = 0
    this.settle()
    this.up.copy(this.normal)
    this.forward.copy(forward)
    this.straighten()
    return this
  }

  turn(radians: number) {
    this.forward.applyQuaternion(q_.setFromAxisAngle(this.normal, radians))
  }

  jump(speed: number) {
    if (this.grounded) {
      this.altVelocity = speed
      this.alt = 1e-3
    }
  }

  /** Unit vector to the walker's right. */
  right(target = new Vector3()) {
    return target.crossVectors(this.forward, this.normal).normalize()
  }

  /** Move `speed` mm/s along `forward` and `side` mm/s to the right. */
  step(dt: number, speed: number, side = 0) {
    if (this.alt > 0 || this.altVelocity > 0) {
      this.altVelocity -= this.gravity * dt
      this.alt = Math.max(0, this.alt + this.altVelocity * dt)
      if (this.alt === 0) {
        this.altVelocity = 0
      }
    }
    const distance = Math.hypot(speed, side) * dt
    // Small enough steps that the centre can never cross a surface.
    const steps = Math.max(1, Math.ceil(distance / (this.radius * 0.3)))
    for (let i = 0; i < steps; i++) {
      const ds = dt / steps
      const right = this.right(v_)
      this.center.addScaledVector(right, side * ds).addScaledVector(this.forward, speed * ds)
      prev_.copy(this.normal)
      this.settle()
      this.forward.applyQuaternion(q_.setFromUnitVectors(prev_, this.normal))
      this.straighten()
    }
    this.up.lerp(this.normal, 1 - Math.exp(-this.smoothing * dt))
    if (this.up.lengthSq() < 1e-4) {
      this.up.copy(this.normal)
    }
    this.up.normalize()
  }

  private settle() {
    const hit = must(this.part.bvh.closestPointToPoint(this.center))
    this.contact.copy(hit.point)
    this.triangle = hit.faceIndex
    v_.subVectors(this.center, hit.point)
    if (v_.lengthSq() > 1e-10) {
      this.normal.copy(v_).normalize()
    }
    this.center.copy(this.contact).addScaledVector(this.normal, this.radius + this.alt)
  }

  private straighten() {
    this.forward.addScaledVector(this.normal, -this.forward.dot(this.normal))
    if (this.forward.lengthSq() < 1e-8) {
      this.forward.set(1, 0, 0).cross(this.normal)
      if (this.forward.lengthSq() < 1e-4) {
        this.forward.set(0, 1, 0).cross(this.normal)
      }
    }
    this.forward.normalize()
  }
}
