/* The animals of the volcano biome: a model and the habits of each kind. */
import { type Clay, FACE, NECK, TAIL, type V3, under } from '../clay'
import { bird, BLACK, wave } from '../body'
import type { Kind } from '../kind'

/** Sprawling legs of a lizard. */
const sprawl = (c: Clay, x: number, y: number, z: number, out: number, r: number, color: string, foot: string) => {
  for (const [i, lx, s, o] of [
    [1, x, 1, 0.5],
    [2, x, -1, 0],
    [3, -x, 1, 0],
    [4, -x, -1, 0.5],
  ] as const) {
    c.on(i, [lx, z, 0.3, o], () => {
      const k: V3 = [lx + (i < 3 ? 0.012 : -0.016), s * out, z * 0.9]
      c.rod([lx, s * y, z], k, r, r * 0.8, color, 6).rod(
        k,
        [lx + 0.012, s * (out + 0.006), 0.004],
        r * 0.8,
        r * 0.6,
        color,
        6,
      )
      c.fine(() => {
        for (const a of [-0.7, 0, 0.7]) {
          c.rod(
            [lx + 0.01, s * (out + 0.006), 0.005],
            [lx + 0.012 + Math.cos(a) * r * 2.4, s * (out + 0.006 + Math.sin(a) * r * 2.4), 0.004],
            r * 0.4,
            r * 0.25,
            foot,
            4,
          )
        }
      })
    })
  }
}
const salamander = (c: Clay) => {
  const [b, y] = ['#17151a', '#f7c21e']
  c.lit(0.35, () =>
    c.marked({ what: 'patches', color: y, fine: 34 }, () =>
      wave(c, 0.04, 0.3, 0.02, () =>
        c.loft(
          [
            [0.085, 0, 0.034, 0.024, 0.016],
            [0.05, 0, 0.036, 0.032, 0.022],
            [-0.01, 0, 0.036, 0.036, 0.025],
            [-0.07, 0, 0.034, 0.028, 0.022],
            [-0.13, 0, 0.026, 0.017, 0.017],
            [-0.21, 0, 0.018, 0.01, 0.011],
            [-0.28, 0, 0.014, 0.003, 0.004],
          ],
          b,
          10,
        ),
      ),
    ),
  )
  sprawl(c, 0.05, 0.024, 0.032, 0.062, 0.0105, b, y)
  c.on(FACE, [0.08, 0.034, 0.085, 0.036], () => {
    c.loft(
      [
        [0.075, 0, 0.034, 0.024, 0.016],
        [0.105, 0, 0.039, 0.034, 0.02],
        [0.14, 0, 0.036, 0.028, 0.016],
        [0.16, 0, 0.033, 0.014, 0.009],
      ],
      b,
      9,
    )
    c.both((s) => {
      c.lit(0.5, () => c.ball(0.108, s * 0.022, 0.053, 0.044, 0.02, 0.014, y, 0, 1))
      c.ball(0.126, s * 0.025, 0.052, 0.016, 0.014, 0.016, BLACK)
    })
  })
  c.bones = {
    fore: 0.05,
    hind: -0.05,
    hip: 0.032,
    neck: [0.08, 0.034],
    skull: [0.085, 0.036],
    nose: [0.16, 0.033],
    belly: 0.01,
  }
}
const iguana = (c: Clay) => {
  const [g, r] = ['#3d4440', '#9a4a32']
  const coat = (a: number, up: number) => (up < -0.3 ? '#7a6f5c' : Math.sin(a * 22) > 0.35 ? r : g)
  wave(c, 0.05, 0.42, -0.06, () => {
    c.loft(
      [
        [0.11, 0, 0.066, 0.034, 0.034],
        [0.06, 0, 0.066, 0.05, 0.044],
        [-0.02, 0, 0.062, 0.056, 0.044],
        [-0.1, 0, 0.056, 0.04, 0.034],
        [-0.19, 0, 0.044, 0.02, 0.024],
        [-0.32, 0, 0.034, 0.009, 0.018],
        [-0.44, 0, 0.026, 0.002, 0.006],
      ],
      coat,
      10,
    )
    c.fine(() => {
      for (let i = 0; i < 17; i++) {
        const x = 0.09 - i * 0.027
        const h = x > -0.1 ? 0.104 : 0.09 + (x + 0.1) * 0.16
        c.rod([x, 0, h - 0.004], [x - 0.012, 0, h + 0.026 - i * 0.0009], 0.007, 0.001, '#cfc4ac', 4)
      }
    })
  })
  sprawl(c, 0.075, 0.038, 0.056, 0.094, 0.0165, g, '#26221f')
  c.on(FACE, [0.1, 0.07, 0.12, 0.078], () => {
    c.loft(
      [
        [0.095, 0, 0.07, 0.036, 0.036],
        [0.135, 0, 0.088, 0.034, 0.034],
        [0.17, 0, 0.088, 0.03, 0.027],
        [0.19, 0, 0.08, 0.019, 0.016],
      ],
      g,
      8,
    )
    c.fine(() => {
      c.both((s) =>
        c
          .ball(0.158, s * 0.029, 0.098, 0.013, 0.009, 0.013, '#e0b24a', 0, 0)
          .ball(0.16, s * 0.032, 0.098, 0.007, 0.006, 0.009, BLACK, 0, 0),
      )
      for (let i = 0; i < 6; i++) {
        c.rod(
          [0.155 - i * 0.012, 0, 0.116 - i * 0.002],
          [0.146 - i * 0.012, 0, 0.142 - i * 0.002],
          0.006,
          0.001,
          '#e2d8c0',
          4,
        )
      }
      for (let i = 0; i < 6; i++) {
        c.ball(
          0.15 + (i % 3) * 0.013,
          ((i % 2) - 0.5) * 0.026,
          0.115 - (i % 3) * 0.004,
          0.014,
          0.014,
          0.01,
          '#d8d2c4',
          0,
          0,
        )
      }
    })
  })
  c.bones = {
    fore: 0.075,
    hind: -0.075,
    hip: 0.056,
    neck: [0.1, 0.07],
    skull: [0.12, 0.078],
    nose: [0.19, 0.076],
    belly: 0.018,
  }
}
/** Runs on stock removal and spite. */
const phoenix = (c: Clay) => {
  c.lit(1.1, () => {
    const b = bird(c, {
      hip: 0.1,
      body: [0.11, 0.046, 0.05],
      up: 0.6,
      coat: under('#e8481e', '#f7b02a', -0.2),
      leg: [0.0095, '#f0a02a'],
      neck: [0.05, 0.085],
      throat: [0.034, 0.02],
      collar: '#f07a22',
      bends: [[0.044, 0.035]],
      skull: 0.024,
      face: '#f7a02a',
      beak: [0.028, 0.0095, '#5a2a12'],
      wing: [0.46, 0.18, 0.13, '#d8361a', '#f07a22', '#ffd24a'],
      tail: [0.06, 0.03, '#e8481e'],
      eyes: '#fff6d0',
    })
    b.head(() => {
      for (const [x, h] of [
        [-0.012, 0.05],
        [0, 0.062],
        [0.01, 0.048],
      ] as const) {
        c.rod([b.hx + x, 0, b.hz + 0.02], [b.hx + x - 0.02, 0, b.hz + 0.02 + h], 0.006, 0.001, '#ffd24a', 4).ball(
          b.hx + x - 0.02,
          0,
          b.hz + 0.02 + h,
          0.012,
          0.012,
          0.012,
          '#ffe88a',
          0,
          0,
        )
      }
    })
    const [x, z] = b.on(-0.1, 0.01)
    c.on(TAIL, [x, z, 1, 0], () => {
      for (const [y, l, col] of [
        [0, 0.34, '#f7b02a'],
        [0.035, 0.28, '#e8481e'],
        [-0.035, 0.28, '#e8481e'],
        [0.065, 0.2, '#d8361a'],
        [-0.065, 0.2, '#d8361a'],
      ] as const) {
        c.loft(
          [
            [x, y * 0.2, z, 0.008, 0.004],
            [x - l * 0.5, y * 0.8, z - l * 0.16, 0.017, 0.004],
            [x - l * 0.85, y * 1.3, z - l * 0.17, 0.02, 0.004],
            [x - l, y * 1.5, z - l * 0.14, 0.003, 0.002],
          ],
          col,
          6,
        ).ball(x - l * 0.86, y * 1.32, z - l * 0.155, 0.03, 0.02, 0.01, '#ffe88a', 0, 0)
      }
    })
  })
}
/** Its house is still cooling. */
const lavasnail = (c: Clay) => {
  wave(
    c,
    0.006,
    0.1,
    0.2,
    () =>
      c.loft(
        [
          [-0.085, 0, 0.008, 0.012, 0.005],
          [-0.05, 0, 0.013, 0.026, 0.012],
          [0.02, 0, 0.015, 0.029, 0.014],
          [0.06, 0, 0.018, 0.024, 0.016],
          [0.082, 0, 0.026, 0.014, 0.012],
        ],
        '#4a3a38',
        8,
      ),
    true,
  )
  c.on(NECK, [0.06, 0.02, 0, 0], () => {
    c.horn(
      [
        [0.055, 0, 0.018],
        [0.082, 0, 0.038],
        [0.092, 0, 0.056],
      ],
      0.018,
      0.0145,
      '#5a4642',
      7,
    )
    c.both((s) =>
      c
        .rod([0.092, s * 0.007, 0.062], [0.108, s * 0.018, 0.094], 0.0035, 0.0025, '#5a4642', 4)
        .lit(1.5, () => c.ball(0.109, s * 0.0185, 0.097, 0.012, 0.012, 0.012, '#ff7a1a', 0, 0)),
    )
  })
  // A spiral with fire in the seam.
  for (let i = 0; i < (c.far ? 7 : 16); i++) {
    const t = i / (c.far ? 6 : 15)
    const a = -0.6 + t * 9.6
    const r = 0.052 * Math.pow(1 - t * 0.82, 1.1)
    const q = 0.036 * (1 - t * 0.72)
    for (const [w, h, col, g] of [
      [1, 1, '#2c2628', 0],
      [1.12, 0.42, '#ff3c08', 2.2],
    ] as const) {
      c.lit(g, () =>
        c.ball(
          -0.014 + Math.cos(a) * r * 0.72,
          0,
          0.068 + Math.sin(a) * r * 0.72,
          q * 1.9 * (g !== 0 ? 0.8 : 1),
          q * 2 * w + t * 0.03,
          q * 1.9 * h,
          col,
          a + 1.57,
          c.far ? 0 : 1,
        ),
      )
    }
  }
  c.bones = { fore: 0.03, hind: -0.03, hip: 0, neck: [0.06, 0.02], skull: [0.08, 0.036], nose: [0.1, 0.05], belly: 0 }
}

export const VOLCANO: Array<Kind> = [
  {
    id: 'salamander',
    biome: 'volcano',
    home: 'open',
    shape: salamander,
    many: [2, 4],
    size: 1.15,
    walk: 0.09,
    run: 0.32,
    stride: 0.09,
    how: 'crawl',
    room: 3,
    apart: 1.6,
    awake: 'always',
    likes: { stand: 5, lie: 4, look: 3 },
    trips: [14, 36],
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A fire salamander',
      sub: 'Rated to 2,300 °F, continuous',
      lines: ['It is not hot. It is inconel hot.', 'Black and yellow. Same as every machine that bites.'],
    },
  },
  {
    id: 'iguana',
    biome: 'volcano',
    also: ['coast'],
    home: 'open',
    shape: iguana,
    coats: ['#ffffff', '#d8b0a0'],
    many: [3, 5],
    walk: 0.1,
    run: 0.6,
    stride: 0.15,
    how: 'crawl',
    room: 3.6,
    apart: 0.9,
    likes: { lie: 9, look: 3 },
    trips: [35, 80],
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A marine iguana',
      sub: 'Warm-up cycle until noon',
      lines: ['Do not start me cold. Twenty minutes at low rpm.', 'I sneeze salt. You should flush your lines too.'],
    },
  },
  {
    id: 'phoenix',
    biome: 'volcano',
    home: 'sky',
    shape: phoenix,
    many: [1, 1],
    rare: 0.6,
    walk: 0.12,
    run: 1.7,
    stride: 0.12,
    how: 'fly',
    room: 14,
    awake: 'always',
    likes: { look: 5, wash: 3 },
    card: {
      icon: 'fire',
      name: 'The phoenix',
      sub: 'Returned from rework, again',
      lines: ['Burned down, sintered, back in service. Third time this year.', 'Scrap is a state of mind.'],
    },
  },
  {
    id: 'lavasnail',
    biome: 'volcano',
    home: 'open',
    shape: lavasnail,
    many: [2, 3],
    walk: 0.022,
    run: 0.03,
    stride: 0.05,
    how: 'slither',
    room: 1.4,
    apart: 2,
    awake: 'always',
    likes: { stand: 6, eat: 2 },
    trips: [10, 25],
    card: {
      icon: 'spiral',
      tone: 'green',
      name: 'A lava snail',
      sub: 'Additive manufacturing, one layer a year',
      lines: [
        'The house is not finished. The house is still at 1,800 degrees.',
        'I leave a bead. It is a very straight weld.',
      ],
    },
  },
]
