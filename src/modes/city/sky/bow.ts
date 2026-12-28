/*
 * The rainbow stands in the world like a very large arch: behind the city, across from the sun, its legs going down into the haze.
 * A real one is an angle round the eye and slides over everything as one moves; in a world as small as this that looks like a fault.
 * It only ever turns to face whoever looks, and is gone where there can be none: with the sun ahead, from right above, and from close by.
 */
export const BOW_PARS = /* glsl */ `
uniform vec4 uBow, uBowSize; uniform vec3 uBowAt, uBowFwd, uBowRight, uBowUp, uBowLight, uBowSee;
/** The colors from the inside, 0, to the outside, 1: violet, blue, green, yellow, orange, red. */
vec3 bowColor(float t){
  vec3 q = (t - vec3(.74, .5, .24)) / vec3(.2, .185, .17); vec3 c = exp(-q * q);
  float v = (t - .06) / .12; c.r += .42 * exp(-v * v); return c;
}
/** Light that is added, and how much of what is behind it is lost. */
vec4 bow(vec2 uv, float far, float air, float cloud){
  vec3 ray = normalize(uBowFwd + uBowRight * (uv.x * 2. - 1.) + uBowUp * (uv.y * 2. - 1.));
  float on = dot(ray.xy, uBowSee.xy); if (on < .05) return vec4(0.);
  vec2 to = uBow.xy - uBowAt.xy; float s = dot(to, uBowSee.xy) / on;
  vec3 p = uBowAt + ray * s - uBow.xyz;
  // Round above, and straight down from there.
  float r = length(vec2(dot(p.xy, vec2(-uBowSee.y, uBowSee.x)), max(p.z, 0.))) / uBowSize.x, wide = uBowSize.y;
  if (r > 1.45) return vec4(0.);
  float k = uBowSee.z * smoothstep(-uBowSize.z, uBowSize.x * .3, p.z) * smoothstep(.96, 1.04, far / s);
  // Clouds that stand before it hide it, those behind it are lit by it.
  k *= 1. - air * smoothstep(1.1, .9, cloud / s);
  if (k < .001) return vec4(0.);
  float one = (r - 1.) / wide + .5, two = .5 - (r - 1.3) / (wide * 1.5);
  vec3 c = bowColor(one) + .2 * bowColor(two) + .1 * smoothstep(1. - wide * .3, 1. - wide * 1.2, r) * smoothstep(.1, .95, r);
  float dim = .16 * exp(-pow((one - .5) / .42, 2.)) + .08 * smoothstep(1. + wide * .3, 1. + wide, r) * smoothstep(1.3, 1.3 - wide, r);
  return vec4(uBowLight * c, dim) * k;
}
`
