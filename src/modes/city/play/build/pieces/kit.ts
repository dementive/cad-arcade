/** What the pieces are made with: the `Kind` shape and the small parts several of them share. */

import { type Trade, house } from '../house'
import { type Item, type Site, global } from '../item'
import { type Mason, type V3, hash } from '../mason'
import { M } from '../matter'
import { type Look, FLOWERS } from '../style'

/** One thing that can be put down: how it is drawn, how big it may be and where it may stand. */
export interface Kind {
  name: string
  build(k: Mason, i: Item, s: Site): void
  /** How high it is over a place in its own axes; a house's roof if it does not say. */
  top?(i: Item, x: number, y: number): number
  round?: boolean
  /** Paths end before it instead of at a door. */
  noDoor?: boolean
  /** Nothing to lean against: a field, a square. */
  thin?: boolean
  margin?: number
  /** Usual, least, most. */
  l: [number, number, number]
  d: [number, number, number]
  h: [number, number, number]
  /** Where it can be: on land and over an edge if nothing is said. */
  on?: 'any' | 'shore' | 'cliff' | 'hole' | 'flat'
  /** Floors by its length, while it is pulled. */
  tall?(l: number): number
}

/** Straight up. */
export const UP: V3 = [0, 0, 1]
/** A number from 0 to 1 that stays the same for this item and this `n`. */
export const g = (i: Item, n: number) => hash(i.seed, n)
export const base = (k: Mason, i: Item) => {
  k.bend = null
  k.base = { x: i.x, y: i.y, z: i.z, c: Math.cos(i.turn), s: Math.sin(i.turn) }
}
/** The ground at a place in its own axes, from its own floor. */
export const low = (i: Item, s: Site, u: number, v: number, most = 0.7) => {
  if (s.alone) return 0
  const h = s.ground(...global(i, u, v)) - i.z
  return h > -most && h < most ? h : Math.max(-most, Math.min(most, h > -Infinity ? h : 0))
}
/** Where the ground lies deeper than a round foot goes, the wall goes on down to it; out over an edge it draws in. */
export const under = (
  k: Mason,
  i: Item,
  s: Site,
  r: number,
  from: number,
  color: string,
  m: Parameters<Mason['of']>[0] = M.stone,
) => {
  if (s.alone) return
  const n = 24
  const at = Array.from({ length: n + 1 }, (_, q) => {
    const a = (q / n) * 6.2832
    const [c, e] = [Math.cos(a), Math.sin(a)]
    const h = s.ground(...global(i, c * r, e * r)) - i.z
    const out = !(h > -7)
    return { c, e, z: out ? -from - 0.75 : Math.min(-from, h - 0.2), r: out ? r * 0.55 : r + 0.02 }
  })
  if (at.every((p) => p.z > -from - 0.01)) return
  k.piece('under', 0, 0, 0, 0, true)
  k.of(m, color)
  for (let q = 0; q < n; q++) {
    const [a, b] = [at[q]!, at[q + 1]!]
    if (Math.min(a.z, b.z) > -from - 0.01) continue
    const top = -from + 0.12
    const w = (r * 6.2832) / n
    k.quad(
      [a.c * a.r, a.e * a.r, a.z],
      [b.c * b.r, b.e * b.r, b.z],
      [b.c * r, b.e * r, top],
      [a.c * r, a.e * r, top],
      [q * w, a.z, (q + 1) * w, b.z, (q + 1) * w, top, q * w, top],
      [(a.c + b.c) / 2, (a.e + b.e) / 2, 0],
    )
  }
}
/** Another house as part of this one. */
export const part = (
  k: Mason,
  i: Item,
  s: Site,
  tag: string,
  u: number,
  v: number,
  l: number,
  d: number,
  h: number,
  turn: number,
  look: Partial<Look>,
  trade: Trade = {},
  main = false,
) => {
  const [x, y] = global(i, u, v)
  const was = k.tag
  k.tag = tag
  house(
    k,
    { ...i, x, y, l, d, h, turn: i.turn + turn, look: { ...i.look, ...look }, seed: i.seed + (main ? 0 : 0.17) },
    main ? s : { ...s, doors: [], arches: [] },
    trade,
  )
  k.tag = was
  base(k, i)
}
/** A board with a picture on an iron arm. In axes of a wall. */
export const sign = (k: Mason, u: number, v: number, what: (z: number) => void) => {
  k.piece('sign', u, 0, v, 0.35)
  k.of(M.metal, '#2b2b2d')
    .bar([u, 0, v + 0.18], [u, -0.42, v + 0.18], 0.018)
    .bar([u, 0, v], [u, -0.2, v + 0.18], 0.014)
  k.of(M.wood, '#7a5636').box(u, -0.27, v - 0.16, 0.03, 0.26, 0.28)
  k.at(u, -0.27, v - 0.02, 0, () => what(0))
}
/** Cloth in stripes over something, falling to the front. In axes of a wall. */
export const awning = (k: Mason, key: string, u: number, v: number, w: number, out: number, color: string) => {
  k.piece(key, u, 0, v, 0.3)
  const n = Math.max(4, Math.round(w / 0.17))
  for (let i = 0; i < n; i++) {
    const [a, b] = [u - w / 2 + (i / n) * w, u - w / 2 + ((i + 1) / n) * w]
    k.of(M.cloth, i % 2 ? '#f1e8d4' : color)
    k.quad([a, -out, v - out * 0.42], [b, -out, v - out * 0.42], [b, 0, v], [a, 0, v], [a, 0, b, 0, b, 0, a, 0])
    k.quad(
      [a, -out, v - out * 0.42 - 0.08],
      [b, -out, v - out * 0.42 - 0.08],
      [b, -out, v - out * 0.42],
      [a, -out, v - out * 0.42],
      [a, 1.5, b, 1.5, b, 0, a, 0],
    )
    // Cloth has two sides: from the street one looks at it from below.
    if (k.coarse) continue
    k.of(M.cloth, i % 2 ? '#f1e8d4' : color, 0.8)
    k.quad(
      [a, 0, v - 0.012],
      [b, 0, v - 0.012],
      [b, -out, v - out * 0.42 - 0.012],
      [a, -out, v - out * 0.42 - 0.012],
      [a, 0, b, 0, b, 0, a, 0],
    )
    k.quad(
      [b, -out + 0.012, v - out * 0.42 - 0.08],
      [a, -out + 0.012, v - out * 0.42 - 0.08],
      [a, -out + 0.012, v - out * 0.42],
      [b, -out + 0.012, v - out * 0.42],
      [b, 1.5, a, 1.5, a, 0, b, 0],
    )
  }
  k.of(M.wood, '#5a4230').bar([u - w / 2, -out, v - out * 0.42 - 0.01], [u + w / 2, -out, v - out * 0.42 - 0.01], 0.025)
  for (const q of [-1, 1])
    k.bar([u + (q * w) / 2, -out, v - out * 0.42 - 0.01], [u + (q * w) / 2, 0, v - out * 0.5], 0.022)
}
/** Something piled or laid out to be bought. */
export const wares = (k: Mason, x: number, y: number, z: number, w: number, d: number, seed: number) => {
  const c = ['#d9482e', '#e7a23a', '#7a9a3c', '#c98a4a', '#8a3f5e', '#e9c94e']
  const n = Math.max(2, Math.round(w / 0.2))
  for (let i = 0; i < n; i++) {
    const x0 = x - w / 2 + ((i + 0.5) / n) * w
    k.of(M.plank, '#a07c50').box(x0, y, z, w / n - 0.02, d, 0.05)
    k.of(M.petal, c[Math.floor(hash(i, seed) * c.length)]!)
    for (let j = 0; j < 5; j++)
      k.ball(
        x0 + (hash(j, i + seed) - 0.5) * (w / n) * 0.6,
        y + (hash(j, i + seed + 2) - 0.5) * d * 0.7,
        z + 0.065,
        0.035,
        0.035,
        0.032,
        0.1,
        j,
        5,
      )
  }
}
export const tree = (
  k: Mason,
  x: number,
  y: number,
  z: number,
  h: number,
  seed: number,
  green: Array<string>,
  fruit?: string,
) => {
  const r = h * 0.34
  k.of(M.wood, '#6b5038').bar(
    [x, y, z - 0.1],
    [x + (hash(seed, 1) - 0.5) * 0.12, y + (hash(seed, 2) - 0.5) * 0.12, z + h * 0.55],
    h * 0.075,
  )
  for (let q = 0; q < 3; q++) {
    const a = q * 2.1 + seed * 7
    k.bar([x, y, z + h * 0.36], [x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, z + h * 0.62], h * 0.04)
  }
  k.of(M.leaf, green[0]!, 0.42).ball(x, y, z + h * 0.66, r * 0.78, r * 0.78, r * 0.68, 0.3, seed, 7)
  k.leaves(x, y, z + h * 0.67, r, r, r * 0.86, Math.round(150 * Math.min(1.6, h)), 0.1 + h * 0.035, seed * 31, green)
  if (fruit && !k.coarse)
    for (let q = 0; q < 12; q++) {
      const a = hash(q, seed) * 6.28
      const b = hash(q, seed + 1) * 1.9 - 0.5
      k.of(M.petal, fruit).ball(
        x + Math.cos(a) * Math.cos(b) * r,
        y + Math.sin(a) * Math.cos(b) * r,
        z + h * 0.67 + Math.sin(b) * r * 0.8,
        0.045,
        0.045,
        0.045,
        0,
        0,
        5,
      )
    }
}
export const disc = (k: Mason, x: number, y: number, z: number, r: number, n = 20) => {
  for (let j = 0; j < n; j += 2) {
    const p = (q: number): V3 => {
      const a = (q / n) * 6.2832
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]
    }
    const [a, b, c] = [p(j), p(j + 1), p(j + 2)]
    k.quad([x, y, z], a, b, c, [x, y, a[0], a[1], b[0], b[1], c[0], c[1]], UP)
  }
}
/** A floor of stone that lies on the ground, whatever that does. */
export const floor = (k: Mason, i: Item, s: Site, code: number, color: string, inset = 0, lift = 0.05) => {
  const [nx, ny] = [Math.max(2, Math.round(i.l / 0.6)), Math.max(2, Math.round(i.d / 0.6))]
  const [a, b] = [i.l / 2 - inset, i.d / 2 - inset]
  k.of(code as 14, color)
  const at = (p: number, q: number): V3 => {
    const e = p === 0 || p === nx || q === 0 || q === ny
    const j = e ? (hash(p * 7 + q * 31, i.seed) - 0.5) * 0.12 : 0
    const [u, v] = [-a + (p / nx) * a * 2 + j, -b + (q / ny) * b * 2 + j]
    return [u, v, low(i, s, u, v) + (e ? 0.012 : lift)]
  }
  for (let p = 0; p < nx; p++)
    for (let q = 0; q < ny; q++) {
      const [c, d, e, f] = [at(p, q), at(p + 1, q), at(p + 1, q + 1), at(p, q + 1)]
      if (s.taken(...global(i, (c[0] + e[0]) / 2, (c[1] + e[1]) / 2))) continue
      k.quad(c, d, e, f, [c[0], c[1], d[0], d[1], e[0], e[1], f[0], f[1]], UP)
    }
}
export const flower = (i: Item, n: number) => FLOWERS[Math.floor(g(i, n) * FLOWERS.length)]!
