import {
  ClampToEdgeWrapping,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Uniforms } from '../render/kit'

/** The open sky in a direction, without sun, stars or clouds. The dome, the clouds that fade into it and the small picture below all ask this. */
export const DOME = /* glsl */ `
uniform vec3 uSkyTop, uSkyLow, uSkyGlow, uDomeSun; uniform float uDomeLow, uAtmoK;
uniform vec3 uAtmo[60];
/** The clear sky from the table of atmosphere.ts: rows by the square root of the height above the horizon, columns by the angle from the sun's side. */
vec3 atmoAt(vec3 d){
  float vi = sqrt(clamp(asin(clamp(d.z, 0., 1.)) * .63661977, 0., 1.)) * 11.;
  float ph = acos(clamp(dot(normalize(d.xy + 1e-5), normalize(uDomeSun.xy + 1e-5)), -1., 1.)) * 1.2732395;
  int i0 = int(min(floor(vi), 10.)), j0 = int(min(floor(ph), 3.));
  float fi = vi - float(i0), fj = ph - float(j0);
  fi = fi * fi * (3. - 2. * fi); fj = fj * fj * (3. - 2. * fj);
  int k = i0 * 5 + j0;
  return mix(mix(uAtmo[k], uAtmo[k + 1], fj), mix(uAtmo[k + 5], uAtmo[k + 6], fj), fi);
}
/** The evening away from the sun: over the horizon stands the shadow of the earth, slate blue, and on it a belt of rose. The low sun gilds its own side only. */
vec3 dusk(vec3 d, vec3 c){
  float k = uDomeLow * (1. - smoothstep(-.3, .9, dot(normalize(d.xy + 1e-5), normalize(uDomeSun.xy + 1e-5)))) * (1. - smoothstep(.1, .42, d.z)) * .8;
  if (k < .004) return c;
  return mix(c, dot(c, vec3(.3, .6, .1)) * mix(vec3(.9, .9, 1.22), vec3(1.16, .87, 1.), smoothstep(.015, .11, d.z)), k);
}
vec3 skyDome(vec3 d){
  float up = d.z;
  // In the evening only the lowest air is warm: what is over it has turned pale long before it turns blue.
  vec3 low = mix(uSkyLow, mix(vec3(dot(uSkyLow, vec3(.3, .6, .1))), uSkyTop * 1.5, .5), uDomeLow * .72);
  vec3 c = mix(low, uSkyTop, pow(smoothstep(-.12, .85, up), .7));
  // Below the horizon the sky goes on, a little deeper: there is no ground down there.
  c = mix(c, mix(low, uSkyTop * mix(1., .5, smoothstep(-.3, -1., up)), .9), smoothstep(.02, -.6, up));
  // With a low sun the air along the horizon is gold on its side and rose on the other, and blue again overhead and far below.
  float side = .5 + .5 * dot(normalize(d.xy + 1e-4), normalize(uDomeSun.xy + 1e-4));
  float band = up > 0. ? exp(-up * mix(9., 5., side)) : exp(up * mix(4.2, 2.4, side));
  c = mix(c, uSkyLow * mix(vec3(.62, .5, .62), vec3(1.04, .8, .52), smoothstep(.1, .95, side)), uDomeLow * (.6 + .36 * side) * band);
  // The real air, where the weather has not made it something else.
  if (uAtmoK > .004) c = mix(c, atmoAt(d) * mix(1., .6, smoothstep(0., -.6, up)), uAtmoK);
  c = dusk(d, c);
  float s = clamp(dot(d, uDomeSun), 0., 1.);
  return c + uSkyGlow * (pow(s, 6.) * .75 + pow(s, 48.) * 1.2);
}
/** What everything far away is lost in: the sky itself, and below the horizon the haze over the sea, a little bluer the steeper one looks. */
vec3 hazeDome(vec3 d){
  if (d.z >= 0.) return skyDome(d);
  vec2 az = normalize(d.xy + 1e-5);
  vec3 h = mix(skyDome(vec3(az, 0.)), skyDome(vec3(az * .835, .55)), smoothstep(.01, .34, -d.z) * .85);
  // The steeper, the bluer.
  return h * mix(vec3(1.), vec3(.84, .94, 1.16), smoothstep(.0, .2, -d.z) * uDomeLow);
}
`

/** How wide the picture is; it is half as high. */
const WIDE = 512
/** So many rows are done again each frame. */
const ROWS = 16

/**
 * The whole sky, clouds and all, in one small picture seen from the middle of the part. A few rows of it are new each frame.
 * Whoever mirrors the sky reads it with `skySeen` from shade.ts.
 */
export class SkyPicture {
  readonly target = new WebGLRenderTarget(WIDE, WIDE / 2, {
    type: HalfFloatType,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    generateMipmaps: false,
  })
  private readonly quad: Mesh
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private row = 0
  readonly material: ShaderMaterial
  /** `body` turns `vec3 d`, a direction, into `vec3 c`, its color. */
  constructor(u: Uniforms, uniforms: Record<string, { value: unknown }>, pars: string, body: string) {
    this.material = new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
      uniforms,
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; in vec2 vUv; layout(location = 0) out vec4 oPic; ${pars}
        void main(){ float a = (vUv.x - .5) * 6.2831853, e = (vUv.y - .5) * 3.1415927; vec3 d = vec3(cos(e) * cos(a), cos(e) * sin(a), sin(e)), c; ${body} oPic = vec4(min(c, vec3(40.)), 1.); }`,
    })
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material)
    this.quad.frustumCulled = false
    u.uSkyPic.value = this.target.texture
  }
  /** `all`: the light has jumped, do the whole of it. */
  update(gl: WebGLRenderer, all = false) {
    const { target } = this
    const high = target.height
    target.scissorTest = !all
    target.scissor.set(0, this.row, WIDE, ROWS)
    this.row = all ? 0 : (this.row + ROWS) % high
    // The blurred ones are made once a round.
    target.texture.generateMipmaps = this.row === 0
    gl.setRenderTarget(target)
    gl.render(this.quad, this.eye)
  }
  compile(gl: WebGLRenderer) {
    gl.setRenderTarget(this.target)
    return gl.compileAsync(this.quad, this.eye)
  }
  dispose() {
    this.target.dispose()
    this.material.dispose()
    this.quad.geometry.dispose()
  }
}
