import { must } from '../../../core/must'
import { CELLS, DEEP, HEAP_PLAN, SHEET_PLAN, VEIL } from './bake'
import { GUESTS } from './cast'
import { MANY } from './cells'
import { DOME } from './dome'
import { HEAPS, LID, SHEETS, SLOT } from './heaps'

/*
 * A walk through the clouds along a line of sight. Shapes and light are ready (see bake.ts); here they get their finest edges,
 * and what the sun, the sky and the ground send through them is added up on the way.
 * After Cloud Lab by Lovis Odin (MIT, see cloud-lab-license.txt).
 */

const f = (v: number) => v.toFixed(3)
const list = (forms: typeof HEAPS) =>
  `vec4[${forms.length}](${forms.map((q) => `vec4(${f(q.wide)}, ${f(q.high)}, ${f(q.mid)}, ${f(q.thick)})`).join(', ')})`

/** Where there is cloud: `cloudAt` puts what it finds into the g... below. */
export const SHAPES = /* glsl */ `
${CELLS}${DEEP}
uniform highp sampler3D uHeap, uSheet, uHeapLit, uSheetLit;
uniform highp sampler2D uCells2;
uniform sampler2D uAir, uMore;
uniform vec4 uBox, uLayer[2], uTower, uCut;
uniform vec3 uGo[2], uAt, uMid;
uniform vec4 uSheetK; uniform vec3 uHeapBox[${HEAPS.length * 2}];
const vec4 HEAPS[${HEAPS.length}] = ${list(HEAPS)};
const vec4 SHEETS[${SHEETS.length}] = ${list(SHEETS)};
const float HEAP_FRAY[${HEAPS.length}] = float[${HEAPS.length}](${HEAPS.map((q) => f(q.fray)).join(', ')}), SHEET_FRAY[${SHEETS.length}] = float[${SHEETS.length}](${SHEETS.map((q) => f(q.fray)).join(', ')});
/** Up to so many are put up one by one: where, how wide, and which, how far grown, turned how far. */
const int GUESTS = ${GUESTS};
uniform vec4 uGuest[GUESTS], uGuestK[GUESTS]; uniform int uGuests;
const vec3 HP = vec3(${HEAP_PLAN.side}., ${HEAP_PLAN.side}., ${HEAP_PLAN.tall}.), SP = vec3(${SHEET_PLAN.side}., ${SHEET_PLAN.side}., ${SHEET_PLAN.tall}.);
// What was found: how deep inside in kilometers, where in its block, how far in it a kilometer is, where in the cloud, units to a kilometer, how thick, how grown.
float gLod = 0., gFoot = 0., gFray = 1., gD, gLess, gU, gThick, gFull = 1.; vec3 gAt, gPer, gQ; bool gSheet, gStands = false; vec4 gForm; vec2 gTurn = vec2(1., 0.);
// The square one is in, what stands there and where that begins and ends.
ivec3 cellId; vec4 cellA, cellB; vec3 cellMid; float cellIn, cellOut, cellEnd;
float shiftOf(float j){ return fract(mod(j, ${MANY}.) * .618034); }
/** Loads the square around p, when it is another one than before. */
void square(vec3 p, vec3 ray, int n){
  vec4 l = uLayer[n]; vec2 g = (p.xy - uGo[n].xy) / l.y; float j = floor(g.y); g.x -= shiftOf(j); ivec3 id = ivec3(floor(g.x), j, n);
  if (id == cellId) return;
  cellId = id;
  ivec2 at = ivec2(((id.xy % ${MANY}) + ${MANY}) % ${MANY}); at.y += ${MANY} * n;
  cellA = texelFetch(uCells2, ivec2(at.x * 2, at.y), 0); cellB = texelFetch(uCells2, ivec2(at.x * 2 + 1, at.y), 0);
  vec2 corner = vec2(float(id.x) + shiftOf(j), j) * l.y + uGo[n].xy;
  // How far it is to the next square.
  vec2 inv = 1. / (abs(ray.xy) + 1e-5), to = (vec2(ray.x > 0. ? corner.x + l.y : corner.x, ray.y > 0. ? corner.y + l.y : corner.y) - uAt.xy) * sign(ray.xy) * inv;
  cellEnd = min(to.x, to.y);
  int w = int(cellA.y + .5); vec3 u = vec3(cellA.z / HEAPS[w].x); u.z *= cellA.w;
  cellMid = vec3(corner + cellB.xy, l.x + cellB.z);
  vec3 half_ = uHeapBox[w * 2 + 1] * u, c = cellMid + uHeapBox[w * 2] * u - uAt, r = 1. / (abs(ray) + 1e-6) * mix(vec3(-1.), vec3(1.), step(0., ray));
  vec3 a = (c - half_) * r, b = (c + half_) * r, lo = min(a, b), hi = max(a, b);
  cellIn = max(lo.x, max(lo.y, lo.z)); cellOut = min(hi.x, min(hi.y, hi.z));
  if (cellA.x < .01 || cellOut < cellIn) { cellIn = 1e6; cellOut = -1.; }
}
/** From sixty-four cells instead of eight: a thin plate that is as smooth as glass would show every one of them. */
vec4 smoothly(highp sampler3D t, vec3 at, vec3 size, float lod){
  vec3 p = at * size - .5, i = floor(p), f = p - i, g = 1. - f, a = g * g * g / 6., b = 2. / 3. - .5 * f * f * (2. - f), c = 2. / 3. - .5 * g * g * (2. - g), e = f * f * f / 6., s0 = a + b, s1 = c + e, h0 = (i - .5 + b / s0) / size, h1 = (i + 1.5 + e / s1) / size;
  return mix(mix(mix(textureLod(t, h1, lod), textureLod(t, vec3(h0.x, h1.yz), lod), s0.x), mix(textureLod(t, vec3(h1.x, h0.y, h1.z), lod), textureLod(t, vec3(h0.xy, h1.z), lod), s0.x), s0.y), mix(mix(textureLod(t, vec3(h1.xy, h0.z), lod), textureLod(t, vec3(h0.x, h1.y, h0.z), lod), s0.x), mix(textureLod(t, vec3(h1.x, h0.yz), lod), textureLod(t, h0, lod), s0.x), s0.y), s0.z);
}
const vec3 HEAP_CELLS = HP * vec3(${HEAP_PLAN.n}., ${HEAP_PLAN.n}., ${HEAP_PLAN.high}.);
void heap(vec3 p, vec3 mid, float slot, float wide, float tall, float grown, vec2 seed, vec2 turn){
  vec4 form = HEAPS[int(slot + .5)]; float u = wide / form.x;
  vec3 q = (p - mid) / vec3(u, u, u * tall); q.xy = vec2(turn.x * q.x + turn.y * q.y, turn.x * q.y - turn.y * q.x); vec3 uv = vec3(q.xy / form.x + .5, (q.z - form.z) / form.y + .5);
  if (any(lessThan(uv, vec3(.004))) || any(greaterThan(uv, vec3(.996)))) return;
  vec3 at = (vec3(mod(slot, HP.x), mod(floor(slot / HP.x), HP.y), floor(slot / (HP.x * HP.y))) + uv) / HP;
  // One that comes or goes keeps its size and gets thin: first one sees through its edges, at last through all of it. (Eaten away from outside it would be a gray ring, then crumbs.)
  float to = 1. - clamp(grown, 0., 1.), full = exp(-7.2 * to) * smoothstep(0., .07, grown), less = to * to * .2, d = deep(textureLod(uHeap, at, gLod).r) - less;
  if (d > gD) { gStands = false; gD = d; gLess = less; gAt = at; gPer = 1. / (form.xxy * HP); gQ = q + vec3(seed, seed.x) * 9.; gU = u; gFull = full; gThick = form.w * full; gSheet = false; gForm = vec4(form.z, form.y, tall, slot); gFray = HEAP_FRAY[int(slot + .5)] * (1. + .3 * to); if (int(slot + .5) == ${SLOT.anvil}) gFray *= 1. - .85 * smoothstep(7., 8.2, q.z) * smoothstep(1.5, 3., length(q.xy + vec2(1.6, 0.))); if (int(slot + .5) == ${SLOT.pileus}) { vec4 cap = vec4(${must(HEAPS[SLOT.pileus]!.cap, 'cap').map(f).join(', ')}); float cloud = max(smoothstep(.1, .3, abs(length((q - cap.xyz) / vec3(1., 1., .62)) - cap.w)), smoothstep(.45, .25, q.z - cap.z)); gFray *= cloud; gThick *= mix(${VEIL}, 1., cloud); } gTurn = turn; if (gFray < .5 && d > -.1 && gLod < .5) gD = mix(deep(smoothly(uHeap, at, HEAP_CELLS, 0.).r) - less, d, max(0., gFray * 2.)); }
}
void guest(vec3 p, int i){ vec4 g = uGuest[i], k = uGuestK[i]; float was = gD; heap(p, g.xyz, k.x, g.w, 1., k.y, vec2(k.x * .37, k.x * .11), k.zw); if (gD > was) gStands = true; }
/** Where a line of sight goes in and out of one. */
vec2 guestSpan(vec3 ray, int i){
  vec4 g = uGuest[i], k = uGuestK[i]; int w = int(k.x + .5); float u = g.w / HEAPS[w].x; vec2 t = k.zw; mat2 m = mat2(t.x, -t.y, t.y, t.x);
  vec3 half_ = uHeapBox[w * 2 + 1] * u, mid = uHeapBox[w * 2] * u, c = g.xyz - uAt; c.xy = m * c.xy; c += mid;
  vec3 d = vec3(m * ray.xy, ray.z), r = 1. / (abs(d) + 1e-6) * mix(vec3(-1.), vec3(1.), step(0., d)), a = (c - half_) * r, b = (c + half_) * r, lo = min(a, b), hi = max(a, b);
  return vec2(max(0., max(lo.x, max(lo.y, lo.z))), min(hi.x, min(hi.y, hi.z)));
}
float slowly, swell;
/** The same tile comes round again and again: something slower than it hides that. */
float slow(vec3 p, int n){ vec2 q = (p.xy - uGo[n].xy) / uLayer[n].z; return textureLod(uCells, vec3(q * .0137, .3), 0.).r + textureLod(uCells, vec3(q * .031, .7), 0.).r - 1.; }
/** Heaps on the top of a closed sheet, miles across. */
float heave(vec3 p, int n){ vec2 q = (p.xy - uGo[n].xy) / uLayer[n].z; float a = textureLod(uCells, vec3(q * .013, .5), 0.).r; return a * .55 + .45 * textureLod(uCells, vec3(mat2(.8, .6, -.6, .8) * q * .034 + a * .55, .2), 0.).g; }
void sheet(vec3 p, int n, float slot, float amount){
  vec4 form = SHEETS[int(slot + .5)]; float u = uLayer[n].z;
  vec3 q = (p - vec3(uGo[n].xy, uLayer[n].x)) / u, uv = vec3(q.xy / form.x, (q.z - form.z) / form.y + .5);
  if (uv.z < .004 || uv.z > .996) return;
  vec3 at = vec3(uv.xy, (slot + uv.z) / SP.z);
  float less = (1. - amount) * 1.1 - slowly * .7 * (1.3 - amount) - smoothstep(.75, 1., amount) * .3 * smoothstep(.0, .5, q.z) * smoothstep(1.7, 1.1, q.z) + (.5 - swell) * 1.7 * smoothstep(.1, 1.1, q.z); if (slot > ${LID.swell - 0.5}) less = 1.1 - amount * 1.1;
  float d = deep(textureLod(uSheet, at, gLod).r) - less;
  if (d > gD) { gStands = false; gD = d; gLess = less; gAt = at; gPer = 1. / (form.xxy * SP); gQ = q; gU = u; gThick = form.w; gFull = 1.; gSheet = true; gForm = vec4(form.z, form.y, 1., slot); gFray = SHEET_FRAY[int(slot + .5)] * (1. - .85 * smoothstep(.35, .8, less)); gTurn = vec2(1., 0.); }
}
/** When one looks down on the city a closed sky opens over it: always in the same place, whichever way one turns. */
float giveWay(vec3 p){ return uCut.x <= 0. ? 0. : uCut.x * smoothstep(1.25, .75, length((p.xy - uMid.xy) / uCut.yz)); }
`

/** What everything that is walked through adds to. */
export const LIGHT = /* glsl */ `
uniform vec3 uSun, uKey, uFill, uBack, uTown; uniform float uNight;
uniform vec4 uBolt, uHazy;
uniform float uTime;
uniform sampler2D uCloud;
vec4 sum = vec4(0.); float left = 1., far_ = 0., flash = 0., rate = 0.;
/** The nearest of it that is more than a breath: how far off, and how much of the wind it goes along with. What is behind that must not have a say in where its edge goes. */
vec3 near_ = vec3(0.);
void nearest(vec3 e){ if (e.x > .03 && near_.x < 1.) near_ += smoothstep(.03, .2, e.x) * (1. - near_.x) * vec3(1., e.yz / e.x); }
#ifdef COUNT
float stops = 0.;
#endif
float lobe(float mu, float g){ float d = 1. + g * g - 2. * g * mu; return (1. - g * g) / (d * sqrt(d)); }
/** Where a line of sight is between two heights. */
vec2 slab(float z0, float z1, float dz){ float a = (z0 - uAt.z) / dz, b = (z1 - uAt.z) / dz; return vec2(max(min(a, b), 0.), max(a, b)); }
`
/**
 * `clouds(what, from, to, ...)` adds them to `sum`; `left` is how much one still sees through.
 *
 * A line of sight goes in long steps where there is nothing, and in steps shorter than the finest folds along the skin of a cloud and into it. In between two
 * stops the edge is not looked for but worked out: from how deep inside both ends are follows how much there is between them. So two
 * neighbors never disagree, there is nothing to shake up and no grain to smooth away. Whatever is finer than a pixel is read from a
 * blurred copy of the noise.
 */
export const WALK = /* glsl */ `
${DOME}
uniform float uUnder, uPx, uSoft;
const float ERODE = 1.38, OUT = -.018, WIDE = .199;
// Leaning, or a flat deck would cut every repeat of the noise at the same height and show stripes.
const mat3 LEAN = mat3(0.4102, 0.8330, -0.3712, -0.6048, 0.5532, 0.5729, 0.6825, -0.0105, 0.7308);
float fray(vec3 q, float d){
  if (gFray < .02) return d;
  // Clouds take minutes to become others.
  q = LEAN * q; vec3 go = uTime * vec3(-.0004, .00006, -.0002);
  float la = max(0., gFoot + .57), lb = max(0., gFoot + 1.94), lc = max(0., gFoot + 3.25), k = ERODE * gFray;
  vec4 a = textureLod(uCells, q * 1.48 + go, la); d += k * (.16 * cell(a) + .101 * (a.r - .5));
  // Smooth ones have no use for the finer two, and they do not reach far.
  if (lb > 4.6 || gFray < .2 || d < OUT - .065 * k) return d;
  vec4 b = textureLod(uCells, q * 3.84 + .047 * (a.brg - .5) + go * 1.72, lb); d += k * .096 * cell(b);
  if (lc > 4.2 || d < OUT - .035 * k) return d;
  vec4 c = textureLod(uCells, q * 9.5 + .052 * (b.rab - .5) + go * 2.96, lc); return d + k * (.052 * cell(c) + .029 * (c.r - .5));
}
/** How much is between two places so deep inside: thickness() added up over a straight line, and the other way round. */
float heapUp(float x){ return x <= 0. ? 0. : x < 1. ? x * x * x * (1. - .5 * x) : x - .5; }
float heapAt(float y){ return y <= 0. ? 0. : y < .5 ? pow(y, .3333333) * (1. + .26 * pow(y * 2., .575)) : y + .5; }
vec4 lit(vec3 at, float lod){ return gSheet ? textureLod(uSheetLit, at, lod) : textureLod(uHeapLit, at, lod); }
/** What gets down to a place through the clouds over it. */
float through(vec3 p){
  // Not a cloud's own foot: it would lie in its own shade.
  float under = smoothstep(-4., -22., p.z - uLayer[0].x); if (under <= 0.) return 1.;
  vec2 v = (p.xy + uSun.xy / max(uSun.z, .12) * (uLayer[0].x - p.z) - uBox.xy) * uBox.zw, s = texture(uCloud, v).rg, e = smoothstep(.5, .4, abs(v - .5));
  // Nobody knows about the shadows farther out.
  return mix(1., mix(1., s.r, e.x * e.y) * (1. - s.g), under);
}
/** lid: how much of a closed sheet it is stuck in, seen from below. */
vec3 scatter(float k, float mu, float phase, vec3 p, float dark, float lid){
  vec3 sun_ = vec3(gTurn.x * uSun.x + gTurn.y * uSun.y, gTurn.x * uSun.y - gTurn.y * uSun.x, uSun.z), dir = sun_ * gPer;
  // The first two hundred meters towards the sun as finely as the edge itself, the rest from what is kept.
  float d1, k2; vec4 kept, here, near, wide = lit(gAt + vec3(0., 0., .042 / (gSheet ? SP.z : HP.z)), 3.3);
  if (gFray < .4 && !gSheet) {
    d1 = deep(smoothly(uHeap, gAt + dir * .035, HEAP_CELLS, 0.).r) - gLess; k2 = smoothly(uHeap, gAt + .128 * dir, HEAP_CELLS, 0.).g;
    kept = smoothly(uHeapLit, gAt + .205 * dir, HEAP_CELLS * .5, 0.); here = smoothly(uHeapLit, gAt, HEAP_CELLS * .5, 0.); near = smoothly(uHeapLit, gAt, HEAP_CELLS * .25, 1.);
  } else {
    d1 = deep(gSheet ? textureLod(uSheet, gAt + dir * .035, gLod).r : textureLod(uHeap, gAt + dir * .035, gLod).r) - gLess; k2 = gSheet ? textureLod(uSheet, gAt + .128 * dir, gLod).g : textureLod(uHeap, gAt + .128 * dir, gLod).g;
    kept = lit(gAt + .205 * dir, 0.); here = lit(gAt, 0.); near = lit(gAt, 1.7);
  }
  if (abs(d1) < .28) d1 = fray(gQ + sun_ * .035, d1);
  float k1 = thickness(d1);
  // Through a thin one comes more light, from the sun and from the sky.
  float rich = sqrt(gFull); here.g = mix(1., here.g, rich); wide.g = mix(1., wide.g, rich);
  float tau = (.014 * k + .063 * k1 + .128 * k2) * gThick + (1. / max(.022, kept.r) - 1.) / .24 * gFull;
  float h = clamp((gQ.z + .22) / (gForm.x * 2.2), 0., 1.), open = here.g;
  float many = (.47 + .103 * mu) * exp(-.32 * tau) + (.18 + .02 * mu) * exp(-.094 * tau) + .05 * exp(-.034 * tau);
  float around = near.b * .31 + wide.b * .4;
  // Between two heads one sees less of the sky than on top of one.
  float crown = .42 + .58 * smoothstep(.15, .72, wide.g);
  vec3 fill = uFill * (.038 + .095 * h + (.16 + .34 * h) * open) * crown + uBack * (.245 + .19 * (1. - h));
  fill += here.a * .24 * (uBack * .76 + uKey * .041 + uFill * .092);
  // The swell of a closed sky: its hollows are thin and pale, what hangs down is dark, and one side of each wave is turned to where the light is.
  if (gSheet && gForm.w > ${LID.swell - 0.5}) { vec3 go = vec3(normalize(dir.xy + 1e-6) * .3 * gPer.xy, 0.); fill *= (.5 + .95 * smoothstep(.3, 1.6, gQ.z)) * (1. - 1.5 * (textureLod(uSheet, gAt + go, 1.).r - textureLod(uSheet, gAt - go, 1.).r)); }
  // Town lights from below.
  fill += uTown * here.a * (1. - h) * (.25 + 1.1 * exp(-.5 * (k + k1))) * exp(-dot(p.xy - uMid.xy, p.xy - uMid.xy) / (uHazy.z * uHazy.z));
  float back = smoothstep(.03, .91, -mu), shoulder = mix(1., .34 + .7 * open * crown, back);
  // A black cloud is black from below. Its head is as white as any.
  float sun = through(p) * (1. - lid);
  // Between two closed decks light comes from everywhere, and it is gray, not blue.
  float shut = (1. - sun) * (1. - lid) * smoothstep(.45, .95, uLayer[0].w) * (gSheet ? 0. : 1.); fill = mix(fill, vec3(dot(fill, vec3(.3, .6, .1))) * mix(vec3(1.62, 1.72, 1.86), vec3(.95, 1.1, 1.5), uNight), shut * .8);
  float under = dark * (1. - .9 * smoothstep(.12, .62, h));
  return (uKey * sun * (phase * exp(-tau) * 1.1 + many + around * crown) * (.4 + .6 * crown) * (1. - .8 * under) + fill * (.6 + .4 * sun) * (1. - .62 * under)) * shoulder;
}
/** How closed the sheet is at a place, and what is slow about it. */
vec3 slowOnes(vec3 p, int what, float amount){
  // It ends where one stands that wants to be seen.
  if (what == 0) for (int i = 0; i < uGuests; i++) amount *= 1. - uGuestK[i].y * smoothstep(.52, .36, length(p.xy - uGuest[i].xy) / uGuest[i].w) * step(uLayer[0].x - 6., uGuest[i].z + uGuest[i].w * .1);
  return vec3(what == 0 ? amount * smoothstep(.45, .85, texture(uAir, (p.xy - uBox.xy) * uBox.zw).r) : amount, slow(p, what), heave(p, what)); }
vec2 spans[GUESTS];
/** The sheet: from how high to how high, how much of it there is, and what was asked about it last. */
vec2 flat_; float amount, asked, low_; vec3 ask0, ask1; bool inside;
/** Seen from below a closed sheet has nothing but itself in it: a heap that looks out of it would be a white crumb in a gray sky. */
void swallow(float closed, float z){ if (gStands) return; float off = closed * low_ * smoothstep(flat_.x, mix(flat_.x, flat_.y, .2), z) * 1.4; gD -= off; gLess += off; }
/** What there is at a place so far along; how far one can go at least when there is nothing. */
float find(vec3 p, float t, vec3 ray, int what, vec2 zone){
  float hop = 1e5; gD = -9.; gU = 14.; gStands = inside = false;
  if (what == 0) for (int i = 0; i < uGuests; i++) if (t < spans[i].y) { if (t < spans[i].x) hop = min(hop, spans[i].x - t + .02); else { inside = true; guest(p, i); } }
  if (t < zone.x) return min(hop, zone.x - t + .02);
  if (t >= zone.y) return hop;
  square(p, ray, what);
  if (t < cellOut) { if (t < cellIn) hop = min(hop, cellIn - t + .02); else { heap(p, cellMid, cellA.y, cellA.z, cellA.w, cellA.x, cellB.ww * vec2(1., 3.7), vec2(1., 0.)); inside = true; } }
  else hop = min(hop, max(cellEnd - t, 0.) + .06);
  if (amount < .02) return hop;
  float to = ray.z < 0. ? (p.z - flat_.y) / -ray.z : (flat_.x - p.z) / ray.z;
  if (to > 0.) return min(hop, to + .05);
  if (p.z <= flat_.x || p.z >= flat_.y) return hop;
  // Weather and the slow swell change over hundreds of steps: ask every now and then, always at the same places, and go from one to the other.
  float a = floor(t / 24.) * 24.;
  // Once more where it was before, to light it.
  if (a < asked) { vec3 now = slowOnes(p, what, amount); slowly = now.y; swell = now.z; swallow(now.x, p.z); sheet(p, what, uSheetK[what], now.x); return hop; }
  if (a != asked) { ask0 = a == asked + 24. ? ask1 : slowOnes(uAt + ray * a, what, amount); ask1 = slowOnes(uAt + ray * (a + 24.), what, amount); asked = a; }
  vec3 now = mix(ask0, ask1, (t - a) / 24.); slowly = now.y; swell = now.z; swallow(now.x, p.z); sheet(p, what, uSheetK[what], now.x); inside = true; return hop;
}
/** what: 0 the layer over the part, and what stands there by itself; 1 the one under it. */
void clouds(int what, float t0, float t1, vec2 zone, vec3 ray, float mu){
  if (t1 <= t0 || left < .012) return;
  float T = left; amount = uLayer[what].w; cellId = ivec3(1 << 20); asked = -1e5;
  // Where the sheet begins and ends: outside of that there is nothing to look for.
  vec4 form = SHEETS[int(uSheetK[what] + .5)]; flat_ = uLayer[what].x + uLayer[what].z * (form.z + vec2(-.49, .49) * form.y);
  float under = low_ = what == 0 ? 1. - smoothstep(flat_.x, flat_.y, uAt.z) : 0.;
  // The stop before: where, and how deep inside. Then how much was seen so far of the first thing on the way, where, and how thick it is there; and the same of
  // the next one, with how much of all the rest there is besides.
  float t = t0, tWas = t0, dWas = -9., most = 1e5, sunk = 0.; vec3 one = vec3(0.); vec4 two = vec4(0.);
  for (int i = 0; i < STEPS; i++) {
#ifdef COUNT
    stops++;
#endif
    bool end = t >= t1; t = min(t, t1);
    float foot = t * uPx * uSoft; vec3 p = uAt + ray * t; gLod = max(0., log2(foot * 1.7));
    float hop = find(p, t, ray, what, zone);
    // As fine as its folds are, or as one can see from here.
    float d = gD, rim = 0., skirt = .03 + .09 * gFray, fine = max(.04, foot / gU * .75) * gU * (gSheet ? 1.35 : 1.); gFoot = log2(max(foot / gU * 96., 1e-3));
    if (d > -8.) {
      if (what == 0 && gSheet) d -= giveWay(p) * 2.8;
      // The rim of a deck seen from below is long and thin: eaten into like a heap it would be all holes. It gets thinner instead.
      rim = gSheet ? under * (gFray < .2 ? .7 : 1.) : 0.;
      if (d > -skirt && d < .39) d = mix(d, fray(gQ, d), (1. - .55 * rim) * smoothstep(-skirt, .035 - skirt, d));
    }
    float dt = t - tWas; bool in_ = d > OUT;
    // Too far in: back, until the edge lies between two stops that are close to each other.
    if (in_ && dWas <= OUT && dt > fine * 1.7) { most = max(dt * .5, fine); t = tWas + most; continue; }
    bool on = in_ || dWas > OUT; d = max(d, -.25);
    if (on && dWas > -9. && dt > 0.) {
      // In between two stops the edge is not looked for but worked out: from how deep inside both are follows how much there is between them.
      float x0 = (dWas - OUT) / WIDE, x1 = (d - OUT) / WIDE, h0 = heapUp(x0), h1 = heapUp(x1), w = x1 - x0;
      float some_ = abs(w) < .03 ? smoothstep(0., 1., .5 * (x0 + x1)) : (h1 - h0) / w;
      if (rim > 0.) some_ *= mix(1., .012 + .988 * pow(clamp(.5 * (max(d, 0.) + max(dWas, 0.)) / .5, 0., 1.), 1.5), rim);
      // Right in front of the eye it is thin mist: one flies through it, not into it.
      float tau = some_ * mix(.03, 1., smoothstep(.4, 16., t)) * gThick * dt / gU, weight = T * (1. - exp(-tau));
      if (weight > 1e-5) {
        float want = min(.5, .7 / tau), s = abs(w) < .03 ? want : clamp((heapAt(mix(h0, h1, want)) - x0) / w, 0., 1.);
        vec3 at = vec3(1., tWas + dt * s, smoothstep(0., 1., mix(x0, x1, s)));
        // Little by little it is something else than what came first: nowhere on the picture does one end and the other begin.
        float mine = one.x > 0. ? smoothstep(.75, .2, (at.y - one.y / one.x) / gU) : 1., rest = weight * (1. - mine), next = two.y > 0. ? smoothstep(1., .4, (at.y - two.z / two.y) / gU) : 1., both = max(two.y + rest, 1e-7);
        // Of all that is behind the first the heaviest says where the rest is.
        one += weight * mine * at; two = vec4(two.x + rest, two.yzw * mix(two.y / both, 1., next) + rest * mix(rest / both, 1., next) * at); T -= weight;
      }
    }
    if (end || T < .025) break;
    tWas = t; dWas = d; sunk = in_ ? sunk + 1. : 0.;
    float go = in_ ? fine * (1. + .7 * sunk) : gD > -skirt ? max(fine, (OUT - d) * gU * (gSheet ? .72 : .55)) : gD < -8. ? (inside ? min(hop, 7.) : hop) : max(fine, min(hop, -(gD + skirt) * gU * (gSheet ? .95 : .7)));
    // The longest ways along a cloud are not worth more and more stops.
    t += max(min(go, most), .02) * (1. + float(i) * .016); if (in_ || go > most * 2.) most = 1e5;
  }
  float a = left - T; if (a < .002) return;
  // Each is lit all at once and where most of it was seen: whatever lies on the way there makes no steps in it.
  two.zw *= two.x / max(two.y, 1e-7); vec3 got = vec3(0.); float first = one.y + two.z, stood = 0., phase = .22 + .335 * lobe(mu, .64) + .043 * lobe(mu, .89) + .18 * lobe(mu, -.3);
  for (int i = 0; i < 2; i++) {
    vec3 e = i == 0 ? one : two.xzw; if (e.x < 1e-4) continue;
    e.yz /= e.x; vec3 p = uAt + ray * e.y; float foot = e.y * uPx * uSoft; gLod = max(0., log2(foot * 1.7)); find(p, e.y, ray, what, zone); gFoot = log2(max(foot / gU * 96., 1e-3));
    vec2 air = textureLod(uAir, (p.xy - uBox.xy) * uBox.zw, 0.).rg;
    // A heap that looks out of the underside of a closed sheet is as dark as that, or it is a white crumb in a gray sky.
    float lid = what == 0 && !gSheet && !gStands && amount > .02 ? amount * smoothstep(.45, .85, air.r) * smoothstep(flat_.y, mix(flat_.x, flat_.y, .5), p.z) : 0.;
    got += e.x * scatter(e.z, mu, phase, p, air.g * (what == 1 ? .5 : 1.), lid); if (gStands) stood += e.x;
    if (uBolt.w > 0.) { vec3 g = p - uBolt.xyz; float d2 = dot(g, g); flash += e.x * (1.1 * exp(-d2 * .0016) + 600. / (900. + d2)) * (.35 + .65 * lit(gAt, 1.).g); }
  }
  // Far off they are the color of the sky they stand in.
  float away = first / a, haze = max(1. - exp(-pow(away / uHazy.x, uHazy.y)), smoothstep(1.05, 1.6, away / uHazy.x));
  got = mix(got, hazeDome(ray) * a, haze);
  T *= smoothstep(.015, .04, T); a = left - T;
  // How much of the wind it goes along with: a storm stands, and what is under the part is slower.
  float wind = (a - stood) / a * (what == 0 ? 1. : .55);
  sum += vec4(got, a); far_ += first; rate += a * wind; left = T; nearest(vec3(one.xy, one.x * wind)); nearest(vec3(a, first, a * wind));
}
/** How high up and how deep down there is any, for each layer. */
vec2 bounds(int n){ return vec2(uLayer[n].x - max(6., uLayer[n].z), n == 0 ? uLayer[n].x + uHazy.w : uUnder); }
/** The layer over the part, and whatever stands there by itself. */
void above(vec3 ray, float dz, float far, float mu){
  vec2 b = bounds(0), zone = slab(b.x, b.y, dz); far = min(far, uHazy.x * 1.6); zone.y = min(zone.y, far); vec2 t = zone.y > zone.x ? zone : vec2(1e6, -1.);
  for (int i = 0; i < uGuests; i++) { vec2 s = uGuestK[i].y > .02 ? guestSpan(ray, i) : vec2(1., 0.); s.y = min(s.y, far); if (s.y > s.x) t = vec2(min(t.x, s.x), max(t.y, s.y)); else s = vec2(1., -1.); spans[i] = s; }
  clouds(0, t.x, t.y, zone, ray, mu);
}
void below(vec3 ray, float dz, float far, float mu){ vec2 b = bounds(1), t = slab(b.x, b.y, dz); t.y = min(t.y, min(far, uHazy.x * 1.6)); clouds(1, t.x, t.y, t, ray, mu); }
`
