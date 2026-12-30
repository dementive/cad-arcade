import { later } from '../../../core/spare'
import type { Steps } from '../plan/pace'
import { type Form, HEAPS, LID, type Rough, SHEETS } from './heaps'

/** So many are there from the start: the ones that stand about on any day. */
export const FIRST = 7
/** Kept, since every part has the same clouds over it. */
const kept = new Map<Form, Rough>()
const waiting = new Map<Form, ReturnType<typeof later<Rough>>>()
let worker: Worker | null = null
const ask = (form: Form) => {
  const known = waiting.get(form)
  if (known) {
    return known.promise
  }
  if (!worker) {
    worker = new Worker(new URL('./heaps.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ sheet: boolean; i: number; made: Rough }>) => {
      const { sheet, i, made } = e.data
      const done = (sheet ? SHEETS : HEAPS)[i]!
      kept.set(done, made)
      waiting.get(done)?.resolve(made)
    }
  }
  const wait = later<Rough>()
  waiting.set(form, wait)
  const sheet = SHEETS.includes(form)
  worker.postMessage({ sheet, i: (sheet ? SHEETS : HEAPS).indexOf(form) })
  return wait.promise
}
for (const form of [...HEAPS.slice(0, FIRST), SHEETS[LID.deck]!, SHEETS[LID.sea]!]) {
  void ask(form)
}

/** The rough heap for a cloud, once it is there. */
export function* heaped(form: Form): Steps<Rough> {
  for (;;) {
    const made = kept.get(form)
    if (made) {
      return made
    }
    yield ask(form)
  }
}
