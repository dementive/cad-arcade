/* The animals of the swamp biome: a model and the habits of each kind. */
import { type Clay, under } from '../clay'
import { bird, BLACK, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

const heron = (c: Clay) => {
  const b = bird(c, {
    hip: 0.2,
    body: [0.11, 0.042, 0.046],
    up: 0.35,
    coat: '#8296a8',
    leg: [0.0075, '#b9a24a'],
    neck: [0.075, 0.13],
    throat: [0.022, 0.014],
    collar: under('#e6e6e2', '#f6f4ee', 0),
    bends: [
      [0.055, 0.025],
      [0.062, 0.06],
      [0.03, 0.09],
    ],
    skull: 0.021,
    face: '#f2f0ea',
    beak: [0.085, 0.0095, '#d9a63a'],
    wing: [0.36, 0.14, 0.1, '#8c9fb0', '#6f8294', '#3a4450'],
    tail: [0.06, 0.028, '#6f8294'],
  })
  b.head(() => {
    c.both((s) => c.ball(b.hx - 0.004, s * 0.012, b.hz + 0.016, 0.044, 0.01, 0.014, '#23262b', 0, 0))
    c.rod([b.hx - 0.012, 0, b.hz + 0.016], [b.hx - 0.085, 0, b.hz - 0.006], 0.005, 0.001, '#23262b', 4)
  })
}
const croc = (c: Clay) => {
  const [g, d] = ['#66743e', '#4c5830']
  const back = (a: number, up: number) => (up < -0.3 ? '#cfc48c' : Math.sin(a * 70) > 0.3 ? d : g)
  wave(c, 0.075, 0.42, -0.1, () => {
    c.loft(
      [
        [0.2, 0, 0.066, 0.05, 0.036],
        [0.12, 0, 0.07, 0.076, 0.05],
        [0, 0, 0.07, 0.088, 0.054],
        [-0.13, 0, 0.066, 0.074, 0.05],
        [-0.26, 0, 0.058, 0.042, 0.042],
        [-0.42, 0, 0.05, 0.022, 0.034],
        [-0.58, 0, 0.044, 0.007, 0.018],
      ],
      back,
      11,
    )
    c.fine(() => {
      for (let i = 0; i < 15; i++) {
        const x = 0.15 - i * 0.047
        const h = 0.07 + 0.052 * (x > -0.13 ? 1 : 1 + (x + 0.13) * 1.1)
        if (i < 7) {
          c.both((s) => c.rod([x, s * 0.022, h - 0.004], [x - 0.014, s * 0.024, h + 0.017], 0.011, 0.001, d, 4))
        } else {
          c.rod([x, 0, h - 0.01], [x - 0.016, 0, h + 0.02], 0.012, 0.001, d, 4)
        }
      }
    })
  })
  for (const [i, x, s, o] of [
    [1, 0.12, 1, 0.5],
    [2, 0.12, -1, 0],
    [3, -0.12, 1, 0],
    [4, -0.12, -1, 0.5],
  ] as const) {
    c.on(i, [x, 0.062, 0.3, o], () =>
      c
        .rod([x, s * 0.06, 0.06], [x + 0.004, s * 0.122, 0.042], 0.024, 0.017, g)
        .rod([x + 0.004, s * 0.12, 0.044], [x + 0.014, s * 0.132, 0.004], 0.017, 0.013, d)
        .ball(x + 0.034, s * 0.136, 0.007, 0.05, 0.034, 0.013, d, 0, 0),
    )
  }
  const at: [number, number, number, number] = [0.19, 0.062, 0.2, 0.062]
  c.on(7, at, () => {
    c.loft(
      [
        [0.17, 0, 0.066, 0.05, 0.034],
        [0.24, 0, 0.072, 0.054, 0.034],
        [0.3, 0, 0.064, 0.036, 0.022],
        [0.38, 0, 0.058, 0.028, 0.016],
        [0.44, 0, 0.058, 0.026, 0.017],
        [0.46, 0, 0.056, 0.016, 0.01],
      ],
      (_a, up) => (up < -0.25 ? '#cfc48c' : g),
      9,
    )
    c.both((s) => {
      c.ball(0.255, s * 0.032, 0.103, 0.036, 0.024, 0.03, g)
      c.fine(() => {
        c.ball(0.262, s * 0.042, 0.107, 0.016, 0.009, 0.018, '#e6cf4a', 0, 0)
        for (let i = 0; i < 5; i++) {
          c.rod(
            [0.32 + i * 0.026, s * (0.033 - i * 0.0015), 0.057],
            [0.322 + i * 0.026, s * (0.034 - i * 0.0015), 0.042],
            0.005,
            0.0008,
            '#f7f2dc',
            4,
          )
        }
      })
    })
    c.ball(0.447, 0, 0.074, 0.024, 0.03, 0.014, d, 0, 0)
  })
  c.bones = {
    fore: 0.12,
    hind: -0.12,
    hip: 0.062,
    neck: [0.19, 0.062],
    skull: [0.2, 0.062],
    nose: [0.46, 0.056],
    belly: 0.018,
  }
}
const turtle = (c: Clay) => {
  const shell = under('#5f6b34', '#c9b56a', -0.55)
  c.loft(
    [
      [-0.085, 0, 0.05, 0.03, 0.014],
      [-0.066, 0, 0.058, 0.058, 0.03],
      [-0.02, 0, 0.064, 0.076, 0.046],
      [0.025, 0, 0.063, 0.073, 0.044],
      [0.066, 0, 0.056, 0.05, 0.026],
      [0.082, 0, 0.05, 0.022, 0.012],
    ],
    shell,
    12,
  )
  c.fine(() => {
    for (const [x, y] of [
      [-0.045, 0],
      [0, 0],
      [0.042, 0],
      [-0.03, 0.04],
      [0.018, 0.042],
      [-0.03, -0.04],
      [0.018, -0.042],
    ] as const) {
      c.ball(x, y, 0.103 - Math.abs(y) * 0.42 - Math.abs(x) * 0.12, 0.034, 0.03, 0.014, '#7d8a45', 0, 0)
    }
  })
  for (const [i, x, s, o] of [
    [1, 0.05, 1, 0.5],
    [2, 0.05, -1, 0],
    [3, -0.05, 1, 0],
    [4, -0.05, -1, 0.5],
  ] as const) {
    c.on(i, [x, 0.036, 0.2, o], () =>
      c
        .rod([x, s * 0.045, 0.038], [x + (i < 3 ? 0.024 : -0.018), s * 0.08, 0.008], 0.017, 0.015, '#7a7a46')
        .ball(x + (i < 3 ? 0.03 : -0.02), s * 0.084, 0.008, 0.034, 0.028, 0.015, '#6a6a3c', 0, 0),
    )
  }
  c.on(7, [0.065, 0.044, 0.075, 0.05], () => {
    c.rod([0.06, 0, 0.044], [0.112, 0, 0.066], 0.019, 0.017, '#80804a', 7)
      .ball(0.124, 0, 0.072, 0.052, 0.038, 0.036, '#86864e')
      .fine(() =>
        c.both((s) =>
          c
            .ball(0.133, s * 0.015, 0.08, 0.009, 0.007, 0.01, BLACK, 0, 0)
            .ball(0.112, s * 0.0185, 0.074, 0.022, 0.004, 0.007, '#d8583a', 0, 0),
        ),
      )
  })
  tail(
    c,
    [-0.08, 0.045],
    [
      [0, 0, 0.008],
      [0.025, -0.012, 0.002],
    ],
    '#7a7a46',
    5,
  )
  c.bones = {
    fore: 0.05,
    hind: -0.05,
    hip: 0.036,
    neck: [0.065, 0.044],
    skull: [0.075, 0.05],
    nose: [0.15, 0.068],
    belly: 0.014,
  }
}
const beaver = (c: Clay) => {
  const q = quad(c, {
    hip: 0.055,
    len: 0.13,
    chest: [0.052, 0.054],
    waist: [0.066, 0.064],
    rump: [0.07, 0.068],
    coat: under('#6b4327', '#8f6440', -0.4),
    leg: [0.022, 0.012],
    limbs: '#54341f',
    paw: 0.02,
    hoof: '#33241a',
    neck: [0.042, 0.026],
    throat: [0.048, 0.042],
    skull: [0.043, 0.038, 0.037],
    snout: [0.02, 0.021, 0.02],
    face: '#74492b',
    muzzle: '#8a6040',
    tip: 0.15,
    eye: 0.17,
  })
  q.ears(-0.022, 0.03, 0.026, 0.018, 0.013, 0.7, '#4a2e1c')
  q.face(() => c.slab(...q.at(0.066, 0, -0.044), 0.008, 0.02, 0.008, 0.018, 0.022, '#f0b04a'))
  // A rolled plate.
  const [x, z] = q.tail
  c.on(8, [x, z - 0.045, 1, 0], () =>
    c.loft(
      [
        [x + 0.01, 0, z - 0.042, 0.018, 0.012],
        [x - 0.04, 0, z - 0.05, 0.033, 0.008],
        [x - 0.1, 0, z - 0.056, 0.036, 0.0065],
        [x - 0.135, 0, z - 0.058, 0.02, 0.004],
      ],
      (a, _u, s) => (Math.sin(a * 40) * Math.sin(s * 9) > 0.2 ? '#2a201a' : '#3d3028'),
      9,
    ),
  )
}
const flamingo = (c: Clay) => {
  const b = bird(c, {
    hip: 0.24,
    body: [0.1, 0.052, 0.054],
    up: 0.1,
    coat: '#f29a98',
    leg: [0.0075, '#e5807c'],
    neck: [0.075, 0.16],
    throat: [0.021, 0.0135],
    bends: [
      [0.055, 0.015],
      [0.075, 0.06],
      [0.032, 0.12],
      [0.045, 0.165],
    ],
    skull: 0.021,
    face: '#f5a8a4',
    beak: [0.022, 0.0115, '#f7dcd4'],
    wing: [0.26, 0.11, 0.08, '#f29a98', '#e86a70', '#26201f'],
    tail: [0.05, 0.03, '#f7b8b2'],
    eyes: '#e8d24a',
  })
  b.head(() =>
    c.horn(
      [
        [b.hx + 0.04, 0, b.hz - 0.001],
        [b.hx + 0.056, 0, b.hz - 0.014],
        [b.hx + 0.056, 0, b.hz - 0.034],
      ],
      0.011,
      0.004,
      (a) => (a > 0.4 ? '#1d1a19' : '#f7dcd4'),
      6,
    ),
  )
}
const bullfrog = (c: Clay) => {
  const [g, y] = ['#5f7a30', '#d8d08a']
  c.loft(
    [
      [-0.075, 0, 0.034, 0.016, 0.012],
      [-0.045, 0, 0.044, 0.046, 0.032],
      [0.005, 0, 0.054, 0.055, 0.042],
      [0.045, 0, 0.056, 0.05, 0.034],
      [0.075, 0, 0.05, 0.03, 0.018],
    ],
    (a, up) => (up < -0.2 ? y : Math.sin(a * 31) + Math.sin(up * 7) > 1.1 ? '#46602a' : g),
    11,
  )
  c.both((s) => {
    c.on(s > 0 ? 3 : 4, [-0.045, 0.04, -0.5, 0], () => {
      c.ball(-0.045, s * 0.056, 0.032, 0.09, 0.034, 0.038, g, 0.2)
        .rod([-0.08, s * 0.062, 0.018], [-0.02, s * 0.074, 0.008], 0.011, 0.008, '#46602a', 5)
        .ball(-0.002, s * 0.078, 0.005, 0.05, 0.036, 0.009, '#46602a', 0, 0)
    })
    c.on(s > 0 ? 1 : 2, [0.045, 0.04, 0.5, 0.5], () =>
      c
        .rod([0.045, s * 0.04, 0.04], [0.058, s * 0.062, 0.008], 0.0115, 0.008, g, 5)
        .ball(0.066, s * 0.066, 0.005, 0.03, 0.026, 0.008, '#46602a', 0, 0),
    )
    c.ball(0.042, s * 0.03, 0.09, 0.03, 0.026, 0.028, g).fine(() =>
      c
        .ball(0.05, s * 0.036, 0.094, 0.018, 0.013, 0.018, '#e0b43a', 0, 0)
        .ball(0.056, s * 0.039, 0.094, 0.009, 0.008, 0.012, BLACK, 0, 0),
    )
  })
  c.bones = {
    fore: 0.045,
    hind: -0.045,
    hip: 0.04,
    neck: [0.04, 0.05],
    skull: [0.05, 0.055],
    nose: [0.085, 0.05],
    belly: 0.014,
  }
}

export const SWAMP: Array<Kind> = [
  {
    id: 'heron',
    biome: 'swamp',
    also: ['coast', 'blossom'],
    wades: true,
    home: 'shore',
    shape: heron,
    many: [1, 2],
    walk: 0.12,
    run: 1.6,
    stride: 0.22,
    how: 'fly',
    room: 8,
    apart: 5,
    likes: { look: 5, stand: 6, hunt: 3, wash: 1 },
    shy: 2,
    trips: [30, 80],
    card: {
      icon: 'feather',
      tone: 'sky',
      name: 'A heron',
      sub: 'Dwell time: until something moves',
      lines: ['G4 P9000.', 'One plunge. One fish. No peck cycle.'],
    },
  },
  {
    id: 'croc',
    biome: 'swamp',
    wades: true,
    home: 'shore',
    shape: croc,
    coats: ['#ffffff', '#d8d0b8'],
    many: [1, 2],
    walk: 0.09,
    run: 0.5,
    stride: 0.17,
    how: 'crawl',
    room: 6,
    apart: 2,
    awake: 'always',
    likes: { lie: 9, look: 1 },
    trips: [50, 110],
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A crocodile',
      sub: 'A log. Definitely a log',
      lines: ['Come closer. I am a fixture.', 'Eighty inserts, all indexable. They grow back.'],
    },
  },
  {
    id: 'turtle',
    biome: 'swamp',
    also: ['blossom', 'downtown'],
    home: 'shore',
    shape: turtle,
    many: [2, 3],
    walk: 0.045,
    run: 0.07,
    stride: 0.09,
    how: 'crawl',
    room: 2.6,
    likes: { lie: 7, look: 3, stand: 2 },
    trips: [30, 70],
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A turtle',
      sub: 'Adaptive clearing, very adaptive',
      lines: ['I will get there. Same chip load the whole way.', 'My enclosure is always closed. Interlock approved.'],
    },
  },
  {
    id: 'beaver',
    biome: 'swamp',
    also: ['autumn'],
    wades: true,
    home: 'shore',
    shape: beaver,
    many: [2, 3],
    walk: 0.13,
    run: 0.5,
    stride: 0.12,
    how: 'waddle',
    room: 4,
    likes: { eat: 5, sit: 4, stand: 2, tall: 2 },
    shy: 1.6,
    trips: [20, 50],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A beaver',
      sub: 'Woodworking division',
      lines: [
        'Two teeth, self-sharpening, no coating. Beat that.',
        'I built the dam without a drawing. Do not tell the engineers.',
      ],
    },
  },
  {
    id: 'flamingo',
    biome: 'swamp',
    also: ['coast', 'savanna'],
    wades: true,
    home: 'shore',
    shape: flamingo,
    coats: ['#ffffff', '#ffe6e0', '#f2d0d0'],
    many: [4, 5],
    young: 0,
    walk: 0.11,
    run: 1.5,
    stride: 0.24,
    how: 'waddle',
    room: 4,
    likes: { eat: 5, stand: 6, look: 2, sleep: 2 },
    trips: [25, 60],
    card: {
      icon: 'bird',
      tone: 'rose',
      name: 'A flamingo',
      sub: 'Pink from the way oil',
      lines: ['One leg is enough. Three-point contact is for beginners.', 'It is not a phase. It is the coolant dye.'],
    },
  },
  {
    id: 'bullfrog',
    biome: 'swamp',
    wades: true,
    home: 'shore',
    shape: bullfrog,
    many: [2, 3],
    walk: 0.3,
    run: 0.9,
    stride: 0.2,
    how: 'hop',
    room: 2.5,
    apart: 2,
    awake: 'always',
    likes: { stand: 5, call: 5, look: 1 },
    shy: 1.3,
    trips: [14, 34],
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A bullfrog',
      sub: 'Low frequency chatter',
      lines: ['Ribbit. That is 180 hertz. Check your spindle bearing.', 'I live in the sump. The rent is tramp oil.'],
    },
  },
]
