// Queries on the part's surface (nearest point, ray hits).
import { must } from './must'
import { Mesh, type Object3D, Ray, type Vector3 } from 'three'
import type { Part } from './part'
import { type Hit, firstHit } from './rays'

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

/** First hit of a ray, or null. `normal` faces out of the solid. */
export const raycast = (part: Pick<Part, 'bvh'>, origin: Vector3, direction: Vector3, far = Infinity): Hit | null =>
  firstHit(part.bvh, new Ray(origin, direction), 0, far)
