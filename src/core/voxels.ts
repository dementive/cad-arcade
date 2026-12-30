// Fills the part into a grid of cubes.
import { must } from './must'
import { DoubleSide, Ray, Vector3 } from 'three'
import type { Part } from './part'

/** The part as a grid of cubes. `solid[x + nx * (y + ny * z)]` is 1 inside the part. */
export interface Voxels {
  nx: number
  ny: number
  nz: number
  cell: number
  /** The corner of cell (0, 0, 0); a cell's centre is `origin + (i + 0.5) * cell`. */
  origin: Vector3
  solid: Uint8Array
}

/** Cuts the part into cubes of `cell` mm, with `pad` empty cells around it on every side. */
export const voxelize = (part: Part, cell: number, pad = 2): Voxels => {
  const nx = Math.ceil(part.size.x / cell) + pad * 2
  const ny = Math.ceil(part.size.y / cell) + pad * 2
  const nz = Math.ceil(part.size.z / cell) + pad * 2
  const origin = part.min.clone().subScalar(pad * cell)
  const solid = new Uint8Array(nx * ny * nz)
  const ray = new Ray(new Vector3(), new Vector3(0, 0, 1))
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      // Off the exact centre, so a column never runs along a mesh edge.
      ray.origin.set(origin.x + (x + 0.5013) * cell, origin.y + (y + 0.4987) * cell, origin.z - 1)
      const hits = part.bvh.raycast(ray, DoubleSide).sort((a, b) => a.distance - b.distance)
      let depth = 0
      let from = 0
      for (const hit of hits) {
        const entering = must(hit.face, 'face').normal.z < 0
        if (entering) {
          if (depth === 0) {
            from = hit.distance - 1
          }
          depth++
        } else if (depth > 0) {
          depth--
          if (depth === 0) {
            const a = Math.max(0, Math.ceil(from / cell - 0.5))
            const b = Math.min(nz - 1, Math.floor((hit.distance - 1) / cell - 0.5))
            for (let z = a; z <= b; z++) {
              solid[x + nx * (y + ny * z)] = 1
            }
          }
        }
      }
    }
  }
  return { nx, ny, nz, cell, origin, solid }
}
