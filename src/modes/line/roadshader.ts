import { HALF } from './base'

/*
 * What the road looks like: dark glassy plates with lit seams, veins of light that run from the portal to the base, edges that
 * crawl into the metal. Near the portal it is grown, in the middle it is half machine, near the base it is scorched.
 * Where things happened (heat, frost, steps, slime) comes from one data texture along the road, see living.ts.
 */

export const ROAD_COMMON = /* glsl */ `
varying float vS, vX, vUp, vAir;
uniform float uLen, uReachOn, uAlarm, uDanger, uMood, uPhase, clockK, uU;
uniform sampler2D uReach, uLive;
uniform vec3 uVeinA, uVeinB, uShockC[3];
uniform vec4 uShock[3];
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float hgtW;
`

export const ROAD_COLOR = /* glsl */ `
float ax = abs(vX), aa = fwidth(vX) * 1.2, as = fwidth(vS) * 1.3 + .002;
vec2 q = vec2(vS, vX * ${HALF});
float far01 = vS / uLen;
float lv = (vS * 4. + .5) / (uLen * 4.);
vec4 L0 = texture2D(uLive, vec2(lv, .25));
vec4 L1 = texture2D(uLive, vec2(lv, .75));
float reachK = texture2D(uReach, vec2(far01, .5)).r * uReachOn;
// Three sections, one after the other.
float org = 1. - smoothstep(.10, .34, far01);
float scor = smoothstep(.58, .86, far01);
float mach = clamp(1. - org - scor, 0., 1.);
// The edge is eaten by the metal.
float en = vn(q * vec2(3.5, 9.) + 3.) * .6 + vn(q * vec2(10., 24.)) * .4;
float edgeK = ax + (en - .5) * (.20 + .16 * org + .10 * scor);
if (edgeK > .94) discard;
float rim = smoothstep(.78, .94, edgeK);
// Plates, a little warped where it is grown.
vec2 w = q + org * .2 * vec2(vn(q * 2.7) - .5, vn(q * 2.7 + 9.) - .5);
float PL = 1.25;
float rf = w.x / PL, row = floor(rf), fr = fract(rf);
float hr = h21(vec2(row, 1.7));
float seamY = (h21(vec2(row, 5.3)) - .5) * .28;
float hasSeam = step(.35, hr);
float dRow = min(fr, 1. - fr) * PL;
float dCol = mix(9., abs(w.y - seamY), hasSeam);
float dS = min(dRow, dCol);
float pid = h21(vec2(row, step(seamY, w.y) * hasSeam + 3.));
float seam = 1. - smoothstep(.010, .010 + as + .006, dS);
float bevel = smoothstep(.0, .05, dS);
float px = length(fwidth(q));
float grain = mix(.5, vn(q * 40.), 1. - smoothstep(.1, .35, px * 40.));
float mid = mix(.5, vn(q * 9. + pid * 7.), 1. - smoothstep(.3, .9, px * 9.));
float hgt = bevel * .55 + (mid - .5) * .22 + (grain - .5) * .07;
// Light running toward the base, and a slower one that follows.
float pw = .5 + .5 * sin((vS - uPhase) * 1.15);
float pulse = pw * pw * pw * pw;
float pw2 = .5 + .5 * sin((vS - uPhase) * 1.15 - 1.3);
float pulse2 = pw2 * pw2 * pw2;
// Veins: a net where it is grown, conduits in the middle, cracks where it burns.
float nv = vn(w * vec2(1.25, 3.4) + 11.);
float fw = fwidth(nv) + 1e-4;
float net = 1. - smoothstep(.010, .010 + fw * 1.4, abs(nv - .5));
float cy = (h21(vec2(row, 9.1)) > .5 ? .17 : -.17) * (.6 + .4 * h21(vec2(row, 4.4)));
float cond = 1. - smoothstep(.012, .012 + as * .9, abs(w.y - cy));
cond *= step(.2, hr) * smoothstep(.0, .03, dRow);
float nv2 = vn(q * vec2(2.2, 6.) + 31.);
float fw2 = fwidth(nv2) + 1e-4;
float crack = 1. - smoothstep(.014, .014 + fw2 * 1.5, abs(nv2 - .5));
float vein = org * net + mach * cond + scor * crack;
// An inlaid chevron that belongs to the plates, lit one after the other.
float kc = fract((vS + ax * .5) / 2.4);
float kw = fwidth((vS + ax * .5) / 2.4) * 1.3;
float chevOut = smoothstep(.0, kw, kc - .07) * (1. - smoothstep(.0, kw, kc - .29)) * (1. - smoothstep(.50, .50 + aa, ax));
float chev = smoothstep(.0, kw, kc - .12) * (1. - smoothstep(.0, kw, kc - .22)) * (1. - smoothstep(.46, .46 + aa, ax));
float chase = pow(.5 + .5 * sin((vS - uPhase) * 1.15 - 1.), 3.);
// Grates in the middle, soot near the base.
float grate = step(.82, pid) * mach * smoothstep(.12, .3, dS) * step(.5, fract(q.y * 20.));
float soot = scor * (.35 + .5 * vn(q * 5. + 2.)) + L1.g * (.5 + vn(q * 8.)) * .8;
float ends = max(1. - smoothstep(1.2, 2.6, vS), smoothstep(uLen - 3.4, uLen - 2.2, vS));
float haz = smoothstep(.48, .52, fract((vS + vX * .55) * .9));
float fz = clamp(L0.g * smoothstep(.25, .55, vn(q * 7. + 5.) + L0.g * .35), 0., 1.);
// Light that came along.
vec3 tint = mix(uVeinA, uVeinB, smoothstep(.15, .95, far01));
tint = mix(tint, vec3(1., .12, .08), uDanger * smoothstep(.5, .95, far01));
tint = mix(tint, vec3(1., .82, .25), reachK * .85);
float sh = 0.;
vec3 shc = vec3(0.);
for (int i = 0; i < 3; i++) {
  float d = (vS - uShock[i].x) * uShock[i].w;
  float g = exp(-(d < 0. ? d * d / 9. : d * d / .18)) * uShock[i].y;
  sh += g;
  shc += g * uShockC[i];
}
// The metal under it.
vec3 plate = mix(vec3(.016, .021, .040), vec3(.040, .052, .088), pid);
plate = mix(plate, plate * 1.9 + vec3(.012, .016, .024), (1. - bevel) * .85);
plate = mix(plate, vec3(.034, .030, .060) + vec3(.03, .0, .04) * vn(q * 4.), org * .55);
plate *= 1. - clamp(soot, 0., 1.) * .62;
plate = mix(plate, vec3(.62, .82, .95), fz * .8);
plate = mix(plate, vec3(.32, .04, .26), clamp(L0.a, 0., 1.) * .9);
plate = mix(plate, vec3(.015), grate * .8);
plate = mix(plate, vec3(.026, .03, .05), chevOut * .8);
diffuseColor.rgb = plate;
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.02), vec3(.95, .68, .06), haz), smoothstep(uLen - 3.4, uLen - 3.2, vS) * step(ax, .7) * .85);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .7, .15), reachK * .16);
hgtW = hgt * .012 * uU;
// Everything that shines.
float stepG = L0.b * (.3 + .7 * pid) * (.6 + .4 * sin(vS * 14. - clockK * 10.));
float heatC = 1. - smoothstep(.012, .012 + fw2 * 1.6, abs(nv2 - .5));
vec3 roadE = tint * (seam * (.30 + .9 * pulse2) * (1. - ends * .8) * (.5 + .5 * mach + .3 * org)
  + vein * (.30 + 1.5 * pulse) * (1. - ends)
  + chev * (.12 + .9 * chase) * (1. - ends)
  + rim * (.5 + .5 * pulse) * (1. - scor * .5)
  + stepG * 1.1) * (1. + sh * 1.6);
float gl = smoothstep(.66 - aa, .66, ax) * (1. - smoothstep(.76, .76 + aa, ax));
float gh = exp(-pow((ax - .71) / .13, 2.));
roadE += tint * (gl * (1.05 + 1.2 * pulse2 + reachK * .7) + gh * .22) * (1. - ends * .7) * (1. + sh * 1.2);
roadE += vec3(1., .45, .14) * (heatC * L0.r * 2.6 + L0.r * L0.r * .55 + grate * .35 * scor + scor * crack * .22);
roadE += vec3(.55, .9, 1.) * fz * .1;
roadE += vec3(.9, .2, .8) * clamp(L0.a, 0., 1.) * .08;
roadE += shc * (.9 + seam * 1.4 + vein * 1.2);
roadE *= 1. + step(.5, reachK) * .6;
`

export const ROAD_ROUGH = /* glsl */ `
roughnessFactor = clamp(.2 + (1. - bevel) * .4 + clamp(soot, 0., 1.) * .45 + (grain - .5) * .18 - clamp(L0.a, 0., 1.) * .14 - fz * .06, .14, 1.);
`

export const ROAD_NORMAL = /* glsl */ `
{
  vec3 vp = -vViewPosition;
  vec3 sX = dFdx(vp), sY = dFdy(vp);
  vec3 R1 = cross(sY, normal), R2 = cross(normal, sX);
  float det = dot(sX, R1);
  vec2 dh = vec2(dFdx(hgtW), dFdy(hgtW));
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * R1 + dh.y * R2));
}
`

export const ROAD_EMISSIVE = /* glsl */ `
// In a wave the road glows less: who runs on it has to be seen first.
totalEmissiveRadiance += roadE * (1. - .3 * uMood);
totalEmissiveRadiance += vec3(1., .08, .03) * uAlarm * smoothstep(uLen - 14., uLen, vS) * (.30 + .25 * sin(clockK * 9.)) * (1. - ax * .5);
totalEmissiveRadiance += vec3(.4, .8, 1.) * smoothstep(.25, .8, vUp) * .6;
`
