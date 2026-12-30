/* The words bridges are described in: a span to cross, what goes over it, what its legs stand on and how a kind is built. */
import type { Biome } from '../biomes/biome'
import type { Rng } from '../streets/grid'
import type { Matrix4 } from 'three'
import type { Model } from './model'
import type { IconName, Tone } from '../../../core/icons'

/** What goes over it. */
export type Load = 'feet' | 'road' | 'rail' | 'water'
/** What a leg stands on: `rock` is the part itself, straight under the deck or beside it. */
export type On = 'ground' | 'water' | 'wall'
export interface Foot {
  x: number
  y: number
  z: number
  on: On
  /** How thick the leg is, its thinner way. */ wide?: number | undefined
}

/** A place where a bridge goes, seen from its own start: x along it, y to the left, z up from the deck at its ends. */
export interface Span {
  long: number
  /** From the middle to the outside of the deck. */
  half: number
  /** From the middle to the curb, where there is a road with pavements beside it. */
  road: number
  /** How far down the lowest ground or the water is. */
  deep: number
  load: Load
  biome: Biome
  /** There is water under the middle of it, this far down. */
  water: number | null
  /** The real width of the gap, as a drawing says it. */
  size: string
  rng: Rng
  /** How far the wall is from each end at a depth, or null where there is none to lean on. */
  wall: (end: 0 | 1, z: number) => number | null
  /** The height of the ground, or of the water with its bed, under a place. */
  down: (x: number, y: number) => { z: number; on: On; bed?: number | undefined }
  /** The rails are there already. */
  laid?: boolean | undefined
}

/** Where legs could go: for each way of doing it, how far along. Two legs side by side, or one pier as wide as the deck. */
interface Legs {
  ways: Array<Array<number>>
  pair: boolean
  wide: number
  deep?: number | undefined
}

/** How a part moves: about an axis through a point, or along a line, `far` at most. `round`: it was turned about z first. */
export interface Move {
  how: 'tip' | 'turn' | 'slide' | 'sway' | 'needle' | 'gate'
  at: [number, number, number]
  far: number
  round?: number | undefined
}

/** What a kind gets to draw with. */
export interface Works {
  /** What stands still. */
  still: Model
  /** Another part that moves by itself, or several of the same. */
  part: (...moves: Array<Move>) => Model
  /** A light on the way: it also lights the ground. */
  light: (x: number, y: number, z: number, wide?: number) => void
  /** Leaves, from the kit. */
  leaf: (x: number, y: number, z: number, r: number, color?: string) => void
  /** Says that a leg ends here. For the test. */
  leg: (x: number, y: number, z: number, on: On, wide?: number) => void
  /** The ways along that the legs got. */
  at: Array<number>
}

export interface Kind {
  id: string
  icon: IconName
  tone?: Tone | undefined
  /** What it is called on this part. The first one with this look gets the first name. */
  names: Array<string>
  loads: Array<Load>
  long: [number, number]
  deep: [number, number]
  /** Only over water, or only where there is none. */
  wet?: boolean | undefined
  /** Opens for boats. */
  opens?: boolean | undefined
  /** How much it belongs in each kind of country. What is not named gets `else`. */
  home: Partial<Record<Biome | 'else', number>>
  /** The height of the deck, `t` from 0 to 1 along it. */
  rise: (t: number, s: Pick<Span, 'long' | 'deep' | 'load'>) => number
  legs?: ((s: Span) => Legs) | undefined
  /** Without a wall at both ends this deep it cannot be built. */
  walls?: ((s: Span) => number) | undefined
  /** It can stand on pillars where there are no walls to rest on: the arch without them is just one more way. */
  piered?: boolean | undefined
  /** Something stands on the ground this far beyond each end, level with the deck: there has to be ground there. */
  bank?: number | undefined
  draw: (w: Works, s: Span, z: (x: number) => number) => void
}

/** Something that crosses something, somewhere on the part. */
export interface Bridge {
  id: number
  kind: string
  name: string
  icon: IconName
  tone?: Tone | undefined
  load: Load
  /** The deck at its two ends, and its size. */
  a: [number, number, number]
  b: [number, number, number]
  long: number
  half: number
  road: number
  deep: number
  top: number
  biome: Biome
  /** From its own measure to the world's. */
  place: Matrix4
  /** The height of the deck, as far along as that. */
  z: (x: number) => number
  still: Model
  moving: Array<{ model: Model; moves: Array<Move> }>
  legs: Array<Foot>
  /** Where it opens, for whoever has to wait: from and to, along it. */
  gap: [number, number] | null
  /** The boat it opens for: from where to where across it, how far along the bridge she goes through, and how deep the water lies. */
  sail?: { from: number; to: number; lane: number; water: number } | undefined
  /** The street it carries, and how far along that it starts. */
  street?: { edge: number; from: number } | undefined
  /** The way over it on foot: see `mapper.ts`. */
  rails: Array<number>
}
