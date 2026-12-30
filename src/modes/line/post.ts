import { breathe } from '../../core/Loading'
import { isDrawn, makeShaders } from './shaders'
import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  type Object3D,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type Texture,
  Vector2,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

/* The last passes over the picture: glow, tone and the bending of space. */
const texture = (): { value: Texture | null } => ({ value: null })

export const LENSES = 4
export const FOLDS = 3
const LEVELS = 5

/** Bends the picture round a singularity, and creases it where space is folded. */
export interface Warp {
  lens: Array<Vector4>
  fold: Array<Vector4>
  crease: Array<Vector4>
}

const VERT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }'

/** Glow, tone, a little vignette, and space where it is bent. One picture, few passes. */
export class Look {
  readonly warp: Warp = {
    lens: Array.from({ length: LENSES }, () => new Vector4()),
    fold: Array.from({ length: FOLDS }, () => new Vector4()),
    crease: Array.from({ length: FOLDS }, () => new Vector4()),
  }
  private readonly main: WebGLRenderTarget
  private readonly down: Array<WebGLRenderTarget> = []
  private readonly up: Array<WebGLRenderTarget> = []
  private readonly quad: Mesh
  private readonly scene = new Scene()
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly shrink: ShaderMaterial
  private readonly grow: ShaderMaterial
  private readonly last: ShaderMaterial
  private readonly shrinkU: { t: { value: Texture | null }; px: { value: Vector2 }; first: { value: number } }
  private readonly growU: { t: { value: Texture | null }; b: { value: Texture | null }; px: { value: Vector2 } }
  private readonly lastU: {
    t: { value: Texture | null }
    b: { value: Texture | null }
    asp: { value: number }
    alarm: { value: number }
    px: { value: Vector2 }
  }
  private w = 0
  private h = 0
  /** Red at the edges after a leak. */
  alarm = 0

  readonly gl: WebGLRenderer
  constructor(gl: WebGLRenderer) {
    this.gl = gl
    const opt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }
    this.main = new WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: gl.getPixelRatio() >= 1.5 ? 0 : 4 })
    for (let i = 0; i < LEVELS; i++) {
      this.down.push(new WebGLRenderTarget(4, 4, opt))
    }
    for (let i = 0; i < LEVELS - 1; i++) {
      this.up.push(new WebGLRenderTarget(4, 4, opt))
    }
    const shrinkU = { t: texture(), px: { value: new Vector2() }, first: { value: 0 } }
    this.shrinkU = shrinkU
    this.shrink = new ShaderMaterial({
      uniforms: shrinkU,
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vU;
        vec3 g(vec2 o){ vec3 c = min(texture2D(t, vU + o * px).rgb, vec3(12.)); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.95, 1.6, l); } return c; }
        void main(){ vec3 c = g(vec2(0.)) * .25 + (g(vec2(-1., -1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.)) + g(vec2(1., 1.))) * .1875; gl_FragColor = vec4(c, 1.); }`,
    })
    const growU = { t: texture(), b: texture(), px: { value: new Vector2() } }
    this.growU = growU
    this.grow = new ShaderMaterial({
      uniforms: growU,
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `uniform sampler2D t, b; uniform vec2 px; varying vec2 vU; void main(){ vec3 c = vec3(0.); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { float w = float((2 - abs(x)) * (2 - abs(y))) / 16.; c += texture2D(b, vU + vec2(x, y) * px).rgb * w; } gl_FragColor = vec4(texture2D(t, vU).rgb + c * .85, 1.); }`,
    })
    const lastU = {
      t: texture(),
      b: texture(),
      lens: { value: this.warp.lens },
      fold: { value: this.warp.fold },
      crease: { value: this.warp.crease },
      asp: { value: 1.6 },
      alarm: { value: 0 },
      px: { value: new Vector2() },
    }
    this.lastU = lastU
    this.last = new ShaderMaterial({
      uniforms: lastU,
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `uniform sampler2D t, b; uniform vec4 lens[${LENSES}]; uniform vec4 fold[${FOLDS}]; uniform vec4 crease[${FOLDS}]; uniform float asp, alarm; uniform vec2 px; varying vec2 vU;
        float lum(vec3 c){ c = c / (1. + c); return dot(c, vec3(.3, .59, .11)); }
        // Smooths stairs along an edge: looks which way the edge runs, and blends a little along it.
        vec3 smoothAt(vec2 uv){ vec3 m = texture2D(t, uv).rgb;
          if (px.x <= 0.) return m;
          float a = lum(texture2D(t, uv + vec2(-1., -1.) * px).rgb), b = lum(texture2D(t, uv + vec2(1., -1.) * px).rgb), c = lum(texture2D(t, uv + vec2(-1., 1.) * px).rgb), d = lum(texture2D(t, uv + vec2(1., 1.) * px).rgb), e = lum(m);
          float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d))); if (hi - lo < max(.03, hi * .1)) return m;
          vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float k = max((a + b + c + d) * .03, .008); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + k), -8., 8.) * px;
          vec3 A = .5 * (texture2D(t, uv - dir * .1667).rgb + texture2D(t, uv + dir * .1667).rgb); vec3 B = A * .5 + .25 * (texture2D(t, uv - dir * .5).rgb + texture2D(t, uv + dir * .5).rgb);
          float l = lum(B); return l < lo || l > hi ? A : B; }
        float creaseAt(vec2 uv, int i, out float t, out float side){
          vec2 a = fold[i].xy, q = fold[i].zw; vec2 as = vec2(asp, 1.); vec2 d = (q - a) * as; float l = max(length(d), .001); d /= l;
          vec2 p = (uv - a) * as; t = dot(p, d) / l; side = dot(p, vec2(-d.y, d.x));
          return crease[i].x * smoothstep(crease[i].y, crease[i].y * .35, abs(side)) * smoothstep(-.06, .04, t) * smoothstep(1.12, .96, t); }
        vec3 tone(vec3 c){ c *= .92; const mat3 A = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777); const mat3 B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
          c = A * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return clamp(B * c, 0., 1.); }
        void main(){ vec2 uv = vU, as = vec2(asp, 1.);
          for (int i = 0; i < ${LENSES}; i++) { if (lens[i].w <= .001) continue;
            vec2 d = (vU - lens[i].xy) * as; float r = length(d) + 1e-5; float R = max(lens[i].z, 1e-4); float x = r / R; if (x > 5.) continue;
            float pull = lens[i].w * R * .55 * exp(-x * 1.1) * smoothstep(0., .5, x); float a = lens[i].w * .8 * exp(-x * 1.6);
            vec2 q = d + d / r * pull; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; uv += (q - d) / as; }
          float shade = 1.; vec3 add = vec3(0.);
          for (int i = 0; i < ${FOLDS}; i++) { if (crease[i].x <= .001) continue; float s, side; float k = creaseAt(vU, i, s, side); if (k <= 0.) continue;
            vec2 e = fold[i].zw - fold[i].xy; float z = fract(s * 5.); float zig = abs(z * 2. - 1.) - .5; vec2 n = normalize(vec2(-e.y, e.x * asp));
            uv += e * zig * .17 * k + n * zig * .03 * k; shade *= 1. + (step(.5, z) - .5) * .6 * k; add += vec3(1., .5, .35) * smoothstep(.04, 0., min(z, 1. - z)) * .3 * k; }
          // Glow round one lamp stays as it is; glow on top of glow does not pile up.
          vec3 halo = texture2D(b, uv).rgb * .55; halo /= 1. + max(halo.r, max(halo.g, halo.b)) * 1.6;
          vec3 c = smoothAt(uv) * shade + add + halo;
          float v = length((vU - .5) * vec2(1.05, 1.)); c *= 1. - .5 * smoothstep(.42, .95, v);
          c += vec3(.9, .06, .02) * alarm * smoothstep(.25, .8, v);
          c = tone(c); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(.41667)) - .055, step(.0031308, c)), 1.); }`,
    })
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.last)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  size(w: number, h: number) {
    w = Math.max(2, Math.floor(w))
    h = Math.max(2, Math.floor(h))
    if (w === this.w && h === this.h) {
      return
    }
    this.w = w
    this.h = h
    this.main.setSize(w, h)
    this.down.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    this.up.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }

  /** Gets a scene ready to be drawn without a stop: its shaders, then everything it sends to the graphics chip, a little at a time. */
  async warm(scene: Scene, camera: PerspectiveCamera, tell: (done: number) => void, stop: () => boolean) {
    this.size(this.gl.domElement.width, this.gl.domElement.height)
    await makeShaders(this.gl, scene, camera, this.main, (k) => tell(k * 0.7), stop)
    const all: Array<Object3D> = []
    scene.traverseVisible((o) => {
      if (isDrawn(o)) {
        all.push(o)
      }
    })
    for (const o of all) {
      o.visible = false
    }
    let last = performance.now()
    for (const [k, o] of all.entries()) {
      o.visible = true
      // Not on the page yet: Firefox would stop until the graphics chip is done with it.
      this.gl.setRenderTarget(this.main)
      this.gl.render(scene, camera)
      this.gl.setRenderTarget(null)
      if (performance.now() - last < 12) {
        continue
      }
      tell(0.7 + (0.3 * k) / all.length)
      await breathe()
      if (stop()) {
        break
      }
      last = performance.now()
    }
    for (const o of all) {
      o.visible = true
    }
    await this.idle(stop)
    if (!stop()) {
      this.render(scene, camera)
    }
  }
  /** When the graphics chip has done all it was asked. It is asked now and then, never waited for. */
  private async idle(stop: () => boolean) {
    const gl = this.gl.getContext()
    if (!(gl instanceof WebGL2RenderingContext)) {
      return
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!sync) {
      return
    }
    gl.flush()
    const t = performance.now()
    do {
      await new Promise((go) => setTimeout(go, 8))
    } while (!stop() && performance.now() - t < 3000 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED)
    gl.deleteSync(sync)
  }

  /** The shaders of something that is about to go into the scene. */
  ready(root: Object3D, scene: Scene, camera: PerspectiveCamera, stop: () => boolean) {
    return makeShaders(this.gl, root, camera, this.main, undefined, stop, scene)
  }

  render(scene: Scene, camera: PerspectiveCamera) {
    const { gl } = this
    gl.setRenderTarget(this.main)
    gl.render(scene, camera)
    const pass = (m: ShaderMaterial, to: WebGLRenderTarget | null) => {
      this.quad.material = m
      gl.setRenderTarget(to)
      gl.render(this.scene, this.cam)
    }
    let from = this.main
    this.down.forEach((to, i) => {
      this.shrinkU.t.value = from.texture
      this.shrinkU.px.value.set(1 / from.width, 1 / from.height)
      this.shrinkU.first.value = i !== 0 ? 0 : 1
      pass(this.shrink, to)
      from = to
    })
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.growU.t.value = this.down[i]!.texture
      this.growU.b.value = from.texture
      this.growU.px.value.set(1 / from.width, 1 / from.height)
      pass(this.grow, this.up[i]!)
      from = this.up[i]!
    }
    this.lastU.t.value = this.main.texture
    this.lastU.b.value = from.texture
    this.lastU.asp.value = this.w / this.h
    this.lastU.alarm.value = this.alarm
    if (this.main.samples !== 0) {
      this.lastU.px.value.set(0, 0)
    } else {
      this.lastU.px.value.set(1 / this.w, 1 / this.h)
    }
    pass(this.last, null)
  }

  dispose() {
    for (const t of [this.main, ...this.down, ...this.up]) {
      t.dispose()
    }
    for (const m of [this.shrink, this.grow, this.last]) {
      m.dispose()
    }
    this.quad.geometry.dispose()
  }
}
