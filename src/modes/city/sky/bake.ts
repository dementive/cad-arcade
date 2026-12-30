import { TOUCH } from '../../../core/phone'
import {
  ClampToEdgeWrapping,
  Data3DTexture,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  type IUniform,
  type ShaderMaterial,
  type Texture,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGL3DRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'
import { must } from '../../../core/must'
import { Pass } from './pass'
import { AIRY, type Form, HEAPS, LID, MOST, ROUGH, type Rough, SHEETS } from './heaps'
import { FIRST, heaped } from './heaped'

/*
 * Clouds are worked out once: noise eats the rough heaps of heaps.ts into real ones, and how the sun gets through each is kept
 * next to it in a coarser block, done again when the sun has moved on. All that is left to do for a picture is to walk through them.
 * After Cloud Lab by Lovis Odin (MIT, see cloud-lab-license.txt); here z is up, and several clouds share one block.
 */

/** How far from its skin a place is, in kilometers: kept finely near it and roughly farther out, where one only wants to get on. */
const KEEP = /* glsl */ `
float keep(float d){ return d > -.3 ? d + .55 : .25 + (d + .3) * .125; }`
export const DEEP = /* glsl */ `
float deep(float e){ return e > .25 ? e - .55 : (e - .25) * 8. - .3; }`
const NOISE = 96
/** Cells across and up in one cloud, how many stand side by side each way, and how many on top of each other. */
export const HEAP_PLAN = { n: TOUCH ? 96 : 128, high: TOUCH ? 72 : 96, side: 2, tall: 6 }
export const SHEET_PLAN = { n: 160, high: 48, side: 1, tall: 4 }
type Plan = typeof HEAP_PLAN

const HASH = /* glsl */ `
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h3(ivec3 p, int n){ p = ((p % n) + n) % n; return vec3(pcg(uvec3(p) + uint(n) * 131u) >> 8u) / 16777216.; }
float worley(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 1.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 o = ivec3(x, y, z); vec3 r = vec3(o) + h3(i + o, n) - f; d = min(d, dot(r, r)); }
  // Round on top with a crease in between, like a cauliflower: not pointed.
  return 1. - d; }
float value(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * (3. - 2. * f); ivec2 e = ivec2(0, 1);
  return mix(mix(mix(h3(i, n).x, h3(i + e.yxx, n).x, f.x), mix(h3(i + e.xyx, n).x, h3(i + e.yyx, n).x, f.x), f.y), mix(mix(h3(i + e.xxy, n).x, h3(i + e.yxy, n).x, f.x), mix(h3(i + e.xyy, n).x, h3(i + e.yyy, n).x, f.x), f.y), f.z); }
`
/** Reads the noise: r rolls, g, b and a are cells of three sizes. */
export const CELLS = /* glsl */ `
uniform highp sampler3D uCells;
float cell(vec4 a){ return dot(a.gba, vec3(.64, .265, .095)) - .69; }
float thickness(float d){ return smoothstep(-.018, .181, d); }
`
/** How much of a cloud there is in the veil over one, where one is all of it. */
export const VEIL = 0.11
const FIELD = /* glsl */ `
precision highp float; precision highp sampler3D;${KEEP}
in vec2 vUv; layout(location = 0) out vec4 o;
uniform sampler3D uForm, uAiry; uniform vec3 uSpan, uOff; uniform float uMid, uZ; uniform vec4 uFreq, uCap; uniform int uKind; uniform bool uRound; float veil = 1.;
${CELLS}
const float ERODE = 1.38;
vec4 noise3(vec3 p){ return textureLod(uCells, p + uOff, 0.); }
float macro(vec3 p){ return (textureLod(uForm, (p - vec3(0., 0., uMid)) / uSpan + .5, 0.).r - .5) * 1.68; }
const float TAU = 6.2831853;
float structure(vec3 p){
  float base = macro(p);
  if (base < -.61 && (uKind < 2 || uKind == 3) && uCap.w == 0.) return -.7;
  vec4 m = noise3(p * uFreq.x), a = noise3(uFreq.y * p + .064 * (m.brg - .5)), b = noise3(uFreq.z * p + .046 * (a.rab - .5)), c = noise3(uFreq.w * p + .041 * (b.rga - .5));
  if (uKind == 3) return macro(p + .235 * (m.gbr - .5) + .133 * (a.rgb - .5)) + .25 * (m.r - .5) + ERODE * (.106 * cell(a) + .06 * cell(b) + .053 * cell(c));
  // Smooth: hardly any noise. A lens bends down at its rim.
  if (uKind == 5) {
    vec3 q = p; if (uFreq.x < .07) q.z += .019 * p.x * p.x + .01 * p.y * p.y + .032 * sin(p.x * 1.72 + uOff.y * 6.);
    return macro(q + .09 * (a.rgb - .5)) + ERODE * (uFreq.x < .07 ? .06 * (m.r - .5) + .012 * cell(b) : .126 * (m.r - .5) + .05 * cell(b) + .025 * cell(c));
  }
  // A roll from one end of the sky to the other: strands wound round it, rough behind, where it falls apart.
  if (uKind == 11) {
    float behind = smoothstep(.9, -.9, p.x - 2.4), end = smoothstep(6.5, 10.5, abs(p.y));
    vec4 hair = noise3(vec3(p.x * .5, p.y * .12 + .16 * p.z, p.z * .5) + .05 * (b.rgb - .5));
    return macro(p + .42 * (a.rgb - .5) + .2 * (b.grb - .5)) + (.34 + .3 * behind + .3 * end) * (m.r - .5) + .3 * (hair.r - .5) + (.16 + .2 * behind) * cell(a) + ERODE * ((.13 + .14 * behind) * cell(b) + (.09 + .06 * behind) * cell(c)) - .06 - .2 * end;
  }
  // A storm that turns: bands wind up round its axis.
  if (uKind == 6) {
    float d = macro(p + .49 * (a.rbg - .5) + .28 * (m.gbr - .5));
    vec2 axis = p.xy - vec2(-1.04 + p.z * .24, -.23) + .44 * (m.gb - .5);
    float radius = length(axis * vec2(.96, 1.14)), spin = atan(axis.y, axis.x) + uOff.x * 6.28;
    float band = p.z + .17 * radius + .39 * sin(spin * 2. + radius * .61) + .49 * (m.r - .5);
    float plate = .32 - abs(fract(.81 * band + .13 * sin(spin)) - .5);
    float wall = 1.67 + .96 * p.z + .79 * sin(band * 4.9) + .63 * sin(spin * 3. - p.z) + .53 * (a.g - .5) - radius;
    d = max(d - .28, min(min(wall, .65 * plate), min(p.z - 1.27, 6.2 - p.z)) * 2.32);
    return d + .38 * (a.r - .5) + ERODE * (.28 * cell(b) + .182 * cell(c) + .21 * (b.r - .5) - .018);
  }
  // The sea from below: long swell that is bent this way and that, a shorter one across it, and ripples where they meet.
  if (uKind == 7) {
    vec2 bend = noise3(vec3(p.xy * uFreq.x, .3)).rg - .5, more = noise3(vec3(p.xy * uFreq.y, .6)).gb - .5, w = (p.xy + 2.6 * bend + .5 * more) * TAU / uSpan.x;
    float patch_ = noise3(vec3(p.xy * uFreq.x, .8)).r, one = .5 + .5 * sin(dot(w, vec2(4., 2.)) + 1.5 * sin(dot(w, vec2(-1., 2.))) + 7. * bend.x), two = .5 + .5 * sin(dot(w, vec2(-3., 7.)) + 1.3 * sin(dot(w, vec2(3., 1.))) + 5. * bend.y), three = abs(sin(dot(w, vec2(7., 6.)) + 1.4 * sin(dot(w, vec2(4., -3.)))));
    float foot = .4 + .95 * one * sqrt(one) * (.6 + .8 * patch_) + .42 * two * (1. - .5 * one) + .14 * three * two;
    return min(p.z - foot, 4.4 - p.z) * .72 + .04 * (a.r - .5) + .035 * cell(b);
  }
  // The front of a storm: a slope in steps, dark and hollow behind.
  if (uKind == 8) {
    float r = length(p.xy - vec2(-9.5, 0.)) - 13. + .5 * (m.r - .5), turn = atan(p.y, p.x + 9.5), ends = .62 - abs(turn) + .1 * (m.g - .5);
    float bend = r + .16 * sin(turn * 9.) + .1 * sin(turn * 23. + 2.), z = p.z + .12 * sin(turn * 7. + bend);
    // Four steps, each a little over the one below.
    float step_ = (z - .55) / .72, up = floor(step_) + smoothstep(.12, .95, fract(step_)), front = -(up * .72 * 1.15) - bend;
    float roof = .42 + max(0., -bend) * .36 + .2 * (a.r - .5);
    float d = min(min(front, z - roof), 4.3 + .5 * (m.b - .5) - z) * .8;
    d = min(d, ends * 6.); d += .16 * (a.r - .5) + .14 * cell(a) + ERODE * (.09 * cell(b) + .07 * cell(c));
    float back = macro(p + .4 * (a.rbg - .5)) + (r > .35 ? .1 * (a.r - .5) + .06 * cell(b) : .4 * (m.r - .5) + .45 * cell(a) + .3 * cell(b) + .2 * cell(c));
    return max(d, back);
  }
  // Breakers: the edge between two winds, wound up more and more the further downwind.
  if (uKind == 9) {
    // No two alike: each has a front that bends, and a size of its own.
    p += .30 * (a.rbg - .5) + .17 * (b.grb - .5);
    float x = p.x + .55 * (m.g - .5) + .22 * sin(p.y * 1.25 + uOff.x * 9.), i = floor(x / 1.9 + .5), own = fract(sin(i * 12.9898 + uOff.y * 78.) * 43.758), age = clamp((i + 3.2 + .9 * own) / 5., 0., 1.);
    vec2 q = vec2(x - i * 1.9, p.z - .8 - .12 * age) / (.8 + .28 * own);
    float r = length(q * vec2(1., 1.25)), turn = (1.2 + 4.6 * age) * exp(-r * r / (.16 + .22 * age)), cs = cos(turn), sn = sin(turn);
    vec2 w = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y);
    float crest = .16 * (1. - age) * cos(q.x * TAU / 1.9);
    float d = min(crest - w.y, w.y + .62 + .5 * smoothstep(.4, 1., r));
    d = min(d, (.95 - r) * (q.y > 0. ? 1. : 0.) + (q.y > 0. ? 0. : 1.)); d = min(d, q.y + .75 + .3 * (a.r - .5) + .3 * cell(b));
    float side = 1.4 + .9 * (m.r - .5) + .5 * (a.b - .5) - abs(p.y + .25 * sin(p.x * .7)), ends = 4.75 + .9 * (a.g - .5) - abs(p.x);
    // The wind draws it out into strands, and they are wound up with the rest. Thin at the top, where it tears.
    vec4 hair = noise3(vec3(w.x * .17, p.y * .3, w.y * .62) + .03 * (b.rgb - .5)), fine = noise3(vec3(w.x * .4, p.y * .8, w.y * 1.5) + .05 * (c.rgb - .5));
    float torn = smoothstep(-.3, .75, q.y);
    return min(d, min(side, ends) * .45) * .8 + (.3 + .22 * torn) * (hair.r - .5) + .17 * cell(hair) + .12 * (fine.r - .5) + ERODE * (.17 * cell(b) + (.1 + .06 * torn) * cell(c)) - .035 - .05 * torn;
  }
  if (uKind == 10) {
    // Ice falls out of it and is left behind by the wind.
    float down = 3.35 - p.z, lag = .115 * down * down; vec3 q = vec3(p.x + lag, p.y, p.z);
    vec4 hair = noise3(vec3(q.x * .34, q.y * .5, p.z * .035)), fine = noise3(vec3(q.x * .95, q.y * 1.3, p.z * .06 + .4));
    float body = 1. - length(vec2((q.x - 1.2) / 2.5, q.y / 1.75)), fall = body * .35 + .75 * (hair.r - .5) + .34 * (fine.r - .5) + .2 * cell(fine) - .1 - .055 * down * down;
    float streak = min(clamp(fall, -.7, .1), min(down + .1, p.z + 1.25) * .3);
    float d = base < -.61 ? -.7 : macro(p + .3 * (a.rbg - .5)) + .3 * (m.r - .5) + .4 * cell(a) + ERODE * (.36 * cell(b) + .2 * cell(c));
    return max(d, streak);
  }
  float d = macro(p + .49 * (a.rbg - .5) + .28 * (m.gbr - .5));
  if (uKind == 4) d = max(d, min(1.26 + 1.22 * (m.r - .5) + .91 * cell(a) - p.z, p.z + .6));
  if (uKind == 1 && p.z > 7.) { vec4 ice = noise3(p * vec3(.038, .11, .5) + .044 * (a.grb - .5)); float up = smoothstep(7.4, 8.4, p.z) * smoothstep(1.6, 3.4, length(p.xy - vec2(-1.6, 0.))); d = mix(d + .58 * (m.r - .5) + .52 * cell(a) + ERODE * (.43 * cell(b) + .275 * cell(c)), d + .42 * (ice.r - .5) + .3 * cell(ice) + .1 * cell(b), up); return min(d, p.z + .08); }
  d += .58 * (m.r - .5) + .62 * cell(a) + .23 * (a.r - .5);
  d += ERODE * (.46 * cell(b) + .17 * cell(c) + .24 * (b.r - .5) - .045);
  if (uKind != 0) return min(d, p.z + .08 + .14 * (m.g - .5) + .15 * cell(b));
  if (uCap.w > 0.) {
    // A veil is pushed up in front of a head that grows, and lies over it like silk.
    vec3 q = (p - uCap.xyz) / vec3(1., 1., .62); float r = length(q);
    float cap = min(.085 - abs(r - uCap.w + .1 * (m.r - .5)) * .8, (p.z - uCap.z - .58 + .3 * (m.g - .5)) * .8);
    // One can see through it, and so can the sun.
    veil = mix(1., ${VEIL}, smoothstep(-.03, .04, cap - d)); d = max(d, cap);
  } else {
    // Dry air between the updrafts leaves holes that run right through, and lets the sun in.
    vec2 axis = vec2(.48 + .27 * sin(1.8 * p.y + uOff.y * 5.), 1.99 + .24 * sin(1.47 * p.y + .3) + .15 * p.x);
    vec2 gap = p.xz - axis + .57 * (m.br - .5) + .33 * (a.rb - .5);
    float hole = length(gap * vec2(.91, 1.24)) - .54 - .18 * sin(p.y * 2.1 + uOff.x * 6.), cleft = length(vec2(p.z - axis.y + .26 * (a.g - .5), p.y - .6 * p.x + .34 * (m.r - .5))) - .48;
    d = min(d, min(hole, cleft) + .56 * (a.r - .5) + .31 * cell(b) + .17 * cell(c));
  }
  // It starts at one height: flat underneath, and only there.
  return min(d, p.z + .095 + .18 * (m.g - .5) + .11 * cell(b));
}
void main(){
  vec3 uv = vec3(vUv, uZ);
  float f = structure((uv - .5) * uSpan + vec3(0., 0., uMid));
  // Its block has walls, and whatever comes near one melts away before it, or it would be cut off as with a ruler.
  if (!uRound) { vec3 p = (uv - .5) * uSpan; float wall = uSpan.x * .5 - max(abs(p.x), abs(p.y)); if (wall < 1.2) { vec4 n = noise3(p * .3 + uOff) - .5, k = noise3(p * .9 + uOff.zxy) - .5; f -= 1.1 * smoothstep(.85, .06, wall + .7 * n.r + .35 * k.g); } }
  vec3 e = abs(uv - .5);
  f = mix(f, -.7, smoothstep(.456, .498, uRound ? e.z : max(e.z, max(e.x, e.y))));
  float airy = textureLod(uAiry, uv, 0.).r * ${MOST.toFixed(1)}; if (airy > .02) f = min(f, -.3 - airy);
  o = vec4(clamp(keep(f), 0., 1.), thickness(f) * veil, 0., 1.);
}
`
const light = (plan: Plan) => /* glsl */ `
precision highp float; precision highp sampler3D;
in vec2 vUv; layout(location = 0) out vec4 o;
uniform sampler3D uField; uniform vec3 uSun; uniform float uZ; uniform vec4 uSlot[${plan.side * plan.side * plan.tall}];
const vec3 PLAN = vec3(${plan.side}., ${plan.side}., ${plan.tall}.);
vec3 slot;
float mass(vec3 v, float lod){
  ${plan.side > 1 ? 'if (any(lessThan(v, vec3(0.))) || any(greaterThan(v, vec3(1.)))) return 0.;' : 'if (v.z < 0. || v.z > 1.) return 0.; v.xy = fract(v.xy);'}
  return textureLod(uField, (slot + v) / PLAN, lod).g;
}
void main(){
  vec3 at = vec3(vUv, uZ) * PLAN; slot = floor(at); vec3 v = at - slot, uv = v;
  vec4 s = uSlot[int(slot.x + PLAN.x * slot.y + PLAN.x * PLAN.y * slot.z + .5)];
  // Some are turned: the sun is turned the other way for them.
  vec3 sun = vec3(uSun.x * cos(s.w) + uSun.y * sin(s.w), uSun.y * cos(s.w) - uSun.x * sin(s.w), uSun.z), span = s.xxy, dir = sun / span;
  // Towards the sun in longer and longer steps, through a wider and wider cone.
  float tau = 0., len = .063;
  for (int i = 0; i < 15; i++) {
    tau += len * mass(uv + dir * (.49 * len), max(0., float(i) * .28 - .8));
    if (tau * s.z > 85.) break;
    uv += dir * len; len *= 1.304;
  }
  tau *= s.z;
  // How much of the open sky it sees above, and of the air at its sides and below.
  vec3 up = vec3(0., 0., 1.) / span, side = normalize(vec3(sun.xy, .001)) / span;
  float cover = .31 * mass(v + up * .11, 1.) + .30 * mass(v + up * .32, 2.) + .23 * mass(v + up * .74, 3.) + .16 * mass(v + up * 1.54, 4.);
  float lower = .26 * mass(v - up * .12, 1.) + .28 * mass(v - up * .29, 2.) + .24 * mass(v + side * .38 - up * .16, 2.) + .22 * mass(v + side * .89 - up * .3, 3.);
  o = vec4(1. / (1. + .24 * tau), exp(-3.8 * cover), mass(v, 1.) * (exp(-.21 * tau) * .67 + .33 * exp(-.047 * tau)), exp(-4.15 * lower));
}
`

const pass = <U extends Record<string, IUniform>>(fragmentShader: string, uniforms: U) =>
  new Pass({
    glslVersion: GLSL3,
    vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  })
const block = (w: number, d: number, format: typeof RGFormat | typeof RGBAFormat, wrap = false, mips = true) => {
  const t = new WebGL3DRenderTarget(w, w, d, {
    depthBuffer: false,
    format,
    type: UnsignedByteType,
    minFilter: mips ? LinearMipmapLinearFilter : LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
  })
  t.texture.wrapS = t.texture.wrapT = wrap ? RepeatWrapping : ClampToEdgeWrapping
  t.texture.wrapR = ClampToEdgeWrapping
  return t
}

/** One block of clouds: their shapes, and the light in them. */
class Block {
  readonly field: WebGL3DRenderTarget
  private readonly light: [WebGL3DRenderTarget, WebGL3DRenderTarget]
  readonly mLight
  readonly layers: number
  /** Those that are made, and when each story of the block was last needed. */
  readonly ready = new Set<number>()
  readonly used: Array<number>
  readonly plan: Plan
  readonly forms: Array<Form>
  constructor(plan: Plan, forms: Array<Form>) {
    this.plan = plan
    this.forms = forms
    const { n, high, side, tall } = plan
    this.field = block(n * side, high * tall, RGFormat, side === 1)
    this.light = [
      block((n * side) / 2, (high * tall) / 2, RGBAFormat, side === 1),
      block((n * side) / 2, (high * tall) / 2, RGBAFormat, side === 1),
    ]
    this.layers = (high * tall) / 2
    this.used = Array.from({ length: tall }, () => -1e9)
    this.mLight = pass(light(plan), {
      uField: { value: this.field.texture },
      uSun: { value: new Vector3(0, 0, 1) },
      uZ: { value: 0 },
      uSlot: { value: forms.map((f) => new Vector4(f.wide, f.high, f.thick, 0)) },
    })
  }
  /** What is being worked on. The other one is in use. */
  get next() {
    return this.light[1]
  }
  get now(): Texture {
    return this.light[0].texture
  }
  swap() {
    this.light.reverse()
  }
  dispose() {
    for (const t of [this.field, ...this.light, this.mLight]) {
      t.dispose()
    }
  }
}

export class Bakery {
  readonly cells = block(NOISE, NOISE, RGBAFormat, true)
  readonly heaps = new Block(HEAP_PLAN, HEAPS)
  readonly sheets = new Block(SHEET_PLAN, SHEETS)
  /** For whoever walks through them. */
  readonly out = {
    uCells: { value: this.cells.texture as Texture },
    uHeap: { value: this.heaps.field.texture as Texture },
    uSheet: { value: this.sheets.field.texture as Texture },
    uHeapLit: { value: this.heaps.now },
    uSheetLit: { value: this.sheets.now },
    uHeapBox: { value: HEAPS.flatMap(() => [new Vector3(), new Vector3(1, 1, 1)]) },
  }
  private readonly quad = new Mesh(new PlaneGeometry(2, 2))
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly mCells = pass(
    `precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform float uZ; ${HASH}
    void main(){ vec3 p = vec3(vUv, uZ); o = vec4(.58 * value(p, 4) + .25 * value(p, 8) + .12 * value(p, 16) + .05 * value(p, 32), worley(p, 5), worley(p, 11), worley(p, 23)); }`,
    { uZ: { value: 0 } },
  )
  private readonly mField = pass(FIELD, {
    uCells: { value: this.cells.texture },
    uForm: { value: null as Texture | null },
    uAiry: { value: null as Texture | null },
    uSpan: { value: new Vector3() },
    uOff: { value: new Vector3() },
    uMid: { value: 0 },
    uZ: { value: 0 },
    uFreq: { value: new Vector4() },
    uCap: { value: new Vector4() },
    uRound: { value: false },
    uKind: { value: 0 },
  })
  private readonly want = new Vector3()
  /** The sun they are lit by now. */
  readonly sun = new Vector3(0, 0, 0)
  /** How many layers of the light are done; -1 when there is nothing to do. */
  private at = -1
  made = false
  constructor() {
    this.cells.texture.wrapR = RepeatWrapping
    this.quad.frustumCulled = false
  }
  private draw(gl: WebGLRenderer, m: ShaderMaterial, to: WebGL3DRenderTarget, layer: number) {
    this.quad.material = m
    gl.setRenderTarget(to, layer)
    gl.render(this.quad, this.eye)
  }
  compile(gl: WebGLRenderer) {
    for (const [m, to] of [
      [this.mCells, this.cells],
      [this.mField, this.heaps.field],
      [this.heaps.mLight, this.heaps.next],
      [this.sheets.mLight, this.sheets.next],
    ] satisfies Array<[ShaderMaterial, WebGL3DRenderTarget]>) {
      gl.setRenderTarget(to)
      gl.compile(new Mesh(this.quad.geometry, m), this.eye)
    }
  }
  /** Everything, before the first picture. */
  *bake(gl: WebGLRenderer): Steps {
    if (this.made) {
      return
    }
    for (let i = 0; i < NOISE; i++) {
      this.mCells.uniforms.uZ.value = (i + 0.5) / NOISE
      // The blurred ones are for whatever is too far off to see its finest edges.
      this.cells.texture.generateMipmaps = i === NOISE - 1
      this.draw(gl, this.mCells, this.cells, i)
      if (i % 8 === 7) {
        yield
      }
    }
    this.cells.texture.generateMipmaps = false
    for (let i = 0; i < FIRST; i++) {
      yield* this.make(gl, this.heaps, i)
    }
    for (const i of [LID.deck, LID.sea]) {
      yield* this.make(gl, this.sheets, i)
    }
    this.made = true
  }
  private *make(gl: WebGLRenderer, b: Block, i: number): Steps {
    const form = b.forms[i]!
    const made = yield* heaped(form)
    yield
    if (b === this.heaps) {
      const q = this.out.uHeapBox.value
      q[i * 2]!.set(made.box[0], made.box[1], made.box[2])
      q[i * 2 + 1]!.set(made.box[3], made.box[4], made.box[5])
    }
    yield* this.carve(gl, b, i, form, made)
    b.ready.add(i)
    this.stale = true
  }
  /** The rest is made while one is already looking around, a little each frame: first whatever is asked for. */
  private work: Steps | null = null
  private asked: Array<[Block, number]> = []
  /** Whether these can be put up. If not, they are next. */
  has(heaps: Array<number>, sheets: Array<number>) {
    const list = [
      ...heaps.map((i) => [this.heaps, i] satisfies [Block, number]),
      ...sheets.map((i) => [this.sheets, i] satisfies [Block, number]),
    ].filter(([b, i]) => !b.ready.has(i))
    if (list.length !== 0) {
      this.asked = list
    }
    return list.length === 0
  }
  /** Everything there is has been made. */
  get full() {
    return [this.heaps, this.sheets].every((b) => b.ready.size === b.forms.length)
  }
  more(gl: WebGLRenderer, time = 2.5) {
    if (!this.made || (!this.work && this.full)) {
      return
    }
    const from = performance.now()
    while (performance.now() - from < time) {
      if (!this.work) {
        const next = [
          ...this.asked,
          ...[this.heaps, this.sheets].flatMap((b) => b.forms.map((_, i) => [b, i] satisfies [Block, number])),
        ].find(([b, i]) => !b.ready.has(i))
        if (!next) {
          return
        }
        this.work = this.make(gl, ...next)
      }
      const { done, value } = this.work.next()
      if (done) {
        this.work = null
      }
      // Still being heaped up.
      if (value instanceof Promise) {
        return
      }
    }
  }
  private *carve(gl: WebGLRenderer, b: Block, i: number, form: Form, { data, far, off }: Rough): Steps {
    const { n, high, side } = b.plan
    const lump = (data: Rough['data'], [w, d]: readonly [number, number]) => {
      const t = new Data3DTexture(data, w, w, d)
      t.format = RedFormat
      t.minFilter = t.magFilter = LinearFilter
      t.unpackAlignment = 1
      if (form.round) {
        t.wrapS = t.wrapT = RepeatWrapping
      }
      t.needsUpdate = true
      return t
    }
    const t = lump(data, ROUGH)
    const airy = lump(far, AIRY)
    const u = this.mField.uniforms
    u.uForm.value = t
    u.uAiry.value = airy
    u.uSpan.value.set(form.wide, form.wide, form.high)
    u.uOff.value.set(...off)
    u.uMid.value = form.mid
    u.uKind.value = form.kind
    // What goes on for ever needs noise that comes round with it.
    if (form.round) {
      u.uFreq.value.set(2, 3, 8, 16).divideScalar(form.wide)
    }
    // Smooth ones that lie flat are told by this: they bend.
    else {
      u.uFreq.value.set(form.kind === 5 && form.fray < 0.2 ? 0.069 : 0.077, 0.147, 0.359, 0.782)
    }
    u.uRound.value = !!form.round
    u.uCap.value.set(...(form.cap ?? [0, 0, 0, 0]))
    const spot = new Vector2(i % side, Math.floor(i / side) % side).multiplyScalar(n)
    const from = Math.floor(i / (side * side)) * high
    const { field } = b
    field.scissorTest = true
    field.viewport.set(spot.x, spot.y, n, n)
    field.scissor.set(spot.x, spot.y, n, n)
    const last = !this.made ? (b === this.heaps ? i === FIRST - 1 : i === LID.sea) : true
    for (let z = 0; z < high; z++) {
      u.uZ.value = (z + 0.5) / high
      field.texture.generateMipmaps = last && z === high - 1
      this.draw(gl, this.mField, field, from + z)
      if (z % (this.made ? 3 : 12) === 0) {
        yield
      }
    }
    field.texture.generateMipmaps = false
    t.dispose()
    airy.dispose()
  }
  /** These are to be seen: only their light is kept up with the sun, and that of those that were there a minute ago. */
  keep(heaps: Array<number>, sheets: Array<number>) {
    const now = performance.now()
    for (const [b, list] of [
      [this.heaps, heaps],
      [this.sheets, sheets],
    ] as const) {
      for (const i of list) {
        const k = Math.floor(i / b.plan.side ** 2)
        if (now - b.used[k]! > 60000) {
          this.stale = true
        }
        b.used[k] = now
      }
    }
  }
  /** Turns one of those that stand alone: its light has to be done again. */
  turn(slot: number, angle: number) {
    const q = must(this.heaps.mLight.uniforms.uSlot.value[slot], 'slot')
    if (Math.abs(q.w - angle) < 0.01) {
      return
    }
    q.w = angle
    this.stale = true
  }
  private stale = false
  /** Keeps the light up with the sun, a few layers at a time; `all` at once after a jump. `wait`: not yet, somebody is still using the one there is. True when it has changed. */
  light(gl: WebGLRenderer, sun: Vector3, all = false, wait = false): boolean {
    if (!this.made) {
      return false
    }
    if (this.at < 0 || all) {
      if (!this.stale && this.sun.distanceToSquared(sun) < 0.00008) {
        return false
      }
      this.stale = false
      this.want.copy(sun)
      this.at = 0
      all ||= this.sun.distanceToSquared(sun) > 0.004
    }
    const most = Math.max(this.heaps.layers, this.sheets.layers)
    const old = performance.now() - 90000
    for (let k = 0; k < (all ? most : 5) && this.at < most; this.at++) {
      for (const b of [this.heaps, this.sheets]) {
        if (this.at >= b.layers) {
          continue
        }
        const idle = b.used[Math.floor(this.at / (b.plan.high / 2))]! < old
        if (idle && this.at < b.layers - 1) {
          continue
        }
        if (b === this.heaps || this.at >= this.heaps.layers) {
          k++
        }
        b.mLight.uniforms.uSun.value.copy(this.want)
        b.mLight.uniforms.uZ.value = (this.at + 0.5) / b.layers
        b.next.texture.generateMipmaps = this.at === b.layers - 1
        this.draw(gl, b.mLight, b.next, this.at)
        b.next.texture.generateMipmaps = false
      }
    }
    if (this.at < most || (wait && !all)) {
      return false
    }
    this.at = -1
    this.sun.copy(this.want)
    this.heaps.swap()
    this.sheets.swap()
    this.out.uHeapLit.value = this.heaps.now
    this.out.uSheetLit.value = this.sheets.now
    return true
  }
  dispose() {
    for (const t of [this.cells, this.heaps, this.sheets, this.mCells, this.mField, this.quad.geometry]) {
      t.dispose()
    }
  }
}
