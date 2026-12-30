import { must } from '../../core/must'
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
}
const KEY = 'arcade.wars.book'
const fresh = (): Saved => ({
  hours: 0,
  up: { income: 0, walls: 0, start: 0, twists: [] },
  rungs: {},
  level: 'normal',
  battles: 0,
  wins: 0,
})
const num = (v: unknown, most = 1e7) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : 0

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isLevel = (v: unknown): v is LevelId => v === 'easy' || v === 'normal' || v === 'hard'

export const load = (): Saved => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!isRec(raw)) {
      return fresh()
    }
    const up: Record<string, unknown> = isRec(raw.up) ? raw.up : {}
    const rungs: Record<string, number> = {}
    if (isRec(raw.rungs)) {
      for (const [k, v] of Object.entries(raw.rungs)) {
        rungs[k] = num(v, 999)
      }
    }
    const twists = up.twists
    return {
      hours: num(raw.hours),
      up: {
        income: num(up.income, 5),
        walls: num(up.walls, 5),
        start: num(up.start, 5),
        twists: Array.isArray(twists) ? KINDS.map((k) => k.id).filter((id) => twists.includes(id)) : [],
      },
      rungs,
      level: isLevel(raw.level) ? raw.level : 'normal',
      battles: num(raw.battles),
      wins: num(raw.wins),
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
export const perkPrice = (s: Saved, id: PerkId) => must(PERKS.find((p) => p.id === id)).costs[s.up[id]]
export const buyPerk = (s: Saved, id: PerkId): Saved => {
  const price = perkPrice(s, id)
  return price === undefined || s.hours < price
    ? s
    : { ...s, hours: s.hours - price, up: { ...s.up, [id]: s.up[id] + 1 } }
}
export const buyTwist = (s: Saved, id: KindId): Saved => {
  const { cost } = must(KINDS.find((k) => k.id === id)).twist
  return s.up.twists.includes(id) || s.hours < cost
    ? s
    : { ...s, hours: s.hours - cost, up: { ...s.up, twists: [...s.up.twists, id] } }
}
