/* Bridges that open: bascule, swing, caliper and the girder. */
import { BLOCKS, lamp, SLATES, SMOOTH } from '../render/kit'
import { flat, type V2, type V3 } from './model'
import {
  abutment,
  along,
  BRIGHT,
  CONCRETE,
  deck,
  fence,
  fences,
  lamps,
  type Line,
  PAINT,
  PALE,
  pier,
  planks,
  surface,
  track,
  WOODS,
} from './shapes'
import type { Kind, Span, Works } from './span'
import { TAU, clamp, over, sin2, steel, steps, stone } from './kind-tools'
import { digits } from './kinds-toolbox'

// ---------------------------------------------------------------- those that open

/** Lights and a bar on both banks for whoever has to wait. */
const gates = (w: Works, s: Span, z: Line, a: number, b: number) => {
  const wide = s.half
  const posts: Array<[number, number]> = [
    [a, -1],
    [b, 1],
  ]
  const at = posts.flatMap(([x, k]) => [-1, 1].map((e) => ({ x, k, e, y: e * (wide + 0.12) })))
  for (const { x, k, y } of at) {
    w.still
      .box(x - 0.05, x + 0.05, y - 0.05, y + 0.05, z(x) - 0.1, z(x) + 0.42, '#d9d5cb', PAINT)
      .box(x + k * 0.05 - 0.02, x + k * 0.05 + 0.02, y - 0.08, y + 0.08, z(x) + 0.4, z(x) + 0.54, '#20262b', PAINT)
    for (const v of [-0.035, 0.035]) {
      w.still.ball(x + k * 0.08, y + v, z(x) + 0.47, 0.03, '#ff3b28', lamp(5, 0.35))
    }
  }
  // A bar comes down over half the way from every post.
  const bar = w.part(
    ...at.map(({ x, y, e }) => ({
      how: 'gate' as const,
      at: [x, y, z(x) + 0.24] satisfies V3,
      far: -1.5,
      round: e < 0 ? Math.PI : 0,
    })),
  )
  for (let i = 0; i < 6; i++) {
    bar.box(
      -0.018,
      0.018,
      (-(i + 1) / 6) * wide,
      (-i / 6) * wide,
      -0.02,
      0.02,
      i % 2 !== 0 ? '#f4f1e8' : '#d8402c',
      PAINT,
    )
  }
  bar.box(-0.05, 0.05, 0, 0.16, -0.05, 0.05, '#4a545b', PAINT)
}
export const bascule: Kind = {
  id: 'bascule',
  icon: 'boat',
  names: ['Tool Change Drawbridge (M06)', 'Pecking Drawbridge (G83)'],
  loads: ['road', 'feet'],
  long: [3.4, 9.5],
  deep: [0, 6],
  wet: true,
  opens: true,
  home: { coast: 3, downtown: 2, savanna: 1, swamp: 1, tundra: 1, else: 0.9 },
  rise: (t, s) => sin2(Math.min(0.34, s.long * 0.04))(t),
  draw: (w, s, z) => {
    const m = w.still
    const color = steel(s)
    const mid = s.long / 2
    const root = clamp(s.long * 0.13, 0.45, 0.9)
    // Each half turns about a shaft in its own abutment, with its weight behind it.
    for (const [x, k] of [
      [root, 1],
      [s.long - root, -1],
    ] as const) {
      const [lo, hi] = k > 0 ? [-0.3, root + 0.14] : [s.long - root - 0.14, s.long + 0.3]
      const stoneColor = stone(s)
      m.box(lo, hi, -s.half - 0.16, s.half + 0.16, -Math.max(0.5, s.deep + 0.3), -0.2, stoneColor, BLOCKS)
      for (const e of [-1, 1]) {
        m.box(lo, hi, e * (s.half + 0.1) - 0.09, e * (s.half + 0.1) + 0.09, -0.2, 0.1, stoneColor, BLOCKS)
      }
      const leaf = w.part({ how: 'tip', at: [x, 0, z(x) - 0.12], far: -k * 1.12 })
      const own = (q: number) => z(x + q) - z(x) + 0.12
      const [a, b] = k > 0 ? [0.02, mid - x - 0.008] : [mid - x + 0.008, -0.02]
      const inside = { ...s }
      deck(leaf, inside, own, a, b, 0.09, '#7b8387', PAINT)
      surface(leaf, inside, own, a, b)
      if (s.load === 'feet') {
        planks(leaf, (q) => own(q) + 0.012, a, b, s.half, WOODS)
      }
      for (const e of [-1, 1]) {
        // Girders that get lower toward the tip.
        const g: Array<V2> = [
          [0, own(0) - 0.34],
          [(b + a) * 0.96, own((b + a) * 0.96) - 0.12],
          [(b + a) * 0.96, own((b + a) * 0.96) + 0.02],
          [0, own(0) + 0.02],
          [-k * root * 0.7, own(0) - 0.1],
          [-k * root * 0.7, own(0) - 0.36],
        ]
        leaf.slab(g, e * (s.half + 0.03) - 0.05, e * (s.half + 0.03) + 0.05, color, PAINT)
        fence(leaf, own, a, b, e * (s.half - 0.03), 'bars', color)
        leaf.bulb(
          k * Math.abs(mid - x) * 0.93,
          e * (s.half - 0.03),
          own(k * Math.abs(mid - x) * 0.93) + 0.3,
          0.05,
          '#ff4a35',
          8,
          0.3,
        )
      }
      for (let i = 1; i < 6; i++) {
        const q = a + ((b - a) * i) / 6
        leaf.bar([q, -s.half, own(q) - 0.15], [q, s.half, own(q) - 0.15], 0.06, 0.09, color, PAINT)
      }
      leaf.rod([0, -s.half - 0.18, 0], [0, s.half + 0.18, 0], 0.09, '#b9c0c4', BRIGHT, 12)
      deck(m, s, z, k > 0 ? -0.1 : x, k > 0 ? x : s.long + 0.1, 0.1, '#7b8387', PAINT)
      surface(m, s, z, k > 0 ? 0 : x, k > 0 ? x : s.long)
    }
    // Whoever turns the handle sits up here.
    for (const [x, e] of [
      [0.05, -1],
      [s.long - 0.05, 1],
    ] as const) {
      const y = e * (s.half + 0.46)
      const d = s.down(x, y).z
      m.box(x - 0.24, x + 0.24, y - 0.24, y + 0.24, Math.min(-0.4, d - 0.2), 0.62, stone(s), BLOCKS)
      m.box(x - 0.3, x + 0.3, y - 0.3, y + 0.3, 0.62, 0.67, PALE, SMOOTH)
      m.box(x - 0.22, x + 0.22, y - 0.22, y + 0.22, 0.67, 0.95, '#f3ddb0', [1.5, 0, 11.12, 0])
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        m.box(
          x + u * 0.22 - 0.025,
          x + u * 0.22 + 0.025,
          y + v * 0.22 - 0.025,
          y + v * 0.22 + 0.025,
          0.67,
          0.95,
          '#e9e4d6',
        )
      }
      m.cone([x, y, 0.95], [x, y, 1.24], 0.42, 0.03, '#7a4a38', SLATES, 4)
        .rod([x, y, 1.2], [x, y, 1.5], 0.014, '#d9d5cb')
        .ball(x, y, 1.5, 0.03, '#d9a441', BRIGHT)
      w.light(x, y, 0, 1.6)
    }
    gates(w, s, z, -0.55, s.long + 0.55)
  },
}
export const swing: Kind = {
  id: 'swing',
  icon: 'arrows-clockwise',
  names: ['Fourth Axis Swing Bridge', 'Indexing Swing Bridge'],
  loads: ['road', 'feet'],
  long: [5, 13],
  deep: [0, 6],
  wet: true,
  opens: true,
  home: { coast: 1.8, downtown: 1.6, swamp: 1, desert: 0.8, savanna: 0.8, highland: 1, swarf: 1.2, else: 0.6 },
  rise: () => 0.06,
  legs: (s) => ({ ways: [[s.long / 2], [s.long * 0.47], [s.long * 0.53]], pair: false, wide: 0.9, deep: 0.9 }),
  draw: (w, s, z) => {
    const m = w.still
    const x = w.at[0]!
    const color = steel(s)
    // Short enough to clear the corners of the banks on its way round.
    const reach = Math.sqrt(Math.max(1, Math.min(x, s.long - x) ** 2 - s.half ** 2)) - 0.06
    const { z: ground, on } = s.down(x, 0)
    w.leg(x, 0, ground, on)
    // Over shallow water the turntable sinks into the pier, not up through the planks.
    const low = Math.min(ground, z(x) - 0.42)
    m.cone([x, 0, low - 0.5], [x, 0, low + 0.12], 0.72, 0.66, '#8b8578', BLOCKS, 18).cone(
      [x, 0, low + 0.12],
      [x, 0, low + 0.17],
      0.72,
      0.72,
      PALE,
      SMOOTH,
      18,
    )
    m.cone([x, 0, low + 0.17], [x, 0, Math.max(low + 0.2, z(x) - 0.24)], 0.5, 0.5, '#5b656b', BRIGHT, 20)
    m.near(() => {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU
        m.box(
          x + Math.cos(a) * 0.52 - 0.02,
          x + Math.cos(a) * 0.52 + 0.02,
          Math.sin(a) * 0.52 - 0.02,
          Math.sin(a) * 0.52 + 0.02,
          low + 0.17,
          low + 0.24,
          '#c3c9cc',
          BRIGHT,
        )
      }
    })
    for (const [a, b] of [
      [-0.1, x - reach - 0.01],
      [x + reach + 0.01, s.long + 0.1],
    ] as const) {
      deck(m, s, z, a, b, 0.14, CONCRETE)
      surface(m, s, z, Math.max(0, a), Math.min(s.long, b))
      for (const e of [-1, 1]) {
        fence(m, z, a, b, e * (s.half - 0.03), 'bars', color)
      }
    }
    m.box(-0.34, 0.1, -s.half - 0.1, s.half + 0.1, -0.6, -0.1, stone(s), BLOCKS).box(
      s.long - 0.1,
      s.long + 0.34,
      -s.half - 0.1,
      s.half + 0.1,
      -0.6,
      -0.1,
      stone(s),
      BLOCKS,
    )
    const p = w.part({ how: 'turn', at: [x, 0, z(x)], far: Math.PI / 2 })
    const flatLine = () => 0
    deck(p, s, flatLine, -reach, reach, 0.1, '#7b8387', PAINT)
    surface(p, s, flatLine, -reach, reach)
    if (s.load === 'feet') {
      planks(p, () => 0.012, -reach, reach, s.half, WOODS)
    }
    const high = over(s) + 0.42
    for (const e of [-1, 1]) {
      const y = e * (s.half + 0.07)
      // Highest over the pier, where all of it hangs when it is open.
      const top = (q: number) => 0.3 + (high - 0.3) * (1 - Math.abs(q) / reach) ** 1.25
      p.sweep(along(flatLine, -reach, reach, y, -0.08), flat(0.1, 0.18), color, PAINT)
      p.sweep(along(top, -reach, reach, y), flat(0.09, 0.09), color, PAINT)
      const n = Math.max(2, Math.round(reach / 0.62))
      for (let i = -n; i <= n; i++) {
        const q = (reach * i) / n
        p.box(q - 0.03, q + 0.03, y - 0.03, y + 0.03, -0.04, top(q), color, PAINT)
        if (i > -n && i <= 0) {
          p.bar([q, y, top(q)], [q - reach / n, y, 0], 0.035, 0.05, color, PAINT)
        }
        if (i < n && i >= 0) {
          p.bar([q, y, top(q)], [q + reach / n, y, 0], 0.035, 0.05, color, PAINT)
        }
      }
      fence(p, flatLine, -reach, reach, e * (s.half - 0.03), 'cable', color)
      for (const q of [-reach, reach]) {
        p.bulb(q, y, 0.36, 0.045, '#ff4a35', 8, 0.3)
      }
    }
    // The cabin sits on a gantry over the middle.
    const y = s.half + 0.07
    p.box(-0.1, 0.1, -y, y, high - 0.08, high + 0.04, color, PAINT).box(
      -0.26,
      0.26,
      -0.24,
      0.24,
      high + 0.04,
      high + 0.09,
      '#59636b',
      PAINT,
    )
    p.box(-0.22, 0.22, -0.2, 0.2, high + 0.09, high + 0.36, '#f3ddb0', [1.5, 0, 11.12, 0]).cone(
      [0, 0, high + 0.36],
      [0, 0, high + 0.54],
      0.38,
      0.04,
      '#8f3b2c',
      [0, 0, 4.5, 0.2],
      4,
    )
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      p.box(u * 0.22 - 0.02, u * 0.22 + 0.02, v * 0.2 - 0.02, v * 0.2 + 0.02, high + 0.09, high + 0.36, color, PAINT)
    }
    p.bulb(0, 0, high + 0.6, 0.06, '#ffd48a', 8, 0.2)
    w.light(x, 0, 0, 2)
    gates(w, s, z, -0.55, s.long + 0.55)
  },
}
export const caliper: Kind = {
  id: 'caliper',
  icon: 'ruler',
  names: ['Vernier Crossing', 'Caliper Bridge (0.02 mm)'],
  loads: ['road', 'feet'],
  long: [3.6, 12],
  deep: [0, 8],
  wet: true,
  opens: true,
  home: { swarf: 6, downtown: 1.8, coast: 0.8, glow: 0.8, else: 0.6 },
  rise: () => 0.05,
  draw: (w, s, z) => {
    const m = w.still
    const y = s.half + 0.17
    const top = over(s) + 0.5
    const [bar, dark] = ['#c0c7cb', '#99a3a9']
    const half = s.long / 2
    abutment(m, s, s.half + 0.1, stone(s), BLOCKS)
    // Two of them, one on each side: the beams up high, the fixed jaws on this bank.
    const beamTo = s.long + 1.1
    for (const e of [-1, 1]) {
      const at = e * y
      m.box(-0.5, beamTo, at - 0.055, at + 0.055, top, top + 0.42, bar, BRIGHT)
      m.box(-0.5, beamTo, at - 0.035, at + 0.035, top + 0.42, top + 0.45, dark, BRIGHT)
      // A hundred lines or so, every tenth with its figure.
      m.near(() => {
        const n = Math.round((s.long + 0.6) / 0.075)
        for (let i = 0; i <= n; i++) {
          const x = 0.1 + i * 0.075
          const h = i % 10 !== 0 ? (i % 5 !== 0 ? 0.09 : 0.13) : 0.18
          const f = at + e * 0.057
          m.quad(
            ...((e < 0
              ? [
                  [x - 0.005, f, top + 0.02],
                  [x + 0.005, f, top + 0.02],
                  [x + 0.005, f, top + 0.02 + h],
                  [x - 0.005, f, top + 0.02 + h],
                ]
              : [
                  [x + 0.005, f, top + 0.02],
                  [x - 0.005, f, top + 0.02],
                  [x - 0.005, f, top + 0.02 + h],
                  [x + 0.005, f, top + 0.02 + h],
                ]) as [V3, V3, V3, V3]),
            '#20272b',
          )
          if (i % 10 === 0 && i < n - 4) {
            digits(m, x + 0.02 * e, at + e * 0.055, top + 0.25, e, String((i / 10) % 10), 0.11)
          }
        }
      })
      m.slab(
        [
          [-0.5, top + 0.45],
          [-0.5, top - 0.1],
          [-0.36, top - 0.5],
          [-0.3, -0.35],
          [0, -0.35],
          [0.03, 0.2],
          [0.03, top],
          [0.35, top],
          [0.35, top + 0.42],
          [0.1, top + 0.45],
          [0.02, top + 0.95],
          [-0.05, top + 0.95],
          [-0.2, top + 0.45],
        ],
        at - 0.09,
        at + 0.09,
        dark,
        BRIGHT,
        { edge: bar },
      )
      m.box(-0.55, 0.1, at - 0.15, at + 0.15, -0.6, -0.3, CONCRETE, SMOOTH)
      // The beam rests on a post at the far bank, well behind the jaw.
      m.box(
        beamTo - 0.16,
        beamTo - 0.02,
        at - 0.07,
        at + 0.07,
        Math.min(-0.3, s.down(beamTo - 0.09, at).z - 0.2),
        top,
        '#59636b',
        PAINT,
      )
      m.box(
        beamTo - 0.3,
        beamTo + 0.12,
        at - 0.14,
        at + 0.14,
        Math.min(-0.3, s.down(beamTo - 0.09, at).z - 0.3),
        0.02,
        CONCRETE,
        SMOOTH,
      )
    }
    // This half of the deck stays; the other slides in under it with the jaw.
    deck(m, s, z, -0.05, half, 0.07, '#6d777d', PAINT)
    surface(m, s, z, 0, half)
    if (s.load === 'feet') {
      planks(m, (x) => z(x) + 0.012, 0, half, s.half, WOODS)
    }
    for (const e of [-1, 1]) {
      m.sweep(along(z, 0, half, e * (s.half + 0.02), -0.06), flat(0.08, 0.16), dark, BRIGHT)
      for (const x of [half * 0.55, half - 0.05]) {
        m.box(x - 0.03, x + 0.03, e * y - 0.03, e * y + 0.03, z(x) - 0.08, top + 0.02, dark, BRIGHT)
      }
      fence(m, z, 0, half, e * (s.half - 0.03), 'cable', '#59636b')
    }
    const p = w.part({ how: 'slide', at: [s.long, 0, 0], far: -(half - 0.12) })
    const own = (x: number) => z(s.long + x)
    const low = (x: number) => own(x) - 0.012
    deck(p, s, low, -half + 0.01, 0.02, 0.06, '#6d777d', PAINT)
    p.near(() => surface(p, s, low, -half + 0.01, 0.02))
    if (s.load === 'feet') {
      planks(p, low, -half, 0, s.half * 0.98, WOODS)
    }
    for (const e of [-1, 1]) {
      const at = e * y
      p.slab(
        [
          [-0.62, top - 0.06],
          [-0.05, top - 0.06],
          [-0.02, 0.2],
          [0, -0.2],
          [0.3, -0.2],
          [0.36, top - 0.5],
          [0.5, top - 0.12],
          [0.5, top + 0.5],
          [0.24, top + 0.5],
          [0.06, top + 0.95],
          [-0.02, top + 0.95],
          [-0.1, top + 0.5],
          [-0.62, top + 0.5],
        ],
        at - 0.1,
        at + 0.1,
        '#a9b2b7',
        BRIGHT,
        { edge: bar },
      )
      // The display says how wide it is here. It is right, too.
      const f = at + e * 0.102
      p.box(-0.56, 0.02, Math.min(f, f + e * 0.05), Math.max(f, f + e * 0.05), top + 0.02, top + 0.4, '#2b3338', PAINT)
      p.box(
        -0.52,
        -0.02,
        Math.min(f, f + e * 0.054),
        Math.max(f, f + e * 0.054),
        top + 0.14,
        top + 0.36,
        '#b9d6c0',
        lamp(1.6, 0.35),
      )
      digits(p, -0.27, f + e * 0.055, top + 0.18, e, s.size, 0.13, '#12201a')
      p.cone([0.3, at, top + 0.5], [0.3, at, top + 0.64], 0.09, 0.09, '#59636b', [0, 0, 4.4, 0.5], 12)
      p.rod([0.42, at - 0.12, top - 0.14], [0.42, at + 0.12, top - 0.14], 0.12, '#59636b', BRIGHT, 14)
      p.bulb(-0.27, at, top + 0.55, 0.05, '#ff4a35', 8, 0.3)
      for (const x of [-0.45, -half + 0.3]) {
        p.box(x - 0.03, x + 0.03, at - 0.03, at + 0.03, own(x) - 0.08, top + 0.02, dark, BRIGHT)
      }
      p.sweep(along(low, -half + 0.02, 0, e * (s.half + 0.02), -0.09), flat(0.06, 0.12), dark, BRIGHT)
      fence(p, own, -half + 0.4, 0, e * (s.half - 0.08), 'cable', '#59636b')
    }
    for (const x of [0.4, half, s.long - 0.4]) {
      w.light(x, 0, z(x), 1.5)
    }
    gates(w, s, z, -0.75, s.long + 0.75)
  },
}
export const girder: Kind = {
  id: 'girder',
  icon: 'bridge',
  names: ['Plain Vanilla Overpass', 'As-Drawn Overpass'],
  loads: ['road', 'feet', 'rail'],
  long: [1.2, 40],
  deep: [0, 90],
  home: { else: 0.12 },
  rise: (t, s) => (s.load === 'rail' ? 0 : sin2(Math.min(0.3, s.long * 0.03))(t)),
  legs: (s) => ({ ways: s.long > 7 ? steps(s, 5) : [[]], pair: false, wide: 0.3 }),
  draw: (w, s, z) => {
    const m = w.still
    deck(m, s, z, 0, s.long, 0.12, CONCRETE)
    for (const e of [-0.6, 0.6]) {
      m.sweep(along(z, 0, s.long, e * s.half, -0.24), flat(0.16, 0.24), '#9b978d', SMOOTH)
    }
    for (const x of w.at) {
      pier(w, s, x, 0.3, s.half * 1.5, z(x) - 0.34)
    }
    abutment(m, s)
    if (s.load === 'rail' && !s.laid) {
      track(m, z, 0, s.long)
    }
    fences(m, s, z, 0, s.long, 'bars', '#7f8685')
    if (s.load !== 'rail') {
      lamps(w, s, z, 0.4, s.long - 0.4)
    }
  },
}
