// The chosen part, turning slowly behind the menu.
import { must } from './core/must'
import { Environment, Lightformer } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import type { Part } from './core/part'
import { PartBody } from './core/PartBody'

const Spin = ({ part }: { part: Part }) => {
  const group = useRef<Group>(null)
  useFrame((_, dt) => void (must(group.current, 'current').rotation.z += dt * 0.25))
  return (
    <group ref={group}>
      <group position={part.center.clone().negate()}>
        <PartBody part={part} color="#c3cad6" metalness={0.75} roughness={0.32} />
      </group>
    </group>
  )
}

const EYE: [number, number, number] = [0, -390, 250]
/** As large as fits, however it is turned. */
const fovOf = ({ size }: Part) => {
  const far = Math.hypot(...EYE)
  const tall = (Math.hypot(size.x, size.y) * EYE[2] - size.z * EYE[1]) / far
  return (Math.atan((tall * 0.6) / far) * 360) / Math.PI
}

/** The chosen part, turning slowly behind the menu. */
export const Preview = ({ part }: { part: Part }) => (
  <Canvas key={part.id} camera={{ fov: fovOf(part), position: EYE, up: [0, 0, 1], near: 1, far: 3000 }} dpr={[1, 2]}>
    <ambientLight intensity={0.5} />
    <directionalLight position={[150, -200, 300]} intensity={2} />
    <Environment resolution={128}>
      <Lightformer position={[0, 0, 5]} scale={[8, 3, 1]} intensity={2.5} />
      <Lightformer position={[-5, -2, 1]} scale={[3, 6, 1]} intensity={2} color="#38bdf8" />
      <Lightformer position={[5, -2, 1]} scale={[3, 6, 1]} intensity={2} color="#f43f5e" />
    </Environment>
    <Spin part={part} />
  </Canvas>
)
