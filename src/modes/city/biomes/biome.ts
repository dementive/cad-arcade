import type { Kit } from '../render/kit'
import type { Rng } from '../streets/grid'

/*
 * What the four builders of the biomes share. The rules that turn a part into biomes live in `map.ts`,
 * the models in `kits/<biome>.ts`, the animals in `../world/wildlife.ts`, and what flies and falls in `../sky/`.
 */
export const BIOMES = [
  'downtown',
  'alps',
  'desert',
  'savanna',
  'jungle',
  'swamp',
  'coast',
  'blossom',
  'autumn',
  'tundra',
  'volcano',
  'glow',
  'swarf',
  'redwood',
  'rice',
  'highland',
] as const
export type Biome = (typeof BIOMES)[number]

/** One connected region of a biome. Lengths in play units. */
export interface Zone {
  id: number
  biome: Biome
  /** The spot with the most room round it, that room, and the height of the ground there. */
  x: number
  y: number
  z: number
  r: number
  area: number
}

export interface BiomeMap {
  zones: Array<Zone>
  /** The biome at a place, also over water, walls and air: what flies there and what falls there. */
  at: (x: number, y: number, z: number) => Biome
  /** The two biomes that mix at a place, and how much of the second (0 to 0.5). */
  mix: (x: number, y: number, z: number) => [Biome, Biome, number]
}

/** Where a model may stand. */
export type Ground = 'flat' | 'slope' | 'cliff' | 'shore' | 'water' | 'under'

/** One model: a shape you can tell from all the others. */
export interface Thing {
  name: string
  /** Room it needs round its middle, and how tall it is. Play units; a person is about 0.36 tall. */
  r: number
  h: number
  on: Ground
  /** How often it comes, next to the others in its list. */
  weight: number
  /** At most this many in one zone. Big things are rare things. */
  most?: number | undefined
  put: (kit: Kit, x: number, y: number, z: number, angle: number, scale: number, rng: Rng) => void
}

/** Everything a biome is made of. Built and loaded only when the part has that biome. */
export interface BiomeKit {
  biome: Biome
  trees: Array<Thing>
  plants: Array<Thing>
  rocks: Array<Thing>
  /** Fences, lamps, benches, signs, stalls: what stands along its roads. */
  props: Array<Thing>
  houses: Array<Thing>
  /** One of a kind, seen from far off, with a view of their own in Places. */
  wonders: Array<Thing>
}
