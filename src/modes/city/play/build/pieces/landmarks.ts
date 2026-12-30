/** Tall or lone things that mark a place: tower, observatory, monument, a great oak. */

import { footing } from '../grounds'
import { cover } from '../roofs'
import { STOREY, onSide } from '../shape'
import { type V3, hash } from '../mason'
import { M } from '../matter'
import { country } from '../style'
import { doorAt, lampAt, windowAt } from '../trim'
import { type Kind, base, low, under, UP, g, tree } from './kit'

export const tower: Kind = {
  name: 'Inspection tower',
  l: [1.7, 1.5, 2.6],
  d: [1.7, 1.5, 2.6],
  h: [4, 3, 8],
  top: (i, x, y) => (Math.abs(x) < i.l / 2 + 0.2 && Math.abs(y) < i.d / 2 + 0.2 ? i.h * STOREY + 0.9 : -Infinity),
  build: (k, i, s) => {
    base(k, i)
    const h = (i.h - 1) * STOREY
    const [w, d] = [i.l, i.d]
    footing(k, i, s, { beam: '#5a4230', trim: '#b9ae99' }, '#5a4230')
    for (let f = 0; f < i.h - 1; f++) {
      k.piece(`f${f}`, 0, 0, f * STOREY, 0.04 + f * 0.06, true)
      const t = 1 - f * 0.018
      k.of(M.stone, '#a59a86').box(0, 0, f * STOREY, w * t, d * t, STOREY + 0.01, 0.018, true)
      k.of(M.ashlar, '#bdb29c')
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          for (let e = 0; e < 5; e++) {
            const l = (e + f) % 2
            k.box(
              (a * (w * t - (l ? 0.3 : 0.18))) / 2 + a * 0.02,
              (b * (d * t - (l ? 0.18 : 0.3))) / 2 + b * 0.02,
              f * STOREY + (e * STOREY) / 5,
              l ? 0.3 : 0.18,
              l ? 0.18 : 0.3,
              STOREY / 5 - 0.012,
            )
          }
    }
    const dr = {
      trim: '#bdb29c',
      shut: null,
      shape: 'arch' as const,
      seed: i.seed,
      stone: true,
      green: [],
      beam: '#5a4230',
    }
    const ds = s.doors[0]?.side ?? 0
    onSide(k, ds, (ds % 2 ? w : d) / 2, () => {
      doorAt(k, 'd', 0, 0, dr, { drop: 0.1 - low(i, s, [0, w, 0, -w][ds]!, [-d, 0, d, 0][ds]!), w: 0.32 })
      lampAt(k, 'dl', 0.32, 0.65)
    })
    for (let q = 0; q < 4; q++)
      for (let f = 1; f < i.h - 1; f++)
        if ((q + f) % 2)
          onSide(k, q, ((q % 2 ? w : d) / 2) * (1 - f * 0.018) - 0.01, () =>
            windowAt(k, `v${q}${f}`, { u: 0, v: f * STOREY + 0.28, w: 0.18, h: 0.42 }, dr),
          )
    // The room on top is of wood and hangs over on every side.
    const o = 0.2
    k.piece('br', 0, 0, h, 0.35)
    k.of(M.wood, '#5a4230')
    for (let q = 0; q < 4; q++)
      onSide(k, q, ((q % 2 ? w : d) / 2) * 0.95, () => {
        const e = (q % 2 ? d : w) / 2
        for (const u of [-e * 0.75, 0, e * 0.75]) k.bar([u, 0.02, h - 0.35], [u, -o - 0.04, h - 0.02], 0.08)
      })
    const [ow, od] = [w + o * 2, d + o * 2]
    k.box(0, 0, h - 0.06, ow, od, 0.12)
    k.piece('rm', 0, 0, h, 0.4, true)
    k.of(M.plank, '#9a7650').box(0, 0, h + 0.05, ow - 0.06, od - 0.06, 0.34, 0, true)
    k.of(M.wood, '#5a4230')
    for (const a of [-1, 1])
      for (const b of [-1, 1]) k.box((a * (ow - 0.1)) / 2, (b * (od - 0.1)) / 2, h, 0.1, 0.1, STOREY)
    k.box(0, 0, h + 0.38, ow, od, 0.05).box(0, 0, h + STOREY - 0.08, ow, od, 0.09)
    k.raw(M.glass, 0.08, 0).box(0, 0, h + 0.42, ow - 0.14, od - 0.14, STOREY - 0.48, 0, true)
    k.of(M.wood, '#5a4230')
    for (let q = 0; q < 4; q++)
      onSide(k, q, (q % 2 ? ow : od) / 2 - 0.05, () => {
        for (const u of [-0.28, 0.28]) k.box(u, 0, h + 0.4, 0.05, 0.05, STOREY - 0.44)
      })
    const [ew, ed] = [ow / 2 + 0.16, od / 2 + 0.16]
    const rise = 0.95
    for (let q = 0; q < 4; q++)
      k.at(0, 0, h + STOREY - 0.02, (q * Math.PI) / 2, () => {
        const [e, f] = q % 2 ? [ed, ew] : [ew, ed]
        const c = Math.hypot(f, rise)
        k.on([0, -f, 0], [1, 0, 0], [0, f / c, rise / c], [0, -rise / c, f / c], () =>
          cover(
            k,
            `r${q}`,
            { ...i.look, roof: 'hip' },
            [-e, e],
            c,
            (v) => -e * (1 - v / c),
            (v) => e * (1 - v / c),
            i.seed + q,
            false,
            0.45,
          ),
        )
      })
    k.piece('fl', 0, 0, h + 1.9, 0.5)
    k.of(M.metal, '#3a3835').lathe(
      0,
      0,
      h + STOREY + rise - 0.1,
      [
        [0.03, 0],
        [0.015, 0.8],
      ],
      6,
    )
    k.of(M.cloth, '#e07a3f').quad(
      [0, 0, h + STOREY + rise + 0.36],
      [0.5, 0.06, h + STOREY + rise + 0.4],
      [0.5, 0.06, h + STOREY + rise + 0.62],
      [0, 0, h + STOREY + rise + 0.66],
      [0, 0, 1, 7, 1, 7, 0, 0],
    )
    k.mark('perch', [ow / 2, 0, h + 0.43])
  },
}
export const observatory: Kind = {
  name: 'Observatory',
  l: [2.8, 2.6, 3.6],
  d: [2.8, 2.6, 3.6],
  h: [2, 1, 4],
  round: true,
  top: (i, x, y) => {
    const q = Math.hypot(x, y)
    return q < i.l / 2 ? i.h * STOREY + 0.1 + (i.l / 2) * Math.sqrt(Math.max(0, 1 - (q / (i.l / 2)) ** 2)) : -Infinity
  },
  build: (k, i, s) => {
    base(k, i)
    const r = i.l / 2 - 0.1
    const h = i.h * STOREY + 0.1
    k.piece('foot', 0, 0, 0, 0, true)
    k.of(M.stone, '#9a8f7d').lathe(
      0,
      0,
      -1,
      [
        [r + 0.14, 0],
        [r + 0.08, 1.05],
      ],
      18,
    )
    under(k, i, s, r + 0.14, 1, '#9a8f7d')
    for (let f = 0; f < i.h; f++) {
      k.piece(`w${f}`, 0, 0, f * STOREY, 0.05 + f * 0.07, true)
      k.of(M.brick, '#a55a42').lathe(
        0,
        0,
        f * STOREY,
        [
          [r, 0],
          [r, h / i.h],
        ],
        18,
        false,
      )
      k.of(M.ashlar, '#cfc3a8').lathe(
        0,
        0,
        (f + 1) * STOREY - 0.02,
        [
          [r, 0],
          [r + 0.08, 0.03],
          [r + 0.08, 0.1],
          [r, 0.12],
        ],
        18,
        false,
      )
    }
    const d = {
      trim: '#cfc3a8',
      shut: null,
      shape: 'arch' as const,
      seed: i.seed,
      stone: true,
      green: [],
      beam: '#5a4230',
    }
    const da = s.doors[0] ? [-Math.PI / 2, 0, Math.PI / 2, Math.PI][s.doors[0].side]! : -Math.PI / 2
    for (let f = 0; f < i.h; f++)
      for (let q = 0; q < 6; q++) {
        const a = da + (q * Math.PI) / 3
        k.on(
          [Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), 0],
          [-Math.sin(a), Math.cos(a), 0],
          [-Math.cos(a), -Math.sin(a), 0],
          UP,
          () => {
            if (!q && !f)
              doorAt(k, 'd', 0, 0, d, { drop: 0.1 - low(i, s, Math.cos(a) * (r + 0.4), Math.sin(a) * (r + 0.4)) })
            else windowAt(k, `v${f}${q}`, { u: 0, v: f * STOREY + 0.26, w: 0.28, h: 0.5 }, d)
          },
        )
      }
    // The dome, open for the telescope.
    k.piece('dome', 0, 0, h, 0.35)
    const n = 7
    const e = r + 0.06
    const slit = 0.3
    const turn = 0.7
    const line: Array<[number, number]> = []
    for (let q = 0; q <= n; q++) {
      const a = (q / n) * Math.PI * 0.5
      line.push([Math.max(0.02, Math.cos(a) * e), Math.sin(a) * e])
    }
    k.at(0, 0, h, turn, () => {
      k.of(M.copper, '#7f8a86').lathe(0, 0, 0, line, 20, false, false, slit, Math.PI * 2 - slit)
      k.of(M.metal, '#c9a24a').lathe(
        0,
        0,
        -0.04,
        [
          [e, 0],
          [e + 0.06, 0.03],
          [e + 0.06, 0.1],
          [e, 0.12],
        ],
        20,
        false,
      )
      k.of(M.paint, '#17191d').lathe(
        0,
        0,
        0,
        line.map(([a, b]) => [a * 0.9, b * 0.9]),
        14,
        false,
      )
      k.of(M.metal, '#c9a24a').bar([0.1, 0, e * 0.45], [e * 1.25, 0, e * 0.98], 0.24)
      k.of(M.metal, '#3a3f46').bar([e * 0.7, 0, e * 0.72], [e * 1.36, 0, e * 1.03], 0.3)
      k.raw(M.glass, 0.2, 0).bar([e * 1.35, 0, e * 1.025], [e * 1.38, 0, e * 1.04], 0.24)
    })
  },
}
export const monument: Kind = {
  name: 'First good part',
  l: [2.6, 2.6, 2.6],
  d: [2.6, 2.6, 2.6],
  h: [1, 1, 3],
  round: true,
  noDoor: true,
  on: 'flat',
  top: (i, x, y) => (Math.hypot(x, y) < 0.7 ? 1.3 + i.h * 0.7 : 0.2),
  build: (k, i, s) => {
    base(k, i)
    k.piece('st', 0, 0, 0, 0, true)
    k.of(M.ashlar, '#b9ae99').lathe(
      0,
      0,
      -0.6,
      [
        [1.3, 0],
        [1.3, 0.7],
        [1.08, 0.7],
        [1.08, 0.82],
        [0.86, 0.82],
        [0.86, 0.94],
      ],
      8,
      true,
      true,
    )
    under(k, i, s, 1.3, 0.6, '#b9ae99', M.ashlar)
    k.piece('pd', 0, 0, 0.3, 0.15, true)
    const h = 0.55 + i.h * 0.35
    k.of(M.stone, '#8f8a84').box(0, 0, 0.32, 0.85, 0.85, h, 0.12)
    k.of(M.ashlar, '#c9bea6').box(0, 0, 0.32 + h, 0.88, 0.88, 0.09)
    k.of(M.metal, '#d9a441').box(0, -0.4, 0.45, 0.42, 0.06, 0.24)
    // It turns slowly. It was on the drawing.
    k.mark('part', [0, 0, 0.42 + h + 0.55], 0)
    for (let q = 0; q < 8; q++) {
      const a = ((q + 0.5) / 8) * 6.283
      const [x, y] = [Math.cos(a) * 1.18, Math.sin(a) * 1.18]
      k.piece(`po${q}`, x, y, 0.1, 0.3 + q * 0.02, true)
      k.of(M.metal, '#3a3835').lathe(
        x,
        y,
        0.1,
        [
          [0.045, 0],
          [0.035, 0.3],
          [0.055, 0.33],
          [0.02, 0.4],
        ],
        7,
      )
      const b = ((q + 1.5) / 8) * 6.283
      const [u, v] = [Math.cos(b) * 1.18, Math.sin(b) * 1.18]
      if (q !== 5)
        for (let e = 0; e < 4; e++) {
          const at = (t: number): V3 => [x + (u - x) * t, y + (v - y) * t, 0.4 - 0.35 * t * (1 - t)]
          k.bar(at(e / 4), at((e + 1) / 4), 0.02)
        }
    }
    void s
  },
}
/** For whoever builds without counting. */
export const oak: Kind = {
  name: 'Tree',
  l: [1.1, 1.1, 1.1],
  d: [1.1, 1.1, 1.1],
  h: [2, 1, 5],
  round: true,
  noDoor: true,
  thin: true,
  on: 'any',
  top: (i) => 1.2 + i.h * 0.6,
  margin: 0,
  build: (k, i, s) => {
    base(k, i)
    k.piece('t', 0, 0, 0)
    const h = 1.4 + i.h * 0.75
    const green = s.biome === 'blossom' ? ['#f2b8c8', '#f7d3dc', '#e99ab2'] : country(s.biome).green
    const pine = country(s.biome).snow || g(i, 1) < 0.2
    if (pine) {
      k.of(M.wood, '#6b5038').lathe(
        0,
        0,
        -0.1,
        [
          [h * 0.045, 0],
          [0.02, h * 0.9],
        ],
        7,
      )
      const n = 6
      for (let q = 0; q < n; q++) {
        const [z, r] = [h * (0.2 + (q / n) * 0.75), h * 0.24 * (1 - q / (n + 0.4))]
        k.of(M.leaf, green[0]!, 0.42).lathe(
          0,
          0,
          z - r * 0.35,
          [
            [r * 0.9, 0],
            [0.03, r * 1.5],
          ],
          9,
          false,
        )
        for (let e = 0; e < 34 * (1 - q / (n + 2)); e++) {
          const a = hash(e, q + i.seed) * 6.283
          const t = Math.sqrt(hash(e, q + 9))
          k.leaf(
            [Math.cos(a) * r * t, Math.sin(a) * r * t, z - r * 0.35 + (1 - t) * r * 1.2],
            [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.7],
            0.15 + h * 0.02,
            hash(e, 4) * 6.28,
            green[e % green.length]!,
            M.leaf,
            0.7 + 0.5 * hash(e, 5),
          )
        }
      }
    } else tree(k, 0, 0, 0, h, i.seed * 77, green)
  },
}
