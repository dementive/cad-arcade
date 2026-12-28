// Keeps a game smooth by drawing less sharply when frames come late, and remembers the setting for next time.
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'

const KEY = 'arcade.sharpness.'
// What is set and what is saved must be the same number: otherwise the next re-render of the canvas resizes the picture.
const round = (x: number) => Math.round(x * 100) / 100
/** The sharpness this game last ran smoothly at, for the canvas's first `dpr`. */
export const sharpness = (game: string, most = 1.5) => {
  const kept = Number(localStorage.getItem(KEY + game))
  return round(Math.min(window.devicePixelRatio, most, kept >= 0.7 ? kept : most))
}

/**
 * Keeps a game smooth on any screen: draws a little less sharply when frames come late, and sharper again when there
 * is room. Gives up when fewer pixels do not help, because then the graphics chip is not what is slow.
 */
export const Steady = ({
  game,
  most = 1.5,
  least = 0.75,
  dial,
}: {
  game: string
  most?: number
  least?: number
  /** Turns this and leaves the canvas alone: for a game that makes its own picture sharp. */ dial?: { now: number }
}) => {
  const setCanvas = useThree((s) => s.setDpr)
  const setDpr = useCallback(
    (to: number) => {
      if (dial) dial.now = to
      else setCanvas(to)
    },
    [dial, setCanvas],
  )
  const gl = useThree((s) => s.gl)
  const m = useRef({ n: 0, sum: 0, rest: 90, good: 0, failed: 9, before: 0, from: 0, off: false })
  useEffect(() => setDpr(sharpness(game, most)), [game, most, setDpr])
  useFrame((_, delta) => {
    const s = m.current
    // Loading, another tab, a hitch: none of these says anything about sharpness.
    if (delta > 0.1 || document.hidden) {
      s.n = s.sum = 0
      s.rest = Math.max(s.rest, 30)
      return
    }
    if (s.off || s.rest-- > 0) return
    s.sum += delta
    if (++s.n < 75) return
    const ms = (s.sum / s.n) * 1000
    s.n = s.sum = 0
    const now = dial?.now ?? gl.getPixelRatio()
    const set = (want: number) => {
      const to = round(want)
      setDpr(to)
      s.rest = 45
      localStorage.setItem(KEY + game, String(to))
    }
    if (s.before && ms > s.before * 0.94 && ms > 18.2) {
      // Two steps down and no faster: put it back.
      if (now <= s.from * 0.75) {
        s.off = true
        set(s.from)
        return
      }
    } else if (s.before && ms <= 18.2) s.before = 0
    if (ms > 18.2 && now > least) {
      if (!s.before) {
        s.before = ms
        s.from = now
      }
      s.failed = now
      s.good = 0
      set(Math.max(least, now * 0.86))
    } else if (ms <= 17.4 && ++s.good > 24 && now * 1.1 < Math.min(s.failed, window.devicePixelRatio, most + 0.01)) {
      s.good = 0
      set(now * 1.1)
    }
  })
  return null
}
