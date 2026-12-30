import { BufferAttribute, BufferGeometry, type InterleavedBufferAttribute } from 'three'

const listOf = (a: BufferAttribute | InterleavedBufferAttribute | undefined, name: string) => {
  if (!(a instanceof BufferAttribute) || a.normalized) {
    throw new Error(`Cannot fuse ${name}`)
  }
  const { array, itemSize: size } = a
  if (!(array instanceof Float32Array) && !(array instanceof Uint8Array)) {
    throw new Error(`Cannot fuse ${name}`)
  }
  return { size, array }
}

/**
 * One geometry of all of them, in which corners that are the same to within `near` are one. The same as three.js's
 * `mergeVertices(mergeGeometries(…))` to the last number, but that makes a text of every corner and takes ten times as long.
 */
export const fused = (all: Array<BufferGeometry>, near = 1e-4) => {
  const names = Object.keys(all[0]?.attributes ?? {})
  const sizes = names.map((n) => listOf(all[0]?.getAttribute(n), n).size)
  const wide = sizes.reduce((a, b) => a + b, 0)
  const count = all.reduce((n, g) => n + (g.index ?? g.getAttribute('position')).count, 0)
  const scale = 10 ** Math.log10(1 / near)
  const half = near * 0.5 * scale
  // What was kept: as it is, and as it is compared.
  const kept = names.map((n, k) => {
    const { array } = listOf(all[0]?.getAttribute(n), n)
    const size = count * sizes[k]!
    return array instanceof Uint8Array ? new Uint8Array(size) : new Float32Array(size)
  })
  const keys = new Int32Array(count * wide)
  let bits = 4
  while (1 << bits < count * 2) {
    bits++
  }
  const mask = (1 << bits) - 1
  const table = new Int32Array(1 << bits).fill(-1)
  const index = new Uint32Array(count)
  let next = 0
  let at = 0
  for (const g of all) {
    const from = names.map((n, k) => {
      const { size, array } = listOf(g.getAttribute(n), n)
      if (size !== sizes[k]) {
        throw new Error(`Cannot fuse ${n}`)
      }
      return array
    })
    const order = g.index?.array
    const corners = order ? order.length : g.getAttribute('position').count
    for (let i = 0; i < corners; i++) {
      const c = order ? order[i]! : i
      // Written where it would go, and left there if it is new.
      let o = next * wide
      let hash = 0
      for (let k = 0; k < from.length; k++) {
        const list = from[k]!
        const size = sizes[k]!
        for (let q = 0; q < size; q++) {
          const v = ~~(list[c * size + q]! * scale + half)
          keys[o++] = v
          hash = Math.imul(hash ^ v, 0x9e3779b1)
          hash ^= hash >>> 15
        }
      }
      const mine = next * wide
      let slot = hash & mask
      let found = -1
      for (let e = table[slot]!; e >= 0; e = table[slot]!) {
        const other = e * wide
        let q = 0
        while (q < wide && keys[other + q] === keys[mine + q]) {
          q++
        }
        if (q === wide) {
          found = e
          break
        }
        slot = (slot + 1) & mask
      }
      if (found < 0) {
        table[slot] = found = next
        for (let k = 0; k < from.length; k++) {
          const [list, to, size] = [from[k]!, kept[k]!, sizes[k]!]
          for (let q = 0; q < size; q++) {
            to[next * size + q] = list[c * size + q]!
          }
        }
        next++
      }
      index[at++] = found
    }
  }
  const out = new BufferGeometry()
  names.forEach((n, k) => {
    out.setAttribute(n, new BufferAttribute(kept[k]!.slice(0, next * sizes[k]!), sizes[k]!))
  })
  out.setIndex(new BufferAttribute(next > 65535 ? index : Uint16Array.from(index), 1))
  return out
}
