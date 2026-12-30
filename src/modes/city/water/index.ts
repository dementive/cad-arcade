/* All the water of the city: lakes, canals, moats, pools, streams and waterfalls, how they move, and how they freeze. */
import {
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  type Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import type { Uniforms } from '../render/kit'
import { Floor } from './floor'
import { Frost } from './frost'
import { Mirror } from './mirror'
import { Stir } from './stir'
import { Waves } from './waves'

export { FROST, iced } from './frost'
export { fallMesh } from './falls'
export { middle, shoreMap } from './shore'
export { streamMesh } from './streams'
export { waterMaterial } from './surface'

/** What all water shares: its waves, what it mirrors, and what lies below. */
export class Sea {
  private readonly waves = new Waves()
  private readonly mirror = new Mirror()
  private readonly floor = new Floor(this.waves.to.texture)
  /** Wakes, rings, and where falls land. */
  readonly stir = new Stir()
  /** What of it is ice. */
  readonly frost = new Frost()
  /** Goes into every material that is water. */
  readonly look = { ...this.waves.u, ...this.mirror.u, ...this.floor.u, ...this.stir.u }
  private seen = 2
  private turn = 0
  private late = 0
  private readonly u: Uniforms
  constructor(u: Uniforms) {
    this.u = u
  }
  compile(gl: WebGLRenderer) {
    const mesh = new Mesh(new PlaneGeometry())
    const eye = new OrthographicCamera()
    return [this.waves.material, this.mirror.material, ...this.floor.materials, ...this.stir.materials].map((m) => {
      mesh.material = m
      gl.setRenderTarget(this.waves.to)
      return gl.compileAsync(mesh, eye)
    })
  }

  /** Say so when any of it is drawn. */
  watch(m: Mesh) {
    m.onBeforeRender = () => {
      this.seen = 2
    }
  }
  update(gl: WebGLRenderer, dt: number, eye: Vector3, focus: Vector3, temp: number) {
    this.frost.update(dt, temp)
    const far = eye.distanceTo(focus)
    this.turn++
    this.late += dt
    // From afar nobody sees that it moves only every other time.
    const rest = far > 34 && this.turn % 2 > 0
    this.mirror.on = this.seen > 0
    this.mirror.rest = rest
    if (this.seen-- <= 0) {
      return
    }
    if (!rest) {
      this.waves.update(gl, this.late, this.u.uGale.value)
      this.late = 0
    }
    this.floor.update(gl, far < 30 && this.turn % 2 > 0)
    this.stir.update(gl, dt, this.u.uTime.value, focus.x, focus.y, far)
  }
  /** After everything is drawn: keeps it for the water of the next picture. */
  see = (gl: WebGLRenderer, seen: WebGLRenderTarget, far: WebGLRenderTarget, camera: PerspectiveCamera) =>
    this.mirror.take(gl, seen, far, camera)
  dispose() {
    for (const q of [this.waves, this.mirror, this.floor, this.stir]) {
      q.dispose()
    }
  }
}
