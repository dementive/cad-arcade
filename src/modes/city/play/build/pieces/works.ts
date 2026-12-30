/** Places where things are made: mills, smithy, tannery, brewery, bakery. */

import { house } from '../house'
import { onSide, STOREY } from '../shape'
import { type Item, type Site, global } from '../item'
import { hash } from '../mason'
import { M } from '../matter'
import { DOORS, country } from '../style'
import { doorAt, lampAt, windowAt, barrel } from '../trim'
import { hat } from '../ways-walls'
import { type Kind, base, under, g, UP, low, awning, sign, disc } from './kit'

export const mill: Kind = {
  name: 'Windmill',
  l: [2.3, 2.3, 2.3],
  d: [2.3, 2.3, 2.3],
  h: [3, 2, 5],
  round: true,
  top: (i, x, y) => (Math.hypot(x, y) < 1.15 ? i.h * 1.05 + 1.1 : -Infinity),
  build: (k, i, s) => {
    base(k, i)
    const h = i.h * 1.05
    const [r0, r1] = [1.12, 0.78]
    k.piece('foot', 0, 0, 0, 0, true)
    k.of(M.stone, '#a09582').lathe(
      0,
      0,
      -1.1,
      [
        [r0 + 0.1, 0],
        [r0 + 0.07, 1.2],
      ],
      16,
    )
    under(k, i, s, r0 + 0.1, 1.1, '#a09582')
    const white = g(i, 1) < 0.6
    for (let f = 0; f < i.h; f++) {
      const [a, b] = [f / i.h, (f + 1) / i.h]
      k.piece(`w${f}`, 0, 0, a * h, 0.05 + f * 0.07, true)
      k.of(white ? M.plaster : M.stone, white ? '#efe8dc' : '#a79c88').lathe(
        0,
        0,
        a * h,
        [
          [r0 + (r1 - r0) * a, 0],
          [r0 + (r1 - r0) * b, h / i.h],
        ],
        16,
        false,
      )
    }
    const wall = (a: number, z: number, fn: () => void) => {
      const r = r0 + ((r1 - r0) * z) / h
      k.on(
        [Math.cos(a) * (r - 0.02), Math.sin(a) * (r - 0.02), 0],
        [-Math.sin(a), Math.cos(a), 0],
        [-Math.cos(a), -Math.sin(a), 0],
        UP,
        fn,
      )
    }
    const d = {
      trim: '#7a5636',
      shut: DOORS[Math.floor(g(i, 2) * DOORS.length)]!,
      shape: 'arch' as const,
      seed: i.seed,
      stone: false,
      green: country(s.biome).green,
      beam: '#5a4230',
    }
    const da = s.doors[0] ? [-Math.PI / 2, 0, Math.PI / 2, Math.PI][s.doors[0].side]! : -Math.PI / 2 + 1.1
    wall(da, 0.3, () => {
      doorAt(k, 'd', 0, 0, d, { drop: 0.1 - low(i, s, Math.cos(da) * 1.4, Math.sin(da) * 1.4) })
      lampAt(k, 'dl', 0.34, 0.62)
    })
    for (let f = 1; f < i.h; f++)
      for (const q of [0.4, 2.4, 4.3])
        wall(da + q + f * 0.5, f * 1.05 + 0.5, () =>
          windowAt(k, `v${f}${q}`, { u: 0, v: f * 1.05 + 0.25, w: 0.26, h: 0.42 }, { ...d, shut: null }),
        )
    // A gallery round its middle.
    if (i.h > 2) {
      const [z, r] = [1.25, r0 + ((r1 - r0) * 1.25) / h]
      k.piece('gal', 0, 0, z, 0.35)
      k.of(M.plank, '#8a6a48').lathe(
        0,
        0,
        z,
        [
          [r - 0.05, 0],
          [r + 0.42, 0],
          [r + 0.42, 0.05],
          [r - 0.05, 0.05],
        ],
        16,
        false,
        true,
      )
      k.of(M.wood, '#6b4f38')
      for (let q = 0; q < 16; q++) {
        const a = (q / 16) * 6.283
        const b = ((q + 1) / 16) * 6.283
        k.box(Math.cos(a) * (r + 0.38), Math.sin(a) * (r + 0.38), z, 0.035, 0.035, 0.36)
        k.bar(
          [Math.cos(a) * (r + 0.38), Math.sin(a) * (r + 0.38), z + 0.35],
          [Math.cos(b) * (r + 0.38), Math.sin(b) * (r + 0.38), z + 0.35],
          0.035,
        )
        if (q % 2)
          k.bar(
            [Math.cos(a) * (r - 0.02), Math.sin(a) * (r - 0.02), z - 0.35],
            [Math.cos(a) * (r + 0.36), Math.sin(a) * (r + 0.36), z - 0.01],
            0.05,
          )
      }
    }
    k.piece('cap', 0, 0, h, 0.4)
    hat(
      k,
      0,
      0,
      h - 0.02,
      r1 + 0.16,
      1.05,
      { ...i.look, top: i.look.top === 'tile' ? 'shingle' : i.look.top },
      i.seed,
      0.02,
    )
    k.of(M.wood, '#4e3b2c').bar([0, -0.2, h + 0.32], [0, -r1 - 0.42, h + 0.38], 0.13)
    k.mark('sails', [0, -r1 - 0.44, h + 0.38], 0, 1.05 + i.h * 0.32)
  },
}
/** Where the water is, seen from the middle of a side. */
export const wetSide = (i: Item, s: Site) => {
  let best = [0, -1]
  if (s.alone) return 0
  for (let q = 0; q < 4; q++) {
    const [u = 0, v = 0] = [
      [0, -i.d / 2 - 0.6],
      [i.l / 2 + 0.6, 0],
      [0, i.d / 2 + 0.6],
      [-i.l / 2 - 0.6, 0],
    ][q]!
    let n = 0
    for (const e of [-0.35, 0, 0.35]) {
      const w = s.water(...global(i, u + (q % 2 ? 0 : e * i.l), v + (q % 2 ? e * i.d : 0)))
      if (w === w) n++
    }
    if (n > best[1]!) best = [q, n]
  }
  return best[1]! > 0 ? best[0]! : -1
}
export const sawmill: Kind = {
  name: 'Sawmill',
  l: [3.8, 3, 6],
  d: [2.3, 2, 3.2],
  h: [1, 1, 2],
  build: (k, i, s) => {
    const w = wetSide(i, s)
    house(k, { ...i, look: { ...i.look, wall: 'plank', tint: i.look.tint % 3, roof: 'gable' } }, s, {
      chimney: 0,
      ivy: 0,
      door: 1,
    })
    base(k, i)
    onSide(k, 0, i.d / 2, () => {
      k.piece('open', -0.3, 0, 0, 0.3)
      k.raw(M.glass, 0.99, 0).quad(
        [-1.1, -0.012, 0.02],
        [0.4, -0.012, 0.02],
        [0.4, -0.012, 0.8],
        [-1.1, -0.012, 0.8],
        [0, 0, 1, 0, 1, 1, 0, 1],
        [0, -1, 0],
      )
      k.of(M.wood, '#5a4230')
      for (const u of [-1.1, -0.35, 0.4]) k.box(u, -0.03, -0.1, 0.09, 0.09, 0.95)
      k.box(-0.35, -0.03, 0.8, 1.62, 0.1, 0.1)
    })
    const z = low(i, s, -0.35, -i.d / 2 - 0.55)
    k.piece('saw', -0.35, -i.d / 2 - 0.5, 0, 0.4)
    k.of(M.wood, '#8a6a48').box(-0.35, -i.d / 2 - 0.5, z + 0.24, 1.7, 0.42, 0.05)
    for (const u of [-1, 0.3]) k.box(u, -i.d / 2 - 0.5, z, 0.07, 0.36, 0.25)
    k.of(M.wood, '#a77c4e').bar([-1.3, -i.d / 2 - 0.5, z + 0.4], [0.2, -i.d / 2 - 0.5, z + 0.4], 0.24)
    k.mark('saw', [0.28, -i.d / 2 - 0.5, z + 0.32], 0)
    for (let q = 0; q < 6; q++) {
      const [u, v] = [i.l / 2 - 0.55, -i.d / 2 - 0.42 - (q % 3) * 0.2 - (q > 2 ? 0.1 : 0)]
      k.piece(`log${q}`, u, v, 0, 0.45 + q * 0.04)
      k.of(M.wood, '#8a6646', 0.85 + 0.3 * hash(q, i.seed))
      const y = low(i, s, u, v) + 0.1 + (q > 2 ? 0.17 : 0)
      for (let e = 0; e < 1; e++)
        k.on([u - 0.65, v, y], [0, 1, 0], UP, [1, 0, 0], () =>
          k.lathe(
            0,
            0,
            0,
            [
              [0.095, 0],
              [0.095, 1.25],
            ],
            8,
          ),
        )
    }
    if (w >= 0 || s.alone)
      onSide(k, Math.max(0, w === -1 ? 2 : w), (w % 2 ? i.l : i.d) / 2, () =>
        k.mark('wheel', [0.2, -0.34, 0.1], 0, 0.95),
      )
  },
}
export const smithy: Kind = {
  name: 'Deburring shop',
  l: [3.2, 2.6, 5],
  d: [2.4, 2, 3],
  h: [1, 1, 2],
  build: (k, i, s) => {
    house(
      k,
      {
        ...i,
        look: {
          ...i.look,
          wall: 'stone',
          top: i.look.top === 'thatch' ? 'slate' : i.look.top,
          roof: i.look.roof === 'flat' ? 'gable' : i.look.roof,
        },
      },
      s,
      { chimney: 0, ivy: 0, door: 3, ground: 'open' },
    )
    base(k, i)
    onSide(k, 0, i.d / 2, () => {
      k.piece('forge', 0.4, 0, 0, 0.3)
      k.raw(M.glass, 0.995, 0).quad(
        [-0.35, -0.012, 0],
        [1.15, -0.012, 0],
        [1.15, -0.012, 0.74],
        [-0.35, -0.012, 0.74],
        [0, 0, 1, 0, 1, 1, 0, 1],
        [0, -1, 0],
      )
      k.of(M.glowing, '#ff6a1e').quad(
        [0.15, -0.02, 0.16],
        [0.7, -0.02, 0.16],
        [0.62, -0.02, 0.42],
        [0.22, -0.02, 0.42],
        [0, 0, 1, 0, 1, 1, 0, 1],
        [0, -1, 0],
      )
      k.of(M.ashlar, '#b0a48e').box(0.4, -0.04, 0.72, 1.72, 0.12, 0.13)
      for (const u of [-0.42, 1.22]) k.box(u, -0.04, -0.1, 0.16, 0.12, 0.86)
      k.mark('glow', [0.42, -0.2, 0.35])
      awning(k, 'aw', 0.4, 1.0, 1.7, 0.6, '#6f6a66')
      sign(k, -0.75, 0.75, () => {
        k.of(M.metal, '#b9bdc2').lathe(
          0,
          0,
          -0.07,
          [
            [0.1, 0],
            [0.1, 0.03],
          ],
          6,
        )
      })
    })
    const [u, v] = [-0.35, -i.d / 2 - 0.55]
    k.piece('anvil', u, v, 0, 0.4)
    const z = low(i, s, u, v)
    k.of(M.wood, '#6b4f38').lathe(
      u,
      v,
      z,
      [
        [0.13, 0],
        [0.12, 0.2],
      ],
      9,
    )
    k.of(M.metal, '#4a4d52')
      .box(u, v, z + 0.2, 0.12, 0.1, 0.09, 0.2)
      .box(u, v, z + 0.28, 0.3, 0.12, 0.07)
    k.of(M.metal, '#a7adb3')
    for (let q = 0; q < 5; q++)
      k.box(
        i.l / 2 - 0.3,
        -i.d / 2 - 0.22 - q * 0.03,
        low(i, s, i.l / 2 - 0.3, -i.d / 2 - 0.25),
        0.3,
        0.02,
        0.25 + 0.05 * hash(q, 1),
      )
    const [cx, cy, top] = [i.l / 2 - 0.45, i.d / 2 - 0.55, i.h * STOREY + i.d * 0.62 + 0.7]
    k.piece('stack', cx, cy, 0, 0.25, true)
    k.of(M.brick, '#9a5240').box(cx, cy, i.h * STOREY * 0.6, 0.52, 0.52, top - i.h * STOREY * 0.6, 0.18, true)
    k.of(M.ashlar, '#b6ab98').box(cx, cy, top - 0.03, 0.5, 0.5, 0.07)
    k.mark('soot', [cx, cy, top + 0.15])
  },
}
export const tannery: Kind = {
  name: 'Coolant works',
  l: [3.6, 3, 5.4],
  d: [2.4, 2, 3.2],
  h: [1, 1, 2],
  on: 'shore',
  build: (k, i, s) => {
    house(
      k,
      {
        ...i,
        look: { ...i.look, wall: 'plank', tint: 5, roof: 'gable', top: i.look.top === 'tile' ? 'copper' : i.look.top },
      },
      s,
      { chimney: 1, ivy: 0 },
    )
    base(k, i)
    // Vats that nobody wants to live next to.
    for (let q = 0; q < 3; q++) {
      const u = -i.l / 2 + 0.55 + q * 0.85
      const v = i.d / 2 + 0.42
      const z = Math.max(-0.4, low(i, s, u, v, 0.4))
      k.piece(`vat${q}`, u, v, 0, 0.35 + q * 0.06)
      k.of(M.plank, '#6b5644').lathe(
        u,
        v,
        z - 0.6,
        [
          [0.33, 0],
          [0.36, 1.02],
          [0.31, 1.02],
          [0.31, 0.95],
        ],
        12,
        false,
      )
      k.of(M.metal, '#3a3835')
        .lathe(
          u,
          v,
          z + 0.05,
          [
            [0.345, 0],
            [0.35, 0.04],
          ],
          12,
          false,
        )
        .lathe(
          u,
          v,
          z + 0.3,
          [
            [0.35, 0],
            [0.358, 0.04],
          ],
          12,
          false,
        )
      k.of(M.glowing, ['#3d8f4a', '#5b8f2e', '#2f8f7a'][q]!, 0.55)
      disc(k, u, v, z + 0.36, 0.31, 12)
      k.mark('stink', [u, v, z + 0.5])
    }
    k.piece('pipe', 0, 0, 0, 0.4)
    k.of(M.metal, '#7d868c')
    const pz = i.h * STOREY * 0.75
    k.bar([-i.l / 2 + 0.5, i.d / 2 + 0.08, pz], [i.l / 2 - 0.3, i.d / 2 + 0.08, pz], 0.1)
    for (let q = 0; q < 3; q++)
      k.bar([-i.l / 2 + 0.55 + q * 0.85, i.d / 2 + 0.08, pz], [-i.l / 2 + 0.55 + q * 0.85, i.d / 2 + 0.4, 0.45], 0.07)
    k.bar([i.l / 2 - 0.3, i.d / 2 + 0.08, pz], [i.l / 2 - 0.3, i.d / 2 + 0.08, -0.3], 0.1)
  },
}
export const bakery: Kind = {
  name: 'Bakery',
  l: [2.9, 2.4, 4.2],
  d: [2.3, 2, 3],
  h: [2, 1, 3],
  build: (k, i, s) => {
    house(
      k,
      {
        ...i,
        look: {
          ...i.look,
          wall: i.look.wall === 'log' ? 'timber' : i.look.wall,
          roof: i.look.roof === 'flat' ? 'gable' : i.look.roof,
        },
      },
      s,
      { chimney: 1, ground: 'open' },
    )
    base(k, i)
    onSide(k, 0, i.d / 2, () => {
      awning(k, 'aw', i.l * 0.2, 0.92, 1.3, 0.55, '#c98a3a')
      k.piece('shop', i.l * 0.2, -0.35, 0, 0.35)
      k.of(M.wood, '#8a6a48').box(i.l * 0.2, -0.35, 0.3, 1.1, 0.34, 0.03)
      for (const q of [-0.5, 0.5]) k.box(i.l * 0.2 + q, -0.35, -0.05, 0.05, 0.3, 0.35)
      k.raw(M.glass, 0.02, 0.1).quad(
        [i.l * 0.2 - 0.45, -0.01, 0.34],
        [i.l * 0.2 + 0.45, -0.01, 0.34],
        [i.l * 0.2 + 0.45, -0.01, 0.76],
        [i.l * 0.2 - 0.45, -0.01, 0.76],
        [0.01, 0, 0.99, 0, 0.99, 1, 0.01, 1],
        [0, -1, 0],
      )
      for (let q = 0; q < 8; q++) {
        const u = i.l * 0.2 - 0.45 + (q % 4) * 0.27
        k.of(M.straw, ['#c98a3e', '#b8732e', '#d9a558'][q % 3]!)
        if (q % 3) k.ball(u, -0.42 + (q > 3 ? 0.15 : 0), 0.37, 0.1, 0.06, 0.05, 0.1, q, 6)
        else k.bar([u - 0.1, -0.42 + (q > 3 ? 0.15 : 0), 0.36], [u + 0.12, -0.4 + (q > 3 ? 0.15 : 0), 0.36], 0.05)
      }
      sign(k, -i.l * 0.32, 1.15, () => {
        k.of(M.metal, '#d9a441')
        for (let q = 0; q < 9; q++) {
          const [a, b] = [(q / 10) * 6.283, ((q + 1) / 10) * 6.283]
          k.bar([0, Math.cos(a) * 0.07, Math.sin(a) * 0.07], [0, Math.cos(b) * 0.07, Math.sin(b) * 0.07], 0.04)
        }
      })
      k.mark('stand', [i.l * 0.2, -0.85, 0], 0)
    })
  },
}
export const brewery: Kind = {
  name: 'Brewery',
  l: [3.8, 3.2, 5.6],
  d: [2.5, 2.2, 3.2],
  h: [2, 1, 3],
  build: (k, i, s) => {
    house(k, { ...i, look: { ...i.look, wall: 'brick', roof: i.look.roof === 'flat' ? 'half' : i.look.roof } }, s, {
      chimney: 1,
    })
    base(k, i)
    onSide(k, 0, i.d / 2, () => {
      k.piece('mug', 0, 0, i.h * STOREY - 0.6, 0.35)
      sign(k, i.l / 2 - 0.4, 1.1, () => {
        k.of(M.metal, '#d9a441').lathe(
          0,
          0,
          -0.08,
          [
            [0.06, 0],
            [0.06, 0.13],
          ],
          8,
        )
        k.of(M.snow, '#fff').ball(0, 0, 0.06, 0.07, 0.07, 0.03, 0.2, 1, 6)
      })
    })
    // The copper stands outside: it did not go through the door.
    const [x, y] = [-i.l / 2 - 0.45, -i.d * 0.1]
    const z = low(i, s, x, y, 9)
    if (Math.abs(z) < 0.5) {
      k.piece('cop', x, y, z, 0.35)
      k.of(M.brick, '#8f4a38').lathe(
        x,
        y,
        z - 0.1,
        [
          [0.5, 0],
          [0.5, 0.35],
          [0.4, 0.38],
        ],
        14,
        false,
      )
      k.of(M.metal, '#c97a45').lathe(
        x,
        y,
        z + 0.27,
        [
          [0.4, 0],
          [0.46, 0.18],
          [0.44, 0.42],
          [0.3, 0.62],
          [0.12, 0.74],
          [0.09, 1.1],
        ],
        14,
      )
      k.bar([x, y, z + 1.33], [-i.l / 2 + 0.05, y, z + 1.33], 0.1)
      k.mark('steam', [x, y, z + 1.45])
    }
    for (let q = 0; q < 7; q++) {
      const [u, v] = [i.l / 2 - 0.25 - (q % 4) * 0.27 - (q > 3 ? 0.13 : 0), -i.d / 2 - 0.28]
      const b = low(i, s, u, v, 9)
      if (Math.abs(b) > 0.4) continue
      k.piece(`br${q}`, u, v, b, 0.4 + q * 0.03)
      barrel(k, u, v, b + (q > 3 ? 0.22 : 0), 1)
    }
  },
}
