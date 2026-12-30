import type { DataTexture, Data3DTexture, DataArrayTexture } from 'three'

/** A phone or a tablet: fingers and no mouse, and less memory than the page would like. Workers cannot tell and say no. */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

/** On a phone a picture made of numbers lives on the graphics chip only: its numbers go as soon as they are there. Not for one that changes later. */
export const once = <T extends DataTexture | Data3DTexture | DataArrayTexture>(t: T): T => {
  if (TOUCH) {
    t.onUpdate = () => {
      t.image.data = null
      t.mipmaps.length = 0
      t.onUpdate = null
    }
  }
  return t
}
