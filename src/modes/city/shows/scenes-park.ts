import { C, hue, type Made, Mk, type Piece, place, type Scene } from './scenes-kit'
import { campChair, checked, flowers, bush } from './scenes-props'

// ---------------------------------------------------------------- a dog that runs

/** A dog the size of 0.12, standing on its feet at the origin, nose along +x. Pieces: the body, the front legs about the shoulder, the hind legs about the hip. */
export const dog = (coat: string, chest: string) => {
  const body = new Mk()
  const d = '#2a1c14'
  body.ball(0.0, 0, 0.078, 0.07, 0.031, 0.034, coat, 0, 12)
  body.ball(0.045, 0, 0.082, 0.04, 0.032, 0.038, chest, 0, 10)
  body.ball(-0.045, 0, 0.078, 0.036, 0.03, 0.033, coat, 0, 10)
  body.rod([0.06, 0, 0.09], [0.1, 0, 0.112], 0.015, coat, 0.012, 0, 8)
  body.ball(0.112, 0, 0.114, 0.029, 0.024, 0.025, coat, 0, 10)
  body.ball(0.142, 0, 0.106, 0.02, 0.014, 0.013, hue(coat, '#e8d3a8', 0.45), 0, 8)
  body.ball(0.158, 0, 0.108, 0.0055, 0.0055, 0.005, d, 0, 6)
  for (const s of [-1, 1]) {
    body.ball(0.104, s * 0.024, 0.12, 0.011, 0.0055, 0.019, hue(coat, '#000', 0.25), 0, 7)
    body.ball(0.128, s * 0.016, 0.122, 0.0035, 0.003, 0.003, d, 0, 5)
  }
  body.tube(
    [
      [-0.065, 0, 0.088],
      [-0.095, 0, 0.1],
      [-0.115, 0, 0.125],
      [-0.118, 0, 0.145],
    ],
    0.006,
    coat,
    0,
    8,
    5,
  )
  const front = new Mk()
  const hind = new Mk()
  for (const [mk, ln] of [
    [front, 0.065],
    [hind, 0.068],
  ] satisfies Array<[Mk, number]>) {
    for (const s of [-1, 1]) {
      mk.rod([0, s * 0.02, 0], [0.004, s * 0.021, -ln * 0.55], 0.0105, coat, 0.0085, 0, 6)
      mk.rod([0.004, s * 0.021, -ln * 0.55], [mk === front ? 0.006 : -0.004, s * 0.021, -ln], 0.0075, coat, 0.006, 0, 6)
      mk.ball(
        mk === front ? 0.012 : 0.002,
        s * 0.021,
        -ln - 0.002,
        0.011,
        0.0075,
        0.005,
        hue(coat, '#ffffff', 0.3),
        0,
        6,
      )
    }
  }
  return { body: body.geometry(), front: front.geometry(), hind: hind.geometry() }
}

const picnic: Scene = {
  id: 'picnic',
  r: 0.9,
  make: () => {
    const mk = new Mk()
    const wk = '#b98a4a'
    checked(mk, 0, 0, 0.12, 0.4, 0.32, '#c4392f', '#f3ecd9', 8)
    // The basket, lid thrown open, and what came out of it.
    mk.at(-0.1, 0.1, 0.007, 0.5, () => {
      mk.box(0, 0, 0, 0.08, 0.055, 0.04, wk, 0, 0.005)
      for (let i = 0; i < 5; i++) {
        mk.box(0, 0, 0.006 + i * 0.007, 0.0825, 0.0575, 0.002, hue(wk, '#3a2410', 0.35), 0, 0)
      }
      mk.plank([0, 0.027, 0.04], [0, 0.04, 0.085], 0.078, 0.003, wk, 0, 0.001)
      mk.plank([0, -0.027, 0.04], [0, -0.04, 0.085], 0.078, 0.003, wk, 0, 0.001)
      mk.tube(
        [
          [0, -0.03, 0.04],
          [0, -0.03, 0.075],
          [0, 0, 0.095],
          [0, 0.03, 0.075],
          [0, 0.03, 0.04],
        ],
        0.003,
        hue(wk, '#3a2410', 0.3),
        0,
        14,
        5,
      )
      mk.box(0.0, 0.0, 0.04, 0.05, 0.035, 0.003, '#f2efe4', 0, 0.001)
    })
    // A thermos, mugs, a bottle and two glasses.
    mk.lathe(
      0.12,
      0.13,
      0.006,
      [
        [0, 0],
        [0.012, 0],
        [0.013, 0.01],
        [0.013, 0.07],
        [0.011, 0.074],
        [0.0105, 0.082],
        [0, 0.082],
      ],
      C.steel,
      0,
      12,
    )
    mk.cyl(0.12, 0.13, 0.078, 0.0125, 0.02, C.red, 0.0115, 0, 12)
    mk.cyl(0.07, 0.15, 0.006, 0.01, 0.018, '#f1efe6', 0.0085, 0, 10)
    mk.ring(0.083, 0.15, 0.015, 0.0045, 0.0013, '#f1efe6', 'x')
    mk.lathe(
      -0.02,
      -0.12,
      0.006,
      [
        [0, 0],
        [0.013, 0],
        [0.014, 0.012],
        [0.0085, 0.05],
        [0.0075, 0.056],
        [0.0085, 0.062],
        [0.0085, 0.068],
        [0, 0.068],
      ],
      '#355c3c',
      0,
      12,
    )
    for (const x of [0.012, 0.038]) {
      mk.lathe(
        x,
        -0.12,
        0.006,
        [
          [0, 0],
          [0.007, 0],
          [0.0012, 0.003],
          [0.0012, 0.016],
          [0.0065, 0.03],
          [0.0058, 0.03],
          [0.0008, 0.0165],
          [0.0008, 0.004],
          [0, 0.003],
        ],
        '#e6eef0',
        0,
        10,
      )
    }
    // Plates with a sandwich, an apple, grapes and cheese; a baguette.
    mk.cyl(0.04, 0.0, 0.006, 0.027, 0.004, C.white, 0.025, 0, 14)
    for (const [dx, dy] of [
      [-0.008, -0.006],
      [0.006, 0.01],
    ] as const) {
      mk.plank([0.04 + dx - 0.012, dy, 0.014], [0.04 + dx + 0.012, dy, 0.014], 0.022, 0.006, '#d8b074', 0, 0.002)
      mk.plank([0.04 + dx - 0.012, dy, 0.0185], [0.04 + dx + 0.012, dy, 0.0185], 0.021, 0.003, '#d27c78', 0, 0.001)
      mk.plank([0.04 + dx - 0.012, dy, 0.021], [0.04 + dx + 0.012, dy, 0.021], 0.022, 0.003, '#7aa24a', 0, 0.001)
      mk.plank([0.04 + dx - 0.012, dy, 0.0235], [0.04 + dx + 0.012, dy, 0.0235], 0.022, 0.005, '#d8b074', 0, 0.002)
    }
    mk.cyl(-0.08, -0.04, 0.006, 0.024, 0.004, '#4b78a6', 0.022, 0, 14)
    for (const [dx, dy, c] of [
      [-0.01, 0.0, '#c3312b'],
      [0.012, 0.004, '#8fb23c'],
      [0.0, -0.014, '#c3312b'],
    ] satisfies Array<[number, number, string]>) {
      mk.ball(-0.08 + dx, -0.04 + dy, 0.0185, 0.0105, 0.0105, 0.0095, c, 0, 8)
      mk.rod([-0.08 + dx, -0.04 + dy, 0.027], [-0.08 + dx + 0.002, -0.04 + dy, 0.032], 0.0008, '#4a3320')
    }
    for (let i = 0; i < 9; i++) {
      mk.ball(
        -0.07 + ((i % 3) - 1) * 0.006 + 0.1,
        -0.1 + Math.floor(i / 3) * 0.006,
        0.014 + (i % 2) * 0.004,
        0.0045,
        0.0045,
        0.0045,
        '#5b2c6f',
        0,
        5,
      )
    }
    mk.rod([0.09, -0.12, 0.013], [0.155, -0.08, 0.016], 0.0095, '#c9964e', 0.0085, 0, 8)
    mk.prism(
      [
        [0, 0],
        [0.03, 0],
        [0.03, 0.016],
      ],
      0.006,
      0.014,
      '#e8c455',
      0,
      0.001,
    )
    // A paperback face down, sunglasses, a straw hat.
    mk.at(0.14, -0.04, 0.006, 0.4, () => {
      mk.box(0, 0, 0, 0.04, 0.03, 0.007, '#3a6b86', 0, 0.001)
      mk.box(0, 0, 0.007, 0.036, 0.027, 0.004, '#efe7d3', 0, 0.001)
    })
    mk.at(-0.16, -0.06, 0.006, 0.5, () => {
      mk.lathe(
        0,
        0,
        0,
        [
          [0, 0.016],
          [0.015, 0.016],
          [0.02, 0.002],
          [0.036, 0.0],
          [0.04, 0.003],
          [0.036, 0.004],
          [0.02, 0.008],
          [0.016, 0.02],
          [0, 0.021],
        ],
        '#dcc283',
        0,
        14,
      )
      mk.ring(0, 0, 0.007, 0.0185, 0.0018, '#b8432f')
    })
    // Chairs, a bush at the edge, a few flowers in the grass.
    campChair(mk, -0.07, -0.3, Math.PI / 2, '#d9822b')
    campChair(mk, -0.3, -0.24, Math.PI / 2 - 0.2, '#3d7f8a')
    bush(mk, -0.62, 0.35, 0.075, C.leaf, 5, 3)
    flowers(mk, 0.5, -0.45, 0.07, 9, ['#f4efe0', '#f0c04a', '#d97aa0'], 0.04)
    flowers(mk, -0.5, 0.0, 0.05, 6, ['#f4efe0', '#d97aa0'], 0.04)
    const pose = [
      {
        x: -0.07,
        y: -0.3,
        z: 0,
        h: Math.PI / 2,
        does: 'fan' as const,
        ink: { top: '#e8e1cc', legs: '#6a7a9a' },
        who: 'she',
      },
      { x: -0.3, y: -0.24, z: 0, h: Math.PI / 2 - 0.2, does: 'sit' as const, ink: { top: '#7a4a3a' }, who: 'old he' },
      { x: 0.62, y: 0.12, h: 3.0, does: 'ball' as const, who: 'kid he', ink: { top: '#d6453a' } },
    ]
    // The dog runs round the child and never gets the ball.
    const D = dog('#c88c47', '#e3c58f')
    const [cx, cy, R] = [0.62, 0.12, 0.3]
    const lead = 0.85
    const state = { th: 0 }
    const step = (t: { time: number }) => {
      state.th = t.time * 2.7
    }
    const pieces: Array<Piece> = [
      {
        geo: D.body,
        at: [0, 0, 0],
        run: (o, t) => {
          step(t)
          const a = state.th
          place(
            o,
            cx + Math.cos(a) * R,
            cy + Math.sin(a) * R,
            0.004 + 0.008 * Math.abs(Math.sin(t.time * 9)),
            a + Math.PI / 2,
            0.14 * Math.sin(t.time * 9),
            -0.12,
          )
        },
      },
      {
        geo: D.front,
        at: [0, 0, 0],
        run: (o, t) => {
          const a = state.th
          const [c, s] = [Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2)]
          place(
            o,
            cx + Math.cos(a) * R + c * 0.05,
            cy + Math.sin(a) * R + s * 0.05,
            0.075 + 0.008 * Math.abs(Math.sin(t.time * 9)),
            a + Math.PI / 2,
            0.85 * Math.sin(t.time * 9),
            -0.12,
          )
        },
      },
      {
        geo: D.hind,
        at: [0, 0, 0],
        run: (o, t) => {
          const a = state.th
          const [c, s] = [Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2)]
          place(
            o,
            cx + Math.cos(a) * R - c * 0.045,
            cy + Math.sin(a) * R - s * 0.045,
            0.075 + 0.008 * Math.abs(Math.sin(t.time * 9)),
            a + Math.PI / 2,
            0.85 * Math.sin(t.time * 9 + 1.1),
            -0.12,
          )
        },
      },
      {
        geo: new Mk()
          .ball(0, 0, 0, 0.0115, 0.0115, 0.0115, '#c9dd3a', 0, 8)
          .ring(0, 0, 0, 0.0108, 0.0008, '#f4f6e6', 'y')
          .geometry(),
        at: [0, 0, 0],
        run: (o, t) => {
          const a = state.th + lead
          place(
            o,
            cx + Math.cos(a) * R,
            cy + Math.sin(a) * R,
            0.0115 + 0.03 * Math.abs(Math.sin(t.time * 4.2)),
            0,
            t.time * 6,
          )
        },
      },
    ]
    return {
      mk,
      people: pose,
      pieces,
      hit: { at: [0.2, 0, 0.1], size: 0.75 },
      card: {
        icon: 'dog',
        tone: 'gold',
        title: 'Picnic, with Dog',
        sub: 'Runout: 0.3, concentric to the child',
        text: 'The dog has been chasing that ball since lunch. The gap has not changed. The dog is aware.',
      },
      update: (t) => t.puff('pollen', 0, 0, 0.1, t.dt * 0.7),
    }
  },
}

// ---------------------------------------------------------------- yoga at sunrise

const yoga: Scene = {
  id: 'yoga',
  r: 1.0,
  hours: [5.0, 9.6],
  make: (_rnd) => {
    const mk = new Mk()
    const mats = ['#2f8f83', '#d8683a', '#7a5ab0', '#e0b43a', '#3f78b8']
    const spots: Array<[number, number, number]> = [
      [-0.05, -0.46, 0],
      [-0.05, -0.23, 0],
      [-0.05, 0.0, 0],
      [-0.05, 0.23, 0],
      [-0.05, 0.46, 0],
    ]
    spots.forEach(([x, y], i) => {
      mk.box(x, y, 0, 0.36, 0.125, 0.006, mats[i % 5]!, 0, 0.0025)
      // A roll at the head end, a stripe along the edge.
      mk.rod([x - 0.178, y - 0.06, 0.006], [x - 0.178, y + 0.06, 0.006], 0.004, hue(mats[i % 5]!, '#000', 0.2))
      mk.box(x + 0.02, y + 0.052, 0.0062, 0.3, 0.006, 0.0004, hue(mats[i % 5]!, '#fff', 0.35), 0, 0)
    })
    // The teacher's mat, across the end.
    mk.box(0.62, 0.0, 0, 0.125, 0.36, 0.006, '#9c4a5a', 0, 0.0025)
    // Water bottles, a folded towel, a pair of sandals, a speaker with a light, a bag.
    for (const [x, y, c] of [
      [-0.27, -0.46, '#8cc7d6'],
      [-0.27, -0.2, '#e8e8e0'],
      [-0.27, 0.25, '#7ea66a'],
    ] satisfies Array<[number, number, string]>) {
      mk.cyl(x, y, 0, 0.0085, 0.05, c, 0.0085, 0, 9)
      mk.cyl(x, y, 0.05, 0.005, 0.01, C.dark, 0.0045, 0, 8)
    }
    mk.box(-0.26, 0.04, 0, 0.04, 0.026, 0.01, '#d9d2c3', 0, 0.003)
    mk.box(-0.26, 0.04, 0.01, 0.04, 0.026, 0.002, '#b8473d', 0, 0.0005)
    mk.box(0.72, -0.28, 0, 0.04, 0.026, 0.04, '#2a2c31', 0, 0.005)
    mk.ball(0.7, -0.28, 0.022, 0.003, 0.003, 0.003, '#8cf0c0', 2, 5)
    mk.ball(-0.28, 0.5, 0.028, 0.032, 0.022, 0.026, '#9a6b3c', 0, 8)
    mk.rod([-0.28, 0.5, 0.05], [-0.28, 0.5, 0.06], 0.012, '#5c3d24')
    for (const s of [-1, 1]) {
      mk.box(0.36, s * 0.08, 0.0, 0.03, 0.012, 0.004, '#c9a05a', 0, 0.001)
    }
    bush(mk, 0.4, -0.68, 0.07, C.leaf, 5, 1)
    bush(mk, -0.52, 0.66, 0.06, C.leaf, 4, 5)
    flowers(mk, 0.95, 0.3, 0.07, 8, ['#f4efe0', '#e8b84a'], 0.04)
    const tops = ['#e8e1d0', '#d89a9a', '#6a6a8a', '#8aa38a', '#c28a4a']
    const poses: Array<'stand' | 'wait' | 'twirl' | 'wave' | 'think'> = ['stand', 'twirl', 'stand', 'wait', 'stand']
    const people: Made['people'] = spots.map(([x, y], i) => ({
      x,
      y,
      h: 0,
      does: poses[i]!,
      ink: { top: tops[i]!, legs: '#26262e' },
      who: i % 2 !== 0 ? 'she' : undefined,
    }))
    people.push({ x: 0.62, y: 0.0, h: Math.PI, does: 'talk', ink: { top: '#c0505a', legs: '#222' }, who: 'she' })
    return {
      mk,
      people,
      hit: { at: [0.2, 0, 0.18], size: 0.8 },
      card: {
        icon: 'person-simple-tai-chi',
        tone: 'green',
        title: 'Sunrise Flow',
        sub: 'Dawn class, bring your own mat',
        text: 'Today: hold the plank to within 0.02. The pigeons are in advanced.',
      },
      update: (t) => t.puff('mist', 0.1, 0, 0.02, t.dt * 0.12, { size: 0.8 }),
    }
  },
}
export { picnic, yoga }
