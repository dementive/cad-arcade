import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three'
import { shine } from '../render/resolve'
import { galactic, MILKY_B } from './night-milky'

/*
 * The stars as points, each at its own place in the sky: many more of them toward the band, and each magnitude fainter about 2.7 times as many.
 * Faint ones are a pixel and a little more across and only get dimmer; the brightest get bigger with a small glow.
 */

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** From blue-white through white and yellow to orange: 0 to 1. */
const STOPS: Array<[number, number, number]> = [
  [0.62, 0.74, 1],
  [0.8, 0.87, 1],
  [1, 0.97, 0.93],
  [1, 0.86, 0.66],
  [1, 0.66, 0.42],
]
const temperature = (t: number, gray: number): [number, number, number] => {
  const x = Math.min(0.9999, Math.max(0, t)) * (STOPS.length - 1),
    i = Math.floor(x),
    f = x - i
  const at = (k: number) => (STOPS[i]![k]! * (1 - f) + STOPS[i + 1]![k]! * f) * (1 - gray) + gray
  return [at(0), at(1), at(2)]
}

const MAGS = 7
const FAINTEST = 6.5
const BRIGHTEST = FAINTEST - MAGS

const VERT = /* glsl */ `
attribute vec3 aCol; attribute vec2 aInfo;
uniform float uStars, uStarTime; uniform vec3 moonSeen, uGalX, uGalY, uGalZ; uniform sampler2D uMilky;
varying vec3 vCol; varying vec4 vLook; varying float vSize;
void main(){
  vec3 d = position; float f = aInfo.x, up = d.z;
  // Dust in the way.
  vec3 g = vec3(dot(d, uGalX), dot(d, uGalY), dot(d, uGalZ));
  float dust = textureLod(uMilky, vec2(atan(g.y, g.x) * .15915494 + .5, asin(clamp(g.z, -1., 1.)) * ${(1 / (2 * MILKY_B)).toFixed(6)} + .5), 1.).a;
  f *= mix(1., dust, .9);
  // Air in the way: fewer and redder toward the horizon, gone in the last three degrees.
  float air = 1. / (max(up, 0.) + .06);
  float ext = exp(-.26 * (air - 1.)) * smoothstep(.02, .07, up);
  vec3 tint = exp(-(air - 1.) * vec3(0., .02, .06));
  float low = 1. - smoothstep(0., .5, up);
  float tw = 1. + low * (.22 * sin(uStarTime * (3. + 5. * fract(aInfo.y * 7.)) + aInfo.y * 50.) + .12 * sin(uStarTime * (7. + 6. * fract(aInfo.y * 13.)) + aInfo.y * 90.));
  // The moon's light washes out the sky round it, and the moon itself is drawn without them.
  float m = dot(d, moonSeen), ang = sqrt(max(2. * (1. - m), 0.));
  float wash = (1. - .85 * exp(-(1. - m) * 90.)) * (1. - .25 * smoothstep(0., .6, moonSeen.z)) * smoothstep(.0135 * 1.15, .0135 * 1.7, ang);
  f *= ext * tw * wash * uStars;
  // Brightness falls off more slowly than light: a camera sees faint ones a long way down.
  float amp = 1.6 * pow(f, .64);
  // Never thinner than a pixel and a little: dimmer instead.
  float sigma = .53 + .42 * log2(1. + max(f - .12, 0.) / .12);
  float big = clamp((f - .1) / .6, 0., 1.);
  float reach = 3.2 * sigma + 8. * big;
  vSize = 2. * ceil(reach) + 1.;
  vCol = aCol * tint;
  vLook = vec4(amp, sigma, big, step(.3, f) * min(1., f));
  vec4 p = projectionMatrix * modelViewMatrix * vec4(d * 1000., 1.);
  p.z = p.w * .99999;
  gl_Position = amp < .003 ? vec4(2., 2., 2., 1.) : p;
  gl_PointSize = min(vSize, 48.);
}
`

const FRAG = /* glsl */ `
varying vec3 vCol; varying vec4 vLook; varying float vSize;
void main(){
  vec2 p = (gl_PointCoord - .5) * vSize; float r2 = dot(p, p), r = sqrt(r2), s = vLook.y;
  float core = exp(-r2 / (2. * s * s));
  // A small soft glow and, barely, four thin spikes round the brightest.
  float glow = vLook.z * (.07 * exp(-r / (1.6 * s + 2.)) + .02 * exp(-r * .12));
  float spike = vLook.w * .05 * (exp(-abs(p.y) * 1.6 - abs(p.x) * .09) + exp(-abs(p.x) * 1.6 - abs(p.y) * .09));
  float edge = smoothstep(vSize * .5, vSize * .35, r);
  float i = (core + glow + spike) * vLook.x * edge;
  gl_FragColor = vec4(vCol * min(i, 1.6), 1.);
}
`

/** Builds the points; `uniforms` are the ones of the night sky. */
export const makeStars = (seed: number, uniforms: Record<string, { value: unknown }>) => {
  const rand = rng(seed * 7919 + 13)
  const { pole, run, core } = galactic()
  const dir: Array<number> = [],
    col: Array<number> = [],
    info: Array<number> = []
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(6.2831853 * rand())
  const push = (v: Vector3, mag: number, gray = 0.2, t = 0.5 + 0.24 * gauss()) => {
    const c = temperature(t, gray)
    dir.push(v.x, v.y, v.z)
    col.push(...c)
    info.push(2.512 ** -mag, rand())
  }
  /** How thick the sky is with stars here: how deep in the band, and how near the core. */
  const band = (v: Vector3) => {
    const b = Math.asin(Math.max(-1, Math.min(1, v.dot(pole)))),
      l = Math.atan2(v.dot(run), v.dot(core))
    return (
      Math.exp(-((b / 0.17) ** 2)) * (0.45 + 0.55 * Math.exp(-((l / 1.3) ** 2))) + 0.18 * Math.exp(-((b / 0.55) ** 2))
    )
  }
  const sphere = (zmin = -0.06) => {
    const z = zmin + rand() * (1 - zmin),
      a = rand() * 6.2831853,
      r = Math.sqrt(1 - z * z)
    return new Vector3(r * Math.cos(a), r * Math.sin(a), z)
  }
  // The field: magnitudes by the real law, more of the faint ones toward the band.
  const FIELD = 19000
  const top = 2.7 ** MAGS
  for (let n = 0; n < FIELD; n++) {
    const mag = BRIGHTEST + Math.log(1 + rand() * (top - 1)) / Math.log(2.7)
    const k = 1 + 26 * Math.min(1, Math.max(0, (mag - 2) / 3.5))
    for (let tries = 0; tries < 80; tries++) {
      const v = sphere()
      if (rand() * (1 + k * 1) < 1 + k * band(v)) {
        push(v, mag, 0.22 + 0.3 * rand(), 0.47 + 0.24 * gauss())
        break
      }
    }
  }
  // Loose clusters, like the Pleiades: a score of blue-white ones in a knot.
  for (let c = 0; c < 4; c++) {
    const mid = sphere(0.22),
      r = 0.014 + 0.008 * rand(),
      n = 24 + Math.floor(rand() * 30)
    for (let i = 0; i < n; i++) {
      const v = mid
        .clone()
        .add(new Vector3(gauss(), gauss(), gauss()).multiplyScalar(r))
        .normalize()
      push(v, 3.1 + Math.pow(rand(), 0.6) * 3.4, 0.05, 0.1 + 0.15 * rand())
    }
  }
  // Figures: a handful of bright ones near each other, that look like they belong together.
  for (let c = 0; c < 6; c++) {
    const mid = sphere(0.25),
      n = 5 + Math.floor(rand() * 4),
      r = 0.09 + 0.07 * rand()
    let at = mid.clone()
    for (let i = 0; i < n; i++) {
      push(at.clone(), 0.9 + rand() * 2.1, 0.2, 0.5 + 0.28 * gauss())
      at = mid
        .clone()
        .add(new Vector3(gauss(), gauss(), gauss()).multiplyScalar(r * 0.6))
        .normalize()
      if (at.z < 0.12) {
        at.setZ(0.12).normalize()
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(dir), 3))
  geometry.setAttribute('aCol', new BufferAttribute(new Float32Array(col), 3))
  geometry.setAttribute('aInfo', new BufferAttribute(new Float32Array(info), 2))
  const material = shine(
    new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
    }),
  )
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 11
  return points
}
