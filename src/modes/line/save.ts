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
  taught: boolean
  /** The map somebody chose last. */
  level: Level
}
/** Parts had one map once: what was won there counts for the one in the middle. */
export const bestOf = (part: string, level: Level) => (level === 'medium' ? part : `${part}#${level}`)
const fresh = (): Progress => ({ stars: 0, bought: [], best: {}, games: 0, taught: false, level: 'medium' })
const num = (v: unknown, most = 1e6) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0

export const read = (): Progress => {
  try {
    const raw = JSON.parse(localStorage.getItem(`${KEY}progress`) ?? '{}') as Record<string, unknown>
    if (!raw || typeof raw !== 'object') return fresh()
    const best: Progress['best'] = {}
    for (const [k, v] of Object.entries((raw.best as object) ?? {}))
      if (v && typeof v === 'object')
        best[k] = { stars: num((v as { stars: unknown }).stars, 5), wave: num((v as { wave: unknown }).wave, 9999) }
    const p: Progress = {
      stars: num(raw.stars),
      bought: CARDS.filter((c) => Array.isArray(raw.bought) && raw.bought.includes(c.id)).map((c) => c.id),
      best,
      games: num(raw.games),
      taught: raw.taught === true,
      level: LEVELS.find((l) => l === raw.level) ?? 'medium',
    }
    // Never in debt, whatever the file says.
    while (left(p) < 0 && p.bought.length) p.bought.pop()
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
