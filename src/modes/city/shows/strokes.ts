/*
 * Lines in space turned into evenly spaced dots: for whatever is drawn in the sky out of lights or smoke (drones.ts, skywriter.ts).
 * Pictures stand in the plane x (right) and z (up); y is depth, and -y looks at whoever is watching.
 */
import { or } from '../../../core/must'
export type V3 = [number, number, number]
/** A line in space. `f` and `k` are numbers the picture can use (what moves, which colour); `w` times as many dots as its length alone would give. */
export interface Stroke {
  p: Array<V3>
  f?: number | undefined
  k?: number | undefined
  w?: number | undefined
  /** Which way the surface it lies on faces, at a point of it. */ n?: (p: V3) => V3
}
export interface Dot {
  p: V3
  f: number
  k: number
  n?: V3 | undefined
}

export const TAU = Math.PI * 2

/** Part of an ellipse in the plane of the picture, from angle `a0` to `a1` (0 is to the right, a quarter turn is up). */
export const arc = (cx: number, cz: number, rx: number, rz: number, a0: number, a1: number, y = 0, n = 40): Array<V3> =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]
  })
export const ring = (cx: number, cz: number, rx: number, rz: number, y = 0, n = 40) => arc(cx, cz, rx, rz, 0, TAU, y, n)

const lengthOf = (p: Array<V3>) => {
  let l = 0
  for (let i = 1; i < p.length; i++) {
    l += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1], p[i]![2] - p[i - 1]![2])
  }
  return l
}
const closed = (p: Array<V3>) =>
  p.length > 2 &&
  Math.hypot(p[0]![0] - p[p.length - 1]![0], p[0]![1] - p[p.length - 1]![1], p[0]![2] - p[p.length - 1]![2]) < 1e-6

/** `n` dots, spread over the lines by their length (and `w`), evenly along each of them. */
export const sample = (strokes: Array<Stroke>, n: number): Array<Dot> => {
  const lens = strokes.map((s) => lengthOf(s.p) * (s.w ?? 1))
  const total = or(
    lens.reduce((a, b) => a + b, 0),
    1,
  )
  const raw = lens.map((l) => (l / total) * n)
  const count = raw.map(Math.floor)
  let rest = n - count.reduce((a, b) => a + b, 0)
  raw
    .map((r, i) => ({ i, f: r - Math.floor(r) }))
    .sort((a, b) => b.f - a.f)
    .forEach(({ i }) => {
      if (rest > 0) {
        count[i]!++
        rest--
      }
    })
  const out: Array<Dot> = []
  strokes.forEach((s, si) => {
    const c = count[si]!
    if (c < 1) {
      return
    }
    const len = lengthOf(s.p)
    const loop = closed(s.p)
    let seg = 1
    let run = 0
    let before = 0
    for (let j = 0; j < c; j++) {
      const at = (loop ? (j + 0.5) / c : c > 1 ? j / (c - 1) : 0.5) * len
      while (
        seg < s.p.length - 1 &&
        run +
          (before = Math.hypot(
            s.p[seg]![0] - s.p[seg - 1]![0],
            s.p[seg]![1] - s.p[seg - 1]![1],
            s.p[seg]![2] - s.p[seg - 1]![2],
          )) <
          at
      ) {
        run += before
        seg++
      }
      const [a, b] = [s.p[seg - 1]!, s.p[seg]!]
      const l = or(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 1)
      const t = Math.min(1, Math.max(0, (at - run) / l))
      const p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
      out.push({ p, f: s.f ?? 0, k: s.k ?? 0, n: s.n?.(p) })
    }
  })
  return out
}

/** Dots in a ring around the middle of the picture (nearer dots first among those at the same angle), so that two pictures can be matched dot by dot without anything crossing the middle. */
export const order = (d: Array<Dot>): Array<Dot> => {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const q of d) {
    x0 = Math.min(x0, q.p[0])
    x1 = Math.max(x1, q.p[0])
    z0 = Math.min(z0, q.p[2])
    z1 = Math.max(z1, q.p[2])
  }
  const [cx, cz, hx, hz] = [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(1e-3, (x1 - x0) / 2), Math.max(1e-3, (z1 - z0) / 2)]
  const key = d.map((q) => {
    const [u, v] = [(q.p[0] - cx) / hx, (q.p[2] - cz) / hz]
    return { q, a: Math.atan2(v, u), r: Math.hypot(u, v) }
  })
  key.sort((a, b) => a.a - b.a)
  for (let i = 0; i < key.length; i += 9) {
    const g = key.slice(i, i + 9).sort((a, b) => ((i / 9) % 2 !== 0 ? b.r - a.r : a.r - b.r))
    key.splice(i, g.length, ...g)
  }
  return key.map((k) => k.q)
}

/** A plain line alphabet, 1 high: each letter's lines and how wide it is. */
const ELLIPSE = (w: number): Array<V3> => ring(w / 2, 0.5, w / 2, 0.5, 0, 28)
const GLYPHS: Record<string, { w: number; s: Array<[Array<[number, number]>, number?]> }> = {
  '0': { w: 0.62, s: [] },
  O: { w: 0.7, s: [] },
  '1': {
    w: 0.5,
    s: [
      [
        [
          [0.08, 0.76],
          [0.3, 1],
          [0.3, 0],
        ],
      ],
      [
        [
          [0.06, 0],
          [0.54, 0],
        ],
      ],
    ],
  },
  '.': {
    w: 0.16,
    s: [
      [
        [
          [0.02, 0],
          [0.14, 0],
          [0.14, 0.12],
          [0.02, 0.12],
          [0.02, 0],
        ],
        0.5,
      ],
    ],
  },
  '±': {
    w: 0.6,
    s: [
      [
        [
          [0.04, 0.7],
          [0.56, 0.7],
        ],
      ],
      [
        [
          [0.3, 0.44],
          [0.3, 0.96],
        ],
      ],
      [
        [
          [0.04, 0.18],
          [0.56, 0.18],
        ],
      ],
    ],
  },
  H: {
    w: 0.6,
    s: [
      [
        [
          [0, 0],
          [0, 1],
        ],
      ],
      [
        [
          [0.6, 0],
          [0.6, 1],
        ],
      ],
      [
        [
          [0, 0.5],
          [0.6, 0.5],
        ],
      ],
    ],
  },
  E: {
    w: 0.5,
    s: [
      [
        [
          [0.5, 1],
          [0, 1],
          [0, 0],
          [0.5, 0],
        ],
      ],
      [
        [
          [0, 0.5],
          [0.38, 0.5],
        ],
      ],
    ],
  },
  L: {
    w: 0.46,
    s: [
      [
        [
          [0, 1],
          [0, 0],
          [0.46, 0],
        ],
      ],
    ],
  },
}
/** Text, `height` tall, its middle at the origin, and once in the plane of every `y`. */
export const write = (text: string, height: number, ys: Array<number> = [0], k = 0, gap = 0.3): Array<Stroke> => {
  const chars = Array.from(text, (c) => GLYPHS[c] ?? GLYPHS['0']!)
  const wide = chars.reduce((a, g) => a + g.w, 0) + gap * (chars.length - 1)
  const out: Array<Stroke> = []
  let x = -wide / 2
  Array.from(text).forEach((c, i) => {
    const g = chars[i]!
    const lines: Array<[Array<V3>, number | undefined]> =
      c === '0' ? [[ELLIPSE(g.w), 1]] : c === 'O' ? [[ELLIPSE(g.w), 1]] : []
    for (const [pts, w] of g.s) {
      lines.push([pts.map(([a, b]) => [a, 0, b] satisfies V3), w])
    }
    for (const y of ys) {
      for (const [pts, w] of lines) {
        out.push({
          p: pts.map(([a, , b]) => [(x + a) * height, y, (b - 0.5) * height] satisfies V3),
          w,
          k: k + x + g.w / 2,
        })
      }
    }
    x += g.w + gap
  })
  return out
}
