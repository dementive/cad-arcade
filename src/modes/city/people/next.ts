import { order } from './closet'
import type { Look } from './look'
import { newcomers, person } from './dress'

/* Those who come next are dressed before anybody asks for them. */

const queue: Array<ReturnType<typeof newcomers>> = []
/** Has everything made that these wear, in the best quality; the first of them first. */
const readyUp = (l: Array<Look>, soon: number) => l.forEach((k, i) => order(person(k).shape, 0, soon - i * 0.01))
/** Of five, the one in the middle is looked at first, then those beside. */
const MIDDLE = [2, 1, 3, 0, 4]
export const callUp = (n = 2, soon = 0.3) => {
  while (queue.length < n) {
    const l = newcomers(Math.floor(Math.random() * 1e6))
    queue.push(l)
  }
  queue.forEach((l) =>
    readyUp(
      MIDDLE.map((i) => l[i]!.look),
      soon,
    ),
  )
}
