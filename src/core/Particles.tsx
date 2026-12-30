// A pool of small glowing bits (sparks, splashes, dust) and the component that draws it.
import { must } from './must'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  Color,
  type ColorRepresentation,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  IcosahedronGeometry,
  Quaternion,
  Vector3,
} from 'three'

interface Bit {
  /** Position and velocity. */
  p: Vector3
  v: Vector3
  life: number
  max: number
  size: number
  gravity: Vector3
}

const m_ = new Matrix4()
const q_ = new Quaternion()
const s_ = new Vector3()
const c_ = new Color()

/** A pool of little glowing bits: sparks, splashes, dust. Make one with `useParticles`, draw it with `<Particles>`. */
export class ParticlePool {
  bits: Array<Bit | null>
  mesh: InstancedMesh
  private next = 0
  constructor(count: number) {
    this.bits = Array.from({ length: count }, () => null)
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshBasicMaterial({ toneMapped: false }), count)
    this.mesh.frustumCulled = false
    m_.makeScale(0, 0, 0)
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, m_)
      this.mesh.setColorAt(i, c_.set('#fff'))
    }
  }
  /** `gravity` is an acceleration vector, so sparks can fall toward whichever wall you are on. */
  emit(
    p: Vector3,
    v: Vector3,
    color: ColorRepresentation,
    { life = 0.6, size = 0.4, gravity = new Vector3(0, 0, -60) } = {},
  ) {
    const i = this.next
    this.next = (i + 1) % this.bits.length
    this.bits[i] = { p: p.clone(), v: v.clone(), life, max: life, size, gravity: gravity.clone() }
    this.mesh.setColorAt(i, c_.set(color))
    must(this.mesh.instanceColor, 'instanceColor').needsUpdate = true
  }
  update(dt: number) {
    this.bits.forEach((bit, i) => {
      if (!bit) {
        return
      }
      bit.life -= dt
      bit.v.addScaledVector(bit.gravity, dt)
      bit.p.addScaledVector(bit.v, dt)
      const size = Math.max(0, bit.life / bit.max) * bit.size
      this.mesh.setMatrixAt(i, m_.compose(bit.p, q_, s_.setScalar(size)))
      if (bit.life <= 0) {
        this.bits[i] = null
      }
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

export const useParticles = (count = 400) => {
  const pool = useMemo(() => new ParticlePool(count), [count])
  useEffect(() => () => pool.mesh.dispose(), [pool])
  return pool
}

export const Particles = ({ pool }: { pool: ParticlePool }) => {
  useFrame((_, dt) => pool.update(Math.min(dt, 0.05)))
  return <primitive object={pool.mesh} />
}
