import type { Biome } from '../../biomes/biome'
import { hash } from './mason'

/** How people build where: what the walls are of, what lies on the roof, and what colors they have in the shed. */

export const WALLS = ['timber', 'plaster', 'stone', 'brick', 'plank', 'log'] as const
type Wall = (typeof WALLS)[number]
export const TOPS = ['tile', 'thatch', 'slate', 'copper', 'shingle'] as const
export type Top = (typeof TOPS)[number]
export const ROOFS = ['gable', 'half', 'hip', 'steep', 'flat'] as const
type Roof = (typeof ROOFS)[number]

export interface Look {
  wall: Wall
  top: Top
  roof: Roof
  tint: number
  hue: number
}

/** Plaster and paint, warm ones first. */
export const PLASTERS = [
  '#e9dcc0',
  '#e6c48d',
  '#dba070',
  '#d98a72',
  '#e8d5cf',
  '#c9d3b8',
  '#a9c0c4',
  '#efe8dc',
  '#d9b25f',
  '#c5705a',
]
const STONES = ['#a39a88', '#b3a78e', '#8f9190', '#b99f7c', '#9c8878']
const BRICKS = ['#a5533a', '#b5664a', '#94503f', '#b97b56']
const BOARDS = ['#8d6a48', '#a3805a', '#6f5a48', '#9a4a38', '#54708a', '#7d8f6a']
const LOGS = ['#8a633f', '#7a5638', '#9b7750']
export const wallColor = (l: Look) => {
  const list = { timber: PLASTERS, plaster: PLASTERS, stone: STONES, brick: BRICKS, plank: BOARDS, log: LOGS }[l.wall]
  return list[l.tint % list.length]!
}
const TOPC: Record<Top, Array<string>> = {
  tile: ['#b4573a', '#a24a36', '#c97f4a', '#8f4a3c', '#cf9a58', '#a8623f', '#7d4038'],
  thatch: ['#b99a58', '#a98a4c', '#98804f'],
  slate: ['#5c6672', '#6a6f78', '#55606a', '#6d6470', '#5a6f6c'],
  copper: ['#8a6248', '#7d6a52'],
  shingle: ['#7a6048', '#8b6c4e', '#6b5a4c', '#94795a', '#5d5148'],
}
export const topColor = (l: Look) => {
  const list = TOPC[l.top]
  return list[l.hue % list.length]!
}
export const TRIMS = ['#efe6d2', '#5b4331', '#f2ece0', '#3f5a52', '#7a3b2e', '#e3cf9f']
export const DOORS = ['#2f6b66', '#9c3a2c', '#345a86', '#c08a2e', '#5a7a3e', '#6d3f5e', '#c4562f', '#2c4a4a']
export const BEAMS = ['#5a4230', '#6b4c34', '#4a3a2e', '#7b5a3c']
export const FLOWERS = ['#e2554a', '#f0a03c', '#f4d35e', '#d86fa4', '#f3f0ea', '#a47bd1', '#ff7f6b']
const GREENS = ['#4f7a35', '#5d8a3c', '#446b30', '#6b9445']

/** What stands in which country, the usual first. */
const HOUSES: Record<
  Biome,
  { walls: Array<Wall>; tops: Array<Top>; roofs: Array<Roof>; green: Array<string>; snow: number }
> = {
  downtown: {
    walls: ['timber', 'plaster', 'stone', 'timber', 'brick'],
    tops: ['tile', 'tile', 'slate', 'thatch'],
    roofs: ['gable', 'gable', 'half', 'steep'],
    green: GREENS,
    snow: 0,
  },
  alps: {
    walls: ['log', 'plank', 'stone', 'timber'],
    tops: ['shingle', 'slate', 'shingle'],
    roofs: ['gable', 'half', 'gable'],
    green: ['#3f6a3c', '#4c7440'],
    snow: 1,
  },
  desert: {
    walls: ['plaster', 'stone', 'plaster', 'brick', 'plank'],
    tops: ['tile', 'thatch', 'tile', 'copper'],
    roofs: ['flat', 'gable', 'hip', 'gable', 'half'],
    green: ['#7d8f4a', '#6b8048'],
    snow: 0,
  },
  savanna: {
    walls: ['plaster', 'plank', 'stone'],
    tops: ['thatch', 'thatch', 'tile'],
    roofs: ['hip', 'gable', 'half'],
    green: ['#8a9a45', '#758a3c'],
    snow: 0,
  },
  jungle: {
    walls: ['plank', 'log', 'plaster'],
    tops: ['thatch', 'shingle', 'thatch'],
    roofs: ['steep', 'hip', 'gable'],
    green: ['#2f7a3a', '#3b8a3c', '#2a6a38'],
    snow: 0,
  },
  swamp: {
    walls: ['plank', 'log', 'plank'],
    tops: ['shingle', 'thatch', 'copper'],
    roofs: ['gable', 'steep'],
    green: ['#5a7a40', '#4c6b3c'],
    snow: 0,
  },
  coast: {
    walls: ['plaster', 'plank', 'stone'],
    tops: ['tile', 'slate', 'tile'],
    roofs: ['gable', 'hip', 'flat'],
    green: ['#5f8a48', '#6b9a50'],
    snow: 0,
  },
  blossom: {
    walls: ['timber', 'plaster', 'timber'],
    tops: ['slate', 'tile', 'copper'],
    roofs: ['hip', 'gable', 'half'],
    green: ['#5d8a3c', '#74a048'],
    snow: 0,
  },
  autumn: {
    walls: ['timber', 'brick', 'stone', 'timber'],
    tops: ['tile', 'shingle', 'slate'],
    roofs: ['gable', 'steep', 'half'],
    green: ['#a8622c', '#c07a2e', '#8a5a2c', '#7a7a34'],
    snow: 0,
  },
  tundra: {
    walls: ['plank', 'log', 'plank'],
    tops: ['shingle', 'slate', 'copper'],
    roofs: ['gable', 'steep'],
    green: ['#567a50', '#4a6b4a'],
    snow: 1,
  },
  redwood: {
    walls: ['log', 'timber', 'plank'],
    tops: ['shingle', 'shingle', 'copper'],
    roofs: ['steep', 'gable', 'half'],
    green: ['#3f6b34', '#4c7a3a'],
    snow: 0,
  },
  rice: {
    walls: ['plaster', 'timber', 'plank'],
    tops: ['slate', 'thatch', 'tile'],
    roofs: ['hip', 'gable'],
    green: ['#6fa03c', '#5d8f38'],
    snow: 0,
  },
  highland: {
    walls: ['stone', 'stone', 'plaster'],
    tops: ['slate', 'thatch', 'slate'],
    roofs: ['gable', 'gable', 'steep'],
    green: ['#6b7a48', '#5a6f42'],
    snow: 0,
  },
  volcano: {
    walls: ['stone', 'brick', 'stone', 'plaster'],
    tops: ['slate', 'copper', 'tile'],
    roofs: ['steep', 'gable', 'flat'],
    green: ['#6a6f40', '#55603a'],
    snow: 0,
  },
  glow: {
    walls: ['stone', 'plaster', 'plank', 'timber'],
    tops: ['copper', 'slate', 'shingle'],
    roofs: ['steep', 'half'],
    green: ['#3a8f86', '#4a7fa8', '#6a5fb0'],
    snow: 0,
  },
  swarf: {
    walls: ['brick', 'plank', 'stone'],
    tops: ['copper', 'slate', 'copper'],
    roofs: ['gable', 'steep', 'hip'],
    green: ['#8a7f4a', '#7a8a5a'],
    snow: 0,
  },
}
export const country = (b: Biome) => HOUSES[b]
/** A house as they build it there, one of many. */
export const lookFor = (b: Biome, seed: number): Look => {
  // Now and then somebody has moved here and builds as at home.
  const h =
    hash(seed, 6) < 0.14
      ? HOUSES[(['downtown', 'autumn', 'coast', 'highland', 'blossom'] as const)[Math.floor(hash(seed, 7) * 5)]!]
      : HOUSES[b]
  const pick = <T>(l: ReadonlyArray<T>, k: number) => l[Math.floor(hash(seed, k) * l.length)]!
  return {
    wall: pick(h.walls, 1),
    top: pick(h.tops, 2),
    roof: pick(h.roofs, 3),
    tint: Math.floor(hash(seed, 4) ** 1.4 * 10),
    hue: Math.floor(hash(seed, 5) * 35),
  }
}
