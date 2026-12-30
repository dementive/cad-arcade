/*
 * Clay: soft shapes that melt into each other, and a skin round them. A shape is a function that says how far a point is from it, below zero inside.
 * No three.js in here, so that a worker can do it.
 */

import { or } from '../../../core/must'
export type Field = (x: number, y: number, z: number) => number
export type V3 = [number, number, number]

const { abs, max, min, sqrt } = Math
const hypot = (a: number, b: number, c = 0) => sqrt(a * a + b * b + c * c)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const step = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const melt = (a: number, b: number, k: number) => {
  if (k <= 0) {
    return min(a, b)
  }
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}
export const meet = (a: number, b: number, k: number) => -melt(-a, -b, k)

export const ball = (c: V3, r: number): Field => {
  const [a, b, d] = c
  return (x, y, z) => {
    const p = x - a,
      q = y - b,
      s = z - d
    return sqrt(p * p + q * q + s * s) - r
  }
}
export const egg = (c: V3, r: V3): Field => {
  const [cx, cy, cz] = c
  const [u = 0, v = 0, w = 0] = r.map((q) => 1 / q)
  const least = -min(r[0], r[1], r[2])
  return (x, y, z) => {
    const a = (x - cx) * u,
      b = (y - cy) * v,
      d = (z - cz) * w
    const k = sqrt(a * a + b * b + d * d)
    if (k < 1e-4) {
      return least
    }
    const e = a * u,
      f = b * v,
      g = d * w
    return (k * (k - 1)) / sqrt(e * e + f * f + g * g)
  }
}
/** From a to b, `ra` thick here and `rb` there. */
export const bone = (a: V3, b: V3, ra: number, rb = ra): Field => {
  const [ax, ay, az] = a
  const [dx, dy, dz] = [b[0] - ax, b[1] - ay, b[2] - az]
  const l = 1 / max(1e-9, dx * dx + dy * dy + dz * dz)
  const dr = rb - ra
  return (x, y, z) => {
    const px = x - ax,
      py = y - ay,
      pz = z - az
    let t = (px * dx + py * dy + pz * dz) * l
    t = t < 0 ? 0 : t > 1 ? 1 : t
    const qx = px - dx * t,
      qy = py - dy * t,
      qz = pz - dz * t
    return sqrt(qx * qx + qy * qy + qz * qz) - ra - dr * t
  }
}
/** The same, but flat: `flat` is how thick it is along `n`, as a part of how wide. */
export const strap = (a: V3, b: V3, ra: number, rb: number, n: V3, flat: number): Field => {
  const s = 1 / flat - 1
  const l = hypot(n[0], n[1], n[2])
  const [nx, ny, nz] = [n[0] / l, n[1] / l, n[2] / l]
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const q = 1 / max(1e-9, dx * dx + dy * dy + dz * dz)
  return (x, y, z) => {
    let px = x - a[0],
      py = y - a[1],
      pz = z - a[2]
    const t = clamp((px * dx + py * dy + pz * dz) * q)
    px -= dx * t
    py -= dy * t
    pz -= dz * t
    const h = px * nx + py * ny + pz * nz
    const e = h * s
    px += nx * e
    py += ny * e
    pz += nz * e
    const d = sqrt(px * px + py * py + pz * pz) - ra - (rb - ra) * t
    return d * (d > 0 ? mix(1, flat, clamp(abs(h) / flat / max(1e-6, d + ra))) : flat)
  }
}
export const box = (c: V3, h: V3, r: number, turn: [number, number, number] = [0, 0, 0]): Field => {
  const m = turned(turn)
  return (x, y, z) => {
    const px = x - c[0],
      py = y - c[1],
      pz = z - c[2]
    const a = abs(m[0]! * px + m[3]! * py + m[6]! * pz) - h[0] + r
    const b = abs(m[1]! * px + m[4]! * py + m[7]! * pz) - h[1] + r
    const d = abs(m[2]! * px + m[5]! * py + m[8]! * pz) - h[2] + r
    return hypot(max(a, 0), max(b, 0), max(d, 0)) + min(max(a, b, d), 0) - r
  }
}
/** Lies round z before it is turned. */
export const ring = (c: V3, R: number, r: number, turn: [number, number, number] = [0, 0, 0], flat = 1): Field => {
  const m = turned(turn)
  return (x, y, z) => {
    const px = x - c[0],
      py = y - c[1],
      pz = z - c[2]
    const a = m[0]! * px + m[3]! * py + m[6]! * pz
    const b = m[1]! * px + m[4]! * py + m[7]! * pz
    const d = m[2]! * px + m[5]! * py + m[8]! * pz
    return (hypot(hypot(a, b) - R, d / flat) - r) * min(1, flat)
  }
}
/** Below a plane through `p`, whose outside is where `n` points. */
export const half = (p: V3, n: V3): Field => {
  const l = hypot(n[0], n[1], n[2])
  const [a, b, c] = [n[0] / l, n[1] / l, n[2] / l]
  return (x, y, z) => (x - p[0]) * a + (y - p[1]) * b + (z - p[2]) * c
}
/** Turned about x, then y, then z. Columns. */
const turned = ([a, b, c]: [number, number, number]) => {
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)]
  return [
    cb * cc,
    sa * sb * cc - ca * sc,
    ca * sb * cc + sa * sc,
    cb * sc,
    sa * sb * sc + ca * cc,
    ca * sb * sc - sa * cc,
    -sb,
    sa * cb,
    ca * cb,
  ]
}

interface Op {
  f: Field
  c: Array<Op> | null
  k: number
  op: 0 | 1 | 2 | 3
}
type Lump = Field | Clay
/** A lump of it. What is added, cut away or pushed counts in the order it is done. */
export class Clay {
  ops: Array<Op> = []
  /** Where an edge should run clean: corners near by are put exactly on it. */
  rims: Array<Field> = []
  private op(l: Lump, k: number, op: Op['op']) {
    if (l instanceof Clay) {
      const { ops } = l
      this.rims.push(...l.rims)
      this.ops.push({ f: (x, y, z) => run(ops, x, y, z), c: ops, k, op })
    } else {
      this.ops.push({ f: l, c: null, k, op })
    }
    return this
  }
  add(f: Lump, k = 0.02) {
    return this.op(f, k, 0)
  }
  cut(f: Lump, k = 0.01, rim = false) {
    if (rim && typeof f === 'function') {
      this.rims.push(f)
    }
    return this.op(f, k, 1)
  }
  keep(f: Lump, k = 0.01, rim = false) {
    if (rim && typeof f === 'function') {
      this.rims.push(f)
    }
    return this.op(f, k, 2)
  }
  /** Moves the surface: out where `f` is above zero. */
  push(f: Field) {
    return this.op(f, 0, 3)
  }
  both(f: (s: number) => Lump, k = 0.02) {
    return this.add(f(1), k).add(f(-1), k)
  }
  /** All of it as one shape. */
  get field(): Field {
    const { ops } = this
    return (x, y, z) => run(ops, x, y, z)
  }
}
const run = (ops: Array<Op>, x: number, y: number, z: number): number => {
  let d = 1e3
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i]!
    const e = o.c ? run(o.c, x, y, z) : o.f(x, y, z)
    const op = o.op
    if (op === 3) {
      d -= e
      continue
    }
    // Melted together, by hand: this is where all the time goes.
    const k = o.k
    let a = op === 0 ? d : -d
    const b = op === 2 ? -e : e
    const h = k - (a > b ? a - b : b - a)
    a = a < b ? a : b
    if (h > 0) {
      a -= (h * h * 0.25) / k
    }
    d = op === 0 ? a : -a
  }
  return d
}
/** Only what counts within `r` of a point; and how far off it is there. */
let level = 0
const thin = (ops: Array<Op>, x: number, y: number, z: number, r: number): Array<Op> => {
  const l: Array<Op> = []
  const w = r * 2.3
  let d = 1e3
  let i = 0
  while (i < ops.length) {
    const o = ops[i]!
    if (o.op === 0) {
      // What is added one after the other: only the nearest matter.
      let j = i
      const from = l.length
      const es: Array<number> = []
      for (; j < ops.length && ops[j]!.op === 0; j++) {
        const q = ops[j]!
        let e: number
        if (q.c) {
          const c = thin(q.c, x, y, z, r)
          e = level
          l.push(c.length === 1 && c[0]!.op === 0 ? { ...c[0]!, k: q.k } : { f: q.f, c, k: q.k, op: 0 })
        } else {
          e = q.f(x, y, z)
          l.push(q)
        }
        es.push(e)
        d = melt(d, e, q.k)
      }
      let n = from
      for (let q = 0; q < es.length; q++) {
        if (es[q]! - d < l[from + q]!.k + w) {
          l[n++] = l[from + q]!
        }
      }
      l.length = n
      i = j
      continue
    }
    let q = o
    let e: number
    if (o.c) {
      const c = thin(o.c, x, y, z, r)
      e = level
      q = { f: o.f, c, k: o.k, op: o.op }
    } else {
      e = o.f(x, y, z)
    }
    if (o.op === 3) {
      d -= e
      l.push(q)
    } else if (o.op === 1) {
      if (e < w + o.k - d) {
        l.push(q)
      }
      d = -melt(-d, e, o.k)
    } else {
      if (e > d - w - o.k) {
        l.push(q)
      }
      d = -melt(-d, -e, o.k)
    }
    i++
  }
  level = d
  return l
}

export interface Shell {
  p: Float32Array
  n: Float32Array
  i: Uint32Array
}
const B = 3
/** Its skin inside a box, with corners about `cell` apart. Open where the box cuts it, and where it lies well inside something it is `under`. */
export const skin = (clay: Clay, from: V3, to: V3, cell: number, under: Array<Clay> = []): Shell => {
  const N = [0, 1, 2].map((k) => Math.max(1, Math.ceil((to[k]! - from[k]!) / cell / B)))
  const [bx = 0, by = 0, bz = 0] = N
  const [nx = 0, ny = 0, nz = 0] = N.map((n) => n * B + 1)
  const [ox, oy, oz] = from
  const v = new Float32Array(nx * ny * nz)
  const lists = Array.from<Array<Op> | null>({ length: bx * by * bz }).fill(null)
  const live: Array<number> = []
  /** What is this far inside something else is never seen. */
  const DEEP = max(0.007, cell * 1.15)
  const over: Array<Array<Array<Op>>> = []
  // Halves the box again and again, and forgets what is too far off to matter.
  const split = (i: number, j: number, k: number, n: number, ops: Array<Op>) => {
    if (i >= bx || j >= by || k >= bz) {
      return
    }
    const h = n * B * cell * 0.5
    const r = h * 1.7321
    const list = thin(ops, ox + i * B * cell + h, oy + j * B * cell + h, oz + k * B * cell + h, r)
    const on = abs(level) < r * 1.25 + cell * 0.5
    if (on && n > 1) {
      const m = n / 2
      for (let q = 0; q < 8; q++) {
        split(i + (q & 1) * m, j + ((q >> 1) & 1) * m, k + (q >> 2) * m, m, list)
      }
      return
    }
    const [x1, y1, z1] = [
      min(bx, i + n) * B + (i + n >= bx ? 1 : 0),
      min(by, j + n) * B + (j + n >= by ? 1 : 0),
      min(bz, k + n) * B + (k + n >= bz ? 1 : 0),
    ]
    if (on) {
      const q = i + bx * (j + by * k)
      lists[q] = list
      let out = true
      for (const u of under) {
        const l = thin(u.ops, ox + i * B * cell + h, oy + j * B * cell + h, oz + k * B * cell + h, r)
        if (level < -r - DEEP) {
          out = false
        } else if (level < r - DEEP) {
          ;(over[q] ??= []).push(l)
        }
      }
      if (out) {
        live.push(q)
      }
    }
    for (let c = k * B; c < z1; c++) {
      for (let b = j * B; b < y1; b++) {
        for (let a = i * B; a < x1; a++) {
          v[a + nx * (b + ny * c)] = on ? run(list, ox + a * cell, oy + b * cell, oz + c * cell) : level
        }
      }
    }
  }
  let top = 1
  while (top < max(bx, by, bz)) {
    top *= 2
  }
  const start = min(top, 8)
  for (let k = 0; k < bz; k += start) {
    for (let j = 0; j < by; j += start) {
      for (let i = 0; i < bx; i += start) {
        split(i, j, k, start, clay.ops)
      }
    }
  }
  const id = new Int32Array(v.length).fill(-1)
  const p: Array<number> = []
  const n: Array<number> = []
  const at: Array<number> = []
  const e = cell * 0.12
  const { rims } = clay
  let gx = 0,
    gy = 0,
    gz = 1,
    far = 0
  const slope = (l: Array<Op>, X: number, Y: number, Z: number) => {
    const a = run(l, X + e, Y - e, Z - e),
      b = run(l, X - e, Y - e, Z + e),
      c = run(l, X - e, Y + e, Z - e),
      d = run(l, X + e, Y + e, Z + e)
    gx = a - b - c + d
    gy = -a - b + c + d
    gz = -a + b - c + d
    const s = or(sqrt(gx * gx + gy * gy + gz * gz), 1)
    gx /= s
    gy /= s
    gz /= s
    far = ((a + b + c + d) / 4) * min(1.6, (4 * e) / s)
  }
  live.sort((a, b) => a - b)
  const offs = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]
  for (const block of live) {
    const list = lists[block]!
    const above = over[block]
    const [i0, j0, k0] = [(block % bx) * B, (Math.floor(block / bx) % by) * B, Math.floor(block / bx / by) * B]
    for (let k = k0; k < k0 + B; k++) {
      for (let j = j0; j < j0 + B; j++) {
        for (let i = i0; i < i0 + B; i++) {
          const q = i + nx * (j + ny * k)
          let m = 0
          for (let c = 0; c < 8; c++) {
            if (v[q + offs[c]!]! < 0) {
              m |= 1 << c
            }
          }
          if (m === 0 || m === 255) {
            continue
          }
          let s = 0,
            x = 0,
            y = 0,
            z = 0
          for (let c = 0; c < 8; c++) {
            for (let a = 0; a < 3; a++) {
              if ((c & (1 << a)) !== 0) {
                continue
              }
              const d = c | (1 << a)
              if (((m >> c) & 1) === ((m >> d) & 1)) {
                continue
              }
              const f = v[q + offs[c]!]!,
                g = v[q + offs[d]!]!
              const t = f / (f - g)
              x += (c & 1) + (a === 0 ? t : 0)
              y += ((c >> 1) & 1) + (a === 1 ? t : 0)
              z += (c >> 2) + (a === 2 ? t : 0)
              s++
            }
          }
          let X = ox + (i + x / s) * cell,
            Y = oy + (j + y / s) * cell,
            Z = oz + (k + z / s) * cell
          const most = cell * 0.6
          for (let r = 0; r < 2; r++) {
            slope(list, X, Y, Z)
            const w = far < -most ? -most : far > most ? most : far
            X -= gx * w
            Y -= gy * w
            Z -= gz * w
          }
          for (const rim of rims) {
            if (abs(rim(X, Y, Z)) > cell * 0.62) {
              continue
            }
            const [X0, Y0, Z0] = [X, Y, Z]
            for (let r = 0; r < 3; r++) {
              const d = rim(X, Y, Z) + 0.0012
              let a = rim(X + e, Y, Z) - rim(X - e, Y, Z),
                b = rim(X, Y + e, Z) - rim(X, Y - e, Z),
                c = rim(X, Y, Z + e) - rim(X, Y, Z - e)
              const l = or(sqrt(a * a + b * b + c * c), 1)
              a /= l
              b /= l
              c /= l
              X -= a * d
              Y -= b * d
              Z -= c * d
              slope(list, X, Y, Z)
              const w = far < -most ? -most : far > most ? most : far
              X -= gx * w
              Y -= gy * w
              Z -= gz * w
            }
            // Where two edges fight over it, it may as well stay.
            if ((X - X0) ** 2 + (Y - Y0) ** 2 + (Z - Z0) ** 2 > cell * cell * 1.4) {
              X = X0
              Y = Y0
              Z = Z0
            }
            break
          }
          if (above?.some((l) => run(l, X, Y, Z) < -DEEP)) {
            continue
          }
          slope(list, X, Y, Z)
          id[q] = p.length / 3
          p.push(X, Y, Z)
          n.push(gx, gy, gz)
          at.push(q)
        }
      }
    }
  }
  const f: Array<number> = []
  const face = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) {
      return
    }
    const near = (s: number, t: number) =>
      (p[s * 3]! - p[t * 3]!) ** 2 + (p[s * 3 + 1]! - p[t * 3 + 1]!) ** 2 + (p[s * 3 + 2]! - p[t * 3 + 2]!) ** 2
    if (near(a, c) <= near(b, d)) {
      if (flip) {
        f.push(a, b, c, a, c, d)
      } else {
        f.push(a, c, b, a, d, c)
      }
    } else {
      if (flip) {
        f.push(a, b, d, b, c, d)
      } else {
        f.push(a, d, b, b, d, c)
      }
    }
  }
  const [sy, sz] = [nx, nx * ny]
  for (let w = 0; w < at.length; w++) {
    const q = at[w]!
    const i = q % nx,
      j = Math.floor(q / nx) % ny,
      k = Math.floor(q / nx / ny)
    const a = v[q]! < 0
    if (j !== 0 && k !== 0 && a !== v[q + 1]! < 0) {
      face(id[q]!, id[q - sy]!, id[q - sy - sz]!, id[q - sz]!, a)
    }
    if (i !== 0 && k !== 0 && a !== v[q + sy]! < 0) {
      face(id[q]!, id[q - sz]!, id[q - 1 - sz]!, id[q - 1]!, a)
    }
    if (i !== 0 && j !== 0 && a !== v[q + sz]! < 0) {
      face(id[q]!, id[q - 1]!, id[q - 1 - sy]!, id[q - sy]!, a)
    }
  }
  return { p: new Float32Array(p), n: new Float32Array(n), i: new Uint32Array(f) }
}
