import { type Level, LEVELS } from './base'
import type { Perk } from './sim'
import { CARDS } from './words'

/* What a player has won so far, kept in the browser. */

const KEY = 'arcade.line.'
export interface Progress {
  /** All stars ever earned. */
  stars: number
  bought: Array<Perk>
  /** Per part and map: most stars in one game, and the furthest wave. */
  best: Record<string, { stars: number; wave: number }>
  games: number
  /** The map somebody chose last. */
  level: Level
}
/** Parts had one map once: what was won there counts for the one in the middle. */
export const bestOf = (part: string, level: Level) => (level === 'medium' ? part : `${part}#${level}`)
const fresh = (): Progress => ({ stars: 0, bought: [], best: {}, games: 0, level: 'medium' })
const num = (v: unknown, most = 1e6) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0

/** What a saved object holds under a name, whatever it is. */
const field = (o: object, name: string): unknown => (name in o ? Reflect.get(o, name) : undefined)

export const read = (): Progress => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(`${KEY}progress`) ?? '{}')
    if (typeof raw !== 'object' || raw === null) {
      return fresh()
    }
    const best: Progress['best'] = {}
    const saved = field(raw, 'best')
    for (const [k, v] of Object.entries(typeof saved === 'object' && saved !== null ? saved : {})) {
      const entry: unknown = v
      if (typeof entry === 'object' && entry !== null) {
        best[k] = { stars: num(field(entry, 'stars'), 5), wave: num(field(entry, 'wave'), 9999) }
      }
    }
    const bought = field(raw, 'bought')
    const p: Progress = {
      stars: num(field(raw, 'stars')),
      bought: CARDS.filter((c) => Array.isArray(bought) && bought.includes(c.id)).map((c) => c.id),
      best,
      games: num(field(raw, 'games')),
      level: LEVELS.find((l) => l === field(raw, 'level')) ?? 'medium',
    }
    // Never in debt, whatever the file says.
    while (left(p) < 0 && p.bought.length !== 0) {
      p.bought.pop()
    }
    return p
  } catch {
    return fresh()
  }
}
export const write = (p: Progress) => {
  try {
    localStorage.setItem(`${KEY}progress`, JSON.stringify(p))
  } catch {
    // Full or not allowed: the game goes on without.
  }
}
export const left = (p: Progress) =>
  p.stars - CARDS.filter((c) => p.bought.includes(c.id)).reduce((sum, c) => sum + c.stars, 0)
export const forget = () => {
  const p = fresh()
  write(p)
  return p
}
/** One for wave 10, 20 and 30, one for few leaks, one for none. */
export const starsFor = (wave: number, won: boolean, lives: number) =>
  (won || wave > 10 ? 1 : 0) +
  (won || wave > 20 ? 1 : 0) +
  (won ? 1 : 0) +
  (won && lives >= 10 ? 1 : 0) +
  (won && lives >= 20 ? 1 : 0)
