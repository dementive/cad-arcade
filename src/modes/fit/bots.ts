// The computer players: how hard each level plays and how a bot picks its next move.
import { MOST_SIDES, type Side } from './sides'
import { type Board, type Game, NOBODY, RULES, YOU } from './sim'

export interface Level {
  id: string
  /** Seconds between two thoughts of a big rival. */
  pace: number
  /** How often it takes the second best idea. */
  slip: number
  /** So long, in seconds, nobody comes for you first. */
  manners: number
  /** How fast people come to them compared with you, by grade: small shops have trouble hiring. */
  vigor: [number, number, number]
}
export const LEVELS: Array<Level> = [
  { id: 'easy', pace: 5.2, slip: 0.3, manners: 100, vigor: [0.52, 0.7, 0.87] },
  { id: 'normal', pace: 3.6, slip: 0.12, manners: 70, vigor: [0.54, 0.74, 0.92] },
  { id: 'hard', pace: 2.4, slip: 0.02, manners: 45, vigor: [0.57, 0.79, 1.02] },
]
/** Rivals for each hundred cells of the map, and never more than this. */
const CROWDS = [
  [5, 28],
  [10, 45],
  [15, MOST_SIDES - 1],
]

interface Idea {
  t: Target
  share: number
  v: number
}
interface Target {
  side: number
  border: number
  density: number
  land: number
  aim: number
}

/** Everybody with a border with `me`: how long it is, how thinly they stand, and a good place to start. */
export const neighbors = (game: Game, me: number): Array<Target> => {
  const { cells } = game.board
  const by = new Map<number, Target & { best: number }>()
  for (let c = 0; c < cells.length; c++) {
    const o = game.owner[c]!
    if (o === me) {
      continue
    }
    let border = 0
    let sharp = 0
    for (const w of cells[c]!.ways) {
      if (game.owner[w.to] === me) {
        border += w.length
        sharp += w.length * w.sharp
      }
    }
    if (border === 0) {
      continue
    }
    let t = by.get(o)
    if (!t) {
      by.set(
        o,
        (t = {
          side: o,
          border: 0,
          density: o < 0 ? 0 : game.people[o]! / Math.max(1, game.land[o]!),
          land: o < 0 ? 0 : game.land[o]!,
          aim: c,
          best: -1,
        }),
      )
    }
    t.border += border
    // Where the border is long and no edge is in the way.
    const v = (border - sharp * 0.7) / cells[c]!.round
    if (v > t.best) {
      t.best = v
      t.aim = c
    }
  }
  return [...by.values()]
}

export class Bot {
  private wait: number
  private readonly slow: number
  readonly side: Side
  readonly me: number
  readonly level: Level
  private readonly random: () => number
  constructor(side: Side, me: number, level: Level, random: () => number) {
    this.side = side
    this.me = me
    this.level = level
    this.random = random
    this.slow =
      side.style === 'you'
        ? level.pace
        : side.grade === 2
          ? level.pace
          : side.grade === 1
            ? level.pace * 1.5 + 0.8
            : level.pace * 2 + 2.5
    this.wait = 0.8 + random() * Math.min(5, this.slow)
  }
  update(game: Game, dt: number) {
    if (game.out[this.me] || game.winner !== null) {
      return
    }
    this.wait -= dt
    if (this.wait > 0) {
      return
    }
    this.wait = this.slow * (0.6 + this.random() * 0.8)
    this.think(game)
  }
  private think(game: Game) {
    const { me, random, side, level } = this
    const people = game.people[me]!
    const land = Math.max(1, game.land[me]!)
    const full = people / game.cap(me)
    const near = neighbors(game, me)
    const how = HABITS[side.style]
    const lazy = side.grade === 0 ? 0.16 : side.grade === 1 ? 0.06 : 0
    // Somebody is coming: meet them, if there is enough to meet them with.
    let worst = null as null | { who: number; n: number }
    for (const p of game.pushes) {
      if (p.target === me && (!worst || p.n > worst.n)) {
        worst = { who: p.who, n: p.n }
      }
    }
    if (worst && worst.n > people * 0.12 && random() < how.pride - lazy * 2) {
      const back = game.pushes.find((p) => p.who === me && p.target === worst.who)?.n ?? 0
      if (back < worst.n * 0.7) {
        return void game.order(me, worst.who, Math.min(0.6, (worst.n * 0.95 - back) / people))
      }
    }
    const empty = near.find((t) => t.side === NOBODY)
    if (empty) {
      // Everybody runs for the empty land. The small ones stop for a break in between.
      if (full > 0.2 + lazy * 1.6) {
        game.order(me, NOBODY, 0.42 - lazy)
      }
      if (empty.border > 45 || full < 0.7) {
        return
      }
    }
    const lead = game.lead()
    const polite = game.time < level.manners
    const mine = people / land
    // Later on everybody loses patience.
    const old = game.time > 200 ? Math.min(0.25, (game.time - 200) / 600) : 0
    if (full < how.nerve + lazy - old) {
      return
    }
    let best: Idea | null = null
    let second: Idea | null = null
    for (const t of near) {
      if (t.side < 0 || (polite && t.side === YOU && !game.pushes.some((p) => p.who === YOU && p.target === me))) {
        continue
      }
      const price = RULES.walk + RULES.stand * t.density
      // Enough to finish it, but never so much that the next neighbour only has to walk in.
      let danger = 0
      for (const o of near) {
        if (o.side >= 0 && o.side !== t.side) {
          danger = Math.max(danger, o.density * Math.min(1, o.land / land + 0.35))
        }
      }
      const spare = Math.max(0.12, 1 - (danger * how.care) / Math.max(1, mine))
      const share = Math.min(how.share, spare, (t.land * price * 1.25 + 4) / people)
      const gain = (people * share) / price
      if (gain < 1.4) {
        continue
      }
      const busy = game.pushes.some((p) => p.target === t.side && p.who !== me)
      let v = Math.min(1.5, gain / Math.min(land, 30)) + (1.6 - price / 13) + Math.min(0.4, t.border / 200)
      if (gain >= t.land) {
        v += 0.6
      }
      if (busy) {
        v += 0.25
      }
      // Nobody likes whoever is winning.
      if (t.side === lead && game.share(lead) > 0.2) {
        v += 0.25 + game.share(lead)
      }
      if (side.style === 'sales') {
        v += Math.min(1, t.land / 40)
      }
      if (side.style === 'purchasing') {
        v -= price / 9
      }
      if (side.style === 'night') {
        v += t.side === YOU ? ((game.hidden[t.aim] ?? 0) !== 0 ? 0.6 : -0.6) : busy ? 0.3 : 0
      }
      if (side.style === 'gary') {
        v = random()
      }
      if (!best || v > best.v) {
        second = best
        best = { t, share, v }
      } else if (!second || v > second.v) {
        second = { t, share, v }
      }
    }
    const pick = second && random() < level.slip ? second : best
    if (pick) {
      game.order(me, pick.t.side, pick.share, side.style === 'gary' ? -1 : pick.t.aim)
    }
  }
}
/** How full somebody wants to be before a fight, the most they send, how much they fear for their back, and how gladly they hit back. */
export const HABITS: Record<Side['style'], { nerve: number; share: number; care: number; pride: number }> = {
  you: { nerve: 0.5, share: 0.55, care: 0.6, pride: 0.8 },
  sales: { nerve: 0.35, share: 0.65, care: 0.4, pride: 0.6 },
  quality: { nerve: 0.68, share: 0.36, care: 0.95, pride: 0.9 },
  night: { nerve: 0.4, share: 0.55, care: 0.5, pride: 0.5 },
  purchasing: { nerve: 0.4, share: 0.5, care: 0.65, pride: 0.7 },
  gary: { nerve: 0.35, share: 0.55, care: 0.45, pride: 0.6 },
}

/** How many rivals fit on this map, by how crowded it should be. */
export const rivalsFor = (board: Board, crowd: number) =>
  Math.max(8, Math.min(CROWDS[crowd]![1]!, Math.round((board.cells.length * CROWDS[crowd]![0]!) / 100)))
