import {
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
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'
import { Rng } from '../streets/grid'

/** So many waves run through one tile of the sea, and so many units is it wide. */
const WAVES = 72
const SIDE = 760

/**
 * The sea far below the part. Needs NOISE, DOME and FAR_FIRST in front of it.
 * uSea holds one square of waves: rg how the surface slopes, ba the squares of that. From far away a pixel holds many waves: then the first two say how they
 * lean on the whole, and the difference to the last two how much they differ, which is how rough the sea looks.
 */
export const SEA = /* glsl */ `
uniform sampler2D uSea;
/** Of each ship: where it is on the map, where it is going, how long it is. */
uniform vec4 uShips[7];
/** How the surface slopes, and how rough it is in what is too small to see. */
vec2 seaSlope(vec2 P, float fp, float gust, out float rough){
  // Two sheets of the same waves, turned and stretched against each other, so that neither its edges nor its rows can be found.
  float lod = log2(max(fp * 512. / ${SIDE}., 1e-3));
  vec2 q = mat2(.945, .327, -.327, .945) * P + 40. * (vec2(vn(P / 310. + 2.), vn(P / 310. + 9.)) - .5);
  vec4 a = textureLod(uSea, P / ${SIDE}. + FWIND * uTime * .0011, lod), b = textureLod(uSea, q / ${(SIDE * 1.73).toFixed(1)} - FWIND.yx * uTime * .0007, lod - .8);
  float k = .45 + .8 * gust;
  vec2 v = max(a.zw - a.xy * a.xy, 0.) + max(b.zw - b.xy * b.xy, 0.);
  rough = (v.x + v.y) * .5 * k * k;
  // The one is strong where the other is weak, so that no row of crests goes on forever.
  float s = smoothstep(.25, .75, vn(P / 190. + 4.1) * .6 + vn(P / 67. + 1.7) * .4);
  return (a.xy * mix(.45, 1.25, s) + b.xy * mix(1.25, .45, s)) * k;
}
/** Ships: a hull, what is on it, and the wake that opens behind it. rgb their color, a how much of the pixel. xy of glow: foam, lamps. */
vec4 ships(vec2 P, float fp, out vec2 glow){
  vec4 got = vec4(0.); glow = vec2(0.);
  if (fp > 12.) return got;
  for (int i = 0; i < 7; i++) {
    vec2 at = uShips[i].xy, u = P - at; if (dot(u, u) > 90000.) continue;
    float long_ = uShips[i].w; vec2 f = vec2(cos(uShips[i].z), sin(uShips[i].z));
    // x along the ship, forward; y to its side.
    vec2 s = vec2(dot(u, f), dot(u, vec2(-f.y, f.x)));
    if (landH(at, 20.) > -5.) continue;
    float wide = long_ * .075, e = fp * .6 + .15, bow = smoothstep(.5, .28, s.x / long_);
    float hull = smoothstep(e, -e, abs(s.y) - wide * bow) * smoothstep(e, -e, abs(s.x) - long_ * .5);
    vec2 box = floor(vec2(s.x / 1.3, s.y / .55)); float hb = h21(box + float(i) * 7.);
    vec3 load = mix(mix(vec3(.3, .05, .03), vec3(.03, .11, .22), step(.36, hb)), vec3(.33, .3, .26), step(.72, hb));
    vec3 col = mix(vec3(.09, .022, .018), load, smoothstep(e, -e, abs(s.y) - wide * .8) * smoothstep(e, -e, abs(s.x + long_ * .02) - long_ * .36));
    col = mix(col, vec3(.55), smoothstep(e, -e, abs(s.x + long_ * .43) - long_ * .035) * step(abs(s.y), wide));
    got = mix(got, vec4(col, 1.), hull);
    // Behind it the churned water, long and thin, and the two arms of the bow wave.
    float back = -s.x - long_ * .3, age = back / (long_ * 9.);
    if (back > 0. && age < 1.) {
      float n = .5 + .5 * vn(vec2(back * .22, s.y * 1.3)), mid = exp(-s.y * s.y / (wide * wide * (.7 + age * 2.5))) * (1. - age) * .55;
      float arm = exp(-pow((abs(s.y) - wide - back * .21) / (.5 + back * .03 + fp * .5), 2.)) * (1. - age) * (1. - age) * .32;
      glow.x += (mid + arm) * n * (1. - hull);
    }
    if (night > .02) { float r = max(fp * .7, .5); glow.y += exp(-dot(s + vec2(long_ * .43, 0.), s + vec2(long_ * .43, 0.)) / (2. * r * r)) + .6 * exp(-dot(s - vec2(long_ * .42, 0.), s - vec2(long_ * .42, 0.)) / (2. * r * r)) + .03 * exp(-dot(s, s) / (long_ * long_ * .3)); }
  }
  return got;
}
/** The color of the sea at P, seen in direction d, without the haze. deep: how deep it is there, fp: how wide a pixel. E: the light on flat ground. */
vec3 seaColor(vec2 P, vec3 d, vec3 L, float fp, float deep_, float shadow, vec3 E){
  vec2 w = vec2(dot(P, FWIND), dot(P, vec2(-FWIND.y, FWIND.x)));
  // Gusts lie on the water in long soft patches.
  float gust = smoothstep(.2, .8, vn(vec2(w.x / 1500., w.y / 620.) + 7.) * .55 + vn(vec2(w.x / 520., w.y / 190.) + 2.) * .3 + vn(vec2(w.x / 170., w.y / 60.)) * .15), rough;
  vec2 g = seaSlope(P, fp, gust, rough);
  vec3 n = normalize(vec3(-g, 1.)), V = -d;
  float nv = max(dot(n, V), .03);
  // Light goes down, meets sand or reef, and comes back up: red is gone after a few meters, green after some, blue last.
  float big = vn(P / 2100. + 5.), reef = vn(P / 38. + 3.) * .6 + vn(P / 13.) * .4 * (1. - smoothstep(4., 14., fp)) + .2 * (1. - smoothstep(4., 14., fp));
  vec3 ground = mix(vec3(.3, .29, .2), vec3(.045, .06, .035), smoothstep(.5, .68, reef) * smoothstep(.15, .9, deep_)), way = exp(-deep_ * vec3(2.4, .46, .36));
  vec3 deep = mix(vec3(.003, .021, .062), vec3(.004, .04, .076), smoothstep(.3, .7, big + .12 * (vn(P / 640. + 1.3) - .5)));
  vec3 body = deep + (ground - deep) * way * .72 + vec3(.004, .035, .035) * exp(-deep_ * .1);
  // By night it is never quite black: stars and the glow of the air are in it.
  vec3 c = body * E * (1. - .3 * night) + vec3(.0012, .0024, .006) * night * (.7 + .6 * gust);
  // The sky in it. Rough water shows a wider and so a darker piece of it than smooth water does at the same slant.
  vec3 R = reflect(d, n); R.z = abs(R.z) + .02; R = normalize(R);
  float F = .02 + .98 * pow(1. - nv, 5.) / (1. + 60. * rough);
  c += F * skyDome(R) * mix(1., .75, gust);
  // What the waves on the sunny side add: this is what makes swell visible from high up.
  c *= 1. + clamp(dot(g, normalize(L.xy + 1e-4)) * -3.2, -.35, .5);
  // The sun in it: every wave that leans the right way flashes. Never brighter than some times the sky, or it burns a hole in the picture.
  float a2 = .0009 + rough * 1.9, nh = max(dot(n, normalize(L + V)), 0.), den = nh * nh * (a2 - 1.) + 1., vh = max(dot(V, normalize(L + V)), 0.);
  float D = a2 / (3.14159 * den * den) * (.02 + .98 * pow(1. - vh, 5.)) / (4. * nv);
  vec3 sun = uSunCol * D * smoothstep(-.01, .1, L.z) * shadow; float sl = dot(sun, vec3(.3, .6, .1)), most = dot(uSkyLow + uSkyGlow * .5, vec3(.3, .6, .1)) * mix(1.3, 3.2, night) + .003;
  c += sun * most / (sl + most);
  // White on the water where it blows, and what ships leave behind.
  vec2 glow; vec4 sh = ships(P, fp, glow);
  float fleck = smoothstep(.79, .9, vn(w / vec2(5.2, 2.6) + uTime * .03) * .7 + vn(w / vec2(17., 9.)) * .3) * smoothstep(.55, 1., gust) * (1. - smoothstep(1.2, 5., fp));
  c = mix(c, vec3(.62, .68, .7) * E, clamp(fleck * .35 + glow.x, 0., .8) * (1. - .7 * night));
  c = mix(c, sh.rgb * E, sh.a);
  return c + vec3(1., .72, .4) * glow.y * night * .16;
}
`

/** The square of waves, drawn once. */
export class Sea {
  private target = new WebGLRenderTarget(512, 512, {
    type: HalfFloatType,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: true,
  })
  private ships = Array.from({ length: 7 }, () => new Vector4())
  /** Moves the ships; `x`, `y`: where on the map the part is. */
  update(time: number, x: number, y: number) {
    const own = (i: number, k: number) => {
      const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
      return s - Math.floor(s)
    }
    const wrap = (v: number) => (((v % 7000) + 7000) % 7000) - 3500
    this.ships.forEach((s, i) => {
      const [a, b, way] = [own(i, 1), own(i, 2), own(i, 3) * Math.PI * 2]
      s.set(
        x + wrap(a * 7000 + Math.cos(way) * time * (1.1 + b)),
        y + wrap(b * 7000 + Math.sin(way) * time * (1.1 + b)),
        way,
        13 + 16 * a,
      )
    })
  }
  readonly uniforms: Record<string, { value: unknown }> = {
    uSea: { value: this.target.texture },
    uShips: { value: this.ships },
  }
  dispose() {
    this.target.dispose()
  }
  *bake(gl: WebGLRenderer, seed: number): Steps {
    const rng = new Rng(seed + 77)
    // Swell from one side, wind sea on it from a little farther round, and small waves from everywhere. Whole numbers of each fit into the square.
    const list = Array.from({ length: WAVES }, (_, i) => {
      const t = i / WAVES,
        k = 7 * Math.pow(15, t) * rng.range(0.85, 1.15),
        a = 0.6435 + (rng.next() + rng.next() - 1) * (0.75 + 1.2 * t)
      return `vec4(${Math.round(Math.cos(a) * k)}., ${Math.round(Math.sin(a) * k)}., ${(rng.next() * 6.2832).toFixed(4)}, ${(0.0105 * (1.15 - 0.45 * t) * rng.range(0.6, 1.3)).toFixed(5)})`
    })
    const material = new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
      vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; const vec4 W[${WAVES}] = vec4[${WAVES}](${list.join()});
        void main(){ vec2 s = vec2(0.); for (int i = 0; i < ${WAVES}; i++) { vec4 w = W[i]; float p = 6.2831853 * dot(w.xy, vUv) + w.z;
          // Crests are sharper than troughs.
          s += normalize(w.xy + 1e-5) * w.w * (cos(p) + .35 * cos(2. * p)); } o = vec4(s, s * s); }`,
    })
    const quad = new Mesh(new PlaneGeometry(2, 2), material)
    quad.frustumCulled = false
    const was = gl.getRenderTarget()
    gl.setRenderTarget(this.target)
    gl.render(quad, new OrthographicCamera(-1, 1, 1, -1, 0, 1))
    gl.setRenderTarget(was)
    quad.geometry.dispose()
    material.dispose()
    yield
  }
}
