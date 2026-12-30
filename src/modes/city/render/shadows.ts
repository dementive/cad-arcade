/*
 * Shadows that glide. What stands still is drawn from the sun into two maps in turn, a few tiles a frame, and the picture
 * fades from the old one to the new one: the sun moves in steps too small to see, and no frame pays for a whole map.
 * There are two such pairs, a sharp one round what you look at and one for the whole part. What moves has a map of its own,
 * drawn every frame, so nobody walks ahead of their shadow.
 */
import { TOUCH } from '../../../core/phone'
import { softly } from '../../../core/chip'
import { isMesh } from '../../../core/surface'
import { must } from '../../../core/must'
import type { Steps } from '../plan/pace'
import {
  BackSide,
  Box3,
  BufferAttribute,
  BufferGeometry,
  DepthTexture,
  DoubleSide,
  InstancedMesh,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  type Object3D,
  OrthographicCamera,
  RedFormat,
  Scene,
  ShaderMaterial,
  type Side,
  Sphere,
  UnsignedIntType,
  UnsignedShortType,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Uniforms } from './shaders'
const x_ = new Vector3()
const y_ = new Vector3()
const p_ = new Vector3()
const c_ = new Vector3()
const HALF = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

/** One picture of depth, seen from the sun. */
class Plate {
  readonly target: WebGLRenderTarget
  readonly camera = new OrthographicCamera()
  readonly matrix = new Matrix4()
  /** How far a point is lifted off its surface and off the map, and how wide a texel is. */
  readonly k = new Vector4()
  readonly dir = new Vector3()
  readonly at = new Vector3()
  half = 0
  /** `fine`: steps small enough for the sharpest. The others are half the memory to go through. */
  readonly size: number
  constructor(size: number, fine = false) {
    this.size = size
    const depth = new DepthTexture(size, size, fine ? UnsignedIntType : UnsignedShortType)
    depth.compareFunction = LessEqualCompare
    depth.minFilter = depth.magFilter = LinearFilter
    // The colour is never looked at, so it is as small as it can be.
    this.target = new WebGLRenderTarget(size, size, { format: RedFormat, generateMipmaps: false, depthTexture: depth })
  }
  /** Look down the light at a ball. Moves in whole texels, so that edges stay put when only the camera has moved. */
  aim(dir: Vector3, at: Vector3, half: number, back: number) {
    this.dir.copy(dir)
    this.at.copy(at)
    this.half = half
    const c = this.camera
    c.left = c.bottom = -half
    c.right = c.top = half
    c.near = 0.5
    c.far = back * 2
    c.updateProjectionMatrix()
    x_.crossVectors(Math.abs(dir.y) > 0.99 ? y_.set(1, 0, 0) : y_.set(0, 1, 0), dir).normalize()
    y_.crossVectors(dir, x_)
    const texel = (half * 2) / this.size
    const snap = (v: number) => Math.round(v / texel) * texel
    const [a, b, d] = [snap(at.dot(x_)), snap(at.dot(y_)), at.dot(dir) + back]
    c.matrixAutoUpdate = false
    c.matrix
      .makeBasis(x_, y_, dir)
      .setPosition(p_.set(0, 0, 0).addScaledVector(x_, a).addScaledVector(y_, b).addScaledVector(dir, d))
    c.updateMatrixWorld(true)
    this.matrix.copy(HALF).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
    this.k.set(texel * 1.7, (texel * 0.9) / (back * 2), 1.35 / this.size, 0)
  }
  /** Is any of this ball on it, or between it and the sun? */
  sees(center: Vector3, radius: number) {
    p_.copy(center).applyMatrix4(this.camera.matrixWorldInverse)
    return Math.abs(p_.x) < this.half + radius && Math.abs(p_.y) < this.half + radius
  }
  dispose() {
    this.target.depthTexture?.dispose()
    this.target.dispose()
  }
}

/** Depth and nothing else. */
const plain = (side: Side) =>
  new ShaderMaterial({
    side,
    colorWrite: false,
    vertexShader: `#include <common>
    #include <skinning_pars_vertex>
    void main(){ vec4 p = vec4(position, 1.);
    #ifdef USE_SKINNING
    #include <skinbase_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    p = vec4(transformed, 1.);
    #endif
    #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p; }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
  })

export interface Caster {
  mesh: Mesh
  center: Vector3
  radius: number
  /** 0 for small bits, 1 for things you see from the next block, 2 for all the rest. */
  size: number
  corners: number
}

/** Two maps that take turns: while one fades out and the other in, a third moment is not needed yet. */
class Pair {
  readonly plates: [Plate, Plate]
  /** The one that is coming up, or is there. */
  front = 0
  fade = 1
  ready = false
  private queue: Array<Caster> = []
  private drawing = false
  private clean = false
  /** How long ago the last one came up, and how long this one takes: as long as the next is likely to need. */
  private since = 0
  private span = 0.2
  /** Only the sun has moved: fade as slowly as it goes. When the view has, be quick. */
  slow = false
  constructor(size: number, fine = false) {
    this.plates = [new Plate(size, fine), new Plate(size, fine)]
  }
  get free() {
    return !this.drawing && this.fade >= 1
  }
  get idle() {
    return !this.drawing
  }
  get shown(): Plate {
    return must(this.plates[this.front], 'plate')
  }
  hurry() {
    this.slow = false
    this.span = Math.min(this.span, 0.25)
  }
  pass(dt: number) {
    this.since += dt
    this.fade = Math.min(1, this.fade + dt / this.span)
  }
  start(list: Array<Caster>, dir: Vector3, at: Vector3, half: number, back: number, slow: boolean) {
    this.slow = slow
    const p = this.plates[1 - this.front]!
    p.aim(dir, at, half, back)
    this.queue = list.filter((c) => p.sees(c.center, c.radius))
    this.drawing = this.clean = true
  }
  /** A few tiles more. `corners` is what this frame can afford. */
  step(gl: WebGLRenderer, scene: Scene, corners: number) {
    if (!this.drawing) {
      return
    }
    const p = this.plates[1 - this.front]!
    let left = corners
    const now: Array<Caster> = []
    while (this.queue.length !== 0 && (left > 0 || now.length === 0)) {
      const c = must(this.queue.pop())
      now.push(c)
      left -= c.corners
    }
    for (const c of now) {
      c.mesh.visible = true
    }
    gl.setRenderTarget(p.target)
    if (this.clean) {
      gl.clear()
    }
    this.clean = false
    gl.render(scene, p.camera)
    for (const c of now) {
      c.mesh.visible = false
    }
    if (this.queue.length !== 0) {
      return
    }
    this.drawing = false
    this.front = 1 - this.front
    this.fade = this.ready ? 0 : 1
    this.span = Math.min(this.slow ? 1.4 : 0.35, Math.max(0.12, this.since))
    this.since = 0
    this.ready = true
  }
  dispose() {
    for (const p of this.plates) {
      p.dispose()
    }
  }
}

/** Shadows that anybody casts who is not in the city's own bins and does not move either. */
export const STILL = 'still'
/** The layer of what is only there for its shadow: something else draws it. */
export const SHADE = 1

/** Corners a frame may draw into the maps of what stands still. */
const BUDGET = 240000

export class Shades {
  readonly scene = new Scene()
  private readonly near = new Pair(TOUCH ? 1536 : 2560, true)
  private readonly wide = new Pair(TOUCH ? 1536 : 3072)
  private readonly live = new Plate(1536)
  private turn = false
  private lit = false
  private readonly sun = new Vector3()
  private pace = 0
  private some = false
  private close: Array<Caster> = []
  private all: Array<Caster> = []
  private readonly open = plain(DoubleSide)
  private readonly shut = plain(BackSide)
  /** Looks at the real thing, without taking it out of the picture. */
  private readonly moving = new Scene()
  /** Those that know best how they stand: they bring a material of their own for this. */
  private readonly apart = new Scene()
  /** What is drawn apart, with a depth material of its own: the children of `apart`, as meshes. */
  private readonly owned: Array<Mesh> = []
  private begun = false
  /** Everything that stands still has its shadow. */
  get done() {
    return this.wide.ready && this.near.idle && this.begun
  }
  readonly u: Uniforms
  readonly center: Vector3
  readonly size: Vector3
  constructor(u: Uniforms, center: Vector3, size: Vector3) {
    this.u = u
    this.center = center
    this.size = size
    this.scene.matrixWorldAutoUpdate = this.moving.matrixWorldAutoUpdate = this.apart.matrixWorldAutoUpdate = false
    this.moving.overrideMaterial = this.open
    this.apart.children = this.owned
    this.live.camera.layers.enable(SHADE)
  }
  /** One of everything there is to draw in them, and where to. */
  *materials() {
    const seen = new Set<string>()
    for (const o of this.scene.children) {
      if (!isMesh(o)) {
        continue
      }
      const k = `${Array.isArray(o.material) ? '' : o.material.uuid} ${String(o instanceof InstancedMesh)}`
      if (!seen.has(k)) {
        seen.add(k)
        yield o
      }
    }
  }
  get first() {
    return this.live.target
  }
  /** Empty maps, so that there is something to look at. */
  begin(gl: WebGLRenderer) {
    this.begun = true
    const { near, wide, live, u } = this
    for (const p of [...near.plates, ...wide.plates, live]) {
      gl.setRenderTarget(p.target)
      gl.clear()
    }
    ;[near.plates[0], near.plates[1], wide.plates[0], wide.plates[1], live].forEach((p, i) => {
      ;[u.uNearA, u.uNearB, u.uWideA, u.uWideB, u.uLive][i]!.value = p.target.depthTexture
    })
  }
  /** Something that stands still. `wide`: only for the map of the whole part, or only for the sharp one. */
  add(mesh: Mesh, center: Vector3, radius: number, size: number, wide?: boolean) {
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false
    mesh.updateMatrixWorld(true)
    this.scene.add(mesh)
    const g = mesh.geometry
    const n = (g.index?.count ?? g.getAttribute('position').count) * (mesh instanceof InstancedMesh ? mesh.count : 1)
    const c: Caster = { mesh, center, radius, size, corners: n }
    if (wide !== true) {
      this.close.push(c)
    }
    if (wide !== false) {
      this.all.push(c)
    }
  }
  /** The shadow of something that has come to rest where it is now. Take it away again with `drop` and `stir`. */
  twin(o: Mesh, ball: Sphere): Mesh {
    const t =
      o instanceof InstancedMesh
        ? Object.assign(new InstancedMesh(o.geometry, this.open, 0), {
            instanceMatrix: o.instanceMatrix,
            count: o.count,
          })
        : new Mesh(o.geometry, this.open)
    t.matrixAutoUpdate = false
    t.matrix.copy(o.matrixWorld)
    this.add(
      t,
      ball.center.clone(),
      ball.radius,
      ball.radius > 1.5 ? 2 : ball.radius > 0.6 ? 1 : 0,
      ball.radius < 0.45 ? false : undefined,
    )
    return t
  }
  /** Something was put up or taken away: both maps are drawn again, a few tiles a frame. */
  private readonly stale = { near: false, wide: false }
  stir() {
    this.stale.near = this.stale.wide = true
  }
  drop(mesh: Mesh) {
    this.scene.remove(mesh)
    this.close = this.close.filter((c) => c.mesh !== mesh)
    this.all = this.all.filter((c) => c.mesh !== mesh)
  }
  /** The same for a plain mesh at home at the origin that is also drawn as itself: cut into blocks, so that near by only a few of them count. `tall`: only what goes up and down that much, or is that high. */
  *solid(
    from: BufferGeometry,
    open = false,
    tall?: (low: number, high: number, corner: number) => boolean,
    block = 60,
  ): Steps {
    const p = from.getAttribute('position').array
    const index = from.index?.array
    const cells = new Map<number, Array<number>>()
    const n = index?.length ?? p.length / 3
    const cell = (v: number) => Math.floor(v / 3 / block) + 512
    for (let i = 0; i < n; i += 3) {
      const [a = 0, b = 0, c = 0] = index ? [index[i], index[i + 1], index[i + 2]] : [i, i + 1, i + 2]
      if (tall) {
        const [u, v, w] = [p[a * 3 + 2]!, p[b * 3 + 2]!, p[c * 3 + 2]!]
        if (!tall(Math.min(u, v, w), Math.max(u, v, w), a)) {
          continue
        }
      }
      const key =
        (cell(p[a * 3]! + p[b * 3]! + p[c * 3]!) * 1024 + cell(p[a * 3 + 1]! + p[b * 3 + 1]! + p[c * 3 + 1]!)) * 1024 +
        cell(p[a * 3 + 2]! + p[b * 3 + 2]! + p[c * 3 + 2]!)
      const list = cells.get(key)
      if (list) {
        list.push(a, b, c)
      } else {
        cells.set(key, [a, b, c])
      }
      if (i % 9000 === 0) {
        yield
      }
    }
    for (const list of cells.values()) {
      const g = new BufferGeometry()
      g.setAttribute('position', from.getAttribute('position'))
      g.setIndex(new BufferAttribute(new Uint32Array(list), 1))
      const box = new Box3()
      for (const i of list) {
        box.expandByPoint(p_.fromArray(p, i * 3))
      }
      const s = box.getBoundingSphere(new Sphere())
      this.add(new Mesh(g, open ? this.open : this.shut), s.center, s.radius, 2)
      yield
    }
  }

  /**
   * Once a frame, before the picture. `reach` is how far round `mid` you can see detail, `close` 0 when only the whole
   * part counts, `busy` while the city grows or falls down.
   */
  update(
    gl: WebGLRenderer,
    root: Object3D,
    dir: Vector3,
    mid: Vector3,
    reach: number,
    close: number,
    busy: boolean,
    dt: number,
  ) {
    const { near, wide, live, u } = this
    const was = { target: gl.getRenderTarget(), auto: gl.autoClear }
    gl.autoClear = false
    const first = !this.begun
    const span = this.size.length()
    near.pass(dt)
    wide.pass(dt)
    const turned = (p: Plate, by: number) => p.dir.angleTo(dir) > by
    // Far away a step of the sun may be larger before it is as wide as a pixel, more so where the sharp ones cover what is near.
    if (wide.free && (!wide.ready || busy || this.stale.wide || turned(wide.shown, 0.0028 + 0.002 * close))) {
      wide.start(this.all, dir, this.center, span * 0.5 + 6, span + 40, wide.ready && !busy && !this.stale.wide)
      this.stale.wide = false
    }
    if (close > 0) {
      const p = near.shown
      // Sharper or softer only when it makes a difference.
      const half = !near.ready || reach > p.half * 0.84 || reach < p.half * 0.62 ? reach * 1.3 : p.half
      const moved = !near.ready || busy || this.stale.near || half !== p.half || p.at.distanceTo(mid) > half * 0.14
      // The view does not wait for the sun.
      if (moved) {
        near.hurry()
      }
      if (near.free && (moved || turned(p, 0.0016 * Math.min(2, Math.max(1, half / 20))))) {
        this.stale.near = false
        near.start(
          this.close.filter((c) => c.size > (half < 14 ? -1 : half < 36 ? 0 : 1)),
          dir,
          mid,
          half,
          half + span * 0.9,
          !moved,
        )
      }
    }
    // A few tiles a frame, one map at a time, unless there is nothing yet.
    if (first) {
      this.begin(gl)
    }
    // How fast the sun goes, in radians a second. At its own pace there is time enough, so no frame has to carry much.
    if (dt > 0) {
      this.pace += (Math.min(0.1, this.sun.angleTo(dir) / dt) - this.pace) * Math.min(1, dt * 3)
    }
    this.sun.copy(dir)
    const some = (p: Pair) => (p.slow ? BUDGET * Math.min(1, Math.max(0.3, this.pace / 0.012)) : BUDGET)
    if (!near.idle) {
      near.step(gl, this.scene, some(near))
    } else {
      wide.step(gl, this.scene, some(wide))
    }

    // Everything that moves. From afar every other frame will do. On the way there its map grows from what you look at to the whole part, a little every frame: no shadow jumps.
    const all = close <= 0
    const out = 1 - Math.min(1, close / 0.75)
    const grown = out * out * (3 - 2 * out)
    this.turn = !this.turn
    if (!all || this.turn || !this.lit) {
      this.lit = true
      const cast = this.moving.children
      const own = this.owned
      cast.length = own.length = 0
      const look = (o: Object3D) => {
        if (!o.visible || o.name === STILL) {
          return
        }
        // What hangs under it is drawn with it.
        if (o.castShadow && isMesh(o)) {
          if (o.customDepthMaterial) {
            own.push(o)
          } else {
            cast.push(o)
          }
        } else {
          for (const c of o.children) {
            look(c)
          }
        }
      }
      look(root)
      this.some = cast.length + own.length > 0
      const wide_ = Math.min(48, reach * 1.1)
      live.aim(
        dir,
        c_.lerpVectors(mid, this.center, grown * grown),
        wide_ + (span * 0.5 + 6 - wide_) * grown,
        all ? span + 40 : reach + span * 0.9,
      )
      // From afar one look will do.
      if (all) {
        live.k.z = 0
      }
      gl.setRenderTarget(live.target)
      gl.clear()
      if (cast.length !== 0) {
        softly(gl, () => gl.render(this.moving, live.camera))
      }
      if (own.length !== 0) {
        const worn = own.map((o) => o.material)
        for (const o of own) {
          o.material = must(o.customDepthMaterial, 'customDepthMaterial')
        }
        softly(gl, () => gl.render(this.apart, live.camera))
        own.forEach((o, i) => {
          o.material = worn[i]!
        })
      }
      // Only borrowed: they belong to the city.
      cast.length = own.length = 0
    }

    const maps = [
      must(near.plates[1 - near.front], 'plate'),
      near.shown,
      must(wide.plates[1 - wide.front], 'plate'),
      wide.shown,
      live,
    ]
    ;[u.uNearA, u.uNearB, u.uWideA, u.uWideB, u.uLive].forEach((q, i) => {
      q.value = maps[i]!.target.depthTexture
    })
    const apart = ({ plates: [a, b] }: Pair, by: number) =>
      !(a.dir.angleTo(b.dir) < by) || Math.abs(a.half / b.half - 1) > 0.02
    // Near by the two are always a few pixels apart, and picking one of them would show as grain.
    u.uShadeBoth.value = close > 0.1 || apart(wide, 0.012) ? 1 : 0
    const on = near.ready ? close : 0
    const w = [on * (1 - near.fade), on * near.fade, 1 - wide.fade, wide.fade, this.some ? 1 : 0]
    maps.forEach((p, i) => {
      u.uShadeM.value[i]!.copy(p.matrix)
      u.uShadeK.value[i]!.copy(p.k).setW(w[i]!)
    })
    gl.setRenderTarget(was.target)
    gl.autoClear = was.auto
  }
  dispose() {
    this.near.dispose()
    this.wide.dispose()
    this.live.dispose()
    this.open.dispose()
    this.shut.dispose()
    // What stands in the city goes with it; only the blocks are ours.
    for (const c of new Set([...this.close, ...this.all])) {
      c.mesh.geometry.dispose()
    }
  }
}
