// Small pictures for the menu: the drivers' portraits and the course on the part.
import { isMesh } from '../../core/surface'
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Part } from '../../core/part'
import type { CoursePlan } from './courses'
import { RACERS } from './state'
import { makeKart } from './models'
import { buildTrack, type Track } from './track'

const studio = (w: number, h: number) => {
  const gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  gl.setSize(w, h)
  const scene = new Scene()
  const pmrem = new PMREMGenerator(gl)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = env.texture
  return {
    gl,
    scene,
    close: () => {
      env.dispose()
      pmrem.dispose()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}

/** Mug shots for the menu. */
export const portraits = () => {
  const { gl, scene, close } = studio(200, 200)
  const key = new DirectionalLight('#fff', 2.2)
  key.position.set(-3, 5, -6)
  scene.add(key, new HemisphereLight('#fff', '#88f', 0.7))
  const camera = new PerspectiveCamera(28, 1, 0.1, 100)
  camera.position.set(-5.6, 4.6, -10.4)
  camera.lookAt(0, 1.95, 0)
  const shots = RACERS.map((racer) => {
    const model = makeKart(racer)
    scene.add(model.root)
    gl.render(scene, camera)
    scene.remove(model.root)
    model.geometries.forEach((g) => g.dispose())
    return gl.domElement.toDataURL()
  })
  close()
  return shots
}

/** The whole course on the part, for its card. */
export const preview = (part: Part, plan: CoursePlan, known?: Track) => {
  const track = known ?? buildTrack(part, plan)
  const { gl, scene, close } = studio(600, 264)
  gl.setClearColor(plan.night ? '#0d1226' : '#8fa2b4', 1)
  const sun = new DirectionalLight(plan.night ? '#ffbe78' : '#fff', plan.night ? 2 : 2.4)
  sun.position.set(-0.5, -0.6, 1)
  scene.environmentIntensity = plan.night ? 0.25 : 0.6
  scene.add(sun)
  // Copies, because this renderer goes away again.
  const body = new BufferGeometry()
  for (const name of ['position', 'normal']) {
    body.setAttribute(name, new BufferAttribute(part.geometry.getAttribute(name).array, 3))
  }
  scene.add(new Mesh(body, new MeshStandardMaterial({ color: '#c9cdd3', metalness: 0.5, roughness: 0.45 })))
  for (const skin of track.skins) {
    scene.add(new Mesh(skin.geometry.clone(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })))
  }
  const { main } = track
  const pts = main.C.filter((_, i) => i % 4 === 0)
  const line = (r: number, color: string, order: number) => {
    const m = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(pts, true), pts.length * 2, r, 6, true),
      new MeshBasicMaterial({ color, depthTest: false, transparent: true }),
    )
    m.renderOrder = order
    scene.add(m)
  }
  line(3.2, '#14161f', 1)
  line(2, plan.night ? '#ff8a2e' : '#ff2f55', 2)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 3000)
  camera.up.set(0, 0, 1)
  const middle = new Vector3()
  camera.position.set(-0.35, -1, 1.05).multiplyScalar(900)
  camera.lookAt(middle)
  camera.updateMatrixWorld()
  let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const p of [...pts, part.min, part.max]) {
    const q = p.clone().applyMatrix4(camera.matrixWorldInverse)
    l = Math.min(l, q.x)
    r = Math.max(r, q.x)
    b = Math.min(b, q.y)
    t = Math.max(t, q.y)
  }
  const h = Math.max((t - b) * 0.58, ((r - l) * 0.54 * 264) / 600)
  const [cx, cy] = [(l + r) / 2, (b + t) / 2]
  Object.assign(camera, { left: cx - (h * 600) / 264, right: cx + (h * 600) / 264, top: cy + h, bottom: cy - h })
  camera.updateProjectionMatrix()
  gl.render(scene, camera)
  const out = gl.domElement.toDataURL('image/jpeg', 0.85)
  scene.traverse((o) => {
    if (isMesh(o)) {
      o.geometry.dispose()
    }
  })
  close()
  return out
}
