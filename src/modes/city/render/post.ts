/*
 * The whole picture after the scene is drawn: corner shade, focus blur, haze, a little bloom, tone.
 * One class instead of a stack of effects, because the blur has to know about depth, focus and speed at once.
 */
import {
  Color,
  DepthTexture,
  HalfFloatType,
  RGBFormat,
  UnsignedInt101111Type,
  FloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  type IUniform,
  type PerspectiveCamera,
  RedFormat,
  RGFormat,
  type Scene,
  type ShaderMaterial,
  type Texture,
  UnsignedIntType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Steps } from '../plan/pace'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { AIR_IN, AIR_OUT, AIR_PARS, type Volume } from '../sky/volume'
import { MOVE, MOVE_PARS, Resolve } from './resolve'
import { Pass } from '../sky/pass'
export type Focus = 'off' | 'soft' | 'mini'

/** The numbers that make the picture: change the look here. */
const LOOK = {
  /** Into the film: how much light, and then its contrast (power) and color. The film itself is AgX. */
  film: { light: 2.05, power: 1.45, sat: 1.24 },
  /** The eye gets used to dark and bright places: how bright a picture should be on average (day, night), how much of the difference it makes up, and between what limits. */
  eye: { day: 0.105, night: 0.027, pull: 0.62, least: 0.8, most: 2.6, mostNight: 1.18 },
  /** Shadows lean to the color of the sky, by day and at night. */
  shadows: { day: 0.1, night: 0 },
  /** The air between here and the far end of town, and the sunlight that hangs in it when one looks towards the sun. */
  haze: 0.42,
  sunlit: { street: 0.42, whole: 0.2 },
  /** Glow round really bright things only: by day, what the night adds, and from what brightness. */
  bloom: { day: 0.05, night: 0.17, from: 0.9 },
  /** How much the corners of the picture darken. */
  vignette: 0.2,
}
/** A number as GLSL wants it, with a point. */
const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`)

const AHEAD = new Vector3(1, 1, -1)
const PARS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform vec2 uRange;
// One pixel that is no number would be a black square once the glow has spread it.
vec3 real(vec3 c){ return c.r + c.g + c.b < 1e5 ? c : vec3(0.); }
float depthAt(vec2 uv){ float d = texture2D(tDepth, uv).r; return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x)); }
`
const pass = <U extends Record<string, IUniform>>(fragmentShader: string, uniforms: U) =>
  new Pass({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: PARS + fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  })

/** Blur of a pixel, in half-size pixels, from how its depth compares with the focus. In front it is kept small. */
const COC = /* glsl */ `
uniform float uFocus, uCap, uAmount; uniform vec2 uFar, uNear; uniform float uFront;
float cocAt(float z){
  float r = z / uFocus;
  float c = r > 1. ? smoothstep(uFar.x, uFar.y, r) * (z > uRange.y * .5 ? .6 : 1.) : -smoothstep(uNear.x, uNear.y, 1. / r) * uFront;
  return c * uCap * uAmount;
}
`

export class Look {
  /** Whatever has to be drawn before the picture itself, which is `w` by `h`. */
  before?: (camera: PerspectiveCamera, w: number, h: number) => void
  private readonly quad = new FullScreenQuad()
  private readonly main: WebGLRenderTarget
  private readonly half: WebGLRenderTarget
  private readonly ao: WebGLRenderTarget
  private readonly ao2: WebGLRenderTarget
  private readonly far2: WebGLRenderTarget
  private readonly blur: WebGLRenderTarget
  private readonly mips: Array<WebGLRenderTarget> = []
  private readonly probe: WebGLRenderTarget
  private readonly resolve?: Resolve
  private w = 0
  private h = 0
  private readonly range = { value: new Vector2(1, 100) }
  private readonly depth: { value: Texture | null } = { value: null }
  private readonly coc = {
    uFocus: { value: 50 },
    uCap: { value: 4 },
    uAmount: { value: 0 },
    uFar: { value: new Vector2(1.5, 4) },
    uNear: { value: new Vector2(2, 5) },
    uFront: { value: 0.3 },
  }
  private readonly mAo
  private readonly mAoBlur
  private readonly mFar
  private readonly mPre
  private readonly mGather
  private readonly mDown
  private readonly mUp
  private readonly mOut
  private readonly mProbe
  private readonly mEye
  /** Where the lens is set, in millimetres, and where it is going. */
  focus = 0
  private want = 0
  /** How far behind and in front of it the rest of the subject reaches, as a ratio. */
  private deep = 1
  private front = 1
  private wantDeep = 1
  private wantFront = 1
  private readonly seen: Array<number> = []
  private reading = false
  private wait = 0
  private amount = 0
  private readonly last = { p: new Vector3(), d: new Vector3(), ready: false }
  private rush = 0
  haze = new Color()
  /** Light of the sun, the tint of the open sky, and where the sun stands. */
  sun = new Vector3()
  skyTone = new Vector3(1, 1, 1)
  toSun = new Vector3(0, 0, 1)
  light(sun: Color, power: number, sky: Color, to: Vector3) {
    this.sun.set(sun.r, sun.g, sun.b).multiplyScalar(power / 3)
    this.skyTone
      .set(sky.r, sky.g, sky.b)
      .divideScalar(Math.max(sky.r * 0.2126 + sky.g * 0.7152 + sky.b * 0.0722, 1e-3))
      .clampScalar(0.4, 1.8)
    this.toSun.copy(to).normalize()
  }
  /** Set these each frame. */
  mode: Focus = 'soft'
  pin: Vector3 | null = null
  /** How far off the point is that the camera turns about. */
  fallback = 60
  night = 0
  /** Fireworks and the like in the picture. */
  dazzled = false
  hazeSpan = 400
  hazeStart = 0
  exposure = 1
  /** 0 in the streets, 1 when the whole part is in view: no haze over it, more contrast and colour. */
  far = 0
  /** Gets what was just drawn and how far off everything in it is, every other pixel of it: for the water to mirror. */
  after?: (gl: WebGLRenderer, seen: WebGLRenderTarget, far: WebGLRenderTarget, camera: PerspectiveCamera) => void
  /** `air`: clouds, fog and whatever else is soft. The gallery has none. */
  /** `sharp`: shows it as sharp as the screen is, whatever size it is drawn at. Give `size` both. */
  readonly gl: WebGLRenderer
  readonly air: Volume | undefined
  constructor(gl: WebGLRenderer, air?: Volume, sharp = false) {
    this.gl = gl
    this.air = air
    if (sharp) {
      this.resolve = new Resolve()
    }
    const rt = (
      type: typeof HalfFloatType | typeof FloatType = HalfFloatType,
      format?: typeof RedFormat | typeof RGFormat,
      filter: typeof LinearFilter | typeof NearestFilter = LinearFilter,
    ) =>
      new WebGLRenderTarget(4, 4, {
        type,
        ...(format === undefined ? {} : { format }),
        minFilter: filter,
        magFilter: filter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    // The glow needs no fine steps: half the memory to move about.
    const small = () =>
      new WebGLRenderTarget(4, 4, {
        type: UnsignedInt101111Type,
        format: RGBFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
    this.main = new WebGLRenderTarget(4, 4, {
      ...(sharp ? { type: HalfFloatType } : { type: UnsignedInt101111Type, format: RGBFormat }),
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      samples: 2,
      depthTexture: new DepthTexture(4, 4, UnsignedIntType),
      generateMipmaps: false,
    })
    this.half = rt()
    this.blur = rt()
    this.ao = rt(HalfFloatType, RGFormat)
    this.far2 = rt(FloatType, RedFormat, NearestFilter)
    this.ao2 = rt(HalfFloatType, RGFormat)
    this.probe = rt(FloatType, undefined, NearestFilter)
    this.probe.setSize(16, 12)
    for (let i = 0; i < 4; i++) {
      this.mips.push(small())
    }
    this.mEye = pass(
      `
      uniform sampler2D tMap, tOld; uniform float uPace;
      void main(){
        float sum = 0., w = 0.;
        for (int y = 0; y < 7; y++) for (int x = 0; x < 11; x++) {
          vec2 q = (vec2(x, y) + .5) / vec2(11., 7.); vec2 d = q - .5; float k = 1.3 - dot(d, d) * 2.;
          sum += k * log(clamp(dot(real(texture2D(tMap, q).rgb), vec3(.2126, .7152, .0722)), .004, 3.)); w += k;
        }
        float now = sum / w, old = texture2D(tOld, vec2(.5)).r;
        gl_FragColor = vec4(old > -.01 || !(old > -9.) ? now : mix(old, now, uPace));
      }`,
      { tMap: { value: null as Texture | null }, tOld: { value: null as Texture | null }, uPace: { value: 0.045 } },
    )
    const { range: uRange, depth: tDepth } = this
    const base = { uRange, tDepth }
    const texel = () => ({ value: new Vector2() })

    this.mAo = pass(
      `
      uniform vec2 uTexel, uLens, uOne; uniform highp sampler2D tFar;
      // Half as many depths to look through, each at the place it was taken from: guessing that draws lines on flat ground.
      vec3 at(vec2 uv){ vec2 i = floor(uv / uTexel); float z = texture2D(tFar, (i + .5) * uTexel).r; return vec3(((i * 2. + .5) * uOne * 2. - 1.) * uLens * z, z); }
      void main(){
        vec3 p = at(vUv);
        if (p.z > uRange.y * .5) { gl_FragColor = vec4(1., p.z, 0., 1.); return; }
        vec3 l = p - at(vUv - vec2(uTexel.x, 0.)), r = at(vUv + vec2(uTexel.x, 0.)) - p, d = p - at(vUv - vec2(0., uTexel.y)), u = at(vUv + vec2(0., uTexel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        if (n.z > 0.) n = -n;
        // About a storey close up, a block from afar.
        float R = clamp(p.z * .045, .22, 5.);
        float px = clamp(R / (p.z * uLens.y * 2.) , .004, .09);
        vec2 g = floor(vUv / uTexel);
        float turn = fract(52.9829189 * fract(dot(mod(g, 4.) + 7., vec2(.06711056, .00583715)))) * 6.2832;
        float sum = 0.;
        const int N = 9;
        for (int i = 0; i < N; i++) {
          float t = (float(i) + .6) / float(N);
          float a = turn + float(i) * 2.39996;
          vec2 o = vec2(cos(a) * uTexel.x / uTexel.y, sin(a)) * t * px;
          vec3 v = at(vUv + o) - p;
          float m = dot(v, v);
          sum += max(0., dot(v, n) / sqrt(m + 1e-6) - .12) * smoothstep(R * R * 1.8, R * R * .15, m);
        }
        gl_FragColor = vec4(clamp(1. - sum / float(N) * 2.1, 0., 1.), p.z, 0., 1.);
      }`,
      {
        ...base,
        uTexel: texel(),
        uOne: texel(),
        uLens: { value: new Vector2() },
        tFar: { value: null as Texture | null },
      },
    )
    // Every other pixel's depth, in millimetres.
    this.mFar = pass(
      'void main(){ float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).r; gl_FragColor = vec4(uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x)), 0., 0., 1.); }',
      base,
    )
    this.mAoBlur = pass(
      `
      uniform sampler2D tMap; uniform vec2 uTexel;
      void main(){
        vec2 c = texture2D(tMap, vUv).rg; float sum = 0., w = 0.;
        // Four by four, read four at a time between their corners.
        for (int i = 0; i < 4; i++) {
          vec2 s = texture2D(tMap, vUv + (vec2(i & 1, i >> 1) * 2. - 1.5) * uTexel).rg;
          float k = max(0., 1. - abs(s.g - c.g) / (c.g * .012));
          sum += s.r * k; w += k;
        }
        gl_FragColor = vec4(w > .01 ? sum / w : c.r, c.g, 0., 1.);
      }`,
      { ...base, tMap: { value: null as Texture | null }, uTexel: texel() },
    )
    this.mPre = pass(
      `
      uniform sampler2D tMap; uniform float uMost; ${COC}
      void main(){
        vec3 c = real(texture2D(tMap, vUv).rgb);
        // A lit window is a window, not a searchlight: cut the peaks before they spread.
        float l = max(c.r, max(c.g, c.b));
        c *= min(1., uMost / max(l, 1e-4));
        gl_FragColor = vec4(c, cocAt(depthAt(vUv)));
      }`,
      { ...base, ...this.coc, tMap: { value: null as Texture | null }, uMost: { value: 2 } },
    )
    this.mGather = pass(
      `
      uniform sampler2D tMap; uniform vec2 uTexel; uniform int uTaps;
      void main(){
        vec4 c = texture2D(tMap, vUv);
        float mine = abs(c.a), z = depthAt(vUv);
        if (mine < .35) { gl_FragColor = c; return; }
        vec3 sum = c.rgb; float w = 1.;
        for (int i = 1; i < uTaps; i++) {
          float r = sqrt(float(i) / float(uTaps)) * mine, a = float(i) * 2.39996;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
          vec4 s = texture2D(tMap, uv);
          // Something sharp never spills into the blur next to it.
          float k = smoothstep(r - 1., r, abs(s.a) + .5);
          sum += s.rgb * k; w += k;
        }
        gl_FragColor = vec4(sum / w, c.a);
      }`,
      { ...base, tMap: { value: null as Texture | null }, uTexel: texel(), uTaps: { value: 14 } },
    )
    this.mDown = pass(
      `
      uniform sampler2D tMap; uniform vec2 uTexel; uniform float uCut, uMost;
      vec3 take(vec2 o){ vec3 c = real(texture2D(tMap, vUv + o * uTexel).rgb); if (uCut <= 0.) return c; c *= min(1., uMost / max(max(c.r, max(c.g, c.b)), 1e-4)); float l = max(c.r, max(c.g, c.b)); return c * max(0., l - uCut) / max(l, 1e-4) ; }
      void main(){ gl_FragColor = vec4((take(vec2(-1., -1.)) + take(vec2(1., -1.)) + take(vec2(-1., 1.)) + take(vec2(1., 1.))) * .25, 1.); }`,
      { ...base, tMap: { value: null as Texture | null }, uTexel: texel(), uCut: { value: 0 }, uMost: { value: 1.7 } },
    )
    this.mUp = pass(
      `
      uniform sampler2D tMap, tAdd; uniform vec2 uTexel;
      void main(){ vec3 c = texture2D(tMap, vUv).rgb * 4.;
        c += (texture2D(tMap, vUv + uTexel * vec2(1., 0.)).rgb + texture2D(tMap, vUv - uTexel * vec2(1., 0.)).rgb + texture2D(tMap, vUv + uTexel * vec2(0., 1.)).rgb + texture2D(tMap, vUv - uTexel * vec2(0., 1.)).rgb) * 2.;
        c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb + texture2D(tMap, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1., 1.)).rgb;
        gl_FragColor = vec4(c / 16. * .8 + texture2D(tAdd, vUv).rgb, 1.); }`,
      { ...base, tMap: { value: null as Texture | null }, tAdd: { value: null as Texture | null }, uTexel: texel() },
    )
    this.mProbe = pass(
      `
      uniform float uAspect;
      void main(){ vec2 q = vUv * 2. - 1.; vec2 uv = .5 + q * vec2(.36 / uAspect, .2); gl_FragColor = vec4(depthAt(uv), 0., 0., 1.); }`,
      { ...base, uAspect: { value: 1 } },
    )
    this.mOut = pass(
      `
      uniform sampler2D tMap, tAo, tBlur, tBloom; uniform vec2 uTexel, uHalf, uLens; uniform vec3 uHaze, uUp, uEyeAt; uniform float uSpan, uStart, uNight, uExposure, uBloom, uTime, uLow, uWhole, uCrisp; ${COC} ${air ? AIR_PARS : ''} ${sharp ? MOVE_PARS : ''}
      uniform vec3 uSun, uSkyTone, uSunSee; uniform sampler2D tEye;
      // AgX by Troy Sobotka, in the short form of Benjamin Wrensch: bright colors pale the way film does, and nothing clips.
      vec3 tone(vec3 c){
        c = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104) * c;
        vec3 x = clamp((log2(max(c, 1e-7)) + 12.47393) / 16.5, 0., 1.), x2 = x * x, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232;
        c = pow(max(c, 0.), vec3(${f(LOOK.film.power)})); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, ${f(LOOK.film.sat)});
        c = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116) * c;
        return pow(clamp(c, 0., 1.), vec3(2.2));
      }
      void main(){
        ${sharp ? MOVE : ''}
        ${air ? AIR_IN : ''}
        vec4 raw = texture2D(tMap, vUv); vec3 c = real(raw.rgb);
        float z = depthAt(vUv);
        bool sky = z > uRange.y * .5;
        float coc = uAmount > .001 ? abs(cocAt(z)) : 0.;
        // Crisp where it is in focus. What is made sharp later needs none.
        if (uCrisp > 0.) { vec3 a = texture2D(tMap, vUv + vec2(uTexel.x, 0.)).rgb, b = texture2D(tMap, vUv - vec2(uTexel.x, 0.)).rgb, d = texture2D(tMap, vUv + vec2(0., uTexel.y)).rgb, e = texture2D(tMap, vUv - vec2(0., uTexel.y)).rgb;
        vec3 mean = (a + b + d + e) * .25, lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
        c = clamp(c + (c - mean) * uCrisp, lo, hi); }
        if (!sky) {
          // Corner shade, read from the half-size picture without crossing edges.
          vec2 one = texture2D(tAo, vUv).rg;
          float sum = one.r, w = 1.;
          if (abs(one.g - z) > z * .004) {
          vec2 g = vUv / uHalf - .5, f = fract(g), o = (floor(g) + .5) * uHalf;
          sum = 0.; w = 1e-4;
          for (int i = 0; i < 4; i++) { vec2 q = vec2(i & 1, i >> 1); vec2 s = texture2D(tAo, o + q * uHalf).rg; float k = (abs(1. - q.x - f.x) * abs(1. - q.y - f.y) + .02) * (max(0., 1. - abs(s.g - z) / (z * .02)) + 1e-3); sum += s.r * k; w += k; }
          }
          float ao = sum / w;
          float l = dot(c, vec3(.3, .6, .1));
          // Lamps and lit windows are not shaded by corners.
          ao = mix(ao, 1., smoothstep(.9, 2.2, l) * .7);
          c *= mix(vec3(ao), vec3(1.), vec3(.10, .08, .12) * (1. - ao));
        }
        if (coc > .3) {
          vec2 g = vUv / uHalf - .5, f = fract(g), o = (floor(g) + .5) * uHalf;
          vec3 sum = vec3(0.); float w = 1e-4;
          for (int i = 0; i < 4; i++) { vec2 q = vec2(i & 1, i >> 1); vec4 s = texture2D(tBlur, o + q * uHalf); float k = abs(1. - q.x - f.x) * abs(1. - q.y - f.y) * (smoothstep(.0, 1., abs(s.a) / coc) + 1e-3); sum += s.rgb * k; w += k; }
          c = mix(c, sum / w, smoothstep(.3, 1.1, coc));
        }
        if (!sky) {
          // Haze, thicker low down.
          vec3 ray = vec3((vUv * 2. - 1.) * uLens, 1.);
          float far = length(ray) * z;
          float k = 1. - exp(-pow(max(0., far - uStart) / uSpan, 1.4));
          // Towards the sun the air itself is lit.
          float to = max(dot(ray / length(ray), uSunSee), 0.); vec3 lit = uHaze + uSun * (.22 * to * to + .5 * pow(to, 8.));
          c = mix(c, lit, k * mix(${f(LOOK.haze)}, ${f(LOOK.haze)} * .15, uWhole) + (1. - exp(-far / (uSpan * mix(1.2, 3., uWhole)))) * to * to * mix(${f(LOOK.sunlit.street)}, ${f(LOOK.sunlit.whole)}, uWhole) * min(1., dot(uSun, vec3(.4))));
        }
        ${air ? AIR_OUT : ''}
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c *= uExposure;
        float used = exp(texture2D(tEye, vec2(.5)).r);
        c *= clamp(pow(mix(${f(LOOK.eye.day)}, ${f(LOOK.eye.night)}, uNight) / used, ${f(LOOK.eye.pull)} * (1. - .75 * uWhole)), ${f(LOOK.eye.least)}, mix(${f(LOOK.eye.most)}, ${f(LOOK.eye.mostNight)}, uNight));
        c = tone(c * ${f(LOOK.film.light)});
        float l = dot(c, vec3(.2126, .7152, .0722));
        c *= mix(vec3(1.), uSkyTone, mix(${f(LOOK.shadows.day)}, ${f(LOOK.shadows.night)}, uNight) * (1. - smoothstep(0., .3, l)));
        vec2 v = (vUv - .5) * vec2(1.05, .95);
        c *= 1. - ${f(LOOK.vignette)} * smoothstep(.22, .72, dot(v, v) * 1.6);
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
        gl_FragColor = vec4(c, uCrisp > 0. ? 1. : 1. - raw.a);
      }`,
      {
        ...base,
        ...this.coc,
        ...air?.out,
        ...this.resolve?.out,
        uCrisp: { value: 0.35 },
        tMap: { value: null as Texture | null },
        tAo: { value: null as Texture | null },
        tBlur: { value: null as Texture | null },
        tBloom: { value: null as Texture | null },
        uTexel: texel(),
        uHalf: texel(),
        uLens: { value: new Vector2() },
        uHaze: { value: this.haze },
        uUp: { value: new Vector3() },
        uEyeAt: { value: new Vector3() },
        uSpan: { value: 400 },
        uStart: { value: 0 },
        uNight: { value: 0 },
        uSun: { value: new Vector3() },
        uSunSee: { value: new Vector3() },
        tEye: { value: null as Texture | null },
        uSkyTone: { value: new Vector3(1, 1, 1) },
        uExposure: { value: 1 },
        uBloom: { value: 0.1 },
        uTime: { value: 0 },
        uLow: { value: 0 },
        uWhole: { value: 0 },
      },
    )
  }

  /** Size of the drawn picture in real pixels; the canvas itself keeps its size, so a change never flashes. */
  size(w: number, h: number, W = w, H = h) {
    w = Math.round(w)
    h = Math.round(h)
    this.resolve?.size(w, h, Math.round(W), Math.round(H))
    if (w === this.w && h === this.h) {
      return
    }
    this.w = w
    this.h = h
    const [a, b] = [Math.ceil(w / 2), Math.ceil(h / 2)]
    this.main.setSize(w, h)
    for (const t of [this.half, this.blur, this.ao, this.ao2, this.far2]) {
      t.setSize(a, b)
    }
    this.mips.forEach((t, i) => t.setSize(Math.max(2, a >> (i + 1)), Math.max(2, b >> (i + 1))))
  }

  /** The frame's number, for `uTurn`. */
  get turn() {
    return this.resolve?.turn ?? 0
  }
  /** Where the scene is drawn first. */
  get first() {
    return this.main
  }
  private passes(): Array<ShaderMaterial> {
    return [
      this.mFar,
      this.mAo,
      this.mAoBlur,
      this.mPre,
      this.mGather,
      this.mDown,
      this.mUp,
      this.mProbe,
      this.mEye,
      this.mOut,
    ]
  }
  compile() {
    const mesh = new Mesh(new PlaneGeometry())
    const eye = new OrthographicCamera()
    for (const m of [...this.passes(), ...(this.resolve?.materials ?? [])]) {
      mesh.material = m
      this.gl.setRenderTarget(m === this.mOut ? null : this.half)
      this.gl.compile(mesh, eye)
    }
  }
  /** Every pass once, into next to nothing. */
  *warm(): Steps {
    for (const m of this.passes()) {
      this.draw(
        m,
        m === this.mOut
          ? (this.resolve?.now ?? null)
          : m === this.mFar
            ? this.far2
            : m === this.mAo || m === this.mAoBlur
              ? this.ao
              : m === this.mProbe
                ? this.probe
                : m === this.mEye
                  ? this.eyes[0]!
                  : m === this.mDown || m === this.mUp
                    ? this.mips[3]!
                    : this.half,
      )
      yield reached(this.gl)
    }
  }
  private readonly eyes = [0, 1].map(
    () =>
      new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
        generateMipmaps: false,
      }),
  )
  private draw(m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m
    this.gl.setRenderTarget(to)
    this.quad.render(this.gl)
  }

  /** Read what is under the middle of the picture, now and then, without waiting for it. */
  private look(aspect: number) {
    if (this.reading) {
      return
    }
    this.reading = true
    this.mProbe.uniforms.uAspect.value = aspect
    this.draw(this.mProbe, this.probe)
    const out = new Float32Array(16 * 12 * 4)
    this.gl.readRenderTargetPixelsAsync(this.probe, 0, 0, 16, 12, out).then(
      () => {
        this.reading = false
        // Everything in the middle third, the centre counting a little more, sorted by distance.
        const all: Array<[number, number]> = []
        let total = 0
        for (let i = 0; i < 192; i++) {
          const [x, y] = [((i % 16) - 7.5) / 8, (Math.floor(i / 16) - 5.5) / 6]
          const w = Math.exp(-(x * x + y * y) * 0.8)
          total += w
          if (out[i * 4]! > 0 && out[i * 4]! < this.range.value.y * 0.5) {
            all.push([out[i * 4]!, w])
          }
        }
        all.sort((a, b) => a[0] - b[0])
        const weigh = (a: number, b: number) => all.reduce((n, [z, w]) => n + (z >= a && z <= b ? w : 0), 0)
        // The subject is whatever fills most of it at about one distance, the nearer of two equals.
        let best = 0
        let at = this.fallback
        let deep = 1
        if (weigh(0, Infinity) > total * 0.2) {
          for (const [z] of all) {
            const w = weigh(z, z * 1.3) * (1 + 0.25 / (1 + z / all[0]![0]))
            if (w > best) {
              best = w
              at = z * 1.12
            }
          }
        }
        // Whatever else is large there and not far behind or in front stays sharp with it.
        for (const [z] of all) {
          if (z > at && z < at * 2 && weigh(z * 0.93, z * 1.07) > total * 0.06) {
            deep = Math.max(deep, z / at)
          }
        }
        let front = 1
        for (const [z] of all) {
          if (z < at && z > at / 2 && weigh(z * 0.93, z * 1.07) > total * 0.06) {
            front = Math.max(front, at / z)
          }
        }
        this.wantDeep = deep
        this.wantFront = front
        this.seen.push(at)
        if (this.seen.length > 7) {
          this.seen.shift()
        }
        const mid = (l: Array<number>) => [...l].sort((a, b) => a - b)[l.length >> 1]!
        // A big jump, such as passing the edge of a tower, is taken up quickly; a wheel turning in the middle is not.
        const now = mid(this.seen.slice(-3))
        const m = Math.abs(Math.log(now / (this.want !== 0 ? this.want : now))) > 0.5 ? now : mid(this.seen)
        // Stay put for small changes: hunting is worse than being a little off, and the sharp zone is wide.
        if (this.want === 0 || Math.abs(Math.log(m / this.want)) > 0.18) {
          this.want = m
        }
      },
      () => {
        this.reading = false
      },
    )
  }

  render(scene: Scene, camera: PerspectiveCamera, dt: number) {
    const { gl, coc } = this
    const lens = Math.tan((camera.fov * Math.PI) / 360)
    const aspect = this.w / this.h
    this.range.value.set(camera.near, camera.far)
    this.depth.value = this.main.depthTexture

    this.resolve?.nudge(camera)
    this.before?.(camera, this.w, this.h)
    gl.setRenderTarget(this.main)
    gl.clear()
    gl.render(scene, camera)

    // Focus: the thing you picked or follow, else what is under the middle, eased by ratio so near and far feel alike.
    const dir = camera.getWorldDirection(new Vector3())
    if (this.pin) {
      this.want = Math.max(camera.near * 2, this.pin.clone().sub(camera.position).dot(dir))
    } else if (this.mode !== 'off' && (this.wait -= dt) < 0) {
      this.wait = 0.16
      this.look(aspect)
    }
    if (this.focus === 0) {
      this.focus = this.want !== 0 ? this.want : this.fallback
    }
    if (this.want !== 0) {
      // Never faster than an eye would, however long the frame took.
      const most = (this.pin ? 5 : 2.4) * Math.min(dt, 1 / 30)
      const go = Math.log(this.want / this.focus) * (1 - Math.exp(-dt * (this.pin ? 9 : 4)))
      this.focus *= Math.exp(Math.min(most, Math.max(-most, go)))
    }
    const ease = 1 - Math.exp(-dt * 1.5)
    this.deep += ((this.pin ? 1 : this.wantDeep) - this.deep) * ease
    this.front += ((this.pin ? 1 : this.wantFront) - this.front) * ease
    // Rushing about, from far off or straight down there is nothing to be gained from a blur.
    const { last } = this
    if (last.ready && dt > 0) {
      const v = last.p.distanceTo(camera.position) / Math.max(2, this.focus) / dt + last.d.angleTo(dir) / dt
      this.rush += (Math.min(3, v) - this.rush) * (1 - Math.exp(-dt * (v > this.rush ? 12 : 3)))
    }
    last.p.copy(camera.position)
    last.d.copy(dir)
    last.ready = true
    const step = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    const mini = this.mode === 'mini'
    const strength =
      this.mode === 'off'
        ? 0
        : (1 - step(0.7, 2, this.rush)) *
          (1 - step(mini ? 170 : 100, mini ? 330 : 175, this.focus)) *
          (1 - step(0.86, 0.975, -dir.z))
    this.amount += (strength - this.amount) * (1 - Math.exp(-dt * 6))
    if (this.amount < 0.004) {
      this.amount = 0
    }
    coc.uAmount.value = this.amount
    coc.uFocus.value = this.focus
    coc.uCap.value = (this.h / 2) * (mini ? 0.0125 : 0.0052)
    if (mini) {
      coc.uFar.value.set(1.13 * this.deep, 2.5 * this.deep)
      coc.uNear.value.set(Math.max(1.4, this.front * 1.1), Math.max(2.8, this.front * 2))
      coc.uFront.value = 0.55
    } else {
      coc.uFar.value.set(1.6, 4.6)
      coc.uNear.value.set(2.4, 6)
      coc.uFront.value = 0.3
    }

    const half = this.mAo.uniforms.uTexel.value.set(1 / this.ao.width, 1 / this.ao.height)
    this.mAo.uniforms.uLens.value.set(lens * aspect, lens)
    this.draw(this.mFar, this.far2)
    this.after?.(gl, this.main, this.far2, camera)
    this.resolve?.straight(camera)
    this.mAo.uniforms.tFar.value = this.far2.texture
    this.mAo.uniforms.uOne.value.set(1 / this.w, 1 / this.h)
    this.draw(this.mAo, this.ao)
    this.mAoBlur.uniforms.uTexel.value.copy(half)
    this.mAoBlur.uniforms.tMap.value = this.ao.texture
    this.draw(this.mAoBlur, this.ao2)

    // The half-size picture is only for the blur; without one the glow starts straight from the full picture.
    if (this.amount !== 0) {
      this.mPre.uniforms.tMap.value = this.main.texture
      this.mPre.uniforms.uMost.value = 1.7
      this.draw(this.mPre, this.half)
      this.mGather.uniforms.tMap.value = this.half.texture
      this.mGather.uniforms.uTexel.value.copy(half)
      // A blur of a few pixels needs few looks.
      this.mGather.uniforms.uTaps.value = mini ? 30 : 14
      this.draw(this.mGather, this.blur)
    }
    let from = this.amount !== 0 ? this.half : this.main
    this.mips.forEach((to, i) => {
      this.mDown.uniforms.tMap.value = from.texture
      this.mDown.uniforms.uTexel.value.set(
        (from === this.main ? 1 : 0.5) / from.width,
        (from === this.main ? 1 : 0.5) / from.height,
      )
      this.mDown.uniforms.uCut.value = i !== 0 ? 0 : LOOK.bloom.from
      this.draw(this.mDown, to)
      from = to
    })
    // Back up again, each size added to the next. Uses the half-size blur's own steps as scratch.
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const u = this.mUp.uniforms
      u.tMap.value = from.texture
      u.uTexel.value.set(1 / from.width, 1 / from.height)
      const to = this.mips[i]!
      u.tAdd.value = to.texture
      this.up[i] ??= new WebGLRenderTarget(4, 4, { type: UnsignedInt101111Type, format: RGBFormat, depthBuffer: false })
      this.up[i]!.setSize(to.width, to.height)
      this.draw(this.mUp, this.up[i]!)
      from = this.up[i]!
    }

    this.air?.render(gl, camera, this.main.depthTexture, this.w, this.h)
    const u = this.mOut.uniforms
    u.tMap.value = this.main.texture
    u.tAo.value = this.ao2.texture
    u.tBlur.value = this.blur.texture
    u.tBloom.value = from.texture
    u.uTexel.value.set(1 / this.w, 1 / this.h)
    u.uHalf.value.copy(half)
    u.uLens.value.set(lens * aspect, lens)
    u.uSpan.value = this.hazeSpan
    u.uStart.value = this.hazeStart
    u.uExposure.value = this.exposure
    // What the eye is used to by now: one point, a little nearer to this picture each frame.
    this.eyes.reverse()
    this.mEye.uniforms.tMap.value = this.main.texture
    // Fireworks do not dazzle it: the city would go dark and bright with every rocket.
    this.mEye.uniforms.uPace.value = this.dazzled ? 0.004 : 0.045
    this.mEye.uniforms.tOld.value = this.eyes[1]!.texture
    this.draw(this.mEye, this.eyes[0]!)
    u.tEye.value = this.eyes[0]!.texture
    u.uWhole.value = this.far
    u.uBloom.value = LOOK.bloom.day + LOOK.bloom.night * this.night
    u.uSun.value.copy(this.sun)
    // In the camera's own directions: right, up, ahead. Shorter with a high sun: then the air shows little of it.
    u.uSunSee.value
      .copy(this.toSun)
      .transformDirection(camera.matrixWorldInverse)
      .multiply(AHEAD)
      .multiplyScalar(1 - 0.75 * Math.min(1, Math.max(0, (this.toSun.z - 0.2) / 0.45)))
    u.uSkyTone.value.copy(this.skyTone)
    u.uCrisp.value = this.resolve ? 0 : 0.35
    this.resolve?.aim(camera, this.pin, this.reach)
    this.draw(this.mOut, this.resolve?.now ?? null)
    this.resolve?.show(gl)
  }
  /** How big the thing is that `pin` is the middle of. */
  reach = 1.5
  private readonly up: Array<WebGLRenderTarget> = []

  dispose() {
    this.resolve?.dispose()
    this.main.depthTexture?.dispose()
    for (const t of [
      this.main,
      this.half,
      this.blur,
      this.ao,
      this.ao2,
      this.far2,
      this.probe,
      ...this.eyes,
      ...this.mips,
      ...this.up,
    ]) {
      t.dispose()
    }
    for (const m of [
      this.mAo,
      this.mAoBlur,
      this.mFar,
      this.mPre,
      this.mGather,
      this.mDown,
      this.mUp,
      this.mOut,
      this.mProbe,
      this.mEye,
    ]) {
      m.dispose()
    }
    this.quad.dispose()
  }
}

/** When the graphics chip has got as far as this. */
export const reached = async (gl: WebGLRenderer) => {
  const c = gl.getContext()
  if (!(c instanceof WebGL2RenderingContext)) {
    return
  }
  const mark = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  c.flush()
  for (let i = 0; mark && i < 600 && c.getSyncParameter(mark, c.SYNC_STATUS) !== c.SIGNALED; i++) {
    await new Promise((go) => setTimeout(go, i < 6 ? 1 : 12))
  }
  c.deleteSync(mark)
}

/** Until every shader asked for is there. Firefox answers no question before all that it was told is done, so the fence comes first. */
export const linked = async (gl: WebGLRenderer) => {
  await reached(gl)
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `isReady` is missing from three's types
  const programs = (gl.info.programs ?? []) as unknown as Array<{ isReady: () => boolean }>
  for (let i = 0; i < 900 && !programs.every((p) => p.isReady()); i++) {
    await new Promise((go) => setTimeout(go, 10))
  }
}
