// What the park gives the renderer: the poured concrete as a mesh, and the field as a texture for the shaders.

import { must } from '../../core/must'
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three'
import type { Field } from './field'

/** The poured concrete: where the field's surface stands clear of the bare part. Thin smears and hole plugs are left out. */
export const concreteGeometry = (field: Field, minThickness = 1.7) => {
  const { nx, ny, nz, cell, origin, data, bare } = field
  const plane = nx * ny
  const count = plane * nz
  // Keep only pours that are thick somewhere.
  const label = new Int32Array(count)
  const keep = new Uint8Array(count)
  const stack: Array<number> = []
  const poured = (i: number) => data[i]! < 0.5 && bare[i]! > -0.6 && data[i]! > -20
  let id = 0
  for (let i = plane * 2; i < count - plane; i++) {
    if ((label[i] ?? 0) !== 0 || !poured(i)) {
      continue
    }
    id++
    const cells: Array<number> = []
    let thick = 0
    stack.push(i)
    label[i] = id
    while (stack.length !== 0) {
      const c = must(stack.pop())
      cells.push(c)
      if (data[c]! < 0) {
        thick = Math.max(thick, bare[c]!)
      }
      for (const o of [1, -1, nx, -nx, plane, -plane]) {
        const j = c + o
        if (j < 0 || j >= count || (label[j] ?? 0) !== 0 || !poured(j)) {
          continue
        }
        label[j] = id
        stack.push(j)
      }
    }
    if (thick > minThickness) {
      for (const c of cells) {
        keep[c] = 1
      }
    }
  }
  // Surface nets.
  const vertex = new Int32Array(count).fill(-1)
  const positions: Array<number> = []
  const normals: Array<number> = []
  const index: Array<number> = []
  const pour: Array<number> = []
  const corner = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1]
  const edges = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]
  const v = new Vector3()
  const n = new Vector3()
  const cellVertex = (i: number) => {
    if (vertex[i]! >= 0) {
      return vertex[i]!
    }
    v.set(0, 0, 0)
    let hits = 0
    for (let e = 0; e < 24; e += 2) {
      const a = data[i + corner[edges[e]!]!]!
      const b = data[i + corner[edges[e + 1]!]!]!
      if (a > 0 === b > 0) {
        continue
      }
      const t = a / (a - b)
      const A = edges[e]!
      const B = edges[e + 1]!
      v.x += (A & 1) + ((B & 1) - (A & 1)) * t
      v.y += ((A >> 1) & 1) + (((B >> 1) & 1) - ((A >> 1) & 1)) * t
      v.z += (A >> 2) + ((B >> 2) - (A >> 2)) * t
      hits++
    }
    v.divideScalar(hits !== 0 ? hits : 1)
    v.x = origin.x + ((i % nx) + v.x) * cell
    v.y = origin.y + ((((i / nx) | 0) % ny) + v.y) * cell
    v.z = origin.z + (((i / plane) | 0) + v.z) * cell
    field.normal(v, n)
    v.addScaledVector(n, -field.at(v))
    positions.push(v.x, v.y, v.z)
    normals.push(n.x, n.y, n.z)
    pour.push(field.bareAt(v))
    return (vertex[i] = positions.length / 3 - 1)
  }
  for (let i = plane * 2; i < count - plane * 2; i++) {
    const x = i % nx
    const y = ((i / nx) | 0) % ny
    if (x < 2 || x > nx - 3 || y < 2 || y > ny - 3) {
      continue
    }
    const inside = data[i]! <= 0
    for (const [o, a, b] of [
      [1, nx, plane],
      [nx, plane, 1],
      [plane, 1, nx],
    ] as const) {
      const j = i + o
      if (data[j]! <= 0 === inside || !((keep[i] ?? 0) !== 0 || (keep[j] ?? 0) !== 0)) {
        continue
      }
      const q = [i - a - b, i - b, i, i - a].map(cellVertex)
      // Where nothing was poured the part shows itself.
      if (q.every((n) => pour[n]! < 0.04)) {
        continue
      }
      if (inside) {
        index.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!)
      } else {
        index.push(q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!)
      }
    }
  }
  // Thinner than this and the part below wears the same colors, with a sharper edge: cut it off right there.
  const THIN = 0.3
  const cuts = new Map<number, number>()
  const cut = (a: number, b: number) => {
    const key = a < b ? a * vertices + b : b * vertices + a
    const known = cuts.get(key)
    if (known !== undefined) {
      return known
    }
    const t = (THIN - pour[a]!) / (pour[b]! - pour[a]!)
    for (const list of [positions, normals]) {
      for (let i = 0; i < 3; i++) {
        list.push(list[a * 3 + i]! + (list[b * 3 + i]! - list[a * 3 + i]!) * t)
      }
    }
    const at = positions.length / 3 - 1
    cuts.set(key, at)
    return at
  }
  const vertices = pour.length
  const left: Array<number> = []
  for (let i = 0; i < index.length; i += 3) {
    const kept: Array<number> = []
    for (let j = 0; j < 3; j++) {
      const a = index[i + j]!
      const b = index[i + ((j + 1) % 3)]!
      if (pour[a]! >= THIN) {
        kept.push(a)
      }
      if (pour[a]! >= THIN !== pour[b]! >= THIN) {
        kept.push(cut(a, b))
      }
    }
    for (let j = 2; j < kept.length; j++) {
      left.push(kept[0]!, kept[j - 1]!, kept[j]!)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setIndex(left)
  return geometry
}

/**
 * What the shaders know about the park, per grid node: the field, the distance to bare surfaces, how built-up the
 * neighbourhood is (for soft shade), and the pour radius. Plus the matrix from park space to texture space.
 */
export const fieldTexture = (field: Field) => {
  const { nx, ny, nz, cell, origin, data, open, radius } = field
  const count = data.length
  const plane = nx * ny
  // Two box blurs along each axis of "is it solid", with running sums. Every one goes through memory in order.
  let from = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    from[i] = data[i]! <= 0 ? 1 : 0
  }
  const r = Math.max(2, Math.round(4.2 / cell))
  const share = 1 / (2 * r + 1)
  /** `n` strips of `step` numbers side by side, block after block. */
  const blur = (n: number, step: number) => {
    const block = n * step
    for (let pass = 0; pass < 2; pass++) {
      const to = new Float32Array(count)
      const sum = new Float64Array(step)
      for (let base = 0; base < count; base += block) {
        for (let i = 0; i < step; i++) {
          sum[i] = from[base + i]! * (r + 1)
          for (let s = 1; s <= r; s++) {
            sum[i]! += from[base + Math.min(n - 1, s) * step + i]!
          }
        }
        for (let s = 0; s < n; s++) {
          const at = base + s * step
          const next = base + Math.min(n - 1, s + r + 1) * step
          const old = base + Math.max(0, s - r) * step
          for (let i = 0; i < step; i++) {
            const t = sum[i]!
            to[at + i] = t * share
            sum[i] = t + from[next + i]! - from[old + i]!
          }
        }
      }
      from = to
    }
  }
  blur(nx, 1)
  blur(ny, nx)
  blur(nz, plane)
  const bytes = new Uint8Array(count * 4)
  const byte = (x: number) => Math.min(255, Math.max(0, x))
  for (let i = 0; i < count; i++) {
    bytes[i * 4] = byte((data[i]! + 4) * 16)
    bytes[i * 4 + 1] = byte((open[i]! + 1) * 32)
    bytes[i * 4 + 2] = byte(from[i]! * 255)
    bytes[i * 4 + 3] = byte(radius[i % plane]! * 32)
  }
  const matrix = new Matrix4()
    .makeScale(1 / (nx * cell), 1 / (ny * cell), 1 / (nz * cell))
    .multiply(new Matrix4().makeTranslation(-origin.x + cell / 2, -origin.y + cell / 2, -origin.z + cell / 2))
  return { bytes, matrix }
}
