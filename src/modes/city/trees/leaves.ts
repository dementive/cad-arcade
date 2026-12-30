import { keysOf, must } from '../../../core/must'
import { Rng } from '../streets/grid'
import type { Cell } from './sprout'

/*
 * The picture of leaves. Every cell is a twig as it grows: its foot in the middle of the lower edge, leaves on both sides, the ones behind darker than the ones in front.
 * Drawn twice with one pen. Color: how bright (red), how much of the plant's second color (green), how much of it is wood (blue). Lie: which way it faces (red, green)
 * and how much light comes through (blue).
 */

const TAU = Math.PI * 2
const SIDE = 256
const COLS = 8

type Half = (t: number) => number
/** Half the width of a leaf along its length, as a share of the length. */
const oval =
  (w: number, at = 0.45): Half =>
  (t) =>
    w * Math.sin(Math.PI * t ** (Math.log(0.5) / Math.log(at))) ** 0.8
const oakish: Half = (t) =>
  (0.1 + 0.24 * Math.sin(Math.PI * t ** 0.7)) *
  (0.74 + 0.26 * Math.sin(t * 24 + 0.6)) *
  Math.min(1, (1 - t) * 9 + 0.35) *
  Math.min(1, t * 7)
const serrate = (w: number, at: number, n = 9): Half => {
  const o = oval(w, at)
  return (t) => o(t) * (0.9 + 0.13 * ((t * n) % 1))
}

class Pen {
  readonly a: OffscreenCanvasRenderingContext2D
  readonly n: OffscreenCanvasRenderingContext2D
  readonly rng: Rng
  readonly asp: number
  constructor(a: OffscreenCanvasRenderingContext2D, n: OffscreenCanvasRenderingContext2D, rng: Rng, asp: number) {
    this.a = a
    this.n = n
    this.rng = rng
    this.asp = asp
  }
  private both(
    path: (c: OffscreenCanvasRenderingContext2D) => void,
    color: string | ((c: OffscreenCanvasRenderingContext2D) => CanvasGradient),
    lie: string,
    line = 0,
  ) {
    for (const [c, s] of [
      [this.a, color],
      [this.n, lie],
    ] as const) {
      c.beginPath()
      path(c)
      const style = typeof s === 'string' ? s : s(c)
      if (line !== 0) {
        c.lineWidth = line
        c.strokeStyle = style
        c.stroke()
      } else {
        c.fillStyle = style
        c.fill()
      }
    }
  }
  static rgb(l: number, second: number, wood: number) {
    const b = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255)
    return `rgb(${b(l)},${b(second)},${b(wood)})`
  }
  static lie(x: number, y: number, thin: number) {
    return Pen.rgb(x * 0.5 + 0.5, y * 0.5 + 0.5, thin)
  }
  /** A twig in one curve. */
  twig(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w: number,
    o: {
      bow?: number | undefined
      lum?: number | undefined
      wood?: number | undefined
      second?: number | undefined
      thin?: number | undefined
    } = {},
  ) {
    const [mx, my] = [(x0 + x1) / 2 - (y1 - y0) * (o.bow ?? 0), (y0 + y1) / 2 + (x1 - x0) * (o.bow ?? 0)]
    const l = o.lum ?? 0.62
    this.both(
      (c) => {
        c.moveTo(x0, y0)
        c.quadraticCurveTo(mx, my, x1, y1)
      },
      Pen.rgb(l, o.second ?? 0, o.wood ?? 1),
      Pen.lie(0, 0, o.thin ?? 0.05),
      w,
    )
    this.both(
      (c) => {
        c.moveTo(x0 - w * 0.2, y0)
        c.quadraticCurveTo(mx - w * 0.2, my, x1, y1)
      },
      Pen.rgb(l * 1.4, o.second ?? 0, o.wood ?? 1),
      Pen.lie(-0.4, 0.2, o.thin ?? 0.05),
      w * 0.4,
    )
  }
  /** One leaf from its foot, pointing along `a`: two halves that lie differently, and a rib. */
  leaf(
    x: number,
    y: number,
    a: number,
    l: number,
    half: Half,
    o: {
      lum?: number | undefined
      second?: number | undefined
      tilt?: number | undefined
      steps?: number | undefined
      rib?: number | undefined
      bend?: number | undefined
      thin?: number | undefined
      wood?: number | undefined
    } = {},
  ) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const n = o.steps ?? 12
    const bend = o.bend ?? 0
    const at = (t: number, w: number): [number, number] => {
      const [u, v] = [t * l, w * l + bend * t * t * l]
      return [x + c * u - s * v, y + s * u + c * v]
    }
    const tilt = o.tilt ?? this.rng.range(-0.45, 0.45)
    const lum = o.lum ?? 0.8
    for (const e of [-1, 1]) {
      const path = (g: OffscreenCanvasRenderingContext2D) => {
        g.moveTo(...at(0, 0))
        for (let i = 1; i <= n; i++) {
          g.lineTo(...at(i / n, e * half(i / n)))
        }
        g.lineTo(...at(1, 0))
        for (let i = n - 1; i >= 0; i--) {
          g.lineTo(...at(i / n, -e * 0.004))
        }
      }
      const k = e * 0.42 + tilt
      this.both(
        path,
        (g) => {
          const q = g.createLinearGradient(...at(0, 0), ...at(1, 0))
          q.addColorStop(0, Pen.rgb(lum * (e < 0 ? 0.72 : 0.84), o.second ?? 0, o.wood ?? 0))
          q.addColorStop(0.45, Pen.rgb(lum * (e < 0 ? 0.92 : 1.08), o.second ?? 0, o.wood ?? 0))
          q.addColorStop(1, Pen.rgb(lum * (e < 0 ? 0.98 : 1.16), o.second ?? 0, 0))
          return q
        },
        Pen.lie(-s * k + c * 0.12, c * k + s * 0.12, o.thin ?? 0.9),
      )
    }
    if (o.rib !== 0) {
      const w = o.rib ?? 0.022
      this.both(
        (g) => {
          g.moveTo(...at(0, 0))
          g.lineTo(...at(0.5, 0))
          g.lineTo(...at(0.94, 0))
        },
        Pen.rgb(lum * 1.22, o.second ?? 0, 0),
        Pen.lie(0, 0, 0.45),
        w * l,
      )
      for (let i = 1; i < 5; i++) {
        for (const e of [-1, 1]) {
          const t = i / 5.6
          const h = half(Math.min(1, t + 0.16)) * 0.84
          this.both(
            (g) => {
              g.moveTo(...at(t, 0))
              g.lineTo(...at(Math.min(0.97, t + h * 0.9), e * h))
            },
            Pen.rgb(lum * 1.1, o.second ?? 0, 0),
            Pen.lie(0, 0, 0.6),
            w * l * 0.4,
          )
        }
      }
    }
  }
  /** An outline of points from the foot, for leaves with fingers. */
  shape(
    x: number,
    y: number,
    a: number,
    l: number,
    pts: ReadonlyArray<readonly [number, number]>,
    o: { lum?: number; second?: number; tilt?: number; veins?: ReadonlyArray<readonly [number, number]> } = {},
  ) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const at = (u: number, v: number): [number, number] => [x + (c * u - s * v) * l, y + (s * u + c * v) * l]
    const lum = o.lum ?? 0.8
    const tilt = o.tilt ?? this.rng.range(-0.4, 0.4)
    for (const e of [-1, 1]) {
      const k = e * 0.36 + tilt
      this.both(
        (g) => {
          pts.forEach(([u, v], i) => (i !== 0 ? g.lineTo(...at(u, v * e)) : g.moveTo(...at(u, v * e))))
          g.closePath()
        },
        (g) => {
          const q = g.createRadialGradient(...at(0.25, 0), 0, ...at(0.25, 0), l * 0.8)
          q.addColorStop(0, Pen.rgb(lum * (e < 0 ? 0.78 : 0.94), o.second ?? 0, 0))
          q.addColorStop(1, Pen.rgb(lum * (e < 0 ? 0.98 : 1.18), o.second ?? 0, 0))
          return q
        },
        Pen.lie(-s * k + c * 0.12, c * k + s * 0.12, 0.9),
      )
    }
    for (const [u, v] of o.veins ?? []) {
      this.both(
        (g) => {
          g.moveTo(...at(0.1, 0))
          g.lineTo(...at(u, v))
        },
        Pen.rgb(lum * 1.2, o.second ?? 0, 0),
        Pen.lie(0, 0, 0.5),
        0.022 * l,
      )
    }
  }
  /** A flower of `n` petals, seen from the front or a little from the side. */
  flower(
    x: number,
    y: number,
    r: number,
    n: number,
    o: {
      squash?: number
      a?: number
      lum?: number
      heart?: number
      notch?: boolean
      second?: number
      wide?: number
    } = {},
  ) {
    const [q, a0, lum] = [o.squash ?? 1, o.a ?? this.rng.range(0, 6), o.lum ?? 0.9]
    const lean = this.rng.range(0, 6)
    const [lc, ls] = [Math.cos(lean), Math.sin(lean)]
    const put = (u: number, v: number): [number, number] => {
      const [p, w] = [u * lc + v * ls, (-u * ls + v * lc) * q]
      return [x + p * lc - w * ls, y + p * ls + w * lc]
    }
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU
      const w = (o.wide ?? 1) * 0.9 * Math.tan(Math.PI / n)
      const l = lum * this.rng.range(0.88, 1.06)
      const at = (t: number, e: number) =>
        put((Math.cos(a) * t - Math.sin(a) * e) * r, (Math.sin(a) * t + Math.cos(a) * e) * r)
      this.both(
        (g) => {
          g.moveTo(...at(0.06, 0))
          g.quadraticCurveTo(...at(0.42, w * 1.15), ...at(0.86, w * 0.7))
          g.quadraticCurveTo(...at(1.06, w * 0.4), ...at(o.notch ? 0.9 : 1.04, 0))
          g.quadraticCurveTo(...at(1.06, -w * 0.4), ...at(0.86, -w * 0.7))
          g.quadraticCurveTo(...at(0.42, -w * 1.15), ...at(0.06, 0))
        },
        (g) => {
          const c = g.createRadialGradient(x, y, 0, x, y, r)
          c.addColorStop(0, Pen.rgb(l * 0.66, o.second ?? 1, 0))
          c.addColorStop(0.5, Pen.rgb(l * 0.95, o.second ?? 1, 0))
          c.addColorStop(1, Pen.rgb(l * 1.06, o.second ?? 1, 0))
          return c
        },
        Pen.lie(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.95),
      )
    }
    this.dab(x, y, r * (o.heart ?? 0.16), 0.6, 0.8, (o.heart ?? 0) > 0.2 ? 1 : 0.15)
  }
  dab(x: number, y: number, r: number, lum: number, second: number, wood = 0, thin = 0.4) {
    this.both(
      (g) => g.arc(x, y, r, 0, TAU),
      (g) => {
        const c = g.createRadialGradient(x - r * 0.3, y + r * 0.3, 0, x, y, r)
        c.addColorStop(0, Pen.rgb(lum * 1.3, second, wood))
        c.addColorStop(1, Pen.rgb(lum * 0.7, second, wood))
        return c
      },
      Pen.lie(0, 0.1, thin),
    )
  }
  /** Short stiff needles on both sides of a twig, combed forward. */
  needles(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    l: number,
    o: { step?: number; lum?: number; open?: number; w?: number; tip?: number; second?: number } = {},
  ) {
    const [dx, dy] = [x1 - x0, y1 - y0]
    const long = Math.hypot(dx, dy)
    const a = Math.atan2(dy, dx)
    const n = Math.max(3, Math.round(long / (o.step ?? 0.022)))
    const lum = o.lum ?? 0.7
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i <= n; i++) {
        const t = i / n
        for (const e of [-1, 1]) {
          const b = a + e * (o.open ?? 0.85) * (1 - 0.55 * t) * this.rng.range(0.7, 1.15) * (pass !== 0 ? 0.55 : 1)
          const q = l * this.rng.range(0.75, 1.1) * (1 - (o.tip ?? 0.35) * t)
          const [x, y] = [x0 + dx * t, y0 + dy * t]
          const li = lum * (pass !== 0 ? 1.16 : 0.72) * this.rng.range(0.82, 1.15) * (0.86 + 0.24 * t)
          this.both(
            (g) => {
              g.moveTo(x, y)
              g.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q)
            },
            Pen.rgb(li, (o.second ?? 0) * t, 0),
            Pen.lie(Math.cos(b) * 0.3 - Math.sin(a) * e * 0.4, Math.sin(b) * 0.3 + Math.cos(a) * e * 0.4, 0.45),
            o.w ?? 0.02,
          )
        }
      }
    }
  }
}

const MAPLE: Array<[number, number]> = [
  [0, 0],
  [-0.08, 0.1],
  [-0.12, 0.34],
  [0.02, 0.3],
  [0.1, 0.5],
  [0.22, 0.52],
  [0.24, 0.42],
  [0.4, 0.62],
  [0.5, 0.6],
  [0.46, 0.4],
  [0.5, 0.2],
  [0.62, 0.32],
  [0.72, 0.26],
  [0.7, 0.16],
  [1, 0],
]
const HANDS: Array<[number, number]> = (() => {
  const out: Array<[number, number]> = [[0, 0]]
  for (const [a, l] of [
    [2.3, 0.5],
    [1.55, 0.78],
    [0.78, 0.95],
    [0, 1],
  ] as const) {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const w = 0.09
    if (a > 0) {
      out.push(
        [c * l * 0.45 - s * w * 1.2, s * l * 0.45 + c * w * 1.2],
        [c * l, s * l],
        [c * l * 0.45 + s * w, s * l * 0.45 - c * w],
        [Math.cos(a - 0.39) * 0.18, Math.sin(a - 0.39) * 0.18],
      )
    } else {
      out.push([0.5, w * 1.2], [1, 0])
    }
  }
  return out
})()
const FAN: Array<[number, number]> = [
  [0, 0],
  [0.4, 0.08],
  [0.66, 0.42],
  [0.8, 0.44],
  [0.93, 0.26],
  [0.96, 0.05],
  [0.84, 0],
]

type Draw = (p: Pen) => void
/** Leaves one by one along a twig that forks, from the back to the front, with air in between. */
const spray = (
  p: Pen,
  o: {
    n: number
    l: number
    one: (x: number, y: number, a: number, l: number, lum: number) => void
    spread?: number
    top?: number
    w?: number
    droop?: number
    twig?: number
  },
) => {
  const { rng } = p
  const top = o.top ?? 0.5
  const w = o.w ?? 0.036
  const forks: Array<[number, number, number, number]> = [[0, -1, 0.04, top]]
  for (const [i, t] of [0.12, 0.27, 0.42, 0.57, 0.72, 0.86].entries()) {
    const e = i % 2 !== 0 ? 1 : -1
    const y = -1 + (top + 1) * t
    const [x1, y1] = [e * rng.range(0.56, 0.74) * (1.12 - t * 0.55), y + rng.range(0.2, 0.42)]
    forks.push([0.02, y, x1, y1])
    if (t < 0.7) {
      forks.push([x1 * 0.45, y + (y1 - y) * 0.45, x1 * 0.62, y + (y1 - y) + rng.range(0.14, 0.26)])
    }
  }
  for (const [i, [x0, y0, x1, y1]] of forks.entries()) {
    p.twig(x0, y0, x1, y1, i !== 0 ? w * 0.55 : w, { bow: rng.range(-0.08, 0.08), lum: o.twig })
  }
  const all: Array<[number, number, number, number]> = []
  for (let i = 0; i < o.n; i++) {
    const f = forks[i % forks.length]!
    // At the tip, then back along the twig, left and right in turn.
    const k = Math.floor(i / forks.length)
    const t = k !== 0 ? 1 - k * (0.8 / Math.ceil(o.n / forks.length)) + rng.range(-0.06, 0.06) : 1
    const a =
      Math.atan2(f[3] - f[1], f[2] - f[0]) +
      (k !== 0 ? ((k + i) % 2 !== 0 ? 1 : -1) * rng.range(0.55, 1.15) * (o.spread ?? 1) : rng.range(-0.25, 0.25)) -
      (o.droop ?? 0) * rng.next()
    all.push([f[0] + (f[2] - f[0]) * t, f[1] + (f[3] - f[1]) * t, a, o.l * rng.range(0.74, 1.14)])
  }
  all.sort(() => rng.next() - 0.5)
  all.forEach(([x, y, a, l], i) => {
    // None of them reaches over the edge of its cell.
    const m = p.asp * 0.97
    for (let k = 0; k < 6 && (Math.abs(x + Math.cos(a) * l) > m || Math.abs(y + Math.sin(a) * l) > 0.97); k++) {
      l *= 0.86
    }
    o.one(x, y, a, l, 0.56 + 0.3 * (i / all.length) + rng.range(-0.12, 0.14))
  })
}
const leafy =
  (
    half: Half,
    n: number,
    l: number,
    o: { steps?: number; spread?: number; droop?: number; twig?: number } = {},
  ): Draw =>
  (p) =>
    spray(p, {
      n,
      l,
      ...o,
      one: (x, y, a, q, lum) => p.leaf(x, y, a, q, half, { lum, steps: o.steps, bend: p.rng.range(-0.16, 0.16) }),
    })

/** Leaflets on both sides of a long rib: fronds, ferns, rowan. The foot is below. */
const feather =
  (
    n: number,
    long: (t: number) => number,
    half: Half,
    o: { fall?: number; bend?: number; w?: number; lum?: number; gap?: number; from?: number; steps?: number } = {},
  ): Draw =>
  (p) => {
    const from = o.from ?? 0.06
    const at = (t: number): [number, number] => [0, -1 + 1.94 * t]
    for (let i = 0; i < n; i++) {
      for (const e of [-1, 1]) {
        const t = from + (1 - from) * ((i + (e > 0 ? 0.3 : 0)) / n)
        const l = long(t) * p.rng.range(0.9, 1.06)
        if (l < 0.02 || p.rng.chance(o.gap ?? 0)) {
          continue
        }
        const a = Math.PI / 2 - e * ((o.fall ?? 1.1) * (1 - 0.55 * t) + p.rng.range(-0.05, 0.05))
        p.leaf(...at(t), a, l, half, {
          lum: (o.lum ?? 0.72) * p.rng.range(0.84, 1.12),
          bend: -e * (o.bend ?? 0.1),
          rib: l > 0.2 ? 0.03 : 0,
          tilt: e * 0.2,
          steps: o.steps ?? 6,
        })
      }
    }
    p.twig(0, -1, 0, 0.94, o.w ?? 0.035, { lum: 0.72, wood: 0.35 })
  }
/** One blade of grass, its foot below. */
const blade = (p: Pen, x: number, a: number, l: number, w: number, bend: number, lum: number, second = 0) =>
  p.leaf(x, -1, a, l, (t) => (w / l) * (1 - t) ** 0.6 * (0.6 + 0.4 * Math.min(1, t * 5)), {
    lum,
    bend,
    steps: 9,
    rib: 0,
    tilt: p.rng.range(-0.3, 0.3),
    thin: 0.75,
    second,
  })

const CELLS = {
  /** All leaf and no edge, for blades that have their shape from their corners. */
  solid: [
    1,
    1,
    (p: Pen) => {
      for (let i = -20; i <= 20; i++) {
        p.twig(i / 19, -1.1, i / 19, 1.1, 0.07, {
          lum: 0.72 + 0.2 * p.rng.next() - 0.16 * Math.abs(i / 20),
          wood: 0,
          thin: 0.5,
        })
      }
    },
  ],
  oak: [1, 1, leafy(oakish, 48, 0.37, { steps: 22 })],
  beech: [1, 1, leafy(serrate(0.29, 0.42), 54, 0.31)],
  linden: [1, 1, leafy(serrate(0.42, 0.36, 11), 46, 0.3)],
  birch: [1, 1, leafy(serrate(0.36, 0.32), 60, 0.21, { droop: 0.4, twig: 0.24 })],
  poplar: [1, 1, leafy(oval(0.44, 0.34), 58, 0.23)],
  glossy: [1, 1, leafy(oval(0.22, 0.46), 40, 0.44)],
  round: [1, 1, leafy(oval(0.46, 0.52), 16, 0.6)],
  small: [1, 1, leafy(oval(0.32, 0.5), 96, 0.15)],
  willow: [
    1,
    2,
    (p: Pen) => {
      for (const [x, b] of [
        [-0.24, 0.05],
        [0.2, -0.06],
        [0, 0.03],
      ] as const) {
        p.twig(x * 0.4, -1, x, 0.8, 0.018, { bow: b, lum: 0.7, wood: 0.5 })
        for (let i = 0; i < 26; i++) {
          const t = (i + 1) / 27
          const e = i % 2 !== 0 ? 1 : -1
          p.leaf(
            x * 0.4 + x * 0.6 * t - b * 0.7 * Math.sin(Math.PI * t),
            -1 + 1.8 * t,
            Math.PI / 2 - e * p.rng.range(0.25, 0.6),
            p.rng.range(0.2, 0.3),
            oval(0.1, 0.45),
            { lum: p.rng.range(0.6, 0.95), bend: e * 0.1, steps: 6 },
          )
        }
      }
    },
  ],
  maple: [
    1,
    1,
    (p: Pen) =>
      spray(p, {
        n: 34,
        l: 0.36,
        one: (x, y, a, l, lum) =>
          p.shape(x, y, a, l, MAPLE, {
            lum,
            veins: [
              [0.9, 0],
              [0.46, 0.5],
              [0.46, -0.5],
              [-0.05, 0.28],
              [-0.05, -0.28],
            ],
          }),
      }),
  ],
  hands: [1, 1, (p: Pen) => spray(p, { n: 46, l: 0.3, one: (x, y, a, l, lum) => p.shape(x, y, a, l, HANDS, { lum }) })],
  ginkgo: [
    1,
    1,
    (p: Pen) =>
      spray(p, {
        n: 50,
        l: 0.25,
        one: (x, y, a, l, lum) =>
          p.shape(x, y, a, l, FAN, {
            lum,
            veins: [
              [0.85, 0.15],
              [0.85, -0.15],
              [0.7, 0.36],
              [0.7, -0.36],
            ],
          }),
      }),
  ],
  rowan: [
    1,
    1,
    (p: Pen) => {
      for (const [a, l] of [
        [2.5, 0.9],
        [0.64, 0.9],
        [2.05, 1.2],
        [1.1, 1.2],
        [1.57, 1.55],
      ] as const) {
        const [c, s] = [Math.cos(a), Math.sin(a)]
        for (let i = 1; i < 8; i++) {
          for (const e of [-1, 1]) {
            p.leaf(c * l * (i / 7.4), -0.86 + s * l * (i / 7.4), a + e * 0.95, 0.24, serrate(0.19, 0.45), {
              lum: p.rng.range(0.62, 0.95),
              steps: 7,
            })
          }
        }
        p.leaf(c * l * 0.95, -0.86 + s * l * 0.95, a, 0.22, serrate(0.19, 0.45), { lum: 0.9, steps: 7 })
        p.twig(0, -1, c * l, -0.86 + s * l, 0.02, { lum: 0.7, wood: 0.4 })
      }
    },
  ],
  spruce: [
    1,
    1,
    (p: Pen) => {
      // The end of a bough: side twigs of every length with air between them, each a thin brush that forks. Even ones would make it look like one large leaf.
      const { rng } = p
      const twigs: Array<[number, number, number, number, number]> = []
      const add = (x0: number, y0: number, a: number, l: number, deep: number) => {
        const [x1, y1] = [x0 + Math.cos(a) * l, y0 + Math.sin(a) * l]
        const m = Math.min(1, 0.94 / Math.max(Math.abs(x1), Math.abs(y1), 1e-3))
        twigs.push([x0, y0, x1 * m, y1 * m, deep])
        if (deep > 1 || l < 0.26) {
          return
        }
        const n = Math.round(l / 0.17)
        for (let i = 1; i <= n; i++) {
          const t = (i - 0.35) / n
          const e = (i + deep) % 2 !== 0 ? 1 : -1
          add(
            x0 + (x1 - x0) * t * m,
            y0 + (y1 - y0) * t * m,
            a + e * rng.range(0.6, 0.95),
            l * (0.5 - 0.26 * t) * rng.range(0.6, 1.25),
            deep + 1,
          )
        }
      }
      const lean = rng.range(-0.05, 0.05)
      for (let i = 0; i < 11; i++) {
        const e = i % 2 !== 0 ? 1 : -1
        const t = 0.02 + (i / 11) * 0.86 + rng.range(-0.02, 0.02)
        add(
          lean * t,
          -1 + 1.72 * t,
          Math.PI / 2 - e * rng.range(0.62, 1.12),
          (0.98 - 0.72 * t) * rng.range(0.52, 1.12),
          0,
        )
      }
      twigs.sort((a, b) => b[4] - a[4] + rng.range(-1.2, 1.2))
      twigs.forEach(([x0, y0, x1, y1, deep], i) => {
        p.twig(x0, y0, x1, y1, deep !== 0 ? 0.012 : 0.02, { lum: 0.45 })
        p.needles(x0, y0, x1, y1, deep !== 0 ? 0.05 : 0.058, {
          lum: 0.46 + 0.36 * (i / twigs.length) + rng.range(-0.08, 0.08),
          step: 0.02,
          w: 0.0125,
          open: 0.95,
        })
      })
      p.twig(0, -1, lean, 0.78, 0.034, { lum: 0.45 })
      p.needles(0, -0.8, lean, 0.88, 0.064, { lum: 0.8, step: 0.019, w: 0.0125 })
    },
  ],
  larch: [
    1,
    1,
    (p: Pen) => {
      // Needles in little stars along thin twigs that hang every which way.
      const { rng } = p
      const rods: Array<[number, number, number, number]> = [[0, -1, 0.04, 0.84]]
      for (let i = 0; i < 9; i++) {
        const e = i % 2 !== 0 ? 1 : -1
        const y = -0.92 + i * 0.17
        const l = (0.95 - i * 0.07) * rng.range(0.5, 1.08)
        const a = Math.PI / 2 - e * rng.range(0.55, 1.35)
        const [x1, y1] = [Math.cos(a) * l, y + Math.sin(a) * l]
        const m = Math.min(1, 0.86 / Math.max(Math.abs(x1), Math.abs(y1)))
        rods.push([0, y, x1 * m, y1 * m])
        if (l > 0.5) {
          rods.push([
            x1 * 0.5 * m,
            y + (y1 - y) * 0.5 * m,
            x1 * 0.5 * m + Math.cos(a + e * 0.8) * l * 0.34,
            Math.min(0.86, y + (y1 - y) * 0.5 * m + Math.sin(a + e * 0.8) * l * 0.34),
          ])
        }
      }
      for (const r of rods) {
        p.twig(...r, 0.018, { lum: 0.42, bow: rng.range(-0.08, 0.08) })
      }
      for (const [x0, y0, x1, y1] of rods) {
        const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.085))
        for (let q = 1; q <= n; q++) {
          const [x, y] = [x0 + ((x1 - x0) * q) / n, y0 + ((y1 - y0) * q) / n]
          const lum = rng.range(0.55, 1)
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * TAU + rng.range(-0.25, 0.25)
            const l = rng.range(0.055, 0.1)
            p.twig(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.0125, {
              lum: lum * rng.range(0.7, 1.1),
              wood: 0,
              thin: 0.75,
            })
          }
        }
      }
    },
  ],
  pine: [
    1,
    1,
    (p: Pen) => {
      // A hand of long brushes, needles all along the end of every twig, and air between them.
      const { rng } = p
      const ends: Array<[number, number, number, number]> = [
        [-0.52, -0.5, 2.55, 0.42],
        [0.5, -0.42, 0.55, 0.42],
        [-0.62, 0.12, 2.3, 0.6],
        [0.64, 0.2, 0.85, 0.6],
        [-0.24, 0.52, 1.95, 0.62],
        [0.3, 0.56, 1.2, 0.6],
        [0.02, 0.7, 1.57, 0.7],
        [0.04, 0.02, 1.5, 0.5],
      ]
      for (const [x, y, a, l] of ends) {
        const [u, v] = [x - Math.cos(a) * l, y - Math.sin(a) * l]
        p.twig(0, Math.max(-1, Math.min(v - 0.2, 0)), u, v, 0.036, { lum: 0.5 })
        p.twig(u, v, x, y, 0.03, { lum: 0.5 })
      }
      p.twig(0, -1, 0, 0.4, 0.042, { lum: 0.5 })
      for (const [q, [x, y, a, l]] of ends.entries()) {
        for (let i = 0; i < 64; i++) {
          const t = i / 64
          const b = a + (i % 2 !== 0 ? 1 : -1) * rng.range(0.4, 1.25) * (1.1 - 0.72 * t)
          const [x0, y0] = [x - Math.cos(a) * l * (1 - t), y - Math.sin(a) * l * (1 - t)]
          const n = rng.range(0.17, 0.29)
          const [u, v] = [x0 + Math.cos(b) * n, y0 + Math.sin(b) * n]
          const m = Math.min(1, 0.95 / Math.max(Math.abs(u), Math.abs(v), 1e-3))
          p.twig(x0, y0, u * m, v * m, 0.0125, {
            lum: (0.44 + 0.46 * t) * (0.86 + q * 0.03) * rng.range(0.85, 1.12),
            wood: 0,
            bow: rng.range(-0.05, 0.05),
            thin: 0.4,
          })
        }
      }
    },
  ],
  bare: [
    1,
    1,
    (p: Pen) => {
      const { rng } = p
      const grow = (x: number, y: number, a: number, l: number, w: number, n: number) => {
        const [u, v] = [x + Math.cos(a) * l, y + Math.sin(a) * l]
        if (Math.abs(u) > 0.96 || v > 0.97 || v < -0.99) {
          return
        }
        p.twig(x, y, u, v, w, { lum: rng.range(0.55, 0.8), bow: rng.range(-0.1, 0.1) })
        if (n === 0) {
          return
        }
        grow(u, v, a + rng.range(-0.25, 0.25), l * 0.8, w * 0.7, n - 1)
        for (const e of [-1, 1]) {
          if (rng.chance(0.86)) {
            grow(
              x + (u - x) * rng.range(0.4, 0.9),
              y + (v - y) * rng.range(0.4, 0.9),
              a + e * rng.range(0.4, 0.8),
              l * 0.68,
              w * 0.55,
              n - 1,
            )
          }
        }
      }
      grow(0, -1, 1.57, 0.5, 0.05, 5)
    },
  ],
  blossom: [
    1,
    1,
    (p: Pen) => {
      // Balls of flowers at the end of every twig, and air between them.
      const { rng } = p
      const ends: Array<[number, number]> = [
        [0, 0.66],
        [-0.58, 0.42],
        [0.56, 0.5],
        [-0.66, -0.16],
        [0.68, -0.08],
        [-0.2, 0.12],
        [0.26, -0.02],
        [-0.3, -0.56],
        [0.34, -0.52],
      ]
      for (const [x, y] of ends) {
        p.twig(0, Math.max(-1, y - 0.62), x, y, 0.028, { lum: 0.5, bow: x * 0.15 })
      }
      p.twig(0, -1, 0, 0.6, 0.036, { lum: 0.5 })
      for (const [x, y] of ends) {
        for (let i = 0; i < 11; i++) {
          const q = 0.2 * Math.sqrt((i + 0.3) / 11)
          const a = i * 2.4 + x * 9
          if (i === 3 && rng.chance(0.4)) {
            p.leaf(x, y, rng.range(0, 6), 0.3, oval(0.2, 0.45), { lum: 0.7 })
          }
          p.flower(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.115 * rng.range(0.85, 1.12), 5, {
            squash: rng.range(0.55, 1),
            lum: 0.62 + 0.032 * i + rng.range(-0.08, 0.08),
            notch: true,
            heart: 0.12,
          })
        }
      }
    },
  ],
  drops: [
    1,
    2,
    (p: Pen) => {
      for (const [x, b] of [
        [-0.32, 0.05],
        [0.3, -0.05],
        [0, 0.02],
      ] as const) {
        p.twig(x * 0.5, -1, x, 0.86, 0.018, { bow: b, lum: 0.5 })
        for (let i = 0; i < 24; i++) {
          const t = (i + 0.7) / 24
          p.flower(
            x * 0.5 + x * 0.5 * t - b * 0.8 * Math.sin(Math.PI * t) + p.rng.range(-0.06, 0.06),
            -1 + 1.84 * t,
            0.078 * p.rng.range(0.75, 1.2),
            5,
            { squash: p.rng.range(0.5, 1), lum: p.rng.range(0.68, 0.98), notch: true },
          )
        }
      }
    },
  ],
  moss: [
    1,
    2,
    (p: Pen) => {
      for (let i = 0; i < 90; i++) {
        const x = p.rng.range(-0.4, 0.4)
        const l = p.rng.range(0.5, 1.9) * (1 - Math.abs(x) * 1.1)
        p.twig(x * 0.7, -0.99, x + p.rng.range(-0.08, 0.08), -0.99 + l, 0.016, {
          lum: p.rng.range(0.5, 0.95),
          wood: 0,
          bow: p.rng.range(-0.08, 0.08),
          thin: 0.6,
        })
      }
    },
  ],
  frond: [
    1,
    2,
    feather(34, (t) => 0.52 * Math.min(1, t * 5 + 0.3) * (1 - 0.55 * t ** 2.4), oval(0.075, 0.4), {
      fall: 1.25,
      bend: 0.14,
      w: 0.04,
    }),
  ],
  fan: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 26; i++) {
        const a = -0.55 + (i / 25) * (Math.PI + 1.1)
        const l = 0.94 - 0.12 * Math.abs(Math.cos(a))
        p.leaf(
          0,
          -0.2,
          a,
          l * p.rng.range(0.9, 1),
          (t) => 0.075 * Math.min(1, t * 2.4) * (t > 0.6 ? 1 - ((t - 0.6) / 0.4) ** 1.4 : 1),
          { lum: p.rng.range(0.62, 0.95), rib: 0.02, steps: 8 },
        )
      }
      p.twig(0, -1, 0, -0.18, 0.05, { lum: 0.7, wood: 0.3 })
    },
  ],
  fern: [
    1,
    2,
    (p: Pen) => {
      // Leaflets that are little feathers themselves.
      const { rng } = p
      for (let i = 0; i < 20; i++) {
        for (const e of [-1, 1]) {
          const t = 0.1 + (i / 20) * 0.88
          const l = 0.47 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.8)) ** 0.9
          const a = Math.PI / 2 - e * (1.32 - 0.5 * t)
          const y = -1 + 1.94 * t
          const lum = rng.range(0.6, 0.92)
          for (let k = 1; k < 9; k++) {
            for (const s of [-1, 1]) {
              const q = k / 9
              p.leaf(
                Math.cos(a) * l * q,
                y + Math.sin(a) * l * q,
                a + s * 1.05,
                l * 0.24 * (1.1 - q),
                oval(0.24, 0.4),
                { lum: lum * rng.range(0.9, 1.1), rib: 0, steps: 4, tilt: s * 0.2 },
              )
            }
          }
          p.twig(0, y, Math.cos(a) * l, y + Math.sin(a) * l, 0.012, { lum: 0.8, wood: 0.2 })
        }
      }
      p.twig(0, -1, 0, 0.92, 0.026, { lum: 0.6, wood: 0.4 })
    },
  ],
  bamboo: [1, 1, leafy(oval(0.095, 0.3), 26, 0.74, { droop: 0.9, spread: 0.8 })],
  banana: [
    1,
    2,
    (p: Pen) => {
      // One great leaf, torn from the edge to the rib.
      const { rng } = p
      const w = (t: number) => 0.44 * Math.sin(Math.PI * Math.min(1, 0.09 + t * 0.95)) ** 0.62
      for (const e of [-1, 1]) {
        for (let t = 0.03; t < 0.98;) {
          const n = Math.min(0.99, t + rng.range(0.05, 0.17))
          const lum = rng.range(0.68, 0.94)
          const [y0, y1] = [-1 + t * 1.94, -1 + n * 1.94]
          const g = 0.02
          for (const [c, s] of [
            [p.a, Pen.rgb(lum, 0, 0)],
            [p.n, Pen.lie(e * 0.34, 0.1, 0.95)],
          ] as const) {
            c.beginPath()
            c.moveTo(0, y0)
            c.lineTo(e * w(t), y0 + 0.1 + g)
            c.lineTo(e * w((t + n) / 2), (y0 + y1) / 2 + 0.11)
            c.lineTo(e * w(n), y1 + 0.09)
            c.lineTo(0, y1)
            c.closePath()
            c.fillStyle = s
            c.fill()
          }
          for (let y = y0; y < y1; y += 0.03) {
            p.twig(0, y, e * w(t) * 0.94, y + 0.12, 0.007, { lum: lum * rng.range(0.82, 1.14), wood: 0, thin: 0.9 })
          }
          t = n
        }
      }
      p.twig(0, -1, 0, 0.94, 0.045, { lum: 1, wood: 0, thin: 0.3 })
    },
  ],
  spikes: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 46; i++) {
        const a = p.rng.range(-0.15, Math.PI + 0.15)
        p.leaf(
          0,
          -0.55,
          a,
          p.rng.range(0.8, 1.05) * (Math.abs(Math.cos(a)) > 0.9 ? 0.86 : 1),
          (t) => 0.035 * (1 - t) ** 0.7,
          { lum: 0.45 + 0.5 * (i / 46), rib: 0, steps: 5, thin: 0.4 },
        )
      }
    },
  ],
  grass: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 44; i++) {
        blade(
          p,
          p.rng.range(-0.5, 0.5),
          1.57 + p.rng.range(-0.5, 0.5),
          p.rng.range(0.9, 1.86),
          0.034,
          p.rng.range(-0.22, 0.22),
          0.46 + 0.5 * (i / 44),
        )
      }
    },
  ],
  seeds: [
    1,
    2,
    (p: Pen) => {
      for (let i = 0; i < 24; i++) {
        blade(
          p,
          p.rng.range(-0.14, 0.14),
          1.57 + p.rng.range(-0.16, 0.16),
          p.rng.range(0.9, 1.6),
          0.018,
          p.rng.range(-0.1, 0.1),
          0.45 + 0.4 * (i / 24),
        )
      }
      for (let i = 0; i < 6; i++) {
        const [x, a] = [p.rng.range(-0.1, 0.1), 1.57 + (i / 5 - 0.5) * 0.36]
        const l = p.rng.range(1.25, 1.9)
        const [u, v] = [x + Math.cos(a) * l, -1 + Math.sin(a) * l]
        p.twig(x, -1, u, v, 0.012, { lum: 0.8, wood: 0, second: 0.6 })
        for (let k = 0; k < 16; k++) {
          const t = 1 - k * 0.018
          for (const e of [-1, 1]) {
            p.leaf(x + (u - x) * t, -1 + (v + 1) * t, a + e * 0.4, 0.052, oval(0.2, 0.5), {
              lum: p.rng.range(0.7, 1),
              second: 1,
              rib: 0,
              steps: 4,
            })
          }
        }
      }
    },
  ],
  rice: [
    1,
    2,
    (p: Pen) => {
      for (let i = 0; i < 24; i++) {
        blade(
          p,
          p.rng.range(-0.1, 0.1),
          1.57 + p.rng.range(-0.18, 0.18),
          p.rng.range(1, 1.7),
          0.022,
          p.rng.range(-0.12, 0.12),
          0.45 + 0.4 * (i / 24),
        )
      }
      for (let i = 0; i < 7; i++) {
        const e = i % 2 !== 0 ? 1 : -1
        const x = p.rng.range(0, 0.08) * e
        const top = p.rng.range(0.4, 0.8)
        p.twig(x, -1, x + e * 0.1, top, 0.013, { lum: 0.8, wood: 0, second: 0.5 })
        for (let k = 0; k < 18; k++) {
          const t = k / 18
          p.dab(
            x + e * (0.1 + 0.26 * t),
            top + 0.12 * Math.sin(t * 2.6) - 0.34 * t * t,
            0.026,
            p.rng.range(0.6, 0.95),
            1,
          )
        }
      }
    },
  ],
  cattail: [
    1,
    2,
    (p: Pen) => {
      for (let i = 0; i < 18; i++) {
        blade(
          p,
          p.rng.range(-0.16, 0.16),
          1.57 + p.rng.range(-0.13, 0.13),
          p.rng.range(1.1, 1.85),
          0.024,
          p.rng.range(-0.08, 0.08),
          0.5 + 0.4 * (i / 18),
        )
      }
      for (const [x, y] of [
        [-0.12, 0.56],
        [0.07, 0.7],
        [0.19, 0.44],
        [-0.02, 0.36],
      ] as const) {
        p.twig(x * 0.5, -1, x, y + 0.2, 0.014, { lum: 0.75, wood: 0 })
        for (let q = 0; q <= 1; q += 0.06) {
          p.dab(x, y - 0.32 + q * 0.32, 0.036, 0.6, 1, 0, 0.1)
        }
      }
    },
  ],
  heather: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 26; i++) {
        const a = 1.57 + p.rng.range(-0.75, 0.75)
        const l = p.rng.range(0.9, 1.75)
        const x0 = p.rng.range(-0.3, 0.3)
        const [x, y] = [Math.max(-0.9, Math.min(0.9, x0 + Math.cos(a) * l)), Math.min(0.94, -1 + Math.sin(a) * l)]
        p.twig(x0, -1, x, y, 0.014, { lum: 0.55, wood: 0.4 })
        for (let k = 0; k < 22; k++) {
          const t = 0.32 + (k / 22) * 0.68
          p.dab(
            x0 + (x - x0) * t + p.rng.range(-0.03, 0.03),
            -1 + (y + 1) * t,
            0.03,
            p.rng.range(0.55, 1) * (0.8 + 0.2 * (i / 26)),
            t > 0.45 ? 1 : 0,
            0,
            0.7,
          )
        }
      }
    },
  ],
  daisies: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 26; i++) {
        blade(
          p,
          p.rng.range(-0.5, 0.5),
          1.57 + p.rng.range(-0.4, 0.4),
          p.rng.range(0.5, 1.2),
          0.034,
          p.rng.range(-0.2, 0.2),
          0.5 + 0.4 * (i / 26),
        )
      }
      for (let i = 0; i < 10; i++) {
        const [x, y] = [-0.76 + ((i * 7) % 10) * 0.168, p.rng.range(-0.15, 0.7)]
        p.twig(x * 0.6, -1, x, y, 0.02, { lum: 0.7, wood: 0 })
        p.flower(x, y, 0.19, 9, { squash: p.rng.range(0.45, 0.95), heart: 0.3, wide: 1.1 })
      }
    },
  ],
  cups: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 22; i++) {
        blade(
          p,
          p.rng.range(-0.5, 0.5),
          1.57 + p.rng.range(-0.35, 0.35),
          p.rng.range(0.6, 1.3),
          0.05,
          p.rng.range(-0.15, 0.15),
          0.5 + 0.4 * (i / 22),
        )
      }
      for (let i = 0; i < 8; i++) {
        const [x, y] = [-0.7 + ((i * 5) % 8) * 0.2, p.rng.range(-0.05, 0.66)]
        p.twig(x * 0.65, -1, x, y, 0.024, { lum: 0.7, wood: 0 })
        for (const [q, d] of [
          [-0.45, 0.62],
          [0.45, 0.68],
          [-0.2, 0.86],
          [0.2, 0.92],
          [0, 1],
        ] as const) {
          p.leaf(x, y - 0.03, 1.57 + q, 0.26, oval(0.32, 0.5), { lum: d, second: 1, steps: 8 })
        }
      }
    },
  ],
  spires: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 20; i++) {
        blade(
          p,
          p.rng.range(-0.4, 0.4),
          1.57 + p.rng.range(-0.5, 0.5),
          p.rng.range(0.5, 1.1),
          0.04,
          p.rng.range(-0.2, 0.2),
          0.5 + 0.35 * (i / 20),
        )
      }
      for (let i = 0; i < 11; i++) {
        const a = 1.57 + (i / 10 - 0.5) * 1.1
        const l = p.rng.range(1.3, 1.85)
        const x0 = (i / 10 - 0.5) * 0.5
        p.twig(x0, -1, x0 + Math.cos(a) * l, -1 + Math.sin(a) * l, 0.016, { lum: 0.65, wood: 0 })
        for (let k = 0; k < 18; k++) {
          const t = 0.55 + (k / 18) * 0.45
          p.dab(
            x0 + Math.cos(a) * l * t + p.rng.range(-0.035, 0.035),
            -1 + Math.sin(a) * l * t,
            0.042 * (1.25 - t * 0.6),
            p.rng.range(0.6, 1),
            1,
            0,
            0.7,
          )
        }
      }
    },
  ],
  puffs: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 26; i++) {
        blade(
          p,
          p.rng.range(-0.3, 0.3),
          1.57 + p.rng.range(-0.4, 0.4),
          p.rng.range(0.6, 1.3),
          0.02,
          p.rng.range(-0.15, 0.15),
          0.5 + 0.35 * (i / 26),
        )
      }
      for (let i = 0; i < 9; i++) {
        const [x, y] = [-0.72 + ((i * 5) % 9) * 0.18, p.rng.range(0.1, 0.72)]
        p.twig(x * 0.4, -1, x, y, 0.014, { lum: 0.7, wood: 0 })
        p.dab(x, y, 0.075, 0.8, 1, 0, 0.9)
        for (let k = 0; k < 110; k++) {
          const [a, l] = [p.rng.range(0, 6.3), p.rng.range(0.07, 0.15)]
          p.twig(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l * 1.1 - 0.02, 0.01, {
            lum: p.rng.range(0.7, 1),
            wood: 0,
            second: 1,
            thin: 0.9,
          })
        }
      }
    },
  ],
  clover: [
    1,
    1,
    (p: Pen) => {
      for (let i = 0; i < 30; i++) {
        const [x, y] = [p.rng.range(-0.72, 0.72), p.rng.range(-0.7, 0.7)]
        const lum = 0.5 + 0.42 * (i / 30)
        const a = p.rng.range(0, 6.3)
        for (let k = 0; k < 3; k++) {
          p.leaf(
            x,
            y,
            a + k * 2.09,
            0.24,
            (t) => 0.5 * Math.sin(Math.PI * Math.min(1, t * 0.62)) * (t > 0.92 ? 0.7 : 1),
            { lum, steps: 8, tilt: 0 },
          )
        }
      }
    },
  ],
  berries: [
    1,
    1,
    (p: Pen) => {
      leafy(serrate(0.24, 0.45), 26, 0.34)(p)
      for (const [x, y] of [
        [-0.42, 0.1],
        [0.36, 0.34],
        [0.12, -0.3],
      ] as const) {
        for (let i = 0; i < 15; i++) {
          const q = 0.21 * Math.sqrt((i + 0.4) / 15)
          p.dab(x + Math.cos(i * 2.4) * q, y + Math.sin(i * 2.4) * q * 0.8, 0.058, 0.55 + 0.4 * (i / 15), 1, 0, 0.15)
        }
      }
    },
  ],
  apples: [
    1,
    1,
    (p: Pen) => {
      leafy(serrate(0.29, 0.42), 40, 0.32)(p)
      for (const [x, y] of [
        [-0.4, -0.05],
        [0.34, 0.2],
        [0.02, -0.42],
      ] as const) {
        p.dab(x, y, 0.135, 0.72, 1, 0, 0.15)
        p.dab(x - 0.04, y + 0.045, 0.04, 0.95, 0.9, 0, 0.15)
      }
    },
  ],
} satisfies Record<string, [number, number, Draw]>
export type CellName = keyof typeof CELLS

/** Both pictures side by side, as the graphics chip wants them: from the bottom up, colors already weighed by how solid they are, or clear edges would bleed when small. */
export interface Leafage {
  color: Uint8Array<ArrayBuffer>
  lie: Uint8Array<ArrayBuffer>
  wide: number
  high: number
}
/** One twig, not yet on the sheet. */
export type Twig = [color: Uint8Array<ArrayBuffer>, lie: Uint8Array<ArrayBuffer>]
export const CELL_NAMES = keysOf(CELLS)

export const drawTwig = (name: CellName): Twig => {
  const [w, h, draw] = CELLS[name] as [number, number, Draw]
  const [W, H] = [w * SIDE, h * SIDE]
  const both = [0, 1].map(() => {
    const c = must(new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }))
    // A little room to the next one, or the small sizes of the picture would run into each other.
    const k = H / 2 - 7
    c.setTransform(k, 0, 0, -k, W / 2, H / 2)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    return c
  })
  draw(new Pen(both[0]!, both[1]!, new Rng(CELL_NAMES.indexOf(name) * 131 + name.length * 977 + 5), w / h))
  const flip = (c: (typeof both)[number]): Uint8Array<ArrayBuffer> => {
    const { data } = c.getImageData(0, 0, W, H)
    const out = new Uint8Array(data.length)
    for (let y = 0; y < H; y++) {
      for (let from = y * W * 4, to = (H - 1 - y) * W * 4, x = 0; x < W; x++, from += 4, to += 4) {
        const a = data[from + 3] ?? 0
        if (a === 0) {
          continue
        }
        out[to] = (data[from]! * a + 127) / 255
        out[to + 1] = (data[from + 1]! * a + 127) / 255
        out[to + 2] = (data[from + 2]! * a + 127) / 255
        out[to + 3] = a
      }
    }
    return out
  }
  return [flip(both[0]!), flip(both[1]!)]
}

/** Lays them all on one sheet, and says where each of them is. */
export const layTwigs = (twigs: ReadonlyMap<CellName, Twig>): { sheet: Leafage; cells: Map<CellName, Cell> } => {
  const list = [...twigs.keys()].sort((a, b) =>
    CELLS[b][1] - CELLS[a][1] !== 0 ? CELLS[b][1] - CELLS[a][1] : CELL_NAMES.indexOf(a) - CELL_NAMES.indexOf(b),
  )
  // Tall ones first, then the rest in what is left.
  const taken: Array<Array<boolean>> = []
  const spot = (w: number, h: number): [number, number] => {
    for (let y = 0; ; y++) {
      for (let i = y; i < y + h; i++) {
        taken[i] ??= Array(COLS).fill(false)
      }
      for (let x = 0; x + w <= COLS; x++) {
        let free = true
        for (let i = 0; i < h && free; i++) {
          for (let j = 0; j < w; j++) {
            if (taken[y + i]![x + j]) {
              free = false
            }
          }
        }
        if (!free) {
          continue
        }
        for (let i = 0; i < h; i++) {
          for (let j = 0; j < w; j++) {
            taken[y + i]![x + j] = true
          }
        }
        return [x, y]
      }
    }
  }
  const at = list.map((n) => spot(CELLS[n][0], CELLS[n][1]))
  let rows = 1
  while (rows < taken.length) {
    rows *= 2
  }
  const [wide, high] = [COLS * SIDE, rows * SIDE]
  const sheet: Leafage = { color: new Uint8Array(wide * high * 4), lie: new Uint8Array(wide * high * 4), wide, high }
  const cells = new Map<CellName, Cell>()
  for (const [i, name] of list.entries()) {
    const [w, h] = CELLS[name]
    const [x, y] = at[i]!
    const twig = must(twigs.get(name))
    for (const [k, to] of [sheet.color, sheet.lie].entries()) {
      for (let r = 0; r < h * SIDE; r++) {
        to.set(twig[k]!.subarray(r * w * SIDE * 4, (r + 1) * w * SIDE * 4), ((y * SIDE + r) * wide + x * SIDE) * 4)
      }
    }
    const e = (name === 'solid' ? 48 : 4) / SIDE
    cells.set(name, [(x + e) / COLS, (y + e) / rows, (w - 2 * e) / COLS, (h - 2 * e) / rows])
  }
  return { sheet, cells }
}
