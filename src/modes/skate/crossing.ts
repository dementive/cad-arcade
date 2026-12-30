// Packs a part and a built park into plain data that can cross to and from the worker threads, and unpacks them again.

import { isRecord, must } from '../../core/must'
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Sphere, Vector3 } from 'three'
import { MeshBVH, type SerializedBVH } from 'three-mesh-bvh'
import type { Part } from '../../core/part'
import type { Drawn } from './drawn'
import { Field } from './field'
import { floorFinder, type Park, realSize } from './park'

/** Getting a part into a worker and a park back out: whatever a message cannot carry is taken off and put on again. */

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
const revive = <T>(value: T): T => {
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

/** What the page needs of a park. The rest was for building it. */
export type Ready = Park & { drawn: Drawn }

export interface PackedPark {
  is: Omit<Park, 'part' | 'field' | 'concrete' | 'mm' | 'floorAt' | 'pieces' | 'floors'>
  floors: Array<Omit<Park['floors'][number], 'cells'> & { cells: Int32Array }>
  field: { nx: number; ny: number; nz: number; cell: number; origin: Vector3; data: Float32Array }
  concrete: PackedGeometry
  looks: Array<{ name: string; look: Park['pieces'][number]['look'] }>
  drawn: {
    field: { bytes: Uint8Array; matrix: Array<number> }
    body: PackedGeometry
    coping: PackedGeometry | null
    pieces: Array<PackedGeometry>
    edges: Float32Array
    noise: Uint8Array
  }
}
export const packPark = (
  { part: _, field, concrete, mm: _mm, floorAt: _at, pieces, floors, ...is }: Park,
  drawn: Drawn,
) => {
  const { nx, ny, nz, cell, origin, data } = field
  const park: PackedPark = {
    is,
    floors: floors.map(({ name, z, enclosure, cells }) => ({ name, z, enclosure, cells: Int32Array.from(cells) })),
    field: { nx, ny, nz, cell, origin, data },
    concrete: packGeometry(concrete),
    looks: pieces.map(({ name, look }) => ({ name, look })),
    drawn: {
      field: { bytes: drawn.field.bytes, matrix: drawn.field.matrix.elements },
      body: packGeometry(drawn.body),
      coping: drawn.coping && packGeometry(drawn.coping),
      pieces: drawn.pieces.map(packGeometry),
      edges: drawn.edges,
      noise: drawn.noise,
    },
  }
  // Moved rather than copied.
  const move = new Set<ArrayBufferLike>(
    [park.concrete, park.drawn.body, park.drawn.coping, ...park.drawn.pieces].flatMap((g) => (g ? buffersOf(g) : [])),
  )
  for (const a of [data, is.floorOf, drawn.field.bytes, drawn.edges, drawn.noise, ...park.floors.map((f) => f.cells)]) {
    move.add(a.buffer)
  }
  return { park, move: transferable(move) }
}
export const unpackPark = ({ is, floors, field: f, concrete, looks, drawn }: PackedPark, part: Part): Ready => {
  const rest = revive(is)
  const field = new Field(f.nx, f.ny, f.nz, f.cell, revive(f.origin))
  field.data = f.data
  return {
    ...rest,
    part,
    field,
    floors,
    concrete: unpackGeometry(concrete),
    pieces: looks,
    floorAt: floorFinder(field, rest.floorOf, floors),
    mm: realSize(rest.k, part.scale),
    drawn: {
      field: { bytes: drawn.field.bytes, matrix: new Matrix4().fromArray(drawn.field.matrix) },
      body: unpackGeometry(drawn.body),
      coping: drawn.coping && unpackGeometry(drawn.coping),
      pieces: drawn.pieces.map(unpackGeometry),
      edges: drawn.edges,
      noise: drawn.noise,
    },
  }
}
