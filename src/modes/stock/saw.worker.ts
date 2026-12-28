// Cuts the part and fills the bar, away from the page.
import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import type { Part } from '../../core/part'
import { cutsOf } from './slice'
import { type Saved, World } from './world'

/** The lines of the part, as on a drawing: where one face meets another. */
const linesOf = (position: Float32Array, regions: Part['model']['regions']) => {
  const n = position.length / 9
  const face = new Int32Array(n).fill(-1)
  regions.forEach((r, i) => {
    face.fill(i, r.triangles.start, r.triangles.end)
  })
  // Corners by where they are, so that triangles that share an edge know it.
  const ids = new Map<string, number>()
  const corner = new Int32Array(n * 3)
  for (let i = 0; i < n * 3; i++) {
    const key = `${Math.round(position[i * 3] * 1e4)},${Math.round(position[i * 3 + 1] * 1e4)},${Math.round(position[i * 3 + 2] * 1e4)}`
    corner[i] = ids.get(key) ?? ids.size
    if (corner[i] === ids.size) ids.set(key, corner[i])
  }
  const sides = new Map<number, number>()
  const out: Array<number> = []
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      const [i, j] = [t * 3 + k, t * 3 + ((k + 1) % 3)]
      const [a, b] = [Math.min(corner[i], corner[j]), Math.max(corner[i], corner[j])]
      if (a === b) continue
      const key = a * ids.size + b
      const other = sides.get(key)
      if (other === undefined) sides.set(key, face[t])
      else if (other !== face[t])
        out.push(
          position[i * 3],
          position[i * 3 + 1],
          position[i * 3 + 2],
          position[j * 3],
          position[j * 3 + 1],
          position[j * 3 + 2],
        )
    }
  return Float32Array.from(out)
}

/** Cuts the part, lays it in the bar and fills the bar, away from the page, which stays quick meanwhile. */
self.onmessage = ({
  data,
}: MessageEvent<{
  part: Pick<Part, 'id' | 'name' | 'scale' | 'model' | 'shop'>
  position: Float32Array
  saved: Saved | null
}>) => {
  try {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(data.position, 3))
    const bvh = new MeshBVH(geometry, { indirect: true } as object)
    const box = new Box3().setFromBufferAttribute(geometry.getAttribute('position') as BufferAttribute)
    const part = {
      ...data.part,
      geometry,
      bvh,
      min: box.min,
      max: box.max,
      center: box.getCenter(new Vector3()),
      size: box.getSize(new Vector3()),
    } as Part
    const cuts = cutsOf(part)
    self.postMessage({ cut: cuts.length })
    self.postMessage({
      world: { ...new World(cuts, data.saved) },
      lines: linesOf(data.position, data.part.model.regions),
    })
  } catch (cause) {
    self.postMessage({ error: cause instanceof Error ? cause.message : String(cause) })
  }
}
