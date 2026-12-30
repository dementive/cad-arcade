import { or } from '../../../core/must'
import type { Rng } from '../streets/grid'

/*
 * What a plant is built of, whatever it is: tubes for wood, and flat pieces with leaves drawn on them. Everything is a square of four corners, because the graphics chip fetches
 * them by number (see forest.ts), sixty-four numbers to a square: for each corner the middle it belongs to and how easily that sways, the way from there to the corner and a
 * dice, the normal and how much sky gets in, and the place on the picture and when it is left out from afar.
 */

export type V = [number, number, number]
export const FLOATS = 64
export const TAU = Math.PI * 2

export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const len = (a: V) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V): V => {
  const l = or(len(a), 1)
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const mix = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Some direction across `d`. */
export const aside = (d: V): V => unit(cross(Math.abs(d[2]) > 0.92 ? [1, 0, 0] : [0, 0, 1], d))
export const about = (a: number, up = 0): V => [Math.cos(a) * Math.cos(up), Math.sin(a) * Math.cos(up), Math.sin(up)]

/** A place on the picture of leaves: left, bottom, width, height, from 0 to 1. */
export type Cell = [number, number, number, number]

export interface Leaf {
  /** Where the bough it belongs to has its middle: it is lit as part of that. */
  of?: V | undefined
  flex?: number | undefined
  /** Between the first color of the plant and the second. */
  hue?: number | undefined
  /** Not lit like the crown but the way it lies. */
  flat?: number | undefined
  ao?: number | undefined
  /** How much darker it is at its foot, where the others stand round it. */
  foot?: number | undefined
  /** Always drawn, however far off. */
  keep?: boolean | undefined
  /** Also seen from its edge, where a twig among others would be left out. */
  whole?: boolean | undefined
}

export class Sprout {
  wood: Array<Array<number>> = []
  /** How thick each piece of wood is: from afar the thin ones go first. */
  thick: Array<number> = []
  leaves: Array<Array<number>> = []
  private readonly fixed: Array<boolean> = []
  private readonly at: Array<V> = []
  private readonly bough: Array<V> = []
  private readonly flat: Array<number> = []
  private readonly area: Array<number> = []
  private readonly set: Array<boolean> = []
  private readonly foot: Array<number> = []
  readonly rng: Rng
  constructor(rng: Rng) {
    this.rng = rng
  }

  /** Wood along a path. `bark` is the layer of its picture, `tile` how long one picture of bark is. */
  tube(
    path: Array<V>,
    r: (t: number) => number,
    sides: number,
    bark: number,
    o: {
      flex?: [number, number] | undefined
      tile?: number | undefined
      round?: number | undefined
      flare?: ((a: number, t: number) => number) | undefined
      ao?: number | undefined
    } = {},
  ) {
    const n = path.length - 1
    const [f0, f1] = o.flex ?? [0, 0]
    const phase = this.rng.next()
    const tile = o.tile ?? 0.22
    const wide = Math.max(1, Math.round((r(0) * TAU) / tile))
    let u = aside(unit(sub(path[1]!, path[0]!)))
    let v = 0
    let was: { p: V; rad: Array<number>; dir: Array<V>; v: number; t: number } | null = null
    for (let i = 0; i <= n; i++) {
      const d = unit(sub(path[Math.min(n, i + 1)]!, path[Math.max(0, i - 1)]!))
      u = unit(sub(u, mul(d, dot(u, d))))
      const w = cross(d, u)
      const t = i / n
      if (i !== 0) {
        v += len(sub(path[i]!, path[i - 1]!)) / tile
      }
      const dir: Array<V> = []
      const rad: Array<number> = []
      for (let k = 0; k <= sides; k++) {
        const a = ((k % sides) / sides) * TAU
        dir.push(add(mul(u, Math.cos(a)), w, Math.sin(a)))
        rad.push(r(t) * (o.flare ? o.flare(a, t) : 1))
      }
      const now = { p: path[i]!, rad, dir, v, t }
      if (was) {
        for (let k = 0; k < sides; k++) {
          const q: Array<number> = []
          for (const [e, s] of [
            [was, k],
            [was, k + 1],
            [now, k],
            [now, k + 1],
          ] satisfies Array<[typeof now, number]>) {
            const x = mul(e.dir[s]!, e.rad[s]!)
            q.push(...e.p, f0 + (f1 - f0) * e.t, ...x, phase, ...e.dir[s]!, o.ao ?? 1, (s / sides) * wide, e.v, bark, 0)
          }
          this.wood.push(q)
          this.thick.push((was.rad[k]! + now.rad[k]!) / 2)
        }
      }
      was = now
    }
    return this
  }

  /** One flat piece: `at` is the foot of its twig, `up` where that goes and how far, `side` half its width. */
  card(at: V, up: V, side: V, cell: Cell, o: Leaf = {}) {
    const mid = add(at, up, 0.5)
    const n = unit(cross(side, up))
    const [phase, hue] = [(o.whole ? 2 : 0) + this.rng.next(), Math.min(0.999, Math.max(0, o.hue ?? 0))]
    const q: Array<number> = []
    for (const [a, b] of [
      [-1, -0.5],
      [1, -0.5],
      [-1, 0.5],
      [1, 0.5],
    ] as const) {
      q.push(
        ...mid,
        o.flex ?? 0.6,
        side[0] * a + up[0] * b,
        side[1] * a + up[1] * b,
        side[2] * a + up[2] * b,
        phase,
        ...n,
        o.ao ?? -1,
        cell[0] + cell[2] * (a * 0.5 + 0.5),
        cell[1] + cell[3] * (b + 0.5),
        -1 - hue,
        0,
      )
    }
    this.push(q, mid, o, 2 * len(up) * len(side))
    return this
  }

  /** A long leaf that bends: `half` its width on both sides of the path, folded along the middle by `fold`. `up` is the side that looks at the sky. */
  strip(
    path: Array<V>,
    half: (t: number) => number,
    up: V,
    cell: Cell,
    o: Leaf & { fold?: number | undefined; flexes?: [number, number] | undefined; one?: boolean | undefined } = {},
  ) {
    const n = path.length - 1
    const [f0, f1] = o.flexes ?? [o.flex ?? 0.2, o.flex ?? 0.8]
    const [phase, hue] = [2 + this.rng.next(), Math.min(0.999, Math.max(0, o.hue ?? 0))]
    const fold = o.fold ?? 0
    const rows = path.map((p, i) => {
      const d = unit(sub(path[Math.min(n, i + 1)]!, path[Math.max(0, i - 1)]!))
      const s = unit(cross(d, up))
      const nn = unit(cross(s, d))
      return { p, s, nn, w: half(i / n), t: i / n }
    })
    for (let i = 0; i < n; i++) {
      for (const e of o.one ? [0] : [-1, 1]) {
        const q: Array<number> = []
        const [a, b] = [rows[i]!, rows[i + 1]!]
        const mid = mix(a.p, b.p, 0.5)
        for (const [w, k] of [
          [a, 0],
          [a, 1],
          [b, 0],
          [b, 1],
        ] satisfies Array<[typeof a, number]>) {
          const x = o.one ? k * 2 - 1 : e < 0 ? k - 1 : k
          const c = add(add(w.p, w.s, x * w.w * Math.cos(fold)), w.nn, Math.abs(x) * w.w * Math.sin(fold))
          const nor = unit(add(w.nn, w.s, -x * Math.sin(fold)))
          // Its own middle stays where it is: a long leaf never comes apart.
          q.push(
            ...w.p,
            f0 + (f1 - f0) * w.t,
            ...sub(c, w.p),
            phase,
            ...nor,
            o.ao ?? -1,
            cell[0] + cell[2] * (x * 0.5 + 0.5),
            cell[1] + cell[3] * w.t,
            -1 - hue,
            0,
          )
        }
        this.push(q, mid, { flat: 0.75, keep: true, ...o }, (a.w + b.w) * len(sub(b.p, a.p)) * (o.one ? 1 : 0.5))
      }
    }
    return this
  }
  private push(q: Array<number>, mid: V, o: Leaf, area: number) {
    this.leaves.push(q)
    this.at.push(mid)
    this.bough.push(o.of ?? mid)
    this.flat.push(o.flat ?? 0)
    this.area.push(area)
    this.set.push(o.ao !== undefined)
    this.foot.push(o.foot ?? 1)
    this.fixed.push(!!o.keep)
  }

  /**
   * Everything stands: now light it. A crown is lit as one round thing made of round boughs, darker where there are leaves between it and the sky.
   * `dense`: how quickly it gets dark inside.
   */
  finish(
    o: {
      dense?: number | undefined
      round?: number | undefined
      low?: number | undefined
      /** Exactly fills a box one high and this wide. */ box?: number | undefined
    } = {},
  ): Plant {
    const { leaves, at } = this
    const lo: V = [Infinity, Infinity, Infinity]
    const hi: V = [-Infinity, -Infinity, -Infinity]
    for (const p of at) {
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, p[k]!)
        hi[k] = Math.max(hi[k]!, p[k]!)
      }
    }
    const c = mix(lo, hi, 0.5)
    if (o.low !== undefined) {
      c[2] = lo[2] + (hi[2] - lo[2]) * o.low
    }
    const half = lo.map((v, k) => Math.max(1e-3, (hi[k]! - v) / 2))
    // How many leaves there are in every little box.
    const N = 12
    const cube = new Float32Array(N * N * N)
    const cell = (p: V, k: number) => Math.min(N - 1, Math.max(0, Math.floor(((p[k]! - lo[k]!) / (half[k]! * 2)) * N)))
    const size = Math.cbrt(half[0]! * half[1]! * half[2]! * 8) / N
    at.forEach((p, i) => {
      cube[cell(p, 0) + N * (cell(p, 1) + N * cell(p, 2))]! += this.area[i]! / (size * size)
    })
    const through = (p: V, d: V) => {
      let sum = 0
      for (let i = 1; i < 9; i++) {
        const q = add(p, [d[0] * half[0]! * 2, d[1] * half[1]! * 2, d[2] * half[2]! * 2], (i * 1.1) / N)
        if (q.some((v, k) => v < lo[k]! || v > hi[k]!)) {
          break
        }
        sum += cube[cell(q, 0) + N * (cell(q, 1) + N * cell(q, 2))]!
      }
      return Math.exp(-sum * (o.dense ?? 0.5))
    }
    const order = leaves.map((_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1))
      ;[order[i], order[j]] = [order[j]!, order[i]!]
    }
    order.sort((a, b) => Number(this.fixed[b]) - Number(this.fixed[a]))
    leaves.forEach((q, i) => {
      const p = at[i]!
      const out = unit([(p[0] - c[0]) / half[0]!, (p[1] - c[1]) / half[1]!, (p[2] - c[2]) / half[2]! + 0.15])
      const own = sub(p, this.bough[i]!)
      const bough = len(own) > 1e-4 ? unit(own) : out
      const round = o.round ?? 0.5
      if (!this.set[i]) {
        const ao = 0.24 + 0.76 * (0.55 * through(p, [0, 0, 1]) + 0.45 * through(p, out))
        for (let k = 0; k < 4; k++) {
          q[k * 16 + 11] = ao
        }
      }
      if (this.foot[i]! < 1) {
        for (let k = 0; k < 2; k++) {
          q[k * 16 + 11]! *= this.foot[i]!
        }
      }
      const flat = this.flat[i]!
      for (let k = 0; k < 4; k++) {
        const e = k * 16
        const n: V = [q[e + 8]!, q[e + 9]!, q[e + 10]!]
        const lit = unit(
          add(
            add(mul(out, round), bough, 1 - round),
            [q[e + 4]!, q[e + 5]!, q[e + 6]!],
            (1.6 * round) / Math.max(half[0]!, half[2]!),
          ),
        )
        const s = dot(n, lit) < 0 ? -1 : 1
        const w = unit(add(mul(lit, 1 - flat), n, (flat + 0.12) * s))
        q[e + 8] = w[0]
        q[e + 9] = w[1]
        q[e + 10] = w[2]
      }
    })
    const wood = this.wood.map((_, i) => i).sort((a, b) => this.thick[b]! - this.thick[a]!)
    const out = new Float32Array((wood.length + order.length) * FLOATS)
    wood.forEach((i, j) => out.set(this.wood[i]!, j * FLOATS))
    order.forEach((i, j) => {
      const rank = this.fixed[i] ? 0 : j / order.length
      const q = leaves[i]!
      for (let k = 0; k < 4; k++) {
        q[k * 16 + 15] = rank
      }
      out.set(q, (wood.length + j) * FLOATS)
    })
    // Its box, over every corner.
    const [a, b]: [V, V] = [
      [Infinity, Infinity, Infinity],
      [-Infinity, -Infinity, -Infinity],
    ]
    for (let i = 0; i < out.length; i += 16) {
      for (let k = 0; k < 3; k++) {
        const v = out[i + k]! + out[i + 4 + k]!
        if (v < a[k]!) {
          a[k] = v
        }
        if (v > b[k]!) {
          b[k] = v
        }
      }
    }
    const box = o.box ?? 0
    if (box !== 0) {
      const c = mix(a, b, 0.5)
      const [w, h] = [Math.max(b[0] - a[0], b[1] - a[1]) / box, b[2] - a[2]]
      for (let i = 0; i < out.length; i += 16) {
        for (const [k, d] of [
          [0, w],
          [1, w],
          [2, h],
        ] as const) {
          out[i + k] = (out[i + k]! - (k < 2 ? c[k] : a[2])) / d
          out[i + 4 + k]! /= d
        }
      }
      const at = (p: V): V => [(p[0] - c[0]) / w, (p[1] - c[1]) / w, (p[2] - a[2]) / h]
      const [p, q] = [at(a), at(b)]
      for (let k = 0; k < 3; k++) {
        a[k] = p[k]!
        b[k] = q[k]!
      }
    }
    const mid = mix(a, b, 0.5)
    let wide = 0
    for (let i = 0; i < out.length; i += 16) {
      wide = Math.max(wide, Math.hypot(out[i]! + out[i + 4]! - mid[0], out[i + 1]! + out[i + 5]! - mid[1]))
    }
    return {
      data: out,
      wood: wood.length,
      leaves: order.length,
      thick: wood.map((i) => this.thick[i]!),
      mid,
      wide,
      half: (b[2] - a[2]) / 2,
      thin: this.fixed.every((v) => !v),
    }
  }
}

/** A plant that is ready to be drawn: its squares, wood first and from thick to thin, then leaves in the order they are kept. */
export interface Plant {
  data: Float32Array
  wood: number
  leaves: number
  thick: Array<number>
  mid: V
  wide: number
  half: number
  /** Whether leaves may be left out from afar. */
  thin: boolean
}
