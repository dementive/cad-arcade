/** What the drive-in is made of: the film and its screen shader, the beam from the booth, the parked cars and their people. */

import { must } from '../../../core/must'
import { paint } from '../render/kit'
import { box } from '../render/models'
import { NOISE } from './bits'
import { type BufferGeometry, BufferAttribute, CanvasTexture, LinearFilter, BoxGeometry } from 'three'

export const FILM = 64
export const LENGTH = 150
export const h1 = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

// ------------------------------------------------------------------------------------------------ the film

export const FILM_FRAG = (aspect: number) => /* glsl */ `
varying vec2 vUv;
uniform float uT, uOn; uniform sampler2D tText;
const float ASP = ${aspect.toFixed(3)};
const float PI = 3.14159265;
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float seven(vec2 p, int n){
  float d = 1e3;
  bool a = n == 2 || n == 3 || n == 5, b = n == 1 || n == 2 || n == 3 || n == 4, c = n == 1 || n == 3 || n == 4 || n == 5, dd = n == 2 || n == 3 || n == 5, e = n == 2, f = n == 4 || n == 5, g = n == 2 || n == 3 || n == 4 || n == 5;
  if (a) d = min(d, sdBox(p - vec2(0., .45), vec2(.2, .06)));
  if (g) d = min(d, sdBox(p, vec2(.2, .06)));
  if (dd) d = min(d, sdBox(p + vec2(0., .45), vec2(.2, .06)));
  if (f) d = min(d, sdBox(p - vec2(-.27, .22), vec2(.06, .2)));
  if (b) d = min(d, sdBox(p - vec2(.27, .22), vec2(.06, .2)));
  if (e) d = min(d, sdBox(p - vec2(-.27, -.22), vec2(.06, .2)));
  if (c) d = min(d, sdBox(p - vec2(.27, -.22), vec2(.06, .2)));
  return d;
}
// The leader: a clock wipe, cross hairs and the count.
float leader(vec2 p, float t){
  float r = length(p), a = atan(p.y, p.x);
  float L = .12 + .04 * hash12(p * 40.);
  float wipe = step(fract((PI / 2. - a) / (2. * PI)), fract(t)) * smoothstep(.45, .3, r);
  L += wipe * .22;
  L += smoothstep(.012, .0, abs(r - .42)) * .8 + smoothstep(.01, .0, abs(r - .33)) * .6;
  L += smoothstep(.006, .0, min(abs(p.x), abs(p.y))) * .5 * step(r, .5);
  int n = 5 - int(floor(t));
  L += smoothstep(.01, -.01, seven(p / .3, n) * .3) * .95;
  return L;
}
float sky(vec2 p, float t){
  float L = .03 + .24 * smoothstep(.55, -.32, p.y);
  float st = hash12(floor(p * 90.));
  L += step(.992, st) * .6 * smoothstep(-.1, .3, p.y);
  vec2 m = p - vec2(-.62, .34);
  L += smoothstep(.07, .065, length(m)) * (.55 - .12 * step(length(m - vec2(.02, .01)), .02) - .08 * step(length(m + vec2(.02, .025)), .015)) ;
  L += smoothstep(.2, .07, length(m)) * .1;
  return L;
}
float beams(vec2 p, float t){
  float L = 0.;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 o = vec2(-.7 + fi * 1.4, -.3);
    float ang = PI / 2. + sin(t * .5 + fi * 2.1) * .5;
    vec2 d = p - o;
    float a = atan(d.y, d.x);
    float k = smoothstep(.07, 0., abs(a - ang) * length(d) * .0 + abs(a - ang)) * smoothstep(1.4, 0., length(d));
    L += k * .3;
  }
  return L;
}
float mill(vec2 p, vec2 c, float R, float rot, out float lit){
  vec2 q = p - c;
  lit = 0.;
  float L = -1.;
  // The shank going up out of the picture, the body of the cutter, then its face as seen from below.
  float shank = step(abs(q.x), R * .17) * step(0., q.y + .02);
  float body = step(abs(q.x), R * .96) * step(-.01, q.y) * step(q.y, R * .5);
  float taper = step(abs(q.x), mix(R * .96, R * .17, smoothstep(R * .5, R * 1.5, q.y))) * step(R * .5, q.y);
  vec2 e = vec2(q.x, q.y / .34);
  float disc = step(length(e), R);
  float side = clamp(q.x / R * .5 + .5, 0., 1.);
  float tone = .05 + .36 * pow(sin(side * PI), .8) + .1 * step(.5, fract(q.y * 38.)) * step(0., q.y);
  if (shank + body + taper > 0.) L = tone * .9 + .05;
  if (disc > 0.) {
    L = .2 + .18 * (-e.y / R) + .1 * sin(length(e) * 40.);
    float ring = smoothstep(.04, .0, abs(length(e) - R * .97));
    L += ring * .6;
    // Ten inserts round the rim by folding the angle, six bolts round the bore the same way.
    float an = atan(e.y, e.x) - rot;
    float cell = 6.28318 / 10.;
    float la = mod(an + cell * .5, cell) - cell * .5;
    vec2 d = (vec2(cos(la), sin(la)) * length(e) - vec2(R * .8, 0.)) / (R * .1);
    L = mix(L, .03, smoothstep(1.7, 1.5, length(d * vec2(.8, 1.2))));
    L = mix(L, .98, smoothstep(1., .8, length(d * vec2(1., 1.6))));
    float bore = length(e) / R;
    L = mix(L, .06, smoothstep(.3, .26, bore));
    float lb = mod(atan(e.y, e.x) - rot * .5 + .5236, 1.0472) - .5236;
    L = mix(L, .9, smoothstep(.03, .02, length(vec2(cos(lb), sin(lb)) * bore - vec2(.17, 0.))));
    lit = 1.;
  }
  return L;
}
float runner(vec2 p, float x, float y, float s, float t){
  vec2 q = (p - vec2(x, y)) / s;
  float ph = t * 14.;
  float d = length(q - vec2(0., 1.9)) - .22;
  d = min(d, sdSeg(q, vec2(0., 1.0), vec2(.15, 1.7)) - .13);
  d = min(d, sdSeg(q, vec2(0., 1.0), vec2(sin(ph) * .55, 0.)) - .1);
  d = min(d, sdSeg(q, vec2(0., 1.0), vec2(-sin(ph) * .55, 0.)) - .1);
  d = min(d, sdSeg(q, vec2(.1, 1.55), vec2(.1 + sin(ph + 3.1) * .5, 1.1)) - .08);
  return smoothstep(.03, -.03, d);
}
float scene(vec2 p, float t, float tf){
  float cut = .22;
  // Where the cutter is at this time.
  float rise = smoothstep(18., 27., t);
  float sweep = smoothstep(27., 45., t);
  float sink = smoothstep(45., 52., t);
  vec2 c = vec2(mix(.42, -.45, sweep) + .02 * sin(t * 1.9), mix(-.55, .1, rise) - .62 * sink + .012 * sin(t * 7.3));
  float R = .28;
  float shake = (smoothstep(28., 30., t) - smoothstep(45., 47., t)) * .008;
  p += (vec2(hash11(tf * 24. + 1.), hash11(tf * 24. + 9.)) - .5) * shake * 2.;
  float L = sky(p, t) + beams(p, t) * (1. - sink * .5);
  // The mill is behind the town, the town in front of it.
  float lit;
  float m = mill(p, c, R, t * 2.6, lit);
  if (m >= 0.) L = m;
  // Town: a column of houses each, lower where the cutter has gone by.
  float N = 22., w = ASP / N;
  float ci = floor((p.x + ASP * .5) / w);
  float cx = -ASP * .5 + (ci + .5) * w;
  float h0 = .07 + .3 * hash11(ci * 7.13) * hash11(ci * 3.1 + 2.) + .05;
  float passed = smoothstep(c.x - .03, c.x - .09, cx) * smoothstep(27., 29., t);
  float hh = mix(h0, h0 * .22 + .01, passed);
  float base = -.3;
  float inside = step(base, p.y) * step(p.y, base + hh) * step(abs(p.x - cx), w * .46);
  if (inside > 0.) {
    L = .035;
    vec2 g = vec2((p.x - cx + w * .46) / (w * .92) * 3., (p.y - base) / .035);
    vec2 gi = floor(g), gf = fract(g);
    float on = step(.62, hash12(gi + ci * 13.1 + floor(tf * .5) * .0)) * step(.25, gf.x) * step(gf.x, .75) * step(.3, gf.y) * step(gf.y, .8);
    L += on * .75 * (1. - passed);
  }
  // The street, and people running along it.
  if (p.y < base) L = .1 + .1 * smoothstep(-.5, base, p.y);
  float run = 0.;
  for (int i = 0; i < 2; i++) { float fi = float(i) * 1.7; float sp = .12 + fi * .02; run = max(run, runner(p, 1.3 - mod(t * sp + fi * .73, 2.8), -.43 - fi * .03, .05 + fi * .006, t + fi)); }
  run *= smoothstep(22., 25., t) * (1. - sink);
  L = mix(L, .02, run);
  // Sparks where it bites.
  float sp = 0.;
  if (t > 28. && t < 46.) for (int i = 0; i < 8; i++) {
    float fi = float(i) * 1.7;
    float age = fract(tf * 1.7 + hash11(fi));
    vec2 o = c + vec2(cos(fi * 2.3), sin(fi * 2.3) * .34) * R * .98;
    vec2 v = vec2(cos(fi * 5.1), .6 + sin(fi * 3.7) * .4) * .25;
    vec2 pos = o + v * age + vec2(0., -age * age * .25);
    sp += smoothstep(.007, .0, length(p - pos)) * (1. - age);
  }
  L += sp * 1.2;
  // Flashes now and then.
  float fl = 0.;
  for (int i = 0; i < 4; i++) { float ts = 28.5 + float(i) * 4.9 + float(i * i) * .35; fl += smoothstep(0., .04, t - ts) * exp(-max(0., t - ts) * 8.) * step(ts, t); }
  L += fl * .55 * (1. - sink * .6);
  return L;
}
void main(){
  float t = mod(uT, ${FILM}.);
  float tf = floor(t * 24.) / 24.;
  float fr = floor(uT * 24.);
  vec2 uv = vUv;
  // The gate: the picture jumps a little, and now and then a lot.
  vec2 j = (vec2(hash11(fr), hash11(fr + 4.)) - .5) * .006 + step(.985, hash11(floor(fr / 2.))) * (vec2(hash11(fr + 2.), hash11(fr + 6.)) - .5) * .04;
  vec2 p = (uv + j - .5) * vec2(ASP, 1.);
  float L = 0.;
  float fade = 1.;
  if (t < 6.) L = leader(p, t);
  else if (t < 7.) L = .02;
  else if (t < 15.) {
    float k = (t - 7.) / 8.;
    vec2 q = vec2(uv.x, .5 + uv.y * .5);
    q = (q - vec2(.5, .75)) / (1. + k * .05) + vec2(.5, .75);
    L = texture2D(tText, q).r * (.85 + .3 * hash11(fr * 1.3));
    L += .03;
    fade = smoothstep(0., .6, t - 7.) * smoothstep(15., 14., t);
  } else if (t < 54.) {
    L = scene(p, t, tf);
    fade = smoothstep(15., 16.5, t) * smoothstep(54., 52.5, t);
  } else if (t < 62.) {
    // The end, with an iris that closes on it.
    float iris = smoothstep(.0, 1., 1. - (t - 58.) / 4.) * 1.2;
    vec2 q = vec2(uv.x, uv.y * .5);
    L = texture2D(tText, q).r * smoothstep(.0, .5, t - 54.) + .02;
    L *= step(length(p), mix(.0, 1.3, clamp(iris, 0., 1.))) ;
  } else L = 0.;
  L *= fade;
  // The film itself: grain, flicker, scratches, dust and the dark corners.
  L *= .9 + .2 * hash11(fr * 1.7);
  L += (hash12(uv * 700. + fr) - .5) * (.05 + .1 * L);
  float x0 = hash11(floor(fr / 3.) + 3.);
  L += smoothstep(.0012, .0, abs(uv.x - x0)) * step(.55, hash11(floor(fr / 3.) + 5.)) * .35;
  vec2 dc = floor(uv * 26.);
  float dust = step(.9985, hash12(dc + fr * .37)) * smoothstep(.5, .1, length(fract(uv * 26.) - .5));
  L = mix(L, hash11(fr) > .5 ? 0. : 1., dust * .7);
  L *= 1. - .55 * pow(length(uv - .5) * 1.5, 2.2);
  L = clamp(L, 0., 1.5);
  L = pow(L, 1.35) * 1.05;
  vec3 col = vec3(L) * vec3(.93, .98, 1.06);
  gl_FragColor = vec4(col * uOn, 1.);
}`
export const SCREEN_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`

export const text = () => {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const g = must(c.getContext('2d'))
  g.fillStyle = '#000'
  g.fillRect(0, 0, 1024, 1024)
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const face = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif'
  g.font = `900 58px ${face}`
  g.fillText('ATTACK OF THE', 512, 150, 900)
  g.font = `900 148px ${face}`
  g.fillText('50 MM', 512, 262, 960)
  g.font = `900 138px ${face}`
  g.fillText('FACE MILL', 512, 402, 960)
  g.font = `600 30px ${face}`
  g.fillText('IN GLORIOUS CHATTER-VISION', 512, 480, 900)
  g.font = `900 170px ${face}`
  g.fillText('THE END', 512, 790, 960)
  g.font = `600 30px ${face}`
  g.fillText('NO PARTS WERE SCRAPPED IN THE MAKING OF THIS FILM', 512, 930, 960)
  const t = new CanvasTexture(c)
  t.minFilter = t.magFilter = LinearFilter
  t.generateMipmaps = false
  return t
}

// ------------------------------------------------------------------------------------------------ the pieces

export const BEAM_VERT = /* glsl */ `varying vec3 vWP, vN; varying float vS; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vS = uv.x; gl_Position = projectionMatrix * viewMatrix * w; }`
export const BEAM_FRAG = /* glsl */ `
${NOISE}
varying vec3 vWP, vN; varying float vS;
uniform float uTime, uBright, uOn; uniform vec3 uTravel;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float f = abs(dot(normalize(vN), V));
  float dust = .5 + 1.1 * vnoise(vWP * 5. + vec3(uTime * .21, -uTime * .13, uTime * .09)) * (.5 + .5 * vnoise(vWP * 13. - uTime * .3));
  // Seen from the side it is hardly there; looking along it, from behind the cars, it shows.
  float look = pow(max(0., dot(-V, uTravel)), 2.);
  float a = pow(f, 2.2) * mix(1.3, .5, vS) * dust * uBright * uOn * (.06 + .94 * look);
  gl_FragColor = vec4(.78, .86, 1.0, a * .035);
}`

/** What belongs to nobody in particular: switch off the lamps that a parked car does not have on. */
export const parked = (g: BufferGeometry) => {
  const a = g.getAttribute('paint')
  if (a instanceof BufferAttribute) {
    for (let i = 0; i < a.count; i++) {
      if (a.getW(i) < -10.5) {
        a.setW(i, 0)
      }
    }
  }
  return g
}
export const CARS = [
  '#7a1f2a',
  '#2f5d8a',
  '#c9b27a',
  '#3f6a4f',
  '#b8472f',
  '#e2ddd0',
  '#2b2d31',
  '#d8a838',
  '#7a8794',
  '#8f4a6a',
  '#e8e2d2',
]
export const SHIRTS = [
  '#b5503f',
  '#3f6d7f',
  '#c9973f',
  '#e4ddce',
  '#4d5f8f',
  '#6d7f4f',
  '#8f5575',
  '#40464f',
  '#35705f',
  '#a34a5a',
]

/** Board and batten walls on a dark core: `boards` are the colours, `trim` the corner posts and the skirt. `cx, cy`: the middle, `w` along x, `d` along y. */
export const siding = (
  cx: number,
  cy: number,
  w: number,
  d: number,
  hgt: number,
  trim: string,
  boards: Array<string>,
  seed: number,
) => {
  const out: Array<BufferGeometry> = [box(cx, cy, 0, w, d, hgt, '#3d3226')]
  const bw = 0.034
  for (const sy of [-1, 1]) {
    for (let i = 0; i < Math.round(w / bw); i++) {
      out.push(
        box(
          cx - w / 2 + (i + 0.5) * (w / Math.round(w / bw)),
          cy + sy * (d / 2 + 0.002),
          0,
          (w / Math.round(w / bw)) * 0.88,
          0.005,
          hgt - 0.01,
          boards[Math.floor(h1(i * 3.1 + seed + sy) * boards.length)]!,
        ),
      )
    }
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < Math.round(d / bw); i++) {
      out.push(
        box(
          cx + sx * (w / 2 + 0.002),
          cy - d / 2 + (i + 0.5) * (d / Math.round(d / bw)),
          0,
          0.005,
          (d / Math.round(d / bw)) * 0.88,
          hgt - 0.01,
          boards[Math.floor(h1(i * 5.3 + seed + sx) * boards.length)]!,
        ),
      )
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      out.push(box(cx + (sx * w) / 2, cy + (sy * d) / 2, 0, 0.02, 0.02, hgt, trim))
    }
  }
  out.push(box(cx, cy, 0, w + 0.016, d + 0.016, 0.02, trim), box(cx, cy, hgt - 0.02, w + 0.016, d + 0.016, 0.02, trim))
  return out
}
/** A roof with an overhang and rows of tiles. */
export const tiles = (cx: number, cy: number, w: number, d: number, z: number, colors: Array<string>) => {
  const out: Array<BufferGeometry> = [box(cx, cy, z, w, d, 0.02, '#2a2a2e')]
  const n = Math.round(d / 0.034)
  for (let r = 0; r < n; r++) {
    out.push(
      paint(
        new BoxGeometry(w * 0.99, (d / n) * 1.35, 0.008)
          .rotateX(0.2)
          .translate(cx, cy - d / 2 + (r + 0.5) * (d / n), z + 0.022),
        colors[r % colors.length]!,
      ),
    )
  }
  out.push(box(cx, cy, z + 0.02, w, d, 0.002, '#2a2a2e'))
  return out
}
