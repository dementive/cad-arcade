import { must, or } from '../../../core/must'
import {
  DataTexture,
  DataUtils,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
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
  WebGLRenderTarget,
} from 'three'
import type { Uniforms } from '../render/kit'
import type { Steps } from '../plan/pace'
import { AIR } from './air'
import { Bakery } from './bake'
import { Pass } from './pass'
import { BOW_PARS } from './bow'
import { GUESTS, Stage } from './cast'
import { Ceiling, CEILING } from './ceiling'
import { Cells, type Layer, swollen } from './cells'
import { LID, LID_WIDE, type Lid, SLOT } from './heaps'
import { SkyPicture } from './dome'
import { Glow, GLOW } from './glow'
import { LIGHT, SHAPES, WALK } from './march'
import type { Weather } from './weather'
import { smooth } from './routes'

/*
 * Everything soft in the air: clouds over the part and under it, storms, fog in the pockets, curtains of rain and walls of sand.
 * One pixel of every block of nine is looked at each frame, another one every time; the rest is what was there before, moved to where it
 * is now. All of them agree to begin with (see march.ts), so there is no grain to wait for. Each pixel knows how far off what is behind it
 * is, so nothing bleeds over an edge. What hangs in the air under the clouds is softer and has a picture of its own. The same clouds seen
 * from the sun are the shadows on the ground.
 */

/** Puffs, 64 cells each way, that fit onto themselves: r billows, g their curls, b plain unrest. */
const PUFF = 64
const NOISE3 = /* glsl */ `
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h3(ivec3 p, int n){ p = ((p % n) + n) % n; return vec3(pcg(uvec3(p) + uint(n) * 131u) >> 8u) / 16777216.; }
float worley(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 1.;
  for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 o = ivec3(x, y, z); vec3 r = vec3(o) + h3(i + o, n) - f; d = min(d, dot(r, r)); }
  return 1. - sqrt(d); }
float grad(ivec3 i, vec3 f, int n){ return dot(h3(i, n) * 2. - 1., f); }
float perlin(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 e = ivec2(0, 1);
  return mix(mix(mix(grad(i, f, n), grad(i + e.yxx, f - vec3(1, 0, 0), n), u.x), mix(grad(i + e.xyx, f - vec3(0, 1, 0), n), grad(i + e.yyx, f - vec3(1, 1, 0), n), u.x), u.y),
    mix(mix(grad(i + e.xxy, f - vec3(0, 0, 1), n), grad(i + e.yxy, f - vec3(1, 0, 1), n), u.x), mix(grad(i + e.xyy, f - vec3(0, 1, 1), n), grad(i + e.yyy, f - vec3(1, 1, 1), n), u.x), u.y), u.z); }
`

/** Between four points with the steepness of sixteen: what drifts or is made larger stays crisp. */
const CRISP = /* glsl */ `
vec4 crisp(sampler2D t, vec2 uv, vec2 size){
  vec2 p = uv * size, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.) / size, b = (c + w2 / w12) / size, d = (c + 2.) / size;
  vec4 n = textureLod(t, vec2(b.x, a.y), 0.), w = textureLod(t, vec2(a.x, b.y), 0.), m = textureLod(t, b, 0.), e = textureLod(t, vec2(d.x, b.y), 0.), u = textureLod(t, vec2(b.x, d.y), 0.);
  vec4 s = (n * w12.x * w0.y + w * w0.x * w12.y + m * w12.x * w12.y + e * w3.x * w12.y + u * w12.x * w3.y) / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
  // Hardly brighter or darker than all of them, or bright edges get a rim of another color.
  vec4 lo = min(m, min(min(n, w), min(e, u))), hi = max(m, max(max(n, w), max(e, u))), room = (hi - lo) * .22;
  return clamp(s, max(lo - room, 0.), hi + room);
}
`

/** So many pixels go the same way with the wind. */
const BLOCK = 16
/** The picture of the clouds is so much larger than the screen. While the eye rests it is moved on as the wind blows, and what comes in from the side has to come from somewhere. */
const OVER = 1.04
/** One pixel of every block of so many by so many is looked at each frame. */
const SIDE = 3
/** `size`: of the picture of the air, `full`: of the one it is for. A pixel of the air is as far off as the farthest thing in it: what stands in front is cut out later. */
const LOOK = /* glsl */ `
precision highp float;
uniform highp sampler2D tDepth;
uniform vec2 uRange, uFull, uSize;
const float OVER = ${OVER};
uniform vec3 uFwd, uRight, uUp;
float farthest(ivec2 h){
  ivec2 most = ivec2(uFull) - 1; float d = 0.;
  for (int i = 0; i < 4; i++) d = max(d, texelFetch(tDepth, clamp(ivec2((((vec2(h) + vec2(i & 1, i >> 1) * .5 + .25) / uSize - .5) * OVER + .5) * uFull), ivec2(0), most), 0).r);
  return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
}
vec3 rayAt(vec2 uv){ return uFwd + uRight * (uv.x * 2. - 1.) + uUp * (uv.y * 2. - 1.); }
`
/** The clouds. */
const MARCH = /* glsl */ `
${LOOK}
const int STEPS = 100;
uniform ivec2 uSub; uniform sampler2D tGlow; uniform float uGlowing;
uniform highp sampler2D tOldFar; uniform mat4 uWas; uniform vec3 uWent; uniform int uBeat;
layout(location = 0) out vec4 oAir;
layout(location = 1) out vec4 oFar;
${SHAPES}${LIGHT}${WALK}${CEILING}
/** Which of the nine: the next in turn, or while the picture moves the one that was not looked at for longest. In turn some would be looked at every time then and others never, and one would see a comb. */
ivec2 whose(ivec2 r){
  if (uSub.x >= 0) return uSub;
  ivec2 c = r * ${SIDE} + ${SIDE >> 1}, most = ivec2(uSize) - 1, best = ivec2(0); vec4 e = texelFetch(tOldFar, min(c, most), 0);
  // Where there is nothing any will do, as long as those next to it take others.
  if (e.g <= 0.) { int i = (uBeat * 5 + r.x * 2 + r.y * 4) % ${SIDE * SIDE}; return ivec2(i % ${SIDE}, i / ${SIDE}); }
  vec4 w = uWas * vec4(uAt + normalize(rayAt((vec2(c) + .5) / uSize)) * (e.g > 0. ? e.g : 700.) - uWent * e.a, 1.); vec2 from = (w.xy / w.w * .5 + .5) * uSize; float old = -1.;
  for (int i = 0; i < ${SIDE * SIDE}; i++) { ivec2 o = ivec2(i % ${SIDE}, i / ${SIDE}); float a = floor(texelFetch(tOldFar, clamp(ivec2(from + vec2(o - ${SIDE >> 1})), ivec2(0), most), 0).b) + float((i * 5 + r.x * 2 + r.y * 4) % 9) * .1; if (a > old) { old = a; best = o; } }
  return best;
}
void main(){
  ivec2 r = ivec2(gl_FragCoord.xy), sub = whose(r), h = min(r * ${SIDE} + sub, ivec2(uSize) - 1); vec2 uv = (vec2(h) + .5) / uSize;
  float z = farthest(h); vec3 ray = rayAt(uv); float len = length(ray); ray /= len;
  float far = z > uRange.y * .5 ? 1e5 : z * len, dz = abs(ray.z) < 1e-4 ? 1e-4 : ray.z, mu = dot(ray, uSun);
  above(ray, dz, far, mu); below(ray, dz, far, mu); ceiling(ray, far, mu);
  // Northern lights are far behind it all, and only ever added to it: they shine through whatever is thin.
  if (uGlowing > 0. && far > 9e4) sum.rgb += texture(tGlow, uv).rgb * left * (2. - left);
  oAir = sum; oFar = vec4(z, sum.a > .002 ? vec3(near_.y + (1. - near_.x) * far_ / sum.a, min(flash, .95), near_.z + (1. - near_.x) * rate / sum.a) : vec3(0.)); oFar.b += float(sub.x + sub.y * ${SIDE});
#ifdef COUNT
  oFar.a = stops;
#endif
}
`

/** Puts what is new together with what was there. */
const SETTLE = /* glsl */ `
${LOOK}
uniform sampler2D tNew, tNewFar, tOld, tOldFar;
uniform mat4 uWas; uniform vec3 uAt, uWent; uniform int uHow;
layout(location = 0) out vec4 oAir;
layout(location = 1) out vec4 oFar;
${CRISP}
ivec2 subOf(vec4 f){ int i = int(f.b); return ivec2(i % ${SIDE}, i / ${SIDE}); }
void main(){
  // What is before the point of the third number tells which of the nine it is, and in the picture itself how many frames ago it was looked at.
  ivec2 h = ivec2(gl_FragCoord.xy), r = h / ${SIDE}, most = textureSize(tNew, 0) - 1, sub = subOf(texelFetch(tNewFar, r, 0)); bool mine = h - r * ${SIDE} == sub;
  // The eye has not moved: all the others are as they should be.
  if (uHow == 2 && !mine) discard;
  if (mine) { oAir = texelFetch(tNew, r, 0); oFar = texelFetch(tNewFar, r, 0); oFar.b = fract(oFar.b); if (uHow > 0 || oFar.g <= 0.) return; }
  // Nothing here and nothing about to come: most of the picture, most of the time.
  ivec2 to = ivec2(sign(vec2(h - r * ${SIDE} - sub) + .1)), qs[4]; vec4 cs[4], here = texelFetch(tOldFar, h, 0); vec2 any_ = vec2(0.);
  for (int i = 0; i < 4; i++) { qs[i] = clamp(r + to * ivec2(i & 1, i >> 1), ivec2(0), most); cs[i] = texelFetch(tNew, qs[i], 0); any_ = max(any_, cs[i].ga); }
  if (max(any_.x, any_.y) < .001 && here.g <= 0.) { oAir = vec4(0.); oFar = vec4(texelFetch(tNewFar, qs[0], 0).r, 0., 7., 0.); return; }
  // What the new ones around it say: the four it lies between.
  vec2 uv = (vec2(h) + .5) / uSize; float z = farthest(h);
  vec4 guess = vec4(0.), lo = vec4(1e5), hi = vec4(0.), more = vec4(0.); float w = 1e-6, ow = 1e-5;
  for (int i = 0; i < 4; i++) {
    vec4 c = cs[i], f = texelFetch(tNewFar, qs[i], 0);
    vec2 g = vec2(qs[i] * ${SIDE} + subOf(f) - h); f.b = fract(f.b); float same = max(.001, 1. - abs(f.r - z) / (z * .08)), k = same / (.2 + dot(g, g));
    guess += c * k; w += k; more += vec4(0., f.gba) * c.a * k; ow += c.a * k;
    if (same > .3) { lo = min(lo, c); hi = max(hi, c); }
  }
  guess /= w; more /= ow; more.r = z;
  vec4 own = oAir; if (mine) more = oFar; else { oAir = guess; oFar = guess.a < .004 ? vec4(z, 0., 15., 0.) : more; oFar.b = fract(oFar.b) + 15.; }
  if (uHow == 1) return;
  // Nothing here now, but a cloud has only just left: it is that one's way one has to follow back, or it leaves a trail.
  if (more.g <= 0.) more = vec4(z, here.g, fract(here.b), here.a);
  // The wind takes the clouds along, also those in front of a wall.
  vec4 was = uWas * vec4(uAt + normalize(rayAt(uv)) * (more.g > 0. ? more.g : 700.) - uWent * more.a, 1.);
  vec2 from = was.xy / was.w * .5 + .5;
  if (was.w <= 0. || any(lessThan(from, vec2(0.))) || any(greaterThan(from, vec2(1.)))) return;
  vec4 f = texelFetch(tOldFar, ivec2(from * uSize), 0);
  // Only from where one could see as far as here.
  if (abs(log(f.r / z)) > .12 && !(more.g > 0. && min(f.r, z) > more.g * 1.25)) return;
  // Nor from another cloud, which was in front of this one or behind it: each goes its own way as the eye moves.
  float other = f.g > 0. && more.g > 0. ? smoothstep(.1, .25, abs(log(f.g / more.g))) : 0.;
  // And one that is so near that it races by has changed too much since: what is new says it all, and nobody sees that it is a little softer.
  other = max(other, smoothstep(9., 20., length((from - uv) * uSize)));
  vec4 old = crisp(tOld, from, uSize);
  // Nothing that the new ones around it know nothing of.
  if (lo.r < 1e4) { vec4 e = hi - lo + .05 + .15 * max(hi.r, max(hi.g, hi.b)); old = clamp(old, max(lo - e, 0.), hi + e); }
  old = mix(old, guess, other);
  // The new one is not put in as it is, or it would stand out among the others.
  if (mine) { oAir = mix(old, own, .75); return; }
  oAir = old; oFar = old.a < .004 ? vec4(z, 0., 0., 0.) : vec4(z, more.g, mix(fract(f.b), more.b, .5), more.a); oFar.b += min(floor(f.b) + 1. + floor(other * 8.), 15.);
}
`
/** What hangs between the clouds and the ground is soft: a sixteenth of the pixels will do, each a little further along than the next, and then all of them made even. */
const MIST = /* glsl */ `
${LOOK}
layout(location = 0) out vec4 oAir;
layout(location = 1) out vec4 oFar;
${SHAPES}${LIGHT}${AIR}
void main(){
  ivec2 h = ivec2(gl_FragCoord.xy); vec2 uv = (vec2(h) + .5) / uSize;
  ivec2 at = clamp(ivec2(((uv - .5) * OVER + .5) * uFull), ivec2(0), ivec2(uFull) - 1); float d = texelFetch(tDepth, at, 0).r, z = uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x));
  vec3 ray = rayAt(uv); float len = length(ray); ray /= len;
  float far = z > uRange.y * .5 ? 1e5 : z * len, dz = abs(ray.z) < 1e-4 ? 1e-4 : ray.z;
  // Sixteen different ones in every block of four by four.
  ivec2 q = h & 3, x = ivec2(q.x ^ q.y, q.y); float jit = (float(((x.x & 1) << 3) | ((x.y & 1) << 2) | (x.x & 2) | (x.y >> 1)) + .5) / 16.;
  air(ray, dz, far, dot(ray, uSun), jit);
  oAir = sum; oFar = vec4(z, sum.a > .002 ? far_ / sum.a : 0., flash, 1.);
}
`
/** Four neighbors in a row hold four different ones, so four of them together have no grain left. */
const EVEN = /* glsl */ `
precision highp float; uniform sampler2D tMap, tMapFar; uniform ivec2 uWay;
layout(location = 0) out vec4 oAir;
layout(location = 1) out vec4 oFar;
void main(){
  ivec2 h = ivec2(gl_FragCoord.xy), most = textureSize(tMap, 0) - 1; vec4 f = texelFetch(tMapFar, h, 0), sum = vec4(0.); vec2 g = vec2(0.); float w = 0., gw = 1e-5;
  for (int i = -2; i < 3; i++) {
    ivec2 q = clamp(h + uWay * i, ivec2(0), most); vec4 c = texelFetch(tMap, q, 0), e = texelFetch(tMapFar, q, 0);
    float k = (abs(i) == 2 ? .5 : 1.) * max(0., 1. - 3. * abs(log(e.r / f.r))); sum += c * k; w += k; g += vec2(e.g, e.b) * k * c.a; gw += k * c.a;
  }
  oAir = sum / w; oFar = vec4(f.r, g / gw, 1.);
}
`
/** Which way the picture goes as the wind blows, in blocks: the nearest cloud around counts, also a little beside it, so its edge goes along with it. One over how far off it is, and that times how much of the wind it follows. */
const LEAD = /* glsl */ `
precision highp float; uniform highp sampler2D tFar; layout(location = 0) out vec4 o;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy) * ${BLOCK} + ${BLOCK / 2}, most = textureSize(tFar, 0) - 1; vec4 near = vec4(0., 1e5, 0., 0.);
  for (int j = -4; j < 5; j++) for (int i = -4; i < 5; i++) { vec4 e = texelFetch(tFar, clamp(c + ivec2(i, j) * ${(BLOCK * 3) / 8}, ivec2(0), most), 0); if (e.g > 0. && e.g < near.g) near = e; }
  o = vec4(1., near.a, 0., 1.) / near.g;
}
`
/** The northern lights by themselves, as they are seen from here. */
const LIGHTS = /* glsl */ `
${LOOK}
layout(location = 0) out vec4 oAir;
layout(location = 1) out vec4 oFar;
uniform vec3 uAt;
vec2 slab(float z0, float z1, float dz){ float a = (z0 - uAt.z) / dz, b = (z1 - uAt.z) / dz; return vec2(max(min(a, b), 0.), max(a, b)); }
${GLOW}
void main(){
  vec3 ray = normalize(rayAt(gl_FragCoord.xy / uSize)); ivec2 q = ivec2(gl_FragCoord.xy) & 3, x = ivec2(q.x ^ q.y, q.y);
  oAir = vec4(northern(ray, abs(ray.z) < 1e-4 ? 1e-4 : ray.z, 1e5, (float(((x.x & 1) << 3) | ((x.y & 1) << 2) | (x.x & 2) | (x.y >> 1)) + .5) / 16., 60), 1.); oFar = vec4(1.);
}
`

/** Two pictures as they are now, to go on with while others work on them. */
const COPY = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D tOne, tTwo; layout(location = 0) out vec4 oOne; layout(location = 1) out vec4 oTwo;
void main(){ oOne = textureLod(tOne, vUv, 0.); oTwo = textureLod(tTwo, vUv, 0.); }
`
const SHADE = /* glsl */ `
precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform vec3 uSun; uniform float uShadeHigh;
${SHAPES}
void main(){
  vec3 p = vec3(uBox.xy + vUv / uBox.zw, uLayer[0].x), s = uSun / max(uSun.z, .12); float tau = 0., high = uShadeHigh, dt = high / 9.;
  cellId = ivec3(1 << 20); float cover = texture(uAir, vUv).r;
  for (int i = 0; i < 9; i++) {
    vec3 q = p + s * (float(i) + .5) * dt; gD = -1.;
    square(q, s, 0); heap(q, cellMid, cellA.y, cellA.z, cellA.w, cellA.x, vec2(0.), vec2(1., 0.));
    if (uLayer[0].w > .02 && i == 0) { slowly = slow(q, 0); swell = heave(q, 0); }
    if (uLayer[0].w > .02) sheet(q, 0, uSheetK.x, uLayer[0].w * smoothstep(.45, .85, cover));
    for (int g = 0; g < uGuests; g++) if (uGuestK[g].y > .02) guest(q, g);
    if (gD > -.3) tau += smoothstep(-.12, .3, gD) * dt / gU * sqrt(gFull);
  }
  // And how much of it is straight over a place: that is where rain comes from.
  float up = 0.; cellId = ivec3(1 << 20); vec3 z = vec3(0., 0., 1.);
  for (int i = 0; i < 4; i++) {
    vec3 q = p + z * (float(i) + .5) * high * .16; gD = -1.;
    square(q, z, 0); heap(q, cellMid, cellA.y, cellA.z, cellA.w, cellA.x, vec2(0.), vec2(1., 0.));
    if (uLayer[0].w > .02) sheet(q, 0, uSheetK.x, uLayer[0].w * smoothstep(.45, .85, cover));
    if (gD > -.2) up += smoothstep(-.1, .3, gD) * high * .16 / gU * sqrt(gFull);
  }
  // What comes through, and how much of that a closed sky scatters: it has thinner places but no holes, so no hard shadows while it snows.
  o = vec4(exp(-tau * 5.), .8 * smoothstep(.5, .8, cover), 1. - exp(-up * 1.6), 1.);
}
`

/** For the last pass of the picture: `c` is the color so far, `z` how far off, `sky` whether there is anything there. */
export const AIR_PARS = /* glsl */ `
uniform highp sampler2D tAir, tAirFar, tAirLead, tMist, tMistFar; uniform vec4 uAirHeat, uAirSize; uniform vec3 uAirOn; uniform vec2 uAirShift; uniform float uAirBolt; uniform mat4 uAirWas; uniform vec3 uAirWent;
${BOW_PARS}${CRISP}
/** The clouds at a place that is \`far\` off: as fine as this picture, although they are kept in a coarser one. */
vec4 cloudAt(vec2 uv, float z, float far, out vec2 about){
  vec2 p = uv * uAirSize.xy - .5, f = fract(p); ivec2 b = ivec2(floor(p)), most = ivec2(uAirSize.xy) - 1; vec4 sum = vec4(0.); float w = 0., same = 1., any_ = 0.; about = vec2(0.); vec2 g = vec2(0.);
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), q = clamp(b + o, ivec2(0), most); vec4 e = texelFetch(tAirFar, q, 0); float k = abs(1. - float(o.x) - f.x) * abs(1. - float(o.y) - f.y) + .001, r = e.r / z;
    any_ = max(any_, e.g);
    // One that looks past what is here: its cloud is either in front of this, or behind and out of sight.
    if (abs(r - 1.) > .1) { same = 0.; k *= r > 1. ? .05 : .001; if (r > 1. && e.g > far) { w += k; continue; } }
    sum += texelFetch(tAir, q, 0) * k; w += k; g += vec2(e.g, fract(e.b)) * k; about += vec2(k, 0.);
  }
  if (any_ <= 0. && same > .5) { about = vec2(0.); vec4 c = textureLod(tAir, uv, 0.); return c.g > .0005 ? c : vec4(0.); }
  about = about.x > 0. ? g / about.x : vec2(0.);
  return same > .5 ? crisp(tAir, uv, uAirSize.xy) : sum / w;
}
vec2 airWas(vec3 ray, vec2 lead){ vec4 w = uAirWas * vec4(uBowAt * lead.x + ray - uAirWent * lead.y, lead.x); return w.xy / w.w * .5 + .5; }
/** Mist and rain up to a place: from the four nearest, each cut short or drawn out to where this is. */
vec4 mistAt(vec2 uv, float z, out float flash){
  vec2 p = uv * uAirSize.zw - .5, f = fract(p); ivec2 b = ivec2(floor(p)), most = ivec2(uAirSize.zw) - 1; vec4 sum = vec4(0.); float w = 0.; flash = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), q = clamp(b + o, ivec2(0), most); vec4 v = texelFetch(tMist, q, 0), e = texelFetch(tMistFar, q, 0);
    float half_ = max(e.g * 2., .01), r = clamp(min(z / half_, 1.) / clamp(e.r / half_, .02, 1.), 0., 1.7), a = 1. - pow(max(1. - v.a, 0.), r);
    float k = (abs(1. - float(o.x) - f.x) * abs(1. - float(o.y) - f.y) + .002) / (1. + 60. * abs(log(e.r / z))); sum += vec4(v.rgb * (v.a > 1e-4 ? a / v.a : r), a) * k; w += k; flash += e.b * k;
  }
  flash /= w; return sum / w;
}
`
/** First thing in the last pass: hot air bends what is behind it. From here on `vUv` is where one really looks. */
export const AIR_IN = /* glsl */ `
vec2 hotUv = vUv;
if (uAirHeat.x > .004) {
  float hz = depthAt(vUv);
  if (hz < uRange.y * .5) {
    vec2 hp = vUv * vec2(1.8, 1.) * uAirHeat.w; float ht = uTime * 1.7;
    vec2 hw = vec2(sin(hp.y * 61. - ht * 4.1 + sin(hp.x * 23. + ht) * 1.7) + .6 * sin(hp.y * 133. - ht * 7.3 + hp.x * 41.), .5 * sin(hp.y * 87. - ht * 5.3 + sin(hp.x * 37. - ht * 1.3) * 2.));
    hotUv += hw * uAirHeat.x * smoothstep(uAirHeat.y, uAirHeat.z, hz) * .00135;
  }
}
#define vUv hotUv
`
export const AIR_OUT = /* glsl */ `
{
  vec2 inAir = (vUv - .5) / ${OVER} + .5, airUv = inAir + uAirShift / ${OVER}, about, cloudUv = airUv; float airFar = z * length(vec3((vUv * 2. - 1.) * uLens, 1.));
  // The wind has moved them since their picture was taken: what is here now, where was it then? The nearest cloud around has a say first; where that
  // one is not, it is something farther off that goes its own way. Never ask what is here in the old picture: it has gone on, and one would see it twice.
  if (uAirOn.z > .5) {
    vec3 ray = normalize(uBowFwd + uBowRight * (airUv.x * 2. - 1.) + uBowUp * (airUv.y * 2. - 1.)); vec2 lead = textureLod(tAirLead, airUv, 0.).rg; cloudUv = airWas(ray, lead);
    vec4 e = texelFetch(tAirFar, ivec2(cloudUv * uAirSize.xy), 0); vec2 own = vec2(1., e.a) / max(e.g, 1.);
    if (e.g > 0. && e.g * lead.x > 1.15) { vec2 to = airWas(ray, own); if (distance(to * uAirSize.xy, cloudUv * uAirSize.xy) > .4) { vec4 f = texelFetch(tAirFar, ivec2(to * uAirSize.xy), 0); if (f.g > e.g * .87) { cloudUv = to; e = f; } } }
    // Something stood in front of it then: what is right beside that will do, or a tower and a plane would have a rim of open sky.
    if (e.r < z * .9) { cloudUv = airUv; bool found = texelFetch(tAirFar, ivec2(airUv * uAirSize.xy), 0).r > z * .9;
      for (int i = 0; i < 32 && !found; i++) { float a = float(i) * .7853982 + float(i / 8) * .39; vec2 to = airUv + vec2(cos(a), sin(a)) * exp2(float(i / 8) + 1.6) / uAirSize.xy; if (texelFetch(tAirFar, clamp(ivec2(to * uAirSize.xy), ivec2(0), ivec2(uAirSize.xy) - 1), 0).r > z * .9) { cloudUv = to; found = true; } } }
  }
  vec4 air = cloudAt(cloudUv, z, sky ? 1e5 : airFar, about); float lit = about.y;
  if (uAirOn.x > .5) { float f; vec4 m = mistAt(airUv, z, f); lit += f; air = uAirOn.y > .5 ? air + m * (1. - air.a) : m + air * (1. - m.a); if (about.x <= 0.) about.x = 1e5; }
  vec4 arc = uBowSee.z > .003 ? bow(inAir, sky ? 1e5 : airFar, air.a, about.x > 0. ? about.x : 1e5) : vec4(0.);
  // Smoke and sparks have no depth. Where there is only sky behind them, they are in front of its clouds: see motes/motes.ts.
  if (sky) { float front = 1. - clamp(abs(raw.a - 1.), 0., 1.); air *= front; arc *= front; }
  if (max(air.a, max(air.r, air.g)) > .001) {
    // Lightning lights them from inside.
    if (uAirBolt > 0.) air.rgb += vec3(.8, .92, 1.3) * uAirBolt * lit;
    c = c * (1. - air.a) + air.rgb;
    // While one moves they go another way than the open sky behind them, which is all resolve.ts knows of: what it has kept of them is not worth much.
    if (uAirOn.z < .5) raw.a = min(raw.a, 1. - .34 * air.a);
  }
  c = c * (1. - arc.a) + arc.rgb;
}
`

const v_ = new Vector3()
/** Ground level where there is no ground. */
const NOWHERE = -9000
/** So far beside the part one still knows how far it is. */
const AROUND = 44
/** Which clouds stand about over the city on any day, small ones first. */
const SLOTS = [5, 3, 4, 1, 2, 0, 6]
/** Which pixel of a block of nine is looked at, turn by turn: any few in a row are spread over all of it. */
const TURNS = [
  [1, 1],
  [0, 0],
  [2, 2],
  [2, 0],
  [0, 2],
  [1, 0],
  [1, 2],
  [0, 1],
  [2, 1],
]
/** So many rows of pixels the clouds have at most: they are soft enough to be made larger. */
const ROWS = 900

export class Volume {
  private readonly quad: Mesh
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  readonly bakery = new Bakery()
  readonly ceiling = new Ceiling()
  /** Who is on up there. */
  readonly stage: Stage
  readonly cells: Cells
  readonly picture: SkyPicture
  readonly glow: Glow
  private readonly puff: WebGL3DRenderTarget
  private readonly seen: WebGLRenderTarget
  /** The picture of the clouds, and the one before it. */
  private readonly kept: [WebGLRenderTarget, WebGLRenderTarget]
  /** Mist and rain, and room to even them out; and the northern lights. */
  private readonly mist: [WebGLRenderTarget, WebGLRenderTarget]
  private readonly north: [WebGLRenderTarget, WebGLRenderTarget]
  private readonly lead: WebGLRenderTarget
  /** The shadows of the clouds and the weather as they were when the picture was begun. */
  private readonly begun: WebGLRenderTarget
  private readonly shade: WebGLRenderTarget
  private lie: DataTexture
  private readonly mPuff
  private readonly mMarch
  private readonly mSettle
  private readonly mShade: ShaderMaterial
  private readonly mMist
  private readonly mEven
  private readonly mNorth
  private readonly mLead
  private readonly mCopy: ShaderMaterial
  private made = false
  private turn = 0
  private frame = 0
  private w = 0
  private h = 0
  /** For the last pass: see AIR_OUT. */
  readonly out = {
    tAir: { value: null as Texture | null },
    tAirFar: { value: null as Texture | null },
    tAirLead: { value: null as Texture | null },
    tMist: { value: null as Texture | null },
    tMistFar: { value: null as Texture | null },
    uAirBolt: { value: 0 },
    /** Pixels of the clouds and of the mist; whether there is any mist, whether it is behind the clouds, and whether the wind has blown since; and how far this picture is off its place. */
    uAirSize: { value: new Vector4(4, 4, 4, 4) },
    uAirOn: { value: new Vector3() },
    uAirShift: { value: new Vector2() },
    uAirWas: { value: new Matrix4() },
    uAirWent: { value: new Vector3() },
    /** How hot, from where to where it grows, and how fine it is. */
    uAirHeat: { value: new Vector4(0, 20, 90, 1) },
    /** Where the rainbow stands and how strong it is; how large it is, how wide its band, and how far down its legs go; the way to it from here and how much of it there is to see. See bow.ts. */
    uBow: { value: new Vector4() },
    uBowSize: { value: new Vector4(1, 0.1, 1, 0) },
    uBowSee: { value: new Vector3() },
    uBowLight: { value: new Vector3() },
    uBowAt: { value: new Vector3() },
    uBowFwd: { value: new Vector3() },
    uBowRight: { value: new Vector3() },
    uBowUp: { value: new Vector3() },
  }
  /** Bolt of lightning: where it is and how bright. */
  readonly bolt = new Vector4(0, 0, 0, 0)
  readonly drift = new Vector3()
  private readonly go: [Vector3, Vector3] = [new Vector3(), new Vector3()]
  private readonly layers: Array<Layer>
  /** Where the storm stands, how wide it is and how far it has grown. */
  readonly storm: Vector4
  private readonly mid: Vector3
  readonly u
  /** What the picture of the frame before was taken with. */
  private readonly was = { at: new Vector3(), to: new Vector3(), fresh: true }
  /** Where the clouds stood when the picture that is being made was begun, and from where it is seen. */
  private readonly ref = { drift: new Vector3(), view: new Matrix4() }
  /** The same for the picture that is shown, and how many of its nine turns the next one has had. */
  private readonly shown = { drift: new Vector3(), view: new Matrix4() }
  private done = 0
  /** How long the clouds in the squares have not been looked after. */
  private owed = 0
  /** The view was another one just before, too. */
  private jumped = false
  readonly uniforms: Uniforms
  readonly weather: Weather
  readonly min: Vector3
  readonly max: Vector3
  constructor(uniforms: Uniforms, weather: Weather, min: Vector3, max: Vector3) {
    this.uniforms = uniforms
    this.weather = weather
    this.min = min
    this.max = max
    const u = uniforms
    const size = max.clone().sub(min)
    const mid = (this.mid = min.clone().add(max).multiplyScalar(0.5))
    const long = Math.max(size.x, size.y)
    this.base = max.z + Math.max(34, long * 0.15)
    // Wide enough to be a cloud over a city, and never wider than a good part of it.
    const cell = Math.min(176, Math.max(104, long * 0.64))
    this.thick = cell * 0.62
    this.lie = new DataTexture(new Uint16Array(4 * 4 * 2), 4, 4, RGFormat, HalfFloatType)
    const foot = min.z - 16 - cell * 0.5
    this.layers = [
      {
        k: new Vector4(this.base, cell, cell / 11, 0),
        go: this.go[0],
        slots: SLOTS,
        lift: 0,
        many: (c) => smooth(0, 0.8, c) * 0.98,
        tall: (t) => 0.62 + 0.5 * t,
      },
      {
        k: new Vector4(foot, cell * 1.12, cell / 9, 0),
        go: this.go[1],
        slots: [4, 5, 3, 1, 2, 0, 6],
        lift: size.z * 0.8 + 30,
        many: (c) => 0.2 + 0.5 * c,
        tall: (t) => 0.9 + 0.15 * t,
      },
    ]
    this.cells = new Cells(this.layers)
    this.stage = new Stage(
      Math.floor(Math.random() * 997),
      mid,
      long * 0.5,
      this.base,
      cell,
      (slot, angle) => this.bakery.turn(slot, angle),
      ({ guests, slots, lid }) =>
        this.bakery.has(
          [...(guests ?? []).map((g) => SLOT[g.shape]), ...(slots ?? []).map((q) => SLOT[q])],
          [LID[lid ?? 'deck']],
        ),
    )
    this.storm = this.stage.storm
    this.shade = new WebGLRenderTarget(256, 256, {
      format: RGBAFormat,
      type: UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
    })
    u.uCloud.value = this.shade.texture
    const share = {
      ...this.bakery.out,
      uCells2: { value: this.cells.map as Texture },
      uAir: { value: weather.air as Texture },
      uMore: { value: weather.more as Texture },
      uBox: { value: weather.box },
      uLayer: { value: this.layers.map((l) => l.k) },
      uGo: { value: this.go },
      uTower: { value: new Vector4(mid.x, mid.y, this.base, cell * 2.5) },
      uSheetK: { value: new Vector4(0, 2, 0, 0) },
      uShadeHigh: { value: this.thick },
      uSun: { value: new Vector3(0, 0, 1) },
      uTime: u.uTime,
      uSkyTop: u.uSkyTop,
      uSkyLow: u.uSkyLow,
      uSkyGlow: u.uSkyGlow,
      uDomeSun: u.uDomeSun,
      uDomeLow: u.uDomeLow,
      uAtmo: u.uAtmo,
      uAtmoK: u.uAtmoK,
      uNight: u.uNight,
      uKey: { value: new Vector3() },
      uFill: { value: new Vector3() },
      uBack: { value: new Vector3() },
      uTown: { value: new Vector3() },
      uMid: { value: mid },
      uBolt: { value: this.bolt },
      uHazy: { value: new Vector4(820, 1.7, long * 0.6, this.thick * 1.12) },
      uCloud: u.uCloud,
      uPx: { value: 0.0007 },
      uSoft: { value: 2.6 },
      uGuest: { value: this.stage.at },
      uGuestK: { value: this.stage.who },
      uGuests: { value: 0 },
      uCeiling: { value: this.ceiling.texture },
      uIce: { value: this.stage.ice },
      uIceAt: { value: new Vector4(this.base + cell * 3.2, 1 / (cell * 3.4), 0, 0) },
      uHole: { value: this.stage.hole },
      uShine: { value: new Vector3() },
      uUnder: { value: foot + size.z * 0.8 + 30 + cell * 0.72 },
    }
    this.glow = new Glow(u, mid, this.base, long * 0.5)
    this.u = {
      ...share,
      uBeam: { value: 0 },
      uDusty: { value: 0 },
      uPuff: { value: null as Texture | null },
      uLie: { value: this.lie as Texture },
      uLieBox: {
        value: new Vector4(min.x - AROUND, min.y - AROUND, 1 / (size.x + AROUND * 2), 1 / (size.y + AROUND * 2)),
      },
      uWind: { value: new Vector4() },
      uDrift: { value: this.drift },
      uRound: { value: weather.box.z !== 0 ? 0.62 / weather.box.z : 400 },
      tDepth: { value: null as Texture | null },
      uRange: { value: new Vector2(1, 100) },
      uFull: { value: new Vector2(4, 4) },
      uSize: { value: new Vector2(4, 4) },
      uSub: { value: new Vector2() },
      tGlow: { value: null as Texture | null },
      uGlowing: { value: 0 },
      uAt: { value: new Vector3() },
      uFwd: { value: new Vector3() },
      uRight: { value: new Vector3() },
      uUp: { value: new Vector3() },
      uCut: { value: new Vector4(0, size.x * 0.5 + 60, size.y * 0.5 + 60, 0) },
      uLow: { value: min },
      uHigh: { value: max },
      uFar: { value: 0 },
      uThin: { value: 1 },
      uAbove: { value: 1 },
      uTint: { value: new Vector3(1, 1, 1) },
      uShade: { value: new Vector3(0.6, 0.65, 0.75) },
      uDust: { value: new Vector3(0.75, 0.6, 0.42) },
      uMist: { value: new Vector3(0.5, 0.75, 0.62) },
      uHalo: { value: new Vector3() },
    }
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
    this.mPuff = pass(
      `precision highp float; in vec2 vUv; out vec4 o; uniform float uZ; ${NOISE3}
      float fbm(vec3 p, int n){ return worley(p, n) * .625 + worley(p, n * 2) * .25 + worley(p, n * 4) * .125; }
      void main(){ vec3 p = vec3(vUv, uZ);
        float soft = perlin(p, 4) * .6 + perlin(p, 8) * .3 + perlin(p, 16) * .15;
        float heap = fbm(p, 4);
        // Billows: cauliflower where it is thick, wisps where it is thin.
        float r = clamp((soft * .9 + .5 - (1. - heap) * .55) / (1. - (1. - heap) * .55), 0., 1.);
        o = vec4(clamp(r * .75 + heap * .3, 0., 1.), 1. - fbm(p + .3, 8), clamp(.5 + perlin(p, 6) * .8 + perlin(p, 13) * .4, 0., 1.), 1.); }`,
      { uZ: { value: 0 } },
    )
    // They are looked at as everything was when their picture was begun: see `hold`.
    this.mMarch = pass(
      MARCH,
      twinAll({
        ...this.u,
        tOldFar: { value: null as Texture | null },
        uWas: { value: new Matrix4() },
        uWent: { value: new Vector3() },
        uBeat: { value: 0 },
      }),
    )
    const { tDepth, uRange, uFull, uSize, uAt, uFwd, uRight, uUp } = this.u
    this.mSettle = pass(SETTLE, {
      tDepth,
      uRange,
      uFull,
      uSize,
      uAt,
      uFwd,
      uRight,
      uUp,
      tNew: { value: null as Texture | null },
      tNewFar: { value: null as Texture | null },
      tOld: { value: null as Texture | null },
      tOldFar: { value: null as Texture | null },
      uWas: { value: new Matrix4() },
      uWent: { value: new Vector3() },
      uHow: { value: 1 },
    })
    this.mMist = pass(MIST, { ...this.u, uSize: { value: new Vector2(4, 4) } })
    this.mEven = pass(EVEN, {
      tMap: { value: null as Texture | null },
      tMapFar: { value: null as Texture | null },
      uWay: { value: new Vector2(1, 0) },
    })
    this.mLead = pass(LEAD, { tFar: { value: null as Texture | null } })
    this.mCopy = pass(COPY, { tOne: { value: this.shade.texture }, tTwo: { value: weather.air } })
    this.mNorth = pass(LIGHTS, {
      tDepth,
      uRange,
      uFull,
      uSize: { value: new Vector2(4, 4) },
      uAt,
      uFwd,
      uRight,
      uUp,
      ...this.glow.out,
    })
    const { uCloud: _, uCeiling: __, ...rest } = share
    this.mShade = pass(SHADE, { ...rest, uAt: { value: new Vector3() }, uCut: { value: new Vector4() } })
    // From the middle of the part, a little over its top.
    this.picture = new SkyPicture(
      u,
      {
        ...share,
        uAt: { value: new Vector3(mid.x, mid.y, max.z + 2) },
        uCut: { value: new Vector4() },
        uPx: { value: 0.0123 },
        ...this.glow.out,
      },
      `const int STEPS = 36; ${SHAPES}${LIGHT}${WALK}${CEILING}${GLOW}`,
      'float dz = abs(d.z) < 1e-4 ? 1e-4 : d.z, mu = dot(d, uSun); above(d, dz, 1e5, mu); below(d, dz, 1e5, mu); ceiling(d, 1e5, mu); c = (hazeDome(d) + northern(d, dz, 1e5, .5, 20)) * left + sum.rgb;',
    )
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.mMarch)
    this.quad.frustumCulled = false
    this.puff = new WebGL3DRenderTarget(PUFF, PUFF, PUFF, {
      depthBuffer: false,
      format: RGBAFormat,
      type: UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
    })
    const t = this.puff.texture
    t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
    const two = () => {
      const r = new WebGLRenderTarget(4, 4, {
        count: 2,
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      })
      r.textures[1]!.minFilter = r.textures[1]!.magFilter = NearestFilter
      return r
    }
    this.seen = two()
    this.kept = [two(), two()]
    this.mist = [two(), two()]
    this.north = [two(), two()]
    this.begun = new WebGLRenderTarget(256, 256, {
      count: 2,
      format: RGBAFormat,
      type: UnsignedByteType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
    })
    this.lead = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      format: RGFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      generateMipmaps: false,
    })
    this.out.tAirLead.value = this.lead.texture
    this.u.uPuff.value = t
    u.uCloudBox.value.copy(weather.box)
    u.uCloudZ.value = this.base
    // The rainbow is drawn in the last pass.
    const o = this.out
    o.uBowAt = this.u.uAt
    o.uBowFwd = this.u.uFwd
    o.uBowRight = this.u.uRight
    o.uBowUp = this.u.uUp
    // Large enough that both its legs come down beside the part and not on it.
    this.wide = Math.hypot(max.x - min.x, max.y - min.y)
    o.uBowSize.value.set(this.wide * 0.95, 0.13, this.wide * 0.5, 0)
  }
  /** From corner to corner of the part. */
  private readonly wide: number
  /** Puts up the rainbow: `sun` is where the sun is, `on` how strong it is. */
  arch(sun: Vector3, on: number) {
    const far = (this.wide * 1.55) / Math.max(1e-3, Math.hypot(sun.x, sun.y))
    this.out.uBow.value.set(this.mid.x - sun.x * far, this.mid.y - sun.y * far, this.max.z - this.wide * 0.12, on)
  }
  /** How much of it one sees from here. Everything in this changes slowly with the place of the eye, and not at all with where it looks. */
  private seeArch(at: Vector3) {
    const {
      uBow: { value: b },
      uBowSee: { value: to },
    } = this.out
    const [x, y] = [b.x - at.x, b.y - at.y]
    const off = Math.max(1e-3, Math.hypot(x, y))
    const away = or(Math.hypot(b.x - this.mid.x, b.y - this.mid.y), 1)
    const ahead = (x * (b.x - this.mid.x) + y * (b.y - this.mid.y)) / (off * away)
    const down = (at.z - b.z) / Math.hypot(off, at.z - b.z)
    to.set(
      x / off,
      y / off,
      b.w * smooth(-0.05, 0.45, ahead) * smooth(0.45, 0.95, off / this.wide) * (1 - smooth(0.6, 0.85, down)),
    )
  }
  /** Under them, and how thick they are at most. */
  readonly base: number
  readonly thick: number;

  /** The lie of the land, a cell every two units: how high the ground is, and how deep a bowl it is the bottom of. Beside the part: how high its edge is, and less than nothing: how far off. */
  *survey(height: (x: number, y: number) => number): Steps {
    const { min, max } = this
    const [w, d] = [max.x - min.x + AROUND * 2, max.y - min.y + AROUND * 2]
    const c = Math.max(1.6, Math.max(w, d) / 150)
    const [nx, ny] = [Math.ceil(w / c), Math.ceil(d / c)]
    const n = nx * ny
    const floor = new Float32Array(n)
    for (let j = 0; j < ny; j++) {
      yield
      for (let i = 0; i < nx; i++) {
        let low = Infinity
        for (const [a, b] of [
          [0.5, 0.5],
          [0.2, 0.2],
          [0.8, 0.2],
          [0.2, 0.8],
          [0.8, 0.8],
        ] as const) {
          const z = height(min.x - AROUND + ((i + a) / nx) * w, min.y - AROUND + ((j + b) / ny) * d)
          low = Math.min(low, Number.isFinite(z) ? z : NOWHERE)
        }
        floor[i + nx * j] = low
      }
    }
    // Pour in water until it runs over the edge: how deep it gets is how deep the bowl is.
    const fill = new Float32Array(n).fill(Infinity)
    for (let i = 0; i < n; i++) {
      if (i % nx === 0 || i % nx === nx - 1 || i < nx || i >= n - nx) {
        fill[i] = floor[i]!
      }
    }
    for (let round = 0, more = true; more && round < 60; round++) {
      more = false
      yield
      const look = (i: number) => {
        if (fill[i]! <= floor[i]!) {
          return
        }
        for (const q of [i - 1, i + 1, i - nx, i + nx]) {
          const v = Math.max(floor[i]!, fill[q] ?? Infinity)
          if (v < fill[i]! - 0.01) {
            fill[i] = v
            more = true
          }
        }
      }
      for (let i = 0; i < n; i++) {
        look(i)
      }
      for (let i = n - 1; i >= 0; i--) {
        look(i)
      }
    }
    // Beside it: the nearest edge, passed on from cell to cell, there and back.
    const edge = floor.map((v) => v)
    const off = floor.map((v) => (v === NOWHERE ? 1e4 : 0))
    for (let pass = 0; pass < 2; pass++) {
      for (let q = 0; q < n; q++) {
        const at = pass !== 0 ? n - 1 - q : q
        const back = pass !== 0 ? -1 : 1
        const i = at % nx
        for (const [x, y] of [
          [-1, 0],
          [0, -1],
          [-1, -1],
          [1, -1],
        ] as const) {
          const [u, o] = [i + x * back, at + x * back + y * back * nx]
          if (u < 0 || u >= nx || o < 0 || o >= n) {
            continue
          }
          const v = off[o]! + c * Math.hypot(x, y)
          if (v < off[at]!) {
            off[at] = v
            edge[at] = edge[o]!
          }
        }
      }
    }
    yield
    const data = new Uint16Array(n * 2)
    // Smoothed, or the fog would have steps.
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (i === 0 && j % 16 === 15) {
          yield
        }
        let [a, b, k] = [0, 0, 0]
        for (let v = -1; v <= 1; v++) {
          for (let u = -1; u <= 1; u++) {
            const q = Math.min(nx - 1, Math.max(0, i + u)) + nx * Math.min(ny - 1, Math.max(0, j + v))
            if (Math.abs(floor[q]! - floor[i + nx * j]!) > 4) {
              continue
            }
            a += floor[q]!
            b += Math.min(46, Math.max(0, fill[q]! - floor[q]!))
            k++
          }
        }
        if (floor[i + nx * j] === NOWHERE) {
          const q = i + nx * j
          data[q * 2] = DataUtils.toHalfFloat(edge[q]!)
          data[q * 2 + 1] = DataUtils.toHalfFloat(-Math.min(500, off[q]!))
          continue
        }
        data[(i + nx * j) * 2] = DataUtils.toHalfFloat(a / k)
        data[(i + nx * j) * 2 + 1] = DataUtils.toHalfFloat((b / k) * 0.82)
      }
    }
    this.lie.dispose()
    this.lie = new DataTexture(data, nx, ny, RGFormat, HalfFloatType)
    this.lie.minFilter = this.lie.magFilter = LinearFilter
    this.lie.needsUpdate = true
    this.u.uLie.value = this.lie
  }

  private draw(
    gl: WebGLRenderer,
    m: ShaderMaterial,
    to: WebGLRenderTarget | WebGL3DRenderTarget,
    layer = 0,
    over = false,
  ) {
    this.quad.material = m
    gl.setRenderTarget(to, layer)
    const { autoClear } = gl
    gl.autoClear = !over
    gl.render(this.quad, this.eye)
    gl.autoClear = autoClear
  }
  /** Takes the pattern of four by four out of a picture. */
  private even(gl: WebGLRenderer, pair: [WebGLRenderTarget, WebGLRenderTarget]) {
    const e = this.mEven.uniforms
    const ways: Array<[number, number]> = [
      [1, 0],
      [0, 1],
    ]
    for (const [a, b] of ways) {
      e.uWay.value.set(a, b)
      e.tMap.value = pair[0].textures[0]!
      e.tMapFar.value = pair[0].textures[1]!
      this.draw(gl, this.mEven, pair[1])
      pair.reverse()
    }
  }
  compile(gl: WebGLRenderer) {
    const jobs: Array<[ShaderMaterial, WebGLRenderTarget]> = [
      [this.mPuff, this.puff],
      [this.mMarch, this.seen],
      [this.mSettle, this.kept[0]],
      [this.mShade, this.shade],
      [this.mMist, this.mist[0]],
      [this.mEven, this.mist[1]],
      [this.mNorth, this.north[0]],
      [this.mLead, this.lead],
      [this.mCopy, this.begun],
    ]
    return [
      ...this.bakery.compile(gl),
      this.ceiling.compile(gl),
      this.picture.compile(gl),
      this.glow.compile(gl),
      ...jobs.map(([m, to]) => {
        gl.setRenderTarget(to)
        return gl.compileAsync(new Mesh(this.quad.geometry, m), this.eye)
      }),
    ]
  }
  /** Everything that is only made once, slice by slice. */
  *warm(gl: WebGLRenderer): Steps {
    if (this.made) {
      return
    }
    for (let i = 0; i < PUFF; i++) {
      this.mPuff.uniforms.uZ.value = (i + 0.5) / PUFF
      this.draw(gl, this.mPuff, this.puff, i)
      if (i % 8 === 7) {
        yield
      }
    }
    yield* this.bakery.bake(gl)
    yield* this.ceiling.draw(gl)
    this.made = true
    this.bakery.keep(SLOTS, [LID.deck, LID.sea])
    this.bakery.light(gl, this.u.uSun.value, true)
    yield
    this.draw(gl, this.mShade, this.shade)
    yield
    this.resize(16, 16)
    this.draw(gl, this.mMarch, this.seen)
    yield
    this.draw(gl, this.mSettle, this.kept[1])
    this.draw(gl, this.mMist, this.mist[0])
    this.draw(gl, this.mEven, this.mist[1])
    this.draw(gl, this.mNorth, this.north[0])
    this.draw(gl, this.mLead, this.lead)
    this.draw(gl, this.mCopy, this.begun)
    yield
    this.glow.update(gl)
    this.picture.update(gl, true)
    yield
  }
  /** `w` and `h`: of the picture this is for. */
  private resize(w: number, h: number) {
    this.u.uFull.value.set(w, h)
    if (w === this.w && h === this.h) {
      return
    }
    this.w = w
    this.h = h
    const small = Math.min(1, ROWS / h)
    const [x, y] = [Math.round(w * small), Math.round(h * small)]
    const [a, b] = [Math.ceil(x / 4), Math.ceil(y / 4)]
    this.u.uSize.value.set(x, y)
    this.seen.setSize(Math.ceil(x / SIDE), Math.ceil(y / SIDE))
    for (const t of this.kept) {
      t.setSize(x, y)
    }
    for (const t of this.mist) {
      t.setSize(a, b)
    }
    const [c, d] = [Math.ceil(x / 3), Math.ceil(y / 3)]
    for (const t of this.north) {
      t.setSize(c, d)
    }
    this.lead.setSize(Math.ceil(x / BLOCK), Math.ceil(y / BLOCK))
    this.mMist.uniforms.uSize.value.set(a, b)
    this.mNorth.uniforms.uSize.value.set(c, d)
    this.out.uAirSize.value.set(x, y, a, b)
    this.was.fresh = true
  }
  private readonly basis = new Matrix4()
  private readonly clear = (n: number, x: number, y: number, wide: number, lift: number) => {
    const { uCut } = this.u
    // Nothing floats through the part, or stands inside a storm.
    if (n === 0) {
      // Seen from above, none of them is in front of the city.
      return (
        this.stage.room(x, y) *
        (1 - 0.9 * smooth(0.3, 0.9, this.layers[0]!.k.w)) *
        (1 -
          uCut.value.x *
            (1 -
              smooth(
                0.8,
                1.25,
                Math.hypot(
                  (x - this.mid.x) / (uCut.value.y + wide * 0.3),
                  (y - this.mid.y) / (uCut.value.z + wide * 0.3),
                ),
              )))
      )
    }
    if (lift < 12) {
      return 1
    }
    const gap = Math.max(this.min.x - x, x - this.max.x, this.min.y - y, y - this.max.y) - wide * 0.45
    return smooth(4, 40, gap)
  }
  private readonly ask = (x: number, y: number) => this.weather.over(x, y)
  /** `sun`: where the light comes from. `far`: 0 in the streets, 1 when the whole part is in view. `focus`: what you look at. */
  update(gl: WebGLRenderer, dt: number, sun: Vector3, far: number, eye: Vector3, focus: Vector3, now: boolean) {
    const { u, weather, layers, uniforms: city } = this
    const away = (this.away = eye.distanceTo(focus))
    const cut = eye.distanceTo(this.seat) > 6 + away * 0.25
    this.seat.copy(eye)
    // The further off you are, the more of it is in between: it would be a wall.
    u.uThin.value = Math.min(1, Math.max(0.14, 38 / Math.max(1, away)))
    const g = weather.gale
    const v = 1.1 + g.z * 7
    this.drift.x += g.x * v * dt
    this.drift.y += g.y * v * dt
    this.go[0].copy(this.drift)
    this.go[1].copy(this.drift).multiplyScalar(0.55)
    u.uWind.value.set(g.x * g.z, g.y * g.z, 0, 0)
    u.uSun.value.copy(sun)
    u.uFar.value = far
    const p = weather.part
    const m = weather.mean
    u.uBeam.value = this.beam
    u.uDusty.value = p.dust > 0.04 ? 1 : 0
    this.out.uAirOn.value.x =
      this.beam + p.rain + p.snow + p.chips + p.fog + p.dust + m.fall + m.fog + m.dust + m.chips + this.storm.w > 0.004
        ? 1
        : 0
    // A closed sky is one sheet; so is what lies under the city when the air is wet.
    const ease = now ? 1 : 1 - Math.exp(-dt * 0.5)
    layers[0]!.k.w += (smooth(0.55, 0.86, m.cover) * (1 - (this.stage.cast.open ?? 0)) - layers[0]!.k.w) * ease
    layers[1]!.k.w += (this.sea - layers[1]!.k.w) * ease
    // One does not see as far through wet air, unless one is over it.
    u.uHazy.value.x = 820 - 330 * layers[0]!.k.w * smooth(this.base + 70, this.base + 10, eye.z)
    // Looking down on the city from over the clouds: they give way.
    const way =
      smooth(this.base + 8, this.base - 12, focus.z) * smooth(this.base - 10, this.base + 30, eye.z) - u.uCut.value.x
    this.swell = Math.min(1, Math.abs(way) * 12)
    u.uCut.value.x += way * (now || cut ? 1 : 1 - Math.exp(-dt * 0.45))
    this.brew(dt, sun, eye, now)
    // Never while a picture of them is only half done.
    this.owed += dt
    if (now || cut || this.done === 0) {
      this.cells.update(this.owed, this.mid.x, this.mid.y, this.ask, this.clear, now, cut)
      this.owed = 0
    }
    // Light: straight from the sun, from the open sky, and back from everything below.
    const day = city.uAmbUp.value
    const low = city.uSkyLow.value
    u.uKey.value.setFromColor(city.uSunCol.value).multiplyScalar(0.62)
    u.uFill.value.setFromColor(day).multiplyScalar(0.44).add(v_.setFromColor(city.uSkyTop.value).multiplyScalar(0.46))
    u.uBack.value
      .setFromColor(low)
      .multiplyScalar(0.07)
      .add(v_.setFromColor(city.uSkyTop.value).multiplyScalar(0.3))
      .add(v_.setFromColor(city.uAmbDown.value).multiplyScalar(0.06))
    {
      const lamp = city.uLampCol.value,
        gray = (lamp.r + lamp.g + lamp.b) * 0.15
      u.uTown.value
        .setFromColor(lamp)
        .multiplyScalar(0.55)
        .addScalar(gray)
        .multiplyScalar(0.075 * city.uLit.value)
    }
    if (!this.made) {
      return
    }
    this.bakery.more(gl, now ? 1 : 2.5)
    this.bakery.keep([...layers.flatMap((l) => l.slots), ...this.stage.slots], [LID.deck, LID.sea, LID[this.sag]])
    this.bakery.light(gl, sun, now, this.done > 0)
    // Shadows of clouds are soft and slow: an eighth of them each frame will do.
    this.shade.scissorTest = !now
    this.shade.scissor.set(0, (this.turn++ % 8) * 32, 256, 32)
    this.draw(gl, this.mShade, this.shade)
    if (this.glow.out.uGlow.value.x > 0.003 && (now || this.turn % 2 !== 0)) {
      this.glow.update(gl)
    }
    this.picture.update(gl, now)
    if (now) {
      this.was.fresh = true
    }
  }
  private brew(dt: number, sun: Vector3, eye: Vector3, now: boolean) {
    const { stage, storm, u, weather, cells, layers } = this
    const over = must(layers[0], 'first layer')
    if (stage.update(dt, weather.now, weather.round, weather.passed, sun, weather.gale, now)) {
      const { slots, streets, many } = stage.cast
      const next = slots?.map((q) => SLOT[q]) ?? SLOTS
      if (String(next) !== String(over.slots) || !!streets !== !!over.streets) {
        over.slots = next
        over.streets = streets
        cells.recast(0)
      }
      over.more = many
    }
    u.uGuests.value = Math.min(GUESTS, stage.count)
    if (storm.w > 0) {
      u.uTower.value.set(storm.x, storm.y, this.base, storm.z * swollen(storm.w))
    }
    u.uSheetK.value.w = storm.w
    u.uIceAt.value.z = -this.drift.x * 0.5 * u.uIceAt.value.y
    u.uIceAt.value.w = -this.drift.y * 0.5 * u.uIceAt.value.y
    // What is so high up is still in the sun when the streets are dark.
    u.uShine.value.setFromColor(this.uniforms.uSkyGlow.value).multiplyScalar(0.3)
    // From above a ceiling is like any other: one gets there through the cloud and never sees it change.
    if (now || over.k.w < 0.05) {
      this.sag = stage.lid
    }
    const lid = eye.z < this.base + 24 ? this.sag : 'deck'
    u.uSheetK.value.x = LID[lid]
    over.k.z = over.k.y / LID_WIDE[lid]
  }
  private sag: Lid = 'deck'
  /** How much of the light one sees on its way through the air. */
  beam = 0
  /** How closed the sea of clouds under the part is. */
  sea = 0
  render(gl: WebGLRenderer, camera: PerspectiveCamera, depth: Texture | null, w: number, h: number) {
    const { u, was } = this
    this.resize(w, h)
    const lens = Math.tan((camera.fov * Math.PI) / 360)
    u.tDepth.value = depth
    u.uRange.value.set(camera.near, camera.far)
    u.uAt.value.copy(camera.position)
    u.uAbove.value = 0.5 + Math.min(0.5, Math.max(-0.5, (camera.position.z - this.base) / 90))
    this.basis.extractRotation(camera.matrixWorld)
    // As wide as the camera has it, not as the picture has it, whose size is rounded: or whatever is taken over from the last picture creeps to the middle.
    u.uRight.value.setFromMatrixColumn(this.basis, 0).multiplyScalar(lens * camera.aspect * OVER)
    u.uUp.value.setFromMatrixColumn(this.basis, 1).multiplyScalar(lens * OVER)
    u.uFwd.value.setFromMatrixColumn(this.basis, 2).negate()
    this.out.uAirBolt.value = this.bolt.w
    this.out.uAirOn.value.y = u.uAbove.value > 0.5 ? 1 : 0
    this.seeArch(camera.position)
    u.uPx.value = (2 * lens * OVER) / u.uSize.value.y
    // The view has cut to another place: nothing of before is any good, so all of it is looked at anew.
    const jump =
      was.fresh || was.to.dot(u.uFwd.value) < 0.94 || was.at.distanceTo(camera.position) > 6 + this.away * 0.25
    const s = this.mSettle.uniforms
    // Whoever draws the picture may shift it by a part of a pixel: the clouds stay where they are, and the last pass looks for them there.
    const shifted = camera.projectionMatrix.elements
    this.out.uAirShift.value.set(shifted[8] / 2, shifted[9] / 2)
    p_.copy(camera.projectionMatrix)
    p_.elements[8] = p_.elements[9] = 0
    p_.elements[0] /= OVER
    p_.elements[5] /= OVER
    const now = m_.multiplyMatrices(p_, camera.matrixWorldInverse)
    const pixels = u.uSize.value.y / (2 * lens * OVER)
    const turned =
      (was.to.angleTo(u.uFwd.value) + was.at.distanceTo(camera.position) / Math.max(20, this.away)) * pixels
    was.at.copy(camera.position)
    was.to.copy(u.uFwd.value)
    was.fresh = false
    // While the eye stands still a new picture is made behind the one that is shown, all of it for one moment, and shown when it is
    // complete. Until then the old one is moved on as the wind blows. Otherwise there would always be some pixels newer than the others.
    const stay = !jump && turned < 0.02 && this.swell < 0.02 && this.bolt.w === 0
    this.calm = stay ? this.calm + 1 : 0
    const { ref, shown } = this
    if (!stay || this.done === 0) {
      this.hold()
      if (stay) {
        this.draw(gl, this.mCopy, this.begun)
        const m = this.mMarch.uniforms
        m.uCloud.value = this.begun.textures[0]!
        m.uAir.value = this.begun.textures[1]!
      }
      ref.drift.copy(this.drift)
      ref.view.copy(now)
    }
    if (!stay) {
      this.done = 0
    }
    // Then every other frame is enough, and in the ones between it is the turn of the mist.
    const slow = this.calm > 12 && this.calm % 2 === 0
    if (!slow) {
      if (this.glow.out.uGlow.value.x > 0.003) {
        this.draw(gl, this.mNorth, this.north[0])
        this.even(gl, this.north)
        u.tGlow.value = this.north[0].textures[0]!
      }
      u.uGlowing.value = this.glow.out.uGlow.value.x > 0.003 ? 1 : 0
      for (let k = 0; k < (!jump ? 1 : this.jumped ? 3 : TURNS.length); k++) {
        const m = this.mMarch.uniforms
        if (stay || jump) {
          m.uSub.value.fromArray(must(TURNS[stay ? this.done : k], 'turn'))
        } else {
          m.uSub.value.set(-1, -1)
        }
        m.uBeat.value = this.frame++ % 900
        m.tOldFar.value = this.kept[0].textures[1]!
        for (const q of [m, s]) {
          q.uWas.value.copy(shown.view)
          q.uWent.value.copy(ref.drift).sub(shown.drift)
        }
        this.draw(gl, this.mMarch, this.seen)
        s.tNew.value = this.seen.textures[0]!
        s.tNewFar.value = this.seen.textures[1]!
        const only = stay || k > 0
        s.uHow.value = only ? 2 : jump ? 1 : 0
        s.tOld.value = only ? null : this.kept[0].textures[0]!
        s.tOldFar.value = only ? null : this.kept[0].textures[1]!
        this.draw(gl, this.mSettle, this.kept[k > 0 ? 0 : 1], 0, only)
        if (!only || (stay && ++this.done === TURNS.length)) {
          this.kept.reverse()
          shown.view.copy(ref.view)
          shown.drift.copy(ref.drift)
          this.done = 0
        }
      }
      if (stay && this.done === 0) {
        this.mLead.uniforms.tFar.value = this.kept[0].textures[1]!
        this.draw(gl, this.mLead, this.lead)
      }
    }
    this.out.uAirWas.value.copy(shown.view)
    this.out.uAirWent.value.copy(this.drift).sub(shown.drift)
    this.out.uAirOn.value.z = stay ? 1 : 0
    this.jumped = jump
    if (this.out.uAirOn.value.x !== 0 && (slow || this.calm <= 12)) {
      this.draw(gl, this.mMist, this.mist[0])
      this.even(gl, this.mist)
      this.out.tMist.value = this.mist[0].textures[0]!
      this.out.tMistFar.value = this.mist[0].textures[1]!
    }
    this.out.tAir.value = this.kept[0].textures[0]!
    this.out.tAirFar.value = this.kept[0].textures[1]!
  }
  /** Everything there is to know for a picture of the clouds, as it is now: all of it is for one moment, however long it takes. */
  private hold() {
    const to: Record<string, IUniform> = this.mMarch.uniforms
    for (const [k, { value }] of Object.entries(this.u)) {
      const at = must(to[k], k)
      at.value = follow(at.value, value)
    }
  }
  /** For how many frames nothing has moved. */
  private calm = 0
  /** 1 while the clouds over the city make way or come back. */
  private swell = 0
  /** Where one looked from last. */
  private readonly seat = new Vector3()
  /** How far off what you look at is. */
  away = 100
  dispose() {
    for (const t of [
      this.puff,
      this.seen,
      ...this.kept,
      ...this.mist,
      ...this.north,
      this.lead,
      this.begun,
      this.shade,
      this.lie,
      this.cells.map,
      this.bakery,
      this.ceiling,
      this.picture,
      this.glow,
      this.mPuff,
      this.mMarch,
      this.mSettle,
      this.mShade,
      this.mMist,
      this.mEven,
      this.mNorth,
      this.mLead,
      this.mCopy,
      this.quad.geometry,
    ]) {
      t.dispose()
    }
  }
}
const loose = (v: unknown): v is Vector4 => typeof v === 'object' && v !== null && 'copy' in v && !('isTexture' in v)
const twin = (v: unknown): unknown => (Array.isArray(v) ? v.map(twin) : loose(v) ? v.clone() : v)
/** The uniforms with a copy of each value that can be copied: the same keys, so the same types. */
function twinAll<U extends Record<string, IUniform>>(from: U): U
function twinAll(from: Record<string, IUniform>): Record<string, IUniform> {
  return Object.fromEntries(Object.entries(from).map(([k, { value }]) => [k, { value: twin(value) }]))
}
/** `a` as `b` is now, without a new one where there is one already. */
const follow = (a: unknown, b: unknown): unknown =>
  Array.isArray(b)
    ? b.map((v: unknown, i) => follow(Array.isArray(a) ? a[i] : undefined, v))
    : loose(b)
      ? loose(a)
        ? a.copy(b)
        : b
      : b
const m_ = new Matrix4()
const p_ = new Matrix4()
