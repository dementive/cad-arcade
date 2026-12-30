/** What the solid is built from: the kinds of surface, how a mesh is told apart by name, and the triangle pile they are collected in. */

import type { What } from './solid'
import { type BufferGeometry, Vector3 } from 'three'

export const NAMES: ReadonlyArray<What> = [
  'metal',
  'street',
  'paving',
  'grass',
  'soil',
  'country',
  'deck',
  'bridge',
  'house',
  'built',
  'roof',
  'sign',
  'trunk',
  'leaves',
  'water',
]
export const no = (w: What) => NAMES.indexOf(w)
export const LEAVES = no('leaves')
/** What a plate is made of, by its number in ground.ts. */
export const PLATE = (k: number): What =>
  k === 1 || k === 9 ? 'street' : k === 3 ? 'grass' : k === 5 || k === 7 || k === 11 ? 'soil' : 'paving'
/** Shapes with a way through them: when they are big they are kept corner by corner. */
export const HOLLOW = /^(ring|arch|gate|wheel|horn|bough|curl|shell|saddle|sag|sail|ruin|hood)$/
/** How far up the leaves of a tree begin, how wide they are for its box, and how much of that is left at the top. */
export const CROWN: Record<string, [number, number, number]> = {
  clump: [0, 0.4, 0.7],
  crown: [0.3, 0.38, 0.6],
  column: [0.1, 0.36, 0.5],
  cone: [0.12, 0.36, 0.1],
  fronds: [0.72, 0.4, 0.7],
  tuft: [0, 0.3, 0.8],
  rosette: [0, 0.3, 0.7],
  leaves: [0.3, 0.35, 0.8],
  strands: [0.25, 0.4, 0.6],
  street: [0.42, 0.42, 0.6],
}

/** A list of numbers that grows. */
export class Pile {
  a: Float32Array
  n = 0
  constructor(room: number) {
    this.a = new Float32Array(room)
  }
  need(k: number) {
    if (this.n + k > this.a.length) {
      const b = new Float32Array(Math.max(this.a.length * 2, this.n + k))
      b.set(this.a.subarray(0, this.n))
      this.a = b
    }
  }
}

/** The planes that hold a shape of the kit in, in its own measure. */
export const planesOf = (g: BufferGeometry) => {
  const p = g.getAttribute('position')
  const at = (k: number) => (g.index ? g.index.getX(k) : k)
  const corners = g.index ? g.index.count : p.count
  const normals: Array<[number, number, number]> = []
  const add = (x: number, y: number, z: number, near: number) => {
    if (!normals.some((q) => q[0] * x + q[1] * y + q[2] * z > near)) {
      normals.push([x, y, z])
    }
  }
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < corners && normals.length < 13; i += 3) {
    a.fromBufferAttribute(p, at(i))
    b.fromBufferAttribute(p, at(i + 1)).sub(a)
    c.fromBufferAttribute(p, at(i + 2)).sub(a)
    b.cross(c)
    if (b.length() > 1e-6) {
      b.normalize()
      add(b.x, b.y, b.z, 0.995)
    }
  }
  if (normals.length > 12) {
    normals.length = 0
    for (let k = 0; k < 8; k++) {
      const [x, y] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]
      normals.push([x, y, 0], [x * 0.7071, y * 0.7071, 0.7071])
      if (k % 2 !== 0) {
        normals.push([x * 0.7071, y * 0.7071, -0.7071])
      }
    }
  }
  add(0, 0, 1, 0.999)
  add(0, 0, -1, 0.999)
  return normals.map((n) => {
    let d = -Infinity
    for (let i = 0; i < p.count; i++) {
      d = Math.max(d, n[0] * p.getX(i) + n[1] * p.getY(i) + n[2] * p.getZ(i))
    }
    return [...n, d] satisfies [number, number, number, number]
  })
}

export const LEAF = 3
export const BINS = 10
