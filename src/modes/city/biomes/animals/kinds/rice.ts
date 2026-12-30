import { type Clay, FACE, TAIL, type V3, under } from '../clay'
import { bird, BLACK, blend, quad, tail, wave } from '../body'
import type { Kind } from '../kind'
import { hen } from './downtown'

/* The Rice Terraces: those who work the paddies, those who ride on them, and those who live off both. */

const buffalo = (c: Clay) => {
  const [hide, mud] = ['#45434a', '#6d5638']
  const q = quad(c, {
    hip: 0.2,
    len: 0.37,
    chest: [0.1, 0.124],
    waist: [0.112, 0.126],
    rump: [0.1, 0.114],
    back: [0.012, -0.004, 0.01],
    coat: (a, up) =>
      blend(mud, blend(hide, '#524f57', Math.sin(a * 9) * 0.4), (up + 0.52 + 0.09 * Math.sin(a * 23)) * 6),
    leg: [0.05, 0.0235],
    limbs: '#3d3b41',
    socks: mud,
    hoof: '#1a1716',
    neck: [0.115, 0.034],
    throat: [0.084, 0.056],
    skull: [0.066, 0.046, 0.05],
    snout: [0.078, 0.032, 0.031],
    face: '#413f46',
    muzzle: '#322f35',
    nose: '#17151a',
    tip: 0.52,
    eye: 0.13,
  })
  q.ears(-0.034, 0.044, 0.014, 0.072, 0.024, 1.72, '#3a383e', '#a08a86')
  q.face(() => {
    // Two boomerangs that never came back.
    c.both((s) => {
      const way: Array<V3> = [
        q.at(-0.022, s * 0.032, 0.036),
        q.at(-0.036, s * 0.094, 0.05),
        q.at(-0.08, s * 0.158, 0.05),
        q.at(-0.142, s * 0.186, 0.062),
        q.at(-0.2, s * 0.17, 0.09),
        q.at(-0.234, s * 0.136, 0.114),
      ]
      c.horn(way, 0.0225, 0.004, (a) => blend('#5a5550', '#23211f', a * 1.6), 7)
      c.fine(() => {
        for (let i = 0; i < 9; i++) {
          const t = 0.1 + i * 0.33
          const k = Math.floor(t)
          const [a, b] = [way[k]!, way[k + 1]!]
          const u = t - k
          const r = 0.0225 - t * 0.0037
          c.ball(
            a[0] + (b[0] - a[0]) * u,
            a[1] + (b[1] - a[1]) * u,
            a[2] + (b[2] - a[2]) * u,
            r * 2.16,
            r * 0.9,
            r * 2.16,
            '#6e6860',
            0,
            1,
          )
        }
      })
    })
    c.ball(...q.at(-0.012, 0, 0.038), 0.044, 0.07, 0.03, '#38363c', -0.4)
    c.fine(() => {
      c.both((s) => c.ball(...q.at(0.138, s * 0.014, -0.004), 0.007, 0.012, 0.009, '#0a090b', 0, 0))
      for (let i = 0; i < 9; i++) {
        c.rod(
          q.at(-0.01 + (i % 3) * 0.008, (i - 4) * 0.007, 0.05),
          q.at(0.026 + (i % 2) * 0.01, (i - 4) * 0.009, 0.05),
          0.0055,
          0.0008,
          '#5a4a3a',
          4,
        )
      }
    })
  })
  // The pale collar they all wear.
  q.neck(() => {
    const [a, b] = [c.bones.neck, c.bones.skull]
    for (const [t, w] of [
      [0.22, 0.011],
      [0.62, 0.008],
    ] as const) {
      const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      const r = 0.084 - t * 0.024
      c.horn(
        [-0.85, -0.45, 0, 0.45, 0.85].map((y): V3 => [
          x + 0.012 - Math.abs(y) * 0.02,
          y * r * 0.86,
          z - Math.sqrt(1 - y * y) * r * 1.0,
        ]),
        w,
        w,
        '#8b8684',
        5,
      )
    }
  })
  // A backbone one could hang a coat on, and hips to match.
  c.loft(
    [
      [-0.2, 0, 0.318, 0.014, 0.014],
      [-0.1, 0, 0.334, 0.018, 0.02],
      [0.04, 0, 0.338, 0.02, 0.02],
      [0.15, 0, 0.352, 0.026, 0.024],
      [0.22, 0, 0.335, 0.014, 0.014],
    ],
    '#4b4950',
    7,
  )
  c.both((s) => c.ball(-0.15, s * 0.058, 0.3, 0.09, 0.05, 0.05, hide, -0.3))
  tail(
    c,
    q.tail,
    [
      [-0.01, 0, 0.014],
      [0.024, -0.03, 0.009],
      [0.028, -0.13, 0.0075],
      [0.026, -0.175, 0.015],
      [0.022, -0.215, 0.003],
    ],
    (a) => (a > 0.66 ? '#1f1d20' : '#3d3b41'),
  )
}

const egret = (c: Clay) => {
  const w = '#fcfaf4'
  const b = bird(c, {
    hip: 0.1,
    body: [0.08, 0.033, 0.036],
    up: 0.5,
    coat: w,
    leg: [0.0055, '#4a4432'],
    neck: [0.038, 0.078],
    throat: [0.021, 0.0125],
    bends: [
      [0.034, 0.012],
      [0.042, 0.036],
      [0.026, 0.058],
    ],
    skull: 0.0175,
    face: '#f6dfb4',
    beak: [0.036, 0.0072, '#eab53a'],
    wing: [0.27, 0.105, 0.075, w, '#f6f4ec', '#eeece4'],
    tail: [0.034, 0.022, w],
    eyes: '#e8d040',
  })
  // Dressed for a wedding, standing in a swamp: plumes down the back and a buff cap.
  c.fine(() => {
    b.head(() => {
      for (let i = -1; i <= 1; i++) {
        c.rod(
          [b.hx - 0.004, i * 0.006, b.hz + 0.012],
          [b.hx - 0.042, i * 0.012, b.hz + 0.004],
          0.005,
          0.0008,
          '#efcf98',
          4,
        )
      }
    })
    const [x, z] = b.on(0.01, 0.034)
    for (let i = -2; i <= 2; i++) {
      c.rod(
        [x, i * 0.008, z],
        [x - 0.115, i * 0.013, z - 0.066],
        0.0055,
        0.0008,
        i % 2 !== 0 ? '#fffdf6' : '#f0d8ac',
        4,
      )
    }
    b.neck(() => c.rod([b.nx + 0.004, 0, b.nz - 0.012], [b.nx + 0.016, 0, b.nz - 0.05], 0.013, 0.001, '#f0d8ac', 5))
  })
}

/** Straight up like a bowling pin: they were never told that ducks lie down to swim. */
const runner = (c: Clay) => {
  const b = bird(c, {
    hip: 0.042,
    body: [0.08, 0.034, 0.036],
    up: 1.02,
    coat: (a, up) => (a > 0.62 ? '#f7f2e8' : up < -0.35 ? '#e8dcc6' : '#b08a62'),
    leg: [0.0054, '#e0822e'],
    neck: [0.028, 0.062],
    throat: [0.025, 0.0145],
    collar: (a) => (a > 0.8 ? '#a07a54' : '#f7f2e8'),
    bends: [[0.018, 0.032]],
    skull: 0.0195,
    face: '#9a744e',
    beak: [0.005, 0.006, '#d9a83a'],
    wing: [0.12, 0.06, 0.04, '#b08a62', '#f1e8d8', '#e4d8c2'],
    tail: [0.034, 0.017, '#8d6a48'],
  })
  b.head(() => {
    c.loft(
      [
        [b.hx + 0.018, 0, b.hz + 0.001, 0.0095, 0.0085],
        [b.hx + 0.038, 0, b.hz - 0.004, 0.0108, 0.0046],
        [b.hx + 0.049, 0, b.hz - 0.005, 0.0075, 0.002],
      ],
      '#dba83c',
      7,
    )
    c.fine(() => c.ball(b.hx + 0.049, 0, b.hz - 0.003, 0.004, 0.005, 0.003, '#6a4a1a', 0, 0))
  })
  c.fine(() => {
    const [x, z] = b.on(-0.07, 0.014)
    c.on(TAIL, [x, z, 0.6, -1], () =>
      c.horn(
        [
          [x - 0.02, 0, z - 0.012],
          [x - 0.044, 0, z + 0.002],
          [x - 0.036, 0, z + 0.018],
        ],
        0.0045,
        0.0015,
        '#6f5238',
        4,
      ),
    )
  })
}

/** Two shutters, a ramp and a sign. Rent is due in snails. */
const coop = (c: Clay) => {
  const [w, d, r] = ['#a07a4c', '#7c5c38', '#c2a35c']
  for (const x of [-0.17, 0.17]) {
    for (const y of [-0.14, 0.14]) {
      c.rod([x, y, 0], [x, y, 0.1], 0.014, 0.013, d, 5)
    }
  }
  c.slab(0, 0, 0.08, 0.42, 0.36, 0.42, 0.36, 0.024, d)
  c.slab(-0.01, 0, 0.104, 0.36, 0.3, 0.36, 0.3, 0.2, w)
  c.fine(() => {
    for (let i = 0; i < 5; i++) {
      c.both((s) => c.slab(-0.01, s * 0.151, 0.116 + i * 0.037, 0.364, 0.006, 0.364, 0.006, 0.005, d))
    }
  })
  // The door, open, and dark in there.
  c.slab(0.168, 0, 0.106, 0.012, 0.14, 0.012, 0.12, 0.16, '#1b130c')
    .slab(0.176, 0.088, 0.104, 0.016, 0.018, 0.016, 0.018, 0.176, d)
    .slab(0.176, -0.088, 0.104, 0.016, 0.018, 0.016, 0.018, 0.176, d)
    .slab(0.176, 0, 0.27, 0.018, 0.2, 0.018, 0.2, 0.018, d)
  // Thatch, thick, with a ridge.
  c.both((s) => {
    c.sheet(
      s > 0
        ? [
            [-0.25, 0, 0.44],
            [0.25, 0, 0.44],
            [0.27, 0.235, 0.268],
            [-0.27, 0.235, 0.268],
          ]
        : [
            [0.25, 0, 0.44],
            [-0.25, 0, 0.44],
            [-0.27, -0.235, 0.268],
            [0.27, -0.235, 0.268],
          ],
      r,
    ).sheet(
      s > 0
        ? [
            [-0.27, 0.235, 0.268],
            [0.27, 0.235, 0.268],
            [0.26, 0.215, 0.24],
            [-0.26, 0.215, 0.24],
          ]
        : [
            [0.27, -0.235, 0.268],
            [-0.27, -0.235, 0.268],
            [-0.26, -0.215, 0.24],
            [0.26, -0.215, 0.24],
          ],
      '#8a6f3a',
    )
    c.fine(() => {
      for (let i = 0; i < 16; i++) {
        c.rod(
          [-0.24 + i * 0.032, s * 0.012, 0.436],
          [-0.252 + i * 0.0336, s * 0.246, 0.262 - (i % 3) * 0.006],
          0.012,
          0.007,
          i % 2 !== 0 ? '#d2b56c' : '#b0914e',
          4,
        )
      }
    })
  })
  for (const x of [-0.2, 0.17]) {
    c.sheet(
      [
        [x, -0.16, 0.3],
        [x, 0.16, 0.3],
        [x, 0, 0.42],
      ],
      w,
    ).sheet(
      [
        [x, 0.16, 0.3],
        [x, -0.16, 0.3],
        [x, 0, 0.42],
      ],
      w,
    )
  }
  c.rod([-0.27, 0, 0.442], [0.27, 0, 0.442], 0.018, 0.018, '#8a6f3a', 6)
  // The ramp, with slats, at eighteen degrees.
  c.sheet(
    [
      [0.17, -0.055, 0.108],
      [0.44, -0.055, 0.008],
      [0.44, 0.055, 0.008],
      [0.17, 0.055, 0.108],
    ],
    w,
  ).fine(() => {
    for (let i = 0; i < 7; i++) {
      c.slab(0.2 + i * 0.036, 0, 0.099 - i * 0.0133, 0.01, 0.112, 0.01, 0.112, 0.006, d)
    }
  })
  c.bones = { fore: 0, hind: 0, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
}

const paddyfrog = (c: Clay) => {
  const [g, y] = ['#6a9a34', '#f0ecd0']
  c.loft(
    [
      [-0.05, 0, 0.026, 0.011, 0.008],
      [-0.03, 0, 0.034, 0.028, 0.021],
      [0.005, 0, 0.041, 0.033, 0.026],
      [0.034, 0, 0.042, 0.029, 0.021],
      [0.055, 0, 0.037, 0.015, 0.011],
    ],
    (a, up) => (up < -0.15 ? y : Math.sin(a * 37) + Math.sin(up * 9) > 1.25 ? '#3f5f22' : g),
    11,
  )
  // A racing stripe, and gold down either side.
  c.fine(() => {
    c.loft(
      [
        [-0.046, 0, 0.0345, 0.002, 0.0018],
        [-0.026, 0, 0.0556, 0.0045, 0.0022],
        [0.006, 0, 0.0668, 0.0045, 0.0022],
        [0.034, 0, 0.0628, 0.0038, 0.0022],
        [0.056, 0, 0.0475, 0.0014, 0.0014],
      ],
      '#d8e27a',
      5,
    )
    c.both((s) =>
      c.loft(
        [
          [-0.04, s * 0.014, 0.041, 0.0016, 0.0016],
          [-0.02, s * 0.0225, 0.054, 0.0036, 0.0028],
          [0.01, s * 0.0235, 0.0595, 0.0036, 0.0028],
          [0.03, s * 0.0215, 0.0575, 0.002, 0.0018],
        ],
        '#c8a850',
        5,
      ),
    )
  })
  c.both((s) => {
    c.on(s > 0 ? 3 : 4, [-0.03, 0.032, -0.5, 0], () => {
      c.ball(-0.028, s * 0.037, 0.024, 0.064, 0.021, 0.026, (a) => (Math.sin(a * 20) > 0.3 ? '#4a6e28' : g), 0.22).rod(
        [-0.054, s * 0.041, 0.013],
        [-0.01, s * 0.05, 0.006],
        0.0072,
        0.0052,
        '#5a862e',
        5,
      )
      c.fine(() => {
        for (const a of [-0.55, -0.15, 0.3]) {
          c.rod(
            [-0.012, s * 0.05, 0.005],
            [0.016 + Math.cos(a) * 0.008, s * (0.053 + a * 0.024), 0.003],
            0.0032,
            0.0016,
            '#5a862e',
            4,
          )
        }
      })
    })
    c.on(s > 0 ? 1 : 2, [0.032, 0.032, 0.5, 0.5], () => {
      c.rod([0.032, s * 0.024, 0.034], [0.042, s * 0.042, 0.006], 0.0072, 0.005, g, 5)
      c.fine(() => {
        for (const a of [-0.6, 0, 0.6]) {
          c.rod(
            [0.042, s * 0.042, 0.005],
            [0.043 + Math.cos(a) * 0.012, s * (0.042 + a * 0.012), 0.003],
            0.0028,
            0.0015,
            g,
            4,
          )
        }
      })
    })
    c.on(FACE, [0.02, 0.036, 0.034, 0.04], () =>
      c
        .ball(0.034, s * 0.0195, 0.061, 0.021, 0.0175, 0.02, g)
        .fine(() =>
          c
            .ball(0.0395, s * 0.0235, 0.064, 0.0135, 0.0105, 0.0135, '#e0b83a', 0, 1)
            .ball(0.0438, s * 0.0262, 0.0642, 0.0062, 0.005, 0.0085, BLACK, 0, 0),
        ),
    )
  })
  // The bubble it sings with.
  c.on(FACE, [0.02, 0.036, 0.034, 0.04], () => c.ball(0.043, 0, 0.0275, 0.028, 0.04, 0.026, '#f6f2dc', 0, 1))
  c.bones = {
    fore: 0.032,
    hind: -0.03,
    hip: 0.032,
    neck: [0.02, 0.036],
    skull: [0.034, 0.04],
    nose: [0.06, 0.038],
    belly: 0.012,
  }
}

/** Every scale on it is a chip somebody else missed. */
const carp = (c: Clay) => {
  const skin = (_a: number, up: number) =>
    blend('#e6d0a0', blend('#a8843e', '#5e4a22', (up - 0.35) * 1.8), (up + 0.55) * 2)
  wave(c, 0.032, 0.21, 0.05, () => {
    c.marked({ what: 'net', color: '#4a3a1c', fine: 64 }, () =>
      c.loft(
        [
          [0.082, 0, 0.006, 0.03, 0.036],
          [0.045, 0, 0.007, 0.036, 0.043],
          [-0.01, 0, 0.005, 0.035, 0.041],
          [-0.06, 0, 0.003, 0.023, 0.028],
          [-0.105, 0, 0.001, 0.01, 0.0155],
        ],
        skin,
        11,
      ),
    )
    c.loft(
      [
        [0.146, 0, -0.005, 0.0105, 0.0085],
        [0.132, 0, 0, 0.019, 0.019],
        [0.108, 0, 0.004, 0.0275, 0.03],
        [0.078, 0, 0.006, 0.0315, 0.0375],
      ],
      (_a, up) => blend('#d8bc86', '#6e5628', up + 0.5),
      11,
    )
    const f = '#8a5a30'
    c.loft(
      [
        [-0.1, 0, 0.001, 0.004, 0.014],
        [-0.135, 0, 0.006, 0.003, 0.034],
        [-0.172, 0, 0.007, 0.0015, 0.048],
      ],
      f,
      6,
    )
    c.loft(
      [
        [0.045, 0, 0.046, 0.003, 0.004],
        [0.028, 0, 0.066, 0.0025, 0.016],
        [-0.02, 0, 0.056, 0.002, 0.012],
        [-0.055, 0, 0.039, 0.0015, 0.004],
      ],
      f,
      5,
    )
    c.both((s) => {
      for (const [x, y, z, k] of [
        [0.075, 0.026, -0.014, 1],
        [0, 0.022, -0.028, 0.8],
      ] as const) {
        const p: Array<V3> = [
          [x, s * y, z],
          [x - 0.026 * k, s * (y + 0.044 * k), z - 0.012],
          [x - 0.052 * k, s * (y + 0.036 * k), z - 0.014],
          [x - 0.026, s * y, z - 0.004],
        ]
        c.sheet(p, f).sheet([...p].reverse(), f)
      }
      c.fine(() => {
        c.ball(0.117, s * 0.0235, 0.011, 0.0105, 0.006, 0.0105, '#e0b050', 0, 1).ball(
          0.1185,
          s * 0.0258,
          0.0115,
          0.0055,
          0.004,
          0.006,
          BLACK,
          0,
          0,
        )
        c.rod([0.142, s * 0.007, -0.01], [0.15, s * 0.018, -0.024], 0.0022, 0.0009, '#c89a5a', 3)
        c.horn(
          [
            [0.094, s * 0.029, 0.02],
            [0.088, s * 0.0315, 0.002],
            [0.095, s * 0.0275, -0.018],
          ],
          0.002,
          0.0012,
          '#5e4a22',
          4,
        )
      })
    })
  })
  c.bones = { fore: 0.05, hind: -0.05, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0.146, -0.005], belly: 0 }
}

const macaque = (c: Clay) => {
  const fur = under('#8a7658', '#cbb993', -0.4)
  const q = quad(c, {
    hip: 0.118,
    len: 0.135,
    chest: [0.043, 0.05],
    waist: [0.038, 0.043],
    rump: [0.042, 0.046],
    back: [0.006, 0, 0],
    coat: fur,
    mark: { what: 'hair', color: '#b8a27a', fine: 250 },
    all: true,
    leg: [0.026, 0.0135],
    limbs: '#857153',
    paw: 0.017,
    hoof: '#8a5a50',
    neck: [0.04, 0.036],
    throat: [0.041, 0.036],
    skull: [0.036, 0.04, 0.04],
    snout: [0.004, 0.019, 0.019],
    face: '#8d795a',
    nose: '',
    tip: 0.1,
    eye: 0.001,
    gait: 'amble',
  })
  c.marked(null, () => {
    q.ears(-0.004, 0.04, 0.002, 0.02, 0.013, 1.35, '#c87a6c')
    q.face(() => {
      const [skin, dark] = ['#b8564c', '#8e3f38']
      // Red in the face from birth: a heart of bare skin, two close eyes under one brow, and not much of a nose.
      c.ball(...q.at(0.0275, 0, -0.004), 0.044, 0.058, 0.062, skin, -0.1, c.far ? 0 : 2).ball(
        ...q.at(0.0475, 0, -0.018),
        0.03,
        0.034,
        0.028,
        '#c4665a',
        0,
        2,
      )
      c.both((s) =>
        c
          .ball(...q.at(0.0415, s * 0.0135, 0.0175), 0.02, 0.03, 0.0095, '#9a7f5a', -0.5, 1)
          .ball(...q.at(0.0478, s * 0.0118, 0.0065), 0.0085, 0.012, 0.0095, '#e2b060', 0, 1)
          .ball(...q.at(0.0511, s * 0.0115, 0.0065), 0.005, 0.0066, 0.0074, BLACK, 0, 0),
      )
      c.fine(() => {
        c.both((s) => {
          c.ball(...q.at(0.062, s * 0.004, -0.0125), 0.004, 0.004, 0.0034, '#4a1c18', 0, 0)
          for (let i = 0; i < 8; i++) {
            c.rod(
              q.at(0.008 - i * 0.002, s * 0.0335, 0.026 - i * 0.0082),
              q.at(-0.012 - i * 0.002, s * (0.05 + Math.sin(i * 0.45) * 0.012), 0.022 - i * 0.0104),
              0.0115,
              0.001,
              i % 2 !== 0 ? '#b5a07a' : '#948060',
              4,
            )
          }
        })
        c.horn(
          [q.at(0.0565, -0.0115, -0.023), q.at(0.062, 0, -0.021), q.at(0.0565, 0.0115, -0.023)],
          0.0014,
          0.0014,
          dark,
          4,
        )
      })
    })
    // The other end of it is the same color. Nobody mentions it.
    c.both((s) => c.ball(q.tail[0] - 0.008, s * 0.0125, q.tail[1] - 0.034, 0.018, 0.022, 0.026, '#c4685c', 0, 1))
    tail(
      c,
      q.tail,
      [
        [-0.006, 0, 0.0095],
        [0.018, 0.006, 0.0105],
        [0.036, -0.006, 0.0095],
        [0.046, -0.02, 0.003],
      ],
      '#857153',
    )
  })
}

const rooster = (c: Clay) => {
  const b = bird(c, {
    hip: 0.064,
    body: [0.068, 0.041, 0.045],
    up: 0.5,
    coat: (a, up) => (a > 0.5 && up < 0.35 ? '#17201e' : a < 0.3 ? '#1c2a26' : '#8a2c16'),
    leg: [0.0068, '#e0b040'],
    neck: [0.03, 0.062],
    throat: [0.037, 0.021],
    collar: (a) => blend('#c8721e', '#eda83a', a * 1.3),
    skull: 0.0205,
    face: '#d8842a',
    beak: [0.014, 0.0068, '#e8c86a'],
    wing: [0.14, 0.086, 0.056, '#a83a1a', '#7c2412', '#14332c'],
    tail: [0.026, 0.018, '#14201d'],
  })
  b.head(() => {
    // The comb is a saw with five teeth, 2 TPI.
    for (const [x, h, t] of [
      [-0.016, 0.018, 0.01],
      [-0.007, 0.03, 0.013],
      [0.004, 0.036, 0.014],
      [0.015, 0.032, 0.012],
      [0.024, 0.02, 0.009],
    ] as const) {
      c.loft(
        [
          [b.hx + x, 0, b.hz + 0.01, 0.0036, 0.007],
          [b.hx + x - 0.002, 0, b.hz + h, 0.003, t * 0.62],
          [b.hx + x - 0.005, 0, b.hz + h + 0.012, 0.001, 0.0018],
        ],
        '#d8221c',
        6,
      )
    }
    c.both((s) =>
      c
        .ball(b.hx + 0.021, s * 0.006, b.hz - 0.02, 0.012, 0.0065, 0.028, '#d8221c', 0, 1)
        .ball(b.hx + 0.013, s * 0.0165, b.hz + 0.002, 0.018, 0.006, 0.017, '#d83026', 0, 1),
    )
    c.fine(() =>
      c.both((s) =>
        c
          .ball(b.hx + 0.0135, s * 0.019, b.hz + 0.007, 0.007, 0.004, 0.007, '#f0a020', 0, 0)
          .ball(b.hx + 0.0145, s * 0.0208, b.hz + 0.007, 0.0036, 0.0025, 0.004, BLACK, 0, 0),
      ),
    )
  })
  // Hackles: a cape of gold wire.
  c.fine(() =>
    b.neck(() => {
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * 6.283
        const [y, z] = [Math.cos(a), Math.sin(a)]
        const [x0, z0] = [b.nx + (b.hx - b.nx) * 0.55, b.nz + (b.hz - b.nz) * 0.55]
        c.rod(
          [x0 + z * -0.01, y * 0.02, z0 + z * 0.012],
          [b.nx - 0.004 + z * -0.022 - Math.abs(y) * 0.006, y * 0.045, b.nz - 0.012 + z * 0.022],
          0.0085,
          0.001,
          i % 2 !== 0 ? '#e89a2c' : '#c06a1a',
          4,
        )
      }
    }),
  )
  const [x, z] = b.on(-0.056, 0.022)
  // The tail: sickles, black with a lot of green in it.
  c.on(TAIL, [x, z, 0.7, 0], () => {
    const n = c.far ? 3 : 9
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) - 0.5) * 2
      const k = 1 - Math.abs(u) * 0.28
      const col = i % 2 !== 0 ? '#1d5a48' : '#142e2a'
      const way: Array<V3> = [
        [x + 0.012, u * 0.01, z - 0.004],
        [x - 0.03 * k, u * 0.026, z + 0.066 * k],
        [x - 0.078 * k, u * 0.036, z + 0.098 * k],
        [x - 0.122 * k, u * 0.042, z + 0.08 * k],
        [x - 0.146 * k, u * 0.044, z + 0.03 * k],
      ]
      c.loft(
        way.map((p, j): [number, number, number, number, number] => [
          ...p,
          [0.004, 0.0044, 0.0042, 0.0034, 0.0008][j]!,
          [0.008, 0.0125, 0.0125, 0.009, 0.001][j]!,
        ]),
        col,
        6,
      )
    }
  })
}

/** Four wings, two engines, no landing fee. */
const dragonfly = (c: Clay) => {
  const [b, d] = ['#d8452a', '#7a2214']
  c.loft(
    [
      [0.03, 0, 0.028, 0.009, 0.0105],
      [0.016, 0, 0.03, 0.0125, 0.015],
      [-0.006, 0, 0.03, 0.0115, 0.013],
      [-0.018, 0, 0.0285, 0.006, 0.0065],
    ],
    '#a8502a',
    9,
  )
  c.on(TAIL, [-0.014, 0.0285, 0.25, -1], () =>
    c.loft(
      [
        [-0.014, 0, 0.0285, 0.0055, 0.006],
        [-0.034, 0, 0.0285, 0.0066, 0.0066],
        [-0.06, 0, 0.028, 0.0048, 0.0048],
        [-0.088, 0, 0.0275, 0.0044, 0.0044],
        [-0.114, 0, 0.027, 0.0056, 0.005],
        [-0.124, 0, 0.027, 0.0026, 0.0026],
      ],
      (a) => (Math.sin(a * 47) > 0.75 ? d : b),
      7,
    ),
  )
  c.on(FACE, [0.028, 0.029, 0.034, 0.029], () => {
    c.ball(0.037, 0, 0.0285, 0.014, 0.019, 0.016, '#c86a3a', 0, 1)
    c.both((s) =>
      c
        .ball(0.0395, s * 0.0085, 0.0325, 0.0155, 0.0135, 0.017, '#5a1c1a', 0, 1)
        .fine(() => c.ball(0.0425, s * 0.0115, 0.037, 0.004, 0.004, 0.004, '#f8c8b0', 0, 0)),
    )
  })
  c.both((s) => {
    for (const [x, o] of [
      [0.02, 0.2],
      [0.01, 0.0],
      [0, -0.3],
    ] as const) {
      c.fine(() =>
        c.horn(
          [
            [x, s * 0.008, 0.02],
            [x + o * 0.03 + 0.004, s * 0.02, 0.012],
            [x + o * 0.06 + 0.006, s * 0.017, 0.001],
          ],
          0.0016,
          0.0009,
          '#3a1610',
          3,
        ),
      )
    }
  })
  // Clear wings: as good as it gets without glass. A front edge, a panel, and the dark spot near the end.
  for (const [root, lag, wide] of [
    [0.017, 0, 0.0165],
    [0.002, 0.014, 0.0225],
  ] as const) {
    c.wings([root, 0.041 - lag * 0.1], 0.006, 0.112 - lag * 0.6, 0, () =>
      c.both((s) => {
        const p = (x: number, y: number, z = 0): V3 => [root + x, s * (0.006 + y), 0.041 - lag * 0.1 + z]
        const l = 0.112 - lag * 0.6
        // One narrow pane after another, each a little more or less blue, like something one can nearly see through.
        const front = (k: number) => 0.002 + 0.0035 * Math.sin(k * 3) - 0.004 * k ** 6
        const back = (k: number) =>
          -wide * (0.3 + 0.7 * Math.sin(Math.min(1, k * 1.5 + 0.1) * 1.57)) * (1 - 0.75 * k ** 7)
        const n = c.far ? 2 : 6
        for (let i = 0; i < n; i++) {
          const [a, b] = [i / n, (i + 1) / n]
          c.sheet(
            [p(front(a), l * a), p(front(b), l * b), p(back(b), l * b), p(back(a), l * a)],
            ['#a9bec8', '#bccdd4', '#9fb4c0'][i % 3]!,
          )
        }
        c.rod(p(front(0), 0), p(front(0.5), l * 0.5), 0.0013, 0.001, '#54403a', 3).rod(
          p(front(0.5), l * 0.5),
          p(front(1), l),
          0.001,
          0.0007,
          '#54403a',
          3,
        )
        c.fine(() =>
          c
            .rod(
              p(front(0.8) - 0.001, l * 0.8, 0.0006),
              p(front(0.89) - 0.001, l * 0.89, 0.0006),
              0.0016,
              0.0016,
              '#7a2c1e',
              4,
            )
            .rod(p(-0.003, 0, 0.0004), p(back(0.8) * 0.5, l * 0.86, 0.0004), 0.0007, 0.0004, '#6a5a56', 3),
        )
      }),
    )
  }
  c.bones = {
    fore: 0,
    hind: 0,
    hip: 0.018,
    neck: [0.028, 0.029],
    skull: [0.034, 0.029],
    nose: [0.048, 0.029],
    belly: 0.018,
  }
}

/** Where the ducks live. */
export const COOP: Kind = {
  id: 'coop',
  biome: 'rice',
  home: 'open',
  shape: coop,
  many: [1, 1],
  walk: 0,
  run: 0,
  stride: 1,
  how: 'still',
  room: 0,
  likes: {},
  card: {
    icon: 'tent',
    name: 'The duck shed',
    sub: 'Second shift parks here',
    lines: [
      'Out at sunrise, in at sunset. The only shop on the part that runs on time.',
      'Ramp angle 20 degrees. The ducks asked for 18. It is in engineering.',
    ],
  },
}
/** They come with the buffalo. */
export const EGRET: Kind = {
  id: 'egret',
  biome: 'rice',
  home: 'shore',
  shape: egret,
  many: [2, 3],
  walk: 0.13,
  run: 1.5,
  stride: 0.16,
  how: 'fly',
  wades: true,
  dry: true,
  room: 8,
  likes: { look: 5, stand: 4, wash: 2, hunt: 3 },
  habit: 'ride',
  card: {
    icon: 'feather',
    tone: 'sky',
    name: 'A cattle egret',
    sub: 'Rides on top of the workpiece',
    lines: [
      'I am a live center. The buffalo is the lathe.',
      'He stirs up the bugs, I inspect them. One hundred percent.',
      'The ride is free. So is the haircut.',
    ],
  },
}

export const RICE: Array<Kind> = [
  {
    id: 'buffalo',
    biome: 'rice',
    home: 'shore',
    dry: true,
    wades: true,
    shape: buffalo,
    coats: ['#ffffff', '#f2ece6', '#e2d8d2'],
    many: [2, 3],
    young: 1,
    walk: 0.13,
    run: 0.6,
    stride: 0.36,
    room: 7,
    likes: { eat: 5, lie: 5, stand: 4, look: 1 },
    trips: [40, 90],
    habit: 'wallow',
    pal: 'egret',
    card: {
      icon: 'cow',
      tone: 'steel',
      name: 'A water buffalo',
      sub: 'Flood coolant enthusiast',
      lines: [
        'One buffalopower. Rated continuous, in mud.',
        'I pull the plow. The plow is a single point tool. We are basically a shaper.',
        'The bird? I thought it was yours.',
      ],
    },
  },
  {
    id: 'runner',
    biome: 'rice',
    home: 'shore',
    dry: true,
    wades: true,
    shape: runner,
    coats: ['#ffffff', '#ffffff', '#e8d8c0', '#d8c8b8'],
    many: [5, 6],
    young: 0,
    walk: 0.2,
    run: 0.62,
    stride: 0.1,
    how: 'waddle',
    line: true,
    room: 8,
    apart: 1.9,
    likes: { eat: 7, look: 2, stand: 1, wash: 1, call: 1 },
    shy: 1.4,
    trips: [16, 36],
    den: 'coop',
    habit: 'coop',
    card: {
      icon: 'bird',
      tone: 'green',
      name: 'A runner duck',
      sub: 'Pest control, running in line',
      lines: [
        'Six of us, one path. That is a synchronized tool change.',
        'Let out at dawn. Four hundred snails before lunch. Cpk 1.67.',
        'We do not fly. We do not swim much. We commute.',
      ],
    },
  },
  {
    id: 'paddyfrog',
    biome: 'rice',
    home: 'shore',
    wades: true,
    dry: true,
    shape: paddyfrog,
    coats: ['#ffffff', '#e8d8a0', '#d8e8c8'],
    many: [3, 4],
    walk: 0.2,
    run: 0.9,
    stride: 0.15,
    how: 'hop',
    room: 4,
    apart: 6,
    awake: 'always',
    likes: { sit: 5, look: 4, call: 5, hunt: 1 },
    shy: 1.2,
    trips: [8, 22],
    habit: 'plop',
    card: {
      icon: 'paw-print',
      tone: 'green',
      name: 'A paddy frog',
      sub: 'Ribbit. Rivet',
      lines: [
        'We rehearse at night. Forty voices, one note, no chatter. Fine, some chatter.',
        'I hold position until something flies by. Then G0.',
        'Jump length 12 times diameter. No runout.',
      ],
    },
  },
  {
    id: 'carp',
    biome: 'rice',
    home: 'water',
    shape: carp,
    coats: ['#ffffff', '#ffffff', '#ffc890', '#d8d0c8'],
    many: [3, 4],
    walk: 0.11,
    run: 0.5,
    stride: 0.3,
    how: 'swim',
    room: 5,
    apart: 1.4,
    awake: 'always',
    likes: { stand: 3, look: 2, eat: 3 },
    trips: [10, 28],
    card: {
      icon: 'fish',
      tone: 'sky',
      name: 'A carp',
      sub: 'Scale: 1 to 1',
      lines: [
        'I eat what the ducks miss. It goes in the quarterly report.',
        'Scales are how you measure me. It is a fish joke. It is also a ruler joke.',
        'I live in four inches of water. High density storage.',
      ],
    },
  },
  {
    id: 'macaque',
    biome: 'rice',
    home: 'wood',
    shape: macaque,
    coats: ['#ffffff', '#ece0d4', '#d8ccc0'],
    many: [3, 4],
    young: 1,
    walk: 0.24,
    run: 1.3,
    stride: 0.22,
    room: 6,
    apart: 1.9,
    likes: { sit: 8, look: 3, eat: 3, play: 1, wash: 3 },
    shy: 1.4,
    trips: [16, 40],
    habit: 'climb',
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A macaque',
      sub: 'Borrowed a 10 mm. Never saw it again',
      lines: [
        'I climb the bamboo. It is hollow stock, very stiff for its weight.',
        'I wash my potatoes. You do not even deburr yours.',
        'You left the toolbox open. We consider that an invitation.',
      ],
    },
  },
  {
    id: 'rooster',
    biome: 'rice',
    home: 'open',
    shape: hen,
    first: rooster,
    coats: ['#ffffff', '#f0dcc8', '#c8a890'],
    many: [3, 4],
    walk: 0.14,
    run: 0.75,
    stride: 0.12,
    how: 'waddle',
    room: 4,
    apart: 2.2,
    likes: { eat: 7, look: 3, stand: 1, wash: 1, lie: 0.7 },
    shy: 1,
    trips: [14, 34],
    habit: 'crow',
    card: {
      icon: 'bird',
      tone: 'rose',
      name: 'A rooster',
      sub: 'Shift bell, analog',
      lines: [
        'Cycle start. CYCLE START. CYCLE STAAART.',
        'Five in the morning, plus or minus five hours.',
        'The comb is a 2 TPI blade. Do not test it.',
        'The ladies run the place. I do the announcements.',
      ],
    },
  },
  {
    id: 'dragonfly',
    biome: 'rice',
    also: ['swamp'],
    home: 'sky',
    shape: dragonfly,
    size: 0.72,
    coats: ['#ffffff', '#8ac0ff', '#b8e890'],
    many: [3, 4],
    walk: 0.3,
    run: 2.2,
    stride: 0.05,
    how: 'fly',
    room: 5,
    likes: { look: 5 },
    habit: 'hover',
    card: {
      icon: 'bug',
      tone: 'steel',
      name: 'A dragonfly',
      sub: 'Rapid. Dwell. Rapid',
      lines: [
        'G0. G4. G0. G4. I have two codes and I love them both.',
        'Four wings, independently driven. That is real 4-axis.',
        'Three hundred million years without a revision.',
      ],
    },
  },
]
