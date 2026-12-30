/* The animals of the savanna biome: a model and the habits of each kind. */
import { type Clay, NECK, type V3, under } from '../clay'
import { bird, BLACK, quad, tail } from '../body'
import type { Kind } from '../kind'

const elephant = (c: Clay) => {
  const [g, d] = ['#8f8c89', '#75726f']
  const q = quad(c, {
    hip: 0.32,
    len: 0.42,
    chest: [0.17, 0.2],
    waist: [0.18, 0.205],
    rump: [0.165, 0.19],
    back: [0.02, 0.035, 0],
    coat: under(g, d, -0.5),
    leg: [0.078, 0.056],
    paw: 0.03,
    hoof: '#5f5c5a',
    neck: [0.12, 0.09],
    throat: [0.13, 0.12],
    skull: [0.12, 0.11, 0.13],
    snout: [0.02, 0.07, 0.07],
    nose: '',
    tip: 0.5,
    eye: 0.1,
    gait: 'amble',
  })
  // Ears like barn doors, trunk, tusks.
  q.face(() => {
    c.both((s) => {
      const p = (
        [
          [-0.02, 0.095, 0.1],
          [-0.08, 0.17, 0.13],
          [-0.13, 0.25, 0.06],
          [-0.13, 0.27, -0.06],
          [-0.09, 0.22, -0.17],
          [-0.02, 0.13, -0.15],
          [0, 0.1, -0.04],
        ] satisfies Array<V3>
      ).map(([l, y, h]) => q.at(l, s * y, h))
      const m = q.at(-0.065, s * 0.18, -0.01)
      p.forEach((a, i) =>
        c.sheet(s > 0 ? [m, a, p[(i + 1) % p.length]!] : [m, p[(i + 1) % p.length]!, a], i > 3 ? '#b59a94' : '#9c9895'),
      )
      c.horn(
        [q.at(0.09, s * 0.06, -0.08), q.at(0.16, s * 0.078, -0.13), q.at(0.22, s * 0.075, -0.1)],
        0.017,
        0.004,
        '#f0e8d2',
      )
    })
    const way = (
      [
        [0.08, 0, -0.02],
        [0.17, 0, -0.07],
        [0.19, 0, -0.17],
        [0.15, 0, -0.27],
        [0.12, 0, -0.35],
        [0.14, 0, -0.39],
      ] satisfies Array<V3>
    ).map(([l, y, h]) => q.at(l, y, h))
    c.horn(way, 0.066, 0.024, (a) => (Math.floor(a * 14) % 2 !== 0 ? g : d), 9)
  })
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.016],
      [0.045, -0.08, 0.01],
      [0.05, -0.2, 0.008],
      [0.05, -0.235, 0.014],
      [0.05, -0.26, 0.004],
    ],
    (a) => (a > 0.75 ? '#3f3c3a' : d),
  )
}

const giraffe = (c: Clay) => {
  const mark = { what: 'net' as const, color: '#a8672e', fine: 15 }
  const q = quad(c, {
    hip: 0.46,
    len: 0.34,
    chest: [0.085, 0.13],
    waist: [0.078, 0.1],
    rump: [0.072, 0.09],
    back: [0.07, 0.03, -0.01],
    coat: '#ecd9ac',
    mark,
    leg: [0.044, 0.018],
    limbs: '#e6cf9c',
    socks: '#efe0bc',
    hoof: '#4a3626',
    neck: [0.13, 0.5],
    throat: [0.062, 0.031],
    skull: [0.05, 0.034, 0.036],
    snout: [0.07, 0.02, 0.022],
    face: '#d9b074',
    muzzle: '#c79a68',
    nose: '#5b4636',
    tip: 0.35,
    gait: 'amble',
  })
  q.ears(-0.028, 0.026, 0.02, 0.055, 0.017, 1.2, '#dcb87c')
  q.face(() =>
    c.both((s) =>
      c
        .rod(q.at(-0.016, s * 0.015, 0.028), q.at(-0.026, s * 0.018, 0.075), 0.0075, 0.0065, '#c79a5c', 5)
        .ball(...q.at(-0.027, s * 0.018, 0.08), 0.02, 0.02, 0.02, '#3a271a', 0, 0),
    ),
  )
  // A short mane, all the way down.
  q.neck(() => {
    const [a, b] = [c.bones.neck, c.bones.skull]
    c.loft(
      [0, 0.25, 0.5, 0.75, 0.97].map((t): [number, number, number, number, number] => [
        a[0] + (b[0] - a[0]) * t - 0.058 + t * 0.026,
        0,
        a[1] + (b[1] - a[1]) * t + 0.03,
        0.006,
        0.018,
      ]),
      '#8a5426',
      5,
    )
  })
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.012],
      [0.03, -0.09, 0.008],
      [0.034, -0.2, 0.007],
      [0.034, -0.23, 0.016],
      [0.034, -0.28, 0.004],
    ],
    (a) => (a > 0.7 ? '#2b1f17' : '#d9bd86'),
  )
}

const cat_ = (c: Clay, mane: boolean) => {
  const q = quad(c, {
    hip: 0.19,
    len: 0.27,
    chest: [0.064, 0.08],
    waist: [0.056, 0.064],
    rump: [0.058, 0.07],
    coat: under('#c9995a', '#ead8b4', -0.45),
    leg: [0.036, 0.019],
    paw: 0.028,
    neck: [0.07, 0.06],
    throat: [0.056, 0.048],
    skull: [0.055, 0.048, 0.048],
    snout: [0.038, 0.027, 0.026],
    face: '#cf9f60',
    muzzle: '#eedfc2',
    nose: '#7a4a3a',
    tip: 0.25,
    eye: 0.17,
    eyes: '#4a3208',
  })
  q.ears(-0.03, 0.034, 0.03, 0.03, 0.02, 0.6, '#b98a4e', '#e6cfa8')
  if (mane) {
    q.neck(() => {
      const [[a, b], [e, f]] = [c.bones.neck, c.bones.skull]
      c.loft(
        [
          [a - 0.045, 0, b - 0.02, 0.05, 0.07],
          [a + 0.01, 0, b + 0.005, 0.094, 0.115],
          [(a + e) / 2 + 0.01, 0, (b + f) / 2 - 0.004, 0.1, 0.118],
          [e - 0.005, 0, f - 0.006, 0.082, 0.092],
          [e + 0.012, 0, f, 0.06, 0.066],
        ],
        (_l, up, s) => (Math.sin(Math.atan2(up, s) * 9) > 0 ? '#7a431f' : '#8f5226'),
        14,
      )
    })
  }
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.014],
      [0.05, -0.04, 0.011],
      [0.09, -0.11, 0.0095],
      [0.13, -0.135, 0.009],
      [0.155, -0.125, 0.018],
      [0.175, -0.11, 0.004],
    ],
    (a) => (a > 0.78 ? '#4a2a18' : '#c3945a'),
  )
}

const zebra = (c: Clay) => {
  const q = quad(c, {
    hip: 0.27,
    len: 0.32,
    chest: [0.074, 0.098],
    waist: [0.076, 0.092],
    rump: [0.074, 0.094],
    coat: '#f3f0ea',
    mark: { what: 'stripes', color: '#1d1b1c', fine: 110 },
    all: true,
    leg: [0.038, 0.017],
    hoof: '#1b1919',
    neck: [0.1, 0.12],
    throat: [0.06, 0.042],
    skull: [0.052, 0.036, 0.042],
    snout: [0.066, 0.024, 0.026],
    face: '#f3f0ea',
    nose: '#1b1818',
    tip: 0.62,
  })
  c.marked(null, () => {
    q.ears(-0.028, 0.02, 0.032, 0.046, 0.015, 0.25, '#e9e4dc', '#2b2828')
    q.face(() => c.ball(...q.at(0.1, 0, -0.016), 0.05, 0.05, 0.05, '#2f2b2b'))
    // The mane stands straight up, black and white like the rest.
    q.neck(() => {
      const [a, b] = [c.bones.neck, c.bones.skull]
      for (let i = 0; i < 9; i++) {
        const t = i / 8
        c.slab(
          a[0] + (b[0] - a[0]) * t - 0.042 + t * 0.012,
          0,
          a[1] + (b[1] - a[1]) * t + 0.028,
          0.026,
          0.012,
          0.02,
          0.008,
          0.042,
          i % 2 !== 0 ? '#f3f0ea' : '#1d1b1c',
          -0.012,
        )
      }
    })
    tail(
      c,
      q.tail,
      [
        [-0.01, 0, 0.012],
        [0.028, -0.06, 0.008],
        [0.032, -0.12, 0.011],
        [0.032, -0.17, 0.013],
        [0.032, -0.2, 0.003],
      ],
      (a) => (a > 0.5 ? '#1d1b1c' : '#ddd8d0'),
    )
  })
}

const rhino = (c: Clay) => {
  const [g, d] = ['#96918a', '#7a756f']
  const q = quad(c, {
    hip: 0.2,
    len: 0.36,
    chest: [0.125, 0.14],
    waist: [0.132, 0.138],
    rump: [0.12, 0.13],
    back: [0.035, 0.005, 0.01],
    coat: under(g, d, -0.4),
    leg: [0.055, 0.034],
    paw: 0.03,
    hoof: '#5a5550',
    neck: [0.13, -0.045],
    throat: [0.095, 0.074],
    skull: [0.075, 0.062, 0.062],
    snout: [0.07, 0.042, 0.044],
    nose: '',
    tip: 0.45,
    eye: 0.12,
  })
  q.ears(-0.055, 0.045, 0.045, 0.05, 0.02, 0.5, d)
  q.face(() =>
    c
      .horn([q.at(0.135, 0, 0.012), q.at(0.155, 0, 0.07), q.at(0.14, 0, 0.14)], 0.027, 0.003, '#c9c0ae', 7)
      .horn([q.at(0.07, 0, 0.035), q.at(0.078, 0, 0.07), q.at(0.07, 0, 0.1)], 0.021, 0.003, '#b9b09e', 7),
  )
  // Plates, like a machine cover.
  for (const x of [-0.11, 0.09]) {
    c.loft(
      [
        [x - 0.012, 0, 0.255, 0.126, 0.137],
        [x + 0.012, 0, 0.255, 0.13, 0.141],
      ],
      d,
      12,
    )
  }
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.014],
      [0.03, -0.05, 0.008],
      [0.034, -0.12, 0.009],
      [0.034, -0.14, 0.003],
    ],
    d,
  )
}

const hippo = (c: Clay) => {
  const q = quad(c, {
    hip: 0.13,
    len: 0.36,
    chest: [0.13, 0.13],
    waist: [0.15, 0.142],
    rump: [0.135, 0.132],
    coat: under('#8a6f74', '#c79a94', -0.35),
    leg: [0.052, 0.034],
    paw: 0.03,
    hoof: '#6a5458',
    neck: [0.1, 0.005],
    throat: [0.105, 0.088],
    skull: [0.085, 0.074, 0.07],
    snout: [0.085, 0.078, 0.056],
    muzzle: '#b48a88',
    nose: '',
    tip: 0.12,
    eye: 0.14,
  })
  q.ears(-0.06, 0.055, 0.05, 0.026, 0.016, 0.5, '#7a6065', '#d0a39c')
  q.face(() =>
    c.both((s) => {
      c.ball(...q.at(0.02, s * 0.048, 0.064), 0.05, 0.036, 0.04, '#8a6f74')
      c.fine(() =>
        c
          .ball(...q.at(0.165, s * 0.035, 0.022), 0.022, 0.018, 0.012, '#5a4246', 0, 0)
          .slab(...q.at(0.17, s * 0.05, -0.056), 0.014, 0.012, 0.01, 0.01, 0.018, '#f3ecd6'),
      )
    }),
  )
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.012],
      [0.02, -0.04, 0.009],
      [0.022, -0.07, 0.004],
    ],
    '#7a6065',
  )
}

const meerkat = (c: Clay) => {
  const q = quad(c, {
    hip: 0.055,
    len: 0.105,
    chest: [0.026, 0.028],
    waist: [0.027, 0.029],
    rump: [0.029, 0.031],
    coat: (a, up) => (up < -0.25 ? '#ecdcc0' : a < 0.6 && Math.sin(a * 60) > 0.4 ? '#8a6a48' : '#b8946a'),
    leg: [0.014, 0.0075],
    paw: 0.011,
    hoof: '#5a4433',
    neck: [0.03, 0.026],
    throat: [0.022, 0.019],
    skull: [0.026, 0.023, 0.022],
    snout: [0.022, 0.009, 0.009],
    face: (_a, up) => (up < -0.2 ? '#f0e4cc' : '#bd9a70'),
    nose: BLACK,
    tip: 0.2,
    eye: 0.01,
  })
  q.ears(-0.012, 0.021, 0.004, 0.01, 0.009, 1.2, '#4a382a')
  q.face(() =>
    c.both((s) =>
      c
        .ball(...q.at(0.013, s * 0.0165, 0.006), 0.018, 0.009, 0.015, '#4a382a', 0, 0)
        .fine(() => c.ball(...q.at(0.016, s * 0.02, 0.007), 0.0075, 0.005, 0.0075, BLACK, 0, 0)),
    ),
  )
  tail(
    c,
    q.tail,
    [
      [-0.004, 0, 0.008],
      [0.04, -0.014, 0.0065],
      [0.085, -0.024, 0.005],
      [0.115, -0.022, 0.002],
    ],
    (a) => (a > 0.75 ? '#3a2b20' : '#b08c62'),
  )
}

const ostrich = (c: Clay) => {
  const b = bird(c, {
    hip: 0.3,
    body: [0.13, 0.08, 0.085],
    up: 0.08,
    coat: '#26221f',
    leg: [0.0165, '#c99a86'],
    neck: [0.05, 0.3],
    throat: [0.032, 0.0165],
    collar: '#d3a894',
    bends: [
      [0.05, 0.05],
      [0.036, 0.16],
    ],
    skull: 0.026,
    face: '#cfa590',
    beak: [0.042, 0.015, '#b98a68'],
    wing: [0.17, 0.15, 0.1, '#26221f', '#26221f', '#f1ece2'],
    tail: [0.08, 0.06, '#efe9de'],
    eyes: '#17120e',
  })
  // Thighs, bare and proud of it.
  c.both((s) =>
    c.on(s > 0 ? 3 : 4, [0, 0.3, -0.8, s > 0 ? 0 : 0.5], () =>
      c.loft(
        [
          [0, s * 0.04, 0.34, 0.034, 0.05],
          [0.004, s * 0.036, 0.24, 0.024, 0.032],
          [0, s * 0.034, 0.16, 0.012, 0.014],
        ],
        '#cfa08c',
        7,
      ),
    ),
  )
  c.on(NECK, [b.nx, b.nz, 0, 0], () => c.ball(b.nx - 0.004, 0, b.nz + 0.012, 0.06, 0.07, 0.05, '#f1ece2'))
}

export const SAVANNA: Array<Kind> = [
  {
    id: 'elephant',
    biome: 'savanna',
    home: 'open',
    shape: elephant,
    coats: ['#ffffff', '#ece6de'],
    many: [3, 4],
    young: 1,
    walk: 0.22,
    run: 0.75,
    stride: 0.6,
    room: 10,
    line: true,
    eat: [0.42, 0.1],
    likes: { eat: 4, stand: 5, look: 2, wash: 2 },
    trips: [45, 90],
    card: {
      icon: 'paw-print',
      tone: 'steel',
      name: 'An elephant',
      sub: 'Never forgets a tool offset',
      lines: ['H12, 4.7731. Since 1998. Do not touch it.', 'My trunk is a coolant nozzle with opinions.'],
    },
  },
  {
    id: 'giraffe',
    biome: 'savanna',
    home: 'open',
    shape: giraffe,
    coats: ['#ffffff', '#efe2cc', '#e0cda8'],
    many: [2, 3],
    young: 1,
    walk: 0.26,
    run: 0.95,
    stride: 0.66,
    room: 10,
    eat: [-0.12, -0.3],
    likes: { eat: 5, stand: 3, look: 4 },
    trips: [40, 80],
    card: {
      icon: 'paw-print',
      tone: 'gold',
      name: 'A giraffe',
      sub: 'Length to diameter, 14 to 1',
      lines: ['Yes, I get chatter. In my neck. In the wind.', 'They said: use a shorter holder. I said: look at me.'],
    },
  },
  {
    id: 'lion',
    biome: 'savanna',
    home: 'open',
    shape: (c) => cat_(c, true),
    many: [1, 1],
    walk: 0.2,
    run: 1.3,
    stride: 0.38,
    room: 7,
    likes: { lie: 8, sit: 2, look: 2, sleep: 5, wash: 1 },
    trips: [60, 120],
    card: {
      icon: 'paw-print',
      tone: 'gold',
      name: 'The lion',
      sub: 'Sets the first article, then sleeps',
      lines: ['I supervise.', 'Twenty hours a day in standby. It is called utilization.'],
    },
  },
  {
    id: 'lioness',
    biome: 'savanna',
    home: 'open',
    shape: (c) => cat_(c, false),
    many: [2, 3],
    young: 1,
    walk: 0.21,
    run: 1.45,
    stride: 0.36,
    room: 7,
    likes: { lie: 6, sit: 3, look: 3, sleep: 2, hunt: 3, wash: 1 },
    trips: [35, 80],
    card: {
      icon: 'paw-print',
      tone: 'gold',
      name: 'A lioness',
      sub: 'Does the actual machining',
      lines: ['He has the mane. I have the cycle time.', 'Stalking is just a slow approach with a fast plunge.'],
    },
  },
  {
    id: 'zebra',
    biome: 'savanna',
    home: 'open',
    shape: zebra,
    many: [3, 5],
    young: 1,
    walk: 0.23,
    run: 1.7,
    stride: 0.44,
    room: 10,
    likes: { eat: 7, stand: 4, look: 3 },
    shy: 2.8,
    trips: [30, 70],
    card: {
      icon: 'horse',
      tone: 'white',
      name: 'A zebra',
      sub: 'Stepover, 50 percent',
      lines: [
        'Black with white passes, or white with black passes? Ask the CAM.',
        'I am a bar code. Nobody has ever managed to scan me.',
      ],
    },
  },
  {
    id: 'rhino',
    biome: 'savanna',
    home: 'open',
    shape: rhino,
    many: [1, 2],
    walk: 0.18,
    run: 1.1,
    stride: 0.38,
    room: 8,
    likes: { eat: 5, stand: 5, lie: 4 },
    trips: [40, 90],
    card: {
      icon: 'paw-print',
      tone: 'steel',
      name: 'A rhino',
      sub: 'Roughing only',
      lines: ['Finishing pass? Never heard of it.', 'Two horns: one for roughing, one for rest roughing.'],
    },
  },
  {
    id: 'hippo',
    biome: 'savanna',
    also: ['swamp'],
    wades: true,
    home: 'shore',
    shape: hippo,
    many: [2, 3],
    young: 1,
    walk: 0.13,
    run: 0.6,
    stride: 0.26,
    room: 5,
    likes: { lie: 6, stand: 3, look: 2 },
    trips: [45, 90],
    card: {
      icon: 'paw-print',
      tone: 'violet',
      name: 'A hippo',
      sub: 'Full flood, all day',
      lines: ['Coolant concentration: 8 percent. I taste it.', 'Do not call it a sump. It is a spa.'],
    },
  },
  {
    id: 'meerkat',
    biome: 'savanna',
    also: ['desert'],
    den: 'burrow',
    home: 'open',
    shape: meerkat,
    many: [3, 5],
    walk: 0.22,
    run: 0.9,
    stride: 0.1,
    how: 'hop',
    room: 2.8,
    apart: 1.7,
    likes: { tall: 8, eat: 3, look: 2, lie: 1 },
    shy: 2,
    trips: [18, 45],
    card: {
      icon: 'eyes',
      name: 'A meerkat',
      sub: 'Watching the cycle, all of us',
      lines: ['Lights-out machining? Not on my shift. I am looking at it.', 'We take turns. It is everybody’s turn.'],
    },
  },
  {
    id: 'ostrich',
    biome: 'savanna',
    home: 'open',
    shape: ostrich,
    many: [2, 3],
    walk: 0.27,
    run: 1.9,
    stride: 0.42,
    room: 9,
    likes: { eat: 5, look: 5, stand: 2 },
    shy: 2.6,
    trips: [22, 55],
    card: {
      icon: 'feather',
      tone: 'sky',
      name: 'An ostrich',
      sub: 'Head down, alarm acknowledged',
      lines: ['If I cannot see the crash, it was not my program.', 'Two inserts, no wings, full rapid.'],
    },
  },
]
