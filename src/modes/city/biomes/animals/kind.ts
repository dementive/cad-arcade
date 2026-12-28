/* What a kind of animal is: where it lives, what it can do and how it is made. */
import type { Biome } from '../biome'
import type { Clay } from './clay'
import type { HabitName } from './habits'
import type { IconName, Tone } from '../../../../core/icons'

/** Where a kind lives within its biome. */
type Home = 'open' | 'wood' | 'cliff' | 'shore' | 'water' | 'tree' | 'street' | 'sky' | 'cave' | 'hill'
/** What an animal can be doing. */
export type Act =
  | 'stand'
  | 'look'
  | 'eat'
  | 'drink'
  | 'sit'
  | 'lie'
  | 'sleep'
  | 'tall'
  | 'wash'
  | 'call'
  | 'go'
  | 'play'
  | 'hunt'
  | 'hide'
  | 'climb'
  | 'wallow'
  | 'rummage'

export interface Kind {
  id: string
  biome: Biome
  /** Other biomes it is at home in, where they have nothing better. */
  also?: ReadonlyArray<Biome>
  home: Home
  shape: (c: Clay) => void
  /** The first of them looks different: antlers, or a comb. */
  first?: (c: Clay) => void
  /** Each one's paint is multiplied by one of these. */
  coats?: ReadonlyArray<string>
  size?: number
  many: readonly [number, number]
  /** How many of them are young. */
  young?: number
  /** The chance that it is there at all. */
  rare?: number
  /** Units a second. A person walks at about 0.3. */
  walk: number
  run: number
  /** How far one whole step takes it, walking. */
  stride: number
  how?: 'walk' | 'hop' | 'crawl' | 'swim' | 'dive' | 'fly' | 'roll' | 'waddle' | 'slither' | 'still'
  /** How far from the middle of its place it ever goes, and how far apart two of them like to be, in body lengths. */
  room: number
  apart?: number
  awake?: 'day' | 'night' | 'always'
  /** What it does when it does not go anywhere, and how often. */
  likes: Partial<Record<Act, number>>
  /** How near you can come before it runs. */
  shy?: number
  /** Where it hides, and where it is while it is not awake: in a hole in the ground, a trash can or the leaves. */
  den?: 'burrow' | 'trash' | 'crown' | 'coop'
  /** It does not mind wet feet. */
  wades?: boolean
  /** And gets on well enough where there is no water at all. */
  dry?: boolean
  /** They go in line behind the first one. */
  line?: boolean
  /** How far neck and nose go down to feed, if not all the way to the ground. */
  eat?: readonly [number, number]
  /** It goes in curves and never turns on the spot. */
  glides?: boolean
  /** It likes the edge of things: walls and brinks do not bother it. */
  steep?: boolean
  /** Rain and snow are just weather. */
  hardy?: boolean
  /** Something only this one does: see habits.ts. */
  habit?: HabitName
  /** Whoever always comes along with it: another kind, on the same ground. */
  pal?: 'egret' | 'sheepdog'
  /** How often it goes somewhere: seconds between two trips of the group. */
  trips?: readonly [number, number]
  card: { icon: IconName; tone?: Tone; name: string; sub: string; lines: ReadonlyArray<string> }
}
