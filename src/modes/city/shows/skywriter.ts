import { or } from '../../../core/must'
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three'
import { CRAFT, Squad } from '../sky/craft'
import type { Event } from './here'
import { near } from './near'
import { type Stroke, TAU, type V3, write } from './strokes'

/*
 * A small biplane writes a word in white smoke in a vertical plane beside the part, and flies off. Every puff of smoke is born where the plane was at a time that is known
 * from the start, so all of it is one instanced draw: the vertex shader makes each one swell, drift and thin out with its age, and the fragment shader lights it with the sun and the sky.
 */
const SPEED = 12
/** How long a puff stays as it was made (at least, and until the word is a while done), how long it then takes to dissolve, and how far the plane comes from before it starts to write, and goes on after. */
const HOLD = 45
const AFTER = 12
const MELT = 18
const LEAD = 170
const GAP = 0.5

type P2 = [number, number]
/** Rounds the corners of a line and keeps its two ends where they are. */
const round = (p: Array<P2>, times: number): Array<P2> => {
  let q = p
  for (let k = 0; k < times; k++) {
    const out: Array<P2> = [q[0]!]
    for (let i = 0; i + 1 < q.length; i++) {
      const [a, b] = [q[i]!, q[i + 1]!]
      out.push(
        [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25],
        [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75],
      )
    }
    out.push(q[q.length - 1]!)
    q = out
  }
  return q
}
/** Between the end of one line and the start of the next: a curve that leaves the way the plane was going and arrives the way it will go. */
const swing = (a: P2, ta: P2, b: P2, tb: P2): Array<P2> => {
  const m = Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.1 + 7
  const [da, db] = [or(Math.hypot(ta[0], ta[1]), 1), or(Math.hypot(tb[0], tb[1]), 1)]
  return Array.from({ length: 24 }, (_, i) => {
    const t = (i + 1) / 25
    const [h00, h10, h01, h11] = [
      2 * t ** 3 - 3 * t ** 2 + 1,
      t ** 3 - 2 * t ** 2 + t,
      -2 * t ** 3 + 3 * t ** 2,
      t ** 3 - t ** 2,
    ]
    return [
      h00 * a[0] + h10 * m * (ta[0] / da) + h01 * b[0] + h11 * m * (tb[0] / db),
      h00 * a[1] + h10 * m * (ta[1] / da) + h01 * b[1] + h11 * m * (tb[1] / db),
    ] satisfies P2
  })
}
const heart = (size: number): Stroke => ({
  p: Array.from({ length: 73 }, (_, i) => {
    const t = Math.PI + (i / 72) * TAU
    return [
      16 * Math.sin(t) ** 3 * size,
      0,
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) * size,
    ] satisfies V3
  }),
})

const VERT = /* glsl */ `
attribute vec4 aP, aR;
uniform float uNow, uDone; uniform vec2 uWind, uSize; uniform vec3 uSunDir, uSunCol, uAmbUp, uAmbSide;
varying vec2 vUv; varying vec3 vLight; varying float vA; varying vec2 vR;
void main(){
  float age = uNow - aP.w;
  gl_Position = vec4(2., 2., 2., 1.);
  // Crisp until it is ${HOLD} old and the word has been done a while; then it swells, wanders and thins out.
  float hold = max(${HOLD}., uDone + ${AFTER}. - aP.w);
  float d = max(age - hold, 0.);
  if (age < 0. || d > ${MELT}.) return;
  float m = d / ${MELT}.;
  // The whole of it drifts with the air; only the dissolving ones come apart.
  vec3 P = aP.xyz + vec3(uWind * (age + (aR.x - .5) * d * .8), 0.);
  P += vec3(sin(age * .31 + aR.x * 6.28), cos(age * .27 + aR.y * 6.28), .5 * sin(age * .19 + aR.z * 6.28)) * (.08 + (1. - exp(-d * .12)) * 2.4);
  float s = mix(uSize.x, uSize.y, 1. - exp(-d * .13)) * (.9 + .2 * aR.w) * (1. + .12 * (1. - exp(-age * .08)));
  vec4 mv = viewMatrix * vec4(P, 1.);
  float turn = aR.y * 6.28 + age * .04, c = cos(turn), sn = sin(turn);
  mv.xy += vec2(position.x * c - position.y * sn, position.x * sn + position.y * c) * s;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy * 2.; vR = aR.xy;
  vA = smoothstep(0., .5, age) * (1. - smoothstep(0., 1., m)) * .96;
  vec3 L = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz);
  vLight = L;
}`
const FRAG = /* glsl */ `
uniform vec3 uSunCol, uAmbUp, uAmbSide;
varying vec2 vUv; varying vec3 vLight; varying float vA; varying vec2 vR;
void main(){
  float r = length(vUv), an = atan(vUv.y, vUv.x);
  float edge = 1. + .2 * sin(an * 3. + vR.x * 20.) + .11 * sin(an * 7. + vR.y * 20.);
  float a = smoothstep(1., .25, r * edge); a *= a;
  if (a * vA < .004) discard;
  vec3 n = normalize(vec3(vUv, sqrt(max(0., 1. - r * r))));
  vec3 up = normalize((viewMatrix * vec4(0., 0., 1., 0.)).xyz);
  float l = dot(n, vLight);
  // Thin cloud passes the sun through: a lit edge on the side that faces it.
  vec3 c = (uAmbUp * .72 + uAmbSide * .36) * (.86 + .3 * dot(n, up)) + uSunCol * .52 * (max(0., l * .62 + .38) * 1.05 + max(0., -l) * .25);
  gl_FragColor = vec4(c * .95, a * vA);
}`

export const skywriter: Event = {
  id: 'skywriter',
  label: 'Skywriter',
  icon: 'airplane-in-flight',
  tone: 'sky',
  hours: [9, 17],
  at: 11,
  weight: 0.8,
  *open(h, group) {
    const { part } = h
    const air = h.weather(part.center.x, part.center.y)
    if (air.wind > 0.65) {
      return null
    }
    // The plane of the writing stands beside the part, across the way the watcher looks, and the writing reads from left to right for him.
    // We look from a side with the sun beside the writing, so that the smoke has a lit edge and a shaded one.
    const sun = h.u.uSunDir.value
    const turn = (Math.hypot(sun.x, sun.y) > 0.02 ? Math.atan2(sun.y, sun.x) : 0) + 1.2
    const [ex, ey] = [Math.cos(turn), Math.sin(turn)]
    const right = new Vector3(-ey, ex, 0)
    const into = new Vector3(-ex, -ey, 0)
    let high = part.max.z
    for (let i = 0; i <= 12; i++) {
      for (let j = 0; j <= 6; j++) {
        const a = h.above(part.min.x + (part.size.x * i) / 12, part.min.y + (part.size.y * j) / 6)
        if (Number.isFinite(a)) {
          high = Math.max(high, a)
        }
      }
    }
    const reach = Math.max(part.size.x, part.size.y) / 2
    const mid = new Vector3(
      part.center.x + into.x * (reach * 0.35 + 14),
      part.center.y + into.y * (reach * 0.35 + 14),
      high + 62,
    )
    const at = (x: number, z: number, out: Vector3) => out.set(mid.x + right.x * x, mid.y + right.y * x, mid.z + z)

    // What it writes.
    const words = ['HELLO', 'HOLE', '±0', 'heart']
    const word = h.any(words)
    const size = word === 'HELLO' ? 17 : word === 'HOLE' ? 20 : 24
    const strokes: Array<Stroke> = word === 'heart' ? [heart(1.05)] : write(word, size, [0], 0, 0.55)
    yield

    // The plane's way, in the plane of the writing: lines of smoke (on) and swings between them (off), all smooth.
    const pts: Array<P2> = []
    const on: Array<boolean> = []
    const lines = strokes.map((s) =>
      round(
        s.p.map(([x, , z]) => [x, z] satisfies P2),
        2,
      ),
    )
    const tangent = (l: Array<P2>, end: boolean): P2 => {
      const [a, b] = end ? [l[l.length - 2]!, l[l.length - 1]!] : [l[0]!, l[1]!]
      return [b[0] - a[0], b[1] - a[1]]
    }
    const first = lines[0]![0]!
    pts.push([first[0] - LEAD, first[1]])
    on.push(false)
    pts.push(...swing([first[0] - LEAD, first[1]], [1, 0], first, tangent(lines[0]!, false)))
    on.push(...new Array<boolean>(24).fill(false))
    lines.forEach((l, i) => {
      for (const p of l) {
        pts.push(p)
        on.push(true)
      }
      const next = lines[i + 1]
      if (next) {
        const s = swing(l[l.length - 1]!, tangent(l, true), next[0]!, tangent(next, false))
        pts.push(...s)
        on.push(...s.map(() => false))
      }
    })
    const lastEnd = lines[lines.length - 1]![lines[lines.length - 1]!.length - 1]!
    const out = swing(lastEnd, tangent(lines[lines.length - 1]!, true), [lastEnd[0] + LEAD, lastEnd[1] + 30], [1, 0.1])
    pts.push(...out, [lastEnd[0] + LEAD, lastEnd[1] + 30])
    on.push(...out.map(() => false), false)
    const cum = new Float32Array(pts.length)
    for (let i = 1; i < pts.length; i++) {
      cum[i] = cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1])
    }
    const total = cum[pts.length - 1]!
    const where = (s: number, o: P2, tan: P2) => {
      let i = 1
      while (i < pts.length - 1 && cum[i]! < s) {
        i++
      }
      const t = Math.min(1, Math.max(0, (s - cum[i - 1]!) / Math.max(1e-6, cum[i]! - cum[i - 1]!)))
      o[0] = pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * t
      o[1] = pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * t
      tan[0] = pts[i]![0] - pts[i - 1]![0]
      tan[1] = pts[i]![1] - pts[i - 1]![1]
      return on[i] && on[i - 1]
    }

    // All the smoke there will be: one puff every half unit along the lines.
    const [p2, t2]: [P2, P2] = [
      [0, 0],
      [0, 0],
    ]
    const puffs: Array<number> = []
    const v_ = new Vector3()
    for (let s = LEAD * 0.9; s < total; s += GAP) {
      if (!where(s, p2, t2)) {
        continue
      }
      const l = or(Math.hypot(t2[0], t2[1]), 1)
      const [x, z] = [p2[0] - (t2[0] / l) * 1.3, p2[1] - (t2[1] / l) * 1.3]
      at(x, z, v_)
      puffs.push(
        v_.x + (h.rng.next() - 0.5) * 0.18,
        v_.y + (h.rng.next() - 0.5) * 0.18,
        v_.z + (h.rng.next() - 0.5) * 0.18,
        s / SPEED,
      )
    }
    const count = puffs.length / 4
    const quad = new PlaneGeometry(1, 1)
    const geometry = new InstancedBufferGeometry()
    geometry.index = quad.index
    geometry.setAttribute('position', quad.getAttribute('position'))
    geometry.setAttribute('aP', new InstancedBufferAttribute(new Float32Array(puffs), 4))
    const rnd = new Float32Array(count * 4)
    for (let i = 0; i < rnd.length; i++) {
      rnd[i] = h.rng.next()
    }
    geometry.setAttribute('aR', new InstancedBufferAttribute(rnd, 4))
    geometry.instanceCount = count
    const wind = Math.max(0.25, air.wind * 1.4)
    const uniforms = {
      uNow: { value: 0 },
      uDone: { value: 0 },
      uWind: { value: new Vector2(air.dx * wind, air.dy * wind) },
      uSize: { value: new Vector2(1.7, 3.8) },
      uSunDir: h.u.uSunDir,
      uSunCol: h.u.uSunCol,
      uAmbUp: h.u.uAmbUp,
      uAmbSide: h.u.uAmbSide,
    }
    const material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    })
    const smoke = new Mesh(geometry, material)
    smoke.frustumCulled = false
    smoke.renderOrder = 5
    group.add(smoke)
    yield* h.ready(smoke)

    const plane = new Squad(CRAFT.biplane(), 1, h.mover)
    group.add(plane.group)
    yield
    h.say(
      word === 'heart'
        ? 'Skywriter over the part. It is a heart. Thank you'
        : `Skywriter over the part. It says ${word === '±0' ? 'plus or minus zero' : word}`,
    )
    const [pos, q, was, basis] = [new Vector3(), new Quaternion(), new Quaternion(), new Matrix4()]
    const [x, y, z] = [new Vector3(), new Vector3(), new Vector3()]
    let t = 0
    let side = 1
    const done = puffs[puffs.length - 1]!
    uniforms.uDone.value = done
    const end = done + HOLD + MELT + 1
    const flyAt = (time: number, dt: number) => {
      const s = Math.min(total - 0.01, SPEED * time)
      where(s, p2, t2)
      const l = or(Math.hypot(t2[0], t2[1]), 1)
      at(p2[0], p2[1], pos)
      // Along its line, wings across the plane of the writing, upright; flying the other way it rolls over rather than turn its back on the sky.
      x.set(0, 0, 0)
        .addScaledVector(right, t2[0] / l)
        .addScaledVector(Y_UP, t2[1] / l)
      if (Math.abs(t2[0] / l) > 0.35) {
        side = t2[0] > 0 ? 1 : -1
      }
      y.copy(into).multiplyScalar(side)
      z.crossVectors(x, y).normalize()
      y.crossVectors(z, x).normalize()
      basis.makeBasis(x, y, z)
      was.copy(q)
      q.setFromRotationMatrix(basis)
      if (dt > 0 && time > 0.2) {
        q.slerpQuaternions(was, q, 1 - Math.exp(-dt * 7))
      }
    }
    flyAt(0, 0)
    return {
      see: { target: mid.clone(), distance: 120, up: -0.12, turn },
      update(dt) {
        t += dt
        uniforms.uNow.value = t
        flyAt(t, dt)
        plane.put(0, pos, q, 1.1, t)
        plane.group.visible = t * SPEED < total
        return t < end
      },
      pick: (ray, wall) =>
        plane.group.visible
          ? near(ray, wall, pos, 4, {
              icon: 'airplane-in-flight',
              tone: 'sky',
              title: 'Stunt plane',
              sub: 'One pilot, one pen',
              text: 'Certified for straight lines, and the other kind. Draws to 0.01 on a good day.',
            })
          : null,
      end: () => {
        plane.dispose()
        material.dispose()
      },
    }
  },
}
const Y_UP = new Vector3(0, 0, 1)
