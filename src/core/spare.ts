let was = 0
/** How often this screen draws, in milliseconds. */
let gap = 1000 / 60

/**
 * How many milliseconds this frame has for work that can wait: at most `most`. A fixed few are too many in a frame that
 * is already full, and then it comes late. Never nothing, or the work would never be done.
 */
export const spare = (most: number, least = 0.5) => {
  const began = Number(document.timeline.currentTime ?? 0)
  const d = began - was
  if (d > 0) {
    was = began
    if (d > 4 && d < 20) {
      gap += (d - gap) * 0.05
    }
  }
  return Math.max(least, Math.min(most, gap * 0.6 - (performance.now() - began)))
}

/** The next moment the browser has nothing to do, and for how many milliseconds; `least` if it never has and one cannot wait. */
export const idle = (least = 0) =>
  new Promise<number>((go) => {
    if (!('requestIdleCallback' in window)) {
      setTimeout(() => go(3), 6)
      return
    }
    requestIdleCallback((d) => go(Math.max(d.timeRemaining() - 1, d.didTimeout ? 2 : 0, least)), {
      timeout: least > 0 ? 20 : 250,
    })
  })

/** Waits for a moment between two frames with at least `room` milliseconds to go. If none comes for a second, it goes ahead anyway. */
export const lull = async (room = 5) => {
  for (const end = performance.now() + 1000; performance.now() < end;) {
    if ((await idle()) >= room - 1) {
      return
    }
    await new Promise((go) => setTimeout(go, 5))
  }
}

/** A promise and the way to keep it. `Promise.withResolvers`, which phones older than two years do not have. */
export const later = <T>() => {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((go) => (resolve = go))
  return { promise, resolve }
}
