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
  STRAW,
  STRIPES,
  TILES,
} from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ACROSS,
  around,
  FRONT,
  board,
  type Boat,
  type Clothes,
  corners,
  door,
  flag,
  foot,
  footRound,
  kit,
  lantern,
  legs,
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
import { can, farBody, glassy, HEAD, hoop, hullOf, lamps, orb, pipe, rider, sailOf, tires, WHITE } from './rolling'

/* Coast: salt, stripes and seagulls. Whatever is not painted white is painted like a deck chair. */

const SAND = '#ecd9a4'
const WOOD = '#b8a184'
const SEA = '#2f7fa8'
const CORAL = '#f0705a'
const CLIFF = ['#d8cdb4', '#c8bca2', '#e4dac4']
const CANDY = ['#f0705a', '#2f9ab0', '#f2c23a', '#5ab08a', '#e88ab0']

const hut = (k: Kit, x: number, y: number, z: number, c: string) => {
  k.put('box', x, y, z, 0.42, 0.42, 0.46, c, STRIPES)
    .put('roof', x, y, z + 0.45, 0.5, 0.52, 0.22, '#f8f4ec', PLANKS, Math.PI / 2)
    .put('box', x, y - 0.215, z, 0.2, 0.02, 0.36, '#f8f4ec', PLANKS)
    .put('box', x + 0.05, y - 0.23, z + 0.17, 0.02, 0.02, 0.03, '#33404a')
}
const gull = (k: Kit, x: number, y: number, z: number, a = 0) => {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  k.put('ball', x, y, z + 0.05, 0.14, 0.07, 0.07, '#fbfaf5', MATTE, a)
    .put('ball', x + c * 0.07, y + s * 0.07, z + 0.1, 0.055, 0.05, 0.055, '#fbfaf5')
    .put('ball', x - c * 0.03, y - s * 0.03, z + 0.066, 0.12, 0.078, 0.045, '#a8b0b8', MATTE, a)
    .bar('cone', [x + c * 0.09, y + s * 0.09, z + 0.1], [x + c * 0.14, y + s * 0.14, z + 0.095], 0.02, '#f0a02e')
}

const trees = [
  tree('Leaning palm', 1.15, 2, 5, (k, rng) => {
    k.plant('coconut', 0, 0, -0.03, rng.range(1.65, 2), rng.pick(['#5a9a44', '#6aa84c', '#74a04a']), {
      second: '#a98d58',
      bark: '#a8947a',
    })
  }),
  tree('Wind pine', 0.86, 1.15, 3, (k, rng) => {
    k.plant('windpine', 0, 0, -0.03, rng.range(1, 1.15), rng.pick(['#4a7044', '#547c50']), { bark: '#a09484' })
  }),
  tree('Sea grape', 0.6, 0.98, 3, (k, rng) => {
    k.plant('seagrape', 0, 0, -0.03, rng.range(0.85, 0.98), rng.pick(['#5d8c40', '#6a9a54']), {
      second: '#c0502a',
      bark: '#9a8a74',
    })
  }),
  tree('Pandanus', 0.66, 1.3, 2, (k) => {
    k.plant('pandanus', 0, 0, -0.03, 1.3, '#6f9c4c', { bark: '#a8947a' }).put(
      'ball',
      0.1,
      -0.12,
      0.72,
      0.13,
      0.13,
      0.15,
      '#f0953a',
    )
  }),
]

const plants = [
  thing('Dune grass', 'slope', 0.36, 0.52, 6, (k, rng) => {
    k.plant('meadow', 0, 0, -0.06, 0.56, rng.pick(['#b8b86a', '#a8b060']), { second: '#dccf90' }).plant(
      'grass',
      0.1,
      0.07,
      -0.06,
      0.36,
      '#c4bc72',
      { turn: 1.4 },
    )
  }),
  thing('Beach roses', 'slope', 0.44, 0.46, 3, (k, rng) => {
    k.plant('azalea', 0, 0, -0.09, rng.range(0.46, 0.54), '#4f8a54', { second: rng.pick(['#e85a90', '#f8f0f2']) })
  }),
  thing('Kelp', 'shore', 0.36, 0.22, 3, (k) => {
    for (let i = 0; i < 6; i++) {
      k.put(
        'banana',
        Math.cos(i * 2.4) * 0.08,
        Math.sin(i * 2.4) * 0.08,
        -0.12,
        0.5,
        0.5,
        0.34,
        i % 2 !== 0 ? '#7a7a34' : '#5f6a2e',
        MATTE,
        i * 1.3,
      )
    }
    for (const [x, y] of [
      [0.16, 0.05],
      [-0.12, 0.14],
      [0, -0.18],
    ] as const) {
      k.put('ball', x, y, 0.1, 0.05, 0.05, 0.05, '#a8a048')
    }
  }),
  thing('Coral garden', 'shore', 0.44, 0.44, 3, (k, rng) => {
    k.put('heap', 0, 0, -0.2, 0.8, 0.7, 0.3, CLIFF[0]!)
    const [a, b, c] = [rng.pick(CANDY), rng.pick(CANDY), rng.pick(CANDY)]
    k.put('bough', -0.12, 0.05, -0.05, 0.44, 0.44, 0.48, a)
      .put('bough', 0.2, 0.1, -0.05, 0.34, 0.34, 0.36, b, MATTE, 2)
      .put('ball', 0.1, -0.16, 0.1, 0.24, 0.22, 0.2, c, STRIPES)
    for (const [x, y, h] of [
      [-0.24, -0.12, 0.2],
      [-0.17, -0.18, 0.28],
      [-0.28, -0.2, 0.15],
    ] as const) {
      k.put('cyl', x, y, -0.05, 0.07, 0.07, h, '#e8a83a').put('cyl', x, y, h - 0.055, 0.045, 0.045, 0.01, '#5a3a20')
    }
  }),
  thing('Sea thrift', 'cliff', 0.26, 0.3, 3, (k) => {
    k.put('ball', 0, -0.02, 0, 0.46, 0.24, 0.24, '#6a9a5a')
    for (let i = 0; i < 8; i++) {
      const [x, z] = [(((i * 3) % 8) / 7 - 0.5) * 0.36, 0.03 + ((i * 5) % 8) * 0.018]
      k.bar('cyl', [x * 0.7, -0.06, 0.02], [x, -0.17, z + 0.05], 0.012, '#7fa86a').put(
        'ball',
        x,
        -0.175,
        z + 0.06,
        0.06,
        0.06,
        0.05,
        '#f08ac0',
      )
    }
  }),
]

const rocks = [
  thing('Tide pool', 'shore', 0.6, 0.24, 3, (k) => {
    around(9, 0.44, (x, y, a, i) =>
      k.put('rock', x, y, -0.2, 0.36, 0.3, 0.32 + (i % 3) * 0.07, ['#8a8478', '#7a766c', '#9a9284'][i % 3]!, MATTE, a),
    )
    k.put('tube', 0, 0, -0.1, 0.72, 0.68, 0.14, '#3fb0b8', [0, 0, 0.14, 0.2])
    const star = (x: number, y: number, z: number, s: number, c: string) =>
      around(5, s * 0.5, (u, v) => k.bar('cone', [x, y, z], [x + u * 2, y + v * 2, z - 0.01], s * 0.7, c))
    star(0.12, -0.08, 0.055, 0.09, '#f0803a')
    star(-0.44, 0.02, 0.16, 0.08, '#c84a6a')
    k.put('ball', -0.1, 0.1, 0.045, 0.12, 0.12, 0.05, '#4a2f5a')
  }),
  thing(
    'Sea stack',
    'shore',
    0.72,
    2.0,
    1,
    (k) => {
      k.put('rock', 0, 0, -0.4, 1.2, 1.1, 0.8, CLIFF[1]!)
        .put('rock', 0.02, 0, 0.1, 0.96, 0.86, 1.0, CLIFF[0]!, MATTE, 1)
        .put('rock', -0.03, 0.02, 0.8, 0.84, 0.76, 0.86, CLIFF[1]!, MATTE, 2.2)
        .put('rock', 0.04, 0, 1.3, 0.94, 0.86, 0.54, CLIFF[2]!, MATTE, 3)
        .put('lumps', 0.03, 0, 1.68, 0.8, 0.72, 0.2, '#7fa05a')
      gull(k, 0.16, -0.12, 1.79, 0.7)
      gull(k, -0.1, 0.02, 1.85, 3)
    },
    { most: 5 },
  ),
  thing('Driftwood', 'slope', 0.56, 0.26, 3, (k) => {
    k.bar('cyl', [-0.5, -0.05, 0.01], [0.3, 0.05, 0.08], 0.14, '#cfc4b0')
      .bar('cyl', [0.26, 0.045, 0.1], [0.52, 0.18, 0.2], 0.08, '#cfc4b0')
      .bar('cyl', [0.1, 0.02, 0.1], [0.3, -0.18, 0.24], 0.055, '#c2b6a0')
      .bar('cyl', [-0.24, -0.02, 0.08], [-0.34, 0.2, 0.18], 0.045, '#cfc4b0')
    k.put('tuft', -0.36, -0.14, -0.05, 0.3, 0.3, 0.24, '#b8b86a')
  }),
  thing(
    'Message in a bottle',
    'slope',
    0.32,
    0.2,
    1,
    (k) => {
      k.put('heap', 0, 0, -0.08, 0.6, 0.5, 0.16, SAND)
        .put('cyl', -0.12, 0, 0.1, 0.13, 0.13, 0.22, '#7fc0a0', [0, 0.05, 0.1, 0.1], turned(0.3, 0, Math.PI / 2 - 0.2))
        .bar('cyl', [0.09, 0.06, 0.145], [0.2, 0.1, 0.17], 0.055, '#7fc0a0')
        .bar('cyl', [0.2, 0.1, 0.17], [0.23, 0.11, 0.177], 0.04, '#a8764a')
        .bar('cyl', [-0.08, 0.012, 0.115], [0.05, 0.05, 0.14], 0.07, '#f8f0d8')
      for (const [x, y, s] of [
        [-0.18, -0.16, 0.1],
        [0.16, -0.12, 0.08],
      ] as const) {
        k.put('dome', x, y, 0.02, s * 1.2, s, s * 0.9, '#f0b8a0', STRIPES)
      }
    },
    { most: 2 },
  ),
  thing('White cliff ledge', 'cliff', 0.5, 0.3, 2, (k) => {
    k.put('rock', 0, 0.06, -0.22, 0.9, 0.62, 0.36, CLIFF[2]!)
      .put('rock', 0.16, 0.08, -0.42, 0.6, 0.44, 0.34, CLIFF[0]!, MATTE, 1)
      .put('lumps', -0.05, 0, 0.08, 0.6, 0.36, 0.1, '#7fa05a')
    for (const [x, y] of [
      [-0.24, -0.08],
      [0.12, -0.1],
    ] as const) {
      k.put('ring', x, y, 0.13, 0.15, 0.15, 0.05, '#a08a5a')
      gull(k, x, y, 0.15, x * 9)
    }
  }),
]

const props = [
  thing('Beach umbrella', 'flat', 0.46, 0.76, 5, (k, rng) => {
    const [a, b] = rng.pick([
      ['#f0705a', '#fbf6ea'],
      ['#2f9ab0', '#fbf6ea'],
      ['#f2c23a', '#f0705a'],
    ])
    k.bar('cyl', [0, 0, -0.15], [0.05, 0, 0.62], 0.03, '#f4efe2')
    for (let i = 0; i < 8; i++) {
      const q = (i * Math.PI) / 4
      k.put(
        'spire',
        0.05 + Math.cos(q) * 0.19,
        Math.sin(q) * 0.19,
        0.55,
        0.36,
        0.38,
        0.17,
        i % 2 !== 0 ? b : a,
        SMOOTH,
        q + Math.PI / 2,
      )
    }
    k.put('cone', 0.05, 0, 0.5, 0.84, 0.84, 0.23, a).put('ball', 0.05, 0, 0.74, 0.05, 0.05, 0.05, b)
    k.put('box', 0.06, -0.24, 0.0, 0.2, 0.5, 0.015, b, STRIPES, 0.2)
      .put('box', -0.3, 0.14, 0.0, 0.17, 0.17, 0.14, SEA, SMOOTH)
      .put('box', -0.3, 0.14, 0.14, 0.18, 0.18, 0.03, '#fbf6ea', SMOOTH)
  }),
  thing('Deck chairs', 'flat', 0.4, 0.4, 4, (k, rng) => {
    for (const [x, a] of [
      [-0.18, 0.14],
      [0.2, -0.1],
    ] as const) {
      const c = rng.pick(CANDY)
      const [co, si] = [Math.cos(a), Math.sin(a)]
      const at = (u: number, v: number, z: number): [number, number, number] => [
        x + co * u - si * v,
        si * u + co * v,
        z,
      ]
      for (const s of [-0.12, 0.12]) {
        k.bar('box', at(s, 0.22, 0.36), at(s, -0.2, 0.02), 0.024, WOOD).bar(
          'box',
          at(s, 0.16, -0.05),
          at(s, -0.16, 0.18),
          0.024,
          WOOD,
        )
      }
      k.put('box', ...at(0, 0.0, 0.05), 0.22, 0.012, 0.42, c, STRIPES, turned(a, -0.86))
    }
  }),
  thing(
    'Lifeguard tower',
    'flat',
    0.56,
    1.45,
    1,
    (k) => {
      legs(k, 0.66, 0.6, 0.62, 0.055, '#f4efe2')
      for (const s of [-1, 1]) {
        k.bar('box', [-0.32, s * 0.3, 0.05], [0.32, s * 0.3, 0.58], 0.03, '#f4efe2')
      }
      k.put('box', 0, 0, 0.6, 0.86, 0.8, 0.05, WOOD, PLANKS)
        .put('box', 0, 0.08, 0.65, 0.56, 0.46, 0.4, '#e8342a', PLANKS)
        .put('box', 0, -0.155, 0.78, 0.4, 0.02, 0.2, '#22303c', [1.2, 0, 0.8, 0])
        .put('wedge', 0, 0.02, 1.04, 0.78, 0.76, 0.14, '#fbf6ea', SMOOTH)
      k.put('ring', 0.32, -0.36, 0.7, 0.2, 0.2, 0.05, '#f0705a', MATTE, turned(0, Math.PI / 2))
      for (const x of [-0.12, 0.12]) {
        k.bar('box', [x, -0.62, -0.1], [x, -0.4, 0.64], 0.03, '#f4efe2')
      }
      row(5, 0, (_, i) => k.put('box', 0, -0.6 + i * 0.04, 0.06 + i * 0.13, 0.24, 0.03, 0.02, '#f4efe2'))
      k.put('cyl', -0.34, -0.36, 0.65, 0.025, 0.025, 0.8, '#f4efe2').put(
        'box',
        -0.23,
        -0.36,
        1.26,
        0.22,
        0.014,
        0.16,
        '#f2c23a',
      )
    },
    { most: 3 },
  ),
  thing('Sand castle', 'slope', 0.36, 0.44, 2, (k) => {
    k.put('heap', 0, 0, -0.08, 0.72, 0.68, 0.18, SAND).put('box', 0, 0, 0.02, 0.36, 0.36, 0.17, SAND, SMOOTH)
    corners(0.36, 0.36, (x, y) => {
      k.put('cyl', x, y, 0.0, 0.14, 0.14, 0.25, SAND)
      around(4, 0.05, (u, v) => k.put('box', x + u, y + v, 0.25, 0.03, 0.03, 0.03, SAND))
    })
    k.put('cone', 0, 0, 0.17, 0.17, 0.17, 0.2, SAND)
      .put('box', 0.03, 0, 0.36, 0.006, 0.006, 0.08, WOOD)
      .put('box', 0.065, 0, 0.4, 0.07, 0.005, 0.04, '#e8342a')
      .put('arch', 0, -0.185, 0.02, 0.1, 0.02, 0.11, '#c8ae74', SMOOTH)
    k.put('taper', 0.3, -0.22, 0.02, 0.1, 0.1, -0.1, '#2f9ab0', SMOOTH)
  }),
  thing(
    'Rope lamp',
    'flat',
    0.14,
    0.94,
    4,
    (k) => {
      k.put('cyl', 0, 0, -0.2, 0.09, 0.09, 1.0, '#f4efe2')
      for (const z of [0.1, 0.15, 0.6]) {
        k.put('ring', 0, 0, z, 0.12, 0.12, 0.05, '#c9b07a')
      }
      lantern(k, 0, 0, 0.8, 0.1, '#ffe8b0', '#2f5f7a', 6)
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing(
    'Anchor',
    'flat',
    0.36,
    0.7,
    1,
    (k) => {
      k.put('tube', 0, 0, -0.15, 0.6, 0.6, 0.22, CLIFF[0]!, SMOOTH)
        .put('box', 0, 0, 0.1, 0.06, 0.05, 0.5, '#2f3a44', METAL)
        .put('box', 0, 0, 0.47, 0.32, 0.05, 0.045, '#2f3a44', METAL)
        .put('ring', 0, 0.02, 0.64, 0.14, 0.14, 0.04, '#2f3a44', METAL, turned(0, Math.PI / 2))
      for (const s of [-1, 1]) {
        k.bar('box', [0, 0, 0.1], [s * 0.18, 0, 0.15], 0.06, '#2f3a44', METAL)
          .bar('box', [s * 0.17, 0, 0.14], [s * 0.25, 0, 0.29], 0.05, '#2f3a44', METAL)
          .bar('cone', [s * 0.2, 0, 0.23], [s * 0.27, 0, 0.36], 0.12, '#2f3a44', METAL)
      }
    },
    { most: 2 },
  ),
  thing('Surfboards', 'flat', 0.42, 0.78, 2, (k) => {
    for (const s of [-0.36, 0.36]) {
      k.put('box', s, 0.05, -0.15, 0.05, 0.05, 0.66, WOOD)
    }
    k.put('box', 0, 0.05, 0.42, 0.8, 0.04, 0.04, WOOD).put('box', 0, 0.05, 0.14, 0.8, 0.04, 0.04, WOOD)
    row(4, 0.52, (x, i) => {
      const c = CANDY[i]!
      k.put('ball', x, -0.01, 0.36, 0.15, 0.03, 0.78, c, MATTE, turned(0, -0.12)).put(
        'box',
        x,
        -0.022,
        0.02,
        0.022,
        0.03,
        0.68,
        '#fbf6ea',
        SMOOTH,
        turned(0, -0.12),
      )
    })
  }),
  thing(
    'Ice cream stand',
    'flat',
    0.42,
    1.12,
    1,
    (k) => {
      k.put('box', 0.0, 0.1, -0.12, 0.05, 0.05, 0.24, '#33404a')
        .put('box', 0, 0, 0.1, 0.56, 0.34, 0.28, '#f8d0dc', STRIPES)
        .put('box', 0, 0, 0.38, 0.62, 0.4, 0.03, '#fbf6ea', SMOOTH)
      for (const s of [-0.2, 0.2]) {
        k.put('tube', s, -0.18, 0.08, 0.2, 0.2, 0.035, '#33404a', MATTE, FRONT)
          .put('tube', s, 0.18, 0.08, 0.2, 0.2, 0.035, '#33404a', MATTE, ACROSS)
          .put('cyl', s * 1.3, 0.1, 0.4, 0.02, 0.02, 0.34, '#fbf6ea')
      }
      k.put('wedge', 0, 0.0, 0.72, 0.74, 0.56, 0.12, '#f0705a', STRIPES)
      k.put('cone', 0, -0.02, 1.0, 0.17, 0.17, -0.2, '#d8a45a', STRAW)
        .put('ball', 0, -0.02, 1.03, 0.19, 0.19, 0.17, '#f8b0c8')
        .put('ball', 0.02, -0.02, 1.12, 0.14, 0.14, 0.13, '#fbf6ea')
        .put('ball', 0.03, -0.02, 1.19, 0.045, 0.045, 0.045, '#e8342a')
    },
    { most: 2 },
  ),
  thing(
    'Fish drying',
    'flat',
    0.5,
    0.56,
    1,
    (k) => {
      for (const s of [-0.44, 0.44]) {
        for (const t of [-1, 1]) {
          k.bar('cyl', [s, t * 0.16, -0.15], [s, -t * 0.03, 0.56], 0.035, WOOD)
        }
      }
      k.bar('cyl', [-0.5, 0, 0.5], [0.5, 0, 0.5], 0.03, WOOD)
      row(6, 0.7, (x, i) =>
        k
          .put('ball', x, 0, 0.4, 0.07, 0.035, 0.2, i % 2 !== 0 ? '#a8c0c8' : '#8aa8b4')
          .put('spire', x, 0, 0.24, 0.09, 0.02, 0.09, '#8aa8b4'),
      )
    },
    { most: 3 },
  ),
  thing(
    'Channel buoy',
    'water',
    0.26,
    0.76,
    2,
    (k, rng) => {
      const c = rng.pick(['#e8342a', '#2f9a5a'])
      k.put('tube', 0, 0, -0.14, 0.44, 0.44, 0.24, c, SMOOTH).put(
        'tube',
        0,
        0,
        0.02,
        0.46,
        0.46,
        0.03,
        '#fbf6ea',
        SMOOTH,
      )
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.78
        k.bar(
          'cyl',
          [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.1],
          [Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.52],
          0.028,
          c,
        )
      }
      k.put('cap', 0, 0, 0.26, 0.13, 0.13, 0.13, '#c8943c', METAL)
        .put('tube', 0, 0, 0.5, 0.17, 0.17, 0.03, c, SMOOTH)
        .put('cyl', 0, 0, 0.53, 0.08, 0.08, 0.09, c === '#e8342a' ? '#ff6a4a' : '#6aff9a', lamp(5, 0.4))
    },
    { most: 6, shine: [[0, 0, 0, 0.6]] },
  ),
]

const houses = [
  lot(
    'Beach huts',
    1.5,
    0.7,
    0.72,
    4,
    (k, rng) => {
      k.put('box', 0, -0.04, -0.4, 1.46, 0.6, 0.48, WOOD, PLANKS)
      const o = rng.int(0, 4)
      row(3, 0.96, (x, i) => hut(k, x, 0.02, 0.08, CANDY[(i + o) % 5]!))
    },
    { most: 6 },
  ),
  lot('Fisherman cottage', 1.15, 1.05, 1.2, 5, (k, rng) => {
    const c = rng.pick(['#f8f4ec', '#bcd8e0', '#f0d8c0', '#f4e4a8'])
    foot(k, 1.0, 0.86, CLIFF[1], 0.06, BLOCKS)
    k.put('house', 0, 0.06, 0.06, 0.88, 0.66, 0.5, c, face(0, 1, 0.5, 0.36, 0.7)).put(
      'roof',
      0,
      0.06,
      0.55,
      1.02,
      0.84,
      0.44,
      '#4f6a7a',
      SLATES,
    )
    door(k, -0.1, -0.27, 0.06, SEA, 0.18, 0.34)
    k.put('box', 0.32, 0.12, 0.8, 0.14, 0.14, 0.38, '#c8705a', BLOCKS)
    k.put('ring', 0.24, -0.29, 0.36, 0.15, 0.15, 0.04, '#f0705a', MATTE, turned(0, Math.PI / 2))
    for (const [x, y] of [
      [-0.44, -0.42],
      [-0.3, -0.44],
    ] as const) {
      k.put('ball', x, y, 0.1, 0.14, 0.14, 0.14, y > -0.43 ? '#f2c23a' : '#f0705a')
    }
    k.put('box', -0.36, -0.28, 0.06, 0.02, 0.03, 0.4, WOOD)
  }),
  lot('Villa above the bay', 1.5, 1.35, 1.55, 3, (k) => {
    foot(k, 1.4, 1.2, CLIFF[2], 0.06, BLOCKS)
    k.put('house', -0.14, 0.14, 0.06, 0.92, 0.8, 0.48, '#fbf8f0', face(3, 1, 0.48, 0.38, 0.8))
      .put('box', -0.14, 0.14, 0.54, 1.0, 0.88, 0.05, '#fbf8f0', SMOOTH)
      .put('house', -0.28, 0.24, 0.59, 0.6, 0.56, 0.42, '#fbf8f0', face(3, 1, 0.42, 0.3, 0.7))
      .put('dome', -0.28, 0.24, 1.0, 0.58, 0.54, 0.62, '#2f7fc0', SMOOTH)
      .put('box', -0.28, 0.24, 1.29, 0.02, 0.02, 0.16, '#fbf8f0')
      .put('box', -0.28, 0.24, 1.37, 0.09, 0.02, 0.02, '#fbf8f0')
    k.put('house', 0.5, 0.2, 0.06, 0.36, 0.6, 0.34, '#fbf8f0', face(3, 1, 0.34, 0.3, 0.6))
    for (let i = 0; i < 6; i++) {
      k.put('box', 0.5, -0.16 - i * 0.07, 0.0, 0.3, 0.07, 0.36 - i * 0.055, '#fbf8f0', SMOOTH)
    }
    door(k, -0.14, -0.26, 0.06, '#2f7fc0')
    k.put('lumps', -0.6, -0.32, 0.02, 0.4, 0.3, 0.6, '#5a9a4a').put('posy', -0.6, -0.32, 0.02, 0.4, 0.3, 0.6, '#e8509a')
    corners(0.9, 0.78, (x, y) => k.put('box', -0.14 + x, 0.14 + y, 0.59, 0.05, 0.05, 0.12, '#fbf8f0'))
  }),
  lot(
    'Fish and chips',
    1.3,
    1.1,
    1.3,
    1,
    (k) => {
      foot(k, 1.2, 1.0, WOOD, 0.06, PLANKS)
      k.put('house', 0, 0.16, 0.06, 1.0, 0.64, 0.52, '#2f7fa8', face(1, 6, 0.52, 0.34, 0.8)).put(
        'box',
        0,
        0.16,
        0.56,
        1.1,
        0.74,
        0.05,
        '#fbf6ea',
        SMOOTH,
      )
      k.put('wedge', 0, -0.3, 0.44, 1.02, 0.34, 0.14, '#fbf6ea', STRIPES) // The fish is happy with the arrangement.
      for (const x of [-0.14, 0.14]) {
        k.put('cyl', x, 0.06, 0.58, 0.04, 0.04, 0.2, '#fbf6ea')
      }
      k.put('ball', 0, 0.06, 0.86, 0.72, 0.22, 0.36, '#f0a03a')
        .put(
          'tri',
          -0.44,
          0.06,
          0.86,
          0.3,
          0.3,
          0.05,
          '#e88a2a',
          SMOOTH,
          turned(0, Math.PI / 2).multiply(turned(Math.PI / 2)),
        )
        .put('ball', 0.2, -0.05, 0.92, 0.09, 0.05, 0.09, '#fbf6ea')
        .put('ball', 0.21, -0.075, 0.92, 0.04, 0.03, 0.05, '#1c1a18')
        .put('spire', 0, 0.06, 1.0, 0.26, 0.03, 0.17, '#e88a2a')
      k.put('taper', 0.44, -0.4, 0.27, 0.22, 0.22, -0.24, '#e8342a', STRIPES)
      for (let i = 0; i < 7; i++) {
        k.bar(
          'box',
          [0.44 + Math.cos(i * 2.4) * 0.05, -0.4 + Math.sin(i * 2.4) * 0.05, 0.2],
          [0.44 + Math.cos(i * 2.4) * 0.09, -0.4 + Math.sin(i * 2.4) * 0.09, 0.4 + (i % 3) * 0.03],
          0.035,
          '#f4cf5a',
        )
      }
      board(k, -0.1, -0.2, 0.58, 0.8, 0.14, '#fbf6ea', '#e8342a')
    },
    { most: 2, shine: [[0, -0.7, 0.3, 1]] },
  ),
  lot(
    'Surf shack',
    1.3,
    1.15,
    1.2,
    2,
    (k) => {
      legs(k, 1.0, 0.8, 0.2, 0.06, WOOD)
      k.put('box', 0, 0, 0.18, 1.2, 1.0, 0.05, WOOD, PLANKS)
        .put('box', 0, 0.18, 0.23, 0.96, 0.54, 0.5, '#5ab08a', PLANKS)
        .put('hip', 0, 0.08, 0.7, 1.3, 1.0, 0.44, '#c9a860', STRAW)
      pane(k, 0.14, -0.1, 0.4, 0.46, 0.24, '#fbf6ea')
      k.put('box', 0.14, -0.2, 0.36, 0.56, 0.2, 0.03, '#fbf6ea', SMOOTH)
      door(k, -0.3, -0.1, 0.23, CORAL)
      row(3, 0.34, (x, i) =>
        k.put(
          'ball',
          0.62 + i * 0.03,
          -0.3 + x,
          0.58,
          0.03,
          0.15,
          0.72,
          CANDY[(i + 2) % 5]!,
          MATTE,
          turned(0, 0, -0.12),
        ),
      )
      board(k, 0, -0.45, 0.72, 0.7, 0.15, '#fbf6ea', '#2f9ab0')
      for (const s of [-0.5, 0.5]) {
        post(k, s, -0.44, 0.2, 0.8, 0.045, WOOD)
      }
      rope(k, [-0.5, -0.46, 0.66], [0.5, -0.46, 0.66], 0.08, 0.01, '#8a7a5a', 6, (x, y, z, i) =>
        k.put('ball', x, y, z - 0.03, 0.05, 0.05, 0.06, CANDY[i % 5]!, lamp(4.5, 0.2)),
      )
    },
    { shine: [[0, -0.8, 0.3, 0.9]] },
  ),
  lot(
    'Harbor office',
    1.2,
    1.05,
    2.0,
    1,
    (k) => {
      foot(k, 1.1, 0.94, CLIFF[1], 0.06, BLOCKS)
      k.put('house', -0.14, 0.08, 0.06, 0.74, 0.7, 0.92, '#f8f4ec', face(0, 6, 0.46, 0.3, 0.7)).put(
        'hip',
        -0.14,
        0.08,
        0.97,
        0.9,
        0.86,
        0.3,
        '#c8503a',
        TILES,
      )
      k.put('house', 0.32, 0.08, 0.06, 0.32, 0.34, 1.3, '#f8f4ec', face(0, 6, 0.44, 0.3, 0.7))
        .put('box', 0.32, 0.08, 1.36, 0.46, 0.48, 0.05, '#c8503a', SMOOTH)
        .put('tube', 0.32, 0.08, 1.41, 0.3, 0.3, 0.2, '#bfe4f0', [1.4, 0, 11.1, 0.2])
        .put('cone', 0.32, 0.08, 1.6, 0.42, 0.42, 0.18, '#c8503a')
      door(k, -0.14, -0.28, 0.06, SEA)
      flag(k, -0.5, -0.36, 0, 1.3, '#f2c23a', 0.2)
      k.put('tube', -0.14, -0.28, 0.72, 0.2, 0.2, 0.03, '#fbf6ea', SMOOTH, turned(0, Math.PI / 2))
    },
    { most: 1 },
  ),
  lot(
    'Boat that became a house',
    1.5,
    1.0,
    1.1,
    1,
    (k) => {
      // Nobody had a bigger roof.
      foot(k, 1.3, 0.76, CLIFF[1], 0.04, BLOCKS)
      k.put('house', -0.04, 0.04, 0.04, 1.06, 0.6, 0.46, '#f0d8c0', face(0, 6, 0.46, 0.34, 0.7))
      door(k, -0.04, -0.26, 0.04, CORAL)
      k.put('hull', 0, 0.04, 0.96, 1.5, 0.84, -0.5, '#2f7fa8', SMOOTH)
        .put('box', -0.1, 0.04, 0.95, 1.26, 0.05, 0.05, '#e8342a')
        .put('box', -0.04, 0.04, 0.46, 1.24, 0.8, 0.03, '#fbf6ea', PLANKS)
      k.put('cyl', 0.24, 0.2, 0.8, 0.09, 0.09, 0.3, '#33404a')
      gull(k, -0.3, 0.04, 1.0, 0.4)
    },
    { most: 2 },
  ),
  lot(
    'Aquarium of the round fish',
    1.7,
    1.5,
    1.64,
    1,
    (k) => {
      footRound(k, 0.72, CLIFF[2], 0.06, SMOOTH)
      k.put('drum', 0, 0, 0.06, 1.2, 1.2, 0.5, '#2f9ab0', face(1, 1, 0.5, 0.34, 0.9)).put(
        'tube',
        0,
        0,
        0.56,
        1.34,
        1.34,
        0.06,
        '#fbf6ea',
        SMOOTH,
      )
      k.put('ball', 0, 0, 1.06, 1.0, 0.96, 0.96, '#f2a03a').put('ball', 0, -0.06, 1.04, 0.94, 0.9, 0.84, '#f4b85a')
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.2, -0.4, 1.2, 0.24, 0.16, 0.26, '#fbf6ea')
          .put('ball', s * 0.2, -0.475, 1.2, 0.11, 0.05, 0.13, '#1c1a18')
          .put('ball', s * 0.52, 0, 1.0, 0.24, 0.1, 0.2, '#e8803a')
      }
      k.put('ring', 0, -0.48, 0.94, 0.2, 0.2, 0.08, '#e8605a', MATTE, turned(0, Math.PI / 2)).put(
        'box',
        0,
        0.48,
        0.92,
        0.06,
        0.3,
        0.34,
        '#e8803a',
        SMOOTH,
      )
      around(10, 0.42, (x, y, a) => k.put('spire', x, y, 1.38, 0.05, 0.05, 0.1, '#e8803a', SMOOTH, a))
      k.put('arch', 0, -0.62, 0.06, 0.4, 0.14, 0.42, '#fbf6ea', SMOOTH)
    },
    { most: 1, shine: [[0, -0.9, 0.3, 1.1]] },
  ),
]

const wonders = [
  thing(
    'Candy lighthouse',
    'flat',
    1.7,
    5.4,
    1,
    (k) => {
      around(8, 1.05, (x, y, a, i) => k.put('rock', x, y, -0.5, 1.0, 0.9, 0.7 + (i % 3) * 0.2, CLIFF[i % 3]!, MATTE, a))
      k.put('tube', 0, 0, -0.5, 2.0, 2.0, 0.86, CLIFF[2]!, BLOCKS)
      for (let i = 0; i < 6; i++) {
        k.put(
          'stub',
          0,
          0,
          0.36 + i * 0.62,
          1.1 - i * 0.1,
          1.1 - i * 0.1,
          0.63,
          i % 2 !== 0 ? '#fbf8f0' : '#e8342a',
          SMOOTH,
        )
      }
      for (const [z, a] of [
        [0.95, -1.57],
        [2.0, -1.2],
        [3.1, -1.8],
      ] as const) {
        const r = 0.54 - z * 0.075
        k.put(
          'tube',
          Math.cos(a) * r,
          Math.sin(a) * r,
          z,
          0.17,
          0.17,
          0.08,
          '#ffe0a0',
          [2, 0, 11.1, 0],
          turned(a + Math.PI / 2, Math.PI / 2),
        )
      }
      k.put('tube', 0, 0, 4.06, 0.86, 0.86, 0.09, '#33404a', SMOOTH)
      around(12, 0.4, (x, y) => k.put('box', x, y, 4.15, 0.025, 0.025, 0.2, '#33404a'))
      k.put('ring', 0, 0, 4.34, 0.84, 0.84, 0.03, '#33404a').put(
        'tube',
        0,
        0,
        4.15,
        0.44,
        0.44,
        0.5,
        '#fff0b8',
        lamp(6, 0.35),
      )
      around(8, 0.23, (x, y) => k.put('box', x, y, 4.15, 0.03, 0.03, 0.5, '#33404a'))
      k.put('cone', 0, 0, 4.64, 0.66, 0.66, 0.44, '#e8342a')
        .put('ball', 0, 0, 5.1, 0.12, 0.12, 0.12, '#f2c23a', METAL)
        .put('cyl', 0, 0, 5.1, 0.02, 0.02, 0.3, '#33404a')
      k.put('house', 0.8, 0.2, 0.36, 0.7, 0.6, 0.46, '#fbf8f0', face(0, 1, 0.46, 0.34, 0.7)).put(
        'roof',
        0.8,
        0.2,
        0.82,
        0.8,
        0.74,
        0.36,
        '#e8342a',
        TILES,
      )
      door(k, 0, -0.56, 0.36, SEA, 0.24, 0.4)
      steps(k, 0, -0.96, 0.36, 5, 0.5, CLIFF[2]!)
      gull(k, 0.3, -0.24, 4.36, 1)
    },
    {
      most: 1,
      shine: [
        [0, -1.3, 0.4, 1.4],
        [0.9, -0.7, 0.4, 0.9],
      ],
    },
  ),
  thing(
    'Pleasure pier',
    'flat',
    3.2,
    3.0,
    1,
    (k) => {
      // Ferris wheel, candy floss, and a fortune teller who only does tolerances.
      k.put('box', 0, 0, 0.42, 6.0, 2.0, 0.1, WOOD, PLANKS)
      for (let i = 0; i < 9; i++) {
        for (const y of [-0.8, 0.8]) {
          const x = -2.8 + i * 0.7
          k.put('cyl', x, y, -0.6, 0.12, 0.12, 1.05, '#8a7a66')
          if (i < 8) {
            k.bar('box', [x, y, 0.0], [x + 0.7, y, 0.4], 0.04, '#8a7a66')
          }
        }
      }
      for (const y of [-0.96, 0.96]) {
        row(16, 5.8, (x) => k.put('box', x, y, 0.52, 0.03, 0.03, 0.2, '#fbf6ea'))
        k.put('box', 0, y, 0.7, 5.9, 0.04, 0.035, '#fbf6ea')
      }
      k.put('drum', -1.9, 0, 0.52, 1.5, 1.5, 0.52, '#fbf6ea', face(3, 1, 0.52, 0.34, 1))
        .put('dome', -1.9, 0, 1.02, 1.56, 1.56, 1.1, '#5ab0b8', RIBS)
        .put('onion', -1.9, 0, 1.52, 0.3, 0.3, 0.44, '#f2c23a', METAL)
      for (const s of [-1, 1]) {
        k.put('box', -1.9 + s * 0.76, -0.5, 0.52, 0.24, 0.24, 0.8, '#fbf6ea', SMOOTH).put(
          'cone',
          -1.9 + s * 0.76,
          -0.5,
          1.32,
          0.3,
          0.3,
          0.3,
          '#5ab0b8',
        )
      }
      for (const y of [-0.24, 0.24]) {
        for (const s of [-1, 1]) {
          k.bar('box', [0.6 + s * 0.5, y * 1.5, 0.5], [0.6, y, 1.8], 0.07, '#fbf6ea')
        }
        for (let i = 0; i < 20; i++) {
          const [a, b] = [(i * Math.PI) / 10, ((i + 1.04) * Math.PI) / 10]
          k.bar(
            'box',
            [0.6 + Math.cos(a) * 1.2, y, 1.8 + Math.sin(a) * 1.2],
            [0.6 + Math.cos(b) * 1.2, y, 1.8 + Math.sin(b) * 1.2],
            0.055,
            '#f0705a',
          )
        }
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6
          k.bar('box', [0.6, y, 1.8], [0.6 + Math.cos(a) * 1.16, y, 1.8 + Math.sin(a) * 1.16], 0.025, '#fbf6ea')
        }
      }
      around(24, 1.2, (x, z, _, i) =>
        k.put('ball', 0.6 + x, -0.3, 1.8 + z, 0.07, 0.05, 0.07, i % 2 !== 0 ? '#ffd860' : '#ff7a8a', lamp(5, 0.3)),
      )
      around(12, 1.2, (x, z, _, i) =>
        k
          .put('tube', 0.6 + x, 0, 1.62 + z, 0.24, 0.24, 0.12, CANDY[i % 5]!, SMOOTH)
          .put('cone', 0.6 + x, 0, 1.79 + z, 0.28, 0.28, 0.09, CANDY[(i + 2) % 5]!)
          .put('cyl', 0.6 + x, 0, 1.68 + z, 0.03, 0.03, 0.16, '#33404a')
          .bar('cyl', [0.6 + x, -0.27, 1.82 + z], [0.6 + x, 0.27, 1.82 + z], 0.03, '#33404a'),
      )
      k.bar('cyl', [0.6, -0.4, 1.8], [0.6, 0.4, 1.8], 0.16, '#33404a')
      k.put('tube', 2.3, 0.1, 0.52, 0.76, 0.76, 0.1, '#e88ab0', SMOOTH)
        .put('stub', 2.3, 0.1, 0.62, 0.62, 0.62, 1.3, '#f2c23a', STRIPES)
        .put('cone', 2.3, 0.1, 1.9, 0.6, 0.6, 0.4, '#f0705a')
      for (let i = 0; i < 14; i++) {
        const a = i * 0.72
        const r = 0.38
        k.put(
          'box',
          2.3 + Math.cos(a) * r,
          0.1 + Math.sin(a) * r,
          0.62 + i * 0.085,
          0.34,
          0.16,
          0.035,
          '#2f9ab0',
          SMOOTH,
          a + Math.PI / 2,
        )
      }
      flag(k, 2.3, 0.1, 2.2, 0.5, '#fbf6ea', 0.22)
      board(k, 2.85, -0.7, 0.75, 0.4, 0.2, '#fbf6ea', '#e8342a', 0.3)
      k.put('box', 2.85, -0.7, 0.52, 0.04, 0.04, 0.3, WOOD)
    },
    {
      most: 1,
      shine: [
        [0.6, -0.9, 0.7, 1.6],
        [-1.9, -1, 0.7, 1.2],
        [2.3, -0.8, 0.7, 1],
      ],
    },
  ),
  thing(
    'Whale at the pass',
    'water',
    2.2,
    1.5,
    1,
    (k) => {
      // It waits for the ferry. The ferry waits for it.
      const c = '#4f7f9a'
      k.put('ball', 0, 0, 0.12, 3.0, 1.4, 1.5, c)
        .put('ball', 0.4, 0, -0.06, 2.4, 1.3, 1.3, '#d8e4e4')
        .put('ball', 0.05, 0, 0.18, 2.9, 1.36, 1.44, c)
      for (const s of [-1, 1]) {
        k.put('ball', 1.0, s * 0.56, 0.2, 0.13, 0.08, 0.13, '#fbf6ea')
          .put('ball', 1.02, s * 0.6, 0.2, 0.07, 0.05, 0.08, '#1c1a18')
          .put('ball', 0.3, s * 0.78, 0.02, 0.8, 0.62, 0.12, c, MATTE, turned(-s * 0.6, s * 0.12))
      }
      k.bar('cone', [-0.9, 0, 0.1], [-2.0, 0, 0.7], 0.6, c)
      for (const s of [-1, 1]) {
        k.put('ball', -2.0, s * 0.34, 0.76, 0.42, 0.8, 0.1, c, MATTE, turned(s * 0.5, 0, 0.3))
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9
        k.bar(
          'cone',
          [0.5, 0, 0.88],
          [0.5 + Math.cos(a) * 0.24, Math.sin(a) * 0.24, 1.44 - (i % 2) * 0.1],
          0.06,
          '#e8f6fa',
        )
      }
      for (const [x, y] of [
        [-0.4, 0.2],
        [0.1, -0.25],
        [-0.2, -0.1],
      ] as const) {
        k.put('dome', x, y, 0.84 - y * y - x * x * 0.2, 0.12, 0.12, 0.12, '#d8d0c0')
      }
      gull(k, -0.1, 0.1, 0.88, 0.3)
    },
    { most: 1 },
  ),
]

// ---------------------------------------------------------------- what moves

const buggy = () =>
  merge([
    slab(0, 0, 0.09, 0.74, 0.26, 0.8, 0.3, 0.1, WHITE),
    slab(0.27, 0, 0.19, 0.28, 0.26, 0.22, 0.22, 0.05, WHITE),
    slab(-0.3, 0, 0.19, 0.18, 0.24, 0.16, 0.2, 0.07, '#8f969b'),
    box(-0.05, 0, 0.185, 0.36, 0.26, 0.02, '#33404a'),
    ...[-1, 1].flatMap((s) => [
      pipe(0.12, s * 0.12, 0.19, 0.04, s * 0.11, 0.42, '#fbf6ea', 0.012),
      pipe(0.04, s * 0.11, 0.42, -0.2, s * 0.11, 0.42, '#fbf6ea', 0.012),
      pipe(-0.2, s * 0.11, 0.42, -0.26, s * 0.12, 0.2, '#fbf6ea', 0.012),
    ]),
    pipe(0.04, -0.11, 0.42, 0.04, 0.11, 0.42, '#fbf6ea', 0.012),
    pipe(-0.2, -0.11, 0.42, -0.2, 0.11, 0.42, '#fbf6ea', 0.012),
    orb(-0.06, 0.02, 0.45, 0.7, 0.13, 0.03, '#f2c23a'),
    box(-0.06, 0.02, 0.462, 0.64, 0.02, 0.006, '#e8342a'),
    ...rider(-0.05, 0.06, 0.19, '#2f9ab0'),
    ...rider(-0.05, -0.06, 0.19, '#f0705a'),
    orb(0.39, 0.1, 0.21, 0.05, 0.06, 0.06, '#fff4d0', HEAD),
    orb(0.39, -0.1, 0.21, 0.05, 0.06, 0.06, '#fff4d0', HEAD),
    box(-0.405, 0, 0.14, 0.01, 0.2, 0.03, '#e8342a', -13),
    ...tires(0.27, 0.15, 0.09, 0.07),
    ...tires(-0.27, 0.15, 0.115, 0.1),
  ])
const icecream = () =>
  merge([
    slab(0, 0, 0.08, 1.04, 0.38, 1.04, 0.38, 0.13, '#fbf6ea'),
    slab(-0.06, 0, 0.21, 0.9, 0.38, 0.86, 0.36, 0.24, WHITE),
    slab(0.41, 0, 0.21, 0.18, 0.36, 0.06, 0.32, 0.17, ...glassy),
    ...[-1, 1].flatMap((s) => [
      box(-0.12, s * 0.186, 0.26, 0.42, 0.014, 0.13, '#22303c', 0.5),
      slab(-0.12, s * 0.23, 0.4, 0.46, 0.1, 0.46, 0.03, 0.03, '#f0705a', 0, -s * 0.03),
      box(-0.02, s * 0.193, 0.12, 0.98, 0.006, 0.04, '#f0705a'),
    ]),
    // The cone on top, as is the law.
    can(0.12, 0, 0.53, 0.02, 0.16, 'z', '#d8a45a', 9, 0, 0.075),
    orb(0.12, 0, 0.63, 0.17, 0.17, 0.13, '#f8b0c8'),
    orb(0.12, 0, 0.7, 0.12, 0.12, 0.1, '#fbf6ea'),
    orb(0.12, 0, 0.76, 0.05, 0.05, 0.05, '#e8342a'),
    can(0.33, 0, 0.47, 0.05, 0.05, 'x', '#c8ced2', 8, 0, 0.02),
    ...lamps(0.515, 0.14, 0.13, -0.525),
    ...tires(0.33, 0.175, 0.085, 0.05),
    ...tires(-0.33, 0.175, 0.085, 0.05),
  ])
const rides: Array<Ride> = [
  { name: 'Beach buggy', as: 'car', weight: 4, near: buggy, far: () => farBody(0.8, 0.34, 0.4), colors: CANDY },
  {
    name: 'Ice cream van',
    as: 'van',
    weight: 2,
    near: icecream,
    far: () => merge([farBody(1.04, 0.38, 0.44), orb(0.12, 0, 0.62, 0.2, 0.2, 0.26, '#f8b0c8')]),
    colors: ['#f8d0dc', '#c8ecec', '#fbf0b8'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Dinghy',
    half: 0.5,
    v: 0.4,
    turn: 0.55,
    wake: 0.4,
    size: 1,
    each: 16,
    most: 5,
    colors: ['#fbf6ea', '#f0705a', '#2f9ab0', '#f2c23a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.46, 0.13, 0.13, -0.02],
            [-0.1, 0.17, 0.12, -0.05],
            [0.2, 0.13, 0.13, -0.03],
            [0.5, 0.015, 0.18, 0.06],
          ],
          '#e8dcc0',
          0.03,
          '#b8803a',
        ),
        pipe(0.08, 0, 0.04, 0.08, 0, 1.0, '#e8dcc0', 0.013),
        pipe(0.08, 0, 0.2, -0.4, 0.05, 0.22, '#e8dcc0', 0.01),
        ...sailOf(
          [
            [0.07, 0, 0.98],
            [0.07, 0, 0.22],
            [-0.4, 0.05, 0.24],
          ],
          '#fbf6ea',
        ),
        ...sailOf(
          [
            [0.09, 0, 0.86],
            [0.46, 0, 0.2],
            [0.12, 0.04, 0.2],
          ],
          '#f0705a',
        ),
        ...rider(-0.26, -0.07, 0.06, '#2f7fa8', undefined, [-0.19, -0.035, 0.15], [-0.2, -0.07, 0.135]),
        pipe(-0.2, 0.024, 0.205, -0.202, -0.076, 0.133, '#f4efe0', 0.003),
      ]),
  },
  {
    name: 'Jet ski',
    half: 0.3,
    v: 0.95,
    turn: 1.1,
    wake: 1,
    size: 1,
    each: 40,
    most: 3,
    colors: ['#f2c23a', '#e8342a', '#5ab08a'],
    model: () =>
      merge([
        slab(-0.02, 0, -0.04, 0.44, 0.17, 0.5, 0.2, 0.09, '#fbf6ea'),
        slab(0.03, 0, 0.05, 0.42, 0.13, 0.26, 0.08, 0.09, WHITE, 0, 0),
        slab(0.26, 0, 0.0, 0.08, 0.14, 0.0, 0.02, 0.09, WHITE),
        pipe(0.042, -0.08, 0.215, 0.042, 0.08, 0.215, '#33404a', 0.009),
        pipe(0.09, 0, 0.13, 0.042, 0, 0.215, '#33404a', 0.012),
        box(-0.1, 0, 0.13, 0.22, 0.09, 0.04, '#33404a'),
        ...rider(-0.05, 0, 0.17, '#f0705a', undefined, [0.038, 0.064, 0.219], [0.038, -0.064, 0.219]),
      ]),
  },
  {
    name: 'Pedal swan',
    half: 0.36,
    v: 0.14,
    turn: 0.5,
    wake: 0.2,
    size: 1,
    each: 40,
    most: 2,
    colors: ['#fbfaf5'],
    model: () =>
      merge([
        orb(0, 0, 0.05, 0.7, 0.4, 0.22, WHITE),
        ...[-1, 1].map((s) => orb(-0.08, s * 0.18, 0.15, 0.5, 0.08, 0.2, WHITE)),
        pipe(0.26, 0, 0.1, 0.36, 0, 0.32, WHITE, 0.035),
        pipe(0.36, 0, 0.3, 0.28, 0, 0.46, WHITE, 0.03),
        orb(0.31, 0, 0.5, 0.13, 0.09, 0.09, WHITE),
        can(0.4, 0, 0.485, 0.025, 0.07, 'x', '#f0953a', 6, 0, 0.005),
        ...[-1, 1].map((s) => orb(0.35, s * 0.035, 0.515, 0.018, 0.018, 0.02, '#1c1a18')),
        box(-0.04, 0, 0.12, 0.3, 0.26, 0.04, '#33404a'),
        ...rider(-0.06, 0.07, 0.14, '#e88ab0'),
        ...rider(-0.06, -0.07, 0.14, '#2f9ab0'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#f0705a', '#2f9ab0', '#f2c23a', '#fbf6ea', '#5ab08a', '#e88ab0', '#2f5f8a', '#f8a85a', '#8ad0e0'],
  hats: [
    {
      name: 'Sun hat',
      share: 0.3,
      colors: ['#ecd08a', '#fbf0d0', '#f8b0c0'],
      model: () =>
        merge([
          can(0, 0, 0.368, 0.1, 0.008, 'z', WHITE, 14, 0, 0.09),
          orb(0, 0, 0.375, 0.094, 0.094, 0.075, WHITE),
          can(0, 0, 0.379, 0.05, 0.014, 'z', '#e8605a', 12),
        ]),
    },
    {
      name: 'Sailor cap',
      share: 0.2,
      colors: ['#fbf8f0'],
      model: () =>
        merge([
          can(0, 0, 0.374, 0.046, 0.026, 'z', WHITE, 12),
          can(0, 0, 0.394, 0.05, 0.02, 'z', WHITE, 12, 0, 0.064),
          can(0, 0, 0.405, 0.064, 0.006, 'z', WHITE, 12),
          can(0, 0, 0.373, 0.047, 0.01, 'z', '#22406a', 12),
        ]),
    },
    {
      name: 'Snorkel',
      share: 0.12,
      colors: ['#f2c23a', '#f0705a'],
      model: () =>
        merge([
          box(0.037, 0, 0.338, 0.024, 0.07, 0.034, '#8ad0e0'),
          hoop(0, 0, 0.352, 0.045, 0.006, '#22303c'),
          pipe(0.034, 0.034, 0.32, 0.014, 0.056, 0.33, WHITE, 0.007),
          pipe(0.014, 0.056, 0.328, -0.012, 0.056, 0.44, WHITE, 0.007),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'coast', trees, plants, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
