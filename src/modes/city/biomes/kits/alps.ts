import { PINE } from '../../ground/flora'
import { face } from '../../places/houses'
import {
  BLOCKS,
  type Kit,
  lamp,
  MATTE,
  METAL,
  PLANKS,
  RIBS,
  SLATES,
  SMOOTH,
  STRIPES,
  type Style,
} from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ACROSS,
  ALONG,
  around,
  barrel,
  blank,
  board,
  type Boat,
  chimney,
  type Clothes,
  corners,
  door,
  flag,
  flowerBox,
  foot,
  footRound,
  kit,
  lantern,
  logs,
  lot,
  type Pack,
  pane,
  post,
  type Ride,
  row,
  SNOW,
  snowRoof,
  steps,
  thing,
  towerFace,
  tree,
  turned,
} from './parts'
import { BRAKE, can, farBody, glassy, HEAD, hoop, hullOf, lamps, orb, pipe, rider, tires, WHITE } from './rolling'

/* Alps: dark wood over white walls, flower boxes, snow on everything that holds still. */

const WOOD = '#6e4628'
const DARK = '#4a3020'
const PALE = '#a3764a'
const WALL = '#f0e8d8'
const STONE = '#8b9098'
const ROCK = ['#7b828c', '#8d949d', '#6b727c', '#9aa0a8']
const PINES = ['#2f5a45', '#2a5240', '#376549']
const TIMBER: Style = face(0, 6, 0.42, 0.34, 0.6)
const snowball = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number) =>
  k.put('ball', x, y, z, w, d, h, SNOW, SMOOTH)
/** A balcony along the front: boards, a rail, and geraniums. */
const balcony = (k: Kit, y: number, z: number, w: number, flowers = '#d8344a', x = 0) => {
  k.put('box', x, y - 0.1, z, w, 0.22, 0.03, WOOD, PLANKS)
    .put('box', x, y - 0.2, z + 0.03, w, 0.02, 0.13, PALE, STRIPES)
    .put('box', x, y - 0.2, z + 0.15, w * 1.01, 0.035, 0.025, DARK)
  flowerBox(k, x, y - 0.23, z + 0.09, w * 0.9, flowers, DARK)
}

const trees = [
  tree('Snowy spruce', 0.56, 2.05, 6, (k, rng) => {
    k.plant('spruce', 0, 0, -0.03, rng.range(1.65, 2.05), rng.pick(PINE), {
      bark: '#5b4636',
      snow: rng.chance(0.75) ? rng.range(0.4, 0.75) : 0,
      wide: rng.range(0.92, 1.12),
    })
  }),
  tree('Larch in gold', 0.54, 1.95, 2, (k, rng) => {
    k.plant('larch', 0, 0, -0.03, rng.range(1.65, 1.95), rng.pick(['#d3a13a', '#c9923a', '#dcb04a', '#a5a044']), {
      bark: '#6a5444',
      snow: rng.chance(0.4) ? 0.3 : 0,
    })
  }),
  tree('Stone pine', 0.38, 1.6, 2, (k, rng) => {
    k.plant('arolla', 0, 0, -0.03, rng.range(1.3, 1.6), rng.pick(['#4d734c', '#557a54']), {
      bark: '#7d6858',
      snow: rng.range(0.1, 0.4),
      wide: 1.1,
    })
  }),
  tree(
    'Lightning pine',
    0.42,
    1.5,
    1,
    (k, rng) => {
      // Hit once. It says it could happen to anybody.
      k.plant('snag', 0, 0, -0.03, 1.5, '#8a7c6c', { bark: '#a3917c', wide: 1.1 })
      k.plant('mugo', 0.24, 0.12, -0.02, 0.26, rng.pick(PINES), { snow: 0.35, wide: 0.7 })
      snowball(k, 0.02, 0, -0.02, 0.44, 0.4, 0.16)
    },
    'slope',
    3,
  ),
  tree('Young firs', 0.46, 0.82, 3, (k, rng) => {
    for (const [x, y, s] of [
      [0, 0, 0.8],
      [0.26, -0.12, 0.5],
      [-0.24, -0.1, 0.62],
      [0.1, 0.26, 0.42],
    ] as const) {
      k.plant('spruce', x, y, -0.03, s, rng.pick(PINE), { snow: 0.5, wide: 1.25, bark: '#5b4636', turn: x * 9 })
    }
  }),
]

const plants = [
  thing('Edelweiss', 'slope', 0.26, 0.2, 3, (k, rng) => {
    k.plant('grass', 0, 0, -0.07, 0.21, '#8fa07a', { wide: 1.5 })
    for (let i = 0; i < 6; i++) {
      const [x, y, z] = [rng.range(-0.15, 0.15), rng.range(-0.15, 0.15), rng.range(0.13, 0.2)]
      k.put('cyl', x, y, -0.08, 0.01, 0.01, z + 0.06, '#8fa07a')
        .put('agave', x, y, z - 0.03, 0.12, 0.12, 0.04, '#f6f4ea')
        .put('ball', x, y, z, 0.03, 0.03, 0.026, '#e8c84a')
    }
  }),
  thing('Gentians', 'slope', 0.28, 0.17, 3, (k) => {
    k.plant('tulips', 0, 0, -0.08, 0.23, '#6f8f4a', { second: '#2f4fd0', wide: 1.3 }).plant(
      'tulips',
      0.1,
      0.06,
      -0.08,
      0.25,
      '#6f8f4a',
      { second: '#4a6ae8', turn: 2 },
    )
  }),
  thing('Alpine roses', 'slope', 0.42, 0.44, 3, (k, rng) => {
    k.plant('azalea', 0, 0, -0.1, rng.range(0.4, 0.5), '#3f6540', {
      second: rng.pick(['#e0517e', '#d83a68', '#ee7a9c']),
    })
  }),
  thing('Hay on a pole', 'flat', 0.26, 0.92, 2, (k) => {
    k.put('cyl', 0, 0, -0.2, 0.04, 0.04, 1.12, DARK)
      .put('thatch', 0, 0, 0.06, 0.48, 0.44, 0.76, '#c9ae62')
      .put('thatch', 0, 0, 0.42, 0.34, 0.34, 0.44, '#d6bd72', MATTE, 0.5)
      .put('bough', 0, 0, 0.6, 0.12, 0.12, 0.3, DARK)
  }),
  thing('Creeping pine', 'slope', 0.56, 0.44, 3, (k, rng) => {
    const c = rng.pick(['#3f6240', '#456a46', '#375a3c'])
    for (const [x, y, s] of [
      [0, 0, 0.5],
      [0.24, 0.1, 0.36],
      [-0.26, 0.06, 0.38],
    ] as const) {
      k.plant('mugo', x, y, -0.08, s, c, { snow: 0.45, turn: x * 7 })
    }
  }),
  thing('Snow crocus', 'slope', 0.24, 0.15, 2, (k, rng) => {
    snowball(k, 0, 0, -0.02, 0.5, 0.44, 0.09)
    for (let i = 0; i < 7; i++) {
      const [x, y] = [Math.cos(i * 2.4) * 0.04 * (i ** 0.7 + 0.6), Math.sin(i * 2.4) * 0.04 * (i ** 0.7 + 0.6)]
      k.put('onion', x, y, 0.02, 0.05, 0.05, rng.range(0.1, 0.13), i % 3 !== 0 ? '#8a5ac8' : '#e8dcfa').put(
        'cyl',
        x,
        y,
        -0.03,
        0.014,
        0.014,
        0.07,
        '#6f9142',
      )
    }
  }),
]

const rocks = [
  thing('Granite teeth', 'slope', 0.6, 1.4, 3, (k, rng) => {
    for (const [x, y, w, h, t] of [
      [0, 0, 0.62, 1.55, 0],
      [0.32, -0.1, 0.46, 1.05, 1],
      [-0.32, -0.06, 0.5, 0.86, 2],
      [0.06, 0.28, 0.5, 1.2, 3],
    ] as const) {
      k.put('shard', x, y, -0.2, w, w * 0.9, h, ROCK[(t + rng.int(0, 1)) % 4]!, MATTE, t * 1.3)
      k.put('lumps', x + 0.03, y + 0.04, h * 0.62 - 0.2, w * 0.4, w * 0.34, 0.12, SNOW)
    }
  }),
  thing('Snowed-in boulder', 'slope', 0.5, 0.56, 4, (k, rng) => {
    k.put('rock', 0, 0, -0.16, 0.86, 0.74, 0.7, rng.pick(ROCK))
    snowball(k, 0.01, 0.02, 0.42, 0.62, 0.54, 0.24)
    snowball(k, -0.24, 0.16, 0, 0.5, 0.44, 0.2)
  }),
  thing(
    'Cairn',
    'slope',
    0.22,
    0.62,
    1,
    (k) => {
      let z = -0.1
      for (const [i, w] of [0.4, 0.33, 0.27, 0.2, 0.14].entries()) {
        k.put('rock', (i % 2) * 0.02, 0, z, w, w * 0.9, 0.2, ROCK[i % 4]!, MATTE, i * 1.7)
        z += 0.135
      }
    },
    { most: 4 },
  ),
  thing(
    'Stone with a cross',
    'slope',
    0.5,
    1.6,
    1,
    (k) => {
      k.put('rock', 0, 0, -0.2, 0.96, 0.84, 0.86, ROCK[1]!)
        .put('box', 0, 0, 0.5, 0.06, 0.06, 1.06, WOOD)
        .put('box', 0, 0, 1.2, 0.44, 0.06, 0.06, WOOD)
      snowball(k, 0.08, 0.06, 0.54, 0.6, 0.5, 0.18)
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.02, 0, 1.24], [s * 0.36, s * 0.2, 0.46], 0.01, '#9aa2a8')
      }
    },
    { most: 1 },
  ),
  thing('Scree', 'slope', 0.62, 0.3, 3, (k, rng) => {
    k.put('heap', 0, 0, -0.1, 1.1, 0.9, 0.3, '#7f868f')
    for (let i = 0; i < 9; i++) {
      const [a, r, s] = [i * 2.4, 0.06 + i * 0.055, rng.range(0.12, 0.24)]
      k.put(
        'rock',
        Math.cos(a) * r,
        Math.sin(a) * r * 0.86,
        0.12 - r * 0.32,
        s,
        s * 0.85,
        s * 0.9,
        ROCK[i % 4]!,
        MATTE,
        i,
      )
    }
  }),
  thing('Icicles', 'cliff', 0.56, 0.9, 3, (k, rng) => {
    k.put('rock', 0, 0.04, 0.42, 1.06, 0.5, 0.36, ROCK[2]!).put('lumps', 0, -0.04, 0.64, 0.98, 0.44, 0.24, SNOW)
    row(8, 0.86, (x) => {
      const h = rng.range(0.24, 0.58)
      k.put('cone', x, -0.12 + rng.range(-0.05, 0.03), 0.52, 0.085, 0.085, -h, '#cfe6f4', [0, 0, 0.12, 0.1])
    })
  }),
]

const props = [
  thing(
    'Snowman',
    'flat',
    0.3,
    0.66,
    2,
    (k, rng) => {
      // The nose is a center drill. They ran out of carrots.
      snowball(k, 0, 0, 0.12, 0.4, 0.4, 0.38)
      snowball(k, 0, 0, 0.35, 0.28, 0.28, 0.27)
      snowball(k, 0, 0, 0.51, 0.19, 0.19, 0.19)
      k.bar('cone', [0, -0.07, 0.51], [0, -0.19, 0.505], 0.05, '#e0792c', METAL)
        .put('cyl', 0, 0, 0.585, 0.24, 0.24, 0.02, '#23252a')
        .put('cyl', 0, 0, 0.59, 0.15, 0.15, 0.13, '#23252a')
        .put('ring', 0, 0, 0.41, 0.23, 0.23, 0.05, rng.pick(['#c8342f', '#2f6fb0', '#3f8f4a']))
        .put('box', 0.06, -0.12, 0.28, 0.05, 0.03, 0.15, '#c8342f', SMOOTH)
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.12, 0, 0.38], [s * 0.32, -0.04, 0.5], 0.016, DARK).put(
          'ball',
          s * 0.04,
          -0.083,
          0.545,
          0.022,
          0.022,
          0.022,
          '#1a1a1c',
        )
      }
    },
    { most: 4 },
  ),
  thing(
    'Snow lantern',
    'flat',
    0.16,
    0.95,
    4,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.055, 0.055, 1.12, DARK).put('box', 0.07, 0, 0.86, 0.2, 0.045, 0.045, DARK)
      lantern(k, 0.14, 0, 0.62, 0.085, '#ffc86a', DARK, 6)
      snowball(k, 0.04, 0, 0.92, 0.22, 0.09, 0.06)
    },
    { shine: [[0.14, 0, 0, 1]] },
  ),
  thing('Ski rack', 'flat', 0.46, 0.62, 3, (k) => {
    for (const s of [-1, 1]) {
      post(k, s * 0.42, 0, -0.2, 0.42, 0.045, DARK)
    }
    k.put('box', 0, 0, 0.36, 0.9, 0.045, 0.05, WOOD).put('box', 0, 0, 0.12, 0.9, 0.045, 0.04, WOOD)
    ;['#e2483a', '#2f7fd0', '#f0c23a', '#3fa86a', '#e87ab0'].forEach((c, i) => {
      for (const s of [-0.025, 0.025]) {
        k.put('box', -0.32 + i * 0.16 + s, -0.05, -0.02, 0.032, 0.014, 0.64, c, SMOOTH, turned(0, -0.13))
      }
    })
  }),
  thing('Log pile', 'flat', 0.44, 0.44, 3, (k) => {
    logs(k, 0, 0, -0.03, 0.74, 0.12, 4)
    snowball(k, 0, 0, 0.4, 0.78, 0.2, 0.09)
    for (const s of [-1, 1]) {
      k.put('cyl', s * 0.3, 0.27, -0.15, 0.04, 0.04, 0.4, DARK)
    }
  }),
  thing(
    'Milk trough',
    'flat',
    0.5,
    0.5,
    2,
    (k) => {
      k.put('cyl', -0.4, 0, 0.12, 0.26, 0.26, 0.8, PALE, PLANKS, ALONG)
        .put('box', 0, 0, 0.2, 0.7, 0.17, 0.06, '#7fb8cc', [0.05, 0, 0.1, 0])
        .put('box', 0.42, 0.04, -0.2, 0.08, 0.08, 0.68, WOOD)
        .bar('cyl', [0.42, 0, 0.36], [0.28, 0, 0.34], 0.03, '#8f969b', METAL)
        .put('cyl', 0.27, 0, 0.2, 0.015, 0.015, 0.14, '#bfe0ee')
      for (const s of [-1, 1]) {
        k.put('box', s * 0.26, 0, -0.2, 0.08, 0.3, 0.26, DARK)
      }
    },
    { most: 3 },
  ),
  thing('Yellow trail sign', 'flat', 0.26, 0.8, 3, (k) => {
    k.put('cyl', 0, 0, -0.2, 0.04, 0.04, 1, '#8f969b', METAL)
    board(k, 0.13, -0.02, 0.6, 0.38, 0.1, '#f0c22a', '#1f1f1f')
    board(k, -0.11, -0.02, 0.48, 0.34, 0.1, '#f0c22a', '#1f1f1f')
    board(k, 0.12, -0.02, 0.36, 0.34, 0.1, '#f0c22a', '#1f1f1f', 0.1)
    snowball(k, 0, 0, 0.8, 0.09, 0.09, 0.05)
  }),
  thing(
    'Snow cannon',
    'flat',
    0.34,
    0.66,
    1,
    (k) => {
      for (const a of [0.5, 2.6, 4.7]) {
        k.bar('cyl', [0, 0, 0.3], [Math.cos(a) * 0.28, Math.sin(a) * 0.28, -0.1], 0.035, '#f0c22a')
      }
      k.put('cyl', 0, 0.16, 0.36, 0.3, 0.3, 0.42, '#f0c22a', MATTE, turned(0, Math.PI / 2 - 0.35))
        .put('ring', 0, -0.2, 0.5, 0.35, 0.35, 0.07, '#e9ecef', MATTE, turned(0, Math.PI / 2 - 0.35))
        .put('cyl', 0, -0.245, 0.515, 0.25, 0.25, 0.02, '#2b2e33', MATTE, turned(0, Math.PI / 2 - 0.35))
    },
    { most: 3 },
  ),
  thing(
    'Fondue table',
    'flat',
    0.48,
    0.42,
    2,
    (k) => {
      k.put('box', 0, 0, 0.22, 0.74, 0.34, 0.035, PALE, PLANKS)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.26, 0, -0.12, 0.05, 0.28, 0.35, WOOD)
          .put('box', 0, s * 0.3, 0.11, 0.74, 0.12, 0.03, WOOD, PLANKS)
          .put('box', s * 0.26, 0, 0.05, 0.05, 0.62, 0.04, WOOD)
          .put('cyl', s * 0.22, -0.06, 0.255, 0.1, 0.1, 0.012, '#f4f0e6')
      }
      k.put('pot', 0, 0, 0.27, 0.15, 0.15, 0.1, '#c8342f')
        .put('cyl', 0, 0, 0.345, 0.1, 0.1, 0.02, '#f2cf5a')
        .put('cyl', 0, 0, 0.25, 0.07, 0.07, 0.03, '#ff9a3a', lamp(3, 0.5))
      for (const a of [0.4, 2, 4]) {
        k.bar('cyl', [0, 0, 0.36], [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.45], 0.01, DARK)
      }
    },
    { most: 3 },
  ),
  thing(
    'Wayside shrine',
    'flat',
    0.24,
    0.9,
    1,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.09, 0.09, 0.62, DARK)
        .put('box', 0, 0, 0.4, 0.26, 0.17, 0.26, WOOD, PLANKS)
        .put('box', 0, -0.08, 0.43, 0.18, 0.02, 0.2, '#f0d9a0', lamp(1.2, 0.05))
      statue1(k)
      snowRoof(k, 0, 0, 0.65, 0.36, 0.3, 0.17, WOOD)
      flowerBox(k, 0, -0.12, 0.36, 0.24, '#e0517e')
    },
    { most: 2, shine: [[0, -0.15, 0.4, 0.4]] },
  ),
  thing('Avalanche fence', 'slope', 0.62, 0.52, 1, (k) => {
    for (const s of [-1, 0, 1]) {
      k.bar('box', [s * 0.5, 0.12, -0.15], [s * 0.5, -0.08, 0.5], 0.05, STONE, METAL).bar(
        'box',
        [s * 0.5, -0.05, 0.38],
        [s * 0.5, -0.34, -0.1],
        0.035,
        STONE,
        METAL,
      )
    }
    for (let i = 0; i < 4; i++) {
      k.put('box', 0, 0.055 - i * 0.042, 0.06 + i * 0.13, 1.16, 0.03, 0.055, '#8a5a3a', PLANKS)
    }
    snowball(k, 0, 0.24, 0, 1.1, 0.4, 0.3)
  }),
  thing('Sled', 'flat', 0.36, 0.2, 2, (k, rng) => {
    for (const s of [-1, 1]) {
      k.put('box', s * 0.11, 0.03, -0.08, 0.025, 0.5, 0.11, DARK).put(
        'horn',
        s * 0.11,
        -0.26,
        0,
        0.16,
        0.18,
        0.2,
        DARK,
        MATTE,
        -Math.PI / 2,
      )
    }
    row(4, 0.21, (x) => k.put('box', x, 0.03, 0.11, 0.055, 0.46, 0.022, rng.pick(['#c8342f', '#d9a04a']), SMOOTH))
    for (const y of [-0.12, 0.18]) {
      k.put('box', 0, y, 0.02, 0.22, 0.03, 0.09, DARK)
    }
  }),
]
function statue1(k: Kit) {
  k.put('taper', 0, -0.095, 0.44, 0.08, 0.02, 0.13, '#3f6fb0', SMOOTH).put(
    'ball',
    0,
    -0.1,
    0.585,
    0.045,
    0.03,
    0.05,
    '#e8c8a0',
  )
}

const houses = [
  lot(
    'Chalet',
    1.5,
    1.35,
    1.42,
    5,
    (k, rng) => {
      const red = rng.pick(['#d8344a', '#e85a7a', '#e8e0f0'])
      foot(k, 1.24, 1.06, STONE, 0.05)
      k.put('house', 0, 0.06, 0.05, 1.2, 0.98, 0.44, WALL, face(0, 1, 0.42, 0.4, 0.5)).put(
        'house',
        0,
        0.06,
        0.49,
        1.24,
        1.02,
        0.42,
        WOOD,
        TIMBER,
      )
      // The gable faces the valley, and the roof comes a long way out over it.
      k.put('roof', 0, 0.06, 0.9, 1.02, 1.24, 0.44, WOOD, PLANKS, Math.PI / 2)
      snowRoof(k, 0, 0.02, 0.86, 1.32, 1.56, 0.46, DARK, PLANKS, Math.PI / 2, 0.84)
      pane(k, 0, -0.45, 1.0, 0.16, 0.14, PALE)
      balcony(k, -0.45, 0.47, 1.2, red)
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.56, -0.44, 0.3], [s * 0.56, -0.62, 0.48], 0.04, WOOD)
      }
      chimney(k, 0.32, 0.26, 1.0, 0.36, STONE)
      snowball(k, 0.32, 0.26, 1.42, 0.15, 0.15, 0.07)
      logs(k, 0.72, 0.1, 0, 0.12, 0.1, 3)
    },
    { shine: [[0, -0.7, 0.3, 0.6]] },
  ),
  lot(
    'Log cabin',
    1.15,
    1.1,
    1.0,
    4,
    (k) => {
      foot(k, 1.06, 0.94, STONE, 0.06)
      for (let i = 0; i < 6; i++) {
        const z = 0.06 + i * 0.088
        for (const s of [-1, 1]) {
          k.put(
            'cyl',
            -0.53,
            s * 0.38 + 0.03,
            z + 0.045,
            0.095,
            0.095,
            1.06,
            i % 2 !== 0 ? '#8a5f3c' : '#96683f',
            MATTE,
            ALONG,
          ).put(
            'cyl',
            s * 0.44,
            -0.44 + 0.03,
            z + (i < 5 ? 0.088 : 0.045),
            0.095,
            0.095,
            0.88,
            i % 2 !== 0 ? '#96683f' : '#8a5f3c',
            MATTE,
            ACROSS,
          )
        }
      }
      k.put('box', 0, 0.03, 0.05, 0.86, 0.74, 0.54, '#7a5234', SMOOTH).put(
        'roof',
        0,
        0.03,
        0.58,
        0.92,
        0.78,
        0.33,
        '#8a5f3c',
        PLANKS,
      )
      snowRoof(k, 0, 0.03, 0.55, 1.16, 1.02, 0.4, DARK)
      k.put('box', -0.12, -0.4, 0.06, 0.24, 0.06, 0.38, DARK, PLANKS)
      pane(k, 0.24, -0.4, 0.22, 0.17, 0.16, PALE)
      pane(k, 0.45, 0.03, 0.22, 0.2, 0.16, PALE, 1)
      chimney(k, -0.3, 0.2, 0.6, 0.38, STONE, 0.17)
      barrel(k, -0.4, -0.44, 0.02, 0.13)
    },
    { shine: [[0.1, -0.6, 0.2, 0.6]] },
  ),
  lot('Granary on stones', 0.98, 1.24, 1.12, 2, (k) => {
    // Mushroom stones: the mice still talk about it.
    corners(0.6, 0.56, (x, y) =>
      k.put('taper', x, y, -0.4, 0.17, 0.17, 0.62, STONE, SMOOTH).put('tube', x, y, 0.22, 0.27, 0.27, 0.05, '#a3a9b0'),
    )
    k.put('box', 0, 0, 0.27, 0.86, 0.8, 0.06, DARK, PLANKS).put('box', 0, 0.02, 0.33, 0.76, 0.7, 0.42, WOOD, PLANKS)
    snowRoof(k, 0, 0, 0.72, 1.0, 0.98, 0.4, DARK, PLANKS, Math.PI / 2)
    k.put('roof', 0, 0.02, 0.74, 0.66, 0.74, 0.34, WOOD, PLANKS, Math.PI / 2)
    door(k, 0, -0.34, 0.34, PALE, 0.22, 0.32)
    for (let i = 0; i < 4; i++) {
      k.put('box', 0, -0.46 - i * 0.055, -0.2, 0.24, 0.07, 0.47 - i * 0.07, PALE)
    }
    k.put('cap', 0.3, -0.38, 0.52, 0.12, 0.12, 0.12, '#c8943c', METAL)
  }),
  lot(
    'Cheese dairy',
    1.5,
    1.2,
    1.2,
    2,
    (k) => {
      foot(k, 1.36, 1.02, STONE, 0.05)
      k.put('house', -0.04, 0.1, 0.05, 1.2, 0.8, 0.62, WALL, face(5, 1, 0.62, 99, 0))
      k.put('house', -0.04, 0.1, 0.62, 1.22, 0.82, 0.12, WOOD, blank(6))
      snowRoof(k, -0.04, 0.1, 0.73, 1.4, 1.08, 0.4, DARK)
      k.put('roof', -0.04, 0.1, 0.74, 1.18, 0.8, 0.32, WOOD, PLANKS)
      k.put('box', -0.04, -0.4, 0.58, 1.2, 0.34, 0.03, '#f0c84a', STRIPES, turned(0, 0.3))
      pane(k, -0.34, -0.3, 0.16, 0.4, 0.28, PALE)
      door(k, 0.16, -0.3, 0.06, '#c8342f', 0.22, 0.4)
      // One wheel in the yard, one over the door, both with holes in them.
      const wheel = (x: number, y: number, z: number, s: number) => {
        k.put('tube', x, y + s * 0.13, z, s, s, s * 0.26, '#f2c84a', SMOOTH, turned(0, Math.PI / 2))
        for (const [a, r, q] of [
          [0.5, 0.26, 0.2],
          [2.4, 0.3, 0.14],
          [4.1, 0.22, 0.24],
          [5.5, 0.34, 0.12],
        ] as const) {
          k.put(
            'cyl',
            x + Math.cos(a) * r * s,
            y - s * 0.12,
            z + Math.sin(a) * r * s,
            q * s,
            q * s,
            0.02,
            '#c8962a',
            MATTE,
            turned(0, Math.PI / 2),
          )
        }
      }
      wheel(0.54, -0.44, 0.24, 0.46)
      wheel(-0.04, -0.36, 0.86, 0.36)
      chimney(k, 0.4, 0.3, 0.86, 0.34, STONE)
    },
    { most: 2, shine: [[-0.2, -0.7, 0.3, 0.9]] },
  ),
  lot(
    'Mountain church',
    1.2,
    1.7,
    2.7,
    1,
    (k) => {
      foot(k, 1.1, 1.6, STONE, 0.05)
      k.put('house', 0, 0.3, 0.05, 0.86, 0.96, 0.7, WALL, face(3, 1, 0.7, 0.34, 0.7))
      snowRoof(k, 0, 0.3, 0.73, 1.1, 1.0, 0.56, '#5a6068', SLATES, Math.PI / 2)
      k.put('roof', 0, 0.3, 0.74, 0.94, 0.84, 0.46, WALL, SMOOTH, Math.PI / 2)
      k.put('box', 0, -0.42, 0, 0.48, 0.48, 1.44, WALL, SMOOTH)
        .put('box', 0, -0.42, 1.44, 0.56, 0.56, 0.05, STONE, SMOOTH)
        .put('box', 0, -0.42, 1.49, 0.42, 0.42, 0.2, WALL, SMOOTH)
      k.put('onion', 0, -0.42, 1.66, 0.56, 0.56, 0.72, '#4f8f7a', SMOOTH)
        .put('cyl', 0, -0.42, 2.34, 0.02, 0.02, 0.32, '#e0b040', METAL)
        .put('box', 0, -0.42, 2.54, 0.12, 0.02, 0.02, '#e0b040', METAL)
        .put('ball', 0, -0.42, 2.38, 0.06, 0.06, 0.06, '#e0b040', METAL)
      k.put('cyl', 0, -0.65, 1.2, 0.3, 0.3, 0.03, '#f8f4ea', lamp(0.9), turned(0, Math.PI / 2))
        .put('box', 0, -0.685, 1.2, 0.018, 0.01, 0.11, '#23252a')
        .put('box', 0.04, -0.685, 1.195, 0.08, 0.01, 0.018, '#23252a')
      for (const s of [-1, 1]) {
        pane(k, s * 0.0 + s * 0.12, -0.66, 0.74, 0.08, 0.2, STONE)
      }
      door(k, 0, -0.66, 0.05, DARK, 0.24, 0.4)
      steps(k, 0, -0.7, 0.05, 1, 0.5, STONE)
    },
    { most: 1 },
  ),
  lot(
    'Hotel Edelweiss',
    2.3,
    1.5,
    2.1,
    1,
    (k) => {
      foot(k, 2.16, 1.34, STONE, 0.06)
      k.put('house', 0, 0.1, 0.05, 2.0, 1.06, 0.46, WALL, face(3, 1, 0.46, 0.4, 0.9))
        .put('house', 0, 0.1, 0.51, 2.04, 1.1, 0.8, WOOD, face(0, 6, 0.4, 0.32, 0.54))
        .put('house', 0, 0.02, 0.51, 0.86, 1.24, 1.02, WALL, face(0, 1, 0.5, 0.3, 0.54))
      snowRoof(k, 0, 0.1, 1.28, 2.26, 1.46, 0.5, DARK)
      snowRoof(k, 0, 0, 1.5, 1.46, 1.1, 0.52, DARK, PLANKS, Math.PI / 2)
      k.put('roof', 0, 0.02, 1.52, 1.24, 0.86, 0.44, WALL, SMOOTH, Math.PI / 2)
      for (const z of [0.52, 0.92]) {
        for (const s of [-1, 1]) {
          balcony(k, -0.45, z, 0.56, '#e85a7a', s * 0.73)
        }
      }
      k.put('agave', 0, -0.62, 1.66, 0.26, 0.26, 0.09, '#fbfaf2', SMOOTH, turned(0, Math.PI / 2)).put(
        'ball',
        0,
        -0.68,
        1.66,
        0.07,
        0.05,
        0.07,
        '#e8c84a',
      )
      board(k, 0, -0.64, 0.5, 0.8, 0.15, '#f0e2c0', '#7a2f24')
      k.put('box', 0, -0.66, 0.46, 0.7, 0.34, 0.03, '#c8342f', STRIPES)
      door(k, 0, -0.62, 0.06, DARK, 0.3, 0.38)
      for (const s of [-1, 1]) {
        flag(k, s * 1.02, -0.6, 0, 1.0, s > 0 ? '#c8342f' : '#f4f0e6', 0.22)
      }
      chimney(k, 0.7, 0.4, 1.5, 0.42, STONE)
      chimney(k, -0.7, 0.4, 1.5, 0.42, STONE)
    },
    {
      most: 1,
      shine: [
        [0, -0.9, 0.3, 1.1],
        [0.8, -0.8, 0.3, 0.6],
        [-0.8, -0.8, 0.3, 0.6],
      ],
    },
  ),
  lot(
    'Cuckoo clock house',
    1.16,
    1.26,
    1.72,
    1,
    (k) => {
      // The bird comes out on the hour. The neighbors come out a minute later.
      foot(k, 0.98, 0.9, STONE, 0.05)
      k.put('box', 0, 0.06, 0.05, 0.86, 0.74, 1.0, '#7a4a28', PLANKS)
      snowRoof(k, 0, 0.04, 1.0, 1.06, 1.2, 0.56, '#5a3820', PLANKS, Math.PI / 2, 0.84)
      k.put('roof', 0, 0.05, 1.03, 0.82, 0.86, 0.46, '#7a4a28', PLANKS, Math.PI / 2)
      k.put('tube', 0, -0.29, 0.66, 0.56, 0.56, 0.05, '#f6eeda', lamp(0.8, 0), turned(0, Math.PI / 2)).put(
        'ring',
        0,
        -0.28,
        0.66,
        0.66,
        0.66,
        0.07,
        '#c89a4a',
        SMOOTH,
        turned(0, Math.PI / 2),
      )
      around(12, 0.22, (x, z) => k.put('box', x, -0.345, 0.65 + z, 0.025, 0.012, 0.025, '#3a2415'))
      k.bar('box', [0, -0.355, 0.66], [0.09, -0.355, 0.8], 0.03, '#3a2415').bar(
        'box',
        [0, -0.355, 0.66],
        [-0.17, -0.355, 0.7],
        0.025,
        '#3a2415',
      )
      for (const s of [-1, 1]) {
        k.put('box', s * 0.14, -0.37, 1.14, 0.1, 0.015, 0.2, '#c8342f', SMOOTH, s * 0.6)
          .put('banana', s * 0.42, -0.36, 0.98, 0.36, 0.2, 0.26, '#5a3820')
          .put('banana', s * 0.36, -0.36, 0.28, 0.3, 0.2, 0.24, '#5a3820')
      }
      k.put('box', 0, -0.33, 1.13, 0.17, 0.03, 0.22, '#2a1a10')
        .bar('cyl', [0, -0.3, 1.2], [0, -0.52, 1.2], 0.025, '#8a6a48')
        .put('ball', 0, -0.56, 1.23, 0.11, 0.16, 0.12, '#4a8fd0')
        .put('cone', 0, -0.64, 1.25, 0.04, 0.04, 0.07, '#f0a030', MATTE, turned(0, Math.PI / 2))
      door(k, 0, -0.31, 0.05, '#3f6f3a', 0.2, 0.3)
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.32, -0.38, 0.1, 0.012, 0.012, 0.5, '#c89a4a').put(
          'gem',
          s * 0.32,
          -0.38,
          0.05,
          0.09,
          0.09,
          0.2,
          '#6a4a2a',
        )
      }
    },
    { most: 1, shine: [[0, -0.6, 0.5, 0.8]] },
  ),
  lot(
    'Mountain rescue',
    1.6,
    1.3,
    1.15,
    1,
    (k) => {
      foot(k, 1.5, 1.2, STONE, 0.05)
      k.put('house', -0.14, 0.16, 0.05, 1.14, 0.76, 0.6, '#c8342f', blank(6))
      snowRoof(k, -0.14, 0.16, 0.63, 1.32, 1.0, 0.38, DARK)
      k.put('roof', -0.14, 0.16, 0.64, 1.1, 0.78, 0.3, '#c8342f', PLANKS)
      k.put('box', -0.34, -0.23, 0.05, 0.5, 0.03, 0.44, '#f0ece2', RIBS)
      door(k, 0.18, -0.23, 0.05, '#f0ece2', 0.2, 0.36)
      k.put('box', 0.18, -0.24, 0.5, 0.05, 0.02, 0.16, WALL, lamp(1)).put(
        'box',
        0.18,
        -0.245,
        0.555,
        0.16,
        0.02,
        0.05,
        WALL,
        lamp(1),
      )
      k.put('box', 0.56, 0.2, 0, 0.36, 0.36, 0.9, WALL, SMOOTH)
      k.put('house', 0.56, 0.2, 0.62, 0.38, 0.38, 0.26, WALL, face(2, 1, 0.26, 0.2, 0.8))
      k.put('hip', 0.56, 0.2, 0.88, 0.5, 0.5, 0.2, DARK, PLANKS)
      snowball(k, 0.56, 0.2, 1.05, 0.26, 0.26, 0.12)
      // The dog, and what it carries.
      k.put('ball', 0.46, -0.36, 0.17, 0.32, 0.17, 0.17, '#f4ede0')
        .put('ball', 0.4, -0.36, 0.2, 0.18, 0.18, 0.13, '#a8622f')
        .put('ball', 0.63, -0.38, 0.29, 0.14, 0.14, 0.14, '#f4ede0')
        .put('ball', 0.7, -0.385, 0.27, 0.07, 0.07, 0.06, '#2b2420')
        .put('cyl', 0.66, -0.33, 0.17, 0.06, 0.06, 0.09, WOOD, PLANKS, turned(0, Math.PI / 2))
      for (const [x, y] of [
        [0.36, -0.42],
        [0.36, -0.3],
        [0.56, -0.42],
        [0.56, -0.3],
      ] as const) {
        k.put('cyl', x, y, -0.03, 0.05, 0.05, 0.16, '#f4ede0')
      }
    },
    { most: 1 },
  ),
]

const wonders = [
  thing(
    'Castle Neuschlitz',
    'flat',
    3.3,
    5.2,
    1,
    (k) => {
      // New Slot Castle. It is held by a locknut.
      const [c, b] = ['#f2ede2', '#3f6fa8']
      const tower = (x: number, y: number, r: number, h: number, top: number) => {
        k.put('drum', x, y, -0.5, r * 2, r * 2, h + 0.5, c, towerFace(3, 1, 0.6, 0.34, 0.5)).put(
          'tube',
          x,
          y,
          h - 0.02,
          r * 2.4,
          r * 2.4,
          0.16,
          c,
          SMOOTH,
        )
        around(8, r * 1.1, (u, v) => k.put('box', x + u, y + v, h + 0.12, 0.1, 0.1, 0.1, c, SMOOTH))
        k.put('cone', x, y, h + 0.14, r * 2.2, r * 2.2, top, b, SLATES)
          .put('cyl', x, y, h + top + 0.06, 0.03, 0.03, 0.34, '#e0b040', METAL)
          .put('box', x + 0.13, y, h + top + 0.24, 0.24, 0.015, 0.14, '#c8342f', SMOOTH)
        snowball(k, x + 0.05, y + 0.05, h + 0.2 + top * 0.4, r * 1.2, r * 1.2, top * 0.4)
      }
      k.put('taper', 0, 0, -0.8, 5.2, 4.4, 1.1, ROCK[1]!, SMOOTH)
        .put('rock', -1.9, 0.9, -0.5, 1.6, 1.3, 1.2, ROCK[0]!)
        .put('rock', 1.9, 0.6, -0.5, 1.5, 1.5, 1.1, ROCK[2]!, MATTE, 1)
        .put('rock', 1.6, -1.2, -0.5, 1.2, 1.0, 0.8, ROCK[3]!, MATTE, 2)
      k.put('box', 0, 0, -0.2, 3.3, 2.7, 0.56, STONE, BLOCKS)
      k.put('house', 0, 0.55, 0.36, 2.2, 1.0, 1.9, c, face(3, 1, 0.62, 0.4, 0.7)).put(
        'roof',
        0,
        0.55,
        2.26,
        2.3,
        1.12,
        0.86,
        b,
        SLATES,
      )
      snowRoof(k, 0, 0.55, 2.26, 2.3, 1.12, 0.86, b, SLATES, 0, 0.5)
      k.put('house', 0, -0.95, 0.3, 1.6, 0.5, 0.86, '#d8a284', face(3, 2, 0.8, 0.4, 0.8))
        .put('arch', 0, -1.22, 0.1, 0.8, 0.14, 0.84, c, SMOOTH)
        .put('box', 0, -1.19, 0.1, 0.5, 0.06, 0.6, DARK, PLANKS)
        .put('roof', 0, -0.95, 1.14, 1.7, 0.6, 0.4, b, SLATES)
      for (const s of [-1, 1]) {
        k.put('box', s * 1.2, -0.2, 0.3, 0.24, 1.6, 0.6, c, SMOOTH)
        for (let i = 0; i < 6; i++) {
          k.put('box', s * 1.2, -0.9 + i * 0.28, 0.9, 0.26, 0.14, 0.12, c, SMOOTH)
        }
      }
      tower(-1.2, -0.95, 0.3, 1.5, 0.9)
      tower(1.2, -0.95, 0.3, 1.5, 0.9)
      tower(-1.15, 0.6, 0.36, 2.7, 1.2)
      tower(1.25, 0.6, 0.27, 2.3, 1.0)
      tower(0.5, 1.0, 0.34, 3.4, 1.36)
      steps(k, 0, -1.3, 0.3, 4, 0.8, STONE)
      for (const s of [-1, 1]) {
        lantern(k, s * 0.5, -1.36, 0.42, 0.12, '#ffc86a', DARK)
      }
    },
    {
      most: 1,
      shine: [
        [0, -1.7, 0.4, 1.3],
        [1.6, -1.2, 0.4, 0.8],
        [-1.6, -1.2, 0.4, 0.8],
      ],
    },
  ),
  thing(
    'Cable car',
    'flat',
    3.4,
    2.6,
    1,
    (k) => {
      // Two stations and a line of cabins, along x.
      const at = (x: number) => 1.3 + 0.25 * x - 0.12 * (1 - (x / 2.6) ** 2)
      foot(k, 1.2, 1.3, STONE, 0.05, BLOCKS, 0.7, -2.7)
      k.put('house', -2.7, 0.1, 0.05, 1.1, 1.0, 0.5, WALL, face(0, 1, 0.5, 0.36, 0.7))
      snowRoof(k, -2.7, 0.1, 1.0, 1.3, 1.2, 0.34, DARK)
      for (const s of [-1, 1]) {
        post(k, -2.7 + s * 0.46, -0.38, 0.5, 1.02, 0.07, WOOD, 'box')
        post(k, -2.7 + s * 0.46, 0.55, 0.5, 1.02, 0.07, WOOD, 'box')
      }
      k.put('box', -3.02, 0.1, 0.5, 0.4, 1.0, 0.5, WOOD, PLANKS).put(
        'gear',
        -2.6,
        0.1,
        0.66,
        0.6,
        0.6,
        0.07,
        '#d8a030',
        METAL,
      )
      board(k, -2.7, -0.42, 0.36, 0.9, 0.16, '#f0c22a', '#1f1f1f')
      door(k, -2.7, -0.4, 0.05, '#c8342f', 0.24, 0.3)
      foot(k, 1.0, 1.0, STONE, 0.3, BLOCKS, 0.9, 2.8)
      k.put('house', 2.95, 0.1, 0.3, 0.7, 0.9, 1.5, WOOD, TIMBER)
      snowRoof(k, 2.86, 0.1, 2.16, 1.2, 1.16, 0.4, DARK)
      for (const s of [-1, 1]) {
        post(k, 2.4, 0.1 + s * 0.42, 0.2, 2.2, 0.08, WOOD, 'box')
      }
      k.put('gear', 2.6, 0.1, 1.88, 0.5, 0.5, 0.07, '#d8a030', METAL)
      for (const [x, h] of [
        [-0.9, 1.1],
        [1, 1.6],
      ] as const) {
        for (const s of [-1, 1]) {
          k.bar('box', [x, s * 0.42, -0.5], [x, s * 0.1, h], 0.08, '#8f969b', [0, 0, 0.5, 2.3])
        }
        for (let i = 1; i < 4; i++) {
          k.put('box', x, 0, (h * i) / 4, 0.06, 0.86 - 0.64 * (i / 4), 0.045, '#8f969b', METAL)
        }
        k.put('box', x, 0, h - 0.04, 0.12, 0.66, 0.1, '#c8342f')
      }
      for (const y of [-0.26, 0.26]) {
        for (let i = 0; i < 9; i++) {
          const [a, b] = [-2.5 + (i * 5) / 9, -2.5 + ((i + 1) * 5) / 9]
          k.bar(
            'cyl',
            [a, y + 0.1 * (Math.abs(i - 4) / 4), at(a)],
            [b, y + 0.1 * (Math.abs(i - 3) / 4), at(b)],
            0.022,
            '#3b4046',
            [0, 0, 0.5, 2.3],
          )
        }
      }
      for (const [x, side, c] of [
        [-1.7, -0.26, '#c8342f'],
        [0.1, 0.26, '#f0c22a'],
        [1.7, -0.26, '#2f7fd0'],
      ] satisfies Array<[number, number, string]>) {
        const z = at(x)
        const y = side + 0.1 * (Math.abs((x + 2.5) * 1.8 - 4) / 4)
        k.put('box', x, y, z - 0.26, 0.04, 0.04, 0.28, '#3b4046')
          .put('house', x, y, z - 0.66, 0.5, 0.34, 0.36, c, [2, 0.36, 0.3, 0.7])
          .put('box', x, y, z - 0.31, 0.54, 0.38, 0.05, '#f4f0e6')
          .put('box', x, y, z - 0.7, 0.44, 0.28, 0.05, '#3b4046')
      }
    },
    {
      most: 1,
      shine: [
        [-2.7, -0.8, 0.3, 1],
        [2.8, -0.7, 0.3, 0.8],
      ],
    },
  ),
  thing(
    'The Swiss Pocket Knife',
    'flat',
    2.0,
    3.3,
    1,
    (k) => {
      // Every tool a mountain could need. One of them is a four-flute.
      const red = '#c8262a'
      footRound(k, 1.5, STONE, 0.16)
      around(10, 1.36, (x, y) => k.put('lumps', x, y, 0.06, 0.4, 0.4, 0.26, SNOW))
      for (const s of [-1, 1]) {
        k.put('box', 0, s * 0.27, 0.42, 2.3, 0.16, 0.8, red, SMOOTH)
          .put('tube', -1.15, s * 0.27 + 0.08, 0.82, 0.8, 0.8, 0.16, red, SMOOTH, turned(0, Math.PI / 2))
          .put('tube', 1.15, s * 0.27 + 0.08, 0.82, 0.8, 0.8, 0.16, red, SMOOTH, turned(0, Math.PI / 2))
      }
      for (const y of [-0.12, 0, 0.12]) {
        k.put('box', 0, y, 0.46, 2.4, 0.05, 0.72, '#c9ced4', METAL)
      }
      k.put('box', 0, -0.365, 0.68, 0.1, 0.03, 0.32, '#f6f4ee', SMOOTH).put(
        'box',
        0,
        -0.365,
        0.79,
        0.32,
        0.03,
        0.1,
        '#f6f4ee',
        SMOOTH,
      )
      for (const s of [-1, 1]) {
        k.put('box', s * 0.9, 0, 0, 0.5, 0.5, 0.46, STONE, SMOOTH)
      }
      // Blade, end mill, corkscrew, screwdriver.
      k.put('wedge', -0.5, 0, 1.7, 0.05, 2.1, 0.42, '#dfe4ea', METAL, turned(-Math.PI / 2, -1.0)).put(
        'box',
        -0.02,
        0.03,
        0.9,
        0.3,
        0.04,
        0.5,
        '#c9ced4',
        METAL,
      )
      k.bar('cyl', [0.9, 0, 0.9], [1.2, 0, 1.9], 0.24, '#c9ced4', METAL)
        .put('flute', 1.19, 0, 1.86, 0.34, 0.34, 1.3, '#d8a83a', [0, 0, 0.3, 0.7], turned(0, 0, 0.29))
        .put('curl', 0.25, 0, 1.4, 0.36, 0.36, 1.3, '#c9ced4', METAL)
        .put('cyl', 0.25, 0, 1.1, 0.07, 0.07, 1.0, '#c9ced4', METAL)
      k.bar('box', [-1.15, 0, 0.9], [-1.7, 0, 2.3], 0.16, '#c9ced4', METAL).put(
        'taper',
        -1.72,
        0,
        2.28,
        0.34,
        0.08,
        0.26,
        '#c9ced4',
        METAL,
        turned(0, 0, -0.37),
      )
    },
    { most: 1, shine: [[0, -1.4, 0.3, 1.1]] },
  ),
]

// ---------------------------------------------------------------- what moves

const plow = () =>
  merge([
    box(-0.02, 0, 0.08, 1.14, 0.32, 0.06, '#2b2e33'),
    slab(0.32, 0, 0.13, 0.32, 0.42, 0.3, 0.4, 0.18, WHITE),
    slab(0.31, 0, 0.31, 0.3, 0.4, 0.24, 0.36, 0.15, ...glassy),
    box(0.3, 0, 0.46, 0.25, 0.37, 0.03, WHITE),
    box(0.3, 0, 0.49, 0.06, 0.2, 0.04, '#ff9a20', -11),
    // A blade as wide as the lane, and salt.
    slab(0.6, 0, 0.02, 0.07, 0.46, 0.03, 0.46, 0.22, '#f0c22a', 0, 0.05),
    box(0.585, 0, 0.02, 0.08, 0.46, 0.03, '#23252a'),
    box(0.5, 0, 0.12, 0.14, 0.08, 0.05, '#8f969b'),
    slab(-0.26, 0, 0.14, 0.6, 0.34, 0.62, 0.44, 0.26, '#d8dde2'),
    slab(-0.26, 0, 0.4, 0.54, 0.38, 0.3, 0.2, 0.06, '#f4f7fb'),
    can(-0.6, 0, 0.1, 0.09, 0.03, 'z', '#8f969b'),
    ...[-1, 1].flatMap((s) => [box(-0.26, s * 0.21, 0.2, 0.5, 0.012, 0.06, '#c8342f')]),
    ...lamps(0.48, 0.15, 0.2, -0.58),
    ...tires(0.34, 0.17, 0.09, 0.07),
    ...tires(-0.24, 0.17, 0.09, 0.07),
    ...tires(-0.45, 0.17, 0.09, 0.07),
  ])
const track = (y: number, l: number, h: number, w: number) => [
  slab(0, y, 0.0, l * 0.74, w, l, w, h * 0.5, '#1c1e22'),
  slab(0, y, h * 0.5, l, w, l * 0.8, w, h * 0.5, '#1c1e22'),
  ...[-0.3, -0.1, 0.1, 0.3].map((u) => can(u * l, y, h * 0.42, h * 0.3, w + 0.01, 'y', '#8f969b', 8)),
]
const snowcat = () =>
  merge([
    ...track(0.145, 0.96, 0.17, 0.11),
    ...track(-0.145, 0.96, 0.17, 0.11),
    box(0, 0, 0.13, 0.8, 0.26, 0.08, '#2b2e33'),
    slab(0.14, 0, 0.2, 0.42, 0.36, 0.38, 0.34, 0.1, WHITE),
    slab(0.14, 0, 0.3, 0.38, 0.34, 0.26, 0.3, 0.17, ...glassy),
    box(0.12, 0, 0.47, 0.28, 0.31, 0.025, WHITE),
    slab(-0.26, 0, 0.18, 0.34, 0.38, 0.34, 0.38, 0.14, WHITE),
    box(-0.26, 0, 0.32, 0.26, 0.28, 0.05, '#2b2e33'),
    slab(0.52, 0, 0.03, 0.03, 0.4, 0.03, 0.4, 0.18, '#d8dde2', 0, 0.03),
    ...[-1, 1].map((s) => pipe(0.36, s * 0.1, 0.16, 0.52, s * 0.1, 0.12, '#8f969b', 0.014)),
    can(-0.5, 0, 0.09, 0.065, 0.38, 'y', '#8f969b'),
    ...[-1, 1].map((s) => box(0.21, s * 0.12, 0.5, 0.04, 0.05, 0.04, '#fff4d0', HEAD)),
    box(-0.44, 0, 0.26, 0.02, 0.3, 0.04, '#d8261a', BRAKE),
    box(0.02, 0, 0.495, 0.05, 0.06, 0.04, '#ff9a20', -11),
  ])
const snowmobile = () =>
  merge([
    slab(0, 0, 0.04, 0.26, 0.08, 0.28, 0.08, 0.07, '#1c1e22'),
    slab(0.02, 0, 0.1, 0.28, 0.09, 0.18, 0.07, 0.07, WHITE),
    slab(-0.05, 0, 0.13, 0.16, 0.08, 0.14, 0.07, 0.04, '#23252a'),
    slab(0.09, 0, 0.16, 0.05, 0.08, 0.02, 0.07, 0.07, '#9fd0e8', 0, -0.03),
    ...[-1, 1].flatMap((s) => [
      box(0.1, s * 0.045, 0, 0.15, 0.02, 0.014, '#c8342f'),
      pipe(0.09, s * 0.03, 0.09, 0.1, s * 0.045, 0.02, '#8f969b', 0.006),
    ]),
    box(0.155, 0, 0.12, 0.02, 0.05, 0.025, '#fff4d0', HEAD),
    box(-0.14, 0, 0.13, 0.015, 0.05, 0.02, '#d8261a', BRAKE),
  ])
const postbus = () =>
  merge([
    slab(0, 0, 0.07, 1.86, 0.42, 1.86, 0.42, 0.22, '#f0c22a'),
    slab(0, 0, 0.29, 1.84, 0.41, 1.76, 0.36, 0.17, '#121a28', 0.5),
    slab(0, 0, 0.46, 1.78, 0.38, 1.7, 0.32, 0.04, '#f4f0e6'),
    box(0, 0, 0.13, 1.864, 0.426, 0.035, '#c8342f'),
    ...[-0.6, -0.2, 0.2, 0.6].flatMap((x) => [-1, 1].map((s) => box(x, s * 0.196, 0.29, 0.03, 0.012, 0.17, '#f0c22a'))),
    ...[-0.5, -0.1, 0.3].map((x, i) =>
      slab(x, 0, 0.5, 0.3, 0.2, 0.26, 0.16, 0.06, ['#2f7fd0', '#7a4a2a', '#3f8f4a'][i]!),
    ),
    ...[-0.12, 0, 0.12].map((y) =>
      pipe(
        -0.7,
        y * 0.7,
        0.53,
        0.55,
        y * 0.7,
        0.53,
        ['#e2483a', '#f4f0e6', '#e87ab0'][Math.round((y + 0.12) / 0.12)],
        0.012,
      ),
    ),
    box(0.92, 0, 0.34, 0.02, 0.26, 0.05, '#ffd878', 0.6),
    ...lamps(0.925, 0.15, 0.14, -0.935),
    ...tires(0.62, 0.19, 0.095, 0.05),
    ...tires(-0.56, 0.19, 0.095, 0.05),
  ])
const rides: Array<Ride> = [
  {
    name: 'Snowplow',
    as: 'lorry',
    weight: 3,
    near: plow,
    far: () => farBody(1.2, 0.44, 0.48),
    colors: ['#e8743c', '#e8862c'],
  },
  {
    name: 'Snowcat',
    as: 'van',
    weight: 2,
    near: snowcat,
    far: () => farBody(0.96, 0.4, 0.46, 0.02),
    colors: ['#c8342f', '#e8743c'],
  },
  {
    name: 'Snowmobile',
    as: 'bike',
    weight: 3,
    near: snowmobile,
    far: () => farBody(0.3, 0.09, 0.2, 0.02),
    colors: ['#e2483a', '#2f7fd0', '#3fa86a', '#f0c22a'],
  },
  {
    name: 'Post bus',
    as: 'bus',
    weight: 3,
    near: postbus,
    far: () => farBody(1.86, 0.42, 0.48, 0.05, '#f0c22a'),
    colors: ['#f0c22a'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Lake steamer',
    half: 1.0,
    v: 0.26,
    turn: 0.2,
    wake: 0.6,
    size: 1,
    each: 90,
    most: 1,
    colors: ['#f4f1e8'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-1, 0.13, 0.17, 0],
            [-0.6, 0.19, 0.14, -0.07],
            [0.4, 0.19, 0.14, -0.07],
            [0.78, 0.12, 0.17, -0.06],
            [1, 0.012, 0.22, 0.03],
          ],
          '#a8743c',
          0.13,
          '#c8342f',
        ),
        slab(-0.05, 0, 0.15, 1.2, 0.28, 1.2, 0.28, 0.14, '#ffe2a8', 0.5),
        box(-0.05, 0, 0.29, 1.3, 0.35, 0.02, WHITE),
        slab(0.18, 0, 0.31, 0.4, 0.24, 0.36, 0.22, 0.13, '#ffe2a8', 0.5),
        box(0.18, 0, 0.44, 0.46, 0.28, 0.02, WHITE),
        ...[-0.5, -0.3, 0].map((x) => pipe(x, 0.15, 0.31, x, 0.15, 0.38, '#d8d2c2', 0.006)),
        can(-0.1, 0, 0.5, 0.055, 0.36, 'z', '#e2b03a', 12),
        can(-0.1, 0, 0.66, 0.057, 0.05, 'z', '#23252a', 12),
        ...[-1, 1].flatMap((s) => [
          can(-0.05, s * 0.2, 0.1, 0.16, 0.07, 'y', WHITE, 14),
          can(-0.05, s * 0.24, 0.1, 0.1, 0.01, 'y', '#c8342f', 12),
        ]),
        pipe(0.75, 0, 0.14, 0.78, 0, 0.6, '#a8743c', 0.01),
        box(0.71, 0, 0.5, 0.13, 0.008, 0.09, '#c8342f'),
        pipe(-0.92, 0, 0.14, -0.96, 0, 0.42, '#a8743c', 0.008),
        box(-1.0, 0, 0.32, 0.1, 0.008, 0.08, '#c8342f'),
      ]),
  },
  {
    name: 'Swan boat',
    half: 0.38,
    v: 0.18,
    turn: 0.6,
    wake: 0.25,
    size: 1,
    each: 18,
    most: 4,
    colors: ['#fbfaf6'],
    model: () =>
      merge([
        orb(0, 0, 0.06, 0.66, 0.4, 0.24, WHITE),
        slab(-0.3, 0, 0.1, 0.16, 0.18, 0.06, 0.06, 0.16, WHITE, 0, -0.08),
        pipe(0.22, 0, 0.1, 0.32, 0, 0.34, '#fbfaf6', 0.05),
        pipe(0.32, 0, 0.32, 0.27, 0, 0.5, '#fbfaf6', 0.042),
        orb(0.3, 0, 0.53, 0.14, 0.1, 0.1, '#fbfaf6'),
        slab(0.38, 0, 0.5, 0.09, 0.05, 0.03, 0.03, 0.04, '#e8862c', 0, 0.01),
        ...[-1, 1].flatMap((s) => [
          box(0.33, s * 0.05, 0.54, 0.02, 0.01, 0.02, '#1a1a1c'),
          slab(-0.06, s * 0.17, 0.1, 0.44, 0.07, 0.3, 0.03, 0.14, WHITE, 0, -0.06),
        ]),
        ...rider(-0.06, 0.07, 0.12, '#e87ab0'),
        ...rider(-0.06, -0.07, 0.12, '#2f7fd0'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#c8342f', '#2f6fb0', '#3f8f4a', '#e8a02c', '#7a4a9a', '#2b3a55', '#f0ece2', '#d8567a', '#1f8f8a'],
  hats: [
    {
      name: 'Bobble hat',
      share: 0.45,
      colors: ['#c8342f', '#2f6fb0', '#e8a02c', '#3f8f4a', '#d8567a'],
      model: () =>
        merge([
          orb(0, 0, 0.375, 0.088, 0.088, 0.075, WHITE),
          hoop(0, 0, 0.362, 0.043, 0.011, '#f4f0e6'),
          orb(0, 0, 0.422, 0.036, 0.036, 0.036, '#f4f0e6'),
          hoop(0, 0, 0.285, 0.036, 0.016, WHITE, 8),
        ]),
    },
    {
      name: 'Feather hat',
      share: 0.15,
      colors: ['#4a6a3a', '#5a4a34'],
      model: () =>
        merge([
          can(0, 0, 0.372, 0.068, 0.01, 'z', WHITE, 10),
          can(0, 0, 0.395, 0.044, 0.045, 'z', WHITE, 9, 0, 0.03),
          can(0, 0, 0.38, 0.046, 0.01, 'z', '#c8342f', 9),
          pipe(-0.01, 0.045, 0.38, -0.05, 0.055, 0.46, '#f4f0e6', 0.007),
        ]),
    },
    {
      name: 'Ski helmet',
      share: 0.2,
      colors: ['#23252a', '#e2483a', '#f4f0e6'],
      model: () =>
        merge([
          orb(-0.004, 0, 0.368, 0.096, 0.092, 0.088, WHITE),
          slab(0.036, 0, 0.346, 0.018, 0.07, 0.014, 0.064, 0.026, '#f0a020'),
          ...[-1, 1].map((s) => pipe(0.03, s * 0.04, 0.358, -0.045, s * 0.03, 0.362, '#23252a', 0.006)),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'alps', trees, plants, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
