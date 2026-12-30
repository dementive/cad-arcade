import type { BufferAttribute, Object3D } from 'three'
import { TOUCH } from '../../../core/phone'
import { isMesh } from '../../../core/surface'

/** On a phone the numbers go once they are on the graphics chip: the colors and the sides of large shapes that never change. Where their corners are stays: many things ask for that. The answer frees the sides, once nobody asks for them either. */
export const lighten = (root: Object3D) => {
  const sides: Array<BufferAttribute> = []
  let asked = false
  const free = (a: BufferAttribute) => Object.assign(a, { array: null })
  if (TOUCH) {
    root.traverse((o) => {
      if (!isMesh(o)) {
        return
      }
      for (const [name, a] of Object.entries(o.geometry.attributes)) {
        if (!('onUpload' in a) || a.usage !== 35044 || a.version !== 0 || a.array.byteLength < 100_000) {
          continue
        }
        if (['paint', 'color', 'aMat'].includes(name)) {
          a.onUpload(() => free(a))
        } else if (name === 'normal') {
          a.onUpload(() => (asked ? free(a) : sides.push(a)))
        }
      }
    })
  }
  return () => {
    asked = true
    sides.splice(0).forEach(free)
  }
}
