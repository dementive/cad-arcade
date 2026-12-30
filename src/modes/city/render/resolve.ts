/*
 * The picture as sharp as the screen, out of many that are not. Every frame is drawn a fraction of a pixel further along; what came before is carried to where it
 * is now, and the new one is laid into it. Edges get their steps from all of them, and nothing is blurred to hide any.
 */
import {
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  type Material,
  Matrix4,
  NearestFilter,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  RGBAFormat,
  type IUniform,
  type ShaderMaterial,
  SrcAlphaFactor,
  type Texture,
  UnsignedByteType,
  type TextureDataType,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
  ZeroFactor,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { Pass } from '../sky/pass'
/** How often the shifts start again. */
const TURNS = 32
const halton = (i: number, b: number) => {
  let [f, r] = [1, 0]
  for (; i > 0; i = Math.floor(i / b)) {
    f /= b
    r += f * (i % b)
  }
  return r
}
const SHIFTS = Array.from({ length: TURNS }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5])

/** For what is gone the next frame, like rain: shows it as it is now, and does not wait for more pictures of it. Instead of ordinary see-through blending. */
export const quick = <M extends Material>(m: M) =>
  Object.assign(m, {
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  })

/** For what only adds light. Unlike three's `AdditiveBlending` it leaves the picture's alpha alone: over the sky that says what stands before the clouds, and anything else that touches it cuts a hole in them. */
export const shine = <M extends Material>(m: M) =>
  Object.assign(m, {
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
  })

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const pass = <U extends Record<string, IUniform>>(fragmentShader: string, uniforms: U) =>
  new Pass({
    vertexShader: fragmentShader.includes('vUv') ? VERT : 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 vUv;\n${fragmentShader}`,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  })

/** For the pass that makes the picture: where each of its pixels was a frame ago, in parts of the picture. Goes into its second target. */
export const MOVE_PARS = /* glsl */ `
layout(location = 1) out highp vec4 oMove; uniform mat4 uBack, uWas; uniform vec4 uPin; uniform vec3 uWent; uniform vec2 uShift;
`
export const MOVE = /* glsl */ `
{
  // The nearest thing round here counts: its edge moves with it.
  ivec2 i = ivec2(gl_FragCoord.xy), most = textureSize(tDepth, 0) - 1; float near = texelFetch(tDepth, i, 0).r;
  near = min(near, min(min(texelFetch(tDepth, max(i - 1, ivec2(0)), 0).r, texelFetch(tDepth, min(i + 1, most), 0).r), min(texelFetch(tDepth, clamp(i + ivec2(1, -1), ivec2(0), most), 0).r, texelFetch(tDepth, clamp(i + ivec2(-1, 1), ivec2(0), most), 0).r)));
  vec2 to = (gl_FragCoord.xy - uShift) * uTexel; vec4 h = uBack * vec4(to * 2. - 1., near * 2. - 1., 1.); vec3 place = h.xyz / h.w; vec4 b = uWas * vec4(place, 1.);
  oMove.xy = b.xy / b.w * .5 + .5 - to; oMove.zw = oMove.xy;
  // What you follow took the camera along.
  if (uPin.w > 0. && distance(place, uPin.xyz) < uPin.w) { b = uWas * vec4(place - uWent, 1.); oMove.zw = b.xy / b.w * .5 + .5 - to; }
}
`

export class Resolve {
  /** The picture of this frame, finished but for this: `a` is how much of it is gone the next frame. And how it moved. */
  readonly now = new WebGLRenderTarget(4, 4, {
    count: 2,
    type: UnsignedByteType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    generateMipmaps: false,
  })
  // Ten bits a colour, two for how long it has been there: half the memory to move, and a little noise makes up for the steps.
  private readonly kept = [0, 1].map(
    () =>
      new WebGLRenderTarget(4, 4, {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three types the data type as a number, but its WebGL layer also takes the name of the GL constant, which the number for this one is missing
        type: 'UNSIGNED_INT_2_10_10_10_REV' as unknown as TextureDataType,
        format: RGBAFormat,
        internalFormat: 'RGB10_A2',
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      }),
  )
  private readonly quad = new FullScreenQuad()
  private n = 0
  private fresh = true
  private readonly view = new Matrix4()
  private readonly was = new Matrix4()
  private readonly plain = new Matrix4()
  private readonly pinWas = new Vector3()
  private pinned = false
  private readonly shift = new Vector2()
  /** For MOVE. */
  readonly out = {
    uBack: { value: new Matrix4() },
    uWas: { value: new Matrix4() },
    uShift: { value: this.shift },
    /** What you follow: where it is, how big it is, and how far it went since the last frame. */
    uPin: { value: new Vector4() },
    uWent: { value: new Vector3() },
  }
  private readonly u = {
    tNow: { value: null as Texture | null },
    tMove: { value: null as Texture | null },
    tWas: { value: null as Texture | null },
    uIn: { value: new Vector2() },
    uOut: { value: new Vector2() },
    uShift: { value: this.shift },
    uFresh: { value: 1 },
    uTurn: { value: 0 },
  }
  private readonly mLay = pass(
    /* glsl */ `
    uniform sampler2D tNow, tWas; uniform highp sampler2D tMove; uniform vec2 uIn, uOut, uShift; uniform float uFresh, uTurn;
    vec3 ycc(vec3 c){ return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
    vec3 rgb(vec3 c){ float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
    // Catmull-Rom in five looks: carried along a hundred times, a picture must not get softer.
    vec4 carried(vec2 uv){
      vec2 p = uv * uOut, m = floor(p - .5) + .5, f = p - m, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2;
      vec2 a = (m - 1.) / uOut, b = (m + w2 / w) / uOut, c = (m + 2.) / uOut; vec4 mid = texture2D(tWas, b); float q = w.x * w.y, k = q; vec3 s = mid.rgb * q;
      q = w.x * w0.y; s += texture2D(tWas, vec2(b.x, a.y)).rgb * q; k += q; q = w0.x * w.y; s += texture2D(tWas, vec2(a.x, b.y)).rgb * q; k += q;
      q = w3.x * w.y; s += texture2D(tWas, vec2(c.x, b.y)).rgb * q; k += q; q = w.x * w3.y; s += texture2D(tWas, vec2(b.x, c.y)).rgb * q; k += q;
      return vec4(ycc(s / k), mid.a);
    }
    void main(){
      vec2 at = vUv * uIn + uShift; ivec2 i = ivec2(floor(at)), most = ivec2(uIn) - 1; vec2 f = at - vec2(i) - .5; float r = uOut.x / uIn.x; r *= r * 2.3;
      i = clamp(i, ivec2(0), most);
      // This one, the four beside it, and the one across the nearest corner.
      ivec2 s = ivec2(f.x < 0. ? -1 : 1, f.y < 0. ? -1 : 1);
      vec4 t0 = texelFetch(tNow, i, 0), t1 = texelFetch(tNow, clamp(i + ivec2(1, 0), ivec2(0), most), 0), t2 = texelFetch(tNow, clamp(i - ivec2(1, 0), ivec2(0), most), 0), t3 = texelFetch(tNow, clamp(i + ivec2(0, 1), ivec2(0), most), 0), t4 = texelFetch(tNow, clamp(i - ivec2(0, 1), ivec2(0), most), 0), t5 = texelFetch(tNow, clamp(i + s, ivec2(0), most), 0);
      vec3 c0 = ycc(t0.rgb), c1 = ycc(t1.rgb), c2 = ycc(t2.rgb), c3 = ycc(t3.rgb), c4 = ycc(t4.rgb), c5 = ycc(t5.rgb);
      float e0 = dot(f, f), e1 = e0 + 1. - 2. * f.x, e2 = e0 + 1. + 2. * f.x, e3 = e0 + 1. - 2. * f.y, e4 = e0 + 1. + 2. * f.y, e5 = e0 + 2. - 2. * (abs(f.x) + abs(f.y));
      vec4 k = exp(-r * vec4(e0, e1, e2, e3)), l = exp(-1.9 * vec4(e0, e1, e2, e3)); vec2 k2 = exp(-r * vec2(e4, e5)), l2 = exp(-1.9 * vec2(e4, e5));
      float w = dot(k, vec4(1.)) + k2.x + k2.y; vec3 sharp = (c0 * k.x + c1 * k.y + c2 * k.z + c3 * k.w + c4 * k2.x + c5 * k2.y) / max(w, 1e-5), soft = (c0 * l.x + c1 * l.y + c2 * l.z + c3 * l.w + c4 * l2.x + c5 * l2.y) / (dot(l, vec4(1.)) + l2.x + l2.y);
      vec3 now = mix(soft, sharp, smoothstep(0., .08, w)); float sure = max(k.x, .02);
      vec3 mean = (c0 + c1 + c2 + c3 + c4 + c5) / 6., dev = sqrt(max((c0 * c0 + c1 * c1 + c2 * c2 + c3 * c3 + c4 * c4 + c5 * c5) / 6. - mean * mean, 0.)), lo = min(min(min(c0, c1), min(c2, c3)), min(c4, c5)), hi = max(max(max(c0, c1), max(c2, c3)), max(c4, c5));
      vec4 go = texelFetch(tMove, i, 0); vec2 px = go.xy * uOut; float far = dot(px, px), still = 1. - smoothstep(.0025, .36, far);
      vec4 old; vec2 from = vUv + go.xy; if (far < 1e-4) { old = texelFetch(tWas, ivec2(gl_FragCoord.xy), 0); old.rgb = ycc(old.rgb); } else old = carried(from);
      vec3 room = dev + .004;
      if (go.x != go.z || go.y != go.w) { vec4 o = carried(vUv + go.zw); vec3 p = (o.rgb - mean) / room, q = (old.rgb - mean) / room; if (dot(p, p) < dot(q, q)) { old = o; from = vUv + go.zw; } }
      float n = uFresh > .5 || from != clamp(from, 0., 1.) ? 0. : old.a * 9.;
      // What was there before must be something that could be there now.
      vec3 give = room * mix(1.25, 1.8, still), fit = clamp(old.rgb, max(mean - give, lo - .002), min(mean + give, hi + .002)), off = abs(old.rgb - fit);
      n *= 1. - .75 * smoothstep(.01, .12, max(off.x, max(off.y, off.z) * 1.4)); n = min(n, mix(5., 9., still));
      float a = n > .001 ? sure / (n + sure) : 1.; float gone = clamp(max(max(max(t0.a, t5.a), max(t1.a, t2.a)), max(t3.a, t4.a)) * 3., 0., .9); a = max(a, gone); now = mix(now, soft, gone);
      vec3 c = rgb(mix(fit, n > .001 ? now : soft, a));
      // A little noise, another each time, so that small steps are not lost.
      float z = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTurn * 5.588238, vec2(.06711056, .00583715))));
      gl_FragColor = vec4(c + (z - .5) / 1023., (floor((n + sure) / 3. + z)) / 3.);
    }`,
    this.u,
  )
  private readonly mShow = pass(
    /* glsl */ `
    uniform sampler2D tMap; uniform float uCrisp;
    void main(){
      ivec2 i = ivec2(gl_FragCoord.xy), most = textureSize(tMap, 0) - 1; vec3 c = texelFetch(tMap, i, 0).rgb;
      vec3 a = texelFetch(tMap, min(i + ivec2(1, 0), most), 0).rgb, b = texelFetch(tMap, max(i - ivec2(1, 0), ivec2(0)), 0).rgb, d = texelFetch(tMap, min(i + ivec2(0, 1), most), 0).rgb, e = texelFetch(tMap, max(i - ivec2(0, 1), ivec2(0)), 0).rgb;
      c = clamp(c + (c - (a + b + d + e) * .25) * uCrisp, min(c, min(min(a, b), min(d, e))), max(c, max(max(a, b), max(d, e))));
      gl_FragColor = vec4(c, 1.);
    }`,
    { tMap: { value: null as Texture | null }, uCrisp: { value: 0.5 } },
  )
  constructor() {
    const t = this.now.textures[1]!
    t.type = HalfFloatType
  }
  get materials(): Array<ShaderMaterial> {
    return [this.mLay, this.mShow]
  }
  /** Which of the shifts it is: what is drawn as dots takes other dots each time, and all of them together are smooth. */
  get turn() {
    return this.n
  }

  /** `w`, `h`: what is drawn, `W`, `H`: what is shown. */
  size(w: number, h: number, W: number, H: number) {
    this.now.setSize(w, h)
    if (this.kept[0]!.width !== W || this.kept[0]!.height !== H) {
      for (const t of this.kept) {
        t.setSize(W, H)
      }
      this.fresh = true
    }
  }
  /** Moves the picture by a part of a pixel. Put it back with `straight`. */
  nudge(camera: PerspectiveCamera) {
    this.n = (this.n + 1) % TURNS
    this.plain.copy(camera.projectionMatrix)
    const { width: w, height: h } = this.now
    this.shift.set(SHIFTS[this.n]![0]!, SHIFTS[this.n]![1]!)
    const e = camera.projectionMatrix.elements
    e[8] -= (2 * this.shift.x) / w
    e[9] -= (2 * this.shift.y) / h
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  straight(camera: PerspectiveCamera) {
    camera.projectionMatrix.copy(this.plain)
    camera.projectionMatrixInverse.copy(this.plain).invert()
  }
  /** Before the picture is made: where everything was. `pin`: what the camera goes along with, `reach` how big it is. */
  aim(camera: PerspectiveCamera, pin: Vector3 | null, reach: number) {
    const { out } = this
    this.view.multiplyMatrices(this.plain, camera.matrixWorldInverse)
    out.uBack.value.copy(this.view).invert()
    out.uWas.value.copy(this.fresh ? this.view : this.was)
    out.uPin.value.w = 0
    if (pin) {
      const went = out.uWent.value.copy(pin).sub(this.pinWas)
      if (this.pinned && went.length() < reach * 2) {
        out.uPin.value.set(pin.x, pin.y, pin.z, reach)
      }
      this.pinWas.copy(pin)
    }
    this.pinned = !!pin
    this.was.copy(this.view)
  }
  /** Lays `now` into all that came before and shows it. */
  show(gl: WebGLRenderer) {
    const { u, kept, now } = this
    u.uFresh.value = +this.fresh
    u.uIn.value.set(now.width, now.height)
    u.uOut.value.set(kept[0]!.width, kept[0]!.height)
    u.uTurn.value = this.n
    u.tNow.value = now.textures[0]!
    u.tMove.value = now.textures[1]!
    u.tWas.value = kept[0]!.texture
    this.draw(gl, this.mLay, kept[1]!)
    this.mShow.uniforms.tMap.value = kept[1]!.texture
    this.draw(gl, this.mShow, null)
    kept.reverse()
    this.fresh = false
  }
  private draw(gl: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m
    gl.setRenderTarget(to)
    this.quad.render(gl)
  }
  dispose() {
    for (const q of [this.now, ...this.kept, this.mLay, this.mShow, this.quad]) {
      q.dispose()
    }
  }
}
