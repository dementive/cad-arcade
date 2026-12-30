/* The animals of the coast biome: a model and the habits of each kind. */
import { type Clay, FACE, LEGS, type V3, under } from '../clay'
import { bird, BLACK, wave } from '../body'
import type { Kind } from '../kind'

const seal = (c: Clay) => {
  const coat = under('#6f7680', '#c9cdd0', -0.4)
  wave(
    c,
    0.03,
    0.34,
    0.12,
    () => {
      c.loft(
        [
          [0.13, 0, 0.12, 0.05, 0.056],
          [0.06, 0, 0.09, 0.078, 0.08],
          [-0.03, 0, 0.076, 0.082, 0.074],
          [-0.13, 0, 0.056, 0.058, 0.05],
          [-0.21, 0, 0.038, 0.028, 0.026],
          [-0.245, 0, 0.028, 0.02, 0.012],
        ],
        coat,
        11,
      )
      c.both((s) =>
        c.sheet(
          [
            [-0.23, s * 0.006, 0.03],
            [-0.3, s * 0.052, 0.012],
            [-0.335, s * 0.044, 0.01],
            [-0.32, s * 0.018, 0.014],
            [-0.25, s * 0.002, 0.024],
          ],
          '#4d535c',
        ),
      )
    },
    true,
  )
  c.both((s) =>
    c.on(s > 0 ? 1 : 2, [0.06, 0.07, 0.3, s > 0 ? 0 : 0.5], () =>
      c.loft(
        [
          [0.066, s * 0.06, 0.066, 0.014, 0.03],
          [0.062, s * 0.1, 0.028, 0.009, 0.03],
          [0.05, s * 0.14, 0.007, 0.004, 0.022],
        ],
        '#5a616b',
        7,
      ),
    ),
  )
  c.on(FACE, [0.1, 0.12, 0.13, 0.15], () => {
    c.loft(
      [
        [0.09, 0, 0.12, 0.05, 0.05],
        [0.13, 0, 0.165, 0.044, 0.042],
        [0.165, 0, 0.184, 0.042, 0.036],
        [0.2, 0, 0.176, 0.03, 0.024],
        [0.215, 0, 0.172, 0.016, 0.014],
      ],
      coat,
      9,
    )
    c.ball(0.221, 0, 0.181, 0.018, 0.022, 0.014, BLACK, 0, 0)
    c.fine(() =>
      c.both((s) => {
        c.ball(0.184, s * 0.03, 0.194, 0.02, 0.013, 0.02, BLACK)
        for (const h of [-0.004, 0.004]) {
          c.rod([0.208, s * 0.018, 0.17 + h], [0.2, s * 0.056, 0.164 + h * 3], 0.0014, 0.0008, '#f2f0ea', 3)
        }
      }),
    )
  })
  c.bones = {
    fore: 0.06,
    hind: -0.06,
    hip: 0.07,
    neck: [0.1, 0.12],
    skull: [0.13, 0.15],
    nose: [0.22, 0.17],
    belly: 0.004,
  }
}
const pelican = (c: Clay) => {
  const b = bird(c, {
    hip: 0.075,
    body: [0.12, 0.062, 0.066],
    up: 0.3,
    coat: '#f4f1ea',
    leg: [0.012, '#e8973a'],
    neck: [0.05, 0.11],
    throat: [0.034, 0.024],
    bends: [[0.05, 0.035]],
    skull: 0.031,
    face: '#f6f2e6',
    beak: [0.02, 0.012, '#e9a33c'],
    wing: [0.42, 0.15, 0.1, '#f4f1ea', '#e6e2d8', '#2a2a2e'],
    tail: [0.05, 0.04, '#ece8de'],
  })
  // The bucket.
  b.head(() => {
    c.loft(
      [
        [b.hx + 0.026, 0, b.hz + 0.006, 0.016, 0.01],
        [b.hx + 0.1, 0, b.hz - 0.012, 0.011, 0.007],
        [b.hx + 0.175, 0, b.hz - 0.036, 0.005, 0.005],
      ],
      '#e9a33c',
      7,
    )
    c.loft(
      [
        [b.hx + 0.022, 0, b.hz - 0.012, 0.014, 0.016],
        [b.hx + 0.055, 0, b.hz - 0.032, 0.017, 0.028],
        [b.hx + 0.11, 0, b.hz - 0.036, 0.011, 0.018],
        [b.hx + 0.165, 0, b.hz - 0.038, 0.003, 0.004],
      ],
      '#f0c06a',
      8,
    )
  })
}
const crab = (c: Clay) => {
  const [r, d] = ['#d8482c', '#a83220']
  // It is made facing left, because that is how it goes.
  c.loft(
    [
      [-0.062, 0, 0.05, 0.02, 0.012],
      [-0.04, 0, 0.055, 0.04, 0.024],
      [0, 0, 0.058, 0.048, 0.029],
      [0.04, 0, 0.055, 0.04, 0.024],
      [0.062, 0, 0.05, 0.02, 0.012],
    ],
    (_a, up) => (up < -0.2 ? '#f2d8b8' : r),
    10,
  )
  for (let i = 0; i < 3; i++) {
    for (const s of [1, -1] as const) {
      const y = 0.026 - i * 0.026
      c.on(LEGS, [s * 0.035, 0.05, 0.05, (i * 0.5 + (s > 0 ? 0 : 0.5)) % 1], () =>
        c
          .rod([s * 0.04, y, 0.05], [s * 0.085, y * 1.5, 0.068], 0.0085, 0.007, d, 5)
          .rod([s * 0.085, y * 1.5, 0.068], [s * 0.118, y * 1.8, 0], 0.007, 0.0025, r, 5),
      )
    }
  }
  for (const s of [1, -1] as const) {
    c.rod([s * 0.036, 0.034, 0.055], [s * 0.076, 0.07, 0.062], 0.009, 0.01, d, 5)
    const big = s > 0 ? 1.35 : 1
    c.ball(s * 0.074, 0.088, 0.07, 0.036 * big, 0.044 * big, 0.034 * big, r)
    c.rod([s * 0.082, 0.1, 0.075], [s * 0.066, 0.1 + 0.034 * big, 0.078], 0.011 * big, 0.001, r, 5).rod(
      [s * 0.064, 0.1, 0.066],
      [s * 0.052, 0.1 + 0.026 * big, 0.068],
      0.009 * big,
      0.001,
      '#f0c8a0',
      5,
    )
    c.fine(() =>
      c
        .rod([s * 0.016, 0.04, 0.07], [s * 0.018, 0.046, 0.098], 0.004, 0.0035, d, 4)
        .ball(s * 0.018, 0.047, 0.103, 0.014, 0.014, 0.015, BLACK, 0, 0),
    )
  }
  c.bones = { fore: 0.035, hind: -0.035, hip: 0.05, neck: [0, 0.05], skull: [0, 0.05], nose: [0.06, 0.05], belly: 0.03 }
}
const fin = (c: Clay, p: Array<V3>, color: string, t = 0.006) => {
  c.sheet(p, color).sheet(p.map(([x, y, z]): V3 => [x, y, z - t]).reverse(), color)
}
const dolphin = (c: Clay) => {
  const coat = under('#5d7488', '#e4e9ea', -0.3, 0.25)
  wave(
    c,
    0.075,
    0.42,
    0.06,
    () => {
      c.loft(
        [
          [0.29, 0, -0.008, 0.012, 0.009],
          [0.235, 0, -0.004, 0.018, 0.014],
          [0.215, 0, 0.012, 0.04, 0.04],
          [0.15, 0, 0.012, 0.062, 0.066],
          [0.04, 0, 0.008, 0.074, 0.08],
          [-0.09, 0, 0.008, 0.056, 0.066],
          [-0.2, 0, 0.012, 0.026, 0.038],
          [-0.265, 0, 0.012, 0.012, 0.018],
        ],
        coat,
        11,
      )
      c.loft(
        [
          [0.05, 0, 0.078, 0.008, 0.012],
          [0.01, 0, 0.12, 0.006, 0.026],
          [-0.045, 0, 0.156, 0.002, 0.004],
        ],
        '#4c6275',
        6,
      )
      c.both((s) => {
        fin(
          c,
          [
            [-0.25, 0, 0.014],
            [-0.3, s * 0.085, 0.014],
            [-0.335, s * 0.1, 0.013],
            [-0.305, s * 0.02, 0.013],
          ],
          '#4c6275',
        )
        fin(
          c,
          [
            [0.12, s * 0.055, -0.03],
            [0.075, s * 0.12, -0.08],
            [0.045, s * 0.118, -0.085],
            [0.075, s * 0.056, -0.04],
          ],
          '#4c6275',
        )
        c.fine(() => c.ball(0.205, s * 0.04, 0.012, 0.012, 0.007, 0.012, BLACK, 0, 0))
      })
    },
    true,
  )
  c.bones = { fore: 0.1, hind: -0.1, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0.3, 0], belly: 0 }
}
const gull = (c: Clay) => {
  bird(c, {
    hip: 0.05,
    body: [0.085, 0.034, 0.036],
    up: 0.12,
    coat: '#f7f6f2',
    leg: [0.007, '#e8a83a'],
    neck: [0.03, 0.034],
    throat: [0.026, 0.021],
    skull: 0.0235,
    beak: [0.034, 0.009, '#eeb12e'],
    wing: [0.3, 0.095, 0.06, '#aab4bd', '#9aa5af', '#1f2226'],
    tail: [0.05, 0.024, '#f7f6f2'],
  })
}
/** On its back, with lunch on its belly. */
const otter = (c: Clay) => {
  const fur = '#5f432e'
  wave(
    c,
    0.012,
    0.5,
    0.05,
    () => {
      c.loft(
        [
          [0.1, 0, 0.012, 0.03, 0.03],
          [0.05, 0, 0.004, 0.046, 0.042],
          [-0.05, 0, 0, 0.05, 0.042],
          [-0.13, 0, 0, 0.034, 0.03],
          [-0.19, 0, 0.002, 0.018, 0.012],
          [-0.29, 0, 0.004, 0.012, 0.007],
        ],
        (_a, up) => (up > 0.3 ? '#8d6c4c' : fur),
        10,
      )
      c.both((s) =>
        c.loft(
          [
            [-0.15, s * 0.024, 0.016, 0.013, 0.012],
            [-0.17, s * 0.04, 0.048, 0.017, 0.007],
            [-0.176, s * 0.046, 0.068, 0.012, 0.004],
          ],
          '#3f2c1e',
          6,
        ),
      )
    },
    true,
  )
  c.both((s) =>
    c.horn(
      [
        [0.055, s * 0.036, 0.03],
        [0.03, s * 0.044, 0.058],
        [0.02, s * 0.018, 0.068],
      ],
      0.014,
      0.011,
      '#4f3725',
      6,
    ),
  )
  c.ball(0.018, 0, 0.066, 0.05, 0.052, 0.024, '#d8b8a8', 0.2).fine(() => {
    for (const y of [-0.014, 0, 0.014]) {
      c.ball(0.02, y, 0.077, 0.044, 0.006, 0.01, '#b98d7c', 0.2, 0)
    }
  })
  c.on(FACE, [0.09, 0.015, 0.1, 0.02], () => {
    c.ball(0.135, 0, 0.034, 0.078, 0.07, 0.066, '#c9ab86').ball(0.116, 0, 0.064, 0.036, 0.042, 0.032, '#e6d2b4')
    c.ball(0.113, 0, 0.08, 0.014, 0.022, 0.012, BLACK, 0, 0)
    c.both((s) => {
      c.ball(0.158, s * 0.032, 0.05, 0.018, 0.012, 0.018, fur, 0, 0)
      c.fine(() => c.ball(0.128, s * 0.022, 0.068, 0.012, 0.012, 0.01, BLACK, 0, 0))
    })
  })
  c.bones = { fore: 0.05, hind: -0.05, hip: 0, neck: [0.09, 0.015], skull: [0.1, 0.02], nose: [0.12, 0.07], belly: 0 }
}

export const COAST: Array<Kind> = [
  {
    id: 'seal',
    biome: 'coast',
    also: ['tundra'],
    wades: true,
    home: 'shore',
    shape: seal,
    coats: ['#ffffff', '#d8c8b0', '#b0a498'],
    many: [3, 5],
    young: 1,
    walk: 0.1,
    run: 0.35,
    stride: 0.17,
    how: 'slither',
    room: 4,
    apart: 1.2,
    likes: { lie: 9, look: 3, call: 2 },
    trips: [35, 80],
    card: {
      icon: 'fish',
      tone: 'steel',
      name: 'A seal',
      sub: 'IP68, tested in service',
      lines: ['I am not leaking. I am a seal.', 'O-ring? No. O-ring-sized fish? Yes.'],
    },
  },
  {
    id: 'pelican',
    biome: 'coast',
    wades: true,
    home: 'shore',
    shape: pelican,
    many: [2, 4],
    walk: 0.1,
    run: 1.7,
    stride: 0.11,
    how: 'fly',
    room: 11,
    likes: { look: 5, stand: 4, wash: 3, sleep: 2 },
    trips: [30, 70],
    card: {
      icon: 'paint-bucket',
      name: 'A pelican',
      sub: 'Parts catcher with wings',
      lines: [
        'Drop it. I will catch it. I will not give it back.',
        'Capacity: three gallons, or one apprentice’s lunch.',
      ],
    },
  },
  {
    id: 'crab',
    biome: 'coast',
    wades: true,
    home: 'shore',
    shape: crab,
    coats: ['#ffffff', '#e8b48a', '#c0a0c8'],
    many: [3, 5],
    walk: 0.16,
    run: 0.6,
    stride: 0.09,
    how: 'crawl',
    room: 2.6,
    apart: 2,
    awake: 'always',
    likes: { stand: 6, eat: 3, call: 1 },
    shy: 1.4,
    trips: [8, 22],
    card: {
      icon: 'shrimp',
      tone: 'rose',
      name: 'A crab',
      sub: 'Side milling only',
      lines: ['X axis: yes. Y axis: also X.', 'Two vises, one of them oversize. Do not ask about the setup.'],
    },
  },
  {
    id: 'dolphin',
    biome: 'coast',
    home: 'water',
    shape: dolphin,
    many: [2, 4],
    young: 1,
    walk: 0.55,
    run: 1.3,
    stride: 0.62,
    how: 'dive',
    room: 9,
    awake: 'always',
    likes: { play: 4, stand: 1 },
    trips: [3, 8],
    card: {
      icon: 'fish',
      tone: 'sky',
      name: 'A dolphin',
      sub: 'Helical entry, every time',
      lines: [
        'I never plunge straight. You ramp in. Everyone knows that.',
        'Ultrasonic inspection, included in the price.',
      ],
    },
  },
  {
    id: 'gull',
    biome: 'coast',
    home: 'sky',
    shape: gull,
    many: [4, 6],
    walk: 0.12,
    run: 1.7,
    stride: 0.09,
    how: 'fly',
    room: 12,
    likes: { look: 5, eat: 2, wash: 2 },
    card: {
      icon: 'popcorn',
      name: 'A gull',
      sub: 'Receiving department',
      lines: ['Mine. Mine. Unlabeled? Mine.', 'I inspect all incoming fries.'],
    },
  },
  {
    id: 'otter',
    biome: 'coast',
    home: 'water',
    shape: otter,
    many: [2, 3],
    walk: 0.06,
    run: 0.4,
    stride: 0.5,
    how: 'swim',
    room: 3,
    apart: 0.7,
    awake: 'always',
    likes: { eat: 5, sleep: 3, look: 2 },
    trips: [15, 40],
    card: {
      icon: 'paw-print',
      tone: 'sky',
      name: 'A sea otter',
      sub: 'Keeps its favorite hammer in a pocket',
      lines: [
        'We hold hands so nobody drifts out of position. It is called fixturing.',
        'One rock. Forty years. Never resharpened.',
      ],
    },
  },
]
