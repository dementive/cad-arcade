import { type Clay, FACE, NECK, STEEL, TAIL, type V3 } from '../clay'
import { legs, wave } from '../body'
import type { Kind } from '../kind'

/*
 * What crawls about under the machine. Chips, inserts and tooling, more or less alive.
 */
const [STEEL_, DARK, GOLD, TIN, BLUE] = ['#c8ccd2', '#5a6068', '#e2b04a', '#d8a63a', '#5a74b8']
const metal = (c: Clay, make: () => void) => c.lit(STEEL, make)
/** Two eyes on whatever it is. That is all it takes. */
const eyes = (c: Clay, x: number, y: number, z: number, r: number) =>
  c.both((s) =>
    c
      .ball(x, s * y, z, r * 2, r * 1.7, r * 2, '#fbfaf4')
      .ball(x + r * 0.75, s * y * 0.94, z, r * 0.95, r * 0.95, r * 1.05, '#101114', 0, 0),
  )

/** One long chip that never broke. */
const chipsnake = (c: Clay) => {
  const n = c.far ? 26 : 96
  const [r, turns, l] = [0.04, c.far ? 5 : 8, 0.62]
  metal(c, () =>
    wave(c, 0.03, 0.3, 0.2, () => {
      let was: [V3, V3] | null = null
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const a = t * turns * Math.PI * 2
        const q = r * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.7)))
        const x = 0.24 - t * l
        const p = (d: number): V3 => [x + d, Math.sin(a) * q, q + 0.004 + Math.cos(a) * q]
        const now: [V3, V3] = [p(0), p(0.03)]
        if (was) {
          const col = i % 7 < 2 ? BLUE : i % 11 < 3 ? GOLD : STEEL_
          c.sheet([was[0], was[1], now[1], now[0]], col).sheet([was[1], was[0], now[0], now[1]], DARK)
        }
        was = now
      }
    }),
  )
  c.on(FACE, [0.22, 0.05, 0.24, 0.056], () => {
    metal(c, () =>
      c.loft(
        [
          [0.22, 0, 0.05, 0.02, 0.02],
          [0.255, 0, 0.062, 0.03, 0.024],
          [0.3, 0, 0.056, 0.02, 0.015],
          [0.32, 0, 0.05, 0.008, 0.006],
        ],
        BLUE,
        6,
      ),
    )
    eyes(c, 0.272, 0.021, 0.078, 0.0095)
    c.fine(() =>
      c.sheet(
        [
          [0.318, 0, 0.049],
          [0.352, 0.01, 0.046],
          [0.342, 0, 0.047],
          [0.352, -0.01, 0.046],
        ],
        '#e23a2a',
      ),
    )
  })
  c.bones = { fore: 0.1, hind: -0.1, hip: 0, neck: [0.22, 0.05], skull: [0.24, 0.056], nose: [0.32, 0.05], belly: 0 }
}
/** A trigon insert, coated, with a screw for a belly button. */
const insertcrab = (c: Clay) => {
  const pts = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * 6.283 + 0.52
    const r = i % 2 !== 0 ? 0.052 : 0.068
    return [Math.cos(a) * r, Math.sin(a) * r]
  })
  metal(c, () => {
    pts.forEach(([x = 0, y = 0], i) => {
      const [u = 0, v = 0] = pts[(i + 1) % 6]!
      c.sheet(
        [
          [x * 0.9, y * 0.9, 0.046],
          [u * 0.9, v * 0.9, 0.046],
          [u, v, 0.078],
          [x, y, 0.078],
        ],
        TIN,
      )
      c.sheet(
        [
          [0, 0, 0.072],
          [x, y, 0.078],
          [u, v, 0.078],
        ],
        GOLD,
      )
      c.sheet(
        [
          [0, 0, 0.046],
          [u * 0.9, v * 0.9, 0.046],
          [x * 0.9, y * 0.9, 0.046],
        ],
        '#a87a28',
      )
    })
    c.loft(
      [
        [0, 0.0001, 0.07, 0.024, 0.024],
        [0, 0, 0.082, 0.022, 0.022],
      ],
      DARK,
      10,
    )
    c.fine(() => {
      for (let i = 0; i < 3; i++) {
        c.slab(0, 0, 0.083, 0.026, 0.006, 0.026, 0.006, 0.002, '#22262c').turn(
          c.corners - 24,
          [0, 0, 0],
          'z',
          i * 1.047,
        )
      }
    })
    for (const s of [1, -1] as const) {
      c.rod([0.045, s * 0.03, 0.06], [0.088, s * 0.058, 0.064], 0.008, 0.008, DARK, 5)
        .sheet(
          [
            [0.08, s * 0.048, 0.066],
            [0.13, s * 0.046, 0.066],
            [0.094, s * 0.078, 0.066],
          ],
          GOLD,
        )
        .sheet(
          [
            [0.13, s * 0.046, 0.066],
            [0.08, s * 0.048, 0.066],
            [0.094, s * 0.078, 0.066],
          ],
          TIN,
        )
    }
  })
  metal(c, () => legs(c, 3, 0.03, -0.034, 0.036, 0.1, 0.055, 0.022, 0.006, DARK, 0.5))
  c.rod([0.04, 0.016, 0.076], [0.048, 0.018, 0.104], 0.004, 0.004, DARK, 4).rod(
    [0.04, -0.016, 0.076],
    [0.048, -0.018, 0.104],
    0.004,
    0.004,
    DARK,
    4,
  )
  eyes(c, 0.049, 0.018, 0.11, 0.0105)
  c.bones = { fore: 0.03, hind: -0.03, hip: 0.055, neck: [0, 0.06], skull: [0, 0.06], nose: [0.09, 0.06], belly: 0.034 }
}
/** Every spine an end mill. It is worth more than the car. */
const millhog = (c: Clay) => {
  c.loft(
    [
      [-0.07, 0, 0.045, 0.02, 0.018],
      [-0.045, 0, 0.05, 0.042, 0.036],
      [0.005, 0, 0.052, 0.048, 0.042],
      [0.05, 0, 0.048, 0.036, 0.032],
      [0.08, 0, 0.042, 0.02, 0.018],
      [0.108, 0, 0.038, 0.008, 0.008],
    ],
    (a) => (a > 0.68 ? '#8a94a0' : '#3f454d'),
    9,
  )
  c.ball(0.112, 0, 0.041, 0.018, 0.018, 0.017, '#e23a2a', 0, 0)
  for (const [i, x, s, o] of [
    [1, 0.035, 1, 0.5],
    [2, 0.035, -1, 0],
    [3, -0.035, 1, 0],
    [4, -0.035, -1, 0.5],
  ] as const) {
    c.on(i, [x, 0.034, 0.2, o], () =>
      metal(c, () =>
        c.rod([x, s * 0.026, 0.034], [x, s * 0.03, 0.005], 0.0085, 0.007, STEEL_, 6).loft(
          [
            [x, s * 0.03, 0.009, 0.013, 0.013],
            [x, s * 0.03, 0.001, 0.013, 0.013],
          ],
          DARK,
          6,
        ),
      ),
    )
  }
  metal(c, () => {
    const rows = c.far ? 3 : 5
    for (let i = 0; i < rows; i++) {
      for (let k = 0; k < (c.far ? 3 : 6); k++) {
        const [u, v] = [(i / (rows - 1) - 0.5) * 2, ((k + (i % 2) * 0.5) / (c.far ? 2.5 : 5.5) - 0.5) * 2.3]
        const n: V3 = [-0.35 + u * -0.5, Math.sin(v) * 0.8, Math.cos(v) * 0.95]
        const a: V3 = [u * 0.05 - 0.012, Math.sin(v) * 0.038, 0.056 + Math.cos(v) * 0.032]
        const at = (t: number): V3 => [a[0] + n[0] * t, a[1] + n[1] * t, a[2] + n[2] * t]
        const col = [TIN, STEEL_, '#6a5aa8', STEEL_, '#c86a3a'][(i * 3 + k) % 5]!
        c.rod(at(0), at(0.03), 0.0062, 0.0062, STEEL_, 6).loft(
          [0.03, 0.038, 0.046, 0.054, 0.062].map((t, j) => {
            const q = at(t)
            return [...q, j % 2 !== 0 ? 0.0074 : 0.0056, j % 2 !== 0 ? 0.0056 : 0.0074] satisfies [
              number,
              number,
              number,
              number,
              number,
            ]
          }),
          col,
          6,
        )
      }
    }
  })
  c.fine(() => eyes(c, 0.078, 0.014, 0.058, 0.0085))
  c.bones = {
    fore: 0.035,
    hind: -0.035,
    hip: 0.034,
    neck: [0.05, 0.048],
    skull: [0.06, 0.046],
    nose: [0.112, 0.04],
    belly: 0.012,
  }
}
/** Lives in a collet. Rent is by the thousandth. */
const colletsnail = (c: Clay) => {
  wave(
    c,
    0.006,
    0.1,
    0.2,
    () =>
      c.loft(
        [
          [-0.09, 0, 0.007, 0.01, 0.005],
          [-0.05, 0, 0.012, 0.027, 0.011],
          [0.02, 0, 0.014, 0.03, 0.013],
          [0.065, 0, 0.018, 0.024, 0.015],
          [0.085, 0, 0.026, 0.014, 0.012],
        ],
        '#7f9a4a',
        8,
      ),
    true,
  )
  c.on(NECK, [0.06, 0.02, 0, 0], () => {
    c.horn(
      [
        [0.058, 0, 0.018],
        [0.085, 0, 0.04],
        [0.093, 0, 0.058],
      ],
      0.0185,
      0.015,
      '#8fa855',
      7,
    )
    c.both((s) => c.rod([0.092, s * 0.008, 0.064], [0.106, s * 0.02, 0.094], 0.0032, 0.0028, '#8fa855', 4))
    eyes(c, 0.107, 0.02, 0.1, 0.0078)
  })
  metal(c, () => {
    const at = (x: number, r: number): [number, number, number, number, number] => [x, 0, 0.068, r, r]
    c.loft(
      [at(0.05, 0.03), at(0.046, 0.046), at(0.034, 0.05), at(0.022, 0.042), at(0.016, 0.05), at(-0.06, 0.028)],
      STEEL_,
      14,
    )
    c.loft([at(0.052, 0.019), at(0.049, 0.0195)], '#15171b', 10)
    c.fine(() => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283
        const p = (x: number, r: number, d: number): V3 => [x, Math.cos(a + d) * r, 0.068 + Math.sin(a + d) * r]
        c.sheet(
          [p(0.0515, 0.02, -0.03), p(0.0485, 0.046, -0.03), p(0.0485, 0.046, 0.03), p(0.0515, 0.02, 0.03)],
          '#22262c',
        ).sheet(
          [p(0.0145, 0.0512, -0.03), p(-0.05, 0.0325, -0.05), p(-0.05, 0.0325, 0.05), p(0.0145, 0.0512, 0.03)],
          '#22262c',
        )
      }
    })
  })
  c.bones = { fore: 0.03, hind: -0.03, hip: 0, neck: [0.06, 0.02], skull: [0.08, 0.036], nose: [0.1, 0.05], belly: 0 }
}
/** Pecks. Full retract. Every time. */
const drillbird = (c: Clay) => {
  const b = '#2f6fb0'
  c.loft(
    [
      [-0.055, 0, 0.056, 0.014, 0.014],
      [-0.03, 0, 0.066, 0.034, 0.032],
      [0.012, 0, 0.08, 0.036, 0.036],
      [0.042, 0, 0.098, 0.022, 0.022],
    ],
    b,
    10,
  )
  c.both((s) =>
    c.on(s > 0 ? 3 : 4, [0, 0.042, -0.8, s > 0 ? 0 : 0.5], () =>
      metal(c, () =>
        c
          .rod([0, s * 0.014, 0.05], [0, s * 0.014, 0.004], 0.0045, 0.004, STEEL_, 5)
          .slab(0.008, s * 0.014, 0, 0.034, 0.016, 0.03, 0.013, 0.006, DARK),
      ),
    ),
  )
  const nk: [number, number] = [0.03, 0.094]
  c.on(NECK, [...nk, 0, 0], () =>
    metal(c, () =>
      c.horn(
        [
          [0.026, 0, 0.09],
          [0.042, 0, 0.115],
          [0.046, 0, 0.135],
        ],
        0.02,
        0.0165,
        STEEL_,
        8,
      ),
    ),
  )
  c.on(FACE, [...nk, 0.046, 0.135], () => {
    c.ball(0.052, 0, 0.148, 0.054, 0.046, 0.046, b)
    metal(c, () => {
      // Chuck, then drill, with flutes.
      c.loft(
        [
          [0.074, 0, 0.148, 0.016, 0.016],
          [0.092, 0, 0.147, 0.0175, 0.0175],
          [0.102, 0, 0.146, 0.01, 0.01],
        ],
        DARK,
        8,
      )
      const n = c.far ? 3 : 12
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < n; i++) {
          const p = (k: number, d: number): V3 => {
            const t = k / n
            const a = t * 11 + j * Math.PI + d
            const r = 0.0078 * (t > 0.92 ? 0.1 : 1)
            return [0.1 + t * 0.072, Math.cos(a) * r, 0.146 + Math.sin(a) * r]
          }
          c.sheet([p(i, 0), p(i + 1, 0), p(i + 1, 2.1), p(i, 2.1)], i % 2 !== 0 ? GOLD : TIN).sheet(
            [p(i, 2.1), p(i + 1, 2.1), p(i + 1, 0), p(i, 0)],
            DARK,
          )
        }
      }
    })
    eyes(c, 0.066, 0.018, 0.158, 0.009)
    c.sheet(
      [
        [0.05, 0.001, 0.168],
        [0.02, 0.001, 0.2],
        [0.034, 0.001, 0.164],
      ],
      '#e23a2a',
    ).sheet(
      [
        [0.034, -0.001, 0.164],
        [0.02, -0.001, 0.2],
        [0.05, -0.001, 0.168],
      ],
      '#e23a2a',
    )
  })
  metal(c, () =>
    c.wings([0.022, 0.092], 0.028, 0.15, 0.4, () =>
      c.both((s) => {
        for (const [o, w, col] of [
          [0, 0.055, STEEL_],
          [0.05, 0.05, '#a8b0ba'],
          [0.1, 0.04, STEEL_],
        ] as const) {
          c.sheet(
            [
              [0.02 - o * 0.1, s * (0.028 + o), 0.094],
              [0.014 - o * 0.1, s * (0.076 + o), 0.094],
              [-w + 0.006, s * (0.07 + o), 0.09],
              [-w, s * (0.028 + o), 0.09],
            ],
            col,
          ).sheet(
            [
              [-w, s * (0.028 + o), 0.09],
              [-w + 0.006, s * (0.07 + o), 0.09],
              [0.014 - o * 0.1, s * (0.076 + o), 0.094],
              [0.02 - o * 0.1, s * (0.028 + o), 0.094],
            ],
            DARK,
          )
        }
      }),
    ),
  )
  c.on(TAIL, [-0.05, 0.058, 1, 0], () =>
    metal(c, () => c.slab(-0.075, 0, 0.048, 0.06, 0.02, 0.06, 0.034, 0.004, STEEL_)),
  )
  c.bones = { fore: 0, hind: 0, hip: 0.042, neck: nk, skull: [0.046, 0.135], nose: [0.17, 0.146], belly: 0.034 }
}
/** A stork with a digital readout. Reads 0.0000 when it stands still. */
const caliper = (c: Clay) => {
  metal(c, () =>
    c.both((s) =>
      c.on(s > 0 ? 3 : 4, [0, 0.22, -0.7, s > 0 ? 0 : 0.5], () =>
        c
          .slab(0.0, s * 0.02, 0.012, 0.01, 0.006, 0.02, 0.008, 0.225, STEEL_, -0.004)
          .slab(0.016, s * 0.02, 0, 0.05, 0.018, 0.03, 0.012, 0.012, DARK),
      ),
    ),
  )
  metal(c, () => c.slab(-0.05, 0, 0.246, 0.36, 0.014, 0.36, 0.014, 0.034, STEEL_))
  c.slab(-0.03, 0, 0.226, 0.13, 0.05, 0.12, 0.046, 0.072, '#2c3038').lit(3, () =>
    c.both((s) => c.slab(-0.022, s * 0.0258, 0.254, 0.066, 0.002, 0.066, 0.002, 0.026, '#9be0a8')),
  )
  c.fine(() => {
    c.both((s) => {
      for (let i = 0; i < 5; i++) {
        c.slab(-0.046 + i * 0.012, s * 0.0272, 0.259, 0.006, 0.0012, 0.006, 0.0012, 0.016, '#17301d')
      }
    })
    for (const [x, col] of [
      [-0.075, '#e23a2a'],
      [-0.06, '#f2c01e'],
    ] as const) {
      c.both((s) => c.slab(x, s * 0.026, 0.236, 0.009, 0.004, 0.009, 0.004, 0.009, col))
    }
    for (let i = 0; i < 13; i++) {
      c.slab(-0.215 + i * 0.009, 0, 0.2805, 0.0016, 0.012, 0.0016, 0.012, i % 5 !== 0 ? 0.003 : 0.006, DARK)
    }
  })
  c.on(NECK, [0.11, 0.262, 0, 0], () =>
    metal(c, () => c.slab(0.118, 0, 0.25, 0.026, 0.014, 0.022, 0.014, 0.14, STEEL_, 0.02)),
  )
  c.on(FACE, [0.11, 0.262, 0.138, 0.39], () => {
    metal(c, () =>
      c
        .slab(0.146, 0, 0.375, 0.06, 0.022, 0.05, 0.022, 0.036, DARK)
        .loft(
          [
            [0.17, 0, 0.402, 0.008, 0.01],
            [0.25, 0, 0.396, 0.003, 0.003],
          ],
          STEEL_,
          5,
        )
        .loft(
          [
            [0.17, 0, 0.383, 0.008, 0.01],
            [0.25, 0, 0.389, 0.003, 0.003],
          ],
          STEEL_,
          5,
        ),
    )
    eyes(c, 0.152, 0.013, 0.412, 0.0125)
  })
  c.bones = { fore: 0, hind: 0, hip: 0.22, neck: [0.11, 0.262], skull: [0.138, 0.39], nose: [0.25, 0.392], belly: 0.2 }
}
/** A burr. Jumps at people's fingers. */
const burr = (c: Clay) => {
  metal(c, () => {
    c.ball(0, 0, 0.042, 0.062, 0.062, 0.058, '#9aa2ac')
    const n = c.far ? 10 : 26
    for (let i = 0; i < n; i++) {
      const z = 1 - (2 * (i + 0.5)) / n
      const r = Math.sqrt(1 - z * z)
      const a = i * 2.4
      const d: V3 = [Math.cos(a) * r, Math.sin(a) * r, z]
      if (d[2] < -0.6) {
        continue
      }
      c.rod(
        [d[0] * 0.026, d[1] * 0.026, 0.042 + d[2] * 0.026],
        [d[0] * 0.052, d[1] * 0.052, 0.042 + d[2] * 0.05],
        0.007,
        0.0008,
        i % 3 !== 0 ? STEEL_ : GOLD,
        4,
      )
    }
  })
  eyes(c, 0.028, 0.013, 0.052, 0.0115)
  c.both((s) =>
    c.on(s > 0 ? 3 : 4, [0, 0.02, 0, 0], () =>
      metal(c, () => c.rod([0, s * 0.012, 0.022], [0.004, s * 0.016, 0.003], 0.005, 0.005, DARK, 5)),
    ),
  )
  c.bones = { fore: 0, hind: 0, hip: 0.02, neck: [0, 0.04], skull: [0, 0.04], nose: [0.04, 0.04], belly: 0.012 }
}

export const SWARF: Array<Kind> = [
  {
    id: 'chipsnake',
    biome: 'swarf',
    home: 'open',
    shape: chipsnake,
    coats: ['#ffffff', '#e8d0a0'],
    many: [2, 3],
    walk: 0.12,
    run: 0.5,
    stride: 0.19,
    how: 'slither',
    room: 4,
    apart: 1.6,
    awake: 'always',
    likes: { stand: 5, look: 3, sleep: 2 },
    trips: [12, 30],
    card: {
      icon: 'spiral',
      tone: 'violet',
      name: 'A chip snake',
      sub: 'No chip breaker, no regrets',
      lines: [
        'They told me 304 stainless would never be stringy. Look at me.',
        'Do not pull. Everyone pulls. Everyone gets six stitches.',
      ],
    },
  },
  {
    id: 'insertcrab',
    biome: 'swarf',
    home: 'open',
    shape: insertcrab,
    coats: ['#ffffff', '#9aa0b0', '#e8b8a0'],
    many: [3, 5],
    walk: 0.15,
    run: 0.6,
    stride: 0.09,
    how: 'crawl',
    room: 3,
    apart: 1.8,
    awake: 'always',
    likes: { stand: 5, look: 2, eat: 2, call: 1 },
    shy: 1.2,
    trips: [7, 20],
    card: {
      icon: 'shrimp',
      tone: 'rose',
      name: 'An insert crab',
      sub: 'WNMG, six edges, all bite',
      lines: [
        'One corner is chipped. Turn me. No, not me. Fine, me.',
        'I came in a box of ten. There are nine more behind the coolant tank.',
      ],
    },
  },
  {
    id: 'millhog',
    biome: 'swarf',
    home: 'open',
    shape: millhog,
    many: [1, 2],
    young: 1,
    walk: 0.1,
    run: 0.35,
    stride: 0.08,
    how: 'waddle',
    room: 3.4,
    awake: 'always',
    likes: { eat: 5, look: 3, stand: 2, sleep: 2 },
    shy: 1,
    trips: [12, 32],
    card: {
      icon: 'paw-print',
      tone: 'orange',
      name: 'A mill hedgehog',
      sub: 'Carbide, assorted, unsorted',
      lines: [
        'Hug me. At 12,000 rpm.',
        'So this is where all the quarter-inch end mills went.',
        'Insured for more than the building.',
      ],
    },
  },
  {
    id: 'colletsnail',
    biome: 'swarf',
    home: 'open',
    shape: colletsnail,
    many: [2, 4],
    walk: 0.026,
    run: 0.04,
    stride: 0.05,
    how: 'slither',
    room: 1.6,
    apart: 1.8,
    awake: 'always',
    likes: { stand: 6, look: 1, eat: 2 },
    trips: [8, 22],
    card: {
      icon: 'spiral',
      tone: 'green',
      name: 'A collet snail',
      sub: 'ER32. Runout: two tenths. Speed: none',
      lines: ['Everything I own, I grip.', 'Tighten the nut on the bench, not on me.'],
    },
  },
  {
    id: 'drillbird',
    biome: 'swarf',
    home: 'open',
    shape: drillbird,
    many: [2, 4],
    walk: 0.12,
    run: 1.2,
    stride: 0.06,
    how: 'fly',
    room: 6,
    awake: 'always',
    likes: { eat: 6, look: 4, stand: 1 },
    shy: 1.2,
    trips: [10, 28],
    card: {
      icon: 'bird',
      tone: 'sky',
      name: 'A drill bird',
      sub: 'G83, full retract',
      lines: [
        'Peck. Peck. Peck. Peck. Do you smell something?',
        '118 degrees. The split-point birds think they are better than us.',
      ],
    },
  },
  {
    id: 'caliper',
    biome: 'swarf',
    home: 'open',
    shape: caliper,
    many: [1, 2],
    walk: 0.17,
    run: 0.8,
    stride: 0.27,
    room: 6,
    awake: 'always',
    likes: { look: 5, eat: 4, stand: 3 },
    trips: [15, 38],
    card: {
      icon: 'ruler',
      name: 'A caliper stork',
      sub: 'Resolution 0.0005, confidence 0.0500',
      lines: ['Zero me first. ZERO ME FIRST.', 'My battery is always dead. That is how you know I am genuine.'],
    },
  },
  {
    id: 'burr',
    biome: 'swarf',
    home: 'open',
    shape: burr,
    many: [3, 4],
    walk: 0.22,
    run: 0.7,
    stride: 0.11,
    how: 'hop',
    room: 2.4,
    apart: 1.6,
    awake: 'always',
    likes: { stand: 4, look: 3, play: 3 },
    shy: 0.8,
    trips: [4, 14],
    card: {
      icon: 'asterisk',
      name: 'A burr',
      sub: 'Break all sharp edges? You break them',
      lines: ['Hee hee. Fingers.', '“Deburr by hand,” the drawing said. Good luck.'],
    },
  },
]
