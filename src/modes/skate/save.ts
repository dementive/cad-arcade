// What the browser remembers: goals finished per part, the chosen outfit and the best run's ghost.

import { DEFAULT_KIT, type Kit } from './wardrobe'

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

const read = (): Save => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Save
    if (s?.parts && s.kit) return { parts: s.parts, kit: { ...DEFAULT_KIT, ...s.kit } }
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
  const list = (JSON.parse(localStorage.getItem('skate-ghosts') ?? '[]') as Array<string>).filter((p) => p !== part)
  list.push(part)
  const drop = () => {
    const old = list.shift()
    if (old) localStorage.removeItem(GHOST + old)
  }
  while (list.length > 12) drop()
  for (;;) {
    try {
      localStorage.setItem(GHOST + part, data)
      localStorage.setItem('skate-ghosts', JSON.stringify(list))
      return
    } catch {
      if (list.length < 2) return
      drop()
    }
  }
}
