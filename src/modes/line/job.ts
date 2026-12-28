import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import type { Body } from './base'

/** A part on its way to a worker, and back into a part there. */
export interface Job {
  name: string
  position: Float32Array
  tree: ReturnType<typeof MeshBVH.serialize>
  min: Array<number>
  max: Array<number>
}
export const jobOf = (part: Body): Job => ({
  name: part.name,
  position: part.geometry.getAttribute('position').array as Float32Array,
  tree: MeshBVH.serialize(part.bvh, { cloneBuffers: false }),
  min: part.min.toArray(),
  max: part.max.toArray(),
})
export const bodyOf = (job: Job): Body => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(job.position, 3))
  const [min, max] = [new Vector3(...job.min), new Vector3(...job.max)]
  return {
    name: job.name,
    geometry,
    bvh: MeshBVH.deserialize(job.tree, geometry, { setIndex: false }),
    min,
    max,
    center: min.clone().add(max).multiplyScalar(0.5),
    size: max.clone().sub(min),
  }
}
