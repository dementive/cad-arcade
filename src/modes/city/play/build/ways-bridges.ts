/** Where a path crosses water or a drop: bridges on piers, stairs and zigzags. */

import type { Way } from './item'
import { type V3, type Mason, hash } from './mason'
import { M } from './matter'
import { cover, ridge } from './roofs'
import { onSide } from './shape'
import { BEAMS, lookFor } from './style'
import { barrel, lampAt } from './trim'
import { type Step, dirAt, type Course, type Stretch, type Lay, STEP, lantern } from './ways'

/** Side by side with a line: a place `q` to its left, `z` above it. */
export const beside = (steps: Array<Step>, i: number, q: number, z: number): V3 => {
  const d = dirAt(steps, i)
  return [steps[i]!.x - d[1] * q, steps[i]!.y + d[0] * q, z]
}

export const bridge = (k: Mason, w: Way, c: Course, s: Stretch, lay: Lay) => {
  const { steps, walk } = c
  const l = (s.to - s.from) * STEP
  const half = w.w / 2 + 0.04
  const stone = l < 13 && hash(w.seed, 11) < 0.75
  const m = s.to - s.from
  const key = `B${s.from}`
  const z = (i: number) => walk[i]!
  const p = (i: number, q: number, up: number) => beside(steps, i, q * half, z(i) + up)
  const run = (i: number) => (i - s.from) * STEP
  if (stone) {
    // One arch, or as many as it takes; the deeper it is, the more of the arch one sees.
    const arches = Math.max(1, Math.round(l / 4.4))
    const under = (i: number) => {
      const t = ((i - s.from) / m) * arches
      const f = t - Math.floor(Math.min(t, arches - 0.0001))
      const span = l / arches
      const r = Math.min(span * 0.42, 2.6)
      return z(i) - 0.3 - r + r * Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2))
    }
    for (let i = s.from; i < s.to; i++) {
      if ((i - s.from) % 3 === 0)
        k.piece(`${key}${(i - s.from) / 3}`, steps[i]!.x, steps[i]!.y, z(i), (i - s.from) * 0.018)
      const [u0, u1] = [run(i), run(i + 1)]
      k.of(M.cobble, '#a99f8c').quad(p(i, -1, 0), p(i + 1, -1, 0), p(i + 1, 1, 0), p(i, 1, 0), [
        -half,
        u0,
        -half,
        u1,
        half,
        u1,
        half,
        u0,
      ])
      for (const q of [-1, 1]) {
        const top = 0.3
        const [a, b] = [q * 1.02, q * 1.2]
        k.of(M.stone, '#a79d8a')
        const o = (i2: number, y: number, h: number): V3 => beside(steps, i2, y * half, h)
        const [n0, n1] = [o(i, b, under(i)), o(i + 1, b, under(i + 1))]
        const pts: Array<V3> = [n0, n1, o(i + 1, b, z(i + 1) + top), o(i, b, z(i) + top)]
        const uv: [number, number, number, number, number, number, number, number] = [
          u0,
          under(i),
          u1,
          under(i + 1),
          u1,
          z(i + 1) + top,
          u0,
          z(i) + top,
        ]
        const d = dirAt(steps, i)
        k.quad(pts[0]!, pts[1]!, pts[2]!, pts[3]!, uv, [-d[1] * q, d[0] * q, 0])
        k.quad(
          o(i, a, z(i)),
          o(i + 1, a, z(i + 1)),
          o(i + 1, a, z(i + 1) + top),
          o(i, a, z(i) + top),
          [u0, 0, u1, 0, u1, top, u0, top],
          [d[1] * q, -d[0] * q, 0],
        )
        k.of(M.ashlar, '#b9ae9a').quad(
          o(i, a - q * 0.04, z(i) + top + 0.02),
          o(i + 1, a - q * 0.04, z(i + 1) + top + 0.02),
          o(i + 1, b + q * 0.05, z(i + 1) + top + 0.02),
          o(i, b + q * 0.05, z(i) + top + 0.02),
          [u0, 0, u1, 0, u1, 0.17, u0, 0.17],
          [0, 0, 1],
        )
        k.quad(
          o(i, b + q * 0.05, z(i) + top - 0.04),
          o(i + 1, b + q * 0.05, z(i + 1) + top - 0.04),
          o(i + 1, b + q * 0.05, z(i + 1) + top + 0.02),
          o(i, b + q * 0.05, z(i) + top + 0.02),
          [u0, 0, u1, 0, u1, 0.06, u0, 0.06],
          [-d[1] * q, d[0] * q, 0],
        )
      }
      k.of(M.stone, '#8f8677', 0.7).quad(
        beside(steps, i, half * 1.2, under(i)),
        beside(steps, i + 1, half * 1.2, under(i + 1)),
        beside(steps, i + 1, -half * 1.2, under(i + 1)),
        beside(steps, i, -half * 1.2, under(i)),
        [0, u0, 0, u1, half * 2, u1, half * 2, u0],
      )
    }
    for (let a = 0; a <= arches; a++) {
      const i = Math.round(s.from + (a / arches) * m)
      const foot = lay.at(steps[i]!.x, steps[i]!.y)
      const top = under(i) + 0.35
      const d = dirAt(steps, i)
      k.piece(`${key}p${a}`, steps[i]!.x, steps[i]!.y, top, 0.1 + a * 0.08)
      if (a && a < arches) {
        const down = foot > -Infinity && top - foot < 40 ? top - foot + 0.3 : 3
        k.at(steps[i]!.x, steps[i]!.y, top - down, Math.atan2(d[1], d[0]), () => {
          k.of(M.stone, '#9c927f').box(0, 0, 0, 0.62, half * 2.4, down, 0.02, true)
          if (!(foot > -Infinity) || top - foot >= 40) k.box(0, 0, -0.5, 0.5, half * 1.8, 0.5)
        })
      }
      for (const q of [-1, 1]) {
        const [x, y] = beside(steps, i, q * half * 1.12, 0)
        k.of(M.ashlar, '#b3a994')
          .box(x, y, z(i) - 0.5, 0.27, 0.27, 0.9)
          .box(x, y, z(i) + 0.4, 0.33, 0.33, 0.05)
        if (l > 5 && (a + (q > 0 ? 1 : 0)) % 2) {
          k.of(M.metal, '#2b2b2d')
            .box(x, y, z(i) + 0.45, 0.05, 0.05, 0.12)
            .box(x, y, z(i) + 0.7, 0.12, 0.12, 0.03, 0.4)
          k.of(M.lamp, '#ffb45e').box(x, y, z(i) + 0.57, 0.08, 0.08, 0.13)
          k.mark('lamp', [x, y, z(i) + 0.63])
        }
      }
    }
    return
  }
  // Of wood: planks on two beams, trestles below as far as there is ground, or ropes when there is none.
  const beam = BEAMS[Math.floor(hash(w.seed, 12) * 4)]!
  const every = 8
  for (let i = s.from; i < s.to; i++) {
    const [u0, u1] = [run(i), run(i + 1)]
    if ((i - s.from) % 3 === 0)
      k.piece(`${key}${(i - s.from) / 3}`, steps[i]!.x, steps[i]!.y, z(i), (i - s.from) * 0.018)
    const d = dirAt(steps, i)
    for (let e = 0; e < 2; e++) {
      const t = (e + 0.5) / 2
      const [x, y] = [
        steps[i]!.x + (steps[i + 1]!.x - steps[i]!.x) * t,
        steps[i]!.y + (steps[i + 1]!.y - steps[i]!.y) * t,
      ]
      k.of(M.wood, '#9a7a54', 0.75 + 0.4 * hash(i * 2 + e, w.seed))
      k.at(x, y, z(i) + (z(i + 1) - z(i)) * t - 0.05, Math.atan2(d[1], d[0]) + (hash(i, e) - 0.5) * 0.05, () =>
        k.box(0, 0, 0, STEP / 2 - 0.018, half * 2 + 0.16 + 0.05 * hash(i, e + 4), 0.045),
      )
    }
    for (const q of [-1, 1]) {
      k.of(M.wood, beam).bar(p(i, q * 0.8, -0.12), p(i + 1, q * 0.8, -0.12), 0.09, 0.14, UPV, false)
      k.bar(p(i, q * 1.04, 0.42), p(i + 1, q * 1.04, 0.42), 0.045, 0.045, UPV, false).bar(
        p(i, q * 1.04, 0.22),
        p(i + 1, q * 1.04, 0.22),
        0.03,
        0.03,
        UPV,
        false,
      )
      if ((i - s.from) % 3 === 0) {
        const [x, y] = p(i, q * 1.04, 0)
        k.box(x, y, z(i) - 0.14, 0.06, 0.06, 0.6)
      }
    }
    void u0
    void u1
    if ((i - s.from) % every === every / 2 || i === s.from || i === s.to - 1) {
      const foot = lay.at(steps[i]!.x, steps[i]!.y)
      const top = z(i) - 0.2
      const deep = top - foot
      k.piece(`${key}t${i - s.from}`, steps[i]!.x, steps[i]!.y, top, 0.15)
      if (deep < 24 && deep > 0.5) {
        const lean = Math.min(0.7, deep * 0.09)
        for (const q of [-1, 1])
          k.of(M.wood, beam).bar(
            beside(steps, i, q * half * 0.8, top + 0.05),
            beside(steps, i, q * (half * 0.8 + lean), foot - 0.1),
            0.12,
            0.12,
          )
        for (let h = 1.3; h < deep; h += 1.5) {
          const [a, b] = [half * 0.8 + (lean * h) / deep, half * 0.8 + (lean * Math.max(0, h - 1.3)) / deep]
          k.bar(beside(steps, i, -a - 0.06, top - h), beside(steps, i, a + 0.06, top - h), 0.06, 0.09)
          k.bar(beside(steps, i, -a, top - h), beside(steps, i, b, top - h + 1.3), 0.05, 0.07)
        }
      } else if (i > s.from && i < s.to - 1)
        for (const q of [-1, 1])
          k.of(M.wood, beam).bar(p(i, q * 0.8, -0.1), p(Math.max(s.from, i - 4), q * 0.6, -0.95), 0.07)
    }
  }
}
export const UPV: V3 = [0, 0, 1]

/** Out over the water. */
export const pier = (k: Mason, w: Way, c: Course, s: Stretch) => {
  const { steps, walk } = c
  const half = w.w / 2 + 0.06
  for (let i = s.from; i < s.to; i++) {
    if ((i - s.from) % 3 === 0)
      k.piece(`P${s.from}${(i - s.from) / 3}`, steps[i]!.x, steps[i]!.y, walk[i]!, (i - s.from) * 0.018)
    const d = dirAt(steps, i)
    const z = walk[i]!
    for (let e = 0; e < 2; e++) {
      const t = (e + 0.5) / 2
      k.of(M.wood, '#a08560', 0.72 + 0.4 * hash(i * 2 + e, w.seed))
      k.at(
        steps[i]!.x + (steps[i + 1]!.x - steps[i]!.x) * t,
        steps[i]!.y + (steps[i + 1]!.y - steps[i]!.y) * t,
        z - 0.045,
        Math.atan2(d[1], d[0]) + (hash(i, e) - 0.5) * 0.06,
        () => k.box(0, 0, 0, STEP / 2 - 0.016, half * 2 + 0.08 * hash(i, e + 4), 0.045),
      )
    }
    for (const q of [-1, 1]) {
      k.of(M.wood, '#5a4634').bar(
        beside(steps, i, q * half * 0.8, z - 0.1),
        beside(steps, i + 1, q * half * 0.8, z - 0.1),
        0.08,
        0.11,
        UPV,
        false,
      )
      if ((i - s.from) % 4 === 2 || i === s.to - 1) {
        const [x, y] = beside(steps, i, q * half, 0)
        k.lathe(
          x,
          y,
          z - 1.4,
          [
            [0.06, 0],
            [0.055, 1.4 + (hash(i, q + 9) < 0.5 ? 0.24 : 0.02)],
          ],
          7,
        )
      }
    }
  }
  const e = s.to
  if (!steps[e]!.dry) {
    const [x, y, z] = beside(steps, e, half * 0.72, walk[e]!)
    k.piece(`Pe${s.from}`, x, y, z, 0.3)
    const d = dirAt(steps, e)
    lantern(k, x, y, z, Math.atan2(d[1], d[0]) - Math.PI / 2, 0.8)
    const b = beside(steps, e - 2, -half * 0.6, z)
    barrel(k, b[0], b[1], z, 0.9)
    k.mark('mooring', beside(steps, e - 1, half + 0.45, steps[e]!.z), Math.atan2(d[1], d[0]))
  }
}

/** A flight of steps with its sides, straight on. */
export const stairs = (k: Mason, w: Way, c: Course, s: Stretch) => {
  const { steps } = c
  const [a, b] = [steps[s.from]!, steps[s.to]!]
  const high = Math.abs(b.z - a.z)
  const n = Math.max(2, Math.round(high / 0.155))
  const m = s.to - s.from
  const low = Math.min(a.z, b.z)
  const half = w.w / 2
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const j = Math.min(s.to - 1, s.from + Math.floor(t * m))
    const f = t * m - (j - s.from)
    const [x, y] = [
      steps[j]!.x + (steps[j + 1]!.x - steps[j]!.x) * f,
      steps[j]!.y + (steps[j + 1]!.y - steps[j]!.y) * f,
    ]
    const d = dirAt(steps, j)
    const z = (b.z > a.z ? a.z + ((i + 1) / n) * high : a.z - (i / n) * high) + 0.03
    const turn = Math.atan2(d[1], d[0])
    const run = (m * STEP) / n
    k.piece(`S${s.from}${i}`, x, y, low, i * 0.03, true)
    k.at(x, y, low - 0.25, turn, () => {
      k.of(M.stone, '#9c927f').box(0, 0, 0, run + 0.02, half * 2 + 0.1, z - low + 0.2, 0, true)
      k.of(M.ashlar, '#b5aa95', 0.88 + 0.2 * hash(i, w.seed)).box(
        0,
        0,
        z - low + 0.19,
        run + 0.05,
        half * 2 + 0.02,
        0.06,
      )
      for (const q of [-1, 1])
        k.of(M.stone, '#a59b88')
          .box(0, q * (half + 0.09), 0, run + 0.02, 0.17, z - low + 0.5, 0, true)
          .of(M.ashlar, '#b9ae9a')
          .box(0, q * (half + 0.09), z - low + 0.5, run + 0.03, 0.23, 0.045)
    })
  }
}

/** Up a high wall: flights of wood, back and forth against it, and a roof on top. */
export const zigzag = (k: Mason, w: Way, c: Course, s: Stretch, lay: Lay) => {
  const { steps } = c
  const [from, to] = [steps[s.from]!, steps[s.to]!]
  const up = to.z > from.z
  const [lo, hi] = up ? [from, to] : [to, from]
  const high = hi.z - lo.z
  // Where the wall is, and which way it runs.
  let [dx, dy] = [hi.x - lo.x, hi.y - lo.y]
  const l = Math.hypot(dx, dy) || 1
  dx /= l
  dy /= l
  let t = 0
  while (t < l && !(lay.at(lo.x + dx * t, lo.y + dy * t) > lo.z + 1)) t += 0.1
  const [wx, wy] = [lo.x + dx * (t - 0.08), lo.y + dy * (t - 0.08)]
  // Square to the wall: straight into it from both sides is the shortest.
  let best: [number, number, number] = [dx, dy, 1e9]
  for (let a = -1.2; a <= 1.2; a += 0.1) {
    const [c2, s2] = [Math.cos(a), Math.sin(a)]
    const [ex, ey] = [dx * c2 - dy * s2, dx * s2 + dy * c2]
    let sum = 0
    for (const q of [-1.4, 1.4]) {
      let r = -1.6
      while (r < 2 && !(lay.at(wx - ey * q + ex * r, wy + ex * q + ey * r) > lo.z + 1)) r += 0.1
      sum += Math.abs(r)
    }
    if (sum < best[2]) best = [ex, ey, sum]
  }
  ;[dx, dy] = best
  const beam = BEAMS[Math.floor(hash(w.seed, 12) * 4)]!
  const flights = Math.max(2, Math.ceil(high / 2.1))
  const each = high / flights
  const [run, wide] = [2.1, 0.62]
  k.on([wx, wy, lo.z], [-dy, dx, 0], [dx, dy, 0], UPV, () => {
    // Along the wall, into it, up.
    const y = -wide / 2 - 0.06
    k.piece(`Z${s.from}`, 0, y, 0, 0, true)
    k.of(M.wood, beam)
    for (const q of [-1, 1])
      for (const r of [0, 1])
        k.box(q * (run / 2 + 0.42), r ? -0.05 : -wide - 0.72, -0.2, 0.12, 0.12, high + (r ? 0.2 : 1.5))
    for (let f = 0; f < flights; f++) {
      const dir = f % 2 ? -1 : 1
      const back = f % 2
      const yy = back ? y : y - wide - 0.02
      const z = f * each
      k.mark('climb', [(-dir * run) / 2, yy, z], 0, s.from)
      k.mark('climb', [(dir * run) / 2, yy, z + each], 0, s.from)
      k.piece(`Z${s.from}f${f}`, 0, yy, z, 0.08 + f * 0.07)
      const n = Math.max(6, Math.round(each / 0.17))
      for (let i = 0; i < n; i++) {
        const u = dir * (-run / 2 + ((i + 0.5) / n) * run)
        k.of(M.wood, '#9a7a54', 0.8 + 0.35 * hash(i, f)).box(
          u,
          yy,
          z + ((i + 1) / n) * each - 0.03,
          run / n + 0.05,
          wide - 0.04,
          0.035,
        )
      }
      k.of(M.wood, beam)
      for (const r of [-1, 1])
        k.bar(
          [(-dir * run) / 2, yy + (r * wide) / 2, z - 0.03],
          [(dir * run) / 2, yy + (r * wide) / 2, z + each - 0.06],
          0.04,
          0.16,
        )
      k.bar([(-dir * run) / 2, yy - wide / 2, z + 0.42], [(dir * run) / 2, yy - wide / 2, z + each + 0.4], 0.035)
      k.of(M.plank, '#8f7048').box(
        dir * (run / 2 + 0.2),
        y - wide / 2 - 0.01,
        z + each - 0.05,
        0.5,
        wide * 2 + 0.06,
        0.05,
      )
      k.of(M.wood, beam).box(dir * (run / 2 + 0.42), y - wide / 2, z + each + 0.4, 0.04, wide * 2, 0.04)
      if (f % 2 === 0) lampAt(k, `Zl${s.from}${f}`, dir * (run / 2 + 0.2), z + each + 0.75, 0.2)
    }
    // The last landing leads in over the edge; a little roof says from afar: here is the way.
    k.piece(`Z${s.from}t`, 0, 0, high, 0.3)
    k.of(M.plank, '#8f7048').box(0, 0.1, high - 0.03, run + 0.9, 1.0, 0.06)
    const look = lookFor(lay.biome(hi.x, hi.y), w.seed)
    const [hw, top] = [run / 2 + 0.7, high + 1.3]
    for (const q of [0, 1])
      k.on(
        [0, q ? 0.32 : -wide * 2 - 0.45, top],
        [q ? -1 : 1, 0, 0],
        [0, q ? -0.78 : 0.78, 0.62],
        [0, q ? 0.62 : -0.62, 0.78],
        () =>
          cover(
            k,
            `Zr${s.from}${q}`,
            { ...look, roof: 'gable' },
            [-hw, hw],
            1.05,
            () => -hw,
            () => hw,
            w.seed + q,
            !!q,
            0.3,
          ),
      )
    ridge(k, `Zg${s.from}`, look, [-hw, -wide - 0.07, top + 0.68], [hw, -wide - 0.07, top + 0.68], w.seed)
  })
  void onSide
}
