import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three'
import { face } from '../../places/houses'
import {
  BLOCKS,
  type Kit,
  lamp,
  MATTE,
  METAL,
  paint,
  PLANKS,
  RIBS,
  SMOOTH,
  STRAW,
  STRIPES,
  type Style,
} from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ACROSS,
  ALONG,
  around,
  barrel,
  board,
  type Boat,
  type Clothes,
  corners,
  crate,
  door,
  foot,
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
  tip,
  tree,
  turned,
} from './parts'
import { cloth, farBody, glassy, hullOf, lamps, pipe, sailOf, tires, WHITE } from './rolling'

/* Red desert: adobe, turquoise doors, and shade wherever somebody could put some. */

const ADOBE = ['#c8895c', '#b9784c', '#d29a6c', '#c07f58']
const CREAM = '#ead9b8'
const WOOD = '#7d5636'
const TEAL = '#2f8f8a'
const RED = ['#b0603f', '#c47a50', '#9c5238', '#d09468']
const RUG = ['#a8322c', '#d9962e', '#2f6f7a', '#7a2f4a', '#e0c08a']
/** Smooth plaster with no windows, and a roof of the same mud. */
const MUD: Style = face(5, 1, 0.42, 99, 0)

/** Roof beams that stick out at the front. */
const vigas = (k: Kit, w: number, y: number, z: number, n: number, x = 0) =>
  row(n, w * 0.8, (u) => k.put('cyl', x + u, y + 0.05, z, 0.05, 0.05, 0.16, WOOD, MATTE, ACROSS.clone().invert()))
const parapet = (k: Kit, x: number, y: number, z: number, w: number, d: number, c: string) => {
  for (const s of [-1, 1]) {
    k.put('box', x, y + s * (d / 2 - 0.03), z - 0.02, w, 0.07, 0.1, c, SMOOTH).put(
      'box',
      x + s * (w / 2 - 0.03),
      y,
      z - 0.02,
      0.07,
      d,
      0.1,
      c,
      SMOOTH,
    )
  }
}
/** A mud box: walls, roof edge, beams. */
const mud = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, c: string, beams = true) => {
  k.put('house', x, y, z, w, d, h, c, MUD)
  parapet(k, x, y, z + h, w, d, c)
  if (beams) {
    vigas(k, w, y - d / 2, z + h - 0.1, Math.max(2, Math.round(w / 0.2)), x)
  }
}
const rug = (k: Kit, x: number, y: number, z: number, w: number, d: number, i: number, turn = 0) =>
  k
    .put('box', x, y, z, w, d, 0.012, RUG[i % 5]!, SMOOTH, turn)
    .put('box', x, y, z + 0.004, w * 0.78, d * 0.66, 0.012, RUG[(i + 1) % 5]!, STRIPES, turn)
    .put('box', x, y, z + 0.008, w * 0.4, d * 0.3, 0.012, RUG[(i + 4) % 5]!, SMOOTH, turn)
const jar = (k: Kit, x: number, y: number, z: number, s: number, c = '#a8623c') =>
  k.put('pot', x, y, z, s, s, s * 1.25, c)

const trees = [
  tree('Saguaro', 0.36, 1.75, 5, (k, rng) => {
    const h = rng.range(1.25, 1.75)
    k.plant('saguaro', 0, 0, -0.04, h, rng.pick(['#5a7a48', '#668552', '#527246']), {
      bark: rng.pick(['#5f8450', '#6b8e58', '#567a4c']),
      wide: 1.1,
    })
    if (rng.chance(0.6)) {
      k.put('bloom', 0, 0, h - 0.07, 0.15, 0.15, 0.08, '#f6efe0')
    }
  }),
  tree('Date palm', 0.92, 2.1, 4, (k, rng) => {
    k.plant('palm', 0, 0, -0.03, rng.range(1.8, 2.1), rng.pick(['#6f8a45', '#7c9450', '#64803f']), {
      second: '#a98d58',
      bark: '#8a7050',
    })
  }),
  tree('Joshua tree', 0.64, 1.55, 3, (k, rng) => {
    k.plant('joshua', 0, 0, -0.03, rng.range(1.3, 1.55), rng.pick(['#7c9450', '#869a5c']), {
      second: '#a3965e',
      bark: '#8a7050',
    })
  }),
  tree('Bleached snag', 0.62, 1.3, 1, (k) => {
    k.plant('bare', 0, 0, -0.03, 1.3, '#cfc0a6', { bark: '#d9ccb4' }).put(
      'rock',
      0.2,
      0.1,
      -0.08,
      0.22,
      0.18,
      0.18,
      RED[1]!,
    )
  }),
  tree('Palo verde', 0.64, 1.25, 2, (k, rng) => {
    k.plant('fever', 0, 0, -0.03, 1.25, rng.pick(['#b9b04a', '#a8ac4c']), { second: '#f0d24a', bark: '#8a9a4c' }).plant(
      'azalea',
      0,
      0,
      0.66,
      0.5,
      '#b9b04a',
      { second: '#f0d24a', wide: 1.1 },
    )
  }),
]

const plants = [
  thing('Prickly pear', 'slope', 0.32, 0.6, 4, (k, rng) => {
    const c = rng.pick(['#6a9458', '#769c60', '#5e8a55'])
    for (const [x, y, z, a, l] of [
      [0, 0, 0.12, 0.2, 0.05],
      [0.12, 0.03, 0.26, 0.5, 0.55],
      [-0.12, 0.02, 0.28, -0.4, -0.5],
      [0.01, 0, 0.38, 0.2, 0.1],
      [-0.2, 0.02, 0.45, 0.3, -0.25],
      [0.22, 0.05, 0.46, 0.7, 0.2],
    ] as const) {
      k.put('ball', x, y, z, 0.2, 0.075, 0.26, c, MATTE, turned(a, 0, l))
    }
    for (const [x, y, z] of [
      [0.05, 0, 0.51],
      [-0.02, 0.01, 0.51],
      [-0.25, 0.02, 0.57],
      [0.25, 0.05, 0.59],
      [-0.19, 0.02, 0.58],
    ] as const) {
      k.put('pot', x, y, z - 0.02, 0.045, 0.045, 0.07, '#c83a5a')
    }
    k.put('cyl', 0, 0, -0.1, 0.1, 0.06, 0.14, c)
  }),
  thing('Agave', 'slope', 0.46, 0.44, 3, (k, rng) => {
    k.plant('agave', 0, 0, -0.06, 0.46, rng.pick(['#8aa892', '#94b09c']))
    if (rng.chance(0.6)) {
      k.plant('agave', 0.27, 0.14, -0.05, 0.22, '#9ab8a0', { turn: 1 })
    }
  }),
  thing(
    'Century plant in bloom',
    'slope',
    0.34,
    1.2,
    1,
    (k) => {
      k.plant('agave', 0, 0, -0.06, 0.42, '#7f9f8c')
        .put('cyl', 0, 0, -0.12, 0.04, 0.04, 1.24, '#8a7a4a')
        .plant('azalea', 0, 0, 1.04, 0.13, '#b9a04a', { second: '#e8c04a' })
      for (const [z, a, r] of [
        [0.72, 0, 0.17],
        [0.84, 2.1, 0.15],
        [0.95, 4.2, 0.12],
        [1.05, 1, 0.08],
      ] as const) {
        k.bar('cyl', [0, 0, z - 0.06], [Math.cos(a) * r, Math.sin(a) * r, z], 0.014, '#8a7a4a').plant(
          'azalea',
          Math.cos(a) * r,
          Math.sin(a) * r,
          z - 0.03,
          0.09,
          '#b9a04a',
          { second: '#e8c04a', wide: 1.1, turn: a },
        )
      }
    },
    { most: 4 },
  ),
  thing('Ocotillo', 'slope', 0.38, 0.95, 2, (k, rng) => {
    around(8, 0.3, (x, y, _, i) => {
      const z = rng.range(0.7, 0.92)
      k.bar('cyl', [x * 0.12, y * 0.12, -0.08], [x, y, z], 0.026, '#7a8a4c').put(
        'cone',
        x * 1.04,
        y * 1.04,
        z - 0.03,
        0.05,
        0.05,
        0.13,
        i % 3 !== 0 ? '#e2452f' : '#f0683a',
      )
    })
  }),
  thing('Tumbleweed', 'slope', 0.17, 0.32, 2, (k) => {
    for (const [a, l] of [
      [0, 0.3],
      [2, 1.2],
      [4, 1.9],
      [1, 2.5],
      [3, 1.5],
    ] as const) {
      k.put('ring', 0, 0, 0.15, 0.33 - l * 0.012, 0.33 - l * 0.012, 0.014, '#b59a66', MATTE, turned(a, l))
    }
    for (const a of [0.5, 2.6, 4.7]) {
      k.put('bough', 0, 0, 0.13, 0.27, 0.27, 0.18, '#a88f5e', MATTE, turned(a, a))
    }
    k.put('cyl', 0, 0, -0.1, 0.03, 0.03, 0.14, '#a88f5e')
  }),
  thing('Organ pipe', 'slope', 0.32, 0.9, 2, (k, rng) =>
    around(9, 0.17, (x, y, _, i) => {
      const [h, s] = [rng.range(0.5, 0.88), i % 3 !== 0 ? 1 : 0.4]
      k.put('cyl', x * s, y * s, -0.12, 0.1, 0.1, h + 0.07, '#5d8a5c', RIBS).put(
        'ball',
        x * s,
        y * s,
        h - 0.05,
        0.099,
        0.099,
        0.11,
        '#5d8a5c',
      )
    }),
  ),
  thing('Barrel cacti', 'slope', 0.31, 0.3, 2, (k, rng) => {
    for (const [x, y, s] of [
      [0, 0, 0.27],
      [0.22, 0.08, 0.18],
      [-0.12, 0.2, 0.15],
    ] as const) {
      k.put('pumpkin', x, y, -0.08, s, s, s * 1.25, '#5f8a4c').put(
        'bloom',
        x,
        y,
        s * 0.72,
        s * 0.56,
        s * 0.56,
        s * 0.36,
        rng.pick(['#e0567c', '#f0b440', '#e8743c']),
      )
    }
  }),
]

const rocks = [
  thing(
    'Hoodoo',
    'slope',
    0.46,
    2.1,
    2,
    (k, rng) => {
      let z = -0.2
      for (const [i, w] of [0.82, 0.66, 0.56, 0.62, 0.44, 0.5].entries()) {
        k.put('rock', rng.range(-0.03, 0.03), rng.range(-0.03, 0.03), z, w, w * 0.94, 0.5, RED[i % 4]!, MATTE, i)
        z += 0.31
      }
      k.put('rock', 0, 0, z - 0.02, 0.8, 0.7, 0.42, '#8a4632')
    },
    { most: 6 },
  ),
  thing(
    'Balanced rock',
    'slope',
    0.55,
    1.35,
    1,
    (k) => {
      k.put('rock', 0, 0, -0.2, 1.0, 0.9, 0.42, RED[2]!)
        .put('rock', 0.03, 0, 0.12, 0.36, 0.34, 0.42, RED[0]!, MATTE, 1)
        .put('rock', 0, 0.02, 0.44, 0.92, 0.74, 0.86, RED[1]!, MATTE, 2)
    },
    { most: 2 },
  ),
  thing(
    'Mushroom rock',
    'slope',
    0.6,
    0.95,
    1,
    (k) => {
      k.put('heap', 0, 0, -0.08, 1.0, 1.0, 0.22, '#cf9a68')
        .put('cyl', 0, 0, 0, 0.36, 0.34, 0.6, RED[1]!)
        .put('rock', 0, 0, 0.4, 1.16, 1.02, 0.34, RED[3]!)
        .put('rock', 0.05, 0, 0.56, 0.96, 0.86, 0.34, RED[0]!, MATTE, 1.3)
    },
    { most: 3 },
  ),
  thing('Sandstone shelves', 'slope', 0.72, 0.5, 4, (k, rng) => {
    for (let i = 0; i < 4; i++) {
      k.put(
        'rock',
        i * 0.05 - 0.06,
        rng.range(-0.04, 0.04),
        -0.2 + i * 0.13,
        1.36 - i * 0.24,
        0.96 - i * 0.16,
        0.3,
        RED[(i * 3 + 1) % 4]!,
        MATTE,
        i * 0.2,
      )
    }
  }),
  thing(
    'Rock window',
    'slope',
    1.1,
    1.55,
    1,
    (k) => {
      k.put('arch', 0, 0, -0.2, 1.7, 0.5, 1.6, RED[0]!)
        .put('rock', -0.8, 0, -0.25, 0.84, 0.8, 1.5, RED[2]!)
        .put('rock', 0.82, 0.02, -0.25, 0.8, 0.84, 1.36, RED[1]!, MATTE, 1)
      k.put('rock', -0.1, 0, 1.1, 1.8, 0.68, 0.5, RED[3]!).put('rock', 0.5, -0.5, -0.12, 0.4, 0.34, 0.3, RED[1]!)
    },
    { most: 1 },
  ),
  thing(
    'Old skull',
    'slope',
    0.32,
    0.3,
    1,
    (k) => {
      k.put('ball', 0, 0.02, 0.17, 0.2, 0.17, 0.17, '#efe6d2').put('taper', 0, -0.12, 0.02, 0.12, 0.2, 0.1, '#efe6d2')
      for (const s of [-1, 1]) {
        k.put('horn', s * 0.17, 0.04, 0.1, 0.32, 0.4, 0.17, '#d9ccae', MATTE, s > 0 ? 0 : Math.PI).put(
          'ball',
          s * 0.055,
          -0.05,
          0.18,
          0.055,
          0.05,
          0.05,
          '#3a2a20',
        )
      }
      k.put('heap', 0, 0, -0.08, 0.5, 0.46, 0.13, '#cf9a68')
    },
    { most: 1 },
  ),
]

const props = [
  thing('Mud wall', 'flat', 0.62, 0.4, 5, (k, rng) => {
    const c = rng.pick(ADOBE)
    k.put('box', 0, 0, -0.3, 1.2, 0.12, 0.62, c, SMOOTH).put('box', 0, 0, 0.31, 1.24, 0.15, 0.05, c, SMOOTH)
    for (const x of [-0.58, 0.58]) {
      k.put('box', x, 0, -0.3, 0.16, 0.18, 0.72, c, SMOOTH)
    }
  }),
  thing(
    'Oil lamp',
    'flat',
    0.14,
    0.85,
    4,
    (k) => {
      k.put('cyl', 0, 0, -0.2, 0.05, 0.05, 0.98, WOOD).bar('cyl', [0, 0, 0.76], [0.13, 0, 0.8], 0.03, WOOD)
      lantern(k, 0.13, 0, 0.58, 0.075, '#ffc46a', '#a8743a', 6)
    },
    { shine: [[0.13, 0, 0, 1]] },
  ),
  thing('Water jars', 'flat', 0.3, 0.34, 3, (k) => {
    jar(k, 0, 0, -0.04, 0.27)
    jar(k, 0.21, -0.08, -0.04, 0.19, '#c07a4a')
    jar(k, -0.19, -0.05, -0.04, 0.22, '#8a4a30')
    k.put('cyl', 0, 0, 0.285, 0.13, 0.13, 0.03, WOOD).put('cyl', 0, -0.03, -0.15, 0.56, 0.36, 0.155, '#b98a60')
  }),
  thing('Shade', 'flat', 0.72, 0.82, 3, (k, rng) => {
    const c = rng.pick(['#e6d3a8', '#c9563c', '#2f8f8a', '#d9962e'])
    corners(1.1, 0.9, (x, y) => post(k, x, y, -0.25, y > 0 ? 0.8 : 0.62, 0.035, WOOD))
    k.put('sag', 0, 0, 0.55, 1.14, 0.94, 0.18, c, MATTE, turned(0, 0.17))
    rug(k, 0, 0, 0.005, 0.7, 0.5, 0)
    for (const s of [-1, 1]) {
      k.put('ball', s * 0.24, 0.12, 0.05, 0.17, 0.12, 0.1, RUG[s + 2]!)
    }
  }),
  thing(
    'Spice stall',
    'flat',
    0.66,
    0.92,
    2,
    (k) => {
      legs(k, 1, 0.56, 0.72, 0.035, WOOD)
      k.put('box', 0, 0, 0.18, 1.04, 0.6, 0.05, WOOD, PLANKS)
        .put('box', 0, -0.26, -0.1, 1.0, 0.03, 0.3, '#a8322c', STRIPES)
        .put('wedge', 0, -0.04, 0.7, 1.2, 0.86, 0.2, '#d9962e', STRIPES)
      ;['#e2b32a', '#c8452a', '#8a3a24', '#6f8a3a', '#e8dcc0'].forEach((c, i) =>
        k
          .put('cyl', -0.4 + i * 0.2, -0.1, 0.23, 0.17, 0.17, 0.05, '#9a7048')
          .put('cone', -0.4 + i * 0.2, -0.1, 0.27, 0.15, 0.15, 0.13, c),
      )
      for (let i = 0; i < 4; i++) {
        k.put('pumpkin', -0.33 + i * 0.22, 0.14, 0.22, 0.13, 0.13, 0.12, i % 2 !== 0 ? '#5f8f45' : '#d8702f')
      }
    },
    { most: 4 },
  ),
  thing(
    'Rug seller',
    'flat',
    0.66,
    0.72,
    1,
    (k) => {
      for (const x of [-0.55, 0, 0.55]) {
        post(k, x, 0.1, -0.25, 0.7, 0.035, WOOD)
      }
      k.bar('cyl', [-0.6, 0.1, 0.68], [0.6, 0.1, 0.68], 0.03, WOOD)
      for (const [i, x] of [-0.36, 0.02, 0.38].entries()) {
        k.put('box', x, 0.07, 0.16, 0.3, 0.02, 0.52, RUG[i]!, SMOOTH).put(
          'box',
          x,
          0.06,
          0.22,
          0.22,
          0.02,
          0.4,
          RUG[(i + 3) % 5]!,
          STRIPES,
        )
      }
      for (let i = 0; i < 4; i++) {
        k.put(
          'cyl',
          -0.42 + i * 0.13 + (i > 2 ? -0.32 : 0),
          -0.34,
          0.06 + (i > 2 ? 0.1 : 0),
          0.12,
          0.12,
          0.52,
          RUG[(i + 1) % 5]!,
          STRIPES,
          ALONG,
        )
      }
      rug(k, 0.28, -0.32, 0.004, 0.44, 0.36, 2)
    },
    { most: 2 },
  ),
  thing(
    'Village well',
    'flat',
    0.46,
    1,
    2,
    (k) => {
      k.put('tube', 0, 0, -0.35, 0.62, 0.62, 0.6, '#c49a70', BLOCKS)
        .put('tube', 0, 0, 0.25, 0.46, 0.46, 0.01, '#1f4a52', [0, 0, 0.15, 0])
        .put('tube', 0, 0, 0.23, 0.68, 0.68, 0.045, '#d9b48a')
      for (const s of [-1, 1]) {
        post(k, s * 0.31, 0, 0, 0.8, 0.05, WOOD)
      }
      k.bar('cyl', [-0.36, 0, 0.66], [0.4, 0, 0.66], 0.055, '#9a7048')
        .put('roof', 0, 0, 0.8, 0.86, 0.6, 0.2, '#b0603f')
        .put('cyl', 0, 0, 0.46, 0.012, 0.012, 0.2, '#d9c8a0')
        .put('cyl', 0, 0, 0.36, 0.12, 0.12, 0.12, WOOD, PLANKS)
    },
    { most: 1 },
  ),
  thing(
    'Nomad tent',
    'flat',
    1.0,
    0.85,
    2,
    (k) => {
      k.put('taper', 0, 0.02, -0.12, 1.4, 1.04, 0.72, '#4a3a34', STRIPES)
        .put('spire', 0, 0.02, 0.58, 0.98, 0.72, 0.18, '#4a3a34')
        .put('box', 0, -0.48, 0, 0.42, 0.06, 0.42, '#1f1814', [0.6, 0, 0.8, 0])
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.5, -0.4, 0.55], [s * 0.86, -0.72, -0.05], 0.012, '#d9c8a0')
          .put('box', s * 0.25, -0.5, 0, 0.1, 0.08, 0.44, '#a8322c', STRIPES)
          .bar('box', [s * 0.5, 0.4, 0.55], [s * 0.86, 0.62, -0.05], 0.012, '#d9c8a0')
      }
      rug(k, 0, -0.68, 0.004, 0.5, 0.36, 3)
      post(k, 0, 0, 0.6, 0.85, 0.03, WOOD)
    },
    { shine: [[0, -0.6, 0.2, 0.7]], most: 5 },
  ),
  thing(
    'Milepost',
    'flat',
    0.26,
    0.66,
    1,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.05, 0.05, 0.8, WOOD)
      board(k, 0.05, -0.02, 0.46, 0.42, 0.14, '#c9a06a', '#4a2f1c', 0.12)
      board(k, -0.04, -0.03, 0.28, 0.36, 0.12, '#b98a54', '#4a2f1c', -0.2)
      k.put('rock', 0.06, 0.03, -0.06, 0.2, 0.18, 0.14, RED[1]!)
    },
    { most: 3 },
  ),
  thing('Camel saddle rack', 'flat', 0.36, 0.5, 1, (k) => {
    for (const s of [-1, 1]) {
      k.bar('cyl', [s * 0.28, -0.1, -0.1], [s * 0.28, 0.02, 0.34], 0.03, WOOD).bar(
        'cyl',
        [s * 0.28, 0.14, -0.1],
        [s * 0.28, 0.02, 0.34],
        0.03,
        WOOD,
      )
    }
    k.put('cyl', -0.3, 0.02, 0.33, 0.05, 0.05, 0.6, WOOD, MATTE, ALONG).put(
      'vault',
      0,
      0.02,
      0.24,
      0.34,
      0.3,
      0.16,
      '#a8322c',
      STRIPES,
    )
    for (const s of [-1, 1]) {
      k.put('horn', s * 0.13, 0.02, 0.36, 0.1, 0.2, 0.14, WOOD, MATTE, s > 0 ? 0 : Math.PI)
    }
  }),
]

const houses = [
  lot(
    'Adobe house',
    1.15,
    0.95,
    0.68,
    5,
    (k, rng) => {
      const c = rng.pick(ADOBE)
      foot(k, 1.1, 0.88, '#a8704a', 0.03, SMOOTH)
      mud(k, 0, 0.04, 0, 1.06, 0.76, 0.52, c)
      door(k, -0.2, -0.34, 0.03, TEAL, 0.19, 0.33)
      pane(k, 0.22, -0.34, 0.2, 0.15, 0.15, TEAL)
      k.put('box', 0.3, 0.2, 0.5, 0.3, 0.26, 0.16, c, SMOOTH)
      k.bar('cyl', [0.62, -0.32, -0.1], [0.56, -0.2, 0.66], 0.025, WOOD).bar(
        'cyl',
        [0.62, -0.2, -0.1],
        [0.56, -0.08, 0.66],
        0.025,
        WOOD,
      )
      for (let i = 0; i < 5; i++) {
        k.bar(
          'cyl',
          [0.61 - i * 0.01, -0.31 + i * 0.02, 0.08 + i * 0.12],
          [0.61 - i * 0.01, -0.19 + i * 0.02, 0.08 + i * 0.12],
          0.02,
          WOOD,
        )
      }
      jar(k, -0.42, -0.42, -0.02, 0.15)
    },
    { shine: [[0, -0.6, 0.2, 0.6]] },
  ),
  lot('Pueblo', 1.6, 1.3, 1.52, 3, (k, rng) => {
    const c = rng.pick(ADOBE)
    foot(k, 1.52, 1.2, '#a8704a', 0.03, SMOOTH)
    mud(k, 0, 0.05, 0, 1.46, 1.02, 0.48, c)
    mud(k, 0.16, 0.18, 0.48, 1.06, 0.72, 0.46, c)
    mud(k, -0.06, 0.28, 0.94, 0.56, 0.5, 0.42, c)
    door(k, 0.32, -0.46, 0.02, TEAL)
    door(k, -0.12, -0.18, 0.5, '#b5482e')
    pane(k, -0.3, -0.46, 0.18, 0.15, 0.15, TEAL)
    pane(k, 0.36, -0.18, 0.66, 0.14, 0.14, TEAL)
    pane(k, -0.06, 0.03, 1.1, 0.13, 0.14, TEAL)
    pane(k, 0.69, 0.2, 0.66, 0.14, 0.14, TEAL, 1)
    for (const [x, y0, y1, z] of [
      [-0.52, -0.66, -0.4, 0],
      [0.5, -0.36, -0.14, 0.48],
    ] as const) {
      for (const s of [-0.05, 0.05]) {
        k.bar('cyl', [x + s, y0, z - 0.08], [x + s, y1, z + 0.62], 0.022, WOOD)
      }
      for (let i = 0; i < 5; i++) {
        k.put('box', x, y0 + (y1 - y0) * (0.2 + i * 0.16), z + 0.06 + i * 0.112, 0.12, 0.02, 0.018, WOOD)
      }
    }
    rope(k, [-0.6, -0.42, 0.9], [-0.3, -0.16, 0.98], 0.05, 0.01, '#d9c8a0', 4, (x, y, z, i) =>
      k.put('box', x, y, z - 0.12, 0.09, 0.012, 0.12, RUG[i]!, SMOOTH),
    )
  }),
  lot('Dome house', 1.15, 1.15, 1.02, 3, (k, rng) => {
    const c = rng.pick(['#e4cfa8', '#dcbf94', '#d29a6c'])
    foot(k, 1.06, 1.06, '#a8704a', 0.03, SMOOTH)
    k.put('house', 0, 0.02, 0, 1.0, 0.96, 0.5, c, MUD)
      .put('tube', 0, 0.02, 0.48, 0.86, 0.86, 0.07, c, SMOOTH)
      .put('dome', 0, 0.02, 0.54, 0.84, 0.84, 0.8, c, SMOOTH)
      .put('pot', 0, 0.02, 0.92, 0.08, 0.08, 0.13, '#c8943c', METAL)
    k.put('arch', 0, -0.48, 0, 0.5, 0.1, 0.46, CREAM, SMOOTH).put('box', 0, -0.45, 0, 0.32, 0.04, 0.32, TEAL, PLANKS)
    for (const s of [-1, 1]) {
      pane(k, s * 0.35, -0.46, 0.2, 0.1, 0.15, CREAM)
    }
    corners(0.98, 0.94, (x, y) => k.put('onion', x * 0.94, y * 0.94 + 0.02, 0.49, 0.1, 0.1, 0.13, c))
  }),
  lot('Wind catcher', 1.3, 1.05, 1.95, 2, (k, rng) => {
    const c = rng.pick(['#d9ab78', '#e0bc8c'])
    foot(k, 1.24, 0.98, '#a8704a', 0.03, SMOOTH)
    mud(k, 0, 0.04, 0, 1.2, 0.86, 0.78, c)
    k.put('box', 0.32, 0.2, 0.76, 0.36, 0.36, 0.92, c, SMOOTH).put('box', 0.32, 0.2, 1.66, 0.44, 0.44, 0.05, c, SMOOTH)
    for (const [a, b] of [
      [1, 0],
      [0, 1],
    ] as const) {
      for (const s of [-1, 1]) {
        for (const e of [-0.1, 0, 0.1]) {
          k.put(
            'box',
            0.32 + a * s * 0.18 + b * e,
            0.2 + b * s * 0.18 + a * e,
            1.18,
            0.05,
            0.05,
            0.42,
            '#4a3022',
            SMOOTH,
          )
        }
      }
    }
    corners(0.38, 0.38, (x, y) => k.put('spire', 0.32 + x, 0.2 + y, 1.7, 0.1, 0.1, 0.2, c, SMOOTH))
    k.put('arch', -0.24, -0.41, 0, 0.44, 0.08, 0.54, CREAM, SMOOTH).put(
      'box',
      -0.24,
      -0.39,
      0,
      0.3,
      0.04,
      0.4,
      TEAL,
      PLANKS,
    )
    pane(k, 0.28, -0.39, 0.16, 0.2, 0.32, CREAM)
    for (const x of [-0.3, 0]) {
      pane(k, x, -0.39, 0.58, 0.1, 0.1, CREAM)
    }
  }),
  lot(
    'Trading post',
    1.7,
    1.3,
    1.12,
    2,
    (k, rng) => {
      const c = rng.pick(ADOBE)
      foot(k, 1.64, 1.2, WOOD, 0.06, PLANKS)
      mud(k, 0, 0.18, 0.05, 1.56, 0.78, 0.66, c, false)
      k.put('box', 0, -0.2, 0.66, 1.2, 0.08, 0.36, '#9a6a40', PLANKS)
      board(k, 0, -0.25, 0.72, 1.1, 0.24, '#e6cf9a', '#8a2f22')
      row(4, 1.46, (x) => post(k, x, -0.54, 0, 0.56, 0.05, WOOD))
      k.put('wedge', 0, -0.38, 0.52, 1.66, 0.46, 0.13, '#a07a50', PLANKS)
      door(k, 0, -0.2, 0.06, TEAL, 0.22, 0.38)
      for (const s of [-1, 1]) {
        pane(k, s * 0.44, -0.2, 0.2, 0.32, 0.22, '#e9dcc0')
      }
      barrel(k, 0.6, -0.42, 0.05, 0.15)
      crate(k, -0.62, -0.4, 0.05, 0.2)
      crate(k, -0.6, -0.42, 0.21, 0.15, '#c9a06a', 0.4)
      jar(k, 0.38, -0.4, 0.05, 0.14)
    },
    { most: 2, shine: [[0, -0.6, 0.3, 0.9]] },
  ),
  lot(
    'The Dry Run',
    1.7,
    1.3,
    1.5,
    1,
    (k) => {
      // The saloon. They serve air blast.
      foot(k, 1.64, 1.24, WOOD, 0.06, PLANKS)
      k.put('house', 0, 0.18, 0.05, 1.5, 0.8, 0.84, '#b98a5c', face(0, 6, 0.42, 0.36, 0.95)).put(
        'roof',
        0,
        0.18,
        0.88,
        1.5,
        0.9,
        0.3,
        '#8a5a3c',
      )
      k.put('box', 0, -0.24, 0.6, 1.56, 0.06, 0.62, '#c99a64', PLANKS)
        .put('box', 0, -0.24, 1.2, 1.0, 0.06, 0.24, '#c99a64', PLANKS)
        .put('box', 0, -0.25, 1.43, 1.06, 0.1, 0.04, '#7a4a30')
        .put('box', 0, -0.25, 1.21, 1.62, 0.1, 0.04, '#7a4a30')
      board(k, 0, -0.29, 0.86, 1.3, 0.26, '#7a2f24', '#f0d890')
      row(4, 1.46, (x) => post(k, x, -0.56, 0, 0.6, 0.05, '#e0cda4'))
      k.put('box', 0, -0.4, 0.58, 1.6, 0.42, 0.04, '#8a5a3c', PLANKS)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.08, -0.26, 0.16, 0.14, 0.03, 0.24, '#d0a468', PLANKS)
        k.put('box', s * 0.56, -0.56, 0.05, 0.4, 0.03, 0.03, '#e0cda4').put(
          'box',
          s * 0.56,
          -0.56,
          0.2,
          0.4,
          0.03,
          0.03,
          '#e0cda4',
        )
      }
      k.put('box', 0, -0.24, 0.06, 0.32, 0.03, 0.42, '#ffc878', lamp(1.6, 0.02))
      barrel(k, -0.4, -0.42, 0.05, 0.16)
      // On the roof, a very large cutter, dry.
      k.put('flute', 0.5, 0.2, 0.96, 0.16, 0.16, 0.42, '#c9ccd0', METAL, tip(0.4, 0.3))
    },
    { most: 1, shine: [[0, -0.7, 0.3, 1]] },
  ),
  lot(
    'Mission',
    1.6,
    1.7,
    1.85,
    1,
    (k) => {
      const c = '#f0e2c6'
      foot(k, 1.5, 1.62, '#c9a47a', 0.05)
      k.put('house', 0.1, 0.14, 0.03, 0.96, 1.3, 0.86, c, face(3, 1, 0.82, 0.42, 0.6)).put(
        'vault',
        0.1,
        0.16,
        0.86,
        1.24,
        0.94,
        0.3,
        '#b0603f',
        RIBS,
        Math.PI / 2,
      )
      k.put('box', 0.1, -0.55, 0, 1.12, 0.1, 1.06, c, SMOOTH)
        .put('box', 0.1, -0.55, 1.04, 0.72, 0.1, 0.24, c, SMOOTH)
        .put('vault', 0.1, -0.55, 1.26, 0.1, 0.46, 0.22, c, SMOOTH, Math.PI / 2)
      k.put('arch', 0.1, -0.61, 0.04, 0.42, 0.06, 0.52, '#d8b48a', SMOOTH)
        .put('box', 0.1, -0.6, 0.04, 0.27, 0.04, 0.36, WOOD, PLANKS)
        .put('cyl', 0.1, -0.6, 0.86, 0.24, 0.24, 0.03, TEAL, lamp(1.4), ACROSS)
      // The bell tower.
      k.put('box', -0.55, -0.42, 0, 0.42, 0.42, 1.1, c, SMOOTH)
        .put('box', -0.55, -0.42, 1.1, 0.5, 0.5, 0.05, '#d8b48a', SMOOTH)
        .put('arch', -0.55, -0.42, 1.14, 0.38, 0.38, 0.4, c, SMOOTH)
        .put('box', -0.55, -0.42, 1.53, 0.46, 0.46, 0.04, '#d8b48a', SMOOTH)
        .put('dome', -0.55, -0.42, 1.56, 0.38, 0.38, 0.36, TEAL, SMOOTH)
        .put('box', -0.55, -0.42, 1.74, 0.02, 0.02, 0.14, '#5a4028')
        .put('box', -0.55, -0.42, 1.81, 0.08, 0.02, 0.02, '#5a4028')
        .put('cap', -0.55, -0.42, 1.2, 0.16, 0.16, 0.16, '#c8943c', METAL)
      steps(k, 0.1, -0.68, 0.05, 1, 0.5, '#d8b48a')
    },
    { most: 1 },
  ),
  lot(
    'Caravan inn',
    2.2,
    1.9,
    1.02,
    1,
    (k, rng) => {
      const c = rng.pick(['#d9ab78', '#d0966a'])
      foot(k, 2.1, 1.8, '#b98a60', 0.03, SMOOTH)
      // Four wings round a yard with a pool and a palm.
      mud(k, 0, 0.68, 0, 2.06, 0.42, 0.56, c, false)
      for (const s of [-1, 1]) {
        mud(k, s * 0.83, 0, 0, 0.4, 1.5, 0.56, c, false)
      }
      for (const s of [-1, 1]) {
        mud(k, s * 0.66, -0.68, 0, 0.72, 0.4, 0.56, c)
        for (const u of [-0.17, 0.17]) {
          pane(k, s * 0.66 + u, -0.88, 0.2, 0.12, 0.18, CREAM)
        }
      }
      k.put('arch', 0, -0.72, 0, 0.72, 0.5, 0.94, CREAM, SMOOTH)
      row(5, 0.62, (x) => k.put('box', x, -0.72, 0.93, 0.08, 0.5, 0.09, CREAM, SMOOTH))
      k.put('box', 0, 0.05, 0.02, 0.5, 0.42, 0.06, '#c9a47a', BLOCKS)
        .put('box', 0, 0.05, 0.03, 0.4, 0.32, 0.055, '#2f8fa0', [0.1, 0, 0.1, 0])
        .put('cyl', 0.36, 0.3, 0, 0.08, 0.08, 0.72, '#86694a', STRAW)
        .put('palm', 0.36, 0.3, 0.26, 0.9, 0.9, 0.64, '#6f8a45')
      row(5, 1.1, (x) => k.put('arch', x, 0.46, 0.02, 0.26, 0.04, 0.42, CREAM, SMOOTH))
    },
    {
      most: 1,
      shine: [
        [0, -1.1, 0.2, 1],
        [0, 0, 0.3, 0.8],
      ],
    },
  ),
]

const wonders = [
  thing(
    'The Great Carbide Pyramid',
    'flat',
    4.4,
    4.7,
    1,
    (k) => {
      const n = 11
      k.put('box', 0, 0, -0.7, 6.2, 6.2, 0.78, '#c49a6c', BLOCKS)
      for (let i = 0; i < n; i++) {
        const w = 5.8 * (1 - i / (n + 1.6))
        k.put('box', 0, 0, 0.06 + i * 0.34, w, w, 0.36, i % 2 !== 0 ? '#d6ac7a' : '#cb9e6c', BLOCKS)
      }
      // The capstone is an insert, and it is not indexed.
      k.put('taper', 0, 0, 3.76, 1.0, 1.0, 0.4, '#d6ac7a', BLOCKS).put(
        'spire',
        0,
        0,
        4.1,
        0.72,
        0.72,
        0.62,
        '#e8b83a',
        [0.5, 0.05, 0.25, 0.9],
      )
      // Stairs up the front, a door at the bottom, and two torches.
      for (let i = 0; i < 27; i++) {
        k.put('box', 0, -3.14 + i * 0.093, -0.2, 0.74, 0.13, 0.24 + (i + 1) * 0.1375, '#e2c190', SMOOTH)
      }
      k.put('box', 0, -0.72, 3.6, 0.5, 0.5, 0.36, '#d6ac7a', BLOCKS).put(
        'box',
        0,
        -0.98,
        3.66,
        0.2,
        0.02,
        0.24,
        '#2a1a10',
      )
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.45, -3.3, -0.1], [s * 0.45, -0.8, 3.6], 0.17, '#b98a5c', BLOCKS)
          .put('taper', s * 0.72, -3.5, -0.4, 0.4, 0.4, 1.7, '#d6ac7a', BLOCKS)
          .put('spire', s * 0.72, -3.5, 1.28, 0.3, 0.3, 0.24, '#e8b83a', METAL)
        k.put('cyl', s * 1.5, -3.2, -0.3, 0.12, 0.12, 0.7, WOOD)
          .put('pot', s * 1.5, -3.2, 0.38, 0.3, 0.3, 0.22, '#8a4a30')
          .put('cone', s * 1.5, -3.2, 0.56, 0.2, 0.2, 0.34, '#ff9a2e', lamp(5, 0.9))
      }
    },
    {
      most: 1,
      shine: [
        [1.5, -3.2, 0.4, 1.2],
        [-1.5, -3.2, 0.4, 1.2],
        [0, -3.6, 0.3, 1],
      ],
    },
  ),
  thing(
    'The Sphinx in Safety Glasses',
    'flat',
    2.7,
    2.5,
    1,
    (k) => {
      const c = '#d3a673'
      k.put('box', 0, 0.1, -0.6, 2.2, 4.9, 0.7, '#b98a5c', BLOCKS)
      k.put('taper', 0, 0.9, 0.08, 1.3, 2.7, 0.94, c, SMOOTH)
        .put('ball', 0, 1.95, 0.6, 1.3, 1.0, 1.06, c)
        .put('box', 0, -0.36, 0.08, 1.06, 0.6, 1.2, c, SMOOTH)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.42, -1.3, 0.08, 0.34, 1.7, 0.36, c, SMOOTH)
          .put('vault', s * 0.42, -2.12, 0.08, 0.36, 0.34, 0.36, c, SMOOTH)
          .put('ball', s * 0.6, 1.5, 0.46, 0.5, 1.2, 0.86, c)
      }
      // Head, cloth, ears, and what the site rules say.
      k.put('taper', 0, -0.36, 1.2, 1.5, 0.66, 1.02, '#c08a50', STRIPES)
        .put('dome', 0, -0.36, 2.02, 1.1, 0.62, 0.3, '#c08a50', STRIPES)
        .put('box', 0, -0.52, 1.24, 0.72, 0.52, 0.86, c, SMOOTH)
        .put('ball', 0, -0.74, 1.64, 0.68, 0.24, 0.72, c)
      k.put('box', 0, -0.84, 1.48, 0.12, 0.1, 0.16, c, SMOOTH)
        .put('box', 0, -0.82, 1.36, 0.28, 0.05, 0.035, '#8a5a3c')
        .put('box', 0, -0.78, 1.0, 0.14, 0.1, 0.3, '#2f6f7a', STRIPES)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.2, -0.885, 1.62, 0.32, 0.06, 0.2, '#bfe6ee', [0.5, 0.06, 0.08, 0.2]).put(
          'box',
          s * 0.38,
          -0.66,
          1.68,
          0.03,
          0.46,
          0.06,
          '#e8a02a',
          SMOOTH,
        )
      }
      k.put('box', 0, -0.89, 1.79, 0.78, 0.07, 0.05, '#e8a02a', SMOOTH).put(
        'box',
        0,
        -0.89,
        1.7,
        0.08,
        0.07,
        0.05,
        '#e8a02a',
        SMOOTH,
      )
      k.bar('cyl', [0.5, 2.3, 0.3], [0.86, 1.6, 0.26], 0.14, c).put('ball', 0.88, 1.5, 0.26, 0.2, 0.26, 0.2, c)
    },
    { most: 1, shine: [[0, -2.6, 0.3, 1.1]] },
  ),
  thing(
    'Treasury of Tolerance',
    'cliff',
    1.7,
    4.2,
    1,
    (k) => {
      // Cut into the wall itself: -y is out of the rock.
      const c = '#cf8d62'
      k.put('box', 0, 0, -0.4, 3.2, 0.5, 4.5, '#b0603f', SMOOTH).put('box', 0, -0.24, -0.3, 2.9, 0.4, 0.42, c, SMOOTH)
      row(6, 2.4, (x, i) => {
        if (i === 2 || i === 3) {
          x *= 1.3
        }
        k.put('cyl', x, -0.36, 0.12, 0.2, 0.2, 1.5, '#dba277', RIBS)
          .put('box', x, -0.36, 1.6, 0.27, 0.27, 0.09, c, SMOOTH)
          .put('box', x, -0.36, 0.1, 0.27, 0.27, 0.08, c, SMOOTH)
      })
      k.put('box', 0, -0.3, 1.68, 2.8, 0.36, 0.2, c, SMOOTH).put(
        'roof',
        0,
        -0.34,
        1.86,
        0.3,
        1.5,
        0.36,
        c,
        SMOOTH,
        Math.PI / 2,
      )
      k.put('box', 0, -0.26, 0.1, 0.56, 0.04, 1.2, '#2a1610', [0.9, 0, 0.8, 0]).put(
        'box',
        0,
        -0.27,
        1.28,
        0.74,
        0.08,
        0.1,
        c,
        SMOOTH,
      )
      for (const s of [-1, 1]) {
        for (const u of [0.72, 1.12]) {
          k.put('cyl', s * u, -0.3, 2.12, 0.15, 0.15, 1.02, '#dba277', RIBS)
        }
        k.put('box', s * 0.92, -0.26, 3.12, 0.66, 0.34, 0.14, c, SMOOTH).put(
          'wedge',
          s * 0.92,
          -0.26,
          3.26,
          0.62,
          0.3,
          0.3,
          c,
          SMOOTH,
        )
      }
      k.put('drum', 0, -0.26, 2.12, 0.74, 0.5, 1.06, '#dba277', [-5, 1, 1, 0])
        .put('cone', 0, -0.26, 3.18, 0.86, 0.56, 0.42, c)
        .put('pot', 0, -0.26, 3.56, 0.3, 0.3, 0.42, '#e8b83a', METAL)
      k.put('box', 0, -0.52, 2.3, 0.2, 0.05, 0.6, '#5a2c1e', SMOOTH)
      for (let i = 0; i < 3; i++) {
        k.put('box', 0, -0.5 - i * 0.13, -0.35, 1.5 + i * 0.16, 0.16, 0.46 - i * 0.12, c, SMOOTH)
      }
    },
    { most: 1, shine: [[0, -0.9, 0.3, 1.2]] },
  ),
]

// ---------------------------------------------------------------- what moves

const buggy = () =>
  merge([
    slab(0, 0, 0.1, 0.7, 0.2, 0.74, 0.24, 0.07, WHITE),
    slab(0.27, 0, 0.16, 0.24, 0.22, 0.16, 0.16, 0.06, WHITE),
    box(-0.02, 0, 0.16, 0.26, 0.24, 0.05, '#2b2622'),
    ...[-1, 1].map((s) => slab(-0.1, s * 0.07, 0.2, 0.05, 0.1, 0.04, 0.1, 0.1, '#7a2f24', 0, -0.03)),
    // A cage and an engine nobody covered.
    ...[-1, 1].flatMap((s) => [
      pipe(0.12, s * 0.12, 0.17, -0.0, s * 0.1, 0.37),
      pipe(0, s * 0.1, 0.37, -0.2, s * 0.1, 0.36),
      pipe(-0.2, s * 0.1, 0.36, -0.32, s * 0.11, 0.17),
    ]),
    box(0, 0, 0.362, 0.02, 0.22, 0.02, '#d8d2c2'),
    box(-0.2, 0, 0.35, 0.02, 0.22, 0.02, '#d8d2c2'),
    box(-0.31, 0, 0.17, 0.14, 0.16, 0.1, '#8f969b'),
    ...[-1, 1].map((s) => pipe(-0.34, s * 0.05, 0.22, -0.44, s * 0.07, 0.31, '#c9ccd0')),
    ...tires(0.28, 0.17, 0.1, 0.08),
    ...tires(-0.27, 0.175, 0.12, 0.1),
    ...[-1, 1].map((s) => box(0.05, s * 0.08, 0.39, 0.03, 0.05, 0.04, '#fff4d0', -16)),
    pipe(-0.36, 0.1, 0.16, -0.38, 0.1, 0.74, '#d8d2c2', 0.006),
    box(-0.32, 0.1, 0.66, 0.11, 0.008, 0.07, '#e8743c'),
  ])
const pickup = () =>
  merge([
    slab(0, 0, 0.07, 0.86, 0.34, 0.86, 0.35, 0.06, '#2b2622'),
    slab(0.29, 0, 0.12, 0.28, 0.34, 0.26, 0.3, 0.1, WHITE),
    slab(0.05, 0, 0.12, 0.24, 0.35, 0.24, 0.34, 0.1, WHITE),
    slab(0.04, 0, 0.22, 0.24, 0.33, 0.17, 0.28, 0.11, ...glassy),
    slab(0.03, 0, 0.325, 0.19, 0.29, 0.17, 0.27, 0.02, WHITE),
    box(-0.26, 0, 0.12, 0.4, 0.35, 0.03, '#6b4a30'),
    ...[-1, 1].map((s) => box(-0.26, s * 0.165, 0.12, 0.4, 0.02, 0.11, WHITE)),
    box(-0.455, 0, 0.12, 0.02, 0.35, 0.11, WHITE),
    // Rugs, for delivery.
    ...[0, 1, 2].map((i) =>
      paint(
        new CylinderGeometry(0.045, 0.045, 0.42, 8).rotateZ(Math.PI / 2).translate(-0.26, -0.09 + i * 0.09, 0.19),
        ['#a8322c', '#2f6f7a', '#d9962e'][i]!,
      ),
    ),
    paint(new CylinderGeometry(0.045, 0.045, 0.4, 8).rotateZ(Math.PI / 2).translate(-0.27, 0.0, 0.265), '#7a2f4a'),
    box(0.432, 0, 0.13, 0.012, 0.2, 0.06, '#c9ccd0'),
    ...lamps(0.43, 0.125, 0.15, -0.462),
    ...tires(0.27, 0.165, 0.085, 0.07),
    ...tires(-0.26, 0.165, 0.085, 0.07),
  ])
/** A truck somebody has been painting for thirty years. */
const jingle = () =>
  merge([
    box(0, 0, 0.07, 1.34, 0.34, 0.06, '#2b2622'),
    slab(0.5, 0, 0.12, 0.32, 0.42, 0.3, 0.4, 0.2, WHITE),
    slab(0.5, 0, 0.32, 0.3, 0.4, 0.26, 0.38, 0.14, ...glassy),
    slab(0.52, 0, 0.46, 0.36, 0.44, 0.46, 0.46, 0.13, '#d9962e', 0, 0.03),
    box(0.66, 0, 0.48, 0.02, 0.3, 0.09, '#2f8f8a'),
    box(-0.17, 0, 0.13, 0.94, 0.44, 0.08, '#a8322c'),
    ...[0, 1, 2, 3, 4].flatMap((i) =>
      [-1, 1].map((s) =>
        box(
          -0.55 + i * 0.19,
          s * 0.21,
          0.2,
          0.17,
          0.02,
          0.24,
          ['#2f6f7a', '#d9962e', '#a8322c', '#3f8f5a', '#7a2f4a'][i]!,
        ),
      ),
    ),
    ...[0, 1, 2, 3, 4].flatMap((i) =>
      [-1, 1].map((s) => box(-0.55 + i * 0.19, s * 0.222, 0.27, 0.08, 0.008, 0.1, '#f0d890')),
    ),
    box(-0.63, 0, 0.2, 0.02, 0.42, 0.24, '#d9962e'),
    slab(-0.17, 0, 0.44, 0.92, 0.42, 0.8, 0.3, 0.14, '#e6d3a8'),
    ...[-0.4, -0.1, 0.12].map((x) => box(x, 0, 0.45, 0.02, 0.43, 0.13, '#8a6a48')),
    box(0.665, 0, 0.13, 0.02, 0.34, 0.08, '#c9ccd0'),
    ...lamps(0.665, 0.15, 0.22, -0.645),
    ...tires(0.46, 0.18, 0.095, 0.07),
    ...tires(-0.3, 0.18, 0.095, 0.07),
    ...tires(-0.5, 0.18, 0.095, 0.07),
  ])
const rides: Array<Ride> = [
  {
    name: 'Dune buggy',
    as: 'car',
    weight: 3,
    near: buggy,
    far: () => farBody(0.72, 0.36, 0.28, 0.1),
    colors: ['#e8743c', '#2f8f8a', '#d9a62e', '#c83a3a'],
  },
  {
    name: 'Rug pickup',
    as: 'car',
    weight: 3,
    near: pickup,
    far: () => farBody(0.86, 0.35, 0.3),
    colors: ['#d8d0bc', '#7f9a94', '#b5563c', '#c9a060'],
  },
  {
    name: 'Jingle truck',
    as: 'lorry',
    weight: 1,
    near: jingle,
    far: () => farBody(1.34, 0.44, 0.56),
    colors: ['#c83a3a', '#2f6f7a'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Felucca',
    half: 0.72,
    v: 0.36,
    turn: 0.4,
    wake: 0.4,
    size: 1,
    each: 40,
    most: 3,
    colors: ['#e9dcc0', '#8a5a3c', '#2f8f8a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.62, 0.12, 0.17, 0.02],
            [-0.3, 0.2, 0.13, -0.05],
            [0.15, 0.2, 0.13, -0.05],
            [0.5, 0.1, 0.2, 0],
            [0.72, 0.012, 0.3, 0.12],
          ],
          '#a8794c',
          0.04,
          '#7a4a30',
        ),
        pipe(0.12, 0, 0, 0.12, 0, 0.8, '#7a5636', 0.014),
        pipe(0.5, 0.02, 0.36, -0.34, 0.08, 1.5, '#7a5636', 0.011),
        ...sailOf(
          [
            [0.48, 0.02, 0.38],
            [-0.33, 0.08, 1.46],
            [-0.5, 0.2, 0.32],
          ],
          '#f6efdc',
        ),
        ...cloth(-0.36, 0, 0.16, 0.3, 0.3, '#d9962e'),
      ]),
  },
  {
    name: 'Reed boat',
    half: 0.52,
    v: 0.2,
    turn: 0.5,
    wake: 0.2,
    size: 1,
    each: 30,
    most: 2,
    colors: ['#c9a860'],
    model: () =>
      merge([
        ...[-0.09, 0, 0.09].map((y) =>
          paint(new CylinderGeometry(0.06, 0.06, 0.7, 8).rotateZ(Math.PI / 2).translate(0, y, 0.02), '#c9a860'),
        ),
        ...[-1, 1].flatMap((s) => [
          paint(
            new ConeGeometry(0.11, 0.3, 8)
              .rotateZ((-s * Math.PI) / 2)
              .rotateY(-s * 0.75)
              .translate(s * 0.42, 0, 0.12),
            '#b5934e',
          ),
          paint(
            new TorusGeometry(0.08, 0.012, 4, 10)
              .rotateY(Math.PI / 2)
              .scale(1, 1.6, 1)
              .translate(s * 0.25, 0, 0.03),
            '#7a5636',
          ),
        ]),
        jarOf(-0.12, 0, 0.07),
        jarOf(0.06, 0.03, 0.07),
        jarOf(0.16, -0.05, 0.07),
      ]),
  },
]
const jarOf = (x: number, y: number, z: number) =>
  paint(new SphereGeometry(0.05, 8, 6).scale(1, 1, 1.3).translate(x, y, z + 0.06), '#a8623c')

const clothes: Clothes = {
  shirts: ['#f0e6d2', '#e6d3a8', '#d9d0c0', '#2f6f7a', '#a8462c', '#c9973f', '#f4efe2', '#5a7a94', '#7a2f4a'],
  hats: [
    {
      name: 'Headscarf',
      share: 0.45,
      colors: ['#f4efe2', '#d8523c', '#e6d3a8', '#2f6f7a'],
      model: () =>
        merge([
          paint(new SphereGeometry(0.046, 9, 6).scale(1, 1, 0.94).translate(-0.006, 0, 0.356), WHITE),
          slab(-0.03, 0, 0.255, 0.04, 0.1, 0.05, 0.088, 0.1, WHITE),
          paint(new TorusGeometry(0.044, 0.006, 4, 12).translate(-0.004, 0, 0.366), '#1f1b18'),
        ]),
    },
    {
      name: 'Straw sun hat',
      share: 0.2,
      colors: ['#e0c284', '#cfae6c'],
      model: () =>
        merge([
          paint(new CylinderGeometry(0.095, 0.1, 0.01, 12).rotateX(Math.PI / 2).translate(0, 0, 0.368), WHITE),
          paint(new CylinderGeometry(0.034, 0.046, 0.045, 9).rotateX(Math.PI / 2).translate(0, 0, 0.392), WHITE),
          paint(new CylinderGeometry(0.047, 0.048, 0.012, 9).rotateX(Math.PI / 2).translate(0, 0, 0.378), '#a8322c'),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'desert', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
