/* Bridges of wood, rope and what grows, from covered bridges to bamboo and trestles. */
import { BLOCKS, lamp, MATTE, PLANKS, RIBS, SLATES, SMOOTH, STRAW, type Style } from '../render/kit'
import { flat, mix, round, type V2, type V3 } from './model'
import { abutment, along, DARK, deck, fences, PAINT, pier, planks, STONE, track, WOOD, WOODS } from './shapes'
import type { Kind, Span } from './span'
import { TAU, bow, clamp, over, sin2, smooth, steps } from './kind-tools'

// ---------------------------------------------------------------- wood, rope and what grows

export const covered: Kind = {
  id: 'covered',
  icon: 'house',
  names: ['Soft Jaw Covered Bridge', 'Way Cover Bridge', 'Chip Guard Covered Bridge'],
  loads: ['feet', 'road'],
  long: [3.4, 13],
  deep: [0, 14],
  home: {
    autumn: 3,
    alps: 2,
    highland: 1.4,
    redwood: 2,
    tundra: 1,
    blossom: 0.6,
    swamp: 0.6,
    downtown: 0.2,
    coast: 0.4,
    else: 0.15,
  },
  rise: (t, s) => sin2(Math.min(0.2, s.long * 0.02))(t),
  legs: (s) => ({ ways: s.long > 8 ? steps(s, 6) : [[]], pair: false, wide: 0.44 }),
  draw: (w, s, z) => {
    const m = w.still
    const red =
      s.biome === 'autumn' || s.biome === 'highland' ? '#8f3b2c' : s.biome === 'redwood' ? '#7a4a33' : '#80603f'
    const [x0, x1] = [0.05, s.long - 0.05]
    const y = s.half + 0.05
    const high = over(s) + 0.1
    abutment(m, s, s.half + 0.12, STONE, BLOCKS)
    for (const x of w.at) {
      pier(w, s, x, 0.44, s.half * 2 + 0.2, z(x) - 0.16, STONE, BLOCKS, 0.4)
    }
    deck(m, s, z, 0, s.long, 0.12, DARK, PLANKS)
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.01, 0, s.long, s.half, WOODS)
    }
    // Boards up to your chest and boards under the eaves; between them the light comes in through the lattice.
    const n = Math.max(3, Math.round(s.long / 0.9))
    for (const e of [-y, y]) {
      m.sweep(along(z, x0, x1, e, high * 0.26), flat(0.05, high * 0.56), red, PLANKS)
      m.sweep(along(z, x0, x1, e, high * 0.86), flat(0.05, high * 0.3), red, PLANKS)
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n
        m.box(x - 0.045, x + 0.045, e - 0.05, e + 0.05, z(x) - 0.2, z(x) + high, '#e8e0cf', PAINT)
      }
      m.near(() => {
        for (let i = 0; i < n * 2; i++) {
          const [a, b] = [x0 + ((x1 - x0) * i) / n / 2, x0 + ((x1 - x0) * (i + 1)) / n / 2]
          for (const [p, q] of [
            [a, b],
            [b, a],
          ] as const) {
            m.bar([p, e, z(a) + high * 0.53], [q, e, z(a) + high * 0.72], 0.02, 0.03, '#e8e0cf')
          }
        }
      })
    }
    const ridge = high + (y + 0.2) * 0.62
    const eave = high - 0.02
    const k = z(s.long / 2)
    const out = y + 0.2
    m.across(
      [
        [-out, eave + k - 0.1],
        [0, ridge + k - 0.03],
        [out, eave + k - 0.1],
        [out, eave + k - 0.04],
        [0, ridge + k + 0.04],
        [-out, eave + k - 0.04],
      ],
      x0 - 0.22,
      x1 + 0.22,
      '#6b5a4c',
      SLATES,
      { soft: 1 },
    )
    m.box(x0 - 0.24, x1 + 0.24, -0.05, 0.05, ridge + k, ridge + k + 0.06, '#54463b')
    // The gables, with a sign over the way in that nobody reads.
    for (const x of [x0, x1]) {
      m.across(
        [
          [-y - 0.03, high + k - 0.24],
          [y + 0.03, high + k - 0.24],
          [y + 0.03, eave + k],
          [0, ridge + k - 0.02],
          [-y - 0.03, eave + k],
        ],
        x - 0.03,
        x + 0.03,
        red,
        PLANKS,
      )
      m.box(x - 0.05, x + 0.05, -0.32, 0.32, high + k + 0.02, high + k + 0.18, '#f0e7d2')
      m.bulb(x + (x < 1 ? -0.1 : 0.1), 0, high + k - 0.3, 0.06, '#ffd48a', 8)
      w.light(x, 0, z(x), 1.6)
    }
    for (let i = 1; i < n; i += 2) {
      const x = x0 + ((x1 - x0) * i) / n
      m.bar([x, -y, z(x) + high], [x, y, z(x) + high], 0.07, 0.08, DARK).bulb(
        x,
        0,
        z(x) + high - 0.09,
        0.05,
        '#ffcf80',
        7,
      )
      w.light(x, 0, z(x), 1.5)
    }
  },
}
/** Ropes hang in a curve, and everything on them hangs with it. */
const sag = (s: Pick<Span, 'long'>) => Math.min(1.5, 0.1 + s.long * 0.06)
export const rope: Kind = {
  id: 'rope',
  icon: 'link-simple',
  names: ['Backlash Bridge', 'Free Play Bridge', 'Chatter Bridge'],
  loads: ['feet'],
  long: [4, 26],
  deep: [1.9, 90],
  home: {
    jungle: 3,
    swamp: 1.6,
    savanna: 1.6,
    redwood: 2.4,
    alps: 1.4,
    desert: 1.2,
    volcano: 1.6,
    highland: 0.8,
    blossom: 0.5,
    downtown: 0.15,
    swarf: 0.3,
    else: 0.6,
  },
  rise: (t, s) => -bow(sag(s))(t),
  draw: (w, s, z) => {
    // All of it swings about the line from bank to bank.
    const m = w.part({ how: 'sway', at: [0, 0, 0.5], far: 0.05 })
    const y = s.half + 0.03
    planks(m, z, 0.04, s.long - 0.04, s.half, ['#8f7350', '#a08059', '#7c6245', '#94784f'], s.long, 0.17, 0.045)
    for (const e of [-y, y]) {
      m.tube(along(z, 0, s.long, e * 0.86, -0.06), 0.024, '#b7a074', STRAW, 5)
      const hand = (x: number) => z(x) * 0.93 + 0.46 - 0.17 * Math.sin((Math.PI * x) / s.long)
      m.tube(along(hand, 0, s.long, e * 1.06), 0.022, '#c0a878', STRAW, 5)
      const n = Math.round(s.long / 0.42)
      for (let i = 1; i < n; i++) {
        const x = (s.long * i) / n
        m.rod([x, e * 0.88, z(x) - 0.05], [x, e * 1.06, hand(x)], 0.009, '#b39b6c', STRAW, 3)
        m.near(() => {
          const q = (s.long * (i + 1)) / n
          if (i % 2 !== 0) {
            m.rod([x, e * 0.88, z(x)], [q, e * 1.06, hand(q)], 0.007, '#b39b6c', STRAW, 3)
          }
        })
      }
    }
    // Posts on both banks, tied back to stakes, and a lantern for whoever comes home late.
    const b = w.still
    for (const [x, k] of [
      [-0.12, -1],
      [s.long + 0.12, 1],
    ] as const) {
      for (const e of [-y, y]) {
        b.cone([x, e * 1.12, -0.45], [x + k * 0.05, e * 1.1, 0.72], 0.075, 0.06, WOOD, STRAW, 7)
        b.ball(x + k * 0.05, e * 1.1, 0.72, 0.075, DARK, MATTE, 6)
        b.tube(
          [
            [x + k * 0.04, e * 1.1, 0.5],
            [x + k * 0.5, e * 1.2, 0.16],
            [x + k * 0.86, e * 1.26, -0.03],
          ],
          0.02,
          '#b7a074',
          STRAW,
          5,
        )
        b.cone([x + k * 0.94, e * 1.27, 0.1], [x + k * 0.84, e * 1.25, -0.2], 0.04, 0.025, DARK, MATTE, 5)
        b.near(() => {
          for (const h of [0.44, 0.48, 0.52]) {
            b.tube(
              Array.from({ length: 9 }, (_, i): V3 => [
                x + k * 0.03 + Math.cos((i * TAU) / 8) * 0.085,
                e * 1.1 + Math.sin((i * TAU) / 8) * 0.085,
                h,
              ]),
              0.014,
              '#c9b384',
              STRAW,
              4,
            )
          }
        })
        b.bulb(x + k * 0.05, e * 1.1 + Math.sign(e) * 0.12, 0.56, 0.055, '#ffc873', 7)
      }
      b.box(x - 0.12, x + 0.2, -s.half - 0.08, s.half + 0.08, -0.4, -0.01, DARK, PLANKS)
      w.light(x, 0, 0, 1.5)
    }
  },
}
export const moon: Kind = {
  id: 'moon',
  icon: 'moon',
  tone: 'violet',
  names: ['Full Radius Bridge', 'Half Moon Bridge', 'Ball Nose Bridge'],
  loads: ['feet'],
  long: [2.2, 7],
  deep: [0, 6],
  home: { blossom: 4, rice: 2.4, coast: 0.5, swamp: 0.6, glow: 0.8, downtown: 0.4, else: 0.2 },
  rise: (t, s) => bow(clamp(s.long * 0.24, 0.5, 1.3))(t),
  draw: (w, s, z) => {
    const m = w.still
    const red = '#b8372b'
    const gold: Style = [0, 0, 0.3, 0.85]
    // Beams that bend with it, boards across, and steps where it is steep.
    for (const e of [-1, 0, 1]) {
      m.sweep(along(z, 0, s.long, e * (s.half - 0.06), -0.12, 0.2), flat(0.09, 0.15), e !== 0 ? red : DARK, PAINT)
    }
    planks(m, z, 0, s.long, s.half, ['#a8794f', '#b08457', '#9d7048'], 3, 0.15, 0.012)
    const n = Math.max(4, Math.round(s.long / 0.62))
    for (const e of [-1, 1]) {
      const y = e * (s.half - 0.02)
      for (let i = 0; i <= n; i++) {
        const x = (s.long * i) / n
        m.rod([x, y, z(x) - 0.08], [x, y, z(x) + 0.31], 0.032, red, PAINT, 7).ball(
          x,
          y,
          z(x) + 0.345,
          0.045,
          '#d9a441',
          gold,
          6,
        )
      }
      for (const [h, r] of [
        [0.26, 0.026],
        [0.14, 0.018],
      ] as const) {
        m.tube(along(z, 0, s.long, y, h, 0.2), r, red, PAINT, 6)
      }
    }
    for (const [x, k] of [
      [-0.12, 1],
      [s.long + 0.12, -1],
    ] as const) {
      m.box(x - 0.24, x + 0.24, -s.half - 0.1, s.half + 0.1, -0.4, 0.015, '#a7a196', BLOCKS)
      // A stone lantern on one side of each end.
      const y = k * (s.half + 0.24)
      m.box(x - 0.1, x + 0.1, y - 0.1, y + 0.1, -0.3, 0.08, '#98948a', SMOOTH)
        .cone([x, y, 0.08], [x, y, 0.32], 0.05, 0.045, '#a7a196', SMOOTH, 6)
        .box(x - 0.09, x + 0.09, y - 0.09, y + 0.09, 0.32, 0.36, '#98948a')
        .box(x - 0.06, x + 0.06, y - 0.06, y + 0.06, 0.36, 0.46, '#ffd79a', lamp(6, 0.15))
        .cone([x, y, 0.46], [x, y, 0.58], 0.15, 0.02, '#8f8b82', SMOOTH, 4)
      w.light(x, y, 0, 1.4)
    }
  },
}
export const log: Kind = {
  id: 'log',
  icon: 'log',
  names: ['Bar Stock Bridge', 'Round Stock Bridge', 'Raw Material Bridge'],
  loads: ['feet'],
  long: [2, 8],
  deep: [0, 20],
  home: {
    redwood: 4,
    jungle: 2,
    alps: 1.4,
    tundra: 1.2,
    autumn: 1.6,
    swamp: 1.6,
    highland: 1.2,
    savanna: 0.7,
    else: 0.1,
  },
  rise: (t, s) => (0.1 + 0.05 * Math.sin(t * 5 + s.long)) * smooth(Math.min(t, 1 - t) * s.long * 1.2),
  draw: (w, s, z) => {
    const m = w.still
    const r = s.half + 0.08
    const bark = s.biome === 'redwood' ? '#7d4a35' : s.biome === 'tundra' ? '#8d8577' : '#6e5a44'
    // The trunk, thicker at the root, with its top cut flat to walk on.
    const [a, b] = [-0.8, s.long + 0.9]
    const n = 12
    const ring = (k: number): Array<V2> =>
      Array.from({ length: n }, (_, i): V2 => {
        const t = (i / n) * TAU
        const q = r * k * (1 + 0.05 * Math.sin(i * 2.7))
        return [Math.cos(t) * q, Math.min(Math.sin(t) * q, r * 0.55)]
      })
    const way = Array.from({ length: 11 }, (_, i): V3 => {
      const x = a + ((b - a) * i) / 10
      return [x, 0.06 * Math.sin(x * 0.9), z(x) - r * 0.55]
    })
    m.sweep(way, ring(1), bark, STRAW, { size: (t) => 1.14 - 0.3 * t })
    m.sweep(along(z, 0, s.long, 0, 0.004), flat(r * 1.3, 0.016), '#b08a5c', [0, 0, 6.85, 0])
    m.near(() => {
      for (let x = 0; x < s.long; x += 0.26) {
        m.box(x, x + 0.03, -r * 0.6, r * 0.6, z(x) + 0.008, z(x) + 0.022, '#7f6240')
      }
    })
    // Rings where the saw went through, the root plate at the other end.
    const e = way[10]!
    for (const [q, c] of [
      [0.52, '#c79f6c'],
      [0.38, '#a87f50'],
      [0.24, '#c79f6c'],
      [0.1, '#a87f50'],
    ] as const) {
      m.cone([e[0], e[1], e[2]], [e[0] + 0.012 * (1.2 - q), e[1], e[2]], r * q, r * q * 0.98, c, MATTE, 12)
    }
    // Those that stood up in the middle of the way somebody has cut off.
    for (let i = 0; i < 13; i++) {
      const t = (i / 13) * TAU + 0.2
      if (Math.sin(t) > 0.1 && Math.abs(Math.cos(t)) < 0.8) {
        continue
      }
      const l = r * s.rng.range(1.3, 2)
      m.tube(
        [
          way[0]!,
          [a - 0.14, Math.cos(t) * r, way[0]![2] + Math.sin(t) * r],
          [a - 0.24, Math.cos(t) * l, way[0]![2] + Math.sin(t) * l],
        ],
        0.045,
        bark,
        STRAW,
        5,
      )
    }
    for (const [x, k] of [
      [s.long * 0.22, 1],
      [s.long * 0.58, -1],
      [s.long * 0.8, 1],
    ] as const) {
      m.cone([x, k * r * 0.8, z(x) - r * 0.4], [x + 0.2, k * (r + 0.36), z(x) + 0.12], 0.06, 0.03, bark, STRAW, 6)
    }
    // Moss, mushrooms, and a rope on one side for those who are not sure.
    for (let i = 0; i < s.long * 2.4; i++) {
      w.leaf(
        s.rng.range(-0.4, s.long + 0.3),
        s.rng.pick([-1, 1]) * r * s.rng.range(0.72, 0.95),
        -r * 0.5 + s.rng.range(0, 0.12),
        s.rng.range(0.06, 0.13),
        '#6d8f45',
      )
    }
    m.near(() => {
      for (let i = 0; i < 5; i++) {
        const [x, y] = [s.rng.range(0.3, s.long - 0.3), -r * 0.95]
        const q = z(x) - r * s.rng.range(0.3, 0.6)
        m.cone([x, y, q], [x, y - 0.05, q + 0.03], 0.055, 0.03, i % 2 !== 0 ? '#d9b27a' : '#c96a3f', MATTE, 7)
      }
    })
    const y = r * 0.72
    const k = Math.max(2, Math.round(s.long / 1.1))
    for (let i = 0; i <= k; i++) {
      const x = (s.long * i) / k
      m.rod([x, y, z(x) - 0.1], [x, y, z(x) + 0.3], 0.02, WOOD, MATTE, 5)
    }
    for (let i = 0; i < k; i++) {
      const [p, q] = [(s.long * i) / k, (s.long * (i + 1)) / k]
      m.tube(
        [
          [p, y, z(p) + 0.28],
          [(p + q) / 2, y, z((p + q) / 2) + 0.22],
          [q, y, z(q) + 0.28],
        ],
        0.012,
        '#c0a878',
        STRAW,
        4,
      )
    }
    m.bulb(0, y, z(0) + 0.34, 0.05, '#ffc873', 6)
    w.light(0, 0, 0, 1.2)
  },
}
export const roots: Kind = {
  id: 'roots',
  icon: 'tree',
  tone: 'green',
  names: ['Root Radius Bridge', 'Thread Root Bridge'],
  loads: ['feet'],
  long: [2.6, 13],
  deep: [0.4, 40],
  home: { jungle: 3.4, swamp: 2.2, redwood: 1.4, glow: 1.4, rice: 0.4, else: 0.04 },
  rise: (t, s) => bow(Math.min(0.5, s.long * 0.05))(t),
  draw: (w, s, z) => {
    const m = w.still
    const colors = s.biome === 'glow' ? ['#4d4668', '#5a5178', '#433c5c'] : ['#6d5a42', '#7a664b', '#5c4b38']
    const { rng } = s
    // Roots from both banks that found each other: a floor of them, and more on both sides to hold on to.
    const root = (y0: number, h0: number, r: number, wild: number, from = -0.7, to = s.long + 0.7) => {
      const [p, q, g] = [rng.range(0, 6), rng.range(0, 6), rng.range(0.8, 1.6)]
      m.sweep(
        along(
          (x) =>
            z(clamp(x, 0, s.long)) +
            h0 +
            wild * Math.sin(x * g + p) -
            (x < 0 ? x * x * 1.1 : x > s.long ? (x - s.long) ** 2 * 1.1 : 0),
          from,
          to,
          0,
          0,
          0.36,
        ).map(([x, , h]): V3 => [x, y0 + wild * 1.3 * Math.sin(x * g * 0.8 + q), h]),
        round(r, 6),
        rng.pick(colors),
        STRAW,
        { soft: true, size: (t) => 1.25 - 0.5 * Math.sin(Math.PI * t) },
      )
    }
    for (let i = 0; i < 7; i++) {
      root(-s.half + (s.half * 2 * (i + 0.5)) / 7, -0.075, 0.085, 0.022)
    }
    for (const e of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        root(e * (s.half + 0.02), 0.03 + i * 0.085, 0.036 - i * 0.004, 0.035)
      }
    }
    m.sweep(
      along(z, 0, s.long, 0, -0.012),
      flat(s.half * 1.55, 0.03),
      s.biome === 'glow' ? '#5e6d78' : '#7c7a4c',
      MATTE,
    )
    // Uprights that tie the two together, and what hangs down looking for the ground.
    for (let x = 0.15; x < s.long; x += 0.36) {
      for (const e of [-1, 1]) {
        m.tube(
          [
            [x, e * (s.half + 0.02), z(x) - 0.1],
            [x + rng.range(-0.1, 0.1), e * (s.half + 0.07), z(x) + 0.14],
            [x + rng.range(-0.12, 0.12), e * (s.half + 0.02), z(x) + 0.31],
          ],
          0.017,
          rng.pick(colors),
          STRAW,
          4,
        )
      }
    }
    m.near(() => {
      for (let i = 0; i < s.long * 3; i++) {
        const [x, y] = [rng.range(0, s.long), rng.range(-s.half, s.half)]
        m.rod(
          [x, y, z(x) - 0.1],
          [x + rng.range(-0.05, 0.05), y, z(x) - rng.range(0.25, Math.min(1.1, s.deep))],
          0.008,
          rng.pick(colors),
          STRAW,
          3,
        )
      }
    })
    for (const [x, k] of [
      [-0.2, -1],
      [s.long + 0.2, 1],
    ] as const) {
      for (const e of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          m.tube(
            [
              [x, e * (s.half + 0.02), 0.3 - i * 0.06],
              [x + k * 0.3, e * (s.half + 0.12 + i * 0.05), 0.22 - i * 0.06],
              [x + k * rng.range(0.5, 1), e * (s.half + 0.1 + rng.range(0, 0.4)), -0.12],
            ],
            0.05,
            rng.pick(colors),
            STRAW,
            5,
          )
        }
      }
    }
    for (let i = 0; i < s.long * 3; i++) {
      const e = rng.pick([-1, 1])
      w.leaf(
        rng.range(0, s.long),
        e * (s.half + rng.range(0, 0.1)),
        rng.range(-0.1, 0.3) + (i % 3 !== 0 ? 0 : 0.1),
        rng.range(0.08, 0.18),
        s.biome === 'glow' ? '#4fc7b8' : rng.pick(['#4f8a3c', '#5f9a44', '#3f7a38']),
      )
    }
    for (const x of [0, s.long]) {
      m.bulb(
        x,
        s.half + 0.05,
        z(x) + 0.36,
        0.05,
        s.biome === 'glow' ? '#7dffe6' : '#ffd98a',
        6,
        s.biome === 'glow' ? 0.6 : 0.1,
      )
      w.light(x, 0, 0, 1.2)
    }
  },
}
export const ice: Kind = {
  id: 'ice',
  icon: 'cube',
  tone: 'sky',
  names: ['Cold Start Arch', 'Cryogenic Arch', 'Shrink Fit Arch'],
  loads: ['feet'],
  long: [2.6, 14],
  deep: [0.6, 90],
  home: { tundra: 5, alps: 1.6, else: 0 },
  rise: (t, s) => bow(clamp(s.long * 0.1, 0.25, 0.9))(t),
  draw: (w, s, z) => {
    const m = w.still
    const ices = ['#bfe0ee', '#a9d3e6', '#cfe9f3', '#b4d9ea']
    const cold: Style = [0.5, 0.02, 0.12, 0.05]
    // Cut in blocks and set on edge, like any other arch, only colder. Thick at the banks and thin in the middle.
    const n = Math.max(7, Math.round((s.long + 0.9) / 0.42) | 1)
    const under = (x: number) =>
      z(clamp(x, 0, s.long)) - 0.17 - Math.min(1.6, s.deep * 0.6) * Math.abs((2 * x) / s.long - 1) ** 2.6
    const at = (i: number) => -0.45 + ((s.long + 0.9) * i) / n
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i), at(i + 1)]
      const g = 0.006
      const o = 0.012 * Math.sin(i * 5.3)
      m.slab(
        [
          [a + g, under(a)],
          [b - g, under(b)],
          [b - g, z(clamp(b, 0, s.long)) - 0.01],
          [a + g, z(clamp(a, 0, s.long)) - 0.01],
        ],
        -s.half - 0.1 + o,
        s.half + 0.1 + o,
        ices[i % 4]!,
        cold,
      )
      for (const e of [-1, 1]) {
        const h = z(clamp((a + b) / 2, 0, s.long))
        m.box(
          a + g,
          b - g,
          e * (s.half + 0.02) - 0.07,
          e * (s.half + 0.02) + 0.07,
          h - 0.02,
          h + 0.2 + 0.035 * Math.sin(i * 3.1 + e),
          ices[(i + 2) % 4]!,
          cold,
        )
      }
    }
    m.sweep(along(z, 0, s.long, 0, 0.002), flat(s.half * 1.8, 0.02), '#eef5f8', [0, 0, 0.75, 0])
    // Icicles, longest where the drips meet, and lights that somebody froze in.
    for (let i = 0; i < s.long * 5; i++) {
      const x = s.rng.range(0, s.long)
      const e = s.rng.pick([-1, 1]) * (s.half + 0.05)
      const h = under(x) + 0.02
      const low = h - s.rng.range(0.1, 0.5)
      m.near(() => m.cone([x, e, h], [x, e, low], 0.03, 0.002, '#d8eef6', cold, 5))
    }
    for (let x = 0.4; x < s.long; x += 1.3) {
      for (const e of [-1, 1]) {
        m.box(
          x - 0.07,
          x + 0.07,
          e * (s.half + 0.1) - 0.02,
          e * (s.half + 0.1) + 0.02,
          z(x) - 0.1,
          z(x) + 0.02,
          '#7fd4ff',
          lamp(6, 0.12),
        )
      }
      w.light(x, 0, z(x), 1.2)
    }
    for (const x of [-0.42, s.long + 0.42]) {
      for (const e of [-1, 1]) {
        m.box(
          x - 0.13,
          x + 0.13,
          e * (s.half + 0.04) - 0.13,
          e * (s.half + 0.04) + 0.13,
          -0.3,
          0.42,
          ices[1]!,
          cold,
        ).bulb(x, e * (s.half + 0.04), 0.47, 0.07, '#a8e4ff', 7, 0.15)
      }
    }
  },
}
export const bamboo: Kind = {
  id: 'bamboo',
  icon: 'plant',
  tone: 'green',
  names: ['Split Collet Bridge', 'Hollow Stock Bridge'],
  loads: ['feet'],
  long: [2.6, 11],
  deep: [0, 12],
  home: { rice: 4, blossom: 1.6, jungle: 1.6, swamp: 0.7, else: 0.08 },
  rise: (t, s) => bow(Math.min(0.45, s.long * 0.07))(t),
  legs: (s) => ({ ways: s.long > 5 ? steps(s, 3.4) : [[]], pair: true, wide: 0.12 }),
  draw: (w, s, z) => {
    const m = w.still
    const green = ['#a9a05a', '#b8a868', '#98964f', '#c2b277']
    const pole = (a: V3, b: V3, r: number, i = 0) => {
      m.rod(a, b, r, green[Math.abs(i) % 4]!, [0, 0, 0.45, 0], 7)
      m.near(() => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
        for (let d = 0.2; d < l; d += 0.3) {
          m.rod(mix(a, b, d / l - 0.018 / l), mix(a, b, d / l + 0.018 / l), r * 1.16, '#857c42', MATTE, 7)
        }
      })
    }
    const tie = (p: V3) =>
      m.near(() => {
        for (const d of [-0.025, 0, 0.025]) {
          m.tube(
            Array.from({ length: 7 }, (_, i): V3 => [
              p[0] + Math.cos((i * TAU) / 6) * 0.06,
              p[1] + d,
              p[2] + Math.sin((i * TAU) / 6) * 0.06,
            ]),
            0.012,
            '#6b5836',
            STRAW,
            4,
          )
        }
      })
    for (const e of [-0.8, 0, 0.8]) {
      m.tube(along(z, 0, s.long, e * s.half, -0.07), 0.05, green[1]!, [0, 0, 0.45, 0], 7)
    }
    for (let i = 0, n = Math.round(s.long / 0.085); i < n; i++) {
      const x = (s.long * (i + 0.5)) / n
      m.sweep(
        [
          [x, -s.half * (1 + 0.04 * Math.sin(i * 7)), z(x) - 0.01],
          [x, s.half * (1 + 0.04 * Math.cos(i * 5)), z(x) - 0.01],
        ],
        round(0.036, 5),
        green[(i * 7) % 4]!,
        [0, 0, 0.45, 0],
        { soft: true, open: true },
      )
    }
    // Legs crossed over the way, where the poles are tied, with a lantern in the crossing.
    const y = s.half + 0.05
    for (const x of w.at.length !== 0 ? w.at : [0.08, s.long - 0.08]) {
      // High enough that nobody walks into them, however wide it is: up beside the way, and only over it do they lean to the other side.
      const h = z(x) + Math.max(1.16, 0.4 + y * 2.1)
      for (const e of [-1, 1]) {
        const f = w.at.length !== 0 ? s.down(x, e * y).z : -0.3
        if (w.at.length !== 0) {
          w.leg(x, e * y, f, s.down(x, e * y).on)
        }
        if (z(x) - f > 0.5) {
          pole([x, e * y * 1.3, f - 0.25], [x, e * y * 1.12, z(x) - 0.02], 0.05, e + 1)
        }
        pole([x, e * y * 1.16, Math.max(f - 0.25, z(x) - 0.3)], [x, -e * 0.14, h], 0.045, e)
        tie([x, e * y, z(x) - 0.05])
      }
      m.bulb(x, 0, h - 0.24, 0.075, '#ffb765', 6, 0.12).rod([x, 0, h - 0.18], [x, 0, h - 0.08], 0.008, '#5a4a30')
      w.light(x, 0, z(x), 1.4)
    }
    for (const e of [-1, 1]) {
      const n = Math.max(2, Math.round(s.long / 0.8))
      for (let i = 0; i <= n; i++) {
        const x = (s.long * i) / n
        pole([x, e * s.half, z(x) - 0.1], [x, e * s.half, z(x) + 0.32], 0.024, i)
      }
      for (const h of [0.28, 0.16]) {
        m.tube(along(z, 0, s.long, e * s.half, h), 0.021, green[0]!, [0, 0, 0.45, 0], 6)
      }
    }
  },
}
export const boards: Kind = {
  id: 'boards',
  icon: 'bird',
  tone: 'green',
  names: ['Drip Tray Boardwalk', 'Coolant Tray Boardwalk'],
  loads: ['feet'],
  long: [2.4, 20],
  deep: [0, 1.1],
  wet: true,
  home: { swamp: 4, coast: 2, savanna: 0.8, jungle: 0.9, tundra: 0.6, alps: 0.7, else: 0.35 },
  rise: (t, s) => 0.17 * smooth(Math.min(t, 1 - t) * s.long),
  legs: (s) => ({ ways: steps(s, 1.25), pair: true, wide: 0.1 }),
  draw: (w, s, z) => {
    const m = w.still
    planks(m, z, -0.15, s.long + 0.15, s.half, ['#9b8a70', '#a89678', '#8c7c64', '#b0a083'], 5, 0.14, 0.018)
    for (const e of [-0.7, 0.7]) {
      m.sweep(along(z, -0.15, s.long + 0.15, e * s.half, -0.09), flat(0.06, 0.09), '#6f604b')
    }
    for (const [i, x] of w.at.entries()) {
      for (const e of [-1, 1]) {
        const y = e * (s.half + 0.05)
        const { z: low, on } = s.down(x, y)
        w.leg(x, y, low, on)
        m.cone([x, y, low - 0.5], [x, y, z(x) + (i % 3 !== 0 ? 0.1 : 0.34)], 0.055, 0.05, '#75654f', STRAW, 7)
        m.near(() => m.cone([x, y, low - 0.02], [x, y, low + 0.05], 0.062, 0.058, '#4f5a3c', MATTE, 7))
        if (i % 3 === 0) {
          m.ball(x, y, z(x) + 0.35, 0.05, '#5f5140', MATTE, 6)
          if (i % 2 === 0 && e > 0) {
            m.bulb(x, y, z(x) + 0.43, 0.05, '#ffcf80', 7)
            w.light(x, 0, z(x), 1.3)
          }
        }
      }
    }
    const posts = w.at.filter((_, i) => i % 3 === 0)
    for (const e of [-1, 1]) {
      for (let i = 1; i < posts.length; i++) {
        const [a, b] = [posts[i - 1]!, posts[i]!]
        m.tube(
          [
            [a, e * (s.half + 0.05), z(a) + 0.32],
            [(a + b) / 2, e * (s.half + 0.05), z(a) + 0.2],
            [b, e * (s.half + 0.05), z(b) + 0.32],
          ],
          0.014,
          '#c9b384',
          STRAW,
          4,
        )
      }
    }
    if (s.rng.chance(0.7)) {
      const x = s.long * 0.6
      const y = s.half + 0.16
      m.near(() => {
        m.tube(
          Array.from({ length: 11 }, (_, i): V3 => [
            x + Math.cos((i * TAU) / 10) * 0.09,
            y,
            z(x) + 0.06 + Math.sin((i * TAU) / 10) * 0.09,
          ]),
          0.024,
          '#d8523c',
          MATTE,
          6,
        )
      })
    }
  },
}
export const trestle: Kind = {
  id: 'trestle',
  icon: 'train',
  names: ['Tombstone Trestle', 'Fixture Trestle'],
  loads: ['rail', 'feet'],
  long: [6, 50],
  deep: [1.4, 26],
  home: { desert: 3, redwood: 2.4, savanna: 1.6, autumn: 1.2, tundra: 1, alps: 0.9, volcano: 1.2, else: 0.5 },
  rise: () => 0,
  legs: (s) => ({ ways: steps(s, 1.7, 4), pair: false, wide: 0.26 }),
  draw: (w, s, z) => {
    const m = w.still
    const [tar, light] = ['#5d4837', '#75593f']
    for (const e of [-0.24, 0.24]) {
      m.box(0, s.long, e - 0.06, e + 0.06, -0.26, -0.06, light, PLANKS)
    }
    if (s.load === 'rail' && !s.laid) {
      track(m, z, 0, s.long)
    }
    for (let x = 0; x < s.long; x += 0.3) {
      m.box(x - 0.06, x + 0.06, -s.half - 0.05, s.half + 0.05, -0.07, -0.015, x % 0.6 < 0.3 ? tar : light)
    }
    if (s.load !== 'rail') {
      planks(m, z, 0, s.long, s.half * 0.8, WOODS)
    }
    fences(m, s, z, 0, s.long, 'cable', tar, MATTE, 0.22)
    // Bents: five posts that spread as they go down, a sill, a cap, and braces in every story.
    let was: { x: number; low: number } | null = null
    for (const x of w.at) {
      const { z: low, on } = s.down(x, 0)
      w.leg(x, 0, low, on)
      const deep = -low
      const wide = (h: number) => 0.36 + 0.13 * Math.max(0, -h - 0.26)
      m.box(x - 0.09, x + 0.09, -s.half, s.half, -0.4, -0.26, light, PLANKS)
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        m.bar([x, t * wide(low), low - 0.3], [x, t * wide(-0.4), -0.38], 0.09, 0.09, t % 1 !== 0 ? light : tar, STRAW)
      }
      if (on === 'ground') {
        m.box(x - 0.1, x + 0.1, -wide(low) - 0.14, wide(low) + 0.14, low - 0.2, low + 0.09, STONE, BLOCKS)
      }
      const n = Math.max(1, Math.round(deep / 1.5))
      for (let i = 0; i < n; i++) {
        const [h0, h1] = [low + ((deep - 0.4) * i) / n + 0.1, low + ((deep - 0.4) * (i + 1)) / n]
        for (const e of [-1, 1]) {
          m.bar([x + e * 0.055, -e * wide(h0), h0], [x + e * 0.055, e * wide(h1), h1], 0.03, 0.08, light)
        }
        if (i !== 0) {
          m.box(x - 0.08, x + 0.08, -wide(h0) - 0.06, wide(h0) + 0.06, h0 - 0.06, h0 + 0.04, tar)
        }
      }
      if (was) {
        const both = Math.max(was.low, low)
        for (const e of [-1, 1]) {
          const k = Math.max(1, Math.round(-both / 2.6))
          for (let i = 0; i < k; i++) {
            const [h0, h1] = [both * (1 - i / k) + 0.15, both * (1 - (i + 1) / k) - 0.3]
            const [a, b] = i % 2 !== 0 ? [x, was.x] : [was.x, x]
            m.bar([a, e * wide(h0), h0], [b, e * wide(h1), h1], 0.03, 0.08, light)
          }
        }
      }
      was = { x, low }
    }
    for (const x of [0, s.long]) {
      m.box(x - 0.2, x + 0.2, -s.half - 0.04, s.half + 0.04, -0.6, -0.08, STONE, BLOCKS)
    }
    // Where the men used to jump off when a train came: a platform with a barrel of water.
    const x = w.at[w.at.length >> 1] ?? s.long / 2
    m.box(x - 0.24, x + 0.24, s.half, s.half + 0.42, -0.07, -0.02, light, PLANKS).cone(
      [x, s.half + 0.22, -0.02],
      [x, s.half + 0.22, 0.2],
      0.1,
      0.1,
      '#7d5a3c',
      RIBS,
      9,
    )
    m.bar([x, s.half + 0.38, -0.05], [x, wideAt(x, s), -0.5], 0.05, 0.05, tar)
    if (s.load !== 'rail') {
      for (const q of [0.2, s.long - 0.2]) {
        m.bulb(q, s.half - 0.03, 0.28, 0.055, '#ffc873', 7)
        w.light(q, 0, 0)
      }
    }
  },
}
const wideAt = (_x: number, s: Span) => s.half * 0.6
