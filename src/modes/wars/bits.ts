import { must } from '../../core/must'
import { floatsOf } from './maths'
import { type BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, type Material, type Vector3 } from 'three'

/* Sparks, dust and swarf, drawn all at once. */

const known = new Map<string, Color>()
const colorOf = (c: string) => {
  let k = known.get(c)
  if (!k) {
    known.set(c, (k = new Color(c)))
  }
  return k
}
const N = 12

/** Sparks, dust, bits of swarf. One draw for as many as there are, and no garbage: a fight throws a few hundred a second. */
export class Bits {
  readonly mesh: InstancedMesh
  /** x y z, vx vy vz, gravity x y z, life, its full life, size. */
  private readonly d: Float32Array
  private n = 0
  readonly room: number
  constructor(geometry: BufferGeometry, material: Material, room: number) {
    this.room = room
    this.d = new Float32Array(room * N)
    this.mesh = new InstancedMesh(geometry, material, room)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.setColorAt(0, colorOf('#ffffff'))
    must(this.mesh.instanceColor, 'instanceColor').setUsage(DynamicDrawUsage)
    this.mesh.count = 0
    this.mesh.visible = false
  }
  emit(p: Vector3, vx: number, vy: number, vz: number, color: string, size: number, life: number, gz = 0, gx = 0) {
    // Full: the newest one makes way, nobody sees which.
    const i = this.n < this.room ? this.n++ : this.room - 1
    const { d } = this
    const o = i * N
    d[o] = p.x
    d[o + 1] = p.y
    d[o + 2] = p.z
    d[o + 3] = vx
    d[o + 4] = vy
    d[o + 5] = vz
    d[o + 6] = gx
    d[o + 7] = 0
    d[o + 8] = gz
    d[o + 9] = life
    d[o + 10] = life
    d[o + 11] = size
    this.mesh.setColorAt(i, colorOf(color))
  }
  update(dt: number) {
    const { d, mesh } = this
    const m = floatsOf(mesh.instanceMatrix)
    const c = floatsOf(must(mesh.instanceColor, 'instanceColor'))
    for (let i = 0; i < this.n; i++) {
      const o = i * N
      if ((d[o + 9]! -= dt) <= 0) {
        // The last one takes its place.
        const last = --this.n
        if (last === i) {
          break
        }
        d.copyWithin(o, last * N, last * N + N)
        c.copyWithin(i * 3, last * 3, last * 3 + 3)
        i--
        continue
      }
      d[o + 3]! += d[o + 6]! * dt
      d[o + 5]! += d[o + 8]! * dt
      d[o]! += d[o + 3]! * dt
      d[o + 1]! += d[o + 4]! * dt
      d[o + 2]! += d[o + 5]! * dt
      const s = (d[o + 9]! / d[o + 10]!) * d[o + 11]!
      const q = i * 16
      m[q] = m[q + 5] = m[q + 10] = s
      m[q + 12] = d[o]!
      m[q + 13] = d[o + 1]!
      m[q + 14] = d[o + 2]!
      m[q + 15] = 1
    }
    mesh.count = this.n
    mesh.visible = this.n > 0
    if (this.n === 0) {
      return
    }
    for (const a of [mesh.instanceMatrix, must(mesh.instanceColor, 'instanceColor')]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
  }
  clear() {
    this.n = 0
    this.mesh.count = 0
    this.mesh.visible = false
  }
}
