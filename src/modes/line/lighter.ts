import type { Part } from '../../core/part'
import { makeOpen } from '../kart/look'
import { scopeOf } from './base'
import { bodyOf, type Job } from './job'

/** Measures the light on a part and finds the lines between its faces, away from the picture. */
export interface Lit {
  data: Uint8Array
  dim: [number, number, number]
  o: Array<number>
  size: Array<number>
  edges: Float32Array
}
const me = scopeOf<Job & { face: Int32Array }, Lit>()

/** What `regionEdgesGeometry` of the viewer finds, but with numbers for corners instead of words: ten times quicker. */
const between = (at: Float32Array, face: Int32Array) => {
  const count = at.length / 3
  const bits = new Int32Array(at.buffer, at.byteOffset, at.length)
  const size = 2 ** Math.ceil(Math.log2(count * 2))
  const table = new Int32Array(size).fill(-1)
  /** The first corner that is in the same place. */
  const same = new Int32Array(count)
  for (let i = 0; i < count; i++) {
    let k =
      (Math.imul(bits[i * 3]!, 73856093) ^
        Math.imul(bits[i * 3 + 1]!, 19349663) ^
        Math.imul(bits[i * 3 + 2]!, 83492791)) >>>
      0
    k = (k ^ (k >>> 15)) & (size - 1)
    for (;;) {
      const j = table[k]!
      if (j < 0) {
        table[k] = same[i] = i
        break
      }
      if (at[j * 3] === at[i * 3] && at[j * 3 + 1] === at[i * 3 + 1] && at[j * 3 + 2] === at[i * 3 + 2]) {
        same[i] = j
        break
      }
      k = (k + 1) & (size - 1)
    }
  }
  const seen = new Map<number, { face: number; shared: boolean }>()
  for (let i = 0; i < count; i++) {
    const [a, b] = [same[i]!, same[i % 3 === 2 ? i - 2 : i + 1]!]
    const key = Math.min(a, b) * count + Math.max(a, b)
    const mine = face[Math.floor(i / 3)]!
    const found = seen.get(key)
    if (found) {
      found.shared = found.face === mine
    } else {
      seen.set(key, { face: mine, shared: false })
    }
  }
  const out: Array<number> = []
  for (const [key, { shared }] of seen) {
    if (!shared) {
      for (const v of [Math.floor(key / count), key % count]) {
        out.push(at[v * 3]!, at[v * 3 + 1]!, at[v * 3 + 2]!)
      }
    }
  }
  return new Float32Array(out)
}

const light = async (data: Job & { face: Int32Array }) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- bodyOf has everything of a Part that makeOpen reads
  const part = bodyOf(data) as Part
  const { texture, o, size } = await makeOpen(part, part.min.z - 24, async () => {})
  const { width, height, depth, data: bytes } = texture.image
  if (!(bytes instanceof Uint8Array) || !(bytes.buffer instanceof ArrayBuffer)) {
    throw new Error('the light is not in bytes')
  }
  const edges = between(data.position, data.face)
  me.postMessage({ data: bytes, dim: [width, height, depth], o: o.toArray(), size: size.toArray(), edges }, [
    bytes.buffer,
    edges.buffer,
  ])
  me.close()
}
me.onmessage = ({ data }) => {
  void light(data)
}
