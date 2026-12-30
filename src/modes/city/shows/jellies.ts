import {
  BufferAttribute,
  Color,
  DoubleSide,
  type Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { quick, shine } from '../render/resolve'
import type { Event } from './here'
import { near } from './near'

/*
 * Moon jellies out of the deep: a bell that squeezes and opens, oral arms like ruffled ribbons and a fringe of tentacles that trail behind. All of it is made in the vertex
 * shader from a few numbers per jelly (where, which way, how fast, how far through its pulse), so the whole school is two draws: a faint body, and the light in it.
 */
const TENTACLES = 28
const ARMS = 4
const PALETTE: Array<[string, string]> = [
  ['#2fb8ff', '#b4f2ff'],
  ['#7d5cff', '#e2b8ff'],
  ['#ff5c9c', '#ffc6df'],
  ['#ffc058', '#fff0c4'],
  ['#33d6e8', '#c8ffe0'],
]

const COMMON = /* glsl */ `
precision highp float;
attribute vec4 aPart, aPos, aUp, aVel, aVel2, aCol, aAcc;
uniform float uTime;
varying vec4 vKind, vMisc;
varying vec3 vNrm, vView, vC1, vC2;
float hash(float n){ return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
// Squeezes fast, opens slowly.
float pulse(float p){ p = fract(p); return p < .26 ? smoothstep(0., .26, p) : pow(1. - smoothstep(.26, 1., p), 2.2); }
vec3 bellAt(float u, float v, float p, float seed){
  float a = u * 6.2831853, c = pulse(p - v * .07);
  float th = v * 1.5708, s = sin(th), co = cos(th);
  float r = s * (1. - c * (.16 + .27 * smoothstep(.25, 1., v)));
  float z = co * (.74 + .2 * c);
  float m = smoothstep(.78, 1., v);
  r += m * .07 * (1. - c);
  z -= m * (.07 - .15 * c);
  z -= m * .05 * (.5 + .5 * cos(a * 14. + seed * 9.)) * (1. - .6 * c);
  r *= 1. + .03 * v * sin(a * 3. + uTime * .9 + seed * 20.);
  z += .08 * c;
  return vec3(r * cos(a), r * sin(a), z);
}
mat3 basis(vec3 up, float yaw){
  vec3 r0 = normalize(vec3(1., 0., 0.) - up * up.x), f0 = cross(up, r0);
  return mat3(cos(yaw) * r0 + sin(yaw) * f0, -sin(yaw) * r0 + cos(yaw) * f0, up);
}
`

const VERT = /* glsl */ `${COMMON}
vec3 C, dn, wm, endDir; float R, seed, ph, cnt; mat3 B;
// A tentacle, from the rim of the bell: it hangs, then follows where the jelly has been, and a ripple runs down it after every squeeze.
vec3 tentacle(float j, float s){
  float uj = (j + .5 + (hash(j + seed * 50.) - .5) * .6) / cnt;
  vec3 rim = C + R * (B * bellAt(uj, 1., ph, seed));
  float len = R * (1.8 + 3.4 * hash(j * 3.7 + seed * 30.));
  vec3 P = rim + len * (2. * (1. - s) * s * .5 * dn + s * s * endDir);
  float ang = j * 2.4 + seed * 7.;
  vec3 side = normalize(cross(dn, B[0] * cos(ang) + B[1] * sin(ang)) + 1e-4);
  vec3 outv = B[0] * cos(uj * 6.2831853) + B[1] * sin(uj * 6.2831853);
  float sway = sin(uTime * (.7 + .5 * hash(j)) - s * (3. + 2. * hash(j + 4.)) + j * 1.7 + seed * 30.);
  P += (side * sway * .11 + outv * (pulse(ph - s * .32) - .3) * .08) * len * s;
  return P;
}
vec3 armAt(float i, float s, float across){
  float ai = (i + .125) / ${ARMS}. * 6.2831853 + seed * 6.;
  vec3 start = C + R * (B * vec3(cos(ai) * .17, sin(ai) * .17, .5));
  float len = R * (.95 + .8 * hash(i + seed * 9.));
  vec3 e = normalize(mix(dn, wm, .3));
  vec3 P = start + len * (2. * (1. - s) * s * .5 * dn + s * s * e);
  vec3 radial = normalize(B[0] * cos(ai) + B[1] * sin(ai));
  vec3 tang = normalize(cross(dn, radial));
  float tw = s * 2.2 + seed * 5. + i;
  vec3 ac = tang * cos(tw) + radial * sin(tw);
  float wid = R * (.07 + .13 * sin(s * 3.1416 * .9 + .2));
  float ruf = sin(s * 34. + across * 2. + uTime * .8 + i * 2.) * .05 * R * across * across * (.4 + s);
  P += ac * across * wid + (radial * cos(tw) - tang * sin(tw)) * ruf + radial * sin(uTime * .7 + s * 3. + i) * .04 * R * s;
  return P;
}
void main(){
  float kind = aPart.x;
  C = aPos.xyz; R = aPos.w; seed = aCol.w; ph = aVel.w; cnt = aAcc.w;
  B = basis(aUp.xyz, aUp.w);
  dn = -B[2];
  vec3 w1 = -normalize(aVel.xyz + vec3(0., 0., .01)), w2 = -normalize(aVel2.xyz + vec3(0., 0., .01));
  wm = normalize(mix(w1, w2, .65));
  endDir = normalize(mix(dn, wm, .6));
  #ifdef BODY
  if (kind > .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  #endif
  vec3 P = C, N = vec3(0., 0., 1.);
  float thin = 1., c = 0.;
  vKind = aPart;
  if (kind < .5) {
    float u = aPart.y, v = aPart.z;
    vec3 L = bellAt(u, v, ph, seed);
    float v2 = clamp(v, .03, .988);
    vec3 du = bellAt(u + .01, v2, ph, seed) - bellAt(u - .01, v2, ph, seed);
    vec3 dv = bellAt(u, v2 + .012, ph, seed) - bellAt(u, v2 - .012, ph, seed);
    vec3 nl = normalize(cross(du, dv));
    if (dot(nl, L - vec3(0., 0., .2)) < 0.) nl = -nl;
    P = C + R * (B * L); N = B * nl; c = pulse(ph - v * .07);
  } else if (kind < 1.5) {
    float j = aPart.y, s = aPart.z, side = aPart.w;
    if (j >= cnt) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 a = tentacle(j, max(s - .03, 0.)), b = tentacle(j, min(s + .03, 1.)), M = tentacle(j, s);
    vec3 e = cameraPosition - M;
    float d = length(e), w = R * .011 * (1. - .55 * s), minW = d * .0009;
    vec3 sd = normalize(cross(b - a, e) + 1e-6);
    thin = min(1., w / minW);
    P = M + sd * side * max(w, minW);
    N = e;
    c = pulse(ph - s * .32);
  } else {
    float i = aPart.y, s = aPart.z, across = aPart.w;
    vec3 a = armAt(i, max(s - .03, 0.), across), b = armAt(i, min(s + .03, 1.), across);
    P = armAt(i, s, across);
    vec3 cr = cross(b - a, armAt(i, s, across + .1) - P);
    N = normalize(cr + 1e-6);
    c = pulse(ph - s * .2);
  }
  vNrm = N; vView = cameraPosition - P;
  vC1 = aCol.rgb; vC2 = aAcc.rgb;
  vMisc = vec4(aVel2.w, c, seed, thin);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}
`

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime, uLevel;
varying vec4 vKind, vMisc;
varying vec3 vNrm, vView, vC1, vC2;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float kind = vKind.x, fade = vMisc.x, c = vMisc.y, seed = vMisc.z;
  vec3 N = normalize(vNrm), V = normalize(vView);
  float facing = dot(N, V);
  float fr = pow(1. - abs(facing), 2.4);
  #ifdef BODY
  float al = (.05 + .4 * fr) * fade;
  gl_FragColor = vec4(mix(vC1 * .1, vC1 * .55, fr), al);
  return;
  #else
  vec3 col = vec3(0.);
  if (kind < .5) {
    float a = vKind.y * 6.2831853, v = vKind.z, r = sin(v * 1.5708);
    // Radial canals into the ring canal at the margin.
    float rad = pow(abs(cos(a * 8.)), 34.) * smoothstep(.05, .22, v) * (1. - smoothstep(.84, .92, v));
    float rd = (v - .9) * 36., ring = exp(-rd * rd);
    // Four horseshoes, open towards the rim.
    float aa = mod(a, 1.5708) - .7854; vec2 q = vec2(cos(aa), sin(aa)) * r;
    float gd = (length(q - vec2(.5, 0.)) - .17) * 26., gon = exp(-gd * gd) * (1. - smoothstep(.04, .12, q.x - .5));
    // Spots that wake up one after the other.
    vec2 g = vec2(vKind.y * 54., v * 16.), id = floor(g), f = fract(g) - .5;
    float hs = h2(id + seed * 7.);
    float dots = smoothstep(.22, .02, length(f)) * step(.84, hs) * (.45 + .55 * sin(uTime * (1.2 + hs * 3.) + hs * 40.));
    float inside = facing < 0. ? .55 : 1.;
    col = vC1 * (fr * 1.15 + .07 * (1. - v * .6)) + vC2 * (rad * .42 + ring * .5 + gon * 1. + dots * 2.2) * inside;
    col *= .85 + .5 * c;
  } else if (kind < 1.5) {
    float j = vKind.y, s = clamp(vKind.z, 0., 1.), side = vKind.w;
    float wave = pow(.5 + .5 * sin(6.2831853 * (uTime * .3 - s * 1.5) + j * 1.9 + seed * 20.), 5.);
    float bead = .75 + .25 * sin(s * 150. + j * 3.);
    col = mix(vC1, vC2, .35) * (.3 + 1.7 * wave) * bead * pow(1. - s, .8) * (1. - side * side * .6) * vMisc.w;
  } else {
    float s = clamp(vKind.z, 0., 1.), e = abs(vKind.w);
    float tex = .75 + .25 * sin(s * 70. + vKind.y * 5. + uTime * .6);
    col = mix(vC1, vC2, .5) * (.05 + .8 * pow(e, 3.)) * (1. - .45 * s) * tex * (1. - smoothstep(.75, 1., s)) * (.9 + .5 * c);
  }
  gl_FragColor = vec4(col * fade * uLevel, 1.);
  #endif
}
`

/** Squeeze, and the surge it gives. */
const surge = (p: number) => (0.3 + 1.7 * Math.exp(-4 * p)) / 0.717
const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

interface Jelly {
  R: number
  T: number
  ph: number
  seed: number
  delay: number
  dur: number
  x0: number
  y0: number
  z0: number
  z1: number
  wx: number
  wy: number
  pos: Vector3
  v: Vector3
  vs: Vector3
  vl: Vector3
  up: Vector3
  yaw: number
  fade: number
  live: boolean
  done: boolean
  col: number
  cnt: number
  light: number
  spin: number
}

export const jellies: Event = {
  id: 'jellies',
  label: 'Jellyfish night',
  icon: 'sparkle',
  tone: 'violet',
  hours: [21, 4],
  at: 23,
  weight: 1,
  wet: false,
  *open(h, group: Group) {
    const { part } = h
    const { rng } = h
    const mid = h.top.core[0] ?? h.top.main.spot
    const roof = part.max.z
    const n = 26 + Math.floor(rng.next() * 9)
    const list: Array<Jelly> = []
    // A few giants that pass slowly beside the part, then many that are small.
    const sizes = Array.from({ length: n }, (_, i) =>
      i === 0 ? 8.6 : i === 1 ? 7 : i === 2 ? 5.4 : 1.2 + 4.2 * rng.next() ** 2.4,
    )
    for (let i = 0; i < n; i++) {
      const size = sizes[i]!
      const R = size * 0.56
      const giant = i < 2
      const a = giant ? 1.2 + i * 1.9 : rng.next() < 0.55 ? 1.57 + (rng.next() - 0.5) * 2.6 : rng.next() * 6.2832
      const out = giant ? R * 0.9 + 3.5 + i * 9 : 3 + R * 1.2 + rng.next() * 30
      const at = h.rim(a, out)
      const dur = giant ? 98 : 62 + rng.next() * 34
      // Some begin low, some already beside the rim, so that there is something to see as soon as the camera arrives.
      const z0 = giant
        ? roof - 10 - i * 8
        : rng.next() < 0.5
          ? part.min.z - 6 - rng.next() * 18
          : roof - 4 - rng.next() * 30
      const z1 = roof + 10 + R + 26
      // A current that takes some over the town, the others away from it.
      const over = giant ? 1 : rng.next() < 0.5 ? 1 : 0
      const tx = mid[0] + (rng.next() - 0.5) * part.size.x * 0.5
      const ty = mid[1] + (rng.next() - 0.5) * part.size.y * 0.5
      const [dx, dy] = [tx - at.x, ty - at.y]
      const dd = Math.hypot(dx, dy) + 1e-3
      const sp = over !== 0 ? dd / (dur * 0.34) : -0.05 - rng.next() * 0.12
      const wander = (rng.next() - 0.5) * 0.12
      list.push({
        R,
        T: 2.2 + size * 0.34,
        ph: rng.next(),
        seed: rng.next(),
        delay: giant ? i * 5 : rng.next() * 30,
        dur,
        x0: at.x,
        y0: at.y,
        z0,
        z1,
        wx: (dx / dd) * sp - (dy / dd) * wander,
        wy: (dy / dd) * sp + (dx / dd) * wander,
        pos: new Vector3(at.x, at.y, z0),
        v: new Vector3(0, 0, (z1 - z0) / dur),
        vs: new Vector3(0, 0, 0.8),
        vl: new Vector3(0, 0, 0.8),
        up: new Vector3(0, 0, 1),
        yaw: rng.next() * 6.2832,
        fade: 0,
        live: false,
        done: false,
        col: Math.floor(rng.next() * PALETTE.length),
        cnt: 16 + Math.floor(rng.next() * 13),
        light: 0,
        spin: (rng.next() - 0.5) * 0.18,
      })
      list[i]!.v.set(list[i]!.wx, list[i]!.wy, (z1 - z0) / dur)
      if (i % 5 === 4) {
        yield
      }
    }

    // One set of attributes, one for each jelly.
    const make = (cells: number) => new InstancedBufferAttribute(new Float32Array(n * cells), cells).setUsage(35048)
    const [aPos, aUp, aVel, aVel2, aCol, aAcc] = [make(4), make(4), make(4), make(4), make(4), make(4)]
    const colors = PALETTE.map(([a, b]): [Color, Color] => [new Color(a), new Color(b)])
    list.forEach((q, i) => {
      const [c1, c2] = colors[q.col]!
      aCol.setXYZW(i, c1.r, c1.g, c1.b, q.seed)
      aAcc.setXYZW(i, c2.r, c2.g, c2.b, q.cnt)
    })

    // Bell: u around, v from the apex to the margin. Tentacles and arms are ribbons.
    const parts: Array<number> = []
    const index: Array<number> = []
    const NU = 56,
      NV = 22
    for (let j = 0; j <= NV; j++) {
      for (let i = 0; i <= NU; i++) {
        parts.push(0, i / NU, j / NV, 0)
      }
    }
    for (let j = 0; j < NV; j++) {
      for (let i = 0; i < NU; i++) {
        const k = i + (NU + 1) * j
        index.push(k, k + 1, k + NU + 1, k + 1, k + NU + 2, k + NU + 1)
      }
    }
    const bell = { count: parts.length / 4, parts: parts.slice(), index: index.slice() }
    const NS = 20
    for (let j = 0; j < TENTACLES; j++) {
      const base = parts.length / 4
      for (let k = 0; k <= NS; k++) {
        for (const side of [-1, 1]) {
          parts.push(1, j, k / NS, side)
        }
      }
      for (let k = 0; k < NS; k++) {
        const a = base + k * 2
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    const NA = 26,
      NW = 4
    for (let i = 0; i < ARMS; i++) {
      const base = parts.length / 4
      for (let k = 0; k <= NA; k++) {
        for (let w = 0; w <= NW; w++) {
          parts.push(2, i, k / NA, (w / NW) * 2 - 1)
        }
      }
      for (let k = 0; k < NA; k++) {
        for (let w = 0; w < NW; w++) {
          const a = base + k * (NW + 1) + w
          index.push(a, a + 1, a + NW + 1, a + 1, a + NW + 2, a + NW + 1)
        }
      }
    }
    const shape = (p: ArrayLike<number>, ix: ArrayLike<number>) => {
      const g = new InstancedBufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array((p.length / 4) * 3), 3))
      g.setAttribute('aPart', new BufferAttribute(new Float32Array(p), 4))
      g.setIndex(Array.from(ix))
      for (const [k, a] of Object.entries({ aPos, aUp, aVel, aVel2, aCol, aAcc })) {
        g.setAttribute(k, a)
      }
      g.instanceCount = n
      return g
    }
    const level = { value: 1 }
    const uniforms = { uTime: h.u.uTime, uLevel: level }
    const bodyMat = quick(
      new ShaderMaterial({
        defines: { BODY: '' },
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    const glowMat = shine(
      new ShaderMaterial({
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    const body = new Mesh(shape(bell.parts, bell.index), bodyMat)
    const glow = new Mesh(shape(parts, index), glowMat)
    for (const m of [body, glow]) {
      m.frustumCulled = false
      group.add(m)
    }
    body.renderOrder = 4
    glow.renderOrder = 5
    yield* h.ready(group)

    h.say('Jellyfish drifting through the shop. Coolant levels normal')
    const giant = list[0]!
    const tmp = new Vector3()
    let t = 0
    // The camera comes to where the first giant is when it has arrived, from the side away from the town, so that the town is behind it.
    const see = new Vector3(giant.x0, giant.y0, giant.z0 + ((giant.z1 - giant.z0) / giant.dur) * 10 + 2)
    // Then it goes up with it, and over to the next one before the first is gone.
    let one = giant
    let then = 0
    const spot = { p: see.clone(), dir: new Vector3(part.center.x - see.x, part.center.y - see.y, 0).normalize() }
    const along = () => {
      if (one.done || one.pos.z > roof + 20) {
        const next = list
          .filter(
            (q) =>
              q !== one && q.live && !q.done && q.R > 1.3 && q.fade > 0.4 && q.pos.z > roof - 16 && q.pos.z < roof + 6,
          )
          .sort((a, b) => a.pos.distanceTo(one.pos) - 6 * a.R - b.pos.distanceTo(one.pos) + 6 * b.R)[0]
        if (next) {
          one = next
        } else if (one.done || one.pos.z > roof + 34) {
          return null
        }
      }
      const k = 1 - Math.exp(-Math.max(0, t - then) * 0.9)
      then = t
      spot.p.lerp(tmp.set(one.pos.x, one.pos.y, one.pos.z - one.R * 0.7), k)
      spot.dir.lerp(tmp.set(part.center.x - spot.p.x, part.center.y - spot.p.y, 0).normalize(), k * 0.4).normalize()
      return spot
    }
    const sees = { target: see, distance: 30, up: 0.2, along }

    return {
      see: sees,
      update(dt, _time, eye) {
        t += dt
        level.value = 1.25 * (0.45 + 0.55 * h.night)
        let alive = 0
        for (let i = 0; i < n; i++) {
          const q = list[i]!
          const tau = t - q.delay
          if (q.done) {
            continue
          }
          if (tau < 0) {
            q.fade = 0
            aVel2.setW(i, 0)
            aPos.setW(i, 0.0001)
            alive++
            continue
          }
          q.live = true
          const p = (tau / q.T + q.ph) % 1
          if (dt > 0) {
            // The squeeze pushes it up; in between it coasts. A current takes it along.
            const lift = ((q.z1 - q.z0) / q.dur) * surge(p)
            const sx = Math.sin(tau * 0.21 + q.seed * 40) * 0.07,
              sy = Math.cos(tau * 0.17 + q.seed * 30) * 0.07
            const gate =
              q.wx * (part.center.x - q.x0) + q.wy * (part.center.y - q.y0) > 0 ? ease(roof - 14, roof + 4, q.pos.z) : 1
            let [tx, ty, tz] = [q.wx * gate + sx, q.wy * gate + sy, lift]
            // Keep out of whatever stands, three units clear: over it if it is below the roof line of the part's body only when beside it.
            const [lx, ly] = [q.pos.x + q.v.x * 1.6, q.pos.y + q.v.y * 1.6]
            const top = Math.max(h.above(lx, ly), h.above(q.pos.x, q.pos.y))
            const need = top + 3 + q.R * 0.55
            if (top > -1e8 && q.pos.z < need && q.pos.z > part.min.z - q.R - 3) {
              const miss = need - q.pos.z
              if (q.pos.z < roof - 1.5) {
                // Beside the body of the part: out of the nearest face, not through it.
                const d = [q.pos.x - part.min.x, part.max.x - q.pos.x, q.pos.y - part.min.y, part.max.y - q.pos.y]
                const f = d.indexOf(Math.min(...d))
                const away = [
                  [-1, 0],
                  [1, 0],
                  [0, -1],
                  [0, 1],
                ][f]!
                tx = away[0]! * 2.6
                ty = away[1]! * 2.6
                tz *= 0.5
              } else {
                tz = Math.max(tz, Math.min(3.2, miss * 0.9))
              }
            }
            const k = 1 - Math.exp(-dt * 2.6)
            q.v.x += (tx - q.v.x) * k
            q.v.y += (ty - q.v.y) * k
            q.v.z += (tz - q.v.z) * k
            q.pos.addScaledVector(q.v, dt)
            q.vs.lerp(q.v, 1 - Math.exp(-dt / 0.7))
            q.vl.lerp(q.v, 1 - Math.exp(-dt / 2.4))
          }
          const out = ease(roof + 12 + q.R, roof + 42 + q.R, q.pos.z)
          q.fade = ease(q.z0, q.z0 + 12 + q.R * 2, q.pos.z) * ease(0, 9, tau) * (1 - out)
          if (out >= 1 || tau > q.dur * 1.6) {
            q.done = true
            q.fade = 0
          } else {
            alive++
          }
          const scale = 1 - 0.6 * out
          // Turn and tilt, slowly.
          const [ta, tb] = [
            0.2 * Math.sin(tau * 0.31 + q.seed * 40) + q.vs.x * 0.1,
            0.2 * Math.sin(tau * 0.27 + q.seed * 90) + q.vs.y * 0.1,
          ]
          q.up.set(ta, tb, 1).normalize()
          q.yaw += q.spin * dt
          aPos.setXYZW(i, q.pos.x, q.pos.y, q.pos.z, q.R * scale)
          aUp.setXYZW(i, q.up.x, q.up.y, q.up.z, q.yaw)
          aVel.setXYZW(i, q.vs.x, q.vs.y, q.vs.z, p)
          aVel2.setXYZW(i, q.vl.x, q.vl.y, q.vl.z, q.fade)
        }
        for (const a of [aPos, aUp, aVel, aVel2]) {
          a.needsUpdate = true
        }

        // The few that pass nearest to the buildings light them softly.
        if (dt > 0) {
          for (let k = 0; k < 6; k++) {
            let best = -1,
              bd = 1e9
            for (let i = 0; i < n; i++) {
              const q = list[i]!
              if (q.light === 1 || q.fade < 0.05 || q.R < 0.6 || q.done) {
                continue
              }
              // How far it is from the part: the nearest of its walls, floors and roofs.
              const dx = Math.max(part.min.x - q.pos.x, 0, q.pos.x - part.max.x),
                dy = Math.max(part.min.y - q.pos.y, 0, q.pos.y - part.max.y),
                dz = Math.max(part.min.z - q.pos.z, 0, q.pos.z - part.max.z)
              const top = h.above(q.pos.x, q.pos.y)
              const d = Math.hypot(dx, dy, top > -1e8 ? Math.max(0, q.pos.z - top) : dz) - q.R
              if (d > 16 + q.R * 2) {
                continue
              }
              if (d < bd) {
                bd = d
                best = i
              }
            }
            if (best < 0) {
              break
            }
            const q = list[best]!
            q.light = 1
            tmp.copy(q.pos)
            h.lamp(
              tmp.x,
              tmp.y,
              tmp.z,
              PALETTE[q.col]![0],
              Math.min(1.6, 0.35 + q.R * 0.22) * q.fade * (0.3 + 0.7 * h.night),
              5 + q.R * 3.4,
            )
          }
          for (const q of list) {
            q.light = 0
          }
          // Plankton about the ones that are near the eye.
          for (const q of list) {
            if (q.fade < 0.1 || q.done || q.pos.distanceTo(eye) > 90) {
              continue
            }
            const k = (2.5 + q.R * 2.2) * dt * q.fade
            const r = q.R * 1.7
            if (k > 0) {
              h.motes.burst(
                'spore',
                q.pos.x + (Math.random() - 0.5) * r * 2,
                q.pos.y + (Math.random() - 0.5) * r * 2,
                q.pos.z + (Math.random() - 0.3) * r * 1.6,
                k,
                { size: 0.9 + q.R * 0.12, wide: Math.max(0.2, q.R * 0.2) },
              )
            }
          }
        }
        return t < 150 && (alive > 0 || t < 35)
      },
      pick: (ray, wall) =>
        near(ray, wall, giant.pos, giant.R * 1.3, {
          icon: 'sparkle',
          tone: 'violet',
          title: 'Moon jelly',
          sub: 'Aurelia machinista',
          text: 'Ninety percent coolant. It still passed inspection.',
        }),
      end: () => {
        bodyMat.dispose()
        glowMat.dispose()
      },
    }
  },
}
