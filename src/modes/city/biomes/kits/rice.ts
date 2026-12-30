import { face } from '../../places/houses'
import { type Kit, lamp, LIT, MATTE, METAL, SMOOTH, STRAW, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  board,
  type Boat,
  type Clothes,
  corners,
  crate,
  door,
  FRONT,
  gable,
  kit,
  lot,
  type Pack,
  pane,
  post,
  type Ride,
  rope,
  row,
  someone,
  spin,
  steps,
  thing,
  tip,
  turned,
} from './parts'
import { can, glassy, hoop, hullOf, lamps, orb, paddler, peak, pipe, rider, spoked, tires, WHITE } from './rolling'
import {
  ASHLAR,
  BAMBOO,
  BOARDS,
  COPPER,
  EARTH,
  LIME,
  moving,
  POND,
  REED,
  ridged,
  ROCK,
  RUBBLE,
  SHAKES,
  TIMBER,
  UPRIGHT,
  WEAVE,
} from './skins'
import { RICE } from './wild'

/* Rice Terraces: everything on legs, because in June the ground is a mirror. */

const CANE = ['#a8a052', '#8f9a48', '#b8a45e']
const GREEN = '#667f38'
const WOOD = ['#7a5236', '#6a452e', '#8e6242']
const STRAWS = ['#9a8152', '#8a7348', '#a68c5a']
const MAT = '#b89a62'
const MUD = '#7e5f42'
const STONE = ['#8d877a', '#7c776c', '#9d978a']
const RED = '#a8342a'
const GOLD = '#dba93a'
const CREAM = '#efe3c6'
const RIPE = '#c9b04a'
const YOUNG = '#8fb43e'
const BLACK = '#2a2826'
const LANTERN = ['#e8402c', '#f0a02c', '#f4d05a']
const SHIRT = ['#2f5a7a', '#a8342a', '#4a6a3a', '#d8a83a', '#6a4a6a']

/** One cane, from here to there. */
const cane = (k: Kit, a: [number, number, number], b: [number, number, number], t = 0.05, c = CANE[0]!) =>
  k.bar('cyl', a, b, t, c, BAMBOO(0.4))
/** Four or more posts of wood that stand on stones, up to a floor at `z`. */
const stilts = (k: Kit, x: number, y: number, w: number, d: number, z: number, n = 2, t = 0.075) => {
  row(n, w, (u) => {
    for (const v of [-1, 1]) {
      post(k, x + u, y + (v * d) / 2, -0.3, z, t, WOOD[1]!, 'cyl', UPRIGHT(0.5))
      k.put('cobble', x + u, y + (v * d) / 2, -0.12, t * 2.2, t * 2.2, 0.17, STONE[0]!, ROCK(0.5))
    }
  })
  return k.put('box', x, y, z - 0.05, w + 0.2, d + 0.2, 0.07, WOOD[0]!, BOARDS(0.5))
}
/** Somebody has to go up: a ladder of bamboo. */
const ladder = (k: Kit, x: number, y: number, z: number, out = 0.32) => {
  const n = Math.max(3, Math.round(z / 0.1))
  for (const s of [-0.09, 0.09]) {
    cane(k, [x + s, y - out, -0.08], [x + s, y, z + 0.1], 0.03)
  }
  for (let i = 1; i <= n; i++) {
    const u = i / (n + 0.6)
    k.put('box', x, y - out * (1 - u), -0.08 + (z + 0.18) * u, 0.18, 0.025, 0.02, CANE[1]!, MATTE)
  }
  return k
}
/** A paper lantern, on whatever it hangs from. */
const paper = (k: Kit, x: number, y: number, z: number, s = 0.12, c = LANTERN[0]!) =>
  k
    .put('ball', x, y, z, s, s, s * 1.12, c, lamp(5, 0.22))
    .put('cyl', x, y, z + s * 0.48, s * 0.42, s * 0.42, s * 0.12, BLACK)
    .put('cyl', x, y, z - s * 0.6, s * 0.42, s * 0.42, s * 0.12, BLACK)
    .put('cyl', x, y, z - s * 1.1, s * 0.12, s * 0.12, s * 0.5, GOLD)
/** Flat, on two sticks, with a face: it looks this way and pulls that way. */
const kite = (k: Kit, x: number, y: number, z: number, s: number, c: string, c2: string) => {
  const m = moving(SMOOTH, 'sway')
  k.put('rhomb', x, y, z, s, s * 1.25, 0.014, c, m, FRONT).put(
    'rhomb',
    x,
    y - 0.008,
    z + s * 0.1,
    s * 0.5,
    s * 0.62,
    0.012,
    c2,
    m,
    FRONT,
  )
  for (const q of [-1, 1]) {
    k.put('cyl', x + q * s * 0.1, y - 0.018, z + s * 0.14, s * 0.13, s * 0.13, 0.012, BLACK, m, FRONT)
  }
  return k.put('tri', x, y, z - s * 0.68, s * 0.4, s * 0.34, 0.014, c2, m, FRONT)
}
/** The hat everybody has. */
const hat = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  s = 0.2,
  turn: number | ReturnType<typeof turned> = 0,
  c = '#d8bd7e',
) => k.put('cone', x, y, z, s, s, s * 0.45, c, WEAVE(0.1), turn)
/** Somebody up to the shins in it. */
const planter = (k: Kit, x: number, y: number, z: number, c: string, a: number) => {
  const [u, v] = [Math.sin(a), -Math.cos(a)]
  for (const s of [-1, 1]) {
    k.put('box', x + v * s * 0.03, y - u * s * 0.03, z, 0.045, 0.045, 0.17, '#5a5648', SMOOTH, a)
  }
  k.bar('box', [x, y, z + 0.16], [x + u * 0.12, y + v * 0.12, z + 0.24], 0.1, c, SMOOTH)
  for (const s of [-1, 1]) {
    k.bar(
      'box',
      [x + u * 0.11 + v * s * 0.045, y + v * 0.11 - u * s * 0.045, z + 0.24],
      [x + u * 0.17 + v * s * 0.03, y + v * 0.17 - u * s * 0.03, z + 0.06],
      0.028,
      c,
      SMOOTH,
    )
  }
  return hat(k, x + u * 0.17, y + v * 0.17, z + 0.22, 0.17, tip(Math.atan2(v, u), 0.5))
}
/** What pulls everything here. One of the better members of the works council. */
const buffalo = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  a: number,
  s = 1,
  c = '#4a4542',
  horn = '#b8ac98',
  style: Style = [0, 0, 0.75, 0],
) => {
  const [u, v] = [Math.cos(a), Math.sin(a)]
  const at = (f: number, l: number, h: number): [number, number, number] => [
    x + (u * f - v * l) * s,
    y + (v * f + u * l) * s,
    z + h * s,
  ]
  for (const [f, h, l, w, t] of [
    [0, 0.29, 0.52, 0.31, 0.29],
    [-0.15, 0.31, 0.25, 0.28, 0.27],
    [0.13, 0.33, 0.28, 0.28, 0.3],
    [0.25, 0.33, 0.2, 0.17, 0.2],
  ] as const) {
    k.put('globe', ...at(f, 0, h), l * s, w * s, t * s, c, style, a)
  }
  k.put(
    'globe',
    ...at(0.335, 0, 0.335),
    0.2 * s,
    0.16 * s,
    0.16 * s,
    c,
    style,
    spin(a).multiply(turned(0, 0, 0.5)),
  ).put(
    'globe',
    ...at(0.4, 0, 0.27),
    0.12 * s,
    0.11 * s,
    0.11 * s,
    '#6a625c',
    style,
    spin(a).multiply(turned(0, 0, 0.5)),
  )
  for (const [f, l] of [
    [0.17, 0.08],
    [0.17, -0.08],
    [-0.17, 0.08],
    [-0.17, -0.08],
  ] as const) {
    k.put('cyl', ...at(f, l, -0.03), 0.075 * s, 0.075 * s, 0.25 * s, c, style)
  }
  for (const l of [-1, 1]) {
    k.bar('cone', at(0.31, l * 0.05, 0.4), at(0.22, l * 0.23, 0.45), 0.055 * s, horn, [0, 0, 0.4, 0])
      .bar('cone', at(0.24, l * 0.2, 0.44), at(0.1, l * 0.24, 0.5), 0.035 * s, horn, [0, 0, 0.4, 0])
      .put('ball', ...at(0.27, l * 0.11, 0.36), 0.05 * s, 0.11 * s, 0.05 * s, c, style, a)
  }
  return k.bar('cyl', at(-0.25, 0, 0.36), at(-0.31, 0.02, 0.12), 0.025 * s, c, style)
}
/** Sheaves of rice hung over a pole. */
const sheaves = (k: Kit, x: number, y: number, z: number, l: number, turn = 0) => {
  const n = Math.max(2, Math.round(l / 0.14))
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * l
    const [a, b] = [x + Math.cos(turn) * u, y + Math.sin(turn) * u]
    k.put('cone', a, b, z + 0.03, 0.15, 0.15, -0.26, i % 3 !== 0 ? RIPE : '#b89c44', STRAW, turn)
  }
  return k
}
/** Shoots in rows, standing in their own reflection. */
const shoots = (k: Kit, x: number, y: number, z: number, w: number, d: number, c = YOUNG, gap = 0.17) => {
  const [n, m] = [Math.max(1, Math.round(w / gap)), Math.max(1, Math.round(d / gap))]
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      k.put(
        'tuft',
        x + ((i + 0.5) / n - 0.5) * w,
        y + ((j + 0.5) / m - 0.5) * d,
        z - 0.01,
        0.15,
        0.15,
        0.13,
        c,
        MATTE,
        i * 2 + j,
      )
    }
  }
}
/** A roof of the big temple kind: hollow slopes, a golden ridge, and flames at both ends. */
const swoop = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  c: string,
  turn = 0,
  style: Style = ridged(SHAKES(0.35)),
) => {
  k.put('saddle', x, y, z, w, d, h, c, style, turn)
  for (const s of [-1, 1]) {
    const [u, v] = [Math.cos(turn) * s, Math.sin(turn) * s]
    k.bar(
      'cone',
      [x + u * w * 0.46, y + v * w * 0.46, z + h * 0.9],
      [x + u * w * 0.56, y + v * w * 0.56, z + h * 1.32],
      h * 0.13,
      GOLD,
      COPPER(0),
    )
  }
  return k
}

const rocks = [
  thing('Terrace wall', 'slope', 0.74, 0.5, 4, (k) => {
    for (const [x, l, h] of [
      [-0.36, 0.66, 0.5],
      [0.3, 0.68, 0.44],
    ] as const) {
      k.put('box', x, 0.02, -0.14, l, 0.26, h, STONE[1]!, RUBBLE(0.85), x * 0.14)
    }
    k.put('cobble', 0.02, 0, -0.06, 0.3, 0.32, 0.34, STONE[0]!, ROCK(0.8))
    for (let i = 0; i < 6; i++) {
      k.put('tuft', -0.58 + i * 0.23, 0.07, 0.3, 0.22, 0.2, 0.17, i % 2 !== 0 ? YOUNG : GREEN, MATTE, i)
    }
    k.put('agave', -0.5, -0.2, -0.04, 0.3, 0.3, 0.15, '#5f8a3a')
  }),
  thing(
    'Karst needle',
    'slope',
    0.62,
    1.9,
    2,
    (k, rng) => {
      const a = rng.range(0, 6)
      k.put('menhir', 0, 0, -0.3, 0.74, 0.7, 2.1, STONE[0]!, ROCK(0.8), a)
        .put('menhir', 0.24, -0.16, -0.25, 0.5, 0.46, 1.2, STONE[1]!, ROCK(0.9), a + 2)
        .put('menhir', -0.24, 0.12, -0.25, 0.5, 0.5, 1.5, STONE[2]!, ROCK(0.8), a + 4)
        .put('lumps', 0.0, 0, 1.56, 0.34, 0.32, 0.26, '#5f8a3a')
        .put('lumps', -0.24, 0.1, 1.06, 0.3, 0.3, 0.2, '#6f9a40')
        .put('lumps', 0.26, -0.18, 0.76, 0.3, 0.28, 0.17, '#6f9a40')
        .put('lumps', -0.3, 0.12, -0.05, 0.4, 0.36, 0.24, '#5f8a3a')
    },
    { most: 14 },
  ),
  thing(
    'Buffalo wallow',
    'slope',
    0.72,
    0.62,
    1.4,
    (k, rng) => {
      k.put('cobble', 0, 0, -0.42, 1.3, 1.1, 0.5, MUD, EARTH(0.2)).put(
        'tube',
        0,
        -0.02,
        0.04,
        0.98,
        0.84,
        0.045,
        '#7a6248',
        POND(),
      )
      const a = rng.range(0, 6)
      buffalo(k, 0, 0, -0.08, a)
      k.put('ball', Math.cos(a) * -0.04, Math.sin(a) * -0.04, 0.47, 0.06, 0.04, 0.05, '#fbf8f0').put(
        'ball',
        Math.cos(a) * 0.0,
        Math.sin(a) * 0.0,
        0.51,
        0.032,
        0.03,
        0.034,
        '#fbf8f0',
      )
      k.put('tuft', -0.52, -0.36, -0.03, 0.3, 0.3, 0.22, YOUNG).put('tuft', 0.5, 0.38, -0.03, 0.34, 0.34, 0.26, GREEN)
    },
    { most: 8 },
  ),
  thing('Mossy boulders', 'slope', 0.6, 0.62, 4, (k, rng) => {
    const a = rng.range(0, 6)
    k.put('cobble', -0.08, 0.04, -0.22, 0.86, 0.72, 0.78, STONE[0]!, ROCK(0.98), turned(a, 0.1, 0.08))
      .put('cobble', 0.4, -0.16, -0.14, 0.38, 0.32, 0.34, STONE[2]!, ROCK(0.9), a)
      .put('cobble', 0.26, 0.36, -0.1, 0.26, 0.24, 0.22, STONE[1]!, ROCK(0.7), a + 1)
    k.put('agave', -0.44, -0.24, -0.04, 0.34, 0.34, 0.2, '#5f8a3a')
  }),
  thing('Stepping stones', 'slope', 0.62, 0.1, 2, (k) => {
    for (let i = 0; i < 5; i++) {
      k.put('cobble', -0.46 + i * 0.23, i % 2 !== 0 ? 0.08 : -0.06, -0.13, 0.2, 0.18, 0.18, STONE[i % 3]!, ROCK(0.6), i)
    }
    k.put('tuft', -0.3, 0.26, -0.04, 0.24, 0.24, 0.16, YOUNG).put('tuft', 0.24, -0.26, -0.04, 0.24, 0.24, 0.16, GREEN)
  }),
  thing(
    'Stone frog',
    'slope',
    0.42,
    0.46,
    1,
    (k) => {
      // Rub the head for a good crop. Rub it twice for a good surface finish.
      const s = ROCK(0.7)
      k.put('box', 0, 0, -0.25, 0.6, 0.56, 0.32, STONE[1]!, ASHLAR(0.8))
        .put('cobble', 0, 0.02, 0.05, 0.4, 0.44, 0.3, STONE[2]!, s, turned(0, 0.3))
        .put('cobble', 0, -0.12, 0.2, 0.34, 0.28, 0.17, STONE[2]!, s)
      for (const q of [-1, 1]) {
        k.put('ball', q * 0.11, -0.12, 0.38, 0.12, 0.12, 0.13, STONE[2]!, s)
          .put('ball', q * 0.115, -0.17, 0.4, 0.05, 0.04, 0.06, '#2e2c28')
          .put('ball', q * 0.2, 0.06, 0.13, 0.16, 0.3, 0.2, STONE[2]!, s)
          .put('cobble', q * 0.14, -0.22, 0.05, 0.12, 0.14, 0.07, STONE[2]!, s)
      }
      k.put('box', 0, -0.262, 0.265, 0.24, 0.01, 0.014, '#4a463e', SMOOTH).put(
        'cyl',
        0,
        -0.02,
        0.4,
        0.09,
        0.09,
        0.02,
        GOLD,
        METAL,
      )
    },
    { most: 4 },
  ),
  thing('Straw ricks', 'slope', 0.6, 0.84, 3, (k) => {
    for (const [x, y, s] of [
      [-0.24, 0.06, 1],
      [0.3, -0.1, 0.78],
      [0.2, 0.34, 0.6],
    ] as const) {
      k.put('cyl', x, y, -0.1, 0.03, 0.03, 0.95 * s, WOOD[1]!)
        .put('stub', x, y, -0.1, 0.42 * s, 0.42 * s, 0.4 * s, STRAWS[2]!, REED(0.2))
        .put('cone', x, y, 0.24 * s, 0.6 * s, 0.6 * s, 0.52 * s, STRAWS[0]!, REED(0.4))
    }
  }),
  thing('Mud bank with ducks', 'slope', 0.6, 0.3, 2, (k, rng) => {
    k.put('heap', 0, 0.06, -0.1, 1.1, 0.7, 0.26, MUD, EARTH(0.3))
    const a = rng.range(-0.5, 0.5)
    for (let i = 0; i < 5; i++) {
      const [x, y] = [-0.4 + i * 0.19, -0.3 - Math.sin(i) * 0.05]
      const c = i !== 0 ? '#f2d24a' : '#f7f2e6'
      const s = i !== 0 ? 0.6 : 1
      k.put('ball', x, y, 0.06 * s + 0.01, 0.16 * s, 0.1 * s, 0.1 * s, c, MATTE, a)
        .put('ball', x + 0.06 * s, y, 0.14 * s + 0.01, 0.075 * s, 0.07 * s, 0.075 * s, c)
        .put('cone', x + 0.09 * s, y, 0.14 * s + 0.01, 0.03 * s, 0.03 * s, 0.05 * s, '#e8862c', MATTE, ALONG)
    }
    k.put('tuft', 0.36, 0.2, 0.05, 0.26, 0.26, 0.2, YOUNG).put('tuft', -0.3, 0.26, 0.05, 0.26, 0.26, 0.2, GREEN)
  }),
]

const props = [
  thing(
    'Lantern on a cane',
    'flat',
    0.22,
    0.96,
    5,
    (k, rng) => {
      cane(k, [-0.1, 0, -0.3], [-0.06, 0, 0.74], 0.055)
      cane(k, [-0.06, 0, 0.73], [0.05, 0, 0.88], 0.035)
      cane(k, [0.05, 0, 0.88], [0.17, 0, 0.84], 0.026)
      k.put('cyl', 0.15, 0, 0.72, 0.008, 0.008, 0.13, BLACK)
      paper(k, 0.15, 0, 0.63, 0.15, rng.pick(LANTERN))
      k.put('cobble', -0.1, 0, -0.1, 0.18, 0.16, 0.15, STONE[0]!, ROCK(0.6))
    },
    { shine: [[0.15, 0, 0, 1]] },
  ),
  thing(
    'Scarecrow in safety glasses',
    'flat',
    0.34,
    0.86,
    2,
    (k) => {
      cane(k, [0, 0, -0.3], [0, 0, 0.66], 0.045)
      cane(k, [-0.3, 0, 0.45], [0.3, 0, 0.47], 0.035)
      k.put('taper', 0, 0, 0.52, 0.26, 0.13, -0.3, SHIRT[0]!, WEAVE(0))
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.08, 0, 0.47], [s * 0.27, 0, 0.45], 0.075, SHIRT[0]!, WEAVE(0)).put(
          'cone',
          s * 0.3,
          0,
          0.47,
          0.09,
          0.09,
          -0.14,
          RIPE,
          STRAW,
        )
      }
      k.put('cone', 0, 0, 0.26, 0.26, 0.16, -0.2, RIPE, STRAW).put('ball', 0, 0, 0.6, 0.16, 0.15, 0.17, CREAM, WEAVE(0))
      hat(k, 0, 0, 0.66, 0.34)
      for (const s of [-1, 1]) {
        k.put('box', s * 0.038, -0.078, 0.6, 0.06, 0.012, 0.045, '#8fd0e8', [0, 0, 0.1, 0.1])
      }
      k.put('box', 0, -0.076, 0.617, 0.15, 0.01, 0.012, BLACK)
    },
    { most: 8 },
  ),
  thing(
    'Bamboo that knocks',
    'flat',
    0.52,
    0.62,
    2,
    (k) => {
      // It fills up, tips over, and knocks once. The original dwell cycle.
      for (const y of [-0.1, 0.1]) {
        cane(k, [-0.05, y, -0.2], [-0.05, y, 0.36], 0.045)
      }
      k.bar('cyl', [-0.05, -0.13, 0.3], [-0.05, 0.13, 0.3], 0.025, WOOD[1]!).put(
        'cyl',
        -0.36,
        0,
        0.3,
        0.095,
        0.095,
        0.66,
        GREEN,
        moving(BAMBOO(0.2), 'tip'),
        turned(0, 0, Math.PI / 2 + 0.24),
      )
      cane(k, [0.36, 0.2, -0.2], [0.36, 0.2, 0.56], 0.06)
      cane(k, [0.4, 0.23, 0.46], [0.18, 0.02, 0.4], 0.045, GREEN)
      k.put('cyl', 0.17, 0.01, 0.2, 0.014, 0.014, 0.19, '#cfe8ee', [0, 0, 0.1, 0])
        .put('cobble', 0.24, -0.04, -0.22, 0.44, 0.4, 0.32, STONE[0]!, ROCK(0.7))
        .put('tube', 0.24, -0.04, 0.07, 0.27, 0.25, 0.035, '#3f7a6a', POND())
        .put('cobble', -0.36, 0, -0.12, 0.17, 0.16, 0.2, STONE[1]!, ROCK(0.7))
      for (const [x, y] of [
        [0.02, -0.28],
        [-0.24, 0.26],
        [0.3, 0.36],
      ] as const) {
        k.put('cobble', x, y, -0.08, 0.15, 0.13, 0.14, STONE[2]!, ROCK(0.8))
      }
      k.put('tuft', 0.05, 0.3, -0.03, 0.24, 0.24, 0.24, GREEN)
    },
    { most: 4 },
  ),
  thing('Drying rack', 'flat', 0.56, 0.74, 3, (k) => {
    for (const x of [-0.46, 0.46]) {
      for (const s of [-1, 1]) {
        cane(k, [x, s * 0.2, -0.2], [x, -s * 0.05, 0.7], 0.04)
      }
    }
    for (const z of [0.6, 0.32]) {
      cane(k, [-0.55, 0.02, z], [0.55, 0.02, z + 0.01], 0.035)
      sheaves(k, 0, 0.02, z, 0.86)
    }
  }),
  thing(
    'Hats for sale',
    'flat',
    0.38,
    0.6,
    2,
    (k) => {
      k.put('box', 0, 0, 0.14, 0.64, 0.36, 0.04, CANE[1]!, BAMBOO(0.3))
      corners(0.54, 0.28, (x, y) => cane(k, [x, y, -0.15], [x, y, 0.15], 0.04))
      for (const [x, n] of [
        [-0.18, 5],
        [0.06, 7],
        [0.25, 3],
      ] satisfies Array<[number, number]>) {
        for (let i = 0; i < n; i++) {
          hat(k, x, 0, 0.18 + i * 0.035, 0.24, 0, i % 2 !== 0 ? '#d8bd7e' : '#c8ab6a')
        }
      }
      board(k, 0, -0.2, -0.02, 0.4, 0.12, CREAM, RED, 0, BOARDS(0))
    },
    { most: 4 },
  ),
  thing(
    'Spirit house',
    'flat',
    0.24,
    0.96,
    1.5,
    (k) => {
      k.put('box', 0, 0, -0.2, 0.2, 0.2, 0.3, STONE[1]!, ASHLAR(0.6))
        .put('stub', 0, 0, 0.08, 0.14, 0.14, 0.38, RED, SMOOTH)
        .put('box', 0, 0, 0.45, 0.36, 0.32, 0.04, GOLD, [0, 0, 0.4, 0.4])
        .put('box', 0, 0.02, 0.49, 0.2, 0.17, 0.17, RED, UPRIGHT(0))
        .put('box', 0, -0.07, 0.5, 0.09, 0.02, 0.12, '#ffd070', lamp(3, 0.25))
      swoop(k, 0, 0.01, 0.65, 0.4, 0.34, 0.2, '#c8742c', Math.PI / 2)
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.12, -0.1, 0.49, 0.03, 0.03, 0.06, CREAM).put(
          'posy',
          s * 0.12,
          -0.1,
          0.53,
          0.08,
          0.08,
          0.07,
          '#f0a02c',
        )
      }
    },
    { most: 6 },
  ),
  thing(
    'Fish kite on a string',
    'flat',
    0.5,
    2.3,
    1.4,
    (k, rng) => {
      const c = rng.pick([RED, '#2f7ab0', GOLD, '#4a9a5a'])
      cane(k, [0, 0, -0.3], [0.03, 0, 0.62], 0.045)
      k.bar('box', [0.03, 0, 0.6], [0.28, -0.02, 1.98], 0.012, '#e8e2d0')
      kite(k, 0.3, -0.03, 2.0, 0.56, c, CREAM)
      rope(k, [0.3, -0.02, 1.7], [0.36, 0.02, 1.22], -0.02, 0.014, CREAM, 4, (x, y, z, i) =>
        k.put('box', x, y, z, 0.13, 0.012, 0.05, [RED, GOLD, '#2f7ab0'][i % 3]!, moving(SMOOTH, 'sway')),
      )
      someone(k, -0.14, -0.1, 0, SHIRT[3]!, 0.4, true, '#3a4a6a', '#b8804e', 0.72)
      k.put('cobble', 0, 0, -0.1, 0.2, 0.17, 0.16, STONE[0]!, ROCK(0.6))
    },
    { most: 5 },
  ),
  thing('Rain jars', 'flat', 0.36, 0.44, 2, (k) => {
    for (const [x, y, s, c] of [
      [-0.14, 0.04, 0.38, '#8a5236'],
      [0.16, -0.06, 0.3, '#5f5a44'],
      [0.12, 0.2, 0.26, '#9a6242'],
    ] satisfies Array<[number, number, number, string]>) {
      k.put('pot', x, y, -0.06, s, s, s * 1.05 + 0.03, c, [0, 0, 0.35, 0])
    }
    k.put('tube', -0.14, 0.04, 0.355, 0.2, 0.2, 0.012, '#4a8a7a', POND())
    hat(k, 0.16, -0.06, 0.27, 0.24)
    cane(k, [-0.2, 0, 0.36], [0, -0.14, 0.42], 0.02)
  }),
  thing(
    'Water on stilts',
    'flat',
    0.72,
    0.78,
    1.6,
    (k) => {
      for (const [x, h] of [
        [-0.6, 0.72],
        [-0.12, 0.58],
        [0.36, 0.44],
      ] as const) {
        for (const s of [-1, 1]) {
          cane(k, [x + s * 0.09, s * 0.05, -0.2], [x - s * 0.05, -s * 0.03, h + 0.06], 0.035)
        }
      }
      k.bar('cyl', [-0.68, 0, 0.73], [0.56, 0, 0.36], 0.095, GREEN, BAMBOO(0.3))
        .bar('box', [-0.66, 0, 0.765], [0.56, 0, 0.4], 0.05, '#8fc4c8', [0, 0, 0.08, 0])
        .put('cyl', 0.565, 0, 0.12, 0.016, 0.016, 0.25, '#cfe8ee', [0, 0, 0.1, 0])
        .put('stub', 0.57, 0, -0.1, 0.24, 0.24, 0.24, WOOD[0]!, UPRIGHT(0.6))
        .put('tube', 0.57, 0, 0.115, 0.19, 0.19, 0.012, '#4a8a7a', POND())
    },
    { most: 6 },
  ),
  thing(
    'Noodle kitchen on two wheels',
    'flat',
    0.5,
    0.96,
    1.5,
    (k) => {
      k.put('box', 0, 0, 0.2, 0.7, 0.36, 0.24, RED, UPRIGHT(0.2)).put(
        'box',
        0,
        0,
        0.44,
        0.76,
        0.42,
        0.03,
        WOOD[2]!,
        BOARDS(0.2),
      )
      for (const s of [-1, 1]) {
        k.put('wheel', -0.12, s * 0.2 + 0.02, 0.16, 0.36, 0.36, 0.04, WOOD[1]!, TIMBER(0.4), FRONT)
      }
      k.put('box', 0.28, 0, -0.1, 0.04, 0.3, 0.3, WOOD[1]!)
      corners(0.66, 0.34, (x, y) => cane(k, [x, y, 0.45], [x, y, 0.84], 0.025))
      k.put('hood', 0, 0, 0.8, 0.86, 0.54, 0.16, STRAWS[0]!, REED(0.3))
        .put('stub', -0.16, 0, 0.47, 0.17, 0.17, 0.13, '#a8acb0', METAL)
        .fume(-0.16, 0, 0.62, 0.2)
      for (const x of [0.04, 0.15, 0.26]) {
        k.put('dome', x, -0.1, 0.53, 0.09, 0.09, -0.12, CREAM)
      }
      paper(k, -0.36, -0.24, 0.7, 0.12)
      paper(k, 0.36, -0.24, 0.7, 0.12, LANTERN[1])
      for (const x of [-0.2, 0.1]) {
        k.put('cyl', x, -0.36, -0.06, 0.12, 0.12, 0.2, GOLD, WEAVE(0))
      }
    },
    { most: 3, shine: [[0, -0.3, 0.3, 0.9]] },
  ),
  thing(
    'Gong',
    'flat',
    0.45,
    0.86,
    1,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.28, 0, -0.2, 0.06, 0.08, 0.96, RED, SMOOTH).put(
          'box',
          s * 0.28,
          0,
          -0.03,
          0.08,
          0.32,
          0.07,
          RED,
          SMOOTH,
        )
      }
      swoop(k, 0, 0, 0.72, 0.8, 0.24, 0.14, '#c8742c')
      k.put('tube', 0, 0.02, 0.42, 0.44, 0.44, 0.04, GOLD, moving(COPPER(0.15), 'sway'), FRONT).put(
        'dome',
        0,
        -0.02,
        0.42,
        0.14,
        0.14,
        0.1,
        GOLD,
        COPPER(0),
        FRONT,
      )
      for (const s of [-0.12, 0.12]) {
        k.put('box', s, 0, 0.58, 0.012, 0.012, 0.15, BLACK)
      }
      k.bar('cyl', [0.36, -0.1, -0.05], [0.33, -0.05, 0.3], 0.025, WOOD[1]!).put(
        'ball',
        0.33,
        -0.05,
        0.32,
        0.09,
        0.09,
        0.09,
        CREAM,
      )
    },
    { most: 3 },
  ),
  thing('Baskets of the harvest', 'flat', 0.44, 0.32, 2, (k) => {
    for (const [x, y, s, c] of [
      [-0.2, 0.06, 0.3, RIPE],
      [0.12, 0.12, 0.26, '#e8862c'],
      [0.02, -0.18, 0.24, '#7fae3e'],
      [0.3, -0.1, 0.22, '#c8342c'],
    ] satisfies Array<[number, number, number, string]>) {
      k.put('stub', x, y, s * 0.62 - 0.04, s, s, -s * 0.66 - 0.05, MAT, WEAVE(0.2)).put(
        'lumps',
        x,
        y,
        s * 0.42,
        s * 0.86,
        s * 0.86,
        s * 0.36,
        c,
      )
    }
    for (let i = 0; i < 3; i++) {
      k.put('banana', -0.34 + i * 0.03, -0.24, 0.02 + i * 0.02, 0.2, 0.2, 0.1, '#e8c83a', MATTE, i)
    }
    cane(k, [-0.4, 0.2, 0.0], [0.36, 0.28, 0.3], 0.03)
  }),
  thing(
    'Duck crossing',
    'flat',
    0.34,
    0.74,
    1,
    (k) => {
      cane(k, [0.16, 0.05, -0.3], [0.16, 0.05, 0.6], 0.04)
      board(k, 0.16, 0.02, 0.42, 0.32, 0.22, '#f0c83a', BLACK, 0, BOARDS(0))
      for (let i = 0; i < 5; i++) {
        const [x, s] = [-0.26 + i * 0.12, i === 4 ? 1.3 : 0.7]
        const c = i === 4 ? '#f7f2e6' : '#f2d24a'
        k.put('ball', x, -0.14, 0.05 * s, 0.13 * s, 0.09 * s, 0.09 * s, c)
          .put('ball', x + 0.045 * s, -0.14, 0.12 * s, 0.065 * s, 0.06 * s, 0.065 * s, c)
          .put('cone', x + 0.07 * s, -0.14, 0.115 * s, 0.026 * s, 0.026 * s, 0.045 * s, '#e8862c', MATTE, ALONG)
      }
    },
    { most: 3 },
  ),
]

/** What is under a house on legs: whatever there is no room for upstairs. */
const under = (k: Kit, w: number, i: number) => {
  if (i % 3 === 0) {
    k.put('stub', -w * 0.24, 0.08, 0.2, 0.24, 0.24, -0.26, MAT, WEAVE(0.2))
    crate(k, w * 0.14, 0.14, -0.04, 0.2, WOOD[2], 0.3)
  } else if (i % 3 === 1) {
    buffalo(k, -0.02, 0.1, -0.02, 0.2, 0.7)
  } else {
    for (let j = 0; j < 3; j++) {
      k.put(
        'ball',
        -w * 0.2 + j * 0.16,
        0.02 + (j % 2) * 0.12,
        0.05,
        0.13,
        0.1,
        0.12,
        j !== 0 ? '#c8742c' : '#f4efe2',
      ).put(
        'ball',
        -w * 0.2 + j * 0.16 + 0.06,
        0.02 + (j % 2) * 0.12,
        0.13,
        0.06,
        0.055,
        0.07,
        j !== 0 ? '#a8502c' : '#f4efe2',
      )
    }
  }
}

const houses = [
  lot(
    'Stilt house',
    1.35,
    1.25,
    1.6,
    5,
    (k, rng) => {
      const c = rng.pick(STRAWS)
      const w = rng.pick([MAT, '#a88a58', WOOD[2]!])
      stilts(k, 0, 0.08, 0.96, 0.74, 0.5, 3)
      under(k, 0.9, rng.int(0, 2))
      k.put('house', 0, 0.2, 0.52, 0.94, 0.54, 0.4, w, face(0, 8, 0.4, 0.32, 0.7))
      k.put('box', 0, -0.065, 0.52, 0.5, 0.02, 0.12, MAT, WEAVE(0.1))
      gable(k, 0, 0.19, 0.9, 1.0, 0.58, 0.54, c, REED(0.6), MAT, WEAVE(0.2), 0, 0.12)
      for (const s of [-1, 1]) {
        cane(k, [s * 0.6, 0.11, 1.38], [s * 0.6, 0.29, 1.56], 0.03).bar(
          'cyl',
          [s * 0.6, 0.27, 1.38],
          [s * 0.6, 0.09, 1.56],
          0.03,
          CANE[0]!,
          BAMBOO(0.4),
        )
      }
      for (let i = 0; i < 6; i++) {
        k.put('box', -0.5 + i * 0.2, -0.36, 0.52, 0.025, 0.025, 0.15, CANE[1]!)
      }
      cane(k, [-0.52, -0.36, 0.67], [0.24, -0.36, 0.67], 0.03)
      ladder(k, 0.4, -0.36, 0.52)
      k.put('box', 0.24, -0.075, 0.53, 0.19, 0.03, 0.31, WOOD[1]!, UPRIGHT(0.2)).put(
        'box',
        0.24,
        -0.085,
        0.54,
        0.13,
        0.03,
        0.27,
        '#ffc870',
        LIT,
      )
      for (const x of [-0.32, -0.06]) {
        pane(k, x, -0.085, 0.62, 0.15, 0.14, WOOD[1])
      }
      paper(k, -0.4, -0.4, 0.8, 0.1, rng.pick(LANTERN))
    },
    { shine: [[-0.4, -0.5, 0.5, 0.6]] },
  ),
  lot('Mushroom house', 1.15, 1.1, 1.36, 5, (k, rng) => {
    k.put('box', 0, 0.04, -0.5, 1.02, 0.92, 0.55, STONE[1]!, RUBBLE(0.7))
      .put('box', 0, 0.06, 0.05, 0.84, 0.7, 0.5, rng.pick(['#b08a58', '#a87e50', '#bc9868']), EARTH(1))
      .put('box', 0, 0.06, 0.5, 0.92, 0.78, 0.05, WOOD[1]!, BOARDS(0.4))
      .put('loaf', 0, 0.05, 0.5, 1.22, 1.08, 0.8, rng.pick(STRAWS), REED(0.75))
    door(k, -0.14, -0.29, 0.05, RED, 0.18, 0.33)
    pane(k, 0.2, -0.29, 0.22, 0.15, 0.15, WOOD[1])
    pane(k, -0.42, 0.06, 0.24, 0.15, 0.14, WOOD[1], -1)
    for (let i = 0; i < 5; i++) {
      k.put('cone', 0.06 + i * 0.08, -0.31, 0.5, 0.055, 0.055, -0.15, i % 2 !== 0 ? '#d8842c' : '#e8b83a', MATTE)
    }
    steps(k, -0.14, -0.38, 0.05, 1, 0.26, STONE[0]!, ROCK(0.5))
    hat(k, 0.36, -0.36, 0.06, 0.2, turned(0, 0.9))
  }),
  lot('Rice barn', 1.0, 1.05, 1.86, 3, (k, rng) => {
    stilts(k, 0, 0.04, 0.5, 0.54, 0.6, 2, 0.085)
    corners(0.5, 0.54, (x, y) => k.put('tube', x, y + 0.04, 0.44, 0.22, 0.22, 0.03, WOOD[2]!, SMOOTH))
    k.put('taper', 0, 0.04, 1.0, 0.74, 0.74, -0.36, MAT, WEAVE(0.3))
      .put('bonnet', 0, 0.04, 0.88, 0.94, 0.98, 0.94, rng.pick(STRAWS), ridged(REED(0.7)), Math.PI / 2)
      .put('box', 0, -0.41, 0.94, 0.6, 0.03, 0.34, RED, UPRIGHT(0.3))
      .put('box', 0, -0.43, 1.02, 0.2, 0.03, 0.2, '#33261c', SMOOTH)
      .put('tri', 0, -0.43, 1.42, 0.26, 0.22, 0.03, GOLD, SMOOTH, turned(0, Math.PI / 2))
    ladder(k, 0, -0.4, 0.9, 0.14)
    k.put('stub', -0.06, 0.06, 0.24, 0.26, 0.26, -0.3, MAT, WEAVE(0.2))
    sheaves(k, 0.04, -0.34, 0.58, 0.5)
  }),
  lot(
    'Longhouse with a boat roof',
    2.1,
    1.1,
    2.0,
    1.6,
    (k) => {
      stilts(k, 0, 0.1, 1.24, 0.56, 0.5, 5, 0.08)
      under(k, 1, 1)
      k.put('house', 0, 0.14, 0.52, 1.24, 0.5, 0.42, RED, face(0, 8, 0.42, 0.26, 0.8))
      for (let i = 0; i < 5; i++) {
        k.put('box', -0.5 + i * 0.25, -0.12, 0.54, 0.09, 0.02, 0.1, [GOLD, CREAM, BLACK][i % 3]!, SMOOTH)
      }
      swoop(k, 0, 0.12, 0.88, 1.84, 0.86, 0.9, STRAWS[1]!, 0, ridged(REED(0.6)))
      for (const s of [-1, 1]) {
        k.bar('cyl', [s * 0.76, 0.12, -0.2], [s * 0.76, 0.12, 1.4], 0.06, WOOD[1]!, [0, 0, 24.8, 2.4])
        for (let i = 0; i < 4; i++) {
          k.bar(
            'cone',
            [s * 0.74, 0.12, 0.66 + i * 0.16],
            [s * 0.9, -0.02, 0.76 + i * 0.16],
            0.05,
            CREAM,
            [0, 0, 0.4, 0],
          )
        }
      }
      k.put('box', 0, -0.26, 0.5, 1.3, 0.24, 0.04, WOOD[0]!, BOARDS(0.4))
      ladder(k, 0.16, -0.36, 0.52, 0.18)
      for (const x of [-0.46, 0.5]) {
        paper(k, x, -0.36, 0.82, 0.11, LANTERN[x > 0 ? 1 : 0])
      }
    },
    { most: 4, shine: [[0, -0.6, 0.4, 0.8]] },
  ),
  lot('Bamboo cottage', 1.05, 1.0, 1.24, 4, (k, rng) => {
    stilts(k, 0, 0.06, 0.74, 0.6, 0.2, 2, 0.07)
    k.put('box', 0, 0.12, 0.22, 0.78, 0.5, 0.42, CANE[1]!, BAMBOO(0.5))
      .put('box', 0, 0.12, 0.62, 0.84, 0.56, 0.04, WOOD[0]!, BOARDS(0.2))
      .put('hip', 0, 0.08, 0.6, 1.14, 0.98, 0.6, rng.pick(STRAWS), REED(0.6))
    door(k, -0.16, -0.14, 0.22, WOOD[0]!, 0.17, 0.32)
    k.put('box', 0.18, -0.15, 0.32, 0.22, 0.03, 0.18, '#f4bd62', LIT).put(
      'wedge',
      0.18,
      -0.2,
      0.5,
      0.26,
      0.14,
      0.07,
      MAT,
      WEAVE(0),
    )
    for (const x of [0.12, 0.18, 0.24]) {
      k.put('box', x, -0.17, 0.32, 0.018, 0.02, 0.18, CANE[1]!)
    }
    steps(k, -0.16, -0.34, 0.2, 2, 0.24, WOOD[2]!, BOARDS(0.3))
    k.put('pot', 0.36, -0.34, -0.03, 0.2, 0.2, 0.21, '#8a5236', [0, 0, 0.35, 0]).put(
      'banana',
      -0.4,
      -0.3,
      -0.05,
      0.4,
      0.4,
      0.54,
      '#7fae3e',
    )
  }),
  lot(
    'Tea house over the water',
    1.35,
    1.3,
    1.7,
    1,
    (k) => {
      k.put('cobble', 0, 0.02, -0.5, 1.34, 1.28, 0.55, MUD, EARTH(0.4)).put(
        'tube',
        0,
        0,
        0.0,
        1.16,
        1.12,
        0.06,
        '#3f7a6a',
        POND(),
      )
      stilts(k, 0, 0.08, 0.7, 0.6, 0.26, 2, 0.08)
      corners(0.66, 0.56, (x, y) => k.put('cyl', x, y + 0.08, 0.28, 0.06, 0.06, 0.5, RED, SMOOTH))
      k.put('box', 0, 0.3, 0.28, 0.7, 0.05, 0.46, CREAM, LIME(0))
        .put('box', 0, 0.2, 0.3, 0.34, 0.24, 0.12, WOOD[2]!, BOARDS(0))
        .put('hip', 0, 0.08, 0.76, 1.16, 1.04, 0.36, '#8a4a34', SHAKES(0.5))
        .put('box', 0, 0.08, 0.96, 0.4, 0.34, 0.16, RED, UPRIGHT(0))
        .put('eaves', 0, 0.08, 1.1, 0.8, 0.72, 0.36, '#8a4a34', SHAKES(0.4))
        .put('ball', 0, 0.08, 1.5, 0.1, 0.1, 0.16, GOLD, COPPER(0))
      for (const x of [-0.42, 0.42]) {
        paper(k, x, -0.3, 0.62, 0.13, LANTERN[x > 0 ? 1 : 0])
      }
      k.put('box', 0, -0.46, 0.2, 0.26, 0.5, 0.04, WOOD[0]!, BOARDS(0.4))
      for (const x of [-0.36, 0.34]) {
        k.put('cap', x, -0.44, 0.02, 0.2, 0.2, 0.045, '#5f9a4a', MATTE, x).put(
          'posy',
          x,
          -0.44,
          0.05,
          0.1,
          0.1,
          0.08,
          '#f0a0b8',
        )
      }
      someone(k, -0.12, 0.02, 0.3, SHIRT[1]!, 0.5)
      k.put('pot', 0.06, 0.18, 0.42, 0.12, 0.12, 0.1, '#33302c', [0, 0, 0.3, 0.3]).fume(0.06, 0.18, 0.56, 0.16)
    },
    { most: 1, shine: [[0, -0.5, 0.3, 1.1]] },
  ),
  lot(
    'Noodle shop',
    1.45,
    1.15,
    1.6,
    1,
    (k) => {
      k.put('box', 0, 0, -0.5, 1.34, 1.04, 0.56, STONE[1]!, RUBBLE(0.5)).put(
        'box',
        0,
        0.16,
        0.06,
        1.12,
        0.62,
        0.5,
        CREAM,
        LIME(0.4),
      )
      gable(k, 0, 0.16, 0.55, 1.12, 0.62, 0.36, '#8a4a34', SHAKES(0.5), CREAM, LIME(0.2), 0, 0.12)
      k.put('box', 0.1, -0.16, 0.2, 0.74, 0.03, 0.26, '#ffc060', [1.9, 0, 11.1, 0])
      for (let i = 0; i < 5; i++) {
        k.put(
          'box',
          -0.2 + i * 0.15,
          -0.19,
          0.34,
          0.13,
          0.015,
          0.14,
          i % 2 !== 0 ? RED : '#8a241e',
          moving(SMOOTH, 'sway'),
        )
      }
      door(k, -0.42, -0.155, 0.06, RED, 0.18, 0.34)
      // The sign is to scale. The noodles come by the meter, deburred.
      k.put('dome', 0, -0.12, 0.98, 0.62, 0.62, -0.62, CREAM, [0, 0, 0.3, 0])
        .put('ring', 0, -0.12, 0.96, 0.64, 0.64, 0.05, RED)
        .put('lumps', 0, -0.12, 0.92, 0.5, 0.5, 0.17, '#f0cf7a')
      for (const s of [-0.05, 0.05]) {
        k.bar('cyl', [0.02 + s, -0.14, 0.98], [0.3 + s, 0, 1.52], 0.03, '#6a2a20')
      }
      k.fume(-0.1, -0.12, 1.14, 0.26)
      for (const x of [-0.6, 0.6]) {
        for (let i = 0; i < 2; i++) {
          paper(k, x, -0.34, 0.66 - i * 0.2, 0.13, LANTERN[i])
        }
      }
      for (const x of [-0.6, 0.6]) {
        cane(k, [x, -0.34, -0.1], [x, -0.34, 0.8], 0.04)
      }
      for (const [x, y] of [
        [0, -0.4],
        [0.3, -0.4],
      ] as const) {
        k.put('cyl', x, y, 0.05, 0.13, 0.13, 0.12, WOOD[2]!, BOARDS(0))
      }
      someone(k, 0.3, -0.38, 0.1, SHIRT[0]!, 3.1)
    },
    { most: 1, shine: [[0, -0.5, 0.4, 1.3]] },
  ),
  lot(
    'Rice mill',
    2.04,
    1.4,
    1.3,
    1,
    (k) => {
      k.put('box', -0.2, 0.06, -0.5, 1.12, 1.04, 0.58, STONE[1]!, RUBBLE(0.7)).put(
        'house',
        -0.2,
        0.14,
        0.08,
        0.9,
        0.7,
        0.5,
        CREAM,
        face(0, 8, 0.5, 0.34, 0.7),
      )
      gable(k, -0.2, 0.14, 0.57, 0.9, 0.7, 0.5, STRAWS[1]!, REED(0.7), MAT, WEAVE(0.2), 0, 0.12)
      k.put('mill', 0.6, 0.34, 0.52, 1.02, 1.02, 0.26, WOOD[1]!, moving(TIMBER(0.6), 'wheel'), FRONT)
        .bar('cyl', [0.6, 0.38, 0.52], [0.6, -0.02, 0.52], 0.08, WOOD[1]!)
        .put('box', 0.6, 0.2, -0.46, 0.5, 1.0, 0.44, STONE[0]!, RUBBLE(0.8))
        .put('box', 0.6, 0.2, -0.03, 0.38, 0.96, 0.025, '#3f7a6a', POND())
      cane(k, [0.98, 0.5, 1.06], [0.62, 0.22, 1.04], 0.09, GREEN)
      cane(k, [0.9, 0.46, -0.2], [0.9, 0.46, 1.04], 0.05)
      for (const s of [-0.1, 0.42]) {
        k.put('box', 0.6, s, -0.1, 0.09, 0.05, 0.6, WOOD[1]!, UPRIGHT(0.4))
      }
      door(k, -0.36, -0.215, 0.08, RED, 0.19, 0.34)
      board(k, -0.2, -0.24, 0.5, 0.62, 0.14, WOOD[1]!, GOLD, 0, BOARDS(0))
      for (const [x, y, z] of [
        [-0.58, -0.36, 0.06],
        [-0.4, -0.38, 0.06],
        [-0.5, -0.36, 0.2],
      ] as const) {
        k.put('cobble', x, y, z, 0.2, 0.15, 0.16, '#e6dcc2', WEAVE(0))
      }
    },
    { most: 2, shine: [[-0.3, -0.5, 0.3, 0.8]] },
  ),
  lot(
    'Terrace shrine',
    1.3,
    1.35,
    2.3,
    1,
    (k) => {
      for (const [w, z] of [
        [1.24, 0.12],
        [1.0, 0.26],
      ] as const) {
        k.put('box', 0, 0.04, -0.5, w, w, z + 0.5, STONE[2]!, ASHLAR(0.7))
      }
      corners(0.66, 0.6, (x, y) =>
        k
          .put('cyl', x, y + 0.08, 0.26, 0.075, 0.075, 0.52, RED, SMOOTH)
          .put('cyl', x, y + 0.08, 0.7, 0.12, 0.12, 0.05, GOLD, [0, 0, 0.4, 0.5]),
      )
      k.put('box', 0, 0.16, 0.26, 0.56, 0.4, 0.5, CREAM, LIME(0)).put(
        'box',
        0,
        -0.05,
        0.26,
        0.22,
        0.03,
        0.36,
        '#ffc860',
        lamp(2.4, 0.12),
      )
      swoop(k, 0, 0.08, 0.74, 1.2, 1.06, 0.36, '#b8642c')
      swoop(k, 0, 0.08, 1.02, 0.9, 0.78, 0.42, '#c8742c')
      swoop(k, 0, 0.08, 1.34, 0.6, 0.5, 0.42, '#b8642c')
      k.put('cone', 0, 0.08, 1.66, 0.16, 0.16, 0.6, GOLD, COPPER(0))
      steps(k, 0, -0.46, 0.26, 3, 0.36, STONE[0]!, ASHLAR(0.4))
      for (const s of [-1, 1]) {
        k.put('pot', s * 0.4, -0.44, 0.12, 0.15, 0.15, 0.15, GOLD, COPPER(0.1))
          .put('posy', s * 0.4, -0.44, 0.22, 0.2, 0.2, 0.17, '#f0a02c')
          .put('lumps', s * 0.4, -0.44, 0.22, 0.18, 0.18, 0.14, '#5f8a3a')
      }
    },
    { most: 1, shine: [[0, -0.6, 0.3, 1.1]] },
  ),
  lot(
    'Village school on stilts',
    1.6,
    1.15,
    1.5,
    1,
    (k) => {
      stilts(k, 0, 0.12, 1.2, 0.6, 0.42, 4)
      k.put('box', 0, 0.2, 0.44, 1.2, 0.5, 0.2, '#3f7a9a', UPRIGHT(0.2)).put(
        'box',
        0,
        0.42,
        0.64,
        1.2,
        0.04,
        0.24,
        '#3f7a9a',
        UPRIGHT(0.2),
      )
      for (let i = 0; i < 6; i++) {
        k.put('cyl', -0.58 + i * 0.232, -0.04, 0.44, 0.045, 0.045, 0.46, CREAM, MATTE)
      }
      gable(k, 0, 0.18, 0.88, 1.24, 0.6, 0.38, STRAWS[2]!, REED(0.5), '#3f7a9a', UPRIGHT(0.2), 0, 0.12)
      for (let i = 0; i < 4; i++) {
        someone(
          k,
          -0.4 + i * 0.26,
          0.14,
          0.45,
          [SHIRT[3], CREAM, SHIRT[1], CREAM][i]!,
          (i % 2) * 0.6 - 0.3,
          i === 2,
          '#2f4a6a',
          '#b8804e',
          0.8,
        )
      }
      k.put('box', 0.3, 0.39, 0.66, 0.4, 0.02, 0.2, '#2f4a3a', SMOOTH)
      ladder(k, -0.46, -0.24, 0.44, 0.26)
      cane(k, [0.66, -0.34, -0.3], [0.66, -0.34, 1.2], 0.035)
      k.put('box', 0.55, -0.34, 1.02, 0.2, 0.012, 0.14, RED, moving(SMOOTH, 'sway'))
      k.put('dome', 0.36, -0.2, 0.7, 0.1, 0.1, 0.16, GOLD, COPPER(0))
      for (let i = 0; i < 6; i++) {
        k.put('box', -0.1 + i * 0.08, -0.36, 0.0, 0.05, 0.1, 0.03, [RED, GOLD, '#3f7a9a'][i % 3]!, SMOOTH)
      }
    },
    { most: 1 },
  ),
  lot(
    "Hatmaker's shop",
    1.1,
    1.05,
    1.6,
    1,
    (k) => {
      // One size fits all. It has been checked.
      k.put('box', 0, 0, -0.5, 1.0, 0.94, 0.55, STONE[1]!, RUBBLE(0.6))
        .put('tube', 0, 0.06, 0.05, 0.7, 0.7, 0.5, CANE[0]!, BAMBOO(0.3))
        .put('tube', 0, 0.06, 0.05, 0.72, 0.72, 0.08, WOOD[1]!, BOARDS(0.3))
        .put('cone', 0, 0.04, 0.46, 1.3, 1.3, 0.72, '#d8bd7e', WEAVE(0.2))
        .put('ring', 0, 0.04, 0.45, 1.3, 1.3, 0.04, CANE[1]!)
        .put('ball', 0, 0.04, 1.17, 0.08, 0.08, 0.08, RED)
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.4, -0.2, 0.52], [s * 0.3, -0.38, 0.1], 0.03, RED, SMOOTH)
      }
      door(k, -0.1, -0.29, 0.05, RED, 0.18, 0.33)
      k.put('box', 0.18, -0.24, 0.2, 0.2, 0.05, 0.18, '#f4bd62', LIT, 0.46)
      for (let i = 0; i < 5; i++) {
        hat(k, 0.38, -0.34, 0.05 + i * 0.03, 0.2)
      }
      board(k, -0.1, -0.37, 0.42, 0.36, 0.1, CREAM, RED, 0, BOARDS(0))
    },
    { most: 2 },
  ),
  lot(
    'Kite loft',
    1.05,
    1.0,
    1.95,
    1,
    (k) => {
      stilts(k, 0, 0.06, 0.7, 0.62, 0.4, 2, 0.08)
      k.put('house', 0, 0.08, 0.42, 0.74, 0.62, 0.84, WOOD[2]!, face(0, 8, 0.42, 0.34, 0.8))
      gable(k, 0, 0.08, 1.24, 0.62, 0.74, 0.44, STRAWS[0]!, REED(0.5), MAT, WEAVE(0.1), Math.PI / 2, 0.12)
      k.put('box', 0, -0.3, 0.8, 0.8, 0.2, 0.03, WOOD[0]!, BOARDS(0.3))
      ladder(k, 0.24, -0.27, 0.42, 0.2)
      for (const [x, z, c, s] of [
        [-0.24, 1.02, RED, 0.3],
        [0.2, 1.1, '#2f7ab0', 0.24],
      ] satisfies Array<[number, number, string, number]>) {
        kite(k, x, -0.42, z, s, c, CREAM)
      }
      kite(k, 0, -0.44, 1.62, 0.44, GOLD, RED)
      k.bar('cyl', [0, -0.28, 1.6], [0, -0.46, 1.62], 0.025, WOOD[0]!)
    },
    { most: 1 },
  ),
  lot(
    'Terrace row',
    2.1,
    1.1,
    1.3,
    2,
    (k) => {
      k.put('box', 0, 0.02, -0.5, 2.04, 1.0, 0.56, STONE[1]!, RUBBLE(0.8))
      for (const [i, c] of ['#b08a58', CREAM, '#a87e50'].entries()) {
        const x = (i - 1) * 0.66
        const h = 0.44 + (i % 2) * 0.12
        k.put('box', x, 0.14, 0.06, 0.6, 0.58, h, c, i % 2 !== 0 ? LIME(0.5) : EARTH(1)).put(
          'loaf',
          x,
          0.12,
          h + 0.02,
          0.82,
          0.86,
          0.6,
          STRAWS[i]!,
          REED(0.7),
        )
        door(k, x - 0.12, -0.155, 0.06, [RED, '#3f7a9a', WOOD[0]][i]!, 0.16, 0.31)
        pane(k, x + 0.14, -0.155, 0.22, 0.13, 0.14, WOOD[1])
      }
      paper(k, -0.33, -0.26, 0.5, 0.11)
      paper(k, 0.33, -0.26, 0.5, 0.11, LANTERN[1])
      for (const x of [-0.33, 0.33]) {
        k.bar('box', [x, -0.12, 0.6], [x, -0.28, 0.6], 0.02, WOOD[1]!)
      }
      k.put('pot', 0.86, -0.34, 0.03, 0.2, 0.2, 0.2, '#8a5236', [0, 0, 0.35, 0])
      sheaves(k, -0.62, -0.3, 0.5, 0.4)
    },
    { most: 3 },
  ),
]

const wonders = [
  thing(
    'The Three Great Wheels',
    'flat',
    2.6,
    2.5,
    1,
    (k) => {
      // They lift the river into the fields, one cup at a time. No motor, no manual, no days off.
      k.put('box', 0, 0.1, -0.6, 4.9, 1.5, 0.62, STONE[0]!, RUBBLE(0.8)).put(
        'box',
        0,
        0.1,
        0.0,
        4.6,
        1.16,
        0.045,
        '#4a8272',
        POND(),
      )
      for (const s of [-1, 1]) {
        k.put('box', 0, 0.1 + s * 0.68, 0, 4.9, 0.2, 0.12, STONE[2]!, ASHLAR(0.8))
      }
      for (const [x, d] of [
        [-1.5, 2.1],
        [0.2, 2.6],
        [1.72, 1.8],
      ] as const) {
        const z = d / 2 - 0.14
        k.put('mill', x, 0.34, z, d, d, 0.42, WOOD[2]!, moving(TIMBER(0.6), 'wheel'), FRONT)
        for (const y of [-0.2, 0.44]) {
          for (const s of [-1, 1]) {
            k.bar('cyl', [x + s * d * 0.3, y, -0.2], [x - s * 0.06, y, z + 0.1], 0.085, WOOD[1]!, [0, 0, 24.8, 2.5])
          }
        }
        k.bar('cyl', [x, -0.26, z], [x, 0.5, z], 0.12, WOOD[1]!, UPRIGHT(0.4))
        cane(k, [x - 0.36, 0.62, d - 0.34], [x + 0.5, 0.66, d - 0.42], 0.11, GREEN)
        for (const u of [-0.3, 0.4]) {
          cane(k, [x + u, 0.72, -0.2], [x + u, 0.64, d - 0.36], 0.05)
        }
      }
      k.bar('cyl', [-2.1, 0.8, 1.74], [2.3, 0.8, 1.2], 0.13, GREEN, BAMBOO(0.3)).bar(
        'box',
        [-2.1, 0.8, 1.8],
        [2.3, 0.8, 1.26],
        0.06,
        '#8fc4c8',
        [0, 0, 0.08, 0],
      )
      for (let i = 0; i < 5; i++) {
        const x = -2 + i
        for (const s of [-1, 1]) {
          cane(k, [x + s * 0.14, 0.8 + s * 0.08, -0.3], [x - s * 0.06, 0.8, 1.86 - i * 0.123], 0.05)
        }
      }
      k.put('cyl', 2.3, 0.8, 0.3, 0.03, 0.03, 0.9, '#cfe8ee', [0, 0, 0.1, 0]).put(
        'pot',
        2.3,
        0.8,
        -0.1,
        0.44,
        0.44,
        0.44,
        '#8a5236',
        [0, 0, 0.35, 0],
      )
      k.put('box', -0.65, -0.9, -0.3, 1.0, 0.5, 0.36, WOOD[0]!, BOARDS(0.4))
      planter(k, -1.7, -1.2, 0, SHIRT[0]!, 0.3)
      planter(k, 1.2, -1.24, 0, SHIRT[1]!, -0.4)
      someone(k, -0.6, -0.86, 0.06, CREAM, 2.8, true)
      shoots(k, -1.6, -1.5, 0, 1.2, 0.4)
      shoots(k, 1.3, -1.5, 0, 1.2, 0.4)
    },
    { most: 1, shine: [[-0.6, -1, 0.2, 0.9]] },
  ),
  thing(
    'Temple of the Even Pass',
    'flat',
    2.85,
    4.4,
    1,
    (k) => {
      // Seven terraces, all the same height. The monks check with a stick, and the stick is checked on Fridays.
      for (let i = 0; i < 5; i++) {
        const w = 4.1 - i * 0.62
        const z = i * 0.26
        k.put(
          'box',
          0,
          0.12,
          i !== 0 ? z - 0.02 : -0.6,
          w,
          w * 0.92,
          i !== 0 ? 0.28 : 0.86,
          STONE[(i + 1) % 3]!,
          ASHLAR(0.75),
        )
        if (i < 4) {
          k.put('box', 0, 0.12, z + 0.245, w - 0.16, w * 0.92 - 0.16, 0.03, '#4f8a72', POND())
          for (const s of [-1, 1]) {
            shoots(k, s * (w / 2 - 0.2), 0.12, z + 0.27, 0.17, w * 0.72, i % 2 !== 0 ? YOUNG : RIPE, 0.2)
            shoots(k, s * w * 0.29, 0.12 - w * 0.46 + 0.2, z + 0.27, w * 0.26, 0.17, i % 2 !== 0 ? YOUNG : RIPE, 0.2)
          }
        }
      }
      for (let i = 0; i < 12; i++) {
        k.put('box', 0, -1.98 + i * 0.105, -0.3, 0.6, 0.12, 0.38 + i * 0.105, STONE[2]!, ASHLAR(0.3))
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          k.put('box', s * 0.37, -1.86 + i * 0.31, 0.1 + i * 0.26, 0.12, 0.2, 0.26, STONE[1]!, ASHLAR(0.6)).put(
            'ball',
            s * 0.37,
            -1.86 + i * 0.31,
            0.42 + i * 0.26,
            0.12,
            0.12,
            0.12,
            GOLD,
            lamp(3, 0.1),
          )
        }
      }
      const Z = 1.3
      k.put('box', 0, 0.12, Z - 0.02, 1.34, 1.24, 0.1, STONE[2]!, ASHLAR(0.4))
      for (const x of [-0.5, -0.17, 0.17, 0.5]) {
        for (const y of [-0.4, 0.5]) {
          k.put('cyl', x, y + 0.08, Z + 0.06, 0.085, 0.085, 0.6, RED, SMOOTH).put(
            'cyl',
            x,
            y + 0.08,
            Z + 0.6,
            0.14,
            0.14,
            0.05,
            GOLD,
            [0, 0, 0.4, 0.5],
          )
        }
      }
      k.put('box', 0, 0.16, Z + 0.06, 0.9, 0.66, 0.56, CREAM, LIME(0)).put(
        'box',
        0,
        -0.18,
        Z + 0.06,
        0.26,
        0.03,
        0.42,
        '#ffc860',
        lamp(2.6, 0.15),
      )
      for (const s of [-1, 1]) {
        k.put('box', s * 0.3, -0.18, Z + 0.2, 0.15, 0.03, 0.2, '#f4bd62', LIT)
      }
      for (const [w, z, h] of [
        [1.9, 0.6, 0.5],
        [1.46, 1.02, 0.5],
        [1.04, 1.44, 0.5],
      ] as const) {
        swoop(k, 0, 0.12, Z + z, w, w * 0.9, h, w > 1.5 ? '#b8642c' : '#c8742c')
        swoop(k, 0, 0.12, Z + z + 0.02, w * 0.92, w * 0.6, h * 0.92, '#a8562c', Math.PI / 2)
        k.put('box', 0, 0.12, Z + z + 0.2, w * 0.42, w * 0.38, 0.3, RED, UPRIGHT(0.1))
      }
      k.put('cone', 0, 0.12, Z + 1.82, 0.3, 0.3, 1.1, GOLD, COPPER(0))
      for (const z of [1.98, 2.18, 2.36]) {
        k.put('ring', 0, 0.12, Z + z, 0.34 - (z - 1.98) * 0.4, 0.34 - (z - 1.98) * 0.4, 0.03, GOLD, COPPER(0))
      }
      for (const s of [-1, 1]) {
        k.put('box', s * 0.62, -2.06, -0.4, 0.26, 0.26, 1.1, STONE[1]!, ASHLAR(0.7))
        swoop(k, s * 0.62, -2.06, 0.7, 0.5, 0.4, 0.2, '#b8642c', Math.PI / 2)
        paper(k, s * 0.62, -2.26, 0.5, 0.17, LANTERN[0])
      }
      someone(k, 0.16, -1.7, 0.3, '#e8862c', 0.2, false, '#e8862c')
      someone(k, -0.1, -1.0, 0.95, '#e8862c', 3, false, '#e8862c')
      someone(k, -0.12, -0.5, 1.38, '#e8862c', -0.2, false, '#e8862c')
    },
    {
      most: 1,
      shine: [
        [0, -2.2, 0.2, 1.3],
        [0, -0.7, 1.4, 1.6],
        [1.2, -1.2, 0.5, 0.6],
        [-1.2, -1.2, 0.5, 0.6],
      ],
    },
  ),
  thing(
    'Floating market',
    'water',
    1.9,
    1.3,
    1,
    (k) => {
      // Everything must go, downstream if necessary.
      const load = ['#e8862c', '#7fae3e', '#c8342c', '#e8c83a', '#8a5aa8', '#f0ead8']
      const boat = (x: number, y: number, a: number, i: number) => {
        const [u, v] = [Math.cos(a), Math.sin(a)]
        const at = (f: number, l = 0): [number, number] => [x + u * f - v * l, y + v * f + u * l]
        k.put('hull', x, y, -0.09, 1.16, 0.36, 0.26, WOOD[i % 3]!, BOARDS(0.4), a)
        for (const [j, f] of [-0.1, 0.12, 0.32].entries()) {
          const [p, q] = at(f)
          k.put('stub', p, q, 0.13, 0.2, 0.2, -0.13, MAT, WEAVE(0)).put(
            'lumps',
            p,
            q,
            0.09,
            0.2,
            0.2,
            0.12,
            load[(i * 2 + j) % 6]!,
          )
        }
        const [p, q] = at(-0.34)
        someone(k, p, q, 0.0, SHIRT[i % 5]!, a - 1.57, i % 2 > 0, '#4a4640', '#b8804e', 0.92)
        hat(k, p, q, 0.3, 0.22)
        if (i % 2 !== 0) {
          const [r, t] = at(0.05)
          k.put('cyl', r, t, 0.05, 0.025, 0.025, 0.66, CANE[0]!).put(
            'cone',
            r,
            t,
            0.62,
            0.72,
            0.72,
            0.2,
            [RED, '#2f7ab0', GOLD][i % 3]!,
            [0, 0, 0.7, 0],
          )
        }
      }
      for (const [i, [x, y, a]] of (
        [
          [0, -0.5, 0.1],
          [-0.9, 0.35, 0.7],
          [0.86, 0.3, -0.5],
          [0.05, 0.7, 3.0],
          [-1.0, -0.66, -0.4],
          [1.05, -0.76, 0.5],
        ] satisfies Array<[number, number, number]>
      ).entries()) {
        boat(x, y, a, i)
      }
      for (const x of [-1.45, 1.45]) {
        cane(k, [x, 0.95, -0.9], [x, 0.95, 1.1], 0.06)
        cane(k, [x, -1.1, -0.9], [x, -1.1, 1.1], 0.06)
      }
      for (const y of [0.95, -1.1]) {
        rope(k, [-1.45, y, 1.08], [1.45, y, 1.08], 0.22, 0.012, BLACK, 9, (x, z, h, i) =>
          paper(k, x, z, h - 0.09, 0.13, LANTERN[i % 3]),
        )
      }
    },
    {
      most: 2,
      shine: [
        [0, 0, 0.1, 1.5],
        [-1.1, 0.5, 0.1, 0.8],
        [1.1, 0.5, 0.1, 0.8],
      ],
    },
  ),
  thing(
    'The Hundred Steps',
    'flat',
    2.5,
    2.5,
    1,
    (k) => {
      // Somebody's grandmother cut these by hand, with a constant stepdown.
      for (let i = 0; i < 6; i++) {
        const r = 2.35 - i * 0.36
        const [x, y, z] = [i * 0.03, 0.05 + i * 0.05, i * 0.22]
        k.put(
          'tube',
          x,
          y,
          i !== 0 ? z - 0.1 : -0.6,
          r * 2,
          r * 1.9,
          i !== 0 ? 0.28 : 0.78,
          i % 2 !== 0 ? MUD : '#8a6a48',
          EARTH(0.7),
        )
          .put('tube', x, y, z + 0.1, r * 2 - 0.1, r * 1.9 - 0.1, 0.09, i % 2 !== 0 ? '#7f9a3e' : '#6f8e3a', EARTH(1))
          .put(
            'tube',
            x,
            y,
            z + 0.12,
            r * 2 - 0.24,
            r * 1.9 - 0.24,
            0.075,
            ['#5f9a8c', '#4f8a72', '#6aa294'][i % 3]!,
            POND(),
          )
        const n = Math.round(r * 10)
        if (i < 5) {
          for (let j = 0; j < n; j++) {
            if ((j + i * 3) % 9 > 1) {
              const a = (j / n) * 6.283
              k.put(
                'tuft',
                x + Math.cos(a) * (r - 0.24),
                y + Math.sin(a) * (r - 0.24) * 0.95,
                z + 0.18,
                0.16,
                0.16,
                0.14,
                [YOUNG, RIPE, '#a4c04a'][i % 3]!,
                MATTE,
                j,
              )
            }
          }
        }
      }
      const Z = 1.32
      corners(0.44, 0.4, (x, y) => post(k, 0.18 + x, 0.3 + y, Z - 0.1, Z + 0.34, 0.06, WOOD[1]!, 'cyl', UPRIGHT(0.4)))
      k.put('box', 0.18, 0.3, Z + 0.3, 0.66, 0.6, 0.05, WOOD[0]!, BOARDS(0.3))
        .put('box', 0.18, 0.34, Z + 0.35, 0.5, 0.42, 0.3, MAT, WEAVE(0.2))
        .put('box', 0.18, 0.12, Z + 0.35, 0.14, 0.03, 0.24, '#ffc860', lamp(2.2, 0.08))
      gable(k, 0.18, 0.32, Z + 0.64, 0.56, 0.48, 0.38, STRAWS[0]!, REED(0.6), MAT, WEAVE(0.2), 0, 0.13)
      for (let i = 0; i < 18; i++) {
        const a = -1.9 + i * 0.05
        const r = 2.28 - i * 0.105
        k.put(
          'box',
          Math.cos(a) * r + i * 0.01,
          Math.sin(a) * r * 0.95 + 0.05 + i * 0.016,
          i * 0.073 - 0.12,
          0.3,
          0.17,
          0.24,
          STONE[i % 3]!,
          ROCK(0.5),
          a + 1.57,
        )
      }
      planter(k, 0.9, -1.72, 0.2, SHIRT[1]!, 0.5)
      planter(k, 1.3, -1.4, 0.2, SHIRT[0]!, 0.7)
      planter(k, 1.4, -0.7, 0.42, SHIRT[2]!, 1)
      planter(k, -1.3, -0.5, 0.42, SHIRT[3]!, -0.6)
      buffalo(k, -1.6, -1.1, 0.16, 0.5, 0.86)
      someone(k, -2.0, -1.28, 0.2, CREAM, 1.4)
      hat(k, -2.0, -1.28, 0.54, 0.2)
    },
    { most: 3, shine: [[0.2, -0.1, 1.6, 0.9]] },
  ),
  thing(
    'Kite that got away',
    'flat',
    1.95,
    4.8,
    1,
    (k) => {
      // A dragon, forty baskets long. Six people hold it. It used to be eight.
      const at = (t: number): [number, number, number] => [
        Math.sin(t * 5.2) * (0.5 + t * 0.7),
        0.3 + Math.cos(t * 4.1) * 0.5 - t * 0.3,
        1.2 + t * 2.9,
      ]
      for (let i = 0; i < 20; i++) {
        const [a, b] = [at(i / 20), at((i + 1) / 20)]
        const s = 0.26 + i * 0.013
        k.bar(
          'tube',
          a,
          [a[0] + (b[0] - a[0]) * 0.34, a[1] + (b[1] - a[1]) * 0.34, a[2] + (b[2] - a[2]) * 0.34],
          s,
          [RED, GOLD, '#2f7ab0', CREAM][i % 4]!,
          [0.7, 0.04, 0.7, 0],
        ).bar('cyl', a, b, 0.02, CANE[1]!)
        for (const q of [-1, 1]) {
          k.put(
            'box',
            a[0] + q * s * 0.75,
            a[1],
            a[2] + 0.02,
            s * 0.62,
            0.012,
            0.05,
            i % 2 !== 0 ? GOLD : RED,
            moving(SMOOTH, 'sway'),
          )
        }
      }
      const [x, y, z] = at(1)
      k.put('cobble', x, y - 0.1, z - 0.06, 0.62, 0.66, 0.5, RED, [0.7, 0.05, 0.6, 0])
        .put('cobble', x, y - 0.46, z - 0.04, 0.44, 0.4, 0.2, GOLD, [0.7, 0.05, 0.6, 0])
        .put('cobble', x, y - 0.42, z - 0.18, 0.36, 0.32, 0.1, RED, [0.7, 0.05, 0.6, 0])
      for (const q of [-1, 1]) {
        k.put('ball', x + q * 0.17, y - 0.4, z + 0.34, 0.2, 0.2, 0.22, '#fbf6e8', lamp(3, 0.2))
          .put('ball', x + q * 0.17, y - 0.5, z + 0.35, 0.09, 0.05, 0.11, BLACK)
          .bar('cone', [x + q * 0.16, y, z + 0.36], [x + q * 0.42, y + 0.34, z + 0.78], 0.1, GOLD, COPPER(0))
          .bar('cone', [x + q * 0.12, y - 0.62, z + 0.1], [x + q * 0.56, y - 0.8, z + 0.2], 0.035, CREAM, MATTE)
          .put('ball', x + q * 0.09, y - 0.65, z + 0.13, 0.08, 0.06, 0.07, RED)
      }
      for (let i = 0; i < 7; i++) {
        k.put('box', x - 0.16 + i * 0.053, y - 0.64, z - 0.1, 0.03, 0.02, 0.07, '#fbf6e8')
      }
      for (const a of [0.6, 1.2, 1.9, 2.5]) {
        k.bar(
          'cone',
          [x + Math.cos(a) * 0.24, y + 0.2, z + 0.2 + Math.sin(a) * 0.1],
          [x + Math.cos(a) * 0.56, y + 0.5, z + 0.3 + Math.sin(a) * 0.36],
          0.14,
          '#3f9a6a',
          MATTE,
        )
      }
      k.put('box', 0, 0, -0.5, 2.3, 1.7, 0.6, STONE[1]!, RUBBLE(0.7))
      for (const [i, [u, v, a]] of (
        [
          [-0.7, -0.5, 2.6],
          [0.1, -0.62, 3.1],
          [0.75, -0.4, 3.7],
          [-0.8, 0.2, 1.8],
          [0.8, 0.24, 4.4],
          [0.1, 0.62, 0],
        ] satisfies Array<[number, number, number]>
      ).entries()) {
        someone(k, u, v, 0.1, SHIRT[i % 5]!, a, true)
        const e = at(0.12 + i * 0.12)
        k.bar('box', [u, v, 0.5], e, 0.012, '#e8e2d0')
      }
      const [p, q, r] = at(0)
      k.bar('cyl', [0, 0.3, 0], [p, q, r], 0.06, CANE[0]!, BAMBOO(0.3))
      board(k, 0, -0.88, -0.16, 1.0, 0.2, WOOD[1]!, GOLD, 0, BOARDS(0))
    },
    {
      most: 1,
      shine: [
        [0, -0.8, 0.2, 1.0],
        [0.4, -0.6, 2.6, 0.8],
      ],
    },
  ),
  thing(
    'The Golden Buffalo',
    'flat',
    1.8,
    2.7,
    1,
    (k) => {
      // Employee of the month, every month since the plow came in.
      k.put('box', 0, 0, -0.5, 3.2, 1.9, 0.66, STONE[1]!, ASHLAR(0.7)).put(
        'box',
        0,
        0,
        0.16,
        2.8,
        1.5,
        0.3,
        STONE[2]!,
        ASHLAR(0.5),
      )
      buffalo(k, -0.05, 0.05, 0.58, 0, 3.5, GOLD, CREAM, [0, 0, 0.34, 0.85])
      k.put('ring', 1.0, 0.05, 1.62, 0.66, 0.66, 0.1, RED, SMOOTH, turned(0, 0, 1.1))
      around(9, 0.34, (a, b, _c, i) =>
        k.put('ball', 1.06 + b * 0.2, 0.05 + a, 1.5 + b * 0.9, 0.2, 0.2, 0.2, i % 2 !== 0 ? '#f0a02c' : '#f4efe2'),
      )
      for (const [x, y] of [
        [-1.44, -0.8],
        [1.44, -0.8],
        [-1.44, 0.8],
        [1.44, 0.8],
      ] as const) {
        k.put('box', x, y, 0.1, 0.26, 0.26, 0.4, STONE[2]!, ASHLAR(0.4))
          .put('pot', x, y, 0.5, 0.26, 0.26, 0.24, GOLD, COPPER(0.1))
          .put('cone', x, y, 0.7, 0.16, 0.16, 0.28, '#ff9a3a', lamp(5, 0.6))
      }
      board(k, 0, -0.77, 0.2, 1.2, 0.2, RED, GOLD, 0, BOARDS(0))
      for (let i = 0; i < 9; i++) {
        k.put('posy', -0.9 + i * 0.225, -0.86, 0.14, 0.24, 0.2, 0.17, i % 2 !== 0 ? '#f0a02c' : '#e85a7a').put(
          'lumps',
          -0.9 + i * 0.225,
          -0.86,
          0.14,
          0.22,
          0.18,
          0.12,
          '#5f8a3a',
        )
      }
      someone(k, -0.4, -1.2, 0, SHIRT[0]!, 3, true)
      someone(k, 0.1, -1.24, 0, SHIRT[1]!, 2.9)
      hat(k, 0.1, -1.24, 0.36, 0.2)
    },
    {
      most: 1,
      shine: [
        [-1.2, -1.1, 0.2, 1],
        [1.2, -1.1, 0.2, 1],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const BEAST = '#4a4542'
const beast = (x: number, s = 1) => [
  slab(x, 0, 0.13 * s, 0.34 * s, 0.15 * s, 0.3 * s, 0.12 * s, 0.16 * s, BEAST),
  orb(x + 0.1 * s, 0, 0.27 * s, 0.17 * s, 0.16 * s, 0.13 * s, BEAST),
  slab(x + 0.23 * s, 0, 0.17 * s, 0.14 * s, 0.08 * s, 0.1 * s, 0.08 * s, 0.1 * s, BEAST),
  orb(x + 0.29 * s, 0, 0.19 * s, 0.05 * s, 0.075 * s, 0.05 * s, '#6a625c'),
  ...[-1, 1].flatMap((q) => [
    pipe(x + 0.2 * s, q * 0.03 * s, 0.27 * s, x + 0.14 * s, q * 0.14 * s, 0.3 * s, '#b8ac98', 0.014 * s),
    pipe(x + 0.14 * s, q * 0.14 * s, 0.3 * s, x + 0.05 * s, q * 0.15 * s, 0.33 * s, '#b8ac98', 0.009 * s),
    ...[-0.12, 0.1].map((u) => box(x + u * s, q * 0.045 * s, 0, 0.045 * s, 0.045 * s, 0.15 * s, BEAST)),
  ]),
]
const oxcart = () =>
  merge([
    // One buffalo power. Torque at zero rpm: all of it.
    ...beast(0.3, 1.05),
    ...[-1, 1].map((s) => pipe(-0.1, s * 0.12, 0.2, 0.36, s * 0.1, 0.24, '#8e6242', 0.012)),
    box(0.38, 0, 0.3, 0.03, 0.22, 0.025, '#6a452e'),
    box(-0.3, 0, 0.17, 0.46, 0.28, 0.03, '#8e6242'),
    ...[-1, 1].flatMap((s) => [
      box(-0.3, s * 0.13, 0.2, 0.46, 0.02, 0.08, WHITE),
      ...spoked(-0.3, s * 0.17, 0.15, '#6a452e'),
    ]),
    ...(
      [
        [-0.42, 0.05],
        [-0.42, -0.06],
        [-0.28, 0.0],
        [-0.2, 0.07],
        [-0.2, -0.07],
      ] as const
    ).map(([x, y], i) => peak(x, y, 0.19, 0.075, 0.2, i % 2 !== 0 ? '#c9b04a' : '#b89c44', 7)),
    ...rider(-0.05, 0, 0.2, '#2f5a7a'),
    peak(-0.045, 0, 0.4, 0.1, 0.06, '#d8bd7e', 12),
  ])
const tuktuk = () =>
  merge([
    slab(0.02, 0, 0.09, 0.72, 0.32, 0.72, 0.32, 0.07, WHITE),
    slab(0.33, 0, 0.12, 0.13, 0.22, 0.07, 0.18, 0.18, WHITE),
    slab(0.29, 0, 0.3, 0.05, 0.26, 0.03, 0.24, 0.14, ...glassy),
    box(-0.03, 0, 0.44, 0.68, 0.34, 0.025, WHITE),
    box(-0.03, 0, 0.462, 0.6, 0.3, 0.015, '#dba93a'),
    ...[-1, 1].flatMap((s) => [
      pipe(-0.34, s * 0.15, 0.16, -0.34, s * 0.15, 0.45, '#c8ccd0'),
      pipe(0.02, s * 0.15, 0.16, 0.02, s * 0.15, 0.45, '#c8ccd0'),
      box(-0.2, s * 0.155, 0.15, 0.32, 0.015, 0.09, WHITE),
      ...[-0.3, -0.2, -0.1, 0, 0.1].map((x, i) =>
        box(x, s * 0.172, 0.415, 0.09, 0.006, 0.035, i % 2 !== 0 ? '#a8342a' : '#efe3c6'),
      ),
    ]),
    box(-0.26, 0, 0.15, 0.1, 0.28, 0.12, '#a8342a'),
    box(0.14, 0, 0.15, 0.08, 0.16, 0.07, '#a8342a'),
    ...rider(0.13, 0, 0.17, '#d8a83a'),
    ...rider(-0.22, 0.07, 0.18, '#6a4a6a'),
    ...rider(-0.22, -0.07, 0.18, '#4a6a3a'),
    can(0.4, 0, 0.21, 0.03, 0.02, 'x', '#fff0cc', 9, -16),
    ...[-1, 1].map((s) => box(-0.345, s * 0.12, 0.17, 0.015, 0.04, 0.04, '#d8261a', -13)),
    ...tires(-0.24, 0.14),
    can(0.34, 0, 0.07, 0.07, 0.045, 'y', '#17181b', 11),
  ])
const countrybus = () =>
  merge([
    // Seats forty. Carries ninety, two bicycles and a pig.
    box(0, 0, 0.09, 1.8, 0.4, 0.16, WHITE),
    box(-0.04, 0, 0.25, 1.7, 0.39, 0.16, GLASSY, 0.5),
    ...Array.from({ length: 7 }, (_, i) => box(-0.8 + i * 0.25, 0, 0.25, 0.03, 0.405, 0.16, WHITE)),
    box(-0.02, 0, 0.41, 1.78, 0.4, 0.04, WHITE),
    box(0, 0, 0.15, 1.81, 0.405, 0.03, '#dba93a'),
    box(0, 0, 0.2, 1.81, 0.405, 0.015, '#a8342a'),
    slab(0.86, 0, 0.25, 0.12, 0.38, 0.05, 0.36, 0.16, ...glassy),
    ...[-1, 1].map((s) => pipe(-0.84, s * 0.17, 0.5, 0.6, s * 0.17, 0.5, '#8a8f92')),
    ...[-0.8, -0.3, 0.2, 0.58].flatMap((x) => [-1, 1].map((s) => pipe(x, s * 0.17, 0.44, x, s * 0.17, 0.5, '#8a8f92'))),
    slab(-0.62, 0.04, 0.45, 0.3, 0.24, 0.26, 0.2, 0.13, '#b89a62'),
    slab(-0.28, -0.05, 0.45, 0.26, 0.2, 0.24, 0.18, 0.1, '#2f7ab0'),
    orb(-0.02, 0.05, 0.53, 0.24, 0.16, 0.15, '#c8742c'),
    slab(0.26, 0, 0.45, 0.24, 0.26, 0.2, 0.22, 0.09, '#8e6242'),
    orb(0.5, 0.02, 0.53, 0.18, 0.13, 0.13, '#f0b8a8'),
    orb(0.61, 0.02, 0.55, 0.09, 0.09, 0.09, '#f0b8a8'),
    can(-0.45, -0.12, 0.6, 0.1, 0.02, 'y', '#33302c', 10),
    ...lamps(0.905, 0.13, 0.14, -0.905),
    ...tires(0.58, 0.18, 0.085, 0.05),
    ...tires(-0.52, 0.18, 0.085, 0.05),
  ])
const GLASSY = '#121a28'
const scooter = () =>
  merge([
    slab(0, 0, 0.06, 0.2, 0.05, 0.16, 0.05, 0.05, WHITE),
    slab(-0.05, 0, 0.1, 0.14, 0.06, 0.13, 0.05, 0.05, BEAST),
    pipe(0.1, 0, 0.07, 0.09, 0, 0.2, WHITE, 0.018),
    pipe(0.09, -0.05, 0.2, 0.09, 0.05, 0.2, '#33302c'),
    ...[-0.1, 0.12].map((x) => can(x, 0, 0.045, 0.045, 0.025, 'y', '#17181b', 9)),
    ...rider(-0.02, 0, 0.13, '#d8a83a', undefined, [0.084, 0.044, 0.206], [0.084, -0.044, 0.206]),
    peak(-0.015, 0, 0.33, 0.066, 0.05, '#d8bd7e', 11),
    // The passengers lay on the way.
    slab(-0.14, 0, 0.14, 0.07, 0.1, 0.07, 0.1, 0.07, '#b89a62'),
    ...[-0.03, 0.03].flatMap((y) => [
      orb(-0.14, y, 0.24, 0.05, 0.04, 0.055, '#f4efe2'),
      orb(-0.13, y, 0.28, 0.025, 0.025, 0.03, '#f4efe2'),
      orb(-0.13, y, 0.297, 0.018, 0.01, 0.016, '#d8302a'),
    ]),
    box(0.115, 0, 0.17, 0.012, 0.03, 0.025, '#fff0cc', -16),
    box(-0.18, 0, 0.12, 0.01, 0.03, 0.02, '#d8261a', -13),
  ])
const plowtruck = () =>
  merge([
    box(0.42, 0, 0.12, 0.42, 0.12, 0.05, BEAST),
    slab(0.56, 0, 0.16, 0.2, 0.15, 0.18, 0.13, 0.12, WHITE),
    can(0.62, 0, 0.34, 0.012, 0.14, 'z', '#33302c'),
    ...[-1, 1].map((s) => pipe(0.44, s * 0.05, 0.24, 0.16, s * 0.12, 0.3, '#8a8f92')),
    ...tires(0.5, 0.13, 0.12, 0.05),
    box(-0.24, 0, 0.17, 0.86, 0.38, 0.03, '#8e6242'),
    ...[-1, 1].map((s) => box(-0.24, s * 0.185, 0.2, 0.86, 0.015, 0.12, WHITE)),
    box(-0.665, 0, 0.2, 0.015, 0.37, 0.12, WHITE),
    ...rider(0.08, 0, 0.21, '#a8342a'),
    peak(0.085, 0, 0.41, 0.1, 0.06, '#d8bd7e', 12),
    ...(
      [
        [-0.5, 0.08],
        [-0.5, -0.08],
        [-0.3, 0.09],
        [-0.3, -0.08],
        [-0.12, 0.08],
        [-0.12, -0.09],
        [-0.4, 0],
      ] as const
    ).map(([x, y], i) =>
      slab(x, y, i > 5 ? 0.32 : 0.2, 0.17, 0.14, 0.14, 0.11, 0.13, i % 2 !== 0 ? '#e6dcc2' : '#d8c8a0'),
    ),
    box(-0.68, 0, 0.17, 0.01, 0.3, 0.03, '#d8261a', -13),
    box(0.665, 0, 0.2, 0.01, 0.08, 0.05, '#fff0cc', -16),
    ...tires(-0.34, 0.17, 0.085, 0.05),
  ])
const rides: Array<Ride> = [
  {
    name: 'Buffalo cart',
    as: 'van',
    weight: 4,
    near: oxcart,
    far: () =>
      merge([
        slab(0.3, 0, 0.06, 0.4, 0.17, 0.34, 0.13, 0.26, BEAST),
        box(-0.3, 0, 0.1, 0.46, 0.3, 0.16, WHITE),
        slab(-0.3, 0, 0.26, 0.42, 0.24, 0.24, 0.12, 0.12, '#c9b04a'),
      ]),
    colors: ['#8e6242', '#7a5236', '#a8342a'],
  },
  {
    name: 'Three-wheel taxi',
    as: 'car',
    weight: 4,
    near: tuktuk,
    far: () =>
      merge([
        box(0.0, 0, 0.06, 0.74, 0.32, 0.18, WHITE),
        box(-0.03, 0, 0.24, 0.56, 0.28, 0.18, BEAST),
        box(-0.03, 0, 0.42, 0.68, 0.34, 0.04, WHITE),
      ]),
    colors: ['#2f7ab0', '#3f9a5a', '#a8342a', '#dba93a', '#8a4a9a'],
  },
  {
    name: 'Country bus',
    as: 'bus',
    weight: 3,
    near: countrybus,
    far: () =>
      merge([
        box(0, 0, 0.06, 1.8, 0.4, 0.19, WHITE),
        box(0, 0, 0.25, 1.76, 0.39, 0.16, GLASSY, 0.5),
        box(0, 0, 0.41, 1.78, 0.4, 0.05, WHITE),
        box(-0.2, 0, 0.46, 1.1, 0.26, 0.11, '#b89a62'),
      ]),
    colors: ['#3f9a8a', '#d8602c', '#4a7ab0', '#e8b83a'],
  },
  {
    name: 'Chicken scooter',
    as: 'bike',
    weight: 6,
    near: scooter,
    far: () =>
      merge([
        box(0, 0, 0.03, 0.24, 0.06, 0.12, WHITE),
        box(-0.02, 0, 0.14, 0.08, 0.11, 0.16, '#d8a83a'),
        peak(-0.015, 0, 0.31, 0.085, 0.05, '#d8bd7e', 6),
      ]),
    colors: ['#a8342a', '#2f7ab0', '#e8b83a', '#3f9a5a'],
  },
  {
    name: 'Hand tractor',
    as: 'lorry',
    weight: 3,
    near: plowtruck,
    far: () =>
      merge([
        box(0.52, 0, 0.06, 0.26, 0.2, 0.22, WHITE),
        box(-0.24, 0, 0.08, 0.88, 0.38, 0.22, WHITE),
        box(-0.3, 0, 0.3, 0.6, 0.3, 0.12, '#e6dcc2'),
        box(0.08, 0, 0.2, 0.1, 0.12, 0.24, '#a8342a'),
      ]),
    colors: ['#c8402c', '#2f7a4a', '#2f6a9a'],
  },
]

const oar = (x: number, y: number) => pipe(x - 0.1, y, 0.42, x - 0.34, y * 2.4, -0.1, '#b8a45e', 0.01)
const stander = (x: number, c = WHITE) => [
  ...[-1, 1].map((s) => box(x, s * 0.03, 0.05, 0.04, 0.04, 0.16, '#4a4640')),
  slab(x, 0, 0.2, 0.07, 0.1, 0.07, 0.12, 0.14, c),
  orb(x, 0, 0.37, 0.07, 0.07, 0.08, '#b8804e'),
  peak(x, 0, 0.39, 0.105, 0.065, '#d8bd7e', 12),
]
const boats: Array<Boat> = [
  {
    name: 'Sampan',
    half: 0.62,
    v: 0.2,
    turn: 0.5,
    wake: 0.3,
    size: 1,
    each: 16,
    most: 5,
    colors: ['#2f5a7a', '#a8342a', '#4a6a3a', '#6a4a6a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.62, 0.07, 0.2, 0.06],
            [-0.34, 0.16, 0.1, -0.05],
            [0.3, 0.15, 0.1, -0.05],
            [0.62, 0.05, 0.22, 0.08],
          ],
          '#8e6242',
          0.03,
          '#6a452e',
          '#7a5236',
        ),
        ...stander(-0.44),
        oar(-0.4, 0.09),
        paintArch(0.06),
      ]),
  },
  {
    name: 'Melon boat',
    half: 0.56,
    v: 0.14,
    turn: 0.4,
    wake: 0.25,
    size: 1,
    each: 24,
    most: 4,
    colors: ['#e8862c', '#7fae3e', '#c8342c', '#e8c83a'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.56, 0.06, 0.18, 0.05],
            [-0.3, 0.17, 0.1, -0.06],
            [0.28, 0.16, 0.1, -0.06],
            [0.56, 0.05, 0.2, 0.06],
          ],
          '#8e6242',
          0.03,
          '#6a452e',
          '#8a5a3a',
        ),
        ...(
          [
            [-0.1, 0.06],
            [-0.1, -0.06],
            [0.04, 0.07],
            [0.04, -0.06],
            [0.18, 0.06],
            [0.18, -0.06],
            [0.3, 0],
            [-0.03, 0],
            [0.11, 0],
          ] as const
        ).map(([x, y], i) => orb(x, y, i > 6 ? 0.18 : 0.09, 0.14, 0.13, 0.12, WHITE)),
        ...stander(-0.36, '#2f5a7a'),
        oar(-0.32, -0.09),
      ]),
  },
  {
    name: 'Basket boat',
    half: 0.24,
    v: 0.1,
    turn: 1.3,
    wake: 0.15,
    size: 1,
    each: 20,
    most: 4,
    colors: ['#a8342a', '#2f5a7a', '#d8a83a'],
    model: () =>
      merge([
        can(0, 0, 0.02, 0.17, 0.16, 'z', '#a8894e', 16, 0, 0.24),
        can(0, 0, 0.101, 0.215, 0.006, 'z', '#6a4f2e', 16),
        hoop(0, 0, 0.105, 0.238, 0.014, '#c8ab6a', 18),
        ...paddler(-0.02, 0, 0.138, WHITE, 1, 0.24, 0.112, { wood: '#b8a45e', long: 0.56 }),
        peak(-0.015, 0, 0.338, 0.1, 0.062, '#d8bd7e', 12),
      ]),
  },
  {
    name: 'Dragon boat',
    half: 0.95,
    v: 0.42,
    turn: 0.45,
    wake: 0.7,
    size: 1,
    each: 60,
    most: 2,
    colors: ['#c8302a', '#2f8a5a', '#2f6ab0'],
    model: () =>
      merge([
        ...hullOf(
          [
            [-0.86, 0.04, 0.22, 0.1],
            [-0.6, 0.12, 0.1, -0.05],
            [0.5, 0.12, 0.1, -0.05],
            [0.8, 0.05, 0.18, 0.05],
          ],
          '#8e6242',
          0.03,
          '#dba93a',
        ),
        ...[-0.5, -0.28, -0.06, 0.16, 0.38].flatMap((x, i) =>
          [-1, 1].flatMap((s) => paddler(x, s * 0.052, 0.05, ['#efe3c6', '#dba93a'][i % 2]!, s, 0.12, 0.1)),
        ),
        can(0.58, 0, 0.13, 0.05, 0.09, 'z', '#a8342a', 10),
        pipe(0.76, 0, 0.14, 0.88, 0, 0.32, WHITE, 0.035),
        slab(0.92, 0, 0.3, 0.16, 0.09, 0.13, 0.07, 0.08, WHITE),
        box(0.99, 0, 0.3, 0.05, 0.07, 0.02, '#dba93a'),
        ...[-1, 1].flatMap((s) => [
          orb(0.92, s * 0.04, 0.39, 0.035, 0.03, 0.04, '#fbf6e8'),
          pipe(0.87, s * 0.03, 0.37, 0.78, s * 0.06, 0.45, '#dba93a', 0.01),
        ]),
        pipe(-0.82, 0, 0.18, -0.93, 0, 0.36, WHITE, 0.022),
      ]),
  },
]
/** The mat roof amidships. */
function paintArch(x: number) {
  return merge(
    Array.from({ length: 7 }, (_, i) => {
      const [a, b] = [(i / 7) * Math.PI, ((i + 1) / 7) * Math.PI]
      const at = (t: number): [number, number] => [Math.cos(t) * 0.155, 0.09 + Math.sin(t) * 0.2]
      const [[p, q], [r, s]] = [at(a), at(b)]
      const g = slab(
        x,
        0,
        0,
        0.44,
        Math.hypot(r - p, s - q) + 0.012,
        0.44,
        Math.hypot(r - p, s - q) + 0.012,
        0.016,
        i % 2 !== 0 ? '#b89a62' : '#a88a54',
      )
      g.rotateX(Math.atan2(s - q, r - p))
      return g.translate(0, (p + r) / 2, (q + s) / 2)
    }),
  )
}

const clothes: Clothes = {
  shirts: ['#2f5a7a', '#a8342a', '#4a6a3a', '#d8a83a', '#6a4a6a', '#efe3c6', '#33425a', '#c8742c', '#5a4a3a'],
  hats: [
    {
      name: 'Rice hat',
      share: 0.46,
      colors: ['#d8bd7e', '#c8ab6a', '#e4cd94'],
      model: () =>
        merge([peak(0, 0, 0.352, 0.112, 0.066, WHITE, 16), can(0, 0, 0.352, 0.112, 0.004, 'z', '#a88a54', 16)]),
    },
    {
      name: 'Shoulder pole',
      share: 0.12,
      colors: ['#e8862c', '#7fae3e', '#c9b04a', '#c8342c'],
      model: () =>
        merge([
          pipe(-0.24, 0.05, 0.295, 0.24, 0.05, 0.295, '#b8a45e', 0.009),
          ...[-1, 1].flatMap((s) => [
            ...[-0.04, 0.04].map((y) => pipe(s * 0.23, 0.05, 0.295, s * 0.23 + y, 0.05 + y, 0.12, '#8a7a58', 0.003)),
            can(s * 0.23, 0.05, 0.095, 0.045, 0.06, 'z', '#a8894e', 10, 0, 0.062),
            orb(s * 0.23, 0.05, 0.13, 0.1, 0.1, 0.05, WHITE),
          ]),
        ]),
    },
    {
      name: 'Head cloth',
      share: 0.2,
      colors: ['#a8342a', '#33425a', '#8a4a9a'],
      model: () =>
        merge([
          can(0, 0, 0.375, 0.05, 0.036, 'z', WHITE, 11),
          hoop(0, 0, 0.372, 0.049, 0.013, WHITE, 11),
          can(0, 0, 0.373, 0.0515, 0.008, 'z', '#dba93a', 11),
          slab(-0.05, 0.02, 0.33, 0.014, 0.04, 0.02, 0.03, 0.05, WHITE),
        ]),
    },
    {
      name: 'Bundle of rice',
      share: 0.1,
      colors: ['#c9b04a', '#b8a044'],
      model: () =>
        merge([
          peak(-0.07, 0, 0.17, 0.06, 0.26, WHITE, 8),
          can(-0.07, 0, 0.25, 0.045, 0.016, 'z', '#a8342a', 8),
          ...[-0.03, 0.03].map((y) => orb(-0.07, y, 0.17, 0.08, 0.07, 0.06, WHITE)),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'rice', ...RICE, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
