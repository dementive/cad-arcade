import {
  AddEquation,
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  type ColorRepresentation,
  type Texture,
  Vector2,
  ZeroFactor,
} from 'three'
import { fromKeys, keysOf } from '../../../core/must'
import type { Uniforms } from '../render/kit'
import type { Steps } from '../plan/pace'
import { curl } from '../sky/fall'
import { FLARES } from '../sky/cover'
import type { Weather } from '../sky/weather'
import { ACROSS, atlas, DOWN, PICS } from './atlas'
import { KINDS, type Mote, type Name } from './kinds'

/*
 * Everything small in the air: smoke, sparks, petals, chips, bubbles, fireworks. What one kind of them is like stands in `kinds.ts` and goes to the graphics chip as a table; one
 * of them is where and when it began and which way it went, and the chip works out the rest. So a thousand cost nothing here.
 *
 * Two lots of them that are drawn together: `slow` ones hang about and are mixed into the pictures before them, `quick` ones are somewhere else the next frame (see resolve.ts). A
 * third is made of metal. Each has room for those that go on for ever (`stand`) and, behind them, a ring for those that come once (`burst`).
 */
type Lot = 'slow' | 'quick' | 'metal'
const ROOM: Record<Lot, [ever: number, once: number]> = { slow: [7000, 3500], quick: [9500, 9000], metal: [500, 1400] }
const LOTS: Array<Lot> = ['slow', 'quick', 'metal']
const names = keysOf(KINDS)
const NUMBER = fromKeys(names, (_, i) => i)
/** Numbers for a kind, four at a time. */
const COLS = 11

const lotOf = (m: Mote): Lot => m.lot ?? 'slow'
const book = () => {
  const data = new Float32Array(COLS * names.length * 4)
  const c = new Color()
  const rgb = (v: ColorRepresentation): [number, number, number] => {
    c.set(v)
    return [c.r, c.g, c.b]
  }
  names.forEach((n, i) => {
    const m: Mote = KINDS[n]
    const [first, count] =
      typeof m.pic === 'string' ? [PICS[m.pic], m.pic === 'puff' ? 5 : m.pic === 'wisp' ? 2 : 1] : m.pic
    const colors = [m.color].flat()
    const when = { any: 0, day: 1, night: 2, dusk: 3 }[m.when ?? 'any']
    data.set(
      [
        first,
        count,
        { face: 0, long: 1, flat: 2 }[m.how ?? 'face'],
        when,
        ...m.life,
        ...(m.fade ?? [0.1, 0.5]),
        m.size[0],
        m.size[1],
        m.uneven ?? 0.35,
        m.big ?? 0,
        m.fall ?? 0,
        m.drag ?? 0,
        m.wind ?? 0,
        m.swirl ?? 0,
        ...(m.from ?? [0, 0]),
        ...(m.go ?? [0, 0]),
        ...rgb(colors[0]!),
        m.alpha ?? 1,
        ...rgb(colors[1] ?? colors[0]!),
        m.glow ?? 0,
        ...rgb(m.end ?? '#000'),
        m.end ? 1 : 0,
        m.far ?? 90,
        m.spin ?? 0,
        m.flicker ?? 0,
        m.long ?? 0.05,
        { any: 0, dry: 1, rain: 2, warm: 3 }[m.air ?? 'any'],
        m.bounce ?? 0,
        m.soft ?? 0,
        m.torn ?? 0,
        m.beat?.[0] ?? 0,
        m.beat?.[1] ?? 1,
        m.upright ? 1 : 0,
        m.ball ? 1 : 0,
      ],
      i * COLS * 4,
    )
  })
  const t = new DataTexture(data, COLS, names.length, RGBAFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.needsUpdate = true
  return t
}

const VERT = (metal: boolean) =>
  /* glsl */ `
precision highp float; precision highp sampler3D;
attribute vec4 aA, aB, aC, aD;
uniform highp sampler2D uBook; uniform sampler2D uFalls; uniform sampler3D uGlow;
uniform vec4 uBox; uniform vec3 uGlowMin, uGlowSize, uEye, uSunDir, uSunCol, uAmbUp, uAmbSide, uAmbDown, uLampCol; uniform vec2 uBlow; uniform float uTime, uNight, uPixel, uGrow, uEver, uCold;
varying vec2 vUv, vAt; varying vec4 vC; flat varying vec4 vHow; flat varying vec3 vSun, vAmb, vTurn; varying float vZ;
${metal ? 'varying vec3 vN, vP;' : ''}
vec4 T1, T3, T4, T9; vec3 from, go; vec4 dice; float floor_, landed;
vec4 roll(float s){ return fract(sin(vec4(s, s + 17.13, s + 41.7, s + 73.9) * vec4(.9128, 1.317, 1.7331, .7717)) * vec4(4375.8545, 2217.713, 3517.29, 5147.33)); }
/** Where it is so long after it began. */
vec3 where(float a){
  float k = T3.y, g = T3.x; vec3 p = from; landed = 0.;
  if (T9.y < 0.) {
    // It comes down and stays where it lands.
    float high = max(0., from.z - floor_), down = k > .01 ? max(0., (high + go.z / k) * k / max(g, .01) + 1. / k) : (go.z + sqrt(go.z * go.z + 2. * g * high)) / max(g, .01);
    if (a > down) { a = down; landed = 1.; }
  }
  float run = k > .01 ? (1. - exp(-k * a)) / k : a;
  if (T9.y > 0.) {
    float t1 = (go.z + sqrt(max(0., go.z * go.z + 2. * g * max(0., from.z - floor_)))) / g;
    if (a > t1) {
      float hit = (g * t1 - go.z) * T9.y, b = a - t1, one = 2. * hit / g, two = one * T9.y;
      p.xy += go.xy * (t1 + .62 * min(b, one) + .36 * clamp(b - one, 0., two));
      p.z = floor_ + (b < one ? hit * b - .5 * g * b * b : b < one + two ? hit * T9.y * (b - one) - .5 * g * (b - one) * (b - one) : 0.);
      return p;
    }
  }
  p += go * run; p.z -= k > .01 ? g * (a - run) / k : .5 * g * a * a;
  // The air takes it along, the sooner the lighter it is.
  float w = max(k, .8); p.xy += uBlow * T3.z * (a - (1. - exp(-w * a)) / w);
  if (T3.w > 0.) p += T3.w * min(a, 1.6) * vec3(sin(a * 1.31 + dice.x * 6.28 + from.y * .6), cos(a * 1.13 + dice.y * 6.28 + from.x * .6), .45 * sin(a * 1.77 + dice.z * 6.28));
  if (T9.y < 0.) p.z = max(p.z, floor_ + .012);
  return p;
}
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  bool ever = gl_InstanceID < int(uEver); if (aB.w < 0. || ever && aD.w <= .001) return;
  int row = int(aB.w + .1);
  T1 = texelFetch(uBook, ivec2(1, row), 0); vec4 T8 = texelFetch(uBook, ivec2(8, row), 0);
  float off = distance(aA.xyz, uEye); if (off > T8.x) return;
  float seed = aD.z, life = mix(T1.x, T1.y, fract(seed * 7.31)), age, born;
  if (ever) { float q = uTime / life + aA.w, n = floor(q); age = (q - n) * life; seed = mod(seed + n * 1.618, 613.); born = uTime - age; if (uGrow < 2.6) return; }
  else { age = uTime - aA.w; born = aA.w; }
  float t = age / life; if (t < 0. || t >= 1.) return;
  vec4 T10 = texelFetch(uBook, ivec2(10, row), 0);
  // Work comes in bouts, and everything at one place keeps to the same ones.
  float place = fract(sin(dot(floor(aA.xy * 4.), vec2(12.99, 78.23))) * 4375.85);
  if (ever && T10.x > 0. && fract(born / T10.x + place) > T10.y) return;
  dice = roll(seed); vec4 more = roll(seed + 231.7), T0 = texelFetch(uBook, ivec2(0, row), 0), T2 = texelFetch(uBook, ivec2(2, row), 0), T5 = texelFetch(uBook, ivec2(5, row), 0), T6 = texelFetch(uBook, ivec2(6, row), 0), T7 = texelFetch(uBook, ivec2(7, row), 0);
  T3 = texelFetch(uBook, ivec2(3, row), 0); T4 = texelFetch(uBook, ivec2(4, row), 0); T9 = texelFetch(uBook, ivec2(9, row), 0);
  float much = T5.w * (T0.w < .5 ? 1. : T0.w < 1.5 ? 1. - smoothstep(.15, .6, uNight) : T0.w < 2.5 ? smoothstep(.35, .8, uNight) : smoothstep(.25, .6, uNight));
  if (T9.x > .5) { float wet = texture2D(uFalls, (aA.xy - uBox.xy) * uBox.zw).r; much *= T9.x < 1.5 ? 1. - smoothstep(.05, .3, wet) : T9.x < 2.5 ? smoothstep(.05, .35, wet) : 1. - uCold; }
  if (much < .004) return;
  floor_ = aD.x; from = aA.xyz; go = aB.xyz;
  float a1 = dice.x * 6.2832, wide = aD.y; from.xy += vec2(cos(a1), sin(a1)) * sqrt(dice.y) * T4.x * wide; from.z += dice.z * T4.y;
  float a2 = more.x * 6.2832;
  if (T10.w > .5) { float z = more.y * 2. - 1.; go += vec3(vec2(cos(a2), sin(a2)) * sqrt(1. - z * z), z) * (T4.z + T4.w * more.z) * wide; }
  else go += vec3(vec2(cos(a2), sin(a2)) * sqrt(more.y) * T4.z, more.z * T4.w) * wide;
  vec3 P = where(age);
  float ease = 1. - (1. - t) * (1. - t), s = mix(T2.x, T2.y, T0.z > .5 ? t : ease) * (1. + T2.z * (dice.w * 2. - 1.)) * aC.w; if (ever) s *= sqrt(aD.w);
  // From far off a city that smokes a little does not seem to smoke at all.
  float d = distance(P, uEye); s *= 1. + T2.w * smoothstep(45., 230., d);
  float fade = smoothstep(0., max(.001, T1.z), t) * (1. - smoothstep(T1.w, 1., t)); if (T8.z > 0.) fade *= pow(.5 + .5 * sin(uTime * T8.z * (.7 + .6 * dice.y) + dice.x * 40.), 3.);
  much *= fade * (1. - smoothstep(T8.x * .72, T8.x, d)); if (much < .004) return;
  vec3 c = mix(T5.rgb, T6.rgb, count_(dice.w, T10.z)) * aC.rgb; c = mix(c, T7.rgb, T7.w * smoothstep(0., .8, t));
  // Never thinner than a pixel: rather fainter.
  float px = uPixel * d * 1.35, thin = min(1., s / px); s = max(s, px);
  float glow = T6.w;
  vec2 lamp = texture(uGlow, clamp((P - uGlowMin) / uGlowSize, 0., 1.)).rg; float open = mix(.35, 1., lamp.y);
  vAmb = (uAmbUp * .72 + uAmbSide * .36) * open + uLampCol * lamp.x * uNight * 1.5; vSun = uSunCol * .52 * mix(.3, 1., smoothstep(.2, .8, lamp.y));
  ${
    metal
      ? `
  float w1 = dice.x * 6.28 + age * (4. + 9. * dice.y), w2 = dice.z * 6.28 + age * (3. + 8. * dice.w); mat3 r1 = mat3(cos(w1), sin(w1), 0., -sin(w1), cos(w1), 0., 0., 0., 1.), r2 = mat3(1., 0., 0., 0., cos(w2), sin(w2), 0., -sin(w2), cos(w2));
  vN = r2 * r1 * normal; vP = P + r2 * r1 * position * s * vec3(1., 1., .6 + dice.y); vC = vec4(c, much); vHow = vec4(glow * (1. - smoothstep(0., .55, t)), 0., 0., 0.); vUv = vAt = vec2(0.); vZ = 1.; vTurn = vec3(0.);
  if (thin < .2) return; vec4 mv = viewMatrix * vec4(vP, 1.); if (-mv.z < s * 1.5) return; gl_Position = projectionMatrix * mv;`
      : `
  vec4 mv = viewMatrix * vec4(P, 1.); vec2 q = position.xy; float turn = T10.z > .5 ? (dice.y - .5) * .5 + T8.y * sin(age * 2.1 + dice.x * 6.) : dice.y * 6.2832 + T8.y * (dice.x - .5) * 2. * age; float flat_ = 0.;
  vec2 cs = vec2(cos(turn), sin(turn));
  if (T0.z > .5 && T0.z < 1.5) {
    // Drawn out along the way it came.
    vec4 was = viewMatrix * vec4(where(max(0., age - T8.w)), 1.); vec2 e = mv.xy - was.xy; float l = length(e); e = l > 1e-5 ? e / l : vec2(0., 1.); l = min(l, -mv.z * .4);
    // One end has room for the light round it, the other runs out.
    mv.xyz = mix(was.xyz, mv.xyz, q.y + .5); mv.xy += e * q.y * s + vec2(e.y, -e.x) * q.x * s; cs = vec2(1., 0.); flat_ = 2.; much *= s / (s + l * .12);
  } else if (T0.z > 1.5) {
    float w1 = dice.x * 6.28 + age * T8.y * (.6 + .8 * dice.y), w2 = dice.z * 6.28 + age * T8.y * (.4 + dice.w); if (landed > .5) { w1 = 0.; w2 = dice.z * 6.28; }
    vec3 u = vec3(q.x, q.y * cos(w1), q.y * sin(w1)) * s, n = vec3(0., -sin(w1), cos(w1)); vec2 o = vec2(cos(w2), sin(w2)); u.xy = mat2(o.x, o.y, -o.y, o.x) * u.xy; n.xy = mat2(o.x, o.y, -o.y, o.x) * n.xy;
    mv = viewMatrix * vec4(P + u, 1.); cs = vec2(1., 0.); flat_ = 1.; float lit = dot(n, uSunDir) * sign(dot(n, uEye - P)); vSun *= lit > 0. ? .5 + lit : .35 - lit * .5; vAmb *= .8 + .25 * n.z * sign(dot(n, uEye - P));
  } else mv.xy += q * s;
  // Right in front of your nose it would be all there is to see.
  much *= smoothstep(s * .35 + .15, s * 1.1 + .75, -mv.z);
  vC = vec4(c, much * thin * (ever && aD.w < 1. ? aD.w : 1.)); vHow = vec4(glow, T9.z * s, T9.w > 0. ? T9.w * smoothstep(.15, 1., t) + .001 : 0., flat_);
  vTurn = vec3(cs, 0.); vAt = position.xy; vZ = -mv.z; float pic = T0.x + min(T0.y - 1., floor(more.w * T0.y));
  vec2 at = position.xy; at = vec2(at.x * cs.x + at.y * cs.y, -at.x * cs.y + at.y * cs.x); vUv = (vec2(mod(pic, ${ACROSS}.), floor(pic / ${ACROSS}.)) + clamp(at * (flat_ > .5 ? 1. : 1.) + .5, 0., 1.)) / vec2(${ACROSS}., ${DOWN}.);
  vAt = at; gl_Position = projectionMatrix * mv;`
  }
}`.replace(
    'void main(){',
    'float count_(float d, float even){ return even > .5 ? fract(d * 13.7) : smoothstep(0., 1., fract(d * 13.7)); }\nvoid main(){',
  )

const FRAG = (lot: Lot) =>
  lot === 'metal'
    ? /* glsl */ `
precision highp float; varying vec3 vN, vP; varying vec4 vC; flat varying vec4 vHow; flat varying vec3 vSun, vAmb; uniform vec3 uEye, uSunDir, uSkyTop, uSkyLow, uAmbDown;
void main(){
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; vec3 R = reflect(-V, N);
  vec3 sky = R.z > 0. ? mix(uSkyLow, uSkyTop, smoothstep(0., .7, R.z)) : mix(uSkyLow, uAmbDown, smoothstep(0., -.4, R.z));
  vec3 c = vC.rgb * (sky * .62 + vAmb * .3 + vSun * (.35 * max(0., dot(N, uSunDir)) + 5. * pow(max(0., dot(R, uSunDir)), 26.)));
  // Fresh from the cut it still glows.
  c += vec3(1., .3, .06) * vHow.x * (.6 + .4 * N.z);
  gl_FragColor = vec4(c * vC.a, vC.a);
}`
    : /* glsl */ `
precision highp float;
varying vec2 vUv, vAt; varying vec4 vC; flat varying vec4 vHow; flat varying vec3 vSun, vAmb, vTurn; varying float vZ;
uniform sampler2D tPics; uniform highp sampler2D tFar; uniform vec3 uSunDir, uEye; uniform float uSoft;
void main(){
  float a = vC.a; vec3 light = vec3(1.); vec4 pic;
  if (vHow.w > 1.5) { vec2 e = abs(vAt) * 2.; pic = vec4(.5, .5, .67, pow(max(0., 1. - e.x), 1.7) * smoothstep(-.5, .5, vAt.y) * smoothstep(1., .82, vAt.y * 2.)); }
  else pic = texture2D(tPics, vUv);
  // A cloud of smoke does not fade evenly: it comes apart.
  float much = pic.a; if (vHow.z > 0.) much *= smoothstep(vHow.z * .72 - .3, vHow.z * .72 + .22, pic.b * 1.5);
  a *= much; if (a < .004) discard;
  // Where it goes into something, it goes in softly.
  if (vHow.y > 0. && uSoft > .5) a *= clamp((texelFetch(tFar, ivec2(gl_FragCoord.xy) / 2, 0).r - vZ) / vHow.y, 0., 1.);
  vec3 c = vC.rgb * (vHow.y > 0. && vHow.x <= 0. ? .92 + .16 * pic.b : pic.b * 1.5);
  if (vHow.w < .5) {
    vec3 n = vec3((pic.rg - .5) * 2., 0.); n.xy = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * n.xy; n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
    vec3 s = (viewMatrix * vec4(uSunDir, 0.)).xyz, up = (viewMatrix * vec4(0., 0., 1., 0.)).xyz; float l = dot(n, s);
    // Thin at the edge, so the sun behind it comes through there.
    light = vAmb * (.86 + .3 * dot(n, up)) + vSun * (max(0., l * .62 + .38) * 1.05 + pow(max(0., -s.z), 6.) * (1. - much) * 1.6);
  } else light = vAmb + vSun;
  vec3 o = c * light * a; float hide = a;
  if (vHow.x > 0.) { o = c * vHow.x * a; hide = a * ${lot === 'quick' ? '.62' : '.12'}; }
  gl_FragColor = vec4(o, hide);
}`

export interface How {
  /** Which way all of them go, on top of what the kind says. */
  v?: [number, number, number]
  tint?: ColorRepresentation
  /** Times as big, and times as far apart and as fast. */
  size?: number
  wide?: number
  /** Where the ground is, for what bounces and what lands. */
  floor?: number
  /** They begin one after the other, over so many seconds, the first of them after `after`. */
  over?: number
  after?: number
  /** The dice; the same ones throw the same way. */
  seed?: number
}
export interface Stand {
  kind: Name
  at: [number, number, number]
  n: number
  v?: [number, number, number]
  tint?: ColorRepresentation
  size?: number
  wide?: number
  floor?: number
  /** Which of them belong together, for `turn`. */ of?: string
}

class Pool {
  readonly mesh: Mesh
  readonly ever: number
  readonly once: number
  private readonly a: [
    InstancedBufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferAttribute,
  ]
  private readonly geometry: InstancedBufferGeometry
  private i = 0
  private from = -1
  private count = 0
  private free = 0
  standing = 0
  readonly uEver = { value: 0 }
  readonly lot: Lot
  constructor(lot: Lot, share: Record<string, { value: unknown }>) {
    this.lot = lot
    ;[this.ever, this.once] = ROOM[lot]
    const g = new InstancedBufferGeometry()
    const q = lot === 'metal' ? curl() : new PlaneGeometry(1, 1)
    g.index = q.index
    for (const k of ['position', 'normal']) {
      g.setAttribute(k, q.getAttribute(k))
    }
    this.geometry = g
    const attribute = (n: string) => {
      const v = new InstancedBufferAttribute(new Float32Array((this.ever + this.once) * 4), 4)
      v.setUsage(DynamicDrawUsage)
      g.setAttribute(n, v)
      return v
    }
    this.a = [attribute('aA'), attribute('aB'), attribute('aC'), attribute('aD')]
    for (let i = 0; i < this.ever + this.once; i++) {
      this.a[1].setW(i, -1)
    }
    const m = new ShaderMaterial({
      vertexShader: VERT(lot === 'metal'),
      fragmentShader: FRAG(lot),
      uniforms: { ...share, uEver: this.uEver },
      transparent: true,
      depthWrite: lot === 'metal',
      side: DoubleSide,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    })
    // The fourth number of the picture says how much of it is gone the next frame (less than one), or how much slow smoke is in it (more than one).
    Object.assign(
      m,
      lot === 'slow'
        ? { blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor }
        : { blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor },
    )
    this.mesh = new Mesh(g, m)
    this.mesh.name = `motes ${lot}`
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = lot === 'metal' ? 5 : lot === 'slow' ? 7 : 9
  }
  put(
    i: number,
    x: number,
    y: number,
    z: number,
    when: number,
    vx: number,
    vy: number,
    vz: number,
    kind: number,
    r: number,
    g: number,
    b: number,
    size: number,
    floor: number,
    wide: number,
    seed: number,
    much: number,
  ) {
    const [A, B, C, D] = this.a
    A.setXYZW(i, x, y, z, when)
    B.setXYZW(i, vx, vy, vz, kind)
    C.setXYZW(i, r, g, b, size)
    D.setXYZW(i, floor, wide, seed, much)
  }
  next(until: number) {
    const i = this.i
    this.i = (i + 1) % this.once
    if (this.from < 0) {
      this.from = i
    }
    this.count++
    this.free = Math.max(this.free, until)
    return this.ever + i
  }
  much(from: number, to: number, v: number) {
    for (let i = from; i < to; i++) {
      this.a[3].setW(i, v)
    }
    this.fresh = true
  }
  fresh = false
  flush(time: number) {
    const { ever, once, a } = this
    this.uEver.value = ever
    if (this.from >= 0 || this.fresh) {
      for (const t of a) {
        t.clearUpdateRanges()
        if (this.fresh) {
          t.addUpdateRange(0, Math.max(1, this.standing) * 4)
        }
        if (this.count >= once) {
          t.addUpdateRange(ever * 4, once * 4)
        } else if (this.from >= 0) {
          const first = Math.min(this.count, once - this.from)
          t.addUpdateRange((ever + this.from) * 4, first * 4)
          if (this.count > first) {
            t.addUpdateRange(ever * 4, (this.count - first) * 4)
          }
        }
        t.needsUpdate = true
      }
    }
    this.fresh = false
    this.from = -1
    this.count = 0
    const live = this.free > time
    this.geometry.instanceCount = live ? ever + once : this.standing
    this.mesh.visible = live || this.standing > 0
  }
  clear() {
    for (let i = this.ever; i < this.ever + this.once; i++) {
      this.a[1].setW(i, -1)
    }
    this.fresh = true
    this.count = this.once
    this.from = 0
    this.free = 0
  }
}

const c_ = new Color()
const WHITE = new Color('#fff4e2')
interface Flare {
  x: number
  y: number
  z: number
  reach: number
  much: number
  life: number
  age: number
  c: Color
}
/** All of them, for the whole city. */
export class Motes {
  readonly group = new Group()
  private pools!: Record<Lot, Pool>
  private readonly groups = new Map<string, Array<Stand>>()
  private readonly spans = new Map<string, Array<[Lot, number, number]>>()
  private readonly share
  private readonly blow = new Vector2()
  private seen: Texture | null = null
  /** Lights that come and go, each with a place of its own. */
  private flares: Array<Flare> = []
  private lamps = 0
  readonly u: Uniforms
  readonly weather: Weather
  constructor(u: Uniforms, weather: Weather) {
    this.u = u
    this.weather = weather
    const none = new DataTexture(new Float32Array([1e6]), 1, 1, RedFormat, FloatType)
    none.needsUpdate = true
    this.share = {
      tPics: { value: null as Texture | null },
      uBook: { value: book() },
      tFar: { value: none as Texture },
      uSoft: { value: 0 },
      uBlow: { value: this.blow },
      uCold: { value: 0 },
      uFalls: { value: weather.falls },
      uBox: { value: weather.box },
      ...Object.fromEntries(
        (
          [
            'uTime',
            'uNight',
            'uPixel',
            'uGrow',
            'uEye',
            'uSunDir',
            'uSunCol',
            'uSkyTop',
            'uSkyLow',
            'uAmbUp',
            'uAmbSide',
            'uAmbDown',
            'uLampCol',
            'uGlow',
            'uGlowMin',
            'uGlowSize',
          ] as const
        ).map((k) => [k, u[k]]),
      ),
    }
  }
  *open(): Steps {
    this.share.tPics.value = yield* atlas()
    this.pools = fromKeys(LOTS, (l) => new Pool(l, this.share))
    this.group.add(...LOTS.map((l) => this.pools[l].mesh))
    yield
  }
  get time() {
    return this.u.uTime.value
  }

  /** Some of them, now, once. */
  burst(kind: Name, x: number, y: number, z: number, n: number, o: How = {}) {
    const m: Mote = KINDS[kind]
    const pool = this.pools[lotOf(m)]
    if (n < 1) {
      n = Math.random() < n ? 1 : 0
    }
    const [vx, vy, vz] = o.v ?? [0, 0, 0]
    if (o.tint !== undefined) {
      c_.set(o.tint)
    } else {
      c_.setRGB(1, 1, 1)
    }
    const [r, g, b] = [c_.r, c_.g, c_.b]
    for (let i = 0; i < n; i++) {
      const over = o.over ?? 0
      const when = this.time + (o.after ?? 0) + (over !== 0 ? (over * (i + Math.random())) / n : 0)
      pool.put(
        pool.next(when + m.life[1]),
        x,
        y,
        z,
        when,
        vx,
        vy,
        vz,
        NUMBER[kind],
        r,
        g,
        b,
        o.size ?? 1,
        o.floor ?? z - 0.05,
        o.wide ?? 1,
        o.seed ?? Math.random() * 600,
        1,
      )
    }
  }
  /** For what is drawn a long way behind itself: one after the other on the very same way, each a little later. */
  train(kind: Name, x: number, y: number, z: number, n: number, o: How & { lag: number }) {
    const seed = o.seed ?? Math.random() * 600
    for (let i = 0; i < n; i++) {
      this.burst(kind, x, y, z, 1, {
        ...o,
        seed,
        after: (o.after ?? 0) + i * o.lag,
        size: (o.size ?? 1) * (1 - (i / n) * 0.8),
      })
    }
  }

  /** These go on for ever, until the same name is given to others. */
  stand(name: string, list: Array<Stand>) {
    this.groups.set(name, list)
    this.lay()
  }
  /** Less of what goes on for ever, or none: 0 to 1. */
  turn(of: string, much: number) {
    for (const [lot, a, b] of this.spans.get(of) ?? []) {
      this.pools[lot].much(a, b, much)
    }
  }
  private lay() {
    const at: Record<Lot, number> = { slow: 0, quick: 0, metal: 0 }
    const was: Record<Lot, number> = {
      slow: this.pools.slow.standing,
      quick: this.pools.quick.standing,
      metal: this.pools.metal.standing,
    }
    this.spans.clear()
    for (const list of this.groups.values()) {
      for (const s of list) {
        const lot = lotOf(KINDS[s.kind])
        const pool = this.pools[lot]
        const n = Math.min(s.n, pool.ever - at[lot])
        if (n <= 0) {
          continue
        }
        c_.set(s.tint ?? '#fff')
        const [vx, vy, vz] = s.v ?? [0, 0, 0]
        const first = at[lot]
        const start = Math.random()
        for (let i = 0; i < n; i++) {
          pool.put(
            at[lot]++,
            ...s.at,
            start + (i + Math.random() * 0.6) / n,
            vx,
            vy,
            vz,
            NUMBER[s.kind],
            c_.r,
            c_.g,
            c_.b,
            s.size ?? 1,
            s.floor ?? s.at[2],
            s.wide ?? 1,
            Math.random() * 600,
            1,
          )
        }
        if (s.of) {
          const l = this.spans.get(s.of) ?? []
          l.push([lot, first, at[lot]])
          this.spans.set(s.of, l)
        }
      }
    }
    for (const l of LOTS) {
      const pool = this.pools[l]
      pool.standing = at[l]
      if (at[l] < was[l]) {
        pool.standing = was[l]
      }
      for (let i = at[l]; i < was[l]; i++) {
        pool.much(i, i + 1, 0)
      }
      pool.fresh = true
    }
  }
  /** How many go on for ever, and how many there is room for. */
  get full() {
    return Object.fromEntries(LOTS.map((l) => [l, [this.pools[l].standing, this.pools[l].ever]]))
  }

  /** A light at a place that dies away again. It lights what is within `reach` and nothing else. `life`: seconds until little is left of it. */
  light(
    x: number,
    y: number,
    z: number,
    color: ColorRepresentation,
    much: number,
    reach: number,
    life = 1.2,
    after = 0,
  ) {
    if (this.flares.length < 60) {
      this.flares.push({ x, y, z, reach, much, life, age: -after, c: new Color(color).lerp(WHITE, 0.22) })
    }
  }
  /** A light that burns on, for this frame only: say it again every frame. For fires, floats, engines. Only the eight strongest of all are drawn. */
  lamp(x: number, y: number, z: number, color: ColorRepresentation, much: number, reach: number) {
    const q = (this.burning[this.lamps++] ??= { x, y, z, reach, much, life: 0, age: 0, c: new Color() })
    Object.assign(q, { x, y, z, reach, much })
    q.c.set(color)
  }
  private readonly burning: Array<Flare> = []
  /** Once the sky has said how bright it is. */
  shine(dt: number) {
    const { u } = this
    // Up in a tenth of a second, then slowly down, like the stars of a rocket.
    const now = (q: Flare) =>
      (q.life !== 0 ? (q.age < 0 ? 0 : Math.min(1, q.age / 0.12) * Math.exp((-3 * q.age) / q.life)) : 1) * q.much
    for (const q of this.flares) {
      q.age += dt
    }
    this.flares = this.flares.filter((q) => q.age < q.life * 1.6)
    const all = [...this.flares, ...this.burning.slice(0, this.lamps)]
      .map((q) => ({ q, k: now(q) }))
      .filter((e) => e.k > 0.004)
    if (all.length > FLARES) {
      all.sort((a, b) => b.k * b.q.reach - a.k * a.q.reach)
    }
    // The last of them makes room without a jump.
    const spare = all[FLARES] ? all[FLARES].k * all[FLARES].q.reach : 0
    all.length = Math.min(all.length, FLARES)
    all.forEach(({ q, k }, i) => {
      const s = Math.max(0, k - spare / q.reach)
      u.uFlare.value[i]!.set(q.x, q.y, q.z, q.reach)
      u.uFlareCol.value[i]!.set(q.c.r * s, q.c.g * s, q.c.b * s)
    })
    u.uFlares.value = all.length
    this.lamps = 0
  }
  /** What was drawn last and how far off everything in it was. */
  see = (far: Texture) => {
    this.seen = far
  }
  update(dt: number) {
    const g = this.weather.gale
    const k = 1 - Math.exp(-dt * 0.5)
    const to = 0.1 + g.z * 1.9
    this.blow.x += (g.x * to - this.blow.x) * k
    this.blow.y += (g.y * to - this.blow.y) * k
    this.share.uCold.value = Math.min(1, Math.max(0, this.weather.part.white * 2))
    if (this.seen) {
      this.share.tFar.value = this.seen
      this.share.uSoft.value = 1
    }
    for (const l of LOTS) {
      this.pools[l].flush(this.time)
    }
  }
  clear() {
    for (const l of LOTS) {
      this.pools[l].clear()
    }
  }
}
