// The trip over the bench the part stands on: a road with toys and forks, laid out beside the part.
import { must } from '../../core/must'
import type { ForkPlan, HazardPlan } from './courses'
import type { P3, Run } from './path'
import type { Prop } from './props'

/** A drive round the bench: from (0, 0) going +v, back at (gap, 0) going -v, with toys on the way. */
export const benchTour = (
  bench: number,
  gap: number,
  big: number,
  random: () => number,
  place: (u: number, v: number) => [number, number],
  mirror: number,
) => {
  const P = (u: number, v: number, z = bench, r?: number): [number, number, number, number?] => {
    const [x, y] = place(u, v)
    return r !== undefined && r !== 0 ? [x, y, z, r] : [x, y, z]
  }
  const UP: P3 = [0, 0, 1]
  const props: Array<Prop> = []
  const [a, c, b, low, high] = [76 * big, 92 * big, 178 * big, 46, 78]
  const runs: Array<Run> = []
  const R = 20
  // Three stretches, each with one of a few things to do; no two alike.
  const used = new Set<string>()
  const choose = (...names: Array<string>) => {
    const left = names.filter((n) => !used.has(n))
    const name = left[Math.floor(random() * left.length)]!
    used.add(name)
    return name
  }
  /** A straight stretch from `from` to `to` along v or u, with something on it. */
  const stretch = (
    what: string,
    at: (d: number, side: number) => [number, number],
    d0: number,
    d1: number,
    angle: number,
    w: number,
  ) => {
    const len = d1 - d0
    const Q = (d: number, side = 0, z = bench, r?: number): [number, number, number, number?] => {
      const [x, y] = at(d, side)
      return r !== undefined && r !== 0 ? [x, y, z, r] : [x, y, z]
    }
    const Q3 = (d: number, side = 0, z = bench): P3 => {
      const [x, y] = at(d, side)
      return [x, y, z]
    }
    if (what === 'Nut Slalom' || what === 'Rook Slalom') {
      const nuts = what === 'Nut Slalom'
      const steps = nuts ? 5 : 4
      const pts = [Q(d0)]
      for (let k = 1; k <= steps; k++) {
        const d = d0 + (len * k) / (steps + 1)
        const side = k % 2 !== 0 ? 1 : -1
        pts.push(Q(d, side * 5))
        props.push(
          nuts
            ? { kind: 'nut', at: at(d, -side * 6.6), r: 6.4, turn: random() * 2 }
            : { kind: 'jack', at: at(d, -side * 6.4), h: 26 + 10 * random(), r: 7 },
        )
      }
      runs.push({
        up: UP,
        name: what,
        note: nuts ? `${steps} x M8` : 'JACKS: DO NOT TURN',
        curve: true,
        pts: [...pts, Q(d1)],
        w,
      })
    } else if (what === 'Washboard') {
      // Over a row of pencils.
      const waves = Math.max(3, Math.min(5, Math.floor((len - 24) / 32)))
      const pitch = (len - 24) / waves
      const via: Run['via'] = []
      for (let k = 0; k < waves; k++) {
        const d = d0 + 12 + pitch * (k + 0.5)
        props.push({ kind: 'hexkey', at: at(d, -15), turn: angle, r: 1.7 })
        via.push({ p: Q3(d, 0, bench + 5.4), w })
        if (k < waves - 1) {
          via.push({ p: Q3(d + pitch / 2, 0, bench + 0.8), w })
        }
      }
      runs.push({ up: UP, pts: [Q(d0), Q(d0 + 5)], w })
      runs.push({ up: UP, name: 'Washboard', note: `${waves} x 4 MM A/F`, via, pts: [Q(d1 - 5), Q(d1)], w })
    } else if (what === 'Block Buster') {
      // Up on a 1-2-3 block and off the end of it.
      const mid = (d0 + d1) / 2 - 4
      const top = bench + 25.4
      props.push({ kind: 'block', at: at(mid, 0), size: [76.2, 50.8, 25.4], turn: angle + Math.PI / 2 })
      runs.push({ up: UP, pts: [Q(d0), Q(d0 + 5)], w })
      runs.push({
        up: UP,
        name: 'Block Buster',
        note: '1-2-3 GO',
        pts: [Q(mid - 34, 0, top + 0.05), Q(mid + 32, 0, top + 0.05)],
        w,
      })
      runs.push({ up: UP, jump: 1.5, pts: [Q(Math.min(d1 - 8, mid + 76)), Q(d1)], w })
    } else {
      const mid = (d0 + d1) / 2
      const long = 150
      const [x, y] = at(mid - 9, -(long / 2) * 0.82)
      runs.push({ up: UP, pts: [Q(d0), Q(mid - 16)], w })
      runs.push({ up: UP, name: 'Pencil Jump', note: 'HB', jump: 3, pts: [Q(mid + 14), Q(d1)], w })
      props.push({ kind: 'pencil', at: [x, y], turn: angle + 0.09 * mirror, long })
    }
  }
  const right = place(1, 0)
  const zero = place(0, 0)
  const ru: [number, number] = [right[0] - zero[0], right[1] - zero[1]]
  const across = Math.atan2(ru[1], ru[0])
  // Out and left, then up the side.
  runs.push({
    up: UP,
    name: 'Bench Level',
    note: 'BIG WORLD',
    pts: [P(0, 0), P(0, low, bench, 17), P(-a, low, bench, 17), P(-a, low + 22)],
    w: 4.8,
  })
  const long = b - 24 - (low + 22) > 160
  stretch(
    choose('Nut Slalom', 'Rook Slalom', 'Washboard', ...(long ? ['Block Buster'] : [])),
    (d, side) => place(-a + side, d),
    low + 22,
    b - 24,
    across,
    4.4,
  )
  // Along the top: loops of coolant hose.
  const twin = a + c > 230 && random() < 0.5
  const loops = twin ? [-a * 0.42, c * 0.3] : [-a * 0.1]
  const drift = twin ? 9.5 : 10
  let top = b
  runs.push({ up: UP, pts: [P(-a, b - 24), P(-a, b, bench, 18), P(loops[0]! - 34, b), P(loops[0]!, b)], w: 4.6 })
  loops.forEach((u, q) => {
    const from = top
    runs.push({
      up: UP,
      w: 4.4,
      ...(q !== 0
        ? {}
        : { name: twin ? 'Loop the Loop' : 'Loop the Hose', note: twin ? '2 x LOC-LINE' : 'LOC-LINE 1/2' }),
      via: Array.from({ length: 7 }, (_, k) => {
        const f = ((k + 1) * Math.PI) / 4
        const p = P(u + R * Math.sin(f), from - (drift * (k + 1)) / 8, bench + R * (1 - Math.cos(f)))
        return {
          p: [p[0], p[1], p[2]] satisfies P3,
          up: [-Math.sin(f) * ru[0], -Math.sin(f) * ru[1], Math.cos(f)] satisfies P3,
        }
      }),
      pts: [P(u, from - drift), q === loops.length - 1 ? P(c - 22, from - drift) : P(loops[q + 1]!, from - drift)],
    })
    top -= drift
  })
  // Down the far side, and home.
  runs.push({ up: UP, pts: [P(c - 22, top), P(c, top, bench, 18), P(c, top - 20)], w: 4.8 })
  const last = choose(
    'Nut Slalom',
    'Pencil Jump',
    'Pencil Jump',
    'Washboard',
    'Rook Slalom',
    ...(top - 20 - high - 20 > 160 ? ['Block Buster'] : []),
  )
  stretch(last, (d, side) => place(c - side, top - d), 20, top - high - 20, across + Math.PI, 4.6)
  runs.push({
    up: UP,
    name: 'Mug Bend',
    note: 'CAUTION: HOT',
    pts: [P(c, high + 20), P(c, high, bench, 17), P(gap + 34, high), P(gap, high, bench, 17), P(gap, 30)],
    w: 4.8,
  })
  // Inside the ring: something to drink.
  const room = Math.min(top - high, a + c) / 2 - 14
  if (room > 47) {
    props.push({ kind: 'mug', at: place((c - a) / 2 - 6, (top + high) / 2 - 2), r: 41, h: 95, turn: random() * 6 })
  } else {
    runs[runs.length - 1]!.name = 'Collet Corner'
    runs[runs.length - 1]!.note = 'ER16'
    props.push({ kind: 'holder', at: place((c - a) / 2, (top + high) / 2), r: 5, long: 62 })
  }
  const hazards: Array<HazardPlan> = [
    { kind: 'mill', sign: must(runs[runs.length - 1]!.name, 'name'), at: 24 + (c - gap) * 0.45 },
    { kind: 'ball', sign: 'Bench Level', at: low + 26, long: a - 40, speed: 24 },
  ]
  // Round the loops instead of through them.
  const l0 = loops[0]!
  const l1 = loops[loops.length - 1]!
  const forks: Array<ForkPlan> = [
    {
      taken: 0.35,
      runs: [
        {
          up: UP,
          name: 'Chicken Run',
          note: 'NO LOOP, NO GLORY',
          pts: [
            P(l0 - 48, b),
            P(l0 - 24, b),
            P(l0 - 6, b + 34, bench, 14),
            P(l1 + 34, b + 34, bench, 14),
            P(l1 + 46, top, bench, 14),
            P(l1 + 70, top),
          ],
          w: 2.8,
        },
      ],
    },
  ]
  return { runs, props, hazards, forks }
}
