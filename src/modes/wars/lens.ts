import {
  BackSide,
  Camera,
  Color,
  DepthTexture,
  FrontSide,
  HalfFloatType,
  LinearFilter,
  Line,
  type Material,
  Mesh,
  MeshDepthMaterial,
  NoBlending,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  RGBFormat,
  Scene,
  ShaderMaterial,
  Texture,
  UnsignedInt101111Type,
  UnsignedIntType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { breathe } from '../../core/Loading'
import { must } from '../../core/must'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

/*
 * What happens to the picture after the battle is drawn: smooth edges, a soft background, a little glow, haze, tone.
 * The city's lens does more and costs three times as much. There is no corner shade in here, because the light on the
 * part is worked out beforehand, and edges are smoothed at the end instead of drawing everything twice.
 */

type Slot<T> = { value: T }
const texel = () => ({ value: new Vector2() })
const map = () => ({ value: null as Texture | null })
const pass = (fragmentShader: string, uniforms: Record<string, Slot<unknown>>) =>
  new ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 vUv;${fragmentShader}`,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  })
/** How far off something is, and how blurred that makes it: in half-size pixels, more behind the fight than in front. */
const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 uRange; uniform float uFocus, uCap;
float depthAt(vec2 uv){ float d = texture2D(tDepth, uv).r; return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x)); }
float cocAt(float z){
  float r = z / uFocus;
  return (r > 1. ? smoothstep(1.6, 4.6, r) * (z > uRange.y * .5 ? .6 : 1.) : smoothstep(2.4, 6., 1. / r) * .3) * uCap;
}`
const depthUniforms = (tDepth: DepthTexture | null) => ({
  tDepth: { value: tDepth },
  uRange: { value: new Vector2(1, 100) },
  uFocus: { value: 100 },
  uCap: { value: 0 },
})
type DepthUniforms = ReturnType<typeof depthUniforms>
const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Below this nobody can see it. */
const LEAST = 0.02

interface Program {
  isReady: () => boolean
  getUniforms: () => void
}
const isProgram = (p: unknown): p is Program =>
  typeof p === 'object' && p !== null && 'isReady' in p && 'getUniforms' in p
/** Asks every shader for its inputs: later the answer would wait for all the drawing before it. */
const known = (gl: WebGLRenderer) => {
  const found: Array<Program> = []
  for (const p of gl.info.programs ?? []) {
    if (isProgram(p)) {
      found.push(p)
    }
  }
  return found
}
/** Reads something three keeps to itself. */
const secret = <T>(of: object, name: string, is: (v: unknown) => v is T): T | undefined => {
  const v: unknown = Reflect.get(of, name)
  return is(v) ? v : undefined
}
const isSizer = (v: unknown): v is (n: number) => void => typeof v === 'function'
const isAllocator = (v: unknown): v is () => WebGLRenderTarget => typeof v === 'function'
const isShader = (v: unknown): v is ShaderMaterial => v instanceof ShaderMaterial
/** Not every browser says when they are done, so it also waits its turn behind them. */
const linked = async (gl: WebGLRenderer) => {
  for (let i = 0; i < 400 && known(gl).some((p) => !p.isReady()); i++) {
    await new Promise((r) => setTimeout(r, 12))
  }
  await settled(gl)
}
/**
 * Gets every shader ready that it takes to light a scene with a room, without holding the page up. Call what comes back
 * once the room has been used.
 */
export const compiled = async (gl: WebGLRenderer, room: Scene) => {
  // Two of them three keeps to itself, and waits for in the middle of the work.
  const own = new PMREMGenerator(gl)
  secret(own, '_setSize', isSizer)?.call(own, 256)
  const to =
    secret(own, '_allocateTargets', isAllocator)?.call(own) ?? new WebGLRenderTarget(1, 1, { type: HalfFloatType })
  const camera = new Camera()
  const plate = new PlaneGeometry().deleteAttribute('normal')
  gl.setRenderTarget(to)
  for (const m of [secret(own, '_blurMaterial', isShader), secret(own, '_ggxMaterial', isShader)]) {
    if (m) {
      gl.compile(new Mesh(plate, m), camera)
    }
  }
  gl.compile(room, camera)
  gl.setRenderTarget(null)
  await linked(gl)
  for (const p of known(gl)) {
    p.getUniforms()
  }
  return () => {
    to.dispose()
    own.dispose()
  }
}

/** Waits until the graphics chip has done all it was given. */
export const settled = async (gl: WebGLRenderer) => {
  const context = gl.getContext()
  const c = must(context instanceof WebGL2RenderingContext ? context : null, 'WebGL 2 context')
  const fence = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) {
    return
  }
  c.flush()
  for (let i = 0; i < 90 && c.clientWaitSync(fence, 0, 0) === c.TIMEOUT_EXPIRED; i++) {
    await breathe()
  }
  c.deleteSync(fence)
}

type Drawn = Mesh | Line | Points
const isDrawn = (o: Object3D): o is Drawn => o instanceof Mesh || o instanceof Line || o instanceof Points
const isTexture = (v: unknown): v is Texture => v instanceof Texture
/** Three types it as always there; until somebody sets one it is not. */
const customOf = (o: Object3D): Material | undefined => o.customDepthMaterial

export class Lens {
  private readonly quad = new FullScreenQuad()
  private readonly main: WebGLRenderTarget
  private readonly half: WebGLRenderTarget
  private readonly blur: WebGLRenderTarget
  private readonly down: Array<WebGLRenderTarget> = []
  private readonly up: Array<WebGLRenderTarget> = []
  private readonly mHalf
  private readonly mGather
  private readonly mDown
  private readonly mUp
  private readonly mOut
  private readonly depth: DepthUniforms
  private readonly uHalf: DepthUniforms & { tMap: Slot<Texture | null> }
  private readonly uGather: { tMap: Slot<Texture | null>; uTexel: Slot<Vector2> }
  private readonly uDown: { tMap: Slot<Texture | null>; uTexel: Slot<Vector2>; uCut: Slot<number> }
  private readonly uUp: { tMap: Slot<Texture | null>; tAdd: Slot<Texture | null>; uTexel: Slot<Vector2> }
  private readonly uOut: DepthUniforms & {
    tMap: Slot<Texture | null>
    tBlur: Slot<Texture | null>
    tBloom: Slot<Texture | null>
    uTexel: Slot<Vector2>
    uHalf: Slot<Vector2>
    uLens: Slot<Vector2>
    uHaze: Slot<Color>
    uSpan: Slot<number>
    uStart: Slot<number>
    uExposure: Slot<number>
    uBloom: Slot<number>
    uShade: Slot<number>
  }
  private readonly dir = new Vector3()
  private readonly was = { p: new Vector3(), d: new Vector3(), on: false }
  private rush = 0
  private amount = 0
  private w = 0
  private h = 0
  haze = new Color()
  /** What stays sharp. */
  readonly focus = new Vector3()
  night = 0
  hazeSpan = 400
  hazeStart = 0
  exposure = 1
  /** Dims it for whatever lies over it, 0..1. As a sheet on the page that would cost much more. */
  shade = 0

  readonly gl: WebGLRenderer
  constructor(gl: WebGLRenderer) {
    this.gl = gl
    // Eleven bits a color are plenty before the tone curve, and half as much to carry about.
    const small = () =>
      new WebGLRenderTarget(4, 4, {
        type: UnsignedInt101111Type,
        format: RGBFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    const wide = () =>
      new WebGLRenderTarget(4, 4, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    this.main = new WebGLRenderTarget(4, 4, {
      type: UnsignedInt101111Type,
      format: RGBFormat,
      depthTexture: new DepthTexture(4, 4, UnsignedIntType),
      generateMipmaps: false,
    })
    this.half = wide()
    this.blur = wide()
    for (let i = 0; i < 4; i++) {
      this.down.push(small())
    }
    for (let i = 0; i < 3; i++) {
      this.up.push(small())
    }
    this.depth = depthUniforms(this.main.depthTexture)
    this.uHalf = { ...this.depth, tMap: map() }
    this.uGather = { tMap: map(), uTexel: texel() }
    this.uDown = { tMap: map(), uTexel: texel(), uCut: { value: 0 } }
    this.uUp = { tMap: map(), tAdd: map(), uTexel: texel() }
    this.uOut = {
      ...this.depth,
      tMap: map(),
      tBlur: map(),
      tBloom: map(),
      uTexel: texel(),
      uHalf: texel(),
      uLens: texel(),
      uHaze: { value: this.haze },
      uSpan: { value: 400 },
      uStart: { value: 0 },
      uExposure: { value: 1 },
      uBloom: { value: 0.1 },
      uShade: { value: 0 },
    }
    this.mHalf = pass(
      `${DEPTH} uniform sampler2D tMap;
      void main(){ vec3 c = texture2D(tMap, vUv).rgb; gl_FragColor = vec4(c * min(1., 1.7 / max(max(c.r, max(c.g, c.b)), 1e-4)), cocAt(depthAt(vUv))); }`,
      this.uHalf,
    )
    this.mGather = pass(
      `uniform sampler2D tMap; uniform vec2 uTexel;
      void main(){
        vec4 c = texture2D(tMap, vUv);
        if (c.a < .35) { gl_FragColor = c; return; }
        vec3 sum = c.rgb; float w = 1.;
        for (int i = 1; i < 26; i++) {
          float r = sqrt(float(i) / 26.) * c.a, a = float(i) * 2.39996;
          vec4 s = texture2D(tMap, vUv + vec2(cos(a), sin(a)) * r * uTexel);
          // Something sharp never spills into the blur next to it.
          float k = smoothstep(r - 1., r, s.a + .5);
          sum += s.rgb * k; w += k;
        }
        gl_FragColor = vec4(sum / w, c.a);
      }`,
      this.uGather,
    )
    this.mDown = pass(
      `uniform sampler2D tMap; uniform vec2 uTexel; uniform float uCut;
      vec3 take(vec2 o){ vec3 c = texture2D(tMap, vUv + o * uTexel).rgb; float l = max(c.r, max(c.g, c.b)); return c * max(0., l - uCut) / max(l, 1e-4); }
      void main(){ gl_FragColor = vec4((take(vec2(-.5)) + take(vec2(.5, -.5)) + take(vec2(-.5, .5)) + take(vec2(.5))) * .25, 1.); }`,
      this.uDown,
    )
    this.mUp = pass(
      `uniform sampler2D tMap, tAdd; uniform vec2 uTexel;
      void main(){
        vec3 c = texture2D(tMap, vUv).rgb * 4.;
        for (int i = 0; i < 4; i++) { float s = i < 2 ? 1. : -1.; vec2 a = i % 2 == 0 ? vec2(s, 0.) : vec2(0., s), b = vec2(s, i % 2 == 0 ? 1. : -1.); c += texture2D(tMap, vUv + a * uTexel).rgb * 2. + texture2D(tMap, vUv + b * uTexel).rgb; }
        gl_FragColor = vec4(c / 16. * .85 + texture2D(tAdd, vUv).rgb, 1.);
      }`,
      this.uUp,
    )
    this.mOut = pass(
      `${DEPTH} uniform sampler2D tMap, tBlur, tBloom; uniform vec2 uTexel, uHalf, uLens; uniform vec3 uHaze; uniform float uSpan, uStart, uExposure, uBloom, uShade;
      // Bright things roll off, colors stay themselves: part of the curve works on brightness, part on each channel.
      vec3 curve(vec3 x){ return (x * (2.3 * x + .06)) / (x * (2.18 * x + .74) + .16); }
      vec3 tone(vec3 c){ float l = max(dot(c, vec3(.2126, .7152, .0722)), 1e-5); return clamp(mix(c * (curve(vec3(l)).r / l), curve(c), .72), 0., 1.); }
      float luma(vec3 c){ float l = dot(c, vec3(.3, .6, .1)); return sqrt(l / (1. + l)); }
      vec3 tap(vec2 o){ return texture2D(tMap, vUv + o * uTexel).rgb; }
      void main(){
        // Edges: look at the four corners, and where there is a step, mix along it.
        vec3 c = tap(vec2(0.)), nw = tap(vec2(-.5, .5)), ne = tap(vec2(.5, .5)), sw = tap(vec2(-.5, -.5)), se = tap(vec2(.5, -.5));
        float m = luma(c), a = luma(nw), b = luma(ne), d = luma(sw), e = luma(se);
        float lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
        if (hi - lo > max(.035, hi * .11)) {
          vec2 dir = vec2(-((a + b) - (d + e)), (a + d) - (b + e));
          dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * .03, .008)), -7., 7.);
          vec3 near = .5 * (tap(dir * (1. / 3. - .5)) + tap(dir * (2. / 3. - .5)));
          vec3 wide = near * .5 + .25 * (tap(dir * -.5) + tap(dir * .5));
          float l = luma(wide);
          c = l < lo || l > hi ? near : wide;
        } else {
          // Everywhere else a touch crisper.
          vec3 mean = (nw + ne + sw + se) * .25;
          c = max(vec3(0.), c + (c - mean) * .4);
        }
        float z = depthAt(vUv), coc = cocAt(z);
        if (coc > .3) {
          vec2 g = vUv / uHalf - .5, f = fract(g), o = (floor(g) + .5) * uHalf;
          vec3 sum = vec3(0.); float w = 1e-4;
          for (int i = 0; i < 4; i++) { vec2 q = vec2(i & 1, i >> 1); vec4 s = texture2D(tBlur, o + q * uHalf); float k = abs(1. - q.x - f.x) * abs(1. - q.y - f.y) * (smoothstep(.0, 1., s.a / coc) + 1e-3); sum += s.rgb * k; w += k; }
          c = mix(c, sum / w, smoothstep(.3, 1.1, coc));
        }
        if (z < uRange.y * .5) c = mix(c, uHaze, (1. - exp(-pow(max(0., length(vec3((vUv * 2. - 1.) * uLens, 1.)) * z - uStart) / uSpan, 1.4))) * .2);
        c = tone((c + texture2D(tBloom, vUv).rgb * uBloom) * uExposure);
        // Print: a touch of contrast and color, and a little darker in the corners.
        c = clamp(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.03), 0., 1.);
        c = mix(c, c * c * (3. - 2. * c), .06);
        vec2 v = (vUv - .5) * vec2(1.05, .95);
        c *= 1. - .2 * smoothstep(.22, .72, dot(v, v) * 1.6);
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c = mix(c, vec3(.043, .063, .188), uShade * (vUv.y > .4 ? mix(.5, .25, (vUv.y - .4) / .6) : mix(.8, .5, vUv.y / .4)));
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
      this.uOut,
    )
  }

  size(w: number, h: number) {
    w = Math.round(w)
    h = Math.round(h)
    if (w === this.w && h === this.h) {
      return
    }
    this.w = w
    this.h = h
    const [a, b] = [Math.ceil(w / 2), Math.ceil(h / 2)]
    this.main.setSize(w, h)
    for (const t of [this.half, this.blur]) {
      t.setSize(a, b)
    }
    this.down.forEach((t, i) => t.setSize(Math.max(2, a >> (i + 1)), Math.max(2, b >> (i + 1))))
    this.up.forEach((t, i) => t.setSize(this.down[i]!.width, this.down[i]!.height))
  }
  /** Hands every shader to the graphics chip, a few at a time, and waits without holding anything up. */
  async warm(scene: Scene, camera: PerspectiveCamera, pause: () => Promise<void>) {
    const { gl } = this
    const plate = new PlaneGeometry().deleteAttribute('normal')
    const depths: Array<Material> = []
    const done = new Set<unknown>()
    const make = async (x: Object3D, m: unknown, to: WebGLRenderTarget | null, lights: Scene) => {
      if (done.has(m)) {
        return
      }
      done.add(m)
      gl.setRenderTarget(to)
      gl.compile(x, camera, lights)
      gl.setRenderTarget(null)
      await pause()
    }
    const bare = new Scene()
    for (const m of [this.mHalf, this.mGather, this.mDown, this.mUp, this.mOut]) {
      await make(new Mesh(plate, m), m, m === this.mOut ? null : this.main, bare)
    }
    const all: Array<Drawn> = []
    scene.traverse((x) => {
      if (isDrawn(x)) {
        all.push(x)
      }
    })
    for (const x of all) {
      await make(x, x.material, this.main, scene)
      const custom = customOf(x)
      const { material } = x
      // A list of materials has no one side or map to copy.
      if (!x.castShadow || done.has(custom ?? x.geometry) || Array.isArray(material)) {
        continue
      }
      // The same thing as its shadow sees it.
      done.add(x.geometry)
      const { side, shadowSide, alphaTest } = material
      const map = 'map' in material && isTexture(material.map) ? material.map : null
      const m: Material = custom ?? new MeshDepthMaterial({ map, alphaTest })
      m.side = shadowSide ?? (side === FrontSide ? BackSide : side === BackSide ? FrontSide : side)
      if (!custom) {
        depths.push(m)
      }
      x.material = m
      await make(x, m, this.main, scene)
      x.material = material
    }
    await linked(gl)
    for (const p of known(gl)) {
      p.getUniforms()
      await pause()
    }
    plate.dispose()
    return () => {
      for (const m of depths) {
        m.dispose()
      }
    }
  }
  private draw(m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m
    this.gl.setRenderTarget(to)
    this.quad.render(this.gl)
  }

  /** Draws without any of the rest. */
  plain(scene: Scene, camera: PerspectiveCamera) {
    this.gl.setRenderTarget(this.main)
    this.gl.clear()
    this.gl.render(scene, camera)
  }
  render(scene: Scene, camera: PerspectiveCamera, dt: number) {
    const { was, dir } = this
    this.plain(scene, camera)

    // A camera in a hurry, far away or straight above has no use for a soft background.
    camera.getWorldDirection(dir)
    const focus = Math.max(camera.near * 2, was.d.subVectors(this.focus, camera.position).dot(dir))
    if (was.on && dt > 0) {
      const v = was.p.distanceTo(camera.position) / focus / dt
      this.rush += (Math.min(3, v) - this.rush) * (1 - Math.exp(-dt * (v > this.rush ? 12 : 3)))
    }
    was.p.copy(camera.position)
    was.on = true
    this.amount +=
      ((1 - ease(0.7, 2, this.rush)) * (1 - ease(100, 175, focus)) * (1 - ease(0.86, 0.975, -dir.z)) - this.amount) *
      (1 - Math.exp(-dt * 6))
    const soft = this.amount > LEAST
    this.depth.uRange.value.set(camera.near, camera.far)
    this.depth.uFocus.value = focus
    this.depth.uCap.value = soft ? (this.h / 2) * 0.0052 * this.amount : 0

    const { width, height } = this.half
    this.uHalf.tMap.value = this.main.texture
    this.draw(this.mHalf, this.half)
    if (soft) {
      this.uGather.tMap.value = this.half.texture
      this.uGather.uTexel.value.set(1 / width, 1 / height)
      this.draw(this.mGather, this.blur)
    }
    let from = this.half
    this.down.forEach((to, i) => {
      const u = this.uDown
      u.tMap.value = from.texture
      u.uTexel.value.set(1 / from.width, 1 / from.height)
      u.uCut.value = i !== 0 ? 0 : 0.75
      this.draw(this.mDown, to)
      from = to
    })
    for (let i = this.up.length - 1; i >= 0; i--) {
      const u = this.uUp
      u.tMap.value = from.texture
      u.uTexel.value.set(1 / from.width, 1 / from.height)
      u.tAdd.value = this.down[i]!.texture
      this.draw(this.mUp, this.up[i]!)
      from = this.up[i]!
    }
    const lens = Math.tan((camera.fov * Math.PI) / 360)
    const u = this.uOut
    u.tMap.value = this.main.texture
    u.tBlur.value = this.blur.texture
    u.tBloom.value = from.texture
    u.uTexel.value.set(1 / this.w, 1 / this.h)
    u.uHalf.value.set(1 / width, 1 / height)
    u.uLens.value.set((lens * this.w) / this.h, lens)
    u.uSpan.value = this.hazeSpan
    u.uStart.value = this.hazeStart
    u.uExposure.value = this.exposure
    u.uShade.value = this.shade
    u.uBloom.value = 0.05 + 0.17 * this.night
    this.draw(this.mOut, null)
  }

  dispose() {
    this.main.depthTexture?.dispose()
    for (const t of [this.main, this.half, this.blur, ...this.down, ...this.up]) {
      t.dispose()
    }
    for (const m of [this.mHalf, this.mGather, this.mDown, this.mUp, this.mOut]) {
      m.dispose()
    }
    this.quad.dispose()
  }
}
