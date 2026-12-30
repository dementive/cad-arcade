/** What stands round a town square: well, market, inn, hall, chapel, baths. */

import { round, house } from '../house'
import { cover } from '../roofs'
import { onSide, STOREY, roofOver, shapeOf } from '../shape'
import { global } from '../item'
import { hash, type V3 } from '../mason'
import { M } from '../matter'
import { topColor, country } from '../style'
import { barrel, crate, SEAT, doorAt, windowAt } from '../trim'
import { lantern } from '../ways'
import { type Kind, base, under, disc, UP, low, floor, awning, wares, sign } from './kit'

export const well: Kind = {
  name: 'Well',
  l: [1.4, 1.2, 7],
  d: [1.4, 1.2, 7],
  h: [1, 1, 1],
  round: true,
  noDoor: true,
  thin: true,
  on: 'hole',
  top: () => 1.1,
  build: (k, i, s) => {
    base(k, i)
    const r = i.l / 2 - 0.22
    const big = r > 0.75
    const n = Math.max(12, Math.round(r * 14))
    k.piece('ring', 0, 0, 0, 0, true)
    k.of(M.stone, '#a59a86').lathe(
      0,
      0,
      -0.35,
      [
        [r + 0.2, 0],
        [r + 0.18, 0.72],
        [r, 0.72],
        [r, 0],
      ],
      n,
      false,
    )
    under(k, i, s, r + 0.2, 0.35, '#a59a86')
    k.of(M.ashlar, '#bdb29c').lathe(
      0,
      0,
      0.35,
      [
        [r + 0.24, 0],
        [r + 0.24, 0.07],
        [r - 0.03, 0.07],
        [r - 0.03, 0],
      ],
      n,
      false,
      true,
    )
    if (!big) {
      k.of(M.water, '#1d4a55')
      disc(k, 0, 0, 0.12, r)
    }
    // Two posts, a roof over them, a drum with a rope.
    const p = Math.min(r + 0.1, 1.5)
    const top = big ? 1.5 : 1.1
    k.piece('roof', 0, 0, 0.3, 0.2, true)
    k.of(M.wood, '#6b4f38')
    if (big) {
      for (const v of [-0.4, 0.4]) k.bar([-r - 0.15, v, 0.38], [r + 0.15, v, 0.38], 0.16)
      for (let u = -Math.floor(r / 0.17) * 0.17; u <= r; u += 0.17)
        if (Math.abs(u) > 0.35)
          k.of(M.wood, '#92734e', 0.8 + 0.3 * hash(u * 9, i.seed)).box(u, 0, 0.44, 0.15, 1.15, 0.045)
    }
    k.of(M.wood, '#6b4f38')
    const z = big ? 0.45 : 0.3
    for (const q of [-1, 1]) k.box(q * p, 0, z, 0.1, 0.1, top - z + 0.1)
    k.on([-p, 0, z + (top - z) * 0.55], [0, 1, 0], UP, [1, 0, 0], () =>
      k.lathe(
        0,
        0,
        0,
        [
          [0.07, 0],
          [0.07, p * 2],
        ],
        8,
      ),
    )
    k.of(M.straw, '#c9b07a').bar([0.05, 0, z + (top - z) * 0.5], [0.05, 0, 0.42 - (big ? 1.2 : 0)], 0.02)
    k.of(M.plank, '#8a6a48').lathe(
      0.05,
      0,
      0.3 - (big ? 1.2 : 0),
      [
        [0.08, 0],
        [0.1, 0.16],
      ],
      8,
      false,
    )
    k.of(M.metal, '#2b2b2d')
      .bar([p + 0.05, 0, z + (top - z) * 0.55], [p + 0.2, 0, z + (top - z) * 0.55], 0.02)
      .bar([p + 0.2, 0, z + (top - z) * 0.55], [p + 0.2, 0.16, z + (top - z) * 0.4], 0.02)
    for (const q of [0, 1])
      k.on(
        [0, (q ? 1 : -1) * 0.5, top - 0.12],
        [q ? -1 : 1, 0, 0],
        [0, q ? -0.8 : 0.8, 0.6],
        [0, q ? 0.6 : -0.6, 0.8],
        () =>
          cover(
            k,
            `c${q}`,
            { ...i.look, roof: 'gable' },
            [-p - 0.2, p + 0.2],
            0.63,
            () => -p - 0.2,
            () => p + 0.2,
            i.seed + q,
            !!q,
            0.3,
          ),
      )
    k.piece('cap', 0, 0, top + 0.25, 0.4)
    k.of(M.wood, '#5a4230').bar([-p - 0.22, 0, top + 0.27], [p + 0.22, 0, top + 0.27], 0.07)
    if (r < 1.2) {
      k.piece('side', 0, -r - 0.4, 0, 0.45)
      k.of(M.plank, '#8a6a48').lathe(
        -0.2,
        -r - 0.4,
        low(i, s, -0.2, -r - 0.4),
        [
          [0.07, 0],
          [0.09, 0.15],
          [0.08, 0.15],
          [0.08, 0.1],
        ],
        8,
        false,
      )
    }
    k.mark('stand', [0, -r - 0.55, 0], 0)
  },
}
export const market: Kind = {
  name: 'Market',
  l: [5, 3.8, 8],
  d: [4.2, 3.4, 6],
  h: [1, 1, 1],
  thin: true,
  noDoor: true,
  on: 'flat',
  top: () => 0.12,
  margin: 0.2,
  build: (k, i, s) => {
    base(k, i)
    k.piece('floor', 0, 0, 0)
    floor(k, i, s, M.cobble, '#b3a68e', 0, 0.055)
    // Something for the pigeons in the middle, stalls round it.
    k.piece('mid', 0, 0, 0, 0.2, true)
    const z = low(i, s, 0, 0)
    k.of(M.ashlar, '#b9ae99').lathe(
      0,
      0,
      z,
      [
        [0.62, 0],
        [0.62, 0.13],
        [0.4, 0.13],
        [0.4, 0.26],
        [0.14, 0.26],
        [0.12, 1.15],
        [0.2, 1.2],
        [0.2, 1.27],
      ],
      8,
      true,
      true,
    )
    k.of(M.metal, '#d9a441').lathe(
      0,
      0,
      z + 1.27,
      [
        [0.17, 0],
        [0.17, 0.09],
        [0.08, 0.09],
        [0.08, 0],
      ],
      6,
      false,
      true,
    )
    k.mark('perch', [0.05, 0.05, z + 1.38])
    const cs = ['#c4452f', '#e0a13a', '#3f7f86', '#7a9a3c', '#a4527a', '#d9703a']
    let n = 0
    const stall = (u: number, v: number, turn: number) => {
      const id = n++
      const w = 1.05
      k.at(u, v, low(i, s, u, v), turn, () => {
        k.piece(`s${id}`, 0, 0, 0, 0.2 + id * 0.05, true)
        k.of(M.wood, '#7a5c40')
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.box((a * w) / 2, b * 0.3, 0, 0.045, 0.045, 1.02)
        k.box(0, -0.1, 0.36, w, 0.46, 0.035)
        k.of(M.cloth, cs[(id + Math.floor(i.seed * 40)) % 6]!).box(0, -0.34, 0.12, w, 0.015, 0.26)
        // A little tent of it: seen from all sides.
        const dye = cs[(id + Math.floor(i.seed * 40)) % 6]!
        k.on([0, 0.04, 1.2], [1, 0, 0], [0, 1, 0], UP, () => awning(k, `a${id}`, 0, 0, w + 0.14, 0.56, dye))
        k.on([0, 0.04, 1.2], [-1, 0, 0], [0, -1, 0], UP, () => awning(k, `b${id}`, 0, 0, w + 0.14, 0.42, dye))
        k.piece(`g${id}`, 0, -0.1, 0.4, 0.4 + id * 0.05)
        wares(k, 0, -0.12, 0.395, w - 0.06, 0.36, id + i.seed * 9)
      })
    }
    const across = Math.max(2, Math.floor((i.l - 0.6) / 1.45))
    for (let q = 0; q < across; q++) {
      const u = -i.l / 2 + 0.75 + (across > 1 ? (q / (across - 1)) * (i.l - 1.5) : 0)
      stall(u, i.d / 2 - 0.5, 0)
      if (q !== Math.floor(across / 2) || across === 2) stall(u, -i.d / 2 + 0.5, Math.PI)
    }
    for (const q of [0, 1]) {
      k.piece(`l${q}`, 0, 0, 0, 0.4, true)
      const [u, v] = [(q ? 1 : -1) * (i.l / 2 - 0.12), 0]
      lantern(k, u, v, low(i, s, u, v), q ? Math.PI : 0)
    }
    k.piece('b', 0, 0, 0, 0.45)
    barrel(k, i.l / 2 - 0.3, i.d / 2 - 0.35, low(i, s, i.l / 2 - 0.3, i.d / 2 - 0.35))
    crate(k, -i.l / 2 + 0.3, -i.d / 2 + 0.3, low(i, s, -i.l / 2 + 0.3, -i.d / 2 + 0.3), 0.24, 0.5)
    for (let q = 0; q < 7; q++)
      k.mark(
        'crowd',
        [(hash(q, i.seed) - 0.5) * (i.l - 1.6), (hash(q, i.seed + 2) - 0.5) * (i.d - 2.3), z + 0.06],
        hash(q, 4) * 6.28,
      )
  },
}
export const inn: Kind = {
  name: 'Inn',
  l: [4.2, 3.4, 6.5],
  d: [2.6, 2.2, 3.4],
  h: [2, 2, 4],
  build: (k, i, s) => {
    house(
      k,
      {
        ...i,
        look: {
          ...i.look,
          wall: i.look.wall === 'log' || i.look.wall === 'plank' ? i.look.wall : 'timber',
          roof: i.look.roof === 'flat' ? 'half' : i.look.roof,
        },
      },
      s,
      { chimney: 2 },
    )
    base(k, i)
    onSide(k, 0, i.d / 2, () =>
      sign(k, -i.l / 2 + 0.4, 1.12, () => {
        k.of(M.plank, '#d9a441').lathe(
          0,
          0,
          -0.07,
          [
            [0.06, 0],
            [0.07, 0.12],
          ],
          8,
        )
        k.of(M.snow, '#ffffff').ball(0, 0, 0.07, 0.075, 0.075, 0.03, 0.2, 1, 6)
      }),
    )
    // Tables in the evening sun, and a string of lights over them.
    const v = -i.d / 2 - 0.85
    let n = 0
    for (let u = -i.l / 2 + 0.7; u < i.l / 2 - 0.3; u += 1.2) {
      const z = low(i, s, u, v, 9)
      if (Math.abs(z) > 0.4 || (!s.alone && s.solid(...global(i, u, v), i.z + 0.4))) continue
      k.piece(`t${n}`, u, v, z, 0.4 + n * 0.05)
      k.of(M.wood, '#8a6646').lathe(
        u,
        v,
        z,
        [
          [0.12, 0],
          [0.04, 0.03],
          [0.04, 0.16],
          [0.3, 0.17],
          [0.3, 0.2],
        ],
        10,
      )
      for (let q = 0; q < 3; q++) {
        const a = q * 2.1 + n
        k.of(M.wood, '#6b4f38').lathe(
          u + Math.cos(a) * 0.44,
          v + Math.sin(a) * 0.44,
          z,
          [
            [0.07, 0],
            [0.09, SEAT],
          ],
          7,
        )
        k.of(M.lamp, '#e8b25a').lathe(
          u + Math.cos(a) * 0.17,
          v + Math.sin(a) * 0.17,
          z + 0.2,
          [
            [0.024, 0],
            [0.027, 0.05],
          ],
          6,
        )
      }
      k.mark('sit', [u + Math.cos(n) * 0.44, v + Math.sin(n) * 0.44, z + SEAT], Math.atan2(-Math.sin(n), -Math.cos(n)))
      n++
    }
    if (n > 1) {
      k.piece('str', 0, v, 1, 0.5)
      for (const q of [-1, 1])
        k.of(M.wood, '#5a4230').box(
          q * (i.l / 2 - 0.1),
          v - 0.5,
          low(i, s, q * (i.l / 2 - 0.1), v - 0.5),
          0.06,
          0.06,
          1.35,
        )
      const m = 11
      for (let q = 0; q < m; q++) {
        const at = (t: number): V3 => [-i.l / 2 + 0.1 + t * (i.l - 0.2), v - 0.5, 1.32 - 0.8 * t * (1 - t)]
        const [a, b] = [at(q / m), at((q + 1) / m)]
        k.of(M.metal, '#2b2b2d').bar(a, b, 0.01)
        k.of(M.lamp, ['#ffb45e', '#ff7a4a', '#ffd98a'][q % 3]!).ball(b[0], b[1], b[2] - 0.04, 0.03, 0.03, 0.04, 0, 0, 5)
      }
    }
  },
}
export const hall: Kind = {
  name: 'Town hall',
  l: [5, 4.4, 7],
  d: [3.2, 2.8, 4],
  h: [2, 2, 3],
  on: 'flat',
  top: (i, x, y) =>
    Math.max(
      Math.abs(x) < 0.6 && Math.abs(y + i.d / 2 - 0.3) < 0.6 ? i.h * STOREY + 3.6 : -Infinity,
      roofOver(shapeOf({ ...i, look: { ...i.look, roof: 'hip' } }), x, y),
    ),
  build: (k, i, s) => {
    house(
      k,
      {
        ...i,
        look: {
          ...i.look,
          wall: i.look.wall === 'brick' ? 'brick' : 'stone',
          roof: 'hip',
          top: i.look.top === 'thatch' ? 'tile' : i.look.top,
        },
      },
      { ...s, doors: s.doors.length ? s.doors : [{ side: 0, u: -i.l * 0.3, lamp: true }] },
      { chimney: 2, dormers: true, ivy: 0 },
    )
    base(k, i)
    // Its tower stands in the middle of the front, with a clock on it that is right.
    const [w, y] = [1.15, -i.d / 2 + 0.35]
    const h = i.h * STOREY + 1.9
    k.piece('tw', 0, y, 0, 0.2, true)
    k.of(M.ashlar, '#c2b79f').box(0, y, -0.4, w, w, h + 0.4, 0.03, true)
    k.of(M.ashlar, '#d6cbb3')
    for (let f = 1; f <= i.h + 1; f++) k.box(0, y, f * STOREY - 0.05, w + 0.1, w + 0.1, 0.09)
    k.on([0, y - w / 2, 0], [1, 0, 0], [0, 1, 0], UP, () => {
      doorAt(
        k,
        'gd',
        0,
        0,
        { trim: '#d6cbb3', shut: null, shape: 'arch', seed: i.seed + 3, stone: true, green: [], beam: '#5a4230' },
        { w: 0.5, h: 0.72, drop: 0.1 - low(i, s, 0, y - w) },
      )
      for (let f = 1; f < i.h; f++)
        windowAt(
          k,
          `tw${f}`,
          { u: 0, v: f * STOREY + 0.2, w: 0.34, h: 0.6 },
          { trim: '#d6cbb3', shut: null, shape: 'arch', seed: i.seed, stone: true, green: [], beam: '' },
        )
    })
    for (let q = 0; q < 4; q++)
      k.at(0, y, 0, (q * Math.PI) / 2, () => {
        k.piece(`clk${q}`, 0, -w / 2, h - 0.6, 0.4)
        k.of(M.lamp, '#fff1d0').on([0, -w / 2 - 0.02, h - 0.62], [1, 0, 0], UP, [0, -1, 0], () => {
          k.lathe(
            0,
            0,
            0,
            [
              [0.36, 0],
              [0.36, 0.02],
            ],
            18,
          )
          k.of(M.metal, '#c9a24a').lathe(
            0,
            0,
            0.0,
            [
              [0.41, 0],
              [0.41, 0.045],
              [0.36, 0.045],
            ],
            18,
            false,
          )
          k.of(M.metal, '#222').box(0, 0, 0.03, 0.03, 0.03, 0.02)
        })
        k.mark('clock', [0, -w / 2 - 0.065, h - 0.62], 0, 0.3)
      })
    k.piece('sp', 0, y, h, 0.45)
    k.of(M.copper, topColor({ ...i.look, top: 'copper' }))
      .box(0, y, h, w + 0.24, w + 0.24, 0.35, 0.3)
      .box(0, y, h + 0.35, w * 0.72, w * 0.72, 1.25, 0.96)
    k.of(M.metal, '#d9a441').lathe(
      0,
      y,
      h + 1.55,
      [
        [0.02, 0],
        [0.07, 0.07],
        [0.02, 0.14],
        [0.012, 0.42],
      ],
      7,
    )
    k.of(M.cloth, '#d9632f').quad(
      [0, y, h + 1.76],
      [0.42, y + 0.05, h + 1.78],
      [0.42, y + 0.05, h + 1.96],
      [0, y, h + 1.96],
      [0, 0, 1, 7, 1, 7, 0, 0],
    )
    k.mark('bell', [0, y, h + 0.5])
  },
}
export const chapel: Kind = {
  name: 'Chapel',
  l: [3.6, 3, 5],
  d: [2, 1.8, 2.6],
  h: [1, 1, 2],
  top: (i, x, y) =>
    Math.max(
      x > i.l / 2 - 1.1 && Math.abs(y) < 0.55 ? i.h * STOREY + 3 : -Infinity,
      roofOver(shapeOf({ ...i, look: { ...i.look, roof: 'steep' } }), x, y),
    ),
  build: (k, i, s) => {
    house(
      k,
      {
        ...i,
        look: {
          ...i.look,
          wall: i.look.wall === 'plank' ? 'plank' : 'stone',
          roof: 'steep',
          top: i.look.top === 'thatch' ? 'slate' : i.look.top,
        },
      },
      s,
      { chimney: 0, dormers: false, noDoor: true },
    )
    base(k, i)
    const [w, x] = [1.05, i.l / 2 - 0.45]
    const h = i.h * STOREY + 1.5
    k.piece('tw', x, 0, 0, 0.2, true)
    k.of(i.look.wall === 'plank' ? M.plank : M.stone, i.look.wall === 'plank' ? '#d9d2c2' : '#aca18c').box(
      x,
      0,
      -0.5,
      w,
      w,
      h + 0.5,
      0.05,
      true,
    )
    k.on([x + w / 2 - 0.02, 0, 0], [0, 1, 0], [-1, 0, 0], UP, () => {
      doorAt(
        k,
        'cd',
        0,
        0,
        { trim: '#c2b79f', shut: null, shape: 'arch', seed: i.seed + 1, stone: true, green: [], beam: '#5a4230' },
        { w: 0.4, h: 0.62, drop: 0.1 - low(i, s, x + 0.9, 0) },
      )
      round(k, 0, 1.25, 0.18, 0.1, '#c2b79f')
    })
    for (let q = 0; q < 4; q++)
      k.at(x, 0, 0, (q * Math.PI) / 2, () => {
        k.piece(`lv${q}`, 0, -w / 2, h - 0.5, 0.35)
        k.of(M.paint, '#1a1a1c').quad(
          [-0.17, -w / 2 + 0.02, h - 0.62],
          [0.17, -w / 2 + 0.02, h - 0.62],
          [0.17, -w / 2 + 0.035, h - 0.12],
          [-0.17, -w / 2 + 0.035, h - 0.12],
          [0, 0, 1, 0, 1, 1, 0, 1],
          [0, -1, 0],
        )
        k.of(M.wood, '#7a5c40')
        for (let e = 0; e < 4; e++) k.box(0, -w / 2 + 0.005, h - 0.58 + e * 0.12, 0.36, 0.06, 0.03)
      })
    k.piece('sp', x, 0, h, 0.42)
    for (let q = 0; q < 4; q++)
      k.at(x, 0, h, (q * Math.PI) / 2, () => {
        const e = w / 2 + 0.12
        const c = Math.hypot(e, 1.75)
        k.on([0, -e, 0], [1, 0, 0], [0, e / c, 1.75 / c], [0, -1.75 / c, e / c], () =>
          cover(
            k,
            `st${q}`,
            { ...i.look, top: i.look.top === 'thatch' ? 'slate' : i.look.top },
            [-e, e],
            c,
            (v) => -e * (1 - v / c),
            (v) => e * (1 - v / c),
            i.seed + q,
            false,
            0.4,
          ),
        )
      })
    k.of(M.metal, '#d9a441').lathe(
      x,
      0,
      h + 1.7,
      [
        [0.015, 0],
        [0.06, 0.08],
        [0.015, 0.16],
        [0.012, 0.34],
      ],
      7,
    )
    k.mark('bell', [x, 0, h - 0.3])
  },
}
export const bath: Kind = {
  name: 'Bath house',
  l: [3.4, 2.8, 5],
  d: [3.4, 2.8, 5],
  h: [1, 1, 2],
  round: true,
  top: (i, x, y) => {
    const r = i.l * 0.36
    const q = Math.hypot(x, y)
    return q < r
      ? i.h * STOREY + 0.2 + r * 0.72 * Math.sqrt(Math.max(0, 1 - (q / r) ** 2))
      : q < i.l / 2
        ? 0.75
        : -Infinity
  },
  build: (k, i, s) => {
    base(k, i)
    const r = i.l * 0.36
    const h = i.h * STOREY + 0.2
    k.piece('foot', 0, 0, 0, 0, true)
    k.of(M.ashlar, '#cbbfa6').lathe(
      0,
      0,
      -0.9,
      [
        [i.l / 2 + 0.03, 0],
        [i.l / 2, 0.95],
      ],
      22,
    )
    under(k, i, s, i.l / 2 + 0.03, 0.9, '#cbbfa6', M.ashlar)
    k.piece('dr', 0, 0, 0, 0.1, true)
    k.of(M.plaster, '#e8d9bd').lathe(
      0,
      0,
      0,
      [
        [r, 0],
        [r, h],
      ],
      20,
      false,
    )
    const cols = 10
    k.piece('col', 0, 0, 0, 0.18, true)
    for (let q = 0; q < cols; q++) {
      const a = ((q + 0.5) / cols) * 6.283
      k.of(M.ashlar, '#e3d8c0').lathe(
        Math.cos(a) * (i.l / 2 - 0.16),
        Math.sin(a) * (i.l / 2 - 0.16),
        0.03,
        [
          [0.09, 0],
          [0.09, 0.05],
          [0.06, 0.08],
          [0.055, 0.62],
          [0.09, 0.68],
        ],
        8,
        false,
      )
    }
    k.of(M.ashlar, '#d6cbb3').lathe(
      0,
      0,
      0.7,
      [
        [i.l / 2 - 0.27, 0],
        [i.l / 2, 0],
        [i.l / 2 + 0.03, 0.09],
        [r + 0.02, 0.3],
      ],
      22,
      false,
    )
    k.piece('dome', 0, 0, h, 0.35)
    const line: Array<[number, number]> = []
    for (let q = 0; q <= 7; q++) {
      const a = (q / 7) * Math.PI * 0.5
      line.push([Math.max(0.06, Math.cos(a) * (r + 0.05)), Math.sin(a) * r * 0.72])
    }
    k.of(M.copper, '#7d6a52').lathe(0, 0, h, line, 20, false)
    k.of(M.ashlar, '#d6cbb3').lathe(
      0,
      0,
      h - 0.08,
      [
        [r, 0],
        [r + 0.09, 0.04],
        [r + 0.09, 0.1],
        [r, 0.12],
      ],
      20,
      false,
    )
    k.of(M.metal, '#d9a441').lathe(
      0,
      0,
      h + r * 0.7,
      [
        [0.07, 0],
        [0.09, 0.1],
        [0.02, 0.16],
        [0.015, 0.34],
      ],
      7,
    )
    const d = {
      trim: '#d6cbb3',
      shut: null,
      shape: 'arch' as const,
      seed: i.seed,
      stone: true,
      green: country(s.biome).green,
      beam: '#5a4230',
    }
    const ds = s.doors[0]?.side ?? 0
    for (let q = 0; q < 8; q++) {
      const a = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][ds]! + (q * Math.PI) / 4
      k.on(
        [Math.cos(a) * (r - 0.02), Math.sin(a) * (r - 0.02), 0],
        [-Math.sin(a), Math.cos(a), 0],
        [-Math.cos(a), -Math.sin(a), 0],
        UP,
        () => {
          if (q) windowAt(k, `v${q}`, { u: 0, v: i.h * STOREY - 0.42, w: 0.2, h: 0.4 }, d)
          else doorAt(k, 'd', 0, 0.03, d, { drop: 0.03 })
        },
      )
    }
    // The warm pool lies outside.
    k.piece('pool', 0, 0, 0, 0.3)
    const pa = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][ds]! + Math.PI
    const [px, py] = [Math.cos(pa) * (i.l / 2 + 0.6), Math.sin(pa) * (i.l / 2 + 0.6)]
    const z = low(i, s, px, py, 9)
    if (Math.abs(z) < 0.5) {
      k.of(M.ashlar, '#cbbfa6').lathe(
        px,
        py,
        z - 0.2,
        [
          [0.72, 0],
          [0.7, 0.36],
          [0.58, 0.36],
          [0.58, 0.1],
        ],
        16,
        false,
      )
      k.of(M.water, '#4fb3b0')
      disc(k, px, py, z + 0.11, 0.58, 16)
      k.mark('steam', [px, py, z + 0.2])
      k.mark('swim', [px, py, z + 0.02])
    }
    k.mark('steam', [0, 0, h + r * 0.8])
  },
}
