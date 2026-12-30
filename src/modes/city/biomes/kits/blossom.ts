import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SLATES, SMOOTH, STRAW, STRIPES } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  around,
  FRONT,
  barrel,
  blank,
  board,
  type Boat,
  type Clothes,
  corners,
  foot,
  kit,
  lot,
  type Pack,
  type Ride,
  rope,
  row,
  steps,
  thing,
  tree,
  turned,
} from './parts'
import { can, farBody, glassy, hullOf, lamps, orb, peak, pipe, rider, spoked, tires, WHITE } from './rolling'

/* Blossom: raked gravel, red bridges, paper windows. Everything has been put exactly there. */

const PINK = ['#f8b0c8', '#f4a0bc', '#fbc8d8']
const RED = '#d8402e'
const DARK = '#4a3a34'
const PAPER = '#fbf4e4'
const SLATE = '#4a5666'
const STONE = ['#a8a89e', '#98988e', '#b8b8ae']
const BAMBOO = '#8fb04a'
const GLOWS = [2.2, 0.02, 0, 0]

/** A roof whose eaves turn up, with a ridge on it. */
const swoop = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, c = SLATE, top = true) => {
  k.put('eaves', x, y, z, w, d, h, c, SLATES)
  if (top) {
    k.put('box', x, y, z + h * 0.94, w * 0.4, 0.06, 0.07, DARK, SMOOTH)
      .put('ball', x - w * 0.2, y, z + h * 0.94 + 0.05, 0.08, 0.08, 0.1, DARK)
      .put('ball', x + w * 0.2, y, z + h * 0.94 + 0.05, 0.08, 0.08, 0.1, DARK)
  }
}
/** Paper screens between dark posts, on the front of something. */
const shoji = (k: Kit, x: number, y: number, z: number, w: number, h: number, n: number, turn = 0) => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  k.put('box', x, y, z, w, 0.03, h, PAPER, GLOWS, turn)
  row(n + 1, w, (u, i) =>
    k.put(
      'box',
      x + c * u + s * 0.014,
      y + s * u - c * 0.014,
      z,
      i % 2 !== 0 ? 0.014 : 0.035,
      0.03,
      h,
      DARK,
      MATTE,
      turn,
    ),
  )
  for (const t of [0.02, 0.36, 0.66, 0.97]) {
    k.put(
      'box',
      x + s * 0.014,
      y - c * 0.014,
      z + h * t - 0.008,
      w,
      0.03,
      t > 0.9 || t < 0.1 ? 0.03 : 0.013,
      DARK,
      MATTE,
      turn,
    )
  }
}
const lampion = (k: Kit, x: number, y: number, z: number, s: number, c = '#f0503a') =>
  k
    .put('ball', x, y, z, s, s, s * 1.2, c, lamp(3.4, 0.14))
    .put('cyl', x, y, z + s * 0.52, s * 0.5, s * 0.5, s * 0.16, DARK)
    .put('cyl', x, y, z - s * 0.68, s * 0.5, s * 0.5, s * 0.16, DARK)

const trees = [
  tree('Cherry in bloom', 0.95, 1.6, 6, (k, rng) => {
    const p = rng.pick(['#f0b2c8', '#f4c6d4', '#f7dbe3', '#ea9fbc'])
    k.plant('cherry', 0, 0, -0.03, rng.range(1.35, 1.6), '#7d6a3e', { second: p, bark: '#4d3a35' })
    for (let i = 0; i < 7; i++) {
      k.put(
        'cyl',
        Math.cos(i * 2.4) * (0.16 + i * 0.05),
        Math.sin(i * 2.4) * (0.15 + i * 0.04),
        -0.35,
        0.06,
        0.05,
        0.36,
        p,
      )
    }
  }),
  tree('Weeping cherry', 0.86, 1.6, 3, (k, rng) => {
    k.plant('weeping', 0, 0, -0.03, rng.range(1.4, 1.6), rng.pick(['#eab0c4', '#f0bccc']), {
      second: rng.pick(['#f3bccf', '#f7d2de', '#ec9fbc']),
      bark: '#4d3a35',
    })
  }),
  tree('Bamboo grove', 0.78, 2.1, 4, (k, rng) => {
    k.plant('bamboo', 0, 0, -0.03, rng.range(1.7, 2.1), rng.pick(['#7aa040', '#86a848']), {
      second: '#a8b850',
      bark: rng.pick(['#8fae4a', '#a3b658']),
    })
  }),
  tree('Cloud pine', 0.78, 1.35, 3, (k, rng) => {
    k.plant('blackpine', 0, 0, -0.03, rng.range(1.15, 1.35), rng.pick(['#3f6a40', '#4a7650']), { bark: '#6a5648' })
  }),
  tree('Red maple', 0.72, 1.3, 2, (k, rng) => {
    k.plant('momiji', 0, 0, -0.03, rng.range(1.1, 1.3), rng.pick(['#b8301f', '#c4391f', '#a02a22']), {
      second: rng.pick(['#e05a28', '#d8482e']),
      bark: '#6a5c50',
    })
  }),
]

const plants = [
  thing('Azalea dome', 'slope', 0.42, 0.44, 5, (k, rng) => {
    k.plant('azalea', 0, 0, -0.09, rng.range(0.42, 0.52), '#4f8a4a', {
      second: rng.pick(['#e85a9a', '#f8f0f2', '#d8482e', '#c070c0']),
    })
  }),
  thing('Iris bed', 'shore', 0.38, 0.52, 3, (k, rng) => {
    k.plant('grass', 0, 0, -0.08, 0.5, '#6a9a4a').plant('tulips', 0.04, 0.02, -0.08, 0.58, '#7aa854', {
      second: rng.pick(['#6a4ac8', '#8a6ae0', '#f0e4f8']),
      turn: 1,
      wide: 0.8,
    })
  }),
  thing('Lotus', 'water', 0.46, 0.34, 4, (k) => {
    for (const [x, y, z, s] of [
      [0, 0, 0.05, 0.32],
      [0.26, 0.12, 0.1, 0.26],
      [-0.24, 0.14, 0.03, 0.3],
      [0.06, -0.26, 0.07, 0.28],
    ] as const) {
      k.put('cyl', x, y, -0.2, 0.014, 0.014, 0.2 + z, '#6a9a54')
        .put('cone', x, y, z + 0.05, s, s, -0.06, '#6aa05a')
        .put('tube', x, y, z + 0.045, s, s, 0.012, '#7fb468')
    }
    k.put('cyl', 0.2, -0.12, -0.2, 0.016, 0.016, 0.42, '#6a9a54')
      .put('agave', 0.2, -0.12, 0.2, 0.24, 0.24, 0.17, '#f8a8c4')
      .put('cyl', 0.2, -0.12, 0.22, 0.05, 0.05, 0.05, '#f0d04a')
    k.put('gem', -0.08, -0.06, 0.2, 0.09, 0.09, 0.13, '#f8a8c4').put(
      'cyl',
      -0.08,
      -0.06,
      -0.2,
      0.014,
      0.014,
      0.42,
      '#6a9a54',
    )
  }),
  thing('Tea bushes', 'slope', 0.62, 0.23, 4, (k) => {
    for (const y of [-0.24, 0.06, 0.36]) {
      row(5, 0.9, (x, i) =>
        k.plant('clipped', x, y - 0.05, -0.1, 0.33, i % 2 !== 0 ? '#5f9a44' : '#6aa84c', { wide: 0.86, turn: i }),
      )
    }
  }),
  thing('Moss and ferns', 'cliff', 0.36, 0.3, 3, (k) => {
    k.put('ball', 0, 0.04, 0, 0.5, 0.2, 0.32, '#6a9a4a')
      .plant('fern', 0, -0.04, 0.0, 0.28, '#7ab050')
      .plant('fern', 0.16, -0.02, -0.14, 0.18, '#7aa854', { turn: 1 })
  }),
]

const rocks = [
  thing(
    'Zen garden',
    'flat',
    0.72,
    0.42,
    2,
    (k) => {
      k.put('box', 0, 0, -0.25, 1.36, 1.0, 0.27, DARK, SMOOTH).put(
        'box',
        0,
        0,
        0.0,
        1.28,
        0.92,
        0.035,
        '#ece6d8',
        SMOOTH,
      )
      for (let i = 0; i < 9; i++) {
        k.put('box', 0, -0.4 + i * 0.1, 0.035, 1.26, 0.022, 0.008, '#d0c8b4', SMOOTH)
      }
      for (const [x, y, r] of [
        [-0.3, 0.1, 0.22],
        [0.36, -0.14, 0.16],
      ] as const) {
        for (const s of [1, 1.5]) {
          k.put('ring', x, y, 0.03, r * 2 * s, r * 2 * s, 0.018, '#d8d0be')
        }
        k.put('rock', x, y, -0.04, r * 1.4, r * 1.1, r * 1.7, STONE[1]!, MATTE, x * 9).put(
          'lumps',
          x,
          y - r * 0.4,
          0.03,
          r * 1.2,
          r * 0.7,
          0.07,
          '#6a9a4a',
        )
      }
    },
    { most: 4 },
  ),
  thing('Stacked stones', 'slope', 0.24, 0.6, 3, (k) => {
    let z = -0.08
    for (const [s, h, x] of [
      [0.42, 0.2, 0],
      [0.32, 0.15, 0.02],
      [0.24, 0.13, -0.02],
      [0.17, 0.1, 0.01],
      [0.1, 0.08, 0],
    ] as const) {
      k.put('ball', x, 0, z + h / 2, s, s * 0.88, h * 1.1, STONE[Math.round(s * 10) % 3]!)
      z += h * 0.96
    }
  }),
  thing('Mossy boulder', 'slope', 0.54, 0.6, 3, (k, rng) => {
    k.put('rock', 0, 0, -0.22, 0.94, 0.8, 0.8, STONE[0]!, MATTE, rng.range(0, 6))
      .put('lumps', 0.02, 0, 0.3, 0.72, 0.6, 0.26, '#6a9a4a')
      .put('rock', 0.4, -0.24, -0.14, 0.36, 0.3, 0.36, STONE[2]!, MATTE, 2)
    around(12, 0.45, (x, y, a) =>
      k.bar('cyl', [x, y * 0.86, 0.17], [Math.cos(a + 0.55) * 0.45, Math.sin(a + 0.55) * 0.387, 0.17], 0.05, '#e8dcb8'),
    )
    for (const a of [-2, -1.4, -0.8]) {
      k.put('box', Math.cos(a) * 0.475, Math.sin(a) * 0.41, 0.02, 0.05, 0.012, 0.15, '#fbf8f0', SMOOTH, a + Math.PI / 2)
    }
  }),
  thing('Stepping stones', 'shore', 0.56, 0.08, 2, (k) => {
    for (let i = 0; i < 5; i++) {
      k.put(
        'tube',
        -0.44 + i * 0.22,
        (i % 2 !== 0 ? 1 : -1) * 0.07,
        -0.3,
        0.24,
        0.2,
        0.34 + (i % 2) * 0.02,
        STONE[i % 3]!,
        SMOOTH,
        i,
      )
    }
  }),
]

const props = [
  thing(
    'Stone lantern',
    'flat',
    0.22,
    0.74,
    5,
    (k) => {
      k.put('hex', 0, 0, -0.2, 0.34, 0.34, 0.27, STONE[1]!, SMOOTH)
        .put('cyl', 0, 0, 0.05, 0.13, 0.13, 0.26, STONE[0]!)
        .put('hex', 0, 0, 0.3, 0.26, 0.26, 0.05, STONE[2]!, SMOOTH)
        .put('hex', 0, 0, 0.35, 0.17, 0.17, 0.14, '#ffdc9a', lamp(5, 0.1))
      around(6, 0.085, (x, y) => k.put('box', x, y, 0.35, 0.03, 0.03, 0.14, STONE[1]!))
      k.put('cone', 0, 0, 0.49, 0.42, 0.42, 0.16, STONE[1]!).put('gem', 0, 0, 0.62, 0.07, 0.07, 0.12, STONE[2]!)
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing(
    'Red gate',
    'flat',
    0.56,
    1.15,
    3,
    (k) => {
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.4, 0, -0.2], [s * 0.36, 0, 0.94], 0.09, RED).put(
          'cyl',
          s * 0.398,
          0,
          -0.1,
          0.125,
          0.125,
          0.18,
          DARK,
        )
      }
      k.put('box', 0, 0, 0.72, 0.9, 0.06, 0.07, RED)
        .put('box', 0, 0, 0.92, 1.02, 0.1, 0.06, RED)
        .put('box', 0, 0, 0.98, 1.12, 0.14, 0.045, DARK)
        .put('box', 0, -0.01, 0.78, 0.13, 0.05, 0.15, '#33424a')
      for (const s of [-1, 1]) {
        k.put('box', s * 0.54, 0, 0.965, 0.14, 0.135, 0.045, DARK, SMOOTH, turned(0, 0, -s * 0.24))
      }
    },
    { most: 8 },
  ),
  thing(
    'Humpback bridge',
    'flat',
    0.8,
    0.62,
    2,
    (k) => {
      const at = (t: number, y: number, up: number): [number, number, number] => [
        (t - 0.5) * 1.5,
        y,
        0.03 + Math.sin(t * Math.PI) * 0.28 + up,
      ]
      for (let i = 0; i < 10; i++) {
        const t = (i + 0.5) / 10
        k.put(
          'box',
          ...at(t, 0, -0.03),
          0.17,
          0.46,
          0.035,
          '#c87858',
          SMOOTH,
          turned(0, 0, -Math.cos(t * Math.PI) * 0.54),
        )
      }
      for (const y of [-0.23, 0.23]) {
        for (let i = 0; i < 8; i++) {
          k.bar('box', at(i / 8, y, 0.24), at((i + 1.03) / 8, y, 0.24), 0.045, RED).bar(
            'box',
            at(i / 8, y, -0.03),
            at((i + 1.03) / 8, y, -0.03),
            0.06,
            RED,
          )
        }
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const p = at(t, y, t === 0 || t === 1 ? -0.25 : -0.05)
          k.put('box', ...p, 0.045, 0.045, t === 0 || t === 1 ? 0.54 : 0.34, RED)
          if (t !== 0.25 && t !== 0.75) {
            k.put('gem', p[0], y, p[2] + (t === 0.5 ? 0.33 : 0.53), 0.07, 0.07, 0.09, '#c8a03c', METAL)
          }
        }
      }
      k.put('ball', 0, 0, -0.04, 1.0, 0.44, 0.1, '#5aa8b8', [0, 0, 0.14, 0.2])
    },
    { most: 4 },
  ),
  thing(
    'Lampions on a line',
    'flat',
    0.62,
    0.9,
    3,
    (k) => {
      for (const x of [-0.58, 0.58]) {
        k.put('cyl', x, 0, -0.2, 0.045, 0.045, 1.1, BAMBOO)
      }
      rope(k, [-0.58, 0, 0.88], [0.58, 0, 0.88], 0.14, 0.01, DARK, 5, (x, y, z, i) =>
        lampion(k, x, y, z - 0.1, 0.12, i % 2 !== 0 ? '#fbf0d0' : '#f0503a'),
      )
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing(
    'Water spout',
    'flat',
    0.32,
    0.4,
    2,
    (k) => {
      k.put('tube', 0, -0.08, -0.15, 0.36, 0.34, 0.3, STONE[0]!, SMOOTH).put(
        'tube',
        0,
        -0.08,
        0.148,
        0.28,
        0.26,
        0.008,
        '#4aa0b0',
        [0, 0, 0.14, 0.2],
      )
      k.put('cyl', 0.02, 0.22, -0.1, 0.045, 0.045, 0.5, BAMBOO)
        .bar('cyl', [0.02, 0.24, 0.36], [0, -0.02, 0.27], 0.05, BAMBOO)
        .put('cyl', 0, -0.03, 0.15, 0.014, 0.014, 0.13, '#d8f0f4')
      k.bar('cyl', [-0.14, -0.14, 0.17], [0.16, -0.1, 0.18], 0.016, BAMBOO).put(
        'cyl',
        0.16,
        -0.1,
        0.15,
        0.06,
        0.06,
        0.05,
        BAMBOO,
      )
      k.put('lumps', -0.2, 0.12, -0.05, 0.26, 0.24, 0.16, '#6a9a4a')
    },
    { most: 5 },
  ),
  thing('Umbrella and bench', 'flat', 0.58, 0.84, 3, (k) => {
    k.put('box', 0, -0.06, 0.12, 0.64, 0.3, 0.05, RED, SMOOTH)
    corners(0.54, 0.22, (x, y) => k.put('box', x, y - 0.06, -0.15, 0.04, 0.04, 0.28, DARK))
    k.put('cyl', 0.1, 0.16, -0.2, 0.03, 0.03, 0.98, DARK).put('cone', 0.1, 0.16, 0.64, 0.86, 0.86, 0.2, '#e0503a')
    around(8, 0.21, (x, y) => k.bar('box', [0.1, 0.16, 0.84], [0.1 + x * 2, 0.16 + y * 2, 0.65], 0.013, PAPER))
    k.put('cyl', -0.14, -0.06, 0.17, 0.07, 0.07, 0.06, '#6a8a5a').put('box', 0.08, -0.08, 0.17, 0.14, 0.1, 0.012, DARK)
    for (const [x, c] of [
      [0.05, '#f8b0c8'],
      [0.08, PAPER],
      [0.11, '#8ab45a'],
    ] satisfies Array<[number, string]>) {
      k.put('ball', x, -0.08, 0.2, 0.035, 0.035, 0.035, c)
    }
  }),
  thing(
    'Waving cat',
    'flat',
    0.24,
    0.56,
    1,
    (k) => {
      k.put('box', 0, 0, -0.15, 0.36, 0.3, 0.2, RED, SMOOTH)
        .put('ball', 0, 0.01, 0.2, 0.28, 0.24, 0.3, '#fbf8f0')
        .put('ball', 0, 0, 0.4, 0.26, 0.23, 0.22, '#fbf8f0')
      for (const s of [-1, 1]) {
        k.put('cone', s * 0.08, 0, 0.47, 0.09, 0.06, 0.1, '#fbf8f0')
          .put('ball', s * 0.05, -0.11, 0.42, 0.026, 0.02, 0.035, '#1c1a18')
          .put('ball', s * 0.07, -0.08, 0.07, 0.11, 0.13, 0.08, '#fbf8f0')
      }
      k.bar('cyl', [0.12, -0.02, 0.26], [0.17, -0.05, 0.5], 0.07, '#fbf8f0')
        .put('ball', 0.17, -0.055, 0.53, 0.09, 0.09, 0.1, '#fbf8f0')
        .put('ring', 0, 0, 0.29, 0.22, 0.2, 0.04, RED)
        .put('ball', 0, -0.12, 0.29, 0.05, 0.04, 0.05, '#e8b83a', METAL)
        .put('ball', -0.02, -0.13, 0.16, 0.11, 0.04, 0.15, '#e8b83a', METAL)
    },
    { most: 2 },
  ),
  thing(
    'Carp streamers',
    'flat',
    0.5,
    1.4,
    2,
    (k) => {
      k.put('cyl', -0.3, 0, -0.2, 0.04, 0.04, 1.56, PAPER).put('gem', -0.3, 0, 1.34, 0.1, 0.1, 0.12, '#e8b83a', METAL)
      for (const [z, c, s] of [
        [1.14, '#33404a', 1],
        [0.88, RED, 0.86],
        [0.66, '#3a7ab8', 0.72],
      ] satisfies Array<[number, string, number]>) {
        k.put('ball', -0.3 + 0.28 * s, 0, z, 0.52 * s, 0.15 * s, 0.17 * s, c)
          .put('ring', -0.3 + 0.06, 0, z, 0.13 * s, 0.13 * s, 0.03, PAPER, MATTE, turned(0, 0, Math.PI / 2))
          .put(
            'tri',
            -0.3 + 0.58 * s,
            0.015,
            z,
            0.2 * s,
            0.22 * s,
            0.03,
            c,
            SMOOTH,
            turned(0, Math.PI / 2).multiply(turned(Math.PI / 2)),
          )
          .put('ball', -0.3 + 0.14 * s, -0.06 * s, z + 0.02, 0.05 * s, 0.03, 0.05 * s, PAPER)
      }
    },
    { most: 4 },
  ),
]

const houses = [
  lot(
    'Town house',
    1.2,
    1.1,
    1.4,
    5,
    (k, rng) => {
      foot(k, 1.1, 0.96, STONE[0], 0.06, BLOCKS)
      k.put('house', 0, 0.12, 0.06, 0.94, 0.68, 0.44, PAPER, blank(1))
      shoji(k, -0.14, -0.235, 0.08, 0.6, 0.38, 6)
      k.put('box', 0.33, -0.23, 0.06, 0.2, 0.03, 0.38, '#7a5a44', PLANKS).put(
        'box',
        0.33,
        -0.26,
        0.28,
        0.24,
        0.02,
        0.16,
        rng.pick(['#3a5a8a', RED, '#5a7a4a']),
        STRIPES,
      )
      swoop(k, 0, 0.06, 0.48, 1.18, 0.94, 0.2, SLATE, false)
      k.put('house', 0, 0.14, 0.62, 0.68, 0.5, 0.32, PAPER, blank(1))
      shoji(k, 0, -0.12, 0.7, 0.5, 0.2, 4)
      swoop(k, 0, 0.14, 0.92, 0.96, 0.8, 0.34)
      corners(0.92, 0.66, (x, y) => k.put('box', x, 0.12 + y, 0.06, 0.05, 0.05, 0.44, DARK))
      lampion(k, 0.5, -0.36, 0.4, 0.1)
    },
    { shine: [[0.4, -0.6, 0.2, 0.7]] },
  ),
  lot(
    'Tea house',
    1.4,
    1.25,
    1.1,
    2,
    (k) => {
      corners(1.1, 0.96, (x, y) => k.put('cyl', x, y, -0.4, 0.1, 0.1, 0.54, STONE[1]!))
      k.put('box', 0, 0, 0.12, 1.24, 1.1, 0.05, '#c8a878', PLANKS)
      shoji(k, 0, -0.2, 0.17, 0.84, 0.42, 6)
      for (const s of [-1, 1]) {
        shoji(k, s * 0.42, 0.13, 0.17, 0.66, 0.42, 4, (s * Math.PI) / 2)
      }
      k.put('box', 0, 0.45, 0.17, 0.84, 0.04, 0.42, PAPER, SMOOTH)
      corners(1.12, 0.96, (x, y) => k.put('box', x, y, 0.17, 0.05, 0.05, 0.46, DARK))
      k.put('hip', 0, 0, 0.6, 1.44, 1.3, 0.44, '#9a8a6a', STRAW).put('box', 0, 0, 1.0, 0.5, 0.12, 0.08, DARK, SMOOTH)
      k.put('pot', -0.34, -0.4, 0.17, 0.14, 0.14, 0.12, DARK, METAL)
        .put('box', 0.1, -0.4, 0.17, 0.3, 0.2, 0.07, DARK, SMOOTH)
        .put('cyl', 0.04, -0.4, 0.24, 0.05, 0.05, 0.045, '#8ab45a')
        .put('cyl', 0.16, -0.4, 0.24, 0.05, 0.05, 0.045, '#8ab45a')
      for (const [x, y] of [
        [0, -0.6],
        [0.05, -0.72],
      ] as const) {
        k.put('tube', x, y + 0.02, -0.2, 0.22, 0.16, 0.24, STONE[2]!, SMOOTH)
      }
    },
    { shine: [[0, -0.7, 0.2, 0.9]] },
  ),
  lot(
    'Noodle bar',
    1.1,
    1.0,
    1.1,
    2,
    (k) => {
      foot(k, 1.0, 0.86, STONE[1], 0.05, BLOCKS)
      k.put('box', 0, 0.16, 0.05, 0.86, 0.5, 0.6, '#8a5a40', PLANKS)
        .put('box', 0, -0.095, 0.3, 0.7, 0.02, 0.28, '#ffe0a0', [2.4, 0.04, 0, 0])
        .put('box', 0, -0.16, 0.26, 0.82, 0.2, 0.035, '#c8a878', SMOOTH)
      for (let i = 0; i < 5; i++) {
        k.put('box', -0.32 + i * 0.16, -0.17, 0.44, 0.15, 0.015, 0.16, i % 2 !== 0 ? RED : '#3a4a7a', SMOOTH)
      }
      swoop(k, 0, 0.06, 0.62, 1.12, 0.94, 0.26, SLATE, false)
      row(3, 0.5, (x) => k.put('cyl', x, -0.33, 0.05, 0.11, 0.11, 0.14, RED))
      for (const s of [-1, 1]) {
        lampion(k, s * 0.44, -0.3, 0.52, 0.13)
      } // The bowl is life size, for someone.
      k.put('stub', 0, 0.06, 1.0, 0.4, 0.4, -0.2, '#3a5a8a')
        .put('ring', 0, 0.06, 0.97, 0.41, 0.41, 0.04, PAPER)
        .put('tube', 0, 0.06, 0.96, 0.33, 0.33, 0.03, '#e8b85a')
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.03, 0.06, 0.98], [0.26 + s * 0.02, 0.16, 1.2], 0.02, RED)
      }
      k.put('ball', -0.07, 0.02, 1.0, 0.13, 0.1, 0.06, '#fbf8f0').put(
        'ball',
        -0.07,
        0.01,
        1.03,
        0.06,
        0.06,
        0.03,
        '#f0a02e',
      )
    },
    { most: 3, shine: [[0, -0.6, 0.2, 1.1]] },
  ),
  lot(
    'Bath house',
    1.7,
    1.4,
    1.65,
    1,
    (k) => {
      foot(k, 1.6, 1.26, STONE[0], 0.1, BLOCKS)
      k.put('house', 0, 0.14, 0.1, 1.3, 0.86, 0.5, PAPER, blank(1))
      for (const s of [-1, 1]) {
        shoji(k, s * 0.44, -0.3, 0.14, 0.4, 0.4, 4)
      }
      k.put('box', 0, -0.34, 0.1, 0.46, 0.1, 0.5, DARK, PLANKS).put(
        'box',
        0,
        -0.4,
        0.28,
        0.4,
        0.015,
        0.28,
        '#3a5aa8',
        STRIPES,
      )
      swoop(k, 0, 0.1, 0.58, 1.68, 1.26, 0.28, '#3f6a6a', false)
      k.put('house', 0, 0.16, 0.8, 0.86, 0.56, 0.34, PAPER, blank(1))
      shoji(k, 0, -0.13, 0.86, 0.7, 0.24, 6)
      swoop(k, 0, 0.16, 1.12, 1.16, 0.88, 0.38, '#3f6a6a')
      k.put('spire', 0, -0.36, 0.72, 0.6, 0.34, 0.24, '#3f6a6a', SLATES)
      k.put('tube', 0.62, 0.44, 0.1, 0.17, 0.17, 1.5, '#a86a50', RIBS)
      barrel(k, -0.66, -0.46, 0.1, 0.17)
      barrel(k, -0.5, -0.5, 0.1, 0.17)
      steps(k, 0, -0.56, 0.1, 2, 0.5, STONE[2]!)
    },
    { most: 1, shine: [[0, -0.8, 0.3, 1.1]] },
  ),
  lot(
    'Little shrine',
    1.02,
    1.5,
    1.25,
    2,
    (k) => {
      foot(k, 0.86, 1.0, STONE[1], 0.14, BLOCKS)
      k.put('box', 0, 0.16, 0.14, 0.56, 0.5, 0.46, PAPER, SMOOTH)
      corners(0.58, 0.52, (x, y) => k.put('cyl', x, 0.16 + y, 0.14, 0.06, 0.06, 0.5, RED))
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.32, -0.3, 0.14, 0.07, 0.07, 0.5, RED)
      }
      k.put('box', 0, -0.1, 0.14, 0.34, 0.03, 0.38, '#7a4a34', PLANKS)
      swoop(k, 0, 0.04, 0.6, 1.02, 1.1, 0.42, '#3f6a6a')
      rope(k, [-0.3, -0.33, 0.6], [0.3, -0.33, 0.6], 0.1, 0.05, '#e8d8a8', 4, (x, y, z, i) => {
        if (i % 2 !== 0) {
          k.put('spire', x, y - 0.02, z, 0.07, 0.015, -0.14, '#fbf8f0')
        }
      })
      k.put('box', 0, -0.32, 0.14, 0.26, 0.14, 0.13, '#8a5a40', PLANKS).put(
        'ball',
        0,
        -0.26,
        0.56,
        0.1,
        0.1,
        0.1,
        '#e8b83a',
        METAL,
      )
      steps(k, 0, -0.5, 0.14, 3, 0.4, STONE[2]!)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.36, -0.4, 0.14, 0.13, 0.16, 0.06, STONE[2]!, SMOOTH)
          .put('cone', s * 0.36, -0.39, 0.2, 0.1, 0.12, 0.17, '#fbf8f0')
          .put('ball', s * 0.36, -0.42, 0.34, 0.085, 0.09, 0.08, '#fbf8f0')
          .bar('cone', [s * 0.36, -0.44, 0.33], [s * 0.36, -0.51, 0.32], 0.05, '#fbf8f0')
          .bar('cone', [s * 0.36, -0.36, 0.22], [s * 0.36, -0.28, 0.4], 0.06, '#fbf8f0')
        for (const e of [-1, 1]) {
          k.put('cone', s * 0.36 + e * 0.026, -0.41, 0.365, 0.03, 0.03, 0.05, '#fbf8f0')
        }
        k.put('box', s * 0.36, -0.44, 0.26, 0.05, 0.05, 0.03, RED, SMOOTH)
      }
    },
    { most: 2 },
  ),
  lot('Farm with a deep roof', 1.4, 1.3, 1.5, 2, (k) => {
    foot(k, 1.2, 1.0, STONE[1], 0.06, BLOCKS)
    k.put('house', 0, 0.1, 0.06, 1.0, 0.72, 0.4, '#e8dcc0', blank(1))
    shoji(k, -0.1, -0.275, 0.08, 0.66, 0.34, 6)
    k.put('roof', 0, 0.1, 0.46, 1.36, 1.04, 0.98, '#8a7450', STRAW).put(
      'box',
      0,
      0.1,
      1.38,
      1.3,
      0.12,
      0.08,
      '#5a4a34',
      PLANKS,
    )
    row(6, 1.1, (x) => {
      for (const s of [-1, 1]) {
        k.bar('cyl', [x, 0.1 - s * 0.14, 1.26], [x, 0.1 + s * 0.06, 1.52], 0.035, '#5a4a34')
      }
    })
    k.put('box', 0.42, -0.4, 0.06, 0.24, 0.2, 0.16, '#a88a5a', PLANKS)
    row(4, 0.5, (x, i) =>
      k
        .put('ball', -0.3 + x, -0.44, 0.34 - (i % 2) * 0.02, 0.07, 0.07, 0.09, '#f0903a')
        .put('cyl', -0.3 + x, -0.44, 0.36, 0.008, 0.008, 0.1, DARK),
    )
  }),
  lot(
    'Capsule hotel',
    1.0,
    1.0,
    2.1,
    1,
    (k) => {
      // Forty rooms. Bring a small suitcase, or be one.
      foot(k, 0.9, 0.9, STONE[0], 0.06, SMOOTH)
      k.put('box', 0, 0.1, 0.06, 0.34, 0.5, 1.96, '#8a8f94', SMOOTH)
      for (let j = 0; j < 5; j++) {
        for (const s of [-1, 1]) {
          for (const y of [-0.16, 0.24]) {
            const x = s * (0.24 + ((j + (y > 0 ? 1 : 0)) % 2) * 0.04)
            const z = 0.46 + j * 0.31
            k.put(
              'box',
              x,
              y - ((j * 7 + s) % 3) * 0.03,
              z,
              0.38,
              0.36,
              0.27,
              j % 2 !== 0 ? '#fbf8f0' : '#f4e4e8',
              SMOOTH,
            ).put(
              'tube',
              x,
              y - 0.165 - ((j * 7 + s) % 3) * 0.03,
              z + 0.135,
              0.2,
              0.2,
              0.03,
              '#ffe0a0',
              [2.4, 0, 11.1, 0],
              FRONT,
            )
          }
        }
      }
      k.put('box', 0, -0.16, 0.06, 0.62, 0.3, 0.34, '#33404a', [1.4, 0, 0.6, 0])
      board(k, 0, -0.34, 0.3, 0.44, 0.1, RED, PAPER)
      k.put('cyl', 0.06, 0.2, 2.0, 0.02, 0.02, 0.3, DARK).put(
        'tube',
        -0.06,
        0.12,
        2.02,
        0.2,
        0.2,
        0.14,
        '#d8dcde',
        RIBS,
      )
    },
    { most: 1, shine: [[0, -0.7, 0.3, 0.8]] },
  ),
]

const wonders = [
  thing(
    'Five roof pagoda',
    'flat',
    2.1,
    5.4,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 3.0, 3.0, 0.74, STONE[1]!, BLOCKS).put(
        'box',
        0,
        0,
        0.24,
        2.6,
        2.6,
        0.1,
        STONE[2]!,
        SMOOTH,
      )
      let z = 0.34
      for (let i = 0; i < 5; i++) {
        const w = 1.6 - i * 0.2
        const h = i !== 0 ? 0.44 : 0.6
        k.put('box', 0, 0, z, w, w, h, PAPER, SMOOTH)
        corners(w, w, (x, y) => k.put('cyl', x, y, z, 0.1, 0.1, h, RED))
        for (let s = 0; s < 4; s++) {
          const a = (s * Math.PI) / 2
          const [sx, sy] = [Math.sin(a) * (w / 2 + 0.015), -Math.cos(a) * (w / 2 + 0.015)]
          shoji(k, sx, sy, z + 0.06, w * 0.56, h - 0.14, 4, a)
        }
        k.put('box', 0, 0, z + h - 0.06, w * 1.16, w * 1.16, 0.08, RED, SMOOTH).put(
          'eaves',
          0,
          0,
          z + h,
          w * 1.86,
          w * 1.86,
          0.42,
          '#3f5a6a',
          SLATES,
        )
        if (i % 2 === 0) {
          corners(w * 1.7, w * 1.7, (x, y) => lampion(k, x, y, z + h - 0.02, 0.13))
        }
        z += h + 0.3
      }
      k.put('cyl', 0, 0, z, 0.07, 0.07, 1.0, '#c8a03c', METAL)
      for (let i = 0; i < 5; i++) {
        k.put('ring', 0, 0, z + 0.22 + i * 0.12, 0.32 - i * 0.04, 0.32 - i * 0.04, 0.05, '#c8a03c', METAL)
      }
      k.put('gem', 0, 0, z + 0.92, 0.14, 0.14, 0.24, '#e8c04a', METAL)
      steps(k, 0, -1.5, 0.3, 4, 0.9, STONE[2]!)
    },
    {
      most: 1,
      shine: [
        [0, -1.7, 0.4, 1.3],
        [1.2, -1.2, 0.4, 0.8],
        [-1.2, -1.2, 0.4, 0.8],
      ],
    },
  ),
  thing(
    'Dragon in the clouds',
    'flat',
    3.2,
    2.7,
    1,
    (k) => {
      // It loops through the ground, because it can.
      const at = (t: number): [number, number, number] => [
        -2.3 + t * 4.5,
        Math.sin(t * 9) * 0.5,
        0.2 + Math.sin(t * Math.PI * 3 + 0.1) * 1.15 + t * 0.9,
      ]
      const n = 26
      for (let i = 0; i < n; i++) {
        const p = at(i / n)
        const q = at((i + 1.25) / n)
        const r = 0.16 + Math.sin(Math.min(1, i / n + 0.05) * 2.6) * 0.42
        if (Math.max(p[2], q[2]) < -0.45) {
          continue
        }
        k.bar('cyl', p, q, r, i % 2 !== 0 ? '#3fa07a' : '#48ac86')
          .put('ball', ...p, r, r, r, '#3fa07a')
          .bar('cone', [p[0], p[1], p[2] + r * 0.3], [p[0] - 0.08, p[1], p[2] + r * 0.5 + 0.2], 0.17, '#f0a03a')
      }
      const [x, y, z] = at(1)
      k.put('ball', x + 0.12, y, z + 0.05, 0.84, 0.62, 0.62, '#3fa07a')
        .put('box', x + 0.44, y, z - 0.1, 0.5, 0.34, 0.2, '#48ac86', SMOOTH)
        .put('box', x + 0.4, y, z - 0.26, 0.42, 0.28, 0.08, '#e8dcb0', SMOOTH, turned(0, 0, 0.24))
        .put('box', x + 0.4, y, z - 0.18, 0.4, 0.24, 0.06, '#d8402e', SMOOTH, turned(0, 0, 0.14))
      for (const s of [-1, 1]) {
        k.put('ball', x + 0.34, y + s * 0.2, z + 0.2, 0.2, 0.16, 0.22, '#fbf4d0', lamp(2.4, 0.2))
          .put('ball', x + 0.42, y + s * 0.23, z + 0.2, 0.09, 0.08, 0.12, '#1c1a18')
          .put('bough', x - 0.06, y + s * 0.14, z + 0.18, 0.4, 0.4, 0.6, '#f0dca0')
          .bar('cyl', [x + 0.62, y + s * 0.14, z + 0.02], [x + 0.9, y + s * 0.5, z - 0.2], 0.04, '#f0a03a')
          .put('ball', x + 0.66, y + s * 0.09, z + 0.12, 0.1, 0.09, 0.08, '#48ac86')
      }
      k.put('weep', x + 0.34, y, z - 0.6, 0.3, 0.3, 0.38, '#f0a03a').put(
        'ball',
        x + 0.68,
        y - 0.04,
        z - 0.3,
        0.26,
        0.26,
        0.26,
        '#ffe8a0',
        lamp(4, 0.4),
      )
      for (const [a, b, s] of [
        [-2.0, 0.2, 1.2],
        [-0.2, 0.3, 1.5],
        [1.1, -0.4, 1.3],
      ] as const) {
        k.put('lumps', a, b, -0.2, s, s * 0.8, 0.5, '#f4f0ec').put(
          'lumps',
          a + 0.4,
          b - 0.4,
          -0.2,
          s * 0.6,
          s * 0.5,
          0.36,
          '#fbf8f4',
          MATTE,
          1,
        )
      }
    },
    { most: 1, shine: [[2.2, -0.8, 0.3, 1]] },
  ),
  thing(
    'Moon gate garden',
    'flat',
    1.9,
    2.7,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 3.6, 0.44, 0.56, STONE[1]!, BLOCKS)
      for (const s of [-1, 1]) {
        k.put('box', s * 1.35, 0, 0.06, 0.9, 0.26, 1.5, PAPER, SMOOTH).put(
          'roof',
          s * 1.35,
          0,
          1.54,
          1.02,
          0.5,
          0.24,
          SLATE,
          SLATES,
        )
        shoji(k, s * 1.4, -0.135, 0.6, 0.46, 0.46, 4)
      }
      for (let i = 0; i < 12; i++) {
        const x = -0.99 + i * 0.18
        const r = Math.sqrt(Math.max(0, 0.98 - Math.min(Math.abs(x - 0.09), Math.abs(x + 0.09)) ** 2))
        k.put('box', x, 0, 0.02, 0.181, 0.24, 1.04 - r, PAPER, SMOOTH).put(
          'box',
          x,
          0,
          1.06 + r,
          0.181,
          0.24,
          1.02 - r,
          PAPER,
          SMOOTH,
        )
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const [x, z] = [Math.cos(a) * 1.0, 1.06 + Math.sin(a) * 1.0]
        k.put('box', x, 0, z, 0.28, 0.32, 0.12, STONE[1]!, SMOOTH, turned(0, 0, -a + Math.PI / 2))
      }
      k.put('eaves', 0, 0, 2.06, 1.7, 0.74, 0.3, SLATE, SLATES)
      for (const [x, y] of [
        [0, -0.5],
        [0.1, -0.85],
        [-0.06, -1.2],
      ] as const) {
        k.put('tube', x, y, -0.3, 0.42, 0.3, 0.33, STONE[2]!, SMOOTH)
      }
      k.put('lumps', 1.2, -0.6, -0.1, 0.9, 0.6, 0.5, '#5a9a4a')
        .put('posy', 1.2, -0.6, -0.1, 0.9, 0.6, 0.5, '#e85a9a')
        .put('rock', -1.3, -0.6, -0.2, 0.7, 0.5, 0.9, STONE[0]!)
      k.bar('cyl', [-0.95, 0.5, -0.2], [-0.6, 0.4, 2.0], 0.13, '#5f4638')
        .put('oak', -0.5, 0.3, 2.0, 1.4, 1.2, 0.7, PINK[0]!)
        .put('oak', -1.2, 0.4, 1.8, 1.1, 1.0, 0.6, PINK[1]!, MATTE, 1)
    },
    { most: 1 },
  ),
]

// ---------------------------------------------------------------- what moves

const keivan = () =>
  merge([
    // A van folded from one sheet of paper.
    slab(0, 0, 0.07, 0.84, 0.36, 0.84, 0.36, 0.14, WHITE),
    slab(0, 0, 0.21, 0.82, 0.35, 0.74, 0.32, 0.17, WHITE),
    slab(0.29, 0, 0.215, 0.27, 0.356, 0.2, 0.325, 0.13, ...glassy),
    slab(0.0, 0, 0.23, 0.22, 0.356, 0.22, 0.332, 0.1, ...glassy),
    slab(0, 0, 0.38, 0.74, 0.32, 0.7, 0.28, 0.02, '#fbf8f0'),
    ...[-1, 1].flatMap((s) => [
      box(-0.26, s * 0.18, 0.15, 0.24, 0.008, 0.14, '#fbf8f0'),
      can(-0.26, s * 0.184, 0.22, 0.045, 0.01, 'y', '#d8402e', 12),
    ]),
    box(0, 0, 0.13, 0.85, 0.365, 0.02, '#fbf8f0'),
    box(-0.1, 0, 0.4, 0.4, 0.26, 0.012, '#8a8f94'),
    slab(-0.1, 0, 0.41, 0.26, 0.16, 0.24, 0.14, 0.07, '#5a7a4a'),
    ...lamps(0.415, 0.13, 0.12, -0.425),
    ...tires(0.27, 0.165, 0.07, 0.045),
    ...tires(-0.27, 0.165, 0.07, 0.045),
  ])
const rickshaw = () =>
  merge([
    slab(-0.2, 0, 0.15, 0.24, 0.24, 0.28, 0.27, 0.12, WHITE),
    box(-0.14, 0, 0.24, 0.18, 0.22, 0.03, '#f4e4c0'),
    slab(-0.3, 0, 0.26, 0.04, 0.24, 0.03, 0.22, 0.16, '#33292a', 0, -0.03),
    slab(-0.24, 0, 0.42, 0.2, 0.27, 0.12, 0.26, 0.06, '#33292a', 0.05),
    slab(-0.12, 0, 0.42, 0.14, 0.26, 0.12, 0.25, 0.015, '#33292a'),
    ...rider(-0.2, 0, 0.26, '#e88ab0'),
    ...spoked(-0.18, 0.15, 0.135, '#33292a'),
    ...spoked(-0.18, -0.15, 0.135, '#33292a'),
    ...[-1, 1].map((s) => pipe(-0.08, s * 0.1, 0.17, 0.36, s * 0.07, 0.19, '#33292a', 0.009)),
    pipe(0.36, -0.08, 0.19, 0.36, 0.08, 0.19, '#33292a', 0.009),
    slab(0.27, 0, 0.15, 0.07, 0.1, 0.07, 0.12, 0.14, '#3a5a8a'),
    orb(0.28, 0, 0.33, 0.07, 0.07, 0.08, '#c98f68'),
    peak(0.28, 0, 0.36, 0.085, 0.05, '#e8d8a0', 10),
    pipe(0.27, 0.03, 0.16, 0.33, 0.03, 0.01, '#33415c', 0.02),
    pipe(0.27, -0.03, 0.16, 0.2, -0.03, 0.02, '#33415c', 0.02),
    orb(-0.06, 0.15, 0.24, 0.05, 0.05, 0.06, '#f0503a', 0.6),
  ])
const rides: Array<Ride> = [
  {
    name: 'Paper van',
    as: 'car',
    weight: 4,
    near: keivan,
    far: () => farBody(0.84, 0.36, 0.38),
    colors: ['#f8b0c8', '#a8d0b8', '#fbf0d0', '#a8c4e0', '#fbf8f0'],
  },
  {
    name: 'Rickshaw',
    as: 'car',
    weight: 2,
    near: rickshaw,
    far: () =>
      merge([
        box(-0.2, 0, 0.05, 0.3, 0.3, 0.24, WHITE),
        box(-0.26, 0, 0.28, 0.16, 0.26, 0.2, '#33292a'),
        box(0.27, 0, 0, 0.08, 0.12, 0.36, '#3a5a8a'),
      ]),
    colors: [RED, '#33292a', '#3a5a8a'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Tea house barge',
    half: 0.86,
    v: 0.12,
    turn: 0.25,
    wake: 0.25,
    size: 1,
    each: 60,
    most: 2,
    colors: ['#7a4a34', '#33424a'],
    model: () =>
      merge([
        slab(0, 0, -0.08, 1.4, 0.46, 1.6, 0.54, 0.18, WHITE),
        box(0, 0, 0.1, 1.56, 0.5, 0.015, '#c8a878'),
        box(-0.06, 0, 0.115, 0.92, 0.36, 0.24, '#fbf4e4', 0.4),
        ...[-0.5, -0.27, -0.04, 0.18, 0.4].map((x) => box(x, 0, 0.115, 0.025, 0.38, 0.26, '#4a3a34')),
        box(-0.06, 0, 0.23, 0.92, 0.37, 0.012, '#4a3a34'),
        slab(-0.06, 0, 0.36, 1.2, 0.6, 0.7, 0.14, 0.15, '#4a5666'),
        slab(-0.06, 0, 0.35, 1.26, 0.64, 1.2, 0.6, 0.02, '#4a3a34'),
        box(-0.06, 0, 0.51, 0.66, 0.05, 0.03, '#4a3a34'),
        ...[-1, 1].flatMap((s) => [-0.6, 0.5].map((x) => orb(x, s * 0.26, 0.28, 0.08, 0.08, 0.1, '#f0503a', 0.6))),
        slab(-0.72, 0.04, 0.11, 0.07, 0.1, 0.07, 0.12, 0.24, '#3a5a8a'),
        orb(-0.72, 0.04, 0.39, 0.07, 0.07, 0.08, '#c98f68'),
        peak(-0.72, 0.04, 0.42, 0.09, 0.05, '#e8d8a0', 10),
        pipe(-0.66, 0.1, 0.62, -0.8, 0.24, -0.1, '#8fb04a', 0.01),
      ]),
  },
  {
    name: 'Paper boat',
    half: 0.42,
    v: 0.16,
    turn: 0.5,
    wake: 0.15,
    size: 1,
    each: 30,
    most: 3,
    colors: ['#fbf8f0', '#f8c8d8', '#c8e0ec'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.42, 0.01, 0.2, 0.06],
            [-0.14, 0.13, 0.12, -0.04],
            [0.14, 0.13, 0.12, -0.04],
            [0.42, 0.01, 0.2, 0.06],
          ],
          '#f4ece0',
          0.04,
          '#e8dcc8',
        ),
        slab(0, 0, 0.05, 0.34, 0.12, 0.0, 0.01, 0.3, WHITE),
        ...rider(-0.2, 0, 0.05, '#e88ab0'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#e88ab0', '#3a5a8a', RED, '#fbf4e4', '#6a8a5a', '#7a5a9a', '#f0b0a0', '#33424a', '#a8c4e0'],
  hats: [
    {
      name: 'Straw cone hat',
      share: 0.35,
      colors: ['#e8d8a0', '#d8c488'],
      model: () =>
        merge([peak(0, 0, 0.358, 0.108, 0.07, WHITE, 12), can(0, 0, 0.359, 0.106, 0.006, 'z', '#a8945a', 12)]),
    },
    {
      name: 'Paper parasol',
      share: 0.16,
      colors: [RED, '#f8b0c8', '#fbf4e4', '#8a9ac8'],
      model: () =>
        merge([
          peak(0, 0.03, 0.48, 0.19, 0.075, WHITE, 12),
          can(0, 0.03, 0.481, 0.188, 0.006, 'z', '#fbf4e4', 12),
          pipe(0.02, 0.09, 0.2, 0, 0.03, 0.57, '#4a3a34', 0.006),
        ]),
    },
    {
      name: 'Flower in the hair',
      share: 0.2,
      colors: ['#f8b0c8', '#fbf8f0', '#f0503a'],
      model: () =>
        merge([
          orb(-0.03, 0, 0.392, 0.06, 0.07, 0.06, '#2a2224'),
          ...[0, 1, 2, 3, 4].map((i) =>
            orb(
              0.0 + Math.cos(i * 1.257) * 0.018,
              0.046,
              0.372 + Math.sin(i * 1.257) * 0.018,
              0.022,
              0.012,
              0.022,
              WHITE,
            ),
          ),
          orb(0, 0.052, 0.372, 0.014, 0.012, 0.014, '#f0d04a'),
          pipe(-0.05, -0.05, 0.39, -0.01, 0.055, 0.415, '#c8a03c', 0.004),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'blossom', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
