// Fixed-step time: turns real frames into physics steps, and records and replays inputs so a run can be played back exactly.

import { isRecord } from '../../core/must'
import { BUTTONS, type Input, noInput } from './sim'
import { HZ } from './tune'

export const STEP = 1 / HZ

/**
 * What the player did, with the time they did it, handed out one step at a time: a press lands in the step it happened
 * in, whatever the frame rate, and a press and release between two frames is still a press.
 */
export class Timeline {
  private queue: Array<{ at: number; input: Input }> = []
  now = noInput()

  /** The controls as they are from `at` (seconds) on. */
  push(at: number, input: Input) {
    this.queue.push({ at, input: { ...input } })
    // Nobody is reading: keep the newest.
    if (this.queue.length > 400) {
      this.queue.splice(0, 200)
    }
  }
  /** What to feed the step that ends at `at`. */
  read(at: number): Input {
    const fresh = new Set<string>()
    for (;;) {
      const next = this.queue[0]
      if (next === undefined || next.at > at) {
        break
      }
      const { input } = next
      // Let go within the step it was pressed in: let go in the next one instead.
      if (BUTTONS.some((b) => fresh.has(b) && !input[b])) {
        break
      }
      for (const b of BUTTONS) {
        if (input[b] && !this.now[b]) {
          fresh.add(b)
        }
      }
      this.now = input
      this.queue.shift()
    }
    return this.now
  }
  /** Forget everything pressed so far; keep what is held if told to. */
  clear(held = noInput()) {
    this.queue = []
    this.now = held
  }
}

/** Fixed steps out of uneven frames. What is left over is how far to draw between the last two steps. */
export class Clock {
  private debt = 0
  /** 0 is the step before last, 1 the last one. */
  alpha = 1

  /** `end` is the time of this frame, `real` how long it took, `slow` the speed of time. `step` gets the real time each step ends at. */
  advance(end: number, real: number, slow: number, step: (at: number) => void) {
    this.debt += real * slow
    const n = Math.floor(this.debt / STEP + 1e-9)
    this.debt = Math.max(0, this.debt - n * STEP)
    for (let i = 1; i <= n; i++) {
      step(end - (this.debt + (n - i) * STEP) / Math.max(slow, 1e-3))
    }
    this.alpha = Math.min(1, this.debt / STEP)
    return n
  }
}

/** Every step's input, run-length packed. With the same park, tune and seed it plays back to the same place, exactly. */
export class Tape {
  readonly seed: number
  private readonly runs: Array<{ n: number; input: Input }> = []
  steps = 0
  constructor(seed = 1) {
    this.seed = seed
  }
  push(input: Input) {
    this.steps++
    const last = this.runs[this.runs.length - 1]
    if (last && same(last.input, input)) {
      last.n++
    } else {
      this.runs.push({ n: 1, input: { ...input } })
    }
  }
  *[Symbol.iterator]() {
    for (const { n, input } of this.runs) {
      for (let i = 0; i < n; i++) {
        yield input
      }
    }
  }
  toJSON() {
    return {
      seed: this.seed,
      runs: this.runs.map(({ n, input: i }) => [
        n,
        i.x,
        i.y,
        i.spin,
        BUTTONS.reduce((bits, b, k) => bits | (i[b] ? 1 << k : 0), 0),
      ]),
    }
  }
  /** A tape as `JSON.stringify` wrote it. */
  static parse(text: string) {
    const data: unknown = JSON.parse(text)
    if (!isRecord(data) || typeof data.seed !== 'number' || !Array.isArray(data.runs)) {
      throw new Error('not a tape')
    }
    const runs = data.runs.map((run: unknown) =>
      Array.isArray(run) ? run.map((n: unknown) => (typeof n === 'number' ? n : 0)) : [],
    )
    return Tape.from({ seed: data.seed, runs })
  }
  static from({ seed, runs }: ReturnType<Tape['toJSON']>) {
    const tape = new Tape(seed)
    for (const [n = 0, x = 0, y = 0, spin = 0, bits = 0] of runs) {
      const input = { ...noInput(), x, y, spin }
      BUTTONS.forEach((b, k) => (input[b] = !((bits & (1 << k)) === 0)))
      tape.runs.push({ n, input })
      tape.steps += n
    }
    return tape
  }
}
const same = (a: Input, b: Input) =>
  a.x === b.x && a.y === b.y && a.spin === b.spin && BUTTONS.every((k) => a[k] === b[k])
