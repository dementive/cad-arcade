// The things that move about in the park: the bearing ball, coolant, swarf and the cutter on its rounds.

import { must } from '../../core/must'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  type BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  type Group,
  InstancedMesh,
  type Mesh,
  MeshStandardMaterial,
  Object3D,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { endMill } from './kit'
import { hexNut } from './world'
import { seeded } from './random'
import type { Sim } from './sim'
import type { Toys as Moving } from './toys'

const o = new Object3D()
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const d = new Vector3()

const swarf = () => {
  const random = seeded(3)
  const curls: Array<BufferGeometry> = []
  for (let i = 0; i < 26; i++) {
    const r = 0.22 + random() * 0.3
    const turns = 2 + random() * 3
    const pitch = 0.18 + random() * 0.2
    const points = Array.from({ length: 34 }, (_, k) => {
      const t = (k / 33) * turns * Math.PI * 2
      return new Vector3(Math.cos(t) * r, Math.sin(t) * r, (k / 33 - 0.5) * turns * pitch * 2)
    })
    const g = new TubeGeometry(new CatmullRomCurve3(points), 46, 0.07, 4)
    const out = random() ** 0.6 * 2.1
    const angle = random() * 6.3
    g.rotateX(random() * 3)
    g.rotateY(random() * 3)
    g.translate(Math.cos(angle) * out, Math.sin(angle) * out, 0.35 + (2.1 - out) * 0.5 * random())
    curls.push(g)
  }
  return mergeGeometries(curls)
}

/** The things that move about: bearing ball, coolant, swarf and a cutter on its rounds. */
export const Toys = ({ toys, sim }: { toys: Moving; sim: Sim }) => {
  'use no memo' // changes three.js objects and the live game in frames
  const ball = useRef<Mesh>(null)
  const columns = useRef<Array<Mesh | null>>([])
  const cutter = useRef<Group>(null)
  const spin = useRef<Mesh>(null)
  const rings = useRef<Array<Mesh | null>>([])
  const made = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 256
    const g = must(c.getContext('2d'))
    g.fillStyle = '#d3dae3'
    g.fillRect(0, 0, 512, 256)
    // A laser-marked equator, so you can see it roll.
    g.strokeStyle = '#5b6675'
    g.lineWidth = 3
    for (const y of [116, 140]) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(512, y)
      g.stroke()
    }
    g.fillStyle = '#4a5462'
    g.font = '700 17px "Courier New", monospace'
    for (let i = 0; i < 4; i++) {
      g.fillText('GRADE 25', i * 128 + 12, 134)
    }
    const map = new CanvasTexture(c)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 8
    const pile = swarf()
    const chips = new InstancedMesh(
      pile,
      new MeshStandardMaterial({ metalness: 0.9, roughness: 0.25 }),
      Math.max(1, toys.piles.length),
    )
    chips.castShadow = chips.receiveShadow = true
    chips.frustumCulled = false
    toys.piles.forEach((_, i) => chips.setColorAt(i, new Color(['#c9d2dd', '#6f8fd8', '#d8a64a'][i % 3])))
    return { map, chips, mill: endMill(2.4, 15, 9), nut: hexNut(5.2, 1.5) }
  }, [toys])
  useEffect(
    () => () => {
      made.map.dispose()
      made.chips.geometry.dispose()
      made.chips.material.dispose()
      made.chips.dispose()
      made.mill.dispose()
      made.nut.dispose()
    },
    [made],
  )
  useFrame((_, delta) => {
    must(ball.current, 'current').position.copy(toys.ball.p)
    must(ball.current, 'current').quaternion.copy(toys.ball.q)
    toys.jets.forEach((j, i) => {
      const m = columns.current[i]
      if (!m) {
        return
      }
      m.visible = j.power > 0.03
      const wob = 1 + Math.sin(toys.time * 31 + i) * 0.07
      m.scale.set(wob, Math.max(0.05, j.power) * (11 + Math.sin(toys.time * 23) * 0.6), 2 - wob)
    })
    toys.piles.forEach((p, i) => {
      o.position.copy(p.p)
      o.rotation.set(0, 0, i * 1.9)
      o.scale.setScalar(p.gone > 1 ? 0.0001 : p.gone > 0 ? 1 - p.gone : 1)
      o.updateMatrix()
      made.chips.setMatrixAt(i, o.matrix)
    })
    made.chips.instanceMatrix.needsUpdate = true
    if (toys.mill && cutter.current) {
      const { points } = toys.mill.rail
      cutter.current.position.copy(points[0]!).z -= 2.4
      cutter.current.quaternion.setFromUnitVectors(Z, d.subVectors(points[1]!, points[0]!).normalize())
      must(spin.current, 'current').rotation.z += delta * 9
    }
    rings.current.forEach((m, i) => {
      if (!m) {
        return
      }
      const r = sim.rings[i]
      m.visible = !!r
      if (!r) {
        return
      }
      m.position.copy(r.p)
      m.quaternion.setFromUnitVectors(Z, r.d)
      m.scale.setScalar(Math.min(1, (sim.act?.t ?? 0) * 7))
    })
  })
  return (
    <>
      <mesh ref={ball} castShadow receiveShadow>
        <sphereGeometry args={[toys.ball.r, 48, 32]} />
        <meshStandardMaterial map={made.map} metalness={1} roughness={0.09} envMapIntensity={1.4} />
      </mesh>
      {toys.jets.map((j, i) => (
        <group key={i} position={j.p} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow receiveShadow position={[0, 0.16, 0]}>
            <cylinderGeometry args={[1.5, 1.8, 0.32, 6]} />
            <meshStandardMaterial color="#c9973f" metalness={0.9} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <cylinderGeometry args={[0.75, 0.75, 0.06, 20]} />
            <meshStandardMaterial color="#141019" roughness={0.8} />
          </mesh>
          <mesh ref={(m) => void (columns.current[i] = m)} position={[0, 0.3, 0]}>
            <cylinderGeometry
              args={[1.35, 0.62, 1, 18, 1, true]}
              onUpdate={(g) => {
                if (g.boundingBox === null) {
                  g.translate(0, 0.5, 0).computeBoundingBox()
                }
              }}
            />
            <meshStandardMaterial
              color="#d9fff5"
              transparent
              opacity={0.55}
              roughness={0.08}
              metalness={0.1}
              emissive="#4fd8c2"
              emissiveIntensity={0.35}
              depthWrite={false}
              side={2}
            />
          </mesh>
        </group>
      ))}
      <primitive object={made.chips} />
      {toys.mill && (
        <>
          <group ref={cutter}>
            <mesh ref={spin} geometry={made.mill} castShadow receiveShadow>
              <meshStandardMaterial vertexColors color="#e9c264" metalness={0.95} roughness={0.2} />
            </mesh>
          </group>
          <mesh
            position={toys.mill.a
              .clone()
              .add(toys.mill.b)
              .multiplyScalar(0.5)
              .setZ(toys.mill.a.z - 2.4)}
            ref={(m) =>
              void m?.quaternion.setFromUnitVectors(
                Y,
                d.subVectors(must(toys.mill, 'mill').b, must(toys.mill, 'mill').a).normalize(),
              )
            }
            castShadow
          >
            <cylinderGeometry args={[0.5, 0.5, toys.mill.a.distanceTo(toys.mill.b), 14]} />
            <meshStandardMaterial color="#8c95a3" metalness={1} roughness={0.24} />
          </mesh>
          {[toys.mill.a, toys.mill.b].map((p, i) => (
            <mesh key={i} position={[p.x, p.y, p.z - 3.2]} castShadow receiveShadow>
              <boxGeometry args={[2.6, 2.6, 3.8]} />
              <meshStandardMaterial color="#ff5a3c" metalness={0.1} roughness={0.45} />
            </mesh>
          ))}
        </>
      )}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} ref={(m) => void (rings.current[i] = m)} geometry={made.nut} visible={false}>
          <meshStandardMaterial
            color="#ffc531"
            metalness={0.85}
            roughness={0.2}
            emissive="#ff8a00"
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}
    </>
  )
}
