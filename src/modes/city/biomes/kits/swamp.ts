import { face } from '../../places/houses'
import { type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SMOOTH, STRAW, STRIPES, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ACROSS,
  ALONG,
  around,
  barrel,
  board,
  type Boat,
  chimney,
  type Clothes,
  corners,
  door,
  kit,
  lantern,
  lot,
  type Pack,
  pane,
  post,
  type Ride,
  rope,
  row,
  thing,
  tip,
  tree,
  turned,
} from './parts'
import { angler, can, farBody, glassy, hoop, hullOf, lamps, orb, pipe, rider, tires, WHITE } from './rolling'

/* Swamp: gray wood, tin roofs with rust, moss on everything, and lights where there should be none. */

const GRAY = ['#8a8272', '#7a7264', '#968c7a']
const TIN: Style = RIBS
const RUST = ['#9a7258', '#8f8a80', '#a05a3a', '#7f8a86']
const BOG = ['#5f7038', '#6a7a3e', '#546430']
const VEIL = '#9aa588'
const WISP = '#9ff0b0'
/** The moss that hangs from whatever stands still for a season. */
const veil = (k: Kit, x: number, y: number, z: number, w: number, l: number, a = 0) =>
  k.put('weep', x, y, z - l, w, w, l, VEIL, MATTE, a)
/** A hut's floor over the water, on crooked posts. */
const deck = (k: Kit, w: number, d: number, z: number) => {
  corners(w * 0.84, d * 0.84, (x, y) =>
    k.bar('cyl', [x * 1.06, y * 1.06, -0.6], [x, y, z], 0.085, GRAY[1]!, [0, 0, 0, 2]),
  )
  k.bar('cyl', [-w * 0.42, -d * 0.42, -0.05], [w * 0.42, -d * 0.42, z - 0.05], 0.045, GRAY[1]!).put(
    'box',
    0,
    0,
    z - 0.02,
    w,
    d,
    0.05,
    GRAY[0]!,
    PLANKS,
  )
}
const crooked = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, c: string, lean = 0.05) =>
  k.put('box', x, y, z, w, d, h, c, PLANKS, turned(0, 0, lean))

const trees = [
  tree('Bald cypress', 0.66, 2.55, 5, (k, rng) => {
    k.plant('cypress', 0, 0, -0.04, rng.range(2.1, 2.55), rng.pick(['#6a8a44', '#74864a', '#5f7c40']), {
      second: '#a3ad90',
      bark: '#8f7e6a',
    })
    around(6, 0.42, (x, y, _, i) => k.put('cone', x, y, -0.2, 0.09, 0.09, 0.28 + (i % 3) * 0.09, '#8a7a66'))
  }),
  tree('Mossy live oak', 1.35, 1.75, 3, (k, rng) => {
    k.plant('mossy', 0, 0, -0.03, rng.range(1.5, 1.75), rng.pick(['#4f7036', '#5a7a3c']), {
      second: '#a3ad94',
      bark: '#5d5044',
    })
  }),
  tree(
    'Mangrove',
    0.66,
    1.35,
    3,
    (k, rng) => {
      k.plant('mangrove', 0, 0, -0.06, rng.range(1.15, 1.35), rng.pick(['#4d7a3a', '#5a8440']), { bark: '#7a6450' })
    },
    'shore',
  ),
  tree(
    'Witch tree',
    0.86,
    1.6,
    2,
    (k) => {
      k.plant('witch', 0, 0, -0.03, 1.6, '#5a5044', { second: '#97a38a', bark: '#4f463c' })
        .put('ball', 0.0, -0.085, 0.42, 0.09, 0.05, 0.1, '#231c16')
        .bar('cyl', [0, 0, 0.7], [0.36, 0.16, 1.24], 0.026, '#4f463c')
        .put('cone', 0.42, 0.16, 1.3, 0.03, 0.03, 0.07, '#e8a02e', MATTE, ALONG)
        .put('ball', 0.36, 0.16, 1.3, 0.09, 0.07, 0.11, '#23262b')
    },
    'slope',
    4,
  ),
]

const plants = [
  thing('Cattails', 'shore', 0.32, 0.86, 5, (k, rng) => {
    k.plant('reeds', 0, 0, -0.12, rng.range(0.82, 0.98), rng.pick(['#7f8f4a', '#8f9a5a']), { second: '#6a4226' })
  }),
  thing('Giant lily pads', 'water', 0.62, 0.14, 4, (k) => {
    for (const [x, y, s] of [
      [0, 0, 0.5],
      [0.42, 0.2, 0.34],
      [-0.36, 0.26, 0.4],
      [0.18, -0.4, 0.3],
      [-0.38, -0.22, 0.28],
    ] as const) {
      k.put('tube', x, y, -0.012, s, s, 0.022, '#6a8f44').put('tube', x, y, 0.008, s * 0.88, s * 0.88, 0.006, '#7fa450')
    }
    k.put('agave', 0.42, 0.2, 0.005, 0.2, 0.2, 0.15, '#f4d8e4').put(
      'agave',
      -0.38,
      -0.22,
      0.005,
      0.17,
      0.17,
      0.13,
      '#f8f0c8',
    )
  }),
  thing('Venus flytrap', 'slope', 0.32, 0.6, 2, (k) => {
    k.put('agave', 0, 0, -0.05, 0.56, 0.56, 0.18, '#7f9f4a')
    for (const [x, y, h, a] of [
      [0, 0, 0.42, 0.4],
      [0.14, 0.1, 0.28, 2.2],
      [-0.15, 0.04, 0.32, 4.2],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)]
      k.bar('cyl', [x * 0.4, y * 0.4, 0], [x, y, h], 0.035, '#8aa850')
      for (const q of [-1, 1]) {
        k.put(
          'ball',
          x + c * 0.07,
          y + s * 0.07,
          h + 0.05 + q * 0.055,
          0.22,
          0.2,
          0.05,
          q > 0 ? '#8aa850' : '#8aa850',
          MATTE,
          turned(a, 0, -q * 0.42),
        ).put(
          'ball',
          x + c * 0.075,
          y + s * 0.075,
          h + 0.05 + q * 0.035,
          0.18,
          0.16,
          0.04,
          '#d8405a',
          MATTE,
          turned(a, 0, -q * 0.42),
        )
        for (const u of [-0.06, -0.02, 0.02, 0.06]) {
          k.bar(
            'cone',
            [x + c * 0.16 - s * u, y + s * 0.16 + c * u, h + 0.05 + q * 0.09],
            [x + c * 0.2 - s * u, y + s * 0.2 + c * u, h + 0.05 + q * 0.03],
            0.016,
            '#f0e8b8',
          )
        }
      }
    }
  }),
  thing(
    'Will-o-wisps',
    'slope',
    0.32,
    0.62,
    2,
    (k) => {
      k.plant('grass', 0, 0, -0.08, 0.38, '#5f7038')
      for (const [x, y, z, s] of [
        [0.1, 0.05, 0.46, 0.09],
        [-0.14, 0.1, 0.32, 0.065],
        [0.02, -0.16, 0.56, 0.055],
      ] as const) {
        k.put('ball', x, y, z, s, s, s * 1.2, WISP, lamp(5, 0.35)).put(
          'cone',
          x,
          y,
          z + s * 0.4,
          s * 0.7,
          s * 0.7,
          s * 1.1,
          WISP,
          lamp(5, 0.3),
        )
      }
    },
    { most: 8, shine: [[0, 0, 0, 0.55]] },
  ),
  thing('Bog mushrooms', 'slope', 0.24, 0.26, 3, (k, rng) => {
    for (const [x, y, s] of [
      [0, 0, 1],
      [0.13, 0.07, 0.7],
      [-0.12, 0.08, 0.8],
      [0.04, -0.14, 0.55],
    ] as const) {
      k.put('cyl', x, y, -0.08, 0.05 * s, 0.05 * s, 0.24 * s + 0.04, '#d8d0b4').put(
        'cap',
        x,
        y,
        0.13 * s,
        0.2 * s,
        0.2 * s,
        0.14 * s,
        rng.pick(['#8a7a4a', '#7a5a7a', '#a88a54']),
      )
    }
  }),
  thing('Curtain moss', 'under', 0.5, 0.95, 3, (k) => {
    k.put('leaf', 0, 0, -0.12, 0.92, 0.82, 0.2, BOG[2]!)
    for (let i = 0; i < 5; i++) {
      veil(k, Math.cos(i * 2.4) * 0.28, Math.sin(i * 2.4) * 0.24, 0, 0.34, 0.5 + i * 0.1, i)
    }
  }),
]

const rocks = [
  thing('Rotten log', 'slope', 0.62, 0.34, 4, (k, rng) => {
    k.put('cyl', -0.55, 0, 0.07, 0.28, 0.26, 1.1, '#6a5a46', STRAW, turned(rng.range(-0.1, 0.1), 0, Math.PI / 2)).put(
      'cyl',
      0.545,
      0,
      0.1,
      0.2,
      0.19,
      0.012,
      '#2b2219',
      MATTE,
      ALONG,
    )
    k.put('lumps', -0.1, 0.02, 0.16, 0.7, 0.3, 0.14, BOG[1]!)
    for (const [x, s] of [
      [-0.36, 1],
      [-0.26, 0.7],
      [0.3, 0.9],
    ] as const) {
      k.put('cap', x, -0.13, 0.12, 0.16 * s, 0.13 * s, 0.07 * s, '#d8a860')
    }
  }),
  thing('Cypress knees', 'shore', 0.4, 0.48, 3, (k, rng) => {
    for (let i = 0; i < 7; i++) {
      const [a, r] = [i * 2.4, 0.06 + i * 0.045]
      k.put(
        'cone',
        Math.cos(a) * r,
        Math.sin(a) * r,
        -0.25,
        0.15,
        0.14,
        rng.range(0.42, 0.72),
        i % 2 !== 0 ? '#8a7a66' : '#7a6a56',
        STRAW,
      )
    }
  }),
  thing('Peat hummock', 'slope', 0.6, 0.5, 4, (k) => {
    k.put('heap', 0, 0, -0.12, 1.1, 0.96, 0.44, '#4a3f30')
      .put('lumps', 0, 0.02, 0.1, 0.8, 0.7, 0.24, BOG[0]!)
      .put('tuft', 0.2, 0.1, 0.2, 0.4, 0.4, 0.3, '#8f9a5a')
      .put('tuft', -0.24, -0.1, 0.12, 0.36, 0.36, 0.26, '#a8a45a', MATTE, 2)
  }),
  thing(
    'Sleeping gator stone',
    'slope',
    0.62,
    0.3,
    1,
    (k) => {
      const c = '#6f7a5a'
      k.put('ball', 0, 0, 0.05, 0.62, 0.32, 0.3, c)
        .put('taper', 0.44, 0, 0, 0.42, 0.22, 0.13, c, SMOOTH)
        .put('cone', -0.24, 0, 0.05, 0.24, 0.2, 0.44, c, MATTE, turned(0.2, 0, -Math.PI / 2))
      for (const s of [-1, 1]) {
        k.put('ball', 0.3, s * 0.08, 0.16, 0.08, 0.07, 0.08, c)
      }
      for (let i = 0; i < 5; i++) {
        k.put('spire', -0.26 + i * 0.12, 0, 0.15 - Math.abs(i - 2) * 0.02, 0.08, 0.05, 0.08, '#5a6448')
      }
      k.put('lumps', -0.1, 0.08, 0.12, 0.3, 0.2, 0.1, BOG[1]!)
    },
    { most: 2 },
  ),
]

const props = [
  thing(
    'Ghost lantern',
    'flat',
    0.18,
    0.92,
    4,
    (k) => {
      k.bar('cyl', [0, 0, -0.25], [-0.04, 0, 0.88], 0.055, GRAY[1]!).bar(
        'cyl',
        [-0.04, 0, 0.84],
        [0.15, 0, 0.9],
        0.04,
        GRAY[1]!,
      )
      lantern(k, 0.14, 0, 0.62, 0.09, '#bff0a0', '#33382e', 6)
      veil(k, -0.03, 0, 0.88, 0.2, 0.34)
    },
    { shine: [[0.14, 0, 0, 1]] },
  ),
  thing('Crooked jetty', 'flat', 0.72, 0.42, 3, (k) => {
    for (let i = 0; i < 8; i++) {
      k.put(
        'box',
        -0.6 + i * 0.17,
        0,
        0.12 + (i % 3) * 0.008,
        0.15,
        0.44,
        0.03,
        GRAY[i % 3]!,
        SMOOTH,
        turned(((i % 3) - 1) * 0.07),
      )
    }
    for (const [x, y, h] of [
      [-0.62, -0.22, 0.36],
      [0, 0.23, 0.32],
      [0.64, -0.22, 0.42],
      [0.64, 0.22, 0.3],
    ] as const) {
      k.put('cyl', x, y, -0.6, 0.07, 0.07, h + 0.6, GRAY[1]!)
    }
    k.put('ring', 0.64, -0.22, 0.28, 0.12, 0.12, 0.05, '#c9b07a')
  }),
  thing(
    'Gator warning',
    'flat',
    0.24,
    0.66,
    2,
    (k) => {
      k.bar('box', [0, 0, -0.2], [0.05, 0, 0.6], 0.05, GRAY[1]!).put(
        'box',
        0.02,
        -0.03,
        0.34,
        0.44,
        0.025,
        0.26,
        '#e8c23a',
        PLANKS,
        turned(0, 0, 0.12),
      )
      k.put('ball', -0.02, -0.05, 0.48, 0.22, 0.02, 0.06, '#2f5f34')
        .put('box', 0.1, -0.05, 0.465, 0.13, 0.015, 0.02, '#2f5f34')
        .put('box', 0.1, -0.05, 0.5, 0.12, 0.015, 0.02, '#2f5f34', MATTE, turned(0, 0, -0.25))
      for (const x of [-0.12, -0.06, 0]) {
        k.put('spire', x, -0.05, 0.5, 0.04, 0.02, 0.04, '#2f5f34')
      }
    },
    { most: 4 },
  ),
  thing('Crab traps', 'flat', 0.34, 0.4, 3, (k) => {
    const trap = (x: number, y: number, z: number, a: number) => {
      k.put('box', x, y, z, 0.3, 0.22, 0.02, GRAY[1]!, PLANKS, a)
      for (const u of [-0.14, 0, 0.14]) {
        k.put(
          'ring',
          x + Math.cos(a) * u,
          y + Math.sin(a) * u,
          z + 0.02,
          0.24,
          0.32,
          0.02,
          '#c9a860',
          MATTE,
          turned(a + Math.PI / 2, Math.PI / 2),
        )
      }
      k.bar(
        'box',
        [x - Math.cos(a) * 0.15, y - Math.sin(a) * 0.15, z + 0.15],
        [x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, z + 0.15],
        0.02,
        GRAY[0]!,
      )
    }
    k.put('box', 0, 0, -0.15, 0.5, 0.4, 0.16, GRAY[1]!, PLANKS)
    trap(-0.02, 0.06, 0.02, 0.2)
    trap(0.02, 0.04, 0.2, -0.3)
    k.put('ball', 0.26, -0.2, 0.04, 0.13, 0.13, 0.13, '#e8542a').put(
      'ball',
      0.16,
      -0.26,
      0.03,
      0.1,
      0.1,
      0.1,
      '#f4ede0',
    )
  }),
  thing(
    'Moonshine still',
    'flat',
    0.42,
    0.7,
    1,
    (k) => {
      k.put('tube', -0.12, 0, -0.1, 0.36, 0.36, 0.2, '#8a7a6a', SMOOTH)
        .put('pot', -0.12, 0, 0.06, 0.36, 0.36, 0.42, '#c8743c', METAL)
        .put('cone', -0.12, 0, 0.42, 0.18, 0.18, 0.2, '#c8743c', METAL)
        .bar('cyl', [-0.12, 0, 0.58], [0.2, 0, 0.5], 0.04, '#c8743c', METAL)
      for (let i = 0; i < 5; i++) {
        k.put('ring', 0.24, 0, 0.15 + i * 0.055, 0.2, 0.2, 0.045, '#c8743c', METAL)
      }
      barrel(k, 0.24, 0, -0.06, 0.2)
      k.put('cone', -0.12, -0.16, 0, 0.12, 0.08, 0.14, '#ff9a2e', lamp(4, 0.8))
      for (const x of [0.02, 0.1]) {
        k.put('pot', x, -0.24, -0.02, 0.09, 0.09, 0.14, '#d8d0b4')
      }
    },
    { most: 2 },
  ),
  thing(
    'Mailbox on a post',
    'flat',
    0.18,
    0.62,
    2,
    (k, rng) => {
      k.bar('box', [0, 0, -0.25], [0.04, 0, 0.42], 0.06, GRAY[1]!)
        .put(
          'vault',
          0.04,
          -0.02,
          0.42,
          0.17,
          0.28,
          0.17,
          rng.pick(['#2f6f9a', '#a83a2a', '#7f8a86']),
          METAL,
          Math.PI / 2,
        )
        .put('box', 0.14, -0.02, 0.5, 0.012, 0.03, 0.14, '#e8342a')
        .put('box', 0.04, -0.115, 0.44, 0.08, 0.05, 0.03, '#f4ede0')
    },
    { most: 5 },
  ),
  thing(
    'Scarecrow',
    'flat',
    0.34,
    0.92,
    1,
    (k) => {
      k.put('cyl', 0, 0, -0.2, 0.04, 0.04, 0.9, GRAY[1]!)
        .put('taper', 0, 0, 0.3, 0.26, 0.16, 0.32, '#8a3a2a', STRIPES)
        .bar('cyl', [-0.32, 0, 0.56], [0.32, 0, 0.56], 0.05, '#8a3a2a')
        .put('ball', 0, 0, 0.72, 0.18, 0.17, 0.2, '#d8c08a', STRAW)
        .put('cyl', 0, 0, 0.8, 0.34, 0.34, 0.015, '#5a4a34')
        .put('cone', 0, 0, 0.8, 0.2, 0.2, 0.17, '#5a4a34')
      for (const s of [-1, 1]) {
        k.put('tuft', s * 0.34, 0, 0.5, 0.13, 0.13, 0.1, '#d8b454').put(
          'ball',
          s * 0.04,
          -0.08,
          0.74,
          0.026,
          0.02,
          0.03,
          '#1c1a18',
        )
      }
      k.put('tuft', 0, 0, 0.36, 0.2, 0.2, -0.16, '#d8b454')
        .put('ball', 0.26, 0, 0.62, 0.09, 0.06, 0.08, '#23262b')
        .put('cone', 0.32, 0, 0.62, 0.025, 0.025, 0.05, '#e8a02e', MATTE, ALONG)
    },
    { most: 2 },
  ),
  thing('Net on poles', 'flat', 0.56, 0.72, 2, (k) => {
    for (const x of [-0.5, 0, 0.5]) {
      k.bar('cyl', [x, 0, -0.25], [x * 1.04, 0.03, 0.7], 0.045, GRAY[1]!)
    }
    for (let i = 0; i < 9; i++) {
      k.bar(
        'box',
        [-0.5 + i * 0.125, 0, 0.62 - 0.05 * Math.sin((i * Math.PI) / 4) ** 2],
        [-0.48 + i * 0.12, -0.03, 0.14],
        0.008,
        '#d8d0b4',
      )
    }
    for (let j = 0; j < 4; j++) {
      rope(k, [-0.5, -0.01, 0.62 - j * 0.14], [0.5, -0.01, 0.62 - j * 0.14], 0.04, 0.008, '#d8d0b4', 4)
    }
    row(5, 0.86, (x, i) => k.put('ball', x, -0.03, 0.13, 0.06, 0.06, 0.06, i % 2 !== 0 ? '#e8542a' : '#f0c22a'))
  }),
]

const houses = [
  lot('Fishing shack', 1.2, 1.25, 1.25, 5, (k, rng) => {
    const c = rng.pick(GRAY)
    deck(k, 1.12, 1.1, 0.3)
    crooked(k, 0, 0.14, 0.33, 0.82, 0.68, 0.48, c, 0.03)
    k.put('wedge', 0.01, 0.12, 0.8, 1.02, 0.96, 0.22, rng.pick(RUST), TIN)
    door(k, -0.16, -0.2, 0.33, '#5f7f7a', 0.2, 0.36)
    pane(k, 0.2, -0.2, 0.48, 0.17, 0.16, GRAY[2])
    k.put('box', 0.2, -0.24, 0.42, 0.22, 0.05, 0.03, GRAY[1]!)
    chimney(k, 0.28, 0.3, 0.8, 0.42, '#7a7264', 0.09, METAL)
    for (const s of [-0.07, 0.07]) {
      k.bar('cyl', [-0.16 + s, -0.74, -0.2], [-0.16 + s, -0.54, 0.34], 0.025, GRAY[1]!)
    }
    for (let i = 0; i < 4; i++) {
      k.put('box', -0.16, -0.7 + i * 0.045, 0.0 + i * 0.1, 0.16, 0.02, 0.02, GRAY[0]!)
    }
    barrel(k, 0.42, -0.4, 0.33, 0.15, '#7a6a56')
    k.bar('cyl', [0.5, -0.5, 0.34], [0.46, -0.24, 0.86], 0.012, '#c9a860')
  }),
  lot(
    'House on stilts',
    1.3,
    2.06,
    1.9,
    4,
    (k, rng) => {
      const c = rng.pick(['#8fa39a', '#a8a08a', '#9a8f9a'])
      deck(k, 1.26, 1.22, 0.62)
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.52, -0.5, -0.1], [s * 0.52, 0.5, 0.56], 0.04, GRAY[1]!)
      }
      k.put('house', 0, 0.16, 0.65, 0.96, 0.74, 0.5, c, face(0, 6, 0.5, 0.34, 0.7)).put(
        'roof',
        0,
        0.02,
        1.13,
        1.24,
        1.26,
        0.46,
        rng.pick(RUST),
        TIN,
      )
      row(4, 1.06, (x) => post(k, x, -0.5, 0.65, 1.2, 0.045, '#d8d0bc'))
      k.bar('box', [-0.54, -0.52, 0.82], [0.14, -0.52, 0.82], 0.03, '#d8d0bc')
      row(6, 0.64, (x) => k.put('box', x - 0.2, -0.52, 0.65, 0.02, 0.02, 0.17, '#d8d0bc'))
      for (let i = 0; i < 7; i++) {
        k.put('box', 0.36, -0.66 - i * 0.05, 0.56 - i * 0.09, 0.3, 0.09, 0.025, GRAY[0]!)
      }
      for (const s of [-1, 1]) {
        k.bar('box', [0.36 + s * 0.15, -0.6, 0.6], [0.36 + s * 0.15, -1.0, -0.12], 0.03, GRAY[1]!)
      }
      k.put('box', -0.3, -0.3, 0.66, 0.16, 0.14, 0.1, GRAY[1]!).put(
        'box',
        -0.3,
        -0.24,
        0.74,
        0.16,
        0.03,
        0.16,
        GRAY[1]!,
      )
      lantern(k, 0.14, -0.5, 0.98, 0.07, '#ffd890', '#33382e')
      veil(k, -0.56, 0.3, 1.16, 0.2, 0.4)
    },
    { shine: [[0, -0.8, 0.2, 0.7]] },
  ),
  lot(
    'Bait shop',
    1.7,
    1.35,
    1.3,
    1,
    (k) => {
      deck(k, 1.6, 1.24, 0.26)
      k.put('box', -0.1, 0.16, 0.29, 1.16, 0.74, 0.52, '#5f8f8a', PLANKS).put(
        'box',
        -0.1,
        -0.22,
        0.76,
        1.26,
        0.05,
        0.34,
        '#d8c89a',
        PLANKS,
      )
      board(k, -0.1, -0.26, 0.82, 1.06, 0.22, '#d8c89a', '#a83a2a')
      k.put('wedge', -0.1, 0.16, 0.8, 1.26, 0.8, 0.14, RUST[2]!, TIN).put(
        'wedge',
        -0.1,
        -0.38,
        0.62,
        1.2,
        0.36,
        0.1,
        RUST[1]!,
        TIN,
      )
      door(k, -0.42, -0.22, 0.29, '#a83a2a')
      pane(k, 0.12, -0.22, 0.42, 0.42, 0.2, '#d8c89a')
      // The one that got away came back as a sign.
      for (const x of [-0.28, 0.08]) {
        k.put('box', x, 0.05, 0.84, 0.03, 0.03, 0.26, '#8a8674')
      }
      k.put('ball', -0.1, 0.05, 1.18, 0.7, 0.16, 0.26, '#7fa8b8')
        .put(
          'tri',
          -0.52,
          0.05,
          1.18,
          0.24,
          0.24,
          0.04,
          '#7fa8b8',
          SMOOTH,
          turned(0, Math.PI / 2, 0).multiply(turned(Math.PI / 2)),
        )
        .put('ball', 0.14, -0.03, 1.22, 0.06, 0.03, 0.06, '#1c1a18')
        .bar('cyl', [0.18, 0.05, 1.16], [0.42, 0.05, 1.5], 0.015, '#d8d0b4')
      k.put('box', 0.64, -0.1, 0.29, 0.26, 0.24, 0.42, '#f4ede0', SMOOTH).put(
        'box',
        0.64,
        -0.225,
        0.44,
        0.2,
        0.012,
        0.1,
        '#2f7fb0',
      )
      barrel(k, 0.62, -0.42, 0.29, 0.15, '#7a6a56')
    },
    { most: 2, shine: [[0, -0.8, 0.3, 0.9]] },
  ),
  lot(
    'Juke joint',
    1.9,
    1.5,
    1.35,
    1,
    (k) => {
      deck(k, 1.8, 1.4, 0.26)
      crooked(k, 0, 0.2, 0.29, 1.4, 0.82, 0.56, '#8a4a3a', 0.015)
      k.put('roof', 0, 0.1, 0.82, 1.74, 1.3, 0.44, RUST[0]!, TIN)
      row(5, 1.6, (x) => post(k, x, -0.54, 0.29, 0.86, 0.045, GRAY[1]!))
      k.put('box', 0, -0.225, 0.29, 0.3, 0.03, 0.4, '#ffc878', lamp(1.8, 0.03))
      for (const s of [-1, 1]) {
        pane(k, s * 0.44, -0.22, 0.46, 0.24, 0.2, '#d8c89a')
      }
      ;['#ff5a6a', '#ffd23a', '#5ae0a0', '#6ab4ff'].forEach((c, i) =>
        k.put(
          'box',
          -0.45 + i * 0.3,
          -0.565,
          0.98,
          0.2,
          0.03,
          0.16,
          c,
          lamp(3.4, 0.25),
          turned(0, 0, (i % 2 !== 0 ? 1 : -1) * 0.1),
        ),
      )
      rope(k, [-0.82, -0.57, 0.88], [0.82, -0.57, 0.88], 0.1, 0.01, '#33382e', 9, (x, y, z, i) =>
        k.put('ball', x, y, z - 0.03, 0.05, 0.05, 0.06, ['#ffd878', '#ff8a5a', '#8af0a0'][i % 3]!, lamp(4.5, 0.2)),
      )
      k.put('tube', 0.62, -0.42, 0.29, 0.16, 0.16, 0.34, '#c9973f', PLANKS).put(
        'cyl',
        0.62,
        -0.42,
        0.63,
        0.24,
        0.24,
        0.02,
        GRAY[0]!,
      )
      k.put('box', -0.6, -0.42, 0.29, 0.3, 0.14, 0.2, '#5a3a24', PLANKS)
    },
    {
      most: 1,
      shine: [
        [0, -1, 0.3, 1.2],
        [0.7, -0.9, 0.3, 0.7],
        [-0.7, -0.9, 0.3, 0.7],
      ],
    },
  ),
  lot(
    'Witch hut',
    1.1,
    1.1,
    2.0,
    1,
    (k) => {
      // On legs. On whose legs, nobody asks.
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.24, 0.02, 0.52], [s * 0.34, -0.12, 0.26], 0.1, '#c8963c').bar(
          'cyl',
          [s * 0.34, -0.12, 0.28],
          [s * 0.3, 0.04, 0.0],
          0.075,
          '#c8963c',
        )
        for (const a of [-2.4, -1.57, -0.8]) {
          k.bar(
            'cone',
            [s * 0.3, 0.04, 0.03],
            [s * 0.3 + Math.cos(a) * 0.24, 0.04 + Math.sin(a) * 0.24, -0.06],
            0.08,
            '#c8963c',
          )
        }
      }
      crooked(k, 0, 0.04, 0.5, 0.74, 0.68, 0.5, GRAY[1]!, -0.05)
      k.put('spire', 0.02, 0.04, 0.96, 1.08, 1.0, 0.74, '#5a5a4a', STRAW).put(
        'cone',
        0.1,
        0.04,
        1.6,
        0.17,
        0.17,
        0.36,
        '#5a5a4a',
        STRAW,
        tip(0.4, 0.5),
      )
      k.put('arch', 0.02, -0.31, 0.5, 0.3, 0.05, 0.42, GRAY[2]!, SMOOTH).put(
        'box',
        0.02,
        -0.32,
        0.5,
        0.18,
        0.03,
        0.3,
        '#4a2f5a',
        PLANKS,
      )
      k.put('tube', 0.26, -0.32, 0.8, 0.14, 0.14, 0.03, '#a8f08a', lamp(3.4, 0.15), turned(0, Math.PI / 2))
      chimney(k, -0.24, 0.16, 1.1, 0.42, '#7a7264', 0.12)
      veil(k, -0.44, -0.2, 1.02, 0.22, 0.42)
      veil(k, 0.44, 0.2, 1.02, 0.22, 0.5, 2)
      k.put('pot', 0.44, -0.46, -0.02, 0.26, 0.26, 0.22, '#23262b', METAL).put(
        'tube',
        0.44,
        -0.46,
        0.15,
        0.15,
        0.15,
        0.02,
        '#8af07a',
        lamp(4, 0.5),
      )
      for (const [x, z] of [
        [0.4, 0.19],
        [0.47, 0.22],
      ] as const) {
        k.put('ball', x, -0.46, z, 0.05, 0.05, 0.05, '#8af07a', lamp(3, 0.4))
      }
    },
    {
      most: 1,
      shine: [
        [0.44, -0.6, 0.2, 0.8],
        [0, -0.7, 0.2, 0.5],
      ],
    },
  ),
  lot(
    'Swamp chapel',
    1.3,
    1.6,
    2.1,
    1,
    (k) => {
      deck(k, 1.16, 1.5, 0.26)
      k.put('house', 0, 0.18, 0.29, 0.8, 1.0, 0.56, '#d8d4c4', face(3, 6, 0.56, 0.3, 0.8)).put(
        'roof',
        0,
        0.18,
        0.83,
        1.12,
        0.98,
        0.5,
        RUST[1]!,
        TIN,
        Math.PI / 2,
      )
      k.put('box', 0, -0.36, 0.29, 0.38, 0.34, 0.98, '#d8d4c4', PLANKS)
        .put('spire', 0, -0.36, 1.26, 0.5, 0.46, 0.62, RUST[1]!, TIN)
        .put('box', 0, -0.36, 1.86, 0.02, 0.02, 0.2, GRAY[1]!)
        .put('box', 0, -0.36, 1.97, 0.1, 0.02, 0.02, GRAY[1]!)
      k.put('box', 0, -0.545, 0.29, 0.2, 0.02, 0.36, '#6a4a34', PLANKS)
        .put('arch', 0, -0.54, 0.9, 0.24, 0.03, 0.26, GRAY[2]!, SMOOTH)
        .put('cap', 0, -0.5, 0.96, 0.12, 0.12, 0.12, '#c8943c', METAL)
      veil(k, 0.48, -0.1, 0.9, 0.2, 0.5)
      veil(k, -0.48, 0.4, 0.9, 0.2, 0.4)
    },
    { most: 1 },
  ),
  lot(
    'Gumbo kitchen',
    1.35,
    1.2,
    1.2,
    2,
    (k) => {
      deck(k, 1.26, 1.1, 0.26)
      k.put('box', 0, 0.28, 0.29, 1.1, 0.42, 0.52, '#c8963c', PLANKS)
      corners(1.08, 0.9, (x, y) => {
        if (y < 0) {
          post(k, x, y, 0.29, 0.8, 0.05, GRAY[1]!)
        }
      })
      k.put('wedge', 0, 0.02, 0.78, 1.36, 1.14, 0.2, RUST[3]!, TIN)
      pane(k, 0, 0.07, 0.44, 0.6, 0.24, '#d8c89a') // It has been on since 1911.
      k.put('pot', 0, -0.26, 0.34, 0.44, 0.44, 0.36, '#23262b', METAL)
        .put('tube', 0, -0.26, 0.64, 0.27, 0.27, 0.02, '#b8642a')
        .put('cone', 0, -0.26, 0.29, 0.26, 0.26, 0.12, '#ff8a2a', lamp(4.5, 0.8))
      k.bar('cyl', [0.03, -0.24, 0.6], [0.2, -0.2, 0.96], 0.025, '#c9a06a')
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.4, -0.3, 0.29, 0.13, 0.13, 0.15, '#a83a2a')
      }
      board(k, 0, -0.5, 0.82, 0.66, 0.14, '#d8c89a', '#a83a2a')
    },
    { most: 2, shine: [[0, -0.4, 0.3, 1]] },
  ),
  lot(
    'Swamp museum of lost tools',
    1.6,
    1.3,
    1.45,
    1,
    (k) => {
      // Everything that ever fell down the sump.
      deck(k, 1.5, 1.2, 0.3)
      k.put('house', -0.06, 0.18, 0.33, 1.2, 0.7, 0.5, '#6f7f74', face(3, 6, 0.5, 0.34, 0.8)).put(
        'barn',
        -0.06,
        0.18,
        0.82,
        1.34,
        0.94,
        0.44,
        RUST[1]!,
        TIN,
      )
      board(k, -0.06, -0.295, 0.86, 0.9, 0.18, '#d8c89a', '#33382e')
      door(k, -0.06, -0.18, 0.33, '#c8963c')
      k.put('nut', 0.6, -0.36, 0.33, 0.3, 0.3, 0.13, '#a05a3a', METAL)
        .put('hex', -0.52, -0.38, 0.33, 0.05, 0.05, 0.34, '#23262b', METAL)
        .bar('hex', [-0.52, -0.38, 0.66], [-0.3, -0.38, 0.68], 0.05, '#23262b', METAL)
        .put('flute', 0.26, -0.4, 0.33, 0.1, 0.1, 0.34, '#b8963c', METAL, tip(1, 0.2))
      k.put('flute', -0.4, 0.18, 1.18, 0.16, 0.16, 0.36, '#9aa2a8', METAL, tip(2, 0.3))
    },
    { most: 1, shine: [[0, -0.8, 0.3, 0.8]] },
  ),
]

const wonders = [
  thing(
    'The sunken paddle steamer',
    'flat',
    3.1,
    3.2,
    1,
    (k) => {
      // Ran aground in 1888. The band never stopped.
      const w = '#e4dcc8'
      k.put('hull', 0.1, 0, -0.55, 5.4, 1.7, 0.84, '#8a3a2e', SMOOTH, turned(0.06, 0.05, -0.03)).put(
        'box',
        -0.1,
        0,
        0.26,
        4.5,
        1.6,
        0.08,
        GRAY[0]!,
        PLANKS,
        turned(0.06, 0.05, -0.03),
      )
      k.put('house', -0.2, 0, 0.32, 3.4, 1.2, 0.5, w, face(0, 6, 0.5, 0.3, 0.8))
        .put('box', -0.1, 0, 0.82, 4.2, 1.56, 0.06, w, PLANKS)
        .put('house', -0.2, 0, 0.88, 2.8, 0.94, 0.46, w, face(0, 6, 0.46, 0.3, 0.8))
        .put('box', -0.1, 0, 1.34, 3.5, 1.3, 0.06, w, PLANKS)
        .put('house', 0.5, 0, 1.4, 0.7, 0.6, 0.4, w, face(1, 6, 0.4, 0.24, 1))
        .put('hip', 0.5, 0, 1.8, 0.86, 0.76, 0.2, RUST[2]!, TIN)
      for (const y of [-0.74, 0.74]) {
        row(12, 4.0, (x) => post(k, x - 0.1, y, 0.3, 0.84, 0.035, w))
        row(10, 3.2, (x) => post(k, x - 0.1, y * 0.84, 0.86, 1.36, 0.03, w))
        k.put('box', -0.1, y, 0.48, 4.1, 0.02, 0.03, w).put('box', -0.1, y * 0.84, 1.04, 3.3, 0.02, 0.03, w)
      }
      for (const y of [-0.24, 0.24]) {
        k.put('cyl', 1.1, y, 1.3, 0.2, 0.2, 1.5, '#33342f').put(
          'gear',
          1.1,
          y,
          2.72,
          0.36,
          0.36,
          0.12,
          '#c8943c',
          METAL,
        )
      }
      k.bar('cyl', [-2.5, -0.7, 0.6], [-2.5, 0.7, 0.6], 0.16, '#33342f')
      for (const y of [-0.62, 0, 0.62]) {
        k.put('ring', -2.5, y - 0.035, 0.6, 1.44, 1.44, 0.07, '#a83a2a', MATTE, ACROSS)
        around(10, 0.68, (x, z) => k.bar('box', [-2.5, y, 0.6], [-2.5 + x, y, 0.6 + z], 0.05, '#a83a2a'))
      }
      around(10, 0.66, (x, z, a) =>
        k.put('box', -2.5 + x, 0, 0.58 + z, 0.26, 1.3, 0.04, '#c8463a', PLANKS, turned(0, 0, -a)),
      )
      for (const [x, y, z] of [
        [1.7, -0.7, 0.86],
        [-1.2, 0.7, 1.36],
        [0.2, -0.6, 1.36],
        [-1.9, -0.7, 0.86],
      ] as const) {
        veil(k, x, y, z, 0.34, 0.6, x)
      }
      rope(k, [-1.7, -0.78, 0.82], [1.8, -0.78, 0.82], 0.12, 0.012, '#33382e', 12, (x, y, z) =>
        k.put('ball', x, y, z - 0.04, 0.07, 0.07, 0.08, '#ffd878', lamp(5, 0.2)),
      )
      k.put('lumps', 2.0, -0.5, -0.1, 1.2, 0.9, 0.5, BOG[0]!).put('lumps', -1.2, 0.9, -0.1, 1.4, 0.8, 0.5, BOG[1]!)
    },
    {
      most: 1,
      shine: [
        [0, -1.1, 0.3, 1.2],
        [1.6, -1, 0.3, 0.9],
        [-1.6, -1, 0.3, 0.9],
      ],
    },
  ),
  thing(
    'Old Gus',
    'flat',
    2.6,
    1.6,
    1,
    (k) => {
      // The biggest alligator there never was. You can walk in at the front.
      const [c, b] = ['#5f7f4a', '#c9c088']
      k.put('ball', 0.7, 0, 0.42, 2.6, 1.5, 1.3, c)
        .put('box', -0.9, 0, -0.3, 1.8, 0.86, 0.52, b, SMOOTH)
        .put('box', -0.9, 0, 0.2, 1.8, 0.9, 0.08, '#d8706a', SMOOTH)
        .put('box', -0.86, 0, 0.66, 1.9, 0.94, 0.3, c, SMOOTH, turned(0, 0, 0.24))
        .put('ball', -1.76, 0, 1.12, 0.4, 0.8, 0.3, c)
      for (const s of [-1, 1]) {
        row(8, 1.6, (x) =>
          k
            .put('cone', -0.9 + x, s * 0.38, 0.26, 0.13, 0.1, 0.2, '#f4f0e0')
            .put('cone', -0.9 + x, s * 0.42, 0.8 - x * 0.24, 0.13, 0.1, -0.2, '#f4f0e0'),
        )
        k.put('ball', -0.1, s * 0.36, 1.06, 0.42, 0.34, 0.42, c)
          .put('ball', -0.24, s * 0.4, 1.12, 0.26, 0.24, 0.28, '#f0d84a', lamp(2.4, 0.15))
          .put('ball', -0.33, s * 0.42, 1.12, 0.1, 0.1, 0.24, '#1c1a18')
          .put('ball', -1.84, s * 0.2, 1.26, 0.14, 0.14, 0.08, '#3f5a34')
        for (const x of [0.2, 1.4]) {
          k.put('ball', x, s * 0.62, 0.2, 0.62, 0.52, 0.62, c).put(
            'box',
            x - 0.2,
            s * 0.74,
            -0.15,
            0.56,
            0.4,
            0.22,
            c,
            SMOOTH,
          )
        }
      }
      for (let i = 0; i < 9; i++) {
        for (const s of [-1, 1]) {
          k.put('spire', 0.2 + i * 0.24, s * 0.17, 0.98 - (i - 2) ** 2 * 0.012, 0.22, 0.12, 0.22, '#4a6a3a', MATTE)
        }
      }
      k.bar('cone', [1.7, 0, 0.3], [2.6, 0.5, 0.0], 0.86, c)
      for (const s of [-1, 1]) {
        k.put('cyl', -2.05, s * 0.42, -0.3, 0.06, 0.06, 0.95, GRAY[1]!)
      }
      board(k, -2.08, 0, 0.4, 0.9, 0.22, '#e8c23a', '#33382e', -Math.PI / 2)
      k.put('box', -1.94, 0, -0.3, 0.3, 0.7, 0.4, GRAY[0]!, PLANKS)
    },
    { most: 1, shine: [[-1.6, -0.9, 0.3, 1.1]] },
  ),
]

// ---------------------------------------------------------------- what moves

const mudtruck = () =>
  merge([
    // Lifted. How high? Yes.
    box(0, 0, 0.19, 0.78, 0.2, 0.05, '#23262b'),
    slab(0, 0, 0.24, 0.84, 0.32, 0.84, 0.32, 0.1, WHITE),
    slab(0.29, 0, 0.34, 0.25, 0.3, 0.24, 0.28, 0.06, WHITE),
    slab(0.04, 0, 0.34, 0.25, 0.31, 0.17, 0.27, 0.13, ...glassy),
    box(0.03, 0, 0.47, 0.18, 0.27, 0.02, WHITE),
    ...[-1, 1].map((s) => box(-0.26, s * 0.15, 0.34, 0.34, 0.02, 0.07, WHITE)),
    box(-0.42, 0, 0.34, 0.02, 0.32, 0.07, WHITE),
    pipe(-0.09, 0.13, 0.33, -0.09, 0.13, 0.6, '#c9ced4', 0.014),
    pipe(-0.09, -0.13, 0.33, -0.09, -0.13, 0.6, '#c9ced4', 0.014),
    box(0.06, 0, 0.5, 0.03, 0.22, 0.035, '#fff4d0', -16),
    box(-0.26, 0, 0.35, 0.26, 0.22, 0.1, '#7a6a4a'),
    orb(-0.24, 0.03, 0.47, 0.2, 0.1, 0.1, '#5f7038'),
    ...lamps(0.42, 0.12, 0.27, -0.43),
    ...tires(0.27, 0.15, 0.14, 0.09),
    ...tires(-0.27, 0.15, 0.14, 0.09),
  ])
const crawfish = () =>
  merge([
    slab(0, 0, 0.09, 1.3, 0.36, 1.3, 0.36, 0.06, '#33382e'),
    slab(0.48, 0, 0.14, 0.3, 0.38, 0.28, 0.36, 0.15, WHITE),
    slab(0.47, 0, 0.29, 0.27, 0.36, 0.2, 0.32, 0.14, ...glassy),
    box(0.46, 0, 0.43, 0.22, 0.33, 0.02, WHITE),
    box(-0.16, 0, 0.15, 0.94, 0.4, 0.26, '#c8d0c8'),
    box(-0.16, 0, 0.41, 0.96, 0.42, 0.02, '#8a9490'),
    ...[-1, 1].map((s) => box(-0.16, s * 0.203, 0.2, 0.8, 0.008, 0.14, '#d8463a')),
    // The driver swears it was that size.
    orb(-0.16, 0, 0.5, 0.42, 0.16, 0.14, '#d8342a'),
    orb(0.08, 0, 0.5, 0.2, 0.15, 0.13, '#d8342a'),
    ...[0, 1, 2].map((i) => orb(-0.36 - i * 0.07, 0, 0.5 - i * 0.02, 0.1, 0.14 - i * 0.02, 0.1, '#c02a22')),
    ...[-1, 1].flatMap((s) => [
      pipe(0.1, s * 0.06, 0.5, 0.2, s * 0.15, 0.54, '#d8342a', 0.02),
      orb(0.27, s * 0.14, 0.56, 0.16, 0.08, 0.08, '#e84a3a'),
      pipe(0.16, s * 0.03, 0.56, 0.24, s * 0.04, 0.64, '#d8342a', 0.006),
      ...[0, 1, 2].map((i) => pipe(-0.04 - i * 0.09, s * 0.06, 0.48, -0.06 - i * 0.1, s * 0.17, 0.43, '#c02a22', 0.01)),
    ]),
    ...lamps(0.625, 0.14, 0.18, -0.655),
    ...tires(0.46, 0.165, 0.09, 0.06),
    ...tires(-0.4, 0.165, 0.09, 0.08),
  ])
const rides: Array<Ride> = [
  {
    name: 'Mud truck',
    as: 'car',
    weight: 4,
    near: mudtruck,
    far: () => farBody(0.84, 0.36, 0.5),
    colors: ['#8a4a34', '#4f6f7a', '#6f7a4a', '#c8963c', '#8f8a80'],
  },
  {
    name: 'Crawfish truck',
    as: 'lorry',
    weight: 2,
    near: crawfish,
    far: () => merge([farBody(1.3, 0.4, 0.4), orb(-0.14, 0, 0.48, 0.6, 0.2, 0.14, '#d8342a')]),
    colors: ['#f4ede0', '#c8963c'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Airboat',
    half: 0.5,
    v: 0.62,
    turn: 0.6,
    wake: 0.8,
    size: 1,
    each: 26,
    most: 2,
    colors: ['#8fa39a', '#c8963c', '#5f7f8a'],
    model: () =>
      merge([
        slab(-0.02, 0, -0.03, 0.82, 0.4, 0.92, 0.42, 0.09, WHITE),
        slab(0.45, 0, -0.01, 0.06, 0.4, 0.1, 0.42, 0.09, WHITE, 0.4, 0.03),
        box(-0.02, 0, 0.055, 0.86, 0.38, 0.012, '#6a6a5a'),
        hoop(0, 0, 0, 0.2, 0.012, '#23262b', 16)
          .rotateY(Math.PI / 2)
          .translate(-0.42, 0, 0.36),
        hoop(0, 0, 0, 0.12, 0.006, '#23262b', 14)
          .rotateY(Math.PI / 2)
          .translate(-0.42, 0, 0.36),
        ...[0, 1, 2, 3].map((i) =>
          pipe(
            -0.42,
            Math.cos(i * 0.785) * 0.2,
            0.36 + Math.sin(i * 0.785) * 0.2,
            -0.42,
            -Math.cos(i * 0.785) * 0.2,
            0.36 - Math.sin(i * 0.785) * 0.2,
            '#33382e',
            0.005,
          ),
        ),
        box(-0.36, 0, 0.36, 0.012, 0.34, 0.035, '#c9973f'),
        box(-0.3, 0, 0.26, 0.14, 0.14, 0.14, '#4a4f4a'),
        ...[-1, 1].flatMap((s) => [
          pipe(-0.24, s * 0.12, 0.06, -0.38, s * 0.12, 0.3, '#33382e', 0.012),
          slab(-0.5, s * 0.09, 0.2, 0.09, 0.012, 0.09, 0.012, 0.32, '#c8463a'),
        ]),
        pipe(-0.1, 0.08, 0.06, -0.1, 0.08, 0.28, '#33382e', 0.01),
        pipe(-0.1, -0.08, 0.06, -0.1, -0.08, 0.28, '#33382e', 0.01),
        box(-0.1, 0, 0.28, 0.13, 0.2, 0.025, '#33382e'),
        ...rider(-0.1, 0, 0.3, '#c8963c'),
        ...rider(0.16, 0.08, 0.08, '#5f7f8a'),
        ...rider(0.16, -0.08, 0.08, '#a83a2a'),
      ]),
  },
  {
    name: 'Swamp pirogue',
    half: 0.5,
    v: 0.16,
    turn: 0.5,
    wake: 0.2,
    size: 1,
    each: 22,
    most: 3,
    colors: ['#6f7a5a', '#8a8272'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.5, 0.07, 0.11, 0.02],
            [-0.2, 0.12, 0.08, -0.03],
            [0.2, 0.12, 0.08, -0.03],
            [0.5, 0.05, 0.12, 0.04],
          ],
          '#a89a80',
          0.01,
          '#5a5444',
        ),
        ...angler(-0.18, 0, 0.05, '#7f8a4a', [-0.12, 0, 0.105], [0.34, 0.1, 0.5], '#c9a860'),
        pipe(0.34, 0.1, 0.5, 0.42, 0.12, 0.02, '#e8e4d8', 0.002),
        box(0.12, 0, 0.03, 0.12, 0.1, 0.08, '#d8463a'),
        pipe(0.42, 0, 0.1, 0.44, 0, 0.34, '#33382e', 0.007),
        orb(0.44, 0, 0.36, 0.06, 0.06, 0.07, '#ffd878', 0.6),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#7f8a5a', '#a83a2a', '#5f7f8a', '#c8963c', '#8a8272', '#4f5f4a', '#6a4a6a', '#d8d0bc', '#3f5f7a'],
  hats: [
    {
      name: 'Fishing hat',
      share: 0.3,
      colors: ['#8a8a5a', '#a89a70', '#5f7f7a'],
      model: () =>
        merge([
          can(0, 0, 0.36, 0.078, 0.022, 'z', WHITE, 11, 0, 0.05),
          can(0, 0, 0.388, 0.05, 0.04, 'z', WHITE, 10, 0, 0.042),
          ...[0.6, 2.4, 4.4].map((a) =>
            orb(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.378, 0.014, 0.014, 0.018, '#e8542a'),
          ),
        ]),
    },
    {
      name: 'Trucker cap',
      share: 0.35,
      colors: ['#a83a2a', '#3f5f7a', '#5f7038', '#c8963c'],
      model: () =>
        merge([
          orb(-0.004, 0, 0.372, 0.092, 0.088, 0.084, WHITE),
          slab(0.055, 0, 0.363, 0.055, 0.076, 0.05, 0.06, 0.008, WHITE),
          slab(0.036, 0, 0.375, 0.02, 0.05, 0.012, 0.04, 0.026, '#f4ede0'),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'swamp', trees, plants, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
