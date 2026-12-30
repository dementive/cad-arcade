import { keysOf, must } from '../../../core/must'
import type { Rng } from '../streets/grid'
import { BARKS, type BarkName } from './bark'
import { type Broad, broad, bush, type Clump, dome, fir, type Fir, palm, type Palm, tuft } from './grow'
import type { CellName } from './leaves'
import { about, add, type Cell, cross, mix, mul, type Plant, smooth, Sprout, TAU, unit, type V } from './sprout'

/* Everything that grows, by name. Colors are the business of whoever plants it; what is here is only how it grows. */

type Cells = Map<CellName, Cell>
export interface Kind {
  /** How wide it is for one of height, and how many different ones there are. */
  w: number
  seeds: number
  leaves: ReadonlyArray<CellName>
  bark?: ReadonlyArray<BarkName>
  /** How high the picture of it for far off is, in pixels. None for what is small enough to be drawn as it is. */
  far?: number
  /** How much of it bends in the wind: 1 for a tree of ordinary wood. */
  soft?: number
  draw: (s: Sprout, c: Get, rng: Rng) => Plant
}
type Get = (n: CellName) => Cell
const bark = (n: BarkName) => BARKS.indexOf(n)
const wide =
  (
    o: Omit<Broad, 'leaf' | 'bark' | 'after'> & {
      bark: BarkName
      leaf: Array<[CellName, number]>
      after?: (s: Sprout, c: Get, joints: Parameters<NonNullable<Broad['after']>>[1], rng: Rng) => void
    },
  ) =>
  (s: Sprout, c: Get) => {
    broad(s, {
      ...o,
      bark: bark(o.bark),
      leaf: o.leaf.map(([n, w]) => [c(n), w]),
      after: o.after && ((q, joints, rng) => must(o.after, 'after')(q, c, joints, rng)),
    })
    return s.finish({ dense: o.dense ?? 0.3, round: o.round ?? 0.5 })
  }
const needle =
  (o: Omit<Fir, 'leaf' | 'bark'> & { bark: BarkName; leaf: Array<[CellName, number]> }) => (s: Sprout, c: Get) => {
    fir(s, { ...o, bark: bark(o.bark), leaf: o.leaf.map(([n, w]) => [c(n), w]) })
    return s.finish({ dense: o.dense ?? 0.4, round: 0.35 })
  }

/** One long leaf that arches over: a blade of steel-hard fiber, or a fern. */
const frond = (
  s: Sprout,
  cell: Cell,
  from: V,
  a: number,
  l: number,
  rise: number,
  sag: number,
  half: number,
  segs = 5,
  fold = 0.12,
  flat = false,
) => {
  let [p, e] = [from, rise]
  const path = [p]
  for (let k = 0; k < segs; k++) {
    p = add(p, about(a, e), l / segs)
    path.push(p)
    e -= (sag / segs) * (0.5 + k / segs)
  }
  s.strip(path, () => half * l, add([0, 0, 1], about(a), 0.02), cell, {
    fold,
    one: flat,
    flexes: [0, 1],
    foot: 0.5,
    ao: 0.9,
    of: [0, 0, 0],
  })
}
/** One stiff blade: narrow, folded, pointed. */
const blade = (s: Sprout, c: Get, from: V, a: number, l: number, rise: number, half: number, sag = 0.7) => {
  let [p, e] = [from, rise]
  const path = [p]
  for (let k = 0; k < 4; k++) {
    p = add(p, about(a, e), l / 4)
    path.push(p)
    e -= (sag / 4) * (0.5 + k / 4)
  }
  s.strip(path, (t) => half * l * (t > 0.9 ? 0.05 : 1 - t ** 2.2 * 0.8), add([0, 0, 1], about(a), 0.02), c('solid'), {
    fold: 0.5,
    flexes: [0, 0.4],
    foot: 0.5,
    ao: 0.9,
    of: [0, 0, 0],
    hue: 0,
  })
}
/** Fine twigs at the ends of bare branches. */
const twigs = (
  s: Sprout,
  c: Get,
  joints: ReadonlyArray<{ p: V; d: V; far: number }>,
  rng: Rng,
  n: number,
  l: number,
) => {
  const ends = joints.filter((j) => j.far < 3 && j.p[2] > 0.25)
  for (let i = 0; i < n; i++) {
    const j = ends[i % ends.length]!
    const go = unit(add(add(j.d, about(rng.range(0, TAU)), 0.5), [0, 0, 1], 0.2))
    const q = l * rng.range(0.75, 1.15)
    s.card(
      add(j.p, j.d, -0.01),
      mul(go, q),
      mul(unit(cross(go, about(rng.range(0, TAU), rng.range(-1, 1)))), q * 0.46),
      c('bare'),
      { of: j.p, flex: 0.6, ao: 0.9, flat: 0.1 },
    )
  }
}
/** Leaves like hands on long stalks, round one point. */
const fans = (
  s: Sprout,
  c: Get,
  rng: Rng,
  top: V,
  n: number,
  stalk: [number, number],
  size: number,
  rise: [number, number],
) => {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const e = rise[0] + (rise[1] - rise[0]) * t
    const d = about(i * 2.4 + rng.range(-0.2, 0.2), e)
    const l = rng.range(...stalk)
    const p = add(top, d, l)
    s.tube([top, add(add(top, d, l * 0.5), [0, 0, 0.01]), p], () => 0.0045, 3, bark('smooth'), {
      flex: [0, 0.6],
      ao: 0.7,
    })
    const q = size * rng.range(0.88, 1.08)
    const at = (t: number): V => add(add(p, about(i * 2.4, e - 0.25), q * (t * 1.9 - 0.6)), [0, 0, 1], -q * 0.5 * t * t)
    s.strip([at(0), at(0.4), at(0.7), at(1)], () => q, add([0, 0, 1], about(i * 2.4), 0.02), c('fan'), {
      of: top,
      flexes: [0.5, 1],
      flat: 0.55,
      fold: 0.38,
      ao: 0.6 + 0.4 * (1 - t),
    })
  }
}
/** Something out of the ground without a stem: every card a whole tuft. */
const grassy =
  (cells: Array<[CellName, number]>, o: Omit<Parameters<typeof tuft>[1], 'cells'>) => (s: Sprout, c: Get) => {
    tuft(s, { ...o, cells: cells.map(([n, w]) => [c(n), w]) })
    return s.finish({ round: 0.7 })
  }
/** A bush out of round clumps. `box`: fills exactly the box it is given. */
const shrub =
  (
    leaf: Array<[CellName, number]>,
    o: {
      clumps: (rng: Rng) => Array<Clump>
      n: number
      size: [number, number]
      droop?: number
      bark?: BarkName
      box?: number
      dense?: number
      hue?: (at: V, rng: Rng) => number
      open?: number
    },
  ) =>
  (s: Sprout, c: Get) => {
    bush(s, { ...o, clumps: o.clumps(s.rng), leaf: leaf.map(([n, w]) => [c(n), w]), bark: o.bark && bark(o.bark) })
    return s.finish({ dense: o.dense ?? 0.3, round: 0.5, box: o.box })
  }
const head =
  (
    cell: CellName,
    o: Omit<Palm, 'leaf' | 'bark'> & { bark?: BarkName; box?: number },
    more?: (s: Sprout, c: Get, top: V) => void,
  ) =>
  (s: Sprout, c: Get) => {
    const top = palm(s, { ...o, leaf: c(cell), bark: o.bark && bark(o.bark) })
    more?.(s, c, top)
    return s.finish({ dense: 0.12, box: o.box })
  }
/** Curtains of moss, strands or roots from the boughs of a tree. */
const hangs =
  (cell: CellName, n: number, long: [number, number], half: number, low: number, hue = 0) =>
  (s: Sprout, c: Get, joints: ReadonlyArray<{ p: V; far: number }>, rng: Rng) => {
    const from = joints.filter((j) => j.p[2] > low && j.far < 5)
    for (let i = 0; i < n; i++) {
      const { p } = rng.pick(from)
      const l = Math.min(p[2] - 0.05, rng.range(...long))
      const a = about(rng.range(0, TAU))
      const o = Math.hypot(p[0], p[1])
      const w = (k: number): [number, number] => [(p[0] / (o + 0.05)) * k * l, (p[1] / (o + 0.05)) * k * l]
      s.strip(
        [p, add(p, [...w(0.13), -0.45 * l]), add(p, [...w(0.17), -l])],
        () => half * rng.range(0.85, 1.1),
        a,
        c(cell),
        { one: true, flexes: [0.4, 1.3], hue, of: p, flat: 0.25 },
      )
    }
  }
const ring = (n: number, fn: (a: number, i: number) => void, from = 0) => {
  for (let i = 0; i < n; i++) {
    fn(from + (i / n) * TAU, i)
  }
}
/** Clumps in flat layers, the way old pines and acacias carry theirs. */
const layers = (
  rng: Rng,
  list: ReadonlyArray<readonly [z: number, reach: number, r: number, n: number]>,
  flat = 0.34,
): Array<Clump> =>
  list.flatMap(([z, reach, r, n]) => {
    const from = rng.range(0, TAU)
    return Array.from({ length: n }, (_, i): Clump => {
      const a = from + (i / n) * TAU + rng.range(-0.3, 0.3)
      const q = n === 1 ? reach * rng.next() * 0.4 : reach * rng.range(0.8, 1.15)
      return {
        at: [Math.cos(a) * q, Math.sin(a) * q, z + rng.range(-0.025, 0.025)],
        r: r * rng.range(0.85, 1.18),
        h: r * flat,
      }
    })
  })
/** A round thing on a path: arms of a cactus, tree-high candles. */
const candle = (s: Sprout, path: Array<V>, r: number, sides: number, layer: number, ribs = 0) => {
  const end = path[path.length - 1]!
  const d = unit(add(end, path[path.length - 2]!, -1))
  const cap = [0.3, 0.6, 0.9, 1.2, 1.5]
  const wide = [...path.map(() => 1), ...cap.map((q) => Math.cos(q))]
  s.tube(
    [...path, ...cap.map((q) => add(end, d, r * 1.15 * Math.sin(q)))],
    (t) => r * wide[Math.round(t * (wide.length - 1))]!,
    sides,
    layer,
    { flex: [0, 0.05], tile: 0.3, flare: ribs !== 0 ? (a) => 1 + 0.1 * Math.cos(a * ribs) : undefined },
  )
}
const curve = (a: V, b: V, c: V, n: number): Array<V> =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    return mix(mix(a, b, t), mix(b, c, t), t)
  })
const sprinkle = (share: number) => (_: V, rng: Rng) => (rng.chance(share) ? 1 : 0)

export const KINDS = {
  // ---------------------------------------------------------------- broad leaves
  oak: {
    w: 1.02,
    seeds: 3,
    leaves: ['oak'],
    bark: ['ridged'],
    far: 88,
    draw: wide({
      bark: 'ridged',
      leaf: [['oak', 1]],
      r: 0.034,
      fork: 0.17,
      lead: 0.5,
      bend: 0.02,
      lean: 0.03,
      gnarl: 0.3,
      up: 0.03,
      size: [0.13, 0.062],
      cards: 1700,
      aims: 520,
      droop: 0.1,
      tile: 0.075,
      clumps: (rng) => dome(rng, 19, 0.56, 0.52, 0.43, 0.15, { low: 0.75, flat: 0.68 }),
    }),
  },
  /** The one that is as high as a tower: a house fits on it. */
  giant: {
    w: 1.12,
    seeds: 1,
    leaves: ['small'],
    bark: ['ridged'],
    far: 150,
    soft: 0.3,
    draw: wide({
      bark: 'ridged',
      leaf: [['small', 1]],
      r: 0.062,
      flare: 1.5,
      fins: 9,
      fork: 0.38,
      lead: 0.42,
      bend: 0.002,
      lean: 0,
      gnarl: 0.24,
      up: 0.04,
      step: 0.036,
      size: [0.06, 0.029],
      cards: 5600,
      aims: 1000,
      droop: 0.12,
      dense: 0.24,
      tile: 0.085,
      clumps: (rng) => dome(rng, 34, 0.68, 0.55, 0.33, 0.12, { low: 0.62, flat: 0.62 }),
      after: (s, _c, _j, rng) =>
        ring(
          12,
          (a, i) => {
            const w = rng.range(-0.5, 0.5)
            const r = rng.range(0.17, 0.3)
            s.tube(
              Array.from({ length: 8 }, (_, q): V => {
                const t = q / 7
                const b = a + w * t * t + 0.12 * Math.sin(t * 7 + i)
                const d = 0.05 + (r - 0.05) * t
                return [Math.cos(b) * d, Math.sin(b) * d, 0.05 * (1 - t) ** 3 + 0.006 - 0.022 * t * t]
              }),
              (t) => 0.019 * (1 - 0.72 * t),
              6,
              bark('ridged'),
              { tile: 0.085 },
            )
          },
          rng.range(0, 1),
        ),
    }),
  },
  maple: {
    w: 0.86,
    seeds: 3,
    leaves: ['maple'],
    bark: ['ridged'],
    far: 88,
    draw: wide({
      bark: 'ridged',
      leaf: [['maple', 1]],
      r: 0.03,
      fork: 0.2,
      lead: 0.72,
      bend: 0.014,
      gnarl: 0.18,
      up: 0.1,
      size: [0.12, 0.06],
      cards: 1650,
      aims: 500,
      droop: 0.12,
      tile: 0.07,
      hue: (p, rng) => smooth(0.35, 1.05, p[2] + rng.range(-0.3, 0.3)),
      clumps: (rng) => dome(rng, 18, 0.57, 0.44, 0.43, 0.145, { low: 0.72, flat: 0.8 }),
    }),
  },
  birch: {
    w: 0.42,
    seeds: 3,
    leaves: ['birch'],
    bark: ['birch'],
    far: 88,
    draw: wide({
      bark: 'birch',
      leaf: [['birch', 1]],
      r: 0.017,
      fork: 0.26,
      lead: 0.9,
      bend: 0.018,
      lean: 0.05,
      gnarl: 0.16,
      up: 0.16,
      size: [0.088, 0.044],
      cards: 1050,
      aims: 380,
      droop: 0.45,
      tile: 0.09,
      twigs: 0.2,
      dense: 0.2,
      flare: 0.35,
      clumps: (rng) => dome(rng, 15, 0.62, 0.2, 0.38, 0.085, { low: 0.85, flat: 1.1 }),
    }),
  },
  beech: {
    w: 0.9,
    seeds: 2,
    leaves: ['beech'],
    bark: ['smooth'],
    far: 88,
    draw: wide({
      bark: 'smooth',
      leaf: [['beech', 1]],
      r: 0.034,
      fork: 0.22,
      lead: 0.5,
      bend: 0.012,
      gnarl: 0.16,
      up: 0.1,
      size: [0.12, 0.058],
      cards: 1700,
      aims: 520,
      droop: 0.06,
      tile: 0.12,
      hue: (p, rng) => smooth(0.3, 1.1, p[2] + rng.range(-0.35, 0.35)),
      clumps: (rng) => dome(rng, 18, 0.58, 0.46, 0.42, 0.15, { low: 0.65, flat: 0.62 }),
    }),
  },
  linden: {
    w: 0.66,
    seeds: 2,
    leaves: ['linden'],
    bark: ['ridged'],
    far: 88,
    draw: wide({
      bark: 'ridged',
      leaf: [['linden', 1]],
      r: 0.028,
      fork: 0.24,
      lead: 0.8,
      bend: 0.01,
      gnarl: 0.14,
      up: 0.14,
      size: [0.115, 0.058],
      cards: 1500,
      aims: 460,
      droop: 0.22,
      tile: 0.06,
      clumps: (rng) => dome(rng, 17, 0.6, 0.34, 0.4, 0.13, { low: 0.75, flat: 0.95 }),
    }),
  },
  /** Pruned, so that a van fits under it. */
  street: {
    w: 0.52,
    seeds: 3,
    leaves: ['linden'],
    bark: ['ridged'],
    far: 80,
    draw: wide({
      bark: 'ridged',
      leaf: [['linden', 1]],
      r: 0.022,
      fork: 0.42,
      lead: 0.7,
      bend: 0.008,
      gnarl: 0.14,
      up: 0.14,
      size: [0.1, 0.05],
      cards: 1100,
      aims: 360,
      droop: 0.12,
      tile: 0.06,
      clumps: (rng) => dome(rng, 14, 0.7, 0.26, 0.3, 0.115, { low: 0.85, flat: 0.9 }),
    }),
  },
  poplar: {
    w: 0.26,
    seeds: 2,
    leaves: ['poplar'],
    bark: ['ridged'],
    far: 96,
    draw: wide({
      bark: 'ridged',
      leaf: [['poplar', 1]],
      r: 0.02,
      fork: 0.08,
      lead: 0.94,
      bend: 0.008,
      gnarl: 0.1,
      up: 0.5,
      size: [0.082, 0.04],
      cards: 1700,
      aims: 640,
      droop: -0.3,
      tile: 0.05,
      clumps: (rng) =>
        Array.from({ length: 24 }, (_, i) => {
          const t = i / 23
          const r = 0.12 * Math.sin(Math.PI * (0.16 + t * 0.8)) ** 0.75
          const a = i * 2.4
          return {
            at: [Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, 0.13 + t * 0.81],
            r: r * rng.range(0.72, 0.88),
            h: 0.075,
          }
        }),
    }),
  },
  plane: {
    w: 0.94,
    seeds: 2,
    leaves: ['maple'],
    bark: ['patches'],
    far: 88,
    draw: wide({
      bark: 'patches',
      leaf: [['maple', 1]],
      r: 0.033,
      fork: 0.3,
      lead: 0.4,
      bend: 0.016,
      gnarl: 0.26,
      up: 0.1,
      size: [0.128, 0.064],
      cards: 1300,
      aims: 440,
      droop: 0.16,
      tile: 0.12,
      clumps: (rng) => dome(rng, 16, 0.65, 0.48, 0.35, 0.16, { low: 0.5, flat: 0.7 }),
    }),
  },
  ginkgo: {
    w: 0.52,
    seeds: 2,
    leaves: ['ginkgo'],
    bark: ['ridged'],
    far: 88,
    draw: wide({
      bark: 'ridged',
      leaf: [['ginkgo', 1]],
      r: 0.022,
      fork: 0.24,
      lead: 0.92,
      bend: 0.01,
      gnarl: 0.14,
      up: 0.16,
      size: [0.09, 0.045],
      cards: 1150,
      aims: 360,
      tile: 0.05,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.4, 0.2, 0.1, 4],
            [0.54, 0.2, 0.1, 4],
            [0.68, 0.15, 0.09, 4],
            [0.81, 0.1, 0.08, 3],
            [0.93, 0, 0.07, 1],
          ],
          0.7,
        ),
    }),
  },
  rowan: {
    w: 0.7,
    seeds: 2,
    leaves: ['rowan', 'berries'],
    bark: ['bands'],
    far: 80,
    draw: wide({
      bark: 'bands',
      leaf: [
        ['rowan', 6],
        ['berries', 1.5],
      ],
      r: 0.022,
      fork: 0.16,
      lead: 0.4,
      stems: 2,
      bend: 0.02,
      gnarl: 0.24,
      up: 0.16,
      size: [0.12, 0.055],
      cards: 1050,
      aims: 340,
      droop: 0.1,
      tile: 0.07,
      dense: 0.2,
      clumps: (rng) => dome(rng, 13, 0.6, 0.35, 0.39, 0.14, { low: 0.6, flat: 0.8 }),
    }),
  },
  apple: {
    w: 1.04,
    seeds: 2,
    leaves: ['beech', 'apples'],
    bark: ['ridged'],
    far: 80,
    draw: wide({
      bark: 'ridged',
      leaf: [
        ['beech', 4],
        ['apples', 1],
      ],
      r: 0.04,
      fork: 0.2,
      bend: 0.03,
      lean: 0.06,
      gnarl: 0.42,
      up: 0.02,
      size: [0.13, 0.062],
      cards: 1000,
      aims: 330,
      droop: 0.15,
      tile: 0.07,
      clumps: (rng) => dome(rng, 12, 0.6, 0.5, 0.37, 0.18, { low: 0.55, flat: 0.62 }),
    }),
  },
  willow: {
    w: 1.02,
    seeds: 2,
    leaves: ['willow'],
    bark: ['ridged'],
    far: 88,
    soft: 1.5,
    draw: wide({
      bark: 'ridged',
      leaf: [['willow', 1]],
      r: 0.038,
      fork: 0.22,
      lead: 0.2,
      bend: 0.03,
      gnarl: 0.24,
      up: 0.12,
      size: [0.16, 0.04],
      cards: 420,
      aims: 380,
      droop: 1.5,
      dense: 0.18,
      tile: 0.08,
      clumps: (rng) => dome(rng, 13, 0.7, 0.44, 0.28, 0.14, { low: 0.2, flat: 0.6 }),
      after: hangs('willow', 240, [0.2, 0.74], 0.048, 0.4),
    }),
  },
  weeping: {
    w: 1.02,
    seeds: 2,
    leaves: ['drops', 'blossom'],
    bark: ['bands'],
    far: 88,
    soft: 1.4,
    draw: wide({
      bark: 'bands',
      leaf: [['blossom', 1]],
      r: 0.034,
      fork: 0.3,
      lead: 0.3,
      bend: 0.03,
      gnarl: 0.24,
      up: 0.12,
      size: [0.1, 0.05],
      cards: 620,
      aims: 340,
      droop: 0.5,
      dense: 0.16,
      tile: 0.09,
      clumps: (rng) => dome(rng, 12, 0.74, 0.44, 0.25, 0.14, { low: 0.15, flat: 0.6 }),
      after: hangs('drops', 230, [0.18, 0.7], 0.048, 0.42),
    }),
  },
  cherry: {
    w: 1.2,
    seeds: 3,
    leaves: ['blossom'],
    bark: ['bands'],
    far: 88,
    draw: wide({
      bark: 'bands',
      leaf: [['blossom', 1]],
      r: 0.036,
      fork: 0.12,
      lead: 0.2,
      bend: 0.03,
      lean: 0.06,
      gnarl: 0.32,
      up: 0.06,
      size: [0.1, 0.05],
      cards: 1700,
      aims: 460,
      droop: 0.02,
      deep: 4,
      dense: 0.22,
      tile: 0.09,
      clumps: (rng) => dome(rng, 17, 0.58, 0.58, 0.38, 0.155, { low: 0.5, flat: 0.6 }),
    }),
  },
  momiji: {
    w: 1.14,
    seeds: 2,
    leaves: ['hands'],
    bark: ['smooth'],
    far: 80,
    draw: wide({
      bark: 'smooth',
      leaf: [['hands', 1]],
      r: 0.03,
      fork: 0.14,
      bend: 0.03,
      lean: 0.05,
      gnarl: 0.3,
      up: 0,
      size: [0.12, 0.058],
      cards: 1250,
      aims: 420,
      droop: 0.12,
      dense: 0.2,
      tile: 0.1,
      hue: (p, rng) => smooth(0.2, 1.1, p[2] + rng.range(-0.35, 0.35)),
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.42, 0.4, 0.15, 6],
            [0.62, 0.36, 0.16, 6],
            [0.8, 0.2, 0.15, 4],
            [0.92, 0, 0.13, 1],
          ],
          0.36,
        ),
    }),
  },
  // ---------------------------------------------------------------- hot and dry
  acacia: {
    w: 1.44,
    seeds: 2,
    leaves: ['small'],
    bark: ['plates'],
    far: 88,
    draw: wide({
      bark: 'plates',
      leaf: [['small', 1]],
      r: 0.03,
      fork: 0.24,
      bend: 0.03,
      lean: 0.06,
      gnarl: 0.22,
      up: 0.05,
      size: [0.13, 0.062],
      cards: 1150,
      aims: 480,
      droop: 0,
      dense: 0.3,
      tile: 0.06,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.8, 0.52, 0.2, 9],
            [0.88, 0.28, 0.2, 5],
            [0.93, 0, 0.2, 1],
          ],
          0.26,
        ),
    }),
  },
  fever: {
    w: 0.98,
    seeds: 2,
    leaves: ['small'],
    bark: ['smooth'],
    far: 80,
    draw: wide({
      bark: 'smooth',
      leaf: [['small', 1]],
      r: 0.026,
      fork: 0.2,
      bend: 0.03,
      lean: 0.05,
      gnarl: 0.24,
      up: 0.12,
      size: [0.13, 0.062],
      cards: 750,
      aims: 380,
      dense: 0.22,
      tile: 0.09,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.56, 0.36, 0.13, 4],
            [0.72, 0.36, 0.14, 6],
            [0.88, 0.22, 0.15, 4],
            [0.96, 0, 0.12, 1],
          ],
          0.4,
        ),
    }),
  },
  baobab: {
    w: 0.94,
    seeds: 2,
    leaves: ['hands'],
    bark: ['smooth'],
    far: 88,
    draw: wide({
      bark: 'smooth',
      leaf: [['hands', 1]],
      r: 0.115,
      flare: 0.3,
      fork: 0.5,
      bend: 0.01,
      gnarl: 0.46,
      up: 0.1,
      step: 0.045,
      size: [0.085, 0.042],
      cards: 700,
      aims: 330,
      dense: 0.2,
      tile: 0.2,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.66, 0.38, 0.1, 6],
            [0.8, 0.34, 0.11, 7],
            [0.93, 0.18, 0.11, 4],
          ],
          0.5,
        ),
    }),
  },
  sausage: {
    w: 0.92,
    seeds: 1,
    leaves: ['glossy'],
    bark: ['ridged'],
    far: 80,
    draw: wide({
      bark: 'ridged',
      leaf: [['glossy', 1]],
      r: 0.04,
      fork: 0.24,
      bend: 0.02,
      gnarl: 0.28,
      up: 0.06,
      size: [0.13, 0.062],
      cards: 1100,
      aims: 380,
      droop: 0.2,
      tile: 0.08,
      clumps: (rng) => dome(rng, 14, 0.66, 0.46, 0.34, 0.16, { low: 0.45 }),
      after: (s, _c, joints, rng) => {
        for (let i = 0; i < 9; i++) {
          const { p } = rng.pick(joints.filter((j) => j.p[2] > 0.5 && j.far > 1 && Math.hypot(j.p[0], j.p[1]) > 0.12))
          const l = rng.range(0.1, 0.18)
          s.tube([p, add(p, [0, 0, -l])], () => 0.0025, 3, bark('ridged'), { flex: [0.3, 1] })
          s.tube(
            Array.from({ length: 6 }, (_, k) => add(p, [0, 0, -l - 0.11 * (k / 5)])),
            (t) => 0.004 + 0.019 * Math.sin(Math.PI * Math.min(0.97, 0.12 + t * 0.84)),
            7,
            bark('smooth'),
            { flex: [1, 1] },
          )
        }
      },
    }),
  },
  olive: {
    w: 1.0,
    seeds: 2,
    leaves: ['willow', 'small'],
    bark: ['ridged'],
    far: 80,
    draw: wide({
      bark: 'ridged',
      leaf: [['small', 1]],
      r: 0.05,
      stems: 2,
      fork: 0.2,
      bend: 0.04,
      lean: 0.05,
      gnarl: 0.4,
      up: 0.08,
      size: [0.14, 0.065],
      cards: 900,
      aims: 330,
      dense: 0.24,
      tile: 0.08,
      clumps: (rng) => dome(rng, 13, 0.62, 0.45, 0.37, 0.17, { low: 0.5 }),
    }),
  },
  joshua: {
    w: 0.82,
    seeds: 2,
    leaves: ['spikes'],
    bark: ['strings'],
    far: 80,
    draw: wide({
      bark: 'strings',
      leaf: [],
      r: 0.044,
      flare: 0.4,
      fork: 0.3,
      bend: 0.03,
      gnarl: 0.34,
      up: 0.28,
      step: 0.07,
      aims: 26,
      thin: 0.02,
      tile: 0.09,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.56, 0.32, 0.05, 4],
            [0.72, 0.28, 0.05, 5],
            [0.88, 0.14, 0.05, 4],
          ],
          0.8,
        ),
      after: (s, c, joints, rng) => {
        for (const j of joints) {
          const tip = j.kids.length === 0
          if (!tip && (j.far > 1 || j.p[2] < 0.4)) {
            continue
          }
          for (let i = 0; i < (tip ? 11 : 5); i++) {
            const a = about(i * 2.4 + j.p[0] * 9, tip ? 1.35 - i * 0.2 : rng.range(-0.5, 0.3))
            const go = unit(add(a, j.d, tip ? 0.5 : 0))
            const l = 0.105 * rng.range(0.85, 1.15)
            s.card(
              add(j.p, go, -0.03),
              mul(go, l),
              mul(unit(cross(go, about(rng.range(0, 6)))), l * 0.52),
              c('spikes'),
              { of: j.p, flex: 0.1, flat: 0.2, hue: tip ? 0 : 0.7 },
            )
          }
        }
      },
    }),
  },
  saguaro: {
    w: 0.42,
    seeds: 3,
    leaves: [],
    bark: ['cactus'],
    far: 72,
    soft: 0.1,
    draw: (s, _c, rng) => {
      const k = bark('cactus')
      candle(
        s,
        Array.from({ length: 12 }, (_, i): V => [
          0.006 * Math.sin(i),
          0.006 * Math.cos(i * 0.7),
          -0.06 + 1.0 * (i / 11),
        ]),
        0.05,
        24,
        k,
        12,
      )
      const n = rng.int(1, 3)
      for (let i = 0; i < n; i++) {
        const a = about(rng.range(0, 1) + i * 2.4)
        const [z, r, h] = [rng.range(0.3, 0.52), rng.range(0.13, 0.18), rng.range(0.16, 0.36)]
        const base: V = add(mul(a, 0.05), [0, 0, z])
        const path = [
          ...curve(base, add(mul(a, r * 1.08), [0, 0, z - 0.01]), add(mul(a, r), [0, 0, z + 0.12]), 6),
          ...[0.3, 0.55, 0.78, 0.9, 0.97, 1].map((t): V => add(mul(a, r), [0, 0, z + 0.12 + h * t])),
        ]
        candle(s, path, 0.036, 16, k, 8)
      }
      return s.finish()
    },
  },
  candelabra: {
    w: 0.8,
    seeds: 2,
    leaves: [],
    bark: ['cactus', 'ridged'],
    far: 72,
    soft: 0.2,
    draw: (s, _c, rng) => {
      s.tube(
        [
          [0, 0, -0.06],
          [0.01, 0, 0.12],
          [0, 0.01, 0.34],
        ],
        (t) => 0.05 - 0.012 * t,
        9,
        bark('ridged'),
        { tile: 0.07 },
      )
      for (const [z, n, r, up] of [
        [0.2, 7, 0.34, 0.5],
        [0.27, 7, 0.24, 0.62],
        [0.33, 5, 0.12, 0.66],
      ] as const) {
        ring(
          n,
          (q) => {
            const a = about(q + rng.range(-0.2, 0.2))
            const e = r * rng.range(0.85, 1.12)
            const path = [
              ...curve(
                [a[0] * 0.02, a[1] * 0.02, z],
                add(mul(a, e), [0, 0, z + 0.02]),
                add(mul(a, e), [0, 0, z + 0.2]),
                4,
              ),
              ...[0.4, 0.7, 0.9, 1].map((t): V =>
                add(mul(a, e * (1 + 0.04 * t)), [0, 0, z + 0.2 + (up - 0.2) * t * rng.range(0.94, 1)]),
              ),
            ]
            candle(s, path, 0.027, 8, bark('cactus'), 4)
          },
          rng.range(0, 6),
        )
      }
      return s.finish()
    },
  },
  // ---------------------------------------------------------------- the wet and the hot
  kapok: {
    w: 0.8,
    seeds: 2,
    leaves: ['glossy'],
    bark: ['smooth'],
    far: 104,
    draw: wide({
      bark: 'smooth',
      leaf: [['glossy', 1]],
      r: 0.032,
      flare: 2.6,
      fins: 5,
      fork: 0.62,
      bend: 0.012,
      gnarl: 0.24,
      up: 0.08,
      size: [0.088, 0.042],
      cards: 1750,
      aims: 480,
      droop: 0.1,
      tile: 0.1,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.7, 0.3, 0.11, 6],
            [0.8, 0.28, 0.12, 8],
            [0.9, 0.17, 0.12, 5],
            [0.96, 0, 0.1, 1],
          ],
          0.5,
        ),
    }),
  },
  fig: {
    w: 0.98,
    seeds: 2,
    leaves: ['glossy'],
    bark: ['smooth'],
    far: 96,
    draw: wide({
      bark: 'smooth',
      leaf: [['glossy', 1]],
      r: 0.05,
      flare: 1.2,
      fins: 7,
      fork: 0.34,
      lead: 0.3,
      bend: 0.02,
      gnarl: 0.3,
      up: 0.06,
      size: [0.11, 0.052],
      cards: 1500,
      aims: 460,
      tile: 0.1,
      clumps: (rng) => dome(rng, 17, 0.7, 0.48, 0.3, 0.15, { low: 0.45 }),
      after: (s, _c, joints, rng) => {
        const k = bark('smooth')
        ring(
          13,
          (a) => {
            const w = rng.range(-0.7, 0.7)
            const z = rng.range(0.28, 0.46)
            s.tube(
              Array.from({ length: 7 }, (_, i): V => {
                const t = i / 6
                const r = 0.055 + 0.03 * (1 - t) ** 3
                return [Math.cos(a + w * t) * r, Math.sin(a + w * t) * r, -0.05 + (z + 0.05) * t]
              }),
              (t) => 0.014 - 0.007 * t,
              5,
              k,
            )
          },
          rng.range(0, 1),
        )
        for (let i = 0; i < 12; i++) {
          const { p } = rng.pick(joints.filter((j) => j.p[2] > 0.45 && Math.hypot(j.p[0], j.p[1]) > 0.14))
          const end = rng.chance(0.5) ? -0.05 : p[2] * rng.range(0.2, 0.6)
          const q = rng.range(0, 6)
          s.tube(
            Array.from({ length: 6 }, (_, j): V => [
              p[0] + 0.012 * Math.sin(j * 1.3 + q),
              p[1] + 0.012 * Math.cos(j * 1.7 + q),
              p[2] + (end - p[2]) * (j / 5),
            ]),
            (t) => 0.0042 * (1 - 0.4 * t),
            3,
            k,
            { flex: [0.2, end < 0 ? 0 : 0.8] },
          )
        }
      },
    }),
  },
  laurel: {
    w: 0.74,
    seeds: 2,
    leaves: ['glossy'],
    bark: ['smooth'],
    far: 80,
    draw: wide({
      bark: 'smooth',
      leaf: [['glossy', 1]],
      r: 0.024,
      fork: 0.2,
      lead: 0.6,
      bend: 0.02,
      lean: 0.04,
      gnarl: 0.24,
      up: 0.14,
      size: [0.15, 0.066],
      cards: 800,
      aims: 300,
      droop: 0.25,
      clumps: (rng) => dome(rng, 13, 0.62, 0.36, 0.38, 0.16, { low: 0.6, flat: 0.8 }),
    }),
  },
  mangrove: {
    w: 0.98,
    seeds: 2,
    leaves: ['glossy'],
    bark: ['smooth'],
    far: 80,
    draw: wide({
      bark: 'smooth',
      leaf: [['glossy', 1]],
      r: 0.022,
      flare: 0,
      fork: 0.42,
      bend: 0.03,
      lean: 0.04,
      gnarl: 0.3,
      up: 0.1,
      size: [0.12, 0.056],
      cards: 950,
      aims: 360,
      clumps: (rng) => dome(rng, 13, 0.7, 0.46, 0.28, 0.16, { low: 0.4 }),
      after: (s, _c, _j, rng) => {
        ring(
          13,
          (a, i) => {
            const z = 0.16 + (i % 4) * 0.075
            const r = rng.range(0.13, 0.3)
            const d = about(a + rng.range(-0.2, 0.2))
            s.tube(
              curve(
                [d[0] * 0.012, d[1] * 0.012, z],
                add(mul(d, r * 0.92), [0, 0, z * 0.92]),
                add(mul(d, r), [0, 0, -0.1]),
                6,
              ),
              () => 0.0085,
              5,
              bark('smooth'),
            )
          },
          rng.range(0, 1),
        )
      },
    }),
  },
  cypress: {
    w: 0.5,
    seeds: 3,
    leaves: ['rowan', 'moss'],
    bark: ['strings'],
    far: 96,
    draw: wide({
      bark: 'strings',
      leaf: [['rowan', 1]],
      r: 0.036,
      flare: 1.9,
      fins: 8,
      fork: 0.34,
      lead: 0.92,
      bend: 0.012,
      gnarl: 0.2,
      up: 0.02,
      size: [0.085, 0.036],
      cards: 1000,
      aims: 400,
      droop: 0.2,
      dense: 0.2,
      tile: 0.07,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.44, 0.17, 0.07, 4],
            [0.56, 0.2, 0.08, 5],
            [0.68, 0.18, 0.08, 5],
            [0.8, 0.15, 0.08, 4],
            [0.92, 0.08, 0.08, 3],
          ],
          0.5,
        ),
      after: hangs('moss', 34, [0.1, 0.24], 0.022, 0.4, 0.98),
    }),
  },
  mossy: {
    w: 1.5,
    seeds: 2,
    leaves: ['small', 'moss'],
    bark: ['ridged'],
    far: 88,
    draw: wide({
      bark: 'ridged',
      leaf: [['small', 1]],
      r: 0.066,
      fork: 0.24,
      bend: 0.03,
      lean: 0.03,
      gnarl: 0.4,
      up: -0.02,
      size: [0.13, 0.062],
      cards: 1500,
      aims: 520,
      droop: 0.05,
      tile: 0.09,
      clumps: (rng) => dome(rng, 19, 0.62, 0.74, 0.36, 0.19, { low: 0.35, flat: 0.55 }),
      after: hangs('moss', 80, [0.18, 0.42], 0.034, 0.42, 0.98),
    }),
  },
  witch: {
    w: 1.04,
    seeds: 2,
    leaves: ['bare', 'moss'],
    bark: ['ridged'],
    far: 80,
    draw: wide({
      bark: 'ridged',
      leaf: [],
      bare: undefined,
      r: 0.055,
      flare: 0.9,
      fork: 0.3,
      bend: 0.05,
      lean: 0.1,
      gnarl: 0.75,
      up: 0.02,
      aims: 170,
      tile: 0.09,
      clumps: (rng) => dome(rng, 9, 0.68, 0.5, 0.32, 0.14, { low: 0.4 }),
      after: (s, c, joints, rng) => {
        twigs(s, c, joints, rng, 150, 0.15)
        hangs('moss', 26, [0.12, 0.34], 0.03, 0.4, 0.98)(s, c, joints, rng)
      },
    }),
  },
  treefern: {
    w: 1.02,
    seeds: 2,
    leaves: ['fern'],
    bark: ['strings'],
    far: 80,
    draw: head('fern', {
      bark: 'strings',
      half: 0.2,
      long: 0.56,
      n: 19,
      top: 0.68,
      r: [0.05, 0.036],
      lean: 0.05,
      rise: [1.25, -0.35],
      sag: 1.5,
      fold: -0.12,
      segs: 6,
      skirt: 5,
    }),
  },
  palm: {
    w: 0.86,
    seeds: 3,
    leaves: ['frond'],
    bark: ['rings'],
    far: 88,
    soft: 1.3,
    draw: head('frond', {
      bark: 'rings',
      half: 0.17,
      long: 0.42,
      n: 30,
      top: 0.76,
      r: [0.036, 0.027],
      lean: 0.08,
      rise: [1.4, -0.75],
      sag: 1.3,
      fold: 0.5,
      segs: 5,
      skirt: 7,
    }),
  },
  coconut: {
    w: 1.02,
    seeds: 3,
    leaves: ['frond', 'berries'],
    bark: ['rings'],
    far: 88,
    soft: 1.5,
    draw: head(
      'frond',
      {
        bark: 'rings',
        half: 0.16,
        long: 0.48,
        n: 23,
        top: 0.78,
        r: [0.026, 0.017],
        lean: 0.26,
        bow: 0.75,
        rise: [1.35, -0.8],
        sag: 1.7,
        fold: 0.42,
        segs: 6,
        skirt: 2,
      },
      (s, _c, t) => {
        for (let i = 0; i < 6; i++) {
          const a = about(i * 1.05 + 0.4)
          const p = add(add(t, a, 0.03), [0, 0, -0.03])
          s.tube(
            [add(p, [0, 0, 0.022]), add(p, [0, 0, 0.012]), p, add(p, [0, 0, -0.014]), add(p, [0, 0, -0.022])],
            (k) => 0.004 + 0.018 * Math.sin(Math.PI * Math.min(0.96, 0.06 + k * 0.9)),
            7,
            bark('smooth'),
          )
        }
      },
    ),
  },
  sabal: {
    w: 0.62,
    seeds: 2,
    leaves: ['fan'],
    bark: ['rings'],
    far: 80,
    soft: 1.2,
    draw: (s, c, rng) => {
      const t = palm(s, {
        bark: bark('rings'),
        leaf: c('fan'),
        half: 0.1,
        long: 0.1,
        n: 0,
        top: 0.78,
        r: [0.036, 0.032],
        lean: 0.04,
        rise: [1, 0],
      })
      fans(s, c, rng, t, 28, [0.11, 0.2], 0.11, [1.35, -0.95])
      return s.finish({ dense: 0.15 })
    },
  },
  dwarfpalm: {
    w: 1.5,
    seeds: 2,
    leaves: ['fan'],
    bark: ['smooth'],
    far: 56,
    soft: 1.2,
    draw: (s, c, rng) => {
      fans(s, c, rng, [0, 0, 0.0], 18, [0.36, 0.62], 0.27, [1.35, 0.15])
      return s.finish({ dense: 0.15 })
    },
  },
  areca: {
    w: 1.02,
    seeds: 2,
    leaves: ['frond'],
    bark: ['culm'],
    far: 72,
    soft: 1.5,
    draw: (s, c, rng) => {
      ring(7, (a, i) => {
        const q = i !== 0 ? 0.075 : 0
        palm(s, {
          bark: bark('culm'),
          leaf: c('frond'),
          half: 0.2,
          long: rng.range(0.44, 0.56),
          n: 6,
          top: rng.range(0.16, 0.42),
          r: [0.016, 0.011],
          lean: 0.05,
          rise: [1.4, 0.35],
          sag: 1.5,
          fold: 0.55,
          segs: 5,
          at: [Math.cos(a) * q, Math.sin(a) * q, 0],
        })
      })
      return s.finish({ dense: 0.12 })
    },
  },
  banana: {
    w: 0.98,
    seeds: 2,
    leaves: ['banana'],
    bark: ['culm'],
    far: 72,
    soft: 1.6,
    draw: (s, c, rng) => {
      for (const [x, y, h, n] of [
        [0, 0, 0.44, 9],
        [0.12, 0.08, 0.24, 5],
      ] as const) {
        palm(s, {
          bark: bark('culm'),
          leaf: c('banana'),
          half: 0.17,
          long: 0.56 * (h > 0.3 ? 1 : 0.7),
          n,
          top: h,
          r: [0.04 * (h > 0.3 ? 1 : 0.7), 0.024],
          lean: 0.03,
          rise: [1.42, 0.25],
          sag: 1.5,
          fold: 0.22,
          segs: 6,
          at: [x * rng.range(0.9, 1.1), y, 0],
        })
      }
      return s.finish({ dense: 0.12 })
    },
  },
  pandanus: {
    w: 0.98,
    seeds: 2,
    leaves: [],
    bark: ['rings'],
    far: 72,
    draw: wide({
      bark: 'rings',
      leaf: [],
      r: 0.026,
      flare: 0,
      fork: 0.4,
      bend: 0.03,
      gnarl: 0.3,
      up: 0.16,
      aims: 18,
      step: 0.06,
      thin: 0.014,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.6, 0.24, 0.05, 4],
            [0.78, 0.12, 0.05, 3],
          ],
          0.8,
        ),
      after: (s, c, joints, rng) => {
        ring(9, (a) => {
          const d = about(a)
          const r = rng.range(0.1, 0.17)
          s.tube([[0, 0, rng.range(0.2, 0.32)], add(mul(d, r), [0, 0, -0.06])], () => 0.009, 4, bark('rings'))
        })
        for (const j of joints) {
          if (j.kids.length === 0) {
            for (let i = 0; i < 26; i++) {
              blade(s, c, j.p, i * 2.4 + rng.range(0, 0.3), rng.range(0.24, 0.36), 1.3 - (i / 26) * 1.7, 0.034, 1.4)
            }
          }
        }
      },
    }),
  },
  seagrape: {
    w: 1.2,
    seeds: 2,
    leaves: ['round'],
    bark: ['patches'],
    far: 72,
    draw: wide({
      bark: 'patches',
      leaf: [['round', 1]],
      r: 0.032,
      stems: 3,
      fork: 0.24,
      bend: 0.03,
      gnarl: 0.34,
      up: 0.1,
      size: [0.17, 0.08],
      cards: 560,
      aims: 250,
      hue: sprinkle(0.07),
      clumps: (rng) => dome(rng, 12, 0.58, 0.54, 0.38, 0.2, { low: 0.6, flat: 0.7 }),
    }),
  },
  bamboo: {
    w: 0.74,
    seeds: 3,
    leaves: ['bamboo'],
    bark: ['culm'],
    far: 96,
    soft: 2.2,
    draw: (s, c, rng) => {
      for (let i = 0; i < 13; i++) {
        const a = about(i * 2.4 + rng.range(-0.3, 0.3))
        const r = 0.03 + 0.034 * Math.sqrt(i) * rng.range(0.8, 1.2)
        const h = rng.range(0.74, 1)
        const out = rng.range(0.05, 0.13) + r * 0.6
        const at = (t: number): V => [
          a[0] * (r + out * t ** 2.4),
          a[1] * (r + out * t ** 2.4),
          -0.05 + (h + 0.05) * (t - 0.05 * t ** 5),
        ]
        s.tube(
          Array.from({ length: 11 }, (_, k) => at(k / 10)),
          (t) => 0.0112 * (1 - 0.92 * t ** 1.5),
          6,
          bark('culm'),
          { flex: [0, 0.8], tile: 0.2 },
        )
        for (let k = 0; k < 54; k++) {
          const t = 0.3 + 0.7 * ((k + rng.next()) / 54)
          const p = at(t)
          const d = about(k * 2.4 + i, rng.range(-0.1, 0.5))
          const l = rng.range(0.09, 0.15) * (1.15 - t * 0.35)
          const f = add(p, d, l * 0.4)
          s.card(
            f,
            mul(unit(add(d, [0, 0, 1], -0.35)), l),
            mul(unit(cross(d, add([0, 0, 1], about(rng.range(0, 6)), 0.8))), l * 0.48),
            c('bamboo'),
            { of: p, flex: 0.9, hue: rng.next() * 0.5 },
          )
        }
      }
      return s.finish({ dense: 0.2, round: 0.6 })
    },
  },
  // ---------------------------------------------------------------- needles
  spruce: {
    w: 0.52,
    seeds: 3,
    leaves: ['spruce'],
    bark: ['plates'],
    far: 96,
    draw: needle({
      bark: 'plates',
      leaf: [['spruce', 1]],
      r: 0.02,
      from: 0.05,
      wide: 0.24,
      shape: 0.82,
      rings: 28,
      boughs: 8,
      fall: [-0.48, 0.55],
      lift: 0.55,
      size: [0.105, 0.042],
      sprays: 6,
      hang: 0.5,
      skirt: 0.45,
      tile: 0.05,
      dense: 0.11,
    }),
  },
  larch: {
    w: 0.52,
    seeds: 2,
    leaves: ['larch'],
    bark: ['plates'],
    far: 96,
    draw: needle({
      bark: 'plates',
      leaf: [['larch', 1]],
      r: 0.02,
      from: 0.12,
      wide: 0.24,
      shape: 0.8,
      rings: 24,
      boughs: 6,
      fall: [-0.18, 0.55],
      lift: 0.34,
      size: [0.1, 0.046],
      sprays: 5,
      hang: 0.4,
      skirt: 0.4,
      tile: 0.05,
      dense: 0.1,
    }),
  },
  arolla: {
    w: 0.42,
    seeds: 2,
    leaves: ['pine'],
    bark: ['plates'],
    far: 88,
    draw: needle({
      bark: 'plates',
      leaf: [['pine', 1]],
      r: 0.032,
      from: 0.12,
      wide: 0.2,
      shape: 0.5,
      rings: 15,
      boughs: 7,
      fall: [0.1, 0.7],
      lift: 0.4,
      size: [0.085, 0.046],
      sprays: 4,
      hang: -0.4,
      skirt: 0.12,
      gaps: 0.14,
      tile: 0.06,
      dense: 0.12,
    }),
  },
  scots: {
    w: 0.6,
    seeds: 3,
    leaves: ['pine'],
    bark: ['plates'],
    far: 96,
    draw: wide({
      bark: 'plates',
      leaf: [['pine', 1]],
      r: 0.027,
      fork: 0.46,
      lead: 0.75,
      bend: 0.03,
      lean: 0.08,
      gnarl: 0.4,
      up: 0.06,
      size: [0.072, 0.036],
      cards: 1300,
      aims: 380,
      droop: -0.25,
      dense: 0.24,
      tile: 0.06,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.56, 0.2, 0.075, 3],
            [0.68, 0.23, 0.1, 5],
            [0.8, 0.18, 0.11, 5],
            [0.92, 0.1, 0.1, 3],
          ],
          0.5,
        ),
    }),
  },
  blackpine: {
    w: 1.12,
    seeds: 3,
    leaves: ['pine'],
    bark: ['plates'],
    far: 80,
    draw: wide({
      bark: 'plates',
      leaf: [['pine', 1]],
      r: 0.045,
      fork: 0.26,
      lead: 0.6,
      bend: 0.1,
      lean: 0.18,
      gnarl: 0.34,
      up: 0.02,
      size: [0.09, 0.045],
      cards: 1050,
      aims: 340,
      droop: -0.5,
      dense: 0.3,
      tile: 0.07,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.42, 0.4, 0.17, 3],
            [0.6, 0.34, 0.17, 3],
            [0.77, 0.24, 0.17, 3],
            [0.93, 0.03, 0.18, 1],
          ],
          0.24,
        ),
    }),
  },
  parasol: {
    w: 1.02,
    seeds: 2,
    leaves: ['pine'],
    bark: ['plates'],
    far: 88,
    draw: wide({
      bark: 'plates',
      leaf: [['pine', 1]],
      r: 0.03,
      fork: 0.5,
      bend: 0.02,
      lean: 0.08,
      gnarl: 0.2,
      up: 0.06,
      size: [0.09, 0.045],
      cards: 1350,
      aims: 420,
      droop: -0.4,
      dense: 0.3,
      tile: 0.06,
      clumps: (rng) =>
        layers(
          rng,
          [
            [0.78, 0.35, 0.15, 8],
            [0.86, 0.18, 0.16, 4],
            [0.92, 0, 0.16, 1],
          ],
          0.42,
        ),
    }),
  },
  windpine: {
    w: 1.24,
    seeds: 2,
    leaves: ['pine'],
    bark: ['bleached'],
    far: 80,
    draw: (s, c) => {
      broad(s, {
        bark: bark('bleached'),
        leaf: [[c('pine'), 1]],
        r: 0.045,
        fork: 0.24,
        bend: 0.05,
        lean: 0.24,
        gnarl: 0.3,
        up: 0,
        size: [0.1, 0.05],
        cards: 850,
        aims: 300,
        droop: -0.3,
        tile: 0.09,
        clumps: (rng) =>
          (
            [
              [0.1, 0.4, 0.14],
              [0.3, 0.54, 0.16],
              [0.52, 0.66, 0.17],
              [0.24, 0.78, 0.15],
              [0.68, 0.82, 0.13],
              [0.42, 0.9, 0.13],
            ] as const
          ).map(([x, z, r]) => ({ at: [x, rng.range(-0.14, 0.14), z], r, h: r * 0.34 })),
      })
      return s.finish({ dense: 0.3 })
    },
  },
  krummholz: {
    w: 0.8,
    seeds: 2,
    leaves: ['spruce'],
    bark: ['plates'],
    far: 72,
    draw: needle({
      bark: 'plates',
      leaf: [['spruce', 1]],
      r: 0.03,
      from: 0.03,
      wide: 0.34,
      shape: 1.15,
      rings: 18,
      boughs: 9,
      fall: [-0.25, 0.5],
      lift: 0.35,
      size: [0.13, 0.055],
      sprays: 5,
      hang: 0.45,
      skirt: 0.45,
      gaps: 0.14,
      lean: 0.12,
      dense: 0.12,
    }),
  },
  redwood: {
    w: 0.22,
    seeds: 3,
    leaves: ['spruce', 'small'],
    bark: ['strings'],
    far: 176,
    soft: 0.7,
    draw: needle({
      bark: 'strings',
      leaf: [['spruce', 1]],
      r: 0.03,
      flare: 0.75,
      fins: 7,
      from: 0.36,
      wide: 0.115,
      shape: 0.5,
      rings: 56,
      boughs: 8,
      fall: [-0.45, 0.35],
      lift: 0.35,
      size: [0.046, 0.02],
      sprays: 6,
      hang: 0.55,
      skirt: 0.5,
      gaps: 0.12,
      tile: 0.032,
      dense: 0.12,
    }),
  },
  bracken: {
    w: 1.3,
    seeds: 3,
    leaves: ['fern'],
    far: 40,
    draw: (s, c, rng) => {
      for (let i = 0; i < 9; i++) {
        frond(
          s,
          c('fern'),
          [Math.cos(i * 2.4) * 0.08, Math.sin(i * 2.4) * 0.08, -0.03],
          i * 2.4 + rng.range(-0.3, 0.3),
          rng.range(0.85, 1.25),
          1.3 - i * 0.06,
          1.25,
          0.3,
        )
      }
      return s.finish({ dense: 0.1 })
    },
  },
  // ---------------------------------------------------------------- without leaves
  bare: {
    w: 0.92,
    seeds: 3,
    leaves: ['bare'],
    bark: ['ridged'],
    far: 88,
    draw: wide({
      bark: 'ridged',
      leaf: [],
      r: 0.03,
      fork: 0.22,
      lead: 0.4,
      bend: 0.02,
      gnarl: 0.3,
      up: 0.1,
      aims: 380,
      tile: 0.07,
      thin: 0.0016,
      clumps: (rng) => dome(rng, 17, 0.6, 0.47, 0.4, 0.15, { low: 0.6 }),
      after: (s, c, joints, rng) => twigs(s, c, joints, rng, 420, 0.13),
    }),
  },
  snag: {
    w: 0.42,
    seeds: 2,
    leaves: ['bare'],
    bark: ['bleached'],
    far: 72,
    soft: 0.3,
    draw: (s, c, rng) => {
      fir(s, {
        bark: bark('bleached'),
        leaf: [[c('bare'), 1]],
        r: 0.034,
        from: 0.22,
        wide: 0.2,
        shape: 0.6,
        rings: 11,
        boughs: 4,
        fall: [-0.2, 0.3],
        lift: 0.4,
        size: [0.13, 0.05],
        sprays: 1,
        gaps: 0.35,
        dead: 0.72,
        top: rng.range(0.9, 1),
        tile: 0.08,
      })
      return s.finish({ dense: 0.05 })
    },
  },
  burnt: {
    w: 0.4,
    seeds: 3,
    leaves: ['bare'],
    bark: ['burnt'],
    far: 72,
    soft: 0.2,
    draw: (s, c, rng) => {
      fir(s, {
        bark: bark('burnt'),
        leaf: [[c('bare'), 1]],
        r: 0.05,
        flare: 0.9,
        from: 0.3,
        wide: 0.2,
        shape: 0.5,
        rings: 9,
        boughs: 3,
        fall: [0.1, 0.7],
        lift: 0.3,
        size: [0.13, 0.055],
        sprays: 1,
        gaps: 0.35,
        dead: 0.45,
        lean: rng.range(0.02, 0.12),
        top: rng.range(0.86, 0.98),
        tile: 0.09,
      })
      return s.finish({ dense: 0.05 })
    },
  },
  // ---------------------------------------------------------------- what stands below
  bush: {
    w: 1.3,
    seeds: 3,
    leaves: ['beech'],
    bark: ['smooth'],
    far: 48,
    draw: shrub([['beech', 1]], {
      bark: 'smooth',
      n: 210,
      size: [0.3, 0.14],
      droop: 0.05,
      clumps: (rng) => dome(rng, 8, 0.46, 0.6, 0.48, 0.28, { low: 0.5, flat: 0.85 }),
    }),
  },
  azalea: {
    w: 1.6,
    seeds: 2,
    leaves: ['blossom', 'small'],
    far: 40,
    draw: shrub(
      [
        ['blossom', 3],
        ['small', 2],
      ],
      { n: 190, size: [0.26, 0.13], clumps: (rng) => dome(rng, 7, 0.36, 0.72, 0.56, 0.34, { low: 0.3, flat: 0.8 }) },
    ),
  },
  gorse: {
    w: 1.4,
    seeds: 2,
    leaves: ['heather'],
    far: 40,
    draw: shrub([['heather', 1]], {
      n: 190,
      size: [0.32, 0.15],
      droop: -0.4,
      clumps: (rng) => dome(rng, 7, 0.4, 0.62, 0.5, 0.3, { low: 0.4, flat: 0.8 }),
    }),
  },
  juniper: {
    w: 1.7,
    seeds: 2,
    leaves: ['spruce'],
    far: 40,
    draw: shrub([['spruce', 1]], {
      n: 170,
      size: [0.38, 0.17],
      droop: -0.15,
      clumps: (rng) => dome(rng, 7, 0.34, 0.8, 0.5, 0.36, { low: 0.3, flat: 0.7 }),
    }),
  },
  mugo: {
    w: 1.6,
    seeds: 2,
    leaves: ['pine'],
    far: 40,
    draw: shrub([['pine', 1]], {
      n: 150,
      size: [0.34, 0.17],
      droop: -0.5,
      clumps: (rng) => dome(rng, 7, 0.36, 0.74, 0.5, 0.34, { low: 0.3, flat: 0.75 }),
    }),
  },
  bramble: {
    w: 1.7,
    seeds: 2,
    leaves: ['maple', 'berries'],
    far: 40,
    draw: shrub(
      [
        ['maple', 6],
        ['berries', 2],
      ],
      {
        n: 170,
        size: [0.3, 0.15],
        droop: 0.2,
        clumps: (rng) => dome(rng, 7, 0.34, 0.8, 0.5, 0.36, { low: 0.3, flat: 0.7 }),
      },
    ),
  },
  sage: {
    w: 1.6,
    seeds: 2,
    leaves: ['small'],
    bark: ['strings'],
    far: 40,
    draw: shrub([['small', 1]], {
      bark: 'strings',
      n: 110,
      size: [0.34, 0.16],
      droop: -0.3,
      dense: 0.2,
      clumps: (rng) => dome(rng, 7, 0.4, 0.74, 0.46, 0.3, { low: 0.3, flat: 0.7 }),
    }),
  },
  fern: {
    w: 2.1,
    seeds: 3,
    leaves: ['fern'],
    far: 40,
    soft: 1.4,
    draw: (s, c, rng) => {
      for (let i = 0; i < 12; i++) {
        frond(
          s,
          c('fern'),
          [0, 0, 0],
          i * 2.4 + rng.range(-0.25, 0.25),
          rng.range(1.15, 1.5),
          1.2 - (i / 12) * 0.75,
          1.5,
          0.2,
        )
      }
      return s.finish({ dense: 0.1 })
    },
  },
  sorrel: {
    w: 4,
    seeds: 2,
    leaves: ['clover'],
    draw: (s, c, rng) => {
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4
        const r = 1.7 * Math.sqrt((i + 0.3) / 12)
        const e = about(rng.range(0, 6))
        s.card(
          [Math.cos(a) * r - e[0] * 0.5, Math.sin(a) * r - e[1] * 0.5, rng.range(0.4, 0.9)],
          [e[0], e[1], rng.range(-0.1, 0.2)],
          mul(unit([-e[1], e[0], rng.range(-0.15, 0.15)]), 0.5),
          c('clover'),
          { of: [0, 0, -2], flex: 0.3, flat: 0.3, whole: true },
        )
      }
      return s.finish({ round: 0.8 })
    },
  },
  grass: {
    w: 1.5,
    seeds: 3,
    leaves: ['grass'],
    draw: grassy([['grass', 1]], { n: 9, r: 0.42, h: [0.8, 1.05], half: 0.5, lean: 0.4 }),
  },
  meadow: {
    w: 1.1,
    seeds: 3,
    leaves: ['grass', 'seeds'],
    draw: grassy(
      [
        ['grass', 1],
        ['seeds', 2],
      ],
      { n: 9, r: 0.3, h: [0.8, 1.05], half: 0.24, lean: 0.35 },
    ),
  },
  reeds: {
    w: 0.62,
    seeds: 3,
    leaves: ['cattail', 'seeds'],
    draw: grassy(
      [
        ['cattail', 3],
        ['seeds', 1],
      ],
      { n: 11, r: 0.2, h: [0.8, 1.04], half: 0.25, lean: 0.2 },
    ),
  },
  rice: {
    w: 1.5,
    seeds: 3,
    leaves: ['rice'],
    draw: grassy([['rice', 1]], { n: 13, r: 0.5, h: [0.86, 1.04], half: 0.27, lean: 0.12, foot: 0.4 }),
  },
  daisies: {
    w: 1.7,
    seeds: 3,
    leaves: ['daisies', 'grass'],
    draw: grassy(
      [
        ['daisies', 3],
        ['grass', 1],
      ],
      { n: 10, r: 0.55, h: [0.8, 1.05], half: 0.55, lean: 0.35 },
    ),
  },
  tulips: {
    w: 1.5,
    seeds: 2,
    leaves: ['cups'],
    draw: grassy([['cups', 1]], { n: 10, r: 0.5, h: [0.85, 1.05], half: 0.5, lean: 0.2 }),
  },
  lupins: {
    w: 1.1,
    seeds: 2,
    leaves: ['spires'],
    draw: grassy([['spires', 1]], { n: 9, r: 0.32, h: [0.8, 1.06], half: 0.45, lean: 0.3 }),
  },
  cotton: {
    w: 1.3,
    seeds: 2,
    leaves: ['puffs'],
    draw: grassy([['puffs', 1]], { n: 9, r: 0.4, h: [0.8, 1.05], half: 0.5, lean: 0.35 }),
  },
  heather: {
    w: 2.2,
    seeds: 3,
    leaves: ['heather'],
    draw: grassy([['heather', 1]], { n: 22, r: 0.86, h: [0.75, 1.05], half: 0.5, lean: 0.5, foot: 0.4 }),
  },
  agave: {
    w: 1.6,
    seeds: 2,
    leaves: [],
    draw: (s, c, rng) => {
      for (let i = 0; i < 24; i++) {
        blade(s, c, [0, 0, 0.03], i * 2.4, 0.95 * rng.range(0.85, 1.08), 1.45 - (i / 24) * 1.25, 0.1, 0.3)
      }
      return s.finish({ dense: 0.05 })
    },
  },
  // ---------------------------------------------------------------- what others hang up, plant in a pot or cut into shape: each fills the box it is given
  clump: {
    w: 1,
    seeds: 3,
    leaves: ['beech'],
    far: 40,
    draw: shrub([['beech', 1]], {
      box: 1,
      n: 130,
      size: [0.26, 0.125],
      clumps: (rng) => dome(rng, 7, 0.5, 0.48, 0.48, 0.25, { low: 1, flat: 0.95 }),
    }),
  },
  clipped: {
    w: 1,
    seeds: 2,
    leaves: ['small', 'beech'],
    far: 48,
    draw: (s, c) => {
      // Close leaves on a dark inside: a cut shape one can see through looks broken.
      bush(s, {
        leaf: [[c('beech'), 1]],
        n: 130,
        size: [0.27, 0.15],
        open: 0,
        clumps: [{ at: [0, 0, 0.5], r: 0.33, h: 0.33 }],
      })
      bush(s, {
        leaf: [
          [c('small'), 1],
          [c('beech'), 1],
        ],
        n: 380,
        size: [0.17, 0.09],
        open: 0,
        clumps: [{ at: [0, 0, 0.5], r: 0.46, h: 0.46 }],
      })
      return s.finish({ dense: 0.3, round: 0.5, box: 1 })
    },
  },
  crown: {
    w: 1,
    seeds: 3,
    leaves: ['oak'],
    far: 72,
    draw: shrub([['oak', 1]], {
      box: 1,
      n: 620,
      size: [0.17, 0.082],
      droop: 0.1,
      clumps: (rng) => dome(rng, 14, 0.5, 0.48, 0.48, 0.2, { low: 0.85, flat: 0.75 }),
    }),
  },
  column: {
    w: 1,
    seeds: 2,
    leaves: ['poplar'],
    far: 72,
    draw: shrub([['poplar', 1]], {
      box: 1,
      n: 420,
      size: [0.2, 0.09],
      droop: -0.3,
      clumps: (rng) =>
        Array.from({ length: 11 }, (_, i) => {
          const t = i / 10
          const r = 0.4 * Math.sin(Math.PI * (0.14 + t * 0.8)) ** 0.8
          return {
            at: [Math.cos(i * 2.4) * r * 0.4, Math.sin(i * 2.4) * r * 0.4, 0.1 + t * 0.8],
            r: r * rng.range(0.7, 0.9),
            h: 0.12,
          }
        }),
    }),
  },
  cone: {
    w: 1,
    seeds: 2,
    leaves: ['spruce'],
    bark: ['plates'],
    far: 72,
    draw: (s, c) => {
      fir(s, {
        bark: bark('plates'),
        leaf: [[c('spruce'), 1]],
        r: 0.03,
        from: 0.04,
        wide: 0.46,
        rings: 15,
        boughs: 9,
        fall: [-0.4, 0.5],
        lift: 0.4,
        size: [0.17, 0.072],
        sprays: 5,
        hang: 0.4,
        skirt: 0.4,
      })
      return s.finish({ dense: 0.12, box: 1 })
    },
  },
  fronds: {
    w: 1,
    seeds: 2,
    leaves: ['frond'],
    far: 56,
    soft: 1.3,
    draw: head('frond', {
      box: 1,
      half: 0.17,
      long: 0.6,
      n: 18,
      top: 0.4,
      r: [0, 0.02],
      rise: [1.3, -0.5],
      sag: 1.5,
      fold: 0.42,
      segs: 5,
    }),
  },
  leaves: {
    w: 1,
    seeds: 2,
    leaves: ['banana'],
    far: 56,
    soft: 1.3,
    draw: head('banana', {
      box: 1,
      half: 0.19,
      long: 0.8,
      n: 9,
      top: 0.05,
      r: [0, 0.03],
      rise: [1.4, 0.5],
      sag: 1.5,
      fold: 0.2,
      segs: 5,
    }),
  },
  tuft: {
    w: 1,
    seeds: 3,
    leaves: ['grass'],
    draw: (s, c) => {
      tuft(s, { cells: [[c('grass'), 1]], n: 9, r: 0.3, h: [0.8, 1.05], half: 0.4, lean: 0.35 })
      return s.finish({ round: 0.7, box: 1 })
    },
  },
  rosette: {
    w: 1,
    seeds: 2,
    leaves: [],
    draw: (s, c, rng) => {
      for (let i = 0; i < 20; i++) {
        blade(s, c, [0, 0, 0.03], i * 2.4, 0.95 * rng.range(0.85, 1.08), 1.45 - (i / 20) * 1.2, 0.11, 0.3)
      }
      return s.finish({ dense: 0.05, box: 1 })
    },
  },
  strands: {
    w: 1,
    seeds: 2,
    leaves: ['willow'],
    far: 56,
    soft: 1.8,
    draw: (s, c, rng) => {
      for (let i = 0; i < 90; i++) {
        const a = i * 2.4
        const r = 0.46 * Math.sqrt((i + 0.4) / 90)
        const top = 1 - 0.75 * r * r
        const l = rng.range(0.4, 0.95) * top
        const d = about(a)
        const p: V = [d[0] * r * 0.85, d[1] * r * 0.85, top]
        s.strip(
          [p, add(add(p, d, 0.05), [0, 0, -l * 0.4]), add(add(p, d, 0.07), [0, 0, -l])],
          () => 0.075,
          about(rng.range(0, 6)),
          c('willow'),
          { one: true, flexes: [0.2, 1.3], of: [0, 0, 0.7], flat: 0.2 },
        )
      }
      return s.finish({ dense: 0.2, box: 1 })
    },
  },
} satisfies Record<string, Kind>
export type KindName = keyof typeof KINDS
export const NAMES = keysOf(KINDS)
export const grow = (name: KindName, seed: number, cells: Cells, rng: (s: number) => Rng): Plant => {
  const r = rng(seed * 7919 + NAMES.indexOf(name) * 104729 + 13)
  const s = new Sprout(r)
  return (KINDS[name] as Kind).draw(s, (n) => must(cells.get(n)), r)
}
