// What is kept between visits: level, crowd, the lesson and the records on each part.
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
  /** Has given a few orders before: no lesson needed. */
  taught: boolean
  parts: Record<string, PartRecord>
}
const KEY = 'arcade.fit.save'
const empty = (): Save => ({ level: 0, crowd: 1, taught: false, parts: {} })
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

const read = (): Save => {
  const save = empty()
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null
    if (!s || typeof s !== 'object') return save
    save.level = Math.min(2, Math.floor(num(s.level)))
    if (typeof s.crowd === 'number') save.crowd = Math.min(2, Math.floor(num(s.crowd)))
    // Who learned it when it was still arrows from place to place gets the short lesson once more.
    save.taught = s.taught === true && typeof s.crowd === 'number'
    for (const [id, r] of Object.entries(s.parts ?? {})) {
      if (!r || typeof r !== 'object') continue
      const best: Record<string, number> = {}
      for (const [k, v] of Object.entries(r.best ?? {})) if (num(v) > 0) best[k] = num(v)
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
export const setTaught = () => {
  if (!save.taught) {
    save.taught = true
    write()
  }
}
/** Writes a round down. True when it is the fastest win on this part at this difficulty. */
export const finished = (part: string, level: string, won: boolean, seconds: number) => {
  const r = recordOf(part)
  const old = r.best[level]
  const first = won && (!old || seconds < old)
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
