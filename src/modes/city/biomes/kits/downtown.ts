import { face } from '../../places/houses'
import {
  BLOCKS,
  CHIPS,
  type Kit,
  LIT,
  lamp,
  MATTE,
  METAL,
  PLANKS,
  RIBS,
  SMOOTH,
  STRIPES,
  type Style,
} from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  around,
  blank,
  board,
  type Boat,
  chimney,
  type Clothes,
  corners,
  door,
  flag,
  foot,
  footRound,
  FRONT,
  kit,
  lot,
  type Pack,
  pane,
  type Ride,
  row,
  steps,
  TAU,
  thing,
  towerFace,
  tree,
  turned,
} from './parts'
import { can, farBody, glassy, hoop, hullOf, lamps, orb, pipe, rider, tires, WHITE } from './rolling'

/* Downtown: every part has one, so it had better be good. Bricks, neon, hot dogs, and a statue of whoever pressed cycle start. */

const STONE = ['#b9b2a6', '#c9c2b4', '#a49d92']
const BRICK = ['#a8523c', '#8f4536', '#b8694a', '#7a4238']
const CREAM = '#f2ead8'
const IRON = '#30363c'
const STEEL = '#b4bcc2'
const BRASS = '#d8a83a'
const RED = '#c8342e'
const GREEN = '#5f8f4a'
const WATER: Style = [0, 0, 0.14, 0.2]
const SHINY: Style = [0, 0, 0.3, 0.75]
const BLACKGLASS: Style = [2.2, 0, 11.1, 0]

/** The iron grate a city keeps its trees in. */
const grate = (k: Kit, s = 0.46) => k.put('box', 0, 0, -0.2, s, s, 0.225, IRON, RIBS)
const pigeon = (k: Kit, x: number, y: number, z: number, a = 0, s = 1) =>
  k
    .put('ball', x, y, z + 0.035 * s, 0.1 * s, 0.055 * s, 0.06 * s, '#8a93a0', MATTE, a)
    .put(
      'ball',
      x + Math.cos(a) * 0.045 * s,
      y + Math.sin(a) * 0.045 * s,
      z + 0.075 * s,
      0.042 * s,
      0.038 * s,
      0.042 * s,
      '#5f7f8a',
    )
/** A tube of light, bent round a frame. Always on: it is that kind of street. */
const neon = (k: Kit, x: number, y: number, z: number, w: number, h: number, c: string) => {
  for (const s of [-1, 1]) {
    k.put('box', x + (s * w) / 2, y, z, 0.022, 0.022, h, c, lamp(6, 0.8)).put(
      'box',
      x,
      y,
      z + (s > 0 ? h : 0) - 0.01,
      w,
      0.022,
      0.022,
      c,
      lamp(6, 0.8),
    )
  }
}
/** Stripes to stand under when it rains. */
const awning = (k: Kit, x: number, y: number, z: number, w: number, c: string, d = 0.2) => {
  const n = Math.max(2, Math.round(w / 0.12))
  row(n, w * (1 - 1 / n), (u, i) =>
    k.put('box', x + u, y - d / 2 - 0.02, z - 0.02, w / n, d, 0.022, i % 2 !== 0 ? CREAM : c, SMOOTH, turned(0, 0.42)),
  )
}
const cornice = (k: Kit, x: number, y: number, z: number, w: number, d: number, c: string) =>
  k
    .put('box', x, y, z, w + 0.1, d + 0.1, 0.05, c, SMOOTH)
    .put('box', x, y, z - 0.05, w + 0.05, d + 0.05, 0.05, c, SMOOTH)
/** The steps outside, for smoking and for fires, in that order. */
const escape = (k: Kit, x: number, y: number, z: number, n: number, w = 0.42) => {
  for (let i = 0; i < n; i++) {
    const h = z + i * 0.42
    k.put('box', x, y - 0.09, h, w, 0.18, 0.02, IRON, RIBS).put('box', x, y - 0.175, h + 0.1, w, 0.014, 0.014, IRON)
    for (const s of [-1, 0, 1]) {
      k.put('box', x + (s * w) / 2.05, y - 0.175, h, 0.014, 0.014, 0.11, IRON)
    }
    if (i !== 0) {
      k.bar('box', [x - w * 0.38, y - 0.1, h - 0.42], [x + w * 0.34, y - 0.1, h], 0.03, IRON)
    }
  }
}
const waterTank = (k: Kit, x: number, y: number, z: number, s = 0.3) => {
  corners(s * 0.7, s * 0.7, (u, v) => k.put('cyl', x + u, y + v, z, 0.025, 0.025, s * 0.6, IRON))
  k.put('tube', x, y, z + s * 0.55, s, s, s * 0.9, '#8a6244', PLANKS).put(
    'cone',
    x,
    y,
    z + s * 1.42,
    s * 1.14,
    s * 1.14,
    s * 0.36,
    '#5a4a3c',
  )
}

const trees = [
  tree(
    'Tree in a grate',
    0.66,
    1.75,
    5,
    (k, rng) => {
      grate(k)
      k.plant(
        rng.pick(['linden', 'plane', 'linden']),
        0,
        0,
        -0.03,
        rng.range(1.5, 1.75),
        rng.pick(['#64893f', '#6f9445', '#587d3a']),
        { bark: '#80735f', wide: 0.86 },
      )
      around(4, 0.15, (x, y) => k.put('cyl', x, y, 0, 0.016, 0.016, 0.42, IRON))
      k.put('ring', 0, 0, 0.4, 0.33, 0.33, 0.03, IRON)
    },
    'flat',
  ),
  tree(
    'Ginkgo',
    0.46,
    1.75,
    3,
    (k, rng) => {
      grate(k, 0.4)
      k.plant('ginkgo', 0, 0, -0.03, rng.range(1.55, 1.75), rng.pick(['#e2c23a', '#c4c84a', '#d8b43a', '#86a545']), {
        bark: '#7d7060',
      })
    },
    'flat',
  ),
  tree(
    'Corkscrew topiary',
    0.28,
    1.25,
    2,
    (k) => {
      k.put('pot', 0, 0, -0.06, 0.42, 0.42, 0.34, '#c8643e').put('cyl', 0, 0, 0.3, 0.05, 0.05, 0.86, '#6a5038')
      for (let i = 0; i < 20; i++) {
        const t = i / 19
        const a = t * TAU * 2.2
        const r = 0.09 * (1 - t * 0.75)
        {
          const q = 0.27 - t * 0.13
          k.plant('clipped', Math.cos(a) * r, Math.sin(a) * r, 0.42 + t * 0.7 - q * 0.36, q * 0.72, GREEN, {
            wide: 1.4,
            turn: a,
          })
        }
      }
    },
    'flat',
  ),
  tree(
    'Three balls on a stick',
    0.3,
    1.3,
    2,
    (k) => {
      k.put('box', 0, 0, -0.1, 0.42, 0.42, 0.42, '#f2ead8', PLANKS)
        .put('box', 0, 0, 0.31, 0.38, 0.38, 0.02, '#5a4636')
        .put('cyl', 0, 0, 0.3, 0.05, 0.05, 0.8, '#6a5038')
      for (const [z, s] of [
        [0.52, 0.42],
        [0.86, 0.32],
        [1.13, 0.22],
      ] as const) {
        k.plant('clipped', 0, 0, z - s * 0.48, s * 0.96, GREEN, { turn: z * 5 })
      }
    },
    'flat',
  ),
  tree(
    'Hedge arch',
    0.56,
    1.05,
    1,
    (k) => {
      for (const s of [-1, 1]) {
        k.plant('clipped', s * 0.41, 0, -0.1, 1.0, '#5a8a48', { wide: 0.4, turn: s })
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 4) * Math.PI
        k.plant('clipped', Math.cos(a) * 0.4, 0, 0.62 + Math.sin(a) * 0.2, 0.32, '#5f8f4c', { wide: 1.2, turn: i })
      }
      for (const s of [-1, 1]) {
        k.put('box', s * 0.41, 0, -0.2, 0.26, 0.42, 0.3, STONE[0]!, BLOCKS)
      }
      k.put('posy', 0, 0, 0.98, 0.98, 0.38, 0.14, '#f4b8c8')
    },
    'flat',
    4,
  ),
]

const plants = [
  thing('Flower trough', 'flat', 0.44, 0.32, 5, (k, rng) => {
    k.put('box', 0, 0, -0.2, 0.84, 0.3, 0.38, STONE[1]!, SMOOTH).put('box', 0, 0, 0.17, 0.78, 0.24, 0.02, '#4a3a2e')
    row(3, 0.52, (x, i) =>
      k
        .put('lumps', x, 0, 0.16, 0.3, 0.27, 0.13, '#5f8f4a')
        .put(
          'posy',
          x,
          0,
          0.16,
          0.3,
          0.27,
          0.15,
          ['#e8508a', '#f4c43a', '#8a6ad8', '#f0703a'][(i + rng.int(0, 3)) % 4]!,
        ),
    )
  }),
  thing(
    'Hedge dinosaur',
    'flat',
    0.62,
    0.9,
    1,
    (k) => {
      // The gardener was told to keep it simple. This is simple. You should see the one at home.
      const g = '#5a8a48'
      k.put('box', 0, 0, -0.2, 1.1, 0.5, 0.26, STONE[0]!, BLOCKS).put('ball', -0.06, 0, 0.36, 0.56, 0.34, 0.38, g)
      for (const [x, y] of [
        [-0.22, -0.1],
        [-0.22, 0.1],
        [0.12, -0.1],
        [0.12, 0.1],
      ] as const) {
        k.put('cyl', x, y, 0.04, 0.13, 0.13, 0.26, g)
      }
      k.bar('cone', [0.1, 0, 0.42], [0.36, 0, 0.92], 0.24, g)
        .bar('cyl', [0.24, 0, 0.6], [0.34, 0, 0.84], 0.13, g)
        .put('ball', 0.41, 0, 0.84, 0.26, 0.17, 0.15, g)
        .bar('cone', [-0.2, 0, 0.4], [-0.66, 0, 0.16], 0.26, g)
      for (const s of [-1, 1]) {
        k.put('ball', 0.42, s * 0.07, 0.89, 0.03, 0.03, 0.03, '#23262b')
      }
    },
    { most: 2 },
  ),
  thing('Lavender tubs', 'flat', 0.36, 0.4, 3, (k) => {
    for (const [x, y, s] of [
      [-0.15, 0.04, 1],
      [0.16, -0.06, 0.8],
    ] as const) {
      k.put('stub', x, y, 0.28 * s, 0.26 * s, 0.26 * s, -0.34 * s, '#5f7f8a')
      for (let i = 0; i < 9; i++) {
        k.bar(
          'cone',
          [x, y, 0.24 * s],
          [x + Math.cos(i * 2.4) * 0.13 * s, y + Math.sin(i * 2.4) * 0.13 * s, (0.4 + (i % 3) * 0.04) * s],
          0.05 * s,
          '#9a7ad0',
        )
      }
    }
  }),
  thing('Ivy and a window box', 'cliff', 0.46, 0.55, 3, (k) => {
    for (const [x, z, s] of [
      [-0.2, 0.3, 0.34],
      [-0.1, 0.02, 0.4],
      [-0.26, -0.24, 0.3],
      [0.2, 0.32, 0.26],
      [0.26, 0.06, 0.24],
    ] as const) {
      k.put('leaf', x, 0.02, z - s / 2, s, 0.14, s * 1.1, '#4f8048')
    }
    pane(k, 0.05, -0.02, 0.0, 0.2, 0.26, CREAM)
    k.put('box', 0.05, -0.1, -0.1, 0.34, 0.13, 0.08, '#6b4a30', PLANKS).put(
      'posy',
      0.05,
      -0.1,
      -0.05,
      0.34,
      0.16,
      0.13,
      '#e8508a',
    )
  }),
  thing('Hanging garden', 'under', 0.4, 0.86, 2, (k) => {
    for (const [x, y, l, c] of [
      [-0.18, 0, 0.42, '#e8508a'],
      [0.16, 0.1, 0.6, '#f4c43a'],
      [0.04, -0.2, 0.3, '#8a6ad8'],
    ] satisfies Array<[number, number, number, string]>) {
      k.put('box', x, y, 0.05, 0.014, 0.014, -l - 0.05, IRON)
        .put('dome', x, y, -l, 0.24, 0.24, -0.24, '#a9764a', PLANKS)
        .put('lumps', x, y, -l - 0.02, 0.28, 0.28, 0.12, GREEN)
        .put('posy', x, y, -l - 0.02, 0.28, 0.28, 0.14, c)
        .put('weep', x, y, -l + 0.02, 0.32, 0.32, -0.26, GREEN)
    }
  }),
]

const rocks = [
  thing(
    'The bean',
    'flat',
    0.76,
    0.72,
    1,
    (k) => {
      k.put('box', 0, 0, -0.3, 1.24, 0.9, 0.33, STONE[1]!, BLOCKS)
        .put('globe', 0, 0, 0.4, 1.0, 0.56, 0.62, '#e6eef4', SHINY)
        .put('globe', -0.3, 0, 0.24, 0.44, 0.48, 0.44, '#e6eef4', SHINY)
        .put('globe', 0.3, 0, 0.24, 0.44, 0.48, 0.44, '#e6eef4', SHINY)
    },
    { most: 1 },
  ),
  thing(
    'Boulder that cost a fortune',
    'flat',
    0.5,
    0.86,
    1,
    (k) => {
      k.put('box', 0, 0, -0.3, 0.8, 0.8, 0.34, '#e8e2d6', SMOOTH)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.2, 0, 0.04, 0.07, 0.4, 0.3, '#8a4a34', METAL)
      }
      k.put('rock', 0, 0, 0.26, 0.76, 0.6, 0.56, STONE[2]!, MATTE, 0.5).put(
        'box',
        0.0,
        -0.42,
        0.04,
        0.2,
        0.03,
        0.12,
        BRASS,
        METAL,
      )
    },
    { most: 2 },
  ),
  thing('Jersey barriers', 'flat', 0.56, 0.3, 2, (k) => {
    for (const [x, y, a] of [
      [-0.26, 0, 0.06],
      [0.27, 0.02, -0.1],
    ] as const) {
      k.put('taper', x, y, -0.1, 0.5, 0.24, 0.24, '#c4c0b8', SMOOTH, a)
        .put('box', x, y, 0.1, 0.5, 0.09, 0.2, '#c4c0b8', SMOOTH, a)
        .put('box', x, y, 0.2, 0.42, 0.1, 0.05, '#e8a02e', STRIPES, a)
    }
  }),
  thing('Rubble and a shovel', 'flat', 0.5, 0.56, 2, (k) => {
    k.put('heap', 0, 0, -0.1, 0.92, 0.84, 0.42, '#a8947a', CHIPS)
    for (const [x, y, z, s, a] of [
      [0.3, -0.24, 0, 0.18, 0.4],
      [-0.28, -0.26, 0, 0.15, 1.2],
      [0.02, -0.1, 0.24, 0.14, 0.8],
    ] as const) {
      k.put('box', x, y, z - 0.04, s, s * 0.6, s * 0.6, BRICK[0]!, SMOOTH, a)
    }
    k.bar('cyl', [0.1, 0.04, 0.2], [0.2, 0.1, 0.62], 0.03, '#b98a52').put(
      'box',
      0.2,
      0.1,
      0.6,
      0.12,
      0.03,
      0.03,
      '#b98a52',
      SMOOTH,
      0.4,
    )
  }),
  thing('Bolted plates', 'cliff', 0.5, 0.4, 2, (k) => {
    for (const [x, z, w, h, c] of [
      [-0.14, -0.1, 0.56, 0.42, STEEL],
      [0.18, 0.2, 0.44, 0.34, '#8f989e'],
    ] satisfies Array<[number, number, number, number, string]>) {
      k.put('box', x, 0, z - h / 2, w, 0.08, h, c, METAL)
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        k.put('nut', x + a * w * 0.38, -0.03, z + b * h * 0.36, 0.08, 0.08, 0.05, IRON, METAL, FRONT)
      }
    }
  }),
]

const props = [
  thing('Hot dog cart', 'flat', 0.44, 0.95, 4, (k) => {
    k.put('box', 0, 0, 0.12, 0.6, 0.3, 0.26, STEEL, METAL)
      .put('box', 0, -0.155, 0.16, 0.5, 0.012, 0.16, RED, STRIPES)
      .put('box', 0, 0, 0.38, 0.64, 0.34, 0.03, CREAM, SMOOTH)
    for (const s of [-1, 1]) {
      k.put('cyl', 0.2, s * 0.16, 0.1, 0.2, 0.2, 0.04, '#23262b', MATTE, s > 0 ? turned(0, -Math.PI / 2) : FRONT)
    }
    k.put('cyl', -0.24, 0, -0.1, 0.03, 0.03, 0.24, IRON).put('cyl', 0, 0.1, 0.4, 0.025, 0.025, 0.4, IRON)
    k.put('cone', 0, 0.1, 0.72, 0.84, 0.84, 0.2, RED)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU
      k.bar(
        'box',
        [Math.cos(a) * 0.4, 0.1 + Math.sin(a) * 0.4, 0.735],
        [Math.cos(a) * 0.05, 0.1 + Math.sin(a) * 0.05, 0.905],
        0.06,
        CREAM,
      )
    }
    k.put('ball', 0, 0.1, 0.92, 0.06, 0.06, 0.06, BRASS)
    for (const y of [-0.07, 0.07]) {
      k.put('ball', -0.05, y, 0.5, 0.4, 0.13, 0.13, '#e0a860')
    }
    k.put('ball', -0.05, 0, 0.53, 0.48, 0.1, 0.1, '#b8462e')
    row(5, 0.32, (x, i) =>
      k.bar(
        'box',
        [x - 0.09, -0.025 + (i % 2) * 0.05, 0.585],
        [x - 0.01, 0.025 - (i % 2) * 0.05, 0.585],
        0.022,
        '#f4c43a',
      ),
    )
  }),
  thing('Newspaper boxes', 'flat', 0.4, 0.42, 3, (k) =>
    row(3, 0.48, (x, i) => {
      const c = [RED, '#2f6fa8', '#e8b02e'][i]!
      k.put('box', x, 0, -0.1, 0.05, 0.05, 0.2, IRON)
        .put('box', x, 0, 0.08, 0.2, 0.19, 0.3, c, SMOOTH)
        .put('box', x, -0.098, 0.2, 0.15, 0.012, 0.13, '#f4f2ea', SMOOTH)
        .put('box', x, -0.105, 0.27, 0.12, 0.01, 0.02, '#33404a', SMOOTH)
        .put('wedge', x, 0, 0.38, 0.2, 0.19, 0.05, c, SMOOTH)
    }),
  ),
  thing(
    'Subway entrance',
    'flat',
    0.7,
    0.92,
    1,
    (k) => {
      k.put('box', 0, 0.06, -0.3, 0.92, 1.06, 0.33, STONE[0]!, BLOCKS).put(
        'box',
        0,
        0.02,
        0.032,
        0.62,
        0.84,
        0.006,
        '#14181c',
      )
      for (let i = 0; i < 5; i++) {
        k.put(
          'box',
          0,
          -0.36 + i * 0.1,
          0.02 - i * 0.002,
          0.6,
          0.05,
          0.022,
          ['#8f8a80', '#7a766e', '#5f5c56', '#45433f', '#2e2d2b'][i]!,
          SMOOTH,
        )
      }
      for (const s of [-1, 1]) {
        k.put('box', s * 0.36, 0.06, 0.03, 0.06, 0.9, 0.3, GREEN, RIBS).put(
          'box',
          s * 0.36,
          0.06,
          0.33,
          0.09,
          0.94,
          0.03,
          IRON,
        )
        k.put('cyl', s * 0.36, -0.42, 0, 0.05, 0.05, 0.66, IRON).put(
          'ball',
          s * 0.36,
          -0.42,
          0.72,
          0.18,
          0.18,
          0.18,
          '#8af0a8',
          lamp(4.5, 0.25),
        )
      }
      k.put('box', 0, 0.5, 0.03, 0.78, 0.06, 0.34, GREEN, RIBS).put(
        'box',
        0,
        -0.42,
        0.52,
        0.66,
        0.05,
        0.16,
        '#22303c',
        SMOOTH,
      )
      row(3, 0.36, (x, i) =>
        k.put('cyl', x, -0.43, 0.6, 0.11, 0.11, 0.03, [RED, '#e8b02e', '#2f6fa8'][i]!, SMOOTH, FRONT),
      )
    },
    { most: 3, shine: [[0, -0.7, 0.1, 0.8]] },
  ),
  thing('Phone booth', 'flat', 0.2, 0.86, 2, (k) => {
    k.put('box', 0, 0, -0.15, 0.34, 0.34, 0.2, RED, SMOOTH).put('box', 0, 0, 0.05, 0.26, 0.26, 0.62, '#cfe4ea', LIT)
    corners(0.28, 0.28, (x, y) => k.put('box', x, y, 0.05, 0.04, 0.04, 0.64, RED))
    for (const z of [0.2, 0.36, 0.52]) {
      k.put('box', 0, 0, z, 0.29, 0.29, 0.018, RED)
    }
    k.put('box', 0, 0, 0.67, 0.35, 0.35, 0.1, RED, SMOOTH)
      .put('box', 0, -0.17, 0.695, 0.26, 0.02, 0.05, CREAM, lamp(2.4, 0.1))
      .put('dome', 0, 0, 0.77, 0.32, 0.32, 0.12, RED, SMOOTH)
  }),
  thing(
    'Fountain with pigeons',
    'flat',
    0.76,
    0.98,
    1,
    (k) => {
      footRound(k, 0.72, STONE[1], 0.04, SMOOTH)
      k.put('tube', 0, 0, 0.02, 1.34, 1.34, 0.2, STONE[0]!, BLOCKS)
        .put('tube', 0, 0, 0.21, 1.2, 1.2, 0.014, '#4aa0bc', WATER)
        .put('stub', 0, 0, 0.1, 0.26, 0.26, 0.34, STONE[1]!, SMOOTH)
        .put('dome', 0, 0, 0.6, 0.72, 0.72, -0.34, STONE[1]!, SMOOTH)
        .put('tube', 0, 0, 0.58, 0.64, 0.64, 0.03, '#6ab8d0', WATER)
        .put('stub', 0, 0, 0.6, 0.14, 0.14, 0.2, STONE[1]!, SMOOTH)
        .put('nut', 0, 0, 0.8, 0.22, 0.22, 0.1, BRASS, METAL)
        .put('ball', 0, 0, 0.94, 0.13, 0.13, 0.14, '#e6f6fa', SMOOTH)
      around(8, 0.36, (x, y) =>
        k.bar('cone', [x * 0.92, y * 0.92, 0.58], [x * 1.3, y * 1.3, 0.22], 0.05, '#d8f0f6', SMOOTH),
      )
      for (const [a, r] of [
        [0.4, 0.63],
        [3.9, 0.63],
        [5.0, 0.63],
        [2.2, 0.63],
      ] as const) {
        pigeon(k, Math.cos(a) * r, Math.sin(a) * r, 0.22, a + 2)
      }
    },
    { most: 2 },
  ),
  thing('Bike rack', 'flat', 0.46, 0.34, 3, (k) => {
    for (const [x, c] of [
      [-0.24, '#2f8a9a'],
      [0.0, '#e8703a'],
      [0.24, '#e8b02e'],
    ] satisfies Array<[number, string]>) {
      k.put('ring', x, 0, 0.02, 0.3, 0.3, 0.03, IRON, METAL, turned(Math.PI / 2, Math.PI / 2))
      for (const s of [-1, 1]) {
        k.put('ring', x + 0.06, s * 0.13, 0.12, 0.23, 0.23, 0.016, '#23262b', MATTE, turned(Math.PI / 2, Math.PI / 2))
      }
      k.bar('box', [x + 0.06, -0.13, 0.12], [x + 0.06, 0.02, 0.08], 0.022, c)
        .bar('box', [x + 0.06, -0.1, 0.24], [x + 0.06, 0.06, 0.23], 0.022, c)
        .bar('box', [x + 0.06, 0.02, 0.08], [x + 0.06, 0.07, 0.28], 0.022, c)
        .bar('box', [x + 0.06, -0.13, 0.12], [x + 0.06, -0.09, 0.32], 0.022, c)
        .put('box', x + 0.06, 0.07, 0.27, 0.05, 0.1, 0.025, '#33302c')
        .put('box', x + 0.06, -0.09, 0.31, 0.15, 0.02, 0.02, IRON)
    }
  }),
  thing('Chess in the park', 'flat', 0.5, 0.36, 2, (k) => {
    k.put('cyl', 0, 0, -0.1, 0.09, 0.09, 0.32, STONE[2]!, SMOOTH).put(
      'box',
      0,
      0,
      0.2,
      0.4,
      0.4,
      0.035,
      STONE[1]!,
      SMOOTH,
    )
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        if ((i + j) % 2 !== 0) {
          k.put('box', -0.12 + i * 0.08, -0.12 + j * 0.08, 0.234, 0.08, 0.08, 0.004, '#3a3530', SMOOTH)
        }
      }
    }
    for (const [x, y, c, h] of [
      [-0.12, -0.12, CREAM, 0.09],
      [-0.04, -0.04, CREAM, 0.06],
      [0.12, 0.12, '#23262b', 0.1],
      [0.12, -0.04, '#23262b', 0.06],
      [0.04, 0.12, '#23262b', 0.07],
    ] satisfies Array<[number, number, string, number]>) {
      k.put('cone', x, y, 0.235, 0.05, 0.05, h, c).put('ball', x, y, 0.235 + h, 0.035, 0.035, 0.035, c)
    }
    for (const s of [-1, 1]) {
      k.put('stub', s * 0.38, 0, -0.1, 0.2, 0.2, 0.24, STONE[2]!, SMOOTH)
    }
  }),
  thing('Hydrant', 'flat', 0.13, 0.32, 4, (k) => {
    k.put('cyl', 0, 0, -0.1, 0.17, 0.17, 0.13, RED)
      .put('cyl', 0, 0, 0.02, 0.12, 0.12, 0.2, RED)
      .put('dome', 0, 0, 0.22, 0.14, 0.14, 0.14, RED)
      .put('ball', 0, 0, 0.3, 0.045, 0.045, 0.045, BRASS)
      .put('nut', 0, -0.05, 0.14, 0.08, 0.08, 0.06, BRASS, METAL, FRONT)
    for (const s of [-1, 1]) {
      k.bar('cyl', [0, 0, 0.16], [s * 0.1, 0, 0.16], 0.06, RED)
    }
  }),
  thing(
    'News kiosk',
    'flat',
    0.42,
    0.98,
    2,
    (k) => {
      k.put('hex', 0, 0, -0.2, 0.72, 0.72, 0.26, STONE[2]!, SMOOTH)
        .put('hex', 0, 0, 0.06, 0.6, 0.6, 0.56, '#2f6a52', PLANKS)
        .put('box', 0, -0.25, 0.24, 0.38, 0.06, 0.3, '#ffe0a0', LIT)
        .put('box', 0, -0.31, 0.2, 0.46, 0.14, 0.03, CREAM, SMOOTH)
      row(5, 0.36, (x, i) =>
        k.put(
          'box',
          x,
          -0.33,
          0.23,
          0.07,
          0.09,
          0.02,
          [RED, '#f4f2ea', '#2f6fa8', '#e8b02e', '#f4f2ea'][i]!,
          SMOOTH,
          turned(0, 0.3),
        ),
      )
      k.put('hex', 0, 0, 0.62, 0.84, 0.84, 0.05, BRASS, SMOOTH).put(
        'onion',
        0,
        0,
        0.66,
        0.6,
        0.6,
        0.3,
        '#2f6a52',
        SMOOTH,
      )
    },
    { most: 3, shine: [[0, -0.6, 0.1, 0.7]] },
  ),
  thing('Street clock', 'flat', 0.2, 1.2, 2, (k) => {
    k.put('stub', 0, 0, -0.2, 0.24, 0.24, 0.36, '#2f4a42', SMOOTH).put('cyl', 0, 0, 0.1, 0.06, 0.06, 0.78, '#2f4a42')
    k.bar('tube', [0, 0, 1.0], [0, -0.075, 1.0], 0.38, '#2f4a42').bar(
      'tube',
      [0, 0, 1.0],
      [0, 0.075, 1.0],
      0.38,
      '#2f4a42',
    )
    for (const s of [-1, 1]) {
      k.bar('tube', [0, s * 0.05, 1.0], [0, s * 0.085, 1.0], 0.32, '#fdf6e0', lamp(1.6, 0.12))
    }
    k.bar('box', [0, -0.09, 1.0], [0.0, -0.09, 1.13], 0.02, '#23262b')
      .bar('box', [0, -0.09, 1.0], [0.09, -0.09, 0.97], 0.024, '#23262b')
      .put('cone', 0, 0, 1.18, 0.1, 0.1, 0.12, BRASS)
  }),
  thing('Cones around a hole', 'flat', 0.5, 0.42, 2, (k) => {
    // Nobody remembers who dug it. There are talks.
    k.put('tube', 0, 0, -0.1, 0.42, 0.4, 0.112, '#1c1a18').put(
      'heap',
      0.24,
      0.2,
      -0.04,
      0.44,
      0.4,
      0.2,
      '#8a7258',
      CHIPS,
    )
    around(
      4,
      0.38,
      (x, y) =>
        k
          .put('box', x, y, -0.02, 0.15, 0.15, 0.035, '#e8602a', SMOOTH)
          .put('cone', x, y, 0.01, 0.12, 0.12, 0.26, '#f0702a')
          .put('stub', x, y, 0.1, 0.085, 0.085, 0.05, '#fbfaf4'),
      0.6,
    )
    k.bar('box', [0.06, -0.1, -0.05], [0.0, -0.02, 0.42], 0.03, '#b98a52').put(
      'ball',
      0.0,
      0.0,
      0.05,
      0.13,
      0.13,
      0.12,
      '#f4c43a',
    )
  }),
]

const houses = [
  lot(
    'Brownstone',
    0.86,
    1.2,
    2.0,
    5,
    (k, rng) => {
      const c = rng.pick(['#8a5a48', '#9a6a52', '#7a4e40', '#a87858'])
      const f = 3 + rng.int(0, 1)
      const h = f * 0.44
      foot(k, 0.8, 1.02, STONE[2], 0.16, BLOCKS)
      k.put('house', 0, 0.1, 0.16, 0.76, 0.8, h, c, face(3, 3, 0.44, 0.25, 0.5)).put(
        'house',
        0.17,
        -0.32,
        0.16,
        0.34,
        0.16,
        h - 0.44,
        c,
        face(0, 3, 0.44, 0.2, 0.5),
      )
      cornice(k, 0, 0.1, 0.16 + h, 0.76, 0.8, '#4a3a34')
      steps(k, -0.19, -0.3, 0.3, 4, 0.26, '#a08a78')
      k.put('box', -0.19, -0.31, 0.16, 0.26, 0.06, 0.52, '#c4b09a', SMOOTH)
      door(k, -0.19, -0.335, 0.28, rng.pick(['#2f5a48', '#23303c', '#8a2e2a']), 0.17, 0.34)
      for (const s of [-1, 1]) {
        k.bar('box', [-0.19 + s * 0.13, -0.36, 0.44], [-0.19 + s * 0.13, -0.7, 0.14], 0.02, IRON)
      }
      chimney(k, 0.24, 0.34, 0.2 + h, 0.24, c, 0.15)
      k.put('posy', 0.17, -0.34, 0.12 + h - 0.4, 0.3, 0.16, 0.12, '#e8508a')
    },
    { shine: [[-0.19, -0.8, 0.1, 0.5]] },
  ),
  lot(
    'Corner deli',
    1.15,
    1.1,
    1.85,
    3,
    (k, rng) => {
      const c = rng.pick(BRICK)
      foot(k, 1.1, 1.0, STONE[0])
      k.put('house', 0, 0.08, 0.05, 1.0, 0.78, 1.36, c, face(0, 2, 0.45, 0.26, 0.85))
      cornice(k, 0, 0.08, 1.41, 1.0, 0.78, CREAM)
      awning(k, 0, -0.31, 0.44, 0.96, '#2f7a4a', 0.24)
      board(k, 0, -0.33, 0.49, 0.7, 0.12, '#2f7a4a', CREAM)
      for (const [x, c2, n] of [
        [-0.3, '#e8862e', 5],
        [-0.06, '#7ab83a', 5],
        [0.36, '#d8342e', 4],
      ] satisfies Array<[number, string, number]>) {
        k.put('box', x, -0.46, 0.02, 0.2, 0.14, 0.13, '#a98556', PLANKS)
        for (let i = 0; i < n; i++) {
          k.put('ball', x - 0.06 + (i % 3) * 0.06, -0.49 + Math.floor(i / 3) * 0.06, 0.16, 0.065, 0.065, 0.065, c2)
        }
      }
      escape(k, -0.18, -0.31, 0.92, 2)
      waterTank(k, 0.22, 0.16, 1.46, 0.28)
    },
    { shine: [[0, -0.8, 0.1, 0.9]] },
  ),
  lot(
    'Diner',
    1.7,
    1.05,
    1.15,
    2,
    (k) => {
      foot(k, 1.66, 0.98, STONE[1], 0.08)
      k.put('box', 0, 0.12, 0.08, 1.4, 0.56, 0.18, '#dce2e6', RIBS)
        .put('box', 0, 0.12, 0.26, 1.36, 0.54, 0.2, '#ffe6b0', LIT)
        .put('box', 0, 0.12, 0.46, 1.44, 0.6, 0.09, '#dce2e6', METAL)
        .put('vault', 0, 0.12, 0.55, 1.4, 0.56, 0.12, '#dce2e6', METAL)
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.7, 0.12, 0.08, 0.56, 0.56, 0.48, '#dce2e6', RIBS)
      }
      row(7, 1.2, (x) => k.put('box', x, -0.15, 0.26, 0.03, 0.03, 0.2, '#dce2e6', METAL))
      k.put('box', 0, -0.17, 0.2, 1.42, 0.02, 0.035, RED, lamp(4, 0.6)).put(
        'box',
        0,
        -0.19,
        0.49,
        1.42,
        0.02,
        0.03,
        '#4ad0e0',
        lamp(5, 0.7),
      )
      k.put('box', 0, -0.2, 0.08, 0.26, 0.12, 0.46, '#dce2e6', METAL).put(
        'box',
        0,
        -0.265,
        0.1,
        0.17,
        0.02,
        0.36,
        '#ffe6b0',
        LIT,
      )
      for (const s of [-1, 1]) {
        k.put('box', 0.46 + s * 0.2, 0.1, 0.6, 0.03, 0.03, 0.2, IRON)
      }
      k.put('box', 0.46, 0.1, 0.74, 0.66, 0.07, 0.24, RED, SMOOTH)
      board(k, 0.46, 0.05, 0.77, 0.56, 0.17, RED, '#fff4d8')
      neon(k, 0.46, 0.05, 0.75, 0.62, 0.21, '#ff9ad0')
      k.put('tube', -0.4, 0.12, 0.63, 0.24, 0.24, 0.16, '#fbfaf4', SMOOTH)
        .put('ring', -0.26, 0.12, 0.71, 0.15, 0.15, 0.1, '#fbfaf4', SMOOTH, turned(0, Math.PI / 2))
        .put('tube', -0.4, 0.12, 0.785, 0.2, 0.2, 0.012, '#5a3a24')
    },
    { most: 2, shine: [[0, -0.8, 0.1, 1.2]] },
  ),
  lot(
    'Fire station',
    1.4,
    1.2,
    2.2,
    1,
    (k) => {
      const c = BRICK[0]!
      foot(k, 1.36, 1.14, STONE[1])
      k.put('house', -0.14, 0.12, 0.05, 1.0, 0.84, 0.98, c, face(3, 2, 0.5, 0.3, 0.45))
      cornice(k, -0.14, 0.12, 1.03, 1.0, 0.84, CREAM)
      for (const s of [-1, 1]) {
        k.put('box', -0.14 + s * 0.24, -0.31, 0.05, 0.38, 0.05, 0.42, CREAM, SMOOTH)
          .put('box', -0.14 + s * 0.24, -0.325, 0.05, 0.31, 0.04, 0.36, RED, RIBS)
          .put('box', -0.14 + s * 0.24, -0.35, 0.28, 0.26, 0.01, 0.06, '#ffe0a0', LIT)
      }
      board(k, -0.14, -0.33, 0.52, 0.7, 0.12, CREAM, RED)
      k.put('house', 0.5, 0.3, 0.05, 0.36, 0.36, 1.62, c, face(3, 2, 0.6, 0.3, 0.3)).put(
        'box',
        0.5,
        0.3,
        1.67,
        0.46,
        0.46,
        0.06,
        CREAM,
        SMOOTH,
      )
      corners(0.3, 0.3, (x, y) => k.put('box', 0.5 + x, 0.3 + y, 1.72, 0.05, 0.05, 0.22, CREAM))
      k.put('hip', 0.5, 0.3, 1.93, 0.5, 0.5, 0.24, '#4a5a5a').put(
        'stub',
        0.5,
        0.3,
        1.74,
        0.17,
        0.17,
        0.14,
        BRASS,
        METAL,
      )
      k.put('box', 0.36, -0.36, 0.04, 0.4, 0.2, 0.1, '#7a5438', PLANKS)
        .put('ball', 0.4, -0.3, 0.22, 0.1, 0.07, 0.16, '#fbfaf4')
        .put('ball', 0.4, -0.34, 0.32, 0.09, 0.09, 0.085, '#fbfaf4')
        .put('ball', 0.41, -0.385, 0.32, 0.03, 0.03, 0.03, '#23262b')
        .put('ball', 0.36, -0.36, 0.35, 0.03, 0.03, 0.05, '#23262b')
        .put('ball', 0.42, -0.33, 0.25, 0.03, 0.03, 0.03, '#23262b')
    },
    { most: 1, shine: [[-0.14, -0.8, 0.1, 0.9]] },
  ),
  lot(
    'Picture palace',
    1.35,
    1.2,
    1.9,
    1,
    (k) => {
      foot(k, 1.3, 1.12, STONE[1])
      k.put('house', 0, 0.16, 0.05, 1.16, 0.76, 1.0, '#8a3a4a', blank(1))
      for (const [w, h] of [
        [0.7, 1.24],
        [0.44, 1.44],
        [0.2, 1.64],
      ] as const) {
        k.put(
          'box',
          0,
          -0.17,
          0.05,
          w,
          0.14 + (0.7 - w) * 0.12,
          h,
          w > 0.5 ? '#c8a06a' : w > 0.3 ? '#e8c88a' : '#f4e2b8',
          SMOOTH,
        )
      }
      k.put('box', 0, -0.36, 0.44, 1.12, 0.42, 0.16, '#fbf4e0', lamp(1.6, 0.14))
      for (const z of [0.43, 0.6]) {
        k.put('box', 0, -0.37, z, 1.16, 0.44, 0.022, RED, SMOOTH)
      }
      board(k, 0, -0.565, 0.47, 0.9, 0.11, '#fbf4e0', '#23262b')
      row(9, 1.04, (x, i) =>
        k.put('ball', x, -0.59, 0.43, 0.045, 0.045, 0.045, i % 2 !== 0 ? '#ffd84a' : '#ff9a4a', lamp(7, 0.7)),
      )
      for (const s of [-1, 1]) {
        k.put('box', s * 0.32, -0.23, 0.07, 0.2, 0.03, 0.3, '#ffd89a', LIT)
        neon(k, s * 0.13, -0.28, 0.72, 0.03, 0.5, s > 0 ? '#4ad0e0' : '#ff7ac0')
      }
      k.put('box', 0, -0.28, 0.05, 0.22, 0.16, 0.28, BRASS, METAL).put(
        'box',
        0,
        -0.37,
        0.2,
        0.15,
        0.02,
        0.11,
        '#ffe6b0',
        LIT,
      )
      k.put('gem', 0, -0.17, 1.66, 0.14, 0.14, 0.26, '#ffd84a', lamp(5, 0.6))
    },
    { most: 1, shine: [[0, -0.8, 0.1, 1.5]] },
  ),
  lot(
    'Donut shop',
    1.05,
    1.0,
    1.62,
    1,
    (k) => {
      // You can see it from space. You can smell it from there too.
      foot(k, 1.0, 0.96, STONE[1])
      k.put('house', 0, 0.12, 0.05, 0.86, 0.62, 0.58, '#f4d8c4', face(1, 1, 0.58, 0.3, 0.95)).put(
        'box',
        0,
        0.12,
        0.63,
        0.94,
        0.7,
        0.05,
        '#7a4a30',
        SMOOTH,
      )
      awning(k, 0, -0.16, 0.5, 0.84, '#f08ab8')
      door(k, 0, -0.2, 0.05, '#7a4a30', 0.2, 0.36)
      const z = 1.1
      const n = 18
      for (let i = 0; i < n; i++) {
        const p = (t: number): [number, number, number] => [
          Math.cos((t / n) * TAU) * 0.29,
          0.1,
          z + Math.sin((t / n) * TAU) * 0.29,
        ]
        const q = (t: number): [number, number, number] => [p(t)[0], 0.045, p(t)[2]]
        k.bar('cyl', p(i - 0.12), p(i + 1.12), 0.26, '#d89a50').bar('cyl', q(i - 0.12), q(i + 1.12), 0.235, '#f490be')
      }
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4
        const r = 0.23 + (i % 3) * 0.055
        k.put(
          'box',
          Math.cos(a) * r,
          -0.07 + Math.abs((i % 3) - 1) * 0.012,
          z + Math.sin(a) * r,
          0.05,
          0.02,
          0.018,
          ['#4ad0e0', '#f4e04a', '#fbfaf4', '#8a6ad8', '#e8503a'][i % 5]!,
          SMOOTH,
          turned(0, 0, a * 3),
        )
      }
      for (const s of [-1, 1]) {
        k.put('box', s * 0.2, 0.14, 0.66, 0.05, 0.05, 0.2, IRON)
      }
    },
    { most: 1, shine: [[0, -0.7, 0.1, 0.9]] },
  ),
  lot(
    'Bubble laundromat',
    1.05,
    1.0,
    1.3,
    1,
    (k) => {
      foot(k, 1.0, 0.94, STONE[1])
      k.put('box', 0, 0.12, 0.05, 0.9, 0.62, 0.9, '#e4eef2', SMOOTH).put(
        'box',
        0,
        -0.19,
        0.76,
        0.9,
        0.03,
        0.17,
        '#4a9ac8',
        SMOOTH,
      )
      for (const x of [0.12, 0.24]) {
        k.put('cyl', x, -0.2, 0.845, 0.08, 0.08, 0.03, '#fbfaf4', SMOOTH, FRONT)
      }
      board(k, -0.2, -0.2, 0.78, 0.36, 0.12, '#4a9ac8', '#fbfaf4')
      k.bar('tube', [0, -0.1, 0.42], [0, -0.23, 0.42], 0.6, '#c4d0d6', METAL).bar(
        'tube',
        [0, -0.12, 0.42],
        [0, -0.245, 0.42],
        0.48,
        '#6ac0e0',
        lamp(1.6, 0.08),
      )
      for (const [x, z, c] of [
        [-0.08, 0.34, RED],
        [0.08, 0.38, '#f4c43a'],
        [0, 0.28, '#5a8a48'],
        [-0.02, 0.46, '#fbfaf4'],
      ] satisfies Array<[number, number, string]>) {
        k.put('ball', x, -0.245, z, 0.17, 0.03, 0.11, c, MATTE, turned(0, 0, x * 5))
      }
      door(k, 0.36, -0.2, 0.05, '#4a9ac8', 0.14, 0.34)
      for (const [x, y, z, s] of [
        [-0.3, 0.1, 1.02, 0.26],
        [-0.12, 0.2, 1.1, 0.34],
        [0.12, 0.1, 1.03, 0.24],
        [0.26, 0.22, 1.0, 0.18],
        [-0.24, 0.0, 1.22, 0.13],
        [0.06, 0.12, 1.28, 0.1],
      ] as const) {
        k.put('globe', x, y, z, s, s, s, '#eaf7fc', [0.1, 0.1, 0.2, 0.05])
      }
    },
    { most: 1, shine: [[0, -0.7, 0.1, 0.8]] },
  ),
  lot(
    'Billboard loft',
    1.2,
    1.1,
    2.55,
    2,
    (k, rng) => {
      const c = rng.pick(BRICK)
      foot(k, 1.16, 1.04, STONE[0])
      k.put('house', 0, 0.08, 0.05, 1.04, 0.82, 1.32, c, face(4, 2, 0.44, 0.34, 0.5))
      cornice(k, 0, 0.08, 1.37, 1.04, 0.82, IRON)
      escape(k, 0.2, -0.33, 0.5, 3, 0.4)
      for (const x of [-0.36, 0, 0.36]) {
        k.put('box', x, 0.0, 1.4, 0.04, 0.04, 0.44, IRON).bar('box', [x, 0.3, 1.42], [x, 0.0, 1.9], 0.03, IRON)
      }
      k.put('box', 0, -0.03, 1.62, 1.06, 0.05, 0.66, '#5ac0d0', SMOOTH)
      const [w, z] = [-0.16, 1.92]
      k.bar('flute', [w - 0.24, -0.08, z - 0.12], [w + 0.2, -0.08, z + 0.16], 0.16, '#fbfaf4', METAL).put(
        'gem',
        w + 0.28,
        -0.07,
        z + 0.1,
        0.13,
        0.05,
        0.18,
        '#ffd84a',
        lamp(3, 0.6),
      )
      board(k, 0.24, -0.06, 1.7, 0.42, 0.13, '#e8503a', '#fff4d8')
      board(k, 0.26, -0.06, 1.98, 0.36, 0.17, '#5ac0d0', '#fff4d8')
      for (const x of [-0.3, 0.3]) {
        k.bar('box', [x, -0.05, 1.6], [x, -0.24, 1.58], 0.02, IRON).put(
          'box',
          x,
          -0.25,
          1.57,
          0.09,
          0.05,
          0.05,
          '#fff0c0',
          lamp(6, 0.15),
        )
      }
    },
    { shine: [[0, -0.75, 0.1, 0.6]] },
  ),
  lot(
    'First National Bank',
    1.35,
    1.25,
    1.55,
    1,
    (k) => {
      foot(k, 1.3, 1.18, STONE[1], 0.16, SMOOTH)
      k.put('house', 0, 0.18, 0.16, 1.06, 0.74, 0.66, '#e4ddcc', blank(3))
      steps(k, 0, -0.5, 0.16, 3, 0.9, STONE[1]!)
      row(6, 0.96, (x) =>
        k
          .put('stub', x, -0.36, 0.16, 0.11, 0.11, 0.62, '#f2ecde', SMOOTH)
          .put('box', x, -0.36, 0.76, 0.14, 0.14, 0.04, '#f2ecde', SMOOTH),
      )
      k.put('box', 0, 0.06, 0.8, 1.16, 1.0, 0.09, '#f2ecde', SMOOTH)
        .put('roof', 0, 0.06, 0.89, 1.0, 1.16, 0.26, '#e4ddcc', SMOOTH, Math.PI / 2)
        .put('cyl', 0, -0.44, 0.99, 0.17, 0.17, 0.05, BRASS, METAL, FRONT)
      k.put('box', 0, -0.21, 0.16, 0.24, 0.05, 0.44, BRASS, METAL)
        .put('tube', 0, 0.2, 1.0, 0.5, 0.5, 0.2, '#e4ddcc', SMOOTH)
        .put('dome', 0, 0.2, 1.2, 0.5, 0.5, 0.46, '#5a9a88', SMOOTH)
        .put('cyl', 0, 0.2, 1.42, 0.05, 0.05, 0.1, BRASS)
      flag(k, 0.5, -0.5, 0.1, 0.72, '#2f6fa8', 0.2)
    },
    { most: 1, shine: [[0, -0.8, 0.2, 0.9]] },
  ),
  lot(
    'Jazz Age tower',
    1.5,
    1.5,
    5.6,
    1,
    (k, rng) => {
      const c = rng.pick(['#d8c8a4', '#c8b49a', '#b8c0b4'])
      const [f, t] = [face(2, 1, 0.42, 0.2, 0.5), '#8a6a3a']
      foot(k, 1.46, 1.46, STONE[0], 0.06)
      let z = 0.06
      for (const [w, h] of [
        [1.36, 0.9],
        [1.1, 1.5],
        [0.86, 1.1],
        [0.6, 0.66],
      ] as const) {
        k.put('house', 0, 0, z, w, w, h, c, f).put('box', 0, 0, z + h, w + 0.04, w + 0.04, 0.05, t, METAL)
        for (const s of [-1, 1]) {
          k.put('box', s * w * 0.3, -w / 2, z, 0.06, 0.06, h + 0.16, t, METAL)
            .put('box', s * w * 0.3, w / 2, z, 0.06, 0.06, h + 0.16, t, METAL)
            .put('box', (s * w) / 2, 0, z, 0.06, 0.06, h + 0.16, t, METAL)
        }
        z += h
      }
      for (let i = 0; i < 4; i++) {
        const s = 0.5 - i * 0.12
        k.put('cyl', 0, 0, z + 0.04 + i * 0.17, s, s, 0.19, STEEL, SHINY)
        around(8, s / 2, (x, y, a) =>
          k.put('tri', x, y, z + 0.09 + i * 0.17, 0.09, 0.03, 0.11, '#ffe6a0', lamp(4.5, 0.12), a + Math.PI / 2),
        )
      }
      k.put('cone', 0, 0, z + 0.7, 0.14, 0.14, 0.86, STEEL, SHINY)
      k.put('arch', 0, -0.69, 0.06, 0.44, 0.08, 0.6, t, METAL).put(
        'box',
        0,
        -0.68,
        0.06,
        0.3,
        0.04,
        0.44,
        '#ffe6b0',
        LIT,
      )
    },
    { most: 1, shine: [[0, -1.0, 0.1, 1.1]] },
  ),
  lot(
    'Twisted tower',
    1.4,
    1.4,
    4.9,
    1,
    (k, rng) => {
      const c = rng.pick(['#7ab0c8', '#88b8b0', '#a0a8d0'])
      foot(k, 1.36, 1.36, STONE[1], 0.06, SMOOTH)
      k.put('cyl', 0, 0, 0.06, 1.1, 1.1, 0.36, '#ffe6b8', LIT)
      const n = 11
      for (let i = 0; i < n; i++) {
        const s = 1.0 - i * 0.026
        k.put('box', 0, 0, 0.42 + i * 0.4, s, s, 0.32, c, BLACKGLASS, i * 0.14).put(
          'box',
          0,
          0,
          0.74 + i * 0.4,
          s + 0.1,
          s + 0.1,
          0.075,
          '#f2f0ea',
          SMOOTH,
          i * 0.14 + 0.07,
        )
      }
      k.put('leaf', 0, 0, 4.78, 0.64, 0.64, 0.2, GREEN).put('cyl', 0, 0, 0.42, 0.2, 0.2, 4.3, STEEL)
      awning(k, 0, -0.5, 0.38, 0.4, '#33404a')
    },
    { most: 1, shine: [[0, -0.9, 0.1, 1.1]] },
  ),
]

const wonders = [
  thing(
    'Statue of the Machinist',
    'flat',
    1.84,
    5.4,
    1,
    (k) => {
      // Eyes on the horizon, hand on the feed override.
      const g = '#6fae9a'
      const S: Style = [0, 0, 0.5, 0.1]
      k.put('box', 0, 0, -0.6, 2.6, 2.6, 0.7, STONE[1]!, BLOCKS)
        .put('box', 0, 0, 0.1, 2.0, 2.0, 0.16, STONE[0]!, SMOOTH)
        .put('taper', 0, 0, 0.26, 1.6, 1.6, 1.3, STONE[1]!, BLOCKS)
        .put('box', 0, 0, 1.5, 1.3, 1.3, 0.14, STONE[0]!, SMOOTH)
        .put('nut', 0, 0, 1.64, 1.2, 1.2, 0.3, g, S)
      board(k, 0, -0.74, 0.7, 0.7, 0.24, BRASS, '#5a4424')
      for (const s of [-1, 1]) {
        k.put('box', s * 0.7, -0.8, 0.26, 0.16, 0.16, 0.2, IRON).put(
          'ball',
          s * 0.7,
          -0.8,
          0.54,
          0.2,
          0.2,
          0.2,
          '#ffe6b0',
          lamp(4, 0.15),
        )
      }
      const z = 1.94
      for (const s of [-1, 1]) {
        k.put('stub', s * 0.17, 0, z, 0.3, 0.32, 0.96, g, S).put(
          'ball',
          s * 0.17,
          -0.09,
          z + 0.05,
          0.28,
          0.48,
          0.22,
          g,
          S,
        )
      }
      k.put('taper', 0, 0, z + 0.82, 0.66, 0.42, 0.28, g, S)
        .put('taper', 0, 0, z + 1.72, 0.84, 0.46, -0.9, g, S)
        .put('box', 0, -0.21, z + 0.62, 0.46, 0.05, 0.86, '#7fbea8', S)
        .put('ball', 0, 0, z + 1.68, 0.8, 0.44, 0.3, g, S)
        .put('cyl', 0, 0, z + 1.74, 0.17, 0.17, 0.16, g, S)
        .put('ball', 0, 0, z + 2.02, 0.38, 0.4, 0.44, g, S)
        .put('box', 0, -0.17, z + 2.02, 0.36, 0.12, 0.1, '#e8f4ee', SHINY)
        .put('dome', 0, 0.01, z + 2.08, 0.43, 0.45, 0.46, g, S)
        .put('box', 0, -0.25, z + 2.08, 0.32, 0.2, 0.04, g, S)
      k.bar('cyl', [0.38, 0, z + 1.6], [0.62, -0.04, z + 2.0], 0.2, g, S)
        .bar('cyl', [0.62, -0.04, z + 2.0], [0.6, -0.08, z + 2.46], 0.17, g, S)
        .put('ball', 0.6, -0.08, z + 2.5, 0.22, 0.2, 0.2, g, S)
        .put('flute', 0.6, -0.08, z + 2.5, 0.2, 0.2, 0.62, '#f0c83a', SHINY)
        .put('tube', 0.6, -0.08, z + 2.5, 0.23, 0.23, 0.2, g, S)
        .put('gem', 0.6, -0.08, z + 3.06, 0.24, 0.24, 0.34, '#ffd84a', lamp(7, 0.8))
      k.bar('cyl', [-0.38, 0, z + 1.6], [-0.5, -0.08, z + 1.14], 0.2, g, S)
        .bar('cyl', [-0.5, -0.08, z + 1.14], [-0.3, -0.32, z + 1.06], 0.16, g, S)
        .put('ball', -0.28, -0.33, z + 1.06, 0.18, 0.18, 0.18, g, S)
        .put('box', -0.3, -0.36, z + 0.9, 0.44, 0.08, 0.52, '#7fbea8', S, turned(-0.2, 0.2))
        .put('gear', -0.28, -0.39, z + 1.2, 0.2, 0.2, 0.05, BRASS, METAL, turned(-0.2, Math.PI / 2 + 0.2))
    },
    {
      most: 1,
      shine: [
        [0, -1.4, 0.3, 1.4],
        [1.2, 0.6, 0.3, 0.8],
      ],
    },
  ),
  thing(
    'Great gear clock',
    'flat',
    1.7,
    4.4,
    1,
    (k) => {
      k.put('box', 0, 0, -0.6, 3.0, 1.9, 0.68, STONE[1]!, BLOCKS)
      for (const s of [-1, 1]) {
        k.put('taper', s * 0.92, 0.1, 0.08, 0.5, 0.7, 2.6, BRICK[0]!, BLOCKS)
          .put('box', s * 0.92, 0.1, 2.68, 0.5, 0.7, 0.1, CREAM, SMOOTH)
          .put('house', s * 0.92, 0.1, 0.08, 0.36, 0.86, 0.6, BRICK[0]!, face(3, 2, 0.6, 0.3, 0.5))
          .put('onion', s * 0.92, 0.1, 2.76, 0.44, 0.44, 0.52, '#5a9a88', SMOOTH)
      }
      k.put('box', 0, 0.2, 0.9, 1.5, 0.34, 0.2, IRON, METAL)
      const z = 2.3
      k.put('gear', 0, 0.12, z, 2.7, 2.7, 0.24, BRASS, METAL, FRONT)
        .put('tube', 0, -0.08, z, 2.0, 2.0, 0.09, '#fdf6e0', lamp(1.8, 0.1), FRONT)
        .put('ring', 0, -0.16, z, 2.06, 2.06, 0.09, IRON, METAL, FRONT)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU
        k.put(
          'box',
          Math.sin(a) * 0.84,
          -0.18,
          z + Math.cos(a) * 0.84 - (i % 3 !== 0 ? 0.05 : 0.09),
          i % 3 !== 0 ? 0.05 : 0.08,
          0.03,
          i % 3 !== 0 ? 0.1 : 0.18,
          '#23262b',
          SMOOTH,
          turned(0, 0, a),
        )
      }
      k.bar('box', [0, -0.2, z - 0.1], [-0.36, -0.2, z + 0.36], 0.08, '#23262b')
        .bar('box', [0, -0.22, z - 0.12], [0.22, -0.22, z + 0.7], 0.055, '#23262b')
        .put('nut', 0, -0.17, z, 0.24, 0.24, 0.12, BRASS, METAL, FRONT)
      k.put('gear', -0.72, -0.1, 0.92, 0.94, 0.94, 0.2, STEEL, METAL, FRONT)
        .put('gear', 0.0, -0.1, 0.62, 0.7, 0.7, 0.2, '#c87a4a', METAL, FRONT)
        .put('gear', 0.62, -0.1, 0.94, 0.84, 0.84, 0.2, STEEL, METAL, FRONT)
      for (const [x, q] of [
        [-0.72, 0.92],
        [0, 0.62],
        [0.62, 0.94],
      ] as const) {
        k.put('nut', x, -0.28, q, 0.18, 0.18, 0.08, IRON, METAL, FRONT)
      }
      k.put('box', 0, 0.12, 3.6, 0.62, 0.4, 0.09, CREAM, SMOOTH)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.24, 0.12, 3.68, 0.07, 0.3, 0.4, CREAM, SMOOTH)
      }
      k.put('stub', 0, 0.12, 3.8, 0.32, 0.32, 0.3, BRASS, METAL).put(
        'roof',
        0,
        0.12,
        4.06,
        0.7,
        0.5,
        0.26,
        '#5a9a88',
        SMOOTH,
      )
    },
    { most: 1, shine: [[0, -1.2, 0.3, 1.5]] },
  ),
  thing(
    'Spindle Tower',
    'flat',
    1.3,
    7.4,
    1,
    (k) => {
      // 90 floors, 24,000 rpm. The tenants hold on.
      k.put('tube', 0, 0, -0.6, 2.4, 2.4, 0.7, STONE[1]!, SMOOTH)
        .put('drum', 0, 0, 0.1, 1.7, 1.7, 0.7, '#c8d4da', towerFace(2, 5, 0.35, 0.3, 0.9))
        .put('tube', 0, 0, 0.8, 1.84, 1.84, 0.1, STEEL, METAL)
        .put('drum', 0, 0, 0.9, 1.3, 1.3, 2.4, '#8fa4b0', towerFace(2, 5, 0.4, 0.24, 0.7))
        .put('tube', 0, 0, 3.3, 1.46, 1.46, 0.12, BRASS, METAL)
        .put('drum', 0, 0, 3.42, 1.06, 1.06, 1.5, '#8fa4b0', towerFace(2, 5, 0.38, 0.24, 0.7))
        .put('tube', 0, 0, 4.92, 1.24, 1.24, 0.1, STEEL, METAL)
        .put('nut', 0, 0, 5.02, 1.1, 1.1, 0.4, BRASS, SHINY)
        .put('stub', 0, 0, 5.42, 0.74, 0.74, 0.4, STEEL, SHINY)
        .put('flute', 0, 0, 5.8, 0.4, 0.4, 1.5, '#e8c04a', SHINY)
        .put('ball', 0, 0, 7.3, 0.16, 0.16, 0.16, RED, lamp(6, 0.6))
      around(6, 0.66, (x, y, a) => k.put('box', x, y, 0.9, 0.08, 0.1, 2.4, STEEL, METAL, a))
      around(12, 0.72, (x, y) => k.put('ball', x, y, 3.42, 0.07, 0.07, 0.07, '#ffe6a0', lamp(6, 0.2)))
      k.put('arch', 0, -0.86, 0.1, 0.5, 0.16, 0.56, STEEL, METAL).put(
        'box',
        0,
        -0.86,
        0.1,
        0.34,
        0.12,
        0.4,
        '#ffe6b0',
        LIT,
      )
      around(5, 1.05, (x, y) => k.put('ball', x, y, 0.2, 0.28, 0.28, 0.26, GREEN), 0.2)
    },
    {
      most: 1,
      shine: [
        [0, -1.2, 0.2, 1.4],
        [1.1, 0.5, 0.2, 0.8],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const fireEngine = () =>
  merge([
    ...tires(0.42, 0.18, 0.09),
    ...tires(-0.38, 0.18, 0.09),
    ...tires(-0.18, 0.18, 0.09),
    slab(0.5, 0, 0.09, 0.38, 0.43, 0.34, 0.41, 0.36, WHITE),
    slab(0.51, 0, 0.26, 0.38, 0.435, 0.35, 0.42, 0.14, ...glassy),
    slab(-0.2, 0, 0.09, 1.0, 0.43, 1.0, 0.43, 0.3, WHITE),
    box(-0.2, 0, 0.2, 1.004, 0.436, 0.04, '#fbfaf4'),
    ...[-0.5, -0.22, 0.06].flatMap((x) => [-1, 1].map((s) => box(x, s * 0.217, 0.25, 0.22, 0.012, 0.11, '#b4bcc2'))),
    ...[-0.07, 0.07].map((y) => slab(-0.2, y, 0.44, 1.1, 0.02, 1.1, 0.02, 0.03, '#d8dee4')),
    ...[-0.66, -0.5, -0.34, -0.18, -0.02, 0.14, 0.28].map((x) => box(x, 0, 0.445, 0.02, 0.14, 0.02, '#d8dee4')),
    can(-0.52, 0, 0.42, 0.09, 0.08, 'z', '#8a949e', 10),
    box(0.5, 0.1, 0.455, 0.07, 0.12, 0.04, '#3a7aff', -11),
    box(0.5, -0.1, 0.455, 0.07, 0.12, 0.04, '#ff3a2a', -11),
    box(0.695, 0, 0.09, 0.02, 0.42, 0.06, '#d8dee4'),
    ...lamps(0.7, 0.15, 0.17, -0.705),
  ])
const police = () =>
  merge([
    ...tires(0.27, 0.155),
    ...tires(-0.27, 0.155),
    slab(0, 0, 0.06, 0.88, 0.38, 0.86, 0.36, 0.13, '#1f2c4a'),
    box(0, 0, 0.075, 0.34, 0.386, 0.12, '#fbfaf4'),
    slab(-0.04, 0, 0.19, 0.54, 0.34, 0.34, 0.29, 0.12, ...glassy),
    slab(-0.05, 0, 0.3, 0.34, 0.29, 0.3, 0.27, 0.02, WHITE),
    box(-0.05, 0.075, 0.32, 0.07, 0.1, 0.035, '#3a7aff', -11),
    box(-0.05, -0.075, 0.32, 0.07, 0.1, 0.035, '#ff3a2a', -11),
    box(-0.05, 0, 0.32, 0.06, 0.05, 0.03, '#d8dee4'),
    ...lamps(0.435, 0.12, 0.12, -0.435),
  ])
const sausage = () =>
  merge([
    // Diplomatic plates.
    ...tires(0.3, 0.16, 0.08),
    ...tires(-0.3, 0.16, 0.08),
    slab(0, 0, 0.09, 0.92, 0.36, 0.98, 0.4, 0.14, '#e0a860'),
    orb(0, 0, 0.3, 1.06, 0.26, 0.24, '#c04a30'),
    orb(0.44, 0, 0.31, 0.2, 0.22, 0.2, '#c04a30'),
    orb(-0.44, 0, 0.31, 0.2, 0.22, 0.2, '#c04a30'),
    ...[-1, 1].map((s) => orb(0, s * 0.15, 0.24, 1.02, 0.14, 0.18, '#eab870')),
    ...[-0.33, -0.2, -0.07, 0.06, 0.19].map((x, i) =>
      pipe(x - 0.06, i % 2 !== 0 ? 0.05 : -0.05, 0.42, x + 0.07, i % 2 !== 0 ? -0.05 : 0.05, 0.42, WHITE, 0.018),
    ),
    slab(0.33, 0, 0.36, 0.2, 0.2, 0.1, 0.15, 0.09, ...glassy),
    ...lamps(0.49, 0.12, 0.14, -0.49),
  ])
const cargo = () =>
  merge([
    ...[-0.17, 0.19].flatMap((x) => [
      hoop(0, 0, 0, 0.066, 0.008, '#23262b', 12)
        .rotateX(Math.PI / 2)
        .translate(x, 0, 0.075),
    ]),
    pipe(-0.17, 0, 0.08, -0.08, 0, 0.09, WHITE),
    pipe(-0.08, 0, 0.09, -0.12, 0, 0.2, WHITE),
    pipe(-0.08, 0, 0.09, 0.02, 0, 0.09, WHITE),
    slab(0.06, 0, 0.07, 0.2, 0.13, 0.24, 0.16, 0.11, WHITE),
    orb(0.03, 0.0, 0.2, 0.08, 0.1, 0.09, '#e8b02e'),
    orb(0.1, 0.0, 0.2, 0.08, 0.1, 0.08, '#c8342e'),
    pipe(-0.02, -0.05, 0.27, -0.02, 0.05, 0.27, '#23262b', 0.008),
    ...rider(-0.12, 0, 0.21, '#2f8a9a'),
    orb(-0.115, 0, 0.42, 0.085, 0.08, 0.05, '#fbfaf4'),
  ])
const rides: Array<Ride> = [
  {
    name: 'Fire engine',
    as: 'lorry',
    weight: 1,
    near: fireEngine,
    far: () =>
      merge([
        box(0, 0, 0.05, 1.4, 0.43, 0.34, WHITE),
        box(-0.2, 0, 0.2, 1.01, 0.44, 0.04, '#fbfaf4'),
        box(0.51, 0, 0.28, 0.4, 0.44, 0.13, '#121a28'),
        box(-0.2, 0, 0.42, 1.0, 0.16, 0.05, '#d8dee4'),
      ]),
    colors: [RED, '#d83a2a'],
  },
  {
    name: 'Patrol car',
    as: 'car',
    weight: 1,
    near: police,
    far: () => farBody(0.88, 0.38, 0.27, 0.04, '#1f2c4a'),
    colors: ['#fbfaf4'],
  },
  {
    name: 'Hot dog wagon',
    as: 'van',
    weight: 1,
    near: sausage,
    far: () =>
      merge([box(0, 0, 0.05, 0.98, 0.4, 0.22, '#e6b06a'), slab(0, 0, 0.24, 1.04, 0.24, 0.94, 0.18, 0.18, '#c04a30')]),
    colors: ['#f4c43a'],
  },
  {
    name: 'Cargo bike',
    as: 'bike',
    weight: 3,
    near: cargo,
    far: () => merge([box(0.05, 0, 0.02, 0.24, 0.15, 0.16, WHITE), box(-0.12, 0, 0.05, 0.1, 0.11, 0.38, '#2f8a9a')]),
    colors: ['#2f6a52', '#e8703a', '#2f6fa8', '#e8b02e'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Water taxi',
    half: 0.66,
    v: 0.52,
    turn: 0.45,
    wake: 0.8,
    size: 1,
    each: 34,
    most: 2,
    colors: ['#f4c02a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.66, 0.17, 0.15, -0.04],
            [-0.1, 0.2, 0.14, -0.08],
            [0.36, 0.16, 0.17, -0.06],
            [0.66, 0.015, 0.24, 0.04],
          ],
          '#f4f2ea',
          0.09,
          '#23262b',
        ),
        slab(-0.18, 0, 0.12, 0.7, 0.3, 0.62, 0.27, 0.15, ...glassy),
        slab(-0.18, 0, 0.27, 0.72, 0.33, 0.68, 0.3, 0.025, WHITE),
        ...[-0.4, -0.18, 0.04].flatMap((x) => [-1, 1].map((s) => box(x, s * 0.147, 0.12, 0.03, 0.02, 0.15, WHITE))),
        ...[-0.46, -0.37, -0.28, -0.19, -0.1, -0.01, 0.08].map((x, i) =>
          box(x, 0, 0.245, 0.09, 0.325, 0.028, i % 2 !== 0 ? '#23262b' : '#fbfaf4'),
        ),
        box(-0.1, 0, 0.295, 0.09, 0.2, 0.06, '#fff0b0', -11),
      ]),
  },
  {
    name: 'Bathtub captain',
    half: 0.34,
    v: 0.13,
    turn: 0.5,
    wake: 0.2,
    size: 1,
    each: 60,
    most: 1,
    colors: ['#fbfaf4', '#f4b8c8'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.34, 0.13, 0.17, 0.04],
            [-0.2, 0.17, 0.15, -0.03],
            [0.2, 0.17, 0.15, -0.03],
            [0.34, 0.11, 0.18, 0.05],
          ],
          '#8fd0e0',
          0.1,
          WHITE,
        ),
        ...rider(-0.1, 0, 0.08, '#c98f68'),
        orb(-0.095, 0, 0.305, 0.09, 0.09, 0.05, '#23303c'),
        pipe(0.12, 0, 0.1, 0.12, 0, 0.5, '#8a6a48', 0.01),
        slab(0.12, 0, 0.24, 0.012, 0.26, 0.012, 0.16, 0.24, '#e8503a'),
        orb(0.02, 0.06, 0.14, 0.1, 0.1, 0.07, '#f4fafc'),
        orb(-0.02, -0.07, 0.14, 0.12, 0.1, 0.07, '#f4fafc'),
        orb(0.2, 0, 0.17, 0.09, 0.07, 0.06, '#f4c43a'),
        orb(0.225, 0, 0.215, 0.05, 0.05, 0.05, '#f4c43a'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: [
    '#33415c',
    '#c8342e',
    '#f4f2ea',
    '#5f7f8a',
    '#e8b02e',
    '#3a3d42',
    '#8a6ad8',
    '#2f8a6a',
    '#d88a9a',
    '#a8b4bc',
  ],
  hats: [
    {
      name: 'Ball cap',
      share: 0.14,
      colors: [RED, '#2f6fa8', '#2f6a52', '#23262b'],
      model: () =>
        merge([
          orb(-0.004, 0, 0.373, 0.09, 0.088, 0.066, WHITE),
          slab(0.052, 0, 0.364, 0.055, 0.07, 0.05, 0.06, 0.01, WHITE),
        ]),
    },
    {
      name: 'Bowler',
      share: 0.07,
      colors: ['#23262b', '#5a4636'],
      model: () => merge([can(0, 0, 0.37, 0.057, 0.01, 'z', WHITE, 12), orb(0, 0, 0.388, 0.085, 0.083, 0.08, WHITE)]),
    },
    {
      name: 'Hard hat',
      share: 0.07,
      colors: ['#f4c02a', '#fbfaf4', '#f0702a'],
      model: () =>
        merge([
          can(0.006, 0, 0.368, 0.058, 0.01, 'z', WHITE, 12),
          orb(0, 0, 0.38, 0.098, 0.094, 0.08, WHITE),
          box(0, 0, 0.405, 0.09, 0.016, 0.02, WHITE),
        ]),
    },
    {
      name: 'Headphones',
      share: 0.08,
      colors: ['#23262b', RED, '#fbfaf4'],
      model: () =>
        merge([
          hoop(0, 0, 0, 0.05, 0.007, WHITE, 12)
            .rotateX(Math.PI / 2)
            .rotateZ(Math.PI / 2)
            .translate(0, 0, 0.352),
          ...[-1, 1].map((s) => can(0, s * 0.048, 0.345, 0.022, 0.018, 'y', WHITE, 8)),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'downtown', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
