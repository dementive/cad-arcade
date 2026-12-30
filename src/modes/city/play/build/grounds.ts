/** What stands round a house on the ground: footing, steps, doors that open to a path, passages through it, and the things put outside. */

import type { Trade } from './house'
import { type Item, type Site, global } from './item'
import { type Mason, type V3, hash } from './mason'
import { type Code, M } from './matter'
import { FRAMES, onSide, STOREY, shapeOf } from './shape'
import { country } from './style'
import { type Dress, lampAt, pot, barrel, crate, bench } from './trim'

/** A slot in a wall is only good if nobody stands before it. In axes of the side. */
export const free = (it: Item, site: Site, side: number, half: number, u: number, z: number, w: number, h: number) => {
  if (site.alone) return true
  const [a, b] = FRAMES[side]!
  for (const q of [-0.5, 0, 0.5])
    for (const r of [0.04, 0.55, 1]) {
      const [x, y] = [-b[0] * (half + 0.14) + a[0] * (u + q * w), -b[1] * (half + 0.14) + a[1] * (u + q * w)]
      const [gx, gy] = global(it, x, y)
      if (site.solid(gx, gy, it.z + z + h * r)) return false
      if (site.ground(gx, gy) > it.z + z + h * 0.3) return false
    }
  return true
}

/** A way right through: a round-topped hole in both walls and what lies between. */
export const passage = (
  k: Mason,
  it: Item,
  a: { a: { side: number; u: number }; b: { side: number; u: number }; w: number },
  i: number,
  code: Code,
  color: string,
  d: Dress,
) => {
  const w = a.w
  const [spring, rise] = [0.52, 0.32]
  const n = k.coarse ? 5 : 9
  const line = (e: { side: number; u: number }) => {
    const [f, b] = FRAMES[e.side]!
    const half = (e.side % 2 ? it.l : it.d) / 2
    return (q: number, z: number): V3 => [-b[0] * half + f[0] * (e.u + q), -b[1] * half + f[1] * (e.u + q), z]
  }
  const [pa, pb] = [line(a.a), line(a.b)]
  const curve: Array<[number, number]> = [
    [-w / 2, -0.4],
    [-w / 2, spring * 0.5],
    [-w / 2, spring],
  ]
  for (let j = 1; j < n; j++) {
    const g = Math.PI * (1 - j / n)
    curve.push([(Math.cos(g) * w) / 2, spring + Math.sin(g) * rise])
  }
  curve.push([w / 2, spring], [w / 2, spring * 0.5], [w / 2, -0.4])
  k.piece(`t${i}`, ...pa(0, 0), 0.05)
  // Between the two walls; the far side sees it mirrored.
  let run = 0
  for (let j = 0; j + 1 < curve.length; j++) {
    const [c0, c1] = [curve[j]!, curve[j + 1]!]
    const [p, q, r, s] = [pa(...c0), pa(...c1), pb(-c1[0], c1[1]), pb(-c0[0], c0[1])]
    const l = Math.hypot(c1[0] - c0[0], c1[1] - c0[1])
    const long = Math.hypot(s[0] - p[0], s[1] - p[1])
    k.of(code === M.plank ? M.plank : M.stone, code === M.plank ? '#8d6a48' : '#a39a88', 0.8).quad(p, q, r, s, [
      0,
      run,
      0,
      run + l,
      long,
      run + l,
      long,
      run,
    ])
    run += l
  }
  for (const e of [a.a, a.b])
    onSide(k, e.side, (e.side % 2 ? it.l : it.d) / 2, () => {
      const u = e.u
      for (let j = 2; j < curve.length - 3; j++) {
        const [c0, c1] = [curve[j]!, curve[j + 1]!]
        k.of(code, color).quad(
          [u + c0[0], 0, c0[1]],
          [u + c1[0], 0, c1[1]],
          [u + c1[0], 0, STOREY],
          [u + c0[0], 0, STOREY],
          [u + c0[0], c0[1], u + c1[0], c1[1], u + c1[0], STOREY, u + c0[0], STOREY],
          [0, -1, 0],
        )
        const o = (c: [number, number], r: number): V3 => {
          const g = Math.atan2((c[1] - spring) / rise, c[0] / (w / 2))
          return [u + c[0] + Math.cos(g) * r, -0.035, c[1] + Math.sin(g) * r]
        }
        k.of(M.ashlar, d.trim, 0.86 + 0.26 * hash(j, it.seed))
        const [v0, v1, v2, v3] = [o(c0, 0), o(c1, 0), o(c1, 0.12), o(c0, 0.12)]
        k.quad(v0, v1, v2, v3, [j, 0, j + 0.1, 0, j + 0.1, 0.12, j, 0.12], [0, -1, 0])
        k.quad(v3, v2, [v2[0], 0, v2[2]], [v3[0], 0, v3[2]], [0, 0, 0.1, 0, 0.1, 0.04, 0, 0.04])
        k.quad([v0[0], 0.02, v0[2]], [v1[0], 0.02, v1[2]], v1, v0, [0, 0, 0.1, 0, 0.1, 0.04, 0, 0.04])
      }
      k.of(M.ashlar, d.trim)
      for (const q of [-1, 1])
        for (let j = 0; j < 3; j++)
          k.box(
            u + q * (w / 2 + 0.06 + (j % 2) * 0.02),
            0.0,
            j * 0.175 - (j ? 0 : 0.3),
            0.12 + (j % 2) * 0.04,
            0.075,
            0.17 + (j ? 0 : 0.3),
          )
      lampAt(k, `ta${i}${e.side}`, u + w / 2 + 0.22, 0.72)
    })
}

/** What it stands on: stones down to the ground, or props where there is none, or piles where it is wet. */
export const footing = (
  k: Mason,
  it: { x: number; y: number; z: number; turn: number; l: number; d: number; seed: number },
  site: Site,
  _d: { beam: string; trim: string },
  beam: string,
  skip = false,
) => {
  if (site.alone) {
    k.piece('foot', 0, 0, 0, 0, true)
    k.of(M.stone, '#9a917f').box(0, 0, -0.35, it.l + 0.07, it.d + 0.07, 0.38, 0, true)
    return
  }
  const [hl, hd] = [it.l / 2, it.d / 2]
  const under = (x: number, y: number) => {
    const [a, b] = global(it, x, y)
    return site.ground(a, b) - it.z
  }
  const wet = (x: number, y: number) => {
    const [a, b] = global(it, x, y)
    const w = site.water(a, b)
    return w === w
  }
  let hangs = false
  const DEEP = 1.35
  for (let side = 0; side < 4; side++) {
    const w = side % 2 ? it.d : it.l
    const half = side % 2 ? hl : hd
    const n = Math.max(2, Math.round(w / 0.42))
    const [a, b] = FRAMES[side]!
    const at = (u: number, o = 0): [number, number] => [-b[0] * (half + o) + a[0] * u, -b[1] * (half + o) + a[1] * u]
    const holes = site.arches.flatMap((q) => [q.a, q.b].filter((e) => e.side === side).map((e) => ({ u: e.u, w: q.w })))
    onSide(k, side, half, () => {
      k.piece(`f${side}`, 0, 0, 0, 0, true)
      for (let i = 0; i < n; i++) {
        const [u0, u1] = [-w / 2 + (i / n) * w, -w / 2 + ((i + 1) / n) * w]
        const mid = (u0 + u1) / 2
        const [g0, g1, gm] = [under(...at(u0, 0.06)), under(...at(u1, 0.06)), under(...at(mid, 0.06))]
        const low = Math.min(g0, g1, gm)
        const inWater = wet(...at(mid, 0.06))
        if (low < -DEEP || inWater || !(low > -Infinity)) {
          hangs = true
          continue
        }
        if (holes.some((h) => Math.abs(h.u - mid) < h.w / 2)) continue
        const e = 0.035
        k.of(M.stone, '#9a917f')
        const [b0, b1] = [Math.min(g0, gm) - 0.12, Math.min(g1, gm) - 0.12]
        k.quad(
          [u0 - (i ? 0 : e), -e, b0],
          [u1 + (i < n - 1 ? 0 : e), -e, b1],
          [u1 + (i < n - 1 ? 0 : e), -e, 0.045],
          [u0 - (i ? 0 : e), -e, 0.045],
          [u0, b0 + 0.6, u1, b1 + 0.6, u1, 0.645, u0, 0.645],
          [0, -1, 0],
        )
        k.quad(
          [u0 - (i ? 0 : e), -e, 0.045],
          [u1 + (i < n - 1 ? 0 : e), -e, 0.045],
          [u1, 0, 0.075],
          [u0, 0, 0.075],
          [u0, 0, u1, 0, u1, 0.05, u0, 0.05],
          [0, -0.7, 0.7],
        )
      }
    })
  }
  if (!hangs || skip) return
  // No ground: a floor of beams one can see from below, and whatever holds it.
  k.piece('fb', 0, 0, -0.1, 0.06)
  k.of(M.plank, beam).quad(
    [-hl, hd, -0.05],
    [hl, hd, -0.05],
    [hl, -hd, -0.05],
    [-hl, -hd, -0.05],
    [0, 0, it.l, 0, it.l, it.d, 0, it.d],
    [0, 0, -1],
  )
  k.of(M.wood, beam)
  for (const q of [-1, 1])
    k.box(0, q * (hd - 0.03), -0.17, it.l + 0.12, 0.12, 0.18).box(q * (hl - 0.03), 0, -0.17, 0.12, it.d + 0.12, 0.18)
  const nx = Math.max(1, Math.round(it.l / 1.1))
  for (let i = 0; i <= nx; i++)
    if (!k.coarse) k.box(-hl + (i / nx) * it.l * 0.96 + it.l * 0.02, 0, -0.16, 0.08, it.d + 0.26, 0.11)
  for (let side = 0; side < 4; side++) {
    const w = side % 2 ? it.d : it.l
    const half = side % 2 ? hl : hd
    const n = Math.max(1, Math.round(w / 1.1))
    const [a, b] = FRAMES[side]!
    for (let i = 0; i <= n; i++) {
      if (side % 2 && (i === 0 || i === n)) continue
      const u = -w / 2 + 0.08 + (i / n) * (w - 0.16)
      const p = (o: number): [number, number] => [-b[0] * (half + o) + a[0] * u, -b[1] * (half + o) + a[1] * u]
      const g = under(...p(-0.08))
      if (g > -DEEP && !wet(...p(-0.08))) continue
      k.piece(`fp${side}${i}`, ...p(-0.08), -0.15, 0.12 + i * 0.03)
      const [x, y] = p(-0.08)
      if (g > -5.5) {
        k.of(M.wood, beam).box(x, y, g - 0.2, 0.12, 0.12, -g + 0.1, 0, true)
        if (g < -1.1 && !k.coarse) {
          const [x2, y2] = p(-0.6)
          k.bar([x, y, Math.max(g + 0.4, -0.9)], [x2, y2, -0.12], 0.07)
        }
        continue
      }
      // Back to where the wall below begins.
      let q = 0.1
      while (q < half * 2 + 0.2 && !(under(...p(-q)) > -DEEP)) q += 0.1
      const [x2, y2] = p(-q)
      const down = -Math.min(2.8, 0.35 + q * 1.15)
      k.of(M.wood, beam).bar([x, y, -0.12], [x2, y2, down], 0.12, 0.13)
      if (q > 0.9 && !k.coarse) {
        const [x3, y3] = p(-q * 0.45)
        k.bar([x3, y3, -0.12], [x2, y2, down * 0.72], 0.08, 0.09)
      }
      k.of(M.stone, '#8f877a').box(x2, y2, down - 0.16, 0.24, 0.24, 0.24, -0.2)
    }
  }
}

/** A wall that stands in the water: how a boat gets to it. */
export const landing = (it: Item, site: Site) => {
  if (['harbor', 'fisher', 'lighthouse', 'bath'].includes(it.kind)) return null
  let best: { side: number; u: number; w: number; z: number; far: number } | null = null
  for (const side of [0, 2, 1, 3]) {
    const w = side % 2 ? it.d : it.l
    const half = (side % 2 ? it.l : it.d) / 2
    const [a, b] = FRAMES[side]!
    const level = (u: number, o: number) => {
      const [x, y] = global(it, -b[0] * (half + o) + a[0] * u, -b[1] * (half + o) + a[1] * u)
      return site.solid(x, y, it.z) ? NaN : site.water(x, y)
    }
    const m = Math.min(1.9, w - 0.3)
    if (m < 0.9) continue
    let far = 0
    while (
      far < 3 &&
      [-0.4, 0, 0.4].every((e) => {
        const l = level(e * m, 0.25 + far)
        return l === l && it.z - l < 1.6 && it.z - l > -0.2
      })
    )
      far += 0.25
    if (far > 1.1 && (!best || far > best.far + 0.3)) best = { side, u: 0, w: m, z: level(0, 0.5) - it.z, far }
  }
  return best
}
const SHEETS = ['#f4f1ea', '#e9d9c0', '#c8553d', '#5d86b5', '#f4f1ea', '#d9a441', '#7fa07a', '#f0c9c4']
/** Whatever has gathered round it. */
export const outside = (
  k: Mason,
  it: Item,
  site: Site,
  d: Dress,
  doors: Array<{ side: number; u: number; way?: number }>,
  trade: Trade,
) => {
  const g = (n: number) => hash(it.seed, n)
  const green = d.green
  const place = (side: number, u: number, o: number, need = 0.35): [number, number, number] | null => {
    const [a, b] = FRAMES[side]!
    const half = (side % 2 ? it.l : it.d) / 2
    const [x, y] = [-b[0] * (half + o) + a[0] * u, -b[1] * (half + o) + a[1] * u]
    if (site.alone) return [x, y, -0.02]
    const [gx, gy] = global(it, x, y)
    const h = site.ground(gx, gy)
    const w = site.water(gx, gy)
    if (
      w === w ||
      Math.abs(h - it.z) > need ||
      site.solid(gx, gy, it.z + 0.3) ||
      site.taken(gx, gy) ||
      site.arches.some((q) => [q.a, q.b].some((e) => e.side === side && Math.abs(e.u - u) < 0.75))
    )
      return null
    return [x, y, h - it.z]
  }
  const turnOf = [0, Math.PI / 2, Math.PI, -Math.PI / 2]
  // By the door: a pot each side, or a bench.
  for (const [i, q] of doors.entries())
    for (const e of [-1, 1]) {
      const w = (q.side % 2 ? it.d : it.l) / 2
      const u = q.u + e * 0.42
      if (Math.abs(u) > w + 0.1 || g(130 + i * 2 + e) > 0.62) continue
      const p = place(q.side, u, 0.17)
      if (p) {
        k.piece(`od${i}${e}`, p[0], p[1], p[2], 0.35)
        pot(k, p[0], p[1], p[2], 1, g(133 + e), green)
      }
    }
  // A path goes by: stones over the grass to it.
  for (const [i, q] of doors.entries()) {
    const way = (q as { way?: number }).way
    if (!way || way < 0.35) continue
    const n = Math.max(1, Math.round((way - 0.1) / 0.27))
    for (let e = 0; e < n; e++) {
      const p = place(q.side, q.u + (hash(e, it.seed + i) - 0.5) * 0.12, 0.3 + (e / n) * (way - 0.12), 0.6)
      if (!p) continue
      k.piece(`ow${i}${e}`, p[0], p[1], p[2], 0.2 + e * 0.05)
      k.of(M.ashlar, '#ada18c', 0.85 + 0.3 * hash(e, 3)).at(
        p[0],
        p[1],
        p[2],
        turnOf[q.side]! + (hash(e, 5) - 0.5) * 0.7,
        () =>
          k.lathe(
            0,
            0,
            -0.05,
            [
              [0.17, 0],
              [0.165, 0.075],
              [0.14, 0.09],
              [0, 0.092],
            ],
            7,
            false,
          ),
      )
    }
  }
  // At the water: boards to step ashore, a ladder, a light, a boat.
  const land = trade.noDoor || site.alone ? null : landing(it, site)
  if (land)
    onSide(k, land.side, (land.side % 2 ? it.l : it.d) / 2, () => {
      const [w, o] = [land.w, 0.78]
      const z = Math.min(-0.02, Math.max(land.z + 0.16, -0.16))
      k.piece('ol', 0, -o / 2, z, 0.18)
      for (let e = 0; e < Math.round(w / 0.16); e++)
        k.of(M.plank, '#9a7a54', 0.82 + 0.3 * hash(e, it.seed)).box(
          -w / 2 + 0.08 + e * 0.16,
          -o / 2,
          z - 0.05,
          0.145,
          o + (hash(e, 7) - 0.5) * 0.08,
          0.05,
        )
      k.of(M.wood, '#5b4330')
        .box(0, -o + 0.08, z - 0.15, w, 0.09, 0.1)
        .box(0, -0.12, z - 0.15, w, 0.09, 0.1)
      for (const e of [-1, 1]) {
        k.piece(`ol${e}`, (e * w) / 2, -o, z, 0.26)
        k.of(M.log, '#6b5038').lathe(
          e * (w / 2 - 0.02),
          -o + 0.02,
          land.z - 0.6,
          [
            [0.065, 0],
            [0.06, 0.6 - land.z + z + (e < 0 ? 0.36 : 0.2)],
            [0, 0.62 - land.z + z + (e < 0 ? 0.36 : 0.2)],
          ],
          7,
          false,
        )
        k.of(M.cloth, '#d8cba8').lathe(
          e * (w / 2 - 0.02),
          -o + 0.02,
          z + 0.08,
          [
            [0.075, 0],
            [0.075, 0.05],
          ],
          7,
          false,
        )
      }
      k.piece('oll', w * 0.22, -o, z, 0.32)
      for (const e of [-1, 1])
        k.of(M.wood, '#7a5c40').bar(
          [w * 0.22 + e * 0.12, -o - 0.05, z + 0.1],
          [w * 0.22 + e * 0.12, -o - 0.07, land.z - 0.3],
          0.03,
        )
      for (let e = 0; e < 4; e++)
        k.bar(
          [w * 0.22 - 0.13, -o - 0.06, z - 0.06 - e * 0.13],
          [w * 0.22 + 0.13, -o - 0.06, z - 0.06 - e * 0.13],
          0.025,
        )
      k.piece('olb', -w / 2 + 0.25, -0.2, z, 0.4)
      barrel(k, -w / 2 + 0.22, -0.2, z)
      if (g(171) < 0.6) crate(k, w / 2 - 0.2, -0.2, z, 0.2, g(172))
      if (land.far > 1.6) k.mark('mooring', [-w * 0.12, -o - 0.42, land.z], 0)
    })
  // Over an alley: somebody has done the washing.
  if (!site.alone && !country(site.biome).snow && it.d > 1.2)
    for (const side of [0, 1, 2, 3]) {
      const turn = it.turn + turnOf[side]!
      // Only one of the two hangs it up.
      if (site.bridge === side || Math.sin(turn + 0.02) < 0 || hash(it.seed + side, 180) > 0.62) continue
      const w = side % 2 ? it.d : it.l
      const half = (side % 2 ? it.l : it.d) / 2
      const [a, b] = FRAMES[side]!
      const u = (hash(it.seed + side, 181) - 0.5) * (w - 1)
      const z = (it.h > 1 ? STOREY : 0) + 0.72
      const at = (o: number) => global(it, -b[0] * (half + o) + a[0] * u, -b[1] * (half + o) + a[1] * u)
      let far = 0.15
      while (far < 2.9 && !site.solid(...at(far), it.z + z)) far += 0.05
      if (far < 0.95 || far >= 2.9 || !site.solid(...at(far + 0.1), it.z + z - 0.25)) continue
      onSide(k, side, half, () => {
        const sag = (t: number) => z - 0.05 - 0.22 * 4 * t * (1 - t) * Math.min(1, far / 2)
        for (let e = 0; e < 8; e++) {
          k.piece(`owl${side}${e}`, u, (-far * (e + 0.5)) / 8, z, 0.3 + e * 0.03)
          k.of(M.cloth, '#cfc6b4').bar(
            [u, (-far * e) / 8, sag(e / 8)],
            [u, (-far * (e + 1)) / 8, sag((e + 1) / 8)],
            0.012,
          )
        }
        let y = 0.16
        for (let e = 0; y < far - 0.3; e++) {
          const [r, c] = [hash(e + side * 9, it.seed), hash(e + side * 5, it.seed + 1)]
          const wide2 = 0.13 + 0.22 * r
          const long = r > 0.5 ? 0.36 : 0.2 + 0.14 * c
          const t = (y + wide2 / 2) / far
          k.piece(`owc${side}${e}`, u, -y - wide2 / 2, sag(t), 0.42 + e * 0.06)
          k.of(M.cloth, SHEETS[Math.floor(c * SHEETS.length)]!)
          const [z0, z1] = [sag(y / far), sag((y + wide2) / far)]
          k.quad(
            [u, -y, z0 - long],
            [u, -y - wide2, z1 - long],
            [u, -y - wide2, z1 + 0.01],
            [u, -y, z0 + 0.01],
            [0, 1.2, wide2, 1.2, wide2, 0, 0, 0],
            [1, 0, 0],
          )
          if (r < 0.3)
            for (const q of [-0.06, wide2])
              k.quad(
                [u, -y - q, z0 - 0.14],
                [u, -y - q - 0.06, z0 - 0.14],
                [u, -y - q - 0.06, z0],
                [u, -y - q, z0],
                [0, 0.6, 0.06, 0.6, 0.06, 0, 0, 0],
                [1, 0, 0],
              )
          y += wide2 + 0.06 + 0.08 * c
        }
        k.mark('perch', [u, -far * 0.9, sag(0.9) + 0.02], Math.PI / 2)
      })
    }
  // A front garden: a low fence, a gate before the door, something in bloom.
  if (!site.alone && !trade.noDoor && doors[0] && g(190) < 0.42) {
    const q = doors[0]
    const w = (q.side % 2 ? it.d : it.l) / 2 + 0.05
    const o = 0.92
    const free2 = [-w, -w * 0.5, 0, w * 0.5, w].every(
      (u) => place(q.side, u, o + 0.05, 0.16) && place(q.side, u, o * 0.5, 0.16),
    )
    if (free2 && !q.way && !land) {
      const paint = ['#e9e3d3', '#8a6a48', '#e9e3d3', d.trim][Math.floor(g(191) * 4)]!
      const run = (key: string, a: [number, number], b: [number, number]) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        const n = Math.max(2, Math.round(l / 0.115))
        for (let e = 0; e <= n; e++) {
          const p = place(q.side, a[0] + ((b[0] - a[0]) * e) / n, a[1] + ((b[1] - a[1]) * e) / n, 0.3)
          if (!p) continue
          if (e % 4 === 0) k.piece(`og${key}${e}`, p[0], p[1], p[2], 0.34 + e * 0.012)
          k.of(M.paint, paint, 0.9 + 0.14 * hash(e, it.seed)).at(
            p[0],
            p[1],
            p[2],
            turnOf[q.side]! + (Math.abs(a[0] - b[0]) < 0.01 ? Math.PI / 2 : 0),
            () => {
              const h = (e % 4 ? 0.27 : 0.33) + 0.02 * hash(e, 3)
              k.box(0, 0, -0.06, e % 4 ? 0.05 : 0.06, 0.022, h + 0.06)
              if (e < n)
                k.box(l / n / 2, 0.018, 0.07, l / n, 0.018, 0.03).box(l / n / 2, 0.018, 0.19, l / n, 0.018, 0.03)
            },
          )
        }
      }
      const gate = Math.max(-w + 0.3, Math.min(w - 0.3, q.u))
      run('a', [-w, o], [gate - 0.24, o])
      run('b', [gate + 0.24, o], [w, o])
      run('c', [-w, 0.08], [-w, o])
      run('d', [w, 0.08], [w, o])
      for (let e = 0; e < Math.round(w * 5); e++) {
        const u = -w + 0.2 + hash(e, it.seed + 31) * (w * 2 - 0.4)
        if (Math.abs(u - gate) < 0.32) continue
        const p = place(q.side, u, 0.62 + 0.16 * hash(e, it.seed + 32), 0.3)
        if (!p) continue
        k.piece(`ogf${e}`, p[0], p[1], p[2], 0.6 + e * 0.03)
        k.leaves(p[0], p[1], p[2] + 0.07, 0.1, 0.1, 0.08, 9, 0.07, it.seed + e, green)
        k.leaves(
          p[0],
          p[1],
          p[2] + 0.13,
          0.09,
          0.09,
          0.06,
          7,
          0.05,
          it.seed + e + 5,
          [['#e2554a', '#f3f0ea', '#d86fa4', '#f4d35e', '#8f6fd0'][Math.floor(hash(e, 33) * 5)]!],
          M.petal,
        )
      }
    }
  }
  const spots: Array<[number, number]> = []
  for (const side of [0, 1, 2, 3]) {
    const w = side % 2 ? it.d : it.l
    for (let u = -w / 2 + 0.45; u < w / 2 - 0.3; u += 0.8)
      if (!doors.some((q) => q.side === side && Math.abs(q.u - u) < 0.75)) spots.push([side, u])
  }
  for (const [i, [side, u]] of spots.entries()) {
    const r = hash(it.seed + i * 3, 140)
    const p = r < 0.55 && place(side, u, 0.2)
    if (!p) continue
    k.piece(`oo${side}${Math.round((u + (side === 2 ? -it.l : it.l) / 2) * 10)}`, p[0], p[1], p[2], 0.4 + i * 0.03)
    if (r < 0.09) barrel(k, p[0], p[1], p[2])
    else if (r < 0.15) {
      barrel(k, p[0], p[1], p[2], 0.9)
      const o = place(side, u + 0.24, 0.17)
      if (o) crate(k, o[0], o[1], o[2], 0.19, r * 40)
    } else if (r < 0.23) bench(k, p[0], p[1], p[2], turnOf[side]!)
    else if (r < 0.3)
      k.at(p[0], p[1], p[2], turnOf[side]!, () => {
        for (let q = 0; q < 11; q++) {
          k.of(M.wood, '#8a6a4a', 0.8 + 0.4 * hash(q, it.seed))
          const row = q < 5 ? 0 : q < 9 ? 1 : 2
          const n = q < 5 ? q : q < 9 ? q - 4.5 : q - 8
          k.bar([(n - 2) * 0.105, -0.13, 0.05 + row * 0.09], [(n - 2) * 0.105, 0.14, 0.05 + row * 0.09], 0.09, 0.09)
        }
      })
    else {
      k.of(M.leaf, green[0]!)
      k.leaves(p[0], p[1], p[2] + 0.13, 0.24, 0.24, 0.17, 44, 0.085, it.seed + i, green)
      if (r < 0.45)
        k.leaves(
          p[0],
          p[1],
          p[2] + 0.17,
          0.23,
          0.23,
          0.17,
          16,
          0.05,
          it.seed + i + 7,
          [['#e2554a', '#f3f0ea', '#d86fa4', '#f4d35e'][i % 4]!],
          M.petal,
        )
    }
  }
  // Ivy: from the foot of a wall that nobody uses much.
  const much =
    trade.ivy ??
    (country(site.biome).snow || ['desert', 'volcano', 'savanna', 'tundra'].includes(site.biome) ? 0.05 : 0.38)
  for (const side of [0, 1, 2, 3]) {
    if (g(150 + side) > much) continue
    const w = side % 2 ? it.d : it.l
    const e = g(154 + side) < 0.5 ? -1 : 1
    const foot = e * (w / 2 - 0.25)
    if (!place(side, foot, 0.1)) continue
    const top = Math.min(it.h * STOREY - 0.1, 0.9 + g(158 + side) * 1.8)
    const n = Math.round(70 + top * 70)
    onSide(k, side, (side % 2 ? it.l : it.d) / 2, () => {
      for (let q = 0; q < 5; q++) {
        k.piece(`i${side}${q}`, foot, 0, (q / 5) * top, 0.5 + q * 0.35)
        for (let i = q; i < (k.coarse ? n * 0.4 : n); i += 5) {
          const t = ((q + hash(i, it.seed + 3)) / 5) * top
          const spread = 0.12 + 0.42 * Math.sin(Math.min(1, t / top) * 2.6) * (0.6 + 0.4 * Math.sin(t * 5 + side))
          const u = Math.max(
            -w / 2 - 0.02,
            Math.min(w / 2 + 0.02, foot + (hash(i, it.seed + 4) - 0.5) * 2 * spread - e * t * 0.12),
          )
          k.leaf(
            [u, -0.03 - 0.04 * hash(i, 5) - (t > STOREY && it.h > 1 ? shapeOf(it).jut : 0), t],
            [0, -1, 0.25],
            (k.coarse ? 0.13 : 0.085) * (0.7 + 0.6 * hash(i, 6)),
            hash(i, 7) * 6.28,
            green[Math.floor(hash(i, 8) * green.length)]!,
            M.leaf,
            0.7 + 0.5 * hash(i, 9),
          )
        }
      }
    })
  }
}
