/* The animals of the blossom biome: a model and the habits of each kind. */
import { type Clay, type V3, under } from '../clay'
import { bird, BLACK, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

const koi = (c: Clay) => {
  c.marked({ what: 'patches', color: '#e2552a', fine: 15 }, () =>
    wave(c, 0.03, 0.2, 0.05, () =>
      c.loft(
        [
          [0.12, 0, 0, 0.012, 0.01],
          [0.095, 0, 0.004, 0.028, 0.026],
          [0.03, 0, 0.004, 0.036, 0.036],
          [-0.05, 0, 0.002, 0.024, 0.027],
          [-0.1, 0, 0, 0.009, 0.014],
        ],
        '#faf4ea',
        10,
      ),
    ),
  )
  wave(c, 0.03, 0.2, 0.05, () => {
    c.loft(
      [
        [-0.095, 0, 0, 0.004, 0.012],
        [-0.13, 0, 0.004, 0.003, 0.03],
        [-0.165, 0, 0.006, 0.0015, 0.042],
      ],
      '#fbe0cc',
      6,
    )
    c.loft(
      [
        [0.03, 0, 0.036, 0.004, 0.006],
        [-0.01, 0, 0.05, 0.003, 0.012],
        [-0.04, 0, 0.032, 0.002, 0.004],
      ],
      '#fbe0cc',
      5,
    )
    c.both((s) => {
      const p: Array<V3> = [
        [0.075, s * 0.026, -0.006],
        [0.05, s * 0.07, -0.012],
        [0.025, s * 0.068, -0.014],
        [0.05, s * 0.028, -0.01],
      ]
      c.sheet(p, '#fbe0cc').sheet([...p].reverse(), '#fbe0cc')
      c.fine(() => {
        c.ball(0.098, s * 0.024, 0.01, 0.009, 0.006, 0.009, BLACK, 0, 0)
        c.rod([0.118, s * 0.006, -0.004], [0.128, s * 0.016, -0.014], 0.002, 0.001, '#f0b88a', 3)
      })
    })
  })
  c.bones = { fore: 0.05, hind: -0.05, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0.12, 0], belly: 0 }
}
const crane = (c: Clay) => {
  const b = bird(c, {
    hip: 0.23,
    body: [0.12, 0.05, 0.054],
    up: 0.2,
    coat: '#fbfaf6',
    leg: [0.0085, '#2c2c30'],
    neck: [0.09, 0.19],
    throat: [0.026, 0.0155],
    collar: (a) => (a < 0.75 ? '#1f1f24' : '#fbfaf6'),
    bends: [
      [0.062, 0.05],
      [0.068, 0.12],
    ],
    skull: 0.023,
    face: '#fbfaf6',
    beak: [0.062, 0.0085, '#8d8a5a'],
    wing: [0.42, 0.15, 0.11, '#fbfaf6', '#f2f0ea', '#1f1f24'],
    tail: [0.07, 0.045, '#1f1f24'],
  })
  b.head(() => c.ball(b.hx + 0.004, 0, b.hz + 0.022, 0.034, 0.024, 0.014, '#d42a22', -0.2, 0))
}
const redpanda = (c: Clay) => {
  const q = quad(c, {
    hip: 0.08,
    len: 0.15,
    chest: [0.046, 0.048],
    waist: [0.05, 0.05],
    rump: [0.05, 0.052],
    coat: under('#b8502a', '#2a1c18', -0.3),
    leg: [0.026, 0.0155],
    limbs: '#2a1c18',
    paw: 0.02,
    neck: [0.042, 0.036],
    throat: [0.042, 0.038],
    skull: [0.044, 0.045, 0.039],
    snout: [0.018, 0.017, 0.015],
    face: (a, up, s) => (a > 0.5 ? '#fbf3e6' : up > 0.2 && Math.abs(s) > 0.7 ? '#fbf3e6' : '#c25a30'),
    muzzle: '#fbf3e6',
    nose: BLACK,
    tip: 0.2,
    eye: 0.2,
    gait: 'amble',
  })
  q.ears(-0.018, 0.034, 0.024, 0.034, 0.021, 0.7, '#fbf3e6', '#8a3a20')
  q.face(() =>
    c.fine(() =>
      c.both((s) => c.rod(q.at(0.036, s * 0.026, 0.0), q.at(0.03, s * 0.034, -0.026), 0.0065, 0.004, '#8a3418', 4)),
    ),
  )
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.016],
      [0.05, -0.02, 0.03],
      [0.11, -0.036, 0.033],
      [0.165, -0.04, 0.03],
      [0.205, -0.036, 0.018],
      [0.22, -0.034, 0.004],
    ],
    (a) => (Math.floor(a * 9.9) % 2 !== 0 ? '#7d3318' : '#d58a5a'),
    9,
  )
}
const panda = (c: Clay) => {
  const [w, b] = ['#f7f4ec', '#1d1b1e']
  const q = quad(c, {
    hip: 0.12,
    len: 0.2,
    chest: [0.088, 0.092],
    waist: [0.1, 0.1],
    rump: [0.1, 0.1],
    coat: (a) => (a > 0.66 && a < 0.96 ? b : w),
    leg: [0.046, 0.031],
    limbs: b,
    paw: 0.03,
    hoof: b,
    neck: [0.07, 0.04],
    throat: [0.082, 0.07],
    skull: [0.066, 0.068, 0.062],
    snout: [0.026, 0.028, 0.024],
    face: w,
    muzzle: w,
    nose: BLACK,
    tip: 0.25,
    eye: 0.01,
  })
  q.ears(-0.034, 0.052, 0.044, 0.036, 0.026, 0.6, b)
  q.face(() =>
    c.both((s) => {
      c.ball(...q.at(0.044, s * 0.042, 0.01), 0.05, 0.036, 0.044, b, 0.5, 1)
      c.fine(() => c.ball(...q.at(0.068, s * 0.046, 0.016), 0.01, 0.01, 0.01, '#ffffff', 0, 0))
    }),
  )
}
/** A tanuki, with its hat: it is on its way to buy something. */
const tanuki = (c: Clay) => {
  const q = quad(c, {
    hip: 0.075,
    len: 0.14,
    chest: [0.048, 0.05],
    waist: [0.052, 0.053],
    rump: [0.052, 0.053],
    coat: under('#8a7458', '#3a2e26', -0.35),
    leg: [0.022, 0.012],
    limbs: '#2e2520',
    paw: 0.016,
    neck: [0.042, 0.036],
    throat: [0.043, 0.038],
    skull: [0.041, 0.04, 0.036],
    snout: [0.028, 0.013, 0.013],
    face: (a, up, s) => (a > 0.42 && a < 0.8 && Math.abs(s) > 0.5 && up < 0.7 ? '#241d1a' : '#c9b594'),
    muzzle: '#d8c8a8',
    nose: BLACK,
    tip: 0.22,
    eye: 0.17,
    gait: 'trot',
  })
  q.ears(-0.016, 0.03, 0.024, 0.024, 0.017, 0.6, '#3a2e26')
  q.face(() =>
    c.loft(
      [
        [...q.at(-0.012, 0, 0.034), 0.062, 0.062],
        [...q.at(-0.018, 0, 0.052), 0.034, 0.034],
        [...q.at(-0.022, 0, 0.07), 0.004, 0.004],
      ],
      '#d8b46a',
      10,
    ),
  )
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.014],
      [0.04, -0.02, 0.028],
      [0.09, -0.032, 0.03],
      [0.12, -0.034, 0.02],
      [0.135, -0.034, 0.004],
    ],
    (a) => (a > 0.65 ? '#2e2520' : '#8a7458'),
  )
}
const sika = (c: Clay) => {
  const q = quad(c, {
    hip: 0.2,
    len: 0.23,
    chest: [0.052, 0.066],
    waist: [0.047, 0.056],
    rump: [0.049, 0.062],
    coat: under('#b0703c', '#f0e2cc', -0.5),
    mark: { what: 'spots', color: '#fbf2e0', fine: 30 },
    leg: [0.03, 0.011],
    limbs: '#a86a3a',
    hoof: '#241a14',
    neck: [0.07, 0.11],
    throat: [0.042, 0.029],
    skull: [0.041, 0.028, 0.031],
    snout: [0.05, 0.015, 0.016],
    face: '#a86c3e',
    nose: BLACK,
    tip: 0.4,
  })
  c.marked(null, () => {
    q.ears(-0.022, 0.024, 0.02, 0.052, 0.018, 1, '#9a6034', '#f0d8c0')
    q.face(() =>
      c.both((s) =>
        c
          .horn(
            [q.at(-0.004, s * 0.014, 0.026), q.at(-0.03, s * 0.036, 0.075), q.at(-0.026, s * 0.056, 0.13)],
            0.0085,
            0.003,
            '#8a6a4a',
            5,
          )
          .rod(q.at(-0.02, s * 0.03, 0.06), q.at(0.02, s * 0.042, 0.092), 0.0055, 0.002, '#8a6a4a', 4),
      ),
    )
    tail(
      c,
      q.tail,
      [
        [-0.01, 0, 0.012],
        [0.02, -0.01, 0.014],
        [0.034, -0.036, 0.005],
      ],
      '#fbf6ea',
    )
  })
}

export const BLOSSOM: Array<Kind> = [
  {
    id: 'koi',
    biome: 'blossom',
    also: ['downtown'],
    home: 'water',
    shape: koi,
    coats: ['#ffffff', '#ffe6b0', '#ffd0a0', '#d8d8e0'],
    many: [3, 5],
    size: 0.9,
    walk: 0.1,
    run: 0.6,
    stride: 0.17,
    how: 'swim',
    room: 3,
    apart: 1,
    awake: 'always',
    likes: { stand: 3, look: 1 },
    trips: [6, 16],
    card: {
      icon: 'fish-simple',
      tone: 'orange',
      name: 'A koi',
      sub: 'Lives in very clean coolant',
      lines: ['Skimmed daily, pH 8.9. I am the reason you check it.', 'This pattern? Overspray. I kept it.'],
    },
  },
  {
    id: 'crane',
    biome: 'blossom',
    wades: true,
    home: 'shore',
    shape: crane,
    many: [2, 3],
    young: 0,
    walk: 0.15,
    run: 1.6,
    stride: 0.27,
    how: 'fly',
    room: 8,
    likes: { look: 4, stand: 4, eat: 3, play: 3, wash: 1 },
    trips: [25, 60],
    card: {
      icon: 'bird',
      tone: 'white',
      name: 'A crane',
      sub: 'Lifting capacity: one frog',
      lines: ['Not that kind of crane. Please remove the hook.', 'Fold 1,000 of me and get one free tool regrind.'],
    },
  },
  {
    id: 'redpanda',
    biome: 'blossom',
    home: 'wood',
    shape: redpanda,
    many: [1, 2],
    walk: 0.15,
    run: 0.7,
    stride: 0.16,
    room: 4,
    likes: { sit: 4, eat: 3, sleep: 4, tall: 3, look: 2, wash: 2 },
    trips: [25, 60],
    card: {
      icon: 'heart',
      tone: 'orange',
      name: 'A red panda',
      sub: 'Anodized type II, orange',
      lines: [
        'When threatened I stand up and look enormous. Fourteen inches.',
        'Stripes on the tail are for runout inspection.',
      ],
    },
  },
  {
    id: 'panda',
    biome: 'blossom',
    home: 'wood',
    shape: panda,
    many: [2, 2],
    young: 1,
    walk: 0.12,
    run: 0.4,
    stride: 0.21,
    room: 4,
    likes: { sit: 8, eat: 2, lie: 3, sleep: 3, play: 1 },
    trips: [40, 90],
    card: {
      icon: 'paw-print',
      tone: 'white',
      name: 'A panda',
      sub: 'Bar fed',
      lines: [
        'Forty pounds of bar stock a day. I do not even part it off.',
        'Black oxide on the ends, bare in the middle. Masking took a week.',
      ],
    },
  },
  {
    id: 'tanuki',
    biome: 'blossom',
    home: 'open',
    shape: tanuki,
    many: [1, 1],
    walk: 0.2,
    run: 0.8,
    stride: 0.15,
    room: 6,
    awake: 'night',
    likes: { sit: 4, look: 4, tall: 2 },
    shy: 1.6,
    trips: [16, 40],
    card: {
      icon: 'coins',
      tone: 'gold',
      name: 'A tanuki',
      sub: 'Perfectly normal purchasing agent',
      lines: ['These are real dollars. They were not leaves this morning.', 'Net 30. Moons.'],
    },
  },
  {
    id: 'sika',
    biome: 'blossom',
    home: 'open',
    shape: sika,
    coats: ['#ffffff', '#eed8c0'],
    many: [3, 5],
    young: 1,
    walk: 0.19,
    run: 1.4,
    stride: 0.33,
    room: 7,
    likes: { eat: 5, look: 4, lie: 4, stand: 2 },
    shy: 2.4,
    trips: [30, 70],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A spotted deer',
      sub: 'Shot peened',
      lines: ['Bows for crackers. Bows deeper for a purchase order.', 'Every dimple is within spec. I counted.'],
    },
  },
]
