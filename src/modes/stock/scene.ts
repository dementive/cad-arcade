// Everything there is to see in Bar Stock. The simulation knows nothing about it.
import { isMesh } from '../../core/surface'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  HalfFloatType,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  MirroredRepeatWrapping,
  Object3D,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  type Texture,
  TorusGeometry,
  type Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { breathe } from '../../core/Loading'
import { must } from '../../core/must'
import type { Part } from '../../core/part'
import { FINDS } from './finds'
import { Fx } from './fx'
import { DEEP, type Look, lampAt, makeLook, Maps, ready } from './look'
import { canvas, findModel, goodShapes, isTexture, Machine, melt, person, sign } from './models'
import { boundsOf, etch, fitBox, Live, nameOfPart, Parts } from './parts'
import { GOODS, H, LAYERS, layerAt, OPEN, TAP, W } from './rules'
import type { Sim, SimEvent } from './sim'
import { BOX, FIND, JAW, PAD, PAD_HALF } from './world'
import { makeEnv, backdrop, facing, settled } from './backdrop'

const LANE = -0.56
const CHIP = ['#3fae93', '#dfe6ee', '#f0bd4a', '#8f9db8', '#b99ad0']

/** As much of a post-processing pass as matters for getting its shaders ready. */
export interface Pass {
  fullscreenMaterial?: Material
  renderToScreen: boolean
  effects?: Array<{
    luminancePass?: Pass
    mipmapBlurPass?: { downsamplingMaterial: Material; upsamplingMaterial: Material; resolution: Vector2 }
    setSize: (w: number, h: number) => void
  }>
}

interface Flyer {
  mesh: Object3D
  x: number
  y: number
  t: number
}

/** Everything there is to see. The simulation knows nothing about it. */
export class StockScene {
  scene = new Scene()
  maps!: Maps
  look!: Look
  machine!: Machine
  fx!: Fx
  parts!: Parts
  live!: Live
  /** Where the camera is, eased. */
  private readonly cam = new Vector3(PAD, 1.5, 24)
  private shakeBy = 0
  private jolt = 0
  private squash = 0
  private squashV = 0
  private lean = 0
  private turn = 0
  private spin = 0
  private roll = 0
  private nose = 1
  private belly = 0
  private ahead = 0
  private time = 0
  private relit = 0
  private stale = false
  private terrain!: Mesh
  private goods: Array<InstancedMesh<BufferGeometry, MeshStandardMaterial>> = []
  private taps!: InstancedMesh
  private lamps!: InstancedMesh
  private bulbs!: InstancedMesh
  private row = -999
  private col = -999
  private readonly finds = new Map<number, Group>()
  private readonly boxes: Array<{ t: number; mesh: Group }> = []
  private readonly rocks: Array<Mesh> = []
  private charge!: Group
  private readonly flyers: Array<Flyer> = []
  env!: Texture
  gary!: ReturnType<typeof person>
  private board!: Mesh<BufferGeometry, MeshBasicMaterial>
  private deb!: ReturnType<typeof person>
  private readonly camp = new Group()
  private readonly homeCamp = new Group()
  /** 0 far out over the whole block, 1 close behind the machine. */
  near = 1
  /** What the camera looks at when it is not the machine. */
  watch: { x: number; y: number; dist: number } | null = null

  /** 0 is the title, with the block still whole; 1 is the game. */
  intro = 1
  /** Stepped back to look at one of the parts whole: which, and how far (0 to 1). */
  tour: number | null = null
  /** Whether the half that was sawn off is back on it, or only hinted at. */
  whole = false
  private back = 0
  private toured = 0
  private sweep = 0
  private buzz = 0

  readonly gl: WebGLRenderer
  readonly sim: Sim
  readonly part: Part
  readonly edges: Float32Array
  constructor(gl: WebGLRenderer, sim: Sim, part: Part, edges: Float32Array) {
    this.gl = gl
    this.sim = sim
    this.part = part
    this.edges = edges
  }

  /** Makes everything, a piece at a time, so that the page never stands still. `say` hears how far along it is, 0 to 1. */
  async build(camera: PerspectiveCamera, say: (done: number) => void) {
    const steps = this.steps(camera)
    let n = 0
    for (;;) {
      await breathe()
      if (this.gone()) {
        return
      }
      const { done } = steps.next()
      say(Math.min(0.6, ++n / 24))
      if (done) {
        break
      }
    }
    // Shaders and pictures go to the graphics card before anybody looks.
    const { gl, scene } = this
    const target = new WebGLRenderTarget(8, 8, { type: HalfFloatType })
    const hidden: Array<Object3D> = []
    scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o)
        o.visible = true
      }
    })
    gl.setRenderTarget(target)
    const compiled = gl.compileAsync(scene, camera)
    gl.setRenderTarget(null)
    const small = this.live.compile(gl)
    say(0.62)
    await Promise.race([Promise.all([compiled, small]), new Promise((go) => setTimeout(go, 12_000))])
    await settled(gl)
    if (this.gone()) {
      return
    }
    const maps = new Set<Texture>()
    scene.traverse((o) => {
      if (isMesh(o) && !Array.isArray(o.material) && 'map' in o.material && isTexture(o.material.map)) {
        maps.add(o.material.map)
      }
    })
    for (const t of [this.maps.field, this.maps.stuff, this.maps.vein, this.maps.glow, this.maps.coat, ...maps]) {
      await breathe()
      if (this.gone()) {
        return
      }
      gl.initTexture(t)
    }
    // One thing at a time, so that no frame has to take in all of it.
    const things = scene.children.filter((o) => o.visible)
    for (const o of things) {
      o.visible = false
    }
    for (let i = 0; i < things.length; i++) {
      things[i]!.visible = true
      gl.setRenderTarget(target)
      gl.render(scene, camera)
      gl.setRenderTarget(null)
      things[i]!.visible = false
      if (i % 3 === 0) {
        await breathe()
        if (this.gone()) {
          return
        }
      }
      say(0.75 + (0.25 * i) / things.length)
    }
    for (const o of things) {
      o.visible = true
    }
    for (const o of hidden) {
      o.visible = false
    }
    target.dispose()
    this.stale = true
  }
  private over = false
  /** Whether it has been disposed of. A method, because it can change while an async build waits. */
  gone() {
    return this.over
  }

  /** The same for what is done to the finished picture: glow, tone, dark corners. */
  async warm(passes: Array<Pass>) {
    const { gl } = this
    const all: Array<{ material: Material; last: boolean }> = []
    for (const pass of passes) {
      for (const e of pass.effects ?? []) {
        if (e.mipmapBlurPass) {
          // Glow is soft: a quarter of the pixels will do.
          const full = e.setSize.bind(e)
          e.setSize = (w, h) => full(Math.ceil(w / 2), Math.ceil(h / 2))
          const { x, y } = e.mipmapBlurPass.resolution
          e.setSize(x, y)
        }
        if (e.luminancePass?.fullscreenMaterial) {
          all.push({ material: e.luminancePass.fullscreenMaterial, last: false })
        }
        if (e.mipmapBlurPass) {
          all.push(
            { material: e.mipmapBlurPass.downsamplingMaterial, last: false },
            { material: e.mipmapBlurPass.upsamplingMaterial, last: false },
          )
        }
      }
      if (pass.fullscreenMaterial) {
        all.push({ material: pass.fullscreenMaterial, last: pass.renderToScreen })
      }
    }
    const target = new WebGLRenderTarget(8, 8, { type: HalfFloatType })
    const quad = new Mesh(new PlaneGeometry(2, 2))
    quad.frustumCulled = false
    const scene = new Scene().add(quad)
    const camera = new OrthographicCamera()
    for (const draw of [false, true]) {
      for (const { material, last } of all) {
        quad.material = material
        gl.setRenderTarget(last ? null : target)
        if (draw) {
          gl.render(scene, camera)
        } else {
          gl.compile(scene, camera)
        }
        gl.setRenderTarget(null)
        if (draw) {
          await breathe()
        }
        if (this.gone()) {
          return
        }
      }
      await settled(gl)
    }
    quad.geometry.dispose()
    target.dispose()
  }

  private *steps(camera: PerspectiveCamera) {
    const { gl, sim, part } = this
    ready(gl)
    gl.localClippingEnabled = true
    const { world } = sim
    this.maps = new Maps(world)
    yield
    this.look = makeLook(gl, this.maps)
    const { lit } = this.look
    this.look.projection.value = camera.projectionMatrix
    this.look.view.value = camera.matrixWorldInverse
    yield
    this.env = makeEnv(gl)
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.9
    this.scene.background = new Color('#0a0d18')

    this.terrain = new Mesh(new PlaneGeometry(1, 1), this.look.terrain)
    this.terrain.frustumCulled = false
    this.scene.add(this.terrain)

    yield
    this.machine = new Machine(this.look)
    this.machine.dress(sim.levels)
    this.scene.add(this.machine.root)
    this.fx = new Fx(this.scene, this.look, world)
    yield

    const lines = new BufferGeometry().setAttribute('position', new BufferAttribute(this.edges, 3))
    this.parts = new Parts(this.scene, part, this.look, world, lines)
    this.parts.stock(sim.clean)
    yield
    this.scene.add(etch(world, nameOfPart(part)))
    yield
    this.live = new Live(part, this.look, world, this.env, lines)
    yield

    this.goods = goodShapes().map((g, i) => {
      const shiny = i === 9 ? { roughness: 0.02, metalness: 0.25 } : { roughness: 0.27, metalness: 0.5 }
      const mesh = new InstancedMesh(
        g,
        lit({ color: GOODS[i]!.color, ...shiny, flatShading: i === 9 || i === 0 }, { out: true }),
        220,
      )
      mesh.frustumCulled = false
      this.scene.add(mesh)
      return mesh
    })
    yield
    const tapShape = new CylinderGeometry(0.13, 0.16, 0.85, 18, 26)
    const p = tapShape.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      const a = Math.atan2(z, x)
      const k = (1 + 0.11 * Math.sin(y * 74 + a)) * (Math.abs(Math.sin(a * 1.5)) < 0.32 ? 0.62 : 1)
      p.setXYZ(i, x * k, y + (y > 0.42 ? Math.sin(a * 3) * 0.06 : 0), z * k)
    }
    tapShape.computeVertexNormals()
    this.taps = new InstancedMesh(tapShape, lit({ color: '#d6a63a', roughness: 0.25, metalness: 1 }, { out: true }), 90)
    this.taps.frustumCulled = false
    this.scene.add(this.taps)
    this.lamps = new InstancedMesh(
      new CylinderGeometry(0.035, 0.06, 0.07, 12),
      lit({ color: '#2a2d33', roughness: 0.5 }, { own: 0.2 }),
      120,
    )
    const glow = new MeshBasicMaterial({ color: new Color('#ffc777').multiplyScalar(2.4), toneMapped: false })
    this.bulbs = new InstancedMesh(new SphereGeometry(0.042, 10, 8), glow, 120)
    this.lamps.frustumCulled = this.bulbs.frustumCulled = false
    this.scene.add(this.lamps, this.bulbs)

    const rock = new IcosahedronGeometry(0.42, 1)
    const q = rock.getAttribute('position')
    for (let i = 0; i < q.count; i++) {
      const k = 0.86 + 0.2 * Math.sin(q.getX(i) * 13 + q.getY(i) * 17 + q.getZ(i) * 11)
      q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k)
    }
    rock.computeVertexNormals()
    for (let i = 0; i < 5; i++) {
      const m = new Mesh(
        rock,
        lit({ color: '#8c93a3', roughness: 0.5, metalness: 0.7, flatShading: true }, { own: 0.1, out: true }),
      )
      m.visible = false
      this.rocks.push(m)
      this.scene.add(m)
    }
    this.charge = new Group()
    const stick = new CylinderGeometry(0.05, 0.05, 0.3, 14).rotateZ(Math.PI / 2)
    for (const [y, z] of [
      [0, 0.05],
      [0, -0.05],
      [0.085, 0],
    ] as const) {
      const m = new Mesh(stick, lit({ color: '#e0342b', roughness: 0.4 }, { own: 0.3 }))
      m.position.set(0, y, z)
      this.charge.add(m)
    }
    this.charge.add(
      new Mesh(
        new SphereGeometry(0.035, 10, 8).translate(0.12, 0.15, 0.02),
        new MeshBasicMaterial({ color: '#ff5533', toneMapped: false }),
      ),
    )
    this.charge.visible = false
    this.scene.add(this.charge)

    yield
    for (let t = 0; t < W * H; t++) {
      if (world.loot[t] === BOX) {
        this.boxes.push({ t, mesh: this.place(findModel(this.look, 'box'), t, false) })
      }
      const code = Math.max(world.ore[t]!, world.loot[t]!)
      if (code >= FIND) {
        this.finds.set(t, this.place(findModel(this.look, FINDS[code - FIND]!.shape), t, world.ore[t]! >= FIND))
      }
    }

    this.gary = person(this.look, { shirt: '#7a5a3a', hat: '#e8a020', beard: '#e9e6de', own: 0.1 })
    this.deb = person(this.look, { shirt: '#2f6fb3', hat: '#f2f2f2', own: 0.05 })
    yield
    yield* this.surface(lit)
    yield
    this.bottom(lit)
    this.cam.set(sim.x, -sim.y + 1.4, this.reach())
  }

  private place(mesh: Group, t: number, buried: boolean) {
    const [x, y] = [t % W, (t / W) | 0]
    mesh.position.set(x + 0.5, buried ? -y - 0.5 : -y - 0.78, buried ? 0.02 : LANE)
    if (buried) {
      mesh.rotation.set(((x * 7) % 5) * 0.09 - 0.18, ((y * 3) % 7) * 0.12 - 0.36, ((x + y * 5) % 9) * 0.16 - 0.6)
    } else {
      mesh.rotation.y = -0.35
    }
    this.scene.add(mesh)
    return mesh
  }

  private *surface(lit: Look['lit']) {
    const { scene } = this
    const view = backdrop()
    view.wrapS = MirroredRepeatWrapping
    view.repeat.x = 3
    view.offset.x = -1
    const bg = new Mesh(new PlaneGeometry(330, 55), new MeshBasicMaterial({ map: view, toneMapped: false }))
    bg.position.set(W / 2, 17, -34)
    scene.add(bg)
    yield
    const face = facing()
    face.repeat.set(9, 1.2)
    const top = new Mesh(
      new PlaneGeometry(W, 12),
      lit({ map: face, color: '#7fd0bb', roughness: 0.42, metalness: 0.2 }),
    )
    top.rotation.x = -Math.PI / 2
    top.position.set(W / 2, 0, -DEEP - 6)
    scene.add(top)
    // The vise: two jaws the size of buildings.
    const jaw = lit({ color: '#9aa5b3', roughness: 0.42, metalness: 0.7 })
    for (const s of [-1, 1]) {
      const g = new Group()
      const m = new Mesh(new BoxGeometry(12, H + 12, 15), jaw)
      m.position.set(0, -(H + 12) / 2 + JAW, -6.6)
      g.add(m)
      const label = new Mesh(
        new PlaneGeometry(3.4, 1.1),
        lit({
          map: sign(
            3.4,
            1.1,
            [
              ['6 INCH VISE', 1.1],
              ['DO NOT OVERTIGHTEN', 0.6],
            ],
            '#c8372d',
            '#fff',
          ),
          roughness: 0.6,
        }),
      )
      label.position.set(s * -3.2, 0.7, 0.93)
      g.add(label)
      g.position.x = s < 0 ? -6 + JAW : W + 6 - JAW
      scene.add(g)
    }
    const table = new Mesh(new BoxGeometry(W + 30, 9, 16), lit({ color: '#76808e', roughness: 0.5, metalness: 0.6 }))
    table.position.set(W / 2, -(H - 2) - 4.5 - 0.01, -DEEP - 8.02)
    scene.add(table)
    const lip = new Mesh(new BoxGeometry(W + 30, 9, 1), table.material)
    lip.position.set(W / 2, -(H - 2) - 4.5 - 0.1, 0.42)
    scene.add(lip)

    yield
    // The shop.
    const shop = new Group()
    shop.position.set(PAD + 0.5, 0, -DEEP)
    scene.add(shop)
    const o = { own: 0.04 }
    const add = <M extends Material>(g: BufferGeometry, m: M, x = 0, y = 0, z = 0, ry = 0) => {
      const mesh = new Mesh(g, m)
      mesh.position.set(x, y, z)
      mesh.rotation.y = ry
      shop.add(mesh)
      return mesh
    }
    const tin = canvas(256, 256, (g) => {
      for (let i = 0; i < 32; i++) {
        const k = g.createLinearGradient(i * 8, 0, i * 8 + 8, 0)
        k.addColorStop(0, '#8fa0b4')
        k.addColorStop(0.5, '#e6edf5')
        k.addColorStop(1, '#8fa0b4')
        g.fillStyle = k
        g.fillRect(i * 8, 0, 8, 256)
      }
      g.fillStyle = '#7a4a2a30'
      for (let i = 0; i < 40; i++) {
        g.fillRect((i * 67) % 256, 150 + ((i * 31) % 106), 3, 40)
      }
    })
    const wall = lit({ map: tin, color: '#5f93c8', roughness: 0.5, metalness: 0.3 }, o)
    const dark = lit({ color: '#22252c', roughness: 0.7, metalness: 0.3 }, o)
    const red = lit({ color: '#d63a2f', roughness: 0.4 }, o)
    const cream = lit({ color: '#f3ead2', roughness: 0.6 }, o)
    const steel = lit({ color: '#c2cad4', roughness: 0.3, metalness: 1 }, o)
    add(new BoxGeometry(6.6, 3, 0.16), wall, 0, 1.5, -4)
    add(new BoxGeometry(0.16, 3, 2.6), wall, -3.3, 1.5, -2.7)
    add(new BoxGeometry(0.16, 3, 2.6), wall, 3.3, 1.5, -2.7)
    add(new BoxGeometry(2, 3, 0.16), wall, -2.3, 1.5, -1.4)
    add(new BoxGeometry(1.3, 3, 0.16), wall, 2.65, 1.5, -1.4)
    add(new BoxGeometry(3.3, 0.75, 0.16), wall, 0.35, 2.63, -1.4)
    const roof = add(new BoxGeometry(7.1, 0.14, 3.2), dark, 0, 3.06, -2.7)
    roof.rotation.x = 0.03
    add(new BoxGeometry(3.3, 0.08, 0.2), steel, 0.35, 2.24, -1.32)
    for (let i = 0; i < 4; i++) {
      add(new BoxGeometry(3.24, 0.16, 0.05), steel, 0.35, 2.17 - i * 0.05, -1.36 + i * 0.012)
    }
    const warm = new MeshBasicMaterial({ color: new Color('#ffd9a0').multiplyScalar(1.5), toneMapped: false })
    add(new BoxGeometry(1.8, 0.05, 0.12), warm, 0.35, 2.75, -2.6)
    add(
      new PlaneGeometry(3.3, 2.3),
      new MeshBasicMaterial({
        map: canvas(512, 360, (g) => {
          const k = g.createRadialGradient(256, 60, 20, 256, 160, 330)
          k.addColorStop(0, '#ffdda6')
          k.addColorStop(1, '#6a4a34')
          g.fillStyle = k
          g.fillRect(0, 0, 512, 360)
          // Shelves of boxes, all labelled Misc.
          for (let r = 0; r < 3; r++) {
            g.fillStyle = '#3a2a22'
            g.fillRect(16, 110 + r * 80, 480, 9)
            for (let i = 0; i < 9; i++) {
              const h = 28 + ((i * 37 + r * 19) % 30)
              g.fillStyle = ['#b8412f', '#d8a13a', '#4a7f9a', '#8a8f98', '#6b8f4e'][(i * 3 + r) % 5]!
              g.fillRect(24 + i * 53, 110 + r * 80 - h, 44, h)
              g.fillStyle = '#fff8'
              g.fillRect(31 + i * 53, 110 + r * 80 - h * 0.6, 30, 9)
            }
          }
        }),
      }),
      0.35,
      1.15,
      -3.88,
    )
    add(new BoxGeometry(5.4, 1.05, 0.12), dark, 0, 3.75, -1.5)
    this.board = add(new PlaneGeometry(5.3, 0.96), new MeshBasicMaterial({ color: '#e8e8e8' }), 0, 3.75, -1.43)
    for (const x of [-2.2, 2.2]) {
      add(new BoxGeometry(0.1, 0.6, 0.1), steel, x, 3.2, -1.6)
    }
    yield
    // Things that stand about.
    const pump = new Group()
    pump.position.set(3.7, 0, -0.75)
    shop.add(pump)
    const onto = (g: BufferGeometry, m: Material, x: number, y: number, z: number) => {
      const mesh = new Mesh(g, m)
      mesh.position.set(x, y, z)
      pump.add(mesh)
      return mesh
    }
    onto(new BoxGeometry(0.62, 1.15, 0.42), red, 0, 0.6, 0)
    onto(new BoxGeometry(0.7, 0.22, 0.48), cream, 0, 1.28, 0)
    onto(
      new PlaneGeometry(0.5, 0.36),
      new MeshBasicMaterial({
        map: sign(
          0.5,
          0.36,
          [
            ['FUEL', 1],
            ['CHEAPER THAN A TOW', 0.4],
          ],
          '#fff8e4',
          '#b3261d',
        ),
      }),
      0,
      0.92,
      0.216,
    )
    const hose = onto(new TorusGeometry(0.24, 0.028, 8, 20, 4.2), dark, -0.36, 0.62, 0.1)
    hose.rotation.z = 0.8
    for (const [x, z, c] of [
      [4.9, -1.9, red],
      [5.4, -2.5, lit({ color: '#2f7fc2', roughness: 0.45 }, o)],
      [4.65, -2.75, lit({ color: '#3d9a5f', roughness: 0.45 }, o)],
    ] as const) {
      add(new CylinderGeometry(0.26, 0.26, 0.72, 22), c, x, 0.36, z)
      for (const y of [0.24, 0.48]) {
        add(new TorusGeometry(0.262, 0.014, 8, 22).rotateX(Math.PI / 2), c, x, y, z)
      }
      add(new CylinderGeometry(0.24, 0.24, 0.01, 22), steel, x, 0.725, z)
    }
    const cone = lit({ color: '#ff7a1f', roughness: 0.6 }, o)
    for (const x of [-3.45, 4.65]) {
      add(new CylinderGeometry(0.035, 0.15, 0.42, 16), cone, x, 0.23, -0.45)
      add(new BoxGeometry(0.36, 0.04, 0.36), cone, x, 0.02, -0.45)
      add(new CylinderGeometry(0.082, 0.107, 0.1, 16), cream, x, 0.25, -0.45)
    }
    for (const x of [-13.4, 15]) {
      add(new CylinderGeometry(0.04, 0.05, 3.3, 10), steel, x, 1.65, -1.6)
      add(new BoxGeometry(0.7, 0.09, 0.2), dark, x - Math.sign(x) * 0.3, 3.3, -1.6)
      add(new BoxGeometry(0.5, 0.03, 0.14), warm, x - Math.sign(x) * 0.3, 3.24, -1.6)
    }
    melt(shop, [this.board])
    // The pad: a plate with stripes, set flush.
    const stripes = canvas(512, 64, (g) => {
      g.fillStyle = '#ffc531'
      g.fillRect(0, 0, 512, 64)
      g.fillStyle = '#1b1a24'
      for (let i = -1; i < 14; i++) {
        g.beginPath()
        g.moveTo(i * 40, 64)
        g.lineTo(i * 40 + 20, 64)
        g.lineTo(i * 40 + 52, 0)
        g.lineTo(i * 40 + 32, 0)
        g.fill()
      }
    })
    const plate = new Mesh(
      new BoxGeometry(PAD_HALF * 2 + 1, 0.95, 0.05),
      lit({ color: '#8d97a5', roughness: 0.5, metalness: 0.35 }, { own: 0.08, out: true }),
    )
    plate.position.set(PAD + 0.5, -0.5, 0.01)
    scene.add(plate)
    const line = new Mesh(new PlaneGeometry(PAD_HALF * 2 + 1, 0.3), lit({ map: stripes, roughness: 0.6 }, { own: 0.1 }))
    line.position.set(PAD + 0.5, -0.16, 0.045)
    scene.add(line)
    const deck = new Mesh(
      new PlaneGeometry(PAD_HALF * 2 + 1, DEEP),
      lit({ color: '#8f99a6', roughness: 0.45, metalness: 0.9 }, o),
    )
    deck.rotation.x = -Math.PI / 2
    deck.position.set(PAD + 0.5, 0.02, -DEEP / 2)
    scene.add(deck)
    this.deb.root.position.set(PAD - 1.7, 0, -DEEP - 0.55)
    this.deb.root.scale.setScalar(1.55)
    this.deb.arms[1]!.rotation.x = -1.2
    const clip = new Mesh(new BoxGeometry(0.13, 0.17, 0.012), cream)
    clip.position.set(0.1, 0.34, 0.2)
    clip.rotation.x = -0.6
    this.deb.root.add(clip)
    scene.add(this.deb.root)
  }

  private heap(n: number, wide: number, high: number) {
    const socket = new CylinderGeometry(0.055, 0.055, 0.1, 10, 1, true)
    const mesh = new InstancedMesh(
      socket,
      this.look.lit({ color: '#dfe5ec', roughness: 0.16, metalness: 1, side: DoubleSide }, { own: 0.1 }),
      n,
    )
    const o = new Object3D()
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996
      const r = Math.sqrt(i / n)
      const top = high * (1 - r) ** 1.15
      o.position.set(Math.cos(a) * r * wide, Math.max(0.05, top - Math.random() * 0.07), Math.sin(a) * r * wide * 0.36)
      o.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    }
    return mesh
  }

  private bottom(lit: Look['lit']) {
    const { gary, sim } = this
    const { x, y } = sim.world.gary
    this.camp.position.set(x, -y, LANE)
    this.scene.add(this.camp, this.homeCamp)
    const pile = this.heap(900, 1.7, 1.15)
    pile.position.set(2.7, 0, -0.1)
    this.camp.add(pile)
    const wood = lit({ color: '#8a5a34', roughness: 0.8 }, { own: 0.06 })
    const crate = new Mesh(new BoxGeometry(0.42, 0.3, 0.4), wood)
    crate.position.set(0, 0.15, 0)
    this.camp.add(crate)
    const lantern = new Group()
    lantern.position.set(-0.75, 0, 0.1)
    lantern.add(
      new Mesh(new CylinderGeometry(0.08, 0.1, 0.05, 14), lit({ color: '#b02a22', roughness: 0.4 }, { own: 0.1 })),
    )
    const flame = new Mesh(
      new SphereGeometry(0.06, 12, 10).translate(0, 0.12, 0),
      new MeshBasicMaterial({ color: new Color('#ffb454').multiplyScalar(3), toneMapped: false }),
    )
    lantern.add(flame)
    const lid = new Mesh(
      new CylinderGeometry(0.03, 0.085, 0.05, 14),
      lit({ color: '#b02a22', roughness: 0.4 }, { own: 0.1 }),
    )
    lid.position.y = 0.23
    lantern.add(lid)
    this.camp.add(lantern)
    const note = new Mesh(
      new PlaneGeometry(1.5, 0.62),
      lit(
        {
          map: sign(
            1.5,
            0.62,
            [
              ['10 MM', 1.2],
              ['ALL OF THEM', 0.6],
            ],
            '#efe3c4',
            '#5a2d16',
          ),
          roughness: 0.8,
        },
        { own: 0.05 },
      ),
    )
    note.position.set(2.7, 1.75, -0.45)
    this.camp.add(note)
    const post = new Mesh(new BoxGeometry(0.06, 1.7, 0.05), wood)
    post.position.set(2.7, 0.85, -0.5)
    this.camp.add(post)
    gary.root.scale.setScalar(1.1)
    this.camp.add(gary.root)

    // On the back of the machine, for the last trip.
    const rider = person(this.look, { shirt: '#7a5a3a', hat: '#e8a020', beard: '#e9e6de', own: 0.42 })
    rider.root.scale.setScalar(0.62)
    rider.root.position.set(-0.16, 0.42, 0)
    rider.root.rotation.y = Math.PI / 2 - 0.5
    rider.arms[0]!.rotation.z = -2.4
    const load = this.heap(170, 0.3, 0.26)
    load.position.set(-0.17, 0.24, 0)
    this.machine.gary.add(rider.root, load)

    const home = this.heap(900, 2, 1.3)
    home.position.set(PAD + 9.4, 0, -DEEP - 1.2)
    this.homeCamp.add(home)
    this.settleGary()
  }

  /** Puts Gary where he is: down there, on the machine, or by the coffee. */
  settleGary() {
    const { gary, sim } = this
    this.camp.visible = sim.gary === 'down'
    this.homeCamp.visible = sim.gary === 'home'
    this.board.material.map?.dispose()
    this.board.material.map = sign(
      5.3,
      0.96,
      [
        ['DEB & RON, TOOLROOM', 1.15],
        [`FUEL  ·  REPAIRS  ·  NO REFUNDS  ·  ${sim.gary === 'home' ? 'GARY' : 'NO GARY'}`, 0.5],
      ],
      '#ffc531',
      '#1b1a24',
    )
    this.board.material.needsUpdate = true
    if (sim.gary === 'home') {
      this.homeCamp.add(gary.root)
      gary.root.position.set(PAD + 6.7, 0, -DEEP - 0.4)
      gary.root.scale.setScalar(1.55)
      gary.root.rotation.y = 0.3
    } else {
      this.camp.add(gary.root)
      gary.root.position.set(0, 0.16, 0.05)
      gary.root.scale.setScalar(1.1)
    }
  }

  jump() {
    const w = this.watch
    if (w) {
      this.cam.set(w.x, w.y, w.dist)
    } else {
      this.cam.set(this.sim.x, -this.sim.y, this.reach())
    }
    this.stale = true
  }

  /** How far back the camera stands: better lamps are worth seeing. */
  private reach() {
    return 17 + (this.sim.light - 3) * 0.85
  }

  handle(e: SimEvent) {
    const { fx, sim } = this
    const layer = layerAt(Math.max(0, sim.y))
    switch (e.type) {
      case 'bite':
        this.jolt = 0.6
        break
      case 'tile': {
        this.stale = true
        for (let i = 0; i < 7; i++) {
          fx.chip(e.x + 0.5, e.y + 0.5, 0, -2, CHIP[layerAt(e.y)]!, 1.2)
        }
        for (const t of e.flaked) {
          for (let i = 0; i < 4; i++) {
            fx.chip((t % W) + Math.random(), ((t / W) | 0) + Math.random(), 0, 0, CHIP[layerAt(e.y)]!, 1.7)
          }
        }
        if (e.flaked.length !== 0) {
          for (let i = 0; i < 6; i++) {
            fx.spark(sim.x, sim.y, (Math.random() - 0.5) * 9, (Math.random() - 0.7) * 7, '#e8f2ff', 2, 0.3)
          }
        }
        break
      }
      case 'through':
        this.shakeBy = Math.max(this.shakeBy, 0.32)
        for (let i = 0; i < 26; i++) {
          fx.chip(e.x + 0.5 + e.dx * 0.5, e.y + 0.5 + e.dy * 0.5, e.dx * 8, e.dy * 7 - 1, CHIP[layer]!, 1.3)
        }
        for (let i = 0; i < 5; i++) {
          fx.puff(
            e.x + 0.5 + e.dx * 0.7,
            e.y + 0.5 + e.dy * 0.7,
            e.dx * 4 + (Math.random() - 0.5) * 3,
            e.dy * 4 + (Math.random() - 0.5) * 3,
            '#8b8f9a',
            0.7,
            0.8,
          )
        }
        break
      case 'clank':
        this.jolt = 1.1
        for (let i = 0; i < (e.what === 'part' ? 22 : 14); i++) {
          fx.spark(
            e.x,
            e.y,
            -e.dx * 6 + (Math.random() - 0.5) * 11,
            -e.dy * 6 + (Math.random() - 0.5) * 11,
            e.what === 'part' ? '#dcefff' : '#ffb14d',
            4,
            0.4,
          )
        }
        break
      case 'land': {
        this.squashV -= Math.min(9, e.speed * 0.75)
        const n = Math.min(12, Math.round(e.speed * 0.8))
        for (let i = 0; i < n; i++) {
          fx.puff(
            sim.x + (Math.random() - 0.5) * 0.7,
            sim.y + 0.3,
            (Math.random() - 0.5) * e.speed * 0.8,
            -0.4,
            sim.y < 0 ? '#c9d6d2' : '#7d818c',
            0.34,
            0.6,
          )
        }
        if (e.speed > 8) {
          this.shakeBy = Math.max(this.shakeBy, (e.speed - 6) * 0.05)
        }
        break
      }
      case 'bump':
        for (let i = 0; i < 7; i++) {
          fx.spark(e.x, e.y, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, '#ffd9a0', 2.4, 0.25)
        }
        break
      case 'got': {
        const shape =
          e.code >= FIND
            ? findModel(this.look, FINDS[e.code - FIND]!.shape)
            : new Mesh(this.goods[e.code - 1]!.geometry, this.goods[e.code - 1]!.material)
        this.scene.add(shape)
        this.flyers.push({ mesh: shape, x: e.x, y: e.y, t: 0 })
        for (let i = 0; i < 8; i++) {
          fx.spark(
            e.x,
            e.y,
            (Math.random() - 0.5) * 7,
            (Math.random() - 0.6) * 7,
            e.code >= FIND ? '#ffb0e4' : GOODS[e.code - 1]!.color,
            2.6,
            0.4,
          )
        }
        this.stale = true
        this.tidy()
        break
      }
      case 'box':
        for (let i = 0; i < 40; i++) {
          fx.spark(e.x, e.y, (Math.random() - 0.5) * 9, -Math.random() * 10, '#ffd34d', 3, 0.8)
        }
        this.tidy()
        break
      case 'burst':
        this.stale = true
        this.shakeBy = 0.55
        for (let i = 0; i < 90; i++) {
          fx.spark(
            e.x,
            e.y,
            (Math.random() - 0.5) * 13,
            -Math.random() * 13 + 2,
            i % 3 !== 0 ? '#49e0b0' : '#d8fff2',
            1.7,
            0.75,
            20,
          )
        }
        for (let i = 0; i < 12; i++) {
          fx.puff(e.x, e.y, (Math.random() - 0.5) * 6, -Math.random() * 5, '#8fe6c9', 0.9, 1)
        }
        break
      case 'hurt':
        this.shakeBy = Math.max(this.shakeBy, 0.12 + e.amount * 0.016)
        if (e.by === 'hot') {
          for (let i = 0; i < 6; i++) {
            fx.spark(sim.x, sim.y + 0.2, (Math.random() - 0.5) * 6, -Math.random() * 6, '#ff7a22', 4, 0.5)
            fx.puff(sim.x, sim.y, (Math.random() - 0.5) * 2, -2, '#4a3a36', 0.5, 0.9)
          }
        }
        break
      case 'shake':
        for (let i = 0; i < 6; i++) {
          fx.chip(e.x + (Math.random() - 0.5) * 0.8, e.y + 0.55, 0, 2, '#8c93a3', 0.7)
        }
        break
      case 'rock':
        this.stale = true
        break
      case 'crash':
        this.shakeBy = Math.max(this.shakeBy, 0.3)
        for (let i = 0; i < 26; i++) {
          fx.chip(e.x, e.y, (Math.random() - 0.5) * 7, -3, '#98a0b0', 1.8)
        }
        for (let i = 0; i < 7; i++) {
          fx.puff(e.x, e.y, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3, '#7f8490', 0.8, 0.9)
        }
        break
      case 'boom':
        this.stale = true
        this.shakeBy = 1.1
        for (let i = 0; i < 110; i++) {
          const a = Math.random() * 7
          const v = 4 + Math.random() * 15
          fx.spark(e.x, e.y, Math.cos(a) * v, Math.sin(a) * v, i % 3 !== 0 ? '#ff9a35' : '#fff2c0', 5, 0.6)
        }
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * 7
          fx.puff(
            e.x + Math.cos(a),
            e.y + Math.sin(a),
            Math.cos(a) * 5,
            Math.sin(a) * 5,
            i % 2 !== 0 ? '#5a5048' : '#ffb060',
            1.6,
            1.1,
          )
        }
        for (let i = 0; i < 60; i++) {
          fx.chip(
            e.x + (Math.random() - 0.5) * 3,
            e.y + (Math.random() - 0.5) * 3,
            (Math.random() - 0.5) * 12,
            -5,
            CHIP[layer]!,
            1.8,
          )
        }
        this.tidy()
        break
      case 'used':
        if (e.key === 'g28') {
          for (let i = 0; i < 70; i++) {
            fx.spark(e.x, e.y - i * 0.09, (Math.random() - 0.5) * 2, -20, '#8fe0ff', 4, 0.6, 0)
          }
          this.cam.set(sim.x, -sim.y, this.cam.z)
        }
        break
      case 'dead':
        for (let i = 0; i < 16; i++) {
          fx.puff(sim.x, sim.y - 0.2, (Math.random() - 0.5) * 2, -1.5, '#3b3d44', 0.7, 1.6)
        }
        if (e.why === 'wreck') {
          this.shakeBy = 0.9
          for (let i = 0; i < 60; i++) {
            fx.spark(sim.x, sim.y, (Math.random() - 0.5) * 14, (Math.random() - 0.7) * 12, '#ff9a35', 5, 0.7)
          }
        }
        break
      case 'towed':
        this.cam.set(sim.x, -sim.y + 1.4, this.reach())
        this.settleGary()
        this.tidy()
        break
      case 'bare':
        this.maps.polish()
        for (let i = 0; i < Math.min(10, 3 + e.n * 2); i++) {
          fx.spark(
            e.x + (Math.random() - 0.5) * 2,
            e.y + (Math.random() - 0.5) * 2,
            (Math.random() - 0.5) * 6,
            (Math.random() - 0.7) * 6,
            '#cfeaff',
            3.4,
            0.45,
          )
        }
        break
      case 'clean':
        this.maps.polish()
        this.shakeBy = 0.5
        break
      case 'shelf':
        this.maps.polish()
        this.maps.relight()
        break
      case 'buy':
        this.machine.dress(sim.levels)
        this.squashV += 5
        for (let i = 0; i < 40; i++) {
          fx.spark(
            sim.x + (Math.random() - 0.5),
            sim.y,
            (Math.random() - 0.5) * 6,
            -Math.random() * 9,
            '#ffd34d',
            3,
            0.8,
          )
        }
        break
      case 'gary':
        if (e.what === 'aboard' || e.what === 'home') {
          this.settleGary()
        }
        break
      // Nothing to see for these.
      case 'back':
      case 'dock':
      case 'full':
      case 'item':
      case 'layer':
      case 'place':
      case 'undock':
      case 'warn':
        break
    }
  }

  /** Takes away what is no longer there, and puts dropped things where they fell. */
  private tidy() {
    const { world } = this.sim
    this.row = -999
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i]!
      if (world.loot[b.t] !== BOX) {
        this.scene.remove(b.mesh)
        this.boxes.splice(i, 1)
      }
    }
    for (const [t, mesh] of Array.from(this.finds)) {
      if (Math.max(world.ore[t]!, world.loot[t]!) < FIND) {
        this.scene.remove(mesh)
        this.finds.delete(t)
      }
    }
    for (let t = 0; t < W * H; t++) {
      if (world.loot[t]! >= FIND && !this.finds.has(t)) {
        this.finds.set(t, this.place(findModel(this.look, FINDS[world.loot[t]! - FIND]!.shape), t, false))
      }
      if (world.loot[t] === BOX && !this.boxes.some((b) => b.t === t)) {
        this.boxes.push({ t, mesh: this.place(findModel(this.look, 'box'), t, false) })
      }
    }
  }

  /** Only the things near the camera get drawn. */
  private window(cx: number, cy: number) {
    const [row, col] = [Math.round(cy / 3), Math.round(cx / 3)]
    if (row === this.row && col === this.col) {
      return
    }
    this.row = row
    this.col = col
    const { world } = this.sim
    const far = this.near < 0.9 ? 44 : 18 + this.sim.light
    const o = new Object3D()
    const n = this.goods.map(() => 0)
    let [taps, lamps] = [0, 0]
    for (let y = Math.max(0, Math.floor(cy - far * 0.72)); y < Math.min(H, cy + far * 0.72); y++) {
      for (let x = Math.max(0, Math.floor(cx - far)); x < Math.min(W, cx + far); x++) {
        const t = x + y * W
        const h = (k: number) => {
          const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453
          return v - Math.floor(v)
        }
        const code = (world.kind[t] === OPEN ? world.loot[t] : world.ore[t]) ?? 0
        if (code !== 0 && code < BOX) {
          const i = code - 1
          const lying = world.kind[t] === OPEN
          for (let k = 0; k < (lying ? 1 : 3) && n[i]! < 220; k++) {
            const s = lying ? 1 : k === 0 ? 1.05 : 0.45 + h(k) * 0.25
            const a = h(k + 9) * 6.3
            o.position.set(
              x + 0.5 + (k !== 0 ? Math.cos(a) * 0.32 : (h(3) - 0.5) * 0.12),
              -y - (lying ? 0.78 : 0.5) + (k !== 0 ? Math.sin(a) * 0.3 : (h(4) - 0.5) * 0.12),
              lying ? LANE : k !== 0 ? -0.02 : 0.015,
            )
            o.rotation.set(lying ? 0.3 : (h(k + 5) - 0.5) * 1.1, (h(k + 6) - 0.5) * 1.1, h(k + 7) * 6.3)
            o.scale.setScalar(s)
            o.updateMatrix()
            this.goods[i]!.setMatrixAt(n[i]!++, o.matrix)
          }
        }
        if (world.kind[t] === TAP && taps < 90) {
          o.position.set(x + 0.5, -y - 0.5, -0.04)
          o.rotation.set((h(1) - 0.5) * 0.7, h(2) * 6, (h(3) - 0.5) * 1.6)
          o.scale.setScalar(1)
          o.updateMatrix()
          this.taps.setMatrixAt(taps++, o.matrix)
        }
        const l = lamps < 120 ? lampAt(world, x, y) : 0
        if (l !== 0) {
          o.position.set(l === 1 ? x + 0.1 : x + 0.5, l === 1 ? -y - 0.35 : -y - 0.1, -0.85)
          o.rotation.set(0, 0, 0)
          o.scale.setScalar(1)
          o.updateMatrix()
          this.lamps.setMatrixAt(lamps, o.matrix)
          o.position.y -= 0.06
          o.updateMatrix()
          this.bulbs.setMatrixAt(lamps++, o.matrix)
        }
      }
    }
    this.goods.forEach((g, i) => {
      g.count = n[i]!
      g.visible = n[i]! > 0
      g.instanceMatrix.needsUpdate = true
    })
    this.taps.count = taps
    this.taps.visible = taps > 0
    this.taps.instanceMatrix.needsUpdate = true
    this.lamps.count = this.bulbs.count = lamps
    this.lamps.visible = this.bulbs.visible = lamps > 0
    this.lamps.instanceMatrix.needsUpdate = this.bulbs.instanceMatrix.needsUpdate = true
    for (const [t, mesh] of this.finds) {
      mesh.visible = Math.abs(((t / W) | 0) - cy) < far
    }
    for (const b of this.boxes) {
      b.mesh.visible = Math.abs(((b.t / W) | 0) - cy) < far
    }
  }

  update(camera: PerspectiveCamera, dt: number) {
    const { sim, machine, fx, look } = this
    const { world, dig } = sim
    this.time += dt
    const ease = (k: number) => 1 - Math.exp(-k * dt)

    if (world.changed.length !== 0) {
      this.maps.update(world.changed)
      world.changed.length = 0
      this.row = -999
    }
    this.relit -= dt
    if (this.stale && this.relit <= 0) {
      this.maps.relight()
      this.relit = 0.12
      this.stale = false
    } else if (this.relit < -0.6) {
      this.relit = 0
      this.maps.relight()
    }

    // The machine: springs, lean, and the drill at work.
    const drilling = !!dig
    this.squashV += (-this.squash * 210 - this.squashV * 15) * dt
    this.squash = Math.max(-0.16, Math.min(0.1, this.squash + this.squashV * dt))
    this.jolt *= Math.exp(-11 * dt)
    // Always a little towards the camera, and it turns round by way of the camera too.
    const show = (dig?.dx ?? 0) !== 0 ? 0.13 : 0.36
    const wantTurn = sim.face > 0 ? -show : show - Math.PI
    this.turn += (wantTurn - this.turn) * ease(15)
    const lean = drilling ? 0 : sim.grounded ? -sim.vx * 0.012 : -sim.vx * 0.045
    this.lean += (lean - this.lean) * ease(9)
    const down = dig ? dig.dy > 0 : sim.aim === 'down' && sim.grounded && Math.abs(sim.vx) < 1
    this.belly += ((down ? 1 : 0) - this.belly) * ease(20)
    this.nose += ((down ? 0 : 1) - this.nose) * ease(20)
    this.spin += dt * (drilling ? 34 : 3 + Math.abs(sim.vx) * 0.6)
    if (sim.grounded || drilling) {
      this.roll += sim.face * (dig ? (dig.dx * dt) / dig.time : sim.vx * dt)
    }
    const buzz = drilling ? 0.011 + Math.min(0.016, dig.time * 0.012) : sim.thrust * 0.004
    machine.root.position.set(
      sim.x + (Math.random() - 0.5) * buzz * 2,
      -sim.y +
        (Math.random() - 0.5) * buzz * 2 +
        this.squash * 0.4 +
        (sim.grounded || drilling ? 0 : Math.sin(this.time * 3) * 0.01),
      LANE,
    )
    machine.root.rotation.set(0, this.turn, 0)
    machine.body.position.x = -this.jolt * 0.05
    machine.body.rotation.z =
      (sim.face > 0 ? 1 : -1) * this.lean +
      (drilling && dig.dy === 0 ? Math.sin(this.time * 47) * 0.012 : 0) +
      this.jolt * 0.05
    machine.body.scale.set(1 - this.squash * 0.35, 1 + this.squash, 1)
    machine.head.rotation.y = Math.sin(this.time * 0.9) * 0.35
    machine.head.position.y = 0.2 - this.squash * 0.25 + (drilling ? Math.sin(this.time * 40) * 0.004 : 0)
    machine.pose({
      nose: this.nose * (0.75 + 0.25 * +drilling),
      belly: this.belly,
      spin: this.spin,
      roll: this.roll,
      load: sim.load,
      thrust: sim.thrust,
      time: this.time,
      gary: sim.gary === 'aboard',
    })

    // The hole goes ahead of the machine, as wide as the drill has opened it.
    const bore = look.uniforms.uBore.value
    if (dig) {
      this.ahead += ((dig.held ? 0.36 : 0) - this.ahead) * ease(dig.held ? 14 : 22)
      const lead = dig.p + this.ahead * Math.min(1, dig.chained ? 1 : dig.p * 5)
      const [ex, ey] = [dig.x + 0.5, dig.y + 0.5]
      const [sx, sy] = [ex - dig.dx, ey - dig.dy]
      bore.set(sx, -sy, sx + (ex - sx) * lead, -(sy + (ey - sy) * lead))
      look.uniforms.uBoreR.value = 0.47
      const [tx, ty] = [sx + (ex - sx) * lead + dig.dx * 0.48, sy + (ey - sy) * lead + dig.dy * 0.48]
      const layer = layerAt(dig.y)
      for (let k = Math.random() + dt * (90 + 40 / (dig.time + 0.2)); k > 1; k--) {
        const side = (Math.random() - 0.5) * 0.7
        fx.chip(
          tx + (dig.dy !== 0 ? side : 0),
          ty + (dig.dx !== 0 ? side : 0),
          -dig.dx * (4 + Math.random() * 5),
          -dig.dy * (5 + Math.random() * 6) - (dig.dx !== 0 ? 3 : 0),
          CHIP[layer]!,
        )
      }
      if (layer > 0) {
        for (let k = Math.random() + dt * [0, 14, 10, 120, 170][layer]!; k > 1; k--) {
          const side = (Math.random() - 0.5) * 0.8
          fx.spark(
            tx + (dig.dy !== 0 ? side : 0),
            ty + (dig.dx !== 0 ? side : 0),
            -dig.dx * 7 + (Math.random() - 0.5) * 9,
            -dig.dy * 7 + (Math.random() - 0.5) * 9,
            layer === 4 ? '#fff6e0' : '#ffb457',
            layer === 4 ? 5 : 3.4,
            0.35,
          )
        }
      }
      if (Math.random() < dt * 9) {
        fx.puff(
          tx,
          ty,
          -dig.dx * 2 + (Math.random() - 0.5) * 2,
          -dig.dy * 2 - 0.5,
          layer === 0 ? '#5fa894' : '#7d8088',
          0.42,
          0.6,
        )
      }
    } else {
      this.ahead = 0
      look.uniforms.uBoreR.value = Math.max(-9, look.uniforms.uBoreR.value - dt * 30)
    }

    if (sim.thrust > 0.1) {
      for (const j of machine.jets) {
        if (Math.random() < dt * 26 * sim.thrust) {
          const p = j.at.getWorldPosition(new Vector3())
          fx.puff(
            p.x,
            -p.y + 0.35,
            sim.vx * 0.3 + (Math.random() - 0.5) * 1.4,
            sim.vy * 0.3 + 6,
            '#a7c8e6',
            0.24,
            0.42,
            p.z,
          )
        }
      }
    }
    if (sim.dead && Math.random() < dt * 20) {
      fx.puff(sim.x, sim.y - 0.3, Math.random() - 0.5, -1.6, '#33353c', 0.6, 1.4)
    } else if (sim.hull < sim.armour * 0.3 && Math.random() < dt * 10) {
      fx.puff(sim.x - sim.face * 0.3, sim.y - 0.2, -sim.vx * 0.2, -1.4, '#4b4d55', 0.4, 1)
    }

    this.rocks.forEach((m, i) => {
      const r = sim.rocks.filter((k) => k.live && k.wait <= 0)[i]
      m.visible = !!r
      if (r) {
        m.position.set(r.x, -r.y, LANE)
        m.rotation.z += dt * 2
      }
    })
    for (const r of sim.rocks) {
      if (r.live && r.wait > 0 && Math.random() < dt * 24) {
        fx.chip(r.x + (Math.random() - 0.5) * 0.8, r.y + 0.6, 0, 1, '#8c93a3', 0.7)
      }
    }
    this.charge.visible = !!sim.charge
    if (sim.charge) {
      this.charge.position.set(sim.charge.x, -sim.charge.y - 0.1, LANE + 0.35)
      this.charge.children[3]!.visible = Math.sin(this.time * (30 - sim.charge.left * 14)) > 0
      if (Math.random() < dt * 60) {
        fx.spark(sim.charge.x + 0.12, sim.charge.y - 0.1, (Math.random() - 0.5) * 3, -2, '#ffc46b', 3, 0.25)
      }
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i]!
      f.t += dt * 2.7
      const k = Math.min(1, f.t)
      const e = k * k * (3 - 2 * k)
      f.mesh.position.set(
        f.x + (sim.x - sim.face * 0.18 - f.x) * e,
        -(f.y + (sim.y - 0.3 - f.y) * e) + Math.sin(k * Math.PI) * 0.75,
        0.25,
      )
      f.mesh.rotation.set(k * 5, k * 7, 0)
      f.mesh.scale.setScalar(1.15 - k * 0.75)
      if (k >= 1) {
        this.scene.remove(f.mesh)
        this.flyers.splice(i, 1)
        this.squashV -= 1.4
      }
    }
    for (const b of this.boxes) {
      if (b.mesh.visible) {
        b.mesh.position.y = -((b.t / W) | 0) - 0.8 + Math.abs(Math.sin(this.time * 2.4 + b.t)) * 0.05
      }
    }

    // People.
    const g = this.gary
    const close = Math.hypot(sim.x - world.gary.x, sim.y - world.gary.y) < 6
    g.arms[0]!.rotation.z = sim.gary === 'down' ? (close ? -2.5 + Math.sin(this.time * 7) * 0.4 : -0.35) : -0.3
    g.arms[1]!.rotation.x = sim.gary === 'home' ? -1.3 + Math.sin(this.time * 1.3) * 0.2 : -0.5
    g.head.rotation.y = Math.sin(this.time * 0.6) * 0.3
    g.root.rotation.y = sim.gary === 'down' ? Math.max(-0.9, Math.min(0.9, (sim.x - world.gary.x) * 0.4)) : 0.35
    this.deb.head.rotation.y = Math.max(-0.9, Math.min(0.9, (sim.x - this.deb.root.position.x) * 0.2))
    this.deb.arms[0]!.rotation.z = -0.2 + (sim.docked && !sim.warned ? Math.sin(this.time * 2) * 0.06 : 0)

    fx.update(dt)

    // The camera leans into the way it is going, and hangs back a little.
    const w = this.watch
    // Up at the shop it stands further back and looks down, so that the first part shows under the pad.
    const high = Math.max(0, 1 - Math.max(0, sim.y) / 4)
    const back = w ? w.dist : this.reach() + Math.min(3, Math.hypot(sim.vx, sim.vy) * 0.14) + high * 6.5
    const tx = w ? w.x : Math.max(9.5, Math.min(W - 9.5, sim.x + sim.vx * 0.13 + (sim.grounded ? sim.face * 0.6 : 0)))
    const ty = w ? w.y : Math.max(-H + 5.6, -sim.y - Math.max(-7, Math.min(9, sim.vy)) * 0.2 - high * 3.7)
    const speed = w ? 1.8 : 5.5
    this.cam.x += (tx - this.cam.x) * ease(speed)
    this.cam.y += (ty - this.cam.y) * ease(speed + (w ? 0 : Math.abs(sim.vy) * 0.35))
    this.cam.z += (back - this.cam.z) * ease(2.2)
    this.shakeBy = Math.max(0, this.shakeBy - dt * 1.9)
    const s = this.shakeBy * this.shakeBy + (drilling ? 0.006 : 0)
    camera.position.set(
      this.cam.x + Math.sin(this.time * 71) * s * 0.5,
      this.cam.y + 2.1 + Math.sin(this.time * 83 + 1) * s * 0.5,
      this.cam.z,
    )
    const at = new Vector3(
      this.cam.x + Math.sin(this.time * 71) * s * 0.3,
      this.cam.y + Math.sin(this.time * 59) * s * 0.3,
      0,
    )
    const away = this.stand(camera, at, dt)
    camera.lookAt(at)
    camera.updateMatrixWorld()
    const reach = camera.position.distanceTo(at)
    const tall = 2 * reach * Math.tan((camera.fov * Math.PI) / 360) * (1 + away * 1.6)
    this.terrain.position.set(at.x, at.y, 0)
    this.terrain.scale.set(tall * camera.aspect * 1.25, tall * 1.3, 1)
    look.uniforms.uPx.value = tall / (1 + away * 1.6) / this.gl.domElement.height
    look.uniforms.uTime.value = this.time
    look.uniforms.uPower.value = sim.dead
      ? Math.max(0, sim.dead.left - 1.2) * (Math.random() > 0.4 ? 1 : 0.2)
      : sim.fuel < 1.5 && !sim.docked
        ? Math.sin(this.time * 37) > -0.6
          ? 0.9
          : 0.35
        : 1
    look.uniforms.uLamp.value.set(sim.x + Math.cos(this.turn) * 0.12, -sim.y + 0.28, LANE + 0.1)
    const beam = look.uniforms.uBeam.value
    const [bx, by] =
      this.belly > 0.5
        ? [Math.cos(this.turn) * 0.5, -0.85]
        : [Math.cos(this.turn), -0.06 - Math.max(-0.5, Math.min(0.5, sim.vy * 0.05))]
    beam.x += (bx - beam.x) * ease(10)
    beam.y += (by - beam.y) * ease(10)
    beam.z += (sim.light - beam.z) * ease(3)
    this.window(at.x, -at.y)
    this.parts.update(dt, this.time, -at.y, tall)
    look.uniforms.uDay.value = away
  }

  /** Takes the camera from where it plays to where a whole part can be seen, and back. Gives how far away it is, 0 to 1. */
  private stand(camera: PerspectiveCamera, at: Vector3, dt: number) {
    const { parts, sim, look } = this
    const smooth = (v: number) => {
      const k = Math.max(0, Math.min(1, v))
      return k * k * (3 - 2 * k)
    }
    this.back = Math.max(0, Math.min(1, this.back + (this.tour === null ? -dt : dt) * 1.15))
    if (this.tour !== null) {
      this.toured = this.tour
    }
    const title = this.intro < 1
    const k = title ? 1 - smooth((this.intro - 0.3) / 0.7) : smooth(this.back)
    const saw = title ? this.intro / 0.4 : 0
    parts.pose(
      title ? 0 : this.toured,
      title ? 1 - smooth((this.intro - 0.62) / 0.24) : smooth((this.back - 0.35) / 0.5) * (this.whole ? 1 : 0.4),
      saw,
      title ? smooth((this.intro - 0.38) / 0.5) : 0,
      title ? 1 - smooth((this.intro - 0.55) / 0.3) : 0,
    )
    if (saw > 0 && saw < 1 && (this.buzz += dt * 160) > 1) {
      for (; this.buzz > 1; this.buzz--) {
        this.fx.spark(
          JAW + Math.random() * (W - JAW * 2),
          saw * (LAYERS[1]!.top + 2) - 1.4,
          (Math.random() - 0.5) * 9,
          3 + Math.random() * 8,
          '#eafff8',
          3.5,
          0.5,
        )
      }
    }
    const ring = look.uniforms.uSweep.value
    if (this.sweep > 0) {
      this.sweep = Math.max(0, this.sweep - dt / 2.4)
      ring.set(at.x, at.y, (1 - this.sweep) * 60, Math.min(1, this.sweep * 4))
    } else {
      ring.w = 0
    }
    if (k <= 0) {
      return 0
    }
    const { slice, x, y } = must(sim.world.copies[title ? 0 : this.toured], 'copy')
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const swing = Math.sin(this.time * 0.33) * 0.14
    const [yaw, pitch] = title ? [0.5 + swing, 0.24] : [-0.55 + swing * 1.4 + this.back * 0.1, 0.24]
    // Far enough back for all of it, both halves, with room for the words above it.
    const { mid, far: fit } = fitBox(
      boundsOf(sim.world.copies[title ? 0 : this.toured]!),
      yaw,
      pitch,
      tan,
      camera.aspect,
      1.05,
      0.92,
    )
    const look_ = title
      ? new Vector3(x + slice.w / 2 + 1, -(y + slice.h / 2) + 1.5, 2)
      : mid.add(new Vector3(0, fit * tan * 0.1, 0))
    const far = title ? Math.max(23 / tan, 30 / tan / camera.aspect) + parts.depth * 0.6 : Math.max(fit, 15 / tan)
    const from = new Vector3(
      look_.x + Math.sin(yaw) * Math.cos(pitch) * far,
      look_.y + Math.sin(pitch) * far,
      look_.z + Math.cos(yaw) * Math.cos(pitch) * far,
    )
    camera.position.lerp(from, k)
    at.lerp(look_, k)
    this.near = 1 - k
    return k
  }
  /** A part has come clean: light runs over it, and everybody steps back to look. */
  shine() {
    this.sweep = 1
  }

  /** From the block to the window, for words that belong to a place. */
  toScreen(camera: PerspectiveCamera, x: number, y: number, size: { width: number; height: number }) {
    const p = new Vector3(x, -y, 0).project(camera)
    return { x: (p.x * 0.5 + 0.5) * size.width, y: (0.5 - p.y * 0.5) * size.height }
  }

  dispose() {
    this.over = true
    this.release(this)
  }
  /** Disposed while it was still being built, some of it is not there yet. */
  private release({
    maps,
    parts,
    live,
    look,
    env,
  }: Partial<{ maps: Maps; parts: Parts; live: Live; look: Look; env: Texture }>) {
    if (!maps) {
      return
    }
    parts?.dispose()
    live?.dispose()
    this.scene.traverse((o) => {
      if (!isMesh(o)) {
        return
      }
      if (o.geometry !== this.part.geometry) {
        o.geometry.dispose()
      }
      for (const k of Array.isArray(o.material) ? o.material : [o.material]) {
        if ('map' in k && isTexture(k.map)) {
          k.map.dispose()
        }
        k.dispose()
      }
    })
    maps.dispose()
    look?.dispose()
    env?.dispose()
  }
}
