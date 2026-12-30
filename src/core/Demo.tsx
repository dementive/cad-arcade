// The smallest example of a game: a ball that drives on the part. Start here to see how a game uses the core.
import { must } from './must'
import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { type Mesh, PerspectiveCamera, Vector3 } from 'three'
import type { ModeProps } from '../modes'
import { useKeys } from './input'
import { PartBody } from './PartBody'
import { SurfaceWalker } from './surface'

/** The smallest possible mode: a ball that drives on the part. Placeholder and reference. */
const Ball = ({ part }: ModeProps) => {
  const keys = useKeys()
  const mesh = useRef<Mesh>(null)
  const walker = useMemo(
    () =>
      new SurfaceWalker(part, 2).place(new Vector3(part.center.x, part.center.y, part.max.z + 5), new Vector3(1, 0, 0)),
    [part],
  )
  const speed = useRef(0)
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    speed.current += (keys.y() * 60 - speed.current) * Math.min(1, dt * 4)
    walker.turn(-keys.x() * 2.5 * dt)
    if (keys.hit('Space')) {
      walker.jump(45)
    }
    walker.step(dt, speed.current)
    must(mesh.current, 'current').position.copy(walker.center)
    const eye = walker.center.clone().addScaledVector(walker.forward, -22).addScaledVector(walker.up, 12)
    camera.position.lerp(eye, 1 - Math.exp(-6 * dt))
    camera.up.lerp(walker.up, 1 - Math.exp(-6 * dt)).normalize()
    camera.lookAt(walker.center.clone().addScaledVector(walker.forward, 8))
    if (camera instanceof PerspectiveCamera && camera.near !== 0.2) {
      camera.near = 0.2
      camera.updateProjectionMatrix()
    }
    const gap = must(part.bvh.closestPointToPoint(walker.center)).distance
    window.__arcade = {
      center: walker.center.toArray(),
      normal: walker.normal.toArray(),
      gap,
      alt: walker.alt,
      speed: speed.current,
    }
  })
  return (
    <mesh ref={mesh} castShadow>
      <sphereGeometry args={[2, 24, 16]} />
      <meshStandardMaterial color="#f43f5e" />
    </mesh>
  )
}

export const Demo = ({ part }: ModeProps) => (
  <Canvas shadows camera={{ fov: 60, near: 0.2, far: 2000, position: [0, -200, 200], up: [0, 0, 1] }}>
    <color attach="background" args={['#0b1020']} />
    <hemisphereLight args={['#dbeafe', '#334155', 1.6]} />
    <directionalLight position={[200, -150, 300]} intensity={2} />
    <PartBody part={part} />
    <Ball part={part} />
  </Canvas>
)
