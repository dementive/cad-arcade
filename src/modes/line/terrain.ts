import { must } from '../../core/must'
import { DoubleSide, Ray, Vector3 } from 'three'
import type { Body } from './base'

/*
 * The part as land to build a road over, seen the way it sits in the machine for one setup: `d` is up. Every spot of the
 * sheet has a column, a list of where there is metal, so pockets, walls, posts, holes, windows and overhangs are all in
 * here. A shaft is unrolled: across the sheet is along the shaft, up the sheet is round it, and up is away from its middle.
 */

/** How the part sits: all that a finished road needs to know. */
export interface Frame {
  d: Vector3
  /** From the sheet to the part, and which way is up there. */
  at: (x: number, y: number, z: number, out: Vector3) => Vector3
  up: (x: number, y: number, out: Vector3) => Vector3
  /** A shaft comes round again after this much y; 0 is a flat sheet. */
  round: number
}
export interface Sheet extends Frame {
  /** Which setup this is, for people. */
  name: string
  g: number
  nx: number
  ny: number
  x0: number
  y0: number
  /** Metal per cell from the top down: `from[k]` to `from[k + 1]` in `hi` and `lo`. */
  from: Int32Array
  hi: Float32Array
  lo: Float32Array
  /** Highest metal, or -1e9, and how level it is there: 1 is flat. */
  top: Float32Array
  flat: Float32Array
  /** 1 where the road lies over gaps, on the teeth of a gear or the turns of a thread. */
  rough?: Uint8Array
}
export const NONE = -1e9

const ray = new Ray()
const n = new Vector3()

const fill = (part: Body, s: Omit<Sheet, 'from' | 'hi' | 'lo' | 'top' | 'flat'>, high: number, deep: number): Sheet => {
  const { nx, ny, g, x0, y0 } = s
  const from = new Int32Array(nx * ny + 1)
  const hi: Array<number> = []
  const lo: Array<number> = []
  const top = new Float32Array(nx * ny).fill(NONE)
  const flat = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = i + nx * j
      from[k] = hi.length
      const [x, y] = [x0 + (i + 0.5013) * g, y0 + (j + 0.4989) * g]
      s.at(x, y, high, ray.origin)
      s.up(x, y, ray.direction).negate()
      const hits = part.bvh.raycast(ray, DoubleSide, 0, high - deep)
      if (hits.length === 0) {
        continue
      }
      hits.sort((a, b) => a.distance - b.distance)
      let inside = false
      for (const h of hits) {
        const z = high - h.distance
        const v = -n.copy(must(h.face, 'face').normal).dot(ray.direction)
        if (v > 0 && !inside) {
          // A crack thinner than a hair is no crack.
          if (hi.length > from[k] && lo[lo.length - 1]! - z < 1e-3) {
            lo.pop()
            inside = true
            continue
          }
          if (hi.length === from[k]) {
            ;[top[k], flat[k]] = [z, v]
          }
          hi.push(z)
          inside = true
        } else if (v < 0 && inside) {
          lo.push(z)
          inside = false
        }
      }
      if (inside) {
        lo.push(deep)
      }
    }
  }
  from[nx * ny] = hi.length
  return { ...s, from, hi: Float32Array.from(hi), lo: Float32Array.from(lo), top, flat }
}

/** Along a flat sheet, and up it. */
const axes = (d: Vector3): [Vector3, Vector3] => {
  const X = Math.abs(d.z) > 0.5 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1).cross(d).normalize()
  return [X, d.clone().cross(X)]
}
export const flatFrame = (d: Vector3): Frame => {
  const [X, Y] = axes(d)
  return {
    d,
    round: 0,
    at: (x, y, z, out) => out.copy(X).multiplyScalar(x).addScaledVector(Y, y).addScaledVector(d, z),
    up: (_, __, out) => out.copy(d),
  }
}
/** Round an axis `a` through `o`; true to size at `r` from it. */
export const roundFrame = (o: Vector3, a: Vector3, r: number): Frame => {
  const e = Math.abs(a.z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)
  const U = e.addScaledVector(a, -e.dot(a)).normalize()
  const V = a.clone().cross(U)
  return {
    d: U.clone(),
    round: Math.PI * 2 * r,
    at: (x, y, z, out) =>
      out
        .copy(o)
        .addScaledVector(a, x)
        .addScaledVector(U, Math.cos(y / r) * z)
        .addScaledVector(V, Math.sin(y / r) * z),
    up: (_, y, out) =>
      out
        .copy(U)
        .multiplyScalar(Math.cos(y / r))
        .addScaledVector(V, Math.sin(y / r)),
  }
}

/** A flat sheet. `pad` is how far it goes on beside the part. */
export const flatSheet = (part: Body, name: string, d: Vector3, cells: number, pad: number): Sheet => {
  const [X, Y] = axes(d)
  let [x0, x1, y0, y1, z0, z1] = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]
  const q = new Vector3()
  for (const x of [part.min.x, part.max.x]) {
    for (const y of [part.min.y, part.max.y]) {
      for (const z of [part.min.z, part.max.z]) {
        q.set(x, y, z)
        ;[x0, x1] = [Math.min(x0, q.dot(X)), Math.max(x1, q.dot(X))]
        ;[y0, y1] = [Math.min(y0, q.dot(Y)), Math.max(y1, q.dot(Y))]
        ;[z0, z1] = [Math.min(z0, q.dot(d)), Math.max(z1, q.dot(d))]
      }
    }
  }
  const g = Math.max(x1 - x0, y1 - y0) / cells
  return fill(
    part,
    {
      ...flatFrame(d),
      name,
      g,
      x0: x0 - pad,
      y0: y0 - pad,
      nx: Math.ceil((x1 - x0 + pad * 2) / g),
      ny: Math.ceil((y1 - y0 + pad * 2) / g),
    },
    z1 + 1,
    z0 - 1,
  )
}

/** A shaft unrolled, five times round so that a road may cross the seam and wind down a thread. `r` is where the sheet is true to size. */
export const roundSheet = (
  part: Body,
  name: string,
  o: Vector3,
  a: Vector3,
  r: number,
  most: number,
  cells: number,
  pad: number,
): Sheet => {
  let [x0, x1] = [1e9, -1e9]
  const q = new Vector3()
  for (const x of [part.min.x, part.max.x]) {
    for (const y of [part.min.y, part.max.y]) {
      for (const z of [part.min.z, part.max.z]) {
        const v = q.set(x, y, z).sub(o).dot(a)
        ;[x0, x1] = [Math.min(x0, v), Math.max(x1, v)]
      }
    }
  }
  const round = Math.PI * 2 * r
  const ny0 = Math.round(round / (Math.max(x1 - x0, round) / cells))
  const g = round / ny0
  return fill(
    part,
    { ...roundFrame(o, a, r), name, g, x0: x0 - pad, y0: 0, nx: Math.ceil((x1 - x0 + pad * 2) / g), ny: ny0 * 5 },
    most * 1.05,
    r * 0.05,
  )
}

/** Gaps narrower than `w`, as between the teeth of a gear or the turns of a thread, are nothing to a road: it lies on top. */
export const cover = (s: Sheet, w: number): Sheet => {
  const { nx, ny } = s
  const r = Math.max(1, Math.round(w / 2 / s.g))
  const pass = (f: Float32Array, step: number, count: number, lines: number, next: number, sign: number) => {
    const out = new Float32Array(f.length)
    for (let l = 0; l < lines; l++) {
      for (let i = 0; i < count; i++) {
        let v = NONE
        for (let q = Math.max(0, i - r); q <= Math.min(count - 1, i + r); q++) {
          v = Math.max(v, f[l * next + q * step]! * sign)
        }
        out[l * next + i * step] = v * sign
      }
    }
    return out
  }
  const both = (f: Float32Array, sign: number) => pass(pass(f, 1, nx, ny, nx, sign), nx, ny, nx, 1, sign)
  const low = s.top.map((z) => (z === NONE ? -1e6 : z))
  const shut = both(both(low, 1), -1)
  const [hi, top, flat, rough] = [s.hi.slice(), s.top.slice(), s.flat.slice(), new Uint8Array(s.top.length)]
  for (let k = 0; k < top.length; k++) {
    if (top[k]! > NONE && shut[k]! > top[k]! + 0.02 * w) {
      hi[s.from[k]!] = top[k] = shut[k]!
      flat[k] = 1
      // A thread is shallow, the gap between two teeth is not.
      rough[k] = shut[k]! - s.top[k]! > 0.3 * w ? 2 : 1
    }
  }
  return { ...s, hi, top, flat, rough }
}

/** The highest metal in a column that is not above `z`, or NONE. */
export const ground = (s: Sheet, k: number, z: number) => {
  for (let i = s.from[k]!; i < s.from[k + 1]!; i++) {
    if (s.hi[i]! <= z) {
      return s.hi[i]!
    }
  }
  return NONE
}
/** Whether a column has metal between two heights. */
export const solid = (s: Sheet, k: number, z0: number, z1: number) => {
  for (let i = s.from[k]!; i < s.from[k + 1]!; i++) {
    if (s.lo[i]! < z1 && s.hi[i]! > z0) {
      return true
    }
  }
  return false
}
export const cellAt = (s: Sheet, x: number, y: number) => {
  const [i, j] = [Math.floor((x - s.x0) / s.g), Math.floor((y - s.y0) / s.g)]
  return i < 0 || j < 0 || i >= s.nx || j >= s.ny ? -1 : i + s.nx * j
}

/** From every cell to the nearest marked one, middle to middle, in play units; exact. */
export const distances = (mark: Uint8Array, nx: number, ny: number, g: number) => {
  const INF = 1e12
  const f = new Float64Array(nx * ny)
  for (let k = 0; k < f.length; k++) {
    f[k] = (mark[k] ?? 0) !== 0 ? 0 : INF
  }
  const m = Math.max(nx, ny)
  const [a, v, z] = [new Float64Array(m), new Int32Array(m), new Float64Array(m + 1)]
  const line = (o: number, step: number, count: number) => {
    let any = false
    for (let i = 0; i < count; i++) {
      if ((a[i] = f[o + i * step]!) < INF) {
        any = true
      }
    }
    if (!any) {
      return
    }
    let k = -1
    for (let i = 0; i < count; i++) {
      if (a[i]! >= INF) {
        continue
      }
      let s = -INF
      while (k >= 0) {
        s = (a[i]! + i * i - a[v[k]!]! - v[k]! * v[k]!) / (2 * i - 2 * v[k]!)
        if (s > z[k]!) {
          break
        }
        k--
      }
      if (k < 0) {
        s = -INF
      }
      v[++k] = i
      z[k] = s
      z[k + 1] = INF
    }
    for (let i = 0, j = 0; i < count; i++) {
      while (z[j + 1]! < i) {
        j++
      }
      f[o + i * step] = (i - v[j]!) ** 2 + a[v[j]!]!
    }
  }
  for (let x = 0; x < nx; x++) {
    line(x, nx, ny)
  }
  for (let y = 0; y < ny; y++) {
    line(y * nx, 1, nx)
  }
  const out = new Float32Array(nx * ny)
  for (let k = 0; k < out.length; k++) {
    out[k] = Math.sqrt(f[k]!) * g
  }
  return out
}
/** Between the middles of four cells. */
export const mix = (s: Sheet, f: ArrayLike<number>, x: number, y: number) => {
  const [fx, fy] = [
    Math.min(s.nx - 1.001, Math.max(0, (x - s.x0) / s.g - 0.5)),
    Math.min(s.ny - 1.001, Math.max(0, (y - s.y0) / s.g - 0.5)),
  ]
  const [i, j] = [Math.floor(fx), Math.floor(fy)]
  const [a, b] = [fx - i, fy - j]
  const k = i + s.nx * j
  return (f[k]! * (1 - a) + f[k + 1]! * a) * (1 - b) + (f[k + s.nx]! * (1 - a) + f[k + s.nx + 1]! * a) * b
}

export type Line = Array<[number, number]>
/** The lines where a field has one value, with the larger side on the left. A closed one ends where it starts. */
export const contours = (s: Sheet, f: Float32Array, level: number): Array<Line> => {
  const { nx, ny, g, x0, y0 } = s
  const next = new Map<number, number>()
  const where = new Map<number, [number, number]>()
  // A crossing is on the edge from cell k to the right (even) or up (odd).
  const cross = (k: number, up: number) => {
    const id = k * 2 + up
    if (!where.has(id)) {
      const m = up !== 0 ? k + nx : k + 1
      const t = (level - f[k]!) / (f[m]! - f[k]!)
      where.set(id, [
        x0 + ((k % nx) + 0.5 + (up !== 0 ? 0 : t)) * g,
        y0 + (Math.floor(k / nx) + 0.5 + (up !== 0 ? t : 0)) * g,
      ])
    }
    return id
  }
  for (let j = 0; j + 1 < ny; j++) {
    for (let i = 0; i + 1 < nx; i++) {
      const k = i + nx * j
      const [a, b, c, d] = [f[k]! > level, f[k + 1]! > level, f[k + nx + 1]! > level, f[k + nx]! > level]
      const code = Number(a) + Number(b) * 2 + Number(c) * 4 + Number(d) * 8
      if (code === 0 || code === 15) {
        continue
      }
      const [B, R, T, L] = [() => cross(k, 0), () => cross(k + 1, 1), () => cross(k + nx, 0), () => cross(k, 1)]
      const go = (p: number, q: number) => next.set(p, q)
      if (code === 1) {
        go(B(), L())
      } else if (code === 2) {
        go(R(), B())
      } else if (code === 3) {
        go(R(), L())
      } else if (code === 4) {
        go(T(), R())
      } else if (code === 5) {
        go(B(), L())
        go(T(), R())
      } else if (code === 6) {
        go(T(), B())
      } else if (code === 7) {
        go(T(), L())
      } else if (code === 8) {
        go(L(), T())
      } else if (code === 9) {
        go(B(), T())
      } else if (code === 10) {
        go(R(), B())
        go(L(), T())
      } else if (code === 11) {
        go(R(), T())
      } else if (code === 12) {
        go(L(), R())
      } else if (code === 13) {
        go(B(), R())
      } else {
        go(L(), B())
      }
    }
  }
  const starts = new Set(next.keys())
  for (const q of next.values()) {
    starts.delete(q)
  }
  const out: Array<Line> = []
  const walk = (id: number) => {
    const line: Line = []
    for (let k: number | undefined = id; k !== undefined;) {
      line.push(must(where.get(k)))
      const q: number | undefined = next.get(k)
      next.delete(k)
      k = q
    }
    out.push(line)
  }
  for (const id of starts) {
    walk(id)
  }
  while (next.size !== 0) {
    walk(must(next.keys().next().value, 'value'))
  }
  return out
}

/** Same steps all along, and softer; a closed line stays closed (its end is not repeated). */
export const even = (line: Line, step: number, closed: boolean, soft: number): Line => {
  const src = closed ? [...line, line[0]] : line
  let all = 0
  for (let i = 1; i < src.length; i++) {
    all += Math.hypot(src[i]![0] - src[i - 1]![0], src[i]![1] - src[i - 1]![1])
  }
  const count = Math.max(4, Math.round(all / step))
  const h = all / count
  let out: Line = [[src[0]![0], src[0]![1]]]
  let left = h
  for (let i = 1; i < src.length; i++) {
    let [x, y] = src[i - 1]!
    let d = Math.hypot(src[i]![0] - x, src[i]![1] - y)
    while (d >= left && d > 0) {
      x += ((src[i]![0] - x) * left) / d
      y += ((src[i]![1] - y) * left) / d
      out.push([x, y])
      d -= left
      left = h
    }
    left -= d
  }
  if (closed) {
    out = out.slice(0, count)
  }
  const N = out.length
  for (let pass = 0; pass < soft; pass++) {
    // Out and back in again, or round things get smaller every time.
    for (const w of [0.5, -0.52]) {
      const old = out
      out = old.map((p, i) => {
        const [a, b] = closed
          ? [old[(i + N - 1) % N]!, old[(i + 1) % N]!]
          : [old[Math.max(0, i - 1)]!, old[Math.min(N - 1, i + 1)]!]
        if (!closed && (i === 0 || i === N - 1)) {
          return p
        }
        return [p[0] + ((a[0] + b[0]) / 2 - p[0]) * w, p[1] + ((a[1] + b[1]) / 2 - p[1]) * w]
      })
    }
  }
  return out
}

/** A stretch of level metal that is open from above. */
export interface Flat {
  id: number
  z: number
  cells: Array<number>
  /** In play units: how much there is, and the largest distance to its edge. */
  area: number
  half: number
  /** A cell that far in. */
  mid: [number, number]
}
/** All level stretches, the largest first, and which one each cell is on (-1 for none). */
export const flats = (s: Sheet, least: number): { list: Array<Flat>; of: Int32Array } => {
  const { nx, ny, g, top, flat } = s
  const of = new Int32Array(nx * ny).fill(-1)
  const seen = new Uint8Array(nx * ny)
  let list: Array<Flat> = []
  const good = (k: number) => top[k]! > NONE && flat[k]! > 0.93
  for (let i = 0; i < nx * ny; i++) {
    if ((seen[i] ?? 0) !== 0 || !good(i)) {
      continue
    }
    const cells = [i]
    seen[i] = 1
    for (let q = 0; q < cells.length; q++) {
      const k = cells[q]!
      const x = k % nx
      for (const m of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, k - nx, k + nx]) {
        if (m < 0 || m >= nx * ny || (seen[m] ?? 0) !== 0 || !good(m) || Math.abs(top[m]! - top[k]!) > g * 0.45) {
          continue
        }
        seen[m] = 1
        cells.push(m)
      }
    }
    const area = cells.length * g * g
    if (area < least) {
      continue
    }
    const z = cells.map((k) => top[k]!).sort((a, b) => a - b)[cells.length >> 1]!
    list.push({ id: 0, z, cells, area, half: 0, mid: [0, 0] })
  }
  list = list.sort((a, b) => b.area - a.area).slice(0, 40)
  list.forEach((f, id) => {
    f.id = id
    const out = new Uint8Array(nx * ny).fill(1)
    for (const k of f.cells) {
      of[k] = id
      out[k] = 0
    }
    const far = distances(out, nx, ny, g)
    let best = f.cells[0]!
    for (const k of f.cells) {
      if (far[k]! > far[best]!) {
        best = k
      }
    }
    f.half = far[best]!
    f.mid = [s.x0 + ((best % nx) + 0.5) * g, s.y0 + (Math.floor(best / nx) + 0.5) * g]
  })
  return { list, of }
}
