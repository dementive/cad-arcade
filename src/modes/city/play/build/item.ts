import type { Biome } from '../../biomes/biome'
import type { Look } from './style'

/** Something that was put down: where, how it is turned, how long, how deep, how many floors. `x` runs along it. */
export interface Item {
  id: number
  kind: string
  x: number
  y: number
  z: number
  turn: number
  l: number
  d: number
  h: number
  look: Look
  seed: number
}
/** Something that was drawn by hand: a line on the ground. */
export interface Way {
  id: number
  kind: 'path' | 'wall' | 'fence' | 'hedge' | 'stream'
  pts: Array<number>
  w: number
  h: number
  look: Look
  seed: number
}

/** Sides: 0 looks to -y, 1 to +x, 2 to +y, 3 to -x. */
export interface Door {
  side: number
  u: number
  lamp: boolean
  /** Stones over the grass, so far, to a path that goes by. */ way?: number
}
export interface Arch {
  a: { side: number; u: number }
  b: { side: number; u: number }
  w: number
}

/** What a thing may ask about the place it stands in. Everything in the world's own axes. */
export interface Site {
  ground(x: number, y: number): number
  water(x: number, y: number): number
  /** Is this place inside another building? */
  solid(x: number, y: number, z: number): boolean
  /** Does a path, a wall or a fence run there? */
  taken(x: number, y: number): boolean
  /** The top of other buildings there. */
  over(x: number, y: number): number
  doors: Array<Door>
  arches: Array<Arch>
  biome: Biome
  /** The side from which a bridge goes over to the neighbor. */
  bridge?: number | undefined
  /** Only a picture of it: nothing round it. */
  alone?: boolean
}

export const local = (it: Item, x: number, y: number): [number, number] => {
  const [c, s] = [Math.cos(it.turn), Math.sin(it.turn)]
  const [a, b] = [x - it.x, y - it.y]
  return [a * c + b * s, b * c - a * s]
}
export const global = (it: { x: number; y: number; turn: number }, u: number, v: number): [number, number] => {
  const [c, s] = [Math.cos(it.turn), Math.sin(it.turn)]
  return [it.x + u * c - v * s, it.y + u * s + v * c]
}
