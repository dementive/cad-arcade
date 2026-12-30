import { face } from '../../places/houses'
import { type Kit, lamp, LIT, MATTE, METAL, SMOOTH, type Style } from '../../render/kit'
import { box, merge, slab } from '../../render/models'
import {
  ALONG,
  around,
  barrel,
  board,
  type Boat,
  type Clothes,
  corners,
  door,
  fire,
  foot,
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
  turned,
} from './parts'
import { can, farBody, glassy, hullOf, lamps, orb, paddler, pipe, rider, tires, WHITE } from './rolling'
import {
  BARK,
  BOARDS,
  COPPER,
  EARTH,
  IRON,
  LIME,
  LOGWALL,
  moving,
  POND,
  ROCK,
  RUBBLE,
  SHAKES,
  TARTAN,
  UPRIGHT,
} from './skins'
import { REDWOOD } from './wild'

/* The Redwoods: trunks as wide as a bus, houses made of the ones that fell over, and a saw that never stops. */

const TRUNK = ['#6b4334', '#5f3b2e', '#774b39']
const WOOD = ['#9c5c3c', '#8a4e33', '#ab6b45']
const OLD = '#83786a'
const ROOF = ['#6a4c3a', '#5c4a3e', '#74583f']
const STONE = ['#84827a', '#76746c', '#94918a']
const PARK = '#54382a'
const GOLD = '#ecc950'
const PINE = '#3d5a44'
const FERN = '#5a7a34'
const CREAM = '#efe4cc'
const BLACK = '#26282a'
const FLANNEL = ['#b5342c', '#2f5f8a', '#4a7a3f', '#c8862c']

/** What the trees leave on the ground between them. */
const fern = (k: Kit, x: number, y: number, z: number, s: number, turn = 0) =>
  k.put('agave', x, y, z, s, s, s * 0.5, FERN, MATTE, turn)
/** A branch high up, with needles on the outer half of it. */
const limb = (k: Kit, x: number, y: number, a: number, z: number, from: number, l: number, c = '#3f6238') => {
  const [u, v] = [Math.cos(a), Math.sin(a)]
  k.bar(
    'cone',
    [x + u * from * 0.8, y + v * from * 0.8, z],
    [x + u * (from + l), y + v * (from + l), z - 0.04],
    0.12,
    TRUNK[1]!,
    BARK(0.6),
  )
  for (const [q, e, s] of [
    [0.42, 0.1, 0.5],
    [0.72, -0.1, 0.56],
    [0.98, 0.04, 0.44],
  ] as const) {
    k.put(
      'leaf',
      x + u * (from + l * q) - v * e,
      y + v * (from + l * q) + u * e,
      z - 0.2,
      s * 1.3,
      s,
      s * 0.62,
      c,
      MATTE,
      a + q * 5,
    )
  }
}
/** A log on its side, `l` long, from its left end. Both ends show how old it was. */
const log = (k: Kit, x: number, y: number, z: number, t: number, l: number, turn = 0, old = 0.5, c = TRUNK[0]!) =>
  k.put('tube', x, y, z + t / 2, t, t, l, c, BARK(old), spin(turn).multiply(ALONG))
/** Walls of logs that cross at the corners. */
const cabin = (k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, c = WOOD[1]!) => {
  for (const s of [-1, 1]) {
    k.put('box', x, y + s * (d / 2 - 0.05), z, w + 0.15, 0.1, h, c, LOGWALL(0.4)).put(
      'box',
      x + s * (w / 2 - 0.05),
      y,
      z,
      0.1,
      d + 0.15,
      h - 0.02,
      c,
      LOGWALL(0.4),
    )
  }
  return k.put('box', x, y, z, w - 0.16, d - 0.16, h - 0.03, '#3a2a20', SMOOTH)
}
/** A chimney of whatever the river brought, with something burning under it. */
const stack = (k: Kit, x: number, y: number, z: number, h: number, w = 0.2, d = 0.24) =>
  k
    .put('box', x, y, z, w, d, h, STONE[1]!, RUBBLE(0.6))
    .put('box', x, y, z + h - 0.02, w + 0.06, d + 0.06, 0.05, STONE[2]!, ROCK(0.4))
    .put('cyl', x, y, z + h, 0.09, 0.09, 0.08, '#6a4438', MATTE)
    .fume(x, y, z + h + 0.1)
/** Brown boards and yellow letters: the only paint the park service has. */
const sign = (k: Kit, x: number, y: number, z: number, w: number, h: number, turn = 0, c = PARK) => {
  board(k, x, y, z, w, h, c, GOLD, turn, BOARDS(0.2))
  return k
}
const glass = (k: Kit, x: number, y: number, z: number, w = 0.17, h = 0.18, turn = 0, frame = PARK) =>
  pane(k, x, y, z, w, h, frame, turn)
/** Two posts with a beam, and a rail between them. */
const rail = (k: Kit, a: [number, number, number], b: [number, number, number], n: number, h = 0.16, c = WOOD[1]!) => {
  for (let i = 0; i <= n; i++) {
    const u = i / n
    k.put('box', a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, 0.03, 0.03, h, c, MATTE)
  }
  return k
    .bar('box', [a[0], a[1], a[2] + h], [b[0], b[1], b[2] + h], 0.03, c, MATTE)
    .bar('box', [a[0], a[1], a[2] + h * 0.5], [b[0], b[1], b[2] + h * 0.5], 0.018, c, MATTE)
}
/** Carved with a chainsaw, which shows. */
const bear = (k: Kit, x: number, y: number, z: number, s: number, c = '#8a5a3a', style: Style = UPRIGHT(0.2)) => {
  k.put('ball', x, y, z + 0.32 * s, 0.46 * s, 0.4 * s, 0.66 * s, c, style)
    .put('ball', x, y - 0.03 * s, z + 0.74 * s, 0.32 * s, 0.3 * s, 0.3 * s, c, style)
    .put('ball', x, y - 0.18 * s, z + 0.7 * s, 0.15 * s, 0.15 * s, 0.12 * s, '#c89a68', style)
    .put('ball', x, y - 0.25 * s, z + 0.73 * s, 0.05 * s, 0.04 * s, 0.04 * s, BLACK)
  for (const q of [-1, 1]) {
    k.put('ball', x + q * 0.13 * s, y, z + 0.88 * s, 0.11 * s, 0.07 * s, 0.11 * s, c, style)
      .put('ball', x + q * 0.06 * s, y - 0.16 * s, z + 0.79 * s, 0.035 * s, 0.03 * s, 0.035 * s, BLACK)
      .put('ball', x + q * 0.15 * s, y - 0.12 * s, z + 0.06 * s, 0.18 * s, 0.26 * s, 0.17 * s, c, style)
      .bar(
        'cyl',
        [x + q * 0.2 * s, y - 0.05 * s, z + 0.5 * s],
        [x + q * 0.13 * s, y - 0.23 * s, z + 0.32 * s],
        0.11 * s,
        c,
        style,
      )
  }
  return k
}
/** A house on a landing, somewhere round a trunk: `a` which way it looks, `r` how far out, `t` the trunk's half width there. */
const perch = (
  k: Kit,
  x0: number,
  y0: number,
  a: number,
  r: number,
  z: number,
  t: number,
  s = 1,
  wall = WOOD[0]!,
  roof = ROOF[0]!,
) => {
  const [u, v, q] = [Math.cos(a), Math.sin(a), a + Math.PI / 2]
  const at = (o: number, e: number): [number, number] => [x0 + u * o - v * e, y0 + v * o + u * e]
  const [cx, cy] = at(r, 0)
  k.put('box', cx, cy, z - 0.06, 1.0 * s, 0.86 * s, 0.07, WOOD[1]!, BOARDS(0.5), q)
  for (const e of [-0.36 * s, 0, 0.36 * s]) {
    k.bar('box', [...at(t * 0.7, e * 0.6), z - 0.62 * s], [...at(r + 0.3 * s, e), z - 0.05], 0.06, TRUNK[1]!, BARK(0.4))
  }
  const [hx, hy] = at(r - 0.06 * s, 0)
  k.put('house', hx, hy, z, 0.62 * s, 0.5 * s, 0.42 * s, wall, face(0, 8, 0.42 * s, 0.3 * s, 0.8), q)
  gable(k, hx, hy, z + 0.42 * s, 0.62 * s, 0.5 * s, 0.3 * s, roof, SHAKES(0.8), wall, UPRIGHT(0.4), q, 0.09)
  const [dx, dy] = at(r + 0.2 * s, -0.12 * s)
  k.put('box', dx, dy, z, 0.14 * s, 0.03, 0.29 * s, '#ffcf78', lamp(2.2, 0.04), q)
  const [e0, e1, f0, f1] = [
    at(r + 0.41 * s, -0.48 * s),
    at(r + 0.41 * s, 0.48 * s),
    at(r - 0.3 * s, -0.48 * s),
    at(r - 0.3 * s, 0.48 * s),
  ]
  rail(k, [...e0, z], [...e1, z], 5)
  rail(k, [...f0, z], [...e0, z], 3)
  rail(k, [...f1, z], [...e1, z], 3)
  const [lx, ly] = at(r + 0.36 * s, 0.4 * s)
  k.put('ball', lx, ly, z + 0.2, 0.08, 0.08, 0.1, '#ffd890', lamp(5, 0.15))
}
/** A bridge of rope and boards, for people who trust knots. */
const bridge = (k: Kit, a: [number, number, number], b: [number, number, number], drop = 0.16, wide = 0.2) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [n, turn] = [Math.max(4, Math.round(l / 0.13)), Math.atan2(b[1] - a[1], b[0] - a[0])]
  const [px, py] = [-Math.sin(turn) * wide * 0.5, Math.cos(turn) * wide * 0.5]
  for (let i = 0; i <= n; i++) {
    const t = i / n
    k.put(
      'box',
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t - drop * 4 * t * (1 - t),
      0.085,
      wide,
      0.022,
      WOOD[i % 3]!,
      SMOOTH,
      turn,
    )
  }
  for (const s of [-1, 1]) {
    rope(
      k,
      [a[0] + px * s, a[1] + py * s, a[2] + 0.2],
      [b[0] + px * s, b[1] + py * s, b[2] + 0.2],
      drop * 0.9,
      0.018,
      '#b89a68',
      6,
      (x, y, z) => k.put('box', x, y, z - 0.2, 0.01, 0.01, 0.2, '#b89a68'),
    )
  }
}

const rocks = [
  thing('Mossy boulder', 'slope', 0.62, 0.62, 5, (k, rng) => {
    const a = rng.range(0, 6)
    k.put('cobble', 0, 0, -0.24, 0.98, 0.78, 0.84, STONE[1]!, ROCK(0.95), turned(a, 0.12, -0.1)).put(
      'cobble',
      0.42,
      -0.2,
      -0.14,
      0.4,
      0.34,
      0.36,
      STONE[0]!,
      ROCK(0.8),
      a + 1,
    )
    fern(k, -0.42, -0.3, -0.03, 0.36)
  }),
  thing('Fallen giant', 'slope', 1.25, 0.72, 3, (k) => {
    log(k, -1.15, 0.1, -0.12, 0.66, 1.2, -0.06, 0.85)
    log(k, 0.32, 0.02, -0.12, 0.66, 0.86, -0.06, 0.7)
    k.put('heap', 0.18, -0.14, -0.03, 0.44, 0.7, 0.13, '#a87040', EARTH(1))
    for (const [x, y, s] of [
      [-0.9, 0.14, 0.4],
      [-0.5, 0.1, 0.5],
      [-0.16, 0.16, 0.34],
      [0.8, 0.04, 0.4],
    ] as const) {
      fern(k, x, y, 0.48, s, x * 9)
    }
    k.bar('cone', [-0.7, -0.1, 0.36], [-0.86, -0.5, 0.62], 0.12, TRUNK[1]!, BARK(0.7))
    fern(k, 0.1, 0.46, -0.03, 0.44)
  }),
  thing('Stump with springboard holes', 'slope', 0.66, 0.68, 3, (k, rng) => {
    k.put('bole', 0, 0, -0.2, 1.1, 1.1, 0.8, TRUNK[0]!, BARK(0.8), rng.range(0, 6)).put(
      'tube',
      0,
      0,
      -0.1,
      0.62,
      0.62,
      0.74,
      TRUNK[1]!,
      BARK(0.7),
    )
    for (const a of [-1.9, -0.8]) {
      k.put('box', Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0.38, 0.12, 0.09, 0.07, '#1d1410', SMOOTH, a + Math.PI / 2)
    }
    k.bar(
      'box',
      [Math.cos(-1.9) * 0.22, Math.sin(-1.9) * 0.22, 0.4],
      [Math.cos(-1.9) * 0.62, Math.sin(-1.9) * 0.62, 0.42],
      0.07,
      WOOD[2]!,
      BOARDS(0.4),
    )
    fern(k, 0.08, 0.05, 0.63, 0.34)
    fern(k, 0.44, -0.3, -0.03, 0.36, 1)
  }),
  thing(
    'Root plate',
    'slope',
    0.78,
    1.16,
    1.5,
    (k) => {
      log(k, 0.02, 0, -0.1, 0.5, 0.72, 0, 0.7)
      k.put('cobble', -0.06, 0, -0.1, 0.24, 0.94, 1.0, '#4f3a2a', EARTH(0.8))
      for (let i = 0; i < 13; i++) {
        const a = i * 0.483 + 0.1
        const l = 0.5 + ((i * 7) % 5) * 0.07
        k.bar(
          'cone',
          [-0.1, Math.cos(a) * 0.14, 0.42 + Math.sin(a) * 0.14],
          [-0.24 - (i % 3) * 0.07, Math.cos(a) * l, Math.max(-0.12, 0.46 + Math.sin(a) * l)],
          0.13,
          TRUNK[i % 3]!,
          BARK(0.6),
        )
      }
      k.put('cobble', -0.18, -0.12, 0.5, 0.14, 0.18, 0.14, STONE[0]!, ROCK(0.4))
      fern(k, 0.36, 0.05, 0.36, 0.4)
      fern(k, -0.3, -0.42, -0.04, 0.36, 2)
    },
    { most: 10 },
  ),
  thing('River cobbles', 'slope', 0.5, 0.14, 3, (k, rng) => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const r = 0.09 + i * 0.038
      const s = 0.17 + ((i * 5) % 4) * 0.05
      k.put(
        'cobble',
        Math.cos(a) * r,
        Math.sin(a) * r,
        -s * 0.34,
        s * 1.2,
        s,
        s * 0.8,
        STONE[i % 3]!,
        ROCK(0.3),
        rng.range(0, 6),
      )
    }
  }),
  thing('Rock that a tree split', 'slope', 0.6, 0.9, 2, (k) => {
    for (const s of [-1, 1]) {
      k.put(
        'cobble',
        s * 0.27,
        0,
        -0.24,
        0.42,
        0.72,
        s > 0 ? 0.96 : 0.82,
        STONE[s > 0 ? 0 : 1]!,
        ROCK(0.9),
        turned(0.1, 0.05 * s, s * 0.14),
      )
    }
    k.bar('cyl', [0, 0, -0.1], [0.05, 0, 0.88], 0.1, TRUNK[0]!, BARK(0.6))
    fern(k, 0.02, -0.3, 0, 0.42)
    fern(k, 0.05, 0, 0.6, 0.3, 2)
  }),
  thing(
    'Banana slug on a stone',
    'slope',
    0.46,
    0.42,
    1,
    (k) => {
      // The state's fastest slug. Feed rate: yes.
      const c = '#d9ae2a'
      k.put('cobble', 0, 0, -0.22, 0.78, 0.6, 0.46, STONE[1]!, ROCK(0.9), 0.3)
      for (const [x, y, s, t] of [
        [-0.2, 0.05, 0.12, 0.09],
        [-0.1, 0.02, 0.17, 0.13],
        [0.01, 0, 0.19, 0.16],
        [0.12, -0.02, 0.17, 0.14],
        [0.21, -0.05, 0.12, 0.11],
      ] as const) {
        k.put('ball', x, y, 0.22 + t / 2 - 0.01, s, 0.12, t, c, [0, 0, 0.18, 0])
      }
      k.put('ball', 0.05, 0, 0.36, 0.15, 0.1, 0.05, '#b98c1e', [0, 0, 0.2, 0])
      for (const s of [-1, 1]) {
        k.bar('cyl', [0.24, -0.06 + s * 0.02, 0.29], [0.3, -0.07 + s * 0.05, 0.38], 0.016, c).put(
          'ball',
          0.3,
          -0.07 + s * 0.05,
          0.39,
          0.026,
          0.026,
          0.026,
          BLACK,
        )
      }
      for (const [x, y] of [
        [-0.12, -0.03],
        [0, 0.03],
        [0.09, -0.05],
      ] as const) {
        k.put('ball', x, y, 0.34, 0.035, 0.03, 0.02, '#4a3a14')
      }
      fern(k, -0.34, -0.26, -0.03, 0.3)
    },
    { most: 6 },
  ),
]

const props = [
  thing(
    'Trail lamp',
    'flat',
    0.2,
    0.86,
    5,
    (k) => {
      k.put('box', 0, 0, -0.3, 0.09, 0.09, 1.02, WOOD[1]!, UPRIGHT(0.6))
        .bar('box', [0, 0, 0.62], [0.17, 0, 0.72], 0.04, WOOD[1]!)
        .put('box', 0.09, 0, 0.71, 0.26, 0.05, 0.05, WOOD[1]!, BOARDS(0.3))
        .put('cyl', 0.16, 0, 0.5, 0.1, 0.1, 0.13, '#ffd58a', lamp(6, 0.12))
        .put('spire', 0.16, 0, 0.62, 0.17, 0.17, 0.08, '#4a6a58', COPPER(0.8))
        .put('cyl', 0.16, 0, 0.48, 0.12, 0.12, 0.02, BLACK)
        .put('spire', 0, 0, 0.72, 0.13, 0.13, 0.05, ROOF[0]!, SHAKES(0.5))
    },
    { shine: [[0.16, -0.05, 0, 1]] },
  ),
  thing(
    'Park sign',
    'flat',
    0.36,
    0.62,
    3,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.27, 0, -0.3, 0.08, 0.08, 0.86, WOOD[1]!, UPRIGHT(0.6))
      }
      sign(k, 0, -0.03, 0.34, 0.6, 0.2)
      sign(k, 0, -0.03, 0.2, 0.5, 0.1)
      k.put('cobble', -0.27, 0, -0.08, 0.2, 0.18, 0.18, STONE[0]!, ROCK(0.6)).put(
        'cobble',
        0.27,
        0,
        -0.08,
        0.2,
        0.18,
        0.18,
        STONE[1]!,
        ROCK(0.6),
      )
      fern(k, 0.02, -0.1, -0.02, 0.24)
    },
    { most: 6 },
  ),
  thing(
    'Chainsaw bear',
    'flat',
    0.25,
    0.86,
    2,
    (k) => {
      k.put('tube', 0, 0, -0.2, 0.42, 0.42, 0.34, TRUNK[0]!, BARK(0.4))
      bear(k, 0, 0.02, 0.14, 0.7)
      k.put('box', 0, -0.17, 0.18, 0.36, 0.03, 0.12, CREAM, BOARDS(0))
    },
    { most: 5 },
  ),
  thing(
    'Tree with a history',
    'flat',
    0.42,
    0.92,
    1,
    (k) => {
      // Every ring a year. The flags say what the trade was up to.
      for (const s of [-1, 1]) {
        k.put('box', s * 0.24, 0.05, -0.3, 0.08, 0.1, 0.6, WOOD[1]!, UPRIGHT(0.4))
      }
      k.put('tube', 0, 0.06, 0.5, 0.8, 0.8, 0.14, TRUNK[0]!, BARK(0.1), FRONT).put(
        'hood',
        0,
        0.02,
        0.84,
        0.7,
        0.36,
        0.14,
        ROOF[1]!,
        SHAKES(0.6),
      )
      for (const [r, a, c] of [
        [0.06, 0.5, '#e8e2d0'],
        [0.14, 2.2, '#d8302a'],
        [0.22, 3.9, '#e8c23a'],
        [0.31, 5.5, '#2f7ac0'],
      ] satisfies Array<[number, number, string]>) {
        k.put('box', Math.cos(a) * r + 0.03, -0.09, 0.5 + Math.sin(a) * r, 0.085, 0.01, 0.045, c, SMOOTH)
      }
      sign(k, 0, -0.02, 0.06, 0.46, 0.1)
    },
    { most: 2 },
  ),
  thing('Firewood under a roof', 'flat', 0.44, 0.62, 3, (k) => {
    for (const x of [-0.34, 0.34]) {
      for (const y of [-0.12, 0.12]) {
        k.put('box', x, y, -0.2, 0.05, 0.05, 0.7, WOOD[1]!, MATTE)
      }
    }
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 6; i++) {
        k.put('cyl', -0.27 + i * 0.108, 0.13, 0.05 + j * 0.105, 0.1, 0.1, 0.27, TRUNK[(i + j) % 3]!, BARK(0.2), FRONT)
      }
    }
    k.put('hood', 0, 0, 0.44, 0.84, 0.46, 0.16, ROOF[0]!, SHAKES(0.8))
  }),
  thing(
    'Bear-proof pantry',
    'flat',
    0.4,
    0.62,
    1,
    (k) => {
      // Rated for one bear. This is the second one.
      k.put('box', 0.08, 0.04, -0.15, 0.5, 0.32, 0.46, '#5a4436', IRON(0.35))
        .put('box', 0.08, 0.04, 0.31, 0.54, 0.36, 0.03, '#4a382e', IRON(0.2))
        .put('box', 0.08, -0.13, 0.12, 0.2, 0.03, 0.05, '#b8bcc0', METAL)
      const c = '#4a3426'
      k.put('ball', -0.24, -0.06, 0.2, 0.26, 0.3, 0.46, c)
        .put('ball', -0.16, -0.08, 0.44, 0.2, 0.19, 0.18, c)
        .put('ball', -0.07, -0.1, 0.42, 0.1, 0.09, 0.08, '#8a6a4a')
        .put('ball', -0.02, -0.1, 0.43, 0.03, 0.03, 0.03, BLACK)
      for (const s of [-1, 1]) {
        k.put('ball', -0.19, -0.08 + s * 0.08, 0.53, 0.06, 0.05, 0.07, c)
      }
      k.bar('cyl', [-0.18, -0.16, 0.32], [0.02, -0.16, 0.36], 0.08, c)
    },
    { most: 3 },
  ),
  thing('Half-log picnic table', 'flat', 0.48, 0.34, 3, (k) => {
    k.put('box', 0, 0, 0.23, 0.8, 0.3, 0.06, WOOD[2]!, BOARDS(0.4))
    for (const y of [-0.31, 0.31]) {
      k.put('box', 0, y, 0.11, 0.8, 0.13, 0.05, WOOD[0]!, BOARDS(0.5))
    }
    for (const x of [-0.27, 0.27]) {
      k.put('box', x, 0, 0.07, 0.05, 0.72, 0.045, WOOD[1]!, MATTE)
      for (const s of [-1, 1]) {
        k.bar('box', [x, s * 0.34, -0.15], [x, s * 0.08, 0.24], 0.05, WOOD[1]!, MATTE)
      }
    }
    k.put('cyl', 0.1, 0.02, 0.29, 0.07, 0.07, 0.05, '#c8382c').put(
      'box',
      -0.16,
      -0.02,
      0.29,
      0.13,
      0.09,
      0.04,
      '#e8c88a',
      SMOOTH,
      0.3,
    )
  }),
  thing(
    'Two-man saw',
    'flat',
    0.52,
    0.5,
    2,
    (k) => {
      log(k, -0.42, 0.04, 0.12, 0.28, 0.84, 0, 0.3)
      for (const x of [-0.28, 0.28]) {
        for (const s of [-1, 1]) {
          k.bar('box', [x, 0.04 + s * 0.2, -0.15], [x, 0.04 - s * 0.14, 0.42], 0.045, WOOD[2]!, MATTE)
        }
      }
      k.put('box', 0.03, 0.04, 0.22, 0.012, 0.78, 0.1, '#c0c6ca', METAL)
      for (const s of [-1, 1]) {
        k.bar('cyl', [0.03, 0.04 + s * 0.38, 0.26], [0.03, 0.04 + s * 0.4, 0.44], 0.03, WOOD[1]!)
      }
      k.put('heap', 0.03, 0.02, -0.02, 0.36, 0.44, 0.09, '#b88448', EARTH(1))
    },
    { most: 4 },
  ),
  thing(
    'Camp fire',
    'flat',
    0.62,
    0.44,
    1.5,
    (k) => {
      around(9, 0.23, (x, y, a, i) => k.put('cobble', x, y, -0.07, 0.15, 0.12, 0.14, STONE[i % 3]!, ROCK(0.2), a))
      fire(k, 0, 0, 0, 0.32)
      for (const [a, l] of [
        [0.5, 0.5],
        [2.7, 0.46],
        [4.7, 0.5],
      ] as const) {
        const [x, y] = [Math.cos(a) * 0.48, Math.sin(a) * 0.48]
        log(k, x + Math.sin(a) * l * 0.5, y - Math.cos(a) * l * 0.5, -0.05, 0.15, l, a + Math.PI / 2, 0.4)
      }
      k.bar('cyl', [0.3, -0.24, 0.1], [0.08, -0.04, 0.32], 0.012, WOOD[2]!).put(
        'ball',
        0.07,
        -0.03,
        0.33,
        0.045,
        0.045,
        0.045,
        '#fbf3e4',
      )
      someone(k, 0.42, 0.24, 0.02, FLANNEL[0]!, 2.2)
    },
    { most: 3, shine: [[0, 0, 0, 1.3]] },
  ),
  thing(
    'Chip fire danger',
    'flat',
    0.34,
    0.78,
    1,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.24, 0.02, -0.3, 0.07, 0.07, 0.76, WOOD[1]!, UPRIGHT(0.4))
      }
      k.put('box', 0, 0, 0.36, 0.56, 0.05, 0.36, PARK, BOARDS(0.2))
      for (const [i, c] of ['#4a9a4a', '#3f7ac0', '#e8c23a', '#e8862c', '#d8302a'].entries()) {
        const a = Math.PI - (i + 0.5) * (Math.PI / 5)
        k.put(
          'box',
          Math.cos(a) * 0.17,
          -0.03,
          0.43 + Math.sin(a) * 0.17,
          0.095,
          0.015,
          0.09,
          c,
          SMOOTH,
          turned(0, 0, Math.PI / 2 - a),
        )
      }
      k.bar('box', [0, -0.045, 0.43], [0.13, -0.045, 0.54], 0.02, CREAM)
      sign(k, 0, -0.02, 0.2, 0.56, 0.11)
    },
    { most: 2 },
  ),
  thing(
    'Trail map',
    'flat',
    0.38,
    0.84,
    1.5,
    (k) => {
      for (const s of [-1, 1]) {
        k.put('box', s * 0.27, 0, -0.3, 0.07, 0.07, 0.98, WOOD[1]!, UPRIGHT(0.6))
      }
      k.put('box', 0, 0, 0.24, 0.5, 0.04, 0.36, PARK, BOARDS(0.2))
        .put('box', 0, -0.022, 0.27, 0.43, 0.012, 0.3, '#dfe4b8', SMOOTH)
        .put('box', -0.07, -0.03, 0.33, 0.18, 0.008, 0.14, '#8fb46a', SMOOTH, turned(0, 0, 0.3))
        .put('box', 0.11, -0.03, 0.31, 0.1, 0.008, 0.1, '#6aa8c8', SMOOTH)
        .bar('box', [-0.18, -0.032, 0.3], [0.16, -0.032, 0.52], 0.012, '#d8302a')
        .put('hood', 0, 0, 0.66, 0.74, 0.34, 0.16, ROOF[0]!, SHAKES(0.8))
    },
    { most: 4 },
  ),
  thing(
    'Steam donkey',
    'flat',
    0.62,
    1.2,
    0.8,
    (k) => {
      for (const y of [-0.22, 0.22]) {
        log(k, -0.56, y, -0.1, 0.17, 1.12, 0, 0.4)
      }
      k.put('tube', -0.24, 0, 0.08, 0.4, 0.4, 0.62, '#3a3634', IRON(0.55))
        .put('stub', -0.24, 0, 0.7, 0.4, 0.4, 0.1, '#5a4a40', IRON(0.7))
        .put('cyl', -0.24, 0, 0.78, 0.13, 0.13, 0.36, BLACK, IRON(0.5))
        .put('cone', -0.24, 0, 1.18, 0.2, 0.2, -0.1, BLACK, IRON(0.4))
        .put('box', -0.24, -0.2, 0.12, 0.16, 0.03, 0.13, '#ff9a3a', lamp(3.4, 0.5))
      for (const s of [-1, 1]) {
        k.put('tube', 0.28, s * 0.2 + 0.02, 0.3, 0.46, 0.46, 0.04, '#5a3a30', moving(IRON(0.4), 'belt'), FRONT)
      }
      k.put('cyl', 0.28, 0.2, 0.3, 0.2, 0.2, 0.4, '#b89a68', moving([0, 0, 10.9, 0], 'belt'), FRONT)
        .bar('cyl', [0.28, 0.24, 0.3], [0.28, -0.24, 0.3], 0.05, BLACK)
        .bar('cyl', [-0.06, -0.24, 0.24], [0.3, -0.24, 0.42], 0.035, '#a8acb0', METAL)
      k.fume(-0.24, 0, 1.24, 0.4)
    },
    { most: 2 },
  ),
  thing(
    'Slice for sale',
    'flat',
    0.3,
    0.5,
    2,
    (k) => {
      for (const [x, y, s, a] of [
        [-0.06, 0.06, 0.5, 0.1],
        [0.1, -0.04, 0.36, -0.2],
      ] as const) {
        k.put('tube', x, y, s * 0.4, s, s, 0.055, TRUNK[0]!, BARK(0), turned(a, Math.PI / 2 - 0.2))
      }
      k.put('box', 0.2, -0.14, -0.1, 0.12, 0.02, 0.21, CREAM, BOARDS(0), turned(-0.2, -0.2))
    },
    { most: 6 },
  ),
]

const houses = [
  lot(
    'Log cabin',
    1.35,
    1.15,
    1.35,
    5,
    (k, rng) => {
      foot(k, 1.12, 0.98, STONE[1], 0.07, RUBBLE(0.7))
      cabin(k, -0.06, 0.16, 0.07, 0.8, 0.56, 0.44, rng.pick(WOOD))
      gable(k, -0.06, 0.16, 0.5, 0.86, 0.6, 0.36, rng.pick(ROOF), SHAKES(0.85), WOOD[1]!, LOGWALL(0.3), 0, 0.12)
      // The porch: two trunks nobody bothered to peel.
      k.put('box', -0.06, -0.26, 0.07, 0.96, 0.32, 0.03, WOOD[0]!, BOARDS(0.4)).put(
        'box',
        -0.06,
        -0.29,
        0.45,
        1.02,
        0.44,
        0.035,
        ROOF[0]!,
        SHAKES(0.8),
        turned(0, 0.24),
      )
      for (const x of [-0.48, 0.36]) {
        k.put('cyl', x, -0.4, 0, 0.065, 0.065, 0.42, TRUNK[0]!, BARK(0.4))
      }
      door(k, -0.2, -0.13, 0.08, PINE, 0.18, 0.32)
      glass(k, 0.12, -0.14, 0.22, 0.2, 0.16)
      glass(k, -0.47, 0.18, 0.24, 0.18, 0.15, -1)
      stack(k, 0.46, 0.18, -0.3, 1.38)
      for (let i = 0; i < 3; i++) {
        k.put('cyl', 0.2 + i * 0.075, -0.16, 0.13 + (i % 2) * 0.03, 0.075, 0.075, 0.18, TRUNK[i]!, BARK(0.2), FRONT)
      }
      steps(k, -0.2, -0.38, 0.07, 1, 0.26, STONE[0]!, ROCK(0.4))
    },
    { shine: [[-0.2, -0.5, 0.2, 0.7]] },
  ),
  lot('Shake cottage', 1.05, 1.05, 1.42, 5, (k, rng) => {
    const [w, c] = [rng.pick([WOOD[0]!, '#7f8a78', '#8f6a4c', OLD]), rng.pick(ROOF)]
    foot(k, 0.92, 0.86, STONE[1], 0.07, RUBBLE(0.6))
    k.put('house', 0, 0.1, 0.07, 0.78, 0.62, 0.46, w, face(0, 8, 0.46, 0.36, 0.7))
    gable(k, 0, 0.1, 0.53, 0.62, 0.78, 0.6, c, SHAKES(0.8), w, SHAKES(0.4), Math.PI / 2, 0.1)
    glass(k, 0, -0.22, 0.68, 0.18, 0.2, 0, CREAM)
    door(k, -0.2, -0.22, 0.07, rng.pick(['#a8442e', PINE, '#d8a83a']), 0.17, 0.32)
    k.put('hood', -0.2, -0.32, 0.43, 0.24, 0.34, 0.1, c, SHAKES(0.6), Math.PI / 2)
    for (const s of [-1, 1]) {
      k.bar('box', [-0.2 + s * 0.12, -0.23, 0.3], [-0.2 + s * 0.12, -0.4, 0.42], 0.03, WOOD[1]!)
    }
    stack(k, 0.28, 0.3, 0.5, 0.72, 0.13, 0.13)
    steps(k, -0.2, -0.3, 0.07, 1, 0.24, STONE[0]!, ROCK(0.4))
    fern(k, 0.26, -0.36, 0, 0.3)
  }),
  lot('A-frame', 1.0, 1.25, 1.5, 3, (k, rng) => {
    const c = rng.pick([ROOF[0]!, ROOF[2]!, '#5a6a5c'])
    foot(k, 0.86, 1.1, STONE[1], 0.1, RUBBLE(0.6))
    gable(k, 0, 0.1, 0.12, 0.8, 0.84, 1.24, c, SHAKES(0.7), WOOD[0]!, UPRIGHT(0.3), Math.PI / 2, 0.06)
    k.put('box', 0, -0.44, 0.09, 0.84, 0.3, 0.04, WOOD[0]!, BOARDS(0.4))
      .put('roof', 0, -0.305, 0.52, 0.03, 0.46, 0.68, '#f4bd62', LIT, Math.PI / 2)
      .put('box', 0, -0.31, 0.46, 0.6, 0.05, 0.05, WOOD[1]!, BOARDS(0.2))
      .put('box', 0, -0.325, 0.5, 0.025, 0.02, 0.68, WOOD[1]!, MATTE)
    door(k, -0.13, -0.31, 0.13, '#a8442e', 0.17, 0.31)
    glass(k, 0.12, -0.31, 0.18, 0.2, 0.22)
    rail(k, [-0.4, -0.57, 0.13], [0.1, -0.57, 0.13], 4, 0.14)
    k.put('cyl', 0.2, 0.34, 0.8, 0.08, 0.08, 0.6, BLACK, IRON(0.4))
      .put('cone', 0.2, 0.34, 1.4, 0.15, 0.15, 0.07, BLACK, IRON(0.3))
      .fume(0.2, 0.34, 1.46, 0.28)
    steps(k, 0.26, -0.54, 0.1, 1, 0.24, WOOD[1]!, BOARDS(0.4))
  }),
  lot(
    'Stump house',
    1.32,
    1.32,
    1.72,
    3,
    (k, rng) => {
      // Rent controlled since 1882.
      k.put('bole', 0, 0, -0.35, 1.3, 1.3, 1.2, TRUNK[0]!, BARK(0.6), rng.range(0, 6))
        .put('tube', 0, 0, -0.1, 0.8, 0.8, 1.02, TRUNK[0]!, BARK(0.5))
        .put('cone', 0, 0, 0.88, 1.12, 1.12, 0.66, ROOF[0]!, SHAKES(0.95))
        .put('cone', 0.02, 0, 1.42, 0.2, 0.2, 0.22, '#4a6a58', COPPER(0.8))
      k.put('arch', 0, -0.41, 0, 0.32, 0.12, 0.44, WOOD[2]!, SMOOTH)
        .put('box', 0, -0.43, 0, 0.19, 0.08, 0.32, PINE, UPRIGHT(0))
        .put('ball', 0.06, -0.48, 0.16, 0.026, 0.026, 0.026, GOLD)
      for (const [a, z, s] of [
        [-2.35, 0.42, 0.17],
        [-0.75, 0.46, 0.17],
        [-1.57, 0.66, 0.15],
        [0.4, 0.4, 0.17],
        [2.8, 0.5, 0.17],
      ] as const) {
        k.put(
          'tube',
          Math.cos(a) * 0.38,
          Math.sin(a) * 0.38,
          z,
          s,
          s,
          0.06,
          WOOD[2]!,
          SMOOTH,
          turned(a + Math.PI / 2, Math.PI / 2),
        ).put(
          'tube',
          Math.cos(a) * 0.41,
          Math.sin(a) * 0.41,
          z,
          s * 0.72,
          s * 0.72,
          0.05,
          '#ffcf70',
          LIT,
          turned(a + Math.PI / 2, Math.PI / 2),
        )
      }
      k.bar('cyl', [0.24, 0.16, 0.98], [0.32, 0.2, 1.34], 0.1, STONE[1]!, RUBBLE(0.4))
        .put('cone', 0.32, 0.2, 1.34, 0.16, 0.16, 0.08, BLACK, IRON(0.4))
        .fume(0.32, 0.2, 1.44, 0.26)
      fern(k, -0.44, -0.32, -0.02, 0.36)
      k.put('cap', 0.36, -0.42, 0, 0.14, 0.14, 0.09, '#b8683a').put('cyl', 0.36, -0.42, -0.05, 0.05, 0.05, 0.09, CREAM)
      steps(k, 0, -0.5, 0.02, 1, 0.26, STONE[0]!, ROCK(0.5))
    },
    { shine: [[0, -0.66, 0.2, 0.7]] },
  ),
  lot(
    'House up a trunk',
    1.15,
    1.15,
    3.1,
    2,
    (k, rng) => {
      // Quiet neighborhood. The mail comes up on a rope.
      k.put('bole', 0, 0.06, -0.4, 1.0, 1.0, 3.4, TRUNK[0]!, BARK(0.6))
      const z = 1.36
      k.put('tube', 0, 0.06, z - 0.07, 1.06, 1.06, 0.07, WOOD[1]!, BOARDS(0.4))
      around(7, 0.3, (x, y) =>
        k.bar('box', [x * 0.5, y * 0.5 + 0.06, z - 0.5], [x * 1.5, y * 1.5 + 0.06, z - 0.06], 0.05, TRUNK[1]!, MATTE),
      )
      k.put('drum', 0, 0.06, z, 0.76, 0.76, 0.44, rng.pick(WOOD), [-(0 + 8 * 10), 0.44, 0.34, 0.8]).put(
        'cone',
        0,
        0.06,
        z + 0.4,
        1.06,
        1.06,
        0.5,
        ROOF[0]!,
        SHAKES(0.9),
      )
      around(12, 0.5, (x, y) => k.put('box', x, y + 0.06, z, 0.028, 0.028, 0.16, WOOD[1]!))
      k.put('ring', 0, 0.06, z + 0.14, 1.04, 1.04, 0.03, WOOD[1]!)
      for (let i = 0; i < 13; i++) {
        const a = -2.7 + i * 0.27
        const r = 0.4 - i * 0.004
        k.put('box', Math.cos(a) * r, Math.sin(a) * r + 0.06, i * 0.1 + 0.02, 0.3, 0.12, 0.03, WOOD[i % 3]!, SMOOTH, a)
      }
      k.put('box', 0, -0.33, z, 0.15, 0.04, 0.3, '#ffcf78', lamp(2.2, 0.04))
      k.bar('box', [0.43, -0.32, z + 0.02], [0.43, -0.32, 0.26], 0.012, '#b89a68').put(
        'stub',
        0.43,
        -0.32,
        0.27,
        0.13,
        0.13,
        -0.12,
        WOOD[2]!,
        MATTE,
      )
      for (const [a, l, q] of [
        [0.4, 0.5, 2.4],
        [2.4, 0.46, 2.6],
        [4.4, 0.4, 2.76],
      ] as const) {
        k.bar(
          'cone',
          [0, 0.06, q - 0.1],
          [Math.cos(a) * l, 0.06 + Math.sin(a) * l, q + 0.06],
          0.07,
          TRUNK[1]!,
          BARK(0.6),
        )
      }
      fern(k, 0, 0.06, 2.95, 0.36)
    },
    { most: 4, shine: [[0, -0.7, 0, 0.6]] },
  ),
  lot(
    'Ranger station',
    1.55,
    1.2,
    1.5,
    1,
    (k) => {
      foot(k, 1.4, 1.02, STONE[1], 0.1, RUBBLE(0.6))
      k.put('box', -0.1, 0.14, 0.1, 1.02, 0.62, 0.16, STONE[0]!, RUBBLE(0.5)).put(
        'house',
        -0.1,
        0.14,
        0.26,
        1.0,
        0.6,
        0.36,
        '#7a5236',
        face(0, 8, 0.36, 0.3, 0.8),
      )
      gable(k, -0.1, 0.14, 0.62, 1.0, 0.6, 0.4, PINE, SHAKES(0.4), '#7a5236', UPRIGHT(0.2), 0, 0.13)
      k.put('box', -0.32, -0.28, 0.1, 0.56, 0.34, 0.03, WOOD[0]!, BOARDS(0.4))
      gable(k, -0.32, -0.24, 0.5, 0.36, 0.5, 0.26, PINE, SHAKES(0.4), '#7a5236', UPRIGHT(0.2), Math.PI / 2, 0.08)
      for (const x of [-0.54, -0.1]) {
        k.put('box', x, -0.4, -0.1, 0.08, 0.08, 0.62, STONE[0]!, RUBBLE(0.3))
      }
      door(k, -0.32, -0.17, 0.12, PINE, 0.19, 0.34)
      sign(k, -0.32, -0.44, 0.5, 0.42, 0.1)
      k.put('cyl', 0.56, -0.36, -0.2, 0.025, 0.025, 1.5, '#d8d2c2')
        .put('box', 0.68, -0.36, 1.08, 0.24, 0.014, 0.16, '#3f7a4a', moving(SMOOTH, 'sway'))
        .put('ball', 0.68, -0.37, 1.16, 0.09, 0.01, 0.09, GOLD)
      stack(k, 0.3, 0.3, 0.6, 0.68, 0.15, 0.15)
      sign(k, 0.3, -0.5, 0.12, 0.3, 0.12)
      k.put('box', 0.3, -0.48, -0.2, 0.05, 0.03, 0.34, WOOD[1]!)
      someone(k, -0.42, -0.34, 0.13, '#b8a878', 0.4, false, '#3d5a44').put(
        'tube',
        -0.42,
        -0.34,
        0.49,
        0.14,
        0.14,
        0.012,
        '#8a6a42',
        SMOOTH,
      )
    },
    { most: 1, shine: [[-0.32, -0.6, 0.3, 0.9]] },
  ),
  lot(
    'Timber lodge',
    2.0,
    1.4,
    2.35,
    1,
    (k) => {
      foot(k, 1.86, 1.26, STONE[1], 0.12, RUBBLE(0.6))
      k.put('box', 0, 0.16, 0.12, 1.5, 0.76, 0.3, STONE[0]!, RUBBLE(0.5))
      cabin(k, 0, 0.16, 0.4, 1.4, 0.7, 0.62, WOOD[1])
      gable(k, 0, 0.16, 1.0, 1.46, 0.76, 0.5, ROOF[0]!, SHAKES(0.85), WOOD[1]!, LOGWALL(0.3), 0, 0.14)
      // A great hall across the middle, all glass, so that the trees can look in.
      k.put('box', 0, -0.1, 0.12, 0.72, 0.9, 0.9, WOOD[0]!, UPRIGHT(0.3))
      gable(k, 0, -0.1, 1.0, 0.9, 0.72, 0.6, ROOF[2]!, SHAKES(0.8), WOOD[0]!, UPRIGHT(0.3), Math.PI / 2, 0.12)
      k.put('box', 0, -0.555, 0.5, 0.56, 0.03, 0.48, '#f6c070', LIT).put(
        'roof',
        0,
        -0.56,
        1.02,
        0.03,
        0.56,
        0.42,
        '#f6c070',
        LIT,
        Math.PI / 2,
      )
      for (const x of [-0.28, -0.09, 0.09, 0.28]) {
        k.put('box', x, -0.575, 0.14, 0.05, 0.05, x * x > 0.05 ? 0.9 : 1.14, WOOD[1]!, UPRIGHT(0.2))
      }
      k.put('box', 0, -0.575, 0.98, 0.66, 0.05, 0.05, WOOD[1]!, BOARDS(0.2))
      door(k, 0, -0.56, 0.12, '#a8442e', 0.3, 0.35)
      for (const s of [-1, 1]) {
        glass(k, s * 0.54, -0.2, 0.6, 0.2, 0.2)
        k.put('box', s * 0.54, -0.32, 0.46, 0.36, 0.22, 0.03, WOOD[0]!, BOARDS(0.4))
        rail(k, [s * 0.54 - 0.17, -0.42, 0.48], [s * 0.54 + 0.17, -0.42, 0.48], 3, 0.12)
        glass(k, s * 0.54, -0.22, 0.18, 0.18, 0.18)
      }
      stack(k, -0.8, 0.2, -0.4, 2.3, 0.26, 0.34)
      k.put('ball', 0, -0.62, 1.32, 0.12, 0.06, 0.12, '#8a5a3a')
      for (const s of [-1, 1]) {
        k.bar('bough', [s * 0.04, -0.62, 1.36], [s * 0.16, -0.64, 1.52], 0.16, CREAM)
      }
      sign(k, 0, -0.62, 1.06, 0.6, 0.12)
      steps(k, 0, -0.62, 0.12, 1, 0.5, STONE[2]!, ROCK(0.4))
      bear(k, -0.42, -0.58, 0.1, 0.4)
      bear(k, 0.42, -0.58, 0.1, 0.4)
    },
    {
      most: 1,
      shine: [
        [0, -0.8, 0.3, 1.3],
        [0.7, -0.6, 0.3, 0.6],
      ],
    },
  ),
  lot(
    'Burl shop',
    1.35,
    1.15,
    1.35,
    1,
    (k) => {
      foot(k, 1.2, 1.0, STONE[1], 0.06, RUBBLE(0.6))
      k.put('box', 0, 0.18, 0.06, 0.92, 0.52, 0.48, WOOD[0]!, UPRIGHT(0.5))
      gable(k, 0, 0.18, 0.54, 0.92, 0.52, 0.32, ROOF[1]!, SHAKES(0.9), WOOD[0]!, UPRIGHT(0.4), 0, 0.12)
      k.put('box', 0.14, -0.09, 0.16, 0.5, 0.03, 0.3, '#f4bd62', LIT)
      for (const x of [-0.11, 0.05, 0.22, 0.39]) {
        k.put('box', x, -0.1, 0.14, 0.03, 0.03, 0.34, PARK)
      }
      door(k, -0.28, -0.08, 0.06, PINE, 0.18, 0.34)
      k.put('box', 0, -0.2, 0.5, 1.02, 0.36, 0.035, ROOF[1]!, SHAKES(0.8), turned(0, 0.26))
      for (const x of [-0.46, 0.46]) {
        k.put('cyl', x, -0.34, -0.1, 0.06, 0.06, 0.56, TRUNK[0]!, BARK(0.3))
      }
      sign(k, 0, -0.38, 0.5, 0.8, 0.16)
      // Carved to order. Orders: bears.
      bear(k, -0.02, -0.28, 0.06, 0.42)
      bear(k, 0.2, -0.32, 0.06, 0.32, '#a87048')
      k.put('lumps', 0.36, -0.24, 0.02, 0.2, 0.18, 0.2, TRUNK[2]!, BARK(0.2))
      k.put('tube', -0.46, -0.3, 0.28, 0.34, 0.34, 0.05, TRUNK[0]!, BARK(0), turned(0, Math.PI / 2 - 0.12))
      bear(k, 0, 0.16, 0.86, 0.5, '#8a5a3a')
    },
    { most: 1, shine: [[0.1, -0.5, 0.3, 0.9]] },
  ),
  lot(
    'Kerf and Turf diner',
    1.55,
    1.2,
    1.5,
    1,
    (k) => {
      foot(k, 1.4, 1.06, STONE[1], 0.07, RUBBLE(0.5))
      k.put('box', 0, 0.14, 0.07, 1.16, 0.64, 0.5, '#8a3f30', UPRIGHT(0.3)).put(
        'box',
        0,
        -0.19,
        0.22,
        0.94,
        0.03,
        0.24,
        '#ffc870',
        [1.9, 0, 11.1, 0],
      )
      for (let i = 0; i < 6; i++) {
        k.put('box', -0.46 + i * 0.185, -0.205, 0.2, 0.025, 0.02, 0.28, CREAM)
      }
      k.put('wedge', 0, -0.32, 0.46, 1.06, 0.28, 0.1, FLANNEL[0]!, TARTAN(0))
      gable(k, 0, 0.14, 0.57, 1.16, 0.64, 0.24, ROOF[0]!, SHAKES(0.7), '#8a3f30', UPRIGHT(0.2), 0, 0.1)
      // Half a blade on the roof, and the special is always thin sliced.
      k.put('saw', 0, -0.12, 0.76, 1.0, 1.0, 0.03, '#c6ccd0', moving(IRON(0.1), 'saw'), FRONT).put(
        'box',
        0,
        -0.17,
        0.66,
        1.16,
        0.05,
        0.22,
        PARK,
        BOARDS(0.1),
      )
      board(k, 0, -0.19, 0.67, 1.1, 0.2, PARK, GOLD, 0, BOARDS(0))
      k.put('box', 0, -0.2, 0.89, 1.16, 0.02, 0.025, '#ff7a4a', lamp(5, 0.5))
      door(k, 0.44, -0.2, 0.07, CREAM, 0.18, 0.33)
      stack(k, -0.42, 0.34, 0.5, 0.7, 0.16, 0.16)
      for (const x of [-0.42, -0.16, 0.1]) {
        k.put('tube', x, -0.42, -0.05, 0.13, 0.13, 0.19, TRUNK[0]!, BARK(0.1))
      }
      someone(k, -0.16, -0.4, 0.1, FLANNEL[1]!, 2.9)
    },
    { most: 1, shine: [[0, -0.5, 0.4, 1.3]] },
  ),
  lot(
    'Chapel in the grove',
    1.15,
    1.55,
    2.5,
    1,
    (k) => {
      foot(k, 0.96, 1.3, STONE[1], 0.08, RUBBLE(0.7))
      k.put('house', 0, 0.2, 0.08, 0.7, 0.9, 0.52, OLD, face(3, 8, 0.52, 0.3, 0.8))
      gable(k, 0, 0.2, 0.58, 0.9, 0.7, 0.62, ROOF[0]!, SHAKES(0.9), OLD, UPRIGHT(0.6), Math.PI / 2, 0.1)
      k.put('box', 0, -0.32, 0.08, 0.34, 0.3, 1.14, OLD, UPRIGHT(0.7)).put(
        'box',
        0,
        -0.32,
        1.2,
        0.42,
        0.38,
        0.04,
        WOOD[1]!,
        BOARDS(0.3),
      )
      corners(0.28, 0.24, (x, y) => k.put('box', x, y - 0.32, 1.22, 0.05, 0.05, 0.26, WOOD[1]!, MATTE))
      k.put('dome', 0, -0.32, 1.28, 0.15, 0.15, 0.22, '#c8a03c', COPPER(0.1))
        .put('spire', 0, -0.32, 1.46, 0.44, 0.4, 0.82, ROOF[1]!, SHAKES(0.9))
        .put('box', 0, -0.32, 2.2, 0.02, 0.02, 0.2, GOLD)
        .put('box', 0, -0.32, 2.3, 0.1, 0.02, 0.02, GOLD)
      k.put('arch', 0, -0.47, 0.08, 0.3, 0.06, 0.44, WOOD[1]!, SMOOTH)
        .put('box', 0, -0.475, 0.08, 0.2, 0.04, 0.33, '#7a3026', UPRIGHT(0.1))
        .put('tube', 0, -0.46, 0.78, 0.2, 0.2, 0.04, '#e8a03a', LIT, FRONT)
      steps(k, 0, -0.52, 0.08, 2, 0.36, STONE[2]!, ROCK(0.4))
    },
    { most: 1, shine: [[0, -0.75, 0.2, 0.7]] },
  ),
  lot(
    'Grove school',
    1.35,
    1.2,
    1.6,
    1,
    (k) => {
      foot(k, 1.2, 1.04, STONE[1], 0.07, RUBBLE(0.5))
      k.put('house', 0, 0.16, 0.07, 1.0, 0.64, 0.5, '#a8402f', face(0, 8, 0.5, 0.3, 0.7))
      gable(k, 0, 0.16, 0.57, 1.0, 0.64, 0.38, ROOF[1]!, SHAKES(0.7), '#a8402f', UPRIGHT(0.2), 0, 0.1)
      k.put('box', 0, -0.2, 0.07, 0.36, 0.2, 0.52, '#a8402f', UPRIGHT(0.2))
      gable(k, 0, -0.2, 0.58, 0.2, 0.36, 0.24, ROOF[1]!, SHAKES(0.6), CREAM, UPRIGHT(0), Math.PI / 2, 0.06)
      door(k, 0, -0.3, 0.07, CREAM, 0.2, 0.34)
      corners(0.18, 0.18, (x, y) => k.put('box', x, y + 0.16, 0.86, 0.035, 0.035, 0.28, CREAM))
      k.put('dome', 0, 0.16, 0.96, 0.12, 0.12, 0.18, '#c8a03c', COPPER(0)).put(
        'spire',
        0,
        0.16,
        1.12,
        0.32,
        0.32,
        0.24,
        ROOF[1]!,
        SHAKES(0.6),
      )
      board(k, 0, -0.33, 0.46, 0.34, 0.1, CREAM, '#33302c')
      steps(k, 0, -0.32, 0.07, 1, 0.3, STONE[2]!, ROCK(0.4))
      // The swing is older than the school.
      for (const s of [-1, 1]) {
        k.bar('cyl', [0.44 + s * 0.12, -0.4, -0.1], [0.44 + s * 0.05, -0.32, 0.44], 0.03, WOOD[1]!)
      }
      k.bar('cyl', [0.36, -0.32, 0.44], [0.52, -0.32, 0.44], 0.03, WOOD[1]!).put(
        'box',
        0.44,
        -0.32,
        0.43,
        0.09,
        0.05,
        -0.3,
        '#b89a68',
        moving(SMOOTH, 'sway'),
      )
    },
    { most: 1 },
  ),
  lot(
    'Loggers row',
    2.1,
    1.05,
    1.3,
    2,
    (k) => {
      foot(k, 2.0, 0.9, STONE[1], 0.07, RUBBLE(0.6))
      for (const [i, c = ''] of [WOOD[0], '#7c8a74', OLD].entries()) {
        const x = (i - 1) * 0.64
        k.put('house', x, 0.12, 0.07, 0.6, 0.56, 0.48 + (i % 2) * 0.05, c, face(0, 8, 0.48, 0.32, 0.7))
        gable(
          k,
          x,
          0.12,
          0.55 + (i % 2) * 0.05,
          0.56,
          0.6,
          0.38,
          ROOF[i]!,
          SHAKES(0.85),
          c,
          UPRIGHT(0.4),
          Math.PI / 2,
          0.07,
        )
        door(k, x - 0.13, -0.17, 0.07, [PINE, '#a8442e', '#d8a83a'][i]!, 0.16, 0.31)
        glass(k, x, -0.17, 0.66 + (i % 2) * 0.05, 0.14, 0.15, 0, CREAM)
      }
      k.put('box', 0, -0.31, 0.06, 1.96, 0.26, 0.03, WOOD[1]!, BOARDS(0.6))
      for (let i = 0; i < 5; i++) {
        k.put('cyl', -0.92 + i * 0.46, -0.41, -0.1, 0.05, 0.05, 0.52, TRUNK[0]!, BARK(0.3))
      }
      k.put('box', 0, -0.31, 0.42, 2.0, 0.3, 0.03, ROOF[1]!, SHAKES(0.9), turned(0, 0.2))
      k.put('cyl', 0.32, 0.12, 0.8, 0.07, 0.07, 0.42, BLACK, IRON(0.5)).fume(0.32, 0.12, 1.26, 0.26)
      // Boots stay outside. All of them.
      for (let i = 0; i < 7; i++) {
        k.put('box', -0.6 + i * 0.09, -0.24, 0.09, 0.045, 0.09, 0.05, i % 2 !== 0 ? '#5a3a28' : '#33302c', SMOOTH)
      }
    },
    { most: 3 },
  ),
  lot(
    'Sawdust bakery',
    1.15,
    1.05,
    1.35,
    1,
    (k) => {
      foot(k, 1.0, 0.92, STONE[1], 0.07, RUBBLE(0.5))
      k.put('box', 0, 0.12, 0.07, 0.84, 0.6, 0.5, CREAM, LIME(0.3))
      for (const x of [-0.4, 0, 0.4]) {
        k.put('box', x, -0.185, 0.07, 0.05, 0.03, 0.5, WOOD[1]!, UPRIGHT(0.2))
      }
      gable(k, 0, 0.12, 0.57, 0.84, 0.6, 0.36, ROOF[2]!, SHAKES(0.8), CREAM, LIME(0.2), 0, 0.1)
      door(k, -0.2, -0.19, 0.07, '#a8442e', 0.18, 0.33)
      k.put('box', 0.2, -0.19, 0.2, 0.3, 0.03, 0.26, '#ffc870', [1.9, 0, 11.1, 0]).put(
        'wedge',
        0.1,
        -0.3,
        0.45,
        0.68,
        0.22,
        0.09,
        '#d8a83a',
        [0, 0, 3.8, 0],
      )
      stack(k, 0.3, 0.3, 0.5, 0.74, 0.18, 0.18)
      k.put('box', 0, 0.12, 0.86, 0.05, 0.4, 0.16, WOOD[1]!)
      for (const [i, s] of [0.36, 0.46, 0.36].entries()) {
        k.put('ball', (i - 1) * 0.17, 0, 1.06, 0.26, 0.2, s * 0.6, '#d8964a', [0, 0, 0.5, 0])
      }
      k.put('box', 0.24, -0.38, 0.05, 0.36, 0.16, 0.14, WOOD[0]!, BOARDS(0.2))
      row(4, 0.26, (x) => k.put('ball', 0.24 + x, -0.38, 0.22, 0.085, 0.13, 0.08, '#c8843c'))
    },
    { most: 1, shine: [[0.2, -0.5, 0.2, 0.8]] },
  ),
  lot('Canvas roundhouse', 1.05, 1.05, 1.15, 2, (k) => {
    k.put('tube', 0, 0, -0.5, 1.0, 1.0, 0.6, WOOD[1]!, BOARDS(0.5))
      .put('tube', 0, 0.02, 0.1, 0.82, 0.82, 0.36, '#e6dcc4', LIME(0))
      .put('cone', 0, 0.02, 0.45, 0.98, 0.98, 0.4, '#d8ccae', LIME(0.1))
      .put('ball', 0, 0.02, 0.82, 0.18, 0.18, 0.1, '#ffd890', lamp(3, 0.08))
    around(10, 0.42, (x, y) => k.put('box', x, y + 0.02, 0.1, 0.03, 0.03, 0.36, WOOD[0]!))
    k.put('ring', 0, 0.02, 0.42, 0.86, 0.86, 0.03, '#b5342c')
    door(k, 0, -0.4, 0.1, '#b5342c', 0.18, 0.32)
    for (const a of [-2.4, -0.75, 0.5]) {
      k.put(
        'box',
        Math.cos(a) * 0.405,
        Math.sin(a) * 0.405 + 0.02,
        0.2,
        0.16,
        0.03,
        0.14,
        '#f4bd62',
        LIT,
        a + Math.PI / 2,
      )
    }
    k.put('cyl', 0.22, 0.2, 0.5, 0.06, 0.06, 0.52, BLACK, IRON(0.4))
      .put('cone', 0.22, 0.2, 1.02, 0.12, 0.12, 0.06, BLACK)
      .fume(0.22, 0.2, 1.1, 0.24)
    steps(k, 0, -0.46, 0.1, 1, 0.28, WOOD[0]!, BOARDS(0.4))
  }),
]

const wonders = [
  thing(
    'The Drive-Through Giant',
    'flat',
    1.75,
    5.0,
    1,
    (k) => {
      k.put('gate', 0, 0.2, -0.05, 2.6, 2.6, 4.7, TRUNK[0]!, BARK(0.6))
      k.put('box', 0, 0, -0.3, 0.86, 3.3, 0.315, '#7a6248', EARTH(0.8))
      // It lost its top to lightning, and half a dozen trucks to the sign.
      for (const [a, r, h, s] of [
        [0.3, 0.34, 0.5, 0.36],
        [1.6, 0.4, 0.3, 0.3],
        [2.9, 0.3, 0.62, 0.4],
        [4.2, 0.4, 0.36, 0.34],
        [5.3, 0.2, 0.44, 0.36],
      ] as const) {
        k.put('shard', Math.cos(a) * r, 0.2 + Math.sin(a) * r, 4.4, s, s, 0.3 + h * 0.5, TRUNK[1]!, BARK(0.3), a)
      }
      for (const [a, z, l] of [
        [-0.5, 2.6, 0.7],
        [0.9, 3.0, 0.8],
        [2.5, 2.4, 0.76],
        [3.9, 3.3, 0.7],
        [5.0, 3.7, 0.66],
        [1.7, 3.9, 0.6],
      ] as const) {
        limb(k, 0, 0.2, a, z, 0.72, l)
      }
      for (const s of [-1, 1]) {
        k.put('cyl', s * 0.56, -1.14, -0.4, 0.13, 0.13, 1.9, TRUNK[1]!, BARK(0.4))
      }
      k.put('box', 0, -1.14, 1.38, 1.36, 0.12, 0.1, WOOD[1]!, BOARDS(0.4))
      sign(k, 0, -1.17, 1.44, 0.96, 0.2)
      sign(k, 0, -1.17, 1.28, 0.6, 0.11)
      for (const s of [-1, 1]) {
        k.put('ball', s * 0.56, -1.24, 1.26, 0.12, 0.12, 0.14, '#ffd890', lamp(6, 0.2))
        fern(k, s * 1.1, -0.96, -0.03, 0.6, s)
        fern(k, s * 1.32, 0.7, -0.03, 0.5, s)
      }
      // Six thousand visitors a day, and one ticket window.
      k.put('box', 1.18, -1.2, -0.3, 0.4, 0.36, 0.72, WOOD[0]!, UPRIGHT(0.4)).put(
        'box',
        1.18,
        -1.385,
        0.17,
        0.24,
        0.02,
        0.17,
        '#f4bd62',
        LIT,
      )
      gable(k, 1.18, -1.2, 0.42, 0.36, 0.4, 0.2, ROOF[0]!, SHAKES(0.8), WOOD[0]!, UPRIGHT(0.4), Math.PI / 2, 0.07)
      someone(k, 0.86, -1.42, 0, FLANNEL[2]!, 1.2)
      someone(k, 0.7, -1.5, 0, FLANNEL[3]!, 0.9, true)
    },
    {
      most: 1,
      shine: [
        [0, -1.4, 0.4, 1.4],
        [0, 0.2, 0.4, 0.8],
      ],
    },
  ),
  thing(
    'Tree-house village',
    'flat',
    2.5,
    5.0,
    1,
    (k) => {
      const T: Array<[number, number, number, number]> = [
        [-1.3, -0.3, 1.5, 4.8],
        [1.1, -0.7, 1.4, 4.4],
        [0.35, 1.25, 1.6, 5.2],
      ]
      for (const [i, [x, y, w, h]] of T.entries()) {
        k.put('bole', x, y, -0.4, w, w, h, TRUNK[i]!, BARK(0.65), i * 2)
        for (const [a, q] of [
          [0.4, 0.76],
          [2.1, 0.82],
          [3.9, 0.79],
          [5.4, 0.86],
        ] as const) {
          limb(k, x, y, a + i, h * q - 0.3, 0.34, 0.56, i % 2 !== 0 ? '#3f6238' : '#486a3a')
        }
        k.put('leaf', x, y, h - 0.9, 1.3, 1.2, 0.8, '#44683c').put(
          'leaf',
          x + 0.06,
          y,
          h - 0.5,
          0.86,
          0.8,
          0.84,
          '#3f6238',
          MATTE,
          1,
        )
      }
      perch(k, T[0]![0], T[0]![1], -1.9, 0.72, 1.5, 0.4, 1, WOOD[0], ROOF[0])
      perch(k, T[1]![0], T[1]![1], -1.2, 0.7, 2.0, 0.36, 0.95, '#7f8a78', ROOF[1])
      perch(k, T[2]![0], T[2]![1], -1.7, 0.78, 2.7, 0.4, 1, WOOD[2], ROOF[2])
      perch(k, T[1]![0], T[1]![1], 0.5, 0.7, 1.1, 0.36, 0.8, OLD, ROOF[0])
      perch(k, T[0]![0], T[0]![1], 2.3, 0.7, 2.5, 0.36, 0.8, '#a8402f', ROOF[1])
      bridge(k, [-1.0, -0.98, 1.5], [0.86, -1.36, 2.0], 0.22)
      bridge(k, [-1.05, -0.2, 2.1], [0.05, 0.62, 2.7], 0.14)
      bridge(k, [0.72, 0.72, 2.7], [1.24, -0.2, 2.06], 0.12)
      // The way up: a bucket, or good knees.
      for (let i = 0; i < 15; i++) {
        const a = 1.2 + i * 0.22
        k.put(
          'box',
          T[0]![0] + Math.cos(a) * 0.44,
          T[0]![1] + Math.sin(a) * 0.44,
          i * 0.1,
          0.5,
          0.13,
          0.03,
          WOOD[i % 3]!,
          SMOOTH,
          a,
        )
      }
      k.bar('box', [1.6, -1.5, 2.4], [1.6, -1.5, 0.3], 0.014, '#b89a68')
        .put('stub', 1.6, -1.5, 0.32, 0.26, 0.26, -0.24, WOOD[2]!, MATTE)
        .bar('box', [1.2, -1.2, 2.44], [1.66, -1.54, 2.44], 0.06, WOOD[1]!)
      rope(k, [-1.5, -1.2, 1.66], [1.4, -1.5, 2.16], 0.5, 0.012, '#33302c', 14, (x, y, z, i) =>
        k.put('ball', x, y, z - 0.05, 0.08, 0.08, 0.1, ['#ffd86a', '#ff9a4a', '#ffe8b0'][i % 3]!, lamp(5, 0.2)),
      )
      fire(k, 0.1, -0.5, 0, 0.3)
      around(7, 0.26, (x, y, a, i) =>
        k.put('cobble', x + 0.1, y - 0.5, -0.06, 0.14, 0.12, 0.13, STONE[i % 3]!, ROCK(0.2), a),
      )
      someone(k, 0.42, -0.72, 0, FLANNEL[0]!, -2.4)
      someone(k, -0.2, -0.76, 0, FLANNEL[1]!, 2.6, true)
      for (const [x, y] of [
        [-1.9, 0.5],
        [1.7, 0.4],
        [-0.4, 1.5],
        [0.9, -1.6],
      ] as const) {
        fern(k, x, y, -0.03, 0.54, x)
      }
    },
    {
      most: 1,
      shine: [
        [0.1, -0.5, 0, 1.4],
        [-1.4, -1.1, 0, 0.9],
        [1.3, -1.4, 0, 0.9],
        [0.3, 0.5, 0, 0.6],
      ],
    },
  ),
  thing(
    'The Big Kerf sawmill',
    'flat',
    2.6,
    3.0,
    1,
    (k) => {
      k.put('box', 0.3, 0, -0.5, 3.6, 2.2, 0.58, STONE[1]!, RUBBLE(0.5)).put(
        'box',
        0.3,
        0,
        0.08,
        3.5,
        2.1,
        0.04,
        WOOD[1]!,
        BOARDS(0.6),
      )
      for (const x of [-1.3, -0.4, 0.5, 1.4]) {
        for (const y of [-0.74, 0.8]) {
          post(k, x, y, 0.1, 1.24, 0.09, WOOD[1]!, 'box', UPRIGHT(0.4))
        }
      }
      for (const y of [-0.74, 0.8]) {
        k.put('box', 0.05, y, 1.18, 3.0, 0.1, 0.12, WOOD[1]!, BOARDS(0.4))
      }
      for (const x of [-1.3, -0.4, 0.5, 1.4]) {
        k.bar('box', [x, -0.74, 0.9], [x, -0.34, 1.24], 0.05, WOOD[1]!).bar(
          'box',
          [x, 0.8, 0.9],
          [x, 0.4, 1.24],
          0.05,
          WOOD[1]!,
        )
      }
      gable(k, 0.05, 0.03, 1.28, 2.9, 1.56, 0.62, ROOF[1]!, SHAKES(0.9), OLD, UPRIGHT(0.7), 0, 0.16)
      sign(k, 0.05, -0.92, 1.26, 1.9, 0.24)
      // The log goes in on the left. What comes out on the right is a little less than what went in.
      for (const y of [-0.42, -0.02]) {
        k.put('box', 0.1, y, 0.12, 3.2, 0.04, 0.04, '#5a5f62', IRON(0.4))
      }
      k.put('box', -0.55, -0.2, 0.16, 1.5, 0.5, 0.07, '#a8402f', BOARDS(0.4))
      log(k, -1.4, -0.3, 0.2, 0.56, 1.56, 0, 0.3)
      k.put('box', 0.42, -0.12, 0.17, 0.5, 0.05, 0.5, WOOD[2]!, BOARDS(0))
        .put('saw', 0.3, -0.05, 0.62, 1.05, 1.05, 0.025, '#ccd2d6', moving(IRON(0), 'saw'), FRONT)
        .put('box', 0.3, 0.1, 0.12, 0.3, 0.2, 0.5, '#3d5a44', IRON(0.3))
        .put('tube', 1.0, 0.5, 0.56, 0.7, 0.7, 0.08, '#7a3a2c', moving(IRON(0.3), 'belt'), FRONT)
        .bar('box', [0.34, 0.18, 0.74], [0.98, 0.46, 0.9], 0.05, BLACK)
        .bar('box', [0.34, 0.18, 0.52], [0.98, 0.46, 0.24], 0.05, BLACK)
      for (const [i, x] of [0.9, 1.35].entries()) {
        for (let j = 0; j < 5 - i; j++) {
          k.put('box', x + 0.1, -0.5, 0.12 + j * 0.055, 0.4, 0.6, 0.045, WOOD[(i + j) % 3]!, BOARDS(0))
        }
      }
      k.put('heap', 0.3, -1.0, -0.05, 1.0, 0.7, 0.42, '#b88448', EARTH(1))
      someone(k, -0.1, -0.66, 0.12, FLANNEL[0]!, 0.2)
      someone(k, 0.86, -0.02, 0.12, FLANNEL[3]!, -1.3)
      // The burner: a mill eats its own chips.
      k.put('cone', 1.72, 1.1, -0.2, 1.24, 1.24, 3.1, '#7a4a38', IRON(0.85))
        .put('dome', 1.72, 1.1, 2.3, 0.44, 0.44, 0.5, '#ff8a3a', lamp(3, 0.3))
        .put('stub', 1.72, 1.1, 1.9, 0.44, 0.44, 0.42, '#6a4234', IRON(0.8))
        .fume(1.72, 1.1, 2.6, 0.7)
        .bar('box', [1.0, 0.5, 0.7], [1.6, 1.0, 1.6], 0.12, OLD, BOARDS(0.6))
        .put('arch', 1.72, 0.55, -0.1, 0.4, 0.2, 0.5, BLACK, SMOOTH)
      // The pond, with tomorrow in it.
      k.put('cobble', -1.75, -0.75, -0.42, 1.6, 1.5, 0.5, '#5a4636', EARTH(0.5)).put(
        'tube',
        -1.75,
        -0.75,
        -0.02,
        1.36,
        1.26,
        0.11,
        '#3a5a4c',
        POND(),
      )
      for (const [x, y, a, l] of [
        [-2.25, -0.55, 0.3, 0.8],
        [-2.1, -1.0, 0.1, 0.9],
        [-1.6, -0.3, -0.2, 0.6],
      ] as const) {
        log(k, x, y, -0.02, 0.2, l, a, 0.2, TRUNK[2])
      }
      someone(k, -1.7, -0.82, 0.18, FLANNEL[1]!, -0.4).bar(
        'cyl',
        [-1.62, -0.88, 0.4],
        [-1.28, -1.1, 0.02],
        0.014,
        WOOD[2]!,
      )
      k.bar('box', [-1.7, -0.3, 0.06], [-1.2, -0.28, 0.24], 0.16, WOOD[0]!, BOARDS(0.4))
    },
    {
      most: 1,
      shine: [
        [0.2, -0.9, 0.5, 1.4],
        [1.72, 0.9, 0.3, 1.0],
        [-0.9, -0.9, 0.5, 0.7],
      ],
    },
  ),
  thing(
    'Ranger tower',
    'flat',
    1.0,
    4.4,
    1,
    (k) => {
      const top = 2.7
      corners(1.3, 1.3, (x, y) => {
        k.bar('box', [x, y, -0.4], [x * 0.56, y * 0.56, top], 0.1, WOOD[1]!, [0, 0, 24.8, 2.5])
        k.put('cobble', x, y, -0.2, 0.3, 0.3, 0.3, STONE[0]!, ROCK(0.5))
      })
      for (let i = 0; i < 4; i++) {
        const [z, z1] = [i * 0.68, (i + 1) * 0.68]
        const [r, r1] = [0.65 * (1 - 0.163 * i), 0.65 * (1 - 0.163 * (i + 1))]
        for (let j = 0; j < 4; j++) {
          const a = (j * Math.PI) / 2
          const at = (s: number, q: number, h: number): [number, number, number] => [
            Math.cos(a) * s * q + Math.sin(a) * q,
            Math.sin(a) * s * q - Math.cos(a) * q,
            h,
          ]
          k.bar('box', at(-1, r, z), at(1, r1, z1), 0.04, WOOD[0]!)
            .bar('box', at(1, r, z), at(-1, r1, z1), 0.04, WOOD[0]!)
            .bar('box', at(-1, r1, z1), at(1, r1, z1), 0.05, WOOD[0]!)
        }
      }
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 6; j++) {
          const u = (j + 0.5) / 6 - 0.5
          k.put(
            'box',
            (i % 2 !== 0 ? -u : u) * 0.7,
            i % 2 !== 0 ? 0.16 : -0.16,
            i * 0.67 + j * 0.112,
            0.13,
            0.26,
            0.025,
            WOOD[2]!,
            SMOOTH,
          )
          if (j === 0) {
            for (const q of [-0.12, 0.12]) {
              k.bar(
                'box',
                [(i % 2 !== 0 ? 1 : -1) * 0.36, (i % 2 !== 0 ? 0.16 : -0.16) + q, i * 0.67 - 0.03],
                [(i % 2 !== 0 ? -1 : 1) * 0.36, (i % 2 !== 0 ? 0.16 : -0.16) + q, i * 0.67 + 0.64],
                0.035,
                WOOD[1]!,
              ).put('box', (i % 2 !== 0 ? -1 : 1) * 0.42, 0, i * 0.67 + 0.63, 0.2, 0.62, 0.03, WOOD[1]!, BOARDS(0.3))
            }
          }
        }
      }
      k.put('box', 0, 0, top - 0.02, 1.34, 1.34, 0.07, WOOD[1]!, BOARDS(0.5))
        .put('box', 0, 0, top + 0.05, 0.86, 0.86, 0.2, WOOD[0]!, UPRIGHT(0.4))
        .put('box', 0, 0, top + 0.25, 0.82, 0.82, 0.26, '#ffcf80', LIT)
      corners(0.84, 0.84, (x, y) => k.put('box', x, y, top + 0.05, 0.06, 0.06, 0.5, PARK, MATTE))
      for (const s of [-1, 1]) {
        for (const u of [-0.14, 0.14]) {
          k.put('box', u, s * 0.415, top + 0.25, 0.025, 0.02, 0.26, PARK).put(
            'box',
            s * 0.415,
            u,
            top + 0.25,
            0.02,
            0.025,
            0.26,
            PARK,
          )
        }
      }
      k.put('hip', 0, 0, top + 0.5, 1.24, 1.24, 0.46, ROOF[0]!, SHAKES(0.7))
        .put('box', 0, 0, top + 0.9, 0.03, 0.03, 0.74, '#d8d2c2')
        .put('box', 0.13, 0, top + 1.42, 0.26, 0.014, 0.17, '#3f7a4a', moving(SMOOTH, 'sway'))
        .put('ball', 0, 0, top + 0.98, 0.09, 0.09, 0.09, '#ff5a3a', lamp(8, 0.4))
      for (const [a, b] of [
        [
          [-0.64, -0.64],
          [0.64, -0.64],
        ],
        [
          [0.64, -0.64],
          [0.64, 0.64],
        ],
        [
          [0.64, 0.64],
          [-0.64, 0.64],
        ],
        [
          [-0.64, 0.64],
          [-0.64, -0.64],
        ],
      ] as const) {
        rail(k, [a[0], a[1], top + 0.05], [b[0], b[1], top + 0.05], 6)
      }
      someone(k, 0.4, -0.54, top + 0.05, '#b8a878', 0.2, false, PINE).put(
        'tube',
        0.4,
        -0.54,
        top + 0.41,
        0.14,
        0.14,
        0.012,
        '#8a6a42',
        SMOOTH,
      )
      sign(k, 0, -0.68, 0.3, 0.7, 0.16)
    },
    {
      most: 1,
      shine: [
        [0, 0, 2.8, 1.2],
        [0, -0.8, 0, 0.6],
      ],
    },
  ),
  thing(
    'Stump dance hall',
    'flat',
    2.0,
    2.2,
    1,
    (k) => {
      // It took nine days to cut and one evening to find a fiddler.
      k.put('bole', 0, 0, -0.5, 3.7, 3.7, 1.0, TRUNK[0]!, BARK(0.7)).put(
        'tube',
        0,
        0,
        -0.3,
        2.5,
        2.5,
        0.94,
        TRUNK[0]!,
        BARK(0.05),
      )
      around(
        6,
        1.18,
        (x, y, a, i) => {
          k.put('cyl', x, y, 0.5, 0.06, 0.06, 1.3, WOOD[1]!, MATTE).put(
            'ball',
            x,
            y,
            1.8,
            0.12,
            0.12,
            0.14,
            '#ffd890',
            lamp(6, 0.2),
          )
          rope(
            k,
            [x, y, 1.78],
            [Math.cos(a + 1.047) * 1.18, Math.sin(a + 1.047) * 1.18, 1.78],
            0.16,
            0.012,
            BLACK,
            7,
            (u, v, w, j) =>
              k.put(
                'ball',
                u,
                v,
                w - 0.05,
                0.075,
                0.075,
                0.09,
                ['#ff9a4a', '#ffe08a', '#e8604a'][(i + j) % 3]!,
                lamp(5, 0.25),
              ),
          )
        },
        0.52,
      )
      k.put('box', 0, 0.86, 0.63, 0.9, 0.44, 0.14, WOOD[0]!, BOARDS(0.3))
      for (const s of [-1, 1]) {
        k.put('box', s * 0.42, 1.04, 0.63, 0.07, 0.07, 0.9, WOOD[1]!, UPRIGHT(0.3))
      }
      gable(k, 0, 0.92, 1.46, 0.44, 0.84, 0.26, ROOF[0]!, SHAKES(0.8), WOOD[0]!, UPRIGHT(0.4), Math.PI / 2, 0.1)
      sign(k, 0, 0.66, 1.4, 0.8, 0.14)
      someone(k, -0.22, 0.82, 0.77, FLANNEL[2]!).bar('box', [-0.28, 0.76, 1.0], [-0.1, 0.7, 1.05], 0.06, '#a8602c')
      someone(k, 0.06, 0.84, 0.77, FLANNEL[3]!).put('ball', 0.06, 0.76, 0.96, 0.17, 0.08, 0.2, '#b8743a')
      barrel(k, 0.3, 0.84, 0.77, 0.15)
      someone(k, 0.3, 0.94, 0.77, '#e8dcc0', 0, true)
      for (const [i, [x, y, a]] of (
        [
          [-0.5, 0.1, 0.8],
          [-0.34, -0.04, 3.9],
          [0.4, 0.16, -0.6],
          [0.55, 0.02, 2.5],
          [-0.1, -0.56, 1.9],
          [0.1, -0.6, 5],
          [-0.75, -0.5, 0.2],
          [0.72, -0.55, 3],
        ] satisfies Array<[number, number, number]>
      ).entries()) {
        someone(
          k,
          x,
          y,
          0.64,
          [...FLANNEL, '#d8a0b0', '#efe4cc'][i % 6]!,
          a,
          i % 3 !== 0,
          i % 2 !== 0 ? '#7a3f5a' : '#33415c',
        )
      }
      for (let i = 0; i < 6; i++) {
        k.put('box', 0, -1.84 + i * 0.11, -0.3, 0.56, 0.12, 0.38 + i * 0.1, WOOD[i % 3]!, BOARDS(0.2))
      }
      for (const s of [-1, 1]) {
        k.bar('box', [s * 0.3, -1.8, 0.3], [s * 0.3, -1.22, 0.86], 0.04, WOOD[1]!).bar(
          'box',
          [s * 0.3, -1.78, -0.1],
          [s * 0.3, -1.78, 0.3],
          0.05,
          WOOD[1]!,
        )
      }
      board(k, 0.72, -1.6, 0.1, 0.4, 0.24, PARK, GOLD, 0, BOARDS(0))
      k.put('box', 0.72, -1.58, -0.2, 0.05, 0.03, 0.32, WOOD[1]!)
      for (const [x, y] of [
        [-1.3, -1.1],
        [1.45, -0.8],
        [-1.6, 0.5],
        [1.4, 1.1],
      ] as const) {
        fern(k, x, y, -0.02, 0.5, x)
      }
    },
    {
      most: 1,
      shine: [
        [0, 0, 0.6, 1.9],
        [0, -1.5, 0.2, 0.9],
      ],
    },
  ),
  thing(
    'Logging train on the trestle',
    'flat',
    2.7,
    2.5,
    1,
    (k) => {
      const Z = 1.1
      for (let i = 0; i < 8; i++) {
        const x = -2.45 + i * 0.7
        for (const s of [-1, 1]) {
          k.bar('box', [x, s * 0.52, -0.4], [x, s * 0.17, Z - 0.1], 0.09, WOOD[1]!, [0, 0, 24.8, 2.5])
        }
        for (const z of [0.18, 0.6]) {
          k.put('box', x, 0, z, 0.06, 1.0 - z * 0.62, 0.07, WOOD[0]!, BOARDS(0.5))
        }
        k.put('box', x, 0, Z - 0.12, 0.1, 0.6, 0.09, WOOD[1]!, BOARDS(0.4))
        if (i < 7) {
          for (const s of [-1, 1]) {
            k.bar(
              'box',
              [x, s * (i % 2 !== 0 ? 0.26 : 0.46), i % 2 !== 0 ? 0.8 : 0.06],
              [x + 0.7, s * (i % 2 !== 0 ? 0.46 : 0.26), i % 2 !== 0 ? 0.06 : 0.8],
              0.05,
              WOOD[0]!,
            )
          }
        }
      }
      k.put('box', 0, 0, Z - 0.04, 5.3, 0.4, 0.05, WOOD[1]!, BOARDS(0.6))
      for (let i = 0; i < 26; i++) {
        k.put('box', -2.55 + i * 0.204, 0, Z, 0.08, 0.56, 0.04, WOOD[i % 3]!, SMOOTH)
      }
      for (const s of [-1, 1]) {
        k.put('box', 0, s * 0.15, Z + 0.035, 5.3, 0.03, 0.035, '#8a8f92', IRON(0.3))
      }
      // The engine climbs like a goat and is about as quiet.
      const W = Z + 0.07
      const wheel = (x: number, r: number, c = '#8a2f26') => {
        for (const s of [-1, 1]) {
          k.put('tube', x, s * 0.17 + 0.015, W + r, r * 2, r * 2, 0.03, c, moving(IRON(0.2), 'belt'), FRONT)
        }
      }
      for (const x of [1.0, 1.2, 1.86, 2.06]) {
        wheel(x, 0.085)
      }
      k.put('box', 1.52, 0, W + 0.12, 1.36, 0.3, 0.07, BLACK, IRON(0.3))
        .put('tube', 1.44, 0, W + 0.36, 0.3, 0.3, 0.74, PINE, IRON(0.15), ALONG)
        .put('tube', 2.16, 0, W + 0.36, 0.31, 0.31, 0.06, BLACK, IRON(0.1), ALONG)
        .put('tube', 2.2, 0, W + 0.36, 0.13, 0.13, 0.05, GOLD, COPPER(0), ALONG)
      for (const x of [1.6, 1.84, 2.06]) {
        k.put('ring', x, 0, W + 0.36, 0.32, 0.32, 0.03, GOLD, COPPER(0), ALONG)
      }
      k.put('cyl', 2.02, 0, W + 0.48, 0.1, 0.1, 0.24, BLACK, IRON(0.1))
        .put('cone', 2.02, 0, W + 0.92, 0.27, 0.27, -0.26, BLACK, IRON(0.1))
        .put('stub', 2.02, 0, W + 0.9, 0.28, 0.28, 0.05, BLACK, IRON(0.3))
        .fume(2.02, 0, W + 1.0, 0.5)
        .put('dome', 1.74, 0, W + 0.48, 0.15, 0.15, 0.24, GOLD, COPPER(0))
        .put('box', 2.16, 0, W + 0.5, 0.09, 0.1, 0.14, BLACK)
        .put('tube', 2.22, 0, W + 0.59, 0.085, 0.085, 0.03, '#fff0c0', lamp(8, 0.5), ALONG)
      k.put('box', 1.24, 0, W + 0.18, 0.4, 0.38, 0.22, PINE, IRON(0.15))
      corners(0.36, 0.34, (x, y) => k.put('box', 1.24 + x, y, W + 0.4, 0.035, 0.035, 0.24, PINE))
      k.put('vault', 1.24, 0, W + 0.63, 0.52, 0.46, 0.08, '#8a2f26', IRON(0.3))
      for (let i = 0; i < 3; i++) {
        k.put(
          'cyl',
          1.5 + i * 0.1,
          -0.2,
          W + 0.24,
          0.08,
          0.08,
          0.2,
          i % 2 !== 0 ? '#6a6f72' : '#8a8f92',
          moving(METAL, 'bob'),
        )
      }
      k.bar('cyl', [0.96, -0.19, W + 0.1], [2.1, -0.19, W + 0.1], 0.03, '#a8acb0', METAL).put(
        'wedge',
        2.3,
        0,
        W + 0.0,
        0.3,
        0.14,
        0.12,
        '#8a2f26',
        IRON(0.2),
        -Math.PI / 2,
      )
      someone(k, 1.2, -0.06, W + 0.24, FLANNEL[1]!, 1.57)
      for (const [i, x] of [0.35, -0.75, -1.85].entries()) {
        for (const u of [-0.3, 0.3]) {
          wheel(x + u, 0.075, BLACK)
          k.put('box', x + u, 0, W + 0.16, 0.1, 0.42, 0.06, BLACK, IRON(0.4))
          for (const s of [-1, 1]) {
            k.put('box', x + u, s * 0.2, W + 0.2, 0.04, 0.03, 0.22, BLACK)
          }
        }
        k.put('box', x, 0, W + 0.1, 0.96, 0.12, 0.06, WOOD[1]!, BOARDS(0.3))
        if (i === 1) {
          log(k, x - 0.48, 0, W + 0.21, 0.42, 0.96, 0, 0.3)
        } else {
          for (const [y, z] of [
            [-0.105, 0],
            [0.105, 0],
            [0, 0.18],
          ] as const) {
            log(k, x - 0.48 + z * 0.1, y, W + 0.21 + z, 0.205, 0.94, 0, 0.2, TRUNK[i])
          }
        }
        k.put('box', x + 0.54, 0, W + 0.12, 0.16, 0.05, 0.03, BLACK)
      }
      k.put('box', -2.36, 0, W + 0.12, 0.3, 0.34, 0.05, '#8a2f26', BOARDS(0.2))
      someone(k, -2.38, 0, W + 0.17, FLANNEL[0]!, 1.57, true)
      for (const [x, y] of [
        [-1.7, -0.8],
        [0.4, -0.76],
        [1.6, 0.8],
      ] as const) {
        fern(k, x, y, -0.03, 0.5, x)
      }
    },
    {
      most: 1,
      shine: [
        [2.3, 0, 0.5, 1],
        [0, -0.7, 0.2, 0.5],
      ],
    },
  ),
  thing(
    'Big Paul and the ox',
    'flat',
    2.0,
    3.6,
    1,
    (k) => {
      // Forty feet tall, and still asks what a thou is.
      const [J, B, S] = ['#33507a', '#4a3024', '#d8a27c']
      k.put('box', 0, 0, -0.5, 3.4, 1.7, 0.62, STONE[1]!, RUBBLE(0.6)).put(
        'box',
        0,
        0,
        0.12,
        3.46,
        1.76,
        0.06,
        STONE[2]!,
        ROCK(0.5),
      )
      for (const s of [-1, 1]) {
        k.put('cobble', -0.75 + s * 0.24, -0.08, 0.16, 0.36, 0.56, 0.26, B, [0, 0, 0.5, 0]).put(
          'stub',
          -0.75 + s * 0.22,
          0,
          0.36,
          0.38,
          0.38,
          1.0,
          J,
          [0, 0, 0.9, 0],
        )
      }
      k.put('box', -0.75, 0, 1.24, 0.84, 0.46, 0.2, J, [0, 0, 0.9, 0])
        .put('box', -0.75, 0, 1.4, 0.86, 0.48, 0.07, B, SMOOTH)
        .put('box', -0.75, -0.25, 1.39, 0.14, 0.03, 0.09, GOLD, COPPER(0))
        .put('taper', -0.75, 0, 2.3, 1.14, 0.6, -0.86, '#b5342c', TARTAN(0.8))
        .put('cyl', -0.75, 0, 2.26, 0.26, 0.26, 0.14, S)
        .put('ball', -0.75, 0, 2.62, 0.5, 0.48, 0.58, S)
        .put('ball', -0.75, -0.07, 2.46, 0.56, 0.5, 0.46, '#2f2420')
        .put('ball', -0.75, -0.26, 2.52, 0.2, 0.06, 0.05, '#b8685a')
        .put('ball', -0.75, -0.26, 2.64, 0.1, 0.12, 0.12, S)
        .put('box', -0.75, -0.25, 2.57, 0.26, 0.05, 0.05, '#2f2420', SMOOTH)
        .put('dome', -0.75, 0.02, 2.72, 0.54, 0.54, 0.6, '#b5342c')
        .put('ring', -0.75, 0.02, 2.73, 0.56, 0.54, 0.09, '#8a241e')
        .put('ball', -0.75, 0.02, 3.06, 0.14, 0.14, 0.14, CREAM)
      for (const s of [-1, 1]) {
        k.put('ball', -0.75 + s * 0.1, -0.225, 2.69, 0.07, 0.04, 0.08, '#fbfaf5').put(
          'ball',
          -0.75 + s * 0.1,
          -0.245,
          2.69,
          0.035,
          0.02,
          0.045,
          '#22201e',
        )
      }
      for (const x of [-1.24, -0.26]) {
        k.put('ball', x, 0, 2.1, 0.38, 0.38, 0.38, '#b5342c', TARTAN(0.8))
      }
      k.bar('stub', [-0.24, 0, 2.08], [0.1, -0.1, 1.72], 0.3, '#b5342c', TARTAN(0.8))
        .bar('stub', [0.1, -0.08, 1.74], [-0.04, -0.42, 1.98], 0.24, '#b5342c', TARTAN(0.8))
        .put('ball', -0.03, -0.46, 2.0, 0.22, 0.2, 0.22, S)
        .bar('stub', [-1.26, 0, 2.08], [-1.5, -0.06, 1.66], 0.3, '#b5342c', TARTAN(0.8))
        .bar('stub', [-1.5, -0.06, 1.7], [-1.44, -0.34, 1.34], 0.24, '#b5342c', TARTAN(0.8))
        .put('ball', -1.44, -0.4, 1.3, 0.22, 0.2, 0.22, S)
      // The axe holds the arm up, not the other way round.
      k.bar('cyl', [-1.44, -0.46, 0.16], [-1.44, -0.42, 1.9], 0.09, '#c89a64', UPRIGHT(0))
        .put('box', -1.44, -0.43, 1.66, 0.22, 0.13, 0.24, '#8a2f26', IRON(0.1))
        .put('taper', -1.5, -0.43, 1.78, 0.26, 0.1, 0.5, '#c6ccd0', IRON(0), turned(0, 0, -Math.PI / 2))
      const O = '#3f74b0'
      k.put('cobble', 0.82, 0.08, 0.72, 1.3, 0.74, 0.8, O, [0, 0, 0.85, 0]).put(
        'ball',
        0.4,
        0.06,
        1.42,
        0.7,
        0.66,
        0.5,
        O,
      )
      for (const [x, y] of [
        [0.36, -0.16],
        [0.36, 0.32],
        [1.28, -0.16],
        [1.28, 0.32],
      ] as const) {
        k.put('stub', x, y, 0.16, 0.25, 0.25, 0.72, O).put('stub', x, y, 0.16, 0.27, 0.27, 0.14, '#2f2a28', SMOOTH)
      }
      k.put('cobble', 0.12, -0.36, 1.02, 0.46, 0.66, 0.46, O, [0, 0, 0.85, 0], 0.2)
        .put('cobble', 0.08, -0.66, 0.98, 0.34, 0.24, 0.3, '#d8b8a8', [0, 0, 0.5, 0], 0.2)
        .put('ring', 0.07, -0.79, 1.02, 0.16, 0.16, 0.03, GOLD, METAL, FRONT)
      for (const s of [-1, 1]) {
        k.bar('cone', [0.12 + s * 0.2, -0.3, 1.36], [0.12 + s * 0.56, -0.38, 1.54], 0.15, CREAM, [0, 0, 0.4, 0])
          .bar('cone', [0.12 + s * 0.5, -0.38, 1.5], [0.12 + s * 0.6, -0.5, 1.76], 0.09, '#6a5a4a')
          .put('ball', 0.12 + s * 0.3, -0.28, 1.26, 0.24, 0.08, 0.13, O)
          .put('ball', 0.1 + s * 0.17, -0.63, 1.3, 0.06, 0.05, 0.08, '#22201e')
      }
      k.bar('cyl', [1.46, 0.1, 1.36], [1.62, 0.12, 0.8], 0.06, O).put(
        'ball',
        1.62,
        0.12,
        0.74,
        0.12,
        0.12,
        0.2,
        '#2f2a28',
      )
      sign(k, 0.1, -0.84, 0.12, 0.9, 0.2)
      someone(k, 0.7, -1.2, 0, FLANNEL[3]!, 3.1, true)
      someone(k, 0.5, -1.26, 0, '#efe4cc', 2.9)
    },
    {
      most: 1,
      shine: [
        [-0.7, -1.2, 0.2, 1.1],
        [0.8, -1.1, 0.2, 0.9],
      ],
    },
  ),
]

// ---------------------------------------------------------------- what moves

const R = '#8a4e33'
const woody = () =>
  merge([
    // Half car, half cabinet.
    slab(0, 0, 0.07, 0.86, 0.34, 0.86, 0.34, 0.09, WHITE),
    slab(0.29, 0, 0.16, 0.27, 0.3, 0.24, 0.24, 0.07, WHITE),
    box(-0.14, 0, 0.16, 0.56, 0.33, 0.07, '#c8925a'),
    ...[-0.41, -0.22, -0.02, 0.13].map((x) => box(x, 0, 0.16, 0.025, 0.345, 0.17, R)),
    box(-0.14, 0, 0.222, 0.57, 0.345, 0.018, R),
    slab(-0.13, 0, 0.23, 0.55, 0.32, 0.46, 0.27, 0.1, ...glassy),
    slab(-0.14, 0, 0.33, 0.52, 0.31, 0.46, 0.26, 0.025, '#e8dcc0'),
    ...[-0.06, 0.02, 0.09].map((y, i) =>
      box(-0.12, y - 0.02, 0.355, 0.6, 0.06, 0.018, ['#d8a83a', '#3f7a8a', '#efe4cc'][i]!),
    ),
    ...[-1, 1].flatMap((s) => [
      slab(0.3, s * 0.155, 0.1, 0.22, 0.07, 0.14, 0.05, 0.08, WHITE),
      slab(-0.28, s * 0.155, 0.1, 0.22, 0.07, 0.14, 0.05, 0.08, WHITE),
    ]),
    box(0.435, 0, 0.09, 0.02, 0.3, 0.03, '#c8ccd0'),
    box(0.43, 0, 0.13, 0.015, 0.12, 0.07, '#a8acb0'),
    ...lamps(0.43, 0.12, 0.17, -0.435),
    ...tires(0.3, 0.155),
    ...tires(-0.28, 0.155),
  ])
const ranger = () =>
  merge([
    slab(0, 0, 0.1, 1.04, 0.36, 1.04, 0.36, 0.1, '#3d5a44'),
    slab(0.36, 0, 0.2, 0.32, 0.35, 0.28, 0.32, 0.1, WHITE),
    slab(0.06, 0, 0.2, 0.32, 0.36, 0.3, 0.34, 0.09, WHITE),
    slab(0.05, 0, 0.29, 0.32, 0.34, 0.22, 0.29, 0.14, ...glassy),
    box(0.05, 0, 0.43, 0.24, 0.3, 0.02, WHITE),
    box(0.06, 0, 0.45, 0.06, 0.2, 0.03, '#ffb03a', 1.2),
    ...[-1, 1].map((s) => box(-0.31, s * 0.17, 0.2, 0.42, 0.02, 0.1, WHITE)),
    box(-0.52, 0, 0.2, 0.02, 0.35, 0.1, WHITE),
    box(-0.31, 0, 0.19, 0.42, 0.33, 0.02, '#3d5a44'),
    ...[-1, 1].map((s) => box(0.06, s * 0.183, 0.215, 0.1, 0.004, 0.06, '#ecc950')),
    // Somebody has been relocated. He does not mind.
    orb(-0.34, 0, 0.34, 0.2, 0.24, 0.3, '#4a3426'),
    orb(-0.28, 0, 0.5, 0.15, 0.16, 0.14, '#4a3426'),
    orb(-0.2, 0, 0.485, 0.08, 0.07, 0.06, '#9a7450'),
    ...[-1, 1].map((s) => orb(-0.31, s * 0.065, 0.57, 0.04, 0.05, 0.05, '#4a3426')),
    box(0.525, 0, 0.12, 0.02, 0.36, 0.05, '#a8acb0'),
    ...lamps(0.525, 0.12, 0.22, -0.53),
    ...tires(0.34, 0.165, 0.09, 0.055),
    ...tires(-0.32, 0.165, 0.09, 0.055),
  ])
const trunks = (n: Array<[number, number, number]>) =>
  n.flatMap(([y, z, r]) => [
    can(-0.24, y, z, r, 0.9, 'x', '#6b4334', 12),
    can(-0.24, y, z, r * 0.88, 0.908, 'x', '#c8925a', 12),
  ])
const hauler = () =>
  merge([
    box(0, 0, 0.12, 1.36, 0.16, 0.05, BLACK),
    slab(0.5, 0, 0.16, 0.34, 0.36, 0.34, 0.36, 0.14, WHITE),
    slab(0.36, 0, 0.3, 0.26, 0.38, 0.22, 0.34, 0.2, ...glassy),
    box(0.36, 0, 0.5, 0.24, 0.36, 0.03, WHITE),
    slab(0.6, 0, 0.16, 0.18, 0.3, 0.16, 0.26, 0.15, WHITE),
    box(0.695, 0, 0.17, 0.015, 0.2, 0.12, '#c8ccd0'),
    ...[-1, 1].map((s) => pipe(0.22, s * 0.17, 0.2, 0.22, s * 0.17, 0.62, '#c8ccd0', 0.018)),
    ...[-1, 1].flatMap((s) => [-0.55, 0.05].map((x) => box(x, s * 0.2, 0.17, 0.03, 0.02, 0.34, BLACK))),
    ...trunks([
      [-0.1, 0.28, 0.098],
      [0.1, 0.28, 0.098],
      [0, 0.45, 0.098],
    ]),
    ...lamps(0.7, 0.13, 0.17, -0.69),
    ...tires(0.52, 0.18, 0.08, 0.05),
    ...[-0.12, -0.42, -0.58].flatMap((x) => tires(x, 0.17, 0.08, 0.07)),
  ])
const tram = () =>
  merge([
    // The tour. On your left: a tree. On your right, coming up: a tree.
    slab(0.74, 0, 0.1, 0.42, 0.38, 0.36, 0.34, 0.2, PINE),
    slab(0.72, 0, 0.3, 0.36, 0.36, 0.3, 0.32, 0.13, ...glassy),
    box(0.72, 0, 0.43, 0.36, 0.4, 0.025, WHITE),
    ...[0.02, -0.66].flatMap((x) => [
      box(x, 0, 0.12, 0.62, 0.4, 0.04, PINE),
      box(x, 0, 0.16, 0.62, 0.41, 0.06, WHITE),
      box(x, 0, 0.48, 0.66, 0.44, 0.025, WHITE),
      ...[-0.29, 0.29].flatMap((u) => [-1, 1].map((s) => box(x + u, s * 0.19, 0.2, 0.02, 0.02, 0.29, R))),
      ...[-0.18, 0.02, 0.22].map((u) => box(x + u - 0.05, 0, 0.2, 0.03, 0.36, 0.12, R)),
      ...rider(x - 0.14, 0.09, 0.2, '#b5342c'),
      ...rider(x + 0.06, -0.09, 0.2, '#2f5f8a'),
      ...rider(x + 0.24, 0.08, 0.2, '#d8a83a'),
    ]),
    pipe(0.34, 0, 0.13, 0.54, 0, 0.13, BLACK),
    ...lamps(0.94, 0.12, 0.2, -0.975),
    ...tires(0.76, 0.17),
    ...tires(0.02, 0.17),
    ...tires(-0.66, 0.17),
  ])
const rides: Array<Ride> = [
  {
    name: 'Woody wagon',
    as: 'car',
    weight: 3,
    near: woody,
    far: () => merge([farBody(0.86, 0.34, 0.17), box(-0.13, 0, 0.2, 0.54, 0.33, 0.13, '#b07a4a')]),
    colors: ['#3f6a5a', '#a83a2e', '#d8cba8', '#4a6a8a', '#c8862c'],
  },
  {
    name: 'Ranger pickup',
    as: 'van',
    weight: 2,
    near: ranger,
    far: () =>
      merge([
        farBody(1.04, 0.36, 0.22),
        box(0.05, 0, 0.26, 0.26, 0.32, 0.18, WHITE),
        orb(-0.33, 0, 0.4, 0.2, 0.22, 0.34, '#4a3426'),
      ]),
    colors: ['#efeade', '#c8d0c0', '#b8a878'],
  },
  {
    name: 'Log hauler',
    as: 'lorry',
    weight: 5,
    near: hauler,
    far: () => merge([box(0.46, 0, 0.08, 0.44, 0.37, 0.42, WHITE), box(-0.24, 0, 0.12, 0.9, 0.38, 0.4, '#7a4c38')]),
    colors: ['#a83a2e', '#3f6a8a', '#d8a83a', '#3f6a4a'],
  },
  {
    name: 'Big tree tour',
    as: 'bus',
    weight: 3,
    near: tram,
    far: () =>
      merge([
        farBody(0.42, 0.38, 0.3),
        ...[0.72, 0.02, -0.66].map((x) => box(x, 0, 0.1, 0.6, 0.4, 0.14, PINE)),
        ...[0.02, -0.66].map((x) => box(x, 0, 0.46, 0.66, 0.44, 0.04, WHITE)),
      ]),
    colors: ['#e8dcc0', '#d8a83a', '#b8c8a0'],
  },
]

const raft = () =>
  merge([
    ...[-0.24, -0.12, 0, 0.12, 0.24].flatMap((y, i) => [
      can(((i * 3) % 4) * 0.03 - 0.04, y, 0.0, 0.066, 1.16 - (i % 2) * 0.1, 'x', '#6b4334', 9),
      can(((i * 3) % 4) * 0.03 - 0.04, y, 0.0, 0.056, 1.166 - (i % 2) * 0.1, 'x', '#c8925a', 9),
    ]),
    ...[-0.36, 0.34].map((x) => box(x, 0, 0.055, 0.05, 0.6, 0.03, '#8a5a3a')),
    // Stands all day. Balance is a tolerance too.
    ...[-1, 1].map((s) => pipe(0.02, s * 0.03, 0.06, 0.02, s * 0.028, 0.23, '#33415c', 0.024)),
    slab(0.02, 0, 0.22, 0.075, 0.1, 0.07, 0.13, 0.14, WHITE),
    orb(0.025, 0, 0.4, 0.07, 0.07, 0.085, '#c98f68'),
    can(0.022, 0, 0.435, 0.04, 0.04, 'z', '#b5342c', 9),
    pipe(0.05, -0.05, 0.3, 0.1, -0.24, 0.24, WHITE, 0.018),
    pipe(0.12, -0.32, 0.52, 0.08, -0.2, -0.12, '#c89a64', 0.01),
    slab(-0.4, 0.08, 0.06, 0.24, 0.24, 0.02, 0.2, 0.16, '#d8ccae'),
  ])
const boom = () =>
  merge([
    // Small, round, and it pushes a forest.
    ...hullOf(
      [
        [-0.36, 0.17, 0.14, -0.06],
        [-0.1, 0.2, 0.13, -0.08],
        [0.2, 0.17, 0.15, -0.07],
        [0.38, 0.05, 0.2, 0.0],
      ],
      '#8a5a3a',
      0.05,
      BLACK,
    ),
    slab(-0.04, 0, 0.1, 0.28, 0.22, 0.24, 0.2, 0.2, '#efe4cc'),
    box(-0.04, 0, 0.19, 0.285, 0.225, 0.07, '#121a28'),
    box(-0.04, 0, 0.3, 0.32, 0.26, 0.025, '#a83a2e'),
    can(-0.1, 0, 0.42, 0.035, 0.2, 'z', BLACK),
    can(-0.1, 0, 0.48, 0.038, 0.04, 'z', '#ecc950'),
    box(0.06, 0, 0.33, 0.04, 0.05, 0.04, '#fff0c0', 1.4),
    ...[-1, 1].map((s) => box(0.36, s * 0.05, 0.02, 0.06, 0.05, 0.16, BLACK)),
    ...[-0.14, 0, 0.14].flatMap((y) => [
      can(0.86, y, 0.01, 0.065, 0.8, 'x', '#6b4334', 9),
      can(0.86, y, 0.01, 0.055, 0.806, 'x', '#c8925a', 9),
    ]),
  ])
const dugout = () =>
  merge([
    ...hullOf(
      [
        [-0.62, 0.02, 0.2, 0.08],
        [-0.34, 0.11, 0.1, -0.05],
        [0.34, 0.11, 0.1, -0.05],
        [0.62, 0.02, 0.24, 0.1],
      ],
      '#c8925a',
      0.02,
      '#5f3b2e',
    ),
    ...paddler(-0.34, 0, 0.05, '#b5342c', 1, 0.11, 0.1),
    ...paddler(0.02, 0, 0.05, '#4a7a3f', -1, 0.11, 0.1),
    ...paddler(0.29, 0, 0.05, '#d8a83a', 1, 0.11, 0.102),
    orb(0.6, 0, 0.27, 0.12, 0.05, 0.08, '#5f3b2e'),
  ])
const boats: Array<Boat> = [
  {
    name: 'Log raft',
    half: 0.6,
    v: 0.1,
    turn: 0.3,
    wake: 0.25,
    size: 1,
    each: 26,
    most: 3,
    colors: FLANNEL,
    model: raft,
  },
  {
    name: 'Boom tug',
    half: 0.81,
    v: 0.18,
    turn: 0.35,
    wake: 0.6,
    size: 1,
    each: 60,
    most: 2,
    colors: ['#a83a2e', '#3f6a4a', '#d8a83a'],
    model: boom,
  },
  {
    name: 'Redwood dugout',
    half: 0.62,
    v: 0.3,
    turn: 0.6,
    wake: 0.3,
    size: 1,
    each: 22,
    most: 3,
    colors: ['#8a4e33', '#774b39', '#9c5c3c'],
    model: dugout,
  },
]
const clothes: Clothes = {
  shirts: ['#b5342c', '#2f5f8a', '#4a7a3f', '#c8862c', '#7a3a34', '#5a5f3a', '#efe4cc', '#3d5a44', '#8a5a3a'],
  hats: [
    {
      name: 'Ranger hat',
      share: 0.16,
      colors: ['#8a6a42', '#7a5f3c'],
      model: () =>
        merge([
          can(0, 0, 0.375, 0.098, 0.01, 'z', WHITE, 14),
          can(0, 0, 0.402, 0.05, 0.05, 'z', WHITE, 10, 0, 0.034),
          can(0, 0, 0.386, 0.052, 0.012, 'z', '#3a2a1e', 10),
        ]),
    },
    {
      name: 'Knit cap',
      share: 0.3,
      colors: ['#b5342c', '#3d5a44', '#c8862c', '#2f4f6a'],
      model: () =>
        merge([
          can(0, 0, 0.372, 0.047, 0.03, 'z', '#efe4cc', 11),
          can(0, 0, 0.396, 0.044, 0.034, 'z', WHITE, 11, 0, 0.026),
          orb(0, 0, 0.416, 0.034, 0.034, 0.034, '#efe4cc'),
        ]),
    },
    {
      name: 'Hard hat and ear muffs',
      share: 0.14,
      colors: ['#e8862c', '#e8c23a', '#efeade'],
      model: () =>
        merge([
          can(0, 0, 0.374, 0.058, 0.012, 'z', WHITE, 12),
          can(0.002, 0, 0.392, 0.05, 0.034, 'z', WHITE, 12, 0, 0.034),
          ...[-1, 1].map((s) => can(0, s * 0.046, 0.335, 0.024, 0.02, 'y', '#c8302a', 8)),
          box(0.058, 0, 0.305, 0.006, 0.075, 0.06, '#3a3d40'),
        ]),
    },
    {
      name: 'Beard',
      share: 0.2,
      colors: ['#4a3024', '#8a4a24', '#b8b0a4', '#2a2422'],
      model: () =>
        merge([
          slab(0.03, 0, 0.255, 0.05, 0.05, 0.05, 0.078, 0.07, WHITE),
          box(0.038, 0, 0.32, 0.02, 0.05, 0.012, WHITE),
        ]),
    },
  ],
}

const pack: Pack = { kit: kit({ biome: 'redwood', ...REDWOOD, rocks, props, houses, wonders }), rides, boats, clothes }
export default pack
