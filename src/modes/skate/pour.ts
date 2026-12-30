// Runs the park build in a worker, so the page stays responsive, and hands the finished park back.

import type { Part } from '../../core/part'
import { packPart } from '../../core/parcel'
import { type Ready, unpackPark } from './crossing'
import type { Order, Poured } from './pour.worker'

type Progress = (t: number, label: string) => void

const hire = () => new Worker(new URL('./pour.worker.ts', import.meta.url), { type: 'module' })
// Called in as soon as the game is, so it is awake when the part arrives.
let early: Worker | null = hire()

const pour = (part: Part, lab: boolean, progress: Progress) =>
  new Promise<Ready>((resolve, reject) => {
    const worker = early ?? hire()
    early = null
    const fail = (why: string) => {
      worker.terminate()
      reject(new Error(why))
    }
    worker.onmessage = ({ data }: MessageEvent<Poured>) => {
      if ('t' in data) {
        progress(data.t, data.label)
        return
      }
      if ('error' in data) {
        fail(data.error)
        return
      }
      worker.terminate()
      resolve(unpackPark(data.park, part))
    }
    worker.onerror = (e) => fail(e.message || 'The park did not set.')
    worker.postMessage({ part: packPart(part), lab } satisfies Order)
  })

// Once per part is enough, for the last few of them: the same file opened again is the same park.
const poured = new Map<string, { park: Promise<Ready>; listen: Progress }>()
const KEEP = 3
export const parkOf = (part: Part, lab: boolean, progress: Progress) => {
  const { id } = part
  const known = poured.get(id)
  if (known) {
    known.listen = progress
    poured.delete(id)
    poured.set(id, known)
    return known.park
  }
  const entry = { listen: progress, park: pour(part, lab, (t, label) => entry.listen(t, label)) }
  poured.set(id, entry)
  entry.park.catch(() => poured.delete(id))
  for (const old of [...poured.keys()].slice(0, -KEEP)) {
    poured.delete(old)
  }
  return entry.park
}
