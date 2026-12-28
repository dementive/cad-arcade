// A pool of small glowing bits (sparks, splashes, dust) and the component that draws it.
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

const _m = new Matrix4()
const _q = new Quaternion()
const _s = new Vector3()
const _c = new Color()

/** A pool of little glowing bits: sparks, splashes, dust. Make one with `useParticles`, draw it with `<Particles>`. */
export class ParticlePool {
  bits: Array<Bit | null>
  mesh: InstancedMesh
  private next = 0
  constructor(count: number) {
    this.bits = Array.from({ length: count }, () => null)
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshBasicMaterial({ toneMapped: false }), count)
    this.mesh.frustumCulled = false
    _m.makeScale(0, 0, 0)
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, _m)
      this.mesh.setColorAt(i, _c.set('#fff'))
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
    this.mesh.setColorAt(i, _c.set(color))
    this.mesh.instanceColor!.needsUpdate = true
  }
  update(dt: number) {
    this.bits.forEach((bit, i) => {
      if (!bit) return
      bit.life -= dt
      bit.v.addScaledVector(bit.gravity, dt)
      bit.p.addScaledVector(bit.v, dt)
      const size = Math.max(0, bit.life / bit.max) * bit.size
      this.mesh.setMatrixAt(i, _m.compose(bit.p, _q, _s.setScalar(size)))
      if (bit.life <= 0) this.bits[i] = null
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

export const useParticles = (count = 400) => {
  const pool = useMemo(() => new ParticlePool(count), [count])
  useEffect(() => () => void pool.mesh.dispose(), [pool])
  return pool
}

export const Particles = ({ pool }: { pool: ParticlePool }) => {
  useFrame((_, dt) => pool.update(Math.min(dt, 0.05)))
  return <primitive object={pool.mesh} />
}
