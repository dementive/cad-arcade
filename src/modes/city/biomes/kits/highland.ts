import { face } from '../../places/houses'
import { type Kit, lamp, LIT, MATTE, METAL, SMOOTH, STRAW, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  board,
  type Boat,
  type Clothes,
  door,
  FRONT,
  gable,
  kit,
  lot,
  type Pack,
  pane,
  type Ride,
  rope,
  row,
  someone,
  spin,
  steps,
  thing,
  turned,
} from './parts'
import { angler as rodder, can, farBody, glassy, hullOf, lamps, orb, pipe, rider, tires, WHITE } from './rolling'
import {
  ASHLAR,
  BOARDS,
  COPPER,
  EARTH,
  IRON,
  LIME,
  moving,
  POND,
  REED,
  ROCK,
  RUBBLE,
  SHAKES,
  TARTAN,
  TIMBER,
  UPRIGHT,
  WEAVE,
} from './skins'
import { HIGHLAND } from './wild'

/* The Highlands: stone on stone without mortar, peat in the air, and something in the loch. */

const STONE = ['#7f7d78', '#706f6c', '#8f8c84']
const WASH = '#ece8dc'
const SLATE = ['#565f68', '#626a70', '#4c555e']
const THATCH = ['#8c7a52', '#7e6d49']
const PEAT = '#4a3626'
const WOOD = ['#7a5a3e', '#68492f', '#8e6c4a']
const COPPER_ = '#c06c3c'
const HEATHER = '#9a5f94'
const GOLD = '#d8b04a'
const RED = '#a82a28'
const NAVY = '#27405e'
const GREEN = '#2f5a42'
const CREAM = '#efe6d0'
const BLACK = '#27282a'
const WOOL = '#ece6d8'
const PLAID = ['#b02a2a', '#2f6a4a', '#2f5080']

/** Heather, wherever nobody mows. */
const heather = (k: Kit, x: number, y: number, z: number, s: number, c = HEATHER) =>
  k.put('lumps', x, y, z, s, s * 0.9, s * 0.42, '#5f6a3c').put('posy', x, y, z + 0.005, s, s * 0.9, s * 0.44, c)
/** A length of wall that has stood here for three hundred years, because nobody told it about mortar. */
const dyke = (k: Kit, x: number, y: number, z: number, l: number, h = 0.3, turn = 0, w = 0.17) => {
  const n = Math.max(1, Math.round(l / 0.75))
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * l
    k.put(
      'dyke',
      x + Math.cos(turn) * u,
      y + Math.sin(turn) * u,
      z,
      (l / n) * 1.03,
      w,
      h,
      STONE[i % 3]!,
      ROCK(0.6),
      i % 2 !== 0 ? turn + Math.PI : turn,
    )
  }
  return k
}
/** One of eleven million. */
const sheep = (k: Kit, x: number, y: number, z: number, a: number, s = 1, mark?: string) => {
  const [u, v] = [Math.cos(a), Math.sin(a)]
  const at = (f: number, l: number, h: number): [number, number, number] => [
    x + (u * f - v * l) * s,
    y + (v * f + u * l) * s,
    z + h * s,
  ]
  k.put('lumps', ...at(0, 0, 0.07), 0.3 * s, 0.21 * s, 0.17 * s, WOOL, WEAVE(0), a)
    .put('ball', ...at(0, 0, 0.16), 0.25 * s, 0.17 * s, 0.16 * s, WOOL, MATTE, a)
    .put('ball', ...at(0.16, 0, 0.19), 0.11 * s, 0.075 * s, 0.09 * s, '#2c2826', MATTE, a)
  for (const [f, l] of [
    [0.08, 0.05],
    [0.08, -0.05],
    [-0.08, 0.05],
    [-0.08, -0.05],
  ] as const) {
    k.put('box', ...at(f, l, -0.03), 0.03 * s, 0.03 * s, 0.13 * s, '#2c2826', SMOOTH)
  }
  for (const l of [-1, 1]) {
    k.put('ball', ...at(0.13, l * 0.05, 0.21), 0.03 * s, 0.06 * s, 0.025 * s, '#2c2826', MATTE, a)
  }
  return mark ? k.put('ball', ...at(-0.05, 0, 0.23), 0.1 * s, 0.1 * s, 0.04 * s, mark) : k
}
/** Hair in the eyes since the Bronze Age. */
const coo = (k: Kit, x: number, y: number, z: number, a: number, s = 1, c = '#a85a26') => {
  const [u, v] = [Math.cos(a), Math.sin(a)]
  const at = (f: number, l: number, h: number): [number, number, number] => [
    x + (u * f - v * l) * s,
    y + (v * f + u * l) * s,
    z + h * s,
  ]
  k.put('cobble', ...at(0, 0, 0.13), 0.52 * s, 0.27 * s, 0.3 * s, c, REED(0), a)
  for (let i = 0; i < 6; i++) {
    for (const l of [-1, 1]) {
      k.put(
        'cone',
        ...at(-0.2 + i * 0.08, l * 0.1, 0.27 + (i % 2) * 0.03),
        0.13 * s,
        0.075 * s,
        (-0.2 - (i % 3) * 0.02) * s,
        c,
        REED(0),
        a,
      )
    }
  }
  k.put('ball', ...at(0.27, 0, 0.36), 0.2 * s, 0.2 * s, 0.2 * s, c, STRAW, a)
    .put('ball', ...at(0.36, 0, 0.3), 0.11 * s, 0.12 * s, 0.1 * s, '#d8a890', MATTE, a)
    .put('cone', ...at(0.31, 0, 0.47), 0.11 * s, 0.09 * s, -0.17 * s, c, REED(0), a)
  for (const [l, q] of [
    [-0.075, 0.15],
    [-0.035, 0.18],
    [0.04, 0.17],
    [0.08, 0.14],
  ] as const) {
    k.put('cone', ...at(0.315, l, 0.435 - Math.abs(l) * 0.3), 0.1 * s, 0.07 * s, -q * s, c, REED(0), a)
  }
  for (const [f, l] of [
    [0.16, 0.08],
    [0.16, -0.08],
    [-0.17, 0.08],
    [-0.17, -0.08],
  ] as const) {
    k.put('cyl', ...at(f, l, -0.08), 0.085 * s, 0.085 * s, 0.24 * s, c, REED(0))
  }
  for (const l of [-1, 1]) {
    k.bar('cone', at(0.27, l * 0.08, 0.43), at(0.29, l * 0.28, 0.45), 0.045 * s, CREAM, [0, 0, 0.4, 0]).bar(
      'cone',
      at(0.29, l * 0.25, 0.445),
      at(0.31, l * 0.33, 0.58),
      0.03 * s,
      CREAM,
      [0, 0, 0.4, 0],
    )
  }
  return k.bar('cyl', at(-0.24, 0, 0.36), at(-0.29, 0.02, 0.1), 0.03 * s, c)
}
/** Knees out in all weathers. */
const highlander = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  a: number,
  plaid = PLAID[0]!,
  coat = BLACK,
  up = false,
  s = 1,
) => {
  someone(k, x, y, z, coat, a, up, '#d8a07c', '#d8a07c', s)
  k.put('stub', x, y, z + 0.1 * s, 0.16 * s, 0.12 * s, 0.1 * s, plaid, TARTAN(0), a)
  const [c, n] = [Math.cos(a), Math.sin(a)]
  k.put('ball', x + n * 0.07 * s, y - c * 0.07 * s, z + 0.15 * s, 0.04 * s, 0.04 * s, 0.05 * s, '#e8e2d4')
  return k
    .put('cyl', x, y, z + 0.365 * s, 0.1 * s, 0.1 * s, 0.025 * s, NAVY)
    .put('ball', x, y, z + 0.4 * s, 0.03 * s, 0.03 * s, 0.03 * s, RED)
}
/** Air goes in; what comes out can be heard in the next county. */
const piper = (k: Kit, x: number, y: number, z: number, a: number, plaid = PLAID[0]!, s = 1) => {
  highlander(k, x, y, z, a, plaid, NAVY, false, s)
  const [c, n] = [Math.cos(a) * s, Math.sin(a) * s]
  const at = (r: number, f: number, h: number): [number, number, number] => [
    x + c * r + n * f,
    y + n * r - c * f,
    z + h * s,
  ]
  k.put('ball', ...at(0.06, 0.07, 0.24), 0.13 * s, 0.11 * s, 0.09 * s, plaid, TARTAN(0), a)
  for (const [i, r] of [0.03, 0.075, 0.12].entries()) {
    k.bar('cyl', at(r, 0.03, 0.26), at(r + 0.03, -0.05, 0.5 - i * 0.05), 0.018 * s, BLACK).put(
      'ball',
      ...at(r + 0.03, -0.05, 0.5 - i * 0.05),
      0.028 * s,
      0.028 * s,
      0.028 * s,
      CREAM,
    )
  }
  return k
    .bar('cyl', at(0.02, 0.07, 0.24), at(0.0, 0.11, 0.12), 0.018 * s, BLACK)
    .bar('cyl', at(0.05, 0.05, 0.28), at(0.01, 0.03, 0.31), 0.012 * s, BLACK)
}
/** A cask, on its side or on its end. */
const cask = (k: Kit, x: number, y: number, z: number, s = 0.22, lying = false, turn = 0) => {
  const q = spin(turn).multiply(FRONT)
  const [u, v] = [Math.sin(turn), -Math.cos(turn)]
  if (lying) {
    k.put('tube', x - u * s * 0.55, y - v * s * 0.55, z + s * 0.5, s, s, s * 1.1, WOOD[2]!, UPRIGHT(0.2), q)
    for (const f of [0.1, 0.86]) {
      k.put(
        'tube',
        x + u * s * (f * 1.1 - 0.55),
        y + v * s * (f * 1.1 - 0.55),
        z + s * 0.5,
        s * 1.07,
        s * 1.07,
        s * 0.07,
        '#4a4c4e',
        IRON(0.3),
        q,
      )
    }
    return k
  }
  return k
    .put('tube', x, y, z, s, s, s * 1.1, WOOD[2]!, UPRIGHT(0.3))
    .put('tube', x, y, z + s * 0.14, s * 1.07, s * 1.07, s * 0.08, '#4a4c4e', IRON(0.3))
    .put('tube', x, y, z + s * 0.86, s * 1.07, s * 1.07, s * 0.08, '#4a4c4e', IRON(0.3))
}
/** Stone, a pot on top, and peat burning under it. */
const lum = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  h: number,
  c = STONE[1]!,
  style: Style = RUBBLE(0.5),
  w = 0.17,
  size = 0.34,
) =>
  k
    .put('box', x, y, z, w, w, h, c, style)
    .put('box', x, y, z + h - 0.01, w + 0.05, w + 0.05, 0.045, STONE[2]!, ASHLAR(0.4))
    .put('stub', x, y, z + h + 0.03, 0.09, 0.09, 0.11, '#a8643e', MATTE)
    .fume(x, y, z + h + 0.16, size)
/** Slates on a gable whose stone stands up past them. */
const slated = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  c: string,
  wall: string,
  style: Style,
  turn = 0,
) => {
  gable(k, x, y, z, w, d, h, c, SHAKES(0.4), wall, style, turn, 0.06)
  const [u, v] = [Math.cos(turn), Math.sin(turn)]
  for (const s of [-1, 1]) {
    k.put(
      'roof',
      x + u * s * (w / 2 + 0.015),
      y + v * s * (w / 2 + 0.015),
      z - 0.02,
      0.075,
      d + 0.04,
      h + 0.09,
      wall,
      style,
      turn,
    )
  }
  return k
}
/** Steps up a gable. The tax man thought they were for him. */
const crowsteps = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  d: number,
  h: number,
  c: string,
  style: Style,
  turn = 0,
  n = 4,
) => {
  for (let i = 0; i < n; i++) {
    k.put('box', x, y, z + (h / n) * i, 0.1, d * (1 - i / n) + 0.02, h / n + 0.02, c, style, turn)
  }
  return k
}
const glass = (k: Kit, x: number, y: number, z: number, w = 0.15, h = 0.17, turn = 0, frame = '#f4f1e6') =>
  pane(k, x, y, z, w, h, frame, turn)

const rocks = [
  thing('Dry stone dyke', 'slope', 0.8, 0.36, 5, (k, rng) => {
    dyke(k, 0, 0, -0.07, 1.5, 0.415)
    if (rng.chance(0.6)) {
      sheep(k, rng.range(-0.4, 0.4), 0.27, 0, rng.range(0, 6))
    }
    heather(k, 0.4, -0.2, -0.04, 0.3)
    k.put('tuft', -0.5, -0.17, -0.03, 0.24, 0.2, 0.17, '#8a8a4a')
  }),
  thing(
    'Lonely standing stone',
    'slope',
    0.5,
    1.4,
    2.4,
    (k, rng) => {
      k.put('menhir', 0, 0, -0.35, 0.58, 0.36, 1.7, STONE[0]!, ROCK(0.85), turned(rng.range(0, 6), 0.05, 0.06))
      around(5, 0.3, (x, y, a, i) => k.put('cobble', x, y, -0.08, 0.16, 0.13, 0.13, STONE[i % 3]!, ROCK(0.6), a))
      heather(k, 0.3, -0.22, -0.04, 0.32)
    },
    { most: 14 },
  ),
  thing('Boulder the ice forgot', 'slope', 0.66, 0.76, 4, (k, rng) => {
    const a = rng.range(0, 6)
    k.put('cobble', 0, 0, -0.24, 1.06, 0.84, 0.96, STONE[1]!, ROCK(0.75), turned(a, 0.14, -0.12)).put(
      'cobble',
      -0.44,
      -0.24,
      -0.14,
      0.4,
      0.34,
      0.34,
      STONE[2]!,
      ROCK(0.7),
      a + 1,
    )
    heather(k, 0.42, -0.34, -0.05, 0.4)
    if (rng.chance(0.3)) {
      sheep(k, 0, 0, 0.7, a)
    }
  }),
  thing('Peat stack', 'slope', 0.6, 0.62, 2.4, (k) => {
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 5 - j; i++) {
        k.put(
          'cobble',
          (i - (4 - j) / 2) * 0.205,
          (j % 2) * 0.02,
          -0.08 + j * 0.145,
          0.205,
          0.46 - j * 0.03,
          0.155,
          (i + j) % 3 !== 0 ? PEAT : '#3b2a1e',
          EARTH(1),
        )
      }
    }
    k.bar('cyl', [0.52, -0.3, -0.05], [0.4, -0.12, 0.6], 0.025, WOOD[2]!).put(
      'box',
      0.53,
      -0.31,
      -0.06,
      0.11,
      0.02,
      0.17,
      '#a8acb0',
      METAL,
      turned(-0.5, -0.25),
    )
    for (const [x, y] of [
      [-0.42, -0.34],
      [-0.24, -0.4],
    ] as const) {
      k.put('cobble', x, y, -0.03, 0.2, 0.1, 0.1, PEAT, EARTH(0.4), x * 4)
    }
  }),
  thing(
    'Cairn',
    'slope',
    0.46,
    0.86,
    2,
    (k) => {
      k.put('cone', 0, 0, -0.15, 0.74, 0.74, 0.86, STONE[1]!, RUBBLE(0.5))
      for (let j = 0; j < 4; j++) {
        around(
          8 - j * 2,
          0.35 - j * 0.085,
          (x, y, a, i) => k.put('cobble', x, y, -0.09 + j * 0.16, 0.2, 0.16, 0.17, STONE[(i + j) % 3]!, ROCK(0.6), a),
          j * 0.4,
        )
      }
      k.put('cobble', 0, 0, 0.54, 0.24, 0.2, 0.17, STONE[2]!, ROCK(0.4)).put(
        'cobble',
        0.01,
        0,
        0.69,
        0.13,
        0.12,
        0.13,
        STONE[0]!,
        ROCK(0.3),
      )
    },
    { most: 12 },
  ),
  thing(
    'Cup and ring stone',
    'slope',
    0.7,
    0.36,
    1.4,
    (k) => {
      // Five thousand years old, and still the best surface finish in the glen.
      k.put('cobble', 0, 0, -0.3, 1.0, 0.8, 0.6, STONE[0]!, ROCK(0.4), turned(0, 0.2))
      for (const [x, y, z, r] of [
        [-0.2, -0.08, 0.275, 0.36],
        [0.1, 0.13, 0.315, 0.2],
        [0.06, -0.2, 0.255, 0.16],
        [0.27, 0.0, 0.285, 0.155],
      ] satisfies Array<[number, number, number, number]>) {
        for (const q of r > 0.3 ? [1, 0.62] : [1]) {
          k.put('ring', x, y, z, r * q, r * q, 0.02, '#55544f', MATTE, turned(0, 0.2))
        }
        k.put('ball', x, y, z, r * 0.22, r * 0.22, 0.02, '#45443f', MATTE, turned(0, 0.2))
      }
      heather(k, -0.44, -0.3, -0.05, 0.34)
    },
    { most: 6 },
  ),
  thing(
    'Ruined sheiling',
    'slope',
    0.85,
    0.7,
    1.2,
    (k) => {
      k.put('ruin', 0, 0.36, -0.15, 1.2, 0.16, 0.84, STONE[1]!, RUBBLE(0.8))
        .put('ruin', -0.54, 0, -0.15, 0.8, 0.16, 0.7, STONE[0]!, RUBBLE(0.8), -Math.PI / 2)
        .put('ruin', -0.3, -0.36, -0.15, 0.6, 0.16, 0.6, STONE[2]!, RUBBLE(0.8))
        .put('box', 0.54, 0.16, -0.15, 0.16, 0.44, 0.32, STONE[1]!, RUBBLE(0.8))
      for (const [x, y] of [
        [0.5, -0.3],
        [0.2, -0.1],
        [0.66, -0.12],
      ] as const) {
        k.put('cobble', x, y, -0.07, 0.2, 0.16, 0.15, STONE[0]!, ROCK(0.7), x * 9)
      }
      heather(k, -0.14, 0.06, -0.04, 0.46)
      k.put('tuft', 0.24, 0.16, -0.03, 0.3, 0.3, 0.2, '#8a8a4a')
    },
    { most: 9 },
  ),
  thing('Hay under a net', 'slope', 0.46, 0.7, 2, (k) => {
    k.put('tube', 0, 0, -0.1, 0.72, 0.72, 0.5, '#a8904e', REED(0.2)).put(
      'dome',
      0,
      0,
      0.38,
      0.72,
      0.72,
      0.6,
      '#a08848',
      REED(0.4),
    )
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047
      k.bar('box', [0, 0, 0.7], [Math.cos(a) * 0.37, Math.sin(a) * 0.37, 0.34], 0.012, '#5a4a34')
        .bar(
          'box',
          [Math.cos(a) * 0.375, Math.sin(a) * 0.375, 0.36],
          [Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.12],
          0.012,
          '#5a4a34',
        )
        .put('cobble', Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.05, 0.1, 0.09, 0.09, STONE[i % 3]!, ROCK(0.2))
    }
  }),
]

const props = [
  thing(
    'Iron lamp',
    'flat',
    0.2,
    0.96,
    5,
    (k) => {
      k.put('box', 0, 0, -0.3, 0.17, 0.17, 0.38, STONE[1]!, ASHLAR(0.6))
        .put('stub', 0, 0, 0.08, 0.07, 0.07, 0.56, BLACK, IRON(0.35))
        .put('ball', 0, 0, 0.28, 0.09, 0.09, 0.05, BLACK, IRON(0.2))
        .put('box', 0, 0, 0.62, 0.2, 0.03, 0.025, BLACK, IRON(0.2))
        .put('stub', 0, 0, 0.82, 0.16, 0.16, -0.18, '#ffd890', lamp(6, 0.12))
        .put('spire', 0, 0, 0.82, 0.2, 0.2, 0.1, BLACK, IRON(0.3))
        .put('ball', 0, 0, 0.93, 0.03, 0.03, 0.05, BLACK)
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing(
    'Red telephone box',
    'flat',
    0.24,
    0.98,
    1.6,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.36, 0.36, 0.25, STONE[2]!, ASHLAR(0.5))
        .put('box', 0, 0, 0.05, 0.31, 0.31, 0.72, '#b8231f', IRON(0.12))
        .put('box', 0, 0, 0.77, 0.35, 0.35, 0.05, '#b8231f', IRON(0.1))
        .put('ball', 0, 0, 0.8, 0.33, 0.33, 0.2, '#b8231f', IRON(0.1))
        .put('box', 0, -0.167, 0.7, 0.22, 0.02, 0.055, '#fff0c8', lamp(3, 0.15))
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          k.put('box', s * 0.05, -0.156, 0.2 + i * 0.12, 0.085, 0.012, 0.1, '#ffdc98', LIT).put(
            'box',
            s * 0.156,
            0,
            0.2 + i * 0.12,
            0.012,
            0.2,
            0.1,
            '#ffdc98',
            LIT,
          )
        }
      }
    },
    { most: 4, shine: [[0, -0.2, 0.2, 0.7]] },
  ),
  thing(
    'Sheep pen',
    'flat',
    0.72,
    0.4,
    2.4,
    (k) => {
      dyke(k, 0, 0.5, -0.1, 1.1, 0.4)
      dyke(k, -0.52, 0, -0.1, 0.9, 0.38, Math.PI / 2)
      dyke(k, 0.52, 0, -0.1, 0.9, 0.38, Math.PI / 2)
      dyke(k, -0.34, -0.48, -0.1, 0.4, 0.38)
      for (let i = 0; i < 4; i++) {
        k.put('box', 0.16, -0.48, 0.03 + i * 0.075, 0.56, 0.02, 0.03, WOOD[2]!, MATTE)
      }
      for (const x of [-0.12, 0.43]) {
        k.put('box', x, -0.48, -0.15, 0.04, 0.04, 0.5, WOOD[1]!)
      }
      k.bar('box', [-0.1, -0.485, 0.04], [0.42, -0.485, 0.28], 0.025, WOOD[2]!)
      for (const [x, y, a, c] of [
        [-0.2, 0.2, 0.5, '#3f7ac0'],
        [0.2, 0.16, 2.8, '#c8302a'],
        [-0.14, -0.16, -0.7, '#3f7ac0'],
        [0.24, -0.2, 4.2, '#c8302a'],
      ] satisfies Array<[number, number, number, string]>) {
        sheep(k, x, y, 0, a, 1, c)
      }
    },
    { most: 8 },
  ),
  thing(
    'Hairy cow',
    'flat',
    0.46,
    0.62,
    2,
    (k, rng) => {
      coo(
        k,
        -0.04,
        0,
        0,
        rng.range(-0.9, 0.2),
        1,
        rng.pick(['#a85a26', '#b8682e', '#a85a26', '#8a4a24', '#c89a64', '#2c2624']),
      )
      k.put('tuft', 0.3, -0.24, -0.03, 0.24, 0.24, 0.14, '#8a9a4a')
    },
    { most: 9 },
  ),
  thing(
    'Piper on a stone',
    'flat',
    0.3,
    0.86,
    1,
    (k, rng) => {
      k.put('cobble', 0, 0, -0.25, 0.56, 0.5, 0.52, STONE[1]!, ROCK(0.7))
      piper(k, 0, -0.02, 0.25, rng.range(-0.4, 0.4), rng.pick(PLAID))
    },
    { most: 3 },
  ),
  thing(
    'Casks on a cart',
    'flat',
    0.56,
    0.62,
    1.6,
    (k) => {
      k.put('box', 0, 0, 0.17, 0.72, 0.4, 0.05, WOOD[0]!, BOARDS(0.4))
      for (const s of [-1, 1]) {
        k.put('wheel', 0.02, s * 0.25 + 0.025, 0.2, 0.46, 0.46, 0.05, WOOD[1]!, TIMBER(0.4), FRONT).bar(
          'cyl',
          [-0.34, s * 0.14, 0.2],
          [-0.62, s * 0.12, -0.08],
          0.035,
          WOOD[2]!,
        )
      }
      for (const x of [-0.22, 0.02, 0.26]) {
        cask(k, x, 0, 0.22, 0.23, true)
      }
      cask(k, -0.1, 0, 0.42, 0.22, true)
    },
    { most: 5 },
  ),
  thing(
    'Kilts on the line',
    'flat',
    0.62,
    0.62,
    1.6,
    (k) => {
      for (const x of [-0.56, 0.56]) {
        k.put('cyl', x, 0, -0.25, 0.045, 0.045, 0.86, WOOD[1]!).put('box', x, 0, 0.55, 0.03, 0.2, 0.03, WOOD[1]!)
      }
      rope(k, [-0.56, 0, 0.58], [0.56, 0, 0.58], 0.05, 0.012, CREAM, 4)
      for (const [x, c, w, h] of [
        [-0.38, PLAID[0]!, 0.2, 0.2],
        [-0.13, PLAID[1]!, 0.2, 0.2],
        [0.12, PLAID[2]!, 0.2, 0.2],
        [0.34, WOOL, 0.15, 0.26],
      ] satisfies Array<[number, string, number, number]>) {
        k.put('box', x, 0, 0.56, w, 0.02, -h, c, moving(c === WOOL ? WEAVE(0) : TARTAN(0), 'sway'))
      }
      k.put('stub', 0.1, -0.22, 0.12, 0.24, 0.24, -0.16, WOOD[2]!, WEAVE(0))
    },
    { most: 5 },
  ),
  thing(
    'Stile',
    'flat',
    0.6,
    0.62,
    1.6,
    (k) => {
      dyke(k, -0.36, 0, -0.06, 0.5, 0.415)
      dyke(k, 0.36, 0, -0.06, 0.5, 0.415)
      for (const x of [-0.12, 0.12]) {
        k.put('box', x, 0, -0.2, 0.05, 0.05, 0.8, WOOD[1]!, TIMBER(0.5))
      }
      k.put('box', 0, 0, 0.17, 0.2, 0.44, 0.04, WOOD[2]!, TIMBER(0.4)).put(
        'box',
        0,
        -0.17,
        0.05,
        0.2,
        0.2,
        0.04,
        WOOD[2]!,
        TIMBER(0.4),
      )
      for (const [y, h] of [
        [-0.19, 0.26],
        [0.18, 0.38],
        [-0.24, 0.26],
      ] as const) {
        k.put('box', 0, y, -0.2, 0.13, 0.05, h, WOOD[1]!, TIMBER(0.5))
      }
      k.put('box', 0, 0, 0.36, 0.26, 0.05, 0.05, WOOD[0]!, TIMBER(0.4))
      board(k, 0.13, -0.035, 0.42, 0.22, 0.1, CREAM, BLACK, 0, BOARDS(0))
    },
    { most: 6 },
  ),
  thing(
    'Haggis crossing',
    'flat',
    0.34,
    0.8,
    1,
    (k) => {
      // Left legs shorter than the right. They hold their tolerance on one side of the hill only.
      k.put('cyl', 0.1, 0.05, -0.3, 0.04, 0.04, 0.86, '#a8acb0', METAL)
        .put('roof', 0.1, 0.025, 0.46, 0.025, 0.42, 0.36, '#c8302a', SMOOTH, Math.PI / 2)
        .put('roof', 0.1, 0.01, 0.495, 0.02, 0.3, 0.255, '#fbf8ee', SMOOTH, Math.PI / 2)
        .put('ball', 0.1, 0.0, 0.57, 0.09, 0.02, 0.055, BLACK)
      for (const [x, y, s] of [
        [-0.18, -0.14, 1],
        [-0.02, -0.2, 0.7],
        [0.14, -0.18, 0.6],
      ] satisfies Array<[number, number, number]>) {
        k.put('ball', x, y, 0.09 * s, 0.2 * s, 0.15 * s, 0.14 * s, '#8a5a34', STRAW).put(
          'ball',
          x + 0.09 * s,
          y,
          0.1 * s,
          0.07 * s,
          0.07 * s,
          0.07 * s,
          '#6a4226',
        )
        for (const q of [-0.05, 0.05]) {
          k.put('box', x + q * s, y, -0.03, 0.025 * s, 0.05 * s, 0.08, '#4a3020')
        }
      }
    },
    { most: 3 },
  ),
  thing(
    'Old stone cross',
    'flat',
    0.3,
    1.3,
    1,
    (k) => {
      k.put('box', 0, 0, -0.25, 0.5, 0.4, 0.33, STONE[1]!, ASHLAR(0.8))
        .put('box', 0, 0, 0.08, 0.36, 0.27, 0.09, STONE[1]!, ASHLAR(0.8))
        .put('box', 0, 0, 0.12, 0.18, 0.11, 1.1, STONE[0]!, ROCK(0.6))
        .put('box', 0, 0, 0.84, 0.5, 0.1, 0.13, STONE[0]!, ROCK(0.6))
        .put('ring', 0, 0, 0.905, 0.4, 0.4, 0.08, STONE[2]!, ROCK(0.5), FRONT)
        .put('ball', 0, -0.06, 0.905, 0.11, 0.05, 0.11, STONE[2]!, ROCK(0.3))
      for (let i = 0; i < 4; i++) {
        k.put('ball', 0, -0.062, 0.36 + i * 0.12, 0.09, 0.03, 0.07, '#5a5954', MATTE)
      }
    },
    { most: 4 },
  ),
  thing(
    'Creels and floats',
    'shore',
    0.5,
    0.36,
    2,
    (k) => {
      for (const [x, y, z, a] of [
        [-0.2, 0.05, -0.02, 0.1],
        [0.14, 0.1, -0.02, -0.2],
        [-0.04, 0.07, 0.17, 0.3],
      ] satisfies Array<[number, number, number, number]>) {
        k.put(
          'tube',
          x - Math.cos(a) * 0.16,
          y - Math.sin(a) * 0.16,
          z + 0.05,
          0.3,
          0.24,
          0.32,
          WOOD[2]!,
          WEAVE(0.4),
          spin(a).multiply(ALONG),
        ).put('box', x, y, z - 0.005, 0.34, 0.23, 0.03, WOOD[1]!, MATTE, a)
      }
      for (const [x, y, c] of [
        [-0.3, -0.2, '#e8702a'],
        [-0.16, -0.26, '#e8c23a'],
        [0.3, -0.16, '#e8702a'],
      ] satisfies Array<[number, number, string]>) {
        k.put('ball', x, y, 0.03, 0.13, 0.13, 0.13, c, [0, 0, 0.35, 0])
      }
      for (const x of [-0.2, 0.14]) {
        k.put('box', x, 0.08, -0.2, 0.2, 0.16, 0.2, STONE[1]!, ROCK(0.7))
      }
      k.put('ring', 0.1, -0.22, 0.01, 0.26, 0.26, 0.05, '#4a7a9a').put(
        'ring',
        0.1,
        -0.22,
        0.05,
        0.2,
        0.2,
        0.05,
        '#4a7a9a',
      )
    },
    { most: 8 },
  ),
  thing(
    'Trough with a pump',
    'flat',
    0.44,
    0.7,
    1.4,
    (k) => {
      k.put('box', -0.05, 0, -0.15, 0.66, 0.32, 0.36, STONE[1]!, ASHLAR(0.85))
        .put('box', -0.05, 0, 0.2, 0.54, 0.2, 0.015, '#2a4a50', POND())
        .put('stub', 0.36, 0.02, -0.15, 0.13, 0.13, 0.66, GREEN, IRON(0.5))
        .put('ball', 0.36, 0.02, 0.51, 0.145, 0.145, 0.17, GREEN, IRON(0.4))
        .bar('cyl', [0.34, 0.02, 0.36], [0.16, 0.0, 0.33], 0.05, GREEN, IRON(0.4))
        .bar('box', [0.36, 0.02, 0.52], [0.44, -0.16, 0.24], 0.03, GREEN, IRON(0.3))
    },
    { most: 4 },
  ),
  thing('Bench with the view', 'flat', 0.38, 0.4, 2, (k) => {
    for (const x of [-0.22, 0.22]) {
      k.put('cobble', x, 0, -0.12, 0.13, 0.24, 0.29, STONE[1]!, ROCK(0.6))
    }
    k.put('box', 0, 0, 0.15, 0.66, 0.24, 0.05, WOOD[2]!, TIMBER(0.5)).put(
      'box',
      0,
      0.11,
      0.24,
      0.62,
      0.03,
      0.13,
      WOOD[2]!,
      TIMBER(0.5),
      turned(0, -0.14),
    )
    for (const x of [-0.24, 0.24]) {
      k.put('box', x, 0.125, 0.1, 0.04, 0.03, 0.26, WOOD[1]!, TIMBER(0.3))
    }
    someone(k, -0.12, -0.02, 0.06, GREEN, 0.1, false, '#5a5448').put(
      'cyl',
      -0.12,
      -0.02,
      0.42,
      0.11,
      0.1,
      0.02,
      '#7a6a54',
    )
    k.put('box', 0.1, -0.02, 0.2, 0.11, 0.07, 0.08, '#c8302a', TARTAN(0))
  }),
]

const houses = [
  lot(
    "Crofter's cottage",
    1.45,
    1.05,
    1.2,
    5,
    (k, rng) => {
      // The roof is held down with stones and the owner with stories.
      k.put('box', 0, 0, -0.5, 1.4, 0.98, 0.54, STONE[1]!, RUBBLE(0.8))
        .put('box', 0, 0.1, 0.04, 1.14, 0.58, 0.46, WASH, LIME(0.45))
        .put('loaf', 0, 0.1, 0.44, 1.32, 0.8, 0.5, rng.pick(THATCH), REED(0.8))
      for (let i = 0; i < 7; i++) {
        const x = -0.48 + i * 0.16
        k.bar('box', [x, -0.3, 0.46], [x, 0.1, 0.96], 0.014, '#6a5638').put(
          'cobble',
          x,
          -0.31,
          0.38,
          0.08,
          0.07,
          0.08,
          STONE[i % 3]!,
          ROCK(0.2),
        )
      }
      for (const x of [-0.57, 0.57]) {
        k.put('box', x, 0.1, 0.02, 0.12, 0.6, 0.48, WASH, LIME(0.5)).put(
          'roof',
          x,
          0.1,
          0.49,
          0.12,
          0.72,
          0.5,
          WASH,
          LIME(0.4),
        )
      }
      lum(k, -0.57, 0.1, 0.8, 0.3, WASH, LIME(0.5), 0.17, 0.36)
      k.put('box', 0.57, 0.1, 0.8, 0.17, 0.17, 0.24, WASH, LIME(0.4)).put(
        'box',
        0.57,
        0.1,
        1.03,
        0.21,
        0.21,
        0.04,
        STONE[2]!,
        ASHLAR(0.4),
      )
      door(k, -0.06, -0.19, 0.04, rng.pick([RED, NAVY, GREEN]), 0.18, 0.33)
      glass(k, -0.33, -0.19, 0.18)
      glass(k, 0.24, -0.19, 0.18)
      k.put('cobble', -0.06, -0.3, -0.08, 0.3, 0.17, 0.15, STONE[2]!, ROCK(0.3))
      for (let i = 0; i < 3; i++) {
        k.put('cobble', 0.42 + (i % 2) * 0.12, -0.32, 0.03 + (i > 1 ? 0.09 : 0), 0.14, 0.1, 0.1, PEAT, EARTH(1))
      }
      heather(k, -0.5, -0.34, 0, 0.26)
    },
    { shine: [[0, -0.5, 0.2, 0.6]] },
  ),
  lot('Blackhouse', 1.5, 1.1, 1.0, 4, (k, rng) => {
    k.put('box', 0, 0.02, -0.5, 1.46, 1.02, 0.52, STONE[0]!, RUBBLE(0.8))
      .put('cobble', 0, 0.06, -0.1, 1.3, 0.86, 0.62, STONE[1]!, RUBBLE(0.75))
      .put('loaf', 0, 0.07, 0.4, 1.14, 0.7, 0.54, rng.pick(THATCH), REED(0.95))
    rope(k, [-0.5, -0.24, 0.54], [0.5, -0.24, 0.54], 0.02, 0.014, '#5a4a34', 7, (x, y, z, i) =>
      k.put('cobble', x, y - 0.02, z - 0.07, 0.09, 0.08, 0.08, STONE[i % 3]!, ROCK(0.3)),
    )
    k.put('box', -0.1, -0.36, 0.0, 0.3, 0.1, 0.42, '#1d1a17', SMOOTH)
    door(k, -0.1, -0.4, 0.02, WOOD[0]!, 0.2, 0.34)
    k.put('box', -0.1, -0.38, 0.36, 0.36, 0.12, 0.06, STONE[2]!, ROCK(0.5))
    glass(k, 0.3, -0.37, 0.18, 0.12, 0.12, 0, STONE[2])
    k.put('cyl', 0.16, 0.07, 0.84, 0.13, 0.13, 0.08, '#4a3a2a', WEAVE(0.2)).fume(0.16, 0.07, 0.94, 0.5)
    k.put('tuft', -0.36, 0.1, 0.84, 0.3, 0.3, 0.14, '#8a9a4a').put('tuft', 0.44, 0, 0.7, 0.24, 0.24, 0.12, '#8a9a4a')
    sheep(k, 0.52, -0.42, 0.02, 2.5)
  }),
  lot(
    'Stone bothy',
    1.1,
    1.0,
    1.36,
    4,
    (k) => {
      k.put('box', 0, 0, -0.5, 1.02, 0.92, 0.54, STONE[1]!, RUBBLE(0.8)).put(
        'box',
        0,
        0.1,
        0.04,
        0.84,
        0.6,
        0.5,
        STONE[0]!,
        RUBBLE(0.55),
      )
      slated(k, 0, 0.1, 0.54, 0.84, 0.6, 0.38, SLATE[0]!, STONE[0]!, RUBBLE(0.55))
      lum(k, 0.42, 0.1, 0.84, 0.22, STONE[0], RUBBLE(0.5), 0.16, 0.42)
      door(k, -0.14, -0.2, 0.04, RED, 0.18, 0.33)
      glass(k, 0.18, -0.2, 0.2)
      k.put('box', 0.18, -0.21, 0.4, 0.26, 0.05, 0.05, STONE[2]!, ROCK(0.3)).put(
        'box',
        -0.14,
        -0.21,
        0.4,
        0.28,
        0.05,
        0.05,
        STONE[2]!,
        ROCK(0.3),
      )
      k.put('box', 0.3, -0.34, 0.12, 0.34, 0.13, 0.03, WOOD[2]!, TIMBER(0.5))
      for (const x of [0.18, 0.42]) {
        k.put('box', x, -0.34, 0, 0.04, 0.12, 0.13, WOOD[1]!)
      }
      for (const x of [-0.42, -0.34]) {
        k.put('box', x, -0.32, 0.03, 0.06, 0.13, 0.12, GREEN, SMOOTH)
      }
      k.bar('cyl', [-0.46, -0.24, 0], [-0.42, -0.21, 0.42], 0.022, WOOD[2]!)
    },
    { shine: [[0.1, -0.5, 0.2, 0.5]] },
  ),
  lot('Harbor house', 1.05, 1.0, 1.62, 4, (k, rng) => {
    const c = rng.pick([WASH, '#d8b86a', '#c08c84', '#7fa0b0', WASH])
    k.put('box', 0, 0, -0.5, 0.98, 0.92, 0.54, STONE[1]!, RUBBLE(0.7)).put(
      'house',
      0,
      0.1,
      0.04,
      0.78,
      0.6,
      0.84,
      c,
      face(0, 1, 0.42, 0.36, 0.52),
    )
    slated(k, 0, 0.1, 0.88, 0.78, 0.6, 0.36, SLATE[1]!, c, LIME(0.2))
    for (const x of [-0.39, 0.39]) {
      lum(k, x, 0.1, 1.18, 0.17, c, LIME(0.3), 0.15, 0.24)
    }
    door(k, -0.18, -0.2, 0.04, rng.pick([RED, NAVY, GREEN, GOLD]), 0.18, 0.33)
    for (const x of [0.18]) {
      k.put('box', x, -0.18, 0.86, 0.24, 0.12, 0.24, c, LIME(0.2))
      gable(k, x, -0.12, 1.08, 0.24, 0.24, 0.14, SLATE[1]!, SHAKES(0.3), c, LIME(0.2), Math.PI / 2, 0.04)
      glass(k, x, -0.24, 0.9, 0.13, 0.15)
    }
    steps(k, -0.18, -0.26, 0.04, 1, 0.26, STONE[2]!, ROCK(0.3))
  }),
  lot(
    'Fishermen row',
    2.1,
    1.0,
    1.24,
    2,
    (k) => {
      k.put('box', 0, 0, -0.5, 2.06, 0.94, 0.54, STONE[1]!, RUBBLE(0.8))
      for (const [i, c] of [WASH, '#7fa0b0', WASH, '#d8b86a'].entries()) {
        const x = (i - 1.5) * 0.49
        k.put('box', x, 0.12, 0.04, 0.49, 0.56, 0.46, c, LIME(0.4))
        door(k, x - 0.11, -0.165, 0.04, [RED, GREEN, NAVY, RED][i]!, 0.15, 0.31)
        glass(k, x + 0.1, -0.165, 0.2, 0.13, 0.15)
        if (i % 2 !== 0) {
          lum(k, x - 0.245, 0.12, 0.8, 0.2, WASH, LIME(0.4), 0.15, 0.26)
        }
      }
      slated(k, 0, 0.12, 0.5, 1.96, 0.56, 0.36, SLATE[2]!, WASH, LIME(0.4))
      for (const x of [-0.8, 0.1, 0.9]) {
        k.put('ball', x, -0.36, 0.09, 0.12, 0.12, 0.12, '#e8702a', [0, 0, 0.35, 0])
      }
      k.put('tube', 0.29, -0.34, 0.08, 0.2, 0.18, 0.26, WOOD[2]!, WEAVE(0.3), ALONG)
    },
    { most: 4 },
  ),
  lot(
    'Laird tower',
    1.15,
    1.15,
    2.9,
    1,
    (k) => {
      // Defended against everybody. Mostly cousins.
      const c = '#d8b8a0'
      k.put('box', 0, 0, -0.5, 1.1, 1.1, 0.54, STONE[1]!, RUBBLE(0.8)).put(
        'house',
        0,
        0.06,
        0.04,
        0.76,
        0.7,
        1.66,
        c,
        face(0, 1, 0.55, 0.38, 0.52),
      )
      for (const [x, y] of [
        [-0.4, -0.3],
        [0.4, 0.42],
      ] as const) {
        k.put('cone', x, y, 1.46, 0.36, 0.36, -0.3, STONE[2]!, ASHLAR(0.4)).put(
          'tube',
          x,
          y,
          1.44,
          0.33,
          0.33,
          0.47,
          c,
          LIME(0.3),
        )
        glass(k, x, y - 0.165, 1.56, 0.1, 0.19)
        k.put('cone', x, y, 1.9, 0.44, 0.44, 0.5, SLATE[0]!, SHAKES(0.4)).put(
          'ball',
          x,
          y,
          2.42,
          0.05,
          0.05,
          0.08,
          GOLD,
          COPPER(0),
        )
      }
      k.put('box', 0, 0.06, 1.68, 0.84, 0.78, 0.07, STONE[2]!, ASHLAR(0.4))
      gable(k, 0, 0.06, 1.75, 0.66, 0.6, 0.46, SLATE[0]!, SHAKES(0.4), c, LIME(0.3), 0, 0.03)
      for (const s of [-1, 1]) {
        crowsteps(k, s * 0.34, 0.06, 1.74, 0.66, 0.5, c, LIME(0.3))
      }
      lum(k, 0.34, 0.06, 2.2, 0.26, c, LIME(0.3), 0.15, 0.3)
      k.put('box', 0, -0.3, 0.04, 0.34, 0.06, 0.42, STONE[2]!, ROCK(0.3))
        .put('box', 0, -0.325, 0.04, 0.2, 0.03, 0.33, WOOD[1]!, UPRIGHT(0.2))
        .put('box', 0, -0.3, 0.56, 0.17, 0.03, 0.17, GOLD, COPPER(0.1))
      steps(k, 0, -0.36, 0.04, 2, 0.34, STONE[2]!, ASHLAR(0.4))
      k.put('cyl', -0.4, -0.3, 2.4, 0.02, 0.02, 0.4, CREAM).put(
        'box',
        -0.28,
        -0.3,
        2.62,
        0.24,
        0.012,
        0.15,
        NAVY,
        moving(SMOOTH, 'sway'),
      )
    },
    { most: 2, shine: [[0, -0.6, 0.3, 0.7]] },
  ),
  lot(
    'Kirk',
    1.1,
    1.55,
    2.2,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 1.06, 1.5, 0.54, STONE[1]!, RUBBLE(0.8)).put(
        'house',
        0,
        0.2,
        0.04,
        0.72,
        0.92,
        0.56,
        STONE[0]!,
        face(3, 7, 0.56, 0.3, 0.8),
      )
      slated(k, 0, 0.2, 0.6, 0.92, 0.72, 0.5, SLATE[0]!, STONE[0]!, RUBBLE(0.5), Math.PI / 2)
      k.put('box', 0, -0.32, 0.04, 0.42, 0.36, 1.2, STONE[0]!, RUBBLE(0.5))
        .put('box', 0, -0.32, 1.24, 0.48, 0.42, 0.06, STONE[2]!, ASHLAR(0.4))
        .put('spire', 0, -0.32, 1.3, 0.46, 0.41, 0.76, SLATE[0]!, SHAKES(0.4))
        .put('box', 0, -0.32, 2.02, 0.02, 0.02, 0.18, GOLD)
        .put('box', 0, -0.32, 2.12, 0.1, 0.02, 0.02, GOLD)
      k.put('tube', 0, -0.485, 1.0, 0.24, 0.24, 0.03, CREAM, lamp(1.2, 0), FRONT)
        .bar('box', [0, -0.52, 1.0], [0.05, -0.52, 1.07], 0.014, BLACK)
        .bar('box', [0, -0.52, 1.0], [-0.02, -0.52, 0.91], 0.014, BLACK)
      door(k, 0, -0.5, 0.04, RED, 0.2, 0.34)
      k.put('box', 0, -0.505, 0.38, 0.32, 0.05, 0.06, STONE[2]!, ROCK(0.3))
      for (const [x, y] of [
        [-0.42, -0.5],
        [-0.46, -0.3],
        [0.42, -0.56],
        [0.45, -0.34],
      ] as const) {
        k.put('box', x, y, -0.05, 0.12, 0.04, 0.2, STONE[2]!, ROCK(0.7), turned(0, x * 0.2))
      }
    },
    { most: 1, shine: [[0, -0.75, 0.2, 0.6]] },
  ),
  lot(
    'The Slipped Disc hotel',
    1.8,
    1.3,
    1.95,
    1,
    (k) => {
      // Rooms, ales, chiropractor on Tuesdays.
      k.put('box', 0, 0, -0.5, 1.74, 1.24, 0.55, STONE[1]!, RUBBLE(0.7)).put(
        'house',
        -0.16,
        0.18,
        0.05,
        1.2,
        0.68,
        0.9,
        WASH,
        face(0, 1, 0.45, 0.3, 0.8),
      )
      slated(k, -0.16, 0.18, 0.95, 1.2, 0.68, 0.44, SLATE[0]!, WASH, LIME(0.3))
      k.put('house', 0.56, 0.06, 0.05, 0.5, 0.86, 0.9, STONE[0]!, face(0, 7, 0.45, 0.26, 0.8))
      slated(k, 0.56, 0.06, 0.95, 0.86, 0.5, 0.46, SLATE[0]!, STONE[0]!, RUBBLE(0.4), Math.PI / 2)
      for (const [x, y] of [
        [-0.74, 0.18],
        [0.2, 0.18],
      ] as const) {
        lum(k, x, y, 1.28, 0.26, WASH, LIME(0.4), 0.18, 0.3)
      }
      k.put('box', -0.26, -0.18, 0.44, 0.86, 0.04, 0.12, BLACK, BOARDS(0))
      board(k, -0.26, -0.2, 0.45, 0.82, 0.1, BLACK, GOLD, 0, BOARDS(0))
      door(k, -0.26, -0.165, 0.05, GREEN, 0.2, 0.34)
      for (const x of [-0.56, 0.04]) {
        k.put('box', x, -0.17, 0.16, 0.24, 0.03, 0.22, '#ffc870', [1.9, 0, 11.1, 0])
          .put('box', x, -0.19, 0.16, 0.02, 0.02, 0.22, BLACK)
          .put('box', x, -0.19, 0.27, 0.24, 0.02, 0.02, BLACK)
      }
      k.put('box', -0.74, -0.34, 0.78, 0.03, 0.38, 0.03, BLACK, IRON(0.1))
        .put('tube', -0.755, -0.42, 0.66, 0.26, 0.26, 0.03, '#a8acb0', moving(METAL, 'sway'), turned(0, 0, Math.PI / 2))
        .put('tube', -0.77, -0.42, 0.66, 0.1, 0.1, 0.06, BLACK, moving(SMOOTH, 'sway'), turned(0, 0, Math.PI / 2))
      for (const x of [-0.66, -0.42]) {
        cask(k, x, -0.44, 0.04, 0.2)
      }
      k.put('box', -0.54, -0.44, 0.27, 0.42, 0.2, 0.03, WOOD[2]!, TIMBER(0.2))
      for (const x of [-0.6, -0.48]) {
        k.put('cyl', x, -0.44, 0.3, 0.05, 0.05, 0.08, '#b8762c')
      }
      highlander(k, -0.06, -0.42, 0.05, 1.2, PLAID[1], '#7a5a3a')
    },
    { most: 1, shine: [[-0.3, -0.5, 0.4, 1.2]] },
  ),
  lot(
    'Tweed mill',
    1.9,
    1.3,
    1.8,
    1,
    (k) => {
      k.put('box', -0.1, 0, -0.5, 1.6, 1.2, 0.54, STONE[1]!, RUBBLE(0.7)).put(
        'house',
        -0.14,
        0.12,
        0.04,
        1.2,
        0.76,
        0.9,
        STONE[0]!,
        face(0, 7, 0.45, 0.24, 0.8),
      )
      slated(k, -0.14, 0.12, 0.94, 1.2, 0.76, 0.42, SLATE[1]!, STONE[0]!, RUBBLE(0.4))
      k.put('box', -0.52, 0.4, 0.3, 0.24, 0.24, 1.4, '#8a4a38', [0, 0, 9.85, 0])
        .put('box', -0.52, 0.4, 1.68, 0.29, 0.29, 0.06, STONE[2]!, ASHLAR(0.3))
        .fume(-0.52, 0.4, 1.8, 0.5)
      k.put('mill', 0.62, 0.3, 0.42, 0.96, 0.96, 0.28, WOOD[1]!, moving(TIMBER(0.6), 'wheel'), FRONT)
        .bar('cyl', [0.62, 0.36, 0.42], [0.62, -0.04, 0.42], 0.08, BLACK)
        .put('box', 0.66, 0.16, -0.46, 0.5, 0.92, 0.42, STONE[0]!, RUBBLE(0.8))
        .put('box', 0.66, 0.16, -0.05, 0.36, 0.84, 0.025, '#2a4a50', POND())
        .put('box', 0.8, -0.06, -0.1, 0.09, 0.09, 0.56, STONE[2]!, ASHLAR(0.6))
      door(k, -0.42, -0.265, 0.04, NAVY, 0.2, 0.34)
      board(k, -0.12, -0.27, 0.45, 0.9, 0.12, NAVY, CREAM, 0, BOARDS(0))
      for (const [i, c] of PLAID.entries()) {
        k.put('tube', -0.06 + i * 0.17, -0.4, 0.13, 0.155, 0.155, 0.3, c, TARTAN(0), turned(0.5, Math.PI / 2))
      }
      k.put('box', 0.1, -0.44, 0.02, 0.6, 0.28, 0.07, WOOD[0]!, BOARDS(0.4))
    },
    { most: 1 },
  ),
  lot(
    'Village smiddy',
    1.4,
    1.1,
    1.3,
    1,
    (k) => {
      // Everything by eye, and the eye is calibrated.
      k.put('box', 0, 0, -0.5, 1.34, 1.02, 0.54, STONE[1]!, RUBBLE(0.8))
        .put('box', -0.26, 0.14, 0.04, 0.62, 0.6, 0.5, STONE[0]!, RUBBLE(0.6))
        .put('box', 0.34, 0.4, 0.04, 0.64, 0.1, 0.5, STONE[0]!, RUBBLE(0.6))
        .put('box', 0.61, 0.14, 0.04, 0.1, 0.6, 0.5, STONE[0]!, RUBBLE(0.6))
      slated(k, 0.04, 0.14, 0.54, 1.22, 0.6, 0.38, SLATE[2]!, STONE[0]!, RUBBLE(0.5))
      k.put('box', 0.34, 0.24, 0.04, 0.3, 0.2, 0.17, STONE[1]!, RUBBLE(0.2)).put(
        'lumps',
        0.34,
        0.24,
        0.18,
        0.28,
        0.2,
        0.11,
        '#ff7a2a',
        lamp(4, 0.8),
      )
      lum(k, 0.34, 0.3, 0.7, 0.42, STONE[0], RUBBLE(0.5), 0.2, 0.5)
      k.put('cyl', 0.24, -0.2, 0.04, 0.15, 0.15, 0.13, WOOD[1]!, TIMBER(0.3))
        .put('box', 0.24, -0.2, 0.17, 0.12, 0.07, 0.07, '#4a4e52', IRON(0.1))
        .put('box', 0.26, -0.2, 0.235, 0.26, 0.08, 0.035, '#5a5e62', IRON(0))
      someone(k, 0.5, -0.24, 0.04, WOOD[0]!, -1.2, true)
      door(k, -0.3, -0.17, 0.04, BLACK, 0.18, 0.33)
      k.put('ring', -0.3, -0.18, 0.44, 0.16, 0.16, 0.04, '#6a6e72', IRON(0.3), FRONT)
      for (let i = 0; i < 3; i++) {
        k.put(
          'ring',
          -0.52 + i * 0.03,
          -0.3 - i * 0.03,
          0.17,
          0.36,
          0.36,
          0.03,
          '#5a4a3a',
          IRON(0.6),
          turned(0, Math.PI / 2 - 0.2),
        )
      }
    },
    { most: 1, shine: [[0.3, -0.3, 0.3, 1.1]] },
  ),
  lot(
    'Fish and chips',
    1.15,
    1.05,
    1.3,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 1.1, 0.98, 0.54, STONE[1]!, RUBBLE(0.7)).put(
        'box',
        0,
        0.12,
        0.04,
        0.86,
        0.6,
        0.5,
        '#7fa0b0',
        LIME(0.3),
      )
      slated(k, 0, 0.12, 0.54, 0.86, 0.6, 0.34, SLATE[0]!, '#7fa0b0', LIME(0.2))
      k.put('box', 0.12, -0.19, 0.18, 0.44, 0.03, 0.26, '#ffd080', [2, 0, 11.1, 0]).put(
        'box',
        0.12,
        -0.3,
        0.47,
        0.56,
        0.27,
        0.03,
        NAVY,
        [0, 0, 3.8, 0],
        turned(0, 0.42),
      )
      door(k, -0.26, -0.185, 0.04, CREAM, 0.17, 0.33)
      // Chips: long, golden, and swept up twice a day.
      k.put('ball', -0.02, -0.02, 1.0, 0.62, 0.15, 0.27, '#8fa8b8', [0, 0, 0.35, 0.3])
        .put('cone', -0.46, -0.02, 1.0, 0.26, 0.06, 0.3, '#7a98aa', SMOOTH, ALONG)
        .put('ball', 0.18, -0.09, 1.04, 0.06, 0.03, 0.06, '#fbf8ee')
        .put('ball', 0.18, -0.105, 1.04, 0.03, 0.02, 0.03, BLACK)
      k.put('stub', 0.4, -0.38, 0.22, 0.2, 0.2, -0.2, '#efe6d0', WEAVE(0))
      for (let i = 0; i < 6; i++) {
        k.put(
          'box',
          0.36 + (i % 3) * 0.045,
          -0.41 + Math.floor(i / 3) * 0.06,
          0.16,
          0.025,
          0.025,
          0.14 + (i % 2) * 0.04,
          '#e8b83a',
          SMOOTH,
          turned(i, 0.2),
        )
      }
      lum(k, 0.42, 0.12, 0.8, 0.2, '#7fa0b0', LIME(0.3), 0.14, 0.24)
      someone(k, -0.02, -0.38, 0.04, '#e8c23a', 2.9)
    },
    { most: 1, shine: [[0.1, -0.5, 0.3, 1.0]] },
  ),
  lot(
    'Shortbread bakery',
    1.1,
    1.0,
    1.3,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 1.04, 0.94, 0.54, STONE[1]!, RUBBLE(0.7)).put(
        'box',
        0,
        0.12,
        0.04,
        0.8,
        0.58,
        0.5,
        WASH,
        LIME(0.3),
      )
      slated(k, 0, 0.12, 0.54, 0.8, 0.58, 0.36, SLATE[1]!, WASH, LIME(0.3))
      door(k, -0.24, -0.175, 0.04, RED, 0.17, 0.33)
      k.put('box', 0.14, -0.18, 0.18, 0.36, 0.03, 0.26, '#ffcf80', [1.9, 0, 11.1, 0]).put(
        'box',
        0.0,
        -0.29,
        0.47,
        0.84,
        0.27,
        0.03,
        PLAID[0]!,
        TARTAN(0),
        turned(0, 0.42),
      )
      for (const [i, a] of [-0.5, 0, 0.5].entries()) {
        k.put(
          'box',
          (i - 1) * 0.2,
          -0.02,
          0.84 + (i === 1 ? 0.06 : 0),
          0.13,
          0.07,
          0.36,
          '#e4b868',
          WEAVE(0),
          turned(0, 0, a * 0.5),
        )
      }
      lum(k, 0.38, 0.12, 0.82, 0.2, WASH, LIME(0.3), 0.15, 0.3)
      k.put('box', 0.2, -0.38, 0.04, 0.34, 0.15, 0.13, WOOD[2]!, BOARDS(0))
      for (let i = 0; i < 4; i++) {
        k.put('box', 0.08 + i * 0.08, -0.38, 0.17, 0.05, 0.11, 0.025, '#e4b868', SMOOTH)
      }
    },
    { most: 1 },
  ),
  lot(
    'Glen school',
    1.4,
    1.15,
    1.5,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 1.34, 1.08, 0.54, STONE[1]!, RUBBLE(0.7)).put(
        'house',
        -0.08,
        0.14,
        0.04,
        1.0,
        0.62,
        0.5,
        STONE[2]!,
        face(3, 7, 0.5, 0.28, 0.7),
      )
      slated(k, -0.08, 0.14, 0.54, 1.0, 0.62, 0.4, SLATE[0]!, STONE[2]!, RUBBLE(0.4))
      k.put('box', 0.32, -0.16, 0.04, 0.36, 0.22, 0.5, STONE[2]!, RUBBLE(0.4))
      slated(k, 0.32, -0.12, 0.54, 0.3, 0.36, 0.26, SLATE[0]!, STONE[2]!, RUBBLE(0.4), Math.PI / 2)
      door(k, 0.32, -0.275, 0.04, NAVY, 0.19, 0.33)
      k.put('box', -0.56, 0.14, 0.9, 0.12, 0.2, 0.26, STONE[2]!, ASHLAR(0.4))
        .put('ball', -0.56, 0.02, 0.99, 0.11, 0.11, 0.13, GOLD, COPPER(0))
        .put('roof', -0.56, 0.12, 1.16, 0.16, 0.3, 0.12, STONE[2]!, ROCK(0.4))
      for (let i = 0; i < 4; i++) {
        someone(k, -0.5 + i * 0.16, -0.36 - (i % 2) * 0.05, 0.04, NAVY, i * 1.4, i === 2, '#5a5a5a', '#d8a07c', 0.72)
      }
      dyke(k, -0.2, -0.5, -0.05, 0.8, 0.2, 0, 0.1)
    },
    { most: 1 },
  ),
]

const wonders = [
  thing(
    'Castle McChatter',
    'flat',
    2.6,
    4.0,
    1,
    (k) => {
      // Seven sieges, no roof. The clan could never get rid of the vibration.
      const R = RUBBLE(0.65)
      k.put('dome', 0, 0.05, -0.5, 5.1, 4.7, 1.9, '#6f7a44', EARTH(1)).put(
        'cobble',
        0.3,
        0.2,
        -0.6,
        3.7,
        3.3,
        1.22,
        STONE[1]!,
        ROCK(0.7),
        0.2,
      )
      const Z = 0.5
      k.put('shell', -1.0, 0.7, Z - 0.3, 1.4, 1.4, 3.6, STONE[0]!, R, 2.2).put(
        'shell',
        1.35,
        -0.5,
        Z - 0.3,
        1.05,
        1.05,
        2.5,
        STONE[2]!,
        R,
        4.6,
      )
      k.put('ruin', 0.26, 1.06, Z - 0.2, 2.0, 0.22, 2.0, STONE[0]!, R)
        .put('ruin', 1.36, 0.5, Z - 0.2, 1.5, 0.22, 1.5, STONE[1]!, R, Math.PI / 2)
        .put('ruin', 0.74, -0.86, Z - 0.2, 0.9, 0.22, 1.1, STONE[2]!, R, Math.PI)
        .put('ruin', -1.24, -0.32, Z - 0.2, 1.2, 0.22, 1.5, STONE[1]!, R, -Math.PI / 2)
      // The gatehouse, which held. Somebody has to sell the tickets.
      for (const s of [-1, 1]) {
        k.put('tube', -0.46 + s * 0.42, -0.94, Z - 0.3, 0.5, 0.5, 1.7, STONE[0]!, R)
        for (const h of [0.5, 0.98]) {
          k.put('box', -0.46 + s * 0.42, -1.19, Z + h, 0.045, 0.03, 0.24, '#1c1d1e', SMOOTH)
        }
        k.put('tube', -0.46 + s * 0.42, -0.94, Z + 1.36, 0.58, 0.58, 0.12, STONE[2]!, ASHLAR(0.6))
        around(7, 0.25, (x, y, a) =>
          k.put('box', -0.46 + s * 0.42 + x, -0.94 + y, Z + 1.46, 0.09, 0.13, 0.14, STONE[0]!, ROCK(0.5), a),
        )
      }
      k.put('arch', -0.46, -0.94, Z - 0.05, 0.62, 0.4, 0.9, STONE[2]!, ASHLAR(0.5))
        .put('box', -0.46, -0.94, Z + 0.8, 0.5, 0.34, 0.4, STONE[0]!, R)
        .put('box', -0.46, -1.16, Z + 0.9, 0.3, 0.03, 0.36, PLAID[0]!, TARTAN(0.1))
      for (let i = 0; i < 4; i++) {
        k.put('box', -0.6 + i * 0.095, -0.96, Z, 0.022, 0.022, 0.72, BLACK, IRON(0.7))
      }
      for (let i = 0; i < 6; i++) {
        k.put('box', -0.46, -1.3 - i * 0.12, -0.3, 0.56, 0.13, 0.76 - i * 0.075, STONE[i % 3]!, ASHLAR(0.6))
      }
      for (const [x, y, z] of [
        [-0.08, 0.98, 1.0],
        [0.24, 0.98, 0.7],
      ] as const) {
        k.put('box', x, y - 0.03, Z + z, 0.16, 0.24, 0.34, '#1c1d1e', SMOOTH)
      }
      k.put('cyl', -1.0, 1.2, Z + 3.0, 0.035, 0.035, 0.9, WOOD[1]!).put(
        'box',
        -0.78,
        1.2,
        Z + 3.52,
        0.44,
        0.016,
        0.28,
        '#2f5c9a',
        moving(SMOOTH, 'sway'),
      )
      k.put('box', -0.78, 1.19, Z + 3.63, 0.44, 0.022, 0.05, '#f4f2ea', moving(SMOOTH, 'sway')).put(
        'box',
        -0.78,
        1.19,
        Z + 3.52,
        0.06,
        0.022,
        0.28,
        '#f4f2ea',
        moving(SMOOTH, 'sway'),
      )
      for (const [x, y] of [
        [-1.7, -1.1],
        [1.9, -1.2],
        [2.0, 0.9],
        [-1.9, 0.9],
        [0.5, -1.7],
      ] as const) {
        heather(k, x, y, 0.1, 0.6)
      }
      for (const [x, y] of [
        [0.3, 0.3],
        [0.7, -0.1],
        [-0.2, 0.5],
        [0.5, 0.62],
      ] as const) {
        k.put('cobble', x, y, Z + 0.05, 0.26, 0.2, 0.2, STONE[1]!, ROCK(0.7), x * 7)
      }
      piper(k, 0.2, -1.36, 0.34, 0.2)
      someone(k, 0.0, 0.0, Z + 0.1, '#e8c23a', 0.4, true)
      sheep(k, 1.7, -1.5, 0.06, 1)
      for (const s of [-1, 1]) {
        k.put('cone', -0.46 + s * 0.42, -1.24, Z + 0.6, 0.09, 0.09, 0.2, '#ff9a3a', lamp(5, 0.5)).put(
          'cone',
          -0.46 + s * 0.42,
          -1.23,
          Z + 0.6,
          0.07,
          0.07,
          -0.16,
          BLACK,
          IRON(0.3),
        )
      }
    },
    {
      most: 1,
      shine: [
        [-0.46, -1.5, 0.5, 1.4],
        [0.2, 0.2, 0.6, 1.0],
      ],
    },
  ),
  thing(
    'The Angel Share distillery',
    'flat',
    2.7,
    2.9,
    1,
    (k) => {
      // Two percent a year evaporates. Nobody has ever asked for a root cause analysis.
      k.put('box', 0, 0, -0.5, 4.7, 2.5, 0.56, STONE[1]!, RUBBLE(0.6)).put(
        'box',
        0,
        0,
        0.05,
        4.6,
        2.4,
        0.02,
        STONE[2]!,
        ASHLAR(0.6),
      )
      // The still house shows what it has: the whole front is glass, or was meant to be. They went without.
      k.put('box', 0.55, 0.78, 0.06, 2.0, 0.14, 1.1, WASH, LIME(0.4))
      for (const x of [-0.42, 1.52]) {
        k.put('box', x, 0.3, 0.06, 0.12, 1.1, 1.1, WASH, LIME(0.4))
      }
      gable(k, 0.55, 0.3, 1.14, 2.06, 1.1, 0.5, SLATE[0]!, SHAKES(0.4), WASH, LIME(0.3), 0, 0.07)
      k.put('box', 0.55, -0.24, 1.0, 1.9, 0.08, 0.16, BLACK, BOARDS(0))
      for (const x of [0.22, 0.88]) {
        k.put('box', x, -0.24, 0.06, 0.06, 0.06, 0.96, BLACK, IRON(0.1))
      }
      board(k, 0.55, -0.29, 1.0, 1.7, 0.16, BLACK, GOLD, 0, BOARDS(0))
      for (const x of [-0.1, 0.55, 1.2]) {
        k.put('tube', x, 0.24, 0.06, 0.5, 0.5, 0.14, '#8a4a38', [0, 0, 9.85, 0])
          .put('still', x, 0.24, 0.18, 0.56, 0.56, 0.92, '#e08a50', [0.16, 0.12, COPPER(0.05)[2], COPPER(0.05)[3]])
          .bar('cyl', [x, 0.24, 1.04], [x + 0.2, 0.5, 0.92], 0.07, COPPER_, COPPER(0.1))
          .bar('cyl', [x + 0.2, 0.5, 0.93], [x + 0.2, 0.54, 0.4], 0.06, COPPER_, COPPER(0.15))
          .put('tube', x + 0.2, 0.56, 0.06, 0.24, 0.24, 0.4, WOOD[2]!, UPRIGHT(0.2))
          .put('box', x, -0.03, 0.09, 0.12, 0.03, 0.09, '#ff9a3a', lamp(4, 0.6))
      }
      someone(k, 0.3, -0.1, 0.07, '#efe6d0', 0.4, false, NAVY)
      // Two kilns with their hats on.
      for (const [x, y] of [
        [-1.55, 0.5],
        [-1.0, 0.72],
      ] satisfies Array<[number, number]>) {
        k.put('house', x, y, 0.06, 0.66, 0.66, 1.0, STONE[0]!, face(0, 7, 0.5, 0.34, 0.5))
          .put('spire', x, y, 1.04, 0.82, 0.82, 0.9, SLATE[0]!, SHAKES(0.4))
          .put('box', x, y, 1.62, 0.26, 0.26, 0.26, BLACK, UPRIGHT(0))
          .put('spire', x, y, 1.84, 0.5, 0.5, 0.16, SLATE[2]!, SHAKES(0.2))
          .put('box', x, y, 1.96, 0.17, 0.17, 0.12, BLACK, UPRIGHT(0))
          .put('spire', x, y, 2.06, 0.3, 0.3, 0.3, SLATE[2]!, SHAKES(0.2))
          .put('ball', x, y, 2.38, 0.05, 0.05, 0.09, GOLD, COPPER(0))
          .fume(x, y, 1.86, 0.62)
      }
      k.put('tube', -1.96, -0.4, 0.06, 0.36, 0.36, 2.0, '#8a4a38', [0, 0, 9.85, 0])
        .put('stub', -1.96, -0.4, 2.02, 0.42, 0.42, 0.12, STONE[2]!, ASHLAR(0.4))
        .fume(-1.96, -0.4, 2.2, 0.55)
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 4 - j; i++) {
          cask(k, -1.1 + (i - (3 - j) / 2) * 0.33, -0.7, 0.06 + j * 0.27, 0.31, true)
        }
      }
      for (const [x, y] of [
        [1.75, -0.8],
        [2.02, -0.94],
        [1.96, -0.6],
      ] as const) {
        cask(k, x, y, 0.06, 0.27)
      }
      k.put('box', 0.95, -0.86, 0.06, 0.7, 0.4, 0.05, WOOD[0]!, BOARDS(0.3))
      for (let i = 0; i < 3; i++) {
        k.put('tube', 0.75 + i * 0.2, -0.86, 0.11, 0.13, 0.13, 0.17, '#b8762c', [0, 0, 0.12, 0]).put(
          'cyl',
          0.75 + i * 0.2,
          -0.86,
          0.28,
          0.045,
          0.045,
          0.08,
          '#b8762c',
          [0, 0, 0.12, 0],
        )
      }
      k.put('box', 0.55, 0.0, 1.06, 1.7, 0.06, 0.05, '#ffdc98', lamp(5, 0.7))
      someone(k, 0.16, -0.94, 0.06, GREEN, 2.6, true)
      highlander(k, -0.2, -0.9, 0.06, 0.3, PLAID[2], '#6a5a44')
      // The angels come for theirs in person.
      k.put('ball', -0.2, 0.3, 2.1, 0.15, 0.12, 0.2, '#fbf8ee', lamp(1, 0.1))
        .put('ball', -0.2, 0.3, 2.25, 0.1, 0.1, 0.11, '#e8b898')
        .put('ring', -0.2, 0.3, 2.295, 0.14, 0.14, 0.02, GOLD, lamp(4, 0.5))
        .bar('cyl', [-0.2, 0.3, 1.6], [-0.2, 0.3, 2.04], 0.014, '#a8acb0')
      for (const s of [-1, 1]) {
        k.put('ball', -0.2 + s * 0.12, 0.34, 2.15, 0.18, 0.03, 0.12, '#fbf8ee', MATTE, turned(0, 0, -s * 0.5))
      }
    },
    {
      most: 1,
      shine: [
        [0.55, -0.3, 0.3, 1.8],
        [-1.2, -0.7, 0.3, 0.8],
        [1.3, -0.9, 0.3, 0.7],
      ],
    },
  ),
  thing(
    'Stones of Datum',
    'flat',
    2.3,
    2.1,
    1,
    (k) => {
      // Set out in 2900 BC. Every fixture since then has referred to it.
      k.put('dome', 0, 0, -0.26, 4.7, 4.6, 0.7, '#7a8248', EARTH(1))
      around(
        13,
        1.72,
        (x, y, a, i) => {
          const h = 1.2 + ((i * 7) % 5) * 0.12
          k.put(
            'menhir',
            x,
            y,
            -0.3,
            0.44,
            0.3,
            h + 0.3,
            STONE[i % 3]!,
            ROCK(0.85),
            turned(a + Math.PI / 2, (((i * 5) % 3) - 1) * 0.05, (((i * 3) % 3) - 1) * 0.06),
          )
        },
        0.24,
      )
      k.put('menhir', 0.1, 0.12, -0.3, 0.7, 0.4, 2.4, STONE[0]!, ROCK(0.8), turned(0.2, 0.03, 0.02))
      for (const [a, l] of [
        [0.8, 1],
        [2.4, 1],
      ] as const) {
        const [x, y] = [Math.cos(a) * 0.86, Math.sin(a) * 0.86]
        for (const s of [-1, 1]) {
          k.put(
            'menhir',
            x - Math.sin(a) * s * 0.26,
            y + Math.cos(a) * s * 0.26,
            -0.2,
            0.3,
            0.26,
            1.3 * l,
            STONE[1]!,
            ROCK(0.8),
            a,
          )
        }
        k.put('cobble', x, y, 0.98, 0.96, 0.32, 0.26, STONE[2]!, ROCK(0.8), a + Math.PI / 2)
      }
      k.put('cobble', 0.06, -0.66, 0.0, 0.8, 0.44, 0.26, STONE[2]!, ROCK(0.6)).put(
        'cobble',
        -0.6,
        -1.2,
        -0.06,
        0.9,
        0.36,
        0.26,
        STONE[1]!,
        ROCK(0.8),
        0.5,
      )
      for (const [x, y] of [
        [-1.2, -0.5],
        [1.1, 0.7],
        [0.9, -0.9],
        [-0.8, 1.2],
        [1.9, -0.9],
        [-1.95, 0.7],
      ] as const) {
        heather(k, x, y, 0.04, 0.44)
      }
      someone(k, -0.36, -0.5, 0.1, '#e4dcc8', 2.8, true, '#e4dcc8')
      someone(k, 0.5, -0.5, 0.1, '#e4dcc8', 3.6, true, '#e4dcc8')
      someone(k, 1.1, -1.5, 0.06, '#c8302a', 2.8)
      sheep(k, -1.1, -1.5, 0.06, 0.4)
      sheep(k, 1.4, 0.0, 0.08, 2.4)
      k.put('box', 0.06, -0.66, 0.25, 0.26, 0.05, 0.05, '#c8ccd0', METAL)
    },
    { most: 2, shine: [[0, -0.4, 0.2, 0.8]] },
  ),
  thing(
    'Steam over the Glenfeed Viaduct',
    'flat',
    3.0,
    3.1,
    1,
    (k) => {
      const Z = 1.76
      for (let i = 0; i < 6; i++) {
        k.put('taper', -2.35 + i * 0.94, 0, -0.5, 0.42, 0.74, Z - 0.3, STONE[i % 3]!, ASHLAR(0.65)).put(
          'box',
          -2.35 + i * 0.94,
          0,
          0.86,
          0.36,
          0.6,
          0.07,
          STONE[2]!,
          ASHLAR(0.4),
        )
      }
      for (let i = 0; i < 5; i++) {
        k.put('arch', -1.88 + i * 0.94, 0, 0.92, 0.96, 0.54, 0.78, STONE[(i + 1) % 3]!, ASHLAR(0.6))
      }
      k.put('box', 0, 0, Z - 0.1, 5.3, 0.54, 0.16, STONE[0]!, ASHLAR(0.6)).put(
        'box',
        0,
        0,
        Z + 0.04,
        5.36,
        0.64,
        0.04,
        STONE[2]!,
        ASHLAR(0.5),
      )
      for (const s of [-1, 1]) {
        k.put('box', 0, s * 0.28, Z + 0.07, 5.36, 0.06, 0.14, STONE[0]!, ASHLAR(0.6))
      }
      for (const s of [-1, 1]) {
        k.put('box', 0, s * 0.11, Z + 0.08, 5.3, 0.025, 0.035, '#8a8f92', IRON(0.3))
      }
      // Runs to a timetable written before clocks agreed.
      const W = Z + 0.1
      const wheel = (x: number, r: number, c = RED) => {
        for (const s of [-1, 1]) {
          k.put(
            r > 0.1 ? 'wheel' : 'tube',
            x,
            s * 0.13 + 0.015,
            W + r,
            r * 2,
            r * 2,
            0.03,
            c,
            moving(IRON(0.1), 'belt'),
            FRONT,
          )
        }
      }
      for (const x of [1.3, 1.58, 1.86]) {
        wheel(x, 0.12)
      }
      for (const x of [2.1, 2.24]) {
        wheel(x, 0.06, BLACK)
      }
      for (const s of [-1, 1]) {
        k.bar('box', [1.24, s * 0.165, W + 0.1], [1.92, s * 0.165, W + 0.1], 0.025, '#c8ccd0', METAL).put(
          'cyl',
          2.0,
          s * 0.15,
          W + 0.13,
          0.1,
          0.1,
          0.17,
          BLACK,
          IRON(0.1),
          ALONG,
        )
      }
      k.put('box', 1.66, 0, W + 0.12, 1.3, 0.26, 0.06, BLACK, IRON(0.1))
        .put('tube', 1.5, 0, W + 0.31, 0.27, 0.27, 0.72, GREEN, IRON(0.05), ALONG)
        .put('tube', 2.2, 0, W + 0.31, 0.28, 0.28, 0.08, BLACK, IRON(0.05), ALONG)
        .put('tube', 2.27, 0, W + 0.31, 0.2, 0.2, 0.02, '#c8ccd0', METAL, ALONG)
      for (const x of [1.62, 1.84, 2.06]) {
        k.put('ring', x, 0, W + 0.31, 0.29, 0.29, 0.025, GOLD, COPPER(0), ALONG)
      }
      k.put('stub', 2.1, 0, W + 0.42, 0.12, 0.12, 0.2, BLACK, IRON(0.1))
        .put('ring', 2.1, 0, W + 0.62, 0.13, 0.13, 0.04, GOLD, COPPER(0))
        .fume(2.1, 0, W + 0.72, 0.6)
        .fume(2.06, 0, W + 0.7, 0.45)
        .put('ball', 1.78, 0, W + 0.45, 0.14, 0.14, 0.13, GOLD, COPPER(0))
        .put('box', 1.36, 0, W + 0.18, 0.32, 0.32, 0.34, GREEN, IRON(0.05))
        .put('tube', 1.13, 0, W + 0.52, 0.14, 0.36, 0.42, BLACK, IRON(0.1), ALONG)
        .put('box', 2.32, 0, W + 0.11, 0.03, 0.34, 0.06, RED, IRON(0))
      for (const s of [-1, 1]) {
        k.put('box', 1.36, s * 0.162, W + 0.34, 0.15, 0.01, 0.11, '#ffcf80', LIT).put(
          'cyl',
          2.33,
          s * 0.12,
          W + 0.15,
          0.05,
          0.05,
          0.03,
          '#fff0c0',
          lamp(7, 0.5),
          ALONG,
        )
      }
      k.put('box', 0.94, 0, W + 0.12, 0.46, 0.3, 0.22, GREEN, IRON(0.1)).put(
        'cobble',
        0.94,
        0,
        W + 0.24,
        0.42,
        0.27,
        0.2,
        BLACK,
        ROCK(0),
      )
      for (const x of [0.8, 1.08]) {
        wheel(x, 0.06, BLACK)
      }
      for (const x of [0.12, -0.98, -2.08]) {
        for (const u of [-0.36, 0.36]) {
          wheel(x + u, 0.06, BLACK)
        }
        k.put('box', x, 0, W + 0.1, 1.02, 0.3, 0.05, BLACK, IRON(0.2))
          .put('box', x, 0, W + 0.15, 1.0, 0.31, 0.16, '#7a2230', IRON(0.05))
          .put('box', x, 0, W + 0.31, 1.0, 0.3, 0.13, CREAM, IRON(0.05))
          .put('tube', x - 0.52, 0, W + 0.44, 0.15, 0.33, 1.04, '#8a8c8a', IRON(0.15), ALONG)
        for (let i = 0; i < 6; i++) {
          k.put('box', x - 0.4 + i * 0.16, 0, W + 0.31, 0.11, 0.315, 0.1, '#ffd890', LIT)
        }
        k.put('box', x + 0.54, 0, W + 0.12, 0.08, 0.05, 0.03, BLACK)
      }
      for (const [x, y, s] of [
        [-1.88, -0.6, 0.5],
        [0, 0.6, 0.56],
        [1.9, -0.56, 0.5],
        [0.9, -0.7, 0.4],
      ] as const) {
        heather(k, x, y, -0.04, s)
      }
      sheep(k, -0.94, -0.5, 0, 0.6)
      sheep(k, 0.5, -0.36, 0, 3)
      k.put('cobble', -0.3, -0.7, -0.14, 0.4, 0.3, 0.32, STONE[1]!, ROCK(0.8))
    },
    {
      most: 1,
      shine: [
        [2.4, 0, 0.3, 1.0],
        [0, -0.6, 0.2, 0.6],
      ],
    },
  ),
  thing(
    'The Thing in the loch',
    'water',
    1.7,
    1.75,
    1,
    (k) => {
      // Major diameter unknown. The pitch has been photographed twice, both times out of focus.
      const c = '#3d5a4c'
      const s: Style = [0, 0, 0.22, 0]
      const neck: Array<[number, number, number, number]> = [
        [0.9, 0, -0.3, 0.46],
        [1.0, 0, 0.06, 0.4],
        [1.06, 0, 0.4, 0.34],
        [1.04, 0, 0.72, 0.29],
        [0.98, -0.01, 1.0, 0.26],
        [0.98, -0.03, 1.22, 0.24],
        [1.06, -0.05, 1.38, 0.23],
      ]
      for (let i = 0; i + 1 < neck.length; i++) {
        const [a, b] = [neck[i]!, neck[i + 1]!]
        k.bar('stub', [a[0], a[1], a[2]], [b[0], b[1], b[2] + 0.03], a[3], c, s).put(
          'ball',
          b[0],
          b[1],
          b[2],
          b[3] * 0.98,
          b[3] * 0.98,
          b[3] * 0.98,
          c,
          s,
        )
        k.bar(
          'box',
          [a[0] - a[3] * 0.44, a[1], (a[2] + b[2]) / 2],
          [a[0] - a[3] * 0.72, a[1], (a[2] + b[2]) / 2 + 0.1],
          0.09,
          '#2c4238',
          s,
        )
      }
      k.put('ball', 1.24, -0.06, 1.42, 0.5, 0.27, 0.24, c, s, turned(0, 0, 0.12)).put(
        'ball',
        1.42,
        -0.06,
        1.37,
        0.24,
        0.22,
        0.17,
        c,
        s,
      )
      for (const q of [-1, 1]) {
        k.put('ball', 1.2, -0.06 + q * 0.1, 1.54, 0.1, 0.09, 0.11, '#f4f0dc', MATTE)
          .put('ball', 1.235, -0.06 + q * 0.125, 1.55, 0.045, 0.05, 0.06, BLACK)
          .put('ball', 1.52, -0.06 + q * 0.05, 1.42, 0.03, 0.025, 0.03, '#1c2a24')
          .bar('cone', [1.06, -0.06 + q * 0.07, 1.5], [1.02, -0.06 + q * 0.12, 1.66], 0.05, c, s)
      }
      k.put('cyl', 1.14, -0.05, 1.5, 0.22, 0.22, 0.05, PLAID[0]!, TARTAN(0), turned(0, 0, -0.1)).put(
        'ball',
        1.14,
        -0.05,
        1.58,
        0.07,
        0.07,
        0.07,
        RED,
      )
      for (const [x, r, h] of [
        [0.1, 0.92, 0.42],
        [-0.72, 0.72, 0.3],
        [-1.32, 0.42, 0.17],
      ] as const) {
        k.put('dome', x, 0, -0.05, r, r * 0.6, (h + 0.05) * 2, c, s)
        for (let i = -2; i <= 2; i++) {
          k.bar(
            'cone',
            [x + i * r * 0.16, 0, h - i * i * r * 0.035 - 0.02],
            [x + i * r * 0.16 - 0.03, 0, h + 0.12 - i * i * r * 0.05],
            r * 0.15,
            '#2c4238',
            s,
          )
        }
      }
      k.bar('cone', [-1.5, 0, -0.1], [-1.64, 0.06, 0.34], 0.16, c, s)
      // Foam where it breaks the surface.
      for (const [x, w, d] of [
        [1.0, 0.7, 0.62],
        [0.1, 1.12, 0.74],
        [-0.72, 0.84, 0.56],
        [-1.4, 0.6, 0.36],
      ] as const) {
        k.put('ring', x, 0, 0.0, w, d, 0.03, '#dfeaea', [0, 0, 0.4, 0])
      }
    },
    { most: 2 },
  ),
  thing(
    'Highland games',
    'flat',
    2.5,
    1.9,
    1,
    (k) => {
      k.put('tube', 0, 0, -0.4, 4.6, 4.2, 0.46, '#7f9148', EARTH(0.62))
      dyke(k, 0, 1.98, 0, 1.8, 0.3)
      dyke(k, -1.75, 1.2, 0, 1.3, 0.3, 0.95)
      dyke(k, 1.75, 1.2, 0, 1.3, 0.3, -0.95)
      // The caber: six meters of tree, held to a tenth by a man in a skirt.
      k.bar('stub', [-0.2, -0.5, 0.32], [0.16, -0.3, 1.86], 0.13, '#a8845a', TIMBER(0.2))
      highlander(k, -0.24, -0.58, 0.06, 2.8, PLAID[0], '#efe6d0', true, 1.25)
      for (let i = 0; i < 2; i++) {
        k.put(
          'stub',
          0.7 + i * 0.05,
          -1.1 + i * 0.17,
          0.12,
          0.12,
          0.12,
          1.1,
          '#a8845a',
          TIMBER(0.3),
          turned(0.1 + i * 0.08, 0, Math.PI / 2),
        )
      }
      piper(k, -1.3, -0.9, 0.06, 0.5, PLAID[1])
      piper(k, -1.05, -1.02, 0.06, 0.4, PLAID[1])
      piper(k, -1.5, -0.7, 0.06, 0.6, PLAID[1])
      k.put('tube', -1.2, -1.24, 0.17, 0.2, 0.2, 0.13, CREAM, SMOOTH, turned(0.4, Math.PI / 2 - 0.3))
      // Tug of war: a tie since 1846.
      k.bar('cyl', [0.3, 0.72, 0.27], [1.7, 0.36, 0.27], 0.03, '#c8b48a')
      for (let i = 0; i < 3; i++) {
        highlander(k, 0.36 + i * 0.17, 0.72 - i * 0.045, 0.06, 0.8, PLAID[2], '#c8302a')
        highlander(k, 1.64 - i * 0.17, 0.38 + i * 0.045, 0.06, -2.2, PLAID[1], '#e8c23a')
      }
      for (const [x, y, c, s] of [
        [-0.95, 1.1, PLAID[0]!, 1],
        [0, 1.36, '#f4f1e6', 1.1],
        [0.95, 1.2, PLAID[2]!, 0.95],
      ] satisfies Array<[number, number, string, number]>) {
        const t = c[1] === 'f' ? LIME(0) : TARTAN(0.2)
        k.put('tube', x, y, 0.05, 0.74 * s, 0.74 * s, 0.36 * s, c, t)
          .put('cone', x, y, 0.4 * s, 0.9 * s, 0.9 * s, 0.5 * s, c, t)
          .put('cyl', x, y, 0.86 * s, 0.022, 0.022, 0.36, CREAM)
          .put('box', x + 0.12, y, 0.86 * s + 0.2, 0.22, 0.012, 0.13, '#2f5c9a', moving(SMOOTH, 'sway'))
          .put('box', x, y - 0.37 * s, 0.05, 0.2, 0.04, 0.32, '#3a2f2a', SMOOTH)
      }
      k.put('cobble', 0.1, -1.44, -0.05, 0.3, 0.26, 0.26, STONE[1]!, ROCK(0.2))
        .put('cyl', 1.1, -0.5, 0.0, 0.03, 0.03, 0.9, WOOD[1]!)
        .put('cyl', 1.6, -0.56, 0.0, 0.03, 0.03, 0.9, WOOD[1]!)
        .bar('box', [1.1, -0.5, 0.84], [1.6, -0.56, 0.84], 0.025, RED)
      k.put('cone', 1.36, -0.53, 1.06, 0.14, 0.14, -0.2, '#c89a54', STRAW)
      row(8, 2.6, (x, i) =>
        someone(
          k,
          x * 0.9,
          -1.72 + Math.abs(x) * 0.16,
          0.05,
          ['#2f5f8a', '#c8862c', '#efe6d0', '#4a7a3f', '#a8342a'][i % 5]!,
          2.8 + (i % 3) * 0.3,
          i % 3 === 1,
        ),
      )
      rope(k, [-1.9, -0.9, 0.86], [-0.9, 1.6, 0.94], 0.12, 0.01, CREAM, 9, (x, y, z, i) =>
        k.put('box', x, y, z - 0.1, 0.09, 0.012, 0.1, [RED, '#2f5c9a', GOLD][i % 3]!, SMOOTH, 1.1),
      )
      k.put('cyl', -1.9, -0.9, -0.1, 0.035, 0.035, 0.98, WOOD[1]!).put(
        'cyl',
        -0.9,
        1.6,
        -0.1,
        0.035,
        0.035,
        1.05,
        WOOD[1]!,
      )
    },
    {
      most: 1,
      shine: [
        [0, 1, 0.2, 1.1],
        [-1.1, -0.9, 0.2, 0.7],
        [1, -0.8, 0.2, 0.7],
      ],
    },
  ),
  thing(
    'The Old Beam Engine',
    'flat',
    1.9,
    3.5,
    1,
    (k) => {
      // Eleven revolutions a minute since 1811. The load meter has never moved.
      k.put('box', 0, 0, -0.5, 3.3, 1.9, 0.6, STONE[1]!, RUBBLE(0.7)).put(
        'house',
        -0.6,
        0.1,
        0.1,
        1.0,
        1.0,
        1.9,
        STONE[0]!,
        face(3, 7, 0.95, 0.44, 0.5),
      )
      slated(k, -0.6, 0.1, 2.0, 1.0, 1.0, 0.56, SLATE[0]!, STONE[0]!, RUBBLE(0.5), Math.PI / 2)
      k.put('tube', -1.26, 0.6, 0.0, 0.42, 0.42, 1.8, STONE[0]!, RUBBLE(0.6))
        .put('stub', -1.26, 0.6, 1.78, 0.4, 0.4, 1.1, '#8a4a38', [0, 0, 9.85, 0])
        .put('tube', -1.26, 0.6, 2.86, 0.42, 0.42, 0.08, STONE[2]!, ASHLAR(0.4))
        .fume(-1.26, 0.6, 3.0, 0.75)
      k.put('box', -0.08, 0.1, 1.44, 0.1, 0.5, 0.56, '#1c1d1e', SMOOTH)
      for (const s of [-1, 1]) {
        k.bar('box', [-0.2 + 0.1, 0.1 + s * 0.24, 1.66], [0.5, 0.1 + s * 0.24, 0.1], 0.08, BLACK, IRON(0.2))
      }
      k.put('cobble', -0.04, 0.1, 1.62, 2.0, 0.13, 0.3, '#2f4f40', moving(IRON(0.25), 'beam'))
        .put('tube', -0.04, 0.2, 1.77, 0.26, 0.26, 0.2, GOLD, COPPER(0.1), FRONT)
        .put('tube', -0.04, 0.25, 1.77, 0.14, 0.14, 0.3, BLACK, IRON(0.2), FRONT)
      k.put('wheel', 0.98, 0.17, 0.84, 1.5, 1.5, 0.14, RED, moving(IRON(0.15), 'belt'), FRONT)
      k.put('tube', 0.98, 0.18, 0.84, 0.2, 0.2, 0.3, BLACK, IRON(0.1), FRONT).bar(
        'cyl',
        [0.93, 0.1, 1.87],
        [0.98, 0.1, 0.94],
        0.07,
        '#c8ccd0',
        moving(METAL, 'bob'),
      )
      for (const s of [-1, 1]) {
        k.put('taper', 0.98, 0.1 + s * 0.24, 0.1, 0.4, 0.13, 0.76, STONE[2]!, ASHLAR(0.5))
      }
      k.put('tube', -0.02, -0.5, 0.1, 0.34, 0.34, 0.5, '#2f4f40', IRON(0.3))
        .put('ring', -0.02, -0.5, 0.56, 0.36, 0.36, 0.05, GOLD, COPPER(0))
        .put('cyl', -0.02, -0.5, 0.5, 0.07, 0.07, 0.34, '#c8ccd0', moving(METAL, 'bob'))
      for (const [i, s] of [-1, 1].entries()) {
        k.bar('cyl', [0.34, -0.5, 0.86], [0.34 + s * 0.17, -0.5, 0.66], 0.02, BLACK).put(
          'ball',
          0.34 + s * 0.17,
          -0.5,
          0.64,
          0.1,
          0.1,
          0.1,
          GOLD,
          COPPER(i * 0.1),
        )
      }
      k.put('cyl', 0.34, -0.5, 0.1, 0.035, 0.035, 0.8, BLACK, IRON(0.1))
      door(k, -0.6, -0.41, 0.1, GREEN, 0.22, 0.36)
      board(k, -0.6, -0.43, 0.6, 0.7, 0.15, BLACK, GOLD, 0, BOARDS(0))
      someone(k, 0.62, -0.72, 0.1, NAVY, 2.7)
      k.put('box', 0.5, -0.82, 0.1, 1.6, 0.03, 0.03, BLACK, IRON(0.2))
      for (let i = 0; i < 6; i++) {
        k.put('cyl', -0.24 + i * 0.3, -0.84, 0.1, 0.03, 0.03, 0.26, BLACK, IRON(0.2))
      }
      k.bar('cyl', [-0.24, -0.84, 0.35], [1.26, -0.84, 0.35], 0.028, BLACK, IRON(0.2))
      k.put('cone', -1.2, -0.5, 0.05, 0.74, 0.64, 0.4, BLACK, ROCK(0)).put(
        'cobble',
        -1.02,
        -0.62,
        0.02,
        0.3,
        0.26,
        0.17,
        BLACK,
        ROCK(0),
      )
    },
    {
      most: 1,
      shine: [
        [-0.3, -0.7, 0.4, 1.1],
        [0.9, -0.7, 0.4, 0.8],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const landy = () =>
  merge([
    // Aluminum body, steel frame, dog.
    box(0, 0, 0.12, 0.98, 0.34, 0.06, '#33363a'),
    slab(0.34, 0, 0.18, 0.3, 0.34, 0.29, 0.33, 0.13, WHITE),
    box(0.02, 0, 0.18, 0.34, 0.37, 0.14, WHITE),
    slab(0.04, 0, 0.32, 0.3, 0.36, 0.26, 0.33, 0.14, ...glassy),
    box(0.02, 0, 0.455, 0.32, 0.36, 0.03, '#efe9dc'),
    ...[-1, 1].flatMap((s) => [
      box(-0.32, s * 0.175, 0.18, 0.36, 0.02, 0.14, WHITE),
      box(0.34, s * 0.18, 0.2, 0.2, 0.04, 0.06, WHITE),
      box(-0.13, s * 0.17, 0.32, 0.025, 0.025, 0.14, WHITE),
    ]),
    box(-0.49, 0, 0.18, 0.02, 0.36, 0.14, WHITE),
    box(0.495, 0, 0.19, 0.015, 0.18, 0.1, '#4a4e52'),
    can(0.4, 0, 0.325, 0.08, 0.03, 'z', '#17181b', 12),
    box(-0.32, 0, 0.18, 0.34, 0.33, 0.02, '#6a4f34'),
    orb(-0.32, 0.03, 0.27, 0.19, 0.11, 0.15, '#23211f'),
    orb(-0.22, 0.03, 0.36, 0.1, 0.09, 0.09, '#23211f'),
    orb(-0.17, 0.03, 0.35, 0.06, 0.05, 0.05, '#f4f1e8'),
    orb(-0.25, 0.03, 0.27, 0.07, 0.09, 0.1, '#f4f1e8'),
    slab(-0.38, -0.08, 0.2, 0.17, 0.13, 0.17, 0.13, 0.12, '#b89a52'),
    ...lamps(0.5, 0.11, 0.23, -0.5),
    ...tires(0.31, 0.165, 0.095, 0.06),
    ...tires(-0.3, 0.165, 0.095, 0.06),
  ])
const traction = () =>
  merge([
    // Four miles an hour, and it has right of way because nobody argues.
    can(0.28, 0, 0.29, 0.11, 0.56, 'x', WHITE, 14),
    can(0.565, 0, 0.29, 0.115, 0.03, 'x', '#2a2b2d', 14),
    ...[0.06, 0.28, 0.48].map((x) => can(x, 0, 0.29, 0.114, 0.018, 'x', '#d8b04a', 14)),
    can(0.46, 0, 0.5, 0.035, 0.22, 'z', '#2a2b2d', 10, 0, 0.03),
    can(0.46, 0, 0.61, 0.045, 0.03, 'z', '#d8b04a', 10),
    can(0.2, 0, 0.42, 0.04, 0.07, 'z', '#d8b04a', 10),
    box(-0.12, 0, 0.16, 0.26, 0.26, 0.2, WHITE),
    box(-0.32, 0, 0.12, 0.2, 0.28, 0.16, WHITE),
    box(-0.02, 0, 0.64, 0.9, 0.34, 0.025, '#efe6d0'),
    ...[-1, 1].flatMap((s) => [
      pipe(-0.36, s * 0.14, 0.26, -0.36, s * 0.14, 0.64, '#8a8f92'),
      pipe(0.36, s * 0.13, 0.36, 0.36, s * 0.14, 0.64, '#8a8f92'),
      can(-0.14, s * 0.19, 0.185, 0.185, 0.06, 'y', '#a82a28', 16),
      can(-0.14, s * 0.19, 0.185, 0.15, 0.065, 'y', '#33363a', 16),
      can(-0.14, s * 0.19, 0.185, 0.05, 0.08, 'y', '#d8b04a', 10),
      can(0.44, s * 0.15, 0.115, 0.115, 0.045, 'y', '#a82a28', 14),
      can(0.44, s * 0.15, 0.115, 0.085, 0.05, 'y', '#33363a', 14),
    ]),
    can(0.1, -0.14, 0.44, 0.1, 0.025, 'y', '#a82a28', 16),
    ...rider(-0.3, 0, 0.27, '#27405e'),
    orb(-0.32, 0, 0.31, 0.15, 0.2, 0.06, '#1c1d1e'),
    box(-0.56, 0, 0.13, 0.26, 0.32, 0.03, '#7a5a3e'),
    can(-0.56, 0, 0.255, 0.1, 0.24, 'y', '#8e6c4a', 12),
    ...[-0.08, 0.08].map((y) => can(-0.56, y, 0.255, 0.105, 0.02, 'y', '#4a4c4e', 12)),
    ...tires(-0.58, 0.15, 0.08, 0.04),
    box(0.59, 0, 0.36, 0.015, 0.05, 0.05, '#fff0cc', -16),
    box(-0.695, 0, 0.14, 0.01, 0.2, 0.03, '#d8261a', -13),
  ])
const postvan = () =>
  merge([
    slab(-0.06, 0, 0.09, 0.76, 0.34, 0.76, 0.34, 0.1, '#b8231f'),
    slab(-0.14, 0, 0.19, 0.58, 0.34, 0.54, 0.3, 0.2, '#b8231f'),
    slab(0.33, 0, 0.09, 0.2, 0.32, 0.16, 0.26, 0.15, '#b8231f'),
    slab(0.17, 0, 0.24, 0.12, 0.31, 0.02, 0.27, 0.12, ...glassy),
    ...[-1, 1].flatMap((s) => [
      box(0.08, s * 0.158, 0.25, 0.12, 0.02, 0.09, '#121a28'),
      box(-0.2, s * 0.166, 0.26, 0.24, 0.012, 0.05, '#e8c23a'),
      slab(0.3, s * 0.15, 0.09, 0.22, 0.08, 0.12, 0.05, 0.09, '#1c1d1e'),
      slab(-0.26, s * 0.15, 0.09, 0.22, 0.08, 0.12, 0.05, 0.09, '#1c1d1e'),
    ]),
    slab(-0.18, 0, 0.39, 0.34, 0.24, 0.3, 0.2, 0.05, WHITE),
    ...lamps(0.43, 0.11, 0.16, -0.445),
    ...tires(0.29, 0.15),
    ...tires(-0.27, 0.15),
  ])
const wee = () =>
  merge([
    // Ten inch wheels. Parks in the space the others left for tolerance.
    slab(0, 0, 0.08, 0.76, 0.33, 0.78, 0.34, 0.08, WHITE),
    slab(0, 0, 0.16, 0.78, 0.34, 0.7, 0.31, 0.05, WHITE),
    slab(-0.06, 0, 0.21, 0.52, 0.31, 0.4, 0.26, 0.11, ...glassy),
    slab(-0.06, 0, 0.32, 0.41, 0.27, 0.36, 0.23, 0.025, '#efe6d0'),
    ...[-1, 1].flatMap((s) => [
      pipe(-0.05, s * 0.155, 0.21, -0.055, s * 0.133, 0.32, WHITE, 0.012),
      pipe(0.2, s * 0.15, 0.21, 0.14, s * 0.13, 0.32, WHITE, 0.01),
      pipe(-0.31, s * 0.15, 0.21, -0.25, s * 0.13, 0.32, WHITE, 0.012),
    ]),
    ...[0.392, -0.392].map((x) => box(x, 0, 0.09, 0.02, 0.32, 0.03, '#c8ccd0')),
    box(0.385, 0, 0.13, 0.012, 0.15, 0.05, '#4a4e52'),
    ...[-0.09, 0.09].map((y) => pipe(-0.22, y, 0.355, 0.1, y, 0.355, '#8a8f92', 0.008)),
    slab(-0.1, -0.03, 0.36, 0.2, 0.13, 0.19, 0.12, 0.06, '#7a5a3e'),
    pipe(-0.3, 0.07, 0.365, 0.2, 0.07, 0.365, '#c89a64', 0.007),
    ...lamps(0.385, 0.12, 0.155, -0.385),
    ...tires(0.25, 0.145, 0.07, 0.045),
    ...tires(-0.25, 0.145, 0.07, 0.045),
  ])
const highbus = () =>
  merge([
    // Two buses a week. This is both of them.
    slab(-0.1, 0, 0.09, 1.56, 0.42, 1.56, 0.42, 0.18, WHITE),
    box(-0.12, 0, 0.27, 1.46, 0.4, 0.15, '#121a28', 0.5),
    ...Array.from({ length: 6 }, (_, i) => box(-0.84 + i * 0.25, 0, 0.27, 0.035, 0.415, 0.15, '#efe6d0')),
    slab(-0.12, 0, 0.42, 1.52, 0.42, 1.4, 0.34, 0.08, '#efe6d0'),
    box(-0.1, 0, 0.19, 1.57, 0.425, 0.03, '#efe6d0'),
    slab(0.78, 0, 0.09, 0.3, 0.26, 0.26, 0.2, 0.2, WHITE),
    slab(0.63, 0, 0.27, 0.08, 0.38, 0.03, 0.35, 0.15, ...glassy),
    box(0.93, 0, 0.11, 0.015, 0.16, 0.14, '#c8ccd0'),
    ...[-1, 1].map((s) => slab(0.72, s * 0.17, 0.09, 0.28, 0.08, 0.16, 0.05, 0.1, WHITE)),
    ...[-1, 1].map((s) => pipe(-0.8, s * 0.13, 0.54, 0.3, s * 0.13, 0.54, '#8a8f92')),
    slab(-0.5, 0, 0.5, 0.3, 0.2, 0.26, 0.18, 0.1, '#7a5a3e'),
    slab(-0.1, 0.02, 0.5, 0.3, 0.17, 0.28, 0.16, 0.08, '#a82a28'),
    orb(0.18, 0, 0.55, 0.2, 0.15, 0.13, '#ece6d8'),
    orb(0.29, 0, 0.58, 0.07, 0.06, 0.07, '#2c2826'),
    ...lamps(0.93, 0.12, 0.2, -0.885),
    ...tires(0.72, 0.18, 0.085, 0.05),
    ...tires(-0.54, 0.18, 0.085, 0.05),
  ])
const PLAID_PAINT = (x: number, y: number, z: number, l: number, w: number, h: number, c: string) => [
  slab(x, y, z, l, w, l * 0.8, w * 0.8, h, c),
  ...[0.3, 0.7].map((t) =>
    box(x, y, z + h * t, l * (1 - 0.2 * t) + 0.004, w * (1 - 0.2 * t) + 0.004, 0.006, '#d8b04a'),
  ),
  ...[-0.25, 0.25].map((t) => box(x + l * t * 0.8, y, z + 0.004, 0.006, w * 0.94, h * 0.9, '#1f3a2c')),
]
const tandem = () =>
  merge([
    ...[-0.12, 0.12].flatMap((x) => [
      can(x, 0, 0.06, 0.06, 0.016, 'y', '#17181b', 12),
      can(x, 0, 0.06, 0.045, 0.018, 'y', '#a8acb0', 12),
    ]),
    pipe(-0.12, 0, 0.06, 0.02, 0, 0.13, WHITE),
    pipe(0.12, 0, 0.06, 0.09, 0, 0.17, WHITE),
    pipe(-0.03, 0, 0.13, 0.1, 0, 0.14, WHITE),
    pipe(0.09, -0.04, 0.18, 0.09, 0.04, 0.18, '#33302c'),
    slab(-0.03, 0, 0.16, 0.07, 0.09, 0.06, 0.095, 0.13, '#27405e'),
    orb(-0.025, 0, 0.335, 0.07, 0.07, 0.08, '#d8a07c'),
    ...PLAID_PAINT(-0.01, 0, 0.12, 0.13, 0.095, 0.07, '#a82a28'),
    ...[-1, 1].map((s) => pipe(0.03, s * 0.03, 0.14, 0.02, s * 0.03, 0.04, '#d8a07c', 0.013)),
    can(-0.026, 0, 0.375, 0.05, 0.02, 'z', '#27405e', 10),
    orb(-0.026, 0, 0.392, 0.024, 0.024, 0.024, '#c8302a'),
    box(0.15, 0, 0.17, 0.012, 0.03, 0.025, '#fff0cc', -16),
    box(-0.175, 0, 0.12, 0.01, 0.03, 0.02, '#d8261a', -13),
  ])
const rides: Array<Ride> = [
  {
    name: 'Farm truck with a dog',
    as: 'van',
    weight: 4,
    near: landy,
    far: () =>
      merge([
        farBody(0.98, 0.36, 0.22),
        box(0.02, 0, 0.3, 0.3, 0.34, 0.17, WHITE),
        box(-0.32, 0, 0.3, 0.24, 0.24, 0.1, '#5a4a34'),
      ]),
    colors: ['#4a6a4a', '#7a8a8a', '#c8bc98', '#3f5a7a'],
  },
  {
    name: 'Traction engine',
    as: 'lorry',
    weight: 2,
    near: traction,
    far: () =>
      merge([
        box(0.28, 0, 0.18, 0.56, 0.22, 0.22, WHITE),
        box(0.46, 0, 0.4, 0.06, 0.06, 0.24, '#2a2b2d'),
        box(-0.14, 0, 0.0, 0.36, 0.42, 0.36, '#a82a28'),
        box(-0.02, 0, 0.62, 0.9, 0.34, 0.04, '#efe6d0'),
        box(-0.56, 0, 0.1, 0.24, 0.28, 0.24, '#8e6c4a'),
      ]),
    colors: ['#2f5a42', '#7a2230', '#27405e'],
  },
  {
    name: 'Wee car',
    as: 'car',
    weight: 6,
    near: wee,
    far: () =>
      merge([
        box(0, 0, 0.05, 0.78, 0.33, 0.16, WHITE),
        box(-0.06, 0, 0.21, 0.46, 0.29, 0.1, '#121a28'),
        box(-0.06, 0, 0.31, 0.38, 0.25, 0.04, '#efe6d0'),
      ]),
    colors: ['#2f5a42', '#7a2230', '#efe6d0', '#5f86a0', '#27405e', '#b8a878'],
  },
  {
    name: 'Post van',
    as: 'car',
    weight: 1,
    near: postvan,
    far: () =>
      merge([
        box(-0.06, 0, 0.05, 0.78, 0.33, 0.16, '#b8231f'),
        box(-0.14, 0, 0.21, 0.56, 0.31, 0.2, '#b8231f'),
        box(0.17, 0, 0.22, 0.08, 0.3, 0.13, '#121a28'),
      ]),
    colors: ['#c8a06a', '#8a8f92'],
  },
  {
    name: 'Glen bus',
    as: 'bus',
    weight: 3,
    near: highbus,
    far: () =>
      merge([
        box(-0.1, 0, 0.05, 1.56, 0.42, 0.22, WHITE),
        box(-0.12, 0, 0.27, 1.5, 0.41, 0.15, '#121a28', 0.5),
        box(-0.12, 0, 0.42, 1.5, 0.4, 0.08, '#efe6d0'),
        box(0.78, 0, 0.06, 0.3, 0.3, 0.22, WHITE),
        box(-0.2, 0, 0.5, 0.7, 0.2, 0.09, '#7a5a3e'),
      ]),
    colors: ['#2f5a42', '#7a2230', '#27405e', '#a8642c'],
  },
  {
    name: 'Kilt on a bicycle',
    as: 'bike',
    weight: 5,
    near: tandem,
    far: () =>
      merge([
        box(0, 0, 0.02, 0.34, 0.02, 0.1, '#33302c'),
        box(-0.02, 0, 0.12, 0.09, 0.09, 0.07, '#a82a28'),
        box(-0.03, 0, 0.19, 0.07, 0.09, 0.18, '#27405e'),
      ]),
    colors: ['#c8a03c', '#a8acb0', '#a82a28'],
  },
]

const angler = () =>
  merge([
    ...hullOf(
      [
        [-0.42, 0.1, 0.12, 0.0],
        [-0.2, 0.16, 0.1, -0.06],
        [0.16, 0.14, 0.12, -0.05],
        [0.44, 0.01, 0.19, 0.06],
      ],
      '#8e6c4a',
      0.02,
      '#68492f',
    ),
    ...(
      [
        [-0.22, 0.26],
        [0.08, 0.232],
      ] as const
    ).map(([x, w]) => box(x, 0, 0.07, 0.07, w, 0.018, '#7a5a3e')),
    ...rodder(-0.2, 0, 0.09, '#5a6a44', [-0.14, 0, 0.145], [0.34, 0.26, 0.56]),
    can(-0.195, 0, 0.3, 0.05, 0.03, 'z', '#7a6a54', 10),
    can(-0.195, 0, 0.286, 0.07, 0.006, 'z', '#7a6a54', 12),
    pipe(0.34, 0.26, 0.56, 0.5, 0.36, 0.0, '#e8e8e8', 0.0025),
    ...[-1, 1].map((s) => pipe(-0.06, s * 0.13, 0.12, 0.1, s * 0.32, -0.02, '#c89a64', 0.009)),
    slab(0.16, 0.02, 0.03, 0.12, 0.1, 0.12, 0.1, 0.07, '#8e6c4a'),
  ])
const puffer = () =>
  merge([
    // Carries coal, whisky and rumors.
    ...hullOf(
      [
        [-0.84, 0.15, 0.2, 0.02],
        [-0.5, 0.21, 0.16, -0.12],
        [0.4, 0.21, 0.17, -0.12],
        [0.84, 0.012, 0.27, 0.02],
      ],
      '#7a5a3e',
      0.1,
      '#1c1d1e',
    ),
    box(-0.5, 0, 0.14, 0.42, 0.28, 0.17, '#a8642c'),
    box(-0.4, 0, 0.31, 0.2, 0.24, 0.14, WHITE),
    box(-0.4, 0, 0.35, 0.205, 0.245, 0.06, '#121a28', 0.6),
    box(-0.4, 0, 0.45, 0.24, 0.28, 0.02, '#efe6d0'),
    can(-0.6, 0, 0.46, 0.05, 0.32, 'z', '#a82a28', 12),
    can(-0.6, 0, 0.6, 0.052, 0.06, 'z', '#1c1d1e', 12),
    box(0.1, 0, 0.13, 0.52, 0.28, 0.06, '#68492f'),
    ...[-0.06, 0.12, 0.28].map((x, i) => can(x, (i % 2) * 0.08 - 0.04, 0.24, 0.055, 0.14, 'y', '#8e6c4a', 10)),
    pipe(0.46, 0, 0.12, 0.46, 0, 0.72, '#c89a64', 0.016),
    pipe(0.46, 0, 0.3, -0.1, 0, 0.6, '#c89a64', 0.012),
    pipe(0.46, 0, 0.7, -0.1, 0, 0.6, '#33302c', 0.004),
    pipe(0.46, 0, 0.7, 0.84, 0, 0.28, '#33302c', 0.004),
    box(0.46, 0, 0.62, 0.04, 0.04, 0.04, '#fff0c0', 1.4),
    ...rider(0.6, 0, 0.14, '#27405e'),
  ])
const spotter = () =>
  merge([
    // Money back if you see it. They have the pictures ready.
    ...hullOf(
      [
        [-0.6, 0.18, 0.16, 0.0],
        [-0.3, 0.2, 0.14, -0.08],
        [0.3, 0.19, 0.15, -0.08],
        [0.62, 0.012, 0.22, 0.03],
      ],
      '#efe6d0',
      0.08,
      '#d8b04a',
    ),
    box(-0.02, 0, 0.44, 0.76, 0.36, 0.02, WHITE),
    ...[-0.36, 0.28].flatMap((x) => [-1, 1].map((s) => pipe(x, s * 0.16, 0.12, x, s * 0.16, 0.44, '#c8ccd0'))),
    ...[-0.3, -0.12, 0.06, 0.24].flatMap((x, i) => [
      ...rider(x, 0.08, 0.1, ['#c8302a', '#e8c23a', '#2f6a9a', '#4a7a3f'][i]),
      ...rider(x, -0.08, 0.1, ['#efe6d0', '#8a4a8a', '#d8702a', '#3f8a8a'][i]),
    ]),
    ...[0, 2].map((i) => box(-0.2 + i * 0.18, -0.08, 0.27, 0.05, 0.05, 0.03, '#1c1d1e')),
    // A model of it on the roof, not to scale. They think.
    orb(-0.2, 0, 0.47, 0.2, 0.08, 0.12, '#3d5a4c'),
    orb(-0.02, 0, 0.465, 0.17, 0.08, 0.1, '#3d5a4c'),
    pipe(0.14, 0, 0.45, 0.2, 0, 0.64, '#3d5a4c', 0.028),
    orb(0.24, 0, 0.65, 0.12, 0.07, 0.06, '#3d5a4c'),
    pipe(-0.56, 0, 0.14, -0.56, 0, 0.42, '#d8d2c2'),
    box(-0.63, 0, 0.32, 0.14, 0.006, 0.09, '#2f5c9a'),
  ])
const boats: Array<Boat> = [
  {
    name: 'Rowing boat with a rod',
    half: 0.44,
    v: 0.08,
    turn: 0.4,
    wake: 0.15,
    size: 1,
    each: 20,
    most: 4,
    colors: ['#2f5a42', '#27405e', '#efe6d0', '#a82a28'],
    model: angler,
  },
  {
    name: 'Puffer',
    half: 0.84,
    v: 0.24,
    turn: 0.3,
    wake: 0.8,
    size: 1,
    each: 70,
    most: 2,
    colors: ['#2a2b2d', '#27405e', '#2f5a42'],
    model: puffer,
  },
  {
    name: 'Monster spotting tour',
    half: 0.62,
    v: 0.18,
    turn: 0.4,
    wake: 0.5,
    size: 1,
    each: 50,
    most: 2,
    colors: ['#2f5a42', '#e8c23a', '#c8302a'],
    model: spotter,
  },
]
const kilt = (c: string) => () =>
  merge([
    ...PLAID_PAINT(0, 0, 0.1, 0.115, 0.135, 0.09, c === WHITE ? WHITE : c),
    orb(0.062, 0, 0.145, 0.02, 0.035, 0.045, '#e8e2d4'),
  ])
const clothes: Clothes = {
  shirts: ['#27405e', '#5a6a44', '#7a6a54', '#efe6d0', '#7a2230', '#4a5a5f', '#8a6a3a', '#2f5a42', '#6a5a6a'],
  hats: [
    { name: 'Kilt', share: 0.3, colors: ['#b02a2a', '#2f6a4a', '#2f5080'], model: kilt(WHITE) },
    {
      name: 'Tam with a pompom',
      share: 0.26,
      colors: ['#27405e', '#2f5a42', '#a82a28'],
      model: () =>
        merge([
          can(0, 0, 0.365, 0.046, 0.022, 'z', '#d8b04a', 12),
          can(0.004, 0.004, 0.386, 0.074, 0.026, 'z', WHITE, 14, 0, 0.058),
          orb(0.004, 0.004, 0.406, 0.034, 0.034, 0.03, '#c8302a'),
        ]),
    },
    {
      name: 'Deerstalker',
      share: 0.12,
      colors: ['#8a7450', '#6a6a54'],
      model: () =>
        merge([
          orb(0, 0, 0.375, 0.1, 0.1, 0.09, WHITE),
          slab(0.06, 0, 0.36, 0.05, 0.07, 0.03, 0.05, 0.01, WHITE),
          slab(-0.06, 0, 0.36, 0.05, 0.07, 0.03, 0.05, 0.01, WHITE),
          box(0, 0, 0.415, 0.03, 0.06, 0.012, '#5a4a34'),
        ]),
    },
    {
      name: 'Oilskins',
      share: 0.16,
      colors: ['#e8c23a', '#e8a02c'],
      model: () =>
        merge([
          slab(0, 0, 0.15, 0.13, 0.16, 0.08, 0.12, 0.16, WHITE),
          can(0, 0, 0.37, 0.05, 0.045, 'z', WHITE, 11, 0, 0.034),
          can(-0.012, 0, 0.352, 0.078, 0.008, 'z', WHITE, 12),
        ]),
    },
  ],
}

const pack: Pack = {
  kit: kit({ biome: 'highland', ...HIGHLAND, rocks, props, houses, wonders }),
  rides,
  boats,
  clothes,
}
export default pack
