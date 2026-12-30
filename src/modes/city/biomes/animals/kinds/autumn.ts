/* The animals of the autumn biome: a model and the habits of each kind. */
import { type Clay, TAIL, type V3, under } from '../clay'
import { bird, BLACK, quad, tail } from '../body'
import type { Kind } from '../kind'

const moose = (c: Clay) => {
  const q = quad(c, {
    hip: 0.33,
    len: 0.36,
    chest: [0.09, 0.125],
    waist: [0.084, 0.1],
    rump: [0.076, 0.094],
    back: [0.03, 0, -0.01],
    coat: under('#4c3628', '#6a4e3a', -0.4),
    leg: [0.046, 0.018],
    limbs: '#4c3628',
    socks: '#a89880',
    hoof: '#1a1412',
    neck: [0.13, 0.05],
    throat: [0.084, 0.056],
    skull: [0.06, 0.044, 0.05],
    snout: [0.1, 0.034, 0.036],
    face: '#523b2c',
    muzzle: '#6a5040',
    nose: '',
    tip: 0.55,
    eye: 0.13,
  })
  q.ears(-0.04, 0.036, 0.026, 0.06, 0.02, 1, '#4c3628', '#a08870')
  q.face(() => {
    c.ball(...q.at(0.15, 0, -0.02), 0.05, 0.07, 0.066, '#6a5040').ball(
      ...q.at(0.01, 0, -0.09),
      0.03,
      0.018,
      0.09,
      '#3a2a20',
    )
    // Shovels, with fingers.
    c.both((s) => {
      const p = (l: number, y: number, h: number) => q.at(l, s * y, h)
      c.rod(p(-0.02, 0.03, 0.04), p(-0.03, 0.1, 0.055), 0.014, 0.012, '#b99a6c', 6)
      const rim: Array<V3> = [
        p(0.03, 0.1, 0.055),
        p(0.05, 0.16, 0.075),
        p(0.02, 0.24, 0.13),
        p(-0.04, 0.27, 0.16),
        p(-0.1, 0.24, 0.14),
        p(-0.09, 0.15, 0.08),
        p(-0.05, 0.1, 0.055),
      ]
      const m = p(-0.025, 0.17, 0.085)
      const n = p(-0.025, 0.172, 0.068)
      rim.forEach((a, i) => {
        const b = rim[(i + 1) % rim.length]!
        c.sheet(s > 0 ? [m, a, b] : [m, b, a], '#c9ab7c').sheet(s > 0 ? [n, b, a] : [n, a, b], '#a5875c')
      })
      for (const [i, l, y, h] of [
        [1, 0.09, 0.17, 0.11],
        [2, 0.05, 0.28, 0.18],
        [3, -0.035, 0.32, 0.215],
        [4, -0.12, 0.28, 0.19],
      ] as const) {
        c.rod(rim[i]!, p(l, y, h), 0.012, 0.002, '#d8bc8c', 5)
      }
    })
  })
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.016],
      [0.02, -0.02, 0.014],
      [0.03, -0.045, 0.004],
    ],
    '#3a2a20',
  )
}
const owl = (c: Clay) => {
  const b = bird(c, {
    hip: 0.03,
    body: [0.075, 0.05, 0.05],
    up: 1.15,
    coat: under('#7a5a3a', '#d8c09a', 0.1),
    leg: [0.009, '#d8b060'],
    neck: [0.002, 0.036],
    throat: [0.046, 0.044],
    skull: 0.034,
    face: '#7a5a3a',
    beak: [0.004, 0.007, '#3a3026'],
    wing: [0.32, 0.13, 0.1, '#7a5a3a', '#6a4c30', '#523a26'],
    tail: [0.05, 0.03, '#5a4029'],
    eyes: '#1a1208',
  })
  b.head(() =>
    c.both((s) => {
      c.ball(b.hx + 0.026, s * 0.02, b.hz + 0.008, 0.02, 0.042, 0.044, '#e6d2ac', 0, 1)
        .lit(0.55, () => c.ball(b.hx + 0.034, s * 0.019, b.hz + 0.01, 0.014, 0.026, 0.026, '#f2a81e', 0, 1))
        .ball(b.hx + 0.04, s * 0.019, b.hz + 0.01, 0.008, 0.013, 0.013, BLACK, 0, 0)
      c.rod([b.hx + 0.006, s * 0.022, b.hz + 0.032], [b.hx + 0.002, s * 0.04, b.hz + 0.066], 0.012, 0.001, '#5a4029', 5)
    }),
  )
}
const squirrel = (c: Clay) => {
  const q = quad(c, {
    hip: 0.045,
    len: 0.09,
    chest: [0.026, 0.028],
    waist: [0.028, 0.03],
    rump: [0.032, 0.035],
    coat: under('#b5541f', '#f6e8d2', -0.35),
    leg: [0.017, 0.0075],
    paw: 0.012,
    neck: [0.03, 0.028],
    throat: [0.024, 0.021],
    skull: [0.027, 0.023, 0.023],
    snout: [0.017, 0.0095, 0.0095],
    muzzle: '#e6b88a',
    nose: BLACK,
    tip: 0.25,
    eye: 0.3,
    gait: 'hop',
  })
  q.ears(-0.01, 0.014, 0.016, 0.03, 0.01, 0.35, '#8a3c16')
  // A question mark.
  tail(
    c,
    q.tail,
    [
      [-0.008, -0.004, 0.012],
      [0.035, 0.012, 0.022],
      [0.058, 0.05, 0.028],
      [0.052, 0.095, 0.03],
      [0.06, 0.125, 0.026],
      [0.084, 0.135, 0.014],
      [0.096, 0.128, 0.003],
    ],
    (a) => (a > 0.8 ? '#d8803c' : '#a84a1a'),
    8,
  )
}
const hedgehog = (c: Clay) => {
  const q = quad(c, {
    hip: 0.03,
    len: 0.07,
    chest: [0.036, 0.036],
    waist: [0.045, 0.043],
    rump: [0.04, 0.038],
    coat: '#5a4636',
    leg: [0.013, 0.008],
    limbs: '#8a7058',
    paw: 0.012,
    neck: [0.024, 0.006],
    throat: [0.032, 0.028],
    skull: [0.026, 0.025, 0.023],
    snout: [0.024, 0.009, 0.009],
    face: '#c9ab86',
    nose: BLACK,
    tip: 0.2,
    eye: 0.26,
  })
  q.ears(-0.004, 0.02, 0.014, 0.014, 0.011, 0.8, '#9a7c60')
  // Four flutes would do. It has four hundred.
  const rows = c.far ? 3 : 7
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < (c.far ? 5 : 9); k++) {
      const u = (i / (rows - 1) - 0.5) * 2
      const v = ((k + (i % 2) * 0.5) / (c.far ? 4.5 : 8.5) - 0.5) * 2.7
      const [n, r] = [
        [Math.sin(u * 0.9) * -0.55 - 0.25, Math.sin(v) * 0.85, Math.cos(v) * 0.8],
        Math.sqrt(1 - u * u * 0.6),
      ] as const
      const [x, y, z] = [u * 0.05 - 0.004, Math.sin(v) * 0.044 * r, 0.043 + Math.cos(v) * 0.043 * r]
      c.rod(
        [x, y, z],
        [x + n[0] * 0.032, y + n[1] * 0.032, z + n[2] * 0.032],
        c.far ? 0.016 : 0.0095,
        0.001,
        (a) => (a > 0.5 ? '#e6d6bc' : '#6a5240'),
        4,
      )
    }
  }
}
const fox = (c: Clay) => {
  const q = quad(c, {
    hip: 0.13,
    len: 0.18,
    chest: [0.038, 0.048],
    waist: [0.033, 0.039],
    rump: [0.036, 0.043],
    coat: under('#d0602a', '#fbf3e4', -0.35),
    leg: [0.024, 0.011],
    limbs: '#c65a28',
    socks: '#1f1816',
    paw: 0.016,
    hoof: '#1f1816',
    neck: [0.05, 0.05],
    throat: [0.037, 0.029],
    skull: [0.041, 0.035, 0.032],
    snout: [0.046, 0.0115, 0.0115],
    face: (_a, up) => (up < -0.15 ? '#fdf8ee' : '#d4652c'),
    nose: BLACK,
    tip: 0.25,
    eye: 0.2,
    gait: 'trot',
  })
  q.ears(-0.02, 0.022, 0.02, 0.046, 0.019, 0.35, '#1f1816', '#f3dcc0')
  tail(
    c,
    q.tail,
    [
      [-0.005, 0, 0.011],
      [0.05, -0.022, 0.028],
      [0.105, -0.045, 0.034],
      [0.15, -0.058, 0.026],
      [0.185, -0.064, 0.004],
    ],
    (a) => (a > 0.7 ? '#fdf8ee' : '#cb5c28'),
    8,
  )
}
const bear = (c: Clay) => {
  const q = quad(c, {
    hip: 0.18,
    len: 0.28,
    chest: [0.105, 0.115],
    waist: [0.112, 0.112],
    rump: [0.11, 0.112],
    back: [0.035, 0, 0],
    coat: '#5b3a25',
    leg: [0.058, 0.036],
    limbs: '#4f3220',
    paw: 0.038,
    hoof: '#33211a',
    neck: [0.09, 0.02],
    throat: [0.086, 0.068],
    skull: [0.066, 0.06, 0.058],
    snout: [0.05, 0.025, 0.025],
    face: '#64412a',
    muzzle: '#b08a60',
    nose: BLACK,
    tip: 0.3,
    eye: 0.14,
    gait: 'amble',
  })
  q.ears(-0.036, 0.044, 0.04, 0.032, 0.024, 0.6, '#4a2f1e', '#8a6444')
  tail(
    c,
    q.tail,
    [
      [-0.01, -0.01, 0.02],
      [0.02, -0.015, 0.022],
      [0.034, -0.02, 0.006],
    ],
    '#4f3220',
  )
}
const stag = (c: Clay, horns: boolean) => {
  const q = quad(c, {
    hip: 0.24,
    len: 0.27,
    chest: [0.061, 0.08],
    waist: [0.055, 0.066],
    rump: [0.056, 0.072],
    coat: under('#97613a', '#d8c0a0', -0.6),
    leg: [0.036, 0.0128],
    limbs: '#8a5834',
    hoof: '#201712',
    neck: [0.085, 0.13],
    throat: [horns ? 0.06 : 0.048, 0.034],
    skull: [0.047, 0.031, 0.034],
    snout: [0.06, 0.0165, 0.018],
    face: '#8f5c38',
    nose: BLACK,
    tip: 0.42,
  })
  q.ears(-0.026, 0.027, 0.02, 0.062, 0.02, 1.1, '#8a5834', '#ecd4bc')
  if (horns) {
    q.neck(() => {
      const [a, b] = [c.bones.neck, c.bones.skull]
      c.ball((a[0] + b[0]) / 2 - 0.006, 0, (a[1] + b[1]) / 2 - 0.012, 0.13, 0.092, 0.12, '#6d452a', 0.9)
    })
    q.face(() =>
      c.both((s) => {
        const way: Array<V3> = [
          q.at(-0.006, s * 0.015, 0.03),
          q.at(-0.05, s * 0.06, 0.09),
          q.at(-0.06, s * 0.11, 0.17),
          q.at(-0.02, s * 0.12, 0.25),
        ]
        c.horn(way, 0.0105, 0.003, '#c9ae84', 6)
        for (const [i, t, e] of [
          [0, 0.25, [0.05, 0.04, 0.09]],
          [1, 0.1, [0.01, 0.085, 0.14]],
          [2, 0.2, [-0.1, 0.145, 0.235]],
          [2, 0.5, [0.03, 0.09, 0.24]],
        ] as const) {
          const [a, b] = [way[i]!, way[i + 1]!]
          c.rod(
            [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
            q.at(e[0], s * e[1], e[2]),
            0.0078,
            0.002,
            '#d8c098',
            5,
          )
        }
      }),
    )
  }
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.014],
      [0.022, -0.012, 0.016],
      [0.036, -0.044, 0.006],
    ],
    '#f3e8d6',
  )
}
const turkey = (c: Clay) => {
  const b = bird(c, {
    hip: 0.09,
    body: [0.1, 0.07, 0.072],
    up: 0.4,
    coat: '#4a3020',
    leg: [0.01, '#c07a5a'],
    neck: [0.045, 0.09],
    throat: [0.032, 0.016],
    collar: (a) => (a > 0.55 ? '#c8483c' : '#5a3a26'),
    bends: [[0.045, 0.04]],
    skull: 0.02,
    face: '#7f9fc0',
    beak: [0.02, 0.008, '#e8c878'],
    wing: [0.24, 0.13, 0.09, '#5a3a26', '#7a5638', '#d8c4a0'],
    tail: [0.03, 0.02, '#3a2418'],
  })
  b.head(() => c.ball(b.hx + 0.02, 0, b.hz - 0.02, 0.014, 0.01, 0.045, '#d43a2e', 0, 0))
  // The fan.
  const [x, z] = b.on(-0.078, 0.02)
  c.on(TAIL, [x, z, 0.5, 0], () => {
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.24
      const [s, k] = [Math.sin(a), Math.cos(a)]
      const p = (r: number, w: number): V3 => [x - 0.02 - r * 0.25, s * r + k * w, z + k * r - s * w]
      for (const [r0, r1, w0, w1, col] of [
        [0.02, 0.12, 0.008, 0.02, '#6a4428'],
        [0.12, 0.14, 0.02, 0.022, '#1f1512'],
        [0.14, 0.16, 0.022, 0.018, '#e6d2ac'],
      ] as const) {
        c.sheet([p(r0, -w0), p(r1, -w1), p(r1, w1), p(r0, w0)], col).sheet(
          [p(r0, w0), p(r1, w1), p(r1, -w1), p(r0, -w0)],
          col,
        )
      }
    }
  })
}

export const AUTUMN: Array<Kind> = [
  {
    id: 'moose',
    biome: 'autumn',
    also: ['tundra'],
    home: 'wood',
    shape: moose,
    many: [1, 2],
    walk: 0.21,
    run: 1,
    stride: 0.5,
    room: 8,
    likes: { eat: 5, stand: 5, look: 3, lie: 2 },
    trips: [35, 80],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A moose',
      sub: 'Exceeds the work envelope',
      lines: [
        'I do not fit through the door. I never check first.',
        'Antlers are 6 feet over all, unless otherwise specified.',
      ],
    },
  },
  {
    id: 'owl',
    biome: 'autumn',
    also: ['alps', 'blossom'],
    home: 'tree',
    shape: owl,
    many: [1, 2],
    walk: 0.1,
    run: 1.3,
    stride: 0.05,
    how: 'fly',
    room: 9,
    awake: 'night',
    likes: { look: 6, stand: 4, call: 2, sleep: 2 },
    trips: [20, 50],
    card: {
      icon: 'bird',
      tone: 'orange',
      name: 'An owl',
      sub: 'Third shift supervisor',
      lines: ['Who? WHO left the coolant on?', 'My head is a B axis. 270 degrees, no backlash.'],
    },
  },
  {
    id: 'squirrel',
    biome: 'autumn',
    also: ['downtown', 'alps'],
    home: 'wood',
    shape: squirrel,
    coats: ['#ffffff', '#c8a898', '#9a9088'],
    many: [2, 3],
    walk: 0.34,
    run: 1.2,
    stride: 0.17,
    how: 'hop',
    room: 4,
    apart: 5,
    likes: { sit: 5, eat: 4, tall: 2, look: 2 },
    shy: 1.8,
    trips: [5, 14],
    card: {
      icon: 'acorn',
      tone: 'orange',
      name: 'A squirrel',
      sub: 'Tool crib manager',
      lines: [
        'I buried 400 nuts. M6. Do not ask me where.',
        'Everything is in its place. I just do not know the place.',
      ],
    },
  },
  {
    id: 'hedgehog',
    biome: 'autumn',
    also: ['downtown'],
    home: 'wood',
    shape: hedgehog,
    many: [1, 2],
    young: 0,
    walk: 0.1,
    run: 0.3,
    stride: 0.07,
    how: 'waddle',
    room: 3,
    awake: 'night',
    likes: { eat: 5, look: 2, stand: 2 },
    shy: 0.9,
    trips: [12, 30],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A hedgehog',
      sub: '6,000 flutes',
      lines: ['High feed? No. High flute.', 'I roll up and I am a wire wheel.'],
    },
  },
  {
    id: 'fox',
    biome: 'autumn',
    also: ['downtown', 'alps'],
    home: 'wood',
    shape: fox,
    many: [1, 2],
    young: 1,
    walk: 0.24,
    run: 1.3,
    stride: 0.25,
    room: 7,
    awake: 'night',
    likes: { sit: 3, look: 3, lie: 3, hunt: 4, sleep: 2 },
    shy: 2.2,
    trips: [18, 45],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A fox',
      sub: 'Outsourcing specialist',
      lines: ['The hen house said they had capacity.', 'I quoted low. They will find out why.'],
    },
  },
  {
    id: 'bear',
    biome: 'autumn',
    also: ['alps'],
    home: 'wood',
    shape: bear,
    coats: ['#ffffff', '#c8b0a0'],
    many: [1, 1],
    young: 0,
    walk: 0.18,
    run: 1.1,
    stride: 0.33,
    room: 7,
    likes: { eat: 5, sit: 4, stand: 2, tall: 1, sleep: 2 },
    trips: [30, 70],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A bear',
      sub: 'Runs it until the bearings go',
      lines: [
        'Six months of planned downtime a year. It is in the contract.',
        'I am a bear. She is bearing. They are bearings.',
      ],
    },
  },
  {
    id: 'deer',
    biome: 'autumn',
    also: ['downtown', 'alps'],
    home: 'open',
    shape: (c) => stag(c, false),
    coats: ['#ffffff', '#e2ccb4', '#cbb098'],
    many: [3, 5],
    young: 1,
    walk: 0.2,
    run: 1.6,
    stride: 0.38,
    room: 7,
    likes: { eat: 6, look: 4, lie: 3, stand: 2 },
    shy: 2.8,
    trips: [30, 75],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A deer',
      sub: 'Dear part, they said. I misheard',
      lines: ['I heard the word “deadline” and froze.', 'Headlights are a kind of inspection.'],
    },
  },
  {
    id: 'stag',
    biome: 'autumn',
    home: 'open',
    shape: (c) => stag(c, true),
    many: [1, 1],
    walk: 0.2,
    run: 1.5,
    stride: 0.4,
    room: 8,
    likes: { look: 5, stand: 5, eat: 3, call: 3 },
    shy: 2.4,
    trips: [35, 80],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A stag',
      sub: 'Ten points. Ten-point inspection',
      lines: [
        'They fall off every year and grow back larger. Try that with a fixture.',
        'I call it a rack. The shop calls it storage.',
      ],
    },
  },
  {
    id: 'turkey',
    biome: 'autumn',
    home: 'open',
    shape: turkey,
    many: [3, 4],
    walk: 0.15,
    run: 0.8,
    stride: 0.13,
    how: 'waddle',
    room: 4,
    likes: { eat: 6, look: 3, call: 2, stand: 2 },
    shy: 1.6,
    trips: [15, 40],
    card: {
      icon: 'bird',
      tone: 'orange',
      name: 'A turkey',
      sub: 'Turning center. Turn, key',
      lines: [
        'A turnkey solution. I have heard it. Every November.',
        'I fan out at 11 stations. Live tooling, for now.',
      ],
    },
  },
]
