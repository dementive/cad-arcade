// Playing by thumb: a stick on the left and buttons on the right that press the keys a game already knows. Only on touch screens.
import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Icon, type IconName, type IconProps } from './icons'
import './thumbs.css'

/** A phone or a tablet: fingers, no mouse. */
export const TOUCH = matchMedia('(pointer: coarse)').matches

const held = new Map<string, number>()
/** Holds a key down, as if on a keyboard. Two fingers may hold the same one. */
export const press = (code: string) => {
  const n = held.get(code) ?? 0
  held.set(code, n + 1)
  if (n === 0) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }))
  }
}
export const release = (code: string) => {
  const n = held.get(code) ?? 0
  if (n > 1) {
    held.set(code, n - 1)
  } else if (n === 1) {
    held.delete(code)
    window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, cancelable: true }))
  }
}
/** Down and up again. */
export const tap = (code: string) => {
  press(code)
  setTimeout(() => release(code), 60)
}

export interface Way {
  left?: string
  right?: string
  up?: string
  down?: string
}
export interface ThumbButton {
  /** The key it holds down, by `KeyboardEvent.code`. */
  code: string
  icon: IconName
  label: string
  tone?: IconProps['tone']
  /** The one used most: larger, and where the thumb rests. At most one. */
  big?: boolean
}

/** How far the stick goes, in pixels. */
const REACH = 46

/** The stick comes up under the thumb, anywhere in the lower left of the screen. */
const Stick = ({ way }: { way: Way }) => {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const knob = useRef<HTMLElement>(null)
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const down = useRef(new Set<string>())
  const hold = (want: Array<string | undefined>) => {
    const next = new Set(want.filter((c): c is string => c !== undefined))
    for (const c of down.current) {
      if (!next.has(c)) {
        release(c)
      }
    }
    for (const c of next) {
      if (!down.current.has(c)) {
        press(c)
      }
    }
    down.current = next
  }
  const move = (e: PointerEvent) => {
    const f = from.current
    if (!f || f.id !== e.pointerId) {
      return
    }
    const [dx, dy] = [e.clientX - f.x, e.clientY - f.y]
    const far = Math.hypot(dx, dy)
    const short = far > REACH ? REACH / far : 1
    if (knob.current) {
      knob.current.style.transform = `translate(${dx * short}px, ${dy * short}px)`
    }
    // Eight ways, with a rest in the middle.
    const on = far > 13
    const [x, y] = on ? [dx / far, dy / far] : [0, 0]
    hold([
      x < -0.38 ? way.left : x > 0.38 ? way.right : undefined,
      y < -0.38 ? way.up : y > 0.38 ? way.down : undefined,
    ])
  }
  const end = (e: PointerEvent) => {
    if (from.current?.id === e.pointerId) {
      from.current = null
      hold([])
      setAt(null)
    }
  }
  useEffect(() => {
    const all = down.current
    return () => all.forEach(release)
  }, [])
  return (
    <div
      className="thumb-zone"
      onPointerDown={(e) => {
        if (from.current) {
          return
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        const box = e.currentTarget.getBoundingClientRect()
        setAt({ x: e.clientX - box.left, y: e.clientY - box.top })
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="thumb-stick" data-held={!!at} style={at ? { left: at.x, top: at.y, bottom: 'auto' } : undefined}>
        <i ref={at ? knob : undefined} key={at ? 'held' : 'rest'} />
      </div>
    </div>
  )
}

const Button = ({ it }: { it: ThumbButton }) => {
  const [on, setOn] = useState(false)
  const now = useRef<string | null>(null)
  const letGo = () => {
    if (now.current !== null) {
      release(now.current)
      now.current = null
      setOn(false)
    }
  }
  useEffect(
    () => () => {
      if (now.current !== null) {
        release(now.current)
      }
    },
    [],
  )
  return (
    <button
      type="button"
      className="thumb-button"
      data-big={it.big}
      data-held={on}
      aria-label={it.label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        letGo()
        now.current = it.code
        press(it.code)
        setOn(true)
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
    >
      <Icon n={it.icon} tone={it.tone} size={it.big ? 34 : 26} move="none" />
      <span>{it.label}</span>
    </button>
  )
}

/** The controls of a game that is played with keys. Nothing at all where there is a mouse. */
export const Thumbs = ({ way, buttons }: { way?: Way | undefined; buttons: Array<ThumbButton> }) =>
  TOUCH ? (
    <div className="thumbs">
      {way && <Stick way={way} />}
      <div className="thumb-buttons">
        {buttons.map((b) => (
          <Button key={b.code} it={b} />
        ))}
      </div>
    </div>
  ) : null

/** For a game that needs a wide screen: asks to turn the phone while it is upright. A tap plays on as it is. */
export const Sideways = () => {
  const [off, setOff] = useState(false)
  return TOUCH && !off ? (
    <button type="button" className="sideways" onClick={() => setOff(true)}>
      <i />
      <b>Turn your phone sideways</b>
      <small>Tap to play upright</small>
    </button>
  ) : null
}
