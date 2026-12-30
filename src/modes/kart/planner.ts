// Has several workers try out courses for a part side by side and picks the best.
import { TOUCH } from '../../core/phone'
import { packPart, revive } from '../../core/parcel'
import type { Part } from '../../core/part'
import { type CoursePlan, STOPS } from './courses'
import type { Draft } from './generate'
import type { Result, Task } from './planner.worker'

const TRIES = STOPS.length
/** Good enough to stop looking. */
const GOOD = 18
/** With one in hand, no longer than this, ms. */
const LONG = 4600

export const makePlan = (part: Part, seed: number, say: (text: string) => void): Promise<CoursePlan> =>
  new Promise((resolve, reject) => {
    const t0 = performance.now()
    say('Probing the part')
    const packed = packPart(part)
    const crew: Array<Worker> = []
    const drafts: Array<Draft | null | undefined> = Array.from({ length: TRIES })
    let given = 0
    const stop = () => crew.forEach((w) => w.terminate())
    /** The same answer however many work on it: they are compared in order, up to the first that is good enough. */
    const choose = () => {
      let best: Draft | null = null
      for (let k = 0; k < TRIES; k++) {
        const draft = drafts[k]
        if (draft === undefined) {
          return best && performance.now() - t0 > LONG ? best : undefined
        }
        // Of two that drive alike, the one that tells more of the plan.
        if (draft && (!best || draft.score - draft.ops * 3 < best.score - best.ops * 3)) {
          best = draft
        }
        if (best && best.score < GOOD) {
          return best
        }
      }
      return best
    }
    const next = (worker: Worker) => {
      if (given < TRIES) {
        worker.postMessage({ attempt: given++ } satisfies Task)
      }
    }
    // One core stays free for the page. On a phone two do: each keeps the whole part in its memory.
    const hands = TOUCH ? 2 : Math.min(TRIES, Math.max(2, navigator.hardwareConcurrency - 2))
    for (let i = 0; i < hands; i++) {
      const worker = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
      crew.push(worker)
      worker.onerror = (e) => {
        stop()
        reject(new Error(e.message || 'No course was found.'))
      }
      worker.onmessage = ({ data }: MessageEvent<Result>) => {
        if ('error' in data) {
          stop()
          reject(new Error(data.error))
          return
        }
        drafts[data.attempt] = data.draft
        say(`Programming the toolpath, attempt ${drafts.filter((d) => d !== undefined).length}`)
        const best = choose()
        if (best === undefined) {
          next(worker)
          return
        }
        stop()
        if (best) {
          resolve(revive(best.plan))
        } else {
          reject(new Error('There is no way round this part.'))
        }
      }
      worker.postMessage({ part: packed, seed } satisfies Task)
      next(worker)
    }
  })
