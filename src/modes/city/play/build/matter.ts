import { DoubleSide, MeshStandardMaterial, Vector4 } from 'three'
import type { Uniforms } from '../../render/kit'
import { NOISE, relight } from '../../render/shade'

/*
 * What everything in Build is made of: one material, and a number at every corner that says which of them. The patterns are drawn from where a corner is along the wall and up it,
 * in units, so a stone is a stone however long the wall gets while you pull at it. A corner may also say when its piece was born and from where it grows.
 */

export const M = {
  paint: 0,
  plaster: 1,
  stone: 2,
  brick: 3,
  ashlar: 4,
  plank: 5,
  wood: 6,
  tile: 7,
  roof: 8,
  thatch: 9,
  copper: 10,
  glass: 11,
  leaf: 12,
  lamp: 13,
  cobble: 14,
  dirt: 15,
  metal: 16,
  cloth: 17,
  snow: 18,
  water: 19,
  petal: 20,
  slate: 21,
  log: 22,
  straw: 23,
  gravel: 24,
  grass: 25,
  glowing: 26,
} as const
export type Code = (typeof M)[keyof typeof M]

/** Seconds since Build began: every birth is told in it. */
export const clock = { value: 1 }
/** Something came down: where, when, and how good it was. A wave goes through the town from there, and the windows it passes light up. */
const thumps = { value: Array.from({ length: 4 }, () => new Vector4(0, 0, -99, 0)) }
let turn = 0
export const thump = (x: number, y: number, much: number) => {
  thumps.value[turn++ % 4]!.set(x, y, clock.value, much)
}

const VERT_PARS = /* glsl */ `
attribute vec4 aCol; attribute vec2 aUv; attribute vec4 aPiv; attribute vec4 aNor;
uniform float uClock, uTime; uniform vec4 uGale;
uniform vec4 uThump[4]; varying float vGlad;
varying vec3 vCol; varying vec2 vUv2; varying float vCode; varying vec3 vWN;
float backOut(float t){ t = clamp(t, 0., 1.); float u = t - 1.; return 1. + 2.9 * u * u * u + 1.9 * u * u; }
`
const VERT = /* glsl */ `
vCol = pow(aCol.rgb, vec3(2.2)); vCode = floor(aCol.a * 255. + .5); vUv2 = aUv;
if (aPiv.w != 0.) {
  float k = aPiv.w > 0. ? (uClock < aPiv.w ? 0. : backOut((uClock - aPiv.w) / .46)) : 1. - smoothstep(0., 1., (uClock + aPiv.w) / .22);
  vec3 off = transformed - aPiv.xyz;
  transformed = aPiv.xyz + off * (aNor.w > .001 ? vec3(mix(vec2(1.), vec2(.86 + .14 * k), step(.001, k)), k) : vec3(k));
}
vGlad = 0.;
for (int i = 0; i < 4; i++) {
  float age = uClock - uThump[i].z; if (age > 3.2) continue; float d = distance(transformed.xy, uThump[i].xy), much = uThump[i].w, q = d - .6 - age * 11.;
  // A short hop as it goes by, less the further out; and what lives there wakes up.
  transformed.z += .15 * much * exp(-q * q * .3) * smoothstep(12., 1., d) * smoothstep(0., .5, d);
  vGlad = max(vGlad, clamp(much * 1.6, 0., 1.) * smoothstep(8.5, 6.5, d) * smoothstep(.5, -.5, q) * smoothstep(3.2, 1.6, age));
}
if (vCode == 12. || vCode == 20.) { vec2 q = transformed.xy * 1.7; float w = .006 + .012 * length(uGale.xy); transformed.xy += vec2(sin(uTime * 1.7 + q.x + q.y * 1.3), cos(uTime * 1.4 + q.y - q.x)) * w; }
if (vCode == 17.) { float free = fract(aUv.y * .125); vec3 n = aNor.xyz; transformed += n * sin(uTime * 2.6 + transformed.x * 5. + transformed.y * 4. + transformed.z * 3.) * .03 * free * 8.; }
`
const FRAG_PARS = /* glsl */ `
varying vec3 vCol; varying vec2 vUv2; varying float vCode; varying vec3 vWN; varying float vGlad;
uniform float uTime, uNight, uLit, uWet, uSnow; uniform vec4 uTint;
vec3 mCol; vec3 mGlow; vec3 mTilt; float mRough, mMetal;
/** Laid stones: how far to the joint, which stone, and which way its face leans. */
vec4 laid(vec2 p, vec2 size, float loose, out vec2 id, out vec2 lean){
  p.y += loose * .035 * (vn(p * vec2(2.3, .7)) - .5) * 2.;
  float row = floor(p.y / size.y); float shift = h21(vec2(row, 3.)) * 7.;
  float x = p.x / size.x + shift; float wob = loose * (vn(vec2(x * 1.7, row * 5.)) - .5) * .9; x += wob;
  float col = floor(x); id = vec2(col, row); vec2 f = vec2(x - col, p.y / size.y - row);
  // Now and then two in a row become one long one.
  vec2 e = min(f, 1. - f) * size; float d = min(e.x, e.y);
  vec2 s = f * 2. - 1.; lean = pow(abs(s), vec2(5.)) * sign(s);
  return vec4(d, f, 1.);
}
/** Stones as they come: the nearest two of a crowd. */
vec3 crowd(vec2 p, out vec2 id, out vec2 lean){
  vec2 i = floor(p), f = p - i; float a = 9., b = 9.; vec2 at = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 c = i + g; vec2 o = g + .5 + .36 * vec2(h21(c) * 2. - 1., h21(c + 41.) * 2. - 1.) - f; float d = dot(o, o); if (d < a) { b = a; a = d; id = c; at = o; } else if (d < b) b = d; }
  float e = sqrt(b) - sqrt(a); lean = -at; return vec3(e, sqrt(a), 0.);
}
void matter(){
  float code = floor(vCode + .5), px = max(length(fwidth(vUv2)), 1e-4); vec2 p = vUv2; vec3 c = vCol; vec2 t = vec2(0.); vec2 id, lean;
  mGlow = vec3(0.); mRough = .82; mMetal = 0.;
  float n1 = vn(p * 1.3 + vWP.xy * .4), fine = px < .03 ? vn(p * 41.) - .5 : 0.;
  if (code == 0.) { c *= .95 + .1 * n1; mRough = .62; }
  else if (code == 1.) {
    // Lime plaster: brushed, patched, dirty at the foot, and off where the corner was knocked.
    float a = vn(p * 3.1 + 7.), b = vn(p * vec2(9., 14.)), k = 1. - smoothstep(.02, .08, px);
    c *= .9 + .13 * a + .05 * b * k; c = mix(c, c * vec3(.86, .8, .7), .5 * smoothstep(.62, .9, vn(p * vec2(.9, .5) + 3.)));
    float foot = smoothstep(.55, 0., p.y) * (.5 + .7 * a); c *= 1. - .3 * foot;
    t = k * vec2(vn(p * 17.) - .5, vn(p * 17. + 9.) - .5) * .22; mRough = .9;
    float off = smoothstep(.735, .75, vn(p * vec2(1.9, 2.2) + vWP.xy * .13) * .72 + .28 * vn(p * 8.) + .06 * foot);
    if (off > 0.) { vec4 q = laid(p, vec2(.17, .062), .2, id, lean); float joint = 1. - smoothstep(.006, .006 + px, q.x); vec3 br = vec3(.42, .17, .1) * (.75 + .5 * h21(id)); br = mix(br, vec3(.5, .45, .38), joint); c = mix(c, br * .85, off); }
  }
  else if (code == 2. || code == 4.) {
    bool cut = code == 4.; vec4 q = laid(p, cut ? vec2(.34, .17) : vec2(.24, .125), cut ? .15 : 1., id, lean); float k = 1. - smoothstep(.03, .11, px);
    float tone = h21(id), tint = h21(id + 17.); float joint = 1. - smoothstep(cut ? .006 : .009, (cut ? .012 : .02) + px, q.x);
    vec3 s = c * (.72 + .5 * tone); s = mix(s, s * vec3(1.14, .98, .8), step(.7, tint)); s = mix(s, s * vec3(.84, .92, 1.06), step(tint, .22));
    s *= .88 + .24 * vn(p * 23. + tone * 40.); c = mix(c * .95, mix(s, c * vec3(.62, .58, .52), joint * .85), k);
    t = k * (lean * vec2(-.5, -.5) * (cut ? .35 : .8) * (1. - joint) + vec2(fine, vn(p * 41. + 5.) - .5) * .35); t.y -= joint * .15; mRough = .92;
    c = mix(c, vec3(.16, .2, .07), .45 * smoothstep(.55, .85, vn(p * 1.9 + 4.) + .3 * smoothstep(.5, 0., p.y)));
  }
  else if (code == 3.) {
    vec4 q = laid(p, vec2(.17, .062), .12, id, lean); float k = 1. - smoothstep(.02, .06, px), tone = h21(id), joint = 1. - smoothstep(.005, .009 + px, q.x);
    vec3 s = c * (.74 + .5 * tone); s = mix(s, s * vec3(.55, .5, .56), step(.88, h21(id + 9.))); c = mix(c * .98, mix(s, vec3(.52, .47, .4), joint * .8), k); c *= .92 + .14 * n1;
    t = k * (-lean * .3 * (1. - joint) + fine * .2); mRough = .9; c *= 1. - .22 * smoothstep(.4, 0., p.y);
  }
  else if (code == 5.) {
    // Boards run along the first way.
    float w = .13, b = p.y / w, r = floor(b), f = b - r, k = 1. - smoothstep(.02, .07, px); float cut = fract(p.x / 1.1 + h21(vec2(r, 5.)) * 3.); float gap = max(1. - smoothstep(.03, .07 + px / w, min(f, 1. - f)), 1. - smoothstep(.004, .012 + px, min(cut, 1. - cut) * 1.1));
    float g = vn(vec2(p.x * 2.6 + r * 7., p.y * 46.)); c *= mix(1., (.78 + .4 * h21(vec2(r, floor(p.x / 1.1 + h21(vec2(r, 5.)) * 3.)))) * (.84 + .3 * g), k); c *= 1. - .6 * gap * k; t = k * vec2(0., (g - .5) * .3 + (f - .5) * .14); mRough = .84;
  }
  else if (code == 6.) { float k = 1. - smoothstep(.012, .05, px), g = vn(vec2(p.x * 3.1, p.y * 58.)), h = vn(vec2(p.x * 1.3 + 4., p.y * 17.)); c *= mix(1., .7 + .34 * g + .26 * h, k); t = k * vec2(0., (g - .5) * .55); mRough = .82; }
  else if (code == 7. || code == 21.) {
    // One tile, or one slate, each its own corners: here only its grain, and moss where it stays damp.
    float k = 1. - smoothstep(.015, .06, px); c *= .86 + .28 * vn(p * 15.); float moss = smoothstep(.6, .8, vn(vWP.xy * 1.15 + 3.) * .7 + .3 * vn(vWP.xy * 7.)) * .6; c = mix(c, vec3(.15, .19, .06) * (.7 + .6 * vn(p * 30.)), moss);
    t = k * vec2(fine, vn(p * 37. + 5.) - .5) * (code == 7. ? .2 : .4); mRough = code == 7. ? .74 : .56;
  }
  else if (code == 8.) {
    // The same from afar, drawn: rows of them.
    vec2 q = p / vec2(.19, .19); float row = floor(q.y); q.x += .5 * mod(row, 2.); vec2 f = fract(q); id = vec2(floor(q.x), row); float k = 1. - smoothstep(.04, .2, px);
    c *= mix(1., (.8 + .4 * h21(id)) * (1. - .45 * smoothstep(.22, 0., f.y)) * (1. - .3 * smoothstep(.12, 0., min(f.x, 1. - f.x))), k); float moss = smoothstep(.6, .8, vn(vWP.xy * 1.15 + 3.) * .7 + .3 * vn(vWP.xy * 7.)) * .6; c = mix(c, vec3(.15, .19, .06), moss); mRough = .76;
  }
  else if (code == 9. || code == 23.) {
    // Reeds: bundles one sees from across the street, and every single one from near by; gray where the rain gets to them.
    float k = 1. - smoothstep(.01, .05, px), k2 = 1. - smoothstep(.05, .2, px); float a = vn(vec2(p.x * 52., p.y * 3.4 + vn(vec2(p.x * 6., 1.)) * 2.)), b = vn(vec2(p.x * 23. + 7., p.y * 2.2));
    float tuft = vn(vec2(p.x * 8.5 + vn(vWP.xy * 2.) * 1.5, p.y * 1.6)), old = vn(vWP.xy * .55 + 2.) * .65 + vn(vWP.xy * 2.3) * .35;
    c = mix(c, vec3(dot(c, vec3(.35, .5, .15))) * vec3(1.02, .97, .86), .3 + .5 * smoothstep(.4, .72, old)); c *= mix(.92, .66 + .52 * tuft, k2); c *= mix(1., .6 + .48 * a + .36 * b, k);
    c = mix(c, c * vec3(.58, .66, .42), .6 * smoothstep(.58, .8, vn(vWP.xy * .9 + 5.)));
    t = k * vec2((a - .5) * 1.1, (b - .5) * .3) + k2 * vec2((tuft - .5) * .5, 0.); mRough = .97;
  }
  else if (code == 10.) { float a = vn(vWP.xy * 1.4) * .6 + vn(vec2(p.x * 7., p.y * 1.4)) * .4; c = mix(c, vec3(.17, .36, .29) * (.8 + .4 * vn(p * 9.)), smoothstep(.3, .62, a)); mRough = .46; mMetal = .35; float s = abs(fract(p.x / .42) - .5); c *= 1. - .35 * smoothstep(.46, .5, s); }
  else if (code == 11.) {
    // A pane: the sky in it by day, somebody at home in the evening. Its color says whose it is: red the dice, green how much of it a curtain takes.
    float dice = aSeed(vCol.r), cur = vCol.g; vec2 q = fract(p); float side = abs(q.x - .5) * 2., fold = .72 + .28 * sin(q.x * 46.); float cloth = smoothstep(1. - cur, 1. - cur + .06, side) ;
    vec3 warm = mix(vec3(1., .56, .22), vec3(1., .76, .42), dice); float on = smoothstep(.12, .5, uNight) * step(dice, .3 + .62 * uLit + .1);
    c = mix(vec3(.018, .026, .034), vec3(.5, .42, .33) * .45 * fold, cloth); float lamp = 1.25 - .75 * length((q - vec2(.5, .7)) * vec2(.9, .8));
    on = max(on, vGlad * step(dice, .8) * (2.4 - 1.4 * uNight));
    mGlow = warm * on * (1.25 * lamp * mix(1., .55 * fold, cloth)) * (.34 + .95 * fract(dice * 5.31 + .2)); mRough = .09; cityF0 = .11; t = vec2(dice - .5, fract(dice * 7.) - .5) * .06;
  }
  else if (code == 12.) { c *= .8 + .4 * vn(p * 3. + vWP.xy * 3.); mRough = .8; cityLeaf = .75; }
  else if (code == 13.) { mGlow = c * (.12 + 5.2 * smoothstep(.05, .4, uNight)); c = mix(c, vec3(.9, .8, .6), .3); mRough = .3; }
  else if (code == 26.) { mGlow = c * 1.6; mRough = .5; }
  else if (code == 14.) {
    vec3 q = crowd(p / .19, id, lean); float k = 1. - smoothstep(.03, .12, px), joint = 1. - smoothstep(.05, .16 + px * 4., q.x), tone = h21(id); vec3 s = c * (.7 + .5 * tone); s = mix(s, s * vec3(1.12, 1., .84), step(.6, h21(id + 3.)));
    vec3 soil = c * vec3(.62, .56, .44); c = mix(c * .9, mix(s, mix(soil, vec3(.13, .17, .05), smoothstep(.5, .75, vn(vWP.xy * 1.3))), joint), k); t = k * lean * 1.1 * smoothstep(.12, .5, q.y) * (1. - joint); mRough = .86;
  }
  else if (code == 15. || code == 24.) { float a = vn(p * 5.), b = vn(p * 19.), k = 1. - smoothstep(.02, .08, px); c *= .8 + .24 * a + .16 * b * k; if (code == 24.) { float g = h21(floor(p * 34.)); c *= mix(1., .75 + .5 * g, k); } t = k * vec2(vn(p * 23.) - .5, vn(p * 23. + 8.) - .5) * .5; mRough = .95; }
  else if (code == 16.) { c *= .85 + .2 * n1; mRough = .42; mMetal = .7; }
  else if (code == 17.) { float k = 1. - smoothstep(.01, .03, px); c *= mix(1., .94 + .12 * vn(p * 90.), k); mRough = .95; }
  else if (code == 18.) { c = vec3(.80, .86, .94) * (.95 + .08 * vn(p * 4.)); t = vec2(vn(p * 7.) - .5, vn(p * 7. + 5.) - .5) * .25; mRough = .6; }
  else if (code == 19.) { float a = vn(p * 6. + uTime * .5), b = vn(p * 6. - uTime * .4 + 9.); t = vec2(a - .5, b - .5) * .35; mRough = .08; cityF0 = .05; c = mix(c, vec3(.5, .7, .72), .15 * smoothstep(.6, .8, a * b * 2.)); }
  else if (code == 20.) { mRough = .7; cityLeaf = .4; }
  else if (code == 22.) { float w = .17, b = p.y / w, r = floor(b), f = b - r, k = 1. - smoothstep(.02, .08, px); float g = vn(vec2(p.x * 2.2 + r * 5., p.y * 50.)); c *= (.76 + .3 * h21(vec2(r, 2.))) * mix(1., .8 + .35 * g, k) * (1. - .55 * smoothstep(.2, 0., min(f, 1. - f))); t = vec2(0., (f - .5) * 1.7 * k); mRough = .88; }
  else if (code == 25.) { float k = 1. - smoothstep(.02, .1, px); c *= .8 + .3 * vn(p * 3.) + k * (vn(p * 40.) - .5) * .5; mRough = .95; cityLeaf = .3; }
  vec3 N = normalize(vWN); if (!gl_FrontFacing) N = -N;
  vec3 a1 = dFdx(vWP), a2 = dFdy(vWP); vec2 d1 = dFdx(vUv2), d2 = dFdy(vUv2); vec3 p2 = cross(a2, N), p1 = cross(N, a1), T = p2 * d1.x + p1 * d2.x, B = p2 * d1.y + p1 * d2.y; float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  mTilt = (T * t.x + B * t.y) * inv;
  c *= 1. - .2 * uWet * step(code, 25.);
  // All those windows and lanterns: a town is never quite dark, and warm where one looks down into it.
  mGlow += c * vec3(1., .66, .4) * uNight * (.05 + .05 * (1. - abs(normalize(vWN).z)));
  mCol = mix(c, uTint.rgb, uTint.a * .55); mGlow += uTint.rgb * uTint.a * .1;
}
`

/** For those that move: every corner says which limb it belongs to, everybody how far through a step they are. */
const LIVE_PARS = /* glsl */ `
attribute vec4 aCol; attribute vec2 aUv; attribute vec4 aPiv; attribute vec4 aNor; attribute vec4 aGait; attribute vec3 aHue;
uniform float uTime, uNight; varying float vGlad; varying vec3 vCol; varying vec2 vUv2; varying float vCode; varying vec3 vWN; vec3 lNor;
`
const LIVE = /* glsl */ `
vGlad = 0.;
vCol = pow(aCol.rgb, vec3(2.2)); vCode = floor(aCol.a * 255. + .5); vUv2 = aUv;
if (aCol.r > .998 && aCol.g > .998 && aCol.b > .998) vCol = aHue; else if (aCol.r > .994 && aCol.g > .994 && aCol.b > .994) vCol = mix(aHue.gbr, vec3(.5, .42, .32), .45);
{
  float limb = floor(aPiv.w + .5), a = 0.; vec3 h = aPiv.xyz, q = transformed - h; float st = sin(aGait.x) * aGait.y;
  if (limb > .5) {
    if (limb == 1.) a = st; else if (limb == 2.) a = -st; else if (limb == 3.) a = -st * .8 + aGait.z; else if (limb == 4.) a = st * .8 + aGait.z; else if (limb == 5.) a = aGait.z; else if (limb == 9.) a = aGait.x; 
    if (limb < 6. || limb == 9.) { float c = cos(a), s = sin(a); q.xz = vec2(c * q.x + s * q.z, c * q.z - s * q.x); lNor.xz = vec2(c * lNor.x + s * lNor.z, c * lNor.z - s * lNor.x); }
    else if (limb == 6. || limb == 7.) { a = (limb == 6. ? 1. : -1.) * (sin(aGait.x) * .9 * aGait.y + aGait.z); float c = cos(a), s = sin(a); q.yz = vec2(c * q.y - s * q.z, s * q.y + c * q.z); lNor.yz = vec2(c * lNor.y - s * lNor.z, s * lNor.y + c * lNor.z); }
    else if (limb == 8. || limb == 10.) { a = limb == 8. ? sin(uTime * 2.2 + aGait.w * 40.) * .5 : aGait.x; float c = cos(a), s = sin(a); q.xy = vec2(c * q.x - s * q.y, s * q.x + c * q.y); lNor.xy = vec2(c * lNor.x - s * lNor.y, s * lNor.x + c * lNor.y); }
    else if (limb == 11.) q *= smoothstep(.12, .3, uNight);
    else if (limb == 12.) q.y += q.z * q.z * .12 * (.6 + .4 * sin(uTime * .9 + aGait.w * 20.));
    transformed = h + q;
  }
  transformed.z += abs(sin(aGait.x)) * aGait.y * .018;
}
`

export const matter = (u: Uniforms, tint = { value: new Vector4() }, live = false) => {
  const m = new MeshStandardMaterial({ color: '#fff', side: DoubleSide })
  m.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock
    s.uniforms.uThump = thumps
    s.uniforms.uTint = tint
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${live ? LIVE_PARS : VERT_PARS}`)
      .replace(
        '#include <beginnormal_vertex>',
        live ? 'lNor = aNor.xyz; vec3 objectNormal = lNor;' : 'vec3 objectNormal = aNor.xyz;',
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${live ? LIVE : VERT}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvWN = normalize(mat3(${live ? 'instanceMatrix' : 'modelMatrix'}) * ${live ? 'lNor' : 'aNor.xyz'});`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `${NOISE}\n${FRAG_PARS.replace('void matter(){', 'float aSeed(float v){ return fract(v * 13.37 + .13); }\nvoid matter(){')}\nvoid main() {`,
      )
      .replace('#include <color_fragment>', 'matter(); diffuseColor.rgb = mCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * mTilt);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mGlow;')
    relight(s as never, u, live ? 'instanceMatrix * vec4(transformed, 1.)' : 'vec4(transformed, 1.)')
  }
  m.customProgramCacheKey = () => (live ? 'build live' : 'build')
  return m
}
