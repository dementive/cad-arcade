/** Walls, fences and hedges drawn by hand: the wall itself, its towers and the hats on top. */

import type { Way } from './item'
import { type Mason, hash, type V3 } from './mason'
import { M } from './matter'
import { country, DOORS, PLASTERS, lookFor } from './style'
import { lampAt } from './trim'
import { type Course, type Lay, STEP, dirAt, type Step } from './ways'
import { beside, UPV } from './ways-bridges'

/** Walls, fences and hedges follow the ground. */
export const wall = (k: Mason, w: Way, c: Course, lay: Lay) => {
  const { steps } = c
  const n = steps.length
  const biome = lay.biome(steps[0]!.x, steps[0]!.y)
  const inGate = (s: number) => c.gates.find((g) => Math.abs(g.s - s) < g.w / 2)
  const run = (i: number) => i * STEP
  if (w.kind === 'fence') {
    const white = hash(w.seed, 2) < 0.4
    for (let i = 0; i < n; i += 3) {
      const p = steps[i]!
      if (!(p.z > -Infinity) || !p.dry || inGate(run(i)) || p.in >= 0) continue
      k.piece(`F${i / 3}`, p.x, p.y, p.z, i * 0.01, true)
      k.of(M.wood, white ? '#e8e0cf' : '#8a6c4c', 0.85 + 0.25 * hash(i, w.seed)).box(
        p.x,
        p.y,
        p.z - 0.15,
        0.065,
        0.065,
        0.62,
        0.15,
      )
      const j = Math.min(n - 1, i + 3)
      const q = steps[j]!
      if (j <= i || !(q.z > -Infinity) || !q.dry || inGate(run(j)) || Math.abs(q.z - p.z) > 0.8) continue
      for (const h of [0.2, 0.38])
        k.bar(
          [p.x, p.y, p.z + h + 0.03 * (hash(i, h) - 0.5)],
          [q.x, q.y, q.z + h + 0.03 * (hash(i, h + 1) - 0.5)],
          0.03,
          0.065,
        )
      if (white && !k.coarse)
        for (let e = 0; e < 5; e++) {
          const t = (e + 0.5) / 5
          k.box(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t + 0.03, 0.05, 0.05, 0.45, 0.4)
        }
      else if (hash(i, w.seed + 8) < 0.22)
        k.leaves(p.x, p.y, p.z + 0.1, 0.16, 0.16, 0.14, 24, 0.07, i, country(biome).green)
      if (hash(i, w.seed + 5) < 0.12) k.mark('perch', [p.x, p.y, p.z + 0.48])
    }
    for (const [gi, g] of c.gates.entries()) {
      const i = Math.max(1, Math.min(n - 2, Math.round(g.s / STEP)))
      const d = dirAt(steps, i)
      k.piece(`FG${gi}`, steps[i]!.x, steps[i]!.y, steps[i]!.z, 0.2, true)
      for (const q of [-1, 1]) {
        const [x, y] = [steps[i]!.x + d[0] * q * g.w * 0.5, steps[i]!.y + d[1] * q * g.w * 0.5]
        k.of(M.wood, '#6b4f38').box(x, y, steps[i]!.z - 0.1, 0.1, 0.1, 1.25)
      }
      k.bar(
        [steps[i]!.x - d[0] * (g.w * 0.5 + 0.15), steps[i]!.y - d[1] * (g.w * 0.5 + 0.15), steps[i]!.z + 1.13],
        [steps[i]!.x + d[0] * (g.w * 0.5 + 0.15), steps[i]!.y + d[1] * (g.w * 0.5 + 0.15), steps[i]!.z + 1.13],
        0.09,
        0.09,
      )
      k.leaves(
        steps[i]!.x,
        steps[i]!.y,
        steps[i]!.z + 1.18,
        Math.abs(d[0]) * g.w * 0.55 + 0.1,
        Math.abs(d[1]) * g.w * 0.55 + 0.1,
        0.11,
        60,
        0.075,
        gi + w.seed,
        country(biome).green,
      )
      k.leaves(
        steps[i]!.x,
        steps[i]!.y,
        steps[i]!.z + 1.2,
        Math.abs(d[0]) * g.w * 0.55 + 0.1,
        Math.abs(d[1]) * g.w * 0.55 + 0.1,
        0.12,
        24,
        0.055,
        gi + w.seed + 3,
        ['#e2554a', '#f3f0ea', '#d86fa4'],
        M.petal,
      )
    }
    return
  }
  if (w.kind === 'hedge') {
    for (let i = 0; i < n; i += 2) {
      const p = steps[i]!
      if (!p.dry || inGate(run(i)) || p.in >= 0) continue
      k.piece(`H${i / 2}`, p.x, p.y, p.z, i * 0.01, true)
      k.of(M.leaf, country(biome).green[0]!, 0.55).ball(p.x, p.y, p.z + 0.25, 0.3, 0.3, 0.27, 0.2, i, 6)
      k.leaves(p.x, p.y, p.z + 0.27, 0.34, 0.34, 0.31, 46, 0.1, i + w.seed, country(biome).green)
      if (hash(w.seed, 4) < 0.5)
        k.leaves(p.x, p.y, p.z + 0.32, 0.35, 0.35, 0.3, 7, 0.06, i + w.seed + 5, ['#f3f0ea', '#e9a0b8'], M.petal)
    }
    return
  }
  // Of stone, with a walk on top and teeth, stepping with the ground.
  const color = ['#a99f8b', '#b1a48c', '#9d978a'][Math.floor(hash(w.seed, 1) * 3)]!
  const half = 0.2
  const crown = steps.map((p, i) => {
    let h = -Infinity
    for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++)
      if (steps[j]!.z > -Infinity && Math.abs(steps[j]!.z - p.z) < 2.6) h = Math.max(h, steps[j]!.z)
    return h + w.h
  })
  for (let i = 0; i + 1 < n; i++) {
    const [p, q] = [steps[i]!, steps[i + 1]!]
    if (i % 3 === 0) k.piece(`W${i / 3}`, p.x, p.y, p.z, i * 0.01, true)
    if (!(p.z > -Infinity) && !(q.z > -Infinity)) continue
    if (!(crown[i]! > -Infinity) || !(crown[i + 1]! > -Infinity)) continue
    const gate = inGate(run(i) + STEP / 2)
    const foot = (s: Step, o: number) => {
      const d = dirAt(steps, i)
      const h = lay.at(s.x - d[1] * o, s.y + d[0] * o)
      return (h > -Infinity ? h : s.z) - 0.15
    }
    const top = Math.round(Math.max(crown[i]!, crown[i + 1]!) / 0.12) * 0.12
    const [u0, u1] = [run(i), run(i + 1)]
    const lowG = gate
      ? gate.z + 0.62 + 0.42 * Math.sqrt(Math.max(0, 1 - ((run(i) + STEP / 2 - gate.s) / (gate.w / 2)) ** 2))
      : 0
    k.of(M.stone, color)
    const d = dirAt(steps, i)
    for (const e of [-1, 1]) {
      const [a, b] = [
        beside(steps, i, e * half, gate ? lowG : foot(p, e * half)),
        beside(steps, i + 1, e * half, gate ? lowG : foot(q, e * half)),
      ]
      const [a2, b2]: [V3, V3] = [
        [a[0] + d[1] * e * 0.03, a[1] - d[0] * e * 0.03, top],
        [b[0] + d[1] * e * 0.03, b[1] - d[0] * e * 0.03, top],
      ]
      k.quad(a, b, b2, a2, [u0, a[2], u1, b[2], u1, top, u0, top], [-d[1] * e, d[0] * e, 0.05])
    }
    if (gate)
      k.of(M.stone, color, 0.7).quad(
        beside(steps, i, half, lowG),
        beside(steps, i + 1, half, lowG),
        beside(steps, i + 1, -half, lowG),
        beside(steps, i, -half, lowG),
        [0, u0, 0, u1, 0.4, u1, 0.4, u0],
      )
    // The crown: slabs that stick out, and a tooth on every other.
    k.of(M.ashlar, '#b9ae99', 0.9 + 0.2 * hash(i, w.seed))
    const mid: V3 = [(p.x + q.x) / 2, (p.y + q.y) / 2, 0]
    k.at(mid[0], mid[1], top - 0.02, Math.atan2(q.y - p.y, q.x - p.x), () => {
      k.box(0, 0, 0, STEP + 0.02, half * 2 + 0.09, 0.07)
      if (w.h > 1.05 && i % 3 !== 0) k.of(M.stone, color).box(0, -half + 0.03, 0.06, STEP + 0.01, 0.12, 0.2, 0, true)
      if (
        top - Math.max(crown[Math.max(0, i - 1)]!, 0) > 0.3 ||
        (i > 0 && Math.abs(Math.round(Math.max(crown[i - 1]!, crown[i]!) / 0.12) * 0.12 - top) > 0.05)
      )
        k.of(M.stone, color).box(-STEP / 2, 0, -0.5, 0.04, half * 2, 0.5)
    })
    if (!k.coarse && hash(i, w.seed + 6) < 0.05) k.mark('perch', [mid[0], mid[1], top + 0.05])
    if (!k.coarse && hash(Math.floor(i / 4), w.seed + 7) < 0.3 && !gate && !country(biome).snow) {
      const e = hash(Math.floor(i / 4), w.seed + 8) < 0.5 ? -1 : 1
      for (let j = 0; j < 9; j++) {
        const t = hash(i * 9 + j, 3)
        const h =
          foot(p, e * half) + 0.15 + hash(i * 9 + j, 4) * Math.min(1.2, w.h) * (0.5 + 0.5 * hash(Math.floor(i / 4), 9))
        k.leaf(
          [p.x + (q.x - p.x) * t - d[1] * e * (half + 0.03), p.y + (q.y - p.y) * t + d[0] * e * (half + 0.03), h],
          [-d[1] * e, d[0] * e, 0.2],
          0.085,
          hash(i * 9 + j, 5) * 6.28,
          country(biome).green[j % country(biome).green.length]!,
          M.leaf,
          0.7 + 0.5 * hash(j, i),
        )
      }
    }
  }
  for (const e of [0, n - 1]) {
    const p = steps[e]!
    if (!(crown[e]! > -Infinity)) continue
    const d = dirAt(steps, e)
    k.at(p.x, p.y, 0, Math.atan2(d[1], d[0]), () => {
      k.piece(`We${e ? 1 : 0}`, 0, 0, p.z, 0.1, true)
      k.of(M.ashlar, color, 1.08).box(0, 0, p.z - 0.2, 0.34, 0.54, crown[e]! - p.z + 0.32)
      k.box(0, 0, crown[e]! + 0.12, 0.42, 0.62, 0.07)
    })
  }
  for (const [gi, g] of c.gates.entries()) {
    const i = Math.max(1, Math.min(n - 2, Math.round(g.s / STEP)))
    const d = dirAt(steps, i)
    k.piece(`WG${gi}`, steps[i]!.x, steps[i]!.y, g.z, 0.2, true)
    k.at(steps[i]!.x, steps[i]!.y, g.z, Math.atan2(d[1], d[0]), () => {
      for (const q of [-1, 1]) {
        k.of(M.ashlar, '#b9ae99')
        k.box(q * (g.w / 2 + 0.05), 0, -0.2, 0.2, 0.52, 0.85)
        for (const e of [-1, 1])
          k.at(0, 0, 0, e > 0 ? Math.PI : 0, () => lampAt(k, `WL${gi}${q}${e}`, q * (g.w / 2 + 0.28), 0.86, 0.36))
      }
      const m = 9
      for (const e of [-1, 1])
        for (let j = 0; j < m; j++) {
          const [a, b] = [(j / m) * Math.PI, ((j + 1) / m) * Math.PI]
          const o = (t: number, r: number): V3 => [
            Math.cos(t) * (g.w / 2 - 0.04 + r),
            e * 0.25,
            0.62 + Math.sin(t) * (0.42 + r),
          ]
          k.of(M.ashlar, '#b9ae99', 0.84 + 0.3 * hash(j, gi)).quad(
            o(a, 0),
            o(a, 0.17),
            o(b, 0.17),
            o(b, 0),
            [j, 0, j, 0.17, j + 0.15, 0.17, j + 0.15, 0],
            [0, e, 0],
          )
        }
    })
  }
  void DOORS
  void PLASTERS
  for (const t of c.towers) tower(k, t, w, lay)
}

/** Where walls meet: round, a little higher, with a pointed hat. */
const tower = (k: Mason, t: Course['towers'][number], w: Way, lay: Lay) => {
  const h = w.h + 0.75
  const look = lookFor(lay.biome(t.x, t.y), w.seed + 1)
  k.piece(`T${t.key}`, t.x, t.y, t.z, 0.15, true)
  k.of(M.stone, '#a99f8b').lathe(
    t.x,
    t.y,
    t.z - 0.5,
    [
      [t.r + 0.08, 0],
      [t.r + 0.05, 0.6],
      [t.r, 0.7],
      [t.r - 0.02, h + 0.5],
    ],
    14,
    false,
  )
  k.of(M.ashlar, '#b9ae99').lathe(
    t.x,
    t.y,
    t.z + h,
    [
      [t.r, 0],
      [t.r + 0.1, 0.06],
      [t.r + 0.1, 0.14],
      [t.r - 0.02, 0.14],
    ],
    14,
    false,
  )
  k.of(M.stone, '#a99f8b').lathe(
    t.x,
    t.y,
    t.z + h + 0.12,
    [
      [t.r - 0.03, 0],
      [t.r - 0.03, 0.4],
    ],
    14,
    false,
  )
  k.piece(`Tr${t.key}`, t.x, t.y, t.z + h + 0.5, 0.35)
  hat(k, t.x, t.y, t.z + h + 0.44, t.r + 0.2, (t.r + 0.2) * 1.7, look, w.seed)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + w.seed * 3
    k.on(
      [t.x + Math.cos(a) * (t.r - 0.005), t.y + Math.sin(a) * (t.r - 0.005), t.z + h * 0.62],
      [-Math.sin(a), Math.cos(a), 0],
      [-Math.cos(a), -Math.sin(a), 0],
      UPV,
      () => {
        k.raw(M.glass, hash(i, w.seed), 0).box(0, 0, 0, 0.1, 0.02, 0.32)
      },
    )
  }
}

/** A pointed roof on something round, tile by tile. */
export const hat = (
  k: Mason,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  look: { top: Way['look']['top']; hue: number },
  seed: number,
  flare = 0.12,
) => {
  const full = { ...lookFor('downtown', 1), ...look }
  const color = topHat(full)
  if (k.coarse || look.top === 'thatch' || look.top === 'copper') {
    k.of(look.top === 'thatch' ? M.thatch : look.top === 'copper' ? M.copper : M.roof, color).lathe(
      x,
      y,
      z,
      [
        [r, 0],
        [r * 0.72, h * (0.28 - flare * 0.4)],
        [r * 0.36, h * 0.62],
        [0.012, h],
      ],
      16,
      false,
    )
    k.of(M.plank, '#6a5038').lathe(
      x,
      y,
      z - 0.03,
      [
        [r * 0.5, 0.05],
        [r, 0],
      ],
      12,
      false,
    )
  } else {
    const l = Math.hypot(r, h)
    const rows = Math.max(4, Math.round(l / 0.17))
    const prof = (t: number): [number, number] => [
      r * (1 - t) * (1 - flare * Math.sin(t * Math.PI)),
      h * t - flare * 0.35 * h * Math.sin(t * Math.PI) * 0.6,
    ]
    for (let i = 0; i < rows; i++) {
      const [r0, z0] = prof(i / rows)
      const [r1, z1] = prof(Math.min(1, (i + 1.25) / rows))
      const n = Math.max(5, Math.round((r0 * 6.283) / 0.2))
      for (let j = 0; j < n; j++) {
        const [a, b] = [((j + (i % 2) / 2) / n) * 6.2832, ((j + 1 + (i % 2) / 2) / n) * 6.2832]
        const t = 0.04 + 0.02 * hash(i * 31 + j, seed)
        const p = (g: number, q: number, h2: number): V3 => [x + Math.cos(g) * q, y + Math.sin(g) * q, z + h2]
        k.of(
          look.top === 'slate' ? M.slate : look.top === 'shingle' ? M.wood : M.tile,
          color,
          0.78 + 0.44 * hash(i * 17 + j, seed + 1),
        )
        const s = r / l
        const nn = (g: number, w = 0): V3 => [Math.cos(g + w) * (h / l), Math.sin(g + w) * (h / l), s]
        k.quad(
          p(a + 0.01, r0 + t, z0),
          p(b - 0.01, r0 + t, z0),
          p(b - 0.01, r1 + 0.006, z1),
          p(a + 0.01, r1 + 0.006, z1),
          [a * r, z0, b * r, z0, b * r, z1, a * r, z1],
          [nn(a, -0.3), nn(b, 0.3), nn(b, 0.3), nn(a, -0.3)],
        )
        k.quad(
          p(a + 0.01, r0 - 0.02, z0 - 0.01),
          p(b - 0.01, r0 - 0.02, z0 - 0.01),
          p(b - 0.01, r0 + t, z0),
          p(a + 0.01, r0 + t, z0),
          [0, 0, 0.2, 0, 0.2, 0.05, 0, 0.05],
        )
      }
    }
    k.of(M.plank, '#6a5038').lathe(
      x,
      y,
      z - 0.03,
      [
        [r * 0.4, 0.04],
        [r, 0],
      ],
      12,
      false,
    )
  }
  k.of(M.metal, '#c9a24a').lathe(
    x,
    y,
    z + h - 0.05,
    [
      [0.03, 0],
      [0.045, 0.06],
      [0.02, 0.1],
      [0.012, 0.34],
    ],
    6,
  )
}
const topHat = (l: { top: Way['look']['top']; hue: number }) =>
  ({
    tile: ['#b4573a', '#a24a36', '#c06a44', '#8f4a3c', '#b8713f'],
    thatch: ['#b79a5c', '#a88b50', '#9b8456'],
    slate: ['#5c6672', '#6a6f78', '#55606a', '#6d6470'],
    copper: ['#8a6248', '#7d6a52'],
    shingle: ['#7a6048', '#8b6c4e', '#6b5a4c'],
  })[l.top][l.hue % ({ tile: 5, thatch: 3, slate: 4, copper: 2, shingle: 3 } as const)[l.top]]!
