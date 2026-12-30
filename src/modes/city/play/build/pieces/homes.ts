/** Places to live: houses of many sizes, a farm, a terrace, and the gardens round them. */

import { house } from '../house'
import { STOREY, roofOver, shapeOf, onSide, FRAMES } from '../shape'
import { type Item, global, type Site } from '../item'
import { hash } from '../mason'
import { M } from '../matter'
import { country } from '../style'
import { windowAt, doorAt, bench, SEAT } from '../trim'
import { hat } from '../ways-walls'
import { type Kind, base, UP, low, part, g, floor, flower, disc, tree } from './kit'

// ------------------------------------------------------------------ the pieces
export const manor: Kind = {
  name: 'Manor',
  l: [4.4, 3.4, 8],
  d: [2.8, 2.2, 4],
  h: [2, 2, 5],
  tall: (l) => (l > 6 ? 3 : 2),
  top: (i, x, y) => {
    const t = Math.hypot(x - i.l / 2 + 0.1, y + i.d / 2 - 0.1) < 0.8 ? (i.h + 0.8) * STOREY : -Infinity
    return Math.max(t, roofOver(shapeOf(i), x, y))
  },
  build: (k, i, s) => {
    house(k, { ...i, look: { ...i.look, roof: i.look.roof === 'flat' ? 'hip' : i.look.roof } }, s, { chimney: 2 })
    base(k, i)
    // A round tower on one corner.
    const [x, y, r] = [i.l / 2 - 0.1, -i.d / 2 + 0.1, 0.72]
    const h = (i.h + 0.75) * STOREY
    k.piece('tw', x, y, 0, 0.15, true)
    k.of(M.stone, '#a79c88').lathe(
      x,
      y,
      -0.7,
      [
        [r + 0.1, 0],
        [r + 0.05, 0.75],
        [r, 0.85],
        [r, h + 0.7],
      ],
      16,
      false,
    )
    k.of(M.ashlar, '#c2b79f').lathe(
      x,
      y,
      h - 0.14,
      [
        [r, 0],
        [r + 0.08, 0.05],
        [r + 0.08, 0.14],
        [r, 0.16],
      ],
      16,
      false,
    )
    k.piece('tr', x, y, h, 0.4)
    hat(k, x, y, h, r + 0.18, 1.7, i.look, i.seed)
    for (let f = 0; f <= i.h; f++)
      for (let q = 0; q < 3; q++) {
        const a = -Math.PI / 2 + q * 0.95 + (f % 2) * 0.35 - 0.35
        k.on(
          [x + Math.cos(a) * (r - 0.01), y + Math.sin(a) * (r - 0.01), 0],
          [-Math.sin(a), Math.cos(a), 0],
          [-Math.cos(a), -Math.sin(a), 0],
          UP,
          () =>
            windowAt(
              k,
              `tw${f}${q}`,
              { u: 0, v: f * STOREY + 0.3, w: 0.22, h: 0.46 },
              { trim: '#c2b79f', shut: null, shape: 'arch', seed: i.seed + q, stone: true, green: [], beam: '#5a4230' },
              { delay: 0.2 },
            ),
        )
      }
  },
}
export const cabin: Kind = {
  name: 'Cabin',
  l: [2.3, 1.8, 3.6],
  d: [2, 1.6, 3],
  h: [1, 1, 2],
  build: (k, i, s) => {
    house(
      k,
      { ...i, look: { ...i.look, wall: 'log', top: i.look.top === 'tile' ? 'shingle' : i.look.top, roof: 'steep' } },
      s,
      { chimney: 1, ivy: 0 },
    )
    base(k, i)
    const v = i.d / 2 + 0.32
    if (!s.alone && Math.abs(low(i, s, i.l * 0.25, v, 9)) > 0.5) return
    k.piece('chop', i.l * 0.25, v, 0, 0.4)
    const z = low(i, s, i.l * 0.25, v)
    k.of(M.wood, '#8a6a48').lathe(
      i.l * 0.25,
      v,
      z,
      [
        [0.13, 0],
        [0.12, 0.17],
      ],
      9,
    )
    k.of(M.wood, '#6b4a30').bar([i.l * 0.25, v, z + 0.18], [i.l * 0.25 + 0.2, v + 0.05, z + 0.4], 0.02)
    k.of(M.metal, '#777c80').box(i.l * 0.25, v, z + 0.14, 0.11, 0.025, 0.07)
  },
}
export const farm: Kind = {
  name: 'Farm',
  l: [4.8, 4.2, 7],
  d: [2.5, 2.1, 3.4],
  h: [1, 1, 2],
  top: (i, x, y) => {
    const w = i.l * 0.44
    return x < -i.l / 2 + w
      ? roofOver(shapeOf({ ...i, l: w }), x + i.l / 2 - w / 2, y)
      : roofOver(shapeOf({ ...i, l: i.l - w, look: { ...i.look, roof: 'gable' } }), x - w / 2, y)
  },
  build: (k, i, s) => {
    const w = i.l * 0.44
    const v: Item = { ...i, l: w }
    part(
      k,
      i,
      {
        ...s,
        doors: s.doors.map((q) => ({
          ...q,
          u: Math.max(-w / 2 + 0.3, Math.min(w / 2 - 0.3, q.side % 2 ? q.u : q.u * 0.4)),
        })),
        arches: [],
      },
      'a',
      -i.l / 2 + w / 2,
      0,
      w + 0.04,
      i.d,
      Math.max(1, i.h),
      0,
      { roof: 'gable' },
      {},
      true,
    )
    void v
    const b = i.l - w
    part(
      k,
      i,
      s,
      'b',
      w / 2,
      0,
      b,
      i.d + 0.1,
      1,
      0,
      { wall: 'plank', roof: 'gable', tint: 3, top: i.look.top },
      { noDoor: true, chimney: 0, dormers: false, ground: 'open', ivy: 0 },
    )
    onSide(k, 0, i.d / 2 + 0.05, () => {
      k.piece('gate', w / 2, 0, 0, 0.3)
      k.of(M.plank, '#8c3b2c').quad(
        [w / 2 - 0.45, -0.02, 0],
        [w / 2 + 0.45, -0.02, 0],
        [w / 2 + 0.45, -0.02, 0.82],
        [w / 2 - 0.45, -0.02, 0.82],
        [0, 0, 0, 0.9, 0.82, 0.9, 0.82, 0],
        [0, -1, 0],
      )
      k.of(M.wood, '#e8dfca')
      for (const q of [-0.45, 0, 0.45]) k.box(w / 2 + q, -0.03, 0, 0.05, 0.035, 0.84)
      k.box(w / 2, -0.03, 0.8, 0.98, 0.04, 0.05)
      for (const q of [0, 1])
        k.bar(
          [w / 2 - 0.43 + q * 0.45, -0.032, 0.05],
          [w / 2 - 0.02 + q * 0.45, -0.032, 0.78],
          0.02,
          0.045,
          [0, -1, 0],
          false,
        )
    })
    for (let q = 0; q < 3; q++) {
      const [u, y] = [w / 2 + 0.8 + (q % 2) * 0.42, -i.d / 2 - 0.35 - (q > 1 ? 0.3 : 0)]
      if (Math.abs(low(i, s, u, y, 9)) > 0.4) continue
      k.piece(`hay${q}`, u, y, 0, 0.4 + q * 0.05)
      k.at(u, y, low(i, s, u, y), q * 0.7, () => {
        k.of(M.straw, '#c9a552').bar([-0.17, 0, 0.17], [0.17, 0, 0.17], 0.34, 0.34)
        k.lathe(0, 0, 0, [], 1)
      })
    }
    k.mark('hens', [w * 0.1, -i.d / 2 - 0.7, 0])
  },
}
export const field: Kind = {
  name: 'Field',
  l: [4, 2.6, 9],
  d: [3, 2, 6],
  h: [1, 1, 1],
  thin: true,
  noDoor: true,
  top: (_i, _x, _y) => 0.35,
  margin: 0.05,
  build: (k, i, s) => {
    base(k, i)
    const what = Math.floor(g(i, 1) * 4)
    k.piece('soil', 0, 0, 0)
    floor(k, i, s, M.dirt, '#8a6440', 0.05, 0.06)
    const rows = Math.max(4, Math.round(i.d / 0.36))
    const cols = Math.max(4, Math.round(i.l / (k.coarse ? 0.4 : 0.22)))
    for (let r = 0; r < rows; r++) {
      const v = -i.d / 2 + ((r + 0.5) / rows) * i.d
      k.piece(`row${r}`, 0, v, 0, 0.1 + r * 0.035, true)
      for (let c = 0; c < cols; c++) {
        const u = -i.l / 2 + 0.15 + ((c + 0.5) / cols) * (i.l - 0.3) + (hash(c, r) - 0.5) * 0.06
        if (s.taken(...global(i, u, v))) continue
        const z = low(i, s, u, v) + 0.05
        const q = hash(c * 3, r + i.seed)
        if (what === 0) {
          for (let e = 0; e < 3; e++) {
            k.of(M.leaf, e % 2 ? '#d9b24c' : '#c99f3e', 0.85 + 0.3 * q)
            const a = (q + e / 3) * 6.28
            k.quad(
              [u - 0.07 * Math.cos(a), v - 0.07 * Math.sin(a), z],
              [u + 0.07 * Math.cos(a), v + 0.07 * Math.sin(a), z],
              [u + 0.08 * Math.cos(a) + 0.03, v + 0.08 * Math.sin(a), z + 0.36 + q * 0.1],
              [u - 0.06 * Math.cos(a) + 0.03, v - 0.06 * Math.sin(a), z + 0.36 + q * 0.1],
              [0, 0, 1, 0, 1, 1, 0, 1],
              [0, -0.4, 0.9],
            )
          }
        } else if (what === 1) {
          k.leaves(u, v, z + 0.06, 0.1, 0.1, 0.07, 6, 0.12, c + r * 40, ['#5f8f3a', '#79a84a'])
          if (q > 0.55) k.of(M.petal, '#e0782a').ball(u, v, z + 0.06, 0.085, 0.085, 0.07, 0.1, c, 6)
        } else if (what === 2) {
          k.leaves(u, v, z + 0.08, 0.09, 0.09, 0.09, 7, 0.13, c + r * 40, ['#8fb85a', '#6fa04a', '#a9c878'])
        } else {
          k.of(M.leaf, '#5d7f43').bar([u, v, z], [u, v, z + 0.24], 0.02)
          k.leaves(u, v, z + 0.27, 0.05, 0.05, 0.09, 6, 0.07, c + r * 40, ['#8a6bc4', '#a184d6', '#7a5cb8'], M.petal)
        }
      }
    }
    if (s.taken(...global(i, 0, 0))) return
    k.piece('scare', 0, 0, 0, 0.5, true)
    const z = low(i, s, 0, 0)
    k.of(M.wood, '#6b4f38')
      .box(0, 0, z, 0.045, 0.045, 0.95)
      .box(0, 0, z + 0.62, 0.62, 0.04, 0.04)
    k.of(M.cloth, '#a8472f').box(0, 0, z + 0.38, 0.3, 0.14, 0.3, 0.2)
    k.of(M.straw, '#d9b86a').ball(0, 0, z + 0.8, 0.1, 0.1, 0.11, 0.1, 1, 7)
    k.of(M.cloth, '#4a3a2c').lathe(
      0,
      0,
      z + 0.86,
      [
        [0.2, 0],
        [0.1, 0.03],
        [0.07, 0.15],
      ],
      9,
    )
    k.mark('perch', [0.25, 0, z + 0.67])
  },
}
export const terrace: Kind = {
  name: 'Terraces',
  l: [4.4, 2.8, 9],
  d: [3.2, 2.2, 5],
  h: [1, 1, 1],
  thin: true,
  noDoor: true,
  top: () => 0.5,
  margin: 0.1,
  on: 'any',
  build: (k, i, s) => {
    base(k, i)
    const n = Math.max(3, Math.round(i.d / 0.8))
    const deep = i.d / n
    const cols = Math.max(3, Math.round(i.l / 0.5))
    for (let r = 0; r < n; r++) {
      const v = -i.d / 2 + (r + 0.5) * deep
      const hs: Array<number> = []
      for (let c = 0; c <= cols; c++)
        hs.push(
          Math.max(
            low(i, s, -i.l / 2 + (c / cols) * i.l, v - deep * 0.4, 2.2),
            low(i, s, -i.l / 2 + (c / cols) * i.l, v + deep * 0.4, 2.2),
          ),
        )
      k.piece(`t${r}`, 0, v, 0, r * 0.06, true)
      for (let c = 0; c < cols; c++) {
        const [u0, u1] = [-i.l / 2 + (c / cols) * i.l, -i.l / 2 + ((c + 1) / cols) * i.l]
        const top = Math.max(hs[c]!, hs[c + 1]!) + 0.12
        const mid = (u0 + u1) / 2
        k.of(M.stone, '#a89d88').box(
          mid,
          v,
          Math.min(hs[c]!, hs[c + 1]!) - 1.1,
          u1 - u0 + 0.02,
          deep + 0.02,
          top - Math.min(hs[c]!, hs[c + 1]!) + 1.05,
          0,
          true,
        )
        k.of(M.dirt, '#8d6a45').quad(
          [u0, v - deep / 2 + 0.1, top + 0.005],
          [u1, v - deep / 2 + 0.1, top + 0.005],
          [u1, v + deep / 2, top + 0.005],
          [u0, v + deep / 2, top + 0.005],
          [u0, v, u1, v, u1, v + deep, u0, v + deep],
          UP,
        )
        // Vines on wires.
        k.of(M.wood, '#6b4f38').box(mid, v, top - 0.05, 0.035, 0.035, 0.52)
        k.leaves(mid, v, top + 0.3, (u1 - u0) * 0.52, 0.09, 0.16, 26, 0.105, c + r * 17 + i.seed, [
          '#6b9440',
          '#84a94e',
          '#557f36',
        ])
        if (!k.coarse && hash(c, r + i.seed) < 0.7)
          for (let q = 0; q < 3; q++)
            k.of(M.petal, '#5d3568').ball(mid + (q - 1) * 0.11, v - 0.09, top + 0.2, 0.03, 0.03, 0.05, 0, 0, 5)
      }
    }
  },
}
export const hanging: Kind = {
  name: 'Hanging house',
  l: [2.3, 1.7, 5],
  d: [1.6, 1.3, 2.1],
  h: [1, 1, 3],
  on: 'cliff',
  build: (k, i, s) => {
    const air: Site = {
      ...s,
      ground: (x, y) => {
        const h = s.ground(x, y)
        return s.alone ? 0 : h > i.z + 0.3 ? -Infinity : h > i.z - 1.1 ? h : -Infinity
      },
      alone: false,
    }
    const w = i.look.wall === 'stone' || i.look.wall === 'brick' ? 'timber' : i.look.wall
    house(
      k,
      { ...i, look: { ...i.look, wall: w, roof: i.look.roof === 'flat' ? 'flat' : 'gable' } },
      { ...air, ground: () => -Infinity, water: () => NaN, doors: [], arches: [] },
      { noDoor: true, chimney: 1, ivy: 0, dormers: false },
    )
    base(k, i)
    // Struts back to the wall, a gallery in front, a ladder down.
    const n = Math.max(2, Math.round(i.l / 1.05))
    k.of(M.wood, '#5a4230')
    for (let q = 0; q <= n; q++) {
      const u = -i.l / 2 + 0.1 + (q / n) * (i.l - 0.2)
      k.piece(`st${q}`, u, i.d / 2, -1, 0.15 + q * 0.04)
      k.of(M.wood, '#5a4230')
        .bar([u, -i.d / 2 - 0.45, -0.12], [u, i.d / 2 + 0.05, -1.55], 0.12)
        .bar([u, 0, -0.1], [u, i.d / 2 + 0.05, -0.75], 0.09)
      k.box(u, 0, -0.18, 0.12, i.d + 0.9, 0.13)
      k.of(M.stone, '#8f877a').box(u, i.d / 2 + 0.02, -1.72, 0.26, 0.2, 0.3)
    }
    k.piece('gal', 0, -i.d / 2 - 0.25, 0, 0.3)
    k.of(M.plank, '#94744e').box(0, -i.d / 2 - 0.27, -0.06, i.l + 0.1, 0.52, 0.05)
    k.of(M.wood, '#6b4f38').box(0, -i.d / 2 - 0.5, 0.36, i.l + 0.1, 0.045, 0.045)
    for (let u = -i.l / 2; u <= i.l / 2 + 0.01; u += i.l / Math.round(i.l / 0.24))
      k.box(u, -i.d / 2 - 0.5, 0, 0.03, 0.03, 0.38)
    onSide(k, 0, i.d / 2, () =>
      doorAt(
        k,
        'hd',
        i.l * 0.28,
        0,
        { trim: '#efe6d2', shut: null, shape: 'plain', seed: i.seed, stone: false, green: [], beam: '#5a4230' },
        { drop: 0.02 },
      ),
    )
    for (const u of [-i.l * 0.35, -i.l * 0.1]) {
      k.piece(`fp${u}`, u, -i.d / 2 - 0.45, 0, 0.45)
      k.of(M.plank, '#7a5c40').box(u, -i.d / 2 - 0.58, 0.18, 0.5, 0.11, 0.1)
      k.leaves(u, -i.d / 2 - 0.6, 0.3, 0.26, 0.09, 0.07, 30, 0.06, i.seed + u, country(s.biome).green)
      k.leaves(
        u,
        -i.d / 2 - 0.62,
        0.32,
        0.26,
        0.08,
        0.07,
        18,
        0.05,
        i.seed + u + 4,
        [flower(i, 5), flower(i, 6)],
        M.petal,
      )
      k.leaves(u, -i.d / 2 - 0.66, 0.1, 0.24, 0.03, 0.14, 16, 0.055, i.seed + u + 8, country(s.biome).green)
    }
    k.piece('rope', 0, 0, 0, 0.4)
    k.of(M.wood, '#8a6a48')
    const u = i.l / 2 - 0.15
    const long = 1.9
    for (const q of [-0.13, 0.13]) k.bar([u + q, -i.d / 2 - 0.56, 0.05], [u + q, -i.d / 2 - 0.56, -long], 0.022)
    for (let z = -0.15; z > -long; z -= 0.19) k.box(u, -i.d / 2 - 0.56, z, 0.28, 0.03, 0.025)
    k.mark('wash', [-i.l / 2 + 0.1, -i.d / 2 - 0.52, 0.75], 0, i.l - 0.4)
  },
}
/** An ordinary house that was held against a wall. */
export const ledge: Kind = { ...hanging, name: 'House' }
export const garden: Kind = {
  name: 'Garden',
  l: [3.6, 2.6, 7],
  d: [3, 2.4, 6],
  h: [1, 1, 1],
  thin: true,
  noDoor: true,
  top: () => 0.3,
  on: 'any',
  margin: 0.05,
  build: (k, i, s) => {
    base(k, i)
    const green = country(s.biome).green
    k.piece('path', 0, 0, 0)
    floor(k, i, s, M.gravel, '#cdb98e', 0.12, 0.05)
    // Four beds round a basin, a hedge round it all with a way in at each side.
    const [a, b] = [i.l / 2, i.d / 2]
    for (const p of [-1, 1])
      for (const q of [-1, 1]) {
        const [bw, bd] = [a - 0.75, b - 0.7]
        const [x, y] = [p * (0.38 + bw / 2), q * (0.36 + bd / 2)]
        k.piece(`bed${p}${q}`, x, y, 0, 0.12)
        const c = [flower(i, p + 5), flower(i, q + 9)]
        const n = Math.max(2, Math.round(bw / 0.24))
        const m = Math.max(2, Math.round(bd / 0.24))
        const z = low(i, s, x, y)
        k.of(M.dirt, '#6b4a30')
        const free = (u: number, v: number) =>
          !s.taken(...global(i, x - bw / 2 + ((u + 0.5) / n) * bw, y - bd / 2 + ((v + 0.5) / m) * bd))
        let whole = true
        for (let u = 0; u < n; u++) for (let v = 0; v < m; v++) if (!free(u, v)) whole = false
        if (whole) k.box(x, y, z - 0.1, bw, bd, 0.17)
        else
          for (let u = 0; u < n; u++)
            for (let v = 0; v < m; v++)
              if (free(u, v))
                k.box(
                  x - bw / 2 + ((u + 0.5) / n) * bw,
                  y - bd / 2 + ((v + 0.5) / m) * bd,
                  z - 0.1,
                  bw / n,
                  bd / m,
                  0.17,
                )
        for (let u = 0; u < n; u++)
          for (let v = 0; v < m; v++) {
            const [fx, fy] = [x - bw / 2 + ((u + 0.5) / n) * bw, y - bd / 2 + ((v + 0.5) / m) * bd]
            if (s.taken(...global(i, fx, fy))) continue
            k.leaves(fx, fy, z + 0.12, 0.11, 0.11, 0.07, 6, 0.09, u * 9 + v + i.seed, green)
            k.leaves(fx, fy, z + 0.2, 0.1, 0.1, 0.05, 6, 0.07, u * 7 + v + i.seed + 2, [c[(u + v) % 2]!], M.petal)
          }
        k.piece(`top${p}${q}`, p * (a - 0.35), q * (b - 0.35), 0, 0.3)
        const [tx, ty] = [p * (a - 0.32), q * (b - 0.32)]
        k.of(M.leaf, green[0]!, 0.45).ball(tx, ty, low(i, s, tx, ty) + 0.42, 0.24, 0.24, 0.34, 0.1, 1, 7)
        k.leaves(tx, ty, low(i, s, tx, ty) + 0.42, 0.28, 0.28, 0.4, 70, 0.09, i.seed + p + q * 3, green)
      }
    for (let side = 0; side < 4; side++) {
      const w = side % 2 ? i.d : i.l
      const half = side % 2 ? a : b
      onSide(k, side, half - 0.1, () => {
        const n = Math.round(w / 0.3)
        for (let q = 0; q <= n; q++) {
          const u = -w / 2 + (q / n) * w
          if (
            Math.abs(u) < 0.42 ||
            s.taken(
              ...global(
                i,
                FRAMES[side]![0][0] * u - FRAMES[side]![1][0] * half,
                FRAMES[side]![0][1] * u - FRAMES[side]![1][1] * half,
              ),
            )
          )
            continue
          if (q % 4 === 0) k.piece(`h${side}${q}`, u, 0, 0, 0.15 + q * 0.01, true)
          const [gx, gy] = side === 0 ? [u, -half] : side === 1 ? [half, u] : side === 2 ? [-u, half] : [-half, -u]
          const z = low(i, s, gx, gy)
          k.of(M.leaf, green[0]!, 0.45).box(u, 0, z - 0.05, w / n + 0.02, 0.16, 0.26)
          k.leaves(u, 0, z + 0.13, (w / n) * 0.6, 0.13, 0.16, 16, 0.08, q + side * 40 + i.seed, green)
        }
      })
    }
    k.piece('basin', 0, 0, 0, 0.25)
    const z = low(i, s, 0, 0)
    k.of(M.ashlar, '#c9bea6')
      .lathe(
        0,
        0,
        z - 0.1,
        [
          [0.42, 0],
          [0.42, 0.3],
          [0.33, 0.3],
          [0.33, 0.12],
        ],
        12,
        false,
      )
      .lathe(
        0,
        0,
        z,
        [
          [0.07, 0],
          [0.05, 0.38],
          [0.2, 0.45],
          [0.2, 0.49],
          [0.15, 0.47],
        ],
        10,
        false,
      )
    k.of(M.water, '#4a9aa8')
    disc(k, 0, 0, z + 0.15, 0.34, 12)
    disc(k, 0, 0, z + 0.465, 0.16, 10)
    k.mark('spray', [0, 0, z + 0.55])
    k.piece('bench', a - 0.3, 0, 0, 0.4)
    bench(k, a - 0.42, 0, low(i, s, a - 0.4, 0) + 0.02, -Math.PI / 2)
    k.mark('sit', [a - 0.42, 0, low(i, s, a - 0.4, 0) + 0.02 + SEAT], Math.PI)
  },
}
export const orchard: Kind = {
  name: 'Orchard',
  l: [3.8, 2.6, 8],
  d: [3.2, 2.4, 6],
  h: [1, 1, 1],
  thin: true,
  noDoor: true,
  top: () => 0.2,
  on: 'any',
  margin: 0.15,
  build: (k, i, s) => {
    base(k, i)
    const [n, m] = [Math.max(2, Math.round(i.l / 1.25)), Math.max(2, Math.round(i.d / 1.25))]
    const blossom = s.biome === 'blossom'
    const fruit = blossom ? undefined : ['#d9402e', '#e8a02e', '#8a2e4a', '#e8c84a'][Math.floor(g(i, 2) * 4)]
    const green = blossom ? ['#f2b8c8', '#f7d3dc', '#e99ab2'] : country(s.biome).green
    for (let a = 0; a < n; a++)
      for (let b = 0; b < m; b++) {
        const [x, y] = [
          -i.l / 2 + ((a + 0.5) / n) * i.l + (hash(a, b) - 0.5) * 0.16,
          -i.d / 2 + ((b + 0.5) / m) * i.d + (hash(b, a + 4) - 0.5) * 0.16,
        ]
        if (s.taken(...global(i, x, y))) continue
        k.piece(`t${a}-${b}`, x, y, 0, 0.05 + (a + b) * 0.05)
        tree(k, x, y, low(i, s, x, y), 1.15 + 0.35 * hash(a * 5, b + i.seed), a * 7 + b + i.seed * 9, green, fruit)
      }
    // Bees, and somebody's ladder.
    k.piece('hive', i.l / 2 - 0.25, -i.d / 2 + 0.25, 0, 0.4)
    for (let q = 0; q < 2; q++) {
      const [x, y] = [i.l / 2 - 0.2 - q * 0.36, -i.d / 2 + 0.12]
      const z = low(i, s, x, y)
      k.of(M.wood, '#7a5c40').box(x, y, z, 0.26, 0.26, 0.12)
      k.of(M.straw, '#d9b25c').lathe(
        x,
        y,
        z + 0.12,
        [
          [0.13, 0],
          [0.14, 0.08],
          [0.115, 0.17],
          [0.06, 0.23],
          [0.01, 0.25],
        ],
        9,
      )
      k.of(M.paint, '#2a2018').box(x, y - 0.13, z + 0.14, 0.05, 0.02, 0.03)
      k.mark('bees', [x, y, z + 0.35])
    }
    k.piece('lad', 0, 0, 0, 0.45)
    const z = low(i, s, 0, 0)
    k.of(M.wood, '#a5835a')
    for (const q of [-0.11, 0.11]) k.bar([q, -0.3, z], [q * 0.6, 0.12, z + 0.95], 0.028)
    for (let e = 1; e < 6; e++)
      k.bar([-0.12, -0.3 + e * 0.07, z + e * 0.158], [0.12, -0.3 + e * 0.07, z + e * 0.158], 0.022)
  },
}
