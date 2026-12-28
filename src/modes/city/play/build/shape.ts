/** The size and outline of a house: floors, eaves, gables, and where the roof is over a place. */

import type { Item } from './item'
import { type V3, type Mason } from './mason'

export const STOREY = 0.98
export const EAVE = 0.2
export const GABLE = 0.17

export interface Shape {
  l: number
  d: number
  eave: number
  rise: number
  roof: string
  jut: number
  pitch: number
}
export const shapeOf = (it: Pick<Item, 'l' | 'd' | 'h' | 'look' | 'seed'>): Shape => {
  const { roof, top, wall } = it.look
  const k =
    { gable: 0.92, steep: 1.5, half: 1.05, hip: 0.86, flat: 0 }[roof] * (top === 'thatch' && roof !== 'flat' ? 1.12 : 1)
  const jut = wall === 'timber' && it.h > 1 ? 0.09 : 0
  const d = it.d + jut * 2
  return { l: it.l, d: it.d, eave: it.h * STOREY, rise: (d / 2) * k, roof, jut, pitch: k }
}
/** How high its roof is over a place in its own axes, or nothing. */
export const roofOver = (s: Shape, x: number, y: number, eaves = true) => {
  const o = eaves ? EAVE * 0.8 : 0
  const [hl, hd] = [s.l / 2 + s.jut, s.d / 2 + s.jut]
  if (Math.abs(x) > hl + o || Math.abs(y) > hd + o) return -Infinity
  if (s.roof === 'flat') return Math.abs(x) > hl || Math.abs(y) > hd ? -Infinity : s.eave + 0.06
  let z = (hd - Math.abs(y)) * s.pitch
  if (s.roof === 'hip') z = Math.min(z, (hl - Math.abs(x)) * s.pitch * 1.1)
  if (s.roof === 'half') z = Math.min(z, s.rise * 0.58 + (hl - Math.abs(x)) * s.pitch * 1.15)
  return s.eave + z
}

export const FRAMES: Array<[V3, V3]> = [
  [
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [-1, 0, 0],
  ],
  [
    [-1, 0, 0],
    [0, -1, 0],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
  ],
]
export const UP: V3 = [0, 0, 1]

/** Into the axes of one of the walls: along it to the right, into it, up. */
export const onSide = (k: Mason, side: number, half: number, fn: () => void) => {
  const [a, b] = FRAMES[side]
  k.on([-b[0] * half, -b[1] * half, 0], a, b, UP, fn)
}
