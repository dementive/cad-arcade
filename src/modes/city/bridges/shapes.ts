import { BLOCKS, MATTE, METAL, SMOOTH, type Style } from '../render/kit'
import { flat, type Model, type V2, type V3 } from './model'
import type { Span, Works } from './span'

/* The pieces that bridges have in common: decks, railings, piers with a foot, arches, and lamps. */

export const STONE = '#a99f8e'
export const PALE = '#c4bba9'
export const CONCRETE = '#a9a69d'
export const WOOD = '#8a6844'
export const DARK = '#5e4630'
export const IRON = '#3a4046'
export const BRIGHT: Style = [0, 0, 0.3, 0.78]
export const PAINT: Style = [0, 0, 0.42, 0.12]
export const GLASS: Style = [0, 0, 0.06, 0.35]
/** The road lies this far over the pavement's own zero, and the deck under both. */
const UNDER = 0.02

export type Line = (x: number) => number
/** Points along the deck. */
export const along = (z: Line, x0: number, x1: number, y = 0, up = 0, step = 0.45): Array<V3> => {
  const n = Math.max(1, Math.ceil((x1 - x0) / step))
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const x = x0 + ((x1 - x0) * i) / n
    return [x, y, z(x) + up]
  })
}
/** A pillar is at most this many times as high as it is thick: more is a pencil. */
export const SLENDER = 26
/** How thick a pier has to be on a gap this deep: at least `base`, and stout enough for its height. */
export const stout = (s: Pick<Span, 'deep'>, base: number) => Math.max(base, Math.min(s.deep, 40) / (SLENDER - 3))

/** A slab with its top just under the road, or, for feet, with its top to walk on. */
export const deck = (
  m: Model,
  s: Span,
  z: Line,
  x0: number,
  x1: number,
  thick: number,
  color: string,
  style: Readonly<Style> = SMOOTH,
  half = s.half,
) => {
  const top = s.load === 'road' || s.load === 'rail' ? -UNDER : 0
  return m.sweep(
    along(z, x0, x1),
    [
      [-half, top - thick],
      [half, top - thick],
      [half, top],
      [-half, top],
    ],
    color,
    style,
  )
}
/** Planks across, one by one. */
export const planks = (
  m: Model,
  z: Line,
  x0: number,
  x1: number,
  half: number,
  colors: Array<string>,
  seed = 0,
  wide = 0.15,
  gap = 0.02,
) => {
  const n = Math.max(1, Math.round((x1 - x0) / wide))
  const w = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const [a, b] = [x0 + i * w + gap / 2, x0 + (i + 1) * w - gap / 2]
    const r = Math.sin((i + seed) * 12.9898) * 43758.5453
    const t = r - Math.floor(r)
    const e = half * (0.97 + 0.05 * t)
    m.sweep(
      [
        [a, 0, z(a) - 0.025],
        [b, 0, z(b) - 0.025],
      ],
      flat(e * 2, 0.05),
      colors[Math.floor(t * colors.length)]!,
      MATTE,
    )
  }
}
/** The road itself, for a deck that moves: on one that stands still the ground builder draws it. */
export const surface = (m: Model, s: Span, z: Line, x0: number, x1: number) => {
  if (s.load !== 'road') {
    return
  }
  const w = s.road !== 0 ? s.road : s.half
  m.sweep(
    along(z, x0, x1),
    [
      [-w, -UNDER],
      [w, -UNDER],
      [w, 0],
      [-w, 0],
    ],
    '#46474a',
    [0, 0, 0.9, 0],
    { open: true },
  )
  if (s.road !== 0) {
    for (const y of [-1, 1]) {
      m.sweep(
        along(z, x0, x1, (y * (s.road + s.half)) / 2, 0.013),
        flat(s.half - s.road, 0.026),
        '#aaa69d',
        [0, 0, 0.9, 0],
      )
    }
  }
  if (s.road !== 0) {
    m.near(() => {
      for (let x = x0 + 0.25; x < x1 - 0.5; x += 1.5) {
        m.bar([x, 0, z(x) + 0.004], [x + 0.7, 0, z(x + 0.7) + 0.004], 0.035, 0.006, '#e8e6df')
      }
    })
  }
}

type Fence = 'bars' | 'mesh' | 'wood' | 'stone' | 'glass' | 'cable'
/** Something to hold on to, on the outside of the deck. */
export const fence = (
  m: Model,
  z: Line,
  x0: number,
  x1: number,
  y: number,
  what: Fence,
  color: string,
  style: Readonly<Style> = PAINT,
  high = 0.23,
) => {
  if (x1 - x0 < 0.2) {
    return
  }
  const step = what === 'stone' ? 1.1 : what === 'cable' ? 0.7 : 0.5
  const n = Math.max(1, Math.round((x1 - x0) / step))
  const at = (i: number) => x0 + ((x1 - x0) * i) / n
  if (what === 'stone') {
    m.sweep(along(z, x0, x1, y, high * 0.43), flat(0.1, high * 0.86), color, style)
    m.sweep(along(z, x0, x1, y, high * 0.93), flat(0.15, high * 0.16), PALE, SMOOTH)
    return
  }
  const post = what === 'wood' ? 0.05 : 0.03
  for (let i = 0; i <= n; i++) {
    m.box(
      at(i) - post / 2,
      at(i) + post / 2,
      y - post / 2,
      y + post / 2,
      z(at(i)) - 0.03,
      z(at(i)) + high,
      color,
      style,
    )
  }
  m.sweep(along(z, x0, x1, y, high), flat(what === 'wood' ? 0.07 : 0.05, 0.03), color, style)
  if (what === 'glass') {
    m.sweep(along(z, x0, x1, y, high * 0.5), flat(0.012, high * 0.82), '#9fc6cf', GLASS)
    return
  }
  m.near(() => {
    if (what === 'bars') {
      for (let i = 0; i < n * 5; i++) {
        const x = x0 + ((x1 - x0) * (i + 0.5)) / (n * 5)
        m.box(x - 0.006, x + 0.006, y - 0.006, y + 0.006, z(x), z(x) + high, color, style)
      }
    } else {
      for (const h of what === 'cable' ? [0.25, 0.5, 0.75] : [0.36, 0.7]) {
        m.sweep(along(z, x0, x1, y, high * h), flat(0.014, what === 'wood' ? 0.035 : 0.014), color, style, {
          open: true,
        })
      }
    }
    if (what === 'wood') {
      for (let i = 0; i < n; i += 2) {
        m.bar([at(i), y, z(at(i)) + 0.03], [at(i + 1), y, z(at(i + 1)) + high - 0.03], 0.02, 0.03, color, style)
      }
    }
  })
}
/** Both sides of it. */
export const fences = (
  m: Model,
  s: Span,
  z: Line,
  x0: number,
  x1: number,
  what: Fence,
  color: string,
  style?: Readonly<Style>,
  high?: number,
) => {
  for (const y of [-1, 1]) {
    fence(m, z, x0, x1, y * (s.half - 0.03), what, color, style, high)
  }
}

/** Lamps on both sides, in turn. */
export const lamps = (
  w: Works,
  s: Span,
  z: Line,
  x0: number,
  x1: number,
  color = IRON,
  high = 0.62,
  step = 2.6,
  y = s.half - 0.03,
) => {
  const n = Math.max(1, Math.round((x1 - x0) / step))
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    const side = i % 2 !== 0 ? 1 : -1
    w.still
      .box(x - 0.018, x + 0.018, side * y - 0.018, side * y + 0.018, z(x), z(x) + high, color, PAINT)
      .bulb(x, side * y, z(x) + high + 0.03, 0.055, '#ffdfa4', 7)
    w.light(x, side * y * 0.6, z(x), 1.5)
  }
}

/**
 * What a pier or a leg stands on: a stepped footing on the ground, a pier with a cutwater in water. `w` along the bridge, `d` across it.
 * Gives back how high up the shaft can start.
 */
export const foot = (
  w: Works,
  s: Span,
  x: number,
  y: number,
  along_: number,
  d: number,
  color = CONCRETE,
  style: Readonly<Style> = SMOOTH,
) => {
  const { z: ground, on } = s.down(x, y)
  // A pier is as thick as it is along the bridge; a tower leg, in a pair, is as wide as its footing.
  w.leg(x, y, ground, on, y !== 0 ? Math.max(along_, d) + 0.3 : along_)
  // Over next to nothing it is dug in, or it would come up through the deck.
  const z = Math.min(ground, on === 'water' ? -0.12 : -0.36)
  const m = w.still
  if (on === 'water') {
    // A point up the stream and one down it, a cap over the highest water, and a wet line round it.
    const [a, b] = [along_ / 2 + 0.07, d / 2 + 0.05]
    const boat = (g: number): Array<V2> => [
      [-a - g, -b],
      [0, -b - a * 1.5 - g],
      [a + g, -b],
      [a + g, b],
      [0, b + a * 1.5 + g],
      [-a - g, b],
    ]
    const stand = (g: number, z0: number, z1: number, c: string, st: Readonly<Style>) =>
      m.at(x, y, 0, 0, () => {
        const p = boat(g)
        for (let i = 0; i < 6; i++) {
          const [[px, py], [qx, qy]] = [p[i]!, p[(i + 1) % 6]!]
          m.quad([px, py, z0], [qx, qy, z0], [qx, qy, z1], [px, py, z1], c, st)
        }
        for (let i = 1; i < 5; i++) {
          m.tri([...p[0]!, z1], [...p[i]!, z1], [...p[i + 1]!, z1], c, st)
        }
      })
    const top = Math.min(z + 0.34, s.deep > 1 ? 0 : -0.2)
    stand(0.02, z - 0.5, z + 0.05, '#6f7a68', style)
    stand(0, z + 0.05, top, color, style)
    stand(0.035, top, top + 0.05, PALE, SMOOTH)
    return top + 0.05
  }
  const [a, b] = [along_ / 2, d / 2]
  m.box(x - a - 0.16, x + a + 0.16, y - b - 0.16, y + b + 0.16, z - 0.5, z + 0.08, color, style)
  m.box(x - a - 0.07, x + a + 0.07, y - b - 0.07, y + b + 0.07, z + 0.08, z + 0.2, PALE, SMOOTH)
  return z + 0.18
}
/** A wall across the way, down to whatever is there. */
export const pier = (
  w: Works,
  s: Span,
  x: number,
  thick: number,
  wide: number,
  top: number,
  color = CONCRETE,
  style: Readonly<Style> = SMOOTH,
  splay = 0,
) => {
  const z = foot(w, s, x, 0, thick * (1 + splay), wide, color, style)
  if (top <= z) {
    return
  }
  const [a, b] = [thick / 2, wide / 2]
  const g = splay * a
  const m = w.still
  const v = (i: number, up: boolean): V3 => {
    const [u = 0, t = 0] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ][i]!
    return [x + u * (a + (up ? 0 : g)), t * (b + (up ? 0 : g * 0.6)), up ? top : z - 0.02]
  }
  for (let i = 0; i < 4; i++) {
    m.quad(v(i, false), v((i + 1) % 4, false), v((i + 1) % 4, true), v(i, true), color, style)
  }
  m.box(x - a - 0.06, x + a + 0.06, -b - 0.06, b + 0.06, top - 0.02, top + 0.06, PALE, SMOOTH)
}
/** Where the deck comes to rest on the bank: a block let into the ground, with a bearing. */
export const abutment = (
  m: Model,
  s: Span,
  wide = s.half,
  color = CONCRETE,
  style: Readonly<Style> = SMOOTH,
  deep = 0.5,
) => {
  for (const [x0, x1] of [
    [-0.34, 0.12],
    [s.long - 0.12, s.long + 0.34],
  ] as const) {
    m.box(x0, x1, -wide - 0.12, wide + 0.12, -deep, -UNDER - 0.004, color, style)
  }
}
/** A pillar where the bridge begins. */
export const pillar = (
  m: Model,
  x: number,
  y: number,
  z: number,
  high: number,
  wide: number,
  color: string,
  style: Readonly<Style> = BLOCKS,
  light = true,
) => {
  m.box(x - wide / 2, x + wide / 2, y - wide / 2, y + wide / 2, z - 0.3, z + high, color, style)
  m.box(
    x - wide / 2 - 0.035,
    x + wide / 2 + 0.035,
    y - wide / 2 - 0.035,
    y + wide / 2 + 0.035,
    z + high,
    z + high + 0.05,
    PALE,
    SMOOTH,
  )
  if (light) {
    m.bulb(x, y, z + high + 0.11, 0.075, '#ffdf9f', 7)
  }
}

/** Part of a circle that starts at `x0` and ends at `x1`, both at height `low`, and goes up to `high`. */
export const arc = (x0: number, x1: number, low: number, high: number, n = 16): Array<V2> => {
  const [w, h] = [(x1 - x0) / 2, high - low]
  const r = (w * w + h * h) / (2 * h)
  const a = Math.asin(Math.min(1, w / r)) * (h > w ? -1 : 1)
  const top = h > w ? Math.PI - Math.abs(a) : a
  return Array.from({ length: n + 1 }, (_, i): V2 => {
    const t = -top + (2 * top * i) / n
    return [(x0 + x1) / 2 + Math.sin(t) * r, high - r + Math.cos(t) * r]
  })
}
/**
 * A wall with arches in it. `at`: where the piers are, `thick` each; `spring`: the height where an arch starts, `crown`: where it ends.
 * The ring of every arch stands out a little, with a keystone.
 */
export const arcade = (
  m: Model,
  z: Line,
  x0: number,
  x1: number,
  arches: Array<[number, number]>,
  low: Line,
  spring: number,
  crown: (i: number) => number,
  half: number,
  color: string,
  style: Readonly<Style>,
  o: { ring?: string | undefined; cap?: number | undefined } = {},
) => {
  const top = along(z, x0, x1, 0, -(o.cap ?? UNDER)).map(([x, , h]): V2 => [x, h])
  const under: Array<V2> = [[x1, low(x1)]]
  for (const [i, [a, b]] of [...arches.entries()].reverse()) {
    const line = arc(a, b, spring, crown(i)).reverse()
    under.push([b, low(b)], ...line, [a, low(a)])
  }
  under.push([x0, low(x0)])
  const clean = under.filter((p, i) => i === 0 || Math.hypot(p[0] - under[i - 1]![0], p[1] - under[i - 1]![1]) > 1e-3)
  m.slab([...top, ...clean], -half, half, color, style, { edge: color, edgeStyle: style })
  arches.forEach(([a, b], i) => {
    const wide = Math.min(0.17, 0.07 + (b - a) * 0.025)
    const inner = arc(a, b, spring, crown(i), 14)
    const outer = arc(a - wide * 0.8, b + wide * 0.8, spring, crown(i) + wide, 14)
    m.slab([...inner, ...outer.reverse()], -half - 0.025, half + 0.025, o.ring ?? PALE, SMOOTH)
    const [x, h] = [(a + b) / 2, crown(i)]
    for (const y of [-1, 1]) {
      m.slab(
        [
          [x - 0.045, h - 0.02],
          [x + 0.045, h - 0.02],
          [x + 0.075, h + wide + 0.05],
          [x - 0.075, h + wide + 0.05],
        ],
        y * (half + 0.02) - 0.03,
        y * (half + 0.02) + 0.03,
        o.ring ?? PALE,
        SMOOTH,
      )
    }
  })
}
/** A cable from one top to the next that sags to `low`, and what hangs from it. */
export const hang = (
  m: Model,
  a: V3,
  b: V3,
  low: number,
  r: number,
  color: string,
  style: Readonly<Style>,
  o: {
    z?: Line | undefined
    step?: number | undefined
    bulbs?: boolean | undefined
    from?: number | undefined
    to?: number | undefined
  } = {},
) => {
  const n = Math.max(6, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5))
  // A parabola through both ends with its lowest point at `low`.
  const [p, q] = [Math.sqrt(Math.max(0, a[2] - low)), Math.sqrt(Math.max(0, b[2] - low))]
  const at = (t: number): V3 => {
    const v = t * (p + q) - p
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, low + v * v]
  }
  m.tube(
    Array.from({ length: n + 1 }, (_, i) => at(i / n)),
    r,
    color,
    style,
    6,
  )
  const line = o.z
  if (line) {
    const k = Math.max(2, Math.round((b[0] - a[0]) / (o.step ?? 0.55)))
    for (let i = 1; i < k; i++) {
      const [x, y, z] = at(i / k)
      if (z - line(x) > 0.05) {
        m.box(x - 0.011, x + 0.011, y - 0.011, y + 0.011, line(x) - 0.04, z, color, style)
      }
      if (o.bulbs) {
        m.bulb(x, y, z + r, 0.036, '#ffe2a8', 5, 0.12)
      }
    }
  }
  return at
}
/** Rails and sleepers. */
export const track = (m: Model, z: Line, x0: number, x1: number) => {
  for (let x = x0 + 0.1; x < x1; x += 0.4) {
    m.box(x - 0.045, x + 0.045, -0.33, 0.33, z(x) - 0.01, z(x) + 0.03, '#6a5140')
  }
  for (const y of [-0.2, 0.2]) {
    m.sweep(along(z, x0, x1, y, 0.055), flat(0.045, 0.05), '#c3c7cc', METAL)
  }
}
export const WOODS = ['#8a6844', '#94724d', '#7f5f3e', '#9a7a55']
