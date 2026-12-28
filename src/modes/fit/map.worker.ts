// Cuts a part into cells in a worker, so the page stays awake.
import { BufferAttribute, BufferGeometry } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { makeMap, type Plain, type Shape } from './map'

export interface Order {
  position: Float32Array
  normal: Float32Array
  regions: Shape['model']['regions']
  scale: number
}
export type Answer = { step: string; done: number } | { map: Plain } | { error: string }
const say = (a: Answer, over: Array<Transferable> = []) => (self as unknown as Worker).postMessage(a, over)

self.onmessage = ({ data }: MessageEvent<Order>) => {
  try {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(data.position, 3))
    geometry.setAttribute('normal', new BufferAttribute(data.normal, 3))
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox!
    const shape: Shape = {
      geometry,
      bvh: new MeshBVH(geometry, { indirect: true } as object),
      min,
      max,
      center: min.clone().add(max).multiplyScalar(0.5),
      size: max.clone().sub(min),
      scale: data.scale,
      model: { regions: data.regions },
    }
    const map = makeMap(shape, (step, done) => say({ step, done }))
    const cut = new BufferGeometry()
    cut.setAttribute('position', new BufferAttribute(map.position, 3))
    const tree = MeshBVH.serialize(new MeshBVH(cut, { indirect: true, maxLeafTris: 12 } as object), {
      cloneBuffers: false,
    })
    say(
      { map: { ...map, tree } },
      [map.position, map.normal, map.near, map.side, map.shade, map.owner, map.creases].map(
        (a) => a.buffer as ArrayBuffer,
      ),
    )
  } catch (e) {
    say({ error: String(e instanceof Error ? e.message : e) })
  }
}
