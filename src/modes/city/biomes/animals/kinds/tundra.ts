/* The animals of the tundra biome: a model and the habits of each kind. */
import { type Clay, FACE, LEGS, type V3, under } from '../clay'
import { bird, BLACK, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

const penguin = (c: Clay) => {
  const b = '#23262e'
  c.loft(
    [
      [-0.004, 0, 0.018, 0.036, 0.034],
      [-0.004, 0, 0.05, 0.052, 0.05],
      [0, 0, 0.1, 0.054, 0.05],
      [0.002, 0, 0.15, 0.044, 0.041],
      [0.004, 0, 0.178, 0.03, 0.03],
    ],
    (_a, up, s) => (up < -0.3 && Math.abs(s) < 0.92 ? '#faf8f2' : b),
    12,
  )
  c.both((s) => {
    c.on(s > 0 ? 3 : 4, [0, 0.036, 0, s > 0 ? 0 : 0.5], () =>
      c
        .rod([0, s * 0.022, 0.034], [0, s * 0.022, 0.008], 0.012, 0.01, '#e8973a', 5)
        .ball(0.018, s * 0.024, 0.006, 0.05, 0.03, 0.012, '#e8973a', 0, 0),
    )
    // Flippers held a little away, as if carrying two suitcases.
    c.on(LEGS, [0, 0.145, 0, s > 0 ? 0.5 : 0], () =>
      c.loft(
        [
          [0.004, s * 0.044, 0.146, 0.008, 0.02],
          [0, s * 0.066, 0.1, 0.007, 0.019],
          [-0.006, s * 0.078, 0.062, 0.003, 0.007],
        ],
        b,
        6,
      ),
    )
  })
  c.on(FACE, [0.004, 0.176, 0.006, 0.18], () => {
    c.ball(0.008, 0, 0.202, 0.066, 0.058, 0.06, b)
    c.both((s) =>
      c
        .ball(0.014, s * 0.021, 0.196, 0.03, 0.022, 0.032, '#f0b23a', 0.5)
        .fine(() =>
          c
            .ball(0.029, s * 0.021, 0.208, 0.009, 0.009, 0.01, '#fbfaf6', 0, 0)
            .ball(0.0325, s * 0.0215, 0.208, 0.006, 0.006, 0.006, BLACK, 0, 0),
        ),
    )
    c.rod([0.034, 0, 0.202], [0.068, 0, 0.195], 0.009, 0.001, '#3a3a40', 6)
  })
  c.rod([-0.03, 0, 0.024], [-0.066, 0, 0.006], 0.014, 0.002, b, 5)
  c.bones = {
    fore: 0,
    hind: 0,
    hip: 0.036,
    neck: [0.004, 0.176],
    skull: [0.006, 0.18],
    nose: [0.068, 0.195],
    belly: 0.016,
  }
}
const walrus = (c: Clay) => {
  const coat = under('#8a5a42', '#b98a6c', -0.4)
  wave(
    c,
    0.03,
    0.5,
    0.1,
    () => {
      c.loft(
        [
          [0.19, 0, 0.2, 0.09, 0.09],
          [0.1, 0, 0.16, 0.135, 0.135],
          [-0.04, 0, 0.128, 0.142, 0.124],
          [-0.19, 0, 0.088, 0.1, 0.084],
          [-0.31, 0, 0.05, 0.05, 0.042],
          [-0.36, 0, 0.034, 0.03, 0.018],
        ],
        coat,
        12,
      )
      c.both((s) =>
        c.sheet(
          [
            [-0.33, s * 0.02, 0.036],
            [-0.42, s * 0.1, 0.012],
            [-0.48, s * 0.085, 0.01],
            [-0.46, s * 0.03, 0.014],
            [-0.36, s * 0.004, 0.03],
          ],
          '#6a4230',
        ),
      )
    },
    true,
  )
  c.both((s) =>
    c.on(s > 0 ? 1 : 2, [0.12, 0.12, 0.3, s > 0 ? 0 : 0.5], () =>
      c.loft(
        [
          [0.12, s * 0.1, 0.11, 0.028, 0.05],
          [0.115, s * 0.16, 0.05, 0.018, 0.05],
          [0.1, s * 0.215, 0.009, 0.007, 0.04],
        ],
        '#6f4633',
        7,
      ),
    ),
  )
  c.on(FACE, [0.16, 0.2, 0.2, 0.24], () => {
    c.loft(
      [
        [0.15, 0, 0.2, 0.09, 0.088],
        [0.21, 0, 0.268, 0.078, 0.074],
        [0.265, 0, 0.294, 0.068, 0.06],
        [0.3, 0, 0.284, 0.05, 0.044],
      ],
      coat,
      10,
    )
    c.both((s) => {
      c.ball(0.315, s * 0.034, 0.262, 0.07, 0.07, 0.062, '#c9a080').ball(
        0.277,
        s * 0.05,
        0.325,
        0.02,
        0.014,
        0.02,
        BLACK,
        0,
        0,
      )
      c.horn(
        [
          [0.33, s * 0.034, 0.244],
          [0.338, s * 0.04, 0.17],
          [0.32, s * 0.044, 0.1],
        ],
        0.0145,
        0.004,
        '#f6efdc',
        6,
      )
      c.fine(() => {
        for (let i = 0; i < 5; i++) {
          c.rod(
            [0.345, s * (0.016 + i * 0.01), 0.262 - i * 0.004],
            [0.358, s * (0.022 + i * 0.015), 0.234 - i * 0.004],
            0.0022,
            0.001,
            '#f0e2c8',
            3,
          )
        }
      })
    })
    c.ball(0.34, 0, 0.29, 0.024, 0.036, 0.02, '#3a241c', 0, 0)
  })
  c.bones = {
    fore: 0.12,
    hind: -0.12,
    hip: 0.12,
    neck: [0.16, 0.2],
    skull: [0.2, 0.24],
    nose: [0.34, 0.27],
    belly: 0.006,
  }
}
const polarbear = (c: Clay) => {
  const w = '#f4efe2'
  const q = quad(c, {
    hip: 0.2,
    len: 0.34,
    chest: [0.1, 0.112],
    waist: [0.115, 0.118],
    rump: [0.115, 0.12],
    coat: w,
    leg: [0.062, 0.041],
    limbs: '#efe8d8',
    paw: 0.042,
    hoof: '#e2dac8',
    neck: [0.13, 0.02],
    throat: [0.08, 0.057],
    skull: [0.066, 0.052, 0.052],
    snout: [0.06, 0.025, 0.025],
    face: w,
    nose: BLACK,
    tip: 0.3,
    eye: 0.15,
    gait: 'amble',
  })
  q.ears(-0.04, 0.038, 0.036, 0.024, 0.019, 0.7, '#e8e0ce', '#8f867a')
  tail(
    c,
    q.tail,
    [
      [-0.01, -0.01, 0.022],
      [0.02, -0.02, 0.022],
      [0.034, -0.03, 0.006],
    ],
    w,
  )
}
const husky = (c: Clay) => {
  const q = quad(c, {
    hip: 0.145,
    len: 0.19,
    chest: [0.051, 0.06],
    waist: [0.045, 0.049],
    rump: [0.047, 0.054],
    coat: under('#4d5662', '#f7f6f2', -0.2, 0.3),
    leg: [0.028, 0.0145],
    limbs: '#dcdcda',
    socks: '#f7f6f2',
    paw: 0.019,
    neck: [0.05, 0.06],
    throat: [0.046, 0.038],
    skull: [0.044, 0.038, 0.036],
    snout: [0.042, 0.016, 0.0155],
    face: (a, up, s) => (up > 0.45 && !(a > 0.4 && Math.abs(s) < 0.35) ? '#4d5662' : '#f9f8f4'),
    nose: BLACK,
    tip: 0.22,
    eye: 0.19,
    eyes: '#4aa3e0',
    gait: 'trot',
  })
  q.ears(-0.02, 0.022, 0.024, 0.042, 0.018, 0.2, '#3a424c', '#e8d8d0')
  // A red harness, ready to pull anything.
  const [x, z] = [c.bones.fore - 0.03, c.bones.hip + 0.02]
  c.loft(
    [
      [x - 0.012, 0, z, 0.053, 0.063],
      [x + 0.012, 0, z, 0.054, 0.0645],
    ],
    '#c8322a',
    12,
  )
  tail(
    c,
    q.tail,
    [
      [-0.005, 0, 0.014],
      [0.03, 0.03, 0.02],
      [0.03, 0.075, 0.024],
      [-0.005, 0.1, 0.022],
      [-0.04, 0.092, 0.014],
      [-0.055, 0.08, 0.004],
    ],
    (a) => (a > 0.6 ? '#f7f6f2' : '#4d5662'),
    8,
  )
}
const reindeer = (c: Clay) => {
  const q = quad(c, {
    hip: 0.21,
    len: 0.27,
    chest: [0.066, 0.084],
    waist: [0.062, 0.073],
    rump: [0.06, 0.074],
    coat: under('#7d6b5a', '#c9beb0', -0.5),
    leg: [0.036, 0.0145],
    limbs: '#5a4a3e',
    socks: '#efe9dd',
    hoof: '#1f1814',
    paw: 0,
    neck: [0.095, 0.07],
    throat: [0.06, 0.042],
    skull: [0.047, 0.034, 0.036],
    snout: [0.058, 0.021, 0.022],
    face: '#6d5b4c',
    muzzle: '#d8cdbc',
    nose: '#c8322a',
    tip: 0.42,
  })
  q.neck(() => {
    const [a, b] = [c.bones.neck, c.bones.skull]
    c.ball((a[0] + b[0]) / 2 - 0.004, 0, (a[1] + b[1]) / 2 - 0.022, 0.12, 0.084, 0.12, '#efe9dd', 0.7)
  })
  q.ears(-0.026, 0.028, 0.018, 0.045, 0.017, 1.1, '#6d5b4c')
  q.face(() =>
    c.both((s) => {
      const way: Array<V3> = [
        q.at(-0.004, s * 0.016, 0.03),
        q.at(-0.08, s * 0.06, 0.09),
        q.at(-0.11, s * 0.1, 0.19),
        q.at(-0.03, s * 0.11, 0.28),
      ]
      c.horn(way, 0.0105, 0.0045, '#b8a488', 6)
      c.rod(way[0]!, q.at(0.07, s * 0.02, 0.085), 0.008, 0.004, '#b8a488', 5).rod(
        q.at(0.05, s * 0.018, 0.075),
        q.at(0.09, s * 0.008, 0.11),
        0.006,
        0.002,
        '#c9b698',
        4,
      )
      for (const [i, t, e] of [
        [1, 0.6, [-0.16, 0.12, 0.18]],
        [2, 0.5, [-0.09, 0.12, 0.3]],
        [2, 0.8, [0.01, 0.1, 0.31]],
      ] as const) {
        const [a, b] = [way[i]!, way[i + 1]!]
        c.rod(
          [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
          q.at(e[0], s * e[1], e[2]),
          0.007,
          0.002,
          '#c9b698',
          4,
        )
      }
    }),
  )
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.014],
      [0.02, -0.01, 0.016],
      [0.034, -0.04, 0.005],
    ],
    '#efe9dd',
  )
}
const arcticfox = (c: Clay) => {
  const w = '#f8f8f6'
  const q = quad(c, {
    hip: 0.1,
    len: 0.15,
    chest: [0.044, 0.05],
    waist: [0.043, 0.046],
    rump: [0.045, 0.049],
    coat: under(w, '#dfe6ec', -0.6),
    leg: [0.024, 0.0145],
    paw: 0.018,
    neck: [0.04, 0.036],
    throat: [0.041, 0.034],
    skull: [0.038, 0.036, 0.033],
    snout: [0.03, 0.012, 0.012],
    face: w,
    nose: BLACK,
    tip: 0.22,
    eye: 0.21,
    gait: 'trot',
  })
  q.ears(-0.014, 0.024, 0.02, 0.026, 0.016, 0.5, '#eceff1', '#c9c0c0')
  tail(
    c,
    q.tail,
    [
      [-0.005, 0, 0.014],
      [0.04, -0.012, 0.03],
      [0.09, -0.022, 0.036],
      [0.13, -0.026, 0.028],
      [0.16, -0.028, 0.005],
    ],
    w,
    8,
  )
}
const snowowl = (c: Clay) => {
  const b = bird(c, {
    hip: 0.03,
    body: [0.08, 0.052, 0.052],
    up: 1.1,
    coat: '#fbfaf6',
    leg: [0.012, '#f2f0ea'],
    neck: [0.004, 0.036],
    throat: [0.046, 0.043],
    skull: 0.034,
    beak: [0.004, 0.006, '#2a2624'],
    wing: [0.36, 0.13, 0.1, '#fbfaf6', '#f2f0ea', '#dcd8d0'],
    tail: [0.05, 0.034, '#f2f0ea'],
    eyes: '#fbfaf6',
  })
  b.head(() =>
    c.both((s) =>
      c
        .lit(0.4, () => c.ball(b.hx + 0.03, s * 0.017, b.hz + 0.012, 0.014, 0.02, 0.02, '#f2c81e', 0, 1))
        .ball(b.hx + 0.036, s * 0.017, b.hz + 0.012, 0.008, 0.01, 0.011, BLACK, 0, 0),
    ),
  )
}

export const TUNDRA: Array<Kind> = [
  {
    id: 'penguin',
    biome: 'tundra',
    wades: true,
    dry: true,
    home: 'shore',
    shape: penguin,
    many: [4, 6],
    young: 1,
    size: 1.1,
    walk: 0.095,
    run: 0.24,
    stride: 0.07,
    how: 'waddle',
    room: 4.5,
    apart: 1,
    line: true,
    likes: { look: 5, stand: 6, call: 2, wash: 1 },
    trips: [18, 45],
    card: {
      icon: 'bird',
      tone: 'steel',
      name: 'A penguin',
      sub: 'Formal dress code, wet floor',
      lines: [
        'We walk in a line. It is called a FIFO.',
        'Wrong pole? It is a compile option.',
        'I applied for the chiller job. I am the chiller.',
      ],
    },
  },
  {
    id: 'walrus',
    biome: 'tundra',
    wades: true,
    dry: true,
    home: 'shore',
    shape: walrus,
    coats: ['#ffffff', '#d8c0b0'],
    many: [2, 3],
    walk: 0.07,
    run: 0.2,
    stride: 0.16,
    how: 'slither',
    room: 3.5,
    apart: 0.8,
    likes: { lie: 9, look: 2, call: 2, sleep: 3 },
    trips: [50, 110],
    card: {
      icon: 'fish',
      tone: 'steel',
      name: 'A walrus',
      sub: 'Two-flute, long reach, ivory',
      lines: ['Regrind? These are the originals.', 'One and a half tons. Do not try to hand-tighten me.'],
    },
  },
  {
    id: 'polarbear',
    biome: 'tundra',
    home: 'open',
    shape: polarbear,
    many: [1, 1],
    young: 0,
    walk: 0.19,
    run: 1.1,
    stride: 0.38,
    room: 9,
    likes: { stand: 3, look: 4, lie: 4, sit: 3, sleep: 3 },
    trips: [30, 70],
    card: {
      icon: 'paw-print',
      tone: 'white',
      name: 'A polar bear',
      sub: 'Thermal compensation included',
      lines: [
        '68 degrees Fahrenheit reference temperature? Too hot. Reject it all.',
        'Fur is transparent. Skin is black. Inspect that.',
      ],
    },
  },
  {
    id: 'husky',
    biome: 'tundra',
    also: ['alps'],
    home: 'open',
    shape: husky,
    coats: ['#ffffff', '#e2c8b0', '#c8c8d0'],
    many: [3, 5],
    walk: 0.26,
    run: 1.5,
    stride: 0.27,
    room: 7,
    likes: { sit: 4, lie: 4, call: 2, play: 3, look: 2 },
    trips: [15, 40],
    card: {
      icon: 'dog',
      tone: 'orange',
      name: 'A husky',
      sub: 'Drive system, six in parallel',
      lines: ['Awoo. That is the sound of a dry linear guide.', 'I pull. I do not know what. I pull.'],
    },
  },
  {
    id: 'reindeer',
    biome: 'tundra',
    home: 'open',
    shape: reindeer,
    coats: ['#ffffff', '#e2d8cc', '#cbbcac'],
    many: [3, 5],
    young: 1,
    walk: 0.2,
    run: 1.3,
    stride: 0.36,
    room: 8,
    likes: { eat: 7, stand: 3, look: 2, lie: 3 },
    shy: 2.2,
    trips: [30, 75],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A reindeer',
      sub: 'One rush job a year',
      lines: [
        '24 hours, whole world, no setup time. And you complain about Friday.',
        'The red nose is a stack light. It means go around.',
      ],
    },
  },
  {
    id: 'arcticfox',
    biome: 'tundra',
    home: 'open',
    shape: arcticfox,
    many: [1, 2],
    walk: 0.22,
    run: 1.2,
    stride: 0.2,
    room: 6,
    likes: { hunt: 5, look: 3, lie: 3, sit: 2 },
    shy: 2,
    trips: [14, 36],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'An arctic fox',
      sub: 'Finish: matte white, seasonal',
      lines: ['In summer I am brown. It is a two-part coating.', 'Head first into the snow. Drill cycle, no pilot.'],
    },
  },
  {
    id: 'snowowl',
    biome: 'tundra',
    home: 'open',
    shape: snowowl,
    many: [1, 1],
    walk: 0.1,
    run: 1.4,
    stride: 0.05,
    how: 'fly',
    room: 10,
    awake: 'always',
    likes: { look: 6, stand: 4 },
    trips: [25, 60],
    card: {
      icon: 'bird',
      tone: 'orange',
      name: 'A snowy owl',
      sub: 'Lights-out manufacturing',
      lines: ['I see in the dark. The part counter is lying to you.', 'Silent flight. Try that with an air blast.'],
    },
  },
]
