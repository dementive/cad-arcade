import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGFormat,
  type Texture,
  UnsignedByteType,
  Vector2,
  type WebGLRenderer,
} from 'three'
import type { Steps } from '../plan/pace'
import { must } from '../../../core/must'
import { NEAR, PEAK, placeOf, Terrain, WIDE } from './land-bake'
import { drawTowns, TOWN_SIZE } from './land-towns'

/**
 * The islands far below the part. Needs NOISE and the first half of far.ts in front of it. Lengths are the city's own (one is five meters), P is a place on the sea with the
 * part's place on the map (uFarB.zw) already added.
 *
 * The land is worked out once (land-bake.ts) into two maps, a sharp one round the part and a wide one for the rest, each holding the height, the slope and where the water
 * has worked. Here only the maps are read: the ray is walked down through the heights, the surface is shaded with a soft shadow of the sun, and towns come from a third map.
 */
export const LAND = /* glsl */ `
uniform highp sampler2D uLandNear, uLandWide, uLandBound, uLandTown; uniform vec2 uLandC;
const float LN = ${NEAR.span}., LW = ${WIDE.span}., LHI = ${PEAK}., LTX = ${NEAR.span / NEAR.size};
/** The land at P: x height above the sea (below zero: the depth), yz slope, w how much water has worked there. Near the part from the sharp map, beyond it from the wide. */
vec4 landAt(vec2 P, float fp){
  vec2 q = P - uLandC;
  float w = smoothstep(.85, 1., max(abs(q.x), abs(q.y)) / (LN * .5));
  vec4 r = vec4(0.);
  if (w < .999) r = textureLod(uLandNear, q / LN + .5, max(log2(fp / LTX), 0.));
  if (w > .001) r = mix(r, textureLod(uLandWide, q / LW + .5, max(log2(fp / (LW / ${WIDE.size}.)), 0.)), w);
  return r;
}
/** How high the land is above the sea: below zero it is water, and the deeper the lower. The sea asks for the depth. fp: how wide a pixel is there. */
float landH(vec2 P, float fp){ return landAt(P, fp).x; }
vec3 landLight(vec3 c){ return mix(c, vec3(dot(c, vec3(.3, .6, .1))), night * .4) * (1. + .5 * night); }
/** How much of the sun gets to a place, with soft edges: a few looks towards it. */
float landSun(vec2 P, float h, vec3 L, float fp){
  float Lh = max(length(L.xy), .02), tn = L.z / Lh;
  if (L.z <= .01) return 0.;
  vec2 ld = L.xy / Lh;
  float reach = clamp((LHI - h) / max(tn, .04), 60., 2600.), sh = 1.;
  for (int i = 1; i <= 5; i++) {
    float f = float(i) * .2, di = reach * f * f + 5. * f;
    float ex = landH(P + ld * di, max(fp, di * .06)) - (h + .4 + di * tn), w = .05 * di + 2.;
    sh = min(sh, 1. - smoothstep(-w, w, ex));
  }
  return sh;
}
/** The land a ray meets: its color in the light, without the haze, and how much of the pixel it is. t is where the ray meets the sea, and becomes where it meets the land. E: light from everywhere and the sun on flat ground; shadow: of the clouds. */
vec4 landView(vec3 eye, vec3 d, inout float t, float fp, vec3 L, float shadow, vec3 E){
  float down = max(-d.z, 1e-3), hd = length(d.xy), tSea = t;
  // The ray comes down through the air above the land: from the height of the highest mountain to the sea.
  float rng = min(LHI / down, 2400. / max(hd, .05)), tTop = tSea - rng;
  vec2 base = eye.xy + uFarB.zw;
  // Over open sea there is nothing to do: the bound map says how high the land can be near each place.
  int K = int(clamp(ceil(rng * hd / 105.), 1., 24.));
  bool maybe = false;
  for (int k = 0; k < 24; k++) {
    if (k >= K) break;
    float s0 = (float(k) + .5) / float(K), s1 = float(k + 1) / float(K);
    vec2 Pm = base + d.xy * (tTop + rng * s0);
    if (textureLod(uLandBound, (Pm - uLandC) / LW + .5, 0.).r > rng * (1. - s1) * down) { maybe = true; break; }
  }
  if (!maybe) return vec4(0.);
  // Walk down in twelve steps until the ray is under the ground, then find the place.
  float sA = tTop, ds = rng / 12., sB = tTop;
  float fA = rng * down - landH(base + d.xy * sA, fp), fB = fA;
  bool hit = fA < 0.;
  for (int i = 1; i <= 12; i++) {
    if (hit) break;
    sB = tTop + ds * float(i);
    fB = (tSea - sB) * down - landH(base + d.xy * sB, fp);
    if (fB < 0.) { hit = true; break; }
    sA = sB; fA = fB;
  }
  float s = tSea;
  if (hit) {
    s = sB;
    if (sB > sA) {
      for (int i = 0; i < 3; i++) {
        s = sA + (sB - sA) * fA / (fA - fB);
        float f = (tSea - s) * down - landH(base + d.xy * s, fp);
        if (f > 0.) { sA = s; fA = f; } else { sB = s; fB = f; }
      }
      s = sA + (sB - sA) * fA / (fA - fB);
    }
  }
  vec2 Ps = base + d.xy * s;
  vec4 T = landAt(Ps, fp);
  float h = T.x, A = T.w, sl = length(T.yz), gl = max(sl, .03);
  vec2 nq = Ps - uLandC; float inNear = 1. - smoothstep(.9, 1., max(abs(nq.x), abs(nq.y)) / (LN * .5));
  vec2 tuv = nq / LN + .5;
  float cov = clamp(h / (gl * fp) + .5, 0., 1.);
  // The sea's edge: a thin broken white line on the beaches and where the reef falls away, nothing at night.
  float br = smoothstep(.35, .7, vn(Ps / 9. + 3.) * .6 + vn(Ps / 3.1) * .4);
  float dc = -h / gl, wb = max(1.4, fp * .6);
  wb = max(1.8, fp * .8);
  float surf = exp(-pow(max(dc, -fp) / wb, 2.)) * smoothstep(.04, .1, gl);
  float rq = (h + 1.3) / (.5 + gl * fp * .4);
  surf = max(surf, exp(-rq * rq) * smoothstep(.25, .4, gl));
  // It breaks where the swell gets at it, not all round.
  float open_ = smoothstep(.42, .66, vn(Ps / 58. + 8.) * .7 + vn(Ps / 21. + 2.) * .3);
  surf = clamp(surf, 0., 1.) * (.12 + .88 * open_) * (.2 + .8 * br) * .85 * (1. - .93 * night) * (1. - cov);
  float pier = 0.;
  if (!hit && inNear > .5 && h > -6.) pier = smoothstep(.62, .88, textureLod(uLandTown, tuv, max(log2(fp / LTX), 0.)).r) * (1. - cov);
  if (cov < .003 && surf < .01 && pier < .01) return vec4(0.);
  vec3 surfCol = vec3(.85, .9, .92) * E;
  vec3 col = vec3(0.);
  if (cov > .003) {
    float fd = 1. - smoothstep(6., 30., fp);
    float n1 = vn(Ps / 1.9 + 7.), n2 = vn(Ps / 5.3 + 2.), n3 = vn(Ps / 17. + 5.), n4 = vn(Ps / 70. + 9.);
    // The finest folds of the ground, that a map of this size cannot hold.
    vec2 q1 = Ps / 1.9 + 7.;
    vec2 gd = vec2(vn(q1 + vec2(.25, 0.)) - n1, vn(q1 + vec2(0., .25)) - n1) * .5 * (.2 + sl) * fd;
    vec2 g = T.yz + gd;
    vec3 n = normalize(vec3(-g, 1.));
    float hh = h + (n2 - .5) * .6;
    // Beaches only where the coast is flat behind, in bays, broken up, mostly a few units wide and now and then a spit; steep coasts are dark rock into the water.
    float hA = landH(Ps + normalize(T.yz + 1e-4) * 30., fp);
    float flatC = 1. - smoothstep(1.2, 5., hA);
    float spit = smoothstep(.72, .88, vn(Ps / 260. + 2.)) * flatC;
    float sandH = (mix(.2, .85, flatC) + 1.3 * spit) * (.6 + .8 * n3);
    float sand = (1. - smoothstep(sandH * .55, sandH, hh)) * smoothstep(.3, .55, vn(Ps / 55. + 8.) * .7 + .3 * flatC) * (1. - smoothstep(.22, .5, sl));
    float shoreRock = (1. - flatC) * (1. - smoothstep(1.5, 7., h)) * smoothstep(.12, .35, sl);
    float wet = 1. - smoothstep(.05, .4, hh);
    float low = 1. - smoothstep(14., 55., h), hill = smoothstep(90., 170., h + 40. * (n4 - .5));
    float rock = smoothstep(.95, 1.6, sl + .3 * (n3 - .5));
    float flat_ = 1. - smoothstep(.07, .15, sl);
    // Settlements: roofs and roads by day, and lamps by night, from a map of their own.
    vec2 tw = vec2(0.), tw3 = vec2(0.);
    if (inNear > .01) { float lt = max(log2(fp / LTX), 0.); tw = textureLod(uLandTown, tuv, lt).rg * inNear; tw3 = textureLod(uLandTown, tuv, 3.).rg * inNear; }
    // Forest on the slopes with a canopy grain, coconut palms on the flats, grass on the ridges, rock where it is steep.
    vec3 forest = mix(vec3(.018, .042, .012), vec3(.045, .078, .02), n2) * (.6 + .8 * n1 * (1. - .3 * (1. - fd))) * mix(1., .75, smoothstep(40., 160., h));
    vec3 palm = mix(vec3(.04, .085, .02), vec3(.07, .11, .028), n3) * (.75 + .5 * n1);
    vec3 grass = mix(vec3(.08, .105, .03), vec3(.12, .125, .04), n3) * (.85 + .3 * n2);
    vec3 alb = mix(palm, forest, smoothstep(.1, .4, sl + .05 * hh * 0. + (h - 20.) * .002));
    alb = mix(alb, grass, hill * (1. - smoothstep(.5, .9, sl)));
    // Wet green in the valleys, dry olive on some slopes and the ridges between: patches a few hundred units wide.
    float dry = smoothstep(.5, .72, vn(Ps / 330. + 4.)) * (1. - smoothstep(.0, .6, A));
    alb = mix(alb, vec3(.085, .095, .032) * (.8 + .4 * n2), dry * .55 * smoothstep(.1, .4, sl));
    alb *= mix(1.12, .72, A);
    // Fields and plantations on the low flat land, in squares.
    vec2 fc = FROT * Ps / 41., fi = floor(fc);
    float fh = h21(fi), fm = low * flat_ * smoothstep(3., 7., h) * smoothstep(.42, .58, n4);
    vec3 crop = fh < .25 ? vec3(.07, .11, .028) : fh < .5 ? vec3(.12, .10, .04) : fh < .72 ? vec3(.045, .08, .02) : vec3(.085, .07, .035);
    crop *= .92 + .14 * sin(fc.y * 40. + fh * 50.) * fd;
    alb = mix(alb, crop, fm * .9);
    alb = mix(alb, mix(vec3(.10, .088, .072), vec3(.06, .07, .04), smoothstep(.45, .75, n3)) * (.7 + .6 * n2), rock);
    float halo = tw3.r;
    alb = mix(alb, vec3(.06, .09, .035) * (.7 + .6 * n1), smoothstep(.04, .25, halo) * .6);
    float roofM = smoothstep(.7, .95, tw.r);
    alb = mix(alb, vec3(.2, .18, .14), smoothstep(.16, .36, tw.r) * (1. - roofM) * .4);
    float rh = h21(floor(Ps / 4.2));
    vec3 roof = rh < .3 ? vec3(.15, .08, .06) : rh < .65 ? vec3(.24, .23, .2) : rh < .85 ? vec3(.11, .075, .06) : vec3(.11, .12, .13);
    alb = mix(alb, roof, roofM * .75);
    // Rivers and falls in the deepest valleys, thin lines.
    float riv = smoothstep(.84, .94, A) * (1. - smoothstep(.2, .5, sl)) * (1. - smoothstep(20., 90., h)) * (1. - smoothstep(.0, .07 + fp * .008, abs(vn(Ps / 26. + 3.) - .5)));
    alb = mix(alb, vec3(.012, .05, .07), riv * .9 * (1. - roofM));
    float wf = smoothstep(.88, .96, A) * smoothstep(.7, 1., sl) * smoothstep(.72, .9, vn(Ps / 5. + 11.)) * (1. - smoothstep(0., .1 + fp * .01, abs(vn(Ps / 21. + 1.) - .5)));
    alb = mix(alb, vec3(.5), wf * .8);
    // Sand on the beaches with a darker wet line.
    vec3 sandC = vec3(.40, .35, .25) * (.9 + .2 * n2);
    alb = mix(alb, vec3(.05, .047, .042) * (.7 + .6 * n2), shoreRock * (1. - sand));
    alb = mix(alb, mix(sandC, vec3(.17, .145, .105), wet), sand * (1. - roofM * .8));
    // The light: sky from above, less in valleys, the sun with a soft shadow, and a little bounce from the slopes.
    // Seen from this high the sun would flatten everything: the relief is lit as if the sun stood a little lower.
    float Lq = length(L.xy);
    vec3 Lr = normalize(vec3(L.xy / max(Lq, 1e-3) * max(Lq, .85), min(L.z, .5)));
    float ndl = max(dot(n, Lr), 0.) * smoothstep(0., .08, L.z), sunK = landSun(Ps, h, Lr, fp);
    vec3 amb = landLight(uAmbUp * 1.05), sun = landLight(mix(uSunCol, vec3(dot(uSunCol, vec3(.3, .6, .1))) * vec3(1.1, .9, .7), .5 * uDomeLow) * .27 * shadow);
    float ao = 1. - .5 * A * (1. - .4 * sl);
    vec3 lit = amb * (.5 + .5 * n.z) * ao + sun * ndl * sunK + amb * vec3(1., .95, .8) * .1 * (1. - n.z) * (.4 + .6 * sunK);
    // At night nothing is black: a little light from the stars and the sky, and the ground is not quite as dark as it looks by day.
    col = alb * lit;
    col = mix(col, vec3(dot(col, vec3(.3, .6, .1))) * vec3(.62, .88, 1.3), .85 * night) * mix(1., .4, night) + night * vec3(.003, .008, .02) * (.6 + .4 * n.z);
    // The lamps of the places, warm sodium and a few white ones, with a faint halo from a coarser map.
    if (night > .02) {
      float lh = h21(floor(Ps / 3.));
      vec3 lc = mix(vec3(1., .46, .15), vec3(1., .8, .6), step(.93, lh));
      float fx = fp / LTX;
      col += lc * (tw.g * clamp(fx * fx, 1., 5.) * 1.05 + tw3.g * .4) * night * cov * (.8 + .4 * lh);
      // Beyond the sharp map only a few lights on their own, on the low land at the coast.
      if (inNear < .5) {
        vec2 cell = Ps / 150., ci = floor(cell), of = (vec2(h21(ci + 9.1), h21(ci + 2.3)) - .5) * .6;
        float ho = h21(ci + 3.7);
        vec2 tt = cell - ci - .5 - of;
        float lw = (1. - smoothstep(10., 40., h)) * smoothstep(1., 3., h) * (1. - smoothstep(.1, .25, sl));
        float sg = clamp(fp * .5 / 150., .01, .2);
        col += lc * step(.93, ho) * lw * exp(-dot(tt, tt) / (2. * sg * sg)) * (.0006 / (sg * sg)) * night * (1. - smoothstep(30., 100., fp)) * (1. - inNear);
      }
    }
  }
  // Land, surf and pier over the sea, each as much as there is of it in the pixel.
  float wl = cov, ws = surf, wp = pier * (1. - surf), a = min(wl + ws + wp, 1.);
  vec3 outc = (col * wl + surfCol * ws + vec3(.12, .085, .055) * E * 1.6 * wp) / max(wl + ws + wp, 1e-3);
  if (cov > .5 && hit) t = s;
  return vec4(outc, a);
}
`

/** A part of the far world that is worked out once, before the curtain goes up. */
export class Land {
  /** Where the places are, for whoever wants to look at them. */
  spots: Array<{ x: number; y: number; big: boolean }> = []
  readonly uniforms = {
    uLandNear: { value: null as Texture | null },
    uLandWide: { value: null as Texture | null },
    uLandBound: { value: null as Texture | null },
    uLandTown: { value: null as Texture | null },
    uLandC: { value: new Vector2() },
  }
  private readonly terrain = new Terrain()
  private town: DataTexture | null = null
  dispose() {
    this.terrain.dispose()
    this.town?.dispose()
  }
  *bake(gl: WebGLRenderer, seed: number): Steps {
    const { c, feat } = placeOf(seed)
    this.uniforms.uLandC.value.copy(c)
    yield* this.terrain.bake(gl, c, seed, feat)
    this.uniforms.uLandNear.value = must(this.terrain.near, 'near map').texture
    this.uniforms.uLandWide.value = must(this.terrain.wide, 'wide map').texture
    this.uniforms.uLandBound.value = must(this.terrain.bound, 'bound map').texture
    yield
    const seen: { look: Float32Array | null } = { look: null }
    yield this.terrain.probe(gl).then((d) => {
      seen.look = d
    })
    if (!seen.look) {
      return
    }
    const { data, spots } = drawTowns(seen.look, c, seed)
    this.spots = spots
    const tex = new DataTexture(data, TOWN_SIZE, TOWN_SIZE, RGFormat, UnsignedByteType)
    tex.minFilter = LinearMipmapLinearFilter
    tex.magFilter = LinearFilter
    tex.wrapS = tex.wrapT = ClampToEdgeWrapping
    tex.generateMipmaps = true
    tex.anisotropy = 8
    tex.needsUpdate = true
    this.town?.dispose()
    this.town = tex
    this.uniforms.uLandTown.value = tex
  }
}
