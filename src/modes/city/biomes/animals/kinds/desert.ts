/* The animals of the desert biome: a model and the habits of each kind. */
import { type Clay, FACE, TAIL, type V3, under } from '../clay'
import { bird, BLACK, legs, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

const camel = (c: Clay) => {
  const q = quad(c, {
    hip: 0.34,
    len: 0.34,
    chest: [0.082, 0.112],
    waist: [0.09, 0.105],
    rump: [0.076, 0.09],
    back: [0, 0, 0],
    coat: under('#c39a62', '#a87f4c', -0.5),
    leg: [0.042, 0.019],
    paw: 0.028,
    hoof: '#6b4c30',
    neck: [0.18, 0.13],
    throat: [0.056, 0.036],
    skull: [0.05, 0.036, 0.038],
    snout: [0.066, 0.022, 0.024],
    muzzle: '#b08a58',
    nose: '#5a4030',
    tip: 0.18,
  })
  q.ears(-0.03, 0.026, 0.028, 0.032, 0.012, 0.6, '#a87f4c')
  for (const x of [-0.1, 0.075]) {
    c.loft(
      [
        [x - 0.075, 0, 0.45, 0.05, 0.02],
        [x - 0.04, 0, 0.485, 0.058, 0.05],
        [x, 0, 0.505, 0.05, 0.075],
        [x + 0.045, 0, 0.485, 0.052, 0.05],
        [x + 0.08, 0, 0.45, 0.04, 0.02],
      ],
      (_a, up) => (up > 0.5 ? '#94693a' : '#b98f58'),
      9,
    )
  }
  // A blanket with a fringe, between the humps, and a rope.
  c.loft(
    [
      [-0.055, 0, 0.375, 0.098, 0.112],
      [0.03, 0, 0.375, 0.1, 0.114],
    ],
    (_a, up) => (up > -0.1 ? '#a8372c' : '#d9a640'),
    12,
  )
  c.ball(-0.012, 0, 0.5, 0.1, 0.085, 0.05, '#2f6f78')
  q.face(() =>
    c.loft(
      [
        [...q.at(0.07, 0, -0.012), 0.029, 0.031],
        [...q.at(0.078, 0, -0.012), 0.028, 0.03],
      ],
      '#a8372c',
      8,
    ),
  )
  q.neck(() => c.ball(c.bones.neck[0] + 0.03, 0, c.bones.neck[1] - 0.05, 0.06, 0.075, 0.07, '#8a6438'))
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.012],
      [0.03, -0.06, 0.008],
      [0.036, -0.15, 0.007],
      [0.036, -0.18, 0.014],
      [0.034, -0.2, 0.003],
    ],
    '#8a6438',
  )
}

const fennec = (c: Clay) => {
  const q = quad(c, {
    hip: 0.082,
    len: 0.115,
    chest: [0.032, 0.036],
    waist: [0.029, 0.031],
    rump: [0.031, 0.034],
    coat: under('#dfb67c', '#fbf1dc', -0.35),
    leg: [0.017, 0.0085],
    paw: 0.013,
    neck: [0.032, 0.042],
    throat: [0.028, 0.024],
    skull: [0.034, 0.03, 0.028],
    snout: [0.03, 0.011, 0.01],
    face: (_a, up) => (up < -0.1 ? '#fdf6e6' : '#e2ba80'),
    muzzle: '#f6e6c8',
    nose: BLACK,
    tip: 0.25,
    eye: 0.27,
    gait: 'trot',
  })
  // Mostly ears.
  q.ears(-0.012, 0.019, 0.016, 0.105, 0.03, 0.5, '#d9ae74', '#f3c9b0')
  tail(
    c,
    q.tail,
    [
      [-0.005, 0, 0.01],
      [0.04, 0.006, 0.022],
      [0.09, 0.0, 0.026],
      [0.125, -0.004, 0.018],
      [0.145, -0.004, 0.004],
    ],
    (a) => (a > 0.74 ? '#3a2a1e' : '#dcb27a'),
  )
}

const scorpion = (c: Clay) => {
  const [a, b] = ['#4a2f1c', '#6b4527']
  c.loft(
    [
      [-0.075, 0, 0.032, 0.014, 0.01],
      [-0.05, 0, 0.034, 0.024, 0.017],
      [0, 0, 0.036, 0.029, 0.019],
      [0.04, 0, 0.034, 0.023, 0.016],
      [0.06, 0, 0.032, 0.012, 0.009],
    ],
    (l) => (Math.floor(l * 9) % 2 !== 0 ? a : b),
    9,
  )
  legs(c, 4, 0.03, -0.045, 0.018, 0.075, 0.034, 0.024, 0.0055, b, 0.5)
  // Arms held out in front, claws open.
  c.both((s) => {
    c.horn(
      [
        [0.05, s * 0.018, 0.034],
        [0.085, s * 0.052, 0.04],
        [0.12, s * 0.042, 0.036],
      ],
      0.007,
      0.008,
      b,
    )
    c.ball(0.142, s * 0.04, 0.036, 0.05, 0.026, 0.022, a)
      .rod([0.155, s * 0.049, 0.036], [0.192, s * 0.038, 0.036], 0.008, 0.001, a, 5)
      .rod([0.155, s * 0.031, 0.036], [0.188, s * 0.026, 0.036], 0.007, 0.001, a, 5)
  })
  tail(
    c,
    [-0.07, 0.034],
    [
      [-0.005, 0, 0.012],
      [0.045, 0.012, 0.012],
      [0.078, 0.05, 0.0115],
      [0.078, 0.096, 0.011],
      [0.046, 0.128, 0.0105],
      [0.01, 0.13, 0.013],
      [-0.018, 0.112, 0.002],
    ],
    (l) => (l > 0.8 ? '#1c120c' : Math.floor(l * 12) % 2 !== 0 ? a : b),
    7,
  )
  c.fine(() => c.both((s) => c.ball(0.05, s * 0.007, 0.047, 0.007, 0.006, 0.006, BLACK, 0, 0)))
  c.bones = { fore: 0.03, hind: -0.03, hip: 0.034, neck: [0, 0], skull: [0, 0], nose: [0.1, 0], belly: 0.016 }
}

const vulture = (c: Clay) => {
  const b = bird(c, {
    hip: 0.075,
    body: [0.12, 0.056, 0.062],
    up: 0.65,
    coat: '#3a302a',
    leg: [0.01, '#b9a68c'],
    neck: [0.062, 0.03],
    throat: [0.026, 0.017],
    collar: '#c98a78',
    skull: 0.024,
    face: '#d08c7a',
    beak: [0.036, 0.0125, '#e8dcc0'],
    bends: [[0.05, -0.008]],
    wing: [0.47, 0.18, 0.14, '#40342c', '#2b231e', '#1b1613'],
    tail: [0.09, 0.05, '#241d19'],
  })
  // A ruff like an old judge.
  c.fine(() => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      c.ball(
        b.nx - 0.008,
        Math.cos(a) * 0.027,
        b.nz + Math.sin(a) * 0.024 - 0.006,
        0.028,
        0.024,
        0.024,
        '#e9e0d0',
        0,
        0,
      )
    }
  })
}

const coyote = (c: Clay) => {
  const q = quad(c, {
    hip: 0.15,
    len: 0.2,
    chest: [0.045, 0.056],
    waist: [0.038, 0.042],
    rump: [0.04, 0.048],
    coat: under('#a08058', '#e3d3b4', -0.35),
    leg: [0.026, 0.0125],
    limbs: '#a9825a',
    socks: '#c9a878',
    paw: 0.018,
    neck: [0.055, 0.06],
    throat: [0.04, 0.031],
    skull: [0.044, 0.034, 0.034],
    snout: [0.052, 0.0135, 0.0135],
    face: (_a, up) => (up < -0.2 ? '#efe2c8' : '#a58259'),
    muzzle: '#8f6d4a',
    nose: BLACK,
    tip: 0.25,
    gait: 'trot',
    eye: 0.19,
  })
  q.ears(-0.022, 0.019, 0.022, 0.052, 0.02, 0.32, '#8a6a48', '#e6cdb0')
  tail(
    c,
    q.tail,
    [
      [-0.005, 0, 0.012],
      [0.04, -0.035, 0.02],
      [0.08, -0.075, 0.023],
      [0.11, -0.1, 0.012],
      [0.12, -0.108, 0.003],
    ],
    (a) => (a > 0.72 ? '#2b2019' : '#9a7a54'),
  )
}

/** What the coyote is after. */
const tumbleweed = (c: Clay) => {
  const r = 0.13
  let k = 5
  const n = () => (k = (k * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < (c.far ? 9 : 22); i++) {
    // Loops of twig, each round another way.
    const [a, b] = [n() * 6.28, Math.acos(2 * n() - 1)]
    const [ux, uy, uz] = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)]
    const e: V3 = Math.abs(uz) < 0.8 ? [-uy, ux, 0] : [0, uz, -uy]
    const l = Math.hypot(...e)
    const [ex, ey, ez] = [e[0] / l, e[1] / l, e[2] / l]
    const [fx, fy, fz] = [uy * ez - uz * ey, uz * ex - ux * ez, ux * ey - uy * ex]
    const q = r * (0.75 + 0.3 * n())
    const from = n() * 6.28
    const way = Array.from({ length: c.far ? 5 : 8 }, (_, j): V3 => {
      const t = from + (j / 7) * 4.4
      const w = q * (0.82 + 0.18 * Math.sin(t * 3))
      return [
        (ex * Math.cos(t) + fx * Math.sin(t)) * w,
        (ey * Math.cos(t) + fy * Math.sin(t)) * w,
        r + (ez * Math.cos(t) + fz * Math.sin(t)) * w,
      ]
    })
    c.horn(way, c.far ? 0.009 : 0.0048, 0.003, i % 3 !== 0 ? '#a98752' : '#8a6a3e', 4)
  }
  c.bones = { fore: 0, hind: 0, hip: r, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
}

const snake = (c: Clay) => {
  const n = c.far ? 12 : 30
  const mark = (a: number, up: number) =>
    up < -0.4 ? '#e6d2a4' : Math.sin(a * 62) > 0.25 && up > 0.1 ? '#5b3b22' : a > 0.93 ? '#e8dcc0' : '#bf935a'
  wave(c, 0.034, 0.13, 0.27, () =>
    c.loft(
      Array.from({ length: n }, (_, i): [number, number, number, number, number] => {
        const t = i / (n - 1)
        const r =
          0.016 *
            Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.62)) *
            (t > 0.92 ? 0.8 : 1) *
            (t > 0.7 ? 1 - (t - 0.7) * 1.7 : 1) +
          0.003
        return [0.25 - t * 0.62, 0, r * 0.95, r * 1.1, r]
      }),
      mark,
      8,
    ),
  )
  // The rattle, up and buzzing.
  c.on(TAIL, [-0.36, 0.006, 1, 0], () => {
    for (let i = 0; i < 4; i++) {
      c.ball(
        -0.365 - i * 0.006,
        0,
        0.01 + i * 0.011,
        0.012,
        0.014 - i * 0.002,
        0.012,
        i % 2 !== 0 ? '#d8c494' : '#b89a64',
        1,
        0,
      )
    }
  })
  c.on(FACE, [0.24, 0.012, 0.245, 0.014], () => {
    c.loft(
      [
        [0.24, 0, 0.014, 0.012, 0.011],
        [0.265, 0, 0.018, 0.022, 0.0135],
        [0.29, 0, 0.018, 0.016, 0.011],
        [0.306, 0, 0.015, 0.009, 0.007],
      ],
      '#c59a5e',
      8,
    )
    c.fine(() => {
      c.both((s) => {
        c.ball(0.283, s * 0.0135, 0.025, 0.007, 0.005, 0.007, '#1b140c', 0, 0)
        c.sheet(
          [
            [0.322, 0, 0.012],
            [0.345, s * 0.008, 0.011],
            [0.344, s * 0.004, 0.011],
          ],
          '#a8262a',
        )
      })
      c.slab(0.313, 0, 0.0115, 0.022, 0.003, 0.022, 0.003, 0.001, '#a8262a')
    })
  })
  c.bones = { fore: 0.1, hind: -0.1, hip: 0, neck: [0.24, 0.012], skull: [0.245, 0.014], nose: [0.3, 0.014], belly: 0 }
}

const roadrunner = (c: Clay) => {
  const b = bird(c, {
    hip: 0.1,
    body: [0.09, 0.036, 0.038],
    up: 0.12,
    coat: under('#6f5a42', '#e9dcc2', -0.3),
    leg: [0.0075, '#6a7f8c'],
    neck: [0.035, 0.06],
    throat: [0.024, 0.019],
    collar: under('#7a6448', '#e9dcc2', -0.5),
    skull: 0.021,
    face: '#6a543c',
    beak: [0.05, 0.0085, '#4a4640'],
    wing: [0.13, 0.08, 0.06, '#6f5a42', '#4a3a2b'],
    tail: [0.17, 0.018, '#3a2f26'],
  })
  b.head(() => {
    for (const [x, h] of [
      [-0.012, 0.03],
      [0, 0.036],
      [0.01, 0.028],
    ] as const) {
      c.rod([b.hx + x, 0, b.hz + 0.018], [b.hx + x - 0.02, 0, b.hz + 0.018 + h], 0.007, 0.001, '#3f3022', 4)
    }
    c.fine(() => c.both((s) => c.ball(b.hx, s * 0.0165, b.hz + 0.009, 0.018, 0.005, 0.008, '#d8653a', 0, 0)))
  })
}

export const DESERT: Array<Kind> = [
  {
    id: 'camel',
    biome: 'desert',
    home: 'open',
    shape: camel,
    coats: ['#ffffff', '#eadcc6', '#d8bf9c'],
    many: [3, 4],
    young: 1,
    walk: 0.24,
    run: 0.75,
    stride: 0.56,
    room: 9,
    line: true,
    likes: { stand: 4, lie: 5, look: 2, eat: 1 },
    trips: [40, 80],
    card: {
      icon: 'paw-print',
      tone: 'gold',
      name: 'A camel',
      sub: 'Ran dry before it was a coating',
      lines: [
        'Flood coolant? I had a drink in March.',
        'One hump is stock, the other is stock allowance.',
        'Dry machining is a lifestyle.',
      ],
    },
  },
  {
    id: 'fennec',
    biome: 'desert',
    den: 'burrow',
    home: 'open',
    shape: fennec,
    many: [2, 3],
    young: 1,
    walk: 0.24,
    run: 1.1,
    stride: 0.15,
    room: 5,
    awake: 'night',
    likes: { sit: 4, look: 4, lie: 3, hunt: 3 },
    shy: 2,
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A fennec',
      sub: 'Chatter detection, up to 40 kHz',
      lines: ['I heard your spindle bearing. Two weeks, tops.', 'These are not ears. They are heat sinks.'],
    },
  },
  {
    id: 'scorpion',
    biome: 'desert',
    home: 'open',
    shape: scorpion,
    many: [1, 2],
    walk: 0.1,
    run: 0.4,
    stride: 0.05,
    how: 'crawl',
    room: 2.5,
    apart: 5,
    awake: 'always',
    likes: { stand: 6, look: 2 },
    trips: [15, 40],
    card: {
      icon: 'bug',
      tone: 'orange',
      name: 'A scorpion',
      sub: 'Two clamps and a live tool',
      lines: ['Tail stock. Get it? Tail. Stock.', 'Do not reach into the enclosure.'],
    },
  },
  {
    id: 'vulture',
    biome: 'desert',
    also: ['savanna'],
    home: 'sky',
    shape: vulture,
    many: [2, 3],
    walk: 0.1,
    run: 1.8,
    stride: 0.1,
    how: 'fly',
    room: 11,
    likes: { look: 4, stand: 4, wash: 2 },
    card: {
      icon: 'feather',
      tone: 'sky',
      name: 'A vulture',
      sub: 'Scrap dealer',
      lines: [
        'I am not waiting for anyone in particular. How is your tool life?',
        'Best price for used parts. No questions.',
      ],
    },
  },
  {
    id: 'coyote',
    biome: 'desert',
    home: 'open',
    shape: coyote,
    coats: ['#ffffff', '#e2d2bc'],
    many: [1, 1],
    walk: 0.27,
    run: 1.05,
    stride: 0.27,
    room: 9,
    likes: { sit: 4, look: 3, lie: 3 },
    shy: 2.4,
    trips: [16, 36],
    card: {
      icon: 'cactus',
      tone: 'green',
      name: 'A coyote',
      sub: 'Has chased the same tumbleweed since setup',
      lines: [
        'I will catch it when the wind drops. The wind never drops.',
        'Ordered a rocket and an anvil. Got a purchase order number.',
      ],
    },
  },
  {
    id: 'roadrunner',
    biome: 'desert',
    home: 'open',
    shape: roadrunner,
    many: [1, 1],
    walk: 0.3,
    run: 1.9,
    stride: 0.16,
    room: 9,
    likes: { look: 5, eat: 3, stand: 2 },
    shy: 2.6,
    trips: [14, 34],
    card: {
      icon: 'wind',
      name: 'A roadrunner',
      sub: 'Rapid traverse, 1,000 inches a minute',
      lines: ['G0. Beep, beep.', 'Everyone laughs at rapids until there is a clamp in the way.'],
    },
  },
  {
    id: 'snake',
    biome: 'desert',
    home: 'open',
    shape: snake,
    many: [1, 1],
    walk: 0.11,
    run: 0.3,
    stride: 0.164,
    how: 'slither',
    room: 4,
    awake: 'always',
    likes: { stand: 6, look: 2 },
    trips: [25, 60],
    card: {
      icon: 'wave-sine',
      tone: 'green',
      name: 'A rattlesnake',
      sub: 'Audible chatter, fully intentional',
      lines: ['That sound means you are too close. Same as on a lathe.', 'One flute. Infinite helix.'],
    },
  },
]
export const TUMBLEWEED: Kind = {
  id: 'tumbleweed',
  biome: 'desert',
  home: 'open',
  shape: tumbleweed,
  many: [1, 1],
  walk: 0.4,
  run: 1.2,
  stride: 0.82,
  how: 'roll',
  room: 9,
  likes: { stand: 1 },
  trips: [7, 20],
  card: {
    icon: 'grains',
    tone: 'gold',
    name: 'A tumbleweed',
    sub: 'Bird nest, long since cut loose',
    lines: ['Started out as a chip on a stringy job. Now I travel.'],
  },
}
