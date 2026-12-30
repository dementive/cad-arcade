// Keyboard state for the games: which keys are held, and one-shot presses.
import { useEffect, useMemo } from 'react'

/** Keys held right now, by `KeyboardEvent.code` ('KeyW', 'ArrowUp', 'Space'), plus one-shot presses. */
export class Keys {
  private readonly held = new Set<string>()
  private readonly pressed = new Set<string>()
  down = (...codes: Array<string>) => codes.some((code) => this.held.has(code))
  /** True once per press; reading it clears it. */
  hit = (code: string) => this.pressed.delete(code)
  /** -1 left, 1 right. */
  x = () => (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0)
  /** 1 forward, -1 back. */
  y = () => (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0)
  onDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey) {
      return
    }
    if (e.code.startsWith('Arrow') || e.code === 'Space') {
      e.preventDefault()
    }
    if (!e.repeat) {
      this.pressed.add(e.code)
    }
    this.held.add(e.code)
  }
  onUp = (e: KeyboardEvent) => void this.held.delete(e.code)
  clear = () => {
    this.held.clear()
    this.pressed.clear()
  }
}

export const useKeys = () => {
  const keys = useMemo(() => new Keys(), [])
  useEffect(() => {
    window.addEventListener('keydown', keys.onDown)
    window.addEventListener('keyup', keys.onUp)
    window.addEventListener('blur', keys.clear)
    return () => {
      window.removeEventListener('keydown', keys.onDown)
      window.removeEventListener('keyup', keys.onUp)
      window.removeEventListener('blur', keys.clear)
    }
  }, [keys])
  return keys
}
