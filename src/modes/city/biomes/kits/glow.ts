import { face } from '../../places/houses'
import { BLOCKS, type Kit, lamp, MATTE, METAL, PLANKS, SMOOTH, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  around,
  barrel,
  board,
  type Boat,
  type Clothes,
  crate,
  door,
  foot,
  footRound,
  FRONT,
  kit,
  lantern,
  lot,
  type Pack,
  type Ride,
  rope,
  row,
  steps,
  TAU,
  thing,
  tip,
  towerFace,
  tree,
  turned,
} from './parts'
import { can, glassy, hullOf, lamps, orb, pipe, rider, tires, WHITE } from './rolling'

/*
 * Glow caves: under the part, where the sun never comes and nobody has ever deburred. Whatever shines here shines all day.
 * Models on 'under' hang from z 0 downward; the rest stands on the floor of a cave or a closed hole.
 */

const TEAL = '#4af0d8'
const PINK = '#ff7ae0'
const VIOLET = '#a88aff'
const AQUA = '#5ac8ff'
const LIME = '#b0ff7a'
const AMBER = '#ffc06a'
const HUES = [TEAL, PINK, VIOLET, AQUA, LIME]
const ROCK = ['#4a5068', '#565c76', '#3e4458']
const STALK = '#d8d4e8'
const WOOD = '#6a5a5a'
const BRASS = '#d8a83a'
const IRON = '#3a3e4c'
/** Soft light, by day and by night. */
const GLOW: Style = lamp(2.6, 0.5)
const DIM: Style = lamp(1.6, 0.25)
const BRIGHT: Style = lamp(5, 0.8)
/** The caps of mushrooms: see pattern 14. */
const CAP: Style = [1.0, 0.3, 14.6, 0]

/** A mushroom: a stalk, a cap that lights up, and dots. */
const shroom = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  c: string,
  dots = '#ffffff',
  style: Style = CAP,
  lean = 0,
) => {
  k.bar('stub', [x, y, z], [x + lean, y, z + h * 0.8], w * 0.24, STALK, [0.5, 0.06, 0.9, 0])
    .put('cap', x + lean, y, z + h * 0.66, w, w, h * 0.38, c, style)
    .put('cyl', x + lean, y, z + h * 0.655, w * 0.8, w * 0.8, 0.012, c, GLOW)
  if (w > 0.24) {
    around(6, w * 0.32, (u, v, _a, i) =>
      k.put(
        'ball',
        x + lean + u * (i % 2 !== 0 ? 1 : 0.55),
        y + v * (i % 2 !== 0 ? 1 : 0.55),
        z + h * (i % 2 !== 0 ? 0.925 : 1.0),
        w * 0.13,
        w * 0.13,
        w * 0.07,
        dots,
        GLOW,
      ),
    )
  }
}
/** A cluster of crystals, up or down. */
const crystals = (k: Kit, x: number, y: number, z: number, s: number, c: string, up = 1) => {
  for (const [a, r, h, w] of [
    [0, 0, 1, 0.26],
    [0.5, 0.16, 0.66, 0.2],
    [2.4, 0.18, 0.76, 0.2],
    [4.1, 0.17, 0.56, 0.18],
    [5.3, 0.24, 0.4, 0.15],
  ] as const) {
    const q = tip(a, up > 0 ? r * 1.5 : Math.PI - r * 1.5)
    k.put(
      'gem',
      x + Math.cos(a) * r * s,
      y + Math.sin(a) * r * s,
      z - up * 0.1,
      w * s,
      w * s,
      h * s + 0.1,
      c,
      r !== 0 ? DIM : GLOW,
      q,
    )
  }
}
/** Hangs from the ceiling: a line with something at its end. */
const line = (k: Kit, x: number, y: number, l: number, t = 0.02, c = WOOD) =>
  k.put('cyl', x, y, 0.05, t, t, -l - 0.05, c)
const fly = (k: Kit, x: number, y: number, z: number, c = LIME) =>
  k.put('ball', x, y, z, 0.035, 0.035, 0.035, c, BRIGHT)

const trees = [
  tree(
    'Giant glowcap',
    0.6,
    1.4,
    5,
    (k, rng) => {
      const c = rng.pick(HUES)
      shroom(k, 0, 0, -0.15, 1.1, 1.55, c, '#f4fff8')
      shroom(k, 0.34, -0.2, -0.1, 0.36, 0.6, c)
      k.put('ring', 0, 0, 0.62, 0.34, 0.34, 0.03, STALK)
    },
    'flat',
  ),
  tree(
    'Stack of plates',
    0.44,
    1.35,
    3,
    (k, rng) => {
      const [c, d] = [rng.pick(HUES), rng.pick(HUES)]
      k.put('stub', 0, 0, -0.15, 0.2, 0.2, 1.4, STALK, [0.5, 0.06, 0.9, 0])
      for (const [z, w, i] of [
        [0.3, 0.84, 0],
        [0.62, 0.68, 1],
        [0.92, 0.5, 0],
        [1.14, 0.34, 1],
      ] as const) {
        k.put('cap', 0, 0, z, w, w, 0.2, i !== 0 ? d : c, CAP).put(
          'cyl',
          0,
          0,
          z,
          w * 0.82,
          w * 0.82,
          0.012,
          i !== 0 ? d : c,
          GLOW,
        )
      }
    },
    'flat',
  ),
  tree(
    'Lantern willow',
    0.86,
    1.65,
    3,
    (k, rng) => {
      const c = rng.pick([TEAL, AQUA, PINK])
      k.plant('willow', 0, 0, -0.1, 1.6, '#3a5a78', { second: c, bark: '#4e4660', glow: 0.9 })
      around(9, 0.44, (x, y, _a, i) => {
        const l = 0.5 + (i % 3) * 0.14
        k.put('ball', x, y, 1.06 - l, 0.07, 0.07, 0.1, c, BRIGHT)
      })
    },
    'flat',
  ),
  tree(
    'Root that kept going',
    0.5,
    1.4,
    4,
    (k, rng) => {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + rng.range(0, 0.5)
        const l = rng.range(0.7, 1.35)
        let p: [number, number, number] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.08]
        for (let j = 1; j < 5; j++) {
          const q: [number, number, number] = [
            Math.cos(a + j * 0.4) * (0.3 - j * 0.05),
            Math.sin(a + j * 0.4) * (0.3 - j * 0.05),
            -(l * j) / 4,
          ]
          k.bar('cyl', p, q, 0.13 - j * 0.022, WOOD)
          p = q
        }
        k.put('ball', p[0], p[1], p[2] - 0.03, 0.08, 0.08, 0.1, HUES[i]!, BRIGHT)
      }
    },
    'under',
  ),
  tree(
    'Glow vine curtain',
    0.5,
    1.3,
    4,
    (k, rng) => {
      const c = rng.pick([LIME, TEAL])
      k.put('leaf', 0, 0, -0.1, 0.92, 0.74, 0.18, '#3f6a5a')
      for (let i = 0; i < 8; i++) {
        const [x, y, l] = [
          Math.cos(i * 2.4) * (0.08 + i * 0.045),
          Math.sin(i * 2.4) * (0.06 + i * 0.034),
          rng.range(0.5, 1.2),
        ]
        k.put('cyl', x, y, 0.03, 0.025, 0.025, -l, '#4f8a6a')
        for (let j = 1; j * 0.24 < l; j++) {
          k.put(
            'ball',
            x + (j % 2 !== 0 ? 0.03 : -0.03),
            y,
            -j * 0.24,
            0.07,
            0.05,
            0.05,
            j % 3 !== 0 ? '#5fae7a' : c,
            j % 3 !== 0 ? MATTE : BRIGHT,
          )
        }
      }
    },
    'under',
  ),
]

const plants = [
  thing('Glowcap patch', 'slope', 0.32, 0.36, 5, (k, rng) => {
    const c = rng.pick(HUES)
    k.put('lumps', 0, 0, -0.06, 0.5, 0.46, 0.12, '#3f5a5a')
    for (const [x, y, w, h] of [
      [0, 0, 0.22, 0.4],
      [0.16, 0.08, 0.15, 0.26],
      [-0.15, 0.1, 0.17, 0.3],
      [0.05, -0.17, 0.13, 0.2],
      [-0.13, -0.11, 0.11, 0.16],
    ] as const) {
      shroom(k, x, y, -0.06, w, h, c)
    }
  }),
  thing('Star moss', 'slope', 0.38, 0.14, 4, (k) => {
    k.put('lumps', 0, 0, -0.07, 0.6, 0.54, 0.14, '#3f6a5a')
      .plant('sorrel', 0, 0, -0.02, 0.16, '#3f8a7a', { glow: 1.2 })
      .plant('azalea', 0, 0, -0.03, 0.16, '#3f8a7a', { second: TEAL, glow: 1.2, wide: 1.6 })
  }),
  thing('Curled fiddlehead', 'slope', 0.3, 0.48, 3, (k) => {
    for (const [x, y, s, a, c] of [
      [0, 0, 0.62, 0, TEAL],
      [0.12, 0.08, 0.42, 2, AQUA],
      [-0.12, -0.05, 0.36, 4, VIOLET],
    ] satisfies Array<[number, number, number, number, string]>) {
      const at = (t: number): [number, number, number] => {
        const q = t < 0.45 ? 0 : (t - 0.45) / 0.55
        const u = t < 0.45 ? 0 : 0.22 * s * (1 - q * 0.75)
        const g = q * TAU * 1.35
        const [h, v] = [
          t < 0.45 ? 0.05 * Math.sin(t * 5) * s : 0.22 * s - Math.cos(g) * u,
          (t < 0.45 ? t * 1.6 : 0.72) * s + (t < 0.45 ? 0 : Math.sin(g) * u),
        ]
        return [x + Math.cos(a) * h, y + Math.sin(a) * h, v - 0.06]
      }
      for (let i = 0; i < 12; i++) {
        k.bar('cyl', at(i / 12), at((i + 1.15) / 12), (0.1 - i * 0.004) * (0.5 + s * 0.6), c, DIM)
      }
      const e = at(1)
      k.put('ball', e[0], e[1], e[2], 0.09 * s + 0.03, 0.09 * s + 0.03, 0.09 * s + 0.03, c, BRIGHT)
    }
  }),
  thing('Moon jelly bloom', 'under', 0.3, 0.8, 4, (k, rng) => {
    for (const [x, y, l, s] of [
      [0, 0, 0.36, 0.3],
      [0.2, 0.08, 0.2, 0.2],
      [-0.16, 0.12, 0.52, 0.22],
    ] as const) {
      const c = rng.pick([PINK, VIOLET, AQUA])
      line(k, x, y, l, 0.014, '#8a86a8')
      k.put('dome', x, y, -l - s * 0.4, s, s, s * 0.9, c, GLOW)
      around(5, s * 0.32, (u, v, _a, i) =>
        k.put('cone', x + u, y + v, -l - s * 0.38, 0.03, 0.03, -s * (0.6 + (i % 2) * 0.35), c, DIM),
      )
    }
  }),
  thing('Shelf fungus', 'cliff', 0.44, 0.4, 3, (k, rng) => {
    const c = rng.pick([AMBER, TEAL, PINK])
    for (const [x, z, w] of [
      [0, 0.16, 0.5],
      [0.16, -0.02, 0.4],
      [-0.16, -0.1, 0.44],
      [0.06, -0.26, 0.3],
    ] as const) {
      k.put('cap', x, 0, z, w, w * 1.1, 0.12, c, CAP).put('cyl', x, 0, z - 0.004, w * 0.8, w * 0.88, 0.01, c, GLOW)
    }
  }),
]

const rocks = [
  thing('Crystal cluster', 'slope', 0.42, 0.9, 5, (k, rng) => {
    crystals(k, 0, 0, 0, 0.95, rng.pick(HUES))
    k.put('rock', 0.05, 0.06, -0.16, 0.6, 0.5, 0.3, ROCK[0]!)
  }),
  thing('Crystal chandelier', 'under', 0.46, 0.95, 4, (k, rng) => {
    crystals(k, 0, 0, 0, 1.0, rng.pick(HUES), -1)
    k.put('lumps', 0, 0, 0.05, 0.7, 0.6, -0.16, ROCK[1]!, SMOOTH)
  }),
  thing('Dripstones', 'under', 0.46, 0.95, 5, (k, rng) => {
    for (let i = 0; i < 7; i++) {
      const [x, y] = [Math.cos(i * 2.4) * (0.02 + i * 0.05), Math.sin(i * 2.4) * (0.02 + i * 0.05)]
      const l = i !== 0 ? rng.range(0.24, 0.66) : 0.9
      k.put('cone', x, y, 0.05, 0.24 - i * 0.012, 0.24 - i * 0.012, -l, ROCK[i % 3]!)
      if (i % 3 === 0) {
        k.put('ball', x, y, -l + 0.03, 0.045, 0.045, 0.075, TEAL, BRIGHT)
      }
    }
  }),
  thing('Geode', 'slope', 0.46, 0.66, 2, (k, rng) => {
    const c = rng.pick([VIOLET, PINK, AQUA])
    k.put('rock', 0, 0.08, -0.14, 0.86, 0.66, 0.8, ROCK[0]!, MATTE, 0.4)
      .put('ball', 0, -0.13, 0.26, 0.54, 0.24, 0.5, c, GLOW)
      .put('ring', 0, -0.16, 0.26, 0.6, 0.56, 0.06, '#d8d4e8', SMOOTH, FRONT)
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9
      const r = i !== 0 ? 0.15 : 0
      k.put('gem', Math.cos(a) * r, -0.17, 0.26 + Math.sin(a) * r, 0.09, 0.09, 0.2, '#f4ecff', GLOW, FRONT)
    }
  }),
  thing('Bottomless puddle', 'flat', 0.5, 0.24, 3, (k) => {
    k.put('tube', 0, 0, -0.1, 0.8, 0.66, 0.13, ROCK[2]!, SMOOTH).put('tube', 0, 0, 0.03, 0.7, 0.57, 0.012, TEAL, DIM)
    around(8, 0.42, (x, y, a, i) =>
      k.put('rock', x, y * 0.86, -0.1, 0.2, 0.17, 0.19 + (i % 3) * 0.05, ROCK[i % 3]!, MATTE, a),
    )
    for (const [x, y] of [
      [0.1, 0.05],
      [-0.14, -0.06],
    ] as const) {
      k.put('ring', x, y, 0.042, 0.2, 0.16, 0.01, '#d8fff8', GLOW)
    }
  }),
  thing('Ore that winks', 'cliff', 0.44, 0.36, 3, (k, rng) => {
    const c = rng.pick([AMBER, AQUA, LIME])
    for (const [x, z, s] of [
      [-0.12, 0.04, 0.4],
      [0.18, 0.12, 0.34],
      [0.06, -0.18, 0.3],
    ] as const) {
      k.put('rock', x, 0.03, z - s / 2, s, 0.26, s, ROCK[1]!, MATTE, x * 7)
        .put('gem', x, -0.08, z - 0.02, 0.09, 0.09, 0.16, c, BRIGHT, FRONT)
        .put('gem', x + 0.09, -0.06, z + 0.06, 0.06, 0.06, 0.12, c, BRIGHT, FRONT)
    }
  }),
]

const props = [
  thing(
    'Mushroom lamp',
    'flat',
    0.18,
    0.86,
    5,
    (k, rng) => {
      const c = rng.pick([AMBER, TEAL])
      k.put('stub', 0, 0, -0.2, 0.14, 0.14, 0.3, ROCK[1]!, SMOOTH)
        .put('cyl', 0, 0, 0, 0.045, 0.045, 0.6, STALK)
        .put('cap', 0, 0, 0.58, 0.34, 0.34, 0.24, c, BRIGHT)
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing(
    'Firefly jar',
    'flat',
    0.17,
    0.42,
    3,
    (k) => {
      k.put('stub', 0, 0, -0.1, 0.3, 0.3, 0.17, ROCK[2]!, SMOOTH)
        .put('cyl', 0, 0, 0.07, 0.22, 0.22, 0.26, '#c8f0e0', lamp(1.6, 0.18))
        .put('cyl', 0, 0, 0.33, 0.24, 0.24, 0.05, BRASS, METAL)
      for (let i = 0; i < 6; i++) {
        fly(k, Math.cos(i * 2.1) * 0.13, Math.sin(i * 2.1) * 0.13, 0.12 + i * 0.05)
      }
    },
    { shine: [[0, 0, 0, 0.7]] },
  ),
  thing(
    'Paper lanterns on a line',
    'under',
    0.62,
    0.44,
    5,
    (k, rng) => {
      rope(k, [-0.58, 0, 0.02], [0.58, 0, 0.02], 0.22, 0.014, '#8a86a8', 6, (x, y, z, i) =>
        k
          .put(
            'ball',
            x,
            y,
            z - 0.13,
            0.17,
            0.17,
            0.19,
            [AMBER, PINK, TEAL, AMBER, VIOLET][(i + rng.int(0, 1)) % 5]!,
            BRIGHT,
          )
          .put('cyl', x, y, z - 0.03, 0.08, 0.08, 0.02, IRON),
      )
    },
    { shine: [[0, 0, -0.3, 0.9]] },
  ),
  thing('Mine cart of gems', 'flat', 0.44, 0.5, 2, (k) => {
    for (const y of [-0.13, 0.13]) {
      k.put('box', 0, y, -0.02, 0.84, 0.03, 0.05, IRON, METAL)
    }
    row(5, 0.7, (x) => k.put('box', x, 0, -0.06, 0.08, 0.4, 0.06, WOOD, PLANKS))
    for (const x of [-0.15, 0.15]) {
      for (const s of [-1, 1]) {
        k.put('cyl', x, s * 0.13, 0.1, 0.15, 0.15, 0.03, IRON, METAL, s > 0 ? turned(0, -Math.PI / 2) : FRONT)
      }
    }
    k.put('taper', 0, 0, 0.36, 0.58, 0.38, -0.24, '#7a6a5a', PLANKS).put('box', 0, 0, 0.34, 0.6, 0.4, 0.03, IRON, METAL)
    for (const [x, y, c, a] of [
      [-0.16, 0.04, PINK, 0.4],
      [0.02, -0.06, TEAL, 0],
      [0.16, 0.06, AMBER, 2],
      [-0.04, 0.09, VIOLET, 4],
    ] satisfies Array<[number, number, string, number]>) {
      k.put('gem', x, y, 0.28, 0.17, 0.17, 0.26, c, GLOW, tip(a, 0.4))
    }
  }),
  thing(
    'Echo point',
    'flat',
    0.4,
    0.66,
    1,
    (k) => {
      // "HELLO." It has been answering politely since 1987.
      k.put('box', -0.2, 0.04, -0.2, 0.05, 0.05, 0.84, WOOD)
      board(k, -0.08, 0.0, 0.42, 0.46, 0.17, '#e8dcc8', '#3a3e4c')
      k.bar('cone', [0.34, -0.12, 0.3], [0.08, -0.06, 0.24], 0.26, BRASS, METAL).put(
        'cyl',
        0.2,
        -0.09,
        -0.1,
        0.05,
        0.05,
        0.36,
        IRON,
      )
    },
    { most: 2 },
  ),
  thing(
    'Upside-down picnic',
    'under',
    0.56,
    0.31,
    1,
    (k) => {
      // Eat fast.
      k.put('box', 0, 0, 0.03, 0.8, 0.8, -0.05, '#e8503a', SMOOTH)
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          if ((i + j) % 2 !== 0) {
            k.put('box', -0.3 + i * 0.2, -0.3 + j * 0.2, -0.018, 0.2, 0.2, -0.008, '#fbf4e8', SMOOTH)
          }
        }
      }
      k.put('box', 0.2, 0.18, -0.03, 0.26, 0.2, -0.16, '#b8844a', PLANKS)
        .put('ring', 0.2, 0.18, -0.2, 0.2, 0.2, 0.03, '#b8844a', MATTE, turned(0, Math.PI / 2))
        .put('cyl', -0.18, 0.1, -0.03, 0.2, 0.2, -0.015, '#fbfaf4')
        .put('ball', -0.18, 0.1, -0.07, 0.13, 0.11, 0.08, AMBER)
        .put('stub', -0.1, -0.2, -0.03, 0.08, 0.08, -0.2, '#5a8a6a')
        .put('cyl', -0.1, -0.2, -0.22, 0.03, 0.03, -0.08, '#5a8a6a')
    },
    { most: 1 },
  ),
  thing(
    'Rope ladder',
    'under',
    0.24,
    1.3,
    2,
    (k) => {
      for (const x of [-0.13, 0.13]) {
        k.put('box', x, 0, 0.05, 0.022, 0.022, -1.35, '#c8b48a')
      }
      for (let i = 0; i < 9; i++) {
        k.put('box', 0, 0, -0.1 - i * 0.14, 0.32, 0.045, 0.025, WOOD)
      }
      lantern(k, 0.18, 0, -1.26, 0.08, AMBER, IRON, 5)
    },
    { most: 6 },
  ),
  thing(
    'Crystal xylophone',
    'flat',
    0.44,
    0.44,
    1,
    (k) => {
      for (const y of [-0.13, 0.13]) {
        k.bar('box', [-0.4, y * 1.3, 0.18], [0.4, y * 0.8, 0.18], 0.045, WOOD)
      }
      for (const x of [-0.34, 0.34]) {
        for (const y of [-0.13, 0.13]) {
          k.put('box', x, y, -0.1, 0.045, 0.045, 0.3, WOOD)
        }
      }
      row(7, 0.7, (x, i) => k.put('box', x, 0, 0.2, 0.08, 0.46 - i * 0.035, 0.05, HUES[i % 5]!, GLOW))
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.1, -0.3, 0.42], [s * 0.05, -0.02, 0.28], 0.018, STALK).put(
          'ball',
          s * 0.05,
          -0.02,
          0.29,
          0.06,
          0.06,
          0.06,
          '#e8503a',
        )
      }
    },
    { most: 2 },
  ),
  thing(
    'Prospector gear',
    'flat',
    0.34,
    0.5,
    2,
    (k) => {
      barrel(k, 0.12, 0.08, -0.04, 0.26, '#7a5a40')
      crate(k, -0.16, 0.02, -0.03, 0.24, '#8a6a4a', 0.3)
      k.put('gem', -0.16, 0.02, 0.14, 0.1, 0.1, 0.18, PINK, GLOW)
      k.bar('cyl', [0.02, -0.22, -0.06], [0.1, -0.04, 0.44], 0.03, '#a8845a')
        .bar('cone', [0.1, -0.04, 0.42], [-0.12, -0.06, 0.38], 0.05, '#b4bcc8', METAL)
        .bar('cone', [0.1, -0.04, 0.42], [0.32, -0.02, 0.37], 0.05, '#b4bcc8', METAL)
      lantern(k, 0.12, 0.08, 0.23, 0.09, AMBER, IRON)
    },
    { shine: [[0, 0, 0, 0.6]] },
  ),
]

/** A mushroom somebody moved into. */
const capHouse = (k: Kit, x: number, y: number, w: number, h: number, c: string, wall = '#ece4d8') => {
  k.put('stub', x, y, -0.4, w * 0.74, w * 0.74, h * 0.62 + 0.4, wall, SMOOTH)
    .put('cap', x, y, h * 0.52, w * 1.3, w * 1.3, h * 0.56, c, CAP)
    .put('cyl', x, y, h * 0.515, w * 1.06, w * 1.06, 0.014, '#f4ead4', GLOW)
  around(8, w * 0.42, (u, v, _a, i) =>
    k.put(
      'ball',
      x + u * (i % 2 !== 0 ? 1.08 : 0.6),
      y + v * (i % 2 !== 0 ? 1.08 : 0.6),
      h * (i % 2 !== 0 ? 0.87 : 1.01),
      w * 0.17,
      w * 0.17,
      w * 0.08,
      '#fbf8f0',
      GLOW,
    ),
  )
}
/** Hangs on three ropes and has made its peace with that. */
const pod = (k: Kit, x: number, y: number, z: number, w: number, h: number, c: string) => {
  around(3, w * 0.3, (u, v) => k.put('cyl', x + u, y + v, 0.05, 0.03, 0.03, z - 0.05, WOOD), 0.5)
  k.put('cone', x, y, z - h * 0.22, w * 1.16, w * 1.16, h * 0.34, c, PLANKS)
    .put('drum', x, y, z - h * 0.72, w * 0.9, w * 0.9, h * 0.52, '#d8c8a8', towerFace(0, 6, h * 0.5, 0.3, 0.95))
    .put('tube', x, y, z - h * 0.76, w * 1.1, w * 1.1, 0.05, WOOD, PLANKS)
    .put('cone', x, y, z - h * 0.75, w * 0.86, w * 0.86, -h * 0.34, WOOD, PLANKS)
}

const houses = [
  lot(
    'Mushroom cottage',
    1.0,
    1.0,
    1.05,
    6,
    (k, rng) => {
      const c = rng.pick(['#e8503a', '#4a9ae0', '#c85ad0', '#2fae9a'])
      capHouse(k, 0, 0.04, 0.8, 1.05, c)
      door(k, -0.06, -0.24, 0, '#7a4e32', 0.19, 0.34)
      k.put('ball', 0.18, -0.2, 0.26, 0.13, 0.08, 0.13, AMBER, BRIGHT)
      k.put('box', -0.06, -0.32, -0.2, 0.24, 0.12, 0.225, ROCK[1]!, SMOOTH)
      shroom(k, 0.4, -0.3, -0.05, 0.17, 0.3, c)
    },
    { shine: [[0, -0.5, 0.1, 0.8]] },
  ),
  lot(
    'Two-story toadstool',
    1.35,
    1.2,
    1.7,
    2,
    (k, rng) => {
      const c = rng.pick(['#c85ad0', '#4a9ae0', '#e8803a'])
      capHouse(k, -0.12, 0.08, 0.86, 1.66, c)
      capHouse(k, 0.38, -0.12, 0.44, 0.74, c)
      door(k, -0.16, -0.25, 0, '#7a4e32', 0.2, 0.36)
      for (const [x, z] of [
        [0.04, 0.56],
        [-0.3, 0.6],
      ] as const) {
        k.put('ball', x, -0.21, z, 0.14, 0.09, 0.14, AMBER, BRIGHT)
      }
      k.put('box', -0.12, -0.3, 0.44, 0.5, 0.2, 0.03, WOOD, PLANKS)
      for (const x of [-0.34, -0.12, 0.1]) {
        k.put('box', x, -0.39, 0.47, 0.02, 0.02, 0.12, WOOD)
      }
      k.put('box', -0.12, -0.39, 0.58, 0.5, 0.025, 0.025, WOOD)
    },
    { shine: [[0, -0.7, 0.1, 0.9]] },
  ),
  thing(
    'Hanging hut',
    'under',
    0.52,
    1.5,
    6,
    (k, rng) => {
      pod(k, 0, 0, -0.5, 0.78, 0.94, rng.pick(['#3a6a8a', '#7a4a8a', '#a84a3a']))
      k.put('box', 0, -0.36, -1.16, 0.18, 0.05, 0.34, '#7a4e32', PLANKS)
      lantern(k, 0.3, -0.36, -1.02, 0.08, AMBER, IRON, 6)
      k.put('box', 0.1, -0.44, -1.22, 0.022, 0.022, -0.3, '#c8b48a')
    },
    { most: 12, shine: [[0, -0.3, -1.2, 0.8]] },
  ),
  thing(
    'Bat hotel',
    'under',
    0.62,
    1.55,
    1,
    (k) => {
      // Check-in is at dusk. All rooms face down.
      k.put('box', 0, 0, 0.05, 1.0, 0.74, -0.16, WOOD, PLANKS)
        .put('house', 0, 0, -1.02, 0.86, 0.6, 0.92, '#6a5a7a', face(3, 6, 0.46, 0.28, 0.9))
        .put('hip', 0, 0, -1.02, 1.06, 0.8, -0.3, '#3a4058', PLANKS)
      board(k, 0, -0.33, -0.6, 0.6, 0.13, '#2e3448', PINK)
      for (const [x, y] of [
        [-0.44, -0.3],
        [0.44, -0.3],
        [0.2, -0.36],
      ] as const) {
        k.put('ball', x, y, -1.2, 0.09, 0.08, 0.15, '#2e2a38').put('ball', x, y, -1.3, 0.07, 0.07, 0.07, '#2e2a38')
        for (const s of [-1, 1]) {
          k.put('tri', x + s * 0.06, y, -1.27, 0.1, 0.02, 0.17, '#3e3850', MATTE, turned(0, 0, s * 0.3)).put(
            'cone',
            x + s * 0.02,
            y,
            -1.33,
            0.025,
            0.025,
            -0.04,
            '#2e2a38',
          )
        }
      }
      k.put('box', 0, -0.31, -0.98, 0.2, 0.03, 0.34, AMBER, GLOW)
    },
    { most: 1, shine: [[0, -0.4, -0.9, 0.9]] },
  ),
  lot(
    'Gem polisher',
    1.25,
    1.1,
    1.2,
    1,
    (k) => {
      foot(k, 1.2, 1.04, ROCK[1], 0.08)
      k.put('house', -0.1, 0.12, 0.08, 0.9, 0.64, 0.5, '#d8c8b0', face(4, 3, 0.5, 0.32, 0.9)).put(
        'hip',
        -0.1,
        0.12,
        0.58,
        1.08,
        0.82,
        0.28,
        '#5a4a7a',
      )
      crystals(k, -0.1, 0.12, 0.76, 0.5, PINK)
      board(k, -0.1, -0.22, 0.44, 0.6, 0.12, '#5a4a7a', AMBER)
      for (const s of [-1, 1]) {
        k.bar('tube', [0.46, -0.3, 0.3], [0.46, -0.3 + s * 0.06, 0.3], 0.36, ROCK[2]!, SMOOTH)
      }
      for (const x of [0.36, 0.56]) {
        k.bar('box', [x, -0.3, 0.04], [0.46, -0.3, 0.32], 0.05, WOOD)
      }
      k.put('gem', 0.46, -0.3, 0.48, 0.13, 0.13, 0.2, AQUA, BRIGHT)
      door(k, -0.2, -0.2, 0.08, '#7a4e32')
    },
    { most: 1, shine: [[0, -0.7, 0.1, 0.9]] },
  ),
  lot(
    'Cave chapel',
    1.1,
    1.3,
    1.75,
    1,
    (k) => {
      foot(k, 1.0, 1.2, ROCK[0], 0.08)
      k.put('box', 0, 0.08, 0.08, 0.76, 0.9, 0.56, ROCK[1]!, BLOCKS)
        .put('roof', 0, 0.08, 0.64, 1.0, 0.92, 0.5, '#4a5a8a', SMOOTH, Math.PI / 2)
        .put('box', 0, -0.4, 0.08, 0.32, 0.16, 0.98, ROCK[1]!, BLOCKS)
        .put('gem', 0, -0.4, 1.0, 0.34, 0.34, 0.74, TEAL, GLOW)
      for (const [x, z, s] of [
        [0, 0.68, 0.17],
        [-0.25, 0.3, 0.13],
        [0.25, 0.3, 0.13],
      ] as const) {
        k.put('box', x, x !== 0 ? -0.375 : -0.485, z, s, 0.02, s * 1.8, x < 0 ? PINK : x > 0 ? AMBER : AQUA, BRIGHT)
      }
      door(k, 0, -0.48, 0.08, '#5a4a7a', 0.2, 0.38)
      for (const s of [-1, 1]) {
        for (const y of [-0.1, 0.26]) {
          k.put('box', s * 0.385, y, 0.24, 0.02, 0.13, 0.28, y > 0 ? VIOLET : LIME, BRIGHT)
        }
      }
    },
    { most: 1, shine: [[0, -0.8, 0.1, 1]] },
  ),
  lot(
    'Fungus burger',
    1.1,
    1.0,
    1.25,
    1,
    (k) => {
      // It grows on you.
      footRound(k, 0.5, ROCK[1], 0.06, SMOOTH)
      k.put('tube', 0, 0, 0.06, 0.84, 0.84, 0.2, '#e0a860', SMOOTH)
        .put('tube', 0, 0, 0.26, 0.92, 0.92, 0.08, '#8ad05a', DIM)
        .put('drum', 0, 0, 0.34, 0.8, 0.8, 0.3, '#8a5a40', towerFace(2, 6, 0.3, 0.26, 1))
        .put('tube', 0, 0, 0.64, 0.9, 0.9, 0.05, '#ffc83a', DIM)
        .put('tube', 0, 0, 0.69, 0.88, 0.88, 0.06, '#e8503a', SMOOTH)
        .put('cap', 0, 0, 0.74, 1.0, 1.0, 0.46, '#e8a85a', CAP)
      for (let i = 0; i < 14; i++) {
        const [a, r] = [i * 2.4, 0.08 + (i % 5) * 0.065]
        k.put('ball', Math.cos(a) * r, Math.sin(a) * r, 1.17 - r * r * 1.1, 0.055, 0.04, 0.04, '#fff4d8', MATTE, a)
      }
      k.put('box', 0, -0.4, 0.06, 0.22, 0.1, 0.36, '#7a4e32', PLANKS)
      board(k, 0, -0.425, 0.44, 0.44, 0.12, '#e8503a', '#fff4d8')
    },
    { most: 1, shine: [[0, -0.6, 0.1, 1]] },
  ),
  lot(
    'Lamp smith',
    1.05,
    1.0,
    1.35,
    2,
    (k) => {
      foot(k, 1.0, 0.94, ROCK[1], 0.06)
      k.put('house', 0, 0.12, 0.06, 0.8, 0.58, 0.5, '#c8b8d8', face(1, 1, 0.5, 0.3, 0.9))
      k.put('hip', 0, 0.12, 0.56, 1.0, 0.76, 0.3, '#2f4a6a')
      k.put('box', 0, 0.12, 0.8, 0.06, 0.06, 0.12, IRON)
        .put('hex', 0, 0.12, 0.9, 0.3, 0.3, 0.32, AMBER, BRIGHT)
        .put('cone', 0, 0.12, 1.22, 0.42, 0.42, 0.14, IRON)
        .put('hex', 0, 0.12, 0.87, 0.34, 0.34, 0.04, IRON)
      k.bar('box', [-0.4, -0.3, 0.5], [0.4, -0.3, 0.5], 0.03, IRON)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.42, -0.3, 0, 0.04, 0.04, 0.52, WOOD)
      }
      row(4, 0.6, (x, i) => lantern(k, x, -0.3, 0.32 - (i % 2) * 0.05, 0.08, [TEAL, AMBER, PINK, LIME][i], IRON, 5))
      door(k, -0.08, -0.17, 0.06, '#7a4e32', 0.18, 0.34)
    },
    { most: 2, shine: [[0, -0.6, 0.1, 1.2]] },
  ),
]

const wonders = [
  thing(
    'Upside-down town',
    'under',
    2.1,
    3.4,
    1,
    (k, rng) => {
      // Property tax is also negative.
      k.put('tube', 0, 0, 0.1, 3.8, 3.8, -0.26, ROCK[0]!, SMOOTH).put(
        'tube',
        0,
        0,
        -0.16,
        3.5,
        3.5,
        -0.05,
        '#3f6a5a',
        MATTE,
      )
      const h = (x: number, y: number, w: number, d: number, l: number, c: string, roof: string, spire = 0) => {
        k.put('box', x, y, -0.2, w, d, -l, c, BLOCKS)
        for (const [dx, dy, tx] of [
          [0, -d / 2, 0],
          [0, d / 2, 0],
          [w / 2, 0, 1],
          [-w / 2, 0, 1],
        ] as const) {
          for (let j = 0; j + 1 < l / 0.36; j++) {
            for (const u of [-0.24, 0.24]) {
              k.put(
                'box',
                x + dx + (tx !== 0 ? 0 : u * w),
                y + dy + (tx !== 0 ? u * d : 0),
                -0.36 - j * 0.38,
                tx !== 0 ? 0.03 : 0.13,
                tx !== 0 ? 0.13 : 0.03,
                -0.18,
                AMBER,
                BRIGHT,
              )
            }
          }
        }
        if (spire !== 0) {
          k.put('spire', x, y, -0.2 - l, w * 1.24, d * 1.24, -spire, roof, SMOOTH)
        } else {
          k.put('hip', x, y, -0.2 - l, w * 1.24, d * 1.24, -0.32, roof, PLANKS)
        }
      }
      h(0, 0, 0.66, 0.66, 1.7, '#8a86a8', '#4a5a9a', 1.2)
      h(-0.86, -0.4, 0.56, 0.5, 0.9, '#c8a88a', '#a84a4a')
      h(0.84, -0.5, 0.52, 0.56, 1.2, '#a8b8c0', '#5a4a8a')
      h(0.7, 0.6, 0.6, 0.5, 0.7, '#d8c8a8', '#3a7a7a')
      h(-0.66, 0.66, 0.5, 0.54, 1.1, '#b89ab0', '#4a5a9a', 0.6)
      h(-0.1, -1.05, 0.5, 0.44, 0.6, '#d8b8a0', '#a84a4a')
      h(0.1, 1.15, 0.5, 0.46, 0.8, '#a8b8c0', '#3a7a7a')
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698 + 0.3
        const c = HUES[i % 5]!
        k.put('cyl', Math.cos(a) * 1.5, Math.sin(a) * 1.5, -0.2, 0.06, 0.06, -0.24, STALK).put(
          'dome',
          Math.cos(a) * 1.5,
          Math.sin(a) * 1.5,
          -0.42,
          0.34,
          0.34,
          -0.36,
          c,
          GLOW,
        )
      }
      rope(k, [-0.86, -0.4, -1.3], [0.84, -0.5, -1.5], 0.34, 0.02, '#8a86a8', 8, (x, y, z, i) =>
        k.put('ball', x, y, z - 0.07, 0.12, 0.12, 0.13, HUES[(i + rng.int(0, 1)) % 5]!, BRIGHT),
      )
    },
    {
      most: 1,
      shine: [
        [0, 0, -1.8, 1.6],
        [1, 0, -1.2, 1],
        [-1, 0, -1.2, 1],
      ],
    },
  ),
  thing(
    'Heart of the part',
    'under',
    1.5,
    3.6,
    1,
    (k) => {
      // Every casting has a small void in it somewhere. This one got a chandelier.
      k.put('lumps', 0, 0, 0.1, 2.8, 2.6, -0.5, ROCK[0]!, SMOOTH)
      for (const a of [0.4, 2.5, 4.6]) {
        k.bar(
          'cyl',
          [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0],
          [Math.cos(a) * 0.4, Math.sin(a) * 0.4, -1.4],
          0.06,
          BRASS,
          METAL,
        )
      }
      k.put('gem', 0, 0, -1.3, 1.2, 1.2, -2.25, PINK, GLOW)
        .put('gem', 0, 0, -1.32, 1.2, 1.2, 0.8, PINK, GLOW)
        .put('ring', 0, 0, -1.46, 1.36, 1.36, 0.09, BRASS, METAL)
        .put('ring', 0, 0, -2.5, 1.5, 1.5, 0.07, BRASS, METAL)
      around(8, 0.84, (x, y, _a, i) => {
        k.put('gem', x, y, -1.5, 0.22, 0.22, -0.8 - (i % 2) * 0.3, HUES[i % 5]!, GLOW).bar(
          'cyl',
          [x * 0.76, y * 0.76, -1.44],
          [x, y, -1.5],
          0.04,
          BRASS,
          METAL,
        )
      })
      around(12, 1.1, (x, y, _a, i) => k.put('cone', x, y, 0, 0.26, 0.26, -0.5 - (i % 3) * 0.3, ROCK[i % 3]!))
      around(6, 0.76, (x, y) => k.put('ball', x, y, -2.5, 0.16, 0.16, 0.16, AMBER, BRIGHT), 0.3)
    },
    { most: 1, shine: [[0, 0, -2, 2]] },
  ),
  thing(
    'Mushroom king',
    'flat',
    1.7,
    3.5,
    1,
    (k) => {
      // Rules everything the light does not touch. Has a very good pension.
      k.put('tube', 0, 0, -0.5, 2.6, 2.6, 0.56, ROCK[1]!, BLOCKS)
        .put('tube', 0, 0, 0.06, 2.2, 2.2, 0.12, ROCK[0]!, SMOOTH)
        .put('stub', 0, 0, 0.1, 1.3, 1.2, 1.5, STALK, [0.5, 0.05, 0.9, 0])
        .put('ball', 0, 0, 0.5, 1.5, 1.36, 0.9, STALK, [0.5, 0.05, 0.9, 0])
        .put('stub', 0, 0, 1.2, 1.2, 1.1, 0.7, STALK, [0.5, 0.05, 0.9, 0])
        .put('cap', 0, 0.06, 1.72, 2.7, 2.6, 1.1, '#e8405a', CAP)
        .put('cyl', 0, 0.06, 1.71, 2.14, 2.06, 0.03, '#ffd8c8', GLOW)
      around(
        9,
        0.95,
        (x, y, _a, i) =>
          k.put(
            'ball',
            x * (i % 2 !== 0 ? 1.12 : 0.6),
            y * (i % 2 !== 0 ? 1.1 : 0.6),
            i % 2 !== 0 ? 2.16 : 2.62,
            0.36,
            0.36,
            0.2,
            '#fffaf0',
            GLOW,
          ),
        0.2,
      )
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.24, -0.55, 1.14, 0.22, 0.12, 0.28, '#ffffff')
          .put('ball', s * 0.22, -0.61, 1.12, 0.12, 0.06, 0.16, '#23262b')
          .put('ball', s * 0.4, -0.52, 0.9, 0.17, 0.09, 0.12, PINK, DIM)
          .bar('cyl', [s * 0.6, -0.1, 0.9], [s * 0.84, -0.36, 0.62], 0.2, STALK)
          .put('ball', s * 0.86, -0.4, 0.6, 0.26, 0.26, 0.26, STALK)
          .put('ball', s * 0.34, -0.56, 0.2, 0.46, 0.5, 0.28, '#8a5a40')
      }
      k.bar('cyl', [-0.13, -0.62, 0.9], [0, -0.66, 0.84], 0.05, '#7a3a40').bar(
        'cyl',
        [0.13, -0.62, 0.9],
        [0, -0.66, 0.84],
        0.05,
        '#7a3a40',
      )
      k.put('tube', 0, 0.06, 2.74, 0.8, 0.8, 0.24, BRASS, METAL)
      around(7, 0.37, (x, y, _a, i) =>
        k
          .put('cone', x, y + 0.06, 2.96, 0.2, 0.2, 0.32, BRASS, METAL)
          .put('ball', x, y + 0.06, 3.3, 0.1, 0.1, 0.1, HUES[i % 5]!, BRIGHT),
      )
      k.bar('cyl', [0.92, -0.44, 0.06], [0.92, -0.44, 1.5], 0.07, BRASS, METAL).put(
        'gem',
        0.92,
        -0.44,
        1.46,
        0.28,
        0.28,
        0.44,
        TEAL,
        BRIGHT,
      )
      steps(k, 0, -1.2, 0.06, 2, 0.9, ROCK[2]!)
      for (const s of [-1, 1]) {
        shroom(k, s * 1.14, -0.5, 0.05, 0.4, 0.6, HUES[s + 2]!)
      }
    },
    {
      most: 1,
      shine: [
        [0, -1.2, 0.3, 1.7],
        [1.1, 0.4, 0.3, 1],
        [-1.1, 0.4, 0.3, 1],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const minecart = () =>
  merge([
    ...tires(0.24, 0.14, 0.06, 0.03),
    ...tires(-0.24, 0.14, 0.06, 0.03),
    slab(0, 0, 0.09, 0.62, 0.28, 0.76, 0.36, 0.2, WHITE),
    box(0, 0, 0.27, 0.78, 0.38, 0.025, '#3a3e4c'),
    ...[-0.24, 0, 0.24].flatMap((x) =>
      [-1, 1].map((s) => slab(x, s * 0.158, 0.09, 0.03, 0.02, 0.03, 0.02, 0.2, '#3a3e4c', 0, s * 0.03)),
    ),
    orb(-0.2, 0.05, 0.3, 0.17, 0.15, 0.17, '#ff7ae0', -11),
    orb(-0.24, -0.08, 0.29, 0.14, 0.13, 0.15, '#4af0d8', -11),
    ...rider(0.08, 0, 0.22, '#5a7ab0'),
    orb(0.08, 0, 0.42, 0.095, 0.092, 0.07, '#e8b02e'),
    can(0.125, 0, 0.42, 0.018, 0.02, 'x', '#fff0c0', 8, -11),
    ...lamps(0.385, 0.1, 0.2, -0.385),
  ])
const snail = () =>
  merge([
    // Zero to six in a while.
    slab(0.02, 0, 0, 0.86, 0.22, 0.7, 0.15, 0.1, '#e8d8b8'),
    orb(0.36, 0, 0.15, 0.2, 0.18, 0.2, '#e8d8b8'),
    ...[-1, 1].flatMap((s) => [
      pipe(0.4, s * 0.05, 0.22, 0.47, s * 0.08, 0.36, '#e8d8b8', 0.012),
      orb(0.475, s * 0.082, 0.375, 0.045, 0.045, 0.045, '#23262b'),
    ]),
    can(-0.1, 0, 0.3, 0.23, 0.2, 'y', WHITE, 14),
    can(-0.1, 0, 0.3, 0.16, 0.24, 'y', '#fbf4e8', 12),
    can(-0.1, 0, 0.3, 0.09, 0.27, 'y', WHITE, 10),
    slab(-0.1, 0, 0.5, 0.2, 0.17, 0.17, 0.14, 0.07, '#7a4e32'),
    ...rider(-0.1, 0, 0.55, '#c85ad0'),
    box(-0.36, 0, 0.08, 0.02, 0.06, 0.04, '#d8261a', -13),
    box(0.465, 0, 0.13, 0.02, 0.07, 0.04, '#fff0cc', -16),
  ])
const glowbus = () =>
  merge([
    ...tires(0.32, 0.16, 0.08),
    ...tires(-0.32, 0.16, 0.08),
    slab(0, 0, 0.08, 1.06, 0.38, 1.1, 0.4, 0.14, WHITE),
    slab(0, 0, 0.22, 1.02, 0.37, 0.96, 0.34, 0.15, ...glassy),
    ...[-0.3, -0.05, 0.2].flatMap((x) =>
      [-1, 1].map((s) => slab(x, s * 0.182, 0.22, 0.04, 0.02, 0.04, 0.02, 0.15, WHITE, 0, -s * 0.014)),
    ),
    orb(0, 0, 0.37, 1.04, 0.5, 0.32, WHITE),
    ...(
      [
        [-0.36, 0.08],
        [-0.12, -0.1],
        [0.14, 0.09],
        [0.36, -0.06],
      ] as const
    ).map(([x, y]) => orb(x, y, 0.505 - x * x * 0.42, 0.16, 0.14, 0.06, '#fffaf0', -11)),
    ...lamps(0.55, 0.13, 0.14, -0.55),
  ])
const rides: Array<Ride> = [
  {
    name: 'Gem cart',
    as: 'car',
    weight: 3,
    near: minecart,
    far: () =>
      merge([
        box(0, 0, 0.04, 0.72, 0.34, 0.24, WHITE),
        box(-0.2, 0, 0.27, 0.24, 0.24, 0.08, '#ff7ae0', -11),
        box(0.08, 0, 0.27, 0.09, 0.12, 0.18, '#5a7ab0'),
      ]),
    colors: ['#8a6a4a', '#5a7a8a', '#7a5a8a'],
  },
  {
    name: 'Snail express',
    as: 'van',
    weight: 1,
    near: snail,
    far: () =>
      merge([
        box(0.02, 0, 0, 0.84, 0.2, 0.12, '#e8d8b8'),
        can(-0.1, 0, 0.3, 0.23, 0.22, 'y', WHITE, 8),
        box(-0.1, 0, 0.5, 0.1, 0.12, 0.24, '#c85ad0'),
      ]),
    colors: ['#e8803a', '#c85ad0', '#2fae9a'],
  },
  {
    name: 'Mushroom van',
    as: 'van',
    weight: 2,
    near: glowbus,
    far: () =>
      merge([
        box(0, 0, 0.05, 1.06, 0.38, 0.17, WHITE),
        box(0, 0, 0.22, 1.0, 0.36, 0.12, '#121a28'),
        slab(0, 0, 0.33, 1.14, 0.46, 0.7, 0.26, 0.16, WHITE),
      ]),
    colors: ['#e8503a', '#4a9ae0', '#2fae9a'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Lantern boat',
    half: 0.62,
    v: 0.16,
    turn: 0.4,
    wake: 0.2,
    size: 1,
    each: 20,
    most: 3,
    colors: ['#5a4a7a', '#3a5a7a', '#6a5a5a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.62, 0.02, 0.26, 0.08],
            [-0.34, 0.14, 0.13, -0.04],
            [0.34, 0.14, 0.13, -0.04],
            [0.62, 0.02, 0.26, 0.08],
          ],
          '#4a4458',
          0.07,
          '#c8b48a',
        ),
        pipe(0.54, 0, 0.2, 0.5, 0, 0.5, '#4a4458', 0.012),
        pipe(0.5, 0, 0.5, 0.6, 0, 0.47, '#4a4458', 0.012),
        orb(0.61, 0, 0.39, 0.12, 0.12, 0.14, '#ffc06a', -11),
        ...rider(-0.2, 0, 0.07, '#4a9ae0'),
        pipe(-0.3, 0.12, -0.05, -0.12, 0.08, 0.5, '#c8b48a', 0.011),
        orb(0.08, 0.03, 0.12, 0.12, 0.11, 0.12, '#4af0d8', -11),
        orb(0.17, -0.04, 0.11, 0.1, 0.09, 0.1, '#ff7ae0', -11),
      ]),
  },
  {
    name: 'Paper lantern',
    half: 0.12,
    v: 0.05,
    turn: 0.4,
    wake: 0,
    size: 1,
    each: 5,
    most: 12,
    colors: ['#ffc06a', '#ff9ad8', '#8af0e0'],
    model: () =>
      merge([
        slab(0, 0, -0.01, 0.17, 0.17, 0.17, 0.17, 0.025, '#6a5a5a'),
        slab(0, 0, 0.014, 0.12, 0.12, 0.14, 0.14, 0.15, '#ffd89a', -11),
        box(0, 0, 0.16, 0.15, 0.15, 0.012, WHITE),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#4a9ae0', '#c85ad0', '#2fae9a', '#e8b02e', '#5a4a7a', '#e8803a', '#d8d4e8', '#3a4a6a'],
  hats: [
    {
      name: 'Head lamp',
      share: 0.4,
      colors: ['#e8b02e', '#e8503a', '#f4f2ea'],
      model: () =>
        merge([
          can(0.006, 0, 0.368, 0.054, 0.01, 'z', WHITE, 12),
          orb(0, 0, 0.38, 0.096, 0.092, 0.078, WHITE),
          can(0.052, 0, 0.388, 0.02, 0.022, 'x', '#fff4c8', 8, -11),
        ]),
    },
    {
      name: 'Mushroom hat',
      share: 0.2,
      colors: ['#e8503a', '#4a9ae0', '#c85ad0'],
      model: () =>
        merge([
          can(0, 0, 0.375, 0.085, 0.02, 'z', '#f4ead4', 12),
          orb(0, 0, 0.385, 0.18, 0.18, 0.1, WHITE),
          ...[0.4, 2.3, 4.5].map((a) =>
            orb(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.42, 0.04, 0.04, 0.03, '#fffaf0', -11),
          ),
        ]),
    },
    {
      name: 'Lantern on a stick',
      share: 0.12,
      colors: ['#ffc06a', '#8af0e0'],
      model: () =>
        merge([
          pipe(-0.03, 0, 0.3, -0.02, 0, 0.52, '#6a5a5a', 0.007),
          pipe(-0.02, 0, 0.52, 0.12, 0, 0.5, '#6a5a5a', 0.007),
          pipe(0.12, 0, 0.5, 0.12, 0, 0.46, '#c8b48a', 0.004),
          orb(0.12, 0, 0.42, 0.075, 0.075, 0.085, '#ffd08a', -11),
          can(0.12, 0, 0.465, 0.02, 0.012, 'z', WHITE, 6),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'glow', trees, plants, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
