import {
  DoubleSide,
  LinearSRGBColorSpace,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Item, Site, Way } from './item'
import { Clay, Mason } from './mason'
import { KINDS } from './pieces'
import { lookFor } from './style'
import { path, survey } from './ways'
import { wall } from './ways-walls'

/** Little pictures of the pieces, taken of the pieces themselves with a studio light. */

const FINE = 176
const alone: Site = {
  ground: () => 0,
  water: () => NaN,
  solid: () => false,
  taken: () => false,
  over: () => -Infinity,
  doors: [],
  arches: [],
  biome: 'downtown',
  alone: true,
}
const LINE: Record<string, Way['kind']> = { path: 'path', wall: 'wall', fence: 'fence', hedge: 'hedge' }
/** The best looking ones, picked by hand. */
const DICE: Record<string, number> = {
  house: 0.31,
  manor: 0.62,
  cabin: 0.2,
  farm: 0.71,
  inn: 0.44,
  bakery: 0.13,
  hall: 0.52,
}

export class Icons {
  readonly made = new Map<string, string>()
  private queue: Array<string> = []
  private target = new WebGLRenderTarget(FINE, FINE, { samples: 4, magFilter: NearestFilter })
  private scene = new Scene()
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  private material = new ShaderMaterial({
    side: DoubleSide,
    vertexShader:
      'attribute vec4 aCol, aNor; attribute vec2 aUv; varying vec3 vC, vN, vP; varying float vK; varying vec2 vU; void main(){ vC = pow(aCol.rgb, vec3(2.2)); vK = floor(aCol.a * 255. + .5); vN = aNor.xyz; vP = position; vU = aUv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec3 vC, vN, vP; varying float vK; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      void main(){
        vec3 n = normalize(vN); vec3 c = vC; float k = floor(vK + .5);
        if (k == 11.) { c = mix(vec3(.05, .09, .14), vec3(1.3, .82, .36), .7); n = vec3(0., -.5, .8); }
        if (k == 2. || k == 4.) { vec2 q = vU / vec2(.34, .17); float r = floor(q.y); q.x += r * .5; vec2 f = fract(q); c *= .84 + .3 * h(floor(q)) - .25 * step(min(min(f.x, 1. - f.x) * 2., min(f.y, 1. - f.y)), .06); }
        if (k == 3.) { vec2 q = vU / vec2(.24, .1); float r = floor(q.y); q.x += r * .5; vec2 f = fract(q); c *= .86 + .3 * h(floor(q)) + .3 * step(min(f.y, 1. - f.y), .09); }
        if (k == 14.) c *= .75 + .45 * h(floor(vU / .22));
        if (k == 5. || k == 22.) c *= .86 + .24 * h(vec2(floor(vU.y / .15), 1.)) - .2 * step(fract(vU.y / .15), .1);
        if (k == 13. || k == 26.) c *= 1.7;
        float l = max(dot(n, normalize(vec3(-.45, -.62, .75))), 0.), sky = .5 + .5 * n.z, back = max(dot(n, normalize(vec3(.8, -.2, .1))), 0.);
        c *= vec3(1.28, 1.16, .96) * l + vec3(.3, .36, .46) * sky + vec3(.16, .12, .12) + vec3(.1, .13, .2) * back;
        c = c / (1. + .32 * max(c.r, max(c.g, c.b))) * 1.22;
        gl_FragColor = vec4(pow(c, vec3(1. / 2.1)), 1.);
      }`,
  })
  readonly gl: WebGLRenderer
  readonly done: () => void
  constructor(gl: WebGLRenderer, done: () => void) {
    this.gl = gl
    this.done = done
    this.target.texture.colorSpace = LinearSRGBColorSpace
  }
  /** Its picture, or nothing yet. */
  of(id: string) {
    const u = this.made.get(id)
    if (!u && !this.queue.includes(id)) this.queue.push(id)
    return u
  }
  /** One a frame. */
  frame() {
    const id = this.queue.shift()
    if (!id) return
    const u = this.take(id)
    // Now and then a frame gives nothing back: once more, later.
    if (!u) {
      this.queue.push(id)
      return
    }
    this.made.set(id, u)
    this.done()
  }
  private take(id: string) {
    const clay = new Clay()
    const k = new Mason(clay, new Map(), 1, -1)
    const kind = KINDS[id]
    const seed = DICE[id] ?? 0.37
    if (kind)
      kind.build(
        k,
        {
          id: 0,
          kind: id,
          x: 0,
          y: 0,
          z: 0,
          turn: 0,
          l: kind.l[0],
          d: kind.d[0],
          h: id === 'house' ? 2 : kind.h[0],
          look: {
            ...lookFor('downtown', seed),
            ...(id === 'house' ? { wall: 'timber', top: 'tile', roof: 'gable', tint: 0, hue: 0 } : {}),
          },
          seed,
        } as Item,
        alone,
      )
    else {
      const w: Way = {
        id: 1,
        kind: LINE[id]!,
        pts: id === 'path' ? [-1.6, 1.3, -0.7, 0.3, 0.5, 0.2, 1.5, -1.3] : [-1.5, 0.2, 1.5, 0.2],
        w: id === 'path' ? 0.85 : 0.4,
        h: 1.25,
        look: lookFor('downtown', 0.3),
        seed: 0.4,
      }
      const lay = { at: () => 0, water: () => NaN, inside: () => null, biome: () => 'downtown' as const }
      const c = survey(w, lay)
      if (id === 'path') path(k, w, c, lay)
      else wall(k, w, c, lay)
    }
    k.close()
    const g = clay.geometry(true)
    // Framed by its corners as the camera sees them.
    const look = new Vector3(0.52, -0.95, 0.62).normalize()
    const { camera } = this
    const b = clay.ball()
    camera.position.copy(b.center).addScaledVector(look, 40)
    camera.up.set(0, 0, 1)
    camera.lookAt(b.center)
    camera.updateMatrixWorld(true)
    const v = new Vector3()
    let [x0, x1, y0, y1] = [9, -9, 9, -9]
    for (let i = 0; i < clay.n; i++) {
      v.set(clay.pos[i * 3]!, clay.pos[i * 3 + 1]!, clay.pos[i * 3 + 2]).applyMatrix4(camera.matrixWorldInverse)
      x0 = Math.min(x0, v.x)
      x1 = Math.max(x1, v.x)
      y0 = Math.min(y0, v.y)
      y1 = Math.max(y1, v.y)
    }
    const s = (Math.max(x1 - x0, y1 - y0) / 2) * 1.05
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
    Object.assign(camera, { left: cx - s, right: cx + s, top: cy + s, bottom: cy - s })
    camera.updateProjectionMatrix()
    const mesh = new Mesh(g, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    const { gl } = this
    const was = { target: gl.getRenderTarget(), alpha: gl.getClearAlpha(), auto: gl.autoClear, tone: gl.toneMapping }
    gl.setRenderTarget(this.target)
    gl.setClearAlpha(0)
    gl.autoClear = true
    gl.toneMapping = 0
    gl.clear()
    gl.render(this.scene, camera)
    const px = new Uint8Array(FINE * FINE * 4)
    gl.readRenderTargetPixels(this.target, 0, 0, FINE, FINE, px)
    gl.setRenderTarget(was.target)
    gl.setClearAlpha(was.alpha)
    gl.autoClear = was.auto
    gl.toneMapping = was.tone
    this.scene.remove(mesh)
    g.dispose()
    if (!px.some((v, i) => i % 4 === 3 && v > 0)) return ''
    const c = document.createElement('canvas')
    c.width = c.height = FINE
    const x = c.getContext('2d')!
    const img = x.createImageData(FINE, FINE)
    for (let y = 0; y < FINE; y++)
      img.data.set(px.subarray((FINE - 1 - y) * FINE * 4, (FINE - y) * FINE * 4), y * FINE * 4)
    for (let i = 3; i < img.data.length; i += 4) {
      const a = img.data[i]! / 255
      if (a > 0 && a < 1) for (const o of [3, 2, 1]) img.data[i - o] = Math.min(255, img.data[i - o]! / a)
    }
    x.putImageData(img, 0, 0)
    return c.toDataURL()
  }
  end() {
    this.target.dispose()
    this.material.dispose()
  }
}
