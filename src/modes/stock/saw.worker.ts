// Cuts the part and fills the bar, away from the page.
import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { MeshBVH, type MeshBVHOptions } from 'three-mesh-bvh'
import type { Part } from '../../core/part'
import type { ShopFeature } from '../../core/shop'
import { cutsOf } from './slice'
import type { SawFeature } from './saw'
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
    const key = `${Math.round(position[i * 3]! * 1e4)},${Math.round(position[i * 3 + 1]! * 1e4)},${Math.round(position[i * 3 + 2]! * 1e4)}`
    corner[i] = ids.get(key) ?? ids.size
    if (corner[i] === ids.size) {
      ids.set(key, corner[i]!)
    }
  }
  const sides = new Map<number, number>()
  const out: Array<number> = []
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      const [i, j] = [t * 3 + k, t * 3 + ((k + 1) % 3)]
      const [a, b] = [Math.min(corner[i]!, corner[j]!), Math.max(corner[i]!, corner[j]!)]
      if (a === b) {
        continue
      }
      const key = a * ids.size + b
      const other = sides.get(key)
      if (other === undefined) {
        sides.set(key, face[t]!)
      } else if (other !== face[t]) {
        out.push(
          position[i * 3]!,
          position[i * 3 + 1]!,
          position[i * 3 + 2]!,
          position[j * 3]!,
          position[j * 3 + 1]!,
          position[j * 3 + 2]!,
        )
      }
    }
  }
  return Float32Array.from(out)
}

/** The saw sent only what it needs of a feature; the rest is never read. */
const featureOf = (f: SawFeature): ShopFeature => ({
  ...f,
  id: '',
  tag: '',
  dir: new Vector3(),
  axis: null,
  reach: 0,
  pinches: [],
  threaded: false,
  sharp: false,
  ballOnly: false,
  edgeBreak: false,
  ops: [],
})

/** The BVH must not reorder triangles, or region ranges stop matching. */
const options: MeshBVHOptions & { indirect: boolean } = { indirect: true }

/** Cuts the part, lays it in the bar and fills the bar, away from the page, which stays quick meanwhile. */
self.onmessage = ({
  data,
}: MessageEvent<{
  part: Pick<Part, 'id' | 'name' | 'scale' | 'model'> & { shop?: { main: Array<SawFeature> } | undefined }
  position: Float32Array
  saved: Saved | null
}>) => {
  try {
    const position = new BufferAttribute(data.position, 3)
    const geometry = new BufferGeometry().setAttribute('position', position)
    const bvh = new MeshBVH(geometry, options)
    const box = new Box3().setFromBufferAttribute(position)
    const { shop, ...rest } = data.part
    const part: Part = {
      ...rest,
      ...(shop && { shop: { features: [], of: [], main: shop.main.map(featureOf), setups: [], ops: [], tools: [] } }),
      geometry,
      bvh,
      min: box.min,
      max: box.max,
      center: box.getCenter(new Vector3()),
      size: box.getSize(new Vector3()),
    }
    const cuts = cutsOf(part)
    self.postMessage({ cut: cuts.length })
    self.postMessage({
      // Plain data, as a message carries it; the page puts the prototype back.
      world: Object.assign({}, new World(cuts, data.saved)),
      lines: linesOf(data.position, data.part.model.regions),
    })
  } catch (cause) {
    self.postMessage({ error: cause instanceof Error ? cause.message : String(cause) })
  }
}
