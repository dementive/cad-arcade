// The chosen part, turning slowly behind the menu.
import { must } from './core/must'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import {
  Color,
  CubeCamera,
  DoubleSide,
  type Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  WebGLCubeRenderTarget,
} from 'three'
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

/** Three bright panels around the part for its metal to mirror: where, how wide and high, how bright, what color. */
const PANELS: Array<[[number, number, number], [number, number], number, string]> = [
  [[0, 0, 5], [8, 3], 2.5, 'white'],
  [[-5, -2, 1], [3, 6], 2, '#38bdf8'],
  [[5, -2, 1], [3, 6], 2, '#f43f5e'],
]
const Studio = () => {
  const get = useThree((s) => s.get)
  useLayoutEffect(() => {
    const { gl, scene } = get()
    const room = new Scene()
    const panel = new PlaneGeometry()
    const paints = PANELS.map(([at, [wide, high], bright, color]) => {
      const paint = new MeshBasicMaterial({
        color: new Color(color).multiplyScalar(bright),
        side: DoubleSide,
        toneMapped: false,
      })
      const mesh = new Mesh(panel, paint)
      mesh.position.set(...at)
      mesh.scale.set(wide, high, 1)
      mesh.lookAt(0, 0, 0)
      room.add(mesh)
      return paint
    })
    const seen = new WebGLCubeRenderTarget(128, { type: HalfFloatType })
    new CubeCamera(0.1, 1000, seen).update(gl, room)
    scene.environment = seen.texture
    panel.dispose()
    paints.forEach((p) => p.dispose())
    return () => {
      scene.environment = null
      seen.dispose()
    }
  }, [get])
  return null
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
    <Studio />
    <Spin part={part} />
  </Canvas>
)
