import { BufferAttribute, BufferGeometry } from 'three'
import { asset } from './asset'

/**
 * The banana of `@toolpath/viewer`, with a third of its corners and packed tight (an eighth of the bytes): shape only.
 * The file: how many corners and how many of the triangles' numbers there are, the least x, y and z, and the size of a step. Then the
 * corners, each as steps from the one before, and the triangles, each number as how far back its corner is (0 is a new one).
 */
export const banana = async () => {
  const bytes = await (await fetch(asset('banana.bin'))).arrayBuffer()
  const head = new DataView(bytes)
  const [corners, numbers] = [head.getUint32(0, true), head.getUint32(4, true)]
  const step = head.getFloat32(20, true)
  const all = corners * 3 + numbers
  const [low, high] = [new Uint8Array(bytes, 24, all), new Uint8Array(bytes, 24 + all, all)]
  const position = new Float32Array(corners * 3)
  let at = 0
  for (let k = 0; k < 3; k++) {
    const least = head.getFloat32(8 + k * 4, true)
    for (let i = 0, now = 0; i < corners; i++, at++) {
      const v = low[at]! + high[at]! * 256
      now += (v & 1) !== 0 ? -(v + 1) / 2 : v / 2
      position[i * 3 + k] = least + now * step
    }
  }
  const index = new Uint16Array(numbers)
  for (let i = 0, next = 0; i < numbers; i++, at++) {
    const back = low[at]! + high[at]! * 256
    index[i] = next - back
    if (back === 0) {
      next++
    }
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setIndex(new BufferAttribute(index, 1))
}
