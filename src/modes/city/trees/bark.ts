/*
 * Bark, one picture for each kind, that goes on for ever both ways: how bright (red), how deep in a crack (green), and which way it leans (blue, alpha).
 * u runs round the stem, v up it.
 */
import { keysOf } from '../../../core/must'

export const BARK = 256
const N = BARK
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Chance that repeats after `a` across and `b` up. */
const noise = (u: number, v: number, a: number, b: number, s = 0) => {
  const [x, y] = [u * a, v * b]
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [f = 0, g = 0] = [x - i, y - j].map((t) => t * t * (3 - 2 * t))
  const h = (p: number, q: number) => hash(((p % a) + a) % a, ((q % b) + b) % b, s)
  return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g
}
const more = (u: number, v: number, a: number, b: number, s = 0) =>
  noise(u, v, a, b, s) * 0.55 + noise(u, v, a * 2, b * 2, s + 1) * 0.28 + noise(u, v, a * 4, b * 4, s + 2) * 0.17
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** The nearest and the next nearest of points strewn about: plates and the cracks between them. */
const cells = (u: number, v: number, a: number, b: number, s: number): [number, number] => {
  const [x, y] = [u * a, v * b]
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [d1, d2, id] = [9, 9, 0]
  for (let p = -1; p < 2; p++) {
    for (let q = -1; q < 2; q++) {
      const [m, n] = [(((i + p) % a) + a) % a, (((j + q) % b) + b) % b]
      const d = Math.hypot(i + p + 0.1 + 0.8 * hash(m, n, s) - x, j + q + 0.1 + 0.8 * hash(m, n, s + 9) - y)
      if (d < d1) {
        d2 = d1
        d1 = d
        id = hash(m, n, s + 5)
      } else if (d < d2) {
        d2 = d
      }
    }
  }
  return [d2 - d1, id]
}
type Look = (u: number, v: number) => [height: number, tone: number]
const LOOKS = {
  /** Oak, elm, old maple: long ridges that split and join. */
  ridged: (u, v) => {
    const w = u + (more(u, v, 3, 3, 4) - 0.5) * 0.24
    const r = Math.abs(noise(w, v, 11, 3, 1) - 0.5) * 2
    const k = step(0.03, 0.4, r)
    const f = more(u, v, 22, 13, 3)
    return [k * 0.75 + f * 0.4, 0.38 + 0.42 * k + 0.5 * (f - 0.4) * (0.4 + 0.6 * k)]
  },
  smooth: (u, v) => {
    const k = more(u, v, 5, 7, 2)
    return [0.5 + k * 0.12, 0.72 + 0.3 * k + 0.12 * (noise(u, v, 3, 16, 5) - 0.5)]
  },
  birch: (u, v) => {
    const k = noise(u, v, 4, 26, 3) * 0.6 + noise(u, v, 9, 40, 6) * 0.4
    const dark = step(0.66, 0.74, k) * step(0.3, 0.6, noise(u, v, 5, 5, 8))
    const scar = step(0.75, 0.83, more(u, v, 3, 4, 12))
    return [0.5 - 0.3 * scar, (0.94 + 0.1 * (more(u, v, 6, 10, 1) - 0.5)) * (1 - 0.72 * Math.max(dark, scar))]
  },
  /** Pines and spruces: plates with deep cracks. */
  plates: (u, v) => {
    const [e, id] = cells(u + (more(u, v, 4, 4, 3) - 0.5) * 0.12, v, 5, 7, 2)
    const k = step(0.03, 0.22, e)
    return [
      k * (0.7 + 0.25 * id) + 0.2 * more(u, v, 14, 14, 5),
      0.38 + k * (0.42 + 0.3 * id) + 0.2 * (more(u, v, 11, 22, 8) - 0.5),
    ]
  },
  /** Redwood, cypress, vines: long strings. */
  strings: (u, v) => {
    const w = u + (more(u, v, 2, 3, 4) - 0.5) * 0.16
    const k = noise(w, v, 14, 2, 1) * 0.6 + noise(w, v, 29, 4, 2) * 0.4
    const deep = step(0.28, 0.5, noise(w, v, 6, 1, 7))
    return [k * 0.6 + deep * 0.5, 0.36 + 0.4 * k + 0.32 * deep]
  },
  /** Plane trees and eucalyptus: it comes off in patches. */
  patches: (u, v) => {
    const [, id] = cells(u + (more(u, v, 5, 5, 3) - 0.5) * 0.3, v + (more(u, v, 5, 5, 6) - 0.5) * 0.3, 4, 5, 3)
    const e = 0.5 + 0.5 * id
    return [0.4 + id * 0.35, id < 0.34 ? 1.04 : id < 0.7 ? 0.78 : 0.56 + 0.1 * e]
  },
  /** Cherry: shines, with bands of small mouths across. */
  bands: (u, v) => {
    const b = noise(u, v, 2, 13, 3)
    const m = step(0.62, 0.78, noise(u, v, 9, 44, 4)) * step(0.45, 0.6, b)
    return [0.5 + 0.3 * m + 0.1 * b, 0.62 + 0.3 * b + 0.34 * m]
  },
  /** Palms: a ring for every leaf that fell. */
  rings: (u, v) => {
    const r = (v * 7 + 0.1 * Math.sin(u * 6.2832) + 0.12 * (noise(u, v, 6, 7, 2) - 0.5)) % 1
    const k = step(0, 0.24, r) * (1 - 0.5 * r)
    return [k * 0.8 + 0.12 * noise(u, v, 24, 9, 4), 0.48 + 0.44 * k + 0.2 * (noise(u, v, 30, 5, 6) - 0.5)]
  },
  burnt: (u, v) => {
    const [e, id] = cells(u, v, 6, 5, 8)
    const k = step(0.02, 0.16, e)
    return [k * 0.8, 0.45 + 0.3 * k + 0.24 * id * k]
  },
  /** Old, dry wood without any. */
  bleached: (u, v) => {
    const k = noise(u + 0.06 * Math.sin(v * 6.2832), v, 22, 2, 3) * 0.6 + noise(u, v, 40, 3, 5) * 0.4
    const crack = step(0.1, 0.24, noise(u, v, 8, 1, 9))
    return [k * 0.35 + crack * 0.5, 0.55 + 0.3 * k + 0.2 * crack]
  },
  /** Green ribs with thorns along the edge. */
  cactus: (u, v) => {
    const r = Math.cos(u * 6.2832 * 6) * 0.5 + 0.5
    const spine =
      step(0.86, 1, r) * step(0.55, 0.9, Math.cos(v * 6.2832 * 14 + Math.floor(u * 6 + 0.5) * 1.7) * 0.5 + 0.5)
    return [r * 0.8, 0.42 + 0.42 * r + 0.5 * spine + 0.1 * (more(u, v, 7, 9, 2) - 0.5)]
  },
  /** Bamboo: smooth, with a pale ring at every joint. */
  culm: (u, v) => {
    const r = Math.abs(((v * 2 + 0.5) % 1) - 0.5) * 2
    const ring = step(0.12, 0.03, r)
    return [0.4 + 0.5 * ring, 0.72 + 0.2 * more(u, v, 9, 4, 4) + 0.36 * ring - 0.28 * step(0.24, 0.12, r) * (1 - ring)]
  },
} satisfies Record<string, Look>
export type BarkName = keyof typeof LOOKS
export const BARKS = keysOf(LOOKS)

/** Writes the picture of one kind of bark into its layer. */
export const drawBark = (data: Uint8Array, name: BarkName) => {
  const [h, tone] = [new Float32Array(N * N), new Float32Array(N * N)]
  for (let i = 0; i < N * N; i++) {
    ;[h[i], tone[i]] = LOOKS[name]((i % N) / N, Math.floor(i / N) / N)
  }
  const l = BARKS.indexOf(name) * N * N * 4
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = x + N * y
      const dx = (h[((x + 1) % N) + N * y]! - h[((x + N - 1) % N) + N * y]!) * 5
      const dy = (h[x + N * ((y + 1) % N)]! - h[x + N * ((y + N - 1) % N)]!) * 5
      const n = Math.hypot(dx, dy, 1)
      const o = l + i * 4
      data[o] = Math.min(1, tone[i]! / 1.3) * 255
      data[o + 1] = Math.min(1, 0.35 + h[i]! * 0.8) * 255
      data[o + 2] = (0.5 - dx / n / 2) * 255
      data[o + 3] = (0.5 - dy / n / 2) * 255
    }
  }
}
