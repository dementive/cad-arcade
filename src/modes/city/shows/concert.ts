import { must } from '../../../core/must'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  type Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  Object3D,
  type ShaderMaterial,
  SphereGeometry,
  Quaternion,
  Vector3,
} from 'three'
import { TAU } from './strokes'
import { Pass } from '../sky/pass'
import { paint } from '../render/kit'
import { box, faces, slab } from '../render/models'
import { blocked, carved } from '../people/still'
import { S } from '../people/rig'
import type { Look } from '../people/look'
import { faded, glowing, join, Mesher, NOISE, type V3, smooth } from './bits'
import { fire } from './fire'
import type { Event } from './here'
import { near } from './near'

/*
 * An open-air concert. Local frame: x to the right as the audience sees it, y towards the audience, z up; the stage front is at y = 0. One unit is a stage that is 3.4 wide,
 * and the whole is scaled to the clearing. Everything static is built here and moved into the world once; everything that moves is placed in the world every frame.
 */

const BPM = 118
const BEAT = 60 / BPM
const LENGTH = 120
const DECK = 0.14
const ROOF = 1.75
/** Where in local y the middle of the clearing is. */
const CY = 0.75
const NAME = 'THE SPINDLE CRASHERS'
const SIZE = 0.2
/** The band stands a quarter again as tall as the people in front of it, so that it can be seen from the field. */
const BAND = 1.25
const DRUMMER = [0, -1.27]

/** Colour for a number of steps along the lights' palette: the same in the shaders. */
const pal = (k: number, out: Color) => {
  const f = (o: number) => Math.pow(0.5 + 0.5 * Math.cos(TAU * (k * 0.16 + o)), 1.8)
  return out.setRGB(f(0), f(0.33), f(0.67))
}
const GLSL_PAL = /* glsl */ `vec3 pal(float k){ return pow(.5 + .5 * cos(6.2832 * (k * .16 + vec3(0., .33, .67))), vec3(1.8)); }`

const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}

// ------------------------------------------------------------------------------------------------ the wall

const WALL = { w: 2.5, h: 1.12, z: 0.5, y: -1.4, curve: 0.08 }
const WALL_VERT = /* glsl */ `varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const WALL_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vWP;
uniform float uBeat, uTime, uOn; uniform sampler2D tName;
const float PI = 3.14159265;
const float ASPECT = ${(WALL.w / WALL.h).toFixed(3)};
${GLSL_PAL}
float sdRoundBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }

// Colour fields: stripes and rings that change over on the beat.
vec3 fields(vec2 p, float b){
  float k = floor(b / 4.);
  vec3 c1 = pal(k), c2 = pal(k + 2.5);
  float st = smoothstep(.42, .58, .5 + .5 * sin((p.x * 1.3 + p.y * .8) * 5. - b * .7));
  vec2 m = vec2(sin(b * .31) * .6, cos(b * .23) * .22);
  float ring = smoothstep(.035, .0, abs(length(p - m) - fract(b * .25) * 1.4));
  vec3 col = mix(c1, c2, st) * .8 + ring * (1. - fract(b * .25)) * vec3(1.3);
  col += pal(k + 4.) * smoothstep(.55, 0., length(p - vec2(-m.x, m.y))) * .5;
  return col * (.55 + .75 * pow(1. - fract(b), 2.5));
}
// A pocket in a plate, cut from the outside in: the toolpath draws itself, and the tool is the bright end.
vec3 toolpath(vec2 p, float b){
  float T = b / 20., cyc = floor(T), pr = fract(T);
  vec3 col = vec3(.008, .02, .045);
  vec2 g = abs(fract(p * 14.) - .5);
  col += vec3(0., .05, .09) * (smoothstep(.46, .5, max(g.x, g.y)) * .8);
  vec2 hs = vec2(.86, .38) - .02 * h11(cyc);
  float box = sdRoundBox(p, hs, .12);
  vec2 ic = vec2(.2 * sin(cyc * 2.1), .02);
  float isl = length(p - ic) - .13;
  float isl2 = length(p + vec2(.45 + .1 * h11(cyc + 3.), -.04)) - .075;
  float isl3 = sdRoundBox(p - vec2(.5 + .1 * sin(cyc), .0), vec2(.09, .06), .02);
  float d = max(box, -min(isl, min(isl2, isl3)));
  float sp = .042, dd = -d / sp;
  float N = 9.;
  float kk = floor(dd), line = abs(fract(dd) - .5) * sp;
  float an = atan(p.y, p.x) / (2. * PI) + .5;
  float param = kk + an, P = clamp(pr * 1.3, 0., 1.) * (N + 1.);
  float inside = step(0., dd) * step(kk, N);
  float on = smoothstep(.0085, .004, line) * inside;
  float age = P - param;
  vec3 trail = mix(vec3(.05, .55, .75), vec3(.05, .85, 1.), smoothstep(3., 0., age));
  vec3 c = trail * step(0., age) * on * .85;
  c += vec3(1., .85, .45) * 3.2 * smoothstep(.5, 0., age) * step(0., age) * on;
  // The stock outline and the islands, in thin lines.
  col += vec3(.45, .6, .8) * smoothstep(.006, .002, abs(box)) * .7;
  col += vec3(.45, .6, .8) * smoothstep(.006, .002, abs(min(isl, min(isl2, isl3)))) * .7;
  float done = smoothstep(.0, .2, pr * 1.3 - 1.);
  col += vec3(.15, .6, .35) * on * .5 * done * smoothstep(3., 0., age - 3.);
  return col + c;
}
// Bars that jump to the beat, from green to red.
vec3 bars(vec2 p, float b, vec2 uv){
  float N = 34., ix = floor(uv.x * N), fx = fract(uv.x * N);
  float v = .5 + .5 * sin(b * (1.9 + h11(ix) * 2.6) + ix * 1.7) * sin(b * .7 + ix * .4 + 2.);
  float low = 1. - ix / N * .55;
  float hgt = clamp((.1 + .85 * v * low) * (.55 + .5 * pow(1. - fract(b), 2.)), 0., 1.);
  float rows = 20., ry = floor(uv.y * rows) / rows;
  float lit = step(ry, hgt) * step(fx, .78) * step(fract(uv.y * rows), .72);
  vec3 c = mix(mix(vec3(.1, 1., .25), vec3(1., .9, .1), smoothstep(.45, .7, ry)), vec3(1., .12, .08), smoothstep(.72, .92, ry));
  vec3 back = vec3(.01, .02, .06) + vec3(.0, .03, .08) * uv.y;
  return back + c * lit * 1.1;
}
float cog(vec2 p, float R, float n, float rt, float tooth){ float a = atan(p.y, p.x) + rt; float t = smoothstep(-.3, .3, sin(a * n)) * tooth; return length(p) - (R + t); }
// Two gears that run on each other.
vec3 gears(vec2 p, float b){
  float k = floor(b / 8.);
  vec3 col = mix(vec3(.02, .01, .04), pal(k) * .35, smoothstep(1.1, 0., length(p)));
  float rays = smoothstep(.45, .55, .5 + .5 * sin(atan(p.y, p.x) * 14. + b * .3));
  col += pal(k + 1.) * rays * .08 * smoothstep(.1, .8, length(p));
  vec2 c1 = vec2(-.3, -.02), c2 = vec2(.3, .13);
  float a1 = b * .38, a2 = -a1 * 14. / 10.;
  float g1 = cog(p - c1, .4, 14., a1, .07), g2 = cog(p - c2, .29, 10., a2 + .15, .07);
  float h1 = length(p - c1) - .16, h2 = length(p - c2) - .1;
  vec3 gold = vec3(1., .66, .18), steel = vec3(.35, .8, 1.);
  float sh1 = .6 + .5 * cos(atan((p - c1).y, (p - c1).x) * 1. - .8) * smoothstep(.0, .4, length(p - c1));
  float sh2 = .6 + .5 * cos(atan((p - c2).y, (p - c2).x) * 1. - .8) * smoothstep(.0, .3, length(p - c2));
  col = mix(col, gold * sh1 * (.7 + .5 * smoothstep(.0, .35, length(p - c1))) * 1.2, smoothstep(.004, -.004, g1) * step(0., h1));
  col = mix(col, steel * sh2 * 1.1, smoothstep(.004, -.004, g2) * step(0., h2));
  col = mix(col, vec3(.01), (smoothstep(.004, -.004, -h1) + smoothstep(.004, -.004, -h2)) * .0);
  col += vec3(1., .8, .4) * smoothstep(.012, .0, abs(length(p - c1) - .3)) * .6;
  return col * (.7 + .5 * pow(1. - fract(b), 3.));
}
// The name, on a ground that breathes with the beat.
vec3 title(vec2 p, float b, vec2 uv){
  float k = floor(b / 4.);
  vec3 col = pal(k + 3.) * .22 * smoothstep(1., 0., length(p * vec2(.7, 1.1)));
  col += pal(k) * .1 * (.5 + .5 * sin(atan(p.y, p.x) * 9. + b * .5));
  float t = texture2D(tName, uv).r;
  float halo = 0.;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; halo += texture2D(tName, uv + vec2(cos(a), sin(a)) * .012).r; }
  col += pal(k + 1.5) * halo * .18 * (.7 + .6 * pow(1. - fract(b), 2.));
  float sweep = smoothstep(.22, 0., abs(uv.x - fract(b * .125) * 1.5 + .2));
  col = mix(col, mix(vec3(1., .96, .9), pal(k) * 1.6, .25 + .6 * sweep) * (1.7 + .6 * pow(1. - fract(b), 3.)), t);
  return col;
}
vec3 scene(float id, vec2 p, vec2 uv, float b){
  if (id < .5) return title(p, b, uv);
  if (id < 1.5) return fields(p, b);
  if (id < 2.5) return toolpath(p, b);
  if (id < 3.5) return bars(p, b, uv);
  return gears(p, b);
}
void main(){
  vec2 N = vec2(192., 192. / ASPECT);
  float fw = max(fwidth(vUv.x * N.x), fwidth(vUv.y * N.y));
  float coarse = smoothstep(.35, .8, fw);
  vec2 cu = mix((floor(vUv * N) + .5) / N, vUv, coarse);
  vec2 p = (cu - .5) * vec2(ASPECT, 1.);
  // Thirty-two beats a scene, and a quick cross-fade at the end of it.
  float len = 32., s = floor(uBeat / len), b = uBeat - s * len;
  float x = smoothstep(len - 1.2, len, b);
  float order[8]; order[0] = 0.; order[1] = 1.; order[2] = 2.; order[3] = 3.; order[4] = 4.; order[5] = 2.; order[6] = 1.; order[7] = 4.;
  float cur = 0., nxt = 0.;
  for (int i = 0; i < 8; i++) { if (float(i) == mod(s, 8.)) cur = order[i]; if (float(i) == mod(s + 1., 8.)) nxt = order[i]; }
  vec3 col = scene(cur, p, cu, uBeat);
  if (x > 0.) col = mix(col, scene(nxt, p, cu, uBeat), x);
  vec2 f = fract(vUv * N) - .5;
  float dotm = smoothstep(.52, .3, max(abs(f.x), abs(f.y)));
  col *= mix(.1 + 1.25 * dotm, 1., coarse);
  gl_FragColor = vec4(col * uOn, 1.);
}`

/** The band's name, white on black, for the wall. */
const nameTexture = () => {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = Math.round(1024 / (WALL.w / WALL.h))
  const g = must(c.getContext('2d'))
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '900 178px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif'
  const [a = '', b = ''] = NAME.split(/ (?=SPINDLE)/)
  g.fillText(a, c.width / 2, c.height * 0.34, c.width * 0.9)
  g.font = '900 150px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif'
  const [w1 = '', w2 = ''] = b.split(' ')
  g.fillText(w1, c.width / 2, c.height * 0.56, c.width * 0.92)
  g.fillText(w2, c.width / 2, c.height * 0.78, c.width * 0.92)
  const t = new CanvasTexture(c)
  t.minFilter = t.magFilter = LinearFilter
  t.generateMipmaps = false
  return t
}

const wallGeometry = () => {
  const n = 40
  const [p, uv, ix]: [Array<number>, Array<number>, Array<number>] = [[], [], []]
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const x = (0.5 - u) * WALL.w
    const y = WALL.y + WALL.curve * (x / (WALL.w / 2)) ** 2
    p.push(x, y, WALL.z, x, y, WALL.z + WALL.h)
    uv.push(u, 0, u, 1)
    if (i !== 0) {
      const k = i * 2
      ix.push(k - 2, k, k - 1, k - 1, k, k + 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(ix)
  return g
}

// ------------------------------------------------------------------------------------------------ the beams

const BEAM_VERT = /* glsl */ `
varying vec3 vWP, vN, vCol; varying float vS;
void main(){
  mat4 M = modelMatrix * instanceMatrix;
  vec4 w = M * vec4(position, 1.);
  vWP = w.xyz; vN = normalize(mat3(M) * normal); vS = position.z; vCol = instanceColor;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const BEAM_FRAG = /* glsl */ `
${NOISE}
varying vec3 vWP, vN, vCol; varying float vS;
uniform float uTime, uNight, uPulse, uOn;
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  float f = abs(dot(normalize(vN), V));
  float edge = pow(f, 2.1) * .65 + pow(f, 7.) * .9;
  float s = vS;
  float along = pow(max(0., 1. - s), .8) * smoothstep(0., .03, s) * (1. + 2.4 * pow(1. - s, 5.));
  vec3 q = vWP * 3.1 + vec3(uTime * .13, -uTime * .08, uTime * .05);
  float haze = .35 + 1.25 * vnoise(q) * (.55 + .45 * vnoise(q * 2.7 + 9.));
  // Close to the eye a beam thins out, or it smears over the whole picture.
  float near = smoothstep(.35, 2.2, length(cameraPosition - vWP));
  float a = edge * along * haze * uPulse * uOn * mix(.3, 1., uNight) * near;
  gl_FragColor = vec4(vCol * 1.5, a * .3);
}`
const SPOT_FRAG = /* glsl */ `
${NOISE}
varying vec3 vWP, vN, vCol; varying float vS;
uniform float uTime, uNight, uPulse, uOn;
void main(){
  vec2 c = vN.xy;
  float r = length(c);
  float a = pow(max(0., 1. - r * r), 1.6) * (.7 + .6 * vnoise(vec3(vWP.xy * 5., uTime * .5))) * uPulse * uOn * mix(.3, 1., uNight);
  gl_FragColor = vec4(vCol * 1.5, a * .22);
}`
const SPOT_VERT = /* glsl */ `
varying vec3 vWP, vN, vCol; varying float vS;
void main(){
  mat4 M = modelMatrix * instanceMatrix;
  vec4 w = M * vec4(position, 1.);
  vWP = w.xyz; vN = vec3(position.xy, 0.); vS = 0.; vCol = instanceColor;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
/** An open cone, tip at the origin, widening along +z to 0.105 at 1. */
const coneGeometry = () => new CylinderGeometry(0.068, 0.003, 1, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)

// ------------------------------------------------------------------------------------------------ the stage

interface Head {
  x: number
  y: number
  z: number
  floor: boolean
}
const HEADS: Array<Head> = [
  ...[-1.25, -0.42, 0.42, 1.25].map((x) => ({ x, y: -0.3, z: 1.47, floor: false })),
  ...[-1.0, -0.33, 0.33, 1.0].map((x) => ({ x, y: -0.83, z: 1.52, floor: false })),
  ...[-1.42, -1.42, 1.42, 1.42].map((x, i) => ({ x, y: i % 2 !== 0 ? -1.1 : -0.45, z: DECK + 0.07, floor: true })),
]

const tilted = (g: BufferGeometry, rx: number, x: number, y: number, z: number) => g.rotateX(rx).translate(x, y, z)

/** Hung from the roof: boxes that fan out to the crowd. */
const lineArray = (x: number) => {
  const out: Array<BufferGeometry> = []
  let [y, z] = [-0.02, ROOF - 0.13]
  out.push(box(x, -0.02, ROOF - 0.12, 0.2, 0.08, 0.03, '#30343b'))
  for (let i = 0; i < 11; i++) {
    const a = 0.01 + i * 0.03 + Math.max(0, i - 6) * 0.035
    const [w, d, hh] = [0.19, 0.2, 0.085]
    z -= (hh * Math.cos(a)) / 2 + 0.003
    out.push(
      tilted(paint(new BoxGeometry(w, d, hh), '#1b1d21'), -a, x, y, z),
      tilted(paint(new BoxGeometry(w * 0.9, 0.008, hh * 0.78).translate(0, d / 2 + 0.002, 0), '#4a505a'), -a, x, y, z),
    )
    z -= (hh * Math.cos(a)) / 2
    y += Math.sin(a) * hh * 0.6
  }
  return out
}
/** A drum kit in metres, the drummer on the stool at the origin looking along +x. */
const drumKit = () => {
  const m = new Mesher()
  const g: Array<BufferGeometry> = []
  const [shell, rim, skin] = ['#a31d1d', '#cfd3d8', '#efe8da']
  const drum = (x: number, y: number, z: number, r: number, d: number, tilt: number, forward = false) => {
    const o = join([
      paint(new CylinderGeometry(r, r, d, 18), shell),
      paint(new CylinderGeometry(r * 1.02, r * 1.02, d * 0.1, 18).translate(0, d / 2, 0), rim),
      paint(new CylinderGeometry(r * 1.02, r * 1.02, d * 0.1, 18).translate(0, -d / 2, 0), rim),
      paint(new CylinderGeometry(r * 0.97, r * 0.97, 0.008, 18).translate(0, d / 2 + 0.005, 0), skin),
      paint(new CylinderGeometry(r * 0.97, r * 0.97, 0.008, 18).translate(0, -d / 2 - 0.005, 0), skin),
    ])
    return (forward ? o.rotateZ(-Math.PI / 2) : o.rotateX(Math.PI / 2).rotateY(tilt)).translate(x, y, z)
  }
  g.push(
    drum(0.95, 0, 0.3, 0.28, 0.42, 0, true),
    drum(0.55, 0.12, 0.7, 0.18, 0.15, 0.12),
    drum(0.88, 0.2, 1.0, 0.15, 0.2, 0.22),
    drum(0.88, -0.12, 1.0, 0.16, 0.22, 0.22),
    drum(0.45, -0.55, 0.62, 0.22, 0.4, 0.1),
  )
  const plate = (x: number, y: number, z: number, r: number, tilt: number) =>
    paint(new CylinderGeometry(r, r * 0.94, 0.012, 24).rotateX(tilt).translate(x, y, z), '#d9b455')
  g.push(
    plate(0.42, 0.58, 0.96, 0.16, 0.05),
    plate(0.42, 0.58, 0.99, 0.16, 0.05),
    plate(0.8, 0.62, 1.42, 0.21, 0.22),
    plate(0.9, -0.45, 1.45, 0.22, -0.2),
    plate(0.55, -0.85, 1.18, 0.25, -0.1),
  )
  for (const [x, y, z] of [
    [0.42, 0.58, 0.96],
    [0.8, 0.62, 1.42],
    [0.9, -0.45, 1.45],
    [0.55, -0.85, 1.18],
    [0.55, 0.12, 0.7],
  ] as const) {
    m.tube([x, y, 0], [x, y, z - 0.005], 0.012, '#8d939b', 0, 5)
  }
  m.tube([0.88, 0.04, 0.8], [0.88, 0.04, 0.95], 0.012, '#8d939b')
  g.push(m.build())
  return join(g)
}
const teddy = (a: V3, b: V3, r: number, c: string, glow = 0) => new Mesher().tube(a, b, r, c, glow).build()

export const concert: Event = {
  id: 'concert',
  label: 'Concert',
  icon: 'microphone-stage',
  tone: '#c79bff',
  hours: [19, 0.5],
  at: 21.5,
  weight: 1,
  room: 2.2,
  *open(h, group: Group) {
    // The biggest clearing there is, and the whole thing scaled to it.
    let q: ReturnType<typeof h.clearings>[number] | undefined
    let at = 4.5
    for (const r of [4.5, 4, 3.6, 3.2, 2.8, 2.5, 2.2]) {
      ;[q] = h.clearings(r, 1, 0, true)
      at = r
      if (q) {
        break
      }
    }
    if (!q) {
      return null
    }
    const s = Math.min(1, at / 4.5)
    const free = h.hold(q)
    const th = Math.PI + (h.rng.next() - 0.5) * 0.5
    const [co, si] = [Math.cos(th), Math.sin(th)]
    const M = new Matrix4()
      .makeTranslation(q.x, q.y, q.z)
      .multiply(new Matrix4().makeRotationZ(th))
      .multiply(new Matrix4().makeScale(s, s, s))
      .multiply(new Matrix4().makeTranslation(0, -CY, 0))
    const W = (x: number, y: number, z: number, out = new Vector3()) => out.set(x, y, z).applyMatrix4(M)
    const heading = th + Math.PI / 2
    /** A direction in the local frame, in the world. */
    const D = (x: number, y: number, z: number, out = new Vector3()) => out.set(co * x - si * y, si * x + co * y, z)
    const bake = (g: BufferGeometry) => g.applyMatrix4(M)
    /** How far the ground is below the stage floor at a place (negative), in the world and in the local frame: what stands loose stands on it. */
    const gz = (x: number, y: number) => {
      const w = W(x, y, 0)
      return (h.ground(w.x, w.y) ?? q.z) - q.z
    }
    const sink = (g: BufferGeometry, x: number, y: number) => g.translate(0, 0, gz(x, y) / s)
    /** Walls and floors reach down to the lowest ground under them. */
    const DZ = (q.z - q.low + 0.1) / s
    const skirt = (cx: number, cy: number, w: number, d: number, color: string) =>
      box(cx, cy, -DZ, w, d, DZ + 0.001, color)

    // ---- the structure: truss, deck, roof, speakers.
    const t = new Mesher()
    const GREY = '#7b828b'
    for (const x of [-1.62, 1.62]) {
      for (const y of [-0.1, -1.5]) {
        t.truss([x, y, DECK], [x, y, ROOF], 0.11, GREY)
      }
    }
    yield
    t.truss([-1.62, -0.1, ROOF], [1.62, -0.1, ROOF], 0.12, GREY)
    t.truss([-1.62, -1.5, ROOF], [1.62, -1.5, ROOF], 0.12, GREY)
    for (const x of [-1.62, 1.62]) {
      t.truss([x, -0.1, ROOF], [x, -1.5, ROOF], 0.11, GREY)
    }
    for (const x of [-0.81, 0, 0.81]) {
      t.truss([x, -0.1, ROOF - 0.01], [x, -1.5, ROOF - 0.01], 0.075, '#6c737c')
    }
    yield
    // The light trusses hang from the roof on rods; the wall hangs from the back one.
    const LT = '#6c737c'
    t.truss([-1.5, -0.3, 1.5], [1.5, -0.3, 1.5], 0.09, LT)
    t.truss([-1.5, -0.83, 1.56], [1.5, -0.83, 1.56], 0.09, LT)
    for (const x of [-1.4, -0.5, 0.5, 1.4]) {
      t.tube([x, -0.3, 1.54], [x, -0.1, ROOF], 0.0035, '#2b2e33')
      t.tube([x, -0.83, 1.6], [x, -0.83, ROOF], 0.0035, '#2b2e33')
    }
    yield
    // Hand rails round the deck edge at the back, and the base plates.
    for (const x of [-1.62, 1.62]) {
      for (const y of [-0.1, -1.5]) {
        t.tube([x, y, DECK], [x, y, DECK + 0.01], 0.07, '#3a3e45', 0, 6)
      }
    }
    const parts: Array<BufferGeometry> = [t.build()]
    // Deck with a lit lip, skirt and steps.
    parts.push(
      skirt(0, -0.78, 3.5, 1.66, '#2a2d33'),
      skirt(-1.83 * 1.07, -0.45, 0.1, 0.5, '#2f333a'),
      skirt(1.83 * 1.07, -0.45, 0.1, 0.5, '#2f333a'),
      box(0, -0.78, 0, 3.5, 1.66, DECK, '#2a2d33'),
      box(0, -0.78, DECK, 3.4, 1.56, 0.006, '#4a4f58'),
      box(0, 0.058, DECK - 0.045, 3.46, 0.008, 0.028, '#b48cff', 2.5),
      box(0, 0.06, 0, 3.5, 0.006, DECK - 0.05, '#0d0e10'),
    )
    for (const x of [-1.83, 1.83]) {
      parts.push(box(x, -0.45, 0, 0.16, 0.5, 0.07, '#2f333a'), box(x * 1.07, -0.45, 0, 0.1, 0.5, 0.035, '#2f333a'))
    }
    // The roof: black cloth falling a little to the back, and a valance with the name on it.
    parts.push(
      faces(
        [
          [-1.78, 0.02, ROOF + 0.06],
          [1.78, 0.02, ROOF + 0.06],
          [1.78, -1.62, ROOF + 0.02],
          [-1.78, -1.62, ROOF + 0.02],
          [-1.78, 0.02, ROOF + 0.0],
          [1.78, 0.02, ROOF + 0.0],
          [1.78, -1.62, ROOF - 0.03],
          [-1.78, -1.62, ROOF - 0.03],
        ],
        [
          [0, 1, 2, 3],
          [4, 7, 6, 5],
          [0, 4, 5, 1],
          [1, 5, 6, 2],
          [2, 6, 7, 3],
          [3, 7, 4, 0],
        ],
        '#17191d',
      ),
    )
    parts.push(box(0, 0.03, ROOF - 0.1, 3.5, 0.02, 0.17, '#101114'))
    parts.push(box(0, -1.62, ROOF - 0.05, 3.56, 0.03, 0.09, '#101114'))
    for (const x of [-1.78, 1.78]) {
      parts.push(box(x, -0.8, ROOF - 0.04, 0.025, 1.64, 0.1, '#101114'))
    }
    // The wall's frame and the dark rig behind it.
    parts.push(box(0, WALL.y - 0.045, WALL.z - 0.04, WALL.w + 0.08, 0.05, WALL.h + 0.08, '#0c0d0f'))
    parts.push(
      ...[-1, 1].map((sd) =>
        box(sd * (WALL.w / 2 + 0.03), WALL.y + WALL.curve + 0.002, WALL.z - 0.02, 0.03, 0.03, WALL.h + 0.04, '#0c0d0f'),
      ),
    )
    for (const x of [-1.62, 1.62]) {
      parts.push(...lineArray(x * 1.17))
    }
    yield
    // Rods and chains for the arrays.
    for (const x of [-1.62, 1.62]) {
      const m = new Mesher()
      const xx = x * 1.17
      m.tube([xx - 0.07, -0.02, ROOF - 0.12], [x * 0.98, -0.1, ROOF - 0.01], 0.004, '#2b2e33')
      m.tube([xx + 0.07, -0.02, ROOF - 0.12], [x * 1.02, -0.1, ROOF - 0.01], 0.004, '#2b2e33')
      m.tube([x, -0.1, ROOF - 0.005], [xx, -0.02, ROOF - 0.1], 0.006, '#2b2e33')
      parts.push(m.build())
    }
    // Subwoofers along the stage front, side fills.
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 0.4
      parts.push(box(x, 0.17, 0, 0.36, 0.24, 0.2, '#16181b'), box(x, 0.292, 0.04, 0.3, 0.004, 0.12, '#3c414a'))
    }
    // Drum riser and the kit, built in metres in the drummer's frame (x ahead of them, y to their left) and set on the riser.
    parts.push(box(0, -1.12, DECK, 0.95, 0.55, 0.07, '#22252a'), box(0, -1.12, DECK + 0.07, 0.9, 0.5, 0.005, '#4a2a2a'))
    parts.push(
      drumKit()
        .rotateZ(Math.PI / 2)
        .scale(SIZE * BAND, SIZE * BAND, SIZE * BAND)
        .translate(DRUMMER[0]!, DRUMMER[1]!, DECK + 0.075),
    )
    // Amps: a stack each for guitar, bass; the keyboard on its stand.
    const amp = (x: number, y: number, a: number) => {
      const g = join([
        box(0, 0, 0, 0.26, 0.15, 0.2, '#1e1b17'),
        box(0, 0.077, 0.02, 0.22, 0.004, 0.16, '#3a2e1c'),
        box(0, 0, 0.2, 0.26, 0.15, 0.1, '#1e1b17'),
        box(0, 0.077, 0.255, 0.2, 0.004, 0.03, '#d0c8b0'),
        box(-0.07, 0.078, 0.235, 0.014, 0.004, 0.012, '#ff6a3a', 2.2),
        box(0.07, 0.078, 0.235, 0.014, 0.004, 0.012, '#ff6a3a', 2.2),
      ])
      return g.rotateZ(a).translate(x, y, DECK)
    }
    parts.push(amp(-1.25, -1.2, 0.3), amp(-1.0, -1.28, 0.1), amp(1.3, -1.22, -0.3), amp(1.05, -1.3, -0.1))
    // Wall lit-from-below strips along the back of the deck.
    parts.push(
      box(-1.25, -1.4, DECK + 0.002, 0.7, 0.01, 0.008, '#e8d0ff', 2.6),
      box(1.25, -1.4, DECK + 0.002, 0.7, 0.01, 0.008, '#e8d0ff', 2.6),
    )
    // Moving-head bases: a yoke on the truss or the floor.
    for (const hd of HEADS) {
      const m = new Mesher()
      const up = hd.floor ? 0 : 1
      if (up !== 0) {
        m.tube([hd.x, hd.y, hd.z + 0.07], [hd.x, hd.y, hd.z + 0.03], 0.012, '#15171a', 0, 6)
        parts.push(box(hd.x, hd.y, hd.z + 0.065, 0.06, 0.045, 0.012, '#15171a'))
      } else {
        parts.push(box(hd.x, hd.y, hd.z - 0.07, 0.07, 0.07, 0.04, '#15171a'))
      }
      parts.push(m.build())
    }
    // PAR bars along the trusses, warm and cool, which stay on.
    for (const [y, z, c] of [
      [-0.3, 1.435, '#ffbf70'],
      [-0.83, 1.495, '#7fb8ff'],
    ] as const) {
      for (let i = 0; i < 13; i++) {
        parts.push(
          box(-1.32 + i * 0.22, y + 0.055, z, 0.05, 0.03, 0.025, '#15171a'),
          box(-1.32 + i * 0.22, y + 0.072, z + 0.002, 0.034, 0.004, 0.02, c, 2.2),
        )
      }
    }
    yield

    // ---- the mixing tower, the barrier, trucks and toilets.
    const tower0 = parts.length
    const mix = new Mesher()
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        mix.truss([sx * 0.48, 3.45 + sy * 0.32, 0], [sx * 0.48, 3.45 + sy * 0.32, 0.78], 0.05, '#5a6068', {
          pitch: 0.06,
        })
      }
    }
    // Open on top: nothing over the desk, so that it hides nobody.
    for (let i = 0; i < 9; i++) {
      const x = -0.48 + (i / 8) * 0.96
      mix.tube([x, 3.13, 0.57], [x, 3.13, 0.7], 0.004, '#9aa0a8')
      mix.tube([x, 3.77, 0.57], [x, 3.77, 0.7], 0.004, '#9aa0a8')
    }
    mix.tube([-0.48, 3.13, 0.7], [0.48, 3.13, 0.7], 0.006, '#9aa0a8')
    mix.tube([-0.48, 3.77, 0.7], [0.48, 3.77, 0.7], 0.006, '#9aa0a8')
    parts.push(
      mix.build(),
      box(0, 3.45, 0.55, 1.1, 0.8, 0.025, '#3b3f46'),
      box(0.05, 3.28, 0.58, 0.55, 0.2, 0.07, '#25282d'),
      box(0.05, 3.26, 0.65, 0.5, 0.12, 0.004, '#4d5a66'),
    )
    for (let i = 0; i < 16; i++) {
      parts.push(
        box(
          -0.14 + (i % 8) * 0.07,
          3.24 + Math.floor(i / 8) * 0.03,
          0.655,
          0.012,
          0.012,
          0.01,
          i % 3 !== 0 ? '#ffb060' : '#60d0ff',
          2.4,
        ),
      )
    }
    parts.push(
      box(-0.3, 3.5, 0.575, 0.22, 0.15, 0.04, '#20232a'),
      box(-0.3, 3.55, 0.615, 0.2, 0.002, 0.12, '#7fc8ff', 2.4),
      box(0.32, 3.5, 0.575, 0.22, 0.15, 0.04, '#20232a'),
      box(0.32, 3.55, 0.615, 0.2, 0.002, 0.12, '#ffd58a', 2.2),
    )
    for (const g of parts.splice(tower0)) {
      parts.push(sink(g, 0, 3.45))
    }
    // The barrier.
    for (let k = 0; k < 4; k++) {
      const bar = new Mesher()
      const [x0, x1] = [-2.4 + k * 1.2, -2.4 + (k + 1) * 1.2]
      bar.tube([x0, 0.5, 0.19], [x1, 0.5, 0.19], 0.008, '#a5abb3')
      bar.tube([x0, 0.5, 0.08], [x1, 0.5, 0.08], 0.006, '#a5abb3')
      for (let i = 0; i <= 12; i++) {
        const x = x0 + i * 0.1
        bar.tube([x, 0.5, 0.0], [x, 0.5, 0.19], 0.005, '#8d939b')
        if (i % 4 === 0) {
          bar.tube([x, 0.5, 0.0], [x, 0.4, 0.0], 0.007, '#8d939b')
        }
      }
      parts.push(sink(bar.build(), (x0 + x1) / 2, 0.5))
    }
    // Trucks, one on each side, each with the hatch to the crowd.
    const truck = (x: number, y: number, a: number, body: string, trim: string, cream = '#efe8d8') => {
      const g: Array<BufferGeometry> = []
      g.push(box(0, 0, 0.1, 1.14, 0.4, 0.05, '#222428'))
      g.push(
        slab(-0.1, 0, 0.14, 0.86, 0.45, 0.84, 0.44, 0.3, body),
        slab(-0.1, 0, 0.44, 0.84, 0.44, 0.8, 0.42, 0.28, cream),
        box(-0.1, 0, 0.432, 0.865, 0.455, 0.016, trim),
        slab(-0.1, 0, 0.72, 0.8, 0.42, 0.76, 0.4, 0.02, '#c9c4b8'),
      )
      // The cab: flat nose, raked glass, a grille and a bumper.
      g.push(
        faces(
          [
            [0.33, -0.22, 0.14],
            [0.6, -0.2, 0.14],
            [0.6, 0.2, 0.14],
            [0.33, 0.22, 0.14],
            [0.33, -0.22, 0.6],
            [0.52, -0.2, 0.56],
            [0.52, 0.2, 0.56],
            [0.33, 0.22, 0.6],
          ],
          [
            [0, 1, 5, 4],
            [1, 2, 6, 5],
            [2, 3, 7, 6],
            [3, 0, 4, 7],
            [4, 5, 6, 7],
          ],
          body,
        ),
      )
      g.push(
        faces(
          [
            [0.6, -0.185, 0.36],
            [0.6, 0.185, 0.36],
            [0.52, 0.185, 0.56],
            [0.52, -0.185, 0.56],
          ],
          [[0, 1, 2, 3]],
          '#121a28',
        ),
      )
      g.push(
        faces(
          [
            [0.34, 0.2201, 0.37],
            [0.54, 0.2001, 0.37],
            [0.51, 0.2001, 0.55],
            [0.34, 0.2201, 0.58],
          ],
          [[0, 1, 2, 3]],
          '#121a28',
        ),
        faces(
          [
            [0.34, -0.2201, 0.37],
            [0.54, -0.2001, 0.37],
            [0.51, -0.2001, 0.55],
            [0.34, -0.2201, 0.58],
          ],
          [[3, 2, 1, 0]],
          '#121a28',
        ),
      )
      g.push(
        box(0.602, 0, 0.19, 0.008, 0.2, 0.08, '#15171a'),
        box(0.6, 0, 0.14, 0.04, 0.44, 0.04, '#aab0b8'),
        ...[-1, 1].map((sd) => box(0.602, sd * 0.15, 0.27, 0.01, 0.07, 0.05, '#fff3d0', 2.2)),
        ...[-1, 1].map((sd) => box(0.5, sd * 0.235, 0.46, 0.04, 0.03, 0.06, '#15171a')),
      )
      // The hatch with its warm light, the counter and the awning with a string of bulbs along it.
      g.push(
        box(-0.2, 0.222, 0.43, 0.56, 0.012, 0.25, '#15171a'),
        box(-0.2, 0.229, 0.45, 0.5, 0.006, 0.2, '#ffcf86', 2.2),
        box(-0.2, 0.25, 0.425, 0.58, 0.07, 0.018, '#aab0b8'),
      )
      for (let i = 0; i < 12; i++) {
        g.push(
          paint(
            new BoxGeometry(0.0485, 0.24, 0.008)
              .rotateX(-0.42)
              .translate(-0.2 - 0.27 + i * 0.049 + 0.0245, 0.335, 0.62),
            i % 2 !== 0 ? cream : trim,
          ),
        )
      }
      for (let i = 0; i < 10; i++) {
        g.push(box(-0.2 - 0.27 + i * 0.06, 0.45, 0.545, 0.014, 0.014, 0.018, '#ffe0a0', 2.6))
      }
      g.push(
        box(-0.5, 0.224, 0.3, 0.09, 0.01, 0.28, '#15171a'),
        ...[0.5, 0.45, 0.4, 0.35, 0.31].map((z, i) =>
          box(-0.5, 0.23, z, 0.06, 0.004, 0.012, i % 2 !== 0 ? '#ffb060' : '#60d0ff', 2.4),
        ),
      )
      // Roof: a cooling unit, the hood and its pipe, the sign board.
      g.push(
        box(-0.45, 0, 0.74, 0.22, 0.17, 0.06, '#aab0b8'),
        box(-0.45, 0, 0.8, 0.2, 0.15, 0.008, '#7a8088'),
        box(0.05, -0.06, 0.74, 0.1, 0.1, 0.07, '#6a6f77'),
        paint(new CylinderGeometry(0.018, 0.018, 0.14, 8).translate(0.05, -0.06, 0.88), '#6a6f77'),
        box(-0.15, 0.17, 0.74, 0.4, 0.014, 0.11, '#15171a'),
        box(-0.15, 0.178, 0.755, 0.34, 0.004, 0.012, '#ffd58a', 2.4),
        box(-0.15, 0.178, 0.785, 0.24, 0.004, 0.012, trim, 2.2),
        box(-0.15, 0.178, 0.82, 0.3, 0.004, 0.012, '#ffd58a', 2.4),
      )
      for (const [wx, wy] of [
        [-0.35, 0.2],
        [-0.35, -0.2],
        [0.42, 0.2],
        [0.42, -0.2],
      ] as const) {
        g.push(
          paint(
            new CylinderGeometry(0.12, 0.12, 0.012, 14).rotateX(Math.PI / 2).translate(wx, wy * 1.08, 0.12),
            '#0e0f11',
          ),
          paint(new CylinderGeometry(0.095, 0.095, 0.07, 14).rotateX(Math.PI / 2).translate(wx, wy, 0.095), '#17181b'),
          paint(new CylinderGeometry(0.05, 0.05, 0.076, 8).rotateX(Math.PI / 2).translate(wx, wy, 0.095), '#a8adb0'),
        )
      }
      return join(g).rotateZ(a).translate(x, y, 0)
    }
    parts.push(sink(truck(-2.95, 2.35, -Math.PI / 2, '#d9482f', '#e8b930'), -2.95, 2.35))
    parts.push(sink(truck(2.95, 1.65, Math.PI / 2, '#2f7f8f', '#e8b930'), 2.95, 1.65))
    // Toilets behind the stage.
    const wc0 = parts.length
    for (let i = 0; i < 5; i++) {
      const x = -0.45 + i * 0.22
      const c = ['#2f6fb0', '#2f6fb0', '#3b8f5a', '#2f6fb0', '#2f6fb0'][i]!
      parts.push(
        box(x, -2.35, 0, 0.17, 0.17, 0.4, c),
        slab(x, -2.35, 0.4, 0.17, 0.17, 0.17, 0.12, 0.02, '#e8e8e2'),
        box(x, -2.263, 0.04, 0.12, 0.004, 0.3, '#1c4a7a'),
        box(x, -2.261, 0.2, 0.012, 0.004, 0.02, '#ff5a3a', 1.2),
      )
    }
    for (const g of parts.splice(wc0)) {
      parts.push(sink(g, 0, -2.35))
    }
    yield
    const stage = faded(h, bake(join(parts)))
    group.add(stage.mesh)
    yield

    // ---- the wall, the beams, the heads.
    const beat = { value: 0 }
    const name = nameTexture()
    const wallMat = new Pass({
      uniforms: { uBeat: beat, uTime: h.u.uTime, uOn: { value: 0 }, tName: { value: name } },
      vertexShader: WALL_VERT,
      fragmentShader: WALL_FRAG,
      side: DoubleSide,
    })
    const wall = new Mesh(bake(wallGeometry()), wallMat)
    wall.frustumCulled = false
    group.add(wall)
    const pulse = { value: 1 }
    const on = { value: 0 }
    const N = HEADS.length
    const beamMat = glowing({ uTime: h.u.uTime, uNight: h.u.uNight, uPulse: pulse, uOn: on }, BEAM_VERT, BEAM_FRAG)
    const cones = new InstancedMesh(coneGeometry(), beamMat, N)
    cones.frustumCulled = false
    cones.renderOrder = 4
    cones.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 3), 3)
    const spots = new InstancedMesh(
      new CircleGeometry(1, 24),
      glowing({ uTime: h.u.uTime, uNight: h.u.uNight, uPulse: pulse, uOn: on }, SPOT_VERT, SPOT_FRAG),
      N,
    )
    spots.frustumCulled = false
    spots.renderOrder = 3
    spots.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 3), 3)
    // The head's body: lens at +z, painted white so that it takes the colour of its beam.
    const headGeo = join([
      paint(new CylinderGeometry(0.034, 0.03, 0.11, 10).rotateX(Math.PI / 2).translate(0, 0, 0.0), '#1d1f23'),
      paint(new CylinderGeometry(0.036, 0.036, 0.02, 10).rotateX(Math.PI / 2).translate(0, 0, 0.06), '#2a2d33'),
      paint(new CylinderGeometry(0.026, 0.026, 0.006, 10).rotateX(Math.PI / 2).translate(0, 0, 0.073), '#ffffff', 3),
      paint(new BoxGeometry(0.1, 0.012, 0.03).translate(0, 0, -0.02), '#15171a'),
    ])
    const heads = h.many(headGeo, N)
    heads.castShadow = false
    heads.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 3), 3)
    group.add(heads, spots, cones)
    yield* h.ready(wall)
    yield* h.ready(cones)
    yield* h.ready(spots)
    yield

    // ---- the band.
    const skin = ['#f1c9a5', '#7c4c30', '#e2ab82', '#a56b45', '#c98d63']
    const looks: Array<Look> = [
      {
        sort: 'she',
        like: 3,
        skin: skin[4]!,
        hair: '#1c1c22',
        cut: 5,
        top: '#e8e4da',
        upper: 'tank',
        over: 'jacket',
        overColor: '#8a1f4a',
        legs: '#1c1c22',
        lower: 'jeans',
        shoes: '#15171a',
        feet: 'boot',
      },
      {
        sort: 'he',
        like: 2,
        skin: skin[0]!,
        hair: '#e0b566',
        cut: 7,
        top: '#1c1c22',
        upper: 'tee',
        legs: '#2b3a48',
        lower: 'jeans',
        shoes: '#e8e4da',
        glasses: 'shades',
      },
      {
        sort: 'he',
        like: 1,
        skin: skin[1]!,
        hair: '#2a1d16',
        cut: 14,
        top: '#b5503f',
        upper: 'tank',
        legs: '#40464f',
        lower: 'trousers',
        shoes: '#2a221c',
        face: 'full',
      },
      {
        sort: 'she',
        like: 0,
        skin: skin[2]!,
        hair: '#4a5fa8',
        cut: 3,
        top: '#e4ddce',
        upper: 'blouse',
        over: 'vest',
        overColor: '#35705f',
        legs: '#2c3a58',
        lower: 'slim',
        shoes: '#2a221c',
      },
      {
        sort: 'he',
        like: 4,
        skin: skin[3]!,
        hair: '#d8d4cc',
        cut: 16,
        top: '#a23c1e',
        upper: 'tee',
        legs: '#38383e',
        lower: 'shorts',
        shoes: '#15171a',
      },
    ]
    // Cut while everything else goes on.
    yield Promise.all(looks.map((l) => blocked(l)))
    const guitar = (cx: number, cy: number, cz: number, d: V3, len: number, body: string, trim: string) => {
      const dn = new Vector3(...d).normalize()
      const m = new Mesher()
      const g: Array<BufferGeometry> = []
      const head = new Vector3(cx, cy, cz).addScaledVector(dn, len)
      m.tube([cx, cy, cz], [head.x, head.y, head.z], 0.014, '#2b1c12', 0, 4)
      m.tube(
        [head.x, head.y, head.z],
        [head.x + dn.x * 0.07, head.y + dn.y * 0.07, head.z + dn.z * 0.07 + 0.01],
        0.012,
        '#15171a',
        0,
        4,
      )
      g.push(
        m.build(),
        paint(
          new CylinderGeometry(0.17, 0.17, 0.045, 18)
            .rotateZ(Math.PI / 2)
            .scale(1, 1.0, 1)
            .translate(cx, cy, cz - 0.04),
          body,
        ),
        paint(
          new CylinderGeometry(0.125, 0.125, 0.045, 16).rotateZ(Math.PI / 2).translate(cx, cy + 0.0, cz + 0.13),
          body,
        ),
        paint(new BoxGeometry(0.008, 0.2, 0.16).translate(cx + 0.026, cy - 0.01, cz + 0.0), trim),
      )
      return join(g)
    }
    const build = (
      who: number,
      pose: 'stand' | 'sit',
      how: (
        rig: Parameters<NonNullable<Parameters<typeof carved>[3]>['how'] & object>[0],
        s: Parameters<NonNullable<Parameters<typeof carved>[3]>['how'] & object>[1],
      ) => void,
      extra: Array<BufferGeometry>,
    ) => {
      const body = carved(looks[who]!, SIZE, pose, { how, face: 2 }).clone()
      const e = join(extra.map((x) => x.scale(SIZE, SIZE, SIZE)))
      return join([body, e])
    }
    // Hands: [x forward, y left, z up] in metres from the feet.
    const singer = build(
      0,
      'stand',
      (rig, st) => {
        rig.reach(st, 1, [0.3, -0.06, 1.5], [-0.6, -1, -0.2])
        rig.reach(st, 0, [0.1, 0.4, 1.95], [-0.3, 1, 0.4])
        st[S.smile] = 0.9
        st[S.open] = 0.5
      },
      [
        teddy([0.34, 0, 0], [0.34, 0, 1.5], 0.01, '#15171a'),
        paint(new SphereGeometry(0.035, 8, 6).translate(0.31, -0.04, 1.54), '#2b2e33'),
        teddy([0.18, 0.2, 0], [0.34, 0, 0.04], 0.01, '#15171a'),
        teddy([0.18, -0.2, 0], [0.34, 0, 0.04], 0.01, '#15171a'),
      ],
    )
    yield
    const gtr = build(
      1,
      'stand',
      (rig, st) => {
        rig.reach(st, 1, [0.3, -0.1, 1.05], [-0.6, -1, -0.2])
        rig.reach(st, 0, [0.52, 0.34, 1.08], [-0.4, 0.8, 0.3])
        st[S.smile] = 0.5
      },
      [guitar(0.27, -0.12, 0.86, [0.42, 0.88, 0.2], 0.62, '#c45a1a', '#15171a')],
    )
    yield
    const bass = build(
      2,
      'stand',
      (rig, st) => {
        rig.reach(st, 1, [0.28, -0.13, 0.88], [-0.6, -1, -0.2])
        rig.reach(st, 0, [0.5, 0.42, 1.0], [-0.4, 0.8, 0.3])
        st[S.smile] = 0.3
      },
      [guitar(0.25, -0.12, 0.74, [0.5, 0.82, 0.22], 0.82, '#1f3f7a', '#e8e4da')],
    )
    yield
    const keys = build(
      3,
      'stand',
      (rig, st) => {
        rig.reach(st, 1, [0.5, -0.2, 1.0], [-0.6, -1, -0.2])
        rig.reach(st, 0, [0.5, 0.22, 1.0], [-0.6, 1, -0.2])
        st[S.smile] = 0.6
      },
      [
        box(0.5, 0, 0.93, 0.34, 0.96, 0.05, '#1a1b1d'),
        box(0.5, 0, 0.98, 0.26, 0.9, 0.012, '#efeae0'),
        ...Array.from({ length: 12 }, (_, i) => box(0.54, -0.43 + i * 0.078, 0.992, 0.12, 0.034, 0.012, '#15171a')),
        teddy([0.5, -0.38, 0.93], [0.5, -0.5, 0], 0.012, '#2b2e33'),
        teddy([0.5, 0.38, 0.93], [0.5, 0.5, 0], 0.012, '#2b2e33'),
        box(0.62, 0, 1.0, 0.1, 0.84, 0.02, '#26292e'),
      ],
    )
    yield
    const drummer = build(
      4,
      'sit',
      (rig, st) => {
        rig.reach(st, 1, [0.6, -0.17, 0.98], [-0.6, -1, -0.2])
        rig.reach(st, 0, [0.55, 0.22, 0.88], [-0.6, 1, -0.2])
        st[S.smile] = 0.7
      },
      [
        paint(new CylinderGeometry(0.17, 0.17, 0.05, 14).rotateX(Math.PI / 2).translate(-0.0, 0, 0.45), '#2b2e33'),
        teddy([0, 0, 0.4], [0, 0, 0], 0.012, '#6a6f77'),
      ],
    )
    yield
    // `carved` stands on the spot facing +x; the band faces +y. `where`: local x, y, z of the feet.
    const crew = [singer, gtr, bass, keys, drummer].map((g, i) => {
      const m = h.thing(g)
      m.castShadow = true
      m.rotation.order = 'ZYX'
      group.add(m)
      return { m, i }
    })
    const spot: Array<[number, number, number]> = [
      [0, -0.34, DECK],
      [-0.82, -0.52, DECK],
      [0.82, -0.52, DECK],
      [1.15, -0.78, DECK],
      [DRUMMER[0]!, DRUMMER[1]!, DECK + 0.07],
    ]
    // Sticks, which are the only part of the drummer that is quick.
    const stick = (flip: number) => {
      const o = new Mesh(
        join([
          paint(new CylinderGeometry(0.004, 0.003, 0.14, 4).rotateX(Math.PI / 2).translate(0, 0, 0.07), '#d9c9a3'),
        ]),
        h.mover,
      )
      o.castShadow = false
      o.userData.flip = flip
      group.add(o)
      return o
    }
    const sticks = [stick(1), stick(-1)]
    yield

    // ---- fire, the people.
    const jets = [-1.35, 1.35].map((x) => {
      const p = W(x, 0.12, DECK)
      return fire(h, p.x, p.y, p.z, 1.5 * s)
    })
    for (const j of jets) {
      group.add(j.mesh)
      yield* h.ready(j.mesh)
    }
    const crowd: Array<{
      x: number
      y: number
      z: number
      h: number
      does: 'cheer' | 'wave' | 'phone' | 'stand' | 'talk'
    }> = []
    const sp = 0.25 / s
    const toStage = (x: number, y: number) => {
      const a = W(x, y, 0)
      const b = W(0, -0.5, 0)
      return Math.atan2(b.y - a.y, b.x - a.x)
    }
    for (let gy = 0.78, row = 0; gy < 3.95; gy += sp * 0.92, row++) {
      for (let gx = -2.25 + (row % 2) * sp * 0.5; gx < 2.3; gx += sp) {
        const [x, y] = [gx + (h.rng.next() - 0.5) * sp * 0.4, gy + (h.rng.next() - 0.5) * sp * 0.3]
        const far = Math.min(1, (y - 0.7) / 3.1)
        if (h.rng.next() > 0.96 - far * 0.5) {
          continue
        }
        // The mixing tower and the aisle in front of it.
        if (Math.abs(x) < 0.75 && y > 2.85) {
          continue
        }
        // The queues at the trucks.
        if (Math.abs(x) > 2.3 && y > 1.4) {
          continue
        }
        const r = h.rng.next()
        const does =
          far < 0.3
            ? r < 0.5
              ? 'cheer'
              : r < 0.8
                ? 'wave'
                : r < 0.9
                  ? 'phone'
                  : 'stand'
            : far < 0.65
              ? r < 0.28
                ? 'cheer'
                : r < 0.46
                  ? 'wave'
                  : r < 0.68
                    ? 'phone'
                    : r < 0.82
                      ? 'stand'
                      : 'talk'
              : r < 0.15
                ? 'cheer'
                : r < 0.28
                  ? 'wave'
                  : r < 0.5
                    ? 'phone'
                    : r < 0.78
                      ? 'stand'
                      : 'talk'
        const w = W(x, y, 0)
        crowd.push({
          x: w.x,
          y: w.y,
          z: h.ground(w.x, w.y) ?? q.z,
          h: toStage(x, y) + (h.rng.next() - 0.5) * 0.5,
          does,
        })
      }
    }
    // Queues at the trucks, and the crew on the tower and in front of the stage.
    const queue = (x: number, y0: number, dirx: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const w = W(x, y0 + (i * 0.22) / s, 0)
        const hatch = W(x + dirx, y0 + (i * 0.22) / s, 0)
        crowd.push({
          x: w.x,
          y: w.y,
          z: h.ground(w.x, w.y) ?? q.z,
          h: Math.atan2(hatch.y - w.y, hatch.x - w.x) + 0.2 * Math.sin(i),
          does: i % 3 === 2 ? 'talk' : 'stand',
        })
      }
    }
    queue(-2.5, 2.55, -1, 4)
    queue(2.5, 1.45, 1, 3)
    const homes: Array<() => void> = []
    const crew2: Array<{ x: number; y: number; z: number; h: number; does: 'stand' | 'talk' }> = [-0.1, 0.12].map(
      (dx, i) => {
        const w = W(dx, 3.45, 0.57)
        const b = W(dx, 0, 0)
        return {
          x: w.x,
          y: w.y,
          z: w.z + gz(dx, 3.45),
          h: Math.atan2(b.y - w.y, b.x - w.x),
          does: i !== 0 ? ('talk' as const) : ('stand' as const),
        }
      },
    )
    for (const x of [-1.4, -0.7, 0, 0.7, 1.4]) {
      const w = W(x, 0.3, 0)
      crew2.push({ x: w.x, y: w.y, z: h.ground(w.x, w.y) ?? q.z, h: heading, does: 'stand' })
    }
    homes.push(h.gather(crew2))
    // Phone lights and lighters, here and there.
    const lights = crowd
      .filter((c) => c.does === 'cheer' || c.does === 'phone')
      .filter((_, i) => i % 3 === 0)
      .slice(0, 48)
    const glints = h.many(join([paint(new SphereGeometry(0.014, 6, 4), '#ffffff', 3)]), lights.length)
    glints.castShadow = false
    glints.receiveShadow = false
    const gc = new Color()
    lights.forEach((_l, i) => {
      gc.set(i % 3 !== 0 ? '#cfe6ff' : '#ffd9a0')
      glints.setColorAt(i, gc)
    })
    group.add(glints)
    yield

    const total = crowd.length
    let sent = 0
    let clock = 0
    const look = W(0, 0.1, 0.78)
    const dummy = new Object3D()
    const col = new Color()
    const col2 = new Color()
    const tmpQ = new Quaternion()
    const Z = new Vector3(0, 0, 1)
    const dirs = HEADS.map(() => new Vector3())
    const mix3 = new Vector3()
    const hit = new Vector3()
    const apex = new Vector3()
    const lampAt = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
    const lampCol = [new Color(), new Color(), new Color(), new Color()]
    const p1 = new Vector3()
    const p2 = new Vector3()
    h.say(
      'Open-air concert on the field. The band is called The Spindle Crashers, the bass player has opinions about chatter',
    )

    /** Which way head `i` points at a time, in the local frame: azimuth from +y towards +x, elevation from the horizon. */
    const aim = (pat: number, i: number, ti: number, bt: number, out: Vector3) => {
      const hd = HEADS[i]!
      const u = hd.x / 1.4
      let az: number
      let el: number
      const ph = bt - Math.floor(bt)
      if (hd.floor) {
        const side = hd.x < 0 ? -1 : 1
        az = side * (0.25 + 0.35 * Math.sin(ti * 0.5 + i)) * (pat === 2 ? 0.3 : 1)
        el = pat === 2 ? 1.4 : 1.0 + 0.3 * Math.sin(ti * 0.8 + i) + 0.12 * Math.pow(1 - ph, 3)
      } else if (pat === 0) {
        az = u * 0.55 + 0.35 * Math.sin(ti * 0.6)
        el = -0.4 + 0.07 * Math.sin(ti * 1.2 + i)
      } else if (pat === 1) {
        az = -u * 0.65 * Math.cos(ti * 0.7) + 0.2 * Math.sin(i)
        el = -0.3 - 0.13 * Math.sin(ti * 0.9 + i * 0.7)
      } else if (pat === 2) {
        az = u * 0.75
        el = 1.05 + 0.25 * Math.sin(ti * 0.6) + 0.12 * Math.pow(1 - ph, 3)
      } else if (pat === 3) {
        az = 0.55 * Math.sin(ti * 0.9 + i * 0.6)
        el = -0.5 + 0.34 * Math.sin(ti * 0.7 + i * 0.5)
      } else {
        const b0 = Math.floor(bt)
        const e = 1 - Math.pow(1 - Math.min(1, ph * 3.5), 3)
        const a0 = (hash(i, b0 - 1) - 0.5) * 1.5
        const a1 = (hash(i, b0) - 0.5) * 1.5
        const l0 = -0.2 - 0.5 * hash(i, b0 + 17)
        const l1 = -0.2 - 0.5 * hash(i, b0 + 31)
        az = a0 + (a1 - a0) * e
        el = l0 + (l1 - l0) * e
      }
      return out.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el))
    }
    const headBase = HEADS.map((hd) => W(hd.x, hd.y, hd.z))
    const wallCol = new Color()

    return {
      see: { target: look, distance: 7.6 * Math.max(0.7, Math.sqrt(s)), up: 0.3, turn: th + Math.PI / 2 },
      update(dt, time, eye) {
        clock += dt
        const t = clock
        stage.fade(smooth(0, 3, t))
        const bt = t / BEAT
        // The show: lights come up, the band plays, a quiet part, then all of it.
        const lift = smooth(1, 6, t) * (1 - smooth(LENGTH - 14, LENGTH - 3, t))
        const quiet = smooth(58, 62, t) * (1 - smooth(68, 71, t))
        const end = smooth(72, 74, t) * (1 - smooth(98, 100, t))
        const energy = lift * (1 - 0.6 * quiet) * (1 + 0.35 * end)
        beat.value = bt
        pulse.value = 0.78 + 0.34 * Math.pow(1 - (bt - Math.floor(bt)), 3)
        on.value = energy
        wallMat.uniforms.uOn.value = Math.min(1, lift * (1 - 0.5 * quiet))
        // The crowd comes in a dozen at a time, and goes home the same way.
        if (dt > 0) {
          const want = t < 4 ? 0 : Math.min(total, Math.floor((t - 4) * 14))
          const gone = t > LENGTH - 10 ? Math.floor((t - (LENGTH - 10)) * 18) : 0
          while (sent < want && homes.length < 60) {
            const list = crowd.slice(sent, sent + 12)
            homes.push(h.gather(list))
            sent += 12
          }
          if (gone > 0) {
            while (homes.length > Math.max(0, Math.ceil((total - gone) / 12) + 1)) {
              must(homes.pop())()
            }
          }
        }
        // Which pattern, and a short cross-fade to the next.
        const bar = Math.floor(bt / 16)
        const patOf = (b: number) => (t > 72 && t < 99 ? (b % 2 !== 0 ? 4 : 3) : [0, 3, 2, 1, 4][b % 5]!)
        const pat = patOf(bar)
        const fadeIn = smooth(0, 1.6, bt - bar * 16)
        const prev = patOf(bar - 1)
        const k = Math.floor(bt / 8)
        const ease = smooth(0.85, 1, bt / 8 - k)
        for (let i = 0; i < N; i++) {
          aim(pat, i, t, bt, dirs[i]!)
          if (fadeIn < 1 && bar > 0) {
            aim(prev, i, t, bt, mix3)
            dirs[i]!.lerp(mix3, 1 - fadeIn).normalize()
          }
          // Colours: two groups that take turns, a step round the palette every eight beats.
          pal(k * 1.4 + (i % 2 !== 0 ? 2.2 : 0) + (i >= 8 ? 1 : 0), col)
          pal((k + 1) * 1.4 + (i % 2 !== 0 ? 2.2 : 0) + (i >= 8 ? 1 : 0), col2)
          col.lerp(col2, ease)
          if (end > 0.05) {
            col.lerp(
              col2.set('#ffffff'),
              0.55 * end * (0.5 + 0.5 * Math.sin(bt * Math.PI * 2 * (i % 2 !== 0 ? 1 : 0.5))),
            )
          }
          const hd = headBase[i]!
          const dw = D(dirs[i]!.x, dirs[i]!.y, dirs[i]!.z, mix3)
          // Body, tilted to its beam.
          tmpQ.setFromUnitVectors(Z, dw)
          dummy.position.copy(hd)
          dummy.quaternion.copy(tmpQ)
          dummy.scale.setScalar(s)
          dummy.updateMatrix()
          heads.setMatrixAt(i, dummy.matrix)
          heads.setColorAt(i, col)
          // Beam: from the lens, to the ground or the length it has.
          apex
            .copy(dw)
            .multiplyScalar(0.075 * s)
            .add(hd)
          const maxLen = 4.4 * s
          const len = dw.z < -0.05 ? Math.min(maxLen, (apex.z - q.z - 0.02 * s) / -dw.z) : maxLen
          dummy.position.copy(apex)
          dummy.scale.setScalar(len)
          dummy.updateMatrix()
          cones.setMatrixAt(i, dummy.matrix)
          cones.setColorAt(i, col)
          // Where it lands.
          if (dw.z < -0.05) {
            hit.copy(dw).multiplyScalar(len).add(apex)
            dummy.position.set(hit.x, hit.y, q.z + 0.012)
            dummy.quaternion.setFromAxisAngle(Z, Math.atan2(dw.y, dw.x))
            const r = 0.068 * len
            const stretch = Math.min(4, 1 / Math.max(0.25, -dw.z))
            dummy.scale.set(r * stretch, r, 1)
            dummy.updateMatrix()
            spots.setMatrixAt(i, dummy.matrix)
            spots.setColorAt(i, col)
          } else {
            dummy.scale.setScalar(0)
            dummy.updateMatrix()
            spots.setMatrixAt(i, dummy.matrix)
          }
        }
        for (const m of [heads, cones, spots]) {
          m.instanceMatrix.needsUpdate = true
          if (m.instanceColor) {
            m.instanceColor.needsUpdate = true
          }
        }

        // The band: all of them on the beat, the singer most; sway from side to side every two.
        const ph = bt - Math.floor(bt)
        const bounce = Math.pow(1 - ph, 2.2)
        const sway = Math.sin(bt * Math.PI * 0.5)
        const play = 0.35 + 0.65 * energy
        for (const { m, i } of crew) {
          const [x, y, z] = spot[i]!
          const w = W(x, y, z, p1)
          m.position.copy(w)
          m.scale.setScalar(s * BAND)
          m.rotation.z = heading + (i === 0 ? 0.25 * Math.sin(bt * 0.5) : 0.1 * Math.sin(bt * 0.25 + i))
          m.rotation.y = (i === 0 ? -0.12 * Math.sin(bt * Math.PI) - 0.03 : -0.05 * Math.sin(bt * Math.PI + i)) * play
          m.rotation.x = 0.07 * sway * (i === 3 ? 0.5 : 1) * (i % 2 !== 0 ? 1 : -1) * play
          if (i !== 4) {
            m.position.z += bounce * (i === 0 ? 0.025 : 0.012) * play * s
          } else {
            m.position.z += bounce * 0.006 * s
          }
        }
        // Sticks: right and left take turns, eight to the bar.
        for (const st of sticks) {
          const a = Math.sin(bt * Math.PI * 2 * 2 + (st.userData.flip > 0 ? 0 : Math.PI))
          const w = W(
            DRUMMER[0]! - st.userData.flip * 0.04 * BAND,
            DRUMMER[1]! + 0.115 * BAND,
            DECK + 0.07 + 0.38 * BAND,
            p2,
          )
          st.position.copy(w)
          st.scale.setScalar(s * BAND)
          st.rotation.set(0, 0, 0)
          st.rotation.order = 'ZYX'
          st.rotation.z = heading
          st.rotation.x = -1.2 - 0.5 * a * play
        }
        // Phone lights sway.
        lights.forEach((l, i) => {
          const z = l.does === 'cheer' ? 0.46 + 0.04 * Math.sin(t * 2.1 + i) : 0.28
          const f = l.does === 'cheer' ? 0 : 0.07
          dummy.position.set(
            l.x + Math.cos(l.h) * f + Math.sin(t * 1.3 + i * 2) * 0.012,
            l.y + Math.sin(l.h) * f,
            l.z + z,
          )
          dummy.quaternion.identity()
          dummy.scale.setScalar(sent > i * 3 ? 1 : 0)
          dummy.updateMatrix()
          glints.setMatrixAt(i, dummy.matrix)
        })
        glints.instanceMatrix.needsUpdate = true

        // The light on the crowd, the stage and the ground: three on the beams that fall nearest, and one from the wall.
        const night = 0.2 + 0.8 * h.night
        let c = 0
        for (let i = 0; i < N && c < 3; i += 3) {
          const hd = headBase[i]!
          const dw = D(dirs[i]!.x, dirs[i]!.y, dirs[i]!.z, mix3)
          if (dw.z < -0.05) {
            const len = Math.min(4.4 * s, (hd.z - q.z) / -dw.z)
            lampAt[c]!.copy(dw).multiplyScalar(len).add(hd)
            pal((k + (ease > 0.5 ? 1 : 0)) * 1.4 + (i % 2 !== 0 ? 2.2 : 0), lampCol[c]!)
            c++
          }
        }
        for (let j = 0; j < c; j++) {
          h.lamp(
            lampAt[j]!.x,
            lampAt[j]!.y,
            q.z + 0.35 * s,
            `#${lampCol[j]!.getHexString()}`,
            1.25 * energy * night,
            3.0 * s,
          )
        }
        // The key light: warm, from the front truss, low on the band's faces and instruments.
        W(0, 0.55, DECK + 0.55, p1)
        h.lamp(p1.x, p1.y, p1.z, '#ffd9a8', 3.6 * lift * night, 3.0 * s)
        // The wall's mean colour, about: it is what falls on the front of the stage.
        const scene = Math.floor(bt / 32) % 8
        const id = [0, 1, 2, 3, 4, 2, 1, 4][scene]
        if (id === 2) {
          wallCol.setRGB(0.1, 0.55, 0.8)
        } else if (id === 3) {
          wallCol.setRGB(0.5, 0.8, 0.25)
        } else if (id === 4) {
          wallCol.setRGB(0.9, 0.55, 0.2)
        } else {
          pal(Math.floor(bt / 4), wallCol)
        }
        W(0, 0.55, 0.7, p1)
        h.lamp(
          p1.x,
          p1.y,
          p1.z,
          `#${wallCol.getHexString()}`,
          1.4 * wallMat.uniforms.uOn.value * (0.7 + 0.5 * bounce) * night,
          3.6 * s,
        )

        // Flame jets and sparks at the climax, haze all the time.
        const beatNo = Math.floor(bt)
        const u4 = (bt % 4) / 4
        const inBurst = end > 0.1 ? smooth(0, 0.07, u4) * (1 - smooth(0.4, 0.62, u4)) : 0
        jets.forEach((j, i) => {
          j.tick(time, Math.min(1, inBurst), eye)
          if (dt > 0 && inBurst > 0.3 && Math.random() < dt * 30) {
            const p = W(i !== 0 ? 1.35 : -1.35, 0.12, DECK + 0.5, p2)
            h.motes.burst('flame', p.x, p.y, p.z, 1, { v: [0, 0, 1.6], size: 0.2 * s, wide: 0.04 })
          }
        })
        if (dt > 0 && end > 0.1) {
          for (const x of [-1.0, 1.0]) {
            const p = W(x, 0.12, DECK, p2)
            h.motes.burst('spark', p.x, p.y, p.z, dt * 70 * end, { v: [0, 0, 2.6], wide: 0.2 })
          }
          if (beatNo % 8 === 0 && ph < (dt / BEAT) * 1.1) {
            for (const x of [-1.9, 1.9]) {
              const p = W(x, 0.2, 0.2, p2)
              h.motes.burst('confetti', p.x, p.y, p.z, 70, { v: [0, 0, 3.6], wide: 0.9, size: 1.2 })
              h.motes.burst('streamer', p.x, p.y, p.z, 14, { v: [0, 0, 3.6], wide: 0.9 })
            }
          }
        }
        if (dt > 0 && energy > 0.05) {
          const p = W((Math.random() - 0.5) * 3, 0.2 + Math.random() * 0.8, 0.1, p2)
          h.motes.burst('mist', p.x, p.y, p.z, dt * 7 * energy, {
            size: 0.5 * s,
            v: [0, 0, 0.1],
            tint: pal(k * 1.4, col).lerp(col2.set('#ffffff'), 0.7),
          })
        }
        return t < LENGTH
      },
      pick: (ray, wall2) =>
        near(ray, wall2, look, 1.8 * s, {
          icon: 'microphone-stage',
          tone: 'violet',
          title: 'The Spindle Crashers',
          sub: 'Open-air concert, 118 bpm',
          text: 'The singer says the next one is about a 0.02 mm tolerance. The crowd goes quiet. Then it goes wild.',
        }),
      end() {
        for (const f of homes) {
          f()
        }
        for (const j of jets) {
          j.dispose()
        }
        wallMat.dispose()
        name.dispose()
        beamMat.dispose()
        ;(spots.material as ShaderMaterial).dispose()
        free()
      },
    }
  },
}
