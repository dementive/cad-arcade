import { must } from '../../../core/must'
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  FloatType,
  type Material,
  Matrix4,
  NearestFilter,
  RGBAFormat,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Vector4,
} from 'three'
import type { Made } from './closet'
import { dye } from './closet'
import type { Palette } from './figure'
import type { Frame } from './frame'
import { BONES, type Build, PLAIN, Rig, type Stance } from './rig'

/* One person on the screen: a skin over bones. Bones are not things in the scene; a stance becomes their matrices at once. */

export const geometry = (m: Made, c: Palette) => {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(m.p, 3))
  g.setAttribute('normal', new BufferAttribute(m.n, 4, true))
  g.setAttribute('color', new BufferAttribute(dye(m, c), 3))
  g.setAttribute('aStuff', new BufferAttribute(m.stuff, 4))
  g.setAttribute('aFlow', new BufferAttribute(m.flow, 3))
  g.setAttribute('skinIndex', new BufferAttribute(m.ids, 4))
  g.setAttribute('skinWeight', new BufferAttribute(m.ws, 4, true))
  g.setIndex(new BufferAttribute(m.i, 1))
  g.boundingSphere = new Sphere(new Vector3(0, 0, 0.9), 1.6)
  return g
}
const SIDE = 16
class Bones extends Skeleton {
  constructor() {
    super([], [])
    this.boneMatrices = new Float32Array(SIDE * SIDE * 4)
    this.boneTexture = new DataTexture(this.boneMatrices, SIDE, SIDE, RGBAFormat, FloatType)
    this.boneTexture.minFilter = this.boneTexture.magFilter = NearestFilter
    this.boneTexture.needsUpdate = true
  }
  override update() {
    /* Done in `Body.stand`. */
  }
}
if (BONES * 4 > SIDE * SIDE) {
  throw new Error('Too many bones')
}
const i_ = new Matrix4()
export class Body extends SkinnedMesh {
  readonly rig: Rig
  build: Build = PLAIN
  readonly frame: Frame
  constructor(frame: Frame, m: BufferGeometry, material: Material) {
    super(m, material)
    this.frame = frame
    this.rig = new Rig(frame)
    this.bindMode = 'detached'
    this.bind(new Bones(), i_)
    this.boundingSphere = new Sphere(new Vector3(0, 0, 0.9), 1.6)
    this.castShadow = this.receiveShadow = true
  }
  stand(s: Stance) {
    const k = this.skeleton
    this.rig.pose(s, this.build, must(k.boneMatrices, 'boneMatrices'))
    must(k.boneTexture, 'boneTexture').needsUpdate = true
  }
  /** Where a corner is with the bones as they stand now, for whoever wants to know how large somebody is. */
  override applyBoneTransform<T extends Vector3 | Vector4>(i: number, v: T): T {
    const [m, ids, ws] = [
      must(this.skeleton.boneMatrices, 'boneMatrices'),
      this.geometry.getAttribute('skinIndex'),
      this.geometry.getAttribute('skinWeight'),
    ]
    let [x, y, z] = [0, 0, 0]
    for (let k = 0; k < 4; k++) {
      const [w, o] = [ws.getComponent(i, k), ids.getComponent(i, k) * 16]
      if (w === 0) {
        continue
      }
      x += w * (m[o]! * v.x + m[o + 4]! * v.y + m[o + 8]! * v.z + m[o + 12]!)
      y += w * (m[o + 1]! * v.x + m[o + 5]! * v.y + m[o + 9]! * v.z + m[o + 13]!)
      z += w * (m[o + 2]! * v.x + m[o + 6]! * v.y + m[o + 10]! * v.z + m[o + 14]!)
    }
    v.x = x
    v.y = y
    v.z = z
    return v
  }
  end() {
    this.skeleton.dispose()
  }
}
