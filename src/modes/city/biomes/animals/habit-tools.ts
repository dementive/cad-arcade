/* Small helpers the habits share: angles, walking straight to a place and finding open water. */
import type { Being, Herd } from './mind'
import { SHALLOW, WATER, type Yard } from './terrain'

export const TAU = Math.PI * 2
export const wrap = (a: number) => {
  a = (a + Math.PI) % TAU
  return (a < 0 ? a + TAU : a) - Math.PI
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** Straight there, whatever is in the way: up to a trunk, or through a door. */
export const straight = (h: Herd, b: Being, x: number, y: number, slow = 1) => {
  const [u, v] = [b.x, b.y]
  h.set(
    b,
    h.lay((t) => [u + (x - u) * t, v + (y - v) * t, 0], 8),
    { slow },
  )
}
/** The nearest open water. */
export const pool = (yard: Yard, b: { x: number; y: number }, far: number, deep = false): [number, number] | null => {
  for (let d = 0.2; d < far; d += 0.2) {
    for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + d * 3
      const [x, y] = [b.x + Math.cos(a) * d, b.y + Math.sin(a) * d]
      const s = yard.t.is(x, y)
      if (s === WATER || (!deep && s === SHALLOW)) {
        return [x, y]
      }
    }
  }
  return null
}
