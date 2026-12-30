import {
  BackSide,
  BufferAttribute,
  Group,
  Quaternion,
  Vector3,
  BufferGeometry,
  DirectionalLight,
  HemisphereLight,
  LineBasicMaterial,
  HalfFloatType,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Part } from '../../core/part'
import { drawBench, drawSheet, type Look, makeLook, type Open } from '../kart/look'
import { METAL, roadUniforms } from './ground'
import { canvasTexture, V } from './kit'
import type { Ready } from './prepare'
import { makeShaders } from './shaders'

/* A machine shop at night, far behind the part. */

const Z = V(0, 0, 1)

/** A machine shop at night, far away and out of focus. */
const drawShop = (g: CanvasRenderingContext2D) => {
  const [W, H] = [1024, 512]
  let seed = 5
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const wall = g.createLinearGradient(0, 0, 0, H)
  ;['#10172a', '#1c2540', '#2b3350', '#2c2a30', '#1b191c'].forEach((c, i) =>
    wall.addColorStop([0, 0.32, 0.5, 0.56, 1][i]!, c),
  )
  g.fillStyle = wall
  g.fillRect(0, 0, W, H)
  g.filter = 'blur(5px)'
  for (let i = 0; i < 110; i++) {
    const h = 24 + r() * 66
    g.fillStyle = ['#24365a', '#323c52', '#4a372c', '#26504e', '#3d4260', '#51303a'][Math.floor(r() * 6)]!
    g.fillRect(((i * 0.618) % 1) * W, H * 0.525 - h, 9 + r() * 18, h)
  }
  g.fillStyle = '#26345c'
  for (let i = 0; i < 9; i++) {
    g.fillRect(60 + i * 44, 118, 34, 62)
  }
  g.fillStyle = '#3b4a70'
  for (let i = 0; i < 16; i++) {
    g.fillRect(i * 64 + 12, 60 + (i % 2) * 22, 40, 4)
  }
  g.filter = 'blur(26px)'
  g.fillStyle = '#ffb765'
  g.fillRect(560, 60, 120, 60)
  g.filter = 'none'
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `${['#ffcf8a', '#8fd0ff', '#ff8a5a', '#a0ffc4'][Math.floor(r() * 4)]!}66`
    g.beginPath()
    g.arc(r() * W, 190 + r() * 80, 1.8 + r() * 5.4, 0, 7)
    g.fill()
  }
}

/** Drawn smaller than it was meant: it lies in the dark, far below. */
const half = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, k = 0.5) =>
  canvasTexture(w * k, h * k, (g) => {
    g.scale(k, k)
    draw(g)
  })

/** The part and the room it hangs in: what stays when another map is chosen. */
export class Hall {
  readonly scene = new Scene()
  readonly road = roadUniforms()
  readonly look: Look
  readonly sun = new DirectionalLight('#ffe2b8', 1.9)
  private readonly fill = new DirectionalLight('#9fb6ff', 0.75)
  private readonly back = new DirectionalLight('#c9d4ff', 1.5)
  private readonly sky = new HemisphereLight('#b4c2ff', '#6a5a86', 1.0)
  /** The room round the part, with its floor at the bottom: it turns when a map is on another side. */
  private readonly shop = new Group()
  private readonly floor = new Group()
  private dim!: Mesh
  /** How the room lies. */
  readonly tilt = new Quaternion()
  /** What metal mirrors. */
  env!: Texture
  private readonly junk: Array<{ dispose: () => void }> = []

  /** A piece at a time; `tell` says how far it is. */
  static async make(
    gl: WebGLRenderer,
    { part, open, edges }: Pick<Ready, 'part' | 'open' | 'edges'>,
    tell: (done: number) => void,
    pause: () => Promise<void>,
  ) {
    const hall = new Hall(part, open, edges)
    const steps = 5
    const done = async (k: number) => {
      tell((k + 1) / steps)
      await pause()
    }
    hall.room()
    await done(0)
    await hall.lamps(gl)
    await done(1)
    hall.metal()
    await done(2)
    hall.bench(gl)
    await done(3)
    hall.sheet(gl)
    await done(4)
    return hall
  }
  readonly part: Part
  private readonly edges: Float32Array
  private constructor(part: Part, open: Open, edges: Float32Array) {
    this.part = part
    this.edges = edges
    this.look = makeLook(open)
    this.shop.position.copy(part.center)
    this.shop.add(this.floor)
    this.scene.add(this.shop)
  }
  /** Half the size of the part along one way of the room. */
  private half(x: number, y: number, z: number) {
    const v = new Vector3(x, y, z).applyQuaternion(this.tilt)
    const { size } = this.part
    return (Math.abs(v.x) * size.x + Math.abs(v.y) * size.y + Math.abs(v.z) * size.z) / 2
  }
  turn(q: Quaternion) {
    this.tilt.copy(q)
    this.shop.quaternion.copy(q)
    this.sky.position.set(0, 0, 1).applyQuaternion(q)
    const size = this.part.size.length()
    this.floor.position.z = -this.half(0, 0, 1) - size * 0.32
    this.dim.scale.set(this.half(1, 0, 0) * 2 + size * 0.7, this.half(0, 1, 0) * 2 + size * 0.7, 1)
  }
  private keep<T extends { dispose: () => void }>(x: T) {
    this.junk.push(x)
    return x
  }
  private room() {
    const map = this.keep(canvasTexture(1024, 512, drawShop))
    const dome = new Mesh(
      this.keep(new SphereGeometry(2000, 48, 32).rotateX(Math.PI / 2)),
      this.keep(new MeshBasicMaterial({ map, side: BackSide, depthWrite: false, color: '#e6e6e6' })),
    )
    dome.renderOrder = -20
    dome.frustumCulled = false
    this.shop.add(dome)
  }
  private async lamps(gl: WebGLRenderer) {
    const { scene, sun, fill, back, part } = this
    const pm = new PMREMGenerator(gl)
    // Its shaders first, on the side: made on the spot they stop the page for a quarter of a second.
    const lit = new RoomEnvironment()
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
    await makeShaders(gl, lit, new PerspectiveCamera(), target)
    target.dispose()
    const room = this.keep(pm.fromScene(lit, 0.03))
    pm.dispose()
    lit.dispose()
    scene.environment = this.env = room.texture
    scene.environmentIntensity = 0.42
    scene.add(this.sky)
    const size = part.size.length()
    const reach = size * 0.56
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, {
      left: -reach,
      right: reach,
      bottom: -reach,
      top: reach,
      near: size * 0.3,
      far: size * 1.8,
    })
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.2
    sun.shadow.radius = 2.5
    // Only the part and the weapons cast one; it is drawn again when something is built.
    sun.shadow.autoUpdate = false
    for (const l of [sun, fill, back]) {
      l.target.position.copy(part.center)
      scene.add(l, l.target)
    }
  }
  /** The light comes from where you stand, a little to the side: both faces you see are lit. */
  light(to: Vector3, up: Vector3) {
    const { sun, fill, back, part } = this
    const size = part.size.length()
    const q = new Quaternion().setFromUnitVectors(Z, up)
    const dir = to.clone().applyQuaternion(q.clone().invert())
    const put = (l: DirectionalLight, v: Vector3) =>
      l.position.copy(part.center).addScaledVector(v.normalize().applyQuaternion(q), size)
    put(sun, V(dir.x, dir.y, 0).applyAxisAngle(Z, 0.55).setZ(1.15))
    put(fill, V(dir.x, dir.y, 0).applyAxisAngle(Z, -0.8).setZ(0.25))
    put(back, V(-dir.x, -dir.y, 0.5))
    sun.shadow.needsUpdate = true
  }
  private metal() {
    const { part, scene, road } = this
    const metal = this.keep(
      this.look.lit(
        { ...METAL, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 },
        {
          marks: 1,
          key: 'line-part',
          more: (f, v) => [
            f
              .replace('#include <common>', '#include <common>\nuniform vec4 uRing; uniform float uRingOn, clockK;')
              .replace(
                '#include <emissivemap_fragment>',
                `#include <emissivemap_fragment>
            if (uRingOn > .01) { float rd = distance(vAt, uRing.xyz) / uRing.w; float ra = fwidth(rd); float rim = smoothstep(ra * 3.4, ra * 1.2, abs(rd - 1.)); float ins = step(rd, 1.);
              totalEmissiveRadiance += (vec3(1., .78, .25) * rim * 1.4 + vec3(.45, .33, .08) * ins * (.16 + .07 * step(.5, fract(rd * 6. - clockK * .35)))) * uRingOn; }`,
              ),
            v,
          ],
        },
      ),
    )
    const inner = metal.onBeforeCompile.bind(metal)
    metal.onBeforeCompile = (s, r) => {
      Object.assign(s.uniforms, road)
      inner(s, r)
    }
    const body = new Mesh(part.geometry, metal)
    body.castShadow = body.receiveShadow = true
    body.renderOrder = -10
    const edges = this.keep(new BufferGeometry()).setAttribute('position', new BufferAttribute(this.edges, 3))
    scene.add(
      body,
      new LineSegments(edges, this.keep(new LineBasicMaterial({ color: '#0c1020', transparent: true, opacity: 0.55 }))),
    )
  }
  /** The bench it was on, a moment ago. Their beam has picked it up. */
  private bench(gl: WebGLRenderer) {
    const wood = this.keep(half(2048, 2048, drawBench))
    wood.wrapS = wood.wrapT = RepeatWrapping
    wood.repeat.set(3, 3)
    gl.initTexture(wood)
    const bench = new Mesh(
      this.keep(new PlaneGeometry(2400, 2400)),
      this.keep(new MeshBasicMaterial({ map: wood, color: '#a39bb0' })),
    )
    // It hangs over the bench, and dims it.
    const dim = (this.dim = new Mesh(
      this.keep(new PlaneGeometry(1, 1)),
      this.keep(
        new ShaderMaterial({
          vertexShader:
            'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'varying vec2 vU; void main(){ gl_FragColor = vec4(.01, .012, .04, .62 * smoothstep(1., .25, length(vU))); }',
          transparent: true,
          depthWrite: false,
        }),
      ),
    ))
    dim.position.z = 0.5
    this.floor.add(bench, dim)
  }
  private sheet(gl: WebGLRenderer) {
    const { part } = this
    const sheet = this.keep(half(2048, 1448, drawSheet(part, this.edges), 0.75))
    gl.initTexture(sheet)
    const paper = new Mesh(
      this.keep(new PlaneGeometry(420, 297)),
      this.keep(new MeshBasicMaterial({ map: sheet, color: '#a09a9c' })),
    )
    paper.position.set(18, -26, 0.3)
    paper.rotation.z = -0.07
    this.floor.add(paper)
  }

  dispose() {
    this.sun.shadow.map?.dispose()
    for (const j of this.junk) {
      j.dispose()
    }
  }
}
