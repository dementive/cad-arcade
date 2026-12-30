// Worker side of `pour.ts`: reads the packed part, builds its park and sends progress and the result back.

import { Matrix4 } from 'three'
import { type PackedPart, unpackGeometry, unpackPart } from '../../core/parcel'
import { type PackedPark, packPark } from './crossing'
import { drawPark } from './drawn'
import type { Field } from './field'
import { buildPark } from './park'
import { survey } from './survey'
import type { Job, Smooth } from './trowel.worker'

export interface Order {
  part: PackedPart
  lab: boolean
}
export type Poured = { t: number; label: string } | { park: PackedPark } | { error: string }

/** A second pair of hands, for what does not have to wait its turn. */
const mate = new Worker(new URL('./trowel.worker.ts', import.meta.url), { type: 'module' })
const give = (job: Job) => mate.postMessage(job)
const isMessage = <K extends Smooth['is']>(data: Smooth, is: K): data is Extract<Smooth, { is: K }> => data.is === is
const take = <K extends Smooth['is']>(is: K) =>
  new Promise<Extract<Smooth, { is: K }>>((done, fail) => {
    mate.addEventListener('message', ({ data }: MessageEvent<Smooth>) => {
      if (isMessage(data, is)) {
        done(data)
      }
    })
    mate.addEventListener('error', (e) => fail(new Error(e.message)))
  })
const trowel = async ({ nx, ny, nz, cell, origin, data, bare, open, radius }: Field) => {
  give({ rough: { nx, ny, nz, cell, origin, data, bare, open, radius } })
  return unpackGeometry((await take('concrete')).concrete)
}

/** Pours the park where nobody has to wait for it: the page goes on moving. */
self.onmessage = async ({ data }: MessageEvent<Order>) => {
  const say = (message: Poured, move: Array<Transferable> = []) => self.postMessage(message, { transfer: move })
  try {
    const made = Promise.all([take('noise'), take('body'), take('field')])
    // Said again below, where it is waited for.
    made.catch(() => {})
    give({ part: data.part.geometry })
    const part = unpackPart(data.part)
    const progress = (t: number, label: string) => say({ t, label })
    const park = data.lab
      ? await (await import('./lab')).buildLab(progress, part, trowel)
      : await buildPark(part, progress, survey(part, 255 / part.size.length()), trowel)
    const [{ noise }, { body }, { bytes, matrix }] = await made
    const { park: packed, move } = packPark(
      park,
      drawPark(park, { noise, body: unpackGeometry(body), field: { bytes, matrix: new Matrix4().fromArray(matrix) } }),
    )
    say({ park: packed }, move)
  } catch (cause) {
    say({ error: cause instanceof Error ? cause.message : String(cause) })
  }
  mate.terminate()
}
