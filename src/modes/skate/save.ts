// What the browser remembers: goals finished per part, the chosen outfit and the best run's ghost.

import { isRecord } from '../../core/must'
import { DEFAULT_KIT, type Kit, WHO } from './wardrobe'

interface Record1 {
  goals: Array<string>
  score: number
  combo: number
  text: string
  /** Calls passed against the inspector. */
  scrap: number
}
interface Save {
  parts: Record<string, Record1>
  kit: Kit
}
const KEY = 'skate-save'
const GHOST = 'skate-ghost:'

const text = (x: unknown): Array<string> =>
  Array.isArray(x) ? x.filter((s: unknown): s is string => typeof s === 'string') : []
const readRecord = (x: unknown): Record1 => {
  const r = isRecord(x) ? x : {}
  const n = (v: unknown) => (typeof v === 'number' ? v : 0)
  return {
    goals: text(r.goals),
    score: n(r.score),
    combo: n(r.combo),
    text: typeof r.text === 'string' ? r.text : '',
    scrap: n(r.scrap),
  }
}
const readKit = (x: Record<string, unknown>): Kit => ({
  who: WHO.find((w) => w.id === x.who)?.id ?? DEFAULT_KIT.who,
  outfit: typeof x.outfit === 'string' ? x.outfit : DEFAULT_KIT.outfit,
  deck: typeof x.deck === 'string' ? x.deck : DEFAULT_KIT.deck,
  wheels: typeof x.wheels === 'string' ? x.wheels : DEFAULT_KIT.wheels,
})
const read = (): Save => {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(KEY) ?? '')
    if (isRecord(s) && isRecord(s.parts) && isRecord(s.kit)) {
      return {
        parts: Object.fromEntries(Object.entries(s.parts).map(([part, r]) => [part, readRecord(r)])),
        kit: readKit(s.kit),
      }
    }
  } catch {
    // First visit, or storage somebody else scribbled on.
  }
  return { parts: {}, kit: { ...DEFAULT_KIT } }
}
const save = read()
const write = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {
    // Private window or a full disk: play on without it.
  }
}

export const recordOf = (part: string): Record1 =>
  (save.parts[part] ??= { goals: [], score: 0, combo: 0, text: '', scrap: 0 })
export const putRecord = (part: string, change: Partial<Record1>) => {
  save.parts[part] = { ...recordOf(part), ...change }
  write()
}
/** Goals finished on every part together: what unlocks things. */
export const stars = () => Object.values(save.parts).reduce((n, p) => n + p.goals.length, 0)
export const kit = () => save.kit
export const putKit = (k: Kit) => {
  save.kit = k
  write()
}

/** The best run on each part, for the dozen parts skated last. */
export const loadGhost = (part: string) => localStorage.getItem(GHOST + part)
export const putGhost = (part: string, data: string) => {
  const list = text(JSON.parse(localStorage.getItem('skate-ghosts') ?? '[]')).filter((p) => p !== part)
  list.push(part)
  const drop = () => {
    const old = list.shift()
    if (old) {
      localStorage.removeItem(GHOST + old)
    }
  }
  while (list.length > 12) {
    drop()
  }
  for (;;) {
    try {
      localStorage.setItem(GHOST + part, data)
      localStorage.setItem('skate-ghosts', JSON.stringify(list))
      return
    } catch {
      if (list.length < 2) {
        return
      }
      drop()
    }
  }
}
