import { must } from '../../../core/must'
import { Pass } from './pass'
import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  LinearFilter,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { paint, type Uniforms } from '../render/kit'
import type { Lie } from './routes'

const m_ = new Matrix4()
const a_ = new Vector3()
const d_ = new Vector3()
const q_ = new Quaternion()
const s_ = new Vector3()
const c_ = new Color()
const X = new Vector3(1, 0, 0)

/** Lines from one thing to another: strings, winches, slings. Asked for again every frame; what is not, is gone. */
export class Ropes {
  mesh: InstancedMesh
  private n = 0
  private was = 0
  readonly u: Uniforms
  readonly most: number
  constructor(material: Material, u: Uniforms, most = 40, glow = 0) {
    this.u = u
    this.most = most
    this.mesh = new InstancedMesh(paint(new BoxGeometry(1, 1, 1).translate(0.5, 0, 0), '#ffffff', glow), material, most)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    for (let i = 0; i < most; i++) {
      this.mesh.setMatrixAt(i, m_.makeScale(0, 0, 0))
      this.mesh.setColorAt(i, c_.set('#fff'))
    }
    this.mesh.visible = false
  }
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, color: string) {
    if (this.n >= this.most) {
      return
    }
    a_.set(ax, ay, az)
    d_.set(bx, by, bz).sub(a_)
    const l = d_.length()
    // Never thinner than a pixel, or it falls apart into dashes.
    r = Math.max(r, this.u.uEye.value.distanceTo(a_) * this.u.uPixel.value * 1.1)
    m_.compose(a_, q_.setFromUnitVectors(X, d_.divideScalar(l !== 0 ? l : 1)), s_.set(l, r, r))
    this.mesh.setMatrixAt(this.n, m_)
    this.mesh.setColorAt(this.n++, c_.set(color))
  }
  /** Once a frame, after everybody has asked. */
  draw() {
    for (let i = this.n; i < this.was; i++) {
      this.mesh.setMatrixAt(i, m_.makeScale(0, 0, 0))
    }
    this.mesh.visible = this.n > 0
    if (this.n !== 0 || this.was !== 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      must(this.mesh.instanceColor, 'instanceColor').needsUpdate = true
    }
    this.was = this.n
    this.n = 0
  }
}

/** A long cloth that goes exactly where whoever pulls it went. */
export class Cloth {
  mesh: Mesh
  private readonly ctx: CanvasRenderingContext2D
  private readonly map: CanvasTexture
  private readonly at
  readonly long: number
  readonly high: number
  readonly seg: number
  constructor(u: Uniforms, long: number, high: number, seg = 44) {
    this.long = long
    this.high = high
    this.seg = seg
    const c = document.createElement('canvas')
    c.width = 1536
    c.height = 128
    this.ctx = must(c.getContext('2d'))
    this.map = new CanvasTexture(c)
    this.map.colorSpace = SRGBColorSpace
    this.map.minFilter = LinearFilter
    this.map.generateMipmaps = false
    this.map.anisotropy = 8
    const g = new PlaneGeometry(1, 1, seg, 1)
    this.at = g.getAttribute('position')
    if (this.at instanceof BufferAttribute) {
      this.at.usage = DynamicDrawUsage
    }
    const mat = new MeshStandardMaterial({
      map: this.map,
      side: DoubleSide,
      roughness: 0.9,
      emissive: '#fff',
      emissiveMap: this.map,
      emissiveIntensity: 0,
    })
    mat.onBeforeCompile = (s) => {
      s.uniforms.uNight = u.uNight
      // The back of a banner reads the right way round too.
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_fragment>',
          'vec2 fuv = gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y); vec4 tx = texture2D(map, fuv); diffuseColor *= tx;',
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = tx.rgb * uNight * .5;')
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
    }
    mat.customProgramCacheKey = () => 'cloth'
    this.mesh = new Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.visible = false
    this.say('')
  }
  say(message: string, paper = '#fbf3e0', trim = '#c8553d', ink = '#23304a') {
    const { ctx: g } = this
    const [w, h] = [1536, 128]
    g.fillStyle = paper
    g.fillRect(0, 0, w, h)
    g.fillStyle = trim
    g.fillRect(0, 0, w, 8)
    g.fillRect(0, h - 8, w, 8)
    g.fillStyle = ink
    g.font = '900 84px "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(message, w / 2, h / 2 + 4, w - 60)
    this.map.needsUpdate = true
  }
  /** `where(s)`: the middle of it, `s` units behind its front end. `t` makes it flutter. */
  lay(where: (s: number, out: Lie) => void, l: Lie, t: number, size = 1) {
    const { seg, long, high, at } = this
    const n = seg + 1
    for (let i = 0; i < n; i++) {
      // The front end is on the right.
      const k = 1 - i / seg
      where(k * long * size, l)
      const free = k * k
      const side = Math.sin(k * long * 0.45 - t * 5.2) * 0.42 * free + Math.sin(k * long * 0.2 - t * 2.3) * 0.5 * free
      const [nx, ny] = [-Math.sin(l.yaw), Math.cos(l.yaw)]
      const lean = Math.sin(k * long * 0.3 - t * 3.7) * 0.22 * k
      for (const e of [1, -1]) {
        at.setXYZ(
          e > 0 ? i : i + n,
          l.x + nx * (side + e * lean * high * 0.5),
          l.y + ny * (side + e * lean * high * 0.5),
          l.z + (e * high * size) / 2 + Math.sin(k * 4 - t * 1.9) * 0.3 * free,
        )
      }
    }
    at.needsUpdate = true
    this.mesh.geometry.computeVertexNormals()
    this.mesh.visible = true
  }
}

/** A rug with somebody on it: it ripples from front to back. */
export const rugGeometry = () => {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 84
  const g = must(c.getContext('2d'))
  const ring = (k: number, color: string) => {
    g.fillStyle = color
    g.fillRect(k, k, 128 - k * 2, 84 - k * 2)
  }
  const rings: Array<[string, number]> = [
    ['#e0b13a', 0],
    ['#7a1f2b', 5],
    ['#e0b13a', 14],
    ['#23405c', 17],
    ['#7a1f2b', 28],
  ]
  for (const [q, k] of rings) {
    ring(k, q)
  }
  g.fillStyle = '#f3e2b8'
  for (let i = 0; i < 9; i++) {
    g.save()
    g.translate(20 + i * 11, 42)
    g.rotate(0.785)
    g.fillRect(-3, -3, 6, 6)
    g.restore()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  const m = new Mesh(
    new PlaneGeometry(1.5, 0.95, 14, 1),
    new MeshStandardMaterial({ map: t, side: DoubleSide, roughness: 1 }),
  )
  m.castShadow = true
  return m
}

/** Light from a lamp in the air down to the ground. Thin air, so you hardly see it but at night. */
export const beam = () => {
  const m = new Mesh(
    new ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0).rotateX(Math.PI / 2),
    new Pass({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: 2,
      uniforms: { on: { value: 0 } },
      vertexShader:
        'varying float vK; varying vec3 vN, vV; void main(){ vK = -position.z; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader:
        'varying float vK; varying vec3 vN, vV; uniform float on; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(.75, .85, 1.) * on * e * mix(.5, .0, sqrt(clamp(vK, 0., 1.))), 1.); }',
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 8
  m.visible = false
  return m
}
