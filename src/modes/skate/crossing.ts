// Packs a built park into plain data that can cross to and from the worker threads, and unpacks it again.

import { Matrix4, type Vector3 } from 'three'
import { type PackedGeometry, buffersOf, packGeometry, revive, transferable, unpackGeometry } from '../../core/parcel'
import type { Part } from '../../core/part'
import type { Drawn } from './drawn'
import { Field } from './field'
import { floorFinder, type Park, realSize } from './park'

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
