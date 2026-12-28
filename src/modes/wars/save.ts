import { type KindId, KINDS, type LevelId, type PerkId, PERKS, type Upgrades } from './roster'

/** What is kept between visits. Anything that does not read back as expected is started again. */
export interface Saved {
  /** Overtime to spend. */
  hours: number
  up: Upgrades
  /** How far up the ladder, per part. */
  rungs: Record<string, number>
  level: LevelId
  battles: number
  wins: number
  /** Hints that have been seen. */
  told: Array<string>
}
const KEY = 'arcade.wars.book'
const fresh = (): Saved => ({
  hours: 0,
  up: { income: 0, walls: 0, start: 0, twists: [] },
  rungs: {},
  level: 'normal',
  battles: 0,
  wins: 0,
  told: [],
})
const num = (v: unknown, most = 1e7) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : 0

export const load = (): Saved => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return fresh()
    const up = raw.up && typeof raw.up === 'object' ? raw.up : {}
    const rungs: Record<string, number> = {}
    if (raw.rungs && typeof raw.rungs === 'object')
      for (const [k, v] of Object.entries(raw.rungs)) rungs[k] = num(v, 999)
    return {
      hours: num(raw.hours),
      up: {
        income: num(up.income, 5),
        walls: num(up.walls, 5),
        start: num(up.start, 5),
        twists: Array.isArray(up.twists) ? KINDS.map((k) => k.id).filter((id) => up.twists.includes(id)) : [],
      },
      rungs,
      level: ['easy', 'normal', 'hard'].includes(raw.level) ? raw.level : 'normal',
      battles: num(raw.battles),
      wins: num(raw.wins),
      told: Array.isArray(raw.told) ? raw.told.filter((t: unknown) => typeof t === 'string').slice(0, 60) : [],
    }
  } catch {
    return fresh()
  }
}
export const store = (s: Saved) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* Then it is a short career. */
  }
}
export const wipe = (): Saved => {
  const s = fresh()
  store(s)
  return s
}
export const perkPrice = (s: Saved, id: PerkId) => PERKS.find((p) => p.id === id)!.costs[s.up[id]] as number | undefined
export const buyPerk = (s: Saved, id: PerkId): Saved => {
  const price = perkPrice(s, id)
  return price === undefined || s.hours < price
    ? s
    : { ...s, hours: s.hours - price, up: { ...s.up, [id]: s.up[id] + 1 } }
}
export const buyTwist = (s: Saved, id: KindId): Saved => {
  const { cost } = KINDS.find((k) => k.id === id)!.twist
  return s.up.twists.includes(id) || s.hours < cost
    ? s
    : { ...s, hours: s.hours - cost, up: { ...s.up, twists: [...s.up.twists, id] } }
}
