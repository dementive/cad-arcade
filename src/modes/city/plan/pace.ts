import { idle } from '../../../core/spare'

/** Long work in small pieces: a step that may stop here, says what comes next, or waits for something. */
export type Steps<T = void> = Generator<string | Promise<unknown> | undefined, T, void>

/** Runs it to the end without stopping. */
export const atOnce = <T>(work: Steps<T>): T => {
  for (;;) {
    const { done, value } = work.next()
    if (done) {
      return value
    }
  }
}

/** Lets the page answer and comes straight back: a timer would wait four milliseconds each time, a fifth of the whole load. */
const breath = () =>
  new Promise<void>((go) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      go()
    }
    port2.postMessage(0)
  })

/**
 * Runs it a few milliseconds at a time, so the page can draw and answer in between. Null when told to stop.
 * A long `slice` is for when there is only the loading line to look at: every wait for a frame costs half of one.
 */
export const pace = async <T>(
  work: Steps<T>,
  say: (text: string) => void,
  stopped: () => boolean,
  slice = 20,
): Promise<T | null> => {
  let from = performance.now()
  let drawn = from
  for (;;) {
    const { done, value } = work.next()
    if (done) {
      return value
    }
    if (value instanceof Promise) {
      await value
    } else {
      if (value) {
        say(value)
      } else if (performance.now() - from < slice) {
        continue
      }
      // Messages alone would crowd out the drawing in Firefox.
      if (performance.now() - drawn > slice * 6) {
        await new Promise((go) => requestAnimationFrame(() => setTimeout(go, 0)))
        drawn = performance.now()
      } else {
        await breath()
      }
    }
    if (stopped()) {
      return null
    }
    from = performance.now()
  }
}

/**
 * Runs it behind a picture that must not stop: only in what the browser has left between two frames. `urgent`: somebody
 * waits for it now, so it gets some of every frame. Null when told to stop.
 */
export const quietly = async <T>(work: Steps<T>, stopped = () => false, urgent = () => false): Promise<T | null> => {
  let last = performance.now()
  for (;;) {
    const free = await idle(urgent() ? 9 : 1)
    // Where frames take long there is never a free moment: then it gets its share of the time, or it would never be done.
    let left = Math.max(free, (performance.now() - last) * (urgent() ? 0.5 : 0.1))
    while (left > 0.5) {
      const t = performance.now()
      const { done, value } = work.next()
      if (done) {
        return value
      }
      if (value instanceof Promise) {
        await value
        break
      }
      const took = performance.now() - t
      // Another one like the last has to fit too.
      left -= took + Math.max(0, took - 1)
    }
    last = performance.now()
    if (stopped()) {
      return null
    }
  }
}
