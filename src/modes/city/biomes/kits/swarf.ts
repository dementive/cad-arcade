import { face } from '../../places/houses'
import { CHIPS, type Kit, lamp, MATTE, METAL, PLANKS, RIBS, SMOOTH, STRIPES, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  blank,
  blankRound,
  board,
  type Boat,
  type Clothes,
  corners,
  door,
  foot,
  footRound,
  kit,
  lot,
  type Pack,
  pane,
  post,
  type Ride,
  rope,
  row,
  statue,
  steps,
  thing,
  tip,
  towerFace,
  tree,
  turned,
} from './parts'
import { can, farBody, glassy, HEAD, hoop, hullOf, lamps, orb, peak, pipe, rider, tires, WHITE } from './rolling'

/* The Swarf: where everything goes that came off the part. The people here have built a town out of it, held to nobody's tolerance. */

const STEEL = '#aab2ba'
const DARK = '#565d66'
const HSS = '#c3c8cc'
const GOLD = '#d9a836'
const VIOLET = '#7a6a9a'
const STRAWS = ['#c9a24a', '#b08a3a', '#8a6fae', '#4f7fb8', '#b9c0c6']
const COOLANT = '#5fd0b8'
const SAFETY = '#e8a01e'
const SHINY: Style = [0, 0, 0.3, 0.75]
const TIN: Style = [0, 0, 0.28, 0.8]
const flip = turned(0, Math.PI / 2)
/** Seen from the front: what was its top now faces -y. */
const FRONT = flip
/** A shank and a thread: rings on a rod. */
const thread = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  d: number,
  h: number,
  c: string,
  pitch = 0.09,
  s: Style = SHINY,
) => {
  k.put('cyl', x, y, z, d * 0.86, d * 0.86, h, c, s)
  const n = Math.round(h / pitch)
  for (let i = 0; i < n; i++) {
    k.put('ring', x, y, z + i * pitch, d * 1.02, d * 1.02, pitch * 0.7, c, s)
  }
}

const trees = [
  tree('Broken end mill', 0.34, 1.5, 5, (k, rng) => {
    const c = rng.pick([GOLD, HSS, VIOLET, '#c98a3a'])
    const [a, l] = [rng.range(0, 6), rng.range(0.03, 0.2)]
    const q = tip(a, l)
    k.put('cyl', 0, 0, -0.2, 0.34, 0.34, 0.8, HSS, TIN, q)
      .put('flute', Math.cos(a) * l * 0.56, Math.sin(a) * l * 0.56, 0.54, 0.33, 0.33, 0.78, c, SHINY, q)
      .put('shard', Math.cos(a) * l * 1.3, Math.sin(a) * l * 1.3, 1.26, 0.24, 0.24, 0.22, '#e8e2d0', SHINY)
    k.put('heap', 0, 0, -0.06, 0.6, 0.6, 0.18, '#8f979e', CHIPS)
  }),
  tree('Tap tree', 0.55, 1.75, 3, (k, rng) => {
    k.put('box', 0, 0, 1.52, 0.2, 0.2, 0.24, HSS, TIN).put('cyl', 0, 0, 1.0, 0.25, 0.25, 0.56, HSS, TIN)
    thread(k, 0, 0, -0.18, 0.28, 1.2, '#b79a4a', 0.1)
    // It has begun to sprout.
    for (const [z, a, s] of [
      [0.98, 0.5, 0.42],
      [1.12, 2.5, 0.5],
      [1.26, 4.4, 0.36],
    ] as const) {
      k.put('curl', Math.cos(a) * 0.1, Math.sin(a) * 0.1, z, 0.22, 0.22, s, rng.pick(STRAWS), SHINY, tip(a, 1.15))
    }
  }),
  tree('Slitting saw spruce', 0.52, 1.75, 4, (k) => {
    k.put('cyl', 0, 0, -0.18, 0.1, 0.1, 1.86, DARK, TIN)
    for (let i = 0; i < 7; i++) {
      const w = 1.02 - i * 0.135
      k.put('gear', 0, 0, 0.24 + i * 0.2, w, w, 0.035, i % 2 !== 0 ? '#8fa9a0' : '#a9b6b8', TIN, i * 0.4).put(
        'cyl',
        0,
        0,
        0.27 + i * 0.2,
        w * 0.34,
        w * 0.34,
        0.05,
        GOLD,
        SHINY,
      )
    }
    k.put('cone', 0, 0, 1.62, 0.14, 0.14, 0.18, GOLD, SHINY)
  }),
  tree('Chip willow', 0.62, 1.5, 3, (k, rng) => {
    const c = rng.pick(['#c0c8ce', '#6f92bc', '#c9a85a'])
    k.bar('cyl', [0, 0, -0.15], [0.05, 0, 0.95], 0.13, DARK, TIN)
    for (let i = 0; i < 9; i++) {
      const [a, r] = [i * 2.4, 0.16 + (i % 3) * 0.15]
      const l = rng.range(0.55, 1.0)
      k.bar('cyl', [0.05, 0, 0.92], [Math.cos(a) * r, Math.sin(a) * r, 1.3], 0.035, DARK, TIN).put(
        'curl',
        Math.cos(a) * r,
        Math.sin(a) * r,
        1.34 - l,
        0.16,
        0.16,
        l,
        i % 3 !== 0 ? c : STRAWS[i % 5]!,
        SHINY,
        a,
      )
    }
  }),
  tree('Reamer poplar', 0.17, 2.1, 2, (k) => {
    k.put('cyl', 0, 0, -0.2, 0.15, 0.15, 0.8, HSS, TIN)
      .put('gear', 0, 0, 0.56, 0.31, 0.31, 1.32, '#b0b8bc', SHINY)
      .put('cone', 0, 0, 1.88, 0.27, 0.27, 0.22, GOLD, SHINY)
      .put('ring', 0, 0, 0.5, 0.26, 0.26, 0.08, '#2f7fd0')
  }),
  tree('Drill cactus', 0.4, 1.45, 3, (k, rng) => {
    const one = (x: number, y: number, d: number, h: number, c: string) =>
      k.put('flute', x, y, -0.15, d, d, h, c, SHINY).put('cone', x, y, h - 0.15, d, d, d * 0.42, c, SHINY)
    one(0, 0, 0.26, 1.5, '#4a4f58')
    one(0.25, 0.08, 0.15, 0.86, GOLD)
    one(-0.22, 0.1, 0.17, rng.range(0.9, 1.1), '#4a4f58')
    one(0.05, -0.24, 0.12, 0.6, HSS)
  }),
]

const plants = [
  thing('Curly chips', 'slope', 0.37, 0.4, 5, (k, rng) => {
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4
      const c = rng.pick(STRAWS)
      k.put(
        'curl',
        Math.cos(a) * 0.05,
        Math.sin(a) * 0.05,
        -0.03,
        0.12,
        0.12,
        rng.range(0.24, 0.42),
        c,
        SHINY,
        tip(a, rng.range(0.4, 1.1)),
      )
    }
  }),
  thing('Bird nest', 'slope', 0.34, 0.36, 3, (k, rng) => {
    const c = rng.pick(['#8fa0ae', '#7f93b8', '#b59a58'])
    for (const [a, l, s] of [
      [0, 0.2, 0.6],
      [1.7, 0.7, 0.54],
      [3.1, 1.1, 0.5],
      [4.4, 0.5, 0.58],
      [5.4, 1.4, 0.44],
    ] as const) {
      k.put('ring', Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.12, s, s, 0.02, c, SHINY, turned(a, l))
    }
    k.put('bough', 0, 0, -0.06, 0.6, 0.6, 0.4, c, SHINY)
    for (const a of [0.4, 2.2, 4]) {
      k.put('curl', Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.02, 0.1, 0.1, 0.3, STRAWS[3]!, SHINY, tip(a, 0.9))
    }
  }),
  thing('Razor grass', 'slope', 0.32, 0.34, 5, (k, rng) => {
    k.plant('grass', 0, 0, -0.04, 0.38, rng.pick(['#8fb0b8', '#a8b4ba', '#9aa88a'])).plant(
      'grass',
      0.05,
      0.03,
      -0.04,
      0.28,
      '#c8b06a',
      { turn: 1 },
    )
  }),
  thing('Hex keys', 'slope', 0.3, 0.6, 2, (k, rng) => {
    const c = rng.pick(['#3a3f46', '#c8342f', '#2f7fd0'])
    for (let i = 0; i < 6; i++) {
      const [a, r, h] = [i * 1.05, 0.12, 0.28 + i * 0.055]
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
      k.put('hex', x, y, -0.1, 0.04 + i * 0.005, 0.04 + i * 0.005, h + 0.12, c, SHINY, a).bar(
        'hex',
        [x, y, h],
        [x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, h + 0.01],
        0.04 + i * 0.005,
        c,
        SHINY,
      )
    }
  }),
  thing('Spring ferns', 'slope', 0.28, 0.52, 3, (k) => {
    for (const [x, y, d, h, c] of [
      [0, 0, 0.17, 0.46, '#2f8fd0'],
      [0.17, 0.05, 0.12, 0.32, '#d8b23a'],
      [-0.15, 0.08, 0.13, 0.36, '#3fa86a'],
      [-0.02, -0.17, 0.1, 0.24, '#c8443a'],
    ] satisfies Array<[number, number, number, number, string]>) {
      const n = Math.round(h / 0.05)
      for (let i = 0; i < n; i++) {
        k.put('ring', x, y, -0.05 + (i / n) * h, d, d, 0.03, c, SHINY, turned(i, 0.12))
      }
    }
  }),
  thing('Countersink daisies', 'slope', 0.28, 0.36, 3, (k, rng) => {
    for (let i = 0; i < 5; i++) {
      const [a, r, h] = [i * 2.4, 0.05 + i * 0.038, rng.range(0.18, 0.32)]
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
      k.put('cyl', x, y, -0.06, 0.02, 0.02, h + 0.06, '#7f9a5a')
        .put('gear', x, y, h - 0.02, 0.15, 0.15, 0.02, i % 2 !== 0 ? '#f0e6cc' : '#e8c23a', SHINY, tip(a, 0.4))
        .put('cone', x, y, h + 0.01, 0.07, 0.07, 0.05, GOLD, SHINY, tip(a, 0.4))
    }
    k.put('tuft', 0, 0, -0.04, 0.4, 0.4, 0.14, '#8fa07a')
  }),
]

const rocks = [
  thing('Chip dune', 'slope', 0.75, 0.42, 5, (k, rng) => {
    k.put('heap', 0, 0, -0.08, 1.4, 1.1, 0.44, '#a3abb2', CHIPS).put(
      'heap',
      0.3,
      0.16,
      -0.08,
      0.8,
      0.7,
      0.3,
      '#b9a466',
      CHIPS,
      1,
    )
    for (let i = 0; i < 7; i++) {
      const [a, r] = [i * 2.4, 0.12 + i * 0.065]
      k.put(
        'curl',
        Math.cos(a) * r,
        Math.sin(a) * r * 0.8,
        0.26 - r * 0.42,
        0.09,
        0.09,
        rng.range(0.12, 0.24),
        STRAWS[i % 5]!,
        SHINY,
        tip(a, 0.9),
      )
    }
  }),
  thing('Slugs', 'slope', 0.42, 0.34, 3, (k, rng) => {
    for (const [x, y, z, d, h] of [
      [0, 0, -0.08, 0.36, 0.28],
      [0.26, 0.12, -0.08, 0.26, 0.2],
      [-0.22, 0.16, -0.08, 0.3, 0.16],
      [0.04, -0.27, -0.08, 0.22, 0.22],
    ] as const) {
      k.put('tube', x, y, z, d, d, h, STEEL, TIN).put('cyl', x, y, z + h, d * 0.12, d * 0.12, 0.02, '#8a9198')
    }
    k.put('tube', 0.05, 0.06, 0.29, 0.2, 0.2, 0.12, '#c9a45a', TIN, turned(rng.range(0, 6), 1.2))
  }),
  thing('Lost nut', 'slope', 0.44, 0.62, 3, (k, rng) => {
    const c = rng.pick([STEEL, '#c9a45a', '#a8683a'])
    k.put('nut', 0, 0, -0.1, 0.8, 0.8, 0.36, c, SHINY, 0.3).put(
      'nut',
      0.07,
      0.02,
      0.27,
      0.5,
      0.5,
      0.24,
      STEEL,
      SHINY,
      turned(0.8, 0.1, 0.12),
    )
    if (rng.chance(0.5)) {
      k.put('hex', -0.4, -0.22, -0.02, 0.14, 0.14, 0.1, DARK, SHINY).put(
        'cyl',
        -0.4,
        -0.22,
        -0.12,
        0.07,
        0.07,
        0.12,
        DARK,
        SHINY,
      )
    }
  }),
  thing('Test cut', 'slope', 0.5, 0.5, 2, (k) => {
    k.put('box', 0, 0, -0.2, 0.8, 0.62, 0.42, '#c3cad0', TIN, 0.1).put(
      'box',
      0,
      -0.0,
      0.2,
      0.8,
      0.62,
      0.02,
      '#aeb6bd',
      TIN,
      0.1,
    )
    k.put('tube', -0.17, 0.06, 0.2, 0.28, 0.28, 0.024, '#565d66', TIN)
      .put('box', 0.18, 0.03, 0.2, 0.22, 0.36, 0.024, '#69717a', TIN, 0.1)
      .put('tube', 0.18, 0.03, 0.22, 0.12, 0.12, 0.2, '#d3d9dd', TIN)
      .put('box', 0.02, -0.24, 0.2, 0.68, 0.05, 0.024, '#69717a', TIN, 0.1)
    k.put('curl', -0.17, 0.06, 0.2, 0.1, 0.1, 0.24, STRAWS[3]!, SHINY, tip(1, 0.6))
  }),
  thing('Coolant puddle', 'flat', 0.62, 0.05, 4, (k) => {
    k.put('tube', 0, 0, -0.1, 1.0, 0.76, 0.108, COOLANT, [0.25, 0.04, 0.1, 0.05]).put(
      'tube',
      0.34,
      0.2,
      -0.1,
      0.5,
      0.42,
      0.106,
      COOLANT,
      [0.25, 0.04, 0.1, 0.05],
    )
    for (let i = 0; i < 7; i++) {
      k.put(
        'ball',
        Math.cos(i * 2.4) * (0.1 + i * 0.05),
        Math.sin(i * 2.4) * (0.08 + i * 0.035),
        0.012,
        0.13 - i * 0.01,
        0.13 - i * 0.01,
        0.07,
        '#eafaf6',
        [0.1, 0.05, 0.2, 0],
      )
    }
  }),
  thing('Built-up edge', 'slope', 0.54, 0.72, 2, (k) => {
    k.put('rhomb', 0, 0, -0.2, 0.86, 0.86, 0.6, GOLD, SHINY, 0.4)
      .put('cyl', 0, 0, 0.36, 0.24, 0.24, 0.05, '#4a4030')
      .put('lumps', 0.3, 0.14, 0.02, 0.5, 0.44, 0.56, '#c0c6ca', TIN)
      .put('lumps', 0.2, 0.06, 0.34, 0.34, 0.3, 0.3, '#aeb6bc', TIN)
  }),
]

const props = [
  thing(
    'Stack light',
    'flat',
    0.12,
    1.06,
    5,
    (k) => {
      k.put('hex', 0, 0, -0.2, 0.18, 0.18, 0.26, DARK, TIN).put('cyl', 0, 0, 0, 0.045, 0.045, 0.72, HSS, TIN)
      ;['#5ad86a', '#ffb42e', '#ff4030'].forEach((c, i) =>
        k
          .put('tube', 0, 0, 0.7 + i * 0.1, 0.12, 0.12, 0.09, c, lamp(i !== 0 ? 1.6 : 5, i !== 0 ? 0.12 : 0.6))
          .put('tube', 0, 0, 0.785 + i * 0.1, 0.13, 0.13, 0.018, '#23262b'),
      )
      k.put('dome', 0, 0, 1.0, 0.13, 0.13, 0.1, '#23262b')
    },
    { shine: [[0, 0, 0, 1]] },
  ),
  thing(
    'Coolant hoses',
    'flat',
    0.4,
    0.54,
    3,
    (k) => {
      k.put('tube', 0, 0, -0.2, 0.72, 0.72, 0.28, STEEL, TIN).put(
        'tube',
        0,
        0,
        0.05,
        0.6,
        0.6,
        0.04,
        COOLANT,
        [0.5, 0.08, 0.1, 0],
      )
      for (const a of [0.3, 2.4, 4.5]) {
        let [r, z, t] = [0.22, 0.06, 0]
        for (let i = 0; i < 9; i++) {
          const [nr, nz] = [r + Math.cos(1.5 + t) * 0.085, z + Math.sin(1.5 + t) * 0.085]
          k.bar(
            'cyl',
            [Math.cos(a) * r, Math.sin(a) * r, z],
            [Math.cos(a) * nr, Math.sin(a) * nr, nz],
            0.075,
            i === 8 ? '#e8742c' : i % 2 !== 0 ? '#2f6fc0' : '#3f86dc',
          )
          ;[r, z] = [nr, nz]
          t += 0.24
        }
        k.bar(
          'cyl',
          [Math.cos(a) * r, Math.sin(a) * r, z],
          [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.09],
          0.028,
          '#c8f4ea',
          [0.4, 0.1, 0.1, 0],
        )
      }
    },
    { most: 4 },
  ),
  thing('Vise bench', 'flat', 0.44, 0.34, 4, (k) => {
    k.put('box', 0, 0, -0.2, 0.84, 0.3, 0.32, '#3f6f9a', SMOOTH)
      .put('box', -0.32, 0, 0.1, 0.16, 0.32, 0.22, '#3f6f9a', SMOOTH)
      .put('box', 0.22, 0, 0.1, 0.14, 0.32, 0.22, '#3f6f9a', SMOOTH)
    for (const x of [-0.225, 0.135]) {
      k.put('box', x, 0, 0.14, 0.035, 0.34, 0.19, HSS, TIN)
    }
    k.put('box', -0.045, 0, 0.1, 0.33, 0.26, 0.06, STEEL, TIN)
      .put('cyl', 0.28, 0, 0.18, 0.06, 0.06, 0.14, HSS, TIN, ALONG)
      .bar('cyl', [0.4, 0, 0.06], [0.4, 0, 0.34], 0.03, DARK, TIN)
  }),
  thing('Ruler fence', 'flat', 0.62, 0.34, 5, (k) => {
    for (const x of [-0.55, 0.55]) {
      k.put('hex', x, 0, -0.2, 0.1, 0.1, 0.54, DARK, TIN)
    }
    k.put('box', 0, 0, 0.08, 1.12, 0.022, 0.2, '#d3d8dc', TIN)
    for (let i = 0; i < 23; i++) {
      k.put('box', -0.5 + i * 0.0455, -0.012, 0.08, 0.008, 0.01, i % 5 !== 0 ? 0.06 : 0.12, '#23262b')
    }
  }),
  thing('Edge finder', 'flat', 0.1, 0.46, 3, (k) => {
    k.put('cyl', 0, 0, -0.2, 0.15, 0.15, 0.46, HSS, TIN)
      .put('cyl', 0.012, 0, 0.27, 0.11, 0.11, 0.1, '#e2c23a', SHINY)
      .put('cyl', 0.012, 0, 0.37, 0.14, 0.14, 0.09, HSS, TIN)
  }),
  thing('One-two-three blocks', 'flat', 0.36, 0.24, 2, (k) => {
    const hole = (x: number, y: number, z: number, w: number, d: number, h: number, a: number) => {
      k.put('box', x, y, z, w, d, h, '#b3bac0', TIN, a)
      for (let i = -1; i < 2; i++) {
        k.put(
          'cyl',
          x + Math.cos(a) * i * w * 0.3,
          y + Math.sin(a) * i * w * 0.3,
          z + h - 0.015,
          0.05,
          0.05,
          0.02,
          '#3a3f46',
        )
      }
    }
    hole(0, 0, -0.15, 0.6, 0.22, 0.27, 0)
    hole(0.06, 0.02, 0.12, 0.34, 0.24, 0.12, 0.5)
    hole(-0.18, -0.26, -0.15, 0.24, 0.12, 0.3, 0.9)
  }),
  thing(
    'Shop clock',
    'flat',
    0.24,
    1.0,
    2,
    (k) => {
      k.put('tube', 0, 0, -0.2, 0.34, 0.34, 0.26, '#23262b')
        .put('cyl', 0, 0, 0, 0.05, 0.05, 0.66, HSS, TIN)
        .put('tube', 0, 0.05, 0.78, 0.42, 0.42, 0.1, HSS, TIN, FRONT)
        .put('tube', 0, -0.045, 0.78, 0.36, 0.36, 0.02, '#f6f4ec', lamp(0.9, 0), FRONT)
      around(20, 0.155, (x, z, _, i) =>
        k.put('box', x, -0.07, 0.77 + z, i % 5 !== 0 ? 0.008 : 0.016, 0.01, i % 5 !== 0 ? 0.016 : 0.03, '#23262b'),
      )
      k.bar('box', [0, -0.075, 0.78], [0.09, -0.075, 0.9], 0.014, '#c8342f').put(
        'cyl',
        0,
        0.02,
        0.98,
        0.06,
        0.06,
        0.06,
        HSS,
        TIN,
      )
    },
    { most: 3 },
  ),
  thing('Chip bin', 'flat', 0.38, 0.52, 3, (k, rng) => {
    const c = rng.pick(['#2f7a4a', '#c8542a', '#2f6fb0'])
    k.put('taper', 0, 0, 0.38, 0.62, 0.5, -0.4, c, SMOOTH)
      .put('box', 0, 0, 0.35, 0.64, 0.52, 0.04, c, SMOOTH)
      .put('heap', 0, 0, 0.36, 0.54, 0.42, 0.16, '#b3bac0', CHIPS)
    for (let i = 0; i < 4; i++) {
      k.put('curl', -0.15 + i * 0.1, (i % 2) * 0.1 - 0.05, 0.44, 0.09, 0.09, 0.16, STRAWS[i]!, SHINY, tip(i * 2, 0.8))
    }
    corners(0.44, 0.34, (x, y) =>
      k.put('ball', x, y, 0.0, 0.08, 0.05, 0.08, '#23262b').put('cyl', x, y, -0.12, 0.03, 0.03, 0.14, '#23262b'),
    )
  }),
  thing(
    'Safety board',
    'flat',
    0.4,
    0.78,
    1,
    (k) => {
      for (const x of [-0.3, 0.3]) {
        post(k, x, 0.02, -0.2, 0.7, 0.045, DARK)
      }
      k.put('box', 0, 0, 0.3, 0.72, 0.03, 0.46, '#f4f1e8', SMOOTH).put(
        'box',
        0,
        -0.012,
        0.64,
        0.72,
        0.02,
        0.12,
        '#2f8f4a',
        SMOOTH,
      )
      board(k, 0, -0.02, 0.655, 0.5, 0.09, '#2f8f4a', '#f4f1e8') // Days since the last crash.
      k.put('box', 0, -0.012, 0.36, 0.22, 0.02, 0.2, '#1c1e22', SMOOTH).put(
        'ring',
        0,
        -0.012,
        0.46,
        0.09,
        0.13,
        0.02,
        '#ff5a3a',
        lamp(3.5, 0.5),
        FRONT,
      )
      for (const s of [-1, 1]) {
        k.put('box', s * 0.24, -0.018, 0.42, 0.12, 0.01, 0.02, '#23262b').put(
          'box',
          s * 0.24,
          -0.018,
          0.47,
          0.1,
          0.01,
          0.02,
          '#23262b',
        )
      }
    },
    { most: 2 },
  ),
  thing('Tool chest bed', 'flat', 0.44, 0.46, 2, (k, rng) => {
    const c = rng.pick(['#c8262a', '#2f6fb0'])
    k.put('box', 0, 0, -0.1, 0.8, 0.36, 0.42, c, SMOOTH)
    for (let i = 0; i < 3; i++) {
      k.put('box', 0, -0.182, 0.02 + i * 0.1, 0.74, 0.01, 0.085, c, METAL).put(
        'box',
        0,
        -0.192,
        0.085 + i * 0.1,
        0.6,
        0.014,
        0.014,
        HSS,
        TIN,
      )
    }
    k.put('box', 0, 0, 0.3, 0.74, 0.3, 0.04, '#4a3a2a')
    for (let i = 0; i < 4; i++) {
      k.put('lumps', -0.27 + i * 0.18, 0, 0.32, 0.22, 0.26, 0.13, '#5f8f4a').put(
        'posy',
        -0.27 + i * 0.18,
        0,
        0.32,
        0.22,
        0.26,
        0.13,
        ['#f0c23a', '#e85a7a', '#f4f0e6', '#7a6ad0'][i]!,
      )
    }
  }),
  thing('Air gun post', 'flat', 0.36, 0.62, 2, (k) => {
    k.put('box', 0, 0, -0.2, 0.09, 0.09, 0.72, SAFETY, SMOOTH)
      .put('ring', 0, -0.07, 0.32, 0.28, 0.28, 0.05, '#2f6fc0', MATTE, FRONT)
      .put('ring', 0.01, -0.1, 0.32, 0.24, 0.24, 0.05, '#2f6fc0', MATTE, FRONT)
    rope(k, [0.12, -0.09, 0.3], [0.24, -0.12, 0.02], 0.1, 0.022, '#2f6fc0', 4)
    k.put('box', 0.24, -0.12, 0.0, 0.03, 0.03, 0.1, '#23262b').bar(
      'cyl',
      [0.24, -0.12, 0.1],
      [0.34, -0.16, 0.1],
      0.02,
      HSS,
      TIN,
    )
  }),
]

/** The front of a round house. */
const portal = (k: Kit, y: number, z = 0.02, c = SAFETY, w = 0.24, h = 0.38, x = 0) =>
  k
    .put('box', x, y + 0.02, z, w + 0.08, 0.08, h + 0.05, HSS, TIN)
    .put('box', x, y - 0.02, z, w, 0.05, h, c, SMOOTH)
    .put('cyl', x, y - 0.04, z + h * 0.72, w * 0.5, w * 0.5, 0.02, '#ffd890', lamp(2, 0.05), FRONT)

const houses = [
  lot('Insert house', 1.35, 1.15, 1.22, 5, (k, rng) => {
    // A carbide triangle on its edge. Three of these to a home: turn it when one gets worn.
    const c = rng.pick([GOLD, VIOLET, '#c9763a', '#4a4f58'])
    foot(k, 1.24, 0.98, DARK, 0.04, SMOOTH)
    k.put('roof', 0, 0.06, 0.03, 0.86, 1.28, 1.16, c, SHINY, Math.PI / 2)
      .put('tube', 0, -0.35, 0.56, 0.42, 0.42, 0.06, DARK, TIN, FRONT)
      .put('tube', 0, -0.4, 0.56, 0.31, 0.31, 0.03, '#ffd890', [1.6, 0, 11.1, 0], FRONT)
    for (const q of [turned(0, 0, 0.0), turned(0, 0, Math.PI / 2)]) {
      k.put('box', 0, -0.43, q.w > 0.9 ? 0.41 : 0.56, 0.025, 0.03, q.w > 0.9 ? 0.3 : 0.001, HSS, TIN)
    }
    door(k, 0, -0.37, 0.04, '#c8342f', 0.22, 0.3)
    for (const s of [-1, 1]) {
      pane(k, s * 0.34, -0.37, 0.12, 0.15, 0.15, HSS)
    }
    k.put('box', 0, -0.44, 0.35, 0.36, 0.16, 0.03, HSS, TIN)
  }),
  lot('Nut cottage', 1.15, 1.15, 1.1, 5, (k, rng) => {
    const c = rng.pick([STEEL, '#c9a45a', '#9a6a4a'])
    footRound(k, 0.56, DARK, 0.04, SMOOTH)
    k.put('hex', 0, 0, 0.03, 1.12, 1.12, 0.46, c, SHINY)
      .put('hex', 0, 0, 0.49, 1.02, 1.02, 0.05, c, SHINY)
      .put('cone', 0, 0, 0.54, 1.18, 1.18, 0.42, rng.pick(['#8a3a2a', '#3f6f7a', '#5a5f68']), RIBS)
      .put('hex', 0, 0, 0.9, 0.24, 0.24, 0.14, HSS, TIN)
    portal(k, -0.485)
    for (const s of [-1, 1]) {
      k.put('box', s * 0.42, -0.245, 0.2, 0.2, 0.03, 0.17, HSS, TIN, s * 1.047).put(
        'box',
        s * 0.426,
        -0.252,
        0.215,
        0.15,
        0.03,
        0.14,
        '#f0b860',
        [1.5, 0, 11.12, 0],
        s * 1.047,
      )
    }
  }),
  lot('Collet tower', 1.1, 1.1, 2.0, 3, (k) => {
    footRound(k, 0.53, DARK, 0.04, SMOOTH)
    k.put('drum', 0, 0, 0.03, 0.66, 0.66, 0.6, HSS, blankRound(5))
      .put('cone', 0, 0, 1.52, 1.02, 1.02, -1.5, '#b5bcc2', TIN)
      .put('tube', 0, 0, 1.36, 0.98, 0.98, 0.3, '#b5bcc2', TIN)
      .put('tube', 0, 0, 1.64, 1.06, 1.06, 0.1, '#c9ced2', TIN)
    // The slots light up. They are the windows.
    around(8, 0.42, (x, y, a) =>
      k
        .bar('box', [x * 1.1, y * 1.1, 1.62], [x * 0.84, y * 0.84, 0.86], 0.035, '#ffd070', lamp(2.4, 0.03))
        .put('box', x * 1.18, y * 1.18, 1.36, 0.05, 0.04, 0.3, '#ffd070', lamp(2.4, 0.03), a),
    )
    portal(k, -0.32, 0.02, '#2f7fd0')
    k.put('dome', 0, 0, 1.73, 0.6, 0.6, 0.42, '#3f8f8a', SMOOTH).put('cyl', 0.1, 0, 1.86, 0.02, 0.02, 0.24, DARK)
  }),
  lot('Holder house', 1.1, 1.1, 1.98, 3, (k, rng) => {
    // A CAT 40 with the pull stud up, for the television.
    footRound(k, 0.53, DARK, 0.04, SMOOTH)
    k.put('drum', 0, 0, 0.03, 0.84, 0.84, 0.62, STEEL, towerFace(0, 5, 0.62, 0.32, 0.6))
      .put('tube', 0, 0, 0.62, 1.04, 1.04, 0.1, HSS, TIN)
      .put('tube', 0, 0, 0.72, 0.9, 0.9, 0.08, DARK, TIN)
      .put('tube', 0, 0, 0.8, 1.04, 1.04, 0.1, HSS, TIN)
    k.put('cone', 0, 0, 0.9, 0.76, 0.76, 1.06, '#c5cbd0', TIN)
      .put('tube', 0, 0, 1.52, 0.34, 0.34, 0.1, HSS, TIN)
      .put('tube', 0, 0, 1.6, 0.16, 0.16, 0.24, GOLD, SHINY)
      .put('tube', 0, 0, 1.82, 0.26, 0.26, 0.16, GOLD, SHINY)
    k.put('box', 0, -0.5, 0.64, 0.2, 0.12, 0.24, '#23262b')
    portal(k, -0.42, 0.02, rng.pick(['#c8342f', '#2f7fd0', '#3f9a5a']))
    for (const s of [-1, 1]) {
      k.put('cyl', s * 0.2, -0.29, 1.08, 0.12, 0.12, 0.03, '#ffd890', lamp(1.8, 0), turned(s * 0.6, 1.33))
    }
  }),
  lot(
    'Tool crib',
    1.6,
    1.1,
    1.3,
    2,
    (k) => {
      foot(k, 1.52, 1.02, DARK, 0.05, SMOOTH)
      k.put('box', 0, 0.1, 0.04, 1.44, 0.76, 1.06, '#c8262a', SMOOTH).put(
        'box',
        0,
        0.1,
        1.1,
        1.5,
        0.82,
        0.06,
        '#23262b',
      )
      for (let j = 0; j < 5; j++) {
        for (let i = 0; i < 3; i++) {
          if (j < 2 && i === 1) {
            continue
          }
          const [x, z] = [(i - 1) * 0.47, 0.1 + j * 0.2]
          k.put('box', x, -0.285, z, 0.43, 0.03, 0.17, '#d63a3a', SMOOTH).put(
            'box',
            x,
            -0.31,
            z + 0.11,
            0.3,
            0.03,
            0.02,
            HSS,
            TIN,
          )
        }
      }
      // One drawer is open, as always, and it is the wrong one.
      k.put('box', 0.47, -0.42, 0.5, 0.42, 0.28, 0.15, '#d63a3a', SMOOTH)
      for (let i = 0; i < 4; i++) {
        k.put('flute', 0.34 + i * 0.09, -0.44, 0.62, 0.05, 0.05, 0.18, i % 2 !== 0 ? GOLD : HSS, SHINY)
      }
      k.put('box', 0, -0.33, 0.44, 0.52, 0.22, 0.03, '#e8e2d0', STRIPES)
      k.put('box', 0, -0.29, 0.05, 0.3, 0.02, 0.38, '#ffd890', [1.6, 0, 11.1, 0])
      board(k, 0, -0.3, 1.16, 1.2, 0.2, '#23262b', SAFETY)
      k.put('box', 0, -0.26, 1.14, 0.06, 0.1, 0.06, '#23262b')
    },
    { most: 2, shine: [[0, -0.8, 0.3, 1]] },
  ),
  lot(
    'The Machine',
    1.9,
    1.5,
    1.7,
    2,
    (k) => {
      // Somebody lives in it. The door interlock is their front door.
      foot(k, 1.82, 1.4, DARK, 0.05, SMOOTH)
      k.put('box', 0, 0.12, 0.04, 1.7, 1.08, 1.2, '#e6e4dc', SMOOTH)
        .put('box', -0.1, 0.24, 1.24, 0.9, 0.7, 0.34, '#d3d2ca', SMOOTH)
        .put('box', 0, -0.42, 0.04, 1.72, 0.03, 0.26, '#3a4048', SMOOTH)
      for (const s of [-1, 1]) {
        k.put('box', -0.16 + s * 0.27, -0.435, 0.36, 0.5, 0.04, 0.72, '#cfd3d2', TIN)
          .put('box', -0.16 + s * 0.27, -0.455, 0.44, 0.38, 0.04, 0.54, '#9fe0d8', [1.4, 0, 11.1, 0])
          .put('box', -0.16 + s * 0.06, -0.48, 0.56, 0.03, 0.04, 0.26, '#23262b')
      }
      k.put('box', 0.62, -0.5, 0.52, 0.3, 0.14, 0.52, '#3a4048', SMOOTH, turned(0.12))
        .put('box', 0.615, -0.575, 0.78, 0.22, 0.02, 0.18, '#7fe0a0', lamp(2.2, 0.35), 0.12)
        .put('box', 0.62, -0.575, 0.6, 0.2, 0.02, 0.1, '#6a7078', MATTE, 0.12)
        .put('cyl', 0.72, -0.57, 0.71, 0.05, 0.05, 0.03, '#e2302a', MATTE, FRONT)
      ;['#5ad86a', '#ffb42e', '#ff4030'].forEach((c, i) =>
        k.put('tube', 0.68, 0.2, 1.26 + i * 0.09, 0.09, 0.09, 0.085, c, lamp(i !== 0 ? 1 : 5, i !== 0 ? 0.1 : 0.6)),
      )
      k.put('ring', -0.3, 0.24, 1.58, 0.36, 0.36, 0.05, '#23262b').put(
        'tube',
        -0.3,
        0.24,
        1.5,
        0.3,
        0.3,
        0.1,
        '#c8542a',
      )
      door(k, 0.62, -0.42, 0.05, '#c8342f', 0.24, 0.4)
      k.put('box', -0.62, -0.56, 0.05, 0.34, 0.2, 0.16, '#5f6a52').put(
        'lumps',
        -0.62,
        -0.56,
        0.18,
        0.34,
        0.2,
        0.14,
        '#6f9a4a',
      )
    },
    {
      most: 2,
      shine: [
        [-0.16, -0.9, 0.3, 0.9],
        [0.6, -0.9, 0.3, 0.5],
      ],
    },
  ),
  lot(
    'The Coolant Tank',
    1.6,
    1.25,
    1.42,
    1,
    (k) => {
      // A bar. Eight percent, checked daily with a refractometer.
      foot(k, 1.52, 1.16, DARK, 0.05, SMOOTH)
      k.put('tube', -0.24, 0.12, 0.04, 0.94, 0.94, 0.86, '#d8eee8', [0.2, 0.02, 0.15, 0.05])
        .put('tube', -0.24, 0.12, 0.05, 0.96, 0.96, 0.5, COOLANT, [0.9, 0.1, 0.12, 0.05])
        .put('tube', -0.24, 0.12, 0.88, 1.0, 1.0, 0.08, HSS, TIN)
        .put('tube', -0.24, 0.12, 0.02, 1.0, 1.0, 0.08, HSS, TIN)
      for (let i = 0; i < 6; i++) {
        k.put(
          'ball',
          -0.24 + Math.cos(i * 2.4) * 0.49,
          0.12 + Math.sin(i * 2.4) * 0.49,
          0.18 + i * 0.05,
          0.05,
          0.05,
          0.05,
          '#eafaf6',
          [0.5, 0.1, 0.2, 0],
        )
      }
      k.put('box', 0.44, 0.06, 0.04, 0.6, 0.86, 0.7, '#3f6f7a', RIBS).put(
        'box',
        0.44,
        0.06,
        0.74,
        0.66,
        0.92,
        0.05,
        '#23262b',
      )
      portal(k, -0.38, 0.05, '#c8342f', 0.22, 0.38, 0.44)
      k.put('box', 0.44, -0.46, 0.52, 0.56, 0.26, 0.03, SAFETY, STRIPES, turned(0, 0.25))
      k.put('box', -0.24, -0.3, 1.02, 0.96, 0.05, 0.26, '#1c1e22')
      board(k, -0.24, -0.34, 1.05, 0.86, 0.2, '#1c1e22', '#5fe8c8')
      for (const s of [-1, 1]) {
        post(k, -0.24 + s * 0.4, -0.28, 0.9, 1.04, 0.03, DARK)
      }
      k.put('tube', 0.44, 0.1, 0.78, 0.2, 0.2, 0.34, COOLANT, [2, 0.2, 0.1, 0])
        .put('tube', 0.44, 0.1, 1.12, 0.21, 0.21, 0.08, '#f4fcfa')
        .put('ring', 0.57, 0.1, 0.94, 0.16, 0.2, 0.03, '#d8eee8', MATTE, FRONT)
    },
    {
      most: 1,
      shine: [
        [0.2, -0.9, 0.3, 1.1],
        [-0.4, -0.7, 0.3, 0.8],
      ],
    },
  ),
  lot(
    'Chapel of the Chuck',
    1.35,
    1.5,
    2.2,
    1,
    (k) => {
      // Three jaws, one truth: everything runs out a little.
      foot(k, 1.26, 1.4, DARK, 0.05, SMOOTH)
      k.put('house', 0, 0.22, 0.04, 0.9, 0.94, 0.62, '#d3d6d6', face(3, 5, 0.62, 0.3, 0.7)).put(
        'vault',
        0,
        0.22,
        0.66,
        0.98,
        0.94,
        0.42,
        STEEL,
        RIBS,
        Math.PI / 2,
      )
      k.put('box', 0, -0.32, 0.04, 0.56, 0.4, 1.0, '#c3c8cc', SMOOTH)
        .put('tube', 0, -0.3, 1.36, 0.92, 0.92, 0.24, '#8a9198', TIN, FRONT)
        .put('tube', 0, -0.52, 1.36, 0.84, 0.84, 0.04, '#aab2ba', TIN, FRONT)
        .put('tube', 0, -0.545, 1.36, 0.28, 0.28, 0.03, '#ffd890', lamp(2, 0.05), FRONT)
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (i * Math.PI * 2) / 3
        k.bar(
          'box',
          [Math.cos(a) * 0.17, -0.6, 1.36 + Math.sin(a) * 0.17],
          [Math.cos(a) * 0.5, -0.6, 1.36 + Math.sin(a) * 0.5],
          0.14,
          DARK,
          TIN,
        )
      }
      k.put('box', 0, -0.56, 0.04, 0.3, 0.05, 0.42, HSS, TIN).put(
        'box',
        0,
        -0.58,
        0.04,
        0.22,
        0.05,
        0.36,
        '#7a4a2a',
        PLANKS,
      )
      k.put('hex', 0, -0.3, 1.8, 0.1, 0.1, 0.16, HSS, TIN).put('cone', 0, -0.3, 1.94, 0.16, 0.16, 0.26, GOLD, SHINY)
      steps(k, 0, -0.64, 0.05, 1, 0.44, HSS)
    },
    { most: 1, shine: [[0, -1, 0.3, 0.8]] },
  ),
  lot(
    'First Article Inspection',
    1.75,
    1.35,
    1.36,
    1,
    (k) => {
      // Town hall. Everything about you is in the report.
      foot(k, 1.66, 1.26, DARK, 0.06, SMOOTH)
      k.put('box', 0, 0.1, 0.05, 1.56, 0.98, 0.24, '#3a3f44', SMOOTH)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.6, 0.1, 0.29, 0.22, 0.34, 0.9, '#e6e4dc', SMOOTH)
        pane(k, s * 0.6, -0.08, 0.5, 0.1, 0.4, HSS)
      }
      k.put('box', 0, 0.1, 1.06, 1.5, 0.3, 0.2, '#e6e4dc', SMOOTH)
        .put('box', 0.1, 0.06, 0.98, 0.26, 0.4, 0.34, '#3f6f9a', SMOOTH)
        .put('cyl', 0.1, 0, 0.62, 0.09, 0.09, 0.4, HSS, TIN)
        .put('ball', 0.1, 0, 0.55, 0.13, 0.13, 0.13, '#e2302a', lamp(3, 0.3))
      k.put('house', -0.06, 0.14, 0.29, 0.7, 0.6, 0.2, '#c9ced2', blank(5))
      k.put('gear', 0.08, 0.1, 0.49, 0.32, 0.32, 0.06, GOLD, SHINY)
      portal(k, -0.42, 0.05, '#2f7fd0', 0.26, 0.36)
      board(k, 0, -0.06, 1.1, 0.5, 0.12, '#e6e4dc', '#23262b')
      steps(k, 0, -0.5, 0.06, 1, 0.6, HSS)
    },
    { most: 1, shine: [[0, -0.9, 0.3, 0.9]] },
  ),
]

const wonders = [
  thing(
    'The Last Good End Mill',
    'flat',
    1.9,
    6.4,
    1,
    (k) => {
      // Nobody may use it. It is for the job that never comes.
      k.put('hex', 0, 0, -0.7, 3.6, 3.6, 0.86, DARK, SHINY)
        .put('hex', 0, 0, 0.14, 2.9, 2.9, 0.16, STEEL, SHINY)
        .put('nut', 0, 0, 0.28, 1.7, 1.7, 0.5, GOLD, SHINY)
      k.put('tube', 0, 0, 0.2, 0.9, 0.9, 2.4, '#d3d8dc', TIN)
        .put('box', 0, -0.43, 1.1, 0.4, 0.08, 0.9, '#aab2ba', TIN)
        .put('flute', 0, 0, 2.56, 0.9, 0.9, 3.5, '#e2ae34', [0.3, 0.04, 0.24, 0.8])
        .put('cone', 0, 0, 6.02, 0.72, 0.72, 0.26, '#f0c24a', [0.3, 0.05, 0.24, 0.8])
      around(
        6,
        1.5,
        (x, y) => {
          k.put('hex', x, y, 0.1, 0.24, 0.24, 0.4, HSS, TIN).put(
            'ball',
            x,
            y,
            0.56,
            0.17,
            0.17,
            0.17,
            '#fff0c0',
            lamp(5, 0.3),
          )
        },
        0.52,
      )
      around(12, 1.24, (x, y) =>
        k.put(
          'curl',
          x,
          y,
          0.26,
          0.2,
          0.2,
          0.36,
          STRAWS[Math.round(Math.abs(x * 9)) % 5]!,
          SHINY,
          tip(Math.atan2(y, x), 0.5),
        ),
      )
      steps(k, 0, -1.58, 0.16, 2, 0.8, STEEL)
      statue(k, 0.62, -1.12, 0.3, 0.5, GOLD, SHINY)
    },
    {
      most: 1,
      shine: [
        [1, -1.4, 0.3, 1.2],
        [-1, -1.4, 0.3, 1.2],
        [0, 1.6, 0.3, 1],
      ],
    },
  ),
  thing(
    'Chuckhenge',
    'flat',
    3.2,
    2.2,
    1,
    (k) => {
      // At midsummer the sun comes up exactly on jaw number one. Give or take.
      k.put('tube', 0, 0, -0.7, 6.2, 6.2, 0.84, '#7f868d', TIN)
        .put('tube', 0, 0, 0.12, 5.7, 5.7, 0.1, '#a3abb2', TIN)
        .put('tube', 0, 0, 0.2, 1.7, 1.7, 0.04, '#33383e')
      for (const r of [2.6, 2.0]) {
        k.put('ring', 0, 0, 0.18, r * 2, r * 2, 0.06, '#8a9198', TIN)
      }
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (i * Math.PI * 2) / 3
        const at = (r: number, z: number, l: number, w: number, h: number, c: string) =>
          k.put('box', Math.cos(a) * r, Math.sin(a) * r, z, l, w, h, c, TIN, a)
        at(1.95, 0.2, 1.9, 0.9, 0.4, DARK)
        at(1.36, 0.58, 0.6, 0.8, 1.5, STEEL)
        at(1.9, 0.58, 0.6, 0.8, 1.0, STEEL)
        at(2.44, 0.58, 0.6, 0.8, 0.5, STEEL)
        for (const r of [1.64, 2.18]) {
          k.put('cyl', Math.cos(a) * r, Math.sin(a) * r, r < 2 ? 1.56 : 1.06, 0.2, 0.2, 0.04, '#23262b')
        }
        k.put('hex', Math.cos(a + 1.05) * 2.7, Math.sin(a + 1.05) * 2.7, 0.2, 0.36, 0.36, 0.6, GOLD, SHINY)
        k.put(
          'ball',
          Math.cos(a + 1.05) * 2.7,
          Math.sin(a + 1.05) * 2.7,
          0.9,
          0.24,
          0.24,
          0.24,
          '#ffd890',
          lamp(5, 0.3),
        )
      }
      // What they hold is round to within nothing at all.
      k.put('tube', 0, 0, 0.2, 1.62, 1.62, 1.2, '#d8dde0', TIN)
        .put('tube', 0, 0, 1.4, 1.5, 1.5, 0.05, '#e8ecee', TIN)
        .put('gem', 0, 0, 1.44, 0.5, 0.5, 0.7, COOLANT, [2.4, 0.3, 0.1, 0.1])
    },
    {
      most: 1,
      shine: [
        [0, -2.9, 0.3, 1.2],
        [2.4, 1.4, 0.3, 1.1],
        [-2.4, 1.4, 0.3, 1.1],
      ],
    },
  ),
  thing(
    'The Great Caliper',
    'flat',
    2.5,
    3.5,
    1,
    (k) => {
      // A gate. Reads 0.0004 over, and has since it was built.
      for (const x of [-1.5, 0.78]) {
        foot(k, 0.9, 0.8, DARK, 0.12, SMOOTH, 0.7, x)
      }
      k.put('box', 0.2, 0, 2.62, 4.6, 0.16, 0.56, '#d3d8dc', TIN)
      for (let i = 0; i < 34; i++) {
        k.put('box', -1.0 + i * 0.1, -0.085, 2.64, 0.02, 0.02, i % 5 !== 0 ? 0.12 : 0.24, '#23262b')
      }
      k.put('box', -1.5, 0, 0.1, 0.56, 0.2, 3.0, '#d3d8dc', TIN).put(
        'wedge',
        -1.5,
        0,
        0.1,
        0.22,
        0.56,
        1.0,
        '#d3d8dc',
        TIN,
        Math.PI / 2,
      )
      k.put('box', 0.78, 0, 0.1, 0.56, 0.24, 2.4, '#c3c9ce', TIN)
        .put('box', 1.0, 0, 2.5, 1.3, 0.34, 0.8, '#4a5058', SMOOTH)
        .put('box', 0.96, -0.18, 2.78, 0.8, 0.04, 0.36, '#c8e0c0', lamp(1.4, 0.25))
      row(5, 0.52, (x, i) => {
        if (i === 1) {
          return void k.put('box', 0.88 + x * 0.9 - 0.02, -0.21, 2.83, 0.03, 0.02, 0.03, '#1c241c')
        }
        k.put('ring', 0.96 + x, -0.195, 2.95, 0.1, 0.2, 0.02, '#1c241c', MATTE, FRONT)
      })
      for (const s of [0, 1, 2]) {
        k.put('cyl', 0.7 + s * 0.26, -0.18, 2.6, 0.12, 0.12, 0.04, ['#e2302a', '#e8a01e', '#e6e4dc'][s]!, MATTE, FRONT)
      }
      k.put('cyl', 1.46, 0, 3.3, 0.2, 0.2, 0.16, HSS, RIBS)
      for (const [x, h] of [
        [-1.38, 0.72],
        [0.62, 0.72],
      ] as const) {
        k.put('wedge', x, 0, 3.1, 0.12, 0.3, h * 0.6, '#d3d8dc', TIN, x < 0 ? -Math.PI / 2 : Math.PI / 2)
      }
      k.put('box', -0.36, 0, 0.0, 1.7, 0.7, 0.06, STEEL, TIN)
      for (const x of [-1.0, 0.28]) {
        k.put('ball', x, -0.5, 0.24, 0.2, 0.2, 0.2, '#ffd890', lamp(5, 0.3)).put(
          'hex',
          x,
          -0.5,
          -0.2,
          0.18,
          0.18,
          0.36,
          DARK,
          TIN,
        )
      }
    },
    {
      most: 1,
      shine: [
        [-1, -0.6, 0.3, 1.1],
        [0.3, -0.6, 0.3, 1.1],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const forklift = () =>
  merge([
    slab(-0.12, 0, 0.09, 0.56, 0.32, 0.54, 0.3, 0.14, WHITE),
    slab(-0.32, 0, 0.1, 0.18, 0.33, 0.14, 0.31, 0.24, '#33383e'),
    box(-0.1, 0, 0.23, 0.16, 0.18, 0.05, '#23262b'),
    slab(-0.17, 0, 0.28, 0.04, 0.17, 0.03, 0.17, 0.12, '#23262b'),
    pipe(0.06, 0, 0.23, 0.0, 0, 0.35, '#23262b', 0.01),
    hoop(-0.01, 0, 0.35, 0.04, 0.008, '#23262b', 8),
    ...rider(-0.1, 0, 0.27, '#e8742c'),
    ...[-1, 1].flatMap((s) => [
      pipe(0.13, s * 0.14, 0.2, 0.06, s * 0.13, 0.56, '#33383e', 0.013),
      pipe(-0.3, s * 0.14, 0.3, -0.26, s * 0.13, 0.56, '#33383e', 0.013),
      box(0.2, s * 0.08, 0.02, 0.035, 0.035, 0.62, '#4a5058'),
      slab(0.38, s * 0.08, 0.05, 0.34, 0.05, 0.34, 0.05, 0.018, '#8a9198'),
    ]),
    box(-0.1, 0, 0.56, 0.4, 0.3, 0.02, WHITE),
    box(-0.1, 0, 0.585, 0.05, 0.05, 0.05, '#ff9a20', -11),
    box(0.2, 0, 0.6, 0.04, 0.2, 0.03, '#4a5058'),
    box(0.225, 0, 0.12, 0.02, 0.24, 0.12, '#4a5058'),
    // On the forks, one end mill. It needed the forklift.
    box(0.38, 0, 0.07, 0.28, 0.32, 0.03, '#a98556'),
    can(0.38, 0, 0.16, 0.055, 0.3, 'y', '#d9a836', 8),
    can(0.38, 0.09, 0.16, 0.058, 0.14, 'y', '#c3c8cc', 10),
    ...[-1, 1].map((s) => box(0.14, s * 0.13, 0.2, 0.02, 0.045, 0.045, '#fff0cc', HEAD)),
    ...[-1, 1].map((s) => box(-0.415, s * 0.12, 0.24, 0.02, 0.04, 0.04, '#d8261a', -13)),
    ...tires(0.08, 0.15, 0.085, 0.07),
    ...tires(-0.3, 0.15, 0.07, 0.06),
  ])
const hopper = () =>
  merge([
    box(0, 0, 0.09, 1.3, 0.3, 0.06, '#33383e'),
    slab(0.46, 0, 0.14, 0.32, 0.4, 0.26, 0.36, 0.34, WHITE),
    slab(0.49, 0, 0.27, 0.29, 0.37, 0.22, 0.34, 0.14, ...glassy),
    slab(-0.2, 0, 0.16, 0.66, 0.3, 0.9, 0.44, 0.28, '#3f7a5a'),
    box(-0.2, 0, 0.43, 0.92, 0.45, 0.025, '#2f5f44'),
    orb(-0.2, 0, 0.45, 0.8, 0.38, 0.2, '#b3bac0'),
    ...(
      [
        [-0.4, 0.05, '#c9a24a'],
        [-0.2, -0.08, '#4f7fb8'],
        [0.02, 0.06, '#c9a24a'],
        [-0.08, 0.1, '#8a6fae'],
        [-0.34, -0.1, '#dfe4e8'],
      ] satisfies Array<[number, number, string]>
    ).map(([x, y, c]) => hoop(x, y, 0.54, 0.06, 0.012, c, 8)),
    ...[-0.45, -0.2, 0.05].flatMap((x) =>
      [-1, 1].map((s) => slab(x, s * 0.19, 0.18, 0.03, 0.03, 0.03, 0.06, 0.25, '#2f5f44')),
    ),
    ...lamps(0.62, 0.14, 0.19, -0.66),
    ...tires(0.46, 0.165, 0.09, 0.06),
    ...tires(-0.26, 0.165, 0.09, 0.07),
    ...tires(-0.47, 0.165, 0.09, 0.07),
  ])
/** A tool chest with a steering wheel, on its own casters. */
const rollaway = () =>
  merge([
    slab(0, 0, 0.09, 0.8, 0.34, 0.8, 0.34, 0.14, WHITE),
    slab(-0.18, 0, 0.23, 0.42, 0.34, 0.42, 0.34, 0.16, WHITE),
    ...[0, 1, 2].flatMap((i) =>
      [-1, 1].map((s) => box(-0.18, s * 0.172, 0.25 + i * 0.045, 0.36, 0.012, 0.03, '#c3c8cc')),
    ),
    ...[0, 1].flatMap((i) => [-1, 1].map((s) => box(0, s * 0.172, 0.12 + i * 0.05, 0.6, 0.012, 0.034, '#c3c8cc'))),
    box(-0.18, 0, 0.39, 0.44, 0.36, 0.02, '#23262b'),
    box(0.14, 0, 0.23, 0.16, 0.24, 0.04, '#23262b'),
    slab(0.05, 0, 0.26, 0.03, 0.24, 0.03, 0.24, 0.13, '#23262b'),
    slab(0.32, 0, 0.23, 0.16, 0.32, 0.1, 0.28, 0.08, WHITE),
    slab(0.27, 0, 0.3, 0.012, 0.28, 0.012, 0.26, 0.1, '#9fd0d8', 0, -0.03),
    ...rider(0.12, 0.05, 0.24, '#2f7fd0'),
    can(-0.3, 0.08, 0.47, 0.02, 0.16, 'z', '#d9a836', 6),
    can(-0.22, -0.06, 0.45, 0.025, 0.12, 'z', '#c8542a', 6),
    can(-0.1, 0.05, 0.46, 0.015, 0.14, 'z', '#c3c8cc', 6),
    ...lamps(0.4, 0.12, 0.18, -0.4),
    ...tires(0.28, 0.15, 0.075, 0.05),
    ...tires(-0.27, 0.15, 0.075, 0.05),
  ])
const rides: Array<Ride> = [
  {
    name: 'Forklift',
    as: 'van',
    weight: 4,
    near: forklift,
    far: () => farBody(0.96, 0.32, 0.5),
    colors: ['#e8a01e', '#e8742c', '#3f8f5a'],
  },
  {
    name: 'Chip hopper',
    as: 'lorry',
    weight: 2,
    near: hopper,
    far: () => farBody(1.3, 0.44, 0.5),
    colors: ['#e8e4d8', '#2f6fb0', '#c8342f'],
  },
  {
    name: 'Rollaway',
    as: 'car',
    weight: 4,
    near: rollaway,
    far: () => farBody(0.8, 0.34, 0.36),
    colors: ['#c8262a', '#2f6fb0', '#23262b', '#3f8f5a'],
  },
]
const boats: Array<Boat> = [
  {
    name: 'Rubber duck',
    half: 0.46,
    v: 0.16,
    turn: 0.7,
    wake: 0.25,
    size: 1,
    each: 16,
    most: 3,
    colors: ['#ffd23a'],
    model: () =>
      merge([
        orb(-0.04, 0, 0.1, 0.8, 0.56, 0.42, WHITE),
        peak(-0.38, 0, 0.12, 0.12, 0.28, WHITE, 8),
        orb(0.16, 0, 0.44, 0.36, 0.34, 0.34, WHITE),
        slab(0.36, 0, 0.39, 0.14, 0.17, 0.06, 0.12, 0.05, '#f0862a', 0, 0.02),
        ...[-1, 1].flatMap((s) => [
          orb(0.29, s * 0.09, 0.5, 0.05, 0.05, 0.07, '#1c1e22'),
          orb(-0.08, s * 0.26, 0.16, 0.36, 0.1, 0.2, WHITE),
        ]),
        can(0.14, 0, 0.6, 0.19, 0.02, 'z', '#e8a01e', 12),
        orb(0.13, 0, 0.6, 0.27, 0.26, 0.18, '#e8a01e'),
      ]),
  },
  {
    name: 'Skimmer',
    half: 0.6,
    v: 0.24,
    turn: 0.4,
    wake: 0.35,
    size: 1,
    each: 40,
    most: 2,
    colors: ['#e8a01e', '#d8dde0'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.6, 0.2, 0.14, -0.04],
            [0.3, 0.22, 0.14, -0.06],
            [0.6, 0.12, 0.18, 0],
          ],
          '#8a9198',
          0.05,
          '#23262b',
        ),
        can(0.44, 0, 0.12, 0.13, 0.36, 'y', '#565d66', 14),
        ...[0, 1, 2, 3].map((i) => box(0.44, -0.0975 + i * 0.065, 0.12, 0.27, 0.02, 0.02, '#c3c8cc')),
        box(-0.14, 0, 0.05, 0.36, 0.3, 0.2, '#3f6f7a'),
        box(-0.14, 0, 0.25, 0.38, 0.32, 0.02, '#23262b'),
        ...rider(-0.42, 0, 0.12, '#e8742c'),
        can(-0.1, 0.08, 0.34, 0.03, 0.18, 'z', '#c3c8cc', 8),
        box(-0.2, -0.08, 0.27, 0.06, 0.06, 0.06, '#ff9a20', -11),
      ]),
  },
]
const clothes: Clothes = {
  shirts: ['#e8742c', '#2f4f7a', '#d8e84a', '#5a6068', '#2f6fb0', '#3a4048', '#7f8f9a', '#c8342f', '#4a5f4a'],
  hats: [
    {
      name: 'Hard hat',
      share: 0.35,
      colors: ['#ffd23a', '#f4f1e8', '#e8742c', '#2f7fd0'],
      model: () =>
        merge([
          orb(-0.002, 0, 0.373, 0.1, 0.092, 0.09, WHITE),
          can(0.004, 0, 0.368, 0.053, 0.008, 'z', WHITE, 12),
          slab(0.05, 0, 0.363, 0.03, 0.07, 0.03, 0.06, 0.007, WHITE),
          box(-0.002, 0, 0.408, 0.08, 0.02, 0.014, WHITE),
        ]),
    },
    {
      name: 'Safety glasses',
      share: 0.35,
      colors: ['#e8a01e', '#23262b', '#2f7fd0'],
      model: () =>
        merge([
          ...[-1, 1].flatMap((s) => [
            slab(0.04, s * 0.019, 0.338, 0.012, 0.034, 0.01, 0.034, 0.024, '#bfe6ee'),
            pipe(0.036, s * 0.038, 0.356, -0.02, s * 0.041, 0.356, WHITE, 0.004),
          ]),
          box(0.041, 0, 0.36, 0.013, 0.074, 0.006, WHITE),
        ]),
    },
    {
      name: 'Ear muffs',
      share: 0.15,
      colors: ['#e2302a', '#3fa85a', '#e8a01e'],
      model: () =>
        merge([
          ...[-1, 1].map((s) => can(0, s * 0.046, 0.347, 0.026, 0.022, 'y', WHITE, 9)),
          ...[0, 1, 2, 3, 4].map((i) => {
            const [a, b] = [(i / 5) * Math.PI, ((i + 1) / 5) * Math.PI]
            return pipe(
              0,
              Math.cos(a) * 0.048,
              0.35 + Math.sin(a) * 0.05,
              0,
              Math.cos(b) * 0.048,
              0.35 + Math.sin(b) * 0.05,
              '#23262b',
              0.006,
            )
          }),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'swarf', trees, plants, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
