/* Every kind of animal there is, collected from the files of each biome. */
import type { Kind } from '../kind'
import { ALPS } from './alps'
import { AUTUMN } from './autumn'
import { BLOSSOM } from './blossom'
import { COAST } from './coast'
import { DESERT, TUMBLEWEED } from './desert'
import { BURROW, DOWNTOWN, GOOSE, TRASH } from './downtown'
import { GLOW } from './glow'
import { HIGHLAND, SHEEPDOG } from './highland'
import { JUNGLE } from './jungle'
import { REDWOOD } from './redwood'
import { COOP, EGRET, RICE } from './rice'
import { SAVANNA } from './savanna'
import { SWAMP } from './swamp'
import { SWARF } from './swarf'
import { TUNDRA } from './tundra'
import { VOLCANO } from './volcano'

export const KINDS: ReadonlyArray<Kind> = [
  ...DOWNTOWN,
  ...ALPS,
  ...DESERT,
  TUMBLEWEED,
  ...SAVANNA,
  ...JUNGLE,
  ...SWAMP,
  ...COAST,
  ...BLOSSOM,
  ...AUTUMN,
  ...TUNDRA,
  ...VOLCANO,
  ...GLOW,
  ...SWARF,
  ...REDWOOD,
  ...RICE,
  ...HIGHLAND,
]
/** Those that nobody has to find a home for. */
export { BURROW, COOP, EGRET, GOOSE, SHEEPDOG, TRASH, TUMBLEWEED }
