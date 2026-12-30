import { TOUCH } from '../../../core/phone'
import { linked } from '../../../core/chip'
import {
  ClampToEdgeWrapping,
  FloatType,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MirroredRepeatWrapping,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  type IUniform,
  type ShaderMaterial,
  type Texture,
  Vector2,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Steps } from '../plan/pace'
import { must } from '../../../core/must'
import { Pass } from './pass'

/** How wide the sharp map and the wide map are, in units (one is five meters), and how many pixels each has. */
export const NEAR = { span: 7000, size: TOUCH ? 1024 : 2048, octaves: 6 }
export const WIDE = { span: 28000, size: 1024, octaves: 4 }
/** The bound map: how high the land can be near each place, in cells of the same width as four pixels of the wide map. */
const BOUND = 256
/** No land is higher than this. */
export const PEAK = 430

/**
 * The height of the world below, worked out from one function of the place: a few large islands, many smaller ones and chains of islets, each a volcano with a
 * shelf around it, some with a reef and a lagoon. On the land a noise whose stripes run down the slope eats gullies into the cones, finer and finer, and each octave
 * follows the slope the coarser ones made, so that the gullies branch and the ridges between them stay sharp.
 * Returns x height above the sea (below zero: depth), y how much of a valley it is.
 */
const TERRAIN = /* glsl */ `
uniform vec2 uC; uniform float uSpan, uSeed; uniform int uOct; uniform vec4 uFeat[4];
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec4 h42(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float vn1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h12(i), h12(i + vec2(1., 0.)), f.x), mix(h12(i + vec2(0., 1.)), h12(i + vec2(1.)), f.x), f.y); }
float fb3(vec2 p){ float s = 0.; s += .5 * vn1(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 7.1; s += .3 * vn1(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 3.7; s += .2 * vn1(p); return s; }

/** How deep the sea is, s units off the coast of an island of size R and identity idv. */
float seaDepth(vec2 p, float s, float R, float idv){
  // Big islands have wide shelves and small ones narrow shelves.
  float k = clamp(R / 600., .15, .8);
  float sh = 1.2 * (1. - exp(-s / 14.)) + 8. * (1. - exp(-s / (200. * k))) + 70. * smoothstep(120. * k, 1200. * k, s) + 70. * smoothstep(1200. * k, 4200. * k, s);
  sh *= .9 + .2 * vn1(p / 130. + 3.);
  // A reef round some of them, 100 to 250 units out, with a lagoon behind it and gaps in it.
  float rm = step(.4, idv) * smoothstep(130., 330., R) * smoothstep(.2, .38, vn1(p / 210. + idv * 23.));
  float sr = mix(95., 250., fract(idv * 9.31));
  if (rm > 0.) {
    float lag = 1.2 * (1. - exp(-s / 14.)) + 6. * smoothstep(0., sr * .45, s) * (1. - .45 * smoothstep(sr * .55, sr, s));
    float crest = .45 + .35 * vn1(p / 22.);
    float rd = s < sr ? mix(lag, crest, smoothstep(sr - 26., sr - 6., s)) : mix(crest, sh, smoothstep(sr + 3., sr + 16., s));
    sh = mix(sh, rd, rm * (1. - smoothstep(sr + 40., sr + 140., s)));
  }
  return sh;
}

/** Adds an island to the best one so far: x how far inside its coast (below zero: how far off it), w its size, z how high it stands. */
void put(vec2 p, vec2 pw, vec2 ctr, float a, float b, float th, float peak, float idv, float lobe, inout vec4 B, inout float id){
  vec2 d = pw - ctr; float R = sqrt(a * b);
  if (length(d) > max(a, b) * 2.4 + 4200. * clamp(R / 600., .15, .8)) return;
  float c = cos(th), s = sin(th);
  vec2 q = vec2(d.x * c + d.y * s, -d.x * s + d.y * c), l = q / vec2(a, b);
  // Ragged: lobes of three sizes, so that no coast is a plain oval.
  float n = length(l) * (1. + .7 * (vn1(l * 1.3 + lobe) - .5) + .4 * (vn1(l * 3.1 + lobe * 1.7) - .5) + .16 * (vn1(l * 7.3 + lobe * .3) - .5));
  // Inside, the size of it counts; outside it is the distance to the coast, as well as one can say it.
  float e = n < 1. ? (1. - n) * R : -(n - 1.) * n / max(length(q / vec2(a * a, b * b)), 1e-4);
  if (e > B.x) { B.xzw = vec3(e, peak, R); id = idv; }
  // The sea is as deep as the shallowest of the shelves it lies on.
  if (e < 0.) B.y = min(B.y, seaDepth(p, -e, R, idv));
}
/** The same, but not where the part hangs, nor so close that its coast would be under it. */
void add(vec2 p, vec2 pw, vec2 ctr, float a, float b, float th, float peak, float idv, float lobe, inout vec4 B, inout float id){
  if (length(ctr - uC) < max(a, b) * 1.2 + 650.) return;
  put(p, pw, ctr, a, b, th, peak, idv, lobe, B, id);
}
/**
 * Groups, far apart: in each a big island, long and ragged, a few middle ones in an arc beside it, and strings of islets off its capes. Between the groups is open sea,
 * and far from the part there are fewer groups.
 */
void isles(vec2 p, vec2 pw, out vec4 B, out float id){
  B = vec4(-1e5, 149., 0., 1.); id = 0.;
  float G = 5200., far = smoothstep(3500., 9000., length(p - uC));
  vec2 gc = floor(pw / G);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = gc + vec2(float(i), float(j));
    vec4 r = h42(c + uSeed + 3.3), q = h42(c * 1.7 + uSeed + 11.1), v = h42(c * 2.9 + uSeed + 21.7);
    if (r.x > mix(.95, .42, far)) continue;
    vec2 ctr = (c + .2 + .6 * r.yz) * G;
    float a = mix(700., 1300., q.x), b = a / mix(1.7, 3.3, q.y), th = r.w * 3.14159, peak = mix(270., 390., q.z);
    // Now and then a low one, nearly flat.
    if (q.w < .15) peak *= .3;
    add(p, pw, ctr, a, b, th, peak, v.x, r.x * 40., B, id);
    vec2 ax = vec2(cos(th), sin(th)), pe = vec2(-ax.y, ax.x);
    float side = v.z > .5 ? 1. : -1.;
    // Middle ones in an arc on one side.
    for (int m = 0; m < 3; m++) {
      if (float(m) >= floor(1. + v.y * 3.)) break;
      vec4 w = h42(c * 3.1 + float(m) * 5.7 + uSeed + 31.);
      float ang = th + side * 1.5708 + (float(m) - 1.) * .75 + (w.x - .5) * .4, rel = ang - th;
      float am = mix(170., 430., w.y), bm = am / mix(1., 1.9, w.z);
      float edge = a * b / sqrt(b * b * cos(rel) * cos(rel) + a * a * sin(rel) * sin(rel));
      vec2 mc = ctr + vec2(cos(ang), sin(ang)) * (edge + am + mix(150., 500., w.x));
      add(p, pw, mc, am, bm, ang + 1.57 * w.z, mix(100., 230., w.w), w.y, float(m) * 9.1, B, id);
    }
    // Strings of islets off the two capes, smaller and smaller.
    for (int e = 0; e < 2; e++) {
      vec2 dir = ax * (e == 0 ? 1. : -1.);
      float nc = floor(2. + v.w * 4.);
      for (int k = 0; k < 6; k++) {
        if (float(k) >= nc) break;
        vec4 w = h42(c * 4.3 + float(e * 7 + k) * 3.1 + uSeed + 51.);
        vec2 ic = ctr + dir * (a * .9 + 90. + float(k) * (150. + 70. * w.x)) + pe * (w.y - .5) * 160.;
        float ai = (70. * pow(.8, float(k)) + 16.) * (.7 + .6 * w.z);
        add(p, pw, ic, ai, ai / mix(1.2, 2.4, w.w), th + (w.x - .5) * .8, mix(4., 26., w.z), w.w, float(k) * 3.7, B, id);
      }
    }
  }
  // The ones that are always there: they are where one looks. The first is the biggest and has a crater.
  for (int f = 0; f < 4; f++) {
    vec4 F = uFeat[f];
    if (F.z > 0.) put(p, pw, F.xy, F.z, F.z * .55, 1. + float(f) * 1.7, F.w, f == 0 ? .93 : .5 + float(f) * .13, float(f) * 5.3, B, id);
  }
}

/** How the surface of the land would stand without the gullies: x height, and (out) how far inside the coast, how big the island, how high its top and its identity. */
float landBase(vec2 p, out float u, out float R, out float pk, out float idv, out float low, out float mt, out float sea){
  vec2 pw = p;
  pw += 640. * (vec2(vn1(p / 1400. + vec2(3., 5.) + uSeed), vn1(p / 1400. + vec2(11., 2.) + uSeed)) - .5);
  pw += 260. * (vec2(vn1(p / 420. + 7. + uSeed), vn1(p / 420. + 19. + uSeed)) - .5);
  pw += 85. * (vec2(vn1(p / 120. + 1.7 + uSeed), vn1(p / 120. + 13.1 + uSeed)) - .5);
  pw += 26. * (vec2(vn1(p / 40. + 5.7 + uSeed), vn1(p / 40. + 9.1 + uSeed)) - .5);
  vec4 B; isles(p, pw, B, idv);
  float cr = (vn1(p / 210. + uSeed + 2.) - .5) * .55 + (vn1(p / 68. + uSeed + 7.) - .5) * .3;
  u = B.x + cr * clamp(B.w * .3, 10., 130.);
  // Drowned valleys: thin arms of the sea cut up the coast along lines of noise, wide ones and narrow ones.
  float v1 = 1. - abs(2. * vn1(p / 360. + uSeed + 4.) - 1.), v2 = 1. - abs(2. * vn1(p / 130. + uSeed + 14.) - 1.);
  u -= 120. * pow(v1, 6.) + 45. * pow(v2, 6.);
  R = B.w; pk = B.z; low = 0.; mt = 0.; sea = B.y;
  if (u <= 0.) { sea = min(sea, seaDepth(p, -u, R, idv)); return 0.; }
  float t = clamp(u / R, 0., 1.);
  // A beach face, then a plain that is wide in the bays and narrow on the capes, then the mountain.
  float pwid = mix(24., 320., smoothstep(.38, .72, vn1(p / 880. + uSeed * .3 + 5.)));
  float rise = smoothstep(0., pwid + 50., u); rise *= rise;
  float rn = .8 + .4 * fb3(p / 1100. + uSeed);
  low = .8 * (1. - exp(-u / 7.)) + .03 * min(u, pwid);
  float cliff = smoothstep(.6, .78, vn1(p / 540. + uSeed + 17.)) * clamp(pk / 150., 0., 1.) * 30. * smoothstep(2., 30., u);
  float top = 1.;
  // The first of the big ones has a caldera: its middle falls in behind a rim.
  if (idv > .85) top = 1. - .6 * smoothstep(.8, .95, t);
  mt = pk * .58 * pow(t, .92) * rn * rise * top + cliff;
  return low + mt;
}

/** Gullies: x how much they change the height, y how much of a valley it is. g is the slope so far. */
vec2 erode(vec2 p, vec2 g0, float amp0, int oct){
  vec2 g = g0; float hs = 0., vs = 0., lam = 560., a = amp0, w = 1.;
  for (int o = 0; o < 6; o++) {
    if (o >= oct) break;
    float f = 6.2831853 / lam, gl = length(g), st = smoothstep(.02, .25, gl);
    vec2 sdir = gl > 1e-3 ? vec2(-g.y, g.x) / gl : vec2(1., 0.), ic = floor(p / lam);
    float sn = 0., wn = 0.; vec2 dn = vec2(0.);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = ic + vec2(float(i), float(j));
      vec3 r = h42(c + float(o) * 3.7 + uSeed + 40.).xyz;
      vec2 dp = p - (c + .15 + .7 * r.xy) * lam;
      float wg = exp(-dot(dp, dp) / (.32 * lam * lam)), ra = r.z * 6.2831853;
      vec2 rd = vec2(cos(ra), sin(ra));
      vec2 wv = normalize(mix(rd, dot(sdir, rd) < 0. ? -sdir : sdir, st));
      float ph = f * dot(dp, wv) + r.x * 18.84956, cp = cos(ph);
      sn += wg * (1. - abs(cp) - .363); wn += wg;
      dn += wg * sin(ph) * sign(cp) * f * wv;
    }
    sn /= wn; dn /= wn;
    hs += a * sn; g += a * dn; vs += w * sn;
    a *= .5; w *= .55; lam *= .5;
  }
  return vec2(hs, vs);
}

vec2 terrain(vec2 p, int oct){
  float u, R, pk, idv, low, mt;
  float sea, hb = landBase(p, u, R, pk, idv, low, mt, sea);
  if (u <= 0.) return vec2(-sea, 0.);
  float ig, jg, a1, a2, a3, a4, a5;
  float hx = landBase(p + vec2(9., 0.), ig, jg, a1, a2, a3, a4, a5), hy = landBase(p + vec2(0., 9.), ig, jg, a1, a2, a3, a4, a5);
  vec2 g0 = vec2(hx - hb, hy - hb) / 9.;
  vec2 er = erode(p, g0, .34 * mt, oct);
  float vi = smoothstep(.04, .42, -er.y) * smoothstep(.0, 40., mt);
  float h = hb + er.x;
  // Rivers cut their valleys down to a bed that climbs gently inland.
  float bed = .8 + u * .045;
  h = mix(h, min(h, bed + .25 * (h - bed)), vi);
  h = max(h, .35 * smoothstep(0., 6., u));
  return vec2(min(h, ${PEAK}.), vi);
}
`

const VERT = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const pass = <U extends Record<string, IUniform>>(frag: string, uniforms: U) =>
  new Pass({
    glslVersion: GLSL3,
    vertexShader: VERT,
    fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vUv; layout(location = 0) out vec4 o; ${frag}`,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  })

/** Height of every place from the function above. */
const FILL = /* glsl */ `${TERRAIN}
void main(){ vec2 p = uC + (vUv - .5) * uSpan; vec2 t = terrain(p, uOct); o = vec4(t, 0., 1.); }`

/** Height, its slope and where water has worked, from the raw heights. */
const FINISH = /* glsl */ `
uniform sampler2D uRaw; uniform float uTexel;
ivec2 ix; ivec2 mx;
float H(int x, int y){ return texelFetch(uRaw, clamp(ix + ivec2(x, y), ivec2(0), mx), 0).r; }
void main(){
  ix = ivec2(gl_FragCoord.xy); mx = textureSize(uRaw, 0) - 1;
  vec4 c = texelFetch(uRaw, ix, 0); float h = c.r;
  float gx = (H(1, 0) - H(-1, 0)) / (2. * uTexel), gy = (H(0, 1) - H(0, -1)) / (2. * uTexel);
  float m = (H(6, 0) + H(-6, 0) + H(0, 6) + H(0, -6)) * .25;
  float cv = smoothstep(.04, .3, (m - h) / (6. * uTexel));
  float A = max(cv * .85, c.g * .95) * smoothstep(.2, 3., h);
  o = vec4(h, gx, gy, A);
}`

/** How high the land can be near each place, with room to spare: the largest height in a window of three cells. */
const BOUNDS = /* glsl */ `
uniform sampler2D uWide;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy) * 4 + 2, mx = textureSize(uWide, 0) - 1; float m = -1e3;
  for (int y = -6; y < 6; y++) for (int x = -6; x < 6; x++) m = max(m, texelFetch(uWide, clamp(c + ivec2(x, y), ivec2(0), mx), 0).r);
  // Down to a few units under the sea counts: the reefs and their surf are there.
  o = vec4(m > -3. ? max(m, 0.) * 1.15 + 6. : 0., 0., 0., 1.);
}`

/** A small look at the near map for whoever places the towns: height, slope and water of each cell. */
const PROBE = /* glsl */ `
uniform sampler2D uNear; uniform float uLod;
void main(){ o = textureLod(uNear, vUv, uLod); }`

export const PROBE_SIZE = 256

/** Where the part hangs on the map, and the islands that are always there, as x, y, half-length, height: one in the usual view from the part, and a few more around. */
export const placeOf = (seed: number) => {
  const c = new Vector2(((seed * 7919) % 5000) - 2500, ((seed * 104729) % 5000) - 2500)
  const r = (k: number) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453
    return x - Math.floor(x)
  }
  const at = (deg: number, far: number, a: number, peak: number) =>
    new Vector4(c.x + Math.cos((deg * Math.PI) / 180) * far, c.y + Math.sin((deg * Math.PI) / 180) * far, a, peak)
  const a0 = -80 + 70 * r(1)
  return {
    c,
    feat: [
      at(a0, 2200 + 300 * r(2), 800, 255),
      at(a0 + 125 + 40 * r(3), 2500, 330, 150),
      at(a0 - 35, 1600, 110, 40),
      at(a0 + 200 + 30 * r(4), 1800, 70, 18),
    ],
  }
}

/** The maps of the land and sea floor. */
export class Terrain {
  /** Once baked. */
  near: WebGLRenderTarget | undefined
  wide: WebGLRenderTarget | undefined
  bound: WebGLRenderTarget | undefined
  private readonly quad = new Mesh(new PlaneGeometry(2, 2))
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly mFill = pass(FILL, {
    uC: { value: new Vector2() },
    uSpan: { value: 1 },
    uSeed: { value: 0 },
    uOct: { value: 6 },
    uFeat: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
  })
  private readonly mFinish = pass(FINISH, { uRaw: { value: null as Texture | null }, uTexel: { value: 1 } })
  private readonly mBound = pass(BOUNDS, { uWide: { value: null as Texture | null } })
  private readonly mProbe = pass(PROBE, { uNear: { value: null as Texture | null }, uLod: { value: 3 } })
  constructor() {
    this.quad.frustumCulled = false
  }
  private draw(gl: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget) {
    this.quad.material = m
    gl.setRenderTarget(to)
    gl.render(this.quad, this.eye)
  }
  private map(size: number, wrap: boolean, mips: boolean, type = HalfFloatType) {
    const t = new WebGLRenderTarget(size, size, {
      type,
      format: RGBAFormat,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: mips ? LinearMipmapLinearFilter : LinearFilter,
      magFilter: LinearFilter,
      wrapS: wrap ? MirroredRepeatWrapping : ClampToEdgeWrapping,
      wrapT: wrap ? MirroredRepeatWrapping : ClampToEdgeWrapping,
    })
    return t
  }
  /** Works out one map: the raw heights in bands, so that the page can breathe in between, then the finished one. */
  private *level(
    gl: WebGLRenderer,
    to: WebGLRenderTarget,
    { span, size, octaves }: typeof NEAR,
    c: Vector2,
    seed: number,
    feat: Array<Vector4>,
  ): Steps {
    const raw = new WebGLRenderTarget(size, size, {
      type: FloatType,
      format: RGBAFormat,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    })
    const u = this.mFill.uniforms
    u.uC.value.copy(c)
    u.uSpan.value = span
    u.uSeed.value = (seed % 997) * 1.37
    u.uOct.value = octaves
    feat.forEach((f, i) => u.uFeat.value[i]!.copy(f))
    const bands = size / 256
    raw.scissorTest = true
    for (let i = 0; i < bands; i++) {
      raw.scissor.set(0, i * 256, size, 256)
      this.draw(gl, this.mFill, raw)
      yield
    }
    raw.scissorTest = false
    this.mFinish.uniforms.uRaw.value = raw.texture
    this.mFinish.uniforms.uTexel.value = span / size
    // The smaller pictures of it come with the draw.
    this.draw(gl, this.mFinish, to)
    yield
    raw.dispose()
  }
  /** `feat`: islands that must be there, as x, y, half-length, height. */
  *bake(gl: WebGLRenderer, c: Vector2, seed: number, feat: Array<Vector4>): Steps {
    const near = this.map(NEAR.size, false, true)
    const wide = this.map(WIDE.size, true, true)
    const bound = this.map(BOUND, true, false)
    this.near = near
    this.wide = wide
    this.bound = bound
    for (const t of [near, wide]) {
      t.texture.generateMipmaps = true
      t.texture.anisotropy = 8
    }
    this.quad.material = this.mFill
    gl.setRenderTarget(wide)
    gl.compile(this.quad, this.eye)
    yield linked(gl)
    yield* this.level(gl, wide, WIDE, c, seed, feat)
    this.mBound.uniforms.uWide.value = wide.texture
    this.draw(gl, this.mBound, bound)
    yield* this.level(gl, near, NEAR, c, seed, feat)
    gl.setRenderTarget(null)
  }
  /** The near map, cell by cell: [height, dh/dx, dh/dy, water] for each of PROBE_SIZE squared places, rows from the south. */
  async probe(gl: WebGLRenderer) {
    const out = new WebGLRenderTarget(PROBE_SIZE, PROBE_SIZE, {
      type: FloatType,
      format: RGBAFormat,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    })
    this.mProbe.uniforms.uNear.value = must(this.near, 'near map').texture
    this.mProbe.uniforms.uLod.value = Math.log2(NEAR.size / PROBE_SIZE)
    this.draw(gl, this.mProbe, out)
    const data = new Float32Array(PROBE_SIZE * PROBE_SIZE * 4)
    await gl.readRenderTargetPixelsAsync(out, 0, 0, PROBE_SIZE, PROBE_SIZE, data)
    gl.setRenderTarget(null)
    out.dispose()
    return data
  }
  dispose() {
    for (const t of [this.near, this.wide, this.bound]) {
      t?.dispose()
    }
    for (const m of [this.mFill, this.mFinish, this.mBound, this.mProbe]) {
      m.dispose()
    }
    this.quad.geometry.dispose()
  }
}
