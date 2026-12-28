import { ALIVE } from '../render/kit'

/* What the graphics chip does for trees. See forest.ts for who draws what when. */

/** Everything about one tree, and one corner of one square of one plant, fetched by number. */
const FETCH = /* glsl */ `
precision highp sampler2D;
uniform sampler2D uPlants, uTrees, uForms;
uniform vec3 uCenter, uEye; uniform vec4 uGale; uniform float uTime, uGrow, uBusy, uPixel;
vec4 plantAt(int i){ return texelFetch(uPlants, ivec2(i & 2047, i >> 11), 0); }
vec4 treeAt(int i){ return texelFetch(uTrees, ivec2(i & 1023, i >> 10), 0); }
`
/** Seen from this side: right and up of a picture taken from `d`. The same for taking it and for showing it. */
const VIEWS = /* glsl */ `
#define GRID 5.
vec3 viewDir(vec2 g){ vec2 e = g / (GRID - 1.) * 2. - 1.; vec2 t = vec2(e.x + e.y, e.x - e.y) * .5; return normalize(vec3(t, max(0., 1. - abs(t.x) - abs(t.y)))); }
vec2 viewCell(vec3 d){ d.z = max(d.z, 0.); vec2 p = d.xy / (abs(d.x) + abs(d.y) + d.z); return (vec2(p.x + p.y, p.x - p.y) * .5 + .5) * (GRID - 1.); }
void viewFrame(vec3 d, out vec3 r, out vec3 u){ r = d.z > .9995 ? vec3(0., 1., 0.) : normalize(vec3(-d.y, d.x, 0.)); u = cross(d, r); }
/** Half the height of the picture: round things are as high as they are wide from above. */
float viewTall(vec3 d, float wide, float tall){ return (tall * length(d.xy) + wide * abs(d.z)) * 1.03; }
`
/** Rising from the ground, and going down when something hits. */
const STAND = /* glsl */ `
vec3 stand(vec3 p, vec4 base){
  if (uBusy < .5) return p;
  float k = aliveAt(base.xyz, fract(base.w));
  float w = mix(1.3, 1., clamp(k, 0., 1.)) * step(.001, k);
  return base.xyz + (p - base.xyz) * vec3(w, w, max(k, .001));
}
/** The whole tree leans with the gusts, which walk over the woods; how far depends on how high up over its own foot: what grows on a roof or on a stick stays on it. */
vec3 lean(vec4 base, float high, float tall, float soft){
  float gust = sin(uGale.w * 1.25 - dot(base.xy, uGale.xy) * .42) * .6 + sin(uGale.w * 2.6 + base.x * 2.1 + base.y * 1.7) * .4;
  float k = max(high, 0.) / max(tall, .05);
  return vec3(uGale.xy, 0.) * ((uGale.z * 1.5 + gust * (.35 + uGale.z * 1.5)) * k * k * min(tall, 6.) * .036 * soft);
}
`

/** A dice for every dot of a picture, thrown anew for every leaf. */
const GRAIN = /* glsl */ `float grain(vec2 p, float own){ vec3 q = fract(vec3(floor(p), own * 91.7).xyx * .1031 + vec3(0., own * 13.1, own * 7.7)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`
export const NEAR_V = /* glsl */ `
${FETCH}
${ALIVE}
${STAND}
attribute vec4 aPick;
attribute vec2 aMore;
varying vec3 vWP; varying vec3 vN; varying vec4 vUv; varying vec3 vInfo;
flat varying vec3 vMain; flat varying vec3 vSecond; flat varying vec3 vBark; flat varying vec4 vTree;
void main(){
  if (position.y >= aPick.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  int q = (int(aPick.y + .5) + int(position.y + .5)) * 16 + int(position.x + .5) * 4;
  vec4 a = plantAt(q), b = plantAt(q + 1), c = plantAt(q + 2), d = plantAt(q + 3);
  int t = int(aPick.x + .5) * 8;
  vec4 m0 = treeAt(t), m1 = treeAt(t + 1), m2 = treeAt(t + 2), c0 = treeAt(t + 3), c1 = treeAt(t + 4), c2 = treeAt(t + 5), base = treeAt(t + 6), etc = treeAt(t + 7);
  mat3 M = mat3(m0.x, m1.x, m2.x, m0.y, m1.y, m2.y, m0.z, m1.z, m2.z);
  vec3 at = vec3(m0.w, m1.w, m2.w);
  mat3 R = mat3(normalize(M[0]), normalize(M[1]), normalize(M[2]));
  float size = c2.w;
  bool leaf = d.z < -.5;
  vec3 mid = M * a.xyz + at, off;
  float cover = 1.;
  float px = uPixel * distance(mid, uEye);
  if (leaf) {
    // From further off fewer of them, each larger; the next ones to go shrink away first.
    float keep = aPick.w;
    off = R * b.xyz * size * (d.w > 0. ? aMore.y * smoothstep(keep + .001, keep - .1 - .05 * keep, d.w - .05 * step(1., keep)) : 1.);
  } else {
    off = M * b.xyz;
    // Never thinner than a pixel, but then you can see through it.
    float l = max(length(off), 1e-5), thin = .62 * px / l;
    if (thin > 1.) { off *= thin; cover = 1. / thin; }
  }
  // Branches sway, twigs more, and the tips of leaves flutter.
  float sway = a.w * size * (.006 + .03 * uGale.z);
  vec3 blow = vec3(sin(uTime * 1.9 + a.z * 7. + base.x), sin(uTime * 1.6 + a.x * 9. + base.y * 1.3), sin(uTime * 2.3 + a.y * 8.) * .6) * sway;
  if (leaf && position.x > 1.5) off += R * c.xyz * sin(uTime * (5.5 + 3. * fract(b.w)) + b.w * 60.) * length(b.xyz) * size * (.05 + .3 * uGale.z) * min(a.w, 1.);
  vec3 p = mid + off + blow;
  p += lean(base, dot(p - at, R[2]), etc.w, etc.z) * mix(.9, 1.15, a.w);
  p = stand(p, base);
  vec4 wp = modelMatrix * vec4(p, 1.);
  vWP = wp.xyz;
  vN = mat3(modelMatrix) * (R * c.xyz);
  vUv = vec4(d.xyz, cover);
  vInfo = vec3(c.w, b.w, a.w);
  vMain = c0.rgb; vSecond = c1.rgb; vBark = c2.rgb; vTree = vec4(aMore.x, c1.w, etc.x, c0.w);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

/** One light for both, near and far: like \`cityLight\`, but leaves let the sun through, and what is deep inside gets little of it. */
const LEAFLIGHT = /* glsl */ `
vec3 leafLight(vec3 albedo, float thin, float ao, vec3 N, vec3 V, vec3 P){
  vec3 sun = uSunCol * skySun;
  vec2 block = texture(uGlow, clamp((P + N * .8 - uGlowMin) / uGlowSize, 0., 1.)).rg;
  // Leaves pass on what light they get, so it is never quite dark among them.
  float open = (.4 + .6 * block.g) * mix(cityOcc, 1., .3 * thin);
  float nl = dot(N, uSunDir), in_ = smoothstep(.0, .75, ao);
  float shade = sunShade(P + uSunDir * .06, N * .5);
  float wrap = mix(max(nl, 0.), clamp((nl + .3) / 1.3, 0., 1.), thin);
  vec3 c = albedo * sun * wrap * shade * mix(.35, 1., in_);
  if (thin > .02) {
    // What went through other leaves first, or was thrown about between them.
    c += albedo * sun * thin * .075 * mix(.5, 1., in_) * smoothstep(-.1, .5, uSunDir.z);
    // Against the light a leaf glows in a stronger color than it has by itself.
    float top = max(albedo.r, max(albedo.g, albedo.b)) + 1e-4;
    vec3 glass = albedo * mix(vec3(1.), albedo / top, .55) * vec3(1.35, 1.25, .8);
    float back = max(dot(-V, uSunDir), 0.); back *= back;
    c += glass * sun * shade * thin * (.16 * clamp(.55 - nl, 0., 1.) + .75 * back * back * mix(.45, 1., in_));
  }
  float up = N.z;
  vec3 amb = up > 0. ? mix(uAmbSide, uAmbUp, up) : mix(uAmbSide, uAmbDown, -up);
  amb += uSkyGlow * .22 * max(dot(N, normalize(uSunDir * vec3(1., 1., .3))), 0.);
  amb += uSunCol * skySun * mix(.16, .34, smoothstep(.4, .12, block.g)) * smoothstep(.75, .3, block.g);
  c += albedo * amb * open;
  // A little shine on whatever looks at the sun, or at the sky.
  vec3 H = normalize(V + uSunDir);
  c += sun * shade * thin * in_ * pow(max(dot(N, H), 0.), 22.) * .07 + mix(uAmbSide, uAmbUp, max(up, 0.)) * open * .018;
  c += albedo * uLampCol * block.r * 2.2 * (.62 + .38 * up) * mix(.5, 1., in_);
  return c;
}
/** Snow that never melts here lies on the boughs, thickest on top. */
void rime(inout vec3 albedo, inout float thin, vec3 N, float ao, float lum, float much){
  if (much <= 0.) return;
  // Needle by needle: the lower ones stay green, or a brush is a doily.
  float s = smoothstep(1.05 - much, 1.45 - much * .9, N.z * .6 + (lum - .7) * 1.6 + .1 + ao * .2);
  albedo = mix(albedo, vec3(.84, .88, .95), s * .94); thin *= 1. - .8 * s;
}
float ign(vec2 p){ return cityDoor(p); }
`
const HEAD_F = /* glsl */ `
precision highp sampler2D;
precision highp sampler2DArray;
#define receiveShadow true
#include <shadowmap_pars_fragment>
uniform float uNight;
${LEAFLIGHT}
`
export const NEAR_F = /* glsl */ `
${HEAD_F}
uniform sampler2D uLeaf, uLie; uniform sampler2DArray uBark;
uniform vec2 uLeafSize;
varying vec3 vN; varying vec4 vUv; varying vec3 vInfo;
flat varying vec3 vMain; flat varying vec3 vSecond; flat varying vec3 vBark; flat varying vec4 vTree;
${GRAIN}
void main(){
  if (vTree.x < 1. && ign(gl_FragCoord.xy) >= vTree.x) discard;
  vec3 V = normalize(cameraPosition - vWP), N = normalize(vN), albedo;
  vec3 px = dFdx(vWP), py = dFdy(vWP);
  vec2 ux = dFdx(vUv.xy), uy = dFdy(vUv.xy);
  float alpha = vUv.w, ao = vInfo.x, thin = 0., lum = 1.;
  // Which way the picture runs over the square.
  vec3 T = px * uy.y - py * ux.y, B = py * ux.x - px * uy.x;
  float s = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); float det = ux.x * uy.y - ux.y * uy.x < 0. ? -1. : 1.;
  T *= s * det; B *= s * det;
  if (vUv.z < -.5) {
    vec4 t = texture(uLeaf, vUv.xy);
    vec2 dx = ux * uLeafSize, dy = uy * uLeafSize;
    // Seen at a slant it is only small one way, and up to four times that is made up for.
    float la = dot(dx, dx), lb = dot(dy, dy), lod = max(0., .5 * log2(max(min(la, lb), max(la, lb) * .0625)));
    // Small pictures lose their edges: what is left counts for more.
    float a = t.a * (1. + .22 * lod);
    // Seen from the edge a flat twig is a line: leave it out.
    vec3 G = normalize(cross(px, py));
    if (vInfo.y < 1.5) a *= smoothstep(.16, .46, abs(dot(G, V)));
    alpha = clamp((a - .5) / max(fwidth(a), .02) + .5, 0., 1.);
    // Gaps too fine to be seen one by one: some of it is left out by a dice of its own, or needles would turn into one large leaf.
    float loose = smoothstep(1., 2.4, lod);
    if (loose > 0.) alpha = mix(alpha, clamp((a * mix(1., (1.3 + .15 * max(0., lod - 2.5)) / (1. + .22 * lod), loose) - mix(.5, .32 + .6 * grain(vUv.xy * uLeafSize * exp2(-floor(lod)), vInfo.y), loose)) * 3. + .5, 0., 1.), loose);
    if (alpha < .2) discard;
    vec3 k = t.rgb / max(t.a, .01), l = texture(uLie, vUv.xy).rgb / max(t.a, .01);
    float own = fract(vInfo.y);
    lum = k.r * mix(.82, 1.18, own);
    float hue = -vUv.z - 1.;
    vec3 main = mix(vMain, vSecond, hue) * mix(vec3(1.06, 1., .9), vec3(.95, 1., 1.06), fract(own * 7.3));
    albedo = mix(mix(main, vSecond, clamp(k.g, 0., 1.)), vBark, clamp(k.b, 0., 1.)) * lum * 1.18;
    thin = l.b * (1. - clamp(k.b, 0., 1.));
    vec2 q = l.rg * 2. - 1.;
    N = normalize(N + (T * q.x + B * q.y) * .8 * (1. - .16 * min(lod, 5.)));
    cityLeaf = 1.;
  } else {
    if (alpha < .3) discard;
    vec4 t = texture(uBark, vUv.xyz);
    // Looked at twice, or a thick trunk would show how often the picture repeats.
    lum = t.r * 1.3 * mix(.72, 1.2, texture(uBark, vec3(vUv.xy * vec2(.37, .23) + .4, vUv.z)).r);
    albedo = vBark * lum;
    ao *= mix(.45, 1., clamp(t.g * 1.5, 0., 1.));
    vec2 q = t.ba * 2. - 1.;
    N = normalize(N + (T * q.x + B * q.y) * 1.1);
    lum = .7;
  }
  rime(albedo, thin, N, ao, lum, vTree.y);
  float rough = .85, metal = 0.;
  cityOcc = ao;
  skyCover(albedo, rough, metal, N, vWP);
  vec3 c = leafLight(albedo, thin, ao, N, V, vWP) + skyFlash(albedo, N, vWP);
  c += albedo * vTree.z * (.12 + uNight) * (thin > 0. ? 1. : .15);
  if (!(dot(c, vec3(1.)) < 90.)) c = vec3(.1);
  gl_FragColor = vec4(min(c, vec3(7.)), alpha);
}
`

/** The same tree, a few pixels high: one square that looks at you, with pictures of it from the three nearest sides. */
const FAR_BODY = /* glsl */ `
  int t = int(aFar.x + .5) * 8;
  vec4 m0 = treeAt(t), m1 = treeAt(t + 1), m2 = treeAt(t + 2), c0 = treeAt(t + 3), c1 = treeAt(t + 4), c2 = treeAt(t + 5), base = treeAt(t + 6), etc = treeAt(t + 7);
  int f = int(etc.y + .5) * 4;
  vec4 f0 = texelFetch(uForms, ivec2(f, 0), 0), f1 = texelFetch(uForms, ivec2(f + 1, 0), 0), f2 = texelFetch(uForms, ivec2(f + 2, 0), 0);
  mat3 M = mat3(m0.x, m1.x, m2.x, m0.y, m1.y, m2.y, m0.z, m1.z, m2.z);
  vec3 at = vec3(m0.w, m1.w, m2.w);
  vec3 l2 = vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2]));
  vec3 mid = f0.xyz; float wide = f0.w, tall = f1.x;
`
const FAR_VIEWS = /* glsl */ `
  vec3 R, U; viewFrame(v, R, U);
  float high = viewTall(v, wide, tall);
  vec3 P = R * position.x * wide * 1.05 + U * position.y * high * 1.04;
  vec2 g = viewCell(v), i0 = min(floor(g), GRID - 2.), fr = g - i0;
  vec2 cells[3]; cells[0] = i0; cells[1] = i0 + (fr.x > fr.y ? vec2(1., 0.) : vec2(0., 1.)); cells[2] = i0 + 1.;
  vec3 w = vec3(min(1. - fr.x, 1. - fr.y), abs(fr.x - fr.y), min(fr.x, fr.y));
  w = pow(w, vec3(3.)); w /= w.x + w.y + w.z;
  float span = length(vec2(wide, tall)) * 1.03;
  for (int i = 0; i < 3; i++) {
    vec3 D = viewDir(cells[i]), r, u; viewFrame(D, r, u);
    vec2 e = vec2(wide * 1.03, viewTall(D, wide, tall));
    float along = max(dot(v, D), .2);
    vec2 cell = f1.zw, origin = f2.xy + cells[i] * cell;
    vSpot[i] = vec4(origin + (vec2(dot(P, r), dot(P, u)) / e * .5 + .5) * cell, vec2(dot(v, r), dot(v, u)) / e * .5 * cell / along * span);
    vBox[i] = vec4(origin, dot(P, D) / span, w[i]);
  }
  vCell = f1.zw;
`
export const FAR_V = /* glsl */ `
${FETCH}
${ALIVE}
${STAND}
${VIEWS}
attribute vec2 aFar;
uniform vec2 uShotSize;
varying vec3 vP;
varying vec4 vSpot[3]; varying vec3 vDeep; flat varying vec3 vW; flat varying vec2 vOrigin[3]; flat varying vec2 vCell;
flat varying vec3 vRay; flat varying vec3 vNr, vNu, vNv;
flat varying vec3 vMain; flat varying vec3 vSecond; flat varying vec3 vBark; flat varying vec4 vTree; flat varying float vLod;
void main(){
  ${FAR_BODY}
  vec3 eye = uEye - at; vec3 v = normalize(vec3(dot(eye, M[0]), dot(eye, M[1]), dot(eye, M[2])) / l2 - mid);
  vec4 vBox[3];
  ${FAR_VIEWS}
  for (int i = 0; i < 3; i++) vOrigin[i] = vBox[i].xy;
  vDeep = vec3(vBox[0].z, vBox[1].z, vBox[2].z); vW = vec3(vBox[0].w, vBox[1].w, vBox[2].w);
  vec3 p = M * (mid + P) + at;
  p += lean(base, dot(p - at, normalize(M[2])), etc.w, etc.z);
  p = stand(p, base);
  vec4 wp = modelMatrix * vec4(p, 1.);
  vP = wp.xyz;
  vRay = mat3(modelMatrix) * (M * v) * span;
  vNr = M * (R / l2); vNu = M * (U / l2); vNv = M * (v / l2);
  vMain = c0.rgb; vSecond = c1.rgb; vBark = c2.rgb; vTree = vec4(aFar.y, c1.w, etc.x, c0.w);
  // How many of its own pixels go into one of the screen.
  vLod = clamp(log2(uPixel * distance(wp.xyz, uEye) * vCell.y * uShotSize.y / (2. * high * length(M[2]))), 0., 3.);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`
const FAR_PARS = /* glsl */ `
uniform sampler2D uShotA, uShotB; uniform vec2 uShotSize;
varying vec4 vSpot[3]; varying vec3 vDeep; flat varying vec3 vW; flat varying vec2 vOrigin[3]; flat varying vec2 vCell;
/** Where on picture i the ray through this pixel meets the tree: once with a guess, then where that says. */
vec2 meet(int i, float lod){
  vec2 pad = exp2(lod) * .5 / uShotSize, lo = vOrigin[i] + pad, hi = vOrigin[i] + vCell - pad;
  vec4 q = textureLod(uShotB, clamp(vSpot[i].xy, lo, hi), lod);
  float a = textureLod(uShotA, clamp(vSpot[i].xy, lo, hi), lod).a;
  float deep = a > .05 ? (q.b / a) * 2. - 1. : 0.;
  return clamp(vSpot[i].xy + vSpot[i].zw * (deep - vDeep[i]), lo, hi);
}
`
export const FAR_F = /* glsl */ `
${HEAD_F}
${FAR_PARS}
uniform mat4 projectionMatrix;
varying vec3 vP;
flat varying vec3 vRay; flat varying vec3 vNr, vNu, vNv;
flat varying vec3 vMain; flat varying vec3 vSecond; flat varying vec3 vBark; flat varying vec4 vTree; flat varying float vLod;
void main(){
  if (vTree.x < 1. && ign(gl_FragCoord.xy) < 1. - vTree.x) discard;
  vec4 A = vec4(0.), B = vec4(0.); float t = 0.;
  for (int i = 0; i < 3; i++) {
    float w = vW[i]; if (w < .03) continue;
    vec2 uv = meet(i, vLod);
    vec4 a = textureLod(uShotA, uv, vLod), b = textureLod(uShotB, uv, vLod);
    A += a * w; B += b * w; t += w * (b.b * 2. - a.a - vDeep[i] * a.a);
  }
  float a = A.a * (1. + .12 * vLod);
  float alpha = clamp((a - .54) / max(fwidth(a) * .7, .1) + .5, 0., 1.);
  if (alpha < .2) discard;
  float o = 1. / max(A.a, .01);
  A *= o; B *= o; t *= o;
  vec3 wp = vP + vRay * t;
  vec2 q = B.rg * 2. - 1.;
  vec3 N = normalize(vNr * q.x + vNu * q.y + vNv * sqrt(max(.02, 1. - dot(q, q))));
  float wood = clamp(1. - A.g - A.b, 0., 1.), ao = B.a, thin = .85 * (1. - wood), lum = A.r * 1.6;
  vec3 albedo = (vMain * A.g + vSecond * A.b + vBark * wood) * lum;
  vec3 V = normalize(cameraPosition - wp);
  rime(albedo, thin, N, ao, lum, vTree.y);
  float rough = .85, metal = 0.;
  cityLeaf = 1. - step(.6, wood); cityOcc = ao;
  skyCover(albedo, rough, metal, N, wp);
  vec3 c = leafLight(albedo, thin, ao, N, V, wp) + skyFlash(albedo, N, wp);
  c += albedo * vTree.z * (.12 + uNight) * (1. - wood);
  if (!(dot(c, vec3(1.)) < 90.)) c = vec3(.1);
  gl_FragColor = vec4(min(c, vec3(7.)), alpha);
  float z = (viewMatrix * vec4(wp, 1.)).z;
  gl_FragDepth = clamp((projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z * .5 + .5, 0., 1.);
}
`
/** What the sun sees of it: the picture from its side, with holes in it. */
export const CAST_V = /* glsl */ `
${FETCH}
${ALIVE}
${STAND}
${VIEWS}
attribute vec2 aFar;
varying vec4 vSpot[3]; varying vec3 vDeep; flat varying vec3 vW; flat varying vec2 vOrigin[3]; flat varying vec2 vCell;
varying float vZ; flat varying float vStep;
void main(){
  ${FAR_BODY}
  vec3 sun = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
  vec3 v = normalize(vec3(dot(sun, M[0]), dot(sun, M[1]), dot(sun, M[2])) / l2);
  vec4 vBox[3];
  ${FAR_VIEWS}
  for (int i = 0; i < 3; i++) vOrigin[i] = vBox[i].xy;
  vDeep = vec3(vBox[0].z, vBox[1].z, vBox[2].z); vW = vec3(vBox[0].w, vBox[1].w, vBox[2].w);
  vec4 wp = modelMatrix * vec4(stand(M * (mid + P) + at, base), 1.);
  gl_Position = projectionMatrix * viewMatrix * wp;
  vZ = gl_Position.z * .5 + .5;
  vStep = projectionMatrix[2][2] * length(M * v) * span * .5;
}
`
export const CAST_F = /* glsl */ `
precision highp sampler2D;
${FAR_PARS}
varying float vZ; flat varying float vStep;
void main(){
  float a = 0., t = 0.;
  for (int i = 0; i < 3; i++) {
    float w = vW[i]; if (w < .12) continue;
    vec2 uv = clamp(vSpot[i].xy, vOrigin[i], vOrigin[i] + vCell);
    float k = textureLod(uShotA, uv, 0.).a; a += k * w; t += w * (textureLod(uShotB, uv, 0.).b * 2. - k - vDeep[i] * k);
  }
  if (a < .52) discard;
  gl_FragDepth = clamp(vZ + vStep * t / a, 0., 1.);
  gl_FragColor = vec4(1.);
}
`

/** Taking the pictures. */
export const SHOT_V = /* glsl */ `
precision highp sampler2D;
uniform sampler2D uPlants; uniform vec4 uForm0; uniform float uTall;
${VIEWS}
attribute vec4 aPick;
out vec3 vN; out vec4 vUv; out vec3 vInfo; out float vZ;
vec4 plantAt(int i){ return texelFetch(uPlants, ivec2(i & 2047, i >> 11), 0); }
void main(){
  if (position.y >= aPick.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  int q = (int(aPick.y + .5) + int(position.y + .5)) * 16 + int(position.x + .5) * 4;
  vec4 a = plantAt(q), b = plantAt(q + 1), c = plantAt(q + 2), d = plantAt(q + 3);
  vec2 cell = vec2(mod(aPick.w, GRID), floor(aPick.w / GRID));
  vec3 D = viewDir(cell), R, U; viewFrame(D, R, U);
  vec2 e = vec2(uForm0.w * 1.03, viewTall(D, uForm0.w, uTall));
  float span = length(vec2(uForm0.w, uTall)) * 1.03;
  vec3 off = b.xyz; float px = 2. * e.y / uPx;
  if (d.z > -.5) off *= max(1., .42 * px / max(length(off), 1e-5));
  else if (d.w > 0.) off *= uKeep.y * smoothstep(uKeep.x + .001, uKeep.x - .1 - .05 * uKeep.x, d.w - .05 * step(1., uKeep.x));
  vec3 p = a.xyz + off - uForm0.xyz;
  vec3 at = vec3(dot(p, R) / e.x, dot(p, U) / e.y, dot(p, D) / span);
  vN = vec3(dot(c.xyz, R), dot(c.xyz, U), dot(c.xyz, D)); vUv = vec4(d.xyz, 1.); vInfo = vec3(c.w, b.w, a.w); vZ = at.z;
  gl_Position = vec4((cell + at.xy * .5 + .5) / GRID * 2. - 1., -at.z * .98, 1.);
}
`.replace('uniform float uTall;', 'uniform float uTall, uPx; uniform vec2 uKeep;')
export const SHOT_F = /* glsl */ `
precision highp sampler2D;
precision highp sampler2DArray;
uniform sampler2D uLeaf, uLie; uniform sampler2DArray uBark; uniform vec2 uLeafSize;
in vec3 vN; in vec4 vUv; in vec3 vInfo; in float vZ;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
${GRAIN}
void main(){
  vec3 N = normalize(vN); float ao = vInfo.x, lum, first = 0., second = 0.;
  if (vUv.z < -.5) {
    vec4 t = texture(uLeaf, vUv.xy);
    vec2 dx = dFdx(vUv.xy) * uLeafSize, dy = dFdy(vUv.xy) * uLeafSize;
    float la = dot(dx, dx), lb = dot(dy, dy), lod = max(0., .5 * log2(max(min(la, lb), max(la, lb) * .0625)));
    float loose = smoothstep(1., 2.4, lod);
    if (t.a * mix(1. + .22 * lod, 1.3 + .15 * max(0., lod - 2.5), loose) < mix(.5, .32 + .6 * grain(vUv.xy * uLeafSize * exp2(-floor(lod)), vInfo.y), loose)) discard;
    vec3 k = t.rgb / max(t.a, .01);
    float hue = -vUv.z - 1.;
    lum = k.r * mix(.82, 1.18, fract(vInfo.y)) * 1.18;
    second = mix(hue, 1., clamp(k.g, 0., 1.)) * (1. - k.b); first = max(0., 1. - k.b - second);
  } else { vec4 t = texture(uBark, vUv.xyz); lum = t.r * 1.3; ao *= mix(.6, 1., clamp(t.g * 1.5, 0., 1.)); }
  N.z = max(N.z, 0.); N = normalize(N + vec3(0., 0., .001));
  oA = vec4(lum / 1.6, first, second, 1.);
  oB = vec4(N.xy * .5 + .5, vZ * .5 + .5, ao);
}
`
/** Half as large, with soft edges. */
export const HALF_V = /* glsl */ `out vec2 vUv; uniform vec2 uPart; void main(){ vUv = (position.xy * .5 + .5) * uPart; gl_Position = vec4(position.xy, 0., 1.); }`
export const HALF_F = /* glsl */ `
precision highp sampler2D; uniform sampler2D uA, uB; in vec2 vUv;
layout(location = 0) out vec4 oA; layout(location = 1) out vec4 oB;
void main(){ oA = textureLod(uA, vUv, 0.); oB = textureLod(uB, vUv, 0.); }
`
