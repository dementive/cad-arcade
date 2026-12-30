// What is kept between visits: level, crowd and the records on each part.
/** How it has gone on one part. */
interface PartRecord {
  wins: number
  rounds: number
  /** Fastest win in seconds, by difficulty. */
  best: Record<string, number>
}
interface Save {
  level: number
  /** How crowded the part is: a place in CROWDS. */
  crowd: number
  parts: Record<string, PartRecord>
}
const KEY = 'arcade.fit.save'
const empty = (): Save => ({ level: 0, crowd: 1, parts: {} })
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

const read = (): Save => {
  const save = empty()
  try {
    const s: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!isRec(s)) {
      return save
    }
    save.level = Math.min(2, Math.floor(num(s.level)))
    if (typeof s.crowd === 'number') {
      save.crowd = Math.min(2, Math.floor(num(s.crowd)))
    }
    for (const [id, r] of Object.entries(isRec(s.parts) ? s.parts : {})) {
      if (!isRec(r)) {
        continue
      }
      const best: Record<string, number> = {}
      for (const [k, v] of Object.entries(isRec(r.best) ? r.best : {})) {
        if (num(v) > 0) {
          best[k] = num(v)
        }
      }
      save.parts[id] = { wins: num(r.wins), rounds: num(r.rounds), best }
    }
  } catch {
    // Somebody else's data, or none.
  }
  return save
}
let save = read()
const write = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {
    // Private window or a full disk: play on without it.
  }
}
/** Tipped over it is still the same part. */
const idOf = (part: string) => part.replace(/@[^@]*$/, '')
export const saved = () => save
export const recordOf = (part: string): PartRecord => save.parts[idOf(part)] ?? { wins: 0, rounds: 0, best: {} }
export const setLevel = (level: number) => {
  save.level = level
  write()
}
export const setCrowd = (crowd: number) => {
  save.crowd = crowd
  write()
}
/** Writes a round down. True when it is the fastest win on this part at this difficulty. */
export const finished = (part: string, level: string, won: boolean, seconds: number) => {
  const r = recordOf(part)
  const old = r.best[level] ?? 0
  const first = won && (old === 0 || seconds < old)
  save.parts[idOf(part)] = {
    wins: r.wins + (won ? 1 : 0),
    rounds: r.rounds + 1,
    best: first ? { ...r.best, [level]: seconds } : r.best,
  }
  write()
  return first
}
/** Start again from nothing. */
export const forget = () => {
  save = empty()
  write()
}
