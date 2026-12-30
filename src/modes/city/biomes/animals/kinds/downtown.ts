/* The animals of the downtown biome: a model and the habits of each kind. */
import { type Clay, STEEL, under, type V3 } from '../clay'
import { bird, BLACK, quad, tail } from '../body'
import type { Kind } from '../kind'

const cat = (c: Clay) => {
  const q = quad(c, {
    hip: 0.09,
    len: 0.13,
    chest: [0.028, 0.034],
    waist: [0.027, 0.03],
    rump: [0.029, 0.034],
    coat: under('#efe9e2', '#ffffff', -0.5),
    mark: { what: 'stripes', color: '#b3a698', fine: 230 },
    leg: [0.017, 0.0088],
    paw: 0.013,
    neck: [0.034, 0.038],
    throat: [0.026, 0.022],
    skull: [0.031, 0.031, 0.028],
    snout: [0.012, 0.013, 0.011],
    nose: '#e08a86',
    tip: 0.1,
    eye: 0.27,
    eyes: '#2f7a3a',
  })
  c.marked(null, () => {
    q.ears(-0.006, 0.019, 0.02, 0.028, 0.013, 0.25, '#ded6cd', '#f0b8b0')
    q.face(() =>
      c.fine(() =>
        c.both((s) => {
          for (const h of [0, 0.004]) {
            c.rod(
              q.at(0.034, s * 0.012, -0.01 + h),
              q.at(0.03, s * 0.038, -0.012 + h * 2),
              0.0008,
              0.0005,
              '#ffffff',
              3,
            )
          }
        }),
      ),
    )
  })
  tail(
    c,
    q.tail,
    [
      [-0.004, 0, 0.009],
      [0.03, 0.02, 0.008],
      [0.045, 0.06, 0.0078],
      [0.05, 0.1, 0.0074],
      [0.068, 0.124, 0.007],
      [0.084, 0.122, 0.003],
    ],
    (a) => (Math.floor(a * 9) % 2 !== 0 ? '#c8bdb2' : '#efe9e2'),
  )
}
const pigeon = (c: Clay) => {
  bird(c, {
    hip: 0.034,
    body: [0.062, 0.031, 0.032],
    up: 0.15,
    coat: '#98a2b0',
    leg: [0.006, '#d8605a'],
    neck: [0.022, 0.03],
    throat: [0.024, 0.017],
    collar: (_a, up) => (up > 0 ? '#4a8a78' : '#8a5a9a'),
    skull: 0.018,
    face: '#7f8a9a',
    beak: [0.014, 0.0055, '#4a4440'],
    wing: [0.18, 0.08, 0.055, '#aab4c0', '#8a95a4', '#4a525e'],
    tail: [0.045, 0.02, '#5a6472'],
    eyes: '#e8702a',
  })
}
const raccoon = (c: Clay) => {
  const q = quad(c, {
    hip: 0.08,
    len: 0.14,
    chest: [0.044, 0.046],
    waist: [0.05, 0.051],
    rump: [0.052, 0.054],
    coat: under('#8a8a90', '#b4b2b0', -0.3),
    leg: [0.022, 0.012],
    limbs: '#5a5a62',
    paw: 0.016,
    hoof: '#2b2a30',
    neck: [0.04, 0.032],
    throat: [0.04, 0.035],
    skull: [0.039, 0.04, 0.035],
    snout: [0.026, 0.0125, 0.012],
    face: (a, up, s) =>
      a > 0.36 && a < 0.66 && up > -0.5 && up < 0.72 && Math.abs(s) > 0.3
        ? '#1c1b20'
        : a > 0.6
          ? '#eeeae4'
          : up > 0.72
            ? '#7a7a82'
            : '#dedad4',
    muzzle: '#f2eee8',
    nose: BLACK,
    tip: 0.2,
    eye: 0.17,
    eyes: '#f4f0e8',
  })
  q.face(() =>
    c.both((s) => {
      c.ball(...q.at(0.02, s * 0.027, 0.0), 0.034, 0.03, 0.022, '#1c1b20', 0.4, 1)
      c.fine(() => c.ball(...q.at(0.034, s * 0.032, 0.004), 0.009, 0.007, 0.009, '#f4f0e8', 0, 0))
    }),
  )
  q.ears(-0.016, 0.029, 0.022, 0.024, 0.017, 0.5, '#4a4a52', '#eeeae4')
  tail(
    c,
    q.tail,
    [
      [-0.008, 0, 0.014],
      [0.04, -0.015, 0.025],
      [0.09, -0.028, 0.026],
      [0.13, -0.03, 0.021],
      [0.155, -0.028, 0.004],
    ],
    (a) => (Math.floor(a * 9.9) % 2 !== 0 ? '#2b2a30' : '#a4a2a4'),
    8,
  )
}
const rabbit = (c: Clay) => {
  const q = quad(c, {
    hip: 0.05,
    len: 0.08,
    chest: [0.028, 0.031],
    waist: [0.034, 0.037],
    rump: [0.038, 0.043],
    coat: under('#a88a68', '#f0e6d6', -0.45),
    leg: [0.02, 0.0088],
    paw: 0.014,
    neck: [0.026, 0.03],
    throat: [0.027, 0.023],
    skull: [0.028, 0.024, 0.025],
    snout: [0.012, 0.0125, 0.012],
    muzzle: '#e2d2bc',
    nose: '#d88a84',
    tip: 0.2,
    eye: 0.27,
    gait: 'hop',
  })
  q.ears(-0.012, 0.011, 0.02, 0.066, 0.013, 0.16, '#9a7c5c', '#f0c8c0', 0.3)
  c.ball(q.tail[0] - 0.008, 0, q.tail[1], 0.034, 0.034, 0.032, '#fbf8f2')
}
const sheep = (c: Clay) => {
  const w = '#f4f0e6'
  const q = quad(c, {
    hip: 0.13,
    len: 0.19,
    chest: [0.07, 0.074],
    waist: [0.078, 0.08],
    rump: [0.074, 0.076],
    coat: w,
    leg: [0.02, 0.0125],
    limbs: '#2e2a2a',
    hoof: '#17140f',
    neck: [0.06, 0.04],
    throat: [0.05, 0.034],
    skull: [0.04, 0.028, 0.03],
    snout: [0.038, 0.018, 0.019],
    face: '#2e2a2a',
    nose: '#1a1616',
    tip: 0.45,
    eye: 0.17,
    eyes: '#e8d8a0',
  })
  // A cloud, more or less.
  const n = c.far ? 7 : 20
  for (let i = 0; i < n; i++) {
    const z = 1 - (1.5 * (i + 0.5)) / n
    const r = Math.sqrt(Math.max(0, 1 - z * z))
    const a = i * 2.4
    c.ball(
      Math.cos(a) * r * 0.115,
      Math.sin(a) * r * 0.062,
      0.155 + z * 0.062,
      0.076,
      0.062,
      0.062,
      i % 3 !== 0 ? w : '#ebe5d8',
      0,
      c.far ? 0 : 1,
    )
  }
  q.ears(-0.022, 0.024, 0.014, 0.042, 0.014, 1.4, '#2e2a2a')
  q.face(() => c.ball(...q.at(-0.02, 0, 0.034), 0.05, 0.046, 0.034, w))
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.018],
      [0.014, -0.02, 0.018],
      [0.02, -0.05, 0.008],
    ],
    w,
  )
}
const horse = (c: Clay) => {
  const q = quad(c, {
    hip: 0.29,
    len: 0.34,
    chest: [0.074, 0.1],
    waist: [0.074, 0.09],
    rump: [0.076, 0.096],
    coat: '#8a5230',
    leg: [0.042, 0.017],
    socks: '#4a2a1a',
    hoof: '#17120f',
    neck: [0.12, 0.16],
    throat: [0.07, 0.042],
    skull: [0.056, 0.036, 0.044],
    snout: [0.076, 0.022, 0.025],
    face: '#8a5230',
    nose: '',
    tip: 0.68,
  })
  q.ears(-0.03, 0.018, 0.034, 0.042, 0.013, 0.2, '#7a4628')
  q.face(() => c.ball(...q.at(0.05, 0, 0.03), 0.05, 0.02, 0.03, '#f4eee4', -0.7, 0))
  q.neck(() => {
    const [a, b] = [c.bones.neck, c.bones.skull]
    const m = '#2a1a12'
    c.loft(
      [0.05, 0.3, 0.55, 0.8, 1.02].map((t): [number, number, number, number, number] => [
        a[0] + (b[0] - a[0]) * t - 0.052 + t * 0.022,
        0.012,
        a[1] + (b[1] - a[1]) * t + 0.036,
        0.017,
        0.042,
      ]),
      m,
      7,
    )
    c.ball(b[0] + 0.02, 0, b[1] + 0.05, 0.06, 0.03, 0.03, m)
  })
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.016],
      [0.045, -0.03, 0.022],
      [0.06, -0.12, 0.026],
      [0.055, -0.2, 0.02],
      [0.05, -0.25, 0.004],
    ],
    '#2a1a12',
  )
}
const duck = (c: Clay) => {
  const b = bird(c, {
    hip: 0.026,
    body: [0.075, 0.04, 0.036],
    up: 0.08,
    coat: (a) => (a > 0.72 ? '#6a4030' : '#b8b4ac'),
    leg: [0.0075, '#e8862a'],
    neck: [0.028, 0.045],
    throat: [0.024, 0.018],
    collar: (a) => (a < 0.5 ? '#f4f2ec' : '#1f6a48'),
    skull: 0.022,
    face: '#1f6a48',
    beak: [0.006, 0.006, '#eab23a'],
    wing: [0.18, 0.075, 0.05, '#a8a298', '#8a8478', '#3a5aa8'],
    tail: [0.034, 0.018, '#2b2a2c'],
  })
  b.head(() =>
    c.loft(
      [
        [b.hx + 0.022, 0, b.hz, 0.01, 0.0085],
        [b.hx + 0.044, 0, b.hz - 0.003, 0.012, 0.0045],
        [b.hx + 0.054, 0, b.hz - 0.004, 0.008, 0.002],
      ],
      '#eab23a',
      7,
    ),
  )
}
const swan = (c: Clay) => {
  const w = '#fbfaf6'
  const b = bird(c, {
    hip: 0.04,
    body: [0.13, 0.066, 0.06],
    up: 0.06,
    coat: w,
    leg: [0.011, '#2b2a2c'],
    neck: [0.05, 0.16],
    throat: [0.03, 0.017],
    bends: [
      [0.055, 0.03],
      [0.062, 0.075],
      [0.04, 0.12],
    ],
    skull: 0.025,
    beak: [0.032, 0.0105, '#e8762a'],
    wing: [0.42, 0.16, 0.1, w, '#f4f2ec', '#ebe8e0'],
    tail: [0.05, 0.03, w],
  })
  b.head(() => c.ball(b.hx + 0.028, 0, b.hz + 0.014, 0.018, 0.016, 0.016, BLACK, 0, 0))
}
export const hen = (c: Clay) => {
  const b = bird(c, {
    hip: 0.05,
    body: [0.062, 0.04, 0.042],
    up: 0.35,
    coat: '#c8702e',
    leg: [0.0065, '#e8b03a'],
    neck: [0.022, 0.042],
    throat: [0.028, 0.018],
    collar: '#d88a3e',
    skull: 0.019,
    face: '#d88a3e',
    beak: [0.014, 0.0065, '#f0c04a'],
    wing: [0.12, 0.075, 0.05, '#b0602a', '#9a5024'],
    tail: [0.03, 0.02, '#5a2f1c'],
  })
  b.head(() => {
    for (const [x, h] of [
      [-0.008, 0.024],
      [0.004, 0.03],
      [0.015, 0.024],
    ] as const) {
      c.ball(b.hx + x, 0, b.hz + h, 0.013, 0.007, 0.018, '#d8281e', 0, 0)
    }
    c.ball(b.hx + 0.022, 0, b.hz - 0.014, 0.01, 0.009, 0.018, '#d8281e', 0, 0)
  })
  const [x, z] = b.on(-0.055, 0.02)
  c.on(8, [x, z, 0.8, 0], () => {
    for (let i = -2; i <= 2; i++) {
      c.sheet(
        [
          [x + 0.01, i * 0.003, z],
          [x - 0.03, i * 0.012, z + 0.045],
          [x - 0.052, i * 0.013, z + 0.034],
          [x - 0.012, i * 0.003, z - 0.012],
        ] satisfies Array<V3>,
        '#5a2f1c',
      ).sheet(
        [
          [x - 0.012, i * 0.003, z - 0.012],
          [x - 0.052, i * 0.013, z + 0.034],
          [x - 0.03, i * 0.012, z + 0.045],
          [x + 0.01, i * 0.003, z],
        ] satisfies Array<V3>,
        '#7a4224',
      )
    }
  })
}

const swallow = (c: Clay) => {
  bird(c, {
    hip: 0.02,
    body: [0.052, 0.019, 0.02],
    up: 0.1,
    coat: under('#22304f', '#f4ece2', -0.1),
    leg: [0.004, '#3a3030'],
    neck: [0.02, 0.008],
    throat: [0.016, 0.014],
    collar: under('#22304f', '#b8482c', 0),
    skull: 0.0145,
    beak: [0.01, 0.004, '#1a1a1c'],
    wing: [0.17, 0.05, 0.02, '#22304f', '#1c2740', '#131a2c'],
    tail: [0.075, 0.012, '#1c2740'],
  })
  c.both((s) =>
    c.sheet(
      [
        [-0.09, s * 0.008, 0.03],
        [-0.15, s * 0.034, 0.03],
        [-0.1, s * 0.002, 0.03],
      ],
      '#1c2740',
    ),
  )
}
const goose = (c: Clay) => {
  bird(c, {
    hip: 0.05,
    body: [0.11, 0.05, 0.05],
    up: 0.02,
    coat: under('#8a7a66', '#e8e2d6', -0.4),
    leg: [0.009, '#2b2622'],
    neck: [0.12, 0.02],
    throat: [0.024, 0.017],
    collar: '#231f1d',
    skull: 0.021,
    face: '#231f1d',
    beak: [0.026, 0.0085, '#1a1614'],
    wing: [0.34, 0.12, 0.08, '#8a7a66', '#6b5e50', '#3a332c'],
    tail: [0.05, 0.03, '#2b2622'],
  })
}
/** The lid never fit. */
const trash = (c: Clay) => {
  const [g, d] = ['#8d979c', '#6d777c']
  c.lit(STEEL, () => {
    c.loft(
      [
        [0, 0.0001, 0.002, 0.068, 0.068],
        [0, 0, 0.02, 0.07, 0.07],
        [0, 0, 0.2, 0.08, 0.08],
        [0, 0, 0.206, 0.086, 0.086],
        [0, 0, 0.214, 0.086, 0.086],
      ],
      g,
      14,
    )
    c.fine(() => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283
        c.rod(
          [Math.cos(a) * 0.0715, Math.sin(a) * 0.0715, 0.02],
          [Math.cos(a) * 0.081, Math.sin(a) * 0.081, 0.2],
          0.005,
          0.005,
          d,
          4,
        )
      }
    })
    const from = c.corners
    c.loft(
      [
        [0, 0.0001, 0, 0.09, 0.09],
        [0, 0, 0.016, 0.088, 0.088],
        [0, 0, 0.036, 0.03, 0.03],
      ],
      g,
      14,
    ).rod([-0.02, 0, 0.05], [0.02, 0, 0.05], 0.006, 0.006, d, 5)
    c.turn(from, [0, 0, 0], 'x', 1.15)
  })
  c.ball(0.02, 0.01, 0.222, 0.1, 0.09, 0.05, '#22262a', 0.3)
    .ball(-0.03, -0.02, 0.23, 0.05, 0.05, 0.05, '#c8a24a', 0, 0)
    .slab(0.04, -0.03, 0.21, 0.03, 0.03, 0.026, 0.026, 0.06, '#d8d2c4')
  c.bones = { fore: 0, hind: 0, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
}

export const DOWNTOWN: Array<Kind> = [
  {
    id: 'cat',
    biome: 'downtown',
    rare: 0.6,
    home: 'street',
    shape: cat,
    coats: ['#ffffff', '#f0a860', '#4a4448', '#a8a4a8', '#d8b890'],
    many: [1, 2],
    size: 1.05,
    walk: 0.2,
    run: 1.1,
    stride: 0.17,
    room: 4,
    apart: 3,
    awake: 'always',
    likes: { sit: 6, lie: 5, wash: 5, sleep: 4, look: 3, hunt: 1 },
    shy: 1.2,
    trips: [15, 45],
    card: {
      icon: 'cat',
      tone: 'orange',
      name: 'The shop cat',
      sub: 'Employee of the month, 41 times running',
      lines: [
        'The warm spot on the control cabinet is mine. So is the cabinet.',
        'I knocked your edge finder off the bench. On purpose.',
        'I catch mice. Wireless ones too.',
      ],
    },
  },
  {
    id: 'pigeon',
    biome: 'downtown',
    home: 'street',
    shape: pigeon,
    coats: ['#ffffff', '#d8d0c8', '#c8b8b0', '#f4f4f6'],
    many: [4, 6],
    size: 1.15,
    walk: 0.13,
    run: 1.4,
    stride: 0.07,
    how: 'fly',
    room: 5,
    apart: 1.3,
    likes: { eat: 7, look: 4, stand: 2, wash: 1 },
    shy: 1.1,
    trips: [12, 35],
    card: {
      icon: 'bird',
      tone: 'sky',
      name: 'A pigeon',
      sub: 'Purchasing department',
      lines: ['I nod at every quote. It does not mean yes.', 'Statues are fixtures. Fixtures get coated.'],
    },
  },
  {
    id: 'raccoon',
    biome: 'downtown',
    also: ['redwood'],
    rare: 0.4,
    den: 'trash',
    habit: 'rummage',
    home: 'street',
    shape: raccoon,
    many: [2, 3],
    young: 1,
    walk: 0.17,
    run: 0.8,
    stride: 0.16,
    room: 4,
    awake: 'night',
    likes: { eat: 5, tall: 4, look: 3, sit: 2 },
    shy: 1.3,
    trips: [12, 32],
    card: {
      icon: 'paw-print',
      tone: 'steel',
      name: 'A raccoon',
      sub: 'Recycling, night shift',
      lines: [
        'You call it scrap. I call it stock.',
        'These little hands? Six degrees of freedom each.',
        'The lid had a torque spec. Had.',
      ],
    },
  },
  {
    id: 'rabbit',
    biome: 'downtown',
    also: ['alps', 'autumn', 'blossom'],
    den: 'burrow',
    home: 'open',
    shape: rabbit,
    coats: ['#ffffff', '#d8c8b8', '#f8f4ee', '#a89a90'],
    many: [3, 5],
    young: 1,
    walk: 0.24,
    run: 1.3,
    stride: 0.17,
    how: 'hop',
    room: 3.4,
    likes: { eat: 7, look: 3, tall: 2, lie: 2, wash: 1 },
    shy: 2,
    trips: [16, 40],
    card: {
      icon: 'rabbit',
      tone: 'white',
      name: 'A rabbit',
      sub: 'Batch production',
      lines: ['We started with a prototype run of two.', 'Hop. Hop. That is intermittent cutting.'],
    },
  },
  {
    id: 'sheep',
    biome: 'downtown',
    also: ['alps'],
    home: 'open',
    shape: sheep,
    coats: ['#ffffff', '#ece4d8', '#8a8078'],
    many: [3, 5],
    young: 1,
    walk: 0.14,
    run: 0.8,
    stride: 0.23,
    room: 6,
    likes: { eat: 8, stand: 3, lie: 4, look: 1 },
    shy: 1.6,
    trips: [25, 65],
    card: {
      icon: 'paw-print',
      tone: 'white',
      name: 'A sheep',
      sub: 'Baaatch of six',
      lines: ['I am basically steel wool with opinions.', 'Count us. The operator does, and look at him now: asleep.'],
    },
  },
  {
    id: 'horse',
    biome: 'downtown',
    also: ['autumn'],
    home: 'open',
    shape: horse,
    coats: ['#ffffff', '#d8b090', '#6a5a58', '#f4e8d8'],
    many: [2, 4],
    young: 1,
    walk: 0.25,
    run: 1.8,
    stride: 0.5,
    room: 9,
    likes: { eat: 6, stand: 5, look: 2, play: 1 },
    trips: [25, 65],
    card: {
      icon: 'horse',
      tone: 'orange',
      name: 'A horse',
      sub: 'One horsepower, continuous duty',
      lines: ['Your spindle says 30. Thirty what? Point me to them.', 'New shoes, forged, not machined. Taste.'],
    },
  },
  {
    id: 'duck',
    biome: 'downtown',
    also: ['autumn', 'alps'],
    home: 'water',
    shape: duck,
    coats: ['#ffffff', '#d8b088'],
    many: [2, 4],
    young: 2,
    walk: 0.13,
    run: 0.8,
    stride: 0.12,
    how: 'swim',
    room: 5,
    apart: 1.9,
    line: true,
    likes: { stand: 3, eat: 3, look: 3, sleep: 2, wash: 2 },
    trips: [12, 30],
    card: {
      icon: 'bird',
      tone: 'green',
      name: 'A duck',
      sub: 'Debugging consultant',
      lines: ['Explain your G-code to me. Slowly. Quack. See? Line 40.', 'Smooth on top, full feed underneath.'],
    },
  },
  {
    id: 'swan',
    biome: 'downtown',
    also: ['blossom'],
    home: 'water',
    shape: swan,
    many: [2, 2],
    young: 2,
    walk: 0.12,
    run: 0.6,
    stride: 0.15,
    how: 'swim',
    room: 6,
    apart: 1.9,
    line: true,
    likes: { stand: 4, look: 3, wash: 3, sleep: 1, eat: 1 },
    trips: [14, 34],
    card: {
      icon: 'bird',
      tone: 'white',
      name: 'A swan',
      sub: 'Surface finish: Ra 4',
      lines: ['Look, but do not touch the finished surfaces.', 'I hiss. It is not an air leak.'],
    },
  },
  {
    id: 'hen',
    biome: 'downtown',
    home: 'open',
    shape: hen,
    coats: ['#ffffff', '#f8e8d8', '#6a5048'],
    many: [3, 4],
    young: 2,
    size: 1.1,
    walk: 0.12,
    run: 0.7,
    stride: 0.07,
    how: 'waddle',
    room: 2.6,
    likes: { eat: 8, look: 4, sit: 2 },
    shy: 0.9,
    trips: [6, 20],
    card: {
      icon: 'bird',
      tone: 'gold',
      name: 'A hen',
      sub: 'One part a day, zero defects',
      lines: ['Ellipsoid, no parting line, thin wall. You cannot even fixture it.', 'Peck cycle. I invented it.'],
    },
  },
  {
    id: 'swallow',
    biome: 'downtown',
    also: ['blossom', 'savanna'],
    home: 'sky',
    shape: swallow,
    many: [4, 6],
    size: 1.35,
    walk: 0.1,
    run: 2.6,
    stride: 0.05,
    how: 'fly',
    room: 11,
    likes: { look: 4, wash: 3, call: 2 },
    card: {
      icon: 'bird',
      tone: 'sky',
      name: 'A swallow',
      sub: 'Trochoidal by nature',
      lines: [
        'Never a full-width cut. Never a sharp corner. Feel the flow.',
        'Unladen? About 24 miles an hour. Everyone asks.',
      ],
    },
  },
]
export const TRASH: Kind = {
  id: 'trash',
  biome: 'downtown',
  home: 'street',
  shape: trash,
  many: [1, 1],
  walk: 0,
  run: 0,
  stride: 1,
  how: 'still',
  room: 1,
  likes: { stand: 1 },
  card: {
    icon: 'trash',
    name: 'A trash can',
    sub: 'Lid: 0.250 over size',
    lines: ['Mixed scrap. Do not mix the scrap.'],
  },
}
export const GOOSE: Kind = {
  id: 'goose',
  biome: 'downtown',
  home: 'sky',
  shape: goose,
  many: [11, 11],
  walk: 0.1,
  run: 3,
  stride: 0.1,
  how: 'fly',
  room: 60,
  likes: { stand: 1 },
  card: {
    icon: 'bird',
    tone: 'white',
    name: 'A goose',
    sub: 'Following a fixed path, honking',
    lines: ['We rotate the lead. It evens out the wear.'],
  },
}
/** A hole, and what came out of it. */
const burrow = (c: Clay) => {
  const n = c.far ? 7 : 11
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283
    const k = 1 + 0.35 * Math.cos(a + 2.6)
    c.ball(
      Math.cos(a) * 0.09,
      Math.sin(a) * 0.082,
      0.004,
      0.085 * k,
      0.08 * k,
      0.052 * k,
      i % 3 !== 0 ? '#8a6a48' : '#9a7a56',
      0,
      c.far ? 0 : 1,
    )
  }
  c.ball(0, 0, 0.004, 0.135, 0.12, 0.022, '#17110c', 0, 1)
  c.fine(() => {
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4
      const r = 0.15 + (i % 3) * 0.024
      c.ball(Math.cos(a) * r, Math.sin(a) * r, 0.004, 0.026, 0.022, 0.018, i % 2 !== 0 ? '#7a5c3e' : '#9a7a56', 0, 0)
    }
  })
  c.bones = { fore: 0, hind: 0, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
}
export const BURROW: Kind = {
  id: 'burrow',
  biome: 'downtown',
  home: 'open',
  shape: burrow,
  many: [1, 3],
  walk: 0,
  run: 0,
  stride: 1,
  how: 'still',
  room: 1,
  apart: 2.4,
  likes: { stand: 1 },
  card: {
    icon: 'circle-dashed',
    name: 'A hole',
    sub: 'Unreamed',
    lines: ['Depth: until it was cozy. No callout.', 'Not on the drawing. Somebody small did this by hand.'],
  },
}
