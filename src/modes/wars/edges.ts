import type { PartModel } from '@toolpath/viewer'
import { BufferAttribute, BufferGeometry } from 'three'
import { floatsOf } from './maths'

/** Where a region comes from: the one it was split off, if it was. */
const originOf = (split: number | null | undefined, idx: number) => split ?? idx

/**
 * The lines between regions: the same ones as `regionEdgesGeometry`, with numbers instead of text to tell the corners
 * apart. That one holds the loading screen up for a quarter of a second in Firefox.
 */
export const edgesOf = (geometry: BufferGeometry, model: PartModel) => {
  const at = floatsOf(geometry.getAttribute('position'))
  const n = at.length / 3
  const region = new Int32Array(n / 3).fill(-1)
  for (const { triangles, splitOrigin, idx } of model.regions) {
    region.fill(originOf(splitOrigin, idx), triangles.start, Math.min(triangles.end, region.length))
  }

  // Every corner by its place.
  const size = 2 ** Math.ceil(Math.log2(n * 2))
  const table = new Int32Array(size)
  const plain = Float32Array.from(at, (x) => x + 0)
  const bits = new Uint32Array(plain.buffer)
  const id = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const o = i * 3
    let h = Math.imul(bits[o]!, 73856093) ^ Math.imul(bits[o + 1]!, 19349663) ^ Math.imul(bits[o + 2]!, 83492791)
    h = (h ^ (h >>> 15)) & (size - 1)
    for (;;) {
      const was = table[h]! - 1
      if (was < 0) {
        table[h] = i + 1
        id[i] = i
        break
      }
      if (bits[was * 3] === bits[o] && bits[was * 3 + 1] === bits[o + 1] && bits[was * 3 + 2] === bits[o + 2]) {
        id[i] = was
        break
      }
      h = (h + 1) & (size - 1)
    }
  }

  // Every side of every triangle, by its two corners. `inside` once the same region was on both sides of it.
  const seen = new Map<number, number>()
  const inside = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const a = id[i]!
    const b = id[i % 3 === 2 ? i - 2 : i + 1]!
    const key = a < b ? a * n + b : b * n + a
    const first = seen.get(key)
    if (first === undefined) {
      seen.set(key, i)
    } else {
      inside[first] = region[(first / 3) | 0] === region[(i / 3) | 0] ? 1 : 0
    }
  }
  const out = new Float32Array(seen.size * 6)
  let o = 0
  for (const i of seen.values()) {
    if ((inside[i] ?? 0) !== 0) {
      continue
    }
    for (const c of [i, i % 3 === 2 ? i - 2 : i + 1]) {
      for (let k = 0; k < 3; k++) {
        out[o++] = at[c * 3 + k]!
      }
    }
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(out.slice(0, o), 3))
}
