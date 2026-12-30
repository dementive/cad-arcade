import {
  DataTexture,
  Group,
  type Object3D,
  Points,
  RGBAFormat,
  type Texture,
  UnsignedByteType,
  Vector3,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'
import { bakeMilky, galactic, MILKY_B, MILKY_SCALE } from './night-milky'
import { makeStars } from './night-stars'

/**
 * The night sky: the Milky Way read from a picture that is worked out once, a moon with maria, rays and a phase, a faint glow of the air at the horizon.
 * The stars are points of their own (night-stars.ts). `nightSky(d, c)` adds all this to the sky color `c` of direction `d`. Needs NOISE in front of it, and `moonDir`, `night` and `uEnv` of the dome.
 */
export const NIGHT = /* glsl */ `
uniform sampler2D uMilky; uniform vec3 uGalX, uGalY, uGalZ, moonSeen;
float blob(vec2 p, vec2 c, float r, float a){ return a * smoothstep(r, r * .5, length(p - c)); }
/** Craters at three sizes, as heights: a bowl and a raised rim. */
float lunar(vec2 u){
  float h = 0.;
  for (int i = 0; i < 2; i++) {
    float k = i == 0 ? 4. : 9., fi = float(i);
    vec2 p = u * k + fi * 7.3, g = floor(p), f = fract(p) - .5;
    vec2 o = (vec2(h31(vec3(g, 3. + fi)), h31(vec3(g, 9. + fi))) - .5) * .4;
    float on = step(.55 + .15 * fi, h31(vec3(g, fi))), s = .1 + .13 * h31(vec3(g, 5. + fi)), r = length(f - o) / s;
    float bowl = 1. - smoothstep(0., 1., r), rim = smoothstep(.7, 1., r) * (1. - smoothstep(1., 1.35, r));
    h += on * (rim * .8 - bowl * .55) * s * mix(1., .55, fi * .5);
  }
  return h;
}
/** How dark the moon is at u: dark seas on a bright ground. */
float seas(vec2 u){
  vec2 w = u + .13 * (vec2(vn(u * 2.6 + 1.), vn(u * 2.6 + 7.)) - .5) + .05 * (vec2(vn(u * 7. + 4.), vn(u * 7. + 2.)) - .5);
  float s = blob(w, vec2(-.30, .42), .36, .9) + blob(w, vec2(.08, .40), .22, .8) + blob(w, vec2(.30, .17), .27, .9) + blob(w, vec2(.58, -.10), .21, .75) + blob(w, vec2(.77, .28), .12, .9)
    + blob(w * vec2(1., 1.25), vec2(-.64, .12), .42, .8) + blob(w, vec2(-.22, -.30), .22, .75) + blob(w, vec2(-.6, -.42), .13, .8) + blob(w, vec2(.0, .8), .15, .45) + blob(w, vec2(.38, -.22), .13, .6) + blob(w, vec2(-.02, .12), .14, .6);
  return smoothstep(.38, .66, s + .22 * (vn(u * 5. + 3.) - .5));
}
/** Bright young craters with rays. */
float rays(vec2 u){
  float s = 0.;
  vec2 c[4] = vec2[4](vec2(-.12, -.64), vec2(-.36, .1), vec2(-.57, .31), vec2(-.55, .2));
  for (int i = 0; i < 4; i++) {
    vec2 q = u - c[i]; float r = length(q), a = atan(q.y, q.x), big = i == 0 ? 1. : .45;
    float ray = pow(max(0., cos(a * (i == 0 ? 9. : 7.) + float(i) * 1.7 + 2. * vn(vec2(a * 3., float(i))))), 10.);
    s += exp(-r * r / .0012) * (1.2 + .5 * float(i == 2)) * big + ray * smoothstep(.02, .08, r) * exp(-r * (i == 0 ? 2.2 : 5.)) * .55 * big;
  }
  return s;
}
/** The moon's disc at u, in radii from its middle. */
vec3 moonDisc(vec2 u, float len){
  vec3 n = vec3(u, sqrt(max(1. - len * len, 0.)));
  vec3 Lm = normalize(vec3(.62, .12, .78));
  float e = .035, h0 = lunar(u), hx = lunar(u + vec2(e, 0.)), hy = lunar(u + vec2(0., e));
  vec3 nb = normalize(n - vec3((hx - h0) / e, (hy - h0) / e, 0.) * .5 * (1. - .7 * n.z));
  float mu0 = dot(nb, Lm), sea = seas(u);
  float albedo = mix(.98, .36, sea * .95) * (.88 + .24 * vn(u * 5.) + .06 * vn(u * 17.)) * (1. - .08 * smoothstep(-.1, -.5, h0 * 6.)) + rays(u) * .5;
  float s = smoothstep(-.05, .45, mu0);
  float ls = s / (s + .5 * n.z + .06);
  vec3 lit = vec3(1., .97, .92) * albedo * ls * .3;
  // The unlit side shows a little of the earth's light.
  vec3 earth = vec3(.5, .62, .85) * .05 * mix(.95, .55, sea) * (1. - s) * (.7 + .3 * n.z);
  return lit + earth;
}
vec3 nightSky(vec3 d, vec3 c){
  float up = d.z, m = dot(d, moonSeen);
  float vis = (1. - uEnv) * night;
  // Air in the way and light in the air: the faint things go first near the horizon and near the moon.
  float air = 1. / (max(up, 0.) + .07), ext = exp(-.22 * (air - 1.)) * smoothstep(.0, .05, up);
  float away = sqrt(max(2. * (1. - m), 0.));
  float wash = (1. - .8 * exp(-away * away * 45.) - .15 * exp(-away * 3.)) * (1. - .3 * smoothstep(0., .6, moonSeen.z));
  // The Milky Way: one look at the picture.
  vec3 g = vec3(dot(d, uGalX), dot(d, uGalY), dot(d, uGalZ));
  float b = asin(clamp(g.z, -1., 1.)), l = atan(g.y, g.x);
  float lod = max(log2(length(fwidth(d)) * 1304.) - .4, 0.);
  vec3 t = textureLod(uMilky, vec2(l * .15915494 + .5, b * ${(1 / (2 * MILKY_B)).toFixed(6)} + .5), lod).rgb;
  c += t * t * ${MILKY_SCALE.toFixed(1)} * .19 * vis * wash * ext;
  // The moon: a disc with a phase, and its glow.
  vec3 mr = normalize(cross(moonSeen, vec3(0., 0., 1.))), mu = cross(mr, moonSeen);
  float R = .0135;
  vec2 u = vec2(dot(d, mr), dot(d, mu)) / R;
  float len = length(u), edge = max(fwidth(len) * 1.1, .03);
  float on = (1. - smoothstep(1. - edge, 1., len)) * step(0., m) * smoothstep(-.02, .03, up);
  // In the dusk it is only light on top of the sky's: it is never darker than that.
  if (on > 0.) c = mix(c, moonDisc(u, min(len, 1.)) + c * (1. - night * night), on * smoothstep(0., .25, night) * (.35 + .65 * night));
  float tt = 1. - max(m, 0.), hz = smoothstep(-.03, .03, up) * vis;
  c += vec3(.62, .72, 1.) * (.02 / (1. + tt * 3200.) + .0022 / (1. + tt * 160.)) * hz;
  // A faint corona and a paler wide glow.
  c += vec3(1., .95, .88) * (.006 * exp(-away / .03) + .0012 * exp(-away / .1)) * hz;
  // A natural glow of the air at the horizon: very faint and more gray than green.
  float glowH = exp(-max(up, 0.) * 8.) * smoothstep(-.02, .02, up);
  c += vec3(.11, .14, .15) * .028 * glowH * (.6 + .4 * vn(vec2(l * 9., b * 5.))) * vis;
  return c;
}
`

const isPoints = (o: Object3D): o is Points => o instanceof Points
/** A part of the far world that is worked out once, before the curtain goes up. */
export class NightSky {
  readonly uniforms
  /** Hangs round the camera, turned like the sky. */
  readonly group = new Group()
  private milky: Texture | null = null
  /** Where the moon is drawn, if not where its light comes from (`moonDir`, which the sky writes): the same for the disc, its glow and the stars it washes out. */
  seen: Vector3 | null = null
  constructor() {
    const { pole, run, core } = galactic()
    const blank = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat, UnsignedByteType)
    blank.needsUpdate = true
    // `moonDir` is the sky's: it writes into this one, as into the rest of the dome's.
    this.uniforms = {
      uMilky: { value: blank as Texture },
      uGalX: { value: core },
      uGalY: { value: run },
      uGalZ: { value: pole },
      moonSeen: { value: new Vector3(0, 0, 1) },
      uStars: { value: 0 },
      uStarTime: { value: 0 },
      moonDir: { value: new Vector3(0, 0, 1) },
    }
  }
  /** `night`: how dark it is, 0 to 1. Each frame. */
  update(night: number) {
    const k = Math.min(1, Math.max(0, (night - 0.4) / 0.5))
    this.uniforms.uStars.value = k * k * (3 - 2 * k)
    this.uniforms.uStarTime.value = performance.now() / 1000
    this.uniforms.moonSeen.value.copy(this.seen ?? this.uniforms.moonDir.value)
    this.group.visible = k > 0.004
  }
  *bake(gl: WebGLRenderer, seed: number): Steps {
    this.milky = yield* bakeMilky(gl, seed)
    this.uniforms.uMilky.value = this.milky
    this.group.clear()
    this.group.add(makeStars(seed, this.uniforms))
  }
  dispose() {
    this.milky?.dispose()
    for (const o of this.group.children) {
      if (isPoints(o)) {
        o.geometry.dispose()
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          m.dispose()
        }
      }
    }
  }
}
