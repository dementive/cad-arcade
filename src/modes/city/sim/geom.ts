/** Small geometry and random numbers shared by the simulation: seeded dice, angles, points and paths along lanes. */
import { must, or } from '../../../core/must.ts'
import type { Path, Pt } from '../streets/streetmap.ts'

/** Dice that always fall the same way for the same seed. */
export class Dice {
  s: number
  constructor(seed: number) {
    this.s = or(seed >>> 0, 1)
  }
  next() {
    this.s = (this.s + 0x6d2b79f5) | 0
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next()
  }
  int(a: number, b: number) {
    return a + Math.floor(this.next() * (b - a + 1))
  }
  chance(p: number) {
    return this.next() < p
  }
  pick<T>(l: ReadonlyArray<T>): T {
    return l[Math.floor(this.next() * l.length)]!
  }
  /** Bell-shaped, about -1 to 1. */
  bell() {
    return (this.next() + this.next() + this.next() - 1.5) / 1.5
  }
}
/** 0 to 1 out of two whole numbers, always the same. */
export const hash = (a: number, b = 0) => {
  let t = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35)
  t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d)
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39)
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296
}
export const TAU = Math.PI * 2
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export const pathOf = (pts: Array<Pt>): Path => {
  const at = [0]
  for (let i = 1; i < pts.length; i++) {
    at.push(
      at[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]),
    )
  }
  return { pts, at, length: at[at.length - 1]! }
}

export interface Point {
  x: number
  y: number
  z: number
  dx: number
  dy: number
}
export const point = (): Point => ({ x: 0, y: 0, z: 0, dx: 1, dy: 0 })

/** A path cut into equal steps, so that finding a place on it costs nothing. */
export class Track {
  n: number
  ds: number
  length: number
  p: Float32Array
  constructor(path: Path) {
    const { pts, length } = path
    this.length = length
    const n = (this.n = Math.max(1, Math.ceil(length / 0.08)))
    this.ds = or(length / n, 1e-6)
    this.p = new Float32Array((n + 1) * 3)
    let k = 0
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * length
      while (k < pts.length - 2 && path.at[k + 1]! < s) {
        k++
      }
      const [a, b] = [pts[k]!, pts[Math.min(k + 1, pts.length - 1)]!]
      const t = clamp(
        (s - path.at[k]!) / (path.at[k + 1]! - path.at[k]! !== 0 ? path.at[k + 1]! - path.at[k]! : 1),
        0,
        1,
      )
      for (let q = 0; q < 3; q++) {
        this.p[i * 3 + q] = a[q]! + (b[q]! - a[q]!) * t
      }
    }
  }
  /** Where, and which way along. Straight on past either end. */
  at(s: number, o: Point) {
    const { p, n, ds } = this
    const f = s / ds
    let i = Math.floor(f)
    if (i < 0) {
      i = 0
    }
    if (i > n - 1) {
      i = n - 1
    }
    const t = f - i
    const a = i * 3
    const [ex, ey] = [p[a + 3]! - p[a]!, p[a + 4]! - p[a + 1]!]
    o.x = p[a]! + ex * t
    o.y = p[a + 1]! + ey * t
    o.z = p[a + 2]! + (p[a + 5]! - p[a + 2]!) * clamp(t, 0, 1)
    // The way is measured over a little more than one step, so it turns smoothly.
    const [b, c] = [Math.max(0, i - 1) * 3, Math.min(n, i + 2) * 3]
    const [dx, dy] = [p[c]! - p[b]!, p[c + 1]! - p[b + 1]!]
    const l = Math.hypot(dx, dy)
    if (l > 1e-6) {
      o.dx = dx / l
      o.dy = dy / l
    }
    return o
  }
  /** The nearest place on it: distance along, and how far off. */
  nearest(x: number, y: number, z?: number) {
    let best = Infinity
    let s = 0
    const { p, n, ds } = this
    for (let i = 0; i <= n; i++) {
      const [dx, dy, dz] = [p[i * 3]! - x, p[i * 3 + 1]! - y, z === undefined ? 0 : (p[i * 3 + 2]! - z) * 2]
      const d = dx * dx + dy * dy + dz * dz
      if (d < best) {
        best = d
        s = i * ds
      }
    }
    return { s, d: Math.sqrt(best) }
  }
}

/** Do two boxes lying on the ground overlap? Centre, heading, half length, half width. */
export const overlaps = (
  ax: number,
  ay: number,
  ah: number,
  al: number,
  aw: number,
  bx: number,
  by: number,
  bh: number,
  bl: number,
  bw: number,
) => {
  const [dx, dy] = [bx - ax, by - ay]
  if (dx * dx + dy * dy > (al + bl + aw + bw) ** 2) {
    return 0
  }
  const [ac, as, bc, bs] = [Math.cos(ah), Math.sin(ah), Math.cos(bh), Math.sin(bh)]
  const c = Math.abs(ac * bc + as * bs)
  const s = Math.abs(ac * bs - as * bc)
  let deep = Infinity
  for (const [ux, uy, r] of [
    [ac, as, al + bl * c + bw * s],
    [-as, ac, aw + bl * s + bw * c],
    [bc, bs, bl + al * c + aw * s],
    [-bs, bc, bw + al * s + aw * c],
  ] as const) {
    const gap = r - Math.abs(dx * ux + dy * uy)
    if (gap <= 0) {
      return 0
    }
    if (gap < deep) {
      deep = gap
    }
  }
  return deep
}

export const inside = (x: number, y: number, poly: ReadonlyArray<readonly [number, number]>) => {
  let on = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]!
    const [bx, by] = poly[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      on = !on
    }
  }
  return on
}

/** The smallest first. */
export class Heap {
  k: Array<number> = []
  v: Array<number> = []
  push(key: number, value: number) {
    const { k, v } = this
    let i = k.length
    k.push(key)
    v.push(value)
    while (i !== 0) {
      const p = (i - 1) >> 1
      if (k[p]! <= key) {
        break
      }
      k[i] = k[p]!
      v[i] = v[p]!
      i = p
    }
    k[i] = key
    v[i] = value
  }
  key = 0
  pop(): number {
    const { k, v } = this
    if (k.length === 0) {
      return -1
    }
    this.key = k[0]!
    const top = v[0]!
    const key = must(k.pop())
    const value = must(v.pop())
    const n = k.length
    if (n !== 0) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= n) {
          break
        }
        if (c + 1 < n && k[c + 1]! < k[c]!) {
          c++
        }
        if (k[c]! >= key) {
          break
        }
        k[i] = k[c]!
        v[i] = v[c]!
        i = c
      }
      k[i] = key
      v[i] = value
    }
    return top
  }
}
