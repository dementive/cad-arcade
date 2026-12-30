import type { Ray, Vector3 } from 'three'
import type { Picked } from '../world/world'

/** For `pick`: is this what was clicked? `size` is how far round `at` still counts. */
export const near = (
  ray: Ray,
  wall: number,
  at: Vector3,
  size: number,
  card: Picked['card'],
  more: Partial<Picked> = {},
): Picked | null => {
  const t =
    (at.x - ray.origin.x) * ray.direction.x +
    (at.y - ray.origin.y) * ray.direction.y +
    (at.z - ray.origin.z) * ray.direction.z
  if (t < 0 || t > wall + size * 2) {
    return null
  }
  return Math.sqrt(ray.distanceSqToPoint(at)) < size + t * 0.004 ? { card, at: at.clone(), ...more } : null
}
