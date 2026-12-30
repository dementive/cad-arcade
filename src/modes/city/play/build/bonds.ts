import { cover, ridge } from './roofs'
import { onSide, STOREY } from './shape'
import { global, type Item, local } from './item'
import { hash, type Mason, type V3 } from './mason'
import { M } from './matter'
import { KINDS } from './pieces'
import { BEAMS, country, FLOWERS } from './style'
import type { Town } from './town'
import { bench, lampAt, pot, SEAT, windowAt } from './trim'
import { lantern } from './ways'

/*
 * What happens between two things that stand near each other, without anybody asking for it: a covered bridge from house to house over the alley, flags from tower to tower,
 * planks from one hanging house to the next, stones round a well among houses, a cellar in the rock behind the last house. The younger of two makes it.
 */

const UP: V3 = [0, 0, 1]
const HALLS = new Set(['house', 'manor', 'inn', 'bakery', 'brewery', 'hall'])
const base = (k: Mason, i: Item) => {
  k.bend = null
  k.base = { x: i.x, y: i.y, z: i.z, c: Math.cos(i.turn), s: Math.sin(i.turn) }
}

// ------------------------------------------------------------------ from house to house
export interface Span {
  side: number
  u: number
  far: number
}
/** Two tall ones across an alley. In the axes of the first. */
const span = (town: Town, a: Item, b: Item): Span | null => {
  if (a.h < 2 || b.h < 2 || b.z > a.z + 0.7 || b.z + b.h * STOREY < a.z + STOREY + 0.85) return null
  const t = b.turn - a.turn
  if (Math.abs(Math.sin(2 * t)) > 0.3) return null
  const flip = Math.abs(Math.sin(t)) > 0.7
  const [w, d] = flip ? [b.d / 2, b.l / 2] : [b.l / 2, b.d / 2]
  const [x, y] = local(a, b.x, b.y)
  for (const [side, gap, lo, hi] of [
    [0, -y - d - a.d / 2, Math.max(-a.l / 2, x - w), Math.min(a.l / 2, x + w)],
    [2, y - d - a.d / 2, Math.max(-a.l / 2, -x - w), Math.min(a.l / 2, -x + w)],
    [1, x - w - a.l / 2, Math.max(-a.d / 2, y - d), Math.min(a.d / 2, y + d)],
    [3, -x - w - a.l / 2, Math.max(-a.d / 2, -y - d), Math.min(a.d / 2, -y + d)],
  ] as const) {
    if (gap < 0.8 || gap > 2.8 || hi - lo < 1.05) continue
    const u = (lo + hi) / 2 + (hash(a.seed + b.seed, 7) - 0.5) * Math.max(0, hi - lo - 1.3)
    const [mx, my] = out(a, side, u, gap / 2)
    if (town.inside(mx, my, 0.25) || town.land.over(mx, my) > a.z + 0.7) continue
    return { side, u, far: gap }
  }
  return null
}
const out = (a: Item, side: number, u: number, o: number): [number, number] => {
  const h = (side % 2 ? a.l : a.d) / 2 + o
  return side === 0
    ? global(a, u, -h)
    : side === 1
      ? global(a, h, u)
      : side === 2
        ? global(a, -u, h)
        : global(a, -h, -u)
}
/** The bridge of this one, and whether it is the one that makes it. */
export const spanOf = (town: Town, i: Item): (Span & { mine: boolean }) | null => {
  if (!HALLS.has(i.kind) || i.h < 2) return null
  for (const o of town.near(i.x, i.y, Math.hypot(i.l, i.d) / 2 + 2.9, i.id)) {
    if (!HALLS.has(o.kind)) continue
    const mine = i.id > o.id
    const s = mine ? span(town, i, o) : span(town, o, i)
    if (!s) continue
    if (mine) return { ...s, mine }
    // Seen from the other end.
    const [x, y] = out(o, s.side, s.u, s.far)
    const [u, v] = local(i, x, y)
    const e = [-v - i.d / 2, u - i.l / 2, v - i.d / 2, -u - i.l / 2]
    const side = e.indexOf(Math.max(...e))
    return { side, u: [u, v, -u, -v][side]!, far: s.far, mine }
  }
  return null
}
const skyway = (k: Mason, i: Item, s: Span) => {
  const beam = BEAMS[Math.floor(hash(i.seed, 27) * BEAMS.length)]!
  const w = 0.44
  const [z, h] = [STOREY + 0.02, 0.6]
  onSide(k, s.side, (s.side % 2 ? i.l : i.d) / 2, () => {
    const L = s.far + 0.14
    k.piece('sky', s.u, -L / 2, z, 0.35)
    // Two beams with a curve cut into them, and boards across.
    k.of(M.plank, '#7a5c40').box(s.u, -L / 2 + 0.05, z - 0.06, w * 2, L, 0.06)
    k.of(M.wood, beam)
    const n = 7
    for (const q of [-1, 1])
      for (let e = 0; e < n; e++) {
        const at = (t: number): V3 => [s.u + q * (w - 0.04), 0.03 - t * L, z - 0.1 - 0.3 * (2 * t - 1) ** 4]
        k.bar(at(e / n), at((e + 1) / n), 0.1, 0.13)
      }
    // Walls of wood and plaster, a window each side.
    for (const q of [-1, 1])
      k.on([s.u + q * w, 0.04, z], [0, q, 0], [-q, 0, 0], UP, () => {
        const [a, b] = q > 0 ? [-L, 0] : [0, L]
        const m = (a + b) / 2
        k.piece(`sky${q}`, m, 0, 0, 0.45, true)
        k.of(M.plaster, '#e6d6b6').quad(
          [a, 0, 0],
          [b, 0, 0],
          [b, 0, h],
          [a, 0, h],
          [a, 1, b, 1, b, 1 + h, a, 1 + h],
          [0, -1, 0],
        )
        k.of(M.wood, beam)
          .box(m, -0.004, 0, L, 0.05, 0.07)
          .box(m, -0.004, h - 0.06, L, 0.05, 0.07)
        const posts = Math.max(2, Math.round(L / 0.6))
        for (let e = 0; e <= posts; e++) k.box(a + 0.04 + (e / posts) * (L - 0.08), -0.006, 0, 0.055, 0.05, h, 0, true)
        const panes = L > 1.9 ? [-0.25, 0.25] : [0]
        for (const [e, p] of panes.entries())
          windowAt(
            k,
            `skv${q}${e}`,
            { u: m + p * L, v: 0.15, w: 0.24, h: 0.3 },
            { trim: '#efe6d2', shut: null, shape: 'plain', seed: i.seed + q, stone: false, green: [], beam },
            { delay: 0.55 },
          )
      })
    // Its own little roof.
    const rise = 0.27
    const o = 0.09
    const c = Math.hypot(w + o, rise)
    for (const q of [-1, 1])
      k.on(
        [s.u + q * (w + o), 0.04, z + h - 0.02],
        [0, q, 0],
        [(-q * (w + o)) / c, 0, rise / c],
        [(q * rise) / c, 0, (w + o) / c],
        () =>
          cover(
            k,
            `skr${q}`,
            i.look,
            q > 0 ? [-L, 0] : [0, L],
            c + 0.02,
            () => (q > 0 ? -L : 0),
            () => (q > 0 ? 0 : L),
            i.seed + q,
            false,
            0.6,
          ),
      )
    ridge(k, 'skt', i.look, [s.u, 0.04, z + h + rise], [s.u, 0.04 - L, z + h + rise], i.seed, 0.7, 0.07)
    lampAt(k, 'skl', s.u + w + 0.16, z - 0.42)
    k.mark('bond', [s.u, -L / 2, z + 0.4])
  })
}

// ------------------------------------------------------------------ from tower to tower
/** Where a line is made fast: how far out from which middle, and how high. */
const mast = (i: Item): { u: number; v: number; r: number; z: number } | null => {
  switch (i.kind) {
    case 'tower':
      return { u: 0, v: 0, r: i.l / 2 + 0.22, z: i.h * STOREY + 0.25 }
    case 'lighthouse':
      return { u: 0, v: 0, r: 0.95, z: i.h * 1.05 + 0.25 }
    case 'chapel':
      return { u: i.l / 2 - 0.55, v: 0, r: 0.5, z: i.h * STOREY + 1.5 }
    case 'hall':
      return { u: 0, v: -i.d / 2 + 0.3, r: 0.42, z: i.h * STOREY + 1.7 }
    case 'market':
      return { u: 0, v: 0, r: 0.1, z: 1.3 }
    case 'monument':
      return { u: 0, v: 0, r: 0.2, z: 1.2 + i.h * 0.7 }
    case 'observatory':
      return { u: 0, v: 0, r: i.l / 2, z: i.h * STOREY + 0.2 }
    default:
      return null
  }
}
export const FLAGGED = new Set(['tower', 'lighthouse', 'chapel', 'hall', 'market', 'monument', 'observatory'])
export const LINE = 11
const flags = (k: Mason, town: Town, i: Item) => {
  const mine = mast(i)
  if (!mine) return
  const near = town
    .near(i.x, i.y, LINE, i.id)
    .filter((o) => o.id < i.id && FLAGGED.has(o.kind) && !(o.kind === 'market' && i.kind === 'monument'))
    .sort((a, b) => Math.hypot(a.x - i.x, a.y - i.y) - Math.hypot(b.x - i.x, b.y - i.y))
  let n = 0
  for (const o of near) {
    // One line from each: enough of them for a feast, too few for a net.
    if (n > 0) break
    const his = mast(o)!
    const [ax, ay] = global(i, mine.u, mine.v)
    const [bx, by] = global(o, his.u, his.v)
    const L0 = Math.hypot(bx - ax, by - ay)
    const L = L0 - mine.r - his.r
    if (L < 1.6 || L > LINE || Math.abs(i.z + mine.z - o.z - his.z) > L * 0.75) continue
    const [cx, cy] = [(bx - ax) / L0, (by - ay) / L0]
    const a: V3 = [ax + cx * mine.r, ay + cy * mine.r, i.z + mine.z]
    const b: V3 = [bx - cx * his.r, by - cy * his.r, o.z + his.z]
    const sag = 0.05 * L + 0.16
    const at = (t: number): V3 => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t),
    ]
    // Nothing in between that is higher.
    let clear = true
    for (let t = 0.08; clear && t < 0.94; t += 0.35 / L) {
      const [x, y, z = 0] = at(t)
      const h = town.inside(x, y, 0.12, i.id)
      if ((h && h.id !== o.id && town.topOf(h, x, y) > z - 0.3) || town.land.over(x, y) > z - 0.5) clear = false
    }
    if (!clear) continue
    n++
    k.bend = null
    k.base = { x: 0, y: 0, z: 0, c: 1, s: 0 }
    const m = Math.max(4, Math.round(L / 0.32))
    const hues = [
      ['#d9523c', '#f0e6cf', '#e3a53a'],
      ['#3f8290', '#f0e6cf', '#d9523c'],
      ['#e3a53a', '#5f8f55', '#f0e6cf', '#c8553d'],
    ][Math.floor(hash(i.seed, 201) * 3)]!
    for (let e = 0; e < m; e++) {
      const [p, q] = [at(e / m), at((e + 1) / m)]
      if (e % 3 === 0) k.piece(`fl${o.id}${e / 3}`, ...p, 0.3 + e * 0.022)
      k.of(M.cloth, '#a3957d').bar(p, q, 0.011)
      if (k.coarse && e % 2) continue
      const [f, g]: [V3, V3] = [
        [p[0] + (q[0] - p[0]) * 0.1, p[1] + (q[1] - p[1]) * 0.1, p[2] + (q[2] - p[2]) * 0.1],
        [p[0] + (q[0] - p[0]) * 0.9, p[1] + (q[1] - p[1]) * 0.9, p[2] + (q[2] - p[2]) * 0.9],
      ]
      const tip: V3 = [(f[0] + g[0]) / 2, (f[1] + g[1]) / 2, (f[2] + g[2]) / 2 - 0.29]
      k.of(M.cloth, hues[e % hues.length]!).quad(tip, tip, g, f, [0.5, 1.7, 0.5, 1.7, 1, 0, 0, 0], [-cy, cx, 0])
    }
    k.mark('bond', at(0.5))
    base(k, i)
  }
}

// ------------------------------------------------------------------ along a wall
const HUNG = new Set(['hanging', 'ledge'])
const planks = (k: Mason, town: Town, i: Item) => {
  let best: { a: V3; b: V3; l: number; id: number } | null = null
  for (const o of town.near(i.x, i.y, 6, i.id)) {
    if (!HUNG.has(o.kind) || o.id > i.id || Math.cos(o.turn - i.turn) < 0.45) continue
    for (const q of [-1, 1]) {
      const [ax, ay] = global(i, q * (i.l / 2 + 0.05), -i.d / 2 - 0.27)
      const [bx, by] = global(o, -q * (o.l / 2 + 0.05), -o.d / 2 - 0.27)
      const l = Math.hypot(bx - ax, by - ay)
      if (l < 0.3 || l > 5.5 || Math.abs(o.z - i.z) > l * 0.5 || (best && best.l < l)) continue
      const [mx, my] = [(ax + bx) / 2, (ay + by) / 2]
      if (town.inside(mx, my, 0.1) || town.land.over(mx, my) > Math.min(i.z, o.z) - 0.5) continue
      best = { a: [ax, ay, i.z - 0.01], b: [bx, by, o.z - 0.01], l, id: o.id }
    }
  }
  if (!best) return
  const { a, b, l } = best
  const [cx, cy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  const sag = Math.min(0.42, 0.07 * l)
  const n = Math.max(3, Math.round(l / 0.15))
  const at = (t: number, side = 0, up = 0): V3 => [
    a[0] + (b[0] - a[0]) * t - cy * side,
    a[1] + (b[1] - a[1]) * t + cx * side,
    a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t) + up,
  ]
  k.bend = null
  k.base = { x: 0, y: 0, z: 0, c: 1, s: 0 }
  const turn = Math.atan2(cy, cx)
  for (let e = 0; e < n; e++) {
    const p = at((e + 0.5) / n)
    if (e % 3 === 0) k.piece(`rp${e / 3}`, ...p, 0.3 + e * 0.02)
    k.of(M.plank, '#9a7a54', 0.75 + 0.45 * hash(e, i.seed)).at(
      p[0],
      p[1],
      p[2] - 0.045,
      turn + (hash(e, 5) - 0.5) * 0.12,
      () => k.box(0, 0, 0, (l / n) * 0.8, 0.44, 0.035),
    )
    k.of(M.cloth, '#b79a6c')
    for (const q of [-0.21, 0.21]) {
      k.bar(
        at(e / n, q, 0.32 - 0.05 * Math.sin((e / n) * 3.14)),
        at((e + 1) / n, q, 0.32 - 0.05 * Math.sin(((e + 1) / n) * 3.14)),
        0.022,
      )
      if (e % 2 === 0 && !k.coarse) k.bar(at((e + 0.5) / n, q, -0.02), at((e + 0.5) / n, q, 0.29), 0.013)
    }
  }
  k.mark('bond', at(0.5))
  base(k, i)
}

// ------------------------------------------------------------------ a well among houses
const square = (k: Mason, town: Town, i: Item) => {
  const R = i.l / 2
  const homes = town.near(i.x, i.y, R + 3.4, i.id).filter((o) => !KINDS[o.kind]!.thin && Math.abs(o.z - i.z) < 0.8)
  if (homes.length < 2) return
  const { land } = town
  const n = 32
  const reach = Array.from({ length: n }, (_, e) => {
    const [c, s] = [Math.cos((e / n) * 6.2832), Math.sin((e / n) * 6.2832)]
    let r = R
    for (; r < R + 1.7; r += 0.12) {
      const [x, y] = [i.x + c * r, i.y + s * r]
      const h = land.at(x, y)
      if (!(Math.abs(h - i.z) < 0.5) || land.water(x, y) === land.water(x, y)) break
      const o = town.inside(x, y, 0.02, i.id)
      if (o) {
        if (!KINDS[o.kind]!.thin) r += 0.12
        break
      }
    }
    return Math.max(R, r + (hash(e, i.seed) - 0.5) * 0.1)
  })
  const at = (e: number, t: number): V3 => {
    const q = ((e % n) + n) % n
    const g = (q / n) * 6.2832
    const r = R * 0.7 * (1 - t) + ((reach[q]! * 2 + reach[(q + 1) % n]! + reach[(q + n - 1) % n]!) / 4) * t
    const [x, y] = [i.x + Math.cos(g) * r, i.y + Math.sin(g) * r]
    const h = land.at(x, y)
    return [x, y, (h > -Infinity ? Math.max(i.z - 0.6, Math.min(i.z + 0.6, h)) : i.z) + (t === 1 ? 0.012 : 0.042)]
  }
  k.bend = null
  k.base = { x: 0, y: 0, z: 0, c: 1, s: 0 }
  for (let e = 0; e < n; e++) {
    if (e % 4 === 0) k.piece(`sq${e / 4}`, i.x, i.y, i.z, 0.1 + e * 0.012)
    k.of(M.cobble, '#b3a68e')
    for (const [t0, t1] of [
      [0, 0.5],
      [0.5, 0.94],
      [0.94, 1],
    ] as const) {
      const [a, b, c, d] = [at(e, t0), at(e, t1), at(e + 1, t1), at(e + 1, t0)]
      k.quad(a, b, c, d, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], UP)
    }
  }
  // Somewhere to sit, a light, and something in a pot.
  let last = -9
  let put = 0
  const green = country(land.biome(i.x, i.y)).green
  for (let e = 0; e < n && put < 5; e++) {
    const r = reach[e]!
    if (r < R + 0.75 || e - last < 5 || (put && n - e < 3)) continue
    const g = (e / n) * 6.2832
    const [x, y] = [i.x + Math.cos(g) * (r - 0.28), i.y + Math.sin(g) * (r - 0.28)]
    if (
      town.waysNear(x, y, 1).some((w) => town.course(w.id)?.steps.some((s) => Math.hypot(s.x - x, s.y - y) < 0.7)) ||
      town.inside(x, y, 0.2, i.id)
    )
      continue
    last = e
    k.piece(`sqb${put}`, x, y, i.z, 0.5 + put * 0.08)
    const z = land.at(x, y) + 0.03
    if (put % 2 === 0) {
      bench(k, x, y, z, g - Math.PI / 2, 0.5)
      k.at(x, y, z, g - Math.PI / 2, () => k.mark('sit', [0, -0.01, SEAT], -Math.PI / 2))
    } else if (put === 1) lantern(k, x, y, z, g, 0.9)
    else pot(k, x, y, z, 1.25, hash(e, i.seed), green)
    put++
  }
  for (const g of [0.7, 2.6, 4.4])
    k.mark(
      'stand',
      [
        i.x + Math.cos(g) * (R + 0.32),
        i.y + Math.sin(g) * (R + 0.32),
        land.at(i.x + Math.cos(g) * (R + 0.32), i.y + Math.sin(g) * (R + 0.32)) + 0.04,
      ],
      g + Math.PI,
    )
  k.mark('bond', [i.x, i.y, i.z + 0.8])
  base(k, i)
}

// ------------------------------------------------------------------ a house with the rock behind it
const DUG = new Set(['house', 'inn', 'farm', 'cabin', 'brewery', 'smithy', 'bakery', 'manor'])
const cellar = (k: Mason, town: Town, i: Item) => {
  const { land } = town
  for (const side of [0, 1, 2, 3]) {
    const w = side % 2 ? i.d : i.l
    const rock = (u: number) => {
      for (let o = 0.1; o < 1.5; o += 0.08) {
        const h = land.over(...out(i, side, u, o))
        if (h > i.z + 2.6) return o
        if (!(h > i.z - 0.6 && h < i.z + 0.5)) return 9
      }
      return 9
    }
    const [a, m, b] = [rock(-w * 0.42), rock(0), rock(w * 0.42)]
    if (m > 1.45 || a > 1.6 || b > 1.6 || m < 0.12 || Math.abs(a - b) > 0.7) continue
    onSide(k, side, (side % 2 ? i.l : i.d) / 2, () => {
      const beam = BEAMS[Math.floor(hash(i.seed, 27) * BEAMS.length)]!
      const L = w - 0.1
      const [z0, z1] = [STOREY * 0.98, STOREY * 0.98 + 0.12 + m * 0.42]
      // A roof from the eaves to the rock, on posts and poles, with whatever wants to stay dry under it.
      const c = Math.hypot(m + 0.1, z1 - z0)
      k.on([0, 0.02, z0], [1, 0, 0], [0, -(m + 0.1) / c, (z1 - z0) / c], [0, (z1 - z0) / c, (m + 0.1) / c], () =>
        cover(
          k,
          `ck`,
          { ...i.look, top: i.look.top === 'copper' ? 'copper' : 'shingle' },
          [-L / 2, L / 2],
          c,
          () => -L / 2,
          () => L / 2,
          i.seed + 3,
          false,
          0.3,
        ),
      )
      const n = Math.max(2, Math.round(L / 0.85))
      for (let q = 0; q <= n; q++) {
        const u = -L / 2 + 0.06 + (q / n) * (L - 0.12)
        k.piece(`ckb${q}`, u, -m / 2, z0, 0.28 + q * 0.03)
        k.of(M.wood, beam).bar([u, 0.02, z0 - 0.05], [u, -m - 0.12, z1 - 0.05], 0.06, 0.08)
        if (m > 0.4) k.box(u, -m + 0.02, -0.1, 0.07, 0.07, z1 - 0.02, 0, true)
      }
      if (m > 0.45)
        for (const e of [-1, 1]) {
          k.piece(`ckw${e}`, e * L * 0.32, -m + 0.2, 0, 0.45)
          for (let q = 0; q < 14; q++) {
            const row = q < 6 ? 0 : q < 11 ? 1 : 2
            const p = q < 6 ? q : q < 11 ? q - 5.5 : q - 10
            k.of(M.wood, '#8a6a4a', 0.75 + 0.5 * hash(q, i.seed)).bar(
              [e * L * 0.32 + (p - 2.5) * 0.1, -m + 0.34, 0.06 + row * 0.088],
              [e * L * 0.32 + (p - 2.5) * 0.1, -m + 0.06, 0.06 + row * 0.088],
              0.088,
              0.088,
            )
          }
        }
      lampAt(k, 'ckl', -L * 0.06, 0.74, 0.12)
      // And pots along the front of it, where the roof ends.
      for (const e of [-1, 1])
        if (hash(i.seed + e, 211) < 0.7) {
          k.piece(`ckp${e}`, e * (L / 2 + 0.16), -m * 0.5, 0, 0.6)
          const [gx, gy] = out(i, side, e * (L / 2 + 0.16), m * 0.5)
          const h = land.at(gx, gy) - i.z
          if (Math.abs(h) < 0.4 && !town.inside(gx, gy, 0.05, i.id))
            pot(k, e * (L / 2 + 0.16), -m * 0.5, h, 1.1, hash(i.seed, 212 + e), [
              ...country(land.biome(i.x, i.y)).green,
              FLOWERS[1]!,
            ])
        }
      k.mark('bond', [0, -m / 2, z1])
    })
    return
  }
}

export const bonds = (k: Mason, i: Item, town: Town, bridge: ReturnType<typeof spanOf>) => {
  base(k, i)
  if (bridge?.mine) skyway(k, i, bridge)
  if (FLAGGED.has(i.kind)) flags(k, town, i)
  if (HUNG.has(i.kind)) planks(k, town, i)
  if (i.kind === 'well' || i.kind === 'monument' || i.kind === 'oak') square(k, town, i)
  if (DUG.has(i.kind)) cellar(k, town, i)
}
