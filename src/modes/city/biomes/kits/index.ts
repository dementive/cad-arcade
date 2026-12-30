import type { Biome } from '../biome'
import type { Pack } from './parts'

/*
 * The models of every biome, each in a file of its own that is fetched only when a part has that biome: `yield` the promise while the city is planned.
 * A pack holds the models that stand still (`kit`, see `BiomeKit`), and what the traffic, the boats and the people there look like.
 */
const FILES: Record<Biome, () => Promise<{ default: Pack }>> = {
  alps: () => import('./alps'),
  desert: () => import('./desert'),
  jungle: () => import('./jungle'),
  savanna: () => import('./savanna'),
  swamp: () => import('./swamp'),
  coast: () => import('./coast'),
  blossom: () => import('./blossom'),
  autumn: () => import('./autumn'),
  tundra: () => import('./tundra'),
  redwood: () => import('./redwood'),
  rice: () => import('./rice'),
  highland: () => import('./highland'),
  downtown: () => import('./downtown'),
  volcano: () => import('./volcano'),
  glow: () => import('./glow'),
  swarf: () => import('./swarf'),
}

const have = new Map<Biome, Pack>()
export const load = async (b: Biome): Promise<Pack> => {
  const got = have.get(b)
  if (got) {
    return got
  }
  const pack = (await FILES[b]()).default
  have.set(b, pack)
  return pack
}
/** One that has been loaded, for code that cannot wait. */
export const pack = (b: Biome) => have.get(b)
export type { Clothes, Model, Pack, Ride } from './parts'
