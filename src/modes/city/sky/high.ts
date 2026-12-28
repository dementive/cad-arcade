import type { Texture, WebGLRenderer, WebGLRenderTarget } from 'three'
import type { Steps } from '../plan/pace'
import { empty } from './puffs-bake'
import { EMAX, bakeTowers } from './puffs-towers'

/**
 * The clouds high over the part, below the ice of ceiling.ts: two fields of small altocumulus at different heights, and a far bank of towering cumulus standing on the
 * horizon in some directions. `highClouds(d, c, ign)` lays them over the sky color `c` of direction `d`. Needs NOISE, DOME, FAR_FIRST and PUFFS in front of it.
 *
 * uHigh: x how much altocumulus, y how much of the horizon is a bank of cloud. Clear weather has hardly any, an overcast sky none of these
 * (the sheet of cloud does it all).
 */
export const HIGH = /* glsl */ `
uniform vec2 uHigh;
uniform sampler2D uTowA, uTowB;
const float TEMAX = ${EMAX.toFixed(4)};
/** How thick a field of small high clouds is at a place: broken noise pulled about by coarser noise, with folds in it. No single round ones. */
float altoIn(vec2 q, float fp, float seed){
  vec2 w = q + .9 * (vec2(vn(q * .7 + seed), vn(q * .7 + seed + 19.3)) - .5);
  float n = vn(w * 1.1 + seed) * .5, f = 2.4, a = .27;
  for (int i = 0; i < 4; i++) {
    float v = 1. - smoothstep(.14, .45, fp * f);
    n += a * mix(.42, i < 2 ? 1. - bump(FROT * w * f + seed) : vn(w * f + seed), v);
    w = FROT * w; f *= 2.1; a *= .52;
  }
  return n;
}
/** One field of small clouds: color and cover. q: where on the layer, fp: how big a pixel is there. */
vec4 altoField(vec2 q, float fp, vec2 away, vec3 lit, vec3 shd, float amount, float seed){
  float mask = (fbmF(q / 5. + seed, fp / 5., 3) - .5) * 2.8 + .5;
  mask = smoothstep(.4, 1.1, mask) * amount * (1. - .8 * smoothstep(.1, .6, night));
  if (mask < .02) return vec4(0.);
  float n = altoIn(q, fp, seed), th = .86 - .42 * mask, a = smoothstep(th, th + .24, n) * (.35 + .65 * mask);
  if (a < .003) return vec4(0.);
  // Bright on the side of the sun, soft gray where it is thick or lies behind something thick.
  float lf = clamp(.72 + 2.2 * (n - altoIn(q + away * .16, fp, seed)) - .3 * smoothstep(th + .15, th + .5, n), 0., 1.);
  return vec4(mix(shd, lit, lf), a * .9);
}
vec3 highClouds(vec3 d, vec3 c, float ign){
  float up = d.z;
  if (up < -.01 || uHigh.x + uHigh.y < .01) return c;
  vec3 lit = uFarTint * (uSunCol * .3 + uAmbUp * .75) * (1. - .93 * night);
  lit = mix(vec3(dot(lit, vec3(.3, .6, .1))), lit, .75);
  vec3 shd = uFarShade * uAmbUp * .55 * (1. - .85 * night);
  vec2 sd = normalize(uDomeSun.xy + 1e-4), az = normalize(d.xy + 1e-4);
  float side = .5 + .5 * dot(az, sd), low = uDomeLow, s = max(dot(d, uDomeSun), 0.);
  // From below the sunset reddens what is shaded, on the sun's side of the sky.
  shd += vec3(1., .5, .45) * uSunCol * .12 * low * side;
  vec3 rose = mix(lit, vec3(1., .72, .6) * dot(lit, vec3(.3, .6, .1)) * 1.1, low * side * .7);
  float ho = smoothstep(.0, .09, up);
  // Altocumulus at two heights.
  if (uHigh.x > .02) {
    vec2 away = -sd * (1. / (up + .06));
    for (int i = 0; i < 2; i++) {
      float sc = i == 0 ? 3. : 6., hgt = i == 0 ? .06 : .09;
      vec2 q = d.xy / (up + hgt) * sc * .55 + uTime * (i == 0 ? .0018 : .0012) * sc;
      float fp = length(fwidth(q));
      vec4 f = altoField(q, fp, normalize(away) * .6, rose * (i == 0 ? .95 : 1.05), shd * (i == 0 ? 1. : .9), uHigh.x * (i == 0 ? .8 : .5), float(i) * 13.);
      c = mix(c, f.rgb * (1. + 1.4 * pow(s, 10.) * (1. - f.a)), f.a * ho * .92);
    }
  }
  // A ring of towering cumulus round the horizon, from a picture made once: relit here by where the sun is.
  if (uHigh.y > .02 && up < sin(TEMAX) * .98) {
    float az = atan(d.y, d.x), el = asin(clamp(up, 0., 1.));
    vec2 uv = vec2(az / 6.2831853 + .5, el / TEMAX);
    float ang = max(length(dFdx(d)), length(dFdy(d)));
    vec2 gx = vec2(ang / 6.2831853, 0.) * 1.1, gy = vec2(0., ang / TEMAX) * 1.1;
    vec4 A = textureGrad(uTowA, uv, gx, gy);
    if (A.a > .003) {
      vec4 B = textureGrad(uTowB, uv, gx, gy);
      float rank = B.r, dist = B.g, yn = B.b;
      float shown = smoothstep(rank * .9, rank * .9 + .22, uHigh.y * 1.15 + .02);
      vec3 rad = vec3(normalize(d.xy + 1e-5), 0.), tan_ = vec3(-rad.y, rad.x, 0.);
      float nz = sqrt(max(1. - dot(A.rg, A.rg), 0.));
      vec3 N = tan_ * A.r + vec3(0., 0., A.g) - rad * nz;
      vec3 Lc = night > .5 ? moonDir : uDomeSun;
      float ndl = dot(N, Lc), fwdl = max(dot(d, Lc), 0.), fwd = pow(fwdl, 6.);
      float wrap = clamp((ndl + .35) / 1.35, 0., 1.);
      wrap = wrap * wrap * (3. - 2. * wrap);
      float k = wrap * (.55 + .45 * smoothstep(-.6, .5, A.b)) * mix(.5, 1., smoothstep(0., .3, yn));
      // Facing the sun they are dark, and shine along the rims where the light goes through.
      float rim = pow(1. - nz, 2.2);
      k += rim * fwd * 1.3 + fwd * .25 * (1. - smoothstep(0., .25, yn));
      vec3 dark = mix(shd * vec3(.9, .97, 1.1), c * vec3(.78, .84, .98), .6) * (.78 + .22 * yn);
      vec3 col = mix(dark, mix(lit, rose, .35) * 1.06, clamp(k, 0., 1.));
      col += lit * rim * fwd * 1.2;
      // Air between: far ones are pale and bluish, the feet are lost in the horizon.
      float hz = clamp(.1 + .72 * dist + .4 * (1. - smoothstep(.0, .05, up)), 0., .95);
      col = mix(col, c * 1.04 + vec3(.0, .015, .04) * dist, hz);
      float foot = (1. - smoothstep(0., .22, yn)) * (.25 + .7 * dist);
      float cov = A.a * shown * (1. - foot * .85) * smoothstep(.0, .008, up);
      c = mix(c, col, cov * clamp(uHigh.y * 3., 0., 1.));
    }
  }
  return c;
}
`

/** A part of the far world that is worked out once, before the curtain goes up. */
export class High {
  readonly uniforms: Record<string, { value: unknown }> = { uTowA: { value: empty() }, uTowB: { value: empty() } }
  private pictures: Array<WebGLRenderTarget> = []
  dispose() {
    for (const p of this.pictures) p.dispose()
  }
  *bake(gl: WebGLRenderer, seed: number): Steps {
    this.dispose()
    this.pictures = yield* bakeTowers(gl, seed)
    this.uniforms.uTowA.value = this.pictures[0].texture as Texture
    this.uniforms.uTowB.value = this.pictures[1].texture as Texture
  }
}
