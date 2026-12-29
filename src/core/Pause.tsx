// Pausing is the same in every game: the button left of the sound button, or Escape; again to go on.
import { useEffect, useRef } from 'react'
import { Icon } from './icons'

const now: { toggle: (() => void) | null } = { toggle: null }
/** For the app, before Escape means leaving. True when a game took it. */
export const escapePauses = () => {
  now.toggle?.()
  return !!now.toggle
}

/** The game's pause button, while it is `on`. Escape does the same as a click. */
export const PauseButton = ({ on, paused, toggle }: { on: boolean; paused: boolean; toggle: () => void }) => {
  const latest = useRef(toggle)
  latest.current = toggle
  useEffect(() => {
    if (!on) return
    const mine = () => latest.current()
    now.toggle = mine
    return () => {
      if (now.toggle === mine) now.toggle = null
    }
  }, [on])
  if (!on) return null
  return (
    <button
      className="pause-button"
      onClick={toggle}
      title={paused ? 'Resume (Esc)' : 'Pause (Esc)'}
      aria-label={paused ? 'Resume' : 'Pause'}
    >
      <Icon n={paused ? 'play' : 'pause'} tone="sky" size={22} />
    </button>
  )
}
