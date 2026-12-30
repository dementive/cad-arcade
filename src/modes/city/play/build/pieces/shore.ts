/** Places on the water: harbor, fisher, lighthouse, and the pond. */

import { house } from '../house'
import { roofOver, shapeOf } from '../shape'
import { type Item, type Site, global } from '../item'
import { type Mason, hash } from '../mason'
import { M } from '../matter'
import { crate, barrel, doorAt, windowAt } from '../trim'
import { lantern } from '../ways'
import { type Kind, base, part, g, under, UP, low, disc } from './kit'
import { wetSide } from './works'

/** Boards over the water in front of a side. */
const deck = (k: Mason, i: Item, s: Site, key: string, x0: number, x1: number, y0: number, y1: number, z: number) => {
  const n = Math.max(2, Math.round((y1 - y0) / 0.14))
  for (let q = 0; q < n; q++) {
    if (q % 5 === 0) k.piece(`${key}${q / 5}`, (x0 + x1) / 2, y0 + ((q + 2) / n) * (y1 - y0), z, 0.1 + q * 0.01)
    k.of(M.wood, '#9a7f5c', 0.72 + 0.4 * hash(q, i.seed)).box(
      (x0 + x1) / 2 + (hash(q, 3) - 0.5) * 0.05,
      y0 + ((q + 0.5) / n) * (y1 - y0),
      z - 0.05,
      x1 - x0,
      (y1 - y0) / n - 0.02,
      0.05,
    )
  }
  k.piece(`${key}p`, 0, 0, z, 0.1, true)
  for (let u = x0 + 0.1; u <= x1; u += Math.max(0.8, (x1 - x0 - 0.2) / Math.max(1, Math.round((x1 - x0) / 1.3))))
    for (let v = y0 + 0.1; v <= y1; v += Math.max(0.8, (y1 - y0 - 0.2) / Math.max(1, Math.round((y1 - y0) / 1.3)))) {
      const h = s.alone ? -0.6 : Math.max(-4, s.ground(...global(i, u, v)) - i.z)
      k.of(M.wood, '#54412f').lathe(
        u,
        v,
        h - 0.2,
        [
          [0.065, 0],
          [0.06, z - h + 0.2 + (hash(u * 9, v) < 0.35 ? 0.25 : 0)],
        ],
        7,
      )
    }
}
export const harbor: Kind = {
  name: 'Harbor',
  l: [5, 4, 8],
  d: [3.4, 3, 4.4],
  h: [1, 1, 2],
  on: 'shore',
  top: (i, x, y) => {
    const w = wideOf(i)
    return y > -i.d / 2 + 1.5 && x < w - i.l / 2
      ? roofOver(
          shapeOf({ ...i, l: w, d: i.d - 1.5, look: { ...i.look, roof: 'gable' } }),
          x + i.l / 2 - w / 2,
          y - 0.75,
        )
      : 0.15
  },
  build: (k, i, s) => {
    base(k, i)
    // The side with water is its front.
    const w = wideOf(i)
    const flip = s.alone
      ? false
      : (() => {
          const at = (v: number) =>
            [-0.3, 0, 0.3].filter((e) => {
              const q = s.water(...global(i, e * i.l, v))
              return q === q
            }).length
          return at(i.d / 2) > at(-i.d / 2)
        })()
    const j: Item = flip ? { ...i, turn: i.turn + Math.PI } : i
    base(k, j)
    deck(k, j, s, 'q', -i.l / 2, i.l / 2, -i.d / 2 - 0.5, i.d / 2, 0.02)
    part(
      k,
      j,
      s,
      'h',
      -i.l / 2 + w / 2,
      0.75,
      w,
      i.d - 1.5,
      i.h,
      0,
      { roof: 'gable', wall: i.look.wall === 'log' ? 'plank' : i.look.wall },
      { ivy: 0 },
      false,
    )
    base(k, j)
    // A crane, and what it has set down.
    const [x, y] = [i.l / 2 - 0.9, -i.d / 2 + 0.55]
    k.piece('crane', x, y, 0, 0.3, true)
    k.of(M.wood, '#5a4634').box(x, y, 0, 0.6, 0.6, 0.12).box(x, y, 0.1, 0.15, 0.15, 1.7)
    k.bar([x, y, 1.65], [x + 0.35, y - 1.15, 2.3], 0.1).bar([x, y, 0.85], [x + 0.2, y - 0.66, 1.98], 0.07)
    k.of(M.metal, '#2b2b2d').bar([x + 0.33, y - 1.1, 2.26], [x + 0.33, y - 1.1, 1.0], 0.014)
    crate(k, x + 0.33, y - 1.1, 0.78, 0.26, 0.4)
    k.piece('load', 0, 0, 0, 0.45)
    for (let q = 0; q < 6; q++) {
      const [u, v] = [i.l / 2 - 0.35 - (q % 3) * 0.3, i.d / 2 - 0.35 - Math.floor(q / 3) * 0.32]
      if (hash(q, i.seed) < 0.5) barrel(k, u, v, 0.02, 1)
      else crate(k, u, v, 0.02, 0.25, hash(q, 5))
    }
    crate(k, i.l / 2 - 0.5, i.d / 2 - 0.4, 0.24, 0.22, 0.7)
    k.piece('lan', -i.l / 2 + 0.15, -i.d / 2 - 0.3, 0, 0.4, true)
    lantern(k, -i.l / 2 + 0.15, -i.d / 2 - 0.3, 0.02, 0, 0.95)
    k.of(M.metal, '#3a3835')
    for (const u of [-i.l * 0.25, 0.1, i.l * 0.42])
      k.lathe(
        u,
        -i.d / 2 - 0.38,
        0.02,
        [
          [0.05, 0],
          [0.05, 0.11],
          [0.08, 0.13],
          [0.08, 0.17],
        ],
        8,
      )
    k.mark('ship', [-i.l * 0.12, -i.d / 2 - 1.15, -0.3], 0)
    k.mark('mooring', [i.l * 0.36, -i.d / 2 - 1.5, -0.3], 0)
  },
}
const wideOf = (i: Item) => Math.max(2.2, i.l * 0.52)
export const fisher: Kind = {
  name: 'Fish hut',
  l: [2.2, 1.8, 3.2],
  d: [1.9, 1.6, 2.6],
  h: [1, 1, 2],
  on: 'shore',
  build: (k, i, s) => {
    house(k, { ...i, look: { ...i.look, wall: 'plank', roof: i.look.roof === 'flat' ? 'gable' : i.look.roof } }, s, {
      ivy: 0,
    })
    base(k, i)
    const w = Math.max(0, wetSide(i, s))
    const [l, d] = w % 2 ? [i.d, i.l] : [i.l, i.d]
    k.at(0, 0, 0, [0, Math.PI / 2, Math.PI, -Math.PI / 2][w]!, () => {
      const j: Item = { ...i, turn: i.turn + [0, Math.PI / 2, Math.PI, -Math.PI / 2][w]! }
      deck(k, j, s, 'dk', -l / 2 + 0.1, l / 2 + 0.25, -d / 2 - 1, -d / 2 - 0.02, 0)
      k.piece('net', l / 2, -d / 2 - 0.6, 0, 0.4)
      k.of(M.wood, '#6b4f38')
        .box(l / 2 + 0.15, -d / 2 - 0.9, 0, 0.05, 0.05, 0.9)
        .box(l / 2 + 0.15, -d / 2 - 0.15, 0, 0.05, 0.05, 0.9)
        .bar([l / 2 + 0.15, -d / 2 - 1, 0.86], [l / 2 + 0.15, -d / 2, 0.86], 0.03)
      k.of(M.cloth, '#5f7f86')
      for (let q = 0; q < 5; q++)
        k.quad(
          [l / 2 + 0.15, -d / 2 - 0.9 + q * 0.15, 0.25 + 0.1 * hash(q, 2)],
          [l / 2 + 0.15, -d / 2 - 0.75 + q * 0.15, 0.25 + 0.1 * hash(q + 1, 2)],
          [l / 2 + 0.15, -d / 2 - 0.75 + q * 0.15, 0.86],
          [l / 2 + 0.15, -d / 2 - 0.9 + q * 0.15, 0.86],
          [q, 2, q + 1, 2, q + 1, 0, q, 0],
        )
      barrel(k, -l / 2 + 0.25, -d / 2 - 0.75, 0, 0.9)
      k.mark('mooring', [0.1, -d / 2 - 1.5, -0.3], 0)
    })
  },
}
export const lighthouse: Kind = {
  name: 'Lighthouse',
  l: [1.9, 1.9, 1.9],
  d: [1.9, 1.9, 1.9],
  h: [4, 3, 7],
  round: true,
  top: (i, x, y) => (Math.hypot(x, y) < 0.95 ? i.h * 1.05 + 1.4 : -Infinity),
  build: (k, i, s) => {
    base(k, i)
    const h = i.h * 1.05
    const r = (z: number) => 0.92 - 0.34 * Math.sqrt(Math.max(0, z / h))
    const c = ['#c4452f', '#2f5d8a', '#c4452f', '#3a3a3c'][Math.floor(g(i, 1) * 4)]!
    k.piece('foot', 0, 0, 0, 0, true)
    k.of(M.stone, '#9a8f7d').lathe(
      0,
      0,
      -1.1,
      [
        [1.12, 0],
        [1.02, 1.15],
      ],
      16,
    )
    under(k, i, s, 1.12, 1.1, '#9a8f7d')
    const n = i.h + 1
    for (let f = 0; f < n; f++) {
      const [a, b] = [(f / n) * h, ((f + 1) / n) * h]
      k.piece(`b${f}`, 0, 0, a, 0.05 + f * 0.06, true)
      k.of(M.plaster, f % 2 ? '#f3eee4' : c).lathe(
        0,
        0,
        a + 3,
        [
          [r(a), -3],
          [r((a + b) / 2), (b - a) / 2 - 3],
          [r(b), b - a - 3],
        ],
        18,
        false,
      )
    }
    const wall = (a: number, z: number, fn: () => void) =>
      k.on(
        [Math.cos(a) * (r(z) - 0.03), Math.sin(a) * (r(z) - 0.03), 0],
        [-Math.sin(a), Math.cos(a), 0],
        [-Math.cos(a), -Math.sin(a), 0],
        UP,
        fn,
      )
    const d = {
      trim: '#efe6d2',
      shut: null,
      shape: 'arch' as const,
      seed: i.seed,
      stone: true,
      green: [],
      beam: '#5a4230',
    }
    const da = s.doors[0] ? [-Math.PI / 2, 0, Math.PI / 2, Math.PI][s.doors[0].side]! : -Math.PI / 2
    wall(da, 0.3, () => doorAt(k, 'd', 0, 0, d, { drop: 0.1 - low(i, s, Math.cos(da) * 1.2, Math.sin(da) * 1.2) }))
    for (let f = 1; f < i.h; f++)
      wall(da + f * 1.9, f + 0.4, () => windowAt(k, `v${f}`, { u: 0, v: f * 1.05 + 0.2, w: 0.2, h: 0.36 }, d))
    const t = r(h)
    k.piece('top', 0, 0, h, 0.4)
    k.of(M.ashlar, '#d9d0bd').lathe(
      0,
      0,
      h - 0.12,
      [
        [t, 0],
        [t + 0.24, 0.12],
        [t + 0.24, 0.18],
        [0.1, 0.18],
      ],
      18,
      false,
    )
    k.of(M.metal, '#2b2b2d')
    for (let q = 0; q < 14; q++) {
      const [a, b] = [(q / 14) * 6.283, ((q + 1) / 14) * 6.283]
      const e = t + 0.21
      k.box(Math.cos(a) * e, Math.sin(a) * e, h + 0.06, 0.022, 0.022, 0.28).bar(
        [Math.cos(a) * e, Math.sin(a) * e, h + 0.33],
        [Math.cos(b) * e, Math.sin(b) * e, h + 0.33],
        0.022,
      )
    }
    k.of(M.lamp, '#ffd98a').lathe(
      0,
      0,
      h + 0.1,
      [
        [0.2, 0],
        [0.24, 0.25],
        [0.2, 0.5],
      ],
      12,
    )
    k.of(M.metal, '#2b2b2d')
    for (let q = 0; q < 8; q++) {
      const a = (q / 8) * 6.283
      k.box(Math.cos(a) * 0.36, Math.sin(a) * 0.36, h + 0.06, 0.03, 0.03, 0.62)
    }
    k.of(M.copper, '#8a6248').lathe(
      0,
      0,
      h + 0.66,
      [
        [0.48, 0],
        [0.4, 0.12],
        [0.2, 0.3],
        [0.05, 0.36],
        [0.04, 0.5],
      ],
      14,
    )
    k.mark('beam', [0, 0, h + 0.36])
  },
}
export const pond: Kind = {
  name: 'Pond',
  l: [3.4, 1.6, 8],
  d: [2.6, 1.4, 6],
  h: [1, 1, 1],
  thin: true,
  noDoor: true,
  on: 'flat',
  top: () => 0.1,
  margin: 0.1,
  build: (k, i, s) => {
    base(k, i)
    k.piece('w', 0, 0, 0)
    const n = 26
    const rim = (q: number, e: number): [number, number] => {
      const a = (q / n) * 6.2832
      const w = 1 + 0.09 * Math.sin(a * 2 + i.seed * 9) + 0.06 * Math.sin(a * 3 + i.seed * 20)
      return [Math.cos(a) * (i.l / 2) * w * e, Math.sin(a) * (i.d / 2) * w * e]
    }
    const z = Math.max(...[0, 6, 13, 19].map((q) => low(i, s, ...rim(q, 0.9)))) + 0.05
    k.of(M.dirt, '#9a8258')
    for (let q = 0; q < n; q++) {
      const [a, b, c, d] = [rim(q, 0.9), rim(q + 1, 0.9), rim(q + 1, 1.05), rim(q, 1.05)]
      k.quad(
        [...a, z],
        [...d, low(i, s, ...d) + 0.01],
        [...c, low(i, s, ...c) + 0.01],
        [...b, z],
        [a[0], a[1], d[0], d[1], c[0], c[1], b[0], b[1]],
        UP,
      )
    }
    k.of(M.water, '#2f7f8a')
    for (let q = 0; q < n; q += 2) {
      const [a, b, c] = [rim(q, 0.93), rim(q + 1, 0.93), rim(q + 2, 0.93)]
      k.quad([0, 0, z + 0.012], [...a, z + 0.012], [...b, z + 0.012], [...c, z + 0.012], [0, 0, ...a, ...b, ...c], UP)
    }
    for (let q = 0; q < n; q++) {
      const h = hash(q, i.seed)
      const [x, y] = rim(q + h, 0.97)
      if (q % 5 === 0) k.piece(`e${q}`, x, y, z, 0.1 + q * 0.012)
      if (h < 0.72)
        k.of(M.stone, ['#a39a88', '#b3a78e', '#8f9190'][q % 3]!).ball(
          x,
          y,
          z + 0.01,
          0.13 + h * 0.1,
          0.11 + h * 0.08,
          0.09,
          0.4,
          q,
          6,
        )
      else
        for (let e = 0; e < 7; e++) {
          const [rx, ry] = rim(q + h + (hash(e, q) - 0.5) * 0.8, 0.88)
          k.of(M.leaf, e % 2 ? '#7f9a4a' : '#5f8a3c').bar(
            [rx, ry, z],
            [rx + 0.05, ry, z + 0.4 + 0.25 * hash(e, q + 2)],
            0.018,
            0.03,
          )
          if (e % 3 === 0) k.of(M.wood, '#6b4226').bar([rx + 0.05, ry, z + 0.45], [rx + 0.055, ry, z + 0.58], 0.04)
        }
    }
    for (let q = 0; q < 5; q++) {
      const [x, y] = rim(hash(q, i.seed + 3) * n, 0.35 + 0.4 * hash(q, 7))
      k.piece(`l${q}`, x, y, z, 0.35)
      k.of(M.leaf, '#4f8a45')
      disc(k, x, y, z + 0.025, 0.12, 8)
      if (q % 2) k.leaves(x, y, z + 0.06, 0.05, 0.05, 0.03, 8, 0.06, q, ['#f7d3dc', '#f2b8c8'], M.petal)
    }
    k.mark('ducks', [0, 0, z + 0.02], 0, Math.min(i.l, i.d) * 0.3)
  },
}
