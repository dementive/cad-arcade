/*
 * What hangs between the clouds and the ground: rain and snow in curtains under the cloud they fall from, fog in the pockets, walls of
 * sand, and light that falls through the gaps in the clouds onto all of it. Part of the walk in volume.ts, which has the rest.
 */
export const AIR = /* glsl */ `
uniform highp sampler3D uPuff;
uniform sampler2D uLie;
uniform vec4 uLieBox, uWind;
uniform vec3 uLow, uHigh, uDrift, uTint, uShade, uDust, uMist, uHalo;
uniform float uFar, uThin, uAbove, uRound, uBeam, uDusty;
/** The tops of a sandstorm. */
float dune(vec2 p){ return texture(uPuff, vec3(p * .0042, uTime * .006)).r * .62 + texture(uPuff, vec3(mat2(.6, .8, -.8, .6) * p * .0137, uTime * .013 + .4)).r * .38; }
/** Whether the sun gets down to a place. */
float lightAt(vec3 p){ vec2 s = texture(uCloud, (p.xy + uSun.xy / max(uSun.z, .12) * max(0., uLayer[0].x - p.z) - uBox.xy) * uBox.zw).rg; return s.r * (1. - s.g); }
/** Rain or snow at a place: x how thick, y how fine its streaks are there. */
vec2 curtain(vec3 p, float falls, float step_){
  // It left its cloud further upwind.
  float down = uLayer[0].x - p.z; vec2 from = p.xy - uWind.xy * down * .55;
  float over = texture(uCloud, (from - uBox.xy) * uBox.zw).b;
  float tower = .6 * uSheetK.w * smoothstep(.42, .2, length(from - uTower.xy) / uTower.w);
  vec2 q = from - uDrift.xy;
  float shaft = textureLod(uPuff, vec3(q * .0048, uTime * .004), 0.).b, thread = textureLod(uPuff, vec3(q * .05, p.z * .0045 + uTime * .11), 0.).b;
  // Thickest where it leaves the cloud; some of it is gone before it gets anywhere.
  float gone = 1. - smoothstep(40., 330., down) * (.35 + .5 * shaft);
  return vec2(max(falls * (.12 + 1.1 * over), tower) * (.07 + 1.9 * smoothstep(.46, .78, shaft)) * gone, mix(1., .5 + 1.05 * smoothstep(.3, .72, thread), smoothstep(15., 6., step_)));
}
void air(vec3 ray, float dz, float far, float mu, float jit){
  if (left < .012) return;
  // Nothing of it is far from the part.
  vec3 o = uAt - uMid; float b = dot(o, ray), q0 = b * b - dot(o, o) + uRound * uRound;
  if (q0 <= 0.) return;
  q0 = sqrt(q0);
  float foot = uLow.z - 150.;
  vec2 t = slab(foot, uLayer[0].x + 4., dz); t = vec2(max(t.x, max(0., -b - q0)), min(t.y, min(far, q0 - b)));
  if (t.y <= t.x) return;
  // Over the part, seen from above, it thins out: you came for the city.
  vec2 over = uAt.xy + ray.xy / dz * (uMid.z - uAt.z), rim = abs(over - uMid.xy) * 2. / (uHigh.xy - uLow.xy + 12.);
  float keep = mix(1., .25 + .75 * smoothstep(.8, 1.5, max(rim.x, rim.y) + .15 * min(rim.x, rim.y)), uFar * smoothstep(-.08, -.3, ray.z) * clamp(uAbove * 2. - 1., 0., 1.));
  vec3 burn = uHalo * (pow(max(mu, 0.), 5.) * .35 + pow(max(mu, 0.), 24.) * 1.1);
  // Drops throw light on, and some of it back.
  float glint = .1 + .16 * lobe(mu, .72) + .05 * lobe(mu, -.4);
  // A storm of sand has more to it than rain.
  int N = uDusty > .5 ? 34 : 24;
  float was = t.x, veil = far < 2500. ? .45 : 1.;
  for (int i = 0; i < N && left > .012; i++) {
    // Most looks where the ground is.
    float f = (float(i) + jit) / float(N), g = (float(i) + 1.) / float(N);
    f = uAbove > .5 ? 1. - (1. - f) * (1. - f) : f * f * .6 + f * .4; g = uAbove > .5 ? 1. - (1. - g) * (1. - g) : g * g * .6 + g * .4;
    float s = mix(t.x, t.y, f), to = mix(t.x, t.y, g), dt = to - was; was = to;
    vec3 p = uAt + ray * s;
    vec2 u = (p.xy - uBox.xy) * uBox.zw;
    vec4 a = texture(uAir, u), m = texture(uMore, u);
    float edge = 1. - smoothstep(.7, 1., length(p.xy - uMid.xy) / uRound), bottom = smoothstep(foot, foot + 90., p.z), sun = lightAt(p);
    vec3 q = p - uDrift * 1.3;
    float n = 0., big = 0.; vec3 l = vec3(0.);
    // The air itself, where it is damp: one sees the light come through the gaps.
    if (uBeam > .001) { float w = uBeam * edge * bottom; n += w; l += w * (uKey * sun * (glint * 1.5 + .05) + uFill * .3 + uBack * .3); }
    if (a.b > .01 || uSheetK.w > .02) {
      vec2 c = curtain(p, a.b, dt); float white = m.b, blow = length(uWind.xy), hard = smoothstep(.45, .95, blow) * smoothstep(.6, .9, white);
      // Bad weather is a veil over the city, not the end of it.
      float w = c.x * c.y * edge * bottom * mix(.0017, .0026, white) * mix(veil, veil * .7, hard);
      // Rain is as dark as the cloud behind it, until the sun gets at it. Snow is bright in any light.
      vec3 fill = (uFill * .26 + uBack * .34) * (1. - .55 * a.g);
      n += w; l += w * mix(fill + uKey * sun * glint, fill * 2.4 + uKey * sun * (glint + .3), white);
      // Snow in a strong wind comes in sheets, combed out along the way it goes.
      if (hard > 0.) {
        vec2 g = uWind.xy / blow, r = p.xy - uDrift.xy * 2.4; r = vec2(dot(r, g), dot(r, vec2(-g.y, g.x)));
        float sheet = texture(uPuff, vec3(r.x * .0075, r.y * .031, p.z * .026 + uTime * .03)).b * .6 + texture(uPuff, vec3(r.x * .02, r.y * .083, p.z * .07 - uTime * .05)).b * .4;
        float v = hard * a.b * smoothstep(.45, .64, sheet) * .05 * veil * veil * edge * smoothstep(uLow.z - 26., uLow.z, p.z) * smoothstep(uHigh.z + 26., uHigh.z - 6., p.z);
        n += v; big += v; l += v * mix(uShade, uTint, clamp(.45 + .85 * sheet, 0., 1.));
      }
    }
    if (a.a > .01) {
      // Sand boils up in front of the wind, heap behind heap, higher than the city. Each heap has a side in the sun.
      float heap = dune(q.xy * .62), other = dune((q.xy + uSun.xy * 26.) * .62);
      float grain = texture(uPuff, q * vec3(.0068, .0068, .0095) + vec3(0., 0., uTime * .009)).r * .62 + texture(uPuff, q * vec3(.021, .021, .026) - vec3(0., 0., uTime * .017)).r * .38;
      float top = uHigh.z + mix(-24., 16., a.a) + (heap - .38) * 150. * a.a + (grain - .38) * 90.;
      float w = a.a * smoothstep(0., -11., p.z - top) * (.12 + 1.4 * smoothstep(.28, .56, grain)) * .02 * edge * smoothstep(uLow.z - 26., uLow.z, p.z);
      float lit = clamp(.6 + (heap - other) * 5.5 + (grain - .38) * 2.2 - clamp((top - p.z) / 110., 0., 1.) * .5, .05, 1.25) * (.55 + .45 * sun);
      n += w; big += w; l += w * uDust * (.3 + .85 * lit);
    }
    if (m.r > .01) {
      vec2 v = (p.xy - uLieBox.xy) * uLieBox.zw;
      if (v.x > 0. && v.y > 0. && v.x < 1. && v.y < 1.) {
        vec2 lie = texture(uLie, v).rg;
        float wisp = texture(uPuff, q * vec3(.024, .024, .05) + vec3(0., 0., uTime * .006)).r, fine = texture(uPuff, q * vec3(.071, .071, .12) - vec3(0., 0., uTime * .011)).r;
        // Over the edge it pours, slowly, and is gone before it gets anywhere.
        if (lie.y < 0.) {
          float down = lie.x - p.z; vec2 sway = (texture(uPuff, vec3(q.xy * .011, p.z * .012 + uTime * .014)).rb - .42) * (6. + .7 * clamp(down, 0., 60.));
          float falls = texture(uPuff, vec3((q.xy + sway) * .023, p.z * .014 + uTime * .021)).r, thread = texture(uPuff, vec3((q.xy + sway * .6) * .062, p.z * .036 + uTime * .05)).r, wide = 2.5 + down * .1 + 9. * falls;
          float w = m.r * smoothstep(.08, .4, m.r) * smoothstep(uLow.z - 24., uLow.z, p.z) * smoothstep(-4., 1., down) * smoothstep(wide, wide * .35, -lie.y) * smoothstep(150., 12., down + 60. * (1. - falls)) * (.08 + 1.6 * smoothstep(.3, .62, falls * .55 + thread * .3 + wisp * .15)) * (.09 + .1 * smoothstep(40., 4., down));
          float lit = clamp(.34 + .5 * falls + .42 * thread + .2 * smoothstep(20., 0., down) * sun, 0., 1.2); n += w; l += w * mix(mix(uShade, uTint, min(lit, 1.)) + uKey * sun * glint * .5, uMist * (.35 + .8 * lit), m.g);
          lie.x = -9000.;
        }
        // It lies in the pockets and laps over their rims as it gets thicker. Its top is torn.
        float top = lie.x + (lie.y + 2.6) * smoothstep(0., .85, m.r) + (wisp - .5) * 7. + (fine - .4) * 3.;
        float w = m.r * smoothstep(1., -4., p.z - top) * smoothstep(-5., -1., p.z - lie.x) * (.3 + 1.3 * smoothstep(.3, .8, wisp * .7 + fine * .3)) * .085;
        // Bright at the top, where the sun is on it.
        float lit = clamp(.42 + .4 * wisp + .3 * smoothstep(-9., 0., p.z - top) * sun, 0., 1.2);
        n += w; l += w * mix(mix(uShade, uTint, min(lit, 1.)) + uKey * sun * glint * .5, uMist * (.35 + .8 * lit), m.g);
      }
    }
    if (n <= 0.) continue;
    // Walls of sand and driving snow are something to see from far away as well.
    float k = 1. - exp(-(n - big + big * max(1., .3 / uThin)) * dt * keep * mix(uThin, 1., clamp(uBeam > 0. ? 1. : .8, 0., 1.)));
    vec3 body = l / n;
    vec3 e = p - uBolt.xyz; float d2 = dot(e, e); flash += k * left * .7 * (1.1 * exp(-d2 * .0016) + 600. / (900. + d2));
    sum += vec4(body + burn, 1.) * k * left; far_ += s * k * left; left *= 1. - k;
  }
}
`
