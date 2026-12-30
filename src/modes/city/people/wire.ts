/* Bent wire through some points, for glasses, rings and the like. */
import type { Shell, V3 } from './clay.ts'

/** Bent wire through some points. */
export const wire = (l: Array<V3>, r: number, closed = false, n = 6): Shell => {
  const [p, q, idx]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  const m = l.length
  for (let i = 0; i < m; i++) {
    const [a, b] = [
      l[closed ? (i + m - 1) % m : Math.max(0, i - 1)]!,
      l[closed ? (i + 1) % m : Math.min(m - 1, i + 1)]!,
    ]
    const t: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const u: V3 = Math.abs(t[2]) > Math.abs(t[0]) + Math.abs(t[1]) ? [1, 0, 0] : [0, 0, 1]
    const v: V3 = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]
    const w: V3 = [t[1] * v[2] - t[2] * v[1], t[2] * v[0] - t[0] * v[2], t[0] * v[1] - t[1] * v[0]]
    const [e, f] = [Math.hypot(...v), Math.hypot(...w)]
    for (let s = 0; s < n; s++) {
      const [c, d] = [Math.cos((s / n) * 6.2832), Math.sin((s / n) * 6.2832)]
      const o = [0, 1, 2].map((k) => (v[k]! / e) * c + (w[k]! / f) * d)
      for (let k = 0; k < 3; k++) {
        p.push(l[i]![k]! + o[k]! * r)
        q.push(o[k]!)
      }
    }
  }
  for (let i = 0; i < (closed ? m : m - 1); i++) {
    for (let s = 0; s < n; s++) {
      const [a, b, c, d] = [i * n + s, i * n + ((s + 1) % n), ((i + 1) % m) * n + s, ((i + 1) % m) * n + ((s + 1) % n)]
      idx.push(a, b, c, b, d, c)
    }
  }
  return { p: new Float32Array(p), n: new Float32Array(q), i: new Uint32Array(idx) }
}
