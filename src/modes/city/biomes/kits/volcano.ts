import { face } from '../../places/houses'
import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SMOOTH, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  board,
  type Boat,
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
  rope,
  row,
  steps,
  TAU,
  thing,
  tip,
  tree,
  turned,
} from './parts'
import { can, glassy, hoop, hullOf, lamps, orb, peak, pipe, rider, tires, WHITE } from './rolling'

/* Volcano: black rock, orange cracks, and real estate at very reasonable prices. */

const BASALT = ['#4a454a', '#565058', '#3e3a40']
const ASH = '#8a8288'
const LAVA = '#ff6a1e'
const HOT: Style = lamp(3.4, 0.85)
const WARM: Style = lamp(2.6, 0.45)
const SULFUR = '#e8d04a'
const OBSIDIAN: Style = [0, 0, 0.12, 0.3]
const STEAM = '#f4f2f0'
const RUST = '#b85a34'
const TILE = '#c84a2e'
const TEAK = '#6a4632'
const IRON = '#3a3e44'
const SPRING = '#5ac8c0'
const WATER: Style = [0, 0.03, 0.14, 0.2]

/** A heap of steam: three soft balls that do not cast much of a doubt. */
const steam = (k: Kit, x: number, y: number, z: number, s: number) => {
  for (const [u, v, h, q] of [
    [0, 0, 0.1, 0.5],
    [0.16, 0.08, 0.44, 0.42],
    [-0.05, 0.02, 0.78, 0.3],
  ] as const) {
    k.put('globe', x + u * s, y + v * s, z + h * s, q * s, q * s, q * s * 0.86, STEAM, [0.05, 0.12, 0.9, 0])
  }
}
/** A crack with the light on underneath. */
const crack = (k: Kit, pts: Array<[number, number]>, w: number, z = 0.012) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [[x0, y0], [x1, y1]] = [pts[i]!, pts[i + 1]!]
    const [l, a, t] = [Math.hypot(x1 - x0, y1 - y0) + w * 0.3, Math.atan2(y1 - y0, x1 - x0), w * (1 - i * 0.12)]
    k.put('box', (x0 + x1) / 2, (y0 + y1) / 2, z - 0.06, l + 0.05, t + 0.07, 0.056, BASALT[2]!, SMOOTH, a).put(
      'box',
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      z - 0.04,
      l,
      t,
      0.045,
      LAVA,
      HOT,
      a,
    )
  }
}
const columns = (k: Kit, list: Array<[number, number, number, number]>, i0 = 0) => {
  for (const [i, [x, y, w, h]] of list.entries()) {
    k.put('hex', x, y, -0.3, w, w, h + 0.3, BASALT[(i + i0) % 3]!, SMOOTH, (i % 3) * 0.06)
  }
}

const trees = [
  tree('Charred snag', 0.42, 1.4, 4, (k, rng) => {
    k.plant('burnt', 0, 0, -0.03, rng.range(1.15, 1.4), '#2a2624', { bark: '#332d2e' })
    for (const [a, z] of [
      [0.4, 0.2],
      [2.6, 0.34],
      [4.4, 0.12],
    ] as const) {
      k.put('box', Math.cos(a) * 0.04, Math.sin(a) * 0.04, z, 0.022, 0.022, 0.1, LAVA, HOT, tip(a, 0.2))
    }
  }),
  tree('Ember tree', 0.76, 1.4, 3, (k, rng) => {
    k.plant('momiji', 0, 0, -0.03, rng.range(1.2, 1.4), rng.pick(['#d8402a', '#e8542a']), {
      second: '#f4a03a',
      bark: '#3a2e30',
      glow: 0.6,
    })
  }),
  tree('Silversword', 0.44, 1.3, 3, (k) => {
    k.plant('agave', 0, 0, -0.07, 0.52, '#c4d0cc')
      .plant('agave', 0, 0, 0.02, 0.42, '#dce4de', { turn: 1, wide: 0.8 })
      .put('cone', 0, 0, 0.0, 0.3, 0.3, 1.3, '#7a8a5a')
      .plant('lupins', 0, 0, 0.14, 1.12, '#8a9a6a', { second: '#c8406a', wide: 0.3 })
  }),
  tree('Palm that made it', 0.86, 1.7, 2, (k, rng) => {
    k.plant('coconut', 0, 0, -0.03, rng.range(1.45, 1.7), '#5a8a42', { second: '#6a5442', bark: '#5f4a3c' })
  }),
]

const plants = [
  thing('Fern in a crack', 'slope', 0.36, 0.3, 4, (k, rng) => {
    crack(
      k,
      [
        [-0.3, -0.1],
        [-0.05, 0.02],
        [0.12, -0.04],
        [0.32, 0.1],
      ],
      0.05,
    )
    k.plant('fern', 0, 0.02, -0.03, 0.31, rng.pick(['#6aa04a', '#76ac52'])).put(
      'curl',
      0.05,
      0.03,
      0,
      0.07,
      0.07,
      0.24,
      '#8aba5a',
    )
  }),
  thing('Fire lilies', 'slope', 0.34, 0.46, 3, (k, rng) => {
    k.plant('tulips', 0, 0, -0.05, 0.48, '#5a7a42', { second: rng.pick(['#ff7a2a', '#e8402a']), glow: 0.3 })
  }),
  thing('Tube worms', 'slope', 0.3, 0.5, 2, (k) => {
    for (let i = 0; i < 9; i++) {
      const [a, r] = [i * 2.4, 0.03 + i * 0.024]
      const [x, y, h] = [Math.cos(a) * r, Math.sin(a) * r, 0.24 + ((i * 5) % 7) * 0.03]
      k.bar('cyl', [x * 0.8, y * 0.8, -0.1], [x * 1.1, y * 1.1, h], 0.05, '#f0e8dc').put(
        'ball',
        x * 1.12,
        y * 1.12,
        h + 0.04,
        0.075,
        0.075,
        0.12,
        '#e8402a',
        lamp(1.6, 0.06),
      )
    }
  }),
  thing('Ash daisies', 'slope', 0.32, 0.22, 3, (k) => {
    k.put('lumps', 0, 0, -0.08, 0.5, 0.46, 0.13, ASH).plant('daisies', 0, 0, -0.03, 0.24, '#8a9a6a', {
      second: '#fbf6ec',
      bark: '#e0962a',
      wide: 1.3,
    })
  }),
  thing('Moss on the wall', 'cliff', 0.42, 0.4, 2, (k) => {
    for (const [x, z, s, c] of [
      [0, 0.06, 0.4, '#8aba3a'],
      [0.24, 0.16, 0.22, '#6a9a3a'],
      [-0.22, -0.06, 0.28, '#6a9a3a'],
      [0.12, -0.2, 0.2, '#a8c84a'],
    ] satisfies Array<[number, number, number, string]>) {
      k.put('ball', x, 0.01, z, s, 0.1, s * 0.8, c)
    }
    for (const x of [-0.12, 0.14]) {
      k.put('box', x, -0.03, -0.32, 0.02, 0.02, 0.2, '#6a9a3a')
    }
  }),
]

const rocks = [
  thing('Basalt steps', 'slope', 0.52, 0.9, 5, (k, rng) => {
    const l: Array<[number, number, number, number]> = [[0, 0, 0.3, 0.9]]
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.52
      l.push([Math.cos(a) * 0.265, Math.sin(a) * 0.265, 0.3, rng.range(0.24, 0.76)])
    }
    columns(k, l, rng.int(0, 2))
  }),
  thing('Cracked and glowing', 'slope', 0.56, 0.52, 4, (k, rng) => {
    k.put('ball', 0, 0, 0.08, 0.8, 0.7, 0.7, LAVA, HOT)
    for (const [x, y, s, a] of [
      [-0.24, 0.12, 0.6, 0],
      [0.26, 0.1, 0.56, 1],
      [0, -0.25, 0.56, 2],
      [0.02, 0.3, 0.5, 3],
      [0.0, 0.0, 0.52, 4],
    ] as const) {
      k.put(
        'rock',
        x,
        y,
        a === 4 ? 0.14 : -0.16,
        s,
        s * 0.86,
        a === 4 ? 0.38 : 0.6,
        BASALT[a % 3]!,
        MATTE,
        a + rng.range(0, 0.6),
      )
    }
  }),
  thing('Obsidian', 'slope', 0.38, 0.72, 3, (k) => {
    for (const [a, r, h, w] of [
      [0, 0, 0.86, 0.3],
      [0.9, 0.17, 0.56, 0.24],
      [3.0, 0.19, 0.64, 0.22],
      [4.9, 0.2, 0.44, 0.24],
    ] as const) {
      k.put('shard', Math.cos(a) * r, Math.sin(a) * r, -0.14, w, w * 0.7, h, '#231c2c', OBSIDIAN, tip(a, r * 1.2))
    }
  }),
  thing('Sulfur vent', 'slope', 0.46, 0.9, 3, (k) => {
    k.put('heap', 0, 0, -0.1, 0.86, 0.8, 0.36, SULFUR)
      .put('stub', 0, 0, 0.0, 0.34, 0.34, 0.3, '#d8b83a')
      .put('cyl', 0, 0, 0.27, 0.22, 0.22, 0.035, '#5a4a2a')
    for (const [x, y] of [
      [0.3, 0.1],
      [-0.28, 0.16],
      [0.05, -0.32],
    ] as const) {
      k.put('gem', x, y, 0.0, 0.08, 0.08, 0.18, '#f4e06a', MATTE, tip(x * 9, 0.4))
    }
    steam(k, 0, 0, 0.36, 0.56)
  }),
  thing('Lava bomb', 'slope', 0.36, 0.42, 2, (k) => {
    k.put('ring', 0, 0, 0.0, 0.7, 0.66, 0.09, BASALT[2]!).put(
      'rock',
      0,
      0,
      -0.08,
      0.5,
      0.42,
      0.48,
      BASALT[0]!,
      MATTE,
      tip(1, 0.5),
    )
    for (const a of [0.4, 2.4, 4.6]) {
      k.put('box', Math.cos(a) * 0.17, Math.sin(a) * 0.15, 0.1, 0.03, 0.03, 0.2, LAVA, HOT, tip(a + 3.1, 0.6))
    }
  }),
  thing('Lava drips', 'under', 0.4, 0.8, 3, (k, rng) => {
    for (let i = 0; i < 7; i++) {
      const [x, y, l] = [
        Math.cos(i * 2.4) * (0.05 + i * 0.045),
        Math.sin(i * 2.4) * (0.05 + i * 0.045),
        rng.range(0.2, 0.6),
      ]
      k.put('cone', x, y, 0.04, 0.17, 0.17, -l - 0.04, BASALT[i % 3]!)
      if (i % 2 === 0) {
        k.put('ball', x, y, -l, 0.06, 0.06, 0.13, LAVA, HOT)
      }
    }
  }),
  thing('Lava fall', 'cliff', 0.5, 0.65, 2, (k) => {
    for (const [x, w, t, b] of [
      [-0.05, 0.26, 0.4, -0.5],
      [0.12, 0.16, 0.3, -0.4],
      [-0.2, 0.12, 0.2, -0.36],
    ] as const) {
      k.put('ball', x, 0.0, (t + b) / 2, w, 0.12, t - b, LAVA, HOT).put(
        'ball',
        x,
        -0.03,
        (t + b) / 2 - 0.1,
        w * 0.5,
        0.1,
        (t - b) * 0.6,
        '#ffc03a',
        HOT,
      )
    }
    for (const [x, z, s] of [
      [-0.34, 0.1, 0.24],
      [0.3, 0.2, 0.26],
      [0.0, 0.42, 0.4],
      [0.3, -0.3, 0.2],
    ] as const) {
      k.put('rock', x, 0.02, z - s / 2, s, 0.22, s, BASALT[1]!)
    }
  }),
]

const props = [
  thing(
    'Fire bowl',
    'flat',
    0.2,
    0.62,
    4,
    (k) => {
      k.put('stub', 0, 0, -0.2, 0.16, 0.16, 0.5, BASALT[1]!, SMOOTH)
        .put('dome', 0, 0, 0.44, 0.36, 0.36, -0.36, IRON, METAL)
        .put('cyl', 0, 0, 0.42, 0.3, 0.3, 0.03, '#5a2a1a')
      for (const [x, y, s, c] of [
        [0, 0, 0.24, '#ff7a1e'],
        [0.05, -0.03, 0.15, '#ffc83a'],
        [-0.06, 0.02, 0.16, '#ff5a1a'],
      ] satisfies Array<[number, number, number, string]>) {
        k.put('cone', x, y, 0.43, s * 0.8, s * 0.8, s * 1.1, c, lamp(5, 0.9))
      }
    },
    { shine: [[0, 0, 0, 1.1]] },
  ),
  thing(
    'Eruption gauge',
    'flat',
    0.34,
    0.94,
    2,
    (k) => {
      for (const x of [-0.24, 0.24]) {
        k.put('box', x, 0, -0.2, 0.05, 0.05, 0.6, TEAK)
      }
      k.put('box', 0, 0, 0.36, 0.64, 0.05, 0.42, '#f4ead4', SMOOTH)
      const c = ['#5aa84a', '#a8c83a', '#f4c43a', '#f0862e', '#d8342a']
      for (let i = 0; i < 5; i++) {
        const a = Math.PI - ((i + 0.5) / 5) * Math.PI
        k.put(
          'box',
          Math.cos(a) * 0.2,
          -0.03,
          0.44 + Math.sin(a) * 0.2,
          0.11,
          0.02,
          0.09,
          c[i]!,
          SMOOTH,
          turned(0, 0, Math.PI / 2 - a),
        )
      }
      k.bar('box', [0, -0.05, 0.43], [0.16, -0.05, 0.51], 0.025, '#23262b').put(
        'cyl',
        0,
        -0.03,
        0.44,
        0.06,
        0.06,
        0.03,
        '#23262b',
        MATTE,
        FRONT,
      )
      k.put('roof', 0, 0, 0.78, 0.76, 0.24, 0.13, TILE)
    },
    { most: 3 },
  ),
  thing('Hot spring', 'flat', 0.66, 0.6, 3, (k) => {
    k.put('tube', 0, 0, -0.1, 0.96, 0.84, 0.13, '#e8e0d0', SMOOTH).put(
      'tube',
      0,
      0,
      0.03,
      0.84,
      0.72,
      0.012,
      SPRING,
      WATER,
    )
    around(9, 0.5, (x, y, a, i) =>
      k.put('rock', x, y * 0.88, -0.1, 0.24, 0.2, 0.2 + (i % 3) * 0.05, BASALT[i % 3]!, MATTE, a),
    )
    for (const [x, y, c] of [
      [-0.18, 0.12, '#c98f68'],
      [0.14, 0.18, '#8a5a3e'],
    ] satisfies Array<[number, number, string]>) {
      k.put('ball', x, y, 0.07, 0.15, 0.13, 0.1, c)
        .put('ball', x, y - 0.01, 0.16, 0.11, 0.11, 0.12, c)
        .put('box', x, y, 0.21, 0.09, 0.09, 0.025, '#fbfaf4', SMOOTH)
    }
    steam(k, 0.2, -0.1, 0.14, 0.34)
    k.put('ball', -0.05, -0.2, 0.07, 0.09, 0.07, 0.06, '#f4c43a').put(
      'ball',
      -0.01,
      -0.2,
      0.115,
      0.05,
      0.05,
      0.05,
      '#f4c43a',
    )
  }),
  thing('Marshmallow stand', 'flat', 0.42, 0.38, 2, (k) => {
    crack(
      k,
      [
        [-0.3, 0.1],
        [-0.05, 0.0],
        [0.14, 0.08],
        [0.3, -0.02],
      ],
      0.09,
    )
    for (const [x, a] of [
      [-0.24, 0.3],
      [0, 0],
      [0.24, -0.3],
    ] as const) {
      k.bar('cyl', [x, -0.34, -0.04], [x * 0.7, 0.04, 0.3], 0.016, TEAK)
      for (const t of [0, 0.05]) {
        k.bar(
          'tube',
          [x * (0.76 - t), -0.02 + t, 0.255 + t * 0.9],
          [x * (0.72 - t), 0.02 + t, 0.29 + t * 0.9],
          0.075,
          a !== 0 ? '#fbf4e4' : '#d8a060',
        )
      }
    }
    k.put('box', 0.02, -0.32, -0.1, 0.22, 0.14, 0.24, '#f4b8c8', SMOOTH)
  }),
  thing(
    'Escape bell',
    'flat',
    0.3,
    0.86,
    2,
    (k) => {
      for (const x of [-0.22, 0.22]) {
        k.put('box', x, 0, -0.2, 0.06, 0.08, 0.92, TEAK).put('box', x, 0, -0.02, 0.12, 0.24, 0.07, BASALT[0]!, SMOOTH)
      }
      k.put('roof', 0, 0, 0.7, 0.66, 0.3, 0.16, TILE)
        .put('box', 0, 0, 0.66, 0.5, 0.05, 0.05, TEAK)
        .put('stub', 0, 0, 0.3, 0.3, 0.3, 0.26, '#d8a83a', METAL)
        .put('dome', 0, 0, 0.55, 0.27, 0.27, 0.16, '#d8a83a', METAL)
      k.bar('cyl', [0, 0, 0.3], [0.05, -0.04, 0.12], 0.02, '#f0e4c8')
    },
    { most: 3 },
  ),
  thing(
    'Tiki torch pair',
    'flat',
    0.3,
    0.8,
    3,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.18, 0, -0.2, 0.15, 0.15, 0.66, '#7a4e32', SMOOTH)
          .put('box', s * 0.18, -0.08, 0.28, 0.11, 0.02, 0.04, '#f4ead4')
          .put('box', s * 0.18, -0.08, 0.12, 0.1, 0.02, 0.09, '#2e2226')
          .put('box', s * 0.18, -0.09, 0.16, 0.1, 0.012, 0.02, '#f4ead4')
          .put('ball', s * 0.18 - 0.03, -0.085, 0.31, 0.04, 0.02, 0.04, '#23262b')
          .put('ball', s * 0.18 + 0.03, -0.085, 0.31, 0.04, 0.02, 0.04, '#23262b')
          .put('stub', s * 0.18, 0, 0.6, 0.2, 0.2, -0.16, TEAK)
          .put('cone', s * 0.18, 0, 0.58, 0.14, 0.14, 0.24, '#ff8a2a', lamp(5, 0.9))
      }
    },
    { shine: [[0, -0.2, 0.1, 0.8]] },
  ),
  thing('Barbecue, very well done', 'flat', 0.5, 0.3, 2, (k) => {
    k.put('box', 0, 0, -0.1, 0.6, 0.36, 0.32, BASALT[1]!, BLOCKS).put('box', 0, 0, 0.215, 0.5, 0.26, 0.012, LAVA, HOT)
    row(7, 0.48, (x) => k.put('box', x, 0, 0.24, 0.018, 0.32, 0.018, IRON, METAL))
    for (const [x, y, c] of [
      [-0.14, 0.05, '#8a4a2a'],
      [0.02, -0.05, '#2a2022'],
      [0.15, 0.04, '#8a4a2a'],
    ] satisfies Array<[number, number, string]>) {
      k.put('ball', x, y, 0.275, 0.13, 0.1, 0.05, c)
    }
    k.bar('box', [0.26, -0.14, 0.24], [0.4, -0.3, 0.28], 0.025, '#b4bcc2')
  }),
  thing(
    'Bridge over lava',
    'flat',
    0.56,
    0.5,
    1,
    (k) => {
      for (const y of [-0.16, 0.16]) {
        for (const x of [-0.46, 0.46]) {
          k.put('box', x, y, -0.2, 0.07, 0.07, 0.6, TEAK).put('ball', x, y, 0.42, 0.09, 0.09, 0.08, BASALT[1]!)
        }
        rope(k, [-0.46, y, 0.36], [0.46, y, 0.36], 0.09, 0.025, '#c8a86a', 5)
      }
      row(9, 0.86, (x) => k.put('box', x, 0, 0.06 - 0.04 * (1 - (x / 0.43) ** 2), 0.08, 0.34, 0.025, '#8a6244', PLANKS))
      crack(
        k,
        [
          [-0.1, -0.4],
          [0.02, -0.1],
          [-0.05, 0.12],
          [0.06, 0.4],
        ],
        0.16,
        0.0,
      )
    },
    { most: 3 },
  ),
  thing('Drill samples', 'flat', 0.4, 0.15, 2, (k) => {
    k.put('box', 0, 0, -0.12, 0.66, 0.4, 0.2, '#a98556', PLANKS)
    row(4, 0.48, (_x, i) => {
      const y = -0.14 + i * 0.093
      for (let j = 0; j < 5; j++) {
        k.put(
          'cyl',
          -0.28 + j * 0.115,
          y,
          0.11,
          0.07,
          0.07,
          0.105,
          [ASH, BASALT[0], '#c86a3a', SULFUR, '#e8e0d0'][(i * 2 + j) % 5]!,
          SMOOTH,
          ALONG,
        )
      }
    })
  }),
]

/** Black stone, red tile: a wall that has seen worse. */
const lodge = (k: Kit, w: number, d: number, h: number, c: string, f = face(0, 1, h, 0.34, 0.8)) => {
  foot(k, w + 0.14, d + 0.14, BASALT[0], 0.12, BLOCKS)
  k.put('house', 0, 0, 0.12, w, d, h, c, f)
  corners(w, d, (x, y) => k.put('box', x, y, 0.12, 0.09, 0.09, h, BASALT[1]!, BLOCKS))
}

const houses = [
  lot(
    'Black stone cottage',
    1.1,
    1.0,
    1.15,
    6,
    (k, rng) => {
      const c = rng.pick(['#e8b878', '#e8dcc8', '#e89a78', '#c8d0c0'])
      lodge(k, 0.84, 0.66, 0.46, c)
      k.put('roof', 0, 0, 0.57, 1.06, 0.88, 0.42, TILE).put('vault', 0, 0, 0.98, 1.08, 0.1, 0.05, '#8a3422')
      door(k, -0.16, -0.33, 0.12, '#4a2e26')
      k.put('box', 0.3, 0.1, 0.74, 0.16, 0.16, 0.36, BASALT[1]!, BLOCKS).put(
        'box',
        0.3,
        0.1,
        1.09,
        0.1,
        0.1,
        0.03,
        LAVA,
        HOT,
      )
      steps(k, -0.16, -0.38, 0.12, 1, 0.24, BASALT[2]!)
    },
    { shine: [[-0.16, -0.6, 0.1, 0.5]] },
  ),
  lot(
    'House in a lava tube',
    1.5,
    1.4,
    1.1,
    3,
    (k) => {
      k.put('heap', 0, 0.2, -0.24, 1.6, 1.16, 1.04, BASALT[1]!)
        .put('box', 0, -0.16, -0.2, 0.74, 0.3, 0.6, '#f0dcb8', PLANKS)
        .put('vault', 0, -0.16, 0.4, 0.74, 0.3, 0.24, '#f0dcb8', PLANKS)
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * 3.5 - 0.18
        k.put(
          'rock',
          Math.cos(a) * 0.45,
          -0.3 + (i % 2) * 0.05,
          0.12 + Math.sin(a) * 0.46 - 0.18,
          0.36,
          0.46,
          0.36,
          BASALT[i % 3]!,
          MATTE,
          i,
        )
      }
      door(k, -0.12, -0.31, 0, TILE, 0.2, 0.34)
      pane(k, 0.14, -0.32, 0.16, 0.16, 0.15, TEAK)
      k.put('cyl', 0.3, 0.2, 0.4, 0.13, 0.13, 0.4, BASALT[2]!, SMOOTH)
      steam(k, 0.3, 0.2, 0.84, 0.26)
      crack(
        k,
        [
          [-0.7, -0.4],
          [-0.5, -0.5],
          [-0.34, -0.52],
        ],
        0.06,
      )
      k.put('tuft', 0.5, -0.44, -0.04, 0.24, 0.24, 0.22, '#7a9a4a')
    },
    { shine: [[0, -0.7, 0.1, 0.7]] },
  ),
  lot(
    'Steam bath',
    1.5,
    1.3,
    1.25,
    1,
    (k) => {
      foot(k, 1.42, 1.22, BASALT[0], 0.1, BLOCKS)
      k.put('house', 0, 0.26, 0.1, 1.2, 0.56, 0.44, '#e8dcc8', face(0, 1, 0.44, 0.3, 0.8))
        .put('hip', 0, 0.26, 0.54, 1.42, 0.8, 0.34, '#2f5a5a')
        .put('box', 0, 0.26, 0.76, 0.5, 0.3, 0.2, '#e8dcc8', RIBS)
        .put('hip', 0, 0.26, 0.95, 0.68, 0.48, 0.22, '#2f5a5a')
      k.put('box', 0, -0.3, 0.1, 1.2, 0.5, 0.1, BASALT[1]!, SMOOTH).put(
        'box',
        0,
        -0.3,
        0.19,
        1.06,
        0.38,
        0.014,
        SPRING,
        WATER,
      )
      steam(k, -0.3, -0.24, 0.24, 0.36)
      steam(k, 0.36, -0.3, 0.24, 0.3)
      for (const [x, y] of [
        [-0.02, -0.3],
        [0.14, -0.2],
      ] as const) {
        k.put('ball', x, y, 0.23, 0.13, 0.11, 0.08, '#c98f68')
          .put('ball', x, y, 0.3, 0.09, 0.09, 0.1, '#c98f68')
          .put('box', x, y, 0.34, 0.08, 0.08, 0.022, '#fbfaf4')
      }
      for (const s of [-1, 1]) {
        k.put('box', s * 0.24, -0.03, 0.18, 0.34, 0.02, 0.3, s > 0 ? '#c84a2e' : '#2f5a8a', SMOOTH)
      }
    },
    { most: 2, shine: [[0, -0.8, 0.2, 0.8]] },
  ),
  lot(
    'Volcano observatory',
    1.2,
    1.2,
    1.55,
    1,
    (k) => {
      footRound(k, 0.58, BASALT[0], 0.1, BLOCKS)
      k.put('drum', 0, 0, 0.1, 0.9, 0.9, 0.62, '#e8dcc8', [-10, 0.6, 0.3, 0.7])
        .put('tube', 0, 0, 0.72, 1.0, 1.0, 0.06, TILE, SMOOTH)
        .put('dome', 0, 0, 0.78, 0.86, 0.86, 0.9, '#d8dee4', METAL)
        .put('box', 0, -0.2, 0.86, 0.17, 0.4, 0.32, '#23262b', SMOOTH)
      k.bar('tube', [0, -0.1, 0.96], [0, -0.56, 1.14], 0.15, RUST, METAL).bar(
        'cyl',
        [0, -0.56, 1.14],
        [0, -0.6, 1.156],
        0.12,
        '#8ad0f0',
        lamp(1.5, 0.1),
      )
      door(k, 0, -0.45, 0.1, TILE, 0.2, 0.34)
      k.put('cyl', 0.5, 0.36, -0.3, 0.03, 0.03, 1.5, IRON).put(
        'box',
        0.5,
        0.36,
        1.14,
        0.1,
        0.1,
        0.09,
        '#ff5a2a',
        lamp(7, 0.4),
      )
      steps(k, 0, -0.5, 0.1, 1, 0.26, BASALT[2]!)
    },
    { most: 1, shine: [[0, -0.8, 0.1, 0.8]] },
  ),
  lot(
    'Forge',
    1.35,
    1.1,
    1.5,
    1,
    (k) => {
      foot(k, 1.3, 1.04, BASALT[0], 0.1, BLOCKS)
      k.put('box', -0.3, 0.12, 0.1, 0.62, 0.7, 0.6, BASALT[1]!, BLOCKS)
        .put('box', -0.3, -0.24, 0.16, 0.34, 0.03, 0.3, LAVA, HOT)
        .put('arch', -0.3, -0.26, 0.1, 0.52, 0.07, 0.48, BASALT[2]!, BLOCKS)
        .put('taper', -0.3, 0.12, 0.7, 0.62, 0.7, 0.3, BASALT[1]!, BLOCKS)
        .put('box', -0.3, 0.12, 0.98, 0.3, 0.3, 0.46, BASALT[1]!, BLOCKS)
        .put('box', -0.3, 0.12, 1.43, 0.2, 0.2, 0.03, LAVA, HOT)
      for (const y of [-0.3, 0.44]) {
        k.put('box', 0.54, y, 0.1, 0.06, 0.06, 0.52, TEAK)
      }
      k.put('wedge', 0.3, 0.08, 0.6, 0.76, 0.96, 0.16, TILE, RIBS, (Math.PI / 2) * 0)
      k.put('box', 0.26, -0.12, 0.1, 0.14, 0.12, 0.16, '#7a5438', PLANKS)
        .put('box', 0.26, -0.12, 0.26, 0.12, 0.09, 0.05, IRON, METAL)
        .put('box', 0.26, -0.12, 0.3, 0.26, 0.11, 0.06, IRON, METAL)
      k.bar('box', [0.2, -0.12, 0.38], [0.36, -0.12, 0.38], 0.03, '#ff8a3a', HOT)
      k.put('nut', 0.5, -0.42, 0.1, 0.22, 0.22, 0.09, '#b4bcc2', METAL).put(
        'nut',
        0.5,
        -0.42,
        0.19,
        0.19,
        0.19,
        0.08,
        '#ff7a2a',
        WARM,
      )
    },
    { most: 1, shine: [[-0.3, -0.7, 0.2, 1]] },
  ),
  lot(
    'Tiki bar',
    1.3,
    1.2,
    1.3,
    1,
    (k) => {
      foot(k, 1.24, 1.12, '#8a6244', 0.1, PLANKS)
      corners(0.86, 0.7, (x, y) => k.put('cyl', x, y + 0.08, 0.1, 0.07, 0.07, 0.62, '#b8905a'))
      k.put('box', 0, 0.38, 0.1, 0.86, 0.08, 0.6, '#c8a06a', PLANKS)
        .put('box', 0, -0.14, 0.1, 0.9, 0.16, 0.26, '#b8905a', PLANKS)
        .put('box', 0, -0.16, 0.36, 1.0, 0.24, 0.04, TEAK, SMOOTH)
        .put('thatch', 0, 0.08, 0.62, 1.4, 1.2, 0.66, '#c8a254')
      for (const [x, c] of [
        [-0.3, '#ff7ab0'],
        [-0.1, '#4ad0c0'],
        [0.12, '#ffc83a'],
        [0.32, '#ff7a3a'],
      ] satisfies Array<[number, string]>) {
        k.put('stub', x, -0.2, 0.52, 0.09, 0.09, -0.12, c, lamp(1.5, 0.08)).bar(
          'cyl',
          [x, -0.2, 0.5],
          [x + 0.04, -0.2, 0.58],
          0.012,
          '#fbfaf4',
        )
      }
      row(3, 0.7, (x) => k.put('cyl', x, -0.4, 0.1, 0.13, 0.13, 0.18, '#7a4e32', PLANKS))
      k.put('box', 0, 0.3, 0.36, 0.6, 0.08, 0.02, TEAK)
      row(6, 0.5, (x, i) => k.put('cyl', x, 0.3, 0.38, 0.05, 0.05, 0.13, ['#5a8a4a', TILE, '#e8b04a'][i % 3]!))
      k.put('box', 0.52, -0.42, 0.1, 0.17, 0.17, 0.5, '#7a4e32', SMOOTH)
        .put('box', 0.52, -0.51, 0.34, 0.13, 0.02, 0.05, '#f4ead4')
        .put('box', 0.52, -0.51, 0.2, 0.11, 0.02, 0.08, '#2e2226')
    },
    { most: 1, shine: [[0, -0.7, 0.2, 1]] },
  ),
  lot(
    'Insurance office',
    1.15,
    1.05,
    1.7,
    1,
    (k) => {
      // Closed. The clerk is out at the moment. The clerk has been out since the last claim.
      lodge(k, 0.88, 0.7, 0.96, '#c8c0b8', face(0, 1, 0.48, 0.3, 0.3))
      k.put('box', 0, 0, 1.08, 1.04, 0.86, 0.06, BASALT[2]!, SMOOTH)
      board(k, 0, -0.38, 0.6, 0.76, 0.14, '#2f5a8a', '#fbfaf4')
      door(k, 0, -0.35, 0.12, '#2f5a8a')
      k.put('box', 0.0, -0.4, 0.24, 0.2, 0.02, 0.1, '#f4ead4', SMOOTH, turned(0, 0, 0.12))
      k.put('rock', 0.2, 0.08, 0.96, 0.5, 0.46, 0.5, BASALT[0]!).put(
        'ring',
        0.2,
        0.08,
        1.12,
        0.6,
        0.56,
        0.08,
        LAVA,
        HOT,
      )
      steam(k, 0.2, 0.08, 1.4, 0.28)
      for (const [x, y] of [
        [0.5, -0.38],
        [0.42, -0.46],
        [-0.48, -0.42],
      ] as const) {
        k.put('box', x, y, 0.05, 0.13, 0.1, 0.09, '#c8c0b8', SMOOTH, x * 9)
      }
    },
    { most: 1 },
  ),
  lot(
    'Temple of the mountain',
    1.3,
    1.3,
    1.65,
    1,
    (k) => {
      for (let i = 0; i < 4; i++) {
        k.put(
          'box',
          0,
          0.06,
          i !== 0 ? i * 0.17 - 0.05 : -0.5,
          1.24 - i * 0.24,
          1.18 - i * 0.24,
          i !== 0 ? 0.22 : 0.67,
          i % 2 !== 0 ? BASALT[1]! : BASALT[0]!,
          BLOCKS,
        )
      }
      for (let i = 0; i < 6; i++) {
        k.put('box', 0, -0.56 + i * 0.075, -0.2, 0.3, 0.09, 0.3 + i * 0.115, ASH, SMOOTH)
      }
      corners(0.4, 0.36, (x, y) => k.put('box', x, y + 0.08, 0.66, 0.08, 0.08, 0.34, ASH, SMOOTH))
      k.put('box', 0, 0.08, 1.0, 0.6, 0.56, 0.07, TILE, SMOOTH)
        .put('hip', 0, 0.08, 1.07, 0.56, 0.52, 0.22, TILE)
        .put('cone', 0, 0.08, 0.67, 0.22, 0.22, 0.3, '#ff8a2a', lamp(5, 0.9))
      for (const s of [-1, 1]) {
        k.put('stub', s * 0.46, -0.44, 0.1, 0.13, 0.13, 0.2, BASALT[2]!, SMOOTH).put(
          'cone',
          s * 0.46,
          -0.44,
          0.29,
          0.13,
          0.13,
          0.2,
          '#ff8a2a',
          lamp(5, 0.9),
        )
      }
      flag(k, 0.24, 0.3, 1.1, 0.5, SULFUR, 0.2)
    },
    { most: 1, shine: [[0, -0.6, 0.3, 1.1]] },
  ),
]

const wonders = [
  thing(
    'Small volcano with big opinions',
    'flat',
    2.5,
    2.6,
    1,
    (k) => {
      // Every story is nine tenths of the one below: that gives a mountain its foot.
      const wide = (z: number) => 2.15 * 0.9 ** (z / 0.2)
      k.put('stub', 0, 0, -0.5, 4.3 / 0.9, 4.3 / 0.9, 0.5, BASALT[2]!)
      for (let i = 0; i < 10; i++) {
        k.put('stub', 0, 0, i * 0.2, wide(i * 0.2) * 2, wide(i * 0.2) * 2, 0.2, BASALT[(i * 2) % 3]!, MATTE, 0)
      }
      k.put('cyl', 0, 0, 1.98, 1.36, 1.36, 0.05, LAVA, HOT).put('cyl', 0, 0, 2.02, 0.8, 0.8, 0.03, '#ffc83a', HOT)
      around(11, 0.72, (x, y, a, i) =>
        k.put('rock', x, y, 1.8, 0.46, 0.4, 0.38 + (i % 3) * 0.12, BASALT[i % 3]!, MATTE, a),
      )
      around(9, 1.5, (x, y, a, i) =>
        k.put('rock', x * (1 + (i % 3) * 0.14), y * (1 + (i % 3) * 0.14), 0.1, 0.5, 0.4, 0.3, BASALT[i % 3]!, MATTE, a),
      )
      for (const [a = 0, l] of [
        [-1.75, 9],
        [-0.8, 6],
        [0.9, 7],
        [2.6, 8],
        [4.0, 5],
      ] as const) {
        let q = a
        const swell = (p: [number, number, number]): [number, number, number] => [p[0] * 1.03, p[1] * 1.03, p[2] * 1.02]
        const at = (i: number, b: number): [number, number, number] => {
          const z = 1.98 - i * 0.21
          const u = wide(Math.max(0, z)) + 0.0
          return [Math.cos(b) * u, Math.sin(b) * u, Math.max(0.02, z)]
        }
        for (let i = 0; i < l; i++) {
          const n = q + (i % 2 !== 0 ? 0.13 : -0.1)
          k.bar('cyl', at(i, q), at(i + 1.08, n), 0.26 - i * 0.012, LAVA, HOT)
          if (i % 3 === 0) {
            k.bar('cyl', swell(at(i + 0.1, q)), swell(at(i + 1, n)), 0.13, '#ffc03a', HOT)
          }
          q = n
        }
        const e = at(l, q)
        k.put('ball', e[0], e[1], e[2], 0.4, 0.4, 0.2, '#ff8a2a', HOT)
      }
      for (const [x, y, z, s] of [
        [0.1, 0, 2.3, 0.24],
        [-0.26, 0.1, 2.44, 0.16],
        [0.36, -0.1, 2.5, 0.13],
      ] as const) {
        k.put('rock', x, y, z, s, s, s, '#ff7a2a', HOT)
      }
      around(7, 2.2, (x, y, a, i) => {
        if (i % 2 !== 0) {
          k.put('leaf', x, y, -0.04, 0.5, 0.5, 0.34, '#5a7a42', MATTE, a)
        }
      })
      k.put('box', 1.7, -1.8, -0.2, 0.05, 0.05, 0.7, TEAK)
      board(k, 1.7, -1.83, 0.4, 0.5, 0.2, '#f4ead4', '#c8342e')
    },
    {
      most: 1,
      shine: [
        [0, -1.8, 0.4, 1.8],
        [1.6, 0.6, 0.4, 1],
        [-1.6, 0.4, 0.4, 1],
      ],
    },
  ),
  thing(
    'Geothermal works',
    'flat',
    2.2,
    2.7,
    1,
    (k) => {
      // The biggest coolant loop in town, run backwards.
      k.put('box', 0, 0, -0.5, 3.6, 2.4, 0.6, BASALT[0]!, BLOCKS)
      for (const [x, y, s] of [
        [-1.1, 0.35, 1],
        [-0.1, 0.5, 0.86],
      ] as const) {
        k.put('stub', x, y, 0.1, 1.1 * s, 1.1 * s, 1.0 * s, '#e8e2d8', SMOOTH)
          .put('stub', x, y, 1.0 * s, 0.98 * s, 0.98 * s, 0.6 * s, '#e8e2d8', SMOOTH)
          .put('stub', x, y, 2.0 * s, 0.94 * s, 0.94 * s, -0.5 * s, '#e8e2d8', SMOOTH)
          .put('tube', x, y, 1.76 * s, 0.94 * s, 0.94 * s, 0.1, TILE, SMOOTH)
          .put('cyl', x, y, 1.99 * s, 0.8 * s, 0.8 * s, 0.03, '#8a8288')
        steam(k, x, y, 1.9 * s, 0.86 * s)
      }
      k.put('house', 1.06, 0.3, 0.1, 1.1, 1.0, 0.9, '#c8c0b8', face(4, 5, 0.9, 0.36, 0.9)).put(
        'barn',
        1.06,
        0.3,
        1.0,
        1.2,
        1.1,
        0.32,
        TILE,
        RIBS,
      )
      for (const [y, c] of [
        [-0.62, '#d8dee4'],
        [-0.84, RUST],
      ] satisfies Array<[number, string]>) {
        k.bar('tube', [-1.6, y, 0.34], [0, y, 0.34], 0.17, c, METAL).bar(
          'tube',
          [0, y, 0.34],
          [1.6, y, 0.34],
          0.17,
          c,
          METAL,
        )
        for (const x of [-1.2, -0.3, 0.6, 1.4]) {
          k.put('ring', x, y, 0.255, 0.24, 0.24, 0.05, IRON, METAL, turned(0, 0, Math.PI / 2)).put(
            'box',
            x,
            y,
            0.1,
            0.06,
            0.1,
            0.2,
            IRON,
          )
        }
      }
      for (const x of [-1.1, -0.1, 1.06]) {
        k.bar('tube', [x, -0.62, 0.34], [x, -0.1, 0.34], 0.15, '#d8dee4', METAL)
      }
      for (const [x, c] of [
        [-0.7, TILE],
        [0.3, '#e8b04a'],
      ] satisfies Array<[number, string]>) {
        k.put('cyl', x, -0.84, 0.4, 0.04, 0.04, 0.2, IRON).put('ring', x, -0.84, 0.6, 0.3, 0.3, 0.06, c)
        for (const a of [0, Math.PI / 2]) {
          k.put('box', x, -0.84, 0.59, 0.26, 0.025, 0.02, c, MATTE, a)
        }
      }
      crack(
        k,
        [
          [-1.7, -1.08],
          [-1.0, -1.02],
          [-0.2, -1.1],
          [0.7, -1.04],
          [1.7, -1.1],
        ],
        0.12,
        0.11,
      )
      board(k, 1.06, -0.22, 0.74, 0.8, 0.15, '#fbfaf4', TILE)
    },
    {
      most: 1,
      shine: [
        [0, -1.3, 0.3, 1.3],
        [1.1, -0.7, 0.3, 0.9],
      ],
    },
  ),
  thing(
    'The forge hammer',
    'flat',
    1.7,
    3.6,
    1,
    (k) => {
      // Quiet hours are between two and four, on the second of February.
      k.put('box', 0, 0, -0.5, 3.0, 2.2, 0.6, BASALT[0]!, BLOCKS).put(
        'box',
        0,
        0,
        0.1,
        2.2,
        1.5,
        0.14,
        BASALT[1]!,
        SMOOTH,
      )
      k.put('taper', 0, 0, 0.24, 1.0, 0.8, 0.36, IRON, METAL)
        .put('taper', 0, 0, 1.0, 1.3, 0.8, -0.42, IRON, METAL)
        .put('box', 0, 0, 0.98, 1.36, 0.74, 0.2, '#4a5058', METAL)
      k.bar('cone', [0.66, 0, 1.06], [1.24, 0, 1.12], 0.46, '#4a5058', METAL).put(
        'box',
        -0.06,
        0,
        1.18,
        0.8,
        0.3,
        0.13,
        '#ff7a2a',
        HOT,
      )
      for (const s of [-1, 1]) {
        k.put('taper', s * 0.98, 0.1, 0.24, 0.4, 0.8, 2.5, BASALT[1]!, BLOCKS).put(
          'box',
          s * 0.62,
          0.1,
          0.24,
          0.1,
          0.16,
          2.5,
          '#b4bcc2',
          METAL,
        )
      }
      k.put('box', 0, 0.1, 2.7, 2.6, 0.9, 0.3, IRON, METAL)
        .put('roof', 0, 0.1, 3.0, 2.8, 1.1, 0.4, TILE)
        .put('cyl', 0, 0.1, 2.3, 0.3, 0.3, 0.46, '#d8dee4', METAL)
        .put('box', 0, 0.06, 1.66, 1.02, 0.72, 0.7, '#5a626a', METAL)
        .put('box', 0, 0.06, 1.56, 0.8, 0.6, 0.12, '#b4bcc2', METAL)
        .put('nut', 0, -0.32, 2.0, 0.3, 0.3, 0.06, '#d8a83a', METAL, FRONT)
      for (const s of [-1, 1]) {
        k.put('stub', s * 1.2, -0.84, 0.1, 0.26, 0.26, 0.3, BASALT[2]!, SMOOTH).put(
          'cone',
          s * 1.2,
          -0.84,
          0.38,
          0.26,
          0.26,
          0.42,
          '#ff8a2a',
          lamp(5, 0.9),
        )
      }
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 - 0.2
        k.put(
          'gem',
          Math.cos(a) * (0.5 + (i % 3) * 0.14),
          Math.sin(a) * (0.4 + (i % 2) * 0.12),
          1.34 + (i % 4) * 0.08,
          0.06,
          0.06,
          0.09,
          '#ffd04a',
          lamp(6, 0.9),
        )
      }
    },
    { most: 1, shine: [[0, -1.2, 0.4, 1.5]] },
  ),
]

// ---------------------------------------------------------------- what moves

const lavaTruck = () =>
  merge([
    ...tires(0.42, 0.18, 0.1),
    ...tires(-0.34, 0.18, 0.1),
    ...tires(-0.1, 0.18, 0.1),
    slab(0.48, 0, 0.12, 0.36, 0.4, 0.32, 0.38, 0.34, WHITE),
    slab(0.5, 0, 0.27, 0.35, 0.405, 0.32, 0.39, 0.14, ...glassy),
    slab(0, 0, 0.12, 1.36, 0.3, 1.36, 0.3, 0.06, '#3a3e44'),
    slab(-0.2, 0, 0.18, 0.7, 0.34, 0.92, 0.43, 0.2, '#4a454a'),
    slab(-0.2, 0, 0.37, 0.84, 0.36, 0.7, 0.26, 0.05, '#ff6a1e', -11),
    orb(-0.3, 0.02, 0.41, 0.24, 0.18, 0.1, '#ffb03a', -11),
    orb(-0.04, -0.05, 0.41, 0.16, 0.14, 0.08, '#3e3a40'),
    ...[-0.5, -0.2, 0.1].flatMap((x) =>
      [-1, 1].map((s) => slab(x, s * 0.19, 0.18, 0.04, 0.03, 0.04, 0.07, 0.21, WHITE, 0, s * 0.03)),
    ),
    box(0.48, 0, 0.46, 0.06, 0.2, 0.035, '#ffb040', -11),
    ...lamps(0.665, 0.14, 0.18, -0.685),
  ])
const drill = () =>
  merge([
    ...[-1, 1].flatMap((s) => [
      slab(-0.08, s * 0.15, 0, 0.62, 0.1, 0.78, 0.1, 0.15, '#2a2c30'),
      ...[-0.34, -0.16, 0.02, 0.2].map((x) => can(x, s * 0.202, 0.07, 0.045, 0.014, 'y', '#8a949e', 8)),
    ]),
    slab(-0.1, 0, 0.13, 0.7, 0.3, 0.6, 0.28, 0.2, WHITE),
    slab(-0.18, 0, 0.32, 0.36, 0.26, 0.28, 0.22, 0.13, ...glassy),
    slab(-0.18, 0, 0.45, 0.3, 0.24, 0.28, 0.22, 0.02, WHITE),
    can(0.26, 0, 0.23, 0.15, 0.06, 'x', '#3a3e44', 12),
    can(0.42, 0, 0.23, 0.15, 0.3, 'x', '#c8d0d6', 8, 0, 0.012),
    ...[0.32, 0.4, 0.48].map((x, i) =>
      hoop(0, 0, 0, 0.115 - i * 0.034, 0.012, '#e8b04a', 10)
        .rotateY(Math.PI / 2)
        .translate(x, 0, 0.23),
    ),
    box(-0.18, 0.06, 0.47, 0.05, 0.05, 0.04, '#ffb040', -11),
    pipe(-0.38, 0.1, 0.3, -0.38, 0.1, 0.52, '#3a3e44', 0.018),
    ...lamps(0.258, 0.13, 0.17, -0.45),
  ])
const cart = () =>
  merge([
    ...tires(0.18, 0.12, 0.05, 0.035),
    ...tires(-0.18, 0.12, 0.05, 0.035),
    slab(0, 0, 0.06, 0.52, 0.24, 0.56, 0.26, 0.05, WHITE),
    orb(0.17, 0, 0.13, 0.2, 0.2, 0.08, WHITE),
    ...rider(-0.08, 0, 0.11, '#f0862e'),
    orb(-0.075, 0, 0.3, 0.09, 0.09, 0.08, '#d8dee4'),
    hoop(0, 0, 0, 0.036, 0.007, '#23262b', 8).rotateY(-1).translate(0.06, 0, 0.21),
    ...lamps(0.275, 0.07, 0.085, -0.275),
  ])
const rides: Array<Ride> = [
  {
    name: 'Lava truck',
    as: 'lorry',
    weight: 3,
    near: lavaTruck,
    far: () =>
      merge([
        box(0.48, 0, 0.06, 0.38, 0.4, 0.4, WHITE),
        box(-0.2, 0, 0.06, 0.92, 0.42, 0.32, '#4a454a'),
        box(-0.2, 0, 0.37, 0.8, 0.34, 0.04, '#ff6a1e', -11),
      ]),
    colors: ['#e8a02e', TILE, '#d8dee4'],
  },
  {
    name: 'Tunnel drill',
    as: 'van',
    weight: 1,
    near: drill,
    far: () =>
      merge([
        box(-0.08, 0, 0, 0.76, 0.4, 0.15, '#2a2c30'),
        box(-0.1, 0, 0.14, 0.66, 0.29, 0.3, WHITE),
        can(0.4, 0, 0.23, 0.15, 0.32, 'x', '#c8d0d6', 6, 0, 0.012),
      ]),
    colors: ['#e8b02e', '#f0702a'],
  },
  {
    name: 'Heat kart',
    as: 'car',
    weight: 2,
    near: cart,
    far: () => merge([box(0, 0, 0.02, 0.56, 0.26, 0.1, WHITE), box(-0.08, 0, 0.1, 0.09, 0.12, 0.24, '#f0862e')]),
    colors: [TILE, '#e8b02e', '#5ac8c0'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Stone boat',
    half: 0.62,
    v: 0.18,
    turn: 0.35,
    wake: 0.4,
    size: 1,
    each: 30,
    most: 2,
    colors: ['#6a646c', '#56505a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.62, 0.1, 0.24, 0.02],
            [-0.3, 0.2, 0.15, -0.08],
            [0.3, 0.2, 0.15, -0.08],
            [0.62, 0.012, 0.28, 0.04],
          ],
          '#4a454a',
          0.08,
          '#8a8288',
        ),
        can(0.3, 0, 0.13, 0.08, 0.1, 'z', '#3a3e44', 8, 0, 0.1),
        peak(0.3, 0, 0.17, 0.07, 0.18, '#ff8a2a', 7, -11),
        peak(0.31, 0.01, 0.17, 0.04, 0.12, '#ffd04a', 6, -11),
        ...rider(-0.22, 0, 0.08, '#d8dee4'),
        orb(-0.215, 0, 0.3, 0.1, 0.1, 0.1, '#d8dee4'),
        pipe(-0.4, 0, 0.1, -0.4, 0, 0.62, '#6a4632', 0.012),
        slab(-0.4, 0, 0.32, 0.012, 0.22, 0.012, 0.36, 0.26, '#c84a2e'),
      ]),
  },
  {
    name: 'Bather',
    half: 0.16,
    v: 0.02,
    turn: 0.2,
    wake: 0,
    size: 1.1,
    each: 12,
    most: 5,
    colors: ['#f4c43a', '#ff7ab0', '#5ac8c0'],
    model: () =>
      merge([
        hoop(0, 0, 0.02, 0.09, 0.03, WHITE),
        orb(-0.01, 0, 0.08, 0.1, 0.12, 0.13, '#c98f68'),
        orb(0, 0, 0.19, 0.075, 0.075, 0.085, '#c98f68'),
        box(0, 0, 0.22, 0.065, 0.065, 0.022, '#fbfaf4'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#d8dee4', '#c84a2e', '#f0862e', '#e8d04a', '#56505a', '#5ac8c0', '#f4ead4', '#8a3a4a'],
  hats: [
    {
      name: 'Heat hood',
      share: 0.22,
      colors: ['#d8dee4'],
      model: () =>
        merge([
          slab(-0.004, 0, 0.29, 0.13, 0.15, 0.1, 0.1, 0.12, WHITE),
          box(0.054, 0, 0.32, 0.02, 0.08, 0.05, '#e8a02e'),
          slab(-0.004, 0, 0.27, 0.15, 0.18, 0.13, 0.15, 0.03, WHITE),
        ]),
    },
    {
      name: 'Flower crown',
      share: 0.2,
      colors: ['#ff7a3a', '#ff7ab0', '#f4e04a'],
      model: () =>
        merge(
          Array.from({ length: 8 }, (_, i) =>
            orb(
              Math.cos((i / 8) * TAU) * 0.044,
              Math.sin((i / 8) * TAU) * 0.044,
              0.374,
              0.034,
              0.034,
              0.028,
              i % 3 === 2 ? '#5a8a42' : WHITE,
            ),
          ),
        ),
    },
    {
      name: 'Miner helmet',
      share: 0.2,
      colors: ['#e8b02e', '#c84a2e'],
      model: () =>
        merge([
          can(0.006, 0, 0.368, 0.056, 0.01, 'z', WHITE, 12),
          orb(0, 0, 0.38, 0.098, 0.094, 0.08, WHITE),
          can(0.05, 0, 0.388, 0.016, 0.018, 'x', '#fff0c0', 8, -11),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'volcano', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
