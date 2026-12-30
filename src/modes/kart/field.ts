// A box of numbers over space (a distance or density field) and the blurs that make one from the part.
import { must } from '../../core/must'
import type { Vector3 } from 'three'
import type { Part } from '../../core/part'
import { voxelize } from '../../core/voxels'

/** A box of numbers over space, read with trilinear interpolation. */
export class Field {
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly h: number
  readonly o: Vector3
  readonly v: Float32Array
  constructor(nx: number, ny: number, nz: number, h: number, o: Vector3, v: Float32Array) {
    this.nx = nx
    this.ny = ny
    this.nz = nz
    this.h = h
    this.o = o
    this.v = v
  }
  at(x: number, y: number, z: number) {
    const { nx, ny, nz, h, o, v } = this
    const fx = Math.min(nx - 1.001, Math.max(0, (x - o.x) / h - 0.5))
    const fy = Math.min(ny - 1.001, Math.max(0, (y - o.y) / h - 0.5))
    const fz = Math.min(nz - 1.001, Math.max(0, (z - o.z) / h - 0.5))
    const i = fx | 0
    const j = fy | 0
    const k = fz | 0
    const a = fx - i
    const b = fy - j
    const c = fz - k
    const p = i + nx * (j + ny * k)
    const q = p + nx * ny
    const lo = (v[p]! * (1 - a) + v[p + 1]! * a) * (1 - b) + (v[p + nx]! * (1 - a) + v[p + nx + 1]! * a) * b
    const hi = (v[q]! * (1 - a) + v[q + 1]! * a) * (1 - b) + (v[q + nx]! * (1 - a) + v[q + nx + 1]! * a) * b
    return lo * (1 - c) + hi * c
  }
  read(p: Vector3) {
    return this.at(p.x, p.y, p.z)
  }
  /** Unit direction of steepest increase. */
  gradient(p: Vector3, out: Vector3, e = this.h) {
    out.set(
      this.at(p.x + e, p.y, p.z) - this.at(p.x - e, p.y, p.z),
      this.at(p.x, p.y + e, p.z) - this.at(p.x, p.y - e, p.z),
      this.at(p.x, p.y, p.z + e) - this.at(p.x, p.y, p.z - e),
    )
    const l = out.length()
    return l > 1e-6 ? out.divideScalar(l) : out.set(0, 0, 1)
  }
}

/** Distance in cells to the nearest cell where `mask` is `want` (Felzenszwalb and Huttenlocher). */
const edt = (mask: Uint8Array, want: number, nx: number, ny: number, nz: number) => {
  const INF = 1e12
  const g = new Float32Array(mask.length)
  for (let i = 0; i < g.length; i++) {
    g[i] = mask[i] === want ? 0 : INF
  }
  const m = Math.max(nx, ny, nz)
  const f = new Float64Array(m)
  const d = new Float64Array(m)
  const v = new Int32Array(m)
  const z = new Float64Array(m + 1)
  const line = (start: number, stride: number, n: number) => {
    let any = false
    for (let q = 0; q < n; q++) {
      f[q] = g[start + q * stride]!
      if (f[q]! < INF) {
        any = true
      }
    }
    if (!any) {
      return
    }
    let k = 0
    v[0] = 0
    z[0] = -INF
    z[1] = INF
    for (let q = 1; q < n; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
      while (s <= z[k]!) {
        k--
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
      }
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = INF
    }
    k = 0
    for (let q = 0; q < n; q++) {
      while (z[k + 1]! < q) {
        k++
      }
      d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!
    }
    for (let q = 0; q < n; q++) {
      g[start + q * stride] = d[q]!
    }
  }
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      line(nx * (j + ny * k), 1, nx)
    }
  }
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      line(i + nx * ny * k, nx, ny)
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      line(i + nx * j, nx * ny, nz)
    }
  }
  for (let i = 0; i < g.length; i++) {
    g[i] = Math.sqrt(g[i]!)
  }
  return g
}

/** Three box blurs of radius `r` cells along each axis: close to a Gaussian. */
const blur = (v: Float32Array, r: number, nx: number, ny: number, nz: number, rounds = 2) => {
  let a = v
  let b: Float32Array = new Float32Array(v.length)
  const w = 1 / (2 * r + 1)
  const pass = (stride: number, n: number, starts: () => Generator<number>) => {
    for (const s of starts()) {
      let sum = 0
      for (let q = -r; q <= r; q++) {
        sum += a[s + Math.min(n - 1, Math.max(0, q)) * stride]!
      }
      for (let q = 0; q < n; q++) {
        b[s + q * stride] = sum * w
        sum += a[s + Math.min(n - 1, q + r + 1) * stride]! - a[s + Math.max(0, q - r) * stride]!
      }
    }
    ;[a, b] = [b, a]
  }
  for (let t = 0; t < rounds; t++) {
    pass(1, nx, function* () {
      for (let k = 0; k < nz; k++) {
        for (let j = 0; j < ny; j++) {
          yield nx * (j + ny * k)
        }
      }
    })
    pass(nx, ny, function* () {
      for (let k = 0; k < nz; k++) {
        for (let i = 0; i < nx; i++) {
          yield i + nx * ny * k
        }
      }
    })
    pass(nx * ny, nz, function* () {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          yield i + nx * j
        }
      }
    })
  }
  return a
}

/**
 * `solid`: signed distance to the part (outside positive), for the camera.
 * `road`: distance to the part after a ball of radius `ball` has rolled all over it, blurred: corners become
 * ramps, slots and holes too narrow for a road are filled in, and sealed cavities do not exist.
 */
export const makeFields = (part: Part, ball: number) => {
  const pad = 26
  const h = Math.max(
    1.1,
    Math.cbrt(((part.size.x + 2 * pad) * (part.size.y + 2 * pad) * (part.size.z + 2 * pad)) / 2.2e6),
  )
  const { nx, ny, nz, origin, solid } = voxelize(part, h, Math.ceil(pad / h))
  // Air that cannot be reached from outside counts as solid.
  const open = new Uint8Array(solid.length)
  const stack = [0]
  open[0] = 1
  while (stack.length !== 0) {
    const p = must(stack.pop())
    const i = p % nx
    const j = ((p / nx) | 0) % ny
    const k = (p / (nx * ny)) | 0
    const go = (q: number) => {
      if ((open[q] ?? 0) === 0 && (solid[q] ?? 0) === 0) {
        open[q] = 1
        stack.push(q)
      }
    }
    if (i > 0) {
      go(p - 1)
    }
    if (i < nx - 1) {
      go(p + 1)
    }
    if (j > 0) {
      go(p - nx)
    }
    if (j < ny - 1) {
      go(p + nx)
    }
    if (k > 0) {
      go(p - nx * ny)
    }
    if (k < nz - 1) {
      go(p + nx * ny)
    }
  }
  const out = edt(open, 0, nx, ny, nz)
  const inside = edt(open, 1, nx, ny, nz)
  const signed = new Float32Array(out.length)
  const far = new Uint8Array(out.length)
  for (let i = 0; i < out.length; i++) {
    signed[i] = ((open[i] ?? 0) !== 0 ? out[i]! - 0.5 : 0.5 - inside[i]!) * h
    far[i] = signed[i]! >= ball ? 1 : 0
  }
  const back = edt(far, 1, nx, ny, nz)
  const rolled = new Float32Array(out.length)
  for (let i = 0; i < out.length; i++) {
    rolled[i] = (far[i] ?? 0) !== 0 ? signed[i]! : ball - back[i]! * h
  }
  const road = blur(rolled, Math.max(1, Math.round(1.6 / h)), nx, ny, nz)
  return {
    solid: new Field(nx, ny, nz, h, origin, blur(signed, 1, nx, ny, nz, 1)),
    road: new Field(nx, ny, nz, h, origin, road),
  }
}
