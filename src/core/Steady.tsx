// Keeps a game smooth by drawing less sharply when frames come late, and remembers the setting for next time.
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { type Scene, Vector2, type WebGLRenderer } from 'three'
import { softly } from './chip'

const KEY = 'arcade.sharpness.'
/** So many frames are looked at together, and so many of them count. */
const WINDOW = 75
const KEPT = 67
// What is set and what is saved must be the same number: otherwise the next re-render of the canvas resizes the picture.
const round = (x: number) => Math.round(x * 100) / 100
/** The sharpness this game last ran smoothly at, for the canvas's first `dpr`. */
export const sharpness = (game: string, most = 1.5) => {
  const kept = Number(localStorage.getItem(KEY + game))
  return round(Math.min(window.devicePixelRatio, most, kept >= 0.7 ? kept : most))
}

/**
 * Setting a canvas's size wipes it, even to the size it has. React Three Fiber does so whenever the component around the
 * canvas renders, which is after the picture was drawn: one black frame. Here a size it already has is left alone, and
 * another sharpness waits for the next frame, which draws right after. A new size in pixels of the page goes through.
 */
const guard = (gl: WebGLRenderer) => {
  const setSize = gl.setSize.bind(gl)
  const size = new Vector2()
  let waits = false
  let drawing = false
  const apply = () => {
    if (!waits) {
      return
    }
    waits = false
    gl.getSize(size)
    setSize(size.x, size.y, false)
  }
  gl.setSize = (w, h, style) => {
    gl.getSize(size)
    if (size.x !== w || size.y !== h) {
      waits = false
      setSize(w, h, style)
      return
    }
    const c = gl.domElement
    const ratio = gl.getPixelRatio()
    waits = c.width !== Math.floor(w * ratio) || c.height !== Math.floor(h * ratio)
    if (drawing) {
      apply()
    }
  }
  return {
    apply,
    /** For whoever is about to draw: `f` may change the size at once. */
    during: (f: () => void) => {
      drawing = true
      f()
      drawing = false
    },
    undo: () => {
      apply()
      gl.setSize = setSize
    },
  }
}

/** Once the first pictures of `scene` are there, nothing new in it holds up a frame: see `softly`. For a scene that others draw. */
export const Soft = ({ scene }: { scene: Scene }) => {
  'use no memo' // changes how the live renderer draws
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const render = gl.render.bind(gl)
    let first = 40
    gl.render = (what, camera) => {
      if (what !== scene || --first > 0) {
        render(what, camera)
      } else {
        softly(gl, () => render(what, camera))
      }
    }
    return () => {
      gl.render = render
    }
  }, [gl, scene])
  return null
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
  'use no memo' // turns the live canvas's sharpness in frames
  const setCanvas = useThree((s) => s.setDpr)
  const gl = useThree((s) => s.gl)
  const guarded = useRef<ReturnType<typeof guard> | null>(null)
  useLayoutEffect(() => {
    const g = (guarded.current = guard(gl))
    return () => {
      guarded.current = null
      g.undo()
    }
  }, [gl])
  useFrame(() => guarded.current?.apply(), -1)
  const setDpr = useCallback(
    (to: number) => {
      if (dial) {
        dial.now = to
      } else {
        setCanvas(to)
      }
    },
    [dial, setCanvas],
  )
  const m = useRef({
    all: new Float32Array(WINDOW),
    n: 0,
    rest: 90,
    good: 0,
    failed: 9,
    before: 0,
    from: 0,
    off: false,
  })
  useEffect(() => setDpr(sharpness(game, most)), [game, most, setDpr])
  useFrame((_, delta) => {
    const s = m.current
    // Loading, another tab, a hitch: none of these says anything about sharpness.
    if (delta > 0.1 || document.hidden) {
      s.n = 0
      s.rest = Math.max(s.rest, 30)
      return
    }
    if (s.off || s.rest-- > 0) {
      return
    }
    s.all[s.n++] = delta
    if (s.n < WINDOW) {
      return
    }
    s.n = 0
    // Without the few latest: a thing that is made now and then holds up a frame however few pixels there are.
    const ms =
      (s.all
        .sort()
        .subarray(0, KEPT)
        .reduce((sum, d) => sum + d, 0) /
        KEPT) *
      1000
    const now = dial?.now ?? gl.getPixelRatio()
    const set = (want: number) => {
      const to = round(want)
      if (guarded.current) {
        guarded.current.during(() => setDpr(to))
      } else {
        setDpr(to)
      }
      s.rest = 45
      localStorage.setItem(KEY + game, String(to))
    }
    if (s.before !== 0 && ms > s.before * 0.94 && ms > 18.2) {
      // Two steps down and no faster: put it back.
      if (now <= s.from * 0.75) {
        s.off = true
        set(s.from)
        return
      }
    } else if (s.before !== 0 && ms <= 18.2) {
      s.before = 0
    }
    if (ms > 18.2 && now > least) {
      if (s.before === 0) {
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
