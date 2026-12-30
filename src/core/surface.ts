// Queries on the part's surface (nearest point, ray hits).
import { must } from './must'
import { DoubleSide, type Intersection, Mesh, type Object3D, Ray, type Vector3 } from 'three'
import type { Part } from './part'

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
