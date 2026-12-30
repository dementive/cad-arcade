// The `Part` every game plays on: its mesh, faces, size and what the Toolpath API said about it.
import { must } from './must'
import type { PartModel } from '@toolpath/viewer'
import type { BufferGeometry, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import type { Shop } from './shop'

/** Everything a mode gets about the part. Z up. Any part can turn up here, and not every one has a Toolpath API result. */
export interface Part {
  /** Unique per part and orientation. */
  id: string
  name: string
  /** A part without a Toolpath API result has regions (`shapeKind` 'Plane' or 'Curved') but no `features`. */
  model: PartModel
  /** Non-indexed, with normals. Shared by every mode: never mutate or dispose it. */
  geometry: BufferGeometry
  bvh: MeshBVH
  min: Vector3
  max: Vector3
  center: Vector3
  size: Vector3
  /** Play units per real millimetre. Every part is resized to the same bounding-box diagonal, about 257. */
  scale: number
  /** What the Toolpath API said about it, where there is a saved result: the built-in parts and any analyzed with a key. */
  shop?: Shop | undefined
}

export const finishPart = (base: Pick<Part, 'id' | 'name' | 'model' | 'geometry' | 'scale' | 'shop'>): Part => {
  const { geometry } = base
  // indirect: the BVH must not reorder triangles, or region ranges stop matching.
  const bvh = new MeshBVH(geometry, { indirect: true })
  geometry.computeBoundingBox()
  const { min, max } = must(geometry.boundingBox, 'boundingBox')
  return {
    ...base,
    bvh,
    min: min.clone(),
    max: max.clone(),
    center: min.clone().add(max).multiplyScalar(0.5),
    size: max.clone().sub(min),
  }
}
