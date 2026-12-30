/* The animals of the glow biome: a model and the habits of each kind. */
import { type Clay, FACE, LEGS, type V3 } from '../clay'
import { BLACK, quad, tail, wave } from '../body'
import type { Kind } from '../kind'

const bat = (c: Clay) => {
  const [f, w] = ['#3a2c3e', '#241a2a']
  c.loft(
    [
      [-0.05, 0, 0.02, 0.012, 0.012],
      [-0.02, 0, 0.024, 0.024, 0.022],
      [0.02, 0, 0.026, 0.026, 0.024],
      [0.04, 0, 0.028, 0.016, 0.016],
    ],
    f,
    8,
  )
  c.on(FACE, [0.035, 0.028, 0.04, 0.03], () => {
    c.ball(0.058, 0, 0.032, 0.044, 0.038, 0.036, f).ball(0.078, 0, 0.028, 0.012, 0.018, 0.012, '#6a4a56', 0, 0)
    c.both((s) => {
      c.sheet(
        [
          [0.05, s * 0.006, 0.046],
          [0.056, s * 0.03, 0.04],
          [0.044, s * 0.026, 0.09],
        ],
        '#5a4258',
      ).sheet(
        [
          [0.056, s * 0.03, 0.04],
          [0.05, s * 0.006, 0.046],
          [0.044, s * 0.026, 0.09],
        ],
        '#7a5a68',
      )
      c.lit(1.2, () => c.ball(0.074, s * 0.012, 0.038, 0.008, 0.008, 0.008, '#ffd24a', 0, 0))
    })
  })
  c.wings([0.02, 0.028], 0.014, 0.24, 0, () =>
    c.both((s) => {
      const p = (l: Array<[number, number]>) => l.map(([x, y]): V3 => [x, s * (0.014 + y), 0.03])
      c.sheet(
        p([
          [0.035, 0],
          [0.055, 0.07],
          [-0.035, 0.085],
          [-0.04, 0],
        ]),
        w,
      )
        .sheet(
          p([
            [0.055, 0.07],
            [0.06, 0.13],
            [-0.045, 0.145],
            [-0.035, 0.085],
          ]),
          '#2b2032',
        )
        .sheet(
          p([
            [0.06, 0.13],
            [0.0, 0.24],
            [-0.045, 0.145],
          ]),
          w,
        )
      c.rod([0.036, s * 0.014, 0.032], [0.056, s * 0.084, 0.032], 0.005, 0.004, f, 4)
        .rod([0.056, s * 0.084, 0.032], [0.06, s * 0.144, 0.032], 0.004, 0.003, f, 4)
        .rod([0.06, s * 0.144, 0.032], [0, s * 0.254, 0.032], 0.003, 0.001, f, 4)
    }),
  )
  c.bones = { fore: 0, hind: 0, hip: 0, neck: [0.035, 0.028], skull: [0.04, 0.03], nose: [0.085, 0.028], belly: 0 }
}
const glowworm = (c: Clay) => {
  wave(
    c,
    0.012,
    0.09,
    0.2,
    () => {
      for (let i = 0; i < 8; i++) {
        c.lit(i > 4 ? 2.15 : 0, () =>
          c.ball(
            0.05 - i * 0.017,
            0,
            0.018,
            0.026,
            0.03 - Math.abs(i - 3) * 0.0022,
            0.028 - Math.abs(i - 3) * 0.002,
            i > 4 ? '#4be01e' : i % 2 !== 0 ? '#6a5a3a' : '#54462c',
            0,
            1,
          ),
        )
      }
    },
    true,
  )
  legs6(c)
  c.on(FACE, [0.055, 0.018, 0.06, 0.018], () =>
    c
      .ball(0.068, 0, 0.018, 0.024, 0.024, 0.022, '#3a2e1e')
      .both((s) =>
        c
          .fine(() => c.rod([0.076, s * 0.005, 0.024], [0.09, s * 0.014, 0.034], 0.002, 0.001, '#3a2e1e', 3))
          .ball(0.076, s * 0.007, 0.022, 0.006, 0.006, 0.006, BLACK, 0, 0),
      ),
  )
  c.bones = {
    fore: 0.04,
    hind: -0.04,
    hip: 0.014,
    neck: [0.055, 0.018],
    skull: [0.06, 0.018],
    nose: [0.08, 0.016],
    belly: 0.004,
  }
}
const legs6 = (c: Clay) =>
  c.fine(() => {
    for (let i = 0; i < 3; i++) {
      c.both((s) =>
        c.on(LEGS, [0.045 - i * 0.017, 0.014, 0.2, (i * 0.5 + (s > 0 ? 0 : 0.5)) % 1], () =>
          c.rod([0.045 - i * 0.017, s * 0.01, 0.014], [0.045 - i * 0.017, s * 0.024, 0], 0.0028, 0.0015, '#3a2e1e', 4),
        ),
      )
    }
  })
const mole = (c: Clay) => {
  const q = quad(c, {
    hip: 0.024,
    len: 0.07,
    chest: [0.036, 0.034],
    waist: [0.04, 0.038],
    rump: [0.036, 0.035],
    coat: '#3a3640',
    leg: [0.012, 0.007],
    limbs: '#e0a8a0',
    neck: [0.018, 0.002],
    throat: [0.034, 0.03],
    skull: [0.026, 0.024, 0.023],
    snout: [0.026, 0.0085, 0.0085],
    face: '#443f4b',
    nose: '#f0a8a0',
    tip: 0.1,
    eye: 0.0001,
  })
  // Shovels, a hard hat and a lamp.
  c.both((s) =>
    c.on(s > 0 ? 1 : 2, [0.035, 0.024, 0, s > 0 ? 0 : 0.5], () => {
      c.ball(0.05, s * 0.044, 0.014, 0.038, 0.02, 0.034, '#e8b0a6', 0.3, 1)
      c.fine(() => {
        for (const h of [-0.009, 0, 0.009]) {
          c.rod([0.062, s * 0.046, 0.016 + h], [0.08, s * 0.05, 0.014 + h * 1.5], 0.0035, 0.001, '#f7e8dc', 4)
        }
      })
    }),
  )
  q.face(() => {
    c.loft(
      [
        [...q.at(-0.002, 0, 0.012), 0.03, 0.032],
        [...q.at(-0.005, 0, 0.028), 0.022, 0.024],
        [...q.at(-0.006, 0, 0.034), 0.008, 0.009],
      ],
      '#f2c01e',
      9,
    )
    c.lit(4, () => c.ball(...q.at(0.024, 0, 0.024), 0.011, 0.015, 0.015, '#fff2c0', 0, 1))
  })
  tail(
    c,
    q.tail,
    [
      [-0.004, 0, 0.006],
      [0.02, 0.004, 0.004],
      [0.03, 0.008, 0.002],
    ],
    '#e0a8a0',
    5,
  )
}
const olm = (c: Clay) => {
  const w = '#f7d8d0'
  c.lit(0.5, () => {
    wave(c, 0.04, 0.3, 0.06, () => {
      c.loft(
        [
          [0.09, 0, 0, 0.02, 0.016],
          [0.04, 0, 0, 0.024, 0.021],
          [-0.04, 0, 0, 0.022, 0.02],
          [-0.12, 0, 0, 0.012, 0.016],
          [-0.21, 0, 0, 0.002, 0.004],
        ],
        w,
        8,
      )
      c.loft(
        [
          [-0.02, 0, 0.02, 0.002, 0.004],
          [-0.1, 0, 0.02, 0.002, 0.018],
          [-0.21, 0, 0.004, 0.001, 0.004],
        ],
        '#f4c0b8',
        5,
      )
      c.both((s) => {
        for (const x of [0.045, -0.06]) {
          c.horn(
            [
              [x, s * 0.018, -0.008],
              [x - 0.008, s * 0.038, -0.02],
              [x + 0.006, s * 0.046, -0.026],
            ],
            0.0065,
            0.003,
            w,
            5,
          )
        }
      })
    })
    c.on(FACE, [0.085, 0, 0.09, 0], () => {
      c.loft(
        [
          [0.08, 0, 0, 0.021, 0.017],
          [0.115, 0, 0.003, 0.034, 0.02],
          [0.15, 0, 0, 0.026, 0.014],
          [0.165, 0, 0, 0.012, 0.008],
        ],
        w,
        9,
      )
      c.both((s) => {
        for (const [a, l] of [
          [0.5, 0.05],
          [0.1, 0.056],
          [-0.35, 0.046],
        ] as const) {
          const e: V3 = [0.09 - l * 0.55, s * (0.028 + l * 0.75), 0.01 + a * l]
          c.horn(
            [[0.096, s * 0.028, 0.006], [(0.096 + e[0]) / 2, s * (0.03 + l * 0.35), 0.01 + a * l * 0.9], e],
            0.0065,
            0.002,
            '#ff7a8a',
            5,
          ).fine(() => c.ball(...e, 0.018, 0.012, 0.014, '#ff9aa6', 0, 0))
        }
        c.fine(() => c.ball(0.136, s * 0.021, 0.013, 0.007, 0.007, 0.007, BLACK, 0, 0))
      })
    })
  })
  c.bones = { fore: 0.05, hind: -0.05, hip: 0, neck: [0.085, 0], skull: [0.09, 0], nose: [0.165, 0], belly: 0 }
}
/** A lantern that decided to leave. */
const jelly = (c: Clay) => {
  c.lit(2.12, () => {
    c.loft(
      [
        [0, 0.0001, 0.092, 0.012, 0.012],
        [0, 0, 0.084, 0.042, 0.042],
        [0, 0, 0.062, 0.062, 0.062],
        [0, 0, 0.042, 0.066, 0.066],
        [0, 0, 0.034, 0.052, 0.052],
      ],
      (a) => (a < 0.35 ? '#8adcf0' : a < 0.8 ? '#2fa8dc' : '#7a4ae0'),
      12,
    )
    c.ball(0, 0, 0.044, 0.05, 0.05, 0.03, '#e84ab8')
  })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28
    const [x, y] = [Math.cos(a) * 0.042, Math.sin(a) * 0.042]
    c.lit(2.1, () => {
      const flow = c.flow
      c.flow = (_x, _y, z) => [0, 0, 0.018 * Math.max(0.02, (0.04 - z) * 8), i + z * 26]
      c.horn(
        [
          [x, y, 0.036],
          [x * 1.1, y * 1.1, -0.02],
          [x * 0.9, y * 0.9, -0.07],
          [x, y, -0.13],
        ],
        0.005,
        0.0015,
        i % 2 !== 0 ? '#4ab8e0' : '#9060e0',
        4,
      )
      c.flow = flow
    })
  }
  c.bones = { fore: 0, hind: 0, hip: 0, neck: [0, 0], skull: [0, 0], nose: [0, 0], belly: 0 }
}

export const GLOW: Array<Kind> = [
  {
    id: 'bat',
    biome: 'glow',
    also: ['downtown', 'autumn', 'swamp'],
    den: 'crown',
    home: 'sky',
    shape: bat,
    many: [3, 5],
    walk: 0.1,
    run: 1.5,
    stride: 0.1,
    how: 'fly',
    room: 7,
    awake: 'night',
    likes: { sleep: 1 },
    card: {
      icon: 'bird',
      tone: 'violet',
      name: 'A bat',
      sub: 'Touch probe, minus the touch',
      lines: [
        'Ping. Wall. Ping. Moth. Ping. Your G54 is off by two thou.',
        'I hang upside down so the chips fall out.',
      ],
    },
  },
  {
    id: 'glowworm',
    biome: 'glow',
    home: 'open',
    shape: glowworm,
    many: [3, 5],
    size: 1.2,
    walk: 0.028,
    run: 0.06,
    stride: 0.05,
    how: 'crawl',
    room: 2,
    apart: 2.2,
    awake: 'always',
    likes: { stand: 6, look: 1 },
    trips: [8, 24],
    card: {
      icon: 'sparkle',
      tone: 'violet',
      name: 'A glowworm',
      sub: 'Status LED: ready',
      lines: ['Green: running. Blinking: also running, but with feeling.', 'Battery included. Battery is dinner.'],
    },
  },
  {
    id: 'mole',
    biome: 'glow',
    also: ['downtown'],
    den: 'burrow',
    home: 'open',
    shape: mole,
    many: [2, 3],
    size: 1.15,
    walk: 0.09,
    run: 0.35,
    stride: 0.07,
    how: 'waddle',
    room: 2.6,
    apart: 2,
    awake: 'always',
    likes: { eat: 5, look: 2, stand: 2, tall: 1 },
    shy: 1,
    trips: [10, 28],
    card: {
      icon: 'hammer',
      name: 'A mole',
      sub: 'Deep pocketing, dry',
      lines: ['No tool long enough? Hold my hat.', 'Avogadro’s? No. Dave.'],
    },
  },
  {
    id: 'olm',
    biome: 'glow',
    home: 'water',
    shape: olm,
    many: [2, 4],
    walk: 0.06,
    run: 0.35,
    stride: 0.2,
    how: 'swim',
    room: 2.2,
    apart: 1,
    awake: 'always',
    likes: { stand: 5, look: 1 },
    trips: [6, 18],
    card: {
      icon: 'heart',
      tone: 'rose',
      name: 'An olm',
      sub: 'Shelf life: 100 years, unopened',
      lines: [
        'No eyes. I inspect by feel. I beat your profilometer.',
        'Did not eat for ten years once. Lunch was late.',
      ],
    },
  },
  {
    id: 'jelly',
    biome: 'glow',
    home: 'sky',
    shape: jelly,
    coats: ['#ffffff', '#ffc8e8', '#c8ffd8'],
    many: [3, 5],
    walk: 0.06,
    run: 0.12,
    stride: 0.12,
    how: 'swim',
    room: 5,
    awake: 'always',
    likes: { stand: 1 },
    trips: [4, 12],
    card: {
      icon: 'drop',
      tone: 'violet',
      name: 'A lantern jelly',
      sub: 'Coolant mist, but it unionized',
      lines: ['I float. The mist collector gave up on me in 2019.', 'Do not touch. That is not static. That is me.'],
    },
  },
]
