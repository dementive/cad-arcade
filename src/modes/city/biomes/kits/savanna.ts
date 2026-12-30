import { face } from '../../places/houses'
import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SMOOTH, STRAW, STRIPES } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  blankRound,
  board,
  type Boat,
  type Clothes,
  corners,
  crate,
  door,
  fire,
  flag,
  foot,
  kit,
  legs,
  lot,
  type Pack,
  post,
  type Ride,
  row,
  steps,
  thing,
  tree,
  turned,
} from './parts'
import { can, cloth, farBody, hoop, hullOf, lamps, orb, pipe, rider, spoked, tires, WHITE } from './rolling'

/* Savanna: gold grass, long shadows, painted walls. Everything looks at everything else from a safe distance. */

const HAY = '#b8964e'
const MUD = '#a86a42'
const POLE = '#7a5a3a'
const TUSK = '#f2ead6'
const GRANITE = ['#b0937a', '#a08268', '#c0a288']
const PAINT = ['#d8502e', '#2f7fb0', '#e8b02e', '#2f8f6a', '#f4ede0', '#23201c']
const FLAT = ['#7f9a3c', '#8ca544', '#6f8a36']

/** A band of painted triangles round a wall of radius `r`. */
const zigzag = (k: Kit, r: number, z: number, h: number, n: number, c: string, d: string) =>
  around(n, r, (x, y, a, i) =>
    k.put(
      'spire',
      x,
      y,
      z,
      (Math.PI * 2 * r) / n,
      0.03,
      i % 2 !== 0 ? h : h * 0.72,
      i % 2 !== 0 ? c : d,
      SMOOTH,
      a + Math.PI / 2,
    ),
  )
const roundHut = (k: Kit, r: number, h: number, wall: string, a: string, b: string) => {
  k.put('tube', 0, 0, -0.5, r * 2.3, r * 2.3, 0.53, '#b08058', SMOOTH)
    .put('drum', 0, 0, 0.02, r * 2, r * 2, h, wall, blankRound(1))
    .put('tube', 0, 0, 0.02, r * 2.02, r * 2.02, 0.08, b, SMOOTH)
    .put('tube', 0, 0, h * 0.56, r * 2.015, r * 2.015, 0.03, b, SMOOTH)
  zigzag(k, r * 0.985, 0.1, h * 0.4, 16, a, b)
  k.put('thatch', 0, 0, h - 0.06, r * 2.9, r * 2.9, r * 1.9, HAY, STRAW).put(
    'thatch',
    0,
    0,
    h + r * 1.15,
    r * 0.9,
    r * 0.9,
    r * 0.75,
    '#a07f3e',
    STRAW,
  )
}

const trees = [
  tree('Baobab', 1.05, 2.25, 3, (k, rng) => {
    k.plant('baobab', 0, 0, -0.03, rng.range(1.95, 2.25), rng.pick(['#7a9444', '#86a04c']), { bark: '#a08c78' })
  }),
  tree('Umbrella acacia', 1.1, 1.55, 5, (k, rng) => {
    k.plant('acacia', 0, 0, -0.03, rng.range(1.3, 1.55), rng.pick(['#7a8a3e', '#86944a', '#6d8038']), {
      bark: '#5d4a3a',
    })
  }),
  tree('Sausage tree', 0.7, 1.5, 2, (k, rng) => {
    k.plant('sausage', 0, 0, -0.03, 1.5, rng.pick(['#567a38', '#5f8440']), { bark: '#8a7860' })
  }),
  tree('Fever tree', 0.82, 1.7, 2, (k, rng) => {
    k.plant('fever', 0, 0, -0.03, rng.range(1.5, 1.7), rng.pick(['#8aa04a', '#96aa50']), { bark: '#bdb864' })
  }),
  tree('Candelabra tree', 0.58, 1.45, 2, (k, rng) => {
    k.plant('candelabra', 0, 0, -0.03, rng.range(1.25, 1.45), '#5a7a48', { bark: rng.pick(['#64884e', '#6f9258']) })
  }),
]

const plants = [
  thing('Elephant grass', 'slope', 0.42, 0.9, 6, (k, rng) => {
    const c = rng.pick(['#d8b454', '#c9a548', '#e0c068'])
    k.plant('meadow', 0, 0, -0.05, rng.range(0.75, 0.9), c, { second: '#ecd694' }).plant(
      'grass',
      0.12,
      0.08,
      -0.06,
      0.5,
      '#b8983e',
      { turn: 1, wide: 0.9 },
    )
  }),
  thing('Aloe in bloom', 'slope', 0.34, 0.72, 2, (k, rng) => {
    k.plant('agave', 0, 0, -0.07, 0.42, '#6f9a7a')
    for (const [x, y, h] of [
      [0.02, 0, 0.7],
      [-0.09, 0.05, 0.56],
      [0.1, 0.06, 0.6],
    ] as const) {
      k.put('cyl', x, y, 0, 0.016, 0.016, h - 0.1, '#8a6a4a').put(
        'cone',
        x,
        y,
        h - 0.24,
        0.07,
        0.07,
        0.26,
        rng.pick(['#e8542a', '#f0862a']),
      )
    }
  }),
  thing('Thorn bush', 'slope', 0.46, 0.58, 3, (k, rng) => {
    k.plant('bare', 0, 0, -0.16, 0.72, '#a8947a', { bark: '#b8a488', wide: 1.3 })
    if (rng.chance(0.7)) {
      k.plant('sage', 0, 0, -0.03, 0.5, '#9aa34a', { wide: 1.1 })
    }
  }),
  thing('Papyrus', 'shore', 0.48, 0.94, 2, (k, rng) => {
    for (let i = 0; i < 8; i++) {
      const [a, r, h] = [i * 2.4, 0.05 + i * 0.026, rng.range(0.6, 0.86)]
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
      k.bar('cyl', [x, y, -0.2], [x * 1.4, y * 1.4, h], 0.014, '#7f9a4a').plant(
        'meadow',
        x * 1.4,
        y * 1.4,
        h - 0.03,
        0.16,
        '#a8b85a',
        { second: '#c0c878', wide: 2, turn: i },
      )
    }
  }),
  thing('Wild melons', 'slope', 0.32, 0.13, 1, (k) => {
    k.plant('sorrel', 0, 0, -0.08, 0.18, '#7f9a4a', { wide: 0.9 }).plant('grass', 0.05, 0.05, -0.08, 0.2, '#8a9a4a')
    for (const [x, y, s] of [
      [0, 0, 0.19],
      [0.18, 0.08, 0.15],
      [-0.15, 0.12, 0.16],
      [0.05, -0.18, 0.13],
    ] as const) {
      k.put('pumpkin', x, y, -0.05, s, s, s * 0.92, '#9ab85a', STRIPES)
    }
  }),
]

const rocks = [
  thing('Termite tower', 'slope', 0.34, 1.05, 3, (k, rng) => {
    const c = rng.pick(['#b0643c', '#a85a38', '#bc7448'])
    k.put('heap', 0, 0, -0.15, 0.66, 0.6, 0.6, c)
      .put('cone', 0.02, 0, 0, 0.36, 0.34, 1.05, c)
      .put('cone', 0.15, 0.08, 0, 0.26, 0.24, 0.72, c)
      .put('cone', -0.14, 0.04, 0, 0.24, 0.24, 0.6, c)
      .put('cone', 0.02, -0.15, 0, 0.2, 0.2, 0.46, c)
    for (const [x, z] of [
      [0.05, 0.3],
      [-0.04, 0.48],
    ] as const) {
      k.put('ball', x, -0.12 + z * 0.12, z, 0.05, 0.05, 0.06, '#3a1f14')
    }
  }),
  thing(
    'Kopje',
    'slope',
    0.95,
    1.4,
    2,
    (k) => {
      for (const [x, y, z, w, d, h, t] of [
        [-0.3, 0, -0.25, 1.0, 0.9, 0.9, 0],
        [0.42, 0.06, -0.25, 0.86, 0.8, 0.76, 1],
        [0.05, -0.42, -0.2, 0.6, 0.56, 0.46, 2],
        [0.02, 0.1, 0.42, 0.84, 0.76, 0.6, 2],
        [-0.06, 0.06, 0.92, 0.5, 0.46, 0.46, 1],
      ] as const) {
        k.put('ball', x, y, z + h / 2, w, d, h, GRANITE[t]!, MATTE, t + x)
      }
      k.put('tuft', 0.62, -0.3, -0.05, 0.5, 0.5, 0.4, '#c9a548').put(
        'bough',
        -0.6,
        0.36,
        -0.05,
        0.5,
        0.5,
        0.7,
        '#8a7a5c',
      )
    },
    { most: 5 },
  ),
  thing(
    'Painted stone',
    'slope',
    0.5,
    0.78,
    1,
    (k) => {
      k.put('rock', 0, 0, -0.2, 0.92, 0.46, 0.98, GRANITE[0]!).put(
        'box',
        0,
        -0.2,
        0.05,
        0.6,
        0.06,
        0.54,
        GRANITE[2]!,
        SMOOTH,
        turned(0, -0.08),
      )
      const beast = (x: number, z: number, s: number) => {
        k.put('box', x, -0.236, z, 0.16 * s, 0.02, 0.07 * s, '#8a2f1c', SMOOTH)
        for (const u of [-0.06, 0.05]) {
          k.put('box', x + u * s, -0.232, z - 0.07 * s, 0.018, 0.02, 0.08 * s, '#8a2f1c')
        }
        k.bar('box', [x + 0.07 * s, -0.236, z + 0.05 * s], [x + 0.13 * s, -0.238, z + 0.13 * s], 0.022, '#8a2f1c')
      }
      beast(-0.12, 0.42, 1.1)
      beast(0.1, 0.22, 0.9)
      for (const [x, z] of [
        [0.18, 0.44],
        [-0.2, 0.2],
      ] as const) {
        k.put('box', x, -0.236, z, 0.016, 0.02, 0.11, '#23140e')
          .put('ball', x, -0.236, z + 0.12, 0.03, 0.02, 0.03, '#23140e')
          .bar('box', [x - 0.04, -0.238, z + 0.1], [x + 0.06, -0.238, z + 0.06], 0.012, '#23140e')
      }
    },
    { most: 2 },
  ),
  thing(
    'Elephant bones',
    'slope',
    0.76,
    0.42,
    1,
    (k) => {
      for (let i = 0; i < 5; i++) {
        for (const s of [-1, 1]) {
          k.put(
            'horn',
            0.3 - i * 0.15,
            s * 0.16,
            -0.12,
            0.36,
            0.5,
            0.5 - i * 0.03,
            TUSK,
            MATTE,
            s > 0 ? -Math.PI / 2 : Math.PI / 2,
          )
        }
      }
      k.put('cyl', -0.42, 0, 0.34, 0.06, 0.06, 0.84, TUSK, MATTE, ALONG).put('ball', 0.54, 0, 0.2, 0.3, 0.26, 0.3, TUSK)
      for (const s of [-1, 1]) {
        k.put('horn', 0.6, s * 0.12, 0.05, 0.4, 0.4, 0.3, TUSK, MATTE, s * 0.3).put(
          'ball',
          0.62,
          s * 0.09,
          0.26,
          0.07,
          0.07,
          0.08,
          '#4a3a2a',
        )
      }
    },
    { most: 1 },
  ),
]

const props = [
  thing('Thorn fence', 'flat', 0.6, 0.42, 4, (k) => {
    for (let i = 0; i < 4; i++) {
      k.put(
        'bough',
        -0.45 + i * 0.3,
        (i % 2) * 0.05,
        -0.12,
        0.44,
        0.36,
        0.56,
        i % 2 !== 0 ? '#a8947a' : '#94806a',
        MATTE,
        i * 1.3,
      )
    }
    for (const x of [-0.56, 0, 0.56]) {
      k.put('cyl', x, 0, -0.2, 0.045, 0.045, 0.6, POLE)
    }
    k.bar('cyl', [-0.58, 0, 0.26], [0.58, 0, 0.3], 0.03, POLE)
  }),
  thing(
    'Paraffin lamp',
    'flat',
    0.16,
    0.86,
    4,
    (k) => {
      k.bar('cyl', [0, 0, -0.2], [0.03, 0, 0.84], 0.045, POLE)
        .bar('cyl', [0.03, 0, 0.8], [0.16, 0, 0.83], 0.03, POLE)
        .put('cyl', 0.15, 0, 0.6, 0.085, 0.085, 0.03, '#c8342f')
        .put('cyl', 0.15, 0, 0.63, 0.06, 0.06, 0.1, '#ffd890', lamp(6, 0.1))
        .put('cone', 0.15, 0, 0.73, 0.09, 0.09, 0.05, '#c8342f')
        .put('ring', 0.15, 0, 0.79, 0.05, 0.05, 0.012, '#23201c', MATTE, turned(0, Math.PI / 2))
    },
    { shine: [[0.15, 0, 0, 1]] },
  ),
  thing(
    'Lookout hide',
    'flat',
    0.76,
    1.6,
    1,
    (k) => {
      legs(k, 0.74, 0.66, 0.84, 0.055, POLE)
      for (const s of [-1, 1]) {
        k.bar('cyl', [-0.36, s * 0.33, 0.1], [0.36, s * 0.33, 0.76], 0.03, POLE)
      }
      k.put('box', 0, 0, 0.82, 0.92, 0.84, 0.05, '#9a7448', PLANKS)
      for (const [x, y, w, d] of [
        [0, -0.36, 0.84, 0.04],
        [0, 0.36, 0.84, 0.04],
        [-0.4, 0, 0.04, 0.76],
        [0.4, 0, 0.04, 0.76],
      ] as const) {
        k.put('box', x, y, 0.87, w, d, 0.2, '#b08a56', PLANKS)
      }
      corners(0.78, 0.7, (x, y) => k.put('cyl', x, y, 0.87, 0.04, 0.04, 0.42, POLE))
      k.put('hip', 0, 0, 1.26, 1.14, 1.06, 0.34, HAY, STRAW)
      for (const s of [-0.09, 0.09]) {
        k.bar('cyl', [s, -0.62, -0.15], [s, -0.42, 0.88], 0.025, POLE)
      }
      for (let i = 0; i < 6; i++) {
        k.put('box', 0, -0.6 + i * 0.03, 0.1 + i * 0.13, 0.19, 0.022, 0.02, POLE)
      }
    },
    { most: 3 },
  ),
  thing(
    'Elephant crossing',
    'flat',
    0.22,
    0.72,
    2,
    (k) => {
      k.put('cyl', 0, 0, -0.2, 0.035, 0.035, 0.76, '#8f969b', METAL)
        .put('box', -0.095, -0.02, 0.505, 0.27, 0.02, 0.27, '#23201c', SMOOTH, turned(0, 0, Math.PI / 4))
        .put('box', -0.087, -0.03, 0.513, 0.245, 0.02, 0.245, '#f0c22a', SMOOTH, turned(0, 0, Math.PI / 4))
      k.put('ball', -0.01, -0.045, 0.6, 0.15, 0.02, 0.1, '#23201c').put(
        'ball',
        0.075,
        -0.045,
        0.62,
        0.07,
        0.02,
        0.075,
        '#23201c',
      )
      for (const u of [-0.05, 0.035]) {
        k.put('box', u, -0.045, 0.51, 0.03, 0.015, 0.08, '#23201c')
      }
      k.bar('box', [0.1, -0.045, 0.61], [0.115, -0.045, 0.53], 0.018, '#23201c')
    },
    { most: 4 },
  ),
  thing(
    'Hand pump',
    'flat',
    0.36,
    0.6,
    2,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.56, 0.44, 0.24, '#b8a890', BLOCKS)
        .put('cyl', 0, 0.06, 0.02, 0.09, 0.09, 0.42, '#2f7f9a')
        .put('cyl', 0, 0.06, 0.42, 0.12, 0.12, 0.06, '#2f7f9a')
        .bar('cyl', [0, 0.04, 0.32], [0, -0.12, 0.28], 0.045, '#2f7f9a')
        .bar('cyl', [0, 0.06, 0.5], [0.24, 0.12, 0.34], 0.03, '#23201c')
        .put('pot', 0, -0.13, 0.03, 0.14, 0.14, 0.15, '#e8b02e')
    },
    { most: 3 },
  ),
  thing(
    'Fire and chairs',
    'flat',
    0.62,
    0.4,
    2,
    (k) => {
      around(9, 0.17, (x, y, a) => k.put('rock', x, y, -0.05, 0.1, 0.09, 0.12, GRANITE[1]!, MATTE, a))
      fire(k, 0, 0, 0.0, 0.2)
      for (const [a, c] of [
        [0.4, '#7f8a4a'],
        [2.3, '#c8a868'],
        [3.7, '#7f8a4a'],
      ] satisfies Array<[number, string]>) {
        const [x, y] = [Math.cos(a) * 0.46, Math.sin(a) * 0.46]
        const q = a - Math.PI / 2
        k.put('box', x, y, 0.13, 0.19, 0.17, 0.02, c, SMOOTH, q).put(
          'box',
          x + Math.cos(a) * 0.09,
          y + Math.sin(a) * 0.09,
          0.14,
          0.19,
          0.02,
          0.19,
          c,
          SMOOTH,
          turned(q, -0.2),
        )
        for (const s of [-1, 1]) {
          k.put(
            'box',
            x - Math.sin(a) * s * 0.085,
            y + Math.cos(a) * s * 0.085,
            -0.08,
            0.02,
            0.18,
            0.21,
            POLE,
            MATTE,
            q,
          )
        }
      }
    },
    { most: 3, shine: [[0, 0, 0, 0.9]] },
  ),
  thing(
    'Shield and spears',
    'flat',
    0.26,
    0.9,
    1,
    (k, rng) => {
      const c = rng.pick(['#c8342a', '#8a3a24'])
      k.put('cyl', 0, 0.02, -0.2, 0.04, 0.04, 0.7, POLE)
        .put('ball', 0, -0.03, 0.4, 0.34, 0.07, 0.62, c)
        .put('ball', 0, -0.055, 0.4, 0.19, 0.05, 0.46, '#f4ede0')
        .put('box', 0, -0.085, 0.14, 0.035, 0.02, 0.52, '#23201c', STRIPES)
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.2, 0.03, -0.15], [-s * 0.16, 0.03, 0.82], 0.02, POLE).bar(
          'cone',
          [-s * 0.155, 0.03, 0.8],
          [-s * 0.19, 0.03, 0.94],
          0.05,
          '#aab2ba',
          METAL,
        )
      }
    },
    { most: 3 },
  ),
  thing(
    'Bush airstrip sock',
    'flat',
    0.58,
    1.05,
    1,
    (k) => {
      k.put('cyl', 0, 0, -0.2, 0.035, 0.035, 1.22, '#f4ede0')
      for (let i = 0; i < 4; i++) {
        k.bar(
          'cone',
          [0.02 + i * 0.1, 0, 0.94 - i * 0.02],
          [0.24 + i * 0.12, 0, 0.9 - i * 0.03],
          0.17 - i * 0.025,
          i % 2 !== 0 ? '#f4ede0' : '#e8542a',
        )
      }
      around(5, 0.24, (x, y, a) => k.put('rock', x, y, -0.05, 0.1, 0.09, 0.1, '#f4ede0', MATTE, a))
    },
    { most: 1 },
  ),
  thing(
    'Milk cans',
    'flat',
    0.3,
    0.3,
    1,
    (k) => {
      for (const [x, y, s] of [
        [0, 0.05, 1],
        [0.17, -0.05, 0.9],
        [-0.17, -0.03, 0.95],
      ] as const) {
        k.put('cyl', x, y, -0.05, 0.16 * s, 0.16 * s, 0.24 * s, '#b8bfc4', METAL)
          .put('cone', x, y, 0.19 * s, 0.16 * s, 0.16 * s, 0.12, '#b8bfc4', METAL)
          .put('cyl', x, y, 0.23 * s, 0.09, 0.09, 0.07, '#d3d8dc', METAL)
      }
    },
    { most: 3 },
  ),
]

const houses = [
  lot('Painted rondavel', 1.1, 1.1, 1.12, 5, (k, rng) => {
    const [a = '', b = ''] = rng.pick([
      [PAINT[0], PAINT[5]],
      [PAINT[1], PAINT[5]],
      [PAINT[2], PAINT[0]],
      [PAINT[3], PAINT[5]],
    ])
    roundHut(k, 0.38, 0.46, '#f4ede0', a, b)
    k.put('box', 0, -0.37, 0.02, 0.22, 0.06, 0.38, b, SMOOTH).put(
      'box',
      0,
      -0.39,
      0.02,
      0.16,
      0.05,
      0.34,
      '#7a5030',
      PLANKS,
    )
    for (const s of [-1, 1]) {
      k.put('cyl', s * 0.24, -0.3, 0.3, 0.1, 0.1, 0.03, '#f0b860', [1.5, 0, 11.1, 0], turned(s * 0.68, Math.PI / 2))
    }
  }),
  lot(
    'Family compound',
    1.8,
    1.5,
    1.0,
    3,
    (k) => {
      foot(k, 1.7, 1.4, '#b08058', 0.02, SMOOTH)
      for (const [x, y, r, c] of [
        [-0.44, 0.24, 0.32, MUD],
        [0.44, 0.3, 0.27, '#b87a4e'],
        [0.52, -0.32, 0.2, MUD],
      ] satisfies Array<[number, number, number, string]>) {
        k.put('drum', x, y, 0.01, r * 2, r * 2, 0.4, c, blankRound(1))
          .put('thatch', x, y, 0.34, r * 2.8, r * 2.8, r * 1.8, HAY, STRAW)
          .put('box', x, y - r + 0.01, 0.01, 0.17, 0.05, 0.3, '#2b1e14', [0.8, 0, 0.8, 0])
      }
      // A wall round the yard, with a gap to come home through.
      for (const [x, y, w, a] of [
        [-0.55, -0.62, 0.52, 0],
        [0.62, -0.62, 0.4, 0],
        [-0.8, -0.18, 0.86, Math.PI / 2],
        [0.8, 0.02, 1.2, Math.PI / 2],
        [0, 0.64, 1.6, 0],
      ] as const) {
        k.put('box', x, y, -0.1, w, 0.07, 0.34, MUD, SMOOTH, a).put(
          'box',
          x,
          y,
          0.22,
          w,
          0.1,
          0.04,
          '#f4ede0',
          SMOOTH,
          a,
        )
      }
      k.put('pot', -0.1, -0.18, 0.01, 0.16, 0.16, 0.2, '#8a4a30')
      k.put('cyl', 0.06, 0.0, 0.01, 0.13, 0.13, 0.17, POLE).bar(
        'cyl',
        [0.06, 0, 0.16],
        [0.09, 0, 0.42],
        0.03,
        '#c9a06a',
      )
    },
    { shine: [[0, -0.3, 0.2, 0.6]] },
  ),
  lot(
    'Safari lodge',
    2.2,
    1.7,
    1.65,
    1,
    (k) => {
      legs(k, 1.9, 1.3, 0.24, 0.09, POLE)
      k.put('box', 0, 0, 0.22, 2.1, 1.5, 0.06, '#9a7448', PLANKS)
      k.put('house', 0, 0.2, 0.28, 1.5, 0.84, 0.56, '#c9a06a', face(1, 6, 0.56, 0.3, 0.8))
      row(6, 1.9, (x) => post(k, x, -0.62, 0.28, 0.82, 0.05, POLE))
      for (const s of [-1, 1]) {
        row(3, 0.9, (y) => post(k, s * 0.95, y + 0.1, 0.28, 0.82, 0.05, POLE))
      }
      k.put('hip', 0, 0.05, 0.78, 2.3, 1.72, 0.62, HAY, STRAW).put(
        'hip',
        0,
        0.12,
        1.2,
        1.0,
        0.7,
        0.44,
        '#a88a48',
        STRAW,
      )
      for (const [x0, x1] of [
        [-0.95, -0.2],
        [0.2, 0.95],
      ] as const) {
        k.bar('cyl', [x0, -0.68, 0.45], [x1, -0.68, 0.45], 0.03, POLE)
        row(4, x1 - x0, (x) => k.put('cyl', (x0 + x1) / 2 + x, -0.68, 0.28, 0.022, 0.022, 0.17, POLE))
      }
      steps(k, 0, -0.7, 0.26, 3, 0.4, '#9a7448', PLANKS)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.6, -0.42, 0.28, 0.24, 0.24, 0.12, '#f4ede0', SMOOTH).put(
          'box',
          s * 0.6,
          -0.32,
          0.38,
          0.24,
          0.05,
          0.14,
          '#f4ede0',
          SMOOTH,
        )
      }
      for (const s of [-1, 1]) {
        k.put('horn', s * 0.1, -0.24, 0.7, 0.26, 0.3, 0.24, TUSK, MATTE, s > 0 ? 0 : Math.PI)
      }
    },
    {
      most: 1,
      shine: [
        [0, -1, 0.3, 1.1],
        [0.8, -0.9, 0.3, 0.7],
        [-0.8, -0.9, 0.3, 0.7],
      ],
    },
  ),
  lot(
    'Ranger station',
    1.76,
    1.24,
    1.75,
    1,
    (k) => {
      foot(k, 1.4, 1.1, GRANITE[1], 0.05)
      k.put('house', -0.2, 0.14, 0.05, 0.94, 0.72, 0.5, '#7f8a52', face(0, 6, 0.5, 0.4, 0.7)).put(
        'roof',
        -0.2,
        0.14,
        0.53,
        1.12,
        0.96,
        0.32,
        '#8f9aa0',
        RIBS,
      )
      door(k, -0.2, -0.22, 0.05, '#e8b02e')
      for (const [x, y] of [
        [0.3, -0.14],
        [0.66, -0.14],
        [0.66, 0.28],
        [0.3, 0.28],
      ] as const) {
        post(k, x, y, 0, 1.0, 0.055, POLE)
      }
      k.put('box', 0.48, 0.07, 0.98, 0.6, 0.62, 0.05, '#9a7448', PLANKS).put(
        'box',
        0.48,
        0.07,
        1.03,
        0.54,
        0.56,
        0.16,
        '#7f8a52',
        PLANKS,
      )
      corners(0.5, 0.52, (x, y) => k.put('cyl', 0.48 + x, 0.07 + y, 1.03, 0.035, 0.035, 0.42, POLE))
      k.put('hip', 0.48, 0.07, 1.42, 0.8, 0.82, 0.26, '#8f9aa0', RIBS)
      flag(k, -0.62, -0.44, 0, 1.0, '#2f8f5a', 0.24)
      board(k, -0.2, -0.24, 0.6, 0.5, 0.12, '#e8d8a8', '#4a3a24')
    },
    { most: 1, shine: [[-0.1, -0.7, 0.3, 0.8]] },
  ),
  lot(
    'Corner shop',
    1.3,
    1.05,
    0.98,
    2,
    (k, rng) => {
      const [a, b] = rng.pick([
        ['#2f7fb0', '#f0c22a'],
        ['#d8502e', '#f4ede0'],
        ['#2f8f6a', '#f0c22a'],
      ])
      foot(k, 1.22, 0.96, '#b8a890', 0.05, SMOOTH)
      k.put('box', 0, 0.12, 0.05, 1.1, 0.66, 0.62, a, SMOOTH)
        .put('box', 0, 0.12, 0.05, 1.12, 0.68, 0.14, b, SMOOTH)
        .put('box', 0, -0.2, 0.6, 1.16, 0.06, 0.3, a, SMOOTH)
      board(k, 0, -0.24, 0.65, 0.96, 0.2, b, a)
      k.put('box', 0.2, -0.215, 0.26, 0.5, 0.03, 0.26, '#ffd890', [1.6, 0, 11.1, 0]).put(
        'box',
        0.2,
        -0.29,
        0.24,
        0.56,
        0.16,
        0.03,
        '#9a7448',
      )
      k.put('wedge', 0.2, -0.36, 0.52, 0.7, 0.3, 0.09, '#b8bfc4', RIBS)
      door(k, -0.34, -0.21, 0.05, b, 0.2, 0.38)
      crate(k, 0.44, -0.4, 0.05, 0.17, '#c8342a')
      crate(k, 0.24, -0.4, 0.05, 0.17, '#e8b02e')
      k.put('box', -0.4, 0.2, 0.67, 0.3, 0.3, 0.02, '#1f2a4a', [0, 0, 2.1, 0], turned(0, 0.2))
      k.put('cyl', 0.4, 0.3, 0.67, 0.26, 0.26, 0.28, '#23201c', RIBS)
    },
    { most: 3, shine: [[0.2, -0.7, 0.3, 1]] },
  ),
  lot(
    'School under the bell',
    1.7,
    1.2,
    1.35,
    1,
    (k) => {
      foot(k, 1.6, 1.1, '#b8a890', 0.05, SMOOTH)
      k.put('house', -0.16, 0.16, 0.05, 1.2, 0.68, 0.5, '#e8c890', face(0, 1, 0.5, 0.36, 0.7))
        .put('box', -0.16, 0.16, 0.05, 1.22, 0.7, 0.13, '#2f7fb0', SMOOTH)
        .put('roof', -0.16, 0.12, 0.54, 1.4, 1.02, 0.34, '#b8503a', RIBS)
      row(4, 1.2, (x) => post(k, x - 0.16, -0.36, 0.05, 0.58, 0.04, '#f4ede0'))
      for (const s of [-1, 1]) {
        post(k, 0.66 + s * 0.13, -0.3, -0.1, 0.9, 0.05, POLE)
      }
      k.put('roof', 0.66, -0.3, 0.9, 0.44, 0.34, 0.16, '#b8503a', RIBS)
        .put('cap', 0.66, -0.3, 0.6, 0.19, 0.19, 0.22, '#c8943c', METAL)
        .put('box', 0.66, -0.3, 0.84, 0.3, 0.04, 0.04, POLE)
      door(k, -0.16, -0.18, 0.05, '#2f7fb0')
      flag(k, -0.76, -0.42, 0, 1.0, '#e8b02e', 0.22)
    },
    { most: 1, shine: [[0, -0.8, 0.3, 0.8]] },
  ),
  lot(
    'Giraffe house',
    1.3,
    1.2,
    2.3,
    1,
    (k) => {
      // Upstairs windows were a mistake. Breakfast has not been safe since.
      foot(k, 1.2, 1.1, '#b8a890', 0.05, SMOOTH)
      k.put('house', -0.14, 0.12, 0.05, 0.78, 0.74, 1.34, '#e0c49a', face(0, 1, 0.45, 0.36, 0.6)).put(
        'hip',
        -0.14,
        0.12,
        1.38,
        0.98,
        0.94,
        0.36,
        '#7f5a3a',
        STRAW,
      )
      door(k, -0.14, -0.26, 0.05, '#2f8f6a')
      const c = '#e2ac50'
      const [x, y] = [0.42, -0.3]
      for (const [a, b] of [
        [-0.12, -0.05],
        [-0.12, 0.05],
        [0.12, -0.05],
        [0.12, 0.05],
      ] as const) {
        k.put('cyl', x + a, y + b, -0.05, 0.05, 0.05, 0.6, c)
      }
      k.put('ball', x, y, 0.62, 0.4, 0.19, 0.24, c)
        .bar('cyl', [x - 0.1, y, 0.62], [x - 0.24, y - 0.02, 1.32], 0.09, c)
        .put('ball', x - 0.3, y - 0.02, 1.36, 0.22, 0.1, 0.1, c)
      for (const s of [-1, 1]) {
        k.put('cyl', x - 0.24, y - 0.02 + s * 0.025, 1.4, 0.016, 0.016, 0.07, '#6a4024')
          .put('ball', x - 0.24, y - 0.02 + s * 0.025, 1.47, 0.03, 0.03, 0.03, '#6a4024')
          .put('ball', x - 0.32, y - 0.02 + s * 0.047, 1.38, 0.02, 0.02, 0.025, '#1c1a18')
      }
      for (const [u, v, z] of [
        [0.08, -0.09, 0.66],
        [-0.05, -0.092, 0.6],
        [0.14, -0.07, 0.58],
        [0, -0.08, 0.7],
      ] as const) {
        k.put('ball', x + u, y + v, z, 0.07, 0.02, 0.06, '#a8642e')
      }
      for (const t of [0.2, 0.45, 0.7]) {
        k.put('ball', x - 0.1 - 0.14 * t, y - 0.045 - 0.02 * t, 0.62 + 0.7 * t, 0.045, 0.02, 0.06, '#a8642e')
      }
      k.bar('cyl', [x + 0.19, y, 0.66], [x + 0.25, y, 0.44], 0.02, '#6a4024')
    },
    { most: 1 },
  ),
]

const wonders = [
  thing(
    'Grandmother Baobab',
    'flat',
    2.8,
    4.6,
    1,
    (k) => {
      // Older than the part. There is a post office in her.
      const c = '#a48c72'
      k.put('heap', 0, 0, -0.4, 4.6, 4.4, 0.7, '#b08a56')
        .put('pot', 0, 0, -0.3, 2.3, 2.2, 3.4, c)
        .put('tube', 0, 0, -0.3, 1.7, 1.64, 2.6, c, SMOOTH)
      around(9, 0.98, (x, y, a) =>
        k.bar('cone', [x * 1.42, y * 1.36, -0.35], [x * 0.82, y * 0.82, 2.0], 0.62, a > 3 ? c : '#98806a'),
      )
      for (let i = 0; i < 8; i++) {
        const [a, l] = [i * 0.785 + 0.2, 1.5 + (i % 3) * 0.24]
        const [x, y, z] = [Math.cos(a) * l, Math.sin(a) * l, 3.3 + (i % 3) * 0.3]
        k.bar('cyl', [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 2.2], [x * 0.66, y * 0.66, z - 0.36], 0.34, c)
          .bar('cyl', [x * 0.66, y * 0.66, z - 0.4], [x, y, z + 0.1], 0.18, c)
          .put('oak', x, y, z - 0.1, 1.5, 1.4, 0.72, FLAT[i % 3]!, MATTE, i)
      }
      k.put('oak', 0, 0, 3.7, 2.1, 2.0, 0.86, FLAT[1]!)
      k.put('arch', 0, -1.02, 0.05, 0.74, 0.3, 0.92, '#7a5a3e', SMOOTH).put(
        'box',
        0,
        -1.0,
        0.05,
        0.46,
        0.2,
        0.62,
        '#5a3820',
        PLANKS,
      )
      board(k, 0, -1.2, 0.98, 0.7, 0.2, '#e8d8a8', '#8a2f1c')
      for (const [a, z] of [
        [-1.1, 1.2],
        [-2.1, 1.5],
        [-1.5, 2.0],
        [-0.6, 1.7],
        [-2.6, 0.9],
      ] as const) {
        const r = 1.02 - Math.abs(z - 1.2) * 0.1
        k.put(
          'tube',
          Math.cos(a) * r,
          Math.sin(a) * r,
          z,
          0.26,
          0.26,
          0.1,
          '#7a5a3e',
          SMOOTH,
          turned(a + Math.PI / 2, Math.PI / 2),
        ).put(
          'tube',
          Math.cos(a) * (r + 0.05),
          Math.sin(a) * (r + 0.05),
          z,
          0.18,
          0.18,
          0.1,
          '#ffd070',
          lamp(2.6, 0.05),
          turned(a + Math.PI / 2, Math.PI / 2),
        )
      }
      steps(k, 0, -1.3, 0.1, 2, 0.6, '#9a7448', PLANKS)
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.8, -1.5, -0.2, 0.05, 0.05, 1.0, POLE).put(
          'ball',
          s * 0.8,
          -1.5,
          0.84,
          0.17,
          0.17,
          0.2,
          '#ffd890',
          lamp(5, 0.15),
        )
      }
    },
    {
      most: 1,
      shine: [
        [0.8, -1.7, 0.3, 1.1],
        [-0.8, -1.7, 0.3, 1.1],
      ],
    },
  ),
  thing(
    'Tusk gate',
    'flat',
    1.9,
    2.8,
    1,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('taper', s * 1.2, 0, -0.6, 0.86, 0.86, 1.1, GRANITE[0]!, BLOCKS).put(
          'box',
          s * 1.2,
          0,
          0.44,
          0.66,
          0.66,
          0.1,
          GRANITE[2]!,
          SMOOTH,
        )
        const at = (t: number): [number, number, number] => [
          s * (1.2 + 0.22 * Math.sin(t * 2.6) - 1.05 * t * t),
          0,
          0.5 + 2.05 * t - 0.12 * t * t,
        ]
        for (let i = 0; i < 9; i++) {
          k.bar(
            'cyl',
            at(i / 9),
            at((i + 1.08) / 9),
            0.36 - i * 0.034,
            i === 1 || i === 2 ? '#e8b02e' : TUSK,
            i === 1 || i === 2 ? METAL : [0, 0, 0.4, 0],
          )
        }
        k.put('cyl', s * 1.2, -0.5, -0.3, 0.05, 0.05, 1.1, POLE)
          .put('pot', s * 1.2, -0.5, 0.78, 0.2, 0.2, 0.14, '#8a4a30')
          .put('cone', s * 1.2, -0.5, 0.88, 0.14, 0.14, 0.26, '#ff9a2e', lamp(5, 0.9))
      }
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.3, 0, 2.42], [0, 0, 2.66], 0.03, '#e8b02e')
      }
      k.put('gem', 0, 0, 2.2, 0.3, 0.3, 0.4, '#e8542a', [2, 0.3, 0.15, 0.2]).put(
        'cyl',
        0,
        0,
        2.5,
        0.02,
        0.02,
        0.2,
        '#e8b02e',
      )
    },
    {
      most: 1,
      shine: [
        [1.2, -0.7, 0.3, 1.1],
        [-1.2, -0.7, 0.3, 1.1],
      ],
    },
  ),
  thing(
    'Lion rock',
    'flat',
    3.0,
    3.6,
    1,
    (k) => {
      // The pointed one leans out over the plain. There is a queue to stand on it.
      for (const [x, y, z, w, d, h, a] of [
        [0.7, 0.4, -0.5, 3.2, 2.8, 2.2, 0],
        [1.3, 0.2, 0.6, 2.2, 2.0, 1.9, 1],
        [-0.7, 0.7, -0.5, 2.4, 2.2, 1.5, 2],
        [1.4, 0.7, 1.7, 1.4, 1.3, 1.3, 0.4],
        [-1.6, -0.5, -0.4, 1.3, 1.2, 0.8, 3],
      ] as const) {
        k.put('rock', x, y, z, w, d, h, GRANITE[Math.round(a) % 3]!, MATTE, a)
      }
      k.put('shard', 0.0, 0.1, 1.05, 0.9, 1.3, 2.9, GRANITE[2]!, MATTE, turned(0, 0, -1.28)).put(
        'shard',
        -0.1,
        0.1,
        0.9,
        0.8,
        1.1,
        2.3,
        GRANITE[1]!,
        MATTE,
        turned(0, 0, -1.34),
      )
      // The lion.
      const [x, y, z] = [-2.0, 0.1, 1.86]
      k.put('ball', x + 0.16, y, z + 0.16, 0.5, 0.24, 0.26, '#d9a352')
        .put('ball', x - 0.12, y, z + 0.32, 0.3, 0.38, 0.38, '#8a5426')
        .put('ball', x - 0.2, y, z + 0.32, 0.22, 0.24, 0.24, '#d9a352')
        .put('ball', x - 0.31, y, z + 0.29, 0.1, 0.12, 0.09, '#e8c890')
      for (const s of [-1, 1]) {
        k.put('cyl', x - 0.02, y + s * 0.08, z - 0.12, 0.07, 0.07, 0.26, '#d9a352').put(
          'cyl',
          x + 0.34,
          y + s * 0.08,
          z - 0.12,
          0.08,
          0.08,
          0.22,
          '#d9a352',
        )
      }
      k.bar('cyl', [x + 0.38, y, z + 0.18], [x + 0.6, y, z + 0.08], 0.03, '#d9a352').put(
        'ball',
        x + 0.62,
        y,
        z + 0.08,
        0.08,
        0.08,
        0.08,
        '#8a5426',
      )
      for (const [a, b, s] of [
        [-1.9, 1.2, 0.8],
        [2.2, -1.0, 0.7],
        [0.2, -1.5, 0.9],
      ] as const) {
        k.put('tuft', a, b, -0.05, s, s, 0.6, '#c9a548')
      }
      k.put('leaf', 1.6, 0.9, 2.8, 0.9, 0.9, 0.4, FLAT[0]!)
    },
    { most: 1 },
  ),
]

// ---------------------------------------------------------------- what moves

const safari = () =>
  merge([
    slab(0, 0, 0.1, 0.86, 0.34, 0.86, 0.34, 0.1, WHITE),
    slab(0.3, 0, 0.2, 0.24, 0.3, 0.22, 0.28, 0.07, WHITE),
    ...[-0.32, -0.12, 0.08, 0.26, 0.38].map((x) => slab(x, 0, 0.101, 0.05, 0.346, 0.05, 0.346, 0.098, '#23201c', 0, 0)),
    box(-0.12, 0, 0.18, 0.54, 0.3, 0.04, '#5a4a30'),
    ...[-0.02, -0.18, -0.34].map((x, i) =>
      slab(x, 0, 0.2 + i * 0.03, 0.09, 0.28, 0.04, 0.28, 0.1, '#7f8a4a', 0, -0.03),
    ),
    box(-0.12, 0, 0.47, 0.62, 0.36, 0.018, '#c9b98a'),
    ...[-1, 1].flatMap((s) =>
      [-0.4, -0.12, 0.15].map((x) => pipe(x, s * 0.16, 0.2, x, s * 0.16, 0.47, '#23201c', 0.011)),
    ),
    slab(0.17, 0, 0.23, 0.012, 0.28, 0.012, 0.26, 0.15, '#9fc0c8', 0, -0.03),
    can(0.44, 0.1, 0.16, 0.07, 0.03, 'x', '#17181b', 10),
    box(0.445, 0, 0.1, 0.03, 0.3, 0.05, '#8f969b'),
    ...rider(0.04, 0.07, 0.22, '#c9b98a'),
    ...rider(-0.12, -0.07, 0.26, '#e8542a'),
    ...rider(-0.28, 0.06, 0.29, '#f4ede0'),
    box(-0.2, 0.06, 0.48, 0.2, 0.14, 0.06, '#a98556'),
    ...lamps(0.435, 0.13, 0.21, -0.435),
    ...tires(0.28, 0.165, 0.095, 0.075),
    ...tires(-0.28, 0.165, 0.095, 0.075),
  ])
const matatu = () =>
  merge([
    slab(0, 0, 0.08, 1.06, 0.38, 1.06, 0.38, 0.16, WHITE),
    slab(-0.04, 0, 0.24, 0.96, 0.37, 0.84, 0.32, 0.15, '#121a28', 0.5),
    slab(-0.05, 0, 0.39, 0.86, 0.33, 0.82, 0.3, 0.03, WHITE),
    ...[-1, 1].flatMap((s) => [
      box(0, s * 0.192, 0.15, 1.0, 0.008, 0.05, '#f0c22a'),
      box(0, s * 0.193, 0.1, 1.0, 0.008, 0.03, '#d8502e'),
      box(0.05, s * 0.182, 0.24, 0.035, 0.014, 0.15, WHITE),
      box(-0.24, s * 0.18, 0.24, 0.035, 0.014, 0.15, WHITE),
    ]),
    box(0.46, 0, 0.41, 0.03, 0.26, 0.05, '#f0c22a', 0.6),
    // Everything that would not fit inside.
    slab(-0.3, 0.05, 0.42, 0.3, 0.2, 0.26, 0.16, 0.12, '#a8563a'),
    slab(-0.02, -0.04, 0.42, 0.24, 0.18, 0.2, 0.16, 0.1, '#2f7fb0'),
    can(0.2, 0.06, 0.46, 0.04, 0.24, 'y', '#c9a860', 8),
    orb(-0.02, 0.09, 0.47, 0.12, 0.1, 0.1, '#e8b02e'),
    slab(-0.3, -0.09, 0.42, 0.2, 0.1, 0.18, 0.08, 0.08, '#4f8a4a'),
    ...lamps(0.525, 0.14, 0.13, -0.535),
    ...tires(0.34, 0.175, 0.085, 0.05),
    ...tires(-0.32, 0.175, 0.085, 0.05),
  ])
const oxcart = () =>
  merge([
    // The ox is the engine. Its legs do not move, it has been asked.
    orb(0.27, 0, 0.23, 0.32, 0.16, 0.18, '#8a5a38'),
    orb(0.42, 0, 0.29, 0.12, 0.1, 0.11, '#8a5a38'),
    orb(0.475, 0, 0.265, 0.06, 0.07, 0.06, '#e8d8c0'),
    ...[-1, 1].flatMap((s) => [
      pipe(0.41, s * 0.01, 0.32, 0.41, s * 0.115, 0.355, '#f2ead6', 0.013),
      pipe(0.41, s * 0.105, 0.35, 0.43, s * 0.15, 0.42, '#f2ead6', 0.01),
      pipe(0.36, s * 0.05, 0.18, 0.37, s * 0.05, 0, '#6a4228', 0.02),
      pipe(0.17, s * 0.05, 0.18, 0.16, s * 0.05, 0, '#6a4228', 0.02),
      pipe(-0.05, s * 0.1, 0.16, 0.34, s * 0.09, 0.24, '#7a5a3a', 0.01),
    ]),
    box(0.34, 0, 0.32, 0.03, 0.2, 0.03, '#7a5a3a'),
    box(-0.22, 0, 0.16, 0.42, 0.26, 0.03, '#9a7448'),
    ...[-1, 1].map((s) => box(-0.22, s * 0.125, 0.19, 0.42, 0.015, 0.07, WHITE)),
    box(-0.42, 0, 0.19, 0.015, 0.25, 0.07, WHITE),
    orb(-0.28, 0, 0.25, 0.28, 0.22, 0.2, '#d8b454'),
    ...rider(-0.06, 0, 0.19, '#d8502e', '#7a4a32'),
    ...spoked(-0.24, 0.165, 0.13),
    ...spoked(-0.24, -0.165, 0.13),
    can(-0.24, 0, 0.13, 0.015, 0.33, 'y', '#5a4030', 5),
  ])
const rides: Array<Ride> = [
  {
    name: 'Safari truck',
    as: 'car',
    weight: 4,
    near: safari,
    far: () => farBody(0.86, 0.35, 0.42, 0.06),
    colors: ['#f4ede0', '#f0e8d4'],
  },
  {
    name: 'Matatu',
    as: 'van',
    weight: 4,
    near: matatu,
    far: () => farBody(1.06, 0.38, 0.46),
    colors: ['#d8502e', '#2f7fb0', '#2f8f6a', '#7a4a9a'],
  },
  {
    name: 'Ox cart',
    as: 'car',
    weight: 1,
    near: oxcart,
    far: () =>
      merge([
        orb(0.3, 0, 0.24, 0.4, 0.17, 0.24, '#8a5a38'),
        box(-0.22, 0, 0.1, 0.42, 0.3, 0.14, WHITE),
        orb(-0.26, 0, 0.27, 0.3, 0.22, 0.2, '#d8b454'),
      ]),
    colors: ['#a8563a', '#2f7fb0'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Mokoro',
    half: 0.58,
    v: 0.24,
    turn: 0.45,
    wake: 0.25,
    size: 1,
    each: 24,
    most: 3,
    colors: ['#7a5636', '#8a6240'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.58, 0.02, 0.15, 0.06],
            [-0.3, 0.09, 0.09, -0.04],
            [0.3, 0.09, 0.09, -0.04],
            [0.58, 0.02, 0.17, 0.08],
          ],
          '#a8794c',
          0.02,
          '#5a3e28',
        ),
        ...rider(0.06, 0, 0.05, '#e8e0c8'),
        ...rider(0.24, 0, 0.05, '#e8542a'),
        slab(-0.4, 0, 0.08, 0.07, 0.1, 0.06, 0.12, 0.26, '#2f7fb0'),
        orb(-0.4, 0, 0.4, 0.075, 0.075, 0.09, '#7a4a32'),
        pipe(-0.36, 0.08, 0.28, -0.52, 0.16, -0.1, '#c9a860', 0.01),
        pipe(-0.36, 0.08, 0.28, -0.26, 0.02, 0.66, '#c9a860', 0.01),
      ]),
  },
  {
    name: 'Hippo cruiser',
    half: 0.74,
    v: 0.2,
    turn: 0.35,
    wake: 0.4,
    size: 1,
    each: 70,
    most: 1,
    colors: ['#8f8a94'],
    model: () =>
      merge([
        slab(0, 0, -0.06, 1.2, 0.44, 1.3, 0.5, 0.2, WHITE),
        orb(0.62, 0, 0.12, 0.34, 0.42, 0.28, WHITE),
        orb(0.5, 0, 0.26, 0.28, 0.34, 0.24, WHITE),
        ...[-1, 1].flatMap((s) => [
          orb(0.74, s * 0.09, 0.2, 0.05, 0.05, 0.04, '#4a4450'),
          orb(0.55, s * 0.1, 0.345, 0.07, 0.07, 0.07, '#f4ede0'),
          orb(0.58, s * 0.105, 0.355, 0.03, 0.03, 0.04, '#1c1a18'),
          orb(0.43, s * 0.12, 0.35, 0.08, 0.05, 0.08, '#8f7a84'),
        ]),
        box(-0.16, 0, 0.14, 0.94, 0.42, 0.02, '#9a7448'),
        ...cloth(-0.18, 0, 0.15, 0.86, 0.4, '#e8b02e', 0.36),
        ...rider(0.12, 0.09, 0.16, '#d8502e'),
        ...rider(-0.1, -0.09, 0.16, '#f4ede0'),
        ...rider(-0.34, 0.09, 0.16, '#2f8f6a'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#c9b98a', '#d8502e', '#e8b02e', '#2f7fb0', '#a83a2a', '#f4ede0', '#7f8a4a', '#8a3a5a', '#2f8f6a'],
  hats: [
    {
      name: 'Safari hat',
      share: 0.35,
      colors: ['#b8a46a', '#c9b98a', '#8a7a4a'],
      model: () =>
        merge([
          can(0, 0, 0.366, 0.084, 0.008, 'z', WHITE, 12, 0, 0.078),
          can(0, 0, 0.39, 0.047, 0.044, 'z', WHITE, 10, 0, 0.038),
          can(0, 0, 0.374, 0.049, 0.012, 'z', '#5a4a30', 10),
        ]),
    },
    {
      name: 'Head wrap',
      share: 0.35,
      colors: ['#e8542a', '#2f7fb0', '#e8b02e', '#8a3a8a'],
      model: () =>
        merge([
          orb(-0.008, 0, 0.375, 0.1, 0.096, 0.076, WHITE),
          orb(-0.03, 0, 0.412, 0.07, 0.07, 0.056, WHITE),
          hoop(0, 0, 0.366, 0.045, 0.008, '#f4ede0'),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'savanna', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
