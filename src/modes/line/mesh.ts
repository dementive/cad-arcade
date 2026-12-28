import { BufferGeometry, Float32BufferAttribute } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import type { Body } from './base'

/* A part's mesh as text, so that scripts can look for roads in Node without reading the CAD file again. */

const text = (a: Float32Array) => {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  let s = ''
  for (let i = 0; i < b.length; i += 30000) s += String.fromCharCode(...b.subarray(i, i + 30000))
  return btoa(s)
}
const numbers = (s: string) => {
  const b = atob(s)
  const a = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i)
  return new Float32Array(a.buffer)
}
export interface Mesh {
  name: string
  pos: string
  nor: string
}
export const pack = (part: Body): Mesh => ({
  name: part.name,
  pos: text(part.geometry.getAttribute('position').array as Float32Array),
  nor: text(part.geometry.getAttribute('normal').array as Float32Array),
})
export const bodyFrom = (d: Mesh): Body => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(numbers(d.pos), 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(numbers(d.nor), 3))
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  return {
    name: d.name,
    geometry,
    bvh: new MeshBVH(geometry, { indirect: true } as object),
    min,
    max,
    center: min.clone().add(max).multiplyScalar(0.5),
    size: max.clone().sub(min),
  }
}
