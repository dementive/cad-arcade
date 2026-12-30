// The park's scene: the poured park, sun, crowd, collectible letters and the beacon.

import { must } from '../../core/must'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  type DirectionalLight,
  ExtrudeGeometry,
  type Group,
  InstancedMesh,
  Matrix4,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { Orders, Stop } from './orders'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { concreteMaterial, metalMaterial, pieceMaterial } from './look'
import { railPoint } from './rails'
import { M } from './tune'
import { seeded } from './random'
import type { Sim } from './sim'
import type { Site } from './site'

/** Late light through the shop window. */
export const SUN = new Vector3(-0.62, -0.5, 0.72).normalize()

/** The part, the concrete and the paint. */
export const ParkMesh = ({ site: { park, uniforms, paint } }: { site: Site }) => {
  const { body, coping } = park.drawn
  const made = useMemo(
    () => ({
      metal: metalMaterial(uniforms, park.k),
      concrete: concreteMaterial(uniforms),
      pieces: park.pieces.map((p, i) => new Mesh(park.drawn.pieces[i], pieceMaterial(uniforms, p.look))),
    }),
    [uniforms, park],
  )
  const { metal, concrete, pieces } = made
  useEffect(
    () => () => {
      metal.dispose()
      concrete.dispose()
      for (const m of pieces) {
        m.material.dispose()
      }
    },
    [metal, concrete, pieces],
  )
  return (
    <>
      <mesh geometry={body} material={metal} scale={park.k} castShadow receiveShadow dispose={null} />
      <mesh geometry={park.concrete} material={concrete} castShadow receiveShadow dispose={null} />
      {coping && (
        <mesh geometry={coping} castShadow receiveShadow dispose={null}>
          <meshStandardMaterial color="#c3ccd6" metalness={0.85} roughness={0.3} />
        </mesh>
      )}
      {pieces.map((m) => (
        <primitive key={m.uuid} object={m} castShadow receiveShadow />
      ))}
      {paint.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  )
}

export const hexNut = (r: number, h: number) => {
  const s = new Shape()
  for (let i = 0; i < 6; i++) {
    s[i !== 0 ? 'lineTo' : 'moveTo'](Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r)
  }
  const hole = new Shape()
  hole.absarc(0, 0, r * 0.55, 0, Math.PI * 2, true)
  s.holes.push(hole)
  return new ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: true,
    bevelSize: r * 0.06,
    bevelThickness: r * 0.06,
    bevelSegments: 2,
    curveSegments: 20,
  })
}

/** The sun follows the skater so its shadow map stays sharp. */
export const Sun = ({ sim }: { sim: Sim }) => {
  const light = useRef<DirectionalLight>(null)
  const target = useMemo(() => new Object3D(), [])
  useFrame(() => {
    // Whole steps, or the shadow edges crawl.
    const snap = (x: number) => Math.round(x / 4) * 4
    target.position.set(snap(sim.p.x), snap(sim.p.y), sim.park.floorZ + 10)
    must(light.current, 'current').position.copy(target.position).addScaledVector(SUN, 160)
    target.updateMatrixWorld()
  })
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        color="#ffeed8"
        intensity={3.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-85}
        shadow-camera-right={85}
        shadow-camera-top={85}
        shadow-camera-bottom={-85}
        shadow-camera-near={10}
        shadow-camera-far={300}
        shadow-bias={-0.0006}
        shadow-normalBias={0.12}
      />
      <hemisphereLight args={['#dfe9ff', '#a37a55', 0.25]} position={[0, 0, 1]} />
    </>
  )
}

const m = new Matrix4()
const q = new Quaternion()
const q2 = new Quaternion()
const s = new Vector3(1, 1, 1)
const Z = new Vector3(0, 0, 1)
const p = new Vector3()
const ahead = new Vector3()
const here = new Vector3()
/** The label of the next stop shows from this far away: a few metres. */
const FAR_ENOUGH = 6 * M

/** Hex nuts who came to watch. They hop when something good happens, and fly when you hit them. */
export const Crowd = ({ sim, hype }: { sim: Sim; hype: { current: number } }) => {
  'use no memo' // changes three.js objects and the live game in frames
  const { park } = sim
  const crowd = useMemo(() => {
    const random = seeded(11)
    const people: Array<{
      p: Vector3
      home: Vector3
      v: Vector3
      phase: number
      turn: number
      size: number
      spin: number
      away: number
    }> = []
    const center = park.floor.reduce((t, f) => t.add(f), new Vector3()).divideScalar(park.floor.length)
    const f = park.field
    for (const rail of park.rails) {
      if (!park.rim || rail.z < park.rim.z - 1) {
        continue
      }
      for (let d = 0; d < rail.length; d += 5.5) {
        const at = railPoint(rail, d + random() * 3)
        const out = at.clone().sub(center).setZ(0).normalize()
        for (const r of [3.4, 7]) {
          const spot = at.clone().addScaledVector(out, r + random() * 1.5)
          if (random() < 0.35 || Math.abs(f.at(spot)) > 0.35 || people.some((o) => o.home.distanceTo(spot) < 3.4)) {
            continue
          }
          // Somewhere to stand, all the way round.
          if (
            [0, 1, 2, 3].some(
              (i) =>
                Math.abs(f.xyz(spot.x + Math.cos(i * 1.57) * 1.8, spot.y + Math.sin(i * 1.57) * 1.8, spot.z)) > 0.4,
            )
          ) {
            continue
          }
          const look = Math.atan2(center.y - spot.y, center.x - spot.x)
          people.push({
            p: spot.clone(),
            home: spot,
            v: new Vector3(),
            phase: random() * 6,
            turn: look + (random() - 0.5) * 0.8,
            size: 0.8 + random() * 0.6,
            spin: 0,
            away: 0,
          })
        }
      }
    }
    people.splice(90)
    const body = hexNut(1.05, 1.0)
    body.translate(0, 0, -0.5)
    body.rotateY(Math.PI / 2)
    body.translate(0, 0, 1.5)
    const legs = mergeGeometries([-0.35, 0.35].map((y) => new BoxGeometry(0.4, 0.35, 0.8).translate(0, y, 0.35)))
    const eyes = mergeGeometries([-0.24, 0.24].map((y) => new SphereGeometry(0.2, 8, 6).translate(0.45, y, 1.55)))
    const back = new CylinderGeometry(0.62, 0.62, 0.7, 14).rotateZ(Math.PI / 2).translate(0, 0, 1.5)
    const make = (g: typeof legs, material: MeshStandardMaterial | MeshBasicMaterial, shadow = false) => {
      const mesh = new InstancedMesh(g, material, Math.max(1, people.length))
      mesh.count = people.length
      mesh.castShadow = shadow
      mesh.frustumCulled = false
      return mesh
    }
    const meshes = [
      make(body, new MeshStandardMaterial({ metalness: 0.7, roughness: 0.28 }), true),
      make(legs, new MeshStandardMaterial({ color: '#2a2233', roughness: 0.8 })),
      make(eyes, new MeshBasicMaterial({ color: '#eaffa0', toneMapped: false })),
      make(back, new MeshBasicMaterial({ color: '#120c18' })),
    ]
    const palette = ['#d8a64a', '#c4ccd8', '#c4ccd8', '#ff5a3c', '#12b5a6', '#ffc531', '#ff5fa2']
    people.forEach((_, i) => meshes[0]!.setColorAt(i, new Color(palette[(random() * palette.length) | 0])))
    return { people, meshes }
  }, [park])
  useEffect(
    () => () => {
      for (const mesh of crowd.meshes) {
        mesh.geometry.dispose()
        mesh.material.dispose()
        mesh.dispose()
      }
    },
    [crowd],
  )
  const time = useRef(0)
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    time.current += dt
    hype.current = Math.max(0, hype.current - dt * 0.35)
    const t = time.current
    crowd.people.forEach((n, i) => {
      if (n.away === 0 && n.p.distanceTo(sim.p) < 3.2 && sim.v.length() > 8) {
        n.v
          .copy(sim.v)
          .multiplyScalar(0.8)
          .add(p.set(0, 0, 30 + Math.random() * 20))
        n.away = 5
      }
      if (n.away !== 0) {
        n.away = Math.max(0, n.away - dt)
        n.v.z -= 80 * dt
        n.p.addScaledVector(n.v, dt)
        n.spin += dt * 13
        const d = park.field.at(n.p)
        if (d < 0 && n.v.z < 0) {
          park.field.normal(n.p, p)
          n.p.addScaledVector(p, -d)
          n.v.addScaledVector(p, -n.v.dot(p) * 1.5).multiplyScalar(0.7)
        }
        if (n.away === 0) {
          n.p.copy(n.home)
          n.v.set(0, 0, 0)
          n.spin = 0
        }
      }
      const hop =
        n.away !== 0
          ? 0
          : Math.abs(Math.sin(t * (4 + hype.current * 6) + n.phase)) * (0.12 + Math.min(1, hype.current) * 2.6)
      const face = Math.atan2(sim.p.y - n.p.y, sim.p.x - n.p.x)
      q.setFromAxisAngle(Z, n.away !== 0 ? n.turn : face)
      if (n.spin !== 0) {
        q.multiply(q2.setFromAxisAngle(p.set(0.3, 1, 0).normalize(), n.spin))
      }
      m.compose(
        p.copy(n.p).addScaledVector(Z, hop),
        q,
        s.setScalar(n.p.distanceToSquared(camera.position) < 36 ? 1e-4 : n.size),
      )
      for (const mesh of crowd.meshes) {
        mesh.setMatrixAt(i, m)
      }
    })
    for (const mesh of crowd.meshes) {
      mesh.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      {crowd.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  )
}

const GLYPHS: Record<string, string> = {
  S: '#### #... #### ...# ####',
  P: '#### #..# #### #... #...',
  I: '### .#. .#. .#. ###',
  N: '#..# ##.# #### #.## #..#',
  D: '###. #.## #..# #.## ###.',
  L: '#... #... #... #... ####',
  E: '#### #... ###. #... ####',
}

/** The letters to find, and the lost socket. */
export const Pickups = ({ sim }: { sim: Sim }) => {
  const letters = useRef<Array<Group | null>>([])
  const socket = useRef<Group>(null)
  const glyphs = useMemo(
    () =>
      sim.park.letters.map(({ char }) => {
        const rows = GLYPHS[char]!.split(' ')
        const size = 0.92
        const w = rows[0]!.length
        const boxes = rows.flatMap((row, y) =>
          Array.from(row).flatMap((c, x) =>
            c === '#'
              ? [
                  new BoxGeometry(size * 1.001, size * 0.95, size * 1.001).translate(
                    (x - (w - 1) / 2) * size,
                    0,
                    (2 - y) * size,
                  ),
                ]
              : [],
          ),
        )
        return mergeGeometries(boxes)
      }),
    [sim],
  )
  const socketGeometry = useMemo(() => {
    const g = hexNut(1.5, 2.6)
    return g
  }, [])
  useEffect(
    () => () => {
      for (const g of glyphs) {
        g.dispose()
      }
      socketGeometry.dispose()
    },
    [glyphs, socketGeometry],
  )
  useFrame(({ camera }) => {
    const t = sim.time
    letters.current.forEach((g, i) => {
      if (!g) {
        return
      }
      const got = sim.letters[i]
      const want = got ? 0 : 1
      g.scale.setScalar(g.scale.x + (want - g.scale.x) * 0.18)
      // Never in the way of the camera.
      g.visible = g.scale.x > 0.03 && g.position.distanceTo(camera.position) > 8
      g.rotation.z = t * 2.1 + i + (got ? (1 - g.scale.x) * 9 : 0)
      g.position.z = sim.park.letters[i]!.position.z + Math.sin(t * 2.6 + i) * 0.35
    })
    must(socket.current, 'current').visible = !sim.secret
    must(socket.current, 'current').rotation.z = t * 1.4
  })
  return (
    <>
      {sim.park.letters.map((l, i) => (
        <group key={i} position={l.position} ref={(g) => void (letters.current[i] = g)}>
          <mesh geometry={glyphs[i]!} castShadow>
            <meshStandardMaterial
              color="#ffc531"
              emissive="#ff9d00"
              emissiveIntensity={0.45}
              metalness={0.15}
              roughness={0.22}
            />
          </mesh>
        </group>
      ))}
      <group ref={socket} position={sim.park.secret}>
        <mesh geometry={socketGeometry} castShadow rotation={[0.35, 0, 0]}>
          <meshStandardMaterial
            color="#f3f6fb"
            metalness={0.9}
            roughness={0.18}
            emissive="#7dd3fc"
            emissiveIntensity={0.35}
          />
        </mesh>
      </group>
    </>
  )
}

/** A label on a stick of light over the next line of the traveler. */
export const Beacon = ({ sim, orders, on }: { sim: Sim; orders: Orders; on: boolean }) => {
  'use no memo' // changes three.js objects and the live game in frames
  const group = useRef<Group>(null)
  const shown = useRef<Stop | undefined>(undefined)
  const label = useRef(0)
  const { canvas, map, tag, beam } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    const tag = new Sprite(new SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }))
    tag.renderOrder = 8
    tag.position.z = 15
    const beam = new Mesh(
      new CylinderGeometry(0.22, 0.22, 12, 8).rotateX(Math.PI / 2).translate(0, 0, 6.5),
      new MeshBasicMaterial({ color: '#ffc531', transparent: true, opacity: 0.75, depthWrite: false }),
    )
    return { canvas, map, tag, beam }
  }, [])
  useEffect(
    () => () => {
      map.dispose()
      tag.material.dispose()
      beam.geometry.dispose()
      beam.material.dispose()
    },
    [map, tag, beam],
  )
  useFrame(({ camera, size }) => {
    const g = must(group.current, 'current')
    const stop = on ? orders.stop : undefined
    g.visible = !!stop
    if (!stop) {
      return void ((shown.current = undefined), (label.current = 0))
    }
    if (stop !== shown.current) {
      shown.current = stop
      const c = must(canvas.getContext('2d'))
      c.clearRect(0, 0, 512, 128)
      c.font = '60px Skate, Impact, sans-serif'
      const text = stop.ops.length !== 0 ? stop.name : `${orders.stops.indexOf(stop) + 1}. ${stop.name}`
      const wide = Math.min(490, c.measureText(text).width + 44)
      c.fillStyle = '#ffc531'
      c.beginPath()
      c.roundRect(256 - wide / 2, 18, wide, 92, 18)
      c.fill()
      c.fillStyle = '#1b1430'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(text, 256, 67, 450)
      map.needsUpdate = true
      g.position.copy(stop.at)
    }
    // An edge is marked where you are along it, not in its middle.
    if (stop.kind === 'grind') {
      let near = Infinity
      for (const r of stop.rails) {
        for (let d = 6; d < r.length - 5; d += 8) {
          railPoint(r, d, p)
          const far = p.distanceToSquared(sim.p)
          if (far < near) {
            ;[near] = [far, g.position.copy(p)]
          }
        }
      }
    }
    const far = Math.max(14, p.copy(g.position).distanceTo(camera.position))
    tag.scale.set(far * 0.2, far * 0.05, 1)
    tag.position.z = 14 + far * 0.02
    const fade = MathUtils.clamp((far - 14) / 14, 0, 0.92)
    beam.material.opacity = fade
    // The label is only for a goal that is in view and some way off, and never over the skater, the trick text or the
    // groups in the corners.
    ahead
      .copy(g.position)
      .setZ(g.position.z + tag.position.z)
      .project(camera)
    here.copy(sim.p).project(camera)
    const aspect = size.width / size.height
    const seen =
      ahead.z < 1 &&
      Math.abs(ahead.x) < 0.9 &&
      Math.abs(ahead.y) < 0.85 &&
      g.position.distanceTo(sim.p) > FAR_ENOUGH &&
      Math.hypot((ahead.x - here.x) * aspect, ahead.y - here.y) > 0.5 &&
      !(ahead.y < -0.45 && Math.abs(ahead.x) < 0.5) &&
      !(ahead.x < -0.45 && ahead.y > 0.3) &&
      !(ahead.x > 0.55 && ahead.y > 0.3)
    label.current += ((seen ? fade : 0) - label.current) * 0.15
    tag.material.opacity = label.current
  })
  return (
    <group ref={group} visible={false}>
      <primitive object={tag} />
      <primitive object={beam} />
    </group>
  )
}
