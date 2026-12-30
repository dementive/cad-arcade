// Packs a part and other shapes into plain data that can cross to and from a worker, and unpacks them again:
// whatever a message cannot carry is taken off and put on again.
import { isRecord, must } from './must'
import { BufferAttribute, BufferGeometry, Quaternion, Sphere, Vector3 } from 'three'
import { MeshBVH, type SerializedBVH } from 'three-mesh-bvh'
import type { Part } from './part'

type Typed = BufferAttribute['array']
export interface PackedGeometry {
  attributes: Array<[name: string, array: Typed, size: number]>
  index: Typed | null
  sphere: [number, number, number, number]
}
export const packGeometry = (g: BufferGeometry): PackedGeometry => {
  if (!g.boundingSphere) {
    g.computeBoundingSphere()
  }
  const { center, radius } = must(g.boundingSphere, 'boundingSphere')
  return {
    attributes: Object.entries(g.attributes).map(([name, a]) => [name, a.array, a.itemSize]),
    index: g.index ? g.index.array : null,
    sphere: [center.x, center.y, center.z, radius],
  }
}
/** The buffers a message can move (a shared one is not moved but shared). */
export const transferable = (buffers: Iterable<ArrayBufferLike>): Array<ArrayBuffer> =>
  Array.from(buffers).filter((b): b is ArrayBuffer => b instanceof ArrayBuffer)
export const buffersOf = ({ attributes, index }: PackedGeometry) =>
  transferable([...attributes.map(([, array]) => array.buffer), ...(index ? [index.buffer] : [])])
export const unpackGeometry = ({ attributes, index, sphere: [x, y, z, r] }: PackedGeometry) => {
  const g = new BufferGeometry()
  for (const [name, array, size] of attributes) {
    g.setAttribute(name, new BufferAttribute(array, size))
  }
  if (index) {
    g.setIndex(new BufferAttribute(index, 1))
  }
  g.boundingSphere = new Sphere(new Vector3(x, y, z), r)
  return g
}

const number = (x: unknown) => (typeof x === 'number' ? x : 0)

/** A message forgets what things were: points and turns come out as plain numbers. What was one thing stays one thing. */
export const revive = <T>(value: T): T => {
  const seen = new Map<object, object>()
  const walk = (x: unknown): unknown => {
    if (typeof x !== 'object' || x === null || ArrayBuffer.isView(x) || x instanceof ArrayBuffer) {
      return x
    }
    const known = seen.get(x)
    if (known) {
      return known
    }
    if (Array.isArray(x)) {
      seen.set(x, x)
      if (typeof x[0] !== 'number') {
        for (let i = 0; i < x.length; i++) {
          x[i] = walk(x[i])
        }
      }
      return x
    }
    if (!isRecord(x)) {
      return x
    }
    const o = x
    let made: object = x
    if (typeof o.x === 'number' && typeof o.y === 'number' && typeof o.z === 'number') {
      made = new Vector3(o.x, o.y, o.z)
    } else if (typeof o._w === 'number') {
      made = new Quaternion(number(o._x), number(o._y), number(o._z), o._w)
    }
    seen.set(x, made)
    if (made === x) {
      for (const key in o) {
        o[key] = walk(o[key])
      }
    }
    return made
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the classes were lost, the shape is the same
  return walk(value) as T
}

export interface PackedPart {
  is: Omit<Part, 'geometry' | 'bvh' | 'model'>
  regions: Part['model']['regions']
  geometry: PackedGeometry
  bvh: SerializedBVH
}
/** Copied, never moved: the part stays in use elsewhere in the app. */
export const packPart = ({ geometry, bvh, model, ...is }: Part): PackedPart => ({
  is,
  regions: model.regions,
  geometry: packGeometry(geometry),
  bvh: MeshBVH.serialize(bvh, { cloneBuffers: false }),
})
export const unpackPart = ({ is, regions, geometry: packed, bvh }: PackedPart): Part => {
  const geometry = unpackGeometry(packed)
  return {
    ...revive(is),
    geometry,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the worker reads only the regions of a model
    model: { regions } as Part['model'],
    bvh: MeshBVH.deserialize(bvh, geometry, { setIndex: false }),
  }
}
