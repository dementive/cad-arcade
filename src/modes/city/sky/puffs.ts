import type { Texture, WebGLRenderer, WebGLRenderTarget } from 'three'
import type { Steps } from '../plan/pace'
import { TEX, bakePuffs, empty } from './puffs-bake'
import { FIELD, TOP } from './puffs-field'

/**
 * The small cumulus over the sea, seen from above, out of a picture made once (puffs-bake.ts): a periodic field of clouds, each a pile of
 * round puffs. R is the height over the flat base, G how soft the rim is, B how open (knobs bright, folds dark), A the rank of the cloud,
 * by which clouds come and go with the weather. Needs NOISE and the first half of far.ts in front of it.
 * uFar.y is where their flat undersides are, uFar.z how high the highest is, uFarB.x how much of the sky they fill.
 */
export const PUFFS = /* glsl */ `
uniform sampler2D uPuffs;
const float PSZ = ${FIELD.toFixed(1)}, PEL = ${(FIELD / TEX).toFixed(4)}, PTOP = ${TOP.toFixed(1)};
/** Round bumps with sharp folds between them, as clouds have. */
float bump(vec2 p){ return abs(2. * vn(p) - 1.); }
/** The map as the clouds see it: it drifts with the wind. */
vec2 puffMap(vec2 p){ return p - FWIND * 6.2 * uTime; }
/** Where on the picture a place on the map is. The picture repeats, so it is bent over great distances: no two copies of it lie alike. */
vec2 puffUV(vec2 p){ vec2 q = puffMap(p); return (q + vec2(sin(q.y / 2900. + .7) * 620. + sin(q.x / 5300.) * 500., sin(q.x / 3300. + 2.1) * 560. + sin(q.y / 6100. + 4.) * 480.)) / PSZ; }
/** Up to what rank clouds stand in these parts, 0 none and 1 all. Whole countries are clear, and a few are full; this never repeats, and so neither does what one sees of the picture. Fewer far off, where they would close up to a pattern. */
float puffFull(vec2 p, vec2 eye){
  float ca = clamp((uFarB.x - .5) / .4, 0., 1.);
  vec2 q = puffMap(p);
  float m = .62 * vn(q / 3700. + 3.1) + .38 * vn(q / 1500. + 9.7);
  return (m - mix(.47, .37, ca)) * 3.2 - .5 * smoothstep(5000., 17000., length(p - eye));
}
/** How much of a cloud of this rank stands there. */
float puffHere(float rank, float full){ return smoothstep(0., .1, full - rank); }
/** Height, softness, openness and how much of it is there, at a place. */
vec4 puffAt(vec2 p, vec2 gx, vec2 gy, float e, float hs){
  vec2 uv = puffUV(p);
  vec4 t = textureGrad(uPuffs, uv, gx, gy);
  float k = puffHere(t.a, e);
  // What comes or goes is thin, not low.
  return vec4(t.r * step(.03, k) * hs, t.g, t.b, k);
}
/** The same from a picture of one sharpness: cheaper, for the looks along the way. here: how much of the clouds of a rank stands in these parts. */
vec4 puffLook(vec2 p, float lod, float e, float hs){ vec4 t = textureLod(uPuffs, puffUV(p), lod); float k = puffHere(t.a, e); return vec4(t.r * step(.03, k) * hs, t.g, t.b, k); }
/** The same for a place in space: pushed about by noise that changes with the height too, so that no wall runs straight down. */
vec2 puffTo(vec3 p){ return p.xy + 9. * (vec2(vn3(p / 15.), vn3(p / 15. + 7.7)) - .5) + 3.4 * (vn3(p / 5.2) - .5); }
/** From where to where up a cloud goes, over the base of them all: near its rim it is round below as well as above. */
vec2 puffSpan(vec4 c){ float r = sqrt(smoothstep(.02, .62, c.y)); return c.x * vec2(.42 * (1. - r), .42 + .58 * r); }
/** The small cumulus over the sea, seen from above: the first top the ray meets, lit by the sun and shaded by whatever is higher on the sun's side. rgb and how much of it. */
vec4 puffs(vec3 eye, vec3 d, float ang, vec3 L, float ign, out float tc, vec3 lit, vec3 shd){
  tc = 0.;
  // Sunlit sides near white, the rest soft blue-gray; by moonlight blue-white tops and dark slate-blue shade.
  float Y = dot(lit, vec3(.3, .6, .1));
  shd = mix(shd, vec3(.5, .62, .82) * Y * .7, .5 * (1. - uDomeLow) * (1. - night));
  lit = mix(lit, vec3(.76, .86, 1.) * Y * .8, night);
  shd = mix(shd, vec3(.17, .26, .48) * Y * .5, night);
  // With a low sun they are warm where it gets at them, and light goes on through all of them: none is a dark rock.
  shd *= 1. + 1.25 * uDomeLow; lit *= mix(vec3(1.), vec3(1.14, .95, .77), uDomeLow);
  float zc = uFar.y, hs = uFar.z / 100., zt = zc + PTOP * hs, dz = max(-d.z, .06);
  // How the picture is stretched on the screen, here, for the filtering.
  vec2 uvp = puffUV(eye.xy + d.xy * ((zc + .3 * (zt - zc) - eye.z) / min(d.z, -1e-3)));
  vec2 gx = dFdx(uvp) * .62, gy = dFdy(uvp) * .62;
  float t0 = max((zt - eye.z) / d.z, 0.), t1 = (zc - eye.z) / d.z;
  if (t1 <= t0 || t0 > 38000. || uFarB.x < .02) return vec4(0.);
  float tm = .5 * (t0 + t1), fpMaj = ang * tm / dz, fpMin = ang * tm, fpG = sqrt(fpMaj * fpMin);
  float sp = (t1 - t0) * length(d.xy) / 16.;
  // One by one while a cloud is some pixels wide and the steps are shorter than a cloud; farther off, only what is on average.
  float avg = max(smoothstep(24., 70., fpG), smoothstep(40., 110., sp));
  float la = dot(d, L), fwd = pow(max(la, 0.), 5.);
  vec2 s = normalize(L.xy + 1e-4);
  vec4 acc = vec4(0.);
  float thit = tm;
  // One look at a coarse picture tells whether there is anything at all along the way; and a short way needs few steps.
  float way = (t1 - t0) * length(d.xy);
  if (avg < .001 && textureLod(uPuffs, uvp, clamp(log2(max(way + 40., fpMaj * 3.) / PEL) - .3, 0., 9.)).g < .0015) return vec4(0.);
  // How full it is here changes slowly: asked once.
  float e0 = puffFull(eye.xy + d.xy * tm, eye.xy);
  if (avg < 1. && e0 > 0.) {
    int steps = int(clamp(way / 11., 6., 16.)); float lod = clamp(log2(max(fpG, .01) * .62 / PEL), 0., 9.); bool near_ = fpMin < 4.;
    float dt = (t1 - t0) / float(steps), hit = -1., tp = t0;
    for (int i = 0; i < steps; i++) {
      float t = t0 + dt * (float(i) + .25 + .5 * ign);
      vec3 p = eye + d * t;
      vec2 h = puffSpan(puffLook(near_ ? puffTo(p) : p.xy, lod, e0, hs)); float over = p.z - zc;
      if (h.y > 3.5 * hs && over < h.y && over > h.x) { hit = t; tp = t - dt; break; }
    }
    if (hit > 0.) {
      float lo = max(tp, t0 - dt), hi = hit;
      for (int i = 0; i < 3; i++) {
        float tmid = .5 * (lo + hi); vec3 p = eye + d * tmid;
        vec2 hh = puffSpan(puffLook(near_ ? puffTo(p) : p.xy, lod, e0, hs)); float over = p.z - zc;
        if (hh.y > 3.5 * hs && over < hh.y && over > hh.x) hi = tmid; else lo = tmid;
      }
      vec3 p = eye + d * hi;
      float zh = p.z - zc; if (near_) p.xy = puffTo(p);
      vec4 c0 = puffAt(p.xy, gx, gy, e0, hs);
      float z = min(c0.x, zh + 6.);
      // The slope, from two sizes of step.
      float e1 = max(2.4, fpMin * 1.1), e2 = max(9., fpMin * 3.4);
      vec2 g1 = vec2(puffLook(p.xy + vec2(e1, 0.), lod, e0, hs).x - puffLook(p.xy - vec2(e1, 0.), lod, e0, hs).x, puffLook(p.xy + vec2(0., e1), lod, e0, hs).x - puffLook(p.xy - vec2(0., e1), lod, e0, hs).x) / (2. * e1);
      vec2 g2 = vec2(puffLook(p.xy + vec2(e2, 0.), lod, e0, hs).x - puffLook(p.xy - vec2(e2, 0.), lod, e0, hs).x, puffLook(p.xy + vec2(0., e2), lod, e0, hs).x - puffLook(p.xy - vec2(0., e2), lod, e0, hs).x) / (2. * e2);
      vec2 g = (g1 * .55 + g2 * .45) * 1.7;
      // On its side it looks outward, below that a little down.
      vec3 q3 = eye + d * hi; vec3 N = normalize(vec3(-g, 1.) + 1.1 * (vec3(vn3(q3 / 8.), vn3(q3 / 8. + 5.), vn3(q3 / 8. + 9.)) - .5) - vec3(0., 0., 1.1 * smoothstep(.5, .1, zh / max(c0.x, 1.))));
      float ndl = dot(N, L);
      float wrap = clamp((ndl + mix(.2, .08, night)) / (1. + mix(.2, .08, night)), 0., 1.);
      wrap = wrap * wrap * (3. - 2. * wrap);
      // What stands higher on the sun's side shades it: four looks toward the sun.
      float reach = 1. + 1.4 * (1. - clamp(L.z * 1.6, 0., 1.)), slopeUp = L.z / max(length(L.xy), .05), occ = 0.;
      for (int i = 0; i < 4; i++) {
        float r = (5. + 17. * float(i)) * reach;
        float hh = puffLook(p.xy + s * r, lod, e0, hs).x;
        occ = max(occ, clamp((hh - (z + r * slopeUp)) / (7. + .12 * r), 0., 1.));
      }
      float sh = 1. - .92 * occ;
      float k = wrap * mix(mix(.12, .05, night), 1., sh);
      k = pow(k, 1. + .5 * night);
      // Folds darker, knobs brighter; what lies low and the bases darker.
      k *= .3 + .85 * smoothstep(-.55, .4, c0.z);
      k *= mix(.55, 1., smoothstep(0., 26. * hs, z)) * mix(.8, 1., smoothstep(.06, .5, c0.y));
      float thin = 1. - smoothstep(.1, .55, c0.y);
      // Light goes through a thin rim, most of all when it shines from behind.
      k = mix(k, 1., thin * (.22 + .55 * fwd));
      k = mix(k, 1., .05 * uDomeLow);
      // In the shade too there are heads and folds: more sky on top, less below and in between.
      float own = (.62 + .42 * N.z) * (.68 + .5 * smoothstep(-.45, .4, c0.z)) * (.74 + .34 * smoothstep(0., 45. * hs, zh)) * (.86 + .28 * vn3(q3 / 11.));
      vec3 col = mix(shd * mix(vec3(.93, .98, 1.08), vec3(.9, .95, 1.2), uDomeLow) * own, lit, clamp(k, 0., 1.));
      col += lit * fwd * (thin * .8 + .25 * (1. - smoothstep(0., 30. * hs, z))) * .9;
      // Alpha from the softness of the rim and the height; thin at grazing hits on the rim, so that its steps do not show.
      float graze = smoothstep(0., .3, dot(N, -d));
      float a = smoothstep(.03, .38, c0.y) * smoothstep(0.03, .85, c0.w) * smoothstep(.25, 2.2, z) * mix(graze, 1., smoothstep(.15, .6, c0.y));
      acc = vec4(col * a, a);
      thit = hi;
    }
  }
  // Too small to see one by one: a haze of white streaks, from a few looks along the way through them.
  if (avg > .001) {
    float a = 0., up = 0.;
    // The way through is long when it is flat: there are many clouds along it, one behind the other.
    float many = clamp((t1 - t0) * length(d.xy) / 320., 1., 16.) / 5.;
    for (int i = 0; i < 5; i++) {
      float t = mix(t0, t1, (float(i) + ign) / 5.);
      vec3 p = eye + d * t; vec2 uv = puffUV(p.xy);
      vec4 v = textureGrad(uPuffs, uv, gx * 1.6, gy * 1.6);
      float cov = v.g, k = puffHere(clamp(v.a / max(v.g * 1.2, .04), 0., 1.), puffFull(p.xy, eye.xy));
      float top = v.r / max(v.g, .04) * hs * k, zr = p.z - zc;
      float c = clamp(cov * k * 2.4, 0., .95) * (1. - smoothstep(top * .3, top * 1.5 + 3., zr));
      a += (1. - a) * (1. - pow(1. - c, many)) * .9;
      up += c * top;
    }
    float lf = (.5 - .22 * night) + .11 * dot(normalize(d.xy + 1e-4), s) + .3 * fwd + .35 * clamp(up / (a * 40. * hs + .01), 0., 1.);
    vec3 col = mix(shd * vec3(.95, .99, 1.06), lit, clamp(lf, 0., 1.));
    acc = mix(acc, vec4(col * a, a), avg);
    thit = mix(thit, tm, avg);
  }
  if (acc.a < .003) return vec4(0.);
  tc = thit;
  return vec4(acc.rgb / acc.a, acc.a);
}
/** The shadow of the small clouds on the sea: each a little way from its cloud, and that is what tells how high they are. */
float puffShadow(vec2 p, vec3 L, float fp){
  if (L.z < .08 || uFarB.x < .02) return 1.;
  // The real one would lie too far off to be seen as theirs.
  vec2 q = p + L.xy / max(L.z, .45) * 150., uv = puffUV(q);
  vec4 t = textureLod(uPuffs, uv, clamp(log2(max(fp, 6.) / PEL) + 2.4, 4.4, 8.));
  float k = puffHere(clamp(t.a / max(t.g * 1.2, .04), 0., 1.), puffFull(q, p));
  return 1. - .35 * (1. - night) * smoothstep(.02, .8, t.g * k);
}
`

/** A part of the far world that is worked out once, before the curtain goes up. */
export class Puffs {
  readonly uniforms: Record<string, { value: unknown }> = { uPuffs: { value: empty() } }
  private picture: WebGLRenderTarget | null = null
  dispose() {
    this.picture?.dispose()
  }
  *bake(gl: WebGLRenderer, seed: number): Steps {
    this.picture?.dispose()
    this.picture = yield* bakePuffs(gl, seed)
    this.uniforms.uPuffs.value = this.picture.texture as Texture
  }
}
