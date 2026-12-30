import { face } from '../../places/houses'
import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SMOOTH, STRAW, STRIPES } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ACROSS,
  ALONG,
  around,
  board,
  type Boat,
  type Clothes,
  corners,
  crate,
  door,
  fire,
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
import {
  can,
  cloth,
  farBody,
  glassy,
  HEAD,
  hoop,
  hullOf,
  lamps,
  orb,
  paddler,
  peak,
  pipe,
  rider,
  tires,
  WHITE,
} from './rolling'

/* Jungle: everything is on stilts, everything has moss on it, and something is looking at you. */

const BARK = '#6a5540'
const BAMBOO = '#b9a24e'
const LEAF = ['#2f6b34', '#3b7a38', '#28592f', '#4a8a3c']
const HAY = '#b0904e'
const TEAK = '#7a5030'
const OLD = ['#7d8068', '#8a8c74', '#6f735c']
const MOSS = '#5a8a3a'
const moss = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number) =>
  k.put('lumps', x, y, z, w, d, h, MOSS)
/** A pole with knots in it. */
const cane = (k: Kit, a: [number, number, number], b: [number, number, number], t = 0.05, c = BAMBOO) => {
  k.bar('cyl', a, b, t, c, [0, 0, 0.6, 2])
  for (const u of [0.25, 0.5, 0.75]) {
    k.put(
      'cyl',
      a[0] + (b[0] - a[0]) * u,
      a[1] + (b[1] - a[1]) * u,
      a[2] + (b[2] - a[2]) * u - 0.008,
      t * 1.25,
      t * 1.25,
      0.016,
      '#8f7a34',
    )
  }
}
/** What holds a crown up: fins at the foot of the trunk. */
const fins = (k: Kit, n: number, r: number, h: number, t: number, c: string, z = -0.15) =>
  around(n, r * 0.5, (x, y, a) => k.put('wedge', x, y, z, t, r, h, c, MATTE, a - Math.PI / 2 + Math.PI))

const trees = [
  tree('Canopy giant', 1.35, 3.5, 3, (k, rng) => {
    k.plant('kapok', 0, 0, -0.03, rng.range(3, 3.5), rng.pick(['#3b7a38', '#2f6b34', '#4a8a3c']), { bark: '#9c917c' })
  }),
  tree('Banana plant', 0.74, 1.4, 4, (k, rng) => {
    k.plant('banana', 0, 0, -0.03, rng.range(1.2, 1.4), rng.pick(['#5f9a3a', '#6aa63e', '#74ac48']), {
      second: '#a08a4a',
      bark: '#8a9a55',
    })
    k.bar('cyl', [0.03, -0.03, 0.6], [0.2, -0.2, 0.52], 0.022, '#7a8a3a')
    for (let i = 0; i < 3; i++) {
      k.put('lumps', 0.2, -0.2, 0.42 - i * 0.075, 0.13 - i * 0.02, 0.13 - i * 0.02, 0.09, '#d8c23a')
    }
    k.put('onion', 0.2, -0.2, 0.3, 0.07, 0.07, -0.12, '#8a2f4a')
  }),
  tree('Strangler fig', 1.15, 2.4, 2, (k, rng) => {
    k.plant('fig', 0, 0, -0.03, rng.range(2.1, 2.4), rng.pick(['#35702f', '#3b7a38', '#2f6b34']), { bark: '#8d8271' })
  }),
  tree('Tree fern', 0.74, 1.45, 3, (k, rng) => {
    k.plant('treefern', 0, 0, -0.03, rng.range(1.15, 1.45), rng.pick(['#4f8a3a', '#5a9440']), {
      second: '#7a5c38',
      bark: '#4a3828',
    })
  }),
  tree('Walking palm', 0.86, 2, 2, (k, rng) => {
    around(8, 0.3, (x, y) => k.bar('cyl', [x, y, -0.12], [0, 0, 0.56], 0.03, '#8a7356'))
    k.plant('palm', 0, 0, 0.1, 1.9, rng.pick(['#3f7f3a', '#4a8a40']), { second: '#8a7a4a', bark: '#97815f', wide: 0.9 })
  }),
  tree('Cacao tree', 0.52, 1.25, 2, (k, rng) => {
    k.plant('laurel', 0, 0, -0.03, 1.25, rng.pick(['#3a6f38', '#417a3c']), { bark: '#5f4a3a' })
    for (const [a, z, c] of [
      [0.3, 0.3, '#d8862a'],
      [2.2, 0.42, '#a8382a'],
      [3.9, 0.22, '#d8a62a'],
      [5.2, 0.5, '#a8382a'],
    ] satisfies Array<[number, number, string]>) {
      k.put('pumpkin', Math.cos(a) * 0.05, Math.sin(a) * 0.05, z - 0.05, 0.07, 0.07, 0.14, c)
    }
  }),
]

const plants = [
  thing('Elephant ears', 'slope', 0.46, 0.66, 4, (k, rng) => {
    k.put('banana', 0, 0, -0.08, 0.86, 0.86, 0.72, rng.pick(['#3f8a48', '#4a9a4a']))
      .put('banana', 0.08, 0.06, -0.06, 0.5, 0.5, 0.56, '#5fae52', MATTE, 1.7)
      .plant('fern', 0.1, -0.12, -0.04, 0.24, '#4f8a3a')
  }),
  thing('Heliconia', 'slope', 0.32, 0.86, 3, (k, rng) => {
    k.put('banana', 0, 0, -0.07, 0.56, 0.56, 0.82, '#3f8a3c')
    const c = rng.pick(['#e2342a', '#e8722a'])
    for (const [x, y, h] of [
      [0.03, -0.06, 0.8],
      [-0.12, 0.02, 0.62],
    ] as const) {
      k.put('cyl', x, y, -0.05, 0.016, 0.016, h, '#6f9142')
      for (let i = 0; i < 4; i++) {
        k.put(
          'horn',
          x + (i % 2 !== 0 ? 0.05 : -0.05),
          y - 0.02,
          h - 0.3 + i * 0.07,
          0.17,
          0.3,
          0.07,
          i % 3 !== 0 ? c : '#f0c22a',
          MATTE,
          i % 2 !== 0 ? 0 : Math.PI,
        )
      }
    }
  }),
  thing(
    'Corpse lily',
    'slope',
    0.38,
    0.17,
    1,
    (k) => {
      around(5, 0.21, (x, y, a) =>
        k
          .put('ball', x, y, 0.03, 0.38, 0.32, 0.1, '#b8342a', MATTE, a)
          .put('cyl', x * 1.1, y * 1.1, 0.075, 0.06, 0.06, 0.012, '#f0c8a8')
          .put('cyl', x * 0.8 + y * 0.35, y * 0.8 - x * 0.35, 0.07, 0.04, 0.04, 0.012, '#f0c8a8'),
      )
      k.put('cyl', 0, 0, -0.12, 0.2, 0.2, 0.14, '#7a3a2a')
        .put('ring', 0, 0, 0.02, 0.32, 0.32, 0.13, '#c84a34')
        .put('cyl', 0, 0, 0.0, 0.2, 0.2, 0.09, '#4a1614')
      around(6, 0.06, (x, y) => k.put('cone', x, y, 0.08, 0.03, 0.03, 0.08, '#e8b04a'))
    },
    { most: 3 },
  ),
  thing('Pitcher plants', 'slope', 0.3, 0.42, 2, (k, rng) => {
    k.put('agave', 0, 0, -0.05, 0.52, 0.52, 0.2, '#5f9a4a')
    for (const [x, y, s] of [
      [0, 0, 1],
      [0.15, 0.06, 0.8],
      [-0.13, 0.08, 0.86],
      [0.04, -0.15, 0.7],
    ] as const) {
      k.put('pot', x, y, -0.02, 0.12 * s, 0.12 * s, 0.32 * s, '#8aa83a')
        .put('ring', x, y, 0.29 * s, 0.11 * s, 0.11 * s, 0.03, '#c8344a')
        .put('ball', x, y + 0.06 * s, 0.36 * s, 0.13 * s, 0.03, 0.12 * s, rng.chance(0.5) ? '#c8344a' : '#8aa83a')
    }
  }),
  thing('Bird of paradise', 'slope', 0.3, 0.72, 2, (k) => {
    k.put('agave', 0, 0, -0.06, 0.54, 0.54, 0.56, '#4a8a4a')
    for (const [x, y, h, a] of [
      [0.05, -0.05, 0.6, 0.3],
      [-0.1, 0.03, 0.5, 2.6],
    ] as const) {
      k.put('cyl', x, y, -0.05, 0.022, 0.022, h + 0.05, '#6f9142').bar(
        'cone',
        [x, y, h],
        [x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, h + 0.03],
        0.05,
        '#8a3a5a',
      )
      for (const q of [-0.35, 0, 0.35]) {
        k.bar(
          'cone',
          [x, y, h],
          [x + Math.cos(a) * q * 0.2, y + Math.sin(a) * q * 0.2, h + 0.17],
          0.045,
          q !== 0 ? '#f0862a' : '#3a5ad8',
        )
      }
    }
  }),
  thing('Curtain of vines', 'cliff', 0.75, 1.5, 4, (k, rng) => {
    moss(k, 0, -0.02, 1.26, 1.36, 0.36, 0.24)
    row(6, 1.1, (x, i) => {
      const l = rng.range(0.6, 1.35)
      k.put('weep', x, -0.07, 1.4 - l, 0.36, 0.2, l, LEAF[(i + 1) % 4]!, MATTE, i).put(
        'cyl',
        x + 0.06,
        -0.1,
        1.38 - l * 1.05,
        0.025,
        0.025,
        l * 1.05,
        '#4f7a34',
      )
    })
    k.put('posy', 0, -0.02, 1.26, 1.36, 0.36, 0.24, '#e85a8a')
  }),
  thing('Hanging lianas', 'under', 0.52, 1.2, 3, (k, rng) => {
    k.put('leaf', 0, 0, -0.14, 0.95, 0.85, 0.24, LEAF[1]!)
    for (let i = 0; i < 5; i++) {
      const [x, y, l] = [Math.cos(i * 2.4) * 0.26, Math.sin(i * 2.4) * 0.22, rng.range(0.6, 1.15)]
      k.put('weep', x, y, -l, 0.32, 0.32, l, LEAF[i % 4]!, MATTE, i).put(
        'cyl',
        x,
        y,
        -l - 0.03,
        0.028,
        0.028,
        l,
        '#5a7a3a',
      )
    }
  }),
]

const rocks = [
  thing('Mossy boulder', 'slope', 0.5, 0.55, 4, (k, rng) => {
    k.put('rock', 0, 0, -0.16, 0.9, 0.78, 0.7, rng.pick(OLD))
    moss(k, 0.02, 0.03, 0.34, 0.66, 0.56, 0.24)
    moss(k, -0.32, -0.12, -0.06, 0.4, 0.36, 0.2)
    k.put('banana', 0.36, 0.1, -0.06, 0.34, 0.34, 0.36, LEAF[3]!)
  }),
  thing(
    'Stone head',
    'slope',
    0.58,
    0.98,
    1,
    (k) => {
      const c = OLD[1]!
      k.put('rock', 0, 0.02, -0.25, 0.98, 0.94, 0.5, OLD[2]!)
        .put('taper', 0, 0, 0.86, 0.9, 0.86, -0.95, c, SMOOTH)
        .put('ball', 0, 0, 0.82, 0.84, 0.8, 0.34, c)
      k.put('box', 0, -0.03, 0.62, 0.88, 0.84, 0.1, OLD[2]!, SMOOTH)
        .put('box', 0, -0.4, 0.3, 0.17, 0.14, 0.26, c, SMOOTH)
        .put('ball', 0, -0.41, 0.32, 0.26, 0.14, 0.12, c)
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.21, -0.36, 0.5, 0.2, 0.12, 0.1, '#b8bba0')
          .put('ball', s * 0.21, -0.41, 0.5, 0.06, 0.05, 0.06, '#3a3c30')
          .put('box', s * 0.21, -0.38, 0.55, 0.25, 0.08, 0.04, OLD[2]!, SMOOTH)
          .put('cyl', s * 0.42, 0, 0.36, 0.2, 0.2, 0.08, OLD[2]!, MATTE, ALONG)
      }
      k.put('ball', 0, -0.36, 0.17, 0.36, 0.12, 0.1, OLD[0]!).put('box', 0, -0.42, 0.165, 0.3, 0.02, 0.012, '#3a3c30')
      moss(k, 0.14, 0.1, 0.86, 0.6, 0.6, 0.16)
    },
    { most: 3 },
  ),
  thing('Fallen column', 'slope', 0.72, 0.7, 2, (k) => {
    k.put('cyl', -0.36, 0.14, -0.2, 0.34, 0.34, 0.84, OLD[1]!, RIBS)
      .put('box', -0.36, 0.14, -0.2, 0.46, 0.46, 0.26, OLD[0]!, SMOOTH)
      .put('shard', -0.36, 0.14, 0.56, 0.32, 0.32, 0.16, OLD[1]!)
    k.put('cyl', -0.12, -0.2, 0.1, 0.32, 0.32, 0.62, OLD[1]!, RIBS, turned(0.12, 0, Math.PI / 2)).put(
      'box',
      0.6,
      -0.12,
      -0.12,
      0.2,
      0.46,
      0.42,
      OLD[0]!,
      SMOOTH,
      0.12,
    )
    moss(k, 0.2, -0.16, 0.2, 0.44, 0.26, 0.12)
    moss(k, -0.36, 0.14, 0.02, 0.62, 0.56, 0.12)
  }),
  thing(
    'Carved slab',
    'slope',
    0.36,
    0.98,
    1,
    (k) => {
      k.put('box', 0, 0, -0.25, 0.56, 0.18, 1.12, OLD[1]!, SMOOTH, turned(0, 0.06)).put(
        'vault',
        0,
        -0.05,
        0.84,
        0.56,
        0.18,
        0.14,
        OLD[1]!,
        SMOOTH,
      )
      for (let r = 0; r < 4; r++) {
        for (let i = 0; i < 3; i++) {
          const z = 0.16 + r * 0.17
          const x = (i - 1) * 0.16
          if ((r + i) % 3 === 0) {
            k.put('ring', x, -0.1 - z * 0.06, z + 0.06, 0.12, 0.12, 0.04, OLD[2]!, MATTE, turned(0, Math.PI / 2))
          } else {
            k.put('box', x, -0.095 - z * 0.06, z, 0.11, 0.05, (r + i) % 2 !== 0 ? 0.05 : 0.11, OLD[2]!, SMOOTH)
          }
        }
      }
      moss(k, 0.1, 0, 0.88, 0.4, 0.26, 0.12)
      moss(k, -0.2, -0.05, -0.05, 0.44, 0.34, 0.16)
    },
    { most: 3 },
  ),
  thing('Root over stone', 'slope', 0.62, 0.95, 2, (k) => {
    k.put('box', 0, 0, -0.25, 0.8, 0.6, 0.72, OLD[0]!, BLOCKS).put(
      'box',
      0.1,
      0.05,
      0.46,
      0.5,
      0.42,
      0.2,
      OLD[1]!,
      BLOCKS,
      0.1,
    )
    for (const [x, y, a] of [
      [0.44, -0.2, 0],
      [-0.44, -0.1, 3],
      [0.1, -0.36, 4.6],
      [-0.2, 0.36, 1.8],
    ] as const) {
      k.bar('cyl', [0.02, 0.02, 0.72], [x * 0.9, y * 0.95, 0.48], 0.09, BARK)
        .bar('cyl', [x * 0.9, y * 0.95, 0.5], [x * 1.02, y * 1.08, 0.05], 0.08, BARK)
        .bar(
          'cyl',
          [x * 1.02, y * 1.08, 0.08],
          [x * 1.02 + Math.cos(a) * 0.14, y * 1.08 + Math.sin(a) * 0.14, -0.1],
          0.07,
          BARK,
        )
    }
    k.put('cyl', 0.02, 0.02, 0.6, 0.12, 0.12, 0.3, BARK).put('leaf', 0.02, 0.02, 0.72, 0.6, 0.6, 0.32, LEAF[1]!)
  }),
]

const props = [
  thing(
    'Tiki torch',
    'flat',
    0.13,
    0.86,
    5,
    (k) => {
      cane(k, [0, 0, -0.2], [0, 0, 0.62], 0.045)
      k.put('cone', 0, 0, 0.72, 0.15, 0.15, -0.2, HAY, STRAW)
        .put('cone', 0, 0, 0.7, 0.1, 0.1, 0.18, '#ff9a2e', lamp(5, 0.9))
        .put('cone', 0.01, 0, 0.7, 0.06, 0.06, 0.11, '#ffe07a', lamp(5, 1.1))
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing('Bamboo fence', 'flat', 0.6, 0.5, 4, (k, rng) => {
    row(9, 1.1, (x) =>
      k
        .put('cyl', x, 0, -0.2, 0.075, 0.075, rng.range(0.6, 0.7), BAMBOO, [0, 0, 0.6, 0])
        .put('cone', x, 0, 0.4, 0.075, 0.075, rng.range(0.08, 0.14), '#d6c27a'),
    )
    for (const z of [0.12, 0.32]) {
      k.put('box', 0, -0.03, z, 1.16, 0.03, 0.035, '#6f5a34')
    }
  }),
  thing(
    'Tiki idol',
    'flat',
    0.24,
    1.02,
    2,
    (k, rng) => {
      const c = rng.pick(['#7a5030', '#8a5a34'])
      k.put('cyl', 0, 0, -0.2, 0.34, 0.34, 1.0, c, STRAW).put('box', 0, -0.13, 0.22, 0.26, 0.1, 0.13, '#2b1a10', SMOOTH)
      row(4, 0.18, (x) => k.put('box', x, -0.175, 0.23, 0.035, 0.02, 0.1, '#f0e6cc', SMOOTH))
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.085, -0.14, 0.56, 0.13, 0.13, 0.05, '#f0e6cc', MATTE, ACROSS.clone().invert())
          .put('cyl', s * 0.085, -0.17, 0.56, 0.055, 0.055, 0.04, '#d8342a', lamp(3, 0.2), ACROSS.clone().invert())
          .put('box', s * 0.09, -0.15, 0.64, 0.15, 0.08, 0.04, c, SMOOTH, turned(0, 0, s * 0.3))
      }
      k.put('box', 0, -0.17, 0.4, 0.07, 0.1, 0.18, c, SMOOTH)
        .put('taper', 0, 0, 0.98, 0.4, 0.4, -0.2, '#c8342a', STRIPES)
        .put('banana', 0, 0, 0.88, 0.4, 0.4, 0.2, '#d8a62a')
    },
    { most: 4 },
  ),
  thing(
    'Rope bridge',
    'flat',
    1.3,
    0.62,
    2,
    (k) => {
      const n = 13
      for (const s of [-1, 1]) {
        for (const e of [-1, 1]) {
          post(k, e * 1.18, s * 0.2, -0.4, 0.6, 0.07, TEAK)
        }
        rope(k, [-1.18, s * 0.2, 0.56], [1.18, s * 0.2, 0.56], 0.16, 0.025, '#c9b07a', 8)
        for (let i = 1; i < 8; i++) {
          const u = i / 8
          const x = -1.18 + u * 2.36
          const d = 4 * u * (1 - u)
          k.bar('box', [x, s * 0.2, 0.56 - 0.16 * d], [x, s * 0.17, 0.16 - 0.12 * d], 0.012, '#c9b07a')
        }
      }
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        k.put(
          'box',
          -1.18 + u * 2.36,
          0,
          0.13 - 0.12 * 4 * u * (1 - u),
          0.13,
          0.38,
          0.025,
          i === 4 ? '#a8743c' : TEAK,
          SMOOTH,
          i === 4 ? 0.25 : 0,
        )
      }
    },
    { most: 2 },
  ),
  thing(
    'Drums',
    'flat',
    0.36,
    0.42,
    1,
    (k) => {
      for (const [x, y, w, h, c] of [
        [0, 0.05, 0.28, 0.4, '#a8342a'],
        [0.24, -0.1, 0.22, 0.28, '#2f7a6a'],
        [-0.24, -0.08, 0.2, 0.34, '#d8962a'],
      ] satisfies Array<[number, number, number, number, string]>) {
        k.put('taper', x, y, h - 0.02, w, w, -h - 0.05, c, STRIPES)
          .put('tube', x, y, h - 0.03, w * 1.08, w * 1.08, 0.035, '#f0e2c4')
          .put('tube', x, y, h * 0.55, w, w, 0.02, '#f0e2c4')
      }
    },
    { most: 3 },
  ),
  thing(
    'Fruit stand',
    'flat',
    0.62,
    0.86,
    2,
    (k) => {
      legs(k, 0.94, 0.5, 0.66, 0.05, BAMBOO, -0.2)
      k.put('box', 0, 0, 0.24, 1.0, 0.56, 0.04, TEAK, PLANKS)
        .put('roof', 0, 0, 0.62, 1.16, 0.8, 0.26, HAY, STRAW)
        .put('box', 0, -0.24, 0.05, 0.96, 0.03, 0.2, '#6f8a3a', STRIPES)
      for (const [x, c] of [
        [-0.36, '#e8c832'],
        [-0.12, '#e2542a'],
        [0.12, '#8a3a6a'],
        [0.36, '#7ab43a'],
      ] satisfies Array<[number, string]>) {
        for (const [a, b] of [
          [-0.05, -0.12],
          [0.05, -0.12],
          [0, -0.02],
          [0, -0.09],
        ] as const) {
          k.put('ball', x + a, b, b === -0.09 ? 0.39 : 0.325, 0.095, 0.095, 0.1, c)
        }
      }
      k.put('lumps', 0.32, 0.05, 0.42, 0.12, 0.1, 0.2, '#e8c832')
    },
    { most: 3 },
  ),
  thing('Hammock', 'flat', 0.72, 0.66, 2, (k, rng) => {
    for (const s of [-1, 1]) {
      cane(k, [s * 0.58, 0, -0.2], [s * 0.66, 0, 0.62], 0.055)
    }
    k.put('sag', 0, 0, 0.2, 0.96, 0.4, 0.5, rng.pick(['#e85a4a', '#2f8f9a', '#e8b23a']), STRIPES)
    for (const s of [-1, 1]) {
      for (const y of [-0.17, 0.17]) {
        k.bar('box', [s * 0.46, y, 0.42], [s * 0.645, 0, 0.54], 0.012, '#e6d8b0')
      }
    }
  }),
  thing(
    'Explorer camp',
    'flat',
    0.72,
    0.62,
    1,
    (k) => {
      k.put('roof', -0.1, 0.12, -0.03, 0.96, 0.72, 0.6, '#b8a46a', SMOOTH, Math.PI / 2 - 0.2).put(
        'spire',
        -0.03,
        -0.32,
        0,
        0.3,
        0.06,
        0.42,
        '#2b2a1e',
        MATTE,
        -0.2,
      )
      crate(k, 0.5, -0.02, -0.02, 0.24)
      crate(k, 0.52, 0.02, 0.17, 0.17, '#9a7a4a', 0.4)
      fire(k, 0.3, -0.46, 0, 0.17)
      k.put('cyl', 0.5, -0.02, 0.17, 0.02, 0.02, 0.1, '#23252a')
    },
    { most: 2, shine: [[0.3, -0.46, 0, 0.8]] },
  ),
  thing(
    'Beware sign',
    'flat',
    0.24,
    0.62,
    1,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.06, 0.05, 0.6, TEAK)
        .put('box', 0, -0.03, 0.26, 0.42, 0.03, 0.3, '#c9a864', PLANKS, turned(0, 0, 0.08))
        .put('ball', 0, -0.055, 0.44, 0.13, 0.03, 0.12, '#f4ede0')
        .put('box', 0, -0.055, 0.345, 0.08, 0.03, 0.05, '#f4ede0', SMOOTH)
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.03, -0.07, 0.445, 0.035, 0.02, 0.04, '#23201c').bar(
          'box',
          [-s * 0.13, -0.055, 0.29],
          [s * 0.13, -0.055, 0.34],
          0.022,
          '#f4ede0',
        )
      }
      k.put('ring', 0.07, 0, 0.02, 0.16, 0.16, 0.04, '#6aa03a')
        .put('ring', 0.05, 0, 0.055, 0.12, 0.12, 0.04, '#7ab44a')
        .put('ball', 0.12, -0.05, 0.1, 0.06, 0.08, 0.05, '#7ab44a')
    },
    { most: 2 },
  ),
]

/** A floor on stilts, and the ladder up. */
const stilts = (k: Kit, w: number, d: number, z: number, ladder = -0.3) => {
  legs(k, w * 0.86, d * 0.86, z, 0.07, TEAK)
  for (const y of [-d * 0.43, d * 0.43]) {
    k.bar('cyl', [-w * 0.43, y, 0.04], [w * 0.43, y, z - 0.05], 0.035, TEAK)
  }
  k.put('box', 0, 0, z - 0.02, w, d, 0.05, '#8f6338', PLANKS)
  for (const s of [-0.07, 0.07]) {
    k.bar('cyl', [ladder + s, -d / 2 - 0.2, -0.15], [ladder + s, -d / 2, z + 0.05], 0.025, BAMBOO)
  }
  const n = Math.round(z / 0.09)
  for (let i = 1; i < n; i++) {
    k.put('box', ladder, -d / 2 - 0.2 * (1 - i / n), z * (i / n), 0.15, 0.02, 0.018, BAMBOO)
  }
}
const rail = (k: Kit, x0: number, x1: number, y: number, z: number) => {
  k.bar('cyl', [x0, y, z + 0.17], [x1, y, z + 0.17], 0.025, BAMBOO)
  const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 0.16))
  for (let i = 0; i <= n; i++) {
    k.put('cyl', x0 + ((x1 - x0) * i) / n, y, z, 0.022, 0.022, 0.17, BAMBOO)
  }
}

const houses = [
  lot('Stilt hut', 1.15, 1.35, 1.42, 5, (k, rng) => {
    stilts(k, 1.06, 1.0, 0.4)
    k.put('box', 0, 0.1, 0.43, 0.8, 0.66, 0.46, rng.pick(['#b99a5c', '#a88a50', '#c0a468']), STRAW)
      .put('roof', 0, 0.06, 0.84, 1.16, 1.14, 0.58, HAY, STRAW)
      .put('box', 0, 0.06, 1.38, 1.18, 0.1, 0.05, '#8a6c38', STRAW)
    k.put('box', -0.14, -0.23, 0.43, 0.2, 0.03, 0.34, '#5a3820', PLANKS)
    pane(k, 0.2, -0.23, 0.58, 0.15, 0.15, TEAK)
    rail(k, 0.0, 0.5, -0.47, 0.43)
    rail(k, -0.5, -0.44, -0.47, 0.43)
    corners(0.8, 0.66, (x, y) => k.put('cyl', x, y + 0.1, 0.42, 0.05, 0.05, 0.46, BAMBOO))
  }),
  lot(
    'Tree house',
    1.5,
    1.5,
    3.05,
    3,
    (k, rng) => {
      k.put('cyl', 0, 0.12, -0.3, 0.32, 0.32, 1.9, BARK)
      fins(k, 5, 0.5, 0.6, 0.08, BARK)
      for (const a of [0.6, 2.4, 3.9, 5.5]) {
        k.bar('cyl', [0, 0.12, 0.5], [Math.cos(a) * 0.5, Math.sin(a) * 0.5 + 0.06, 0.96], 0.06, TEAK)
      }
      k.put('tube', 0, 0, 0.94, 1.36, 1.3, 0.06, '#8f6338', PLANKS)
      k.put('box', 0.1, 0.1, 1.0, 0.74, 0.66, 0.5, '#b08850', PLANKS).put(
        'roof',
        0.1,
        0.1,
        1.48,
        0.96,
        0.98,
        0.4,
        HAY,
        STRAW,
      )
      k.put('box', -0.04, -0.23, 1.0, 0.19, 0.03, 0.34, '#2f7a6a', PLANKS)
      pane(k, 0.28, -0.23, 1.15, 0.14, 0.15, TEAK)
      for (let i = 0; i < 14; i++) {
        const a = 3.5 + (i / 13) * 4.2
        if (a > 4.3 && a < 4.7) {
          continue
        }
        k.put('cyl', Math.cos(a) * 0.64, Math.sin(a) * 0.61, 1.0, 0.022, 0.022, 0.18, BAMBOO)
      }
      for (const s of [-0.07, 0.07]) {
        k.bar('cyl', [-0.16 + s, -0.72, -0.12], [-0.16 + s, -0.62, 1.1], 0.022, '#c9b07a')
      }
      for (let i = 1; i < 10; i++) {
        k.put('box', -0.16, -0.71 + i * 0.009, i * 0.1, 0.15, 0.02, 0.02, BAMBOO)
      }
      const c = rng.pick(LEAF)
      k.bar('cyl', [-0.1, 0.45, 0.7], [-0.36, 0.42, 2.5], 0.15, BARK)
        .bar('cyl', [0.1, 0.5, 0.7], [0.36, 0.5, 2.55], 0.13, BARK)
        .put('oak', -0.02, 0.36, 2.0, 1.75, 1.5, 1.05, c)
      lantern(k, -0.5, -0.36, 1.06, 0.08, '#ffc86a', TEAK)
    },
    { shine: [[-0.4, -0.6, 0.2, 0.8]] },
  ),
  lot('Round hut', 1.15, 1.15, 1.28, 4, (k, rng) => {
    k.put('tube', 0, 0, -0.5, 1.04, 1.04, 0.54, '#8a7a5a', SMOOTH)
      .put('drum', 0, 0, 0.02, 0.82, 0.82, 0.5, rng.pick(['#c49a5e', '#b8864e']), [-15, 0.5, 99, 0])
      .put('tube', 0, 0, 0.3, 0.83, 0.83, 0.08, '#8a3a2a', STRIPES)
      .put('thatch', 0, 0, 0.42, 1.22, 1.22, 0.78, HAY, STRAW)
      .put('thatch', 0, 0, 0.92, 0.44, 0.44, 0.34, '#9a7c42', STRAW)
      .put('arch', 0, -0.4, 0.02, 0.34, 0.08, 0.46, TEAK, SMOOTH)
      .put('box', 0, -0.41, 0.02, 0.2, 0.04, 0.3, '#2b1e14', [0.8, 0, 0.8, 0])
    k.put('pot', 0.42, -0.36, 0, 0.17, 0.17, 0.22, '#a8623c')
  }),
  lot(
    'Long house',
    2.3,
    1.5,
    1.5,
    1,
    (k) => {
      // The village meets here, and nobody brings an agenda.
      stilts(k, 2.2, 1.2, 0.32, 0)
      k.put('box', 0, 0.1, 0.35, 1.94, 0.84, 0.44, '#a8743c', PLANKS)
      k.put('roof', 0, 0.05, 0.7, 2.3, 1.36, 0.74, HAY, STRAW).put(
        'box',
        0,
        0.05,
        1.4,
        2.34,
        0.12,
        0.06,
        '#8a6c38',
        STRAW,
      )
      for (const s of [-1, 1]) {
        k.put('horn', s * 1.14, 0.05, 1.32, 0.3, 0.5, 0.3, TEAK, MATTE, s > 0 ? 0 : Math.PI)
        for (const u of [0.42, 0.78]) {
          pane(k, s * u, -0.32, 0.48, 0.17, 0.17, TEAK)
        }
      }
      k.put('box', 0, -0.33, 0.35, 0.3, 0.03, 0.38, '#5a3820', PLANKS)
      rail(k, 0.2, 1.06, -0.57, 0.35)
      rail(k, -1.06, -0.2, -0.57, 0.35)
      for (const [x, c] of [
        [-0.2, '#d8342a'],
        [0.2, '#e8b23a'],
      ] satisfies Array<[number, string]>) {
        k.put('ball', x, -0.35, 0.68, 0.12, 0.05, 0.17, c)
          .put('ball', x - 0.025, -0.38, 0.7, 0.03, 0.02, 0.03, '#23201c')
          .put('ball', x + 0.025, -0.38, 0.7, 0.03, 0.02, 0.03, '#23201c')
      }
    },
    { most: 1, shine: [[0, -1, 0.3, 0.9]] },
  ),
  lot(
    'Juice bar',
    1.5,
    1.2,
    1.76,
    2,
    (k) => {
      foot(k, 1.42, 1.08, TEAK, 0.06, PLANKS)
      legs(k, 1.2, 0.86, 0.78, 0.07, BAMBOO, 0)
      k.put('hip', 0, 0, 0.74, 1.5, 1.2, 0.4, HAY, STRAW)
      k.put('box', 0, -0.26, 0.06, 1.14, 0.2, 0.34, BAMBOO, RIBS)
        .put('box', 0, -0.28, 0.4, 1.24, 0.3, 0.04, '#8f6338', PLANKS)
        .put('box', 0, 0.34, 0.06, 1.16, 0.05, 0.66, '#7a9a4a', PLANKS)
      for (const z of [0.34, 0.54]) {
        k.put('box', 0, 0.28, z, 1.0, 0.1, 0.02, TEAK)
        row(8, 0.88, (x, i) =>
          k.put(
            'cyl',
            x,
            0.27,
            z + 0.02,
            0.05,
            0.05,
            0.12,
            ['#e85a4a', '#e8b23a', '#6ab44a', '#d85a9a', '#4aa8c8'][i % 5]!,
            [0.4, 0.05, 0.3, 0],
          ),
        )
      }
      // A pineapple with a straw. It is a real straw.
      k.put('ball', 0, 0, 1.28, 0.34, 0.34, 0.44, '#e0a82e')
        .put('agave', 0, 0, 1.4, 0.34, 0.34, 0.26, LEAF[3]!)
        .bar('cyl', [0.08, 0, 1.42], [0.24, 0, 1.76], 0.035, '#e85a4a')
      row(4, 0.9, (x) =>
        k.put('cyl', x, -0.5, 0, 0.035, 0.035, 0.24, TEAK).put('cyl', x, -0.5, 0.24, 0.13, 0.13, 0.03, '#e85a4a'),
      )
      rope(k, [-0.6, -0.44, 0.76], [0.6, -0.44, 0.76], 0.06, 0.01, '#5a4a34', 7, (x, y, z) =>
        k.put('ball', x, y, z - 0.03, 0.05, 0.05, 0.05, '#ffd878', lamp(4, 0.2)),
      )
    },
    { most: 2, shine: [[0, -0.7, 0.3, 1]] },
  ),
  lot(
    'Medicine house',
    1.2,
    1.2,
    1.72,
    1,
    (k) => {
      k.put('taper', 0, 0, -0.5, 1.2, 1.2, 0.66, '#6f5f46', SMOOTH)
      k.put('box', 0, 0.06, 0.12, 0.78, 0.7, 0.6, '#5a3f2c', STRAW)
        .put('spire', 0, 0.06, 0.66, 1.1, 1.0, 0.94, '#7f6a3c', STRAW)
        .put('gem', 0, 0.06, 1.5, 0.12, 0.12, 0.24, '#6ae0b0', lamp(3, 0.3))
      // Its door is a mouth, on purpose.
      k.put('ball', 0, -0.3, 0.46, 0.66, 0.14, 0.72, '#c8562a').put(
        'box',
        0,
        -0.34,
        0.1,
        0.24,
        0.06,
        0.32,
        '#1f1410',
        [0.8, 0, 0.8, 0],
      )
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.15, -0.36, 0.6, 0.16, 0.06, 0.13, '#f4ede0')
          .put('ball', s * 0.15, -0.39, 0.6, 0.06, 0.04, 0.07, '#23201c')
          .put('horn', s * 0.3, -0.28, 0.72, 0.22, 0.3, 0.24, '#f0e2c4', MATTE, s > 0 ? 0 : Math.PI)
      }
      row(4, 0.18, (x) => k.put('cone', x, -0.37, 0.43, 0.05, 0.04, -0.08, '#f4ede0'))
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.48, -0.42, -0.2, 0.03, 0.03, 0.72, TEAK).put(
          'ball',
          s * 0.48,
          -0.42,
          0.56,
          0.1,
          0.1,
          0.11,
          '#f4ede0',
        )
        k.put('agave', s * 0.48, -0.42, 0.58, 0.18, 0.18, 0.1, '#e8b23a')
      }
    },
    { most: 1, shine: [[0, -0.6, 0.3, 0.9]] },
  ),
  lot(
    'Field station',
    1.7,
    1.25,
    1.55,
    1,
    (k) => {
      legs(k, 1.46, 0.9, 0.24, 0.07, '#8f969b')
      k.put('box', 0, 0, 0.2, 1.6, 1.12, 0.05, '#8f969b', RIBS)
      k.put('house', -0.14, 0.1, 0.24, 1.16, 0.72, 0.46, '#5f7a4a', face(2, 5, 0.46, 0.4, 0.8)).put(
        'vault',
        -0.14,
        0.1,
        0.68,
        1.2,
        0.78,
        0.22,
        '#d8d4c4',
        RIBS,
      )
      door(k, 0.24, -0.26, 0.25, '#e8b23a', 0.2, 0.36)
      k.put('box', 0.6, 0.2, 0.24, 0.3, 0.3, 0.3, '#d8d4c4', RIBS)
        .put('cyl', 0.6, 0.2, 0.5, 0.04, 0.04, 0.44, '#8f969b')
        .put('dome', 0.6, 0.2, 1.05, 0.44, 0.44, -0.3, '#f0ece0', SMOOTH, tip(3.6, 0.5))
        .put('cyl', -0.6, 0.3, 0.8, 0.02, 0.02, 0.74, '#8f969b')
        .put('ball', -0.6, 0.3, 1.52, 0.05, 0.05, 0.05, '#ff4030', lamp(4.5, 0.4))
      k.put('box', 0.2, 0.05, 0.92, 0.5, 0.34, 0.02, '#1f2a4a', [0, 0, 2.1, 0], turned(0, 0.2))
      steps(k, 0.24, -0.5, 0.24, 3, 0.3, '#8f969b')
      crate(k, -0.5, -0.42, 0.24, 0.2)
      k.put('cyl', -0.28, -0.42, 0.24, 0.12, 0.12, 0.17, '#2f6fb0')
    },
    { most: 1, shine: [[0.2, -0.9, 0.3, 0.9]] },
  ),
  lot(
    'Banana bank',
    1.35,
    1.5,
    1.35,
    1,
    (k) => {
      // Savings are kept in a cool dry place, and eaten.
      foot(k, 1.28, 1.12, OLD[0], 0.1)
      k.put('box', 0, 0.12, 0.08, 1.1, 0.74, 0.56, '#b8b496', BLOCKS)
      row(4, 0.96, (x) => k.put('cyl', x, -0.34, 0.08, 0.12, 0.12, 0.58, '#d8d2b4', RIBS))
      k.put('box', 0, -0.02, 0.64, 1.22, 0.96, 0.1, '#d8d2b4', SMOOTH).put(
        'roof',
        0,
        -0.02,
        0.74,
        0.96,
        1.22,
        0.3,
        '#b8b496',
        SMOOTH,
        Math.PI / 2,
      )
      for (const a of [-0.36, 0, 0.36]) {
        k.put('horn', a * 0.3, -0.44 + Math.abs(a) * 0.2, 0.96, 0.3, 0.9, 0.42, '#f0cc32', MATTE, a * 1.6 - 0.4)
      }
      k.put('box', 0, -0.26, 0.1, 0.3, 0.04, 0.42, '#5a3820', PLANKS)
      steps(k, 0, -0.5, 0.1, 2, 0.6, '#d8d2b4')
      moss(k, 0.42, 0.1, 0.72, 0.5, 0.6, 0.16)
      board(k, 0, -0.5, 0.645, 0.7, 0.09, '#d8d2b4', '#5a4a2a')
    },
    { most: 1 },
  ),
]

const wonders = [
  thing(
    'Lost temple',
    'flat',
    3.3,
    4.3,
    1,
    (k) => {
      const n = 6
      for (let i = 0; i < n; i++) {
        const w = 4.6 - i * 0.56
        k.put('box', 0, 0, i * 0.42 - (i !== 0 ? 0 : 0.8), w, w, i !== 0 ? 0.42 : 1.22, OLD[i % 3]!, BLOCKS).put(
          'box',
          0,
          0,
          i * 0.42 + 0.33,
          w + 0.1,
          w + 0.1,
          0.1,
          OLD[(i + 1) % 3]!,
          SMOOTH,
        )
      }
      // Straight up the front: steps between two serpents.
      for (let i = 0; i < 22; i++) {
        k.put('box', 0, -2.64 + i * 0.078, -0.3, 0.9, 0.11, 0.42 + i * 0.115, OLD[1]!, SMOOTH)
      }
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.55, -2.78, -0.05], [s * 0.55, -0.95, 2.66], 0.2, OLD[2]!, SMOOTH)
          .put('box', s * 0.55, -2.8, -0.25, 0.32, 0.5, 0.56, OLD[1]!, SMOOTH)
          .put('ball', s * 0.55, -3.0, 0.18, 0.28, 0.24, 0.22, OLD[1]!)
          .put('ball', s * 0.55 - 0.09, -3.08, 0.28, 0.07, 0.05, 0.07, '#e8b23a', lamp(3, 0.2))
          .put('ball', s * 0.55 + 0.09, -3.08, 0.28, 0.07, 0.05, 0.07, '#e8b23a', lamp(3, 0.2))
      }
      k.put('box', 0, 0.06, 2.5, 1.5, 1.2, 0.86, OLD[1]!, BLOCKS)
        .put('taper', 0, 0.06, 3.34, 1.66, 1.36, 0.36, OLD[0]!, BLOCKS)
        .put('box', 0, 0.06, 3.68, 1.1, 0.24, 0.56, OLD[2]!, SMOOTH)
      row(5, 0.9, (x) => k.put('box', x, 0.06, 3.76, 0.1, 0.3, 0.34, '#3f4434', SMOOTH))
      for (const x of [-0.44, 0, 0.44]) {
        k.put('box', x, -0.55, 2.52, 0.24, 0.04, 0.6, '#1d1a14', [0.8, 0, 0.8, 0])
      }
      k.put('gem', 0, -0.6, 3.36, 0.24, 0.16, 0.34, '#4ae08a', lamp(3.4, 0.5))
      // The jungle wants it back.
      for (const [x, y, z, s] of [
        [1.5, -1.0, 0.84, 0.9],
        [-1.3, 1.1, 1.26, 0.9],
        [1.0, 0.9, 2.1, 0.7],
        [-0.7, 0.4, 3.62, 0.6],
        [-1.9, -1.4, 0.4, 0.8],
        [1.9, 1.7, 0.4, 1],
      ] as const) {
        moss(k, x, y, z - 0.1, s, s, s * 0.36)
        k.put('banana', x, y, z, s * 0.6, s * 0.6, s * 0.5, LEAF[1]!)
      }
      k.put('cyl', 1.2, 1.2, 1.2, 0.18, 0.18, 1.5, BARK).put('oak', 1.2, 1.2, 2.3, 1.5, 1.5, 1.0, LEAF[2]!)
      for (const [a, b, z] of [
        [1.7, 0.7, 0.9],
        [0.7, 1.6, 0.9],
        [1.9, 1.5, 0.4],
      ] as const) {
        k.bar('cyl', [1.2, 1.2, 1.5], [a, b, z], 0.1, BARK).bar(
          'cyl',
          [a, b, z + 0.04],
          [a * 1.18, b * 1.18, z - 0.6],
          0.09,
          BARK,
        )
      }
      for (const s of [-1, 1]) {
        k.put('cyl', s * 1.1, -2.7, -0.3, 0.3, 0.3, 0.7, OLD[0]!)
          .put('pot', s * 1.1, -2.7, 0.4, 0.4, 0.4, 0.2, OLD[2]!)
          .put('cone', s * 1.1, -2.7, 0.52, 0.26, 0.26, 0.44, '#ff9a2e', lamp(5, 0.9))
      }
    },
    {
      most: 1,
      shine: [
        [1.1, -2.8, 0.4, 1.2],
        [-1.1, -2.8, 0.4, 1.2],
        [0, -3.2, 0.3, 0.8],
      ],
    },
  ),
  thing(
    'Laughing falls',
    'cliff',
    1.5,
    3.2,
    1,
    (k) => {
      // A face as high as the wall, and the river comes out of its mouth.
      const c = OLD[1]!
      k.put('box', 0, 0.05, -0.3, 2.6, 0.5, 3.5, OLD[0]!, BLOCKS)
        .put('ball', 0, -0.1, 1.75, 2.1, 0.8, 2.5, c)
        .put('box', 0, -0.36, 2.44, 1.7, 0.4, 0.26, OLD[2]!, BLOCKS)
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.42, -0.42, 1.98, 0.5, 0.24, 0.3, '#c6c8ae')
          .put('ball', s * 0.42, -0.53, 1.98, 0.17, 0.1, 0.2, '#33402a')
          .put('box', s * 0.42, -0.46, 2.14, 0.66, 0.24, 0.1, OLD[2]!, SMOOTH, turned(0, 0, s * 0.14))
          .put('box', s * 1.1, -0.2, 1.4, 0.3, 0.34, 0.9, OLD[0]!, SMOOTH)
          .put('ring', s * 1.1, -0.36, 1.4, 0.4, 0.4, 0.1, '#d8a62a', METAL, turned(0, Math.PI / 2))
      }
      k.put('taper', 0, -0.44, 1.5, 0.42, 0.36, 0.5, c, SMOOTH)
        .put('ball', 0, -0.44, 0.98, 1.1, 0.24, 0.5, OLD[2]!)
        .put('ball', 0, -0.5, 0.98, 0.9, 0.18, 0.34, '#1d2420')
      row(5, 0.66, (x) => k.put('box', x, -0.52, 1.06, 0.12, 0.06, 0.1, '#c6c8ae', SMOOTH))
      k.put('box', 0, -0.56, -0.3, 0.6, 0.1, 1.2, '#9fd8e0', [0.12, 0.02, 0.1, 0])
        .put('box', -0.16, -0.62, -0.3, 0.1, 0.03, 1.16, '#e8f8fa', [0.1, 0.05, 0.3, 0])
        .put('box', 0.12, -0.62, -0.3, 0.07, 0.03, 1.1, '#e8f8fa', [0.1, 0.05, 0.3, 0])
        .put('lumps', 0, -0.68, -0.12, 0.9, 0.5, 0.3, '#eef8fa')
      k.put('ring', 0, -0.72, -0.2, 1.5, 1.1, 0.3, OLD[2]!)
      moss(k, -0.7, -0.2, 2.6, 1.0, 0.6, 0.4)
      moss(k, 0.8, -0.2, 2.9, 0.9, 0.5, 0.3)
      for (const [x, l] of [
        [-0.95, 1.2],
        [-0.7, 0.8],
        [0.98, 1.3],
        [0.7, 0.6],
      ] as const) {
        k.bar('cyl', [x, -0.4, 2.8], [x, -0.42, 2.8 - l], 0.04, '#4f7a34').put(
          'leaf',
          x,
          -0.42,
          2.7 - l,
          0.24,
          0.2,
          0.26,
          LEAF[1]!,
        )
      }
    },
    { most: 1 },
  ),
  thing(
    'The Golden Collet',
    'flat',
    1.6,
    3.0,
    1,
    (k) => {
      // Found by the third expedition. It still holds two microns.
      k.put('tube', 0, 0, -0.6, 3.0, 3.0, 0.72, OLD[0]!, BLOCKS)
        .put('tube', 0, 0, 0.1, 2.3, 2.3, 0.2, OLD[1]!, BLOCKS)
        .put('taper', 0, 0, 0.28, 1.4, 1.4, 0.6, OLD[2]!, BLOCKS)
      k.put('cone', 0, 0, 2.5, 1.0, 1.0, -1.65, '#e8b22a', [0.35, 0.06, 0.28, 0.85])
        .put('tube', 0, 0, 2.44, 1.06, 1.06, 0.2, '#e8b22a', [0.35, 0.06, 0.28, 0.85])
        .put('tube', 0, 0, 2.62, 0.42, 0.42, 0.03, '#2a1c08')
      around(8, 0.5, (x, y, a) =>
        k
          .bar('box', [x * 1.02, y * 1.02, 2.6], [x * 0.36, y * 0.36, 1.3], 0.03, '#4a3408')
          .put('box', x * 0.98, y * 0.98, 2.5, 0.16, 0.05, 0.16, '#4a3408', MATTE, a),
      )
      around(
        6,
        1.24,
        (x, y, a, i) => {
          k.put('cyl', x, y, 0, 0.24, 0.24, i === 2 ? 0.7 : 1.5, OLD[1]!, RIBS).put(
            'box',
            x,
            y,
            i === 2 ? 0.66 : 1.46,
            0.34,
            0.34,
            0.12,
            OLD[0]!,
            SMOOTH,
            a,
          )
          if (i % 2 === 0) {
            moss(k, x, y, i === 2 ? 0.7 : 1.5, 0.4, 0.4, 0.2)
          }
        },
        0.52,
      )
      steps(k, 0, -1.46, 0.12, 2, 0.8, OLD[1]!)
      for (const s of [-1, 1]) {
        k.put('pot', s * 0.7, -1.05, 0.28, 0.24, 0.24, 0.2, OLD[2]!).put(
          'cone',
          s * 0.7,
          -1.05,
          0.42,
          0.17,
          0.17,
          0.3,
          '#ff9a2e',
          lamp(5, 0.9),
        )
      }
    },
    {
      most: 1,
      shine: [
        [0.7, -1.1, 0.4, 1],
        [-0.7, -1.1, 0.4, 1],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const jeep = () =>
  merge([
    slab(0, 0, 0.09, 0.8, 0.32, 0.8, 0.32, 0.1, WHITE),
    slab(0.27, 0, 0.19, 0.26, 0.28, 0.25, 0.26, 0.06, WHITE),
    box(-0.08, 0, 0.13, 0.42, 0.28, 0.07, '#2b2a22'),
    ...[-1, 1].flatMap((s) => [
      box(0.27, s * 0.17, 0.17, 0.24, 0.06, 0.02, WHITE),
      box(-0.26, s * 0.17, 0.17, 0.24, 0.06, 0.02, WHITE),
      slab(-0.02, s * 0.07, 0.19, 0.08, 0.1, 0.03, 0.1, 0.12, '#5a4a30', 0, -0.03),
      pipe(-0.24, s * 0.14, 0.18, -0.24, s * 0.14, 0.4, '#23252a', 0.013),
      pipe(0.12, s * 0.14, 0.22, 0.1, s * 0.13, 0.38, '#23252a', 0.01),
    ]),
    slab(0.12, 0, 0.22, 0.012, 0.27, 0.012, 0.25, 0.14, '#9fc0c8', 0, -0.02),
    box(-0.24, 0, 0.395, 0.025, 0.3, 0.025, '#23252a'),
    box(-0.07, 0, 0.4, 0.4, 0.31, 0.016, '#b8a46a'),
    box(-0.33, 0, 0.19, 0.12, 0.26, 0.1, '#7a6a44'),
    can(-0.43, 0.02, 0.2, 0.085, 0.05, 'x', '#17181b', 12),
    can(-0.455, 0.02, 0.2, 0.035, 0.012, 'x', '#a8adb0', 8),
    box(0.405, 0, 0.16, 0.012, 0.16, 0.08, '#23252a'),
    ...lamps(0.402, 0.12, 0.18, -0.405),
    ...tires(0.27, 0.165, 0.095, 0.075),
    ...tires(-0.26, 0.165, 0.095, 0.075),
  ])
const tuktuk = () =>
  merge([
    slab(0, 0, 0.08, 0.6, 0.3, 0.6, 0.3, 0.05, '#2b2622'),
    slab(0.23, 0, 0.12, 0.14, 0.26, 0.09, 0.2, 0.13, WHITE, 0, -0.01),
    slab(0.22, 0, 0.25, 0.012, 0.24, 0.012, 0.24, 0.14, '#9fc0c8', 0, -0.04),
    slab(-0.16, 0, 0.12, 0.28, 0.33, 0.28, 0.33, 0.12, WHITE),
    box(-0.13, 0, 0.2, 0.18, 0.28, 0.06, '#c8342a'),
    slab(-0.24, 0, 0.24, 0.05, 0.28, 0.03, 0.28, 0.12, '#c8342a'),
    slab(-0.03, 0, 0.4, 0.56, 0.35, 0.44, 0.27, 0.05, '#e8b23a'),
    box(-0.03, 0, 0.385, 0.56, 0.36, 0.02, '#c8342a'),
    ...[-1, 1].flatMap((s) => [
      pipe(-0.28, s * 0.15, 0.24, -0.27, s * 0.15, 0.39, '#23252a', 0.01),
      pipe(0.19, s * 0.12, 0.38, 0.22, s * 0.12, 0.24, '#23252a', 0.01),
      pipe(-0.02, s * 0.16, 0.13, -0.02, s * 0.16, 0.39, '#23252a', 0.009),
    ]),
    ...[-0.12, 0, 0.12].map((y) => orb(0.16, y, 0.375, 0.035, 0.035, 0.035, '#f0e2a0', HEAD)),
    box(0.305, 0, 0.18, 0.015, 0.07, 0.05, '#fff0cc', HEAD),
    ...[-1, 1].map((s) => box(-0.305, s * 0.13, 0.17, 0.015, 0.04, 0.045, '#d8261a', -13)),
    ...tires(-0.19, 0.145, 0.075, 0.045),
    can(0.24, 0, 0.07, 0.07, 0.045, 'y', '#17181b'),
  ])
const bananaTruck = () =>
  merge([
    box(0, 0, 0.08, 1.32, 0.32, 0.06, '#2b2622'),
    slab(0.44, 0, 0.13, 0.3, 0.38, 0.28, 0.36, 0.14, WHITE),
    slab(0.6, 0, 0.13, 0.16, 0.28, 0.14, 0.24, 0.12, WHITE),
    slab(0.42, 0, 0.27, 0.26, 0.36, 0.2, 0.32, 0.15, ...glassy),
    box(0.41, 0, 0.42, 0.24, 0.35, 0.025, WHITE),
    box(-0.2, 0, 0.14, 0.92, 0.42, 0.04, '#7a5030'),
    ...[-1, 1].flatMap((s) => [0.2, 0.3].map((z) => box(-0.2, s * 0.21, z, 0.92, 0.02, 0.05, '#8f6338'))),
    ...[-0.65, -0.35, -0.05, 0.25].flatMap((x) =>
      [-1, 1].map((s) => box(x, s * 0.215, 0.16, 0.03, 0.025, 0.2, '#5a3820')),
    ),
    box(-0.66, 0, 0.18, 0.02, 0.4, 0.16, '#8f6338'),
    orb(-0.4, 0.02, 0.32, 0.46, 0.4, 0.3, '#e8c832'),
    orb(-0.06, -0.02, 0.32, 0.44, 0.4, 0.26, '#d8c23a'),
    orb(0.1, 0.05, 0.3, 0.26, 0.3, 0.24, '#8ab43a'),
    ...(
      [
        [-0.5, 0.1],
        [-0.3, -0.08],
        [-0.1, 0.1],
        [0.05, -0.1],
      ] as const
    ).map(([x, y]) => pipe(x, y, 0.42, x + 0.1, y + 0.04, 0.52, '#f0d84a', 0.022)),
    ...lamps(0.675, 0.11, 0.17, -0.66),
    ...tires(0.48, 0.165, 0.09, 0.06),
    ...tires(-0.28, 0.165, 0.09, 0.07),
    ...tires(-0.48, 0.165, 0.09, 0.07),
  ])
const rides: Array<Ride> = [
  {
    name: 'Jeep',
    as: 'car',
    weight: 3,
    near: jeep,
    far: () => farBody(0.8, 0.32, 0.36, 0.06),
    colors: ['#6f7a4a', '#b8a46a', '#4a5f4a', '#a8623c'],
  },
  {
    name: 'Tuk-tuk',
    as: 'car',
    weight: 3,
    near: tuktuk,
    far: () => farBody(0.6, 0.33, 0.42),
    colors: ['#2f8f6a', '#2f6fb0', '#e8b23a', '#c85a9a'],
  },
  {
    name: 'Banana truck',
    as: 'lorry',
    weight: 2,
    near: bananaTruck,
    far: () => farBody(1.32, 0.42, 0.44),
    colors: ['#3f7a6a', '#c8562a', '#d8c8a0'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Outrigger',
    half: 0.62,
    v: 0.34,
    turn: 0.5,
    wake: 0.3,
    size: 1,
    each: 24,
    most: 3,
    colors: ['#8a5a34', '#a8342a', '#2f7a6a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.62, 0.02, 0.17, 0.08],
            [-0.36, 0.08, 0.1, -0.04],
            [0.3, 0.08, 0.1, -0.04],
            [0.62, 0.015, 0.2, 0.1],
          ],
          '#c49a5e',
          0.02,
          '#5a3820',
        ),
        can(0, 0.32, 0.02, 0.03, 0.8, 'x', '#b9a24e', 7),
        peak(0.43, 0.32, 0.0, 0.03, 0.05, '#b9a24e', 6),
        ...[-0.24, 0.2].map((x) => pipe(x, -0.08, 0.11, x, 0.32, 0.05, '#7a5030', 0.012)),
        ...(
          [
            [-0.2, '#d8862a'],
            [0.16, '#2f7a6a'],
          ] satisfies Array<[number, string]>
        ).flatMap(([x, c]) => paddler(x, 0, 0.05, c, -1, 0.08, 0.1, { skin: '#8a5a3c', wood: '#7a5030' })),
      ]),
  },
  {
    name: 'River queen',
    half: 0.72,
    v: 0.24,
    turn: 0.35,
    wake: 0.45,
    size: 1,
    each: 60,
    most: 1,
    colors: ['#e8e0c8', '#c8d0b0'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.7, 0.186, 0.17, 0],
            [-0.4, 0.194, 0.14, -0.06],
            [0.2, 0.19, 0.14, -0.06],
            [0.52, 0.12, 0.18, -0.03],
            [0.72, 0.012, 0.25, 0.08],
          ],
          '#8f6338',
          0.05,
          '#7a3a2a',
        ),
        ...cloth(-0.2, 0, 0.13, 0.9, 0.36, '#e6dcb8', 0.32),
        box(-0.2, 0, 0.455, 0.92, 0.38, 0.012, '#c8562a'),
        can(0.02, 0, 0.16, 0.08, 0.22, 'z', '#8a5a34', 12),
        can(0.02, 0, 0.44, 0.035, 0.42, 'z', '#23252a', 9),
        hoop(0.02, 0, 0.62, 0.037, 0.008, '#d8a62a', 9),
        box(-0.24, 0.08, 0.08, 0.14, 0.12, 0.1, '#a98556'),
        box(-0.24, -0.08, 0.08, 0.12, 0.1, 0.08, '#8a6a3e'),
        ...rider(-0.5, 0, 0.12, '#f0e6d0'),
        pipe(-0.68, 0, 0.16, -0.72, 0, 0.44, '#7a5030', 0.008),
        box(-0.75, 0, 0.36, 0.09, 0.008, 0.07, '#c8342a'),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#c9b98a', '#d8862a', '#2f7a6a', '#a8b46a', '#e8e0c8', '#c8562a', '#4a7a3a', '#e8b23a', '#7a5a8a'],
  hats: [
    {
      name: 'Pith helmet',
      share: 0.25,
      colors: ['#e8dcb8', '#c9b98a'],
      model: () =>
        merge([
          can(-0.006, 0, 0.363, 0.076, 0.012, 'z', WHITE, 12, 0, 0.066),
          orb(-0.002, 0, 0.375, 0.1, 0.096, 0.084, WHITE),
          hoop(0, 0, 0.373, 0.048, 0.006, '#7a5030'),
          orb(0, 0, 0.418, 0.018, 0.018, 0.014, WHITE),
        ]),
    },
    {
      name: 'Woven cone hat',
      share: 0.3,
      colors: ['#d8bc74', '#c9a860'],
      model: () =>
        merge([peak(0, 0, 0.358, 0.11, 0.075, WHITE, 14), can(0, 0, 0.358, 0.11, 0.004, 'z', '#a88a4a', 14)]),
    },
    {
      name: 'Flower crown',
      share: 0.15,
      colors: ['#e85a8a', '#f0c23a', '#f4f0e6'],
      model: () =>
        merge([
          hoop(0, 0, 0.375, 0.042, 0.009, '#4a8a3a'),
          ...[0, 1, 2, 3, 4, 5].map((i) =>
            orb(
              Math.cos(i * 1.047) * 0.046,
              Math.sin(i * 1.047) * 0.046,
              0.379,
              0.03,
              0.03,
              0.024,
              i % 2 !== 0 ? WHITE : '#f8e8a0',
            ),
          ),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'jungle', trees, plants, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
