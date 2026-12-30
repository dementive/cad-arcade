/* Stone bridges: arch bridges, viaducts and aqueducts. */
import { BLOCKS, SMOOTH, type Style } from '../render/kit'
import { flat, type Model } from './model'
import { along, arcade, fences, foot, lamps, type Line, PALE, pillar, stout, track } from './shapes'
import type { Kind, Span, Works } from './span'
import { sin2, steps, stone } from './kind-tools'

// ---------------------------------------------------------------- stone

/** Arches over `n` openings with piers between them; the last ones rest on the banks. */
const arches = (
  w: Works,
  s: Span,
  z: Line,
  thick: number,
  o: {
    style?: Readonly<Style> | undefined
    half?: number | undefined
    cap?: number | undefined
    high?: number | undefined
  } = {},
) => {
  const at = [0, ...w.at, s.long]
  const gaps = at
    .slice(1)
    .map((x, i): [number, number] => [
      at[i]! + (i !== 0 ? thick / 2 : 0.05),
      x - (i + 2 < at.length ? thick / 2 : 0.05),
    ])
  const half = o.half ?? s.half + 0.05
  const color = stone(s)
  // As round as there is room for, and never lower than the feet.
  const crown = (i: number) => {
    const [a, b] = gaps[i]!
    return Math.min(z(a), z(b), z((a + b) / 2)) - (o.high ?? 0.15)
  }
  const narrow = Math.min(...gaps.map(([a, b]) => (b - a) / 2))
  const least = Math.min(...gaps.map((_, i) => crown(i)))
  const spring = Math.max(-s.deep + 0.04, least - narrow)
  const feet = w.at.map((x) => foot(w, s, x, 0, thick, half * 2 - 0.1, color, BLOCKS))
  const floor = (x: number) => {
    const i = w.at.findIndex((q) => Math.abs(q - x) < thick)
    return i >= 0 ? Math.min(spring, feet[i]! - 0.05) : Math.min(spring, -0.35)
  }
  arcade(w.still, z, -0.3, s.long + 0.3, gaps, floor, spring, crown, half, color, o.style ?? BLOCKS, { cap: o.cap })
  corbels(w.still, s, spring, half, color)
  return { spring, half, color }
}
/** The outer arches come out of the wall on a stone that sticks out of it. */
const corbels = (m: Model, s: Span, spring: number, half: number, color: string) => {
  if (s.deep < 0.6) {
    return
  }
  for (const [x, k] of [
    [0, 1],
    [s.long, -1],
  ] as const) {
    m.box(
      Math.min(x - k * 0.3, x + k * 0.16),
      Math.max(x - k * 0.3, x + k * 0.16),
      -half - 0.05,
      half + 0.05,
      spring - 0.07,
      spring + 0.02,
      PALE,
      SMOOTH,
    )
    m.slab(
      [
        [x - k * 0.3, spring - 0.07],
        [x + k * 0.12, spring - 0.07],
        [x, spring - 0.42],
        [x - k * 0.3, spring - 0.42],
      ],
      -half,
      half,
      color,
      BLOCKS,
    )
  }
}
export const stoneBridge: Kind = {
  id: 'stone',
  icon: 'bridge',
  names: ['Old Burr Bridge', 'Deburred Bridge', 'Broken Edge Bridge'],
  loads: ['feet', 'road'],
  long: [2.2, 17],
  deep: [0, 7],
  home: {
    downtown: 1,
    alps: 1.4,
    desert: 0.8,
    coast: 1.2,
    autumn: 1.2,
    highland: 1.8,
    swamp: 0.6,
    savanna: 0.7,
    redwood: 0.6,
    rice: 0.7,
    blossom: 0.8,
    jungle: 0.7,
    volcano: 0.8,
    tundra: 0.6,
    swarf: 0.15,
  },
  rise: (t, s) => sin2(Math.min(s.load === 'feet' ? 0.75 : 0.5, s.long * (s.load === 'feet' ? 0.09 : 0.05)))(t),
  legs: (s) => ({ ways: s.long < 4.6 && s.deep < 5 ? [[]] : steps(s, 3.6), pair: false, wide: 0.42 }),
  draw: (w, s, z) => {
    arches(w, s, z, 0.42)
    const m = w.still
    const c = stone(s)
    if (s.load === 'feet') {
      m.sweep(along(z, 0, s.long), flat(s.half * 2, 0.02), '#b7ad9b', BLOCKS)
    }
    fences(m, s, z, 0, s.long, 'stone', c, BLOCKS, 0.24)
    for (const x of [0.09, s.long - 0.09]) {
      for (const y of [-1, 1]) {
        pillar(m, x, y * (s.half - 0.03), z(x), 0.34, 0.18, c)
      }
    }
    w.light(0, 0, 0)
    w.light(s.long, 0, 0)
    if (s.long > 6) {
      lamps(w, s, z, 1.6, s.long - 1.6)
    }
    // What lives in the joints.
    if (s.biome !== 'desert' && s.biome !== 'volcano') {
      for (let i = 0; i < s.long * 1.3; i++) {
        w.leaf(
          s.rng.range(0, s.long),
          s.rng.pick([-1, 1]) * (s.half + 0.06),
          s.rng.range(-0.3, -0.02),
          s.rng.range(0.07, 0.15),
          '#6f8a4c',
        )
      }
    }
  },
}
export const viaduct: Kind = {
  id: 'viaduct',
  icon: 'train',
  names: ['Runout Viaduct', 'Long Parallel Viaduct', 'Step-Over Viaduct'],
  loads: ['road', 'rail', 'feet'],
  long: [9, 60],
  deep: [2.2, 40],
  home: {
    downtown: 0.9,
    alps: 1.5,
    highland: 3,
    autumn: 1.2,
    coast: 1,
    desert: 1,
    savanna: 0.8,
    swarf: 0.3,
    else: 0.8,
  },
  rise: () => 0,
  legs: (s) => ({ ways: steps(s, s.deep > 8 ? 4.4 : 3.1, 4), pair: false, wide: stout(s, 0.5) }),
  draw: (w, s, z) => {
    const { half, color } = arches(w, s, z, stout(s, 0.5), { high: 0.3 })
    const m = w.still
    // Up the piers and out under the wall: a course that sticks out, and one buttress on every pier.
    for (const y of [-1, 1]) {
      m.sweep(along(z, 0, s.long, y * (half + 0.03), -0.09), flat(0.1, 0.07), PALE, SMOOTH)
      for (const x of w.at) {
        m.box(x - 0.13, x + 0.13, y * half - 0.09, y * half + 0.09, Math.max(-s.deep, -6), -0.12, color, BLOCKS)
      }
    }
    fences(m, s, z, 0, s.long, 'stone', color, BLOCKS, 0.2)
    if (s.load === 'rail' && !s.laid) {
      track(m, z, 0, s.long)
    } else {
      lamps(w, s, z, 0.8, s.long - 0.8)
    }
  },
}
export const aqueduct: Kind = {
  id: 'aqueduct',
  icon: 'drop',
  tone: 'sky',
  names: ['Through-Coolant Aqueduct', 'Flood Coolant Aqueduct'],
  loads: ['water'],
  long: [5, 60],
  deep: [1.2, 40],
  home: { desert: 2, coast: 1.4, savanna: 1.4, autumn: 1, else: 1 },
  rise: () => 0,
  // Piers where they can stand; otherwise one arch, out of the walls at each end.
  piered: true,
  bank: 1.6,
  walls: (s) => Math.min(s.deep, s.long * 0.5 + 1),
  legs: (s) => ({ ways: [...steps(s, s.deep > 5 ? 3.4 : 2.4, 4), []], pair: false, wide: stout(s, 0.44) }),
  draw: (w, s) => {
    const m = w.still
    const color = s.biome === 'volcano' ? '#8a7f78' : '#c8ae84'
    // Below, wide arches; on top of them a row of small ones that carries the channel.
    const low = -0.95
    const at = [0, ...w.at, s.long]
    const thick = stout(s, 0.44)
    const gaps = at
      .slice(1)
      .map((x, i): [number, number] => [
        at[i]! + (i !== 0 ? thick / 2 : 0.05),
        x - (i + 2 < at.length ? thick / 2 : 0.05),
      ])
    const wide = Math.min(...gaps.map(([a, b]) => (b - a) / 2))
    const crown = low - 0.2
    const spring = Math.max(-s.deep + 0.05, crown - wide)
    const feet = w.at.map((x) => foot(w, s, x, 0, thick, s.half * 2 + 0.05, color, BLOCKS))
    const floor = (x: number) => {
      const i = w.at.findIndex((q) => Math.abs(q - x) < thick + 0.06)
      return i >= 0 ? Math.min(spring, feet[i]! - 0.05) : Math.min(spring, -1.6)
    }
    arcade(
      m,
      () => low,
      -0.3,
      s.long + 0.3,
      gaps,
      floor,
      spring,
      () => crown,
      s.half + 0.05,
      color,
      BLOCKS,
      { cap: 0 },
    )
    corbels(m, s, spring, s.half + 0.05, color)
    m.box(-0.34, s.long + 0.34, -s.half - 0.1, s.half + 0.1, low - 0.03, low + 0.05, PALE, SMOOTH)
    const n = Math.round(s.long / 0.86)
    const e = s.long / n
    const small = Array.from({ length: n }, (_, i): [number, number] => [i * e + 0.12, (i + 1) * e - 0.12])
    arcade(
      m,
      () => -0.12,
      -0.3,
      s.long + 0.3,
      small,
      () => low + 0.03,
      -0.55,
      () => -0.55 + (e - 0.24) / 2,
      s.half - 0.04,
      color,
      BLOCKS,
      { cap: 0 },
    )
    // The channel: two walls, and water in it that shines.
    for (const y of [-1, 1]) {
      m.box(
        -0.34,
        s.long + 0.34,
        y * (s.half - 0.04) - 0.05,
        y * (s.half - 0.04) + 0.05,
        -0.16,
        0.14,
        color,
        BLOCKS,
      ).box(-0.36, s.long + 0.36, y * (s.half - 0.04) - 0.075, y * (s.half - 0.04) + 0.075, 0.14, 0.18, PALE, SMOOTH)
    }
    m.box(-0.34, s.long + 0.34, -s.half + 0.06, s.half - 0.06, -0.13, 0.08, '#3d8fa6', [0, 0.03, 0.05, 0.25])
    // It comes out of one tank and runs into another, which overflows a little when nobody looks.
    for (const [x, k] of [
      [-0.95, 1],
      [s.long + 0.95, -1],
    ] as const) {
      const [a, b] = [x - 0.62, x + 0.62]
      m.box(a, b, -0.66, 0.66, -0.7, 0.02, color, BLOCKS)
      for (const y of [-0.58, 0.58]) {
        m.box(a, b, y - 0.08, y + 0.08, 0.02, 0.24, color, BLOCKS)
      }
      m.box(x - k * 0.62, x - k * 0.46, -0.58, 0.58, 0.02, 0.24, color, BLOCKS)
      m.box(a - 0.04, b + 0.04, -0.7, -0.48, 0.24, 0.29, PALE, SMOOTH)
        .box(a - 0.04, b + 0.04, 0.48, 0.7, 0.24, 0.29, PALE, SMOOTH)
        .box(x - k * 0.66, x - k * 0.44, -0.5, 0.5, 0.24, 0.29, PALE, SMOOTH)
      m.box(a + 0.05, b - 0.02, -0.52, 0.52, 0.02, 0.1, '#3d8fa6', [0, 0.03, 0.05, 0.25])
      w.light(x, 0, 0, 1.4)
    }
    // Somebody still has to look after it, and it leaks a little.
    for (let i = 0; i < s.long / 2; i++) {
      const x = s.rng.range(0.3, s.long - 0.3)
      const y = s.rng.pick([-1, 1]) * (s.half + 0.06)
      m.near(() =>
        m.box(x - 0.02, x + 0.02, y - 0.01, y + 0.01, low - s.rng.range(0.4, 1.1), low, '#6f8f6a', [0, 0, 0.2, 0]),
      )
      w.leaf(x, y, low - 0.1, 0.13, '#5f8848')
    }
  },
}
