import { face } from '../../places/houses'
import { BLOCKS, type Kit, LIT, lamp, MATTE, METAL, PLANKS, RIBS, SMOOTH, type Style } from '../../render/kit'
import { box, faces, merge, slab } from '../../render/models'
import {
  barrel,
  blank,
  board,
  type Boat,
  type Clothes,
  corners,
  crate,
  door,
  flag,
  foot,
  kit,
  lot,
  type Pack,
  type Ride,
  rope,
  row,
  SNOW,
  snowRoof,
  statue,
  steps,
  thing,
  tip,
  tree,
  turned,
} from './parts'
import { can, glassy, hoop, hullOf, lamps, orb, pipe, rider, WHITE } from './rolling'

/* Tundra: blue ice, bright little houses, and a lot of nothing in between. The nothing is on purpose. */

const ICE: Style = [0.12, 0.03, 0.14, 0.12]
const BLUES = ['#a8dcf0', '#8accea', '#c4e8f4', '#74bce0']
const BRIGHT = ['#c8342e', '#2f6fa8', '#e8b02e', '#2f8a6a', '#7a4a8a']
const ROCK = ['#6f7a86', '#808b96', '#5f6a76']
const BARK = '#6a5a50'
const WOOD = '#8a6a50'
const BONE = '#f0eadc'
const RED = '#c8342e'

const cap = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number) =>
  k.put('lumps', x, y, z, w, d, h, SNOW, SMOOTH)
const drift = (k: Kit, x: number, y: number, w: number, d: number, h: number) =>
  k.put('heap', x, y, -0.06, w, d, h + 0.06, SNOW, SMOOTH)
/** Black and white, and in no hurry. */
const penguin = (k: Kit, x: number, y: number, z: number, s: number, a = -Math.PI / 2) => {
  const [c, q] = [Math.cos(a), Math.sin(a)]
  k.put('ball', x, y, z + s * 0.42, s * 0.44, s * 0.46, s * 0.84, '#23282f')
    .put('ball', x + c * s * 0.07, y + q * s * 0.07, z + s * 0.38, s * 0.38, s * 0.38, s * 0.7, '#f8f6f0')
    .put('ball', x, y, z + s * 0.88, s * 0.3, s * 0.3, s * 0.28, '#23282f')
    .bar(
      'cone',
      [x + c * s * 0.12, y + q * s * 0.12, z + s * 0.88],
      [x + c * s * 0.28, y + q * s * 0.28, z + s * 0.85],
      s * 0.1,
      '#f0962e',
    )
  for (const e of [-1, 1]) {
    k.bar(
      'box',
      [x - q * e * s * 0.2, y + c * e * s * 0.2, z + s * 0.64],
      [x - q * e * s * 0.32, y + c * e * s * 0.32, z + s * 0.28],
      s * 0.08,
      '#23282f',
    ).put(
      'ball',
      x + c * s * 0.12 - q * e * s * 0.1,
      y + q * s * 0.12 + c * e * s * 0.1,
      z + s * 0.02,
      s * 0.2,
      s * 0.16,
      s * 0.07,
      '#f0962e',
      MATTE,
      a,
    )
  }
}

const trees = [
  tree('Snowed under', 0.6, 1.5, 5, (k, rng) => {
    k.plant('krummholz', 0, 0, -0.02, rng.range(1.2, 1.5), rng.pick(['#4b705e', '#547a60']), {
      bark: BARK,
      snow: 0.95,
      wide: 0.95,
    })
  }),
  tree('Ice tree', 0.45, 1.35, 3, (k, rng) => {
    const c = rng.pick(BLUES)
    k.put('gem', 0, 0, -0.15, 0.2, 0.2, 1.45, c, ICE)
    for (const [a, z, l] of [
      [0.3, 0.3, 0.6],
      [2.3, 0.36, 0.56],
      [4.4, 0.32, 0.58],
      [1.3, 0.62, 0.46],
      [3.4, 0.66, 0.44],
      [5.4, 0.6, 0.44],
    ] as const) {
      k.put('gem', 0, 0, z, 0.12, 0.12, l, BLUES[2]!, ICE, tip(a, 0.8))
    }
    drift(k, 0, 0, 0.6, 0.56, 0.12)
  }),
  tree('Bare and frosted', 0.62, 1.35, 3, (k, rng) => {
    k.plant('bare', 0, 0, -0.03, rng.range(1.15, 1.35), '#a8b4c0', { bark: '#8a949e', snow: 0.75 })
    drift(k, 0, 0, 0.5, 0.5, 0.1)
  }),
  tree('Lone larch, leaning', 0.66, 1.35, 2, (k, rng) => {
    k.plant(rng.chance(0.5) ? 'windpine' : 'birch', 0, 0, -0.03, 1.25, rng.pick(['#4f7466', '#567a5c']), {
      bark: '#8f8a84',
      snow: 0.45,
      wide: 0.86,
    })
    drift(k, 0, 0, 0.5, 0.44, 0.12)
  }),
]

const plants = [
  thing('Cotton grass', 'slope', 0.32, 0.46, 5, (k, rng) => {
    k.plant('cotton', 0, 0, -0.06, rng.range(0.42, 0.52), '#a8a878', { second: '#fbfaf4' })
  }),
  thing('Red tundra cushions', 'slope', 0.44, 0.2, 4, (k) => {
    for (const [x, y, s, c, d] of [
      [0, 0, 0.24, '#8a5a3a', '#b8443a'],
      [0.28, 0.12, 0.18, '#8a6a3a', '#d8703a'],
      [-0.26, 0.14, 0.19, '#8a7a3a', '#c89a3a'],
      [0.06, -0.26, 0.16, '#6a3a3a', '#8a3a44'],
    ] satisfies Array<[number, number, number, string, string]>) {
      k.plant('heather', x, y, -0.06, s * 1.1, c, { second: d, turn: x * 9 })
    }
    cap(k, -0.12, 0.0, 0.08, 0.2, 0.16, 0.06)
  }),
  thing('Arctic poppies', 'slope', 0.32, 0.34, 3, (k, rng) => {
    k.plant('tulips', 0, 0, -0.05, 0.36, '#7a8f6a', { second: rng.pick(['#f4d03a', '#fbf6ec', '#f0a03a']) })
  }),
  thing('Ice flowers', 'slope', 0.3, 0.26, 2, (k) => {
    for (const [x, y, s] of [
      [0, 0, 0.36],
      [0.2, 0.12, 0.24],
      [-0.18, 0.12, 0.28],
      [0.03, -0.2, 0.22],
    ] as const) {
      k.put('agave', x, y, -0.04, s, s, s * 0.7, BLUES[Math.round(s * 20) % 4]!, ICE)
    }
  }),
  thing('Lichen on the wall', 'cliff', 0.4, 0.4, 2, (k) => {
    for (const [x, z, s, c] of [
      [0, 0.1, 0.34, '#e8903a'],
      [0.24, 0.24, 0.2, '#c8b84a'],
      [-0.22, -0.02, 0.26, '#c8b84a'],
      [0.12, -0.16, 0.22, '#e8703a'],
      [-0.14, 0.3, 0.16, '#e8903a'],
    ] satisfies Array<[number, number, number, string]>) {
      k.put('ball', x, 0.01, z, s, 0.07, s * 0.86, c)
    }
  }),
]

const rocks = [
  thing(
    'Ice floe',
    'water',
    0.9,
    0.16,
    4,
    (k, rng) => {
      const s = rng.range(0.8, 1.1)
      k.put('shard', 0, 0, 0.06, 1.7 * s, 1.4 * s, -0.4, BLUES[0]!, ICE).put(
        'tube',
        0,
        0,
        0.0,
        1.5 * s,
        1.24 * s,
        0.09,
        SNOW,
        SMOOTH,
        rng.range(0, 6),
      )
      cap(k, 0.2, 0.1, 0.06, 0.6, 0.5, 0.12)
    },
    { most: 24 },
  ),
  thing('Ice shards', 'slope', 0.5, 1.05, 4, (k, rng) => {
    const c = rng.pick(BLUES)
    for (const [a, r, h, w] of [
      [0, 0, 1.2, 0.34],
      [0.4, 0.2, 0.86, 0.28],
      [2.2, 0.24, 0.7, 0.26],
      [3.9, 0.22, 0.94, 0.26],
      [5.2, 0.3, 0.5, 0.22],
    ] as const) {
      k.put(
        'gem',
        Math.cos(a) * r,
        Math.sin(a) * r,
        -0.15,
        w,
        w * 0.8,
        h,
        r !== 0 ? BLUES[Math.round(h * 10) % 4]! : c,
        ICE,
        tip(a, r * 0.9),
      )
    }
    drift(k, 0, 0, 0.9, 0.84, 0.13)
  }),
  thing('Boulder with a hat', 'slope', 0.56, 0.72, 3, (k, rng) => {
    k.put('rock', 0, 0, -0.22, 0.98, 0.84, 0.86, rng.pick(ROCK), MATTE, rng.range(0, 6))
    cap(k, 0, 0, 0.36, 0.78, 0.68, 0.34)
    drift(k, 0.1, -0.1, 1.1, 0.9, 0.12)
  }),
  thing(
    'Stone man',
    'slope',
    0.36,
    0.98,
    2,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.14, 0, -0.1, 0.15, 0.17, 0.22, ROCK[1]!, SMOOTH, s * 0.1).put(
          'box',
          s * 0.13,
          0,
          0.12,
          0.17,
          0.18,
          0.15,
          ROCK[0]!,
          SMOOTH,
          -s * 0.12,
        )
      }
      k.put('box', 0, 0, 0.27, 0.5, 0.2, 0.12, ROCK[2]!, SMOOTH)
        .put('box', 0, 0, 0.39, 0.26, 0.2, 0.14, ROCK[1]!, SMOOTH, 0.1)
        .put('box', 0, 0, 0.53, 0.64, 0.19, 0.11, ROCK[0]!, SMOOTH, -0.05)
        .put('box', 0.01, 0, 0.64, 0.19, 0.17, 0.17, ROCK[1]!, SMOOTH, 0.2)
      cap(k, 0, 0, 0.78, 0.22, 0.2, 0.1)
      cap(k, -0.22, 0, 0.62, 0.2, 0.16, 0.06)
      drift(k, 0, 0, 0.7, 0.5, 0.08)
    },
    { most: 6 },
  ),
  thing('Icicles', 'under', 0.45, 0.8, 5, (k, rng) => {
    for (let i = 0; i < 9; i++) {
      k.put(
        'cone',
        Math.cos(i * 2.4) * (0.06 + i * 0.036),
        Math.sin(i * 2.4) * (0.06 + i * 0.036),
        0.03,
        0.14,
        0.14,
        -rng.range(0.3, 0.8),
        BLUES[i % 4]!,
        ICE,
      )
    }
    k.put('lumps', 0, 0, 0.04, 0.84, 0.76, -0.12, SNOW, SMOOTH)
  }),
  thing('Glacier step', 'cliff', 0.62, 0.44, 2, (k) => {
    k.put('shard', 0, 0.1, 0.34, 1.0, 0.7, -0.96, BLUES[1]!, ICE).put(
      'shard',
      0.34,
      0.1,
      0.2,
      0.6,
      0.56,
      -0.66,
      BLUES[2]!,
      ICE,
      1,
    )
    cap(k, 0.06, 0, 0.3, 0.9, 0.5, 0.13)
    for (let i = 0; i < 6; i++) {
      k.put(
        'cone',
        -0.36 + i * 0.15,
        -0.2 + Math.abs(i - 2.5) * 0.04,
        0.3,
        0.07,
        0.07,
        -0.2 - (i % 3) * 0.08,
        BLUES[2]!,
        ICE,
      )
    }
  }),
]

const props = [
  thing('Snowman', 'flat', 0.3, 0.86, 4, (k, rng) => {
    const c = rng.pick(BRIGHT)
    k.put('ball', 0, 0, 0.17, 0.46, 0.44, 0.42, SNOW, SMOOTH)
      .put('ball', 0, 0, 0.46, 0.34, 0.33, 0.31, SNOW, SMOOTH)
      .put('ball', 0, 0, 0.69, 0.24, 0.24, 0.23, SNOW, SMOOTH)
      .bar('cone', [0, -0.1, 0.69], [0.01, -0.27, 0.68], 0.05, '#f0862e')
      .put('cyl', 0, 0, 0.77, 0.27, 0.27, 0.02, '#2a2d33')
      .put('cyl', 0, 0, 0.78, 0.17, 0.17, 0.13, '#2a2d33')
      .put('cyl', 0, 0, 0.79, 0.176, 0.176, 0.03, c)
      .put('ring', 0, 0, 0.57, 0.27, 0.27, 0.06, c)
      .put('box', 0.07, -0.13, 0.4, 0.05, 0.03, 0.19, c, SMOOTH)
    for (const s of [-1, 1]) {
      k.put('ball', s * 0.045, -0.11, 0.73, 0.03, 0.025, 0.03, '#23262b')
        .bar('cyl', [s * 0.14, 0, 0.5], [s * 0.36, -0.03, 0.64], 0.02, BARK)
        .bar('cyl', [s * 0.3, -0.02, 0.6], [s * 0.35, -0.04, 0.53], 0.015, BARK)
    }
    for (const z of [0.4, 0.48]) {
      k.put('ball', -0.0, -0.165, z, 0.03, 0.025, 0.03, '#23262b')
    }
  }),
  thing(
    'Aurora lamp',
    'flat',
    0.16,
    0.98,
    4,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.05, 0.05, 1.05, '#3a444e')
        .put('hex', 0, 0, 0.72, 0.15, 0.15, 0.18, '#9af0d0', lamp(5.5, 0.12))
        .put('cone', 0, 0, 0.9, 0.24, 0.24, 0.09, '#3a444e')
        .put('hex', 0, 0, 0.69, 0.18, 0.18, 0.035, '#3a444e')
      cap(k, 0, 0, 0.94, 0.17, 0.16, 0.06)
      drift(k, 0, 0, 0.3, 0.3, 0.07)
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing('Fishing hole', 'flat', 0.5, 0.46, 3, (k) => {
    k.put('tube', 0.14, -0.08, -0.05, 0.4, 0.38, 0.07, BLUES[2]!, SMOOTH).put(
      'tube',
      0.14,
      -0.08,
      0.021,
      0.3,
      0.28,
      0.006,
      '#1f4a68',
      [0, 0, 0.1, 0.2],
    )
    k.put('box', -0.3, 0.08, -0.05, 0.17, 0.17, 0.2, BRIGHT[1]!, SMOOTH).put(
      'box',
      -0.3,
      0.08,
      0.15,
      0.19,
      0.19,
      0.03,
      '#f4f2ea',
      SMOOTH,
    )
    k.bar('cyl', [-0.12, -0.02, -0.02], [0.1, -0.07, 0.42], 0.018, WOOD)
      .bar('cyl', [0.1, -0.07, 0.42], [0.13, -0.08, 0.02], 0.005, '#e8eef2')
      .put('cyl', -0.06, 0.28, -0.03, 0.13, 0.13, 0.15, '#9aa2a8', METAL)
    for (const [a, l] of [
      [0.3, 0],
      [2, 0.02],
    ] as const) {
      k.put(
        'ball',
        -0.06 + Math.cos(a) * 0.03,
        0.28 + Math.sin(a) * 0.03,
        0.14 + l,
        0.06,
        0.05,
        0.14,
        '#7a9ab0',
        MATTE,
        tip(a, 0.3),
      )
    }
  }),
  thing(
    'North pole',
    'flat',
    0.24,
    1.05,
    1,
    (k) => {
      k.put('tube', 0, 0, -0.15, 0.4, 0.4, 0.2, SNOW, SMOOTH)
      for (let i = 0; i < 6; i++) {
        k.put('cyl', 0, 0, 0.05 + i * 0.14, 0.09, 0.09, 0.145, i % 2 !== 0 ? '#fbfaf4' : RED)
      }
      k.put('ball', 0, 0, 0.97, 0.17, 0.17, 0.17, '#d8dee4', METAL)
    },
    { most: 1 },
  ),
  thing(
    'Wrong pole',
    'flat',
    0.5,
    0.62,
    1,
    (k) => {
      k.bar('box', [-0.12, 0.04, -0.2], [-0.14, 0.04, 0.6], 0.05, WOOD)
      board(k, -0.1, 0.0, 0.42, 0.42, 0.15, '#f4eee0', '#33404a', -0.1)
      penguin(k, 0.24, -0.08, 0, 0.34, -1.2)
      penguin(k, 0.05, -0.26, 0, 0.22, -1.8)
      drift(k, 0, 0, 0.9, 0.7, 0.05)
    },
    { most: 2 },
  ),
  thing(
    'Whale bone arch',
    'flat',
    0.62,
    1.15,
    1,
    (k) => {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const at = (t: number): [number, number, number] => [
            s * 0.52 * Math.cos(t * 1.5) ** 0.7,
            0,
            -0.15 + 1.25 * Math.sin(t * 1.57),
          ]
          k.bar('cyl', at(i / 8), at(Math.min(1, (i + 1.1) / 8)), 0.12 - i * 0.008, BONE)
        }
      }
      drift(k, -0.5, 0, 0.4, 0.4, 0.1)
      drift(k, 0.5, 0, 0.4, 0.4, 0.1)
    },
    { most: 2 },
  ),
  thing(
    'Fuel drums',
    'flat',
    0.36,
    0.42,
    2,
    (k) => {
      for (const [x, y, c] of [
        [-0.14, 0.06, 0],
        [0.14, 0.08, 1],
        [0.02, -0.15, 2],
      ] as const) {
        k.put('tube', x, y, -0.05, 0.25, 0.25, 0.4, BRIGHT[c]!, RIBS).put(
          'tube',
          x,
          y,
          0.33,
          0.26,
          0.26,
          0.025,
          BRIGHT[c]!,
          METAL,
        )
      }
      cap(k, -0.12, 0.06, 0.34, 0.22, 0.2, 0.08)
      cap(k, 0.14, 0.08, 0.34, 0.2, 0.2, 0.06)
    },
    { most: 5 },
  ),
  thing(
    'Weather mast',
    'flat',
    0.3,
    1.35,
    1,
    (k) => {
      k.put('cyl', 0, 0, -0.2, 0.035, 0.035, 1.5, '#d8dee4', METAL)
      for (const a of [0.5, 2.6, 4.7]) {
        k.bar('cyl', [0, 0, 0.8], [Math.cos(a) * 0.28, Math.sin(a) * 0.28, -0.05], 0.01, '#3a444e')
      }
      k.put('box', 0, 0, 0.5, 0.17, 0.13, 0.2, '#fbfaf4', RIBS).bar(
        'cyl',
        [-0.17, 0, 1.2],
        [0.17, 0, 1.2],
        0.018,
        '#3a444e',
      )
      for (const [x, y] of [
        [-0.17, 0],
        [0.17, 0],
        [0, 0.0],
      ] as const) {
        k.put('dome', x, y, 1.2, 0.08, 0.08, 0.09, RED)
      }
      k.put('box', 0.13, 0, 1.0, 0.2, 0.012, 0.09, RED, SMOOTH)
    },
    { most: 2 },
  ),
  thing('Snow fort', 'flat', 0.6, 0.6, 2, (k) => {
    for (let i = 0; i < 7; i++) {
      const a = 3.5 + i * 0.38
      k.put(
        'box',
        Math.cos(a) * 0.48,
        0.2 + Math.sin(a) * 0.48,
        -0.1,
        0.2,
        0.15,
        0.32 + (i % 2) * 0.12,
        i % 2 !== 0 ? SNOW : '#e4f0f6',
        SMOOTH,
        a + Math.PI / 2,
      )
    }
    for (const [x, y] of [
      [0, 0.1],
      [0.1, 0.16],
      [0.03, 0.19],
    ] as const) {
      k.put('ball', x, y, 0.04, 0.1, 0.1, 0.1, SNOW, SMOOTH)
    }
    k.put('ball', 0.05, 0.14, 0.11, 0.1, 0.1, 0.1, SNOW, SMOOTH)
    flag(k, -0.4, 0.12, 0, 0.6, RED, 0.18)
  }),
  thing('Sled with parcels', 'flat', 0.42, 0.36, 2, (k, rng) => {
    for (const s of [-0.12, 0.12]) {
      k.bar('box', [-0.36, s, 0.01], [0.3, s, 0.01], 0.034, WOOD).bar(
        'box',
        [0.29, s, 0.02],
        [0.4, s, 0.14],
        0.028,
        WOOD,
      )
    }
    k.put('box', -0.02, 0, 0.07, 0.66, 0.28, 0.03, WOOD, PLANKS)
    for (const [x, y, z, s, i] of [
      [-0.18, 0, 0.1, 0.2, 0],
      [0.06, 0.03, 0.1, 0.17, 2],
      [-0.08, 0, 0.27, 0.13, 3],
    ] as const) {
      k.put('box', x, y, z, s, s, s * 0.8, BRIGHT[(i + rng.int(0, 1)) % 5]!, SMOOTH, i * 0.1).put(
        'box',
        x,
        y,
        z,
        s * 1.02,
        0.03,
        s * 0.82,
        '#fbf4e0',
        SMOOTH,
        i * 0.1,
      )
    }
  }),
]

const igloo = (k: Kit, x: number, y: number, s: number, lit = true) => {
  k.put('dome', x, y, -0.02, 1.0 * s, 1.0 * s, 1.0 * s, '#eef6fa', BLOCKS).put(
    'tube',
    x,
    y,
    -0.3,
    1.02 * s,
    1.02 * s,
    0.32,
    SNOW,
    SMOOTH,
  )
  k.put('vault', x, y - 0.5 * s, 0, 0.36 * s, 0.4 * s, 0.38 * s, '#eef6fa', BLOCKS, Math.PI / 2)
    .put('arch', x, y - 0.7 * s, 0, 0.4 * s, 0.06 * s, 0.42 * s, '#dcecf4', SMOOTH)
    .put('box', x, y - 0.69 * s, 0, 0.24 * s, 0.03, 0.29 * s, '#ffd08a', lit ? lamp(2.4, 0.06) : MATTE)
}
/** Painted boards, white corners, a roof full of snow: how to find your own house in a blizzard. */
const painted = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  c: string,
  f = face(0, 6, 0.46, 0.36, 0.7),
) => {
  k.put('house', x, y, z, w, d, h, c, f)
  corners(w, d, (u, v) => k.put('box', x + u, y + v, z, 0.045, 0.045, h, '#fbfaf4'))
}

const houses = [
  lot(
    'Igloo',
    1.1,
    1.3,
    0.56,
    4,
    (k) => {
      igloo(k, 0, 0.14, 1)
      k.put('tube', 0.17, -0.1, 0.46, 0.1, 0.1, 0.1, '#dcecf4', SMOOTH)
      drift(k, -0.4, -0.36, 0.5, 0.4, 0.14)
      k.bar('box', [0.4, -0.5, -0.05], [0.44, -0.42, 0.5], 0.05, BRIGHT[0]!).bar(
        'box',
        [0.48, -0.5, -0.05],
        [0.52, -0.42, 0.5],
        0.05,
        BRIGHT[0]!,
      )
    },
    { shine: [[0, -0.8, 0.1, 0.7]] },
  ),
  lot('Painted house', 1.15, 1.1, 1.3, 6, (k, rng) => {
    const c = rng.pick(BRIGHT)
    foot(k, 1.0, 0.9, ROCK[1], 0.12, BLOCKS)
    painted(k, 0, 0.08, 0.12, 0.84, 0.66, 0.5, c)
    snowRoof(k, 0, 0.08, 0.6, 1.0, 0.84, 0.44, '#3a444e')
    door(k, -0.14, -0.25, 0.12, '#fbfaf4')
    steps(k, -0.14, -0.38, 0.12, 2, 0.26, WOOD)
    k.put('box', 0.26, 0.22, 0.8, 0.12, 0.12, 0.4, '#b8604a', BLOCKS)
    cap(k, 0.26, 0.22, 1.19, 0.16, 0.16, 0.07)
    drift(k, 0.4, -0.36, 0.5, 0.34, 0.17)
  }),
  lot(
    'Research station',
    2.0,
    1.35,
    1.35,
    1,
    (k) => {
      for (const x of [-0.84, -0.52, -0.16, 0.16, 0.52, 0.84]) {
        for (const y of [-0.28, 0.28]) {
          k.put('cyl', x, y, -0.5, 0.05, 0.05, 0.98, '#8a949e')
        }
      }
      for (const x of [-0.68, 0, 0.68]) {
        for (const y of [-0.28, 0.28]) {
          k.bar('cyl', [x - 0.15, y, 0.02], [x + 0.15, y, 0.38], 0.05, '#8a949e')
        }
      }
      for (const [x, c] of [
        [-0.68, RED],
        [0, '#f4f2ea'],
        [0.68, RED],
      ] satisfies Array<[number, string]>) {
        k.put('box', x, 0, 0.46, 0.62, 0.74, 0.32, c, SMOOTH)
          .put('taper', x, 0, 0.77, 0.62, 0.74, 0.12, c, SMOOTH)
          .put('taper', x, 0, 0.47, 0.62, 0.74, -0.1, c, SMOOTH)
          .put('box', x, -0.375, 0.56, 0.4, 0.02, 0.14, '#ffe0a0', LIT)
      }
      for (const x of [-0.34, 0.34]) {
        k.put('box', x, 0, 0.48, 0.1, 0.5, 0.28, '#3a444e', RIBS)
      }
      k.put('ball', 0.68, 0.06, 1.0, 0.44, 0.44, 0.44, '#fbfaf4')
        .put('cyl', -0.74, 0.16, 0.86, 0.02, 0.02, 0.46, '#3a444e')
        .put('dome', -0.5, 0, 0.86, 0.3, 0.3, -0.2, '#d8dee4', METAL, turned(0, 0.6))
      for (let i = 0; i < 6; i++) {
        k.put('box', 0, -0.44 - i * 0.045, 0.38 - i * 0.075, 0.26, 0.05, 0.02, '#8a949e', METAL)
      }
      for (const s of [-0.13, 0.13]) {
        k.bar('box', [s, -0.36, 0.5], [s, -0.7, -0.06], 0.025, '#8a949e', METAL)
      }
      k.bar('box', [0.14, -0.4, 0.62], [0.14, -0.68, 0.18], 0.02, '#e8b02e').bar(
        'box',
        [-0.14, -0.4, 0.62],
        [-0.14, -0.68, 0.18],
        0.02,
        '#e8b02e',
      )
      flag(k, -0.95, -0.4, 0, 0.9, BRIGHT[1]!, 0.22)
    },
    { most: 1, shine: [[0, -0.9, 0.1, 0.9]] },
  ),
  lot(
    'Trading post',
    1.4,
    1.2,
    1.35,
    1,
    (k) => {
      foot(k, 1.3, 1.04, WOOD, 0.14, PLANKS)
      painted(k, -0.08, 0.12, 0.14, 1.0, 0.7, 0.5, BRIGHT[1]!, face(0, 6, 0.5, 0.4, 0.8))
      snowRoof(k, -0.08, 0.12, 0.62, 1.16, 0.88, 0.42, '#3a444e')
      door(k, -0.08, -0.24, 0.14, '#fbfaf4')
      board(k, -0.08, -0.26, 0.55, 0.7, 0.14, '#fbfaf4', RED)
      barrel(k, 0.46, -0.34, 0.14, 0.2)
      crate(k, 0.28, -0.36, 0.14, 0.2, WOOD)
      k.put('bough', -0.08, -0.36, 0.9, 0.5, 0.2, 0.34, BONE).put('ball', -0.08, -0.33, 0.9, 0.13, 0.1, 0.16, BONE)
      for (const x of [-0.5, -0.4]) {
        k.bar('box', [x, -0.42, 0.14], [x + 0.03, -0.25, 0.64], 0.05, x > -0.45 ? RED : '#e8b02e')
      }
    },
    { most: 1, shine: [[-0.1, -0.7, 0.2, 0.9]] },
  ),
  lot(
    'Stave church',
    1.2,
    1.4,
    2.0,
    1,
    (k) => {
      const c = '#5a4034'
      foot(k, 1.0, 1.16, ROCK[1], 0.1, BLOCKS)
      k.put('house', 0, 0.06, 0.1, 0.84, 0.96, 0.3, c, blank(6))
        .put('hip', 0, 0.06, 0.39, 1.04, 1.16, 0.26, '#3a3230', PLANKS)
        .put('box', 0, 0.06, 0.6, 0.56, 0.7, 0.2, c, PLANKS)
      snowRoof(k, 0, 0.06, 0.78, 0.92, 0.72, 0.42, '#3a3230', PLANKS, Math.PI / 2)
      k.put('box', 0, 0.06, 1.1, 0.26, 0.26, 0.24, c, PLANKS)
        .put('spire', 0, 0.06, 1.33, 0.38, 0.38, 0.56, '#3a3230', PLANKS)
        .put('roof', 0, -0.48, 0.42, 0.4, 0.34, 0.26, '#3a3230', PLANKS, Math.PI / 2)
      door(k, 0, -0.43, 0.1, RED)
      for (const y of [-0.44, 0.5]) {
        k.bar('cone', [0, y - Math.sign(y) * 0.06, 1.16], [0, y + Math.sign(y) * 0.16, 1.36], 0.07, c)
      }
      cap(k, 0.3, -0.24, 0.5, 0.3, 0.3, 0.09)
      cap(k, -0.3, 0.3, 0.5, 0.3, 0.3, 0.09)
    },
    { most: 1 },
  ),
  lot(
    'Sauna barrel',
    1.1,
    1.0,
    0.92,
    2,
    (k) => {
      for (const y of [-0.3, 0.3]) {
        k.put('box', 0, y, -0.2, 0.7, 0.12, 0.3, WOOD, PLANKS)
      }
      k.bar('tube', [0, 0, 0.44], [0, -0.44, 0.44], 0.76, '#b8845a', PLANKS).bar(
        'tube',
        [0, 0, 0.44],
        [0, 0.44, 0.44],
        0.76,
        '#b8845a',
        PLANKS,
      )
      for (const y of [-0.3, 0, 0.3]) {
        k.bar('tube', [0, y - 0.02, 0.44], [0, y + 0.02, 0.44], 0.785, '#3a444e')
      }
      k.put('box', 0, -0.44, 0.16, 0.24, 0.03, 0.46, '#7a5438', PLANKS).put(
        'box',
        0,
        -0.46,
        0.4,
        0.12,
        0.02,
        0.15,
        '#ffd08a',
        lamp(2.4, 0.1),
      )
      k.put('cyl', 0.1, 0.24, 0.76, 0.1, 0.1, 0.32, '#3a444e')
      cap(k, 0, 0.02, 0.74, 0.62, 0.84, 0.13)
      k.put('tube', 0.42, -0.36, -0.1, 0.24, 0.24, 0.24, WOOD, PLANKS).put(
        'tube',
        0.42,
        -0.36,
        0.13,
        0.2,
        0.2,
        0.012,
        '#5aa8c8',
        [0, 0, 0.1, 0.2],
      )
    },
    { shine: [[0, -0.7, 0.1, 0.8]] },
  ),
  lot(
    'Refrigerator store',
    1.3,
    1.1,
    1.25,
    1,
    (k) => {
      // Business is slow. The staff are proud people.
      foot(k, 1.2, 1.0, '#c8d4dc', 0.06, SMOOTH)
      k.put('house', 0, 0.14, 0.06, 1.04, 0.62, 0.54, '#e4ecf0', face(1, 5, 0.54, 0.34, 0.9))
        .put('box', 0, 0.14, 0.6, 1.1, 0.7, 0.06, BRIGHT[1]!, SMOOTH)
        .put('box', 0, -0.18, 0.5, 0.9, 0.05, 0.16, BRIGHT[1]!, SMOOTH)
      board(k, 0, -0.21, 0.52, 0.8, 0.13, BRIGHT[1]!, '#fbfaf4')
      for (const [x, c] of [
        [-0.42, '#fbfaf4'],
        [-0.18, '#f4b8b0'],
        [0.42, '#a8d8cc'],
      ] satisfies Array<[number, string]>) {
        k.put('box', x, -0.32, 0.06, 0.18, 0.17, 0.4, c, SMOOTH)
          .put('box', x, -0.41, 0.3, 0.18, 0.012, 0.012, '#8a949e')
          .put('box', x + 0.06, -0.415, 0.33, 0.015, 0.02, 0.08, '#8a949e', METAL)
          .put('box', x + 0.06, -0.415, 0.17, 0.015, 0.02, 0.1, '#8a949e', METAL)
      }
      k.put('box', 0, 0.14, 0.66, 0.4, 0.34, 0.62, '#fbfaf4', SMOOTH)
        .put('box', 0, -0.04, 1.03, 0.4, 0.015, 0.015, '#8a949e')
        .put('box', 0.14, -0.05, 1.08, 0.03, 0.04, 0.13, '#8a949e', METAL)
        .put('box', 0.14, -0.05, 0.8, 0.03, 0.04, 0.17, '#8a949e', METAL)
      cap(k, 0, 0.14, 1.27, 0.4, 0.34, 0.1)
      cap(k, 0.38, 0.16, 0.65, 0.3, 0.5, 0.09)
    },
    { most: 1, shine: [[0, -0.8, 0.2, 0.9]] },
  ),
  lot(
    'Ice hotel',
    1.6,
    1.3,
    1.5,
    1,
    (k) => {
      k.put('box', 0, 0.1, -0.4, 1.5, 1.1, 0.46, SNOW, SMOOTH).put('box', 0, 0.16, 0.06, 1.2, 0.76, 0.6, BLUES[2]!, ICE)
      for (const s of [-1, 1]) {
        k.put('tube', s * 0.6, -0.2, 0.06, 0.38, 0.38, 0.84, BLUES[0]!, ICE)
          .put('cone', s * 0.6, -0.2, 0.9, 0.46, 0.46, 0.44, SNOW, SMOOTH)
          .put('box', s * 0.6, -0.4, 0.44, 0.12, 0.05, 0.2, '#ffd89a', lamp(2.4, 0.06))
      }
      for (const x of [-0.26, 0.26]) {
        k.put('arch', x, -0.23, 0.14, 0.2, 0.06, 0.36, SNOW, SMOOTH).put(
          'box',
          x,
          -0.225,
          0.14,
          0.13,
          0.03,
          0.26,
          '#8ae0ff',
          lamp(2.4, 0.06),
        )
      }
      k.put('arch', 0, -0.26, 0.06, 0.32, 0.12, 0.48, SNOW, SMOOTH).put(
        'box',
        0,
        -0.24,
        0.06,
        0.2,
        0.05,
        0.34,
        '#ffd89a',
        lamp(2.4, 0.08),
      )
      row(7, 1.0, (x, i) =>
        k.put('gem', x, 0.12, 0.62, 0.17, 0.17, 0.3 + (3 - Math.abs(i - 3)) * 0.13, BLUES[i % 4]!, ICE),
      )
      board(k, 0, -0.24, 0.58, 0.44, 0.1, '#fbfaf4', BRIGHT[1]!)
    },
    { most: 1, shine: [[0, -0.8, 0.1, 1.1]] },
  ),
]

const wonders = [
  thing(
    'Mammoth in an ice cube',
    'flat',
    1.7,
    2.6,
    1,
    (k) => {
      // Best before: 11,000 B.C.
      const [c, d] = ['#7a4f34', '#5f3c28']
      k.put('box', 0, 0, -0.5, 3.0, 2.3, 0.6, SNOW, SMOOTH)
      // Only the edges of the cube: the inside would hide the guest of honor.
      const [w, e, h] = [2.7, 1.9, 2.4]
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        k.put('box', (x * w) / 2, (y * e) / 2, 0.08, 0.2, 0.2, h, BLUES[0]!, ICE)
      }
      for (const z of [0.08, h]) {
        for (const y of [-1, 1]) {
          k.put('box', 0, (y * e) / 2, z, w, 0.18, 0.18, BLUES[2]!, ICE)
        }
        for (const x of [-1, 1]) {
          k.put('box', (x * w) / 2, 0, z, 0.18, e, 0.18, BLUES[2]!, ICE)
        }
      }
      k.put('box', 0, e / 2, 0.1, w, 0.05, h, BLUES[1]!, ICE).put(
        'box',
        0,
        0,
        h + 0.12,
        w * 1.04,
        e * 1.06,
        0.1,
        BLUES[1]!,
        ICE,
      )
      cap(k, 0.3, 0.1, h + 0.16, 1.9, 1.4, 0.3)
      k.put('ball', 0.16, 0, 1.24, 1.5, 0.9, 1.1, c)
        .put('ball', 0.0, 0, 1.6, 0.8, 0.7, 0.66, c)
        .put('ball', -0.68, 0, 1.56, 0.66, 0.6, 0.74, c)
        .put('ball', -0.68, 0, 1.92, 0.4, 0.4, 0.3, d)
      for (const [x, y] of [
        [-0.3, -0.26],
        [-0.3, 0.26],
        [0.6, -0.26],
        [0.6, 0.26],
      ] as const) {
        k.put('stub', x, y, 0.1, 0.34, 0.34, 0.9, d).put('ring', x, y, 0.1, 0.36, 0.36, 0.06, BONE)
      }
      k.put('weep', 0.16, 0, 0.66, 1.4, 0.94, 0.5, d)
      for (let i = 0; i < 6; i++) {
        const at = (t: number): [number, number, number] => [
          -0.92 - 0.24 * Math.sin(t * 2.6),
          0,
          1.4 - t * 1.1 + (t > 0.7 ? (t - 0.7) * 0.8 : 0),
        ]
        k.bar('cyl', at(i / 6), at((i + 1.1) / 6), 0.24 - i * 0.022, c)
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const at = (t: number): [number, number, number] => [
            -0.86 - 0.36 * Math.sin(t * 2.7),
            s * (0.2 + 0.2 * Math.sin(t * 3)),
            1.36 - 0.9 * Math.sin(t * 1.9) + t * t * 0.7,
          ]
          k.bar('cyl', at(i / 7), at((i + 1.1) / 7), 0.13 - i * 0.012, BONE)
        }
        k.put('ball', -0.5, s * 0.36, 1.6, 0.3, 0.1, 0.4, d, MATTE, s * 0.4).put(
          'ball',
          -0.92,
          s * 0.2,
          1.68,
          0.07,
          0.06,
          0.08,
          '#1c1a18',
        )
      }
      k.bar('cyl', [0.86, 0, 1.3], [0.98, 0, 0.8], 0.06, d)
      board(k, 0, -1.2, 0.2, 0.9, 0.2, '#fbfaf4', '#33404a')
      for (const s of [-1, 1]) {
        k.put('box', s * 0.4, -1.18, -0.2, 0.04, 0.04, 0.42, WOOD)
      }
    },
    { most: 1, shine: [[0, -1.3, 0.3, 1.3]] },
  ),
  thing(
    'Icebreaker in the ice',
    'flat',
    3.0,
    2.9,
    1,
    (k) => {
      // Went to break the ice. Is on good terms with it now.
      const t = turned(0, 0.05, -0.07)
      k.put('hull', 0, 0, -0.5, 5.0, 1.5, 1.4, RED, SMOOTH, t)
        .put('hull', 0, 0, -0.52, 5.06, 1.54, 0.86, '#2a3038', SMOOTH, t)
        .put('box', -0.42, 0, 0.74, 4.0, 1.42, 0.06, '#8a7a5a', PLANKS, t)
      k.put('house', -0.7, 0, 0.72, 1.5, 0.96, 0.46, '#f4f2ea', face(0, 5, 0.46, 0.3, 0.7))
        .put('house', -0.7, 0, 1.18, 1.2, 0.86, 0.4, '#f4f2ea', face(0, 5, 0.4, 0.3, 0.7))
        .put('house', -0.6, 0, 1.58, 0.8, 0.96, 0.34, '#f4f2ea', face(1, 5, 0.34, 0.2, 1))
        .put('box', -0.6, 0, 1.92, 0.94, 1.1, 0.05, RED, SMOOTH)
        .put('tube', -1.2, 0, 1.56, 0.36, 0.3, 0.56, '#e8b02e', SMOOTH)
        .put('tube', -1.2, 0, 1.96, 0.37, 0.31, 0.12, '#2a3038', SMOOTH)
      k.put('cyl', -0.6, 0, 1.96, 0.05, 0.05, 0.9, '#f4f2ea')
        .bar('cyl', [-0.6, -0.3, 2.5], [-0.6, 0.3, 2.5], 0.025, '#f4f2ea')
        .put('ball', -0.6, 0, 2.2, 0.16, 0.16, 0.16, '#fbfaf4')
      k.bar('box', [0.7, 0, 0.78], [1.5, 0, 1.6], 0.09, '#e8b02e')
        .bar('cyl', [1.5, 0, 1.58], [1.5, 0, 0.9], 0.014, '#2a3038')
        .put('box', 0.7, 0, 0.72, 0.26, 0.26, 0.3, '#e8b02e', SMOOTH)
      for (const [x, y, a, s] of [
        [2.0, 0.6, 0.6, 0.9],
        [2.4, -0.4, -0.5, 0.9],
        [1.3, -0.95, -1.3, 0.8],
        [0.3, -1.0, -1.6, 0.7],
        [-0.9, -1.0, -1.7, 0.8],
        [-2.0, -0.85, -2.2, 0.8],
        [-2.6, 0.2, 3.1, 0.7],
        [1.1, 1.0, 1.3, 0.8],
        [-0.4, 1.0, 1.6, 0.7],
        [-1.7, 0.95, 2.1, 0.8],
      ] as const) {
        k.put('shard', x, y, -0.2, s, s * 0.5, s, BLUES[Math.round(Math.abs(x * 7)) % 4]!, ICE, tip(a, 0.6))
      }
      k.put('tube', 0, 0, -0.3, 5.7, 3.0, 0.32, '#e4f2f8', SMOOTH)
      cap(k, 0.1, -0.3, 0.74, 0.9, 0.5, 0.14)
      penguin(k, 1.0, -1.25, 0.02, 0.36, -1.2)
      penguin(k, 1.25, -1.2, 0.02, 0.3, -2)
      rope(k, [-0.6, -0.46, 1.92], [1.9, -0.1, 1.1], 0.16, 0.014, '#2a3038', 9, (x, y, z, i) =>
        k.put('ball', x, y, z - 0.04, 0.08, 0.08, 0.1, BRIGHT[i % 4]!, lamp(4.5, 0.2)),
      )
    },
    {
      most: 1,
      shine: [
        [-0.7, -1.2, 0.2, 1.3],
        [1.6, -1.2, 0.2, 0.8],
      ],
    },
  ),
  thing(
    'Palace of the snow queen',
    'flat',
    2.3,
    4.6,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 3.6, 3.0, 0.66, SNOW, SMOOTH).put('shard', 0, 0.2, 0.0, 2.4, 2.0, 2.0, BLUES[1]!, ICE)
      const spike = (x: number, y: number, w: number, h: number, i: number) => {
        k.put('hex', x, y, 0.1, w, w, h, BLUES[i % 4]!, ICE)
          .put('ring', x, y, 0.1 + h * 0.72, w * 1.24, w * 1.24, 0.09, SNOW, SMOOTH)
          .put('gem', x, y, 0.1 + h - 0.04, w * 1.16, w * 1.16, w * 2.4, BLUES[(i + 2) % 4]!, ICE)
        for (const a of [-1.9, -1.2]) {
          k.put(
            'box',
            x + Math.cos(a) * w * 0.43,
            y + Math.sin(a) * w * 0.43,
            0.1 + h * 0.4,
            0.1,
            0.06,
            0.24,
            '#aef0ff',
            lamp(3, 0.1),
            a + Math.PI / 2,
          )
        }
      }
      spike(0, 0.3, 0.9, 2.4, 2)
      spike(-0.9, 0.1, 0.56, 1.5, 0)
      spike(0.9, 0.1, 0.56, 1.7, 1)
      spike(-1.35, 0.7, 0.42, 1.0, 3)
      spike(1.35, 0.7, 0.42, 1.1, 0)
      spike(-0.5, -0.7, 0.36, 0.86, 1)
      spike(0.5, -0.7, 0.36, 0.86, 3)
      k.put('box', 0, -0.74, 0.1, 0.8, 0.2, 0.7, BLUES[2]!, ICE)
        .put('arch', 0, -0.86, 0.1, 0.56, 0.12, 0.72, SNOW, SMOOTH)
        .put('box', 0, -0.85, 0.1, 0.36, 0.08, 0.52, '#bff4ff', lamp(2.6, 0.12))
      for (let i = 0; i < 5; i++) {
        k.put(
          'box',
          0,
          -1.0 - i * 0.14,
          -0.1,
          0.9 + i * 0.12,
          0.15,
          0.24 - i * 0.045,
          i % 2 !== 0 ? SNOW : BLUES[2]!,
          SMOOTH,
        )
      }
      for (const s of [-1, 1]) {
        statue(k, s * 0.9, -1.2, 0.1, 0.6, BLUES[2]!, ICE)
      }
    },
    {
      most: 1,
      shine: [
        [0, -1.6, 0.2, 1.4],
        [1.2, -1.2, 0.2, 0.8],
        [-1.2, -1.2, 0.2, 0.8],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const TRACK = '#2a3038'
const track = (y: number, l: number, h: number) => [
  slab(0, y, 0, l * 0.8, 0.1, l, 0.1, h * 0.5, TRACK),
  slab(0, y, h * 0.5, l, 0.1, l * 0.86, 0.1, h * 0.5, TRACK),
  ...[-0.32, -0.11, 0.11, 0.32].map((u) =>
    can(u * l, y + Math.sign(y) * 0.045, h * 0.45, h * 0.28, 0.03, 'y', '#9aa4ae', 8),
  ),
]
const crawler = () =>
  merge([
    ...track(0.17, 0.96, 0.17),
    ...track(-0.17, 0.96, 0.17),
    slab(0, 0, 0.14, 0.94, 0.3, 0.98, 0.42, 0.14, WHITE),
    slab(0.04, 0, 0.28, 0.82, 0.4, 0.68, 0.34, 0.17, ...glassy),
    slab(0.03, 0, 0.45, 0.72, 0.36, 0.68, 0.32, 0.03, WHITE),
    ...[-1, 1].flatMap((s) =>
      [-0.16, 0.12].map((x) => slab(x, s * 0.186, 0.28, 0.05, 0.02, 0.05, 0.02, 0.17, WHITE, 0, -s * 0.03)),
    ),
    box(-0.1, 0, 0.48, 0.36, 0.26, 0.05, '#8a6a50'),
    orb(-0.12, 0, 0.55, 0.3, 0.2, 0.1, SNOW),
    box(0.27, 0, 0.485, 0.05, 0.09, 0.035, '#ffb040', -11),
    pipe(-0.38, 0.13, 0.4, -0.38, 0.13, 0.66, TRACK, 0.008),
    box(-0.355, 0.13, 0.6, 0.07, 0.006, 0.05, '#e8b02e'),
    ...lamps(0.5, 0.14, 0.18, -0.505),
  ])
const dogsled = () =>
  merge([
    // Horsepower: none. Dog power: four.
    ...[0.14, 0.38].flatMap((x) =>
      [-0.07, 0.07].flatMap((y, i) => {
        const c = (i !== 0 ? x > 0.2 : x < 0.2) ? '#5a626c' : '#d8d2c4'
        return [
          orb(x, y, 0.13, 0.17, 0.075, 0.09, c),
          orb(x + 0.09, y, 0.19, 0.075, 0.06, 0.07, c),
          orb(x + 0.125, y, 0.175, 0.05, 0.03, 0.03, '#f8f4ec'),
          pipe(x - 0.08, y, 0.15, x - 0.13, y, 0.23, c, 0.016),
          ...[-0.05, 0.05].map((u) => box(x + u, y, 0, 0.02, 0.05, 0.1, c)),
        ]
      }),
    ),
    pipe(0.46, 0, 0.13, -0.08, 0, 0.12, '#c8342e', 0.006),
    ...[-1, 1].flatMap((s) => [
      pipe(-0.5, s * 0.1, 0.02, -0.08, s * 0.1, 0.02, WHITE, 0.012),
      pipe(-0.08, s * 0.1, 0.02, 0.0, s * 0.08, 0.12, WHITE, 0.012),
      pipe(-0.44, s * 0.1, 0.02, -0.46, s * 0.09, 0.32, WHITE, 0.01),
    ]),
    pipe(-0.46, -0.09, 0.32, -0.46, 0.09, 0.32, WHITE, 0.012),
    box(-0.22, 0, 0.07, 0.4, 0.2, 0.02, WHITE),
    slab(-0.24, 0, 0.09, 0.26, 0.17, 0.22, 0.14, 0.09, '#2f6fa8'),
    orb(-0.12, 0, 0.17, 0.12, 0.13, 0.1, '#e8b02e'),
    slab(-0.5, 0, 0.05, 0.07, 0.11, 0.07, 0.13, 0.27, '#c8342e'),
    orb(-0.5, 0, 0.36, 0.1, 0.1, 0.1, '#8a6a4a'),
    orb(-0.475, 0, 0.36, 0.06, 0.065, 0.07, '#c98f68'),
  ])
const snowmobile = () =>
  merge([
    slab(-0.16, 0, 0.0, 0.5, 0.13, 0.56, 0.13, 0.1, TRACK),
    slab(0.12, 0, 0.09, 0.44, 0.2, 0.3, 0.14, 0.11, WHITE, 0.2),
    slab(0.15, 0, 0.2, 0.1, 0.16, 0.03, 0.12, 0.09, '#9fc8d8', -0.4),
    box(-0.18, 0, 0.12, 0.34, 0.12, 0.07, '#2a3038'),
    ...[-1, 1].flatMap((s) => [
      box(0.24, s * 0.14, 0, 0.32, 0.045, 0.014, WHITE),
      pipe(0.4, s * 0.14, 0.01, 0.46, s * 0.14, 0.06, WHITE, 0.018),
      pipe(0.24, s * 0.14, 0.02, 0.2, s * 0.06, 0.13, '#8a949e', 0.01),
    ]),
    pipe(0.0, 0, 0.18, -0.072, 0, 0.238, '#2a3038', 0.01),
    pipe(-0.072, -0.078, 0.238, -0.072, 0.078, 0.238, '#2a3038', 0.008),
    ...rider(-0.16, 0, 0.19, '#e8b02e', undefined, [-0.076, 0.062, 0.242], [-0.076, -0.062, 0.242]),
    orb(-0.155, 0, 0.375, 0.1, 0.1, 0.09, '#2a3038'),
    box(0.335, 0, 0.13, 0.012, 0.09, 0.03, '#fff4d0', -16),
    box(-0.44, 0, 0.06, 0.012, 0.09, 0.03, '#e8342a', -13),
  ])
const rides: Array<Ride> = [
  {
    name: 'Snow crawler',
    as: 'van',
    weight: 3,
    near: crawler,
    far: () =>
      merge([
        box(0, 0, 0, 0.96, 0.42, 0.15, TRACK),
        box(0, 0, 0.15, 0.94, 0.4, 0.15, WHITE),
        box(0.02, 0, 0.3, 0.74, 0.37, 0.16, '#121a28'),
        box(0.02, 0, 0.46, 0.7, 0.34, 0.03, WHITE),
      ]),
    colors: ['#f0862e', RED, '#e8b02e'],
  },
  {
    name: 'Dog sled',
    as: 'van',
    weight: 2,
    near: dogsled,
    far: () =>
      merge([
        box(0.26, 0, 0.04, 0.44, 0.2, 0.16, '#8a8a88'),
        box(-0.24, 0, 0.02, 0.36, 0.2, 0.16, '#2f6fa8'),
        box(-0.5, 0, 0.05, 0.08, 0.12, 0.36, '#c8342e'),
      ]),
    colors: [WOOD, '#a8845a'],
  },
  {
    name: 'Snowmobile',
    as: 'car',
    weight: 3,
    near: snowmobile,
    far: () =>
      merge([
        box(-0.1, 0, 0, 0.6, 0.14, 0.12, TRACK),
        box(0.14, 0, 0.08, 0.36, 0.2, 0.14, WHITE),
        box(-0.15, 0, 0.19, 0.08, 0.12, 0.22, '#e8b02e'),
      ]),
    colors: BRIGHT,
  },
]
/** What closes a kayak in front and behind: as wide as the boat where one sits, a point at its end, a ridge down the middle. */
const deck = (s: number) =>
  faces(
    [
      [s * 0.08, -s * 0.079, 0.076],
      [s * 0.2, -s * 0.079, 0.076],
      [s * 0.49, 0, 0.114],
      [s * 0.2, s * 0.079, 0.076],
      [s * 0.08, s * 0.079, 0.076],
      [s * 0.1, 0, 0.1],
    ],
    [
      [0, 1, 5],
      [1, 2, 5],
      [2, 3, 5],
      [3, 4, 5],
      [4, 0, 5],
    ],
    WHITE,
  )
const boats: Array<Boat> = [
  {
    name: 'Kayak',
    half: 0.5,
    v: 0.36,
    turn: 0.7,
    wake: 0.3,
    size: 1,
    each: 22,
    most: 4,
    colors: BRIGHT,
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.5, 0.012, 0.11, 0.05],
            [-0.2, 0.08, 0.075, -0.04],
            [0.2, 0.08, 0.075, -0.04],
            [0.5, 0.012, 0.12, 0.05],
          ],
          '#f4f2ea',
          0.07,
          '#2a3038',
        ),
        ...[-1, 1].map((s) => deck(s)),
        ...rider(-0.02, 0, 0.05, '#c8342e', undefined, [0.062, 0.066, 0.118], [0.062, -0.066, 0.156]),
        pipe(0.062, -0.26, 0.212, 0.062, 0.26, 0.062, '#c8a86a', 0.008),
        orb(0.062, -0.27, 0.215, 0.02, 0.1, 0.05, WHITE),
        orb(0.062, 0.27, 0.06, 0.02, 0.1, 0.05, WHITE),
      ]),
  },
  {
    name: 'Little icebreaker',
    half: 0.86,
    v: 0.22,
    turn: 0.2,
    wake: 0.9,
    size: 1,
    each: 80,
    most: 1,
    colors: [RED, '#f0862e'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.86, 0.2, 0.26, -0.06],
            [-0.3, 0.27, 0.24, -0.12],
            [0.35, 0.25, 0.27, -0.1],
            [0.86, 0.02, 0.36, 0.06],
          ],
          '#8a7a5a',
          0.17,
          '#f4f2ea',
        ),
        box(-0.3, 0, 0.17, 0.66, 0.36, 0.2, '#f4f2ea'),
        box(-0.3, 0, 0.25, 0.665, 0.365, 0.07, '#22303c', 0.5),
        box(-0.22, 0, 0.37, 0.4, 0.38, 0.16, '#f4f2ea'),
        slab(-0.2, 0, 0.42, 0.4, 0.385, 0.4, 0.385, 0.08, '#22303c', 0, 0),
        box(-0.22, 0, 0.53, 0.46, 0.44, 0.02, WHITE),
        can(-0.52, 0, 0.5, 0.085, 0.3, 'z', '#e8b02e', 10),
        can(-0.52, 0, 0.62, 0.088, 0.06, 'z', '#2a3038', 10),
        pipe(-0.2, 0, 0.54, -0.2, 0, 0.86, '#f4f2ea', 0.012),
        pipe(0.2, 0, 0.18, 0.5, 0, 0.5, '#e8b02e', 0.018),
        box(0.2, 0, 0.17, 0.1, 0.1, 0.12, '#e8b02e'),
      ]),
  },
  {
    name: 'Drifting committee',
    half: 0.4,
    v: 0.05,
    turn: 0.15,
    wake: 0,
    size: 1,
    each: 40,
    most: 3,
    colors: ['#e4f4fa'],
    model: () =>
      merge([
        can(0, 0, -0.03, 0.4, 0.14, 'z', '#8accea', 8, 0, 0.32),
        can(0, 0, 0.05, 0.38, 0.03, 'z', WHITE, 8),
        ...(
          [
            [0.05, 0.06, 0],
            [-0.12, -0.05, 0.6],
            [0.12, -0.14, -0.8],
          ] as const
        ).flatMap(([x, y, a]) => [
          orb(x, y, 0.16, 0.12, 0.12, 0.22, '#23282f'),
          orb(x + Math.cos(a) * 0.02, y + Math.sin(a) * 0.02, 0.15, 0.105, 0.105, 0.19, '#f8f6f0'),
          orb(x, y, 0.29, 0.085, 0.085, 0.08, '#23282f'),
          pipe(
            x + Math.cos(a) * 0.03,
            y + Math.sin(a) * 0.03,
            0.29,
            x + Math.cos(a) * 0.075,
            y + Math.sin(a) * 0.075,
            0.28,
            '#f0962e',
            0.01,
          ),
        ]),
      ]),
  },
]
const clothes: Clothes = {
  shirts: [RED, '#2f6fa8', '#e8b02e', '#2f8a6a', '#f0862e', '#7a4a8a', '#f4f2ea', '#3a444e', '#d85a7a'],
  hats: [
    {
      name: 'Fur hood',
      share: 0.4,
      colors: [RED, '#2f6fa8', '#e8b02e', '#5a4a3a', '#2f8a6a'],
      model: () =>
        merge([
          orb(-0.032, 0, 0.348, 0.096, 0.112, 0.124, WHITE),
          hoop(0, 0, 0, 0.047, 0.014, '#e8dcc4', 12)
            .rotateY(Math.PI / 2)
            .translate(0.004, 0, 0.345),
          slab(-0.03, 0, 0.27, 0.09, 0.13, 0.08, 0.1, 0.03, WHITE),
        ]),
    },
    {
      name: 'Pompom hat',
      share: 0.3,
      colors: BRIGHT,
      model: () =>
        merge([
          orb(-0.002, 0, 0.374, 0.1, 0.098, 0.09, WHITE),
          hoop(0, 0, 0.36, 0.045, 0.012, '#fbfaf4'),
          orb(0, 0, 0.43, 0.045, 0.045, 0.045, '#fbfaf4'),
        ]),
    },
    {
      name: 'Snow goggles',
      share: 0.15,
      colors: ['#f0862e', '#2f6fa8'],
      model: () =>
        merge([
          hoop(0, 0, 0.352, 0.044, 0.007, WHITE),
          box(0.038, 0, 0.334, 0.022, 0.076, 0.036, '#2a3038'),
          box(0.05, 0, 0.338, 0.006, 0.066, 0.026, WHITE),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'tundra', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
