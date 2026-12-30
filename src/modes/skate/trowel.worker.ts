// Worker that turns the poured field into concrete geometry and a texture, so the park build does not wait for it.

import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buffersOf, packGeometry, type PackedGeometry, transferable, unpackGeometry } from '../../core/parcel'
import { concreteGeometry, fieldTexture } from './concrete'
import { Field } from './field'
import { bakeNoise } from './noise'

export type Rough = Pick<Field, 'nx' | 'ny' | 'nz' | 'cell' | 'origin' | 'data' | 'bare' | 'open' | 'radius'>
/** First the part, then the pour. */
export type Job = { part: PackedGeometry } | { rough: Rough }
export type Smooth =
  | { is: 'body'; body: PackedGeometry }
  | { is: 'noise'; noise: Uint8Array }
  | { is: 'concrete'; concrete: PackedGeometry }
  | { is: 'field'; bytes: Uint8Array; matrix: Array<number> }

/** A second pair of hands: makes things to look at while the other worker measures, pours and finds the rails. */
self.onmessage = ({ data }: MessageEvent<Job>) => {
  const say = (message: Smooth, move: Array<ArrayBufferLike>) =>
    self.postMessage(message, { transfer: transferable(move) })
  if ('part' in data) {
    const noise = bakeNoise()
    say({ is: 'noise', noise }, [noise.buffer])
    const body = packGeometry(toCreasedNormals(unpackGeometry(data.part), 0.55))
    say({ is: 'body', body }, buffersOf(body))
    return
  }
  const { nx, ny, nz, cell, origin, ...grids } = data.rough
  const field = Object.assign(new Field(nx, ny, nz, cell, origin), grids)
  const concrete = packGeometry(concreteGeometry(field))
  say({ is: 'concrete', concrete }, buffersOf(concrete))
  const { bytes, matrix } = fieldTexture(field)
  say({ is: 'field', bytes, matrix: matrix.elements }, [bytes.buffer])
}
