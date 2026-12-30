import { must } from '../../core/must'
import {
  type Vector3,
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoBlending,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Part } from '../../core/part'
import { portrait } from './aliens'
import { giveBack, lend } from './arms'
import { HALF, lane } from './base'
import { MAT, V } from './kit'
import type { Card } from './mapper'
import { unpack } from './route'
import { makeShaders } from './shaders'
import type { AlienId, ArmId, Tier } from './tables'
import { vantage } from './view'

/*
 * Pictures for the cards, taken by the renderer of the game between two frames, one at a time and without ever waiting
 * for the graphics chip. Whoever asks gets nothing the first time, and the picture a moment later.
 */

type Shot = () => { scene: Array<Object3D>; cam: OrthographicCamera | PerspectiveCamera; free: () => void }
const done = new Map<string, string>()
/** `seen`: somebody looks at the place where it goes. The others are for later. */
const wanted = new Map<string, { size: [number, number]; take: Shot; seen: boolean }>()
let early = false
/** Asks for pictures that nobody looks at yet. Drawing a weapon takes longer than a frame, so they wait while a game is on. */
export const ahead = (ask: () => void) => {
  early = true
  ask()
  early = false
}
/** One see-through dot. */
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

const ask = (key: string, size: [number, number], take: Shot) => {
  const url = done.get(key)
  if (url) {
    return url
  }
  const old = wanted.get(key)
  if (!old) {
    wanted.set(key, { size, take, seen: !early })
  } else if (!early) {
    old.seen = true
  }
  return NOTHING
}

class Studio {
  private readonly scene = new Scene()
  private readonly stage = new Group()
  private readonly flat = new Scene()
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly film = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 })
  private readonly print = new WebGLRenderTarget(4, 4)
  private readonly develop = new ShaderMaterial({
    uniforms: { t: { value: this.film.texture } },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader:
      'uniform sampler2D t; varying vec2 vU; void main(){ vec4 c = texture2D(t, vec2(vU.x, 1. - vU.y)); vec3 k = clamp(c.rgb / max(c.a, .001), 0., 1.); gl_FragColor = vec4(mix(k * 12.92, 1.055 * pow(k, vec3(.41667)) - .055, step(.0031308, k)), clamp(c.a, 0., 1.)); }',
  })
  private readonly paper = document.createElement('canvas')
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.develop)
  closed = false
  /** Asked again after waiting: it may have been closed meanwhile. */
  private isClosed() {
    return this.closed
  }
  /** The one being taken now. */
  shot: Promise<unknown> = Promise.resolve()

  readonly gl: WebGLRenderer
  constructor(gl: WebGLRenderer, env: Texture) {
    this.gl = gl
    const key = new DirectionalLight('#fff2dc', 2.4)
    key.position.set(3, -2, 5)
    this.scene.environment = env
    this.scene.add(new AmbientLight('#aab8ff', 0.8), key, this.stage)
    this.quad.frustumCulled = false
    this.flat.add(this.quad)
  }
  async work() {
    while (!this.closed) {
      const list = [...wanted]
      const next = list.find((x) => x[1].seen) ?? (now === 'wave' ? undefined : list[0])
      // Somebody may ask again later.
      // The maps are on the title, so they hurry. The rest leaves room for the game.
      await new Promise((go) =>
        setTimeout(go, !next ? 150 : next[1].size[0] > 400 ? 16 : next[1].seen || now === 'title' ? 70 : 400),
      )
      if (!next || hush || this.isClosed()) {
        continue
      }
      const [key, { size, take }] = next
      const shot = this.shoot(size, take)
      this.shot = shot.catch(() => {})
      const url = await shot
      if (url) {
        done.set(key, url)
      }
      wanted.delete(key)
    }
    for (const x of [this.film, this.print, this.develop, this.quad.geometry]) {
      x.dispose()
    }
  }
  private async shoot([w, h]: [number, number], take: Shot) {
    const { gl, scene, stage, film, print, paper } = this
    const { scene: things, cam, free } = take()
    stage.clear()
    stage.add(...things)
    film.setSize(w, h)
    print.setSize(w, h)
    await makeShaders(gl, scene, cam, film)
    if (this.closed) {
      return null
    }
    const color = gl.getClearColor(new Color())
    const alpha = gl.getClearAlpha()
    gl.setClearColor('#000', 0)
    gl.setRenderTarget(film)
    gl.render(scene, cam)
    gl.setRenderTarget(print)
    gl.render(this.flat, this.eye)
    gl.setRenderTarget(null)
    gl.setClearColor(color, alpha)
    stage.clear()
    free()
    const dots = new Uint8Array(w * h * 4)
    await gl.readRenderTargetPixelsAsync(print, 0, 0, w, h, dots)
    paper.width = w
    paper.height = h
    must(paper.getContext('2d')).putImageData(new ImageData(new Uint8ClampedArray(dots.buffer), w, h), 0, 0)
    const blob = await new Promise<Blob | null>((go) => paper.toBlob(go))
    return blob && URL.createObjectURL(blob)
  }
}
let studio: Studio | null = null
let hush = false
let now: 'title' | 'rest' | 'wave' = 'title'
/** On the title there is time for all of them, between waves for one now and then, and in a wave only for those in sight. */
export const pacePictures = (when: typeof now) => void (now = when)
/** While a scene is made ready the graphics chip has a queue, and reading a picture back waits for all of it. So: not now. */
export const holdPictures = async (on: boolean) => {
  hush = on
  if (on) {
    await studio?.shot
  }
}
export const openStudio = (gl: WebGLRenderer, env: Texture) => {
  closeStudio()
  studio = new Studio(gl, env)
  studio.work().catch((e: unknown) => console.warn('No pictures:', e))
}
export const closeStudio = () => {
  if (studio) {
    studio.closed = true
  }
  hush = false
  now = 'title'
  studio = null
}

/** A camera that just holds something, from this side. */
const frame = (o: Object3D, from: Vector3, pad = 1.06) => {
  o.updateWorldMatrix(true, true)
  const b = new Box3().setFromObject(o)
  const c = b.getCenter(V())
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
  cam.up.set(0, 0, 1)
  cam.position.copy(c).addScaledVector(from.normalize(), 20)
  cam.lookAt(c)
  cam.updateMatrixWorld()
  let r = 0.3
  for (const x of [b.min.x, b.max.x]) {
    for (const y of [b.min.y, b.max.y]) {
      for (const z of [b.min.z, b.max.z]) {
        const p = V(x, y, z).applyMatrix4(cam.matrixWorldInverse)
        r = Math.max(r, Math.abs(p.x) / 1.1, Math.abs(p.y))
      }
    }
  }
  r *= pad * 0.94
  Object.assign(cam, { left: -r * 1.1, right: r * 1.1, top: r, bottom: -r })
  cam.updateProjectionMatrix()
  return cam
}
export const armPicture = (id: ArmId, tier: Tier) =>
  ask(`${id}${tier}`, [220, 200], () => {
    const m = lend(id, tier)
    m.root.removeFromParent()
    m.live({ since: 9, aim: V(1, 0.01, 0), dt: 0.001, jam: false })
    return { scene: [m.root], cam: frame(m.root, V(1, -0.75, 0.55)), free: () => giveBack(m) }
  })
export const alienPicture = (kind: AlienId) =>
  ask(kind, [220, 200], () => {
    const g = portrait(kind)
    const o = new Mesh(g, MAT.paint)
    return {
      scene: [o],
      cam: frame(o, V(1, -0.6, kind === 'mother' || kind === 'saucer' ? 0.45 : 0.25), kind === 'bit' ? 1.7 : 1.06),
      free: () => g.dispose(),
    }
  })

/** A map as the main camera shows it, small. */
export const mapPicture = (part: Part, m: Omit<Card, 'kind'>) =>
  ask(`${part.id}${m.level}${m.u}`, [472, 268], () => {
    const over = V(...m.up)
    const road = { ...lane(unpack(m.p), unpack(m.n), m.u), up: over }
    const body = new MeshStandardMaterial({
      color: '#5d6a8c',
      metalness: 0.2,
      roughness: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
    const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    const strip = new BufferGeometry()
    const pos: Array<number> = []
    const col: Array<number> = []
    const index: Array<number> = []
    const [from, to, c] = [new Color('#25ccff'), new Color('#ff5a26'), new Color()]
    road.p.forEach((p, i) => {
      for (const s of [-1, 1]) {
        // A little wider than it is: it is a small picture.
        pos.push(
          ...p
            .clone()
            .addScaledVector(road.b[i]!, s * HALF * 1.1 * m.u)
            .addScaledVector(road.n[i]!, 0.1 * m.u)
            .toArray(),
        )
        col.push(...c.lerpColors(from, to, Math.min(1, Math.max(0, (i / road.p.length - 0.3) / 0.45))).toArray())
      }
      if (i !== 0) {
        index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
      }
    })
    strip
      .setAttribute('position', new Float32BufferAttribute(pos, 3))
      .setAttribute('color', new Float32BufferAttribute(col, 3))
      .setIndex(index)
    const cam = new PerspectiveCamera(36, 472 / 268, 1, 6000)
    const dir = V(...m.dir)
    const { eye, target } = vantage(road, dir, 36, 472 / 268)
    cam.up.copy(over)
    // There are no cards in the way here, so the road may sit in the middle, a little closer.
    const up = over
      .clone()
      .addScaledVector(dir, -dir.dot(over))
      .normalize()
      .multiplyScalar(0.03 * eye.distanceTo(target))
    cam.position.copy(eye).add(up).lerp(target, 0.12)
    cam.lookAt(target.add(up))
    cam.updateMatrixWorld()
    return {
      scene: [new Mesh(part.geometry, body), new Mesh(strip, paint)],
      cam,
      free: () => [body, paint, strip].forEach((x) => x.dispose()),
    }
  })
