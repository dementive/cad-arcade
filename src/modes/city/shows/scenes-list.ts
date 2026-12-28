import type { Biome } from '../biomes/biome'
import type { Scene } from './scenes-kit'
import { COUNTRY_A } from './scenes-country'
import { COUNTRY_B } from './scenes-country2'
import { COUNTRY_C } from './scenes-country3'
import { dogWalker, hotDog, sailor, soapbox } from './scenes-fun'
import { buskers, painter } from './scenes-music'
import { kite, playground } from './scenes-play'
import { picnic, yoga } from './scenes-park'
import { balloonSeller, bookMarket, flowerStall } from './scenes-stalls'
import { chess, iceCream } from './scenes-street'
import { chipTruck } from './scenes-truck'
import { brokenCar, filmCrew, gardener, laundry, stargazers, surveyor } from './scenes-work'

/** Best first: the roomiest and best places go to the first ones. */
export const SCENES: Array<Scene> = [
  chipTruck,
  buskers,
  painter,
  picnic,
  playground,
  filmCrew,
  iceCream,
  kite,
  chess,
  gardener,
  bookMarket,
  yoga,
  stargazers,
  brokenCar,
  flowerStall,
  balloonSeller,
  laundry,
  surveyor,
  hotDog,
  soapbox,
  dogWalker,
  sailor,
]

/** The lands that only their own scenes stand in. */
export const HARSH: Array<Biome> = ['desert', 'jungle', 'swamp', 'volcano', 'glow', 'rice', 'tundra', 'swarf']
/** What belongs to one country only, best first. */
export const COUNTRY: Array<Scene> = [...COUNTRY_A, ...COUNTRY_B, ...COUNTRY_C]
