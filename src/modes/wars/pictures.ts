import { must } from '../../core/must'
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Matrix4,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { lookOf, Pose } from './crew'
import { Doll } from './doll'
import { modelOf } from './guns'
import { BONES, Kit, Puppet, solve } from './puppet'
import { type KindId, kind, KINDS } from './roster'
import { compiled } from './lens'
import { Unit } from './sim'
import { type TurretId, TURRETS } from './turrets'

/* Pictures of the workers and machines for the buttons, taken by the renderer of the game. */

type Posed = 'stand' | 'walk' | 'wind' | 'hit' | 'down' | 'stun'

/** How big the pictures on the buttons are, and of the owner of the other shop. */
const FACE = 176
const MOST = 400
export const faceOf = (r: { face: KindId; color: string; dark: string }) => portrait(r.face, [r.color, r.dark], MOST)
/** Takes the pictures for the buttons, one at a time. */
class Studio {
  private readonly gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(24, 1, 0.1, 200)
  private readonly paper = must(document.createElement('canvas').getContext('2d'))
  /** Never drawn: while they are here the shaders stay, instead of being made again for every picture. */
  private readonly models = [0.09, 0.1].map(
    (outline) => new Puppet(new Kit().box([1, 1, 1], '#ffffff', [0, 0, 0]).done(), 1, { outline }),
  )
  constructor() {
    this.scene.environmentIntensity = 0.75
    const key = new DirectionalLight('#fff3df', 2.6)
    key.position.set(6, -7, 11)
    this.scene.add(key, new HemisphereLight('#eaf2ff', '#8a7a9a', 0.8))
    this.camera.up.set(0, 0, 1)
    this.gl.setSize(MOST, MOST, false)
  }
  private light() {
    if (this.scene.environment) {
      return
    }
    const pmrem = new PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
  }
  /** Gets the shaders ready on the side, so the page keeps moving. */
  async warm(pause: () => Promise<void>) {
    const { gl, scene, camera, models } = this
    const room = new RoomEnvironment()
    await pause()
    const lit = await compiled(gl, room)
    this.light()
    lit()
    await pause()
    scene.add(...models.flatMap((m) => m.root))
    await gl.compileAsync(scene, camera)
    scene.remove(...models.flatMap((m) => m.root))
    room.dispose()
  }
  private shoot(puppet: Puppet, size: number) {
    const { gl, scene, camera } = this
    puppet.finish()
    this.light()
    // Always the same canvas, small pictures in its corner: a new size would keep everybody waiting.
    if (gl.domElement.width < size) {
      gl.setSize(size, size, false)
    }
    gl.setViewport(0, 0, size, size)
    scene.add(...puppet.root)
    gl.render(scene, camera)
    scene.remove(...puppet.root)
    puppet.dispose()
    // The shadow goes into the picture: as a filter on the page it would be worked out again for every frame.
    const { paper } = this
    paper.canvas.width = paper.canvas.height = size
    paper.shadowColor = '#0006'
    paper.shadowBlur = size * 0.03
    paper.shadowOffsetY = size * 0.025
    paper.drawImage(gl.domElement, 0, gl.domElement.height - size, size, size, 0, 0, size, size)
    return paper.canvas.toDataURL()
  }
  worker(id: KindId, colors: [string, string], size: number, pose: Posed = 'stand', view = 0.62) {
    const [team, dark] = [new Color(colors[0]), new Color(colors[1])]
    const k = kind[id]
    const look = lookOf(id)
    // A copy, because another renderer has the real one.
    const puppet = new Puppet(look.geometry.clone(), 1)
    const u = new Unit(0, k, 0, 0, false)
    const doll = new Doll(u)
    const at = new Matrix4().makeRotationZ(-view).multiply(new Matrix4().makeScale(look.size, look.size, look.size))
    const run = (t: number, from: number, each: () => void) => {
      for (let i = 0; i < t * 60; i++) {
        each()
        u.keepOld()
        doll.pose(at, from + i / 60, 1 / 60)
      }
    }
    run(0.4, 0.4, () => {})
    if (pose === 'walk') {
      run(0.72, 0.8, () => {
        u.walked += k.speed / 60
      })
    }
    if (pose === 'wind' || pose === 'hit') {
      u.state = 'wind'
      u.span = u.timer = k.wind
      run(k.wind, 1, () => {
        u.timer -= 1 / 60
      })
    }
    if (pose === 'hit') {
      u.state = 'rest'
      u.blows++
      run(0.13, 2, () => {})
    }
    if (pose === 'stun') {
      u.stun = 1
      run(0.5, 1, () => {})
    }
    if (pose === 'down') {
      u.state = 'down'
      u.span = 2
      u.timer = 2
      run(0.8, 1, () => {
        u.timer -= 1 / 60
      })
    }
    puppet.start()
    puppet.put(doll.joints, look.bones.length, team, dark, 0, 1, 1)
    const tall = { heavy: 12.6, cheap: 9.4, ranged: 9.4 }[k.role] * (id === 'drone' ? 0.75 : 1)
    this.camera.position.set(tall * 2.7, -tall * 0.6, tall * 1.15)
    this.camera.lookAt(new Vector3(id === 'oldhand' ? 0.5 : 0.8, 0, tall * (id === 'drone' ? 0.2 : 0.42)))
    return this.shoot(puppet, size)
  }
  turret(id: TurretId, colors: [string, string], size: number) {
    const [team, dark] = [new Color(colors[0]), new Color(colors[1])]
    const model = modelOf(id)
    const puppet = new Puppet(model.geometry.clone(), 1, { outline: 0.1 })
    const n = model.bones.length
    const pose = new Pose(n)
    if (id === 'hoist') {
      pose.slide(2, 9).slide(4, 0, 0, -3)
    } else {
      model.pose(pose, { yaw: 0, pitch: 0.06, kick: 0, load: 1, time: 0.3, since: 9, shots: 0, live: false })
    }
    const joints = Array.from({ length: BONES }, () => new Matrix4())
    const turn = new Matrix4().makeRotationZ(0.3)
    solve(model.bones, pose.a, turn, joints)
    puppet.start()
    puppet.put(joints, n, team, dark, 0, 1, 0.4)
    const box =
      model.geometry.boundingBox ??
      (model.geometry.computeBoundingBox(), must(model.geometry.boundingBox, 'boundingBox'))
    const mid = box.getCenter(new Vector3()).applyMatrix4(turn)
    const far = box.getSize(new Vector3()).length() * (id === 'hoist' ? 1.75 : 2.05)
    this.camera.position.set(mid.x + far * 0.72, mid.y - far * 0.52, mid.z + far * 0.4)
    this.camera.lookAt(mid)
    return this.shoot(puppet, size)
  }
  close() {
    for (const m of this.models) {
      m.dispose()
    }
    this.scene.environment?.dispose()
    this.gl.dispose()
    this.gl.forceContextLoss()
  }
}

let studio: Studio | null = null
const open = () => (studio ??= new Studio())
export const closeStudio = () => {
  studio?.close()
  studio = null
}
const known = new Map<string, string>()
/** One worker. Quick, once the studio is open. */
export const portrait = (id: KindId, colors: [string, string], size: number) => {
  const key = `${id}${colors.join()}${size}`
  let face = known.get(key)
  if (!face) {
    known.set(key, (face = open().worker(id, colors, size)))
  }
  return face
}
/** Everybody and everything that has a button, by id. */
export const everybody = async (colors: [string, string], pause: () => Promise<void>, tell: (done: number) => void) => {
  const out: Record<string, string> = {}
  const all = KINDS.length + TURRETS.length
  let n = 0
  await pause()
  await open().warm(pause)
  for (const k of KINDS) {
    await pause()
    out[k.id] = portrait(k.id, colors, FACE)
    tell(++n / all)
  }
  for (const t of TURRETS) {
    await pause()
    const key = `${t.id}${colors.join()}`
    let face = known.get(key)
    if (!face) {
      known.set(key, (face = open().turret(t.id, colors, FACE)))
    }
    out[t.id] = face
    tell(++n / all)
  }
  return out
}
/** For looking at them in every pose. */
export const portraits = (
  colors: [string, string],
  size: number,
  kinds: Array<KindId>,
  as: Array<Posed> = ['stand'],
  view = 0.62,
) =>
  Object.fromEntries(
    kinds.flatMap((id) =>
      as.map((pose) => [as.length > 1 ? `${id}-${pose}` : id, open().worker(id, colors, size, pose, view)] as const),
    ),
  )
