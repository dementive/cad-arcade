/*
 * One light for everything in the city: a sun with shadows of its own (see shadows.ts), a sky that lights and reflects, lamplight and open sky from a block of numbers round the part.
 * Every material goes through `relight`, so nothing is ever lit differently from its neighbours.
 */
import {
  Color,
  Data3DTexture,
  DataTexture,
  DataUtils,
  type DepthTexture,
  HalfFloatType,
  Matrix4,
  RepeatWrapping,
  Vector4,
  LinearFilter,
  NearestFilter,
  RedFormat,
  RGFormat,
  type Texture,
  UnsignedByteType,
  Vector3,
} from 'three'
import { grainMap } from '../biomes/grain'
import { covered, coverUniforms } from '../sky/cover'
const dummy3 = () => {
  const t = new Data3DTexture(new Uint8Array([0, 255]), 1, 1, 1)
  t.format = RGFormat
  t.type = UnsignedByteType
  t.minFilter = t.magFilter = LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** How many are home, one byte per building. See `Homes` in kit.ts. */
export const HOMES = 256
const homeMap = () => {
  const t = new DataTexture(new Uint8Array(HOMES * HOMES), HOMES, HOMES, RedFormat, UnsignedByteType)
  t.minFilter = t.magFilter = NearestFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** Chance, 256 by 256 of it, for `vn` and `vn3` below: looking it up is many times cheaper than working it out. The second number is the first from a little further on. */
const noiseMap = () => {
  const n = 256
  let s = 7
  const v = Float32Array.from({ length: n * n }, () => (s = (s * 16807) % 2147483647) / 2147483647)
  const data = new Uint16Array(n * n * 2)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      for (let k = 0; k < 2; k++) {
        data[(x + n * y) * 2 + k] = DataUtils.toHalfFloat(v[((x + 37 * k) % n) + n * ((y + 17 * k) % n)]!)
      }
    }
  }
  const t = new DataTexture(
    data,
    n,
    n,
    RGFormat,
    HalfFloatType,
    undefined,
    RepeatWrapping,
    RepeatWrapping,
    LinearFilter,
    LinearFilter,
  )
  t.needsUpdate = true
  return t
}

export const lightUniforms = () => ({
  uNoise: { value: noiseMap() },
  /** The grain of the ground: see biomes/grain.ts. */
  uGrain: { value: grainMap() },
  uSunDir: { value: new Vector3(0, 0, 1) },
  uSunCol: { value: new Color(2, 2, 2) },
  uSkyTop: { value: new Color(0.2, 0.4, 0.9) },
  uSkyLow: { value: new Color(0.6, 0.8, 1) },
  /** Glow round the sun. */
  uSkyGlow: { value: new Color(0, 0, 0) },
  /** Where the sun itself is, also when it is the moon that shines, and how low it stands in the evening. See sky/dome.ts. */
  uDomeSun: { value: new Vector3(0, 0, 1) },
  uDomeLow: { value: 0 },
  /** The color of the clear sky, worked out by sky/atmosphere.ts: a table by height and angle from the sun, and how much of the sky it is. */
  uAtmo: { value: Array.from({ length: 60 }, () => new Vector3()) },
  uAtmoK: { value: 0 },
  /** The whole sky with its clouds, small: ask it through `skySeen`. */
  uSkyPic: { value: null as Texture | null },
  uAmbUp: { value: new Color(0.6, 0.7, 0.9) },
  uAmbSide: { value: new Color(0.4, 0.45, 0.55) },
  uAmbDown: { value: new Color(0.3, 0.28, 0.25) },
  uLampCol: { value: new Color(1, 0.72, 0.42) },
  /** 0 in the streets, 1 when the whole part is in view. */
  uWhole: { value: 0 },
  uNearA: { value: null as DepthTexture | null },
  uNearB: { value: null as DepthTexture | null },
  uWideA: { value: null as DepthTexture | null },
  uWideB: { value: null as DepthTexture | null },
  uLive: { value: null as DepthTexture | null },
  uShadeM: { value: Array.from({ length: 5 }, () => new Matrix4()) },
  uShadeK: { value: Array.from({ length: 5 }, () => new Vector4()) },
  /** Two maps that take turns differ a lot: look at both everywhere. */
  uShadeBoth: { value: 1 },
  uGlow: { value: dummy3() },
  uGlowMin: { value: new Vector3(0, 0, 0) },
  uGlowSize: { value: new Vector3(1, 1, 1) },
  uEye: { value: new Vector3() },
  /** Which picture this is, for `cityDoor`: when pictures are mixed over time each of them may take other pixels. Left at 0, the pattern stands still. */
  uTurn: { value: 0 },
  uHome: { value: homeMap() },
  ...coverUniforms(),
})

export const NOISE = /* glsl */ `
uniform highp sampler2D uNoise;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  vec2 q = textureLod(uNoise, (i.xy + vec2(37., 17.) * i.z + f.xy + .5) / 256., 0.).rg; return mix(q.x, q.y, f.z); }
`

/** The same sky the dome draws, blurred by roughness: for ambient light and reflections. */
const SKY = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyLow, uSkyGlow, uAmbUp, uAmbSide, uAmbDown, uLampCol;
vec3 skyAt(vec3 d, float blur){
  float w = .06 + blur * .5;
  vec3 c = mix(uSkyLow, mix(uSkyTop, uSkyLow, blur * .55), smoothstep(-w * .5, .5 + w, d.z));
  float s = max(dot(d, uSunDir), 0.);
  c += uSkyGlow * pow(s, mix(18., 3., blur)) * mix(1., .4, blur);
  return mix(uAmbDown * .8, c, smoothstep(-w - .12, w + .02, d.z));
}
`

/**
 * What one sees of the sky in a direction, clouds included, as it is right now: `d` is a unit vector in the world, `blur` runs from 0 (as sharp
 * as it gets, about a degree) to 1 (all of it mixed). For water, glass and anything else that mirrors. It costs one look at a picture.
 * Put it in the fragment shader and hand over `uSkyPic` from the city's uniforms.
 */
export const SKY_SEEN = /* glsl */ `
uniform highp sampler2D uSkyPic;
vec3 skySeen(vec3 d, float blur){ return textureLod(uSkyPic, vec2(atan(d.y, d.x) * .15915494 + .5, asin(clamp(d.z, -1., 1.)) * .31830989 + .5), blur * 7.).rgb; }
`

/**
 * A screen door: a number from 0 to 1 for every pixel, spread evenly over any few of them. Whatever fades out is drawn where it is above its share, and whatever takes its place where it is
 * below, so the two fill each other's holes and nothing has to be see-through.
 */
const DOOR = /* glsl */ `
uniform float uTurn;
float cityDoor(vec2 p){ return fract(52.9829189 * fract(dot(p + 5.588238 * uTurn, vec2(.06711056, .00583715)))) * .998 + .001; }
`

const LIGHT = /* glsl */ `
varying vec3 vWP;
${DOOR}
uniform highp sampler3D uGlow; uniform vec3 uGlowMin, uGlowSize;
#ifdef BARE
uniform float uNight;
float vn(vec2 p);
/** Which way the tool marks run, and how much of what is opposite is sky. */
vec3 cityTan = vec3(1., 0., 0.);
float cityFree = 1.;
/** What milled metal mirrors: the sky above, the clouds below, or the pocket it is in. */
vec3 bareSky(vec3 d, vec3 P, float open){
  vec3 high = mix(uAmbSide * .75, skyAt(d, .3), max(open, smoothstep(.5, .95, cityFree)));
  if (d.z > .24) return high;
  vec3 low = mix(uSkyLow, mix(uSkyLow, uSkyTop, .75), smoothstep(.0, -.7, d.z));
  vec2 q = d.xy / (abs(d.z) + .35) * 1.9 + vec2(P.x + P.y * .4, P.z * .8 + P.y * .5) * .035;
  float puff = cityFree > .45 ? vn(q) * .65 + vn(q * 2.3 + 5.) * .35 : 0.;
  low = mix(low * .72, uAmbUp * 1.12 + uSkyGlow * .3, smoothstep(.3, .8, puff) * .6);
  low = mix(uAmbDown * .55 + uAmbSide * .2, low, smoothstep(.45, .95, cityFree));
  return mix(low, high, smoothstep(-.3, .24, d.z));
}
#endif
float cityF0 = .04;
float cityOcc = 1.;
float cityLeaf = 0.;
/** Water: light gets in from the side, so what lies in the shade is not much darker. */
float cityDeep = 0.;
float cityLamp = 0.;
uniform highp sampler2DShadow uNearA, uNearB, uWideA, uWideB, uLive;
uniform mat4 uShadeM[5]; uniform vec4 uShadeK[5]; uniform float uShadeBoth;
float shadeTaps(sampler2DShadow m, vec3 c, float t){
  // Two that agree are enough: only an edge needs more.
  float a = texture(m, c + vec3(.9, .4, 0.) * t) + texture(m, c - vec3(.9, .4, 0.) * t);
  if (a < .002 || a > 1.998) return a * .5;
  // A tent of nine: where the sun only grazes a wall, an edge is drawn out so long that every step of the map would show.
  vec2 e = vec2(t, 0.);
  return .25 * texture(m, c) + .125 * (texture(m, c + e.xyy) + texture(m, c - e.xyy) + texture(m, c + e.yxy) + texture(m, c - e.yxy))
    + .0625 * (texture(m, c + e.xxy) + texture(m, c - e.xxy) + texture(m, c + vec3(t, -t, 0.)) + texture(m, c + vec3(-t, t, 0.)));
}
vec3 shadeAt(int i, vec3 P, vec3 N){ vec3 c = (uShadeM[i] * vec4(P + N * uShadeK[i].x, 1.)).xyz; c.z -= uShadeK[i].y; return c; }
float shadeEdge(vec3 c){ vec3 e = abs(c * 2. - 1.); return 1. - smoothstep(.9, .985, max(e.x, e.y)); }
/** Two sharp maps that take turns, two for the whole part, and one of all that moves. See shadows.ts. */
float sunShade(vec3 P, vec3 N){
  if (!receiveShadow) return 1.;
  // The flatter the light falls, the longer an edge is drawn out, and the more it takes to smooth it.
  float s = 0., rest = 1., far = 1. + 1.7 * smoothstep(.5, .1, dot(N, uSunDir));
  N *= far;
  vec4 k = vec4(uShadeK[0].w, uShadeK[1].w, uShadeK[2].w, uShadeK[3].w);
  // One map fades into the next, and the two differ by less than a pixel: each pixel takes one of them, more and more of them the new one.
  if (uShadeBoth < .5) {
    float n = cityDoor(gl_FragCoord.xy);
    vec2 t = k.xz + k.yw, first = step(n * t, k.xz) * step(.0001, k.xz);
    k = vec4(t.x * first.x, t.x * (1. - first.x), t.y * first.y, t.y * (1. - first.y));
  }
  if (k.x > .004) { vec3 c = shadeAt(0, P, N); float w = k.x * shadeEdge(c); if (w > 0.) { rest -= w; s += w * shadeTaps(uNearA, c, uShadeK[0].z * far); } }
  if (k.y > .004) { vec3 c = shadeAt(1, P, N); float w = k.y * shadeEdge(c); if (w > 0.) { rest -= w; s += w * shadeTaps(uNearB, c, uShadeK[1].z * far); } }
  if (rest > .004) {
    float a = 0.;
    if (k.z > .004) a += k.z * shadeTaps(uWideA, shadeAt(2, P, N), uShadeK[2].z * far);
    if (k.w > .004) a += k.w * shadeTaps(uWideB, shadeAt(3, P, N), uShadeK[3].z * far);
    s += rest * a;
  }
  if (uShadeK[4].w > .5 && s > .004) { vec3 c = shadeAt(4, P, N); float w = shadeEdge(c); if (w > 0.) s *= mix(1., uShadeK[4].z > 0. ? shadeTaps(uLive, c, uShadeK[4].z * far) : texture(uLive, c), w); }
  return s;
}
vec3 cityLight(vec3 albedo, float rough, float metal, vec3 N, vec3 V, vec3 P){
  vec2 block = texture(uGlow, clamp((P + N * 1.1 - uGlowMin) / uGlowSize, 0., 1.)).rg;
  float open = (.4 + .6 * block.g) * cityOcc;
  float nl = dot(N, uSunDir);
  // Where the sun only grazes a crown, its own shadow would come out in stripes: look from a little nearer the sun.
  float shade = nl > -.35 * cityLeaf ? sunShade(P + uSunDir * cityLeaf * (.26 - .19 * smoothstep(.2, .95, nl)), N) : 0.;
  float wrap = cityLeaf > 0. ? clamp((nl + .35) / 1.35, 0., 1.) : max(nl, 0.);
  vec3 F0 = mix(vec3(cityF0), albedo, metal);
  vec3 dif = albedo * (1. - metal);
  float nv = max(dot(N, V), .02);
  // Sun.
  vec3 c = dif * uSunCol * wrap * mix(shade, 1., cityDeep);
  if (cityLeaf > 0.) c += dif * vec3(1.1, 1.15, .4) * uSunCol * shade * pow(max(dot(-V, uSunDir), 0.), 3.) * .35 * cityLeaf;
  vec3 H = normalize(V + uSunDir);
  #ifndef BARE
  // Grass, leaves, plaster: what they mirror is a breath of the sky, too little to work out.
  bool dull = rough > .72 && metal < .1;
  if (!dull) {
  #endif
  float a = max(rough * rough, .012), a2 = a * a;
  float nh = max(dot(N, H), 0.), q = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (3.1416 * q * q);
  float vis = .25 / mix(max(nl, .05) * nv, 1., a);
  vec3 F = F0 + (1. - F0) * pow(1. - max(dot(V, H), 0.), 5.);
  c += F * min(D * vis * max(nl, 0.), 14.) * uSunCol * shade * .8;
  #ifndef BARE
  }
  #endif
  // Sky from above, streets from below, and the glow of a low sun from its side.
  float up = N.z;
  vec3 amb = up > 0. ? mix(uAmbSide, uAmbUp, up) : mix(uAmbSide, uAmbDown, -up);
  amb += uSkyGlow * .22 * max(dot(N, normalize(uSunDir * vec3(1., 1., .3))), 0.);
  // In a pocket the sunny walls opposite throw light back: they are aluminium.
  amb += uSunCol * mix(.16, .34, smoothstep(.4, .12, block.g)) * smoothstep(.75, .3, block.g);
  c += dif * amb * open;
  // Reflections.
  #ifndef BARE
  if (dull) {
    float high = 2. * dot(N, V) * up - V.z;
    vec3 sky = mix(uAmbDown * .8, mix(uSkyLow, uSkyTop, .3), smoothstep(-.6, .5, high));
    c += cityF0 * .54 * mix(mix(uAmbSide, uAmbUp, max(high, 0.)) * (.25 + .5 * open), sky, open * open) * (cityLeaf > 0. ? .3 : 1.);
  } else {
  #endif
  vec3 R = reflect(-V, N);
  vec4 k = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a004 = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + k.zw;
  #ifdef BARE
  // Brushed one way, so it smears what it mirrors across the marks.
  vec3 across = cross(N, cityTan);
  vec3 ra = reflect(-V, normalize(N + across * .16)), rb = reflect(-V, normalize(N - across * .16));
  c += (F0 * ab.x + ab.y) * (bareSky(ra, P, open) + bareSky(rb, P, open)) * .5 * (.55 + .45 * open) * (1. + .55 * uNight);
  #else
  c += (F0 * ab.x + ab.y) * mix(mix(uAmbSide, uAmbUp, max(R.z, 0.)) * (.25 + .5 * open), skyAt(R, rough), open * open) * (cityLeaf > 0. ? .3 : 1.);
  }
  #endif
  // Street lamps shine down and a little everywhere.
  cityLamp = block.r * 2.2;
  float lamp = cityLamp * (.62 + .38 * up);
  #ifdef BARE
  // Milled metal is not a mirror: it scatters sun, moon and the glow of the streets below it across its marks.
  c += metal * albedo * .2 * uSunCol * wrap * shade;
  // The streak of light a turned or brushed face carries round with it.
  float th = dot(H, cityTan);
  c += metal * albedo * uSunCol * shade * smoothstep(0., .35, nl) * pow(max(1. - th * th, 0.), 26.) * (.1 + .32 * pow(nh, 3.));
  float spill = uNight < .01 ? 0. : texture(uGlow, clamp((P + N * 5. - vec3(0., 0., 5.) - uGlowMin) / uGlowSize, 0., 1.)).r + .7 * texture(uGlow, clamp((P + N * 9. - vec3(0., 0., 11.) - uGlowMin) / uGlowSize, 0., 1.)).r;
  lamp = lamp * 1.1 + spill * .55;
  c += metal * albedo * vec3(.30, .40, .62) * uNight * (.07 + .1 * max(up, 0.)) * (.4 + .6 * open);
  #endif
  c += (dif + metal * albedo * .8) * uLampCol * lamp;
  return c;
}
`

type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }

/** Replace three's lights by ours. `at` is the position in the mesh's own space, after any bending. */
export const relight = (s: Shader, u: object, at = '', o: { most?: number; metal?: boolean } = {}) => {
  Object.assign(s.uniforms, u)
  const local =
    at ||
    `
    vec4 bent = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
    bent = instanceMatrix * bent;
    #endif
    #ifdef USE_BATCHING
    bent = batchingMatrix * bent;
    #endif`
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
    .replace(
      '#include <worldpos_vertex>',
      at
        ? `vec4 worldPosition = modelMatrix * ${at}; vWP = worldPosition.xyz;`
        : `${local}\nvec4 worldPosition = modelMatrix * bent; vWP = worldPosition.xyz;`,
    )
  s.fragmentShader = s.fragmentShader
    .replace('uniform highp sampler2D uNoise;', '')
    .replace('#include <shadowmap_pars_fragment>', `${o.metal ? '#define BARE\n' : ''}${SKY}\n${covered(LIGHT)}`)
    .replace('#include <lights_physical_fragment>', '')
    .replace('#include <lights_fragment_begin>', '')
    .replace('#include <lights_fragment_maps>', '')
    .replace('#include <lights_fragment_end>', '')
    .replace(
      '#include <aomap_fragment>',
      `
      vec3 cN = normalize((vec4(normal, 0.) * viewMatrix).xyz);
      vec3 cV = normalize(cameraPosition - vWP);
      skyCover(diffuseColor.rgb, roughnessFactor, metalnessFactor, cN, vWP);
      reflectedLight.directDiffuse = cityLight(diffuseColor.rgb, roughnessFactor, metalnessFactor, cN, cV, vWP) + skyFlash(diffuseColor.rgb, cN, vWP);`,
    )
    .replace(
      '#include <opaque_fragment>',
      `outgoingLight = min(outgoingLight, vec3(${(o.most ?? 7).toFixed(1)}));
      #include <opaque_fragment>
      if (!(dot(gl_FragColor.rgb, vec3(1.)) < 90.)) gl_FragColor.rgb = vec3(.1);`,
    )
}
