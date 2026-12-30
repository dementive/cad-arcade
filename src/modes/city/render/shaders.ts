/** GLSL for everything in the city and the materials built from it: growing out of the ground, falling down, windows, weather and light under lamps. */
import {
  DoubleSide,
  type Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderMaterial,
  BackSide,
  CustomBlending,
  DstColorFactor,
  OneFactor,
  ZeroFactor,
  Vector3,
  Vector4,
} from 'three'
import { MOVE, SKINS } from '../biomes/kits/skins'
import { HOMES, lightUniforms, NOISE, relight } from './shade'

/** Uniforms every city material shares. */
export const HITS = 8
export const makeUniforms = () => ({
  ...lightUniforms(),
  uTime: { value: 0 },
  uNight: { value: 0 },
  uLit: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uGrow: { value: 0 },
  /** 0 once everything stands and nothing is falling: the shaders then skip all of that. */
  uBusy: { value: 1 },
  uWalk: { value: 0 },
  uPanic: { value: 0 },
  uFlood: { value: -999 },
  uCenter: { value: new Vector3() },
  /** How wide a pixel is at a distance of 1. */
  uPixel: { value: 0.0009 },
  uHit: { value: Array.from({ length: HITS }, () => new Vector4(0, 0, 0, -1)) },
  uHitR: { value: Array.from({ length: HITS }, () => 0) },
})
export type Uniforms = ReturnType<typeof makeUniforms>
/**
 * Say how many of a building's people are in, 0 to 1, for the building drawn with `kit.at(..., seed, home)`.
 * After dark that share of its windows is lit. Buildings without a `home` keep hours of their own.
 */
export const setHome = (u: Uniforms, home: number, share: number) => {
  const t = u.uHome.value
  const v = Math.round(Math.min(1, Math.max(0, share)) * 255)
  const d = t.image.data
  if (!(d instanceof Uint8Array) || d[home] === v) {
    return
  }
  d[home] = v
  t.needsUpdate = true
}
/** Growing out of the ground, and coming down when something hits. */
export const ALIVE = /* glsl */ `
uniform vec4 uHit[${HITS}];
uniform float uHitR[${HITS}];
float easeBack(float t){ t = clamp(t, 0., 1.); float u = t - 1.; return 1. + 2.7 * u * u * u + 1.7 * u * u; }
float aliveAt(vec3 base, float seed){
  vec3 wb = (modelMatrix * vec4(base, 1.)).xyz;
  float s = fract(seed * 7.31);
  float k = easeBack((uGrow - length(wb - uCenter) * .02 - s * .5) / .7);
  for (int i = 0; i < ${HITS}; i++) {
    float t = uHit[i].w;
    if (t < 0.) continue;
    float d = distance(wb, uHit[i].xyz);
    if (d > uHitR[i]) continue;
    float down = smoothstep(d * .018, d * .018 + .3, t);
    float up = easeBack((t - 10. - s * 9. - d * .1) / 1.4);
    k = min(k, t > 10. + s * 9. + d * .1 ? up : 1. - .97 * down);
  }
  return k;
}
`
const COMMON_V = /* glsl */ `
attribute vec4 aBase;
attribute vec4 aStyle;
uniform float uTime, uGrow, uNight, uBusy, uPixel;
uniform vec3 uCenter, uEye;
uniform vec4 uGale;
uniform sampler2D uHome;
varying vec3 vLP;
varying vec3 vLN;
varying vec3 vSz;
varying vec4 vStyle;
varying float vSeed;
varying vec3 vWN;
varying float vAlive;
varying vec3 vLV;
varying float vHome;
#ifdef DOOR
// Which of the pixels it gets: from the one to the other.
attribute vec2 aDoor;
varying vec2 vDoor;
#endif
${ALIVE}
${MOVE}
vec3 cityDeform(vec3 p){
  if (uBusy < .5) { vAlive = 1.; return p; }
  float k = aliveAt(aBase.xyz, fract(aBase.w));
  vAlive = k;
  #ifdef RADIAL
  return aBase.xyz + (p - aBase.xyz) * max(k, .001);
  #endif
  float w = mix(1.3, 1., clamp(k, 0., 1.)) * step(.001, k);
  return aBase.xyz + (p - aBase.xyz) * vec3(w, w, max(k, .001));
}
`
const VARY_V = /* glsl */ `
vLP = position; vLN = normal; vStyle = aStyle; vSeed = fract(aBase.w);
vWN = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * (normal / (vSz * vSz))));
float homeId = floor(aBase.w + .0005);
vHome = homeId < 1. ? -1. : texelFetch(uHome, ivec2(int(homeId - 1.) % ${HOMES}, int(homeId - 1.) / ${HOMES}), 0).r;
`
const SIZE_V =
  'vSz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));'
/** How long before and after its distance something that moves changes its shape. */
export const BAND = 0.27
/** Small things shrink away before their tile is dropped, so nothing pops. Same sizes as `SIZES`. */
const PROJECT = /* glsl */ `
#ifndef FACADE
// What holds something up never shrinks and never gets thinner than a pixel and a half: without it the rest would float.
bool held = aStyle.w > 1.5;
if (held) { float thin = 1.5 * uPixel * distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz, uEye); transformed *= max(vSz, vec3(thin)) / vSz; }
#else
const bool held = false;
#endif
vec4 cityPos = instanceMatrix * vec4(transformed, 1.);
if (!held) {
  float mid = vSz.x + vSz.y + vSz.z - max(vSz.x, max(vSz.y, vSz.z)) - min(vSz.x, min(vSz.y, vSz.z));
  #ifndef FACADE
  if (aStyle.x > 2. || aStyle.y > .09) mid *= 2.3;
  #endif
  float away = mid < .06 ? 75. : mid < .15 ? 165. : mid < .42 ? 480. : 0.;
  if (away > 0.) {
    float d = distance((modelMatrix * vec4(aBase.xyz, 1.)).xyz, uEye);
    cityPos.xyz = mix(cityPos.xyz, instanceMatrix[3].xyz, smoothstep(away * .72, away * .97, d));
  }
}
cityPos.xyz = cityDeform(cityPos.xyz);
#ifdef DOOR
vDoor = aDoor;
#endif
vec4 mvPosition = modelViewMatrix * cityPos;
gl_Position = projectionMatrix * mvPosition;
`
const LOOK_V = /* glsl */ `
{
  vec3 rel = cityPos.xyz - transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);
  vLV = vec3(dot(rel, instanceMatrix[0].xyz) / vSz.x, dot(rel, instanceMatrix[1].xyz) / vSz.y, dot(rel, instanceMatrix[2].xyz) / vSz.z);
}
`
const COMMON_F = /* glsl */ `
uniform float uTime, uNight, uLit, uSnow, uWet, uWhole;
varying vec3 vLP;
varying vec3 vLN;
varying vec3 vSz;
varying vec4 vStyle;
varying float vSeed;
varying vec3 vWN;
varying float vAlive;
varying vec3 vLV;
varying float vHome;
#ifdef DOOR
varying vec2 vDoor;
#endif
vec3 cityGlow;
vec3 cityTilt = vec3(0.);
${NOISE}
vec3 brickwork(vec3 wall, vec2 p, vec2 size, float joint, float seed, inout float rough, float vary){
  vec2 q = p / size; float row = floor(q.y); q.x += .5 * mod(row, 2.);
  vec2 id = floor(q), f = fract(q), w = fwidth(p / size) + 1e-4;
  float fade = 1. - smoothstep(.3, .9, max(w.x, w.y));
  if (fade <= 0.) return wall;
  vec2 j = joint / size;
  float mortar = max(1. - smoothstep(j.x, j.x + w.x, min(f.x, 1. - f.x)), 1. - smoothstep(j.y, j.y + w.y, min(f.y, 1. - f.y)));
  float tone = h21(id + seed * 31.);
  vec3 b = wall * (1. + vary * (tone - .5));
  b = mix(b, b * vec3(.72, .68, .72), step(.86, h21(id * 1.3 + 7.)) * vary * 2.);
  return mix(wall, mix(b, mix(wall, vec3(.55, .52, .47), .55), mortar * .8), fade);
}
`
/**
 * Walls with windows. `aStyle`: what kind, storey height, bay width, share of windows ever lit.
 * Kind: 0 sash windows, 1 curtain wall, 2 bands, 3 tall and arched, 4 workshop panes, 5 none; plus ten times the wall:
 * 0 by its colour, 1 render, 2 brick, 3 stone, 4 concrete, 5 sheet metal, 6 boards. Negative: the same, on a round tower.
 */
const FACADE = /* glsl */ `
cityGlow = vec3(0.);
float cityRough = .86, cityMetal = 0.;
{
  float side = step(abs(vLN.z), .5);
  bool roundish = vStyle.x < -.5;
  float code = abs(vStyle.x);
  float mat = floor(code / 10. + .001);
  float type = floor(code - mat * 10. + .5);
  vec3 wall = diffuseColor.rgb;
  if (mat < .5) mat = type == 1. ? 4. : wall.r > wall.b * 2.4 && wall.r < .5 && wall.g < wall.r * .55 ? 2. : 1.;
  float w, u, face;
  vec2 T, Nl;
  if (roundish) { w = 3.14159 * vSz.x; float an = atan(vLP.y, vLP.x); u = an / 6.28318; face = 1.; T = vec2(-sin(an), cos(an)); Nl = vec2(cos(an), sin(an)); }
  else if (abs(vLN.x) > .5) { w = vSz.y; u = vLP.y; face = vLN.x > 0. ? 1. : 2.; T = vec2(0., 1.); Nl = vec2(sign(vLN.x), 0.); }
  else { w = vSz.x; u = vLP.x; face = vLN.y > 0. ? 3. : 4.; T = vec2(1., 0.); Nl = vec2(0., sign(vLN.y)); }
  float hgt = vSz.z;
  vec2 mm = vec2(u * w, vLP.z * hgt);
  float n = max(1., floor(w / vStyle.z + .5));
  float m = max(1., floor(hgt / vStyle.y + .5));
  vec2 cell = vec2(w / n, hgt / m);
  vec2 c = vec2((u + .5) * n, vLP.z * m);
  vec2 id = floor(c), f = fract(c);
  vec2 fw = fwidth(c) * .75 + 1e-4;
  float fade = smoothstep(.3, .95, max(fw.x, fw.y));
  float own = h21(vec2(vSeed * 71.3, 5.));
  // Where the glass is in its bay.
  vec4 r = type < .5 ? mix(vec4(.25, .75, .24, .80), vec4(.2, .8, .16, .82), step(.6, own)) : type < 1.5 ? vec4(.035, .965, .22, .985) : type < 2.5 ? vec4(-1., 2., .34, .88) : type < 3.5 ? vec4(.3, .7, .14, .88) : vec4(.09, .91, .3, .9);
  if (type == 1. && own > .5) r.z = .06;
  bool none = type > 4.5 || vStyle.y < -2.5;
  bool shop = id.y < .5 && vStyle.w > .55 && m > 1.5 && !none;
  bool door = !shop && id.y < .5 && face == 4. && type != 1. && type != 2. && id.x == floor(n * .5) && !none && !roundish;
  if (shop) r = vec4(.06, .94, .06, .74);
  if (door) r = vec4(.3, .7, 0., .78);
  // Ledges, weather and dirt.
  float grime = vn(mm * vec2(1.6, .5) + vSeed * 40.);
  wall *= .93 + .14 * grime;
  float mmPx = max(length(fwidth(mm)), 1e-4);
  if (side > .5) {
    if (mat == 2.) wall = brickwork(wall, mm, vec2(.1, .034), .0035, vSeed, cityRough, .4);
    else if (mat == 3.) wall = brickwork(wall, mm, vec2(.26, .13), .004, vSeed, cityRough, .22);
    else if (mat == 1.) wall *= 1. + (vn(mm * 26.) - .5) * .1 * (1. - smoothstep(.01, .05, mmPx));
    else if (mat == 4.) { vec2 jf = min(f, 1. - f) * cell; float k = 1. - smoothstep(.004, .004 + mmPx, min(jf.x, jf.y)); wall *= 1. - .3 * k * (1. - fade); wall *= .95 + .1 * h21(id + 3.); }
    else if (mat == 5.) { float rb = fract(mm.x / .055); float k = 1. - smoothstep(.012, .03, mmPx); wall *= 1. - k * .22 * smoothstep(.55, 1., abs(rb * 2. - 1.)); cityTilt.x = k * .35 * sin(rb * 6.283); cityRough = .5; cityMetal = .25; }
    else if (mat == 6.) { float rb = fract(mm.y / .06); float k = 1. - smoothstep(.012, .03, mmPx); wall *= 1. - k * .4 * smoothstep(.8, 1., 1. - rb); wall *= 1. + k * (vn(vec2(mm.x * 3., floor(mm.y / .06) * 9.)) - .5) * .12; }
    else if (mat > 6.5) { float old = .3; citySkin(mat < 7.5 ? 20. : mat < 8.5 ? 24. : 21., vLP * vSz, wall, cityRough, old); }
    // A string course at the floors, a plinth, rain streaks under the sills.
    if (type != 1.) {
      wall *= 1. + (1. - fade) * (.12 * smoothstep(.955 - fw.y, .965, f.y) - .2 * smoothstep(.93 - fw.y, .94, f.y) * (1. - smoothstep(.945, .955 + fw.y, f.y)));
      wall *= 1. - .13 * smoothstep(.62, .3, abs(f.x - .5) * 2.) * smoothstep(r.z, 0., f.y) * step(f.y, r.z) * (.4 + grime) * (1. - fade);
    }
    wall *= mix(.62, 1., smoothstep(0., .16 + .5 * grime * grime, mm.y));
    wall *= 1. + .1 * smoothstep(hgt - .1, hgt - .06, mm.y);
  }
  vec3 lit = mix(vec3(1., .63, .3), vec3(1., .82, .55), h21(id * 1.7 + vSeed * 37.3 + face * 5.3));
  float dice = h21(id + vSeed * 91.7 + face * 13.1), dice2 = h21(id * 1.7 + vSeed * 37.3 + face * 5.3), dice3 = h21(id * 2.3 + vSeed * 17.1 + face * 3.7);
  // Offices light up by the floor, homes by the room.
  if (type == 1. || type == 2.) dice = mix(h21(vec2(id.y * 3.1, vSeed * 77. + face)), dice, .35 + .3 * step(.5, own));
  if (dice2 > .95) lit = vec3(.5, .72, 1.);
  if (type == 1. || type == 2.) lit = mix(lit, vec3(.93, .95, .9), .65);
  // Who is in, and is it dark enough to bother with a lamp?
  float dusk = smoothstep(.02, .5, uNight);
  float share = vHome < 0. ? uLit * vStyle.w : vHome * dusk * .85;
  float want = shop ? smoothstep(.02, .2, uLit) * (.35 + .65 * step(dice2, .85)) : smoothstep(dice - .015, dice + .015, share);
  float afar = shop ? want : share * (vHome < 0. ? (own < .3 ? .25 : own < .75 ? .7 : 1.3) : 1.);
  float power = (shop ? 1.4 : type == 1. || type == 2. ? .6 + .5 * dice2 : .75 + 1.05 * dice2) * smoothstep(0., .25, uNight + .1) * (1. + 1.6 * uWhole);
  vec3 accent = .55 + .45 * cos(6.283 * (vSeed * 9. + vec3(0., .33, .67)));
  if (side < .5) {
    // The roof: gravel or felt behind a parapet.
    vec2 top = vLP.xy * vSz.xy;
    vec2 e = (.5 - abs(vLP.xy)) * vSz.xy;
    float inn = roundish ? (.5 - length(vLP.xy)) * vSz.x : min(e.x, e.y);
    float px = max(length(fwidth(top)), 1e-4);
    vec3 felt = own < .4 ? vec3(.30, .29, .28) : own < .75 ? vec3(.46, .44, .41) : vec3(.62, .60, .56);
    felt = mix(felt, wall * .72, .5);
    felt *= .82 + .3 * vn(top * 2.3 + vSeed * 30.) + (h21(floor(top * 60.)) - .5) * .35 * (1. - smoothstep(.006, .02, px));
    felt *= 1. - .25 * (1. - smoothstep(.0, .05, abs(fract(top.x / .7) - .5) - .47)) * (1. - smoothstep(.02, .08, px)) * step(own, .75);
    float edge = 1. - smoothstep(.07 - px * .5, .07 + px * .5, inn);
    wall = mix(felt * mix(.5, 1., smoothstep(.07, .3, inn)), wall * 1.05 + .02, edge);
    if (vStyle.z > 90.) wall = diffuseColor.rgb;
  } else if (!none) {
    vec2 lo = smoothstep(r.xz - fw, r.xz + fw, f), hi = 1. - smoothstep(r.yw - fw, r.yw + fw, f);
    float pane = lo.x * hi.x * lo.y * hi.y;
    if (type == 3. && !shop && !door) { vec2 q = vec2((f.x - .5) * cell.x, (f.y - .7) * cell.y); float rad = .2 * cell.x; pane *= f.y < .7 ? 1. : 1. - smoothstep(rad - mmPx, rad + mmPx, length(q * vec2(1., rad / (.18 * cell.y)))); }
    float area = (min(r.y, 1.) - max(r.x, 0.)) * (r.w - r.z);
    vec3 glassFar = mix(vec3(.045, .06, .08), wall * .3, type == 1. ? .5 : .12);
    glassFar = mix(glassFar, vec3(.42, .39, .34), .3 * step(.75, dice2));
    vec3 paneCol = glassFar, paneGlow = lit * want * power * .8;
    float glassy = 1., rec = 0.;
    if (fade < .99) {
      // Look past the wall into the room.
      vec3 v = normalize(vLV);
      vec3 d = vec3(dot(v.xy, T), v.z, max(-dot(v.xy, Nl), .06));
      float deep = type == 1. || shop ? .02 : .05;
      vec2 g = f + d.xy / d.z * deep / cell;
      vec2 gw = fw + 1e-4;
      vec4 rr = vec4(max(r.x, 0.), min(r.y, 1.), r.zw);
      if (type == 2.) { g.x = fract(g.x); rr.xy = vec2(0., 1.); }
      float inside = step(rr.x, g.x) * step(g.x, rr.y) * step(rr.z, g.y) * step(g.y, rr.w);
      // Frames and glazing bars.
      vec2 s = (g - rr.xz) / (rr.yw - rr.xz);
      vec2 size = (rr.yw - rr.xz) * cell;
      float bar = min(min(s.x, 1. - s.x) * size.x, min(s.y, 1. - s.y) * size.y);
      if (type == 1.) bar = min(bar, abs(s.x - .5) * size.x);
      if (!shop && type != 1.) bar = min(bar, type == 2. ? abs(fract(s.x * 2.) - .5) * size.x * .5 : min(abs(s.x - .5) * size.x, own < .5 && !door ? abs(s.y - .62) * size.y : 9.));
      if (type == 4.) bar = min(bar, min(abs(fract(s.x * 3. - .5) - .5) * size.x / 3., abs(fract(s.y * 3. - .5) - .5) * size.y / 3.));
      float thick = type == 1. ? .008 : shop ? .012 : .013;
      float frame = 1. - smoothstep(thick - mmPx * .5, thick + mmPx * .8, bar);
      vec3 frameCol = type == 1. ? vec3(.2, .21, .23) : shop ? accent * .3 : own < .7 ? vec3(.75, .73, .68) : vec3(.12, .13, .13);
      if (door) {
        vec3 paint = mix(accent * .35, vec3(.2, .12, .07), .4);
        float panel = smoothstep(.01, .025, min(abs(fract(s.x * 2.) - .5) * size.x * .5, abs(fract(s.y * 3.) - .5) * size.y / 3.));
        paneCol = paint * mix(.6, 1., panel); paneGlow = vec3(0.); glassy = .25;
        if (s.y > .8) { paneCol = vec3(.05); paneGlow = lit * want * power; }
      } else {
        // The room: a box behind the glass, lamp near the ceiling.
        vec3 q = vec3((g - .5) * cell, 0.);
        vec3 half_ = vec3(cell * .5, shop ? .9 : .6);
        vec2 way = vec2(d.x < 0. ? -1. : 1., d.y < 0. ? -1. : 1.);
        vec3 t3 = vec3((way * half_.xy - q.xy) / (way * max(abs(d.xy), 1e-4)), half_.z / d.z);
        float tt = min(t3.x, min(t3.y, t3.z));
        vec3 hit = q + d * tt;
        vec3 paper = .55 + .3 * cos(6.283 * (dice3 * 3. + vec3(0., .1, .25)));
        vec3 room = tt == t3.y ? (d.y > 0. ? vec3(.82) : vec3(.38, .26, .16)) : paper;
        vec2 hr = hit.xy / cell + .5;
        if (tt == t3.z) {
          float tallness = .2 + .35 * h21(vec2(floor(hr.x * 4.), dice * 90.));
          if (hr.y < tallness) room = mix(vec3(.24, .16, .1), accent * .5, dice3 * .7);
          else if (abs(hr.x - .3 - .4 * dice) < .1 && abs(hr.y - .64) < .1) room = vec3(.7, .5, .3) * dice2;
          if (shop && hr.y < .62) room = .5 + .5 * cos(6.283 * (floor(hr.x * 9.) * .37 + floor(hr.y * 6.) * .23 + dice * 5. + vec3(0., .33, .67)));
        }
        vec3 lampAt = vec3(0., cell.y * .32, half_.z * .45);
        float far = length(hit - lampAt) / cell.y;
        float bright = .95 / (.35 + far * far);
        float daylight = .3 * exp(-hit.z * 4.) + .03;
        paneCol = room * daylight * (1. - uNight);
        paneGlow = room * lit * bright * want * power * 1.15;
        // Curtains and blinds.
        if (!shop && type != 1.) {
          float open = dice3 < .25 ? .06 : dice3 < .7 ? .34 : .5;
          if (abs(s.x - .5) > open) { float fold = .75 + .25 * sin(s.x * 60.); vec3 cloth = mix(vec3(.75, .7, .62), .5 + .3 * cos(6.283 * (own + vec3(0., .12, .24))), .4); paneCol = cloth * fold * .55 * (1. - uNight * .9); paneGlow = cloth * lit * fold * want * power * .55; }
        } else if (!shop && s.y > 1. - dice3 * dice3 * .8) { float slat = .7 + .3 * step(.5, fract(s.y * 16.)); paneCol = vec3(.55, .54, .5) * slat * (1. - uNight * .9); paneGlow = lit * slat * want * power * .5; }
        if (type == 1. && g.y < rr.z) inside = 0.;
      }
      paneCol = mix(paneCol, frameCol * (.35 + .65 * (1. - uNight)), frame); paneGlow *= 1. - frame * .9; glassy *= 1. - frame;
      // The reveal of the opening, in shade.
      if (inside < .5) { paneCol = wall * (g.y < rr.z ? 1.1 : .55); paneGlow = lit * wall * want * power * .22; glassy = 0.; }
      paneCol = mix(paneCol, glassFar, fade); paneGlow = mix(paneGlow, lit * want * power * .8, fade); glassy = mix(glassy, 1., fade);
      rec = pane;
      if (type != 1. && type != 2. && !shop) {
        // Trim round the opening and a sill with its shadow.
        vec2 o = max(vec2(r.x - f.x, r.z - f.y), vec2(f.x - r.y, f.y - r.w)) * cell;
        float ring = max(o.x, o.y);
        float trim = (1. - smoothstep(.028, .028 + mmPx, ring)) * (1. - pane) * (1. - fade);
        if (type != 3.) wall = mix(wall, mix(wall * 1.18 + .05, vec3(.72, .69, .63), mat == 2. ? .75 : .35), trim * .9);
        float sill = step(abs(f.x - .5) * cell.x, (r.y - r.x) * .5 * cell.x + .035);
        float under = (r.z - f.y) * cell.y;
        wall *= 1. - .45 * sill * smoothstep(.03, .036, under) * (1. - smoothstep(.036, .075, under)) * (1. - fade);
      }
      if (shop) {
        // The sign over the shop.
        float band = smoothstep(.77 - fw.y, .77 + fw.y, f.y) * (1. - smoothstep(.95 - fw.y, .95 + fw.y, f.y));
        float ltr = step(.35, h21(vec2(floor(mm.x / .045), id.y + vSeed * 9.))) * step(abs(f.y - .86), .045) * step(.2, h21(vec2(floor(c.x), 3.)));
        wall = mix(wall, mix(accent * .28, vec3(.9, .86, .75), ltr * (1. - fade)), band);
        cityGlow += band * mix(accent * .12, vec3(1., .85, .6), ltr * (1. - fade)) * uNight * .8;
      }
    }
    float mixIn = mix(pane, area, fade);
    diffuseColor.rgb = mix(wall, paneCol, mixIn);
    paneGlow = mix(paneGlow, lit * afar * power * .8, fade);
    cityRough = mix(cityRough, .07 + .25 * fade, mixIn * glassy);
    cityMetal = mix(cityMetal, 0., mixIn);
    cityF0 = mix(.04, type == 1. ? .16 : .09, mixIn * glassy);
    // No two panes hang quite alike.
    if (mat > 6.5) { cityTilt *= 1. - mixIn; cityOcc = mix(cityOcc, 1., mixIn); }
    cityTilt += vec3((dice - .5) * .05, 0., (dice2 - .5) * .05) * mixIn * glassy * (1. - fade);
    cityGlow += paneGlow * mixIn;
    wall = diffuseColor.rgb;
  }
  diffuseColor.rgb = wall;
}
`
/**
 * Everything else. `aStyle`: glow at night, glow always, pattern + roughness, metalness.
 * Patterns: 1 pantiles, 2 solar panel, 3 stripes, 4 ribs, 5 slates, 6 planks, 7 rows of green, 8 leaves of a hedge, 9 stone blocks,
 * 10 straw or bark, 11 a window, 12 straw on a slope, 13 chips, 14 a cap with light in it. From 20 on: `biomes/kits/skins.ts`.
 */
const PLAIN = /* glsl */ `
float cityRough = .8, cityMetal = vStyle.w > 1.5 ? mod(vStyle.w, 10.) - 2. : vStyle.w;
{
  float pat = floor(vStyle.z + .001), rgh = vStyle.z - pat;
  if (rgh > .001) cityRough = rgh;
  // Patterns finer than a pixel are not worth working out. The last of them goes slowly.
  float broad = 1. - smoothstep(.07, .155, length(fwidth(vLP * vSz)));
  if (pat > 19.5) citySkin(pat, vLP * vSz, diffuseColor.rgb, cityRough, cityMetal);
  else if (pat > .5 && (pat == 2. || pat == 3. || broad > 0.)) {
    vec3 p = vLP * vSz;
    vec3 an = abs(vLN) * vec3(1., 1., 1.);
    // Along the eaves and up the slope.
    vec2 q = an.x > max(an.y, an.z) ? vec2(p.y, p.z) : vec2(p.x, an.y > .02 && an.z < .999 ? p.z * length(vec2(1., vSz.y * .5 / vSz.z)) : p.y);
    float px = max(length(fwidth(q)), 1e-4), run = an.x > max(an.y, an.z) ? p.y : p.x;
    vec3 col = diffuseColor.rgb;
    col *= 1. + (.2 * vn(q * 2.1 + vSeed * 50.) - .1) * broad;
    if (pat == 1. || pat == 5.) {
      vec2 size = pat == 1. ? vec2(.062, .09) : vec2(.1, .075);
      vec2 t = q / size; if (pat == 5.) t.x += .5 * mod(floor(t.y), 2.);
      vec2 id = floor(t), f = fract(t);
      float k = 1. - smoothstep(.02, .055, px);
      col *= 1. + ((h21(id + vSeed * 17.) - .5) * .34 - .4 * smoothstep(.16, 0., f.y) - (pat == 1. ? .3 * smoothstep(.55, 1., abs(f.x * 2. - 1.)) : .35 * (1. - smoothstep(.02, .06, min(f.x, 1. - f.x))))) * k;
      if (pat == 1.) cityTilt.x = sin(f.x * 6.283) * .5 * k;
      col = mix(col, vec3(.2, .22, .13), .3 * broad * smoothstep(.6, .85, vn(q * 3.3 + 9. + vSeed * 20.)));
    } else if (pat == 2.) {
      vec2 f = fract(q / vec2(.085, .085)); float k = 1. - smoothstep(.015, .05, px);
      vec2 big = min(fract(q / vec2(.34, .51)), 1. - fract(q / vec2(.34, .51))) * vec2(.34, .51);
      col = mix(vec3(.012, .02, .055), vec3(.12, .15, .22), k * (1. - smoothstep(.03, .08, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)))));
      col = mix(col, vec3(.55), k * (1. - smoothstep(.008, .014, min(big.x, big.y))));
      cityRough = .12; cityF0 = .1;
    } else if (pat == 3.) {
      float s = smoothstep(-px, px, sin(run * 6.283 / .16) * .025); col = mix(col, vec3(.86, .83, .76), s);
    } else if (pat == 4.) {
      float rb = fract(run / .07); float k = 1. - smoothstep(.015, .04, px); col *= 1. - k * .28 * smoothstep(.5, 1., abs(rb * 2. - 1.)); cityTilt.x = k * .4 * sin(rb * 6.283);
      col = mix(col, vec3(.27, .15, .08), .4 * broad * smoothstep(.62, .9, vn(p.xz * 2.7 + p.y + vSeed * 33.)));
    } else if (pat == 6.) {
      float rb = fract(q.y / .055), k = 1. - smoothstep(.012, .035, px); col *= 1. + k * ((h21(vec2(floor(q.y / .055), vSeed * 9.)) - .5) * .3 - .5 * (1. - smoothstep(.04, .1, min(rb, 1. - rb))));
    } else if (pat == 7.) {
      float k = 1. - smoothstep(.03, .1, px); col *= 1. + k * ((vn(p.xy * 28.) - .5) * .7 + (h21(floor(p.xy * 40.)) - .5) * .3);
    } else if (pat == 10.) {
      // Straw, bark and fur: strands that run down from the top.
      float k = 1. - smoothstep(.014, .06, px); vec2 s = vec2(atan(p.y, p.x) * (length(p.xy) + .1) * 34., p.z * 5.);
      col *= 1. + k * ((vn(s) - .5) * .75 + (vn(s * vec2(2.3, .6) + 7.) - .5) * .4 - .22 * smoothstep(.75, 1., fract(p.z / .13 + vn(s * .3) * .5)));
    } else if (pat == 12.) {
      float k = 1. - smoothstep(.014, .06, px); vec2 s = vec2(q.x * 34., q.y * 5.);
      col *= 1. + k * ((vn(s) - .5) * .75 + (vn(s * vec2(2.3, .6) + 7.) - .5) * .4 - .26 * smoothstep(.7, 1., fract(q.y / .17 + vn(s * vec2(.2, .1)) * .3)));
    } else if (pat == 13.) {
      // Chips: every one lies its own way, some of them blued, some of them gold.
      float k = 1. - smoothstep(.02, .09, px); vec2 g = p.xy * 46. + vec2(vn(p.xy * 9.), vn(p.yx * 9. + 5.)) * 2.4; g = mat2(.8, -.6, .6, .8) * g * vec2(1., .42);
      vec2 id = floor(g), f = fract(g); float a = h21(id), b = h21(id + 31.);
      col *= mix(1., (.55 + .75 * a) * (1. - .55 * smoothstep(.3, .5, max(abs(f.x - .5), abs(f.y - .5)))), k);
      col = mix(col, b > .84 ? vec3(.62, .42, .12) : b < .1 ? vec3(.13, .25, .48) : col, k * .8);
      cityTilt = (vec3(a, b, h21(id + 77.)) - .5) * 1.3 * k;
    } else if (pat == 9.) col = brickwork(col, q, vec2(.26, .12), .005, vSeed, cityRough, .16);
    diffuseColor.rgb = col;
  }
  // A window: dark glass by day, and its own color once the light is on.
  cityGlow = diffuseColor.rgb;
  if (pat == 11.) { diffuseColor.rgb = mix(vec3(.022, .034, .045), diffuseColor.rgb, .015 + .05 * vLP.z * vLP.z); cityF0 = .1; }
  // A cap with light in it: bright round the rim, dark on the crown, so that it keeps its shape at night.
  if (pat == 14.) cityGlow *= mix(1.25, .12, smoothstep(0., .95, vLP.z)) * (.86 + .14 * cos(atan(vLP.y, vLP.x) * 12.));
}
cityGlow *= (min(vStyle.x, 4.5) * uNight * .8 + vStyle.y);
`
const WEATHER = /* glsl */ `
{
  float up = smoothstep(.55, .8, vWN.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .85, .92), uSnow * up * .92);
  diffuseColor.rgb *= 1. - .22 * uWet;
  cityRough = mix(cityRough, .3, max(uWet * .75 * up, 0.));
  cityMetal = mix(cityMetal, .55, uSnow * up);
}
`
type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }
type Kind = 'facade' | 'plain'
/** Give a lit material the growing, collapsing, snowed-on, glowing behaviour of the city. */
/** `door`: with holes, for a tile that is just changing its shape. Only then: the graphics chip cannot skip what is hidden behind something with holes. */
const cityMaterial = (uniforms: Uniforms, kind: Kind | boolean, radial = false, door = false) => {
  const what: Kind = kind === true ? 'facade' : kind === false ? 'plain' : kind
  // Moved forward as much as the ground is, or what lies flat on it would be under it from afar and come up as you get near.
  const m = new MeshStandardMaterial({
    color: '#fff',
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  m.defines = {
    ...m.defines,
    ...(radial && { RADIAL: 1 }),
    ...(what === 'facade' && { FACADE: 1 }),
    ...(door && { DOOR: 1 }),
  }
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_V}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\n${SIZE_V}\nvec3 cityAt = position; cityMove(cityAt, objectNormal, vSz);`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed = cityAt;\n${VARY_V}`)
      .replace('#include <project_vertex>', PROJECT + LOOK_V)
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `${COMMON_F}\n${SKINS}\nvoid main() {${door ? '\nfloat door = cityDoor(gl_FragCoord.xy); if (door < vDoor.x || door >= vDoor.y) discard;' : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${what === 'facade' ? FACADE : PLAIN}\n${WEATHER}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cityRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cityMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + cityTilt);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cityGlow;')
    relight(s, uniforms, 'cityPos')
  }
  m.customProgramCacheKey = () => `city-${what}-${String(radial)}-${String(door)}`
  return m
}
/** The city as the sun sees it: every part at its own size, however far off you are, and no wind. */
const castMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    uniforms,
    side: BackSide,
    colorWrite: false,
    vertexShader: `${COMMON_V}\nvoid main(){ vec4 p = instanceMatrix * vec4(position, 1.); p.xyz = cityDeform(p.xyz); gl_Position = projectionMatrix * viewMatrix * modelMatrix * p; }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
  })
/** Light lying on the ground under a lamp: it multiplies what is there, so asphalt stays asphalt. Only at night. */
const poolMaterial = (uniforms: Uniforms, radial = false) => {
  const m = new MeshBasicMaterial({
    transparent: true,
    blending: CustomBlending,
    blendSrc: DstColorFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    fog: false,
  })
  if (radial) {
    m.defines = { ...m.defines, RADIAL: 1 }
  }
  m.customProgramCacheKey = () => `pool-${String(radial)}`
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SIZE_V}\n${VARY_V}`)
      .replace('#include <project_vertex>', PROJECT)
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${COMMON_F}\nvoid main() {`).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        float rr = length(vLP.xy) * 2.; float g = max(0., 1. - rr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .78, .5), .4) * g * g * (vStyle.x * uNight + vStyle.y) * 2.6 * clamp(vAlive, 0., 1.);`,
    )
  }
  return m
}
export interface Materials {
  facade: Material
  plain: Material
  pool: Material
  cast: Material
  /** The same two for whatever is just changing its shape. */
  doors: { facade: Material; plain: Material }
}
export const makeMaterials = (u: Uniforms, radial = false): Materials => ({
  facade: cityMaterial(u, 'facade', radial),
  plain: cityMaterial(u, 'plain', radial),
  pool: poolMaterial(u, radial),
  cast: castMaterial(u),
  doors: { facade: cityMaterial(u, 'facade', radial, true), plain: cityMaterial(u, 'plain', radial, true) },
})
export const beamMaterial = () =>
  new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: CustomBlending,
    blendSrc: DstColorFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  })
/**
 * For things that move: vertices carry their own paint. Paint alpha: 0 lit normally, >0 glows at night,
 * and exactly 2 or more glows always. A white paint takes the instance colour. For people, -1 to -4 are
 * the left and right leg and the left and right arm, which swing as they walk. Exactly 0.5 is a window lit from inside after dark.
 * -11 and -12 are the left and right indicators, -13 the brake lights, -14 and -15 two blue lights that take turns, -16 the headlamps: see `aLamp`.
 *
 * `lamps`: each vehicle says which of its lights are on (`aLamp`: left, right, brakes or -1 for parked with everything off, blue).
 * `beast`: an animal. `aGait` is how far through a step, how long the steps are, how far its head is down, and how wide its wings beat; `aHinge` is
 * where each corner turns about. Paint alpha -1 to -4 are the four legs, -5 the head and neck, -6 the wings, -7 oars.
 * `aFade`, if there is any: how much of it is there. Above 0 that share of its pixels, below 0 the other ones, so that -.3 fills the holes that .7 leaves. 0 is all of it.
 * `gait`: each walker says how far through a step it is (`aGait`: phase, swing, what the arms do, and a number for looks).
 */
export const moverMaterial = (
  u: Uniforms,
  options: { walk?: boolean; lamps?: boolean; gait?: boolean; beast?: boolean } = {},
) => {
  const m = new MeshStandardMaterial({ side: DoubleSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 paint; varying vec4 vPaint; uniform float uWalk, uTime, uPanic, uFlood;
        varying vec4 vLamp; varying float vLook; attribute float aFade; varying float vFade;
        ${options.lamps ? 'attribute vec4 aLamp;' : ''}${options.gait || options.beast ? 'attribute vec4 aGait;' : ''}${options.beast ? 'attribute vec2 aHinge;' : ''}
        ${options.walk ? 'attribute vec4 aA; attribute vec4 aB; attribute vec3 aUp; vec3 wdir, wup;' : ''}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        ${
          options.walk
            ? `
        float wl = max(distance(aA.xyz, aB.xyz), .01);
        float ws = mod(uWalk * aB.w + aA.w * wl * 2., wl * 2.);
        float fwdDir = ws < wl ? 1. : -1.;
        wdir = normalize(aB.xyz - aA.xyz + 1e-5) * fwdDir;
        wup = normalize(aUp - wdir * dot(aUp, wdir));
        objectNormal = wdir * objectNormal.x + cross(wup, wdir) * objectNormal.y + wup * objectNormal.z;`
            : ''
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPaint = paint; vFade = aFade;
        vLamp = ${options.lamps ? 'aLamp' : 'vec4(0.)'};
        vLook = ${options.gait ? 'aGait.w' : '-1.'};
        ${
          options.gait
            ? `
        if (paint.a < -.5 && paint.a > -4.5) {
          float limb = floor(-paint.a + .5);
          float arm = step(2.5, limb), way = mod(limb, 2.) < .5 ? 1. : -1.;
          float hip = arm > .5 ? .258 : .17;
          // A foot on the ground goes back as fast as the body goes forward, so nobody skates.
          float wave = asin(clamp(sin(aGait.x) * .985, -1., 1.)) * .6366;
          float an = wave * way * aGait.y * (arm > .5 ? -.5 : .5);
          float lift = (1. - arm) * max(0., -cos(aGait.x) * way) * .03 * min(1., aGait.y);
          if (arm > .5) {
            float pose = aGait.z, t = uTime * 2.6 + aGait.w * 60.;
            if (pose > 4.5) an = 1.25;
            else if (pose > 3.5) an = way > 0. ? an : .95;
            else if (pose > 2.5) an = 2.3 + sin(t * 2.6 + way) * .5;
            else if (pose > 1.5) an = way > 0. ? .5 + .45 * max(0., sin(t) + sin(t * 1.7)) : .06;
            else if (pose > .5) an = way > 0. ? an : 1.9;
            an += uPanic * 2.2 * (1. - step(.5, pose));
          }
          float l = hip - transformed.z;
          transformed.x += sin(an) * l; transformed.z = hip - cos(an) * l + lift;
        }
        transformed.z += abs(cos(aGait.x)) * .008 * aGait.y;`
            : ''
        }
        ${
          options.beast
            ? `
        if (paint.a < -.5) {
          float part = floor(-paint.a + .5);
          if (part < 5.5) {
            // Legs in pairs across; the head goes down to eat and nods a little on the way.
            float leg = part < 1.5 || part > 3.5 ? 0. : 3.1416;
            float an = part < 4.5 ? sin(aGait.x + leg) * aGait.y : aGait.z + sin(aGait.x * 2.) * .07 * min(1., aGait.y * 3.);
            vec2 q = transformed.xz - aHinge;
            transformed.xz = aHinge + vec2(q.x * cos(an) + q.y * sin(an), -q.x * sin(an) + q.y * cos(an));
          } else if (part > 6.5) {
            // Oars: forward through the air, back through the water.
            float side = sign(transformed.y), an = sin(aGait.x) * aGait.w * side;
            vec2 at = vec2(aHinge.x, aHinge.y * side), q = transformed.xy - at;
            transformed.xy = at + vec2(q.x * cos(an) - q.y * sin(an), q.x * sin(an) + q.y * cos(an));
            transformed.z += abs(q.y) * (cos(aGait.x) * .34 * aGait.w + .02);
          } else {
            // Wings: the hand follows the arm.
            float side = sign(transformed.y), out_ = abs(transformed.y) - aHinge.x;
            float beat = sin(aGait.x - out_ * 1.4 / max(aHinge.y, .01)) * aGait.w + .12;
            transformed.y = side * (aHinge.x + out_ * cos(beat)); transformed.z += out_ * sin(beat);
          }
        }
        transformed.z += abs(sin(aGait.x)) * .035 * aGait.y * step(.01, aGait.y);`
            : ''
        }
        ${
          options.walk
            ? `
        float wt = ws < wl ? ws / wl : 2. - ws / wl;
        float size = .9 + .22 * fract(aA.w * 7.7);
        float ph = ws * 21. + aA.w * 40.;
        if (paint.a < -.5) {
          float limb = floor(-paint.a + .5);
          float arm = step(2.5, limb), way = mod(limb, 2.) < .5 ? 1. : -1.;
          float hip = arm > .5 ? .285 : .165;
          float an = sin(ph) * way * (arm > .5 ? -.55 : .62) + arm * uPanic * 2.4;
          float l = hip - transformed.z;
          transformed.x += sin(an) * l; transformed.z = hip - cos(an) * l;
        }
        transformed *= size;
        float hop = abs(cos(ph)) * .009 + abs(sin(uWalk * aB.w * 9. + aA.w * 40.)) * .13 * uPanic;
        transformed = wdir * transformed.x + cross(wup, wdir) * transformed.y + wup * (transformed.z + hop);
        transformed += mix(aA.xyz, aB.xyz, wt);
        // Everybody can swim.
        float sea = (modelMatrix[2][2] < .5 || aUp.z < .5 ? -999. : uFlood) - .2 + sin(uTime * 2. + aA.w * 60.) * .03;
        if (aA.z < sea) transformed.z += sea - aA.z;`
            : ''
        }`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vPaint, vLamp; varying float vLook, vFade; uniform float uNight, uSnow;',
      )
      .replace(
        '#include <color_fragment>',
        `if (vFade != 0.) { float door = cityDoor(gl_FragCoord.xy); if (vFade > 0. ? door >= vFade : door < 1. + vFade) discard; }
#include <color_fragment>`,
      )
      .replace(
        '#include <color_fragment>',
        `
        vec3 own = vPaint.rgb;
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        if (own.r > .99 && own.g > .99 && own.b > .99) own = vColor.rgb;
        #endif
        // Exactly a half: a window with people behind it.
        float cabin = step(abs(vPaint.a - .5), .02);
        // Not everybody wears the same trousers, or has the same hair and skin.
        if (vLook >= 0.) {
          float a = fract(vLook * 7.31), b = fract(vLook * 13.7), h = fract(vLook * 29.3);
          if (vPaint.a < -.5 && vPaint.a > -2.5) own = own.r > .03 ? (a < .3 ? vec3(.035, .05, .11) : a < .5 ? vec3(.02) : a < .7 ? vec3(.2, .15, .09) : a < .85 ? vec3(.11, .12, .13) : vec3(.16, .05, .05)) : own;
          else if (own.r > .4 && own.r < .75 && own.g < .45) own *= b < .55 ? 1. : b < .8 ? .55 : .24;
          else if (own.r < .06 && own.g < .04) own = h < .4 ? own : h < .6 ? vec3(.012) : h < .75 ? vec3(.33, .2, .07) : h < .86 ? vec3(.2, .06, .02) : vec3(.5, .49, .47);
        }
        diffuseColor.rgb = own;
        // Dark blue is glass, everything else is paint.
        float glassy = step(own.r * 1.5, own.b) * step(own.b, .06);
        float cityRough = mix(${options.walk || options.gait || options.beast ? '.85' : '.38'}, .06, glassy);
        cityF0 = mix(.045, .12, glassy);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cityRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace(
        '#include <emissivemap_fragment>',
        `
        float glow = max(vPaint.a, 0.);
        totalEmissiveRadiance += cabin > .5 ? vec3(1., .74, .42) * .75 * uNight : own * (glow >= 2. ? min(glow, 3.) : glow * uNight * 1.3 + step(1.5, glow) * .25);
        if (vPaint.a < -10.5) {
          float code = floor(-vPaint.a + .5);
          totalEmissiveRadiance += own * (code < 11.5 ? vLamp.x * 3. : code < 12.5 ? vLamp.y * 3. : code < 13.5 ? (vLamp.z < -.5 ? 0. : uNight * 1.1 + vLamp.z * 2.6) : code < 14.5 ? max(0., vLamp.w) * 4. : code < 15.5 ? max(0., -vLamp.w) * 4. : vLamp.z < -.5 ? 0. : .25 + uNight * 2.2);
        }`,
      )
    relight(s, u)
  }
  m.customProgramCacheKey = () =>
    `mover-${String(!!options.walk)}-${String(!!options.lamps)}-${String(!!options.gait)}-${String(!!options.beast)}`
  return m
}
