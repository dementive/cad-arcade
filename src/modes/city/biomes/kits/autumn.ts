import { face } from '../../places/houses'
import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SLATES, SMOOTH, STRAW, STRIPES } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  barrel,
  board,
  type Boat,
  chimney,
  type Clothes,
  crate,
  door,
  fire,
  foot,
  FRONT,
  kit,
  logs,
  lot,
  type Pack,
  pane,
  post,
  type Ride,
  rope,
  row,
  steps,
  thing,
  tree,
  turned,
} from './parts'
import { can, farBody, glassy, hoop, hullOf, lamps, orb, paddler, pipe, rider, tires, WHITE } from './rolling'

/* Autumn: maples on fire, smoke from the chimneys, and pumpkins, pumpkins, pumpkins. */

const LEAF = ['#e8702a', '#d8482a', '#f0a02c', '#c8382c', '#e8b83c']
const BARK = '#6a5240'
const LOG = ['#9a6a44', '#8a5c3a']
const PUMP = ['#f0812a', '#e8702a', '#f4983a']
const HAY = '#e0b85a'
const BARN = '#b03a2e'
const STONE = ['#9a948a', '#8a847a', '#aaa49a']
const CREAM = '#f4ead4'

const pumpkin = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  s: number,
  c = PUMP[Math.round(Math.abs(x * 37 + y * 11)) % 3]!,
) =>
  k
    .put('pumpkin', x, y, z, s, s, s * 0.78, c)
    .bar('cyl', [x, y, z + s * 0.62], [x + s * 0.09, y, z + s * 0.9], s * 0.13, '#6a7a3a')
/** Cut out, with a candle in it. */
const jack = (k: Kit, x: number, y: number, z: number, s: number) => {
  const g = lamp(5, 0.5)
  pumpkin(k, x, y, z, s, PUMP[0])
  for (const q of [-1, 1]) {
    k.put('spire', x + q * 0.17 * s, y - 0.44 * s, z + 0.42 * s, 0.17 * s, 0.08 * s, 0.15 * s, '#ffd24a', g)
  }
  k.put('spire', x, y - 0.47 * s, z + 0.32 * s, 0.09 * s, 0.06 * s, 0.09 * s, '#ffd24a', g).put(
    'box',
    x,
    y - 0.45 * s,
    z + 0.16 * s,
    0.42 * s,
    0.07 * s,
    0.09 * s,
    '#ffd24a',
    g,
  )
  for (const q of [-0.1, 0.09]) {
    k.put('box', x + q * s, y - 0.465 * s, z + (q < 0 ? 0.2 : 0.15) * s, 0.07 * s, 0.07 * s, 0.06 * s, PUMP[0]!)
  }
}
const cabin = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number) => {
  const n = Math.round(h / 0.1)
  k.put('box', x, y, z, w - 0.05, d - 0.05, h, '#5a4030', SMOOTH)
  for (let i = 0; i < n; i++) {
    const q = z + (i + 0.5) * (h / n)
    for (const s of [-1, 1]) {
      k.bar(
        'cyl',
        [x - w / 2 - 0.05, y + (s * d) / 2, q],
        [x + w / 2 + 0.05, y + (s * d) / 2, q],
        h / n,
        LOG[i % 2]!,
      ).bar(
        'cyl',
        [x + (s * w) / 2, y - d / 2 - 0.05, q + 0.04],
        [x + (s * w) / 2, y + d / 2 + 0.05, q + 0.04],
        h / n,
        LOG[(i + 1) % 2]!,
      )
    }
  }
}

const trees = [
  tree('Sugar maple', 0.86, 1.9, 6, (k, rng) => {
    const i = rng.int(0, 4)
    k.plant('maple', 0, 0, -0.03, rng.range(1.6, 1.9), ['#c8862e', '#b84a22', '#d29a34', '#a8382a', '#8f8a38'][i]!, {
      second: ['#c23a22', '#d86a28', '#d8602a', '#d8482e', '#d8902e'][i]!,
      bark: '#5e4d3e',
    })
    for (let j = 0; j < 7; j++) {
      k.put(
        'ball',
        Math.cos(j * 2.4) * (0.15 + j * 0.035),
        Math.sin(j * 2.4) * (0.15 + j * 0.035),
        -0.2,
        0.09,
        0.07,
        0.45,
        LEAF[(i + j) % 5]!,
        MATTE,
        j,
      )
    }
  }),
  tree('Birch', 0.44, 2.05, 5, (k, rng) => {
    k.plant('birch', 0, 0, -0.03, rng.range(1.75, 2.05), rng.pick(['#d0a83a', '#dcb846', '#c0902e']), {
      bark: '#ece8dc',
    })
  }),
  tree('Copper beech', 0.95, 2.05, 2, (k, rng) => {
    k.plant('beech', 0, 0, -0.03, rng.range(1.75, 2.05), rng.pick(['#c07a34', '#b0682e', '#cc9238']), {
      second: rng.pick(['#d8a840', '#a8522a']),
      bark: '#8b8880',
    })
  }),
  tree('Apple tree', 0.72, 1.25, 3, (k, rng) => {
    k.plant('apple', 0, 0, -0.03, rng.range(1.1, 1.25), rng.pick(['#6d8c3c', '#7a9a3c']), {
      second: '#d2352a',
      bark: '#5e4e40',
    })
    if (rng.chance(0.4)) {
      for (const s of [-0.07, 0.07]) {
        k.bar('box', [0.5 + s, -0.4, -0.1], [0.24 + s, -0.2, 0.74], 0.025, LOG[0]!)
      }
      for (let i = 1; i < 6; i++) {
        k.put('box', 0.5 - i * 0.045, -0.4 + i * 0.035, i * 0.13, 0.15, 0.02, 0.02, LOG[0]!)
      }
    }
    for (const [x, y] of [
      [-0.13, -0.16],
      [0.06, -0.2],
      [0.18, 0.12],
    ] as const) {
      k.put('ball', x, y, 0.0, 0.05, 0.05, 0.05, '#d8302a')
    }
  }),
  tree('Hollow oak', 0.9, 1.7, 2, (k, rng) => {
    k.plant('oak', 0, 0, -0.03, 1.7, rng.pick(['#a8762e', '#b8862e', '#96602a']), { bark: '#6a5a48', wide: 1.05 }).put(
      'ball',
      0,
      -0.062,
      0.32,
      0.1,
      0.05,
      0.15,
      '#231a12',
    )
    for (const s of [-0.022, 0.022]) {
      k.put('ball', s, -0.084, 0.34, 0.028, 0.02, 0.032, '#ffd24a', lamp(3, 0.4))
    }
  }),
  tree('Larch in gold', 0.54, 2, 2, (k, rng) => {
    k.plant('larch', 0, 0, -0.03, rng.range(1.7, 2), rng.pick(['#e0a83a', '#d0962e']), { bark: '#6a5444' })
  }),
]

const plants = [
  thing('Pumpkin patch', 'slope', 0.46, 0.3, 5, (k, rng) => {
    for (const [x, y, s] of [
      [0, 0, 0.36],
      [0.3, 0.12, 0.26],
      [-0.28, 0.16, 0.3],
      [0.12, -0.3, 0.22],
      [-0.24, -0.22, 0.24],
    ] as const) {
      pumpkin(k, x, y, -0.05, s * rng.range(0.9, 1.1))
    }
    k.put('tuft', 0.12, 0.26, -0.05, 0.3, 0.3, 0.17, '#7a8a3a').put(
      'tuft',
      -0.08,
      -0.18,
      -0.05,
      0.26,
      0.26,
      0.14,
      '#7a8a3a',
    )
    for (const [x, y, a] of [
      [0.36, -0.12, 0.3],
      [-0.42, 0, 1.4],
    ] as const) {
      k.put('cone', x, y, 0.09, 0.2, 0.17, -0.09, '#7a9a3c', MATTE, a)
    }
  }),
  thing('Toadstools', 'slope', 0.26, 0.34, 4, (k) => {
    for (const [x, y, s] of [
      [0, 0, 1],
      [0.15, 0.08, 0.66],
      [-0.14, 0.06, 0.78],
      [0.05, -0.15, 0.5],
    ] as const) {
      k.put('cyl', x, y, -0.06, 0.07 * s, 0.07 * s, 0.24 * s + 0.06, CREAM).put(
        'cap',
        x,
        y,
        0.16 * s,
        0.27 * s,
        0.27 * s,
        0.17 * s,
        '#d8302a',
      )
      around(5, 0.085 * s, (u, v) => k.put('cyl', x + u, y + v, 0.262 * s, 0.045 * s, 0.045 * s, 0.035 * s, CREAM))
      k.put('cyl', x, y, 0.32 * s, 0.05 * s, 0.05 * s, 0.022 * s, CREAM)
    }
  }),
  thing('Corn stook', 'slope', 0.32, 0.78, 3, (k) => {
    k.put('cone', 0, 0, -0.1, 0.4, 0.4, 0.6, HAY, STRAW)
      .plant('meadow', 0, 0, -0.09, 0.84, HAY, { second: '#e8c878', wide: 0.8 })
      .put('ring', 0, 0, 0.36, 0.22, 0.22, 0.05, '#b8842e')
    for (const [x, y] of [
      [0.2, -0.22],
      [-0.16, -0.26],
    ] as const) {
      k.bar('cyl', [x, y, 0], [x * 0.8, y * 0.8, 0.17], 0.06, '#f4c42e')
    }
  }),
  thing('Blackberry bramble', 'slope', 0.46, 0.44, 3, (k, rng) => {
    k.plant('bramble', 0, 0, -0.08, 0.52, rng.pick(['#8a5a2e', '#7a7a34']), { second: '#3a2038' })
  }),
  thing('Leaf pile', 'slope', 0.42, 0.6, 3, (k, rng) => {
    const i = rng.int(0, 4)
    k.put('lumps', 0, 0, -0.08, 0.78, 0.74, 0.36, LEAF[i]!)
      .put('posy', 0, 0, -0.08, 0.78, 0.74, 0.36, LEAF[(i + 2) % 5]!)
      .put('posy', 0, 0, -0.09, 0.8, 0.76, 0.37, LEAF[(i + 1) % 5]!, MATTE, 2)
    k.bar('cyl', [0.3, -0.24, -0.05], [0.16, 0.1, 0.58], 0.022, LOG[0]!).put(
      'box',
      0.31,
      -0.24,
      0,
      0.2,
      0.02,
      0.05,
      '#4a5458',
      METAL,
      0.5,
    )
  }),
  thing('Red ivy', 'cliff', 0.34, 0.9, 3, (k) => {
    for (let i = 0; i < 9; i++) {
      k.put(
        'leaf',
        Math.sin(i * 2.1) * 0.2,
        -0.02,
        0 - i * 0.1,
        0.34 - i * 0.015,
        0.16,
        0.26,
        LEAF[[1, 3, 0][i % 3]!]!,
        MATTE,
        i % 2 !== 0 ? Math.PI : 0,
      )
    }
  }),
]

const rocks = [
  thing('Dry stone wall', 'slope', 0.66, 0.34, 4, (k) => {
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 6 - (r % 2); i++) {
        k.put(
          'box',
          -0.54 + i * 0.215 + (r % 2) * 0.1,
          ((i * 7 + r) % 3) * 0.012,
          -0.14 + r * 0.14,
          0.2,
          0.24,
          0.13,
          STONE[(i + r * 2) % 3]!,
          SMOOTH,
          (((i + r) % 3) - 1) * 0.07,
        )
      }
    }
    k.put('lumps', -0.2, 0, 0.26, 0.4, 0.22, 0.07, '#8a9a4a').put('leaf', 0.3, -0.12, -0.06, 0.4, 0.26, 0.2, LEAF[0]!)
  }),
  thing('Granite with a cap of leaves', 'slope', 0.54, 0.6, 3, (k, rng) => {
    k.put('rock', 0, 0, -0.22, 0.94, 0.8, 0.8, STONE[1]!, MATTE, rng.range(0, 6))
      .put('rock', 0.36, -0.2, -0.16, 0.44, 0.4, 0.42, STONE[2]!, MATTE, 1)
      .put('lumps', 0, 0, 0.42, 0.56, 0.5, 0.12, LEAF[2]!)
      .put('cap', -0.36, -0.3, -0.02, 0.2, 0.2, 0.14, '#a86a3a')
  }),
  thing(
    'Stump with an axe',
    'slope',
    0.5,
    0.62,
    2,
    (k) => {
      k.put('stub', 0, 0, -0.15, 0.44, 0.42, 0.42, BARK, STRAW)
        .put('tube', 0, 0, 0.265, 0.38, 0.36, 0.012, '#e0b888')
        .put('ring', 0, 0, 0.275, 0.2, 0.2, 0.006, '#b88a5a')
      around(5, 0.24, (x, y) => k.bar('cone', [x * 0.7, y * 0.7, 0.04], [x * 1.55, y * 1.55, -0.1], 0.13, BARK))
      k.bar('box', [0.02, 0, 0.32], [0.3, 0.02, 0.58], 0.032, '#c89a64').put(
        'box',
        0.02,
        0,
        0.25,
        0.06,
        0.03,
        0.14,
        '#aab2b8',
        METAL,
        turned(0, 0, 0.8),
      )
      logs(k, -0.26, -0.26, -0.02, 0.26, 0.09, 2, LOG[0])
    },
    { most: 6 },
  ),
  thing(
    'Fairy ring stone',
    'slope',
    0.38,
    0.78,
    1,
    (k) => {
      k.put('shard', 0, 0, -0.25, 0.5, 0.4, 1.05, STONE[0]!)
      around(7, 0.32, (x, y, a, i) =>
        k
          .put('cyl', x, y, -0.05, 0.03, 0.03, 0.12, CREAM)
          .put('cap', x, y, 0.05, 0.1, 0.1, 0.06, i % 2 !== 0 ? '#d8a05a' : CREAM, MATTE, a),
      )
    },
    { most: 3 },
  ),
]

const props = [
  thing(
    'Jack o lantern',
    'flat',
    0.24,
    0.38,
    4,
    (k) => {
      k.put('box', 0, 0, -0.15, 0.4, 0.34, 0.2, HAY, STRAW)
      jack(k, 0, 0, 0.04, 0.38)
    },
    { shine: [[0, -0.2, 0, 0.8]] },
  ),
  thing(
    'Lamp post in leaves',
    'flat',
    0.22,
    0.86,
    4,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.06, 0.06, 1.06, LOG[1]!)
        .bar('box', [0, 0, 0.8], [0.2, 0, 0.82], 0.035, LOG[1]!)
        .put('cyl', 0.17, 0, 0.6, 0.1, 0.1, 0.13, '#ffdc8a', lamp(6, 0.12))
        .put('cone', 0.17, 0, 0.73, 0.15, 0.15, 0.08, '#33302c')
        .put('cyl', 0.17, 0, 0.58, 0.12, 0.12, 0.02, '#33302c')
        .put('lumps', 0, 0, -0.05, 0.26, 0.24, 0.12, LEAF[0]!)
      around(5, 0.04, (x, y, a, i) => k.put('ball', x, y, 0.1 + i * 0.1, 0.09, 0.09, 0.07, LEAF[i]!, MATTE, a))
    },
    { shine: [[0.17, 0, 0, 1]] },
  ),
  thing('Harvest cart', 'flat', 0.6, 0.52, 2, (k) => {
    k.put('box', 0, 0, 0.16, 0.66, 0.4, 0.05, LOG[0]!, PLANKS)
    for (const s of [-1, 1]) {
      k.put('box', 0, s * 0.2, 0.2, 0.68, 0.03, 0.12, LOG[1]!, PLANKS, turned(0, -s * 0.2))
        .put('ring', 0.06, s * 0.27, 0.16, 0.4, 0.4, 0.04, LOG[1]!, MATTE, FRONT)
        .bar('cyl', [-0.33, s * 0.14, 0.2], [-0.58, s * 0.12, -0.03], 0.03, LOG[0]!)
    }
    for (let i = 0; i < 4; i++) {
      k.bar(
        'box',
        [0.06 + Math.cos(i * 0.785) * 0.17, -0.285, 0.16 + Math.sin(i * 0.785) * 0.17],
        [0.06 - Math.cos(i * 0.785) * 0.17, -0.285, 0.16 - Math.sin(i * 0.785) * 0.17],
        0.024,
        LOG[1]!,
      )
    }
    for (const [x, y, z, s] of [
      [-0.17, 0, 0.2, 0.24],
      [0.1, 0.06, 0.2, 0.26],
      [0.24, -0.08, 0.2, 0.18],
      [0, -0.06, 0.34, 0.2],
    ] as const) {
      pumpkin(k, x, y, z, s)
    }
  }),
  thing('Hay bales', 'flat', 0.44, 0.66, 3, (k) => {
    for (const [x, y, z, a] of [
      [-0.19, 0.02, -0.05, 0.05],
      [0.2, 0.02, -0.05, -0.08],
      [0, 0, 0.21, 0.12],
    ] as const) {
      k.put('box', x, y, z, 0.36, 0.28, 0.26, HAY, STRAW, a)
      for (const u of [-0.09, 0.09]) {
        k.put('box', x + Math.cos(a) * u, y + Math.sin(a) * u, z - 0.003, 0.018, 0.29, 0.268, '#a8442e', MATTE, a)
      }
    }
    k.bar('cyl', [0.38, -0.24, -0.05], [0.24, -0.06, 0.56], 0.022, LOG[0]!)
    k.bar('box', [0.19, -0.06, 0.55], [0.29, -0.06, 0.55], 0.014, '#8a9298')
    for (const s of [-0.04, 0, 0.04]) {
      k.bar('box', [0.24 + s, -0.06, 0.54], [0.22 + s, -0.03, 0.68], 0.012, '#8a9298')
    }
  }),
  thing(
    'Cider press',
    'flat',
    0.42,
    0.74,
    2,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.2, 0, -0.15, 0.06, 0.1, 0.78, LOG[1]!)
      }
      k.put('box', 0, 0, 0.6, 0.5, 0.1, 0.08, LOG[1]!)
        .put('box', 0, 0, 0.06, 0.46, 0.34, 0.05, LOG[0]!, PLANKS)
        .put('tube', 0, 0, 0.11, 0.28, 0.28, 0.24, LOG[0]!, STRIPES)
        .put('tube', 0, 0, 0.35, 0.22, 0.22, 0.04, LOG[1]!)
        .put('cyl', 0, 0, 0.38, 0.05, 0.05, 0.36, '#5a6064', RIBS)
        .bar('cyl', [-0.17, 0, 0.72], [0.17, 0, 0.72], 0.03, LOG[1]!)
        .put('cyl', 0.12, -0.26, -0.05, 0.15, 0.15, 0.13, '#8a9298', METAL)
        .put('tube', 0.12, -0.26, 0.078, 0.12, 0.12, 0.006, '#d8982e')
      crate(k, -0.2, -0.28, -0.03, 0.17, LOG[0])
      for (const [x, y] of [
        [-0.24, -0.3],
        [-0.17, -0.26],
        [-0.21, -0.24],
      ] as const) {
        k.put('ball', x, y, 0.15, 0.07, 0.07, 0.07, '#d8302a')
      }
    },
    { most: 4 },
  ),
  thing(
    'Bonfire',
    'flat',
    0.56,
    0.6,
    1,
    (k) => {
      around(8, 0.3, (x, y, a) => k.put('rock', x, y, -0.06, 0.14, 0.12, 0.14, STONE[1]!, MATTE, a))
      around(7, 0.2, (x, y) => k.bar('cyl', [x, y, -0.05], [x * 0.1, y * 0.1, 0.4], 0.055, LOG[1]!))
      fire(k, 0, 0, 0.04, 0.42)
      for (const a of [0.5, 2.6, 4.4]) {
        const [x, y] = [Math.cos(a) * 0.47, Math.sin(a) * 0.47]
        for (const s of [-1, 1]) {
          k.bar('cyl', [x, y, 0.03], [x + s * Math.sin(a) * 0.14, y - s * Math.cos(a) * 0.14, 0.03], 0.12, LOG[0]!)
        }
      }
    },
    { most: 3, shine: [[0, 0, 0, 1.4]] },
  ),
  thing(
    'Crooked signpost',
    'flat',
    0.26,
    0.98,
    2,
    (k) => {
      k.bar('box', [0, 0, -0.2], [0.03, 0, 0.88], 0.06, LOG[1]!)
      for (const [z, a, c] of [
        [0.66, 0.2, CREAM],
        [0.5, -0.3, '#e8a83c'],
        [0.34, 0.5, CREAM],
      ] satisfies Array<[number, number, string]>) {
        board(k, 0.1 * Math.cos(a), -0.04 + 0.1 * Math.sin(a), z, 0.36, 0.11, c, '#4a3424', a)
      }
      k.put('ball', 0.03, 0, 0.93, 0.1, 0.08, 0.1, '#23262b').put(
        'cone',
        0.07,
        0,
        0.94,
        0.03,
        0.03,
        0.07,
        '#e8a02e',
        MATTE,
        ALONG,
      )
    },
    { most: 5 },
  ),
  thing(
    'Squirrel statue',
    'flat',
    0.24,
    0.62,
    1,
    (k) => {
      const c = '#a86a3c'
      k.put('box', 0, 0, -0.2, 0.36, 0.36, 0.34, STONE[0]!, BLOCKS)
        .put('ball', 0, 0, 0.28, 0.17, 0.2, 0.28, c)
        .put('ball', 0, -0.05, 0.46, 0.15, 0.17, 0.14, c)
        .put('ball', 0, 0.13, 0.36, 0.13, 0.17, 0.4, '#b87a48')
        .put('ball', 0, 0.17, 0.54, 0.12, 0.15, 0.14, '#b87a48')
      for (const s of [-1, 1]) {
        k.put('cone', s * 0.045, -0.03, 0.51, 0.04, 0.04, 0.07, c)
          .put('ball', s * 0.05, -0.11, 0.48, 0.025, 0.02, 0.03, '#1c1a18')
          .bar('cyl', [s * 0.07, -0.05, 0.34], [s * 0.03, -0.14, 0.32], 0.045, c)
      }
      k.put('ball', 0, -0.15, 0.33, 0.09, 0.08, 0.1, '#c8924c').put('dome', 0, -0.15, 0.35, 0.1, 0.09, 0.1, '#6a4a2e')
    },
    { most: 2 },
  ),
  thing(
    'Leaf boat race',
    'water',
    0.42,
    0.22,
    1,
    (k) => {
      for (const [x, y, a, c] of [
        [0, 0, 0.3, 0],
        [0.24, 0.16, 0.6, 2],
        [-0.24, 0.13, 0.1, 1],
      ] as const) {
        k.put('hull', x, y, -0.03, 0.24, 0.13, 0.07, LEAF[c]!, MATTE, a)
          .put('cyl', x, y, 0.02, 0.012, 0.012, 0.19, LOG[0]!)
          .put('box', x + 0.04, y + 0.01, 0.08, 0.09, 0.006, 0.1, CREAM, SMOOTH, a)
      }
    },
    { most: 3 },
  ),
]

const houses = [
  lot('Log cabin', 1.3, 1.15, 1.1, 5, (k, rng) => {
    foot(k, 1.16, 0.96, STONE[1], 0.06, BLOCKS)
    cabin(k, -0.04, 0.12, 0.06, 0.86, 0.6, 0.44)
    k.put('roof', -0.04, 0, 0.48, 1.16, 1.04, 0.46, rng.pick(['#7a4a34', '#5a6a5a', '#8a5a3a']), PLANKS)
    for (const x of [-0.46, 0.38]) {
      k.bar('cyl', [x, -0.42, 0], [x, -0.42, 0.54], 0.06, LOG[1]!)
    }
    door(k, -0.16, -0.24, 0.06, '#7a3a2a')
    pane(k, 0.18, -0.24, 0.24, 0.2, 0.17, CREAM)
    k.put('box', 0.5, 0.14, -0.2, 0.2, 0.26, 1.3, STONE[0]!, BLOCKS).put(
      'box',
      0.5,
      0.14,
      1.08,
      0.26,
      0.32,
      0.05,
      STONE[1]!,
      SMOOTH,
    )
    logs(k, -0.36, -0.3, 0.06, 0.2, 0.09, 2, LOG[0])
    pumpkin(k, 0.12, -0.42, 0.06, 0.15)
    pumpkin(k, 0.27, -0.4, 0.06, 0.12)
  }),
  lot(
    'Red barn',
    1.7,
    1.2,
    1.7,
    2,
    (k) => {
      foot(k, 1.6, 1.14, STONE[1], 0.05, BLOCKS)
      k.put('box', -0.12, 0.06, 0.05, 1.0, 0.96, 0.6, BARN, PLANKS)
        .put('barn', -0.12, 0.14, 0.65, 1.08, 1.12, 0.62, '#4f565c', SLATES, Math.PI / 2)
        .put('barn', -0.12, 0.06, 0.62, 0.99, 0.98, 0.56, BARN, PLANKS, Math.PI / 2)
      for (const s of [-1, 1]) {
        k.put('box', -0.12 + s * 0.15, -0.435, 0.05, 0.28, 0.03, 0.42, BARN, PLANKS)
          .bar('box', [-0.12 + s * 0.28, -0.46, 0.07], [-0.12 + s * 0.02, -0.46, 0.45], 0.03, CREAM)
          .bar('box', [-0.12 + s * 0.28, -0.46, 0.45], [-0.12 + s * 0.02, -0.46, 0.07], 0.03, CREAM)
          .put('box', -0.12 + s * 0.5, -0.43, 0.05, 0.05, 0.05, 0.6, CREAM)
      }
      k.put('box', -0.12, -0.44, 0.47, 0.62, 0.03, 0.04, CREAM)
        .put('box', -0.12, -0.445, 0.72, 0.22, 0.03, 0.2, '#ffd890', [2, 0, 11.1, 0])
        .put('box', -0.12, -0.45, 0.7, 0.27, 0.03, 0.02, CREAM)
        .put('box', -0.12, -0.45, 0.92, 0.27, 0.03, 0.02, CREAM)
      k.put('tube', 0.6, 0.26, 0, 0.36, 0.36, 1.1, '#c8c4b8', RIBS)
        .put('dome', 0.6, 0.26, 1.1, 0.38, 0.38, 0.36, '#8f979c', METAL)
        .put('box', -0.12, 0.06, 1.2, 0.17, 0.17, 0.14, CREAM, SMOOTH)
        .put('spire', -0.12, 0.06, 1.33, 0.24, 0.24, 0.13, '#4f565c')
        .put('box', -0.12, 0.06, 1.46, 0.015, 0.015, 0.14, '#23262b')
        .put('ball', -0.12, 0.06, 1.62, 0.13, 0.03, 0.09, '#23262b')
        .put('box', 0.56, -0.34, 0.05, 0.26, 0.2, 0.18, HAY, STRAW)
    },
    { most: 3 },
  ),
  lot(
    'Pumpkin house',
    1.1,
    1.1,
    1.24,
    2,
    (k) => {
      // First prize at the fair, eleven years running. In the end they moved in.
      k.put('tube', 0, 0, -0.5, 1.0, 1.0, 0.54, STONE[1]!, BLOCKS)
        .put('pumpkin', 0, 0, 0, 1.0, 1.0, 0.94, PUMP[0]!)
        .bar('cyl', [0, 0, 0.8], [0.09, 0.02, 1.06], 0.17, '#6a7a3a')
        .bar('cyl', [0.09, 0.02, 1.03], [0.25, 0.04, 1.14], 0.11, '#6a7a3a')
      k.put('arch', 0, -0.46, 0.02, 0.36, 0.14, 0.48, LOG[1]!, SMOOTH).put(
        'box',
        0,
        -0.47,
        0.02,
        0.22,
        0.1,
        0.34,
        '#4a7a3a',
        PLANKS,
      )
      for (const [a, z, s] of [
        [-2.35, 0.5, 0.2],
        [-0.8, 0.5, 0.2],
        [-1.57, 0.68, 0.17],
        [0.2, 0.5, 0.2],
        [2.9, 0.5, 0.2],
      ] as const) {
        k.put(
          'tube',
          Math.cos(a) * 0.42,
          Math.sin(a) * 0.42,
          z,
          s,
          s,
          0.08,
          LOG[1]!,
          SMOOTH,
          turned(a + Math.PI / 2, Math.PI / 2),
        ).put(
          'tube',
          Math.cos(a) * 0.46,
          Math.sin(a) * 0.46,
          z,
          s * 0.74,
          s * 0.74,
          0.05,
          '#ffd86a',
          [2.6, 0, 11.1, 0],
          turned(a + Math.PI / 2, Math.PI / 2),
        )
      }
      k.put('cyl', -0.24, 0.16, 0.74, 0.12, 0.12, 0.42, STONE[0]!, BLOCKS)
        .put('cone', -0.24, 0.16, 1.15, 0.19, 0.19, 0.1, '#4f565c')
        .put('cone', 0.36, -0.42, 0.12, 0.28, 0.24, -0.12, '#7a9a3c')
      steps(k, 0, -0.52, 0.04, 1, 0.34, STONE[2]!)
    },
    { most: 2, shine: [[0, -0.7, 0.2, 0.9]] },
  ),
  lot(
    'Cider mill',
    1.9,
    1.25,
    1.4,
    1,
    (k) => {
      foot(k, 1.3, 1.1, STONE[1], 0.06, BLOCKS)
      k.put('house', -0.18, 0.1, 0.06, 0.98, 0.78, 0.5, STONE[2]!, face(3, 3, 0.5, 0.36, 0.7))
        .put('house', -0.18, 0.1, 0.56, 1.0, 0.8, 0.4, LOG[0]!, face(0, 6, 0.4, 0.34, 0.7))
        .put('roof', -0.18, 0.1, 0.95, 1.14, 0.98, 0.46, '#7a4a34', PLANKS)
      for (const y of [-0.44, -0.24]) {
        k.put('ring', 0.5, y, 0.46, 0.86, 0.86, 0.035, LOG[1]!, MATTE, FRONT)
      }
      k.bar('cyl', [0.5, -0.52, 0.46], [0.5, 0, 0.46], 0.08, '#33302c')
      around(10, 0.4, (x, z, a) =>
        k
          .put('box', 0.5 + x, -0.36, 0.44 + z, 0.17, 0.2, 0.03, LOG[0]!, PLANKS, turned(0, 0, -a))
          .bar('box', [0.5, -0.48, 0.46], [0.5 + x, -0.48, 0.46 + z], 0.03, LOG[1]!),
      )
      k.put('box', 0.5, -0.36, -0.1, 0.94, 0.36, 0.17, '#5a9ab0', [0, 0, 0.14, 0.2])
      door(k, -0.32, -0.3, 0.06, '#7a3a2a')
      board(k, -0.32, -0.32, 0.56, 0.6, 0.13, CREAM, '#a83a2a')
      barrel(k, -0.56, -0.42, 0.06, 0.18)
      barrel(k, -0.08, -0.44, 0.06, 0.16)
    },
    { most: 1 },
  ),
  lot(
    'Pie bakery',
    1.2,
    1.1,
    1.34,
    1,
    (k) => {
      foot(k, 1.1, 0.96, STONE[1], 0.05, BLOCKS)
      k.put('house', 0, 0.12, 0.05, 0.94, 0.66, 0.5, '#e8b87a', face(0, 1, 0.5, 0.36, 0.8)).put(
        'roof',
        0,
        0.12,
        0.53,
        1.08,
        0.84,
        0.34,
        '#8a4a34',
        SLATES,
      )
      door(k, -0.24, -0.21, 0.05, '#7a3a2a')
      k.put('box', 0.16, -0.22, 0.18, 0.42, 0.03, 0.28, '#ffd890', [2.2, 0, 11.1, 0])
        .put('wedge', 0.02, -0.34, 0.46, 0.96, 0.28, 0.1, '#c8482e', STRIPES)
        .put('box', 0, 0.12, 0.72, 0.5, 0.5, 0.14, LOG[1]!, SMOOTH)
        .put('stub', 0, 0.12, 1.04, 0.74, 0.74, -0.18, '#d8dcde', METAL)
        .put('dome', 0, 0.12, 1.03, 0.72, 0.72, 0.36, '#e0a04a')
      for (let i = -2; i < 3; i++) {
        k.put('ball', i * 0.12, 0.12, 1.1, 0.05, 0.72 - i * i * 0.06, 0.25 - i * i * 0.035, '#c8823a')
      }
      k.put('ring', 0, 0.12, 1.02, 0.78, 0.78, 0.06, '#e8b060').put('lumps', 0, 0.12, 1.2, 0.16, 0.16, 0.1, '#f8f4ec')
      chimney(k, 0.4, 0.36, 0.6, 0.4, BARN, 0.13, BLOCKS)
      crate(k, 0.34, -0.42, 0.05, 0.2, LOG[0])
      k.put('ball', 0.3, -0.42, 0.27, 0.1, 0.1, 0.08, '#e0a04a').put(
        'ball',
        0.38,
        -0.4,
        0.27,
        0.1,
        0.1,
        0.08,
        '#c8823a',
      )
    },
    { most: 2, shine: [[0.1, -0.7, 0.3, 1]] },
  ),
  lot(
    'White chapel',
    1.2,
    1.6,
    2.3,
    1,
    (k) => {
      foot(k, 1.0, 1.36, STONE[1], 0.06, BLOCKS)
      k.put('house', 0, 0.16, 0.06, 0.76, 0.96, 0.6, '#f8f4ea', face(3, 6, 0.6, 0.3, 0.8))
        .put('roof', 0, 0.16, 0.64, 1.08, 0.94, 0.5, '#4f565c', SLATES, Math.PI / 2)
        .put('box', 0, -0.36, 0.06, 0.38, 0.32, 1.1, '#f8f4ea', PLANKS)
        .put('box', 0, -0.36, 1.16, 0.46, 0.4, 0.04, '#f8f4ea', SMOOTH)
        .put('box', 0, -0.36, 1.2, 0.3, 0.26, 0.28, '#f8f4ea', SMOOTH)
        .put('arch', 0, -0.5, 1.22, 0.2, 0.03, 0.24, '#4f565c', SMOOTH)
        .put('spire', 0, -0.36, 1.48, 0.42, 0.38, 0.7, '#4f565c', SLATES)
        .put('box', 0, -0.36, 2.16, 0.02, 0.02, 0.17, '#c8a03c')
        .put('box', 0, -0.36, 2.25, 0.1, 0.02, 0.02, '#c8a03c')
        .put('box', 0, -0.53, 0.06, 0.24, 0.02, 0.38, '#a83a2a', PLANKS)
        .put('tube', 0, -0.5, 0.78, 0.2, 0.2, 0.04, '#e8a03a', [2.2, 0, 11.1, 0], FRONT)
      steps(k, 0, -0.56, 0.06, 2, 0.4, STONE[2]!)
      for (const s of [-1, 1]) {
        k.put('leaf', s * 0.4, -0.5, 0, 0.3, 0.3, 0.26, LEAF[s > 0 ? 0 : 2]!)
      }
    },
    { most: 1, shine: [[0, -0.9, 0.3, 0.8]] },
  ),
  lot(
    'Haunted house',
    1.7,
    1.45,
    2.1,
    1,
    (k) => {
      // The estate agent calls it "full of character".
      const c = '#6a5f78'
      foot(k, 1.26, 1.1, STONE[1], 0.06, BLOCKS)
      k.put('house', -0.12, 0.12, 0.06, 0.8, 0.7, 0.92, c, face(0, 6, 0.46, 0.34, 0.6))
        .put('roof', -0.12, 0.12, 0.96, 0.94, 0.86, 0.5, '#3a3444', SLATES, Math.PI / 2)
        .put('house', 0.36, -0.06, 0.06, 0.42, 0.42, 1.24, c, face(3, 6, 0.42, 0.24, 0.6))
        .put('spire', 0.36, -0.06, 1.3, 0.6, 0.6, 0.74, '#3a3444', SLATES, turned(0, 0.04, 0.05))
      k.put('box', -0.2, -0.38, 0.06, 0.6, 0.3, 0.04, '#5a4f48', PLANKS).put(
        'wedge',
        -0.2,
        -0.36,
        0.48,
        0.66,
        0.34,
        0.1,
        '#3a3444',
        PLANKS,
      )
      for (const x of [-0.46, 0.06]) {
        post(k, x, -0.48, 0.06, 0.52, 0.04, '#8a7f98')
      }
      door(k, -0.2, -0.24, 0.06, '#3a2a34')
      k.put('tube', -0.12, -0.27, 1.12, 0.2, 0.2, 0.06, '#b8f07a', lamp(3.4, 0.15), FRONT).put(
        'box',
        0.36,
        -0.28,
        0.98,
        0.14,
        0.03,
        0.17,
        '#b8f07a',
        lamp(3.4, 0.15),
      )
      // Bats keep office hours too.
      for (const [x, y, z, a] of [
        [0.1, -0.2, 1.72, 0.4],
        [0.7, 0.1, 1.5, 2],
        [-0.4, 0, 1.6, 1],
      ] as const) {
        k.put('ball', x, y, z, 0.06, 0.06, 0.07, '#23202a')
        for (const s of [-1, 1]) {
          k.put('tri', x + s * 0.08, y, z + 0.02, 0.17, 0.12, 0.01, '#23202a', SMOOTH, turned(a * 0.2, 0.5, s * 0.4))
        }
      }
      jack(k, 0.16, -0.46, 0.04, 0.2)
      k.put('bough', -0.55, 0.36, -0.1, 0.8, 0.8, 1.2, '#3a3230')
    },
    { most: 1, shine: [[0.1, -0.7, 0.3, 0.8]] },
  ),
  lot(
    'Leaf raking club',
    1.4,
    1.2,
    0.96,
    1,
    (k) => {
      // Members: everyone. Leaves: still winning.
      foot(k, 1.2, 1.0, STONE[1], 0.05, BLOCKS)
      k.put('box', 0, 0.16, 0.05, 0.94, 0.56, 0.46, '#5f8a5a', PLANKS).put(
        'roof',
        0,
        0.12,
        0.5,
        1.1,
        0.82,
        0.32,
        LOG[1]!,
        PLANKS,
      )
      door(k, -0.22, -0.13, 0.05, CREAM)
      pane(k, 0.18, -0.13, 0.22, 0.26, 0.18, CREAM)
      board(k, 0, -0.32, 0.5, 0.7, 0.13, CREAM, '#5f8a5a')
      k.put('lumps', 0.2, 0.08, 0.6, 0.84, 0.6, 0.36, LEAF[0]!)
        .put('posy', 0.2, 0.08, 0.6, 0.84, 0.6, 0.36, LEAF[2]!)
        .put('lumps', 0.42, -0.36, 0, 0.56, 0.4, 0.32, LEAF[1]!)
        .put('posy', 0.42, -0.36, 0, 0.56, 0.4, 0.32, LEAF[4]!)
      for (const x of [-0.5, -0.42, -0.34]) {
        k.bar('cyl', [x, -0.24, 0.03], [x + 0.02, -0.16, 0.46], 0.022, LOG[0]!).put(
          'box',
          x + 0.02,
          -0.17,
          0.44,
          0.07,
          0.015,
          0.09,
          '#4a5458',
        )
      }
    },
    { most: 1 },
  ),
]

const wonders = [
  thing(
    'Covered bridge fair',
    'flat',
    2.7,
    2.0,
    1,
    (k) => {
      // The big red one, with the pumpkin that did not fit through.
      for (const s of [-1, 1]) {
        k.put('box', s * 2.0, 0, -0.6, 1.0, 1.5, 0.86, STONE[1]!, BLOCKS)
      }
      k.put('box', 0, 0, 0.18, 4.4, 1.2, 0.12, LOG[1]!, PLANKS).put(
        'box',
        0,
        0,
        -0.3,
        3.0,
        0.9,
        0.32,
        '#5a9ab0',
        [0, 0, 0.14, 0.2],
      )
      for (const y of [-0.56, 0.56]) {
        k.put('box', 0, y, 0.3, 4.2, 0.07, 0.34, BARN, PLANKS).put('box', 0, y, 1.02, 4.2, 0.07, 0.2, BARN, PLANKS)
        row(9, 4.1, (x) => k.put('box', x, y, 0.3, 0.09, 0.09, 0.9, BARN))
        row(8, 3.6, (x) =>
          k
            .bar('box', [x - 0.24, y, 0.64], [x + 0.24, y, 1.04], 0.045, CREAM)
            .bar('box', [x - 0.24, y, 1.04], [x + 0.24, y, 0.64], 0.045, CREAM),
        )
      }
      k.put('roof', 0, 0, 1.2, 4.6, 1.56, 0.66, '#5a5248', SLATES)
      for (const s of [-1, 1]) {
        k.put('arch', s * 2.12, 0, 0.3, 1.2, 0.08, 0.94, CREAM, PLANKS, Math.PI / 2)
      }
      board(k, 0, -0.62, 1.04, 1.3, 0.24, CREAM, BARN)
      pumpkin(k, 1.0, -1.4, -0.12, 1.5, PUMP[0])
      pumpkin(k, -1.2, -1.2, -0.08, 0.6)
      pumpkin(k, -0.6, -1.3, -0.08, 0.42)
      pumpkin(k, -1.7, -1.35, -0.08, 0.36)
      k.put('box', 1.0, -2.13, 0.34, 0.26, 0.05, 0.34, '#3a6ab0', SMOOTH)
        .put('tube', 1.0, -2.1, 0.7, 0.34, 0.34, 0.06, '#3a6ab0', SMOOTH, FRONT)
        .put('tube', 1.0, -2.13, 0.7, 0.24, 0.24, 0.05, '#e8b83a', SMOOTH, FRONT)
      rope(k, [-2.2, -0.7, 1.2], [2.2, -0.7, 1.2], 0.2, 0.014, '#33302c', 16, (x, y, z, i) =>
        k.put('ball', x, y, z - 0.05, 0.075, 0.075, 0.09, ['#ffd86a', '#ff9a4a'][i % 2]!, lamp(5, 0.2)),
      )
    },
    {
      most: 1,
      shine: [
        [0, -1.1, 0.4, 1.5],
        [1.7, -1, 0.4, 0.9],
        [-1.7, -1, 0.4, 0.9],
      ],
    },
  ),
  thing(
    'Tree house town',
    'flat',
    2.4,
    4.4,
    1,
    (k) => {
      k.put('cone', 0, 0, -0.4, 2.0, 1.9, 3.8, BARK, STRAW).put('stub', 0, 0, -0.3, 1.1, 1.06, 2.9, BARK, STRAW)
      around(7, 0.9, (x, y) => k.bar('cone', [x * 0.5, y * 0.5, 0.5], [x * 1.7, y * 1.7, -0.3], 0.5, BARK))
      for (let i = 0; i < 7; i++) {
        const [a, l] = [i * 0.9 + 0.3, 1.3 + (i % 2) * 0.24]
        const [x, y, z] = [Math.cos(a) * l, Math.sin(a) * l, 2.9 + (i % 3) * 0.34]
        k.bar('cyl', [0, 0, 2.2], [x, y, z], 0.2, BARK).put('oak', x, y, z - 0.3, 1.6, 1.5, 1.0, LEAF[i % 5]!, MATTE, i)
      }
      k.put('oak', 0, 0, 3.3, 2.0, 1.9, 1.2, LEAF[2]!)
      const home = (a: number, r: number, z: number, c: string, t: string, s: number) => {
        const [u, v, q] = [Math.cos(a), Math.sin(a), a + Math.PI / 2]
        const [x, y] = [u * r, v * r]
        k.put('tube', x, y, z, 1.0 * s, 1.0 * s, 0.07, LOG[0]!, PLANKS)
          .bar('cyl', [x * 0.4, y * 0.4, z - 0.6], [x * 1.15, y * 1.15, z], 0.08, LOG[1]!)
          .put('box', x, y, z + 0.07, 0.6 * s, 0.56 * s, 0.44, c, PLANKS, q)
          .put('spire', x, y, z + 0.5, 0.92 * s, 0.86 * s, 0.5, t, SLATES, q)
          .put('box', x + u * 0.29 * s, y + v * 0.29 * s, z + 0.09, 0.17, 0.03, 0.3, '#ffd87a', lamp(2.4, 0.05), q)
        around(9, 0.47 * s, (e, f) => k.put('box', x + e, y + f, z + 0.07, 0.025, 0.025, 0.16, LOG[1]!))
        k.put('ring', x, y, z + 0.21, 1.0 * s, 1.0 * s, 0.025, LOG[1]!)
      }
      home(-1.2, 1.15, 1.1, BARN, '#4f565c', 1)
      home(0.7, 1.2, 1.7, '#5f8a5a', '#7a4a34', 0.9)
      home(2.7, 1.15, 1.3, '#e0a83a', '#4f565c', 0.95)
      home(-2.3, 1.1, 2.1, CREAM, BARN, 0.8)
      for (let i = 0; i < 15; i++) {
        const a = -2.75 + i * 0.09
        k.put('box', Math.cos(a) * 1.0, Math.sin(a) * 1.0, i * 0.075, 0.4, 0.13, 0.035, LOG[0]!, SMOOTH, a)
      }
      rope(
        k,
        [Math.cos(-1.2) * 1.15 + 0.4, Math.sin(-1.2) * 1.15 + 0.3, 1.36],
        [Math.cos(0.7) * 1.2 + 0.1, Math.sin(0.7) * 1.2 - 0.44, 1.86],
        0.16,
        0.03,
        '#c9b07a',
        8,
        (x, y, z) => k.put('box', x, y, z - 0.14, 0.13, 0.2, 0.02, LOG[0]!, SMOOTH, 1.1),
      )
      k.put('arch', 0.02, -0.86, 0, 0.5, 0.3, 0.7, LOG[1]!, SMOOTH).put(
        'box',
        0.02,
        -0.9,
        0,
        0.3,
        0.2,
        0.48,
        '#7a3a2a',
        PLANKS,
      )
    },
    {
      most: 1,
      shine: [
        [0, -1.3, 0.3, 1.2],
        [1.2, -0.6, 0.3, 0.8],
        [-1.1, -0.9, 0.3, 0.8],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const tractor = () =>
  merge([
    // Speed limit: whatever the hay allows.
    slab(0.2, 0, 0.16, 0.3, 0.13, 0.28, 0.12, 0.13, WHITE),
    box(0.355, 0, 0.17, 0.015, 0.12, 0.11, '#33302c'),
    box(0.05, 0, 0.13, 0.5, 0.1, 0.06, '#33302c'),
    pipe(0.24, 0, 0.28, 0.24, 0, 0.44, '#33302c', 0.014),
    ...[-1, 1].flatMap((s) => [
      slab(0, s * 0.115, 0.26, 0.22, 0.07, 0.17, 0.07, 0.03, WHITE),
      pipe(-0.06, s * 0.1, 0.28, -0.06, s * 0.1, 0.52, '#33302c', 0.01),
      pipe(0.09, s * 0.1, 0.28, 0.07, s * 0.1, 0.52, '#33302c', 0.01),
    ]),
    slab(0, 0, 0.51, 0.23, 0.26, 0.2, 0.22, 0.03, WHITE),
    ...rider(-0.02, 0, 0.23, '#4a7ab0'),
    box(-0.34, 0, 0.13, 0.36, 0.3, 0.03, LOG[0]!),
    can(-0.26, 0, 0.27, 0.115, 0.27, 'y', HAY, 12),
    can(-0.43, 0, 0.25, 0.09, 0.27, 'y', '#c89a44', 12),
    ...lamps(0.345, 0.075, 0.25, -0.525),
    ...tires(0.27, 0.11, 0.075, 0.05),
    ...tires(0.02, 0.15, 0.135, 0.08),
    ...tires(-0.36, 0.17, 0.07, 0.05),
  ])
const pumpkintruck = () =>
  merge([
    slab(0, 0, 0.09, 1.02, 0.35, 1.02, 0.35, 0.08, '#33302c'),
    slab(0.22, 0, 0.13, 0.3, 0.36, 0.3, 0.36, 0.13, WHITE),
    slab(0.43, 0, 0.13, 0.2, 0.28, 0.16, 0.24, 0.13, WHITE),
    slab(0.2, 0, 0.26, 0.28, 0.35, 0.19, 0.29, 0.13, ...glassy),
    box(0.19, 0, 0.39, 0.2, 0.3, 0.02, WHITE),
    ...[-1, 1].flatMap((s) => [
      slab(0.4, s * 0.16, 0.13, 0.22, 0.09, 0.14, 0.07, 0.06, WHITE),
      box(-0.24, s * 0.17, 0.17, 0.54, 0.02, 0.1, LOG[0]!),
      box(-0.24, s * 0.17, 0.3, 0.54, 0.02, 0.03, LOG[0]!),
      ...[-0.48, -0.24, 0].map((x) => box(x, s * 0.17, 0.17, 0.03, 0.03, 0.17, LOG[1]!)),
    ]),
    box(-0.24, 0, 0.17, 0.54, 0.33, 0.02, LOG[0]!),
    ...(
      [
        [-0.38, 0.07, 0.25, 0.18],
        [-0.38, -0.08, 0.24, 0.16],
        [-0.2, 0.03, 0.26, 0.2],
        [-0.08, -0.08, 0.24, 0.15],
        [-0.07, 0.09, 0.24, 0.15],
        [-0.28, -0.01, 0.37, 0.18],
      ] as const
    ).flatMap(([x, y, z, s], i) => [
      orb(x, y, z, s, s, s * 0.8, PUMP[i % 3]!),
      pipe(x, y, z + s * 0.3, x + 0.015, y, z + s * 0.55, '#6a7a3a', 0.012),
    ]),
    ...lamps(0.525, 0.1, 0.19, -0.515),
    ...tires(0.36, 0.165, 0.085, 0.05),
    ...tires(-0.3, 0.165, 0.085, 0.05),
  ])
const rides: Array<Ride> = [
  {
    name: 'Hay tractor',
    as: 'van',
    weight: 2,
    near: tractor,
    far: () =>
      merge([
        box(0.2, 0, 0.1, 0.32, 0.16, 0.2, WHITE),
        box(0, 0, 0.1, 0.22, 0.3, 0.44, WHITE),
        box(-0.34, 0, 0.08, 0.36, 0.3, 0.28, HAY),
      ]),
    colors: ['#c8382c', '#4a8a3c', '#e8a02c'],
  },
  {
    name: 'Pumpkin truck',
    as: 'van',
    weight: 3,
    near: pumpkintruck,
    far: () =>
      merge([
        farBody(1.02, 0.36, 0.26),
        box(0.2, 0, 0.26, 0.26, 0.33, 0.15, WHITE),
        box(-0.24, 0, 0.26, 0.5, 0.3, 0.14, PUMP[0]!),
      ]),
    colors: ['#5f8a8a', '#c8382c', '#e8dcc0', '#5f7a4a'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Canoe',
    half: 0.52,
    v: 0.28,
    turn: 0.6,
    wake: 0.25,
    size: 1,
    each: 18,
    most: 4,
    colors: ['#c8382c', '#4a7a4a', '#e8a02c'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.52, 0.015, 0.19, 0.06],
            [-0.26, 0.1, 0.1, -0.05],
            [0.26, 0.1, 0.1, -0.05],
            [0.52, 0.015, 0.19, 0.06],
          ],
          '#d8a86a',
          0.02,
          LOG[1]!,
        ),
        ...paddler(-0.24, 0, 0.05, '#e8a02c', 1, 0.1, 0.1, { wood: LOG[0]! }),
        ...paddler(0.2, 0, 0.05, '#4a7ab0', -1, 0.1, 0.1, { wood: LOG[0]! }),
      ]),
  },
  {
    name: 'Pumpkin regatta',
    half: 0.24,
    v: 0.1,
    turn: 0.8,
    wake: 0.2,
    size: 1,
    each: 40,
    most: 3,
    colors: PUMP,
    model: () =>
      merge([
        orb(0, 0, 0.02, 0.48, 0.46, 0.3, WHITE),
        ...Array.from({ length: 8 }, (_, i) =>
          orb(Math.cos(i * 0.785) * 0.15, Math.sin(i * 0.785) * 0.15, 0.03, 0.22, 0.2, 0.28, WHITE),
        ),
        can(0, 0, 0.158, 0.13, 0.03, 'z', '#7a4a1a', 12),
        ...rider(-0.01, 0, 0.12, '#c8382c'),
        pipe(0.04, 0.05, 0.28, 0.1, 0.24, -0.02, LOG[0], 0.009),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#c8482e', '#d8942e', '#5f7a4a', '#7a4a34', '#a83a3a', '#3f5f7a', '#e0b85a', '#6a4a5a', '#8a6a4a'],
  hats: [
    {
      name: 'Flat cap',
      share: 0.28,
      colors: ['#7a6a54', '#5a5f5a', '#8a5a3a'],
      model: () =>
        merge([
          can(0.004, 0, 0.376, 0.052, 0.022, 'z', WHITE, 11, 0, 0.056),
          orb(0.004, 0, 0.387, 0.112, 0.11, 0.026, WHITE),
          slab(0.056, 0, 0.363, 0.04, 0.076, 0.034, 0.06, 0.01, WHITE),
        ]),
    },
    {
      name: 'Long scarf',
      share: 0.35,
      colors: ['#e8a02c', '#c8382c', '#5f8a5a'],
      model: () =>
        merge([
          hoop(0, 0, 0.283, 0.034, 0.016, WHITE),
          slab(0.048, 0.026, 0.16, 0.014, 0.034, 0.014, 0.03, 0.12, WHITE),
          slab(0.05, 0.026, 0.145, 0.012, 0.036, 0.012, 0.036, 0.02, CREAM),
          slab(-0.05, -0.02, 0.18, 0.014, 0.034, 0.014, 0.03, 0.1, WHITE),
        ]),
    },
    {
      name: 'Pumpkin head',
      share: 0.05,
      colors: ['#f0812a'],
      model: () =>
        merge([
          ...[0, 1, 2, 3, 4, 5].map((i) =>
            orb(Math.cos(i * 1.047) * 0.034, Math.sin(i * 1.047) * 0.034, 0.345, 0.09, 0.09, 0.112, WHITE),
          ),
          pipe(0, 0, 0.39, 0.012, 0, 0.42, '#6a7a3a', 0.01),
          ...[-1, 1].map((s) => box(0.074, s * 0.024, 0.35, 0.014, 0.022, 0.02, '#ffd24a', 0.6)),
          box(0.076, 0, 0.318, 0.014, 0.05, 0.013, '#ffd24a', 0.6),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'autumn', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
