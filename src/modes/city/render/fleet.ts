/** Draws crowds of cars and animals cheaply: whatever the simulation writes to a hidden mesh is copied each frame into one mesh for nearby detail and one for far shapes. */
import { nearness, thereness } from './lods'
import {
  type Camera,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  Sphere,
  Vector3,
} from 'three'

const _f = new Frustum()
const _m = new Matrix4()
const _b = new Sphere(new Vector3(), 2.4)

/**
 * Hundreds of cars and animals are cheap to move and dear to draw. The mesh whoever drives them writes to stays hidden; what is on
 * screen is copied from it each frame into two others, one with every detail for those nearby and one without.
 */
export class Fleet {
  private near: InstancedMesh
  private far: InstancedMesh
  /** Closer than `swap`: every detail. Farther than `away`: too small to see. */
  readonly swap: number
  readonly away: number
  constructor(readonly from: InstancedMesh) {
    const [a, b] = from.userData.steps
    this.swap = from.userData.swap ?? 30
    this.away = from.userData.away ?? Infinity
    const gait = from.geometry.getAttribute('aGait')
    const n = from.instanceMatrix.count
    const twin = (g: typeof a) => {
      if (gait) g.setAttribute('aGait', new InstancedBufferAttribute(new Float32Array(n * 4), 4))
      g.setAttribute('aFade', new InstancedBufferAttribute(new Float32Array(n), 1))
      const m = new InstancedMesh(g, from.material, n)
      m.name = `${from.name}~`
      m.instanceColor = new InstancedBufferAttribute(new Float32Array(n * 3), 3)
      m.frustumCulled = false
      m.receiveShadow = true
      from.parent!.add(m)
      return m
    }
    this.near = twin(a)
    this.far = twin(b)
    from.visible = false
  }
  update(camera: Object3D) {
    const { from, near, far } = this
    let up: Object3D | null = from.parent
    while (up) {
      if (!up.visible) return
      up = up.parent
    }
    const c = camera as Camera
    _f.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse))
    const src = from.instanceMatrix.array
    const col = from.instanceColor?.array
    const gait = from.geometry.getAttribute('aGait')?.array
    const w = from.parent!.matrixWorld
    let [i, j] = [0, 0]
    for (let k = 0; k < from.count; k++) {
      const o = k * 16
      _b.center.set(src[o + 12], src[o + 13], src[o + 14]).applyMatrix4(w)
      const d = _b.center.distanceTo(camera.position)
      // Behind you it still throws a shadow, if it is close.
      if (d > this.away || (d > 24 && !_f.intersectsSphere(_b))) continue
      const close = nearness(d, this.swap)
      const there = this.away < Infinity ? thereness(d, this.away) : 1
      // Both while the one hands over to the other: each has holes where the other is.
      for (const to of [near, far]) {
        if (to === near ? close <= 0 : close >= 1) continue
        const q = to === near ? i++ : j++
        for (let e = 0; e < 16; e++) to.instanceMatrix.array[q * 16 + e] = src[o + e]
        if (col) for (let e = 0; e < 3; e++) to.instanceColor!.array[q * 3 + e] = col[k * 3 + e]
        if (gait) for (let e = 0; e < 4; e++) to.geometry.getAttribute('aGait').array[q * 4 + e] = gait[k * 4 + e]
        to.geometry.getAttribute('aFade').array[q] =
          close > 0 && close < 1 ? (to === near ? close : close - 1) : there < 1 ? there : 0
      }
    }
    near.count = i
    far.count = j
    for (const m of [near, far]) {
      m.visible = m.count > 0
      m.castShadow = from.castShadow
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true
      if (gait) m.geometry.getAttribute('aGait').needsUpdate = true
      m.geometry.getAttribute('aFade').needsUpdate = true
    }
  }
}
