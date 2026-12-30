// The saved game of Bar Stock: reading it back and putting right anything odd in it.
import { isRecord } from '../../core/must'
import { NEW, ROOMS, UPGRADES } from './rules'
import type { SaveGame } from './sim'
import type { Saved } from './world'

/** One game per part, and per way up. */
const key = (id: string) => `arcade.stock.${id}`
const num = (v: unknown, or = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : or)
const rec = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {})
const isWhole = (x: unknown): x is number => Number.isInteger(x)
const isText = (x: unknown): x is string => typeof x === 'string'
const isSaved = (v: unknown): v is Saved =>
  isRecord(v) && ['open', 'gone', 'seen', 'bare'].every((k) => isText(v[k])) && Array.isArray(v.moved)
const list = <T>(v: unknown, test: (x: unknown) => x is T): Array<T> => (Array.isArray(v) ? v.filter(test) : [])

/** The saved game, with anything odd in it put right; null when there is none. */
export const readGame = (id: string): SaveGame | null => {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(key(id)) ?? 'null')
    if (!isRecord(s) || s.v !== 1 || !isSaved(s.world)) {
      return null
    }
    const levels = { ...NEW }
    for (const u of UPGRADES) {
      levels[u.key] = Math.max(0, Math.min(u.steps.length - 1, Math.floor(num(rec(s.levels)[u.key]))))
    }
    const items = rec(s.items)
    const at = isRecord(s.at) ? s.at : null
    return {
      v: 1,
      cash: Math.max(0, num(s.cash)),
      levels,
      items: { can: num(items.can), charge: num(items.charge), g28: num(items.g28) },
      world: s.world,
      finds: list(s.finds, isWhole),
      visited: list(s.visited, isWhole),
      told: list(s.told, isText),
      trips: num(s.trips),
      towed: num(s.towed),
      time: num(s.time),
      earned: num(s.earned),
      deepest: num(s.deepest),
      clean: list(s.clean, (x): x is number => isWhole(x) && x >= 0 && x < ROOMS.length),
      gary: s.gary === 'home' ? 'home' : 'down',
      at:
        at && [at.x, at.y, at.fuel, at.hull].every((v) => Number.isFinite(v))
          ? {
              x: num(at.x),
              y: num(at.y),
              fuel: num(at.fuel),
              hull: num(at.hull),
              hold: list(at.hold, isWhole),
              warned: at.warned === true,
              aboard: at.aboard === true,
            }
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
