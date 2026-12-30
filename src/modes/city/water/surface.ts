import { DoubleSide, MeshStandardMaterial } from 'three'
import { SOIL_MAP } from '../biomes/soil'
import type { GroundUniforms } from '../ground/ground'
import type { Uniforms } from '../render/kit'
import { NOISE, relight, SKY_SEEN } from '../render/shade'
import { BED, RINK } from './floor'
import { MIRROR } from './mirror'
import { OFFING, type Shore } from './shore'
import { STIR } from './stir'
import { SHEETS, WAVES } from './waves'

/*
 * The surface of all water: what it lets through, what it mirrors, and the sun on it. Whoever draws water says how it lies (`Wet`), and `wetLight` says what color that is.
 */

/** The sky that water mirrors, clouds and all, from the picture the sky keeps of itself (`SKY_SEEN` in shade.ts). `d`: which way, `blur` 0 to 1. */
const SKY_IN_WATER = /* glsl */ `
${SKY_SEEN}
vec3 skyInWater(vec3 d, float blur){ return skySeen(d, blur); }
`

const WET = /* glsl */ `
${SKY_IN_WATER}
struct Wet {
  /** The flat part of its normal, and how steep the waves are that are too fine to see, squared. */
  vec2 lean; float rough;
  /** What it is made of: its color where there is no end to it, and how deep it is here. */
  vec3 own; float deep;
  /** What lies on the bottom. */
  vec3 bed; 
  /** White water on top, out of one, and how thick it lies. */
  float foam; float thick;
  /** What hangs in it and is not clear, and how much of the light it stops: ice, bubbles, cracks. */
  vec4 milk;
};
/** Light that has come so far through this water: red goes first, and what is not its own color. */
vec3 stops(vec3 own){ vec3 q = own / max(own.r, max(own.g, own.b)); return vec3(.7, .38, .36) - log(q * .94 + .04) * .95; }
vec3 wetLight(Wet w, vec3 P, vec3 V){
  float vz = max(V.z, .02);
  // From low down one only sees the sides of the waves that look this way.
  vec2 n = w.lean + normalize(V.xy + 1e-5) * min(w.rough * sqrt(1. - vz * vz) / vz, 1.3 * sqrt(w.rough));
  vec3 N = normalize(vec3(n, 1.));
  float nv = dot(N, V);
  if (nv < .04) { N = normalize(N + V * (.04 - nv)); nv = .04; }
  float s = sqrt(w.rough);
  float F = .02 + .98 * pow(1. - nv, 5. * exp(-2.69 * s)) / (1. + 22.7 * s * sqrt(s));
  vec2 block = texture(uGlow, clamp((P + vec3(0., 0., 1.1) - uGlowMin) / uGlowSize, 0., 1.)).rg;
  float open = (.35 + .65 * block.g) * cityOcc, shade = sunShade(P, vec3(0., 0., 1.)) * skySun;
  vec3 sun = uSunCol * shade, up = max(uSunDir.z, 0.) * sun;
  vec3 amb = (uAmbUp + uSkyGlow * .1) * open + uLampCol * block.r * 1.6;
  // What comes up from below.
  vec3 body = w.own * (up * .8 + amb) * .62;
  float down = sqrt(1. - (1. - vz * vz) * .5653);
  vec3 stop = stops(w.own), go = exp(-w.deep / down * stop), come = exp(-w.deep * stop);
  vec3 c = body * (1. - go * come) + w.bed * go * (up + amb * mix(vec3(1.), come, .8));
  c = mix(c, w.milk.rgb * (up * .85 + amb), w.milk.a);
  // What it mirrors.
  vec3 R = reflect(-V, N); R.z = max(abs(R.z), .015); R = normalize(R);
  vec3 sky = mix(uAmbSide * .55, skyInWater(R, clamp(s * 1.6, .02, 1.)), smoothstep(.1, .75, open));
  // Straight down there is next to nothing to be seen in it.
  vec4 m = F > .026 ? mirrorAt(P, R, s + .004, F) : vec4(0.); m.a *= smoothstep(.026, .036, F);
  c = mix(c, mix(sky, m.rgb, m.a), F);
  // The sun, in every wave that leans the right way for it.
  vec3 H = normalize(V + uSunDir); vec2 h = H.xy / max(H.z, .05) - n; float v = w.rough + .00035;
  float glint = exp(-dot(h, h) * .5 / v) / (6.283 * v) * (.02 + .98 * pow(1. - max(dot(V, H), 0.), 5.)) / (4. * pow(max(H.z, .05), 4.) * max(nv, .12));
  c += sun * min(glint * 1.4, 9.);
  // And whatever burns above it, drawn out towards you by the waves.
  for (int i = 0; i < uFlares; i++) {
    vec3 b = uFlare[i].xyz - P; float far_ = length(b), near_ = 1. - smoothstep(1., 3., far_ / uFlare[i].w); if (near_ <= 0.) continue;
    vec3 G = normalize(V + b / far_); vec2 g = G.xy / max(G.z, .05) - n; float q = v + .002;
    float k = exp(-dot(g, g) * .5 / q) / (6.283 * q) * (.02 + .98 * pow(1. - max(dot(V, G), 0.), 5.)) / (4. * pow(max(G.z, .05), 4.) * max(nv, .12));
    c += uFlareCol[i] * near_ * min(k * .7, 6.);
  }
  // Foam is as white as snow, and a little see-through.
  vec3 white = mix(vec3(.5, .62, .66), vec3(.8, .84, .85), w.thick) * (up * .92 + amb);
  return mix(c, white, w.foam);
}
`

/** `froth(p, much)`: foam that lies on the water at `p`, for how much of it there is, 0 to 1. */
const FROTH = /* glsl */ `
float frothy = .5;
float froth(vec2 p, float much, float px){ vec3 t = texture(uFloor, vec3(p * .62, 1.)).rgb; float a = t.r, k = .16 + .5 * smoothstep(.01, .1, px); frothy = clamp(t.g * .55 + t.b * 1.1 - .2 + (a - 1. + much) * .6, 0., 1.); return smoothstep(1. - much - k * .5, 1. - much + k, a) * min(1., much * 3.); }
`

/** `rainAt(p, px)`: rings where the drops go in, as a slope. Every drop finds a place of its own. */
const RAIN = /* glsl */ `
vec2 rainAt(vec2 p, float px){
  if (uLayK.z < .01 || px > .18) return vec2(0.);
  float much = uLayK.z * texture(uLay, (p - uLayBox.xy) * uLayBox.zw).r; if (much < .02) return vec2(0.);
  vec2 sum = vec2(0.);
  for (float k = 0.; k < 3.; k++) {
    vec2 g = (k > .5 ? wR * p : p) * (2.9 + k * 1.3) + k * 17., i = floor(g), f = g - i - .5;
    float h = h21(i + k * 31.), t = uTime * (.9 + .4 * h) + h * 9., age = fract(t); i += floor(t) * 7.;
    if (h21(i + 3.) > much * 1.3) continue;
    vec2 v = f - (vec2(h21(i + .3), h21(i + 7.7)) - .5) * .4; float d = length(v), r = age * .4;
    sum += v / max(d, .02) * sin((d - r) * 60.) * smoothstep(.1, 0., abs(d - r)) * (1. - age) * (1. - age);
  }
  return sum * .8 * (1. - smoothstep(.06, .18, px));
}
`

/** `iceOver(w, p, V, ice, wide, off, px)`: puts the ice on it. `ice` is `aIce`, `wide` and `off` how far the bank is. Says how much of it is ice there. */
export const ICE = /* glsl */ `
float iceOver(inout Wet w, vec2 p, vec3 V, vec4 ice, float wide, float off, float px){
  float rag = vn(p * 1.7 + ice.w) * .6 + vn(p * 6.3 + 9.) * .4;
  // It grows from the bank: how thick it is here, out of one.
  float thick = clamp(ice.x * 1.62 - wide / max(ice.z, .6) * .56 + (rag - .5) * .2 * (1. - ice.x), 0., 1.), over = smoothstep(.015, .05 + px * .2, thick), rim = 0.;
  if (over < .01) return 0.;
  float k = ${1 / RINK};
  if (ice.y > .01) {
    // Floes, each with its own mind.
    vec2 q = p * .62 + vec2(sin(uTime * .031 + ice.w), cos(uTime * .026)) * .22 + (vec2(vn(p * 1.3), vn(p * 1.3 + 40.)) - .5) * .2, id = floor(q), at = fract(q);
    float one = 9., two = 9., luck = 0.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = vec2(float(i), float(j)); float h = h21(id + c), g = h21(id + c + 17.);
      vec2 d = c + vec2(h, g) * .8 + .1 + vec2(sin(uTime * .2 + h * 40.), cos(uTime * .17 + g * 40.)) * .05 * ice.y - at; float e = length(d);
      if (e < one) { two = one; one = e; luck = h; } else two = min(two, e);
    }
    float gap = two - one, lead = ice.y * (.02 + .62 * (1. - ice.x) * (.6 + .8 * luck)) - .05 * (1. - ice.y) + 1.2 * smoothstep(.14, -.14, .35 + ice.x * .9 - luck * ice.y);
    over *= smoothstep(lead, lead + .025 + px * .5, gap);
    rim = smoothstep(lead + .13, lead + .02, gap) * ice.y; thick = mix(thick, 1., ice.y * .5);
  }
  if (over < .01) return 0.;
  // What one sees in it lies at several depths: that is what makes it glass.
  vec3 T = refract(-V, vec3(0., 0., 1.), .76); vec2 slant = T.xy / -T.z;
  float deep = 0., near = 1. - smoothstep(.03, .14, px);
  vec4 top = texture(uFloor, vec3(p * k, 2.)), far = texture(uFloor, vec3(wR * p * k * .37 + .2, 2.));
  float crack = max(smoothstep(.06, .8, top.r), smoothstep(.45, 1.1, far.r) * .7) * smoothstep(.25, .7, thick);
  if (near > 0.) {
    // One sheet that goes down, not one line under the other: every pixel looks a little higher or lower than the next, and the deeper the softer.
    float at = cityDoor(gl_FragCoord.xy);
    for (float i = 0.; i < 6.; i++) { float s = (i + at) * .6; deep = max(deep, texture(uFloor, vec3((p + slant * s * .018 * thick) * k, 2.), s * .7).r * (1. - s * .26)); }
    float bub = texture(uFloor, vec3((p + slant * .06) * k * 1.6 + .5, 2.)).g * .8 + texture(uFloor, vec3((p + slant * .15) * k * 1.2, 2.)).g * .45;
    deep = max(deep * .8 * smoothstep(.3, .8, thick), bub * .75 * smoothstep(.2, .6, thick)) * near;
  }
  float skate = max(top.a, texture(uFloor, vec3(wQ * p * k * .8, 2.)).a) * smoothstep(.75, .95, ice.x) * (1. - smoothstep(.02, .09, px)) * smoothstep(.2, 1., wide);
  // Feathers of frost while it is thin; a milky breath in it later.
  float feather = thick > .75 ? 0. : (smoothstep(.1, .7, texture(uFloor, vec3(p * k * 3.7, 2.)).r) * .8 + smoothstep(.06, .0, thick) * .5) * smoothstep(.75, .3, thick) * near;
  float haze = .02 + .15 * thick * (.3 + 1.1 * rag);
  float stop = clamp(max(max(crack * .85, deep), max(haze, max(feather * .5, skate * .42))), 0., 1.);
  w.milk = vec4(mix(vec3(.30, .47, .53), vec3(.80, .89, .92), clamp(max(crack, deep) + skate + feather * .6, 0., 1.)), stop * over);
  // Snow that blew over it lies in drifts, most by the bank. What fell just now lies everywhere.
  vec4 lay = texture(uLay, (p - uLayBox.xy) * uLayBox.zw); float home = soilAt(p, 1.).a * step(.5, soilAt(p, 1.).a);
  float much = max(home * .36, lay.g * step(.5, uLayK.x) * .8) * smoothstep(.25, .8, thick) + .3 * smoothstep(1.3, .0, off) * max(home, lay.g) * smoothstep(.2, .6, thick) + rim * .5;
  float drift = texture(uFloor, vec3(vec2(dot(p, uGale.xy) * .55, dot(p, vec2(-uGale.y, uGale.x))) * k * .8, 2.)).b * .6 + far.b * .4;
  float white = clamp(max(smoothstep(1. - much, 1.12 - much * .7, drift + .12 * vn(p * 9.) * near) * .96, rim * .55), 0., 1.) * over;
  // Under it there is little light: black ice.
  w.deep = mix(w.deep, w.deep * 1.5 + .12, over * thick); w.bed *= 1. - .45 * over * thick; w.own *= 1. - .4 * over * thick;
  w.lean = mix(w.lean, (vec2(vn(p * 1.1), vn(p * 1.1 + 20.)) - .5) * .02 + (vec2(top.b, far.b) - .5) * .012, over);
  w.rough = mix(w.rough, .0009 + .004 * stop, over); w.foam = max(w.foam * (1. - over), white); frothy = mix(frothy, .8 + .4 * (drift - .5), white);
  return over;
}
`

/** Put `wetLight` where the light of everything solid would go. `wet` is code that sets \`Wet w\` from \`vL\`, \`V\` and \`P\`. */
export const asWater = (s: { fragmentShader: string }, body: string, main: string) => {
  const all = 'cityLight(diffuseColor.rgb, roughnessFactor, metalnessFactor, cN, cV, vWP)'
  if (!s.fragmentShader.includes(all)) {
    throw new Error('The light of the city has changed: water does not know how to put its own in')
  }
  // Sixteen pictures are all a material may look at. No road lies on water, and what moves on it one sees mirrored, not as a shadow: it does without those two.
  const live = / {2}if \(uShadeK\[4\]\.w > \.5 && s > \.004\) .*\n/
  if (!live.test(s.fragmentShader)) {
    throw new Error('The shadows of the city have changed: water looks at one picture too many')
  }
  s.fragmentShader = s.fragmentShader
    .replace(live, '')
    .replace('texture(uWay, (P.xy - uWayBox.xy) * uWayBox.zw).rgb', 'vec3(1., 0., 0.)')
    .replace(all, 'waterLook(vWP, cV)')
    .replace(
      'void main() {',
      `${WAVES}\n${STIR}\n${MIRROR}\n${WET}\n${FROTH}\n${body}\nvec3 waterLook(vec3 P, vec3 V){\n${main}\n}\nvoid main() {`,
    )
}

/** Canals, lakes and floods. */
export const waterMaterial = (
  u: Uniforms,
  sea: object,
  glow: GroundUniforms,
  color: string,
  opacity = 0.9,
  shore?: Shore,
) => {
  const m = new MeshStandardMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vL;${shore ? ' attribute vec4 aIce; varying vec4 vIce;' : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvL = transformed;${shore ? ' vIce = aIce;' : ''}`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying vec3 vL; uniform float uNight, uTime, uPixel; uniform lowp sampler2DArray uFloor;\n${shore ? 'uniform sampler2D uShore; uniform vec4 uShoreBox; varying vec4 vIce;' : ''}\n${NOISE}\n${SOIL_MAP}\nvoid main() {`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .1; cityDeep = .5;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <normal_fragment_maps>', 'normal = (viewMatrix * vec4(0., 0., 1., 0.)).xyz;')
    relight(s, { ...u, ...glow, ...shore, ...sea }, 'vec4(transformed, 1.)', { most: 7 })
    asWater(
      s,
      RAIN + (shore ? ICE : ''),
      `
      Wet w; w.milk = vec4(0.); vec2 p = vL.xy;
      float far = length(cameraPosition - P) * uPixel, px = far / sqrt(max(V.z, .06));
      ${
        shore
          ? `
      vec4 bank = texture(uShore, (p - uShoreBox.xy) / uShoreBox.zw);
      float off = bank.r * 5.1 - 1., wall = bank.g, wide = max(off, bank.b * ${OFFING}.);
      w.own = soilAt(p, 6.).rgb; vec4 rim = soilAt(p, 5.);`
          : `
      float off = 4., wall = 1., wide = 9.; w.own = diffuse;`
      }
      // It is calmer by the bank, and the wind comes in gusts: dark patches that wander over the water.
      float gust = vn(p * .13 - uGale.xy * uGale.w * .11) * .6 + vn(p * .37 - uGale.xy * uGale.w * .17 + 9.) * .4;
      float lively = mix(.45, 1., smoothstep(-.2, 3.2, wide)) * mix(.42, 1.35, smoothstep(.25, .75, gust));
      float lost = 0.; vec3 stir = vec3(0.); w.lean = vec2(0.); w.rough = 0.; w.foam = 0.;
      // Under a lid of ice nothing moves.
      ${shore ? 'if (vIce.x < .97 || vIce.y > .01) ' : ''}{ w.lean = waveAt(p, px, lost) * lively; w.rough = lost * lively * lively; stir = stirAt(p); w.lean += stir.xy + rainAt(p, px); }
      ${
        shore
          ? `
      // The bottom: down a beach at once a little, then more and more; along a wall it is deep.
      float lap = off + (vn(p * 2.3) - .5) * .1;
      w.deep = mix(.02 + max(lap, 0.) * .3 + .16 * smoothstep(.7, 2.6, lap) * max(lap, 0.), .75 + .5 * smoothstep(0., 2.5, off), wall);
      w.bed = vec3(0.);
      if (w.deep < 1.6) {
        // One looks at it slantwise, and through waves.
        vec3 T = refract(-V, normalize(vec3(w.lean * 1.2, 1.)), .75);
        vec2 b = p + T.xy / -T.z * w.deep;
        float at = mix(texture(uShore, (b - uShoreBox.xy) / uShoreBox.zw).r * 5.1 - 1., off, .4), close = 1. - smoothstep(.02, .09, px);
        vec4 lie = texture(uFloor, vec3(b / ${BED}, 0.));
        vec3 sand = rim.rgb * mix(1., .62, smoothstep(-.05, .3, at)) * (.72 + .5 * vn(b * 1.3));
        vec3 bed = mix(sand, mix(vec3(dot(sand, vec3(.33))), sand, .45) * .8, lie.g) * lie.r * 1.65;
        // Weed, further out.
        float weed = smoothstep(.5, .72, vn(b * .9 + 40.) * .6 + vn(b * 3.1) * .4) * smoothstep(.4, 1.4, at);
        bed = mix(bed, vec3(.028, .05, .014), weed * .85);
        vec3 L = refract(-uSunDir, vec3(0., 0., 1.), .75);
        bed *= 1. + dot(lie.ba - .5, -L.xy / max(-L.z, .3)) * 1.5;
        // The net of light, sharpest a little way down.
        vec2 g = b - L.xy / -L.z * w.deep;
        float net = min(texture(uFloor, vec3(g / ${SHEETS[1].wide}, 3.)).r, texture(uFloor, vec3(wR * g / ${(SHEETS[1].wide * 1.37).toFixed(3)} + .3, 3.)).r) * 5.;
        bed *= mix(1., .55 + .75 * net, smoothstep(.0, .16, w.deep) * smoothstep(.1, .4, uSunDir.z) * skySun * (1. - .5 * smoothstep(.4, 1.2, w.deep)));
        w.bed = mix(bed, w.own * .3, wall * .8) * smoothstep(1.6, .7, w.deep);
      }
      w.own *= mix(vec3(1.), vec3(.42, .56, .74), smoothstep(.5, 2.4, w.deep));
      // It laps at the bank: a tongue comes and goes, and leaves a thin line of foam. The wind heaps it up on the side it blows to.
      if (off < 1.4) {
        vec2 e = vec2(.35, 0.); vec2 out_ = vec2(texture(uShore, (p + e.xy - uShoreBox.xy) / uShoreBox.zw).r, texture(uShore, (p + e.yx - uShoreBox.xy) / uShoreBox.zw).r) - bank.r;
        float lee = max(0., -dot(normalize(out_ + 1e-5), uGale.xy)) * smoothstep(.12, .7, uGale.z);
        float when = vn(p * .7 + 3.) * 6.28, tongue = .055 + (.035 + .06 * lee) * sin(uTime * .8 + when);
        float line = smoothstep(tongue + .07 + px, tongue, lap) * smoothstep(-.12, tongue, lap), second = smoothstep(.11 + px, .0, abs(lap - .3 - .1 * sin(uTime * .43 + when))) * .4;
        float much = (max(line * .75, second * smoothstep(.45, .7, vn(p * 1.9 - uTime * .07))) * (.45 + .7 * lee) + lee * .5 * smoothstep(1.3, .0, off)) * rim.a * mix(1., .45, wall);
        w.foam = froth(p + uGale.xy * sin(uTime * .8 + when) * .03, min(much, .85), px) * .9 * (1. - .6 * smoothstep(.04, .2, px));
      }
      // White horses in a gale, out where it is open: each is torn off its crest and left behind.
      if (uGale.z > .4) {
        vec2 blown = vec2(dot(p, uGale.xy) * 2.6 - uGale.w * .8, dot(p, vec2(-uGale.y, uGale.x)) * .8);
        float crest = smoothstep(.66, .86, vn(blown) * .6 + vn(blown * vec2(.37, .6) + 7.) * .4) * smoothstep(.4, .85, uGale.z) * smoothstep(.3, 2., wide);
        w.foam = max(w.foam, froth(p * vec2(1.) - uGale.xy * uGale.w * .05, crest * .8, px) * .8);
      }`
          : 'w.deep = 3.; w.bed = vec3(0.);'
      }
      if (stir.z > .01) w.foam = max(w.foam, froth(p, min(stir.z, 1.), px) * min(1., .3 + stir.z));
      ${shore ? 'if (vIce.x > .003) iceOver(w, p, V, vIce, wide, off, px);' : ''}
      w.thick = frothy;
      return wetLight(w, P, V);`,
    )
  }
  m.customProgramCacheKey = () => `water-${String(shore !== undefined)}`
  return m
}
