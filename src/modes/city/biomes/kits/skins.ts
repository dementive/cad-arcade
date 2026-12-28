import type { Style } from '../../render/kit'

/*
 * What things are made of, for models that stand next to real water and real trees: field stone, cut stone, shakes, sawn boards, logs, bark, copper, thatch,
 * bamboo, matting, rock, limewash, still water, tartan and iron. All of it is worked out where it is seen, in lengths that do not depend on the size of the piece,
 * with its own relief, worn edges, and moss where it is `old`. Also what turns, tips and sways.
 *
 * `kit.ts` calls `citySkin` for every pattern from 20 on, and for walls with windows of the materials 7 (field stone), 8 (upright boards) and 9 (cut stone).
 */

/** `old`: 0 is new, 1 has not been touched since the last ice age. Moss, lichen, verdigris or rust, whichever it is that this gets. */
const skin =
  (n: number, rough: number) =>
  (old = 0.3): Style => [0, 0, n + rough, Math.min(0.99, old)]
export const RUBBLE = skin(20, 0.92)
export const ASHLAR = skin(21, 0.88)
/** Split cedar, or slates if it is gray. For roofs. */
export const SHAKES = skin(22, 0.86)
export const BOARDS = skin(23, 0.8)
/** The same, upright. */
export const UPRIGHT = skin(24, 0.8)
/** A wall of round logs, on a flat box. */
export const LOGWALL = skin(25, 0.84)
/** Furrows, and rings where it is cut off. */
export const BARK = skin(26, 0.93)
export const COPPER = skin(27, 0.27)
/** Straw or reed, in courses. */
export const REED = skin(28, 0.94)
/** One cane if it is round, a row of them if it is flat. */
export const BAMBOO = skin(29, 0.5)
export const WEAVE = skin(30, 0.82)
export const ROCK = skin(31, 0.93)
export const LIME = skin(32, 0.95)
export const POND = skin(33, 0.05)
/** `old` is how big the squares are. */
export const TARTAN = skin(34, 0.95)
/** Painted iron. The older, the more rust. */
export const IRON = skin(35, 0.4)
/** Mud and clay, wet if it is not old. */
export const EARTH = skin(36, 0.7)
/** One piece of wood, however big: grain and no joints. */
export const TIMBER = skin(37, 0.8)
/** Shakes or thatch on a roof whose slopes are round and whose ridge runs along x. */
export const ridged = (s: Style): Style => [s[0], s[1], s[2] + (Math.floor(s[2]) === 22 ? 16 : 11), s[3]]

/** How something moves. All of it about its own axes, so that nothing that touches it can tell. */
export const MOVES = {
  /** A water wheel, about its own up. */ wheel: 1,
  /** A saw. */ saw: 2,
  /** Bamboo that fills, tips over and comes back with a knock, about its own y. */ tip: 3,
  /** In the wind, about its own y. */ sway: 4,
  /** Belts and flywheels. */ belt: 5,
  /** Up and down. */ bob: 6,
  /** The beam of an engine, about its own y. */ beam: 7,
} as const
/** Pieces that hold something up are drawn from any distance (`held`), and so are pieces that move: this is one more number in the same place. */
export const moving = (s: Style, how: keyof typeof MOVES): Style => [s[0], s[1], s[2], (s[3] % 2) + 2 + MOVES[how] * 10]

export const MOVE = /* glsl */ `
void cityMove(inout vec3 p, inout vec3 n, vec3 size){
  float how = floor(aStyle.w * .1 + .001);
  if (how < .5) return;
  float s = fract(aBase.w) * 6.2832, t = uTime;
  if (how < 2.5 || abs(how - 5.) < .5) {
    float a = how < 1.5 ? t * .55 : how < 2.5 ? t * 11. : -t * 1.9;
    mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); p.xy = m * p.xy; n.xy = m * n.xy;
  } else if (abs(how - 6.) < .5) p.z += (sin(t * .8 + s) * .05 + sin(t * 1.7 + s * 3.) * .015) / size.z;
  else {
    float u = fract(t / 7. + s), a = how < 3.5 ? .62 * smoothstep(.72, .78, u) * (1. - smoothstep(.86, .9, u)) + .05 * sin(u * 90.) * (1. - smoothstep(.9, .97, u)) * step(.9, u) : how < 4.5 ? sin(t * 1.3 + s) * .1 + sin(t * 2.9 + s * 2.) * .035 : sin(t * 1.5) * .17;
    mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec3 q = p * size, w = n / size; q.xz = m * q.xz; w.xz = m * w.xz; p = q / size; n = w * size;
  }
}
`

export const SKINS = /* glsl */ `
/** The nearest stone in a wall of them: how far to the next one, its number, and which way is out from its middle. */
vec2 skinStone(vec2 q, float seed, out vec2 dir){
  vec2 i = floor(q), f = fract(q), c = vec2(0.); float a = 9., b = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = i + g; float h = h21(o + seed * 17.);
    vec2 r = g + .5 + vec2(mod(o.y, 2.) * .5 - .25, 0.) + (vec2(h, fract(h * 57.31)) - .5) * vec2(.6, .5) - f;
    float d = mix(length(r), max(abs(r.x), abs(r.y)), .55);
    if (d < a) { b = a; a = d; c = r; id = h; } else if (d < b) b = d;
  }
  dir = -c; return vec2(b - a, id);
}
void citySkin(float pat, vec3 p, inout vec3 col, inout float rough, inout float metal){
  float old = clamp(metal, 0., 1.); metal = 0.;
  bool ridge = pat > 37.5; if (ridge) pat = pat < 38.5 ? 22. : 28.;
  vec3 n = normalize(vLN / vSz);
  bool curved = dot(fwidth(vLN), vec3(1.)) > 2e-5, lid = !curved && abs(n.z) > .995;
  float px = max(length(fwidth(p)), 1e-4), k = 1. - smoothstep(.025, .1, px), fine = 1. - smoothstep(.006, .028, px);
  // Along the surface: level, and up.
  vec3 E, S; vec2 q;
  if (ridge && abs(n.x) < .8) {
    E = vec3(1., 0., 0.); S = normalize(cross(n, E)) * (n.y > 0. ? -1. : 1.); q = vec2(p.x + (n.y > 0. ? 7. : 0.), (.5 * vSz.y - abs(p.y)) * length(vec2(1., vSz.z / (.5 * vSz.y))));
  } else if (curved) {
    E = normalize(vec3(-p.y, p.x, 0.) + 1e-5); S = cross(n, E);
    q = vec2(atan(p.y, p.x) * .5 * vSz.x, p.z * (pat == 28. || pat == 22. ? length(vec2(1., .5 * vSz.x / vSz.z)) : 1.));
  } else { E = lid ? vec3(1., 0., 0.) : normalize(vec3(-n.y, n.x, 0.)); S = cross(n, E); q = vec2(dot(p, E), dot(p, S)); }
  float big = vn3(p * 2.1 + vSeed * 40.), mid = vn3(p * 8. + vSeed * 23.), up = vWN.z;
  float grain = fine > .01 ? vn3(p * 46. + vSeed * 7.) : .5;
  vec3 t = vec3(0.); float moss = 0., edge = 0., occ = 1.;
  // No edge is as sharp as a box.
  if (!curved && max(abs(vLN.x), max(abs(vLN.y), abs(vLN.z))) > .9995) {
    vec3 h = vSz * .5, c = p - vec3(0., 0., h.z), e = h - abs(c);
    float r = min(.024, .35 * min(h.x, min(h.y, h.z))) * (.7 + .6 * mid);
    vec3 b = (1. - smoothstep(vec3(0.), vec3(r), e)) * sign(c) * (1. - abs(vLN));
    t += b * .8; edge = max(abs(b.x), max(abs(b.y), abs(b.z)));
  }
  if (pat < 20.5) {
    vec2 d; vec2 s = skinStone(q / vec2(.19, .105), vSeed, d);
    float j = smoothstep(.02, .15, s.x), tone = fract(s.y * 7.13);
    col *= mix(1.02, .7 + .62 * s.y, k); col = mix(col, col * (tone < .4 ? vec3(1.16, 1.0, .78) : vec3(.9, .97, 1.08)), k * .7);
    col *= .84 + .32 * mid + (grain - .5) * .3 * fine;
    // Dry joints: nothing in them but shade.
    col *= mix(.93, mix(.2, 1., j), k); occ = mix(1., mix(.5, 1., j), k);
    t += (E * d.x + S * d.y) * (1. - smoothstep(.03, .34, s.x)) * 1.5; t += (E * (mid - .5) + S * (big - .5)) * .3;
    moss = 1.;
  } else if (pat < 21.5) {
    float r = floor(q.y / .13), w = .2 + .13 * h21(vec2(r, vSeed * 9.)), u = q.x / w + h21(vec2(r, 3.)) * 5.; vec2 f = vec2(fract(u) * w, fract(q.y / .13) * .13), sz = vec2(w, .13);
    float id = h21(vec2(floor(u), r) + vSeed * 31.); vec2 e = min(f, sz - f); float g = min(e.x, e.y) + (mid - .5) * .008;
    float j = smoothstep(.002, .009 + px, g);
    col *= mix(1., .84 + .32 * id, k) * (.86 + .28 * mid) * (1. + (grain - .5) * .22 * fine);
    col = mix(col, col * vec3(1.1, 1., .86), k * fract(id * 9.) * .6);
    col = mix(col, mix(vec3(.2, .19, .16), col, j), k * .8); occ = mix(1., mix(.7, 1., j), k);
    vec2 b = (1. - smoothstep(vec2(.003), vec2(.022), e)) * sign(f - sz * .5); t += (E * b.x + S * b.y) * .7;
    moss = .8;
  } else if (pat < 22.5) {
    float r = floor(q.y / .1); vec2 f; float u = q.x / .085 + h21(vec2(r, vSeed * 5.)) * 9.; float id = h21(vec2(floor(u), r) + 7.);
    // Every one split its own width and hung a little higher or lower.
    float lift = (id - .5) * .3; f = vec2(fract(u), fract(q.y / .1) + lift);
    float side = min(f.x, 1. - f.x) * .085, butt = f.y < 0. ? 1. : smoothstep(.12, 0., f.y);
    col *= mix(.93, (.66 + .66 * id) * (.8 + .4 * vn(vec2(q.x * 70., q.y * 5. + id * 9.))), k);
    col = mix(col, vec3(dot(col, vec3(.4, .4, .2))) * 1.15, .4 * old * smoothstep(.3, .7, mid));
    float gap = (1. - smoothstep(.002, .007, side)) * k, shade = (f.y < 0. ? 1. : smoothstep(.72, 1., f.y)) * k;
    col *= (1. - .7 * gap) * (1. - .55 * shade); occ = 1. - .4 * max(gap, shade);
    t += S * (-.5 * butt * step(0., f.y) + .16) * k + E * (id - .5) * .35; rough = .74 + .2 * mid;
    moss = 1.1;
  } else if (pat < 24.5) {
    vec2 w = pat < 23.5 ? q.yx : q; float b = w.x / .092 + .5, id = h21(vec2(floor(b), vSeed * 13. + floor(w.y / 1.3 + h21(vec2(floor(b), 4.)) * 3.))), f = fract(b), e = min(f, 1. - f) * .092;
    float g = vn(vec2(w.x * 62. + id * 20. + 1.6 * vn(w * vec2(9., 2.5) + id * 40.), w.y * 3.2));
    col *= mix(1., (.76 + .46 * id) * (.74 + .5 * g), k); col = mix(col, vec3(dot(col, vec3(.35, .45, .2))), .5 * old * (.4 + .6 * mid));
    // A knot in one board out of three.
    vec2 kn = vec2((f - .5) * .092, (fract(w.y / .62 + id * 7.) - .5) * .62); float knot = (1. - smoothstep(.006, .02, length(kn * vec2(1., .62)))) * step(.62, id); col *= 1. - .6 * knot * fine;
    float gap = (1. - smoothstep(.0015, .006 + px * .6, e)) * k; col *= 1. - .78 * gap; occ = 1. - .45 * gap;
    vec3 A = pat < 23.5 ? S : E; t += A * sign(f - .5) * (1. - smoothstep(0., .016, e)) * .6 + A * (id - .5) * .14 + A * (g - .5) * .25 * fine;
    // Damp has crept up from the ground.
    col *= lid ? 1. : mix(.62, 1., smoothstep(-.02, .26 + .2 * mid, p.z)); rough = mix(.55, .86, mid); moss = .75;
  } else if (pat < 25.5) {
    float b = q.y / .13, id = h21(vec2(floor(b), vSeed * 13.)), y = fract(b) * 2. - 1., e = 1. - abs(y);
    if (lid) { y = 0.; e = 1.; }
    float g = vn(vec2(q.x * 3.4 + id * 30., q.y * 58. + 1.5 * vn(q * vec2(2., 9.))));
    col *= mix(1., (.78 + .42 * id) * (.76 + .46 * g), k); col = mix(col, vec3(dot(col, vec3(.35, .45, .2))), .45 * old * mid);
    float seam = 1. - smoothstep(.03, .2, e); col *= 1. - .72 * seam * k; col = mix(col, vec3(.42, .37, .29), .75 * (1. - smoothstep(.03, .07, e)) * k * step(.25, mid)); occ = 1. - .4 * seam * k;
    t += S * y * abs(y) * 1.15 + S * (g - .5) * .2 * fine; col *= mix(.68, 1., smoothstep(0., .3, p.z)); moss = .7;
  } else if (pat < 26.5) {
    if (lid) {
      float r = length(p.xy) + (vn(p.xy * 3.) - .5) * .07, R = vSz.x * .5, a = atan(p.y, p.x); float ring = vn(vec2(r * 95., 2.)) * .6 + vn(vec2(r * 34., 7.)) * .4;
      col = mix(vec3(.5, .27, .13), vec3(.24, .085, .04), smoothstep(R * .75, R * .1, r)) * mix(1., .62 + .7 * ring, k); col *= 1. - .5 * smoothstep(.93, .99, vn(vec2(a * 9., 5.)) + .3 * (1. - r / R)) * fine;
      col = mix(col, vec3(.09, .045, .03), smoothstep(R * .86, R * .9, r)); col = mix(col, vec3(dot(col, vec3(.33))) * vec3(1.05, 1., .92), .55 * old); rough = .8; t += vec3((ring - .5) * normalize(p.xy + 1e-4) * .3, 0.);
    } else {
      // Long furrows that part and meet again.
      float w = 1.9 * vn(q * vec2(2.6, 1.1) + vSeed * 30.), x = q.x * 15. + w * 2.6;
      float a = vn(vec2(x, q.y * 1.5)), b = vn(vec2(x + .3, q.y * 1.5)), c = vn(vec2(x * 3.1, q.y * 5.)), r = smoothstep(.2, .62, a * .78 + c * .22) * (1. - .45 * smoothstep(.62, .72, vn(vec2(x * 5., q.y * 2.2 + 7.))) * fine);
      col *= mix(1., mix(.3, 1.24, r) * (.84 + .32 * c), k); col = mix(col, vec3(dot(col, vec3(.33))) * 1.2, .3 * r * smoothstep(.35, .75, big)); occ = mix(1., mix(.5, 1., r), k);
      t += E * (a - b) * 3.2 * k; moss = 1.15;
    }
  } else if (pat < 27.5) {
    vec2 d; vec2 s = skinStone(q * 21., vSeed, d); t += (E * d.x + S * d.y) * .16 * fine + (E * (mid - .5) + S * (big - .5)) * .12;
    float band = abs(fract(q.y / .36 + .1) - .5) * .36, seam = (1. - smoothstep(.012, .012 + px, band)) * k, stud = seam * (1. - smoothstep(.006, .009, length(vec2((fract(q.x / .05) - .5) * .05, band))));
    float tar = smoothstep(.35, .8, big * .6 + mid * .4), green = old * smoothstep(.5, .72, vn(vec2(q.x * 9., q.y * 1.3) + vSeed * 9.) * .6 + mid * .4 + seam * .12 - .1 * up);
    col *= mix(.92, .4, tar * .75) * (1. - .3 * seam) * (1. + stud * .8); metal = .92; rough = .2 + .2 * tar + .12 * grain;
    col = mix(col, vec3(.17, .4, .31) * (.7 + .6 * grain), green); metal *= 1. - green; rough = mix(rough, .85, green); t += S * seam * sign(fract(q.y / .36 + .1) - .5) * .3;
  } else if (pat < 28.5) {
    float r = q.y / .19 + .22 * vn(vec2(q.x * 7., 3.)), f = fract(r), id = floor(r);
    vec2 s = vec2(q.x * 64. + 3. * vn(q * vec2(4., 3.)), q.y * 4.6 + id * 3.); float a = vn(s), b = vn(s + vec2(.4, 0.)), c = vn(s * vec2(2.7, 1.3) + 9.);
    col *= mix(.95, (.58 + .62 * a) * (.72 + .5 * c), k); col *= .85 + .3 * big;
    // The hem of every course is thick and throws a shadow on the one below.
    float hem = smoothstep(.2, .02, f), shade = smoothstep(.78, .99, f); col *= 1. + k * (.22 * hem - .42 * shade); occ = 1. - .3 * shade * k;
    col = mix(col, vec3(dot(col, vec3(.36, .42, .22))) * vec3(.92, .93, .9), .62 * old * smoothstep(.2, .8, big + (mid - .5) * .5));
    if (n.z < -.2) col *= .4;
    t += E * (a - b) * 1.5 * k - S * hem * .4 * k; moss = .8;
  } else if (pat < 29.5) {
    float w = .062, id = curved ? h21(vec2(floor(vSeed * 900.), 1.)) : h21(vec2(floor(q.x / w), vSeed * 9.)), x = curved ? 0. : fract(q.x / w) * 2. - 1., z = q.y / .2 + id * 5., f = fract(z), e = min(f, 1. - f) * .2;
    if (lid) { col *= .55; } else {
      float knot = 1. - smoothstep(.003, .008 + px * .5, e), pale = smoothstep(.034, .008, f * .2) * step(.008, e);
      col *= mix(1., (.8 + .36 * h21(vec2(floor(z), id * 50.))) * (.9 + .2 * vn(vec2(q.x * 90., q.y * 3.))), k); col = mix(col, col * vec3(1.18, 1.02, .62), old * big);
      col = mix(col, vec3(.62, .58, .42), .45 * pale * k); col *= 1. - .62 * knot * k; t += S * (f < .5 ? -1. : 1.) * smoothstep(.022, .004, e) * .5;
      if (!curved) { col *= mix(.88, 1. - .8 * smoothstep(.72, 1., abs(x)), k); t += E * x * .95; occ = mix(1., 1. - .5 * smoothstep(.7, 1., abs(x)), k); }
      rough = .34 + .3 * mid;
    }
  } else if (pat < 30.5) {
    vec2 c = q / .05, i = floor(c), f = fract(c) - .5; bool over = mod(i.x + i.y, 2.) < .5; float a = over ? f.x : f.y, b = over ? f.y : f.x, id = h21(over ? vec2(i.y, 1.) : vec2(i.x, 2.));
    col *= mix(.86, (.72 + .5 * id) * (over ? 1.06 : .84) * (1. - .55 * smoothstep(.36, .5, abs(b))) * (1. - .3 * smoothstep(.3, .5, abs(a))) * (.86 + .28 * vn(over ? vec2(q.x * 9., q.y * 160.) : vec2(q.x * 160., q.y * 9.))), k);
    t += ((over ? E : S) * a * 1.1 + (over ? S : E) * b * .5) * fine; col *= mix(.72, 1., smoothstep(0., .3, p.z)); occ = 1. - .3 * smoothstep(.36, .5, abs(b)) * fine;
  } else if (pat < 31.5) {
    float a = vn3(p * 5.3 + 3.), b = vn3(p * 17. + 11.), crack = smoothstep(.055, .0, abs(vn3(p * vec3(3.1, 3.1, 5.) + vSeed * 9.) - .5)) * smoothstep(.35, .6, big);
    col *= mix(1., .68 + .3 * a + .36 * b, k) * (1. + (grain - .5) * .3 * fine); col = mix(col, col * vec3(1.12, 1., .84), big); col *= 1. - .6 * crack * k; occ = 1. - .4 * crack * k;
    t += (vec3(vn3(p * 9. + 5.), a, b) - .5) * .85 * k; moss = 1.05;
  } else if (pat < 32.5) {
    // Lime on stone: brushed on every spring, washed off again every fall.
    float drip = vn(vec2(q.x * 7., q.y * .9) + vSeed * 20.), off = lid ? 0. : smoothstep(.74 - .3 * old, .79 - .3 * old, big * .72 + mid * .28 + .1 * (1. - smoothstep(0., .4, p.z)));
    col *= .9 + .14 * mid + (grain - .5) * .16 * fine; col = mix(col, col * vec3(.7, .68, .6), .5 * smoothstep(.5, .85, drip) * (.3 + old)); col = mix(col, col * vec3(.5, .52, .38), .75 * (1. - smoothstep(0., .12 + .26 * drip, p.z)) * (lid ? 0. : 1.));
    t += (E * (grain - .5) * .35 * fine + (E * (mid - .5) + S * (big - .5)) * .24);
    if (off > .01) { vec2 d; vec2 s = skinStone(q / vec2(.15, .09), vSeed, d); vec3 bare = vec3(.2, .175, .145) * (.6 + .8 * s.y) * mix(.3, 1., smoothstep(.02, .14, s.x)); col = mix(col, bare, off * k); t += (E * d.x + S * d.y) * smoothstep(.3, .03, s.x) * off; }
    moss = .35;
  } else if (pat < 33.5) {
    vec2 w = vWP.xy; float a = vn(w * 7. + uTime * .35), b = vn(w * 7.7 - uTime * .28 + 9.); t += (E * (a - .5) + S * (b - .5)) * .07; rough = .05; cityF0 = .16; col *= .3 + .2 * big;
  } else if (pat < 34.5) {
    vec2 c = abs(fract(q / (.17 + .5 * old)) - .5) * 2.; vec3 dark = col.brg * .22; float a = step(.62, c.x), b = step(.62, c.y); vec3 cloth = mix(col, dark, .5 * (a + b)); vec2 l = 1. - smoothstep(.03, .05, abs(c - .3)); cloth = mix(cloth, vec3(.75, .55, .12), .8 * max(l.x, l.y)); l = 1. - smoothstep(.02, .04, abs(c - .8)); cloth = mix(cloth, vec3(.75), .55 * max(l.x, l.y));
    col = mix(mix(col, dark, .35), cloth * (.86 + .28 * step(.5, fract((q.x + q.y) * 95.)) * fine), k);
  } else if (pat > 36.5) {
    vec3 s = vSz.x > max(vSz.y, vSz.z) ? vec3(2.5, 38., 38.) : vSz.y > vSz.z ? vec3(38., 2.5, 38.) : vec3(38., 38., 2.5); float g = vn3(p * s + vSeed * 20. + 1.4 * mid), h = vn3((p + .008) * s + vSeed * 20. + 1.4 * mid);
    col *= mix(1., .7 + .56 * g, k) * (.86 + .28 * big); col = mix(col, vec3(dot(col, vec3(.35, .45, .2))), .5 * old * (.4 + .6 * mid)); t += (E + S) * (g - h) * .7 * fine; rough = mix(.55, .86, mid); moss = .75;
  } else if (pat < 35.5) {
    float rust = smoothstep(.8 - .55 * old, .92 - .5 * old, big * .45 + mid * .4 + .22 * edge + .16 * (1. - smoothstep(0., .3, p.z))); col *= .9 + .2 * mid; col = mix(col, vec3(.21, .075, .028) * (.55 + .9 * grain), rust);
    col *= 1. + .5 * edge * (1. - rust); rough = mix(.3 + .15 * mid, .92, rust); metal = .25 * (1. - rust); t += (E * (mid - .5) + S * (big - .5)) * .06;
  } else {
    float wet = 1. - old; col *= (.7 + .5 * mid) * (1. + (grain - .5) * .5 * fine) * mix(1., .6, wet * smoothstep(.3, .7, big)); rough = mix(.92, .4, wet * smoothstep(.4, .7, big)); t += (vec3(vn3(p * 13.), mid, big) - .5) * .7 * k; moss = .7;
  }
  // Moss likes the top, the joints and the shade; lichen likes stone that nobody touches.
  if (moss > 0. && old > .02) {
    float g = big * .5 + mid * .32 + .26 * max(up, 0.) + .1 * (1. - occ) * 2. + (grain - .5) * .1;
    float m = smoothstep(.92 - .42 * old * moss, 1.04 - .4 * old * moss, g);
    if (pat < 21.5 || (pat > 30.5 && pat < 32.5)) { float l = smoothstep(.7, .76, vn3(p * 11. + 31.) * .7 + big * .3) * old * k; col = mix(col, fract(vSeed * 9. + big) < .3 ? vec3(.42, .26, .06) : vec3(.42, .44, .33), l * .6); }
    col = mix(col, mix(vec3(.028, .045, .01), vec3(.105, .13, .028), grain * .6 + mid * .4), m); rough = mix(rough, .97, m); t = mix(t, (vec3(grain, mid, big) - .5) * .9, m * .7); occ = mix(occ, 1., m * .6);
  }
  if (pat != 35. && moss > 0.) col *= 1. + .22 * edge * smoothstep(.3, .7, mid);
  cityOcc = occ;
  // From the model's own axes to the eye's.
  vec3 a1 = dFdx(p), a2 = dFdy(p), b1 = -dFdx(vViewPosition), b2 = -dFdy(vViewPosition); float e = dot(a1, a1), g = dot(a2, a2), f = dot(a1, a2), d = e * g - f * f; vec2 r = vec2(dot(t, a1), dot(t, a2));
  if (d > 1e-7 * e * g) cityTilt = ((g * r.x - f * r.y) * b1 + (e * r.y - f * r.x) * b2) / d * k;
  float l = length(cityTilt); if (l > 1.4) cityTilt *= 1.4 / l;
}
`
