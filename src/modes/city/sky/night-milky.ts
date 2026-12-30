import { TOUCH } from '../../../core/phone'
import {
  ClampToEdgeWrapping,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Steps } from '../plan/pace'

/*
 * The Milky Way, worked out once into a strip along the band: round the whole sky by galactic longitude, and 30 degrees to each side of the band.
 * Colors are stored as their square root against steps in the dark; alpha is how much light the dust lets through (green), for the stars behind it.
 */

/** Half the height of the strip, in radians of galactic latitude. */
export const MILKY_B = Math.PI / 6
const WIDE = TOUCH ? 4096 : 8192
const HIGH = WIDE / 8
/** What the stored square roots stand for at 1. */
export const MILKY_SCALE = 2

/** Which way the band runs: its pole, the way of its longitude and of its core, as seen from the world (z is up). Same as the dome's old band. */
export const galactic = () => {
  const pole = new Vector3(0.42, -0.55, 0.72).normalize()
  const run = new Vector3().crossVectors(pole, new Vector3(0, 0, 1)).normalize()
  const core = new Vector3().crossVectors(run, pole)
  return { pole, run, core }
}

const BAKE = /* glsl */ `
precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform float uSeed;
const float PI = 3.14159265, B = ${MILKY_B.toFixed(6)}, SCALE = ${MILKY_SCALE.toFixed(1)};
float hsh(vec3 p){ p = fract(p * .1031 + uSeed * .0137); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnz(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hsh(i), hsh(i + vec3(1, 0, 0)), f.x), mix(hsh(i + vec3(0, 1, 0)), hsh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hsh(i + vec3(0, 0, 1)), hsh(i + vec3(1, 0, 1)), f.x), mix(hsh(i + vec3(0, 1, 1)), hsh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
const mat3 ROT = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float fbm(vec3 p, int n){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * vnz(p); t += a; p = ROT * p * 2.03 + 11.7; a *= .5; } return s / t; }
/** Ridges, and the finer ones only along the ridges of the coarser. */
float ridged(vec3 p, int n){ float s = 0., a = .5, t = 0., w = 1.; for (int i = 0; i < 9; i++) { if (i >= n) break; float r = 1. - abs(2. * vnz(p) - 1.); r *= r; s += a * r * w; t += a; w = clamp(r * 1.7, .12, 1.); p = ROT * p * 2.07 + 5.3; a *= .58; } return s / t; }
const vec4 NEB[8] = vec4[8](vec4(.07, -.02, .018, .5), vec4(.26, .012, .013, .4), vec4(.52, -.035, .024, .36), vec4(-.17, .02, .016, .45), vec4(-.62, -.01, .022, .32), vec4(.86, .03, .018, .3), vec4(-1.05, -.025, .028, .26), vec4(.40, .05, .011, .4));
void main(){
  float l = (vUv.x - .5) * 2. * PI, b = (vUv.y - .5) * 2. * B;
  vec3 g = vec3(cos(b) * cos(l), cos(b) * sin(l), sin(b));
  // Along the band things are long, across it they are short.
  vec3 P0 = vec3(cos(l), sin(l), b * 2.4);
  vec3 q = P0 * 2.3;
  vec3 w1 = vec3(fbm(q + 1.7, 4), fbm(q + 8.3, 4), fbm(q + 3.1, 4)) - .5;
  vec3 Pw = P0 + w1 * .6;
  vec3 w2 = vec3(fbm(Pw * 6. + 2., 3), fbm(Pw * 6. + 9., 3), fbm(Pw * 6. + 5., 3)) - .5;
  Pw += w2 * .13;
  float R = ridged(Pw * 3., 8), F = fbm(Pw * 2.2 + 4., 5);
  // Light: a thin disc, brighter and thicker toward the core, and a bulge there.
  float hd = mix(.05, .1, exp(-l * l / .8));
  float disc = exp(-pow(abs(b) / hd, 1.25));
  float lon = .1 + .62 * exp(-pow(abs(l) / (l > 0. ? 1.15 : 1.6), 1.6));
  float bulge = exp(-1.8 * pow(l * l / .09 + b * b / .036, .62));
  float clump = .35 + 1.3 * smoothstep(.3, .8, F);
  float warmK = clamp(bulge * 1.5 + .3 * exp(-l * l / .5) * disc, 0., 1.);
  vec3 L = mix(vec3(.6, .72, 1.), vec3(1., .87, .7), warmK) * (disc * lon * clump + 1.1 * bulge * (.7 + .6 * F));
  L += vec3(.55, .66, 1.) * .02 * exp(-b * b / .03) * (.5 + .5 * exp(-l * l / 1.4));
  // Dust: the Great Rift along the middle with a branch, then clouds and filaments, and tendrils.
  float edge = (fbm(Pw * 5. + 3., 4) - .5) * .05;
  float cl = .02 * sin(l * 1.7 + 1.) + .012 * sin(l * 4.3 + 2.) + .045 * (fbm(vec3(cos(l), sin(l), .3) * 3. + 1., 4) - .5);
  float br = smoothstep(0., 1.1, l);
  float wid = .02 + .016 * fbm(P0 * 1.3 + 7., 3);
  float span = exp(-pow((l + .2) / 1.55, 4.));
  float d1 = (b + edge - cl + .012 * br) / wid, d2 = (b + edge - cl - .075 * br - .022) / (wid * .8);
  float brk = .06 + .94 * smoothstep(.3, .62, fbm(vec3(cos(l), sin(l), .7) * 3.3 + uSeed, 4));
  float rift = (exp(-d1 * d1) + br * .85 * exp(-d2 * d2)) * span * brk;
  float dust = exp(-pow(abs(b) / .14, 1.6));
  float cloud = smoothstep(.3, .72, fbm(Pw * 1.7 + 13., 4));
  float tauF = 2.6 * pow(R, 2.3) * dust * (.3 + .7 * cloud) * (1. + 1.1 * exp(-l * l / .5));
  float tauT = 2.6 * pow(ridged(Pw * 8. + 3., 7), 2.6) * exp(-pow(abs(b) / .11, 2.)) * (.4 + .9 * F);
  float tau = 3.2 * rift * (.35 + .9 * R) * (.5 + 1. * fbm(Pw * 4. + 21., 3)) + tauF + tauT + .12 * dust * F;
  vec3 T = exp(-tau * vec3(.78, 1., 1.24));
  vec3 col = L * T;
  // Pink nebulae, a little in front of the dust.
  vec3 E = vec3(0.);
  for (int i = 0; i < 8; i++) {
    vec4 n = NEB[i]; vec2 p = vec2(l - n.x, (b - n.y) * 1.2); float r2 = dot(p, p) / (n.z * n.z);
    E += vec3(1., .3, .46) * n.w * exp(-r2 * .9) * (.35 + 1.1 * fbm(Pw * 16. + float(i) * 3.1, 4)) * exp(-pow(abs(b) / .1, 2.));
  }
  col += E * mix(vec3(1.), T, .5) * .55;
  // The Magellanic Clouds: soft patches well off the band.
  vec2 pl = vec2(l + 1.32, b + .36); float ca = .6, cs = sin(ca), cc = cos(ca); vec2 ql = vec2(cc * pl.x + cs * pl.y, -cs * pl.x + cc * pl.y);
  float lmc = exp(-1.4 * (ql.x * ql.x / .0030 + ql.y * ql.y / .0010)) * (.75 + .5 * fbm(Pw * 24., 3));
  vec2 ps = vec2(l + 1.0, b + .42);
  float smc = exp(-1.4 * (ps.x * ps.x + ps.y * ps.y * 1.4) / .0007) * (.75 + .5 * fbm(Pw * 30. + 4., 3));
  col += vec3(.82, .9, 1.) * (lmc * .13 + smc * .1);
  // Stars too faint to tell apart, more of them where the light is.
  vec3 gg = g * 1.; float gr = .62 * vnz(gg * 340.) + .38 * vnz(gg * 760. + 3.);
  col *= mix(.9, 1.14, smoothstep(.25, .85, gr));
  float fade = smoothstep(B, B * .8, abs(b));
  col *= fade;
  float seen = mix(1., T.g, fade);
  float z = hsh(vec3(gl_FragCoord.xy, 5.)) - .5;
  o = vec4(sqrt(clamp(col / SCALE, 0., 1.)) + z / 255., seen);
}
`

/** Works the strip out in slices, a few at a time. */
export function* bakeMilky(gl: WebGLRenderer, seed: number): Steps<Texture> {
  const size = Math.min(WIDE, gl.capabilities.maxTextureSize)
  const wide = size,
    high = size === WIDE ? HIGH : size / 8
  const target = new WebGLRenderTarget(wide, high, {
    type: UnsignedByteType,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    generateMipmaps: true,
  })
  const material = new ShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
    uniforms: { uSeed: { value: seed % 97 } },
    vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: BAKE,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const before = gl.getRenderTarget()
  yield
  const slices = 16
  target.scissorTest = true
  for (let i = 0; i < slices; i++) {
    target.scissor.set(
      0,
      Math.floor((i * high) / slices),
      wide,
      Math.floor(((i + 1) * high) / slices) - Math.floor((i * high) / slices),
    )
    gl.setRenderTarget(target)
    gl.render(quad, eye)
    if (i % 4 === 3) {
      yield
    }
  }
  target.scissorTest = false
  gl.setRenderTarget(before)
  material.dispose()
  quad.geometry.dispose()
  return target.texture
}
