// The saved game of Bar Stock: reading it back and putting right anything odd in it.
import { type Levels, NEW, ROOMS, UPGRADES } from './rules'
import type { SaveGame } from './sim'

/** One game per part, and per way up. */
const key = (id: string) => `arcade.stock.${id}`
const num = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or)
const list = <T>(v: unknown, test: (x: unknown) => boolean) => (Array.isArray(v) ? (v.filter(test) as Array<T>) : [])

/** The saved game, with anything odd in it put right; null when there is none. */
export const readGame = (id: string): SaveGame | null => {
  try {
    const s = JSON.parse(localStorage.getItem(key(id)) ?? 'null') as SaveGame | null
    if (!s || s.v !== 1 || typeof s.world?.open !== 'string') return null
    const levels = { ...NEW } as Levels
    for (const u of UPGRADES)
      levels[u.key] = Math.max(0, Math.min(u.steps.length - 1, Math.floor(num(s.levels?.[u.key]))))
    const { at } = s
    return {
      v: 1,
      cash: Math.max(0, num(s.cash)),
      levels,
      items: { can: num(s.items?.can), charge: num(s.items?.charge), g28: num(s.items?.g28) },
      world: s.world,
      finds: list<number>(s.finds, (x) => Number.isInteger(x)),
      visited: list<number>(s.visited, (x) => Number.isInteger(x)),
      told: list<string>(s.told, (x) => typeof x === 'string'),
      trips: num(s.trips),
      towed: num(s.towed),
      time: num(s.time),
      earned: num(s.earned),
      deepest: num(s.deepest),
      clean: list<number>(s.clean, (x) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < ROOMS.length),
      gary: s.gary === 'home' ? 'home' : 'down',
      at:
        at && [at.x, at.y, at.fuel, at.hull].every((v) => Number.isFinite(v))
          ? { ...at, hold: list<number>(at.hold, (x) => Number.isInteger(x)) }
          : undefined,
    }
  } catch {
    return null
  }
}
export const writeGame = (id: string, game: SaveGame) => {
  try {
    localStorage.setItem(key(id), JSON.stringify(game))
  } catch {
    /* Full or switched off: play on without. */
  }
}
export const forgetGame = (id: string) => {
  try {
    localStorage.removeItem(key(id))
  } catch {
    /* Nothing to forget. */
  }
}
