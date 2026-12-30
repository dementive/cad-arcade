/** Draws crowds of cars and animals cheaply: whatever the simulation writes to a hidden mesh is copied each frame into one mesh for nearby detail and one for far shapes. */
import { must } from '../../../core/must'
import { nearness, thereness } from './lods'
import {
  BufferGeometry,
  type Camera,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type Object3D,
  Sphere,
  Vector3,
} from 'three'

const isPair = (v: unknown): v is [BufferGeometry, BufferGeometry] =>
  Array.isArray(v) && v.length === 2 && v.every((g) => g instanceof BufferGeometry)
const f_ = new Frustum()
const m_ = new Matrix4()
const b_ = new Sphere(new Vector3(), 2.4)

/**
 * Hundreds of cars and animals are cheap to move and dear to draw. The mesh whoever drives them writes to stays hidden; what is on
 * screen is copied from it each frame into two others, one with every detail for those nearby and one without.
 */
export class Fleet {
  private readonly near: InstancedMesh
  private readonly far: InstancedMesh
  /** Closer than `swap`: every detail. Farther than `away`: too small to see. */
  readonly swap: number
  readonly away: number
  readonly from: InstancedMesh
  constructor(from: InstancedMesh) {
    this.from = from
    const { steps, swap, away }: { steps?: unknown; swap?: unknown; away?: unknown } = from.userData
    const [a, b] = must(isPair(steps) ? steps : undefined, 'steps')
    this.swap = typeof swap === 'number' ? swap : 30
    this.away = typeof away === 'number' ? away : Infinity
    const gait = from.geometry.hasAttribute('aGait')
    const n = from.instanceMatrix.count
    const twin = (g: BufferGeometry) => {
      if (gait) {
        g.setAttribute('aGait', new InstancedBufferAttribute(new Float32Array(n * 4), 4))
      }
      g.setAttribute('aFade', new InstancedBufferAttribute(new Float32Array(n), 1))
      const m = new InstancedMesh(g, from.material, n)
      m.name = `${from.name}~`
      m.instanceColor = new InstancedBufferAttribute(new Float32Array(n * 3), 3)
      m.frustumCulled = false
      m.receiveShadow = true
      must(from.parent, 'parent').add(m)
      return m
    }
    this.near = twin(a)
    this.far = twin(b)
    from.visible = false
  }
  update(camera: Camera) {
    const { from, near, far } = this
    let up: Object3D | null = from.parent
    while (up) {
      if (!up.visible) {
        return
      }
      up = up.parent
    }
    f_.setFromProjectionMatrix(m_.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const src = from.instanceMatrix.array
    const col = from.instanceColor?.array
    const gait = from.geometry.hasAttribute('aGait') ? from.geometry.getAttribute('aGait').array : undefined
    const w = must(from.parent, 'parent').matrixWorld
    let [i, j] = [0, 0]
    for (let k = 0; k < from.count; k++) {
      const o = k * 16
      b_.center.set(src[o + 12]!, src[o + 13]!, src[o + 14]).applyMatrix4(w)
      const d = b_.center.distanceTo(camera.position)
      // Behind you it still throws a shadow, if it is close.
      if (d > this.away || (d > 24 && !f_.intersectsSphere(b_))) {
        continue
      }
      const close = nearness(d, this.swap)
      const there = this.away < Infinity ? thereness(d, this.away) : 1
      // Both while the one hands over to the other: each has holes where the other is.
      for (const to of [near, far]) {
        if (to === near ? close <= 0 : close >= 1) {
          continue
        }
        const q = to === near ? i++ : j++
        for (let e = 0; e < 16; e++) {
          to.instanceMatrix.array[q * 16 + e] = src[o + e]!
        }
        if (col) {
          for (let e = 0; e < 3; e++) {
            must(to.instanceColor, 'instanceColor').array[q * 3 + e] = col[k * 3 + e]!
          }
        }
        if (gait) {
          for (let e = 0; e < 4; e++) {
            to.geometry.getAttribute('aGait').array[q * 4 + e] = gait[k * 4 + e]!
          }
        }
        to.geometry.getAttribute('aFade').array[q] =
          close > 0 && close < 1 ? (to === near ? close : close - 1) : there < 1 ? there : 0
      }
    }
    near.count = i
    far.count = j
    for (const m of [near, far]) {
      m.visible = m.count > 0
      m.castShadow = from.castShadow
      m.instanceMatrix.needsUpdate = must(m.instanceColor, 'instanceColor').needsUpdate = true
      if (gait) {
        m.geometry.getAttribute('aGait').needsUpdate = true
      }
      m.geometry.getAttribute('aFade').needsUpdate = true
    }
  }
}
