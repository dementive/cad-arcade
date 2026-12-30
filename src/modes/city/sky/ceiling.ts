import {
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'

/*
 * The highest clouds are ice, and so thin that a drawing of them will do: mares' tails, a mackerel sky, bars like sand under waves and a
 * veil that puts a ring round the sun. They are drawn once, side by side in one picture that fits onto itself; whoever looks up sees
 * it from below, as far as the horizon.
 */
const SIDE = 2048
/** Drawn a strip at a time, or it would hold everything up. */
const STRIPS = 32

const DRAW = /* glsl */ `
precision highp float; in vec2 vUv; layout(location = 0) out vec4 o;
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h(ivec2 p, ivec2 n, int k){ p = ((p % n) + n) % n; return vec3(pcg(uvec3(uvec2(p), uint(k * 71 + n.x * 13 + n.y))) >> 8u) / 16777216.; }
/** Unrest that comes round after n. */
float g(ivec2 i, vec2 f, ivec2 n, int k){ vec2 a = h(i, n, k).xy * 2. - 1.; return dot(a, f); }
float un(vec2 uv, ivec2 n, int k){ vec2 p = uv * vec2(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 e = ivec2(0, 1);
  return mix(mix(g(i, f, n, k), g(i + e.yx, f - vec2(1, 0), n, k), u.x), mix(g(i + e.xy, f - vec2(0, 1), n, k), g(i + e.yy, f - vec2(1, 1), n, k), u.x), u.y); }
float fbm(vec2 uv, ivec2 n, int k){ return un(uv, n, k) + .5 * un(uv, n * 2, k + 1) + .25 * un(uv, n * 4, k + 2) + .125 * un(uv, n * 8, k + 3); }
/** A mare's tail: a tuft that falls, and the wind below it draws out what falls into a long hook of hairs. */
float tails(vec2 uv){
  float sum = 0.;
  for (int layer = 0; layer < 2; layer++) {
    ivec2 n = layer == 0 ? ivec2(3, 7) : layer == 1 ? ivec2(5, 11) : ivec2(9, 19); vec2 q = uv * vec2(n) + vec2(0., .5 * fbm(uv, ivec2(3), 40 + layer)); ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i);
    for (int x = -2; x < 2; x++) for (int y = -1; y < 3; y++) {
      ivec2 at = i + ivec2(x, y); vec3 r = h(at, n, 50 + layer), t = h(at, n, 60 + layer); if (t.x > .6 - .12 * float(layer)) continue;
      vec2 p = f - vec2(x, y) - r.xy; p.x += .1; float len = .7 + 1.2 * r.z * r.z, s = p.x / len;
      if (s < -.08 || s > 1.) continue;
      // It falls at first and is left behind more and more.
      float line = -(.24 + .4 * t.y) * (1. - exp(-max(s, 0.) * 3.2)), v = p.y - line, w = (.12 + .95 * max(s, 0.)) * (.5 + .9 * t.z);
      float hair = .5 + .9 * un(vec2(uv.x + v * .012, uv.y - line / float(n.y)), ivec2(9, 190), 70) + .7 * un(vec2(uv.x, uv.y - line / float(n.y)), ivec2(17, 420), 71);
      float body = exp(-v * v / (w * w)) * smoothstep(1., .25, s) * smoothstep(-.08, .02, s), tuft = exp(-dot(p * vec2(5., 7.), p * vec2(5., 7.))) * (.3 + hair);
      sum = max(sum, clamp(body * (.1 + 1.2 * hair) * (.4 + .6 * exp(-s * 3.)) + tuft * .3, 0., 1.) * (.5 + .5 * t.y) * (1. - .2 * float(layer)));
    }
  }
  return sum;
}
/** Thousands of small ones in ranks, like the scales of a fish. */
float scales(vec2 uv){
  vec2 w = uv + .012 * vec2(fbm(uv, ivec2(4), 80), fbm(uv, ivec2(4), 84)) + .003 * vec2(un(uv, ivec2(31), 88), un(uv, ivec2(31), 89)); ivec2 n = ivec2(58, 74);
  vec2 p = w * vec2(n); p.x += .5 * floor(p.y) * 0.; ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float one = 9., two = 9.; vec3 who = vec3(0.);
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { ivec2 q = i + ivec2(x, y); vec3 r = h(q, n, 90); vec2 v = vec2(x, y) + .5 + (r.xy - .5) * vec2(.85, .5) - f; v.y *= 1.15; float d = length(v) / (.75 + .5 * r.z); if (d < one) { two = one; one = d; who = r; } else two = min(two, d); }
  float rank = .5 + .5 * sin(6.2831853 * (uv.y * 26. + uv.x * 7. + 1.1 * fbm(uv, ivec2(5), 94))), lump = smoothstep(.72, .1, one) * smoothstep(.0, .35, two - one);
  return clamp(lump * (.55 + .45 * rank) * (.75 + .5 * un(uv, ivec2(150), 97) + .25), 0., 1.);
}
/** Bars, like sand that waves have been over. */
float bars(vec2 uv){
  float bend = 1.5 * fbm(uv, ivec2(3), 100) + .25 * un(uv, ivec2(12), 104), s = sin(6.2831853 * (uv.y * 30. + uv.x * 3. + bend)), patch_ = smoothstep(-.22, .3, fbm(uv, ivec2(4), 106));
  return clamp(smoothstep(-.5, .95, s + .5 * un(uv, ivec2(20, 60), 110)) * patch_, 0., 1.);
}
/** Combed ice without a beginning or an end. */
float veil(vec2 uv){
  vec2 w = uv + vec2(0., .05) * fbm(uv, ivec2(3), 120);
  return clamp(.5 + .55 * fbm(w, ivec2(2, 5), 124) + .4 * un(w, ivec2(6, 44), 128) + .3 * un(w, ivec2(9, 110), 129) + .16 * un(w, ivec2(15, 260), 130), 0., 1.);
}
void main(){ o = vec4(tails(vUv), scales(vUv), bars(vUv), veil(vUv)); }
`

/** `ceiling(ray, far, mu)` adds what is up there behind everything else. uIce: how much tails, scales, bars, veil. uIceAt: how high, how wide the drawing is (one over), how far it has drifted. uHole: a hole somebody flew into it, and what falls out of it. */
export const CEILING = /* glsl */ `
uniform sampler2D uCeiling; uniform vec4 uIce, uIceAt, uHole; uniform vec3 uShine;
void ceiling(vec3 ray, float far, float mu){
  float rise = uIceAt.x - uAt.z; if (left < .01 || far < 9e4 || ray.z < .004 || rise < 1. || dot(uIce, vec4(1.)) < .01) return;
  // The earth is round: near the horizon it comes down sooner than a flat one would.
  float t = rise / (ray.z + .045 * exp(-ray.z * 9.)); vec2 p = uAt.xy + ray.xy * t, q = p * uIceAt.y + uIceAt.zw, s = uSun.xy * uIceAt.y * 5.;
  float lod = log2(max(t * uPx * uIceAt.y * ${SIDE}. / sqrt(max(ray.z, .05)), 1e-3)), fade = smoothstep(.0, .12, ray.z);
  mat2 other = mat2(.83, .56, -.56, .83);
  // Not everywhere: great patches of each, none like the next.
  vec4 big = textureLod(uCeiling, q * .113, 5.), wide = textureLod(uCeiling, other * q * .071 + .37, 5.);
  float a = 0., thick = 0., lit = 0.;
  if (uIce.w > .01) { float v = textureLod(uCeiling, q * .31, lod - 1.7).a * .6 + textureLod(uCeiling, other * q * .73 + .2, lod - .4).a * .4; a = uIce.w * smoothstep(.15, 1., v + .3 * uIce.w * uIce.w - .1) * .2; thick = a; lit = 1.; }
  if (uIce.x > .01) { float v = textureLod(uCeiling, q * .62, lod - .7).r, keep = smoothstep(.82 - uIce.x * .45, 1.08 - uIce.x * .4, big.a + wide.a * .4 + .1); v *= keep; float k = clamp(v * 1.15, 0., .92) * uIce.x; lit = mix(lit, 1.08, k); a = a + k * (1. - a); }
  if (uIce.z > .01) { vec2 u = other * q * .5; float v = textureLod(uCeiling, u, lod - 1.).b, w = textureLod(uCeiling, u + other * s * .5, lod - 1.).b, k = uIce.z * v * .8; lit = mix(lit, .85 + .5 * (v - w), k); thick += k * .5; a = a + k * (1. - a); }
  if (uIce.y > .01) {
    vec2 u = q * .55; float v = textureLod(uCeiling, u, lod + .3).g, w = textureLod(uCeiling, u + s * .55, lod + .3).g, keep = smoothstep(.86 - uIce.y * .62, 1.12 - uIce.y * .5, wide.a + big.a * .5 + .12);
    float hole = 1., streak = 0.;
    if (uHole.w > .01) {
      vec2 e = (p - uHole.xy) / uHole.z; e = other * e; float r = length(e * vec2(1., 1.55)) + .22 * (textureLod(uCeiling, q * .8, 3.).a - .5) + .12 * (v - .3); hole = mix(1., smoothstep(.92, 1.12, r), uHole.w); keep = max(keep, smoothstep(2.6, 1.3, r) * uHole.w);
      vec2 f = vec2(e.x + .5 * e.y * e.y, e.y * 1.6); streak = uHole.w * exp(-dot(f * vec2(1.7, 3.4), f * vec2(1.7, 3.4))) * (.35 + 1.1 * textureLod(uCeiling, vec2(e.x * .05 + .3, e.y * .12), 2.).a) * smoothstep(1.02, .7, r);
    }
    // Soft, thinner here and there, and gone by night: in the dark they looked like pebbles on the ground.
    float k = uIce.y * smoothstep(.02, .8, v) * keep * hole * .62 * smoothstep(.2, .75, textureLod(uCeiling, other * q * .37 + .6, 3.).a) * (1. - smoothstep(.3, .8, uNight)); lit = mix(lit, .8 + .75 * (v - w) - .16 * v, k); thick += k * .6; a = a + k * (1. - a); lit = mix(lit, 1.05, streak); a = a + clamp(streak, 0., .8) * (1. - a);
  }
  // By night it is a faint thing against the stars, not a lit sheet.
  a *= fade * (1. - .96 * smoothstep(.15, .7, uNight)); if (a < .002) return;
  float glow = .3 + .11 * lobe(mu, .72) + .02 * lobe(mu, .93);
  vec3 c = uKey * (glow + .3) * lit * (1. - .25 * thick) + uFill * .34 + uBack * .22 + uShine * lit;
  // Ice crystals bend the light by 22 degrees, never by less: a ring, red inside, and two false suns at its sides when the real one is low.
  if (uIce.w > .1 && uNight < .5) {
    float deg = degrees(acos(clamp(mu, -1., 1.))); vec3 r = (deg - vec3(21.9, 22.4, 22.9)) / mix(vec3(1.7), vec3(.42), step(deg, 22.2)), ring = exp(-r * r) + .22 * smoothstep(21.8, 23.5, deg) * exp(-(deg - 22.) * .13);
    float level = (ray.z - uSun.z) * 34.; c += uKey * uIce.w * uIce.w * (ring * .8 + exp(-r * r) * exp(-level * level) * 2.4 * smoothstep(.75, .35, uSun.z)) / max(a * 3., .35);
  }
  float dim = smoothstep(.02, .3, ray.z); c = mix(skyDome(ray), c, .35 + .65 * dim);
  sum += vec4(c * a * left, a * left); far_ += min(t, 1500.) * a * left; rate += .5 * a * left; left *= 1. - a;
}
`

export class Ceiling {
  readonly map = new WebGLRenderTarget(SIDE, SIDE, {
    format: RGBAFormat,
    type: UnsignedByteType,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    depthBuffer: false,
    generateMipmaps: false,
  })
  get texture(): Texture {
    return this.map.texture
  }
  private readonly m = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: DRAW,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  })
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.m)
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  constructor() {
    this.quad.frustumCulled = false
  }
  compile(gl: WebGLRenderer) {
    gl.setRenderTarget(this.map)
    return gl.compileAsync(this.quad, this.eye)
  }
  *draw(gl: WebGLRenderer): Steps {
    const { map } = this
    map.scissorTest = true
    for (let i = 0; i < STRIPS; i++) {
      map.scissor.set(0, (i * SIDE) / STRIPS, SIDE, SIDE / STRIPS)
      map.texture.generateMipmaps = i === STRIPS - 1
      gl.setRenderTarget(map)
      gl.render(this.quad, this.eye)
      yield
    }
    map.texture.generateMipmaps = false
    map.scissorTest = false
  }
  dispose() {
    this.map.dispose()
    this.m.dispose()
    this.quad.geometry.dispose()
  }
}
