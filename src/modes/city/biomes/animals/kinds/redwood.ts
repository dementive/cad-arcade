import { type Clay, FACE, LEGS, STEEL, type V3, under } from '../clay'
import { biped, bird, BLACK, blend, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

/* The Redwoods: whoever fits between trunks as wide as a bus, and one who says it does not exist. */

const elk = (c: Clay, horns: boolean) => {
  const [tan, dark] = [horns ? '#8f7350' : '#84684a', '#3f2a1f']
  const q = quad(c, {
    hip: 0.29,
    len: 0.34,
    chest: [0.078, 0.108],
    waist: [0.074, 0.092],
    rump: [0.07, 0.09],
    back: [0.014, 0, 0],
    coat: (a, up) =>
      a < 0.17 && up > -0.5 ? '#ead9b8' : blend(blend('#5a3f2d', tan, (up + 0.62) * 2.4), dark, (a - 0.56) * 4.2),
    mark: { what: 'hair', color: horns ? '#a88a64' : '#9a7a58', fine: 190 },
    leg: [0.044, 0.0155],
    limbs: '#59402f',
    socks: '#4a3426',
    hoof: '#17120f',
    neck: [0.1, 0.13],
    throat: [horns ? 0.075 : 0.062, 0.044],
    skull: [0.055, 0.036, 0.042],
    snout: [0.074, 0.021, 0.024],
    face: '#5b4030',
    muzzle: '#4a3427',
    nose: BLACK,
    tip: 0.44,
    eye: 0.15,
  })
  q.ears(-0.03, 0.03, 0.022, 0.068, 0.022, 1.15, '#5e4534', '#c9b092')
  // The beard starts at the chin and ends at the brisket.
  c.marked({ what: 'hair', color: '#6f4e39', fine: 170 }, () =>
    q.neck(() => {
      const [a, b] = [c.bones.neck, c.bones.skull]
      const at = (t: number, d: number): V3 => [
        a[0] + (b[0] - a[0]) * t + d * 0.75,
        0,
        a[1] + (b[1] - a[1]) * t - d * 0.7,
      ]
      c.loft(
        [
          [...at(-0.25, 0.045), 0.034, 0.05],
          [...at(0.12, 0.05), 0.044, 0.052],
          [...at(0.5, 0.038), 0.036, 0.044],
          [...at(0.92, 0.016), 0.024, 0.028],
        ],
        dark,
        9,
      )
      c.fine(() => {
        for (let i = 0; i < 11; i++) {
          const t = -0.2 + i * 0.1
          const s = i % 2 !== 0 ? 1 : -1
          const [x, , z] = at(t, 0.075 - t * 0.02)
          c.rod(
            [x - 0.02, s * 0.014, z + 0.02],
            [x + 0.012 - t * 0.012, s * 0.016, z - 0.046 + t * 0.016],
            0.013,
            0.001,
            i % 3 !== 0 ? dark : '#3a261b',
            5,
          )
        }
      })
    }),
  )
  if (horns) {
    q.face(() =>
      c.both((s) => {
        // Six points a side, swept back over the shoulders.
        const way: Array<V3> = [
          q.at(-0.012, s * 0.017, 0.034),
          q.at(-0.04, s * 0.062, 0.074),
          q.at(-0.108, s * 0.112, 0.128),
          q.at(-0.2, s * 0.138, 0.176),
          q.at(-0.292, s * 0.122, 0.226),
          q.at(-0.348, s * 0.092, 0.274),
        ]
        c.horn(way, 0.0135, 0.004, (a) => (a > 0.8 ? '#e0cba4' : '#a68660'), 7)
        c.ball(...q.at(-0.012, s * 0.018, 0.034), 0.034, 0.034, 0.022, '#8a6c4c', -0.4, 0)
        for (const [i, t, l, y, h] of [
          [0, 0.35, 0.066, 0.06, 0.066],
          [0, 0.9, 0.042, 0.104, 0.12],
          [1, 0.75, -0.044, 0.16, 0.196],
          [2, 0.65, -0.142, 0.182, 0.266],
          [3, 0.6, -0.242, 0.16, 0.324],
        ] as const) {
          const [a, b] = [way[i]!, way[i + 1]!]
          const from: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
          const to = q.at(l, s * y, h)
          c.horn(
            [
              from,
              [(from[0] + to[0]) / 2 + 0.006, (from[1] + to[1]) / 2 + s * 0.008, (from[2] + to[2]) / 2 - 0.012],
              to,
            ],
            0.0095,
            0.002,
            (k) => (k > 0.6 ? '#eedfc0' : '#a68660'),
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
      [0.018, -0.012, 0.014],
      [0.03, -0.036, 0.005],
    ],
    '#dcc49a',
  )
}

const blackbear = (c: Clay) => {
  const fur = '#1f1a19'
  const q = quad(c, {
    hip: 0.155,
    len: 0.25,
    chest: [0.088, 0.098],
    waist: [0.095, 0.1],
    rump: [0.095, 0.102],
    back: [0.004, 0.006, 0.014],
    coat: fur,
    mark: { what: 'hair', color: '#554a43', fine: 210 },
    all: true,
    leg: [0.05, 0.032],
    limbs: '#241f1d',
    paw: 0.032,
    hoof: '#1a1615',
    neck: [0.082, 0.032],
    throat: [0.074, 0.056],
    skull: [0.056, 0.05, 0.049],
    snout: [0.05, 0.0205, 0.0205],
    face: '#28211f',
    muzzle: '#a9794c',
    nose: BLACK,
    tip: 0.26,
    eye: 0.15,
    gait: 'amble',
  })
  c.marked(null, () => {
    q.ears(-0.028, 0.036, 0.034, 0.036, 0.022, 0.55, '#231d1b', '#6a5648')
    q.face(() =>
      c.fine(() =>
        c.both((s) => {
          c.ball(...q.at(0.038, s * 0.024, 0.022), 0.018, 0.012, 0.01, '#8a6340', -0.3, 0)
          c.ball(...q.at(0.03, s * 0.04, 0.012), 0.012, 0.009, 0.012, '#1a0f08', 0, 1)
        }),
      ),
    )
    // Claws: five each, all resharpened daily.
    c.fine(() => {
      for (const [i, x] of [
        [1, 0.125],
        [2, 0.125],
      ] as const) {
        c.on(i, [x, 0.155, 0.8, i === 1 ? 0.12 : 0.62], () => {
          for (let k = -2; k <= 2; k++) {
            c.rod(
              [x + 0.044, (i === 1 ? 1 : -1) * 0.053 + k * 0.009, 0.016],
              [x + 0.064, (i === 1 ? 1 : -1) * 0.053 + k * 0.011, 0.004],
              0.0034,
              0.0008,
              '#5a5048',
              4,
            )
          }
        })
      }
    })
  })
  tail(
    c,
    q.tail,
    [
      [-0.01, -0.004, 0.018],
      [0.014, -0.012, 0.02],
      [0.028, -0.02, 0.005],
    ],
    '#241f1d',
  )
}

/** As long as somebody lying down, and in less of a hurry. */
const slug = (c: Clay) => {
  const [y, d] = ['#e6bd2c', '#b98a16']
  const skin = (_a: number, up: number) => blend('#c79a22', y, (up + 0.75) * 2)
  wave(
    c,
    0.0035,
    0.09,
    1,
    () => {
      c.marked({ what: 'patches', color: '#4a3a16', fine: 17 }, () =>
        c.loft(
          [
            [0.2, 0, 0.034, 0.02, 0.02],
            [0.17, 0, 0.041, 0.032, 0.033],
            [0.1, 0, 0.049, 0.042, 0.043],
            [0, 0, 0.053, 0.047, 0.049],
            [-0.1, 0, 0.049, 0.044, 0.048],
            [-0.19, 0, 0.038, 0.034, 0.038],
            [-0.26, 0, 0.024, 0.021, 0.024],
            [-0.315, 0, 0.011, 0.007, 0.009],
          ],
          skin,
          14,
        ),
      )
      // The mantle, with the hole it breathes through. It is on the right side of every one of them.
      c.marked({ what: 'patches', color: '#6a5218', fine: 13 }, () =>
        c.loft(
          [
            [0.172, 0, 0.056, 0.02, 0.02],
            [0.14, 0, 0.066, 0.036, 0.032],
            [0.08, 0, 0.071, 0.044, 0.037],
            [0.01, 0, 0.072, 0.043, 0.035],
            [-0.035, 0, 0.069, 0.026, 0.024],
          ],
          '#edc93e',
          12,
        ),
      )
      c.fine(() => {
        c.ball(0.03, -0.0435, 0.08, 0.022, 0.006, 0.014, '#6a5214', 0, 1).ball(
          0.03,
          -0.0458,
          0.08,
          0.012,
          0.004,
          0.007,
          '#1a1206',
          0,
          0,
        )
        // A keel down its back, and wrinkles.
        for (let i = 0; i < 9; i++) {
          c.both((s) => {
            const x = -0.05 - i * 0.026
            const r = 0.045 * (1 - (i / 9) ** 1.7 * 0.75)
            c.horn(
              [
                [x, s * r * 0.3, 0.053 + r * 0.98 - i * 0.0042],
                [x - 0.012, s * r * 0.8, 0.05 + r * 0.5 - i * 0.0036],
                [x - 0.02, s * r * 1.01, 0.03 - i * 0.002],
              ],
              0.0022,
              0.0012,
              d,
              4,
            )
          })
        }
      })
      // The sole: a skirt that touches the ground all round.
      c.loft(
        [
          [0.19, 0, 0.012, 0.02, 0.011],
          [0.12, 0, 0.012, 0.041, 0.012],
          [0, 0, 0.012, 0.051, 0.012],
          [-0.14, 0, 0.011, 0.045, 0.011],
          [-0.25, 0, 0.008, 0.025, 0.008],
          [-0.33, 0, 0.004, 0.006, 0.004],
        ],
        '#d8a830',
        14,
      )
    },
    true,
  )
  c.on(FACE, [0.17, 0.045, 0.19, 0.05], () => {
    c.ball(0.192, 0, 0.038, 0.062, 0.05, 0.05, y)
    c.both((s) => {
      c.horn(
        [
          [0.2, s * 0.013, 0.052],
          [0.224, s * 0.023, 0.088],
          [0.238, s * 0.031, 0.124],
        ],
        0.0075,
        0.0042,
        '#dcb53a',
        7,
      ).ball(0.239, s * 0.0315, 0.128, 0.013, 0.013, 0.013, '#c9a030', 0, 1)
      c.fine(() =>
        c.ball(0.2435, s * 0.033, 0.13, 0.0075, 0.0075, 0.0075, BLACK, 0, 1).horn(
          [
            [0.215, s * 0.011, 0.024],
            [0.236, s * 0.018, 0.02],
            [0.246, s * 0.021, 0.012],
          ],
          0.0045,
          0.003,
          '#dcb53a',
          5,
        ),
      )
    })
  })
  // What it leaves behind: a better surface finish than it found.
  c.fine(() =>
    c.lit(STEEL, () =>
      c.loft(
        [
          [-0.3, 0, 0.003, 0.026, 0.0012],
          [-0.42, 0.004, 0.0026, 0.029, 0.001],
          [-0.55, 0.012, 0.0024, 0.024, 0.0008],
          [-0.66, 0.018, 0.002, 0.006, 0.0005],
        ],
        '#c9cdbd',
        6,
      ),
    ),
  )
  c.bones = { fore: 0.14, hind: -0.16, hip: 0, neck: [0.17, 0.045], skull: [0.19, 0.05], nose: [0.22, 0.03], belly: 0 }
}

const spottedowl = (c: Clay) => {
  const [brown, pale] = ['#5a4030', '#e9dcc2']
  let b!: ReturnType<typeof bird>
  c.marked({ what: 'spots', color: '#d9c8a8', fine: 78 }, () => {
    b = bird(c, {
      hip: 0.03,
      body: [0.078, 0.05, 0.05],
      up: 1.2,
      coat: brown,
      leg: [0.006, '#c4b08c'],
      neck: [0.002, 0.034],
      throat: [0.05, 0.05],
      skull: 0.037,
      face: brown,
      beak: [0.001, 0.001, brown],
      wing: [0.33, 0.14, 0.1, '#6a4c38', '#553c2c', '#3d2a1f'],
      fingers: 6,
      tail: [0.05, 0.034, '#4e382a'],
      eyes: BLACK,
    })
  })
  c.fine(() => {
    for (let i = 0; i < 4; i++) {
      c.sheet(
        [-0.032 + i * 0.001, 0.032 - i * 0.001]
          .flatMap((y, k): Array<V3> => [
            [-0.052 - i * 0.004, y, 0.03 - i * 0.012 + k * 0.0001],
            [-0.054 - i * 0.004, y, 0.026 - i * 0.012],
          ])
          .sort((p, q) => p[1] - q[1])
          .map((_p, k, l) => l[[0, 1, 3, 2][k]!]!),
        pale,
      )
    }
  })
  b.head(() => {
    c.both((s) => {
      // A round face like two dishes, and eyes that are nearly black: the only owl here that has not had its coffee.
      for (const [r, x, col] of [
        [1, 0.021, '#a88a68'],
        [0.84, 0.0245, '#8a6c50'],
        [0.68, 0.0275, '#a98c6c'],
        [0.5, 0.03, '#8f7154'],
      ] as const) {
        c.ball(b.hx + x, s * 0.0185, b.hz + 0.005, 0.02, 0.046 * r, 0.054 * r, col, 0.05, 1)
      }
      c.ball(b.hx + 0.0365, s * 0.0168, b.hz + 0.009, 0.013, 0.02, 0.02, '#1c120c', 0, 1)
      c.fine(() =>
        c.ball(b.hx + 0.0426, s * 0.0138, b.hz + 0.014, 0.003, 0.005, 0.005, '#ffffff', 0, 0).horn(
          [
            [b.hx + 0.036, s * 0.004, b.hz + 0.026],
            [b.hx + 0.038, s * 0.008, b.hz + 0.004],
            [b.hx + 0.037, s * 0.017, b.hz - 0.013],
          ],
          0.0034,
          0.0016,
          pale,
          4,
        ),
      )
    })
    c.horn(
      [
        [b.hx + 0.037, 0, b.hz + 0.004],
        [b.hx + 0.051, 0, b.hz - 0.004],
        [b.hx + 0.049, 0, b.hz - 0.017],
      ],
      0.0072,
      0.001,
      '#d8c06a',
      6,
    )
  })
  // Bars across the belly, more or less level.
  c.fine(() => {
    for (let i = 0; i < 5; i++) {
      for (const s of [-1, 1]) {
        const [x, z] = b.on(0.045 - i * 0.021, -0.047 + Math.abs(i - 2) * 0.003)
        c.ball(x + 0.004, s * (0.012 + (i % 2) * 0.007), z, 0.007, 0.018, 0.007, pale, 0, 0)
      }
    }
  })
}

const chipmunk = (c: Clay) => {
  const q = quad(c, {
    hip: 0.036,
    len: 0.074,
    chest: [0.0215, 0.0235],
    waist: [0.0235, 0.026],
    rump: [0.026, 0.028],
    coat: under('#8c5a35', '#efe2cc', -0.3),
    leg: [0.0135, 0.0058],
    limbs: '#8f5f3a',
    paw: 0.0095,
    neck: [0.024, 0.02],
    throat: [0.0215, 0.02],
    skull: [0.0235, 0.021, 0.0205],
    snout: [0.0145, 0.008, 0.008],
    face: '#8d5a34',
    muzzle: '#d8b890',
    nose: '#3a2018',
    tip: 0.25,
    eye: 0.3,
    gait: 'hop',
  })
  q.ears(-0.009, 0.0135, 0.0135, 0.017, 0.0095, 0.45, '#7d5132', '#cfa888')
  // Five black lines and four white ones, parallel within a hair.
  c.fine(() => {
    for (const [y, col, w] of [
      [0, '#1e1512', 0.0034],
      [0.0068, '#a07048', 0.003],
      [0.0122, '#1e1512', 0.0028],
      [0.0164, '#f8eedc', 0.0032],
      [0.0202, '#1e1512', 0.0024],
    ] as const) {
      for (const s of y !== 0 ? [1, -1] : [1]) {
        const [x0, z0] = [0.036, 0.045]
        c.loft(
          [-0.05, -0.034, -0.01, 0.014, 0.036].map((x, i): [number, number, number, number, number] => {
            const r = [0.0265, 0.0285, 0.027, 0.025, 0.0225][i]!
            const u = Math.min(0.98, y / 0.0265)
            return [
              x + (x0 - 0.036),
              s * u * r * 0.97,
              z0 + Math.sqrt(1 - u * u) * r * [0.78, 1, 1, 0.98, 0.94][i]! - (i === 0 ? 0.004 : 0),
              w * (i % 4 !== 0 ? 1 : 0.4),
              0.0022,
            ]
          }),
          col,
          5,
        )
      }
    }
  })
  q.face(() =>
    c.both((s) => {
      // Both cheeks full. It has done the math on that.
      c.ball(...q.at(0.011, s * 0.0165, -0.0085), 0.025, 0.0185, 0.019, '#d9bb96')
      c.fine(() => {
        c.rod(q.at(-0.012, s * 0.0195, 0.0085), q.at(0.024, s * 0.0105, 0.004), 0.0022, 0.0014, '#fbf3e4', 4).rod(
          q.at(-0.01, s * 0.0208, 0.0035),
          q.at(0.024, s * 0.0125, 0.0005),
          0.0018,
          0.001,
          '#2a1a14',
          4,
        )
        c.ball(...q.at(0.0125, s * 0.0178, 0.0052), 0.0085, 0.006, 0.0085, BLACK, 0, 1)
      })
    }),
  )
  tail(
    c,
    q.tail,
    [
      [-0.006, 0, 0.006],
      [0.022, 0.012, 0.0105],
      [0.044, 0.034, 0.0125],
      [0.056, 0.062, 0.0115],
      [0.062, 0.086, 0.003],
    ],
    (a) => (Math.floor(a * 9) % 2 !== 0 ? '#5a3a24' : '#a57a4e'),
    7,
  )
}

/** Nine feet from tip to tip, and all of it for gliding. */
const condor = (c: Clay) => {
  const b = bird(c, {
    hip: 0.06,
    body: [0.155, 0.066, 0.066],
    up: 0.5,
    coat: '#1e1c20',
    leg: [0.0095, '#8a7f80'],
    neck: [0.05, 0.036],
    throat: [0.05, 0.03],
    collar: (a) => (a > 0.6 ? '#d9805a' : '#19171b'),
    skull: 0.0295,
    face: '#e0693f',
    beak: [0.026, 0.0125, '#e8dcc0'],
    wing: [0.72, 0.21, 0.16, '#26242a', '#17161a', '#0f0e12'],
    fingers: 8,
    lining: '#f6f4ee',
    tail: [0.13, 0.055, '#17161a'],
    eyes: '#7a1c14',
  })
  b.head(() => {
    c.ball(b.hx + 0.022, 0, b.hz + 0.004, 0.034, 0.034, 0.03, '#e8a070', 0, 1)
    c.horn(
      [
        [b.hx + 0.05, 0, b.hz + 0.004],
        [b.hx + 0.064, 0, b.hz - 0.004],
        [b.hx + 0.062, 0, b.hz - 0.018],
      ],
      0.0095,
      0.002,
      '#efe6cf',
      6,
    )
  })
  // The ruff: a boa, worn without irony.
  b.neck(() => {
    const n = c.far ? 5 : 14
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283
      const [y, z] = [Math.cos(a), Math.sin(a)]
      c.rod(
        [b.nx + 0.006, y * 0.03, b.nz + 0.004 + z * 0.026],
        [b.nx + 0.034 + z * -0.012, y * 0.055, b.nz + 0.022 + z * 0.046],
        0.014,
        0.001,
        i % 2 !== 0 ? '#0f0e12' : '#2c2a31',
        5,
      )
    }
  })
}

/** It stands where trunks are, and then it does not. */
const bigfoot = (c: Clay) => {
  const [fur, dark] = ['#33231a', '#231812']
  c.marked({ what: 'hair', color: '#5f4632', fine: 120 }, () => {
    biped(c, {
      hip: 0.27,
      legs: [0.066, 0.05, 0.066],
      stance: 0.066,
      body: [
        [0.215, 0.07, 0.088],
        [0.27, 0.098, 0.114],
        [0.35, 0.106, 0.12],
        [0.44, 0.108, 0.13],
        [0.52, 0.108, 0.145],
        [0.575, 0.094, 0.136],
        [0.615, 0.074, 0.1],
        [0.645, 0.05, 0.066],
      ],
      coat: under(fur, dark, -0.55),
      limbs: '#2e2018',
      feet: '#2a1d16',
    })
    // Arms down to the knees, swung from the shoulder. The film from 1967 got that right.
    c.both((s) =>
      c.on(LEGS, [0, 0.565, 0, s > 0 ? 0.5 : 0], () => {
        c.loft(
          [
            [0, s * 0.108, 0.6, 0.046, 0.05],
            [-0.002, s * 0.15, 0.565, 0.048, 0.054],
            [-0.004, s * 0.166, 0.48, 0.044, 0.048],
            [0.004, s * 0.17, 0.4, 0.036, 0.04],
            [0.018, s * 0.168, 0.31, 0.037, 0.04],
            [0.034, s * 0.164, 0.235, 0.026, 0.028],
          ],
          fur,
          9,
        )
        for (let i = 0; i < (c.far ? 0 : 12); i++) {
          const z = 0.52 - i * 0.023
          const a = i * 2.2
          c.rod(
            [Math.sin(a) * 0.03 + 0.004, s * (0.166 + Math.cos(a) * 0.026), z],
            [Math.sin(a) * 0.044 - 0.012, s * (0.168 + Math.cos(a) * 0.036), z - 0.068],
            0.02,
            0.001,
            i % 3 !== 0 ? fur : '#46321f',
            5,
          )
        }
      }),
    )
    // Hair that ends in points, where the light catches it.
    for (let i = 0; i < (c.far ? 0 : 44); i++) {
      const a = i * 2.4
      const z = 0.6 - (i / 44) * 0.38
      const [y, x] = [Math.cos(a), Math.sin(a)]
      const [w, d] = z > 0.5 ? [0.132, 0.098] : [0.116, 0.1]
      c.rod(
        [x * d * 0.9, y * w * 0.9, z],
        [x * (d + 0.014), y * (w + 0.012), z - 0.074],
        0.021,
        0.001,
        i % 3 !== 0 ? fur : '#432f20',
        5,
      )
    }
    c.both((s) => {
      for (let i = 0; i < (c.far ? 0 : 7); i++) {
        const a = i * 0.9 + 0.5
        c.on(s > 0 ? 3 : 4, [0, 0.27, 0.7, s > 0 ? 0 : 0.5], () =>
          c.rod(
            [Math.sin(a) * 0.045, s * (0.066 + Math.cos(a) * 0.045), 0.16 - i * 0.008],
            [Math.sin(a) * 0.056 - 0.006, s * (0.066 + Math.cos(a) * 0.054), 0.075 - i * 0.006],
            0.023,
            0.001,
            i % 2 !== 0 ? '#2e2018' : '#432f20',
            5,
          ),
        )
      }
    })
    c.on(FACE, [0.02, 0.62, 0.04, 0.655], () => {
      c.loft(
        [
          [0.024, 0, 0.605, 0.076, 0.066],
          [0.04, 0, 0.65, 0.073, 0.077],
          [0.036, 0, 0.7, 0.068, 0.07],
          [0.02, 0, 0.742, 0.048, 0.05],
          [0.008, 0, 0.764, 0.02, 0.022],
        ],
        fur,
        11,
      )
      c.both((s) => {
        for (let i = 0; i < (c.far ? 0 : 8); i++) {
          const a = i * 0.36 - 0.5
          c.rod(
            [0.026 - Math.sin(a) * 0.05, s * Math.cos(a) * 0.062, 0.7],
            [0.022 - Math.sin(a) * 0.075, s * Math.cos(a) * 0.092, 0.606 - (i % 3) * 0.012],
            0.022,
            0.001,
            i % 2 !== 0 ? '#46321f' : dark,
            5,
          )
        }
      })
    })
  })
  c.on(FACE, [0.02, 0.62, 0.04, 0.655], () => {
    c.ball(0.094, 0, 0.656, 0.05, 0.088, 0.096, '#6d5442', 0.05).ball(
      0.108,
      0,
      0.684,
      0.036,
      0.09,
      0.024,
      '#3b281c',
      -0.2,
    )
    c.ball(0.117, 0, 0.652, 0.03, 0.034, 0.028, '#7a5f4b', 0, 1)
    c.fine(() => {
      c.both((s) => {
        c.ball(0.1165, s * 0.0235, 0.67, 0.01, 0.0145, 0.0115, '#1a0f0a', 0, 1).ball(
          0.1212,
          s * 0.0215,
          0.673,
          0.003,
          0.004,
          0.004,
          '#fff4dc',
          0,
          0,
        )
        c.ball(0.1305, s * 0.008, 0.645, 0.006, 0.008, 0.006, '#2c1c14', 0, 0)
      })
      c.slab(0.115, 0, 0.622, 0.012, 0.042, 0.012, 0.044, 0.005, '#3a251a')
    })
  })
  c.bones = { ...c.bones, neck: [0.02, 0.62], skull: [0.04, 0.655], nose: [0.13, 0.65] }
}

export const REDWOOD: Array<Kind> = [
  {
    id: 'elk',
    biome: 'redwood',
    home: 'wood',
    shape: (c) => elk(c, false),
    first: (c) => elk(c, true),
    coats: ['#ffffff', '#f0e4d4', '#ddcfbf'],
    many: [3, 4],
    walk: 0.2,
    run: 1.5,
    stride: 0.44,
    room: 8,
    likes: { eat: 6, look: 3, lie: 3, stand: 3, call: 0.6 },
    shy: 2.2,
    trips: [30, 75],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'An elk',
      sub: 'Twelve points of contact',
      lines: [
        'I do fit between the trees. The rack is another matter. We call it a clearance check.',
        'Bugling is how I tell third shift the part is done.',
        'Six points a side. Matched within one squirrel.',
      ],
    },
  },
  {
    id: 'blackbear',
    biome: 'redwood',
    home: 'wood',
    shape: blackbear,
    coats: ['#ffffff', '#ffffff', '#e8b890'],
    many: [2, 3],
    young: 2,
    walk: 0.17,
    run: 1.1,
    stride: 0.29,
    room: 7,
    likes: { eat: 5, sit: 4, stand: 2, tall: 1, look: 2 },
    trips: [35, 80],
    habit: 'climb',
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A black bear',
      sub: 'Keeps two small ones on the Z axis',
      lines: [
        'They go up on their own. Getting them down is a tool change.',
        'I read the sign about the food. I read all of the signs about the food.',
        'Climbing test passed. Descent not covered by the warranty.',
      ],
    },
  },
  {
    id: 'slug',
    biome: 'redwood',
    home: 'wood',
    shape: slug,
    size: 1.25,
    many: [1, 1],
    walk: 0.018,
    run: 0.024,
    stride: 0.09,
    how: 'slither',
    glides: true,
    room: 6,
    awake: 'always',
    likes: { look: 3, stand: 2, eat: 1 },
    trips: [9, 25],
    card: {
      icon: 'orange-slice',
      tone: 'gold',
      name: 'A banana slug',
      sub: 'Feed rate: 0.4 inches a minute',
      lines: [
        'It is a finishing pass. You do not rush a finishing pass.',
        'Coolant through. Coolant under. Coolant behind.',
        'They passed me in 1987. I have not mentioned it.',
        'I left Tuesday.',
      ],
    },
  },
  {
    id: 'spottedowl',
    biome: 'redwood',
    home: 'tree',
    shape: spottedowl,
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
      name: 'A spotted owl',
      sub: 'Work holding',
      lines: [
        'They stopped a whole sawmill for me. I only asked them to keep it down.',
        'Spots are not defects. They are on the drawing.',
        'Whooo approved this feature?',
      ],
    },
  },
  {
    id: 'chipmunk',
    biome: 'redwood',
    home: 'wood',
    shape: chipmunk,
    many: [2, 3],
    walk: 0.34,
    run: 1.3,
    stride: 0.14,
    how: 'hop',
    room: 4,
    apart: 6,
    likes: { sit: 4, eat: 4, tall: 3, look: 2 },
    shy: 1.6,
    trips: [5, 13],
    card: {
      icon: 'acorn',
      tone: 'orange',
      name: 'A chipmunk',
      sub: 'Chip. Munk. It is right there in the name',
      lines: [
        'Chip evacuation is my whole career.',
        'Two cheeks, 0.4 cubic inches each. Twin chip conveyors.',
        'The stripes are parallel within a hair. My hair.',
      ],
    },
  },
  {
    id: 'condor',
    biome: 'redwood',
    home: 'sky',
    shape: condor,
    many: [1, 2],
    walk: 0.12,
    run: 2,
    stride: 0.1,
    how: 'fly',
    room: 14,
    likes: { look: 5, stand: 2, wash: 2 },
    card: {
      icon: 'bird',
      tone: 'gold',
      name: 'A condor',
      sub: 'Nine foot span, unsupported',
      lines: [
        'I flap about once an hour. The rest is preventive maintenance.',
        'Down to 22 of us once. Now that is a short production run.',
        'Yes, that is my face. It is easy to clean.',
      ],
    },
  },
  {
    id: 'bigfoot',
    biome: 'redwood',
    home: 'wood',
    shape: bigfoot,
    many: [1, 1],
    rare: 0.6,
    walk: 0.27,
    run: 1.1,
    stride: 0.54,
    room: 9,
    awake: 'always',
    likes: { stand: 3, look: 4 },
    shy: 5,
    habit: 'lurk',
    card: {
      icon: 'footprints',
      name: 'Nobody',
      sub: 'There is nothing between those trees',
      lines: [
        'You did not see me. The camera did not focus. It never does.',
        'Size 24, triple wide. I make my own shoes. On a lathe.',
        'I am a tolerance stack-up. Do not look into it.',
        'Please log this as a bear.',
      ],
    },
  },
]
