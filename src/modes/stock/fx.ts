// Chips, sparks, drops and smoke for Bar Stock.
import { must, or } from '../../core/must'
import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  type ColorRepresentation,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  type Scene,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Look } from './look'
import { drillGeometry } from './models'
import type { World } from './world'

interface Bit {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  max: number
  size: number
  spin: number
  a: number
  grav: number
  rest: boolean
}
const none = (): Bit => ({
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  life: 0,
  max: 1,
  size: 0,
  spin: 0,
  a: 0,
  grav: 0,
  rest: false,
})

/** One pool of small things. */
class Pool {
  bits: Array<Bit>
  next = 0
  readonly mesh: InstancedMesh
  readonly n: number
  constructor(mesh: InstancedMesh, n: number) {
    this.mesh = mesh
    this.n = n
    this.bits = Array.from({ length: n }, none)
    mesh.frustumCulled = false
    const zero = new Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < n; i++) {
      mesh.setMatrixAt(i, zero)
      mesh.setColorAt(i, new Color('#fff'))
    }
  }
  emit(b: Partial<Bit>, color: Color) {
    const i = this.next
    this.next = (i + 1) % this.n
    Object.assign(this.bits[i]!, none(), b, { max: b.life })
    this.mesh.setColorAt(i, color)
    must(this.mesh.instanceColor, 'instanceColor').needsUpdate = true
  }
}

const c = new Color()
const o = new Object3D()
const m = new Matrix4()
const v = new Vector3()
const X = new Vector3(1, 0, 0)

/** Chips that bounce and lie about, sparks, drops and smoke. */
export class Fx {
  chips: Pool
  sparks: Pool
  puffs: Pool
  private readonly alpha: InstancedBufferAttribute
  readonly world: World
  constructor(scene: Scene, look: Look, world: World) {
    this.world = world
    // Hundreds of them, a few pixels each: drawn with a tenth of the triangles of a real drill.
    this.chips = new Pool(
      new InstancedMesh(
        drillGeometry(0.03, 0.16, 1.6, 10, 12),
        look.lit({ color: '#fff', roughness: 0.35, metalness: 0.35, side: DoubleSide }, { own: 0.08 }),
        420,
      ),
      420,
    )
    const hot = new MeshBasicMaterial({
      toneMapped: false,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    this.sparks = new Pool(new InstancedMesh(new BoxGeometry(1, 0.028, 0.028), hot, 360), 360)
    const plane = new PlaneGeometry(1, 1)
    this.alpha = new InstancedBufferAttribute(new Float32Array(150), 1)
    plane.setAttribute('alpha', this.alpha)
    this.puffs = new Pool(
      new InstancedMesh(
        plane,
        new ShaderMaterial({
          transparent: true,
          depthWrite: false,
          vertexShader:
            'attribute float alpha; varying float vA; varying vec2 vU; varying vec3 vC; void main() { vA = alpha; vU = uv - .5; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
          fragmentShader:
            'varying float vA; varying vec2 vU; varying vec3 vC; void main() { float d = length(vU) * 2.; float a = vA * smoothstep(1., .1, d); if (a < .003) discard; gl_FragColor = vec4(vC, a); }',
        }),
        150,
      ),
      150,
    )
    this.puffs.mesh.renderOrder = 5
    this.sparks.mesh.renderOrder = 6
    scene.add(this.chips.mesh, this.sparks.mesh, this.puffs.mesh)
  }
  /** Coordinates here are the game's: down is positive. */
  chip(x: number, y: number, vx: number, vy: number, color: ColorRepresentation, size = 1) {
    this.chips.emit(
      {
        x,
        y,
        z: -0.3 - Math.random() * 1.0,
        vx: vx + (Math.random() - 0.5) * 5,
        vy: vy - Math.random() * 3.5,
        vz: (Math.random() - 0.4) * 1.6,
        life: 1 + Math.random() * 1.5,
        size: size * (0.6 + Math.random() * 0.8),
        spin: (Math.random() - 0.5) * 26,
        a: Math.random() * 7,
        grav: 17,
      },
      c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12),
    )
  }
  spark(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: ColorRepresentation = '#ffb45a',
    bright = 3,
    life = 0.4,
    grav = 12,
  ) {
    this.sparks.emit(
      {
        x,
        y,
        z: -0.3 - Math.random() * 0.4,
        vx,
        vy,
        vz: (Math.random() - 0.3) * 2.5,
        life: life * (0.5 + Math.random()),
        size: 1,
        grav,
      },
      c.set(color).multiplyScalar(bright),
    )
  }
  puff(x: number, y: number, vx: number, vy: number, color: ColorRepresentation, size = 0.5, life = 0.7, z = -0.2) {
    this.puffs.emit(
      {
        x,
        y,
        z,
        vx,
        vy,
        vz: 0.1,
        life: life * (0.7 + Math.random() * 0.6),
        size,
        a: Math.random() * 6,
        spin: (Math.random() - 0.5) * 1.5,
        grav: -0.6,
      },
      c.set(color),
    )
  }
  update(dt: number) {
    const { chips, sparks, puffs, world } = this
    chips.bits.forEach((b, i) => {
      if (b.life <= 0) {
        return
      }
      b.life -= dt
      if (!b.rest) {
        b.vy += b.grav * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z = Math.max(-1.5, Math.min(0.25, b.z + b.vz * dt))
        b.a += b.spin * dt
        const d = world.dist(b.x, b.y)
        if (d < 0.05 && b.z < 0.05) {
          const e = 0.05
          let nx = world.dist(b.x + e, b.y) - world.dist(b.x - e, b.y)
          let ny = world.dist(b.x, b.y + e) - world.dist(b.x, b.y - e)
          const l = or(Math.hypot(nx, ny), 1)
          nx /= l
          ny /= l
          b.x += nx * (0.05 - d)
          b.y += ny * (0.05 - d)
          const into = b.vx * nx + b.vy * ny
          if (into < 0) {
            b.vx -= nx * into * 1.35
            b.vy -= ny * into * 1.35
            b.vx *= 0.6
            b.spin *= 0.6
          }
          if (ny < -0.5 && Math.hypot(b.vx, b.vy) < 0.8) {
            b.rest = true
          }
        }
      }
      const s = b.life <= 0 ? 0 : b.size * Math.min(1, b.life * 2.5)
      o.position.set(b.x, -b.y, b.z)
      o.rotation.set(b.a, b.a * 0.7, b.a * 1.3)
      o.scale.setScalar(s)
      o.updateMatrix()
      chips.mesh.setMatrixAt(i, o.matrix)
    })
    chips.mesh.instanceMatrix.needsUpdate = true
    sparks.bits.forEach((b, i) => {
      if (b.life <= 0) {
        return
      }
      b.life -= dt
      b.vy += b.grav * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      const speed = Math.hypot(b.vx, b.vy, b.vz)
      const k = Math.max(0, b.life / b.max)
      o.position.set(b.x, -b.y, b.z)
      o.quaternion.setFromUnitVectors(X, v.set(b.vx, -b.vy, b.vz).divideScalar(speed !== 0 ? speed : 1))
      o.scale.set(b.life <= 0 ? 0 : Math.min(0.5, 0.04 + speed * 0.028) * k, k * b.size, k * b.size)
      o.updateMatrix()
      sparks.mesh.setMatrixAt(i, o.matrix)
    })
    sparks.mesh.instanceMatrix.needsUpdate = true
    puffs.bits.forEach((b, i) => {
      if (b.life <= 0) {
        return
      }
      b.life -= dt
      b.vx *= 1 - dt * 2.2
      b.vy += (b.grav - b.vy * 2.2) * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.a += b.spin * dt
      const k = Math.max(0, b.life / b.max)
      this.alpha.setX(i, k * k * 0.42 * Math.min(1, (1 - k) * 8))
      m.makeRotationZ(b.a)
        .scale(v.setScalar(k <= 0 ? 0 : b.size * (1 + (1 - k) * 1.7)))
        .setPosition(b.x, -b.y, b.z)
      puffs.mesh.setMatrixAt(i, m)
    })
    puffs.mesh.instanceMatrix.needsUpdate = true
    this.alpha.needsUpdate = true
  }
}
