/* The animals of the alps biome: a model and the habits of each kind. */
import { type Clay, FACE, type V3, under } from '../clay'
import { biped, bird, quad, tail } from '../body'
import type { Kind } from '../kind'

const ibex = (c: Clay) => {
  const q = quad(c, {
    hip: 0.18,
    len: 0.24,
    chest: [0.066, 0.086],
    waist: [0.06, 0.072],
    rump: [0.058, 0.074],
    coat: under('#8d6f50', '#d8c7a6', -0.62),
    leg: [0.034, 0.0135],
    limbs: '#7c5f44',
    socks: '#3b2c22',
    hoof: '#17120f',
    neck: [0.06, 0.1],
    throat: [0.05, 0.036],
    skull: [0.044, 0.03, 0.034],
    snout: [0.052, 0.018, 0.02],
    face: '#8a6b4c',
    muzzle: '#6a5039',
    tip: 0.5,
  })
  q.ears(-0.024, 0.026, 0.02, 0.05, 0.016, 1.25, '#84664a')
  // Horns like two hooks, with ribs.
  q.face(() =>
    c.both((s) => {
      const way: Array<V3> = [
        q.at(0.008, s * 0.014, 0.026),
        q.at(0.006, s * 0.026, 0.085),
        q.at(-0.03, s * 0.042, 0.145),
        q.at(-0.09, s * 0.056, 0.172),
        q.at(-0.142, s * 0.066, 0.152),
      ]
      c.horn(way, 0.0145, 0.004, '#54463a', 6)
      c.fine(() => {
        for (const [i, t] of [
          [0, 0.3],
          [0, 0.65],
          [1, 0.1],
          [1, 0.5],
          [2, 0.1],
          [2, 0.6],
        ] as const) {
          const [a, b] = [way[i]!, way[i + 1]!]
          c.ball(
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t,
            0.034 - i * 0.004,
            0.028 - i * 0.004,
            0.02,
            '#6d5c4b',
            1.2,
            0,
          )
        }
      })
      c.rod(q.at(0.05, 0, -0.03), q.at(0.03, 0, -0.09), 0.012, 0.002, '#4a3a2c', 5)
    }),
  )
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.012],
      [0.02, 0.008, 0.014],
      [0.04, 0, 0.006],
    ],
    '#3b2c22',
  )
}

const marmot = (c: Clay) => {
  const q = quad(c, {
    hip: 0.055,
    len: 0.13,
    chest: [0.052, 0.055],
    waist: [0.064, 0.064],
    rump: [0.066, 0.066],
    coat: under('#8c6a44', '#c99a5a', -0.3),
    leg: [0.024, 0.012],
    limbs: '#a47c4c',
    paw: 0.02,
    hoof: '#3a2c22',
    neck: [0.04, 0.03],
    throat: [0.046, 0.04],
    skull: [0.042, 0.036, 0.036],
    snout: [0.022, 0.018, 0.017],
    face: (_a, up) => (up > 0.4 ? '#5d4834' : '#9b7a54'),
    muzzle: '#d9c6a4',
    tip: 0.15,
    eye: 0.22,
  })
  q.ears(-0.02, 0.028, 0.026, 0.02, 0.014, 0.7, '#6d5237')
  q.face(() => c.fine(() => c.slab(...q.at(0.066, 0, -0.026), 0.006, 0.014, 0.006, 0.012, -0.012, '#f4e6b8')))
  tail(
    c,
    q.tail,
    [
      [-0.01, -0.02, 0.018],
      [0.05, -0.03, 0.024],
      [0.11, -0.024, 0.022],
      [0.14, -0.02, 0.008],
    ],
    (a) => (a > 0.6 ? '#33261c' : '#7a5b3c'),
  )
}

const eagle = (c: Clay) => {
  bird(c, {
    hip: 0.055,
    body: [0.13, 0.055, 0.058],
    up: 0.75,
    coat: '#4a3524',
    leg: [0.011, '#d9a92e'],
    neck: [0.035, 0.05],
    throat: [0.045, 0.032],
    collar: '#a87a3c',
    skull: 0.032,
    face: '#b98a48',
    beak: [0.034, 0.014, '#4a4238'],
    wing: [0.46, 0.17, 0.12, '#5b412c', '#3f2d1f', '#241a12'],
    tail: [0.13, 0.05, '#3a2a1c'],
    fingers: 6,
    lining: '#7a5a3c',
    eyes: '#2a1a08',
  })
}

const cow = (c: Clay) => {
  const q = quad(c, {
    hip: 0.2,
    len: 0.34,
    chest: [0.088, 0.11],
    waist: [0.098, 0.112],
    rump: [0.09, 0.1],
    coat: '#efe7d8',
    mark: { what: 'patches', color: '#7d4a2c', fine: 9 },
    limbs: '#efe7d8',
    leg: [0.04, 0.0185],
    hoof: '#2c241f',
    neck: [0.09, 0.05],
    throat: [0.068, 0.048],
    skull: [0.056, 0.042, 0.044],
    snout: [0.056, 0.031, 0.03],
    face: (_a, _u, s) => (Math.abs(s) > 0.35 ? '#7d4a2c' : '#efe7d8'),
    muzzle: '#dba79a',
    nose: '#c98b80',
    tip: 0.6,
  })
  q.ears(-0.03, 0.04, 0.02, 0.055, 0.019, 1.45, '#7d4a2c')
  q.face(() =>
    c.both((s) =>
      c.horn(
        [q.at(-0.014, s * 0.026, 0.036), q.at(-0.008, s * 0.052, 0.058), q.at(0.006, s * 0.056, 0.084)],
        0.0085,
        0.002,
        '#e4d8b8',
      ),
    ),
  )
  // Her bell, on a strap.
  q.neck(() => {
    const [x, z] = [c.bones.neck[0] + 0.04, c.bones.neck[1] - 0.05]
    c.slab(x, 0, z - 0.034, 0.04, 0.04, 0.024, 0.024, 0.036, '#d9a93a').ball(
      x,
      0,
      z + 0.02,
      0.018,
      0.105,
      0.12,
      '#a5352c',
      0.35,
      0,
    )
  })
  c.ball(-0.08, 0, 0.13, 0.075, 0.07, 0.05, '#e3b0a4')
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.012],
      [0.022, -0.02, 0.008],
      [0.026, -0.12, 0.007],
      [0.024, -0.17, 0.016],
      [0.022, -0.2, 0.004],
    ],
    (a) => (a > 0.6 ? '#7d4a2c' : '#efe7d8'),
  )
}

/** Somebody large. Nobody has a sharp picture. */
const yeti = (c: Clay) => {
  const fur = '#eef2f4'
  biped(c, {
    hip: 0.2,
    legs: [0.06, 0.045, 0.062],
    stance: 0.066,
    body: [
      [0.17, 0.075, 0.095],
      [0.24, 0.105, 0.125],
      [0.35, 0.12, 0.14],
      [0.45, 0.115, 0.15],
      [0.52, 0.08, 0.1],
    ],
    coat: under(fur, '#cfdbe2', -0.5),
    limbs: '#e4eaee',
    feet: '#8fa3b2',
    arms: { at: 0.47, out: 0.135, long: 0.32, r: [0.045, 0.036] },
    hands: '#8fa3b2',
  })
  c.on(FACE, [0.03, 0.5, 0.05, 0.55], () => {
    c.ball(0.05, 0, 0.58, 0.15, 0.14, 0.155, fur)
      .ball(0.105, 0, 0.565, 0.055, 0.105, 0.105, '#7f97a8')
      .ball(0.04, 0, 0.645, 0.15, 0.12, 0.07, '#f8fafb', -0.1)
    c.both((s) => {
      c.horn(
        [
          [0.05, s * 0.05, 0.63],
          [0.056, s * 0.092, 0.66],
          [0.066, s * 0.092, 0.71],
        ],
        0.017,
        0.003,
        '#c8b89a',
      )
      c.fine(() => {
        c.ball(0.134, s * 0.027, 0.585, 0.016, 0.02, 0.02, '#12305a')
        c.rod([0.13, s * 0.022, 0.528], [0.137, s * 0.022, 0.552], 0.006, 0.001, '#fffbe8', 4)
      })
    })
    c.fine(() => c.slab(0.126, 0, 0.526, 0.02, 0.07, 0.02, 0.07, 0.01, '#3d5262'))
  })
}

export const ALPS: Array<Kind> = [
  {
    id: 'ibex',
    biome: 'alps',
    home: 'cliff',
    shape: ibex,
    coats: ['#ffffff', '#e6dccb', '#cdbca6'],
    many: [3, 5],
    young: 1,
    walk: 0.17,
    run: 0.95,
    stride: 0.3,
    room: 7,
    likes: { stand: 4, look: 4, eat: 5, lie: 3 },
    shy: 2.6,
    card: {
      icon: 'paw-print',
      tone: 'steel',
      name: 'An ibex',
      sub: 'Works at 60 degrees, without a fixture',
      lines: [
        'No clamps, no vise, no problem.',
        'I have never once been trammed in, and look at me.',
        'You call it a draft angle. I call it home.',
      ],
    },
  },
  {
    id: 'marmot',
    biome: 'alps',
    den: 'burrow',
    home: 'open',
    shape: marmot,
    coats: ['#ffffff', '#e8d9c4'],
    many: [3, 5],
    walk: 0.2,
    run: 0.9,
    stride: 0.13,
    how: 'hop',
    room: 3.4,
    apart: 2.2,
    likes: { tall: 5, eat: 4, lie: 3, look: 1 },
    shy: 2.2,
    trips: [25, 60],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A marmot',
      sub: 'Early warning system',
      lines: [
        'One whistle means eagle. Two means someone left the chuck key in.',
        'Asleep October to April. Same as the coolant pump.',
      ],
    },
  },
  {
    id: 'eagle',
    biome: 'alps',
    also: ['highland'],
    home: 'sky',
    shape: eagle,
    many: [1, 2],
    walk: 0.12,
    run: 2.2,
    stride: 0.1,
    how: 'fly',
    room: 12,
    likes: { look: 5, stand: 2, wash: 2 },
    card: {
      icon: 'bird',
      tone: 'gold',
      name: 'A golden eagle',
      sub: 'Optical inspection, 100 percent',
      lines: [
        'From up here I can see your tool marks.',
        'I resolve half a thou at 300 feet. The calibration lab is jealous.',
      ],
    },
  },
  {
    id: 'cow',
    biome: 'alps',
    also: ['downtown'],
    home: 'open',
    shape: cow,
    coats: ['#ffffff', '#d9c9b8', '#b0a49a'],
    many: [3, 4],
    young: 1,
    walk: 0.13,
    run: 0.5,
    stride: 0.34,
    room: 6,
    likes: { eat: 7, lie: 4, stand: 3, look: 1 },
    trips: [40, 90],
    card: {
      icon: 'cow',
      tone: 'white',
      name: 'A cow',
      sub: 'Grade 1 cast iron',
      lines: [
        'The bell is so the bar feeder knows where I am.',
        'I ran four stomachs in parallel before pallet changers were cool.',
        'Moo. That is the whole spec.',
      ],
    },
  },
  {
    id: 'yeti',
    biome: 'alps',
    home: 'open',
    shape: yeti,
    many: [1, 1],
    rare: 0.35,
    walk: 0.24,
    run: 1,
    stride: 0.42,
    room: 8,
    likes: { sit: 4, look: 4, stand: 3 },
    shy: 4,
    trips: [30, 70],
    card: {
      icon: 'snowflake',
      tone: 'sky',
      name: 'The yeti',
      sub: 'Out of tolerance. Keep quiet',
      lines: [
        'Everyone has a photo of me. All of them are out of focus. So is my surface finish.',
        'I am not lost. I am a non-conforming item, awaiting disposition.',
      ],
    },
  },
]
