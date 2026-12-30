import {
  AddEquation,
  BufferAttribute,
  Color,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

/*
 * What moves the water besides the wind: a hull, a duck, a fish that jumps, a waterfall. All of it is drawn, seen from above, into one picture of the water round the place you
 * look at: which way it leans there, and how much foam is on it. The water adds that to its waves, so a wake mirrors and glitters like everything else.
 */

const SIZE = 512
const MOST = 160
/** As in waves.ts: how fast a wave runs follows from how long it is. */
const GRAVITY = 1.96
/** Behind a hull, in units of speed² / gravity. */
const [BACK, SIDE] = [64, 26]

const c_ = new Color()
/** Nothing at all, whatever color the page is. */
export const blank = (gl: WebGLRenderer) => {
  gl.getClearColor(c_)
  const a = gl.getClearAlpha()
  gl.setClearColor(0, 0)
  gl.clear()
  gl.setClearColor(c_, a)
}

export class Stir {
  private readonly to = new WebGLRenderTarget(SIZE, SIZE, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  private readonly kelvin = new WebGLRenderTarget(512, 256, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  /** z: one over how wide it is; 0 when there is none. */
  readonly u = { uStir: { value: this.to.texture }, uStirBox: { value: new Vector4(0, 0, 0, 0) } }
  private readonly where = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
  private readonly how = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
  private n = 0
  private rings: Array<{ x: number; y: number; size: number; t: number; for: number }> = []
  /** Where water falls into water: they never stop. */
  readonly pools: Array<{ x: number; y: number; r: number; much: number }> = []
  private readonly stage = new Scene()
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private drawn = false
  /**
   * The wake that every hull draws on deep water, small ones and big ones alike: long waves across, short ones to both sides, all inside the same narrow angle. Lord Kelvin's sum:
   * every wave that keeps up with the boat, from every direction.
   */
  private readonly sum = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 vUv;
      void main(){
        float x = vUv.x * ${BACK}., y = (vUv.y * 2. - 1.) * ${SIDE}.; vec2 s = vec2(0.);
        const int N = 320;
        for (int i = 0; i < N; i++) {
          float a = (float(i) + .5) / float(N) * 2.2 - 1.1, c = cos(a), k = 1. / (c * c);
          vec2 way = vec2(c, sin(a)) * k; float size = exp(-k * k * .11) * k;
          s += way * sin(dot(way, vec2(x, y))) * size;
        }
        s *= .75 / float(N) * smoothstep(0., 3., x) * smoothstep(${BACK}., ${BACK * 0.55}, x) * smoothstep(${SIDE}., ${SIDE * 0.85}, abs(y));
        gl_FragColor = vec4(s, 0., 1.);
      }`,
  })
  private readonly uTime = { value: 0 }
  private readonly draw = new ShaderMaterial({
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    toneMapped: false,
    uniforms: { uBox: this.u.uStirBox, tKelvin: { value: this.kelvin.texture }, uTime: this.uTime },
    vertexShader: `attribute vec4 aWhere, aHow; varying vec2 vP; flat varying vec4 vW, vH; uniform vec4 uBox;
      void main(){
        vW = aWhere; vH = aHow; vec2 p = position.xy;
        // A wake lies behind, and bends with the way the boat came.
        if (aHow.x < .5) { float u = aHow.y * aHow.y / ${GRAVITY}, l = u * ${BACK}.; float w = max(u * ${SIDE}., aWhere.w * 2.4) + abs(aHow.w) * l * l * .5; p = vec2(-p.x * .5 - .5, p.y) * vec2(max(l, aWhere.w * 9.), w) + vec2(aWhere.w * 1.6, 0.); }
        else p *= aWhere.w;
        vP = p;
        float c = cos(aWhere.z), s = sin(aWhere.z); vec2 at = aWhere.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        gl_Position = vec4((at - uBox.xy) * uBox.z * 2., 0., 1.);
      }`,
    fragmentShader: `precision highp float; varying vec2 vP; flat varying vec4 vW, vH; uniform sampler2D tKelvin; uniform float uTime;
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
      void main(){
        vec2 lean = vec2(0.); float foam = 0.;
        if (vH.x < .5) {
          // Back along the way it came: x behind, y to the side.
          float bend = vH.w; vec2 p = vec2(-vP.x, vP.y), t = vec2(1., 0.);
          if (abs(bend) > .01) { float r = 1. / bend; vec2 q = vec2(p.x, r - p.y); float a = atan(q.x * sign(r), q.y * sign(r)); p = vec2(a * r, r - length(q) * sign(r)); t = vec2(cos(a), sin(a)); }
          float u = vH.y * vH.y / ${GRAVITY}, wide = vW.w * .42, half_ = vW.w;
          vec2 k = vec2(p.x + half_ * .7, p.y) / u; vec2 s = vec2(0.);
          if (k.x > 0. && k.x < ${BACK}. && abs(k.y) < ${SIDE}.) s = texture2D(tKelvin, vec2(k.x / ${BACK}., k.y / ${SIDE}. * .5 + .5)).rg;
          // It pushes water up before the bow and lets go of it at the stern.
          vec2 q = p; float e = length(vec2(max(abs(q.x + half_ * .15) - half_ * .75, 0.), q.y) / wide);
          s += vec2(-sign(q.x + half_ * .1) * .5, sign(q.y)) * .28 * smoothstep(1.7, .8, e) * smoothstep(.3, 1., abs(q.y) / wide + .3);
          lean = vec2(s.y * t.y - s.x * t.x, s.x * t.y + s.y * t.x) * vH.z;
          // Churned water behind the stern, and what the bow turns over.
          float x = p.x - half_ * .55, l = half_ * (2. + 5. * vH.z);
          foam = smoothstep(wide * (.55 + .9 * max(x, 0.) / l), 0., abs(p.y)) * smoothstep(-.05, .1, x) * pow(max(0., 1. - x / l), 1.6) * vH.z * .75;
          float arm = wide * .75 + max(p.x + half_ * .75, 0.) * .3; foam += smoothstep(.09, .0, abs(abs(p.y) - arm)) * smoothstep(half_ * 1.4, -half_ * .6, p.x) * smoothstep(-half_ * 1.02, -half_ * .7, p.x) * vH.z * vH.z * .55;
          foam *= min(1., u * 14.);
          float c = cos(vW.z), sn = sin(vW.z); lean = vec2(lean.x * c - lean.y * sn, lean.x * sn + lean.y * c);
        } else if (vH.x < 1.5) {
          // A stone's throw: the long waves run ahead, and the short ones follow, closer and closer.
          float r = length(vP) + 1e-4, t = vH.y, b = vH.w, k = ${GRAVITY / 4} * t * t / (r * r);
          float a = k * b * exp(-k * k * b * b * .5) * smoothstep(vW.w, vW.w * .7, r) * smoothstep(0., .12, t) * b / (b + r * .16);
          lean = vP / r * sin(${GRAVITY / 4} * t * t / r) * a * vH.z * 2.6;
          foam = exp(-r * r / (b * b * 5.)) * exp(-t * 2.6) * vH.z * .7;
        } else {
          // Below a fall it boils: waves run out from there all the time, and foam turns about.
          float r = length(vP) + 1e-4, R = vW.w, a = atan(vP.y, vP.x), w = n2(vec2(a * 2., r * 2. / R + 3.)) * 3.;
          float d = exp(-r * r / (R * R) * 5.5);
          lean = vP / r * (sin(r * 13. - uTime * 5. + w) * .5 + sin(r * 23. - uTime * 6.7 + w * 2.) * .3) * exp(-r / R * 2.6) * smoothstep(R, R * .7, r) * .34 * vH.z;
          lean += (vec2(n2(vP * 9. + vec2(uTime * 2.1, 0.)), n2(vP * 9. + vec2(7., -uTime * 1.8))) - .5) * d * 1.1 * vH.z;
          foam = (d * 1.25 + smoothstep(.35, .8, n2(vP * 3.4 / sqrt(R) - vP / r * uTime * .33)) * exp(-r / R * 2.3) * smoothstep(R, R * .6, r) * .7) * vH.z;
        }
        gl_FragColor = vec4(lean, foam, 0.);
      }`,
  })
  private readonly quad = new FullScreenQuad(this.sum)
  private readonly g = new InstancedBufferGeometry()

  constructor() {
    this.g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    this.g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [k, a] of [
      ['aWhere', this.where],
      ['aHow', this.how],
    ] as const) {
      a.setUsage(DynamicDrawUsage)
      this.g.setAttribute(k, a)
    }
    const mesh = new Mesh(this.g, this.draw)
    mesh.frustumCulled = false
    this.stage.add(mesh)
  }
  get materials() {
    return [this.sum, this.draw]
  }
  private box = { x: 0, y: 0, r: 0 }
  private put(
    x: number,
    y: number,
    a: number,
    size: number,
    kind: number,
    p: number,
    much: number,
    more: number,
    reach: number,
  ) {
    if (
      this.n >= MOST ||
      Math.abs(x - this.box.x) > this.box.r + reach ||
      Math.abs(y - this.box.y) > this.box.r + reach
    ) {
      return
    }
    this.where.setXYZW(this.n, x, y, a, size)
    this.how.setXYZW(this.n++, kind, p, much, more)
  }
  /** Something that goes through the water, now: `a` the way it goes, `v` how fast, `half` half as long as it is, `bend` how sharply it turns (radians a unit), `much` 0 to 1. */
  wake(x: number, y: number, a: number, v: number, half: number, much: number, bend = 0) {
    if (much < 0.02 || v < 0.01) {
      return
    }
    // Slower than this its waves are too short to be seen: a duck still draws a line behind it.
    this.put(x, y, a, half, 0, Math.max(v, 0.2), much * Math.min(1, v / 0.12), Math.max(-0.9, Math.min(0.9, bend)), 6)
  }
  /** Something fell in, or came up. */
  ring(x: number, y: number, size: number, time = 3.6) {
    if (this.rings.length > 60) {
      this.rings.shift()
    }
    this.rings.push({ x, y, size, t: 0, for: time })
  }
  /** Draws what was asked for since the last time. `x`, `y`: where you look, `far`: from how far off. */
  update(gl: WebGLRenderer, dt: number, time: number, x: number, y: number, far: number) {
    const { u } = this
    for (const r of this.rings) {
      r.t += dt
    }
    // First those that are over: past its end a ring is no number, and one of those turns a whole lake white.
    this.rings = this.rings.filter((r) => r.t < r.for)
    for (const r of this.rings) {
      const old = r.t / r.for
      this.put(
        r.x,
        r.y,
        0,
        0.3 + r.t * 0.62,
        1,
        r.t,
        Math.min(1.4, 0.4 + r.size) * (1 - old) ** 0.7,
        0.05 + 0.05 * r.size,
        2,
      )
    }
    for (const p of this.pools) {
      this.put(p.x, p.y, 0, p.r, 2, 0, p.much, 0, p.r)
    }
    const was = gl.getRenderTarget()
    if (!this.drawn) {
      gl.setRenderTarget(this.kelvin)
      this.quad.render(gl)
      this.drawn = true
    }
    if (this.n !== 0) {
      this.g.instanceCount = this.n
      this.where.needsUpdate = this.how.needsUpdate = true
      this.uTime.value = time
      gl.setRenderTarget(this.to)
      blank(gl)
      gl.render(this.stage, this.eye)
      gl.setRenderTarget(was)
      u.uStirBox.value.set(this.box.x, this.box.y, 1 / (this.box.r * 2), 1)
    } else {
      u.uStirBox.value.z = 0
    }
    // Where the next ones are looked for. It moves by whole dots, or the lines would crawl.
    const r = Math.min(70, Math.max(7, far * 0.75))
    const dot = (r * 2) / SIZE
    this.box = { x: Math.round(x / dot) * dot, y: Math.round(y / dot) * dot, r }
    this.n = 0
  }
  dispose() {
    for (const q of [this.to, this.kelvin, this.sum, this.draw, this.quad, this.g]) {
      q.dispose()
    }
  }
}

/** `stirAt(p)`: which way the water leans besides its waves, and how much foam there is. */
export const STIR = /* glsl */ `
uniform sampler2D uStir; uniform vec4 uStirBox;
vec3 stirAt(vec2 p){
  if (uStirBox.z <= 0.) return vec3(0.);
  vec2 q = (p - uStirBox.xy) * uStirBox.z; vec2 e = smoothstep(vec2(.5), vec2(.42), abs(q));
  return e.x * e.y > 0. ? texture(uStir, q + .5).rgb * e.x * e.y : vec3(0.);
}
`
