import { type Field, play, SENSIBLE } from './bot'
import type { Level } from './base'

/**
 * How often a sensible player should win, and how sharply that changes with the strength of the aliens. Aimed a little
 * high: what comes out in long runs is 80, 55 and 33 in a hundred.
 */
const SHARE: Record<Level, number> = { easy: 0.82, medium: 0.6, hard: 0.33 }
const SOFT = 0.12
/** Where they start: what is usual. */
const USUAL = Math.log(0.95)
const odds = (x: number) => 1 / (1 + Math.exp(-x))
/** Games at the same strength before it is looked at again, and how often. */
const BATCH = 12
export const ROUNDS = 9

export interface Game {
  x: number
  plan: number
  seed: number
}
export const won = (field: Field, g: Game) => play(field, SENSIBLE(g.plan), g.seed, { kind: Math.exp(g.x) }).won

/**
 * No two roads are equally hard, and nothing measured on one says how hard. So bots play it, a hundred games in the
 * background, each round against aliens as strong as the rounds before suggest. It does not matter who plays which game,
 * so a few workers share them.
 */
export class Tuner {
  private readonly done: Array<{ x: number; won: boolean }> = []
  private mu = USUAL
  round = 0
  readonly level: Level
  constructor(level: Level) {
    this.level = level
  }
  next(): Array<Game> {
    const k0 = this.round++ * BATCH
    // Wide steps first: it has to find out roughly where to look.
    const wide = 0.05 + 0.13 / this.round
    return Array.from({ length: BATCH }, (_, k) => ({
      x: this.mu + wide * ((k / (BATCH - 1)) * 2 - 1),
      plan: (k0 + k) * 31 + 5,
      seed: k0 + k + 101,
    }))
  }
  learn(games: Array<Game>, results: Array<boolean>) {
    games.forEach((g, i) => this.done.push({ x: g.x, won: results[i]! }))
    // The strength at which half of these results would be expected, leaning a little towards the usual.
    for (let i = 0; i < 8; i++) {
      let slope = -(this.mu - USUAL) / 0.3 ** 2
      let bend = 1 / 0.3 ** 2
      for (const d of this.done) {
        const p = odds((this.mu - d.x) / SOFT)
        slope += ((d.won ? 1 : 0) - p) / SOFT
        bend += (p * (1 - p)) / SOFT ** 2
      }
      this.mu += Math.max(-0.3, Math.min(0.3, slope / bend))
    }
  }
  get kind() {
    const share = SHARE[this.level]
    return Math.exp(this.mu - SOFT * Math.log(share / (1 - share)))
  }
}
/** All of it in one go, for scripts/line-check.mjs. */
export const tune = (field: Field, level: Level) => {
  const t = new Tuner(level)
  while (t.round < ROUNDS) {
    const games = t.next()
    t.learn(
      games,
      games.map((g) => won(field, g)),
    )
  }
  return t.kind
}
