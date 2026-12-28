import { DataTexture, type Texture, Vector3, Vector4 } from 'three'

/** So many lights that come and go at once, at the most. */
export const FLARES = 8

/*
 * What the weather does to everything solid: the shade of the clouds, and rain, snow, sand and swarf on whatever looks up.
 * Every lit material of the city goes through here on its way to `cityLight` (see `relight` in shade.ts), so a car, a roof and
 * a rock next to each other always agree on what fell.
 */
const blank = (v: number) => {
  const t = new DataTexture(new Uint8Array([v, 0, 0, 0]), 1, 1)
  t.needsUpdate = true
  return t
}

export const coverUniforms = () => ({
  /** The shade of the clouds, on a level sheet at `uCloudZ`: go there towards the sun. */
  uCloud: { value: blank(255) as Texture },
  uCloudBox: { value: new Vector4(0, 0, 1, 1) },
  uCloudZ: { value: 1000 },
  /** What lies where: r water, g snow, b sand, a chips. x: whether there is any, y: above this there is none, z: rain on puddles now, w: the time. */
  uLay: { value: blank(0) as Texture },
  uLayBox: { value: new Vector4(0, 0, 1, 1) },
  uLayK: { value: new Vector4(0, 1000, 0, 0) },
  /** Lightning: where, and how bright. */
  uBolt: { value: new Vector4(0, 0, 0, 0) },
  /** Lights that come and go: fireworks, fires, engines. Where, and how far each reaches; its color; how many there are. See `Motes.light`. */
  uFlare: { value: Array.from({ length: FLARES }, () => new Vector4(0, 0, 0, 1)) },
  uFlareCol: { value: Array.from({ length: FLARES }, () => new Vector3()) },
  uFlares: { value: 0 },
  /** Which way the wind blows, how hard, and how far it has come. */
  uGale: { value: new Vector4(0.8, 0.5, 0.2, 0) },
  /** How hot the ground is where you look. */
  uHeat: { value: 0 },
  /** Lanes, the foot of walls, and what is plowed: see ways.ts. */
  uWay: { value: blank(255) as Texture },
  uWayBox: { value: new Vector4(0, 0, 1, 1) },
})

const PARS = /* glsl */ `
uniform vec4 uFlare[${FLARES}]; uniform vec3 uFlareCol[${FLARES}]; uniform int uFlares;
uniform sampler2D uCloud, uLay, uWay; uniform vec4 uCloudBox, uLayBox, uWayBox, uBolt; uniform vec4 uLayK; uniform vec4 uGale; uniform float uCloudZ, uHeat;
uniform highp sampler2D uNoise;
float skySun = 1.;
float skyHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float skyGrit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
/** What sort of ground it is, for whoever knows: the numbers of ground.ts. */
float skyKind = -1.;
/** Where it lies thicker and where thinner, at three sizes that never fall into step. What is finer than a pixel is its average. */
float skyDrift(vec2 p, float px){
  float a = skyGrit(p * .19), b = skyGrit(mat2(.8, .6, -.6, .8) * p * .67 + 9.), c = px < .4 ? mix(skyGrit(mat2(.6, -.8, .8, .6) * p * 2.3 + 4.), .5, smoothstep(.1, .4, px)) : .5;
  return a * .42 + mix(b, .5, smoothstep(.4, 1.4, px)) * .34 + c * .24;
}
/** How much of the ground is under it: an even breath first, then it closes, soonest where it is held best (hold, 0 to 1). No edge is ever hard. */
float skyCoat(float much, float hold){
  float film = smoothstep(0., .4, much) * (.14 + .34 * hold);
  return film + (1. - film) * smoothstep(.6, 1.3, much + hold);
}
void skyCover(inout vec3 albedo, inout float rough, inout float metal, inout vec3 N, vec3 P){
  float px = length(fwidth(P));
  vec2 q = P.xy + uSunDir.xy / max(uSunDir.z, .12) * (uCloudZ - P.z);
  vec2 sun = P.z > uCloudZ ? vec2(1., 0.) : texture(uCloud, (q - uCloudBox.xy) * uCloudBox.zw).rg;
  skySun = sun.r * (1. - sun.g);
  // No blue sky over it: less light from above as well. What a closed sky scatters comes from all of it.
  cityOcc *= .7 + .3 * sun.r + .5 * sun.r * sun.g;
  // Far down a hot road the sky lies on the asphalt.
  if (uHeat > .02 && N.z > .97 && cityDeep <= 0.) {
    vec3 v = cameraPosition - P; float d = length(v), low = smoothstep(.17, .05, v.z / d) * smoothstep(9., 24., d) * uHeat * smoothstep(.2, .08, dot(albedo, vec3(.333)));
    low *= smoothstep(.3, .62, skyGrit(P.xy * vec2(.21, .23) + vec2(uLayK.w * .11, 0.)) + .18 * sin(uLayK.w * 5. + d * .9));
    rough = mix(rough, .02, low); albedo = mix(albedo, uAmbUp * .34, low * .75);
  }
  if (uLayK.x < .5 || P.z > uLayK.y) return;
  vec4 lay = texture(uLay, (P.xy - uLayBox.xy) * uLayBox.zw);
  if (dot(lay, vec4(1.)) < .012) return;
  // Under a roof it stays dry.
  float open = smoothstep(.12, .42, texture(uGlow, clamp((P + N * 1.1 - uGlowMin) / uGlowSize, 0., 1.)).g);
  lay *= open;
  float up = N.z;
  if (cityDeep > 0.) {
    // Water: rings where the drops go in, and slush if it is cold enough.
    if (uLayK.z > .01 && px < .2) {
      vec2 g = P.xy * 2.6; vec2 i = floor(g), f = fract(g) - .5; float r = textureLod(uNoise, (i + .5) / 256., 0.).r;
      float t = fract(uLayK.w * .9 + r * 7.), d = length(f + (vec2(r, fract(r * 17.)) - .5) * .5);
      N = normalize(N + vec3(f, 0.) * sin((d - t * .5) * 40.) * smoothstep(.1, .0, abs(d - t * .5)) * (1. - t) * 2.4 * uLayK.z * lay.r * (1. - smoothstep(.05, .2, px)));
    }
    return;
  }
  // Nothing lies on a wall: it only gets wet.
  if (up < .1 && cityLeaf <= 0.) { albedo *= 1. - (.34 - .2 * metal) * lay.r * smoothstep(-.4, .4, up); return; }
  float drift = skyDrift(P.xy + P.z * .7, px), fine = px < .1 ? mix(skyGrit(P.xy * 7.1 + 4.), .5, smoothstep(.03, .1, px)) : .5;
  // What the ground knows: roads last, along curbs and walls first, and two tracks in every lane stay open.
  vec3 way = texture(uWay, (P.xy - uWayBox.xy) * uWayBox.zw).rgb; float lane = way.r * 1.275, foot = way.g, track = 0., hold = .66, hard = 0.;
  int kind = int(skyKind + .5);
  if (kind == 1 || kind == 9) {
    hard = 1.; hold = .14 + .42 * smoothstep(.28, .62, lane) + .2 * foot;
    float off = abs(lane + (drift - .5) * .07 - .16);
    // Finer than the pixels they are one gray lane.
    track = mix(1. - smoothstep(.035, .1, off), .42 * (1. - smoothstep(.2, .5, lane)), smoothstep(.03, .13, px));
  } else if (kind == 2 || kind == 4 || kind == 6) { hard = 1.; hold = .46 + .22 * smoothstep(1., .55, lane) + .26 * foot; }
  else if (kind >= 0) hold = .6 + .2 * foot;
  hold += (drift - .5) * .42;
  // Wet: darker, and it shines; and there are puddles where the ground is low.
  if (lay.r > .004) {
    float low = hard * smoothstep(.93, .99, up) * smoothstep(.1, .7, lay.r);
    // Along the gutter, and wherever they never got it level. From far off all of it shines a little.
    float pool = low * mix(smoothstep(.5, .74, drift + .16 * smoothstep(.25, .5, lane) * step(lane, 1.) + (fine - .5) * .06), .3, smoothstep(.12, .7, px));
    albedo *= 1. - (.34 - .2 * metal) * lay.r * smoothstep(-.4, .4, up);
    rough = mix(rough, min(rough, .3), lay.r * smoothstep(.1, .9, up) * (cityLeaf > 0. ? .35 : .8));
    albedo = mix(albedo, albedo * .5 + vec3(.004, .012, .01), pool); rough = mix(rough, .05, pool); metal *= 1. - pool * .6;
    if (pool > .01) {
      N = normalize(mix(N, vec3(0., 0., 1.), pool));
      if (uLayK.z > .01 && px < .12) {
        vec2 g = P.xy * 3.4; vec2 i = floor(g), f = fract(g) - .5; float r = textureLod(uNoise, (i + .5) / 256., 0.).r;
        float t = fract(uLayK.w * 1.1 + r * 7.), d = length(f + (vec2(r, fract(r * 17.)) - .5) * .5);
        N = normalize(N + vec3(f, 0.) * sin((d - t * .45) * 44.) * smoothstep(.09, .0, abs(d - t * .45)) * (1. - t) * 3. * uLayK.z * pool * (1. - smoothstep(.03, .12, px)));
      }
    }
  }
  // Sand: a coat of dust over all of it, and heaps where the wind drops it.
  if (lay.b > .004) {
    float s = skyCoat(lay.b, hold * .55 + .3 * foot + .08) * smoothstep(.1, .8, up) * .92 * (1. - .45 * track);
    // Combed by the wind, for whoever is near enough to see it.
    float near = 1. - smoothstep(.012, .05, px);
    if (near > 0.) {
      vec2 g = vec2(dot(P.xy, uGale.xy), dot(P.xy, vec2(-uGale.y, uGale.x)));
      float ripple = sin(g.x * 21. + skyGrit(g * vec2(.9, 1.7)) * 10.) * near * smoothstep(.5, .9, s) * smoothstep(.9, .98, up);
      N = normalize(N + vec3(uGale.xy * ripple * .1, 0.)); albedo *= 1. + .03 * ripple;
    }
    albedo = mix(albedo, vec3(.66, .47, .27) * (.92 + .16 * drift), s); rough = mix(rough, .95, s); metal *= 1. - s;
  }
  // Snow.
  if (lay.g > .004) {
    float s = skyCoat(lay.g, hold) * smoothstep(cityLeaf > 0. ? -.25 : .25, cityLeaf > 0. ? .7 : .85, up);
    s *= 1. - .82 * track * (1. - .3 * smoothstep(.85, 1., lay.g));
    // What a plow has been over.
    float bare = way.b * hard; s *= 1. - .8 * bare;
    vec3 fresh = vec3(.86, .90, .96) * (.94 + .08 * drift) * (kind == 1 || kind == 9 ? .9 : 1.);
    // It glitters when you are close and the sun is out.
    if (px < .02) fresh += smoothstep(.975, 1., skyHash(floor(P.xy * 70.) + floor(P.z * 40.))) * skySun * .5 * smoothstep(.02, .008, px) * s;
    // Trodden and driven on, it is water.
    float slush = max(track, bare * .7) * smoothstep(.1, .5, lay.g);
    albedo *= 1. - .3 * slush; rough = mix(rough, min(rough, .42), slush);
    albedo = mix(albedo, fresh, s); rough = mix(rough, .82, s); metal *= 1. - s; cityOcc = mix(cityOcc, max(cityOcc, .85), s);
    N = normalize(N + vec3(drift - .5, fine - .5, 0.) * .2 * s);
  }
  // What a hard wind picks up again runs along the ground in snakes.
  float blow = smoothstep(.4, .85, uGale.z) * smoothstep(.85, .97, up) * smoothstep(.4, .1, px);
  if (blow * max(lay.g, lay.b) > .02) {
    vec2 g = vec2(dot(P.xy, uGale.xy), dot(P.xy, vec2(-uGale.y, uGale.x)));
    float t = uLayK.w * 9.; g.y += (skyGrit(vec2(g.x * .3 - t * .12, g.y * .3)) - .5) * 2.4;
    float s = skyGrit(vec2(g.x * .42 - t * .42, g.y * 2.3)) * .62 + skyGrit(vec2(g.x * 1.1 - t * 1.3, g.y * 5.7)) * .38;
    s = smoothstep(.46, .9, s) * blow;
    albedo = mix(albedo, vec3(.84, .88, .94), s * smoothstep(.05, .4, lay.g) * .7);
    albedo = mix(albedo, vec3(.70, .52, .31), s * smoothstep(.05, .4, lay.b) * .6 * (1. - smoothstep(.05, .4, lay.g)));
    rough = mix(rough, .95, s);
  }
  // Chips: bright curls, each its own way. From further off a gray sheet with some shine.
  if (lay.a > .004) {
    float s = skyCoat(lay.a * .9, hold * .8) * smoothstep(.2, .8, up) * (1. - .6 * track), one = (1. - smoothstep(.005, .019, px)) * smoothstep(.86, .98, up) * (cityLeaf > 0. ? 0. : 1.);
    vec3 bit = vec3(.6, .63, .7), lie = vec3(0.); float on = s;
    if (one > 0.) for (float k = 0.; k < 2.; k++) {
      vec2 q = mat2(cos(k * 2.1), sin(k * 2.1), -sin(k * 2.1), cos(k * 2.1)) * P.xy * (15. + 6. * k) + k * 17.3, id = floor(q), f = fract(q) - .5;
      float a = skyHash(id + k * 7.), b = skyHash(id + 31.), c = skyHash(id + 77.), t = a * 6.2832;
      f = vec2(f.x * cos(t) + f.y * sin(t), f.y * cos(t) - f.x * sin(t)); f.y += (c - .5) * f.x * f.x * 2.4;
      float w = min(.12, px * 14.), hit = smoothstep(.2 + w, .2 - w, abs(f.y)) * smoothstep(.48, .42, abs(f.x)) * step(c, s * 1.15) * one;
      bit = mix(bit, (b > .84 ? vec3(.66, .5, .22) : b < .1 ? vec3(.3, .38, .66) : vec3(.66, .69, .75)) * (.6 + .6 * a), hit); lie = mix(lie, vec3(b - .5, c - .5, 0.) * 1.2, hit);
      on = max(on * (k < .5 ? mix(1., .62, one) : 1.), hit);
    }
    albedo = mix(albedo, bit, on); rough = mix(rough, .36, on); metal = mix(metal, .75, on);
    N = normalize(N + lie * on);
  }
}
/** A flash lights the side that looks at it. */
vec3 skyFlash(vec3 albedo, vec3 N, vec3 P){
  vec3 near_ = vec3(0.);
  // Each lights what is round it and nothing further off.
  for (int i = 0; i < uFlares; i++) {
    vec3 b = uFlare[i].xyz - P; float d = dot(b, b), r = uFlare[i].w * uFlare[i].w;
    if (d >= r) continue;
    float k = d / r, w = 1. - k * k;
    near_ += uFlareCol[i] * w * w / (1. + 14. * k) * (.12 + .88 * max(0., dot(N, b / sqrt(d + .01)) * .85 + .15));
  }
  near_ *= albedo;
  if (uBolt.w <= 0.) return near_;
  vec3 b = uBolt.xyz - P; float d = dot(b, b);
  return near_ + albedo * vec3(.75, .85, 1.2) * uBolt.w * (.4 + 1.1 * max(0., dot(N, b / sqrt(d)))) * (1800. / (1800. + d) + .3);
}
`

/** `cityLight` under these clouds. It brings `uNoise` along, so nobody else may declare it. */
export const covered = (light: string) =>
  light.replace(/\buSunCol\b/g, '(uSunCol * skySun)').replace('vec3 cityLight(', `${PARS}\nvec3 cityLight(`)
