import {
  GLSL3,
  LinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  type Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Uniforms } from '../render/kit'

/*
 * Northern lights: curtains that hang high up, always in the same part of the sky, however one turns or flies. A map says how far it is
 * from any place to the nearest fold of a curtain, so a line of sight can go there in a few steps.
 */
const SIDE = 384
/** How far from a fold the map still tells them apart. */
const REACH = 150

/** `northern(ray, dz, far, jit, looks)`: their light along a line of sight. */
export const GLOW = /* glsl */ `
uniform sampler2D uFolds; uniform vec4 uFoldBox, uGlow;
vec3 northern(vec3 ray, float dz, float far, float jit, int looks){
  if (uGlow.x <= .003) return vec3(0.);
  vec2 t = slab(uGlow.y, uGlow.y + uGlow.z, dz); t.x = max(t.x, 0.); t.y = min(t.y, min(far, 2600.));
  vec3 inv = 1. / (abs(ray) + 1e-6) * mix(vec3(-1.), vec3(1.), step(0., ray)), half_ = vec3(.5 / uFoldBox.zw, 1e6), a = (vec3(uFoldBox.xy, 0.) - uAt - half_) * inv, b = (vec3(uFoldBox.xy, 0.) - uAt + half_) * inv, lo = min(a, b), hi = max(a, b);
  t.x = max(t.x, max(lo.x, lo.y)); t.y = min(t.y, min(hi.x, hi.y));
  if (t.y <= t.x) return vec3(0.);
  float s = t.x + jit * 14., level = max(.25, length(ray.xy)); vec3 light = vec3(0.);
  for (int i = 0; i < looks; i++) {
    if (s >= t.y) break;
    vec3 p = uAt + ray * s; vec4 f = texture(uFolds, (p.xy - uFoldBox.xy) * uFoldBox.zw + .5);
    float d = f.r * f.r * ${REACH}., step_ = clamp(d * .7 / level, 5. + s * .008, 90.) * (.86 + .28 * jit);
    float h = (p.z - uGlow.y) / uGlow.z, tall = .1 + .9 * f.g, up = h / tall;
    // A sharp hem, and rays that fade upwards.
    float body = smoothstep(0., .03, h) * exp(-up * 3.1) * f.b, wide = 83. + step_ * step_ * .7, sheet = exp(-d * d / wide) * 9.1 / sqrt(wide) + .1 * exp(-d * .035);
    vec3 color = mix(vec3(.1, 1., .4), mix(vec3(.16, .5, .95), vec3(.66, .16, .7), smoothstep(.3, .75, h)), smoothstep(.08, .45, h)) + vec3(.75, .12, .42) * smoothstep(.055, .0, h) * f.g;
    light += color * body * sheet * step_; s += step_;
  }
  return light * uGlow.x * .03 * smoothstep(-.02, .09, abs(ray.z) + .02 + uGlow.w);
}
`

const FOLDS = /* glsl */ `
precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform float uTime; uniform vec4 uFoldBox; uniform float uReach; uniform highp sampler2D uNoise;
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
void main(){
  vec2 p = (vUv - .5) / uFoldBox.zw; float t = uTime;
  // Wide swings, then folds in them, then curls in the folds.
  vec2 q = p + (vec2(n(p / 330. + t * .013), n(p / 330. + 31.7 - t * .011)) - .5) * 330.;
  q += (vec2(n(q / 105. - t * .034), n(q / 105. + 17.3 + t * .03)) - .5) * 88.;
  q += (vec2(n(q / 34. + t * .09), n(q / 34. + 7.9 - t * .08)) - .5) * 20.;
  float d = 1e5, id = 0., w = 0.;
  for (int i = 0; i < 5; i++) {
    // They run from east to west, most of them in the north.
    float y = i == 0 ? uReach + 190. : i == 1 ? uReach + 390. : i == 2 ? uReach + 700. : i == 3 ? -uReach - 330. : -uReach - 700.;
    float e = abs(q.y - y - q.x * q.x * .00012 * -sign(y)); if (e < d) { d = e; id = float(i); w = i == 0 ? 1. : i == 1 ? .85 : i == 2 ? .7 : .5; }
  }
  // Rays along the fold, and stretches of it that flare up and die down.
  float s = q.x + id * 311., ray = n(vec2(s / 9. + t * .5, t * .3 + id)) * .5 + n(vec2(s / 23. - t * .23, t * .14 + id * 3.)) * .5, flare = n(vec2(s / 260. - t * .05, t * .045 + id * 7.));
  float ends = smoothstep(.5, .36, abs(vUv.x - .5)) * smoothstep(.5, .4, abs(vUv.y - .5));
  o = vec4(sqrt(min(d / ${REACH}., 1.)), mix(.25, 1., smoothstep(.25, .8, ray)) * (.45 + .55 * flare), w * ends * smoothstep(.22, .62, flare) * (.45 + .9 * ray * ray), 1.);
}
`

export class Glow {
  private readonly map = new WebGLRenderTarget(SIDE, SIDE, {
    format: RGBAFormat,
    type: UnsignedByteType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  })
  readonly out
  private readonly m: ShaderMaterial
  private readonly quad: Mesh
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  constructor(u: Uniforms, mid: Vector3, base: number, reach: number) {
    this.out = {
      uFolds: { value: this.map.texture },
      uFoldBox: { value: new Vector4(mid.x, mid.y, 1 / 3000, 1 / 2600) },
      /** How bright, how high their hem is, how tall they are. */
      uGlow: { value: new Vector4(0, base + 110, 330, 0) },
    }
    this.m = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: FOLDS,
      uniforms: { uTime: u.uTime, uNoise: u.uNoise, uFoldBox: this.out.uFoldBox, uReach: { value: reach } },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
    })
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.m)
    this.quad.frustumCulled = false
  }
  compile(gl: WebGLRenderer) {
    gl.setRenderTarget(this.map)
    return gl.compileAsync(this.quad, this.eye)
  }
  update(gl: WebGLRenderer) {
    gl.setRenderTarget(this.map)
    gl.render(this.quad, this.eye)
  }
  dispose() {
    this.map.dispose()
    this.m.dispose()
    this.quad.geometry.dispose()
  }
}
