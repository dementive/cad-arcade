import type { MeshStandardMaterial } from 'three'
import { moverMaterial, type Uniforms } from '../../render/kit'
import { NOISE } from '../../render/shade'

/*
 * How an animal moves its body: all of it on the graphics chip, from sixteen numbers each.
 *
 * aGait: how far through a step (in steps), how far the body goes in one, how far it turns in one, and whether it runs (0 to 1).
 * aPose: how much shorter the front and the back legs have to be than standing straight, how far the body is tipped up, and whether the front legs are arms.
 * aHead: neck down, head to the left, nose down on top of that, and how far the back bends to the left.
 * aMore: how strongly the body waves or the wings beat, tail to the left, tail up or wings folded, and how far the wings hang.
 *
 * A foot on the ground stays where it is: while it stands, it goes back exactly as fast as the body goes forward or turns.
 */
const MOVE = /* glsl */ `
attribute vec4 aJoint, aGait, aPose, aHead, aMore; attribute vec3 aPart;
varying vec3 vRest, vMark; varying vec2 vWhat;
vec2 spin(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
void move(inout vec3 p, inout vec3 n){
  float part = floor(aPart.x + .5);
  float bend = aHead.w * clamp(p.x, -.6, .6);
  if (part < .5) {
    if (aJoint.z != 0.) { float w = abs(aJoint.z) * aMore.x * sin(6.2832 * aGait.x + aJoint.w); if (aJoint.z > 0.) p.y += w; else p.z += w; }
  } else if (part < 4.5 || part > 8.5) {
    float many = step(8.5, part), fore = step(part, 2.5), run = aGait.w * (1. - many);
    float off = mix(aJoint.w, fore * .45 + (mod(part, 2.) < .5 ? .1 : 0.), run);
    float t = fract(aGait.x + off), duty = mix(.66, .42, run), st, up = 0.;
    if (t < duty) st = .5 - t / duty;
    else { float q = (t - duty) / (1. - duty); st = q * q * (3. - 2. * q) - .5; up = sin(q * 3.1416); }
    vec2 foot = duty * st * vec2(aGait.y, aGait.z * aJoint.x);
    float hip = aJoint.y, go = clamp((abs(aGait.y) + abs(aGait.z * aJoint.x)) / (hip * .6), 0., 1.);
    float arms = aPose.w * fore, r = mix(fore > .5 ? aPose.x : many > .5 && aJoint.z == 0. ? 0. : aPose.y, .12, arms), a = mix(-aPose.z, -aPose.z * .5, arms);
    vec2 d = p.xz - vec2(aJoint.x, hip);
    float h = clamp(-d.y / hip, 0., 1.);
    d.y *= 1. - max(r, 0.) * step(d.y, 0.) + max(-r, 0.) * h;
    float fold = .5 * sqrt(max(0., 1. - (1. - clamp(r, 0., 1.)) * (1. - clamp(r, 0., 1.))));
    d.x += (foot.x + (fore > .5 ? .12 : .5) * max(r, 0.) * hip) * h * (1. - arms) + hip * (fold + up * go * .2) * sin(h * 3.1416) * aJoint.z;
    d.y += up * go * hip * mix(.17, .3, run) * h * h * (1. - arms);
    d = spin(d, a);
    n.xz = spin(n.xz, a);
    p.xz = vec2(aJoint.x, hip) + d;
    p.y += foot.y * h * (1. - arms);
  } else if (part < 5.5 || (part > 6.5 && part < 7.5)) {
    // The head nods on the neck, the neck on the shoulders. The one in the middle keeps the two together.
    if (part > 6.5) {
      vec2 q = p.xz - aJoint.zw;
      q = spin(q, -aHead.z); n.xz = spin(n.xz, -aHead.z);
      vec2 y = spin(vec2(q.x, p.y), aHead.y * .6); n.xy = spin(n.xy, aHead.y * .6);
      p = vec3(aJoint.z + y.x, y.y, aJoint.w + q.y);
    }
    vec2 y = spin(vec2(p.x - aJoint.x, p.y), aHead.y * .4);
    p.xy = vec2(aJoint.x + y.x, y.y); n.xy = spin(n.xy, aHead.y * .4);
    p.xz = aJoint.xy + spin(p.xz - aJoint.xy, -aHead.x); n.xz = spin(n.xz, -aHead.x);
  } else if (part < 6.5) {
    // Wings: the hand follows the arm. The shape has them folded along the flanks; see Clay.wings.
    float side = sign(p.y), out_ = aJoint.z, span = max(aJoint.y, .01);
    float beat = sin(6.2832 * aGait.x - out_ * 1.3 / span) * aMore.x + aMore.w;
    float thick = abs(p.y) - aJoint.x - .006 + out_ * .03;
    vec2 root = p.xz - spin(vec2(aJoint.w * .4 - out_ * .8, aJoint.w * .55 - out_ * .06), aPart.z);
    vec3 open = vec3(root.x + aJoint.w + abs(sin(beat)) * out_ * .15, side * (aJoint.x + out_ * cos(beat)), root.y + thick + out_ * sin(beat));
    vec3 no = n; no.yz = spin(n.yz, beat * side);
    p = mix(open, p, aMore.z);
    n = normalize(mix(no, vec3(0., side, .35), aMore.z));
  } else {
    float w = aJoint.z;
    vec3 d = p - vec3(aJoint.x, 0., aJoint.y);
    // Up with the tail when it runs; a bird that folds its wings leaves it where it is.
    float lift = aJoint.w < 0. ? 0. : aMore.z * w;
    d.xz = spin(d.xz, -lift); n.xz = spin(n.xz, -lift);
    d.xy = spin(d.xy, aMore.y * w); n.xy = spin(n.xy, aMore.y * w);
    p = vec3(aJoint.x, 0., aJoint.y) + d;
    // It lies on the ground rather than in it, for those who sit or lie.
    if (aJoint.w > 0.) p.z += max(0., .016 - (aJoint.w * (1. - max(aPose.y, 0.)) + (p.x - aJoint.x) * sin(aPose.z) + (p.z - aJoint.w) * cos(aPose.z)));
  }
  p.y += .5 * bend * p.x;
}
`

// The light has asked for uNoise already, see relight in shade.ts.
const MARK = /* glsl */ `
${NOISE.replace('uniform highp sampler2D uNoise;', '')}
varying vec3 vRest, vMark; varying vec2 vWhat;
vec2 cell(vec2 i){ return vec2(h21(i), h21(i + 7.3)); }
/** How much of the second color there is here: patches, stripes, rings, a net, spots, hair or wool. Finer than a pixel, it is the average. */
float marks(){
  float what = abs(vWhat.x), f = vWhat.y; vec3 p = vRest;
  float px = max(length(fwidth(p.xz)), 1e-5) * f;
  if (what < 1.5) { float v = vn(p.xz * f + sign(p.y) * 3.7) * .7 + vn(p.xz * f * 2.1 + sign(p.y) * 9.) * .3; return smoothstep(-.02 - px * .4, .02 + px * .4, v - .54); }
  if (what < 2.5) {
    // Down the flanks, across the legs, and slanting over the rump.
    float along = vWhat.x < 0. ? p.z * 1.3 : mix(p.x, p.x * .55 + p.z * .75, smoothstep(.02, -.16, p.x));
    float v = sin(along * f + (vn(p.xz * 14. + sign(p.y)) - .5) * 2.2);
    return mix(smoothstep(-.12 - px * .7, .12 + px * .7, v), .5, clamp(px * .55 - .4, 0., 1.));
  }
  if (what > 5.5 && what < 6.5) {
    // Tufts that lie over each other like tiles, dark at the root and light at the tip, and the single hairs in them.
    vec2 h = vec2(p.x * .82 + abs(p.y) * 1.1 - p.z * .42, p.z * .82 + p.x * .42) * f; h.x += sign(p.y) * 40.;
    float hair = vn(vec2(h.x, h.y * .16)), t = h.y * -.17 + 1.5 * vn(vec2(h.x * .2, h.y * .05)) + .75 * vn(vec2(h.x * .62, 9.)) + hair * .16;
    float tip = fract(t); tip *= smoothstep(1., .9 - px * .1, tip);
    return mix(clamp(tip * .72 + (hair - .5) * .75 + .1, 0., 1.), .42, clamp(px * .7 - .25, 0., 1.));
  }
  vec2 q = vec2(p.x, p.z + abs(p.y) * .7) * f, i = floor(q); q -= i;
  float a = 9., b = 9.; vec2 id = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float d = length(g + .15 + .7 * cell(i + g + sign(p.y) * 5.) - q); if (d < a) { b = a; a = d; id = i + g; } else if (d < b) b = d; }
  if (what < 3.5) { float r = .3 + .12 * h21(id); return mix(smoothstep(.1 + px, .1 - px * .5, abs(a - r * .8)) * step(.22, h21(id + 3.) + step(a, .2) * 0.), .35, clamp(px - .35, 0., 1.)); }
  if (what < 4.5) return mix(smoothstep(.09 - px, .09 + px, b - a), .8, clamp(px - .4, 0., 1.));
  if (what > 6.5) return mix(smoothstep(.15, .75, a) , .45, clamp(px - .3, 0., 1.));
  return mix(smoothstep(.25 + px * .5, .25 - px * .5, a), .2, clamp(px - .35, 0., 1.));
}
`

/** One material for all of them. The paint is what it is, times the coat of each. */
export const hide = (u: Uniforms): MeshStandardMaterial => {
  const m = moverMaterial(u)
  const base = m.onBeforeCompile
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl)
    s.vertexShader = s.vertexShader
      .replace('void main() {', `${MOVE}\nvoid main() {`)
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nvec3 moved = position; move(moved, objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = moved; vRest = position; vMark = pow(floor(vec3(aPart.y / 65536., mod(aPart.y / 256., 256.), mod(aPart.y, 256.))) / 255., vec3(2.2)); vWhat = aPart.x > 5.5 && aPart.x < 6.5 ? vec2(0.) : vec2(floor(aPart.z / 1000.), mod(aPart.z, 1000.));\nif (aPart.x > .5 && aPart.x < 4.5) vWhat.x = -vWhat.x;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        'if (own.r > .99 && own.g > .99 && own.b > .99) own = vColor.rgb;',
        'if (abs(vWhat.x) > .5) own = mix(own, vMark, marks()); own *= vColor.rgb;',
      )
      .replace('void main() {', `${MARK}\nvoid main() {`)
      // Its own shadow is that of somebody standing straight: it would lie across the neck of whoever is eating.
      .replace('if (uShadeK[4].w > .5 && s > .004)', 'if (false)')
      .replace(
        'float cityRough = mix(.38, .06, glassy);',
        'float metal = step(vPaint.a, -19.5); glassy *= 1. - metal; float cityRough = mix(mix(.85, .1, glassy), .32, metal);',
      )
      .replace('float metalnessFactor = 0.;', 'float metalnessFactor = metal * .85;')
      .replace('if (vPaint.a < -10.5) {', 'if (vPaint.a < -10.5 && vPaint.a > -19.) {')
  }
  m.customProgramCacheKey = () => 'animals'
  return m
}
