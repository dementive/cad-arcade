/*
 * Every building family. A quarter picks a palette of two or three quiet wall colours, one kind of roof and one accent,
 * so a district reads as one thing from afar; what varies inside it is the silhouette.
 */
import { or } from '../../../core/must'
import type { Biome } from '../biomes/biome'
import { PINE } from '../ground/flora'
import type { Rng } from '../streets/grid'
import {
  BLOCKS,
  GREENS,
  type Kit,
  type Style,
  lamp,
  MATTE,
  METAL,
  PLANKS,
  RIBS,
  SLATES,
  SMOOTH,
  SOLAR,
  STRIPES,
} from '../render/kit'
const PASTEL = ['#d9b67c', '#cf9a62', '#d6ae7c', '#dcc596', '#bd7850', '#cc8e66', '#d8bd8a']
const WHITEWASH = ['#f1ece2', '#ebe4d6', '#f4f0e8', '#e8e2d4']
export const ROOFS = ['#a8482b', '#9c4027', '#b4552e', '#93432c']
export const TOWERS = [
  '#4f7f9c',
  '#6f93a6',
  '#3f6470',
  '#8a7a62',
  '#4a6f8c',
  '#7d6f5e',
  '#5c8a86',
  '#a8885c',
  '#2f4652',
  '#8fa3ab',
  '#9a7048',
  '#3f5a52',
]
export const LEAVES = ['#47741f', '#558427', '#3d6b24', '#64902c', '#35602c', '#6f9232']
const AUTUMN = ['#b0703a', '#b98c3c', '#9d5a30']
export const NEON = ['#ff3d81', '#26e0ff', '#ffb01f', '#8dff4a', '#b86bff', '#ff5b3a']
type Make = 'gable' | 'hip' | 'flat' | 'terrace' | 'barn' | 'shed'
interface Look {
  walls: Array<string>
  roofs: Array<string>
  /** Wall material for the facade shader, times ten. */
  mat: number
  accents: Array<string>
  makes: Array<Make>
  trees: Array<'leaf' | 'oak' | 'poplar' | 'fir' | 'palm'>
  /** Share of flat-roofed white-cube houses. */
  flat: number
}
/** Every quarter of the city was built by different people. */
const LOOKS: Array<Look> = [
  // Old town: ochre plaster under red tiles.
  {
    walls: PASTEL,
    roofs: ROOFS,
    mat: 1,
    accents: ['#8c3f33', '#3f5f56'],
    makes: ['gable', 'gable', 'hip', 'terrace'],
    trees: ['leaf', 'poplar', 'oak'],
    flat: 0,
  },
  // Whitewash by the sea.
  {
    walls: WHITEWASH,
    roofs: ['#2f6f9e', '#3f80ab'],
    mat: 1,
    accents: ['#3f6f90', '#54849c'],
    makes: ['flat', 'flat', 'shed'],
    trees: ['palm', 'leaf', 'poplar'],
    flat: 0.7,
  },
  // Brick terraces and slate.
  {
    walls: ['#9a5a46', '#8b5040', '#a56a50', '#b08a6c'],
    roofs: ['#4d5966', '#57636f', '#454f5a'],
    mat: 2,
    accents: ['#27474e', '#6b2f2a'],
    makes: ['terrace', 'gable', 'terrace', 'barn'],
    trees: ['oak', 'leaf'],
    flat: 0,
  },
  // Painted rows by the harbour.
  {
    walls: ['#a85f4c', '#c79c58', '#6f8c86', '#bf9a8c', '#7a90a2', '#ddd4be', '#ddd4be'],
    roofs: ['#5b4b46', '#4f4644', '#665650'],
    mat: 6,
    accents: ['#f0ece2', '#31424e'],
    makes: ['gable', 'gable', 'barn'],
    trees: ['leaf', 'fir'],
    flat: 0,
  },
  // Garden suburb: pale boards, porches.
  {
    walls: ['#cfc6a8', '#a9b59a', '#9fb3b4', '#cdb98e'],
    roofs: ['#4f6152', '#4b5f5c', '#6a5a48'],
    mat: 6,
    accents: ['#5a6f5c', '#7a4a3c'],
    makes: ['hip', 'gable', 'hip', 'barn'],
    trees: ['oak', 'oak', 'fir', 'leaf'],
    flat: 0,
  },
  // Sandstone.
  {
    walls: ['#cfa868', '#c0965a', '#d6b478'],
    roofs: ['#a8713e', '#b5824a'],
    mat: 3,
    accents: ['#6d4a30', '#33676b'],
    makes: ['flat', 'flat', 'hip'],
    trees: ['palm', 'poplar', 'palm'],
    flat: 0.6,
  },
  // New build: white, timber, green roofs.
  {
    walls: ['#d8d8d0', '#8d9ba0', '#a8855a', '#6c7a80'],
    roofs: ['#4f5c66', '#5f7a48'],
    mat: 1,
    accents: ['#c3673c', '#3f5560'],
    makes: ['shed', 'flat', 'shed', 'gable'],
    trees: ['leaf', 'poplar'],
    flat: 0.25,
  },
]
let now = LOOKS[0]!
/** Copper and lead: too shiny and a spire looks like a hole. */
export const ROOF: Style = [0, 0, 0.6, 0.2]
export const TRIM = '#ddd6c8'
/** Facade: kind of window, wall material, storey, bay, share lit. */
export const face = (
  type: number,
  mat: number,
  floor = 0.42,
  bay = 0.32,
  share = 0.5,
): [number, number, number, number] => [type + mat * 10, floor, bay, share]
/** A plain painted or stone box: no windows. */
const jumble = (x: number, y: number, z: number, s: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453
  return h - Math.floor(h)
}
/** Which quarter is this? Uneven patches about 40 mm across, the same for every building in them. */
export const quarter = (x: number, y: number, z: number, seed = 0, among?: Array<keyof typeof DISTRICTS>, c = 41) => {
  const [i, j, k] = [Math.floor(x / c), Math.floor(y / c), Math.floor(z / c)]
  let best = Infinity
  let pick = 0
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      for (let d = -1; d <= 1; d++) {
        const [u, v, w] = [i + a, j + b, k + d]
        const q = (u + jumble(u, v, w, 1)) * c - x
        const r = (v + jumble(u, v, w, 2)) * c - y
        const t = (w + jumble(u, v, w, 3)) * c - z
        const m = q * q + r * r + t * t
        if (m < best) {
          best = m
          pick = jumble(u, v, w, 4 + (seed % 97))
        }
      }
    }
  }
  if (among) {
    district(among[Math.floor(pick * among.length * 0.9999)]!)
    return
  }
  // Red roofs are still the most common.
  now = LOOKS[pick < 0.24 ? 0 : 1 + Math.floor(((pick - 0.24) / 0.76) * (LOOKS.length - 1) * 0.9999)]!
}
/** The palettes by name, for whoever would rather choose one than leave it to `quarter`. */
export const DISTRICTS = { old: 0, whitewash: 1, brick: 2, harbour: 3, garden: 4, sandstone: 5, modern: 6 } as const
export const district = (name: keyof typeof DISTRICTS) => void (now = LOOKS[DISTRICTS[name]]!)
const SNOW = ['#eef3f8', '#e6eef5', '#f2f6fa']
const THATCH = ['#c0a058', '#b3924c', '#cbae68']
/** What they build with elsewhere: for rows on brackets and along walls, where the houses of a biome's own do not fit. */
const COUNTRY: Partial<Record<Biome, Look>> = {
  alps: {
    walls: ['#9a6a42', '#86573a', '#e6dfd0', '#a87850'],
    roofs: SNOW,
    mat: 6,
    accents: ['#a83a30', '#3f5f56'],
    makes: ['gable'],
    trees: ['fir'],
    flat: 0,
  },
  tundra: {
    walls: ['#a8483c', '#4f7390', '#cf9f4a', '#56786a', '#e0dccf'],
    roofs: SNOW,
    mat: 6,
    accents: ['#f0ece2', '#31424e'],
    makes: ['gable'],
    trees: ['fir'],
    flat: 0,
  },
  desert: {
    walls: ['#cf9f66', '#c08e58', '#dab37c'],
    roofs: ['#b5824a'],
    mat: 3,
    accents: ['#2f7f86', '#a8472f'],
    makes: ['flat'],
    trees: ['palm'],
    flat: 1,
  },
  savanna: {
    walls: ['#b8794a', '#a8683e', '#c98e58'],
    roofs: THATCH,
    mat: 1,
    accents: ['#7a3426', '#e0c070'],
    makes: ['gable'],
    trees: ['leaf'],
    flat: 0,
  },
  jungle: {
    walls: ['#b89a5c', '#a5854a', '#c7ad70'],
    roofs: THATCH,
    mat: 6,
    accents: ['#3f7a4a', '#c05a3a'],
    makes: ['gable'],
    trees: ['palm'],
    flat: 0,
  },
  swamp: {
    walls: ['#8f8a78', '#7d8478', '#a09a86', '#6f7f7c'],
    roofs: ['#8a5a44', '#75808a', '#6a6f66'],
    mat: 6,
    accents: ['#5a3f30', '#8fa35a'],
    makes: ['gable'],
    trees: ['oak'],
    flat: 0,
  },
  coast: {
    walls: WHITEWASH,
    roofs: ['#2f6f9e', '#3f80ab'],
    mat: 1,
    accents: ['#3f6f90', '#54849c'],
    makes: ['flat'],
    trees: ['palm'],
    flat: 0.7,
  },
  blossom: {
    walls: ['#efe8da', '#e6dcc8', '#d9c6a8'],
    roofs: ['#3b4652', '#45505a', '#4a4550'],
    mat: 6,
    accents: ['#b8465a', '#6a3f34'],
    makes: ['gable'],
    trees: ['leaf'],
    flat: 0,
  },
  autumn: {
    walls: ['#8a5c3a', '#9a6a44', '#7a4e32'],
    roofs: ['#4f6a58', '#7a3f2e', '#5f5248'],
    mat: 6,
    accents: ['#c8702c', '#3f4f3a'],
    makes: ['gable'],
    trees: ['oak'],
    flat: 0,
  },
  volcano: {
    walls: ['#5a5452', '#4b4748', '#6a5f5a'],
    roofs: ['#7a3a2a', '#3f3c3e'],
    mat: 2,
    accents: ['#ff8a3a', '#a8402a'],
    makes: ['gable'],
    trees: ['leaf'],
    flat: 0.3,
  },
  swarf: {
    walls: ['#8b959c', '#79848c', '#a3785a', '#6f7f8a'],
    roofs: ['#8f4f30', '#6a7278', '#a05f38'],
    mat: 6,
    accents: ['#d8a02c', '#2f3f4a'],
    makes: ['shed'],
    trees: ['leaf'],
    flat: 0.2,
  },
  redwood: {
    walls: ['#8a5236', '#9a6040', '#74452e', '#a4714a'],
    roofs: ['#5a4a3a', '#4f5f4a', '#6a5240'],
    mat: 8,
    accents: ['#2f5a42', '#c8a24a'],
    makes: ['gable'],
    trees: ['fir'],
    flat: 0,
  },
  rice: {
    walls: ['#b89a5c', '#e6dcc4', '#8a6a44', '#c7ad70'],
    roofs: ['#a8904e', '#98803f', '#b4562f'],
    mat: 6,
    accents: ['#b8362a', '#d8a83a'],
    makes: ['gable'],
    trees: ['palm', 'leaf'],
    flat: 0,
  },
  highland: {
    walls: ['#8a8882', '#ece8dc', '#7a7974', '#e4dfd2'],
    roofs: ['#565f68', '#626a70', '#4c555e'],
    mat: 7,
    accents: ['#a82a28', '#27405e'],
    makes: ['gable'],
    trees: ['fir'],
    flat: 0,
  },
}
/** The way they build out there. False in town, and where nobody ever built anything. */
export const country = (b: Biome) => {
  const look = COUNTRY[b]
  if (look) {
    now = look
  }
  return !!look
}
export interface Built {
  h: number
  name?: string | undefined
}
type Sort = readonly [
  kind: 'oak' | 'beech' | 'linden' | 'plane' | 'birch' | 'poplar' | 'maple',
  bark: string,
  tall: number,
]
const WIDE: ReadonlyArray<Sort> = [
  ['oak', '#6a5a48', 1.14],
  ['oak', '#6a5a48', 1.14],
  ['beech', '#8b8880', 1.2],
]
const TALL: ReadonlyArray<Sort> = [
  ['poplar', '#6b6050', 1.6],
  ['birch', '#ece8dc', 1.35],
]
const ROUND: ReadonlyArray<Sort> = [
  ['linden', '#6b5e50', 1.2],
  ['plane', '#b9b190', 1.2],
  ['maple', '#5e4d3e', 1.12],
  ['birch', '#ece8dc', 1.3],
]
/** A tree somewhere in the current object's axes. */
export const treeParts = (k: Kit, x: number, y: number, s: number, rng: Rng, conifer = false) => {
  const shape = conifer ? 'fir' : rng.pick(now.trees)
  const turn = rng.range(0, 6)
  const wide = rng.range(0.92, 1.1)
  if (shape === 'fir') {
    k.plant('spruce', x, y, 0, s * 1.45, rng.pick(PINE), { bark: '#5b4636', turn, wide: wide * 1.15 })
  } else if (shape === 'palm') {
    k.plant('coconut', x, y, 0, s * 1.4, rng.pick(['#64863c', '#587c38']), { second: '#a98d58', bark: '#9a8a74', turn })
  } else {
    const [kind, bark, tall] = rng.pick(shape === 'poplar' ? TALL : shape === 'oak' ? WIDE : ROUND)
    k.plant(kind, x, y, 0, s * tall, rng.chance(0.05) ? rng.pick(AUTUMN) : rng.pick(LEAVES), { bark, turn, wide })
  }
}
export const tree = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng, conifer = false) => {
  k.trees.push([x, y, s])
  treeParts(k.at(x, y, z, rng.range(0, 6), rng.next()), 0, 0, s, rng, conifer)
}
/** One that has been pruned, so that a van fits under it: a clear trunk and a tidy crown. */
export const streetTree = (k: Kit, x: number, y: number, z: number, s: number, rng: Rng) => {
  k.trees.push([x, y, s])
  k.at(x, y, z, rng.range(0, 6), rng.next()).put('box', 0, 0, 0, 0.17, 0.17, 0.006, '#6f6455')
  if (rng.chance(now.trees.includes('poplar') ? 0.4 : 0.15)) {
    k.plant('birch', 0, 0, 0, s * 1.55, rng.pick(LEAVES), { bark: '#ddd6c4', wide: 0.9 })
  } else {
    k.plant('street', 0, 0, 0, s * 1.34, rng.pick(LEAVES), { bark: '#6b5e50', wide: rng.range(0.92, 1.1) })
  }
}
/** A street lamp at the current object's origin, leaning over +x. Its light on the ground comes from the glow map. */
export const lampParts = (k: Kit, h = 0.78) => {
  k.put('cyl', 0, 0, 0, 0.05, 0.05, 0.1, '#2f3338')
  k.put('cyl', 0, 0, 0, 0.026, 0.026, h, '#3a3f45')
  k.bar('box', [0, 0, h - 0.01], [0.2, 0, h + 0.035], 0.02, '#3a3f45')
  k.put('box', 0.24, 0, h + 0.022, 0.13, 0.05, 0.022, '#3a3f45')
  k.put('box', 0.245, 0, h + 0.01, 0.1, 0.036, 0.014, '#ffd9a0', lamp(7, 0.05))
}
export const lampPost = (k: Kit, x: number, y: number, z: number, angle: number, rng: Rng, h = 0.78) =>
  lampParts(k.at(x, y, z, angle, rng.next()), h)
// Bits every family shares.

const chimney = (k: Kit, x: number, y: number, z: number, h: number, c = '#8a5a48') => {
  k.put('box', x, y, z, 0.13, 0.1, h, c)
  k.put('box', x, y, z + h, 0.16, 0.13, 0.03, '#b9aa98')
  k.put('cyl', x - 0.03, y, z + h + 0.03, 0.04, 0.04, 0.06, '#a5684c')
  k.put('cyl', x + 0.035, y, z + h + 0.03, 0.04, 0.04, 0.05, '#a5684c')
  // The smoke comes out of this pot and no other place.
  k.fume(x, y, z + h + 0.1, 0.16)
}
const dormer = (k: Kit, x: number, y: number, z: number, wall: string, roof: string) => {
  k.put('house', x, y, z, 0.24, 0.26, 0.2, wall, face(0, 0, 0.3, 0.24, 0.5))
  k.put('roof', x, y, z + 0.2, 0.32, 0.29, 0.12, roof, MATTE, Math.PI / 2)
}
/** A striped or plain awning along the front. */
const awning = (k: Kit, x: number, y: number, z: number, w: number, c: string, striped = true) =>
  k.put('wedge', x, y - 0.1, z, w, 0.2, 0.09, c, striped ? STRIPES : SMOOTH)
const balcony = (k: Kit, x: number, y: number, z: number, w: number, c = '#3a4046') => {
  k.put('box', x, y - 0.065, z, w, 0.13, 0.025, TRIM)
  k.put('box', x, y - 0.125, z + 0.02, w, 0.012, 0.12, c, SMOOTH)
}
const TANK = ['#8a6a4c', '#7c5f46']
export const roofJunk = (k: Kit, z: number, w: number, d: number, rng: Rng) => {
  const roll = rng.next()
  const x = rng.range(-0.24, 0.24) * w
  const y = rng.range(-0.2, 0.24) * d
  // The way up, and one thing people do with a roof.
  k.put('box', x, y, z, 0.26, 0.2, 0.2, '#aba69b')
  if (roll < 0.2) {
    const [a, b] = [or(-x, 0.2), -y * 0.8]
    for (const [i, j] of [
      [-0.1, -0.1],
      [0.1, -0.1],
      [0.1, 0.1],
      [-0.1, 0.1],
    ] as const) {
      k.put('box', a + i, b + j, z, 0.025, 0.025, 0.18, '#4a4038')
    }
    k.put('cyl', a, b, z + 0.17, 0.32, 0.32, 0.3, rng.pick(TANK), PLANKS)
    k.put('cone', a, b, z + 0.47, 0.36, 0.36, 0.13, '#5b5f63')
  } else if (roll < 0.36) {
    k.put('box', 0, 0, z, w * 0.72, d * 0.72, 0.04, '#66803a', GREENS)
    k.put('leaf', w * 0.2, -d * 0.18, z, 0.28, 0.28, 0.3, rng.pick(LEAVES))
    k.put('leaf', -w * 0.22, -d * 0.1, z, 0.22, 0.22, 0.22, rng.pick(LEAVES))
  } else if (roll < 0.52) {
    for (let i = -1; i <= 1; i++) {
      k.put('wedge', 0, i * d * 0.24, z + 0.01, w * 0.62, d * 0.16, 0.09, '#1c2740', SOLAR)
    }
  } else if (roll < 0.62) {
    k.put('box', -x, -y, z, 0.7 * Math.min(1, w), 0.4 * Math.min(1, d), 0.03, '#e6e0d4')
    k.put('box', -x, -y, z + 0.022, 0.6 * Math.min(1, w), 0.3 * Math.min(1, d), 0.015, '#4aa7b8', lamp(0.7))
  } else {
    k.put('box', -x, y * 0.6, z, 0.3, 0.2, 0.13, '#9aa0a3', RIBS)
    if (rng.chance(0.5)) {
      k.put('cyl', -x * 0.4, -y, z, 0.09, 0.09, 0.2, '#b5b8b8', METAL)
      k.vent(-x * 0.4, -y, z + 0.22)
    }
  }
}
export const mast = (k: Kit, x: number, y: number, z: number, h: number) => {
  k.put('cyl', x, y, z, 0.05, 0.05, h, '#b4b8bb', METAL)
  k.put('cyl', x, y, z, 0.09, 0.09, h * 0.4, '#b4b8bb', METAL)
  k.put('ball', x, y, z + h, 0.08, 0.08, 0.08, '#ff3b30', lamp(9, 0.2))
}
export const helipad = (k: Kit, z: number, r: number) => {
  k.put('tube', 0, 0, z, r, r, 0.06, '#4b5057')
  k.put('box', -r * 0.11, 0, z + 0.06, r * 0.07, r * 0.4, 0.008, '#ecd9a0', lamp(1))
  k.put('box', r * 0.11, 0, z + 0.06, r * 0.07, r * 0.4, 0.008, '#ecd9a0', lamp(1))
  k.put('box', 0, 0, z + 0.06, r * 0.2, r * 0.07, 0.008, '#ecd9a0', lamp(1))
}
export interface Tower {
  color: string
  stone: string
  trim: string
  glass: Style
  share: number
}
/** Flats over shops: five silhouettes, plus now and then something civic. */
/** `row`: the neighbours are right there, so nothing sticks out at the sides. */
export const block = (k: Kit, w: number, d: number, h: number, rng: Rng, colors = now.walls, row = false): Built => {
  const wide = (q: number) => (row ? 1 : q)
  const L = now
  const own = colors === L.walls
  if (own && !row && w > 1.7 && d > 1.3 && h > 1.4 && rng.chance(0.05)) {
    return civic(k, w, d, h, rng)
  }
  const c = rng.pick(colors)
  const mat = own ? L.mat : 1
  const roof = rng.pick(L.roofs)
  const accent = rng.pick(L.accents)
  const shop = rng.chance(0.55) && h > 0.84
  const share = shop ? rng.range(0.6, 0.95) : rng.range(0.35, 0.52)
  const bay = rng.range(0.27, 0.35)
  const kind = rng.next()
  const flat = L.makes.includes('flat')
  let top = h
  if (kind < (flat ? 0.1 : 0.34)) {
    // Paris: a cornice and a slate mansard with dormers.
    k.put('house', 0, 0, 0, w, d, h, c, face(rng.chance(0.3) ? 3 : 0, mat, 0.42, bay, share))
    k.put('box', 0, 0, h - 0.02, w * wide(1.06), d * 1.06, 0.06, TRIM)
    k.put('taper', 0, 0, h + 0.04, w * 1.0, d * 1.0, 0.4, roof, SLATES)
    const n = Math.max(1, Math.round(w / 0.55))
    for (let i = 0; i < n; i++) {
      dormer(k, ((i + 0.5) / n - 0.5) * w * 0.86, -d * 0.42, h + 0.05, c, roof)
    }
    chimney(k, w * 0.3, 0.06 * d, h + 0.4, 0.2)
    top = h + 0.6
  } else if (kind < (flat ? 0.2 : 0.56)) {
    // A steep gable across the plot.
    const rh = Math.min(w, d) * rng.range(0.36, 0.5)
    k.put('house', 0, 0, 0, w, d, h, c, face(0, mat, 0.42, bay, share))
    if (w > d) {
      k.put('roof', 0, 0, h, w * 1.0, d * 0.99, rh * 0.97, c, SMOOTH)
      k.put('roof', 0, 0, h + 0.015, w * 0.96, d * 1.12, rh, roof)
    } else {
      k.put('roof', 0, 0, h, d * 1.0, w * 0.99, rh * 0.97, c, SMOOTH, Math.PI / 2)
      k.put('roof', 0, 0, h + 0.015, d * 0.96, w * wide(1.12), rh, roof, MATTE, Math.PI / 2)
    }
    chimney(k, w * 0.28, d * 0.12, h + rh * 0.45, rh * 0.6 + 0.08)
    top = h + rh
  } else if (kind < 0.72) {
    // Balconies.
    k.put('house', 0, 0, 0, w, d, h, c, face(0, mat, 0.42, bay, share))
    k.put('box', 0, 0, h, w * wide(1.03), d * 1.03, 0.05, TRIM)
    const floors = Math.round(h / 0.42)
    const n = Math.max(1, Math.floor(w / 0.75))
    for (let f = 1; f < floors; f++) {
      for (let i = 0; i < n; i++) {
        balcony(k, ((i + 0.5) / n - 0.5) * w, -d / 2, (f * h) / floors, 0.42, accent)
      }
    }
    roofJunk(k, h + 0.05, w * 0.9, d * 0.9, rng)
  } else if (kind < 0.86) {
    // The top floor steps back behind a terrace.
    const t = Math.min(0.46, h * 0.3)
    k.put('house', 0, 0, 0, w, d, h - t, c, face(0, mat, 0.42, bay, share))
    k.put('box', 0, 0, h - t, w * wide(1.03), d * 1.03, 0.05, TRIM)
    k.put(
      'house',
      0,
      d * 0.1,
      h - t + 0.05,
      w * 0.8,
      d * 0.64,
      t,
      own && L.mat === 2 ? '#d5cdbd' : c,
      face(2, 1, 0.46, 0.4, 0.5),
    )
    k.put('box', 0, d * 0.08, h + 0.05, w * 0.9, d * 0.76, 0.04, TRIM)
    k.put('leaf', -w * 0.4, -d * 0.36, h - t + 0.05, 0.2, 0.2, 0.22, rng.pick(LEAVES))
    k.put('leaf', w * 0.36, -d * 0.38, h - t + 0.05, 0.16, 0.16, 0.2, rng.pick(LEAVES))
  } else {
    // A warehouse turned into flats: big panes, water tank.
    k.put('house', 0, 0, 0, w, d, h, own ? c : '#96604c', face(4, own ? mat : 2, 0.5, 0.5, share))
    k.put('box', 0, 0, h, w * wide(1.04), d * 1.04, 0.09, own ? c : '#96604c', SMOOTH)
    roofJunk(k, h + 0.09, w * 0.9, d * 0.9, rng)
  }
  if (shop) {
    awning(k, 0, -d * 0.5, 0.33, w * 0.86, accent, rng.chance(0.55))
    if (rng.chance(0.25)) {
      for (const s of [-1, 1]) {
        k.put('leaf', s * w * 0.4, -d * 0.5 - 0.1, 0, 0.13, 0.13, 0.2, rng.pick(LEAVES))
      }
    }
  } else {
    k.put('box', 0, -d * 0.5 - 0.05, 0, 0.26, 0.12, 0.04, TRIM)
  }
  if (rng.chance(0.09) && h > 1.5 && !row) {
    k.put('box', w * 0.5 + 0.07, -d * 0.36, h * 0.35, 0.11, 0.035, h * 0.4, rng.pick(NEON), lamp(2, 0.06))
  }
  return { h: top }
}
export const house = (k: Kit, w: number, d: number, h: number, rng: Rng, colors = now.walls, row = false): Built => {
  const L = now
  const own = colors === L.walls
  if (own && L.flat !== 0 && rng.chance(L.flat)) {
    return cube(k, w, d, h, rng, L, row)
  }
  const c = rng.pick(colors)
  const roof = rng.pick(own ? L.roofs : ROOFS)
  const accent = rng.pick(L.accents)
  const mat = own ? L.mat : 1
  const body = face(0, mat, 0.42, 0.34, rng.range(0.4, 0.54))
  const make: Make = row
    ? rng.pick(['gable', 'gable', 'terrace', 'barn'])
    : own
      ? rng.pick(L.makes)
      : rng.pick(['gable', 'gable', 'hip'])
  const wide = (q: number) => (row ? 1 : q)
  const door = rng.range(-0.22, 0.22) * w
  /** A little roof on two posts over the front door. */
  const porch = (wide: number) => {
    k.put('wedge', door, -d / 2 - 0.12, 0.34, wide, 0.26, 0.09, roof, SLATES)
    k.put('box', door, -d / 2 - 0.12, 0, wide, 0.26, 0.035, TRIM)
    for (const s of [-1, 1]) {
      k.put('box', door + (s * wide) / 2 - s * 0.03, -d / 2 - 0.23, 0, 0.03, 0.03, 0.35, TRIM)
    }
  }
  let top = h
  if (make === 'hip') {
    const rh = d * rng.range(0.38, 0.5)
    k.put('house', 0, 0, 0, w, d, h, c, body)
    k.put('hip', 0, 0, h, w * 1.16, d * 1.18, rh, roof)
    chimney(k, w * 0.24, d * 0.1, h + rh * 0.35, rh * 0.75)
    porch(Math.min(0.5, w * 0.5))
    top += rh
  } else if (make === 'terrace') {
    // Gable to the street, stepped, with a bay window.
    const rh = w * rng.range(0.45, 0.62)
    k.put('house', 0, 0, 0, w, d, h, c, body)
    k.put('roof', 0, 0.02, h, d * 0.96, w * wide(1.02), rh, roof, MATTE, Math.PI / 2)
    k.put('roof', 0, -d * 0.5 + 0.03, h, 0.07, w * wide(1.04), rh * 1.06, c, SMOOTH, Math.PI / 2)
    k.put(
      'house',
      w * 0.2,
      -d / 2 - 0.05,
      0.04,
      w * 0.42,
      0.14,
      Math.min(h - 0.08, 0.8),
      c,
      face(0, mat, 0.4, 0.3, 0.5),
    )
    k.put('box', w * 0.2, -d / 2 - 0.05, Math.min(h - 0.04, 0.84), w * 0.46, 0.17, 0.03, TRIM)
    chimney(k, -w * 0.36, d * 0.2, h, rh * 0.9)
    top += rh
  } else if (make === 'barn') {
    const rh = d * rng.range(0.5, 0.64)
    k.put('house', 0, 0, 0, w, d, h, c, body)
    k.put('barn', 0, 0, h, w, d * 0.98, rh * 0.97, c, SMOOTH)
    k.put('barn', 0, 0, h + 0.012, w * 0.95, d * 1.08, rh, roof)
    dormer(k, -w * 0.18, -d * 0.4, h + rh * 0.12, c, roof)
    porch(0.36)
    top += rh
  } else if (make === 'shed') {
    // One slope, big panes, a timber wing.
    k.put('house', 0, 0, 0, w, d, h, c, face(rng.pick([0, 2]), mat, 0.42, 0.4, 0.5))
    k.put('wedge', 0, 0, h, w * 1.1, d * 1.12, d * 0.24, roof, rng.chance(0.4) ? SOLAR : RIBS)
    if (w > 0.8) {
      k.put('house', -w * 0.36, -d * 0.42, 0, w * 0.4, d * 0.4, h * 0.55, '#a4825c', face(0, 6, 0.42, 0.4, 0.5))
    }
    top += d * 0.24
  } else {
    const rh = d * rng.range(0.42, 0.6)
    k.put('house', 0, 0, 0, w, d, h, c, body)
    k.put('roof', 0, 0, h, w, d * 0.99, rh * 0.97, c, SMOOTH)
    k.put('roof', 0, 0, h + 0.015, w * 0.97, d * 1.18, rh, roof)
    chimney(k, w * rng.pick([-0.34, 0.34]), d * 0.14, h + rh * 0.3, rh * 0.85)
    const extra = rng.next()
    if (extra < 0.3 && w > 0.75) {
      dormer(k, w * 0.16, -d * 0.36, h + rh * 0.12, c, roof)
    } else if (extra < 0.6 && w > 0.8) {
      // A wing towards the street.
      k.put('house', -w * 0.24, -d * 0.44, 0, w * 0.46, d * 0.5, h * 0.92, c, body)
      k.put('roof', -w * 0.24, -d * 0.36, h * 0.92, d * 0.66, w * 0.52, rh * 0.72, roof, MATTE, Math.PI / 2)
    }
    if (extra > 0.5) {
      porch(0.34)
    } else {
      k.put('box', door, -d * 0.5 - 0.06, 0, 0.2, 0.12, 0.04, TRIM)
    }
    top += rh
  }
  // Something green by the wall.
  if (rng.chance(0.4)) {
    k.put('box', w * 0.34, -d / 2 - 0.09, 0, w * 0.26, 0.09, 0.1, '#58733a', GREENS)
  } else if (rng.chance(0.2)) {
    k.put('box', -w * 0.32, -d / 2 - 0.03, 0.42, 0.24, 0.05, 0.04, accent, SMOOTH)
  }
  return { h: top }
}
/** A flat-roofed white cube with a terrace, for cliffs. Front faces -y. */
export const cube = (k: Kit, w: number, d: number, h: number, rng: Rng, look?: Look, row = false): Built => {
  const c = rng.pick(look ? look.walls : WHITEWASH)
  const mat = look?.mat ?? 1
  const blue = rng.pick(look?.accents ?? ['#3f6f90', '#54849c'])
  const kind = rng.next()
  const body = face(0, mat, 0.42, 0.36, rng.range(0.4, 0.54))
  if (kind < 0.42 && h > 0.7) {
    // Two cubes, the upper one stepped back.
    const t = h * 0.5
    k.put('house', 0, 0, 0, w, d, t, c, body)
    k.put('house', w * 0.12, d * 0.14, t, w * 0.72, d * 0.68, h - t, c, body)
    k.put('box', 0, -d * 0.5 + 0.02, t, w, 0.035, 0.08, c, SMOOTH)
    // Shade on poles.
    k.put('box', -w * 0.24, -d * 0.24, t + 0.32, w * 0.42, d * 0.4, 0.02, '#a08058', PLANKS)
    for (const x of [-0.43, -0.05]) {
      k.put('box', w * x, -d * 0.42, t, 0.025, 0.025, 0.32, '#a08058')
    }
    k.put('leaf', w * 0.4, -d * 0.36, t, 0.18, 0.18, 0.2, rng.pick(LEAVES))
  } else if (kind < 0.58) {
    k.put('house', 0, 0, 0, w, d, h, c, body)
    const r = Math.min(w, d) * 0.66
    k.put('tube', 0, 0, h, r * 1.04, r * 1.04, 0.09, c, SMOOTH)
    k.put('dome', 0, 0, h + 0.08, r, r, r * 0.5, look?.mat === 3 ? c : '#4d7b9a', SMOOTH)
  } else if (kind < 0.72) {
    // A barrel roof.
    k.put('house', 0, 0, 0, w, d, h, c, body)
    k.put('vault', 0, 0, h - 0.01, w, d * 0.96, d * 0.36, c, SMOOTH)
  } else {
    k.put('house', 0, 0, 0, w, d, h, c, body)
    k.put('box', -w * 0.26, d * 0.2, h, w * 0.34, d * 0.4, 0.26, c, SMOOTH)
    if (rng.chance(0.5)) {
      k.put('cyl', w * 0.2, -d * 0.2, h, 0.02, 0.02, 0.3, TRIM).put(
        'cone',
        w * 0.2,
        -d * 0.2,
        h + 0.22,
        0.4,
        0.4,
        0.1,
        rng.pick(['#e8e0d0', blue]),
      )
    }
    if (rng.chance(0.5)) {
      k.put('leaf', -w * 0.1, -d * 0.3, h, 0.2, 0.2, 0.22, rng.pick(LEAVES))
    }
  }
  // Outside stairs up one side.
  if (!row && rng.chance(0.3)) {
    for (let i = 0; i < 5; i++) {
      k.put('box', w * 0.5 + 0.06, d * (0.4 - i * 0.15), 0, 0.12, d * 0.16, h * 0.5 * (1 - i / 5), c, SMOOTH)
    }
  }
  if (rng.chance(0.35)) {
    awning(k, 0, -d * 0.5, 0.32, Math.min(0.5, w * 0.6), blue, false)
  }
  return { h }
}
/** A town hall, a library, a museum: steps, columns, and a dome, a clock tower or a pediment. */
const civic = (k: Kit, w: number, d: number, h: number, rng: Rng): Built => {
  const c = rng.pick(['#dcd2bd', '#d3c8b2', '#e2dccd'])
  const kind = rng.next()
  const hh = Math.min(h, 1.7)
  k.put('box', 0, 0, 0, w * 1.02, d * 1.02, 0.12, '#bdb4a2', BLOCKS)
  k.put('house', 0, d * 0.08, 0.12, w * 0.96, d * 0.76, hh, c, face(3, 3, 0.8, 0.4, 0.5))
  k.put('box', 0, d * 0.08, hh + 0.12, w, d * 0.82, 0.08, TRIM)
  // The portico.
  const pw = Math.min(w * 0.6, 2)
  const n = 6
  for (let i = 0; i < n; i++) {
    k.put('cyl', ((i + 0.5) / n - 0.5) * pw, -d * 0.42, 0.12, 0.1, 0.1, hh * 0.8, '#e6dfd0', SMOOTH)
  }
  k.put('box', 0, -d * 0.38, 0.12 + hh * 0.8, pw * 1.06, d * 0.2, 0.1, TRIM)
  k.put('roof', 0, -d * 0.36, 0.22 + hh * 0.8, d * 0.26, pw * 1.1, 0.3, c, SMOOTH, Math.PI / 2)
  for (let i = 0; i < 3; i++) {
    k.put('box', 0, -d * 0.5 - 0.05 - i * 0.05, 0, pw, 0.1, 0.1 - i * 0.03, '#cbc3b2')
  }
  const z = hh + 0.2
  if (kind < 0.4) {
    const r = Math.min(w, d) * 0.5
    k.put('drum', 0, d * 0.1, z, r, r, 0.4, c, [-33, 0.4, 0.2, 0.5])
    k.put('tube', 0, d * 0.1, z + 0.4, r * 1.06, r * 1.06, 0.05, TRIM)
    k.put('dome', 0, d * 0.1, z + 0.44, r, r, r * 0.56, '#4f8577', ROOF)
    k.put('cyl', 0, d * 0.1, z + 0.42 + r * 0.54, 0.14, 0.14, 0.2, '#e6dfd0', SMOOTH)
    k.put('cone', 0, d * 0.1, z + 0.62 + r * 0.54, 0.17, 0.17, 0.2, '#4f8577', ROOF)
    return { h: z + r }
  }
  k.put('hip', 0, d * 0.08, z, w * 0.98, d * 0.8, 0.36, '#5c6771')
  if (kind < 0.8) {
    k.put('house', 0, 0, z, 0.5, 0.5, 1.2, c, face(5, 3))
    for (const [x, y, t] of [
      [0, -0.255, 0],
      [0, 0.255, 0],
      [0.255, 0, 1],
      [-0.255, 0, 1],
    ] as const) {
      k.put('box', x, y, z + 0.8, t !== 0 ? 0.02 : 0.28, t !== 0 ? 0.28 : 0.02, 0.28, '#f4ecd6', lamp(1.6, 0.05))
    }
    k.put('box', 0, 0, z + 1.2, 0.58, 0.58, 0.05, TRIM)
    k.put('spire', 0, 0, z + 1.25, 0.54, 0.54, 0.8, '#4f8577', ROOF)
    return { h: z + 2 }
  }
  return { h: z + 0.4 }
}
