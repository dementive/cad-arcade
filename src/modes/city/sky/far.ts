/**
 * The world far below the part: a sea, islands with coasts, forests and fields, and over them hundreds of small cumulus in streets and fields, all lost in haze
 * toward the horizon. Under a closed sky the sea goes and a deck of soft billows is all there is.
 * `farWorld(d)` is what one sees looking down in direction `d` from the camera: .rgb is its color, mixed into the sky by the dome.
 * Needs NOISE, DOME, FAR_FIRST, LAND, SEA, PUFFS and DECK in front of it, and `moonDir` and `night` of the dome.
 *
 * uFar: x height of the sea, y underside of the clouds, z how thick they are, w how much of this world is there at all.
 * uFarB: x how much of the sea is cloud, y haze length, zw where on the map the part hangs. uFarC: how closed the sky is.
 */
/** What the land, the sea and the clouds need of it. */
export const FAR_FIRST = /* glsl */ `
uniform vec4 uFar, uFarB;
uniform float uFarC;
uniform vec3 uFarTint, uFarShade, uSunCol, uAmbUp;
const mat2 FROT = mat2(.8, .6, -.6, .8);
const vec2 FWIND = vec2(.8, .6);
/** Fractal noise with the folds finer than a pixel taken out: fp is how big a pixel is in the units of p. Between 0 and 1. */
float fbmF(vec2 p, float fp, int oct){
  float s = 0., a = .5, t = 0.;
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    float f = 1. - smoothstep(.12, .5, fp);
    s += a * mix(.5, vn(p), f); t += a;
    p = FROT * p * 2.03 + 17.3; fp *= 2.03; a *= .5;
  }
  return s / t;
}
/** What the air does to a color on its way of length t: it dims, blue first, and the haze comes in, blue first too: near things are clear, farther ones blue, the farthest as pale as the horizon. */
vec3 air(vec3 c, float t, vec3 d, vec3 Hd, float thin){ return mix(Hd, c, exp(-t / (uFarB.y * thin) * mix(vec3(.72, .98, 1.5), vec3(1.), night) * (1. + 1.3 * smoothstep(.22, .02, -d.z)))); }
`

export const FAR = /* glsl */ `
/** What the light of the night leaves of a color. Lamps keep theirs. */
vec3 nightly(vec3 c){ float l = dot(c, vec3(.3, .6, .1)), own = smoothstep(.02, .09, l) * smoothstep(.05, .3, (c.r - c.b) / (l + .001)); return mix(c, l * vec3(.82, .93, 1.12), .6 * night * (1. - own)) * (1. - .45 * night * (1. - own)); }
vec4 farWorld(vec3 d, float ign){
  vec3 eye = cameraPosition;
  vec3 Hz = skyDome(vec3(normalize(d.xy + 1e-5), 0.));
  float down = -d.z;
  // Looking down through the haze it is a little bluer than the line of the horizon.
  vec3 Hd = hazeDome(d);
  if (eye.z < uFar.x + 100. || down < 1e-4) return vec4(Hz, 1.);
  float tg = (eye.z - uFar.x) / down;
  if (tg > 70000.) return vec4(Hz, 1.);
  float ang = max(length(dFdx(d)), length(dFdy(d))), Lh = uFarB.y;
  vec3 L = night > .5 ? moonDir : uDomeSun;
  float Lz = max(L.z, 0.);
  // How the clouds are lit and shaded: sunny side warm white, the other side a soft gray-blue.
  vec3 litC = mix(uFarTint, vec3(.95), night) * (uSunCol * .3 + uAmbUp * .8) * (1. - .5 * night);
  litC = mix(vec3(dot(litC, vec3(.3, .6, .1))) * mix(vec3(1.), vec3(1.1, .98, .84), uDomeLow), litC, .6 - .38 * uDomeLow);
  // The last sun is on their tops while the sea is already in the shade.
  litC += (uSkyGlow * .5 + vec3(1., .62, .38) * dot(uSkyLow, vec3(.3, .6, .1)) * .55) * uDomeLow;
  vec3 shdC = mix(uFarShade, vec3(.6), night) * uAmbUp * .6;
  shdC = mix(vec3(dot(shdC, vec3(.3, .6, .1))) * mix(vec3(1.), vec3(.94, .97, 1.14), uDomeLow), shdC, .7 - .35 * uDomeLow);
  vec3 deck = vec3(0.); float decked = 0.;
  if (uFarC > .01) deck = deckColor(eye, d, ang, L, ign, Hd, nightly(litC), nightly(shdC), decked);
  if (decked > .985) return vec4(deck, 1.);
  float tcl, down_ = max(down, .12);
  vec4 cl = puffs(eye, d, ang, L, ign, tcl, litC, shdC);
  vec3 col = vec3(0.);
  if (cl.a < .985) {
    vec2 at = eye.xy + d.xy * tg; float fp = ang * tg / down_, shadow = puffShadow(at, L, fp);
    vec3 E = uAmbUp * 1.05 + uSunCol * (Lz * shadow) * .24;
    // At night the light is the moon's and has no color to speak of.
    E = mix(E, vec3(dot(E, vec3(.3, .6, .1))), night * .4) * (1. + .5 * night);
    float tl = tg; vec4 land = landView(eye, d, tl, fp, L, shadow, E);
    if (land.a < .995) { vec2 P = at + uFarB.zw; col = seaColor(P, d, L, fp, max(-landH(P, fp), 0.), shadow, E); }
    col = air(nightly(mix(col, land.rgb, land.a)), mix(tg, tl, land.a), d, Hd, 1.8);
  }
  col = mix(col, air(nightly(cl.rgb), tcl, d, Hd, 1.3), cl.a);
  col = mix(col, deck, decked);
  return vec4(col, 1.);
}
`
