import { must, or } from '../../core/must'
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4 } from 'three'
import { edgeTable, triTable } from 'three/examples/jsm/objects/MarchingCubes.js'
import { detail, type XYZ } from './kit'

/*
 * Soft bodies: parts blended into one skin with a smooth minimum of distance fields, cut into triangles with marching
 * cubes. Normals come from the field, so they are smooth everywhere; colours are blended where parts meet.
 */

export interface Blob {
  /** An ellipsoid at `a` (radii `r`, turned by `rot`), or, with `b`, a tapered capsule from `a` (radius `r`) to `b` (radius `r2`). */
  a: XYZ
  b?: XYZ
  r: number | XYZ
  r2?: number
  rot?: XYZ
  color: string | ((x: number, y: number, z: number) => Color)
  /** How softly it joins what is before it; a bigger number is a wider fillet. */
  k?: number
  /** Takes away from the skin instead of adding. */
  cut?: boolean
  /** Only paints where it is near, without changing the shape. */
  paint?: boolean
  /** Glow (1 is as bright as its colour) and shine (negative: shinier, positive: duller). */
  mat?: [number, number]
  /** How far it sways at each end of a capsule (0 stiff, 1 loose). */
  sway?: [number, number]
}
interface Part {
  blob: Blob
  at: Float32Array
  inv: Float32Array | null
  rad: XYZ
  color: Color | null
  fn: ((x: number, y: number, z: number) => Color) | null
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const parts = (list: Array<Blob>): Array<Part> =>
  list.map((blob) => {
    const e = new Matrix4().makeRotationFromEuler(new Euler(...(blob.rot ?? [0, 0, 0])))
    return {
      blob,
      at: Float32Array.from([...blob.a, ...(blob.b ?? blob.a)]),
      inv: blob.rot ? Float32Array.from(e.clone().invert().elements) : null,
      rad: typeof blob.r === 'number' ? [blob.r, blob.r, blob.r] : blob.r,
      color: typeof blob.color === 'string' ? new Color(blob.color) : null,
      fn: typeof blob.color === 'string' ? null : blob.color,
    }
  })
const roundCone = (px: number, py: number, pz: number, a: Float32Array, r1: number, r2: number) => {
  const bx = a[3]! - a[0]!,
    by = a[4]! - a[1]!,
    bz = a[5]! - a[2]!
  const l2 = bx * bx + by * by + bz * bz
  const rr = r1 - r2
  const a2 = l2 - rr * rr
  const il2 = 1 / l2
  const qx = px - a[0]!,
    qy = py - a[1]!,
    qz = pz - a[2]!
  const y = qx * bx + qy * by + qz * bz
  const z = y - l2
  const wx = qx * l2 - bx * y,
    wy = qy * l2 - by * y,
    wz = qz * l2 - bz * y
  const x2 = wx * wx + wy * wy + wz * wz
  const y2 = y * y * l2
  const z2 = z * z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(z) * a2 * z2 > k) {
    return Math.sqrt(x2 + z2) * il2 - r2
  }
  if (Math.sign(y) * a2 * y2 < k) {
    return Math.sqrt(x2 + y2) * il2 - r1
  }
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
}
const ellipsoid = (px: number, py: number, pz: number, t: Part) => {
  let x = px - t.at[0]!,
    y = py - t.at[1]!,
    z = pz - t.at[2]!
  const m = t.inv
  if (m) {
    ;[x, y, z] = [
      m[0]! * x + m[4]! * y + m[8]! * z,
      m[1]! * x + m[5]! * y + m[9]! * z,
      m[2]! * x + m[6]! * y + m[10]! * z,
    ]
  }
  const [rx, ry, rz] = t.rad
  const k0 = Math.hypot(x / rx, y / ry, z / rz)
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz))
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}
const one = (x: number, y: number, z: number, t: Part) =>
  t.blob.b ? roundCone(x, y, z, t.at, t.rad[0], t.blob.r2 ?? t.rad[0]) : ellipsoid(x, y, z, t)
const BASE_K = 0.06
const field = (list: Array<Part>, x: number, y: number, z: number) => {
  let d = 1e9
  for (const t of list) {
    if (t.blob.paint) {
      continue
    }
    const v = one(x, y, z, t)
    const k = t.blob.k ?? BASE_K
    d = t.blob.cut ? -smin(-d, v, k) : d > 1e8 ? v : smin(d, v, k)
  }
  return d
}

/** `h` is the size of one cell: the smaller, the smoother and the heavier. `hip` goes to every vertex (see POSE). */
export const skin = (shapes: Array<Blob>, h = 0.025, hip = 0, soft = BASE_K): BufferGeometry => {
  // Coarser for the crowd, finer for a portrait.
  h /= detail.k
  const list = parts(shapes.map((b) => ({ k: soft, ...b })))
  const lo = [1e9, 1e9, 1e9]
  const hi = [-1e9, -1e9, -1e9]
  for (const t of list) {
    if (t.blob.paint || t.blob.cut) {
      continue
    }
    const m = Math.max(...t.rad, t.blob.r2 ?? 0) + (t.blob.k ?? BASE_K) * 0.6 + h * 2
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, t.at[i]! - m, t.at[i + 3]! - m)
      hi[i] = Math.max(hi[i]!, t.at[i]! + m, t.at[i + 3]! + m)
    }
  }
  const [nx = 0, ny = 0, nz = 0] = [0, 1, 2].map((i) => Math.ceil((hi[i]! - lo[i]!) / h) + 1)
  const f = new Float32Array(nx * ny * nz)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        f[at(i, j, k)] = field(list, lo[0]! + i * h, lo[1]! + j * h, lo[2]! + k * h)
      }
    }
  }
  const pos: Array<number> = []
  const nor: Array<number> = []
  const col: Array<number> = []
  const mat: Array<number> = []
  const index: Array<number> = []
  const made = new Map<number, number>()
  const e = h * 0.5
  const c = new Color()
  const vertex = (i0: number, j0: number, k0: number, axis: number) => {
    const key = at(i0, j0, k0) * 3 + axis
    const have = made.get(key)
    if (have !== undefined) {
      return have
    }
    const [i1, j1, k1] = [i0 + (axis === 0 ? 1 : 0), j0 + (axis === 1 ? 1 : 0), k0 + (axis === 2 ? 1 : 0)]
    const [f0, f1] = [f[at(i0, j0, k0)]!, f[at(i1, j1, k1)]!]
    const t = f0 / (f0 - f1)
    let x = lo[0]! + (i0 + (i1 - i0) * t) * h
    let y = lo[1]! + (j0 + (j1 - j0) * t) * h
    let z = lo[2]! + (k0 + (k1 - k0) * t) * h
    const grad = (px: number, py: number, pz: number) => {
      const g: XYZ = [
        field(list, px + e, py, pz) - field(list, px - e, py, pz),
        field(list, px, py + e, pz) - field(list, px, py - e, pz),
        field(list, px, py, pz + e) - field(list, px, py, pz - e),
      ]
      const l = or(Math.hypot(...g), 1)
      return [g[0] / l, g[1] / l, g[2] / l, l] as const
    }
    // One step to the real surface.
    const d = field(list, x, y, z)
    const g = grad(x, y, z)
    x -= g[0] * d
    y -= g[1] * d
    z -= g[2] * d
    const n = grad(x, y, z)
    // What is nearest, and what is near: colour and finish.
    const ds = list.map((t) => (t.blob.cut ? 1e9 : one(x, y, z, t)))
    const near = Math.min(...ds)
    let [sr, sg, sb, se, sh, sy, wsum] = [0, 0, 0, 0, 0, 0, 0]
    list.forEach((t, q) => {
      if (t.blob.cut) {
        return
      }
      const w = t.blob.paint
        ? Math.exp(-Math.max(0, ds[q]!) / ((t.blob.k ?? 0.012) * 0.7 + 0.002)) * 2
        : Math.exp(-(ds[q]! - near) / ((t.blob.k ?? BASE_K) * 0.16 + 0.003))
      const col = t.color ?? must(t.fn, 'fn')(x, y, z)
      sr += col.r * w
      sg += col.g * w
      sb += col.b * w
      se += (t.blob.mat?.[0] ?? 0) * w
      sh += (t.blob.mat?.[1] ?? 0) * w
      if (t.blob.sway && t.blob.b) {
        const bx = t.at[3]! - t.at[0]!,
          by = t.at[4]! - t.at[1]!,
          bz = t.at[5]! - t.at[2]!
        const u = Math.max(
          0,
          Math.min(
            1,
            ((x - t.at[0]!) * bx + (y - t.at[1]!) * by + (z - t.at[2]!) * bz) / (bx * bx + by * by + bz * bz),
          ),
        )
        sy += (t.blob.sway[0] + (t.blob.sway[1] - t.blob.sway[0]) * u) * w
      }
      wsum += w
    })
    c.setRGB(sr / wsum, sg / wsum, sb / wsum)
    const id = pos.length / 3
    pos.push(x, y, z)
    nor.push(n[0], n[1], n[2])
    col.push(c.r, c.g, c.b)
    mat.push(se / wsum, sh / wsum, hip, sy / wsum)
    made.set(key, id)
    return id
  }
  // The corners and edges of a cube, as in the tables.
  const C = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ]
  const E = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ]
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let cube = 0
        for (let q = 0; q < 8; q++) {
          if (f[at(i + C[q]![0]!, j + C[q]![1]!, k + C[q]![2]!)]! < 0) {
            cube |= 1 << q
          }
        }
        if ((edgeTable[cube] ?? 0) === 0) {
          continue
        }
        const ids: Array<number> = []
        for (let q = 0; q < 12; q++) {
          if ((edgeTable[cube]! & (1 << q)) === 0) {
            continue
          }
          const [a = 0, b = 0] = E[q]!
          // The edge belongs to the lower corner and runs along one axis.
          const lower = C[a]![0]! + C[a]![1]! + C[a]![2]! < C[b]![0]! + C[b]![1]! + C[b]![2]! ? a : b
          const axis = C[a]![0] !== C[b]![0] ? 0 : C[a]![1] !== C[b]![1] ? 1 : 2
          ids[q] = vertex(i + C[lower]![0]!, j + C[lower]![1]!, k + C[lower]![2]!, axis)
        }
        for (let q = 0; triTable[cube * 16 + q] !== -1; q += 3) {
          const [a = 0, b = 0, d = 0] = [0, 1, 2].map((s) => ids[triTable[cube * 16 + q + s]!])
          if (a === b || b === d || a === d) {
            continue
          }
          // Winding follows the normals.
          const [ax, ay, az] = [
            pos[b * 3]! - pos[a * 3]!,
            pos[b * 3 + 1]! - pos[a * 3 + 1]!,
            pos[b * 3 + 2]! - pos[a * 3 + 2]!,
          ]
          const [bx, by, bz] = [
            pos[d * 3]! - pos[a * 3]!,
            pos[d * 3 + 1]! - pos[a * 3 + 1]!,
            pos[d * 3 + 2]! - pos[a * 3 + 2]!,
          ]
          const n =
            (ay * bz - az * by) * (nor[a * 3]! + nor[b * 3]! + nor[d * 3]!) +
            (az * bx - ax * bz) * (nor[a * 3 + 1]! + nor[b * 3 + 1]! + nor[d * 3 + 1]!) +
            (ax * by - ay * bx) * (nor[a * 3 + 2]! + nor[b * 3 + 2]! + nor[d * 3 + 2]!)
          index.push(...(n < 0 ? [a, d, b] : [a, b, d]))
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.setAttribute('aMat', new BufferAttribute(new Float32Array(mat), 4))
  g.setIndex(index)
  return g
}
