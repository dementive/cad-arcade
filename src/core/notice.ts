// The two places where a game talks to the player in words: one notice (something changed) and one hint (how to do it).
// One of each at a time, and both leave by themselves. Each game draws them in its own style.
import { useCallback, useEffect, useRef, useState } from 'react'

export type Notice = { id: number; text: string; tone: 'plain' | 'good' | 'bad' }
type Waiting = Notice & { rank: number; life: number; at: number }

/** Longer than this in the queue and it is old news. */
const STALE = 3000
let ids = 0
const nextId = () => {
  ids += 1
  return ids
}

/** `say` shows a line for `life` ms. A higher `rank` replaces what is shown; the same or lower waits, one at most. */
export const useNotice = () => {
  const [now, setNow] = useState<Notice | null>(null)
  const shown = useRef<Waiting | null>(null)
  const next = useRef<Waiting | null>(null)
  const timer = useRef(0)
  const show = useCallback((first: Waiting | null) => {
    const put = (n: Waiting | null) => {
      window.clearTimeout(timer.current)
      shown.current = n
      setNow(n)
      if (!n) {
        return
      }
      timer.current = window.setTimeout(() => {
        const w = next.current
        next.current = null
        put(w && performance.now() - w.at < STALE ? w : null)
      }, n.life)
    }
    put(first)
  }, [])
  const say = useCallback(
    (text: string, { tone = 'plain' as Notice['tone'], rank = 1, life = 2500 } = {}) => {
      if (shown.current?.text === text) {
        return
      }
      const n: Waiting = { id: nextId(), text, tone, rank, life, at: performance.now() }
      if (!shown.current || rank > shown.current.rank) {
        show(n)
      } else if (!next.current || rank >= next.current.rank) {
        next.current = n
      }
    },
    [show],
  )
  const clear = useCallback(() => {
    next.current = null
    show(null)
  }, [show])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { notice: now, say, clear }
}

const KEY = 'arcade.learned.'
const read = (game: string): Array<string> => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY + game) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x: unknown): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/**
 * Hints that teach one action each. `hint` asks for one: it shows for `life` ms unless it was learned before, and does
 * not come back in this session after that. `learned` when the player does it: gone at once, and for good.
 */
export const useHint = (game: string, life = 8000) => {
  const [now, setNow] = useState<string | null>(null)
  const known = useRef<Set<string> | null>(null)
  const kept = useRef(new Set<string>())
  const timer = useRef(0)
  const shown = useRef<string | null>(null)
  const set = useCallback((id: string | null) => {
    window.clearTimeout(timer.current)
    shown.current = id
    setNow(id)
  }, [])
  const hint = useCallback(
    (id: string) => {
      const all = known.current ?? new Set(read(game))
      known.current = all
      if (shown.current || all.has(id)) {
        return
      }
      all.add(id)
      set(id)
      timer.current = window.setTimeout(() => set(null), life)
    },
    [game, life, set],
  )
  const learned = useCallback(
    (id: string) => {
      if (shown.current === id) {
        set(null)
      }
      if (kept.current.has(id)) {
        return
      }
      kept.current.add(id)
      known.current = (known.current ?? new Set(read(game))).add(id)
      localStorage.setItem(KEY + game, JSON.stringify([...new Set([...read(game), id])]))
    },
    [game, set],
  )
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { hint: now, ask: hint, learned }
}
